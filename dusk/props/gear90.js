// 건물 벽에 붙은 설비(2026-12-28, claude.ai의 Claude. 예오스가 하라고 한 날: 12-28 15:51): 전기 계량기와 그 관, 가스 계량기, 부엌 환풍기 덮개, 배기구 갓.
// 단위 m, 위는 +y, 벽에서 나오는 쪽이 +z(벽면이 z 0). 놓는 것은 buildings/kit/build.js(집집마다 있는 것)와 lots/gear.js(건물에 하나인 것), 그리기는 props/lod90.js.
// 크기의 근거(2026-12-28에 확인, 조사/2026-12-28_벽의_설비.md)
//   전기 계량기 155 × 137 × 113mm(三菱 M1B 30A), 뒤의 판 280 × 200mm(단상 2선 30A까지, 東京電力 工事店 안내 6장)
//   가스 계량기 174 × 232 × 138mm, 위의 두 관 사이 130mm(金門 N2.5, 흰빛), 관의 높이 땅에서 650mm(가스 계량기 덮개 제품의 권장값)
//   환풍기 덮개 351 × 338 × 196mm(三菱 P-25CV6, 25cm 날개), 배기구 갓 150 × 170mm(지름 100mm 관)
// 색: 재질 번호에 .25가 붙은 자리만 인스턴스 색으로 칠한다(kit90.js). 둥근 갓과 덮개의 칠이 집마다 다르다
import { Kit, mat } from './kit90.js';
const T = m => mat([1, 1, 1], m + .25), PAINT = T(3), BOARD = mat('#b9b6aa', 6), CASE = mat('#3a3d3e', 3), BLACK = mat('#17191a', 5), FACE = mat('#cfcabb', 4), RIM = mat('#7f8585', 2), DISC = mat('#b4b9b9', 2), INK = mat('#6a6a64', 4), WHITE = mat('#dfddd3', 4), REDW = mat('#a8473a', 4), PVC = mat('#8d9091', 6), CABLE = mat('#55585a', 5), GAS = mat('#d3d0c4', 3), GPIPE = mat('#bdbaae', 3), NUT = mat('#8c8f8c', 2), HOLE = mat('#0c0d0e', 5), PORC = mat('#e2ded4', 4), LEVER = mat('#b7a45a', 3), WASH = mat('#dcdcd3', 3), TOPW = mat('#cfd3d0', 3), LINE = mat('#8f979a', 3), BTN = mat('#4f7fa3', 3);
/** 앞에서 본 네모 한 장(z에 놓인다) */
const face = (k, x0, x1, y0, y1, z, c) => k.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], c);
/** 상자에서 벽에 닿는 뒷면을 뺀 것 */
const slab = (k, x0, x1, y0, y1, z0, z1, c) => { face(k, x0, x1, y0, y1, z1, c); k.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], c); k.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], c); k.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], c); k.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], c); };

/** 전기 계량기. 가운데가 판의 가운데. 판 → 까만 몸통 → 둥근 유리(속의 눈금판이 보인다). side: 인입 관이 오른쪽에서 내려와 밑으로 들어간다 */
function meter(k, side) {
  const L = k.lod | 0; slab(k, -.1, .1, -.14, .14, 0, .02, BOARD); if (L === 2) { slab(k, -.068, .068, -.09, .065, .02, .12, CASE); return; }
  slab(k, -.0685, .0685, -.09, .065, .02, .058, CASE); slab(k, -.056, .056, -.09, -.05, .058, .076, BLACK); // 몸통과 단자 덮개
  const R = .06, cy = .004, n = L ? 10 : 20, z0 = .058, z1 = .127, P = (a, r, z) => [Math.cos(a) * r, cy + Math.sin(a) * r, z];
  for (let i = 0; i < n; i++) { const a = i / n * 6.28319, b = (i + 1) / n * 6.28319, N = t => [Math.cos(t), Math.sin(t), 0], M = t => [Math.cos(t) * .5, Math.sin(t) * .5, .87]; k.quad(P(a, R, z0), P(b, R, z0), P(b, R, z1 - .008), P(a, R, z1 - .008), RIM, [N(a), N(b), N(b), N(a)]); k.quad(P(a, R, z1 - .008), P(b, R, z1 - .008), P(b, R - .009, z1), P(a, R - .009, z1), RIM, [N(a), N(b), M(b), M(a)]); k.tri([[0, cy, z1], P(a, R - .009, z1), P(b, R - .009, z1)], FACE); }
  if (!L) { // 눈금판: 숫자 다섯 자리, 도는 원판의 옆모습, 글 줄
    const z = z1 + .0006; face(k, -.032, .032, cy + .013, cy + .029, z, BLACK); for (let i = 0; i < 5; i++) face(k, -.0295 + i * .0122, -.0198 + i * .0122, cy + .0152, cy + .0268, z + .0004, i === 4 ? REDW : WHITE);
    face(k, -.04, .04, cy - .0065, cy + .003, z, BLACK); face(k, -.04, .04, cy - .0032, cy - .0004, z + .0005, DISC); for (const [w, y] of [[.026, -.016], [.031, -.0215], [.02, -.027], [.03, .037]]) face(k, -w, w, cy + y - .0011, cy + y + .0011, z, INK);
  }
  const m = L ? 1 : 3, r = .0095, q = L ? 4 : 6, up = side ? [[.03, -.085, .05], [.032, -.15, .048], [.055, -.195, .036], [.095, -.2, .026], [.127, -.175, .02], [.132, -.12, .018]] : [[.03, -.085, .05], [.031, -.13, .046], [.03, -.165, .02], [.03, -.18, -.005]]; // 밑으로 들어가는 전선: 계량기의 전선은 밑에서 꽂는다(東京電力)
  k.tube(Kit.bend(up, m), r, q, CABLE, false); k.tube(Kit.bend([[-.03, -.085, .05], [-.031, -.13, .046], [-.03, -.165, .02], [-.03, -.18, -.005]], m), r, q, CABLE, false);
}
/** 벽을 타고 내려오는 관 1m(세로로 늘여 쓴다). 밑이 y 0 */
function riser(k) { k.rod([0, 0, .017], [0, 1, .017], .013, .013, k.lod ? 4 : 8, PVC, false); }
/** 인입선이 벽에 닿는 자리: 받침과 애자, 비가 안 들게 아래로 굽은 관 끝. y 0이 관의 위 끝 */
function hook(k) { if (k.lod === 2) return void face(k, -.03, .03, .03, .13, .02, PORC); slab(k, -.03, .03, .03, .13, 0, .012, NUT); k.rod([0, .08, .012], [0, .08, .085], .007, .007, 5, NUT, false); k.rod([0, .055, .095], [0, .108, .095], .021, .017, k.lod ? 5 : 9, PORC); k.tube(Kit.bend([[0, 0, .017], [0, .028, .024], [0, .036, .05], [0, .012, .066]], k.lod ? 1 : 3), .013, k.lod ? 4 : 7, PVC); if (!k.lod) k.tube(Kit.bend([[0, .02, .066], [.012, -.035, .08], [.01, -.01, .1], [0, .062, .108]], 3), .004, 4, CABLE, false); }

/** 가스 계량기. y 0이 땅. 땅에서 올라온 관이 650mm에서 꺾여 계량기의 왼쪽 위로 들어가고, 오른쪽 위에서 나와 벽으로 들어간다 */
function gas(k) {
  const L = k.lod | 0, W = .174, H = .232, D = .138, zc = .115, y1 = .59, yc = y1 - H / 2, z0 = zc - D / 2, r = .0136, yp = .65;
  if (L === 2) { k.box(-W / 2, W / 2, y1 - H, y1, z0, z0 + D, GAS); k.rod([-.17, -.1, zc], [-.17, yp, zc], .02, .02, 4, GPIPE, false); return; }
  k.at(0, yc, z0); k.shell(W, H, .042, L ? 1 : 4, [[.016, 0], [0, .014], [0, D - .02], [.02, D]], GAS); if (!L) k.shell(W + .012, H + .012, .046, 4, [[0, D * .44], [0, D * .44 + .008]], GAS); k.pop(); // 두 쪽을 맞문 테두리
  const f = z0 + D; slab(k, -.052, .052, yc + .028, yc + .078, f, f + .02, GPIPE); face(k, -.04, .04, yc + .042, yc + .064, f + .0205, BLACK); if (!L) { for (let i = 0; i < 6; i++) face(k, -.0375 + i * .0126, -.0275 + i * .0126, yc + .0455, yc + .0605, f + .021, i > 3 ? REDW : WHITE); face(k, -.055, .055, yc - .07, yc - .012, f + .0006, WHITE); for (const y of [-.026, -.036, -.046, -.056]) face(k, -.046, .02 + y * -.4, yc + y - .0013, yc + y + .0013, f + .0012, INK); k.rod([.066, yc + .092, f - .012], [.066, yc + .092, f + .012], .013, .012, 8, BLACK, 'b'); } // 눈금, 이름표, 되돌리는 단추
  for (const x of [-.065, .065]) { k.rod([x, y1 - .004, zc], [x, y1 + .034, zc], .023, .023, L ? 6 : 6, NUT, 'b'); } // 육각 너트
  const n = L ? 5 : 8, e = (a, b, c, s = .03) => { const u = b.map((v, i) => a[i] - v), w = b.map((v, i) => c[i] - v), l = Math.hypot(...u), m = Math.hypot(...w); return L ? [b] : [b.map((v, i) => v + u[i] / l * s), b.map((v, i) => v + (u[i] / l + w[i] / m) * s * .29), b.map((v, i) => v + w[i] / m * s)]; }; // 둥근 엘보
  const A = [[-.17, -.12, zc], [-.17, yp, zc], [-.065, yp, zc], [-.065, y1 + .03, zc]], B = [[.065, y1 + .03, zc], [.065, yp, zc], [.15, yp, zc], [.15, yp, -.01]];
  for (const Q of [A, B]) k.tube([Q[0], ...e(Q[0], Q[1], Q[2]), ...e(Q[1], Q[2], Q[3], .025), Q[3]], r, n, GPIPE, false);
  k.rod([-.17, .3, zc], [-.17, .375, zc], .021, .021, L ? 5 : 8, NUT); if (!L) { k.rod([-.17, .3375, zc], [-.17, .3375, zc + .034], .011, .011, 6, NUT, 'b'); slab(k, -.178, -.162, .305, .37, zc + .03, zc + .038, LEVER); } // 계량기 앞 콕
  if (!L) for (const [x, y] of [[-.17, .5], [-.17, .12]]) { k.box(x - .02, x + .02, y - .009, y + .009, 0, zc - .012, NUT); }
}

/** 환풍기 덮개(25cm 날개): 위에서 비스듬히 내려와 앞이 곧고, 밑이 뚫려 있다. 가운데가 y 0 */
function cover(k) {
  const w = .169, t = .1755, d = .196, P = [[t, .012], [t - .012, .05], [.035, d], [-t + .03, d], [-t, d - .03], [-t, 0]], q = (a, b, c) => k.quad([-w, a[0], a[1]], [w, a[0], a[1]], [w, b[0], b[1]], [-w, b[0], b[1]], c); // [높이, 벽에서]
  for (let i = 0; i + 2 < P.length; i++) q(P[i + 1], P[i], PAINT); // 밑은 비운다
  for (const s of [-1, 1]) for (let i = 1; i + 1 < P.length; i++) { const A = [s * w, ...P[0]], B = [s * w, ...P[i]], C = [s * w, ...P[i + 1]]; k.tri(s > 0 ? [A, C, B].reverse() : [A, C, B], PAINT); }
  k.quad([-w + .006, -t + .035, .002], [w - .006, -t + .035, .002], [w - .006, -t + .035, d - .012], [-w + .006, -t + .035, d - .012], HOLE); if (k.lod) return; // 속은 어둡다
  for (const z of [.05, .1, .15]) k.box(-w + .004, w - .004, -t + .004, -t + .012, z - .004, z + .004, PAINT); for (const [x, y] of [[-.178, .15], [.178, .15], [-.178, -.15], [.178, -.15]]) slab(k, x - .009, x + .009, y - .014, y + .014, 0, .003, PAINT); // 밑의 살, 벽에 박는 귀
}
/** 배기구 갓(지름 100mm 관): 위가 둥글고 밑이 뚫린 깊은 갓. 가운데가 y 0 */
function hood(k) {
  const L = k.lod | 0, n = L === 2 ? 4 : L ? 6 : 12, R = .085, y0 = -.065, cy = -.01, ring = (r, z) => { const o = [[r, y0, z]]; for (let i = 0; i <= n; i++) { const a = Math.PI * i / n; o.push([Math.cos(a) * r, cy + Math.sin(a) * r, z]); } o.push([-r, y0, z]); return o; };
  const Q = L ? [ring(R, 0), ring(R, .085), ring(R * .6, .11)] : [ring(R, 0), ring(R, .07), ring(R * .93, .092), ring(R * .72, .107), ring(R * .4, .112)];
  for (let j = 0; j + 1 < Q.length; j++) for (let i = 0; i + 1 < Q[0].length; i++) { const N = (p, jj) => { const l = Math.hypot(p[0], Math.max(0, p[1] - cy)) || 1, s = jj === 0 ? 0 : jj >= Q.length - 1 ? .95 : (jj / (Q.length - 1)) * .75; return [p[0] / l * Math.sqrt(1 - s * s), Math.max(0, p[1] - cy) / l * Math.sqrt(1 - s * s), s]; }, a = Q[j][i], b = Q[j][i + 1], c = Q[j + 1][i + 1], d = Q[j + 1][i]; k.quad(a, b, c, d, PAINT, [N(a, j), N(b, j), N(c, j + 1), N(d, j + 1)]); }
  const F = Q[Q.length - 1]; for (let i = 1; i + 1 < F.length; i++) k.tri([F[0], F[i], F[i + 1]], PAINT); k.quad([-R + .003, y0 + .018, .001], [R - .003, y0 + .018, .001], [R - .003, y0 + .018, .095], [-R + .003, y0 + .018, .095], HOLE);
}
/** 복도에 내놓은 세탁기(통 하나짜리). 밑이 y 0, 뒤가 z 0, 가운데가 x 0. 흰 몸통, 뒤로 갈수록 솟은 조작판, 뚜껑, 뒤의 물 호스 */
function washer(k) {
  const L = k.lod | 0, w = .27, d = .53, h = .82, B = [[.05, .02], [.05, d], [h - .03, d], [h, d - .02], [h + .02, .16], [h + .1, .1], [h + .1, .02]], q = (a, b, c) => k.quad([-w, a[0], a[1]], [w, a[0], a[1]], [w, b[0], b[1]], [-w, b[0], b[1]], c); // [높이, 앞뒤]
  for (let i = 1; i + 1 < B.length; i++) q(B[i], B[i + 1], i === 4 ? TOPW : WASH); for (const s of [-1, 1]) for (let i = 1; i + 1 < B.length; i++) { const p = j => [s * w, ...B[j]], T3 = [p(0), p(i), p(i + 1)]; k.tri(s < 0 ? T3 : T3.reverse(), WASH); }
  if (L === 2) return; slab(k, -w + .02, w - .02, 0, .05, .06, d - .03, BLACK); const y = z => h + .02 - (z - .16) / (d - .02 - .16) * .02; // 뚜껑: 살짝 솟은 판과 손잡이 홈
  k.quad([-w + .03, y(d - .06) + .006, d - .06], [w - .03, y(d - .06) + .006, d - .06], [w - .03, y(.18) + .006, .18], [-w + .03, y(.18) + .006, .18], TOPW); k.quad([-w + .03, y(d - .06), d - .06], [w - .03, y(d - .06), d - .06], [w - .03, y(d - .06) + .006, d - .06], [-w + .03, y(d - .06) + .006, d - .06], LINE);
  if (L) return; for (let i = 0; i < 5; i++) { const x = -.16 + i * .055, t = .35, a = [h + .02 + .08 * t, .16 - .06 * t], b = [h + .02 + .08 * (t + .3), .16 - .06 * (t + .3)]; k.quad([x, a[0] + .001, a[1] + .001], [x + .035, a[0] + .001, a[1] + .001], [x + .035, b[0] + .001, b[1] + .001], [x, b[0] + .001, b[1] + .001], i === 4 ? BTN : LINE); }
  k.tube(Kit.bend([[.17, h + .05, .02], [.19, h + .16, .012], [.16, h + .3, .02], [.15, h + .42, .012]], 3), .009, 6, CABLE, false); k.rod([.15, h + .4, 0], [.15, h + .4, .05], .014, .012, 7, NUT, 'b'); k.tube(Kit.bend([[-w + .03, .1, .06], [-w - .05, .05, .1], [-w - .08, .02, .22], [-w - .07, .018, .4]], 3), .016, 6, PVC); // 물 받는 호스와 꼭지, 물 빼는 호스
}
export const GEAR = { wash: washer, whm: k => meter(k, false), whmS: k => meter(k, true), riser, hook, gasm: gas, wcov: cover, hood };
/** 그림자를 안 드리우는 것(가늘거나 작다) */
export const GEAR_NOCAST = ['riser', 'hook', 'hood', 'whm', 'whmS'];
/** 화소를 따질 때의 크기(m): 가는 관은 길어도 50m 안에서만, 가스 계량기는 몸통만큼 */
export const GEAR_SEEN = { riser: 0.13, hook: 0.1, gasm: 0.28 };
/** 관이 오른쪽에 붙는 거리(whmS의 전선이 닿는 자리) */
export const RISER_X = .132, RISER_Y = -.12;
/** 덮개와 갓의 칠 [색, 몫]. 몫은 Claude가 정했다(세어 본 자료를 못 찾음) */
export const COVER_C = [['#cfcabb', 4], ['#dcdcd5', 3], ['#9da1a2', 3], ['#5d4c40', 1]], HOOD_C = [['#a3a7a8', 5], ['#d6d3c8', 3], ['#5d4c40', 1]];
