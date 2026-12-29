// 지하철 출입구의 땅 위(2026-12-28, claude.ai의 Claude). 새 도시만. 자리는 city/world/subway.js(tools/subbake.mjs가 미리 정한 것), 땅 밑은 sub/station.js. 근거와 정한 것: 조사/2026-12-28_지하철.md
//   보도의 차도 쪽에 구멍을 뚫고(lots/driveway.js drawWalks), 세 면을 1m 벽으로 두르고 지붕을 얹는다. 구멍 안쪽의 벽·계단은 땅 밑 쪽이 그린다. 어귀의 한 단(15cm)은 빗물이 못 들게 올린 것
//   둘레의 가로등·전봇대·가로수·울타리·차 어귀·정류장은 inSub로 비킨다(어느 구획에서 셈해도 같은 답이 나와야 전선이 맞는다)
import { lin } from '../../src/util.js'; import { CURB_H } from './roadnet.js'; import { SUB } from '../city/world/subway.js';
import { GoodSigns } from './goodsigns.js'; import { plain, kanji, latin } from './nameglyphs.js';
const TH = 0.15, IN = 1.6, K = Object.fromEntries(Object.entries({ steel: '#8f9798', roof: '#737b7d', under: '#d6d5cd', cap: '#a9a69c', white: '#f0eee4', band: '#0e4fa9', dark: '#3a3f42' }).map(([k, c]) => [k, lin(c)])), WALL = ['#a8a294', '#9c9f9b', '#b3aa97', '#8f958f'].map(c => lin(c));
/** 이 구획이 볼 출입구들을 길 구간에 붙인다. 구간이 정해지고 바닥을 그리기 전에 부른다 */
export function findEntries(c) {
  const E = c.spec?.world?.sub, L = (c.subE = []); if (!E || !E.length || c.far) return; /* 먼 구획에는 입구를 안 그리니 구멍도 안 낸다 */ const mine = new Set(c.N.segs);
  for (const e of E) for (const s of c.net.segs) { if (!(s.w > 0)) continue; const x = e.p[0] - s.o[0], y = e.p[1] - s.o[1], t = x * s.d[0] + y * s.d[1], a = x * s.n[0] + y * s.n[1], g = Math.sign(a), dr = Math.sign(e.d[0] * s.d[0] + e.d[1] * s.d[1]); if (Math.abs(e.d[0] * s.d[0] + e.d[1] * s.d[1]) < 0.999 || Math.abs(Math.abs(a) - s.c - SUB.gap - e.w / 2) > 0.08) continue; const b = t + dr * (SUB.open + TH); if (Math.min(t, b) < s.s0 || Math.max(t, b) > s.s1) continue; L.push({ e, s, g, a: Math.min(t, b), b: Math.max(t, b), c0: SUB.gap, c1: SUB.gap + e.w, dr, mine: mine.has(s) }); break; }
}
/** 점자 줄: 보도 폭의 55% 자리를 지나는 줄이 입구의 벽에 붙거나 걸린다. 벽과 대지 사이의 가운데로 비켜 가고, 어귀로 갈래를 낸다. 구간 바닥(lots/driveway.js)은 blind 안에서 제 줄을 안 그린다 */
export const TAC = { out: 1.3, end: 0.3 };
export const blind = q => (q.s.C.tact === false ? null : [q.a - TAC.out - TAC.end, q.b + TAC.out + TAC.end]);
export function entryTactile(c) {
  if (!c.tactile || !c.subE) return; for (const q of c.subE) { if (!q.mine || q.s.C.tact === false) continue; const { s, g } = q, P = (t, a) => { const p = c.fp(s, t, g * (s.c + a)); return [p[0], p[1]]; }, a0 = 0.55 * s.w, a1 = (q.c1 + s.w) / 2, ac = (q.c0 + q.c1) / 2, lo = q.a - TAC.out, hi = q.b + TAC.out, m = q.dr > 0 ? q.a : q.b, w0 = q.dr > 0 ? lo : hi, sd = s.e.i + 1;
    c.tactile.paths.push([[P(lo - TAC.end, a0), P(lo, a0), P(lo, a1), P(hi, a1), P(hi, a0), P(hi + TAC.end, a0)], sd], [[P(w0, a0 - 0.15), P(w0, ac), P(m - q.dr * 0.55, ac)], sd], [[P(m - q.dr * 0.4, q.c0 + 0.2), P(m - q.dr * 0.4, q.c1 - 0.2)], sd, true]); } }
/** 점 p가 출입구(와 그 앞 1.6m)에서 m 안인가 */
export const inSub = (L, p, m = 0) => !!L && L.some(({ e }) => { const x = p[0] - e.p[0], y = p[1] - e.p[1], s = x * e.d[0] + y * e.d[1]; return s > -IN - m && s < SUB.open + TH + m && Math.abs(x * e.o[0] + y * e.o[1]) < e.w / 2 + m; });
/** 울타리·차 어귀가 비울 자리 */
export const entryGaps = c => (c.subE || []).filter(q => !c.far).map(q => ({ s: q.s, g: q.g, a: q.a - 0.4 - (q.dr > 0 ? IN : 0), b: q.b + 0.4 + (q.dr < 0 ? IN : 0) }));
export function drawEntries(c) {
  const { B, Gp, segs, lights, far } = c; if (far || !c.subE) return; const st = (c.goodStat ||= {});
  for (const q of c.subE) { if (!q.mine) continue; const { e } = q, D = e.d, O = e.o, w = e.w / 2, L = SUB.open, gy = Gp(e.p, CURB_H), at = (a, o) => [e.p[0] + D[0] * a + O[0] * o, e.p[1] + D[1] * a + O[1] * o], hs = Math.abs(Math.sin(e.p[0] * 12.9898 + e.p[1] * 78.233) * 43758.5453) % 1, W9 = WALL[Math.floor(hs * WALL.length)]; st.지하철입구 = (st.지하철입구 || 0) + 1; B.dy = gy;
    const box = (a0, a1, o0, o1, y0, y1, k, top) => B.obox(at((a0 + a1) / 2, (o0 + o1) / 2), D, (a1 - a0) / 2, Math.abs(o1 - o0) / 2, y0, y1, k, top), glow = (v, f) => { const a = B.aux; B.aux = -v; f(); B.aux = a; };
    for (const m of [1, -1]) { box(0, L + TH, m * (w - TH + 0.012), m * w, -0.5, 1.02, W9); box(-0.02, L + TH + 0.02, m * (w - TH - 0.02), m * (w + 0.02), 1.02, 1.07, K.cap); } box(L + 0.012, L + TH, -w + TH - 0.012, w - TH + 0.012, -0.5, 1.02, W9); box(L - 0.02, L + TH + 0.02, -w + TH + 0.02, w - TH - 0.02, 1.02, 1.07, K.cap);
    for (const a of [0.1, 2.6, 5.1, L + TH / 2]) { for (const m of [1, -1]) box(a - 0.045, a + 0.045, m * (w - TH / 2) - 0.045, m * (w - TH / 2) + 0.045, 1.07, 2.62, K.steel); box(a - 0.04, a + 0.04, -w + 0.03, w - 0.03, 2.54, 2.62, K.steel); }
    for (const m of [1, -1]) for (const y of [1.45, 1.85]) box(0.1, L + TH / 2, m * (w - TH / 2) - 0.018, m * (w - TH / 2) + 0.018, y, y + 0.036, K.steel); for (const y of [1.45, 1.85]) box(L + TH / 2 - 0.018, L + TH / 2 + 0.018, -w + TH / 2, w - TH / 2, y, y + 0.036, K.steel); // 벽 위의 가로대
    box(-0.8, L + 0.5, -w - 0.12, w + 0.12, 2.62, 2.72, K.under, K.roof); for (const m of [1, -1]) box(-0.8, L + 0.5, m * (w + 0.12) - 0.02, m * (w + 0.12) + 0.02, 2.58, 2.84, K.roof); box(L + 0.48, L + 0.52, -w - 0.12, w + 0.12, 2.58, 2.84, K.roof);
    for (const a of [0.4, 3.6, 6.6]) { const l = Math.min(0.6, w - 0.4); glow(1.6, () => box(a - 0.07, a + 0.07, -l, l, 2.555, 2.618, K.white)); }
    // 글판: 어귀 위(앞뒤 두 면)와 옆 두 면. 안에서 불이 켜진다
    { const SG = (c.goodSigns ||= new GoodSigns()), nm = e.st.name, W0 = Math.min(2.3, 2 * w + 0.1), no = String(e.no), face = (p, n, W1, h, z) => { SG.k = 1.0; plain(SG, p, n, 'blue', 0, z, W1, h, 0.004); const bw = h * 0.74, x9 = W1 / 2 - h * 0.12 - bw / 2, wd = W1 - bw - h * 0.42, xm = -W1 / 2 + h * 0.12 + wd / 2; plain(SG, p, n, 'white', x9, z, bw, bw, 0.007); plain(SG, p, n, 'navy', x9, z, bw * 0.9, bw * 0.9, 0.0085); latin(SG, p, n, 2, no, x9, z, bw * 0.82, bw * 0.7, 0.011); kanji(SG, p, n, 1, '地下鉄' + nm.ja + '駅', xm, z + h * 0.15, h * 0.42, wd * 0.96, 1.04, 0.007); latin(SG, p, n, 1, nm.en + ' Sta.', xm, z - h * 0.26, h * 0.27, wd * 0.9, 0.007); SG.k = 0; };
      const z = gy + 2.92, h = 0.44, a0 = -0.86; box(a0 - 0.06, a0 + 0.06, -W0 / 2 - 0.02, W0 / 2 + 0.02, 2.68, 3.16, K.dark); face(at(a0 - 0.06, 0), [-D[0], -D[1]], W0, h, z); for (const m of [1, -1]) { const W1 = 2.1; box(-0.72, -0.72 + W1 + 0.04, m * (w + 0.14), m * (w + 0.24), 2.72, 3.12, K.dark); face(at(-0.7 + W1 / 2, m * (w + 0.24)), [O[0] * m, O[1] * m], W1, 0.36, z); } }
    B.dy = 0; (c.covers ||= []).push([...at(-0.8, 0), ...at(L + 0.5, 0), w + 0.12, gy + 2.62, 1]); lights.push({ a: at(-0.4, 0), b: at(1.2, 0), h: 2.5, gy, kind: 'bohan' });
    // 바깥에서 부딪히는 벽(안쪽은 땅 밑 쪽이 막는다)
    const r = [at(0, -w), at(0, w), at(L + TH, w), at(L + TH, -w)], hi = [gy - 0.9, gy + 1.4]; segs.push([r[1], r[2], hi], [r[2], r[3], hi], [r[3], r[0], hi], [at(0, w - TH), r[1], hi], [at(0, -w + TH), r[0], hi], [at(0.1, -w), at(0.1, w), hi, 'bike']); /* 'bike': 자전거로는 못 들어간다(내려서 들어간다) */ }
}
