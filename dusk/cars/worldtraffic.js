// 새 도시의 차(2026-12-22, 설계_뼈대_옮기기.md 걸음 7). 움직이는 법(따라가기, 사람·자전거·마주 오는 차 피하기, 갈림목 잡기)은 citytraffic.js 그대로이고, 길을 고르고 그 모양을 만드는 부분만 길 그래프(roadgraph.js)로 바꾼다.
// 옛 도시와 다른 것:
//   - 길이 굽는다: 칸(leg) 하나가 갈림목에서 갈림목까지의 꺾은선이고, 차선은 길 가운데선을 옆으로 민 선이다. 차로 수는 길 폭에서 나온다(laneOffs).
//   - 신호는 worldgen이 고른 갈림목에만 있다(실제 도쿄의 몫). 신호 교차로에서는 6m 길·골목의 차도 신호를 따른다.
//   - 신호 없이 큰길끼리 만나면 넓은 쪽(갈림목의 ax)이 먼저 가고, 다른 쪽은 멈췄다가 빌 때 들어간다(minor).
//   - 갈래가 다 막다른 길이면 들어가지 않고, 갈 데가 없는 차는 없앤다(gone).
// 수치와 규칙은 Claude가 정했다.
import { CityTraffic, poly, pickW, discs } from './citytraffic.js'; import { BUS, LINES, lineAt, routeOf } from './busplan.js';
import { RoadGraph, laneOffs } from './roadgraph.js';
import { KINDS, pickCar } from './cars.js';
import { Trains, gateAt } from './trains.js'; import { deckZ, flyAt } from '../city/world/flyover.js';
const V0 = 8.5, HALF = 2.3, VC = 4.6, VD = 2.9, VTURN = 2.8, IN = 250, FAR = 300;
const side9 = a => !!a && !a.fly && a.C.some(c => c.fly); // 고가의 옆길(측도)을 지나는 줄
const room = C => C.carr - laneOffs(C)[laneOffs(C).length - 1] > 2.6; /* 버스가 왼쪽으로 꺾을 때 뒷바퀴가 안쪽을 1.5m쯤 질러가도 연석에 안 오르는 길 */
const main = c => c === 'A' || c === 'B', eq = (a, b) => a[0] === b[0] && a[1] === b[1], ang = (d, e) => Math.atan2(d[0] * e[1] - d[1] * e[0], d[0] * e[0] + d[1] * e[1]);
/** 꺾기: 두 직선(g1 끝, g2 처음)을 부드럽게 잇는다. 원호가 들어갈 자리가 모자라면 짧은 쪽에 맞춘다 */
function turnPts(g1, g2, R, P0) {
  const d1 = g1.d, d2 = g2.d, cr = d1[0] * d2[1] - d1[1] * d2[0], dt = d1[0] * d2[0] + d1[1] * d2[1]; let I; if (Math.abs(cr) < 0.15) I = [(g1.b[0] + g2.a[0]) / 2, (g1.b[1] + g2.a[1]) / 2]; else { const wx = g2.a[0] - g1.b[0], wy = g2.a[1] - g1.b[1], t = (wx * d2[1] - wy * d2[0]) / cr; I = [g1.b[0] + d1[0] * t, g1.b[1] + d1[1] * t]; }
  const phi = Math.acos(Math.max(-1, Math.min(1, dt))), want = R * Math.tan(Math.min(phi, 2.6) / 2), r1 = (I[0] - P0[0]) * d1[0] + (I[1] - P0[1]) * d1[1] - 0.5, r2 = (g2.e[0] - I[0]) * d2[0] + (g2.e[1] - I[1]) * d2[1] - 0.8, a = Math.max(0.3, Math.min(want, r1)), b = Math.max(0.3, Math.min(want, r2)), on = (q, o, d) => { const t = (q[0] - o[0]) * d[0] + (q[1] - o[1]) * d[1]; return [o[0] + d[0] * t, o[1] + d[1] * t]; }, t1 = on([I[0] - d1[0] * a, I[1] - d1[1] * a], g1.b, d1), t2 = on([I[0] + d2[0] * b, I[1] + d2[1] * b], g2.a, d2), k = 0.62, c1 = [t1[0] + d1[0] * a * k, t1[1] + d1[1] * a * k], c2 = [t2[0] - d2[0] * b * k, t2[1] - d2[1] * b * k], pts = [], n = Math.max(5, Math.ceil((a + b) / 0.9)); // k: 원호에 가까운 3차 곡선
  for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; pts.push([0, 1].map(z => u * u * u * t1[z] + 3 * u * u * t * c1[z] + 3 * u * t * t * c2[z] + t * t * t * t2[z])); }
  return { t1, t2, pts, h1: Math.atan2(d1[1], d1[0]), h2: Math.atan2(d2[1], d2[0]) }; }
/** 곧게 가는데 길이 꺾이는 자리: 두 선을 원호로 잇는다. cut: 모서리를 질러 가는 폭의 한도(좁은 두 방향 길에서 가운데선을 넘지 않게) */
function bend(g1, g2, P0, cut) {
  const d1 = g1.d, d2 = g2.d, cr = d1[0] * d2[1] - d1[1] * d2[0], dt = d1[0] * d2[0] + d1[1] * d2[1]; if (dt < 0.7 || Math.abs(cr) < 0.018) return null; const wx = g2.a[0] - g1.b[0], wy = g2.a[1] - g1.b[1], t = (wx * d2[1] - wy * d2[0]) / cr; if (Math.abs(t) > 12) return null; const I = [g1.b[0] + d1[0] * t, g1.b[1] + d1[1] * t], phi = Math.acos(Math.min(1, dt)), k = Math.tan(phi / 2);
  const T = Math.min(7, (cut * k) / (1 / Math.cos(phi / 2) - 1), (I[0] - P0[0]) * d1[0] + (I[1] - P0[1]) * d1[1] - 0.5, 0.45 * ((g2.b[0] - I[0]) * d2[0] + (g2.b[1] - I[1]) * d2[1])); if (T < 0.6) return null; const R = T / k, sg = cr > 0 ? 1 : -1, t1 = [I[0] - d1[0] * T, I[1] - d1[1] * T], t2 = [I[0] + d2[0] * T, I[1] + d2[1] * T], C = [t1[0] - d1[1] * sg * R, t1[1] + d1[0] * sg * R], a0 = Math.atan2(t1[1] - C[1], t1[0] - C[0]), n = Math.max(2, Math.ceil((R * phi) / 1.2)), pts = []; for (let i = 0; i <= n; i++) { const a = a0 + (sg * phi * i) / n; pts.push([C[0] + R * Math.cos(a), C[1] + R * Math.sin(a)]); } pts[0] = t1; pts[n] = t2; return { t1, t2, pts, h1: Math.atan2(d1[1], d1[0]), h2: Math.atan2(d2[1], d2[0]) }; }
/** 칸 안의 굽은 자리(꺾은선의 점)를 원호로 바꾼다: 차 머리가 가는 쪽과 어긋난 채 옆으로 미끄러지지 않게(2026-12-22, 5m 넘게 어긋나 골목의 행인을 스쳤다). 질러 가는 폭은 cut 안, 다만 도는 반경은 Rm보다 작지 않게 */
function round(P, Rm, cut) {
  const n = P.length, o = [P[0]]; for (let i = 1; i < n - 1; i++) { const p = P[i], q = o[o.length - 1], r = P[i + 1], l1 = Math.hypot(p[0] - q[0], p[1] - q[1]), l2 = Math.hypot(r[0] - p[0], r[1] - p[1]); if (l1 < 0.05 || l2 < 0.05) continue; const d1 = [(p[0] - q[0]) / l1, (p[1] - q[1]) / l1], d2 = [(r[0] - p[0]) / l2, (r[1] - p[1]) / l2], tn = ang(d1, d2), phi = Math.abs(tn); if (phi < 0.02) { o.push(p); continue; }
    const R = Math.max(tn < 0 ? Math.min(Rm, 5) : Rm, Math.min(60, (tn < 0 ? cut * 0.35 : cut) / (1 / Math.cos(Math.min(phi, 2.4) / 2) - 1))), T = Math.min(R * Math.tan(Math.min(phi, 2.4) / 2), l1 - 0.1, i === n - 2 ? l2 - 0.1 : l2 * 0.5), A = [p[0] - d1[0] * T, p[1] - d1[1] * T], B = [p[0] + d2[0] * T, p[1] + d2[1] * T], m = Math.max(3, Math.min(12, Math.ceil(phi / 0.17))); if (T < 0.1) { o.push(p); continue; } if (Math.hypot(A[0] - q[0], A[1] - q[1]) > 0.06) o.push(A);
    for (let k = 1; k <= m; k++) { const t = k / m, u = 1 - t, z = 0.62; o.push([0, 1].map(j => u * u * u * A[j] + 3 * u * u * t * (A[j] + d1[j] * T * z) + 3 * u * t * t * (B[j] - d2[j] * T * z) + t * t * t * B[j])); } }
  o.push(P[n - 1]); return o; }
const carGap = (x, y, h, c, q) => { let m = 9; for (const k of discs(c)) for (const l of discs(q)) m = Math.min(m, Math.hypot(x + Math.cos(h) * k - q.x - Math.cos(q.h) * l, y + Math.sin(h) * k - q.y - Math.sin(q.h) * l)); return m - (c.wd || 0) - (q.wd || 0); };
export class WorldTraffic extends CityTraffic {
  constructor(gen, seed, getPos, G, opt = {}) { super(gen, seed, getPos, G, opt); }
  get rg() { return (this._rg ||= new RoadGraph(this.gen)); }
  view() { const [x, y] = this.me || this.getPos(); return this.rg.at(x, y); }
  nd(k) { const v = this.view().get(k); return v || null; }
  arm(a, b) { const n = this.nd(a); return n ? n.arms.find(q => eq(q.to, b)) || n.fly?.find(q => eq(q.to, b)) || null : null; }
  /** 갈림목 n에서 온 쪽(from)으로 나가는 갈래. 고가차도로 온 차면 그 길을 땅에서 거꾸로 가는 갈래. din: 들어오는 방향 */
  back(n, from, din) { return n.arms.find(a => eq(a.to, from)) || (n.fly?.some(a => eq(a.to, from)) ? n.arms.reduce((b, a) => { const c = -(a.d[0][0] * din[0] + a.d[0][1] * din[1]); return c > 0.9 && (!b || c > b[0]) ? [c, a] : b; }, null)?.[1] : null) || null; }
  P(k) { const n = this.nd(k); return n ? n.p : [k[0] / 10, k[1] / 10]; }
  has(a, b) { return !!this.arm(a, b); }
  cls(a, b) { return this.arm(a, b)?.cls || 'C'; }
  stretch(a, b) { return a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]) ? a + '|' + b : b + '|' + a; }
  /** 차선 하나의 선: P 꺾은선(가운데선을 왼쪽으로 민 것), d 끝 방향, d0 처음 방향, a 처음, b 끝, e 첫 토막의 끝 */
  line(a, b, lane) {
    const q = this.arm(a, b); if (!q) { const p = this.P(a), r = this.P(b), l = Math.hypot(r[0] - p[0], r[1] - p[1]) || 1, d = [(r[0] - p[0]) / l, (r[1] - p[1]) / l]; return { P: [p, r], a: p, b: r, e: r, d, d0: d, L: l, cls: 'C', C: null }; }
    const memo = (q.ln ||= []); if (memo[lane]) return memo[lane]; const o = q.C.map(c => { const z = laneOffs(c); return lane === 9 ? z[z.length - 1] : z[Math.min(lane, z.length - 1)]; }), n = q.pts.length, P = [];
    for (let i = 0; i < n; i++) { const k0 = Math.max(0, i - 1), k1 = Math.min(n - 2, i), d0 = q.d[k0], d1 = q.d[k1], p = q.pts[i]; if (i === 0 || i === n - 1) { const d = i ? d0 : d1, w = o[i ? k0 : k1]; P.push([p[0] - d[1] * w, p[1] + d[0] * w]); continue; } const mx = -(d0[1] + d1[1]), my = d0[0] + d1[0], m = Math.hypot(mx, my) || 1, c = Math.max(0.5, (mx * -d1[1] + my * d1[0]) / m), w = (o[k0] + o[k1]) / 2 / c; P.push([p[0] + (mx / m) * w, p[1] + (my / m) * w]); }
    const dir = (u, v) => { const l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1; return [(v[0] - u[0]) / l, (v[1] - u[1]) / l]; };
    return (memo[lane] = { P, a: P[0], b: P[n - 1], e: P[1], s: P[n - 2], d: dir(P[n - 2], P[n - 1]), d0: dir(P[0], P[1]), L: q.L, cls: q.cls, C: q.C[0], C1: q.C[q.C.length - 1] }); }
  /** 칸 끝의 갈래들을 들어온 방향에서 본 각도로: { S, L, R: 갈래 또는 null, all } */
  turns(leg) { const n = this.nd(leg.to), q = this.arm(leg.from, leg.to), o = { S: null, L: null, R: null, all: [], n, d: q ? q.d[q.d.length - 1] : [1, 0] }; if (!n || !q) return o; const bk = q.fly ? this.back(n, leg.from, o.d) : null; for (const a of n.arms) { if (a === bk || eq(a.to, leg.from) || a.no) continue; const m = this.nd(a.to); o.all.push({ a, t: ang(o.d, a.d[0]), dead: !m || m.dead }); }
    let L = o.all.filter(z => !z.dead); o.live = L; const s = L.filter(z => Math.abs(z.t) < 0.75).sort((x, y) => (main(y.a.cls) - main(x.a.cls)) * (main(leg.cls) ? 1 : 0) || Math.abs(x.t) - Math.abs(y.t))[0]; o.S = s || null; if (n.fly && main(leg.cls)) for (const a of n.fly) if (!eq(a.to, leg.from) && Math.abs(ang(o.d, a.d[0])) < 0.4 && this.nd(a.to)) o.F = a; /* 안쪽 차로는 고가차도로 오른다 */ for (const z of L) { if (z === s || Math.abs(z.t) > 2.75) continue; const k = z.t > 0 ? 'L' : 'R'; if (!o[k] || Math.abs(Math.abs(z.t) - 1.57) < Math.abs(Math.abs(o[k].t) - 1.57)) o[k] = z; } return o; }
  /** 이 갈래가 갈림목에서 앞서는 쪽인가 */
  prior(n, d) { const x = n.ax; return !x || Math.max(-d[0] * x[2] - d[1] * x[3], -d[0] * x[4] - d[1] * x[5]) > 0.97; } // d: 들어오는 방향
  /** 칸 끝에서 넘어서는(또는 들어서는) 큰길의 등급. 없으면 null */
  crossRank(leg) { const t = leg.T || (leg.T = this.turns(leg)); let r = null; for (const z of t.all) if (main(z.a.cls) && !(t.S === z && main(leg.cls))) r = r === 'A' || z.a.cls === 'A' ? 'A' : 'B'; return r; }
  out(type, z, lane) { return { type, to: z.a.to, lane: main(z.a.cls) ? (z.a.C.some(c => c.fly) ? 9 : lane) : 0 }; } // 고가 옆(측도)을 지나는 줄에서는 바깥 차로로(안쪽 차로는 가운데 섬에 걸린다)
  /** 안쪽 차로에서 곧게: 고가차도가 시작하면 그리로. 바깥 차로는 측도 */
  ahead(t, S, leg) { const outer = leg.lane === 9 || leg.lane >= laneOffs(leg.C1).length - 1; return t.F && !outer ? { type: 'S', to: t.F.to, lane: t.F.vk && this.rng() < 0.5 ? 1 : 0 } : this.out('S', S, t.F || leg.C1.fly ? 9 : leg.lane); } /* 측도를 나온 차는 바깥 차로 그대로(발치 앞에서 안쪽으로 옮기면 경사로 벽에 닿았다) */
  straight(leg) { const t = leg.T || (leg.T = this.turns(leg)); if (t.F && t.S && main(leg.cls)) return this.ahead(t, t.S, leg); const z = t.S || t.L || t.R || t.live?.[0] || t.all[0]; return z ? this.out(z === t.S ? 'S' : z.t > 0 ? 'L' : 'R', z, z === t.S && main(leg.cls) && !leg.C1?.fly ? leg.lane : 9) : { type: 'X', to: leg.from, lane: 0 }; }
  leftOut(leg) { const t = leg.T || (leg.T = this.turns(leg)); return t.L && main(t.L.a.cls) ? this.out('L', t.L, 9) : null; }
  choose(c, leg) {
    const t = (leg.T = this.turns(leg)), o = this.o, n = t.n; if (!t.live || !t.live.length) return { type: 'X', to: leg.from, lane: 0 };
    { const q = this.ringOut(c, leg, t, n); if (q) return q; }
    if (c.kind === 'bus' && main(leg.cls)) { const o = this.busWay(c, leg, t, n); if (o) return o; }
    if (main(leg.cls)) {
      const S = t.S && main(t.S.a.cls) ? t.S : null, L = t.L, outer = leg.lane === 9 || leg.lane >= laneOffs(leg.C1).length - 1;
      if (!S) { const l = t.L && main(t.L.a.cls) ? t.L : null, r = t.R && main(t.R.a.cls) ? t.R : null, z = (outer ? l || r : r || l) || t.S || t.L || t.R || t.live[0]; return this.out(z === t.S ? 'S' : z.t > 0 ? 'L' : 'R', z, outer ? 9 : 0); } // 큰길이 끝난다: 바깥 차로는 왼쪽, 안쪽 차로는 오른쪽
      if (S && L && L.a.cls === 'A' && !n.sig && n.n > 2 && !this.prior(n, t.d)) return this.out('L', L, 9); // 신호 없는 넓은 길(19.5m↑)은 가운데 분리대가 있어 건너지 못한다: 왼쪽으로 나간다
      if (L && outer && main(L.a.cls) && this.rng() < (n.sig ? o.pSig : 0.12)) return { ...this.out('L', L, 9), sig: n.sig };
      if (L && outer && !main(L.a.cls) && !n.sig && this.me && Math.hypot(n.p[0] - this.me[0], n.p[1] - this.me[1]) < o.nearR && !c.ex && this.rng() < (c.ride ? o.pRide : o.pIn) && this.alleyN(c) < o.nAlley && this.armOK(c, leg.to, L.a.to)) return this.out('L', L, 0);
      return this.ahead(t, S, leg);
    }
    if (this.crossRank(leg)) { // 큰길 앞: 왼쪽으로 나가거나, 분리대 없는 큰길이면 건너기도 한다. 왼쪽이 없으면 곧게, 오른쪽
      const L = t.L && main(t.L.a.cls) ? t.L : null, wide = t.all.some(z => z.a.cls === 'A'), S = t.S; if (S && (!wide || n.sig) && !c.ride && c.hops < 5 && (!L || this.rng() < 0.4)) return this.out('S', S, main(S.a.cls) ? 9 : 0); if (L) return this.out('L', L, 9); const z = t.L || (wide && !n.sig ? null : S || t.R) || t.live[0]; return this.out(z === S ? 'S' : z.t > 0 ? 'L' : 'R', z, 9);
    }
    const A = this.arms(c, leg); if (!A.length) return this.straight(leg); return pickW(this.rng, A.map(q => [q, q.w]));
  }
  /** 역 앞 둘레 길(한쪽으로만 돈다): 들어온 차는 사람을 내려 주고 나간다(2026-12-28, 예오스: 역 앞에 차들 무한 뺑뺑이 돈다. 전에는 큰길로 나가는 갈래를 만나도 열에 하나만 나갔다).
   *  나갈 데를 만날 때마다 반은 나가고, 들어온 어귀로 돌아오면(한 바퀴) 꼭 나간다. 몫은 Claude가 정했다. 좁은 길뿐이면 들어갈 수 있을 때만 */
  ringOut(c, leg, t, n) {
    const on = a => !!(a && a.C && a.C[0].one), me = this.arm(leg.from, leg.to); if (!on(me)) { c.rgIn = null; return null; } const k0 = leg.from + '', k1 = leg.to + ''; if (!c.rgIn) c.rgIn = { at: k0, seen: new Set([k0]) };
    const X = t.live.filter(z => !on(z.a) && Math.abs(z.t) < 2.6 && (main(z.a.cls) || (!c.ex && this.armOK(c, leg.to, z.a.to)))); if (!X.length) { c.rgIn.seen.add(k1); return null; }
    const again = c.rgIn.seen.has(k1); c.rgIn.seen.add(k1); if (!again && c.rgIn.go !== k1 && this.rng() < 0.5) return null; c.rgIn.go = k1; // go: 다시 셈해도(길을 고쳐 잡을 때) 같은 답
    const B = X.filter(z => main(z.a.cls)), z = pickW(this.rng, (B.length ? B : X).map(q => [q, q.a.w || 1])), type = z === t.S ? 'S' : z.t > 0 ? 'L' : 'R', r = this.out(type, z, 9); return type === 'L' && main(z.a.cls) ? { ...r, sig: n.sig } : r;
  }
  arms(c, leg, okOnly = false) {
    const t = leg.T || (leg.T = this.turns(leg)), N = leg.to, out = [], p = t.n?.p; if (!p) return out;
    for (const z of t.live) { const cls = z.a.cls; if (main(cls) || Math.abs(z.t) > 2.6 || (okOnly && !this.armOK(c, N, z.a.to))) continue; const type = z === t.S ? 'S' : z.t > 0 ? 'L' : 'R';
      let k = (type === 'S' ? 1 : 0.6) * (cls === 'D' ? 0.3 : 1) * (c.hist.includes(z.a.to[0] + '_' + z.a.to[1]) ? 0.05 : 1); if (this.o.bias && this.me) { const mx = this.me[0] - p[0], my = this.me[1] - p[1], ml = Math.hypot(mx, my) || 1; k *= 1 + (c.met ? -0.5 : 1) * this.o.bias * ((z.a.d[0][0] * mx + z.a.d[0][1] * my) / ml); }
      out.push({ type, to: z.a.to, lane: 0, w: k }); } return out; }
  /** 큰길이 비었는가: 갈림목 둘레를 지나는 길 위의 차를 모두 본다. 왼쪽으로 나갈 때는 합류할 방향만 */
  mainClear(c, leg, type) {
    const p = leg.nodeP, to = this.arm(leg.to, c.nx.to), dl = to ? to.d[0] : null; const D = 2 * Math.max(...(this.nd(leg.to)?.arms || []).filter(a => !eq(a.to, leg.from)).map(a => a.C[0].carr), 3) + 8, k = Math.max((type === 'L' ? 0 : D) / 26, (leg.gate?.wait || 0) > 15 ? 0.78 : 1); /* D: 건너는 거리. 넓은 길은 그만큼 큰 틈을 기다린다 */ /* 오래 기다리면 조금 좁은 틈에도 나간다 */
    for (const o of this.cars) { if (o === c || o.up > 1) continue; const dist = Math.hypot(o.x - p[0], o.y - p[1]); if (dist > 90) continue; if (o.leg.kind === 'turn') { if (dist < 14) return false; continue; } if (!o.leg.main || (o.leg.gate && o.leg.gate.type !== 'in' && !o.leg.gate.done && eq(o.leg.to, leg.to))) continue;
      const near = eq(o.leg.from, leg.to) && dist < 15 && o.v < 2; let s = Infinity, d = null; for (const [ax, ay, dx, dy, l, d0] of this.path(o, 100)) { const rx = p[0] - ax, ry = p[1] - ay, al = rx * dx + ry * dy; if (al < -1 || al > l + 1 || Math.abs(rx * -dy + ry * dx) > 17) continue; s = d0 + al; d = [dx, dy]; break; }
      if (type === 'L' && dl) { const q = d || [Math.cos(o.h), Math.sin(o.h)]; if (q[0] * dl[0] + q[1] * dl[1] < 0.4) continue; if (near) return false; if (s < Math.max(o.v, 3) * 6 * k) return false; } else if (s < Math.max(o.v, 3) * 7 * k || dist < 13) return false; }
    return true; }
  plan(c, stub, force = null) {
    const { from, to, lane } = stub, g = this.line(from, to, lane), mn = main(g.cls), P0 = stub.start || g.a, n = this.nd(to), q = this.arm(from, to);
    const leg = { kind: 'link', from, to, lane, cls: g.cls, C1: g.C1 || { rank: 2, carr: 3, median: 0 }, main: mn, u: g.d, start: stub.start, nodeP: this.P(to), sk: g.cls === 'D' ? this.stretch(from, to) : null, gate: null, sig: null, vmax: mn ? c.v0 * (q?.vk || 1) : (g.cls === 'C' ? VC : VD) * c.k };
    const ch = force || this.choose(c, leg), nx = { from: to, to: ch.to, lane: ch.lane, start: null, sk: null }; leg.T ||= this.turns(leg); let end = g.b, turn = null, arc = null, tail = null; leg.end = ch.type;
    const mid = g.P.slice(1, -1).filter((p, i, a) => { const d = (p[0] - P0[0]) * (g.d0[0]) + (p[1] - P0[1]) * g.d0[1]; return i || a.length === 0 || d > 0.5; }); // 앞 칸의 꺾기가 첫 토막을 넘어서면 지난 점은 뺀다
    if (stub.start) { const Q = mid[0] || g.b, l = (Q[0] - P0[0]) * g.d0[0] + (Q[1] - P0[1]) * g.d0[1], off = (P0[0] - g.a[0]) * -g.d0[1] + (P0[1] - g.a[1]) * g.d0[0]; if (Math.abs(off) > 0.12 && l > 9) { const t = Math.min(12, l * 0.5), z = (P0[0] - g.a[0]) * g.d0[0] + (P0[1] - g.a[1]) * g.d0[1] + t; mid.unshift([g.a[0] + g.d0[0] * z, g.a[1] + g.d0[1] * z]); } } // 폭이 바뀐 길에 들어섰으면 12m 안에 제 차로로 옮긴다
    // 차로가 주는 갈림목(넓은 길 → 좁은 길, 2026-12-27): 턱 앞 26m부터 안쪽으로 붙어 새 차로의 자리로 들어간다. 전에는 갈림목을 지나고서 옮겼다
    let gb = g.b; if (mn && ch.type === 'S' && n) { const g3 = this.line(to, ch.to, ch.lane); if (main(g3.cls)) { const w = v => (v[0][0] - n.p[0]) * -v[1][1] + (v[0][1] - n.p[1]) * v[1][0], oa = w([g.b, g.d]), ob = w([g3.a, g3.d0]); if ((oa - ob > 1 && !g.C1?.fly) || (ob - oa > 1 && !g.C1?.fly && side9(this.arm(to, ch.to))) /* 고가 옆으로 들어갈 때는 가운데 섬 앞에서 미리 바깥 차로로 */) { const z = mid.length ? mid[mid.length - 1] : P0, l = (g.b[0] - z[0]) * g.d[0] + (g.b[1] - z[1]) * g.d[1], t = Math.min(26, l * 0.7); if (t > 6) { mid.push([g.b[0] - g.d[0] * t, g.b[1] - g.d[1] * t]); gb = [n.p[0] - g.d[1] * ob, n.p[1] + g.d[0] * ob]; end = gb; } } } }
    const last = mid.length ? mid[mid.length - 1] : P0, g1 = { ...g, b: gb, d: (() => { const l = Math.hypot(gb[0] - last[0], gb[1] - last[1]) || 1; return l < 0.6 ? g.d : [(gb[0] - last[0]) / l, (gb[1] - last[1]) / l]; })() };
    if (ch.type === 'X') { leg.dead = true; nx.start = g.b; }
    else { const g2 = this.line(to, ch.to, ch.lane), ncls = g2.cls, nm = main(ncls); if (ncls === 'D') nx.sk = this.stretch(to, ch.to); const h2 = { ...g2, d: g2.d0 }, th = Math.abs(ang(g1.d, g2.d0));
      if (ch.type === 'S' && th < 0.75) { arc = bend(g1, { a: g2.a, b: g2.e, d: g2.d0 }, last, g.cls === 'A' ? 1.2 : 0.3); if (arc) { end = arc.t1; nx.start = arc.t2; tail = arc.pts; } else nx.start = gb; }
      else { const both = g.cls === 'A' && ncls === 'A', Rj = () => { const b1 = n && this.back(n, from, g.d), b2 = this.arm(to, ch.to); if (!b1 || !b2 || mn || nm || ch.type !== 'L' || n.n < 3) return 4.5; const T = 0.8 * Math.min(this.rg.half(n, b1).tc, this.rg.half(n, b2).tc); return Math.max(4.5, T / Math.tan(Math.min(th, 2.6) / 2)); }, /* 넓은 길 옆 골목에서 바로 왼쪽 골목으로: 넓은 길 가운데까지 나가지 않고 가장자리에서 돈다 */ f = turnPts(g1, h2, ch.sig ? (both ? 12 : c.ks ? 9.5 : 8) : mn || nm ? (c.ks ? (g.C1 && g2.C && room(g.C1) && room(g2.C) ? 9 : 7.6) : 5.5) : Rj(), last); end = f.t1; nx.start = f.t2; turn = poly({ kind: 'turn', main: nm, cls: ncls, sk: nx.sk, vmax: ch.sig ? (both ? 4 : 3.4) : VTURN, gate: null, sig: null, from: to, to: ch.to }, f.pts, f.h1, f.h2);
        if (nm && n && (n.sig || g2.C.walk > 0)) { const a2 = this.arm(to, ch.to), w0 = this.rg.half(n, a2).cw + 0.4, p = n.p, d = g2.d0; if (n.sig) { turn.sigL = { p, d, w0: w0 - 0.5, w1: w0 + 3.5, hw: g2.C.carr + 0.3 }; const k = turn.P.findIndex(z => (z[0] - p[0]) * d[0] + (z[1] - p[1]) * d[1] > w0 - HALF - c.ex - 0.7); turn.sigL.s = k < 0 ? turn.L : turn.cum[k]; } } } }
    const pts = [P0, ...mid]; if (Math.hypot(end[0] - pts[pts.length - 1][0], end[1] - pts[pts.length - 1][1]) < 0.05) end = [end[0] + g1.d[0] * 0.05, end[1] + g1.d[1] * 0.05];
    if (tail) { const l = pts[pts.length - 1]; const Q = round([...pts, tail[0]], mn ? 8 : 4.5, 0.3); Q.pop(); poly(leg, [...Q, ...tail.filter((z, i) => i || Math.hypot(z[0] - l[0], z[1] - l[1]) > 0.05)], null, arc.h2); } else poly(leg, round([...pts, end], mn ? 8 : 4.5, 0.3), null, Math.atan2(g1.d[1], g1.d[0]));
    if (leg.P.length > 1) leg.H[0] = stub.h ?? Math.atan2(leg.P[1][1] - leg.P[0][1], leg.P[1][0] - leg.P[0][0]); nx.h = tail ? arc.h2 : turn ? turn.H[turn.H.length - 1] : leg.H[leg.H.length - 1];
    // 이 칸의 처음에서 갈림목(가운데선)까지
    { const i = pts.length && tail ? leg.P.length - tail.length : leg.P.length - 1, e = leg.P[Math.max(0, i)], s = leg.cum[Math.max(0, i)]; leg.sNode = s + (leg.nodeP[0] - e[0]) * g1.d[0] + (leg.nodeP[1] - e[1]) * g1.d[1]; }
    // 굽은 자리에서 줄이는 속도: 15도 5.5, 30도 4.2, 45도 3.4m/s쯤
    leg.slow = []; if (mn) { for (let i = 1; i < q.d.length; i++) { const a = Math.abs(ang(q.d[i - 1], q.d[i])); if (a > 0.2) { let s = 0; for (let j = 0; j < i; j++) s += Math.hypot(q.pts[j + 1][0] - q.pts[j][0], q.pts[j + 1][1] - q.pts[j][1]); leg.slow.push([s, 3 / Math.sqrt(a)]); if (a > 0.45 && g.cls === 'B') { const z = leg.zone?.[leg.zone.length - 1]; if (z && s - 9 < z[1]) z[1] = s + 9; else (leg.zone ||= []).push([Math.max(0, s - 9), s + 9]); } } } const z = ch.type === 'S' && leg.T.S; if (z && Math.abs(z.t) > 0.2) leg.slow.push([leg.L, 3 / Math.sqrt(Math.abs(z.t))]); }
    if (!n || !q || ch.type === 'X') return { leg, turn, nx };
    // 문: 신호 / 큰길 앞 멈춤 / 골목 갈림목
    const back = this.back(n, from, q.d[q.d.length - 1]), h = back ? this.rg.half(n, back) : { cw: 6, tc: 7 }, cr = this.crossRank(leg), din = q.d[q.d.length - 1];
    if (n.sig) { leg.sig = { stopD: mn ? h.cw + 5.05 : h.tc + 0.75, main: this.prior(n, din) }; if (ch.type === 'R' || (ch.type === 'L' && !ch.sig && !mn)) leg.sig.turn = true; }
    else if (n.n > 2 || (!mn && this.cls(to, ch.to) !== g.cls)) { // 갈래 둘이어도 6m 길과 골목이 바뀌는 자리에서는 갈림목처럼 들어가도 되는지 본다
      if (mn && cr && !this.prior(n, din)) { leg.minor = true; leg.gate = { type: 'stop', s: leg.sNode - (h.tc + 0.75 + HALF + c.ex) }; }
      else if (mn) { if (ch.type === 'L' && leg.T.S && main(leg.T.S.a.cls) && !g.C1?.one /* 역 앞 둘레 길에서 나갈 때는 어귀가 막혀도 그냥 지나치지 않고 기다린다(2026-12-28: 들어오는 차와 마주치면 나가기를 물리고 한 바퀴를 더 돌았다) */) leg.gate = { type: 'in', s: leg.L }; else if (ch.type !== 'S') leg.gate = { type: 'jn', s: leg.sNode - (4 + HALF + c.ex) }; }
      else if (cr) leg.gate = { type: 'stop', s: leg.sNode - (h.tc + 0.75 + HALF + c.ex) };
      else leg.gate = { type: 'jn', s: leg.sNode - (Math.max(2, h.T) + 0.8 + HALF + c.ex) }; }
    if (leg.gate && leg.gate.type !== 'in') leg.gate.s = Math.max(leg.gate.s, 0.4); // 갈림목 둘이 바짝 붙었으면 앞 갈림목을 막 나온 자리에서 기다린다
    if (leg.sig && leg.sNode - leg.sig.stopD - HALF - c.ex < 0.4) leg.sig.stopD = Math.max(2, leg.sNode - HALF - c.ex - 0.4);
    return { leg, turn, nx };
  }
  replan(c, choice) { super.replan(c, choice); }
  make0(from, to, lane, s, kind = null, way = null) {
    const r = this.rng, cls = this.cls(from, to), mn = main(cls), car = kind ? { kind, paint: '#fff' } : pickCar(r(), r(), 'w', k => k !== 'truck' || mn), c = { id: ++this.nid, kind: car.kind, ex: Math.max(0, KINDS[car.kind].half - HALF), lane, v: V0 * (0.8 + 0.2 * r()), a: 0, spin: 0, paint: car.paint, v0: V0 * (0.85 + 0.25 * r()), k: 0.9 + 0.2 * r(), x: 0, y: 0, h: 0, z: 0, pt: 0, s: 0, i: 0, lat: 0, hops: 0, hist: [], lock: null, prev: null, stuck: 0, ghost: 0, blk: 0, met: false, latHold: 0 };
    if (kind) Object.assign(c, { ks: [-4.39, -2.9, -1.45, 0, 1.45, 2.9, 4.39], wd: 0.4, am: 0.85, bc: 1.5, v0: V0 * (0.9 + 0.1 * r()), pull: 0, hold: null, door: 0, sgn: 0, rear: null, way }); // 버스. [자료] 서서 시속 40km까지 평균 0.83m/s²(같은 조사)
    const p = this.plan(c, { from, to, lane, start: null }); c.leg = p.leg; c.turn = p.turn; c.nx = p.nx; if (c.leg.dead) return null; c.s = Math.min(s, c.leg.L - 0.1); c.v = Math.min(c.v, c.leg.vmax); this.place(c); return c; }
  /** 둘레의 줄들 가운데 하나를 무게로 고르고 그 위의 자리까지: rad 안(또는 r0~r1 고리), ok(줄) */
  pickSpot(px, py, r0, r1, ok, inward) {
    const V = this.view(), C = []; for (const { from, a } of V.L) { if (!ok(a) || V.get(from)?.dead || V.get(a.to)?.dead) continue; let s = 0; for (let i = 1; i < a.pts.length; i++) { const p = a.pts[i - 1], l = Math.hypot(a.pts[i][0] - p[0], a.pts[i][1] - p[1]); if (Math.abs(p[0] - px) < r1 + 80 && Math.abs(p[1] - py) < r1 + 80) for (let t = 4; t < l; t += 12) { const x = p[0] + a.d[i - 1][0] * t, y = p[1] + a.d[i - 1][1] * t, d = Math.hypot(x - px, y - py); if (d < r0 || d > r1) continue; const dx = px - x, dy = py - y, al = dx * a.d[i - 1][0] + dy * a.d[i - 1][1]; if (inward && al < 0.35 * d) continue; const side = inward ? Math.abs(dx * -a.d[i - 1][1] + dy * a.d[i - 1][0]) : d; C.push([{ from, a, s: s + t }, (a.cls === 'A' ? laneOffs(a.C[0]).length : 1) / (1 + (side / 110) ** 2)]); } s += l; } }
    return C.length ? pickW(this.rng, C) : null; }
  laneOf(a) { const n = laneOffs(a.C[0]).length; if (a.vk) return this.rng() < 0.5 ? 0 : 1; /* 도시 고속 */ if (a.fly) return 0; if (a.C.some(c => c.fly)) return 9; /* 고가차도 옆은 바깥 차로만 */ return n > 1 ? Math.floor(this.rng() * n) : 0; }
  /** 오래 기다렸어도 마주 오는 차가 있는 좁은 골목(D)으로는 들어가지 않는다(안에서 마주 보면 풀리지 않는다) */
  commit(c, leg, g) { const to = c.nx && c.nx.to; if (leg.end !== 'X' && to && this.cls(leg.to, to) === 'D' && this.cars.some(o => o !== c && ((o.leg.kind === 'link' && eq(o.leg.from, to) && eq(o.leg.to, leg.to)) || (eq(o.leg.to, to) && o.nx && eq(o.nx.to, leg.to) && o.leg.kind === 'turn')))) { const ok = this.arms(c, leg, true); if (!ok.length || g.type === 'in') return false; this.replan(c, pickW(this.rng, ok.map(q => [q, q.w]))); g = c.leg.gate; leg = c.leg; if (!g) return false; } return super.commit(c, leg, g); }
  /** 사람 몸 쪽으로 더 다가가는 걸음은 하지 않는다: 차 몸(원 셋)에서 1.1m 안(골목의 꺾는 자리에서 모퉁이를 도는 사람은 곧은 앞자리 짐작에서 빠진다) */
  guard(c, h) { if (c.v <= 0 || c.v > 5 || c.up > 0.4) return; const L = c.leg, s = Math.min(L.L, c.s + Math.max(c.v * h, 0.05)); let i = c.i; while (i < L.P.length - 2 && s > L.cum[i + 1]) i++; const f = (s - L.cum[i]) / (L.cum[i + 1] - L.cum[i] || 1), a = L.P[i], b = L.P[i + 1], h1 = L.H[i] + ang([Math.cos(L.H[i]), Math.sin(L.H[i])], [Math.cos(L.H[i + 1]), Math.sin(L.H[i + 1])]) * f, x1 = a[0] + (b[0] - a[0]) * f - Math.sin(h1) * c.lat, y1 = a[1] + (b[1] - a[1]) * f + Math.cos(h1) * c.lat;
    if (c.leg.kind === 'turn' || c.leg.L < 20) for (const q of this.cars) { if (q === c || Math.abs(q.x - c.x) > 7 + (c.ex + q.ex) || Math.abs(q.y - c.y) > 7 + (c.ex + q.ex) || (q.v > 0.05 && q.id > c.id)) continue; const g0 = carGap(c.x, c.y, c.h, c, q), g1 = carGap(x1, y1, h1, c, q); if (g1 < 1.5 && g1 < g0 - 1e-4) { c.v = 0; return; } } // 좁은 갈림목에서 같은 칸으로 같이 꺾어 드는 두 차
    for (const p of [...(this.flying || !this.me || this.meUp > 2.4 ? [] : [{ x: this.me[0], y: this.me[1], me: 1 }]), ...(this.people ? this.people() : [])]) { if (Math.abs(p.x - c.x) > 5 + c.ex || Math.abs(p.y - c.y) > 5 + c.ex) continue; const gap = (x, y, t) => { let m = 9; for (const k of discs(c)) m = Math.min(m, Math.hypot(x + Math.cos(t) * k - p.x, y + Math.sin(t) * k - p.y)); return m - (c.wd || 0); }, g1 = gap(x1, y1, h1); if (g1 < (p.me ? 1.18 : 1.1) && g1 < gap(c.x, c.y, c.h) - 1e-4) { c.v = 0; return; } } }
  free(c, gap) { const L = c.leg; const need = c.v * c.v / 4 + 4; if (L.gate && L.gate.s - c.s < need) return false; if (L.sig && L.sNode - c.s - L.sig.stopD - HALF - c.ex < 8) return false; if (c.s < 14 || L.sNode - c.s < 14) return false; for (const k of this.locks.keys()) { const [i, j] = k.split('_').map(Number); if (Math.hypot(i / 10 - c.x, j / 10 - c.y) < 45) return false; } return this.free0(c, gap) && !this.cars.some(q => Math.hypot(q.x - c.x, q.y - c.y) < 12); }
  free0(c, gap) { return !this.cars.some(o => Math.hypot(o.x - c.x, o.y - c.y) < gap && Math.cos(o.h - c.h) > 0.7 && Math.abs((o.x - c.x) * -Math.sin(c.h) + (o.y - c.y) * Math.cos(c.h)) < 1.6); }
  fill() {
    const [px, py] = this.getPos(); this.cars = []; this.locks.clear(); this.at = [px, py]; this.me = [px, py]; const seedN = Math.min(2, this.o.nAlley);
    for (let k = 0; k < 80 && this.cars.length < this.o.nCars - seedN; k++) { const q = this.pickSpot(px, py, 0, FAR - 30, a => main(a.cls)); if (!q) break; const c = this.make0(q.from, q.a.to, this.laneOf(q.a), q.s); if (c && this.free(c, 22)) this.cars.push(c); }
    for (let k = 0, n = 0; k < 40 && n < seedN && this.cars.length < this.o.nCars; k++) { const q = this.pickSpot(px, py, 35, 110, a => a.cls === 'C' && a.L > 25); if (!q) break; const c = this.make0(q.from, q.a.to, 0, q.s); if (c && c.s > 8 && c.leg.L - c.s > 10 && !this.cars.some(o => Math.hypot(o.x - c.x, o.y - c.y) < 15)) { this.cars.push(c); n++; } }
    this.busKeep(0, px, py, true);
  }
  spawn(px, py) { const q = this.pickSpot(px, py, IN - 40, FAR - 10, a => main(a.cls), true) || (this.alleyN(null) < this.o.nAlley ? this.pickSpot(px, py, 150, FAR - 10, a => a.cls === 'C' && a.L > 30, true) : null); if (!q) return; // 둘레에 큰길이 없으면 6m 길로 들어온다
    const c = this.make0(q.from, q.a.to, this.laneOf(q.a), q.s); if (c && this.free(c, 30)) this.cars.push(c); }
  path(c, far = 60) {
    const out = []; let d = -c.s; const add = (P, from) => { for (let i = from; i + 1 < P.length && d < far; i++) { const a = P[i], b = P[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > 1e-6) out.push([a[0], a[1], (b[0] - a[0]) / l, (b[1] - a[1]) / l, l, d]); d += l; } };
    d += c.leg.cum[c.i]; add(c.leg.P, c.i); if (c.turn) add(c.turn.P, 0); if (c.leg.kind === 'link' ? !c.leg.dead : true) { const g = this.line(c.nx.from, c.nx.to, c.nx.lane), s = c.nx.start || g.a; add([s, ...g.P.slice(1).filter((p, i) => i || (p[0] - s[0]) * g.d0[0] + (p[1] - s[1]) * g.d0[1] > 0.5)], 0); } return out; }
  /** 갈림목 N을 이미 빠져나갔나(갈림목 둘이 바짝 붙어 있으면 12m를 벗어나기 전에도) */
  past(q, N) { return q.leg.kind === 'link' && eq(q.leg.from, N) && q.s > HALF * 2 + q.ex; }
  rails(c, block) { if (c.up > 2.4) return; // 건널목(2026-12-24, cars/trains.js): 울리면 경보기 앞에서 선다. 이미 가까워 못 서면 지나간다. 건너편이 막혀 있으면 들어가지 않는다. 화면 없는 시험에서도 돌게 열차 셈을 스스로 만든다
    if (!this.trains && this.gen.stops) this.trains = new Trains(this.gen); if (!this.trains) return; for (const g of this.trains.gates(this.me[0], this.me[1])) { const r = Math.hypot(g.x - c.x, g.y - c.y); if (r > 60) continue; let s = null, k9 = null; for (const [ax, ay, dx, dy, l, d0] of this.path(c, 62)) { const rx = g.x - ax, ry = g.y - ay, al = rx * dx + ry * dy; if (al < -1 || al > l + 1 || Math.abs(rx * -dy + ry * dx) > g.w / 2 + 1) continue; s = d0 + al; k9 = [dx, dy]; break; } if (s === null) continue;
      const A = g.u ? (gateAt(g.half) + Math.abs(k9[0] * g.u[0] + k9[1] * g.u[1]) * g.w * 0.32) / Math.max(0.5, Math.abs(k9[0] * g.u[1] - k9[1] * g.u[0])) : gateAt(g.half) /* 비스듬한 건널목의 정지선(roads/roadnet.js)과 같은 셈. 전에는 직각으로 보고 선을 2m쯤 지나서 섰다(2026-12-28) */, H = HALF + c.ex, d = s - A - 0.9 - H, need = (c.v * c.v) / 5; if (d < -0.8) continue; if (this.trains.gate(g.i, g.s, this.t).on) { if (d > need - 0.5) block(Math.max(0.01, d + 2), c.v); continue; }
      if (d < 14 && this.cars.some(q => { if (q === c || q.v > 1.2) return false; const u = (q.x - g.x) * Math.cos(c.h) + (q.y - g.y) * Math.sin(c.h), w = Math.abs((q.x - g.x) * -Math.sin(c.h) + (q.y - g.y) * Math.cos(c.h)); return w < 1.8 + g.w / 4 && Math.cos(q.h - c.h) > 0.5 && u > -A && u - HALF - q.ex < A + 2 * H + 1.5; })) block(Math.max(0.01, d + 2), c.v); } }
  /** 같은 큰길을 반대로 달리는 차(굽은 자리에서도 제 차로에 있다): 서로 막는 것으로 치지 않는다 */
  apart(c, q) { if ((c.up > 0.3 || q.up > 0.3) && Math.abs(c.z - q.z) > 2.2) return true; /* 고가차도의 위와 밑 */ const a = c.leg, b = q.leg; if (!a.main || !b.main || a.kind !== 'link' || b.kind !== 'link') return false; return (eq(a.from, b.to) && eq(a.to, b.from)) || (a.end === 'S' && b.end === 'S' && ((eq(a.to, b.to) && eq(c.nx.to, b.from)) || (eq(a.to, b.from) && !eq(c.nx.to, b.to) && eq(a.from, q.nx.to)))); }
  /** 갈림목에서 길이 엇갈리거나 합쳐지는 차끼리 순서를 정한다(2026-12-22): 두 차가 갈 길을 1.5m마다 견줘 처음 겹치는 자리를 찾고, 앞서는 쪽이 아니면 그 앞에서 기다린다.
   *  앞서는 순서: 이미 그 자리에 들어선 차 > 큰길을 곧게 가는 차 > 큰길에서 꺾는 차 > 작은 길에서 곧게 > 작은 길에서 꺾는 차 > 먼저 닿는 차. 빨간불·정지선에 묶인 차는 셈에서 뺀다. 먼저 지나갈 틈이 있으면 간다 */
  way(c) { const k = this.tick; if (c.wk === k) return c.wp; const P = []; let left = 0; for (const [ax, ay, dx, dy, l, d0] of this.path(c, 48)) { for (let t = Math.max(0, -d0, left); t < l; t += 1.5) { const d = d0 + t; if (d > 48) break; P.push([ax + dx * t, ay + dy * t, d, dx, dy]); left = t + 1.5 - l; } if (left < 0) left = 0; }
    c.wk = k; c.wp = P; return P; }
  held(c) { const L = c.leg, H = HALF + c.ex; if (L.kind !== 'link') return 1e9; if (L.sig) { const s = this.sg, l = L.sig.main ? s.main : s.cross, d = L.sNode - c.s - L.sig.stopD - H; if (l !== 'g' && d > -1) return d; } if (L.gate && !L.gate.done && L.gate.type === 'stop') return L.gate.s - c.s; return 1e9; }
  rank(c) { const L = c.leg, tn = L.kind === 'turn', n = this.nd(tn ? L.from : L.to), st = tn ? false : L.end === 'S'; let big; if (tn) big = c.big; else if (L.kind === 'link' && c.s < 14 && c.rk !== undefined && this.nd(L.from)?.n > 2) return c.rk; else big = L.main && (!n || n.n < 3 || (L.sig ? L.sig.main : !L.minor)); c.big = big; return (c.rk = (big ? 2 : 0) + (st ? 1 : 0)); }
  yields(c, block) {
    if ((this.tick + c.id) % 4 && c.yl && c.yx === c.leg) { for (const [d, v, id] of c.yl) block(Math.max(0.01, d - (c.s - c.ys)), c.v - v, id); return; }
    const Y = (c.yl = []); c.yx = c.leg; c.ys = c.s; const L = c.leg, near = z => { const n = this.nd(z); return n && n.n > 2 && Math.hypot(n.p[0] - c.x, n.p[1] - c.y) < 50; }; if (!near(L.to) && !(L.from && near(L.from))) return;
    const A = this.way(c), Hc = HALF + c.ex, hc = this.held(c), rc = this.rank(c);
    for (const q of this.cars) { if (q === c || Math.hypot(q.x - c.x, q.y - c.y) > 70 || ((c.up > 0.3 || q.up > 0.3) && Math.abs(c.z - q.z) > 2.2)) continue; if (!L.main && !q.leg.main && L.kind !== 'turn' && q.leg.kind !== 'turn') continue; if (L.kind === q.leg.kind && eq(L.from, q.leg.from) && eq(L.to, q.leg.to)) continue; const B = this.way(q), Hq = HALF + q.ex, R2 = (2 + (c.wd || 0) + (q.wd || 0)) ** 2; let s1 = -1, s2 = 1e9, e1 = 0;
      for (const u of A) for (const w of B) { const x = u[0] - w[0], y = u[1] - w[1]; if (x * x + y * y < R2) { if (s1 < 0) s1 = u[2]; if (u[3] * w[3] + u[4] * w[4] < 0.5 || u[2] === s1) { e1 = u[2]; if (w[2] < s2) s2 = w[2]; } } } // e1: 엇갈리는 구간이 끝나는 데(마주 비껴 가면 길다)
      if (s1 < 0 || s1 > hc || (s1 < 1 && s2 < 1)) continue; const hq = this.held(q); if (s2 > hq + Hq) continue;
      if (s2 < 1.6 && s1 > 0 && B.length && A.some(u => u[2] <= s1 + 0.1 && u[2] > s1 - 0.1 && u[3] * B[0][3] + u[4] * B[0][4] > 0.8)) continue; // 바로 앞차를 따라가는 것은 앞차 따라가기가 맡는다
      const inC = s1 < Hc + 1, inQ = s2 < Hq + 1; if (inC && !inQ) continue; if (!inQ || inC) { const rq = this.rank(q), first = inC && inQ ? c.id < q.id : rc !== rq ? rc > rq : s1 / Math.max(c.v, 3) < s2 / Math.max(q.v, 3) - 1e-6 || (Math.abs(s1 - s2) < 1e-6 && c.id < q.id); if (first) continue; }
      if (!inQ) { const tc = (e1 + Hc + 4) / Math.max(c.v + 1, 4), tq = (s2 - Hq - 2) / Math.max(q.v, 5); if (tc + 1 < tq) continue; if (q.v < 0.3 && s2 > Hq + 5) continue; }
      Y.push([s1 - Hc - 2.2, 0, q.id]); }
    for (const [d, v, id] of Y) block(Math.max(0.01, d), c.v - v, id); }
  /** 다음 칸 끝의 신호와 멈춤: 이 칸이 끝난 뒤에 보면 늦는다 */
  peek(c, leg, sig, block, lim) {
    this.sg = sig; c.wr = false; this.yields(c, block); if (c.kind === 'bus') this.busRun(c, leg, block); if (leg.dead) return; const H0 = HALF + c.ex;
    if (leg.slow) for (const [s, v] of leg.slow) { const d = s - c.s; if (d > -2 && d < 30) lim(v, d); }
    // 크게 굽은 좁은 자리(zone)는 한 번에 한 방향만: 마주 오는 차가 그 안에 있으면 앞에서 기다린다. 안에 든 차는 기다리지 않으므로 서로 막히지 않는다
    if (leg.zone) for (const [a, b] of leg.zone) { const d = a - c.s - H0; if (d < 0 || d > 25) continue; for (const q of this.cars) if (q !== c && q.leg.zone && eq(q.leg.from, leg.to) && eq(q.leg.to, leg.from) && q.leg.zone.some(z => q.s + H0 > z[0] && q.s - H0 < z[1] && Math.hypot(q.x - c.x, q.y - c.y) < d + b - a + 25)) { block(Math.max(0.01, d), c.v, q.id); break; } }
    // 차로가 둘에서 하나로 줄면 먼저 갈 차(끝까지 덜 남은 차) 뒤로 붙는다
if (leg.kind === 'link' && leg.cls === 'A' && leg.L - c.s < 45 && leg.end === 'S') { const a = this.arm(c.nx.from, c.nx.to); if (a && (laneOffs(a.C[0]).length < 2 || (side9(a) && !leg.C1?.fly))) { const r = leg.sNode - c.s; for (const q of this.cars) { if (q === c || q.leg.kind !== 'link') continue; let e; if (eq(q.leg.to, leg.to) && eq(q.leg.from, leg.from)) { if (q.leg.lane === leg.lane) continue; if (q.leg.end !== 'S' || !eq(q.nx.to, c.nx.to)) continue; e = q.leg.sNode - q.s; } else if (eq(q.leg.from, leg.to) && eq(q.leg.to, c.nx.to)) e = -q.s; else continue; if (e < r - 0.01 || (Math.abs(e - r) <= 0.01 && q.id < c.id)) { if (r - e < 25) block(Math.max(0.01, r - e - 5.6 - c.ex - q.ex), c.v - q.v, q.id); } } } }
    const n = this.nd(c.nx.to), a = this.arm(c.nx.from, c.nx.to); if (!n || !a || n.n < 3) return; const base = leg.L - c.s + (c.turn ? c.turn.L : 0) + a.L - (leg.kind === 'link' ? 2 : 0); if (base > 75) return; const back = this.back(n, c.nx.from, a.d[a.d.length - 1]); if (!back) return; const h = this.rg.half(n, back), d = a.d[a.d.length - 1], mn = main(a.cls), H = HALF + c.ex;
    if (n.sig) { const lt = this.prior(n, d) ? sig.main : sig.cross, ds = Math.max(base - (mn ? h.cw + 5.05 : h.tc + 0.75) - H, leg.L - c.s + 0.6); c.wr = lt !== 'g'; /* 다음 갈림목의 빨간불을 기다린다(시험에서 본다) */ if (lt !== 'g' && (lt === 'r' || (c.v * c.v) / 4.6 < ds + 0.5)) block(ds, c.v); }
    else if (!mn || !this.prior(n, d)) lim(2.4, Math.max(0, base - h.tc - 1 - H)); }
  /** 이 차가 기다리는 차: 앞을 막은 차, 없으면 갈림목을 잡고 있는 차 */
  waitsFor(c) { if (c.v > 0.05) return null; let id = c.blk; const g = c.leg.gate; if (!id && g && !g.done) { const k = this.locks.get(c.leg.to[0] + '_' + c.leg.to[1]); if (k !== undefined && k !== c.id) id = k; } return id ? this.cars.find(q => q.id === id) || null : null; }
  /** 서로 기다리며 굳은 차 풀기(2026-12-23, 예오스: 「차가 안 움직이는 경우」): 꺾어 드는 차와 정지선의 차, 합치는 길에 나란히 낀 차가 서로 비키기를 기다린다.
   *  기다림을 따라가 제자리로 돌아오면 굳은 것이다. 4초 넘으면 순서가 뒤인 차가 7m까지 뒤로 물러나(1m/s) 상대가 지나갈 때까지 기다린다. 수치는 Claude가 정했다 */
  untie(h, kept) {
    for (const [c, leg, s0] of kept) { const b = c.back; if (!b || c.leg !== leg) { c.back = null; continue; } b.t += h; const q = this.cars.find(k => k.id === b.q), far = !q || Math.hypot(q.x - c.x, q.y - c.y) > 11, d = b.left > 0 && s0 > 0.3 && !far ? Math.min(h, s0 - 0.2) : 0; c.v = 0; c.a = 0; c.s = s0;
      if (d > 0 && this.behind(c)) { c.s = s0 - d; b.left -= d; c.spin -= d / 0.3; const g = leg.gate; if (g && g.type !== 'in' && c.s < g.s - 1.5) { g.done = false; this.unlock(c, 'lock'); } } else if (d > 0) b.left -= h * 0.3;
      c.i = 0; this.place(c); if (far || b.t > (b.left > 0 ? 12 : 9 + 7)) c.back = null; }
    for (const c of this.cars) { if (c.v > 0.05 || c.back) { c.knot = 0; continue; } const ring = [c]; let q = this.waitsFor(c); while (q && q !== c && ring.length < 6 && !ring.includes(q)) { ring.push(q); q = this.waitsFor(q); } if (q !== c || ring.some(k => k.back)) { c.knot = 0; continue; }
      if ((c.knot = (c.knot || 0) + h) < 4) continue; const can = ring.filter(k => k.leg.kind === 'link' && k.s > 3 && this.behind(k)).sort((a, b) => (a.rk || 0) - (b.rk || 0) || b.id - a.id), z = can[0] || ring.filter(k => k.s > 1 && this.behind(k))[0]; if (!z) continue;
      const o = ring.find(k => k !== z && this.waitsFor(k) === z) || ring.find(k => k !== z); z.back = { q: o.id, left: 7, t: 0 }; for (const k of ring) k.knot = 0; this.log.물러남 = (this.log.물러남 || 0) + 1; }
  }
  /** 고가차도 위의 차는 상판의 높이로 */
  place(c) { super.place(c); if (c.ks) this.axles(c); const a = c.leg.kind === 'link' && this.arm(c.leg.from, c.leg.to), f = a && a.fly; c.up = 0; if (!f) return; const ux = Math.cos(c.h) * 1.4, uy = Math.sin(c.h) * 1.4, at = (x, y) => { const s = flyAt(f, x, y)[0]; if (s <= 0 || s >= f.LT) return this.G(x, y); const [z, g] = deckZ(f, s); return z - g > 0.025 ? z : this.G(x, y); }, z0 = at(c.x - ux, c.y - uy), z1 = at(c.x + ux, c.y + uy), s = flyAt(f, c.x, c.y)[0]; c.z = (z0 + z1) / 2; c.pt = Math.atan2(z1 - z0, 2.8); if (s > 0 && s < f.LT) { const [z, g] = deckZ(f, s); c.up = z - g; } }
  /** 뒤 2.5m가 비었나(차·사람·나) */
  behind(c) { const ux = Math.cos(c.h), uy = Math.sin(c.h), H = HALF + c.ex, hit = (x, y, w) => { const a = (x - c.x) * ux + (y - c.y) * uy, l = -(x - c.x) * uy + (y - c.y) * ux; return a < -H + 0.5 && a > -H - 2.5 && Math.abs(l) < w; }; if (this.cars.some(q => q !== c && (q.ks || [-1.8 - q.ex, 0, 1.8 + q.ex]).some(k => hit(q.x + Math.cos(q.h) * k, q.y + Math.sin(q.h) * k, 1.6)))) return false; if (hit(this.me[0], this.me[1], 1.3)) return false; return !(this.people && this.people().some(p => hit(p.x, p.y, 1.3))); }
  step(h) {
    this.tick = (this.tick || 0) + 1; this.dt = h; const kept = this.cars.filter(c => c.back).map(c => [c, c.leg, c.s]); super.step(h); const [px, py] = this.me; this.untie(h, kept); this.busKeep(h, px, py);
    for (const c of this.cars) { if ((c.leg.kind === 'link' && c.leg.dead && c.leg.L - c.s < 3) || !this.nd(c.leg.to)) c.gone = true;
      // 좁은 골목에서 마주 보고 막힌 차는 25초 뒤, 내게서 60m 넘게 떨어져 있으면 없앤다(신호를 기다리는 차는 아니다)
      const wait = c.v < 0.05 && !c.leg.sig && (!c.leg.main || c.leg.kind === 'turn' || c.leg.minor); c.still = wait ? (c.still || 0) + h : 0; if (c.still > 25 && Math.hypot(c.x - px, c.y - py) > 60) { c.gone = true; this.log.막혀뺌 = (this.log.막혀뺌 || 0) + 1; } }
  }
  // ── 노선버스 ── (2026-12-28. 근거와 수: 조사/2026-12-28_버스.md)
  /** 구획이 바뀌면 정류장 기둥을 다시 모은다: [x, y, 가는 쪽 dx, dy, 이름, 보도] (roads/goods.js) */
  setStops(ds) { const O = []; for (const d of ds.values()) for (const q of d.data?.bus || []) O.push(q); const first = !this.stops; this.stops = O; this.sv = (this.sv || 0) + 1; if (first && this.me) this.busKeep(0, this.me[0], this.me[1], true); }
  /** 선 하나(칸이나 차로)를 따라 있는 정류장: { s 기둥의 자리, la 차로 가운데에서 기둥까지, id, walk } */
  stopsOn(g) { if (g.bus && g.bv === this.sv) return g.bus; const O = [], P = g.P; let cum = g.cum; if (!cum) { cum = [0]; for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); } g.bv = this.sv; if (g.kind !== 'turn' && main(g.cls)) for (const q of this.stops || []) { let b = null; for (let i = 0; i + 1 < P.length; i++) { const a = P[i], l = cum[i + 1] - cum[i]; if (l < 0.5) continue; const dx = (P[i + 1][0] - a[0]) / l, dy = (P[i + 1][1] - a[1]) / l; if (dx * q[2] + dy * q[3] < 0.8) continue; const rx = q[0] - a[0], ry = q[1] - a[1], al = rx * dx + ry * dy, la = ry * dx - rx * dy; if (al < -0.5 || al > l + 0.5 || la < 0.4 || la > 8) continue; if (!b || la < b.la) b = { s: cum[i] + al, la, id: q[4], walk: q[5] }; } if (b) O.push(b); } return (g.bus = O.sort((a, b) => a.s - b.s)); }
  /** 앞의 정류장: 이 칸과 다음 칸에서(다음 칸이 되고서 보면 늦는다) → { d 설 자리까지, q } */
  stopAhead(c, leg) { const pick = (L, o) => { for (const q of L) { const d = q.s - o - BUS.stop; if (d > -1.2 && q.id !== c.last) return { d, q }; } return null; }, a = pick(this.stopsOn(leg), c.s); if (a) return a; if (leg.dead || leg.L - c.s > 60) return null; const g = this.line(c.nx.from, c.nx.to, c.nx.lane), z = c.nx.start || g.a, s0 = (z[0] - g.a[0]) * g.d0[0] + (z[1] - g.a[1]) * g.d0[1]; return pick(this.stopsOn(g), s0 - (leg.L - c.s) - (c.turn ? c.turn.L : 0)); }
  /** 줄 a에 정류장이 몇인가 */
  onBus(a) { if (a.bv === this.sv) return a.bn; let n = 0; for (const q of this.stops || []) for (let i = 1; i < a.pts.length; i++) { const p = a.pts[i - 1], d = a.d[i - 1], l = Math.hypot(a.pts[i][0] - p[0], a.pts[i][1] - p[1]), x = q[0] - p[0], y = q[1] - p[1], al = x * d[0] + y * d[1]; if (al > 0 && al < l && Math.abs(y * d[0] - x * d[1]) < 16 && Math.abs(q[2] * d[0] + q[3] * d[1]) > 0.9) { n++; break; } } a.bv = this.sv; return (a.bn = n); }
  /** 갈림목에서: 정해 둔 길(c.way)이 있으면 그리로, 없으면 곧게. 신호 교차로에서 왼쪽 넓은 길에 정류장이 더 많으면 가끔 그리로. 곧은 길이 없으면 null(다른 차처럼 꺾는다) */
  busWay(c, leg, t, n) { const w = c.way?.get(leg.to + ''), z = w && t.all.find(q => eq(q.a.to, w)); if (z && main(z.a.cls)) return z === t.S ? this.out('S', z, 9) : { ...this.out(z.t > 0 ? 'L' : 'R', z, 9), sig: z.t > 0 && n.sig };
    if ((c.jn = (c.jn || 0) + 1) > 6 && this.me && t.live) { const x = n.p[0] - this.me[0], y = n.p[1] - this.me[1]; let b = null; for (const z of t.live) { if (!main(z.a.cls) || Math.abs(z.t) > 2 || (z !== t.S && !(z.t > 0 ? room(leg.C1) && room(z.a.C[0]) : true))) continue; const v = z.a.d[0][0] * x + z.a.d[0][1] * y - Math.abs(z.t) * 30; if (!b || v > b.v) b = { v, z }; } if (b && b.z !== t.S) return { ...this.out(b.z.t > 0 ? 'L' : 'R', b.z, 9), sig: b.z.t > 0 && n.sig }; } // 갈림목을 여섯 넘게 지난 버스는 내게서 멀어지는 쪽으로(둘레를 맴돌며 다른 버스의 자리를 차지하지 않게)
    const S = t.S && main(t.S.a.cls) ? t.S : null, L = t.L && main(t.L.a.cls) ? t.L : null, lt = L && room(leg.C1) && room(L.a.C[0]); if (!S) { const R = t.R && main(t.R.a.cls) ? t.R : null; return lt || (L && !R) ? { ...this.out('L', L, 9), sig: n.sig } : R ? this.out('R', R, 9) : null; } if (L && L.a.cls === 'A' && !n.sig && n.n > 2 && !this.prior(n, t.d)) return null; if (lt && n.sig && this.onBus(L.a) > this.onBus(S.a) && this.rng() < 0.35) return { ...this.out('L', L, 9), sig: true }; return this.out('S', S, 9); }
  /** 정류장 q가 있는 줄: { from, a, s } */
  stopArm(q) { let b = null; for (const { from, a } of this.view().L) { if (!main(a.cls) || a.fly || a.vk) continue; let s = 0; for (let i = 1; i < a.pts.length; i++) { const p = a.pts[i - 1], d = a.d[i - 1], l = Math.hypot(a.pts[i][0] - p[0], a.pts[i][1] - p[1]), x = q[0] - p[0], y = q[1] - p[1], al = x * d[0] + y * d[1], la = x * -d[1] + y * d[0]; if (al > 0 && al < l && la > 0 && la < 24 && d[0] * q[2] + d[1] * q[3] > 0.9 && (!b || la < b.la)) b = { la, from, a, s: s + al }; s += l; } } return b; }
  /** 버스가 다닐 길: 정류장 q에서 온 길을 거슬러 올라가 내게서 r0 넘게 떨어진 자리를 찾는다(꺾는 데가 적은 길부터) → { from, a, s, way(갈림목마다 갈 곳) } 또는 null */
  busRoute(q, px, py, r0) { const z = this.stopArm(q); if (!z) return null; const Q = [{ from: z.from, a: z.a, c: 0, up: null, end: z.s - 14 }], seen = new Set(); for (let k = 0; k < 90 && Q.length; k++) { let i0 = 0; for (let i = 1; i < Q.length; i++) if (Q[i].c < Q[i0].c) i0 = i; const e = Q.splice(i0, 1)[0], { from, a } = e, id = from + '>' + a.to; if (seen.has(id)) continue; seen.add(id); let s = a.L;
      for (let i = a.pts.length - 1; i > 0; i--) { const p = a.pts[i], d = a.d[i - 1], l = Math.hypot(p[0] - a.pts[i - 1][0], p[1] - a.pts[i - 1][1]); for (let t = 0; t < l; t += 6) { const u = s - t; if (u > e.end || u < 16 || a.L - u < 16) continue; const r = Math.hypot(p[0] - d[0] * t - px, p[1] - d[1] * t - py); if (r < r0 || r > FAR - 6) continue; const way = new Map(); for (let o = e; o.up; o = o.up) way.set(o.up.from + '', o.up.a.to); return { from, a, s: u, way }; } s -= l; }
      const n = this.nd(from); if (!n || n.dead) continue; for (const o of n.arms) { if (o === a || eq(o.to, a.to) || !main(o.cls) || o.no) continue; const m = this.nd(o.to), back = m && this.arm(o.to, from); if (!back || back.fly || back.no) continue; const t = ang([-o.d[0][0], -o.d[0][1]], a.d[0]), w = Math.abs(t) < 0.75 ? Math.abs(t) * 40 : t > 0 && t < 2 && room(a.C[0]) && room(back.C[back.C.length - 1]) ? (n.sig ? 70 : 110) : t < 0 && t > -2 ? 190 : -1; if (w >= 0) Q.push({ from: m.k, a: back, c: e.c + a.L + w, up: e, end: 1e9 }); } } return null; }
  /** 정류장마다 서기: 45m 앞부터 줄이고, 왼쪽 깜빡이를 켜고 길가로 붙어서, 앞문을 기둥에 맞춰 선다. 문을 여닫고 오른쪽 깜빡이로 떠난다 */
  busRun(c, leg, block) {
    const h = this.dt, W = c.hold; c.sgn = 0;
    if (W) { W.t += h; block(0.01, c.v); const k = x => Math.max(0, Math.min(1, x)); c.door = W.t < W.T - 2.6 ? k((W.t - 0.7) / 0.9) : k((W.T - 1.5 - W.t) / 1.0); c.sgn = W.t < W.T - 1.6 ? 1 : -1; if (W.t < W.T) return; c.hold = null; c.door = 0; c.pull = 0; c.outT = 3.5; }
    if (c.outT > 0) { c.outT -= h; c.sgn = -1; }
    const z = this.stopAhead(c, leg); if (!z || z.d > 55) { if (!(c.outT > 0)) c.pull = 0; return; } const { d, q } = z; if (c.dec?.id !== q.id) c.dec = { id: q.id, go: (c.v < 3 || this.rng() > 0.25) && (c.v * c.v) / 3.4 < d + 1 }; if (!c.dec.go) { if (d < 0) c.last = q.id; return; } // 탈 사람도 내릴 사람도 없으면 지나친다(넷에 하나. Claude가 정했다)
    block(Math.max(0.01, d + 1.75), c.v); if (d < 34) c.sgn = 1; if (d < 26 && leg.kind === 'link' && !this.beside(c)) c.pull = Math.max(0, Math.min(1.5, q.la - (q.walk ? 2.05 : 2.4))); // 몸과 연석 사이 40cm쯤. 보도 없는 길에서는 사람이 지나갈 길 끝 1.5m를 남긴다
    if (d < 1.1 && c.v < 0.25) { c.hold = { t: 0, T: 7 + 19 * this.rng() ** 1.2, q }; c.last = q.id; c.stat = (c.stat || 0) + 1; this.log.정류장 = (this.log.정류장 || 0) + 1; } } // [자료] 정류장에 서는 시간은 거의 5~30초(교통안전환경연구소의 도시 노선 조사)
  /** 왼쪽 곁에 사람이나 자전거가 있나(붙지 않는다) */
  beside(c) { const ux = Math.cos(c.h), uy = Math.sin(c.h), H = HALF + c.ex, hit = (x, y) => { const a = (x - c.x) * ux + (y - c.y) * uy, l = -(x - c.x) * uy + (y - c.y) * ux; return a > -H - 1 && a < H + 3 && l > 1 && l < 2.9 - c.lat; }; return hit(this.me[0], this.me[1]) || !!(this.people && this.people().some(p => hit(p.x, p.y))); }
  /** 긴 차의 몸: 앞바퀴 축이 길을 따라가고 뒷바퀴 축은 앞바퀴 쪽으로 끌려간다(뒷바퀴는 꺾이지 않으므로 안쪽을 돈다) */
  axles(c) { const P = this.path(c, 9); let F = null, u = null; for (const [ax, ay, dx, dy, l, d0] of P) if (BUS.fa <= d0 + l) { const t = BUS.fa - d0; F = [ax + dx * t, ay + dy * t]; u = [dx, dy]; break; } if (!F) { const z = P[P.length - 1]; if (!z) return; F = [z[0] + z[2] * z[4], z[1] + z[3] * z[4]]; u = [z[2], z[3]]; } F[0] -= u[1] * c.lat; F[1] += u[0] * c.lat;
    const B = BUS.fa - BUS.ra; let R = c.rear; if (!R) R = c.rear = [F[0] - Math.cos(c.h) * B, F[1] - Math.sin(c.h) * B]; let x = F[0] - R[0], y = F[1] - R[1], l = Math.hypot(x, y); if (l > B + 2.5 || l < B - 2.5) { x = Math.cos(c.h); y = Math.sin(c.h); l = 1; } x /= l; y /= l; R[0] = F[0] - x * B; R[1] = F[1] - y * B;
    c.h = Math.atan2(y, x); c.x = R[0] - x * BUS.ra; c.y = R[1] - y * BUS.ra; c.steer = Math.max(-0.7, Math.min(0.7, Math.atan2(x * u[1] - y * u[0], x * u[0] + y * u[1]))); const zf = this.G(F[0], F[1]), zr = this.G(R[0], R[1]); c.z = zr + ((zf - zr) * -BUS.ra) / B; c.pt = Math.atan2(zf - zr, B); }
  makeBus(q) { const c = this.make0(q.from, q.a.to, 9, q.s, 'bus', q.way); if (!c) return null; const g = this.gen, x = c.x, y = c.y; c.co = lineAt(x, y, g.seed || 0); c.sign = routeOf(g.stnNear ? g.stnNear(x, y, 5200) : [], x, y, Math.cos(c.h), Math.sin(c.h)); return c; }
  /** 둘레의 버스 수를 맞춘다. [자료] 도영버스 2000년도: 한 해 5,888만km ÷ 노선 740km쯤 = 길 한 자리를 하루 220대쯤(오가는 것 합쳐) → 시속 13km로 보면 노선 1km에 0.9대. 정류장 이름 하나가 노선 0.5km(1,544곳 / 768km)이므로 300m 안의 이름 수 × 0.46대. 기둥을 아는 것은 230m쯤까지라 넓이로 늘린다(× 1.7). o.bus: 시각의 몫(life.js busAt)
   *  버스마다 정류장 하나를 골라, 거기로 오는 길의 먼 자리에서 떠난다(전에는 정류장이 있는 줄에 놓기만 해서 거의 서지 않고 지나갔다) */
  busKeep(h, px, py, first = false) {
    if (!first && (this.busT = (this.busT ?? 0) - h) > 0) return; this.busT = 4; if (!this.stops || this.o.noBus) return; const Q = this.stops.filter(q => Math.hypot(q[0] - px, q[1] - py) < 230); if (first || (this.busW = (this.busW ?? 0) - 4) <= 0) { this.busW = 44; this.busN = Math.min(3, Math.floor(0.78 * new Set(Q.map(q => q[4])).size * (this.o.bus ?? 1) + this.rng())); } if (!Q.length) return;
    for (let k = this.cars.filter(c => c.kind === 'bus').length, t = 0; k < this.busN && t < (first ? 9 : 3); t++) { const q = Q[Math.floor(this.rng() * Q.length)], z = this.busRoute(q, px, py, first ? this.rng() * (IN - 40) : IN - 40); if (!z) continue; const c = this.makeBus(z); if (c && this.free(c, 26)) { this.cars.push(c); k++; } } }
  nearSig(x, y) { let b = null, m = 1e9; for (const n of this.view().N.values()) if (n.sig) { const d = Math.hypot(n.p[0] - x, n.p[1] - y); if (d < m) { m = d; b = n.p; } } return b || [x, y]; }
}
