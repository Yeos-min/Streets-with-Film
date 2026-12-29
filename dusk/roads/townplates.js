// 길 이름의 판(2026-12-28, claude.ai의 Claude). 글자는 roads/nameglyphs.js, 이름은 city/world/townnames.js. 새 도시만
//   전에는 온 도시의 교차로 이름이 넷, 방면표지의 글이 둘이었고 街区表示板은 하나도 없었다.
import { GoodSigns } from './goodsigns.js';
import { piece, shape, plain, kanji, kanjiDown, latin } from './nameglyphs.js';
import { pointInRing, lin } from '../../src/util.js';
const sg = c => (c.goodSigns ||= new GoodSigns());
/** 테두리 줄 넷 */
const frame = (SG, c, n, name, w, h, t, z, off) => { for (const [x, y, a, b] of [[0, h / 2 - t / 2, w, t], [0, -h / 2 + t / 2, w, t], [-w / 2 + t / 2, 0, t, h - 2 * t], [w / 2 - t / 2, 0, t, h - 2 * t]]) plain(SG, c, n, name, x, z + y, a, b, off); };
/** 교차로 이름판(1.2 × 0.42m): 신호 기둥의 팔에 단 판(props/roadkit.js) 앞면을 덮는다. c 판 앞면의 가운데, n 보는 쪽, z 가운데 높이 */
export function crossPlate(c, p, n, z, nm) { const SG = sg(c); plain(SG, p, n, 'white', 0, z, 1.176, 0.396, 0.005); kanji(SG, p, n, 0, nm.ja, 0, z + 0.058, 0.195, 1.02); latin(SG, p, n, 0, nm.en, 0, z - 0.104, 0.105, 1.02); frame(SG, p, n, 'ink', 1.13, 0.35, 0.011, z, 0.013); }
/** 방면표지(2.7 × 2.0m)의 앞면. D = { up, left, right }: 그쪽으로 가면 닿는 데 { ja, en }. 없는 쪽은 화살표도 없다. no 길 번호 */
export function guideFace(c, p, n, z, D, no) {
  const SG = sg(c), W = 2.62, H = 1.92, y0 = z - 0.43; plain(SG, p, n, 'blue', 0, z, W, H, 0.005); frame(SG, p, n, 'white', W - 0.05, H - 0.05, 0.024, z, 0.009);
  if (D.up) { piece(SG, p, n, shape('up'), 0, z + 0.12, 0.42, 0.72, 0.009); kanji(SG, p, n, 1, D.up.ja, 0, z + 0.72, 0.27, 1.5); latin(SG, p, n, 1, D.up.en, 0, z + 0.525, 0.13, 1.5); }
  for (const [d, x, f] of [[D.left, -0.63, false], [D.right, 0.63, true]]) if (d) { piece(SG, p, n, shape('side'), x, y0, 0.86, 0.62, 0.009, f); kanji(SG, p, n, 1, d.ja, x + Math.sign(x) * 0.15, z + 0.13, 0.25, 0.92); latin(SG, p, n, 1, d.en, x + Math.sign(x) * 0.15, z - 0.055, 0.12, 0.92); }
  if (!D.up) plain(SG, p, n, 'white', 0, y0, 0.5, 0.1, 0.0095); piece(SG, p, n, shape('hex'), 0, y0, 0.46, 0.6, 0.0105); latin(SG, p, n, 1, String(no), 0, y0, 0.18, 0.24, 0.0125);
}
/** 街区表示板: 블록 모퉁이 가까이 선 전봇대에 붙인다(요코하마는 알루미늄 판을 전봇대나 울타리에 단다: https://www.city.yokohama.lg.jp/kurashi/koseki-zei-hoken/todokede/jukyo/hyoji/gaikuhyouziban.html). 판 120 × 660mm, 아래 끝이 땅에서 1.6m(니가타시 기준).
 *  모퉁이에서 15m 안의 전봇대만(띄우는 거리는 Claude가 정했다). 감은 광고가 있는 전봇대에는 광고가 그 자리를 차지해서 안 단다 */
export const TPL = { w: 0.12, h: 0.66, z: 1.6, reach: 15 }; const NAVY = lin('#17386a');
export function blockPlates(c) {
  const T = c.spec?.world?.towns; if (!T || c.far || !c.poles || !c.P90) return; const SG = sg(c), st = (c.goodStat ||= {}); st.街区판 = 0;
  const ctr = b => { if (b.oc) return b.oc; let x = 0, y = 0, a = 0; const R = b.ring, o = R[0]; R.forEach((p, i) => { const q = R[(i + 1) % R.length], w = (p[0] - o[0]) * (q[1] - o[1]) - (q[0] - o[0]) * (p[1] - o[1]); a += w; x += (p[0] + q[0] - 2 * o[0]) * w; y += (p[1] + q[1] - 2 * o[1]) * w; }); return [o[0] + x / 3 / a, o[1] + y / 3 / a]; }, real = nd => nd.out.filter(h => h.e.cls !== 'X').length > 2;
  for (const P of c.poles) { const s = P.s; if (!s || !P.it || /^w|^t0/.test(P.it.n)) continue; let d = null; if (P.t - s.s0 < TPL.reach && real(s.e.a)) d = [-s.d[0], -s.d[1]]; if (s.s1 - P.t < TPL.reach && real(s.e.b) && (!d || s.s1 - P.t < P.t - s.s0)) d = s.d; if (!d) continue;
    const q = [P.p[0] - P.ax[0] * (s.w ? s.w + 0.6 : 1.1), P.p[1] - P.ax[1] * (s.w ? s.w + 0.6 : 1.1)], b = c.net.blocks.find(b => !b.land && pointInRing(q, b.ring)); if (!b) continue;
    const m = ctr(b), z9 = [P.ax[1], -P.ax[0]], a = z9[0] * d[0] + z9[1] * d[1] > 0 ? -0.05 : 2.5, n = [P.ax[0] * Math.sin(a) + z9[0] * Math.cos(a), P.ax[1] * Math.sin(a) + z9[1] * Math.cos(a)], r = 0.172, p = [P.p[0] + n[0] * r, P.p[1] + n[1] * r], z = P.gy + TPL.z, t = T.at(m[0], m[1]), nm = T.chome(t).ja, no = String(T.blockNo(m[0], m[1]));
    c.B.dy = 0; c.B.obox(p, [-n[1], n[0]], TPL.w / 2, 0.004, z, z + TPL.h, NAVY); const f = [p[0] + n[0] * 0.004, p[1] + n[1] * 0.004]; plain(SG, f, n, 'navy', 0, z + TPL.h / 2, TPL.w, TPL.h, 0.002);
    const u = Math.min(0.074, 0.48 / nm.length); kanjiDown(SG, f, n, 2, nm, 0, z + TPL.h - 0.025, u, u, 0.005); latin(SG, f, n, 2, no, 0, z + 0.068, 0.09, TPL.w * 0.86, 0.005); st.街区판++; }
}
