// 땅 밑의 세상(2026-12-28, claude.ai의 Claude): 내 둘레의 지하철역을 지어 두고, 내려가면 거리 대신 땅 밑을 그린다. 자리 city/world/subway.js, 역 sub/station.js, 굴 sub/tunnel.js. 설계: 설계_층.md 3절
//   거리에서는 출입구의 계단만 보인다. 계단을 내려가 콘코스에 들면 거리의 것은 하나도 안 그린다(층 SUB_LAYER만). 도시와 차·사람의 셈은 계속 돈다
//   열차는 땅 위의 것과 같은 코드(cars/trains.js·trainview.js·player/ride.js)를 한 벌 더 둔다. 자리표(rows)만 여기서 준다
import THREE from '../../src/three.js';
import { SUB, LAND } from '../city/world/subway.js'; import { stationData, floorAt } from './station.js'; import { buildTunnel, spansOf, rowsOf } from './tunnel.js'; import { caveMaterialFor, caveGeo, Cave, K } from './cave.js'; import { boardMesh } from './signs.js'; import { noTrain } from '../life.js';
import { Trains } from '../cars/trains.js'; import { Ride } from '../player/ride.js'; import { REFLECT_LAYER } from '../fx/floor.js';
export const SUB_LAYER = 9; // 땅 밑의 것. 내려가 있을 때 카메라는 이 층만 본다
const NEAR = 185, FAR = 250, WIN = 720, hyp = Math.hypot, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), smooth = t => t * t * (3 - 2 * t);
export class SubWorld {
  /** gen: 새 도시. o = { scene, quality, View: 열차 그리기(cars/trainview.js), Folk: 사람(folk.js), pool: () → 일꾼 }, 화면 없는 시험은 null */
  constructor(gen, sim, o = null) {
    this.S = gen.sub; this.gen = gen; this.sim = sim; this.o = o; this.st = new Map(); this.tun = new Map(); this.job = null; this.segs = []; this.floors = []; this.k = 0; this.deep = false; this.under = false; this.want = []; this.asked = new Set(); this.zone = null; this.rowAt = null; this.busy = 0;
    // 열차: 땅 위 도시인 척하는 물건을 준다
    const S = this.S, face = { C: { hu: gen.C.hu, rail: new Proxy({}, { get: () => ({ tr: [[0, 2]] }) }) }, V: S, stops: i => S.stops(i), remote: { gates: () => [] }, graph: () => ({ xr: new Map(), sig: new Map(), X: [], Y: [] }) };
    if (o) { const own = (r, g, b) => ({ value: new THREE.Color(r, g, b) }); this.LU = { uSkyZ: own(0.02, 0.021, 0.022), uSkyM: own(0.03, 0.031, 0.032), uSkyH: own(0.05, 0.051, 0.052), uLampOn: { value: 1 }, uDayK: { value: 1 } }; this.view = new o.View(face, this.LU, o.quality); this.trains = this.view.sim; this.group = new THREE.Group(); this.group.name = '지하철'; this.group.add(this.view.group); o.scene.add(this.group); }
    else { this.view = null; this.trains = new Trains(face); }
    const line0 = this.trains.line.bind(this.trains); this.trains.line = i => { const L = line0(i); if (!L.sub) { L.sub = true; L.col = S.line(i).col; L.look = 0.3; /* 스테인리스 차체에 노선 색 띠 */ L.noPan = S.line(i).era === 'old'; } return L; };
    this.ride = new Ride(this.trains, sim.player, sim.gait); sim.sub = this; if (o?.Folk) this.folk = new o.Folk(this);
  }
  // ── 움직임(sim.js가 부른다) ──
  /** 발밑: 땅 밑의 바닥. 없으면 null(거리의 높이를 쓴다) */
  floor(x, y, yR) { if (!this.floors.length) return null; const h = floorAt(this.floors, x, y, yR); if (h !== null) return h; return this.sim.deep && !this.ride.on ? yR : null; /* 바닥 사이의 틈: 거리로 솟지 않게 그 높이에 둔다 */ }
  /** 내가 선 출입구 { e, s 내려간 자리, run, out 통로 안 }, 아니면 null */
  at(x, y, z) { for (const f of this.floors) { if (!f.in) continue; const a = x - f.o[0], b = y - f.o[1], s = a * f.d[0] + b * f.d[1], t = a * f.m[0] + b * f.m[1]; for (const r of f.R) if (s >= r[0] - 0.3 && s <= r[1] + 0.1 && t >= r[2] && t <= r[3]) { const h = floorAt([f], x, y, z); if (h !== null && Math.abs(h - z) < 1.4) return { s, t, run: f.in, l: f.l }; } } return null; }
  /** 매 프레임(움직인 뒤) */
  update(dt, budget = 3, clock = 12) {
    this.moveStair(dt); { const c = noTrain(clock) && !this.sim.deep && !this.zone && !this.ride.on; if (c !== this.shut) { this.shut = c; this.gather(); for (const q of this.st.values()) if (q.sh) q.sh.visible = c; } } // 막차 뒤부터 첫차 앞까지 셔터를 내린다. 내가 땅 밑에 있으면 기다린다
    const p = this.sim.player, S = this.S, on = this.ride.on; this.pick(p.x, p.y); if (this.job || this.want.length) this.work(this.hurry ? 14 : budget);
    const z = this.sim.groundY; this.zone = this.floors.length && !on ? this.at(p.x, p.y, z) : null; const under = this.sim.deep || !!on; this.deep = under && !this.zone; if (under !== this.under) { const sm = this.sim; this.under = under; if (under) { this.ride0 = sm.ride; this.ride.onChange = sm.ride?.onChange; sm.ride = this.ride; } else sm.ride = this.ride0; } // 땅 밑에서는 타고 내리는 것도 지하철 것으로
    const k = this.deep ? 1 : this.zone ? smooth(clamp((this.zone.s - 1.5) / (this.zone.run - 1.5))) : 0; this.k = dt < 0 || Math.abs(k - this.k) < 0.002 ? k : this.k + (k - this.k) * Math.min(1, dt * 3);
    this.hurry = !!this.zone && this.st.size === 0; const near = under || this.zone; if (near) this.track(p.x, p.y); else if (this.rowAt) { this.trains.rows.clear(); this.rowAt = null; for (const [q, m] of this.tun) { this.drop(m); this.tun.delete(q); } }
    if (!this.o) return; const cur = near && this.rowAt ? this.rowAt[0] : -1; for (const q of this.st.values()) if (q.m) { const on9 = cur >= 0 ? q.st.l === cur : q.d < 90; q.m.visible = on9; const b9 = cur >= 0 ? on9 : q.d < 60; if (q.b.userData.it) this.ink(q.b, b9 ? 1e9 : 1.5); q.b.visible = b9 && !q.b.userData.it; } /* 땅 밑에서는 지금 있는 줄의 역만 그린다: 다른 줄의 역이 내 굴을 가로지를 수 있다 */ this.view.group.visible = !!under; if (near) this.coming(); }
  /** 승강장의 「열차가 온다」 표시: 그 선로로 350m 안까지 온 열차가 있으면 켠다. 서 있는 동안과 떠날 때는 끈다 */
  coming() { const t = this.sim.now; if (t - (this.ct || -9) < 0.25 && t >= this.ct) return; this.ct = t; for (const q of this.st.values()) { if (!q.come) continue; const st = q.st, on = [false, false]; for (const z of this.trains.near(st.l, st.s - 350, st.s + 350, t)) if (z.v > 0.2 && (st.s - z.c) * z.dir > -2) on[z.dir > 0 ? 0 : 1] = true; q.come.forEach((m, k) => { if (m) m.visible = on[k]; }); } }
  /** 글판의 그림을 ms만큼 그린다(한꺼번에 그리면 한 장면이 끊긴다) */
  ink(b, ms) { const it = b.userData.it, t0 = performance.now(); while (performance.now() - t0 < ms) if (it.next().done) { b.userData.it = null; b.material.map.needsUpdate = true; return; } }
  /** 차 안 시점이나 자유 시점: 걷지 않으니 역을 지어 두고 거리에서 보이는 계단만 보인다 */
  passive() { const p = this.sim.player; if (this.under) { this.sim.ride = this.ride0; this.under = false; } this.deep = false; this.zone = null; this.k = 0; this.pick(p.x, p.y); if (this.job || this.want.length) this.work(3); for (const q of this.st.values()) if (q.m) { q.m.visible = q.d < 90; if (q.b.userData.it) this.ink(q.b, q.d < 60 ? 1e9 : 1.5); q.b.visible = q.d < 60 && !q.b.userData.it; } if (this.view) this.view.group.visible = false; }
  /** 어느 역을 지어 둘까 */
  pick(x, y) {
    if (this.pk && hyp(x - this.pk[0], y - this.pk[1]) < 8) return; this.pk = [x, y]; const L = this.S.near(x, y, NEAR), dis = q => Math.min(...q.halls.flatMap(h => h.e.map(e => hyp(e.p[0] - x, e.p[1] - y))), hyp(q.c[0] - x, q.c[1] - y)); this.want = L.filter(q => !this.st.has(q.id)); let ch = false;
    for (const [id, q] of this.st) { q.d = dis(q.st); if (hyp(q.st.c[0] - x, q.st.c[1] - y) > SUB.reach + FAR) { this.drop(q.m); for (const z of q.come || []) if (z) { this.group.remove(z); z.geometry.dispose(); } this.drop(q.b); this.drop(q.sh); this.st.delete(id); ch = true; } } if (ch) this.gather(); }
  drop(m) { if (!m) return; this.group?.remove(m); m.geometry.dispose(); m.material.map?.dispose(); m.material.dispose(); }
  gather() { this.segs = []; this.floors = []; for (const q of this.st.values()) { this.segs.push(...q.segs); this.floors.push(...q.floors); if (this.shut) this.segs.push(...q.bars); } }
  /** 에스컬레이터 위에 있으면 실어 나른다(0.5m/s. 콘코스마다 하나, 하나는 올라가고 하나는 내려간다) */
  moveStair(dt) { if (!(dt > 0) || !this.sim.deep || this.ride.on) return; const p = this.sim.player; for (const q of this.st.values()) { const x = p.x - q.st.c[0], y = p.y - q.st.c[1], u = x * q.st.u[0] + y * q.st.u[1], v = x * q.st.n[0] + y * q.st.n[1]; if (Math.abs(v) > 4 || Math.abs(u) > SUB.reach) continue; for (const h of q.holes) { const e = h.esc, a = u * h.g; if (!e || v < e.e0 - 0.05 || a < h.ub - 0.1 || a > h.us) continue; const k = 0.5 * Math.min(dt, 0.1) * (e.up ? 1 : -1) * h.g; this.ride.put(p.x + q.st.u[0] * k, p.y + q.st.u[1] * k); return; } } }
  /** 어귀의 셔터(밤에만 보인다) */
  shutter(st) { const C = new Cave(), O = st.c; C.amb.set('X', [0.24, 0.235, 0.22]); /* 지붕의 등이 비춘다 */ C.room = 'X'; for (const h of st.halls) for (const e of h.e) { const w = e.w / 2 - 0.15, P = (s, t) => [e.p[0] + e.d[0] * s + e.o[0] * t - O[0], e.p[1] + e.d[1] * s + e.o[1] * t - O[1]], z = e.z + 0.15 - st.zp; for (const [a, b] of [[P(0.26, -w), P(0.26, w)], [P(0.28, w), P(0.28, -w)]]) for (const [A, B] of [[a, b]]) { const n = [B[1] - A[1], -(B[0] - A[0])]; /* 바깥·안쪽 두 면 */ C.quad([...A, z + 0.1], [...B, z + 0.1], [...B, z + 2.56], [...A, z + 2.56], K.bars, [0.42, 0.43, 0.42], { ds: 2, sky: () => 0.8, n }); } } return C; }
  /** 짓기. 일꾼(city/pool.js)이 있으면 맡기고, 없으면 ms만큼씩 여기서 */
  work(ms) {
    const pool = this.noPool ? null : this.o?.pool?.(); if (pool && !this.job) { for (const st of this.want.splice(0)) { if (this.asked.has(st.id)) continue; this.asked.add(st.id); pool.ask({ kind: 'sub', st: st.id }).then(r => { this.asked.delete(st.id); if (!this.st.has(st.id)) this.take(st, r); }, e => { this.asked.delete(st.id); this.noPool = true; this.pk = null; console.warn('dusk sub', e); /* 일꾼이 못 지으면 여기서 짓는다 */ }); } return; }
    const t0 = performance.now(); while (performance.now() - t0 < ms) { if (!this.job) { const st = this.want.shift(); if (!st) return; this.job = { st, it: stationData(st, this.gen.C.hu) }; } const r = this.job.it.next(); if (!r.done) continue; const st = this.job.st; this.job = null; this.take(st, r.value); return; } }
  /** 지은 역을 들인다 */
  take(st, r) {
    const bars = st.halls.flatMap(h => h.e.map(e => { const w = e.w / 2, P = t => [e.p[0] + e.d[0] * 0.27 + e.o[0] * t, e.p[1] + e.d[1] * 0.27 + e.o[1] * t]; return [P(-w), P(w), [e.z - 1, e.z + 1.6]]; })), q = { bars, sh: null, st, segs: r.segs, floors: r.floors, holes: r.holes.map(z => ({ ...z, h: st.halls[z.h] })), d: 0, m: null, b: null };
    if (this.o) { const E = st.line.st, at = m => { m.position.set(st.c[0], st.zp, -st.c[1]); return this.put(m); }; q.m = at(new THREE.Mesh(caveGeo(r.cave), caveMaterialFor(st.u))); const b = boardMesh(r.boards, st, [E[0].name.ja, E[E.length - 1].name.ja], r.come, true); q.come = b.userData.more; for (const z of q.come) if (z) at(z).visible = false; q.b = at(b); const c = this.shutter(st); for (const z of c.bake()); const id = (u, v, z) => [u, v, z]; q.sh = at(new THREE.Mesh(c.geo(id, id), caveMaterialFor([1, 0]))); q.sh.visible = !!this.shut; }
    for (const f of q.floors) f.l = st.l; this.st.set(st.id, q); this.g9 = null; const p = this.sim.player; q.d = hyp(st.c[0] - p.x, st.c[1] - p.y) - SUB.reach; this.gather(); }
  put(m) { m.layers.set(REFLECT_LAYER); m.layers.enable(SUB_LAYER); m.matrixAutoUpdate = false; m.updateMatrix(); this.group.add(m); return m; }
  /** 열차 자리표와 굴: 내가 있는 줄 둘레만 */
  track(x, y) {
    const S = this.S, on = this.ride.on; let i = on ? on.i : this.zone ? this.zone.l : this.rowAt ? this.rowAt[0] : -1; /* 내려온 출입구의 줄. 열차를 갈아타지 않는 한 그대로다 */ if (i < 0) { let b = 1e9; for (const q of this.st.values()) { const d = hyp(q.st.c[0] - x, q.st.c[1] - y); if (d < b) { b = d; i = q.st.l; } } if (i < 0) return; } const s = S.proj(i, x, y)[1];
    if (!this.rowAt || this.rowAt[0] !== i || Math.abs(this.rowAt[1] - s) > 130) { this.rowAt = [i, s]; this.trains.rows.clear(); this.trains.rows.set(i, rowsOf(S, i, s - WIN, s + WIN)); }
    if (!this.o) return; const L = spansOf(S, i), lo = s - 330, hi = s + 330, keep = new Set(); let todo = null, bd = 1e9; L.forEach(([a, b], k) => { if (b < lo || a > hi) return; const key = i + '|' + k; keep.add(key); if (!this.tun.has(key)) { const d = Math.max(0, a - s, s - b); if (d < bd) { bd = d; todo = [key, k]; } } }); for (const [q, m] of this.tun) if (!keep.has(q)) { this.drop(m); this.tun.delete(q); }
    if (todo) { const it = buildTunnel(S, i, todo[1]); let r; while (!(r = it.next()).done); const { cave, O } = r.value, id = (u, v, z) => [u, v, z], m = new THREE.Mesh(cave.geo(id, id), (this.tMat ||= caveMaterialFor([1, 0]))); m.material = this.tMat.clone(); m.material.onBeforeCompile = this.tMat.onBeforeCompile; m.material.customProgramCacheKey = this.tMat.customProgramCacheKey; m.position.set(O[0], O[2], -O[1]); this.put(m); this.tun.set(todo[0], m); } }
  /** 열차를 그린 뒤: 차 안은 처음 탈 때 만들어지므로 새로 생긴 것도 땅 밑의 층에 넣는다 */
  draw(t, dt) { const p = this.sim.player; this.view.update(t, p.x, p.y, 1, this.ride, dt); this.view.group.traverse(o => { if (!(o.layers.mask & (1 << SUB_LAYER))) o.layers.set(SUB_LAYER); }); }
  /** 사람(sub/folk.js). 거리의 행인 대신 이것을 그린다 */
  people(dt, clock) { const p = this.sim.player; if (!this.folk) return null; let q = null, b = 1e9; for (const z of this.st.values()) { if (this.rowAt && z.st.l !== this.rowAt[0]) continue; const d = hyp(z.st.c[0] - p.x, z.st.c[1] - p.y); if (d < b) { b = d; q = z; } } this.folk.set(b < 260 ? q : null, clock); return this.folk.step(dt, this.sim.now, clock, [p.x, p.y], this.sim.groundY); }
  /** 글판의 밝기(그림 재질이라 따로 곱한다) */
  gain(v) { if (this.g9 === v) return; this.g9 = v; for (const q of this.st.values()) q.b?.material.color.setScalar(v); }
  /** 열차 겉이 받는 빛: 승강장 곁이면 밝고 굴 속이면 어둡다 */
  light() { const p = this.sim.player; let d = 1e9; for (const q of this.st.values()) { const x = p.x - q.st.c[0], y = p.y - q.st.c[1]; d = Math.min(d, hyp(Math.max(0, Math.abs(x * q.st.u[0] + y * q.st.u[1]) - SUB.half), x * q.st.n[0] + y * q.st.n[1])); } return 0.12 + 0.46 * clamp(1 - (d - 8) / 22); }
  /** 도시가 지어 둘 자리: 열차를 타고 있으면 다음에 설 역 */
  ahead() { const o = this.ride.on; if (!o) return null; const q = this.trains.state(o.L, o.pr, o.j, this.sim.now); let b = null; for (const z of this.S.stops(o.i)) { const d = (z.s - q.c) * q.dir; if (d > -40 && (!b || d < b.d)) b = { d, z }; } return b ? [b.z.x, b.z.y] : null; }
}
