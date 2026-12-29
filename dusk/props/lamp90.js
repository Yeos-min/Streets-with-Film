// lab/lamps90/lamp.js를 옮긴 것(2026-12-23). 새 도시에서만 쓴다
// 가로등·방범등 90~2000년대(2026-12-23, claude.ai의 Claude). 근거: 조사/2026-12-23_가로등_90-00년대.md. dusk/는 고치지 않았다.
// 단위 m, +x가 길 쪽. 모양 모으기는 roadsigns/kit.js의 Kit. aK 7 = 켜지는 유리(꼭짓점 색이 빛깔).
import THREE from '../../src/three.js';
import { Kit, mat, kitMaterial } from './kit90.js';
import { CELL } from './pole90.js'; // 그림은 전봇대와 같은 한 장(poles90/atlas.webp)
const lin = c => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; };
const C = { w: [1, 1, 1], gray: mat('#6a7072', 3), zinc: mat('#aeb4b3', 2), zincDk: mat('#868d8d', 2), head: mat('#c6cac6', 3), beige: mat('#cdbd97', 3), brown: mat('#4a3a30', 3), black: mat('#1b1d1f', 5), base: mat('#8f9593', 2), white: mat('#dcded9', 3) };
/** 빛깔: 수은등(푸른기 도는 흰빛), 고압 나트륨등(주황), 형광등(주광색) */
export const GLOW = { mercury: lin('#cdeedd'), sodium: lin('#ff9a35'), fluor: lin('#e2f5ea') };
// 도로등 윤곽: 받은 사진(밑·옆)에서 잰 값(px). 0.727mm = 1px, 길이 0.75m
const HW = {"hwW": 1037, "hwH": 495, "hsW": 1041, "hsH": 384, "x": [150, 183, 254, 325, 395, 466, 537, 608, 679, 750, 821, 892, 945, 990, 1015], "hw": [84.7057, 93.18, 125.411, 152.9729, 176.2538, 198.8343, 220.9286, 237.0998, 244.7021, 243.154, 232.7451, 212.1695, 174.6622, 124.8867, 81.4067], "top": [81.3333, 74.0, 57.0, 45.0, 34.0, 18.0, 13.0, 4.0, 0.0, 4.0, 14.0, 33.0, 55.0, 104.8857, 134.4722], "rim": 172, "cz": 243}, A = .727e-3;
/** 도로용 등기: 갓은 옆 사진, 밑판과 유리는 밑 사진을 그대로 입힌다 */
export function highwayHead(k, glow, col = C.head) {
  const lo = k.lod | 0, ix = [HW.x.map((_, i) => i), [0, 2, 4, 6, 8, 10, 12, 13, 14], [0, 3, 8, 12, 14]][lo], X = ix.map(i => HW.x[i]), hw = ix.map(i => HW.hw[i]), tp = ix.map(i => HW.top[i]), Z = X.length - 1, bu = (x, z) => Kit.at(CELL.hw_b, x / HW.hwW, (HW.cz + z) / HW.hwH), su = (x, y) => Kit.at(CELL.hw_s, x / HW.hsW, y / HW.hsH), P = (x, y, z) => [x * A, (HW.rim - y) * A, z * A], N = [12, 6, 4][lo];
  const ring = i => Array.from({ length: N + 1 }, (_, q) => { const t = q / N * Math.PI, c = Math.cos(t), s = Math.sin(t), h = HW.rim - tp[i]; return { p: [X[i], HW.rim - h * s ** .75, -hw[i] * Math.sign(c) * Math.abs(c) ** .8], n: [0, s / Math.max(20, h), -c / hw[i]] }; }), nn = (r, i) => { const v = new THREE.Vector3((i = ix[i]) > 9 ? .004 * (i - 9) / 5 : i < 3 ? -.002 : 0, r.n[1], r.n[2]).normalize(); return v.toArray(); };
  for (let i = 0; i + 1 < X.length; i++) { const a = ring(i), b = ring(i + 1); for (let q = 0; q < N; q++) { const v = [a[q], a[q + 1], b[q + 1], b[q]]; k.quad(...v.map(e => P(...e.p)), C.w, [nn(a[q], i), nn(a[q + 1], i), nn(b[q + 1], i + 1), nn(b[q], i + 1)], v.map(e => su(e.p[0], e.p[1])), 11); }
    const y = HW.rim + 6, w = hw; k.quad(P(X[i], y, -w[i]), P(X[i + 1], y, -w[i + 1]), P(X[i + 1], y, w[i + 1]), P(X[i], y, w[i]), C.w, null, [bu(X[i], -w[i]), bu(X[i + 1], -w[i + 1]), bu(X[i + 1], w[i + 1]), bu(X[i], w[i])], 11);
    for (const s of lo === 2 ? [] : [-1, 1]) { const v = [P(X[i], y, s * w[i]), P(X[i + 1], y, s * w[i + 1]), P(X[i + 1], HW.rim, s * w[i + 1]), P(X[i], HW.rim, s * w[i])], u = [su(X[i], y), su(X[i + 1], y), su(X[i + 1], HW.rim - 6), su(X[i], HW.rim - 6)]; s > 0 ? k.quad(...v, C.w, null, u, 11) : k.quad(...v.reverse(), C.w, null, u.reverse(), 11); } }
  { const e = ring(0), l = ring(Z); for (let q = 0; q < N; q++) { k.tri([P(X[0], HW.rim, 0), P(...e[q + 1].p), P(...e[q].p)], col); k.tri([P(X[Z], HW.rim, 0), P(...l[q].p), P(...l[q + 1].p)], col); } }
  // 유리: 볼록한 타원 그릇
  const cx = 707, ra = 283, rb = 208, dp = 200, M = [26, 14, 8][lo], R = [6, 3, 2][lo], G = (j, q) => { const f = j / R * Math.PI / 2, t = q / M * 6.2832, c = Math.cos(f) ** .8, x = cx + Math.cos(t) * ra * c, z = Math.sin(t) * rb * c, y = HW.rim + 6 + Math.sin(f) * dp; return { p: P(x, y, z), n: new THREE.Vector3(Math.cos(t) * Math.cos(f) / ra, -Math.sin(f) / dp, Math.sin(t) * Math.cos(f) / rb).normalize().toArray(), u: bu(x, z) }; };
  for (let j = 0; j < R; j++) for (let q = 0; q < M; q++) { const v = [G(j, q), G(j + 1, q), G(j + 1, q + 1), G(j, q + 1)].reverse(); k.quad(...v.map(e => e.p), glow, v.map(e => e.n), v.map(e => e.u), 7); }
  // 걸쇠와 경첩(사진 자리), 목
  for (const [x, s] of [[508, -1], [508, 1], [853, -1], [853, 1]]) { const w = (x < 600 ? 214 : 232) * s; k.box((x - 22) * A, (x + 22) * A, -.026, .016, Math.min(w, w + s * 14) * A, Math.max(w, w + s * 14) * A, C.zincDk); k.rod([x * A, .012, w * A], [x * A, .012, (w + s * 22) * A], .006, .005, 6, C.zinc); }
  k.box(1012 * A, 1036 * A, -.02, .014, -.018, .018, C.zincDk); k.rod([.0, .012, 0], [152 * A, .012, 0], .043, .045, 16, C.zinc); for (const x of [.03, .075]) { k.rod([x, -.034, 0], [x, -.058, 0], .009, .009, 6, C.zincDk); k.rod([x, -.058, 0], [x, -.064, 0], .013, .013, 6, C.zincDk); }
}
/** 형광등 방범등(20W 한 개): 위 갓은 옆 사진, 밑판과 유리는 밑 사진. 길이 0.66m */
export function fluorHead(k, glow = GLOW.fluor) {
  const ax = .72e-3, ay = .50e-3, az = .52e-3, x0 = 124, x1 = 1030, W = 138, rim = 128, bu = (x, z) => Kit.at(CELL.fl_b, x / 1035, (147 + z) / 293), su = (x, y) => Kit.at(CELL.fl_s, x / 1039, y / 235), P = (x, y, z) => [(x - x0) * ax, (rim - y) * ay, z * az];
  const lo = k.lod | 0, sg = [4, 2, 0][lo], loop = (a, b, w, r) => { if (!sg) return [[b, w], [a, w], [a, -w], [b, -w]]; const o = []; for (const [cx, cz, t0] of [[b - r, w - r, 0], [a + r, w - r, 1], [a + r, -w + r, 2], [b - r, -w + r, 3]]) for (let q = 0; q <= sg; q++) { const t = (t0 + q / sg) * Math.PI / 2; o.push([cx + Math.cos(t) * r, cz + Math.sin(t) * r]); } return o; };
  const wall = (A, ya, B, yb, kd, col, bot) => { for (let i = 0; i < A.length; i++) { const j = (i + 1) % A.length, a = P(A[i][0], ya, A[i][1]), b = P(A[j][0], ya, A[j][1]), c = P(B[j][0], yb, B[j][1]), d = P(B[i][0], yb, B[i][1]), side = Math.abs(A[j][0] - A[i][0]) > Math.abs(A[j][1] - A[i][1]), U = (p, y) => bot && !side ? bu(p[0], p[1]) : su(p[0], y); const v = [a, b, c, d], u = [U(A[i], ya), U(A[j], ya), U(B[j], yb), U(B[i], yb)]; yb < ya ? k.quad(...v.reverse(), col, null, u.reverse(), kd) : k.quad(...v, col, null, u, kd); } };
  const face = (A, y, kd, col, up) => { const c = [(x0 + x1) / 2, 0]; for (let i = 0; i < A.length; i++) { const j = (i + 1) % A.length, v = [c, A[i], A[j]]; if (up) v.reverse(); k.tri(v.map(p => P(p[0], y, p[1])), col, null, kd ? v.map(p => bu(p[0], p[1])) : null, kd); } };
  const r0 = loop(x0, x1, W, 44), r1 = loop(x0 + 22, x1 - 22, W * .84, 40), r2 = loop(x0 + 40, x1 - 38, W * .72, 36);
  if (lo) wall(r0, rim + 8, r2, 24, 11, C.w); else { wall(r0, rim + 8, r0, rim - 10, 11, C.w); wall(r0, rim - 10, r1, 52, 11, C.w); wall(r1, 52, r2, 24, 11, C.w); } face(r2, 24, 0, C.white, true); face(r0, rim + 8, 11, C.w, false);
  const g0 = loop(212, 1008, 118, 40), g1 = loop(226, 996, 106, 40), g2 = loop(250, 974, 86, 34); if (lo) wall(g0, rim + 8, g2, 233, 7, glow, true); else { wall(g0, rim + 8, g1, 205, 7, glow, true); wall(g1, 205, g2, 233, 7, glow, true); } { const c = [(250 + 974) / 2, 0]; for (let i = 0; i < g2.length; i++) { const j = (i + 1) % g2.length, v = [c, g2[i], g2[j]]; k.tri(v.map(p => P(p[0], 233, p[1])), glow, null, v.map(p => bu(p[0], p[1])), 7); } }
  for (const x of [330, 832]) for (const s of [-1, 1]) { const w = W * s * az; k.box((x - x0 - 16) * ax, (x - x0 + 16) * ax, -.018, .012, Math.min(w, w + s * .007), Math.max(w, w + s * .007), C.zincDk); k.rod([(x - x0) * ax, .008, w], [(x - x0) * ax, .008, w + s * .012], .004, .004, 6, C.zinc); }
  k.rod([-.05, -.004, 0], [.01, -.004, 0], .02, .02, 10, C.zinc); k.rod([.11, .052, 0], [.11, .088, 0], .021, .021, 10, C.white); k.rod([.11, .088, 0], [.11, .1, 0], .021, .012, 10, C.white);
}
/** 굽은 기둥 가로등: h 등 높이, reach 내민 길이. 기둥 지름 165→85mm */
export function curvedLamp(k, { h = 8, reach = 2.1, glow = GLOW.sodium, col = C.zinc, head = C.head } = {}) {
  const R0 = Math.min(reach * .85, 1.9), y0 = h - R0 * .92, P = [[0, 0], [0, y0]]; const nb = [9, 7, 4][k.lod | 0]; for (let i = 1; i <= nb; i++) { const a = i / nb * 1.5; P.push([R0 * (1 - Math.cos(a)), y0 + R0 * .92 * Math.sin(a)]); } P.push([reach, P[nb + 1][1] + (reach - P[nb + 1][0]) * .08]);
  let L = 0; const D = P.map((p, i) => i ? (L += Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1])) : 0), r = d => .0825 - .045 * d / L;
  k.tube(P.map(p => [...p, 0]), D.map(r), 12, col, false);
  k.box(-.14, .14, 0, .025, -.14, .14, C.base); for (const s of [-1, 1]) for (const q of [-1, 1]) k.rod([s * .1, .02, q * .1], [s * .1, .06, q * .1], .014, .014, 6, C.zincDk); k.box(-.045, .045, .55, .95, .068, .088, C.zincDk); // 안정기 뚜껑
  const e = P[P.length - 1]; k.push(new THREE.Matrix4().makeRotationZ(.08).setPosition(e[0] - .04, e[1], 0)); highwayHead(k, glow, head); k.pop(); return [e[0] + .4, e[1] - .06];
}
/** 전봇대에 다는 도로용 등기: 안정기 통과 짧은 팔(2008 사이타마 사진). rp 기둥 반지름 */
export function poleHighway(k, { y = 5.2, rp = .14, glow = GLOW.mercury } = {}) {
  const x = rp + .1; k.rod([x, y - .2, 0], [x, y + .2, 0], .065, .065, 12, C.zinc); for (const q of [-.13, .13]) { k.box(rp - .02, x, y + q - .025, y + q + .025, -.03, .03, C.zinc); k.rod([0, y + q - .025, 0], [0, y + q + .025, 0], rp + .006, rp + .006, 12, C.zincDk, false); }
  k.rod([x, y, 0], [x + .2, y + .02, 0], .028, .028, 8, C.zinc); k.push(new THREE.Matrix4().makeRotationZ(.1).setPosition(x + .16, y + .02, 0)); highwayHead(k, glow, C.beige); k.pop(); return [x + .55, y];
}
/** 전봇대에 다는 형광등 방범등: 짧은 굽은 팔 끝에서 비스듬히 위로 */
export function poleFluor(k, { y = 4.8, rp = .145 } = {}) {
  k.box(rp - .02, rp + .03, y - .16, y + .02, -.035, .035, C.zincDk); for (const q of [-.13, -.01]) k.rod([0, y + q - .012, 0], [0, y + q + .012, 0], rp + .005, rp + .005, 12, C.zinc, false);
  const P = [[rp + .02, y - .08], [rp + .07, y - .06], [rp + .11, y], [rp + .17, y + .05]]; if (k.lod === 2) k.box(rp, rp + .17, y - .03, y + .01, -.02, .02, C.zinc); else k.tube(Kit.bend(P.map(p => [...p, 0]), 3), .014, 7, C.zinc, false);
  k.push(new THREE.Matrix4().makeRotationZ(.42).setPosition(rp + .16, y + .05, 0)); fluorHead(k); k.pop(); { const q = [[rp + .10, y + .0, .012], [rp + .09, y - .13, .03], [rp + .045, y - .25, .05], [rp - .005, y - .27, .07], [rp - .04, y - .16, .105], [rp - .045, y + .3, .108], [rp - .047, y + 1.55, .106]]; if (k.lod) { if (k.lod === 1) { k.wc = C.black; k.wire(q[0], q[2], .007); k.wire(q[5], q[6], .007); } } else k.tube([...Kit.bend(q.slice(0, 6), 2), q[6]], .0055, 4, C.black, false); for (const h of [.1, .7, 1.3]) k.box(rp - .062, rp - .03, y + h, y + h + .012, .09, .122, C.zincDk); } k.box(rp - .01, rp + .045, y - .13, y - .07, .036, .05, C.zinc); return [rp + .5, y + .15];
}
/** 전용 기둥 방범등(전봇대가 없는 뒷골목): 가는 강관 */
export function fluorPole(k, { y = 4.6 } = {}) { k.rod([0, 0, 0], [0, y + .25, 0], .038, .038, 10, C.white, false); k.rod([0, y + .25, 0], [0, y + .28, 0], .042, .02, 10, C.zincDk); return poleFluor(k, { y, rp: .038 }); }
/** 상점가 두 갈래 등: 짙은 갈색 기둥, 위로 벌어진 젖빛 등 둘(1999 니혼바시 사진) */
export function twinLamp(k, { h = 4.6, glow = GLOW.mercury } = {}) {
  k.rod([0, 0, 0], [0, .5, 0], .1, .09, 12, C.brown); k.rod([0, .5, 0], [0, .56, 0], .11, .07, 12, C.brown); k.rod([0, .56, 0], [0, h + .25, 0], .058, .045, 12, C.brown); k.rod([0, h + .25, 0], [0, h + .4, 0], .05, .01, 10, C.brown); k.rod([0, h - .22, 0], [0, h - .16, 0], .075, .075, 12, C.brown);
  for (const s of [-1, 1]) { const P = [[0, h - .19], [.24, h - .28], [.42, h - .24], [.46, h - .1]]; if (k.lod === 2) { k.wc = C.brown; k.wire([0, h - .19, 0], [s * .42, h - .26, 0], .025); k.wire([s * .42, h - .26, 0], [s * .46, h - .06, 0], .03); } else k.tube(Kit.bend(P.map(p => [s * p[0], p[1], 0]), 3), .022, 7, C.brown, false);
    const X = s * .46; k.rod([X, h - .12, 0], [X, h - .06, 0], .09, .1, 12, C.brown); const n = [14, 8, 5][k.lod | 0]; for (let i = 0; i < n; i++) { const a = i / n * 6.2832, b = (i + 1) / n * 6.2832, p = (t, r, y) => [X + Math.cos(t) * r, y, Math.sin(t) * r], q = t => [Math.cos(t), 0, Math.sin(t)]; k.quad(p(b, .09, h - .06), p(a, .09, h - .06), p(a, .17, h + .28), p(b, .17, h + .28), glow, [q(b), q(a), q(a), q(b)], [[0, 0], [0, 0], [0, 1], [0, 1]], 9); } for (let i = 0; i < 4; i++) { const a = i / 4 * 6.2832 + .78, c = Math.cos(a), z = Math.sin(a); k.rod([X + c * .093, h - .06, z * .093], [X + c * .173, h + .28, z * .173], .007, .007, 5, C.brown, false); } k.rod([X, h + .28, 0], [X, h + .31, 0], .185, .185, 14, C.brown); k.rod([X, h + .31, 0], [X, h + .4, 0], .17, .03, 14, C.brown); }
  return [0, h];
}
/** 전봇대와 같은 재질·그림. uL 켜짐 0~1 */
export function lampMaterial(atlas) { const { m, U } = kitMaterial(atlas); return { m, uL: U.uL }; }
