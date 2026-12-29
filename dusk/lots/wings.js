// 큰 맨션을 얇은 동(棟)으로 나눠 세운다(2026-12-27, claude.ai의 Claude). 새 도시만.
//   전에는 큰 땅의 맨션도 땅을 덮는 몫만큼 통째로 채워서 두께 40~67m짜리 아파트가 섰다(창 없는 옆벽이 47m).
//   실제(신주쿠·시부야 PLATEAU 공동주택 5,900채를 같은 잣대로 쟀다. 두께 = 안에 드는 가장 큰 원의 지름): 6~14층 600~1200㎡ 가운데 18m(95%가 27m 밑), 1200~2500㎡ 23m, 2500㎡↑ 21~26m.
//   바닥을 두른 네모를 채우는 몫은 넓을수록 작다(0.78 → 0.54: ㄱ자·ㄷ자). 20층이 넘는 것은 600~2500㎡ · 두께 26~37m의 탑이고, 2500㎡를 넘는 것은 없다(그 크기의 고층은 다 업무 빌딩).
//   동마다 네모 건물(buildings/rules.js makeBuilding) 하나: 앞 길을 보는 동 + 뒤로 뻗은 날개. 모양을 고르는 법과 차가 들어가는 틈은 Claude가 정했다
import { mulberry32 } from '../../src/util.js';
import { fillQ } from './foot.js';
export const WING = { keep: 19, w: [12.4, 14, 15.5, 17.5, 19.5], gap: 5.5, court: 13, tower: [700, 1500], hi: 20, slab: 15, arm: 9, max: 95 };
const quant = (Q, u) => { const k = Math.max(0, Math.min(0.9999, u)) * (Q.length - 1), i = Math.floor(k); return Q[i] + (Q[i + 1] - Q[i]) * (k - i); };
/** 바닥의 두께: 넓이와 둘레가 같은 긴 네모의 짧은 변(ㄱ자는 날개의 두께가 나온다) */
export function thickOf(R) { let A = 0, P = 0; for (let i = 0; i < R.length; i++) { const p = R[i], q = R[(i + 1) % R.length]; A += p[0] * q[1] - q[0] * p[1]; P += Math.hypot(q[0] - p[0], q[1] - p[1]); } A = Math.abs(A / 2); const h = P / 2; return (h - Math.sqrt(Math.max(0, h * h - 4 * A))) / 2; }
/**
 * lot: 필지(kind 'rect'), thick: 그대로 지으면 나올 두께. 돌려주는 값: null(그대로 짓는다) 또는 { floors, tower, L: [동…] }
 * 동 = { u0, u1, v0, v1(앞 변에서 뒤로), f: 앞면이 보는 쪽 'n' 앞 길 · 'r' 오른쪽 · 'l' 왼쪽, join: 다른 동에 붙은 끝('v0'), stair: 바깥 계단을 달 끝('u0'|'u1'|'v1'|null) }
 */
export function wings(lot, thick) {
  if (lot.flag || lot.hug !== undefined || lot.floors < 3 || thick <= WING.keep) return null;
  const r = mulberry32((lot.seed ^ 0x1a5f) >>> 0), keep = r(), qw = r(), left = r() < 0.5, qs = r(), qa = r(), cn = !!lot.corner;
  if (thick <= 29 && keep < (thick <= 24 ? 0.5 : 0.25)) return null; // 안쪽 복도 양옆에 집이 있는 두꺼운 맨션도 있다
  const u0 = lot.u0 + 0.5, u1 = lot.u1 - (cn ? Math.max(0.3, lot.sbSide) : 0.5), v0 = lot.sb, v1 = lot.D - 0.8, W = u1 - u0, D = v1 - v0, T = Math.min(W * D, fillQ('mansion', lot.area, lot.fu) * lot.area);
  if (Math.min(W, D) < 16 || W * D < lot.area * 0.45) return null;
  if (lot.floors >= WING.hi) { // 탑: 땅 가운데쯤에 서고 둘레를 비운다
    const A = Math.min(T, WING.tower[0] + (WING.tower[1] - WING.tower[0]) * qw), k = 1 + 0.35 * qs; let w = Math.min(W - 2, Math.sqrt(A * k)), d = Math.min(D - 1, A / w); w = Math.min(W - 2, A / d); if (Math.min(w, d) < 19) return null;
    const cu = (u0 + u1) / 2 + (W - w) * 0.25 * (qa - 0.5), y = v0 + (D - d) * (0.15 + 0.3 * qa); return { floors: lot.floors, tower: true, L: [{ u0: cu - w / 2, u1: cu + w / 2, v0: y, v1: y + d, f: 'n', stair: null }] };
  }
  const w = Math.min(quant(WING.w, qw), D), g = WING.gap, e = 0.08, sR = cn || !left, O = [], put = (k, L) => { if (L.every(q => q.u1 - q.u0 > 7.9 && q.v1 - q.v0 > 7.9)) O.push({ k, L, A: L.reduce((a, q) => a + (q.u1 - q.u0) * (q.v1 - q.v0), 0) }); };
  const open = D - w > 7 ? g : 0, F0 = sR ? u0 + open : u0, F1 = sR ? u1 : u1 - open, free = sR ? 'u0' : 'u1', dv = v0 + w + e, face = cn ? 'r' : sR ? 'l' : 'r', wing = (right, y0) => ({ u0: right ? u1 - w : u0, u1: right ? u1 : u0 + w, v0: y0, v1, f: right ? (cn ? 'r' : 'l') : 'r', join: y0 > v0 ? 'v0' : null, stair: 'v1' });
  { const n = Math.min(F1 - F0, WING.max); put('一', [{ u0: sR ? F1 - n : F0, u1: sR ? F1 : F0 + n, v0, v1: v0 + w, f: 'n', stair: free }]); }
  if (W - w > 4.5) put('｜', [{ ...wing(sR, v0), v1: Math.min(v1, v0 + WING.max) }]); // 짧은 끝이 길을 본다(좁고 깊은 땅)
  if (D - w > WING.arm && W > 2 * w + 3) put('ㄱ', [{ u0: F0, u1: F1, v0, v1: v0 + w, f: 'n', stair: free }, wing(sR, dv)]);
  if (D - w > WING.arm && W > 2 * w + g + WING.court) put('ㄷ', [{ u0: sR ? u0 + w + g : u0, u1: sR ? u1 : u1 - w - g, v0, v1: v0 + w, f: 'n', stair: null }, wing(sR, dv), wing(!sR, v0)]);
  if (D > 2 * w + Math.max(WING.court, 0.5 * lot.floors * lot.fh) && W > 24) put('二', [{ u0: F0, u1: F1, v0, v1: v0 + w, f: 'n', stair: free }, { u0, u1, v0: v1 - w, v1, f: 'n', in: true, stair: free }]);
  if (!O.length) return null; let b = null; for (const o of O) { const c = Math.abs(o.A - T) / T + 0.18 * r() + (o.k === '二' ? 0.12 : 0); if (!b || c < b.c) b = { ...o, c }; }
  return { floors: Math.min(lot.floors, WING.slab), tower: false, k: b.k, L: b.L.map(q => ({ ...q, stair: qs < 0.6 ? q.stair : null })) };
}
