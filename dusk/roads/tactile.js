// 횡단보도 앞과 모퉁이의 점자 블록(2026-12-28, claude.ai의 Claude. 둘러보다 찾음: 줄이 횡단보도 4~5m 앞에서 툭 끝나고, 횡단보도 앞에는 아무것도 없었다).
//   횡단보도: 차도와의 경계에서 30cm 떼고 점 두 줄(60cm)을 횡단보도 폭만큼, 가운데에서 줄 블록을 횡단 방향으로 이어 보도의 줄에 잇는다. 이을 줄이 없으면 두 줄로 대지 경계 30cm 앞까지. 45도 넘게 꺾이는 데는 점(오사카시 시각장애인 유도용 블록 설치 기준)
//   모퉁이: 양쪽 길의 줄을 곧게 늘여 만나는 데서 꺾는다. 연석이 크게 둥글어 보도 밖으로 나가면 모서리를 비스듬히 자른다(Claude가 정했다)
import { pointInRing } from '../../src/util.js';
const B = 0.3, W9 = 0.15 / 0.55, crs = (a, b) => a[0] * b[1] - a[1] * b[0];
/** net, fp: 구획의 길 그물과 길 자리 함수. joins(p, q): 꺾이지 않고 이어지는 보도인가(roads/surface.js). → { paths: 덧그릴 줄 [점들, 씨앗, 점 블록인가](roads/subentry.js도 넣는다), turned(h, left): 갈래 h의 그쪽 줄이 모퉁이를 돌아 이어지나, draw(PW, Gp, up): 바닥에 덧그릴 판 } */
export function tactile({ net, fp }, joins) {
  const TURN = new Map(), by = new Map(), paths = [], ok = h => h && h.e.cls !== 'X' && h.e.C.walk > 0.9 && h.e.C.tact !== false && !h.e.C.shop, put = (h, k, v) => { let o = TURN.get(h); if (!o) TURN.set(h, (o = {})); o[k] = v; };
  for (const w of net.walks) { const l = by.get(w.hi); if (l) l.push(w); else by.set(w.hi, [w]); }
  for (const l of by.values()) {
    if (l.length !== 1) continue; const { nd, hi, hj, poly, stone } = l[0]; if (!stone || hi === hj || !ok(hi) || !ok(hj) || joins(hi, hj) || (hi.e.mit && hi.e.mit[hi.end]) || (hj.e.mit && hj.e.mit[hj.end])) continue;
    const P = nd.p, ai = hi.e.C.carr + 0.55 * hi.e.C.walk, aj = hj.e.C.carr + 0.55 * hj.e.C.walk, A = [P[0] + hi.d[0] * hi.T + hi.n[0] * ai, P[1] + hi.d[1] * hi.T + hi.n[1] * ai], Z = [P[0] + hj.d[0] * hj.T - hj.n[0] * aj, P[1] + hj.d[1] * hj.T - hj.n[1] * aj], den = crs(hi.d, hj.d); if (Math.abs(den) < 0.3) continue;
    const D = [A[0] - Z[0], A[1] - Z[1]], u = crs(D, hj.d) / den, v = crs(D, hi.d) / den; if (!(u > 0.2 && v > 0.2 && u < 30 && v < 30)) continue;
    const Q = [A[0] - hi.d[0] * u, A[1] - hi.d[1] * u], leg = (p, q, e0, e1) => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]), d = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], n = Math.max(1, Math.ceil((L - e0 - e1) / 0.25)); if (L < 0.4) return false; for (let i = 0; i <= n; i++) { const x = e0 + ((L - e0 - e1) * i) / n; for (const o of [-0.2, 0.2]) if (!pointInRing([p[0] + d[0] * x - d[1] * o, p[1] + d[1] * x + d[0] * o], poly)) return false; } return true; };
    for (const x of [0, 0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6]) { if (x > Math.min(u, v) - 0.45) break; const L = x ? [A, [Q[0] + hi.d[0] * x, Q[1] + hi.d[1] * x], [Q[0] + hj.d[0] * x, Q[1] + hj.d[1] * x], Z] : [A, Q, Z]; let good = true; for (let i = 0; i + 1 < L.length && good; i++) good = leg(L[i], L[i + 1], i ? -0.15 : 0.12, i + 2 < L.length ? -0.15 : 0.12); if (!good) continue;
      paths.push([L, hi.e.i + 1]); put(hi, 'l', u - x); put(hj, 'r', v - x); break; }
  }
  const turned = (h, left) => !!(TURN.get(h) || {})[left ? 'l' : 'r'];
  const draw = (PW, Gp, up) => {
    const strip = (p, q, dots, sd) => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L < 0.05) return; const d = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], T = [W9, dots ? 12 : 11, 0, sd], m = Math.max(1, Math.ceil(L / 3)), v = (x, o) => { const r = [p[0] + d[0] * x - d[1] * o, p[1] + d[1] * x + d[0] * o]; return [...r, Gp(r, up), [1, x, o < 0 ? 0.0006 : B - 0.0006, 0], T]; }; for (let k = 0; k < m; k++) { const a = (L * k) / m, b = (L * (k + 1)) / m; PW.quad(v(a, -B / 2), v(b, -B / 2), v(b, B / 2), v(a, B / 2)); } };
    const tile = (p, d, sd) => strip([p[0] - (d[0] * B) / 2, p[1] - (d[1] * B) / 2], [p[0] + (d[0] * B) / 2, p[1] + (d[1] * B) / 2], true, sd);
    for (const [L, sd, dots] of paths) for (let i = 0; i + 1 < L.length; i++) { const p = L[i], q = L[i + 1], l = Math.hypot(q[0] - p[0], q[1] - p[1]), d = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], e0 = i ? B / 2 : 0, e1 = i + 2 < L.length ? B / 2 : 0; strip([p[0] + d[0] * e0, p[1] + d[1] * e0], [q[0] - d[0] * e1, q[1] - d[1] * e1], !!dots, sd); if (e1) tile(q, d, sd); }
    const arm = new Map(); for (const nd of net.nodes.values()) for (const h of nd.out) arm.set(h.d, h);
    for (const m of net.marks) { if (m.kind !== 'cross') continue; const h = arm.get(m.d); if (!ok(h) || h.e.fl) continue; const c = h.e.C.carr, w = h.e.C.walk, sd = h.e.i + 1, tm = (m.s0 + m.s1) / 2, rows = w > 1.4 ? 2 : 1, a0 = c + B + B * rows, mid = c + 0.55 * w, at = (t, a) => { const p = fp(m, t, a); return [p[0], p[1]]; };
      for (const g of [1, -1]) { for (let r = 0; r < rows; r++) { const a = g * (c + B + B * (r + 0.5)); strip(at(m.s0, a), at(m.s1, a), true, sd); }
        const go = (TURN.get(h) || {})[g > 0 ? 'l' : 'r'], on = tm > h.T + 0.2 || (go && tm > h.T - go + 0.35);
        if (on) { if (mid - B / 2 - a0 > 0.1) strip(at(tm, g * a0), at(tm, g * (mid - B / 2)), false, sd); if (mid - B / 2 > a0 - 0.1) tile(at(tm, g * mid), h.d, sd); }
        else if (c + w - B - a0 > 0.25) for (const o of [-B / 2, B / 2]) strip(at(tm + o, g * a0), at(tm + o, g * (c + w - B)), false, sd); } }
  };
  return { turned, draw, paths };
}
