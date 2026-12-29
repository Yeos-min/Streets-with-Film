// 움직임(2026-12-12, 예오스: 시험을 빠르게): 나·차·행인이 움직이는 부분을 그리기와 떼어 한곳에 모았다.
// main.js가 이것을 만들어 쓰고(그리기만 main.js에 남는다), 화면 없는 시험(prototype/tools/headless.mjs)도 같은 코드를 쓴다.
// 그래서 시험에서 통과한 움직임은 화면에서도 같은 코드로 돈다. 여기에는 three.js·DOM을 쓰는 것을 넣지 않는다(자동 걷기의 버튼은 autowalk.js가 스스로 만든다).
// 순서를 바꾸면 같은 씨앗이어도 다른 장면이 나온다: 차(90초 먼저 돌림) → 행인 → 발밑 높이.
import { CityTraffic } from './cars/citytraffic.js';
import { WorldTraffic } from './cars/worldtraffic.js';
import { signalAt } from './cars/cars.js';
import { gateAt } from './cars/trains.js';
import { Crowd } from './people/walkers.js';
import { cityRoutes, setRoutes } from './people/citypeople.js';
import { Gait } from './player/gait.js';
import { Ride } from './player/ride.js';
import { BikePlanner, AutoWalk, NetPlanner } from './player/autowalk.js';
import { mainV } from './city/city.js';
import { RareGuide, marketsNear } from './player/rareguide.js';
import { folkAt, carsAt, busAt } from './life.js'; import { BUS } from './cars/busplan.js';
import { nowOpen } from './life.js';

// 「자전거 하차」(2026-12-14, 예오스: 계단 앞에서 내려 자전거를 끌고 걸어 오르내린 뒤 끝에서 다시 탄다. 직접 탈 때도 자동으로 내린다).
//   off: 첫 단(끝 단)까지 이만큼 남으면 내린다(m). on: 계단을 다 지나 이만큼 벗어나면 다시 탄다. v·dec: 내릴 자리에 v(m/s)로 닿게 미리 dec(m/s²)로 줄인다. 수치는 Claude가 정했다
const NOWORLD = { segs: [], colliders: [] };
/** 지하철 출입구의 벽을 행인이 비켜 가게: 서 있는 차처럼 원 셋짜리 셋을 보도 안쪽 벽을 따라 놓는다(people/walkers.js 「선 차 비켜 걷기」) */
function entryWalls(S, x, y) { if (!S) return null; const o = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const e of S.entries(Math.floor(x / 200) + i, Math.floor(y / 200) + j)) for (const s of [0.9, 3.9, 6.9]) { const t = e.w / 2 - 0.9; o.push({ x: e.p[0] + e.d[0] * s + e.o[0] * t, y: e.p[1] + e.d[1] * s + e.o[1] * t, h: Math.atan2(e.d[1], e.d[0]), v: 0, ent: true }); } return o; }
export const STAIR_BIKE = { off: 1.0, on: 2.0, v: 1.4, dec: 2.2 };
export class Sim {
  /** city: CityWorld(이미 init 했다). player = { x, y, yaw, h, up? }. carSeed·crowdSeed·people: 주소의 ?cars ?crowd ?people */
  constructor({ city, cityGen, player, seed, carSeed = 5, crowdSeed = 3, people = 72, step = 1, fov = 62 }) {
    Object.assign(this, { city, cityGen, player, seed });
    this.rare = new RareGuide({ rare: (x, y, R) => cityGen.rare?.(x, y, R) || marketsNear(this.city, x, y, R) }); // 「희귀 장소」 자동 산책의 끌림과 다녀온 곳(player/rareguide.js)
    this.W = { lights: [], lamps: [], segs: [], colliders: [] }; // 지금 있는 불빛, 부딪히는 벽·기둥
    this.syncWorld();
    // ── 차: 시뮬레이션을 90초 먼저 돌려서 처음부터 거리에 차가 있게 한다(같은 시드면 같은 장면) ──
    const traffic = this.traffic = new (cityGen.world ? WorldTraffic : CityTraffic)(cityGen, carSeed, () => [player.x, player.y], (x, y) => city.G(x, y));
    traffic.setStops?.(city.ds); traffic.advance(90, 0.1);
    // ── 행인: 블록마다 한 번 만든 길(citypeople.js)에서 내 둘레 것을 고른다 ──
    this.routeAt = [1e9, 1e9];
    const routes = this.routes = cityRoutes(city, player.x, player.y);
    const crowd = this.crowd = !routes.length ? { ps: [], routes, player: null, umbP: 1, reset() {}, advance() {} } : new Crowd(routes, crowdSeed, people); // 「행인 밀도」(2026-12-11, 예오스: 예전 1자 거리만큼) 72명
    crowd.player = [player.x, player.y]; crowd.reset(); // 처음 자리에 행인이 겹쳐 나오지 않게
    crowd.ground = (x, y, z) => city.groundAt(x, y, z); crowd.cars = () => this.still || traffic.cars; traffic.people = () => crowd.ps; // 「골목 차」 행인은 차를 비키고, 차는 행인 앞에서 선다
    // 「보도 단차」 발밑 높이: 보도에 올라서면 15cm 올라간다(한 걸음에 걸쳐 부드럽게)
    this.groundY = this.ground(player.x, player.y);
    this.gait = new Gait({ collide: (x, y, r) => this.collide(x, y, r), inside: () => true, step, fov }); // 걸을 수 있는 곳: 도시는 벽·기둥(collide)만 막는다
    this.autowalk = null; this.walkPlanner = null; this.bikePlanner = null;
    this.hasBike = false; this.push = false; this.stairLog = { off: 0, on: 0, pass: 0 }; this.stairFrom = null; // stairLog: 내린 횟수, 다시 탄 횟수, 그 가운데 계단을 끝까지 지난 횟수(내린 쪽의 반대쪽에서 탔다). hasBike: 자전거를 갖고 있다(타는 중이거나 끄는 중). push: 계단길이라 내려서 끄는 중(걷기와 같은 움직임). gait.bike는 타는 중일 때만 true
  }
  /** 열차의 시각: 차는 1/30초씩 끊어 움직이지만 열차는 매 프레임 이어서 움직인다(그리는 것과 타는 것이 같은 값을 쓴다) */
  get now() { return this.traffic.t + this.traffic.acc; }
  /** 열차(cars/trains.js)를 이어 준다: 선 열차의 문으로 타고 내린다(player/ride.js). 타고 있는 동안 차는 나를 사람으로 보지 않는다 */
  setTrains(T) { this.trains = T; this.ride = new Ride(T, this.player, this.gait); this.ride.onChange = on => { this.traffic.flying = on; this.onRide?.(on); }; }
  /** 시각마다 다른 행인과 차의 수(life.js, 2026-12-28). 모자라면 하나씩 나오고, 넘치면 줄 때까지 새로 안 나온다. jump: 시각을 건너뛰었으면 넘치는 것을 먼 것부터 바로 지운다 */
  life(h, jump = false) { const c = this.crowd, T = this.traffic, o = T.o, x = this.player.x, y = this.player.y; this.n0 ||= [c.n || 0, o.nCars, o.nAlley]; c.n = Math.round(this.n0[0] * folkAt(h)); o.nCars = Math.max(2, Math.round(this.n0[1] * carsAt(h))); o.nAlley = Math.round(this.n0[2] * carsAt(h)); o.bus = busAt(h); if (!jump) return; if (!o.bus) for (const q of T.cars) if (q.kind === 'bus') q.gone = true;
    const far = L => [...L].sort((a, b) => Math.hypot(b.x - x, b.y - y) - Math.hypot(a.x - x, a.y - y)); for (const p of far(c.ps).slice(0, Math.max(0, c.ps.length - c.n))) c.ps.splice(c.ps.indexOf(p), 1); for (const q of far(T.cars.filter(q => !q.ride)).slice(0, Math.max(0, T.cars.length - o.nCars))) q.gone = true; }
  /** 구획이 바뀌면 부딪히는 것·불빛을 다시 받는다 */
  syncWorld() { const c = this.city; Object.assign(this.W, { lights: c.lights, lamps: c.lamps, segs: c.segs, colliders: c.colliders }); if (c.ds) this.traffic?.setStops?.(c.ds); /* 버스 정류장(cars/worldtraffic.js) */ }
  /** yRef: 「육교」 내 발 높이(다리 위에 있는지 밑에 있는지) */
  ground(x, y, yRef) { const hf = this.home?.floor(x, y); if (hf != null) return hf; /* 우리 집 현관(home.js) */ if (yRef !== undefined && this.sub && !this.hasBike) { const h = this.sub.floor(x, y, yRef); if (h !== null) return h; } /* 지하철역의 계단·콘코스·승강장(sub/world.js) */ return this.city.groundAt(x, y, yRef); }
  /** 발밑 높이를 따라간다. dt < 0이면 바로 맞춘다. player.up: 캡처에서 다리 위에 세울 때 */
  liftY(dt) { const f0 = this.ride?.floor(); if (f0 != null) { this.onDeck = true; return (this.groundY = f0); } /* 열차 안(player/ride.js) */ const p = this.player, g = this.ground(p.x, p.y, p.up ? 1e9 : this.groundY), fl = this.city.floorAt?.(p.x, p.y, this.groundY); this.onDeck = fl != null && fl - this.ground(p.x, p.y) > 1.5; /* 역의 계단·승강장 위: 밑에 있는 가게·담의 벽은 나를 막지 않는다 */ this.groundY = dt < 0 ? g : this.groundY + (g - this.groundY) * Math.min(1, dt * 10); if (this.sub) this.deep = this.groundY < this.city.groundAt(p.x, p.y) - 1.5; /* 땅 밑: 거리의 벽·기둥·차는 나를 막지 않는다 */ return this.groundY; }
  collide(x, y, r) {
    const rd = this.ride?.collide(x, y, r) || this.home?.collide(x, y, r); if (rd) return rd;
    const W = this.deep ? NOWORLD : this.W, groundY = this.groundY, bike = this.gait.bike, SG = this.sub && this.sub.segs.length ? [W.segs, this.sub.segs] : [W.segs];
    for (let it = 0; it < 3; it++) {
      for (const L of SG) for (const sg of L) {
        const p = sg[0], qq = sg[1];
        if ((x < p[0] - r && x < qq[0] - r) || (x > p[0] + r && x > qq[0] + r) || (y < p[1] - r && y < qq[1] - r) || (y > p[1] + r && y > qq[1] + r)) continue; // 닿을 수 없이 먼 벽은 건너뛴다(결과는 같다. 2026-12-12 시험을 빠르게 하려고 넣었다)
        if (this.onDeck && !sg[2]) continue;
        if (sg[2] && (groundY < sg[2][0] || groundY > sg[2][1])) continue; if (sg[4] && !nowOpen(sg[4])) continue; /* 닫으면 치우는 것(시장의 옷걸이·꽃 양동이. lots/stalls.js) */ if (sg[3] === 'bike' && !bike) continue; // 'bike': 자전거일 때만 막는 벽 // 「육교」 발 높이가 그 범위일 때만 막는 벽
        const dx = qq[0] - p[0], dy = qq[1] - p[1], l2 = dx * dx + dy * dy || 1e-9;
        const t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (y - p[1]) * dy) / l2)), px = p[0] + dx * t, py = p[1] + dy * t, d = Math.hypot(x - px, y - py);
        if (d < r && d > 1e-6) { x = px + ((x - px) / d) * r; y = py + ((y - py) / d) * r; }
      }
      for (const [cx, cy, cr, lo, hi] of W.colliders) { if (this.onDeck && lo === undefined) continue; const m = cr + r; if (x - cx > m || cx - x > m || y - cy > m || cy - y > m) continue; if (lo !== undefined && (groundY < lo || groundY > hi)) continue; const d = Math.hypot(x - cx, y - cy); if (d < m && d > 1e-6) { x = cx + ((x - cx) / d) * m; y = cy + ((y - cy) / d) * m; } }
      if (!this.deep) for (const c of this.traffic.cars) { // 「골목 차」 차는 뚫고 지나갈 수 없다(차 길이를 따라 원 셋, 반지름 0.9m)
        const e9 = c.ex || 0; if (Math.abs(c.x - x) > 5 + e9 || Math.abs(c.y - y) > 5 + e9 || Math.abs((c.z || 0) - groundY) > 2.4) continue; const ux = Math.cos(c.h), uy = Math.sin(c.h);
        if (c.kind === 'bus') { const a = (x - c.x) * ux + (y - c.y) * uy, b = (y - c.y) * ux - (x - c.x) * uy, A = BUS.half + 0.03 + r, W9 = BUS.w + 0.02 + r; if (Math.abs(a) < A && Math.abs(b) < W9) { const p = A - Math.abs(a), q = W9 - Math.abs(b); if (q < p) { const s = b < 0 ? -q : q; x -= uy * s; y += ux * s; } else { const s = a < 0 ? -p : p; x += ux * s; y += uy * s; } } continue; } // 버스는 네모로
        for (const k of c.ex ? [-1.45 - c.ex, -0.72, 0.72, 1.45 + c.ex] : [-1.45, 0, 1.45]) { const cx = c.x + ux * k, cy = c.y + uy * k, d = Math.hypot(x - cx, y - cy), m = 0.9 + r; if (d < m && d > 1e-6) { x = cx + ((x - cx) / d) * m; y = cy + ((y - cy) / d) * m; } }
      }
    }
    return [x, y];
  }
  /** 「자동 걷기」(autowalk.js)와 「자동 자전거」의 길 고르기를 만든다. keysUsed(): 걷기 키나 조이스틱을 쓰는 중인가 */
  makeAuto({ keysUsed }) {
    const { city, player, traffic, W, seed } = this, gait = this.gait;
    const autowalk = this.autowalk = new AutoWalk({ pushing: () => this.push, planner: new NetPlanner({ netAt: (x, y) => city.netAt(x, y), signal: () => signalAt(traffic.t), mainV, traffic, lights: () => W.lights, yaw: () => player.yaw, bridges: () => city.bridgesAt(player.x, player.y), guide: () => this.rare, seed, world: !!city.gen.world }), keysUsed });
    this.walkPlanner = autowalk.planner;
    this.bikePlanner = new BikePlanner({ netAt: (x, y) => city.netAt(x, y), signal: () => signalAt(traffic.t), mainV, traffic, yaw: () => player.yaw, speed: () => gait.v || 0, guide: () => this.rare, seed, world: !!city.gen.world });
    const set0 = autowalk.set.bind(autowalk); autowalk.set = v => { autowalk.planner = this.hasBike ? this.bikePlanner : this.walkPlanner; set0(v); };
    // 건널목(2026-12-24): 울리는 동안 경보기 앞에서 기다린다(자동 걷기·자동 자전거)
    const in0 = autowalk.input.bind(autowalk); autowalk.input = (p, dt) => { const r = in0(p, dt), T = traffic.trains; if (!r || !T || !(r.f > 0 || r.vt > 0)) return r; const ux = -Math.sin(r.yaw), uy = Math.cos(r.yaw); for (const g of T.gates(p.x, p.y)) { const dx = g.x - p.x, dy = g.y - p.y; if (Math.abs(dx) > 40 || Math.abs(dy) > 40) continue; const al = dx * ux + dy * uy, A = gateAt(g.half), bk = r.vt !== undefined; if (Math.abs(dx * uy - dy * ux) > g.w / 2 + 2.5 || al < A - 1.2 || al > A + (bk ? 14 : 1.1)) continue; if (T.gate(g.i, g.s, traffic.t).on) { autowalk.jam = autowalk.bjam = 0; if (al < A + 2.5) autowalk.waiting = true; if (!bk) return { ...r, f: 0 }; /* 자전거는 속도 한도(vt)로 선다: 전에는 f만 0으로 해서 울리는 건널목을 그대로 지났다(시험 /tmp/xa) */ const vt = Math.min(r.vt, Math.sqrt(3.2 * Math.max(0, al - A - 0.5))); return { ...r, vt, f: vt > (gait.v || 0) - 0.3 && vt > 0.05 ? 1 : 0 }; } } return r; };
    return autowalk;
  }
  /** 「자전거」 타고 내린다. 육교 위에서는 못 탄다(Claude가 정했다). 자동을 켠 채 타고 내리면 그 자리에서 길을 다시 잡는다. 바뀌었으면 true.
   *  「자전거 하차」 계단길 위에서 타면 끄는 것으로 시작한다. 끄는 중에 내리면(v = false) 자전거를 놓는다 */
  setBike(v) {
    const p = this.player, a = this.autowalk; if (v && Math.abs(this.groundY - this.ground(p.x, p.y)) > 1) return false;
    const z = v ? this.stairAt(p.x, p.y) : null, push = !!z && z.d < STAIR_BIKE.off;
    this.hasBike = v; this.push = v && push; this.gait.bike = v && !push; this.gait.push = this.push;
    if (a?.on) { a.planner = v ? this.bikePlanner : this.walkPlanner; a.planner.reset(); a.fresh = true; }
    return true;
  }
  /** 「자전거 하차」 (x, y)가 계단길 위(길 폭 안)면 { e, d: 계단(첫 단~끝 단)까지 길을 따라 남은 거리(계단 구간 안이면 0), dir: 계단 쪽이 e.d 방향이면 1·반대면 -1·안이면 0 }, 아니면 null */
  stairAt(x, y) {
    const net = this.city.netAt(x, y); if (!net) return null;
    const L = net.stairE || (net.stairE = net.real.filter(e => e.stair && e.fl && e.fl.length));
    for (const e of L) {
      const px = x - e.a.p[0], py = y - e.a.p[1], t = px * e.d[0] + py * e.d[1]; if (t < -1 || t > e.L + 1 || Math.abs(px * e.n[0] + py * e.n[1]) > e.C.carr + 0.4) continue;
      const s0 = e.fl[0].s0, s1 = e.fl[e.fl.length - 1].s1; return { e, d: t < s0 ? s0 - t : t > s1 ? t - s1 : 0, dir: t < s0 ? 1 : t > s1 ? -1 : 0 };
    }
    return null;
  }
  /** 「행인 자리」 행인 길을 내 둘레로 다시 고른다(멀어진 사람은 지우고 바로 채운다) */
  refreshRoutes() { const p = this.player, crowd = this.crowd; this.ents = entryWalls(this.cityGen.sub, p.x, p.y); if (!crowd.pickRoute) return; setRoutes(crowd, cityRoutes(this.city, p.x, p.y), p.x, p.y, p.yaw); this.routeAt[0] = p.x; this.routeAt[1] = p.y; }
  /** 멀리 옮겼을 때(캡처·시험) 차·행인을 다시 깐다. 다시 깔았으면 true */
  jump() {
    const p = this.player, traffic = this.traffic, crowd = this.crowd; if (Math.hypot(p.x - traffic.at[0], p.y - traffic.at[1]) <= 150) return false;
    traffic.fill();
    if (crowd.pickRoute) { crowd.routes = cityRoutes(this.city, p.x, p.y); crowd.wsum = crowd.routes.reduce((a, r) => a + (r.w ?? r.L), 0); crowd.player = [p.x, p.y]; crowd.reset(); }
    return true;
  }
  /** 「육교」 행인에게 내 자리와 높이를 알린다(다리 위·아래의 사람은 서로 비키지 않는다) */
  tellCrowd() { const p = this.player, crowd = this.crowd; crowd.player = [p.x, p.y]; crowd.playerY = this.groundY; crowd.playerLift = this.riding || this.ride?.on || this.deep ? 5 /* 차 안: 행인이 나를 보고 비키지 않는다(cars/cab.js) */ : this.groundY - this.ground(p.x, p.y); this.traffic.meUp = this.riding ? 0 : this.deep ? 5 : this.groundY - this.ground(p.x, p.y); }
  /** 나: 입력 inp = { f, s, run, yaw }대로 한 프레임 움직인다. 발밑 높이(liftY)는 부르는 쪽이 이어서 맞춘다 */
  move(dt, inp) {
    const gait = this.gait, p = this.player;
    if (gait.bike) { const m = Math.hypot(gait.vx, gait.vy) > 0.3, hx = m ? gait.mdx : -Math.sin(p.yaw), hy = m ? gait.mdy : Math.cos(p.yaw); gait.grade = (this.ground(p.x + hx * 0.8, p.y + hy * 0.8) - this.ground(p.x - hx * 0.8, p.y - hy * 0.8)) / 1.6; } // 「자전거」 가는 쪽 땅의 경사(오르막 +)
    if (this.hasBike) { // 「자전거 하차」 계단 앞에서 줄이고 내린다. 끄는 동안은 걷기(뛰지 않는다). 다 지나면 다시 탄다
      const z = this.stairAt(p.x, p.y), SB = STAIR_BIKE;
      if (gait.bike) {
        if (z && z.d < SB.off) { gait.bike = false; this.push = gait.push = true; this.stairLog.off++; this.stairFrom = [p.x, p.y, z.e.fl[z.e.fl.length - 1].s1 - z.e.fl[0].s0]; }
        else if (z && z.dir && (gait.mdx * z.e.d[0] + gait.mdy * z.e.d[1]) * z.dir > 0.5) inp = { ...inp, vcap: Math.sqrt(SB.v * SB.v + 2 * SB.dec * (z.d - SB.off)) };
      } else if (this.push && (!z || z.d > SB.on)) { gait.bike = true; this.push = gait.push = false; this.stairLog.on++; const f0 = this.stairFrom; if (f0 && Math.hypot(p.x - f0[0], p.y - f0[1]) > f0[2]) this.stairLog.pass++; this.stairFrom = null; } // pass: 내린 자리에서 계단 길이보다 멀리 와서 탔다 = 끝까지 지났다
      if (this.push) inp = { ...inp, run: false, vt: undefined };
    }
    const R = this.ride && !this.riding && (this.ride.on || !this.hasBike) ? this.ride : null; if (R) { if (R.on?.lying && R.on.lie > 0.4 && Math.hypot(inp.f || 0, inp.s || 0) > 0.1) R.on.lying = false; /* 움직이려 하면 일어난다 */ R.z = this.groundY; R.carry(this.now + dt); }
    gait.frame(dt, () => inp, p); if (R) R.settle();
    this.rare.tick(dt, p.x, p.y);
  }
  /** 차: 걸어서 30m 움직일 때마다 행인 길을 다시 고른 뒤 차를 움직인다 */
  cars(dt) {
    const p = this.player, gait = this.gait;
    if (Math.hypot(p.x - this.routeAt[0], p.y - this.routeAt[1]) > 30) this.refreshRoutes();
    this.traffic.rider = gait.bike ? [gait.mdx, gait.mdy] : null; // 「자전거」 차가 자전거를 탄 나를 본다(차로 안이면 따라오고, 길어깨면 지나간다)
    this.traffic.advance(dt);
  }
  people(dt) { const E = this.ents; if (E && E.length) { const A = (this.still ||= []); A.length = 0; for (const c of this.traffic.cars) A.push(c); for (const c of E) A.push(c); } else this.still = null; this.crowd.advance(dt); this.tellCrowd(); }
  /** 화면 없는 시험이 쓰는 한 프레임: main.js의 tick과 같은 순서(나 → 발밑 높이 → 차 → 행인). 구획 만들기(city.frame·settle)는 부르는 쪽이 한다 */
  step(dt, inp) { this.move(dt, inp); this.liftY(dt); this.cars(dt); this.people(dt); }
}
