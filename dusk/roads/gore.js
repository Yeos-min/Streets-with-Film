// 뾰족하게 갈라지는 갈림목(Y자)의 길바닥 표시(2026-12-27, claude.ai의 Claude). 새 도시만. 부르는 곳: roads/surface.js
//   두 길이 37도 안쪽으로 벌어지면 둘이 떨어지는 코까지 20~70m가 선 하나 없는 아스팔트였다. 두 길의 가장자리 선이 만나는 점부터 코까지의 세모에는 도류대(導流帯)를 칠하고, 끊긴 선은 안내 점선으로 잇는다.
//   도류대 = 「車が通らないようにしている道路の部分」(交通の方法に関する教則 付表3. https://www.npa.go.jp/bureau/traffic/selfdriving/ikenkoukan_sankozirei.pdf). 빗금 폭 45cm를 1m 띄워 45도로(조사/2026-12-26_만나는자리_훑기.md).
//   Claude가 정한 것(자료 못 찾음): 37도, 안내 점선 1m 긋고 1m, 분리대 끝이 좁아드는 길이
const WIDE = 0.65, THIN = 0.07, HW = 0.075, STRIPE = 0.45, GAP = 1.0, MIN = 5, PAINT = [3, 0, 0, 99], NO = [0, 0, 0, 0];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1], cr = (a, b) => a[0] * b[1] - a[1] * b[0], add = (p, d, k) => [p[0] + d[0] * k, p[1] + d[1] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1]], left = d => [-d[1], d[0]], ccw = (a, b) => { let t = Math.atan2(b[1], b[0]) - Math.atan2(a[1], a[0]); while (t <= 1e-9) t += 2 * Math.PI; return t; };
/** 가장자리 흰 선의 자리(fx/floor.js의 code 3·5·6과 같다). 선이 없는 길은 도랑 앞 */
const edge = C => { const c = C.carr; return C.code === 3 ? c - 0.75 : C.code === 5 ? c - (c < 3.5 ? 0.5 : Math.min(1.5, c - 3.25)) : C.code === 6 ? c - (c < 7.5 ? 0.5 : 1.5) : C.code > 6 ? c - 0.5 : c - 0.45; };
const lined = C => C.code === 3 || C.code >= 5, inner = c => (c < 8.6 ? 0.3 : c < 12.85 ? 0.5 : 1.5) + 0.3; // inner: 분리대 옆 선
/** 볼록한 다각형에서 n·p ≥ c 쪽만 */
const clip = (P, n, c) => { const R = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], da = dot(a, n) - c, db = dot(b, n) - c; if (da >= 0) R.push(a); if ((da > 0 && db < 0) || (da < 0 && db > 0)) R.push(add(a, sub(b, a), da / (da - db))); } return R; };
/** 두 줄 A + u·s, B + v·t가 만나는 [s, t] */
const meet = (A, u, B, v) => { const d = cr(u, v), w = sub(B, A); return Math.abs(d) < 1e-4 ? null : [cr(w, v) / d, cr(w, u) / d]; };
/** 이웃한 두 갈래 p → q(반시계)가 곧게 이어지는데 차도 폭이 다른가: { w 넓은 길, h 좁은 길, sg 턱이 진 쪽(w에서 밖을 볼 때 왼쪽 +) } */
export const jog = (p, q) => { const a = p.e.C, b = q.e.C; if (a.code < 5 || b.code < 5 || Math.abs(a.carr - b.carr) < 1.5 || Math.abs(ccw(p.d, q.d) - Math.PI) > 0.35) return null; return a.carr > b.carr ? { w: p, h: q, sg: 1 } : { w: q, h: p, sg: -1 }; };
/** 칠하는 붓: 선, 안내 점선, 빗금(roads/flyover.js도 쓴다) */
export function painter(PT, Gp) {
  const v = z => [z[0], z[1], Gp(z), PAINT, NO], fan = P => { for (let i = 1; i + 1 < P.length; i++) PT.tri(v(P[0]), v(P[i]), v(P[i + 1])); };
  const line = (a, b, d0 = 0, d1 = Infinity) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.05) return; const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], w = left(u), e = Math.min(L, d1), n = Math.max(1, Math.ceil((e - d0) / 1.5)); for (let i = 0; i < n; i++) { const p = add(a, u, d0 + ((e - d0) * i) / n), q = add(a, u, d0 + ((e - d0) * (i + 1)) / n); PT.quad(v(add(p, w, -HW)), v(add(q, w, -HW)), v(add(q, w, HW)), v(add(p, w, HW))); } };
  const dash = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let s = 0; s < L - 0.3; s += 2) line(a, b, s, s + 1); };
  /** 볼록한 다각형 G를 빗금으로. u: 차가 가는 쪽 */
  const hatch = (G, u) => { const r = Math.SQRT1_2, d = [r * (u[0] - u[1]), r * (u[0] + u[1])], m = left(d), S = G.map(p => dot(p, m)), T = G.map(p => dot(p, d)), t0 = Math.min(...T), t1 = Math.max(...T); for (let c = Math.min(...S) + 0.35; c < Math.max(...S) - 0.2; c += STRIPE + GAP) { const B = clip(clip(G, m, c), [-m[0], -m[1]], -(c + STRIPE)); if (B.length < 3) continue; for (let t = t0; t < t1; t += 2) { const Q = clip(clip(B, d, t), [-d[0], -d[1]], -(t + 2)); if (Q.length > 2) fan(Q); } } };
  return { v, fan, line, dash, hatch };
}
export function goreMarks({ N, PT, Gp, LN, bend }) {
  const { v, fan, line, dash, hatch } = painter(PT, Gp);
  for (const j of N.juncs) { const nd = j.nd, P = nd.p, O = nd.out.filter(h => h.e.cls !== 'X'), n = O.length; if (n < 3 || O.some(h => h.e.fl && h.e.fl.length)) continue;
    const X9 = nd.out.filter(h => h.e.cls === 'X' && h.e.C.carr > 0.5), run = h => { const m = LN.mate(h.e, h.end); return !!m; };
    for (let i = 0; i < n; i++) { const p = O[i], q = O[(i + 1) % n], th = ccw(p.d, q.d); if (th < THIN || th > WIDE || (p.T < 12 && q.T < 12) || X9.some(h => ccw(p.d, h.d) < th)) continue;
      const np = left(p.d), nq = left(q.d), A = add(P, np, edge(p.e.C)), B = add(P, nq, -edge(q.e.C)), k = meet(A, p.d, B, q.d); if (!k || k[0] < 0.5 || k[1] < 0.5) continue; const X = add(A, p.d, k[0]), b9 = [p.d[0] + q.d[0], p.d[1] + q.d[1]], l9 = Math.hypot(...b9), bis = [b9[0] / l9, b9[1] / l9];
      let m = Infinity; for (const z of j.ring) if (z.e === 0) { const w = sub(z.p, X), a = dot(w, bis); if (a > 0 && dot(sub(z.p, A), np) > 0 && dot(sub(z.p, B), nq) < 0) m = Math.min(m, a); } if (!isFinite(m)) continue; const D = m - 0.5; if (D < MIN) continue; // 두 가장자리 선 사이로 튀어나온 연석의 끝(코)
      const kp = D / dot(p.d, bis), kq = D / dot(q.d, bis), E1 = add(X, p.d, kp), E2 = add(X, q.d, kq), G = [X, E1, E2]; hatch(clip(clip(clip(G, np, dot(A, np) + 0.16), [-nq[0], -nq[1]], -dot(B, nq) + 0.16), [-bis[0], -bis[1]], -(dot(X, bis) + D - 0.16)), bis);
      line(X, lined(p.e.C) ? add(A, p.d, Math.max(p.T, k[0] + kp)) : E1); line(X, lined(q.e.C) ? add(B, q.d, Math.max(q.T, k[1] + kq)) : E2); line(E1, E2);
      // 안내 점선: 이어지지 않는 길의 가운데선은 옆 길의 가장자리까지, 바깥 가장자리는 맞은편 길로
      for (const [h, o, Q9, u9, far, sg] of [[p, q, B, q.d, O[(i + n - 1) % n], -1], [q, p, A, p.d, O[(i + 2) % n], 1]]) { if (nd.main && nd.main.includes(h)) continue; if (h.e.C.code >= 5) { const z = meet(P, h.d, Q9, u9), t0 = O.reduce((v, r) => { const y = r === p || r === q ? 0 : Math.abs(cr(r.d, h.d)); return y > 0.6 ? Math.max(v, edge(r.e.C) / y) : v; }, 0.5) /* 가로지르는 길의 가장자리 선까지만 */, a9 = nd.main && nd.main.includes(o) && nd.main.find(y => y !== o), y9 = a9 && lined(a9.e.C) ? (() => { const S = add(add(P, a9.d, a9.T), left(a9.d), sg * edge(a9.e.C)), y = meet(P, h.d, S, sub(X, S)); return y && y[1] > 0 && y[1] < 1 ? y[0] : 0; })() : 0 /* 앞서는 길의 트인 데를 잇는 점선까지만 */; if (z && Math.max(z[0], t0, y9) < h.T - 2) dash(add(P, h.d, h.T), add(P, h.d, Math.max(z[0], t0, y9))); }
        if (far === o || !lined(h.e.C)) continue; const t = sg > 0 ? ccw(h.d, far.d) : ccw(far.d, h.d); if (Math.abs(t - Math.PI) > 0.8 || !h.e.stop[h.end]) continue; const a = add(add(P, h.d, h.T), left(h.d), sg * edge(h.e.C)), z = add(add(P, far.d, far.T), left(far.d), -sg * edge(far.e.C)), c = meet(a, h.d, z, far.d), M = c && Math.hypot(...sub(add(a, h.d, c[0]), a)) < h.T + 25 && c[0] < 0 ? add(a, h.d, c[0]) : [(a[0] + z[0]) / 2, (a[1] + z[1]) / 2]; const C = Array.from({ length: 41 }, (_, y) => { const w = y / 40, e = 1 - w; return [e * e * a[0] + 2 * e * w * M[0] + w * w * z[0], e * e * a[1] + 2 * e * w * M[1] + w * w * z[1]]; }); let s = 0; for (let y = 0; y < 40; y++) { const l = Math.hypot(...sub(C[y + 1], C[y])); for (let r = 0; r < l; ) { const f = s % 2, x = Math.min(l - r, (f < 1 ? 1 : 2) - f + 1e-6); if (f < 1) line(C[y], C[y + 1], r, r + x); r += x; s += x; } } }
      // 앞서는 길이 옆길 쪽으로 트인 데: 가장자리 선을 점선으로
      if (nd.main) for (const [h, sg] of [[p, 1], [q, -1]]) { if (!nd.main.includes(h)) continue; const a = nd.main.find(z => z !== h); if (a && lined(a.e.C)) dash(add(add(P, a.d, a.T), left(a.d), -sg * edge(a.e.C)), X); } }
    // 폭이 다른 두 큰길이 곧게 이어지는 쪽: 연석이 직각으로 턱지는 데(넓히다 만 길의 끝). 넓은 길의 바깥 차로를 세모로 막고, 좁은 길의 가장자리 선을 턱까지 잇는다
    if (!nd.sig) for (let i = 0; i < n; i++) { const p = O[i], q = O[(i + 1) % n], J = jog(p, q); if (!J || X9.some(h => ccw(p.d, h.d) < ccw(p.d, q.d))) continue; const { w, h, sg } = J, on = edge(h.e.C), ow = edge(w.e.C), l = Math.min(5 * (ow - on), (w.e.L - w.e.T[1 - w.end]) * 0.7, 35), at = (t, o) => add(add(P, w.d, t), left(w.d), sg * o); if (l < 6) continue;
      line(add(add(P, h.d, h.T), left(h.d), -sg * on), at(0, on)); line(at(0, on), at(l, ow)); const G = [at(0.4, on + 0.05), at(0.4, ow - 0.1), at(l, ow - 0.1)]; hatch(G, w.d); }
    // 차로 수가 달라지는 앞서는 길(분리대 있는 넓은 길 → 가운데선 하나): 분리대 끝에서 가운데선으로 좁아드는 도류대
    if (nd.main && !run(nd.main[0])) { const [a, b] = nd.main[0].e.C.code >= nd.main[1].e.C.code ? nd.main : [nd.main[1], nd.main[0]]; if (a.e.C.code !== 6 || b.e.C.code !== 5) continue; const W = bend(nd, a, b), L = W.G; if (L < 8) continue; const i0 = inner(a.e.C.carr), t9 = Math.min(L * 0.75, i0 * 12), at = (x, o) => W.at(x, o), row = (f, x0, x1) => { const m = Math.max(1, Math.ceil((x1 - x0) / 3)); for (let y = 0; y < m; y++) { const u = x0 + ((x1 - x0) * y) / m, w = x0 + ((x1 - x0) * (y + 1)) / m; line(at(u, f(u)), at(w, f(w))); } };
      row(() => 0, t9, L); if (a.e.C.median) { row(x => i0 * (1 - x / t9), 0, t9); row(x => -i0 * (1 - x / t9), 0, t9); const u = sub(at(t9, 0), at(0, 0)), l = Math.hypot(...u); hatch([at(0.15, i0 - 0.16), at(0.15, -i0 + 0.16), at(t9 - 1.2, 0)], [u[0] / l, u[1] / l]); } else row(() => 0, 0, t9); } }
}
