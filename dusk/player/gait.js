// 1인칭 걷는 느낌·뛰는 느낌(작업명세_초저녁거리.md "걷는 느낌").
// - 몸(내 자리 player.x, player.y)은 무게 있게 출발하고 멈춘다. 충돌·군중 계산은 이 자리만 쓴다(흔들지 않는다).
// - 흔들림(위아래·좌우·기울기·숨·시야각)은 카메라에만 더한다.
// - 걸음 박자는 시간이 아니라 실제로 움직인 거리로 센다. 벽에 막혀 못 가면 흔들리지도 않는다.
// - 1/240초 고정 간격으로 계산하고 화면에는 두 계산 사이를 이어 보여 준다(30fps든 144fps든 같은 움직임).
// 수치는 전부 Claude가 정한 것(예오스 결정 아님). 시작 수치는 명세 표, 바꾼 것은 기획 md 12장에 적는다.
// roll은 걸음마다 ±15% 달라지는 것까지 쳐서 명세 상한(걷기 0.25°, 뛰기 0.5°)을 넘지 않게 낮춰 잡았다.

export const GAIT = {
  walk: { v: 1.4, f: 1.9, bob: 0.03, sway: 0.025, roll: 0.22, up: 0.45, down: 0.35, fov: 0, low: 0 },
  run: { v: 3.2, f: 2.7, bob: 0.06, sway: 0.02, roll: 0.43, up: 0.7, down: 0.6, fov: 4, low: 0.025, lean: 0.6 },
  fix: 10,         // 시선을 붙잡는 점까지 거리(m): 머리가 움직인 만큼 보는 방향을 되돌려 이 거리의 점이 화면에서 거의 안 움직인다.
                   // 7m로 시작했더니 그 너머(길 끝·건물·하늘, 화면 대부분)가 오히려 0.25° 흔들려서 10m로 늘렸다.
  contact: 0.4,    // 뛰기: 한 걸음 중 발이 땅에 닿아 있는 몫(나머지는 잠깐 뜬다)
  jitL: 0.05, jitA: 0.12, jitS: 0.15, // 걸음마다 다르게: 보폭 ±5%, 위아래 폭 ±12%, 좌우 폭(두 걸음마다) ±15%
  breath: { f0: 0.22, f1: 0.45, a0: 0.004, a1: 0.014, pitch: 0.05 }, // 숨: 쉴 때 → 뛴 직후(1초에 몇 번, 위아래 폭 m, 고개 끄덕임 °)
  nod: 0.0012,
  // 「자전거」(2026-12-12) 앞(W)만 밟고, 뒤(S)는 브레이크, 안 누르면 굴러간다.
  //   속도(예오스, 2026-12-12 바꿈): 평지에서 그냥 밟으면 뛰기의 1.3배(4.2m/s, 시속 15km), Shift로 세게 밟으면 뛰기의 2배(6.4m/s, 시속 23km). 오르막에서는 느려지고 내리막에서는 빨라진다(6.4m/s를 넘을 수 있다).
  //   움직임: 사람+자전거 85kg를 미는 힘으로 셈한다. 페달 힘(평지 55W, Shift 137W. 그래서 평지에서 위 속도가 나온다. 오르막에서는 더 세게 밟는다: 경사 1%마다 12%, 2.2배까지),
  //   구름 저항(0.008), 공기 저항(0.36 N·s²/m²), 비탈(중력의 0.6배만 받는다: 실제 그대로면 8% 오르막에서 걷기보다 느려진다). 밟을 때 가속은 1.2m/s²(Shift 2.0)까지, 브레이크 3m/s², 12m/s(시속 43km)를 넘지 않는다.
  //   잰 값(계산): 평지 4.2·6.4, 8% 오르막 2.2·5.0, 5% 내리막 밟으면 8.4·9.5, 손 놓고 굴러가면 7.1m/s. 그냥 굴러가면 평지에서 4.2m/s가 20초쯤 걸려 선다.
  //   흔들림: 걸음 대신 페달 박자(한 바퀴에 4.9m 가는 기어)의 작은 좌우 기울기·위아래, 꺾을 때 안쪽으로 기운다. 수치는 모두 Claude가 정했다
  //   「광각」(2026-12-12, 예오스: 가속할 때 속도에 비례해 광각이 되면 좋겠다. 세기는 Claude 추천): 시야각 = 기본 + 1.5°×속도(m/s), 18°까지(4.2m/s +6°, 6.4m/s +10°, 12m/s +18°). 0.35초에 따라간다(가속하면 화면이 벌어지는 게 느껴지게)
  bike: { v: 4.2, vr: 6.4, m: 85, pw: 55, pr: 137, boost: 12, boostMax: 2.2, crr: 0.008, air: 0.36, gk: 0.6, acc: 1.2, accR: 2.0, brake: 3.0, vmax: 12, auto: 0.25, gear: 4.9, bob: 0.006, roll: 0.35, lean: 4, fovK: 1.5, fovMax: 18, fovT: 0.35, r: 0.35 },
  land: { kick: 0.42, w: 30, z: 0.5 }, // 뛰다 디딜 때 툭: 아래로 차는 속도(m/s), 스프링 고유 진동(rad/s), 감쇠비. 시선 고정을 안 받는다(눈이 늦게 따라온다).     // 출발·멈춤 때 몸이 앞으로 실리는 정도(가속도 1m/s²당 고개 숙임, 라디안)
};
const H = 1 / 240, R2D = Math.PI / 180;
const clamp01 = x => (x < 0 ? 0 : x > 1 ? 1 : x), lerp = (a, b, t) => a + (b - a) * t;
const hash = (k, s) => { const v = Math.sin(k * 12.9898 + s * 78.233) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; };
const sstep = t => t * t * (3 - 2 * t);

/** 흔들림 세기: ?pos=로 열면 0, ?step=이 있으면 그 값, 컴퓨터가 "동작 줄이기"면 0, 아니면 1 */
export function stepFromURL(q) {
  if (q.has('pos')) return 0;
  if (q.has('step')) return Math.max(0, +q.get('step') || 0);
  return matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1;
}

// 한 걸음 안의 높이 모양(u: 발을 디딘 순간 0 → 다음 디딤 1). 둘 다 가장 낮은 곳~높은 곳 폭이 1.
// 걷기: 디딜 때(두 발이 다 닿을 때) 가장 낮고, 한 발로 선 가운데에서 가장 높다(= 서 있을 때 높이 0).
const walkY = u => -(0.5 + 0.5 * Math.cos(2 * Math.PI * u));
// 뛰기: 뜬 동안은 포물선(중력), 디딘 동안은 땅이 밀어 올리는 포물선. 디디는 순간 떨어지던 속도가 그대로 이어지고 가속도만 바뀐다.
// 디딜 때의 "툭"은 아래 landing 스프링이 따로 준다.
function runY(u) {
  const c = GAIT.contact, F = 1 / (1 + c / (1 - c)), m = (4 * F * c) / (1 - c);
  if (u < c) { const s = u / c; return m * (s * s - s); }
  const s = (u - c) / (1 - c); return F * 4 * s * (1 - s);
}

export class Gait {
  /** collide(x, y, r) → [x, y], inside(x, y) → bool: main.js의 충돌 그대로 */
  constructor({ collide, inside, step = 1, seed = 7, fov = 62 }) {
    Object.assign(this, { collide, inside, step, seed, fov0: fov }); this.bike = false; this.push = false; this.pp = 0; this.lean = 0; this.yaw0 = null; this.grade = 0; this.bv = 0; this.pedal = false; this.brk = false; // bike: 「자전거」 타는 중. grade: 가는 쪽 땅의 경사(main.js가 넣는다, 오르막 +). bv: 자전거 속도(m/s)
    this.acc = 0; this.t = 0;
    this.reset(0, 0);
  }
  reset(x, y) {
    Object.assign(this, { x, y, vx: 0, vy: 0, ax: 0, ay: 0, ph: 0, E: 0, settle: -1, mdx: 0, mdy: 1, runS: 0, exert: this.exert || 0, bph: this.bph || 0, nodP: 0, nodV: 0, aLong: 0, iy: 0, iv: 0, bv: 0 });
    this.cur = this.out(); this.prev = { ...this.cur }; this.acc = 0;
    this.lastX = x; this.lastY = y;
  }
  /** 고정 간격 한 번. inp = { f, s, run, yaw } */
  sub(inp) {
    const W = GAIT.walk, R = GAIT.run, h = H;
    // ── 몸: 목표 속도를 임계 감쇠 스프링으로 따라간다(가속도가 0에서 시작해서 무게가 실린다). T초 뒤 목표의 95%. ──
    const im = Math.hypot(inp.f, inp.s);
    let tx = 0, ty = 0;
    const BK = GAIT.bike, bike = this.bike;
    const vt = bike && inp.vt !== undefined ? Math.max(0, inp.vt) : -1; // 「자동 자전거」 자동이 정해 주는 속도 한도(m/s). 넘으면 BK.auto초에 맞춰 브레이크
    if (!bike) this.rode = false;
    if (bike) this.ride(inp, vt); // 「자전거」 속도는 힘으로 셈하고, 방향은 보는 쪽으로 곧 따라간다(앞으로만. 옆걸음은 없다)
    else if (im > 0) {
      const sp = inp.run ? R.v : W.v, fx = -Math.sin(inp.yaw), fy = Math.cos(inp.yaw);
      tx = ((fx * inp.f + fy * inp.s) / im) * sp; ty = ((fy * inp.f - fx * inp.s) / im) * sp;
    }
    const vm = Math.hypot(this.vx, this.vy), tm = Math.hypot(tx, ty);
    const rv = clamp01((vm - W.v) / (R.v - W.v)), rt = clamp01((tm - W.v) / (R.v - W.v));
    const T = tm < vm - 0.05 ? lerp(W.down, R.down, rv) : lerp(W.up, R.up, Math.max(rv, rt));
    const w = 4.744 / T;
    const ax0 = this.ax, ay0 = this.ay;
    if (!bike) {
      this.ax += (w * w * (tx - this.vx) - 2 * w * this.ax) * h; this.ay += (w * w * (ty - this.vy) - 2 * w * this.ay) * h;
      this.vx += this.ax * h; this.vy += this.ay * h;
    }
    if (tm === 0 && this.vx * tx + this.vy * ty <= 0 && Math.hypot(this.vx, this.vy) < 0.004) { this.vx = this.vy = this.ax = this.ay = 0; }
    // ── 움직이고 부딪힌다. 실제로 간 만큼만 속도로 남긴다. ──
    let d = 0;
    if (Math.hypot(this.vx, this.vy) > 1e-5) {
      let nx = this.x + this.vx * h, ny = this.y + this.vy * h;
      [nx, ny] = this.collide(nx, ny, bike ? BK.r : 0.35);
      if (!this.inside(nx, ny)) { if (this.inside(nx, this.y)) ny = this.y; else if (this.inside(this.x, ny)) nx = this.x; else { nx = this.x; ny = this.y; } }
      const dx = nx - this.x, dy = ny - this.y; d = Math.hypot(dx, dy);
      const want = Math.hypot(this.vx, this.vy) * h;
      if (d < want * 0.98) { // 막혔다: 막힌 쪽 속도와 가속도를 버린다
        this.vx = dx / h; this.vy = dy / h;
        const k = d / Math.max(want, 1e-9); this.ax *= k; this.ay *= k;
        if (bike) this.bv = Math.min(this.bv, d / h); // 자전거: 벽에 막히면 그만큼 느려진다
      }
      this.x = nx; this.y = ny;
      if (d > 1e-5) { this.mdx = dx / d; this.mdy = dy / d; }
    }
    const v = d / h;
    // 앞뒤 가속도(고개가 실리는 데 쓴다)
    this.aLong = ((this.ax + ax0) * 0.5) * this.mdx + ((this.ay + ay0) * 0.5) * this.mdy;

    // 「자전거」 페달 박자와 꺾을 때 기울기(보는 방향이 도는 빠르기 × 속도)
    if (bike) {
      this.pp += (this.pedal ? d : 0) / BK.gear;
      const dyaw = this.yaw0 === null ? 0 : Math.atan2(Math.sin(inp.yaw - this.yaw0), Math.cos(inp.yaw - this.yaw0)); this.yaw0 = inp.yaw;
      const lt = Math.max(-1, Math.min(1, ((dyaw / h) * v) / 6)) * BK.lean; this.lean += (lt - this.lean) * (1 - Math.exp(-h / 0.25));
    } else { this.yaw0 = null; this.lean *= Math.exp(-h / 0.2); }
    // ── 걸음 박자: 간 거리 ÷ 보폭. 느리게 걸으면 보폭도 줄인다. 걸음마다 보폭이 조금씩 다르다. ──
    const r = bike ? 0 : clamp01((v - W.v) / (R.v - W.v));
    const k = Math.floor(this.ph);
    const L = lerp(W.v / W.f, R.v / R.f, r) * (0.6 + 0.4 * clamp01(v / W.v)) * (1 + GAIT.jitL * hash(k, this.seed));
    const ph0 = this.ph;
    if (!bike) this.ph += d / L; // 자전거에서는 걸음이 없다(발소리도 안 난다)
    if (Math.floor(this.ph) > Math.floor(ph0)) this.iv -= GAIT.land.kick * r * this.E; // 뛰다가 디뎠다
    { const Ld = GAIT.land; this.iv += (-Ld.w * Ld.w * this.iy - 2 * Ld.z * Ld.w * this.iv) * h; this.iy += this.iv * h; }
    // 멈출 때: 마지막 걸음을 마저 디딘다. 막 디딘 뒤(30% 안)면 그 자리에서, 아니면 다음 디딤까지 박자를 이어 간다.
    if (im === 0 && v < 0.35 && this.E > 0.01) {
      const fr = this.ph - Math.floor(this.ph);
      if (this.settle < 0 || this.ph > this.settle + 0.3) this.settle = fr < 0.3 ? Math.floor(this.ph) : Math.ceil(this.ph);
      if (this.ph < this.settle) this.ph = Math.min(this.settle, this.ph + 2.2 * h);
    } else if (im > 0) this.settle = -1;
    // 흔들림 크기(0~1): 걸을 때는 속도를 따르고, 멈추는 중에는 마지막 디딤까지 그대로 두었다가 그 뒤 가라앉는다.
    const settled = this.settle >= 0 && this.ph >= this.settle - 1e-6 && v < 0.12;
    const Et = bike ? 0 : im > 0 ? clamp01(v / W.v) : settled ? 0 : this.E;
    this.E += (Et - this.E) * (1 - Math.exp(-h / (Et < this.E ? 0.2 : 0.15)));
    // 뛰는 정도(시야각·몸 실림): 천천히 바뀐다
    this.runS += (r - this.runS) * (1 - Math.exp(-h / 0.5));
    // 숨: 뛰면 차오르고(6초), 안 뛰면 가라앉는다(9초)
    this.exert += r > 0.5 ? (1 - this.exert) * (h / 6) : -this.exert * (h / 9);
    this.bph += lerp(GAIT.breath.f0, GAIT.breath.f1, this.exert) * h;
    // 출발·멈춤에서 고개가 살짝 앞으로 실린다(감쇠 스프링으로 부드럽게)
    const nodT = -GAIT.nod * Math.abs(this.aLong) * (v > 0.02 || im > 0 ? 1 : 0.5), wn = 9;
    this.nodV += (wn * wn * (nodT - this.nodP) - 2 * 0.8 * wn * this.nodV) * h; this.nodP += this.nodV * h;
    this.t += h;
    this.v = v; this.r = r; this.bk = bike ? Math.min(1, v / BK.vr) : 0; // bk: 6.4m/s에서 1(페달 흔들림 세기)
    this.bf = (this.bf || 0) + ((bike ? Math.min(BK.fovMax, BK.fovK * v) : 0) - (this.bf || 0)) * (1 - Math.exp(-h / BK.fovT)); // 「광각」 자전거 시야각 더하기(도)
  }
  /** 「자전거」 한 칸(1/240초): 힘으로 속도를 셈하고 보는 쪽으로 속도 방향을 돌린다. vt ≥ 0이면 자동(그 속도 한도 안에서 밟는다) */
  ride(inp, vt) {
    if (!this.rode) { this.rode = true; this.bv = Math.hypot(this.vx, this.vy); } // 걷다가 탔다: 그 속도에서 시작
    const BK = GAIT.bike, h = H, g0 = 9.81, gr = Math.max(-0.25, Math.min(0.25, this.grade || 0)), s = this.bv;
    const cap = inp.vcap ?? 99; // 「자전거 하차」(2026-12-14) 계단 앞: 이 속도 한도까지 줄인다(sim.js가 넣는다. 직접 탈 때도)
    const run = vt < 0 && inp.run, brake = vt < 0 && inp.f < 0, pedal = (vt >= 0 ? s < vt - 0.05 : inp.f > 0) && s < cap - 0.05;
    const res = (v, G) => g0 * (BK.gk * G + BK.crr) + (BK.air / BK.m) * v * v; // 속도 v에서 받는 저항(m/s², 비탈 포함)
    let a = -res(s, gr);
    if (pedal) {
      const P = (run ? BK.pr : BK.pw) * Math.min(BK.boostMax, 1 + BK.boost * Math.max(0, gr)) * Math.min(1, vt >= 0 ? 1 : inp.f), vc = this.cruise(P, gr); // vc: 그 힘으로 그 비탈에서 낼 수 있는 속도
      if (s < vc) a = Math.max(a, Math.min(run ? BK.accR : BK.acc, (vc - s) / 0.8)); // 그 속도까지 밟는다. 더 빠르면(내리막에서 굴러 붙은 속도) 밟아도 보태지 않는다
    }
    if (brake && s > 0) a = -BK.brake;
    if (vt >= 0 && s > vt + 0.05) a = Math.min(a, -Math.min(BK.brake, (s - vt) / BK.auto)); // 자동: 한도를 넘으면 브레이크(0.25초 만에 따라붙게. 한도는 멈출 자리까지 1.7m/s²로 설 수 있는 속도라 늦으면 정지선을 넘는다)
    if (s > cap + 0.05) a = Math.min(a, -Math.min(BK.brake, (s - cap) / BK.auto));
    if (!pedal && s < 0.3 && a > -0.6 && gr > -0.02 && cap > 90) a = -0.6; // 거의 섰으면 발을 디뎌 선다(평지·오르막)
    this.bv = Math.max(0, Math.min(BK.vmax, s + a * h)); this.pedal = pedal && this.bv > 0.05; this.brk = brake && s > 0.3;
    // 방향: 보는 쪽으로 곧 따라간다(0.12초). 거의 서 있으면 바로
    const fx = -Math.sin(inp.yaw), fy = Math.cos(inp.yaw), vm = Math.hypot(this.vx, this.vy);
    let dx = vm > 0.05 ? this.vx / vm : fx, dy = vm > 0.05 ? this.vy / vm : fy; const k = this.bv < 0.5 ? 1 : 1 - Math.exp(-h / 0.12);
    dx += (fx - dx) * k; dy += (fy - dy) * k; const l = Math.hypot(dx, dy) || 1;
    this.vx = (dx / l) * this.bv; this.vy = (dy / l) * this.bv; this.ax = this.ay = 0;
  }
  /** 힘 P(W)로 경사 G에서 낼 수 있는 속도(두 갈래 찾기) */
  cruise(P, G) {
    const BK = GAIT.bike, f = v => P / BK.m - v * (9.81 * (BK.gk * G + BK.crr) + (BK.air / BK.m) * v * v); let lo = 0, hi = BK.vmax;
    if (f(hi) > 0) return hi; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (f(m) > 0) lo = m; else hi = m; } return lo;
  }
  /** 지금 계산 상태 → 카메라 값(흔들림 세기 step이 0이면 흔들림 없음) */
  out() {
    const W = GAIT.walk, R = GAIT.run, S = this.step, k = Math.floor(this.ph || 0), u = (this.ph || 0) - k;
    const r = this.r || 0, E = this.E || 0;
    // 위아래: 걸음마다 폭이 다르고, 다음 걸음 폭으로 부드럽게 넘어간다
    const ja = lerp(1 + GAIT.jitA * hash(k + 0.5, this.seed), 1 + GAIT.jitA * hash(k + 1.5, this.seed), sstep(u));
    const yb = lerp(walkY(u) * W.bob, runY(u) * R.bob, r) * ja * E;
    // 좌우: 두 걸음에 한 번(디딜 때 가운데, 한 발로 설 때 그 발 쪽)
    const st = Math.floor((this.ph || 0) / 2), us = ((this.ph || 0) - st * 2) / 2;
    const js = lerp(1 + GAIT.jitS * hash(st + 0.25, this.seed + 3), 1 + GAIT.jitS * hash(st + 1.25, this.seed + 3), sstep(us));
    const sw = Math.sin(Math.PI * (this.ph || 0)), xs = sw * 0.5 * lerp(W.sway, R.sway, r) * js * E;
    const roll = -Math.sin(Math.PI * (this.ph || 0) - 0.25) * lerp(W.roll, R.roll, r) * R2D * js * E;
    // 숨(멈춰 있을 때만)
    const B = GAIT.breath, ex = this.exert || 0, still = 1 - E, bs = Math.sin(2 * Math.PI * (this.bph || 0));
    const yBr = bs * 0.5 * lerp(B.a0, B.a1, ex) * still, pBr = -bs * B.pitch * R2D * lerp(1, 2.2, ex) * still;
    // 뛸 때 자세를 조금 낮추고 앞으로 싣는다
    const rs = this.runS || 0;
    const oy = (yb + yBr - R.low * rs) * S;
    const ox = xs * S; // 움직이는 방향의 오른쪽으로
    // 「자전거」 페달 박자의 작은 흔들림과 꺾을 때 기울기
    const BK = GAIT.bike, bk = this.bk || 0, bk1 = Math.min(1, bk) * (this.pedal ? 1 : 0.35), pp = this.pp || 0, byb = Math.sin(4 * Math.PI * pp) * BK.bob * bk1, brl = (Math.sin(2 * Math.PI * pp) * BK.roll * bk1 + (this.lean || 0)) * R2D; // 페달 흔들림은 밟을 때만(굴러갈 때는 줄인다)
    return {
      x: this.x, y: this.y, ox, oy: oy + byb * S, oyi: (this.iy || 0) * S, mdx: this.mdx ?? 0, mdy: this.mdy ?? 1,
      pitch: (pBr - R.lean * R2D * rs + (this.nodP || 0)) * S, roll: (roll + brl) * S, fov: this.fov0 + (R.fov * rs + (this.bf || 0)) * Math.min(S, 1),
    };
  }
  /** 한 프레임: dt초만큼 고정 간격으로 계산한다. inpFn(t)는 그 순간의 입력({f, s, run, yaw}) */
  frame(dt, inpFn, player) {
    if (player && (player.x !== this.lastX || player.y !== this.lastY)) this.reset(player.x, player.y); // R키·?pos=·capture가 자리를 옮겼다
    this.acc += dt;
    while (this.acc >= H) { this.prev = this.cur; this.sub(inpFn(this.t)); this.cur = this.out(); this.acc -= H; }
    const a = this.acc / H, p = this.prev, c = this.cur, o = {};
    for (const key in c) o[key] = p[key] + (c[key] - p[key]) * a;
    const m = Math.hypot(o.mdx, o.mdy) || 1; o.mdx /= m; o.mdy /= m;
    this.view = o;
    if (player) { player.x = this.lastX = o.x; player.y = this.lastY = o.y; }
    return o;
  }
  /** 카메라를 놓는다. neutral이면 흔들림·숨·시야각 변화 없이(capture용) */
  apply(camera, player, neutral = false) {
    const o = this.view;
    let ox = 0, oy = 0, oz = 0, dp = 0, dy = 0, roll = 0, fov = this.fov0;
    if (!neutral && o) {
      // 머리 위치: 위로 oy, 움직이는 방향의 오른쪽으로 ox (player 좌표 → three: x 그대로, z = -y)
      const rx = o.mdy, ry = -o.mdx;
      ox = rx * o.ox; oz = -ry * o.ox; oy = o.oy;
      // 시선 고정: 머리가 움직인 만큼 고개를 반대로 돌려 GAIT.fix m 앞의 점을 계속 본다
      const cr = Math.cos(player.yaw), sr = Math.sin(player.yaw); // 카메라 오른쪽(player 좌표) = (cos yaw, sin yaw)
      const side = rx * o.ox * cr + ry * o.ox * sr;
      dy = side / GAIT.fix; dp = -oy / GAIT.fix + o.pitch; roll = o.roll; fov = o.fov;
    }
    camera.position.set(player.x + ox, player.h + oy + (neutral || !o ? 0 : o.oyi), -player.y + oz);
    camera.rotation.set(player.pitch + dp, player.yaw + dy, roll);
    if (this.fovK && this.fovK !== 1) fov = (2 * Math.atan(Math.tan((fov * Math.PI) / 360) * this.fovK) * 180) / Math.PI; // 「화면 비율」 위아래를 잘라 낸 만큼
    if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
    camera.updateMatrixWorld();
  }
}
