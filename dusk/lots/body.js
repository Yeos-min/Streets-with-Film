// 넓은 땅의 뒷동과 차 통로(2026-12-27, claude.ai의 Claude). 새 도시만.
//   까닭: 앞 길에 나란한 바닥 하나로만 지어서, 뒤로 길거나 꺾인 땅은 지을 몫의 반도 못 채웠다. 시드 9 시작 자리의 16구획에서 450㎡가 넘는 땅 166곳 가운데 65곳. 뒤 1,000~2,000㎡가 통째로 비어서
//   잔디와 나무를 채우니 블록 안에 작은 숲이 섰다(3110,-2238).
//   실제: 블록 안은 꽉 차 있고 빈 땅은 공원·학교 같은 큰 덩어리에 몰려 있다(조사/2026-12-23_건물바닥_모양.md 8절). 길에서 10m 넘게 안쪽에 선 큰 건물(150㎡↑, 3층↑)은 신주쿠·시부야에서 1ha에 0.45채,
//   공동주택은 층 가운데값 4~7(열에 하나는 10~15층)이고 옆 큰 건물까지 2~5m(조사/2026-12-27_뒷동.md)
//   법: 같은 땅의 두 건물은 벽 사이 가운데 선에서 2층부터 5m 안이면 불에 견디는 창을 달아야 한다(건축기준법 2조 6호) → 창끼리 마주 보면 대개 10m쯤 띄운다. 큰 공동주택의 창 앞 빈터는 3m(요코하마시 건축기준조례 20조의2)
//   Claude가 정한 것(자료 없음): 뒷동을 세우는 몫(0.55·0.85), 용적률 한도 4.5, 통로 폭 3.4m, 앞 건물과의 틈
import { mulberry32, ringArea } from '../../src/util.js';
export const BODY = { min: 450, left: 330, short: 0.6, far: 4.5, p: [0.55, 0.85] /* 남는 땅이 900㎡를 넘으면 뒤쪽 값 */, pass: 3.4, area: 120, w0: 8.5, len0: 11, len: [30, 58], thick: { mansion: [12.4, 14, 15.5, 17.5, 19.5], office: [13, 16, 19, 23, 27], etc: [10, 12.5, 15, 18, 21] } };
const hyp = Math.hypot, quant = (Q, u) => { const k = Math.max(0, Math.min(0.9999, u)) * (Q.length - 1), i = Math.floor(k); return Q[i] + (Q[i + 1] - Q[i]) * (k - i); };
/** 눈금(g m)에 고리들을 칠한다. 축 u, 자리 o. { W, H, x0, y0, M(1 안) } */
function raster(rings, o, u, box, g) {
  const [x0, y0, W, H] = box, M = new Uint8Array(W * H); for (const R of rings) { const Q = R.map(p => [(p[0] - o[0]) * u[0] + (p[1] - o[1]) * u[1], (p[1] - o[1]) * u[0] - (p[0] - o[0]) * u[1]]), n = Q.length;
    for (let j = 0; j < H; j++) { const y = y0 + (j + 0.5) * g, X = []; for (let i = 0; i < n; i++) { const a = Q[i], b = Q[(i + 1) % n]; if (a[1] > y !== b[1] > y) X.push(a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1])); } X.sort((a, b) => a - b); for (let k = 0; k + 1 < X.length; k += 2) for (let i = Math.max(0, Math.ceil((X[k] - x0) / g - 0.5)); i < W && x0 + (i + 0.5) * g < X[k + 1]; i++) M[j * W + i] = 1; } }
  return M; }
/** 가장 가까운 「v인 칸」까지의 거리(m, 어림) */
function dist(M, W, H, v, g) { const D = new Float32Array(W * H), A = g, B = g * 1.4; for (let k = 0; k < W * H; k++) D[k] = M[k] === v ? 0 : 1e6; const at = (i, j) => (i < 0 || j < 0 || i >= W || j >= H ? (v === 0 ? 0 : 1e6) : D[j * W + i]);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = j * W + i; D[k] = Math.min(D[k], at(i - 1, j) + A, at(i, j - 1) + A, at(i - 1, j - 1) + B, at(i + 1, j - 1) + B); }
  for (let j = H - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) { const k = j * W + i; D[k] = Math.min(D[k], at(i + 1, j) + A, at(i, j + 1) + A, at(i + 1, j + 1) + B, at(i - 1, j + 1) + B); } return D; }
const boxOf = (P, o, u, g) => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of P) { const x = (p[0] - o[0]) * u[0] + (p[1] - o[1]) * u[1], y = (p[1] - o[1]) * u[0] - (p[0] - o[0]) * u[1]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return [x0 - g, y0 - g, Math.ceil((x1 - x0) / g) + 2, Math.ceil((y1 - y0) / g) + 2]; };
/** 눈금 안의 가장 좋은 네모: f(w, h) → 점수. [점수, i0, j0, w, h] (칸 수) */
function rect(ok, W, H, f) { const h = new Int16Array(W + 1); let b = null; for (let j = 0; j < H; j++) { for (let i = 0; i < W; i++) h[i] = ok[j * W + i] ? h[i] + 1 : 0; h[W] = 0; const S = []; for (let i = 0; i <= W; i++) { let s = i; while (S.length && S[S.length - 1][1] >= h[i]) { const [a, y] = S.pop(); if (y > 0) { const v = f(i - a, y); if (v > 0 && (!b || v > b[0] + 1e-9)) b = [v, a, j - y + 1, i - a, y]; } s = a; } S.push([s, h[i]]); } } return b; }

/** 뒤에 빈 땅이 큰가: 지을 몫의 0.6이 안 되게 지은 넓은 땅 */
export const bare = (lot, A, F0, T) => A >= BODY.min && F0 < BODY.short * Math.min(T, (A * BODY.far) / Math.max(2, lot.floors));
/**
 * 차나 사람이 길에서 뒤뜰까지 갈 수 있나. R0: 지은 바닥들, roads: 길·사도에 닿은 변 [[a, b]…]. 돌려주는 값: 닿는 칸의 몫(0~1)
 */
export function reachOf(P, R0, roads) {
  const g = 1, o = P[0], u = [1, 0], box = boxOf(P, o, u, g), [x0, y0, W, H] = box, I = raster([P], o, u, box, g), B = raster(R0, o, u, box, g), dP = dist(I, W, H, 0, g), dB = dist(B, W, H, 1, g), free = k => I[k] && !B[k] && dB[k] >= 1.8, ok = k => free(k) && dP[k] >= 1.5; let all = 0, n = 0; for (let k = 0; k < W * H; k++) if (free(k) && dP[k] >= 1.5) all++; if (!all) return 1;
  const S = [], seen = new Uint8Array(W * H), sg = ringArea(P) > 0 ? 1 : -1, near = new Uint8Array(W * H); for (const [a, b] of roads) { const L = hyp(b[0] - a[0], b[1] - a[1]) || 1, t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], m = [-t[1] * sg, t[0] * sg]; for (let s = 1.6; s < L - 1.5; s += 0.5) { let go = true; for (const d of [0.8, 1.6, 2.4, 3.2]) { const i = Math.floor((a[0] + t[0] * s + m[0] * d - o[0] - x0) / g), j = Math.floor((a[1] + t[1] * s + m[1] * d - o[1] - y0) / g), k = j * W + i; if (i < 0 || j < 0 || i >= W || j >= H || !free(k)) { go = false; break; } if (d > 2 && ok(k) && !seen[k]) { seen[k] = 1; S.push(k); } } } }
  while (S.length) { const k = S.pop(); n++; for (const q of [k - 1, k + 1, k - W, k + W]) if (q >= 0 && q < W * H && !seen[q] && ok(q)) { seen[q] = 1; S.push(q); } } return n / all; }
/**
 * 뒷동 하나(또는 둘). lot: 필지(o, t, n, floors, fh, type, seed), P: 땅 고리, R0: 이미 지은 바닥들, T: 지을 몫(㎡), roads: 길에 닿은 변들
 * 돌려주는 값 [{ c 가운데, m 앞면이 보는 방향, w 앞면의 길이, d 깊이, floors }]
 */
export function bodies(lot, P, R0, T, roads) {
  const r = mulberry32((lot.seed ^ 0x6d0d) >>> 0), A = Math.abs(ringArea(P)), F0 = R0.reduce((s, q) => s + Math.abs(ringArea(q)), 0), cap = Math.min(T, (A * BODY.far) / Math.max(2, lot.floors)), k = lot.type === 'mansion' ? 'mansion' : lot.type === 'office' ? 'office' : 'etc', O = [], RR = R0.slice();
  let F = F0; for (let z = 0; z < 2 && F < BODY.short * 1.15 * cap; z++) {
    const qf = r(), qt = r(), ql = r(), qg = r(), fl = Math.max(2, Math.min(lot.floors, Math.round(lot.floors * (0.55 + 0.45 * qf)), 14)), hgt = fl * lot.fh, gap = k === 'mansion' ? Math.max(6, Math.min(13, 0.42 * hgt)) + 2 * qg : 3.5 + 3 * qg, tk = quant(BODY.thick[k], qt), LM = BODY.len[0] + (BODY.len[1] - BODY.len[0]) * ql, side = k === 'mansion' ? 3 : 1.6, need = Math.max(BODY.area * 1.3, cap - F);
    // 놓아 볼 방향: 필지의 축, 그리고 땅의 긴 변들
    const TH = [Math.atan2(lot.t[1], lot.t[0])], n = P.length; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], L = hyp(b[0] - a[0], b[1] - a[1]); if (L < 14) continue; const h = Math.atan2(b[1] - a[1], b[0] - a[0]); if (TH.length < 4 && TH.every(q => { const d = (((h - q + Math.PI / 4) % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2) - Math.PI / 4; return Math.abs(d) > 0.09; })) TH.push(h); }
    const g = A > 2500 ? 1.25 : 1; let best = null; for (const th of TH) { const u = [Math.cos(th), Math.sin(th)], o = P[0], box = boxOf(P, o, u, g), [x0, y0, W, H] = box, I = raster([P], o, u, box, g), B = raster(RR, o, u, box, g), dP = dist(I, W, H, 0, g), dB = dist(B, W, H, 1, g), ok = new Uint8Array(W * H); for (let q = 0; q < W * H; q++) ok[q] = I[q] && !B[q] && dP[q] >= 1.1 && dB[q] >= gap + 0.4 ? 1 : 0;
      const f = (a, b) => { const x = a * g, y = b * g, s = Math.min(x, y), l = Math.max(x, y); if (s < BODY.w0 || l < BODY.len0) return 0; return Math.min(s, tk + side) * Math.min(l, LM) * (th === TH[0] ? 1.06 : 1); }, q = rect(ok, W, H, f); if (q && (!best || q[0] > best.v)) best = { v: q[0], u, o, x: x0 + q[1] * g, y: y0 + q[2] * g, w: q[3] * g, h: q[4] * g }; }
    if (!best || best.v < BODY.area) break; const { u, o } = best, v = [-u[1], u[0]], lx = best.w >= best.h; let l = Math.min(Math.max(best.w, best.h), LM), s = Math.min(best.w, best.h), t = Math.min(s, tk); if (t * l > need * 1.2) l = Math.max(16, Math.min(l, (need * 1.2) / t)); if (l < t) [l] = [Math.min(t, Math.max(best.w, best.h))];
    // 네모 안의 자리: 먼저 지은 건물에서 먼 쪽 끝에 붙인다. 남는 폭의 3m까지는 등 뒤(창 앞 빈터)에
    const mid = RR.length ? RR.flat().reduce((q, p) => [q[0] + p[0] / RR.flat().length, q[1] + p[1] / RR.flat().length], [0, 0]) : lot.o, cx = best.x + best.w / 2, cy = best.y + best.h / 2, mx = (mid[0] - o[0]) * u[0] + (mid[1] - o[1]) * u[1], my = (mid[0] - o[0]) * v[0] + (mid[1] - o[1]) * v[1], sx = mx < cx ? 1 : -1, sy = my < cy ? 1 : -1;
    const W2 = lx ? l : t, H2 = lx ? t : l, bx = lx ? 0 : Math.min(side - 1, Math.max(0, best.w - W2)), by = lx ? Math.min(side - 1, Math.max(0, best.h - H2)) : 0, X = cx + sx * ((best.w - W2) / 2 - bx), Y = cy + sy * ((best.h - H2) / 2 - by), c = [o[0] + u[0] * X + v[0] * Y, o[1] + u[1] * X + v[1] * Y];
    const m = lx ? [v[0] * -sy, v[1] * -sy] : [u[0] * -sx, u[1] * -sx], e = [-m[1], m[0]], ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [c[0] + (e[0] * a * l) / 2 + (m[0] * b * t) / 2, c[1] + (e[1] * a * l) / 2 + (m[1] * b * t) / 2]);
    O.push({ c, m, w: l, d: t, floors: Math.max(2, Math.min(fl, Math.floor((A * BODY.far * 1.15 - F0 * lot.floors) / (l * t)) || 2)), ring }); RR.push(ring); F += l * t; }
  return O; }
