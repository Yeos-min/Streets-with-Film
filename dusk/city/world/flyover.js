// 교차로를 넘는 고가차도(立体交差)의 자리와 세로 모양(2026-12-28, claude.ai의 Claude. 새 도시만). 그리기는 roads/flyover.js, 차는 cars/roadgraph.js·worldtraffic.js
//   설계: 설계_길그물.md 6-2, 설계_층.md 6-3, 조사/2026-12-21_고가차도.md(도쿄 중심 1㎢에 0.14곳, 떠 있는 길이 25/50/75/90% 42/64/138/190m).
//   4차로끼리 만나는 신호 네거리에서 넓은 쪽의 가운데 두 차로가 다른 길을 넘는다. 양옆 차로(측도)와 교차로는 땅에 그대로 남는다.
//   위 면 +5.8m(밑 4.7m: 도로구조령의 건축한계 4.5m에 여유 0.2), 오르는 길 5%. 꼭대기와 발치는 둥글게 잇는다: 종단곡선 반경 볼록 800m·오목 700m(도로구조령 22조, 설계 속도 50km/h의 최소값)
//   자격이 되는 네거리는 다 쓴다(이웃 450m 안에서는 하나만): 우리 도시에는 자격 되는 데가 1㎢에 0.08~0.14곳이라 그래야 도쿄의 0.14에 가깝다. 이웃과의 거리, 상판 폭, 반경 말고의 모양은 Claude가 정했다.
export const FLY = { up: 5.8, i: 0.05, Rc: 800, Rs: 700, minW: 25.5, wide: 36, near: 450, run: 235, dz: 2 };
/** 상판의 갈래: n 두 차로(폭 8.7m), w 네 차로(폭 15m. 길이 36m부터. 도쿄의 긴 것은 폭 13~16m다). half 상판 반폭, in 난간 안쪽, med 땅에서 막히는 폭, a0 측도의 안쪽 선, code 측도의 차선 표시(fx/floor.js), nd 한쪽 차로 수, lane 안쪽 차로 가운데 */
export const FK = { n: { half: 4.35, in: 3.9, med: 9.4, a0: 5.0, code: 7, nd: 1, lane: 1.75, sep: [3.25], col: [0], gir: [1.15, 3.3] }, w: { half: 7.5, in: 7.05, med: 15.7, a0: 8.15, code: 8, nd: 2, lane: 2.1, sep: [3.57, 6.55], col: [-3.5, 3.5], gir: [1.15, 3.55, 5.95] } };
/** 고가차도 구간의 길 단면: 가운데가 막힌 것으로 친다(측도의 차로만 남는다) */
export const flyC = (c, k) => ({ ...c, median: FK[k].med, code: FK[k].code, fly: k });
const dir = (g, e, v) => { const u = e.a === v ? e.b : e.a, x = g.X[u] - g.X[v], y = g.Y[u] - g.Y[v], l = Math.hypot(x, y) || 1; return { u, l, d: [x / l, y / l] }; };
const road = e => e.w > 0 && e.f !== 'rail' && e.f !== 'coast' && e.f !== 'cut';
/** 교차점 v에서 갈래 e를 따라 곧게 D(m)까지. 신호·선로·다리·광장·넓은 옆길을 만나면 거기까지. → { L, P: [[길이, 점, 앞 토막]…] } */
function along(g, v, e0, D, why) {
  const P = [[0, v, null]], off = []; let e = e0, at = v, L = 0;
  for (;;) {
    if (e.f || e.w < FLY.minW || g.shop?.get(e)) { why?.push('토막 ' + (e.f || Math.round(e.w))); break; }
    const q = dir(g, e, at); L += q.l; P.push([L, q.u, e]); if (L >= D) break; const u = q.u, A = [...g.A[u]].filter(road);
    if (g.xr.has(u) || [...g.A[u]].some(z => z.f === 'rail')) { why?.push('선로'); L -= 24; break; }
    if (g.sig.has(u)) { const side = Math.max(0, ...A.filter(z => { const r = dir(g, z, u); return Math.abs(r.d[0] * q.d[0] + r.d[1] * q.d[1]) < 0.985; }).map(z => z.w)); if (side >= 13) { why?.push('신호 ' + Math.round(side)); L -= side / 2 + 16; break; } off.push([L, u]); } // 작은 길의 신호는 없앤다: 경사로가 가운데를 막아 건너지 못하고 측도로만 드나든다
    let b = null; for (const z of A) { if (z === e) continue; const r = dir(g, z, u), c = r.d[0] * q.d[0] + r.d[1] * q.d[1]; if (z.w >= 13 && c < 0.985) { b = null; why?.push('넓은 옆길 ' + Math.round(z.w)); L -= z.w / 2 + 14; P.push(null); break; } if (c > 0.985 && (!b || c > b[0])) b = [c, z]; }
    if (!P[P.length - 1]) { P.pop(); break; } if (!b) { why?.push('굽음'); L -= 12; break; } if (Math.abs(b[1].w - e.w) > 8) { why?.push('폭 바뀜'); break; } e = b[1]; at = u;
  }
  return { L, P, off };
}
/** 자격이 되는 네거리 하나의 계획. z(v): 교차점 높이 */
function plan(g, v, why) {
  const { X, Y } = g, B = [...g.A[v]].filter(e => road(e) && e.w >= 19.5).map(e => ({ e, ...dir(g, e, v) })); if (B.length < 4 || g.xr.has(v)) return null;
  let best = null; for (let a = 0; a < B.length; a++) for (let b = a + 1; b < B.length; b++) { const c = B[a].d[0] * B[b].d[0] + B[a].d[1] * B[b].d[1], w = Math.min(B[a].e.w, B[b].e.w); if (c > -0.985 || w < FLY.minW) continue; if (!best || w > best.w + 0.01 || (Math.abs(w - best.w) <= 0.01 && c < best.c)) best = { a: B[a], b: B[b], w, c }; }
  if (!best) { why?.push('좁음'); return null; } const cw = Math.max(...B.filter(q => q !== best.a && q !== best.b).map(q => q.e.w)), hp = cw / 2 + 4; // hp: 이만큼은 밑을 다 비운다
  const arm = [best.a, best.b].map(q => along(g, v, q.e, FLY.run, why)), zAt = (S, s) => { for (let k = 1; k < S.P.length; k++) { const [l, u] = S.P[k], [m, t] = S.P[k - 1]; if (s <= l || k === S.P.length - 1) return g.z(t) + (g.z(u) - g.z(t)) * Math.min(1, (s - m) / (l - m || 1)); } return g.z(v); };
  let Zp = g.z(v) + FLY.up; for (const S of arm) for (let s = 0; s <= hp; s += 2) Zp = Math.max(Zp, zAt(S, s) + FLY.up + (s * s) / (2 * FLY.Rc));
  const dc = FLY.i * FLY.Rc, top = s => (s < dc ? Zp - (s * s) / (2 * FLY.Rc) : Zp - (dc * dc) / (2 * FLY.Rc) - FLY.i * (s - dc)); // 꼭대기에서 재어 s
  const foot = arm.map(S => { let s = dc; while (s < FLY.run + 60 && top(s) > zAt(S, s) + 0.02) s += 0.5; const gr = (zAt(S, s) - zAt(S, s - 20)) / 20, di = FLY.i + gr, h = Math.max(4, (di * FLY.Rs) / 2); return { s, h, end: s + h, gr }; }); // h: 발치의 둥근 데의 반
  for (const k of [0, 1]) if (foot[k].end + 14 > arm[k].L) { why?.push('짧음 ' + Math.round(foot[k].end) + '>' + Math.round(arm[k].L)); return null; }
  return { v, p: [X[v], Y[v]], w: best.w, cw, hp, Zp, arm, foot, zAt, top };
}
/** 네모(2km)의 길 그물에서 고가차도들. x0~y1: 이 안의 것만. hu: 씨앗이 든 해시 */
export function flySites(g, hu, x0, x1, y0, y1, why = null) {
  const Q = []; for (const v of g.sig.keys()) { const x = g.X[v], y = g.Y[v]; if (x < x0 - 1e3 || x > x1 + 1e3 || y < y0 - 1e3 || y > y1 + 1e3) continue; if ([...g.A[v]].filter(e => road(e) && e.w >= 19.5).length < 4) continue; const w = why && []; const p = plan(g, v, w); why?.push([Math.round(x), Math.round(y), p ? 'OK ' + Math.round(p.w) + '/' + Math.round(p.cw) + ' ' + p.foot.map(f => Math.round(f.end)).join('+') : (w || []).join(',')]); if (p && g.far && !g.far(x, y)) continue; /* 고속 고가 밑에는 안 둔다 */ if (p) { p.h = hu('fly', Math.round(x * 10), Math.round(y * 10)); Q.push(p); } }
  return Q.filter(p => !Q.some(q => q !== p && q.h < p.h && Math.hypot(q.p[0] - p.p[0], q.p[1] - p.p[1]) < FLY.near) && p.p[0] >= x0 && p.p[0] < x1 && p.p[1] >= y0 && p.p[1] < y1);
}
/** 고른 자리를 길 그물에 새긴다: 발치에 점을 넣고, 그 사이 토막에 fly(자리 이름)·fs(두 끝의 축 자리)를 적고, 가운데에 막히는 작은 길의 신호를 없앤다. → 고가차도들의 자료(그리기·차·걷기가 같이 쓴다) */
export function applyFly(g, sites, { nv, cut, setZ }) {
  const { X, Y } = g, out = [], oth = (e, v) => (e.a === v ? e.b : e.a), find = (u, v) => [...g.A[u]].find(e => oth(e, u) === v);
  for (const p of sites) {
    const id = Math.round(p.p[0] * 10) + '_' + Math.round(p.p[1] * 10), side = [0, 1].map(k => {
      const S = p.arm[k], end = p.foot[k].end, V = [[0, p.v]]; for (let q = 1; q < S.P.length; q++) { const [l, u] = S.P[q], [m, t] = S.P[q - 1]; if (Math.abs(l - end) < 8) { V.push([l, u]); break; } if (l < end) { V.push([l, u]); continue; }
        if (end - m < 8) break; const f = (end - m) / (l - m), w = nv(X[t] + (X[u] - X[t]) * f, Y[t] + (Y[u] - Y[t]) * f); setZ(w, g.z(t) + (g.z(u) - g.z(t)) * f); cut(find(t, u), w); V.push([end, w]); break; }
      for (const [l, u] of S.off) if (l < end - 1) g.sig.delete(u); return V; });
    const D = [0, 1].map(k => side[k][side[k].length - 1][0]), sc = D[0], LT = D[0] + D[1], ax = [...side[0].slice().reverse().map(([l, u]) => [sc - l, u]), ...side[1].slice(1).map(([l, u]) => [sc + l, u])];
    for (let k = 1; k < ax.length; k++) { const e = find(ax[k - 1][1], ax[k][1]); e.fly = id; e.fk = p.w >= FLY.wide ? 'w' : 'n'; e.fs = e.a === ax[k - 1][1] ? [ax[k - 1][0], ax[k][0]] : [ax[k][0], ax[k - 1][0]]; }
    // 세로 모양을 2m마다 적는다. 발치는 비탈(-5%)과 땅의 기울기를 잇는 3차 곡선
    const n = Math.ceil(LT / FLY.dz), gz = [], tz = []; for (let i = 0; i <= n; i++) { const s = Math.min(LT, i * FLY.dz), k = s < sc ? 0 : 1, d = Math.abs(s - sc), F = p.foot[k], g0 = p.zAt(p.arm[k], d), a = F.s - F.h, L = 2 * F.h; let z = g0; if (d < a) z = p.top(d); else if (d < F.end) { const u = (d - a) / L, z0 = p.top(a), z1 = p.zAt(p.arm[k], F.end), m0 = -FLY.i * L, m1 = F.gr * L; z = (2 * u ** 3 - 3 * u * u + 1) * z0 + (u ** 3 - 2 * u * u + u) * m0 + (-2 * u ** 3 + 3 * u * u) * z1 + (u ** 3 - u * u) * m1; } gz.push(+g0.toFixed(3)); tz.push(+Math.max(g0, z).toFixed(3)); }
    out.push({ id, k: p.w >= FLY.wide ? 'w' : 'n', p: p.p, w: p.w, cw: p.cw, hp: p.hp, sc, LT, n, ax: ax.map(([s, u]) => [+X[u].toFixed(3), +Y[u].toFixed(3), +s.toFixed(3)]), V: ax.map(q => q[1]), gz, tz });
  }
  return out;
}
/** 자리 s의 상판 높이와 땅 높이 */
export const deckZ = (f, s) => { const u = Math.max(0, Math.min(f.n, s / FLY.dz)), i = Math.min(f.n - 1, Math.floor(u)), k = u - i; return [f.tz[i] + (f.tz[i + 1] - f.tz[i]) * k, f.gz[i] + (f.gz[i + 1] - f.gz[i]) * k]; };
/** 점 (x, y)의 축 자리: [s, 왼쪽으로 벗어난 거리, 방향 x, y] */
export function flyAt(f, x, y) { let b = null; const P = f.ax; for (let k = 1; k < P.length; k++) { const a = P[k - 1], q = P[k], l = q[2] - a[2] || 1, ux = (q[0] - a[0]) / l, uy = (q[1] - a[1]) / l, t = (x - a[0]) * ux + (y - a[1]) * uy, c = Math.max(k === 1 ? -1e3 : 0, Math.min(k === P.length - 1 ? 1e3 : l, t)), dx = x - a[0] - ux * c, dy = y - a[1] - uy * c, d = dx * dx + dy * dy; if (!b || d < b[0] - 1e-9) b = [d, a[2] + c, (y - a[1]) * ux - (x - a[0]) * uy, ux, uy]; } return b.slice(1); }
/** 도시 고속 고가의 토막 f(expway.js part)에서: 토막 안의 길이 d → 구운 줄의 s, 거꾸로 */
export const toS = (f, d) => { const P = f.ax; let k = 1; while (k < P.length - 1 && P[k][2] < d) k++; const a = P[k - 1], b = P[k]; return a[3] + ((b[3] - a[3]) * (d - a[2])) / (b[2] - a[2] || 1); }, toD = (f, s) => { const P = f.ax; let k = 1; while (k < P.length - 1 && P[k][3] < s) k++; const a = P[k - 1], b = P[k]; return a[2] + ((b[2] - a[2]) * (s - a[3])) / (b[3] - a[3] || 1); };
/** 도시 고속 고가가 길을 벗어나 건너뛴 데(part의 J) 밑에 걸치는 필지인가. 그런 토막이 없으면 null */
export function underFly(flys) { const J = (flys || []).flatMap(f => f.J || []); if (!J.length) return null; const Q = J.flatMap(([a, b, c, d]) => { const l = Math.hypot(c - a, d - b), n = Math.ceil(l / 3); return Array.from({ length: n + 1 }, (_, k) => [a + ((c - a) * k) / n, b + ((d - b) * k) / n]); }), R = 10; // 상판 반폭 7.5m + 2.5m
  return lot => { const P = lot.gpoly || lot.poly; if (!P) return false; return Q.some(([x, y]) => { let inn = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [ax, ay] = P[i], [bx, by] = P[j]; if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inn = !inn; const vx = bx - ax, vy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy || 1))); if (Math.hypot(x - ax - vx * t, y - ay - vy * t) < R) return true; } return inn; }); }; }
