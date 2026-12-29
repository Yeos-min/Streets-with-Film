// 자동 걷기(2026-12-11, 예오스: 자동으로 계속 걷는다. 지금은 일자로 계속 걷지만 신호등에서는 멈춘다. 나중에는 양옆 골목으로도 길을 만든다).
// - 컴퓨터 G, 폰은 위 막대의 '자동'. 걷기 키(WASD·화살표 앞뒤)나 조이스틱을 쓰면 꺼진다. 둘러보기(마우스·화면 끌기)는 걸으면서 그대로 된다.
// - 걷는 방향과 보는 방향은 따로다(gait.js가 받는 yaw는 걷는 방향, 카메라는 player.yaw).
// - 길 고르기는 planner가 한다(걷기 NetPlanner, 자전거 BikePlanner). 예전 일자 거리의 StraightPlanner는 2026-12-12에 지웠다.
//   planner.leg(x, y) → { to: [x, y] 다음에 향할 점, stop: null 또는 { at: [x, y] 멈출 자리(건널목 앞), dir: [x, y] 걷는 방향, ok() 건너도 되면 true } }

import { RARE_W } from './rareguide.js';
import { mktOff } from '../people/routes.js';
import { sigMain } from '../roads/roadnet.js';
const JAM = { t: 1.5, r: 1.6, go: 2.5 };
// 2026-12-15 예오스(가): 자동 자전거가 막혀서 1초 넘게 못 가면 비켜났다가 다시 방향을 잡는다(걷기의 JAM과 같은 틀). 자전거는 뒤로 못 가서(gait.js: 앞으로만)
//   물러나는 대신 BJAM.ang만큼 옆으로 틀어 BJAM.go초 동안 BJAM.v(m/s)로 빠져나온다. 먼저 오른쪽(차도 쪽: 자전거는 왼쪽 끝을 달려 막는 것은 대개 왼쪽 보도의 기둥이다),
//   다음 길 점이 왼쪽으로 0.3m 넘게 있으면 왼쪽. 잇달아 막히면 번갈아. 수치는 Claude가 정했다
const BJAM = { t: 1.0, go: 1.5, ang: 1.75, v: 1.5 }; // 2026-12-14 Claude: 차 몸에 막혀 못 움직인 시간(초), 차 몸(원 가운데)과의 거리(m), 차 뒤로 돌아 걷는 시간(초)
export class AutoWalk {
  constructor({ planner, keysUsed, pushing }) {
    this.planner = planner; this.keysUsed = keysUsed; this.pushing = pushing || (() => false); this.on = false; this.waiting = false; this.yaw = 0;
    addEventListener('keydown', e => { if (e.code === 'KeyG' && !document.body.classList.contains('in-cab') && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) this.set(!this.on); });
    const bar = document.getElementById('tbar');
    if (bar) { const b = this.b = document.createElement('button'); b.type = 'button'; b.textContent = '자동'; b.setAttribute('aria-pressed', false); b.onclick = () => this.set(!this.on); bar.prepend(b); }
  }
  aheadYaw(player, want) { const p = this.planner.ahead?.(player.x, player.y, 9); return p ? Math.atan2(-(p[0] - player.x), p[1] - player.y) : want; }
  set(v) { this.on = v; this.waiting = false; this.fresh = true; if (v) this.planner.reset?.(); this.b?.setAttribute('aria-pressed', v); }
  /** 매 프레임: 걷기 입력을 만든다. 사람이 걷기 키를 쓰면 꺼진다. 켜져 있지 않으면 null */
  input(player, dt = 1 / 60) {
    if (!this.on) return null;
    if (this.keysUsed()) { this.set(false); return null; }
    if (this.planner.bike) return this.pushing() ? this.pushInput(player, dt) : this.bikeInput(player, dt);
    const { to, stop } = this.planner.leg(player.x, player.y);
    let f = 1;
    this.waiting = false;
    // 2026-12-14 고침(simtest 자동 걷기(급경사)에서 큰길을 건너다 410초 끼인 것): 건너는 중에 달려오던 차가 늦게 서서 차 옆구리(앞 절반)가 내 앞을 막았다.
    //   나는 차 몸으로 걸어 들어가 멈춰 있고(sim.js collide), 차는 제 앞의 나를 기다려 둘 다 영영 서 있었다.
    //   걸으려는데 JAM.t초 넘게 못 움직이고 차 몸이 JAM.r(m) 안이면, JAM.go초 동안 차 뒤쪽으로(차 옆에서 조금 떨어져) 돌아 걷는다. 수치는 Claude가 정했다
    const moved = this.lx === undefined ? 1 : Math.hypot(player.x - this.lx, player.y - this.ly); this.lx = player.x; this.ly = player.y;
    if (this.esc > 0) { this.esc -= dt; this.yaw = this.escYaw; return { f: 1, s: 0, run: false, yaw: this.yaw }; }
    this.jam = moved < 0.1 * dt ? (this.jam || 0) + dt : 0;
    if (this.jam > JAM.t && this.planner.traffic) {
      let best = null, bd = JAM.r;
      for (const c of this.planner.traffic.cars) { if (Math.abs(c.x - player.x) > 6 + (c.ks ? c.ex : 0) || Math.abs(c.y - player.y) > 6 + (c.ks ? c.ex : 0)) continue; const ux = Math.cos(c.h), uy = Math.sin(c.h); for (const k of c.ks || [-1.45 - (c.ex || 0), 0, 1.45 + (c.ex || 0)]) { const d = Math.hypot(player.x - c.x - ux * k, player.y - c.y - uy * k); if (d < bd) { bd = d; best = c; } } }
      if (best) {
        const ux = Math.cos(best.h), uy = Math.sin(best.h), rx = player.x - best.x, ry = player.y - best.y, l = -rx * uy + ry * ux, side = l >= 0 ? 1 : -1;
        const ex = -ux * 0.85 + -uy * side * 0.5, ey = -uy * 0.85 + ux * side * 0.5; // 차 뒤쪽(-u)으로, 내가 있는 옆(바깥)으로 조금
        this.escYaw = Math.atan2(-ex, ey); this.esc = JAM.go; this.jam = 0; this.yaw = this.escYaw; return { f: 1, s: 0, run: false, yaw: this.yaw };
      }
    }
    if (stop) {
      const d = (stop.at[0] - player.x) * stop.dir[0] + (stop.at[1] - player.y) * stop.dir[1]; // 멈출 자리까지 남은 거리(지나쳤으면 음수)
      if (d > -0.3 && d < 0.55 && !stop.ok()) { f = 0; this.waiting = true; }
    }
    const dx = to[0] - player.x, dy = to[1] - player.y;
    if (Math.hypot(dx, dy) > 1e-3) {
      const want = Math.atan2(-dx, dy);
      const wrap = a => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
      if (!this.planner.turns || this.fresh) { this.yaw = want; this.look = this.planner.turns ? this.aheadYaw(player, want) : want; } // 곧은 길(무한 거리)이나 막 켰을 때: 바로 그 방향
      else {
        // 「도시」(2026-12-11 고침, 예오스: 건널목마다 좌우를 두리번거린다) 걷는 방향과 보는 방향을 나눴다.
        // 걷는 방향은 다음 점을 바로 본다(1초에 230도까지 돌린다). 보는 방향은 길을 따라 9m 앞의 점을 천천히 따라간다.
        // 그래서 건널목 앞에서 옆으로 몇 걸음 비켜 서는 것은 고개가 따라가지 않고, 모퉁이를 도는 것만 고개가 돈다. 둘러본 각도는 그대로 남는다.
        const d = wrap(want - this.yaw); this.yaw += Math.sign(d) * Math.min(Math.abs(d), 4 * dt);
        if (Math.abs(d) > 1.2) f *= 0.5; // 크게 꺾는 동안은 천천히
        const lt = this.aheadYaw(player, want), e = wrap(lt - this.look), step = Math.sign(e) * Math.min(Math.abs(e) * Math.min(1, 2.2 * dt), 1.1 * dt);
        this.look += step; player.yaw += step;
      }
      this.fresh = false;
    }
    return { f, s: 0, run: false, yaw: this.yaw };
  }
  /** 「자전거 하차」(2026-12-14) 자전거를 끄는 동안: 자전거 길(BikePlanner)의 점을 걸어서 따라간다. 닫힌 문(큰길 앞) 앞에서는 선다. 다시 타면 bikeInput이 이어받는다 */
  pushInput(player, dt) {
    const P = this.planner, x = player.x, y = player.y, wrap = a => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
    if (this.fresh) { this.yaw = this.look = player.yaw; this.fresh = false; this.nudge = 0; }
    const w = P.leg(x, y); this.waiting = false;
    if (!w) return { f: 0, s: 0, run: false, yaw: this.yaw };
    let f = 1; const g = w.gate;
    if (g && !g.done && !P.open(g) && Math.hypot(w.to[0] - x, w.to[1] - y) < 1.2) { f = 0; this.waiting = true; }
    const tg = P.ahead(x, y, 2.2) || w.to, dx = tg[0] - x, dy = tg[1] - y;
    if (Math.hypot(dx, dy) > 0.3) { const d = wrap(Math.atan2(-dx, dy) - this.yaw); this.yaw += Math.sign(d) * Math.min(Math.abs(d), 3 * dt); if (Math.abs(d) > 1.2) f *= 0.5; }
    const e = wrap(this.yaw - this.look), step = Math.sign(e) * Math.min(Math.abs(e) * Math.min(1, 3 * dt), 1.6 * dt); this.look += step; player.yaw += step;
    return { f, s: 0, run: false, yaw: this.yaw };
  }
  /** 「자동 자전거」(2026-12-12) 길(BikePlanner)을 따라 달린다. 돌려주는 vt(목표 속도)는 gait.js가 따라간다.
   *  속도: 앞의 멈출 자리(빨간불·노란불, 큰길 앞 일시정지, 2단계 우회전의 기다리는 자리)까지 편하게 설 수 있게 줄이고(감속 1.7m/s²), 꺾는 점과 좁은 길 교차점은 서행, 앞차는 따라간다.
   *  노란불: 편하게 설 수 없을 만큼 가까우면 지나간다. 방향: 속도에 따라 2.2~6m 앞의 길 위 점을 본다(1초에 160도까지). 보는 방향은 가는 방향을 따라간다(둘러본 각도는 남는다). 수치는 Claude가 정했다 */
  bikeInput(player, dt) {
    const P = this.planner, x = player.x, y = player.y, v = P.speed(), VM = 6.4 /* 한도. 평지에서는 그냥 밟는 힘으로 4.2m/s, 내리막에서는 굴러가다 6.4m/s에서 브레이크(gait.js) */, A = 1.7, wrap = a => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
    if (this.fresh) { this.yaw = this.look = player.yaw; this.fresh = false; this.nudge = 0; this.bjam = 0; this.besc = 0; this.bside = 0; }
    const w0 = P.leg(x, y); this.waiting = false;
    if (!w0) return { f: 0, s: 0, run: false, yaw: this.yaw, vt: 0 };
    const bmoved = this.blx === undefined ? 1 : Math.hypot(x - this.blx, y - this.bly); this.blx = x; this.bly = y;
    if (this.besc > 0) { this.besc -= dt; this.bjam = 0; const d = wrap(this.bescYaw - this.yaw); this.yaw += Math.sign(d) * Math.min(Math.abs(d), 4 * dt); return { f: 1, s: 0, run: false, yaw: this.yaw, vt: BJAM.v }; }
    let vt = Math.min(VM, w0.cap ?? VM), px = x, py = y, dist = 0; // cap: 그 점까지 가는 동안의 속도 한도(보도)
    for (let i = 0; i < P.q.length && dist < 45; i++) {
      const w = P.q[i], g = w.gate; dist += Math.hypot(w.to[0] - px, w.to[1] - py); px = w.to[0]; py = w.to[1];
      if (g && !g.done && !P.open(g)) {
        if (g.yellow && g.yellow() && !g.sawY) { g.sawY = true; if (dist < ((v * v) / (2 * A)) * 0.8) { g.done = true; P.count.yellow++; } } // 노란불로 바뀐 그 순간에 한 번만 정한다(서다가 뒤늦게 지나가지 않게)
        if (!g.done) { const d = Math.max(0, dist - 0.5); vt = Math.min(vt, d < 0.05 ? 0 : Math.sqrt(2 * A * d)); if (dist < 1.8 && v < 0.3) { this.waiting = true; if (g.must && !g.halted && v < 0.12 && (g.t = (g.t || 0) + dt) >= 0.5) { g.halted = true; P.count.halt++; } } break; } // 일시정지: 완전히 서서 0.5초
      }
      if (w.v !== undefined) vt = Math.min(vt, Math.sqrt(w.v * w.v + 2 * A * dist));
    }
    // 앞차: 내 앞 1.45m 폭 안의 차를 따라간다(2차로와 좁은 길에서는 차 옆으로 빠져나가지 않는다. 4차로에서는 차로 밖 왼쪽 끝이라 서 있는 차 옆을 지난다)
    const hx = -Math.sin(this.yaw), hy = Math.cos(this.yaw);
    // 2026-12-12 고침(예오스: 자동 자전거가 가끔 박혀서 못 나온다): 마주 오던 차가 꺾으려다(꺾는 길이 내 자리를 지난다) 나를 보고 서 있으면, 차는 나를 기다리고 나는 차를 기다려서 둘 다 영영 서 있었다.
    //   그런 차(거의 서 있고, 갈 길이 내 자리를 지나는 마주 오는 차, citytraffic.js의 hit)는 앞차로도 마주 오는 차로도 치지 않고 2m/s로 옆을 빠져나간다. 비키면 차가 마저 꺾는다
    let side = 0; const T = P.traffic, waitsMe = c => c.v < 0.5 && Math.cos(c.h) * hx + Math.sin(c.h) * hy < -0.3 && Math.hypot(c.x - x, c.y - y) < 9 && !!T.hit && T.hit(T.path(c), x, y, 1.15, c.lat) < Infinity;
    for (const c of P.traffic.cars) {
      if (Math.abs(c.x - x) > 30 || Math.abs(c.y - y) > 30) continue;
      if (waitsMe(c)) { vt = Math.min(vt, 2); if ((c.x - x) * -hy + (c.y - y) * hx < 0) side = 0.45; continue; } // 차가 내 오른쪽이면 왼쪽으로 틀어 차 몸을 비켜 간다
      const ux = Math.cos(c.h), uy = Math.sin(c.h); let gap = 1e9;
      const opp = ux * hx + uy * hy < -0.5; // 마주 오는 차는 이미 내 옆에 와 있는 부분(앞으로 1.4m 안)을 막는 것으로 치지 않는다(2026-12-12 고침: 서 있는 차 옆에 붙어 서서 못 빠져나갔다. 부딪힘은 sim.js의 collide가 막는다)
      for (const k of c.ks || [-1.5 - (c.ex || 0), 0, 1.5 + (c.ex || 0)]) { const rx = c.x + ux * k - x, ry = c.y + uy * k - y, f = rx * hx + ry * hy, l = -rx * hy + ry * hx; if (f > (opp ? 1.4 : 0) && Math.abs(l) < 1.45 + (c.wd || 0)) gap = Math.min(gap, f - 1.4); }
      if (gap < 25) { const cv = Math.max(0, c.v * (ux * hx + uy * hy)); vt = Math.min(vt, gap < 1.2 ? cv * 0.7 : Math.sqrt(cv * cv + 2 * A * (gap - 1.2))); }
    }
    // 좁은 길에서 마주 오는 차(내 옆 1.7m 안을 지나갈 차): 6m 앞에서 서고 가장자리로 0.5m 더 붙는다. 차가 기어서 지나간다(citytraffic.js)
    let onc = false;
    for (const c of P.traffic.cars) {
      const rx = c.x - x, ry = c.y - y, f = rx * hx + ry * hy, l = -rx * hy + ry * hx; if (!(f > 0 && f < 18 && Math.abs(l) < 1.7 && Math.cos(c.h) * hx + Math.sin(c.h) * hy < -0.5)) continue;
      if (waitsMe(c) || (c.v < 0.3 && c.blk === 0 && c.gap < 3 && Math.abs(l) > 1.3)) continue; // 나를 기다리는 차(위). 사람 때문에 서 있는 차 옆으로 빠져나갈 틈(차 몸 0.9m + 나)이 있으면 서지 않는다
      onc = true; vt = Math.min(vt, Math.sqrt(2 * A * Math.max(0, f - 2.3 - 6)));
    }
    if (onc) { if (this.nudge < 0.5) this.nudge += v * Math.sin(0.35) * dt; } else this.nudge = 0;
    // 방향
    const Ld = Math.max(2.2, Math.min(6, 1.2 + 0.7 * v)), tg = P.ahead(x, y, Ld) || w0.to, dx = tg[0] - x, dy = tg[1] - y;
    let want = null;
    if (this.waiting && w0.turn) want = Math.atan2(-w0.turn[0], w0.turn[1]); // 2단계 우회전: 기다리는 동안 갈 방향으로 돌아선다
    else if (Math.hypot(dx, dy) > 0.5 && !(w0.gate && !w0.gate.done && !P.open(w0.gate) && Math.hypot(w0.to[0] - x, w0.to[1] - y) < 1.2)) want = Math.atan2(-dx, dy);
    if (want !== null) { if (onc && this.nudge < 0.5 && v > 0.3) want += 0.35; want += side; const d = wrap(want - this.yaw); this.yaw += Math.sign(d) * Math.min(Math.abs(d), 2.8 * dt); if (Math.abs(d) > 0.7) vt = Math.min(vt, 2.2); }
    const e = wrap(this.yaw - this.look), step = Math.sign(e) * Math.min(Math.abs(e) * Math.min(1, 4 * dt), 2.0 * dt); this.look += step; player.yaw += step;
    // 막힘(위 BJAM): 가려는데(목표 속도 0.5m/s 넘고 기다리는 중이 아닌데) 1초 넘게 거의 못 움직였다
    this.bjam = vt > 0.5 && !this.waiting && bmoved < 0.1 * dt ? (this.bjam || 0) + dt : 0;
    if (this.bjam > BJAM.t) {
      const hx2 = -Math.sin(this.yaw), hy2 = Math.cos(this.yaw), lat = dx * -hy2 + dy * hx2; // 다음 점이 왼쪽이면 +
      const sd = this.bside ? -this.bside : lat > 0.3 ? 1 : -1; this.bside = sd; this.bfree = 0; this.besc = BJAM.go; this.bjam = 0; this.bescYaw = this.yaw + sd * BJAM.ang; P.count.jam = (P.count.jam || 0) + 1;
    } else if (bmoved > 0.5 * dt) { this.bfree = (this.bfree || 0) + dt; if (this.bfree > 3) this.bside = 0; } // 3초 넘게 잘 달리면 다음엔 다시 오른쪽부터
    return { f: vt > v - 0.3 && vt > 0.05 ? 1 : 0, s: 0, run: false, yaw: this.yaw, vt };
  }
}

// ── 「자동 자전거」의 길(2026-12-12. 예오스: 자동일 때는 법대로) ──
// 근거: 경찰청 自転車安全利用五則, 道路交通法 17조·18조·34조(자전거는 경차량. 차도의 왼쪽 끝. 좌회전은 왼쪽 끝을 따라, 우회전은 2단계).
// - 차도의 왼쪽 끝(연석에서 0.6m)으로 달린다. 보도로는 다니지 않는다(켤 때 보도에 있으면 가까운 건널목이나 모퉁이까지만 보도로 천천히 간다).
// - 신호 교차로: 차량 신호를 따른다. 초록이 아니면 정지선 앞에 선다(왼쪽으로 꺾을 때도).
// - 신호 없는 곳: 나보다 큰 길로 나가거나 건널 때는 2.2m/s로 줄여 들어가고 차가 오면 선다(2026-12-12 바꿈: 전에는 늘 완전히 섰다. 예오스: 신호 없는 골목에서 섰다 가는 게 이상하다). 같은 급의 좁은 길끼리는 4.5m/s 서행.
// - 왼쪽으로 꺾기: 왼쪽 끝을 따라 작게 돈다. 오른쪽으로 꺾기(2단계 우회전): 곧게 건너 건너편 왼쪽 모퉁이를 돌아간다. 신호 교차로에서는 그 모퉁이에 서서 돌아서고 옆 신호를 기다린다. 신호가 없으면 서지 않고 2m/s로 돈다(차가 오면 선다).
// - 신호 없는 곳에서는 4차로를 가로지르지 않는다(분리대). 4차로를 건너는 것은 신호 교차로에서만.
// - 길 고르기: 시드 난수. 곧게 1.0, 왼쪽 0.7, 오른쪽 0.4 × 길 등급(2차로 1.25, 4차로·6m 1.0, 골목 0.6) × 최근에 지난 길 0.2. 계단길과 육교로는 안 간다. 무게와 자리 수치는 Claude가 정했다(예오스 결정 아님).
const BKW = { S: 1.0, L: 0.7, R: 0.4 }, BCW = { A: 1.0, B: 1.25, C: 1.0, D: 0.6, S: 1.0 }; // S(계단길, 2026-12-14 자전거 하차): 0.6 → 1.0(Claude)
export class BikePlanner {
  /** netAt(x, y) → net, signal() → signalAt(t), mainV(k, m), traffic(cars, clear), yaw() → 내가 보는 방향, speed() → 지금 속도 */
  constructor(o) { Object.assign(this, o); this.turns = true; this.bike = true; this.rng = mulberry((o.seed || 1) * 7 + 3); this.reset(); }
  reset() { this.cur = null; this.q = []; this.seen = []; this.last = null; this.fromWalk = null; this.count = { S: 0, L: 0, R: 0, back: 0, must: 0, halt: 0, yellow: 0 }; }
  E(e) { const h = e.tag && e.tag.shop; if (h && h.mk && h.ped) return e.C.carr + e.C.walk - mktOff(h, e.C.carr, e.C.walk, 1); /* 시장: 좌판 앞 */ return e.cls === 'S' ? 0.85 : e.C.walk > 0 ? e.C.carr - 0.6 : e.C.carr - 1.0; } // 계단길(2026-12-14 자전거 하차): 가운데 난간의 왼쪽 0.85m(걷기 줄 0.62m보다 벽 쪽: 끄는 자전거가 내 오른쪽에 서서 난간과 겹치지 않게) // 길 가운데선에서 왼쪽으로: 연석에서 0.6m. 보도 없는 길은 가장자리에서 1.0m(가장자리 안쪽 0.25m에 전봇대가 선다)
  far(h) { return h.end === 0 ? h.e.b : h.e.a; }
  pt(h, t, o) { return [h.node.p[0] + h.d[0] * t + h.n[0] * o, h.node.p[1] + h.d[1] * t + h.n[1] * o]; }
  meet(ha, oa, hb, ob) { const den = ha.d[0] * hb.d[1] - ha.d[1] * hb.d[0], p = this.pt(ha, 0, oa), q = this.pt(hb, 0, ob); if (Math.abs(den) < 0.2) return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; const t = ((q[0] - p[0]) * hb.d[1] - (q[1] - p[1]) * hb.d[0]) / den; return [p[0] + ha.d[0] * t, p[1] + ha.d[1] * t]; }
  key(e) { return e.a.id < e.b.id ? e.a.id + '|' + e.b.id : e.b.id + '|' + e.a.id; }
  open(g) { return (!g.must || g.halted) && g.ok(); }
  /** 갈래 h로 들어오는 차의 신호 */
  sigOf(nd, h) { const s = this.signal(); return sigMain(nd, h, this.mainV) ? s.main : s.cross; }
  /** 멈추는 자리(교차점에서): 정지선 0.6m 앞. 신호 교차로와 큰길 앞의 6m 길에는 정지선이 그려져 있다(roadnet.js) */
  stopT(h) { return (h.e.stop[h.end] || (h.tc ?? h.T) + 0.75) + 0.6; }
  /** 교차점 b로 갈래 hb를 따라 들어갈 때의 문: 신호, 일시정지, 없으면 null */
  gateIn(b, hb) {
    if (b.sig) return { ok: () => this.sigOf(b, hb) === 'g', yellow: () => this.sigOf(b, hb) === 'y' };
    const others = b.out.filter(h => h !== hb && h.e.cls !== 'X'), top = Math.min(9, ...others.map(h => h.e.C.rank));
    if (top < hb.e.C.rank) return { n: this.count.must++, ok: () => this.traffic.clear(b.p[0], b.p[1], top <= 1 ? 20 : 12) }; // 2026-12-12 바꿈(예오스: 신호 없는 골목에서 섰다 가는 게 이상하다): 서지 않고 서행(IN.v)으로 들어가고, 차가 오면 그때 선다
    return null;
  }
  snap(net, x, y) {
    let best = null, bd = 1e9;
    for (const e of net.real) { const px = x - e.a.p[0], py = y - e.a.p[1], t = Math.max(0, Math.min(e.L, px * e.d[0] + py * e.d[1])), o = px * e.n[0] + py * e.n[1], d = Math.hypot(px - e.d[0] * t, py - e.d[1] * t); if (d < bd) { bd = d; best = { e, t, o }; } }
    if (!best) return false;
    const { e, t, o } = best, c = e.C.carr, onRoad = e.C.walk === 0 || Math.abs(o) <= c + 0.2, yw = this.yaw();
    const fwd = onRoad ? -Math.sin(yw) * e.d[0] + Math.cos(yw) * e.d[1] >= 0 : o >= 0; // 보도에 있으면 내 보도가 왼쪽이 되는 방향(차도의 왼쪽 끝이 바로 옆이다)
    const a = fwd ? e.a : e.b, b = fwd ? e.b : e.a, hb = b.out.find(h => h.e === e), tt = fwd ? e.L - t : t, E = this.E(e);
    this.cur = { a: a.id, b: b.id }; this.q = []; this.last = [x, y]; this.fromWalk = null;
    if (onRoad) { const ts = this.stopT(hb); if (tt > ts + 3) this.q.push({ to: this.pt(hb, Math.max(ts + 2, tt - 8), -E) }); }
    else { // 보도에서: 건널목(없으면 모퉁이 안쪽)까지 보도로 천천히 가서 차도로 내려선다(큰길 보도에는 가드파이프가 있다)
      const cw = e.C.rank <= 1 && (b.sig || b.out.some(h => h.e.cls === 'C')), te = cw ? hb.cw + 1.9 : Math.max(0.5, hb.T - 0.6), W = c + Math.min(e.C.walk / 2, 1.6);
      if (tt > te + 2.5) this.q.push({ to: this.pt(hb, te + 1.5, -W), v: 2.5, cap: 2.5 }); // 보도에서는 서행(2.5m/s)
      this.q.push({ to: this.pt(hb, Math.min(tt, te), -W), v: 1.2, cap: 2.5, gate: this.gateIn(b, hb) }); this.fromWalk = Math.min(tt, te);
    }
    return true;
  }
  /** 교차점 b를 지나는 길을 정해 점들을 넣는다 */
  extend(net) {
    const c = this.cur, b = net.nodes.get(c.b), a = net.nodes.get(c.a); if (!a || !b) { this.cur = null; return; }
    const hb = b.out.find(h => h.e.cls !== 'X' && this.far(h) === a); if (!hb) { this.cur = null; return; }
    const Ein = this.E(hb.e), back = [-hb.d[0], -hb.d[1]], opts = [], walk = this.fromWalk; this.fromWalk = null;
    const noX = !b.sig && b.out.some(h => h.e.cls === 'A');
    for (const h of b.out) {
      if (h === hb || h.e.cls === 'X' || this.far(h).id[0] === 'c') continue; // 2026-12-14(자전거 하차): 계단길도 고른다(전에는 뺐다). 계단 앞에서 내려 끌고 간다(sim.js)
      const dot = back[0] * h.d[0] + back[1] * h.d[1], crs = back[0] * h.d[1] - back[1] * h.d[0], kind = dot > 0.82 ? 'S' : crs > 0 ? 'L' : 'R';
      if (noX && (kind === 'R' || (kind === 'S' && hb.e.cls !== 'A'))) continue; // 신호 없는 곳에서는 4차로를 가로지르지 않는다(가운데에 분리대가 있다): 4차로를 따라 곧게 가거나 왼쪽으로만 꺾는다
      opts.push({ h, kind, w: BKW[kind] * BCW[h.e.cls] * (this.seen.includes(this.key(h.e)) ? 0.2 : 1) * (this.guide ? this.guide().mult(RARE_W.bike, b.p, this.far(h).p) : 1) }); // 「희귀 장소」 급경사 구역 쪽(입구까지)
    }
    const tin = walk ?? this.stopT(hb), g = walk !== null ? null : this.gateIn(b, hb);
    const IN = { to: this.pt(hb, tin, -Ein), gate: g, v: walk !== null ? 1.5 : g && !b.sig ? 2.2 : !g && !b.sig && hb.e.C.rank >= 2 ? 4.5 : undefined }; // 신호 없이 큰 길로 나갈 때 2.2m/s(徐行)
    if (this.world) while (this.q.length) { const z = this.q[this.q.length - 1]; if (z.gate || (z.to[0] - IN.to[0]) * -hb.d[0] + (z.to[1] - IN.to[1]) * -hb.d[1] < -0.3 || Math.hypot(z.to[0] - IN.to[0], z.to[1] - IN.to[1]) > 12) break; this.q.pop(); } // 새 도시의 짧은 토막: 앞 점이 이번 정지선보다 앞에 있으면 뺀다(정지선을 넘었다가 되돌아왔다)
    if (!opts.length) { this.count.back++; this.cur = { a: c.b, b: c.a }; this.q.push({ to: this.pt(hb, tin + 1, -Ein), v: 1.5 }, { to: this.pt(hb, tin + 4, Ein), v: 2 }); return; } // 갈 데가 없다: 되돌아선다
    let r = this.rng() * opts.reduce((m, o) => m + o.w, 0), pick = opts[0]; for (const o of opts) if ((r -= o.w) <= 0) { pick = o; break; }
    const ho = pick.h, Eo = this.E(ho.e), OUT = { to: this.pt(ho, Math.min(ho.T + 2, ho.e.L / 2), Eo) };
    // 「2단계 2」(2026-12-14, 모퉁이 흔들기): 곧게 가는데 길이 교차점에서 꺾이면(6도 넘게) 들어온 길과 나갈 길의 왼쪽 끝 줄이 만나는 점을 거쳐 간다.
    //   전에는 들어가는 점에서 나오는 점으로 곧게 건넜다. 4차로가 교차점에서 25도 꺾이는 곳에서 그 곧은 줄이 굽은 안쪽 모퉁이의 보도를 질러 가드파이프에 박혔다(simtest kink)
    if (pick.kind === 'S') { if (Math.abs(back[0] * ho.d[1] - back[1] * ho.d[0]) > 0.1) this.q.push(IN, { to: this.meet(hb, -Ein, ho, Eo) }, OUT); else this.q.push(IN, OUT); }
    else if (pick.kind === 'L') this.q.push(IN, { to: this.meet(hb, -Ein, ho, Eo), v: 2.8 }, OUT);
    else { // 2단계 우회전: 곧게 건너 건너편 왼쪽 모퉁이(차로 밖으로 바짝)에 선다
      const M = this.meet(hb, -(hb.e.C.carr - 0.15), ho, ho.e.C.carr - 0.15);
      // 신호 없는 곳(2026-12-12 바꿈): 서지 않고 교차로 가장자리를 따라 2m/s로 돈다(道路交通法 34조: 側端に沿って徐行). 차가 오면 모퉁이에서 선다. 신호 교차로에서는 전처럼 건너편 모퉁이에 서서 옆 신호를 기다린다
      const g2 = b.sig ? { ok: () => this.sigOf(b, ho) === 'g' } : { n: this.count.must++, ok: () => this.traffic.clear(b.p[0], b.p[1], 16) };
      this.q.push(IN, { to: M, v: b.sig ? 1.5 : 2.0, gate: g2, turn: ho.d }, OUT);
    }
    this.count[pick.kind]++; this.seen.push(this.key(hb.e)); if (this.seen.length > 16) this.seen.shift();
    this.cur = { a: b.id, b: this.far(ho).id };
  }
  /** 길 위에서 dist만큼 앞의 점. 닫힌 문 너머는 보지 않는다 */
  ahead(x, y, dist) {
    let px = x, py = y, left = dist;
    // 2026-12-12 고침: 꺾는 점을 넓게 돌아 길 줄에서 비켜난 채로 다음 점(멀면 70m)을 바로 보고 가서, 길 가장자리 밖 건물 벽에 박혔다. 지난 점과 다음 점을 잇는 줄 위의 내 자리에서부터 앞을 본다(줄로 돌아온다)
    const w0 = this.q[0], a = this.last;
    if (w0 && a) { const dx = w0.to[0] - a[0], dy = w0.to[1] - a[1], L = Math.hypot(dx, dy); if (L > 1) { const t = Math.max(0, Math.min(L, ((x - a[0]) * dx + (y - a[1]) * dy) / L)); px = a[0] + (dx / L) * t; py = a[1] + (dy / L) * t; } }
    for (const w of this.q) { const l = Math.hypot(w.to[0] - px, w.to[1] - py); if (l >= left) return [px + ((w.to[0] - px) * left) / l, py + ((w.to[1] - py) * left) / l]; left -= l; px = w.to[0]; py = w.to[1]; if (w.gate && !w.gate.done && !this.open(w.gate)) return [px, py]; if (w.v !== undefined && w.v <= 2.8) return [px, py]; } // 꺾는 점(서행 2.8m/s 이하)은 그 너머를 미리 보지 않는다(2026-12-12 고침: 왼쪽으로 꺾을 때 모퉁이를 질러 모퉁이 집 담 안쪽으로 들어가 박혔다)
    return this.q.length ? [px, py] : null;
  }
  /** 다음에 갈 점(없으면 null). 지난 점은 버리고, 앞의 길이 40m보다 짧으면 다음 교차점까지 정한다 */
  leg(x, y) {
    const net = this.netAt(x, y); if (!net) return null;
    if (!this.cur && !this.snap(net, x, y)) return null;
    for (let k = 0; k < 8; k++) {
      const w = this.q[0];
      if (!w) { this.extend(net); if (!this.cur && !this.snap(net, x, y)) return null; if (!this.q.length) break; continue; }
      const d = Math.hypot(w.to[0] - x, w.to[1] - y), p = this.last, passed = p && d < 5 && (w.to[0] - p[0]) * (x - w.to[0]) + (w.to[1] - p[1]) * (y - w.to[1]) > 0;
      const nx = this.q[1], cut = nx && !w.gate && d < 8 && Math.hypot(nx.to[0] - x, nx.to[1] - y) < Math.hypot(nx.to[0] - w.to[0], nx.to[1] - w.to[1]) && !(p && this.world && (w.to[0] - p[0]) * (nx.to[0] - w.to[0]) + (w.to[1] - p[1]) * (nx.to[1] - w.to[1]) < 0 && (w.to[0] - p[0]) * (x - w.to[0]) + (w.to[1] - p[1]) * (y - w.to[1]) < 0); /* 새 도시의 뾰족한 모퉁이: 아직 그 점 앞이면 버리지 않는다(다음 점이 더 가깝다고 질러가다 모퉁이 집 담 안에 박혔다) */ // 2026-12-12 고침: 내리막에서 빨리 와서 꺾는 점을 5m 넘게 지나쳐 버리면 그 점을 영영 못 버리고 되돌아가려다 길 밖으로 나가 박혔다. 다음 점이 그 점보다 내게 더 가까우면 지난 것으로 친다
      if ((d < 0.9 || passed || cut) && (!w.gate || w.gate.done || this.open(w.gate))) { this.last = w.to; this.q.shift(); continue; }
      break;
    }
    for (let k = 0; k < 3 && this.cur; k++) { let px = x, py = y, len = 0; for (const w of this.q) { len += Math.hypot(w.to[0] - px, w.to[1] - py); px = w.to[0]; py = w.to[1]; } if (len >= 40) break; this.extend(net); }
    return this.q[0] || null;
  }
}

// ── 「도시」의 자동 걷기(5단계, 2026-12-11. 예오스: 아직은 무작위, 가중치는 Claude가 알아서) ──
// 길 그물(roadnet.js의 net) 위를 걷는다. 길의 한쪽(보도, 보도가 없으면 길 가장자리)을 따라가다가 갈림목마다 다음 길을 고른다.
// 고를 수 있는 것: 내 쪽 모퉁이를 돌기(길을 안 건넌다), 옆길을 건너 계속 가기, 내 길을 건너 반대쪽으로 꺾기.
// 고르는 법: 시드 난수로 뽑되 무게를 준다(같은 시드로 같은 자리에서 켜면 같은 길을 간다).
//   곧게 1.0, 꺾기 0.8, 내 길을 건너 꺾기 0.5 × 길 등급(2차로 1.25, 4차로 1.0, 6m 1.0, 골목 0.75) × 가게 불빛(가게 하나에 +6%, 10곳까지. 2026-12-11 +12%에서 낮춤: 상점가에서 곧게만 갔다)
//   × 최근에 걸은 길 0.2(최근 24개) × 지금 빨간불이라 기다려야 하면 0.7 × 같은 쪽 모퉁이를 연달아 돌면 0.6, 0.1(블록을 뱅뱅 돌지 않게). 4차로는 신호 교차로에서만 건넌다. 갈 데가 없으면 되돌아선다.
// 건널 때: 신호 교차로는 보행 신호(나란한 차 신호가 초록이고 5초 넘게 남았을 때, 4차로는 10초), 신호 없는 2차로는 16m 안에 달리는 차가 없을 때, 6m 길·골목은 4초 안에 그 줄을 지날 차가 없을 때(citytraffic.js crossClear).
// 무게와 걷는 줄(대지 경계에서 1.2m, 보도 없는 길은 가장자리에서 0.8m 안)은 Claude가 정했다(예오스 결정 아님).
const CW = { A: 1.0, B: 1.25, C: 1.0, D: 0.75, S: 0.75 }, KW = { S: 1.0, T: 0.8, X: 0.5 }; // 2026-12-11 고침(예오스: 계속 직진만 한다): 꺾기 0.5 → 0.8, 내 길 건너 꺾기 0.3 → 0.5, 2차로 1.6 → 1.25, 골목 0.6 → 0.75
export class NetPlanner {
  /** netAt(x, y) → net, signal() → signalAt(t), mainV(k, m), traffic.clear(x, y, r), lights() → 불빛 목록, yaw() → 내가 보는 방향 */
  constructor(o) { Object.assign(this, o); this.turns = true; this.rng = mulberry(o.seed || 1); this.reset(); }
  reset() { this.cur = null; this.q = []; this.seen = []; this.run = 0; this.count = { S: 0, T: 0, X: 0, back: 0 }; }
  W(e) { return e.C.walk > 0 ? e.C.carr + e.C.walk - mktOff(e.tag && e.tag.shop, e.C.carr, e.C.walk, 1.2) : e.cls === 'S' ? 0.62 : e.C.carr - mktOff(e.tag && e.tag.shop, e.C.carr, 0, 0.8); } // 계단길(폭 2.5m): 가운데 난간에서 0.62m
  far(h) { return h.end === 0 ? h.e.b : h.e.a; }
  pt(h, t, o) { return [h.node.p[0] + h.d[0] * t + h.n[0] * o, h.node.p[1] + h.d[1] * t + h.n[1] * o]; }
  /** 두 갈래의 걷는 줄(각각 가로 자리 oa, ob)이 만나는 점. 나란하면 교차점 옆 */
  meet(ha, oa, hb, ob) { const den = ha.d[0] * hb.d[1] - ha.d[1] * hb.d[0], p = this.pt(ha, 0, oa), q = this.pt(hb, 0, ob); if (Math.abs(den) < 0.2) return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; const t = ((q[0] - p[0]) * hb.d[1] - (q[1] - p[1]) * hb.d[0]) / den; return [p[0] + ha.d[0] * t, p[1] + ha.d[1] * t]; }
  /** 갈래 h를 건너는 문(건너도 되면 ok). 못 건너는 길이면 null */
  gate(nd, h, from, to) {
    const cls = h.e.cls, dir = [to[0] - from[0], to[1] - from[1]], l = Math.hypot(dir[0], dir[1]) || 1, stop = { at: from, dir: [dir[0] / l, dir[1] / l], ok: () => true, wait: false };
    if (cls === 'C' || cls === 'D') { if (this.traffic.crossClear) stop.ok = () => this.traffic.crossClear(from, to); return stop; } // 「골목 차」(2026-12-11) 지나가는 차가 있으면 모퉁이에서 기다린다
    if (nd.sig) {
      const hMain = sigMain(nd, h, this.mainV), need = nd.ax ? Math.min(13, (h.e.C.carr * 2) / 1.45 + 0.5) : cls === 'A' ? 11.5 : 6.5; // 건너는 데 드는 시간쯤(「대로 폭」 2026-12-13: 차도가 2m씩 넓어져 10·5초에서 늘렸다)
      stop.ok = () => { const s = this.signal(); return (hMain ? s.cross : s.main) === 'g' && s.left > need; }; stop.wait = !stop.ok(); return stop;
    }
    if (cls === 'A') return null;
    // 2026-12-14 바꿈(예오스: 큰길을 건널 때 차 판단을 거리 16m가 아니라 차가 닿을 때까지의 시간으로. 4초 안이면 기다린다): 9m/s 차에게 16m는 1.8초라, 건너는 중에 차가 급하게 섰다.
    //   CROSS_T초 안에 건너는 줄에 닿을 차(citytraffic.js crossClear)가 있으면 기다린다. 옛 판단은 시험에서 NetPlanner.CROSS_T를 0으로 두면 나온다
    const c = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]; stop.ok = () => (NetPlanner.CROSS_T > 0 && this.traffic.crossClear ? this.traffic.crossClear(from, to, NetPlanner.CROSS_T) : this.traffic.clear(c[0], c[1], 16)); return stop;
  }
  shops(e) { let n = 0; for (const L of this.lights()) { if (L.kind !== 'shop' && L.kind !== 'konbini') continue; const x = (L.a[0] + L.b[0]) / 2 - e.a.p[0], y = (L.a[1] + L.b[1]) / 2 - e.a.p[1], t = x * e.d[0] + y * e.d[1]; if (t > 0 && t < e.L && Math.abs(x * e.n[0] + y * e.n[1]) < e.C.carr + e.C.walk + 4) n++; } return Math.min(10, n); }
  key(e) { return e.a.id < e.b.id ? e.a.id + '|' + e.b.id : e.b.id + '|' + e.a.id; }
  /** 지금 자리에서 가장 가까운 길에 올라선다 */
  snap(net, x, y) {
    let best = null, bd = 1e9;
    for (const e of net.real) { const px = x - e.a.p[0], py = y - e.a.p[1], t = Math.max(0, Math.min(e.L, px * e.d[0] + py * e.d[1])), o = px * e.n[0] + py * e.n[1], d = Math.hypot(px - e.d[0] * t, py - e.d[1] * t); if (d < bd) { bd = d; best = { e, t, o }; } }
    if (!best) return false;
    const { e, t, o } = best, yw = this.yaw(), look = [-Math.sin(yw), Math.cos(yw)], fwd = look[0] * e.d[0] + look[1] * e.d[1] >= 0; // 내가 보는 쪽으로
    const a = fwd ? e.a : e.b, b = fwd ? e.b : e.a, s = (o >= 0) === fwd ? 1 : -1; // 가는 방향의 왼쪽이면 +1
    this.cur = { a: a.id, b: b.id, s };
    const hb = b.out.find(h => h.e === e), tt = fwd ? e.L - t : t; // b에서 본 내 자리
    this.q = [{ to: this.pt(hb, Math.max(hb.T + 1, tt - 3), -s * this.W(e)) }];
    // 「자동 자전거」(2026-12-12) 가드파이프가 있는 큰길의 차도에서 걷기 시작하면(자전거에서 내렸을 때) 보도로 못 올라가 막혔다: 차도 가장자리를 따라 건널목(없으면 모퉁이 안쪽)까지 가서 올라선다
    if (e.C.walk > 0 && Math.abs(o) < e.C.carr - 0.1) {
      const cw = e.C.rank <= 1 && (b.sig || b.out.some(h => h.e.cls === 'C')), te = cw ? hb.cw + 1.9 : Math.max(0.5, hb.T - 0.6);
      if ((e.cls === 'A' || (b.sig && tt < te + 24)) && tt > te + 0.5) this.q = [{ to: this.pt(hb, te, -s * (e.C.carr - 0.8)) }, { to: this.pt(hb, te, -s * this.W(e)) }];
    }
    return true;
  }
  /** 갈림목 b를 지나는 길을 정해 걸을 점들을 넣는다 */
  extend(net) {
    const c = this.cur, b = net.nodes.get(c.b), a = net.nodes.get(c.a); if (!a || !b) { this.cur = null; return; }
    const hb = b.out.find(h => h.e.cls !== 'X' && this.far(h) === a); if (!hb) { this.cur = null; return; }
    const O = this.world ? b.out.filter(h => h.e.cls !== 'X') : b.out /* 새 도시의 X는 선로다(2026-12-24): 갈래로 세면 건널목·선로 밑 길에서 늘 갈 데가 없어 되돌아섰다 */, k = O.length, s = c.s, st = -s, i = O.indexOf(hb), arm = j => O[(((i + j * st) % k) + k) % k], Wb = this.W(hb.e), real = h => h.e.cls !== 'X' && h !== hb && this.far(h).id[0] !== 'c';
    const back = [-hb.d[0], -hb.d[1]], opts = [];
    const add = (h, kind, pts, side, gate) => { // 무게를 매긴다
      const dot = back[0] * h.d[0] + back[1] * h.d[1], straight = dot > 0.82;
      let w = (kind === 'X' ? KW.X : straight ? KW.S : KW.T) * (kind === 'T' && !straight ? [1, 0.6, 0.1][Math.min(2, this.run)] : 1) * CW[h.e.cls] * (1 + 0.06 * this.shops(h.e)) * (this.seen.includes(this.key(h.e)) ? 0.2 : 1) * (gate?.wait ? 0.7 : 1) * (this.guide ? this.guide().mult(RARE_W.walk, b.p, this.far(h).p) : 1); // 「희귀 장소」 계단길·급경사 구역 쪽
      opts.push({ h, pts, side, w, turn: kind === 'T' && !straight, kind: straight ? 'S' : kind === 'X' ? 'X' : 'T' }); // 셈: S 곧게, T 꺾기, X 내 길을 건너 꺾기
    };
    const h1 = arm(1), h2 = arm(2), hx = arm(-1);
    // ① 내 쪽 모퉁이를 돈다
    if (real(h1)) add(h1, 'T', [{ to: this.meet(hb, -s * Wb, h1, s * this.W(h1.e)) }], s);
    // ② 옆길(h1)을 건너 그다음 길(h2)로
    if (k >= 3 && h1 !== hb && h1.e.cls !== 'X' && real(h2) && h2 !== h1) {
      const W1 = this.W(h1.e), C0 = this.meet(hb, -s * Wb, h1, s * W1), C1 = this.meet(h1, -s * W1, h2, s * this.W(h2.e));
      if (h1.e.cls === 'C' || h1.e.cls === 'D') { const g = this.gate(b, h1, C0, C1); add(h2, 'S', [{ to: C0 }, { to: C1, stop: g }], s, g); } // 건널목 없는 길: 모퉁이에서 그대로 건넌다
      else { const tc = h1.cw + 1.9, A1 = this.pt(h1, tc, s * W1), A2 = this.pt(h1, tc, -s * W1), g = this.gate(b, h1, A1, A2); if (g) add(h2, 'S', [{ to: C0 }, { to: A1 }, { to: A2, stop: g }, { to: C1 }], s, g); } // 건널목으로
    }
    // ③ 내 길을 건너 반대쪽 길(hx)로
    if (real(hx) && hx !== h1 && !opts.some(o => o.h === hx)) {
      const tc = hb.cw + 1.9, X1 = this.pt(hb, tc, -s * Wb), X2 = this.pt(hb, tc, s * Wb), g = this.gate(b, hb, X1, X2);
      if (g) add(hx, 'X', [{ to: X1 }, { to: X2, stop: g }, { to: this.meet(hb, s * Wb, hx, -s * this.W(hx.e)) }], -s, g);
    }
    if (!opts.length) { this.count.back++; this.cur = { a: c.b, b: c.a, s: -s }; this.q.push({ to: this.pt(hb, hb.T + 6, -s * Wb) }); return; } // 갈 데가 없다: 되돌아선다
    let x = this.rng() * opts.reduce((m, o) => m + o.w, 0), pick = opts[0]; for (const o of opts) if ((x -= o.w) <= 0) { pick = o; break; }
    this.run = pick.turn ? this.run + 1 : 0; // 같은 쪽 모퉁이를 연달아 돈 횟수(블록을 뱅뱅 돌지 않게 무게를 0.6, 0.1로 줄인다)
    this.count[pick.kind]++; this.q.push(...pick.pts); this.seen.push(this.key(hb.e)); if (this.seen.length > 24) this.seen.shift();
    this.cur = { a: b.id, b: this.far(pick.h).id, s: pick.side };
    // 「육교」(2026-12-12. 예오스: 육교로 지나다닌다) 새로 들어선 4차로 길에 육교가 있고 내가 가는 방향의 왼쪽 보도에 있으면(계단이 그쪽으로 열려 있다), 열 번에 여섯 번은 육교로 건너 반대쪽 보도로 계속 간다.
    //   오른쪽 보도에서는 계단을 지나쳤다가 돌아서 올라야 해서 건너지 않는다. 확률은 Claude가 정했다
    if (pick.h.e.cls === 'A' && pick.side === 1 && this.bridges) {
      const ek = this.key(pick.h.e), br = this.bridges().find(q => q.ek === ek);
      if (br && this.rng() < 0.6) { const sg = b.id === br.aid ? 1 : -1, st = br.stairs.find(q => q.sg === sg), ot = br.stairs.find(q => q.sg === -sg); this.q.push({ to: st.out }, { to: st.app }, { to: st.top }, { to: ot.top }, { to: ot.app }, { to: ot.out }); this.cur.s = -1; this.count.bridge = (this.count.bridge || 0) + 1; }
    }
  }
  /** 지금 자리에서 걸을 길을 따라 dist만큼 앞의 점(모자라면 다음 갈림목까지 미리 정한다) */
  ahead(x, y, dist) {
    const net = this.netAt(x, y); if (!net || !this.cur) return null;
    for (let g = 0; g < 4; g++) {
      let px = x, py = y, left = dist;
      for (const w of this.q) { const l = Math.hypot(w.to[0] - px, w.to[1] - py); if (l >= left) return [px + ((w.to[0] - px) * left) / l, py + ((w.to[1] - py) * left) / l]; left -= l; px = w.to[0]; py = w.to[1]; }
      if (this.q.length > 14) return [px, py];
      this.extend(net); if (!this.cur) return null;
    }
    return null;
  }
  leg(x, y) {
    const net = this.netAt(x, y); if (!net) return { to: [x, y + 1], stop: null };
    if (!this.cur && !this.snap(net, x, y)) return { to: [x, y + 1], stop: null };
    for (let g = 0; g < 6; g++) {
      while (this.q.length && Math.hypot(this.q[0].to[0] - x, this.q[0].to[1] - y) < 0.6) { this.prev = this.q.shift(); }
      if (this.q.length) break;
      this.extend(net); if (!this.cur) { if (!this.snap(net, x, y)) break; }
    }
    const w = this.q[0]; if (!w) return { to: [x, y + 1], stop: null };
    return { to: w.to, stop: w.stop || null };
  }
}
NetPlanner.CROSS_T = 4; // 2026-12-14 예오스 제안값: 신호 없는 2차로를 건널 때 이 시간(초) 안에 닿을 차가 있으면 기다린다. 0이면 옛 판단(16m 안에 달리는 차가 없을 때)
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
