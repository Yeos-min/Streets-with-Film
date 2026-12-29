// 열차에 타고 내리기(2026-12-25, claude.ai의 Claude. 예오스: 승강장에 들어가서 기차 탈 수 있게 할 건데). three.js를 안 쓴다(화면 없는 시험도 같은 코드).
//   누르는 것이 없다: 선 열차의 문이 열려 있으면 승강장에서 그대로 걸어 들어가고, 다음 역에서 문이 열리면 걸어 나온다.
//   타고 있는 동안 내 자리는 차 안의 자리(lx 앞뒤, lz 옆)로 기억하고, 매 프레임 열차가 간 만큼 옮긴다. 차 안은 의자와 벽만 막는다.
//   치수는 cars/trainview.js의 차체(20m, 문 넷)에 맞춘다: 바닥은 레일 위 1.15m, 벽 안쪽 1.34m, 의자 앞 0.80m
import { TR } from '../cars/trains.js';
import { SleeperPlan } from '../cars/sleeperplan.js';
export const CAR = { DOORS: [-7.2, -2.4, 2.4, 7.2], DW: 0.65, FL: 1.15, WALL: 1.34, SEAT: 0.8, HL: 9.55, CAB: 8.0, STOP: 0.6, IN: 1.72, OUT: 1.8 };
/** 의자가 놓이는 앞뒤 구간들 [x0, x1]. lead: 운전실 칸 */
export const seatsOf = lead => { const { DOORS: D, DW, HL } = CAR, o = []; for (let k = 0; k < 3; k++) { const m = (D[k] + D[k + 1]) / 2; o.push([m - 1.575, m + 1.575]); } /* 일곱 자리 × 45cm */ o.push([-HL + 0.05, -HL + 1.4]); if (!lead) o.push([HL - 1.4, HL - 0.05]); return o; };
/** 통근 전철 한 칸의 평면. 침대차는 cars/sleeperplan.js(같은 모양의 물건) */
export const CommuterPlan = { kind: 'C', doors: CAR.DOORS, dw: CAR.DW, wall: CAR.WALL, rad: 0.35,
  collide(lx, lz, r, f) { const lim = CAR.WALL - r; lz = Math.max(-lim, Math.min(lim, lz)); lx = Math.max(-CAR.HL + r, Math.min((f.lead ? CAR.CAB : CAR.HL) - r, lx)); for (const [a, b] of seatsOf(f.lead)) if (lx > a - r && lx < b + r && Math.abs(lz) > CAR.SEAT - r) { const s = Math.abs(lz) - (CAR.SEAT - r), u = lx - (a - r), v = b + r - lx; if (s < u && s < v) lz = Math.sign(lz) * (CAR.SEAT - r); else if (u < v) lx = a - r; else lx = b + r; } return [lx, lz]; },
  floor() { return CAR.FL; } };
const PLAN = { C: CommuterPlan, S: SleeperPlan };
/** 내가 있는 쪽의 문 쪽(차체의 오른쪽 +1). 양쪽 문이 열리는 역이면 내가 선 쪽 */
const sd = (f, lz) => (f.both ? (lz < 0 ? -1 : 1) : f.side);
export class Ride {
  /** gait: 걷기(player/gait.js). 열차가 나를 옮긴 만큼 걷기의 자리도 옮긴다 */
  constructor(trains, player, gait) { this.T = trains; this.p = player; this.gait = gait; this.on = null; this.f = null; this.near = null; this.dy = 0; }
  local(f, x, y) { const a = x - f.x, b = y - f.y; return [a * f.u[0] + b * f.u[1], a * f.u[1] - b * f.u[0]]; }
  world(f, lx, lz) { return [f.x + f.u[0] * lx + f.u[1] * lz, f.y + f.u[1] * lx - f.u[0] * lz]; }
  /** 탄 칸이 시각 t에 있는 자리. 앞쪽 구획이 아직 안 그려졌으면 노선의 가운데선에 마지막 옆 거리를 더해 간다 */
  pose(o, t) {
    const T = this.T, q = { ...T.state(o.L, o.pr, o.j, t), m: o.pr.m, L: o.L }, a = T.rows.get(o.i), P = a && T.bogies(a, q, o.L, o.c); if (P) { const f = T.frameOf(q, o.L, o.c, P), s = q.c + (o.L.half - TR.car / 2 - o.c * TR.car), z = T.V.at(o.i, s); o.off = [(f.x - z[0]) * -z[3] + (f.y - z[1]) * z[2], f.z - T.V.railZ(o.i, s)]; f.q = q; return f; }
    const s = q.c + (o.L.half - TR.car / 2 - o.c * TR.car), [d, h] = o.off || [0, 0.52], e = k => { const z = T.V.at(o.i, s + k); return [z[0] - z[3] * d, T.V.railZ(o.i, s + k) + h, z[1] + z[2] * d]; }, f = T.frameOf(q, o.L, o.c, [e(-6.9), e(6.9)]); f.q = q; f.blind = true; return f; }
  /** z: 내 발 높이(sim.js가 넣는다) */
  /** 서서 문이 열린 열차 가운데 내 앞의 칸(타기 전) */
  look(t) {
    const T = this.T, p = this.p, out = []; this.near = null; if (this.wait > 0) { this.wait--; return; } let any = false;
    for (const [i, a] of T.rows) { const z = T.along(i, p.x, p.y); if (!z || z[0] > 16) continue; any = true; const L = T.line(i); for (const pr of L.pairs) for (let j = 0; j < pr.n; j++) { const q = { ...T.state(L, pr, j, t), m: pr.m, L }; if (Math.abs(q.c - z[1]) > L.half + 2 || T.gone(L, pr, j, t)) continue; const plan = PLAN[T.kindOf(L, pr, j, t)]; const c = Math.floor((q.c + L.half - z[1]) / TR.car); for (const k of [c - 1, c, c + 1]) { if (k < 0 || k >= L.N) continue; const P = T.bogies(a, q, L, k); if (!P) continue; const f = T.frameOf(q, L, k, P), [lx, lz] = this.local(f, p.x, p.y); if (this.z !== undefined && Math.abs(this.z - f.z - CAR.FL) > 0.9) continue; /* 선로 위를 건너는 통로나 콘코스에 있으면 밑의 열차에 타지 않는다(2026-12-28) */ if (Math.abs(lx) < TR.car / 2 + 0.5) out.push({ plan, i, L, pr, j, c: k, f, lx, lz, d: Math.abs(lz) }); } } }
    if (!any) this.wait = 20; if (out.length) this.near = out.sort((a, b) => a.d - b.d)[0]; }
  /** 문 앞(또는 문턱)인가: 문 가운데의 앞뒤 자리, 아니면 null */
  door(f, lx, lz, plan) { if (f.door < CAR.STOP || !f.side) return null; const z = lz * sd(f, lz); if (z < 0.6 || z > 2.6) return null; const d = plan.doors.find(d => Math.abs(lx - d) < plan.dw + 0.25); return d === undefined ? null : d; }
  /** 움직이기 전: 탄 동안은 열차가 간 만큼 나를 옮긴다. t: 이 프레임이 끝날 때의 시각 */
  carry(t) {
    const p = this.p, o = this.on, dt = Math.max(0, Math.min(0.1, t - (this.t0 ?? t))); this.t0 = t; this.dt = dt; if (!o) { this.look(t); return; }
    this.T.kindOf(o.L, o.pr, o.j, t); o.plan.step?.(o, dt); const f = this.pose(o, t), a = Math.atan2(f.u[1], f.u[0]), b = Math.atan2(o.u[1], o.u[0]); p.yaw += Math.atan2(Math.sin(a - b), Math.cos(a - b)); o.u = f.u; this.f = f; this.put(...this.world(f, o.lx, o.lz)); }
  put(x, y) { const p = this.p, g = this.gait, dx = x - p.x, dy = y - p.y; p.x = x; p.y = y; if (!g) return; g.x += dx; g.y += dy; g.cur.x += dx; g.cur.y += dy; if (g.prev !== g.cur) { g.prev.x += dx; g.prev.y += dy; } g.lastX = x; g.lastY = y; }
  /** 움직이는 도중의 부딪힘. 차 안이거나 문 앞이면 [x, y], 아니면 null(거리의 부딪힘을 쓴다) */
  collide(x, y, r) {
    const o = this.on, n = o || this.near; if (!n) return null; const f = o ? this.f : n.f, P = n.plan, DW = P.dw; r = P.rad; let [lx, lz] = this.local(f, x, y); const d = this.door(f, lx, lz, P);
    if (!o) { if (d === null) return null; if (lz * sd(f, lz) > 1.85) return Math.abs(lx - d) < DW - 0.1 ? [x, y] : null; /* 문 앞에 서면 승강장 끝의 벽이 풀린다 */ lx = Math.max(d - DW + r - 0.02, Math.min(d + DW - r + 0.02, lx)); return this.world(f, lx, lz); } // 승강장 끝에서 문턱까지: 문 너비 안으로 모은다
    const inDoor = d !== null && Math.abs(lx - d) < DW + 0.05, lim = P.wall - r; if (inDoor && lz * sd(f, lz) > lim) { lx = Math.max(d - DW + r - 0.02, Math.min(d + DW - r + 0.02, lx)); return this.world(f, lx, lz); }
    [lx, lz] = P.collide(lx, lz, r, f, o); return this.world(f, lx, lz); }
  /** 움직인 뒤: 탔는지 내렸는지 */
  settle() {
    const p = this.p, o = this.on;
    if (!o) { const n = this.near; if (!n) return; const [lx, lz] = this.local(n.f, p.x, p.y), z = lz * sd(n.f, lz); if (z > 0.2 && z < CAR.IN && this.door(n.f, lx, lz, n.plan) !== null) { this.on = { plan: n.plan, i: n.i, L: n.L, pr: n.pr, j: n.j, c: n.c, u: n.f.u, lx, lz }; n.plan.enter?.(this.on); this.f = n.f; this.near = null; this.onChange?.(true); } return; }
    const [lx, lz] = this.local(this.f, p.x, p.y), sg = sd(this.f, lz), z = lz * sg; if (z > CAR.OUT && this.f.side && (!(o.room >= 0))) { this.on = null; this.near = null; this.wait = 0; this.onChange?.(false); return; }
    if (this.f.side && z > o.plan.wall - o.plan.rad + 0.05 && this.f.door < CAR.STOP && !(o.room >= 0)) { o.lz = (o.plan.wall - o.plan.rad - 0.01) * sg; o.lx = lx; this.put(...this.world(this.f, o.lx, o.lz)); return; } /* 문이 닫힌다: 문턱에 있으면 안으로 */ o.lx = lx; o.lz = lz; o.plan.settle?.(o); }
  /** 차 바닥 높이(침대에 앉거나 누우면 그만큼 눈이 내려가게 한 값) */
  floor() { const f = this.f, o = this.on; return o && f ? f.z + o.plan.floor(o, this.dt || 0) + f.g * o.lx : null; }
  /** 침대 위에 있나. 눕기·일어나기 */
  get bed() { return !!this.on?.bed; }
  lie() { const o = this.on; if (!o?.bed) return false; o.lying = !o.lying; return true; }
  /** 누웠을 때 눈이 옮겨 가는 만큼 [동, 북] */
  shift() { const o = this.on, h = o?.plan.head?.(o); if (!h) return null; const f = this.f; return [f.u[0] * h[0] + f.u[1] * h[1], f.u[1] * h[0] - f.u[0] * h[1]]; }
  /** 비를 막는 지붕(fx/cover.js) 한 줄 */
  cover() { const f = this.f; if (!this.on || !f) return null; const a = this.world(f, -10, 0), b = this.world(f, 10, 0); return [a[0], a[1], b[0], b[1], 1.75, f.z + 3.6]; }
}
