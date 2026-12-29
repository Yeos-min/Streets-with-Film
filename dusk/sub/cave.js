// 땅 밑의 면을 모으는 통과 재질(2026-12-28, claude.ai의 Claude). 땅 밑에는 볕도 하늘빛도 없고 등은 늘 켜져 있어서, 거리의 재질(citymats.js)을 안 쓰고 빛을 면마다 미리 셈해 꼭짓점에 담는다.
//   빛: 방마다 천장의 형광등 줄에서 오는 빛을 꼭짓점마다 더한다(면은 1.6m쯤으로 잘게 나눈다). 구석의 그늘은 면의 변까지 거리로, 바닥에 비친 등은 화면에서 셈한다. 출입구 계단에만 하늘빛(uSky)이 든다
//   자리는 역 상자의 틀: u 길 방향, v 왼쪽, z 승강장 바닥에서 잰 높이
import THREE from '../../src/three.js';
export const K = { floor: 0, tile: 1, panel: 2, ceil: 3, conc: 4, plain: 5, track: 6, step: 7, lamp: 8, mosaic: 9, steel: 10, dots: 11, bars: 12, esc: 13, dark: 14 };
export const lin = c => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = a => Math.hypot(a[0], a[1], a[2]), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export class Cave {
  constructor() { this.p = []; this.n = []; this.c = []; this.l = []; this.u = []; this.k = []; this.e = []; this.r = []; this.ix = []; this.lamps = new Map(); this.amb = new Map(); this.room = 'P'; this.q = []; }
  /** 형광등 하나: a → b, 세기 I(1m에). 아래로 비춘다. rooms: 비추는 방들 */
  lamp(a, b, I, rooms = [this.room], col = [1, 1, 1]) { for (const r of rooms) { let L = this.lamps.get(r); if (!L) this.lamps.set(r, (L = new Map())); const n = Math.max(1, Math.ceil(len(sub(b, a)) / 0.7)); for (let i = 0; i < n; i++) { const q = mix(a, b, (i + 0.5) / n), w = (I * len(sub(b, a))) / n, k = Math.floor(q[0] / 5) + ',' + Math.floor(q[1] / 5); (L.get(k) || L.set(k, []).get(k)).push([...q, w * col[0], w * col[1], w * col[2]]); } } }
  /** 한 점이 받는 빛. 판의 앞면 쪽 n */
  light(p, n, room) { const L = this.lamps.get(room), A = this.amb.get(room) || [0.2, 0.2, 0.2], b = n[2] > 0 ? 1 - 0.15 * n[2] : 1 - 1.05 * n[2] /* 천장은 바닥에서 되비친 빛을 받는다 */, o = [A[0] * b, A[1] * b, A[2] * b]; if (!L) return o; const i0 = Math.floor(p[0] / 5), j0 = Math.floor(p[1] / 5); for (let i = i0 - 2; i <= i0 + 2; i++) for (let j = j0 - 2; j <= j0 + 2; j++) for (const q of L.get(i + ',' + j) || []) { const x = q[0] - p[0], y = q[1] - p[1], z = q[2] - p[2], d2 = x * x + y * y + z * z + 0.12, d = Math.sqrt(d2), a = (x * n[0] + y * n[1] + z * n[2]) / d; if (a <= 0) continue; const f = (a * (0.25 + 0.75 * Math.max(0, z / d))) / d2; o[0] += q[3] * f; o[1] += q[4] * f; o[2] += q[5] * f; } return o; }
  /** 네모(앞에서 볼 때 반시계 a b c d). k 종류, c 색, uv: a의 무늬 자리와 [b쪽 벡터, d쪽 벡터]가 없으면 m 단위로 a에서 잰다. edge: 구석인 변 'b'(ab)·'r'(bc)·'t'(cd)·'l'(da). sky: 하늘빛이 드는 몫 함수 */
  quad(a, b, c, d, k, col, o = {}) { this.q.push([a, b, c, d, k, col, { room: this.room, ...o }]); return this; }
  /** 빛을 셈해 담는다(등을 다 단 뒤에). 끊어서 할 수 있게 */
  *bake() { let done = 0; for (const [a, b, c, d, k, col, o] of this.q) {
      const w = len(sub(b, a)), h = Math.max(len(sub(d, a)), len(sub(c, b))), ds = o.ds || 1.6, nu = k === K.lamp ? 1 : Math.max(1, Math.ceil(w / ds)), nv = k === K.lamp ? 1 : Math.max(1, Math.ceil(h / ds)), N = cross(sub(b, a), sub(d, a)), l = len(N) || 1, n = [N[0] / l, N[1] / l, N[2] / l], base = this.p.length / 3, u0 = o.uv || [0, 0], E = o.edge || '', big = 9;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const s = i / nu, t = j / nv, p = mix(mix(a, b, s), mix(d, c, s), t), q = [p[0] + n[0] * 0.02, p[1] + n[1] * 0.02, p[2] + n[2] * 0.02], L = k === K.lamp ? [1, 1, 1] : this.light(q, n, o.room); this.p.push(...p); this.n.push(...n); this.c.push(...col); this.l.push(...L, o.sky ? o.sky(p, n) : 0); this.u.push(u0[0] + s * w, u0[1] + t * h); this.k.push(k + (o.v || 0)); this.e.push(E.includes('b') ? t * h : big, E.includes('r') ? (1 - s) * w : big, E.includes('t') ? (1 - t) * h : big, E.includes('l') ? s * w : big); this.r.push(o.gl || 0); }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const g = base + j * (nu + 1) + i, f = g + nu + 1; this.ix.push(g, g + 1, f + 1, g, f + 1, f); }
      if ((done += (nu + 1) * (nv + 1)) > 900) { done = 0; yield 'cave'; } } this.q.length = 0; }
  /** 상자: 가운데 c, 반 크기 h(u, v, z). faces: 그릴 면 'uUvVzZ'(대문자가 +) */
  box(c, h, k, col, o = {}) { const [x, y, z] = c, [a, b, e] = h, F = o.faces || 'uUvVzZ', P = (i, j, m) => [x + a * i, y + b * j, z + e * m]; if (F.includes('U')) this.quad(P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), P(1, -1, 1), k, col, o); if (F.includes('u')) this.quad(P(-1, 1, -1), P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), k, col, o); if (F.includes('V')) this.quad(P(1, 1, -1), P(-1, 1, -1), P(-1, 1, 1), P(1, 1, 1), k, col, o); if (F.includes('v')) this.quad(P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1), k, col, o); if (F.includes('Z')) this.quad(P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1), k, col, o); if (F.includes('z')) this.quad(P(-1, 1, -1), P(1, 1, -1), P(1, -1, -1), P(-1, -1, -1), k, col, o); return this; }
  /** 세로 기둥(둥근) */
  col(x, y, r, z0, z1, k, c, n = 12, o = {}) { for (let i = 0; i < n; i++) { const a = (i / n) * 6.28319, b = ((i + 1) / n) * 6.28319, A = [x + Math.cos(a) * r, y + Math.sin(a) * r], B = [x + Math.cos(b) * r, y + Math.sin(b) * r]; this.quad([...A, z0], [...B, z0], [...B, z1], [...A, z1], k, c, { ...o, uv: [a * r, 0] }); } return this; }
  /** 가는 막대(난간·등걸이): a → b, 반지름 r */
  bar(a, b, r, k, c, o = {}) { const d = sub(b, a), l = len(d) || 1, t = [d[0] / l, d[1] / l, d[2] / l], up = Math.abs(t[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1], s = cross(t, up), m = len(s), x = [s[0] / m, s[1] / m, s[2] / m], y = cross(x, t), n = o.sides || 6; for (let i = 0; i < n; i++) { const p = (i / n) * 6.28319, q = ((i + 1) / n) * 6.28319, f = (w, v) => [v[0] + (x[0] * Math.cos(w) + y[0] * Math.sin(w)) * r, v[1] + (x[1] * Math.cos(w) + y[1] * Math.sin(w)) * r, v[2] + (x[2] * Math.cos(w) + y[2] * Math.sin(w)) * r]; this.quad(f(p, a), f(p, b), f(q, b), f(q, a), k, c, { ds: 3, ...o }); } return this; }
  /** 역 상자의 틀 → three.js 자리. F(u, v, z) → [x 동, y 북, z 높이](원점에서) */
  geo(F, D) { return caveGeo(this.data(F, D)); }
  /** 셈한 것을 배열로(일꾼이 화면 쪽에 건넨다) */
  data(F, D) { const n = this.p.length / 3, P = new Float32Array(n * 3), N = new Float32Array(n * 3), S = new Float32Array(n * 2), f = a => Float32Array.from(a); for (let i = 0; i < n; i++) { const [x, y, z] = F(this.p[i * 3], this.p[i * 3 + 1], this.p[i * 3 + 2]); P[i * 3] = x; P[i * 3 + 1] = z; P[i * 3 + 2] = -y; const [a, b, c] = D(this.n[i * 3], this.n[i * 3 + 1], this.n[i * 3 + 2]); N[i * 3] = a; N[i * 3 + 1] = c; N[i * 3 + 2] = -b; S[i * 2] = this.p[i * 3]; S[i * 2 + 1] = this.p[i * 3 + 1]; } const r = { P, N, C: f(this.c), L: f(this.l), U: f(this.u), K: f(this.k), E: f(this.e), R: f(this.r), S, ix: n > 65535 ? Uint32Array.from(this.ix) : Uint16Array.from(this.ix) }; this.p = this.n = this.c = this.l = this.u = this.k = this.e = this.r = this.ix = null; return r; }
}
/** 배열 → 메시의 모양 */
export function caveGeo(d) { const g = new THREE.BufferGeometry(); for (const [k, a, z] of [['position', d.P, 3], ['normal', d.N, 3], ['color', d.C, 3], ['aL', d.L, 4], ['aU', d.U, 2], ['aK', d.K, 1], ['aE', d.E, 4], ['aR', d.R, 1], ['aS', d.S, 2]]) g.setAttribute(k, new THREE.BufferAttribute(a, z)); g.setIndex(new THREE.BufferAttribute(d.ix, 1)); g.computeBoundingSphere(); return g; }
export const CAVE_U = { uSky: { value: new THREE.Color(0, 0, 0) }, uT9: { value: 0 }, uLamp9: { value: 1 } };
let mat = null;
/** 땅 밑의 재질 하나 */
export function caveMaterial() {
  if (mat) return mat; mat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }); mat.customProgramCacheKey = () => 'cave1';
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, CAVE_U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aL, aE; attribute vec2 aU, aS; attribute float aK, aR; varying vec4 vL9, vE9; varying vec2 vU9, vS9; varying vec3 vW9, vN9; flat varying float vK9, vR9;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvL9 = aL; vE9 = aE; vU9 = aU; vS9 = aS; vK9 = aK; vR9 = aR; vN9 = normalize(mat3(modelMatrix) * normal); vW9 = (modelMatrix * vec4(position, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vL9, vE9; varying vec2 vU9, vS9; varying vec3 vW9, vN9; flat varying float vK9, vR9; uniform vec3 uSky; uniform float uT9, uLamp9;
      float h9(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
      float n9(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h9(i), h9(i + vec2(1, 0)), f.x), mix(h9(i + vec2(0, 1)), h9(i + vec2(1, 1)), f.x), f.y); }
      /** 줄눈: 칸 c, 폭 w. 멀면 옅어진다 */
      float jt(vec2 u, vec2 c, float w) { vec2 q = abs(fract(u / c + 0.5) - 0.5) * c, f = fwidth(u) * 0.75 + 1e-5; vec2 a = 1.0 - smoothstep(vec2(w) - f, vec2(w) + f, q); a *= min(vec2(1.0), vec2(w * 1.3) / f); return max(a.x, a.y); }
      /** 바닥에 비친 형광등: 방의 꼴 R(1 승강장, 2 콘코스, 3 통로), 천장까지 높이, 거칠기 */
      float mirror(float R, vec3 r, float rough) { if (r.y < 0.06) return 0.0; float H = R < 1.5 ? 2.84 : R < 2.5 ? 2.62 : 2.42, t = H / r.y; vec3 d = r * t; vec2 q = vS9 + vec2(dot(d.xz, uAx9.xy), dot(d.xz, uAx9.zw)); float v = R < 1.5 ? abs(abs(q.y) - 2.3) : R < 2.5 ? abs(fract(q.y / 3.2 + 0.5) - 0.5) * 3.2 : abs(q.y), b = 0.05 + rough * t; float a = 0.06 / b * exp(-v * v / (b * b)) * (0.55 + 0.45 * smoothstep(0.5, 0.35, abs(fract(q.x / 2.4) - 0.5))); return a * exp(-t * 0.03); }`.replace('uniform float uT9, uLamp9;', 'uniform float uT9, uLamp9; uniform vec4 uAx9;'))
      .replace('#include <color_fragment>', `
      { float k = floor(vK9 + 0.001), sd = fract(vK9); vec2 u = vU9; vec3 c = vColor, V = normalize(vW9 - cameraPosition); float gl = 0.0, em = 0.0; vec2 fw = fwidth(u); float fm = max(fw.x, fw.y);
        if (k == ${K.floor}.0) { vec2 id = floor(u / 0.3); float s = n9(u * 170.0) * 0.6 + n9(u * 410.0) * 0.4; c *= 0.95 + 0.07 * h9(id + sd * 7.0) + (s - 0.5) * 0.16 * (1.0 - smoothstep(0.002, 0.012, fm)); c *= 1.0 - 0.32 * jt(u, vec2(0.3), 0.0016); c *= 0.93 + 0.09 * n9(vS9 * 0.35); gl = 0.30; }
        else if (k == ${K.tile}.0) { vec2 q = 0.108 * vec2(1.0); vec2 id = floor(u / q); c *= 0.965 + 0.06 * h9(id + sd * 13.0); float j = jt(u, q, 0.0022); c = mix(c, vec3(0.46, 0.45, 0.42), j * 0.75); c *= 0.95 + 0.07 * n9(vec2(u.x * 0.6, u.y * 0.25) + sd * 9.0); gl = 0.06; }
        else if (k == ${K.panel}.0) { c *= 1.0 - 0.6 * jt(u, vec2(1.2, 8.0), 0.003); c *= 0.98 + 0.03 * h9(vec2(floor(u.x / 1.2), sd)); gl = 0.09; }
        else if (k == ${K.ceil}.0) { float j = jt(vec2(u.y, 0.5), vec2(0.15, 9.0), 0.004); c *= 1.0 - 0.45 * j; c *= 1.0 - 0.18 * jt(u, vec2(3.0, 9.0), 0.0015); c *= 0.95 + 0.07 * n9(vS9 * 0.5 + 3.0); }
        else if (k == ${K.conc}.0) { float a = n9(u * 0.8 + sd * 31.0), b = n9(u * 5.0), d = n9(vec2(u.x * 2.2, u.y * 0.16) + sd * 17.0); c *= 0.80 + 0.22 * a + 0.10 * b; c *= 1.0 - 0.30 * smoothstep(0.62, 0.9, d); c *= 1.0 - 0.28 * jt(u, vec2(1.8, 0.9), 0.003); }
        else if (k == ${K.track}.0) { float a = n9(u * 9.0), b = n9(u * 31.0); c *= 0.62 + 0.5 * a * b + 0.2 * n9(u * 1.3); }
        else if (k == ${K.step}.0) { float s = n9(u * 170.0); c *= 0.95 + (s - 0.5) * 0.12 * (1.0 - smoothstep(0.002, 0.012, fm)); float e = 1.0 - smoothstep(0.045 - fm, 0.045 + fm, u.y); float g = 0.7 + 0.3 * step(0.5, fract(u.y * 110.0)); c = mix(c, vec3(0.42, 0.30, 0.03) * mix(g, 0.85, smoothstep(0.002, 0.006, fm)), e * step(0.25, sd)); c *= 1.0 - 0.35 * smoothstep(0.24, 0.3, u.y) ; gl = 0.10; }
        else if (k == ${K.mosaic}.0) { vec2 id = floor(u / 0.025), q = vec2(0.025); c *= 0.86 + 0.24 * h9(id + sd * 5.0); c = mix(c, vec3(0.4, 0.39, 0.36), jt(u, q, 0.0012) * 0.7); gl = 0.06; }
        else if (k == ${K.steel}.0) { float s = n9(vec2(u.x * 2.0, u.y * 420.0)); c *= 0.90 + 0.14 * s; vec3 r = reflect(V, vN9); c *= 0.62 + 0.55 * smoothstep(-0.2, 0.9, r.y) + 0.25 * smoothstep(0.75, 1.0, r.y); gl = 0.15; }
        else if (k == ${K.dots}.0) { vec2 q = fract(u / 0.06) - 0.5; float r = length(q) * 0.06, a = 1.0 - smoothstep(0.011, 0.014, r), f = 1.0 - smoothstep(0.004, 0.02, fm); c *= mix(1.0, 0.92 + 0.2 * a - 0.12 * smoothstep(0.011, 0.0145, r) * (1.0 - smoothstep(0.0145, 0.022, r)), f); c *= 1.0 - 0.35 * jt(u, vec2(0.3), 0.0015); }
        else if (k == ${K.bars}.0) { float q = abs(fract(u.y / 0.075 + 0.5) - 0.5) * 0.075, a = 1.0 - smoothstep(0.013, 0.017, q), f = 1.0 - smoothstep(0.004, 0.02, fm); c *= mix(1.0, 0.92 + 0.2 * a, f); c *= 1.0 - 0.35 * jt(u, vec2(0.3), 0.0015); }
        else if (k == ${K.esc}.0) { float y = u.x + uT9 * (sd > 0.5 ? 0.5 : -0.5); float f = 1.0 - smoothstep(0.004, 0.02, fm), g = step(0.5, fract(u.y * 90.0)); c *= mix(0.8, 0.6 + 0.4 * g, f); float e = abs(fract(y / 0.4) - 0.5) * 0.4; c = mix(c, vec3(0.45, 0.33, 0.03), (1.0 - smoothstep(0.010, 0.016 + fw.x, e)) * 0.9); }
        else if (k == ${K.lamp}.0) em = 1.0; else if (k == ${K.dark}.0) c *= 0.9;
        vec4 a9 = 1.0 - 0.34 * exp(-vE9 / 0.32); float ao = a9.x * a9.y * a9.z * a9.w; vec3 L = vL9.rgb * uLamp9 + uSky * vL9.w; vec3 o = em > 0.5 ? c * uLamp9 : c * L * ao;
        if (gl > 0.0 && vR9 > 0.5) { float F = 0.03 + 0.97 * pow(1.0 - clamp(-V.y, 0.0, 1.0), 5.0); if (vN9.y > 0.7) { float nk = 0.012 * (1.0 - smoothstep(0.004, 0.02, fm)); vec3 r = reflect(V, normalize(vN9 + vec3(n9(vU9 * 23.0) - 0.5, 0.0, n9(vU9 * 23.0 + 9.0) - 0.5) * nk)); float wr = 0.55 + 0.75 * n9(vS9 * 0.9 + 40.0) * n9(vS9 * 0.23); o += vec3(0.95, 1.0, 0.98) * mirror(vR9, r, 0.055) * (F * 4.0 + 0.05) * gl * uLamp9 * ao * 3.6 * wr; } }
        diffuseColor.rgb = o; }`);
    s.uniforms.uAx9 = mat.userData.ax || { value: new THREE.Vector4(1, 0, 0, 1) };
  }; return mat;
}
/** 역마다 틀의 방향이 달라서 재질을 하나씩 둔다(프로그램은 같이 쓴다): ax = 길 방향과 왼쪽의 three.js x, z */
export function caveMaterialFor(u) { const m = caveMaterial().clone(), ax = { value: new THREE.Vector4(u[0], -u[1], -u[1], -u[0]) }; m.userData = { ax }; const base = caveMaterial().onBeforeCompile; m.onBeforeCompile = s => { base(s); s.uniforms.uAx9 = ax; }; m.customProgramCacheKey = () => 'cave1'; return m; }
