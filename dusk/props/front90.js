// 집·아파트·가게 앞에 내놓은 것(2026-12-24, claude.ai의 Claude. 예오스: 자전거는 그림 말고 로우폴리 모델, 화분은 통만 모델이고 식물은 그림). 근거: 조사/2026-12-24_집앞_자전거화분.md
// 모양은 3D assets/가게의 자전거 세 대·화분 사진(예오스가 제미나이로 뽑음)의 비율을 재서 만들었다. 단위 m, 위는 +y.
// 색: 재질 번호에 .25가 붙은 자리만 인스턴스 색으로 칠한다(kit90.js kitMaterial tint). 그래서 색이 늘어도 모양과 그리기 호출은 그대로다.
// 식물은 인스턴스 색의 r·g가 그림 칸의 자리(0~1)다.
import { Kit, mat } from './kit90.js';
const T = m => mat([1, 1, 1], m + .25), PAINT = T(3), RUBBER = mat('#1c1c1d', 5), CHROME = mat('#868b8e', 2), RIM = mat('#7d8184', 2), DARK = mat('#26272a', 3), GRIP = mat('#17181a', 5), SEAT = mat('#1d1d1f', 5), LENS = mat('#d9dbd2', 4), RED = mat('#8d1712', 4), SOIL = mat('#3a2c21', 6), W = [1, 1, 1];
const PI = Math.PI, cs = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
/** z축 둘레를 도는 고리. prof: [[반지름, z, 이 토막의 색]…] 닫힌 단면을 차례로 */
function hoop(k, cx, cy, prof, n, sm = true) {
  const m = prof.length, nr = prof.map((p, i) => { const a = prof[(i + m - 1) % m], b = prof[(i + 1) % m], x = b[0] - a[0], z = b[1] - a[1], l = Math.hypot(x, z) || 1; return [-z / l, x / l]; });
  for (let i = 0; i < n; i++) { const a = i / n * 2 * PI, b = (i + 1) / n * 2 * PI; for (let j = 0; j < m; j++) { const h = (j + 1) % m, P = (t, q) => { const [x, y] = cs(t, q[0]); return [cx + x, cy + y, q[1]]; }, N = (t, q) => [Math.cos(t) * q[0], Math.sin(t) * q[0], q[1]], e = [prof[h][0] - prof[j][0], prof[h][1] - prof[j][1]], l = Math.hypot(...e), f = [-e[1] / l, e[0] / l], u = sm ? nr[j] : f, v = sm ? nr[h] : f; k.quad(P(b, prof[j]), P(a, prof[j]), P(a, prof[h]), P(b, prof[h]), prof[j][2], [N(b, u), N(a, u), N(a, v), N(b, v)]); } }
}
/** 흙받기: 바퀴를 따라 휜 얇은 판. 겉은 가운데가 솟고 속은 한 겹 */
function fender(k, cx, cy, r, a0, a1, w, n, c) {
  const P = (t, q, z) => { const [x, y] = cs(t, q); return [cx + x, cy + y, z]; }, N = (t, z) => [Math.cos(t) * .85, Math.sin(t) * .85, z];
  for (let i = 0; i < n; i++) { const a = a0 + (a1 - a0) * i / n, b = a0 + (a1 - a0) * (i + 1) / n; k.quad(P(a, r - .008, w), P(a, r + .004, 0), P(b, r + .004, 0), P(b, r - .008, w), c, [N(a, .5), N(a, 0), N(b, 0), N(b, .5)]); k.quad(P(a, r + .004, 0), P(a, r - .008, -w), P(b, r - .008, -w), P(b, r + .004, 0), c, [N(a, 0), N(a, -.5), N(b, -.5), N(b, 0)]); if (!k.lod) k.quad(P(a, r - .009, -w), P(a, r - .009, w), P(b, r - .009, w), P(b, r - .009, -w), c); }
}
/** 앞뒤가 있는 납작한 판(z0~z1). 볼록한 윤곽을 반시계로 */
function slab(k, L, z0, z1, c) { for (let i = 1; i + 1 < L.length; i++) { k.tri([[...L[0], z1], [...L[i], z1], [...L[i + 1], z1]], c); k.tri([[...L[0], z0], [...L[i + 1], z0], [...L[i], z0]], c); } for (let i = 0; i < L.length; i++) { const a = L[i], b = L[(i + 1) % L.length]; k.quad([...a, z0], [...b, z0], [...b, z1], [...a, z1], c); } }
/** 앞바구니: 위가 넓은 철망. 색은 인스턴스가 정한다(검정·은색). dx·dy: 머리관 자리 차이, hub: 받침살이 닿는 앞바퀴 축 */
function basket(k, dx = 0, dy = 0, hub = [.535, .335], w = .185) {
  const x0 = .355 + dx, x1 = .625 + dx, z = w, y0 = .745 + dy, yT = .985 + dy, X = (x, t) => x0 + .05 + (x1 - x0 - .085) * x + (x < .5 ? -.05 : .035) * t, Zz = (s, t) => s * (z - .045 * (1 - t)), Y = t => y0 + (yT - y0) * t, c = T(3), r = k.lod ? .0042 : .0022;
  const loop = (t, q) => { const P = [[0, -1], [1, -1], [1, 1], [0, 1]].map(([x, s]) => [X(x, t), Y(t), Zz(s, t)]); for (let i = 0; i < 4; i++) k.rod(P[i], P[(i + 1) % 4], q, q, 3, c, false); };
  if (k.lod === 2) { const A = [[0, -1], [0, 1], [1, 1], [1, -1]]; for (let i = 0; i < 4; i++) { const [a, b] = [A[i], A[(i + 1) % 4]], p = (q, t) => [X(q[0], t), Y(t), Zz(q[1], t)]; k.quad(p(a, 0), p(b, 0), p(b, 1), p(a, 1), c); } return; }
  loop(1, .0042); loop(0, r); for (const t of k.lod ? [.5] : [.2, .4, .6, .8]) loop(t, r);
  const nz = k.lod ? 3 : 8, nx = k.lod ? 2 : 6; // 살: 앞뒤로 도는 것과 옆으로 도는 것
  for (let i = 0; i < nz; i++) { const s = -1 + 2 * (i + .5) / nz, p = [[X(1, 1), Y(1), Zz(s, 1)], [X(1, 0), Y(0), Zz(s, 0)], [X(0, 0), Y(0), Zz(s, 0)], [X(0, 1), Y(1), Zz(s, 1)]]; for (let j = 0; j < 3; j++) k.rod(p[j], p[j + 1], r, r, 3, c, false); }
  for (let i = 0; i < nx; i++) { const u = (i + .5) / nx, q = t => X(0, t) + (X(1, t) - X(0, t)) * u; for (const s of [-1, 1]) k.rod([q(1), Y(1), Zz(s, 1)], [q(0), Y(0), Zz(s, 0)], r, r, 3, c, false); }
  for (const s of [-1, 1]) k.rod([.49 + dx, y0 + .002, .06 * s], [hub[0], hub[1], .062 * s], .0045, .0045, 3, DARK, false); k.rod([.305 + dx, y0 + .075, 0], [.392 + dx, y0 + .075, 0], .009, .009, 4, DARK, false); // 받침살은 앞바퀴 축까지, 뒤는 머리관에 물린다
}
function saddle(k, cx = -.285, y = .845, wd = 1) { // 앞이 뾰족한 안장: 윤곽 고리 셋(밑, 옆, 위). 허리가 잘록해서 좌우 짝끼리 잇는다
  const O = [[.135, 0], [.10, .024], [.02, .036], [-.05, .075], [-.10, .09], [-.135, .055]].map(([x, z]) => [x, z * wd]), M = ([x, z]) => [x, -z], L = [...O, ...O.slice(1).reverse().map(M)], R = [[.9, -.045], [1, -.012], [.86, .012]], P = (p, [s, h]) => [cx + p[0] * s, y + h + (p[0] < -.08 ? .008 : 0), p[1] * s], n = L.length;
  const N = (p, u) => [p[0] * 4, u, p[1] * 9], up = [-.1, .45, 1.4], U = [[0, 1, 0], [0, 1, 0], [0, 1, 0]], top = q => k.tri(q.map(p => P(p, R[2])), SEAT, U);
  for (let j = 0; j < 2; j++) for (let i = 0; i < n; i++) { const a = L[(i + 1) % n], b = L[i]; k.quad(P(a, R[j]), P(b, R[j]), P(b, R[j + 1]), P(a, R[j + 1]), SEAT, [N(a, up[j]), N(b, up[j]), N(b, up[j + 1]), N(a, up[j + 1])]); }
  top([O[0], M(O[1]), O[1]]); for (let i = 1; i + 1 < O.length; i++) { top([O[i], M(O[i]), M(O[i + 1])]); top([O[i], M(O[i + 1]), O[i + 1]]); }
  k.quad(P(O[1], R[0]), P(M(O[1]), R[0]), P(M(O[4]), R[0]), P(O[4], R[0]), SEAT);
}
/** 핸들 한 벌. C: 오른쪽 반의 길(가운데부터 손잡이 앞까지), G: 손잡이 끝. 관은 손잡이 속에서 손잡이와 같은 축으로 곧게 들어간다(굽은 채 들어가면 고무를 뚫고 나온다) */
function bars(k, C, G, crown, bell = true) {
  const L = k.lod | 0, A = C[C.length - 1], m = p => [p[0], p[1], -p[2]], d = G.map((v, i) => v - A[i]), l = Math.hypot(...d), u = d.map(v => v / l), at = (s, o = [0, 0]) => [A[0] + u[0] * s + o[0], A[1] + u[1] * s + o[1], A[2] + u[2] * s];
  const curve = Kit.bend([...C.slice(1).reverse().map(m), ...C], L ? 1 : 2); k.tube([m(at(.02)), ...curve, at(.02)], .0105, L ? 4 : 6, CHROME, false);
  k.rod([C[0][0], C[0][1], -.024], [C[0][0], C[0][1], .024], .0165, .0165, L ? 5 : 8, CHROME); // 줄기와 핸들을 무는 조임쇠
  for (const f of [p => p, m]) { k.rod(f(at(0)), f(at(l)), .0165, .0155, L ? 4 : 7, GRIP); if (!L) k.tube([f(at(-.035)), f(at(.005, [.014, -.026])), f(at(.085, [.012, -.03]))], .0042, 3, CHROME, false); }
  if (L) return; if (bell) { const h = curve.length >> 1, p = curve[h - 1]; k.rod([p[0], p[1] + .004, p[2]], [p[0], p[1] + .036, p[2]], .021, .014, 8, CHROME, 'b'); }
  const q = at(-.035); k.tube(Kit.bend([q, [q[0] + .1, q[1] - .05, q[2] * .55], [crown[0] + .03, crown[1] + .13, .03], [crown[0], crown[1], .018]], 2), .003, 3, GRIP, false); // 앞 브레이크 줄
}
/**
 * 자전거의 치수. 앞바퀴가 +x, 가운데가 두 축의 가운데. 통계와 사진에서 본 다섯 갈래(조사/2026-12-24_집앞_자전거화분.md)
 * L 곡선 프레임(부인용) · S 사다리꼴 프레임(가장 흔한 시티사이클) · R 통학용(다이아몬드 프레임, 앞으로 솟았다 돌아오는 핸들) · M 산악자전거 꼴 · N 미니사이클(20인치)
 */
const BK = {
  L: { r: .335, tw: .019, RH: [-.535, .335], FH: [.535, .335], BB: [-.105, .3], HT: [.302, .83], HB: [.345, .695], ST: [-.243, .745], sad: [-.285, .845], stem: [[.285, .885], [.27, .965], [.275, 1.0]], C: [[.275, 1.0, 0], [.262, 1.045, .17], [.155, 1.064, .266]], G: [.045, 1.045, .3], fender: 'paint', rack: .75, cover: 'full', stand: 2, frame: [[[.312, .8], [.17, .625], [.02, .5], [-.148, .432]], [[.34, .715], [.2, .52], [.05, .385], [-.105, .3]]] },
  S: { r: .335, tw: .019, RH: [-.535, .335], FH: [.535, .335], BB: [-.105, .3], HT: [.302, .83], HB: [.345, .695], ST: [-.243, .745], sad: [-.285, .845], stem: [[.285, .885], [.27, .965], [.275, 1.0]], C: [[.275, 1.0, 0], [.262, 1.045, .17], [.155, 1.064, .266]], G: [.045, 1.045, .3], fender: 'chrome', rack: .75, cover: 'dark', stand: 2, frame: [[[.313, .795], [-.175, .54]], [[.34, .715], [-.105, .3]]] },
  R: { r: .345, tw: .016, RH: [-.525, .345], FH: [.53, .345], BB: [-.1, .295], HT: [.295, .85], HB: [.335, .72], ST: [-.255, .79], sad: [-.3, .905], stem: [[.283, .9], [.275, .94]], C: [[.275, .94, 0], [.325, .985, .1], [.29, 1.005, .215], [.21, .995, .255]], G: [.095, .965, .272], fender: 'chrome', rack: .765, cover: 'half', stand: 2, frame: [[[.303, .82], [-.245, .765]], [[.33, .735], [-.1, .295]]] },
  M: { r: .335, tw: .026, RH: [-.525, .335], FH: [.545, .335], BB: [-.1, .3], HT: [.285, .82], HB: [.32, .71], ST: [-.215, .66], sad: [-.27, .875], stem: [[.28, .85], [.335, .885]], C: [[.335, .885, 0], [.33, .892, .13], [.318, .9, .19]], G: [.305, .902, .305], fender: null, rack: 0, cover: null, stand: 1, sus: true, frame: [[[.29, .79], [-.205, .64]], [[.312, .735], [-.1, .3]]], fat: 1.45 },
  N: { r: .255, tw: .021, RH: [-.41, .255], FH: [.455, .255], BB: [-.07, .275], HT: [.3, .71], HB: [.335, .56], ST: [-.165, .575], sad: [-.24, .845], stem: [[.283, .8], [.268, .92], [.27, .965]], C: [[.27, .965, 0], [.262, 1.005, .16], [.165, 1.02, .25]], G: [.06, 1.0, .282], fender: 'chrome', rack: .555, cover: 'dark', stand: 2, frame: [[[.327, .595], [.17, .385], [.05, .31], [-.07, .275]]], fat: 1.55 },
};
export function bike(k, type) {
  const o = BK[type], { r: R, RH, FH, BB, HT, HB, ST } = o, L = k.lod | 0, F = PAINT, tr = (p, z = 0) => [p[0], p[1], z], tw = o.tw, side = o.sus ? .034 : .022, rim = R - side - .015, sp = [o.sad[0] + .017, o.sad[1] - .035], fat = o.fat || 1;
  if (L === 2) { // 멀리: 바퀴 고리 둘, 굵은 관 몇 개, 안장
    for (const c of [RH, FH]) hoop(k, c[0], c[1], [[R, 0, RUBBER], [rim, -tw * .75, RIM], [rim, tw * .75, RUBBER]], 10, false);
    k.wc = F; for (const f of o.frame) k.wire(tr(f[0]), tr(f[f.length - 1]), .017 * fat); k.wire(tr(BB), tr(ST), .015); k.wire(tr(HB), tr(FH), .016); k.wire(tr(BB), tr(RH), .013); k.wire(tr(ST), tr(RH), .011);
    k.wc = CHROME; k.wire(tr(HT), tr(o.C[0]), .013); k.wire(tr(ST), tr(sp), .012); const a = o.C[o.C.length - 1]; k.wc = DARK; k.wire([a[0], a[1], -a[2]], a, .013); if (o.rack) k.wire([RH[0] - .2, o.rack, 0], [RH[0] + .15, o.rack, 0], .02);
    const [x, y] = o.sad; slab(k, [[x - .13, y - .035], [x + .13, y - .025], [x + .13, y], [x - .13, y + .015]], -.06, .06, SEAT); return; }
  for (const c of [RH, FH]) {
    hoop(k, c[0], c[1], [[R - side, tw, RUBBER], [R, tw * (o.sus ? .5 : .02), RUBBER], ...(o.sus ? [[R, -tw * .5, RUBBER]] : []), [R - side, -tw, RIM], [rim, -.012, RIM], [rim, .012, RIM]], L ? 14 : 24);
    k.rod(tr(c, -.055), tr(c, .055), .02, .02, L ? 4 : 7, CHROME);
    if (!L) for (let i = 0; i < 18; i++) { const a = i / 18 * 2 * PI, s = i % 2 ? .028 : -.028, [x, y] = cs(a, rim + .002), [u, v] = cs(a + (i % 4 < 2 ? 1.1 : -1.1), .02); k.rod([c[0] + u, c[1] + v, s], [c[0] + x, c[1] + y, 0], .0014, .0011, 3, RIM, false); }
  }
  // 뼈대
  const n = L ? 5 : 7, tb = (P, r, c = F, m = n) => k.tube(P.map(p => p.length > 2 ? p : tr(p)), r, m, c, false);
  k.rod(tr(HB), tr(HT), .021, .021, n, F); tb([BB, ST], .0155); o.frame.forEach((f, i) => tb(f.length > 2 ? Kit.bend(f, L ? 1 : 3) : f, (i || o.frame.length < 2 ? .0165 : .014) * fat));
  const mx = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], up = mx(BB, ST, type === 'N' ? .85 : .81);
  for (const s of [-1, 1]) { const z = q => [...q, 0]; const j = mx(BB, RH, .45), g = mx(up, RH, .27); tb([[BB[0], BB[1], .025 * s], [j[0], j[1], .045 * s], [RH[0], RH[1], .058 * s]], .009); tb([[up[0], up[1], .014 * s], [g[0], g[1], .045 * s], [RH[0], RH[1], .058 * s]], .0075);
    const cr = [HB[0] + .005, HB[1] - .015]; if (o.sus) { const h = mx(cr, FH, .5); k.rod([cr[0], cr[1], .05 * s], [h[0], h[1], .05 * s], .012, .012, n, CHROME, false); k.rod([h[0], h[1], .05 * s], [FH[0], FH[1], .05 * s], .0185, .016, n, DARK); } else { const c1 = mx(cr, FH, .42), c2 = mx(cr, FH, .76); tb(Kit.bend([[cr[0], cr[1], .028 * s], [c1[0] - .02, c1[1], .042 * s], [c2[0] - .025, c2[1], .048 * s], [FH[0], FH[1], .052 * s]], L ? 1 : 2), L ? .011 : [.0135, .0135, .012, .011, .0105, .0095, .009]); } }
  if (o.sus) k.box(HB[0] - .018, HB[0] + .028, HB[1] - .035, HB[1] - .003, -.064, .064, DARK); // 서스펜션 머리
  k.rod(tr(BB, -.045), tr(BB, .045), .024, .024, n, F);
  tb([HT, ...o.stem], .0125, CHROME); bars(k, o.C, o.G, [HB[0] + .02, HB[1] - .02], type !== 'M');
  k.rod(tr(ST), tr(sp), .0115, .0115, n, CHROME, false); saddle(k, ...o.sad, type === 'M' || type === 'R' ? .78 : 1);
  // 흙받기, 짐받이, 뒷등
  if (o.fender) { const FC = o.fender === 'paint' ? F : CHROME, q = R + .017; fender(k, ...FH, q, 1.25, 3.55, .024, L ? 5 : 11, FC); fender(k, ...RH, q, .35, 3.0, .024, L ? 5 : 12, FC); if (!L) for (const s of [-1, 1]) { const [x, y] = cs(3.35, q - .003); k.rod([FH[0], FH[1], .056 * s], [FH[0] + x, FH[1] + y, .022 * s], .003, .003, 3, CHROME, false); } const [x, y] = cs(2.7, q); k.box(RH[0] + x - .034, RH[0] + x - .004, RH[1] + y - .02, RH[1] + y + .02, -.018, .018, RED); }
  else { const p = mx(ST, sp, .3); k.box(p[0] - .042, p[0] - .012, p[1] - .02, p[1] + .02, -.022, .022, RED); } // 흙받기가 없으면 안장대 뒤에 반사판
  if (o.rack) { const y = o.rack, x0 = RH[0] - .2, x1 = RH[0] + .155, t = L ? [0] : [0, .3, .6, .9]; for (const s of [-1, 1]) { k.rod([x0, y + .005, .055 * s], [x1, y, .055 * s], .0055, .0055, 4, DARK, false); const e = mx(BB, ST, .9); k.rod([x1, y, .055 * s], [e[0], e[1], .012 * s], .0045, .0045, 3, DARK, false); for (const x of [-.065, .035]) k.rod([RH[0] + x, y + .002, .055 * s], [RH[0], RH[1], .062 * s], .0045, .0045, 3, DARK, false); } for (const q of t) { const x = x0 + (x1 - x0) * q; k.rod([x, y + .005 * (1 - q), -.055], [x, y + .005 * (1 - q), .055], .0045, .0045, 3, DARK, false); } }
  // 체인 덮개(없으면 톱니와 체인), 크랭크·페달
  if (o.cover) { const half = o.cover === 'half', p = [], a = L ? 5 : 9, r1 = .105, r2 = .036, e = half ? mx(BB, RH, .5) : [RH[0] - .02, RH[1]]; for (let i = 0; i <= a; i++) { const [x, y] = cs(-PI / 2 + PI * i / a, r1); p.push([BB[0] + x, BB[1] + y]); } for (let i = 0; i <= (L ? 2 : 4); i++) { const [x, y] = cs(PI / 2 + PI * i / (L ? 2 : 4), half ? .06 : r2); p.push([e[0] + x, e[1] + y]); } slab(k, p, .05, .074, o.cover === 'full' ? F : DARK); }
  else k.rod(tr(BB, .052), tr(BB, .058), .088, .088, L ? 7 : 16, DARK);
  if (o.cover !== 'full' && o.cover !== 'dark' && !L) { k.rod(tr(RH, .05), tr(RH, .064), .042, .03, 10, DARK); for (const s of [-1, 1]) k.rod([BB[0], BB[1] + .084 * s, .055], [RH[0], RH[1] + .038 * s, .055], .0035, .0035, 3, DARK, false); }
  for (const [s, a] of [[1, -1.1], [-1, PI - 1.1]]) { const [x, y] = cs(a, .165), z = .092 * s, p = [BB[0] + x, BB[1] + y]; k.rod(tr(BB, .045 * s), tr(BB, z + .008 * s), .013, .013, 5, CHROME); k.rod(tr(BB, z), tr(p, z + .01 * s), .0095, .008, 4, CHROME); const q = [z + .015 * s, z + .1 * s].sort((u, v) => u - v); k.box(p[0] - .036, p[0] + .036, p[1] - .011, p[1] + .011, q[0], q[1], GRIP); }
  // 받침대: 두 다리는 축에서 내려와 땅에서 이어진 한 줄, 외다리는 왼쪽으로 기대 선다(기울기는 lots/front.js)
  const hx = RH[0], w = (P, r) => { if (!L) return tb(P, r, DARK, 4); k.wc = DARK; for (let i = 0; i + 1 < P.length; i++) k.wire(P[i], P[i + 1], r); };
  if (o.stand === 2) { const S = [[hx, RH[1] - .015, .068], [hx - .037, .03, .122], [hx - .055, .01, .122], [hx - .09, .008, .1], [hx - .09, .008, -.1], [hx - .055, .01, -.122], [hx - .037, .03, -.122], [hx, RH[1] - .015, -.068]]; w(L ? [S[0], S[2], S[5], S[7]] : S, .008); }
  else k.rod([hx + .07, RH[1] - .012, -.056], [hx + .02, .034, -.2], .0085, .0085, L ? 3 : 6, CHROME);
  // 앞 등과 발전기, 뒷바퀴 둥근 자물쇠
  if (o.fender) { const c = mx(HB, FH, .22); k.rod([c[0] + .02, c[1], .05], [c[0] + .08, c[1] - .01, .05], .022, .034, L ? 5 : 9, CHROME); k.rod([c[0] + .08, c[1] - .01, .05], [c[0] + .085, c[1] - .01, .05], .031, .024, L ? 5 : 9, LENS, 'b'); if (!L) { k.rod([c[0] - .02, c[1] - .05, -.05], [c[0] - .005, c[1] + .045, -.045], .017, .013, 7, CHROME); const g = mx(up, RH, .3); k.box(g[0] - .02, g[0] + .02, g[1] - .012, g[1] + .012, -.05, .05, DARK); } }
}
// ── 화분 ── 높이 1, 윗지름 1인 꼴을 인스턴스 크기로 늘린다
/** y축 둘레 회전체. G: 부드럽게 이을 토막들 [[반지름, 높이]…], sq: 네모 꼴이면 귀 네 개(긴 쪽 x) */
function turn(k, G, n, c, sq) {
  const at = i => { if (!sq) { const a = i / n * 2 * PI; return [Math.sin(a), Math.cos(a), Math.sin(a), Math.cos(a)]; } const Q = [[-.5, .5], [.5, .5], [.5, -.5], [-.5, -.5]][i % 4]; return [Q[0] * 2, Q[1] * 2, 0, 0]; }, m = sq ? 4 : n;
  for (const g of G) for (let j = 0; j + 1 < g.length; j++) for (let i = 0; i < m; i++) { const A = at(i), B = at(i + 1), [r0, y0] = g[j], [r1, y1] = g[j + 1], P = (q, r, y) => [q[0] * r, y, q[1] * r], nn = q => { const a = g[Math.max(0, q - 1)], b = g[Math.min(g.length - 1, q + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; }, [h0, v0] = nn(j), [h1, v1] = nn(j + 1), N = (q, h, v) => [q[2] * h, v, q[3] * h];
    k.quad(P(A, r0, y0), P(B, r0, y0), P(B, r1, y1), P(A, r1, y1), c, sq ? null : [N(A, h0, v0), N(B, h0, v0), N(B, h1, v1), N(A, h1, v1)]); }
}
const soil = (k, r, y, n, sq) => { const p = sq ? [[-r, r], [r, r], [r, -r], [-r, -r]] : Array.from({ length: n }, (_, i) => { const a = i / n * 2 * PI; return [Math.sin(a) * r, Math.cos(a) * r]; }); for (let i = 1; i + 1 < p.length; i++) k.tri([p[0], p[i], p[i + 1]].map(q => [q[0], y, q[1]]), SOIL); };
const NN = k => [14, 8, 6][k.lod | 0];
export const FRONT = {
  bikeL: k => bike(k, 'L'), bikeS: k => bike(k, 'S'), bikeR: k => bike(k, 'R'), bikeM: k => bike(k, 'M'), bikeN: k => bike(k, 'N'),
  /** 바구니는 따로 붙이는 부품이다(있는 것·없는 것, 검정·은색). basketN은 20인치용 */
  basket: k => basket(k), basketN: k => basket(k, -.005, -.19, [.455, .255], .165),
  /** 테 두른 화분(토분·플라스틱) */
  pot: k => { const n = NN(k), c = T(6); turn(k, k.lod === 2 ? [[[.35, 0], [.5, 1]], [[.5, 1], [.44, .9]]] : [[[.34, 0], [.44, .76]], [[.44, .76], [.485, .77]], [[.485, .77], [.5, .985]], [[.5, .985], [.49, 1], [.455, 1], [.445, .985]], [[.445, .985], [.43, .86]]], n, c); soil(k, .435, .875, n); },
  /** 배부른 유약 화분 */
  bowl: k => { const n = NN(k), c = T(4); turn(k, k.lod === 2 ? [[[.3, 0], [.5, .6], [.46, 1]], [[.46, 1], [.4, .88]]] : [[[.29, 0], [.29, .05], [.42, .25], [.495, .55], [.49, .8], [.45, .93]], [[.45, .93], [.49, .95]], [[.49, .95], [.49, 1], [.42, 1], [.41, .97]], [[.41, .97], [.4, .85]]], n, c); soil(k, .405, .88, n); },
  /** 긴 네모 화분(플랜터) */
  planter: k => { const c = T(6); turn(k, k.lod === 2 ? [[[.43, 0], [.5, 1]], [[.5, 1], [.46, .9]]] : [[[.42, .06], [.465, .84]], [[.465, .84], [.5, .85]], [[.5, .85], [.5, 1]], [[.5, 1], [.47, 1]], [[.47, 1], [.45, .84]]], 4, c, true); soil(k, .452, .87, 4, true); if (!k.lod) for (const x of [-.36, .36]) k.box(x - .04, x + .04, 0, .06, -.4, .4, c); },
  /** 생선 가게에서 얻은 스티로폼 상자 */
  styro: k => { const c = T(6); turn(k, [[[.49, 0], [.5, 1]], [[.5, 1], [.445, 1]], [[.445, 1], [.44, .84]]], 4, c, true); soil(k, .442, .86, 4, true); },
  /** 물통(양동이). 손잡이는 한쪽으로 눕혀 있다 */
  bucket: k => { const n = NN(k), c = T(6); turn(k, k.lod === 2 ? [[[.37, 0], [.5, 1]], [[.5, 1], [.36, .1]]] : [[[.36, 0], [.37, .02], [.475, .9]], [[.475, .9], [.5, .91]], [[.5, .91], [.5, 1]], [[.5, 1], [.468, 1]], [[.468, 1], [.36, .06]]], n, c); const p = Array.from({ length: n }, (_, i) => cs(-i / n * 2 * PI, .365)); for (let i = 1; i + 1 < n; i++) k.tri([p[0], p[i], p[i + 1]].map(q => [q[0], .07, q[1]]), c); if (!k.lod) k.tube(Array.from({ length: 9 }, (_, i) => { const a = i / 8 * PI; return [Math.cos(a) * .5, .93 - Math.sin(a) * .16, Math.sin(a) * .53]; }), .012, 3, CHROME, false); },
  /** 식물: 판 세 장을 60도로 엇갈려 세운다. 밑이 흙, 크기 1. 앞뒤를 따로 그린다 */
  plant: k => { const c = Object.assign([1, 1, 1], { m: 0 }); for (let i = 0; i < (k.lod === 2 ? 2 : 3); i++) { const a = i * PI / (k.lod === 2 ? 2 : 3) + .2, x = Math.cos(a) * .5, z = Math.sin(a) * .5, ox = -Math.sin(a) * .04 * (i - 1), oz = Math.cos(a) * .04 * (i - 1), A = [-x + ox, 0, -z + oz], B = [x + ox, 0, z + oz], C = [x * 1.02 + ox, 1, z * 1.02 + oz], D = [-x * 1.02 + ox, 1, -z * 1.02 + oz], u = [[0, 0], [1, 0], [1, 1], [0, 1]], n = [[-x, 1, -z], [x, 1, z], [x, 2, z], [-x, 2, -z]]; k.quad(A, B, C, D, c, n, u, 10.25); k.quad(B, A, D, C, c, [n[1], n[0], n[3], n[2]], [u[1], u[0], u[3], u[2]], 10.25); } },
  /** 묘비(lots/shaji.js, 2026-12-26: 절 하나에 400기, 한 기에 상자 넷다섯을 구획마다 구워서 시작 자리 둘레 9구획의 길가 시설 75만 면 가운데 28만 면이 묘비였다). 앞이 +z. 빛돌 하나, 대석 둘, 간석(27cm각). 키는 세 가지 */
  tombA: k => tomb(k, .6), tombB: k => tomb(k, .68), tombC: k => tomb(k, .77),
  /** 옆으로 넓은 묘비(洋型) */
  tombW: k => { const c = T(1); box5(k, .55, 0, .22, -.52, .52, c); if (k.lod === 2) return box5(k, .33, .2, .95, -.22, .02, c); box5(k, .36, .2, .42, -.04, .28, c); box5(k, .3, .42, .95, -.2, -.04, c); },
  /** 소토바 한 장. 키는 인스턴스의 y 배율 */
  toba: k => { const c = mat('#b59a72', 6); k.quad([-.04, 0, .008], [.04, 0, .008], [.04, 1, .008], [-.04, 1, .008], c); k.quad([.04, 0, -.008], [-.04, 0, -.008], [-.04, 1, -.008], [.04, 1, -.008], c); if (!k.lod) for (const s of [-1, 1]) k.quad([.04 * s, 0, .008 * s], [.04 * s, 0, -.008 * s], [.04 * s, 1, -.008 * s], [.04 * s, 1, .008 * s], c); },
};
/** 밑면 없는 상자(땅이나 아래 돌에 놓인 것) */
function box5(k, hx, y0, y1, z0, z1, c) { const v = (x, y, z) => [x, y, z]; k.quad(v(-hx, y0, z1), v(hx, y0, z1), v(hx, y1, z1), v(-hx, y1, z1), c); k.quad(v(hx, y0, z0), v(-hx, y0, z0), v(-hx, y1, z0), v(hx, y1, z0), c); k.quad(v(hx, y0, z1), v(hx, y0, z0), v(hx, y1, z0), v(hx, y1, z1), c); k.quad(v(-hx, y0, z0), v(-hx, y0, z1), v(-hx, y1, z1), v(-hx, y1, z0), c); k.quad(v(-hx, y1, z1), v(hx, y1, z1), v(hx, y1, z0), v(-hx, y1, z0), c); }
function tomb(k, h) { const c = T(1); box5(k, .55, 0, .22, -.52, .52, c); if (k.lod === 2) return box5(k, .17, .2, .66 + h, -.31, .03, c); if (k.lod) box5(k, .26, .2, .66, -.38, .1, c); else { box5(k, .3, .2, .44, -.42, .14, c); box5(k, .21, .44, .66, -.34, .06, c); } box5(k, .14, .66, .66 + h, -.28, 0, c); }
export const NOCAST = new Set(['plant']);
/** 자전거 갈래: 몫 w, 바구니가 달릴 확률 b, 칠. 몫은 2000년 국내 생산+수입의 갈래별 대수에서(어린이용·유아용 빼고 시티 58·산악 14·미니 12·그 밖 14·전동 2%), 바구니와 색은 2006년 도쿄 사진을 보고 Claude가 정했다 */
export const BIKES = {
  bikeS: { w: 34, b: .88, c: [['#8d9295', 7], ['#23386a', 3], ['#2a2a2c', 3], ['#5f7f95', 1], ['#6d1c22', 1]] },
  bikeL: { w: 24, b: .93, c: [['#6d1c22', 3], ['#23304f', 3], ['#cfc8b2', 2], ['#8d9295', 2], ['#1f3a2c', 1], ['#7d97a8', 1]] },
  bikeR: { w: 13, b: .55, c: [['#8d9295', 4], ['#2a2a2c', 4], ['#23386a', 3]] },
  bikeM: { w: 15, b: 0, lean: 1, c: [['#c08a1a', 2], ['#8e1f22', 3], ['#27488c', 3], ['#26282b', 3], ['#a4a8aa', 2]] },
  bikeN: { w: 14, b: .6, c: [['#8d9295', 3], ['#a22a2a', 2], ['#cfc8b2', 2], ['#2f5f4a', 1], ['#23386a', 2]] },
};
export const BASKET_C = [['#232427', 6], ['#8f9496', 4]];
/** 어린이용: 산악자전거 꼴과 미니를 줄인다 */
export const KID = { kinds: ['bikeM', 'bikeN'], s: .74, c: ['#b3282a', '#2a5aa0', '#c98a2a', '#c4557a'] };
/** 식물 그림 칸: [칸 번호, 가로/세로, 키(m), 몫] */
export const PLANTS = [[0, 1.38, .42, 5], [1, 2.01, .22, 3], [2, 1.59, .30, 2], [3, 1.76, .27, 2]];
export const PLANT_GRID = [4, 1];
