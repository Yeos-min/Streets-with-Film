// 작은 2D 도형 도구(라이브러리 없음). 좌표는 [x,y] m.
export const hyp = Math.hypot, PI = Math.PI;
export const ang = a => Math.atan2(Math.sin(a), Math.cos(a)), adf = a => Math.abs(Math.atan2(Math.sin(2 * a), Math.cos(2 * a))) / 2; // adf: 방향 없는 두 선 사이 각(0~90°)
/** 칸 번호 → 열쇠. 2의 30제곱 밑의 정수라야 Map이 빠르다(그 위는 수 하나가 물건이 되어 해시가 느리다). i, j는 ±16384 안(60m 칸이면 ±980km) */
export const K = (i, j) => (i + 16384) * 32768 + j + 16384;
export class Pts { // 점 모음: 가장 가까운 것, 반지름 안. 점은 [x,y,…]
  constructor(c, P = []) { this.c = c; this.m = new Map(); for (const p of P) this.add(p); }
  add(p) { const k = K(Math.floor(p[0] / this.c), Math.floor(p[1] / this.c)), a = this.m.get(k); a ? a.push(p) : this.m.set(k, [p]); }
  near(x, y, max = 1e9) { // 가운데 칸에서 고리로 넓혀 간다. 지금까지 찾은 것보다 먼 칸은 열어 보지 않는다
    const c = this.c, m = this.m, i = Math.floor(x / c), j = Math.floor(y / c), fx = x - i * c, fy = y - j * c, N = Math.min(400, Math.ceil(max / c) + 1); let b = null, bd = max * max;
    for (let r = 0; r <= N; r++) { if (b && bd <= ((r - 1) * c) ** 2 && r) break;
      for (let a = -r; a <= r; a++) { const gx = a > 0 ? a * c - fx : a < 0 ? fx - (a + 1) * c : 0, gx2 = gx * gx - 1e-6; if (gx2 > bd) continue; const st = a === r || a === -r ? 1 : 2 * r || 1;
        for (let e = -r; e <= r; e += st) { const gy = e > 0 ? e * c - fy : e < 0 ? fy - (e + 1) * c : 0; if (gx2 + gy * gy > bd) continue; const q = m.get(K(i + a, j + e)); if (q !== undefined) for (let k = 0; k < q.length; k++) { const p = q[k], u = p[0] - x, v = p[1] - y, d = u * u + v * v; if (d < bd) { bd = d; b = p; } } } } }
    return b ? [b, Math.sqrt(bd)] : null; }
  within(x, y, R, fn) { const c = this.c, a0 = Math.floor((x - R) / c), a1 = Math.floor((x + R) / c), b0 = Math.floor((y - R) / c), b1 = Math.floor((y + R) / c), R2 = R * R; for (let i = a0; i <= a1; i++) for (let j = b0; j <= b1; j++) { const q = this.m.get(K(i, j)); if (q) for (const p of q) { const d = (p[0] - x) ** 2 + (p[1] - y) ** 2; if (d < R2 && fn(p, d) === true) return true; } } return false; }
}
export class Segs { // 토막 모음: 칸마다. o 는 딸린 것
  constructor(c) { this.c = c; this.m = new Map(); this.q = 0; }
  add(ax, ay, bx, by, o) { const s = { ax, ay, bx, by, o, q: 0 }, c = this.c; this.walk(ax, ay, bx, by, k => { const a = this.m.get(k); a ? a.push(s) : this.m.set(k, [s]); }); return s; }
  walk(ax, ay, bx, by, fn) { const c = this.c, i0 = Math.floor(Math.min(ax, bx) / c), i1 = Math.floor(Math.max(ax, bx) / c), j0 = Math.floor(Math.min(ay, by) / c), j1 = Math.floor(Math.max(ay, by) / c); if (i0 === i1 || j0 === j1) { for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) fn(K(i, j)); return; } const n = (bx - ax), m = by - ay; for (let i = i0; i <= i1; i++) { let t0 = (i * c - ax) / n, t1 = ((i + 1) * c - ax) / n; if (t0 > t1) [t0, t1] = [t1, t0]; t0 = Math.max(0, t0); t1 = Math.min(1, t1); const y0 = ay + m * t0, y1 = ay + m * t1; for (let j = Math.floor(Math.min(y0, y1) / c - 1e-6); j <= Math.floor(Math.max(y0, y1) / c + 1e-6); j++) fn(K(i, j)); } }
  line(c, o) { for (let i = 1; i < c.length; i++) this.add(c[i - 1][0], c[i - 1][1], c[i][0], c[i][1], o); }
  hit(ax, ay, bx, by, fn) { const q = ++this.q; this.walk(ax, ay, bx, by, k => { const a = this.m.get(k); if (a) for (const s of a) if (s.q !== q) { s.q = q; fn(s); } }); }
  box(x0, y0, x1, y1, fn) { const q = ++this.q, c = this.c; for (let i = Math.floor(x0 / c); i <= Math.floor(x1 / c); i++) for (let j = Math.floor(y0 / c); j <= Math.floor(y1 / c); j++) { const a = this.m.get(K(i, j)); if (a) for (const s of a) if (s.q !== q) { s.q = q; fn(s); } } }
}
export const psd = (px, py, s) => { const dx = s.bx - s.ax, dy = s.by - s.ay, L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((px - s.ax) * dx + (py - s.ay) * dy) / L)) : 0; return [hyp(px - s.ax - dx * t, py - s.ay - dy * t), t]; };
export const cross = (ax, ay, bx, by, s) => { const rx = bx - ax, ry = by - ay, ux = s.bx - s.ax, uy = s.by - s.ay, D = rx * uy - ry * ux; if (Math.abs(D) < 1e-12) return -1; const t = ((s.ax - ax) * uy - (s.ay - ay) * ux) / D, u = ((s.ax - ax) * ry - (s.ay - ay) * rx) / D; return t >= -1e-12 && t <= 1 + 1e-12 && u >= -1e-12 && u <= 1 + 1e-12 ? t : -1; };
export const cum = c => { const s = [0]; for (let i = 1; i < c.length; i++) s.push(s[i - 1] + hyp(c[i][0] - c[i - 1][0], c[i][1] - c[i - 1][1])); return s; };
export const len = c => { let s = 0; for (let i = 1; i < c.length; i++) s += hyp(c[i][0] - c[i - 1][0], c[i][1] - c[i - 1][1]); return s; };
export const at = (c, S, s) => { const n = c.length; if (s <= 0) return c[0]; if (s >= S[n - 1]) return c[n - 1]; let a = 0, b = n - 1; while (b - a > 1) { const m = (a + b) >> 1; S[m] <= s ? (a = m) : (b = m); } const t = (s - S[a]) / (S[b] - S[a] || 1); return [c[a][0] + (c[b][0] - c[a][0]) * t, c[a][1] + (c[b][1] - c[a][1]) * t]; };
export const sub = (c, S, a, b) => { const o = [at(c, S, a)]; for (let i = 0; i < c.length; i++) if (S[i] > a + 1e-6 && S[i] < b - 1e-6) o.push(c[i]); o.push(at(c, S, b)); return o; };
export const proj = (c, S, p) => { let b = 1e30, r = 0; for (let i = 1; i < c.length; i++) { const [d, t] = psd(p[0], p[1], { ax: c[i - 1][0], ay: c[i - 1][1], bx: c[i][0], by: c[i][1] }); if (d < b - 1e-9) { b = d; r = S[i - 1] + (S[i] - S[i - 1]) * t; } } return [r, b]; };
export class Poly { // 구멍 있는 다각형 모음(서로 안 겹침). 안인지, 선이 안을 지나는 토막
  constructor(R, c = 200) { this.G = new Segs(c); this.Y = new Map(); this.h = c; this.n = 0; for (const p of R) for (const r of p) for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; if (a[0] === b[0] && a[1] === b[1]) continue; const s = this.G.add(a[0], a[1], b[0], b[1], 0); this.n++; for (let j = Math.floor(Math.min(a[1], b[1]) / c); j <= Math.floor(Math.max(a[1], b[1]) / c); j++) { const q = this.Y.get(j); q ? q.push(s) : this.Y.set(j, [s]); } } }
  has(x, y) { const q = this.Y.get(Math.floor(y / this.h)); let r = false; if (q) for (const s of q) if (s.ay > y !== s.by > y && x < ((s.bx - s.ax) * (y - s.ay)) / (s.by - s.ay) + s.ax) r = !r; return r; }
  cut(c, S) { const X = [0, S[S.length - 1]]; for (let i = 1; i < c.length; i++) { const a = c[i - 1], b = c[i]; this.G.hit(a[0], a[1], b[0], b[1], s => { const t = cross(a[0], a[1], b[0], b[1], s); if (t >= 0) X.push(S[i - 1] + (S[i] - S[i - 1]) * t); }); } X.sort((a, b) => a - b); const o = []; for (let i = 1; i < X.length; i++) { if (X[i] - X[i - 1] < 1e-6) continue; const m = at(c, S, (X[i] + X[i - 1]) / 2), v = this.has(m[0], m[1]), L = o[o.length - 1]; L && L[2] === v ? (L[1] = X[i]) : o.push([X[i - 1], X[i], v]); } return o; }
}
// ── 0.1m 눈금에 맞춰 선들을 만나는 곳마다 끊는다. L: [{c, i}] → 그래프 {X,Y(0.1m 정수), E:[[a,b,줄 번호들]]}
const NK = (x, y) => (x + 1e7) * 2e7 + y + 1e7;
export function node(L, cell = 60) {
  const id = new Map(), X = [], Y = [], nd = (x, y) => { const k = NK(x, y); let i = id.get(k); if (i === undefined) { i = X.length; id.set(k, i); X.push(x); Y.push(y); } return i; };
  // 토막은 눈금에 맞추기 전 좌표로 들고 있고, 마디(꼭짓점·만나는 점)만 눈금에 맞춘다. 토막이 마디의 눈금 칸(±0.05m)을 지나면 그 마디에서 끊는다
  const C = cell * 10, G = new Segs(C), A = [], q0 = Math.round; for (const l of L) { let p = null; for (const q of l.c) { const r = [q[0] * 10, q[1] * 10], n = nd(q0(r[0]), q0(r[1])); if (p && (p[0] !== r[0] || p[1] !== r[1])) { const s = G.add(p[0], p[1], r[0], r[1], l.i); s.a = p[2]; s.b = n; A.push(s); } r.push(n); p = r; } }
  for (const s of A) G.hit(s.ax, s.ay, s.bx, s.by, u => { if (u === s || u.done) return; const t = cross(s.ax, s.ay, s.bx, s.by, u); if (t >= 0) nd(q0(s.ax + (s.bx - s.ax) * t), q0(s.ay + (s.by - s.ay) * t)); }), (s.done = 1);
  const P = new Pts(C); X.forEach((x, i) => P.add([x, Y[i], i]));
  const E = new Map(); for (const s of A) { const dx = s.bx - s.ax, dy = s.by - s.ay, l = hyp(dx, dy), N = [[-1e9, s.a], [1e9, s.b]], mx = Math.min(s.ax, s.bx) - 0.5, Mx = Math.max(s.ax, s.bx) + 0.5, my = Math.min(s.ay, s.by) - 0.5, My = Math.max(s.ay, s.by) + 0.5, lim = 0.5 * (Math.abs(dx) + Math.abs(dy)) + 1e-6;
    for (let i = Math.floor(mx / C); i <= Math.floor(Mx / C); i++) for (let j = Math.floor(my / C); j <= Math.floor(My / C); j++) { const q = P.m.get(K(i, j)); if (q) for (const p of q) { if (p[0] < mx || p[0] > Mx || p[1] < my || p[1] > My || p[2] === s.a || p[2] === s.b) continue; const ex = p[0] - s.ax, ey = p[1] - s.ay; if (Math.abs(ex * dy - ey * dx) <= lim) N.push([(ex * dx + ey * dy) / l, p[2]]); } }
    N.sort((a, b) => a[0] - b[0]); for (let i = 1; i < N.length; i++) { const a = N[i - 1][1], b = N[i][1]; if (a === b) continue; const k = a < b ? a * 1e8 + b : b * 1e8 + a; const e = E.get(k); e ? e.push(s.o) : E.set(k, [s.o]); } }
  return { X, Y, E: [...E].map(([k, o]) => [Math.floor(k / 1e8), k % 1e8, o]) };
}
export function prune(G) { // 막다른 끝 지우기(되풀이)
  const n = G.X.length, A = Array.from({ length: n }, () => []); G.E.forEach((e, i) => { A[e[0]].push(i); A[e[1]].push(i); }); const D = A.map(a => a.length), dead = new Uint8Array(G.E.length), S = []; for (let v = 0; v < n; v++) if (D[v] === 1) S.push(v);
  while (S.length) { const v = S.pop(); if (D[v] !== 1) continue; for (const i of A[v]) if (!dead[i]) { dead[i] = 1; const e = G.E[i], u = e[0] === v ? e[1] : e[0]; D[v]--; if (--D[u] === 1) S.push(u); break; } } G.E = G.E.filter((e, i) => !dead[i]); return G; }
export function faces(X, Y, E) { // 면 둘레(반시계, 꼭짓점 번호). 한쪽만 닿는 다리 변은 뺀다
  for (;;) { const m = E.length, out = new Map(); const put = (v, h) => { const a = out.get(v); a ? a.push(h) : out.set(v, [h]); }; for (let i = 0; i < m; i++) { put(E[i][0], 2 * i); put(E[i][1], 2 * i + 1); } const from = h => E[h >> 1][h & 1], to = h => E[h >> 1][1 - (h & 1)], nxt = new Int32Array(2 * m);
    for (const [v, a] of out) { const q = a.map(h => [Math.atan2(Y[to(h)] - Y[v], X[to(h)] - X[v]), h]).sort((p, r) => p[0] - r[0]); for (let i = 0; i < q.length; i++) nxt[q[i][1] ^ 1] = q[(i - 1 + q.length) % q.length][1]; } // 들어온 변 다음은 시계 방향으로 바로 옆 변 → 면이 왼쪽
    const f = new Int32Array(2 * m).fill(-1), F = []; for (let h = 0; h < 2 * m; h++) { if (f[h] >= 0) continue; const r = []; let k = h; while (f[k] < 0) { f[k] = F.length; r.push(from(k)); k = nxt[k]; } F.push(r); }
    const E2 = E.filter((e, i) => f[2 * i] !== f[2 * i + 1]); if (E2.length < m) { E = E2; continue; }
    return F.filter(r => { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += X[p] * Y[q] - X[q] * Y[p]; } return a > 0; }); } }
export const area = P => { let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
export const centroid = P => { let a = 0, x = 0, y = 0; const o = P[0]; for (let i = 1; i < P.length - 1; i++) { const p = P[i], q = P[i + 1], w = (p[0] - o[0]) * (q[1] - o[1]) - (q[0] - o[0]) * (p[1] - o[1]); a += w; x += w * (o[0] + p[0] + q[0]); y += w * (o[1] + p[1] + q[1]); } return [x / 3 / a, y / 3 / a]; };
export function canon(P, tol) { // 첫 꼭짓점 = 왼쪽(같으면 아래) 끝, 곧은 변 위의 남는 점 없앰
  let k = 0; for (let i = 1; i < P.length; i++) if (P[i][0] < P[k][0] || (P[i][0] === P[k][0] && P[i][1] < P[k][1])) k = i; const Q = [...P.slice(k), ...P.slice(0, k + 1)], n = Q.length, keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1;
  const st = [[0, n - 1]]; while (st.length) { const [a, b] = st.pop(); let m = tol, w = -1; const s = { ax: Q[a][0], ay: Q[a][1], bx: Q[b][0], by: Q[b][1] }; for (let i = a + 1; i < b; i++) { const d = psd(Q[i][0], Q[i][1], s)[0]; if (d > m) { m = d; w = i; } } if (w > 0) { keep[w] = 1; st.push([a, w], [w, b]); } } return Q.filter((_, i) => keep[i] && i < n - 1); }
