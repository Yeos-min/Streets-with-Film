// 땅 모양을 따르는 건물 바닥(2026-12-23, 조사/2026-12-23_건물바닥_모양.md). 필지 다각형(gpoly)을 변마다 물려 안으로 들이고, 실제 건물이 땅을 덮는 몫만큼만 남긴다(남는 땅은 뒤나 뒷모퉁이).
//   값의 근거: 도쿄 신주쿠·시부야 건물 16만 채(PLATEAU, 가공). 덮는 몫(FILL)·네모/비뚤/ㄱ자 몫(ELL)·옆 건물과의 틈(GAPS). 앞 물림은 lots.js의 lot.sb 그대로
import { mulberry32 } from '../../src/util.js';
import { convexCut, join, has } from './parcels.js';
import { area, hyp } from '../city/world/geo.js';
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], dot = (a, b) => a[0] * b[0] + a[1] * b[1], crs = (a, b) => a[0] * b[1] - a[1] * b[0];
export const FOOT = {
  q: [0.1, 0.25, 0.5, 0.75, 0.9], at: [100, 200, 500, 1500], // 땅 넓이로 나눈 다섯 칸의 분위
  fill: { house: [[46, 54, 62, 69, 75], [38, 47, 55, 63, 69], [32, 39, 48, 56, 63], [32, 39, 45, 51, 59], [32, 39, 45, 51, 59]], mansion: [[45, 55, 64, 72, 79], [43, 52, 61, 69, 75], [39, 49, 58, 66, 72], [45, 52, 60, 67, 73], [49, 56, 62, 68, 74]], office: [[46, 59, 70, 79, 85], [45, 57, 68, 77, 84], [42, 54, 66, 76, 83], [50, 60, 70, 79, 86], [59, 63, 69, 75, 83]], shop: [[49, 60, 70, 78, 84], [43, 55, 66, 75, 83], [40, 52, 64, 74, 82], [48, 58, 69, 78, 86], [52, 60, 68, 79, 85]] },
  ell: [[120, 0.17], [300, 0.39], [1000, 0.55], [1e9, 0.6]], // 바닥 넓이마다 ㄱ자 따위(파인 데가 있는 바닥)의 몫
  gap: [[0, 0.32], [0.25, 0.55], [0.5, 0.8], [1.1, 1]], // 이웃 쪽 경계에서 벽까지(이웃 건물과의 틈 0/0.5/1/2m의 절반)와 쌓은 몫
  // 덜 채우는 필지의 몫(앞 주차·마당). 나머지는 틈만 두고 꽉 채운다. 실제는 빈 땅이 건물마다 고르게 있지 않고 몇 곳에 몰려 있다: 구멍을 뺀 땅에서 건물이 도심 85%·그 밖 75%, 40~600㎡ 구멍은 1ha에 1.3·1.9곳(조사/2026-12-23_건물바닥_모양.md 8절)
  loose: { house: 0.08, mansion: 0.1, office: 0.05, shop: 0.04 }, rear: { house: [0.7, 1.8], other: [0.3, 1.1] }, // rear: 뒤 경계에서 물리는 거리 m
  // 비스듬한 변이 [바닥 ㎡ 밑, 하나 있는 바닥을 그대로 쓰는 몫, 둘↑]. 실제: 비스듬한 변 0/1/2↑ = 25~120㎡ 89/8/3, 120~300 77/12/11, 300~1000 63/15/23, 1000↑ 54/11/35%(신주쿠·시부야 28,048채)
  keepSlant: [[120, 0.45, 0.06], [300, 0.5, 0.14], [1000, 0.6, 0.28], [1e9, 0.7, 0.4]],
  steps: [[120, [0.6, 0.88, 1]], [300, [0.3, 0.62, 1]], [1e9, [0.16, 0.34, 0.6, 1]]], // 직각 바닥을 이루는 토막 수의 쌓은 몫(실제 파인 모서리 0/1/2/3↑에서)
  min: 30, keep: 0.9 }; // keep: 안쪽 네모가 이 몫을 넘게 담으면 네모로 짓는다
const kindOf = t => (t === 'house' || t === 'mansion' || t === 'office' ? t : 'shop');
/** 아무 모양에나 얹는 모임지붕: 처마 고리(ov만큼 밖)에서 변마다 같은 물매로 안으로 올라간다. 변이 사라지는 자리마다 끊는다.
 *  돌려주는 값 { faces: [[p, q, r, s, d0, d1]] (p→q 아래 선 깊이 d0, r→s 위 선 깊이 d1), cap: 꼭대기 평평한 고리(작으면 null), d: 꼭대기 깊이 } */
export function hip(ring, ov = 0.35, max = 6) {
  const E0 = ring.map((p, i) => { const q = ring[(i + 1) % ring.length], v = sub(q, p), l = hyp(...v) || 1; return { p, t: [v[0] / l, v[1] / l], i }; });
  const at = (E, d) => E.map((b, k) => { const a = E[(k - 1 + E.length) % E.length], pa = [a.p[0] - a.t[1] * d, a.p[1] + a.t[0] * d], pb = [b.p[0] - b.t[1] * d, b.p[1] + b.t[0] * d], den = crs(a.t, b.t); return Math.abs(den) < 0.02 ? pb : (k => [pa[0] + a.t[0] * k, pa[1] + a.t[1] * k])(crs(sub(pb, pa), b.t) / den); });
  const bad = (E, V) => { let w = -1, m = 0.01; for (let i = 0; i < E.length; i++) { const l = dot(sub(V[(i + 1) % E.length], V[i]), E[i].t); if (l < m) { m = l; w = i; } } return w; }, faces = []; let E = E0, d0 = -ov, V0 = at(E, d0);
  const put = (V1, d1) => { for (let i = 0; i < E.length; i++) faces.push([V0[i], V0[(i + 1) % E.length], V1[(i + 1) % E.length], V1[i], d0, d1]); };
  for (let d = d0 + 0.2; ; d += 0.2) { const V = at(E, d), w = d > max ? -2 : bad(E, V);
    if (w === -1 && simple(V)) continue; const dl = Math.max(d0, d - 0.2); let lo = dl, hi = d; if (w >= 0) for (let k = 0; k < 8; k++) { const m = (lo + hi) / 2; if (bad(E, at(E, m)) >= 0) hi = m; else lo = m; } const V1 = at(E, lo); if (lo > d0 + 1e-3) put(V1, lo); d0 = lo; V0 = V1; d = lo;
    if (w < 0 || E.length <= 3) break; const nE = E.length, ia = (w - 1 + nE) % nE, ib = (w + 1) % nE, len = i => hyp(...sub(V0[(i + 1) % nE], V0[i])); let ok = false;
    let E2 = E.filter((_, i) => i !== w && !(Math.abs(crs(E[ia].t, E[ib].t)) < 0.05 && i === (len(ia) < len(ib) ? ia : ib))); // 마주 보는 두 변이 만나면(좁은 날개의 용마루) 짧은 쪽도 뺀다
    for (let t = 0; t < 4 && E2.length >= 3; t++) { const n = E2.length, V2 = at(E2, d0 + 0.03), b = bad(E2, V2); if (b >= 0) { E2 = E2.filter((_, i) => i !== b); continue; } if (E2.some((e, i) => Math.abs(crs(E2[(i - 1 + n) % n].t, e.t)) < 0.02) || !simple(V2) || area(V2) > area(V0) * 1.05) break; ok = true; break; }
    if (!ok) break; E = E2; V0 = at(E, d0); }
  return { faces, cap: area(V0) > 0.05 ? V0 : null, d: d0 }; }
/** 고리 안에서 앞 변에 나란한 큰 네모: 지붕 위 물건(옥탑·물탱크)이 고리 밖으로 안 나가게 놓는 자리. { p, t, n, len, d } */
export function rectIn(R, e) { const Q = R.map(q => [dot(sub(q, e.p), e.t), -dot(sub(q, e.p), e.n)]), x0 = Math.min(...Q.map(q => q[0])), x1 = Math.max(...Q.map(q => q[0])), m = Math.max(4, Math.min(60, Math.ceil((x1 - x0) / 0.5))), h = (x1 - x0) / m, C = [];
  const chord = x => { const v = []; for (let i = 0; i < Q.length; i++) { const a = Q[i], b = Q[(i + 1) % Q.length]; if (a[0] > x !== b[0] > x) v.push(a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0])); } v.sort((p, q) => p - q); let b = null; for (let i = 0; i + 1 < v.length; i += 2) if (!b || v[i + 1] - v[i] > b[1] - b[0]) b = [v[i], v[i + 1]]; return b; };
  for (let k = 0; k < m; k++) { const a = chord(x0 + h * k + 1e-4), b = chord(x0 + h * (k + 1) - 1e-4); C.push(a && b && Math.min(a[1], b[1]) > Math.max(a[0], b[0]) ? [Math.max(a[0], b[0]), Math.min(a[1], b[1])] : null); }
  let g = null; for (let i = 0; i < m; i++) { let lo = -1e9, hi = 1e9; for (let j = i; j < m && C[j]; j++) { lo = Math.max(lo, C[j][0]); hi = Math.min(hi, C[j][1]); const w = h * (j - i + 1), d = hi - lo; if (d < 1) break; if (!g || w * d > g[0]) g = [w * d, x0 + h * i, w, lo, d]; } }
  if (!g) return null; return { p: [e.p[0] + e.t[0] * g[1] - e.n[0] * g[3], e.p[1] + e.t[1] * g[1] - e.n[1] * g[3]], t: e.t, n: e.n, len: g[2], d: g[4] }; }
/** 이 필지에 지을 바닥의 몫: 대부분 1(들어가는 만큼 다), 가끔 아래 표의 낮은 쪽 */
export function fillOf(type, A, u) { const p = FOOT.loose[kindOf(type)]; return u >= p ? 1 : fillQ(type, A, (u / p) * 0.6); }
/** 땅을 덮는 몫(0~1): 유형·땅 넓이·분위 u */
export function fillQ(type, A, u) { const q = FOOT.fill[kindOf(type)][FOOT.at.filter(v => A >= v).length], Q = FOOT.q; if (u <= Q[0]) return (q[0] - (1 - u / Q[0]) * 8) / 100; for (let i = 1; i < 5; i++) if (u <= Q[i]) return (q[i - 1] + ((q[i] - q[i - 1]) * (u - Q[i - 1])) / (Q[i] - Q[i - 1])) / 100; return (q[4] + ((u - Q[4]) / 0.1) * 6) / 100; }
/** 짧은 변과 곧은 꼭짓점을 뺀다 */
function tidy(P, tags, s = 0.7, bend = 0.035) { let L = P.map((p, i) => ({ p, g: tags[i] })); for (let r = 0; r < 40 && L.length > 3; r++) { let k = -1; for (let i = 0; i < L.length; i++) { const a = L[(i - 1 + L.length) % L.length].p, b = L[i].p, c = L[(i + 1) % L.length].p, u = sub(b, a), v = sub(c, b), lu = hyp(...u), lv = hyp(...v); if (lv < 1e-6 || lu < 1e-6 || Math.min(lu, lv) < s && Math.abs(crs(u, v)) / Math.max(lu, lv) < 0.12 || (Math.abs(crs(u, v)) < bend * lu * lv && dot(u, v) > 0)) { k = i; break; } } if (k < 0) break; if (L[(k - 1 + L.length) % L.length].g?.k === 'nb') L[(k - 1 + L.length) % L.length].g = L[k].g?.k ? (hyp(...sub(L[(k + 1) % L.length].p, L[k].p)) > 1 ? L[k].g : L[(k - 1 + L.length) % L.length].g) : L[(k - 1 + L.length) % L.length].g; L.splice(k, 1); } return L; }
const simple = R => { const n = R.length; for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) { if (i === 0 && j === n - 1) continue; const a = R[i], b = R[(i + 1) % n], c = R[j], d = R[(j + 1) % n], s = crs(sub(b, a), sub(c, a)), t = crs(sub(b, a), sub(d, a)), u = crs(sub(d, c), sub(a, c)), v = crs(sub(d, c), sub(b, c)); if (s * t < 0 && u * v < 0) return false; } return true; };
/** 변마다 d만큼 안으로 옮긴 고리. 뒤집힌 변은 빼고 다시 한다 */
function pull(L) { let E = L.map((q, i) => { const r = L[(i + 1) % L.length].p, v = sub(r, q.p), l = hyp(...v), t = [v[0] / l, v[1] / l]; return { t, g: q.g, p: [q.p[0] - t[1] * q.g.d, q.p[1] + t[0] * q.g.d], n0: q.p }; });
  for (let r = 0; r < 12 && E.length >= 3; r++) { const n = E.length, V = E.map((b, i) => { const a = E[(i - 1 + n) % n], den = crs(a.t, b.t); return Math.abs(den) < 0.02 ? b.p : (k => [a.p[0] + a.t[0] * k, a.p[1] + a.t[1] * k])(crs(sub(b.p, a.p), b.t) / den); }); let w = -1, m = 0.6; for (let i = 0; i < n; i++) { const l = dot(sub(V[(i + 1) % n], V[i]), E[i].t); if (l < m) { m = l; w = i; } } if (w < 0) return { ring: V, g: E.map(e => e.g) }; E.splice(w, 1); }
  return null; }
const half = (R, a, d) => { const o = []; for (let i = 0; i < R.length; i++) { const p = R[i], q = R[(i + 1) % R.length], x = crs(d, sub(p, a)), y = crs(d, sub(q, a)); if (x >= 0) o.push(p); if (x > 0 !== y > 0 && Math.abs(x - y) > 1e-9) o.push([p[0] + ((q[0] - p[0]) * x) / (x - y), p[1] + ((q[1] - p[1]) * x) / (x - y)]); } return o; };
/** 필지 둘레를 바닥 셈에 쓰기 좋게: 거의 곧은 길 쪽 변들은 한 변으로 편다. E[i] = null(이웃) 또는 { front, hw, walk, out(편 변이 필지 밖으로 나간 거리) } */
export function plot(P0, fr, f, open) {
  const key = p => p[0].toFixed(3) + ',' + p[1].toFixed(3), F = new Map(fr.map(q => [key(q[0]), q])), n = P0.length, S = [];
  for (let i = 0; i < n; i++) { const q = F.get(key(P0[i])), b = P0[(i + 1) % n]; if (!q) { S.push(null); continue; } const m = [(q[0][0] + b[0]) / 2, (q[0][1] + b[1]) / 2]; S.push({ road: q[3] === 'lane' ? null : open.road(m), h: Math.atan2(b[1] - P0[i][1], b[0] - P0[i][0]) }); }
  const same = (a, b) => a && b && (a.road === b.road || (a.road && b.road && a.road.cls === b.road.cls)), turn = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  let s = 0; for (let i = 0; i < n; i++) { const a = S[(i - 1 + n) % n], b = S[i]; if (!same(a, b) || turn(a.h, b.h) > 0.21) { s = i; break; } }
  const P = [], E = []; let cur = null, ch = null; const put = () => { if (!ch) return; const a = ch[0], b = ch[ch.length - 1], v = sub(b, a), l = hyp(...v) || 1; let out = 0; for (const q of ch) out = Math.max(out, crs(v, sub(q, a)) / l); P.push(a); const h = Math.atan2(v[1], v[0]); E.push({ front: same(cur, f) && turn(h, f.h) < 0.25, hw: cur.road ? cur.road.C.carr + cur.road.C.walk : 2, walk: !!cur.road && cur.road.C.walk > 0, out }); ch = null; cur = null; };
  for (let k = 0; k < n; k++) { const i = (s + k) % n, q = S[i], b = P0[(i + 1) % n]; if (!q) { put(); P.push(P0[i]); E.push(null); continue; } if (cur && same(cur, q) && turn(cur.h, q.h) < 0.21) { ch.push(b); continue; } put(); cur = q; ch = [P0[i], b]; } put();
  return { P, E }; }
/**
 * 바닥 하나. lot: 필지(fp = plot의 결과, o, t, n, sb, sbSide, type, seed, corner), T: 짓고 싶은 넓이
 * 돌려주는 값 { ring(0번이 앞 변), sides: [{k:'front'|'road'|'nb'|'back', hw, walk}], corner, stair } 또는 null
 */
export function footRing(lot, T) {
  const A = prep(lot), u = mulberry32((lot.seed ^ 0x2d71) >>> 0), u0 = u(), P = A && footPoly(lot, T, A), n = P ? slant(P.ring, P.ring) : 9, big = P ? P.area : 0, k = FOOT.keepSlant.find(q => big < q[0]);
  if (lot.abut && P && buildable(P.ring, lot, u0) && long(P.ring) < 4.2) return P; /* 가게 거리: 비스듬한 땅이면 비스듬하게, 앞을 꽉 채운다 */
  let f = P && (n === 0 || (n === 1 && u0 < k[1]) || (n > 1 && u0 < k[2])) ? P : null; if (f && (long(f.ring) > 3.2 || !buildable(f.ring, lot, u0) || !plain(f.ring))) f = null;
  if (!f && A) for (const S of [0, 2, 1]) { f = ortho(lot, T, A, S ? mulberry32((lot.seed ^ 0x71c5) >>> 0) : u, S); if (f && buildable(f.ring, lot, u0) && plain(f.ring)) break; f = null; } return f; }
/** 실제로 짓는 모양인가(2026-12-24, 예오스: 이런 요철은 시공사가 오케이했겠지 / 집 존나 특이하네). 가는 팔(폭 2.8m 밑)·짧은 턱(1.2m 밑)·많은 파임을 거른다.
 *  실제 바닥의 파인 모서리 0/1/2/3↑: 120㎡ 밑 83/12/4/1, 300 밑 61/24/11/4, 1000 밑 45/25/17/13(신주쿠·시부야. 평면의 작은 돌출까지 센 값)이고, 6층 넘는 건물은 거의 네모·ㄱ자다 */
export function buildable(R, lot, u = 0.5) {
  const n = R.length, A = Math.abs(area(R)); let dent = 0; for (let i = 0; i < n; i++) { const a = R[(i - 1 + n) % n], b = R[i], c = R[(i + 1) % n], v = sub(b, a), w = sub(c, b), lv = hyp(...v), lw = hyp(...w); if (lw < 1.2 && n > 4) return false; if (crs(v, w) < -0.17 * lv * lw) dent++; }
  const hi = (lot.floors || 2) >= 6; if (dent > (A < 120 ? 1 : A < 300 ? (u < 0.25 && !hi ? 2 : 1) : A < 1000 ? (hi ? 1 : u < 0.35 ? 3 : 2) : 3)) return false; if (!dent) return true;
  // 1.4m 깎았다 되불린 넓이가 줄면 가는 팔이 있다(0.7m 칸으로)
  const g = 0.7, x0 = Math.min(...R.map(p => p[0])) - 1.4, y0 = Math.min(...R.map(p => p[1])) - 1.4, W = Math.ceil((Math.max(...R.map(p => p[0])) - x0) / g) + 3, H = Math.ceil((Math.max(...R.map(p => p[1])) - y0) / g) + 3; if (W * H > 20000) return true;
  const M = new Uint8Array(W * H); for (let j = 0; j < H; j++) { const y = y0 + (j + 0.5) * g, X = []; for (let i = 0; i < n; i++) { const a = R[i], b = R[(i + 1) % n]; if (a[1] > y !== b[1] > y) X.push(a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1])); } X.sort((a, b) => a - b); for (let k = 0; k + 1 < X.length; k += 2) for (let i = Math.max(0, Math.ceil((X[k] - x0) / g - 0.5)); i < W && x0 + (i + 0.5) * g < X[k + 1]; i++) M[j * W + i] = 1; }
  const D = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2]], E = new Uint8Array(W * H), O = new Uint8Array(W * H); let all = 0, left = 0; for (let j = 2; j < H - 2; j++) for (let i = 2; i < W - 2; i++) if (M[j * W + i] && D.every(([a, b]) => M[(j + b) * W + i + a])) { E[j * W + i] = 1; for (const [a, b] of D) O[(j + b) * W + i + a] = 1; }
  for (let i = 0; i < W * H; i++) if (M[i]) { all++; if (O[i]) left++; } return left > all * 0.955; }
/** 둘레를 감싸는 볼록한 고리의 넓이 */
export const hullA = R => { const P = R.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), h = Q => { const o = []; for (const p of Q) { while (o.length > 1 && crs(sub(o[o.length - 1], o[o.length - 2]), sub(p, o[o.length - 2])) <= 0) o.pop(); o.push(p); } o.pop(); return o; }; return Math.abs(area([...h(P), ...h(P.reverse())])); };
/** 실제 건물에 있을 만한 바닥인가(2026-12-25, 예오스: 이런 건물이 왜 생기는지 파악하고 안 생기게). 도쿄 신주쿠·시부야 건물 53,537채(100㎡↑)와 같은 잣대로 쟀다:
 *  주축에서 10도 넘게 비스듬한 변이 둘레의 20%를 넘는 건물 300㎡↑ 9~14%, 63도보다 뾰족한 모퉁이가 있는 건물 2~4%, 비스듬하면서 볼록한 고리의 85%도 못 채우는 건물 2~6%. 평평하게 9~14%를 흉내 내면 이상한 것만 눈에 띄므로 드문 쪽은 아예 안 짓는다 */
export function plain(R) {
  const n = R.length, A = Math.abs(area(R)), s = area(R) > 0 ? 1 : -1; let x = 0, y = 0, per = 0; const V = R.map((p, i) => { const v = sub(R[(i + 1) % n], p), l = hyp(...v), a = Math.atan2(v[1], v[0]); x += l * Math.cos(4 * a); y += l * Math.sin(4 * a); per += l; return { v, l, a }; }), a0 = Math.atan2(y, x) / 4, H = Math.PI / 2;
  let sl = 0; for (const q of V) { const d = (((q.a - a0 + H / 2) % H) + H) % H; if (q.l > 1.2 && Math.abs(d - H / 2) > 0.175) sl += q.l; } if (sl > (A < 300 ? 0.3 : 0.2) * per) return false;
  const B = V.filter(q => q.l > 2); for (let i = 0; i < B.length; i++) { const p = B[i], q = B[(i + 1) % B.length], t = Math.atan2(crs(p.v, q.v), dot(p.v, q.v)) * s; if (t > 0 && Math.PI - t < 1.1) return false; }
  return A > (A < 300 ? 0.66 : A < 1200 ? 0.72 : 0.68) * hullA(R); }
/** 가장 얇은 폭 */
export const thin = R => { let b = 1e9, l = 0; for (let i = 0; i < 24; i++) { const a = (i * Math.PI) / 24, w = c => { let x = 1e9, y = -1e9; for (const p of R) { const v = p[0] * Math.cos(c) + p[1] * Math.sin(c); x = Math.min(x, v); y = Math.max(y, v); } return y - x; }, v = w(a); if (v < b) { b = v; l = w(a + Math.PI / 2); } } return [b, l]; };
const long = R => { const [w, l] = thin(R); return l / w; };
/** 주축에서 10도 넘게 비스듬한 변(1.2m↑)의 수 */
const slant = R => { let x = 0, y = 0; const V = R.map((p, i) => { const q = R[(i + 1) % R.length], v = sub(q, p), l = hyp(...v), a = Math.atan2(v[1], v[0]); x += l * Math.cos(4 * a); y += l * Math.sin(4 * a); return [l, a]; }), a0 = Math.atan2(y, x) / 4, H = Math.PI / 2; return V.filter(([l, a]) => { const d = (((a - a0 + H / 2) % H) + H) % H; return l > 1.2 && Math.abs(d - H / 2) > 0.175; }).length; };
/** 직각으로만 된 바닥(2026-12-24, 조사/2026-12-24_건물_검수.md): 비뚤어진 땅에서도 실제 건물의 77~89%는 직각이다. 앞에 나란한 네모 몇 개를 옆으로 이어 땅에 넣는다.
 *  앞에 나란한 세로 줄마다 땅의 앞뒤 끝을 재고, 앞뒤 끝이 곧은 토막(폭 3m↑) 1~4개로 가장 넓게 덮는 것을 고른다 */
function ortho(lot, T, { L, R }, u, S1 = 0) {
  const t = lot.t, back = [-lot.n[0], -lot.n[1]], Q = R.map(p => [dot(sub(p, lot.o), t), dot(sub(p, lot.o), back)]), x0 = Math.min(...Q.map(q => q[0])), x1 = Math.max(...Q.map(q => q[0])), m = Math.max(6, Math.min(90, Math.ceil((x1 - x0) / 0.5))), h = (x1 - x0) / m, wm = Math.max(1, Math.ceil(3 / h)), C = [];
  const chord = x => { const v = []; for (let i = 0; i < Q.length; i++) { const a = Q[i], b = Q[(i + 1) % Q.length]; if (a[0] > x !== b[0] > x) v.push(a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0])); } v.sort((p, q) => p - q); for (let i = 0; i + 1 < v.length; i += 2) if (v[i + 1] - v[i] > 3.4) return [v[i], v[i + 1]]; return null; };
  for (let k = 0; k < m; k++) { const E = [1e-4, h / 2, h - 1e-4].map(d => chord(x0 + h * k + d)); C.push(E.every(Boolean) ? [Math.max(...E.map(e => e[0])), Math.min(...E.map(e => e[1]))] : null); }
  const A0 = area(R), q = FOOT.steps.find(v => Math.min(T, A0) < v[0]), v = u(), S = Math.min(S1 || 9, 1 + q[1].findIndex(c => v < c)), pen = Math.max(5, 0.05 * A0); let F = [new Array(m).fill(null)], best = null;
  for (let s = 0; s < S; s++) { const G = new Array(m).fill(null); for (let i = 0; i < m; i++) { const pv = s ? (i ? F[s][i - 1] : null) : { v: 0, seg: [] }; if (!pv) continue; let lo = -1e9, hi = 1e9; for (let j = i; j < m && C[j]; j++) { lo = Math.max(lo, C[j][0]); hi = Math.min(hi, C[j][1]); if (hi - lo < 4) break; const w = j - i + 1; if (w < wm) continue; const z = pv.seg.at(-1); if (z && Math.min(z[3], hi) - Math.max(z[2], lo) < 3) continue; const a = pv.v + w * h * (hi - lo) - (s ? pen : 0); if (!G[j] || a > G[j].v) G[j] = { v: a, seg: [...pv.seg, [i, j + 1, lo, hi]] }; } }
    F.push(G); for (const g of G) if (g && (!best || g.v > best.v)) best = g; }
  if (!best) return null; let Z = best.seg.map(z => [x0 + z[0] * h, x0 + z[1] * h, z[2], z[3]]);
  // 앞선·뒷선의 1.2m 안 되는 어긋남은 한 줄로
  for (let i = 1; i < Z.length; i++) for (const [c, f] of [[2, Math.max], [3, Math.min]]) if (Math.abs(Z[i][c] - Z[i - 1][c]) < 1.2) { let a = i - 1; while (a > 0 && Z[a - 1][c] === Z[i - 1][c]) a--; const w = f(Z[i][c], Z[i - 1][c]); for (let k = a; k <= i; k++) Z[k][c] = w; }
  const A = () => Z.reduce((a, z) => a + (z[1] - z[0]) * (z[3] - z[2]), 0), fr = Math.min(...Z.map(z => z[2])), cap = V => { Z = Z.map(z => [z[0], z[1], z[2], Math.min(z[3], V)]).filter(z => z[3] - z[2] > 3); };
  // 길쭉한 정도: 실제 길이÷폭 중간 1.6, 하위 5%가 3.2(5층 넘는 가는 건물도 3 안쪽)
  { const lim = u() < 0.8 ? 2.6 : 3.4, D = Math.max(...Z.map(z => z[3])) - fr, W = Z.at(-1)[1] - Z[0][0]; if (W > D * lim) { let cut = W - D * lim; const right = lot.corner || u() < 0.5; while (cut > 0.01 && Z.length) { const z = right ? Z[0] : Z.at(-1), w = z[1] - z[0]; if (w - cut < 3) { cut -= w; right ? Z.shift() : Z.pop(); } else { if (right) z[0] += cut; else z[1] -= cut; cut = 0; } } } else if (D > W * lim) cap(fr + W * lim); }
  if (!Z.length) return null;
  if (A() > T * 1.05) { let lo = fr + 5.2, hi = Math.max(...Z.map(z => z[3])); const Z0 = Z; for (let i = 0; i < 14; i++) { const k = (lo + hi) / 2; Z = Z0; cap(k); if (A() > T) hi = k; else lo = k; } Z = Z0; cap(hi); }
  for (let i = Z.length - 1; i > 0; i--) if (Z[i][2] === Z[i - 1][2] && Z[i][3] === Z[i - 1][3]) { Z[i - 1][1] = Z[i][1]; Z.splice(i, 1); }
  if (!Z.length || A() < FOOT.min) return null; const O = []; for (const z of Z) O.push([z[0], z[2]], [z[1], z[2]]); for (const z of Z.slice().reverse()) O.push([z[1], z[3]], [z[0], z[3]]);
  let K = O.filter((p, i) => { const b = O[(i + 1) % O.length]; return hyp(p[0] - b[0], p[1] - b[1]) > 0.02; }); K = K.filter((p, i) => { const a = K[(i - 1 + K.length) % K.length], b = K[(i + 1) % K.length]; return Math.abs(crs(sub(p, a), sub(b, p))) > 1e-3; });
  const ring = K.map(p => [lot.o[0] + t[0] * p[0] + back[0] * p[1], lot.o[1] + t[1] * p[0] + back[1] * p[1]]), n = ring.length; if (n < 4 || thin(ring)[0] < 3.3) return null;
  // 변마다 바깥으로 나가 처음 만나는 필지 변이 무엇인가
  const sd = ring.map((p, i) => { const b = ring[(i + 1) % n], w = sub(b, p), l = hyp(...w), nn = [w[1] / l, -w[0] / l]; let g = null; for (const f of [0.5, 0.25, 0.75]) { const c = [p[0] + w[0] * f, p[1] + w[1] * f]; L.forEach((z, j) => { const y = L[(j + 1) % L.length].p, e = sub(y, z.p), d = crs(nn, e); if (Math.abs(d) < 1e-6) return; const k = crs(sub(z.p, c), e) / d, s = crs(sub(z.p, c), nn) / d; if (k > -0.05 && s >= 0 && s <= 1 && (!g || k < g.dist)) g = { ...z.g, dist: k, al: Math.abs(d) / hyp(...e) }; }); if (g) break; }
    if (!g) return { k: 'back', d: 0, l }; if (g.k === 'front' || g.k === 'road') return g.al > 0.75 && g.dist < 4.5 ? { ...g, l } : { k: 'back', d: 0, l }; return g.dist < 1.3 || g.stair ? { ...g, stair: g.stair && l >= 5 && g.dist > 1.4 && g.al > 0.98, l } : { k: 'back', d: 0, l }; });
  let f = -1; sd.forEach((s, i) => { if (s.k === 'front' && (f < 0 || s.l > sd[f].l)) f = i; }); if (f < 0 || sd[f].l < 3) return null; const rot = a => a.slice(f).concat(a.slice(0, f)), sides = rot(sd), corner = sides[1].k === 'road' && sides[1].l >= 4 ? 1 : -1;
  return { ring: rot(ring), sides, corner, chamfer: -1, stair: sides.findIndex(s => s.stair), area: A() }; }
function prep(lot) {
  const r = mulberry32((lot.seed ^ 0x4f17) >>> 0), gap = () => { const u = r(); return lot.abut ? 0.04 : FOOT.gap.find(q => u < q[1])[0]; }, uEll = r(), uSide = r(), uCut = r();
  const { P, E } = lot.fp, tags = P.map((p, i) => { const e = E[i], g = gap(); return e ? { k: e.front ? 'front' : 'road', hw: e.hw, walk: e.walk, d: (e.front ? lot.sb : Math.min(lot.sbSide ?? 0.6, 2)) + e.out } : { k: 'nb', d: Math.max(g, 0.04) }; });
  { const q = FOOT.rear[lot.type === 'house' ? 'house' : 'other'], g = q[0] + (q[1] - q[0]) * r(); P.forEach((p, i) => { if (tags[i].k !== 'nb') return; const v = sub(P[(i + 1) % P.length], p), l = hyp(...v) || 1; if (-(dot(v, lot.t) / l) > 0.7) tags[i].d = g; else if (lot.type === 'house') tags[i].d = Math.max(0.5, Math.min(tags[i].d + 0.15, 0.95)); }); }
  const L = tidy(P, tags); if (L.length < 3) return null;
  // 차 통로(lots/body.js): 앞 변에 잇닿은 이웃 쪽 변을 3.4m 들인다. pass 1 오른쪽(앞 변 다음), -1 왼쪽
  if (lot.pass) { const n = L.length; for (let i = 0; i < n; i++) if (L[i].g.k === 'nb' && (lot.pass > 0 ? L[(i - 1 + n) % n] : L[(i + 1) % n]).g.k === 'front') { let j = i, l = 0; for (let c = 0; c < 4 && l < 9 && L[j].g.k === 'nb'; c++) { L[j].g = { ...L[j].g, d: Math.max(3.4, L[j].g.d), pass: true }; l += hyp(...sub(L[(j + 1) % n].p, L[j].p)); j = (j + (lot.pass > 0 ? 1 : n - 1)) % n; } break; } }
  // 바깥 계단 자리: 이웃 쪽 긴 변 하나를 2.35m 들인다(접어 도는 계단 1.86m + 경계에서 50cm)
  if (lot.wantStair) { let b = null; const n = L.length; L.forEach((q, i) => { if (q.g.k !== 'nb' || q.g.pass) return; const l = hyp(...sub(L[(i + 1) % n].p, q.p)); if (l >= 6 && (!b || r() < 0.4)) b = q; }); if (b) b.g = { ...b.g, d: 2.35, stair: true }; }
  const o = pull(L); if (!o || o.ring.length < 3 || !simple(o.ring) || area(o.ring) < FOOT.min) return null;
  return { L, R: o.ring, uEll, uSide, uCut }; }
/** 땅 모양을 그대로 따르는 바닥 */
function footPoly(lot, T, { L, R, uEll, uSide, uCut }) {
  const t = lot.t, back = [-lot.n[0], -lot.n[1]], U = p => dot(sub(p, lot.o), t), V = p => dot(sub(p, lot.o), back), span = f => [Math.min(...R.map(f)), Math.max(...R.map(f))], at = (u, v) => [lot.o[0] + t[0] * u + back[0] * v, lot.o[1] + t[1] * u + back[1] * v];
  let A = area(R); const [v0, v1] = span(V), [u0, u1] = span(U), ell = FOOT.ell.find(q => Math.min(T, A) < q[0])[1];
  if (A > T * 1.04) {
    let done = false;
    if (uEll < ell * 1.25 && u1 - u0 > 7.5 && v1 - v0 > 8.5) { // 뒷모퉁이를 파낸다: 주차 자리나 채광 마당
      const cutA = Math.min(A - T, A * 0.42), left = lot.corner ? true : uSide < 0.5, k = 0.38 + 0.3 * uCut; let lo = 0.8, hi = (v1 - v0) * 0.72; const box = dv => { const wu = (u1 - u0) * k, a = left ? u0 - 3 : u1 - wu, b = left ? u0 + wu : u1 + 3; return [at(a, v1 - dv), at(b, v1 - dv), at(b, v1 + 5), at(a, v1 + 5)]; };
      let best = null; for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2, c = join(convexCut(R, box(m))[1]).filter(q => area(q) > 1); if (c.length !== 1) { hi = m; continue; } best = c[0]; if (A - area(c[0]) < cutA) lo = m; else hi = m; }
      if (best && A - area(best) > 4 && simple(best)) { R = best; A = area(R); done = true; } }
    if (A > T * 1.04) { // 뒤를 앞 길에 나란히 자른다
      const min = v0 + Math.min(v1 - v0, Math.max(5.2, done ? 7 : 0)); let lo = min, hi = v1, keep = null; for (let i = 0; i < 16; i++) { const m = (lo + hi) / 2, c = half(R, at(0, m), [-t[0], -t[1]]); if (c.length >= 3 && area(c) > T) hi = m; else lo = m; if (c.length >= 3 && simple(c)) keep = c; } if (keep && area(keep) >= FOOT.min) { R = keep; A = area(R); } }
  }
  // 뾰족한 모퉁이(55도 밑)는 폭 1.8m로 깎는다
  for (let i = 0; i < R.length; i++) { const n = R.length, a = R[(i - 1 + n) % n], b = R[i], c = R[(i + 1) % n], x = sub(a, b), y = sub(c, b), lx = hyp(...x), ly = hyp(...y); if (crs(sub(b, a), y) <= 0) continue; const an = Math.acos(Math.max(-1, Math.min(1, dot(x, y) / lx / ly))); if (an > 0.96) continue; const s = Math.min(0.9 / Math.sin(an / 2), lx * 0.45, ly * 0.45); R.splice(i, 1, [b[0] + (x[0] / lx) * s, b[1] + (x[1] / lx) * s], [b[0] + (y[0] / ly) * s, b[1] + (y[1] / ly) * s]); i++; }
  const R2 = tidy(R, R.map(() => null), 0.9, 0.02).map(q => q.p), n = R2.length; if (n < 3 || !simple(R2) || area(R2) < FOOT.min) return null;
  // 변마다 이름표: 들인 필지 변과 겹치면 그것, 아니면 뒤(새로 자른 면)
  const S = R2.map((p, i) => { const q = R2[(i + 1) % n], v = sub(q, p), l = hyp(...v), u = [v[0] / l, v[1] / l], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; let b = null; L.forEach((z, j) => { const a = z.p, c = sub(L[(j + 1) % L.length].p, a), lc = hyp(...c), w = [c[0] / lc, c[1] / lc]; if (dot(w, u) < 0.997) return; const h = crs(w, sub(m, a)), s = dot(w, sub(m, a)), e = Math.abs(h - z.g.d); if (e < 0.25 && s > -1 && s < lc + 1 && (!b || e < b[0])) b = [e, z.g]; }); return b ? { ...b[1], l } : { k: 'back', d: 0, l }; });
  let f = -1; S.forEach((s, i) => { if (s.k === 'front' && (f < 0 || s.l > S[f].l)) f = i; }); if (f < 0 || S[f].l < 3) return null;
  const rot = a => a.slice(f).concat(a.slice(0, f)), sides = rot(S), ring = rot(R2); let corner = -1, chamfer = -1; if (sides[1].k === 'road' && sides[1].l >= 4) corner = 1; else if (n > 3 && sides[2]?.k === 'road' && sides[1].l < 4 && sides[2].l >= 4) { corner = 2; chamfer = 1; }
  const stair = sides.findIndex(s => s.stair); return { ring, sides, corner, chamfer, stair, area: A };
}
