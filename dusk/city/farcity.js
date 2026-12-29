// 「먼 도시」 2차(2026-12-11, 예오스: 가짜 띠는 티가 너무 난다 → B안: 330~700m에 아주 싼 진짜 동네를 깐다)
// 구획 하나(200m)를 메시 하나로: 땅(지형을 따르는 8×8 판), 블록마다 건물 상자 몇 개(그 블록에 닿은 길의 등급으로 높이를 정한다).
// citygen.js의 격자(줄 자리·길 등급·길의 있고 없음)를 그대로 써서 가까운 구획과 길이 이어진다. 길 바닥·보도·간판·나무는 없다(안개에 묻힌다).
// 밤에는 벽에 창 무늬가 켜진다(셰이더. 멀어서 창이 한 화소보다 작아지면 고르게 번진 빛으로 바뀐다).
// 길 폭의 반·건물 높이·색·창 비율은 Claude가 정했다(예오스 결정 아님).
// 「변주」(2026-12-12, 예오스: 길 끝에 같은 상자 하나가 큰 창을 듬성듬성 달고 있으면 금방 가짜로 느껴진다. 건물을 돌리는 변주는 철회):
//   ① 건물 종류(사무실·맨션·잡거 빌딩·창고)마다 창 무늬가 다르다. 창은 실제 크기(가로 3m 안팎·층 3~3.8m)라 먼 스카이라인 창(3m·3.4m)과 이어진다.
//   ② 옥상: 위층 물림, 기계실, 물탱크, 글자 없는 옥상 간판 틀(밤에 옅게 빛난다). ③ 꼭대기가 60m 넘는 건물에 빨간 항공 장애등(천천히 깜빡인다, 항공법 51조).
//   ④ 켜진 창은 창마다 15~40분 시간표로 가끔 꺼지고 켜진다(0.3초에 걸쳐). 종류는 aLit의 정수부(1 사무실, 2 맨션, 3 잡거, 4 창고, 5 간판 틀, 6 장애등, 0 옥상 구조물), 소수부는 건물마다 다른 값.
//   덩어리(높이·빈칸)는 전과 같은 난수 줄기라 그대로이고, 변주는 따로 뽑는다. 종류 비율·창 칸·밝기·색·시간표는 Claude가 정했다.
import { BAND, cutDepth } from '../roads/railsplit.js';
import THREE from '../../src/three.js';
import { Batch, mulberry32 } from '../../src/util.js';
import { CITY } from './citygen.js';
import { edgeOf, pointInRing, ringArea } from '../../src/util.js'; import { farTrees } from '../lots/bigpark.js';
import { buildNet } from '../roads/roadnet.js';
import { blockSteps } from '../lots/lots.js'; import { underFly } from './world/flyover.js';
import { farBuild } from '../buildings/rules.js';
import { generateKit } from '../buildings/kit/build.js';
import { makeTerrain, meshOf } from './terrain.js';
import { pack, BASE_GLSL } from './pack.js';
import { FarBatch } from './farbuild.js'; import { Floor } from './district.js'; import { riverBlock } from '../lots/river.js';

const HALF = { A: 12.5, B: 7.5, C: 3.2, D: 2.2 }; // 길 가운데선에서 건물 앞면까지(차도 반 + 보도 + 조금)
const HGT = { A: [18, 24, 0.08, 45, 30], B: [12, 18, 0.05, 38, 22], C: [7, 9, 0.02, 30, 15], D: [6, 6, 0.01, 22, 10], N: [6, 7, 0, 0, 0] }; // [최소, 더하기, 높은 건물 확률, 높은 건물 최소, 더하기]. 뒤의 셋(높은 건물)은 2026-12-12부터 안 쓴다(고층은 「도심 정도」로 따로 세운다)
const WALL = ['#8d8a86', '#9a958c', '#7d8187', '#a49b8e', '#6f7378', '#878f97', '#9c8f84'].map(h => new THREE.Color(h));
const RANK = { A: 0, B: 1, C: 2, D: 3, N: 4 };

// 「먼 건물」(2026-12-16, 예오스: 먼 건물이 진짜 건물로 바뀔 때 괴리감이 크다): 낮은 건물 상자를 지어내지 않고 진짜 필지와 건물 규칙(farbuild.js)으로 세운다.
//   지어내는 것은 「고층 자리」의 탑뿐이고, 그 밑에 깔린 진짜 건물은 뺀다. 탑의 창도 같은 셰이더로 그린다. 위 「변주」 ①④(종류별 창 무늬·창 시간표)는 이제 안 쓴다.
/** 아주 먼 구획(i, j)의 자료를 만드는 걸음들(일꾼이 돌린다. 메시는 farFarMeshes). gen: makeCity 결과 */
export function* rawFarFar(gen, i, j, seed, split = false) { // split: 벽을 인스턴스로 나눠 담는다(화면 쪽에 그 재질 matFarI가 있을 때만)
  const S = CITY.S, x0 = i * S, y0 = j * S, B = new Batch(), FB = new FarBatch(1), towers = [], r = mulberry32(seed * 7919 + i * 131 + j * 977 + 5);
  const col = c => [c.r, c.g, c.b];
  // 땅: 8×8칸, 길 높이를 따른다
  const G = (x, y) => gen.height(x, y), gnd = col(new THREE.Color('#2b2e35').convertSRGBToLinear());
  // 새 도시의 강·바다·둔치(2026-12-24: 물이 검은 띠로 보였다): 걸친 구획만 잘게(8m) 나눠 물·풀밭·포장 색으로
  const sp = gen.district(i, j); yield 'far2'; const real = !!sp.world; /* 새 도시: 땅은 아래 farGround가 진짜 길·블록·강으로 깐다 */ const wa = !real && sp.world && sp.world.farAt, wet = wa && [0, 1, 2, 3, 4, 5].some(a => [0, 1, 2, 3, 4, 5].some(b => wa(x0 + (S * a) / 5, y0 + (S * b) / 5))), n = wet ? 25 : 8;
  const cW = col(new THREE.Color('#c0cad0').convertSRGBToLinear()), cG = col(new THREE.Color('#9ea486').convertSRGBToLinear()), cH = col(new THREE.Color('#77756e').convertSRGBToLinear()), GRASS = new Set(['field', 'slope', 'levee', 'park']);
  // 물과 땅, 둔치의 높이가 다른 칸 사이의 세로면(2026-12-25: 멀리 강가에 검은 톱니 띠. 칸마다 높이만 다르고 옆이 뚫려 있어서 바닥 밑이 보였다)
  if (wet) { const cX = col(new THREE.Color('#8b8983').convertSRGBToLinear()), st = S / n, at = (a, b) => { const w = wa(x0 + st * (a + 0.5), y0 + st * (b + 0.5)); return w && w.k === 'water' ? () => w.z : w ? (x, y) => G(x, y) + Math.min(0, w.dz || 0) : G; }; for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) { const h0 = at(a, b); for (const [u, v] of [[1, 0], [0, 1]]) { const h1 = at(a + u, b + v), p = u ? [x0 + st * (a + 1), y0 + st * b] : [x0 + st * a, y0 + st * (b + 1)], q = [x0 + st * (a + 1), y0 + st * (b + 1)], p0 = h0(...p), p1 = h1(...p), q0 = h0(...q), q1 = h1(...q); if (Math.abs(p0 - p1) < 0.05 && Math.abs(q0 - q1) < 0.05) continue; const lo = (x, y) => Math.min(x, y) - 0.05, hi = Math.max, V = (z, y) => [z[0], y, -z[1]]; B.quad(V(p, lo(p0, p1)), V(q, lo(q0, q1)), V(q, hi(q0, q1)), V(p, hi(p0, p1)), cX); B.quad(V(q, lo(q0, q1)), V(p, lo(p0, p1)), V(p, hi(p0, p1)), V(q, hi(q0, q1)), cX); } } }
  if (!real) for (let a = 0; a < n; a++) { if (wet && a % 6 === 5) yield 'far2'; for (let b = 0; b < n; b++) {
    const xa = x0 + (S * a) / n, xb = x0 + (S * (a + 1)) / n, ya = y0 + (S * b) / n, yb = y0 + (S * (b + 1)) / n, w = wet ? wa((xa + xb) / 2, (ya + yb) / 2) : null;
    if (w && w.k === 'water') { B.quadUp([xa, w.z, -ya], [xb, w.z, -ya], [xb, w.z, -yb], [xa, w.z, -yb], cW); continue; }
    const dz = w ? Math.min(0, w.dz || 0) : 0; B.quadUp([xa, G(xa, ya) + dz, -ya], [xb, G(xb, ya) + dz, -ya], [xb, G(xb, yb) + dz, -yb], [xa, G(xa, yb) + dz, -yb], w ? (GRASS.has(w.k) ? cG : cH) : gnd);
  } }
  // 블록: 격자 칸(k, m)마다. 칸 가운데가 이 구획 안인 것만
  const [k0, k1, m0, m1] = gen.world ? [0, -1, 0, -1] : gen.span(x0, x0 + S, y0, y0 + S, 2); /* 새 도시: 고층 자리는 아직(걸음 8) */ // 이 구획을 덮는 줄 번호(2단계 준비, 2026-12-14: 변형된 도시에서도 맞게. 지금은 전과 같은 범위다)
  const edgeCls = (a, b) => { const h = a[1] === b[1]; const k = Math.min(a[0], b[0]), m = Math.min(a[1], b[1]); return h ? (gen.hlink(k, m) ? gen.hcls(k, m) : 'N') : (gen.vlink(k, m) ? gen.vcls(k, m) : 'N'); };
  let boxes = 0; const r2 = mulberry32(seed * 104729 + i * 389 + j * 1201 + 17), bases = [];
  const mark = (y) => { while (bases.length < B.p.length / 3) bases.push(y); }; // 쌓은 정점마다 건물 밑동 높이(층을 세는 기준)
  mark(0);
  // 「고층 자리」(2026-12-12, 예오스: 길 양 끝에 같은 모양 고층이 같은 자리에 서서 되풀이로 보인다):
  //   전에는 큰길(A) 칸마다 8% 확률로 가는 고층이 섰다. 길 끝을 볼 때는 늘 그 큰길을 따라 보므로 어느 길 끝에나 소실점 옆에 비슷한 탑이 섰다.
  //   이제는 「도심 정도」(수백 m~1.7km 크기로 천천히 변하는 값)가 높은 동네의 블록에만 고층이 서고, 모양은 다섯 가지(가는 탑·판상·저층부 위 탑·계단식·쌍둥이),
  //   높이는 38m부터 도심일수록 높게(60m 넘는 것은 도심 한가운데서만 → 빨간 등도 드물다). 비율·크기는 Claude가 정했다.
  const rr = mulberry32(seed * 31 + 7), TAU = Math.PI * 2, DN = [[TAU / 900, 0.5], [TAU / 1700, 0.35], [TAU / 520, 0.15]].map(([f, w]) => [f, rr() * TAU, rr() * TAU, w]);
  const downtown = (x, y) => { let v = 0; for (const [f, a, b, w] of DN) v += Math.sin(x * f + a) * Math.cos(y * f * 0.83 + b) * w; v = 0.5 + 0.5 * v; return Math.max(0, Math.min(1, (v - 0.52) / 0.3)); };
  const wallCol = () => { const w = WALL[Math.floor(r2() * WALL.length)].clone().convertSRGBToLinear(); return [w, w.clone().multiplyScalar(0.75)]; };
  const shrink = (ring, g = 0.35) => { const mx = ring.reduce((a, p) => a + p[0], 0) / 4, my = ring.reduce((a, p) => a + p[1], 0) / 4; return ring.map(p => { const d = Math.max(4, Math.hypot(p[0] - mx, p[1] - my)); return [mx + (p[0] - mx) * (1 - g / d), my + (p[1] - my) * (1 - g / d)]; }); };
  const Lq = (a, b, q) => [q[0][0] + (q[1][0] - q[0][0]) * a + (q[3][0] - q[0][0]) * b, q[0][1] + (q[1][1] - q[0][1]) * a + (q[3][1] - q[0][1]) * b]; // 바닥 네모 안의 자리(0~1)
  const rect = (a0, b0, a1, b1, q) => [Lq(a0, b0, q), Lq(a1, b0, q), Lq(a1, b1, q), Lq(a0, b1, q)];
  const side = (q, e) => Math.hypot(q[e + 1][0] - q[e][0], q[e + 1][1] - q[e][1]);
  /** 건물 한 채: 몸통(창은 종류대로) → 위층 물림 → 옥상(기계실·물탱크·간판 틀) → 60m 넘으면 장애등. steps: 위층 물림 횟수(-1이면 알아서) */
  const put = (sh, base, hm, type, rank, wc, steps = -1, roofBase = base) => {
    const [w, top] = wc, hb = 0.01 + 0.97 * r2(), y1 = base + 0.5 + hm;
    boxes++; towers.push(sh); // 몸통: 1 사무실(띠창), 2 맨션, 3 잡거. 벽마다 그 종류의 창 규칙을 싣는다
    const FT = type === 1 ? [4, 3.7, [1.5, 2.25, 0.95, 1.5], 2] : type === 2 ? [3, 3, [0.9, 1, 1.05, 2.9], 1] : [2, 3.4, [1.5, 1.85, 0.95, 2.4], 1];
    const body = (ring, a, b) => { for (let e = 0; e < ring.length; e++) { const E = edgeOf(ring, e); FB.wall(E, a, b, col(w), { f0: [FT[0], FT[1], hb * 100, E.len], f1: FT[2], f2: [FT[3], 0, 0, 0], y0: base + 0.5 }); } FB.cap(ring, b, col(top)); };
    body(sh, base, y1);
    let roof = sh, yt = y1;
    const ns = steps >= 0 ? steps : type <= 2 && hm > 24 && r2() < 0.3 ? 1 : 0;
    for (let k = 0; k < ns; k++) { const a = 0.08 + 0.14 * r2(), b = 0.08 + 0.14 * r2(); roof = rect(a, b, 1 - (0.08 + 0.14 * r2()), 1 - b, roof); const dh = hm * (0.1 + 0.12 * r2()); body(roof, yt, yt + dh); yt += dh; }
    const dark = col(w.clone().multiplyScalar(0.55)); B.aux = 0;
    if (type !== 4 && r2() < 0.55) { const a = 0.15 + 0.4 * r2(), b = 0.15 + 0.4 * r2(), sa = 0.22 + 0.2 * r2(), sb = 0.22 + 0.2 * r2(); B.prism(rect(a, b, Math.min(0.92, a + sa), Math.min(0.92, b + sb), roof), yt, yt + 2.6 + 1.6 * r2(), dark, dark); } // 기계실
    if ((type === 2 || type === 3) && r2() < 0.45) { const a = 0.1 + 0.7 * r2(), b = 0.1 + 0.7 * r2(), wq = 2.6 / Math.max(6, side(roof, 0)), wb = 2.6 / Math.max(6, side(roof, 2)); B.prism(rect(a, b, a + wq, b + wb, roof), yt + 1.2, yt + 3.8, dark, dark); } // 물탱크(다리는 멀어서 안 보인다)
    if ((type === 1 || type === 3) && rank <= 1 && r2() < 0.28) { const a = 0.15 + 0.3 * r2(), d = 0.04; B.aux = 5 + 0.01 + 0.97 * r2(); B.prism(rect(a, d, a + 0.3 + 0.25 * r2(), d + 0.04, roof), yt, yt + 3 + 2.5 * r2(), dark, dark); B.aux = 0; } // 옥상 간판 틀
    if (yt - roofBase >= 60) { // 항공 장애등: 꼭대기 모서리 둘(땅에서 60m 넘을 때)
      B.aux = 6 + 0.01 + 0.97 * r2(); const lb = 1.8 / Math.max(10, side(roof, 0)), lv = 1.8 / Math.max(10, side(roof, 2)), R = [0.3, 0.05, 0.04];
      B.prism(rect(0.02, 0.02, 0.02 + lb, 0.02 + lv, roof), yt, yt + 1.8, R, R); B.prism(rect(0.98 - lb, 0.98 - lv, 0.98, 0.98, roof), yt, yt + 1.8, R, R); B.aux = 0;
    }
    mark(base);
  };
  for (let k = k0; k <= k1; k++) for (let m = m0; m <= m1; m++) {
    const C = [[k, m], [k + 1, m], [k + 1, m + 1], [k, m + 1]], P = C.map(c => gen.pos(c[0], c[1]));
    const cx = (P[0][0] + P[1][0] + P[2][0] + P[3][0]) / 4, cy = (P[0][1] + P[1][1] + P[2][1] + P[3][1]) / 4;
    if (cx < x0 || cx >= x0 + S || cy < y0 || cy >= y0 + S) continue;
    const land = gen.cellLand && gen.cellLand(k, m); if (land && !(land === 'rail' && gen.railLots)) continue; // 강과 강가의 좁은 띠(2단계 3-1): 건물을 세우지 않는다
    const cls = [0, 1, 2, 3].map(e => edgeCls(C[e], C[(e + 1) % 4]));
    // 안쪽으로 줄인 네모: 변마다 길 폭의 반만큼 안으로 민 선들이 만나는 점. 「선로 옆 필지」(3-2a 뒤): 선로 통로 칸은 선로 줄 쪽 변을 선로 띠 반폭(7.5m)만큼 민다(그 밖은 길 칸과 같다)
    const off = cls.map((c, e) => (land === 'rail' && C[e][0] === C[(e + 1) % 4][0] && gen.isRail(C[e][0]) ? BAND.half : HALF[c] ?? 0)), L = [];
    for (let e = 0; e < 4; e++) { const a = P[e], b = P[(e + 1) % 4], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), nx = -dy / l, ny = dx / l; L.push([[a[0] + nx * off[e], a[1] + ny * off[e]], [dx / l, dy / l]]); }
    const Q = [];
    for (let e = 0; e < 4; e++) {
      const [p1, d1] = L[(e + 3) % 4], [p2, d2] = L[e], cr = d1[0] * d2[1] - d1[1] * d2[0]; if (Math.abs(cr) < 1e-3) { Q.length = 0; break; }
      const t = ((p2[0] - p1[0]) * d2[1] - (p2[1] - p1[1]) * d2[0]) / cr; Q.push([p1[0] + d1[0] * t, p1[1] + d1[1] * t]);
    }
    if (Q.length < 4) continue;
    const wU = Math.hypot(Q[1][0] - Q[0][0], Q[1][1] - Q[0][1]), wV = Math.hypot(Q[3][0] - Q[0][0], Q[3][1] - Q[0][1]); if (wU < 6 || wV < 6) continue;
    const nu = Math.max(1, Math.min(5, Math.round(wU / 12))), nv = Math.max(1, Math.min(5, Math.round(wV / 12)));
    const at = (u, v) => { const a = [Q[0][0] + (Q[1][0] - Q[0][0]) * u, Q[0][1] + (Q[1][1] - Q[0][1]) * u], b = [Q[3][0] + (Q[2][0] - Q[3][0]) * u, Q[3][1] + (Q[2][1] - Q[3][1]) * u]; return [a[0] + (b[0] - a[0]) * v, a[1] + (b[1] - a[1]) * v]; };
    const span = (u0, v0, u1, v1) => [at((u0 + 0.02) / nu, (v0 + 0.02) / nv), at((u1 - 0.02) / nu, (v0 + 0.02) / nv), at((u1 - 0.02) / nu, (v1 - 0.02) / nv), at((u0 + 0.02) / nu, (v1 - 0.02) / nv)];
    const ground = q => Math.min(...q.map(p => G(p[0], p[1]))) - 0.5;
    // 고층: 도심 정도가 높은 동네의 블록에서만
    const occ = new Set(), bRank = Math.min(...cls.map(c => RANK[c])), dt = downtown(cx, cy);
    if (dt > 0 && r2() < [0.6, 0.4, 0.12, 0.04, 0][bRank] * dt) {
      const hT = 38 + 75 * dt * Math.pow(r2(), 1.3), sr = r2(), fit = (su, sv) => [Math.min(su, nu), Math.min(sv, nv)];
      const kind = sr < 0.24 ? 'slim' : sr < 0.48 ? 'slab' : sr < 0.72 ? 'podium' : sr < 0.88 ? 'stepped' : 'twin';
      const [su, sv] = kind === 'slim' ? [1, 1] : kind === 'slab' ? (nu >= nv ? fit(3, 1) : fit(1, 3)) : kind === 'twin' ? (nu >= nv ? fit(2, 1) : fit(1, 2)) : fit(2, 2);
      const u0 = Math.floor(r2() * (nu - su + 1)), v0 = Math.floor(r2() * (nv - sv + 1));
      for (let u = u0; u < u0 + su; u++) for (let v = v0; v < v0 + sv; v++) occ.add(u + ',' + v);
      const fp = shrink(span(u0, v0, u0 + su, v0 + sv)), base = ground(fp), wc = wallCol();
      FB.dy = 0; if (kind === 'slim') put(fp, base, hT, r2() < 0.75 ? 1 : 2, bRank, wc, r2() < 0.5 ? 2 : 1);
      else if (kind === 'slab') put(fp, base, hT * 0.72, r2() < 0.5 ? 2 : 1, bRank, wc, 0);
      else if (kind === 'stepped') put(fp, base, hT * 0.8, 1, bRank, wc, 3);
      else if (kind === 'podium') { const hp = 10 + 8 * r2(); put(fp, base, hp, 3, bRank, wallCol(), 0); const a = 0.12 + 0.2 * r2(), b = 0.12 + 0.2 * r2(); put(rect(a, b, a + 0.5 + 0.15 * r2(), b + 0.5 + 0.15 * r2(), fp), base + 0.5 + hp, hT - hp, 1, bRank, wc, r2() < 0.5 ? 1 : 0, base); }
      else { const t2 = r2() < 0.5 ? 2 : 1; const A = nu >= nv ? rect(0, 0, 0.44, 1, fp) : rect(0, 0, 1, 0.44, fp), Bq = nu >= nv ? rect(0.56, 0, 1, 1, fp) : rect(0, 0.56, 1, 1, fp); put(A, base, hT, t2, bRank, wc, 1); put(Bq, base, hT * (0.78 + 0.15 * r2()), t2, bRank, wc, 1); }
    }
  }
  yield 'far2';
  const net = buildNet(sp); yield 'far2';
  const ter = makeTerrain(net, gen.height, CITY.R, sp.hfix), cen = q => { let x = 0, y = 0, a = 0; for (let k = 0; k < q.length; k++) { const p = q[k], t = q[(k + 1) % q.length], c = p[0] * t[1] - t[0] * p[1]; a += c; x += (p[0] + t[0]) * c; y += (p[1] + t[1]) * c; } return [x / (3 * a), y / (3 * a)]; };
  const under = q => towers.some(t => pointInRing(cen(q), t) || t.some(p => pointInRing(p, q)));
  const built = yield* blockSteps({ ...net, blocks: net.blocks.filter(bl => (sp.mine ? sp.mine(bl) : !bl.cut && sp.own(bl.oc || cen(bl.ring)))) }, seed * 7919 + i * 131 + j * 977, {}, ter.road, { parks: 1, konAt: sp.konAt || null, steep: sp.steep || null, shopStreet: sp.shopStreet || null, world: sp.world || null, under: underFly(sp.flys),
    far: (b, gy, kit) => { if (under(b.ring)) return { wall: null, pat: 0 }; FB.dy = gy; boxes++; const look = kit ? generateKit(b, { far: FB }).look : farBuild(FB, b); FB.dy = 0; return look; } });
  yield 'far2';
  const F = real ? new Floor() : null; if (real) { yield* farGround(sp, net, ter, F, B, FB, built); yield 'far2'; }
  mark(0); const o = [x0 + S / 2, -(y0 + S / 2)], tris = B.tris + FB.tris + (F ? F.tris : 0); B.b = bases;
  const A = pack(B, o), sp9 = split ? FB.packSplit(o) : null; // 벽은 인스턴스로(farbuild.js packSplit). 못 나누면 예전 꼴
  return { A, homes: sp9 ? sp9.rest : FB.pack(o), walls: sp9 ? sp9.walls : null, boxes, floorA: F && F.tris ? F.pack(o) : null, tris };
}
/** 자료 → 메시 둘. mat: farMaterial(), matFar: 먼 건물 재질(citymats.js) */
export function farFarMeshes(raw, mat, matFar, matFarI = matFar) { // matFarI: 벽 인스턴스의 재질(citymats.js matFarI)
  const mesh = meshOf(raw.A, mat), homes = meshOf(raw.homes, matFar), walls = raw.walls ? meshOf(raw.walls, matFarI) : null;
  mesh.onBeforeRender = () => { mat.userData.U.uTime.value = performance.now() * 0.001; }; // 창 시간표·장애등이 쓰는 시계
  return { mesh, homes, walls, boxes: raw.boxes, floorA: raw.floorA, tris: raw.tris };
}
export function* buildFarFar(gen, i, j, mat, seed, matFar, matFarI) { return farFarMeshes(yield* rawFarFar(gen, i, j, seed, !!matFarI), mat, matFar, matFarI); }
/** 아주 먼 구획의 땅(2026-12-26, 예오스: 여기서 이상한점 못찾음?): 전에는 8m 칸에 색만 칠해서 강이 가까운 데와 다른 색으로 뚝 끊기고, 강가가 계단처럼 깨지고, 건물 사이가 새까맸다.
 *  이제 가까운 구획과 같은 바닥 재질로 진짜 길 폭·블록·강 단면을 깐다. 보도·차선·건널목은 멀어서 안 그린다. 선로는 자갈 띠와 고가 옆면만 */
function* farGround(sp, net, ter, F, B, FB, built) {
  const G = ter.road, CURB = 0.15, T = [0, 0, 0, 7], own = sp.own, conc = [0.33, 0.32, 0.3];
  /* 길은 가까운 구획(roads/surface.js)과 똑같이 나눈다: 갈림목 사이의 토막(가운데가 제 것), 갈림목 바닥, 모퉁이 보도(2026-12-27). 전에는 길 전체를 띠 하나로 깔고 끝을 9m까지 늘여서, 꼴이 바뀌는 구획 경계의 갈림목마다 한쪽이 까맣게 뚫렸다(큰길에서 200m²까지) */
  for (const f of net.segs) { const e = f.e; if (!own([(e.a.p[0] + e.b.p[0]) / 2, (e.a.p[1] + e.b.p[1]) / 2])) continue; const h = e.C.carr + e.C.walk; if (h < 0.5 || (e.tag && e.tag.line === 'rail')) continue; const n = Math.max(1, Math.round((f.s1 - f.s0) / 25)), at = (q, a) => { let s = q; if (f.mit) { const m = f.mit, u = 1 - Math.abs(s - f.s0) / m[2], v = 1 - Math.abs(s - f.s1) / m[2]; if (u > 0) s += a * m[0] * u; if (v > 0) s += a * m[1] * v; } const x = f.o[0] + f.d[0] * s, y = f.o[1] + f.d[1] * s; return [x + f.n[0] * a, y + f.n[1] * a, G(x, y), [0, 0, 0, 20], T]; }; for (let k = 0; k < n; k++) { const s0 = f.s0 + ((f.s1 - f.s0) * k) / n, s1 = f.s0 + ((f.s1 - f.s0) * (k + 1)) / n; F.quad(at(s0, h), at(s0, -h), at(s1, -h), at(s1, h)); } }
  // 갈림목 바닥과 모퉁이 보도. 점은 1.2m마다 하나로 줄인다
  { const thin = P => { const o = [P[0]]; for (const p of P) { const q = o[o.length - 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 1.2) o.push(p); } if (o.length > 3 && Math.hypot(o[0][0] - o[o.length - 1][0], o[0][1] - o[o.length - 1][1]) < 0.6) o.pop(); return o; }, big = P => { let a = 0; for (let k = 0; k < P.length; k++) { const p = P[k], q = P[(k + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; } return a > 3; };
    for (const q of net.juncs) { if (!own(q.nd.p)) continue; const P = thin(q.ring.map(v => { const x = v.p[0] - q.nd.p[0], y = v.p[1] - q.nd.p[1], l = Math.hypot(x, y) || 1; return [v.p[0] + (x / l) * 0.35, v.p[1] + (y / l) * 0.35]; })) /* 길 토막과 35cm 겹친다: 점을 줄인 만큼 실금이 갔다 */; if (P.length > 2 && big(P)) F.polyH(P, p => G(p[0], p[1]) - 0.02, () => [[0, 0, 0, 20], T]); }
    for (const q of net.walks) { if (!own(q.nd.p)) continue; const P = thin(q.poly); if (P.length > 2 && big(P)) F.polyH(P, p => G(p[0], p[1]) + CURB - 0.06, () => [[5, 0, 0, 0], [0, 0, 0, 3]]); } }
  yield 'far2';
  const face = (a, b, hi, lo) => { const ya = hi(a), yb = hi(b), la = lo(a) - 0.05, lb = lo(b) - 0.05; if (ya - la < 0.06 && yb - lb < 0.06) return; B.quad([a[0], la, -a[1]], [b[0], lb, -b[1]], [b[0], yb, -b[1]], [a[0], ya, -a[1]], conc); B.quad([b[0], lb, -b[1]], [a[0], la, -a[1]], [a[0], ya, -a[1]], [b[0], yb, -b[1]], conc); };
  const cen = q => { let x = 0, y = 0, a = 0; for (let k = 0; k < q.length; k++) { const p = q[k], t = q[(k + 1) % q.length], c = p[0] * t[1] - t[0] * p[1]; a += c; x += (p[0] + t[0]) * c; y += (p[1] + t[1]) * c; } return [x / (3 * a), y / (3 * a)]; }, R = p => G(p[0], p[1]) + CURB; let m = 0; B.fn = null; const SITE9 = new Map(); for (const l of (built && built.lots) || []) if (l.open === 'site') { const q = SITE9.get(l.bk), a9 = Math.abs(ringArea(l.gpoly || l.poly)); if (!q || a9 > q[1]) SITE9.set(l.bk, [l, a9]); } for (const [k, [l, a9]] of [...SITE9]) { const bl = net.blocks.find(z => z.i === k); if (bl && a9 > Math.abs(ringArea(bl.ring)) * 0.6) SITE9.set(k, l); else SITE9.delete(k); }
  /* 둘레의 긴 변은 땅이 휘는 데(가운데가 15cm 넘게 어긋나는 데)에서 나눈다(2026-12-27): 전에는 두 끝을 곧게 이어서, 25m마다 땅을 따라가는 길과의 사이가 비탈에서 벌어졌다 */
  const fine = P => { const o = [], cut = (a, b, k) => { const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (k && Math.hypot(b[0] - a[0], b[1] - a[1]) > 16 && Math.abs(G(m[0], m[1]) - (G(a[0], a[1]) + G(b[0], b[1])) / 2) > 0.15) { cut(a, m, k - 1); o.push(m); cut(m, b, k - 1); } }; for (let k = 0; k < P.length; k++) { o.push(P[k]); cut(P[k], P[(k + 1) % P.length], 4); } return o; };
  for (const bl of net.blocks) { if (sp.mine ? !sp.mine(bl) : bl.cut || !own(bl.oc || cen(bl.ring))) continue;
    if (bl.land === 'water') { riverBlock({ F, B, bl, w: sp.world, low: p => sp.water([p]) - 0.03, far: true, face, road: R, segs: null, blocks: net.blocks, ways: net.segs }); yield 'far2'; continue; }
    const st = SITE9.get(bl.i), sk = st && (st.use ? { school: 8, estate: 17, temple: 12, shrine: 14 }[st.use.k] : 17); // 큰 터는 제 바닥 빛깔로(2026-12-27: 330m 밖의 공원·학교가 다 잿빛 콘크리트였다)
    F.polyH(fine(bl.ring), p => R(p) - 0.05, bl.band || bl.land === 'railway' ? () => [[15, 0, bl.band ? 0 : 1, 99], [0, 0, 0, bl.i + 40]] : sk ? () => [[sk, 0, 0, 99], [0, 0, 0, (bl.i % 89) + 1]] : () => [[5, 0, 0, 0], [0, 0, 0, bl.i]]); if (st && st.grand) farTrees(FB, st.gpoly || st.poly, st.grand, R, 0.4);
    // 길 쪽 변의 앞 보도까지(2026-12-27): 가까운 구획의 길은 차 들어가는 자리(lots/driveway.js)만큼 보도를 비우고 필지 쪽이 메우는데, 필지가 이 구획의 것이면 거기가 뚫렸다
    for (let k = 0; k < bl.ring.length; k++) { const p = bl.ring[k], q = bl.ring[(k + 1) % bl.ring.length], x = q[0] - p[0], y = q[1] - p[1], l = Math.hypot(x, y); if (l < 2) continue; const c = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; let W = 0; for (const f of bl.fronts || []) { const e = f.e, w = e.C.walk; if (!(w > W) || Math.abs((x * e.d[0] + y * e.d[1]) / l) < 0.97) continue; const o = Math.abs((c[0] - e.a.p[0]) * e.n[0] + (c[1] - e.a.p[1]) * e.n[1]), t = (c[0] - e.a.p[0]) * e.d[0] + (c[1] - e.a.p[1]) * e.d[1]; if (Math.abs(o - e.C.carr - w) < 0.8 && t > -3 && t < e.L + 3) W = w; } if (!W) continue; const nx = (y / l) * W, ny = (-x / l) * W, v = (u, a, b) => [u[0] + a, u[1] + b, R(u) - 0.1, [5, 0, 0, 0], [0, 0, 0, 3]]; F.quad(v(p, 0, 0), v(q, 0, 0), v(q, nx, ny), v(p, nx, ny)); }
    if (++m % 40 === 0) yield 'far2'; }
  for (const v of net.voids || []) if (own(cen(v))) F.polyH(v, p => G(p[0], p[1]) - 0.03, () => [[5, 0, 0, 0], T]);
  for (const r of sp.rails || []) { const P = r.pts, H = r.half - 0.2, sd = i => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; }, wet = p => sp.world.overRiver(p[0], p[1]);
    const mine4 = i => own([(P[i][0] + P[i + 1][0]) / 2, (P[i][1] + P[i + 1][1]) / 2]); /* 가까운 구획(roads/rail.js)과 똑같이 4m 토막의 가운데로 주인을 정하고, 제 것이 이어지면 셋까지 한 장으로(2026-12-27: 8m 토막으로 재서 꼴이 바뀌는 구획 경계마다 선로가 몇 m씩 까맣게 끊겼다) */
    for (let i = 0, j; i + 1 < P.length; i = j) { j = i + 1; if (!mine4(i)) continue; while (j + 1 < P.length && j - i < 3 && mine4(j)) j++; const a = P[i], b = P[j], u = sd(i), w = sd(j), v = (p, s, o, z) => [p[0] + s[0] * o, p[1] + s[1] * o, z, [15, 0, 0, 99], [0, 0, 0, 40]], ga = G(a[0], a[1]), gb = G(b[0], b[1]), over = wet(a) && wet(b), up = over || a[2] - ga > 6.5, za = Math.max(a[2], ga), zb = Math.max(b[2], gb);
      /* 깎은 선로(2026-12-27): 바닥은 가까운 구획과 같은 깊이에, 양옆은 땅까지 벽으로. 전에는 땅 높이에 자갈을 깔아서, 가까운 구획의 도랑이 이 구획과 만나는 데서 끊겨 밑이 까맣게 들여다보였다 */
      const da = a[2] - ga < 0.6 ? cutDepth(a[2] - ga) : 0, db = b[2] - gb < 0.6 ? cutDepth(b[2] - gb) : 0; if (!over && (da < -0.3 || db < -0.3)) { const fa = ga + da + 0.35, fb = gb + db + 0.35; F.quad(v(a, u, H, fa), v(a, u, -H, fa), v(b, w, -H, fb), v(b, w, H, fb)); for (const s of [-1, 1]) { const A = v(a, u, s * H, 0), Z = v(b, w, s * H, 0), q = [[A[0], fa - 0.3, -A[1]], [Z[0], fb - 0.3, -Z[1]], [Z[0], gb + 0.25, -Z[1]], [A[0], ga + 0.25, -A[1]]]; if (s < 0) q.reverse(); B.quad(...q, conc); F.quad(v(a, u, s * H, ga - 0.05), v(b, w, s * H, gb - 0.05), v(b, w, s * (H + 0.55), gb - 0.05), v(a, u, s * (H + 0.55), ga - 0.05)); } continue; }
      if (!over) F.quad(v(a, u, H + 0.55, ga - 0.05), v(a, u, -H - 0.55, ga - 0.05), v(b, w, -H - 0.55, gb - 0.05), v(b, w, H + 0.55, gb - 0.05)); if (za - ga < 0.4 && !over) continue; F.quad(v(a, u, H, za), v(a, u, -H, za), v(b, w, -H, zb), v(b, w, H, zb));
      for (const s of [-1, 1]) { const A = v(a, u, s * H, 0), Z = v(b, w, s * H, 0), lo = up ? [za - 1.2, zb - 1.2] : [ga - 0.3, gb - 0.3], q = [[A[0], lo[0], -A[1]], [Z[0], lo[1], -Z[1]], [Z[0], zb, -Z[1]], [A[0], za, -A[1]]]; if (s > 0) q.reverse(); B.quad(...q, conc); } if (up) { const q = [v(a, u, H, 0), v(b, w, H, 0), v(b, w, -H, 0), v(a, u, -H, 0)].map((p, k) => [p[0], (k === 0 || k === 3 ? za : zb) - 1.2, -p[1]]); B.quad(...q, conc); } } }
}

/** 아주 먼 구획들이 함께 쓰는 재질: 정점 색 + 밤의 창 무늬. U.uWin(켜진 창 몫, main.js가 넣는다), U.uWinI(밝기), U.uTime(메시가 넣는다) */
// vFT·vFB는 flat(2026-12-13): 삼각형 안에서 늘 같은 값이라 보간 오차로 내림이 갈려 창이 자글거리지 않게(citymats.js vLit과 같은 일)
export function farMaterial() {
  const U = { uWin: { value: 0 }, uWinI: { value: 0.8 }, uTime: { value: 0 } };
  const m = new THREE.MeshLambertMaterial({ vertexColors: true }); m.userData.U = U;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aLit; attribute float aBase; varying vec3 vFW; varying vec3 vFN; flat varying float vFT; flat varying float vFB;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n  vFW = (modelMatrix * vec4(transformed, 1.0)).xyz; vFN = normalize(mat3(modelMatrix) * objectNormal); vFT = aLit; ' + BASE_GLSL + 'vFB = base0;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vFW; varying vec3 vFN; flat varying float vFT; flat varying float vFB; uniform float uWin, uWinI, uTime;
float fh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// 창 하나가 지금 켜졌는지: 15~40분마다 다시 뽑고, 바뀔 때 0.3초에 걸쳐 넘어간다
float fOn(vec2 id, float p){
  float T = mix(900.0, 2400.0, fh(id + 7.1)), x = uTime / T + fh(id + 3.3), k = floor(x);
  float a = step(fh(id + vec2(k - 1.0) * vec2(0.137, 0.71)), p), b = step(fh(id + vec2(k) * vec2(0.137, 0.71)), p);
  return mix(a, b, smoothstep(0.0, 0.3 / T, fract(x)));
}`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
  float ty = floor(vFT + 0.001), hb = floor(fract(vFT) * 1000.0 + 0.5) / 1000.0; // 소수부를 1000단계로 끊는다(보간 오차가 해시에서 화소마다 다른 값이 되어 자글거리지 않게)
  if (uWin > 0.001 && abs(vFN.y) < 0.5 && ty >= 1.0 && ty <= 4.0) {
    vec2 t = normalize(vec2(-vFN.z, vFN.x)); float s = dot(vFW.xz, t), y = vFW.y - vFB;
    // 종류마다: 칸 폭·층 높이, 창 네모(가로·세로 범위), 켜진 몫, 색
    vec2 cell = vec2(3.0, 3.4), wx = vec2(0.22, 0.78), wy = vec2(0.32, 0.8); float p = 0.3; vec3 wc = vec3(1.0, 0.72, 0.42);
    if (ty < 1.5) { cell = vec2(3.2, 3.8); wx = vec2(0.04, 0.96); wy = vec2(0.3, 0.86); wc = vec3(0.82, 0.9, 1.0); }
    else if (ty < 2.5) { cell = vec2(3.0, 3.0); wx = vec2(0.26, 0.74); wy = vec2(0.36, 0.8); }
    else if (ty < 3.5) { cell = vec2(3.4, 3.5); wx = vec2(0.18, 0.82); wy = vec2(0.3, 0.82); }
    else { cell = vec2(6.0, 4.0); wx = vec2(0.42, 0.58); wy = vec2(0.5, 0.7); wc = vec3(0.9, 0.85, 0.7); }
    vec2 g = vec2(s, y) / cell, gi = floor(g), gf = fract(g), fw = fwidth(g), bid = vec2(hb * 97.0, floor(vFN.x * 3.0 + vFN.z * 7.0 + 0.5));
    float fl = gi.y;
    if (ty < 1.5) p = step(fh(vec2(fl, hb * 31.0)), mix(0.25, 0.8, hb)) * 0.88 + 0.05; // 사무실: 층째로 켜진다
    else if (ty < 2.5) p = mix(0.12, 0.55, fract(hb * 7.3)); // 맨션: 따뜻한 창이 띄엄띄엄
    else if (ty < 3.5) p = mix(0.08, 0.4, fract(hb * 5.1)); // 잡거: 위층은 드문드문
    else p = 0.05; // 창고
    vec2 id = gi + bid;
    float on = fOn(id, p), mixc = step(0.55, fh(id.yx + hb));
    vec3 c = ty > 2.5 && ty < 3.5 ? mix(vec3(1.0, 0.75, 0.48), vec3(0.85, 0.92, 1.0), mixc) : wc;
    vec2 sf = 0.1 + fw * 1.2;
    float msk = smoothstep(wx.x - sf.x, wx.x + sf.x, gf.x) * smoothstep(wx.y + sf.x, wx.y - sf.x, gf.x) * smoothstep(wy.x - sf.y, wy.x + sf.y, gf.y) * smoothstep(wy.y + sf.y, wy.y - sf.y, gf.y);
    float aa = smoothstep(0.3, 0.8, max(fw.x, fw.y)), area = (wx.y - wx.x) * (wy.y - wy.x);
    vec3 e = mix(c * on * msk, c * p * area, aa);
    if (ty > 1.5 && ty < 2.5) gl_FragColor.rgb *= 1.0 - 0.35 * (1.0 - aa) * smoothstep(0.02, 0.06, gf.y) * smoothstep(0.26, 0.22, gf.y); // 맨션: 층마다 발코니 띠(어둡게)
    if (ty > 2.5 && ty < 3.5 && fl < 1.0 + floor(hb * 3.0)) { // 잡거: 아래 1~3층은 가게·간판 빛이 번진다(글자 없음)
      vec3 hue = vec3(0.5) + 0.5 * cos(6.2832 * (fh(vec2(fl, hb * 13.0)) + vec3(0.0, 0.33, 0.67)));
      e = mix(hue, vec3(1.0, 0.85, 0.6), 0.35) * (0.55 + 0.45 * smoothstep(0.1, 0.5, gf.y)) * 0.9;
    }
    gl_FragColor.rgb += e * uWinI * uWin;
  }
  if (uWin > 0.001 && ty > 4.5 && ty < 5.5) gl_FragColor.rgb += (vec3(0.6) + 0.4 * cos(6.2832 * (hb + vec3(0.0, 0.33, 0.67)))) * 0.35 * uWin; // 옥상 간판 틀: 옅게
  if (ty > 5.5) { float f = fract(uTime / 1.6 + hb), pu = smoothstep(0.0, 0.12, f) * (1.0 - smoothstep(0.42, 0.6, f)); gl_FragColor.rgb += vec3(1.0, 0.07, 0.04) * 7.0 * pu * uWin; } // 항공 장애등: 1.6초마다 깜빡`);
  };
  return { mat: m, U };
}

/** 아주 먼 구획의 자리 지킴이: 걷기·높이를 물으면 citygen의 땅 높이로 답한다(내가 그 안에 서는 일은 없다) */
export function farStub(gen, curbH) {
  return {
    meshes: {}, signMeshes: [], propMeshes: [], lights: [], lamps: [], segs: [], colliders: [], net: null,
    G: (x, y) => gen.height(x, y), roadGround: (x, y) => gen.height(x, y) + curbH, blockGround: () => null,
    ter: { normal: (x, y, o) => { o[0] = 0; o[1] = 1; o[2] = 0; return o; } }, applyDay() {}, stats: {},
  };
}
