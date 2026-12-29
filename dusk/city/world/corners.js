// 편의점 자리와 육교 자리(2026-12-24). 옛 도시(citygen.js konAt·bridge)는 줄 번호로 정했고, 새 도시에는 줄이 없어서 비어 있었다.
// 편의점: 250m 칸마다 하나, 도심 칸은 둘까지 자리를 고른다(몫 KP). 그 모퉁이 필지가 안 맞으면(너무 크거나 좁다) 안 서서 실제로는 절반쯤 선다. 지금 실제는 1km²에 11.5곳(조사 1층쓰임), 2000년 무렵은 그보다 적어서 5~9곳을 노렸다 [Claude 어림]
// 육교: 500m 칸마다 하나까지(몫 BP), 4차로 길의 곧은 토막만. 실제는 19.5m 넘는 길 1km에 0.47개(조사 도시구성_비교)
// 칸은 2km 그래프 타일 안에 다 들어가고, 타일 가장자리 40m는 안 써서 어느 구획에서 물어도 같다
const T = 2000, K = 250, KP = { town: [1, 0.7], home: [0.72, 0] }, BK = 500, BP = 0.31;
const H = (a, b, c) => { let h = (Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483647 - 1640531)) >>> 0; h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0; h = Math.imul(h ^ (h >>> 13), 3266489917) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const road = e => e.w > 0 && !e.f;
/** 그래프 타일(i, j)의 자리들 → { kon: [{ x, y, a0, da, brand }], over: [{ p, id }] } */
export function cornerSpots(g, i, j, seed, C, kindAt) {
  if (g.spots9) return g.spots9; const { X, Y, A } = g, kon = [], over = [], x0 = i * T + 40, x1 = (i + 1) * T - 40, y0 = j * T + 40, y1 = (j + 1) * T - 40, cells = new Map(), shop = g.shop || new Map();
  for (let v = 0; v < X.length; v++) { if (!(X[v] > x0 && X[v] < x1 && Y[v] > y0 && Y[v] < y1)) continue; const R = [...A[v]].filter(e => e.w > 0); if (R.length < 3 || !R.every(road) || R.some(e => shop.get(e)?.ped) || Math.max(...R.map(e => e.w)) < 8) continue;
    const c = Math.floor(X[v] / K) + ',' + Math.floor(Y[v] / K), h = H(Math.round(X[v] * 10), Math.round(Y[v] * 10), seed + 71); (cells.get(c) || cells.set(c, []).get(c)).push([h, v, R]); }
  for (const [c, L] of cells) { const [a, b] = c.split(',').map(Number), pr = KP[kindAt((a + 0.5) * K, (b + 0.5) * K) === 'town' ? 'town' : 'home'], got = []; L.sort((p, q) => q[0] - p[0]);
    for (const k of [0, 1]) { if (H(a, b, seed + 5 + k) > pr[k]) continue; for (const [h, v, R] of L) { if (got.some(q => Math.hypot(q[0] - X[v], q[1] - Y[v]) < 95)) continue;
      const D = R.map(e => { const o = e.a === v ? e.b : e.a; return [Math.atan2(Y[o] - Y[v], X[o] - X[v]), e, g.len(e)]; }).sort((p, q) => p[0] - q[0]), S = D.map((p, n) => { const q = D[(n + 1) % D.length]; let da = q[0] - p[0]; if (da <= 0) da += 2 * Math.PI; return [p, q, da]; }).filter(([p, q, da]) => da > 1.1 && da < 2.1 && Math.max(p[1].w, q[1].w) >= 8 && Math.min(p[2], q[2]) > 14); if (!S.length) continue;
      const s = S[Math.floor(h * 977) % S.length]; kon.push({ x: X[v], y: Y[v], a0: s[0][0], da: s[2], r: Math.max(s[0][1].w, s[1][1].w) * 0.72 + 6, brand: Math.floor(H(Math.round(X[v]), Math.round(Y[v]), seed + 9) * 3) + 3 }); got.push([X[v], Y[v]]); break; } } }
  const B = new Map(); for (const e of g.E) { if (!road(e) || e.w < 19.5 || shop.has(e) || e.fly) continue; const mx = (X[e.a] + X[e.b]) / 2, my = (Y[e.a] + Y[e.b]) / 2, l = g.len(e); if (g.flys?.some(f => [f.ax[0], f.ax[f.ax.length - 1]].some(q => Math.hypot(q[0] - mx, q[1] - my) < 60)) || g.xpFeet?.some(q => Math.hypot(q[0] - mx, q[1] - my) < 60)) continue; /* 고가차도 발치 앞은 분리대가 없어 가운데 기둥이 설 데가 없다 */ if (!(mx > x0 && mx < x1 && my > y0 && my < y1) || l - g.occ(e, e.a) - g.occ(e, e.b) < 30 || C.railAt(mx, my, 60)) continue; const c = Math.floor(mx / BK) + ',' + Math.floor(my / BK), h = H(Math.round(mx * 10), Math.round(my * 10), seed + 31), q = B.get(c); if (!q || h > q[0]) B.set(c, [h, mx, my]); }
  for (const [c, q] of B) { const [a, b] = c.split(',').map(Number); if (H(a, b, seed + 17) < BP) over.push({ p: [q[1], q[2]], id: 'w' + Math.round(q[1]) + '_' + Math.round(q[2]) }); }
  return (g.spots9 = { kon, over, bus: busStops(g, x0, x1, y0, y1, seed, C, kindAt, shop) });
}
/** 필지 P(가운데 c)가 편의점 자리인가 → 브랜드 번호 또는 -1. 가운데가 그 모퉁이의 두 길 사이에 있고, 꼭짓점 하나가 교차로에 붙어 있으면 */
export function konOf(spots, c, P) { for (const k of spots.kon) { const dx = c[0] - k.x, dy = c[1] - k.y; if (dx * dx + dy * dy > 3600) continue; let a = Math.atan2(dy, dx) - k.a0; while (a < 0) a += 2 * Math.PI; if (a >= k.da || !P.some(p => Math.hypot(p[0] - k.x, p[1] - k.y) < k.r)) continue; return k.brand; } return -1; }
// 버스 정류장(2026-12-24. 근거: 조사/2026-12-24_길가물건.md 1절, 도쿄 206.6km²의 3,202곳): 이름 하나에 기둥 둘(길 양쪽), 1km²에 이름 7.85.
//   앞길 폭 10/25/50/75/90% 7.9/11/16.3/23.4/28.6m, 짝끼리 21/27/43/76/115m, 옆길 어귀까지 10/20/30/46/66m, 다른 이름까지 63/119/185/242/293m
// 2026-12-28(버스를 만들면서): 정류장은 버스가 지나다닐 수 있는 길에만. 전에는 셋에 하나가 골목으로 끝나는 넓은 길 토막이나 7.5~9m 길에 있어서 버스가 올 수 없었다. 차가 다니는 법(cars/roadgraph.js)에서 9m 밑은 6m 길처럼 한가운데로 다니므로 버스는 9m부터다. 실제 정류장의 열에 하나는 8m 안쪽 길에 있다(그만큼은 못 따라간다)
/** 9m 넘는 길 가운데 양 끝이 다 넓은 길로 이어지는 토막인가: 한쪽 끝에서 넓은 길이 끊기는 토막을 끝에서부터 걷어 낸 나머지 */
function through(g, shop) { const { A } = g, ok = e => e.w >= 9 && e.f !== 'rail' && e.f !== 'coast' && e.f !== 'cut' && !shop.get(e)?.ped, off = new Set(), deg = [], Q = []; for (let v = 0; v < A.length; v++) { let n = 0; for (const e of A[v]) if (ok(e)) n++; deg.push(n); if (n === 1) Q.push(v); }
  while (Q.length) { const v = Q.pop(); if (deg[v] !== 1) continue; for (const e of A[v]) if (ok(e) && !off.has(e)) { off.add(e); deg[v]--; const u = e.a === v ? e.b : e.a; if (--deg[u] === 1) Q.push(u); break; } } return e => ok(e) && !off.has(e); }
export const BUSN = 16; const BW = w => (w < 9 ? 0 : w < 13 ? 2.4 : w < 19.5 ? 5.2 : w < 30 ? 2.9 : 1.5), LN9 = u => Math.exp(Math.log(43) + 0.62 * (u < 0.5 ? -1 : 1) * Math.sqrt(-2 * Math.log(Math.max(1e-6, 1 - Math.abs(2 * u - 1)))) * 0.8);
function busStops(g, x0, x1, y0, y1, seed, C, kindAt, shop) {
  const { X, Y, A } = g, Q = [], out = [], names = [], oth = (e, v) => (e.a === v ? e.b : e.a), thru = through(g, shop), ok = e => road(e) && !shop.has(e) && thru(e);
  let dry = 0; for (let a = 0; a < 12; a++) for (let b = 0; b < 12; b++) if (kindAt(x0 + ((x1 - x0) * (a + 0.5)) / 12, y0 + ((y1 - y0) * (b + 0.5)) / 12) !== 'water') dry++;
  const want = Math.round((8.9 * (dry / 144) * (x1 - x0) * (y1 - y0)) / 1e6);
  for (const e of g.E) { if (!ok(e)) continue; const mx = (X[e.a] + X[e.b]) / 2, my = (Y[e.a] + Y[e.b]) / 2; if (!(mx > x0 && mx < x1 && my > y0 && my < y1)) continue; const l = g.len(e), fr = l - g.occ(e, e.a) - g.occ(e, e.b) - 18; if (fr < 2 || C.railAt(mx, my, 45)) continue; const h = H(Math.round(mx * 10), Math.round(my * 10), seed + 211); Q.push([-Math.log(Math.max(1e-9, h)) / (BW(e.w) * l), e, h]); }
  Q.sort((a, b) => a[0] - b[0]);
  /** 토막 e에서 앞뒤 끝 9m를 비운 자리. from: 어느 끝에서 */
  const spot = (e, from, t) => { const l = g.len(e), a = g.occ(e, from) + 9, b = l - g.occ(e, oth(e, from)) - 9; if (b < a) return null; const z = Math.max(a, Math.min(b, t)), o = oth(e, from); return Math.abs(z - t) > 14 ? null : { p: [X[from] + ((X[o] - X[from]) * z) / l, Y[from] + ((Y[o] - Y[from]) * z) / l], d: [(X[o] - X[from]) / l, (Y[o] - Y[from]) / l], w: e.w }; };
  for (const [, e, h] of Q) { if (names.length >= want) break; const u = H(Math.round(h * 1e6), 3, seed + 5), v0 = u < 0.5 ? e.a : e.b, l = g.len(e), s0 = spot(e, v0, g.occ(e, v0) + 9 + (l - g.occ(e, e.a) - g.occ(e, e.b) - 18) * H(Math.round(h * 1e6), 4, seed + 5)); if (!s0) continue;
    if (names.some(q => { const d = Math.hypot(q.p[0] - s0.p[0], q.p[1] - s0.p[1]); return d < 62 || (d < 165 && q.h > 0.42); })) continue;
    // 짝: 길을 따라 앞으로 가서 반대쪽에
    const gap = Math.min(125, LN9(H(Math.round(h * 1e6), 6, seed + 5))); let s1 = null; for (const k of [1, 0.75, 1.35, 0.5]) { let c = e, from = v0, t = Math.hypot(s0.p[0] - X[v0], s0.p[1] - Y[v0]) + gap * k; for (let q = 0; q < 14; q++) { const L = g.len(c); if (t <= L) { s1 = spot(c, from, t); break; } t -= L; const v = oth(c, from), d = [(X[v] - X[from]) / L, (Y[v] - Y[from]) / L]; let b = null; for (const n of A[v]) { if (n === c || !ok(n) || n.w < c.w * 0.7) continue; const z = oth(n, v), m = g.len(n) || 1, cs = ((X[z] - X[v]) * d[0] + (Y[z] - Y[v]) * d[1]) / m; if (cs > 0.8 && (!b || cs > b[0])) b = [cs, n]; } if (!b) break; c = b[1]; from = v; } if (s1 && Math.hypot(s1.p[0] - s0.p[0], s1.p[1] - s0.p[1]) > 14) break; s1 = null; }
    const n = Math.floor(H(Math.round(h * 1e6), 8, seed + 5) * BUSN), m = { p: s0.p, h: H(Math.round(h * 1e6), 9, seed), n }; if (names.some(q => q.n === n && Math.hypot(q.p[0] - s0.p[0], q.p[1] - s0.p[1]) < 900)) m.n = (n + 5) % BUSN; names.push(m);
    const id = names.length, sh = H(Math.round(h * 1e6), 10, seed); out.push({ ...s0, n: m.n, id, sh }); if (s1) out.push({ ...s1, d: [-s1.d[0], -s1.d[1]], n: m.n, id, sh: 1 - sh }); }
  return out; }
