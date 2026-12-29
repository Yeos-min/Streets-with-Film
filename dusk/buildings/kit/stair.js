// 바깥 철계단(2026-12-24, 예오스: 계단 높이가 안 맞고 대충 만든 느낌). 접어 도는 계단: 바깥 줄로 반 층 올라 층 사이 참에서 돌고, 벽 쪽 줄로 반 층 더 올라 층의 참에 닿는다.
//   전의 것은 두 줄이 같은 자리에 겹쳐 있어 머리가 부딪히고, 발판도 층의 문도 없었다.
// 치수: 폭 90cm(직통 계단), 단 높이 22cm 밑, 디딤 21cm 위(건축기준법 시행령 23조). 난간 1.1m. 디딤 24cm·참 95cm는 Claude가 정했다.
import { W, lin, mixc } from '../../../src/util.js';
export const STAIR = { w: 0.9, gap: 0.06, tread: 0.24, land: 0.95, rail: 1.1, off: 0.04 };
STAIR.out = STAIR.off + STAIR.w * 2 + STAIR.gap; // 벽에서 나온 폭
const half = fh => Math.ceil(fh / 2 / 0.215);
/** 벽을 따라 차지하는 길이 */
export const stairLen = fh => STAIR.land * 2 + STAIR.tread * (half(fh) - 1);
/** 먼 꼴의 계단 한 줄(2026-12-26, city/blocklod.js): 기운 디딤 면과 옆판. (xa, ya)에서 (xb, yb)로, 벽에서 za~zb. side: 옆판 높이(난간 몫까지) */
export function farFlight(FB, e, xa, xb, za, zb, ya, yb, c, tr, side = 0.36, back = true) {
  const p = (x, z, y) => W(FB.pt(e, x, z), y); FB.quadUp(p(xa, za, ya), p(xa, zb, ya), p(xb, zb, yb), p(xb, za, yb), tr); FB.eslope(e, xa, xb, zb, ya - 0.1, yb - 0.1, side, c); if (back) FB.eslope(e, xa, xb, za, ya - 0.1, yb - 0.1, side, c);
}
/** e: 벽 변(t 0이 층의 참 쪽), x0: 층의 참이 시작되는 자리, F: 층 수, link: 'door' 벽에 문 | 'deck' 복도 끝에 바로 닿는다 */
export function outerStair(S, e, x0, link) {
  const { B, X, o, fh, F, FB, yr } = S, { w, gap, tread, land, rail, off } = STAIR, n = half(fh), run = tread * (n - 1), x1 = x0 + land, x2 = x1 + run, x3 = x2 + land, z0 = off, z1 = off + w, z2 = z1 + gap, z3 = z2 + w;
  const c = S.col.stair, dark = mixc(c, [0, 0, 0], 0.3), tr = mixc(c, lin('#9aa09e'), 0.55), solid = S.b.seed % 5 < (yr > 1985 ? 3 : 1), top = (F - 1) * fh;
  if (FB && B.lod) { // 100m쯤부터: 참·기운 줄·기둥만(전에는 참의 앞면만 있어서 판이 공중에 떠 보였다)
    const P = (x, z) => B.pt(e, x, z), h = solid ? 1.2 : 0.3; for (let k = 1; k < F; k++) { const y = k * fh, m = y - fh / 2;
      for (const [l, r, z, q, x] of [[x0, x1, 0, y, x0], [x2, x3, z0, m, x3]]) { FB.quadUp(W(P(l, z), q), W(P(r, z), q), W(P(r, z3), q), W(P(l, z3), q), tr); FB.vquad(P(l, z3), P(r, z3), q - 0.12, q - 0.12 + h, c); FB.vquad(P(x, z0), P(x, z3), q - 0.12, q - 0.12 + h, c); }
      farFlight(FB, e, x1, x2, z2, z3, y - fh, m, c, tr, solid ? 0.95 : 0.36); farFlight(FB, e, x2, x1, z0, z1, m, y, c, tr, 0.3, false); }
    for (const [x, y] of [[x0 + 0.05, top], [x1, top], [x2, top - fh / 2], [x3 - 0.05, top - fh / 2]]) FB.vquad(P(x - 0.05, z3), P(x + 0.05, z3), 0, y, dark); return; }
  if (FB) { for (const [l, r] of [[x0, x1], [x2, x3]]) for (let k = 1; k < F; k++) { const y = k * fh - (l === x2 ? fh / 2 : 0); B.vquad(B.pt(e, l, z3), B.pt(e, r, z3), y - 0.15, y + 0.5, c); } return; }
  const post = (x, z, y) => B.stick(e, x, z, 0.05, 0, y, dark);
  const guard = (a, b, y) => { // 참의 난간: 살 또는 철판. 손잡이는 늘 바닥에서 1.1m
    const p = B.pt(e, a[0], a[1]), q = B.pt(e, b[0], b[1]); if (solid) B.vquad(p, q, y - 0.12, y + rail, c); else X.barsAt(p, q, y, y + rail - 0.04, 'rail', c); const lx = Math.min(a[0], b[0]), hx = Math.max(a[0], b[0]), lz = Math.min(a[1], b[1]), hz = Math.max(a[1], b[1]); B.ebox(e, lx - 0.025, hx + 0.025, lz - 0.025, hz + 0.025, y + rail - 0.05, y + rail, dark); };
  const flight = (xa, xb, za, zb, ya, open) => { // xa에서 xb로 반 층 오른다. open: 바깥에서 보이는 쪽 줄
    const h = fh / 2, r = h / n, s = Math.sign(xb - xa); for (let i = 1; i < n; i++) { const x = xa + s * tread * (i - 1), y = ya + r * i; B.bar(B.pt(e, x + s * (tread + 0.02) / 2, (za + zb) / 2), e.n, (zb - za) / 2 - 0.03, (tread + 0.02) / 2, y - 0.035, y, tr); } // 디딤: 양 끝은 옆판에 가린다
    for (const z of [za + 0.015, zb - 0.015]) B.eslope(e, xa, xb, z, ya - 0.1, ya + h - r - 0.1, 0.3, c); // 옆판
    for (const z of open ? [za + 0.015, zb - 0.015] : [zb - 0.015]) { B.eslope(e, xa, xb, z, ya + r + 0.86, ya + h + 0.86, 0.05, dark); if (solid && z > zb - 0.1 && open) B.eslope(e, xa, xb, z, ya + r + 0.12, ya + h + 0.12, 0.75, c); else for (let i = 0; i <= 4; i++) { const f = i / 4, x = xa + (xb - xa) * f, y = ya + r + (h - r) * f; B.stick(e, x, z, 0.012, y - 0.05, y + 0.88, dark); } } };
  for (let k = 1; k < F; k++) {
    const y = k * fh, m = y - fh / 2; B.ebox(e, x2, x3, z0, z3, m - 0.12, m, tr); B.ebox(e, x0, x1, 0, z3, y - 0.12, y, tr); // 참
    flight(x1, x2, z2, z3, y - fh, true); flight(x2, x1, z0, z1, m, false);
    guard([x3, z0], [x3, z3], m); guard([x2, z3], [x3, z3], m); guard([x0, z3], [x1, z3], y); guard([x0, z0], [x0, z3], y); /* 참의 앞쪽 끝은 늘 막는다(2026-12-24, 예오스: 계단 타다가 떨어지겠다). 복도로는 벽 쪽(z 0)으로 드나든다 */
    if (k === F - 1) guard([x1, z2], [x1, z3], y); // 맨 위: 더 오를 데가 없는 줄은 막는다
    if (link === 'door') { const a = x0 + 0.08, d = 0.8; S.o.win.erect(e, a - 0.05, a + d + 0.05, y, y + 2.05, 0.02, lin('#7c8483')); S.o.win.erect(e, a, a + d, y + 0.02, y + 2, 0.03, lin(yr < 1980 ? '#8d9a94' : '#a9adaa')); B.ebox(e, a + d - 0.14, a + d - 0.08, 0.03, 0.08, y + 0.95, y + 1.05, lin('#d5d5cf')); }
    { const m = link === 'door' ? x0 + 0.48 : x1 - 0.2; B.ebox(e, m - 0.13, m + 0.13, 0.01, 0.12, y + 2.2, y + 2.23, dark); B.aux = -0.22; B.ebox(e, m - 0.11, m + 0.11, 0.02, 0.1, y + 2.13, y + 2.2, lin('#f4e6c4')); B.aux = 0; } } // 갓 달린 벽등: 문 가운데 위
  for (const [x, y] of [[x0 + 0.05, top], [x1, top], [x2, top - fh / 2], [x3 - 0.05, top - fh / 2]]) { post(x, z3 - 0.05, y); if (x === x3 - 0.05) post(x, z0 + 0.05, y); }
}
