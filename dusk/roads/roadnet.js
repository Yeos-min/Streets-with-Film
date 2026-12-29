// 도로망(1단계, 2026-12-11): 교차점과 길의 그래프에서 차도·보도·교차로 모퉁이·블록 다각형을 만든다.
// 근거는 맨 위 폴더의 `조사_도시구획.md`. 수치는 그 문서의 [제안]에서 Claude가 고른 것이다(예오스가 정한 값 아님).
// 좌표는 2D (x=동, y=북), m. three.js를 쓰지 않는 순수 계산이다(삼각형으로 바꾸기는 roads/surface.js).
//
// 자료 구조
//   spec = { bounds: [x0, x1, y0, y1], nodes: { 이름: [x, y] }, roads: [{ cls: 'A'|'B'|'C'|'D', path: [이름, …] }] }
//     「2단계 준비」(2026-12-14): roads[].tag = 길 조각의 속성(설계_길그물.md 10-1. 없으면 안 준다) → edge.tag.
//     rim = 맵 경계가 네모가 아닐 때(변형된 도시의 구획 창) 경계 위 교차점의 이름을 둘레 순서(반시계)로. 네 귀 '_sw'·'_se'·'_ne'·'_nw'의 자리도 nodes에 들어 있다. 없으면 전처럼 bounds의 네모가 경계다
//     「새 뼈대」(2026-12-22, city/world/worldgen.js) spec.loose면: roads[].C = 길마다의 단면(폭이 길마다 다르다. X 길에 폭을 주면 선로 띠처럼 비워 둔다), 막다른 끝(길 하나만 닿는 교차점), 짧은 토막 옆에서는 모퉁이를 덜 깎기(nd.k), 창에 잘린 짧은 토막은 건너뛰기
//   교차점 node = { id, p, out: [반쪽 길…](반시계 순), sec: [모퉁이…] }
//   길 edge = { a, b, cls, d(방향), n(왼쪽), L(길이), T: [a 쪽, b 쪽](교차로가 차지하는 길이) }
//   반쪽 길 h = 교차점에서 나가는 쪽으로 본 길 { e, end, d, n }
//   모퉁이 sec[i] = out[i]와 out[i+1] 사이: 연석 선(curb)과 대지 경계 선(row)
// 맵 경계는 폭 0인 'X' 길로 넣는다. 그래서 맵 끝에서 잘린 길과 가장자리 블록도 같은 계산으로 나온다.

export const CURB_H = 0.15;   // 보도·대지가 차도보다 높은 만큼
export const STONE = 0.18;    // 연석 돌 윗면 폭

// 등급. carr: 차도 반폭, walk: 보도 폭, median: 중앙분리대 폭, code: 차선 표시 종류(바닥 셰이더), rank: 모퉁이 표의 줄
// A 4차선 간선(3.25m×4 + 분리대 1.0 + 길어깨 1.5×2, 보도 3.5) = 24m / B 2차선(3.0m×2 + 길어깨 1.5×2, 보도 3.0) = 15m
// C 구획도로 6m(보도 없음, 흰 선) / D 골목 4m(표시 없음)
// 「대로 폭」(2026-12-13, 예오스: A·B 둘 다 길어깨 1.5m, 표시 없음) 길어깨는 자전거가 다니는 자리다(자전거 통행대의 폭 1.5m. 조사/2026-12-13_필지나누기_대로폭.md). 흰 바깥선만 긋고 자전거 표시는 없다.
//   길어깨 폭을 바꾸면 같이 바꿀 곳: fx/floor.js의 바깥선(c - SHOULDER), city/farcity.js의 HALF. 차의 정지선 거리(cars/citytraffic.js)는 이 표에서 계산한다.
export const SHOULDER = 1.5;
export const CLS = {
  A: { carr: 8.5, walk: 3.5, median: 1.0, code: 2, rank: 0 },
  B: { carr: 4.5, walk: 3.0, median: 0, code: 1, rank: 1 },
  C: { carr: 3.0, walk: 0, median: 0, code: 3, rank: 2 },
  D: { carr: 2.0, walk: 0, median: 0, code: 4, rank: 3 },
  S: { carr: 1.25, walk: 0, median: 0, code: 4, rank: 3 }, // 「계단길 등급」(2026-12-13, 예오스: 계단길 전용 길 등급을 새로 만들어 폭 2~3m로) 계단길 2.5m(표시 없음). 차는 못 다닌다. 폭 2.5m는 Claude가 정했다
  X: { carr: 0, walk: 0, median: 0, code: 0, rank: 3 },
};
// 「좁아지는 구간」(2단계 3-1, 2026-12-14. 예오스: 4차로가 한 구간 2차로로, 줄어든 자리는 넓은 보도. 길 폭 안에 둔다 = J4): 길이 차지하는 폭은 4차로와 같은 24m이고
//   차도는 2차로와 같다(3.0m×2 + 길어깨 1.5×2 = 9m), 남은 자리가 보도다(7.5m씩). 모퉁이 표는 4차로 줄(rank 0)이라 블록·필지의 선이 4차로일 때와 같다.
//   길 그물에서는 등급 B인 길에 tag.wide가 붙은 것이다(edge.cls는 'B', edge.C가 이것). 차도 9m·보도 7.5m는 Claude가 정했다(설계 6-1의 제안은 차도 약 7m·보도 약 8.5m: 길어깨와 차선 표시를 2차로와 같게 하려고 9m로 했다)
export const CLS_WIDE = { carr: 4.5, walk: 7.5, median: 0, code: 1, rank: 0 };
// 모퉁이 깎기(隅切り) 길이: 두 길의 등급으로. 도로구조령 해설의 표(1급끼리 12, 2급 10, 3급 5, 4급 3)에서 A=2급, B=3급, C=4급으로 읽었다.
// 표의 길이를 모퉁이에서 각 길을 따라 잰 길이로 썼다(밑변 길이일 수도 있다. 원문 그림은 확인하지 못했다). 골목 2m는 확인하지 못한 값이다.
const LEG = [[10, 5, 3, 2], [5, 5, 3, 2], [3, 3, 3, 2], [2, 2, 2, 2]];
const NO_CUT = (120 * Math.PI) / 180; // 이 각도 이상 벌어진 모퉁이는 깎지 않는다
// 연석 곡선 반경: 둘 다 보도가 있으면 6m(간선끼리 10m), 105도 넘게 벌어지면 4/3배. 한쪽만 보도가 있으면 보도 폭쯤(3.5m). 둘 다 없으면 깎은 선이 그대로 차도 끝.
const radius = (Ci, Cj, th) => (Ci.walk > 0 && Cj.walk > 0 ? (Ci.rank === 0 && Cj.rank === 0 ? 10 : 6) * (th > (105 * Math.PI) / 180 ? 4 / 3 : 1) : Ci.walk > 0 || Cj.walk > 0 ? 3.5 : 0);

import { splitRailBlocks, railZAt, cutDepth } from './railsplit.js'; import { split as cutLine } from '../lots/parcels.js'; import { gateAt } from '../cars/trains.js';
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const crs = (a, b) => a[0] * b[1] - a[1] * b[0], dot = (a, b) => a[0] * b[0] + a[1] * b[1], len = a => Math.hypot(a[0], a[1]);
const area = r => { let s = 0; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
// 「몰린 횡단보도」 두 다각형이 겹치나(변끼리 만나거나 한쪽 꼭짓점이 다른 쪽 안에 있다)
const CW = { short: 30 }; // 예오스가 정한 값(30m)
const inPoly = (r, p) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < a[0] + ((p[1] - a[1]) * (b[0] - a[0])) / (b[1] - a[1])) c = !c; } return c; };
const segX = (p, q, r, t) => { const d1 = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]), d2 = (q[0] - p[0]) * (t[1] - p[1]) - (q[1] - p[1]) * (t[0] - p[0]), d3 = (t[0] - r[0]) * (p[1] - r[1]) - (t[1] - r[1]) * (p[0] - r[0]), d4 = (t[0] - r[0]) * (q[1] - r[1]) - (t[1] - r[1]) * (q[0] - r[0]); return d1 * d2 < 0 && d3 * d4 < 0; };
const polysMeet = (A, B) => { for (let i = 0; i < A.length; i++) for (let j = 0; j < B.length; j++) if (segX(A[i], A[(i + 1) % A.length], B[j], B[(j + 1) % B.length])) return true; return inPoly(B, A[0]) || inPoly(A, B[0]); };
const same = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) < 1e-4;
/** 겹친 점과 한 줄에 놓인 점을 뺀 고리 */
/** 스스로 꼬인 둘레에서 작은 고리를 떼어 낸다(2026-12-24): 굽은 길 안쪽 모퉁이가 엇갈리면 삼각형으로 나눌 때 블록 바닥이 엉뚱한 데(골목)까지 덮였다. 큰 고리 둘로 갈리는 것은 그대로 둔다 */
export function unknot(R, pos = false, drop = null) { // pos: 길 가운데 선으로 본 면이 반시계인 것이 확실할 때. 고리 하나가 뒤집혔으면(길 폭이 땅을 다 먹은 데) 크기와 상관없이 바로 선 고리를 남긴다(2026-12-24, 예오스: 면 뒤집혔니?)
  const A = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), ar = P => { let s = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; s += (p[0] - P[0][0]) * (q[1] - P[0][1]) - (q[0] - P[0][0]) * (p[1] - P[0][1]); } return s / 2; };
  for (let g = 0; g < 12; g++) { const n = R.length; let hit = null; for (let i = 0; i < n && !hit; i++) for (let j = i + 2; j < n; j++) { if (i === 0 && j === n - 1) continue; const p = R[i], q = R[i + 1], r = R[j], s = R[(j + 1) % n], a = A(p, q, r), b = A(p, q, s), c = A(r, s, p), e = A(r, s, q); if (a * b >= 0 || c * e >= 0) continue; const t = c / (c - e), X = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], L1 = [X, ...R.slice(i + 1, j + 1)], L2 = [X, ...R.slice(j + 1), ...R.slice(0, i + 1)], a1 = ar(L1), a2 = ar(L2), T = Math.abs(a1) + Math.abs(a2); if (pos && a1 * a2 < 0) { hit = a1 > 0 ? L1 : L2; break; } if (pos && drop && a1 > 0 && a2 > 0) { const small = a1 < a2 ? L1 : L2; if (Math.min(a1, a2) > 2) drop.push(small); hit = a1 < a2 ? L2 : L1; break; } if (Math.min(Math.abs(a1), Math.abs(a2)) > Math.max(40, 0.12 * T)) continue; hit = Math.abs(a1) > Math.abs(a2) ? L1 : L2; break; } if (!hit && pos && drop) { /* 스치듯 닿는 잘록한 데도 둘로 나눈다(2026-12-26, holescan이 찾음: 엇갈리나 안 엇갈리나가 1cm 차이로 갈려서, 한 구획은 나뉜 땅으로 보고 옆 구획은 붙은 땅으로 봐서 서로 안 지은 1,400㎡가 뚫렸다). 35cm는 Claude가 정했다 */ for (let i = 0; i < n && !hit; i++) for (let j = 0; j < n; j++) { const k = (j + 1) % n; if (j === i || k === i || (j + 1) % n === (i + n - 1) % n || k === (i + 1) % n || j === (i + 1) % n) continue; const p = R[i], a = R[j], b = R[k], x = b[0] - a[0], y = b[1] - a[1], l2 = x * x + y * y; if (l2 < 1e-6) continue; const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / l2)); if (Math.hypot(p[0] - a[0] - x * t, p[1] - a[1] - y * t) > 0.35) continue; const L1 = [], L2 = [p]; for (let q = i; ; q = (q + 1) % n) { L1.push(R[q]); if (q === j) break; } for (let q = k; q !== i; q = (q + 1) % n) L2.push(R[q]); const a1 = L1.length > 2 ? ar(L1) : 0, a2 = L2.length > 2 ? ar(L2) : 0; if (a1 < 12 || a2 < 12) continue; drop.push(a1 < a2 ? L1 : L2); hit = a1 < a2 ? L2 : L1; break; } } if (!hit) return R; R = hit; }
  return R; }
export function tidy(r, keepLine = false) {
  let o = []; for (const p of r) if (!o.length || !same(o[o.length - 1], p)) o.push(p);
  while (o.length > 1 && same(o[0], o[o.length - 1])) o.pop();
  if (keepLine) return o;
  for (let pass = 0; pass < 2; pass++) o = o.filter((b, i) => { const a = o[(i - 1 + o.length) % o.length], c = o[(i + 1) % o.length]; return Math.abs(crs(sub(b, a), sub(c, b))) > 1e-4 * (len(sub(b, a)) * len(sub(c, b)) || 1); });
  return o;
}
/** 꺾은선을 오른쪽으로 w만큼 옮긴 선(모서리는 마이터) */
export function offsetRight(line, w) {
  const nr = (a, b) => { const v = sub(b, a), l = len(v) || 1; return [v[1] / l, -v[0] / l]; };
  return line.map((p, i) => {
    const n0 = i > 0 ? nr(line[i - 1], p) : null, n1 = i + 1 < line.length ? nr(p, line[i + 1]) : null;
    if (!n0 || !n1) return add(p, n0 || n1, w);
    const k = Math.max(0.35, 1 + dot(n0, n1)); return [p[0] + ((n0[0] + n1[0]) * w) / k, p[1] + ((n0[1] + n1[1]) * w) / k];
  });
}

export function buildNet(spec) {
  const [X0, X1, Y0, Y1] = spec.bounds, nodes = new Map(), edges = [];
  const node = (id, p) => { let n = nodes.get(id); if (!n) nodes.set(id, (n = { id, p, out: [] })); return n; };
  for (const [id, p] of Object.entries(spec.nodes)) node(id, p);
  const loose = !!spec.loose, link = (ia, ib, cls, name, stair = false, tag = null, C = null, ph = null) => {
    const a = nodes.get(ia), b = nodes.get(ib); if (!a || !b) throw new Error('없는 교차점: ' + ia + ' ' + ib);
    const v = sub(b.p, a.p), L = len(v), d = [v[0] / L, v[1] / L], e = { i: edges.length, a, b, cls, C: C ? C : tag && tag.wide && cls === 'B' ? CLS_WIDE : cls === 'S' && tag && tag.sw ? { ...CLS.S, carr: tag.sw / 2 } : CLS[cls], /* 「계단길 폭」 계단길마다 tag.sw */ name, d, n: [-d[1], d[0]], L, T: [0, 0], stop: [0, 0], thru: [false, false], stair, tag, ph }; // stair: 계단길(차가 못 다닌다. 모양은 terrain.js와 netmap.js). tag: 길 조각의 속성(2단계. 지금은 null)
    edges.push(e);
    a.out.push({ e, end: 0, node: a, d, n: e.n }); b.out.push({ e, end: 1, node: b, d: [-d[0], -d[1]], n: [-e.n[0], -e.n[1]] });
  };
  for (const r of spec.roads) for (let i = 0; i + 1 < r.path.length; i++) link(r.path[i], r.path[i + 1], r.cls, r.name, !!r.stair, r.tag || null, r.C || null, r.ph || null);
  // 맵 경계: 네 귀퉁이와 경계 위의 길 끝을 둘레 순서로 이어 폭 0인 길로 넣는다
  node('_sw', [X0, Y0]); node('_se', [X1, Y0]); node('_ne', [X1, Y1]); node('_nw', [X0, Y1]);
  const E = 1e-6, per = p => (Math.abs(p[1] - Y0) < E && p[0] < X1 - E ? p[0] - X0 : Math.abs(p[0] - X1) < E && p[1] < Y1 - E ? X1 - X0 + p[1] - Y0 : Math.abs(p[1] - Y1) < E && p[0] > X0 + E ? X1 - X0 + Y1 - Y0 + X1 - p[0] : Math.abs(p[0] - X0) < E ? 2 * (X1 - X0) + Y1 - Y0 + Y1 - p[1] : -1);
  const rim = spec.rim ? spec.rim.map(id => nodes.get(id)) : [...nodes.values()].filter(n => per(n.p) >= 0).sort((a, b) => per(a.p) - per(b.p));
  rim.forEach((n, i) => { link(n.id, rim[(i + 1) % rim.length].id, 'X'); edges[edges.length - 1].rim = true; });
  const cutEnd = new Set(spec.rim || []); // 다각형 창(spec.rim)의 둘레 위 교차점: 창에 잘린 길 끝과 네 귀

  // ── 교차점마다: 반쪽 길을 반시계로 늘어놓고, 이웃한 둘 사이의 모퉁이를 계산한다 ──
  const at = (h, t, o) => [h.node.p[0] + h.d[0] * t + h.n[0] * o, h.node.p[1] + h.d[1] * t + h.n[1] * o]; // 교차점에서 길 따라 t, 왼쪽으로 o
  for (const nd of nodes.values()) {
    nd.out.sort((p, q) => Math.atan2(p.d[1], p.d[0]) - Math.atan2(q.d[1], q.d[0]));
    nd.out.forEach((h, i) => { h.i = i; });
    const k = nd.out.length; nd.real = nd.out.filter(h => h.e.cls !== 'X').length;
    if (k < (loose ? 1 : 2)) throw new Error('막다른 끝은 아직 다루지 않는다: ' + nd.id);
    nd.under = loose && nd.real === 2 && spec.rails && nd.out.some(h => h.e.tag && h.e.tag.line === 'rail') ? passRail(nd.p) : false; const bent = nd.under && (([p, q]) => p.d[0] * q.d[0] + p.d[1] * q.d[1] > -0.9985)(nd.out.filter(h => h.e.cls !== 'X')); if (bent) nd.under = false; /* 선로 밑에서 3도 넘게 굽는 길은 모퉁이를 제대로 만든다(2026-12-26, 찍은 화면에서: 바깥쪽 보도가 쐐기로 뚫렸다) */ nd.passR = !nd.under && loose && nd.real > 1 && (nd.real > 2 || bent) && !!spec.rails && nd.out.some(h => h.e.tag && h.e.tag.line === 'rail') && passRail(nd.p); nd.xing = !!spec.mains && !nd.under && !nd.passR && nd.real > 1 && !!spec.rails && nd.out.some(h => h.e.tag && h.e.tag.line === 'rail') && (nd.rk = railKind(nd.p)) === 'xing'; if (nd.passR || nd.under) nd.rk = railKind(nd.p); /* 선로를 건너는 법(city/terrain.js가 띠 안의 높이를 고르게) */
    if (spec.kAt && !cutEnd.has(nd.id)) { const k0 = spec.kAt(nd.id, nd.p); if (k0 != null) nd.k = k0; } solve(nd);
  }
  /** 둘레가 창 가에 닿나 */
  function atRim(r) { const b = spec.bounds; return !b || r.some(p => Math.min(Math.abs(p[0] - b[0]), Math.abs(p[0] - b[1]), Math.abs(p[1] - b[2]), Math.abs(p[1] - b[3])) < 1.5); }
  /** 이 점에서 길이 선로를 밑이나 위로 지나가나(건널목이면 false). 그러면 차도도 보도도 끊기지 않고 지나간다(2026-12-24, 예오스: 원래 이렇게 툭 끊기나. 전에는 선로 폭만큼이 다 차도였다) */
  function passRail(p) { const k = railKind(p); return !!k && k !== 'xing'; }
  function railKind(p) { let b = null; for (const r of spec.rails) for (const q of r.pts) { const d = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2; if (!b || d < b[0]) b = [d, r, q[3]]; } if (!b || b[0] > 36) return null; const g = b[1].gaps.find(g => b[2] > g[0] - 3 && b[2] < g[1] + 3); return g ? g[2] : null; }
  // 「새 뼈대」 두 교차로 사이가 짧으면 그 두 교차로의 모퉁이 깎기와 연석 반경을 1 → 0.6 → 0.3 → 0배로 줄인다
  if (loose && !spec.kAt) for (const k of [0.6, 0.3, 0]) { const bad = new Set(); for (const e of edges) if (e.cls !== 'X' && e.L - e.T[0] - e.T[1] < 2.2) { if (!cutEnd.has(e.a.id)) bad.add(e.a); if (!cutEnd.has(e.b.id)) bad.add(e.b); } for (const nd of bad) { nd.k = k; solve(nd); } }
  if (spec.kOnly) return new Map([...nodes.values()].filter(n => n.k != null).map(n => [n.id, n.k])); // 모퉁이를 줄이는 정도만(city/world/worldgen.js kCell)
  function solve(nd) {
    const k = nd.out.length;
    nd.sec = nd.out.map((hi, i) => (loose && k > 3 && isleTip(nd, i)) || corner(nd, hi, nd.out[(i + 1) % k])); nd.secF = null;
    // 폭 없는 선(큰 땅을 나누는 눈금 선)이 두 길 사이에 닿는 모퉁이(2026-12-24, 예오스가 짚음: 공원 모퉁이가 각지게 튀어나왔다): 선이 없는 것처럼 모퉁이를 깎고, 대지 경계만 그 선에서 나눈다
    if (loose && k > 2 && nd.real >= 2) { const zero = h => h.e.cls === 'X' && !(h.e.C.carr + h.e.C.walk > 0); if (nd.out.some(zero)) { const F = nd.sec.slice(); let any = false; for (let i = 0; i < k; i++) { const hi = nd.out[i]; if (hi.e.cls === 'X') continue; const Z = []; let j = (i + 1) % k; while (j !== i && zero(nd.out[j])) { Z.push(j); j = (j + 1) % k; } if (!Z.length || j === i || nd.out[j].e.cls === 'X') continue; const S = corner(nd, hi, nd.out[j]); let R = S.row.slice(); const gh = hi.e.C.carr + hi.e.C.walk, gz = nd.out[j].e.C.carr + nd.out[j].e.C.walk; if (!R.length) R = Math.abs(gh - gz) < 1e-3 ? [at(hi, gh * Math.tan((Math.PI - S.th) / 2), gh)] : [at(hi, 0, gh), at(nd.out[j], 0, -gz)]; R = [at(hi, Math.max(S.tri, 0) + 70, gh), ...R, at(nd.out[j], Math.max(S.trj, 0) + 70, -gz)]; /* 선이 모퉁이가 아니라 길가의 곧은 데에 닿기도 한다: 길가 선을 70m 늘여서 본다 */
      const parts = []; let okS = true; for (const z of Z) { const d = nd.out[z].d; let H = null; for (let q = 0; q + 1 < R.length; q++) { const p = sub(R[q], nd.p), v = sub(R[q + 1], R[q]), D = crs(d, v); if (Math.abs(D) < 1e-9) { if (Math.abs(crs(d, p)) < 1e-6 && dot(d, p) > 0) H = { q, P: R[q] }; continue; } const t = crs(p, v) / D, u = crs(p, d) / D; if (t > 0 && u >= -1e-6 && u <= 1 + 1e-6) { H = { q, P: add(R[q], v, Math.max(0, Math.min(1, u))) }; break; } } if (!H) { okS = false; break; } parts.push([...R.slice(0, H.q + 1), H.P]); R = [H.P, ...R.slice(H.q + 1)]; } if (!okS) continue; parts.push(R); parts[0].shift(); parts[parts.length - 1].pop(); any = true;
      const base = { ...S, curb: [], row: [], tci: 0, tcj: 0, tri: 0, trj: 0, cwi: 0, cwj: 0, wi: false, wj: false }, L = [i, ...Z]; L.forEach((q, n) => { const last = n === L.length - 1; nd.sec[q] = { ...base, hi: nd.out[q], hj: nd.out[(q + 1) % k], row: parts[n], curb: n ? [] : S.curb, ...(n ? {} : { tci: S.tci, tri: S.tri, cwi: S.cwi }), ...(last ? { tcj: S.tcj, trj: S.trj, cwj: S.cwj } : {}) }; F[q] = n ? null : S; }); } if (any) nd.secF = F; } }
    // 선로 밑·위의 갈림목(갈래 셋부터. 2026-12-25, 예오스: 선로 밑 둑은 여전히 못고쳤네): 선로 띠가 끼지 않은 것처럼 길끼리의 모퉁이를 그린다. 대지 경계(row)만 선로 띠에서 끊긴 그대로다. 전에는 선로에 비스듬한 길이 25m까지 보도 없는 맨 차도였고 길가와 땅 사이가 쐐기로 비었다
    if (nd.passR) { const F = (nd.secF || nd.sec).slice(); for (let i = 0; i < k; i++) { const hi = nd.out[i]; if (hi.e.cls === 'X') continue; let j = (i + 1) % k, wide = false; const L = [i]; while (j !== i && nd.out[j].e.cls === 'X') { if (nd.out[j].e.C.carr + nd.out[j].e.C.walk > 0) wide = true; L.push(j); j = (j + 1) % k; } if (!wide || j === i) continue; const S = corner(nd, hi, nd.out[j]);
      L.forEach((q, n) => { const o = nd.sec[q], last = n === L.length - 1; nd.sec[q] = { ...o, curb: n ? [] : S.curb, tci: n ? 0 : S.tci, tri: n ? 0 : S.tri, cwi: n ? 0 : S.cwi, tcj: last ? S.tcj : 0, trj: last ? S.trj : 0, cwj: last ? S.cwj : 0 }; F[q] = n ? null : S; }); } nd.secF = F; }
    for (const [i, h] of nd.out.entries()) {
      const prev = nd.sec[(i - 1 + k) % k], next = nd.sec[i];
      h.T = h.e.cls === 'X' || cutEnd.has(nd.id) ? 0 : Math.max(0, prev.tcj, prev.trj, next.tci, next.tri); // 교차로가 이 길을 차지하는 길이(다각형 창에 잘린 끝에서는 0: 길이 경계를 비스듬히 지나도 잘린 토막이 짧아지지 않게)
      h.tc = Math.max(0, prev.tcj, next.tci);                                           // 그중 연석 곡선이 끝나는 자리
      h.cw = Math.max(0, prev.cwj, next.cwi);                                           // 건널목을 둘 수 있는 가장 안쪽
      h.e.T[h.end] = h.T;
    }
    // 조금(6도 안) 꺾이는 점(2026-12-24, 예오스가 짚음: 보도 조각이 경계석 위로 튀어나왔다): 두 길 구간의 끝을 직각이 아니라 두 길의 가운데 각으로 빗겨 잘라 정확히 맞댄다. 안쪽이 겹치지 않고 바깥쪽 쐐기도 안 생긴다
    nd.miter = false; for (const h of nd.out) if (h.e.mit) h.e.mit[h.end] = 0; if (loose && nd.real === 2 && (k === 2 || nd.under) && !cutEnd.has(nd.id)) { const [p, q] = nd.out.filter(h => h.e.cls !== 'X'); /* 선로 밑·위로 지나는 점(nd.under)도(2026-12-28, 화면에서 찾음): 3도 안으로 꺾이면 아무도 안 메워서 고가 밑 보도에 폭 12cm(많으면 26cm)의 틈이 까만 줄로 보였다 */ if (p.T < 0.01 && q.T < 0.01 && Math.abs(p.e.C.carr - q.e.C.carr) < 1e-3 && Math.abs(p.e.C.walk - q.e.C.walk) < 1e-3 && !p.e.fl && !q.e.fl) { let th = Math.atan2(q.d[1], q.d[0]) - Math.atan2(p.d[1], p.d[0]); if (th <= 0) th += 2 * Math.PI; const m = Math.tan((Math.PI - th) / 2); if (Math.abs(m) < 0.06) { nd.miter = true; for (const [h, v] of [[p, m], [q, -m]]) (h.e.mit ||= [0, 0])[h.end] = v; } } }
  }
  /** 지나가는 길(ma → mb)의 한쪽에 작은 길 둘(hi, hj)이 한 점에 붙은 데(2026-12-24, 예오스: 길이 이게 말이 된다고 생각해? 차는 어떻게 지나가라고).
   *  둘 사이 블록의 끝은 두 길의 가장자리만 보고 정해서 지나가는 길의 차로 위까지 나왔다. 지나가는 길의 연석·대지 경계 선에서 끊고, 양쪽 모퉁이는 보통 갈림목처럼 깎는다 */
  function isleTip(nd, i) {
    const k = nd.out.length, hi = nd.out[i], hj = nd.out[(i + 1) % k]; if (hi.e.cls === 'X' || hj.e.cls === 'X') return null; const ang = h => Math.atan2(h.d[1], h.d[0]), ccw = (a, b) => { let t = ang(b) - ang(a); while (t < 0) t += 2 * Math.PI; return t; };
    let M = null; for (const ma of nd.out) for (const mb of nd.out) { if (ma === mb || [ma, mb].some(h => h === hi || h === hj || h.e.cls === 'X')) continue; const t = ccw(ma, mb), a = ccw(ma, hi), b = ccw(ma, hj); if (Math.abs(t - Math.PI) > 1.2 || !(a < b && b < t)) continue; const w = Math.min(ma.e.C.carr, mb.e.C.carr); if (w < Math.max(hi.e.C.carr, hj.e.C.carr) - 0.01) continue; if (!M || w > M.w) M = { ma, mb, w }; } if (!M) return null;
    const S0 = corner(nd, hi, hj), { ma, mb } = M, side = (p, h, sg) => { const x = p[0] - nd.p[0], y = p[1] - nd.p[1]; return sg * (x * h.n[0] + y * h.n[1]) - h.e.C.carr - h.e.C.walk; }; // sg: 우리 쪽이 ma의 왼쪽, mb의 오른쪽
    if (S0.row.every(p => side(p, ma, 1) > -0.05 && side(p, mb, -1) > -0.05) && S0.curb.every(p => side(p, ma, 1) > -0.05 && side(p, mb, -1) > -0.05)) return null; // 이미 큰길 밖이다
    // 지나가는 길이 꺾이는 데(2026-12-26): 우리 쪽 가장자리는 ma의 선에서 꺾이는 점을 지나 mb의 선으로 간다. 작은 길의 가장자리가 두 선 가운데 어느 쪽으로 나가는지는 바깥으로 꺾이면 먼저 닿는 선, 안으로 꺾이면 나중에 닿는 선.
    //   전에는 hi는 늘 mb의 선, hj는 늘 ma의 선과 만나게 해서, 거의 나란한 쪽이 걸리면 모퉁이가 갈림목 한가운데로 갔다
    const t9 = ccw(ma, mb), rev = h => ({ node: nd, d: [-h.d[0], -h.d[1]], n: [-h.n[0], -h.n[1]], e: { C: h.e.C, cls: h.e.cls, L: h.e.L } }), pickL = (a, b) => (t9 > Math.PI ? a < b : a > b);
    const cut = kf => { const k0 = nd.k; nd.k = kf; const A1 = corner(nd, hi, mb, true), A2 = corner(nd, hi, rev(ma), true), B1 = corner(nd, ma, hj, true), B2 = corner(nd, rev(mb), hj, true); nd.k = k0; const a = !pickL(A2.tri, A1.tri), b = !pickL(B2.trj, B1.trj); return [a ? A1 : A2, b ? B1 : B2, !a && !b && Math.abs(t9 - Math.PI) > 0.02]; }; // 셋째: 꺾이는 점을 지나나
    const along = (p, q) => { const u = [mb.d[0] - ma.d[0], mb.d[1] - ma.d[1]], l = Math.hypot(...u) || 1; return ((q[0] - p[0]) * u[0] + (q[1] - p[1]) * u[1]) / l; }, ct = 1 / Math.tan(t9 / 2), vx = f => at(ma, f(ma) * ct, f(ma)), vr = vx(h => h.e.C.carr + h.e.C.walk), vc = vx(h => h.e.C.carr);
    for (const kf of [nd.k ?? 1, 0.5, 0.2, 0]) { if (kf > (nd.k ?? 1)) continue; const [A, B, V] = cut(kf); if (!A.row.length || !B.row.length || !A.curb.length || !B.curb.length) continue; const gap = V ? Math.min(along(A.row[A.row.length - 1], vr), along(vr, B.row[0])) : along(A.row[A.row.length - 1], B.row[0]), gc = V ? Math.min(along(A.curb[A.curb.length - 1], vc), along(vc, B.curb[0])) : along(A.curb[A.curb.length - 1], B.curb[0]); if (gap < (V ? 0.1 : 0.6) || gc < (V ? 0.1 : 0.6)) continue; // A 는 hi 쪽 모퉁이, B 는 hj 쪽 모퉁이. 그 사이가 큰길 앞면
      const S = { nd, hi, hj, th: ccw(hi, hj), curb: [...A.curb, ...(V ? [vc] : []), ...B.curb], row: [...A.row, ...(V ? [vr] : []), ...B.row], tci: A.tci, tri: A.tri, cwi: A.cwi, tcj: B.tcj, trj: B.trj, cwj: B.cwj, wi: hi.e.C.walk > 0, wj: hj.e.C.walk > 0, wm: ma.e.C.walk > 0 || mb.e.C.walk > 0, main: ma }; if (S.tri > hi.e.L + 0.5 || S.trj > hj.e.L + 0.5) continue; /* 2026-12-26: 전에는 길이의 0.8배를 넘으면 물러나서, 다음 갈림목이 큰길 바로 밖(3m)에 있는 데서 블록 끝이 차로로 8m 들어왔다 */ return S; }
    return null;
  }
  /** real9: 거의 곧게 이어지는 두 길로 보지 않고, 두 선이 진짜 만나는 자리를 쓴다(isleTip) */
  function corner(nd, hi, hj, real9 = false) {
    let th = Math.atan2(hj.d[1], hj.d[0]) - Math.atan2(hi.d[1], hi.d[0]); if (th <= 1e-9) th += 2 * Math.PI;
    const Ci = hi.e.C, Cj = hj.e.C, ci = Ci.carr, cj = Cj.carr, gi = ci + Ci.walk, gj = cj + Cj.walk, isX = hi.e.cls === 'X' || hj.e.cls === 'X';
    if (hi === hj) { const S = { nd, hi, hj, th, curb: [at(hi, 0, hi.e.C.carr), at(hi, 0, 0) /* 가운데 점: 길 구간의 끝도 여기서 나뉜다. 없으면 1cm쯤 어긋나 막다른 끝에 가는 틈이 보였다(2026-12-27) */, at(hi, 0, -hi.e.C.carr)], row: [at(hi, 0, hi.e.C.carr + hi.e.C.walk), at(hi, 0, -hi.e.C.carr - hi.e.C.walk)], tci: 0, tcj: 0, tri: 0, trj: 0, cwi: 0, cwj: 0, wi: false, wj: false }; return S; } // 막다른 끝: 길 폭대로 네모나게 끝난다
    const S = { nd, hi, hj, th, curb: [], row: [], tci: 0, tcj: 0, tri: 0, trj: 0, cwi: 0, cwj: 0, wi: Ci.walk > 0, wj: Cj.walk > 0 };
    const k9 = nd.out ? nd.out.length : 0;
    const den = crs(hi.d, hj.d);
    if (Math.abs(th - Math.PI) < 0.1) { // 곧게 이어진다. 폭이 다르면 교차점에서 턱이 진다
      if (Math.abs(ci - cj) > 1e-3) S.curb = [at(hi, 0, ci), at(hj, 0, -cj)];
      if (Math.abs(gi - gj) > 1e-3) S.row = [at(hi, 0, gi), at(hj, 0, -gj)];
      // 「강변 벽」(2026-12-15): 조금(6도 안) 꺾여 지나가는 쪽은 대지 경계 점이 없어서, 그쪽 면의 둘레가 다음 모퉁이까지 곧은 선으로 그어진다.
      //   땅 블록은 이런 쪽이 거의 없어 그대로 두고(어긋남 0.1m 아래), 강 블록만 이 쪽에서 교차로 끝의 길 가 두 점을 지나게 한다(아래 블록의 ringW). 교차로 바닥·보도의 바깥 선과 같은 선이다
      else if (Math.abs(den) > 1e-9 && (!isX || (loose && gi > 1 && gj > 1))) S.bend = true; // 선로 띠(폭 있는 X)도 꺾인 점을 지난다(2026-12-25: 천천히 휘는 선로를 땅 둘레가 300m짜리 직선으로 잘라, 한쪽은 땅이 선로를 5m 덮고 반대쪽은 까맣게 뚫렸다)
      return S;
    }
    const meet = (oi, oj) => { // hi의 왼쪽 oi 선과 hj의 오른쪽 oj 선이 만나는 점, 각 길을 따라 잰 자리 t, s
      const p = [hi.n[0] * oi, hi.n[1] * oi], w = sub([-hj.n[0] * oj, -hj.n[1] * oj], p), t = crs(w, hj.d) / den, s = crs(w, hi.d) / den;
      if (loose && !(Math.abs(t) < 90 && Math.abs(s) < 90)) { const k = Math.max(0, Math.min(90, Number.isFinite(t) ? t : 90)), m = Math.max(0, Math.min(90, Number.isFinite(s) ? s : 90)), a = [nd.p[0] + p[0] + hi.d[0] * k, nd.p[1] + p[1] + hi.d[1] * k]; return { p: a, t: k, s: m }; } // 거의 겹친 두 길: 90m에서 끊는다
      return { p: [nd.p[0] + p[0] + hi.d[0] * t, nd.p[1] + p[1] + hi.d[1] * t], t, s };
    };
    // 「새 뼈대」 거의 곧게(34도 안) 이어지는데 차도 폭이나 길 폭이 다르면, 두 선이 만나는 자리가 아주 멀어진다. 교차점에서 턱을 지게 하고 안쪽으로 꺾인 만큼만 자른다
    // 갈래가 셋 넘고 폭이 3m 넘게 다르면 이어지는 길이 아니라 골목이 큰길에 비스듬히 붙은 것이다(2026-12-25, 예오스: 도로에 부지 튀어나오는 거 고친 거 아니었나): 두 길 가의 선이 진짜로 만나는 자리가 두 길 안에 있으면 그것을 쓴다. 전에는 모퉁이를 갈림목 옆(큰길 한가운데)에 찍어 땅이 차도로 13m 들어왔다
    const slip = loose && !isX && k9 > 2 && Math.abs(gi - gj) > 3 && Math.abs(th - Math.PI) > 0.1 && (() => { const q = meet(gi, gj); return q.t > 0 && q.s > 0 && q.t < hi.e.L * 0.98 && q.s < hj.e.L * 0.95; })();
    if (loose && !slip && !real9 && Math.abs(th - Math.PI) < 0.6 && (Math.abs(ci - cj) > 0.05 || Math.abs(gi - gj) > 0.05)) { const b = Math.max(0, Math.tan((Math.PI - th) / 2)), one = (a, c) => [at(hi, a * b, a), at(hj, c * b, -c)]; S.curb = one(ci, cj); S.row = one(gi, gj); S.tci = S.cwi = ci * b; S.tcj = S.cwj = cj * b; S.tri = gi * b; S.trj = gj * b; return S; }
    const mc = meet(ci, cj), mr = meet(gi, gj);
    Object.assign(S, { curb: [mc.p], row: [mr.p], tci: mc.t, tcj: mc.s, tri: mr.t, trj: mr.s, cwi: mc.t, cwj: mc.s });
    if (loose && isX && (hi.e.cls === 'X' ? !gi : !gj)) S.tci = S.tcj = S.tri = S.trj = S.cwi = S.cwj = 0; // 폭 없는 선(물가, 큰 땅을 나누는 선)은 길을 자르지 않는다
    if (isX && nd.under) { S.curb = []; S.tci = S.tcj = S.tri = S.trj = S.cwi = S.cwj = 0; S.pass = true; return S; } // 선로 밑·위로 지나는 길: 대지 경계만 선로 띠에서 꺾인다
    if (th > Math.PI || isX) return S; // 바깥으로 꺾인 모퉁이, 맵 경계: 그대로 만난다
    const kf = nd.k ?? 1, Lc = th < NO_CUT ? LEG[Ci.rank][Cj.rank] * kf : 0; let R = radius(Ci, Cj, th) * kf;
    if (Lc) { S.row = [add(mr.p, hi.d, Lc), add(mr.p, hj.d, Lc)]; S.tri += Lc; S.trj += Lc; }
    if (loose && R > 0 && S.wi !== S.wj) { const m = S.wi ? S.trj - S.tcj : S.tri - S.tci; R = Math.max(0, Math.min(R, (m - 0.05) * Math.tan(th / 2))); } // 한쪽만 보도(2026-12-24, 예오스가 짚음): 곡선이 보도 없는 길 쪽에서 대지 모퉁이보다 멀리 가면 돌이 쐐기로 접혀 튀어나왔다
    if (R > 0) {
      const tl = R / Math.tan(th / 2), b = add(hi.d, hj.d), bl = len(b), O = add(mc.p, b, R / Math.sin(th / 2) / bl);
      const T1 = add(mc.p, hi.d, tl), T2 = add(mc.p, hj.d, tl), a1 = Math.atan2(T1[1] - O[1], T1[0] - O[0]);
      let da = Math.atan2(T2[1] - O[1], T2[0] - O[0]) - a1; while (da > Math.PI) da -= 2 * Math.PI; while (da <= -Math.PI) da += 2 * Math.PI;
      const n = Math.max(3, Math.ceil(Math.abs(da) / (Math.PI / 16)));
      S.curb = []; for (let q = 0; q <= n; q++) { const a = a1 + (da * q) / n; S.curb.push([O[0] + R * Math.cos(a), O[1] + R * Math.sin(a)]); }
      S.tci += tl; S.tcj += tl; S.cwi += 0.35 * tl; S.cwj += 0.35 * tl; S.R = R;
    } else if (!S.wi && !S.wj) { S.curb = S.row.slice(); S.tci = S.cwi = S.tri; S.tcj = S.cwj = S.trj; } // 보도 없는 길끼리: 깎은 선이 차도 끝
    return S;
  }

  // 두 교차로가 겹치는 짧은 길(2026-12-27, 찍은 화면에서: 보도가 연석 밖으로 혀처럼 튀어나왔다): 어귀를 길에 직각인 줄 하나로 두니, 한쪽에 뾰족한 모퉁이가 있으면 멀쩡한 맞은편까지 그만큼 길어져서 옆 교차로를 덮었다. 왼쪽과 오른쪽의 어귀를 따로 두어 두 교차로가 비스듬한 줄 하나에서 맞닿게 한다. TS = [왼쪽, 오른쪽]
  if (loose) for (const e of edges) { if (e.cls === 'X' || e.T[0] + e.T[1] - e.L < 0.02 || cutEnd.has(e.a.id) || cutEnd.has(e.b.id)) continue; const hs = [e.a, e.b].map((nd, k) => nd.out.find(h => h.e === e && h.end === k)), need = (h, left) => { const nd = h.node, k = nd.out.length, S = left ? nd.sec[h.i] : nd.sec[(h.i - 1 + k) % k]; return Math.max(0, left ? S.tci : S.tcj, left ? S.tri : S.trj); }, mid = (e.T[0] + e.L - e.T[1]) / 2, cutAt = [true, false].map(left => { const lo = need(hs[0], left), hi = e.L - need(hs[1], !left); return lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, mid)); });
    hs[0].TS = cutAt; hs[1].TS = [e.L - cutAt[1], e.L - cutAt[0]]; hs.forEach((h, k) => { h.T = e.T[k] = (h.TS[0] + h.TS[1]) / 2; h.tc = Math.min(h.tc, h.T); }); }
  /** 갈래 h의 어귀 줄 위의 점. o: 왼쪽으로 */
  const mouth = (h, o) => at(h, h.TS && o ? h.TS[o > 0 ? 0 : 1] : h.T, o);

  // ── 길 구간(교차로 사이의 곧은 부분) ──
  const shortE = [], real = edges.filter(e => e.cls !== 'X'), segs = [], medians = [], marks = [], cwOf = new Map(); // cwOf: 횡단보도 → 그 교차점·갈래(몰린 횡단보도 거르기에만)
  for (const e of real) {
    const s0 = e.T[0], s1 = e.L - e.T[1];
    if (s1 - s0 < 2 && loose) { shortE.push(e); if (s1 - s0 < 0.05) continue; }
    else if (s1 - s0 < 2) throw new Error(`길이 너무 짧다: ${e.a.id}–${e.b.id} (${(s1 - s0).toFixed(1)}m)`);
    const mit = e.mit && (e.mit[0] || e.mit[1]) ? [e.mit[0], e.mit[1], Math.max(0.5, Math.min(6, (s1 - s0) / 2))] : null; // 빗긴 끝: 가로 자리 a에서 길 방향으로 a × mit 만큼. 6m 안에서 풀린다
    segs.push({ e, o: e.a.p, d: e.d, n: e.n, s0, s1, c: e.C.carr, w: e.C.walk, cls: e.cls, C: e.C, ...(mit ? { mit } : {}) });
  }
  // ── 표시: 건널목, 정지선. 좌측통행이라 교차점으로 들어오는 차는 나가는 쪽에서 보아 오른쪽(가로 자리 음수)에 있다 ──
  // 큰 교차로(A·B 갈래가 셋 이상, 신호가 있을 자리): A·B 갈래마다 건널목과 정지선.
  // B와 C가 만나는 곳: B에는 건널목만, C에는 정지선. A와 C가 만나는 곳: A는 분리대가 그대로 지나가고 표시가 없다. 골목(D)은 아무 표시도 없다.
  for (const nd of nodes.values()) {
    // 건널목 앞 정지선(2026-12-26, 둘러보다가 찾음: 가운데선이 선로를 그냥 건너갔다). 경보기 자리(gateAt)에서 35cm 앞. 비스듬한 건널목이면 가까운 쪽 모서리에 맞춘다
    if (nd.xing) { const r = nd.out.find(h => h.e.tag && h.e.tag.line === 'rail'); for (const h of nd.out) { const C = h.e.C; if (h.e.cls === 'X' || C.rank > 2 || C.shop || h.e.cls === 'S') continue; const sn = Math.max(0.5, Math.abs(crs(h.d, r.d))), s = (gateAt(r.e.C.carr) + 0.35 + Math.abs(dot(h.d, r.d)) * C.carr) / sn; if (s + 1.5 > h.e.L - h.e.T[1 - h.end]) continue; marks.push({ o: nd.p, d: h.d, n: h.n, kind: 'stop', s0: s, s1: s + 0.45, a0: -C.carr + (C.code >= 5 ? 0.25 : 0.6), a1: -C.median / 2 - 0.1 }); h.e.stop[h.end] = s + 0.45; } }
    if (nd.real < 3) continue;
    const nBig = nd.out.filter(h => h.e.cls !== 'X' && h.e.C.rank <= 1).length, sig = spec.sigs ? spec.sigs.has(nd.id) : nBig >= 3, hasC = nd.out.some(h => h.e.cls === 'C' || h.e.cls === 'S'); // 계단길(S)은 6m 길이나 골목이 비탈에서 계단이 된 것이다: 6m 길처럼 친다(2026-12-14: 흔들기로 비탈이 급해져 6m 길이 계단길이 되면 2차로의 건널목이 없어졌다)
    nd.sig = sig; if (sig && spec.sigs) nd.ax = spec.sigs.get(nd.id); // ax: 「새 뼈대」 큰길 쪽 방향
    // 새 도시: 신호 없는 갈림목의 횡단보도는 큰 길 한쪽에만(양쪽에 다 그리면 1km²에 57~83곳. 도쿄 횡단보도 표지는 88장 = 44곳쯤. 조사/2026-12-23_신호등_표지판_90-00년대.md 7절)
    const oneCw = spec.sigs && !sig ? nd.out.filter(h => h.e.C.rank <= 1 && h.e.cls !== 'X' && h.e.cls !== 'A').sort((x, y) => x.d[0] * 0.8 + x.d[1] * 0.6 - y.d[0] * 0.8 - y.d[1] * 0.6)[0] : null;
    // 앞서는 길(2026-12-26): 신호 없는 갈림목에서는 가운데선이나 차선이 교차로 안까지 이어진 쪽이 우선도로다(도로교통법 36조 2항). 어느 두 갈래인지는 city/world/worldgen.js mainOf(차와 같다). 나머지 큰길은 선다
    if (spec.mains && !sig) { const x = spec.mains.get(nd.id), f = i => nd.out.find(h => h.e.cls !== 'X' && h.d[0] * x[i] + h.d[1] * x[i + 1] > 0.9999), p = x && f(2), q = x && f(4); if (p && q && p !== q && p.e.C.code >= 5 && q.e.C.code >= 5 && !p.e.C.shop && !q.e.C.shop) { nd.main = [p, q]; nd.bend = p.d[0] * q.d[0] + p.d[1] * q.d[1] > -0.9985; } } // bend: 3도 넘게 꺾인다
    for (const h of nd.out) {
      const C = h.e.C, c = C.carr, f = { o: nd.p, d: h.d, n: h.n };
      if (nd.main && h.e.cls !== 'X' && C.code >= 5 && !C.shop && !nd.main.includes(h)) { if (h !== oneCw || !hasC) { const s = h.tc + 0.3; marks.push({ ...f, kind: 'stop', s0: s, s1: s + 0.45, a0: -c + 0.25, a1: -C.median / 2 - 0.1 }); h.e.stop[h.end] = s + 0.45; continue; } }
      if (h.e.cls === 'A' && !sig) { if (spec.mains ? nd.main && !nd.bend && nd.main.every(q => q.e.C.code === C.code) : true) h.e.thru[h.end] = true; continue; } // 꺾이는 큰길의 분리대는 roads/surface.js가 굽혀서 잇는다. 이어지는 큰길이 없으면 갈림목 앞에서 끝난다
      if (C.rank <= 1 && (sig || hasC) && !(spec.sigs && !sig && h !== oneCw)) {
        const s = h.cw + 0.4;
        { const m = { ...f, kind: 'cross', s0: s, s1: s + 3, a0: -c + 0.25, a1: c - 0.25 }; marks.push(m); cwOf.set(m, { nd, h }); }
        if (sig) { marks.push({ ...f, kind: 'stop', s0: s + 4.2, s1: s + 4.65, a0: -c + 0.25, a1: -C.median / 2 - 0.1 }); h.e.stop[h.end] = s + 4.65; }
      } else if (h.e.cls === 'C' && nBig && !h.e.C.shop) { const s = h.tc + 0.3; marks.push({ ...f, kind: 'stop', s0: s, s1: s + 0.45, a0: -c + 0.6, a1: -0.1 }); }
    }
  }
  // 「몰린 횡단보도」(2026-12-15, 예오스): ① 같은 길에서 횡단보도를 그리는 교차로 둘 사이 토막(교차점 사이 길이)이 CW.short(30m) 미만이면 그 토막에는 양 끝 다 안 그린다(바깥쪽만 남는다).
  //   ② 다른 교차로의 바닥이나 다른 횡단보도와 겹치면 그리지 않는다(아래 교차로 바닥을 만든 뒤에 거른다). 셈은 cwStats(구획마다: 교차점이 그 구획 것인 것만)
  const cwStats = { 붙은쌍: 0, 짧은토막뺌: 0, 겹쳐뺌: 0, 남음: 0 }, cwKeys = new Set();
  { const crossAt = new Map(); for (const m of marks) if (m.kind === 'cross') crossAt.set(cwOf.get(m).nd.id + '|' + cwOf.get(m).h.e.i, m);
    const own = spec.own || (() => true), drop = new Set();
    for (const e of real) { const a = crossAt.get(e.a.id + '|' + e.i), b = crossAt.get(e.b.id + '|' + e.i); if (a && b && e.L < CW.short) { if (own(e.a.p) || own(e.b.p)) cwStats.붙은쌍 += own(e.a.p) && own(e.b.p) ? 1 : 0.5; drop.add(a); drop.add(b); for (const m of [a, b]) if (own(cwOf.get(m).nd.p)) cwStats.짧은토막뺌++; } }
    for (let i = marks.length - 1; i >= 0; i--) if (drop.has(marks[i])) marks.splice(i, 1); }
  for (const e of real) if (e.C.median > 0) { const m0 = e.thru[0] ? 0 : Math.max(e.T[0], e.stop[0] + 0.6), m1 = e.L - (e.thru[1] ? 0 : Math.max(e.T[1], e.stop[1] + 0.6)); if (m1 - m0 > 1) medians.push({ e, o: e.a.p, d: e.d, n: e.n, s0: m0, s1: m1, w: e.C.median }); }

  // ── 교차로 차도, 모퉁이 보도, 연석 선 ──
  const juncs = [], walks = [], faces = [];
  for (const nd of nodes.values()) {
    if (!nd.real) continue;
    const k = nd.out.length, ring = [];
    for (const [i, h] of nd.out.entries()) {
      const c = h.e.C.carr;
      if (h.e.cls !== 'X') ring.push({ p: mouth(h, -c), e: 0 }, { p: mouth(h, 0), e: c }, { p: mouth(h, c), e: 0 });
      for (const p of nd.sec[i].curb) ring.push({ p, e: 0 });
    }
    let r = ring.filter((v, i) => !same(v.p, ring[(i + 1) % ring.length].p));
    // 조금 꺾이는 굽은 점(2026-12-24): 두 길이 점까지 다 와서(T 0) 안쪽은 겹치고 바깥쪽만 쐐기로 빈다. 안팎 넓이가 서로 지워져 안 만들어지던 것을 바깥 쐐기만 만든다
    if (loose && nd.real === 2) { const L = nd.out.map((h, i) => [h, i]).filter(q => q[0].e.cls !== 'X'), [[p, i], [q, j]] = L; if (p.T < 0.01 && q.T < 0.01) { let th = Math.atan2(q.d[1], q.d[0]) - Math.atan2(p.d[1], p.d[0]); if (th <= 0) th += 2 * Math.PI; const [h, a, g, b] = th > Math.PI ? [p, i, q, j] : [q, j, p, i]; if (Math.abs(th - Math.PI) > 0.004) { r = [{ p: nd.p.slice(), e: h.e.C.carr }, { p: at(h, 0, h.e.C.carr), e: 0 }]; for (let z = a; z !== b; z = (z + 1) % k) for (const c of nd.sec[z].curb) r.push({ p: c, e: 0 }); r.push({ p: at(g, 0, -g.e.C.carr), e: 0 }); r = r.filter((v, z) => !same(v.p, r[(z + 1) % r.length].p)); } } }
    if (nd.miter) continue; // 빗겨 맞댄 점: 따로 채울 것이 없다
    if (r.length >= 3 && Math.abs(area(r.map(v => v.p))) > (loose ? 0.002 : 0.5) /* 조금만 꺾이는 데는 교차로가 0.5㎡도 안 된다: 안 만들면 쐐기 모양 구멍이 난다(2026-12-24, 예오스가 짚음) */) juncs.push({ nd, ring: r });
    for (const S of nd.secF || nd.sec) {
      if (!S) continue; const hi = S.hi, hj = S.hj, ri = hi.e.cls !== 'X', rj = hj.e.cls !== 'X'; if (!ri && !rj) continue;
      const ci = hi.e.C.carr, cj = hj.e.C.carr, gi = ci + hi.e.C.walk, gj = cj + hj.e.C.walk;
      // 연석 세로면이 설 선(양 끝은 길 구간의 연석으로 이어진다)
      const face = tidy([...(ri ? [mouth(hi, ci)] : []), ...S.curb, ...(rj ? [mouth(hj, -cj)] : [])], true);
      if (face.length >= 2) { face.nd = nd; faces.push(face); }
      if ((!S.wi && !S.wj && !S.wm) || S.pass) continue;
      // 모퉁이 보도: 연석 선과 대지 경계 선 사이. 보도 없는 길 쪽은 그 길의 가장자리 선에서 닫힌다
      const curb = tidy([...(S.wi ? [mouth(hi, ci)] : []), ...S.curb, ...(S.wj ? [mouth(hj, -cj)] : [])], true);
      const row = tidy([...(S.wi ? [mouth(hi, gi)] : []), ...S.row, ...(S.wj ? [mouth(hj, -gj)] : [])], true);
      // 한쪽만 보도(2026-12-11 고침, 예오스: 경계석에 주황색이 보인다): 보도 없는 길 쪽에서는 연석 곡선 끝에서 대지 경계 끝까지, 그 길 가장자리를 따라 연석이 이어진다.
      // 전에는 연석 띠가 곡선 끝에서 멈추고 보도 면이 대지 경계 끝에서 비스듬히 닫혀서, 그 사이 가는 삼각형(폭 18cm, 길이 2~3m)이 비어 하늘이 보였다
      const onEdge = (R, h, a) => { const P0 = at(h, 0, a), P1 = at(h, 10, a), v = sub(P1, P0), w = sub(R, P0); return Math.abs(crs(v, w)) / len(v) < 0.05; };
      if ((S.wi || S.wm) && !S.wj && rj && curb.length >= 2 && row.length && onEdge(row[row.length - 1], hj, -cj) && !same(row[row.length - 1], curb[curb.length - 1])) curb.push(row[row.length - 1]);
      if (!S.wi && (S.wj || S.wm) && ri && curb.length >= 2 && row.length && onEdge(row[0], hi, ci) && !same(row[0], curb[0])) curb.unshift(row[0]);
      const inner = curb.length >= 2 ? offsetRight(curb, STONE) : curb, poly = tidy([...inner, ...row.reverse()]);
      if (poly.length < 3 || Math.abs(area(poly)) < 0.05) continue;
      // 뾰족하게 갈라지는 길 사이의 둥근 코(2026-12-26, holescan이 찾음): 대지 선 둘이 코 바깥(차도)에서 만나면 보도 면이 스스로 꼬여서, 코 양쪽은 뚫리고 차도 위에 세모 포장이 얹혔다. 대지 선이 코의 연석과 만나는 데까지 양쪽을 따로 깐다. 그 사이 코 끝은 땅이 연석까지 온다
      if (loose && S.wi && S.wj && S.row.length && r.length >= 3 && inner.length >= 4) {
        const J9 = r.map(v => v.p), inJ = p => { let k9 = false; for (let i = 0, j = J9.length - 1; i < J9.length; j = i++) if (J9[i][1] > p[1] !== J9[j][1] > p[1] && p[0] < ((J9[j][0] - J9[i][0]) * (p[1] - J9[i][1])) / (J9[j][1] - J9[i][1]) + J9[i][0]) k9 = !k9; return k9; };
        if (S.row.every(inJ)) {
          const hit = (p, q, back) => { const v = sub(q, p), n9 = inner.length; for (let z = 0; z + 1 < n9; z++) { const i = back ? n9 - 2 - z : z, a = inner[i], w = sub(inner[i + 1], a), den = crs(v, w); if (Math.abs(den) < 1e-9) continue; const t = crs(sub(a, p), w) / den, u = crs(sub(a, p), v) / den; if (t > 1e-6 && t < 1 && u >= 0 && u <= 1) return [i, add(p, v, t)]; } return null; }, A9 = mouth(hi, gi), Z9 = mouth(hj, -gj), h1 = hit(A9, S.row[0], false), h2 = hit(Z9, S.row[S.row.length - 1], true);
          if (h1 && h2 && h1[0] <= h2[0]) { const put = (P, h, on) => { const q = tidy(P); if (q.length >= 3 && Math.abs(area(q)) > 0.02) walks.push({ nd, hi, hj, poly: area(q) < 0 ? q.reverse() : q, stone: on ? [curb, inner] : null, f: { o: nd.p, d: h.d, n: h === hi ? h.n : [-h.n[0], -h.n[1]], c: h.e.C.carr, w: h.e.C.walk, pave: h.e.C.pave } }); }; put([...inner.slice(0, h1[0] + 1), h1[1], A9], hi, true); put([h2[1], ...inner.slice(h2[0] + 1), Z9], hj, false); continue; } } }
      const fh = S.main || (S.wi ? hi : hj); // 블록 무늬를 맞출 길
      walks.push({ nd, hi, hj, poly: area(poly) < 0 ? poly.reverse() : poly, stone: curb.length >= 2 ? [curb, inner] : null, f: { o: nd.p, d: fh.d, n: S.main || S.wi ? fh.n : [-fh.n[0], -fh.n[1]], c: fh.e.C.carr, w: fh.e.C.walk, pave: fh.e.C.pave } });
    }
  }

  // ── 블록: 길로 둘러싸인 면. 반쪽 길을 따라 왼쪽에 면을 두고 돈다(교차점에서는 시계 방향으로 바로 옆 길로) ──
  const voids = [];
  /** 길 가의 둘레 A에서 땅 둘레 B로 깎이며 빠진 조각들(2026-12-26, holescan이 찾음: 뾰족한 모퉁이를 자른 뒤 그 세모를 아무도 안 깔아 바닥이 뚫렸다). A와 B가 같이 지나는 점과 점 사이에서 갈라졌다 다시 만나는 두 줄이 한 조각이다. 선로에 드는 만큼은 뺀다(길에 드는 만큼은 길이 3cm 위에서 덮는다) */
  const lostBits = (A, B, fr, tips) => { if (A.length < 3 || B.length < 3) return; const near = (P, p) => P.findIndex(q => Math.abs(q[0] - p[0]) < 0.01 && Math.abs(q[1] - p[1]) < 0.01), ix = A.map(p => near(B, p)), i0 = ix.findIndex(v => v >= 0); if (i0 < 0) return; const n = A.length, m = B.length; let last = i0; for (let k = 1; k <= n; k++) { const i = (i0 + k) % n; if (ix[i] < 0) continue; const a = [], b = []; for (let q = last; ; q = (q + 1) % n) { a.push(A[q]); if (q === i && a.length > 1) break; } for (let q = ix[last], g = 0; q !== ix[i] && g++ < m; q = (q + 1) % m) b.push(B[q]); last = i; if (a.length === 2 && b.length <= 1) continue; const P = tidy([...a, ...b.slice(1).reverse()]); if (P.length < 3 || area(P) < 0.5 || tips.some(t => area(t) > 2 && P.filter(q => near(t, q) >= 0).length * 2 >= P.length) /* 따로 된 블록으로 둘 작은 쪽 */) continue; const dug = spec.rails && spec.rails.length && P.some(p => cutDepth(railZAt(spec.rails, p)) < -0.3), Q = dug ? tidy(unknot(offRoad(P, fr, true))) : tidy(unknot(P)); /* 깎은 선로가 아니면 고가 밑·자갈 옆이라 그대로 깐다 */ if (Q.length >= 3 && area(Q) > 0.4) voids.push(Q); } };
  /** 둘레의 꼭짓점이 제 둘레 길의 폭 안에 있으면 길 가장자리로 밀어낸다(2026-12-24, 예오스: 엄…. 큰 땅을 나누는 눈금 선끼리 만나는 점이 큰길 폭 안에 떨어지면 땅 모서리가 차로까지 나왔다) */
  /** 땅 둘레가 갈림목의 차도로 들어간 데를 자른다(2026-12-26, seamscan이 찾음): 뾰족하게 갈라지는 두 길 사이의 땅은 끝이 둥근 보도 코를 넘어 차도까지 나왔다. 들어간 점들을 테두리와 만나는 두 점으로 바꾼다. 땅이 다 갈림목 안이면 [] */
  const JR = loose ? juncs.map(j => { const q = j.ring.map(v => v.p); return { q, b: q.reduce((m, p) => [Math.min(m[0], p[0]), Math.max(m[1], p[0]), Math.min(m[2], p[1]), Math.max(m[3], p[1])], [1e9, -1e9, 1e9, -1e9]) }; }) : [];
  const offJunc = R => { for (const { q: J, b } of JR) { if (R.length < 3) return R; if (!R.some(p => p[0] > b[0] && p[0] < b[1] && p[1] > b[2] && p[1] < b[3])) continue; const deepJ = p => { if (p[0] < b[0] || p[0] > b[1] || p[1] < b[2] || p[1] > b[3]) return false; let k = false, d = 1e9; for (let i = 0, j = J.length - 1; i < J.length; j = i++) { const u = J[i], v = J[j]; if (u[1] > p[1] !== v[1] > p[1] && p[0] < ((v[0] - u[0]) * (p[1] - u[1])) / (v[1] - u[1]) + u[0]) k = !k; const x = v[0] - u[0], y = v[1] - u[1], t = Math.max(0, Math.min(1, ((p[0] - u[0]) * x + (p[1] - u[1]) * y) / (x * x + y * y || 1e-9))); d = Math.min(d, Math.hypot(p[0] - u[0] - x * t, p[1] - u[1] - y * t)); } return k && d > 0.3; };
      const I = R.map(deepJ), n = R.length; if (!I.some(Boolean)) continue; if (I.every(Boolean)) return [];
      const first = (p, z) => { let m = 1; const dx = z[0] - p[0], dy = z[1] - p[1]; for (let i = 0, j = J.length - 1; i < J.length; j = i++) { const u = J[j], x = J[i][0] - u[0], y = J[i][1] - u[1], c = dx * y - dy * x; if (Math.abs(c) < 1e-9) continue; const t = ((u[0] - p[0]) * y - (u[1] - p[1]) * x) / c, w = ((u[0] - p[0]) * dy - (u[1] - p[1]) * dx) / c; if (t > 0.001 && t < m && w >= -1e-6 && w <= 1 + 1e-6) m = t; } return [p[0] + dx * m, p[1] + dy * m]; }; // 밖의 점 p에서 안의 점 z로 갈 때 처음 만나는 테두리
      const O = []; for (let i = 0; i < n; i++) { const k = (i + 1) % n; if (!I[i]) O.push(R[i]); if (!I[i] && I[k]) O.push(first(R[i], R[k])); if (I[i] && !I[k]) O.push(first(R[k], R[i])); } R = O; } return R; };
  const RAILE = loose ? edges.filter(e => e.cls === 'X' && e.C.carr > 1 && e.tag && e.tag.line === 'rail') : [];
  const offRoad = (R, fr, railOnly) => { /* 선로 띠(2026-12-26, seamscan이 찾음: 눈금 선이 선로 가운데 점에 닿으면 땅 모서리가 선로 한가운데 찍혀서 집이 선로에 박혔다) */ const RE = RAILE.filter(e => { const g = e.C.carr + e.C.walk; return R.some(p => { const x = p[0] - e.a.p[0], y = p[1] - e.a.p[1], t = x * e.d[0] + y * e.d[1]; return t > -0.5 && t < e.L + 0.5 && Math.abs(x * e.n[0] + y * e.n[1]) < g - 0.4; }); }); if (!RE.length && !fr.some(f => f.e.cls === 'X' && !(f.e.C.carr > 0)) && !(loose && edges.some(e => e.cls !== 'X' && e.C.carr > 2 && R.some(p => { const x = p[0] - e.a.p[0], y = p[1] - e.a.p[1], t = x * e.d[0] + y * e.d[1]; return t > (e.T?.[0] || 0) + 1 && t < e.L - (e.T?.[1] || 0) - 1 /* 차로가 그려지는 구간만: 교차로 안은 모퉁이 보도가 맡는다 */ && Math.abs(x * e.n[0] + y * e.n[1]) < e.C.carr - 0.5; })))) return R; /* 2026-12-25: 폭 없는 선이 낀 블록만 보다가, 둘레의 꼭짓점이 차로 안에 든 블록도 본다. 넓은 길에 가까운 두 갈림목 사이에 낀 모퉁이가 차로 위로 10m 나왔다(시드 1 -608,273) */ const deep = (e, p) => { const x = p[0] - e.a.p[0], y = p[1] - e.a.p[1], t = x * e.d[0] + y * e.d[1]; const o = Math.abs(x * e.n[0] + y * e.n[1]); return t > -0.5 && t < e.L + 0.5 && o < e.C.carr + e.C.walk - 0.05 && !((t < 3 || t > e.L - 3) && stepAt(t < e.L / 2 ? e.a : e.b, e, o)); /* 3m(전에는 0.5m): 넓은 길이 비스듬히 붙은 좁은 길 끝에서 단이 질 때 그 턱의 점은 1~2m 안쪽이다. 턱을 파고든 점으로 알고 깎아서 강가 길 옆에 폭 10m 구멍이 났다(2026-12-25, 시드 4 (-6187,7410)) */ }, stepAt = (nd, e, o) => nd.out.filter(h => h.e.cls !== 'X').length === 1 /* 막다른 끝 */ || nd.out.some(h => h.e !== e && h.e.cls !== 'X' && o > h.e.C.carr + h.e.C.walk - 0.05) /* 넓은 길이 좁은 길로 이어지는 교차점의 턱(좁은 길 가의 점)은 넓은 길 끝에 있을 뿐 길 위가 아니다(2026-12-25) */, E = railOnly ? RE : [...RE, ...edges.filter(e => e.cls !== 'X' && R.some(p => deep(e, p)))]; /* 제 둘레 길이 아니어도 본다: 모서리와 길 사이에 작은 세모 면이 하나 더 끼기도 한다 */ for (const e of E) { const g = e.C.carr + e.C.walk, L = p => { const x = p[0] - e.a.p[0], y = p[1] - e.a.p[1]; return [x * e.d[0] + y * e.d[1], x * e.n[0] + y * e.n[1]]; }, sg = (() => { let s = 0; for (const p of R) { const [t, o] = L(p); if (Math.abs(o) >= g - 0.05) s += Math.sign(o) / (1 + Math.max(0, -t, t - e.L) + Math.abs(o) - g); } return Math.sign(s) || 1; })(), inn = R.map(p => { const [t, o] = L(p); return t > -0.5 && t < e.L + 0.5 && o * sg < g - 0.05 && Math.abs(o) < g + 1 && !(e.cls !== 'X' && (t < 3 || t > e.L - 3) && stepAt(t < e.L / 2 ? e.a : e.b, e, Math.abs(o))); }); if (!inn.some(Boolean) || inn.every(Boolean)) { if (inn.every(Boolean)) return []; continue; }
      const n = R.length, O = [], cross = (p, q) => { const a = L(p)[1] * sg - g, b = L(q)[1] * sg - g, k = Math.abs(a - b) < 1e-9 ? 0 : Math.max(0, Math.min(1, a / (a - b))) /* 2026-12-25: 거의 나란하면 만나는 점이 수십 km 밖으로 날아가 모퉁이가 사라지고 길과 땅 사이가 뚫렸다 */; return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; }; for (let i = 0; i < n; i++) { const p = R[i], q = R[(i + 1) % n], ip = inn[i], iq = inn[(i + 1) % n]; if (!ip) O.push(p); if (ip !== iq) O.push(cross(p, q)); } R = O; if (R.length < 3) return []; } return R; };
  const miterPt = S => { const g = S.hi.e.C.carr + S.hi.e.C.walk; return at(S.hi, g * Math.tan((Math.PI - S.th) / 2), g); };
  const blocks = [], seen = new Set(); const zeroX = h => h.e.cls === 'X' && !(h.e.C.carr + h.e.C.walk > 0), bendRow = S => zeroX(S.hi) || zeroX(S.hj) ? S.row /* 폭 없는 선이 닿는 자리: 그 선의 끝은 길 한가운데라 안 쓴다(2026-12-25: 강 블록 모서리가 깎여 구멍이 났다) */ : S.nd.miter && S.hi.e.cls !== 'X' && S.hj.e.cls !== 'X' ? [miterPt(S)] : [mouth(S.hi, S.hi.e.C.carr + S.hi.e.C.walk), mouth(S.hj, -(S.hj.e.C.carr + S.hj.e.C.walk))];
  for (const nd of nodes.values()) for (const h0 of nd.out) {
    if (seen.has(nd.id + ':' + h0.i)) continue;
    const ring = [], ringW = [], fronts = [], mid0 = []; let h = h0;
    for (let guard = 0; guard < 500; guard++) {
      seen.add(h.node.id + ':' + h.i);
      mid0.push(h.node.p); const e = h.e, far = h.end === 0 ? e.b : e.a, twin = far.out.find(x => x.e === e), k = far.out.length, nx = far.out[(twin.i - 1 + k) % k];
      fronts.push({ e, cls: e.C === CLS_WIDE ? 'A' : e.cls }); // 좁아지는 구간의 길가는 4차로 연도로 친다(큰 필지·높은 건물. 설계 6-1)
      ring.push(...(loose && far.sec[nx.i].bend ? bendRow(far.sec[nx.i]) : far.sec[nx.i].row).slice().reverse()); // 「새 뼈대」 길이 조금씩 휘어 가므로 땅 블록도 꺾인 점을 지난다. 그 모퉁이의 대지 경계(들어온 길 쪽 → 나갈 길 쪽)
      { const S = far.sec[nx.i]; ringW.push(...(S.bend ? bendRow(S) : S.row).slice().reverse()); } // 강 블록이면 이 둘레를 쓴다(위 corner의 bend)
      h = nx; if (h === h0) break;
    }
    const tips = [], ring0 = tidy(ring), off9 = loose ? offJunc(offRoad(ring0, fronts)) : ring0, r = loose ? unknot(tidy(off9), area(mid0) > 0, tips) : ring0, a = r.length < 3 ? 0 : area(r);
    if (a < 1) { if (loose && mid0.length >= 3 && fronts.some(f => f.cls !== 'X')) { const m = tidy(mid0), A = m.length < 3 ? 0 : area(m); if (A > 3 && A < 4000) voids.push(m); } continue; } // 음수는 맵 바깥 면. voids: 길 폭에 다 먹혀 블록이 안 생긴 좁은 면(2026-12-24, 예오스: 면 뒤집혔니? 바닥이 뚫려 있었다). 길보다 조금 낮은 포장으로 메운다
    if (loose) { let pr = 0; for (let i = 0; i < r.length; i++) pr += len(sub(r[(i + 1) % r.length], r[i])); if ((2 * a) / pr < 0.7) { for (const t of tips) if (area(t) > 12) blocks.push({ i: blocks.length, ring: t, area: area(t), fronts: fronts.filter(f => f.cls !== 'X'), around: fronts.map(f => f.e), land: (k => (k === 'railway' || k === 'station' || k === 'plaza' ? k : null))(spec.land && spec.land(t)) /* 큰 역의 고가 사이(city/world/stationyard.js)와 역 터 */, tip: true, ...(fronts.some(f => f.e.rim) && atRim(t) ? { cut: true } : {}) }); continue; } } // 길 사이에 낀 실오라기 같은 면
    const bl = { i: blocks.length, ring: r, area: a, fronts: fronts.filter(f => f.cls !== 'X') };
    if (loose) bl.around = fronts.map(f => f.e); // 둘러싼 길과 선(선로·물가·눈금 선)
    if (loose && fronts.some(f => f.e.rim) && atRim(bl.ring)) bl.cut = true; /* 둘레가 창 가에 안 닿으면 온전한 블록이다(2026-12-25: 옆길만 창에 걸린 블록이 어느 구획의 것도 아니게 되어 땅이 까맣게 뚫렸다) */ // 「새 뼈대」 창에 잘린 블록: 넓이 중심이 어디든 이 구획의 것이 아니다(온전한 것을 갖는 구획이 따로 있다)
    if (spec.land) bl.land = spec.land(r) || null; if (loose && !bl.land && !bl.fronts.length && bl.around.some(e => e.tag && e.tag.line === 'rail')) bl.land = 'railway'; /* 길에 안 닿고 선로에 둘러싸인 땅은 철도 땅 */ // 땅의 종류(2단계 3-1): 'water' 강 · 'strip' 강가의 좁은 띠(빈 땅). 필지를 나누지 않는다(lots/lots.js)
    // 「강변 벽」(2026-12-15) 강 블록의 둘레는 강변 길 가를 따라간다(물 바닥·호안·벽이 길 가에 선다).
    // 「선로」(3-2a, 2026-12-15) 선로 옆 길에 닿는 블록(통로와 그 바깥 블록)과 강변 길에 닿는 땅 블록도 같다(예오스: 강변 쪽도 같은 방식으로. 3-1부터 있던 긴 필지): 선로 옆 길은 갈림목마다 조금씩 꺾이는데 통로를 건너는 길만 닿는 갈림목은 바깥 블록 쪽이 곧게 지나가는 쪽이라,
    //   곧은 선으로 그으면 필지 나누기(lots/lots.js)가 그 변을 길로 못 알아보고 이웃 변을 멀리까지 늘였다(4.7km짜리 필지가 생겼다). 땅 블록 가운데 선로 옆 길에 안 닿는 것은 전과 같다
    if (bl.land === 'water' || fronts.some(f => f.e.tag && (f.e.tag.railside || f.e.tag.riverside))) { const rw = loose ? unknot(tidy(offJunc(offRoad(tidy(ringW), fronts))), area(mid0) > 0) : tidy(ringW), aw = area(rw); if (rw.length >= 3 && aw >= 1) { bl.ring = rw; bl.area = aw; if (loose && bl.land !== 'water') lostBits(tidy(ringW), rw, fronts, tips); } } else if (loose && bl.land !== 'water') lostBits(ring0, r, fronts, tips);
    blocks.push(bl);
    // 길 폭 때문에 둘로 갈라진 면의 작은 쪽(2026-12-24, 예오스: 면 뒤집혔니? 여기도 면이): 전에는 버려서 바닥이 뚫렸다. 따로 된 블록으로 둔다
    if (!bl.land || bl.land === 'strip' || (loose && bl.land === 'water')) { for (const t0 of tips) { const t = unknot(tidy(t0), true); if (t.length < 3 || area(t) < (bl.land === 'water' ? 12 : 2)) continue; { /* 강변 길에 닿는 블록은 위에서 둘레를 ringW로 바꾸는데, 그 둘레가 작은 쪽까지 품고 있으면 같은 땅이 두 번 나온다(2026-12-26: 시드 1 (5690, -4675)에서 건물 열두 채가 겹쳤다) */ const m = t.reduce((q, p) => [q[0] + p[0] / t.length, q[1] + p[1] / t.length], [0, 0]); let k = false; const R9 = bl.ring; for (let i = 0, j = R9.length - 1; i < R9.length; j = i++) if (R9[i][1] > m[1] !== R9[j][1] > m[1] && m[0] < ((R9[j][0] - R9[i][0]) * (m[1] - R9[i][1])) / (R9[j][1] - R9[i][1]) + R9[i][0]) k = !k; if (k) continue; } /* 강 위에서 다리와 선로가 엇갈리면 두 쪽의 세모가 한 면으로 묶인다: 작은 쪽도 강 블록으로(2026-12-26. 물이 뚫려 새까만 세모가 보였다) */ blocks.push({ i: blocks.length, ring: t, area: area(t), fronts: bl.fronts, around: bl.around, land: bl.land || (k => (k === 'railway' || k === 'station' || k === 'plaza' ? k : null))(spec.land && spec.land(t)), tip: true, ...(fronts.some(f => f.e.rim) && atRim(t) ? { cut: true } : {}) /* 큰 쪽이 창 가에 안 닿아도 이 조각은 잘렸을 수 있다(2026-12-27, ownscan이 찾음: 두 구획이 저마다 그렸다) */ }); } }
  }
  // 물가에서 끝나는 길(2026-12-26, holescan이 찾음): 길 끝은 직각인데 물가 벽이 비스듬해서 한쪽에 세모 구멍이 남았다. 벽까지 메운다
  if (loose) for (const nd of nodes.values()) { const RD = nd.out.filter(h => h.e.cls !== 'X'); if (RD.length !== 1) continue; const h = RD[0], g = h.e.C.carr + h.e.C.walk; for (const x of nd.out) { if (x.e.cls !== 'X' || !x.e.tag || x.e.tag.line !== 'coast') continue; const den = x.d[0] * h.n[0] + x.d[1] * h.n[1]; if (Math.abs(den) < 0.2) continue; const k = Math.sign(den), t = g / Math.abs(den), q = add(nd.p, x.d, t), back = dot(sub(q, nd.p), h.d); if (back > -0.05 || back < -14) continue; const P = [nd.p, add(nd.p, h.n, k * g), q]; voids.push(area(P) < 0 ? P.reverse() : P); } }
  // 선로 띠의 선(갈림목 때문에 진짜 선로에서 몇 m 비켜 있기도 하다)과 진짜 선로 밑바닥(roads/rail.js, half + 0.35) 사이의 틈(2026-12-26, holescan이 찾음)
  if (loose) for (const e of RAILE) { const g = e.C.carr + e.C.walk, m = [(e.a.p[0] + e.b.p[0]) / 2, (e.a.p[1] + e.b.p[1]) / 2]; if (spec.world && spec.world.overRiver && [e.a.p, m, e.b.p].some(p => spec.world.overRiver(p[0], p[1]))) continue;
    const foot = p => { let b = null; for (const r of spec.rails || []) for (let i = 0; i + 1 < r.pts.length; i++) { const a = r.pts[i], c = r.pts[i + 1], x = c[0] - a[0], y = c[1] - a[1], l = Math.hypot(x, y); if (l < 1e-6 || Math.abs((x * e.d[0] + y * e.d[1]) / l) < 0.9) continue; const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (l * l))), q = [a[0] + x * t, a[1] + y * t], d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < 9 && (!b || d < b.d)) b = { d, q, z: a[2] + (c[2] - a[2]) * t, h: r.half, n: [-y / l, x / l] }; } return b; }, A = foot(e.a.p), B = foot(e.b.p); if (!A || !B || cutDepth(A.z) < -0.3 || cutDepth(B.z) < -0.3) continue;
    for (const k of [1, -1]) { const o2 = F => add(F.q, F.n, (dot(F.n, e.n) < 0 ? -k : k) * (F.h + 0.3)), mt = nd => { const f = RAILE.find(f => f !== e && (f.a === nd || f.b === nd)); if (!f) return e.n; const s9 = dot(f.d, e.d) < 0 ? -1 : 1, n9 = add(e.n, f.n, s9), w = 1 + s9 * dot(e.n, f.n); return w < 0.6 ? e.n : [n9[0] / w, n9[1] / w]; } /* 꺾이는 점에서는 두 띠의 모서리가 만나는 데 */, a = add(e.a.p, mt(e.a), k * (g + 0.05)), b = add(e.b.p, mt(e.b), k * (g + 0.05)), c = o2(B), d = o2(A), da = dot(sub(a, d), e.n) * k, db = dot(sub(b, c), e.n) * k; if (da < 0.1 && db < 0.1) continue; const P = tidy(da < 0.1 ? [add(a, sub(b, a), da / (da - db)), b, c] : db < 0.1 ? [a, add(a, sub(b, a), da / (da - db)), d] : [a, b, c, d]); if (P.length >= 3 && Math.abs(area(P)) > 0.3) voids.push(area(P) < 0 ? P.reverse() : P); } }
  // 「새 뼈대」 강 블록을 단면의 띠로 나누고(city/world/riverbank.js), 길가에 건물이 서는 띠('lots')는 뒤가 강인 블록으로 떼어 낸다. oc: 어느 구획의 것인지는 원래 블록의 자리로 정한다
  if (loose && spec.river) { const cen = r => { let x = 0, y = 0, a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length], w = (p[0] - r[0][0]) * (q[1] - r[0][1]) - (q[0] - r[0][0]) * (p[1] - r[0][1]); a += w; x += (p[0] + q[0] - 2 * r[0][0]) * w; y += (p[1] + q[1] - 2 * r[0][1]) * w; } return [r[0][0] + x / (3 * a), r[0][1] + y / (3 * a)]; };
    for (const bl of blocks.slice()) { if (bl.land !== 'water' || bl.cut) continue; const q = spec.river(bl.ring); if (!q) continue; bl.parts = q; const oc = cen(bl.ring); for (const z of q) if (z.k === 'lots' && z.a > 120) { z.block = true; const c = cen(z.poly); blocks.push({ i: blocks.length, ring: z.poly, area: z.a, land: null, riverBack: true, oc, oring: bl.ring, look: spec.look(c[0], c[1]), around: bl.around, fronts: bl.fronts.filter(f => { const e = f.e, m = [(e.a.p[0] + e.b.p[0]) / 2, (e.a.p[1] + e.b.p[1]) / 2]; return z.poly.some(p => { const x = p[0] - e.a.p[0], y = p[1] - e.a.p[1], t = x * e.d[0] + y * e.d[1]; return t > -1 && t < e.L + 1 && Math.abs(Math.abs(x * e.n[0] + y * e.n[1]) - e.C.carr - e.C.walk) < 0.6; }); }) }); } } }
  // 「선로 옆 필지」(3-2a 뒤): 선로 통로 블록을 선로 띠로 갈라 양옆 띠 블록(뒤 변이 선로 울타리)과 가운데 선로 띠 블록으로(roads/railsplit.js)
  const railStats = {}, blocks2 = spec.rails && spec.rails.length && spec.railLots !== false ? splitRailBlocks(blocks, spec.rails, railStats) : blocks;
  // 다듬다 잃은 조각이 블록까지 통째로 덮은 것(2026-12-27, 걷는 높이와 그린 바닥을 견주다 찾음: 0.96ha짜리 판이 동네를 덮고 있다가 비탈에서 집 마당 위로 1.3m 솟았다): 4m 칸으로 나눠 블록에 든 칸은 뺀다
  { const inR = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if (a[1] > y !== b[1] > y && x < a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1])) c = !c; } return c; }, inB = (x, y) => blocks.some(b => inR(b.ring, x, y));
    for (let k = voids.length - 1; k >= 0; k--) { const v = voids[k]; if (Math.abs(area(v)) < 40) continue; const xs = v.map(p => p[0]), ys = v.map(p => p[1]), a0 = Math.min(...xs), a1 = Math.max(...xs), b0 = Math.min(...ys), b1 = Math.max(...ys), st = 4, keep = []; let hit = 0; for (let x = Math.floor(a0 / st) * st; x < a1; x += st) for (let y = Math.floor(b0 / st) * st; y < b1; y += st) if (inR(v, x + st / 2, y + st / 2) && inB(x + st / 2, y + st / 2)) hit++; if (hit * st * st < Math.abs(area(v)) * 0.2) continue;
      let L = [area(v) < 0 ? v.slice().reverse() : v]; for (let x = Math.floor(a0 / st) * st + st; x < a1; x += st) L = L.flatMap(P => cutLine(P, [x, 0], [0, 1])); for (let y = Math.floor(b0 / st) * st + st; y < b1; y += st) L = L.flatMap(P => cutLine(P, [0, y], [1, 0])); const mid9 = P => [P.reduce((t, p) => t + p[0], 0) / P.length, P.reduce((t, p) => t + p[1], 0) / P.length]; for (const P of L) { const c = mid9(P), T9 = [c, ...P.map(p => [p[0] + (c[0] - p[0]) * 0.06, p[1] + (c[1] - p[1]) * 0.06])].map(p => inB(p[0], p[1])); if (T9.every(Boolean)) continue; if (!T9.some(Boolean)) { keep.push(P); continue; } /* 걸친 칸은 0.8m로 더 나눠 블록 밖만 */ let S = [P]; const X0 = Math.min(...P.map(p => p[0])), X1 = Math.max(...P.map(p => p[0])), Y0 = Math.min(...P.map(p => p[1])), Y1 = Math.max(...P.map(p => p[1])); for (let x = X0 + 0.8; x < X1; x += 0.8) S = S.flatMap(q => cutLine(q, [x, 0], [0, 1])); for (let y = Y0 + 0.8; y < Y1; y += 0.8) S = S.flatMap(q => cutLine(q, [0, y], [1, 0])); for (const q of S) { const m = mid9(q); if (!inB(m[0], m[1])) keep.push(q); } } voids.splice(k, 1, ...keep); } }
  // ② 다른 교차로 바닥·다른 횡단보도와 겹치는 횡단보도를 뺀다(네모를 10cm 줄여서 본다: 맞닿기만 한 것은 둔다)
  { const own = spec.own || (() => true), rectOf = m => { const P = (t, a) => [m.o[0] + m.d[0] * t + m.n[0] * a, m.o[1] + m.d[1] * t + m.n[1] * a]; return [P(m.s0 + 0.1, m.a0 + 0.1), P(m.s1 - 0.1, m.a0 + 0.1), P(m.s1 - 0.1, m.a1 - 0.1), P(m.s0 + 0.1, m.a1 - 0.1)]; };
    const cws = marks.filter(m => m.kind === 'cross'), R = new Map(cws.map(m => [m, rectOf(m)])), gone = new Set();
    for (const m of cws) {
      const r = R.get(m); let hit = juncs.some(j => j.nd !== cwOf.get(m).nd && polysMeet(r, j.ring.map(v => v.p)));
      if (!hit) hit = cws.some(o => o !== m && !gone.has(o) && polysMeet(r, R.get(o)));
      if (hit) { gone.add(m); if (own(cwOf.get(m).nd.p)) cwStats.겹쳐뺌++; }
    }
    for (let i = marks.length - 1; i >= 0; i--) if (gone.has(marks[i])) marks.splice(i, 1);
    for (const m of marks) if (m.kind === 'cross' && own(cwOf.get(m).nd.p)) cwStats.남음++;
    for (const m of marks) if (m.kind === 'cross') { const { h } = cwOf.get(m); cwKeys.add(h.e.i + '_' + h.end); } } // cwKeys: 남은 횡단보도의 갈래(roads/furniture.js가 가드파이프·볼라드 자리를 맞춘다)
  return { spec, bounds: { x0: X0, x1: X1, y0: Y0, y1: Y1 }, nodes, edges, real, segs, medians, marks, juncs, walks, faces, voids, blocks: blocks2, at, railStats, cwStats, cwKeys, shortE };
}

/** 신호 교차로에서 갈래 h가 큰길 쪽 신호를 따르는가. 새 도시는 nd.ax, 옛 도시는 줄 번호(mainV) */
export const sigMain = (nd, h, mainV) => { const x = nd.ax; if (x) return Math.max(h.d[0] * x[2] + h.d[1] * x[3], h.d[0] * x[4] + h.d[1] * x[5]) > 0.97; const [k, m] = nd.id.split('_').map(Number); return (Math.abs(h.d[1]) > Math.abs(h.d[0])) === mainV(k, m); };
/** 점에서 차도(길 구간과 교차로)까지의 거리. 차도 안이면 0 */
export function carrDist(net, x, y, cap = 1e9) { // cap: 이 거리 넘는 것은 따지지 않는다(큰 그물에서 빠르게)
  let m = cap;
  for (const s of net.segs) {
    const px = x - s.o[0], py = y - s.o[1], t = px * s.d[0] + py * s.d[1], a = Math.abs(px * s.n[0] + py * s.n[1]);
    const d = Math.hypot(Math.max(s.s0 - t, t - s.s1, 0), Math.max(a - s.c, 0)); if (d < m) m = d; if (m === 0) return 0;
  }
  for (const j of net.juncs) {
    const r = j.ring; let inside = false, dm = 1e9;
    const bb = j.bb || (j.bb = r.reduce((b, v) => [Math.min(b[0], v.p[0]), Math.max(b[1], v.p[0]), Math.min(b[2], v.p[1]), Math.max(b[3], v.p[1])], [1e9, -1e9, 1e9, -1e9]));
    if (x < bb[0] - m || x > bb[1] + m || y < bb[2] - m || y > bb[3] + m) continue;
    for (let i = 0, k = r.length - 1; i < r.length; k = i++) {
      const a = r[i].p, b = r[k].p;
      if ((a[1] > y) !== (b[1] > y) && x < a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1])) inside = !inside;
      const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1e-9))); dm = Math.min(dm, Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t));
    }
    if (inside) return 0; if (dm < m) m = dm;
  }
  return m;
}

/** 평면도(SVG 글). 확인용: 블록·차도·보도·표시를 위에서 본 그림. scale = 1m당 픽셀 */
// 「2D 지도」(2026-12-14, 예오스: 0단계 준비. 길 그물·필지 시안을 위에서 본 지도로 비교한다): 그리는 부분을 planParts로 떼어 냈다.
//   planParts는 구획 여러 개를 한 장에 모을 수 있게 층별 조각 목록을 돌려준다(모으는 쪽은 prototype/map/plan.js). planSVG는 예전처럼 그물 하나를 한 장에.
//   길은 등급별 색(A 4차로, B 2차로, C 6m, D 골목, S 계단길), 필지는 유형·빈 땅·깃대별 색. 색은 Claude가 정했다(PLAN_COL).
export const PLAN_COL = {
  bg: '#e8e5de', walk: '#d3d0c8', block: '#f3f0e9', water: '#8fbfe0', strip: '#b9d9a8', rail: '#d6d0c4', station: '#f2c9a0', plaza: '#f0a986', wide: '#9a6a3c', bridge: '#3a4a5c', blockLine: '#9c968a', median: '#9aa38f', mark: '#ffffff', lane: '#f4f1e8',
  road: { A: '#c4523b', B: '#e39a3a', C: '#7d879b', D: '#aab0bd', S: '#8a3fc0' },
  lot: { house: '#dfe8d4', mansion: '#d2dde9', zakkyo: '#f4e3cc', low: '#f0d5bf', office: '#e0d8ec', bar: '#e8b99c', other: '#ebe7de' },
  open: { monthly: '#6f9fdb', coin: '#f0c419', vacant: '#ffffff', farm: '#c9b36a', work: '#e98b5a', lane: '#b7b3aa', yard: '#c3dcae', site: '#a9cf9a', bit: '#c3dcae' }, lotLine: '#8b8476', flag: '#3e7a3a', pole: '#6aa35a',
  bank: { water: '#8fbfe0', rim: '#cfe0c4', prom: '#d9d3c2', park: '#a9cf9a', walk: '#d9d3c2', wall: '#8b8882', terrace: '#d9d3c2', slope: '#a3ad8c', field: '#b9d9a8', levee: '#86b06f', top: '#d8cfae', lots: '#f3f0e9' }, // 강 단면의 띠
  anko: { alley: '#b3aea4', vend: '#f2c84b', bike: '#8fb2d9', park: '#7fb784', bar: '#d9906a' },
};
const TOP = ['A', 'B', 'C', 'D', 'S'];
/** 그물 하나를 층별 조각으로. tf = { X(p), Y(p), s(1m당 픽셀) }. opt.marks: 건널목·차선까지(가까이 볼 때) */
export function planParts(net, tf, lots = null, ankos = null, opt = {}) {
  const { X, Y, s: scale } = tf, C = PLAN_COL, P = { walk: [], road: [], block: [], lot: [], anko: [], top: [] };
  const pts = r => r.map(p => X(p).toFixed(1) + ',' + Y(p).toFixed(1)).join(' ');
  const poly = (L, r, fill, extra = '') => L.push(`<polygon points="${pts(r)}" fill="${fill}" ${extra}/>`);
  const rect = (f, s0, s1, a0, a1) => [[s0, a0], [s1, a0], [s1, a1], [s0, a1]].map(([s, a]) => [f.o[0] + f.d[0] * s + f.n[0] * a, f.o[1] + f.d[1] * s + f.n[1] * a]);
  const lw = Math.max(0.25, Math.min(0.8, 0.3 * scale)); // 경계선 굵기(px): 멀리 볼수록 가늘게
  for (const s of net.segs) { if (s.w) poly(P.walk, rect(s, s.s0, s.s1, -s.c - s.w, s.c + s.w), C.walk); const rc = s.C === CLS_WIDE ? C.wide : C.road[s.cls] || C.road.C; poly(P.road, rect(s, s.s0, s.s1, -s.c, s.c), rc, `stroke="${rc}" stroke-width="0.3"`);
    if (s.e.tag && s.e.tag.bridge) for (const a of [-s.c - s.w, s.c + s.w]) { const q = rect(s, s.s0, s.s1, a, a); P.top.push(`<line x1="${X(q[0]).toFixed(1)}" y1="${Y(q[0]).toFixed(1)}" x2="${X(q[1]).toFixed(1)}" y2="${Y(q[1]).toFixed(1)}" stroke="${C.bridge}" stroke-width="${Math.max(0.8, 0.5 * scale).toFixed(2)}"/>`); } } // 다리: 양옆에 난간 선
  for (const w of net.walks) poly(P.walk, w.poly, C.walk);
  for (const j of net.juncs) { const cl = TOP.find(c => j.nd.out.some(h => h.e.cls === c)) || 'C'; poly(P.road, j.ring.map(v => v.p), C.road[cl], `stroke="${C.road[cl]}" stroke-width="0.3"`); }
  for (const m of net.medians) poly(P.road, rect(m, m.s0, m.s1, -m.w / 2, m.w / 2), C.median);
  for (const bl of net.blocks) if (bl.parts) { for (const z of bl.parts) if (!z.block) poly(P.block, z.poly, C.bank[z.k] || C.strip, `stroke="${C.bank[z.k] || C.strip}" stroke-width="0.4"`); } else poly(P.block, bl.ring, bl.land === 'water' ? C.water : bl.land === 'strip' ? C.strip : bl.land === 'rail' ? C.rail : bl.land === 'plaza' ? C.plaza : bl.land === 'station' ? (bl.sta && bl.sta.plaza ? C.plaza : C.station) : C.block, `stroke="${C.blockLine}" stroke-width="${lw}"`);
  if (lots) for (const l of lots) {
    const fill = l.open ? C.open[l.open] : C.lot[l.type] || C.lot.other, flag = !!l.flag;
    if (l.world) { const g = l.gpoly || l.poly; poly(P.lot, g, fill, `stroke="${C.lotLine}" stroke-width="${lw}"`); if (l.flag) poly(P.lot, l.poly, 'none', `stroke="${C.flag}" stroke-width="${lw * 1.6}"`); continue; } // 「새 뼈대」 필지 다각형 그대로(깃대·뒷집은 집이 서는 네모에 초록 선)
    poly(P.lot, l.poly, fill, `stroke="${flag ? C.flag : C.lotLine}" stroke-width="${flag ? lw * 2.2 : lw}"${l.open === 'vacant' ? ` stroke-dasharray="${2 * lw} ${2 * lw}"` : ''}`);
    if (flag && l.flag.pole) poly(P.lot, l.flag.pole, C.pole, `stroke="${C.flag}" stroke-width="${lw}"`); // 깃대(길까지 나는 통로)
  }
  if (ankos) for (const a of ankos) { // 안코: 뒷골목, 자판기·자전거·공원·술집 칸
    const ln = (p, q) => P.anko.push(`<line x1="${X(p).toFixed(1)}" y1="${Y(p).toFixed(1)}" x2="${X(q).toFixed(1)}" y2="${Y(q).toFixed(1)}" stroke="${C.anko.alley}" stroke-width="${((a.W || 2.7) * scale).toFixed(2)}"/>`);
    if (a.spine) ln(a.spine[0], a.spine[1]); for (const m of a.mouths || []) ln(m.o, [m.o[0] + m.d[0] * m.D, m.o[1] + m.d[1] * m.D]);
    for (const sl of a.slots || []) if (C.anko[sl.kind]) poly(P.anko, sl.poly, C.anko[sl.kind], `stroke="${C.lotLine}" stroke-width="${lw}"`);
  }
  if (opt.marks) {
    for (const m of net.marks) poly(P.top, rect(m, m.s0, m.s1, m.a0, m.a1), C.mark, m.kind === 'cross' ? 'fill-opacity="0.75"' : '');
    for (const s of net.segs) { // 차선: 가운데 점선(B), 차선 사이 점선(A), 흰 선(C)
      const ln = (a, dash) => { const p = rect(s, s.s0, s.s1, a, a); P.top.push(`<line x1="${X(p[0]).toFixed(1)}" y1="${Y(p[0]).toFixed(1)}" x2="${X(p[1]).toFixed(1)}" y2="${Y(p[1]).toFixed(1)}" stroke="${C.lane}" stroke-width="${Math.max(0.4, 0.15 * scale).toFixed(2)}" ${dash ? `stroke-dasharray="${dash}"` : ''}/>`); };
      if (s.cls === 'B') ln(0, `${5 * scale} ${3 * scale}`);
      if (s.cls === 'A') { ln(3.75, `${6 * scale} ${9 * scale}`); ln(-3.75, `${6 * scale} ${9 * scale}`); }
      if (s.cls === 'C') { ln(s.c - 0.75); ln(-s.c + 0.75); }
    }
  }
  return P;
}
export function planSVG(net, scale = 2, lots = null, ankos = null) {
  const b = net.bounds, W = (b.x1 - b.x0) * scale, H = (b.y1 - b.y0) * scale, tf = { X: p => (p[0] - b.x0) * scale, Y: p => (b.y1 - p[1]) * scale, s: scale };
  const P = planParts(net, tf, lots, ankos, { marks: true });
  return [`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="${PLAN_COL.bg}"/>`, ...P.walk, ...P.road, ...P.block, ...P.lot, ...P.anko, ...P.top, '</svg>'].join('');
}
