// 길 이름의 글자 묶음(2026-12-28, claude.ai의 Claude). 교차로 이름판·방면표지·街区表示板은 자리마다 글이 다르다(city/world/townnames.js). 판마다 그림을 만들지 않고, 글자 하나하나를 그림 한 장(roads/goodsigns.js의 아래쪽 1,024줄)에 한 번만 그려 두고 판 위에 글자 조각을 놓는다.
//   바탕 셋: 0 교차로 이름판(흰 바탕에 파랑), 1 방면표지(파랑 바탕에 흰색), 2 街区表示板(짙은 남색 바탕에 흰색. 니가타시 기준 https://www.city.niigata.jp/kensaku/youkou/files/public/01711.pdf : 660 × 120mm, 어두운 파랑에 흰 글자, 세로쓰기, 아래에 번지 숫자)
//   넷째 바탕 3은 버스 정류장의 이름(크림색 바탕에 먹색, 이름은 city/world/stopnames.js). 그림의 위쪽, 전에 정류장 열여섯 개의 그림이 있던 자리에 둔다
//   글꼴: M PLUS Rounded 1c Bold(OFL 1.1, https://github.com/coz-m/MPLUS_FONTS)에서 쓰는 글자만 담은 것. 90년대 도로 표지의 글자(둥근 고딕)와 같은 갈래고, 표지 그림(models/roadkit.webp)의 글꼴과 닮았다
import { NAME_CHARS } from '../city/world/townnames.js'; import { STOP_CHARS } from '../city/world/stopnames.js';
export const NY = 2048, NH = 1024, NW = 1024;
const Q = 48, KAN = [...NAME_CHARS], EM = 36, LH = 42, BASE = 31; // 한자 칸, 로마자 글자 크기·줄 높이·밑줄 자리(px)
const LW = { A: 0.65, B: 0.62, C: 0.63, D: 0.68, E: 0.60, F: 0.59, G: 0.70, H: 0.70, I: 0.35, J: 0.56, K: 0.63, L: 0.60, M: 0.84, N: 0.70, O: 0.73, P: 0.63, Q: 0.74, R: 0.63, S: 0.58, T: 0.65, U: 0.68, V: 0.65, W: 0.88, X: 0.63, Y: 0.63, Z: 0.63, a: 0.56, b: 0.61, c: 0.51, d: 0.61, e: 0.55, f: 0.53, g: 0.59, h: 0.60, i: 0.34, j: 0.38, k: 0.56, l: 0.34, m: 0.82, n: 0.60, o: 0.57, p: 0.60, q: 0.60, r: 0.48, s: 0.52, t: 0.52, u: 0.59, v: 0.54, w: 0.79, x: 0.53, y: 0.54, z: 0.56, 0: 0.64, 1: 0.64, 2: 0.64, 3: 0.64, 4: 0.64, 5: 0.64, 6: 0.64, 7: 0.64, 8: 0.64, 9: 0.64, '-': 0.48, '.': 0.34 }, SPACE = 0.32;
const INK = [['#f5f5f2', '#0b4fa8'], ['#0e4fa9', '#f5f6f1'], ['#17386a', '#f1f3ee']], INK3 = ['#f4f2e8', '#23262b'], Y3 = 404, KAN3 = [...new Set([...KAN, ...STOP_CHARS])]; export const ROWS3 = Y3 + Math.ceil(KAN3.length / Math.floor(NW / 48)) * 48;
// 칸의 자리: 화면 쪽(그리기)과 일꾼 쪽(자리 잡기)이 같은 셈을 한다
const K = INK.map(() => new Map()), L = INK.map(() => new Map()), SH = {}; let bottom = NY; K[3] = new Map(KAN3.map((c, i) => [c, [(i % Math.floor(NW / Q)) * Q, Y3 + Math.floor(i / Math.floor(NW / Q)) * Q, Q, Q]]));
{ const row = Math.floor(NW / Q); INK.forEach((_, s) => { KAN.forEach((c, i) => K[s].set(c, [(i % row) * Q, bottom + Math.floor(i / row) * Q, Q, Q])); bottom += Math.ceil(KAN.length / row) * Q + 8; /* 갈래 사이를 띄운다: 멀리서 옆 갈래의 바탕색이 비친다 */ });
  INK.forEach((_, s) => { let x = 0; for (const c of s === 2 ? '0123456789-' : Object.keys(LW).sort()) { const w = Math.ceil(LW[c] * EM) + 4; if (x + w > NW) { x = 0; bottom += LH; } L[s].set(c, [x, bottom, w, LH]); x += w; } bottom += LH + 8; });
  let x = 0; for (const [n, w] of [['up', 76], ['side', 164], ['hex', 104], ['white', 20], ['blue', 20], ['navy', 20], ['ink', 20]]) { SH[n] = [x, bottom, w, 136]; x += w + 4; } bottom += 136; }
export const NAME_ROWS = bottom; // NY + NH를 넘으면 안 된다
/** 그림에 그린다. font: 글꼴 이름들 */
export function paintNames(g, font) {
  const box = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); }; g.save();
  const strip = M => { let a = 1e9, b = 0; for (const [, y, , h] of M.values()) { a = Math.min(a, y); b = Math.max(b, y + h); } return [a - 4, b + 4]; }; INK.forEach(([bg], s) => { for (const M of [K[s], L[s]]) { const [a, b] = strip(M); box(bg, 0, a, NW, b - a); } }); box(INK[1][0], 0, SH.up[1] - 4, SH.white[0] - 2, SH.up[3] + 8);
  INK.forEach(([bg, fg], s) => { g.textBaseline = 'middle'; g.textAlign = 'center'; g.font = `700 ${Q - 3}px ${font}`; for (const [c, [x, y, w, h]] of K[s]) { box(bg, x, y, w, h); g.fillStyle = fg; g.fillText(c, x + w / 2, y + h / 2 + 1, w - 1); } g.textBaseline = 'alphabetic'; g.font = `700 ${EM}px ${font}`; for (const [c, [x, y, w, h]] of L[s]) { box(bg, x, y, w, h); g.fillStyle = fg; g.fillText(c, x + w / 2, y + BASE, w - 2); } });
  { const [bg, fg] = INK3; box(bg, 0, Y3 - 4, NW, ROWS3 - Y3 + 8); g.textBaseline = 'middle'; g.textAlign = 'center'; g.font = `700 ${Q - 4}px ${font}`; g.fillStyle = fg; for (const [c, [x, y, w, h]] of K[3]) g.fillText(c, x + w / 2, y + h / 2 + 1, w - 2); }
  const B = INK[1][0], W = INK[1][1], poly = (o, P) => { g.fillStyle = W; g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(o[0] + x, o[1] + y) : g.moveTo(o[0] + x, o[1] + y))); g.closePath(); g.fill(); };
  for (const n in SH) box({ white: W, ink: INK[0][1], navy: INK[2][0] }[n] || B, ...SH[n]);
  poly(SH.up, [[27, 136], [27, 50], [4, 60], [38, 3], [72, 60], [49, 50], [49, 136]]); // 앞으로
  poly(SH.side, [[164, 57], [52, 57], [62, 34], [4, 68], [62, 102], [52, 79], [164, 79]]); // 왼쪽(오른쪽은 뒤집어 쓴다)
  { const o = SH.hex, H = (r, c) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; g[i ? 'lineTo' : 'moveTo'](o[0] + 52 + r * Math.cos(a), o[1] + 68 + r * Math.sin(a)); } g.closePath(); g.fill(); }; H(50, W); H(45, B); }
  g.restore();
}
/** 네모 조각 하나: 판의 가운데 c에서 오른쪽으로 x, 높이 z(가운데), 크기 w × h. flip 좌우 뒤집기 */
export function piece(SG, c, n, cell, x, z, w, h, off = 0.011, flip = false) { const r = [-n[1], n[0]], p = d => [c[0] + n[0] * off + r[0] * d, c[1] + n[1] * off + r[1] * d], a = p(x - w / 2), b = p(x + w / 2), [u, v, cw, ch] = cell, e = 0.5, s0 = flip ? u + cw - e : u + e, s1 = flip ? u + e : u + cw - e, k = SG.k || 0.21 /* SG.k: 안에서 불이 켜지는 판(지하철 입구) */; for (const [q, y, s, t] of [[a, z - h / 2, s0, v + ch - e], [b, z - h / 2, s1, v + ch - e], [b, z + h / 2, s1, v + e], [a, z - h / 2, s0, v + ch - e], [b, z + h / 2, s1, v + e], [a, z + h / 2, s0, v + e]]) SG.v(q, y, s, t, k); }
export const shape = n => SH[n];
/** 민 판: 칸 하나의 가운데 색만 */
export const plain = (SG, c, n, name, x, z, w, h, off) => { const [u, v, a, b] = SH[name]; piece(SG, c, n, [u + a / 2 - 1, v + b / 2 - 1, 2, 2], x, z, w, h, off); };
/** 한자 한 줄(가로). size 글자 크기(m), 폭이 maxW를 넘으면 좁힌다 */
export function kanji(SG, c, n, set, txt, x, z, size, maxW = 1e9, track = 1.06, off) { const T = [...txt], k = Math.min(1, maxW / (T.length * size * track)), w = size * k; T.forEach((ch, i) => { const q = K[set].get(ch); if (q) piece(SG, c, n, q, x + (i - (T.length - 1) / 2) * w * track, z, w, size, off); }); return T.length * w * track; }
/** 한자 세로 한 줄: z1 위 끝에서 아래로 */
export function kanjiDown(SG, c, n, set, txt, x, z1, size, step = size, off) { [...txt].forEach((ch, i) => { const q = K[set].get(ch); if (q) piece(SG, c, n, q, x, z1 - step * (i + 0.5), size, Math.min(size, step), off); }); }
/** 로마자·숫자 한 줄. em 글자 크기(m), z 큰 글자의 가운데 높이 */
export function latin(SG, c, n, set, txt, x, z, em, maxW = 1e9, off) { const T = [...txt], ad = ch => (ch === ' ' ? SPACE : LW[ch] ?? 0.5), W = T.reduce((s, ch) => s + ad(ch), 0) * em, k = Math.min(1, maxW / W); let q = x - (W * k) / 2; for (const ch of T) { const a = ad(ch) * em * k, cell = L[set].get(ch); if (cell) piece(SG, c, n, cell, q + a / 2, z - 0.36 * em + ((BASE - LH / 2) / EM) * em, (cell[2] / EM) * em * k, (LH / EM) * em, off); q += a; } return W * k; }
