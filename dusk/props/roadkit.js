// 신호등·도로 표지판(2026-12-23, claude.ai의 Claude). 1990~2000년대 전구식. lab/roadsigns/kit.js(시험장)를 옮기고 신호 묶음(aG)과 그림자를 이었다. 새 도시(?city=w)에서만 쓴다.
// 근거: 조사/2026-12-23_신호등_표지판_90-00년대.md. 단위 m, 앞은 +z, 위는 +y.
// 재질 하나·그림 한 장(atlas.webp)으로 모두 그린다. 꼭짓점 값 aK: 0 색만, 1 표지 그림, 2·3·4 차 신호 초록·노랑·빨강, 5·6 보행 빨강·초록.
import { TILE_U, TILE_GLSL, LAMP_GLSL } from '../fx/lighttile.js';
import THREE from '../../src/three.js';
import { shadowPatch, shadowKey } from '../fx/shadow.js';
import { sphere } from '../city/pack.js';
const CELL = {"stop":[0.00488,0.76563,0.19531,0.22786],"cross":[0.20996,0.76563,0.14648,0.22786],"onewayR":[0.36621,0.87956,0.14648,0.11393],"onewayL":[0.36621,0.75781,0.14648,0.11393],"name0":[0.52246,0.88411,0.23438,0.10938],"name1":[0.76172,0.88411,0.23438,0.10938],"name2":[0.52246,0.76693,0.23438,0.10938],"name3":[0.76172,0.76693,0.23438,0.10938],"nopark":[0.00488,0.55404,0.14648,0.19531],"noparkT":[0.15869,0.55404,0.14648,0.19531],"sp30":[0.3125,0.55404,0.14648,0.19531],"sp40":[0.46631,0.55404,0.14648,0.19531],"sp50":[0.62012,0.55404,0.14648,0.19531],"noentry":[0.77393,0.55404,0.14648,0.19531],"pedR":[0.92773,0.6582,0.06836,0.09115],"pedG":[0.92773,0.55729,0.06836,0.09115],"guide0":[0.00488,0.05599,0.48779,0.48177],"guide1":[0.50293,0.05599,0.48779,0.48177]};
Object.assign(CELL, { nameB: [0.53711, 0.97917, 0.001, 0.001], guideB: [0.03906, 0.08594, 0.001, 0.001] }); // 민 판(2026-12-28): 글은 자리마다 달라서 roads/townplates.js가 앞면에 따로 놓는다
const lin = c => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; };
const C = { body: lin('#c3c9c8'), rim: lin('#aab1b1'), dark: lin('#15181a'), hood: lin('#b4bbba'), steel: lin('#a3aaaa'), pole: lin('#b1b6b4'), base: lin('#8f9593'), post: lin('#e6e8e3'), back: lin('#9ba09e'), band: lin('#7f8583'), w: [1, 1, 1] };

/** 꼭짓점 모으기 */
export class Kit {
  constructor() { this.P = []; this.N = []; this.C = []; this.U = []; this.K = []; this.G = []; this.gc = 0; this.gp = 6; this.m = new THREE.Matrix4(); this.st = []; }
  push(m) { this.st.push(this.m.clone()); this.m.multiply(m); return this; }
  pop() { this.m = this.st.pop(); return this; }
  at(x, y, z, ry = 0, rx = 0) { return this.push(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, 0, 'YXZ')).setPosition(x, y, z)); }
  /** p 점 셋, n 법선 셋(없으면 면 법선), u 그림 자리 셋 */
  tri(p, c, n, u, k = 0) {
    const v = p.map(q => new THREE.Vector3(...q).applyMatrix4(this.m));
    const f = n ? null : v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0])).normalize();
    for (let i = 0; i < 3; i++) { const q = n ? new THREE.Vector3(...n[i]).transformDirection(this.m) : f; this.P.push(v[i].x, v[i].y, v[i].z); this.N.push(q.x, q.y, q.z); this.C.push(...c); this.U.push(...(u ? u[i] : [0, 0])); this.K.push(k); this.G.push(k > 4 ? this.gp : this.gc); }
  }
  quad(a, b, c, d, col, n, u, k) { this.tri([a, b, c], col, n && [n[0], n[1], n[2]], u && [u[0], u[1], u[2]], k); this.tri([a, c, d], col, n && [n[0], n[2], n[3]], u && [u[0], u[2], u[3]], k); }
  box(x0, x1, y0, y1, z0, z1, c) {
    const v = (x, y, z) => [x, y, z];
    this.quad(v(x0, y0, z1), v(x1, y0, z1), v(x1, y1, z1), v(x0, y1, z1), c); this.quad(v(x1, y0, z0), v(x0, y0, z0), v(x0, y1, z0), v(x1, y1, z0), c);
    this.quad(v(x1, y0, z1), v(x1, y0, z0), v(x1, y1, z0), v(x1, y1, z1), c); this.quad(v(x0, y0, z0), v(x0, y0, z1), v(x0, y1, z1), v(x0, y1, z0), c);
    this.quad(v(x0, y1, z1), v(x1, y1, z1), v(x1, y1, z0), v(x0, y1, z0), c); this.quad(v(x0, y0, z0), v(x1, y0, z0), v(x1, y0, z1), v(x0, y0, z1), c);
  }
  /** a에서 b까지의 관 */
  rod(a, b, r0, r1, n, c, cap = true) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A).normalize(), s = Math.abs(d.y) > .9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), e = s.cross(d).normalize(), f = d.clone().cross(e);
    const q = i => { const t = i / n * Math.PI * 2; return e.clone().multiplyScalar(Math.cos(t)).addScaledVector(f, Math.sin(t)); };
    for (let i = 0; i < n; i++) { const u = q(i), v = q(i + 1), p = (O, w, r) => O.clone().addScaledVector(w, r).toArray(); this.quad(p(A, u, r0), p(A, v, r0), p(B, v, r1), p(B, u, r1), c, [u, v, v, u].map(w => w.toArray())); if (cap) { this.tri([B.toArray(), p(B, u, r1), p(B, v, r1)], c); this.tri([A.toArray(), p(A, v, r0), p(A, u, r0)], c); } }
  }
  /** 모서리가 둥근 네모꼴 통. rings: [안으로 들인 값, z] */
  shell(w, h, r, seg, rings, c, back = c) {
    const L = i => { const o = []; for (const [sx, sy, t0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let q = 0; q <= seg; q++) { const t = (t0 + q / seg) * Math.PI / 2, R = r - i; o.push([sx * (w / 2 - r) + Math.cos(t) * R, sy * (h / 2 - r) + Math.sin(t) * R, Math.cos(t), Math.sin(t)]); } return o; };
    const Q = rings.map(([i, z]) => ({ z, i, p: L(i) })), n = Q[0].p.length;
    for (let a = 0; a + 1 < Q.length; a++) { const A = Q[a], B = Q[a + 1], dz = B.z - A.z, di = B.i - A.i, l = Math.hypot(dz, di), nz = di / l, nr = dz / l; for (let j = 0; j < n; j++) { const k = (j + 1) % n, f = q => [q[2] * nr, q[3] * nr, nz]; this.quad([A.p[j][0], A.p[j][1], A.z], [A.p[k][0], A.p[k][1], A.z], [B.p[k][0], B.p[k][1], B.z], [B.p[j][0], B.p[j][1], B.z], c, [f(A.p[j]), f(A.p[k]), f(B.p[k]), f(B.p[j])]); } }
    for (const [R, s, col] of [[Q[0], -1, back], [Q[Q.length - 1], 1, c]]) for (let j = 0; j < n; j++) { const k = (j + 1) % n, a = [R.p[j][0], R.p[j][1], R.z], b = [R.p[k][0], R.p[k][1], R.z]; this.tri(s > 0 ? [[0, 0, R.z], a, b] : [[0, 0, R.z], b, a], col); }
  }
  geometry() { const g = new THREE.BufferGeometry(); for (const [n, a, s] of [['position', this.P, 3], ['normal', this.N, 3], ['color', this.C, 3], ['aUv', this.U, 2], ['aK', this.K, 1], ['aG', this.G, 1]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); return g; }
  /** 넘길 수 있는 자료(city/pack.js의 꼴). 자리는 o에서 잰다 */
  pack(o) { const F = a => new Float32Array(a), P = F(this.P); for (let i = 0; i < P.length; i += 3) { P[i] -= o[0]; P[i + 2] -= o[1]; } return { at: { position: [P, 3], normal: [F(this.N), 3], color: [F(this.C), 3], aUv: [F(this.U), 2], aK: [F(this.K), 1], aG: [F(this.G), 1] }, idx: null, o, box: sphere(P) }; }
}

/** 차량등: 몸통 1.25 x 0.45, 렌즈 30cm, 차양 38cm. 가운데가 (0, 0, 0), 앞면이 z = 0 */
export function carHead(k) {
  k.shell(1.25, .45, .19, 5, [[.05, -.27], [0, -.22], [0, -.03], [.03, 0]], C.body);
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * .4, r = .168, N = 12, a0 = 2.3, e = [];
    for (let q = 0; q < 20; q++) { const a = q / 20 * 6.2832, b = (q + 1) / 20 * 6.2832, P = t => [x + Math.cos(t) * .15, Math.sin(t) * .15, .012], U = t => [Math.cos(t), Math.sin(t)], O = t => [x + Math.cos(t) * r, Math.sin(t) * r, .004]; k.tri([[x, 0, .012], P(a), P(b)], C.w, null, [[0, 0], U(a), U(b)], 2 + i); k.quad(P(a), O(a), O(b), P(b), C.dark); }
    // 차양: 위가 길고 옆으로 내려가며 짧아지는 원통. 겉은 몸통색, 안은 검정
    for (let q = 0; q <= N; q++) { const t = -a0 + 2 * a0 * q / N, s = Math.abs(t) / a0; e.push([Math.sin(t), Math.cos(t), .38 - .31 * s * s]); }
    for (let q = 0; q < N; q++) { const [ax, ay, al] = e[q], [bx, by, bl] = e[q + 1], p = (X, Y, z, R) => [x + X * R, Y * R, z], n = [[ax, ay, 0], [bx, by, 0]], m = n.map(v => v.map(w => -w)); k.quad(p(ax, ay, al, r), p(bx, by, bl, r), p(bx, by, 0, r), p(ax, ay, 0, r), C.hood, [n[0], n[1], n[1], n[0]]); k.quad(p(ax, ay, 0, r - .004), p(bx, by, 0, r - .004), p(bx, by, bl, r - .004), p(ax, ay, al, r - .004), C.dark, [m[0], m[1], m[1], m[0]]); }
  }
}
/** 보행등: 0.38 x 0.70, 렌즈 25cm 네모. 가운데가 (0, 0, 0), 앞면이 z = 0 */
export function pedHead(k) {
  k.shell(.38, .7, .075, 3, [[.03, -.24], [0, -.2], [0, -.025], [.025, 0]], C.body);
  for (let i = 0; i < 2; i++) {
    const y = i ? -.16 : .16, b = .15, h = .125, [u, v, w, H] = CELL[i ? 'pedG' : 'pedR'], F = [.006, .012];
    k.quad([-b, y - b, F[0]], [b, y - b, F[0]], [b, y + b, F[0]], [-b, y + b, F[0]], C.dark);
    k.quad([-h, y - h, F[1]], [h, y - h, F[1]], [h, y + h, F[1]], [-h, y + h, F[1]], C.w, null, [[u, v], [u + w, v], [u + w, v + H], [u, v + H]], 5 + i);
    // 차양: 윗면과 비스듬히 잘린 옆면
    const T = y + b, l = .2, s = .03, d = .1; for (const [o, c, f] of [[0, C.hood, 1], [.004, C.dark, -1]]) { const B = b - o, t = T - o, face = (...q) => f > 0 ? k.quad(...q, c) : k.quad(q[3], q[2], q[1], q[0], c); face([-B, t, l], [B, t, l], [B, t, 0], [-B, t, 0]); face([B, t, l], [B, t - d, s + .1], [B, t - d, 0], [B, t, 0]); face([-B, t, 0], [-B, t - d, 0], [-B, t - d, s + .1], [-B, t, l]); face([B, t - d, s + .1], [B, t - .26, s], [B, t - .26, 0], [B, t - d, 0]); face([-B, t - d, 0], [-B, t - .26, 0], [-B, t - .26, s], [-B, t - d, s + .1]); }
  }
}
const FORM = { stop: [.8, .7], cross: [.6, .7], onewayR: [.6, .35], onewayL: [.6, .35], noentry: [.6, .6], nopark: [.6, .6], noparkT: [.6, .6], sp30: [.6, .6], sp40: [.6, .6], sp50: [.6, .6], name0: [1.2, .42], name1: [1.2, .42], name2: [1.2, .42], name3: [1.2, .42], guide0: [2.7, 2], guide1: [2.7, 2], nameB: [1.2, .42], guideB: [2.7, 2] };
const round = (P, r, seg = 3) => { const o = [], n = P.length; for (let i = 0; i < n; i++) { const a = P[(i + n - 1) % n], b = P[i], c = P[(i + 1) % n], u = [a[0] - b[0], a[1] - b[1]], v = [c[0] - b[0], c[1] - b[1]], lu = Math.hypot(...u), lv = Math.hypot(...v), th = Math.acos((u[0] * v[0] + u[1] * v[1]) / lu / lv), t = r / Math.tan(th / 2); const p = [b[0] + u[0] / lu * t, b[1] + u[1] / lu * t], q = [b[0] + v[0] / lv * t, b[1] + v[1] / lv * t]; for (let s = 0; s <= seg; s++) { const w = s / seg; o.push([p[0] * (1 - w) ** 2 + 2 * w * (1 - w) * b[0] + q[0] * w * w, p[1] * (1 - w) ** 2 + 2 * w * (1 - w) * b[1] + q[1] * w * w]); } } return o; };
const outline = n => { const [w, h] = FORM[n]; if (n === 'stop') return round([[0, -.3465], [.4, .3465], [-.4, .3465]], .035); if (n === 'cross') return round([[.3, -.35], [.3, -.15], [0, .37], [-.3, -.15], [-.3, -.35]], .035); if (h === w) return Array.from({ length: 28 }, (_, i) => [Math.cos(i / 28 * 6.2832) * .3, Math.sin(i / 28 * 6.2832) * .3]); const r = n.startsWith('guide') ? .09 : .03; return round([[w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2], [-w / 2, -h / 2]], r); };
export const signSize = n => FORM[n]; export const NAMES = ['name0', 'name1', 'name2', 'name3'];
/** 표지판 한 장. 가운데가 (0, 0, 0), 앞면이 z = 0, 두께 t */
export function plate(k, n, t = .012) {
  const [w, h] = FORM[n], [u, v, U, V] = CELL[n], o = outline(n), q = p => [u + (p[0] / w + .5) * U, v + (p[1] / h + .5) * V];
  for (let i = 0; i < o.length; i++) { const a = o[i], b = o[(i + 1) % o.length]; k.tri([[0, 0, 0], [...a, 0], [...b, 0]], C.w, null, [q([0, 0]), q(a), q(b)], 1); k.tri([[0, 0, -t], [...b, -t], [...a, -t]], C.back); k.quad([...a, 0], [...a, -t], [...b, -t], [...b, 0], C.back); }
}
/** 길가 기둥 하나에 표지판을 위에서 아래로. low = 맨 아래 판의 아래 끝 높이 */
export function signPost(k, names, low = 1.8, gap = .03) {
  let y = low; const L = [...names].reverse().map(n => { const h = FORM[n][1], c = y + h / 2; y += h + gap; return [n, c]; }), top = y - gap + .02, r = .0303;
  k.rod([0, 0, 0], [0, top, 0], r, r, 10, C.post); k.rod([0, top, 0], [0, top + .012, 0], r + .002, r * .6, 10, C.band);
  for (const [n, c] of L) { const h = FORM[n][1], f = Math.min(h * .3, .18), dy = n === 'stop' ? .1 : 0; k.at(0, c, r + .026); plate(k, n); k.pop(); for (const s of h < .4 ? [0] : [-1, 1]) { const Y = c + dy + s * f; k.box(-.045, .045, Y - .016, Y + .016, -r - .006, r + .014, C.band); } }
}
/** 신호 기둥: 높이 6.2m. 차량등은 팔 끝(+x쪽으로 reach). 운전자가 볼 때 기둥이 왼쪽, 팔이 오른쪽(좌측통행), 보행등은 기둥 옆. peds: [돌린 각] */
export function signalPole(k, { reach = 4.2, hy = 5.45, name = null, peds = [[0, 6]] } = {}) {
  const H = hy + .75, R = y => .11 - .035 * y / H;
  k.rod([0, 0, 0], [0, .3, 0], .125, .125, 14, C.base); k.rod([0, .3, 0], [0, H, 0], R(0), R(H), 14, C.pole, false); k.rod([0, H, 0], [0, H + .04, 0], R(H) + .008, .03, 14, C.pole);
  k.box(-.2, -.07, 1.05, 1.5, -.13, .1, C.steel);                     // 단자함
  const x1 = reach + .7, z = -.02, y0 = hy + .2, y1 = hy - .2;      // 두 줄 팔이 등 뒤로 지나간다
  k.rod([0, y0, z], [x1, y0, z], .038, .03, 9, C.pole); k.rod([0, y1, z], [x1, y1, z], .024, .024, 8, C.pole); k.rod([x1 - .03, y1, z], [x1 - .03, y0, z], .02, .02, 7, C.pole); k.rod([reach * .45, y1, z], [reach * .45, y0, z], .016, .016, 7, C.pole);
  for (const y of [y0, y1]) k.rod([0, y - .05, 0], [0, y + .05, 0], R(y) + .014, R(y) + .014, 14, C.band);
  k.at(reach, hy, .33, 0, .07); carHead(k); for (const x of [-.36, .36]) for (const y of [.2, -.2]) k.box(x - .03, x + .03, y - .03, y + .03, -.36, -.24, C.band); k.pop();
  if (name) { const y = hy - .5; k.at(reach, y, .07); plate(k, name, .02); k.pop(); for (const x of [-.4, .4]) k.rod([reach + x, y - .17, .03], [reach + x, y1, .01], .014, .014, 6, C.band); }
  for (const [a, gp] of peds) { k.gp = gp; k.at(0, 0, 0, a); k.at(.36, 2.95, .1); pedHead(k); k.pop(); for (const y of [2.95 + .22, 2.95 - .22]) { k.rod([0, y, 0], [.36, y, -.17], .02, .02, 7, C.pole); k.rod([0, y - .035, 0], [0, y + .035, 0], R(y) + .01, R(y) + .01, 12, C.band); } k.pop(); }
}
/** 방면표지: 곧은 기둥에서 차도 위(+x)로 내민다. 판 아래 끝 5.0m */
export function guideMast(k, n, reach = 3.2) {
  const [w, h] = FORM[n], y = 5 + h / 2, ys = [y + .55, y - .55], r = .13, top = y + 1.15;
  k.rod([0, 0, 0], [0, .05, 0], .24, .24, 14, C.base); k.rod([0, .05, 0], [0, top, 0], r, .095, 14, C.pole); k.rod([0, top, 0], [0, top + .05, 0], .1, .03, 14, C.pole);
  for (const Y of ys) { k.rod([0, Y, 0], [reach + w / 2 - .15, Y, 0], .065, .05, 10, C.pole); k.rod([.02, Y, 0], [.2, Y, 0], .1, .1, 10, C.band); }
  k.at(reach, y, .11); plate(k, n, .03); k.pop(); for (const d of [-.85, 0, .85]) k.box(reach + d - .03, reach + d + .03, y - .92, y + .92, .045, .08, C.band);
}

/** 재질: 렌즈는 켜짐 값 uSig(citymats.js sigU, 1~10번)로 켠다. aG = 그 갈래의 묶음 첫 번호(차 0·3, 보행 6·8) */
export function kitMaterial(atlas, sigU) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true }), U = { uAtlas: { value: atlas }, uGlow: { value: 2.6 } }; m.userData.glow = U.uGlow; // 렌즈가 빛나는 세기: main.js applyDay가 낮에 낮춘다
  m.customProgramCacheKey = () => 'roadkit' + shadowKey();
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, sigU, TILE_U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aUv; attribute float aK, aG; varying vec2 vA; varying float vK, vG; varying vec3 vRW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvA = aUv; vK = aK; vG = aG; vRW = (modelMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uAtlas; uniform float uSig[10]; uniform float uGlow; varying vec2 vA; varying float vK, vG; varying vec3 vRW;\n' + TILE_GLSL + LAMP_GLSL)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 kEm = vec3(0.); int kk = int(vK + .5); vec3 kT = texture2D(uAtlas, vA).rgb;
      if (kk == 1) diffuseColor.rgb = kT;
      else if (kk > 1) {
        int gi = int(vG + .5) + (kk < 5 ? kk - 2 : kk == 5 ? 1 : 0); float on = step(1., uSig[gi]);
        if (kk < 5) { // 색유리 한 장: 안쪽 잔 무늬, 전구가 있는 가운데가 밝다
          vec3 g = kk == 2 ? vec3(.02, .56, .40) : kk == 3 ? vec3(1., .40, .02) : vec3(1., .055, .03);
          float r2 = dot(vA, vA), px = length(fwidth(vA)) * 11.; vec2 w = abs(fract(vA * 5.5) - .5) * 2.; float wf = mix(.5, max(w.x, w.y), clamp(1.4 - px, 0., 1.));
          float hot = exp(-r2 * 5.);
          vec3 off = kk == 2 ? vec3(.012, .085, .16) : kk == 3 ? vec3(.24, .10, .015) : vec3(.15, .012, .03); // 꺼진 색유리: 짙은 파랑·갈색·자주
          diffuseColor.rgb = off * (.85 + .3 * wf) * (1. - .55 * on);
          kEm = g * on * (.62 + .5 * hot + .22 * (wf - .5) - .22 * r2) + mix(g, vec3(1.), .35) * on * hot * .14;
        } else { // 네모 바탕이 켜지고 사람은 희다
          vec3 g = kk == 5 ? vec3(.86, .035, .02) : vec3(.0, .42, .30); float fig = kT.r, sq = kT.g; vec2 q = vA;
          diffuseColor.rgb = mix(vec3(.004), mix(g * .09 + .006, vec3(.09, .085, .08), fig), sq) * (1. - .5 * on);
          kEm = mix(g * .95, vec3(1.05, .95, .74), fig) * sq * on;
        }
      }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += kEm * uGlow + diffuseColor.rgb * lampAll(vec2(vRW.x, -vRW.z), inverseTransformDirection(normal, viewMatrix), 2.5);' /* 가로등 빛. 땅의 높이를 몰라서 2.5m로 친다 */);
    shadowPatch(s);
  };
  return m;
}
export async function loadKitAtlas(base) { return loadAtlas(new URL('./models/roadkit.webp', base).href); }
async function loadAtlas(url) { const t = await new THREE.TextureLoader().loadAsync(url); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
