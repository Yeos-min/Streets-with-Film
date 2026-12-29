// 자판기 옆 빈 용기 통(2026-12-24, claude.ai의 Claude). 근거: 레퍼런스/자판기/자료판의 2001·2004·2005년 통, 조사/2026-12-24_빈용기통.md.
// 아래로 좁아지는 플라스틱 통 + 테 있는 뚜껑. 구멍은 뚜껑의 비스듬한 앞면에 진짜로 뚫려 있고, 뚜껑 밑으로 비닐봉지가 삐져나온다. 단위 m, 앞은 +z, 위는 +y, 등이 z = 0.
import THREE from '../../src/three.js';
import { Kit, mat, kitMaterial, loadAtlas } from './kit90.js';
const CELL = {"body": [0.00391, 0.44922, 0.46875, 0.54688], "band": [0.48828, 0.90234, 0.48828, 0.09375], "ban": [0.48828, 0.66797, 0.29297, 0.21484], "tag": [0.48828, 0.52148, 0.21484, 0.12695], "can": [0.00391, 0.19922, 0.39062, 0.21484]};
/** 통 빛깔: 사진에서 본 셋(파랑, 남색, 잿빛) */
const TONE = { blue: ['#2c5189', '#27497d'], navy: ['#26345c', '#202c50'], gray: ['#8b9196', '#7d8388'] };
const W = [1, 1, 1], BLACK = mat('#0b0c0e', 6), BAG = mat('#bcc3c4', 6), STEEL = mat('#b9bcbd', 2);
const N = 4; // 모서리 하나의 토막
/** 모서리가 둥근 네모 고리: 반폭 a, 뒤 z0, 앞 z1, 모서리 r. 앞쪽 곧은 변은 고리의 마지막과 처음 사이 */
const ring = (a, z0, z1, r) => { const o = []; for (const [cx, cz, t0] of [[a - r, z1 - r, 0], [a - r, z0 + r, -1], [-a + r, z0 + r, -2], [-a + r, z1 - r, -3]]) for (let i = 0; i <= N; i++) { const t = (t0 - i / N) * Math.PI / 2 + Math.PI / 2; o.push([cx + Math.cos(t) * r, cz + Math.sin(t) * r, Math.cos(t), Math.sin(t)]); } return o; };
/** 고리 두 개 이상을 잇는다. rows: [y, 고리, 법선의 위쪽 기울기]. front: 앞 곧은 변도 막나 */
function loft(k, rows, c, front = () => true) {
  for (let q = 0; q + 1 < rows.length; q++) { const [y0, A, s0] = rows[q], [y1, B, s1] = rows[q + 1], n = A.length;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; if (i === n - 1 && !front(q)) continue; const f = (p, s) => { const l = Math.hypot(1, s); return [p[2] / l, s / l, p[3] / l]; }; k.quad([A[i][0], y0, A[i][1]], [A[j][0], y0, A[j][1]], [B[j][0], y1, B[j][1]], [B[i][0], y1, B[i][1]], c, [f(A[i], s0), f(A[j], s0), f(B[j], s1), f(B[i], s1)]); } }
}
const lid = (k, y, R, c) => { for (let i = 1; i + 1 < R.length; i++) k.tri([[R[0][0], y, R[0][1]], [R[i][0], y, R[i][1]], [R[i + 1][0], y, R[i + 1][1]]], c); };
const pic = (k, n, w, h, kd = 12) => { const [u, v, U, V] = CELL[n]; k.quad([-w / 2, -h / 2, 0], [w / 2, -h / 2, 0], [w / 2, h / 2, 0], [-w / 2, h / 2, 0], W, null, [[u, v], [u + U, v], [u + U, v + V], [u, v + V]], kd); };
/** 뚜껑 앞의 비스듬한 판: 네 귀 a(왼아래) b(오른아래) c d, 구멍 [가로 자리, 위아래 자리, 반지름] */
function faceplate(k, a, b, c, d, holes, col) {
  const O = new THREE.Vector3(...a).add(new THREE.Vector3(...b)).multiplyScalar(.5), X = new THREE.Vector3(1, 0, 0), T = new THREE.Vector3(...d).add(new THREE.Vector3(...c)).multiplyScalar(.5), L = T.distanceTo(O), Y = T.sub(O).normalize(), Z = X.clone().cross(Y), P = (x, y, z = 0) => O.clone().addScaledVector(X, x).addScaledVector(Y, y).addScaledVector(Z, z).toArray(), nz = Z.toArray();
  const s = new THREE.Shape([[a[0], 0], [b[0], 0], [c[0], L], [d[0], L]].map(p => new THREE.Vector2(...p))), M = 20, C = holes.map(([x, y, r, e = 1]) => Array.from({ length: M }, (_, i) => { const t = i / M * 6.28319; return new THREE.Vector2(x + Math.cos(t) * r * e, y * L + Math.sin(t) * r); })); s.holes = C.map(q => new THREE.Path(q));
  const g = new THREE.ShapeGeometry(s), p = g.attributes.position, ix = g.index.array; for (let i = 0; i < ix.length; i += 3) k.tri([0, 1, 2].map(j => P(p.getX(ix[i + j]), p.getY(ix[i + j]))), col, [nz, nz, nz]);
  holes.forEach(([x, y, r, e = 1]) => { y *= L; const prof = [[r + .013, 0, 1, 0], [r + .010, .008, .7, .7], [r + .003, .008, -.5, .85], [r, .001, -1, .2], [r - .002, -.055, -1, 0]]; // 구멍 테가 도드라지고 안으로 말려 들어간다
    for (let q = 0; q + 1 < prof.length; q++) for (let i = 0; i < M; i++) { const t = i / M * 6.28319, u = (i + 1) / M * 6.28319, V = (w, [R, z]) => P(x + Math.cos(w) * (R + r * (e - 1)), y + Math.sin(w) * R, z), Q = (w, [, , a, b]) => X.clone().multiplyScalar(Math.cos(w) * a).addScaledVector(Y, Math.sin(w) * a).addScaledVector(Z, b).normalize().toArray(); const A = prof[q], B = prof[q + 1]; k.quad(V(t, A), V(u, A), V(u, B), V(t, B), q > 2 ? BLACK : col, [Q(t, A), Q(u, A), Q(u, B), Q(t, B)]); }
    for (let i = 1; i + 1 < M; i++) k.tri([0, i, i + 1].map(j => { const t = j / M * 6.28319; return P(x + Math.cos(t) * r * e, y + Math.sin(t) * r, -.055); }), BLACK); });
  return { P, L, at: (x, y, z, f) => { const m = new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(...P(x, y * L, z)); k.push(m); f(); k.pop(); } };
}
/** 통 하나. o: tone 빛깔, round 둥근 뚜껑에 구멍 하나, ban 노란 스티커, can 뚜껑 위에 둔 빈 캔, seed */
export function vendBin(k, { tone = 'blue', round = false, ban = false, can = false, seed = 1 } = {}) {
  const body = mat(TONE[tone][0], 6), cap = mat(TONE[tone][1], 6), D = .40, R = (a, g, r = .05) => ring(a, g, D - g, r), y1 = .60;
  // 몸통: 굽 → 좁은 아래 → 넓은 위. 허리에 턱 하나
  loft(k, [[0, R(.150, .045), 0], [.022, R(.153, .042), 0], [.026, R(.146, .049), -.05], [.44, R(.170, .025), -.05], [.448, R(.177, .018), -.4], [.470, R(.178, .017), 0], [.478, R(.172, .023), .4], [y1, R(.178, .017), -.05]], body);
  for (const s of [-1, 1]) k.box(s > 0 ? .176 : -.190, s > 0 ? .190 : -.176, .492, .512, .13, .27, body); // 옆 손잡이
  // 봉지: 뚜껑과 통 사이로 삐져나와 구겨진 자락
  { let h = seed * 97 + 13; const rnd = () => (h = (h * 1103515245 + 12345) % 2147483648) / 2147483648, C = ring(.183, .012, D - .012, .055), B = []; C.forEach((p, i) => { const q = C[(i + 1) % C.length], m = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / .03)); for (let s = 0; s < m; s++) { const w = s / m; B.push(p.map((v, e) => v + (q[e] - v) * w)); } });
    const n = B.length, a = B.map(rnd), b = B.map(rnd), row = (y, out, amp, drop) => B.map((p, i) => { const o = out + amp * (1.6 * a[i] - .8 + .5 * Math.sin(i * 1.3 + seed)); return [p[0] + p[2] * o, y - drop * (.55 * b[i] + .45 * (.5 + .5 * Math.sin(i * .55 + seed * 2))), p[1] + p[3] * o]; }), S = [row(.625, .002, .004, 0), row(.592, .010, .012, .008), row(.578, .003, .013, .045)];
    for (let q = 0; q < 2; q++) for (let i = 0; i < n; i++) { const j = (i + 1) % n; k.quad(S[q + 1][i], S[q + 1][j], S[q][j], S[q][i], BAG); } }
  // 뚜껑
  const y0 = .60; let F;
  {
    const z = y => D - .012 - (y - y0 - .06) * .52, r = round ? .075 : .045, q = (y, a, s, fr, g = .010, k = r) => [y, ring(a, g, fr, k), s], yt = y0 + (round ? .185 : .255);
    const rows = [[y0, ring(.196, 0, D + .002, .055), 0], [y0 + .034, ring(.198, -.002, D + .004, .055), 0], [y0 + .040, ring(.188, .008, D - .010, .05), .9], q(y0 + .060, .186, .05, z(y0 + .060)), q(yt, round ? .172 : .178, round ? .35 : .12, z(yt)), ...(round ? [q(yt + .045, .155, .8, z(yt + .045) - .012, .022), q(yt + .080, .118, 1.8, z(yt + .08) - .040, .05, .06), q(yt + .100, .060, 6, z(yt + .1) - .085, .10, .04)] : [q(yt + .014, .170, 1, z(yt + .014) - .006), [yt + .020, ring(.155, .028, z(yt + .02) - .022, .035), 4]])]; // 둥근 것은 위가 부푼다
    loft(k, rows, cap, i => i !== 3); { const e = rows[rows.length - 1]; lid(k, e[0], e[1], cap); } const A = rows[3][1], B = rows[4][1], n = A.length, p = (v, y) => [v[0], y, v[1]];
    F = faceplate(k, p(A[n - 1], rows[3][0]), p(A[0], rows[3][0]), p(B[0], yt), p(B[n - 1], yt), round ? [[0, .50, .054, 1.5]] : [[-.072, .40, .052], [.072, .40, .052]], cap); if (!round) F.at(0, .82, .0015, () => pic(k, 'band', .235, .045));
    for (const s of [-1, 1]) k.box(s > 0 ? .186 : -.204, s > 0 ? .204 : -.186, y0 + .004, y0 + .030, .16, .24, STEEL); // 뚜껑 걸쇠
  }
  // 스티커: 몸통 앞면은 조금 기울어 있다
  const tilt = Math.atan2(.024, .414), zb = y => D - .049 + (y - .026) * .058 + .0016; k.at(0, .245, zb(.245), 0, tilt); pic(k, 'body', .205, .239); k.pop(); k.at(.09, .085, zb(.085) + .0002, 0, tilt); pic(k, 'tag', .07, .041); k.pop();
  if (ban) { k.push(new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(.1625, .30, .20)); k.at(0, 0, 0, 0, -.0 + .058); pic(k, 'ban', .13, .095); k.pop(); k.pop(); }
  if (can) { const y = y0 + .275, x = -.08, z = .13, [u, v, U, V] = CELL.can, n = 14, r = .0265, H = .104; for (let i = 0; i < n; i++) { const a = i / n * 6.28319, b = (i + 1) / n * 6.28319, P = (t, R, h) => [x + Math.cos(t) * R, y + h, z - Math.sin(t) * R], M = t => [Math.cos(t), 0, -Math.sin(t)]; k.quad(P(a, r, .006), P(b, r, .006), P(b, r, H), P(a, r, H), W, [M(a), M(b), M(b), M(a)], [[u + U * i / n, v], [u + U * (i + 1) / n, v], [u + U * (i + 1) / n, v + V], [u + U * i / n, v + V]], 11); } k.rod([x, y, z], [x, y + .006, z], .021, r, n, STEEL, false); k.rod([x, y + H, z], [x, y + H + .008, z], r, .023, n, STEEL, 'b'); k.box(x - .009, x + .009, y + H + .0085, y + H + .010, z + .004, z + .018, BLACK); }
}
/** 섞어 놓을 모양들 */
export const BINS = [{ tone: 'blue', ban: true, seed: 1 }, { tone: 'navy', can: true, seed: 2 }, { tone: 'gray', round: true, seed: 3 }, { tone: 'blue', seed: 4 }, { tone: 'gray', ban: true, seed: 5 }];
export const binGeometry = i => { const k = new Kit(); vendBin(k, BINS[i]); return k.geometry(); };
export async function loadBins(base) { const { m } = kitMaterial(await loadAtlas(new URL('./models/vend/bin.webp', base).href)); return { m, g: BINS.map((_, i) => binGeometry(i)) }; }
