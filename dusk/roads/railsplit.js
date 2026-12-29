// 「선로 옆 필지」(3-2a 뒤, 2026-12-15. 예오스: 선로 띠(복선 + 울타리, 약 15m) 양옆에 뒤가 선로인 필지. 설계 5-1).
// 선로 통로 블록(선로 옆 길 사이, land 'rail')을 선로 띠로 갈라 양옆 띠 블록(필지를 나눈다)과 가운데 선로 띠 블록(land 'rail', 빈 땅·벽)으로 바꾼다.
//   띠 블록의 선로 쪽 변은 「뒤 변」(bl.back[i] = true: 길이 아닌 변. lots/lots.js가 줄을 세우지 않고 길 쪽 필지의 뒤로 쓴다).
//   뒤 변은 선로 말고도 쓸 수 있는 일반 표시다(예오스: 나중에 강변 공원·큰 부지·옹벽 쪽에도).
//   선로가 휘어 띠가 오목해지는 곳은 블록을 가로지르는 길이 이미 자르고, 그래도 오목한 꼭짓점(BAND.reflex 넘게 꺾인 곳)이 남으면 그 자리에서 선로에 직각으로 블록을 나눈다(나눈 선도 뒤 변).
//   역 승강장 구간에 걸리는 띠는 비워 둔다(역 앞은 3-2b). 가르지 못한 블록(선로 띠 선과 블록 둘레가 두 번씩 만나지 않는 것)은 전처럼 빈 통로로 둔다.
// 수치(꺾임 3도, 뒤 변 펴기 0.4m)는 Claude가 정했다. 띠 반폭: 7.5m(15m) → 5m(10m, 2026-12-15 예오스: 궤도 간격 3.8m 그대로, 울타리·뒤 변·둑 윗면·고가 판·방음벽을 다 같이)
// 「3-2b 역, 1걸음」(2026-12-20): 역 승강장 구간(rails[].st가 { t0, t1, side, par, … }인 것)에서는 띠 반폭이 BAND.plat으로 넓어진다(양 끝 BAND.taper m에 걸쳐). 정면 쪽 띠의 역 부지 구간(par)은 land 'station' 블록으로 떼어 내고(bl.sta에 역 정보),
//   나머지는 전처럼 뒤가 선로인 필지다(전에는 승강장 구간에 걸리는 띠를 통째로 비웠다). 떼는 선은 선로에 직각이고 뒤 변이다. 남는 조각이 BAND.minCut보다 짧으면 떼지 않고 역 부지에 넣는다. 부지 구간에 BAND.minSt보다 짧게 걸리는 조각(건너는 길 너머의 자투리)은 역 부지로 삼지 않는다. 역 앞 길에 붙은 조각은 BAND.minNear(8m)만 걸려도 받는다(좁아지는 구간의 둑·고가 역은 건너는 길이 26m마다 있어 그 조각이 15m쯤이다). 길이는 다 세계 거리다.
export const BAND = { half: 5, plat: 7.5, taper: 8, minCut: 12, minSt: 20, minNear: 8, reflex: (3 * Math.PI) / 180, simp: 0.4, maxSplit: 12 };
/** 선로 rail의 줄 좌표 t에서 띠 반폭(m): 역 승강장 구간에서 넓어진다 */
export function bandHalf(rail, t) { let h = BAND.half; for (const s of rail.st || []) { if (Array.isArray(s)) continue; const d = Math.min(t - s.t0, s.t1 - t) * (s.ws || 1); if (d > 0) h = Math.max(h, BAND.half + (BAND.plat - BAND.half) * Math.min(1, d / BAND.taper)); } return h; }

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k];
const crs = (a, b) => a[0] * b[1] - a[1] * b[0], dot = (a, b) => a[0] * b[0] + a[1] * b[1], len = a => Math.hypot(a[0], a[1]);
const inRing = (V, p) => { let c = false; for (let i = 0, j = V.length - 1; i < V.length; j = i++) { const a = V[i].p, b = V[j].p; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < a[0] + ((p[1] - a[1]) * (b[0] - a[0])) / (b[1] - a[1])) c = !c; } return c; };
const area = r => { let s = 0; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };

/** 선로 가운데 꺾은선 pts([x, y, …, t])에서 점 p의 부호 있는 거리(진행 방향 왼쪽 +)와 그 자리의 t */
function sd(pts, p) {
  let best = 1e18, d = 0, t = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], v = sub(b, a), L = len(v) || 1e-9, u = Math.max(0, Math.min(1, dot(sub(p, a), v) / (L * L))), q = add(a, v, u), e = len(sub(p, q));
    if (e < best) { best = e; d = crs(v, sub(p, a)) / L; t = a[3] + (b[3] - a[3]) * u; }
  }
  return { d, t };
}
/** 「묶음 4」 선로 높이 z(땅 밑이면 음수)를 그리는 깊이로 바꾼다: 땅 위로 치는 높이(−0.6m 위. 건널목이 있을 수 있다)는 0, −3m 밑은 그대로, 그 사이는 곧게 잇는다(건널목 옆에 턱이 지지 않게) */
export const cutDepth = z => (z >= -0.6 ? 0 : z <= -3 ? z : 1.25 * (z + 0.6));
/** 「묶음 4」 점 p에서 가장 가까운 선로의 높이(m. 땅 밑이면 음수). rails = spec.rails(점마다 [x, y, 높이, t]). 선로가 없으면 0 */
export function railZAt(rails, p) {
  let best = 1e18, z = 0;
  for (const r of rails || []) for (let i = 0; i + 1 < r.pts.length; i++) {
    const a = r.pts[i], b = r.pts[i + 1], v = sub(b, a), L2 = dot(v, v) || 1e-9, u = Math.max(0, Math.min(1, dot(sub(p, a), v) / L2)), e = len(sub(p, add(a, v, u)));
    if (e < best) { best = e; z = a[2] + (b[2] - a[2]) * u; }
  }
  return z;
}
/** 선로 가운데 꺾은선을 왼쪽으로 w만큼 옮긴 꺾은선(양끝을 200m 늘인다). 점마다 [x, y, t]. w는 수이거나 t → 수 */
function offsetLine(pts, w) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], v = sub(b, a), L = len(v) || 1;
    const ww = typeof w === 'function' ? w(pts[i][3]) : w; out.push([pts[i][0] - (v[1] / L) * ww, pts[i][1] + (v[0] / L) * ww, pts[i][3]]);
  }
  const ext = (p, q, k) => { const v = sub(p, q), L = len(v) || 1; return [p[0] + (v[0] / L) * k, p[1] + (v[1] / L) * k, p[2] + (p[2] - q[2] > 0 ? k : -k)]; };
  if (out.length >= 2) { out.unshift(ext(out[0], out[1], 200)); out.push(ext(out[out.length - 1], out[out.length - 2], 200)); }
  return out;
}
/** 선분 p-q와 꺾은선 O의 만나는 점들: { s(선분 위 0~1), k(O의 마디), u(그 마디 위 0~1), x } */
function hits(p, q, O) {
  const out = [], r = sub(q, p);
  for (let k = 0; k + 1 < O.length; k++) {
    const a = O[k], s = sub(O[k + 1], a), den = crs(r, s); if (Math.abs(den) < 1e-12) continue;
    const ap = sub(a, p), t = crs(ap, s) / den, u = crs(ap, r) / den;
    if (t >= 0 && t < 1 && u >= 0 && u < 1) out.push({ s: t, k, u, x: add(p, r, t) });
  }
  return out;
}
/** 고리 ring(반시계)을 꺾은선 O로 자른 바깥쪽(keep(p)가 참인 쪽) 조각. 꼭짓점마다 { p, back } (back: 이 점에서 다음 점까지가 뒤 변). 두 번 만나지 않으면 null */
function clipBy(ring, O, keep) {
  const n = ring.length, X = [];
  for (let i = 0; i < n; i++) for (const h of hits(ring[i], ring[(i + 1) % n], O)) X.push({ ...h, i });
  if (X.length !== 2) return null;
  X.sort((a, b) => a.i - b.i || a.s - b.s);
  const [x0, x1] = X, nx = x1.i === x0.i ? x1.x : ring[(x0.i + 1) % n], inA = keep([(x0.x[0] + nx[0]) / 2, (x0.x[1] + nx[1]) / 2]); // x0 바로 뒤가 남는 쪽이면 x0에서 들어가 x1에서 나간다
  const enter = inA ? x0 : x1, exit = inA ? x1 : x0, out = [{ p: enter.x, back: false }];
  for (let j = (enter.i + 1) % n, g = 0; g <= n; j = (j + 1) % n, g++) { out.push({ p: ring[j], back: false }); if (j === exit.i) break; }
  // 나가는 점에서 들어오는 점까지 O를 따라간다(뒤 변)
  out.push({ p: exit.x, back: true });
  const ka = exit.k + exit.u, kb = enter.k + enter.u;
  if (ka < kb) for (let k = Math.floor(ka) + 1; k <= Math.floor(kb); k++) out.push({ p: O[k].slice(0, 2), back: true });
  else for (let k = Math.floor(ka); k > Math.floor(kb); k--) out.push({ p: O[k].slice(0, 2), back: true });
  out[out.length - 1].back = true;
  const r = out.map(v => v.p); if (area(r) < 0) return null;
  return out;
}
/** 뒤 변 줄을 펴고(더글러스-포이커 BAND.simp) 겹친 점·한 줄의 점을 뺀다 */
function tidyV(V) {
  let o = [];
  for (const v of V) if (!o.length || len(sub(o[o.length - 1].p, v.p)) > 1e-3) o.push(v);
  while (o.length > 1 && len(sub(o[0].p, o[o.length - 1].p)) < 1e-3) o.pop();
  // 뒤 변이 이어지는 구간을 편다
  const keep = new Array(o.length).fill(true), n = o.length;
  let i0 = o.findIndex((v, i) => !o[(i - 1 + n) % n].back && v.back); if (i0 < 0) i0 = 0;
  for (let g = 0, i = i0; g < n; g++, i = (i + 1) % n) {
    if (!o[i].back || o[(i - 1 + n) % n].back) continue; // 뒤 변이 시작하는 점
    const run = [i]; let j = i; while (o[j].back && run.length <= n) { j = (j + 1) % n; run.push(j); if (j === i) break; }
    const dp = (a, b) => { if (b - a < 2) return; const A = o[run[a]].p, B = o[run[b]].p, v = sub(B, A), L = len(v) || 1; let m = -1, mk = 0; for (let k = a + 1; k < b; k++) { const e = Math.abs(crs(v, sub(o[run[k]].p, A))) / L; if (e > m) { m = e; mk = k; } } if (m > BAND.simp) { dp(a, mk); dp(mk, b); } else for (let k = a + 1; k < b; k++) keep[run[k]] = false; };
    dp(0, run.length - 1);
  }
  o = o.filter((_, i) => keep[i]);
  for (let pass = 0; pass < 2; pass++) o = o.filter((b, i) => { const a = o[(i - 1 + o.length) % o.length], c = o[(i + 1) % o.length]; const s = Math.abs(crs(sub(b.p, a.p), sub(c.p, b.p))) > 1e-4 * (len(sub(b.p, a.p)) * len(sub(c.p, b.p)) || 1); if (!s) a.back = a.back && b.back; return s; });
  return o;
}
/** 오목한 꼭짓점에서 선로에 직각인 선으로 나눈다. 돌려주는 값: 조각들(꼭짓점 목록) */
function splitConcave(V, pts, cnt) {
  const n = V.length;
  for (let i = 0; i < n; i++) {
    const a = V[(i - 1 + n) % n].p, b = V[i].p, c = V[(i + 1) % n].p, ang = Math.atan2(crs(sub(b, a), sub(c, b)), dot(sub(b, a), sub(c, b)));
    if (ang > -BAND.reflex) continue; // 반시계 고리에서 오른쪽으로 꺾이면 오목
    if (cnt.n >= BAND.maxSplit) return null;
    // 그 자리 선로 방향에 직각인 선
    const s0 = sd(pts, b), q = pts.reduce((m, p) => (Math.abs(p[3] - s0.t) < Math.abs(m[3] - s0.t) ? p : m), pts[0]), k = pts.indexOf(q), v = sub(pts[Math.min(pts.length - 1, k + 1)], pts[Math.max(0, k - 1)]), L = len(v) || 1, w = [-v[1] / L, v[0] / L];
    let best = null;
    for (let j = 0; j < n; j++) { if (j === i || (j + 1) % n === i) continue; const p = V[j].p, r = sub(V[(j + 1) % n].p, p), den = crs(w, r); if (Math.abs(den) < 1e-9) continue; const ap = sub(p, b), t = crs(ap, r) / den, u = crs(ap, w) / den; if (u >= 0 && u < 1 && Math.abs(t) > 0.05 && (!best || Math.abs(t) < Math.abs(best.t)) && inRing(V, add(b, w, t / 2))) best = { j, t, x: add(b, w, t) }; }
    if (!best) continue;
    cnt.n++;
    const A = [], B = [], j = best.j;
    // A: i → … → j, 나눈 점, (뒤 변으로) i
    for (let g = i; ; g = (g + 1) % n) { A.push({ ...V[g] }); if (g === j) break; }
    A.push({ p: best.x, back: true }); A[A.length - 2] = { ...A[A.length - 2] };
    // B: 나눈 점 → j+1 → … → i, (뒤 변으로) 나눈 점
    B.push({ p: best.x, back: V[j].back }); for (let g = (j + 1) % n; ; g = (g + 1) % n) { B.push({ ...V[g] }); if (g === i) break; }
    B[B.length - 1] = { ...B[B.length - 1], back: true };
    const ok = X => X.length >= 3 && area(X.map(v => v.p)) > 1;
    if (!ok(A) || !ok(B)) { cnt.n--; continue; }
    return [...(splitConcave(tidyV(A), pts, cnt) || [tidyV(A)]), ...(splitConcave(tidyV(B), pts, cnt) || [tidyV(B)])];
  }
  return [V];
}

/** 꼭짓점 목록 V({ p, back })를 선로의 줄 좌표 t 자리에서 선로에 직각인 선으로 나눈다: [t보다 작은 쪽, 큰 쪽](없으면 null). 나눈 선은 뒤 변 */
function splitAt(V, pts, t) {
  let i = 0; while (i + 2 < pts.length && pts[i + 1][3] < t) i++;
  const a = pts[i], b = pts[i + 1], f = (t - a[3]) / (b[3] - a[3] || 1), c = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], L = len(sub(b, a)) || 1, u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], s = p => dot(sub(p, c), u);
  const side = sg => { const out = [], n = V.length; for (let k = 0; k < n; k++) { const A = V[k], B = V[(k + 1) % n], sa = sg * s(A.p), sb = sg * s(B.p); if (sa >= 0) { out.push({ p: A.p, back: A.back }); if (sb < 0) out.push({ p: add(A.p, sub(B.p, A.p), sa / (sa - sb)), back: true }); } else if (sb >= 0) out.push({ p: add(A.p, sub(B.p, A.p), sa / (sa - sb)), back: A.back }); } const T = out.length >= 3 ? tidyV(out) : []; return T.length >= 3 && area(T.map(v => v.p)) > 20 ? T : null; };
  return [side(-1), side(1)];
}
/** 띠 조각 V에서 역 s의 부지 구간(par)을 떼어 낸다: [{ V, st(역 부지면 s, 아니면 null) }…] */
function carve(V, pts, s) {
  const ts = V.map(v => sd(pts, v.p).t), t0 = Math.min(...ts), t1 = Math.max(...ts), [pa, pb] = s.par, ws = s.ws || 1, near = t0 < s.tc + 20 / ws && t1 > s.tc - 20 / ws; if ((Math.min(t1, pb) - Math.max(t0, pa)) * ws < (near ? BAND.minNear : BAND.minSt)) return [{ V, st: null }]; // ws: 이 역에서 줄 좌표 1이 세계에서 몇 m인가(길이 잣대는 세계 거리다. 2026-12-20: 줄 좌표로 재서 늘어난 곳의 역이 부지를 못 받았다)
  const out = []; let W = V;
  if ((pa - t0) * ws > BAND.minCut) { const [lo, hi] = splitAt(W, pts, pa); if (lo && hi) { out.push({ V: lo, st: null }); W = hi; } }
  if ((t1 - pb) * ws > BAND.minCut) { const [lo, hi] = splitAt(W, pts, pb); if (lo && hi) { out.push({ V: hi, st: null }); W = lo; } }
  out.push({ V: W, st: s }); return out;
}

/**
 * net.blocks에서 선로 통로 블록(land 'rail')을 갈라 바꾼다. rails = spec.rails([{ N, pts, gaps, st }]). stats에 셈을 더한다.
 * 돌려주는 것: 새 블록 목록(i는 다시 매긴다)
 */
export function splitRailBlocks(blocks, rails, stats = {}) {
  if (!rails || !rails.length) return blocks;
  const out = [], tail = [];
  stats.선로띠 = stats.선로띠 || { 통로: 0, 띠: 0, 나눔: 0, 역비움: 0, 못가름: 0, 역부지: 0 };
  for (const bl of blocks) {
    if (bl.land !== 'rail') { out.push(bl); continue; }
    stats.선로띠.통로++;
    // 이 블록을 지나는 선로(가운데가 블록 안에 드는 것)
    const c = bl.ring.reduce((m, p) => [m[0] + p[0] / bl.ring.length, m[1] + p[1] / bl.ring.length], [0, 0]);
    let rail = null, bd = 1e9; for (const r of rails) { if (r.pts.length < 2) continue; const s = sd(r.pts, c); if (Math.abs(s.d) < bd) { bd = Math.abs(s.d); rail = r; } }
    if (!rail) { out.push(bl); stats.선로띠.못가름++; continue; }
    const pieces = []; let nsplit = 0;
    for (const sg of [1, -1]) {
      const hw = t => bandHalf(rail, t), O = offsetLine(rail.pts, t => sg * hw(t)), V = clipBy(bl.ring, O, p => { const q = sd(rail.pts, p); return sg * q.d > hw(q.t); });
      if (!V) { pieces.length = 0; break; }
      const cnt = { n: 0 }, parts = splitConcave(tidyV(V), rail.pts, cnt) || null; if (!parts) { pieces.length = 0; break; }
      stats.선로띠.나눔 += cnt.n; nsplit += cnt.n; pieces.push(...parts.map(P => ({ P, side: sg })));
    }
    if (!pieces.length) { out.push(bl); stats.선로띠.못가름++; continue; }
    // 가운데 선로 띠: 블록 둘레를 띠 안쪽으로 자른 것(벽과 빈 바닥). 두 바깥 선 사이
    const hwb = t => bandHalf(rail, t), Op = offsetLine(rail.pts, hwb), Om = offsetLine(rail.pts, t => -hwb(t)), Vp = clipBy(bl.ring, Op, p => { const q = sd(rail.pts, p); return q.d < hwb(q.t); });
    const band = Vp && clipBy(Vp.map(v => v.p), Om, p => { const q = sd(rail.pts, p); return q.d > -hwb(q.t); });
    out.push({ ...bl, ring: band ? band.map(v => v.p) : bl.ring, area: band ? area(band.map(v => v.p)) : bl.area, band: true, splits: nsplit }); // splits: 오목해서 더 나눈 수(railside.mjs가 센다)
    for (const { P: P0, side } of pieces) {
      // 3-2b: 정면 쪽 띠에서 역 부지를 떼어 낸다(side는 선로 진행 방향의 왼쪽이 +1 = 서쪽. 역의 정면 side는 동쪽이 +1)
      let parts = [{ V: P0, st: null }];
      for (const s of rail.st || []) if (!Array.isArray(s) && s.par && side === -s.side) parts = parts.flatMap(q => (q.st ? [q] : carve(q.V, rail.pts, s)));
      // 떼어서 늘어난 조각은 목록 끝에 붙인다(tail): 다른 블록의 번호(bl.i)가 그대로여야 그 블록의 필지·건물(번호가 씨앗이다)이 바뀌지 않는다
      parts.forEach(({ V: P, st }, pi) => { const dst = pi ? tail : out;
        const ring = P.map(v => v.p);
        if (st) { const tq = P.map(v => sd(rail.pts, v.p).t), near = Math.min(...tq) < st.tc + 20 / (st.ws || 1) && Math.max(...tq) > st.tc - 20 / (st.ws || 1); // near: 역 앞 길에 붙은 조각(건너는 길이 부지를 가르면 조각이 둘이 된다)
          stats.선로띠.역부지++; dst.push({ ring, area: area(ring), fronts: bl.fronts, land: 'station', back: P.map(v => v.back), rail: { N: rail.N, side }, sta: { N: st.N, S: st.S, kind: st.kind, plaza: st.plaza, side: st.side, half: st.half, near } }); return; }
        const ts = P.filter(v => v.back).map(v => sd(rail.pts, v.p).t), t0 = Math.min(...ts), t1 = Math.max(...ts);
        const station = (rail.st || []).some(q => Array.isArray(q) && t1 > q[0] && t0 < q[1]); // 3-2b 전의 도시(견주기용): 승강장 구간에 걸리는 띠는 비운다
        if (station) stats.선로띠.역비움++; else stats.선로띠.띠++;
        dst.push({ ring, area: area(ring), fronts: bl.fronts, land: station ? 'rail' : null, back: P.map(v => v.back), rail: { N: rail.N, side } });
      });
    }
  }
  out.push(...tail);
  out.forEach((b, i) => { b.i = i; });
  return out;
}
