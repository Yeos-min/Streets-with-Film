// 지하철의 줄·역 자리·깊이(2026-12-28, claude.ai의 Claude). three.js를 안 쓴다(일꾼·화면·시험이 같이 쓴다). 근거: 설계_층.md 3절, 조사/2026-12-28_지하철.md
//   줄과 역은 구운 도시(data/city시드.json)에 있고, 역마다 어느 큰길 밑에 어느 방향으로 눕는지와 출입구 자리는 tools/subbake.mjs가 미리 정해 data/sub시드.json에 적는다.
//   여기서는 그 역들을 곡선으로 이어 열차가 다니는 줄(자리 s → 좌표·레일 높이)을 만든다. 땅 위에서는 출입구만 보인다
export const SUB = {
  hw: 8.7, inn: 8.1, hmin: 6.4,   // 역 상자의 반폭: 바깥, 안쪽(m). 섬식 승강장 + 선로 둘. hmin: 콘코스가 가장 좁을 때의 반폭(좁은 길에서는 보도 밑 계단이 비켜 가게 좁힌다)
  pf: 4.25, tk: 5.8,              // 승강장 반폭, 선로 가운데(역 가운데에서)
  half: 75, reach: 118,           // 승강장 반길이, 콘코스까지의 반길이
  open: 7.6, gap: 0.35,           // 보도에 뚫린 입구의 길이(끝에서 머리 위 2.2m), 연석에서 띄우는 폭
  cover: 5.0,                     // 콘코스 바닥이 가장 낮은 출입구의 땅에서 얼마나 밑인가
  ch: 2.7, pc: 2.9, up: 1.1,      // 콘코스·승강장의 천장 높이, 레일 위 승강장 높이
  width: w => (w >= 5.6 ? 2.7 : w >= 4.9 ? 2.4 : w >= 4.2 ? 2.0 : 1.8), // 출입구 바깥 폭: 보도에 1.7m 넘게 남긴다
  rise: 0.165, tread: 0.3,
};
/** 땅에서 콘코스로 내려가는 계단: H = 내려가는 높이(문턱 한 단 15cm를 더한 것). 어귀에 한 단 올라서고(물막이) 1m 평평한 데를 지나 내려간다. 3m마다 참 1.2m.
 *  pieces: [자리 a, b, 높이 za, zb]…(어귀 땅에서), run: 맨 아랫단까지의 길이. 단 16.5cm까지·디딤 30cm(역 계단 치수는 조사/2026-12-24_역_치수.md) */
export const LAND = { sill: 0.15, flat: 1.0, rest: 1.2, wc: 2.4 }; // wc: 밑에서 꺾어 콘코스로 가는 통로의 폭
export function stairOf(H) { const n = Math.ceil(H / SUB.rise - 1e-6), r = H / n, fl = Math.ceil(H / 3.05), L = [[0, LAND.flat, LAND.sill, LAND.sill]]; let s = LAND.flat, z = LAND.sill, left = n; for (let k = 0; k < fl; k++) { const m = Math.round(left / (fl - k)); L.push([s, s + m * SUB.tread, z, z - m * r, m]); s += m * SUB.tread; z -= m * r; left -= m; if (k < fl - 1) { L.push([s, s + LAND.rest, z, z]); s += LAND.rest; } } return { n, r, pieces: L, run: s }; }
/** 선로 위의 천장(승강장 바닥에서). 옛 줄은 셋째 레일로 전기를 받아 낮고, 다른 줄은 전차선 자리가 있다 */
export const trackTop = era => (era === 'old' ? 3.45 : 4.25);
/** 줄의 시대: 옛 줄(1927~50년대) 14%, 1960~80년대 64%, 1990년대 22%(설계_층 3-3). drop: 콘코스 바닥에서 승강장까지 */
export const ERA = { old: { drop: 4.9 }, mid: { drop: 5.7 }, new: { drop: 13.5 } };
export const eraOf = (hu, i) => { const r = hu('sbE', i); return r < 0.14 ? 'old' : r < 0.78 ? 'mid' : 'new'; };
const hyp = Math.hypot, TAIL = 150; // 끝 역 뒤로 이어진 굴(열차가 역에서 되돌아 나온다: cars/trains.js가 160m 안쪽이면 끝 역으로 본다)
/** 구운 줄들: { i, P 점들, len, stops: [{ key, s, x, y, dir, ground }] }. 땅 위 역 곁(130m)을 지나면서 다른 역과 480m 넘게 떨어진 데에도 선다(갈아타는 역) */
export function subLines(baked) {
  const U = baked.stations.filter(t => !t.ground), G = baked.stations.filter(t => t.ground);
  return (baked.subway || []).map((a, i) => { const P = [[a[0] / 10, a[1] / 10, 0]]; for (let k = 2; k < a.length; k += 2) { const q = P[P.length - 1], x = q[0] + a[k] / 10, y = q[1] + a[k + 1] / 10; P.push([x, y, q[2] + hyp(x - q[0], y - q[1])]); }
    const near = (x, y) => { let b = null, d = 1e9; for (let k = 1; k < P.length; k++) { const p = P[k - 1], q = P[k], dx = q[0] - p[0], dy = q[1] - p[1], l = hyp(dx, dy) || 1e-9, u = Math.max(0, Math.min(1, ((x - p[0]) * dx + (y - p[1]) * dy) / (l * l))), e = hyp(p[0] + dx * u - x, p[1] + dy * u - y); if (e < d) { d = e; b = { d: e, s: p[2] + u * l, x: p[0] + dx * u, y: p[1] + dy * u, dir: [dx / l, dy / l] }; } } return b; };
    const S = []; for (const t of U) { const q = near(t.x, t.y); if (q.d < 12) S.push({ key: t.key, ...q, x: t.x, y: t.y }); }
    for (const t of G) { const q = near(t.x, t.y); if (q.d < 130 && S.every(z => Math.abs(z.s - q.s) > 480)) S.push({ key: t.key, ...q, ground: true }); }
    return { i, P, len: P[P.length - 1][2], stops: S.sort((p, q) => p.s - q.s) }; });
}
/** 한 역의 콘코스와 출입구를 다듬는다: 같은 쪽 보도에서 내려가는 길이 겹치는 출입구는 뒤의 것을 빼고, 비스듬히 내려가 콘코스 벽에 닿는 계단이 있으면 콘코스를 그만큼 좁힌다(5m까지. 더 좁아져야 하면 그 출입구를 뺀다) */
function tidy(t, zc) {
  const n = [-t.u[1], t.u[0]], all = []; return t.h.map((h, q) => { let hw = h.hw; const E = []; for (const e0 of h.e) { const e = { ...e0 }, X = e.p[0] - t.c[0], Y = e.p[1] - t.c[1], du = e.d[0] * t.u[0] + e.d[1] * t.u[1], dv = e.d[0] * n[0] + e.d[1] * n[1], um = X * t.u[0] + Y * t.u[1], v = X * n[0] + Y * n[1], R = stairOf(e.z + 0.15 + LAND.sill - zc[q]).run + LAND.wc, I = [Math.min(um, um + du * R) - 0.3, Math.max(um, um + du * R) + 0.3], sd = v > 0 ? 1 : -1, near = Math.min(v * sd, (v + dv * R) * sd) - e.w / 2 - 0.25, first = E.length === 0 && h.e.length === 1; if (all.some(z => z.sd === sd && I[0] < z.I[1] && I[1] > z.I[0])) continue; if (near < 5 && !first) continue; hw = Math.min(hw, Math.max(4.6, near)); all.push({ sd, I }); E.push(e); }
    // 통로가 콘코스 벽에 닿는 자리(비스듬한 출입구는 밑의 자리에서 벗어난다)에서 개찰(h0)과 바깥 끝(h1)을 다시 정한다
    let lo = 1e9, hi = 0; for (const e of E) { const X = e.p[0] - t.c[0], Y = e.p[1] - t.c[1], v = X * n[0] + Y * n[1], y = v > 0 ? 1 : -1, ov = e.o[0] * n[0] + e.o[1] * n[1], ou = e.o[0] * t.u[0] + e.o[1] * t.u[1], dv = e.d[0] * n[0] + e.d[1] * n[1], du = e.d[0] * t.u[0] + e.d[1] * t.u[1], R = stairOf(e.z + 0.15 + LAND.sill - zc[q]).run; for (const r of [R, R + LAND.wc]) { const te = (v + dv * r - y * hw) / ov, u = Math.abs(X * t.u[0] + Y * t.u[1] + du * r - ou * te); lo = Math.min(lo, u); hi = Math.max(hi, u); } }
    return { ...h, hw, e: E, zc: zc[q], h0: Math.max(38, lo - 4.3), h1: Math.max(hi + 1.5, lo + 8) }; }).filter(h => h.e.length); }
/** 줄이 다니는 길을 만든다. sub: data/sub시드.json, hu: 해시, name(열쇠) → { ja, kana, en } */
export function makeSubway(baked, sub, hu, name) {
  if (!sub || !sub.st || !sub.st.length) return null; const LN = subLines(baked), by = new Map(); for (const t of sub.st) (by.get(t.l) || by.set(t.l, []).get(t.l)).push(t);
  // 자리를 못 낸 역이 이어져 3km 넘게 벌어진 데서는 줄을 끊는다(역이 셋이 안 되는 토막은 안 쓴다). 역 사이가 3km면 이미 도시 지하철에서 드물게 먼 것이다 [Claude]
  const ST = [], lines = []; for (const l of LN) { const era = eraOf(hu, l.i), T = (by.get(l.i) || []).map(t => ({ t, s: l.stops.find(q => q.key === t.k)?.s ?? 0 })).sort((a, b) => a.s - b.s), runs = []; /* 누운 방향이 앞뒤 역을 이은 쪽과 62도 넘게 어긋난 역은 뺀다(줄이 급하게 꺾인다) */ for (let k = 0; k < T.length && T.length > 2; k++) { const p = T[Math.max(0, k - 1)].t.c, q = T[Math.min(T.length - 1, k + 1)].t.c, x = q[0] - p[0], y = q[1] - p[1], u = T[k].t.u; if ((x * u[0] + y * u[1]) / (hyp(x, y) || 1) < 0.47) { T.splice(k, 1); k = Math.max(-1, k - 2); } } T.forEach((q, k) => { if (!k || q.s - T[k - 1].s > 3000) runs.push([]); runs[runs.length - 1].push(q); });
    runs.forEach((R9, r) => { if (R9.length < 3) return; const o = { i: l.i * 10 + r, era, st: [], P: [], len: 0, no: 0 }; R9.forEach(({ t }, k) => { const zc = t.h.map(h => h.zt + 0.15 - SUB.cover), zp = Math.min(...zc) - ERA[era].drop, st = { l: o.i, key: t.k, no: k + 1, c: t.c, u: t.u, n: [-t.u[1], t.u[0]], zp, zr: zp - SUB.up, era, halls: tidy(t, zc), name: name(t.k), line: o }; o.st.push(st); ST.push(st); }); lines.push(o); }); }
  lines.forEach((o, k) => { o.no = k + 1; o.col = COLS[k % COLS.length]; }); // 노선 번호와 색: 1호선부터 차례로
  // 비탈: 역과 역 사이가 35‰(지하철의 보통 한도)를 넘지 않게 높은 쪽 역의 승강장을 내린다. 콘코스에서 내려가는 계단이 역 가운데를 넘지 않는 데까지만
  for (const o of lines) { const T = o.st, lim = T.map(q => Math.max(...q.halls.map(h => h.zc - Math.max(ERA[q.era].drop, (h.h0 - 18) / 2.25)))), up = k => 0.035 * Math.max(40, hyp(T[k].c[0] - T[k - 1].c[0], T[k].c[1] - T[k - 1].c[1]) - 2 * (SUB.reach - 6)) / 1.5; /* 1.5: 매끈하게 이은 비탈은 가운데가 평균보다 이만큼 가파르다 */ for (let it = 0; it < 6; it++) for (let k = 1; k < T.length; k++) { const u = up(k), a = T[k - 1], b = T[k]; if (a.zp > b.zp + u) a.zp = Math.max(lim[k - 1], b.zp + u); if (b.zp > a.zp + u) b.zp = Math.max(lim[k], a.zp + u); } for (const q of T) q.zr = q.zp - SUB.up; }
  // 역과 역 사이: 역에서 110m는 곧게, 그 사이는 곡선. 휘는 정도는 굽이가 가장 느슨해지게 고른다
  const bend = (p, u, q, v, D) => { let best = 0.42, br = 0; for (const f of [0.34, 0.42, 0.5, 0.58, 0.66, 0.75, 0.85]) { const m = D * f, C = [p, [p[0] + u[0] * m, p[1] + u[1] * m], [q[0] - v[0] * m, q[1] - v[1] * m], q], d1 = t => [0, 1].map(i => 3 * ((1 - t) ** 2 * (C[1][i] - C[0][i]) + 2 * (1 - t) * t * (C[2][i] - C[1][i]) + t * t * (C[3][i] - C[2][i]))), d2 = t => [0, 1].map(i => 6 * ((1 - t) * (C[2][i] - 2 * C[1][i] + C[0][i]) + t * (C[3][i] - 2 * C[2][i] + C[1][i]))); let r = 1e9; for (let k = 0; k <= 20; k++) { const a = d1(k / 20), b = d2(k / 20), c = Math.abs(a[0] * b[1] - a[1] * b[0]); r = Math.min(r, hyp(...a) ** 3 / (c + 1e-9)); } if (r > br * 1.02) { br = r; best = f; } } return best; };
  const put = (o, x, y, z) => { const q = o.P[o.P.length - 1]; if (!q) { o.P.push([x, y, z, 0]); return; } const d = hyp(x - q[0], y - q[1]); if (d > 0.01) o.P.push([x, y, z, q[3] + d]); };
  for (const o of lines) { const R = SUB.reach - 6; o.st.forEach((a, k) => { const b = o.st[k + 1], e = [a.c[0] - a.u[0] * (k ? R : TAIL), a.c[1] - a.u[1] * (k ? R : TAIL)]; put(o, e[0], e[1], a.zr); put(o, a.c[0], a.c[1], a.zr); a.s = o.P[o.P.length - 1][3]; const p = [a.c[0] + a.u[0] * (b ? R : TAIL), a.c[1] + a.u[1] * (b ? R : TAIL)]; put(o, p[0], p[1], a.zr); if (!b) return; const q = [b.c[0] - b.u[0] * R, b.c[1] - b.u[1] * R], D = hyp(q[0] - p[0], q[1] - p[1]), m = D * bend(p, a.u, q, b.u, D), c1 = [p[0] + a.u[0] * m, p[1] + a.u[1] * m], c2 = [q[0] - b.u[0] * m, q[1] - b.u[1] * m], n = Math.max(2, Math.ceil(D / 8)); for (let j = 1; j < n; j++) { const t = j / n, v = 1 - t, w = [v * v * v, 3 * v * v * t, 3 * v * t * t, t * t * t], f = t * t * (3 - 2 * t); put(o, p[0] * w[0] + c1[0] * w[1] + c2[0] * w[2] + q[0] * w[3], p[1] * w[0] + c1[1] * w[1] + c2[1] * w[2] + q[1] * w[3], a.zr + (b.zr - a.zr) * f); } }); o.len = o.P[o.P.length - 1][3]; }
  const L = new Map(lines.map(o => [o.i, o])), idx = (P, s) => { let a = 0, b = P.length - 1; while (b - a > 1) { const m = (a + b) >> 1; P[m][3] <= s ? (a = m) : (b = m); } return a; };
  /** 줄 i의 자리 s: [x, y, 방향 x, 방향 y] */
  const at = (i, s) => { const P = L.get(i).P, a = idx(P, s), p = P[a], q = P[a + 1], l = q[3] - p[3] || 1, f = (s - p[3]) / l, k = Math.max(0, Math.min(1, f)), dir = j => { const g = P[Math.max(0, j - 1)], h = P[Math.min(P.length - 1, j + 1)], w = hyp(h[0] - g[0], h[1] - g[1]) || 1; return [(h[0] - g[0]) / w, (h[1] - g[1]) / w]; }, u = dir(a), v = dir(a + 1), x = u[0] + (v[0] - u[0]) * k, y = u[1] + (v[1] - u[1]) * k, w = hyp(x, y) || 1; return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, x / w, y / w]; };
  const railZ = (i, s) => { const P = L.get(i).P, a = idx(P, s), p = P[a], q = P[a + 1]; return p[2] + (q[2] - p[2]) * Math.max(0, Math.min(1, (s - p[3]) / (q[3] - p[3] || 1))); };
  const proj = (i, x, y) => { const P = L.get(i).P; let b = null, d = 1e18; for (let k = 1; k < P.length; k++) { const p = P[k - 1], q = P[k], dx = q[0] - p[0], dy = q[1] - p[1], l2 = dx * dx + dy * dy || 1e-9, u = Math.max(0, Math.min(1, ((x - p[0]) * dx + (y - p[1]) * dy) / l2)), e = (p[0] + dx * u - x) ** 2 + (p[1] + dy * u - y) ** 2; if (e < d) { d = e; b = [Math.sqrt(e), p[3] + u * (q[3] - p[3])]; } } return b; };
  const len = i => L.get(i).len, SS = new Map(), stops = i => { let v = SS.get(i); if (!v) SS.set(i, (v = L.get(i).st.map(q => ({ s: q.s, x: q.c[0], y: q.c[1], name: q.name, key: q.key, h: hu('stv', q.key), low: false, xf: false, tr: 2 })))); return v; };
  // 출입구: 200m 칸마다
  const cells = new Map(); ST.forEach((st, k) => { st.id = k; let no = 0; for (const h of st.halls) for (const e of h.e) { e.no = ++no; e.st = st; e.hall = h; const c = Math.floor(e.p[0] / 200) + ',' + Math.floor(e.p[1] / 200); (cells.get(c) || cells.set(c, []).get(c)).push(e); } });
  const entries = (i, j) => cells.get(i + ',' + j) || [], around = (i, j) => { const o = []; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const e of entries(i + a, j + b)) if (e.p[0] > i * 200 - 80 && e.p[0] < i * 200 + 280 && e.p[1] > j * 200 - 80 && e.p[1] < j * 200 + 280) o.push(e); return o.length ? o : null; } /* 구획 하나가 볼 출입구들 */, near = (x, y, r) => ST.filter(q => hyp(q.c[0] - x, q.c[1] - y) < r + SUB.reach).sort((a, b) => hyp(a.c[0] - x, a.c[1] - y) - hyp(b.c[0] - x, b.c[1] - y));
  return { lines, st: ST, at, railZ, proj, len, stops, entries, around, near, line: i => L.get(i) };
}
const COLS = ['#d8472b', '#1f6fb5', '#2f8f4e', '#e08a1e', '#7a4fa3', '#c23a63', '#168c93', '#8a6a2f', '#5a6fc0', '#b0a02a', '#4f9ac0', '#a05a3a', '#6d8f2f', '#8f3f7a'];
