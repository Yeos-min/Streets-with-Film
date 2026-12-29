// 「3단계」 우산 쓴 행인: 반투명 단색 실루엣(예오스 결정). 보도를 양방향으로 걷고, 서로 뚫고 지나가지 않고, 차도로 나가지 않는다.
// 수치는 전부 Claude가 정했다(예오스 결정 아님).
//
// 길: 큰 교차로 네 모퉁이마다 "ㄱ"자 보도 길 하나(큰길 보도 → 모퉁이 → 옆길 보도). 길 양 끝은 T자 길 모퉁이를 돌아간 곳이라
//     큰길에서는 건물에 가려 안 보인다. 그 사이의 가게 문(불 켜진 가게)에서도 나오고 들어간다(문을 지나면 가게 유리에 가려 사라진다).
// 걷기: 왼쪽으로 붙어 걷고(일본 보도 습관), 앞사람을 따라가며 속도를 줄이고, 마주 오는 사람과는 서로 옆으로 비켜 간다.
// 걸음: 사람마다 걷기 동작의 원래 속도로 걷는다(빨리 돌리지 않는다). 걸음 위상은 걸은 거리로 정해서 발이 미끄러지지 않는다.
// 사람: Microsoft Rocketbox(MIT) 모델 9명의 윤곽만 쓴다(models/people.bin, 만드는 법은 models/build_people.py).
// 그리기: 몸은 평면 위의 반투명 단색 그림, 우산은 3D(예오스 결정). 몸은 한 장의 윤곽이라 몸 안에서 팔·다리가 겹친 자국이 없다.
//         몸 불투명도 0.7, 가장자리 흐림은 약하게(예오스 결정). 사람끼리 겹친 곳은 먼 사람부터 겹쳐 칠해서 조금 진해진다.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { SHADOW_U, SHADOW_DYN_LAYER, SHADOW_SELF_LAYER, shadowGLSL, shadowKey } from '../fx/shadow.js';
import { DS, at, hyAt, sub, norm } from './routes.js'; // 길 만들기
import { SMALL_ON } from '../fx/smalltex.js'; import { nowOpen, nowTrain } from '../life.js'; // 닫은 가게의 문과 열차가 끊긴 역 입구는 안 쓴다

export const MAXP = 72; // 그림 칸 수(8칸 × 9줄). 「행인 밀도」(2026-12-11) 도시에 72명을 넣으면서 32에서 늘렸다. 예전 거리는 28명 그대로
const O0 = 5.9;              // 걷는 선: 차도 가운데에서 5.9m(보도 4~7.5m의 가운데쯤)
const DMIN = -0.6, DMAX = 0.55; // 그 선에서 차도 쪽(-)·건물 쪽(+)으로 벗어날 수 있는 폭(가로등·전봇대·바깥 계단을 피한다)
const WMIN = -1.0, WMAX = 1.3;  // 나(걷는 사람)를 비켜 갈 때만 더 벌린다(가로등 기둥 가장자리는 선에서 -1.15m, 가게 앞면은 +1.85m)
const DOOR_D = 2.35;         // 가게 문: 건물 앞면(1.85) 안쪽
const SEP = 0.55;             // 사람 사이 최소 간격(몸 가운데끼리)
// 「선 차 비켜 걷기」(2026-12-13, 예오스: 행인이 서 있는 차를 옆으로 비켜 걷게) 서 있거나 천천히 움직이는 차(still m/s 아래: 꺾는 차, 막 떠나는 차)의 몸(차 길이를 따라 원 셋)에서 clr(m)만큼 떨어진 줄을 골라 걷는다.
//   걷는 줄 안(DMIN~DMAX)에 빈 줄이 없으면 건물 쪽 wall(m)까지, 찻길 쪽 out(m)까지 넓혀 차를 돌아간다. 지금 걷는 줄이 look(m) 안에서 막혔으면 차 앞 gap(m)에서 서서 옆으로 비킨 뒤 간다.
//   hard(m) 안으로는 들어가지 않는다(시험의 겹침 잣대는 0.95m). 돌아갈 줄이 없어 wait(초) 넘게 서 있으면 돌아선다. 수치는 Claude가 정했다
const CARS = { still: 1.5, clr: 1.2, hard: 1.03, wall: 1.15, out: 2.6, look: 5, step: 0.25, gap: 0.5, wait: 6, near: 2.6 }, CAR_N = Math.round(CARS.look / CARS.step) + 1;
// near(2026-12-14, Claude): 서 있는 차 몸(원 가운데)에서 이만큼 안에서 CARS.wait초 넘게 못 움직이면 돌아선다(차 몸 반지름 0.9m + 사람 0.3m + 걸음 여유)
const hidden = p => p.mode !== 'walk' && p.d > 1.85; // 가게 앞면(1.85) 안쪽: 유리 안이라 겹쳐도 안 보인다
const PEOPLE = await (await fetch(new URL('../models/people.json', import.meta.url))).json();
const KINDS = PEOPLE.people.map((_, i) => [i, 1]);
const UMB = ['#243050', '#45202c', '#4a4438', '#2c3f34', '#3f4757', '#505b6b', '#26262b', '#553a2e']; // 차분한 색. 밝은 색은 불빛을 받으면 흰색처럼 보여서 뺐다

function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const pickW = (r, list) => { let x = r() * list.reduce((a, p) => a + p[1], 0); for (const [v, w] of list) if ((x -= w) <= 0) return v; return list[0][0]; };

// ── 사람들 ──
export class Crowd {
  constructor(routes, seed = 3, n = 26) {
    this.routes = routes; this.n = n; this.seed = seed;
    this.wsum = routes.reduce((a, r) => a + r.L, 0);
    this.player = null; // [x, y] 걷는 사람(나)
    this.cars = null; // 「골목 차」 () → 차 목록. 있으면 행인이 차를 비킨다(main.js가 도시에서만 넣는다)
    this.umbP = 1; // 「날씨」 새로 나오는 사람이 우산을 쓸 확률(weather.js가 매 프레임 정한다)
    this.reset(seed);
  }
  reset(seed = this.seed) {
    this.rng = mulberry32(seed * 7919 + 17); this.ps = []; this.t = 0; this.acc = 0; this.spawnT = 0;
    // 처음 자리: 길 위에 고르게 흩어 놓는다(같은 시드면 같은 자리)
    for (let k = 0, tries = 0; this.routes.length && this.ps.length < this.n && tries < 500; tries++) {
      const r = this.pickRoute(), R = this.routes[r], s = 3 + this.rng() * (R.L - 6), dir = this.rng() < 0.5 ? 1 : -1;
      const p = this.make(r, s, dir, 'walk');
      if (!this.clear(p, 2.0)) continue;
      if (this.player && Math.hypot(p.x - this.player[0], p.y - this.player[1]) < 2.5) continue; // 내 자리에 겹쳐 나오지 않게
      this.goal(p, false); this.ps.push(p); k++;
    }
    this.advance(20, 1 / 30);
  }
  pickRoute() { let x = this.rng() * this.wsum; for (let i = 0; i < this.routes.length; i++) if ((x -= this.routes[i].w ?? this.routes[i].L) <= 0) return i; return 0; } // w: 「도시」 길마다의 무게(없으면 길이)
  /** gx: 역에서 나오는 사람(「역 앞」)이 시작하는 깊이(개찰 앞). 0이면 가게 문(DOOR_D). 역으로 들어가는 사람은 goal이 gd에 적는다 */
  make(r, s, dir, mode, gx = 0) {
    const g = this.rng, R = this.routes[r], keep = dir * R.sgn > 0 ? 1 : -1; // 자기 왼쪽이 건물 쪽이면 +
    const sc = 0.92 + g() * 0.14, kind = pickW(g, KINDS);
    const base = new THREE.Color().setHSL((216 + g() * 18) / 360, 0.22 + g() * 0.18, 0.11 + g() * 0.11, THREE.SRGBColorSpace);
    const umb = new THREE.Color(UMB[Math.floor(g() * UMB.length)]);
    const p = {
      r, s, dir, mode, gx, gd: 0, d: mode === 'exit' ? gx || DOOR_D : keep * (0.22 + g() * 0.25), keep, dPref: keep * (0.22 + g() * 0.25), dT: 0,
      v0: PEOPLE.people[kind].speed * sc * (0.95 + g() * 0.1), dv: 0, v: 0, scale: sc, kind, Ls: PEOPLE.people[kind].ls * sc, ph: g(), dist: 0,       // 보폭은 걷기 동작과 같아야 발이 안 미끄러진다
      base: [base.r, base.g, base.b], umb: [umb.r, umb.g, umb.b], ut: g(), hasUmb: false, uo: 0, x: 0, y: 0, hd: 0, stuck: 0, ghost: 0, goalS: 0, goalDoor: false, // ut: 우산을 쓸 비의 문턱, hasUmb·uo: 지금 썼나와 펴진 몫. 비가 그치면 하나둘 접고 오면 편다(2026-12-28. 전에는 나올 때 정한 대로라 비가 그친 뒤에도 쓰고 걸었다)
      // 2026-12-11 고침: 위 주석이 줄 가운데에 있어서 ghost 등이 빠졌고, 그 탓에 「날씨」를 넣은 뒤로 행인이 서로와 나를 비켜 가는 줄 고르기가 꺼져 있었다(ghost가 undefined라 `p.ghost <= 0`이 거짓)
    };
    p.dT = p.dPref; p.hasUmb = p.ut < this.umbP; p.uo = p.hasUmb ? 1 : 0;
    const q = at(R, s, p.d, new Float32Array(6));
    p.x = q[0]; p.y = q[1];
    p.hd = mode === 'exit' ? Math.atan2(-q[5], -q[4]) : Math.atan2(q[3] * dir, q[2] * dir);
    if (mode === 'walk') p.v = p.v0;
    return p;
  }
  clear(p, gap) { return !this.ps.some(o => o.r === p.r && Math.abs(o.s - p.s) < gap && Math.abs(o.d - p.d) < 1.2); }
  /** 갈 곳: 길 끝(안 보이는 곳) 또는 앞쪽의 가게 문 */
  goal(p, fromDoor) {
    const R = this.routes[p.r], ahead = R.doors.filter(ds => (ds - p.s) * p.dir > 6 && nowOpen(R.dh?.[ds])), G = nowTrain() ? R.gate : null; p.gd = 0;
    if (G && (G.s - p.s) * p.dir > 4 && ((p.dir > 0 ? R.L - G.s : G.s) < 8 || this.rng() < 0.7)) { p.goalS = G.s + (this.rng() - 0.5) * G.w; p.goalDoor = true; p.gd = G.d; return; } // 「역 앞」(2026-12-27) 역 앞 보도에서는 열에 일곱이 역으로 간다(Claude의 어림)
    if (ahead.length && this.rng() < (fromDoor ? 0.45 : 0.35)) { p.goalS = ahead[Math.floor(this.rng() * ahead.length)]; p.goalDoor = true; }
    else { p.goalS = p.dir > 0 ? R.L : 0; p.goalDoor = false; }
  }
  spawn() {
    if (!this.routes.length) return false;
    const g = this.rng, r = this.pickRoute(), R = this.routes[r];
    let p;
    if (R.gate && nowTrain() && g() < 0.6) { // 「역 앞」 개찰에서 나온다
      const G = R.gate, s = G.s + (g() - 0.5) * G.w, dr = g() < 0.5 ? 1 : -1; p = this.make(r, s, G.s < 8 ? 1 : G.s > R.L - 8 ? -1 : dr, 'exit', G.d); // 길 끝에 붙은 입구(건널목 옆 계단)에서는 길 쪽으로 나온다
      if (this.ps.some(o => o.r === r && o.mode !== 'walk' && Math.abs(o.s - s) < 0.9 && Math.abs(o.d - p.d) < 1.2)) return false;
      this.goal(p, true);
    } else if (R.doors.length && g() < 0.45) {
      const s = R.doors[Math.floor(g() * R.doors.length)], dir = g() < 0.5 ? 1 : -1; if (!nowOpen(R.dh?.[s])) return false;
      p = this.make(r, s, dir, 'exit');
      if (this.ps.some(o => o.r === r && Math.abs(o.s - s) < 2.2)) return false;
      this.goal(p, true);
    } else {
      const dir = g() < 0.5 ? 1 : -1, s = dir > 0 ? 0.3 : R.L - 0.3;
      if (R.gate && (dir > 0 ? R.gate.s : R.L - R.gate.s) < 8) return false; // 「역 앞」 입구가 길 끝에 붙어 있으면 그 끝에서는 아무도 나타나지 않는다(역에서 나온다)
      p = this.make(r, s, dir, 'walk');
      if (!this.clear(p, 2.5)) return false;
      this.goal(p, false);
    }
    if (this.cars && this.cars().some(c => !(c.up > 1.5) && Math.hypot(c.x - p.x, c.y - p.y) < 4)) return false; // 「골목 차」 차 위에 나타나지 않는다
    this.ps.push(p); return true;
  }
  /** 고정 간격(h초)으로 dt만큼 진행. 같은 시드·같은 시간이면 같은 장면. */
  advance(dt, h = 1 / 60) {
    for (const p of this.ps) { p.hasUmb = p.ut < this.umbP + (p.hasUmb ? 0.08 : -0.08); p.uo = Math.max(0, Math.min(1, p.uo + (p.hasUmb ? dt : -dt) / 0.9)); } // 우산을 펴고 접는 데 0.9초
    this.acc += dt;
    while (this.acc >= h) { this.step(h); this.acc -= h; this.t += h; }
  }
  step(h) {
    const ps = this.ps, q = this._q || (this._q = new Float32Array(6));
    // 사람이 모자라면 길 끝이나 가게 문에서 나온다(가끔씩)
    this.spawnT -= h;
    if (ps.length < this.n && this.spawnT <= 0) { this.spawn(); this.spawnT = 0.6 + this.rng() * 1.6; }
    for (const p of ps) {
      const R = this.routes[p.r];
      // 「육교」(2026-12-12) 높이가 다른 나는 없는 셈 친다: 육교 길(R.HY) 위의 사람은 내가 같은 높이일 때만, 땅 위의 사람은 내가 다리 위에 없을 때만 나를 비킨다
      const pl = !this.player ? null : R.HY ? (Math.abs((this.playerY ?? 0) - R.HY[Math.max(0, Math.min(R.n - 1, Math.round(p.s / DS)))]) < 1.2 ? this.player : null) : this.playerLift > 1.2 ? null : this.player;
      let vmax = p.v0, dT = p.dPref, urgent = false;
      if (p.mode === 'exit' || p.mode === 'enter') {
        // 문에서 나오기 전: 보도 앞뒤 2.8m에 사람(나 포함)이 없을 때까지 문 안에서 기다린다
        if (p.gx) { if (p.mode === 'exit' && p.d > 1.9 && p.d < 2.6 && this.cars && this.carLo(R, p, q, 10) > p.dPref) vmax = 0; } // 「역 앞」 역 입구는 넓게 트였다: 차만 본다
        else if (p.mode === 'exit' && p.d > DOOR_D - 0.3) {
          if (ps.some(o => o !== p && o.r === p.r && ((o.mode === 'walk' && Math.abs(o.s - p.s) < 2.8) || (o.mode === 'enter' && Math.abs(o.goalS - p.s) < 3)))) vmax = 0; // 들어오는 사람이 먼저
          if (pl && Math.hypot(pl[0] - p.x, pl[1] - p.y) < 2.5) vmax = 0;
          if (this.cars && this.carLo(R, p, q, 10) > p.dPref) vmax = 0; // 「골목 차」 차가 문 앞을 지나는 동안에는 문 안에서 기다린다
        }
        // 문을 드나드는 동안에는 멈추지 않는다(사람 사이 간격은 아래 「단단한 간격」이 지킨다)
      } else if (p.mode === 'walk' && p.ghost <= 0) {
        // 나(걷는 사람)의 자리를 길 좌표로: 앞으로 plRel, 옆으로 dp
        let plRel = -1e9, dp = 0;
        if (pl) {
          at(R, p.s, 0, q);
          const rx = pl[0] - q[0], ry = pl[1] - q[1];
          plRel = (rx * q[2] + ry * q[3]) * p.dir; dp = rx * q[4] + ry * q[5];
          if (dp < WMIN - 0.7 || dp > WMAX + 0.7) plRel = -1e9;     // 보도 밖(차도·가게 안)이면 상관없다
        }
        const plAhead = plRel > -1.2 && plRel < 3.5;                  // 막 지나친 동안에도 넓게 쓴다
        // 가까운 사람: 옆 걸음을 고를 때 쓰고, 같은 줄에 있으면 속도를 줄인다
        const near = this._near || (this._near = []); near.length = 0;
        for (const o of ps) {
          if (o === p || o.r !== p.r) continue;
          const rel = (o.s - p.s) * p.dir; if (rel <= -0.4 || rel > 6) continue;
          const on = o.dir !== p.dir && o.mode === 'walk', lat = Math.abs(o.d - p.d);
          if (rel > 0 && lat < (on ? 0.7 : 0.65)) {                         // 같은 줄(옆으로 비켜 가는 목표 간격 0.8·0.72보다 조금 좁게)
            if (!on && !(o.mode !== 'walk' && (o.v < 0.15 || o.d > DMAX + 0.25))) vmax = Math.min(vmax, Math.max(0, rel - 1.1) * 1.6); // 앞사람을 따라간다(문 앞에서 비켜 서 있는 사람은 옆으로 돌아간다)
            else vmax = Math.min(vmax, Math.max(0, rel - 0.9) * 1.2);       // 마주 오는 사람이 같은 줄이면 멈춰 서며 비킨다
          }
          // 좁은 곳(내 옆)에 마주 오는 사람이 먼저 들어와 있으면, 나는 그 앞 2m에서 기다린다
          if (on && plAhead && plRel > 0.5 && rel - plRel > -0.6 && rel - plRel < Math.min(3, plRel)) vmax = Math.min(vmax, Math.max(0, plRel - 2.0) * 1.5);
          if (rel <= 5) {
            const w = (on ? 5 : o.mode !== 'walk' ? 3 : o.v0 < p.v0 - 0.08 ? 2.5 : 0.4) * (1.4 - Math.max(0, rel) / 5);
            near.push(o.d, on ? 0.8 : 0.72, w);
          }
        }
        if (this.wait) for (const o of this.wait) { if (!o.street || Math.abs(o.x - p.x) > 7 || Math.abs(o.y - p.y) > 7) continue; at(R, p.s, 0, q); const rx = o.x - q[0], ry = o.y - q[1], rel = (rx * q[2] + ry * q[3]) * p.dir; if (rel > -0.4 && rel < 6) near.push(rx * q[4] + ry * q[5], 0.62, 3 * (1.4 - Math.max(0, rel) / 5)); } // 버스 정류장에 줄 선 사람(people/busstop.js)
        if (plRel > -0.2 && plRel < 1.2 && Math.abs(p.d - dp) < 0.62) vmax = 0;
        // 옆 걸음 고르기: 왼쪽 습관(dPref)과 지금 자리에 가깝고, 앞사람·마주 오는 사람·나와는 떨어진 곳
        let lo = plAhead ? WMIN : DMIN, hi = plAhead ? WMAX : DMAX, carNear = false;
        if (R.lim) { lo = Math.max(lo, -R.lim); hi = Math.min(hi, R.lim); } // 「육교」 계단 폭 안에서만 비킨다(다리 밑을 지나는 차는 비키지 않는다)
        else if (this.cars) { const need = this.carLo(R, p, q, 18, CARS.still); if (need > lo) { lo = need; if (hi < lo) hi = lo; carNear = true; } } // 「골목 차」 차가 오면 벽 쪽으로 붙는다(서 있는 차는 아래 「선 차 비켜 걷기」가 본다)
        const SC = this.cars && !R.lim ? this.stopped(R, p) : null; // 「선 차 비켜 걷기」 가까이 서 있는 차
        let bc = 1e9, bf = 99;
        for (let pass = 0; pass < 2; pass++) {
        if (pass) { if (!SC || bf > 90) break; lo = Math.min(lo, -CARS.out); hi = Math.max(hi, CARS.wall); bc = 1e9; } // 걷는 줄 안에 빈 줄이 없다: 넓혀서 다시 고른다
        for (let c = lo; c <= hi + 1e-6; c += 0.05) {
          let cost = 0.5 * Math.abs(c - p.dPref) + 0.4 * Math.abs(c - p.d) + 0.25 * Math.abs(c - p.dT); // 한번 고른 줄을 쉽게 바꾸지 않는다
          for (let k = 0; k < near.length; k += 3) { const sep = Math.abs(c - near[k]); if (sep < near[k + 1]) cost += (near[k + 1] - sep) * near[k + 2]; }
          if (plRel > -0.4 && plRel < 3.5) { const sep = Math.abs(c - dp); if (sep < 0.65) cost += (0.65 - sep) * 12; } // 이미 지나친 나는 신경 쓰지 않는다
          let fr = 99; if (SC) { fr = this.carFree(SC, c, CARS.clr); if (fr < 90) cost += 8 + (CARS.look - fr) * 2; }
          if (cost < bc) { bc = cost; dT = c; bf = fr; }
        }
        }
        urgent = (plRel > -0.4 && plRel < 2.2 && Math.abs(dp - p.d) < 0.7) || (carNear && p.d < lo - 0.05); // 코앞이면 빨리 비킨다
        if (SC) { vmax = this.carHold(SC, p, vmax, bf); if (this._cur) urgent = true; }
      } else if (p.mode === 'walk' && this.cars && !R.lim) {
        // 「골목 차」(2026-12-12 고침, 예오스: 골목에 선 차와 행인이 겹친다) 서로 막혀서 잠깐 사람을 무시하는 동안(ghost)에도 차는 비킨다.
        // 전에는 차도 무시해서, 사람이 비키기를 기다리며 서 있던 차의 옆구리로 걸어 들어갔다. 차 몸이 바로 앞(1.2m 안)이면 선다
        const need = this.carLo(R, p, q, 18, CARS.still); if (need > -9) { dT = Math.max(dT, need); urgent = p.d < need - 0.05; }
        const SC = this.stopped(R, p); // 「선 차 비켜 걷기」 사람은 무시해도 서 있는 차는 돌아간다
        if (SC) {
          let lo = Math.max(DMIN, need), hi = Math.max(DMAX, lo), bc = 1e9, bf = 99;
          for (let pass = 0; pass < 2; pass++) {
            if (pass) { if (bf > 90) break; lo = Math.min(lo, -CARS.out); hi = Math.max(hi, CARS.wall); bc = 1e9; }
            for (let c = lo; c <= hi + 1e-6; c += 0.05) { let cost = 0.5 * Math.abs(c - p.dPref) + 0.4 * Math.abs(c - p.d) + 0.25 * Math.abs(c - p.dT); const fr = this.carFree(SC, c, CARS.clr); if (fr < 90) cost += 8 + (CARS.look - fr) * 2; if (cost < bc) { bc = cost; dT = c; bf = fr; } }
          }
          vmax = this.carHold(SC, p, vmax, bf); if (this._cur) urgent = true;
        }
        const hx = q[2] * p.dir, hy = q[3] * p.dir;
        for (const c of this.cars()) { if (c.up > 1.5 || Math.abs(c.x - p.x) > 5 + (c.ks ? c.ex : 0) || Math.abs(c.y - p.y) > 5 + (c.ks ? c.ex : 0)) continue; const ux = Math.cos(c.h), uy = Math.sin(c.h);
          for (const k of c.ks || [-1.45 - (c.ex || 0), 0, 1.45 + (c.ex || 0)]) { const rx = c.x + ux * k - p.x, ry = c.y + uy * k - p.y; if (Math.hypot(rx, ry) < 1.2 + (c.wd || 0) && rx * hx + ry * hy > 0) vmax = 0; } }
      }
      // 목표점으로 향하는 방향(길 좌표 s, d)
      let ts, td;
      if (p.mode === 'exit') { ts = p.s + p.dir * 2.2; td = p.dPref; if (p.d <= WMAX) p.mode = 'walk'; } // 보도 걷는 폭에 들어서면 걷는 사람과 같이 비켜 간다
      else if (p.mode === 'enter') { ts = p.goalS; td = (p.gd || DOOR_D) + 0.3; }
      else {
        ts = p.s + p.dir * 3; td = dT;
        if (p.goalDoor && (p.goalS - p.s) * p.dir < 1.7) p.mode = 'enter';
      }
      p.dT = dT;
      const us = ts - p.s, ud = td - p.d, ul = Math.hypot(us, ud) || 1;
      p.v += Math.max(-3.0 * h, Math.min(1.4 * h, Math.min(vmax, p.v0) - p.v));
      p.v = Math.max(0, p.v);
      let ds, dd;
      if (p.mode === 'walk') { ds = p.dir * p.v * h; const e = td - p.d, hurry = urgent || p.v < 0.6 * p.v0, cap = hurry ? 0.65 : 0.5, ac = (hurry ? 4 : 1.5) * h, w = Math.abs(e) < 0.02 ? 0 : Math.max(-cap, Math.min(cap, e * (hurry ? 4 : 2))); p.dv += Math.max(-ac, Math.min(ac, w - p.dv)); dd = p.dv * h; } // 천천히 비켜서기 시작하고 천천히 멈춘다(갈지자 방지) // 옆으로 비켜서기는 멈춰 있어도 한다
      else { ds = (us / ul) * p.v * h; dd = (ud / ul) * p.v * h; }
      // 단단한 간격: 다른 사람(과 나)에게 SEP보다 가까워지는 움직임은 버리고 옆으로 미끄러지게 한다(서로 뚫고 지나가지 않는다)
      if (!hidden(p)) {
        const push = (os, od) => {
          const ex = p.s - os, ed = p.d - od, e = Math.hypot(ex, ed);
          if (e < 1e-6 || Math.hypot(ex + ds, ed + dd) >= SEP) return;
          const ux = ex / e, uy = ed / e, toward = ds * ux + dd * uy;
          if (toward < 0) { ds -= toward * ux; dd -= toward * uy; }
        };
        let pls = 0, pld = 0;
        if (pl) { at(R, p.s, 0, q); const rx = pl[0] - q[0], ry = pl[1] - q[1]; pls = p.s + rx * q[2] + ry * q[3]; pld = rx * q[4] + ry * q[5]; }
        for (let it = 0; it < 2; it++) {                         // 두 번: 한 사람을 피하다 다른 사람 쪽으로 밀리지 않게
          for (const o of ps) if (o !== p && o.r === p.r && !hidden(o) && Math.abs(o.s - p.s) < 1.5) push(o.s, o.d);
          if (pl) push(pls, pld);
        }
      }
      if (p.mode === 'walk' && this.cars && !R.lim) { // 「선 차 비켜 걷기」 서 있는 차의 몸 안(hard)으로 다가가는 걸음은 버린다(옆걸음은 멀어지는 쪽이면 둔다)
        const SC = this._sc; if (SC && SC.length && SC.who === p) {
          const d0 = this.carDist(SC, at(R, p.s, p.d, q)); let d1 = this.carDist(SC, at(R, p.s + ds, p.d + dd, q));
          if (d1 < CARS.hard && d1 < d0) { ds = 0; d1 = this.carDist(SC, at(R, p.s, p.d + dd, q)); if (d1 < CARS.hard && d1 < d0) dd = 0; }
        }
      }
      p.s += ds; p.d += dd;
      if (p.mode === 'walk') { p.dv = dd / h; p.d = R.lim ? Math.max(-R.lim, Math.min(R.lim, p.d)) : Math.max(WMIN, Math.min(WMAX, p.d)); p.v = Math.min(p.v, Math.max(0, ds * p.dir / h)); }
      const side = p.mode === 'walk' ? p.dv * h : dd;
      at(R, p.s, p.d, q);
      const mx = q[0] - p.x, my = q[1] - p.y, m = Math.hypot(mx, my);
      if (m > 1e-5) {
        // 보는 방향: 움직인 방향. 단 옆걸음만 할 때는 길 방향을 크게 벗어나지 않는다.
        const fw = Math.max(p.v, 0.5) * h, want = p.mode === 'walk' ? Math.atan2(q[3] * p.dir * fw + q[5] * side, q[2] * p.dir * fw + q[4] * side) : Math.atan2(my, mx); let da = want - p.hd; da = Math.atan2(Math.sin(da), Math.cos(da));
        p.hd += da * Math.min(1, 4 * h);
      }
      p.x = q[0]; p.y = q[1]; p.dist += m;
      // 오래 막히면(서로 마주 보고 멈춤) 잠깐 서로 무시한다
      if (p.v < 0.05 && p.mode === 'walk') { if ((p.stuck += h) > 8) { p.ghost = 2; p.stuck = 0; } } else p.stuck = 0;
      if (p.ghost > 0) p.ghost -= h;
      // 「선 차 비켜 걷기」 돌아갈 줄이 없어 차 앞에서 오래 서 있으면 돌아선다(차는 사람을 기다리고 사람은 차를 기다려 둘 다 서 있지 않게)
      // 2026-12-14 고침(simtest에서 D 골목을 꺾던 차가 88초 선 것): 돌아갈 줄을 찾았어도(this._blk가 아니어도) 서 있는 차 몸 곁(CARS.near 안)에서 못 움직이면 돌아선다.
      //   행인이 차 코앞에서 찻길 쪽 줄(dT)로 비키려 했지만, 그 줄로 가는 걸음이 꺾다 선 차 몸에 다가가는 쪽이라 「몸 안으로 다가가는 걸음은 버린다」에 막혀 서 있었다. 차는 그 행인을 기다렸다
      const held = this._sc && this._sc.who === p && this._sc.length > 0 && this.carDist(this._sc, [p.x, p.y]) < CARS.near;
      if (p.mode === 'walk' && (this._blk === p || held) && p.v < 0.05) { if ((p.carT = (p.carT || 0) + h) > CARS.wait) { p.carT = 0; p.dir = -p.dir; p.keep = -p.keep; p.dPref = -p.dPref; this.goal(p, false); this.turned = (this.turned || 0) + 1; } } else if (p.carT) p.carT = Math.max(0, p.carT - h);
      p.dead = (p.mode === 'walk' && !p.goalDoor && (p.goalS - p.s) * p.dir <= 0) || (p.mode === 'enter' && p.d > (p.gd || DOOR_D) + 0.05) || p.s < -0.5 || p.s > R.L + 0.5;
    }
    if (ps.some(p => p.dead)) this.ps = ps.filter(p => !p.dead);
  }
  /** 「골목 차」(2026-12-11) 가까운 차를 비키려면 걷는 줄에서 건물 쪽으로 얼마나 붙어야 하는가(차 옆면 + 0.45m, 0.75m까지). 비킬 차가 없으면 -9.
   *  (2026-12-11 바꿈: 벽 쪽으로 0.95m까지, 차 옆면 + 0.5m) 차에서 보아 뒤 4m부터 앞 ahead m까지의 사람만 비킨다. 큰길의 차는 보도에서 멀어서 값이 작게 나오므로 따로 가리지 않는다. cars: () → 차 목록({x, y, h}) */
  carLo(R, p, q, ahead, minV = -1) { // minV: 이 속도 아래로 서 있는 차는 빼고 본다(「선 차 비켜 걷기」가 따로 본다)
    let need = -9; at(R, p.s, 0, q);
    for (const c of this.cars()) { if (c.up > 1.5 || c.ent /* 지하철 출입구의 벽(sim.js): 「선 차 비켜 걷기」만 본다 */) continue;
      if (c.v < minV) continue;
      const rx = c.x - q[0], ry = c.y - q[1]; if (Math.abs(rx) > 16 || Math.abs(ry) > 16) continue;
      // 2026-12-12 고침(예오스: 골목에 선 차와 행인이 겹친다): 차 가운데만 보지 않고 차 몸(앞·가운데·뒤)에서 가장 벽 쪽으로 나온 곳을 본다. 꺾다 멈춘 차는 걷는 줄을 비스듬히 가로막는다
      const e9 = c.ks ? 4.39 : 1.45, ux = Math.cos(c.h) * e9, uy = Math.sin(c.h) * e9, dpc = Math.max(rx * q[4] + ry * q[5], (rx + ux) * q[4] + (ry + uy) * q[5], (rx - ux) * q[4] + (ry - uy) * q[5]); if (dpc < -4.2 || dpc > 1.6) continue;
      const fwd = -(rx * Math.cos(c.h) + ry * Math.sin(c.h)); if (fwd < (c.ks ? -7 : -4) || fwd > ahead) continue;
      if (minV > 0 && fwd < 4 && p.d < Math.min(rx * q[4] + ry * q[5], (rx + ux) * q[4] + (ry + uy) * q[5], (rx - ux) * q[4] + (ry - uy) * q[5]) - 0.5) continue; // 「선 차 비켜 걷기」 차를 찻길 쪽으로 돌아가는 중이면(차가 나와 벽 사이에 있다) 벽 쪽으로 붙으려고 차를 가로지르지 않는다
      need = Math.max(need, Math.min(0.95, dpc + 0.85 + (c.wd || 0) + 0.5)); // 2026-12-11 예오스: 사람이 더 벽 쪽으로 붙는다(0.75 → 0.95m, 차 옆면에서 0.45 → 0.5m, 차 앞 13 → 18m부터)
    }
    return need;
  }
  /** 「선 차 비켜 걷기」 p 둘레(9m)에 서 있는 차의 몸(원 셋의 가운데 [x, y, …])과, p가 갈 길의 앞 CARS.look(m)을 CARS.step마다 적어 둔다(this._ah: 걷는 줄 위의 점과 건물 쪽 방향). 없으면 null */
  stopped(R, p) {
    const o = this._sc || (this._sc = []); o.length = 0; o.who = p; this._blk = null;
    for (const c of this.cars()) { const e9 = c.ks ? 3 : 0; if (c.up > 1.5 || c.v >= CARS.still || Math.abs(c.x - p.x) > 9 + e9 || Math.abs(c.y - p.y) > 9 + e9) continue; if (c.ks) { const u = Math.cos(c.h), w = Math.sin(c.h); for (const k of c.ks) for (const l of [0.4, -0.4]) o.push(c.x + u * k - w * l, c.y + w * k + u * l); continue; } /* 버스: 길고 넓어서 원 열넷 */ const ux = Math.cos(c.h) * 1.45, uy = Math.sin(c.h) * 1.45; o.push(c.x - ux, c.y - uy, c.x, c.y, c.x + ux, c.y + uy); }
    if (!o.length) return null;
    const A = this._ah || (this._ah = new Float32Array(4 * CAR_N)), q = this._q2 || (this._q2 = new Float32Array(6));
    for (let k = 0; k < CAR_N; k++) { at(R, p.s + p.dir * k * CARS.step, 0, q); A[4 * k] = q[0]; A[4 * k + 1] = q[1]; A[4 * k + 2] = q[4]; A[4 * k + 3] = q[5]; }
    return o;
  }
  /** 걷는 줄에서 옆으로 c만큼 벗어난 줄을 따라 앞으로 갈 때, 서 있는 차의 몸에서 clr 안으로 처음 들어가는 거리(m). 안 막히면 99 */
  carFree(SC, c, clr) {
    const A = this._ah, r2 = clr * clr;
    for (let k = 0; k < CAR_N; k++) { const x = A[4 * k] + A[4 * k + 2] * c, y = A[4 * k + 1] + A[4 * k + 3] * c; for (let j = 0; j < SC.length; j += 2) { const dx = x - SC[j], dy = y - SC[j + 1]; if (dx * dx + dy * dy < r2) return k * CARS.step; } }
    return 99;
  }
  /** 점 q([x, y])에서 서 있는 차의 몸(원 가운데)까지 가장 가까운 거리 */
  carDist(SC, q) { let m = 1e9; for (let j = 0; j < SC.length; j += 2) { const d = Math.hypot(q[0] - SC[j], q[1] - SC[j + 1]); if (d < m) m = d; } return m; }
  /** 지금 걷는 줄(p.d)이 앞에서 막혔으면 차 앞 CARS.gap(m)에서 서게 속도를 줄인다(옆으로 비킨 뒤 간다). 고른 줄도 막혔으면(bf < 90) this._blk = p(오래 서 있으면 돌아선다) */
  carHold(SC, p, vmax, bf) {
    const f = this.carFree(SC, p.d, CARS.hard + 0.04);
    if (f === 0) { const A = this._ah, at = k => this.carDist(SC, [A[4 * k] + A[4 * k + 2] * p.d, A[4 * k + 1] + A[4 * k + 3] * p.d]); if (at(2) > at(0) + 0.02) { this._cur = true; return vmax; } } // 이미 차 몸 가까이에 있다(차가 다가와 섰다): 앞으로 가는 쪽이 차에서 멀어지면 서 있지 말고 빠져나간다
    if (f < 90) vmax = Math.min(vmax, Math.max(0, f - CARS.gap) * 1.6);
    this._cur = f < 90; if (f < 90 && bf < 90) this._blk = p;
    return vmax;
  }
  legU(p, i) { const c = p.dist / (2 * p.Ls) + p.ph + 0.5 * i; return c - Math.floor(c); }
}

// ── 그리기 ──
// 몸: 매 프레임, 사람마다 지금 보이는 방향·지금 걸음 그대로 작은 그림 한 칸을 그리고(단색 윤곽), 가장자리를 흐린 다음, 나를 향하는 세로 판에 붙인다.
//     미리 구운 방향별 그림을 고르지 않으므로 방향이나 걸음이 툭 바뀌지 않는다. 결과는 여전히 평면 위의 반투명 단색 그림이다.
// 우산: 3D 그대로.
const TILES = MAXP + 40, COLS = 8, ROWS = TILES / COLS, TW = 160, TH = 200, SW = 1.6, SH = 2.0, Y0 = -0.12; // 칸 수, 칸 하나의 픽셀, 칸이 덮는 폭·높이(m), 칸 아래 끝 높이

const STAND = 0.36; // 서 있는 모습: 발이 엇갈리는 순간의 두 장(반 걸음 차이)을 반씩 섞으면 두 다리가 곧게 모인다
export async function loadWalkers(url, opt = {}) {
  const gltf = await new GLTFLoader().loadAsync(url);
  const root = gltf.scene; root.updateMatrixWorld(true);
  const info = root.getObjectByName('walkers')?.userData || {};
  const HIP = info.hip || [0, 0.09, 0.86], H0 = info.h0 || 0.9;
  let umbGeo = null;
  root.traverse(o => { if (o.isMesh && o.name === 'umbrella') { umbGeo = o.geometry.clone(); umbGeo.applyMatrix4(o.matrixWorld); } });
  const bin = await (await fetch(new URL('people.bin', url))).arrayBuffer();
  const U = { alpha: opt.alpha ?? 0.7, soft: opt.soft ?? 0.007, umb: opt.umb ?? true, amb: 1, lightK: 1, sat: 1 /* 윤곽 색의 채도(main.js 색감) */ }; // amb·lightK: 「낮과 밤」 둘레 밝기와 가로등·가게 불빛 세기 // umb: 우산을 든다. 끄면 팔을 흔들며 걷는다(people.bin의 뒤 절반)
  const group = new THREE.Group(), NF = PEOPLE.frames;

  // ── 1) 사람 윤곽을 칸마다 그린다 ──
  const mt = new THREE.DataTexture(new Uint16Array(bin, PEOPLE.mat, PEOPLE.matW * PEOPLE.matH * 4), PEOPLE.matW, PEOPLE.matH, THREE.RGBAFormat, THREE.HalfFloatType); mt.needsUpdate = true;
  const rt = samples => new THREE.WebGLRenderTarget(COLS * TW, ROWS * TH, { format: THREE.RedFormat, depthBuffer: false, samples, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const rtA = rt(SMALL_ON ? 2 : 4), rtB = rt(0), rtC = rt(0); rtC.texture.generateMipmaps = true; rtC.texture.minFilter = THREE.LinearMipmapLinearFilter;
  const tileScene = new THREE.Scene(), tileCam = new THREE.Camera();
  const tileMat = new THREE.ShaderMaterial({
    uniforms: { uM: { value: mt } }, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `
uniform sampler2D uM; attribute vec4 bi, bw; attribute vec4 iT; attribute vec4 iF; // iT = 화면 오른쪽의 (앞, 오른쪽) 성분, 칸 번호 / iF = 앞 장 줄, 뒷 장 줄, 섞는 비율
vec4 row(float b, float r) { return mix(texelFetch(uM, ivec2(int(b) * 3 + int(r), int(iF.x)), 0), texelFetch(uM, ivec2(int(b) * 3 + int(r), int(iF.y)), 0), iF.z); }
void main() {
  vec4 p = vec4(position, 1.0); vec3 q = vec3(0.0);
  for (int i = 0; i < 4; i++) { float b = floor(bi[i] + 0.5); q += bw[i] * vec3(dot(row(b, 0.0), p), dot(row(b, 1.0), p), dot(row(b, 2.0), p)); }
  vec2 uv = vec2((q.x * iT.x + q.z * iT.y) / ${SW.toFixed(3)} + 0.5, (q.y - (${Y0.toFixed(3)})) / ${SH.toFixed(3)});
  float c = mod(iT.z, ${COLS}.0), r = floor(iT.z / ${COLS}.0);
  gl_Position = vec4((vec2(c, r) + uv) / vec2(${COLS}.0, ${ROWS}.0) * 2.0 - 1.0, 0.0, 1.0);
}`,
    fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }',
  });
  const kinds = PEOPLE.people.map(P => {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(bin, P.pos, P.nv * 3), 3));
    g.setAttribute('bi', new THREE.BufferAttribute(new Uint8Array(bin, P.bi, P.nv * 4), 4));
    g.setAttribute('bw', new THREE.BufferAttribute(new Uint8Array(bin, P.bw, P.nv * 4), 4, true));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, P.idx, P.ni), 1));
    const at = k => { const a = new THREE.InstancedBufferAttribute(new Float32Array(TILES * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; };
    const iT = at('iT'), iF = at('iF'); g.instanceCount = 0;
    const m = new THREE.Mesh(g, tileMat); m.frustumCulled = false; tileScene.add(m);
    return { g, iT, iF, n: 0 };
  });
  // ── 2) 가장자리를 흐린다(가로 → 세로) ──
  const blurMat = new THREE.ShaderMaterial({
    uniforms: { t: { value: null }, d: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D t; uniform vec2 d; varying vec2 v;
void main() { float s = 0.0, w = 0.0; for (int i = -6; i <= 6; i++) { float x = float(i) * 0.45, g = exp(-0.5 * x * x); s += g * texture2D(t, v + d * x).r; w += g; } gl_FragColor = vec4(s / w); }`,
  });
  const fsq = new FullScreenQuad(blurMat);
  // 「칸 그리기 줄이기」(2026-12-29, 최적화): 이 그림판(1280×2800)을 매 프레임 통째로 그리고 두 번 흐리는 데, 예오스 컴퓨터(RTX 4080 SUPER)에서 한 프레임 7.5ms 가운데 3.5ms가 들었다. 거리 전체를 그리는 것(2.7ms)보다 컸다.
  //  ① 쓰는 줄까지만 그린다: 사람 76명이면 열네 줄 가운데 열 줄. 흐림이 번지는 몇 화소만큼 더 그리고, 안 쓰게 된 줄은 한 번 지워서, 쓰는 칸과 작은 그림(밉맵)은 통째로 그릴 때와 같다.
  //  ② 흐림: 0.3화소 간격으로 열세 번 읽던 것을, 같은 값이 나오는 화소 단위의 무게로 바꿔 다섯 번(흐림 0.007일 때) 읽는다. 그래픽카드가 사이 값을 256단계로 끊어 읽던 것만큼만 다르다(8비트 그림에서 0~1단계).
  //  ?ptile=0이면 예전대로(견줄 때)
  U.lean = typeof location === 'undefined' || new URLSearchParams(location.search).get('ptile') !== '0'; const W9 = COLS * TW, H9 = ROWS * TH, RMAX = 6;
  const tapMat = new THREE.ShaderMaterial({
    uniforms: { t: { value: null }, ax: { value: new THREE.Vector2(1, 0) }, w: { value: new Float32Array(RMAX + 1) } }, depthTest: false, depthWrite: false,
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D t; uniform vec2 ax; uniform float w[${RMAX + 1}];
void main() { ivec2 p = ivec2(gl_FragCoord.xy), a = ivec2(ax), m = textureSize(t, 0) - 1; float s = w[0] * texelFetch(t, p, 0).r; for (int i = 1; i <= ${RMAX}; i++) { if (w[i] == 0.0) continue; s += w[i] * (texelFetch(t, clamp(p + a * i, ivec2(0), m), 0).r + texelFetch(t, clamp(p - a * i, ivec2(0), m), 0).r); } gl_FragColor = vec4(s); }`,
  });
  const fsq2 = new FullScreenQuad(tapMat); let softW = -1, tapR = 0, lastC = 0;
  /** 흐림 U.soft일 때 화소마다의 무게(가운데와 한쪽). 열세 번 읽기의 자리 i × 0.45 × (흐림 × 100화소)를 두 이웃 화소에 나눠 싣는다. 여섯 화소를 넘으면 예전 셰이더를 쓴다 */
  function taps() { if (softW === U.soft) return tapR; softW = U.soft; const W = tapMat.uniforms.w.value.fill(0), dp = (U.soft * TW) / SW; let sum = 0, R = 0; const A = new Float64Array(2 * RMAX + 4); for (let i = -6; i <= 6; i++) { const x = i * 0.45, g = Math.exp(-0.5 * x * x), o = x * dp, j = Math.floor(o), f = o - j; sum += g; if (Math.abs(j) > RMAX || Math.abs(j + 1) > RMAX) { if (f > 0 || Math.abs(j) > RMAX) return (tapR = -1); } A[j + RMAX + 1] += g * (1 - f); if (f > 0) A[j + RMAX + 2] += g * f; }
    for (let j = 0; j <= RMAX; j++) { W[j] = (j ? (A[RMAX + 1 + j] + A[RMAX + 1 - j]) / 2 : A[RMAX + 1]) / sum; if (W[j] > 0) R = j; } return (tapR = R); }
  const band = (rt, y0, y1) => { rt.scissorTest = true; rt.scissor.set(0, y0, W9, Math.max(0, y1 - y0)); };
  function drawTiles(renderer, n = TILES) {
    const prev = renderer.getRenderTarget(), ac = renderer.autoClear, cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha();
    renderer.autoClear = false; renderer.setClearColor(0x000000, 0);
    const R = U.lean ? taps() : -1;
    if (R < 0) { for (const r of [rtA, rtB, rtC]) r.scissorTest = false; lastC = H9; // 예전대로: 통째로
      renderer.setRenderTarget(rtA); renderer.clear(); renderer.render(tileScene, tileCam);
      blurMat.uniforms.t.value = rtA.texture; blurMat.uniforms.d.value.set(U.soft / SW / COLS, 0); renderer.setRenderTarget(rtB); fsq.render(renderer);
      blurMat.uniforms.t.value = rtB.texture; blurMat.uniforms.d.value.set(0, U.soft / SH / ROWS); renderer.setRenderTarget(rtC); fsq.render(renderer);
    } else { const m = R + 2, top = Math.ceil(n / COLS) * TH, hC = n ? Math.min(H9, top + m) : 0, hA = n ? Math.min(H9, top + 2 * m) : 0; // 쓰는 줄 위로 흐림이 번지는 만큼 더
      if (lastC > hC) { band(rtC, hC, lastC); renderer.setRenderTarget(rtC); renderer.clear(); } // 안 쓰게 된 줄을 지운다(작은 그림에 옛 사람이 섞이지 않게)
      if (n) { band(rtA, 0, hA); renderer.setRenderTarget(rtA); renderer.clear(); renderer.render(tileScene, tileCam);
        tapMat.uniforms.t.value = rtA.texture; tapMat.uniforms.ax.value.set(1, 0); band(rtB, 0, hA); renderer.setRenderTarget(rtB); fsq2.render(renderer);
        tapMat.uniforms.t.value = rtB.texture; tapMat.uniforms.ax.value.set(0, 1); band(rtC, 0, hC); renderer.setRenderTarget(rtC); fsq2.render(renderer); }
      lastC = hC; }
    renderer.setRenderTarget(prev); renderer.autoClear = ac; renderer.setClearColor(cc, ca);
  }

  // ── 3) 판에 붙인다 ──
  const quad = new THREE.InstancedBufferGeometry();
  quad.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
  quad.setIndex([0, 1, 2, 0, 2, 3]);
  const A = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(TILES * n), n); a.setUsage(THREE.DynamicDrawUsage); quad.setAttribute(k, a); return a; };
  const iPos = A(4, 'iPos'), iCol = A(4, 'iCol'), iY = A(1, 'iY'); // iPos = x, z, 칸 번호, 크기 / iCol = rgb, 사라짐 / iY = 발 높이(「보도 단차」)
  quad.instanceCount = 0;
  const bodyMat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTex: { value: null }, uAlpha: { value: U.alpha }, uShadeK: { value: 1 }, uShDir: { value: new THREE.Vector3(0, 1, 0) } }]),
    vertexShader: shadowGLSL() + `uniform float uShadeK; uniform vec3 uShDir;
attribute vec4 iPos; attribute vec4 iCol; attribute float iY; varying vec2 vUv; varying vec4 vCol;
#include <fog_pars_vertex>
void main() {
  vec2 P = iPos.xy; float s = iPos.w;
  vec2 c = cameraPosition.xz - P; c /= max(1e-4, length(c));
  vec3 rgt = vec3(c.y, 0.0, -c.x);
  vec3 wp = vec3(P.x, 0.0, P.y) + rgt * position.x * ${SW.toFixed(3)} * s + vec3(0.0, (position.y * ${SH.toFixed(3)} + (${Y0.toFixed(3)})) * s + iY, 0.0);
  vUv = (vec2(mod(iPos.z, ${COLS}.0), floor(iPos.z / ${COLS}.0)) + vec2(position.x + 0.5, position.y)) / vec2(${COLS}.0, ${ROWS}.0);
  vCol = iCol; vCol.rgb *= mix(uShadeK, 1.0, sunShade(vec3(iPos.x, iY + 1.1, iPos.y) + uShDir * 0.6, uShDir)); // 건물 그늘에 선 사람은 볕의 몫만큼 어둡다. 제 그림자 판보다 앞에서 읽는다
  vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
    fragmentShader: `
uniform sampler2D uTex; uniform float uAlpha; varying vec2 vUv; varying vec4 vCol;
#include <fog_pars_fragment>
void main() {
  float a = texture2D(uTex, vUv).r;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vCol.rgb, a * uAlpha * vCol.a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`,
    transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide,
  });
  bodyMat.uniforms.uTex.value = rtC.texture; Object.assign(bodyMat.uniforms, SHADOW_U);
  /** 그늘에 선 사람의 밝기(볕에 선 사람을 1로): 하늘빛만 받는 몫. 볕은 몸의 여러 쪽을 고르게 봐서 0.3배로 친다(옆에서 드는 빛을 둥근 기둥이 받는 몫 1/π) */
  function setDay(s) { const L = c => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b, h = 0.5 * (L(s.hemiS) + L(s.hemiG)) * s.hemiI, d = L(s.dirC) * s.dirI * 0.32 * Math.hypot(s.dir.x, s.dir.z); bodyMat.uniforms.uShadeK.value = h / Math.max(1e-6, h + d); bodyMat.uniforms.uShDir.value.copy(s.dir).normalize(); }
  const body = new THREE.Mesh(quad, bodyMat);
  body.frustumCulled = false; body.renderOrder = 12; // 우산(10·11)을 먼저 그린다: 우산 뒤에 가린 몸은 안 그리고, 몸 뒤의 우산은 몸 너머로 비쳐 보인다
  group.add(body);
  // 「그림자」 몸의 그림자: 같은 사람 그림 판을 해 쪽으로 돌려 세워 깊이 그림에만 그린다(화면에는 안 보이는 층)
  const shadeMat = new THREE.ShaderMaterial({
    uniforms: { uTex: bodyMat.uniforms.uTex, uShL: SHADOW_U.uShL },
    vertexShader: `
attribute vec4 iPos; attribute vec4 iCol; attribute float iY; uniform vec3 uShL; varying vec2 vUv; varying float vA;
void main() {
  vec2 P = iPos.xy; float s = iPos.w;
  vec2 c = uShL.xz / max(1e-4, length(uShL.xz));
  vec3 rgt = vec3(c.y, 0.0, -c.x);
  vec3 wp = vec3(P.x, 0.0, P.y) + rgt * position.x * ${SW.toFixed(3)} * s + vec3(0.0, (position.y * ${SH.toFixed(3)} + (${Y0.toFixed(3)})) * s + iY, 0.0);
  vUv = (vec2(mod(iPos.z, ${COLS}.0), floor(iPos.z / ${COLS}.0)) + vec2(position.x + 0.5, position.y)) / vec2(${COLS}.0, ${ROWS}.0);
  vA = iCol.a;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`,
    fragmentShader: `uniform sampler2D uTex; varying vec2 vUv; varying float vA;
void main() { if (texture2D(uTex, vUv).r * vA < 0.4) discard; gl_FragColor = vec4(1.0); }`,
    colorWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 2.5, polygonOffsetUnits: 4,
  });
  const shade = new THREE.Mesh(quad, shadeMat); shade.frustumCulled = false; shade.layers.set(SHADOW_SELF_LAYER);
  group.add(shade);

  // ── 우산(3D): 깊이만 먼저 쓰고 맨 앞면만 한 번 칠한다 ──
  const turn = m => {
    m.onBeforeCompile = sh => { Object.assign(sh.uniforms, SHADOW_U, { uShadeK: bodyMat.uniforms.uShadeK, uShDir: bodyMat.uniforms.uShDir });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
${shadowGLSL()}attribute float iFd; uniform float uShadeK; uniform vec3 uShDir; varying float vFade, vShK;`).replace('#include <begin_vertex>', `#include <begin_vertex>
vFade = iFd; vShK = mix(uShadeK, 1.0, sunShade(instanceMatrix[3].xyz + vec3(0.0, 1.0, 0.0) + uShDir * 1.1, uShDir));`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying float vFade, vShK;`).replace('#include <opaque_fragment>', `#include <opaque_fragment>
gl_FragColor.rgb *= vShK; gl_FragColor.a *= vFade;`);
    };
    m.customProgramCacheKey = () => 'walkerUmb2' + shadowKey();
  };
  const pre = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, depthWrite: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const colU = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false, opacity: 1, side: THREE.DoubleSide });
  turn(pre); turn(colU);
  const uG = umbGeo.clone(); const iFd = new THREE.InstancedBufferAttribute(new Float32Array(TILES), 1); iFd.setUsage(THREE.DynamicDrawUsage); uG.setAttribute('iFd', iFd);
  const ua = new THREE.InstancedMesh(uG, pre, TILES), ub = new THREE.InstancedMesh(uG, colU, TILES);
  ub.instanceMatrix = ua.instanceMatrix; ub.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(TILES * 3), 3);
  for (const m of [ua, ub]) { m.count = 0; m.frustumCulled = false; }
  ua.renderOrder = 10; ub.renderOrder = 11;
  ua.layers.enable(SHADOW_DYN_LAYER); // 「그림자」 우산도 그림자를 드리운다
  group.add(ua, ub);

  function setAlpha(a) { U.alpha = a; bodyMat.uniforms.uAlpha.value = a; colU.opacity = a + (1 - a) * 0.5; } // 우산은 몸보다 덜 투명하게
  setAlpha(U.alpha);

  const _M = new THREE.Matrix4(), _S = new THREE.Matrix4(), _c = new THREE.Color(), L = [0, 0, 0], order = [];
  /** crowd 상태를 인스턴스로 옮기고 사람 그림 칸을 그린다. light(x, y, out)는 그 자리의 구운 불빛 색(바닥 빛)을 준다. 먼 사람부터 그린다. */
  /** 발밑 높이: 20cm 걸을 때마다(서 있으면 예순 프레임에 한 번) 묻고 그 사이는 부드럽게 따라간다(2026-12-28: 프레임마다 사람 수만큼 물어서 걸을 때 셈의 열에 하나를 썼다) */
  let askN = 0; const foot = (p, i, ask) => { const g = p.gc; if (!g) { const h = ask(p); p.gc = [p.x, p.y, h, h]; return h; } if ((p.x - g[0]) ** 2 + (p.y - g[1]) ** 2 > 0.04 || (askN + i) % 60 === 0) { g[0] = p.x; g[1] = p.y; g[2] = ask(p); } return (g[3] = Math.abs(g[2] - g[3]) > 0.3 ? g[2] : g[3] + (g[2] - g[3]) * 0.3); };
  function sync(crowd, light, renderer) { askN++;
    const ps = crowd.ps, me = crowd.player || [0, 0];
    order.length = 0; for (const p of ps) order.push(p); if (crowd.wait) for (const p of crowd.wait) order.push(p); // wait: 승강장에서 기다리는 사람(people/waiters.js)
    order.sort((a, b) => ((b.x - me[0]) ** 2 + (b.y - me[1]) ** 2) - ((a.x - me[0]) ** 2 + (a.y - me[1]) ** 2));
    const noUmb = PEOPLE.people.length * NF; // people.bin의 뒤 절반: 우산 없이 팔을 흔드는 동작
    let n = Math.max(0, order.length - TILES); order.splice(0, n); n = 0; let m = 0; // 넘치면 먼 사람부터 뺀다. m: 우산 수
    for (const k of kinds) k.n = 0;
    for (const p of order) {
      const s = p.scale, ph = p.dist / (2 * p.Ls) + p.ph, u = ph - Math.floor(ph), f = p.still ? NF * STAND + 0.5 : u * NF, k = Math.floor(f) % NF;
      const hy = H0 - 0.035 * (0.5 + 0.5 * Math.cos(2 * Math.PI * 2 * (u - 0.05)));
      const R = p.w ? p.w : crowd.routes[p.r], gd = p.w || p.mode === 'walk' ? 0 : p.mode === 'exit' ? p.gx : p.gd /* 「역 앞」 역을 드나드는 사람의 깊이 */, fd = p.w ? p.fd : p.mode === 'walk' ? Math.max(0, Math.min(1, p.s / 4, (R.L - p.s) / 4)) : gd ? Math.max(0, Math.min(1, gd - p.d)) : 1;
      if (light) light(p.x, p.y, L); else L[0] = L[1] = L[2] = 0;
      // 나에게 보이는 오른쪽 방향(three.js x, z)
      let cx = me[0] - p.x, cz = -me[1] + p.y; const cl = Math.hypot(cx, cz) || 1; cx /= cl; cz /= cl;
      const c = Math.cos(p.hd), q = Math.sin(p.hd), K = kinds[p.kind], uo = p.uo ?? (p.hasUmb === false ? 0 : 1), um = U.umb && uo > 0.02 && !R.cover && !(gd && p.d > gd - 3.4), set = um && uo > 0.5 ? 0 : noUmb;
      K.iT.setXYZW(K.n, c * cz + q * cx, q * cz - c * cx, n, 0);
      K.iF.setXYZW(K.n, set + p.kind * NF + k, set + p.kind * NF + ((k + (p.still ? NF / 2 : 1)) % NF), f - Math.floor(f), 0); K.n++;
      const gy = p.w ? p.gy : R.HY ? hyAt(R, p.s) : crowd.ground ? foot(p, n, gd && p.d > 1 ? q => crowd.ground(q.x, q.y, R.gate.y + 0.05) : q => crowd.ground(q.x, q.y)) : 0; // 「육교」 길에 높이가 있으면 그 높이(계단·다리 위)
      iPos.setXYZW(n, p.x, -p.y, n, s); iY.setX(n, gy);
      const ka = U.amb * (U.shade ? U.shade.at(p.x, -p.y) : 1) /* 「그늘의 빛」(fx/shade.js): 그늘에 선 사람은 어둡다 */, kl = 0.025 * U.lightK, yb = p.base[0] * 0.2126 + p.base[1] * 0.7152 + p.base[2] * 0.0722;
      iCol.setXYZW(n, (yb + (p.base[0] - yb) * U.sat) * ka + L[0] * kl, (yb + (p.base[1] - yb) * U.sat) * ka + L[1] * kl, (yb + (p.base[2] - yb) * U.sat) * ka + L[2] * kl, fd);
      _M.makeRotationY(p.hd).setPosition(p.x, (hy - HIP[2]) * s + gy, -p.y).multiply(_S.makeScale(s, s, s));
      if (um) { ua.setMatrixAt(m, _M); iFd.setX(m, fd * uo); ub.setColorAt(m, _c.setRGB(p.umb[0] * ka + L[0] * kl, p.umb[1] * ka + L[1] * kl, p.umb[2] * ka + L[2] * kl)); m++; }
      n++;
    }
    quad.instanceCount = n; ua.count = ub.count = m;
    for (const K of kinds) { K.g.instanceCount = K.n; K.iT.needsUpdate = K.iF.needsUpdate = true; }
    for (const a of [iPos, iCol, iY, iFd, ua.instanceMatrix, ub.instanceColor]) a.needsUpdate = true;
    drawTiles(renderer, n);
  }
  return { group, sync, setAlpha, setDay, setSoft(v) { U.soft = v; }, setUmbrella(v) { U.umb = v; }, U, body, umb: [ua, ub], rt: rtC };
}
