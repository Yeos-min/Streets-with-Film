// 「도시」의 차(4단계, 2026-12-11. 예오스: 새 화면에도 차가 다닌다). 2차로(B)와 4차로(A) 줄을 따라 달리고, 신호 교차로에서 빨간불에 선다.
// 차는 내 둘레 300m 안에만 있다(바닥 셰이더가 차 16대까지만 비춘다). 멀어지면 없어지고, 250m쯤 밖의 큰길에서 새로 들어온다.
//
// 「골목 차」(2026-12-11. 예오스: 골목에서 차가 안 보인다 → 큰길에서 꺾어 들어와 천천히 지나가고 사람을 피하는 차)
//   들어오기: 큰길의 보도 쪽 차로를 달리던 차가, 내 둘레 110m 안의 신호 없는 갈림목에서 왼쪽 6m 길(C)·골목(D)으로 꺾는다(입구마다 45%). 골목의 차는 한 번에 4대까지.
//     처음(과 내가 멀리 옮겨 갔을 때)에는 6m 길에 두 대를 놓고 시작한다.
//   골목 안: 6m 길은 4.6m/s(시속 16km쯤), 골목은 2.9m/s(10km쯤). 길 가운데로 다닌다. 갈림목 앞에서는 2.4m/s로 줄이고(서행) 곧게·왼쪽·오른쪽을 무게로 고른다.
//     나를 향하는 갈래를 조금 더 고르고, 내 곁(30m)을 한 번 지난 차는 멀어지는 쪽을 더 고른다(골목을 걸을 때 차를 더 자주 만나게).
//     갈림목은 먼저 온 차 한 대씩 지난다. 골목(D)은 갈림목에서 갈림목까지 한 번에 한 대만 들어간다. 6m 길에서 마주 오는 차를 만나면 둘 다 왼쪽으로 1m 비켜 기어간다.
//   나가기: 큰길 앞에서 완전히 선 다음, 합류할 차로에 6초 안에 올 차가 없으면 왼쪽으로 돌아 나간다. 2차로는 양쪽이 7초 비면 곧게 건너기도 한다.
//   사람: 나와 행인이 갈 길 1.15m 안에 있으면 그 앞에서 선다. 옆 2.3m 안을 지날 때는 1.9m/s로 기어간다. 행인은 차가 오면 벽 쪽으로 붙는다(walkers.js).
//     차는 사람 때문에 옆으로 비키지 않는다(2026-12-11 예오스: 사람이 벽에 붙는 게 현실적이다). 옆으로 비키는 것은 마주 오는 차뿐이고, 한 번 비키면 2초는 그대로 있다.
//     나는 차를 뚫고 지나갈 수 없다(main.js collide). 자동 걷기는 골목을 건너기 전에 crossClear로 차를 본다(autowalk.js).
//   신호 교차로: 초록이어도 가로지르는 차가 아직 안에 있으면 기다린다. 정지선을 조금 넘어 서 있는 차는 빨간불에 나가지 않는다. 차는 갈 길 위의 모든 차를 본다(전에는 같은 차로의 앞차만).
//   신호 교차로에서 왼쪽으로 꺾기(2026-12-16, 예오스): 보도 쪽 차로의 차가 초록에 교차점마다 25%로 왼쪽 큰길로 꺾는다(sigL). 꺾어 들어갈 길의 건널목에 사람이 있으면 건널목 앞에서 기다린다.
//   안 하는 것: 오른쪽으로 돌아 큰길을 드나들기, 4차로 건너기(분리대가 이어져 있다), 신호 교차로에서 오른쪽으로 꺾기, 깜빡이, 주차.
//   길: 격자 한 칸마다 꺾은선 하나(leg). 꺾을 때는 두 길의 선을 원호로 잇는다(큰길을 드나들 때 반경 5.5m, 골목끼리 4.5m).
//   앞의 것 보기: 갈 길(지금 칸의 남은 부분 + 원호 + 다음 칸)을 따라 다른 차·사람·닫힌 문(정지선, 갈림목)까지의 거리를 재서 따라가기 식(IDM)에 넣는다.
// 수치와 규칙은 전부 Claude가 정했다(예오스가 정한 값 아님). 큰길 차의 속도·간격은 무한 거리의 차와 같은 값이다.
import { mulberry32 } from '../../src/util.js';
import { signalAt, MAXCAR, KINDS, pickCar } from './cars.js';
import { mainV } from '../city/city.js';
import { CLS } from '../roads/roadnet.js';

const V0 = 8.5, AMAX = 1.5, BCOMF = 2.3, S0 = 2.0, THW = 1.1, CARL = 4.6, HALF = CARL / 2, HW = 0.85, FAR = 300, IN = 250;
const VC = 4.6, VD = 2.9, VTURN = 2.8, VJ = 2.4, VPASS = 1.9, BENV = 1.3; // 6m 길, 골목, 꺾을 때, 갈림목 서행, 사람·차 옆, 미리 줄이는 감속
const BCLR = 1.85;                                                       // 「자전거」 같은 방향의 자전거가 차 가운데에서 옆으로 이만큼 안에 있으면 앞차처럼 따라간다(차 옆면에서 1.0m). 그 밖(길어깨)이면 그냥 지나간다
const R_MAIN = 5.5, R_ALLEY = 4.5, LOOK = 60;                              // 꺾는 반경, 앞을 보는 거리
const DEF = { nCars: 24, nAlley: 4, pIn: 0.45, pSig: 0.25, pRide: 0.03, nearR: 110, alleyFar: 260, bias: 0.8 }; // 차 수, 골목 차 수, 골목 입구마다 꺾을 확률, 신호 교차로마다 왼쪽으로 꺾을 확률, 내가 탄 차(c.ride)가 골목 입구마다 꺾을 확률(2026-12-17, 예오스: 차 치고 골목으로 너무 간다. 내 둘레의 차만 골목으로 꺾는데 내가 탄 차는 늘 내 곁이라 입구마다 걸렸다), 꺾는 입구의 거리, 골목 차가 없어지는 거리
export const pickW = (r, list) => { let x = r() * list.reduce((a, p) => a + p[1], 0); for (const [v, w] of list) if ((x -= w) <= 0) return v; return list[0][0]; };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const NONE = [];
/** 차 몸을 이루는 원들의 가운데(차 가운데에서 앞뒤로). 버스는 길어서 일곱 개(c.ks) */
export const discs = c => c.ks || [-1.45 - (c.ex || 0), 0, 1.45 + (c.ex || 0)];
const CAR_HARD = 1.5; // 2026-12-14 Claude: 다른 차를 무시하는 동안에도 지키는 차 몸(원 셋) 사이의 거리(m)
/** 2026-12-14 차 몸(앞·가운데·뒤 원 셋, 1.45m 간격)끼리 가장 가까운 거리. (x, y, hd)는 내 몸, q는 다른 차 */
const bodyGap = (x, y, hd, q, ex = 0) => { const L = 1.45 + ex, a = Math.cos(hd) * L, b = Math.sin(hd) * L, e = Math.cos(q.h), f = Math.sin(q.h); let m = 1e9; for (const i of [-1, 0, 1]) for (const j of discs(q)) { const d = Math.hypot(x + a * i - q.x - e * j, y + b * i - q.y - f * j); if (d < m) m = d; } return m - (q.wd || 0); };

/** 두 선(g1의 끝 쪽, g2의 처음 쪽)을 반경 R의 원호로 잇는다. { t1(들어가는 점), t2(나오는 점), pts } 또는 null(나란하거나 자리가 없다) */
export function fillet(g1, g2, R, P0) {
  const d1 = g1.d, d2 = g2.d, cr = d1[0] * d2[1] - d1[1] * d2[0], dt = d1[0] * d2[0] + d1[1] * d2[1]; if (Math.abs(cr) < 0.25) return null;
  const wx = g2.a[0] - g1.b[0], wy = g2.a[1] - g1.b[1], t = (wx * d2[1] - wy * d2[0]) / cr, I = [g1.b[0] + d1[0] * t, g1.b[1] + d1[1] * t];
  const phi = Math.acos(Math.max(-1, Math.min(1, dt))), k = Math.tan(phi / 2), room1 = (I[0] - P0[0]) * d1[0] + (I[1] - P0[1]) * d1[1] - 4, room2 = (g2.b[0] - I[0]) * d2[0] + (g2.b[1] - I[1]) * d2[1] - 10;
  const T = Math.min(R * k, room1, room2); if (T < 2) return null; R = T / k;
  const sg = cr > 0 ? 1 : -1, t1 = [I[0] - d1[0] * T, I[1] - d1[1] * T], t2 = [I[0] + d2[0] * T, I[1] + d2[1] * T], C = [t1[0] - d1[1] * sg * R, t1[1] + d1[0] * sg * R];
  const a0 = Math.atan2(t1[1] - C[1], t1[0] - C[0]), n = Math.max(4, Math.ceil((R * phi) / 0.7)), pts = [];
  for (let i = 0; i <= n; i++) { const a = a0 + (sg * phi * i) / n; pts.push([C[0] + R * Math.cos(a), C[1] + R * Math.sin(a)]); }
  pts[0] = t1; pts[n] = t2; return { t1, t2, pts, h1: Math.atan2(d1[1], d1[0]), h2: Math.atan2(d2[1], d2[0]) };
}
/** 곧게 가는데 길이 교차점에서 조금 꺾일 때(「길 규칙 바꾸기」 2026-12-11): 두 선을 접선 길이 T(7m까지)의 원호로 잇는다. 1도 안쪽이면 null(그대로 잇는다) */
export function bend(g1, g2, P0) {
  const d1 = g1.d, d2 = g2.d, cr = d1[0] * d2[1] - d1[1] * d2[0], dt = d1[0] * d2[0] + d1[1] * d2[1]; if (dt < 0.7 || Math.abs(cr) < 0.018) return null;
  const wx = g2.a[0] - g1.b[0], wy = g2.a[1] - g1.b[1], t = (wx * d2[1] - wy * d2[0]) / cr, I = [g1.b[0] + d1[0] * t, g1.b[1] + d1[1] * t];
  const phi = Math.acos(Math.min(1, dt)), k = Math.tan(phi / 2), T = Math.min(7, (I[0] - P0[0]) * d1[0] + (I[1] - P0[1]) * d1[1] - 1, 0.45 * ((g2.b[0] - I[0]) * d2[0] + (g2.b[1] - I[1]) * d2[1])); if (T < 1) return null;
  const R = T / k, sg = cr > 0 ? 1 : -1, t1 = [I[0] - d1[0] * T, I[1] - d1[1] * T], t2 = [I[0] + d2[0] * T, I[1] + d2[1] * T], C = [t1[0] - d1[1] * sg * R, t1[1] + d1[0] * sg * R];
  const a0 = Math.atan2(t1[1] - C[1], t1[0] - C[0]), n = Math.max(2, Math.ceil((R * phi) / 1.2)), pts = [];
  for (let i = 0; i <= n; i++) { const a = a0 + (sg * phi * i) / n; pts.push([C[0] + R * Math.cos(a), C[1] + R * Math.sin(a)]); }
  pts[0] = t1; pts[n] = t2; return { t1, t2, pts, h1: Math.atan2(d1[1], d1[0]), h2: Math.atan2(d2[1], d2[0]) };
}
/** 꺾은선에 길이와 꼭짓점마다의 방향을 붙인다(h0, h1: 양 끝의 방향을 정해 줄 때) */
export function poly(leg, P, h0 = null, h1 = null) {
  const cum = [0], H = []; for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  for (let i = 0; i < P.length; i++) { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)]; H.push(Math.atan2(b[1] - a[1], b[0] - a[0])); }
  if (h0 !== null) H[0] = h0; if (h1 !== null) H[P.length - 1] = h1;
  leg.P = P; leg.cum = cum; leg.H = H; leg.L = cum[cum.length - 1]; return leg;
}

export class CityTraffic {
  /** gen: makeCity의 결과, getPos() → [x, y](나), G(x, y) → 차도 높이. opt: 시험용으로 DEF의 값을 바꾼다. people: () → [{x, y}…] 행인(main.js가 넣는다) */
  constructor(gen, seed, getPos, G, opt = {}) {
    this.gen = gen; this.rng = mulberry32(seed * 131 + 9); this.getPos = getPos; this.G = G; this.o = { ...DEF, ...opt }; this.people = null;
    this.t = 0; this.acc = 0; this.cars = []; this.nid = 0; this.spawnT = 0; this.locks = new Map(); this.me = null; this.mv = [0, 0];
    this.rider = null; // 「자전거」 내가 자전거를 타고 있으면 가는 방향 [x, y](sim.js가 넣는다)
    this.log = { 들어감: 0, 나감: 0, 건넘: 0, 취소: 0, 억지: 0, 무시: 0 };
    this.fill();
  }
  // ── 격자 ──
  P(n) { return this.gen.pos(n[0], n[1]); }
  /** 차가 다닐 수 있는 길인가. 계단길(2026-12-12)은 길이 있어도 차가 못 다닌다 */
  has(a, b) { const v = a[0] === b[0], n = v ? a[0] : a[1], i = v ? Math.min(a[1], b[1]) : Math.min(a[0], b[0]); return !!(v ? this.gen.vlink(n, i) : this.gen.hlink(i, n)) && !this.gen.nocar(v ? 0 : 1, n, i); } // nocar: 계단길과 보행 다리(2단계 3-1)
  cls(a, b) { const v = a[0] === b[0], n = v ? a[0] : a[1], i = v ? Math.min(a[1], b[1]) : Math.min(a[0], b[0]); return this.gen.lanes2(v ? 0 : 1, n, i) ? 'B' : v ? this.gen.vcls(n, i) : this.gen.hcls(i, n); } // 좁아지는 구간(4차로 줄의 2차로 구간. 2단계 3-1)에서는 2차로 길처럼 다닌다
  /** 차선 가운데: 길 가운데선에서 왼쪽으로(좌측통행). A는 분리대 옆 차로(0)와 바깥 차로(1). 6m 길과 골목은 가운데 */
  off(cls, lane) { return cls === 'A' ? (lane ? 5.4 : 2.15) : cls === 'B' ? 1.75 : 0; }
  line(a, b, lane) { const p = this.P(a), q = this.P(b), L = Math.hypot(q[0] - p[0], q[1] - p[1]), d = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], cls = this.cls(a, b), o = this.off(cls, lane); return { a: [p[0] - d[1] * o, p[1] + d[0] * o], b: [q[0] - d[1] * o, q[1] + d[0] * o], d, L, cls }; }
  /** 골목 한 줄기(갈림목에서 갈림목까지)의 이름 */
  stretch(a, b) { const fam = a[0] === b[0] ? 0 : 1, n = fam ? a[1] : a[0]; let t = Math.min(fam ? a[0] : a[1], fam ? b[0] : b[1]); for (let i = 0; i < 6 && !(fam ? this.gen.isNode(t, n) : this.gen.isNode(n, t)); i++) t--; return fam + ':' + n + ':' + t; }
  // 이 칸 끝에서 만나는 줄의 등급(큰길이 아니면 null). 「2단계 3-1」(2026-12-14): 그 줄에 길이 실제로 있을 때만이다. 강 줄(4차로 줄 자리지만 길이 없다)을 다리로 건너는 자리와, 좁은 띠에서 비운 2차로 줄은 큰길로 치지 않는다
  crossRank(leg) { const [k, m] = leg.to, g = this.gen; return leg.fam === 0 ? (g.hlink(k - 1, m) || g.hlink(k, m) ? g.rank(m) : null) : g.vlink(k, m - 1) || g.vlink(k, m) ? g.rank(k) : null; }
  alleyN(c) { let n = 0; for (const o of this.cars) if (o !== c && (!o.leg.main || (o.turn && !o.turn.main))) n++; return n; }

  // ── 길 정하기 ──
  /** 칸 끝에서 어디로 갈지: { type: 'S'|'L'|'R', to, lane } */
  choose(c, leg) {
    const N = leg.to, u = leg.u, S = [N[0] + u[0], N[1] + u[1]], Lf = [N[0] - u[1], N[1] + u[0]], Rt = [N[0] + u[1], N[1] - u[0]], cr = this.crossRank(leg), o = this.o;
    if (leg.main) {
      // 「2단계 3-1」 큰길이 여기서 끝난다(강을 못 건너는 2차로가 강변 길에서, 좁은 띠에서 비운 2차로가 띠의 경계에서): 왼쪽으로 꺾고, 왼쪽이 없으면 오른쪽으로
      if (!this.has(N, S)) { for (const [type, to] of [['L', Lf], ['R', Rt]]) if (this.has(N, to)) return { type, to, lane: 0 }; }
      if (cr && (leg.cls === 'B' || leg.lane === 1) && this.has(N, S) && this.has(N, Lf) && /[AB]/.test(this.cls(N, Lf)) && this.rng() < o.pSig) return { type: 'L', to: Lf, lane: this.cls(N, Lf) === 'A' ? 1 : 0, sig: true };
      // 큰길: 곧게. 신호 없는 갈림목의 왼쪽이 6m 길·골목이면 가끔 꺾어 들어간다(보도 쪽 차로의 차만, 내 둘레의 입구만)
      if (!cr && (leg.cls === 'B' || leg.lane === 1) && this.has(N, Lf) && this.me) {
        const p = this.P(N);
        if (Math.hypot(p[0] - this.me[0], p[1] - this.me[1]) < o.nearR && !c.ex && this.rng() < (c.ride ? o.pRide : o.pIn) && this.alleyN(c) < o.nAlley && this.armOK(c, N, Lf)) return { type: 'L', to: Lf, lane: 0 };
      }
      return { type: 'S', to: S, lane: leg.lane };
    }
    if (cr) { // 골목 끝이 큰길: 왼쪽으로 나가거나, 2차로면 건너기도 한다(골목을 오래 돌았으면 나간다)
      const out = { type: 'L', to: Lf, lane: cr === 'A' ? 1 : 0 };
      if (!this.has(N, Lf)) return this.has(N, S) ? { type: 'S', to: S, lane: 0 } : this.has(N, Rt) ? { type: 'R', to: Rt, lane: 0 } : out; // 「2단계 3-1」 큰길이 왼쪽으로는 없다(강변 길에서, 강을 못 건너는 2차로를 만났다): 곧게 지나가고, 그것도 없으면 오른쪽으로
      return cr === 'B' && this.has(N, S) && !c.ride && c.hops < 5 && this.rng() < 0.4 ? { type: 'S', to: S, lane: 0 } : out;
    }
    const opts = this.arms(c, leg); if (!opts.length) return { type: 'S', to: S, lane: 0 };
    return pickW(this.rng, opts.map(q => [q, q.w]));
  }
  /** 골목 갈림목의 갈래와 무게: 곧게 1, 꺾기 0.6, 골목(D)은 0.3배, 방금 지난 갈림목으로 돌아가는 쪽은 0.05배 */
  arms(c, leg, okOnly = false) {
    const N = leg.to, u = leg.u, out = [];
    for (const [type, to, w] of [['S', [N[0] + u[0], N[1] + u[1]], 1], ['L', [N[0] - u[1], N[1] + u[0]], 0.6], ['R', [N[0] + u[1], N[1] - u[0]], 0.6]]) {
      if (!this.has(N, to)) continue; const cls = this.cls(N, to); if (cls === 'A' || cls === 'B') continue;
      if (okOnly && !this.armOK(c, N, to)) continue;
      let k = w * (cls === 'D' ? 0.3 : 1) * (c.hist.includes(to[0] + '_' + to[1]) ? 0.05 : 1);
      if (this.o.bias && this.me) { const p = this.P(N), q = this.P(to), mx = this.me[0] - p[0], my = this.me[1] - p[1], ml = Math.hypot(mx, my) || 1, ql = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; k *= 1 + (c.met ? -0.5 : 1) * this.o.bias * (((q[0] - p[0]) * mx + (q[1] - p[1]) * my) / (ml * ql)); } // 나를 향하는 갈래를 조금 더 고른다. 내 곁(30m)을 한 번 지난 차는 반대로 멀어지는 쪽을
      out.push({ type, to, lane: 0, w: k });
    }
    return out;
  }
  /** 그 갈래로 지금 들어가도 되는가: 골목(D)은 줄기에 다른 차가 없을 때. 마주 오는 차가 갈림목 코앞(18m)까지 와 있으면 안 된다 */
  armOK(c, N, to) {
    const cls = this.cls(N, to); if (cls === 'A' || cls === 'B') return true;
    if (cls === 'D') { const sk = this.stretch(N, to); if (this.cars.some(o => o !== c && (o.leg.sk === sk || o.nx.sk === sk))) return false; }
    const p = this.P(N);
    return !this.cars.some(o => o !== c && o.leg.kind === 'link' && !o.leg.main && o.leg.to[0] === N[0] && o.leg.to[1] === N[1] && o.leg.from[0] === to[0] && o.leg.from[1] === to[1] && Math.hypot(o.x - p[0], o.y - p[1]) < 18);
  }
  straight(leg) { return { type: 'S', to: [leg.to[0] + leg.u[0], leg.to[1] + leg.u[1]], lane: leg.lane }; }
  leftOut(leg) { const N = leg.to; return { type: 'L', to: [N[0] - leg.u[1], N[1] + leg.u[0]], lane: 0 }; }
  /** 큰길이 비었는가: 왼쪽으로 나갈 때는 합류할 방향만, 건널 때는 양쪽 */
  mainClear(c, leg, type) {
    const N = leg.to, p = leg.nodeP, mf = leg.fam ? 0 : 1, mn = mf ? N[1] : N[0], dirL = -leg.u[1] + leg.u[0];
    for (const o of this.cars) {
      if (o === c) continue;
      const dx = p[0] - o.x, dy = p[1] - o.y, dist = Math.hypot(dx, dy); if (dist > 90) continue;
      if (o.leg.kind === 'turn') { if (dist < 14) return false; continue; } // 갈림목에서 돌고 있는 차
      if (!o.leg.main) continue;
      if (o.leg.fam !== mf || o.leg.n !== mn) continue;
      const along = dx * Math.cos(o.h) + dy * Math.sin(o.h); // 그 차에서 갈림목까지(지났으면 -)
      if (type === 'L') {
        if (o.leg.dir !== dirL || (o.leg.cls === 'A' && o.leg.lane !== 1)) continue;
        if (along > -4 && along < Math.max(o.v, 3) * 6) return false;
        if (along <= -4 && along > -15 && o.v < 2) return false; // 나가자마자 막힌다
      } else if ((along > -9 && along < Math.max(o.v, 3) * 7) || dist < 13) return false;
    }
    return true;
  }
  /** 칸 하나의 길을 만든다: 끝에서 갈 곳을 정하고(force: 정해 준다), 꺾으면 원호와 다음 칸의 첫 점까지 */
  plan(c, stub, force = null) {
    const { from, to, lane } = stub, g = this.line(from, to, lane), main = g.cls === 'A' || g.cls === 'B', P0 = stub.start || g.a, fam = from[0] === to[0] ? 0 : 1, u = [to[0] - from[0], to[1] - from[1]];
    const leg = { kind: 'link', from, to, lane, cls: g.cls, main, fam, n: fam ? from[1] : from[0], dir: u[0] + u[1], u, start: stub.start, nodeP: this.P(to), sk: g.cls === 'D' ? this.stretch(from, to) : null, gate: null, sig: null, vmax: main ? c.v0 : (g.cls === 'C' ? VC : VD) * c.k };
    const ch = force || this.choose(c, leg); let end = g.b, turn = null;
    const nx = { from: to, to: ch.to, lane: ch.lane, start: g.b, sk: null }, ncls = this.cls(to, ch.to), nmain = ncls === 'A' || ncls === 'B';
    if (ncls === 'D') nx.sk = this.stretch(to, ch.to);
    if (ch.type !== 'S') {
      const g2 = this.line(to, ch.to, ch.lane), cv = g.cls === 'A' && ncls === 'A' ? 10 : 6, f = fillet(g, g2, ch.sig ? cv + 2 : main || nmain ? R_MAIN : R_ALLEY, P0); // cv: 모퉁이 연석의 반경(roadnet.js radius)
      if (f) { end = f.t1; nx.start = f.t2; turn = poly({ kind: 'turn', main: nmain, cls: ncls, sk: nx.sk, vmax: VTURN, gate: null, sig: null, from: to, to: ch.to }, f.pts, f.h1, f.h2);
        if (ch.sig) { // 신호 교차로: 들어갈 길의 건널목(정지선과 같은 셈: 차도 반폭 + 연석 곡선 + 0.4부터 3m)에 사람이 있으면 그 앞(yl)에서 선다
          const p = this.P(to), w0 = CLS[g.cls].carr + 0.35 * cv + 0.4, d = g2.d; turn.vmax = cv > 6 ? 4 : 3.4; turn.sigL = { p, d, w0: w0 - 0.5, w1: w0 + 3.5, hw: CLS[ncls].carr + 0.3 }; let k = turn.P.findIndex(q => (q[0] - p[0]) * d[0] + (q[1] - p[1]) * d[1] > w0 - HALF - c.ex - 0.7); turn.sigL.s = k < 0 ? turn.L : turn.cum[k];
        } }
      else nx.start = g2.a;
    }
    let arc = null; // 곧게 가는데 길이 꺾이는 교차점: 이 칸 끝에 원호를 붙이고 다음 칸은 원호 끝에서 시작한다
    if (ch.type === 'S' && this.has(to, ch.to)) { arc = bend(g, this.line(to, ch.to, ch.lane), P0); if (arc) { end = arc.t1; nx.start = arc.t2; } }
    if (arc) { poly(leg, [P0, ...arc.pts], arc.h1, arc.h2); leg.H[1] = arc.h1; } else poly(leg, [P0, end]);
    leg.end = ch.type;
    leg.sNode = Math.hypot(end[0] - P0[0], end[1] - P0[1]) + (leg.nodeP[0] - end[0]) * g.d[0] + (leg.nodeP[1] - end[1]) * g.d[1]; // 이 칸의 처음에서 갈림목까지
    const cr = this.crossRank(leg);
    if (main) {
      if (cr) leg.sig = { stopD: CLS[cr].carr + 0.35 * (cr === 'A' && g.cls === 'A' ? 10 : 6) + 5.05, main: (fam === 0) === mainV(to[0], to[1]) }; // 신호 교차로의 정지선(roadnet.js: 가로지르는 길의 차도 반폭 + 연석 곡선 반경의 0.35배 + 건널목 0.4 + 3 + 정지선 끝까지 1.65)
      if (ch.type !== 'S' && !this.has(to, [to[0] + u[0], to[1] + u[1]])) leg.gate = { type: 'jn', s: leg.sNode - (3 + 1.0 + HALF + c.ex) }; // 「2단계 3-1」 큰길이 여기서 끝나 꺾는다(강변 길 앞 따위): 꺾기를 그만두고 곧게 갈 수 없으므로(아래 in), 골목 갈림목처럼 천천히 와서 갈래가 빌 때까지 기다린다
      else if (ch.type === 'L' && !ch.sig) leg.gate = { type: 'in', s: leg.L };
    } else if (cr) leg.gate = { type: 'stop', s: leg.sNode - (CLS[cr].carr + (cr === 'A' ? 4.3 : 4.1) + 0.3 + HALF + c.ex) }; // 큰길 앞 정지선(roadnet.js: 갈림목에서 연석 곡선 끝 + 0.3m. 큰길의 차도 반폭에서 4.3·4.1m)
    else if (this.gen.isNode(to[0], to[1])) {
      const N = to, wide = [[N[0] - u[1], N[1] + u[0]], [N[0] + u[1], N[1] - u[0]]].some(q => this.has(N, q) && this.cls(N, q) !== 'D');
      leg.gate = { type: 'jn', s: leg.sNode - ((wide ? 3 : 2) + 1.0 + HALF + c.ex) };
    }
    return { leg, turn, nx };
  }
  /** 지금 칸의 끝을 다시 정한다(꺾기를 그만두거나 다른 갈래로) */
  replan(c, choice) { const old = c.leg, r = this.plan(c, { from: old.from, to: old.to, lane: old.lane, start: old.start }, choice); if (old.gate && r.leg.gate) { r.leg.gate.halted = old.gate.halted; r.leg.gate.wait = old.gate.wait; } c.leg = r.leg; c.turn = r.turn; c.nx = r.nx; c.i = 0; c.s = Math.min(c.s, c.leg.L); }
  /** 문(정지선·갈림목)을 지나도 되면 갈림목을 잡는다 */
  commit(c, leg, g) {
    const N = leg.to, key = N[0] + '_' + N[1], held = this.locks.get(key), force = (g.wait || 0) > 25; // 25초 넘게 서 있었으면 갈림목·갈래 조건은 건너뛴다(서로 기다리며 굳는 일을 막는다)
    if (held !== undefined && held !== c.id && !force) return false;
    if (g.type === 'in') { if (!this.armOK(c, N, c.nx.to)) return false; }
    else if (g.type === 'jn') {
      if (!this.armOK(c, N, c.nx.to) && !force) { const ok = this.arms(c, leg, true); if (!ok.length) return false; this.replan(c, pickW(this.rng, ok.map(q => [q, q.w]))); g = c.leg.gate; leg = c.leg; }
    } else { // 큰길 앞
      if (leg.end === 'S' && !this.armOK(c, N, c.nx.to)) { const lf = this.leftOut(leg); if (!lf) return false; this.replan(c, lf); g = c.leg.gate; leg = c.leg; }
      if (!this.mainClear(c, leg, leg.end) && (g.wait || 0) < 60) return false;
      this.log[leg.end === 'S' ? '건넘' : '나감']++;
    }
    if (force) this.log.억지++;
    if (g.type === 'in') this.log.들어감++;
    // 앞 갈림목을 아직 잡고 있으면(갈림목 둘이 가까울 때: 어긋난 T자는 18m) prev로 옮겨 두고 벗어나면 놓는다. 전에는 새로 잡을 때 앞의 것을 잊어서, 그 갈림목이 영영 잡힌 채로 남았다(2026-12-11 고침)
    if (c.lock && c.lock.key !== key) { this.unlock(c, 'prev'); c.prev = c.lock; }
    this.locks.set(key, c.id); c.lock = { key, p: leg.nodeP, leg, r: leg.main || g.type === 'stop' ? 12 : 7 }; g.done = true; return true;
  }

  unlock(c, w) { const l = c[w]; if (l && this.locks.get(l.key) === c.id) this.locks.delete(l.key); c[w] = null; }

  // ── 차 ──
  make(fam, n, dir, t, f) {
    const r = this.rng, a = fam ? [t, n] : [n, t], b = fam ? [t + 1, n] : [n, t + 1]; if (!this.has(a, b)) return null; // 길이 없는 자리(강 줄, 좁은 띠에서 비운 줄. 2단계 3-1)
    const from = dir > 0 ? a : b, to = dir > 0 ? b : a, cls = this.cls(a, b);
    const car = pickCar(r(), r(), 'w', k => k !== 'truck' || cls === 'A' || cls === 'B'); // 「차 모델 바꾸기」(2026-12-16) 트럭은 큰길에만 다닌다
    const c = { id: ++this.nid, kind: car.kind, ex: Math.max(0, KINDS[car.kind].half - HALF), /* ex: 반 길이가 HALF보다 더 긴 만큼 */ lane: cls === 'A' && r() < 0.5 ? 1 : 0, v: V0 * (0.8 + 0.2 * r()), a: 0, spin: 0, paint: car.paint, v0: V0 * (0.85 + 0.25 * r()), k: 0.9 + 0.2 * r(), x: 0, y: 0, h: 0, z: 0, pt: 0, s: 0, i: 0, lat: 0, hops: 0, hist: [], lock: null, prev: null, stuck: 0, ghost: 0, blk: 0, met: false, latHold: 0 };
    const p = this.plan(c, { from, to, lane: c.lane, start: null }, (cls === 'A' || cls === 'B') && this.has(to, [to[0] + (to[0] - from[0]), to[1] + (to[1] - from[1])]) ? { type: 'S', to: [to[0] + (to[0] - from[0]), to[1] + (to[1] - from[1])], lane: c.lane } : null); // 큰길에 놓는 차는 그 칸 끝에서 곧게 간다
    c.leg = p.leg; c.turn = p.turn; c.nx = p.nx; c.s = (dir > 0 ? f : 1 - f) * c.leg.L; c.v = Math.min(c.v, c.leg.vmax); this.place(c); return c;
  }
  place(c) {
    const L = c.leg, P = L.P, C = L.cum; let i = c.i; while (i < P.length - 2 && c.s > C[i + 1]) i++; c.i = i;
    const a = P[i], b = P[i + 1], f = Math.max(0, Math.min(1, (c.s - C[i]) / (C[i + 1] - C[i] || 1)));
    c.h = L.H[i] + wrap(L.H[i + 1] - L.H[i]) * f; c.px = a[0] + (b[0] - a[0]) * f; c.py = a[1] + (b[1] - a[1]) * f;
    const dx = Math.cos(c.h), dy = Math.sin(c.h); c.x = c.px - dy * c.lat; c.y = c.py + dx * c.lat;
    const z0 = this.G(c.x - dx * 1.4, c.y - dy * 1.4), z1 = this.G(c.x + dx * 1.4, c.y + dy * 1.4); c.z = (z0 + z1) / 2; c.pt = Math.atan2(z1 - z0, 2.8);
  }
  /** 그릴 자리. 계산은 1초에 30번이라 그 사이는 달리던 방향으로 이어서 매끄럽게 한다(2026-12-16 「차 안 시점」: 옆 차가 떨려 보이지 않게) */
  pos(c) { const d = c.v * Math.max(0, Math.min(this.acc, 1 / 30)); return [c.x + Math.cos(c.h) * d, c.y + Math.sin(c.h) * d, c.h, c.z + Math.sin(c.pt) * d, c.pt]; }
  // 「2단계 준비」(2026-12-14): 내 자리 근처의 줄 번호는 gen.idx(좌표 하나) 대신 gen.lineAt(x, y)로 얻는다(도시가 변형되면 좌표 하나로는 줄 번호를 알 수 없다. 지금은 같은 값이다)
  lines(px, py) { const g = this.gen, o = [], at = g.lineAt(px, py); for (const fam of [0, 1]) { const c = at[fam ? 1 : 0]; for (let n = Math.floor((c - 7) / 4) * 4; n <= c + 7; n += 4) o.push([fam, n]); } return o; }
  /** 「차 늘리기」(2026-12-12, 예오스: 큰길로 가면 차가 너무 적다) 줄 하나를 고른다: 4차로는 2배(차로가 둘씩), 내게서 가까운 줄일수록 많이(줄까지 거리 d에서 1/(1+(d/110)²)). 수치는 Claude가 정했다 */
  pickLine(L, px, py) { const g = this.gen, at = g.lineAt(px, py), w = L.map(([fam, n]) => { const q = fam ? g.pos(at[0], n) : g.pos(n, at[1]), d = Math.abs(q[fam ? 1 : 0] - (fam ? py : px)); return (g.rank(n) === 'A' ? 2 : 1) / (1 + (d / 110) ** 2); }); let x = this.rng() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < L.length; i++) if ((x -= w[i]) <= 0) return L[i]; return L[L.length - 1]; }
  /** 새 차를 놓아도 되는 자리인가: 같은 차로 gap 안과 둘레 12m에 차가 없고, 신호 교차로 안이나 정지선 코앞이 아니다(빨간불을 넘어선 채로 나타나지 않게) */
  free(c, gap) {
    const L = c.leg, fr = L.fam === 0 ? this.gen.rank(L.from[1]) : this.gen.rank(L.from[0]);
    if ((L.sig && L.sNode - c.s - L.sig.stopD - HALF - c.ex < 8) || (fr && c.s < CLS[fr].carr + (fr === 'A' ? 14.5 : 12.5))) return false;
    // 2026-12-12 고침(차끼리 겹침): 골목에서 큰길로 막 나가는 차(갈림목을 잡았다)의 20m 앞에 새 차가 생겨, 나가는 차는 큰길이 빈 것을 보고 나갔는데 새 차가 7m/s로 와서 들이받았다.
    //   잡힌 갈림목 45m 안에는 새 차를 놓지 않는다(새 차는 나에게서 210m 넘게 떨어진 곳에 생기므로 화면에는 차이가 없다). 거리는 Claude가 정했다
    for (const k of this.locks.keys()) { const [i, j] = k.split('_').map(Number), p = this.P([i, j]); if (Math.hypot(p[0] - c.x, p[1] - c.y) < 45) return false; }
    return this.free0(c, gap) && !this.cars.some(q => Math.hypot(q.x - c.x, q.y - c.y) < 12);
  }
  free0(c, gap) { const L = c.leg; return !this.cars.some(o => o.leg.main && o.leg.kind === 'link' && o.leg.fam === L.fam && o.leg.n === L.n && o.leg.dir === L.dir && o.leg.lane === L.lane && Math.hypot(o.x - c.x, o.y - c.y) < gap); }
  /** 처음, 또는 내가 멀리 옮겨 갔을 때: 둘레의 큰길에 고르게 */
  fill() {
    const [px, py] = this.getPos(), g = this.gen; this.cars = []; this.locks.clear(); this.at = [px, py]; this.me = [px, py];
    const L = this.lines(px, py);
    const seedN = Math.min(2, this.o.nAlley); // 골목에 놓을 몫
    for (let k = 0; k < 80 && this.cars.length < this.o.nCars - seedN; k++) {
      const [fam, n] = this.pickLine(L, px, py), ci = g.lineAt(px, py)[fam ? 0 : 1], c = this.make(fam, n, this.rng() < 0.5 ? 1 : -1, ci - 5 + Math.floor(this.rng() * 10), this.rng());
      if (c && Math.hypot(c.x - px, c.y - py) < FAR - 30 && this.free(c, 22)) this.cars.push(c);
    }
    // 「골목 차」 처음부터 6m 길에도 두 대쯤(내게서 35~110m, 길 가운데쯤). 그 뒤로는 큰길에서 꺾어 들어오는 차뿐이다
    for (let k = 0, n = 0; k < 60 && n < seedN && this.cars.length < this.o.nCars; k++) {
      const fam = this.rng() < 0.5 ? 0 : 1, at = g.lineAt(px, py), a = [at[0] - 2 + Math.floor(this.rng() * 5), at[1] - 2 + Math.floor(this.rng() * 5)], b = fam ? [a[0] + 1, a[1]] : [a[0], a[1] + 1];
      if (!this.has(a, b) || this.cls(a, b) !== 'C') continue;
      const c = this.make(fam, fam ? a[1] : a[0], this.rng() < 0.5 ? 1 : -1, fam ? a[0] : a[1], 0.3 + 0.3 * this.rng()), r = c ? Math.hypot(c.x - px, c.y - py) : 0;
      if (r > 35 && r < 110 && !this.cars.some(q => Math.hypot(q.x - c.x, q.y - c.y) < 15)) { this.cars.push(c); n++; }
    }
  }
  /** 새 차 한 대: 250m쯤 밖, 그 줄이 내 쪽으로 들어오는 자리 */
  spawn(px, py) {
    const g = this.gen;
    const L = this.lines(px, py), [fam, n] = this.pickLine(L, px, py), dir = this.rng() < 0.5 ? 1 : -1, along = fam ? px : py, ai = g.lineAt(px, py)[fam ? 0 : 1], side = Math.abs((fam ? g.pos(ai, n) : g.pos(n, ai))[fam ? 1 : 0] - (fam ? py : px));
    if (side < IN - 20) { const reach = Math.sqrt(IN * IN - side * side), c = this.make(fam, n, dir, (fam ? g.lineAt(px - dir * reach, py) : g.lineAt(px, py - dir * reach))[fam ? 0 : 1], this.rng()), r = c ? Math.hypot(c.x - px, c.y - py) : 0; if (c && r > IN - 40 && r < FAR - 10 && this.free(c, 30)) this.cars.push(c); }
  }
  advance(dt, h = 1 / 30) { this.acc += dt; while (this.acc >= h) { this.step(h); this.acc -= h; this.t += h; } }
  /** 그 차가 이 칸 끝의 신호 교차로 안에 있는가: 제 정지선을 넘어 들어왔거나, 교차점을 지나 아직 빠져나가지 않았다 */
  inBox(q, leg) {
    const N = leg.to, L = q.leg; if (L.kind !== 'link') return Math.hypot(q.x - leg.nodeP[0], q.y - leg.nodeP[1]) < leg.sig.stopD - 2;
    if (L.sig && L.to[0] === N[0] && L.to[1] === N[1]) { const p = L.sNode - q.s - L.sig.stopD - HALF - q.ex; return p < -3 || (p < -1 && q.v >= 2); } // 선을 조금 넘어 서 있는 차는 안에 든 것으로 치지 않는다
    return L.from[0] === N[0] && L.from[1] === N[1] && Math.hypot(q.x - leg.nodeP[0], q.y - leg.nodeP[1]) < leg.sig.stopD - 2;
  }
  /** 갈 길을 곧은 토막들로: [ax, ay, dx, dy, 길이, 차에서 그 토막 처음까지의 거리] */
  path(c) {
    const out = []; let d = -c.s;
    const add = (P, from) => { for (let i = from; i + 1 < P.length && d < LOOK; i++) { const a = P[i], b = P[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > 1e-6) out.push([a[0], a[1], (b[0] - a[0]) / l, (b[1] - a[1]) / l, l, d]); d += l; } };
    d += c.leg.cum[c.i]; add(c.leg.P, c.i);
    if (c.turn) add(c.turn.P, 0);
    { const g = this.line(c.nx.from, c.nx.to, c.nx.lane); add([c.nx.start || g.a, g.b], 0); }
    return out;
  }
  /** 갈 길 위에서 점 (x, y)까지의 거리(옆으로 w 안에 들 때). 없으면 Infinity. lat: 내가 옆으로 비켜 있는 만큼 */
  hit(path, x, y, w, lat) {
    for (const [ax, ay, dx, dy, l, d0] of path) {
      const rx = x - ax, ry = y - ay, al = rx * dx + ry * dy; if (al < 0 || al > l) continue;
      if (Math.abs(rx * -dy + ry * dx - lat) < w) { const s = d0 + al; if (s > -0.5) return s; }
    }
    return Infinity;
  }
  step(h) {
    const [px, py] = this.getPos(), sig = signalAt(this.t), o = this.o;
    if (Math.hypot(px - this.at[0], py - this.at[1]) > 320) this.fill();
    // 나: 지금 자리와 1.2초 뒤의 자리(걷는 방향으로)
    const mvx = (px - this.at[0]) / h, mvy = (py - this.at[1]) / h, sp = Math.hypot(mvx, mvy); this.at = [px, py]; this.me = [px, py];
    if (sp < 14) { /* 14: 「자전거」 내리막의 12m/s까지 내가 가는 방향으로 본다(전에는 6: 순간이동만 걸렀다) */ this.mv[0] += (mvx - this.mv[0]) * Math.min(1, 6 * h); this.mv[1] += (mvy - this.mv[1]) * Math.min(1, 6 * h); } else this.mv = [0, 0];
    const ppl0 = this.flying ? [] : [[px, py]]; if (!this.flying && Math.hypot(this.mv[0], this.mv[1]) > 0.3) ppl0.push([px + this.mv[0] * 1.2, py + this.mv[1] * 1.2]); // flying: 「자유 시점」으로 나는 중(main.js). 차가 나를 사람으로 보지 않는다
    const nMe = ppl0.length, R0 = this.rider; if (this.people) for (const p of this.people()) { ppl0.push([p.x, p.y]); if (p.v > 0.3 && p.mode === 'walk') ppl0.push([p.x + Math.cos(p.hd) * p.v * 1.2, p.y + Math.sin(p.hd) * p.v * 1.2]); } // 2026-12-12 더함(예오스: 골목에 선 차와 행인이 겹친다): 행인도 나처럼 1.2초 뒤 자리를 본다. 꺾는 차가 걷는 줄에 머리를 들이밀기 전에 서서 사람을 먼저 보낸다(道路交通法 38조처럼)
    for (const c of this.cars) {
      const HALF = CARL / 2 + c.ex; // 「차 모델 바꾸기」 긴 차(트럭)는 이 안의 계산이 모두 제 길이를 쓴다
      const leg = c.leg, alley = !leg.main, path = this.path(c);
      const seeMe = Math.abs((this.meUp || 0) - (c.up || 0)) < 2.4, seeP = !(c.up > 0.4), ppl = seeMe ? (seeP ? ppl0 : ppl0.slice(0, nMe)) : seeP ? ppl0.slice(nMe) : NONE, R = seeMe ? R0 : null; // up: 땅에서 뜬 높이(고가차도 위의 차, worldtraffic.js). meUp: 나의 것(육교·고가차도). 층이 다른 사람은 보지 않는다
      let gap = 1e9, dv = 0, vlim = leg.vmax, latT = 0, latR = 0, rid = false;
      const lim = (v, d) => { const e = Math.sqrt(v * v + 2 * BENV * Math.max(0, d)); if (e < vlim) vlim = e; };
      let bid = 0; const block = (d, rel, id = 0) => { if (d < gap) { gap = Math.max(0.01, d); dv = rel; bid = id; } };
      // 꺾기 전에 미리 줄인다
      if (c.turn) lim(c.turn.vmax, leg.L - c.s);
      { const t = leg.sigL ? leg : c.turn, w = t && t.sigL; if (w) { const d = w.s + (t === leg ? 0 : leg.L) - c.s; if (d > -0.6 && d < 16 && ppl.some(([x, y]) => { const rx = x - w.p[0], ry = y - w.p[1], a = rx * w.d[0] + ry * w.d[1], l = ry * w.d[0] - rx * w.d[1]; return a > w.w0 && a < w.w1 && l < w.hw && l > (w.hw > 6 ? 0.5 : -3); })) block(Math.max(0.01, d + S0 - 0.3), c.v); } } // 꺾어 들어갈 길의 건널목을 건너는 사람을 먼저 보낸다
      if (this.rails) this.rails(c, block); // 새 도시: 건널목(worldtraffic.js)
      // 신호: 노랑·빨강이면 편하게 설 수 있을 때 선다
      if (leg.sig) {
        const dStop = leg.sNode - c.s - leg.sig.stopD - HALF, lt = leg.sig.main ? sig.main : sig.cross; const at = dStop > -0.3 || (dStop > -3 && c.v < 2); // 정지선 앞이거나, 선을 조금 넘어 서 있다시피 한 차(급히 서느라 넘은 차가 빨간불에 그대로 나가지 않게)
        if (lt !== 'g' && at && (lt === 'r' || (c.v * c.v) / (2 * (c.bc || BCOMF)) < dStop + 0.5)) block(dStop, c.v);
        else if (lt === 'g' && at && dStop < 30 && this.cars.some(q => q !== c && !q.leg.sigL && Math.abs(Math.cos(q.h - c.h)) < 0.5 && this.inBox(q, leg))) block(dStop, c.v); // 초록이어도 가로지르는 차가 아직 교차로 안에 있으면 기다린다
      }
      // 2026-12-12 고침(차끼리 겹침): 골목에서 큰길로 나가거나 건너는 차는 큰길이 빈 것을 한 번 보고 갈림목을 잡는다(commit). 그 뒤 사람 따위에 막혀 늦게 들어가면, 그사이 큰길로 달려온 차가 그대로 들이받았다(꺾는 차는 큰길 차의 갈 길에 들어와야 보였다).
      //   큰길 차는 앞 40m 안의 갈림목을 골목 차가 잡고 있으면 갈림목 9m 앞에서 선다(편하게 설 수 있을 때만). 골목 차가 갈림목에서 12m 벗어나 잡은 것을 놓으면 다시 간다. 거리는 Claude가 정했다
      if (leg.main && this.locks.size) for (const N of [leg.to, c.nx && c.nx.to]) {
        const id = N && this.locks.get(N[0] + '_' + N[1]); if (id === undefined || id === c.id) continue;
        const q = this.cars.find(o => o.id === id); if (q && this.past && this.past(q, N)) continue; if (!q || !q.lock || (q.lock.leg.main && !q.lock.leg.minor)) continue; // minor: 새 도시에서 더 넓은 큰길에 길을 내주는 큰길
        const p = this.P(N), dx = p[0] - c.x, dy = p[1] - c.y, ch = Math.cos(c.h), sh = Math.sin(c.h), al = dx * ch + dy * sh;
        if (al < 0 || al > 40 || Math.abs(-dx * sh + dy * ch) > 8) continue;
        const ds = al - 9; if (ds > -1 && (c.v * c.v) / (2 * BCOMF) < ds + 1.5) block(Math.max(0.01, ds), c.v, q.id); break;
      }
      if (this.peek) this.peek(c, leg, sig, block, lim); // 새 도시(worldtraffic.js): 다음 칸이 짧으면 그 끝의 신호·멈춤까지 미리 본다
      // 문: 골목으로 꺾기(in), 골목 갈림목(jn), 큰길 앞 정지선(stop)
      let gt = leg.gate;
      if (gt && !gt.done) {
        const d = gt.s - c.s;
        if (gt.type === 'in') { if (d < 14 && !this.commit(c, leg, gt) && d < 8) { this.replan(c, this.straight(leg)); this.log.취소++; } }
        else {
          lim(VJ, d);
          if (gt.type === 'stop' && d < 1.2 && c.v < 0.3) gt.halted = true;
          if (c.v < 0.3 && d < 3) gt.wait = (gt.wait || 0) + h;
          if (d < 14 && (gt.type === 'jn' || gt.halted)) this.commit(c, leg, gt);
          gt = c.leg.gate; if (gt && !gt.done) block(gt.s - c.s + S0 - 0.3, c.v);
        }
      } else if (gt && gt.type === 'jn') lim(VJ, Math.max(0, gt.s - c.s)); // 갈림목을 지나는 동안에도 서행
      // 사람: 갈 길 1.15m 안이면 그 앞에서 서고, 옆 2.3m 안을 지날 때는 기어간다. 6m 길에서 한쪽에만 사람이 있으면 반대쪽으로 조금 비킨다
      // 「자전거」(2026-12-13 정리, 예오스: 길어깨를 1.5m로 넓히고 차가 자전거를 피해 옆으로 비키던 처리는 없앤다) 같은 방향으로 가는(서 있는) 자전거:
      //   자동 자전거는 길어깨(연석에서 0.6m)로 달려서 차로의 차와 옆으로 2.15m(2차로)·2.5m(4차로 바깥 차로) 떨어진다. 차는 비키지 않고 제 차로로 지나간다.
      //   자전거가 차로 안(차 가운데에서 옆으로 BCLR 안)에 있으면 앞차처럼 따라간다. 6m 길·골목에서도 따라간다.
      const rsp = R ? Math.hypot(this.mv[0], this.mv[1]) : 0;
      // 꺾으려는 차는 교차점으로 달려오는 자전거(20m 안)를 먼저 보낸다: 꺾기 시작하는 자리에서 기다린다(같은 방향으로 내 앞에 가는 차는 그대로 꺾는다)
      if (R && c.turn && leg.kind === 'link' && rsp > 1) {
        const nx = leg.nodeP[0] - px, ny = leg.nodeP[1] - py, dn = Math.hypot(nx, ny), ch = Math.cos(c.h), sh = Math.sin(c.h), al = (px - c.x) * ch + (py - c.y) * sh;
        if (dn < 20 && this.mv[0] * nx + this.mv[1] * ny > 0 && !(R[0] * ch + R[1] * sh > 0.7 && al > HALF + 1)) block(leg.L - c.s - 0.3, c.v);
      }
      if (R && leg.kind === 'link') {
        const rx = px - c.x, ry = py - c.y, ch = Math.cos(c.h), sh = Math.sin(c.h), al = rx * ch + ry * sh, la = -rx * sh + ry * ch; // 차의 지금 자리에서 자전거까지: 앞으로 al, 왼쪽으로 la
        if (R[0] * ch + R[1] * sh > 0.7 && Math.abs(la) < 4.5 && al > -(HALF + 3.5) && al < 45) {
          rid = true;
          if (Math.abs(la) < BCLR + (c.wd || 0) && al > HALF + 0.6) block(al - HALF - 1.3, c.v - (this.mv[0] * ch + this.mv[1] * sh));
          // 왼쪽으로 꺾기 전(巻き込み): 왼쪽 뒤에서 달려오는 자전거가 있으면 꺾기 시작하는 자리에서 기다렸다가 자전거를 먼저 보낸다
          if (c.turn && leg.end === 'L' && la > 0.3 && la < 4 && al > -14 && al < HALF + 1 && Math.hypot(this.mv[0], this.mv[1]) > 1) block(leg.L - c.s - 0.3, c.v);
        } else if (alley && la < 0 && la > -2.6 && al > -(HALF + 1) && al < 25) latR = Math.min(leg.cls === 'D' ? 0.7 : 1.0, Math.max(0, c.lat + 1.35 + la)); // 2026-12-12 고침: 골목에서 마주 오거나 서 있는 자전거(차 오른쪽)를 지날 때 차 가운데에서 1.35m(차 옆면에서 0.5m)가 되게 왼쪽으로 비킨다. 4m 길은 0.7m까지. 전에는 비키지 않고 옆면 0.15m로 스쳐 갔다
      }
      for (const [k, [x, y]] of ppl.entries()) {
        if (rid && k < nMe) continue; // 자전거는 위에서 봤다
        if (Math.abs(x - c.x) > 34 || Math.abs(y - c.y) > 34) continue;
        // 자전거가 이미 차 옆에 와 있거나(차 앞머리보다 뒤), 꺾는 중인 차나 좁은 길의 차 앞 가장자리에 자전거가 서 있다: 차가 서지 않고 (좁은 길에서는 기어서) 마저 지나간다. 자전거가 기다린다(autowalk.js). 둘 다 서서 엉키지 않게
        const s = this.hit(path, x, y, 1.15 + (c.wd || 0), c.lat), pass = R && k < nMe && ((s < HALF + 0.2 && this.hit(path, x, y, 0.8 + (c.wd || 0), c.lat) === Infinity) || ((leg.kind === 'turn' || !leg.main) && rsp < 1 && this.hit(path, x, y, 0.95 + (c.wd || 0), c.lat) === Infinity)); // 2026-12-12 고침: 차 바로 앞(가는 줄에서 0.8m 안)의 자전거는 옆에 와 있는 것으로 치지 않는다(차가 가까이 기어 오다가 자전거를 뚫고 지나갔다)
        if (s < Infinity && !pass) block(s - HALF - 0.7, c.v);
        if (leg.main && leg.kind === 'link') continue;
        const n = this.hit(path, x, y, 2.3, c.lat); if (n < HALF + 9) lim(VPASS, n - HALF - 1.5);
      }
      // (2026-12-11 뺐다, 예오스: 차가 사람에게 밀려 벽 쪽으로 갔다 왔다 부들거린다. 사람이 벽에 붙는 게 맞다) 사람 때문에 옆으로 비키지 않는다
      // 다른 차: 갈 길 안의 차를 따라간다. 마주 오는 골목 차와는 서로 왼쪽으로 비켜 지나간다
      // 2026-12-14 고침(simtest에서 C 골목의 마주 오는 두 차가 0.14m까지 겹친 것): 서로 막혀 다른 차를 무시하는 동안(ghost)에도 마주 오는 차는 비켜 있는다.
      //   전에는 ghost면 이 줄 전체를 건너뛰어 옆으로 비키기(latT)도 멈췄고 모든 차를 무시했다. 비켜 있던 두 차가 길 가운데로 돌아오면서 서로 뚫고 지나갔다.
      //   이제 ghost는 서로 막던 그 차(c.gq)의 막힘(block)만 건너뛴다. 다른 차는 그대로 따라가고 비킨다
      if (c.ghost > 0) c.ghost -= h;
      for (const q of this.cars) {
        if (q === c || Math.abs(q.x - c.x) > LOOK + 4 || Math.abs(q.y - c.y) > LOOK + 4) continue;
        if (this.apart && this.apart(c, q)) continue; // 새 도시: 같은 길의 반대 차로
        const cs = Math.cos(q.h - c.h), ux = Math.cos(q.h), uy = Math.sin(q.h), hx = k => (k.leg.kind === 'turn' ? k.leg.H[k.leg.H.length - 1] : k.h), onc = Math.cos(hx(q) - hx(c)) < -0.6 && alley && !q.leg.main; // 돌고 있는 차는 돌아 나올 방향으로 본다
        if (alley && leg.kind === 'link' && leg.cls === 'C' && q.lock && (q.leg.kind === 'turn' || q.leg === q.lock.leg) && q.nx.from[0] === leg.to[0] && q.nx.from[1] === leg.to[1] && q.nx.to[0] === leg.from[0] && q.nx.to[1] === leg.from[1]) latT = 1.0; // 내 길로 꺾어 들어올 차가 있다: 미리 왼쪽으로
        if (onc) { // 다 지나갈 때까지(그 차의 뒤가 내 뒤를 지날 때까지) 비켜 있는다
          const rx = q.x - c.x, ry = q.y - c.y, al = rx * Math.cos(c.h) + ry * Math.sin(c.h), s = al > -5.5 && al <= 0 && Math.abs(-rx * Math.sin(c.h) + ry * Math.cos(c.h)) < 3.2 ? 0 : this.hit(path, q.x, q.y, 2.7, 0);
          if (s < 34) { if (leg.cls === 'C') latT = 1.0; lim(VPASS, s - HALF - 9); }
        }
        let s = Infinity; for (const k of q.ks || [-1.5 - q.ex, 0, 1.5 + q.ex]) { const d = this.hit(path, q.x + ux * k, q.y + uy * k, (onc ? 1.75 : 1.55) + (c.wd || 0) + (q.wd || 0), c.lat); if (d > 1.2 && d < s) s = d; } // 이미 내 옆에 와 있는 부분은 막는 것으로 치지 않는다
        if (s < Infinity && !(c.ghost > 0 && q.id === c.gq)) { const d = s - HALF - 0.8; block(onc ? d / 2 : d, onc ? c.v : c.v - q.v * Math.max(0, cs), q.id); }
      }
      // 따라가기(IDM)
      const v0 = Math.max(0.6, vlim), am = c.am || AMAX, ss = S0 + c.v * THW + (c.v * dv) / (2 * Math.sqrt(am * (c.bc || BCOMF)));
      c.a = Math.max(-8, am * (1 - (c.v / v0) ** 4 - (ss / Math.max(gap, 0.01)) ** 2)); c.v = Math.max(0, c.v + c.a * h);
      // 두 차가 서로를 막고 8초 넘게 서 있으면 한쪽이 잠깐 다른 차를 무시한다(행인과 같은 방법)
      c.blk = bid; const bq = bid && c.v < 0.05 ? this.cars.find(q => q.id === bid) : null;
      // 2026-12-14 고침: 둘 중 한쪽만 무시한다(상대가 이미 무시하는 중이면 나는 기다린다). 전에는 같은 때 같이 서서 8초가 같이 차고 둘 다 무시해 서로 다가갔다
      //   2026-12-14 고침: 골목에서 마주 보고 선 차는 상대가 나 말고 다른 것(벽 쪽 행인 등)에 막혀 있어도 서로 막힌 것으로 센다. 세는 값은 조건이 잠깐 깨지면 0으로 돌리지 않고 천천히 줄인다.
      //   전에는 상대의 막힘이 나와 행인 사이를 오가며 8초가 다 차기 전에 0으로 돌아가, 비켜 줄 차가 31초 넘게 섰다(simtest 앞 상태를 이어 둔 장면)
      const facing = bq && alley && Math.cos(bq.h - c.h) < -0.6;
      if (bq && (bq.blk === c.id || facing) && bq.v < 0.05 && !(bq.ghost > 0)) { if ((c.stuck += h) > 8) { c.ghost = 4; c.gq = bq.id; c.gT = 0; c.stuck = 0; this.log.무시++; } } else c.stuck = Math.max(0, c.stuck - h);
      // 2026-12-14 더함: 무시해서 움직이는 중이면 그 차와 다 비껴 지날 때까지(9m 밖) 무시를 이어 간다(합쳐 20초까지). 전에는 4초 만에 끝나 다시 막혀 서고 8초를 또 기다려, 비켜 줄 차가 30초 넘게 섰다. 수치는 Claude가 정했다
      if (c.ghost > 0) { c.gT = (c.gT || 0) + h; if (c.ghost < 0.5 && c.v > 0.3 && c.gT < 20) { const q = this.cars.find(k => k.id === c.gq); if (q && Math.hypot(q.x - c.x, q.y - c.y) < 9) c.ghost = 0.5; } }
      // 2026-12-14 더함: 무시하는 동안에도 다른 차의 몸(원 셋)에 CAR_HARD보다 가까워지는 걸음은 하지 않는다(비킬 자리가 모자라면 그대로 선다). 수치는 Claude가 정했다(simtest가 겹침으로 세는 1.4m보다 조금 넉넉히)
      if (c.ghost > 0 && c.v > 0) { const ux = Math.cos(c.h), uy = Math.sin(c.h), dd = c.v * h; for (const q of this.cars) { if (q === c || Math.abs(q.x - c.x) > 8 || Math.abs(q.y - c.y) > 8) continue; const m0 = bodyGap(c.x, c.y, c.h, q, c.ex), m1 = bodyGap(c.x + ux * dd, c.y + uy * dd, c.h, q, c.ex); if (m1 < CAR_HARD && m1 < m0) { c.v = 0; break; } } }
      if (this.guard) this.guard(c, h, ppl);
      // 옆으로 비키기: 굴러가는 만큼만
      if (latT) c.latHold = 2.0; else if (c.latHold > 0) { c.latHold -= h; latT = 1.0; } // 마주 오는 차를 비켰으면 2초는 그대로 있다(비켰다 돌아왔다 떨지 않게)
      c.latT = latT; c.gap = gap; // 시험에서 들여다보는 값
      let latTo = !c.leg.main ? Math.max(latT, latR) : c.pull || 0; // pull: 정류장에 붙는 버스(worldtraffic.js)
      if (latTo > c.lat) { const ux = Math.cos(c.h), uy = Math.sin(c.h); for (const [x, y] of ppl) { const dx = x - c.x, dy = y - c.y, f = dx * ux + dy * uy, l = dy * ux - dx * uy; if (f > -2.9 && f < 2.9 && l > 0 && l < 1.45) { latTo = c.lat; break; } } } // 「선 차 비켜 걷기」(2026-12-13) 왼쪽 옆에 사람이 있으면(차 옆면에서 0.6m 안) 그쪽으로 더 붙지 않는다: 벽에 붙어 선 사람을 차가 옆으로 밀고 들어가던 것(simtest full에서 1건)
      const lr = c.ks ? 0.1 * c.v * h : 0.35 * Math.max(c.v, 0.35) * h; c.lat += Math.max(-lr, Math.min(lr, latTo - c.lat)); // 큰길에서는 옆으로 비키지 않는다(c.lat는 0으로 돌아온다)
      c.s += c.v * h; c.spin += (c.v * h) / 0.3;
      while (c.s >= c.leg.L) {
        c.s -= c.leg.L; c.i = 0;
        if (c.turn) { c.leg = c.turn; c.turn = null; }
        else { const r = this.plan(c, c.nx); c.leg = r.leg; c.turn = r.turn; c.nx = r.nx; c.hist.push(c.leg.from[0] + '_' + c.leg.from[1]); if (c.hist.length > 5) c.hist.shift(); c.hops = c.leg.main ? 0 : c.hops + 1; if (c.leg.main) { c.lane = c.leg.lane; c.met = false; } }
      }
      this.place(c); if (!c.met && !c.leg.main && Math.hypot(c.x - px, c.y - py) < 30) c.met = true;
      for (const w of ['lock', 'prev']) { const l = c[w]; if (l && c.leg !== l.leg && c.leg.kind === 'link' && Math.hypot(c.x - l.p[0], c.y - l.p[1]) > l.r) this.unlock(c, w); }
    }
    // 멀어진 차는 없앤다(골목의 차는 더 가까이에서)
    this.cars = this.cars.filter(c => { if (c.gone) { this.unlock(c, 'lock'); this.unlock(c, 'prev'); return false; } const r = Math.hypot(c.x - px, c.y - py), keep = r < (c.leg.main ? FAR : o.alleyFar); if (!keep) { this.unlock(c, 'lock'); this.unlock(c, 'prev'); } return keep; });
    // 새 차: 250m쯤 밖, 그 줄이 내 쪽으로 들어오는 자리에서
    if ((this.spawnT -= h) <= 0 && this.cars.length < Math.min(o.nCars, MAXCAR - 1)) {
      this.spawnT = 0.5 + this.rng();
      this.spawn(px, py);
    }
  }
  /** 「골목 차」 a에서 b로 6m 길·골목을 건너도 되는가(자동 걷기): 그 줄 위에 차가 없고, 움직이는 차가 4초 안에 그 줄을 지나지 않는다. 서 있는 차 앞으로는 건넌다 */
  crossClear(a, b, T = 4) { // T(2026-12-14, 예오스: 큰길도 거리 16m가 아니라 차가 닿을 때까지의 시간으로): 이 시간(초) 안에 건너는 줄에 닿을 차가 있으면 false
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, pts = [0.1, 0.3, 0.5, 0.7, 0.9].map(t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    for (const c of this.cars) {
      if (c.up > 1.5 || Math.abs(c.x - mx) > 60 || Math.abs(c.y - my) > 60) continue;
      const ux = Math.cos(c.h), uy = Math.sin(c.h);
      for (const [x, y] of pts) for (const k of discs(c)) if (Math.hypot(c.x + ux * k - x, c.y + uy * k - y) < 1.9 + (c.wd || 0)) return false;
      if (c.v < 0.5) continue;
      const path = this.path(c), reach = HALF + c.v * T + 2;
      for (const [x, y] of pts) if (this.hit(path, x, y, 1.5, c.lat) < reach) return false;
    }
    return true;
  }
  /** 그 자리 r 안에 움직이는 차가 없는가(길을 건너도 되는가) */
  clear(x, y, r) { return !this.cars.some(c => c.v > 0.5 && !(c.up > 1.5) && Math.hypot(c.x - x, c.y - y) < r); }
  /** 가장 가까운 신호 교차로 자리 */
  nearSig(x, y) { const g = this.gen, at = g.lineAt(x, y); return g.pos(Math.round(at[0] / 4) * 4, Math.round(at[1] / 4) * 4); }
}
