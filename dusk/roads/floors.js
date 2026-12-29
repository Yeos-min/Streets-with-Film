// 역 안의 바닥(홀·계단·승강장)의 높이를 자료에서 만든다(2026-12-26, 웹 워커. lots/groundfn.js와 같은 까닭). 자료 = { k, … }에 ground(x, y, 발 높이)를 붙여 돌려준다.
import { deckZ, flyAt } from '../city/world/flyover.js';
/** 늘 불이 켜진 실내의 면(역의 홀·통로)의 밝기 값(2026-12-29): 낮에도 꺼지지 않는다. k는 밤에만 켜지는 등의 -k와 같은 세기. 셰이더는 citymats.js */
export const LITE = k => -7 - k;
/** 선로 점 P([x, y, 높이, 자리]…)를 따라: at(t) 그 자리와 방향, side(q) 왼쪽 */
export function axis(P) {
  const at = t => { let a = 0, b = P.length - 1; while (b - a > 1) { const m = (a + b) >> 1; P[m][3] <= t ? (a = m) : (b = m); } const p = P[a], q = P[b], f = (t - p[3]) / (q[3] - p[3] || 1), l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return { p: [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f], u: [(q[0] - p[0]) / l, (q[1] - p[1]) / l], z: p[2] + (q[2] - p[2]) * f, i: a, f }; };
  const nrm = i => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; };
  const side = q => { const a = nrm(q.i), b = nrm(Math.min(P.length - 1, q.i + 1)), s = [a[0] + (b[0] - a[0]) * q.f, a[1] + (b[1] - a[1]) * q.f], l = Math.hypot(...s); return [s[0] / l, s[1] / l]; };
  return { at, side };
}
const STEP = 0.01;
/** 계단처럼 값 하나로 정해지는 높이를 1cm마다 적어 둔다 */
export const table = (f, a, b) => { const n = Math.max(2, Math.ceil((b - a) / STEP) + 1), v = new Float32Array(n); for (let i = 0; i < n; i++) v[i] = f(a + ((b - a) * (i + 0.5)) / n); return { a, b, v }; };
/** 꺾이는 자리들을 곧게 이은 높이 */
export const line = (f, at) => ({ p: at.map(x => [x, f(x)]) });
const read = (t, x) => { if (t.p) { const P = t.p; let i = 0; while (i + 2 < P.length && x > P[i + 1][0]) i++; const [a, b] = [P[i], P[i + 1]]; return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0] || 1); } return t.v[Math.max(0, Math.min(t.v.length - 1, Math.floor(((x - t.a) / (t.b - t.a)) * t.v.length)))]; };
/** d.k: 'fly' 고가차도의 상판(city/world/flyover.js), 'way' 고가 밑 홀과 계단, 'land' 땅 역 건물, 'deck' 승강장 */
export function floorOf(d) {
  if (d.k === 'fly') { const f = d.f, X = f.ax.map(q => q[0]), Y = f.ax.map(q => q[1]), b = [Math.min(...X) - 9, Math.max(...X) + 9, Math.min(...Y) - 9, Math.max(...Y) + 9]; return { ...d, ground(px, py, yR) { if (px < b[0] || px > b[1] || py < b[2] || py > b[3]) return null; const [s, o] = flyAt(f, px, py); if (s < 0 || s > f.LT || Math.abs(o) > d.hw) return null; const [z, g] = deckZ(f, s); return z - g > 0.02 && z <= yR + 0.62 ? z : null; } }; }
  if (d.k === 'room') return { ...d, ground(px, py, yR) { const x = px - d.p[0], y = py - d.p[1], t = x * d.T[0] + y * d.T[1], o = x * d.n[0] + y * d.n[1]; if (yR < d.yF - 0.9 || yR > (d.hi ?? d.yF + 4)) return null; { let y = null; for (const r of d.rc) if (t > r[0] && t < r[1] && o > r[2] && o < r[3]) { const z = r[4] ?? d.yF; if (z <= yR + 0.62 && (y === null || z > y)) y = z; } return y; } } }; // 광장 역의 역 건물
  const { at, side } = axis(d.P), c0 = at(d.s0), prj = (px, py) => { let v = ((px - c0.p[0]) * c0.u[0] + (py - c0.p[1]) * c0.u[1]) * d.sg, o = 0; for (let k = 0; k < 2; k++) { const q = at(d.s0 + d.sg * v), s = side(q), vx = px - q.p[0], vy = py - q.p[1]; v += (vx * q.u[0] + vy * q.u[1]) * d.sg; o = vx * s[0] + vy * s[1]; } return [v, o]; };
  const far = (px, py) => { const vx = px - c0.p[0], vy = py - c0.p[1]; return vx * vx + vy * vy > d.R2; };
  if (d.k === 'deck') return { ...d, deck: true, ground(px, py, yR) { if (yR < d.Yp - 0.7 || far(px, py)) return null; const { a, b, pieces, C0, hw, hole } = d; let t = (a + b) / 2, o = 0; for (let k = 0; k < 3; k++) { const q = at(Math.max(a, Math.min(b, t))), s = side(q), x = px - q.p[0], y = py - q.p[1]; t = Math.max(a, Math.min(b, t)) + x * q.u[0] + y * q.u[1]; o = x * s[0] + y * s[1]; } if (Math.abs(o - C0) > hw + 0.05 || !pieces.some(p => t >= p[0] - 0.05 && t <= p[1] + 0.05)) return null; if (hole && t > hole[0] && t < hole[1] && Math.abs(o - hole[2]) < hole[3] - 0.05) return null; return d.Yp; } };
  if (d.k === 'way') return { ...d, ground(px, py, yR) { if (far(px, py)) return null; const [v, o] = prj(px, py); let y = null; const take = z => { if (z <= yR + 0.62 && (y === null || z > y)) y = z; }; for (const f of d.fl) if (v >= f.d[0] - 0.02 && v <= f.d[1] + 0.02 && o >= f.o[0] - 0.05 && o <= f.o[1] + 0.05) take(read(f.t, v)); const f0 = (px - d.E0[0]) * d.N[0] + (py - d.E0[1]) * d.N[1]; if (Math.abs(o) < d.HALF && v < d.L && f0 < (d.ap ? 0.02 : 0.95)) take(d.yF); /* 앞마당: 길 가장자리에서 앞면까지 [옆 자리, 길 가장자리 d, 그 높이, 앞면 d]… */ if (d.ap && f0 >= 0.02 && Math.abs(o) < d.HALF + 0.1) { const A = d.ap; let i = 0; while (i + 2 < A.length && o > A[i + 1][0]) i++; const a = A[i], b = A[i + 1], k = Math.max(0, Math.min(1, (o - a[0]) / (b[0] - a[0] || 1))), m = q => a[q] + (b[q] - a[q]) * k, e = m(1), t = m(3); if (v > e - 0.5) take(d.yF + (m(2) - d.yF) * Math.max(0, Math.min(1, (t - v) / Math.max(0.3, t - e)))); } return y; } };
  return { ...d, ground(px, py, yR) { if (far(px, py)) return null; const [v, o] = prj(px, py), w = Math.abs(o); let y = null; const take = z => { if (z <= yR + 0.62 && (y === null || z > y)) y = z; }; if (v < 0.05 && v > -d.o1 - 0.05 && w > d.i0 - 0.05 && w < d.i1 + 0.05) take(read(d.up, -v)); if (v >= 0 && v <= d.L + 0.02 && w < d.X) take(d.yF); if (v >= d.L && v <= d.L + d.run && w > d.ST[0] - 0.05 && w < d.ST[1] + 0.05) take(read(d.dn, v - d.L)); return y; } };
}
/** 넘길 자료(함수를 뺀 것) */
export const bare = f => { const { ground, ...d } = f; return d; };
