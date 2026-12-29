// 「셔터스피드」(2026-12-16, 예오스: 사진은 고정되니 그때만 렌더급으로 표현되면 어떤가 → 그렇게 하자). 사진에만 들어간다. 걷는 화면은 그대로다.
// - 셔터가 열려 있는 동안 거리를 잘게 나눠 움직이며 같은 자리에서 수십 번 그리고, 빛을 더해 평균을 낸다(톤을 입히기 전에). 움직이는 것만 흐르고 건물은 또렷하다.
//   그릴 때마다 화면을 한 점보다 작게 비껴서 윤곽의 계단과 잔무늬도 같이 사라진다.
// - 셔터 자동: 찍는 대상을 보고 고른다(intent). 달리는 차와 찻길은 길게 열어 빛줄기로, 사람은 1/60초, 비만 오는 거리는 빗줄기가 보이는 1/60초, 마른 거리는 1/125초.
//   모자란 빛은 감도가 채우고, 감도가 필름 감도의 여덟 배를 넘으면 셔터를 늦춘다.
// - 셔터를 고르면 밝기는 그대로 두고 흐르는 정도만 바뀐다. 모자란 빛은 감도가 채우고, 감도가 높을수록 입자가 거칠다.
// 시간대별 빛의 양(EV), 그리는 횟수, 입자 세기는 Claude가 정했다(예오스 결정 아님).
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { SHUT } from '../fx/lens.js';
import { filmISO, lightEV } from '../fx/autoexp.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
/** 사진 안에서 곧(1.8초 뒤) 달리고 있을 차의 수 */
function carsIn(D, o) {
  const hw = (o.port ? 12 : 18) / o.mm; let n = 0;
  for (const c of D.traffic.cars) { if (c.v < 3) continue; const dx = c.x + Math.cos(c.h) * c.v * 1.8 - o.x, dy = c.y + Math.sin(c.h) * c.v * 1.8 - o.y, f = -Math.sin(o.yaw) * dx + Math.cos(o.yaw) * dy, s = Math.cos(o.yaw) * dx + Math.sin(o.yaw) * dy; if (f > 6 && f < 60 && Math.abs(s) < f * hw * 1.1) n++; } return n;
}
/** 「셔터 자동」 무엇을 찍느냐로 정한다(2026-12-16). 한 장에 한 번만 정하고 그대로 쓴다 */
export function intent(D, o, rnd = Math.random) {
  const night = lightEV(D) < 9, rain = D.weather.w > 0.3, one = a => a[Math.floor(rnd() * a.length)];
  if (o.self) return rain ? 1 / 60 : 1 / 125;                                                 // 직접 찍기(snap.js): 보이는 순간 그대로
  if (o.kind === '차') return night && rnd() < 0.45 ? one([1 / 4, 1 / 2]) : 1 / 125;            // 달리는 차: 절반쯤은 빛줄기, 나머지는 멈춘다
  if (o.sub) return 1 / 60;                                                                  // 사람
  if (o.kind === '물에 비친 대칭') return night ? 1 / 2 : 1 / 30;                             // 물결을 고르게
  if (night && carsIn(D, o)) return one([1 / 2, 1]);                                          // 찻길: 불빛이 길을 따라 흐른다
  return rain ? 1 / 60 : 1 / 125;                                                             // 빗줄기가 선으로 보이는 속도
}
/** 감도를 올리는 끝: 필름 이름의 숫자(없으면 400)의 여덟 배. 감도 높은 필름일수록 어두운 데서도 셔터를 빠르게 둔다 */
const isoTop = name => clamp(filmISO(name) * 8, 800, 6400);
/** 사진 한 장의 셔터(초)와 감도. 셔터 × 감도 = 밝기에 필요한 빛 */
export function plan(D, o) {
  const L = D.lens, g = L.v.ea ? 1 : L.gain, need = (o.f * o.f * 100 * L.gain * L.exOf(o)) / 2 ** lightEV(D), list = SHUT.slice(1); let t = SHUT[L.v.sh];
  if (!t) { // 노출을 직접 올렸으면 그만큼 느려진다. 감도가 끝에 닿으면 셔터를 늦추고, 빛이 남으면 빠르게 한다
    o.want ??= intent(D, o); const w = Math.min(1, Math.max(need / 25600, Math.min(Math.max(o.want * g, Math.min(need / isoTop(D.lut?.name), o.sub ? 1 / 30 : 1)), need / 50))); t = list.reduce((a, b) => (Math.abs(Math.log(b / w)) < Math.abs(Math.log(a / w)) ? b : a)); }
  return { t, iso: clamp(need / t, 50, 25600) };
}
/** 몇 번 그릴까: 오래 열수록 많이 */
export const samples = t => (t <= 1 / 60 ? 16 : t <= 1 / 30 ? 20 : t <= 1 / 15 ? 28 : t <= 1 / 8 ? 36 : t <= 1 / 4 ? 48 : t <= 1 / 2 ? 64 : 80);

const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
/** 빛을 모으는 단계. 조리개·플레어 뒤, 번짐 앞. 모으는 동안에는 뒤 단계를 끄고, 마지막 한 번만 평균을 내보낸다 */
export class ExposePass extends Pass {
  constructor() {
    super(); this.enabled = false; this.needsSwap = false; this.rt = null; this.n = 0;
    const m = (fs, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 vUv;\n' + fs, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false });
    this.mAdd = m('uniform sampler2D tNew, tSum; uniform float uW; void main() { vec4 c = texture2D(tNew, vUv); if (any(isnan(c)) || any(isinf(c))) c = texture2D(tSum, vUv); gl_FragColor = vec4(mix(texture2D(tSum, vUv).rgb, clamp(c.rgb, 0.0, 64.0), uW), 1.0); }', { tNew: { value: null }, tSum: { value: null }, uW: { value: 1 } });
    // 필름 입자: 사진 크기에 맞춘 알갱이. 빛에 곱하고, 어두운 곳에는 조금 더한다
    this.mOut = m(`uniform sampler2D tSum; uniform vec2 uRes; uniform float uCell, uAmt, uFloor, uSeed;
float h(vec2 p, float k) { vec3 q = fract(vec3(p.xyx) * 0.1031 + k * 0.137 + uSeed); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p, float k) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i, k), h(i + vec2(1, 0), k), f.x), mix(h(i + vec2(0, 1), k), h(i + vec2(1, 1), k), f.x), f.y) - 0.5; }
float g(vec2 p, float k) { return (vn(p, k) + vn(p * 1.83 + 17.3, k + 1.0) * 0.8) * 2.6; }
void main() { vec3 c = texture2D(tSum, vUv).rgb; vec2 p = vUv * uRes / uCell; float l = g(p, 1.0); vec3 n = mix(vec3(l), vec3(g(p, 5.0), g(p, 9.0), g(p, 13.0)), 0.3);
  gl_FragColor = vec4(max(c * exp(n * uAmt) + n * uAmt * uFloor, 0.0), 1.0); }`, { tSum: { value: null }, uRes: { value: new THREE.Vector2() }, uCell: { value: 1 }, uAmt: { value: 0 }, uFloor: { value: 0 }, uSeed: { value: 0 } });
    this.q = new FullScreenQuad();
  }
  /** out: 사진이 되는 높이(화면 점)와 사진의 긴 변에 맞춘 알갱이 크기, 감도, 노출 배율 */
  begin(r, { cell, iso, te }) {
    const fl = r.extensions.has('EXT_color_buffer_float'), mk = () => new THREE.WebGLRenderTarget(2, 2, { type: fl ? THREE.FloatType : THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.rt = [mk(), mk()]; this.n = 0; this.last = false; const U = this.mOut.uniforms; U.uCell.value = cell; U.uAmt.value = 0.03 * Math.min(3.6, Math.sqrt(iso / 400)); U.uFloor.value = 0.02 / Math.max(0.1, te); U.uSeed.value = Math.random(); this.enabled = true;
  }
  render(r, write, read) {
    const A = this.mAdd.uniforms, [a, b] = this.rt; if (b.width !== read.width || b.height !== read.height) { a.setSize(read.width, read.height); b.setSize(read.width, read.height); }
    A.tNew.value = read.texture; A.tSum.value = this.n ? a.texture : read.texture; A.uW.value = 1 / ++this.n; this.q.material = this.mAdd; r.setRenderTarget(b); this.q.render(r); this.rt.reverse();
    this.needsSwap = this.last; if (!this.last) return; const U = this.mOut.uniforms; U.tSum.value = this.rt[0].texture; U.uRes.value.set(read.width, read.height); this.q.material = this.mOut; r.setRenderTarget(write); this.q.render(r);
  }
  end() { this.enabled = false; this.rt?.forEach(t => t.dispose()); this.rt = null; }
}
/** 차 이어 칠하기: 그린 때와 때 사이에 차가 움직인 만큼을 채운다. 없으면 긴 셔터에서 전조등이 울타리처럼 끊겨 찍힌다. 젖은 공기·조리개보다 앞에서 하므로 흐림과 번짐은 이어진 빛에 걸린다.
 *  픽셀마다 그 자리로 지나온 차의 점 열둘을 모은다(차 밖의 점은 원래 그림). 전조등·미등은 오래 열수록 밝은 줄이 되게 세기를 올린다: 화면의 전조등은 실제보다 훨씬 어둡다 */
const NC = 6, TP = 12;
export class CarSmearPass extends Pass {
  constructor(camera) {
    super(); this.camera = camera; this.enabled = false; const v4 = () => Array.from({ length: NC }, () => new THREE.Vector4());
    this.U = { tS: { value: null }, tD: { value: null }, uIP: { value: new THREE.Matrix4() }, uCW: { value: new THREE.Matrix4() }, uVP: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }, uA: { value: v4() }, uB: { value: v4() }, uR: { value: v4() }, uG: { value: 1 }, uN: { value: 0 } };
    this.m = new THREE.ShaderMaterial({ uniforms: this.U, depthFunc: THREE.AlwaysDepth, toneMapped: false, vertexShader: VS, fragmentShader: `#define NC ${NC}
#define TP ${TP}
uniform sampler2D tS, tD; uniform mat4 uIP, uCW, uVP; uniform vec3 uCam; uniform vec4 uA[NC], uB[NC], uR[NC]; uniform float uG; uniform int uN; varying vec2 vUv;
vec3 at(vec2 uv, float z) { vec4 v = uIP * vec4(uv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0); return (uCW * vec4(v.xyz / v.w, 1.0)).xyz; }
bool inCar(vec3 w, vec4 a, vec4 b) { vec2 d = vec2(w.x, -w.z) - a.xy; float u = abs(dot(d, a.zw)), v = abs(d.x * a.w - d.y * a.z), h = w.y - b.z; return u < 2.55 && v < 1.05 && h > 0.14 && h < 1.8; }
vec3 lit(vec3 c, float k) { float m = max(c.r, max(c.g, c.b)); return m > 2.5 || (c.r > 0.3 && c.g + c.b < 0.25 * c.r) ? c * mix(1.0, uG, k) : c; }
void main() {
  vec4 c0 = texture2D(tS, vUv); float z0 = texture2D(tD, vUv).r; vec3 o = c0.rgb; float zo = z0;
  for (int i = 0; i < NC; i++) { if (i >= uN) break; vec4 a = uA[i], b = uB[i], q = uR[i]; if (vUv.x < q.x || vUv.y < q.y || vUv.x > q.z || vUv.y > q.w) continue;
    vec3 w0 = at(vUv, z0); bool me = inCar(w0, a, b); vec3 P = w0;
    if (!me) { vec3 dir = normalize(at(vUv, 0.5) - uCam); vec3 c = vec3(a.x, b.z + 0.7, -a.y); P = uCam + dir * dot(c - uCam, dir); } // 차 밖: 이 방향에서 차와 가장 가까운 점
    vec3 sum = vec3(0.0); float n = 0.0, zm = z0;
    for (int k = 0; k < TP; k++) { float s = (float(k) + 0.5) / float(TP) - 0.5; vec4 h = uVP * vec4(P - vec3(b.x, 0.0, -b.y) * s, 1.0); vec2 uv = clamp(h.xy / h.w * 0.5 + 0.5, 0.0, 1.0); float z = texture2D(tD, uv).r; vec3 t = texture2D(tS, uv).rgb;
      if (inCar(at(uv, z), a, b)) { sum += lit(t, b.w); n += 1.0; zm = min(zm, z); } else sum += me ? t : c0.rgb; }
    if (n > 0.5) { o = sum / float(TP); zo = zm; break; } }
  gl_FragColor = vec4(o, c0.a); gl_FragDepth = zo;
}` }); this.q = new FullScreenQuad(this.m);
  }
  /** cars: [x, y, 방향, 땅 높이, 움직인 x, 움직인 y, 속도]. g: 등불을 밝히는 배 */
  set(cars, g) {
    const U = this.U, c = this.camera; c.updateMatrixWorld(); U.uIP.value.copy(c.projectionMatrixInverse); U.uCW.value.copy(c.matrixWorld); U.uVP.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); U.uCam.value.copy(c.position); U.uG.value = g;
    const p = c.position; let n = 0; for (const k of cars.map(k => [Math.hypot(k[0] - p.x, k[1] + p.z), k]).sort((a, b) => a[0] - b[0])) {
      const [x, y, h, z, dx, dy, v] = k[1]; if (n >= NC || k[0] > 90 || v < 0.2) continue; const R = [9, 9, -9, -9], C = Math.cos(h), S = Math.sin(h); let front = 0, back = 0;
      for (const a of [-2.7, 2.7]) for (const b of [-1.2, 1.2]) for (const e of [0, 1.9]) for (const m of [-0.5, 0.5]) { _v.set(x + C * a - S * b + dx * m, z + e, -(y + S * a + C * b + dy * m), 1).applyMatrix4(U.uVP.value); if (_v.w < 0.2) { back++; continue; } front++; const X = (_v.x / _v.w) * 0.5 + 0.5, Y = (_v.y / _v.w) * 0.5 + 0.5; R[0] = Math.min(R[0], X); R[1] = Math.min(R[1], Y); R[2] = Math.max(R[2], X); R[3] = Math.max(R[3], Y); }
      if (!front || R[2] < 0 || R[0] > 1 || R[3] < 0 || R[1] > 1) continue; if (back) R.splice(0, 4, -1, -1, 2, 2);
      U.uA.value[n].set(x, y, C, S); U.uB.value[n].set(dx, dy, z, Math.min(1, v / 3)); U.uR.value[n].set(...R); n++; }
    U.uN.value = n; this.enabled = n > 0;
  }
  render(r, write, read) { this.U.tS.value = read.texture; this.U.tD.value = read.depthTexture; const auto = r.autoClear; r.autoClear = false; r.setRenderTarget(this.renderToScreen ? null : write); r.clear(false, true, true); this.q.render(r); r.autoClear = auto; }
}
const _v = new THREE.Vector4();
const halton = (i, b) => { let f = 1, x = 0; for (; i > 0; i = Math.floor(i / b)) { f /= b; x += f * (i % b); } return x; };
/** 셔터를 t초 열어 둔다. draw(): 한 번 그린다, aim(): 플레어 자리를 다시 잡는다. 거리의 시간은 t초 흐른다 */
export function expose(D, pass, smear, { t, n, draw, aim, cell, iso }) {
  const { composer, camera: c, traffic: T, sim, renderer: r } = D, i0 = composer.passes.indexOf(pass), rest = composer.passes.slice(i0 + 1), on = rest.map(p => p.enabled), W = r.domElement.width, H = r.domElement.height, h = t / n, C = sim.crowd;
  pass.begin(r, { cell, iso, te: r.toneMappingExposure }); const A = c.aspect;
  const fl = D.flash; if (fl) { fl.enabled = fl.on; fl.rain = D.weather.w; fl.U.uSeed.value = Math.random(); } // 「플래시」
  const was = new Map(), g = Math.max(1, t * 60) ** 0.55; // 등불 줄: 1/60초까지는 그대로, 1/4초 네 배, 1초 아홉 배쯤
  try {
    for (let i = 0; i < n; i++) {
      if (i) { T.step(h); T.t += h; D.syncCars(); if (C.step) { C.step(h); C.t += h; } D.syncWalkers(); } // 평소에는 차가 1/30초씩 끊겨 움직인다. 여기서는 그리는 만큼 잘게
      c.setViewOffset(W, H, halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5, W, H); pass.last = i === n - 1; rest.forEach((p, k) => { p.enabled = pass.last && on[k]; }); aim();
      smear.set(T.cars.map(k => { const [x, y, a, z] = T.pos(k), b = was.get(k); was.set(k, [x, y]); return [x, y, a, z || 0, b ? x - b[0] : Math.cos(a) * k.v * h, b ? y - b[1] : Math.sin(a) * k.v * h, k.v]; }), g); draw();
    }
  } finally { if (fl) fl.enabled = false; smear.enabled = false; c.clearViewOffset(); c.aspect = A; c.updateProjectionMatrix(); rest.forEach((p, k) => { p.enabled = on[k]; }); pass.end(); }
}
