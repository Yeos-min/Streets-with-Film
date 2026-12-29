// 방마다의 에어컨, 급탕기, 배관실 문, 아파트의 우편함 자리(2026-12-28, claude.ai의 Claude. 예오스가 하라고 한 날: 12-28 18:39). 창과 문을 아는 build.js가 벽을 다 그린 뒤에 부른다. 모양은 props/air90.js
// 땅에 놓는 실외기는 땅과 담을 알아야 해서 후보 자리만 적어 두고(st.air) lots/gear.js가 고른다.
// 규칙(근거: 조사/2026-12-28_벽의_설비.md)
//   ① 방 하나에 하나, 그 방 창의 옆에. 관은 그 방의 벽 구멍(바닥에서 2.1m: 실내기 밑이 바닥에서 1.8~2.1m, シャープ)에서 곧게 내려온다
//   ② 같은 층에 놓는 것이 보통 공사다(ダイキン): 1층은 땅, 위층은 발코니 바닥. 발코니가 없는 위층은 콘크리트면 벽에 받침을 달고, 나무 집(모르타르·사이딩)이면 땅까지 관을 내린다(ヤマダ電機: 모르타르·사이딩 벽에는 못 단다)
//   ③ 벽에 건 것 위아래로 또 걸지 않는다(예오스 2026-12-14: 아래에 있는데 위에 또 있어 부자연스럽다)
//   ④ 몫: 1999년에 세대당 2.06대, 있는 집 84%(전국소비실태조사). 창마다의 몫은 이 합에 맞게 Claude가 정했다
//   급탕기: 배기구의 밑이 바닥에서 1.8m, 창에서 옆으로 15cm(パロマ 설치 설명서). 부엌·욕실의 젖빛 유리창 옆에
import { lin, mulberry32 } from '../../../src/util.js'; import { CURB_H } from '../../roads/roadnet.js';
import { AC, HEAT, BOX, AC_C, TAPE_C, DUCT_C, HEAT_C, BOX_C } from '../../props/air90.js';
/** 벽을 마주 본 사람의 오른쪽이 변의 앞쪽이면 1 */
const side = e => (-e.n[1] * e.t[0] + e.n[0] * e.t[1] > 0 ? 1 : -1), WET = 1983;
export const pickC = (L, r) => { let v = r() * L.reduce((a, q) => a + q[1], 0); for (const q of L) if ((v -= q[1]) <= 0) return lin(q[0]); return lin(L[0][0]); };
/** 관의 축이 x일 때 실외기와 관이 덮는 벽의 구간 */
export const acSpan = (s, x) => (s > 0 ? [x - .9, x + .07] : [x - .07, x + .9]);
/** 실외기 하나와 관의 그리기 목록. at(x) 벽의 자리, x 관의 축, y 실외기의 바닥, yh 벽 구멍, u 벽이 보는 쪽, s 오른쪽, o { hung, duct, ac, pc } */
export function acParts(at, x, y, yh, u, s, o) {
  const p = at(x), y1 = y + AC.TOP, L = [{ n: o.hung ? 'acuH' : 'acu', p: at(x - s * AC.AX), y, u, s: 1, c: o.ac }, { n: 'pend', p, y, u, s: 1, c: o.duct ? TAPE1 : o.pc }], y2 = yh - (o.duct ? .115 : .12);
  L.push({ n: o.duct ? 'pcap' : 'ptop', p, y: yh, u, s: 1, c: o.pc }); if (y2 - y1 > .03) L.push({ n: o.duct ? 'pduct' : 'ptape', p, y: y1, u, s: 1, sy: y2 - y1, c: o.pc }); return L;
}
const TAPE1 = lin(TAPE_C[0][0]);

/** 급탕기. 에어컨보다 먼저 자리를 잡는다(창 옆의 빈 벽이 더 넓어야 한다) */
export function boilers(S, { occ, free }) {
  const { kind, yr, fh, b, F } = S, r = mulberry32((b.seed ^ 0x51be) >>> 0), wal = kind === 'walkup'; if (!(wal || kind === 'house' || kind === 'kanban' || kind === 'shoprc')) return psDoors(S, free, occ);
  const big = !wal && r() < (yr >= 1988 ? .8 : .45), k = big ? [1, 1, 1] : [.75, .87, .72], W = HEAT.W * k[0] / 2, H = HEAT.H * k[1], col = pickC(HEAT_C, r), W1 = S.wins.filter(w => w.fr && w.c - w.a < 1.9);
  const spot = (e, x, y, low) => free(S, e, x - W - .03, x + W + .03, y - .04, y + H + .05) && free(S, e, x - W, x + W, low, y); // low: 관이 내려가는 데까지 창이 없어야 한다
  const put = (e, x, y, low) => { const p = S.B.pt(e, x, 0); occ(S, e, x - W - .02, x + W + .02, low, y + H + .03); S.gear.push({ n: 'heat', p, y, u: e.n, S: k, s: 1, c: col }); if (low <= CURB_H + .01) S.gear.push({ n: big ? 'hpipe' : 'hpipe3', p, y: low - .02, u: e.n, S: [k[0], y - low + .02, k[2]], s: 1 }); else S.gear.push({ n: 'hbend', p, y, u: e.n, S: [k[0], 1, k[2]], s: 1 }); };
  const beside = (w, y, low, far) => { let m = null; for (let j = 0; j <= far; j++) for (const d of [1, -1]) { const x = d > 0 ? w.c + .16 + W + j * .1 : w.a - .16 - W - j * .1, sc = j * .1 + (w.e.i === (b.front || 0) && !wal ? .8 : 0); if ((!m || sc < m.sc) && spot(w.e, x, y, low)) m = { sc, e: w.e, x }; } return m; };
  if (wal) { const p = yr >= WET ? .85 : .35; for (const w of W1) { if (r() > p) continue; const f = Math.floor((w.y0 + .3) / fh), y0 = f ? f * fh : CURB_H, y = y0 + 1.8 - HEAT.EX * k[1], low = f ? y - .3 : CURB_H, m = beside(w, y, low, 7); if (m) put(m.e, m.x, y, low); } return; }
  if (r() > (yr >= WET ? .9 : .5)) return; const y = CURB_H + 1.8 - HEAT.EX * k[1]; let m = null; for (const w of W1) if (w.y0 < fh * .8) { const q = beside(w, y, CURB_H, 10); if (q && (!m || q.sc < m.sc)) m = q; }
  if (!m) for (const e of S.edges) { if (e.i === (b.front || 0) || !e.open || e.len < 1.2) continue; for (let x = W + .2; x < e.len - W - .2 && !m; x += .2) { const z = side(e) > 0 === (e.i === 1) ? e.len - x : x; if (spot(e, z, y, CURB_H)) m = { e, x: z }; } if (m) break; } // 욕실 창이 안 보이면 드러난 옆벽·뒷벽
  if (m) put(m.e, m.x, y, CURB_H);
}
/** 맨션 복도의 배관실 문: 이웃한 두 집의 현관 사이(1983년쯤부터. 그 앞은 계량기가 벽에 나와 있다) */
function psDoors(S, free, occ) {
  if (S.yr < WET || !(S.kind === 'corpo' || S.kind === 'mansion' || S.kind === 'slim')) return; const G = new Map(); for (const q of S.flats) { const y = Math.round(q.y * 10); let g = G.get(q.e); if (!g) G.set(q.e, (g = new Map())); g.has(y) ? g.get(y).push(q) : g.set(y, [q]); }
  for (const g of G.values()) for (const L of g.values()) { L.sort((p, q) => p.a - q.a); for (let i = 0; i + 1 < L.length; i++) { const w = L[i + 1].a - L[i].c, x = (L[i].c + L[i + 1].a) / 2, y = L[i].y - .08; if (w < .63 || w > 1.15 || !free(S, L[i].e, x - .305, x + .305, y + .06, y + 2.0)) continue; occ(S, L[i].e, x - .305, x + .305, y, y + 2.02); S.gear.push({ n: 'psd', p: S.B.pt(L[i].e, x, 0), y, u: L[i].e.n, s: 1, c: L[i].col }); } }
}

/** 방마다의 에어컨 */
export function airs(S, { occ, free }) {
  const { kind, yr, fh, b, o, st } = S, r = mulberry32((b.seed ^ 0x3ac1) >>> 0), wood = kind === 'house' || kind === 'walkup', apt = kind === 'corpo' || kind === 'mansion' || kind === 'slim'; if (!wood && !apt && kind !== 'kanban' && kind !== 'shoprc') return;
  const dp = yr >= 1990 ? .45 : .2, look = () => { const duct = r() < dp; return { duct, ac: pickC(AC_C, r), pc: pickC(duct ? DUCT_C : TAPE_C, r) }; }, hung = [], wins = e => S.wins.filter(w => w.e === e);
  /** 실외기가 벽의 [x0, x1] × [y0, y1]을 가려도 되나: 창을 가린 폭(문이나 다른 물건이면 -1) */
  const veil = (e, x0, x1, y0, y1) => { let v = 0; for (const h of o.cuts.get(e) || []) { if (h.a >= x1 || h.c <= x0 || h.low >= y1 || h.high <= y0) continue; if (!wins(e).some(w => Math.abs(w.a - h.a) < .02 && Math.abs(w.c - h.c) < .02)) return -1; v += Math.min(x1, h.c) - Math.max(x0, h.a); } for (const q of S.occ.get(e) || []) if (!q[4] && q[0] < x1 && q[1] > x0 && q[2] < y1 && q[3] > y0) return -1; return v; };
  const strip = (e, x, y0, y1) => free(S, e, x - .055, x + .055, y0, y1);
  /** 발코니(또는 복도) 바닥에. near: 가까웠으면 하는 자리 */
  const onDeck = (d, near, yb, lim) => { const e = d.e, s = side(e), y = d.y, yh = yb + 2.1; let m = null; for (let x = d.a + .1; x < d.c - .08; x += .07) { const [x0, x1] = acSpan(s, x); if (x0 < d.a + .04 || x1 > d.c - .03 || !strip(e, x, y + .55, yh + .09)) continue; const v = veil(e, x0, x1, y + .02, y + .66); if (v < 0 || v > lim) continue; const sc = Math.abs((x0 + x1) / 2 - near) * .5 + v * 1.4; if (!m || sc < m.sc) m = { sc, x, x0, x1 }; } if (!m) return false;
    occ(S, e, m.x0, m.x1, y, y + .64); occ(S, e, m.x - .055, m.x + .055, y + .5, yh + .08); S.gear.push(...acParts(x => S.B.pt(e, x, 0), m.x, y, yh, e.n, s, look())); st.airN[1]++; return true; };
  /** 벽에 받침을 달아. 위아래로 겹치지 않게 */
  const onWall = (e, near, yb) => { const s = side(e), y = yb + .04, yh = yb + 2.1; let m = null; for (let x = .12; x < e.len - .1; x += .07) { const [x0, x1] = acSpan(s, x); if (Math.abs((x0 + x1) / 2 - near) > 1.8 || !strip(e, x, y + .55, yh + .09) || !free(S, e, x0, x1, y - .36, y + .62) || hung.some(h => h.i === e.i && h.x0 < x1 + .15 && h.x1 > x0 - .15)) continue; const sc = Math.abs((x0 + x1) / 2 - near); if (!m || sc < m.sc) m = { sc, x, x0, x1 }; } if (!m) return false;
    hung.push({ i: e.i, x0: m.x0, x1: m.x1 }); occ(S, e, m.x0, m.x1, y - .36, y + .62); occ(S, e, m.x - .055, m.x + .055, y + .5, yh + .08); S.gear.push(...acParts(x => S.B.pt(e, x, 0), m.x, y, yh, e.n, s, { ...look(), hung: true })); st.airN[2]++; return true; };
  /** 땅에: 창에서 가까운 후보를 열까지 */
  const onGround = (w, yh) => { const e = w.e, s = side(e), mid = (w.a + w.c) / 2, L = []; for (let x = Math.max(.12, w.a - 1.4); x < Math.min(e.len - .1, w.c + 1.8); x += .08) { const [x0, x1] = acSpan(s, x); if (x0 < -.02 || x1 > e.len + .02 || !strip(e, x, CURB_H + .55, yh + .09)) continue; const v = veil(e, x0, x1, CURB_H, CURB_H + .66); if (v < 0 || v > .4) continue; L.push({ x, sc: Math.max(0, w.a - x, x - w.c) * .7 + Math.abs((x0 + x1) / 2 - mid) * .1 + v * 2 }); }
    L.sort((p, q) => p.sc - q.sc); const X = []; for (const q of L) if (X.length < 10 && X.every(x => Math.abs(x - q.x) > .15)) X.push(q.x); if (X.length) (st.air ||= []).push({ e, s, X, yh, ...look() }); };
  const deckOf = (e, y, x) => S.decks.find(d => d.e === e && Math.abs(d.y - y) < .35 && x > d.a - .1 && x < d.c + .1), flo = w => Math.floor((w.y0 + .3) / fh); st.airN = [0, 0, 0];
  // 앞면 설계(design.js)가 부탁한 자리: 맨션의 집마다, 가게 딸린 집의 위층. 발코니가 있으면 그 바닥, 없으면 벽
  for (const q of S.acReq) { const d = deckOf(q.e, q.y, q.x) || S.decks.find(v => v.e === q.e && !v.corr && Math.abs(v.y - q.y) < .35); if (d) onDeck(d, q.x, q.y, .9); else onWall(q.e, q.x, q.y); }
  if (apt) { for (const w of S.wins) { if (w.fr) continue; const d = deckOf(w.e, flo(w) * fh, (w.a + w.c) / 2); if (!d || (!d.back && !d.corr)) continue; if (r() < (d.corr ? .3 : .45)) onDeck(d, (w.a + w.c) / 2, flo(w) * fh, d.corr ? 0 : .9); } return; } // 뒤쪽 발코니의 방, 복도 쪽 방(창 밑의 복도 바닥)
  if (!wood) return;
  const got = [], ok = w => { const p = S.B.pt(w.e, (w.a + w.c) / 2, 0), f = flo(w); return got.every(g => g.f !== f || Math.hypot(g.p[0] - p[0], g.p[1] - p[1]) > 2.6) ? { p, f } : null; }; // 모퉁이 방의 두 창은 한 방이다
  const L = S.wins.filter(w => !w.fr && w.c - w.a > .9).sort((p, q) => flo(p) - flo(q) || (q.c - q.a) - (p.c - p.a)); let first = true;
  for (const w of L) { const f = flo(w), z = r(), live = first && !f; first = false; if (z > (kind === 'walkup' ? .55 : live ? .62 : f ? .25 : .15)) continue; const g = ok(w); if (!g) continue; got.push(g); const d = f && deckOf(w.e, f * fh, (w.a + w.c) / 2); if (d && !d.corr) onDeck(d, (w.a + w.c) / 2, f * fh, .9); else onGround(w, f ? f * fh + 2.1 : 2.42); }
}

/** 목조 아파트의 우편함: 집 수만큼 모아서 1층 앞벽이나 계단 쪽 옆벽에. 3층부터의 맨션은 현관 안에 있다(우편법 43조) */
export function boxes(S, { occ, free }) {
  const { kind, b, F } = S; if (kind !== 'walkup') return; const r = mulberry32((b.seed ^ 0x2f0b) >>> 0); if (r() > .7) return; const E0 = S.edges.find(e => e.i === (b.front || 0)), n = Math.max(2, Math.round(E0.len / 3)) * F, wk = S.d.walk, c = pickC(BOX_C.filter((_, i) => i !== 1), r); let m = null;
  for (const rows of [2, 3]) { const cols = Math.ceil(n / rows), W = cols * BOX.W, H = rows * (BOX.H + .012), y = CURB_H + (rows > 2 ? .7 : .95); for (const e of S.edges) { if (e.i !== E0.i && !(e.open && (e.i === (wk && wk.left ? b.E?.L ?? 3 : b.E?.R ?? 1)))) continue; for (let x = .15; x + W < e.len - .15; x += .12) { const sc = (e === E0 ? Math.min(x, e.len - x - W) * .5 : .8 + x * .3) + (rows > 2 ? 1 : 0); if ((m && sc >= m.sc) || !free(S, e, x - .05, x + W + .05, y - .05, y + H + .05)) continue; m = { sc, e, x, y, cols, rows, W, H }; } } }
  if (!m) return; occ(S, m.e, m.x, m.x + m.W, m.y, m.y + m.H); for (let i = 0; i < n; i++) S.gear.push({ n: 'mbox', p: S.B.pt(m.e, m.x + (i % m.cols + .5) * BOX.W, 0), y: m.y + (m.rows - 1 - Math.floor(i / m.cols)) * (BOX.H + .012), u: m.e.n, s: 1, c });
}
