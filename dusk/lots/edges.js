// 「경계 층」(2026-12-24, claude.ai의 Claude. 예오스: 영역별로 만든 자리의 경계가 너무 잘 보이고 이상하다). 새 도시만.
// 까닭: 필지마다 제 바닥을 끝까지 칠하고 만나는 줄은 아무도 맡지 않았다. 여기서 줄마다 두 필지를 보고 물건을 놓는다. 둘레의 때와 흙은 바닥 셰이더(fx/floor.js grimeE)가 맡는다.
//   길 쪽(보도가 있는 길): 地先境界ブロック A(폭 12cm, 토막 60cm). 주로 보도와 민지의 경계에 쓰는 블록이다(조사/2026-12-24_영역_경계.md)
//   이웃 필지끼리: 높이 차 30cm 넘으면 옹벽·난간이 이미 있다(ground.js) / 집이 끼면 블록담 / 빈 땅이 끼면 블록 한 켜 / 그 밖(가게·빌딩끼리)은 바닥에 묻힌 경계 블록
//   돌은 늘 높은 쪽 바닥 위에 얹는다(낮은 쪽에 두면 묻힌다). 담 높이·몫은 [Claude 짐작]
import { parkCut } from './worldlots.js'; import { lin, ringArea, mulberry32, pointInRing } from '../../src/util.js';
import { CURB_H, carrDist } from '../roads/roadnet.js';
export const EDGE = { w: 0.12, up: 0.006, big: 0.3, near: 0.15, low: 0.2, wall: [0.6, 0.8, 1.0, 1.2], clear: 0.16 };
const seg = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t); };
const box = r => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of r) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); } return [x0, x1, y0, y1]; };
const touch = (a, b, m) => a[0] < b[1] + m && b[0] < a[1] + m && a[2] < b[3] + m && b[2] < a[3] + m;
/** [0, L]에서 구간들을 뺀 나머지 */
const minus = (L, cuts) => { const o = []; let t = 0; for (const [a, b] of cuts.sort((p, q) => p[0] - q[0])) { if (a > t) o.push([t, a]); t = Math.max(t, b); } if (t < L) o.push([t, L]); return o.filter(q => q[1] - q[0] > 0.15); };

export function edgeLayer(c) {
  const { built, blk, F, B, Gp, net, segs, flights, garages, spec, far } = c, st = { 경계블록m: 0, 블록담m: 0, 한켜m: 0 }; c.edgeStat = st; if (far || !spec || !spec.world) return;
  const top = l => l.gy + CURB_H, bsOf = new Map(); for (const b of built.bs) { if (!bsOf.has(b.lot)) bsOf.set(b.lot, []); bsOf.get(b.lot).push(b.ring); }
  const cbC = [lin('#9c9a93'), lin('#8f8c85'), lin('#a8a39a')], capC = lin('#b0aea6');
  /** 바닥에 묻힌 경계 블록: p → q, 안쪽 n으로 폭 w. y = 바닥 높이 */
  const stone = (p, q, n, y0, y1, sd, w = EDGE.w) => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]), v = (r, t, a, y) => [r[0] + n[0] * a, r[1] + n[1] * a, y + EDGE.up, [1, t, a, 0], [21, 10, 1, sd]]; F.quad(v(p, 0, 0, y0), v(q, L, 0, y1), v(q, L, w, y1), v(p, 0, w, y0)); st.경계블록m += L; };
  for (const e of blk.values()) {
    if (e.bl.land || !e.lots.length) continue; const sd = (e.bl.i % 89) + 1;
    const S = e.lots.map(l => { const P = (l.gpoly || l.poly).slice(); if (ringArea(P) < 0) P.reverse(); return { l, P, bb: box(P), T: top(l), R: bsOf.get(l) || [], home: !l.open && (l.type === 'house' || l.kind === 'bar'), D: l.kind === 'rect' ? p => -((p[0] - l.poly[0][0]) * l.n[0] + (p[1] - l.poly[0][1]) * l.n[1]) : () => 9 }; });
    for (const s of S) { if (s.l.slopeH) continue; // 길 쪽
      const { l, P, T } = s; for (let i = 0; i < P.length; i++) {
        const a = P[i], b = P[(i + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.4) continue; const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n = [-u[1], u[0]], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        if (pointInRing([m[0] - n[0] * 0.3, m[1] - n[1] * 0.3], e.bl.ring)) continue; if (l.open === 'site' && !l.use && c.spec && c.spec.world && parkCut(c, e.bl, m, u, n)) continue; /* 같은 공원의 다른 조각 */ if (carrDist(net, m[0] - n[0] * 0.15, m[1] - n[1] * 0.15, 0.3) < 0.02) continue; if (l.apron && l.apron.some(z => Math.abs((m[0] - z.a[0]) * z.nn[0] + (m[1] - z.a[1]) * z.nn[1]) < 0.3)) continue; /* 앞마당(apron.js)이 놓는다 */ // 보도 없는 길: 길의 경계석이 있다(roads/surface.js)
        const on = p => (p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1], off = p => Math.abs((p[0] - a[0]) * n[0] + (p[1] - a[1]) * n[1]), cut = []; for (const f of [...flights, ...garages]) if (f.l === l && off(f.sf ? f.sf[0] : f.P(f.s0, 0)) < 0.2 && off(f.sf ? f.sf[1] : f.P(f.s1, 0)) < 0.2) { const x = on(f.sf ? f.sf[0] : f.P(f.s0, 0)), y = on(f.sf ? f.sf[1] : f.P(f.s1, 0)); cut.push([Math.min(x, y) - 0.02, Math.max(x, y) + 0.02]); }
        for (const [t0, t1] of minus(L, cut)) { const p = [a[0] + u[0] * t0, a[1] + u[1] * t0], q = [a[0] + u[0] * t1, a[1] + u[1] * t1], g0 = Gp(p, CURB_H), g1 = Gp(q, CURB_H); if (Math.max(T - g0, T - g1) > 0.45) continue; stone(p, q, n, Math.max(T, T + 0.02 > g0 ? T : g0), Math.max(T, T + 0.02 > g1 ? T : g1), sd); }
      } }
    // 길에 안 닿는 뒤뜰은 가장 길게 맞닿은 이웃의 땅이다: 그 사이에는 담도 경계 블록도 없다(2026-12-24, 예오스: 무엇을 위한 담인가)
    for (const s of S) if (s.l.open === 'yard') { let b = 0; for (const z of S) { if (z === s || z.l.open === 'lane' || !touch(s.bb, z.bb, EDGE.near)) continue; let m = 0; for (let x = 0; x < s.P.length; x++) { const a = s.P[x], q = s.P[(x + 1) % s.P.length], L = Math.hypot(q[0] - a[0], q[1] - a[1]); if (L < 0.3) continue; const n = Math.max(1, Math.round(L)); for (let k = 0; k < n; k++) { const p = [a[0] + ((q[0] - a[0]) * (k + 0.5)) / n, a[1] + ((q[1] - a[1]) * (k + 0.5)) / n]; for (let y = 0; y < z.P.length; y++) if (seg(p, z.P[y], z.P[(y + 1) % z.P.length]) < EDGE.near) { m += L / n; break; } } } if (m > b) { b = m; s.own = z; } } }
    for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) { // 이웃끼리
      let A = S[i], Z = S[j]; if (!touch(A.bb, Z.bb, EDGE.near)) continue; if (A.l.slopeH && Z.l.slopeH) continue; /* 기운 땅끼리는 줄이 없다(2026-12-27) */ if (A.l.slopeH) A = { ...A, T: Z.T }; else if (Z.l.slopeH) Z = { ...Z, T: A.T }; /* 기운 땅(사도·비탈의 빈 땅): 옆 땅의 단에 맞춘다 */ const hd = A.T - Z.T; if (Math.abs(hd) > EDGE.big) continue; if (A.l.open === 'work' || Z.l.open === 'work' || A.own === Z || Z.own === A) continue; // 공사장은 가림판이 있다
      const hi = hd >= 0 ? A : Z, lo = hi === A ? Z : A, P = hi.P, Q = lo.P;
      for (let x = 0; x < P.length; x++) {
        const a = P[x], b = P[(x + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < (A.home || Z.home ? 0.15 : 0.6)) continue; const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n = [-u[1], u[0]];
        for (let y = 0; y < Q.length; y++) {
          const p = Q[y], q = Q[(y + 1) % Q.length], ou = r => (r[0] - a[0]) * u[0] + (r[1] - a[1]) * u[1], on = r => (r[0] - a[0]) * n[0] + (r[1] - a[1]) * n[1]; if (Math.abs(on(p)) > EDGE.near || Math.abs(on(q)) > EDGE.near) continue;
          const t0 = Math.max(0, Math.min(ou(p), ou(q))), t1 = Math.min(L, Math.max(ou(p), ou(q))); if (t1 - t0 < (A.home || Z.home ? 0.15 : 0.6)) continue; const at = (t, o = 0) => [a[0] + u[0] * t + n[0] * o, a[1] + u[1] * t + n[1] * o];
          const flush = Math.abs(hd) < 0.02, o0 = flush ? -EDGE.w / 2 : 0, r = mulberry32((hi.l.seed ^ (lo.l.seed * 31)) >>> 0), open = A.l.open || Z.l.open, home = A.home || Z.home, lane = A.l.open === 'lane' || Z.l.open === 'lane';
          const inA = t => { const v = at(t); return [A, Z].some(q => { if (!q.l.apron) return false; const y = c.apronAt(q.l, [v[0] + n[0] * 0.03, v[1] + n[1] * 0.03]) ?? c.apronAt(q.l, [v[0] - n[0] * 0.03, v[1] - n[1] * 0.03]); return y !== null && Math.abs(y - hi.T) > 0.01; }); }; // 앞마당의 비탈 위에는 돌을 얹지 않는다(뜬다)
          let e8 = t0, e9 = t1; while (e8 < e9 && inA(e8)) e8 += 0.1; while (e9 > e8 && inA(e9)) e9 -= 0.1; const walls2 = [A.R, Z.R], tight = t => { const v = at(t, o0 + EDGE.w / 2); let w = 0; for (const R of walls2) { let m = 1e9; for (const g of R) for (let k = 0; k < g.length; k++) m = Math.min(m, seg(v, g[k], g[(k + 1) % g.length])); w += m; } return w < 1.4; }; // 벽과 벽 사이가 1.4m 밑인 틈에는 경계 블록을 깔지 않는다(2026-12-24, 예오스가 짚음: 아무도 안 다니는 틈바닥에 줄만 그어져 있었다)
          const fc = []; for (const f of flights) if (f.l === A.l || f.l === Z.l) { const [v0, v1] = f.sf || [f.P(f.s0, 0), f.P(f.s1, 0)]; if (Math.abs(on(v0)) > 0.15 || Math.abs(on(v1)) > 0.15) continue; fc.push([Math.min(ou(v0), ou(v1)) - 0.02, Math.max(ou(v0), ou(v1)) + 0.02]); } /* 문 앞 계단이 트인 자리(2026-12-27: 사도 쪽 계단 위를 경계석이 가로질렀다) */
          for (const [e0, e1] of fc.length ? minus(e9 - e8, fc.map(([p, q]) => [p - e8, q - e8]).filter(([p, q]) => q > 0 && p < e9 - e8)).map(([p, q]) => [p + e8, q + e8]) : [[e8, e9]]) { const N = Math.max(1, Math.round((e1 - e0) / 0.5)); let s0 = null; for (let k = 0; k <= N; k++) { const t = e0 + ((e1 - e0) * k) / N, g = e1 - e0 > 0.1 && !tight(t); if (g && s0 === null) s0 = t; if (s0 !== null && (!g || k === N)) { if (t - s0 > 0.4) stone(at(s0, o0), at(t, o0), n, hi.T, hi.T, sd); s0 = null; } } }
          if (!(home || open) || (lane && !home)) continue;
          // 담: 앞은 둘 다 집이면 길에서 30cm 뒤부터, 아니면 뒤에 선 건물의 앞벽부터. 앞 담(houseWalls)이 옆으로 돌아 든 데까지는 비운다
          const front = s => { let d = 1e9; for (const g of s.R) for (const v of g) d = Math.min(d, s.D(v)); return d < 1e8 ? d : 0; }, bothHome = A.home && Z.home, from = home && !lane ? 0.02 /* 집의 땅 끝은 길가까지 담이 선다(앞 담과 이어진다) */ : lane ? 0.3 : Math.max(bothHome || !(A.R.length && Z.R.length) ? 0.3 : Math.max(front(A), front(Z)), A.l.wallTo || 0, Z.l.wallTo || 0), rings = [...A.R, ...Z.R], nS = Math.max(1, Math.ceil((t1 - t0) / (home ? 0.15 : 0.5)));
          const ok = t => { if (fc.some(([p, q]) => t > p && t < q)) return false; const v = at(t, o0 + EDGE.w / 2); if (A.D(v) < from || Z.D(v) < from) return false; for (const g of rings) { if (pointInRing(v, g)) return false; for (let k = 0; k < g.length; k++) if (seg(v, g[k], g[(k + 1) % g.length]) < EDGE.clear) return false; } return true; };
          const low = !home, h = low ? EDGE.low : EDGE.wall[Math.floor(r() * EDGE.wall.length)], col = cbC[Math.floor(r() * 3)]; let s0 = null; const put = (k0, k1) => { if (k1 - k0 < (home ? 0.25 : 0.9)) return; if (home) { if (k0 < t0 + 0.02) k0 -= 0.045; if (k1 > t1 - 0.02) k1 += 0.045; } const m = at((k0 + k1) / 2, o0 + EDGE.w / 2), l2 = (k1 - k0) / 2; B.dy = hi.T - CURB_H /* 기운 땅은 제 단(l.gy)이 아니라 맞춘 높이(2026-12-27: 비탈의 담이 공중에 떴다) */; B.aux = 17.5; B.obox(m, u, l2, 0.05, CURB_H - Math.abs(hd) - 0.03 - (A.l.apron || Z.l.apron ? 0.6 : 0), CURB_H + h, col, capC); B.aux = 0; B.dy = 0; if (low) st.한켜m += l2 * 2; else { st.블록담m += l2 * 2; segs.push([at(k0, o0 + 0.06), at(k1, o0 + 0.06)]); } };
          for (let k = 0; k <= nS; k++) { const t = t0 + ((t1 - t0) * k) / nS, g = ok(t); if (g && s0 === null) s0 = t; if ((!g || k === nS) && s0 !== null) { put(s0, g ? t : t - (t1 - t0) / nS); s0 = null; } }
        }
      }
    }
  }
}
