// 횡단보도 앞의 낮춘 보도(2026-12-28, claude.ai의 Claude. 둘러보다 찾음: 횡단보도 앞에서도 경계석이 15cm 그대로라 휠체어도 유모차도 못 건너는 길이었다)
//   차도와의 턱은 2cm, 비탈은 5%(어쩔 수 없으면 8%)까지(「歩道における段差及び勾配等に関する基準」 1999년. 오사카시 판 https://www.city.osaka.lg.jp/kensetsu/cmsfiles/contents/0000115/115402/062.pdf). 턱 2cm는 1973년 지침부터다
//   필지와 닿는 안쪽 35cm는 제 높이로 두고 그 사이를 비탈로 한다(폭 3m에서 5.4%, 2.3m에서 6.7%). 양옆은 1m에 걸쳐 올라온다. 이 셋은 Claude가 정했다
import { CURB_H } from './roadnet.js';
export const CWR = { lip: 0.02, dep: 2.4, keep: 0.35, tap: 1.0, ext: 0.15 };
const hyp = Math.hypot;
/** 횡단보도마다 양쪽 보도의 낮춘 자리: { nd, h, g, o, d, n: 보도 쪽, c, dep, a, b, tap, lip } */
export function cwZones(net) {
  const arm = new Map(), Z = []; for (const nd of net.nodes.values()) for (const h of nd.out) arm.set(h.d, [nd, h]);
  for (const m of net.marks) { if (m.kind !== 'cross') continue; const [nd, h] = arm.get(m.d) || []; if (!h || !(h.e.C.walk > 0.9) || h.e.fl || h.e.C.shop) continue; const w = h.e.C.walk, dep = Math.min(CWR.dep, w - CWR.keep);
    for (const g of [1, -1]) Z.push({ nd, h, g, o: nd.p, d: h.d, n: [h.n[0] * g, h.n[1] * g], c: h.e.C.carr, dep, a: m.s0 - CWR.ext, b: m.s1 + CWR.ext, tap: CWR.tap, lip: CWR.lip }); }
  return Z;
}
const ta = (z, p) => { const x = p[0] - z.o[0], y = p[1] - z.o[1]; return [x * z.d[0] + y * z.d[1], x * z.n[0] + y * z.n[1] - z.c]; };
/** 자리 p가 보도 높이에서 얼마나 내려가나(m) */
export const cwDrop = (Z, p) => { let k = 0; for (const z of Z) { const [t, a] = ta(z, p); if (a < -0.4 || a >= z.dep || t <= z.a - z.tap || t >= z.b + z.tap) continue; k = Math.max(k, (CURB_H - z.lip) * (1 - Math.max(0, z.a - t, t - z.b) / z.tap) * (1 - Math.max(0, a) / z.dep)); } return k; };
/** 고리 R([x, y, …])을 직선(점 o를 지나고 법선 t)에서 둘로: [뒤, 앞] */
const halve = (R, o, t) => { const A = [], B = [], d = R.map(p => (p[0] - o[0]) * t[0] + (p[1] - o[1]) * t[1]), e = 1e-4; for (let i = 0; i < R.length; i++) { const k = (i + 1) % R.length, p = R[i], q = R[k]; if (d[i] <= e) A.push(p); if (d[i] >= -e) B.push(p); if ((d[i] < -e && d[k] > e) || (d[i] > e && d[k] < -e)) { const u = d[i] / (d[i] - d[k]), m = p.map((v, j) => v + (q[j] - v) * u); A.push(m); B.push(m); } } return [A, B]; };
const area = R => { let a = 0; for (let i = 0; i < R.length; i++) { const p = R[i], q = R[(i + 1) % R.length]; a += p[0] * q[1] - p[1] * q[0]; } return Math.abs(a) / 2; }, big = R => R.length > 2 && area(R) > 2e-4;
/** 보도 판 하나를 비탈의 꺾이는 선에서 나눈다 → 고리들 */
export function cwCut(Z, ring) {
  let out = [ring]; for (const z of Z) { const at = (t, a) => [z.o[0] + z.d[0] * t + z.n[0] * (z.c + a), z.o[1] + z.d[1] * t + z.n[1] * (z.c + a)];
    out = out.flatMap(R => { const [L, R1] = halve(R, at(z.a - z.tap, 0), z.d); if (!big(R1)) return [R]; const [M, R2] = halve(R1, at(z.b + z.tap, 0), z.d); if (!big(M)) return [R]; const [In, Out] = halve(M, at(0, z.dep), z.n); if (!big(In)) return [R]; const zone = In.some(p => { const [, a] = ta(z, p); return a > -0.5; }); if (!zone) return [R];
      const [I1, I23] = halve(In, at(z.a, 0), z.d), [I2, I3] = halve(I23, at(z.b, 0), z.d); return [L, R2, Out, I1, I2, I3].filter(big); }); }
  return out;
}
/** 보도 판들(고리마다 [x, y, 바탕 높이])을 비탈의 꺾이는 선에서 나눠 세모로 → 판마다 [[p, q, r], …], 점은 [x, y, 바탕 높이, 낮춘 높이].
 *  나눈 조각끼리 변 위의 꼭짓점이 어긋나면 그 자리에 까만 실금이 점점이 보인다: 점을 다 모아 두고, 세모의 변 위에 놓인 점마다 세모를 다시 나눈다. tris(고리) = 번호 셋들 */
export function cwTris(Z, rings, tris) {
  const V = [], put = p => { for (const v of V) if (Math.abs(v[0] - p[0]) < 1e-3 && Math.abs(v[1] - p[1]) < 1e-3) return v; const v = [p[0], p[1], p[2], 0]; V.push(v); return v; };
  const parts = rings.map(R => cwCut(Z, R).map(r => { const o = []; for (const p of r) { const v = put(p); if (o[o.length - 1] !== v) o.push(v); } while (o.length > 1 && o[0] === o[o.length - 1]) o.pop(); return o; }).filter(r => r.length > 2)); for (const v of V) v[3] = v[2] - cwDrop(Z, v);
  const thick = (a, b, c) => { const k = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])), l = Math.max(hyp(b[0] - a[0], b[1] - a[1]), hyp(c[0] - b[0], c[1] - b[1]), hyp(a[0] - c[0], a[1] - c[1])); return k / (l || 1); };
  const cut = (T, out, n = 0) => { for (let i = 0; i < 3 && n < 24; i++) { const a = T[i], b = T[(i + 1) % 3], c = T[(i + 2) % 3], L = hyp(b[0] - a[0], b[1] - a[1]); if (L < 0.008) continue; const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L; let at = null, best = L; for (const v of V) { if (v === a || v === b || v === c) continue; const x = (v[0] - a[0]) * ux + (v[1] - a[1]) * uy; if (x < 0.003 || x > L - 0.003 || x >= best) continue; if (Math.abs((v[0] - a[0]) * uy - (v[1] - a[1]) * ux) > 0.0015) continue; best = x; at = v; } if (at) { cut([a, at, c], out, n + 1); cut([at, b, c], out, n + 1); return; } } out.push(T); };
  return parts.map(P => { const out = []; for (const r of P) for (const f of tris(r)) { const T = [r[f[0]], r[f[1]], r[f[2]]]; if (thick(...T) > 6e-4) cut(T, out); } return out; });
}
/** 선분 p→q에서 비탈의 선을 지나는 자리들(0~1, 양 끝 빼고) */
export const cwLine = (Z, p, q) => { const T = []; for (const z of Z) { const [t0, a0] = ta(z, p), [t1, a1] = ta(z, q); if (Math.min(a0, a1) > z.dep || Math.max(a0, a1) < -0.5 || Math.abs(t1 - t0) < 1e-6) continue; for (const x of [z.a - z.tap, z.a, z.b, z.b + z.tap]) { const u = (x - t0) / (t1 - t0); if (u > 0.002 && u < 0.998) T.push([u, z, x]); } } return T.sort((x, y) => x[0] - y[0]); };
/** 길 구간 s의 g쪽에 드는 낮춘 자리(구간의 자리 t로) */
export const cwOnSeg = (Z, s, g) => { const o = []; for (const z of Z) { if (z.h.e !== s.e) continue; const L = s.e.L, end = z.h.end, gg = end ? -z.g : z.g, a = end ? L - z.b : z.a, b = end ? L - z.a : z.b; if (gg !== g || b + z.tap < s.s0 || a - z.tap > s.s1) continue; o.push({ s, g, a, b, tap: z.tap, lip: z.lip, dep: z.dep, cross: true }); } return o; };
/** 낮춘 자리(와 그 둘레 m)에 드나: 가로수·우체통 따위를 안 놓는다 */
export const cwNear = (Z, p, m = 0) => !!Z && Z.some(z => { const [t, a] = ta(z, p); return a > -0.6 && a < z.dep + CWR.keep + 0.3 && t > z.a - z.tap - m && t < z.b + z.tap + m; });
