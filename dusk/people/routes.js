// 행인이 다니는 길을 만든다(2026-12-26에 walkers.js와 citypeople.js에서 떼어 냈다. 웹 워커: 구획을 만드는 일꾼이 길도 같이 만들어 보낸다. 전에는 구획이 들어올 때 화면 쪽에서 44~78ms 걸렸다).
// 길의 뜻과 수치는 citypeople.js 머리말에. three를 쓰지 않는다.
import { pointInRing } from '../../src/util.js';
import { ringEdges } from '../lots/river.js';

// ── 길 만들기: 꺾이는 점을 이어 모퉁이를 2.5m로 둥글게 깎고 0.25m 간격으로 다시 나눈다 ──
export const DS = 0.25;
/** R: 모퉁이를 깎는 반지름(「육교」의 길은 좁아서 0.6m) */
export function makeRoute(pts, R = 2.5) {
  const raw = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i], a = norm(sub(p, pts[i - 1])), b = norm(sub(pts[i + 1], p));
    const p0 = [p[0] - a[0] * R, p[1] - a[1] * R], p1 = [p[0] + b[0] * R, p[1] + b[1] * R];
    raw.push(p0);
    for (let k = 1; k < 12; k++) { const t = k / 12, u = 1 - t; raw.push([u * u * p0[0] + 2 * u * t * p[0] + t * t * p1[0], u * u * p0[1] + 2 * u * t * p[1] + t * t * p1[1]]); }
    raw.push(p1);
  }
  raw.push(pts[pts.length - 1]);
  // 길이로 다시 나누기
  const cum = [0]; for (let i = 1; i < raw.length; i++) cum.push(cum[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
  const L = cum[cum.length - 1], n = Math.floor(L / DS) + 1, X = new Float32Array(n), Y = new Float32Array(n), TX = new Float32Array(n), TY = new Float32Array(n);
  let j = 0;
  for (let i = 0; i < n; i++) {
    const s = i * DS; while (j < raw.length - 2 && cum[j + 1] < s) j++;
    const t = (s - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j]);
    X[i] = raw[j][0] + (raw[j + 1][0] - raw[j][0]) * t; Y[i] = raw[j][1] + (raw[j + 1][1] - raw[j][1]) * t;
  }
  for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); const d = norm([X[b] - X[a], Y[b] - Y[a]]); TX[i] = d[0]; TY[i] = d[1]; }
  return { X, Y, TX, TY, L: (n - 1) * DS, n, sgn: 1, doors: [] };
}
/** 「육교」 길에 적어 둔 높이(R.HY, 0.25m마다) */
export function hyAt(R, s) { const f = Math.max(0, Math.min(R.n - 1.001, s / DS)), i = Math.floor(f); return R.HY[i] + (R.HY[i + 1] - R.HY[i]) * (f - i); }
export function sub(a, b) { return [a[0] - b[0], a[1] - b[1]]; }
export function norm(v) { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; }
/** 길 위 s(길이), d(건물 쪽으로 벗어난 거리) → 2D 자리와 방향 */
export function at(r, s, d, out) {
  const f = Math.max(0, Math.min(r.n - 1.001, s / DS)), i = Math.floor(f), t = f - i;
  const x = r.X[i] + (r.X[i + 1] - r.X[i]) * t, y = r.Y[i] + (r.Y[i + 1] - r.Y[i]) * t;
  const tx = r.TX[i] + (r.TX[i + 1] - r.TX[i]) * t, ty = r.TY[i] + (r.TY[i + 1] - r.TY[i]) * t, l = Math.hypot(tx, ty) || 1;
  const nx = (-ty / l) * r.sgn, ny = (tx / l) * r.sgn; // 건물 쪽
  out[0] = x + nx * d; out[1] = y + ny * d; out[2] = tx / l; out[3] = ty / l; out[4] = nx; out[5] = ny;
  return out;
}

/** 가게 문: 불 켜진 가게(가게·편의점 불빛)의 가운데를 가까운 길에 붙인다. 「무한 걷기」도 쓴다. */
export function addDoors(routes, lights) {
  const tmp = new Float32Array(6);
  for (const Lt of lights) {
    if (Lt.kind !== 'shop' && Lt.kind !== 'konbini') continue;
    const c = [(Lt.a[0] + Lt.b[0]) / 2, (Lt.a[1] + Lt.b[1]) / 2];
    for (const r of routes) {
      let best = 1e9, bs = 0;
      for (let k = 0; k < r.n; k += 2) { const d = (r.X[k] - c[0]) ** 2 + (r.Y[k] - c[1]) ** 2; if (d < best) { best = d; bs = k * DS; } }
      if (best > 9) continue;
      at(r, bs, 0, tmp);
      const lat = (c[0] - tmp[0]) * tmp[4] + (c[1] - tmp[1]) * tmp[5];
      if (lat < 0.8 || lat > 3.2) continue;
      if (r.corners.some(cs => Math.abs(cs - bs) < 5) || bs < 8 || bs > r.L - 8) continue;
      if (r.doors.some(ds => Math.abs(ds - bs) < 2.5)) continue;
      r.doors.push(bs); if (Lt.hr) (r.dh ||= {})[bs] = Lt.hr; // dh: 가게의 시간표 번호(life.js). 닫은 가게로는 안 들어간다
    }
  }
  for (const r of routes) r.doors.sort((a, b) => a - b);
}

const OFF = 1.3, OFF_S = 0.65, RANK = { A: 0, B: 1, C: 2, D: 3, S: 3 }; // OFF_S: 「계단길 등급」 계단길(폭 2.5m)에서는 대지 경계에서 0.65m(길 가운데에서 0.6m씩 떨어진 두 줄)
const len = a => Math.hypot(a[0], a[1]);
/** 시장 거리(shop.mk)에서 걷는 줄이 땅 경계에서 떨어지는 거리. 좌판(lots/stalls.js, 길 쪽으로 STALL.max까지, 가운데는 STALL.clear를 남긴다) 앞을 지나게 바깥으로 민다(2026-12-29). h: 길의 가게 거리 표, c: 차도 반폭, w: 보도 폭, d: 보통 길의 값. 자동 걷기(player/autowalk.js)도 쓴다 */
export const mktOff = (h, c, w, d) => { if (!h || !h.mk || h.kind === 'bar') return d; if (h.ped) return Math.max(d, Math.min(1.35, c + w + 0.08 - 1.35) + 0.42); return w > 1.4 ? Math.max(d, Math.min(w - 0.4, Math.min(w - 1.3, 0.9) + 0.55)) : d; };

/** 새 도시(2026-12-23): 굽은 강가·길은 짧은 변이 이어진 것이라 8m 밑을 빼면 길이 물 위로 가로지른다(물 위를 걷는 사람). 곧은 선에서 0.5m 안에 드는 점을 먼저 지운다 */
function smooth(P) { const n = P.length; if (n < 4) return P; let far = 0, m = 0; P.forEach((p, i) => { const d = len(sub(p, P[0])); if (d > m) { m = d; far = i; } });
  const dp = (i, j) => { const a = P[i % n], b = P[j % n], v = sub(b, a), l = len(v) || 1; let k = -1, w = 0.2; for (let q = i + 1; q < j; q++) { const z = sub(P[q % n], a), d = Math.abs(z[0] * v[1] - z[1] * v[0]) / l; if (d > w) { w = d; k = q; } } return k < 0 ? [a] : [...dp(i, k), ...dp(k, j)]; };
  return [...dp(0, far), ...dp(far, n)]; }

const offRing = (r, x, y) => { let m = 1e9; for (let k = 0; k < r.length; k++) { const a = r[k], v = sub(r[(k + 1) % r.length], a), l2 = v[0] * v[0] + v[1] * v[1] || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * v[0] + (y - a[1]) * v[1]) / l2)); m = Math.min(m, Math.hypot(x - a[0] - v[0] * t, y - a[1] - v[1] * t)); } return m; };

/** 블록 하나의 길. net.segs로 변마다 어느 등급의 길에 면했는지 본다. 못 만들면 null */
function blockRoute(net, bl, doors) {
  const world = net.spec && net.spec.world, r = world && !bl.back ? smooth(bl.ring) : bl.ring, n = r.length, bk = bl.back || (world ? (q => q.some(Boolean) ? q : null)(ringEdges({ ring: r, around: bl.around || [] }).map(e => (e ? e.cut || e.rl : !!bl.riverBack))) : null); /* 물을 자른 선, 선로 쪽, 강가 건물 띠의 물 쪽도 뒤 변으로 본다 */ if (bl.area < 250) return null;
  if (bl.band) return null; // 「선로 띠」(2026-12-20, 예오스: 행인이 선로 띠(땅·깎음·둑 전부)에 들어가지 않게) 선로 띠 블록에는 둘레 길을 두지 않는다
  // 짧은 변(깎인 모퉁이 등 8m 미만)은 빼고, 남은 변을 1.3m 밖으로 민 선끼리 만나는 점을 잇는다
  let E = []; for (let i = 0; i < n; i++) { const a = r[i], b = r[(i + 1) % n], v = sub(b, a), l = len(v); if (bk && bk[i]) { if (E.length && !E[E.length - 1].cut) E.push({ cut: true }); continue; } if (l >= 8) E.push({ a, d: [v[0] / l, v[1] / l], l, mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }); }
  // 뒤 변(선로 울타리 쪽. bl.back)이 있는 블록: 뒤 변 밖 1.3m는 선로 띠 안이다. 한 바퀴 돌지 않고, 길 쪽 변이 가장 길게 이어진 구간만 오가는 열린 길로 만든다(양 끝에서 서서히 나타나고 사라진다)
  const open = !!(bk && bk.some(Boolean));
  if (open) { const runs = [[]]; for (const e of E) { if (e.cut) runs.push([]); else runs[runs.length - 1].push(e); } if (runs.length > 1 && !(bk[0]) && !(bk[n - 1])) { const f = runs.shift(); runs[runs.length - 1].push(...f); } E = runs.reduce((m, q) => (q.reduce((a, e) => a + e.l, 0) > m.reduce((a, e) => a + e.l, 0) ? q : m), []); if (!E.length) return null; }
  else if (E.length < 3) return null;
  for (const e of E) { let best = 1e9, off = OFF; e.rank = 2; for (const s of net.segs) { const q = sub(e.mid, s.o), t = q[0] * s.d[0] + q[1] * s.d[1], a = Math.abs(q[0] * s.n[0] + q[1] * s.n[1]); if (t < s.s0 - 12 || t > s.s1 + 12 || a > 14 || a >= best) continue; best = a; e.rank = RANK[s.cls]; off = s.cls === 'S' ? OFF_S : mktOff(s.e.tag && s.e.tag.shop, s.c, s.w, OFF); } e.o = [e.a[0] + e.d[1] * off, e.a[1] - e.d[0] * off]; }
  const P = E.map((e, i) => { const f = E[(i + 1) % E.length], den = e.d[0] * f.d[1] - e.d[1] * f.d[0]; if (Math.abs(den) < 0.05) return [(e.o[0] + e.d[0] * e.l + f.o[0]) / 2, (e.o[1] + e.d[1] * e.l + f.o[1]) / 2]; const w = sub(f.o, e.o), t = (w[0] * f.d[1] - w[1] * f.d[0]) / den; return [e.o[0] + e.d[0] * t, e.o[1] + e.d[1] * t]; }); // P[i] = 변 i의 끝 모퉁이
  // 새 도시(2026-12-22): 뾰족한 모퉁이(65도 밑)에서는 두 변을 민 선이 만나는 점이 찻길 한가운데까지 나간다. 대지 경계에서 2.2m 안으로 당긴다
  if (net.spec && net.spec.world) P.forEach((p, i) => { const e = E[i], f = E[(i + 1) % E.length]; if (e.d[0] * f.d[0] + e.d[1] * f.d[1] > -0.42) return; let m = 1e9, q = null; for (let k = 0; k < n; k++) { const a = r[k], b = r[(k + 1) % n], v = sub(b, a), l2 = v[0] * v[0] + v[1] * v[1] || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * v[0] + (p[1] - a[1]) * v[1]) / l2)), z = [a[0] + v[0] * t, a[1] + v[1] * t], d = len(sub(p, z)); if (d < m) { m = d; q = z; } } if (m > 2.2) P[i] = [q[0] + ((p[0] - q[0]) / m) * 2.2, q[1] + ((p[1] - q[1]) / m) * 2.2]; });
  if (open) { // 열린 길: 첫 변의 시작 1.5m 안쪽 → 변 사이 모퉁이 → 끝 변의 끝 1.5m 안쪽
    const f = E[0], g = E[E.length - 1], pts = [[f.o[0] + f.d[0] * 1.5, f.o[1] + f.d[1] * 1.5], ...P.slice(0, E.length - 1), [g.o[0] + g.d[0] * (g.l - 1.5), g.o[1] + g.d[1] * (g.l - 1.5)]];
    for (let k = 1; k < pts.length; k++) if (len(sub(pts[k], pts[k - 1])) < 5.5) return null;
    const R = makeRoute(pts); if (world) for (let i = 0; i < R.n; i += 8) if (offRing(r, R.X[i], R.Y[i]) > 3.5) return null; R.sgn = 1; R.corners = []; { let c = 0; for (let k = 1; k < pts.length - 1; k++) { c += len(sub(pts[k], pts[k - 1])); R.corners.push(c); } }
    R.busy = Math.min(...E.map(e => e.rank)) <= 1; R.c = [r.reduce((a, p) => a + p[0], 0) / n, r.reduce((a, p) => a + p[1], 0) / n];
    addDoors([R], doors); return R;
  }
  // 시작: 가장 조용한 변(등급 낮은 길, 같으면 긴 변)의 가운데
  let s = 0; for (let i = 1; i < E.length; i++) if (E[i].rank > E[s].rank || (E[i].rank === E[s].rank && E[i].l > E[s].l)) s = i;
  const a0 = P[(s - 1 + E.length) % E.length], a1 = P[s], m = [(a0[0] + a1[0]) / 2, (a0[1] + a1[1]) / 2], pts = [m];
  for (let k = 0; k < E.length; k++) pts.push(P[(s + k) % E.length]); pts.push(m);
  for (let k = 1; k < pts.length; k++) if (len(sub(pts[k], pts[k - 1])) < 5.5) return null; // 모퉁이를 둥글릴 자리가 없다
  const R = makeRoute(pts); if (world) for (let i = 0; i < R.n; i += 8) if (offRing(r, R.X[i], R.Y[i]) > 3.5) return null; // 블록 둘레에서 벗어난 길은 안 쓴다
  R.sgn = 1; R.corners = []; { let c = 0; for (let k = 1; k < pts.length - 1; k++) { c += len(sub(pts[k], pts[k - 1])); R.corners.push(c); } }
  R.busy = Math.min(...E.map(e => e.rank)) <= 1; R.c = [r.reduce((a, p) => a + p[0], 0) / n, r.reduce((a, p) => a + p[1], 0) / n];
  addDoors([R], doors);
  return R;
}

/** 「육교」(2026-12-12) 육교 하나를 건너는 길: 보도(걷는 줄) → 계단 → 다리 → 계단 → 건너편 보도. 높이를 0.25m마다 적어 둔다(R.HY).
 *  길 양 끝은 계단에서 보도를 따라 조금 간 자리다(블록 둘레 길과 이어지지 않는다: 사람은 거기서 서서히 나타나고 사라진다). 폭 ±0.45m, 무게 2.5배는 Claude가 정했다 */
function bridgeRoute(ground, br) {
  const [a, b] = br.stairs, s = br.s, W = br.c + s.w - 1.3, end = st => { const t = st.dir < 0 ? Math.max(s.s0 + 1, st.tb - 9) : Math.min(s.s1 - 1, st.tb + 9); return [s.o[0] + s.d[0] * t + s.n[0] * st.sg * W, s.o[1] + s.d[1] * t + s.n[1] * st.sg * W]; };
  const pts = [end(a), a.out, a.app, a.top, b.top, b.app, b.out, end(b)];
  for (let k = 1; k < pts.length; k++) if (len(sub(pts[k], pts[k - 1])) < 1.3) return null;
  const R = makeRoute(pts, 0.6); R.sgn = 1; R.corners = []; R.lim = 0.45; R.busy = true; R.c = br.ctr; R.bridge = true;
  R.HY = new Float32Array(R.n); for (let i = 0; i < R.n; i++) R.HY[i] = br.surf(R.X[i], R.Y[i]) ?? ground(R.X[i], R.Y[i]);
  return R;
}

/** 차 없는 가게 거리(2026-12-24): 길 가운데로도 걷는다. 블록 둘레 길은 가게 앞만 지나서 시장 거리가 비어 보였다. 폭이 되면 두 줄. 지붕 밑에서는 우산을 접는다(R.cover) */
function shopRoutes(segs) { const out = []; for (const s of segs) { const h = s.C.shop && s.e.tag && s.e.tag.shop; if (!h || s.s1 - s.s0 < 9) continue; const w = h.mk ? (s.c + s.w >= 3.6 ? 0.85 : 0) /* 좌판과 가게 앞 줄 사이만 */ : s.c > 2 ? s.c - 1.5 : 0; for (const a of w > 0.4 ? [w, -w] : [0]) { const p = t => [s.o[0] + s.d[0] * t + s.n[0] * a, s.o[1] + s.d[1] * t + s.n[1] * a], R = makeRoute([p(s.s0 + 0.3), p(s.s1 - 0.3)], 0.6); R.sgn = a < 0 ? -1 : 1; R.corners = []; R.lim = 0.9; R.busy = true; R.shop = true; if (h.mk) { R.mk = 1; R.lim = 0.5; } R.cover = h.kind === 'roof'; R.c = p((s.s0 + s.s1) / 2); addDoors([R], []); out.push(R); } } return out; }

/** 「역 앞」(2026-12-27, 예오스: 니가 만들 역들 너무 억지 아님?): 역 입구가 붙은 보도를 따라 걷는 길. 선로 띠 블록에는 둘레 길이 없어서 역 앞에 사람이 하나도 없었다.
 *  입구(빛의 gate) 앞을 지나는 길 토막의 그쪽 보도를 따라가고, 다른 길(블록 둘레)과 겹치기 시작하면 거기서 끊는다. R.gate = { s 길에서 입구 가운데, w 드나드는 폭, d 개찰 앞까지의 깊이, y 홀 바닥 }.
 *  둘레 길이 벌써 입구 앞을 지나면(광장) 그 길에 gate만 단다 */
function gateRoutes(net, lights, D, ground, L) { const out = [], tmp = new Float32Array(6);
  for (const l of lights) { if (!l.gate) continue; const c = [(l.a[0] + l.b[0]) / 2, (l.a[1] + l.b[1]) / 2], w = Math.max(0.6, len(sub(l.b, l.a)) - 1.2);
    const put = R => { let best = 1e9, bs = 0; for (let k = 2; k < R.n - 2; k++) { const d = (R.X[k] - c[0]) ** 2 + (R.Y[k] - c[1]) ** 2; if (d < best) { best = d; bs = k * DS; } } if (best > 100) return false; at(R, bs, 0, tmp); const lat = (c[0] - tmp[0]) * tmp[4] + (c[1] - tmp[1]) * tmp[5], al = Math.abs((c[0] - tmp[0]) * tmp[2] + (c[1] - tmp[1]) * tmp[3]); if (lat < 0.3 || al > (bs < 1 || bs > R.L - 1 ? 3.5 : 0.8)) return false; R.gate = { s: bs, w: Math.max(0, Math.min(w, 2 * (Math.min(bs, R.L - bs) - 0.5))), d: lat + l.gate.d, y: l.gate.y }; return true; };
    if (L.some(R => R.gate || R.bridge || R.shop ? false : put(R))) continue;
    let b = null; for (const s of net.segs) { const q = sub(c, s.o), t = q[0] * s.d[0] + q[1] * s.d[1], a = q[0] * s.n[0] + q[1] * s.n[1], g = Math.abs(a) - s.c - s.w; if (t < s.s0 - 0.5 || t > s.s1 + 0.5 || g < -1.5 || g > 8 || s.s1 - s.s0 < 3) continue; if (!b || Math.abs(g) < Math.abs(b.g)) b = { s, t: Math.max(s.s0 + 0.5, Math.min(s.s1 - 0.5, t)), g, sd: a < 0 ? -1 : 1 }; }
    if (!b) continue; const pad = z => z.c + z.w - Math.min(OFF, Math.max(0.6, (z.c + z.w) * 0.4)), P = (z, u, sd) => [z.o[0] + z.d[0] * u + z.n[0] * sd * pad(z), z.o[1] + z.d[1] * u + z.n[1] * sd * pad(z)];
    /** 입구에서 한쪽으로(f: +1 토막의 끝 쪽) 같은 보도를 따라간다. 우리 쪽으로 길이 갈라지면 거기서 끝난다(찻길을 건너지 않게) */
    const walk = f => { const pts = []; let z = b.s, sd = b.sd, L9 = f > 0 ? z.s1 - b.t : b.t - z.s0; for (let g = 0; g < 12; g++) { const nd = f > 0 ? z.e.b : z.e.a, O = nd && nd.out, u = [z.d[0] * f, z.d[1] * f], m = [z.n[0] * sd, z.n[1] * sd], k = O ? O.findIndex(h => h.e === z.e) : -1; if (L9 > 90 || k < 0 || O.length < 2) break; const h0 = O[k], cc = h0.d[0] * m[1] - h0.d[1] * m[0] > 0 ? 1 : -1, h = O[(k + cc + O.length) % O.length]; if (h.d[0] * u[0] + h.d[1] * u[1] < 0.8) break; const y = net.segs.find(q => q.e === h.e); if (!y) break;
        const f2 = y.d[0] * h.d[0] + y.d[1] * h.d[1] > 0 ? 1 : -1, s2 = y.n[0] * m[0] + y.n[1] * m[1] > 0 ? 1 : -1, A = P(z, f > 0 ? z.s1 : z.s0, sd), B = P(y, f2 > 0 ? y.s0 : y.s1, s2), v = [y.d[0] * f2, y.d[1] * f2], den = u[0] * v[1] - u[1] * v[0]; let q = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2]; if (Math.abs(den) > 0.05) { const w9 = sub(B, A), t9 = (w9[0] * v[1] - w9[1] * v[0]) / den, X = [A[0] + u[0] * t9, A[1] + u[1] * t9]; if (len(sub(X, q)) < 6) q = X; } pts.push(q); z = y; sd = s2; f = f2; L9 += y.s1 - y.s0; } pts.push(P(z, f > 0 ? z.s1 + 2 : z.s0 - 2, sd)); return pts; }; // 갈림목의 모퉁이 보도 2m까지
    const back = walk(-1).reverse(), mid = P(b.s, b.t, b.sd), all = [...back, ...walk(1)], pts = [all[0]]; for (const q of all.slice(1)) if (len(sub(q, pts[pts.length - 1])) > 3) pts.push(q); if (pts.length < 2) continue;
    let R = makeRoute(pts, 0.6); { let g = 0, best = 1e9; for (let k = 0; k < R.n; k++) { const d = (R.X[k] - mid[0]) ** 2 + (R.Y[k] - mid[1]) ** 2; if (d < best) { best = d; g = k; } } const hit = k => L.some(q => { for (let i = 0; i < q.n; i += 3) if ((q.X[i] - R.X[k]) ** 2 + (q.Y[i] - R.Y[k]) ** 2 < 1) return true; return false; }), lim = Math.round(95 / DS); let a = g, z = g; while (a - 6 >= 0 && g - a < lim && !hit(a - 6)) a -= 6; while (z + 6 < R.n && z - g < lim && !hit(z + 6)) z += 6; if (z - a < 56) continue; const q = []; for (let i = a; i <= z; i += 12) q.push([R.X[i], R.Y[i]]); R = makeRoute(q, 0.8); }
    R.sgn = b.sd; R.corners = []; R.busy = true; R.c = mid; const Z = dry(ground, net, R, D); if (!Z) continue; if (Z === R) addDoors([R], D); if (put(Z)) { out.push(Z); L.push(Z); } }
  return out; }

/** 새 도시: 길의 한 토막이 강물이나 턱 밑으로 떨어지면(다리 끝의 뾰족한 모퉁이) 떨어지지 않는 가장 긴 토막만 열린 길로 쓴다. 40m도 안 되면 버린다 */
function dry(ground, net, R, doors) { if (!R || !(net.spec && net.spec.world)) return R; const runs = []; let a = 0, g0 = ground(R.X[0], R.Y[0]), low = false; for (let i = 1; i < R.n; i++) { const g = ground(R.X[i], R.Y[i]); if (Math.abs(g - g0) > 0.9) { runs.push([a, i - 1]); a = i; low = true; } g0 = g; } if (!low) return R; runs.push([a, R.n - 1]);
  const z = runs.map(([p, q]) => { let m = 0; for (let i = p; i <= q; i += 4) m += ground(R.X[i], R.Y[i]); return { p, q, h: m / (Math.floor((q - p) / 4) + 1) }; }), top = Math.max(...z.map(q => q.h)), b = z.filter(q => q.h > top - 6).sort((u, v) => v.q - v.p - u.q + u.p)[0]; const pts = []; for (let i = b.p + 4; i <= b.q - 4; i += 24) pts.push([R.X[i], R.Y[i]]); if (pts.length < 7) return null;
  const N = makeRoute(pts, 1); Object.assign(N, { sgn: R.sgn, corners: [], busy: R.busy, c: R.c }); addDoors([N], doors); return N; }

/** 구획 하나의 길 목록. blockGround·roadGround: 그 구획의 발밑 높이(lots/groundfn.js) */
export function routesOf({ net, N, doors, lights, bridges, blockGround, roadGround }) {
  // 문 자리: 가게 불빛에 더해, 모든 건물의 문(집·맨션·사무소)도 드나드는 자리로 쓴다
  const D = [...lights, ...doors.filter(q => q.kind !== 'shop' && q.kind !== 'konbini').map(q => { const c = [(q.p0[0] + q.p1[0]) / 2 + q.n[0] * 0.6, (q.p0[1] + q.p1[1]) / 2 + q.n[1] * 0.6]; return { kind: 'shop', a: c, b: c }; })];
  // 이웃 구획의 강·선로 띠는 이 구획이 높이를 모른다: 떨어지는 자리로 친다(dry가 거기서 길을 끊는다)
  const own = new Set(N.blocks), pit = net.blocks.filter(b => (b.land === 'water' || b.band) && !own.has(b)).map(b => ({ r: b.ring, bb: b.ring.reduce((m, p) => [Math.min(m[0], p[0]), Math.max(m[1], p[0]), Math.min(m[2], p[1]), Math.max(m[3], p[1])], [1e9, -1e9, 1e9, -1e9]) }));
  const ground = (x, y) => blockGround(x, y) ?? (pit.some(q => x > q.bb[0] && x < q.bb[1] && y > q.bb[2] && y < q.bb[3] && pointInRing([x, y], q.r)) ? -99 : roadGround(x, y));
  const L = [...N.blocks.map(bl => dry(ground, net, blockRoute(net, bl, D), D)), ...bridges.map(br => bridgeRoute(ground, br)), ...shopRoutes(N.segs)].filter(Boolean);
  if (net.spec && net.spec.world) gateRoutes(net, lights, D, ground, L); return L;
}
