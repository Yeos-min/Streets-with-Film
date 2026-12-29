// 「드나드는 자리」(2026-12-24, claude.ai의 Claude. 예오스: 아스팔트 경계): 보도 없는 길에 닿은 사도와 주차장 어귀에서 경계석을 낮추고(切下げ) 필지 쪽 바닥을 1m 비탈로 잇는다. 새 도시만.
//   까닭: 사도는 길과 같은 아스팔트인데 어귀에 높이 15cm 경계석이 가로질러 서 있어 차가 못 들어가는 막힌 땅으로 보였다. 차고(garage)와 보도 있는 길의 차 드나드는 자리는 아직 안 했다
//   낮춘 돌은 차도에서 5cm, 양옆 60cm 토막 하나로 올라간다. 비탈 깊이 1m [Claude 짐작]
import { CURB_H } from '../roads/roadnet.js';
import { PARKL } from './lots.js'; import { polyPlan } from './polypark.js';
export const MOUTH = { lip: 0.05, dep: 1.0, taper: 0.6, min: 1.6, lo: -0.08, hi: 0.12 };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], dot = (a, b) => a[0] * b[0] + a[1] * b[1], len = a => Math.hypot(a[0], a[1]);
/** 경계석 토막(roads/surface.js가 모아 둔 c.caps)의 안쪽 선이 a→b를 얼마나 덮나(m) */
const covered = (caps, a, u, L) => { let s = 0; for (const k of caps) { const p = k[0], q = k[1]; if (Math.abs(p[0] - a[0]) > L + 6 || Math.abs(p[1] - a[1]) > L + 6) continue; const n = [-u[1], u[0]], dp = sub(p, a), dq = sub(q, a); if (Math.abs(dot(dp, n)) > 0.06 || Math.abs(dot(dq, n)) > 0.06) continue; const t0 = dot(dp, u), t1 = dot(dq, u); s += Math.max(0, Math.min(L, Math.max(t0, t1)) - Math.max(0, Math.min(t0, t1))); } return s; };

/** 어귀를 찾는다: 경계석을 낮출 자리만 정하고, 비탈은 앞마당(lots/apron.js)이 만든다. 결과 c.mouths = [{ l, a, u, L }], c.walls = 옹벽이 길에 바로 붙은 변 */
export function findMouths(c) {
  const { blk, Gp, spec, caps } = c, out = (c.mouths = []), W = (c.walls = []); if (c.far || !spec || !spec.world || !caps) return;
  for (const e of blk.values()) for (const l of e.lots) {
    // 옹벽이 길에 바로 붙은 데는 경계석을 놓지 않는다(2026-12-24, 예오스: 이런 곳은 경계석이 있는 게 맞나)
    for (const R of [l.fpoly, ...(c.aprons || []).filter(o => !o.z && o.l === l).map(o => o.ring)]) { const T = l.gy + CURB_H; for (let i = 0; i < R.length; i++) { const a = R[i], q = R[(i + 1) % R.length], L = len(sub(q, a)); if (L < 0.5) continue; const u = [(q[0] - a[0]) / L, (q[1] - a[1]) / L]; if (Math.max(T - Gp(a, CURB_H), T - Gp(q, CURB_H)) < 0.3 || covered(caps, a, u, L) < L * 0.5) continue; W.push({ bk: e.bl.i, a, u, L, lip: 0, tap: 0.02 }); } }
    if (!l.apron) continue; const same = (p, q) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) < 0.05, turn = (z, p) => (l.apron.some(q => q !== z && (same(q.a, p) || same(q.b, p))) ? MOUTH.taper : 0); // 제 땅의 모퉁이에서는 낮춘 데가 올라오는 60cm까지 이 변 안에 둔다
    if (l.open === 'lane') { for (const z of l.apron) if (z.bare && z.L >= MOUTH.min) { const x0 = turn(z, z.a), x1 = z.L - turn(z, z.b), all = x1 - x0 < MOUTH.min; out.push(all ? { l, bk: e.bl.i, a: z.a, u: z.u, L: z.L } : { l, bk: e.bl.i, a: [z.a[0] + z.u[0] * x0, z.a[1] + z.u[1] * x0], u: z.u, L: x1 - x0 }); } continue; }
    if (l.open === 'monthly' && (l.wide || l.kind !== 'rect')) { const Q = polyPlan(l); for (const xa of Q ? Q.lanes : []) for (const z of l.apron) { if (!z.bare) continue; const d = sub(Q.pt(xa, 0), z.a), s = dot(d, z.u); if (Math.abs(d[0] * z.u[1] - d[1] * z.u[0]) > 0.6 || s < 0 || s > z.L) continue; const x0 = Math.max(turn(z, z.a), s - 2.75), x1 = Math.min(z.L - turn(z, z.b), s + 2.75); if (x1 - x0 < MOUTH.min) continue; out.push({ l, bk: e.bl.i, a: [z.a[0] + z.u[0] * x0, z.a[1] + z.u[1] * x0], u: z.u, L: x1 - x0 }); break; } continue; } // 통로마다 어귀 하나(lots/polypark.js)
    if (!((l.open === 'monthly' || l.open === 'coin') && l.kind === 'rect' && l.park)) continue;
    const P = PARKL, w = l.u1 - l.u0, K = l.park, U = v => (K.mir ? w - v : v); let [s0, s1] = K.lay === 'front' ? [U(P.edge), U(P.edge + K.n * P.sw)] : K.lay === 'side' ? [U(P.edge + P.sd), U(w - P.edge)] : [P.edge + P.sd, w - P.edge - P.sd]; if (s0 > s1) [s0, s1] = [s1, s0];
    const A = l.poly[0], at = s => [A[0] + l.t[0] * s, A[1] + l.t[1] * s]; for (const z of l.apron) { if (!z.bare || Math.abs(dot(z.nn, l.n)) < 0.98 || Math.abs(dot(sub(A, z.a), z.nn)) > 0.3) continue; const x = [s0, s1].map(s => dot(sub(at(s), z.a), z.u)).sort((a, b) => a - b), x0 = Math.max(turn(z, z.a), x[0]), x1 = Math.min(z.L - turn(z, z.b), x[1]); if (x1 - x0 < MOUTH.min) continue; out.push({ l, bk: e.bl.i, a: [z.a[0] + z.u[0] * x0, z.a[1] + z.u[1] * x0], u: z.u, L: x1 - x0 }); break; }
  }
}
/** 그 자리가 어귀 앞이면 낮춘 높이, 아니면 CURB_H. p는 필지 끝 선 위의 점 */
export const mouthH = (list, p) => { let y = CURB_H; for (const m of list) { const d = sub(p, m.a), t = dot(d, m.u), o = Math.abs(d[0] * -m.u[1] + d[1] * m.u[0]); if (o > 0.08) continue; const f = Math.max(0, -t, t - m.L), tp = m.tap ?? MOUTH.taper, lp = m.lip ?? MOUTH.lip; if (f < tp) y = Math.min(y, lp + ((CURB_H - lp) * f) / tp); } return y; };
/** a→b 위에서 높이가 꺾이는 자리들(0~1) */
export const mouthCuts = (list, a, b) => { const v = sub(b, a), L2 = dot(v, v), T = [0, 1]; if (L2 < 1e-6) return T; for (const m of list) for (const t of [-(m.tap ?? MOUTH.taper), 0, m.L, m.L + (m.tap ?? MOUTH.taper)]) { const p = [m.a[0] + m.u[0] * t, m.a[1] + m.u[1] * t], d = sub(p, a), k = dot(d, v) / L2, o = Math.abs(d[0] * v[1] - d[1] * v[0]) / Math.sqrt(L2); if (o < 0.08 && k > 1e-3 && k < 1 - 1e-3) T.push(k); }
  /* 어귀가 모퉁이에서 끝나면 낮춘 높이가 꺾인 다음 토막의 첫 점에만 걸린다. 그 토막이 끝까지(8m) 비스듬히 낮아져서 필지 바닥이 돌 위로 10cm 드러나고 까만 띠가 보였다(2026-12-27, 찍은 화면에서) → 60cm 안에서 제 높이로 */
  if (T.length === 2) { const ya = mouthH(list, a), yb = mouthH(list, b), hi = CURB_H - 0.004, p = ya < hi && yb > hi ? a : yb < hi && ya > hi ? b : null; if (p) { const y = Math.min(ya, yb), m = list.find(q => Math.abs(mouthH([q], p) - y) < 1e-6), k = Math.min(0.5, (m?.tap ?? MOUTH.taper) / Math.sqrt(L2)); T.push(p === a ? k : 1 - k); } }
  return T.sort((x, y) => x - y); };
/** 보도 없는 길의 경계석. 길 바닥을 만들 때 모아 둔 토막을 어귀를 정한 뒤에 그린다. nw: 새 도시는 돌이 필지 쪽(길 선에서 안으로 12cm)에 놓인다 */
export function drawCaps(c) {
  const { F, Gp, caps, spec } = c, nw = !!(spec && spec.world), mouths = [...(c.mouths || []), ...(c.walls || [])];
  for (const [o0, o1, i0, i1, a0, a1, to, sd, CW] of caps) { const e0 = nw ? o0 : i0, e1 = nw ? o1 : i1;
    const near = mouths.filter(m => Math.min(len(sub(e0, m.a)), len(sub(e1, m.a))) < m.L + 8), T = near.length ? mouthCuts(near, e0, e1) : [0, 1], mix = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], g0 = Gp(o0), g1 = Gp(o1);
    for (let k = 0; k + 1 < T.length; k++) { const t0 = T[k], t1 = T[k + 1]; if (t1 - t0 < 1e-4) continue; const I0 = mix(i0, i1, t0), I1 = mix(i0, i1, t1), O0 = mix(o0, o1, t0), O1 = mix(o0, o1, t1), A0 = a0 + (a1 - a0) * t0, A1 = a0 + (a1 - a0) * t1, y0 = near.length ? mouthH(near, nw ? O0 : I0) : CURB_H, y1 = near.length ? mouthH(near, nw ? O1 : I1) : CURB_H; if (nw && y0 < 0.03 && y1 < 0.03) continue;
      const G = nw ? t => g0 + (g1 - g0) * t : null, v = (p, t, a, y, k2) => [p[0], p[1], (G ? G(k2) + y + (a > 0 || nw ? 0.006 : 0) : Gp(p, y)), [1, t, a, 0], [20, 10, 1, sd]]; F.quad(v(O0, A0, 0, y0, t0), v(O1, A1, 0, y1, t1), v(I1, A1, CW, y1, t1), v(I0, A0, CW, y0, t0)); F.curb(O0, O1, A0, A1, nw ? p => (p === O0 ? G(t0) : G(t1)) : Gp, nw ? y0 + 0.006 : y0, to, sd, 0, nw ? y1 + 0.006 : y1);
      if (nw) F.curb(I0, I1, A0, A1, p => (p === I0 ? G(t0) : G(t1)), y0 + 0.006, [2 * I0[0] - O0[0], 2 * I0[1] - O0[1]], sd, 0, y1 + 0.006); } // 돌의 안쪽 옆면: 돌은 필지보다 6mm 높고 그 밑의 필지 바닥은 4cm 내려가 있어서, 필지에서 보면 돌을 따라 까만 실금이 났다(2026-12-29)
  }
}
