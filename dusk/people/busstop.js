// 버스 정류장의 사람(2026-12-28, claude.ai의 Claude): 기둥 뒤로 줄을 서서 기다리고, 버스가 앞문을 열면 한 사람씩 탄다. 내리는 사람은 가운데문으로 나와 보도를 걸어간다. 그림은 행인과 같다(people/walkers.js의 wait).
//   앞으로 타고 가운데로 내리는 것은 도쿄 구부의 방식이다. 기다리는 수는 시각의 붐비는 정도(life.js)를 따르고, 수와 걸음은 Claude가 정했다.
//   움직임(sim.js)과 따로 돈다: 화면 없는 시험에서는 버스가 저마다 정한 시간만큼 서고, 화면에서는 탈 사람이 남아 있으면 그만큼 더 선다.
import * as THREE from 'three';
import { BUS } from '../cars/busplan.js'; import { ridersAt, busAt } from '../life.js';
const R = 105, GAP = 0.66, MAX = 7, SIDE = { L: 1, cover: false };
const hash = (a, b) => { let h = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((b | 0) + 0x7f4a7c15, 0xc2b2ae35); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
export class BusStop {
  constructor(traffic, crowd, ground) { this.T = traffic; this.crowd = crowd; this.G = ground; this.S = new Map(); this.out = []; this.t = null; this.at0 = [1e9, 1e9]; this.near = []; }
  /** 새로 온 사람. k: 그 정류장에 온 차례 */
  person(id, k, u) { const h = j => hash(id, k * 40 + j), c = new THREE.Color().setHSL((205 + h(1) * 40) / 360, 0.12 + h(2) * 0.26, 0.10 + h(3) * 0.14, THREE.SRGBColorSpace), m = new THREE.Color(['#1c2434', '#23252b', '#5b2a33', '#c9c4b4', '#2c4a3e'][Math.floor(h(4) * 5)]), t = h(8);
    return { w: SIDE, still: true, street: true, kind: Math.floor(h(7) * 9) % 9, scale: 0.92 + h(5) * 0.14, dist: 0, Ls: 0.62, ph: h(6), s: 0, hasUmb: false, uo: 0, ut: h(9), base: [c.r, c.g, c.b], umb: [m.r, m.g, m.b], u, side: (h(10) - 0.5) * 0.16, look: t < 0.42 ? -Math.PI / 2 + (h(11) - 0.5) * 0.8 : t < 0.75 ? Math.PI + (h(11) - 0.5) * 0.7 : (h(11) - 0.5) * 0.6, go: -1, fd: 0, x: 0, y: 0, gy: 0, hd: 0 }; } // look: 가는 쪽에서 잰 고개. 차도, 버스가 오는 쪽, 줄 앞
  /** 가운데문으로 내린 사람을 보도의 행인으로 만든다 */
  alight(c) { const C = this.crowd; if (!C.make || C.ps.length >= 72) return; const u = [Math.cos(c.h), Math.sin(c.h)], f = (BUS.mid[0] + BUS.mid[1]) / 2, l = BUS.w + 0.62, x = c.x + u[0] * f - u[1] * l, y = c.y + u[1] * f + u[0] * l; let b = null;
    C.routes.forEach((r, ri) => { if (r.HY || !r.X) return; const st = r.L / (r.n - 1); for (let i = 0; i < r.n; i += 2) { const a = x - r.X[i], e = y - r.Y[i]; if (a * a + e * e > 16) continue; const nx = -r.TY[i] * r.sgn, ny = r.TX[i] * r.sgn, al = a * r.TX[i] + e * r.TY[i], d = a * nx + e * ny; if (Math.abs(al) > st * 1.5 || Math.abs(d) > 3) continue; if (!b || Math.abs(d) < Math.abs(b.d)) b = { ri, s: i * st + al, d }; } });
    if (!b) return; const s = Math.max(4.5, Math.min(C.routes[b.ri].L - 4.5, b.s)), p = C.make(b.ri, s, C.rng() < 0.5 ? 1 : -1, 'walk'); p.d = b.d; p.x = x; p.y = y; p.v = 0.3; C.goal(p, false); C.ps.push(p); }
  /** 시각 t에 내 둘레 정류장의 사람들 */
  at(t, x, y, clock) {
    const dt = this.t === null ? 0 : Math.max(0, Math.min(0.25, t - this.t)), T = this.T, O = this.out; this.t = t; O.length = 0; if (!T.stops || T.o.noBus) return O;
    if (this.sv !== T.sv || Math.hypot(x - this.at0[0], y - this.at0[1]) > 15) { this.sv = T.sv; this.at0 = [x, y]; this.near = T.stops.filter(q => Math.hypot(q[0] - x, q[1] - y) < R); if (this.S.size > 60) for (const k of [...this.S.keys()].slice(0, 30)) this.S.delete(k); }
    const on = busAt(clock) > 0, rid = on ? 0.3 + ridersAt(clock) : 0, rain = this.crowd.umbP ?? 0;
    for (const q of this.near) { const id = Math.round(q[0] * 13 + q[1] * 57), d = [q[2], q[3]], n = [-q[3], q[2]], big = /駅/.test(q[4]) ? 2.2 : 1, rate = (rid * big) / 38; let st = this.S.get(id);
      if (!st) { st = { L: [], k: 0, next: 0, bt: 0 }; this.S.set(id, st); for (let i = Math.floor(rid * big * 2.6 * hash(id, 1)); i > 0 && st.L.length < MAX; i--) { const p = this.person(id, st.k++, 0.5 + st.L.length * GAP); p.fd = 1; st.L.push(p); } st.next = 8 + 40 * hash(id, 2); }
      if (on && (st.next -= dt) <= 0) { st.next = -Math.log(1 - 0.98 * hash(id, 1000 + st.k)) / rate; if (st.L.length < MAX) st.L.push(this.person(id, st.k++, 0.5 + st.L.length * GAP + 0.5)); }
      const c = T.cars.find(c => c.hold && c.hold.q.id === q[4] && Math.cos(c.h) * d[0] + Math.sin(c.h) * d[1] > 0.7 && Math.hypot(c.x - q[0], c.y - q[1]) < 9);
      if (c && dt > 0) { const W = c.hold, open = c.door > 0.95; if (W.off === undefined) { W.off = Math.floor((0.2 + rid) * 2.4 * hash(id, c.id + 7)); W.ot = 0.8; } if (open && W.off > 0 && (W.ot -= dt) <= 0) { W.off--; W.ot = 1.5; this.alight(c); }
        st.bt -= dt; const left = st.L.filter(p => p.go < 0); if (open && left.length && st.bt <= 0 && left[0].u < 0.9) { left[0].go = 0; left[0].bus = c; st.bt = 1.8; } const need = left.length * 1.8 + (st.L.length > left.length ? 2 : 0) + W.off * 1.5; if (need > 0) W.T = Math.min(48, Math.max(W.T, W.t + need + 2.8)); } // 탈 사람이 다 탈 때까지 문을 닫지 않는다
      let j = 0; for (const p of st.L) { p.uo = Math.max(0, Math.min(1, p.uo + (p.ut < rain ? dt : -dt) / 0.9));
        if (p.go >= 0) { const b = p.bus, u = [Math.cos(b.h), Math.sin(b.h)], f = (BUS.front[0] + BUS.front[1]) / 2, at = (a, l) => [b.x + u[0] * a - u[1] * l, b.y + u[1] * a + u[0] * l], P = [[p.x0, p.y0], at(f, BUS.w + 0.35), at(f, 0.55)], l1 = Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1]), l2 = Math.hypot(P[2][0] - P[1][0], P[2][1] - P[1][1]); p.go += 1.05 * dt; p.dist += 1.05 * dt; p.still = false; const k = p.go < l1 ? 0 : 1, a = P[k], e = P[k + 1], m = Math.min(1, k ? (p.go - l1) / l2 : p.go / (l1 || 1)); p.x = a[0] + (e[0] - a[0]) * m; p.y = a[1] + (e[1] - a[1]) * m; p.hd = Math.atan2(e[1] - a[1], e[0] - a[0]); if (k) { p.gy = p.g0 + (b.z + BUS.floor - p.g0) * Math.min(1, m * 1.3); p.uo = Math.max(0, p.uo - dt * 3); } p.fd = k ? Math.min(1, (1 - m) * 3) : 1; p.end = k && m >= 1; if (!p.end) O.push(p); continue; } // 문 앞으로 가서 두 단을 오른다
        const to = 0.5 + j++ * GAP, mv = Math.min(0.9 * dt, Math.max(0, p.u - to)); p.u -= mv; p.dist += mv; p.still = mv < 1e-4; p.fd = Math.min(1, p.fd + dt / 1.5); if (!on) p.fd = Math.max(0, p.fd - dt / 0.8); const o = 0.16 + p.side; p.x = q[0] - d[0] * p.u + n[0] * o; p.y = q[1] - d[1] * p.u + n[1] * o; p.x0 = p.x; p.y0 = p.y; p.gy = p.g0 = this.G(p.x, p.y); p.hd = Math.atan2(d[1], d[0]) + (p.still ? p.look : 0); if (p.fd > 0) O.push(p); }
      st.L = st.L.filter(p => !p.end && (on || p.fd > 0)); }
    return O; }
}
