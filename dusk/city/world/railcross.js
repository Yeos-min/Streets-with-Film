// 선로를 건너는 길의 진짜 모양(2026-12-26, claude.ai의 Claude. 새 도시만). 길은 선로 띠 안에서 굽거나 갈라지기도 한다.
//   전에는 건너는 점 하나에서 잰 기울기(1.1에서 자름)로 곧은 길이라 치고 역 앞면·다리 난간·울타리를 놓았다: 시드 9의 石沢역이 길을 가로막고, 깎은 선로 위의 난간이 찻길을 건너질렀다.
/** 건너는 점 v 둘레의 길 토막들 roads [[x0, y0, x1, y1, 폭]…]과 띠를 가로지르는 줄 path [[x, y, 다음 점까지의 폭]…](선로의 오른쪽 → 왼쪽). u = 그 자리 선로의 방향, R = 옆으로 보는 거리(m) */
//   건너는 자리가 점이 아니라 길 토막 위일 때(aside)는 v 대신 { e: 토막, x, y }
export function crossRoads(g, v, u, R = 18) {
  const { X, Y, A } = g, on = typeof v === 'object' ? v : null, vx = on ? on.x : X[v], vy = on ? on.y : Y[v], road = e => e.w > 0 && e.f !== 'rail', oth = (e, a) => (e.a === a ? e.b : e.a), lat = a => -(X[a] - vx) * u[1] + (Y[a] - vy) * u[0], near = a => Math.abs(lat(a)) < R && Math.hypot(X[a] - vx, Y[a] - vy) < 60;
  const roads = on ? [[X[on.e.a], Y[on.e.a], X[on.e.b], Y[on.e.b], on.e.w]] : [], seen = new Set(on ? [on.e] : []), done = new Set(on ? [on.e.a, on.e.b].filter(near) : [v]), st = [...done]; while (st.length) { const a = st.pop(); for (const e of A[a]) { if (!road(e) || seen.has(e)) continue; seen.add(e); roads.push([X[e.a], Y[e.a], X[e.b], Y[e.b], e.w]); const b = oth(e, a); if (!done.has(b) && near(b)) { done.add(b); st.push(b); } } }
  const dir = (a, b) => { const x = X[b] - X[a], y = Y[b] - Y[a], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
  const arm = s => { let best = null; if (on) best = { e: on.e, w: on.e.w }; else for (const e of A[v]) { if (!road(e)) continue; const d = dir(v, oth(e, v)), o = -d[0] * u[1] + d[1] * u[0]; if (o * s < 0.05) continue; if (!best || e.w > best.w + 0.5 || (e.w > best.w - 0.5 && Math.abs(o) > best.o)) best = { e, w: e.w, o: Math.abs(o) }; } if (!best) return null;
    const P = []; let e = best.e, a = on ? (lat(on.e.a) * s > lat(on.e.b) * s ? on.e.b : on.e.a) : v; for (let k = 0; k < 12; k++) { const b = oth(e, a), d = dir(a, b); P.push([b, e.w]); if (!near(b)) break; let nx = null, m = 0.2; for (const q of A[b]) { if (q === e || !road(q)) continue; const f = dir(b, oth(q, b)), z = f[0] * d[0] + f[1] * d[1] + 0.01 * q.w; if (z > m) { m = z; nx = q; } } if (!nx) break; a = b; e = nx; } return P; };
  const L = arm(-1), M = arm(1); if (!L || !M) return { roads, path: null };
  return { roads, path: [...L.slice().reverse().map(([b, w]) => [X[b], Y[b], w]), [vx, vy, M[0][1]], ...M.map(([b], k) => [X[b], Y[b], M[k + 1] ? M[k + 1][1] : M[k][1]])] };
}
/** 줄 P([x, y, 폭]…)의 가장자리: 왼쪽(g = 1)·오른쪽(-1)으로 폭의 반 + more */
export function edgeLine(P, g, more = 0) {
  const n = P.length, dir = k => { const x = P[k + 1][0] - P[k][0], y = P[k + 1][1] - P[k][1], l = Math.hypot(x, y) || 1; return [-y / l, x / l]; };
  return P.map((p, k) => { const a = k ? dir(k - 1) : null, b = k + 1 < n ? dir(k) : null, w = Math.max(k ? P[k - 1][2] : 0, k + 1 < n ? p[2] : 0) / 2 + more; if (!a || !b) { const d = a || b; return [p[0] + d[0] * g * w, p[1] + d[1] * g * w]; } const m = Math.max(0.5, 1 + a[0] * b[0] + a[1] * b[1]); return [p[0] + ((a[0] + b[0]) * g * w) / m, p[1] + ((a[1] + b[1]) * g * w) / m]; });
}
/** 점 p를 덮는 길 구간(m = 가장자리 밖으로 봐 주는 폭). 길 그물 net의 segs */
export const roadAt = (net, p, m = 0.4) => ((net && net.segs) || []).find(s => { const a = p[0] - s.o[0], b = p[1] - s.o[1], t = a * s.d[0] + b * s.d[1], o = a * s.n[0] + b * s.n[1]; return t > -0.3 && t < s.e.L + 0.3 && Math.abs(o) < s.c + s.w + m; }) || null;
/** 역 앞마당(hall.ap = [[옆 자리, 길 가장자리의 선로 자리]…])에서 옆 자리 o의 길 가장자리 */
export const apAt = (ap, o) => { let i = 0; while (i + 2 < ap.length && o > ap[i + 1][0]) i++; const [a, b] = [ap[i], ap[i + 1]]; return a[1] + (b[1] - a[1]) * Math.max(0, Math.min(1, (o - a[0]) / (b[0] - a[0] || 1))); };
/** 한 점에서 선로 둘이 엇갈리면(갈아타는 역) 건너는 점은 가까운 선로 하나에만 적힌다. 나머지 선로가 그 길을 넘어가는 자리를 찾아 적는다(2026-12-26: 위로 지나는 노선이 밑에 길이 있는 줄을 몰라 개찰이 없었다).
 *  밑으로 지나갈 높이가 나는 것만(길 높이는 안 바꾼다). XR에 '선로:자리' 열쇠로 넣는다 */
export function aside(g, C, V, XR, z) {
  const { X, Y } = g, by = new Map(), put = c => { (by.get(c.r) || by.set(c.r, []).get(c.r)).push(c); }; for (const c of XR.values()) put(c); const add = [], no = [];
  for (const e of g.E) { if (!(e.w > 0) || e.f === 'rail' || e.f === 'coast' || e.f === 'cut' || e.f === 'bridge') continue; const ax = X[e.a], ay = Y[e.a], bx = X[e.b], by9 = Y[e.b], l = Math.hypot(bx - ax, by9 - ay); if (l < 0.5) continue; const J = C.railsAt((ax + bx) / 2, (ay + by9) / 2, l / 2 + 1); if (!J.size) continue;
    for (const j of J) { const P = C.rail[j].pts; for (let k = 0; k + 1 < P.length; k++) { const p = P[k], q = P[k + 1]; if (Math.max(p[0], q[0]) < Math.min(ax, bx) - 1 || Math.min(p[0], q[0]) > Math.max(ax, bx) + 1 || Math.max(p[1], q[1]) < Math.min(ay, by9) - 1 || Math.min(p[1], q[1]) > Math.max(ay, by9) + 1) continue;
      const dx = q[0] - p[0], dy = q[1] - p[1], ex = bx - ax, ey = by9 - ay, d = ex * dy - ey * dx, L = Math.hypot(dx, dy) || 1, sn = Math.abs(d) / (L * l); if (sn < 0.42) continue; /* 25도보다 나란하면 건너는 것이 아니다 */ const t = ((p[0] - ax) * dy - (p[1] - ay) * dx) / d, f = ((p[0] - ax) * ey - (p[1] - ay) * ex) / d; if (t < -1e-6 || t > 1 + 1e-6 || f < -1e-6 || f > 1 + 1e-6) continue;
      const x = ax + ex * t, y = ay + ey * t, s = V.proj(j, x, y)?.[1]; if (s === undefined) continue; if ((by.get(j) || []).some(c => Math.abs(c.s - s) < (c.w + e.w) / 2 + 3)) continue; const u = [dx / L, dy / L], al = (ex * u[0] + ey * u[1]) / l, la = (-ex * u[1] + ey * u[0]) / l, h = z(e.a) * (1 - t) + z(e.b) * t, zr = V.railZ(j, s), c = V.crossing(e.w, h, zr); if (c.k === 'xing' || c.k === 'over' || c.z < h - 0.05) { no.push([j, s, zr - h, x, y]); continue; }
      const o = { zr, r: j, s, q: Math.max(-1.1, Math.min(1.1, al / la)), w: e.w, h, z: h, k: c.k, ...crossRoads(g, { e, x, y }, u) }; put(o); add.push([j + ':' + Math.round(s), o]); } } }
  for (const [k, o] of add) XR.set(k, o); globalThis.ASIDE?.push(...add.map(([, o]) => ['+', o.r, o.s, o.zr - o.h, o.k]), ...no.map(v => ['-', ...v])); }
