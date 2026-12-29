// 선로(2단계 3-2a, 2026-12-15. 예오스: 모양은 자리를 알아볼 만큼만, 제대로는 4단계).
// citygen.js의 district가 넘기는 spec.rails(4m마다 [x, y, 높이, t]와 밑이 비는 구간 gaps)로 구획 것만 그린다.
//   땅 위(높이 0.6m 아래): 자갈 띠(폭 11m, 두께 0.35m). 길이 건너는 자리('road')는 비운다(건널목 판은 4단계).
//   둑(0.6m ~ 6.5m): 옹벽으로 선 상자(폭 11m, 땅에서 선로 높이까지). 밑으로 길이 지나는 자리('span')와 물 위('water')는 상자 대신 다리 판.
//   고가(6.5m 위): 다리 판(두께 1.2m)과 기둥(17m마다, 폭 7m × 1.2m). 기둥은 길·물 위에는 세우지 않는다.
// 「선로 겉모습 최소판」(2026-12-15. 예오스: 선로 띠 바닥을 자갈로, 복선 레일과 침목 반복, 띠 가장자리에 단순 철망 울타리 1.5m 안팎, 둑·고가도 같은 바닥, 건널목은 울타리를 끊고 바닥을 길로):
//   자갈 띠·둑·다리 판의 윗면을 바닥 재질의 선로 자갈(fx/floor.js 15. 빈터·월극 주차장 자갈 12와 같은 무늬에 웅덩이·물결이 없다)로 그린다(선로 띠 블록의 밑판도 같은 자갈. lots/ground.js).
//   복선: 궤도 가운데 ±1.9m(궤도 사이 3.8m), 궤간 1,067mm. 침목(콘크리트 2.0 × 0.2 × 0.14m)을 0.6m마다, 레일(폭 7cm, 높이 15cm)을 그 위에. 건널목('road')에서는 레일만 길 바닥에 묻힌 듯 4cm 내민다.
//   울타리: 선로 띠 가장자리(가운데 ±BAND.half(5m. 처음 7.5m), 뒤가 선로인 필지의 뒤 변)의 땅 위에 기둥 2.5m마다(높이 1.5m) + 위 파이프 + 가로 철선 다섯 줄. 길이 건너거나 밑으로 지나는 자리와 물 위는 끊는다.
// 「선로 겉모습 2차」(2026-12-15. 예오스): 궤도마다 자갈을 0.3m 사다리꼴(윗변 2.5m, 밑변 3.7m)로 돋우고(도상) 침목을 반쯤 묻는다(건널목 앞뒤 1.5m에서 낮춘다).
//   둑·고가 위 양옆에 콘크리트 방음벽(두께 0.2m, 고가 2.0m, 둑과 길 위 다리 판 1.2m, 노출 콘크리트 무늬), 철교(물 위)는 난간(1.1m, 기둥 2m마다).
//   먼 구획(far)에서는 레일·침목·울타리를 그리지 않는다. 전차선·건널목 판·차단기·승강장은 없다(4단계·3-2b). 수치와 색은 Claude가 정했다.
// 「묶음 4: 깎은 선로」(2026-12-20, 예오스: 깎음(掘割) 구간은 양옆 옹벽, 선로 옆 필지는 옹벽 위 울타리에 뒤를 붙인다. 지나는 길은 평지 그대로 다리, 골목은 육교(footbridge.js 재사용)):
//   선로 높이가 땅 밑이면(0보다 낮으면) 자갈 띠를 그만큼 내리고, 띠 가장자리 안쪽(CUT.th)에 콘크리트 옹벽을 세운다(바닥에서 땅 위 CUT.cap까지. 물 빼는 구멍 두 줄). 울타리는 그 옹벽 위에 선다.
//   길이 건너는 자리('over')에서는 선로와 옹벽이 다리 밑으로 이어진다(옹벽은 길 바닥 밑까지). 다리: 길 바닥 밑에 판(CUT.slab) + 길 방향 들보(CUT.beam) + 양옆 턱과 난간(육교의 난간. deckRail). 골목(사람만)은 육교의 다리 부분(drawFootSpan).
//   먼 구획에서는 난간을 그리지 않는다. 수치와 색은 Claude가 정했다.
import { timed, FIX } from '../life.js';
import { lin } from '../../src/util.js';
import { CURB_H, CLS } from './roadnet.js';
import { deckRail, drawFootSpan, brCol } from './footbridge.js';
import { BAND, cutDepth } from './railsplit.js';
import { gateAt } from '../cars/trains.js'; import { axis } from './floors.js'; import { edgeLine, roadAt } from '../city/world/railcross.js';
import { PR, beam, riverPier, frameRow } from './piers.js'; import { railBridges, spreadAt, brAt, buildRailBridge } from './railbridge.js'; import { xferSpan } from './stationxfer.js'; import { stationParts, trackPlan, onPlat, inHall, hallSpan, wayHoles, hallFloor, STN } from './station.js'; // 선로 띠 반폭(울타리·둑 윗면·고가 판·방음벽이 다 이 폭)

const W3 = (p, y) => [p[0], y, -p[1]];
let HALF = BAND.half; // 새 도시는 선로 수마다 띠 폭이 다르다(useRail)
const DECK = 1.2, BAL = 0.35, PIER = 17, COL = { bal: lin('#575350'), wall: lin('#8b8882'), deck: lin('#93918b'), pier: lin('#86847e'), sleeper: lin('#8a877f'), wood: lin('#5a4c40'), rail: lin('#50423a'), head: lin('#8c9091'), fence: lin('#6c716f'), snd: lin('#9a978f'), cutw: lin('#8f8c85'), hole: lin('#2a2a2b'), yel: lin('#d9b21a'), blk: lin('#1d1d1f'), lamp: lin('#7a1410'), plate: lin('#5d5a55'), mach: lin('#c9c6bd'), bol: lin('#e3e1da') };
// 건널목 꾸밈(XG): 경보기 기둥 높이, 선로 가운데에서의 거리, 가위표·등 자리, 차단기 몸통·막대, 차막이 기둥. 수치는 Claude가 정했다
export const XG = { at: 6.0, pole: 3.4, buck: 2.95, lamps: 2.35, gate: { at: 0.45, box: [0.45, 0.35, 1.05], arm: 0.09 }, bol: { at: 4.8, h: 0.9, r: 0.08, off: 1.85 } };
// 궤도(TRK)·울타리(FEN). 자갈 바닥은 floor 12
export const TRK = { at: [-1.9, 1.9], gauge: 1.067, sl: { L: 2.0, w: 0.2, th: 0.14, gap: 0.6, sink: 0.05 }, rail: { w: 0.07, h: 0.15 }, xing: 0.04, bed: { h: 0.3, top: 1.25, bot: 1.85, taper: 1.5 } }, SND = { v: 2.0, b: 1.2, th: 0.2, rail: 1.1 }, FEN = { off: BAND.half, post: 2.5, h: 1.5, wires: [0.25, 0.5, 0.75, 1.0, 1.25] };
export const CUT = { th: 0.3, cap: 0.3, slab: 0.45, beam: 1.0, curb: 0.1, weep: [0.5, 2.6] }; // 묶음 4: 옹벽 두께·땅 위로 솟은 높이, 다리 판 두께·들보 밑(길 바닥에서), 다리 가장자리 턱, 물 빼는 구멍 높이(바닥에서)
const GRAVEL = h => [[15, 0, 0, 99], [0, 0, 0, 40]]; // 바닥 15: 선로 자갈(fx/floor.js, 웅덩이·물결 없음)

/** 길 path가 선로 띠의 왼쪽(1)·오른쪽(-1) 가장자리를 지나는 선로 자리 { 1: [t0, t1], -1: … }(2026-12-26). 굽거나 비스듬한 길은 양옆에서 자리가 다르다 */
function sideGaps(P, path, H) {
  const { at, side } = axis(P), T0 = P[0][3], T1 = P[P.length - 1][3], prj = p => { let t = (T0 + T1) / 2, o = 0, b = 1e9; for (const q of P) { const d = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2; if (d < b) { b = d; t = q[3]; } } for (let k = 0; k < 3; k++) { const q = at(Math.max(T0, Math.min(T1, t))), s = side(q), x = p[0] - q.p[0], y = p[1] - q.p[1]; t = Math.max(T0, Math.min(T1, t)) + x * q.u[0] + y * q.u[1]; o = x * s[0] + y * s[1]; } return [t, o]; }, R = {};
  const E = [1, -1].map(g => edgeLine(path, g, 0.17).map(prj)); for (const sg of [1, -1]) { const X = []; for (const L of E) for (let k = 0; k + 1 < L.length; k++) { const [t0, o0] = L[k], [t1, o1] = L[k + 1], z = sg * H; if ((o0 - z) * (o1 - z) <= 0 && o0 !== o1) X.push(t0 + ((t1 - t0) * (z - o0)) / (o1 - o0)); } if (X.length < 2) return null; R[sg] = [Math.min(...X) - 0.12, Math.max(...X) + 0.12]; }
  return R;
}
/** 새 도시의 선로(city/world/worldgen.js railsOf: 절대 높이)를 여기서 쓰는 꼴로: 높이는 땅(G)에서 잰 값, 건너는 자리 이름은 옛 도시와 같게, 강 위는 'water' (2026-12-23. 땅 높이를 두 번 더해서 선로가 수십 m 떠 있었다) */
export function worldRail(r, G, w) {
  const pts = r.pts.map(q => [q[0], q[1], q[2] - G(q[0], q[1]), q[3]]), K = { xing: 'road', under: 'span', low: 'span', foot: 'span', over: 'over' }, gaps = r.gaps.map(g => { const hw = g[3] ? g[3].w / 2 : (g[1] - g[0]) / 2 - 1; const sd = g[3]?.path ? sideGaps(pts, g[3].path, r.half - 0.2) : null; return [g[0], g[1], K[g[2]] || 'span', { q: g[2] === 'over' && sd ? 0 : g[3]?.q || 0, path: g[3]?.path || null, sd, k: g[2], cls: hw >= 6.5 ? 'A' : hw >= 4.5 ? 'B' : hw >= 2.75 ? 'C' : 'D', hw, foot: g[2] === 'foot', tc: g[3]?.tc ?? (g[0] + g[1]) / 2 }]; });
  if (r.br) { for (const b of r.br) if (b.b > pts[0][3] && b.a < pts[pts.length - 1][3]) gaps.push([b.a, b.b, 'water']); } else { let on = null; for (const q of pts) { const v = w.overRiver(q[0], q[1]); if (v && on === null) on = q[3]; if (!v && on !== null) { gaps.push([on - 0.1, q[3] - 0.1, 'water']); on = null; } } if (on !== null) gaps.push([on - 0.1, pts[pts.length - 1][3] + 1, 'water']); }
  // 건너는 자리·개찰의 끝에 점을 하나씩 더 넣는다(2026-12-24): 4m 점에 맞춰 끊겨서 둑이 길 위로 2m까지 나오거나 모자랐다
  const cut = []; for (const g of gaps) cut.push(g[0], g[1]); for (const b of r.br || []) if (!b.off) for (const q of b.S) cut.push(q.b); for (const q of r.sta || []) if (q.hall && q.hall.t === 'U') cut.push(q.hall.s + q.hall.sg * q.hall.L, ...(q.hall.side ? [q.hall.s] : [])); cut.sort((a, b) => a - b); const N = []; let k = 0; for (let i = 0; i < r.pts.length; i++) { N.push(pts[i]); if (i + 1 >= r.pts.length) break; const a = r.pts[i], b = r.pts[i + 1]; while (k < cut.length && cut[k] <= a[3] + 0.05) k++; for (; k < cut.length && cut[k] < b[3] - 0.05; k++) { const f = (cut[k] - a[3]) / (b[3] - a[3]); if (cut[k] - N[N.length - 1][3] < 0.05) continue; const x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f; N.push([x, y, a[2] + (b[2] - a[2]) * f - G(x, y), cut[k]]); } }
  // 건널목 둘레(2026-12-28): 살짝 깎인 선로는 땅을 따라가게 해 두었는데(cutDepth), 건널목은 선로의 진짜 높이에 있어서 앞뒤 20m에서 레일이 60cm까지 솟았다 내려왔다. 건널목에서 44m까지 서서히 진짜 높이로
  const X9 = gaps.filter(g => g[2] === 'road'); if (X9.length) for (const q of N) { if (!(q[2] < 0)) continue; let d = 1e9; for (const g of X9) d = Math.min(d, q[3] < g[0] ? g[0] - q[3] : q[3] > g[1] ? q[3] - g[1] : 0); const t = Math.max(0, Math.min(1, (d - 14) / 30)), w = 1 - t * t * (3 - 2 * t); if (!w) continue; const e = cutDepth(q[2]), v = e + (q[2] - e) * w; q[2] = v <= -3 ? v : v / 1.25 - 0.6; }
  return { ...r, pts: N, gaps, world: true }; }
const AT0 = [-1.9, 1.9], FEN0 = BAND.half;
const near9 = (P, p) => { let b = 1e9, t = P[0][3]; for (const q of P) { const d = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2; if (d < b) { b = d; t = q[3]; } } return t; }; // 점에 가장 가까운 자리
const useRail = r => { if (!r.world) { HALF = BAND.half; FEN.off = FEN0; TRK.at = AT0; return; } HALF = r.half - 0.2; FEN.off = HALF; TRK.at = Array.from({ length: r.tr }, (_, i) => (i - (r.tr - 1) / 2) * Math.min(3.8, (2 * HALF - 3) / Math.max(1, r.tr - 1 || 1))); if (r.tr === 1) TRK.at = [0]; };
/** 선로 수가 바뀌는 자리에서 나눈 두 토막에 걸친 건널목·다리는 가운데가 든 쪽만 그린다 */
const mine = (r, x) => !r.world || !(x.tc < r.pts[0][3] || x.tc >= r.pts[r.pts.length - 1][3]);
/** 늘어난 궤도가 갈라져 나오는 자리(2026-12-25. citydata.js tp): 구간의 좁은 끝에서는 바깥 궤도가 안쪽 궤도에 붙어 있다가 매끈하게 제자리로 간다 */
const baseAt = (r, t) => { const T = TRK.at, N = T.length; if (!r.tp) return T; for (const q of r.tp) { if (t < q.a - 0.01 || t > q.b + 0.01 || N !== Math.max(q.n0, q.n1)) continue; const n = Math.min(q.n0, q.n1), d = N > 1 ? T[1] - T[0] : 0; let k = (t - q.a) / (q.b - q.a); if (q.n1 < q.n0) k = 1 - k; const e = k * k * (3 - 2 * k); return T.map((o, i) => { const j = Math.max(0, Math.min(n - 1, i - (N - n) / 2)), z = (j - (n - 1) / 2) * d; return z + (o - z) * e; }); } return T; };
/** 자리 t에서 궤도들의 옆 자리: 역에서는 승강장에 맞춰 벌어지거나 모인다(roads/station.js trackPlan). 승강장 끝에서 70m에 걸쳐 옮긴다 */
const trkAt = (r, t) => spreadAt(r, t, trk0(r, t), HALF), trk0 = (r, t) => { if (!r.sta || !r.sta.length) return baseAt(r, t); let b = null, w = 0; for (const q of r.sta) { const d = t < q.ps[0] ? q.ps[0] - t + 75 : t > q.ps[1] ? t - q.ps[1] + 75 : 0 /* 승강장이 있는 데까지는 벌어진 채로(2026-12-29: 역 가운데에서 재서 종점의 끝 30m에서 궤도가 승강장을 파고들었다) */, k = d < 80 ? 1 : d > 150 ? 0 : (150 - d) / 70; if (k > w) { w = k; b = q; } } if (!b) return baseAt(r, t); const S = trackPlan(r, b, HALF).at, e = w * w * (3 - 2 * w); return baseAt(r, t).map((o, i) => o + (S[i] - o) * e); };
/** 비스듬히 건너는 길에서 둑·판의 끝을 길에 나란하게: 자리 t에서 옆으로 1m 갈 때 선로 쪽으로 밀리는 양(2026-12-24. 전에는 선로에 직각으로 끊어서 둑 모서리가 길 위로 나왔다) */
const skewAt = (r, t) => { if (!r.world) return 0; let b = 0, w = 0; for (const g of r.gaps) { const q = g[3]?.q; if (!q) continue; const D = 2 * HALF * Math.abs(q) + 2, d = t < g[0] ? g[0] - t : t > g[1] ? t - g[1] : 0; let k = 1 - d / D; for (const z of r.sta || []) { const h = z.hall; if (!h || !h.side) continue; const e = h.s + h.sg * h.L, ha = Math.min(h.s, e), hb = Math.max(h.s, e), dh = t < g[0] && hb <= g[0] ? t - hb : t > g[1] && ha >= g[1] ? ha - t : null; if (dh !== null) k = Math.min(k, Math.max(0, dh) / (Math.max(0, dh) + d || 1)); } /* 광장·옆길에서 들어오는 홀(선로에 직각)과 비스듬한 길 사이: 홀 쪽 끝은 직각, 길 쪽 끝은 길에 나란하게 부채꼴로 편다(2026-12-27, 찍은 화면에서: 大川에서 둑의 비스듬한 끝이 역 입구를 막았다) */ if (k > w) { w = k; b = q * k; } } return b; };
/** 새 도시: 건널목 앞뒤 22m에서 자갈과 레일이 길 바닥까지 부드럽게 내려간다(2026-12-24, 열차를 올리며. 전에는 1.5m에 뚝 떨어졌다). 0 건널목 ~ 1 제 높이 */
const dipK = (r, t) => { if (!r.world) return 1; let d = 1e9; for (const g of r.gaps) if (g[2] === 'road') d = Math.min(d, t < g[0] ? g[0] - t : t > g[1] ? t - g[1] : 0); const k = Math.min(1, d / 22); return k * k * (3 - 2 * k); };
/** 자리 t의 g 쪽(왼쪽 +1)에 넓은 승강장이 붙어 있나(city/world/stationyard.js) → [g, s0, s1, 가운데 사이, 다리를 이 노선이 그리나] */
const openAt = (r, g, t, m = 0) => { for (const q of r.sta || []) for (const v of q.open || []) if (v[0] === g && t > v[1] - m && t < v[2] + m) return v; return null; };
/** c = district.js의 구간 공유 객체(B, G, own, spec, far). 그린 선로 토막 수를 돌려준다 */
export function railBody(c) {
  const { B, F, G, spec, far } = c, own = spec.own, gnd = 0.6, via = 6.5; let n = 0;
  const fn0 = B.fn, dy0 = B.dy; B.fn = null; B.dy = 0; // 높이를 그대로 쓴다(땅을 따라가지 않는다)
  const box = (a, b, ua, ub, y0, y1, col, capA, capB) => { // a→b 토막, 양옆 ±HALF. ua·ub: a·b 자리의 옆 방향(이어지는 토막과 틈이 안 나게)
    const al = [a[0] + ua[0] * HALF, a[1] + ua[1] * HALF], ar = [a[0] - ua[0] * HALF, a[1] - ua[1] * HALF], bl = [b[0] + ub[0] * HALF, b[1] + ub[1] * HALF], br = [b[0] - ub[0] * HALF, b[1] - ub[1] * HALF];
    if (F) { const v = (p, y) => [p[0], p[1], y, ...GRAVEL()]; F.quad(v(al, y1[0]), v(ar, y1[0]), v(br, y1[1]), v(bl, y1[1])); } else B.quad(W3(al, y1[0]), W3(ar, y1[0]), W3(br, y1[1]), W3(bl, y1[1]), col); // 윗면: 자갈 바닥(겉모습 최소판)
    B.quad(W3(ar, y0[0]), W3(br, y0[1]), W3(br, y1[1]), W3(ar, y1[0]), col); B.quad(W3(bl, y0[1]), W3(al, y0[0]), W3(al, y1[0]), W3(bl, y1[1]), col); // 옆면
    if (y0[0] > -9) B.quad(W3(al, y0[0]), W3(bl, y0[1]), W3(br, y0[1]), W3(ar, y0[0]), col); // 밑면(다리 판)
    if (capA) B.quad(W3(al, y0[0]), W3(ar, y0[0]), W3(ar, y1[0]), W3(al, y1[0]), col); if (capB) B.quad(W3(br, y0[1]), W3(bl, y0[1]), W3(bl, y1[1]), W3(br, y1[1]), col);
  };
  /** 계단이 지나는 데를 뚫은 고가 판 한 토막(roads/stationway.js): 구멍 [s0, s1, 옆 가운데, 반폭] 양옆 두 쪽으로 */
  const holed = (a, b, ua, ub, z0, z1, za, zb, H) => { const V = (t, o, top) => { const f = (t - a[3]) / (b[3] - a[3]), u = [ua[0] + (ub[0] - ua[0]) * f, ua[1] + (ub[1] - ua[1]) * f]; return [[a[0] + (b[0] - a[0]) * f + u[0] * o, a[1] + (b[1] - a[1]) * f + u[1] * o], top ? za + (zb - za) * f : z0 + (z1 - z0) * f]; }, cs = [a[3], ...[H[0], H[1]].filter(t => t > a[3] + 0.01 && t < b[3] - 0.01), b[3]];
    for (let k = 0; k + 1 < cs.length; k++) { const t0 = cs[k], t1 = cs[k + 1], m = (t0 + t1) / 2, L = m > H[0] && m < H[1] ? [[H[2] + H[3], HALF], [-HALF, H[2] - H[3]]] : [[-HALF, HALF]]; for (const [o0, o1] of L) { const tp = [V(t0, o1, 1), V(t0, o0, 1), V(t1, o0, 1), V(t1, o1, 1)], bt = [V(t0, o1, 0), V(t1, o1, 0), V(t1, o0, 0), V(t0, o0, 0)]; if (F) F.quad(...tp.map(([p, y]) => [p[0], p[1], y, ...GRAVEL()])); else B.quad(...tp.map(([p, y]) => W3(p, y)), COL.deck); B.quad(...bt.map(([p, y]) => W3(p, y)), COL.deck); }
      for (const g of [1, -1]) { const q = [V(t0, g * HALF, 0), V(t1, g * HALF, 0), V(t1, g * HALF, 1), V(t0, g * HALF, 1)].map(([p, y]) => W3(p, y)); if (g < 0) B.quad(...q, COL.deck); else B.quad(q[1], q[0], q[3], q[2], COL.deck); } } };
  const RY = [...(spec.rails || []), ...(spec.yards || [])]; // yards: 나란한 고가 사이의 넓은 승강장(roads/wideplat.js). 판과 기둥은 선로와 같다
  for (const r of RY) {
    useRail(r); const P = r.pts, WH = r.world ? wayHoles(r, HALF) : [], gapAt = t => { for (const g of r.gaps) if (t > g[0] && t < g[1]) return g[2]; return null; };
    const side = i => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; };
    const kind = (z, g) => (g === 'span' || g === 'water' ? 'deck' : g === 'road' && z < gnd ? 'none' : z < gnd ? 'bal' : z < via ? 'fill' : 'deck');
    const kindAt = i => { const a = P[i], b = P[i + 1], t = (a[3] + b[3]) / 2, z = (a[2] + b[2]) / 2; if (brAt(r, t)) return 'none'; /* 개상식 철교: railbridge.js가 그린다 */ const k = kind(z, gapAt(t)); return k === 'fill' && inHall(r, t) ? 'deck' : k; };
    for (let i = 0; i + 1 < P.length; i++) {
      const a = P[i], b = P[i + 1], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (!own(m)) continue;
      const tm = (a[3] + b[3]) / 2, g = gapAt(tm), k = kindAt(i); if (k === 'none') continue;
      const ga = g === 'water' && !r.world ? -2.5 : G(a[0], a[1]), gb = g === 'water' && !r.world ? -2.5 : G(b[0], b[1]), sk = j => { const s = side(j), q = skewAt(r, P[j][3]); return q ? [s[0] + s[1] * q, s[1] - s[0] * q] : s; }, ua = sk(i), ub = sk(i + 1), za = ga + a[2], zb = gb + b[2]; n++;
      const eA = !i && r.ends?.some(z => z.sg < 0), eB = i + 2 === P.length && r.ends?.some(z => z.sg > 0), prev = i > 0 ? kindAt(i - 1) : eA ? 'none' : k, next = i + 2 < P.length ? kindAt(i + 1) : eB ? 'none' : k; /* 선로가 끝나는 단면은 막는다 */
      if (k === 'bal') { const da = cutDepth(a[2]), db = cutDepth(b[2]); box(a, b, ua, ub, [ga + da - 0.05, gb + db - 0.05], [ga + da + BAL * dipK(r, a[3]), gb + db + BAL * dipK(r, b[3])], COL.bal, prev !== 'bal', next !== 'bal'); if (da < -0.02 || db < -0.02) cutWalls(r, a, b, ua, ub); } // 묶음 4: 땅 밑이면 그만큼 내리고 옹벽
      else if (k === 'fill') box(a, b, ua, ub, [-10, -10].map((v, q) => (q ? gb : ga) - 0.3), [za, zb], COL.wall, prev === 'deck' || prev === 'none', next === 'deck' || next === 'none');
      else {
        if (r.world) { // 얇은 판 + 세로 들보, 기둥은 아래 worldPiers
          const wet = g === 'water', th = PR.slab, offs = colsOf(r), z0 = za - th, z1 = zb - th, big = wet || g === 'span', hol = WH.find(q => b[3] > q[0] && a[3] < q[1]); if (hol) holed(a, b, ua, ub, z0, z1, za, zb, hol); else box(a, b, ua, ub, [z0, z1], [za, zb], COL.deck, prev !== 'deck', next !== 'deck');
          for (const o of offs) beam(B, [a[0] + ua[0] * o, a[1] + ua[1] * o], [b[0] + ub[0] * o, b[1] + ub[1] * o], z0, z1, big ? 0.7 : 0.6, big ? 1.35 : PR.beam); continue; }
        box(a, b, ua, ub, [za - DECK, zb - DECK], [za, zb], COL.deck, prev !== 'deck', next !== 'deck');
        const wet = r.world && g === 'water', PS = wet ? 34 : PIER; if (!g || wet) { const tp = Math.ceil(a[3] / PS) * PS; if (tp < b[3]) { const f = (tp - a[3]) / (b[3] - a[3]), p = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], gp = G(p[0], p[1]), zp = gp + a[2] + (b[2] - a[2]) * f - DECK, u = side(i), d = [-u[1], u[0]]; if (zp - gp > 1 || wet) B.obox(p, d, 0.6, HALF * 0.7, gp - (wet ? 7 : 0.3), zp, COL.pier); } }
      }
    }
  }
  if (spec.world) for (const r of RY) { useRail(r); worldPiers(r); if (r.br && r.br.length) { const P = r.pts, T0 = P[0][3], T1 = P[P.length - 1][3], sd = i => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; }; buildRailBridge({ B, own, water: spec.water, r, half: HALF, far, trk: t => trkAt(r, t), dirAt: (x, y) => spec.world.riverAt(x, y)?.dir, roadGap: t => r.gaps.find(g => g[2] === 'span' && t > g[0] - 1.4 && t < g[1] + 1.4), at: t => { if (t < T0 - 0.01 || t > T1 + 0.01) return null; let i = 0; while (i + 2 < P.length && P[i + 1][3] < t) i++; const a = P[i], b = P[i + 1], f = (t - a[3]) / (b[3] - a[3] || 1), u = sd(i), v = sd(i + 1), p = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], ga = G(a[0], a[1]) + a[2], gb = G(b[0], b[1]) + b[2]; return { p, s: [u[0] + (v[0] - u[0]) * f, u[1] + (v[1] - u[1]) * f], z: ga + (gb - ga) * f }; } }); } { const P = r.pts; let a = null; const end = q => { if (a && q && Math.hypot(q[0] - a[0], q[1] - a[1]) > 3) (c.covers ||= []).push([a[0], a[1], q[0], q[1], HALF, G(q[0], q[1]) + Math.min(a[2], q[2]) - 0.4]); }; for (let i = 0; i + 1 < P.length; i++) { const p = P[i], q = P[i + 1], up = p[2] >= via && own([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]); if (up && !a) a = p; if (a && (!up || Math.hypot(q[0] - a[0], q[1] - a[1]) > 28 || i + 2 === P.length)) { end(up ? q : p); a = up ? q : null; } } } }
  // 새 도시: 선로 띠는 폭이 있는 선이라 그 밑에 땅이 없다. 띠 폭만큼 땅을 깐다(고가 밑은 자갈, 길이 지나는 자리는 아스팔트). 강 위는 강 블록이 물을 잇는다(lots/river.js)
  if (spec.world && F) for (const r of spec.rails || []) { /* 선로 밑 개찰의 안쪽 땅은 그 바닥 밑으로(2026-12-25: 비탈에서 땅이 홀 바닥 위로 1.3m까지 솟았다) */ const HU = (r.sta || []).filter(q => q.hall && q.hall.t === 'U' && q.hall.s > r.pts[0][3] - 0.01 && q.hall.s < r.pts[r.pts.length - 1][3] + 0.01).map(q => { const h = q.hall, e = h.s + h.sg * h.L; return [Math.min(h.s, e), Math.max(h.s, e), hallFloor(r, h, G) - 0.12, h.s, e]; }), P = r.pts.slice(); for (const h of HU) for (const [t, d] of [[h[3], 0.02], [h[4], -0.02], [h[4], 0.02]]) { const z = t + (h[4] > h[3] ? d : -d), k = P.findIndex(p => p[3] > z); if (k < 1) continue; const a = P[k - 1], b = P[k], f = (z - a[3]) / (b[3] - a[3]); if (f < 1e-4 || f > 1 - 1e-4) continue; P.splice(k, 0, a.map((v, i) => (typeof v === 'number' && typeof b[i] === 'number' ? v + (b[i] - v) * f : v))); } const H = r.half + 0.35, sd = i => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; };
    for (let i = 0; i + 1 < P.length; i++) { const a = P[i], b = P[i + 1], tm = (a[3] + b[3]) / 2; if (!own([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])) continue; const wet = q => spec.world.overRiver(q[0], q[1]); if (wet(a) && wet(b)) { const u = sd(i), w = sd(i + 1), v = (p, n, o) => { const x = p[0] + n[0] * o, y = p[1] + n[1] * o; return [x, y, spec.water([[x, y]]) - 0.05, [16, 0, 0, 99], [0, 0, 0, 40]]; }; F.quad(v(a, u, H), v(a, u, -H), v(b, w, -H), v(b, w, H)); continue; } let road = false, over = false, xg = false; for (const g of r.gaps) if (tm > g[0] && tm < g[1]) { if (g[2] === 'road' || g[2] === 'span') road = true; if (g[2] === 'over') over = true; if (g[2] === 'road') xg = true; } if (((cutDepth(a[2]) < -0.3 || cutDepth(b[2]) < -0.3) && !xg) || over) { if (!over) { const e9 = j => { const s = sd(j), q = skewAt(r, P[j][3]); return [s[0] + s[1] * q, s[1] - s[0] * q]; }, u = e9(i), w = e9(i + 1), v = (p, n, o) => { const x = p[0] + n[0] * o, y = p[1] + n[1] * o; return [x, y, G(x, y) - 0.05, [5, 0, 0, 0], [0, 0, 0, 40]]; }; for (const [o0, o1] of [[r.half + 0.02, r.half + 0.8], [-r.half - 0.8, -r.half - 0.02]]) F.quad(v(a, u, o1), v(a, u, o0), v(b, w, o0), v(b, w, o1)); } /* 깎은 선로의 옹벽 뒤 */ continue; } /* 건널목은 앞뒤가 얕게 깎여 있어도 길 높이다(2026-12-26: 건널목 보도가 까맣게 뚫렸다) */
      const sq = j => { const s = sd(j), q = skewAt(r, P[j][3]); return [s[0] + s[1] * q, s[1] - s[0] * q]; }, u = sq(i), w = sq(i + 1), k = road ? 10 : 12, S = [-H, -H / 3, H / 3, H], v = (p, n, o) => { const x = p[0] + n[0] * o, y = p[1] + n[1] * o; const hu = HU.find(h => tm > h[0] && tm < h[1]); return [x, y, hu ? Math.min(hu[2], G(x, y) - 0.05) : G(x, y) - 0.05, [k, 0, 0, 99], [0, 0, 0, 40]]; }; for (let q = 0; q < 3; q++) F.quad(v(a, u, S[q + 1]), v(a, u, S[q]), v(b, w, S[q]), v(b, w, S[q + 1])); } }
  for (const r of spec.rails || []) { useRail(r); for (const g of r.gaps) if (g[2] === 'over' && g[3] && mine(r, g[3])) overBridge(r, g[3]); }
  if (far && spec.world) for (const r of spec.rails || []) { useRail(r); farRows(r); }
  if (!far) for (const r of spec.rails || []) { useRail(r); tracks(r); for (const g of r.gaps) if (g[2] === 'road' && g[3] && mine(r, g[3])) xingParts(r, g[3]); }
  for (const r of spec.rails || []) if (r.world && r.ends && r.ends.length) { useRail(r); for (const z of r.ends) endParts(r, z.sg); }
  for (const r of RY) if (r.world && r.sta && r.sta.length) { useRail(r); timed(c, FIX.station, () => stationParts(c, r, HALF)); } // 역(roads/station.js). 막차 뒤에는 불이 꺼진다(life.js)
  B.fn = fn0; B.dy = dy0;
  return n;

  /** 홀로 끝나는 선로의 끝(2026-12-26): 깎은 데는 막는 옹벽, 둑·고가는 가로 막는 벽, 땅은 울타리. 궤도마다 레일을 짠 차막이(第2種車止め: 강재를 틀로 짠 것, 가장 흔하다)와 붉은 등(線路終端을 알리는 標識). 근거: 조사/2026-12-26_종점.md */
  function endParts(r, g) {
    const P = r.pts, { at, side } = axis(P), T = g > 0 ? P[P.length - 1][3] : P[0][3], q = at(T), z = q.z, s = side(q), u = [q.u[0] * g, q.u[1] * g]; if (!own([q.p[0] - u[0], q.p[1] - u[1]])) return; const pt = (d, o) => [q.p[0] - u[0] * d + s[0] * o, q.p[1] - u[1] * d + s[1] * o], g0 = G(...q.p), hall = (r.sta || []).some(v => v.hall && v.hall.end && v.hall.t !== 'B' && Math.abs(v.hall.s - T) < 2);
    const cutD = cutDepth(z), y0 = z < gnd ? g0 + cutD + BAL : g0 + z, wall = (d0, d1, a, b, y, y1, aux = 13) => { const x = B.aux; B.aux = aux; B.obox(pt((d0 + d1) / 2, (a + b) / 2), s, (b - a) / 2, (d1 - d0) / 2, y, y1, COL.cutw); B.aux = x; };
    if (cutD < -0.3) { wall(0, CUT.th, -HALF, HALF, g0 + cutD - 0.05, hall ? g0 - 0.05 : g0 + CUT.cap); } else if (z >= gnd && !(r.sta || []).some(v => v.xf && v.xf.head && Math.abs(v.xf.head.se - T) < 3)) wall(0, SND.th, -HALF, HALF, y0 - 0.02, y0 + (z >= via ? SND.v : SND.b));
    if (!far && !hall && z < gnd) { const n = Math.max(2, Math.round((2 * HALF) / FEN.post)), yf = g0 + (cutD < -0.3 ? CUT.cap : 0), d = cutD < -0.3 ? CUT.th / 2 : 0.05; for (let k = 0; k <= n; k++) B.cyl(pt(d, -HALF + (2 * HALF * k) / n), yf - 0.1, yf + FEN.h, 0.032, 0.032, 6, COL.fence); B.bar(pt(d, 0), s, HALF, 0.022, yf + FEN.h - 0.045, yf + FEN.h, COL.fence); for (const w of FEN.wires) B.bar(pt(d, 0), s, HALF, 0.006, yf + w - 0.006, yf + w + 0.006, COL.fence); if (c.segs) c.segs.push([pt(d, -HALF), pt(d, HALF), [yf - 1.6, yf + 1.4]]); }
    if (far) return; const yr = y0 + TRK.bed.h + TRK.sl.th / 2 + TRK.rail.h, hg = TRK.gauge / 2, st = (a, b, w, col) => { const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]; beam(B, pt(a[0], a[1]), pt(b[0], b[1]), a[2], b[2], w, w, col); };
    const HD = (r.sta || []).find(v => v.xf && v.xf.head && Math.abs(v.xf.head.se - T) < 3), d9 = HD ? HD.xf.head.d : 0; /* 머리 건물(stationxfer.js)이 있으면 차막이는 그 앞 */ for (const o of trkAt(r, T)) { const d0 = 1.5 + d9, x = COL.rail; // 틀: 선로 쪽 기둥 둘과 뒤로 버티는 살, 가로대, 연결기 높이(레일 위 0.88m)의 받침보
      for (const e of [-hg, hg]) { st([d0 + 0.9, o + e, yr + 1.12], [d0 - 0.9, o + e, yr - 0.02], 0.09, x); B.obox(pt(d0 + 0.9, o + e), s, 0.045, 0.05, yr - 0.16, yr + 1.2, x); B.obox(pt(d0, o + e), s, 0.045, 0.95, yr - 0.12, yr - 0.02, x); }
      B.obox(pt(d0 + 0.98, o), s, 1.05, 0.07, yr + 0.74, yr + 1.02, COL.wood); for (const e of [-0.8, 0, 0.8]) B.obox(pt(d0 + 1.056, o + e), s, 0.13, 0.006, yr + 0.76, yr + 1.0, COL.yel); B.obox(pt(d0 + 0.9, o), s, hg, 0.04, yr + 0.3, yr + 0.38, x);
      B.obox(pt(d0 + 0.93, o), s, 0.04, 0.03, yr + 1.02, yr + 1.3, COL.blk); const a9 = B.aux; B.aux = -0.9; B.obox(pt(d0 + 0.98, o), s, 0.085, 0.05, yr + 1.3, yr + 1.47, COL.lamp); B.aux = a9; }
  }
  /** 먼 구획: 레일은 안 그려도 열차가 달리는 자리는 남긴다 */
  function farRows(r) { const P = r.pts, sd = i => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; }, y = q => { let g = null; for (const z of r.gaps) if (q[3] > z[0] && q[3] < z[1]) g = z[2]; return G(q[0], q[1]) + (q[2] < gnd && g !== 'span' && g !== 'water' ? cutDepth(q[2]) + BAL : q[2]) + 0.52; }; for (let i = 0; i + 1 < P.length; i++) { const a = P[i], b = P[i + 1]; if (b[3] - a[3] < 1e-3 || !own([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])) continue; const s = sd(i), s1 = sd(i + 1); (c.trk ||= []).push([r.N, a[3], a[0], a[1], y(a), s[0], s[1], trkAt(r, a[3]), b[3], b[0], b[1], y(b), s1[0], s1[1], trkAt(r, b[3])]); } }
  /** 기둥이 서는 옆 자리: 선로 둘에 두 줄 */
  function colsOf(r) { const n = r.tr <= 2 ? 2 : r.tr, w = r.yard ? HALF * 0.6 : r.tr <= 1 ? 1.5 : HALF * (n === 2 ? 0.5 : 0.72); return Array.from({ length: n }, (_, i) => -w + (2 * w * i) / (n - 1)); }
  /** 새 도시의 고가 기둥(roads/piers.js): 8.5m마다 한 줄, 길을 넘는 자리는 길 양옆에, 강은 물 폭을 나눠서 */
  function worldPiers(r) {
    const P = r.pts, offs = colsOf(r), T0 = P[0][3], T1 = P[P.length - 1][3], at = t => { let i = 0; while (i + 2 < P.length && P[i + 1][3] < t) i++; const a = P[i], b = P[i + 1], f = (t - a[3]) / (b[3] - a[3] || 1), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], p = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; return { p, u, s: [-u[1], u[0]], z: a[2] + (b[2] - a[2]) * f }; };
    const open = r.gaps.filter(g => g[2] === 'span' || g[2] === 'water'), inG = t => open.find(g => t > g[0] - 1.2 && t < g[1] + 1.2), rows = []; for (let t = Math.ceil(T0 / PR.step) * PR.step; t < T1; t += PR.step) if (!inG(t)) rows.push(t); for (const g of open) if (g[2] === 'span') for (const t of [g[0] - 0.7, g[1] + 0.7]) if (t > T0 && t < T1 && !open.some(q => q !== g && t > q[0] && t < q[1])) rows.push(t);
    rows.sort((x, y) => x - y); let last = -1e9, gate = -1e9;
    // 길 위의 기둥(2026-12-27, 둘러보다 찾음: 넓은 길을 비스듬히 넘는 고가의 기둥이 차도 한가운데와 보도의 점자 블록 위에 섰다). 줄을 앞뒤로 옮겨 보고, 안 되면 길 양옆 연석 쪽에 기둥을 세워 길을 넘기고(문 모양 기둥, 17m마다), 그래도 안 되면 그 기둥을 뺀다
    const onR = (p, m) => { const O = []; for (const e of c.net.real) { const a = p[0] - e.a.p[0], b = p[1] - e.a.p[1], x = a * e.d[0] + b * e.d[1], o = Math.abs(a * e.n[0] + b * e.n[1]); if (x > -0.3 && x < e.L + 0.3 && o < e.C.carr + e.C.walk + m) O.push({ o9: o, c: e.C.carr, w: e.C.walk }); } return O; }, hw = PR.tall / 2, free = p => !onR(p, hw + 0.15).length, curb = p => onR(p, hw + 0.15).every(v => { const a = v.o9 - v.c; return a >= hw + 0.45 && a + hw <= Math.min(1.75, v.w - 1.6); });
    const put = (t, OF, half = OF) => { const q = at(t), k = skewAt(r, t), m = Math.hypot(1, k), s9 = [(q.s[0] + q.s[1] * k) / m, (q.s[1] - q.s[0] * k) / m]; frameRow(B, q.p, q.u, s9, k ? OF.map(o => o * m) : OF, HALF, G, G(q.p[0], q.p[1]) + q.z - PR.slab, k ? half.map(o => o * m) : half, c.far ? null : c.colliders); }, posOf = t => { const q = at(t), k = skewAt(r, t); return o => [q.p[0] + (q.s[0] + q.s[1] * k) * o, q.p[1] + (q.s[1] - q.s[0] * k) * o]; };
    for (const [i9, t] of rows.entries()) { const q = at(t); if (q.z < via || t - last < 2.2 || !own(q.p) || inHall(r, t)) continue; const P9 = posOf(t), bad = offs.filter(o => !free(P9(o))); if (!bad.length) { last = t; put(t, offs); continue; }
      let to = null; for (let d = 0.5; d <= 4 && to === null; d += 0.5) for (const z of [t + d, t - d]) if (z - last >= 2.2 && z > T0 && z < T1 && !inG(z) && (rows[i9 + 1] === undefined || rows[i9 + 1] - z >= 2.2) && offs.every(o => free(posOf(z)(o)))) { to = z; break; } if (to !== null) { last = to; put(to, offs); continue; }
      const OF = offs.filter(o => !bad.includes(o)); for (const [o, g] of [[offs[0], -1], [offs[offs.length - 1], 1]]) { if (!bad.includes(o)) continue; for (let x = 0.1; x < 16; x += 0.1) { const p = P9(o + g * x); if (free(p) && !onR(p, 3).length) break; if (curb(p)) { OF.push(o + g * x); break; } } } OF.sort((a, b) => a - b); const lo = OF[0] - offs[0], hi = offs[offs.length - 1] - OF[OF.length - 1], wide = OF.length > 1 && OF.some((o, k) => k && o - OF[k - 1] > 9); if (!OF.length || lo > 5.5 || hi > 5.5 || (wide && t - gate < 14)) continue; if (wide) gate = t; last = t; put(t, OF, [Math.min(offs[0], OF[0]), Math.max(offs[offs.length - 1], OF[OF.length - 1])]); }
    for (const g of open) if (g[2] === 'water') { let o0 = null; for (let t = Math.max(T0, g[0]); t <= Math.min(T1, g[1]); t += 0.5) { const q = at(t), v = spec.world.riverAt(q.p[0], q.p[1]); if (!v || brAt(r, t)) { o0 = null; continue; } const W2 = v.half - 5, n = 2 * v.rw <= PR.one ? 1 : Math.max(2, Math.ceil((2 * W2) / PR.span)); if (o0 !== null && n > 1) for (let k = 1; k < n; k++) { const x = -W2 + (2 * W2 * k) / n; if ((o0 - x) * (v.o - x) <= 0 && o0 !== v.o && own(q.p)) { const c = Math.max(0.5, Math.abs(v.dir[0] * q.s[0] + v.dir[1] * q.s[1])); riverPier(B, q.p, v.dir, (HALF * 0.75) / c, spec.water([q.p]) - 2, G(q.p[0], q.p[1]) + q.z - PR.slab - 1.35, q.s, HALF * 0.85); } } o0 = v.o; } } }
  /** 「묶음 4」 깎은 선로의 옹벽: 토막 a→b의 양옆, 띠 가장자리(±HALF)에서 안쪽으로 CUT.th. 바닥(자갈 밑)에서 땅 위 CUT.cap까지. 다리 밑('over')에서는 길 바닥 밑까지만 */
  function cutWalls(r, a, b, ua, ub) {
    const cuts = [0, 1]; for (const g of r.gaps) if (g[2] === 'over') for (const t of g[3]?.sd ? [...g[3].sd[1], ...g[3].sd[-1]] : [g[0], g[1]]) if (t > a[3] + 0.05 && t < b[3] - 0.05) cuts.push((t - a[3]) / (b[3] - a[3]));
    cuts.sort((p, q) => p - q);
    const at = f => { const u = [ua[0] + (ub[0] - ua[0]) * f, ua[1] + (ub[1] - ua[1]) * f], p = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; const da = cutDepth(a[2]), db = cutDepth(b[2]); return { p, u, z: da + (db - da) * f, t: a[3] + (b[3] - a[3]) * f }; };
    const aux0 = B.aux;
    for (let k = 0; k + 1 < cuts.length; k++) {
      const A = at(cuts[k]), Bq = at(cuts[k + 1]), tm = (A.t + Bq.t) / 2;
      for (const sg of [-1, 1]) { const under = r.gaps.some(g => { const q = g[3]?.sd ? g[3].sd[sg] : g; return g[2] === 'over' && tm > q[0] && tm < q[1]; });
        const P2 = (e, o) => [e.p[0] + e.u[0] * sg * o, e.p[1] + e.u[1] * sg * o], ai = P2(A, HALF - CUT.th), bi = P2(Bq, HALF - CUT.th), ao = P2(A, HALF), bo = P2(Bq, HALF), ga = G(ao[0], ao[1]), gb = G(bo[0], bo[1]);
        const y0a = ga + A.z - 0.05, y0b = gb + Bq.z - 0.05, y1a = ga + (under ? -0.1 : CUT.cap), y1b = gb + (under ? -0.1 : CUT.cap), q = (p0, y0, p1, y1, p2, y2, p3, y3, col) => (sg > 0 ? B.quad(W3(p0, y0), W3(p1, y1), W3(p2, y2), W3(p3, y3), col) : B.quad(W3(p3, y3), W3(p2, y2), W3(p1, y1), W3(p0, y0), col));
        B.aux = 13; q(bi, y0b, ai, y0a, ai, y1a, bi, y1b, COL.cutw); // 안쪽 면(노출 콘크리트 무늬)
        if (!under) { q(ai, y1a, ao, y1a, bo, y1b, bi, y1b, COL.cutw); q(ao, ga - 0.05, bo, gb - 0.05, bo, y1b, ao, y1a, COL.cutw); } // 윗면과 땅 위로 솟은 바깥 면
        B.aux = aux0;
        if (!under && !far) for (const wh of CUT.weep) { if (-(A.z + Bq.z) / 2 < wh + 0.6) continue; for (let tt = Math.ceil(A.t / 2) * 2; tt < Bq.t; tt += 2) { const f = (tt - A.t) / (Bq.t - A.t || 1), c0 = [ai[0] + (bi[0] - ai[0]) * f - A.u[0] * sg * 0.012, ai[1] + (bi[1] - ai[1]) * f - A.u[1] * sg * 0.012], d = [(bi[0] - ai[0]), (bi[1] - ai[1])], l = Math.hypot(d[0], d[1]) || 1, e0 = [c0[0] - (d[0] / l) * 0.04, c0[1] - (d[1] / l) * 0.04], e1 = [c0[0] + (d[0] / l) * 0.04, c0[1] + (d[1] / l) * 0.04], y = y0a + (y0b - y0a) * f + 0.05 + wh; q(e1, y, e0, y, e0, y + 0.08, e1, y + 0.08, COL.hole); } } // 물 빼는 구멍(2m마다)
      }
    }
  }
  /** 「묶음 4」 깎은 선로 위의 다리(길은 평지 그대로 건넌다). 길 바닥(차도·보도)은 길 구간이 그린다. 여기서는 그 밑의 판·들보와 양옆 턱·난간. 골목(사람만)은 육교의 다리 부분 */
  function overBridge(r, x) {
    if (r.world && x.path && x.sd) { overPath(r, x); return; }
    const P = r.pts; let i = 0; while (i + 2 < P.length && P[i + 1][3] < x.tc) i++;
    const f = Math.max(0, Math.min(1, (x.tc - P[i][3]) / (P[i + 1][3] - P[i][3]))), q0 = [P[i][0] + (P[i + 1][0] - P[i][0]) * f, P[i][1] + (P[i + 1][1] - P[i][1]) * f]; if (!own(q0)) return;
    const Lr = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]) || 1, u = [(P[i + 1][0] - P[i][0]) / Lr, (P[i + 1][1] - P[i][1]) / Lr], sd = [-u[1], u[0]];
    // 이 자리를 건너는 길 구간(없으면 선로에 직각인 길로 본다)
    let s = null; for (const sg of (c.net && c.net.segs) || []) { const tg = sg.e.tag; if (!tg || tg.cross !== 'over' || tg.rail !== r.N) continue; const qx = q0[0] - sg.o[0], qy = q0[1] - sg.o[1], t = qx * sg.d[0] + qy * sg.d[1], a = qx * sg.n[0] + qy * sg.n[1]; if (Math.abs(a) < 4 && t > sg.s0 - 2 && t < sg.s1 + 2) { s = { d: sg.d, n: sg.n, hw: sg.c + sg.w, walk: sg.w > 0, p: [q0[0] - sg.n[0] * a, q0[1] - sg.n[1] * a] }; break; } }
    if (!s) { const C = CLS[x.cls] || CLS.C; s = { d: sd, n: [-sd[1], sd[0]], hw: x.hw, walk: C.walk > 0, p: q0 }; }
    const cs = Math.min(1, Math.max(0.5, Math.abs(s.d[0] * sd[0] + s.d[1] * sd[1]))) /* 1을 아주 조금 넘으면 NaN이 됐다 */, L = HALF / cs + (s.hw * Math.sqrt(1 - cs * cs)) / cs + 0.35, e = { p: s.p, t: s.d, n: [s.d[1], -s.d[0]] }, y = G(s.p[0], s.p[1]), yw = y + (s.walk ? CURB_H : 0);
    if (x.foot) { drawFootSpan(B, e, L, s.hw, y, (spec.era || (() => 0))(s.p[0], s.p[1]) === 0); return; }
    B.ebox(e, -L, L, -s.hw - 0.05, s.hw + 0.05, y - CUT.slab, y - 0.06, COL.deck); // 판
    for (let o = -s.hw + 0.7, n = Math.max(1, Math.round((2 * s.hw - 1.4) / 2.4)), k = 0; k <= n; k++) { const oo = o + ((2 * s.hw - 1.4) * k) / n; B.ebox(e, -L, L, oo - 0.22, oo + 0.22, y - CUT.beam, y - CUT.slab, COL.pier); } // 들보
    const rc = brCol(false).rail;
    for (const sg of [-1, 1]) { const o = sg * (s.hw + 0.17); B.ebox(e, -L, L, o - 0.12, o + 0.12, y - CUT.slab - 0.15, yw + CUT.curb, COL.deck); if (!far && !(r.sta || []).some(q => q.hall && q.hall.t === 'O' && Math.abs(q.hall.s - x.tc) < s.hw + 3 && (e.n[0] * u[0] + e.n[1] * u[1]) * q.hall.sg * sg > 0)) deckRail(B, e, -L, L, o, () => yw + CUT.curb, rc, true); } // 가장자리 턱(지복)과 난간
  }
  /** 새 도시의 깎은 선로 위 다리(2026-12-26): 길의 진짜 모양(railcross.js path)을 따라 판·들보·턱·난간을 놓는다. 전에는 선로에 직각인 곧은 다리라 치고 놓아서, 비스듬하거나 굽은 길에서는 난간이 찻길을 건너질렀다. 높이도 길을 따라간다 */
  function overPath(r, x) {
    const { at, side } = axis(r.pts), q0 = at(x.tc); if (!own(q0.p)) return; const lat = p => { let t = x.tc, o = 0; for (let k = 0; k < 3; k++) { const q = at(t), s = side(q), a = p[0] - q.p[0], b = p[1] - q.p[1]; t += a * q.u[0] + b * q.u[1]; o = a * s[0] + b * s[1]; } return o; };
    const Q = (a, b, d, e, n, col) => { const x1 = b[0] - a[0], y1 = b[1] - a[1], z1 = b[2] - a[2], u = d[0] - a[0], v = d[1] - a[1], w = d[2] - a[2]; if ((y1 * w - z1 * v) * n[0] + (z1 * u - x1 * w) * n[1] + (x1 * v - y1 * u) * n[2] >= 0) B.quad(a, b, d, e, col); else B.quad(a, e, d, b, col); };
    const onSeg = (p, m) => roadAt(c.net, p, m);
    // 줄을 2.4m마다 나눈다
    const P = []; for (let k = 0; k + 1 < x.path.length; k++) { const [x0, y0, w] = x.path[k], [x1, y1] = x.path[k + 1], n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 2.4)); for (let i = 0; i < n; i++) P.push([x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, w]); } P.push(x.path[x.path.length - 1]);
    const LO = P.map(p => lat(p)), M = HALF + 0.35, walk = p => { const s = onSeg(p, 0.4); return s && s.w > 0 ? CURB_H : 0; }, rc = brCol(false).rail, col = COL.deck, up = [0, 1, 0], dn = [0, -1, 0];
    /** a → b 자리의 막대: 옆으로 o0~o1, 높이 [밑, 위](그 자리 땅에서). n = 왼쪽 방향 */
    const bar = (a, b, na, nb, o0, o1, h0, h1, col) => { const v = (p, n, o, h) => { const q = [p[0] + n[0] * o, p[1] + n[1] * o]; return W3(q, G(p[0], p[1]) + h); }, d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d) || 1, s = [-d[1] / l, 0, -d[0] / l]; Q(v(a, na, o0, h0), v(b, nb, o0, h0), v(b, nb, o1, h0), v(a, na, o1, h0), dn, col); Q(v(a, na, o0, h1), v(b, nb, o0, h1), v(b, nb, o1, h1), v(a, na, o1, h1), up, col); for (const [o, g] of [[o1, 1], [o0, -1]]) Q(v(a, na, o, h0), v(b, nb, o, h0), v(b, nb, o, h1), v(a, na, o, h1), [s[0] * g, 0, s[2] * g], col); };
    const nrm = P.map((p, k) => { const a = P[Math.max(0, k - 1)], b = P[Math.min(P.length - 1, k + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
    for (let k = 0; k + 1 < P.length; k++) { const a = P[k], b = P[k + 1], w = a[2] / 2; if (Math.min(LO[k], LO[k + 1]) > M + w || Math.max(LO[k], LO[k + 1]) < -M - w) continue;
      bar(a, b, nrm[k], nrm[k + 1], -w - 0.05, w + 0.05, -CUT.slab, -0.06, col); const m = Math.max(1, Math.round((2 * w - 1.4) / 2.4)); if (!far) for (let i = 0; i <= m; i++) { const o = -w + 0.7 + ((2 * w - 1.4) * i) / m; bar(a, b, nrm[k], nrm[k + 1], o - 0.22, o + 0.22, -CUT.beam, -CUT.slab, COL.pier); } }
    const hall = (r.sta || []).map(q => q.hall).find(h => h && h.t === 'O' && Math.abs((h.cs ?? h.s) - x.tc) < 1);
    for (const g of [1, -1]) { const E = edgeLine(P, g, 0.17), L = E.map(lat), open = hall && hall.sg === -g; // 역이 붙은 쪽은 앞마당이라 난간이 없다
      for (let k = 0; k + 1 < E.length; k++) { let a = E[k], b = E[k + 1], la = L[k], lb = L[k + 1]; if ((la > M && lb > M) || (la < -M && lb < -M)) continue; const cut = (z, p, q, lp, lq) => { const f = (z - lp) / (lq - lp || 1); return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]; }; for (const z of [M, -M]) { if ((la - z) * (lb - z) < 0) { const c9 = cut(z, a, b, la, lb); if (Math.abs(la) > Math.abs(z) + 1e-6 && la * z > 0) { a = c9; la = z; } else if (Math.abs(lb) > Math.abs(z) + 1e-6 && lb * z > 0) { b = c9; lb = z; } } }
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.05 || onSeg([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], -0.05)) continue; const d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n = [-d[1], d[0]], yw = walk(P[k]); bar(a, b, n, n, -0.12, 0.12, -CUT.slab - 0.15, yw + (open ? -0.02 : CUT.curb), col); if (open || far) continue;
        const ya = G(...a) + yw + CUT.curb, yb = G(...b) + yw + CUT.curb; deckRail(B, { p: a, t: d, n: [d[1], -d[0]] }, 0, l, 0, t => ya + ((yb - ya) * t) / l, rc, true); if (c.segs) c.segs.push([a.slice(0, 2), b.slice(0, 2), [Math.min(ya, yb) - 1.4, Math.max(ya, yb) + 1]]); } }
  }
  /** 「건널목」(2026-12-15, 예오스: 2차로는 차단기·경보기 양쪽과 건널목 판, 6m 길은 경보기, 골목(사람·자전거만)은 차막이 기둥 + 경보기, 차단기 없음. 레퍼런스 선로변_건널목_주택가_01·02).
   *  건널목 판: 궤도마다 길 폭만큼(차도·보도) 판을 깐다(레일은 그 위로 1cm). 경보기: 기둥(검정·노랑 띠) + 가위표 + 붉은 등 둘. 길을 따라 선로에 다가오는 쪽의 왼쪽 가(보도가 있으면 연석 안쪽 0.5m, 없으면 가장자리 안쪽 0.25m).
   *  차단기(2차로): 경보기 바깥(보도 쪽 0.45m) 몸통과 위로 든 막대(늘 열린 건널목이라 늘 들려 있다). 차막이 기둥(골목): 선로 쪽 4.8m에 가운데와 양 가장자리, 걷는 줄·자전거 줄은 비운다. 기둥·몸통은 부딪힌다(colliders).
   *  고가차도 자리('fly')는 아직 꾸미지 않는다(모양을 예오스에게 물었다) */
  function xingParts(r, x) {
    if (x.k !== 'xing') return;
    const P = r.pts; let i = 0; while (i + 2 < P.length && P[i + 1][3] < x.tc) i++;
    const f = Math.max(0, Math.min(1, (x.tc - P[i][3]) / (P[i + 1][3] - P[i][3]))), q = [P[i][0] + (P[i + 1][0] - P[i][0]) * f, P[i][1] + (P[i + 1][1] - P[i][1]) * f]; if (!own(q)) return;
    const L = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]) || 1, u = [(P[i + 1][0] - P[i][0]) / L, (P[i + 1][1] - P[i][1]) / L], s = [-u[1], u[0]], C = CLS[x.cls] || CLS.C, walk = C.walk > 0;
    const XA0 = r.world ? gateAt(r.half) : XG.at; // 선로가 넷·여섯이면 띠가 넓어서 경보기가 궤도 위에 서 있었다(2026-12-24)
    const at0 = (a, b) => [q[0] + s[0] * a + u[0] * b, q[1] + s[1] * a + u[1] * b], at = at0, gy = p => G(p[0], p[1]), cols = c.colliders || [];
    // 건널목 판
    for (const o of trkAt(r, x.tc)) { const p = at(o, 0), y = gy(p); B.obox(p, u, x.hw - 0.2, TRK.bed.top, y - 0.02, y + 0.03, COL.plate); }
    const vrect = (p, y, h, ang, len, wid, col) => { // 길을 보는 세로 판 위의 돌린 네모(앞뒤 두 면)
      const e1 = [h[0] * Math.cos(ang), Math.sin(ang), h[1] * Math.cos(ang)], e2 = [-h[0] * Math.sin(ang), Math.cos(ang), -h[1] * Math.sin(ang)], V = (a, b) => [p[0] + e1[0] * a + e2[0] * b, y + e1[1] * a + e2[1] * b, -(p[1] + e1[2] * a + e2[2] * b)];
      const A = V(-len / 2, -wid / 2), Bq = V(len / 2, -wid / 2), Cq = V(len / 2, wid / 2), D = V(-len / 2, wid / 2); B.quad(A, Bq, Cq, D, col); B.quad(A, D, Cq, Bq, col);
    };
    const pole = (p, y0, h) => { for (let k = 0, n = Math.ceil(h / 0.3); k < n; k++) B.cyl(p, y0 + k * 0.3, y0 + Math.min(h, (k + 1) * 0.3), 0.05, 0.05, 8, k % 2 ? COL.yel : COL.blk); cols.push([p[0], p[1], 0.12]); };
    const lamps9 = [], arms9 = []; if (r.world) (c.xings ||= []).push({ i: r.N, s: x.tc, x: q[0], y: q[1], lamps: lamps9, arms: arms9 }); // 등과 막대는 trainview.js가 움직인다
    // 비스듬한 건널목(2026-12-28, 둘러보다 찾음: 선로가 넷인 자리에서 경보기가 보도 한가운데, 점자 블록 위에 섰다): 전에는 길이 선로와 직각인 것으로 보고 놓아서, 멀수록 옆으로 밀렸다. 길의 방향으로 재고, 정지선(roads/roadnet.js)의 35cm 앞에 선다
    const nd9 = r.world && c.net ? [...c.net.nodes.values()].find(n => n.xing && Math.hypot(n.p[0] - q[0], n.p[1] - q[1]) < 2.5) : null, arm9 = sg => { const h = nd9 && nd9.out.filter(h => h.e.cls !== 'X').sort((a, b) => sg * ((b.d[0] - a.d[0]) * s[0] + (b.d[1] - a.d[1]) * s[1]))[0]; return h && sg * (h.d[0] * s[0] + h.d[1] * s[1]) > 0.35 ? h : null; };
    for (const sg of [-1, 1]) {
      const h9 = arm9(sg), C = h9 ? h9.e.C : CLS[x.cls] || CLS.C, walk = C.walk > 0, s9 = h9 ? [h9.d[0] * sg, h9.d[1] * sg] : s, u9 = h9 ? [s9[1], -s9[0]] : u, sn = h9 ? Math.max(0.5, Math.abs(s9[0] * u[1] - s9[1] * u[0])) : 1, XA = h9 ? (XA0 + Math.abs(s9[0] * u[0] + s9[1] * u[1]) * C.carr) / sn : XA0, at = (a, b) => (h9 ? [nd9.p[0] + s9[0] * a + u9[0] * b, nd9.p[1] + s9[1] * a + u9[1] * b] : at0(a, b));
      const edge = x.foot ? XG.bol.off : walk ? C.carr + 0.5 : C.carr - 0.25, pa = at(sg * XA, sg * edge), y0 = gy(pa) + (walk ? CURB_H : 0);
      // 경보기
      pole(pa, y0, XG.pole);
      for (const ang of [Math.PI / 4, -Math.PI / 4]) vrect(at(sg * (XA + 0.08), sg * edge), y0 + XG.buck, u9, ang, 1.15, 0.16, COL.yel);
      for (const k of [-0.33, 0.33]) { if (r.world) lamps9.push([...at(sg * (XA + 0.17), sg * edge + k), y0 + XG.lamps, u9[0], u9[1], k > 0 ? 1 : 0]); B.obox(at(sg * (XA + 0.1), sg * edge + k), u9, 0.13, 0.06, y0 + XG.lamps - 0.13, y0 + XG.lamps + 0.13, r.world ? COL.blk : COL.lamp); }
      B.obox(at(sg * (XA + 0.03), sg * edge), u9, 0.45, 0.03, y0 + XG.lamps - 0.04, y0 + XG.lamps + 0.04, COL.blk); // 등을 거는 가로대
      if ((x.cls === 'B' || (r.world && x.cls === 'A')) && !x.foot) { // 차단기: 몸통 + 위로 든 막대(검정·노랑)
        const pm = at(sg * XA, sg * (edge + XG.gate.at)), [bx, by, bz] = XG.gate.box; B.obox(pm, u9, bx / 2, by / 2, y0, y0 + bz, COL.mach); cols.push([pm[0], pm[1], 0.3]);
        const arm = C.carr; if (r.world) { const e = at(sg * (XA - 0.25), sg * (edge + XG.gate.at)); arms9.push([e[0], e[1], y0 + bz - 0.1, -u9[0] * sg, -u9[1] * sg, edge + XG.gate.at + 0.1]); } else for (let k = 0, n = Math.ceil(arm / 0.5); k < n; k++) B.obox(at(sg * (XG.at - 0.25), sg * (edge + XG.gate.at)), u9, XG.gate.arm / 2, XG.gate.arm / 2, y0 + bz - 0.1 + k * 0.5, y0 + bz - 0.1 + Math.min(arm, (k + 1) * 0.5), k % 2 ? COL.yel : COL.blk);
      }
      if (x.foot) for (const k of [0, -sg * XG.bol.off]) { const pb = at(sg * XG.bol.at, k), yb = gy(pb); B.cyl(pb, yb, yb + XG.bol.h, XG.bol.r, XG.bol.r, 8, COL.bol); B.cyl(pb, yb + XG.bol.h - 0.12, yb + XG.bol.h - 0.04, XG.bol.r + 0.005, XG.bol.r + 0.005, 8, COL.yel); cols.push([pb[0], pb[1], XG.bol.r + 0.02]); }
    }
  }
  /** 전차선(2026-12-24, 둘러보다가 찾음: 전철 길에 기둥도 줄도 없었다): 45m마다 선로를 가로지르는 문형 기둥(架線柱), 궤도마다 매다는 줄(조가선)과 전차선(레일 위 5.1m).
   *  간격·높이는 재래선 표준(전차선 5.1m, 지지점 사이 50m까지). 모양은 강관 기둥에 트러스 빔 [Claude 짐작] */
  function catenary(r, P, topAt, side) {
    const STEP = 45, T0 = P[0][3], T1 = P[P.length - 1][3], W = (c.catWire ||= []), GC = lin('#8f9694'), IC = lin('#d9d6cc'), o = HALF - 0.42, at = t => { let i = 0; while (i + 2 < P.length && P[i + 1][3] < t) i++; const a = P[i], b = P[i + 1], f = (t - a[3]) / (b[3] - a[3] || 1), s = side(i); return { q: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], s, y: topAt(i, f).y + 0.45 }; }, shut = t => r.gaps.some(g => (g[2] === 'over' || g[2] === 'road') && t > g[0] - 1.5 && t < g[1] + 1.5) || (r.sta || []).some(q => { const h = q.hall && q.hall.t !== 'U' && hallSpan(q); return (h && t > h[0] - 1.5 && t < h[1] + 1.5) || (q.xl || []).some(x => x.L.some(z => { const e = xferSpan(z); return t > e[0] - 1.5 && t < e[1] + 1.5; })) || (q.xf && q.xf.L.some(z => t > z.s[0] - 1.5 && t < z.s[1] + 1.5)); }), K = []; /* xl·xf: 갈아타는 계단(stationxfer.js)과 그 어귀 */
    // 승강장에서는(2026-12-29) 궤도가 바깥으로 벌어져 고가 가장자리의 기둥이 열차 옆면에 닿았다. 섬 승강장은 가운데에 한 줄로 세우고, 넓은 승강장이 있는 역은 띠들을 한 번에 건너는 문틀(다리는 넓은 승강장 가운데)로
    const GS = (r.sta || []).filter(q => q.gan && q.gan.length), inG = t => GS.some(q => t > q.ps[0] - 3 && t < q.ps[1] + 3), HL = r.tr === 2 ? wayHoles(r, HALF) : [], midAt = t => r.tr === 2 && Math.max(...trkAt(r, t)) > 2.7, inHole = t => midAt(t) && HL.some(h => t > h[0] - 0.8 && t < h[1] + 0.8);
    for (let k = Math.ceil(T0 / STEP); k * STEP <= T1; k++) { let t = k * STEP; if (inG(t)) continue; for (let n = 0; n < 14 && (shut(t) || inHole(t)); n++) t += 2; if (!shut(t) && t < T1 && !inG(t)) K.push(t); } for (const q of GS) for (const t of q.gan) if (t > T0 + 0.5 && t < T1 - 0.5 && !shut(t)) K.push(t);
    for (const z of r.ends || []) { if (GS.length) continue; let t = z.sg > 0 ? T1 - 4 : T0 + 4; for (let n = 0; n < 14 && shut(t); n++) t -= z.sg * 2; if (!shut(t) && !K.some(v => Math.abs(v - t) < 12)) K.push(t); } K.sort((a, b) => a - b); // 종점: 마지막 기둥
    const pt = (Q, k) => [Q.q[0] + Q.s[0] * k, Q.q[1] + Q.s[1] * k];
    for (const t of K) { const Q = at(t); if (!own(Q.q)) continue; const u = [Q.s[1], -Q.s[0]], y = Q.y, TR = brAt(r, t)?.t === 'T'; /* 트러스 안에서는 기둥 없이 트러스에 매단다 */ if (!TR) {
      const gn = GS.some(q => q.gan.some(v => Math.abs(v - t) < 0.01)), L = gn && openAt(r, 1, t, 3), Rr = gn && openAt(r, -1, t, 3), mid = gn ? !L || !Rr : midAt(t), lo = Rr ? -Rr[3] / 2 : -o + (mid ? 0.35 : 0), hi = L ? L[3] / 2 : o - (mid ? 0.35 : 0), h0 = 6.35, h1 = gn ? 7.2 : 6.95, leg = k => { const p = pt(Q, k); B.obox(p, u, 0.17, 0.17, y + STN.top - 0.45, y + h1 + 0.1, GC); B.obox(p, u, 0.3, 0.3, y + STN.top - 0.45, y + STN.top - 0.2, COL.pier); };
      if (gn || mid) { if (mid) leg(0); if (L && L[4]) leg(hi); if (Rr && Rr[4]) leg(lo); } else for (const g of [-1, 1]) { const p = pt(Q, g * o); B.cyl(p, y - 0.75, y + 7.1, 0.15, 0.13, 8, GC); B.obox(p, u, 0.24, 0.24, y - 0.75, y - 0.35, COL.pier); }
      for (const h of [h0, h1]) B.obox(pt(Q, (lo + hi) / 2), Q.s, (hi - lo) / 2, 0.05, y + h - 0.05, y + h + 0.05, GC); // 트러스 빔: 위아래 현재와 사재
      const n = Math.max(4, Math.round((hi - lo) / (gn ? 1.2 : 0.9))); for (let i = 0; i < n; i++) { const a = lo + ((hi - lo) * i) / n, b = a + (hi - lo) / n, za = i & 1 ? h1 : h0, zb = i & 1 ? h0 : h1, A = pt(Q, a), Z = pt(Q, b), w = 0.022, V = (p, h, g) => [p[0] + u[0] * w * g, y + h, -(p[1] + u[1] * w * g)]; for (const g of [1, -1]) B.quad(V(A, za - 0.03, g), V(Z, zb - 0.03, g), V(Z, zb + 0.03, g), V(A, za + 0.03, g), GC), B.quad(V(Z, zb - 0.03, g), V(A, za - 0.03, g), V(A, za + 0.03, g), V(Z, zb + 0.03, g), GC); } }
      for (const k of trkAt(r, t)) { const p = pt(Q, k); B.cyl(p, y + 6.0, y + 6.32, 0.05, 0.05, 6, IC); const g = Math.round(t / STEP) & 1 ? 1 : -1, z = pt(Q, k + g * 0.75); B.obox([(p[0] + z[0]) / 2, (p[1] + z[1]) / 2], Q.s, 0.4, 0.02, y + 5.28, y + 5.32, GC); B.cyl(z, y + 5.28, y + 6.36, 0.025, 0.025, 5, GC); } }
    const line = (a, b) => W.push(a[0], a[1], -a[2], b[0], b[1], -b[2]);
    for (let i = 0; i + 1 < K.length; i++) { const a = K[i], b = K[i + 1], L = b - a; if (L > STEP * 1.8 || !own(at((a + b) / 2).q)) continue; const n = Math.max(6, Math.ceil(L / 4)), Q = Array.from({ length: n + 1 }, (_, k) => at(a + (L * k) / n)); // 매다는 줄은 처지고 전차선은 곧다. 그 사이를 5m쯤마다 드로퍼로 잇는다
      for (let kk = 0; kk < TRK.at.length; kk++) for (let q = 0; q < n; q++) { const s0 = q / n, s1 = (q + 1) / n, p = pt(Q[q], trkAt(r, a + L * s0)[kk]), z = pt(Q[q + 1], trkAt(r, a + L * s1)[kk]), m = s => 6.0 - 0.62 * 4 * s * (1 - s); line([p[0], Q[q].y + m(s0), p[1]], [z[0], Q[q + 1].y + m(s1), z[1]]); line([p[0], Q[q].y + 5.1, p[1]], [z[0], Q[q + 1].y + 5.1, z[1]]); if (q) line([p[0], Q[q].y + m(s0), p[1]], [p[0], Q[q].y + 5.1, p[1]]); } }
  }
  /** 레일·침목(선로 윗면 위)과 울타리(띠 가장자리 땅 위) */
  function tracks(r) {
    const P = r.pts, gapAt = t => { for (const g of r.gaps) if (t > g[0] && t < g[1]) return g[2]; return null; };
    const side = i => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; };
    const topAt = (i, f) => { // 토막 i의 f 자리(0~1)의 선로 윗면 높이와 그 자리의 밑 종류
      const a = P[i], b = P[i + 1], t = a[3] + (b[3] - a[3]) * f, on = r.world && gapAt((a[3] + b[3]) / 2) === 'road', g9 = gapAt(t), g = on ? 'road' : r.world && g9 === 'road' ? null : g9 /* 토막의 가운데가 건널목 안이면 두 끝도 건널목이다(2026-12-28, 예오스: 건널목에 자갈이 뚫고 나왔다. 끝점이 딱 경계라 건널목이 아닌 것으로 쳐서 자갈 둑이 3m 들어왔다) */, z = a[2] + (b[2] - a[2]) * f, x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f;
      if (g === 'road' && z < gnd) return { y: G(x, y), xing: true };
      if (r.world) { const low = z < gnd && g !== 'span' && g !== 'water', h = p => G(p[0], p[1]) + (low ? cutDepth(p[2]) : p[2]), ya = h(a); return { y: ya + (h(b) - ya) * f + (low ? BAL * dipK(r, t) : 0), xing: false }; } /* 두 끝 사이는 곧게(자갈·레일과 같은 셈). 땅이 확 바뀌는 데서 침목만 물결쳤다(2026-12-28) */
      const gr = g === 'water' && !r.world ? -2.5 : G(x, y); return { y: z < gnd && g !== 'span' && g !== 'water' ? gr + cutDepth(a[2]) + (cutDepth(b[2]) - cutDepth(a[2])) * f + BAL * dipK(r, t) : gr + z, xing: false }; // 묶음 4: 땅 밑이면 그만큼 내려간 자갈 띠 위
    };
    const { sl, rail, bed } = TRK, half = TRK.gauge / 2 + rail.w / 2;
    // 「선로 겉모습 2차」 도상: 궤도마다 자갈을 bed.h 높이 사다리꼴로 돋운다(윗변 ±bed.top, 밑변 ±bed.bot). 건널목 앞뒤 bed.taper(m)에서 0으로 낮춘다
    const xg = r.gaps.filter(g => g[2] === 'road'), bedAt = (i, f) => { const a = P[i], b = P[i + 1], t = a[3] + (b[3] - a[3]) * f; let d = 1e9; for (const g of xg) d = Math.min(d, t < g[0] ? g[0] - t : t > g[1] ? t - g[1] : 0); return r.world ? bed.h * dipK(r, t) : bed.h * Math.min(1, d / bed.taper); };
    const fq = (p0, y0, p1, y1, p2, y2, p3, y3, r0 = 1, r1 = 1) => { const v = (p, y, ru) => [p[0], p[1], y, [15, ru, 0, 99], [0, 0, 0, 40]]; F.quad(v(p0, y0, r0), v(p1, y1, r1), v(p2, y2, r1), v(p3, y3, r0)); }; // r0·r1: 녹물 든 정도(fx/floor.js 15)
    for (let i = 0; i + 1 < P.length; i++) {
      const a = P[i], b = P[i + 1], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (!own(m)) continue;
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-3) continue;
      const s = side(i), ha = topAt(i, 0), hb = topAt(i, 1), ra0 = ha.xing ? 0 : bedAt(i, 0), rb0 = hb.xing ? 0 : bedAt(i, 1);
      // 도상(자갈 둑): 바닥 재질 자갈(12)
      const oA = trkAt(r, a[3]), oB = trkAt(r, b[3]), s1 = side(i + 1), OB = brAt(r, (a[3] + b[3]) / 2);
      if (!(ha.xing && hb.xing) && F && !OB) for (let kk = 0; kk < oA.length; kk++) {
        const P2 = (p, k) => { const o = p === a ? oA[kk] : oB[kk], n = p === a ? s : s1; return [p[0] + n[0] * (o + k), p[1] + n[1] * (o + k)]; }; // 옆 방향을 점마다 잰다(굽은 데서 토막 사이가 벌어지지 않게)
        fq(P2(a, -bed.top), ha.y + ra0, P2(a, bed.top), ha.y + ra0, P2(b, bed.top), hb.y + rb0, P2(b, -bed.top), hb.y + rb0); // 윗면
        fq(P2(a, -bed.bot), ha.y, P2(a, -bed.top), ha.y + ra0, P2(b, -bed.top), hb.y + rb0, P2(b, -bed.bot), hb.y, 0, 1); // 옆 비탈
        fq(P2(a, bed.top), ha.y + ra0, P2(a, bed.bot), ha.y, P2(b, bed.bot), hb.y, P2(b, bed.top), hb.y + rb0, 1, 0);
      }
      // 침목: 0.6m마다(줄 좌표 t에 맞춰서 구획 경계에서 끊기지 않게). 도상에 반쯤 묻힌다
      for (let tt = Math.ceil(a[3] / sl.gap) * sl.gap; tt < b[3]; tt += sl.gap) {
        const f = (tt - a[3]) / (b[3] - a[3]), h = topAt(i, f); if (h.xing) continue;
        const q = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], yb = h.y + bedAt(i, f) + (r.world && !OB ? Math.max(0.015 - sl.th / 2, -(1 - dipK(r, tt)) * 0.16) : -(1 - dipK(r, tt)) * 0.16); /* 건널목 22m 안에서는 레일이 길 높이로 내려가며 침목이 자갈 밑에 묻혀 사라졌다: 윗면을 자갈 위 1.5cm 밑으로는 안 내린다(2026-12-28, 둘러보다 찾음) */
        for (let kk = 0; kk < oA.length; kk++) { const o = oA[kk] + (oB[kk] - oA[kk]) * f, n = [s[0] + (s1[0] - s[0]) * f, s[1] + (s1[1] - s[1]) * f]; B[OB ? 'obox' : 'slab']([q[0] + n[0] * o, q[1] + n[1] * o], s, OB ? 1.2 : sl.L / 2, sl.w / 2, yb - sl.th / 2, yb + sl.th / 2, OB ? COL.wood : COL.sleeper); /* 철교는 나무 橋まくらぎ. 자갈에 묻힌 것은 밑면을 뺀다 */ }
      }
      // 레일: 토막마다 곧은 막대(4m). 침목 위. 건널목은 길 바닥에서 4cm
      const da9 = (1 - dipK(r, a[3])) * 0.16, db9 = (1 - dipK(r, b[3])) * 0.16, y0a = ha.xing ? ha.y - 0.02 : ha.y + ra0 + sl.th / 2 - da9, y0b = hb.xing ? hb.y - 0.02 : hb.y + rb0 + sl.th / 2 - db9, ra = ha.xing ? TRK.xing + 0.02 : rail.h, rb = hb.xing ? TRK.xing + 0.02 : rail.h; (c.trk ||= []).push([r.N, a[3], a[0], a[1], y0a + ra, s[0], s[1], oA, b[3], b[0], b[1], y0b + rb, s1[0], s1[1], oB]); // 열차가 달리는 자리(cars/trainview.js)
      for (let kk = 0; kk < oA.length; kk++) for (const g of [-half, half]) {
        const k = oA[kk] + g, k1 = oB[kk] + g, pa = [a[0] + s[0] * k, a[1] + s[1] * k], pb = [b[0] + s1[0] * k1, b[1] + s1[1] * k1], w = rail.w / 2, sa = [s[0] * w, s[1] * w];
        const A0 = [pa[0] + sa[0], pa[1] + sa[1]], A1 = [pa[0] - sa[0], pa[1] - sa[1]], B0 = [pb[0] + sa[0], pb[1] + sa[1]], B1 = [pb[0] - sa[0], pb[1] - sa[1]];
        B.quad(W3(A0, y0a + ra), W3(A1, y0a + ra), W3(B1, y0b + rb), W3(B0, y0b + rb), COL.head); // 윗면
        B.quad(W3(A1, y0a), W3(B1, y0b), W3(B1, y0b + rb), W3(A1, y0a + ra), COL.rail); B.quad(W3(B0, y0b), W3(A0, y0a), W3(A0, y0a + ra), W3(B0, y0b + rb), COL.rail); // 옆면
      }
      // 「선로 겉모습 2차」 둑·고가 위 양옆: 콘크리트 방음벽(고가 SND.v, 둑 SND.b 높이). 철교(물 위)는 난간
      const tm = (a[3] + b[3]) / 2, g = gapAt(tm), z = (a[2] + b[2]) / 2;
      if ((z >= gnd || g === 'span' || g === 'water') && !(r.world && onPlat(r, tm))) { // 승강장 자리는 등벽이 대신한다
        const sa2 = side(i), sb2 = side(i + 1);
        for (const sg of [-1, 1]) {
          if (openAt(r, sg, tm)) continue; // 넓은 승강장이 붙은 쪽
          const o0 = sg * (HALF - SND.th), o1 = sg * HALF, A0 = [a[0] + sa2[0] * o0, a[1] + sa2[1] * o0], A1 = [a[0] + sa2[0] * o1, a[1] + sa2[1] * o1], B0 = [b[0] + sb2[0] * o0, b[1] + sb2[1] * o0], B1 = [b[0] + sb2[0] * o1, b[1] + sb2[1] * o1];
          if (g === 'water') { // 난간: 기둥 2m마다 + 위·가운데 가로대
            const mid = (A, Bq) => [(A[0] + Bq[0]) / 2, (A[1] + Bq[1]) / 2], pa = mid(A0, A1), pb = mid(B0, B1), u2 = [(pb[0] - pa[0]) / L, (pb[1] - pa[1]) / L], mm = mid(pa, pb), ym = (ha.y + hb.y) / 2;
            for (const h of [SND.rail - 0.05, SND.rail / 2]) B.obox(mm, u2, L / 2 + 0.03, 0.03, ym + h - 0.03, ym + h + 0.03, COL.fence);
            for (let tt = Math.ceil(a[3] / 2) * 2; tt < b[3]; tt += 2) { const f = (tt - a[3]) / (b[3] - a[3]); B.obox([pa[0] + (pb[0] - pa[0]) * f, pa[1] + (pb[1] - pa[1]) * f], u2, 0.04, 0.04, ym, ym + SND.rail, COL.fence); }
            continue;
          }
          const H = z >= via ? SND.v : SND.b, yA = ha.y, yB = hb.y, aux0 = B.aux; B.aux = 13; // 노출 콘크리트 무늬(buildings/walls.js 13)
          B.quad(W3(A0, yA), W3(B0, yB), W3(B0, yB + H), W3(A0, yA + H), COL.snd); B.quad(W3(B1, yB), W3(A1, yA), W3(A1, yA + H), W3(B1, yB + H), COL.snd); // 안·바깥 면
          B.quad(W3(A0, yA + H), W3(B0, yB + H), W3(B1, yB + H), W3(A1, yA + H), COL.snd); B.aux = aux0; // 위
        }
      }
    }
    if (r.world) catenary(r, P, topAt, side);
    // 울타리: 띠 가장자리(±FEN.off)를 따라. 길이 건너는 자리·밑으로 지나는 자리·물 위는 끊는다. 기둥은 선로 가운데가 이 구획 것인 자리만, 기둥 사이는 그 가운데가 이 구획 것인 칸만(구획 경계에서 끊기지 않게)
    const zAt = tt => { let i = 0; while (i + 2 < P.length && P[i + 1][3] < tt) i++; const f = (tt - P[i][3]) / (P[i + 1][3] - P[i][3]); return P[i][2] + (P[i + 1][2] - P[i][2]) * f; }, bankAt = tt => { const z = zAt(tt); return z >= gnd && z < via; };
    const T0 = P[0][3], T1 = P[P.length - 1][3], at = tt => { let i = 0; while (i + 2 < P.length && P[i + 1][3] < tt) i++; const f = (tt - P[i][3]) / (P[i + 1][3] - P[i][3]); return { q: [P[i][0] + (P[i + 1][0] - P[i][0]) * f, P[i][1] + (P[i + 1][1] - P[i][1]) * f], s: side(i) }; };
    const tts = []; for (let tt = Math.ceil(T0 / FEN.post) * FEN.post; tt <= T1; tt += FEN.post) tts.push(tt);
    for (const g of r.gaps) if (g[2] === 'over' || g[3]?.sd) for (const t of g[3]?.sd ? [...g[3].sd[1], ...g[3].sd[-1]] : [g[0], g[1]]) if (t > T0 && t < T1 && !tts.some(v => Math.abs(v - t) < 0.3)) tts.push(t); // 묶음 4: 다리 옆까지 울타리를 잇는다(다리 양 끝에 기둥 하나씩)
    // 밑으로 다른 선로가 지나는 자리(2026-12-27, 갈아타는 계단을 걸어 보다 찾음): 고가의 울타리가 밑 노선의 선로와 승강장을 가로질렀다. 쪽마다 울타리 선이 그 노선의 띠 안에 드는 토막을 끊고, 끊는 끝에 기둥을 하나 더 세워 그 노선의 울타리와 만나게 한다
    const lowX = { 1: [], [-1]: [] }; if (r.world && spec.rails.length > 1) for (const z of spec.rails) { if (z === r) continue; const S9 = []; for (let i = 0; i + 1 < z.pts.length; i++) { const m = z.pts[i], n = z.pts[i + 1], zr = zAt(Math.max(T0, Math.min(T1, near9(P, m)))); if (zr >= via && Math.min(m[2], n[2]) < zr - 3) S9.push([m, n]); } if (!S9.length) continue; const W9 = z.half - 0.2;
      for (const sg of [-1, 1]) { const inn = t => { const { q, s } = at(t), x = q[0] + s[0] * FEN.off * sg, y = q[1] + s[1] * FEN.off * sg; return S9.some(([m, n]) => { const dx = n[0] - m[0], dy = n[1] - m[1], f = Math.max(0, Math.min(1, ((x - m[0]) * dx + (y - m[1]) * dy) / (dx * dx + dy * dy || 1e-9))); return Math.hypot(x - m[0] - dx * f, y - m[1] - dy * f) < W9; }); };
        let t0 = null, was = inn(T0); if (was) t0 = T0; for (let t = T0 + 2; ; t += 2) { const t1 = Math.min(T1, t), now = inn(t1); if (now !== was) { let lo = Math.max(T0, t - 2), hi = t1; for (let k = 0; k < 8; k++) { const m = (lo + hi) / 2; if (inn(m) === was) lo = m; else hi = m; } if (now) t0 = (lo + hi) / 2; else { lowX[sg].push([t0, (lo + hi) / 2]); t0 = null; } was = now; } if (t1 >= T1) break; } if (t0 !== null) lowX[sg].push([t0, T1]); } }
    for (const sg of [-1, 1]) for (const g of lowX[sg]) for (const t of g) if (t > T0 && t < T1 && !tts.some(v => Math.abs(v - t) < 0.05)) tts.push(t);
    const UO = (t, sg) => !!(r.under && r.under.get(Math.floor(t / PR.step))?.open?.(sg)); if (r.under) for (const z of r.under.values()) for (const sg of [-1, 1]) if (z.open(sg)) for (const [t, d] of [[z.a, -0.1], [z.b, 0.1]]) if (!UO(t + d, sg) && t > T0 && t < T1 && !tts.some(v => Math.abs(v - t) < 0.05)) tts.push(t); // 고가 밑의 가게·주차장이 옆길에 닿은 쪽(roads/underrail.js): 울타리를 그 칸의 끝에서 끊는다
    tts.sort((p, q) => p - q);
    for (const sg of [-1, 1]) {
      // 비스듬히 건너는 길: 띠 가장자리에서는 길을 만나는 자리가 가운데와 다르다(2026-12-25, 예오스: 도로에 뭐가 자꾸 튀어나오네. 가운데의 자리로만 끊어서 울타리가 차도 한가운데까지 나왔다)
      const gapF = t => { if (lowX[sg].some(g => t > g[0] + 1e-3 && t < g[1] - 1e-3)) return true; for (const g of r.gaps) { if (g[3]?.sd) { if (t > g[3].sd[sg][0] && t < g[3].sd[sg][1]) return true; continue; } const t0 = t - (r.world && g[3] && g[3].q ? g[3].q * FEN.off * sg : 0); if (t0 > g[0] && t0 < g[1]) return true; } return false; };
      let prev = null;
      for (const tt of tts) {
        if (gapF(tt) || bankAt(tt) || (r.world && (onPlat(r, tt) || inHall(r, tt) || ((r.sta || []).some(q => q.hall && q.hall.side && Math.abs(tt - q.hall.s) < 1))))) { prev = null; continue; } if (UO(tt - 0.05, sg) && UO(tt + 0.05, sg)) { prev = null; continue; } // 둑 구간은 옹벽이 띠 가장자리라 울타리가 없다(띠 10m가 되며 울타리와 옹벽이 같은 선)
        const cut = cutDepth(zAt(tt)) < -0.3, off = FEN.off - (cut ? CUT.th / 2 : 0), { q, s } = at(tt), p = [q[0] + s[0] * off * sg, q[1] + s[1] * off * sg], gp = G(p[0], p[1]) + (cut ? CUT.cap : 0); // 묶음 4: 깎은 구간에서는 옹벽 위(가운데)에 선다
        if (own(q)) B.cyl(p, gp - 0.1, gp + FEN.h, 0.032, 0.032, 6, COL.fence);
        if (prev && !gapF((tt + prev[2]) / 2) && !UO((tt + prev[2]) / 2, sg) && own(at((tt + prev[2]) / 2).q)) {
          const [p0, g0] = prev, d = [p[0] - p0[0], p[1] - p0[1]], l = Math.hypot(d[0], d[1]);
          if (l > 1e-3) { const uu = [d[0] / l, d[1] / l], mm = [(p[0] + p0[0]) / 2, (p[1] + p0[1]) / 2], ym = (gp + g0) / 2; if (r.world && c.segs) c.segs.push([p0, p, [Math.min(gp, g0) - 1.6, Math.max(gp, g0) + 1.4]]); /* 울타리는 못 지나간다(2026-12-26) */ B.bar(mm, uu, l / 2, 0.022, ym + FEN.h - 0.045, ym + FEN.h, COL.fence); for (const wh of FEN.wires) B.bar(mm, uu, l / 2, 0.006, ym + wh - 0.006, ym + wh + 0.006, COL.fence); }
        }
        prev = [p, gp, tt];
      }
    }
  }
}
