// 시장 거리의 좌판 앞에 선 사람(2026-12-29, claude.ai의 Claude. 예오스: 시장거리 같은거 차이점도 잘 못 느끼겠고). 그림은 행인과 같다(people/walkers.js의 wait).
//   자리는 lots/stalls.js가 좌판을 놓으면서 남긴 것(c.browse): [x, y, 땅 높이, 보는 쪽, 가게의 시간표 번호, 주인인가, 씨앗]
//   누가 언제 서 있나는 자리와 시각으로 정해진다: 자리마다 25~80초씩 끊어 토막마다 있거나 없다. 기억하는 것이 없다. 붐비는 때는 저녁 장 보는 4~6시(Claude의 어림)
import * as THREE from 'three';
import { nowOpen } from '../life.js';
const R = 62, MAX = 34, K = [[0, 0], [8, 0], [9.5, 0.2], [11, 0.5], [12.5, 0.42], [14, 0.42], [15.5, 0.65], [16.5, 0.95], [18, 1], [19, 0.7], [20.5, 0.25], [22, 0.04], [23, 0], [24, 0]], W = { L: 1, cover: false }, WC = { L: 1, cover: true };
const busy = h => { for (let i = 1; i < K.length; i++) if (h <= K[i][0]) { const a = K[i - 1], b = K[i]; return a[1] + ((b[1] - a[1]) * (h - a[0])) / (b[0] - a[0]); } return 0; };
const hash = (a, b) => { let h = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((b | 0) + 0x7f4a7c15, 0xc2b2ae35); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
export class Shoppers {
  constructor(city, crowd) { this.city = city; this.crowd = crowd; this.rows = []; this.P = new Map(); this.out = []; this.ct = -1e9; this.cx = this.cy = 1e9; }
  person(q, k) {
    const key = q[6] + '|' + k; let o = this.P.get(key); if (o) return o; const h = j => hash(q[6], k * 40 + j), own = q[5], c = new THREE.Color().setHSL((205 + h(1) * 40) / 360, 0.12 + h(2) * 0.26, own ? 0.2 + h(3) * 0.12 : 0.10 + h(3) * 0.14, THREE.SRGBColorSpace), m = new THREE.Color(['#1c2434', '#23252b', '#5b2a33', '#c9c4b4', '#2c4a3e'][Math.floor(h(4) * 5)]), a = (h(5) - 0.5) * 0.5, z = h(6) * 0.22, u = [-Math.sin(q[3]), Math.cos(q[3])], f = [Math.cos(q[3]), Math.sin(q[3])];
    o = { w: q[7] ? WC : W, still: true, street: !own, kind: Math.floor(h(7) * 9) % 9, scale: 0.9 + h(8) * 0.14, dist: 0, Ls: 0.62, ph: h(9), s: 0, hasUmb: false, uo: 0, ut: h(10), base: [c.r, c.g, c.b], umb: [m.r, m.g, m.b], x: q[0] + u[0] * a - f[0] * z, y: q[1] + u[1] * a - f[1] * z, gy: q[2], hd: q[3] + (h(11) - 0.5) * (own ? 1.4 : 0.8), fd: 1 };
    if (this.P.size > 1500) this.P.clear(); this.P.set(key, o); return o; }
  /** 시각 t에 내 둘레의 사람들 */
  at(t, x, y, clock) {
    if (this.n !== this.city.ds.size || Math.hypot(x - this.cx, y - this.cy) > 12 || t - this.ct > 4 || t < this.ct) { this.n = this.city.ds.size; this.cx = x; this.cy = y; this.ct = t; this.rows = []; for (const d of this.city.ds.values()) for (const q of d.data?.browse || []) if (Math.abs(q[0] - x) < R && Math.abs(q[1] - y) < R) this.rows.push(q); this.rows.sort((a, b) => Math.hypot(a[0] - x, a[1] - y) - Math.hypot(b[0] - x, b[1] - y)); }
    const O = this.out; O.length = 0; if (!this.rows.length) return O; const B = busy(clock), rain = this.crowd.umbP ?? 0; if (B <= 0) return O;
    for (const q of this.rows) { if (q[4] && !nowOpen(q[4])) continue; const T = q[5] ? 240 : 25 + 55 * hash(q[6], 3), z = (t + 5000) / T + hash(q[6], 5), k = Math.floor(z), e = (z - k) * T; if (hash(q[6], 100 + k) > (q[5] ? 0.62 : 0.64 * B)) continue;
      const o = this.person(q, k); o.fd = Math.max(0, Math.min(1, e / 1.4, (T - e) / 1.4)); const near = Math.hypot(o.x - x, o.y - y); if (near < 0.75) continue; /* 내가 선 자리에는 없다 */ const up = !q[7] && !q[5] && o.ut < rain ? 1 : 0; o.uo += Math.max(-0.03, Math.min(0.03, up - o.uo)); O.push(o); if (O.length >= MAX) break; }
    return O; }
}
