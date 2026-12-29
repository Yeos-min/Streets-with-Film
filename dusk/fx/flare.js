// 비네트와 플레어(2026-12-15, 예오스: 비네트랑 플레어 넣고 → 걷는 화면에 플레어 넣자).
// - PhotoFx: 찍히는 사진용(photo/photographer.js가 찍는 순간에만 켠다). 비네트와 플레어.
// - WalkFlare: 걷는 화면용. 플레어만(비네트는 기획 md 결정대로 걷는 화면에 안 넣는다). 기둥에 가렸다 나올 때 깜빡이지 않게 보이는 정도를 서서히 바꾼다.
// - 비네트: 넓은 렌즈일수록 모서리가 어두워지는 식(cos⁴)의 절반쯤(요즘 넓은 렌즈는 이만큼 보정한다. 그대로 쓰면 14mm에서 모서리가 새까맣다) + 조리개를 열수록 더 어둡다.
// - 플레어: 가로등·전조등이 화면 안이나 바로 밖에 있고 실제로 밝게 보일 때만. 빛 둘레로 퍼지는 뿌연 빛, 화면 가운데를 지나 반대쪽에 맺히는 옅은 상, 조리개를 조였을 때의 빛 갈래.
//   가려진 빛은 그 자리 화면 밝기를 읽어서 뺀다.
// 세기·상의 자리·색·빠르기는 Claude가 정했다(예오스 결정 아님).
import { KINDS } from '../cars/cars.js';
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
const N = 6;
const _v = new THREE.Vector3();
/** 지금 카메라에서 플레어를 만들 수 있는 빛들. D: { W, traffic, sim, day }, o: { x, y, z, mm } 카메라 자리와 렌즈, blocked(ax, ay, bx, by): 벽이 막는가(화면 밖의 빛에만 묻는다) */
export function lights(D, cam, o, blocked) {
  const out = [], on = D.day.s.lampOn; if (on <= 0.05) return out;
  const put = (id, x, y, z, size, pow, col, gh) => { const d = Math.hypot(x - o.x, y - o.y, z - o.z); if (d < 1 || d > 70) return; _v.set(x, z, -y).project(cam); if (_v.z > 1 || _v.z < -1) return; const m = Math.max(Math.abs(_v.x), Math.abs(_v.y)); if (m > 1.35) return; const off = m > 0.98; if (off && (d > 25 || blocked(o.x, o.y, x, y))) return;
    const r = ((size / d) * o.mm) / 24; out.push({ id, x, y, u: _v.x / 2 + 0.5, v: _v.y / 2 + 0.5, r: off ? -1 : Math.min(0.06, Math.max(0.004, r)), s: pow * on * Math.min(1, 14 / d) ** 0.7 * (off ? Math.max(0, 1 - (m - 0.98) / 0.37) : 1) * Math.min(1, (70 - d) / 12), col, gh }); };
  for (const l of D.W.lights) if ((l.kind === 'lamp' || l.kind === 'bohan') && Math.abs(l.a[0] - o.x) < 70 && Math.abs(l.a[1] - o.y) < 70) put(l.a[0] + ',' + l.a[1], l.a[0], l.a[1], (l.gy || 0) + l.h, l.kind === 'lamp' ? 0.35 : 0.2, l.kind === 'lamp' ? 1 : 0.55, l.tone ? [[1, 0.62, 0.25], [0.8, 1, 0.9], [0.84, 1, 0.9]][l.tone - 1] : [1, 0.93, 0.8], 0.8);
  for (const c of D.traffic.cars) { if (c === D.cab?.car) continue; const dx = o.x - c.x, dy = o.y - c.y, d = Math.hypot(dx, dy) || 1; if (d > 70) continue; const ux = Math.cos(c.h), uy = Math.sin(c.h), f = (dx * ux + dy * uy) / d; if (f < -0.5 && d < 40) { const g = c.up > 0.3 ? c.z : D.sim.ground(c.x, c.y), L = KINDS[c.kind]?.lamp || KINDS.kiri.lamp, br = c.a < -0.4 || c.v < 0.3; for (const k of [-L.tz, L.tz]) put('t' + c.id + k, c.x + ux * L.tx - uy * k, c.y + uy * L.tx + ux * k, g + L.ty, 0.12, (br ? 0.34 : 0.13) * ((-f - 0.5) / 0.5) ** 1.2, [1, 0.1, 0.04], 0.5); } /* 위는 뒷등(2026-12-17) */ if (f < 0.6) continue; const g = c.up > 0.3 ? c.z : D.sim.ground(c.x, c.y); const Q9 = KINDS[c.kind]?.lamp, hx = Q9?.hx || 2.05, hz = Q9?.hz || 0.6; for (const k of [-hz, hz]) put('c' + c.id + k, c.x + ux * hx - uy * k, c.y + uy * hx + ux * k, g + (Q9?.hy || 0.66), 0.15, 0.42 * ((f - 0.6) / 0.4) ** 1.5, [0.95, 0.97, 1], 1); }
  return out;
}

export class PhotoFx extends Pass {
  constructor(defines = {}) {
    super(); this.enabled = false; const v4 = () => Array.from({ length: N }, () => new THREE.Vector4());
    this.U = { tDiffuse: { value: null }, tVis: { value: null }, uL: { value: v4() }, uC: { value: v4() }, uAsp: { value: 1.5 }, uK: { value: 1 }, uMM: { value: 35 }, uF: { value: 2.8 }, uV: { value: 1 }, uFl: { value: 1 } };
    this.mat = new THREE.ShaderMaterial({ uniforms: this.U, defines: { N, HALO: '0.015 / (0.035 + d * d * 3.2) + 0.026 * exp(-d * 1.6)', RAY: 'exp(-d * 13.0)', RAYF: '2.8', ...defines }, depthTest: false, depthWrite: false, toneMapped: false,
      vertexShader: `uniform sampler2D tDiffuse, tVis; uniform vec4 uL[N]; uniform float uAsp; varying vec2 vUv; varying float vA, vB, vC, vD, vE, vF;
float see(vec4 l) { if (l.w <= 0.0) return 0.0; if (l.z < 0.0) return 0.6; float m = 0.0; for (int i = 0; i < 9; i++) { float a = float(i) * 2.4, r = l.z * sqrt(float(i) / 9.0); vec3 c = textureLod(tDiffuse, l.xy + vec2(cos(a) / uAsp, sin(a)) * r, 0.0).rgb; m = max(m, min(8.0, max(dot(c, vec3(0.2126, 0.7152, 0.0722)), c.r * 0.55))); } return smoothstep(0.9, 3.0, m); }
void main() { vUv = uv;
#ifdef SMOOTH
  vA = texelFetch(tVis, ivec2(0, 0), 0).r; vB = texelFetch(tVis, ivec2(1, 0), 0).r; vC = texelFetch(tVis, ivec2(2, 0), 0).r; vD = texelFetch(tVis, ivec2(3, 0), 0).r; vE = texelFetch(tVis, ivec2(4, 0), 0).r; vF = texelFetch(tVis, ivec2(5, 0), 0).r;
#else
  vA = see(uL[0]); vB = see(uL[1]); vC = see(uL[2]); vD = see(uL[3]); vE = see(uL[4]); vF = see(uL[5]);
#endif
  gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: `uniform sampler2D tDiffuse; uniform vec4 uL[N], uC[N]; uniform float uAsp, uK, uMM, uF, uV, uFl; varying vec2 vUv; varying float vA, vB, vC, vD, vE, vF;
float hex(vec2 p, float r) { p = abs(p); float d = max(p.x * 0.866 + p.y * 0.5, p.y); return (1.0 - smoothstep(r * 0.55, r * 1.05, d)) * (0.7 + 0.3 * smoothstep(r * 0.2, r * 0.9, d)); }
vec3 one(vec2 p, vec4 l, vec4 col, float see) {
  float s = l.w * see; if (s < 0.002) return vec3(0.0); vec2 q = (l.xy - 0.5) * vec2(uAsp, 1.0) * uK, v = p - q; float d = length(v); vec3 c = vec3(0.0);
  c += col.rgb * (HALO) * smoothstep(1.6, 0.3, d);               // 뿌연 빛
  float st = smoothstep(RAYF, 5.6, uF); if (st > 0.0) { float a = atan(v.y, v.x); c += col.rgb * st * 0.55 * pow(abs(cos(a * 4.0)), 70.0) * RAY; } // 조리개 여덟 날
  float g = (l.z < 0.0 ? 0.0 : 1.0) * smoothstep(0.06, 0.3, length(q));                                              // 상: 빛이 가운데에서 벗어났을 때
  if (g > 0.0) { c += g * (vec3(0.25, 0.9, 1.0) * hex(p + q * 0.42, 0.05) * 0.034 + vec3(1.0, 0.62, 0.25) * hex(p + q * 0.68, 0.026) * 0.036 + vec3(0.45, 1.0, 0.6) * hex(p + q * 1.05, 0.095) * 0.018 + vec3(0.65, 0.4, 1.0) * hex(p + q * 1.5, 0.15) * 0.013 + vec3(0.3, 0.6, 1.0) * hex(p - q * 0.45, 0.034) * 0.024) * col.a; }
  return c * s;
}
void main() {
  vec4 src = texture2D(tDiffuse, vUv); vec3 c = src.rgb; vec2 p = (vUv - 0.5) * vec2(uAsp, 1.0) * uK;
  if (uFl > 0.0) c += uFl * (one(p, uL[0], uC[0], vA) + one(p, uL[1], uC[1], vB) + one(p, uL[2], uC[2], vC) + one(p, uL[3], uC[3], vD) + one(p, uL[4], uC[4], vE) + one(p, uL[5], uC[5], vF));
  float t = length(p) * 24.0 / uMM, r = length(p) / 0.9, o = mix(0.5, 0.14, smoothstep(1.2, 5.6, uF)); // r = 1이 3:2 사진의 모서리
  c *= mix(1.0, mix(1.0, pow(1.0 / (1.0 + t * t), 2.0), 0.45) * (1.0 - o * r * r * (0.4 + 0.6 * r)), uV);
  gl_FragColor = vec4(c, src.a);
}` });
    this.q = new FullScreenQuad(this.mat);
  }
  /** 찍기 직전: 빛이 나는 것들을 화면 자리로 옮긴다. D: __dusk, cam: 찍을 카메라, o: 구도, blocked: 벽이 막는가 */
  aim(D, cam, o, blocked) {
    const A = cam.aspect; this.U.uAsp.value = A; this.U.uK.value = A < 1.5 ? 1.5 / A : 1; this.U.uMM.value = o.mm; this.U.uF.value = o.f;
    const out = lights(D, cam, o, blocked); out.sort((a, b) => b.s - a.s); const sum = out.slice(0, N).reduce((a, l) => a + l.s, 0), cap = sum > 0.6 ? 0.6 / sum : 1; for (const l of out) l.s *= cap; // 다 더해도 이만큼까지: 빛이 여럿이어도 화면이 뿌옇게 묻히지 않게
    for (let i = 0; i < N; i++) { const l = out[i]; this.U.uL.value[i].set(l ? l.u : 0, l ? l.v : 0, l ? l.r : 0, l ? l.s * (i < 3 ? 1 : 0.6) : 0); this.U.uC.value[i].set(...(l ? l.col : [0, 0, 0]), l ? l.gh : 0); }
  }
  render(r, write, read) { this.U.tDiffuse.value = read.texture; r.setRenderTarget(this.renderToScreen ? null : write); this.q.render(r); }
  dispose() { this.mat.dispose(); this.q.dispose(); }
}

/** 걷는 화면의 플레어. 빛마다 자리(칸)를 하나 잡아 두고, 세기와 보이는 정도를 시간에 따라 부드럽게 바꾼다. 켜진 빛이 없으면(낮) 이 단계는 통째로 건너뛴다 */
export class WalkFlare extends PhotoFx {
  constructor({ gain = 1 } = {}) {
    super({ SMOOTH: 1, HALO: '0.2 * exp(-d * 24.0)', RAY: '(l.z < 0.0 ? 0.0 : exp(-d / (l.z * 3.0 + 0.002)))', RAYF: '4.0' }); // 걷는 화면은 빛 바로 둘레만 번진다(2026-12-15, 예오스: 뿌연 빛번짐이 너무 강하다, 육각형 상이 좋아서 넣은 것). 화면을 덮던 넓은 막은 뺐고 상과 빛 갈래는 그대로
    this.gain = gain; this.slots = Array.from({ length: N }, () => ({ id: null, s: 0, fresh: 0, l: null })); this.U.uV.value = 0; this.k = 1;
    const rt = () => new THREE.WebGLRenderTarget(N, 1, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.vis = [rt(), rt()];
    this.mVis = new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null }, tPrev: { value: null }, uL: this.U.uL, uFresh: { value: new Float32Array(N) }, uT: { value: 1 }, uAsp: this.U.uAsp }, defines: { N }, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `uniform sampler2D tDiffuse, tPrev; uniform vec4 uL[N]; uniform float uFresh[N], uT, uAsp;
void main() { int k = int(gl_FragCoord.x); vec4 l = uL[k]; float p = uFresh[k] > 0.5 ? 0.0 : texelFetch(tPrev, ivec2(k, 0), 0).r, m = 0.0;
  if (l.z < 0.0) m = 0.6; else if (l.w > 0.0) { for (int i = 0; i < 9; i++) { float a = float(i) * 2.4, r = l.z * sqrt(float(i) / 9.0); vec3 c = textureLod(tDiffuse, l.xy + vec2(cos(a) / uAsp, sin(a)) * r, 0.0).rgb; m = max(m, min(8.0, max(dot(c, vec3(0.2126, 0.7152, 0.0722)), c.r * 0.55))); } m = smoothstep(0.9, 3.0, m); }
  gl_FragColor = vec4(mix(p, m, uT), 0.0, 0.0, 1.0); }` });
  }
  /** 매 프레임, 그리기 전에. dt < 0이면 바로 맞춘다(캡처). f: 조리개(0 = 끔) */
  step(dt, D, cam, f) {
    const p = cam.position, o = { x: p.x, y: -p.z, z: p.y, mm: 12 / Math.tan((cam.fov * Math.PI) / 360) }, A = cam.aspect, segs = D.W.segs, snap = dt < 0, kt = snap ? 1 : 1 - Math.exp(-dt * 7);
    const blocked = (ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay; for (const s of segs) { if (s[2]) continue; const a = s[0], b = s[1], ex = b[0] - a[0], ey = b[1] - a[1], den = dx * ey - dy * ex; if (Math.abs(den) < 1e-9) continue; const t = ((a[0] - ax) * ey - (a[1] - ay) * ex) / den, u = ((a[0] - ax) * dy - (a[1] - ay) * dx) / den; if (t > 0.001 && t < 0.97 && u >= 0 && u <= 1) return true; } return false; };
    this.U.uAsp.value = A; this.U.uK.value = Math.max(1, 1 / A); this.U.uMM.value = o.mm; this.U.uF.value = f || 1; // 빛 갈래는 조리개를 f4보다 조였을 때만, 길이는 빛이 보이는 크기에 맞춘다(2026-12-15, 예오스: 빛 갈라짐이 이렇게까지 심하다고?). 예전에는 조리개를 꺼도 f4로 쳐서 먼 작은 등에도 같은 길이로 붙었다. 일부러 넣는 별은 크로스 필터가 한다
    cam.updateMatrixWorld(); const now = lights(D, cam, o, blocked); for (const l of now) l.s = l.s ** 1.5; now.sort((a, b) => b.s - a.s); // 가까운 빛이 도드라지게
    const by = new Map(now.map(l => [l.id, l])), top = []; for (let i = 0; i < now.length && i < 16 && top.length < N; i++) { const l = now[i]; if (l.r < 0 || !blocked(o.x, o.y, l.x, l.y)) top.push(l); } // 벽 뒤의 빛이 칸과 세기를 차지하지 않게
    const sum = top.reduce((a, l) => a + l.s, 0), cap = (sum > 0.65 ? 0.65 / sum : 1) * 1.4 * this.gain, want = new Set(top.map(l => l.id)); let live = false;
    if (snap) for (const q of this.slots) q.id = null;
    for (const q of this.slots) { q.fresh = 0; if (q.id !== null) { const l = by.get(q.id); if (l) q.l = l; q.s += ((l && want.has(q.id) ? l.s * cap : 0) - q.s) * kt; if (!l && q.s > 0 && !snap) q.s *= 0.7; if (q.s < 0.004 && !(l && want.has(q.id))) q.id = null; } } // 화면을 벗어난 빛은 마지막 자리에서 빨리 사라진다
    const held = new Set(this.slots.map(q => q.id)); for (const l of top) { if (held.has(l.id)) continue; const q = this.slots.find(z => z.id === null); if (!q) break; Object.assign(q, { id: l.id, l, s: snap ? l.s * cap : 0.005, fresh: 1 }); }
    this.slots.forEach((q, i) => { const on = q.id !== null, l = q.l; if (on) live = true; this.U.uL.value[i].set(on ? l.u : 0, on ? l.v : 0, on ? l.r : 0, on ? q.s : 0); this.U.uC.value[i].set(...(on ? l.col : [0, 0, 0]), on ? l.gh : 0); this.mVis.uniforms.uFresh.value[i] = q.fresh; });
    this.k = snap ? 1 : 1 - Math.exp(-dt * 12); this.enabled = live && this.gain > 0;
  }
  render(r, write, read) {
    const u = this.mVis.uniforms; u.tDiffuse.value = read.texture; u.tPrev.value = this.vis[0].texture; u.uT.value = this.k; this.q.material = this.mVis; r.setRenderTarget(this.vis[1]); this.q.render(r); this.vis.reverse();
    this.U.tVis.value = this.vis[0].texture; this.q.material = this.mat; super.render(r, write, read);
  }
  dispose() { super.dispose(); this.mVis.dispose(); this.vis.forEach(t => t.dispose()); }
}
