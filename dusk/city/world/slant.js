// 큰길에 비스듬히 붙은 좁은 길을 큰길에 직각으로 붙인다(2026-12-26).
// 왜: 시드 4의 시작 자리 북쪽 170m, 굽은 큰길(폭 37.5m)에서 보도 띠가 차로를 가로지르고 블록 끝이 차로로 8.7m 들어왔다. 폭 5m 길이 큰길의 가운데 선에서 22도로 갈라져서
//   큰길 땅을 벗어나는 데 65m가 걸리는데 큰길은 20m 뒤에 꺾였다. 이런 자리가 1㎢에 두셋 있었다.
// 어떻게: 좁은 길을 따라가며 큰길 땅을 벗어나는 자리를 찾고, 그 앞은 지운 뒤 거기서 큰길에 수선을 내려 붙인다. 실제로도 교차각은 되도록 직각, 비스듬한 옛길은 끝을 꺾어 붙인다
//   (도로구조령 해설: 75도 이상, 부득이하면 60도 이상). 큰길 땅 밖으로 8m도 못 나오고 막히는 골목은 지운다.
// 이웃 네모와 답이 같아야 하므로 차례는 자리(x, y)와 각도로만 정한다.
import { Segs, cross } from './geo.js';
const BIG = 19.5, SL = Math.sin((40 * Math.PI) / 180), OFF = new Set(['rail', 'coast', 'river', 'shore', 'cut']);
export function squareUp({ X, Y, A, E, nv, cut, touch }) {
  const big = e => e.w >= BIG && !OFF.has(e.f), thin = e => e.w > 0 && e.w < BIG && !OFF.has(e.f) && e.f !== 'bridge', oth = (e, v) => (e.a === v ? e.b : e.a), len = e => Math.hypot(X[e.a] - X[e.b], Y[e.a] - Y[e.b]), st = { 직각: 0, 지운골목: 0 };
  const S = new Segs(60), put = e => S.add(X[e.a], Y[e.a], X[e.b], Y[e.b], e); for (const e of E) if (e.f !== 'rail' && e.w > 0) put(e);
  const V = []; for (let v = 0; v < X.length; v++) { let b = 0, s = 0; for (const e of A[v]) { if (big(e)) b = Math.max(b, e.w); else if (thin(e)) s = 1; } if (b && s) V.push(v); } V.sort((a, b) => X[a] - X[b] || Y[a] - Y[b]);
  for (const v of V) {
    const ang = e => Math.atan2(Y[oth(e, v)] - Y[v], X[oth(e, v)] - X[v]);
    for (const e of [...A[v]].filter(thin).sort((p, q) => ang(p) - ang(q))) {
      if (!E.has(e)) continue; const W = [...A[v]].filter(big); if (!W.some(q => q.w >= e.w + 8)) continue;
      const N = new Set(W); for (let h = 0; h < 3; h++) for (const q of [...N]) for (const u of [q.a, q.b]) for (const z of A[u]) if (big(z)) N.add(z); // 세 걸음 안의 큰길
      const foot = (x, y) => { let b = null; for (const q of N) { const dx = X[q.b] - X[q.a], dy = Y[q.b] - Y[q.a], l = Math.hypot(dx, dy) || 1, t = Math.max(0, Math.min(l, ((x - X[q.a]) * dx + (y - Y[q.a]) * dy) / l)), d = Math.hypot(x - X[q.a] - (dx * t) / l, y - Y[q.a] - (dy * t) / l), o = d - q.w / 2; if (!b || o < b.o - 1e-6) b = { o, d, q, t, l, u: [dx / l, dy / l] }; } return b; };
      // 따라가기: 갈림이 없는 점(갈래 둘)은 지나간다. C = 지나온 토막들
      const C = []; let u = v, q = e, L = 0, out = null, end = null; while (out === null && L < 140) { const z = oth(q, u), l = len(q), n = Math.max(1, Math.ceil(l)); C.push({ e: q, u, z, s: L, l }); for (let k = 1; k <= n; k++) { const t = k / n; if (foot(X[u] + (X[z] - X[u]) * t, Y[u] + (Y[z] - Y[u]) * t).o > e.w / 2 + 0.5) { out = L + l * t; break; } } L += l; u = z; if (out !== null) break; const R = [...A[z]].filter(o => o !== q); if (R.length !== 1 || !thin(R[0])) { end = z; break; } q = R[0]; }
      const drop = c => { E.delete(c); A[c.a].delete(c); A[c.b].delete(c); touch(c.a); touch(c.b); }, last = C[C.length - 1];
      { let z = u, o = last.e, m = L; while (m < (out ?? m) + 8) { const R = [...A[z]].filter(c => c !== o); if (R.length !== 1 || !thin(R[0])) break; o = R[0]; C.push({ e: o, u: z, z: oth(o, z), s: m, l: len(o) }); m += len(o); z = oth(o, z); } if (A[z].size === 1 && (out === null || m - out < 8)) { for (const c of C) drop(c.e); st.지운골목++; continue; } } // 막다른 골목: 밖으로 8m도 안 나온다
      if (out === null || end !== null) continue;
      const k = C.findIndex(c => out <= c.s + c.l + 1e-9), c0 = C[k], dx = (X[c0.z] - X[c0.u]) / c0.l, dy = (Y[c0.z] - Y[c0.u]) / c0.l, f0 = foot(X[c0.u] + dx * (out - c0.s), Y[c0.u] + dy * (out - c0.s)), sn = Math.abs(dx * f0.u[1] - dy * f0.u[0]); if (sn >= SL && k === 0) continue;
      let p = out + 5, P = null, cut9 = null; for (const c of C) { if (c.s + c.l < out) continue; if (p > c.s + c.l - 7) { if (p <= c.s + c.l + 4 || A[c.z].size !== 2) { P = c.z; p = c.s + c.l; break; } continue; } cut9 = c; break; } if (P === null && !cut9) continue; // 남는 토막이 짧으면 다음 점까지
      const at = P !== null ? [X[P], Y[P]] : [X[cut9.u] + ((X[cut9.z] - X[cut9.u]) * (p - cut9.s)) / cut9.l, Y[cut9.u] + ((Y[cut9.z] - Y[cut9.u]) * (p - cut9.s)) / cut9.l], h = foot(...at), F0 = h.t < 8 ? h.q.a : h.l - h.t < 8 ? h.q.b : null, at0 = F0 !== null ? [X[F0], Y[F0]] : [X[h.q.a] + h.u[0] * h.t, Y[h.q.a] + h.u[1] * h.t]; if (F0 === v && k === 0) continue; if (F0 !== null && F0 === P) continue;
      const mine = new Set(C.map(c => c.e)); let bad = false; S.hit(at0[0], at0[1], at[0], at[1], s => { const o = s.o; if (bad || !E.has(o) || mine.has(o) || N.has(o) || o.a === F0 || o.b === F0 || o.a === P || o.b === P) return; if (cross(at0[0], at0[1], at[0], at[1], s) >= 0) bad = true; }); if (bad) continue;
      let F = F0; if (F === null) { F = nv(...at0); cut(h.q, F); for (const z of A[F]) put(z); touch(F); }
      if (P === null) { P = nv(...at); cut(cut9.e, P); let back = null; for (const z of A[P]) { if (oth(z, P) === cut9.u) back = z; put(z); } for (const c of C) { if (c === cut9) break; drop(c.e); } if (back) drop(back); touch(P); } else for (const c of C) { if (c.s >= p - 1e-6) break; drop(c.e); }
      if (![...A[F]].some(o => oth(o, F) === P)) { const n = { a: F, b: P, w: e.w, f: e.f }; E.add(n); A[F].add(n); A[P].add(n); put(n); } touch(F); touch(P); st.직각++;
    }
  }
  return st;
}
