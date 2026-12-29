// 승강장에서 기다리는 사람(2026-12-24, claude.ai의 Claude. 예오스: 전철쪽 작업은 언제 할껀데). 그림은 행인과 같다(people/walkers.js 의 wait).
//   자리·모습·언제 왔는지는 자리와 시간표로 정해진다: 앞 열차가 떠난 뒤 하나둘 모이고, 다음 열차의 문이 열리면 타면서 사라진다. 기억하는 것이 없다.
//   자리는 roads/station.js 가 승강장을 그리면서 4m마다 남긴 것(c.waits): [선로, 역 열쇠, 가는 쪽, 짝, 역 가운데, 자리 s, x, y, 승강장 높이, 선로 쪽 nx, ny, 큰 역]
//   사람 수: 한 승강장에 낮 4~8명, 러시 12~18명(큰 역은 1.7배), 새벽 1~5시는 없다. Claude의 어림
import * as THREE from 'three';
const R = 130, MAX = 40, K = [[0, .25], [0.9, .1], [1.2, 0], [4.6, 0], [5.5, .3], [7, .9], [8.5, 1], [9.5, .5], [16, .5], [17.5, .95], [19.5, .9], [22, .5], [24, .25]];
const busy = h => { for (let i = 1; i < K.length; i++) if (h <= K[i][0]) { const a = K[i - 1], b = K[i]; return a[1] + ((b[1] - a[1]) * (h - a[0])) / (b[0] - a[0]); } return 0; };
const hash = (a, b) => { let h = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((b | 0) + 0x7f4a7c15, 0xc2b2ae35); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 13; return (h >>> 0) / 4294967296; }, mod = (a, b) => ((a % b) + b) % b;
const W = { L: 1, cover: true };
export class Waiters {
  /** sim: 열차(cars/trains.js Trains), city: 만들어진 구획들 */
  constructor(sim, city) { this.sim = sim; this.city = city; this.n = -1; this.rows = []; this.out = []; this.P = new Map(); }
  /** 이 승강장에 열차가 서는 때: { p 짝, a 도착(편성 시간표 안의 초) } */
  stop(i, m, dir, s) { const L = this.sim.line(i), p = L.pairs.find(q => q.m === m); if (!p) return null; for (const e of p.E) { const k = p.E.indexOf(e); if (Math.abs(e.s0 + e.dir * e.h.d - s) >= 4) continue; if (!e.last && e.dir === dir) return { p, a: e.t1, d: p.E[k + 1].t0 - e.t1 }; if (e.last && !e.la && e.dir !== dir) return null; /* 이어지는 노선의 열차가 서는 궤도 */ if (e.last) return { p, a: e.t1, d: (k + 1 < p.E.length ? p.E[k + 1].t0 : p.T + p.E[0].t0) - e.t1, ...(e.la ? { alt: e.dir === dir ? 0 : 1 } : {}) }; } return null; }
  /** 앞 열차가 이 자리에 선 지 z초, 다음 열차까지 H초. 끝 역은 편성이 두 궤도에 번갈아 들어온다(cars/trains.js state) */
  since(S, t) { const p = S.p; if (S.alt === undefined) return [mod(t + p.off - S.a, p.H), p.H]; let z = 1e9, n = 1e9; for (let j = S.alt; j < p.n; j += 2) { const v = mod(t + p.off + j * p.H - S.a, p.T); z = Math.min(z, v); n = Math.min(n, p.T - v); } return z < 1e9 ? [z, z + n] : [1e6, 1e6]; }
  person(q, k) {
    const id = Math.round(q[6] * 7 + q[7] * 131), key = id + '|' + k; let o = this.P.get(key); if (o) return o; const h = j => hash(id, k * 40 + j), c = new THREE.Color().setHSL((205 + h(1) * 40) / 360, 0.12 + h(2) * 0.26, 0.10 + h(3) * 0.14, THREE.SRGBColorSpace), sc = 0.92 + h(4) * 0.14, u = [-q[10], q[9]], along = (h(5) - 0.5) * 3 + (k ? 0.7 : 0), back = k ? 0.35 + h(6) * 0.35 : h(6) * 0.15;
    o = { w: W, still: true, kind: Math.floor(h(7) * 9) % 9, scale: sc, dist: 0, Ls: 1, ph: 0, s: 0, hasUmb: false, base: [c.r, c.g, c.b], umb: [0, 0, 0], x0: q[6] + u[0] * along - q[9] * back, y0: q[7] + u[1] * along - q[10] * back, nx: q[9], ny: q[10], gy: q[8], hd: Math.atan2(q[10], q[9]) + (h(8) < 0.72 ? (h(9) - 0.5) * 0.7 : (h(9) - 0.5) * 3.2), at: h(10), need: h(11), x: 0, y: 0, fd: 1 };
    if (this.P.size > 3000) this.P.clear(); this.P.set(key, o); return o; }
  /** 시각 t에 내 둘레의 기다리는 사람들 */
  at(t, x, y, clock) {
    if (this.ver !== this.city.ds.size || Math.hypot(x - this.cx, y - this.cy) > 25 || t - this.ct > 5) { this.ver = this.city.ds.size; this.cx = x; this.cy = y; this.ct = t; this.rows = []; for (const d of this.city.ds.values()) for (const q of d.data?.waits || []) if (Math.hypot(q[6] - x, q[7] - y) < R) this.rows.push(q); this.rows.sort((a, b) => Math.hypot(a[6] - x, a[7] - y) - Math.hypot(b[6] - x, b[7] - y)); }
    const O = this.out; O.length = 0; if (!this.rows.length) return O; const B = busy(clock);
    for (const q of this.rows) { const S = q.st === undefined ? (q.st = this.stop(q[0], q[3], q[2], q[4])) : q.st; if (!S) continue; const L = this.sim.line(q[0]), off = Math.abs(q[5] - q[4]); if (off > L.half - 1) continue; const [z, H] = this.since(S, t), want = B * (q[11] ? 0.62 : 0.36) * (1.25 - off / 90);
      for (let k = 0; k < 2; k++) { const o = this.person(q, k); if (o.need > want * (k ? 0.45 : 1)) continue; const from = S.d + 4 + o.at * (H - S.d - 14); let fd = 0, go = 0; if (z >= from) fd = Math.min(1, (z - from) / 1.5); else if (z < S.d) { go = Math.max(0, z - 3.2 - k * 1.1 - o.at * 2); fd = 1 - Math.min(1, Math.max(0, go * 0.9 - 1) / 0.8); } if (fd <= 0) continue;
        const g = Math.min(1.75, go * 0.9); o.x = o.x0 + o.nx * g; o.y = o.y0 + o.ny * g; o.fd = fd; o.still = g <= 0 || g >= 1.75; o.dist = g; O.push(o); if (O.length >= MAX) return O; } }
    return O; }
}
