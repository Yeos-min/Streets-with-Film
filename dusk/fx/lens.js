// 카메라: 화각(렌즈 mm), 조리개(f값), 미스트 필터. 이 작품의 1인칭은 눈이 아니라 카메라다(예오스).
// - 화각과 흐림은 35mm 필름 카메라(36×24mm)의 식 그대로다. 그래서 넓은 렌즈는 f1.4여도 거의 안 흐리고, 긴 렌즈일수록 보케가 커진다.
// - 초점은 AF(와이드·터치·중앙, 2026-12-11 예오스가 와이드·터치를 더함)로 천천히 맞거나, 정한 거리에 둔다.
//   와이드: 화면 가운데 넓은 칸(가로 20~80%, 세로 30~70%)에서 땅을 뺀 가장 가까운 것. 터치: 누른 곳(마우스가 잠겨 있으면 가운데)을 계속 따라 맞춘다. 중앙: 예전 방식(가운데 다섯 점 중 가까운 것). 흐림은 톤 매핑 전의 밝기로 계산해서 불빛이 동그랗게 남는다.
// - 블랙 미스트: 밝은 빛만 부드럽게 번지고 검은 곳은 검다. 화이트 미스트: 화면 전체가 뿌옇게 번지고 검은 곳도 뜬다.
// - 크로스 필터(2026-12-12, 예오스): 밝은 불빛에서 빛줄기가 4·6·8갈래로 뻗는다. 4분의 1 크기 그림에서 줄마다 세 번 늘여 그린다(가볍다).
// - 버블 보케(2026-12-12, 예오스): 흐린 불빛의 원이 가운데는 옅고 테두리가 밝은 비눗방울 모양이 된다(조리개를 열었을 때만 보인다). 흐림 계산에 무게만 더한다.
// - 전부 끄면 이 단계는 통째로 건너뛴다. 처음 값은 20mm, 조리개 끔, 필터 끔(전과 같은 화면).
// 세기, 단계, 판의 모양, 마우스 휠은 Claude가 정했다(예오스 결정 아님).
// 노출은 AUTO(1)와 직접(0) 둘이다. 수동(M)은 2026-12-17에 뺐다(예오스: 왜 있는지 모르겠다)
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

export const MM = [14, 16, 18, 20, 24, 28, 35, 50, 70, 85], FN = [0, 8, 5.6, 4, 2.8, 2, 1.4, 1.2], MIST = ['끔', '블랙', '화이트'], AF = ['와이드', '터치', '중앙'], STAR = [0, 4, 6, 8], BOKEH = ['보통', '버블'];
const STAR_A = Math.PI / 4, STAR_T = 1.6; // 크로스 필터: 첫 줄의 각도(45°), 빛줄기가 생기는 밝기(톤 매핑 전). Claude가 정했다
/** 「사진」(자동 촬영·롤·셔터 칸)을 쓰는가. 2026-12-16부터 늘 켜져 있다(예오스: 기본값으로). 주소 ?photo=0이면 끈다. 시점을 정해 여는 캡처(?pos)와 필름 비교(?lutsheet)에서는 안 쓴다 */
export const photoOn = q => q.get('photo') !== '0' && !q.has('pos') && !q.has('lutsheet');
export const EVM = 6, evText = n => (n > 0 ? '+' : n < 0 ? '-' : '') + (Math.round((Math.abs(n) * 10) / 3) / 10).toFixed(1); // 「노출」(2026-12-16, 예오스) ±2스톱, 3분의 1스톱씩(필름 카메라의 노출 보정 다이얼과 같다). 값은 3분의 1스톱의 개수
export const SHUT = [0, 1, 1 / 2, 1 / 4, 1 / 8, 1 / 15, 1 / 30, 1 / 60, 1 / 125, 1 / 250, 1 / 500, 1 / 1000], shutText = t => (!t ? 'AUTO' : t >= 1 ? t + '"' : '1/' + Math.round(1 / t)); // 「셔터스피드」(2026-12-16, 예오스) 초. 0은 자동. 사진에만 들어간다(photo/shutter.js)
export const FOCUS = [0, 1, 1.5, 2, 3, 5, 8, 15, 40]; // 「UI」 2단계(2026-12-15): LCD 판(ui/lcd.js)이 읽는다
const MAXC = 0.045, LEVELS = 6, KEY = 'dusk.lens'; // 흐림 반지름 상한(화면 높이의 배), 번짐 단계 수
const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const COC = `uniform sampler2D tDepth, tFocus; uniform float uNear, uFar, uK, uMax;
float dist(vec2 uv) { float z = texture2D(tDepth, uv).r; return uNear * uFar / (uFar - z * (uFar - uNear)); }
float coc(float d, float s) { return min(uMax, uK * abs(d - s) / (d * max(s - 0.05, 0.2))); } // 흐린 원의 반지름(화면 높이의 배)
`;
const mat = (fs, uniforms, defines = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 vUv;\n' + fs, uniforms, defines, depthTest: false, depthWrite: false, toneMapped: false });
const U = v => ({ value: v });

export class LensPass extends Pass {
  constructor(camera, taps) {
    super(); this.camera = camera; this.af = 0; this.pt = new THREE.Vector2(0.5, 0.5); this.f = 0; this.mist = 0; this.amount = 0.5; this.focus = 0; this.star = 0; this.starAmt = 0.5; this.bubble = 0; this.enabled = false;
    const rt = () => new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false });
    const two = () => new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false, count: 2 }); // 0: 초점 자리와 그 뒤, 1: 초점보다 앞(색 × 덮는 정도, 덮는 정도)
    this.half = rt(); this.blur = two(); this.raw = two(); this.chain = Array.from({ length: LEVELS }, rt); this.up = Array.from({ length: LEVELS - 1 }, rt);
    this.sBright = rt(); this.sA = rt(); this.sB = rt(); this.sSum = rt(); // 크로스 필터: 밝은 곳, 늘이기 두 장, 줄을 다 더한 것(전부 4분의 1 크기)
    this.tile = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false })); // 흐림 크기 지도: 칸(반 크기 그림의 16×16점)마다 그 둘레에서 가장 큰 흐림
    this.foc = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })); this.first = true;
    const S = this.S = { tDepth: U(null), tFocus: U(null), uNear: U(0.1), uFar: U(1000), uK: U(0), uMax: U(MAXC), uAspect: U(1) };
    // 초점(AF): 고른 거리에 천천히 맞는다. 와이드는 땅(높이 0.25m 아래)과 하늘(400m 너머)을 빼고 가장 가까운 것을 잡는다.
    this.mFocus = mat(COC + `uniform float uT, uFix, uMode, uMinD; float dst(vec2 uv) { float e = dist(uv); return e < uMinD ? 9e3 : e; } // uMinD: 차 안에서는 유리·실내에 초점을 잡지 않는다(cars/cab.js)
uniform vec2 uPt; uniform mat4 uIP, uCW;
float wy(vec2 uv) { vec4 v = uIP * vec4(uv * 2.0 - 1.0, texture2D(tDepth, uv).r * 2.0 - 1.0, 1.0); v /= v.w; return (uCW * v).y; }
void main() {
  float d = 1e4;
  if (uMode < 0.5) {
    for (int i = 0; i < 9; i++) for (int j = 0; j < 5; j++) { vec2 uv = vec2(0.2 + 0.075 * float(i), 0.3 + 0.1 * float(j)); float e = dst(uv); if (e < 400.0 && wy(uv) > 0.25) d = min(d, e); }
    if (d > 9e3) d = dst(vec2(0.5));
  } else if (uMode < 1.5) d = dst(uPt);
  else { float o = 0.03; d = min(d, dst(vec2(0.5))); d = min(d, dst(vec2(0.5 + o, 0.5))); d = min(d, dst(vec2(0.5 - o, 0.5))); d = min(d, dst(vec2(0.5, 0.5 + o))); d = min(d, dst(vec2(0.5, 0.5 - o))); }
  if (uFix > 0.0) d = uFix;
  float p = texture2D(tFocus, vec2(0.5)).r; gl_FragColor = vec4(1.0 / mix(1.0 / max(p, 0.3), 1.0 / clamp(d, 0.6, 500.0), uT), 0.0, 0.0, 1.0);
}`, { ...S, uT: U(1), uMinD: U(0), uFix: U(0), uMode: U(0), uPt: U(new THREE.Vector2(0.5, 0.5)), uIP: U(new THREE.Matrix4()), uCW: U(new THREE.Matrix4()) });
    this.mHalf = mat(COC + 'uniform sampler2D tDiffuse; void main() { float s = texture2D(tFocus, vec2(0.5)).r; gl_FragColor = vec4(clamp(texture2D(tDiffuse, vUv).rgb, 0.0, 24.0), dist(vUv)); }', { ...S, tDiffuse: U(null) });
    // 「흐림 크기 지도」(2026-12-15): 예전에는 어디서나 가장 큰 원(uR)에 점을 뿌려서, 실제 흐림이 그보다 작으면 몇 점만 쓰여 보케가 점점이 깨졌다. 칸마다 그 둘레의 가장 큰 흐림을 구해 그 크기에만 뿌린다
    this.mTile = mat(COC + 'uniform sampler2D tHalf; uniform vec2 uPx; uniform float uR; void main() { float s = texture2D(tFocus, vec2(0.5)).r; vec2 m = vec2(0.0); for (int i = 0; i < 8; i++) for (int j = 0; j < 8; j++) { float d = texture2D(tHalf, vUv + (vec2(float(i), float(j)) * 2.0 - 7.0) * uPx).a, k = coc(d, s); m = max(m, vec2(k, d < s ? k : 0.0)); } gl_FragColor = vec4(min(m, vec2(uR)), 0.0, 1.0); }', { ...S, tHalf: U(null), uPx: U(new THREE.Vector2()), uR: U(MAXC) });
    this.mWide = mat('uniform sampler2D tSrc; uniform vec2 uPx; uniform float uAspect; void main() { vec2 m = vec2(0.0); for (int i = -3; i <= 3; i++) for (int j = -3; j <= 3; j++) { vec2 o = vec2(float(i), float(j)), g = max(abs(o) - 1.0, 0.0) * uPx * vec2(uAspect, 1.0); vec2 k = texture2D(tSrc, vUv + o * uPx).rg; float l = length(g); m = max(m, k * step(vec2(l), k)); } gl_FragColor = vec4(m, 0.0, 1.0); }', { tSrc: U(null), uPx: U(new THREE.Vector2()), uAspect: S.uAspect });
    // 흐림: 황금각 나선으로 뿌린 점을 모은다. 뒤에 있는 흐린 것이 앞의 또렷한 것 위로 번지지 않게 거른다.
    // 「버블 보케」 uBub > 0: 흐린 원 안에서 그 원의 테두리에 가까운 점일수록 무게를 크게, 가운데는 작게 준다(uBub = 0이면 전과 같은 계산)
    // 「앞 흐림」(2026-12-15, 예오스: 근경이 비교적 선명하다): 예전에는 픽셀마다 자기 거리의 흐림만 봐서, 초점 맞은 배경 앞의 기둥·간판은 안쪽만 흐리고 윤곽이 칼같이 남았다. 초점보다 앞에 있는 것을 따로 모아 덮는 정도까지 구하고, 배경 위로 번지게 얹는다. 윤곽 안쪽에 비치는 배경은 둘레의 배경 색으로 채운다
    this.mBlur = mat(COC + `uniform sampler2D tHalf, tTile; uniform float uAspect, uH, uBub; layout(location = 0) out vec4 oFar; layout(location = 1) out vec4 oNear;
float nearOf(float d, float k, float s) { return d < s ? smoothstep(0.7, 2.2, k * uH) : 0.0; }
float area(float k, float lo) { k = max(k, lo); return 1e-4 / (k * k); } // 큰 원일수록 옅다: 원 하나가 가진 빛의 양은 같다
void main() {
  vec2 T = texture2D(tTile, vUv).rg; float uR = max(T.r * 1.06, 0.0012), kN = T.g;
  float s = texture2D(tFocus, vec2(0.5)).r; vec4 c = texture2D(tHalf, vUv); float cc = coc(c.a, s), nc = nearOf(c.a, cc, s), n = max(1.0 - nc, 0.001), soft = uR / sqrt(float(TAPS)); vec3 sum = c.rgb * n; float lo = soft * 1.5, gB = area(kN, lo), aN = nc * area(cc, lo), aB = (1.0 - nc) * gB, wN = aN; vec3 sN = c.rgb * wN;
  for (int i = 0; i < TAPS; i++) {
    float r = uR * sqrt((float(i) + 0.5) / float(TAPS)), a = float(i) * 2.39996323; vec4 q = texture2D(tHalf, vUv + vec2(cos(a) / uAspect, sin(a)) * r);
    float k0 = coc(q.a, s), k = k0, nq = nearOf(q.a, k0, s); if (q.a > c.a) k = min(k, cc * 2.0);
    float inside = max(smoothstep(r - soft, r + soft, k), nc), t = r / max(k, 1e-5), rim = smoothstep(0.68, 0.92, t) * (1.0 - smoothstep(1.0, 1.15, t));
    float w = mix(1.0, mix(1.0, mix(0.12, 9.0, rim), uBub), inside) * (1.0 - nq);
    sum += mix(sum / n, q.rgb, inside) * w; n += w;
    if (kN > 0.0) { float iN = smoothstep(r - soft, r + soft, k0) * nq * area(k0, lo), tN = r / max(k0, 1e-5), rN = smoothstep(0.68, 0.92, tN) * (1.0 - smoothstep(1.0, 1.15, tN)), v = iN * mix(1.0, mix(0.12, 9.0, rN), uBub); sN += q.rgb * v; wN += v; aN += iN; aB += smoothstep(r - soft, r + soft, kN) * (1.0 - nq) * gB; }
  }
  float al = aN / max(aN + aB, 1e-7); oFar = vec4(sum / n, 1.0); oNear = vec4(sN / max(wN, 1e-7) * al, al);
}`, { ...S, tHalf: U(null), tTile: U(null), uH: U(1), uBub: U(0) }, { TAPS: taps }); this.mBlur.glslVersion = THREE.GLSL3;
    // 작은 불빛이 점점이 찍힌 것처럼 보이지 않게, 뿌린 점 사이의 틈을 한 번 메운다
    this.mFill = mat('uniform sampler2D tRaw, tRawN, tTile; uniform float uAspect, uK2; layout(location = 0) out vec4 oFar; layout(location = 1) out vec4 oNear; void main() { float uGap = texture2D(tTile, vUv).r * uK2; vec3 c = texture2D(tRaw, vUv).rgb; vec4 m = texture2D(tRawN, vUv); for (int i = 0; i < 14; i++) { float r = uGap * sqrt((float(i) + 1.0) / 14.0), a = float(i) * 2.39996323 + 0.7; vec2 u = vUv + vec2(cos(a) / uAspect, sin(a)) * r; c += texture2D(tRaw, u).rgb; m += texture2D(tRawN, u); } oFar = vec4(c / 15.0, 1.0); oNear = m / 15.0; }', { tRaw: U(null), tRawN: U(null), tTile: U(null), uAspect: S.uAspect, uK2: U(0) }); this.mFill.glslVersion = THREE.GLSL3;
    this.mDown = mat('uniform sampler2D tSrc, tN; uniform vec2 uPx; uniform float uN; vec3 at(vec2 u) { vec3 c = clamp(texture2D(tSrc, u).rgb, 0.0, 64.0); /* 음수·깨진 값이 번지지 않게(2026-12-23). 지우는 패스(sanitize.js)는 이 뒤에 있다 */ if (uN > 0.5) { vec4 n = texture2D(tN, u); c = c * (1.0 - n.a) + n.rgb; } return c; } void main() { vec3 c = at(vUv) * 4.0; for (int i = 0; i < 4; i++) { vec2 o = vec2(i < 2 ? -1.0 : 1.0, (i == 0 || i == 2) ? -1.0 : 1.0); c += at(vUv + o * uPx); } gl_FragColor = vec4(min(c / 8.0, vec3(16.0)), 1.0); }', { tSrc: U(null), tN: U(null), uN: U(0), uPx: U(new THREE.Vector2()) });
    this.mUp = mat('uniform sampler2D tLow, tHigh; uniform vec2 uPx; uniform float uW; void main() { vec3 c = vec3(0.0); for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) { float w = (i == 0 ? 2.0 : 1.0) * (j == 0 ? 2.0 : 1.0); c += texture2D(tLow, vUv + vec2(float(i), float(j)) * uPx).rgb * w; } gl_FragColor = vec4(mix(texture2D(tHigh, vUv).rgb, c / 16.0, uW), 1.0); }', { tLow: U(null), tHigh: U(null), uPx: U(new THREE.Vector2()), uW: U(0.6) });
    // 「크로스 필터」 빨간 불(뒷등·신호)은 밝기 값이 낮게 나와 빠졌다. 빨강은 따로 쳐서 넣는다(2026-12-17, 예오스). 밝은 곳만 4분의 1 크기로(네 점의 평균, 문턱을 넘는 만큼만)
    this.mStarB = mat('uniform sampler2D tSrc; uniform vec2 uPx; uniform float uT; void main() { vec3 c = vec3(0.0); for (int i = 0; i < 4; i++) { vec2 o = vec2(i < 2 ? -1.0 : 1.0, (i == 0 || i == 2) ? -1.0 : 1.0); vec3 x = clamp(texture2D(tSrc, vUv + o * uPx).rgb, 0.0, 24.0); float l = max(dot(x, vec3(0.2126, 0.7152, 0.0722)), x.r * 0.75); c += x * max(0.0, l - uT) / max(l, 1e-4); } gl_FragColor = vec4(c * 0.25, 1.0); }', { tSrc: U(null), uPx: U(new THREE.Vector2()), uT: U(STAR_T) });
    // 줄 하나를 양쪽으로 늘인다(Kawase의 빛줄기: 세 번, 칸 간격 1·4·16, 멀수록 약하게). 마지막 번은 합에 더한다
    const STREAK = 'uniform sampler2D tSrc; uniform vec2 uDir; uniform float uStep, uFall; void main() { vec3 c = vec3(0.0); float n = 0.0; for (int i = -3; i <= 3; i++) { float w = pow(uFall, abs(float(i)) * uStep); c += texture2D(tSrc, vUv + uDir * float(i) * uStep).rgb * w; n += w; } gl_FragColor = vec4(c / n * (1.0 + 0.6 * uStep / 16.0), 1.0); }';
    this.mStarS = mat(STREAK, { tSrc: U(null), uDir: U(new THREE.Vector2()), uStep: U(1), uFall: U(0.9) });
    this.mStarAdd = mat(STREAK, { tSrc: U(null), uDir: U(new THREE.Vector2()), uStep: U(16), uFall: U(0.9) }); this.mStarAdd.blending = THREE.AdditiveBlending; this.mStarAdd.transparent = true;
    this.mOut = mat(COC + `uniform sampler2D tDiffuse, tBlur, tNear, tMist, tStar; uniform float uDof, uMist, uAmt, uH, uStar;
void main() {
  vec4 src = texture2D(tDiffuse, vUv); vec3 c = max(src.rgb, 0.0);
  if (uDof > 0.5) { float px = coc(dist(vUv), texture2D(tFocus, vec2(0.5)).r) * uH; c = mix(c, texture2D(tBlur, vUv).rgb, smoothstep(0.7, 2.2, px)); vec4 n = texture2D(tNear, vUv); c = c * (1.0 - n.a) + n.rgb; }
  if (uMist > 0.5) {
    vec3 m = texture2D(tMist, vUv).rgb; float l = dot(m, vec3(0.2126, 0.7152, 0.0722));
    if (uMist < 1.5) c = c * (1.0 - 0.18 * uAmt) + m * (l / (l + 0.35)) * 0.62 * uAmt; // 블랙: 어두운 번짐은 필터의 검은 알갱이가 먹는다
    else c = mix(c, m, 0.5 * uAmt) + vec3(0.016, 0.018, 0.022) * uAmt;                    // 화이트: 빛의 일부가 화면 전체로 흩어진다
  }
  if (uStar > 0.0) c += texture2D(tStar, vUv).rgb * uStar;
  gl_FragColor = vec4(c, src.a);
}`, { ...S, tDiffuse: U(null), tBlur: U(null), tNear: U(null), tMist: U(null), tStar: U(null), uDof: U(0), uMist: U(0), uAmt: U(0), uH: U(1), uStar: U(0) });
    this.q = new FullScreenQuad(); this.last = 0;
  }
  setSize(w, h) {
    this.h = h; this.S.uAspect.value = w / h; const s = (t, k) => t.setSize(Math.max(1, Math.round(w / k)), Math.max(1, Math.round(h / k)));
    s(this.half, 2); s(this.blur, 2); s(this.raw, 2); this.chain.forEach((t, i) => s(t, 2 << i)); this.up.forEach((t, i) => s(t, 2 << i)); for (const t of [this.sBright, this.sA, this.sB, this.sSum]) s(t, 4); this.tile.forEach(t => s(t, 32));
  }
  draw(r, m, target) { this.q.material = m; r.setRenderTarget(target); this.q.render(r); }
  render(r, write, read) {
    const S = this.S, cam = this.camera, now = performance.now(), dt = Math.min(0.2, (now - this.last) / 1000); this.last = now;
    const dof = this.f > 0 && !!read.depthTexture; S.tDepth.value = read.depthTexture; S.uNear.value = cam.near; S.uFar.value = cam.far;
    let sharp = read.texture;
    if (dof) {
      const mm = 12 / Math.tan((cam.fov * Math.PI) / 360) * (cam.aspect < 1 ? 1.5 : 1), side = cam.aspect < 1 ? 36 : 24; // 지금 화각에 해당하는 렌즈
      S.uK.value = (mm * mm) / this.f / 1000 / side / 2; const R = this.mTile.uniforms.uR;
      S.tFocus.value = this.foc[0].texture; const FU = this.mFocus.uniforms; FU.uMode.value = this.af; FU.uPt.value.copy(this.pt); FU.uIP.value.copy(cam.projectionMatrixInverse); FU.uCW.value.copy(cam.matrixWorld); FU.uFix.value = this.focus; FU.uMinD.value = this.minD || 0; this.mFocus.uniforms.uT.value = this.first ? 1 : 1 - Math.exp(-dt * 5); if (!this.hold || this.first) { this.draw(r, this.mFocus, this.foc[1]); this.foc.reverse(); } /* hold: 사진을 찍는 동안 초점을 붙잡는다 */ this.first = false; S.tFocus.value = this.foc[0].texture;
      this.mHalf.uniforms.tDiffuse.value = read.texture; this.draw(r, this.mHalf, this.half);
      R.value = Math.min(MAXC, S.uK.value / 0.55);
      const T = this.mTile.uniforms, G = this.mWide.uniforms; T.tHalf.value = this.half.texture; T.uPx.value.set(1 / this.half.width, 1 / this.half.height); this.draw(r, this.mTile, this.tile[0]); G.tSrc.value = this.tile[0].texture; G.uPx.value.set(1 / this.tile[0].width, 1 / this.tile[0].height); this.draw(r, this.mWide, this.tile[1]); this.mBlur.uniforms.tTile.value = this.mFill.uniforms.tTile.value = this.tile[1].texture;
      this.mBlur.uniforms.tHalf.value = this.half.texture; this.mBlur.uniforms.uBub.value = this.bubble; this.mBlur.uniforms.uH.value = this.h; this.draw(r, this.mBlur, this.raw);
      const F = this.mFill.uniforms; F.tRaw.value = this.raw.textures[0]; F.tRawN.value = this.raw.textures[1]; F.uK2.value = 1.9 / Math.sqrt(this.mBlur.defines.TAPS); this.draw(r, this.mFill, this.blur);
    } else this.first = true;
    const O = this.mOut.uniforms; O.uDof.value = dof ? 1 : 0; O.uMist.value = this.mist; O.uAmt.value = this.amount; O.uH.value = this.h; O.tDiffuse.value = read.texture; O.tBlur.value = this.blur.textures[0]; O.tNear.value = this.blur.textures[1];
    if (this.mist) {
      const D = this.mDown.uniforms, P = this.mUp.uniforms; D.tN.value = this.blur.textures[1]; D.uN.value = dof ? 1 : 0; let src = dof ? this.blur.textures[0] : sharp, sw = this.half.width * 2, sh = this.half.height * 2;
      for (const t of this.chain) { D.tSrc.value = src; D.uPx.value.set(1 / sw, 1 / sh); this.draw(r, this.mDown, t); D.uN.value = 0; src = t.texture; sw = t.width; sh = t.height; }
      for (let i = LEVELS - 2; i >= 0; i--) { const low = i === LEVELS - 2 ? this.chain[LEVELS - 1] : this.up[i + 1]; P.tLow.value = low.texture; P.tHigh.value = this.chain[i].texture; P.uPx.value.set(1 / low.width, 1 / low.height); P.uW.value = 0.78; this.draw(r, this.mUp, this.up[i]); }
      O.tMist.value = this.up[0].texture;
    }
    O.uStar.value = this.star ? this.starAmt : 0;
    if (this.star) { // 「크로스 필터」 줄(빛줄기 둘)마다: 밝은 곳 → 1칸 → 4칸 → 16칸 간격으로 늘여 합에 더한다
      const B = this.mStarB.uniforms, W = this.sBright.width, H = this.sBright.height; B.tSrc.value = sharp; B.uPx.value.set(1 / (W * 4), 1 / (H * 4)); this.draw(r, this.mStarB, this.sBright);
      const cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(); r.setClearColor(0x000000, 0); r.setRenderTarget(this.sSum); r.clear(true, false, false); r.setClearColor(cc, ca);
      const lines = this.star / 2;
      for (let k = 0; k < lines; k++) {
        const a = STAR_A + (k * Math.PI) / lines, d = new THREE.Vector2(Math.cos(a) / W, Math.sin(a) / H), M = this.mStarS.uniforms, A = this.mStarAdd.uniforms;
        M.uDir.value.copy(d); M.tSrc.value = this.sBright.texture; M.uStep.value = 1; this.draw(r, this.mStarS, this.sA);
        M.tSrc.value = this.sA.texture; M.uStep.value = 4; this.draw(r, this.mStarS, this.sB);
        A.uDir.value.copy(d); A.tSrc.value = this.sB.texture; const ac = r.autoClear; r.autoClear = false; this.draw(r, this.mStarAdd, this.sSum); r.autoClear = ac; // 자동 지우기를 끄지 않으면 줄마다 합이 지워져 마지막 줄(빛줄기 둘)만 남는다
      }
      O.tStar.value = this.sSum.texture;
    }
    this.draw(r, this.mOut, this.renderToScreen ? null : write);
  }
  dispose() { for (const t of [this.half, this.blur, this.raw, ...this.chain, ...this.up, ...this.foc, ...this.tile, this.sBright, this.sA, this.sB, this.sSum]) t.dispose(); this.q.dispose(); }
}

/** 렌즈 mm → 세로 시야각(도). 폰을 세로로 들면 필름도 세로다. */
export const fovOf = (mm, portrait) => (2 * Math.atan((portrait ? 18 : 12) / mm) * 180) / Math.PI;

/** 카메라 판과 저장. 걷는 중에는 마우스 휠로 화각을 바꾼다. */
export class Lens {
  constructor({ pass, gait, q, canvas, ui }) {
    Object.assign(this, { pass, gait, ui: !!ui }); /* ui: 캡처(?pos)에서는 저장하지 않는다. 저장해 둔 값을 처음 값으로 덮어썼다(2026-12-16) */ this.v = { mm: 3, f: 0, foc: 0, mist: 0, amt: 50, af: 0, star: 0, samt: 50, bub: 0, ev: 0, ea: 1, sh: 0 };
    if (ui) try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const k in this.v) if (Number.isFinite(s[k])) this.v[k] = s[k]; } catch (e) { /* 저장소를 못 쓰면 처음 값 */ }
    const near = (a, x) => a.reduce((b, y, i) => (Math.abs(y - x) < Math.abs(a[b] - x) ? i : b), 0); // 주소로도 된다: ?mm=50&f=1.4&focus=2&mist=1&mistamt=60
    if (q.has('mm')) this.v.mm = near(MM, +q.get('mm')); if (q.has('f')) this.v.f = near(FN, +q.get('f')); if (q.has('focus')) this.v.foc = near(FOCUS, +q.get('focus')); if (q.has('mist')) this.v.mist = +q.get('mist') || 0; if (q.has('mistamt')) this.v.amt = +q.get('mistamt'); if (q.has('af')) this.v.af = Math.max(0, ['wide', 'touch', 'center'].indexOf(q.get('af'))); if (q.has('star')) this.v.star = Math.max(0, STAR.indexOf(+q.get('star'))); if (q.has('staramt')) this.v.samt = +q.get('staramt'); if (q.has('bubble')) this.v.bub = +q.get('bubble') ? 1 : 0; // ?star=4|6|8 &staramt=0~100 &bubble=1
    if (!ui) this.v.ea = 0; if (q.has('ev')) this.v.ea = q.get('ev') === 'auto' ? 1 : 0; this.v.ea = this.v.ea ? 1 : 0; /* 0 직접, 1 AUTO(예전에 M으로 저장해 둔 것도 AUTO) */ // 「노출 자동」 ea(2026-12-16). 시점을 정해 여는 캡처(ui 없음)는 늘 0
    if (q.has('ev') && Number.isFinite(+q.get('ev'))) this.v.ev = Math.round(+q.get('ev') * 3) || 0; this.v.ev = Math.max(-EVM, Math.min(EVM, this.v.ev | 0)); // ?ev=-2~2
    if (q.has('shutter')) this.v.sh = near(SHUT, +q.get('shutter') || 0); this.v.sh = Math.max(0, Math.min(SHUT.length - 1, this.v.sh | 0)); // ?shutter=0.5(초)
    this.v.mm = Math.max(0, Math.min(MM.length - 1, this.v.mm | 0)); this.v.f = Math.max(0, Math.min(FN.length - 1, this.v.f | 0)); this.v.foc = Math.max(0, Math.min(FOCUS.length - 1, this.v.foc | 0)); this.v.mist = Math.max(0, Math.min(2, this.v.mist | 0)); this.v.amt = Math.max(0, Math.min(100, this.v.amt)); this.v.af = Math.max(0, Math.min(AF.length - 1, this.v.af | 0)); this.v.star = Math.max(0, Math.min(STAR.length - 1, this.v.star | 0)); this.v.samt = Math.max(0, Math.min(100, this.v.samt)); this.v.bub = this.v.bub ? 1 : 0;
    addEventListener('resize', () => this.apply()); if (ui === 'lcd') this.wheel(canvas); else if (ui) this.panel(canvas); // 「UI」 2단계(2026-12-15): 'lcd'면 예전 판 대신 LCD 판(ui/lcd.js)이 그리고 여기서는 휠 화각만
    this.tap(canvas); this.apply(); // 2026-12-15: 이 줄이 앞 설명 글 뒤에 붙어 실행되지 않았다(저장한 화각이 열 때 안 걸리고 터치 초점이 안 잡힘)
  }
  /** 「노출」 밝기 배율: +1이면 두 배 */
  get gain() { return this.v.ea ? this.meter?.gain ?? 1 : 2 ** (this.v.ev / 3); }
  /** 조리개가 OFF면 F2로 친다 */
  get stop() { return FN[this.v.f] || 2; }
  get shutter() { return SHUT[this.v.sh] || 1 / 60; }
  /** 노출 방식 바꾸기 */
  setMode(ea) { this.v.ea = ea; this.apply(); }
  /** 사진 한 장의 밝기를 걷는 화면의 배로. 자동이면 사진가가 잰 값 그대로, 노출을 직접 골랐으면 고른 밝기에서 조금만 고친다 */
  exOf(o) { const e = o.ex || 1; return o.self ? 1 : this.v.ea ? e / this.gain : Math.max(0.75, Math.min(1.3, e)); }
  apply() {
    const { v, pass, gait } = this; gait.fov0 = fovOf(MM[v.mm], innerHeight > innerWidth); pass.f = FN[v.f]; pass.focus = FOCUS[v.foc]; pass.af = v.af; pass.mist = v.mist; pass.amount = v.amt / 100; pass.star = STAR[v.star]; pass.starAmt = v.samt / 100; pass.bubble = v.bub; if (this.meter) this.meter.enabled = !!v.ea; pass.enabled = !!(pass.f || (v.mist && v.amt) || (pass.star && v.samt));
    if (this.ui) try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* 저장 못 해도 이번에는 된다 */ } this.draw?.();
  }
  /** 터치 AF: 짧게 누른 곳(끌지 않은 것)에 초점 점을 둔다. 마우스가 잠겨 있으면 가운데. 폰의 조이스틱 자리(왼쪽 아래)는 뺀다. */
  tap(canvas) {
    const mk = document.createElement('div'); mk.id = 'afPt'; mk.style.cssText = 'position:fixed;width:34px;height:34px;margin:-17px 0 0 -17px;border:1.5px solid #ffe08a;border-radius:3px;z-index:11;pointer-events:none;opacity:0;transition:opacity .6s';
    document.body.append(mk); let down = null, tt = 0;
    canvas.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
    canvas.addEventListener('pointerup', e => {
      const d = down; down = null; if (!d || this.v.af !== 1 || this.v.foc) return;
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8 || performance.now() - d.t > 400) return;
      const R = (canvas.querySelector('canvas') || canvas).getBoundingClientRect(); // 「화면 비율」 그림이 있는 칸 기준(검은 곳을 누르면 무시)
      const locked = !!document.pointerLockElement, x = locked ? R.left + R.width / 2 : e.clientX, y = locked ? R.top + R.height / 2 : e.clientY;
      if (e.pointerType === 'touch' && x < innerWidth * 0.45 && y > innerHeight * 0.35) return;
      if (x < R.left || x > R.right || y < R.top || y > R.bottom) return;
      this.pass.pt.set((x - R.left) / R.width, 1 - (y - R.top) / R.height);
      mk.style.left = x + 'px'; mk.style.top = y + 'px'; mk.style.transition = 'none'; mk.style.opacity = 1;
      clearTimeout(tt); tt = setTimeout(() => { mk.style.transition = 'opacity .6s'; mk.style.opacity = 0; }, 700);
    });
  }
  /** 휠로 화각만(LCD 판을 쓸 때). 화각 알림은 걷는 중 한 줄(ui/hud.js)이 대신한다 */
  wheel(canvas) {
    let acc = 0;
    canvas.addEventListener('wheel', e => { e.preventDefault(); acc += e.deltaY; if (Math.abs(acc) < 40) return; this.v.mm = Math.max(0, Math.min(MM.length - 1, this.v.mm - Math.sign(acc))); acc = 0; this.apply(); }, { passive: false });
  }
  panel(canvas) {
    const css = document.createElement('style');
    css.textContent = `
#cam { position: fixed; left: 238px; top: 14px; width: 200px; z-index: 12; box-sizing: border-box; padding: 10px 12px 12px; color: #fff; font-size: 13px; line-height: 1.6; background: rgba(16, 24, 48, .78); border-radius: 10px; } #cam[hidden] { display: none; }
#cam b { font-weight: 600; } #cam small { display: block; opacity: .75; font-size: 11px; line-height: 1.4; } #cam label { display: block; margin-top: 6px; } #cam label span { float: right; opacity: .85; } #cam input { width: 100%; margin: 0; accent-color: #ffb877; } #cam div { display: flex; gap: 6px; margin: 4px 0; }
#cam button { flex: 1; padding: 6px 0; border: 0; border-radius: 6px; background: rgba(255, 255, 255, .14); color: inherit; font: inherit; font-size: 12px; cursor: pointer; } #cam button[aria-pressed=true] { background: #ffb877; color: #1a1f33; font-weight: 600; } #cam button:focus-visible { outline: 2px solid #ffb877; }
#mmName { position: fixed; left: 50%; bottom: 36px; transform: translateX(-50%); z-index: 12; color: #fff; font-size: 15px; background: rgba(16, 24, 48, .7); padding: 8px 16px; border-radius: 8px; opacity: 0; transition: opacity .25s; pointer-events: none; }`;
    document.head.append(css);
    const box = document.createElement('div'); box.id = 'cam'; const v = this.v, rows = [];
    const slide = (name, k, max, step, text) => { const l = document.createElement('label'), sp = document.createElement('span'), r = document.createElement('input'); r.type = 'range'; r.min = 0; r.max = max; r.step = step; l.append(name, sp, r); r.oninput = () => { v[k] = +r.value; this.apply(); }; r.onchange = () => r.blur(); rows.push(() => { r.value = v[k]; sp.textContent = text(v[k]); }); box.append(l); };
    const note = t => { const s = document.createElement('small'); s.textContent = t; box.append(s); };
    const h = document.createElement('b'); h.textContent = '카메라'; box.append(h);
    slide('화각', 'mm', MM.length - 1, 1, i => MM[i] + 'mm'); slide('조리개', 'f', FN.length - 1, 1, i => (FN[i] ? 'f/' + FN[i] : '끔')); slide('초점', 'foc', FOCUS.length - 1, 1, i => (FOCUS[i] ? FOCUS[i] + 'm' : 'AF'));
    { const t = document.createElement('label'), d = document.createElement('div'); t.textContent = 'AF'; const bs = AF.map((n, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.onclick = () => { v.af = i; this.apply(); b.blur(); }; d.append(b); return b; }); box.append(t, d); rows.push(() => bs.forEach((b, i) => b.setAttribute('aria-pressed', i === v.af))); } note('긴 렌즈일수록, 초점이 가까울수록 불빛이 크게 흐려진다.');
    const pick = (name, list, k) => { const t = document.createElement('label'), d = document.createElement('div'); t.textContent = name; const bs = list.map((n, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.onclick = () => { v[k] = i; this.apply(); b.blur(); }; d.append(b); return b; }); box.append(t, d); rows.push(() => bs.forEach((b, i) => b.setAttribute('aria-pressed', i === v[k]))); };
    pick('보케', BOKEH, 'bub');
    const t = document.createElement('label'), d = document.createElement('div'); t.textContent = '미스트 필터'; const bs = MIST.map((n, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.onclick = () => { v.mist = i; this.apply(); b.blur(); }; d.append(b); return b; }); box.append(t, d); rows.push(() => bs.forEach((b, i) => b.setAttribute('aria-pressed', i === v.mist)));
    slide('필터 세기', 'amt', 100, 5, x => x + '%');
    pick('크로스 필터', STAR.map(n => (n ? n + '갈래' : '끔')), 'star'); slide('크로스 세기', 'samt', 100, 5, x => x + '%');
    const toast = document.createElement('div'); toast.id = 'mmName'; document.body.append(box, toast); let tt = 0, acc = 0;
    canvas.addEventListener('wheel', e => { e.preventDefault(); acc += e.deltaY; if (Math.abs(acc) < 40) return; v.mm = Math.max(0, Math.min(MM.length - 1, v.mm - Math.sign(acc))); acc = 0; this.apply(); toast.textContent = MM[v.mm] + 'mm'; toast.style.opacity = 1; clearTimeout(tt); tt = setTimeout(() => { toast.style.opacity = 0; }, 1000); }, { passive: false });
    this.draw = () => rows.forEach(f => f());
    const show = () => { box.hidden = !!document.pointerLockElement; }; document.addEventListener('pointerlockchange', show); show();
  }
}
