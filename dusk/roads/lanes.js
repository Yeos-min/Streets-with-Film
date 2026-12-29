// 차선이 갈림목을 지나 이어지는 셈(2026-12-26, claude.ai의 Claude. 새 도시 ?city=w에서만). 그리기는 roads/surface.js, 앞서는 길을 고르는 것은 roads/roadnet.js(nd.main).
//   이어지는 데: 굽는 점(갈래 둘)과, 신호 없는 갈림목의 앞서는 길. 끊기는 데: 신호의 정지선, 횡단보도, 일시정지, 건널목.
//   점선: 가운데선 5m 긋고 5m, 차로 선 6m 긋고 9m 띄운다(「区画線の設置様式について」 1974). 자리는 신호에서 신호까지 이어서 잰 길이(길의 ph, city/world/worldgen.js dashAt)라 옆길마다 새로 시작하지 않는다.
//   실선: 교차로·횡단보도·건널목 앞 30m(추월 금지 구간, 도로교통법 30조 3호)는 점선이 실선으로 바뀐다. 근거: 조사/2026-12-26_차선.md
export const DASH = { 5: [5, 10], 6: [6, 15], 7: [6, 15], 8: [6, 15] }; // 차선 표시 종류(fx/floor.js) → [긋는 길이, 한 바퀴]
/** 고가차도의 발치에 닿는 길: 그 끝 k 앞에서 차선과 분리대를 비우는 길이(그 자리는 roads/flyover.js가 칠한다). 아니면 0 */
export const footOf = (e, k) => { if (e.C.fly || e.C.code !== 6) return 0; const nd = k ? e.b : e.a, me = nd.out.find(h => h.e === e && h.end === k); return me && nd.out.some(h => h.e.C.fly && h.d[0] * me.d[0] + h.d[1] * me.d[1] < -0.9) ? Math.max(0, Math.min(30, e.L - e.T[1 - k] - 6)) : 0; };
const NEAR = 30, CRUMB = 1.5; // CRUMB: 교차로를 막 나온 자리에 이보다 짧게 남는 선 토막은 안 그린다(Claude가 정했다)
const mod = (v, m) => ((v % m) + m) % m;
/** 길 e의 자리 t(a 끝에서 m)를 이어서 잰 길이로 */
export const lineAt = (e, t) => (e.ph ? e.ph[0] + ((e.ph[1] - e.ph[0]) * t) / e.L : t);
export function laneLines(net) {
  const X = new Map(), P = new Map(); for (const m of net.marks) if (m.kind === 'cross') { const L = X.get(m.o); if (L) L.push(m); else X.set(m.o, [m]); }
  const big = e => e.C.code >= 5 && !e.C.shop && !(e.fl && e.fl.length);
  /** 칠이 있는 자리 a~b. 정지선이나 횡단보도(신호가 없으면 2m 앞의 정지선)보다 교차로 쪽은 비운다. n0·n1: 칠이 끝나는 자리, cut: 그 끝이 정지선·횡단보도인가 */
  const paint = e => { let q = P.get(e); if (q) return q; const far = (nd, sg) => (X.get(nd.p) || []).reduce((m, k) => ((k.d[0] * e.d[0] + k.d[1] * e.d[1]) * sg > 0.999 ? Math.max(m, k.s1 + (nd.sig ? 0.2 : 2.65)) : m), 0);
    const n0 = Math.max(e.stop[0] || 0, far(e.a, 1), footOf(e, 0)), n1 = e.L - Math.max(e.stop[1] || 0, far(e.b, -1), footOf(e, 1)); P.set(e, (q = { n0, n1, a: Math.max(n0, e.T[0]), b: Math.min(n1, e.L - e.T[1]), cut: [n0 > e.T[0] + 0.01, n1 < e.L - e.T[1] - 0.01] })); return q; };
  /** 길 e의 끝 k(0 a, 1 b)에서 차선이 이어지는 저쪽 갈래. 없으면 null */
  const mate = (e, k) => { const nd = k ? e.b : e.a; if (nd.sig || nd.xing || !big(e)) return null; const O = nd.out.filter(h => h.e.cls !== 'X'), me = h => h.e === e && h.end === k, M = O.length === 2 ? O : nd.main; if (!M) return null; const h = me(M[0]) ? M[1] : me(M[1]) ? M[0] : null; return h && big(h.e) && h.e.C.code === e.C.code ? h : null; };
  /** 이 길에 차선을 긋나: 5m도 안 되는 외톨이 토막에는 안 긋는다(50cm짜리 선 부스러기) */
  const shown = e => { const q = paint(e); return q.b - q.a >= 5 || (!q.cut[0] && !!mate(e, 0)) || (!q.cut[1] && !!mate(e, 1)); };
  /** 끝 K 쪽으로 달려 자리 t에서 끊길 때 그 앞 실선이 놓이는 자리 [작은 쪽, 큰 쪽](이어서 잰 길이). 시작은 점선 한 토막의 처음에 맞춘다 */
  const zone = (e, t, K) => { const [on, per] = DASH[e.C.code], S = lineAt(e, t), up = (!e.ph || e.ph[1] > e.ph[0]) === (K === 1); return up ? [Math.round((S - NEAR) / per) * per, S + 0.01] : [S - 0.01, on + Math.round((S + NEAR - on) / per) * per]; };
  const same = (e, K, h) => Math.abs(lineAt(e, K ? e.L : 0) - lineAt(h.e, h.end ? h.e.L : 0)) < 0.5;
  /** 길 e를 끝 K 쪽으로 달릴 때 앞에 있는 끊기는 데의 실선 자리. 가까이에 없으면 null */
  const ahead = (e, K, d = 0) => { const q = paint(e); if (q.cut[K]) return zone(e, K ? q.n1 : q.n0, K); const h = mate(e, K); return h && d < NEAR + 8 && same(e, K, h) ? outward(h, d + e.T[K] + h.T) : null; };
  /** 갈림목에서 갈래 h로 나갈 때 */
  const outward = (h, d = 0) => { const q = paint(h.e), k = h.end; return q.cut[k] ? zone(h.e, k ? h.e.L - h.T : h.T, 1 - k) : ahead(h.e, 1 - k, d + Math.max(0, q.b - q.a)); };
  /** 길 구간에서 점선이 아닌 자리: 쪽 g(+1은 b 쪽으로 가는 차로)마다 [t0, t1, 1 실선 | -1 빈칸]의 목록 */
  const plan = e => {
    const R = { 1: [], '-1': [] }, q = paint(e), [on, per] = DASH[e.C.code], k = e.ph ? (e.ph[1] - e.ph[0]) / e.L : 1, inv = s => (s - lineAt(e, 0)) / k;
    for (const [K, g] of [[1, 1], [0, -1]]) { const z = ahead(e, K); if (!z) continue; const u = inv(z[0]), v = inv(z[1]), a = Math.max(q.a, Math.min(u, v)), b = Math.min(q.b, Math.max(u, v)); if (b > a + 0.02) for (const w of e.C.code === 5 ? [1, -1] : [g]) R[w].push([a, b, 1]); }
    if (e.C.code >= 6) for (const [K, g] of [[0, 1], [1, -1]]) if (q.cut[K]) { const t = K ? q.n1 : q.n0, u = mod(lineAt(e, t), per), left = k > 0 === (K === 0) ? on - u : u; if (u < on && left < CRUMB) R[g].push(K ? [t - left - 0.02, t, -1] : [t, t + left + 0.02, -1]); }
    return R;
  };
  /** 갈림목 안: 갈래 a의 끝에서 b의 끝까지 길이 G인 굽이에서 쪽 g(+1은 a 쪽으로 나가는 차로)의 선을 긋는 자리 [x0, x1](a의 끝에서 잰 길이) */
  const across = (a, b, G, g) => {
    const [on, per] = DASH[a.e.C.code], Sa = lineAt(a.e, a.end ? a.e.L - a.T : a.T), Sb = lineAt(b.e, b.end ? b.e.L - b.T : b.T), D = Sb - Sa, lo = Math.min(Sa, Sb), hi = Math.max(Sa, Sb); if (Math.abs(hi - lo - a.T - b.T) > 0.5) return G > on ? [[(G - on) / 2, (G + on) / 2]] : []; // 이어 잰 길이가 안 맞으면(창 밖) 가운데에 한 토막
    const L = []; for (let m = Math.floor(lo / per) * per; m < hi; m += per) L.push([m, m + on]); for (const z of [g > 0 || a.e.C.code === 5 ? outward(a) : null, g < 0 || a.e.C.code === 5 ? outward(b) : null]) if (z) L.push(z);
    const R = []; for (const [u, v] of L.map(([u, v]) => [Math.max(lo, u), Math.min(hi, v)]).filter(([u, v]) => v > u + 0.02).sort((p, q) => p[0] - q[0])) { const q = R[R.length - 1]; if (q && u <= q[1] + 0.02) q[1] = Math.max(q[1], v); else R.push([u, v]); }
    return R.map(([u, v]) => [((u - Sa) / D) * G, ((v - Sa) / D) * G].sort((p, q) => p - q));
  };
  return { paint, mate, shown, plan, across };
}
