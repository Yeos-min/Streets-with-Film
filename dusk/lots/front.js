// 집·아파트 앞에 내놓은 것의 자리(2026-12-24, claude.ai의 Claude. 예오스: 집·아파트 앞이 비었다). 모양은 props/front90.js, 그리기는 props/lod90.js가 묶어서 한다.
// 가게 앞 자전거·화분은 buildings/kit/build.js가 st.things에 자리만 적고 여기서 놓는다.
// 자리: 건물 앞벽을 따라가며 문 앞(1.3m)·담·전봇대·이웃 땅과 안 겹치는 데. 수와 몫은 Claude가 정했다(근거와 한계: 조사/2026-12-24_집앞_자전거화분.md)
import { lin, mulberry32, pointInRing } from '../../src/util.js';
import { BIKES, BASKET_C, KID, PLANTS, PLANT_GRID } from '../props/front90.js';
export const LIFE = { bikeHouse: [0.55, 0.25], kid: 0.22, bikeUnit: 0.45, bikeMax: 9, pots: 0.62, potN: [2, 7], spill: 0.34, wallOut: 0.5, bucket: 0.22, aptPots: 0.45, door: 1.3 };
const pickW = (L, r, w) => { let s = 0; for (const x of L) s += w(x); let v = r() * s; for (const x of L) if ((v -= w(x)) <= 0) return x; return L[0]; };
const POT_C = { pot: [['#a4532f', 5], ['#7a4a35', 2], ['#d8d4c8', 3], ['#3f5a45', 1], ['#4a4644', 1]], bowl: [['#2c4a5f', 3], ['#5b4636', 3], ['#6f7f78', 1], ['#c9c4b6', 1]], planter: [['#d5cfc0', 4], ['#5f7a5c', 2], ['#8a4e36', 3], ['#6b5a4a', 1]], styro: [['#d3d4cf', 1]] };
export const segD = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t); };
/** 선분 [a, b]가 가운데 p, 축 t, 반 크기 hx·hy인 네모에 걸리나 */
export const hit = (a, b, p, t, hx, hy) => { const f = q => { const x = q[0] - p[0], y = q[1] - p[1]; return [x * t[0] + y * t[1], -x * t[1] + y * t[0]]; }, A = f(a), B = f(b); let u0 = 0, u1 = 1; for (const [i, h] of [[0, hx], [1, hy]]) { const d = B[i] - A[i]; if (Math.abs(d) < 1e-9) { if (Math.abs(A[i]) > h) return false; continue; } let s = (-h - A[i]) / d, e = (h - A[i]) / d; if (s > e) [s, e] = [e, s]; u0 = Math.max(u0, s); u1 = Math.min(u1, e); if (u0 > u1) return false; } return true; };
export function frontLife(c) {
  const { built, segs, colliders, groundAt, P90, far } = c; if (far || !P90 || !built.bs) return;
  const st = { 자전거: 0, 바구니: 0, 화분: 0, 물통: 0, 집: 0, 아파트: 0 }, byLot = new Map(); for (const d of built.doors) { if (!byLot.has(d.lot)) byLot.set(d.lot, []); byLot.get(d.lot).push(d); }
  const nCol = colliders.length, nSeg = segs.length, done = new Set(), BK = Object.entries(BIKES);
  /** 자전거 한 대: 갈래·칠·바구니를 뽑는다. lean: 외다리 받침대로 기대 선다(거치대에서는 곧게) */
  const setBike = (p, t, g, r, kid, rack) => { const n = kid ? KID.kinds[Math.floor(r() * KID.kinds.length)] : pickW(BK, r, q => q[1].w)[0], B = BIKES[n], k = kid ? KID.s : 1, ry = Math.atan2(t[1], t[0]), o = { x: p[0], y: p[1], z: g, ry, rx: B.lean && !rack ? -0.12 : 0, s: [k, k, k] }; P90.push({ n, ...o, c: lin(kid ? KID.c[Math.floor(r() * KID.c.length)] : pickW(B.c, r, q => q[1])[0]) }); if (r() < B.b) { P90.push({ n: n === 'bikeN' ? 'basketN' : 'basket', ...o, c: lin(pickW(BASKET_C, r, q => q[1])[0]) }); st.바구니++; } for (const q of [-0.55, 0, 0.55]) colliders.push([p[0] + t[0] * q * k, p[1] + t[1] * q * k, 0.18, g - 0.6, g + 1]); st.자전거++; st[n] = (st[n] || 0) + 1; };
  { const r = mulberry32((c.seed ^ 0x3b1c) >>> 0); const onCarr = (x, y) => (c.net?.real || []).some(e => { const a = x - e.a.p[0], b = y - e.a.p[1], u = a * e.d[0] + b * e.d[1]; return u > e.T[0] && u < e.L - e.T[1] && Math.abs(a * e.n[0] + b * e.n[1]) < e.C.carr - LIFE.spill; });
    const atDoor = (x, y) => built.doors.some(d => { const a = x - (d.p0[0] + d.p1[0]) / 2, b = y - (d.p0[1] + d.p1[1]) / 2, v = a * d.n[0] + b * d.n[1]; return v > -0.2 && v < LIFE.door && Math.abs(b * d.n[0] - a * d.n[1]) < Math.hypot(d.p1[0] - d.p0[0], d.p1[1] - d.p0[1]) / 2 + 0.3; }); // 문 앞도 비운다
    for (const [x, y, yaw, h] of c.rackBikes || []) { const u = [Math.cos(yaw), Math.sin(yaw)]; if (c.spec?.world && [-0.85, 0, 0.85].some(q => onCarr(x + u[0] * q, y + u[1] * q) || atDoor(x + u[0] * q, y + u[1] * q))) continue; /* 거치대의 자전거가 찻길로 나오는 자리는 비운다(2026-12-27, 검사 도구가 찾음) */ setBike([x, y], u, h, r, false, true); } } // 블록 안쪽 자전거 주차장(예전 props.js 모양 대신)
  for (const b of built.bs) {
    const lot = b.lot, r = mulberry32((lot.seed ^ 0x5f1e3) >>> 0), doors = byLot.get(lot) || [], ring = b.ring, poly = lot.gpoly || lot.poly;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of [...ring, ...poly]) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); } x0 -= 3; y0 -= 3; x1 += 3; y1 += 3;
    let near = null; const items = [];
    const load = () => { near = [...(b.st.solid || [])]; for (const f of c.flights || []) { const p = f.P((f.s0 + f.s1) / 2, 0); if (p[0] > x0 && p[0] < x1 && p[1] > y0 && p[1] < y1) for (const k of [0.05, 0.35, 0.65, 0.95]) near.push([f.P(f.s0 + (f.s1 - f.s0) * k, -0.3), f.P(f.s0 + (f.s1 - f.s0) * k, f.depth + 0.8)]); } /* 문 앞 계단의 위아래 끝(2026-12-27) */ for (let i = 0; i < nSeg; i++) { const [a, q] = segs[i]; if (Math.max(a[0], q[0]) > x0 && Math.min(a[0], q[0]) < x1 && Math.max(a[1], q[1]) > y0 && Math.min(a[1], q[1]) < y1) near.push(segs[i]); } for (const d of built.doors) { if (d.lot !== lot && !(Math.max(d.p0[0], d.p1[0]) > x0 && Math.min(d.p0[0], d.p1[0]) < x1 && Math.max(d.p0[1], d.p1[1]) > y0 && Math.min(d.p0[1], d.p1[1]) < y1)) continue; /* 옆집 문도(2026-12-27, 검사 도구가 찾음: 깃대 땅 안쪽 집의 현관 1m 앞에 앞집 자전거가 섰다) */ const m = [(d.p0[0] + d.p1[0]) / 2, (d.p0[1] + d.p1[1]) / 2], w = Math.hypot(d.p1[0] - d.p0[0], d.p1[1] - d.p0[1]) / 2 + 0.12, t = [-d.n[1], d.n[0]]; for (const k of [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1]) { /* 가운데 줄도(2026-12-27: 폭 1.75m 미닫이 현관은 줄 사이가 80cm라 자전거가 문 한가운데 끼어 섰다) */ const q = [m[0] + t[0] * w * k + d.n[0] * 0.03, m[1] + t[1] * w * k + d.n[1] * 0.03]; near.push([q, [q[0] + d.n[0] * LIFE.door, q[1] + d.n[1] * LIFE.door]]); } } };
    const cols = colliders.slice(0, nCol).filter(o => o[0] > x0 && o[0] < x1 && o[1] > y0 && o[1] < y1);
    /** 놓을 수 있으면 땅 높이, 아니면 null. out: 제 땅 밖으로 나가도 되는 거리 */
    const free = (p, t, hx, hy, out) => {
      if (!near) load();
      const C = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [p[0] + t[0] * hx * i - t[1] * hy * j, p[1] + t[1] * hx * i + t[0] * hy * j]);
      for (const q of C) { if (pointInRing(q, ring)) return null; if (!pointInRing(q, poly)) { let d = 1e9; for (let i = 0; i < poly.length; i++) d = Math.min(d, segD(q, poly[i], poly[(i + 1) % poly.length])); if (d > out) return null; } }
      for (const [a, q] of near) if (hit(a, q, p, t, hx + 0.02, hy + 0.02)) return null;
      for (const o of cols) { const x = o[0] - p[0], y = o[1] - p[1], u = Math.max(0, Math.abs(x * t[0] + y * t[1]) - hx), v = Math.max(0, Math.abs(-x * t[1] + y * t[0]) - hy); if (Math.hypot(u, v) < (o[2] || 0.2) + 0.05) return null; }
      for (const s of items) { if (hit(p, p, s.p, s.t, s.hx, s.hy)) return null; for (let i = 0; i < 4; i++) if (hit(s.C[i], s.C[(i + 1) % 4], p, t, hx, hy)) return null; } // 가운데가 안에 들어간 것도 본다(작은 화분이 자전거 자리 속에 통째로 들어갔다)
      const g = groundAt(p[0], p[1]); for (const q of C) if (Math.abs(groundAt(q[0], q[1]) - g) > 0.05) return null;
      return { g, C, p, t, hx, hy };
    };
    const put = (n, p, t, g, s, col) => P90.push({ n, x: p[0], y: p[1], z: g, ry: Math.atan2(t[1], t[0]), s, c: col });
    const bike = (p, t, out, kid) => { const k = kid ? 0.74 : 1, f = free(p, t, 0.9 * k, 0.25 * k, out); if (!f) return false; items.push(f); setBike(p, r() < 0.5 ? t : [-t[0], -t[1]], f.g, r, kid); return true; };
    const plant = (p, a, g, k, lim) => { const h = PLANTS[k][2] * (0.8 + r() * 0.5), w = Math.min(PLANTS[k][1] * h, lim); put('plant', p, [Math.cos(a), Math.sin(a)], g, [w, h, w], [(k % PLANT_GRID[0]) / PLANT_GRID[0], Math.floor(k / PLANT_GRID[0]) / PLANT_GRID[1], 0]); };
    const kindOf = () => pickW(PLANTS, r, q => q[3])[0];
    /** 화분 하나. 앞벽에서 z만큼 뗀 자리의 폭(다음 화분까지)을 돌려준다. 못 놓으면 0 */
    const pot = (E, s, z, out, type) => {
      type ||= pickW([['pot', 6], ['planter', 3], ['bowl', 1.4], ['styro', lot.old ? 1.6 : 0.5]], r, q => q[1])[0]; let S, k = 0.8 + r() * 0.5;
      if (type === 'pot') { const d = 0.2 + r() * r() * 0.2; S = [d, d * (0.82 + r() * 0.2), d]; } else if (type === 'bowl') S = [0.36 * k, 0.28 * k, 0.36 * k]; else if (type === 'planter') S = [0.64, 0.18, 0.22]; else S = [0.54, 0.22, 0.32];
      const p = [E.a[0] + E.t[0] * (s + S[0] / 2) + E.n[0] * (z + S[2] / 2), E.a[1] + E.t[1] * (s + S[0] / 2) + E.n[1] * (z + S[2] / 2)], f = free(p, E.t, S[0] / 2, S[2] / 2, out); if (!f) return 0; items.push(f);
      const tw = type === 'pot' || type === 'bowl' ? r() * 6.28 : (r() - 0.5) * 0.08, a = Math.atan2(E.t[1], E.t[0]) + tw; put(type, p, [Math.cos(a), Math.sin(a)], f.g, S, lin(pickW(POT_C[type], r, q => q[1])[0])); st.화분++;
      const y = f.g + S[1] * 0.86, kd = kindOf(); if (r() < 0.06) return S[0]; // 빈 화분
      if (S[0] > 0.45) for (const q of [-0.27, 0.27]) plant([p[0] + E.t[0] * q * S[0], p[1] + E.t[1] * q * S[0]], r() * 3, y, kd, 0.5); else plant(p, r() * 3, y, kd, S[0] * 2.3); return S[0];
    };
    for (const q of b.st.things || []) { // 가게 앞(build.js)
      if (q.k === 'bike') { if (lot.walk) { bike(q.p, q.t, 1.6); continue; } // 보도 없는 길: 차도로 LIFE.spill보다 더 내밀지 않는다(2026-12-27, 검사 도구가 찾음: 가게 자전거가 폭 4m 길 안으로 84cm까지 나와 있었다). 벽을 보고 못 서면 벽과 나란히
        if (bike(q.p, q.t, LIFE.spill)) continue; let e9 = null, m9 = 3; for (let i = 0; i < ring.length; i++) { const a = ring[i], z = ring[(i + 1) % ring.length], d = segD(q.p, a, z); if (d < m9) { m9 = d; e9 = [a, z]; } } if (!e9) continue; const L9 = Math.hypot(e9[1][0] - e9[0][0], e9[1][1] - e9[0][1]) || 1, t9 = [(e9[1][0] - e9[0][0]) / L9, (e9[1][1] - e9[0][1]) / L9]; let n9 = [t9[1], -t9[0]]; if ((q.p[0] - e9[0][0]) * n9[0] + (q.p[1] - e9[0][1]) * n9[1] < 0) n9 = [-n9[0], -n9[1]]; bike([q.p[0] - n9[0] * (m9 - 0.32), q.p[1] - n9[1] * (m9 - 0.32)], t9, LIFE.spill); }
      else pot({ a: q.p, t: q.t, n: [0, 0] }, -0.15, 0, lot.walk ? 1.2 : LIFE.spill, r() < 0.7 ? 'pot' : 'bowl'); }
    const home = doors.filter(d => d.kind === 'house' || d.kind === 'mansion'); if (!home.length || done.has(lot)) continue; done.add(lot);
    const main = home[0], main_w = Math.hypot(main.p1[0] - main.p0[0], main.p1[1] - main.p0[1]) / 2 + 0.2, house = main.kind === 'house', out = lot.walk ? 0.75 : LIFE.spill, E = [];
    for (let i = 0; i < ring.length; i++) { const a = ring[i], q = ring[(i + 1) % ring.length], L = Math.hypot(q[0] - a[0], q[1] - a[1]); if (L < 1.2) continue; const t = [(q[0] - a[0]) / L, (q[1] - a[1]) / L], m = [(a[0] + q[0]) / 2, (a[1] + q[1]) / 2]; let n = [t[1], -t[0]]; if (pointInRing([m[0] + n[0] * 0.05, m[1] + n[1] * 0.05], ring)) n = [-n[0], -n[1]]; if (n[0] * main.n[0] + n[1] * main.n[1] < 0.8) continue; const c0 = [(main.p0[0] + main.p1[0]) / 2 - a[0], (main.p0[1] + main.p1[1]) / 2 - a[1]]; E.push({ a, t, n, L, s: c0[0] * t[0] + c0[1] * t[1], w: Math.hypot(main.p1[0] - main.p0[0], main.p1[1] - main.p0[1]) / 2 }); }
    if (!E.length) continue; E.sort((p, q) => Math.abs(p.s - p.L / 2) - p.L / 2 - (Math.abs(q.s - q.L / 2) - q.L / 2)); st[house ? '집' : '아파트']++;
    /** 자전거 자리 찾기: 벽과 나란히, 벽을 보고, 비스듬히 */
    const along = (e, s, z, a) => { const co = Math.cos(a), si = Math.sin(a); return [[e.a[0] + e.t[0] * s + e.n[0] * z, e.a[1] + e.t[1] * s + e.n[1] * z], [e.t[0] * co + e.n[0] * si, e.t[1] * co + e.n[1] * si]]; };
    if (house) {
      const n = (r() < LIFE.bikeHouse[0] ? 1 + (r() < LIFE.bikeHouse[1] / LIFE.bikeHouse[0] ? 1 : 0) : 0), kid = r() < LIFE.kid;
      for (let k = 0; k < n + (kid ? 1 : 0); k++) for (let j = 0; j < 9; j++) { const e = E[j % E.length], a = j % 3 === 1 ? Math.PI / 2 + (r() - 0.5) * 0.3 : (r() - 0.5) * 0.14, z = j % 3 === 1 ? 1.0 : 0.32 + (j > 5 ? 0.4 : 0), [p, t] = along(e, 0.9 + r() * Math.max(0, e.L - 1.8), z, a); if (bike(p, t, out, k >= n)) break; }
    } else {
      const units = home.length > 1 ? home.length * (lot.floors || 2) : Math.max(4, Math.round(((lot.u1 - lot.u0) || 10) / 6) * (lot.floors || 3)), want = Math.min(LIFE.bikeMax, Math.max(1, Math.round(units * LIFE.bikeUnit * (0.5 + r()))));
      let left = want; for (const e of E) for (const [a, z, gap] of [[Math.PI / 2, 0.98, 0.52], [0.9, 0.86, 0.62], [0.04, 0.32, 1.95]]) { if (left <= 0) break; const dir = r() < 0.5 ? 1 : -1, s0 = e.s + dir * (e.w + 0.7); for (let k = 0; k < 14 && left > 0; k++) { const s = s0 + dir * k * gap; if (s < 0.3 || s > e.L - 0.3) break; const [p, t] = along(e, s, z + (gap < 1 && k % 2 ? 0.12 : 0) + (r() - 0.5) * 0.08, a + (r() - 0.5) * 0.12); if (bike(p, t, out)) left--; } }
    }
    if (r() < (house ? LIFE.pots : LIFE.aptPots)) { // 화분: 문 옆에서 시작해 벽 밑으로 늘어놓는다. 다음 화분은 벽 밑이나 그 앞줄
      let n = LIFE.potN[0] + Math.floor(r() * r() * (LIFE.potN[1] - LIFE.potN[0] + 1) * 1.6), e = E[0];
      if (house && !lot.walk && r() < LIFE.wallOut) for (let i = 0; i < poly.length; i++) { // 담 바깥 길가: 필지 앞 변을 따라
        const a = poly[i], q = poly[(i + 1) % poly.length], L = Math.hypot(q[0] - a[0], q[1] - a[1]); if (L < 2) continue; const t = [(q[0] - a[0]) / L, (q[1] - a[1]) / L]; let n1 = [t[1], -t[0]]; if (pointInRing([(a[0] + q[0]) / 2 + n1[0] * 0.05, (a[1] + q[1]) / 2 + n1[1] * 0.05], poly)) n1 = [-n1[0], -n1[1]];
        if (n1[0] * main.n[0] + n1[1] * main.n[1] > 0.9) { e = { a, t, n: n1, L, s: ((main.p0[0] + main.p1[0]) / 2 - a[0]) * t[0] + ((main.p0[1] + main.p1[1]) / 2 - a[1]) * t[1], w: main_w }; break; } }
      for (const dir of r() < 0.5 ? [1, -1] : [-1, 1]) { let s = e.s + dir * (e.w + 0.2); for (let k = 0; k < 16 && n > 0; k++) { const w0 = 0.34; if (s < 0.05 || s > e.L - 0.05) break; const w = pot(e, dir > 0 ? s : s - w0, 0.05 + r() * 0.06, out); if (w) { n--; s += dir * (w + 0.05 + r() * 0.12); if (n > 0 && r() < 0.25 && pot(e, dir > 0 ? s - w : s, 0.42, out, 'pot')) n--; } else s += dir * 0.4; } }
      if (r() < LIFE.bucket) for (let k = 0; k < 6; k++) { const s = 0.2 + r() * (e.L - 0.4), p = [e.a[0] + e.t[0] * s + e.n[0] * 0.22, e.a[1] + e.t[1] * s + e.n[1] * 0.22], f = free(p, e.t, 0.14, 0.14, out); if (f) { items.push(f); const a = r() * 6.28; put('bucket', p, [Math.cos(a), Math.sin(a)], f.g, [0.28, 0.27, 0.28], lin(['#2c5f9e', '#2c5f9e', '#6e767a', '#b9b6aa'][Math.floor(r() * 4)])); st.물통++; break; } }
    }
  }
  c.lifeStat = st;
}
