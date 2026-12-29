// 큰 터의 쓰임(2026-12-24, claude.ai의 Claude. 예오스: 큰 부지에 들어갈 건물들은?). 안쪽 길을 낼 때 통째로 남긴 땅(tile.js sites)마다 쓰임을 하나 정한다.
//   학교: 1㎢에 3.6(실제 도쿄·요코하마. 조사/2026-12-20_K3-4_배치_패턴.md). 크기가 맞는 터(6,500~30,000㎡, 폭 62m부터)끼리 270m 안에서 하나만 뽑는다
//   나머지 터에서 단지(lots/estate.js)·병원·관청(lots/civic.js)을 뽑고, 그래도 남는 터는 공원이거나 보통 블록으로 가른다
import { hash2 } from './sitehash.js';
export const SU = { a0: 6500, a1: 30000, w0: 62, r: 270, fill: 0.58, drop: 4.5, rest: [['hospital', 0.095, 15500], ['ward', 0.018, 22000], ['estate', 0.132, 1e9]] };
const area = P => Math.abs(P.reduce((t, p, i) => { const q = P[(i + 1) % P.length]; return t + p[0] * q[1] - q[0] * p[1]; }, 0) / 2);
const width = P => { let S = 1e9; for (let k = 0; k < 36; k++) { const a = (k * Math.PI) / 36, c = Math.cos(a), s = Math.sin(a); let lo = 1e9, hi = -1e9; for (const p of P) { const v = p[0] * c + p[1] * s; lo = Math.min(lo, v); hi = Math.max(hi, v); } S = Math.min(S, hi - lo); } return S; };
const long = P => { let m = 0; for (const p of P) for (const q of P) m = Math.max(m, Math.hypot(p[0] - q[0], p[1] - q[1])); return m; };
const rise = (P, H) => { let a = 1e9, b = -1e9; for (const p of P) { const h = H(p[0], p[1]); a = Math.min(a, h); b = Math.max(b, h); } return b - a; };
/** 블록 하나를 통째로 쓰는 작은 시설(1㎢에): 경찰서 0.21, 도서관·공민관 0.36, 작은 병원 0.21, 소방서 본서 0.13, 노인 시설 0.2(2000년 값을 못 찾아 지금의 따로 선 것 0.29에서 줄인 Claude의 값). 크기는 실제 대지(경찰서 1,516~3,909㎡, 도서관 1,009~1,692㎡). 조건에 맞는 블록이 몇인지 세어 블록마다의 확률로 바꿨다. 근거: 조사/2026-12-24_단지_병원_관청.md. G: 땅 높이 */
export const BU = [['police', 0.0020, 1500, 3900, 28], ['library', 0.0082, 1000, 2200, 23], ['clinic', 0.0019, 900, 3500, 22], ['old', 0.0030, 1100, 3000, 24], ['fire0', 0.0019, 1300, 3000, 27]];
/** 절과 신사. 도쿄 206.6㎢: 절 843곳(1㎢에 4.1), 신사 265곳(1.3). 절은 무리를 짓는다: 110m로 이으면 절 열에 넷은 혼자, 나머지는 1㎢에 0.65개의 무리(둘이 절반, 넷부터가 셋에 하나). 가장 가까운 절까지 가운데값 86m, 신사끼리는 445m라 무리가 없다
 *  SJ.grp: [무리의 절 수, 그 수까지의 몫]. 무리 반경은 절 수의 제곱근에 비례(84m × √n에 그 안 블록의 열에 셋) */
export const SJ = { cell: 1000, p: 0.65, grp: [[2, 0.49], [3, 0.73], [4, 0.81], [6, 0.93], [9, 0.97], [22, 1]], rad: 84, fill: 0.3, solo: 0.0135, shrine: 0.0125 };
export function templeTown(x, y, seed) { const S = SJ.cell, i0 = Math.floor(x / S), j0 = Math.floor(y / S); for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) { if (hash2(i, j, seed ^ 0x51d) > SJ.p) continue; const u = hash2(i, j, seed ^ 0x9a7), n = SJ.grp.find(g => u <= g[1])[0], cx = (i + hash2(i, j, seed ^ 0x1c3)) * S, cy = (j + hash2(i, j, seed ^ 0x77b)) * S; if (Math.hypot(x - cx, y - cy) < SJ.rad * Math.sqrt(n)) return n; } return 0; }
/** 가게 셋(2026-12-24, 조사/2026-12-24_마트_백화점.md). 백화점은 큰 역(구운 도시의 big)마다 역에서 60~190m 자리를 몇 곳 찍어 그 자리를 품은 블록에 선다(도쿄의 진짜 백화점 18곳은 지하철·역 출입구에서 28~90m).
 *  마트·종합 슈퍼는 상업 전용 건물만: 1㎢에 0.36·0.12(신주쿠·시부야 33.3㎢에서 12·4채). 역에 가까울수록 많다: 거리 띠마다의 배수 near(도쿄 마트 472곳 ÷ 같은 자리의 땅). 맨션 1층에 든 마트(1㎢에 2.25)는 buildings/kit/design.js가 맡는다 */
export const MK = { mart: [0.0056, 900, 6500, 24, 2.5], gms: [0.0062, 2300, 8500, 38, 3], near: [[100, 2.85], [200, 1.43], [300, 0.72], [450, 0.7], [700, 0.54], [1e9, 0.4]], dept: [1800, 9800, 34, 3.2] };
const inR = (P, x, y) => { let k = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > y !== P[j][1] > y && x < ((P[j][0] - P[i][0]) * (y - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) k = !k; return k; };
const hull = P => { const Q = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = L => { const H = []; for (const p of L) { while (H.length > 1 && (H.at(-1)[0] - H.at(-2)[0]) * (p[1] - H.at(-2)[1]) - (H.at(-1)[1] - H.at(-2)[1]) * (p[0] - H.at(-2)[0]) <= 0) H.pop(); H.push(p); } H.pop(); return H; }; return [...half(Q), ...half(Q.reverse())]; }, peri = P => P.reduce((t, p, i) => { const q = P[(i + 1) % P.length]; return t + Math.hypot(q[0] - p[0], q[1] - p[1]); }, 0);
/** 막다른 골목이 파고들지 않은 땅인가: 둘레가 볼록한 껍질의 1.08배까지 */
export const plump = P => peri(P) < 1.08 * peri(hull(P));
function marketUse(ring, c, A, G, seed, ST) {
  if (A < MK.mart[1] || A > MK.dept[1]) return null; let d = 1e9; const x = Math.round(c[0]), y = Math.round(c[1]), no = Math.floor(hash2(x, y, 131) * 1000), id = 'm' + x + '_' + y, ok = (w, z) => width(ring) > w && (!G || rise(ring, G) < z);
  for (const s of ST) { const q = Math.hypot(s.x - x, s.y - y); if (q < d) d = q; if (!s.big || q > 330 || A < MK.dept[0]) continue; const n = s.nl >= 5 ? 8 : s.nl >= 3 ? 6 : 3; for (let k = 0; k < n; k++) { const a = (k + hash2(s.key, k, seed ^ 0x3d1)) * (6.2832 / n) + hash2(s.key, 9, seed) * 6.2832, r = 60 + 130 * hash2(s.key, k, seed ^ 0x7f3); if (inR(ring, s.x + Math.cos(a) * r, s.y + Math.sin(a) * r)) return ok(MK.dept[2], MK.dept[3]) && plump(ring) ? { use: 'dept', id, no: Math.floor(hash2(s.key, 5, seed) * 1000) + k } : null; } }
  const e = Math.max(0, d - 60), f = MK.near.find(q => e < q[0])[1], h = hash2(x, y, seed ^ 0x4c9), pm = MK.mart[0] * f, pg = e < 300 ? MK.gms[0] * f : 0; const k = h < pm ? 'mart' : h < pm + pg ? 'gms' : null; if (!k) return null; const q = MK[k]; return A > q[1] && A < q[2] && ok(q[3], q[4]) ? { use: k, id, no, want: k === 'mart' ? 800 + 950 * hash2(x, y, 733) : 2600 + 900 * hash2(x, y, 733) } : null;
}
export function blockUse(ring, c, A, G, seed, ST = []) {
  { const m = marketUse(ring, c, A, G, seed, ST); if (m) return m; }
  { const x = Math.round(c[0]), y = Math.round(c[1]), h = hash2(x, y, seed ^ 0x6e1), n9 = A > 900 && A < 7500 ? templeTown(x, y, seed) : 0, no = Math.floor(hash2(x, y, 57) * 1000), id = 'r' + x + '_' + y, ok = w => width(ring) > w && (!G || rise(ring, G) < 2.5); if (n9 ? h < SJ.fill : A > 1000 && A < 4200 && h < SJ.solo) { if (ok(23)) return { use: 'temple', id, no, n: n9 ? Math.max(1, Math.min(3, Math.round(A / 2600))) : 1 }; } else if (A > 280 && A < 3600 && h > 1 - SJ.shrine && ok(14)) return { use: 'shrine', id, no }; }
 const x = Math.round(c[0]), y = Math.round(c[1]), h = hash2(x, y, seed ^ 0x2b7); let t = 0; for (const [k, p, a0, a1, w0] of BU) { t += p; if (h >= t) continue; return A > a0 && A < a1 && width(ring) > w0 && (!G || rise(ring, G) < 2.5) ? { use: k, id: 'b' + x + '_' + y, no: Math.floor(hash2(x, y, 91) * 1000) } : null; } return null; }
/** 타일 하나의 터들 → [{ poly, use, id }] */
export function siteUses(sites, seed, height) {
  const L = sites.map(poly => { const x = poly.reduce((a, p) => a + p[0], 0) / poly.length, y = poly.reduce((a, p) => a + p[1], 0) / poly.length, A = area(poly), h = hash2(Math.round(x), Math.round(y), seed); return { poly, x, y, A, w: width(poly), h, use: null, id: Math.floor(h * 1e9) }; });
  const C = L.filter(q => q.A > SU.a0 && q.A < SU.a1 && q.w >= SU.w0 && q.A > SU.fill * q.w * long(q.poly) && (!height || rise(q.poly, height) < SU.drop)); /* 뾰족하거나 허리가 잘록한 땅은 빼고, 둘레의 높이 차가 4.5m를 넘는 비탈도 뺀다 */ for (const q of C) q.k = hash2(q.id, 71, seed) * (q.A > 8000 && q.w > 78 ? 1 : 0.55);
  for (const q of C) if (C.every(p => p === q || Math.hypot(p.x - q.x, p.y - q.y) > SU.r || p.k < q.k)) { q.use = 'school'; if (q.A > 13500) q.want = 9500 + 3500 * hash2(q.id, 73, seed); /* 도쿄 23구 초·중학교 한 곳의 땅은 평균 9,976㎡, 운동장 4,347㎡(도쿄도 교육청 2022, 1,183곳). 그보다 훨씬 큰 터는 그만큼만 쓰고 나머지는 보통 필지다(2026-12-25, 예오스: 운동장만 넓네) */ }
  // 학교를 뺀 나머지 터(1㎢에): 단지 0.6(100집부터), 큰 병원 0.21, 구청 0.07. 도쿄에서 센 수. 남는 터는 공원이거나 보통 블록
  for (const q of L) { if (q.use || q.A < SU.a0 || q.w < 55 || q.A < 0.5 * q.w * long(q.poly) || (height && rise(q.poly, height) > 6)) continue; const h = hash2(q.id, 157, seed); let t = 0; for (const [k, p, a1] of SU.rest) if (h < (t += p)) { if (q.A < a1) q.use = k; break; } }
  { let k = 0; for (const q of L) if (q.use) q.no = k++ + Math.floor(q.x / 2000) * 17 + Math.floor(q.y / 2000) * 31; } // 이름 차례: 가까운 학교끼리 같은 이름이 안 나오게
  return L;
}
