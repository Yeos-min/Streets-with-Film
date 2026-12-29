// 전봇대·가로등의 모양 모으기와 재질(2026-12-23에 lab/roadsigns/kit.js를 옮기고 그림자와 도시 불빛을 이었다). 새 도시(?city=w)에서만 쓴다. 신호등·표지판은 아직 props/roadkit.js
// 신호등·도로 표지판 시험(2026-12-23, claude.ai의 Claude). 1990~2000년대 전구식. dusk/는 고치지 않았다.
// 근거: 조사/2026-12-23_신호등_표지판_90-00년대.md. 단위 m, 앞은 +z, 위는 +y.
// 재질 하나·그림 한 장(atlas.webp)으로 모두 그린다. 꼭짓점 값 aK: 0 색만, 1 표지 그림, 2·3·4 차 신호 초록·노랑·빨강, 5·6 보행 빨강·초록.
import { TILE_U, TILE_GLSL, LAMP_GLSL } from '../fx/lighttile.js';
import THREE from '../../src/three.js';
import { shadowPatch, shadowKey } from '../fx/shadow.js';
const CELL = {"stop":[0.00488,0.76563,0.19531,0.22786],"cross":[0.20996,0.76563,0.14648,0.22786],"onewayR":[0.36621,0.87956,0.14648,0.11393],"onewayL":[0.36621,0.75781,0.14648,0.11393],"name0":[0.52246,0.88411,0.23438,0.10938],"name1":[0.76172,0.88411,0.23438,0.10938],"name2":[0.52246,0.76693,0.23438,0.10938],"name3":[0.76172,0.76693,0.23438,0.10938],"nopark":[0.00488,0.55404,0.14648,0.19531],"noparkT":[0.15869,0.55404,0.14648,0.19531],"sp30":[0.3125,0.55404,0.14648,0.19531],"sp40":[0.46631,0.55404,0.14648,0.19531],"sp50":[0.62012,0.55404,0.14648,0.19531],"noentry":[0.77393,0.55404,0.14648,0.19531],"pedR":[0.92773,0.6582,0.06836,0.09115],"pedG":[0.92773,0.55729,0.06836,0.09115],"guide0":[0.00488,0.05599,0.48779,0.48177],"guide1":[0.50293,0.05599,0.48779,0.48177]};
const lin = c => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; };
/** 색에 재질을 붙인다. 1 콘크리트, 2 아연도금, 3 칠한 쇠, 4 사기(애자), 5 검은 피복·고무 */
export const mat = (c, m) => Object.assign(typeof c === 'string' ? lin(c) : [...c], { m });
const C = { body: mat('#c3c9c8', 3), rim: mat('#aab1b1', 3), dark: lin('#15181a'), hood: mat('#b4bbba', 3), steel: mat('#a3aaaa', 2), pole: mat('#b1b6b4', 2), base: mat('#8f9593', 2), post: mat('#e6e8e3', 3), back: mat('#9ba09e', 2), band: mat('#7f8583', 2), w: [1, 1, 1] };

/** 꼭짓점 모으기 */
export class Kit {
  constructor() { this.P = []; this.N = []; this.C = []; this.U = []; this.K = []; this.m = new THREE.Matrix4(); this.st = []; }
  push(m) { this.st.push(this.m.clone()); this.m.multiply(m); return this; }
  pop() { this.m = this.st.pop(); return this; }
  at(x, y, z, ry = 0, rx = 0) { return this.push(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, 0, 'YXZ')).setPosition(x, y, z)); }
  /** p 점 셋, n 법선 셋(없으면 면 법선), u 그림 자리 셋 */
  tri(p, c, n, u, k = 0) {
    const v = p.map(q => new THREE.Vector3(...q).applyMatrix4(this.m));
    const f = n ? null : v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0])).normalize();
    for (let i = 0; i < 3; i++) { const q = n ? new THREE.Vector3(...n[i]).transformDirection(this.m) : f; this.P.push(v[i].x, v[i].y, v[i].z); this.N.push(q.x, q.y, q.z); this.C.push(...c); this.U.push(...(u ? u[i] : [v[i].y, 0])); this.K.push(k || -(c.m || 0)); }
  }
  quad(a, b, c, d, col, n, u, k) { this.tri([a, b, c], col, n && [n[0], n[1], n[2]], u && [u[0], u[1], u[2]], k); this.tri([a, c, d], col, n && [n[0], n[2], n[3]], u && [u[0], u[2], u[3]], k); }
  box(x0, x1, y0, y1, z0, z1, c) {
    const v = (x, y, z) => [x, y, z];
    this.quad(v(x0, y0, z1), v(x1, y0, z1), v(x1, y1, z1), v(x0, y1, z1), c); this.quad(v(x1, y0, z0), v(x0, y0, z0), v(x0, y1, z0), v(x1, y1, z0), c);
    this.quad(v(x1, y0, z1), v(x1, y0, z0), v(x1, y1, z0), v(x1, y1, z1), c); this.quad(v(x0, y0, z0), v(x0, y0, z1), v(x0, y1, z1), v(x0, y1, z0), c);
    this.quad(v(x0, y1, z1), v(x1, y1, z1), v(x1, y1, z0), v(x0, y1, z0), c); this.quad(v(x0, y0, z0), v(x1, y0, z0), v(x1, y0, z1), v(x0, y0, z1), c);
  }
  /** a에서 b까지의 관 */
  rod(a, b, r0, r1, n, c, cap = true) { // cap: true 양쪽 마개, 'b' 끝만(뿌리가 박혀 안 보이는 것), false 없음
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A).normalize(), s = Math.abs(d.y) > .9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), e = s.cross(d).normalize(), f = d.clone().cross(e);
    const q = i => { const t = i / n * Math.PI * 2; return e.clone().multiplyScalar(Math.cos(t)).addScaledVector(f, Math.sin(t)); };
    for (let i = 0; i < n; i++) { const u = q(i), v = q(i + 1), p = (O, w, r) => O.clone().addScaledVector(w, r).toArray(); this.quad(p(A, u, r0), p(A, v, r0), p(B, v, r1), p(B, u, r1), c, [u, v, v, u].map(w => w.toArray())); if (cap) { this.tri([B.toArray(), p(B, u, r1), p(B, v, r1)], c); if (cap !== 'b') this.tri([A.toArray(), p(A, v, r0), p(A, u, r0)], c); } }
  }
  /** 점들을 잇는 굽은 관 하나. 마디마다 고리 하나를 앞뒤가 같이 써서 이음매가 없다. r: 굵기(점마다 다르면 배열) */
  tube(P, r, n, c, cap = true) {
    const V = P.map(p => new THREE.Vector3(...p)), m = V.length, T = V.map((v, i) => V[Math.min(m - 1, i + 1)].clone().sub(V[Math.max(0, i - 1)]).normalize()), rr = i => Array.isArray(r) ? r[i] : r;
    let e = (Math.abs(T[0].y) > .9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).cross(T[0]).normalize(); const Q = [];
    for (let i = 0; i < m; i++) { e = e.addScaledVector(T[i], -e.dot(T[i])).normalize(); const f = T[i].clone().cross(e), k = i && i < m - 1 ? 1 / Math.max(.6, Math.sqrt((1 + V[i].clone().sub(V[i - 1]).normalize().dot(V[i + 1].clone().sub(V[i]).normalize())) / 2)) : 1; // 꺾인 마디에서 가늘어지지 않게
      Q.push(Array.from({ length: n }, (_, j) => { const t = j / n * Math.PI * 2, w = e.clone().multiplyScalar(Math.cos(t)).addScaledVector(f, Math.sin(t)); return [V[i].clone().addScaledVector(w, rr(i) * k).toArray(), w.toArray()]; })); e = e.clone(); }
    for (let i = 0; i + 1 < m; i++) for (let j = 0; j < n; j++) { const h = (j + 1) % n, a = Q[i][j], b = Q[i][h], g = Q[i + 1][h], d = Q[i + 1][j]; this.quad(a[0], b[0], g[0], d[0], c, [a[1], b[1], g[1], d[1]]); }
    if (cap) for (let j = 1; j + 1 < n; j++) { this.tri([Q[0][0][0], Q[0][j + 1][0], Q[0][j][0]], c); const z = Q[m - 1]; this.tri([z[0][0], z[j][0], z[j + 1][0]], c); }
  }
  /** 몇 점을 지나는 부드러운 길 */
  static bend(P, m = 4) { const g = i => P[Math.max(0, Math.min(P.length - 1, i))], o = [P[0]]; for (let i = 0; i + 1 < P.length; i++) for (let s = 1; s <= m; s++) { const t = s / m, [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)]; o.push(b.map((v, q) => .5 * (2 * v + (c[q] - a[q]) * t + (2 * a[q] - 5 * v + 4 * c[q] - d[q]) * t * t + (3 * v - a[q] - 3 * c[q] + d[q]) * t * t * t))); } return o; }
  /** 모서리가 둥근 네모꼴 통. rings: [안으로 들인 값, z] */
  shell(w, h, r, seg, rings, c, back = c) {
    const L = i => { const o = []; for (const [sx, sy, t0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let q = 0; q <= seg; q++) { const t = (t0 + q / seg) * Math.PI / 2, R = r - i; o.push([sx * (w / 2 - r) + Math.cos(t) * R, sy * (h / 2 - r) + Math.sin(t) * R, Math.cos(t), Math.sin(t)]); } return o; };
    const Q = rings.map(([i, z]) => ({ z, i, p: L(i) })), n = Q[0].p.length;
    for (let a = 0; a + 1 < Q.length; a++) { const A = Q[a], B = Q[a + 1], dz = B.z - A.z, di = B.i - A.i, l = Math.hypot(dz, di), nz = di / l, nr = dz / l; for (let j = 0; j < n; j++) { const k = (j + 1) % n, f = q => [q[2] * nr, q[3] * nr, nz]; this.quad([A.p[j][0], A.p[j][1], A.z], [A.p[k][0], A.p[k][1], A.z], [B.p[k][0], B.p[k][1], B.z], [B.p[j][0], B.p[j][1], B.z], c, [f(A.p[j]), f(A.p[k]), f(B.p[k]), f(B.p[j])]); } }
    for (const [R, s, col] of [[Q[0], -1, back], [Q[Q.length - 1], 1, c]]) for (let j = 0; j < n; j++) { const k = (j + 1) % n, a = [R.p[j][0], R.p[j][1], R.z], b = [R.p[k][0], R.p[k][1], R.z]; this.tri(s > 0 ? [[0, 0, R.z], a, b] : [[0, 0, R.z], b, a], col); }
  }
  /** 그림 칸 하나를 네모로(앞이 +z, 가운데 0,0) */
  decal(cell, w, h, z = 0) { const [u, v, U, V] = cell; this.quad([-w / 2, -h / 2, z], [w / 2, -h / 2, z], [w / 2, h / 2, z], [-w / 2, h / 2, z], C.w, null, [[u, v], [u + U, v], [u + U, v + V], [u, v + V]], 1); }
  /** 사진 칸 안의 자리(0~1, 왼위가 0,0) → 그림 좌표 */
  static at(cell, u, v) { return [cell[0] + u * cell[2], cell[1] + (1 - v) * cell[3]]; }
  /** 나사·볼트 머리(앞이 +z) */
  bolt(x, y, z, r = .008, t = .006, c = C.band) { this.rod([x, y, z], [x, y, z + t], r, r * .85, 6, c, 'b'); }
  /** 같은 자리·법선·색·그림 자리의 꼭짓점은 하나로 합치고 번호로 가리킨다 */
  geometry() {
    const S = [['position', this.P, 3, 1e5], ['normal', this.N, 3, 200], ['color', this.C, 3, 1e3], ['aUv', this.U, 2, 1e5], ['aK', this.K, 1, 1]], O = S.map(() => []), at = new Map(), I = [], n = this.K.length;
    for (let i = 0; i < n; i++) { let key = ''; for (const [, a, s, q] of S) for (let j = 0; j < s; j++) key += Math.round(a[i * s + j] * q) + ','; let v = at.get(key); if (v === undefined) { at.set(key, v = at.size); S.forEach(([, a, s], w) => { for (let j = 0; j < s; j++) O[w].push(a[i * s + j]); }); } I.push(v); }
    const J = []; for (let i = 0; i < n; i += 3) if (I[i] !== I[i + 1] && I[i + 1] !== I[i + 2] && I[i] !== I[i + 2]) J.push(I[i], I[i + 1], I[i + 2]);
    const g = new THREE.BufferGeometry(); S.forEach(([k, , s], w) => g.setAttribute(k, new THREE.Float32BufferAttribute(O[w], s))); g.setIndex(J); return g;
  }
}

/**
 * 멀리서 볼 때의 모양(2026-12-23). 같은 만들기 코드를 그대로 돌리되 작은 부품은 빼고 둥근 것은 면을 줄인다. 그래서 가까운 모양과 어긋나지 않는다.
 * lod 1: 화면에서 1cm가 반 화소쯤부터(20m), 2: 10cm가 1.5화소쯤부터(60m). 만들기 코드는 k.lod를 보고 사진 붙인 면도 줄인다
 */
export class KitLod extends Kit {
  constructor(lod) { super(); this.lod = lod; this.q = lod === 1 ? { d: .015, long: .12, s: .05, collar: .045, body: 8, seg: .5, lo: 4 } : { d: .05, long: .75, s: .16, collar: .2, body: 6, seg: .3, lo: 4 }; }
  rod(a, b, r0, r1, n, c, cap = true) {
    const Q = this.q, d = 2 * Math.max(r0, r1), L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (Math.max(d, L) < Q.s || (d < Q.d && L < Q.long)) return;
    const up = Math.abs(b[0] - a[0]) + Math.abs(b[2] - a[2]) < L * .01, onAxis = up && a[0] === 0 && a[2] === 0 && d > .16;
    if (onAxis && L < Q.collar) return;                                            // 기둥을 감은 쇠띠
    super.rod(a, b, r0, r1, d < Q.d ? 3 : onAxis ? Q.body : Math.max(Q.lo, Math.round(n * Q.seg)), c, d > Q.d * 2 ? cap : false);
  }
  /** 가는 선은 세모꼴로, 점은 하나씩 걸러서. 60m 밖에서는 굵은 것만 */
  tube(P, r, n, c, cap) { const w = Array.isArray(r) ? r[0] : r, thin = w < .03; if (thin && this.lod === 2) return; if (thin) P = P.filter((_, i) => i % 2 === 0 || i === P.length - 1); super.tube(P, r, thin ? 3 : this.lod === 1 ? Math.max(5, Math.round(n * .6)) : 5, c, false); }
  /** 작아도 남겨야 하는 관(처진 선, 발판 볼트) */
  wire(a, b, r) { super.rod(a, b, r, r, 3, this.wc, false); }
  box(x0, x1, y0, y1, z0, z1, c) { const Q = this.q, D = [x1 - x0, y1 - y0, z1 - z0].sort((p, q) => q - p); if (D[0] < Q.s || (D[1] < Q.d && D[0] < Q.long)) return; super.box(x0, x1, y0, y1, z0, z1, c); }
  shell(w, h, r, seg, rings, c, back) { if (this.lod === 2) return this.box(-w / 2, w / 2, -h / 2, h / 2, rings[0][1], rings[rings.length - 1][1], c); super.shell(w, h, r, 1, [rings[0], rings[rings.length - 1]], c, back); }
  decal(cell, w, h, z) { if (Math.max(w, h) > this.q.s) super.decal(cell, w, h, z); }
  bolt() {}
}

/** 차량등: 몸통 1.25 x 0.45, 렌즈 30cm, 차양 38cm. 가운데가 (0, 0, 0), 앞면이 z = 0 */
export function carHead(k) {
  k.shell(1.25, .45, .19, 5, [[.05, -.27], [0, -.22], [0, -.03], [.03, 0]], C.body);
  for (const x of [-.2, .2]) k.box(x - .003, x + .003, -.2, .2, -.0002, .0015, C.dark);                 // 문 사이 틈
  for (const x of [-.4, 0, .4]) { for (const q of [-.075, .075]) { k.box(x + q - .018, x + q + .018, .19, .228, -.035, .008, C.rim); k.rod([x + q - .02, .212, .004], [x + q + .02, .212, .004], .007, .007, 7, C.band); } k.box(x - .016, x + .016, -.232, -.19, -.03, .01, C.rim); k.bolt(x, -.205, .01, .009, .008); k.rod([x + .12, -.226, -.14], [x + .12, -.245, -.14], .012, .012, 7, C.dark); }
  for (const [x, y] of [[-.57, .1], [-.57, -.1], [.57, .1], [.57, -.1]]) k.bolt(x, y, 0, .009, .006);
  k.rod([-.3, -.22, -.18], [-.22, -.3, -.2], .011, .011, 6, C.dark, false); k.rod([-.22, -.3, -.2], [-.02, -.31, -.24], .011, .011, 6, C.dark, false); k.rod([-.02, -.31, -.24], [.1, -.22, -.26], .011, .011, 6, C.dark, false); // 아래로 늘어진 전선
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * .4, r = .168, N = 12, a0 = 2.3, e = [];
    for (let q = 0; q < 20; q++) { const a = q / 20 * 6.2832, b = (q + 1) / 20 * 6.2832, P = t => [x + Math.cos(t) * .15, Math.sin(t) * .15, .012], U = t => [Math.cos(t), Math.sin(t)], O = t => [x + Math.cos(t) * r, Math.sin(t) * r, .004]; k.tri([[x, 0, .012], P(a), P(b)], C.w, null, [[0, 0], U(a), U(b)], 2 + i); k.quad(P(a), O(a), O(b), P(b), C.dark); } for (let q = 0; q < 20; q++) { const a = q / 20 * 6.2832, b = (q + 1) / 20 * 6.2832, P = (t, R, z) => [x + Math.cos(t) * R, Math.sin(t) * R, z], n = [Math.cos(a), Math.sin(a), .4], m = [Math.cos(b), Math.sin(b), .4]; k.quad(P(a, .152, .013), P(a, .164, .016), P(b, .164, .016), P(b, .152, .013), C.rim, [n, n, m, m].map(v => [-v[0] * .4, -v[1] * .4, 1])); } for (const q of [.5, 2.64, 3.9, 5.5]) k.bolt(x + Math.cos(q) * .177, Math.sin(q) * .177, .002, .007, .006);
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
const FORM = { stop: [.8, .7], cross: [.6, .7], onewayR: [.6, .35], onewayL: [.6, .35], noentry: [.6, .6], nopark: [.6, .6], noparkT: [.6, .6], sp30: [.6, .6], sp40: [.6, .6], sp50: [.6, .6], name0: [1.2, .42], name1: [1.2, .42], name2: [1.2, .42], name3: [1.2, .42], guide0: [2.7, 2], guide1: [2.7, 2] };
const round = (P, r, seg = 3) => { const o = [], n = P.length; for (let i = 0; i < n; i++) { const a = P[(i + n - 1) % n], b = P[i], c = P[(i + 1) % n], u = [a[0] - b[0], a[1] - b[1]], v = [c[0] - b[0], c[1] - b[1]], lu = Math.hypot(...u), lv = Math.hypot(...v), th = Math.acos((u[0] * v[0] + u[1] * v[1]) / lu / lv), t = r / Math.tan(th / 2); const p = [b[0] + u[0] / lu * t, b[1] + u[1] / lu * t], q = [b[0] + v[0] / lv * t, b[1] + v[1] / lv * t]; for (let s = 0; s <= seg; s++) { const w = s / seg; o.push([p[0] * (1 - w) ** 2 + 2 * w * (1 - w) * b[0] + q[0] * w * w, p[1] * (1 - w) ** 2 + 2 * w * (1 - w) * b[1] + q[1] * w * w]); } } return o; };
const outline = n => { const [w, h] = FORM[n]; if (n === 'stop') return round([[0, -.3465], [.4, .3465], [-.4, .3465]], .035); if (n === 'cross') return round([[.3, -.35], [.3, -.15], [0, .37], [-.3, -.15], [-.3, -.35]], .035); if (h === w) return Array.from({ length: 28 }, (_, i) => [Math.cos(i / 28 * 6.2832) * .3, Math.sin(i / 28 * 6.2832) * .3]); const r = n.startsWith('guide') ? .09 : .03; return round([[w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2], [-w / 2, -h / 2]], r); };
export const signSize = n => FORM[n];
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
export function signalPole(k, { reach = 4.2, hy = 5.45, name = null, peds = [0, Math.PI / 2] } = {}) {
  const H = hy + .75, R = y => .11 - .035 * y / H;
  k.rod([0, 0, 0], [0, .3, 0], .125, .125, 14, C.base); k.rod([0, .3, 0], [0, H, 0], R(0), R(H), 14, C.pole, false); k.rod([0, H, 0], [0, H + .04, 0], R(H) + .008, .03, 14, C.pole);
  k.box(-.2, -.07, 1.05, 1.5, -.13, .1, C.steel);                     // 단자함
  const x1 = reach + .7, z = -.02, y0 = hy + .2, y1 = hy - .2;      // 두 줄 팔이 등 뒤로 지나간다
  k.rod([0, y0, z], [x1, y0, z], .038, .03, 9, C.pole); k.rod([0, y1, z], [x1, y1, z], .024, .024, 8, C.pole); k.rod([x1 - .03, y1, z], [x1 - .03, y0, z], .02, .02, 7, C.pole); k.rod([reach * .45, y1, z], [reach * .45, y0, z], .016, .016, 7, C.pole);
  for (const y of [y0, y1]) k.rod([0, y - .05, 0], [0, y + .05, 0], R(y) + .014, R(y) + .014, 14, C.band);
  k.at(reach, hy, .33, 0, .07); carHead(k); for (const x of [-.36, .36]) for (const y of [.2, -.2]) k.box(x - .03, x + .03, y - .03, y + .03, -.36, -.24, C.band); k.pop();
  if (name) { const y = hy - .5; k.at(reach, y, .07); plate(k, name, .02); k.pop(); for (const x of [-.4, .4]) k.rod([reach + x, y - .17, .03], [reach + x, y1, .01], .014, .014, 6, C.band); }
  for (const a of peds) { k.at(0, 0, 0, a); k.at(.36, 2.95, .1); pedHead(k); k.pop(); for (const y of [2.95 + .22, 2.95 - .22]) { k.rod([0, y, 0], [.36, y, -.17], .02, .02, 7, C.pole); k.rod([0, y - .035, 0], [0, y + .035, 0], R(y) + .01, R(y) + .01, 12, C.band); } k.pop(); }
}
/** 방면표지: 곧은 기둥에서 차도 위(+x)로 내민다. 판 아래 끝 5.0m */
export function guideMast(k, n, reach = 3.2) {
  const [w, h] = FORM[n], y = 5 + h / 2, ys = [y + .55, y - .55], r = .13, top = y + 1.15;
  k.rod([0, 0, 0], [0, .05, 0], .24, .24, 14, C.base); k.rod([0, .05, 0], [0, top, 0], r, .095, 14, C.pole); k.rod([0, top, 0], [0, top + .05, 0], .1, .03, 14, C.pole);
  for (const Y of ys) { k.rod([0, Y, 0], [reach + w / 2 - .15, Y, 0], .065, .05, 10, C.pole); k.rod([.02, Y, 0], [.2, Y, 0], .1, .1, 10, C.band); }
  k.at(reach, y, .11); plate(k, n, .03); k.pop(); for (const d of [-.85, 0, .85]) k.box(reach + d - .03, reach + d + .03, y - .92, y + .92, .045, .08, C.band);
}

/** 재질 결(grain.webp): 콘크리트 알갱이·아연 꽃무늬·때를 물체 자리에서 읽고, 하늘 비침과 해 반짝임을 더한다. 가로등 재질도 이것을 쓴다 */
export const GRAIN = { uGrain: { value: null }, uDirt: { value: 1 }, uSkyA: { value: new THREE.Color('#8fb0dc') }, uSkyB: { value: new THREE.Color('#e4e9ee') }, uGnd: { value: new THREE.Color('#4a4a4a') }, uSunD: { value: new THREE.Vector3(.4, .7, .6).normalize() }, uSunC: { value: new THREE.Color('#fff1dc') } };
export async function loadGrain(url) { const t = await new THREE.TextureLoader().loadAsync(url); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; GRAIN.uGrain.value = t; return t; }
export const GR_VERT = ['varying vec3 vGP; varying vec3 vGN; varying vec3 vGW;', `
#ifdef USE_INSTANCING
  vGP = position + fract(instanceMatrix[3].xyz * vec3(.137, 0., .173)) * vec3(7., 0., 7.); vGW = (modelMatrix * instanceMatrix * vec4(position, 1.)).xyz; // 얼룩은 세운 자리마다 다르게
#else
  vGP = position; vGW = (modelMatrix * vec4(position, 1.)).xyz;
#endif
  vGN = normal;`];
export const GR_PARS = `uniform sampler2D uGrain; uniform float uDirt; uniform vec3 uSkyA, uSkyB, uGnd, uSunD, uSunC; varying vec3 vGP; varying vec3 vGN; varying vec3 vGW;
  float gH, gGloss, gF0; vec3 gW;
  vec3 gr(vec3 p) { return texture2D(uGrain, p.zy).rgb * gW.x + texture2D(uGrain, p.xz).rgb * gW.y + texture2D(uGrain, p.xy).rgb * gW.z; }
  /** 때와 결. m 재질 번호, h 땅에서 높이 */
  vec3 grainCol(vec3 c, int m, float h) {
    vec3 a = pow(abs(normalize(vGN)), vec3(3.)); gW = a / (a.x + a.y + a.z); gH = 0.; gGloss = 0.; gF0 = .04;
    vec3 big = gr(vGP * .31), st = gr(vGP * vec3(3.1, .16, 3.1) + .37); float run = smoothstep(.5, .78, st.b) * (1. - gW.y), blot = smoothstep(.42, .75, big.b);
    if (m == 1) { vec3 f = gr(vGP * 1.7), f2 = gr(vGP * 5.3); gH = f.r * .7 + f2.r * .3; c *= .62 + .72 * mix(f.r, f2.r, .35); c *= mix(vec3(1.), vec3(.60, .59, .56), run * .8 * uDirt); c *= mix(vec3(1.05), vec3(.86, .84, .78), blot * uDirt); c *= mix(.62, 1., smoothstep(-.05, .75, h + (st.b - .5) * .9)); gGloss = .04; }
    else if (m == 2) { vec3 f = gr(vGP * 6.5); gH = f.g * .25; c *= .74 + .52 * f.g; c = mix(c, c * vec3(1.1, 1.1, 1.08) + .02, blot * .5); float rs = gr(vGP * 1.13 + .21).b * .62 + run * .20 + (gr(vGP * 9.).b - .5) * .34 + (f.r - .5) * .3; float ru = smoothstep(.60, .82, rs) * uDirt; c = mix(c, c * vec3(.86, .66, .46), smoothstep(.46, .66, rs) * .55 * uDirt); c = mix(c, vec3(.15, .062, .026) * (.6 + .9 * f.r), ru * .8); c *= mix(1., .72, run * .6 * uDirt); gGloss = (.34 + .3 * (f.g - .5)) * (1. - ru); gF0 = .30; }
    else if (m == 3) { vec3 f = gr(vGP * 2.7); gH = f.r * .12; c *= .93 + .12 * f.r; c *= mix(vec3(1.), vec3(.66, .63, .57), run * .75 * uDirt); c *= mix(1.03, .88, blot * uDirt); float rs = gr(vGP * 2.9 + .5).b * .7 + run * .16 + (gr(vGP * 11.).b - .5) * .36 + (f.r - .5) * .25; float ch = smoothstep(.66, .74, rs) * uDirt; c = mix(c, c * vec3(.88, .72, .54), smoothstep(.54, .70, rs) * .5 * uDirt); c = mix(c, vec3(.13, .055, .026) * (.7 + .6 * f.r), ch * .75); c *= mix(.72, 1., smoothstep(-.05, .6, h + (st.b - .5) * .7)); gGloss = .22 * (1. - ch) * (1. - .5 * run); }
    else if (m == 4) { c *= mix(1.03, .74, max(run, blot * .6) * uDirt); gGloss = .8; gF0 = .05; }
    else if (m == 6) { vec3 f = gr(vGP * 3.1); c *= .95 + .08 * f.r; c *= mix(vec3(1.), vec3(.70, .68, .62), run * .8 * uDirt); c *= mix(.7, 1., smoothstep(-.05, .6, h + (st.b - .5) * .7)); gGloss = .12; } // 비닐관
    else if (m == 5) { c *= .8 + .4 * gr(vGP * 4.).r; gGloss = .3; }
    return c; }
  /** 그림이 있는 판(광고·표지): 바래고 때가 흐른다 */
  vec3 grainPrint(vec3 c) { vec3 a = pow(abs(normalize(vGN)), vec3(3.)); gW = a / (a.x + a.y + a.z); vec3 big = gr(vGP * .43), st = gr(vGP * vec3(4.3, .22, 4.3) + .11), f = gr(vGP * 3.7); float run = smoothstep(.52, .8, st.b) * uDirt; c = mix(c, vec3(dot(c, vec3(.3, .6, .1))) * 1.05, .10 * uDirt); c *= mix(vec3(1.02), vec3(.74, .71, .64), run * .55); c *= .95 + .10 * f.r; gH = 0.; gGloss = .3 * (1. - .6 * run); gF0 = .04; return c; }
  vec3 grainSpec(vec3 nV, vec3 vV) { vec3 nW = normalize((vec4(nV, 0.) * viewMatrix).xyz), v = normalize(cameraPosition - vGW), r = reflect(-v, nW); float f = gF0 + (1. - gF0) * pow(1. - max(dot(nW, v), 0.), 5.); vec3 sky = mix(uGnd, mix(uSkyB, uSkyA, smoothstep(.05, .7, r.y)), smoothstep(-.18, .12, r.y)); float g = clamp(gGloss, 0., 1.); vec3 hh = normalize(v + uSunD); return sky * f * g + uSunC * pow(max(dot(nW, hh), 0.), mix(12., 220., g)) * g * mix(.35, 1.6, g) * step(0., dot(nW, uSunD)); }
  vec3 grainBump(vec3 nV, vec3 pV) { vec3 sx = dFdx(pV), sy = dFdy(pV), r1 = cross(sy, nV), r2 = cross(nV, sx); float d = dot(sx, r1), k = .0030; vec3 g = sign(d) * (dFdx(gH) * k * r1 + dFdy(gH) * k * r2); float fade = clamp(1. - length(vViewPosition) / 14., 0., 1.); return normalize(abs(d) * nV - g * fade); }
`;
/** 결 재질의 평균(밝기 셋, 반짝임). 가까운 재질을 60m에서 그린 값에 맞춘 것. 차례는 mat의 번호 */
export const KF = [[1, 1, 1, 0], [.847, .827, .766, .04], [1.31, 1.333, 1.334, .3], [.84, .834, .827, .3], [.904, .91, .913, .6], [1.02, 1.02, 1.02, .3], [.968, .967, .962, .12]].map(v => new THREE.Vector4(...v));
/** 재질: 렌즈는 켜짐 값 uOn(차 초록·노랑·빨강, 보행 빨강·초록)으로 켠다 */
/** 도시 불빛(citymats.js LU): 바닥에 구운 가로등·가게 빛이 기둥 아래쪽을 비춘다 */
export const CITY_L = { uWallL: { value: 0 }, tLightW: { value: null }, uLightRectW: { value: new THREE.Vector4() } };
export function kitMaterial(atlas, { far = false, tint = 0 } = {}) { // tint: 인스턴스 색(props/front90.js). 재질 번호 끝에 .25가 붙은 칠만 물들이고, 그림(10.25)은 색의 r·g를 칸 자리로 쓴다. 값은 [가로 칸 수, 세로 칸 수]
  // far: 멀리서 쓸 재질. 결을 읽지 않고 평균 밝기만 쓴다
  const U = { uAtlas: { value: atlas }, uOn: { value: [0, 0, 1, 0, 1] }, uGlow: { value: 1 }, uL: { value: 1 } };
  if (far) U.uKF = { value: KF };
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.customProgramCacheKey = () => 'p90' + (far ? 'far' : '') + (tint ? 'tint' + tint : '') + shadowKey();
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, GRAIN, CITY_L, TILE_U);
    if (tint) s.vertexShader = s.vertexShader.replace('#include <color_vertex>', 'vColor = color;\n#ifdef USE_INSTANCING_COLOR\nif (aK < 0. && fract(-aK) > .1 || aK > 8.1 && aK < 8.5) vColor *= instanceColor;\n#endif').replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING_COLOR\nif (aK > 10.1) vA = instanceColor.xy + aUv * vec2(' + (1 / tint[0]).toFixed(5) + ', ' + (1 / tint[1]).toFixed(5) + ');\n#endif');
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aUv; attribute float aK; varying vec2 vA; varying float vK, vHt;' + GR_VERT[0]).replace('#include <begin_vertex>', '#include <begin_vertex>\nvA = aUv; vK = aK; vHt = position.y;' + GR_VERT[1]);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D uAtlas; uniform float uOn[5]; uniform float uGlow; uniform float uL;${far ? ' uniform vec4 uKF[7];' : ''} varying vec2 vA; varying float vK, vHt; uniform sampler2D tLightW; uniform vec4 uLightRectW; uniform float uWallL;
${TILE_GLSL}${LAMP_GLSL}`).replace('#include <lights_lambert_pars_fragment>', '#include <lights_lambert_pars_fragment>\n' + GR_PARS)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 kEm = vec3(0.); int kk = int(floor(vK + .5)); vec4 kT4 = texture2D(uAtlas, vA); vec3 kT = kT4.rgb; gH = 0.; gGloss = 0.; gF0 = .04;
      ${far ? 'if (kk < 0) { diffuseColor.rgb *= uKF[-kk].rgb; gGloss = uKF[-kk].a; }\n      else if (kk == 1) { diffuseColor.rgb = mix(kT, vec3(dot(kT, vec3(.3, .6, .1))), .1) * .88; gGloss = .2; }' : 'if (kk < 0) diffuseColor.rgb = grainCol(diffuseColor.rgb, -kk, vA.x);\n      else if (kk == 1) diffuseColor.rgb = grainPrint(kT);'}
      else if (kk >= 10) { // 사진에서 온 그림. 10 종이, 11 칠한 쇠(윤곽대로), 12 칠한 쇠(둘레를 오림)
        if (kk != 11 && kT4.a < .5) discard; diffuseColor.rgb = kT * 1.06; gGloss = kk == 10 ? .05 : .32; gH = kk == 10 ? .3 + dot(kT, vec3(.3)) * .25 : 0.; }
      else if (kk == 7) { // 등기 유리: 사진 속 전구가 켜진다. 먼지와 누런 덮개는 남는다
        float lm = dot(kT, vec3(.3, .6, .1)), hot = smoothstep(.22, .6, lm); vec3 g = vColor; diffuseColor.rgb = mix(pow(kT, vec3(.72)) * vec3(1., .98, .94), vec3(.62, .60, .53), .14) * mix(1.2, .2, uL); gGloss = .6 * (1. - .8 * uL);
        kEm = uL * g * mix(vec3(1.), kT / max(lm, .06), .3) * (.42 + 1.1 * smoothstep(.02, .3, lm) + 2.2 * hot); }
      else if (kk == 8) { // 실외기의 앞면(props/air90.js): vA = 바람구멍의 가운데에서 잰 자리 ÷ 반지름(20cm). 철망은 화소보다 가늘어지면 평균으로 섞인다. 날개는 5cm 안쪽이라 보는 쪽에 따라 어긋난다
        float r = length(vA); vec3 pc = ${far ? 'vColor * uKF[3].rgb' : 'grainCol(vColor, 3, vHt)'}; if (r >= 1.) diffuseColor.rgb = pc * mix(.35, 1., smoothstep(1., 1.03, r)); else {
          vec2 tx = dFdx(vA), ty = dFdy(vA); vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition); float dt = tx.x * ty.y - ty.x * tx.y, w = max(length(tx), length(ty)); vec3 U = (px * ty.y - py * tx.y) / dt, V = (py * tx.x - px * ty.x) / dt, e = normalize(vViewPosition); float en = max(.25, abs(dot(e, normalize(cross(U, V))))); vec2 q = vA - vec2(dot(e, U), dot(e, V)) / dot(U, U) * .05 / en;
          float rq = length(q), an = atan(q.y, q.x) * 3. + rq * 2.6 + .6, bl = smoothstep(-.25, .15, sin(an)) * smoothstep(.98, .9, rq); vec3 c = mix(vec3(.010, .011, .012), vec3(.085, .098, .102) * (.55 + .6 * smoothstep(-.2, 1., sin(an + .7))), bl); c = mix(c, vec3(.17, .185, .19), smoothstep(.225, .205, rq)); if (rq > 1.) c = pc * .3; // 안쪽 벽
          float d = abs(fract(r * 15. + .5) - .5) / 15., s = abs(fract(atan(vA.y, vA.x) * 1.2732 + .5) - .5) / 1.2732 * r, h = .0082, aa = max(w * .75, 1e-4), m = max(1. - smoothstep(h - aa, h + aa, d), 1. - smoothstep(h - aa, h + aa, s)); m = mix(m, .3, smoothstep(.02, .06, w)); m = max(m, smoothstep(.235, .225, r)); // 동심원 철망, 살 여덟, 가운데 판
          diffuseColor.rgb = mix(c * (.82 + .18 * smoothstep(0., .05, d)), vec3(.27, .28, .26), m); gGloss = .16 * m; gH = 0.; } }
      else if (kk == 9) { vec3 g = vColor; float y = vA.y; diffuseColor.rgb = vec3(.66, .67, .64) * mix(.78, 1., y) * mix(1., .25, uL); gGloss = .5 * (1. - .7 * uL); kEm = uL * g * (.42 + .75 * exp(-pow((y - .42) * 2.6, 2.))); }
      else if (kk > 1) { gGloss = .55;
        float on = kk == 2 ? uOn[0] : kk == 3 ? uOn[1] : kk == 4 ? uOn[2] : kk == 5 ? uOn[3] : uOn[4];
        if (kk < 5) { // 색유리 한 장: 안쪽 잔 무늬, 전구가 있는 가운데가 밝다
          vec3 g = kk == 2 ? vec3(.02, .56, .40) : kk == 3 ? vec3(1., .40, .02) : vec3(1., .055, .03);
          float r2 = dot(vA, vA), px = length(fwidth(vA)) * 11.; vec2 w = abs(fract(vA * 5.5) - .5) * 2.; float wf = mix(.5, max(w.x, w.y), clamp(1.4 - px, 0., 1.));
          float hot = exp(-r2 * 5.);
          vec3 off = kk == 2 ? vec3(.012, .085, .16) : kk == 3 ? vec3(.24, .10, .015) : vec3(.15, .012, .03); // 꺼진 색유리: 짙은 파랑·갈색·자주
          diffuseColor.rgb = off * .5 * (.85 + .3 * wf) * (1. - .55 * on);
          kEm = g * on * (.62 + .5 * hot + .22 * (wf - .5) - .22 * r2) + mix(g, vec3(1.), .35) * on * hot * .14;
        } else { // 네모 바탕이 켜지고 사람은 희다
          vec3 g = kk == 5 ? vec3(.86, .035, .02) : vec3(.0, .42, .30); float fig = kT.r, sq = kT.g;
          diffuseColor.rgb = mix(vec3(.004), mix(g * .09 + .006, vec3(.09, .085, .08), fig), sq) * (1. - .5 * on);
          kEm = mix(g * .95, vec3(1.05, .95, .74), fig) * sq * on;
        }
      }`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (gH > 0.) normal = grainBump(normal, -vViewPosition);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += kEm * (kk == 7 ? 2.2 : kk > 6 ? 1. : uGlow);\ntotalEmissiveRadiance += diffuseColor.rgb * lampAll(vec2(vGW.x, -vGW.z), inverseTransformDirection(normal, viewMatrix), max(vHt, 0.));')
      .replace('#include <opaque_fragment>', 'if (gGloss > 0.) outgoingLight += grainSpec(normal, vViewPosition);\n#include <opaque_fragment>');
    shadowPatch(s);
  };
  return { m, U };
}
export async function loadAtlas(url) { const t = await new THREE.TextureLoader().loadAsync(url); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
