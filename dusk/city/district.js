// 구획 하나를 만든다(city.js가 부른다): roadnet.js가 계산한 도로망 위에 길·시설물·건물·필지 둘레를 올린다. 예전의 도로 시험 맵(#net)은 2026-12-12에 지웠다.
// 바닥(차도·보도·대지 윗면)은 젖은 바닥 셰이더(floor.js)가 그린다. 면마다 종류와 길 기준 좌표를 꼭짓점 값(aS, aT)으로 붙인다.
//   aS = [종류, 길 방향 자리(m), 가로 자리(m), 차도 가장자리까지 거리(m)]   aT = [차도 반폭 | 보도 폭, 차선 표시 종류 | 점자 블록, 표시 켬 | 연석 띠, 씨앗]
//   종류: 0 차도, 1 보도, 2 건널목, 3 흰 칠, 5 대지, 6 맵 바깥 땅, 7 뒷골목, 8 공원 흙바닥, 9 자전거 주차장
// 건물(2단계): 블록을 필지로 나누고 rules.js로 세운다(lots.js). 블록 가운데는 비어 있다.
// 수치와 색은 전부 Claude가 정했다(예오스가 정한 값 아님).
import { grime } from './grime.js';
import THREE from '../../src/three.js';
import { lin, mulberry32, pick, pointInRing } from '../../src/util.js';
import { P } from '../../src/palette.js';
import { buildNet, CURB_H } from '../roads/roadnet.js';
import { blockSteps } from '../lots/lots.js'; import { underFly } from './world/flyover.js';
import { Lace } from '../buildings/kit/lace.js';
import { roomsOf } from '../buildings/rooms.js';
import { streetTrees } from '../roads/streettrees.js';
import { roadSigns } from '../roads/roadsigns.js';
import { roadLetters } from '../roads/roadletters.js';
import { PropSet, placeSpot } from '../props/props.js';
import { makeTerrain, LBatch } from './terrain.js';
import { quads, pickP, pickF, sphere, buffersOf } from './pack.js'; import { finishSteps } from './finish.js'; import { bare } from '../roads/floors.js'; import { routesOf } from '../people/routes.js';
import { FarBatch } from './farbuild.js';
import { farBuild } from '../buildings/rules.js';
import { generateKit } from '../buildings/kit/build.js';
import { wireData } from '../roads/wires.js';
import { bridgeSites, drawBridge } from '../roads/footbridge.js';
import { roadSurface } from '../roads/surface.js';
import { streetLamps, overheadWires, slidePoles, signals, guards } from '../roads/furniture.js';
import { busStops, streetGoods } from '../roads/goods.js';
import { terraces, houseWalls, groundFns } from '../lots/ground.js';
import { anko } from '../lots/anko.js';
import { frontLife } from '../lots/front.js'; import { stalls } from '../lots/stalls.js'; import { wallGear } from '../lots/gear.js';
import { edgeLayer } from '../lots/edges.js';
import { driveways, drawWalks } from '../lots/driveway.js'; import { findEntries, inSub, drawEntries, entryGaps, entryTactile } from '../roads/subentry.js'; import { blockPlates } from '../roads/townplates.js'; import { weld } from './weld.js';
import { drape } from '../roads/drape.js';
import { drawCaps } from '../lots/mouths.js';
import { railBody, worldRail } from '../roads/rail.js';
import { underRail } from '../roads/underrail.js';
import { flyovers } from '../roads/flyover.js'; import { squares } from '../lots/square.js'; import { arcades } from '../roads/arcade.js'; import { stationMask } from '../roads/station.js';
import { yards } from '../lots/yard.js';
import { BAND } from '../roads/railsplit.js';

const WATER_WALL = 0.3; // 「강변 벽」 강 블록 둘레에서 물 쪽으로 벽을 들인 거리(m). 예오스: 블록 경계에서 0.3m쯤 안
/** 반시계 고리를 안쪽으로 w만큼 들인 고리(모서리는 마이터, 아주 뾰족한 데서는 줄인다) */
function insetRing(r, w) {
  const n = r.length, nl = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; };
  return r.map((p, i) => { const n0 = nl(r[(i - 1 + n) % n], p), n1 = nl(p, r[(i + 1) % n]), k = Math.max(0.35, 1 + n0[0] * n1[0] + n0[1] * n1[1]); return [p[0] + ((n0[0] + n1[0]) * w) / k, p[1] + ((n0[1] + n1[1]) * w) / k]; });
}

// ── 바닥 메시 모으는 통: 위를 보는 삼각형만 ──
export class Floor {
  constructor() { this.p = []; this.s = []; this.t = []; this.v = []; this.lay = 0; } // lay: 1이면 필지 바닥 위에 덧깐 것(lots/sitekit.js ground)
  /** 꼭짓점 = [x, y(2D), 높이, S(4), T(4)] */
  tri(a, b, c) {
    if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) < 0) [b, c] = [c, b]; // 2D에서 반시계면 위를 본다
    this.v.push(this.lay); for (const v of [a, b, c]) { this.p.push(v[0], v[2], -v[1]); this.s.push(...v[3]); this.t.push(...v[4]); }
  }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
  poly(ring, y, attr) {
    const vs = ring.map(p => [p[0], p[1], y, ...attr(p)]);
    for (const f of THREE.ShapeUtils.triangulateShape(ring.map(p => new THREE.Vector2(p[0], p[1])), [])) this.tri(vs[f[0]], vs[f[1]], vs[f[2]]);
  }
  /** 꼭짓점마다 높이가 다른 다각형. hf(p) = 높이 */
  polyH(ring, hf, attr) {
    const vs = ring.map(p => [p[0], p[1], hf(p), ...attr(p)]);
    for (const f of THREE.ShapeUtils.triangulateShape(ring.map(p => new THREE.Vector2(p[0], p[1])), [])) this.tri(vs[f[0]], vs[f[1]], vs[f[2]]);
  }
  /** 경계석의 세운 면(2026-12-23): p → q 선 위에 y0(p,q)~y1. to = 차도 쪽의 점. aS = [18, 길 방향 자리, 차도에서 잰 높이, 0] */
  curb(p, q, a0, a1, h, up, to, sd, out = 0, up2 = up) {
    if (out) { const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, n = [-(q[1] - p[1]) / l, (q[0] - p[0]) / l], k = (to[0] - p[0]) * n[0] + (to[1] - p[1]) * n[1] > 0 ? out : -out; p = [p[0] + n[0] * k, p[1] + n[1] * k]; q = [q[0] + n[0] * k, q[1] + n[1] * k]; } // 인도 없는 길: 필지 옆면과 같은 자리라 겹쳐 깜빡인다. 차도 쪽으로 조금 낸다
    const v = (r, a, y) => [r[0], r[1], h(r) + y, [18, a, y, 0], [0, 0, 0, sd]], put = (...L) => { for (const k of L) { this.p.push(k[0], k[2], -k[1]); this.s.push(...k[3]); this.t.push(...k[4]); } };
    const a = v(p, a0, 0), b = v(q, a1, 0), c = v(q, a1, up2), d = v(p, a0, up), left = (q[0] - p[0]) * (to[1] - p[1]) - (q[1] - p[1]) * (to[0] - p[0]) > 0; // 차도가 왼쪽이면 뒤집는다
    if (left) put(a, c, b, a, d, c); else put(a, b, c, a, c, d); this.v.push(0, 0);
  }
  /** 줄여 담은 자료(city/pack.js) */
  /** 재질 칸(fx/floor.js materials) 차례로 늘어놓아 담는다. fl: [번호 배열의 시작, 수, 칸]…
   * 바닥은 몇 mm씩 겹쳐 깔려 있어서(풀밭 위 4mm에 흙, 그 위 4mm에 길) 멀리서는 깊이가 같아지고, 나중에 그린 것이 이긴다. 칸의 차례는 밑에 깔리는 것부터다: 0 자갈·흙·운동장·물, 1 차도와 사도, 2 대지, 3·4 대지 위에 덧깐 콘크리트와 아스팔트(큰 터의 안길), 5 풀밭과 공원 흙, 6 보도·경계석·공원 길 */
  pack(o = [0, 0], seal = false) {
    if (seal) this.sealed = weld(this); /* 변 위에 놓인 꼭짓점에서 나눠 실금을 메운다(city/weld.js) */ let { p, s, t } = this; const T = p.length / 9, g = new Uint8Array(T), n = [0, 0, 0, 0, 0, 0, 0]; for (let k = 0; k < T; k++) { const v = Math.floor(s[k * 12] + 0.5), up = this.v[k]; n[g[k] = v === 0 || v === 6 ? (up ? 4 : 1) : v === 5 ? (up ? 3 : 2) : v === 17 || v === 8 ? 5 : (v >= 7 && v <= 16) || v === 20 || v === 21 ? 0 : 6]++; }
    const at = [0]; for (let k = 0; k < 6; k++) at.push(at[k] + n[k]); const use = [0, 1, 2, 3, 4, 5, 6].filter(k => n[k]), cuts = use.map(k => at[k]);
    if (use.length > 1) { const w = at.slice(), p2 = new Float64Array(p.length), s2 = new Float64Array(s.length), t2 = new Float64Array(t.length); for (let k = 0; k < T; k++) { const d = w[g[k]]++; for (let i = 0; i < 9; i++) p2[d * 9 + i] = p[k * 9 + i]; for (let i = 0; i < 12; i++) { s2[d * 12 + i] = s[k * 12 + i]; t2[d * 12 + i] = t[k * 12 + i]; } } p = p2; s = s2; t = t2; }
    const q = quads({ p, n: null, c: null, l: null }, [[s, 4], [t, 4]], null, cuts), P = pickP(p, q.src, o), A = { at: { position: [P, 3], aS: [pickF(s, 4, q.src), 4], aT: [pickF(t, 4, q.src), 4] }, idx: q.idx, o, box: sphere(P), fl: use.map((k, i) => [q.at[i], (q.at[i + 1] ?? q.idx.length) - q.at[i], k]) }; this.p = []; this.s = []; this.t = []; this.v = []; return A;
  }
  get tris() { return this.p.length / 9; }
}

/**
 * 조금씩 나눠 만드는 꼴(yield마다 쉴 수 있다). city.js가 구획을 여러 프레임에 걸쳐 만든다. mats = { V: 벽 재질, decal: 창 재질, far: 먼 건물 재질, sig: 신호등, wire: 전선 }
 * spec·height: 길 그물과 땅 높이(citygen.js). own(p): 가운데 점이 그 안에 드는 길·교차로·블록만 만든다.
 * terR: 땅 높이를 셈할 때 보는 거리. far: 건물을 덩어리로만(먼 구획). mats.sig: 있으면 신호등을 세운다(구획). mainV(k, m): 그 교차점에서 세로 길이 큰길인가
 */
export function* rawSteps({ seed = 11, mats, treeAtlas = null, props = null, spec, height, own, terR = 0, far = false, parks = 4, mainV = null, o = [0, 0] }) { // o: 구획 가운데(세계 x, z). 메시의 자리를 여기서 잰다
  const c = { far, seed, spec, mats, mainV }; // 구간들이 주고받는 것
  const net = buildNet(spec), rng = mulberry32(seed * 131 + 5), F = new Floor(), PT = new Floor(), B = spec.world ? new LBatch().graded() : new LBatch();
  const b = net.bounds, lights = [], colliders = [], segs = [];
  const fp = (f, s, a) => { if (f.mit) { const m = f.mit, u = 1 - Math.abs(s - f.s0) / m[2], v = 1 - Math.abs(s - f.s1) / m[2]; if (u > 0) s += a * m[0] * u; if (v > 0) s += a * m[1] * v; } return [f.o[0] + f.d[0] * s + f.n[0] * a, f.o[1] + f.d[1] * s + f.n[1] * a]; }; // mit: 조금 꺾인 점에서 빗긴 끝(roadnet.js)
  // 「땅 높이」(3단계, terrain.js): G = 그 자리 차도 면의 높이. 길·보도·연석은 꼭짓점마다 G를 따르고, 필지는 평평한 단이다(아래 「단」)
  // 구획이면 제 것만: 길 구간은 길 가운데, 교차로·모퉁이는 교차점, 블록은 넓이 중심이 구획 안에 있을 때
  const mid = e => [(e.a.p[0] + e.b.p[0]) / 2, (e.a.p[1] + e.b.p[1]) / 2], cen = r => { let x = 0, y = 0, a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length], k = p[0] * q[1] - q[0] * p[1]; a += k; x += (p[0] + q[0]) * k; y += (p[1] + q[1]) * k; } return [x / (3 * a), y / (3 * a)]; };
  const N = { ...net, segs: net.segs.filter(s => own(mid(s.e))), juncs: net.juncs.filter(j => own(j.nd.p)), walks: net.walks.filter(w => own(w.nd.p)), faces: net.faces.filter(f => own(f.nd.p)), voids: (net.voids || []).filter(r => own(cen(r))), medians: net.medians.filter(m => own(mid(m.e))), marks: net.marks.filter(m => own(m.o)), blocks: net.blocks.filter(bl => (spec.mine ? spec.mine(bl) : !bl.cut && own(bl.oc || cen(bl.ring)))) };
  yield 'net';
  const ter = makeTerrain(net, height, terR, spec.hfix), G = ter.road, Gp = (p, dh = 0) => G(p[0], p[1]) + dh;
  B.fn = G; // 여기서부터 길에 놓는 것(연석·분리대)은 꼭짓점마다 땅을 따라간다
  Object.assign(c, { N, fp, Gp, ter, F, B, G, PT, segs, colliders, lights, net });
  findEntries(c); // 지하철 출입구(roads/subentry.js)
  yield* roadSurface(c); // 길 바닥: 길 구간(차도·보도·연석, 계단길의 단), 교차로 차도, 모퉁이 보도, 중앙분리대, 건널목·정지선

  // ── 육교(footbridge.js, 2026-12-12): 4차로 길 중간. 계단이 서는 보도의 연석 쪽 띠에는 가로등·전봇대·가드파이프를 놓지 않는다 ──
  if (spec.world && spec.rails) c.spec = spec = { ...spec, rails: spec.rails.map(r => worldRail(r, G, spec.world)), yards: (spec.yards || []).map(r => worldRail(r, G, spec.world)) }; // 새 도시: 선로 높이를 땅에서 잰 높이로(roads/rail.js가 땅 높이를 더해 그린다)
  const eraB = spec.era || (() => 0), bridges = bridgeSites(N.segs, spec.bridges || [], G), inSt = stationMask(spec.world ? [...spec.rails, ...(spec.yards || [])] : null), inBr = (p, m = 0) => bridges.some(b => b.strip(p, m)) || inSt(p, m) || inSub(c.subE, p, m);
  for (const b of bridges) { drawBridge(B, b, G, eraB(b.ctr[0], b.ctr[1]) === 0); if (!far) { segs.push(...b.segs); colliders.push(...b.cols); } }
  // 「선로」(3-2a): 둑·고가 판 밑(선로 높이 0.6m 위, 가운데서 띠 반폭 + m 안)에는 가로등을 세우지 않는다(판을 뚫고 올라온다). 선로 점은 4m마다라 2m를 더 본다
  const RY9 = [...(spec.rails || []), ...(spec.yards || [])], inRail = (p, m = 0, top = 1e9) => RY9.some(r => r.pts.some(q => q[2] >= 0.6 && q[2] < top /* 이보다 높은 고가 밑에는 세운다(가로등) */ && Math.abs(q[0] - p[0]) < 10 + m && Math.abs(q[1] - p[1]) < 10 + m && Math.hypot(q[0] - p[0], q[1] - p[1]) < (r.half || BAND.half) + m + 2));
  Object.assign(c, { inBr, bridges, inRail });
  streetLamps(c); // 가로등(A·B 보도), 방범등(6m 길·골목), 전봇대
  const { poles } = c;

  // ── 건물(2단계): 블록 → 필지 → 건물(lots.js). 간판 그림은 블록 몇 개씩 묶어 한 장에 그린다 ──
  const out = { form: new LBatch(), win: new LBatch(), roof: new LBatch(), sign: new LBatch(), ...(spec.world && mats.lace ? { lace: new Lace() } : {}) }, FARB = new FarBatch();
  yield 'roads';
  // 「블록마다」(2026-12-26, 성능 점검 3-8, city/blocklod.js): 가까운 구획도 건물마다 먼 꼴을 한 벌 더 만들고, 블록이 바뀌는 자리(cut)를 적어 둔다. 화면은 100m쯤보다 먼 블록을 먼 꼴로 그린다
  const lod = !far && mats.lod && spec.world ? { box: [], cut: { form: [], win: [], lace: [], far: [] } } : null, marks = () => { for (const k in lod.cut) lod.cut[k].push((k === 'far' ? FARB : out[k]).p.length / 9); };
  const farLot = (b, gy, kit) => { FARB.dy = gy; return kit ? generateKit(b, { far: FARB }).look : farBuild(FARB, b); }; // 「먼 건물」(2026-12-16) city/farbuild.js
  const built = yield* blockSteps(N, seed, out, G, { parks, far: far ? farLot : null, konAt: spec.konAt || null, steep: spec.steep || null, shopStreet: spec.shopStreet || null, world: spec.world || null, under: underFly(spec.flys), poles: c.polePts || null, ...(lod ? { mark: bl => { marks(); const R = bl.ring, X = R.map(p => p[0]), Y = R.map(p => p[1]); lod.box.push([Math.min(...X) - 1.5, Math.max(...X) + 1.5, Math.min(...Y) - 1.5, Math.max(...Y) + 1.5]); }, lod: (b, gy, kit) => { FARB.dy = gy; FARB.nosign = true; if (kit) generateKit({ ...b }, { far: FARB, lod: true }); else farBuild(FARB, { ...b }); } } : {}) }); if (lod) marks(); // konAt: 「편의점 간격」 도시만(시험 맵은 예전 규칙)
  c.out = out; /* 역 앞면의 가게가 유리 너머 방을 쓴다(roads/station.js facade) */ FARB.dy = 0; if (far) built.ankos.length = 0; // 먼 구획: 뒷골목·공원은 만들지 않는다
  yield 'lots';
  lights.push(...built.lights); segs.push(...built.segs);
  // 강(2단계 3-1): 블록 둘레(강변 길 가·다리 옆)를 벽으로 막는다. 난간의 모양은 4단계.
  //   「강변 벽」(2026-12-15, 예오스: 강변 길·다리 보도를 끝까지 걷게, 물에는 못 들어가게) 벽은 둘레에서 물 쪽으로 WATER_WALL(m) 들어간 선. 나는 반지름 0.35m라 길 가 5cm 앞까지 간다
  // 「선로」(3-2a, 예오스: 보이지 않는 벽은 강변처럼 실제 가장자리에) 선로 통로 블록(선로 옆 길 사이)도 같은 벽. 건너는 길은 블록 사이라 그대로 지나간다
  //   새 도시의 강은 둘레를 막지 않는다(2026-12-27, 예오스: 강변으로 내려갈 길은 없음?): 물가·턱·다리 옆만 lots/river.js 가 막고, 강변의 높이는 칸(lots/groundfn.js bankFn)에서 나온다
  for (const bl of N.blocks) if ((bl.land === 'water' && !(spec && spec.world)) || bl.land === 'rail') { const r = insetRing(bl.ring, WATER_WALL), LP9 = (bl.parts || []).filter(z => z.block).map(z => z.poly); for (let q = 0; q < r.length; q++) { const a = r[q], z = r[(q + 1) % r.length]; if (!LP9.length) { segs.push([a, z]); continue; } /* 강가의 건물 띠(뒤가 강인 필지) 앞에는 벽이 없다(2026-12-25, 검사 도구가 찾음: 그 가게들과 주차장 앞에 보이지 않는 벽이 있었다) */ const L = Math.hypot(z[0] - a[0], z[1] - a[1]), n = Math.max(1, Math.round(L / 2)), at = t => [a[0] + ((z[0] - a[0]) * t) / n, a[1] + ((z[1] - a[1]) * t) / n]; let s0 = -1; for (let k = 0; k <= n; k++) { const free = k < n && LP9.some(P => pointInRing(at(k + 0.5), P)); if (!free && s0 < 0 && k < n) s0 = k; if ((free || k === n) && s0 >= 0) { segs.push([at(s0), at(k)]); s0 = -1; } } } }
  Object.assign(c, { built, lace: out.lace });
  if (spec.world) slidePoles(c); // 문 앞에 선 전봇대를 비킨다
  overheadWires(c); // 전선: 전봇대끼리 잇는 선과 건물로 들어가는 인입선
  const { wp, drops } = c;
  yield* terraces(c); drawCaps(c); // 보도 없는 길의 경계석(lots/mouths.js: 어귀에서 낮춘다). 단: 필지·골목가 칸의 평평한 단과 블록 밑판, 문 앞 계단·경사로
  const { blk, flights, fs } = c;
  yards(c); // 건물 옆 남는 땅의 차와 나무(lots/yard.js). 담보다 먼저: 담이 차 드나드는 자리를 비운다(2026-12-24)
  houseWalls(c); // 집 담: 오래된 동네 주택의 낮은 블록담
  const { hw } = c;
  edgeLayer(c); // 필지의 경계: 경계 블록·블록담(lots/edges.js). 새 도시만
  anko(c); // 블록 안쪽(안코): 뒷골목 바닥, 자판기 줄, 자전거 주차장, 공원, 뒷골목 방범등
  arcades(c); // 가게 거리의 지붕·아치·등(roads/arcade.js)
  squares(c); // 역 앞 광장과 역 건물(lots/square.js)
  underRail(c, out); // 고가 밑: 주차장·자전거·창고·가게(roads/underrail.js)
  const { vend, spots } = c;
  yield 'anko';
  signals(c); // 신호등: 큰 교차로의 A·B 갈래마다 하나
  const { SG, sigNodes } = c;
  c.busGaps = entryGaps(c); busStops(c); // 버스 정류장(roads/goods.js): 울타리와 가로수보다 먼저
  c.holdWalks = !far && !!(spec && spec.world); driveways(c); // 보도를 건너 차가 드나드는 자리(lots/driveway.js): 가드파이프보다 먼저
  guards(c); // 가드파이프·횡단방지책·볼라드, 계단길의 난간과 차막이
  if (spec && spec.world) { streetTrees(c); if (c.holdWalks) drawWalks(c); /* 보도 바닥: 차 드나드는 자리와 가로수 화단을 뺀다 */ roadSigns(c); roadLetters(c); streetGoods(c); blockPlates(c); /* 街区表示板(roads/townplates.js) */ drawEntries(c); } // 가로수·표지판·노면 글자(새 도시)
  flyovers(c); // 교차로를 넘는 고가차도(roads/flyover.js)
  const nRail = railBody(c); // 선로(3-2a): 자갈 띠·둑·다리 판·고가 기둥(roads/rail.js). 자리를 알아볼 만큼만
  const { nFence, nBol, bolN, nStairSt, nStairStep } = c;
  const parts = { furn: ['V', B.pack(o, { cells: !!spec.world && !!mats.lod })] }, sheets = []; yield 'meshes'; // parts: 이름 → [재질 이름, 담은 자료(city/pack.js)]. 메시는 city/finish.js가 만든다
  if (c.catWire) for (const v of c.catWire) wp.push(v); // 전차선(roads/rail.js)
  let roomStats = { found: 0, missed: 0 };
  if (far) parts.far = ['far', FARB.pack(o)]; else { // 가게·편의점 유리 너머의 방(buildings/rooms.js): 그 유리만 따로 담는다(glassV·glassW)
    const R = roomsOf([out.form, out.win], lights); roomStats = { found: R.found, missed: R.missed }; yield 'rooms'; const A = out.form.pack(o, { room: R.rooms[0], cuts: lod?.cut.form }); parts.form = ['V', A]; if (A.glass) parts.glassV = ['V', A.glass]; yield 'meshes'; const D = out.win.pack(o, { room: R.rooms[1], cuts: lod?.cut.win }); parts.win = ['decal', D]; if (D.glass) parts.glassW = ['decal', D.glass]; yield 'meshes'; parts.roof = ['V', out.roof.pack(o)]; parts.sign = ['V', out.sign.pack(o)]; if (out.lace && out.lace.p.length) parts.lace = ['lace', out.lace.pack(o, { cuts: lod?.cut.lace })]; if (lod && FARB.p.length) parts.lod = ['lod', FARB.pack(o, { cuts: lod.cut.far, lod: true })]; }
  if (SG.tris) parts.sig = ['sig', SG.pack(o)];
  if (c.KIT && c.KIT.P.length) parts.kit = ['kit', c.KIT.pack(o)]; // 신호등·표지판(새 도시)
  yield 'meshes';
  const wire = mats.wire && wp.length ? wireData(new Float32Array(wp)) : null;
  // 도시가 같이 쓰는 그림 한 장에서 오려 붙이는 글 판들: 「빈 땅」의 간판(lots/parksigns.js), 길가 물건(roads/goodsigns.js), 가게 거리·시설(SignSheet), 역(roads/stationsigns.js)
  if (!far) { for (const [k, q] of [['psign', c.parkSigns], ['gsign', c.goodSigns]]) if (q && q.p.length) sheets.push([k, q.data(o)]); for (const [k, M] of [['shp', c.shopSigns], ['stn', c.stSigns]]) { let i = 0; for (const q of M ? M.values() : []) if (q.p.length) sheets.push([k + i++, q.data(o)]); } }
  // 나무: 공원의 자리마다. 키 7.5~10.5m
  // 「안코 소품」(2026-12-11, 예오스: 소품을 채운다) spots의 자전거 거치대·긴 의자·미끄럼틀·그네 자리에 props.js의 모양을 놓는다.
  // 부딪히는 범위는 Claude가 정했다: 의자·미끄럼틀·자전거 줄은 네모, 그네는 들보 양끝 기둥 자리만(가운데는 지나갈 수 있다).
  const PS = new PropSet(); let nProp = 0;
  if (c.P90) { const add = PS.add.bind(PS); PS.add = (n, x, y, yaw, s, h) => (/^bike_\d/.test(n) ? void (c.rackBikes ||= []).push([x, y, yaw, h]) : add(n, x, y, yaw, s, h)); } // 거치대의 자전거는 새 모델로(lots/front.js)
  if (props) for (const sp of spots) {
    if (!placeSpot(PS, sp, sp.h ?? CURB_H)) continue;
    nProp++;
    const [x, y] = sp.at, d = sp.dir, pt = (a, c) => [x + d[0] * a - d[1] * c, y + d[1] * a + d[0] * c];
    const boxSeg = (ha, hc) => { const q = [pt(-ha, -hc), pt(ha, -hc), pt(ha, hc), pt(-ha, hc)]; for (let i = 0; i < 4; i++) segs.push([q[i], q[(i + 1) % 4]]); };
    if (sp.kind === 'bench') boxSeg(0.9, 0.22); else if (sp.kind === 'slide') boxSeg(2.3, 0.33); else if (sp.kind === 'bikerack') boxSeg(sp.len / 2, 0.95);
    else for (const a of [-1.3, 1.3]) colliders.push([...pt(a, 0), 0.3]);
  }
  const trees = !far && treeAtlas ? spots.filter(sp => sp.kind === 'tree').map(sp => ({ at: sp.at, y0: (sp.h ?? CURB_H) - 0.05, h: 8.6 * sp.s, rot: sp.rot })) : [];
  for (const t of trees) colliders.push([t.at[0], t.at[1], 0.28]);
  // 간판 그림: 블록 몇 개씩 묶어 한 장(그리기는 city/finish.js)
  const groups = [[]]; let bk = -1;
  for (const d of far ? [] : built.signs) { if (d.bk !== bk && groups[groups.length - 1].length >= 60) groups.push([]); bk = d.bk; groups[groups.length - 1].push(d); }
  yield 'props';
  yield* groundFns(c); // 발밑 높이: 길·보도·단·골목의 높이를 주는 함수와, 단 끝의 턱을 막는 벽
  const { nStep } = c;
  { const M = stalls(c); if (M) { const m9 = { cells: !!mats.lod }; if (M.B.p.length) parts.mk = ['V', M.B.pack(o, m9)]; if (M.X.p.length) parts.mkx = ['lace', M.X.pack(o, m9)]; yield 'stalls'; } } // 시장 거리의 좌판·파라솔·깃발 줄(lots/stalls.js, 2026-12-29)
  wallGear(c); // 벽의 설비: 전기·가스 계량기, 환풍기 덮개(lots/gear.js). 새 도시만
  frontLife(c); // 집·아파트·가게 앞 자전거와 화분(lots/front.js). 새 도시만
  const lamps = lights.filter(l => l.kind === 'lamp' || l.kind === 'bohan');
  const stats = { 길: net.real.length, 교차로: [...net.nodes.values()].filter(n => n.real >= 3).length, 블록: net.blocks.length, ...built.stats, 간판: built.signs.length, 간판그림: groups.filter(g => g.length).length, 자판기: vend.count, 나무: trees.length, 가로등: lamps.length, 전봇대: poles.length, 인입선: drops, 울타리m: Math.round(nFence), 볼라드: nBol, 볼라드자리: bolN, 바닥삼각형: F.tris + PT.tris };
  if (c.stallStat) stats.시장 = c.stallStat; if (c.gearStat) stats.벽설비 = c.gearStat; if (c.lifeStat) stats.내놓은것 = c.lifeStat; if (c.schoolStat) stats.학교 = c.schoolStat; if (c.siteStat) stats.부지건물 = c.siteStat; if (c.goodStat) stats.길가물건 = c.goodStat; if (c.underStat) stats.고가밑 = c.underStat; if (c.edgeStat) stats.경계 = c.edgeStat; if (c.driveStat) stats.드나듦 = c.driveStat; if (c.mouths && c.mouths.length) stats.어귀 = c.mouths.length; if (c.signStat) stats.표지판 = c.signStat; if (c.letterStat) stats.노면글자 = c.letterStat; if (c.treeStat) stats.가로수 = c.treeStat; stats.계단길 = nStairSt; stats.계단길단 = nStairStep; stats.육교 = bridges.length; stats.선로토막 = nRail; stats.집담 = hw.담; stats.집담m = Math.round(hw.담m); stats.소품 = nProp; stats.높이 = [ter.min, ter.max]; stats.경사 = ter.grades; stats.단턱 = nStep; stats.문앞 = fs; stats.코인파킹자판기 = c.openStats.코인파킹자판기; stats.주차칸 = c.openStats.주차칸; stats.세워둔차 = c.openStats.세워둔차; stats.売地 = c.openStats.売地; stats.코인파킹칸 = c.openStats.코인파킹칸; stats.코인파킹등 = c.openStats.코인파킹등; stats.계단깃대 = c.poles.filter(po => po.n).length; stats.단마감 = { ...c.rws, 옹벽m: Math.round(c.rws.옹벽m), 높은담: hw.높은담, 난간: hw.난간, 난간m: Math.round(hw.난간m) }; stats.밑판내림 = +Math.max(...[...blk.values()].map(e => e.drop)).toFixed(2);
  drape(PT, F, c.roadX); // 칠을 진짜 길바닥에 맞춰 붙인다(roads/drape.js)
  entryTactile(c); if (c.tactile) { const PW = new Floor(); c.tactile.draw(PW, Gp, CURB_H); drape(PW, F, [], 1); for (let k = PW.p.length / 9; k--; ) F.v.push(0); for (const k of ['p', 's', 't']) for (const q of PW[k]) F[k].push(q); } // 횡단보도 앞·모퉁이의 점자 블록(roads/tactile.js). 보도 판 뒤에 담아야 멀리서도 위에 그려진다(Floor.pack)
  // 기운 앞마당·어귀에 세워 둔 차는 바닥을 따라 기운다(2026-12-27): 바퀴 넷 자리의 높이로 앞뒤(p)와 좌우(q)의 기울기를. 딴 바닥(건물 안, 옥상)에 선 차는 그대로
  const lean = q => { if (!c.groundAt || !(spec && spec.world)) return null; const u = [Math.cos(q.h), Math.sin(q.h)], n = [-u[1], u[0]], g = (a, b) => c.groundAt(q.x + u[0] * a + n[0] * b, q.y + u[1] * a + n[1] * b); if (Math.abs(g(0, 0) - q.z) > 0.12) return null; const [fl, fr, bl, br] = [g(1.3, 0.72), g(1.3, -0.72), g(-1.3, 0.72), g(-1.3, -0.72)], hi = Math.max(fl, fr, bl, br), lo = Math.min(fl, fr, bl, br); return hi - lo < 0.015 || hi - lo > 0.7 ? null : { z: (fl + fr + bl + br) / 4, p: Math.atan((fl + fr - bl - br) / 5.2), q: Math.atan((fl + bl - fr - br) / 2.88) }; };
  const parked = (c.parked || []).map(q => { const { l, ...r } = q, t = far ? null : lean(q); return t ? { ...r, ...t } : r; }), doors = built.doors.map(d => ({ kind: d.kind, p0: d.p0, p1: d.p1, q0: d.q0, q1: d.q1, n: d.n }));
  yield 'end0'; const floorA = F.pack(o, !!spec.world && !far), paintA = PT.pack(o); yield 'floor';
  const routes = far ? [] : routesOf({ net, N, doors, lights, bridges, blockGround: c.blockGround, roadGround: c.roadGround }); // 행인 길(people/citypeople.js)
  const gr = !far && spec.world && mats.grime ? grime(parts, built.bs, o, c.siteB) : null; if (gr) yield 'grime'; // 「때」: 다 담은 벽의 네모를 읽는다(city/grime.js)
  globalThis.CDBG?.(c); // 화면 없는 검사 도구가 만드는 동안의 자료를 들여다보는 자리(보통은 비어 있다)
  return { seed, far, o, lod: lod && parts.lod ? lod.box : null, net, N, built, doors, ter: ter.data, gnd: c.gnd, floors: (c.floors || []).map(bare), sites: spec.bridges || [], parts, wire, sheets, vend: vend.data(), props: far ? null : PS.items, trees, signs: groups.filter(g => g.length), floorA, paintA, routes, lights, colliders, segs, parked, covers: c.covers || [], shade: far ? null : shadeOf(built.bs), snd: far || !spec.world ? null : { at: [...(c.sndAt || []), ...grassOf(built.lots)] }, fill: far || !spec.world ? null : fillOf(built.bs, c.fills, o), wallE: far || !spec.world ? null : wallsOf(built.bs, o), grime: gr && gr.idx.length ? gr : null, trk: c.trk || [], xings: c.xings || [], waits: c.waits || [], browse: c.browse || [], wideDoors: c.wideDoors || [], bus: c.busAt || [], water: N.blocks.some(b => b.land === 'water'), stats, p90: c.P90, roomStats, flights, spots, sigNodes, ...(mats.wire ? {} : { wp }) }; // wp: 전선(화면 없는 검사 tools/citycheck.mjs만 본다)
}
/** 「그늘의 빛」의 속 채우기(fx/shade.js fillMesh): 건물 바닥의 세모들(구획의 원점 o에서 잰 x·z, 높이는 땅 밑 20m). bs 건물, more [둘레, 땅 높이] */
function fillOf(bs, more, o) { const T = []; for (const [R, g] of [...(bs || []).filter(b => b.ring && (b.h || 0) > 1.5).map(b => [b.ring, b.lot?.gy || 0]), ...(more || [])]) { if (R.length < 3) continue; for (const f of THREE.ShapeUtils.triangulateShape(R.map(p => new THREE.Vector2(p[0], p[1])), [])) for (const i of f) T.push(R[i][0] - o[0], g - 20, -R[i][1] - o[1]); } return new Float32Array(T); }
/** 창에 비치는 벽(fx/shade.js wallMesh): 건물 둘레의 변마다 [x0, z0, x1, z1(구획의 원점 o에서), 벽 꼭대기의 높이, 벽 색 셋]. 밖이 늘 (-dz, dx) 쪽이 되게 돈다 */
function wallsOf(bs, o) { const T = []; for (const b of bs || []) { if (!b.ring || b.ring.length < 3 || (b.h || 0) < 2) continue; let A = 0; const n = b.ring.length, L = b.st?.look || {}, c = L.rgb || (L.wall ? lin(L.wall) : [0.3, 0.29, 0.27]), y = (b.lot?.gy || 0) + b.h; for (let i = 0; i < n; i++) { const p = b.ring[i], q = b.ring[(i + 1) % n]; A += p[0] * q[1] - q[0] * p[1]; } for (let i = 0; i < n; i++) { let p = b.ring[i], q = b.ring[(i + 1) % n]; if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.3) continue; if (A < 0) [p, q] = [q, p]; T.push(p[0] - o[0], -p[1] - o[1], q[0] - o[0], -q[1] - o[1], y, c[0], c[1], c[2]); } } return new Float32Array(T); }
/** 풀이 있는 땅(sound90.js의 풀벌레와 쓰르라미): ['wood' 공원·절·신사 | 'grass' 빈터·밭, x, y, 반지름] */
function grassOf(L) { const o = []; for (const l of L || []) { const k = l.open === 'site' ? (!l.use || l.use.k === 'shrine' || l.use.k === 'temple' ? 'wood' : '') : l.open === 'vacant' || l.open === 'farm' ? 'grass' : '', P = k && (l.gpoly || l.poly); if (!P || P.length < 3) continue; let a = 0, x = 0, y = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], c = p[0] * q[1] - q[0] * p[1]; a += c; x += (p[0] + q[0]) * c; y += (p[1] + q[1]) * c; } if (Math.abs(a) > 120) o.push([k, x / (3 * a), y / (3 * a), Math.sqrt(Math.abs(a) / 6.2832)]); } return o; }
/** 가로등 빛을 막는 건물 바닥 둘레의 토막들 [x0, y0, x1, y1, …](fx/acclight.js skyline) */
function shadeOf(bs) { const o = []; for (const b of bs || []) if ((b.h || 0) > 3.2 && b.ring) for (let i = 0, m = b.ring.length; i < m; i++) { const p = b.ring[i], q = b.ring[(i + 1) % m]; o.push(p[0], p[1], q[0], q[1]); } return new Float32Array(o); }
/** 계산과 마무리를 한 줄에서 다 한다(일꾼 없이 도는 화면, 화면 없는 시험) */
export function* netSteps(opt) { const raw = yield* rawSteps(opt), d = yield* finishSteps(raw, opt); return Object.assign(d, { built: raw.built, spots: raw.spots, flights: raw.flights, sigNodes: raw.sigNodes, floorA: raw.floorA, paintA: raw.paintA, ...(raw.wp ? { wp: raw.wp } : {}) }); }
/** 일꾼(web worker)이 보내는 꼴: 함수가 든 것과 화면이 안 쓰는 것을 뺀다. bufs: 베끼지 않고 건네는 배열들 */
export function wireForm(raw) {
  const { net, N, built, spots, flights, sigNodes, wp, ...r } = raw, { spec, at, ...n } = net; r.net = { ...n, spec: { world: !!spec.world } }; r.N = { segs: N.segs, blocks: N.blocks };
  const bufs = buffersOf([r.parts, r.wire, r.sheets, r.vend, r.floorA, r.paintA]); if (r.shade) bufs.add(r.shade.buffer); if (r.fill) bufs.add(r.fill.buffer); if (r.wallE) bufs.add(r.wallE.buffer); if (r.grime) for (const k of ['pos', 'nor', 'a', 'k', 'idx']) bufs.add(r.grime[k].buffer); for (const R of r.routes) for (const k of ['X', 'Y', 'TX', 'TY', 'HY']) if (R[k]) bufs.add(R[k].buffer); return { r, bufs: [...bufs] };
}
