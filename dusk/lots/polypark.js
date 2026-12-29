// 네모 밖까지 넓은 월극 주차장의 칸 배치(2026-12-28, claude.ai의 Claude. 둘러보다 찾음: 시드 1 (336,1415)의 1,060㎡에 한 줄 여덟 칸뿐이고 나머지가 빈 바닥이었다)
//   길 쪽 변에 직각으로 통로를 내고 양쪽에 칸을 세운다: 칸 2.5 × 5m, 통로 5.5m가 15.5m마다 되풀이된다. 칸이 가장 많이 드는 자리로 옆으로 민다. 그리기는 lots/anko.js, 어귀는 lots/mouths.js
import { ringArea, pointInRing } from '../../src/util.js';
import { BARE } from './yard.js';
/** → { pt(x, y): 앞 변을 따라 x, 안으로 y인 자리, u: 앞 변 방향, S: [[칸 가운데 x, y, 차 머리 쪽 ±1]…], lanes: 통로 가운데의 x들 } 또는 null */
export function polyPlan(l) {
  if (l.pplan !== undefined) return l.pplan; l.pplan = null;
  const R = l.gpoly || l.poly, A = Math.abs(ringArea(R)), i0 = l.front ?? 0, b = l.poly[(i0 + 1) % l.poly.length]; let a = l.poly[i0], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (A < 150 || L < 3 || l.bare > BARE.steep) return null;
  const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; let s0 = 1e9, s1 = -1e9; // 앞 변: 필지의 네모보다 땅이 넓으면 그 땅의 길 쪽 변
  for (let i = 0; i < R.length; i++) { const p = R[i], q = R[(i + 1) % R.length], e = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, on = z => Math.abs((z[0] - a[0]) * u[1] - (z[1] - a[1]) * u[0]) < 0.6; if (Math.abs(((q[0] - p[0]) * u[0] + (q[1] - p[1]) * u[1]) / e) < 0.98 || !on(p) || !on(q)) continue; for (const z of [p, q]) { const x = (z[0] - a[0]) * u[0] + (z[1] - a[1]) * u[1]; s0 = Math.min(s0, x); s1 = Math.max(s1, x); } }
  if (s1 - s0 > L) { a = [a[0] + u[0] * s0, a[1] + u[1] * s0]; L = s1 - s0; } if (L < 5) return null;
  let m = [-u[1], u[0]]; if (!pointInRing([a[0] + (u[0] * L) / 2 + m[0] * 0.5, a[1] + (u[1] * L) / 2 + m[1] * 0.5], R)) m = [-m[0], -m[1]];
  const pt = (x, y) => [a[0] + u[0] * x + m[0] * y, a[1] + u[1] * x + m[1] * y], inn = (x, y) => pointInRing(pt(x, y), R), xs = R.map(p => (p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1]), ys = R.map(p => (p[0] - a[0]) * m[0] + (p[1] - a[1]) * m[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y1 = Math.max(...ys);
  const plan = off => { const S = [], lanes = []; for (let g = x0 - 15.5 + off; g < x1; g += 15.5) { const xa = g + 7.75, n = S.length; if (xa < 1.9 || xa > L - 1.9) continue; let deep = 0; while (deep < y1 && inn(xa - 1.9, deep + 0.6) && inn(xa + 1.9, deep + 0.6)) deep += 0.6;
    for (const [xc, d] of [[g + 2.5, 1], [g + 13, -1]]) for (let y = 1.0; y + 2.5 < Math.min(y1, deep + 1.2); y += 2.5) if ([[-2.7, -0.05], [2.4, -0.05], [-2.7, 2.55], [2.4, 2.55]].every(([p, q]) => inn(xc + p * d, y + q))) S.push([xc, y + 1.25, d]); if (S.length > n) lanes.push(xa); } return { S, lanes }; };
  let best = null; for (let o = 0; o < 15.5; o += 0.5) { const Q = plan(o); if (!best || Q.S.length > best.S.length) best = Q; } if (!best || best.S.length < 2) return null;
  return (l.pplan = { pt, u, ...best });
}
