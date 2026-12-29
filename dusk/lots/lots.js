// 필지와 건물(도로망 2단계, 2026-12-11): 블록 다각형을 필지로 나누고, 필지마다 rules.js로 건물을 세운다.
// 근거는 `조사_도시구획.md` 2·4절. 나누는 방식과 수치는 전부 Claude가 정했다(예오스가 정한 값 아님).
//
// 나누는 방식: 블록의 변(길에 면한 변)마다 그 길을 보는 한 줄을 낸다. 필지 옆선은 면한 길에 직각이다.
//   - 줄의 깊이는 길의 등급으로 정한다. 블록이 얇아서 마주 보는 줄이 겹치면 깊이를 같이 줄인다.
//   - 모퉁이 필지는 두 줄이 만나는 자리의 연 모양(두 길에 직각인 옆선 두 개가 안쪽에서 만난다)이고, 블록에서 깎인 모퉁이(隅切り)를 그대로 갖는다.
//     교차각이 직각이 아니면 건물도 그 각을 따른다(68도면 뾰족한 모퉁이, 112도면 벌어진 모퉁이).
//   - 그래서 모퉁이가 아닌 필지는 전부 네모다. 비스듬한 길에 면한 필지는 그 길에 맞춰 통째로 돌아간 네모다.
//   - 줄 안쪽에 남는 블록 가운데는 뒷골목(안코)이거나, 둘레 필지가 뒷마당으로 가져가거나, 깃대 필지가 선다(아래 「필지 가」).
// 「필지 가」(2026-12-13, 예오스: 띠는 두고 흩뜨린다. 조사/2026-12-13_필지나누기_대로폭.md): 폭은 긴 꼬리로 뽑고(LOTW), 이웃 2~3필지를 합친 큰 필지를 섞고,
//   등을 맞댄 두 줄은 필지 짝마다 뒷선을 달리하고(pairCut), 건물 깊이도 필지마다 뽑고(lot.bd), 안쪽이 8.5~16m 남는 블록에는 깃대 필지를 세운다(planFlags). 전부 네모다.
// 건물: 등급이 용도지역 노릇을 한다(A·B 상업, C·D 주거). 유형·층수·길에서 물러나는 거리를 등급으로 고르고,
//   층수는 도로 사선 제한으로 자른다(잡거빌딩·오피스만 2층까지 더 올리고 그만큼 위층 앞면을 물린다. rules.js의 b.slant).
import { mulberry32, ringArea, pointInRing } from '../../src/util.js';
import { fitPlane } from '../city/terrain.js'; import { CURB_H } from '../roads/roadnet.js';
import { footRing, fillOf, FOOT, thin } from './foot.js'; import { wings, thickOf } from './wings.js';
import { BODY, bare, reachOf, bodies } from './body.js'; import { mbr } from './parcels.js';
import { makeBuilding, makeBuildingPoly, generate as generateOld } from '../buildings/rules.js';
import { generate as generateNew } from '../buildings/rules2.js';
// 「건물 생성 2」(2026-12-13): 코덱스 숙제 12·13의 새 생성기(buildings/rules2.js)가 기본. 숙제 12는 거리에서 문제가 있어 되돌렸다가 숙제 13에서 고쳐 합쳤다(예오스).
// 예전 생성기는 주소 ?bldg=old, 또는 페이지가 미리 window.__BLDG = 'old'를 정하면 쓴다. 화면 없는 시험도 새것.
const generate = (globalThis.__BLDG || (globalThis.location && new URLSearchParams(globalThis.location.search).get('bldg'))) === 'old' ? generateOld : generateNew;
import { generateKit } from '../buildings/kit/build.js'; // 「새 건물」(2026-12-23) 새 도시만. 주소 ?bldg=rules2면 전의 생성기
const KIT_ON = (globalThis.__BLDG || (globalThis.location && new URLSearchParams(globalThis.location.search).get('bldg'))) !== 'rules2';
import { buildBar } from '../buildings/yokocho.js';
import { planPark } from './bigpark.js'; import { fitWhole } from '../city/world/whole.js'; import { inner as innerPt } from './parcels.js';
import { worldBlockLots } from './worldlots.js'; // 「새 뼈대」(2026-12-22) 네모가 아닌 블록의 필지

const DEPTH = { A: 20, B: 16, C: 12.5, D: 10 };                              // 줄의 깊이(m)
// 「필지 가」 필지 폭(m): 등급마다 가운데값 med에 로그 정규(sig)로 흩뜨린다. merge만큼은 2~3필지를 합친 큰 필지(merge3: 그 가운데 셋을 합친 몫). 수치는 Claude가 정했다.
// 목표(예오스): 건물 폭 10~90%가 4.8~20.8m(관내 실측), 변동계수 0.6 이상. 재는 도구는 대지 데이터/_tools/lot_gen_stats.mjs
export const LOTW = { med: { A: 13, B: 8, C: 9.3, D: 7.6 }, sig: 0.6, min: { A: 4.6, B: 4.4, C: 5.4, D: 5.2 }, max: 32, merge: 0.34, merge3: 0.45 };
// 뒷선: 등을 맞댄 두 줄에서 필지 짝마다 뒷선을 ±dv까지 옮긴다(필지 깊이는 keep 밑으로 내려가지 않는다)
export const BACK = { dv: 4.5, keep: 8 };
// 건물 깊이(m): 유형마다 가운데값(주택은 7~12 고르게). 필지가 얕으면 필지에 맞춘다
const BDEPTH = { zakkyo: 13, office: 16, mansion: 14, low: 13 };
// 깃대 필지(旗竿地): 등을 맞댄 두 줄 사이 안쪽 땅이 gap[0]~gap[1]m 남는 블록의 p만큼. 안쪽 땅을 폭 w의 네모로 나눠 집을 세우고, 앞줄 필지 사이로 폭 pole의 통로(깃대)를 길까지 낸다(접도 2m 이상)
export const FLAG = { gap: [8.5, 16], p: 0.72, w: [6.5, 16], med: 9.5, sig: 0.35, pole: [2.0, 2.5] };
const FLAG_ENTRY = [0, 2]; // 깃대가 필지의 u0 쪽 끝이면 현관 자리 0, u1 쪽 끝이면 2(buildings/rules2-base.js houseEntry의 side)
export const HOUSE_W = 11.5; // 집 한 채의 가장 큰 폭(m)
const BIGW = 16, NARROW = 6;
// 「빈 땅」(2026-12-13 밤, 예오스: 빈터·주차장 손보기. 근거는 조사/2026-12-13_코인파킹_빈터.md). 전에는 큰 필지(16m 이상)의 11%였다(「정리」).
//   빈 땅은 보통 필지(앞 폭 w: 6~12m, 네모, 깃대 아님)의 p만큼에서 고른다. 큰 필지는 다시 건물이다. 앞 땅이 flat(m) 넘게 기운 필지는 뺀다(차가 못 들어간다).
//   종류는 셋: 월극 주차장 monthly, 코인파킹 coin, 빈터 vacant. 비율(예오스 제안 50·30·20)을 자리에 따라 기울인다: 주거 골목(보도 없는 길의 집·맨션 필지)은 res, 상점가·큰길(보도 있는 길이나 가게 필지)은 shop.
//   10칸 넘는 코인파킹은 A·B 큰길가의 큰 필지에서만 big만큼 드물게. 건물이 안 들어가는 필지(남는 땅)는 전과 같이 빈터다.
//   p·res·shop·big은 Claude가 정했다(res·shop은 도시 전체가 50·30·20 언저리가 되게 맞춘 값)
export const OPEN_NAME = { monthly: '월극', coin: '코인파킹', vacant: '빈터', farm: '밭', work: '공사장', lane: '사도', yard: '뒤뜰', site: '큰터', bit: '자투리' }; // farm부터는 새 도시만(worldlots.js)
// 「빈 땅」 주차 칸 배치(Claude가 정했다). 칸 sw × sd(m), 통로 aisle, 한 곳에 칸 max까지(큰길가 큰 코인파킹은 끝없음). 필지 좌표 u = 앞 변을 따라(0~폭), v = 안쪽 깊이(0 = 앞 변)
//   front: 길을 보고 나란한 한 줄(얕거나 좁은 땅). 차는 길로 머리를 두고 뒤로 넣는다. 월극의 좁고 깊은 땅은 앞뒤 두 줄(縦列: 계약자끼리 나눠 쓴다). 코인파킹은 한 줄
//   side: 한쪽에 통로, 다른 쪽에 깊이를 따라 한 줄(폭 sd + aisle 이상, 깊이 side 이상). both: 통로 양쪽 두 줄(큰길가 큰 코인파킹)
//   설비 자리(eq: 앞 변을 따라 바깥 끝 outer → 안쪽 끝 inner): 코인파킹은 정산기(안쪽 끝), 둘 다 자판기(1~3대, 바깥 끝부터). front는 한쪽 끝 남는 폭, side·both는 앞쪽 첫 칸 자리(그 칸은 비운다)
export const PARKL = { sw: 2.5, sd: 5.0, wide: 5.0 /* 넓은 주차장의 통로 */, aisle: 3.5, side: 10.5, max: 8, tandem: 11, edge: 0.3, v0: 0.6, pay: 0.65, vend: 1.15 };
export function parkLayout(lot, kind) {
  const P = PARKL, w = lot.u1 - lot.u0, D = lot.D, r = lot.openRoll || [0, 0, 0.5, 0.5], mir = r[2] < 0.5, coin = kind === 'coin';
  const out = { kind, w, D, mir, stalls: [], eq: null, lay: 'front', n: 0, rows: 1 };
  const U = u => (mir ? w - u : u); // 좌우를 뒤집은 배치(정산기·통로가 어느 쪽인지 고르게)
  if (lot.want && !coin && w >= 2 * (P.sd + P.edge) + P.wide && D >= P.side) { // 넓은 월극 주차장(2026-12-28, 둘러보다 찾음: 1,060㎡에 한 줄 여덟 칸뿐이라 넷에 셋이 빈 아스팔트였다): 양쪽 끝에 한 줄씩, 그 사이에 통로와 등을 맞댄 두 줄을 되풀이한다. 새 도시만
    out.lay = 'both'; const n = Math.min(60, Math.floor((D - P.v0 - 0.4) / P.sw)), free = w - 2 * (P.edge + P.sd), m = Math.floor((free - P.wide) / (2 * P.sd + P.wide)), one = !m && free >= 2 * P.wide + P.sd ? 1 : 0, a9 = (free - m * 2 * P.sd - one * P.sd) / (m + one + 1); out.n = n;
    for (let k = 1; k < n; k++) for (const [u, sg] of [[P.edge + P.sd / 2, 1], [w - P.edge - P.sd / 2, -1]]) out.stalls.push({ u: U(u), v: P.v0 + P.sw * (k + 0.5), d: [mir ? -sg : sg, 0] });
    for (let j = 0; j < m + one; j++) for (const [h, sg] of one ? [[0.5, 1]] : [[0.5, -1], [1.5, 1]]) for (let k = 3; k < n - 1; k++) out.stalls.push({ u: U(P.edge + P.sd + a9 * (j + 1) + 2 * P.sd * j + P.sd * h), v: P.v0 + P.sw * (k + 0.5), d: [mir ? -sg : sg, 0], mid: true }); // 앞 7.5m는 옆 통로로 넘어가는 자리
    out.eq = { outer: U(P.edge), inner: U(P.edge + P.sd) };
  } else if (lot.bigPark && w >= 2 * P.sd + P.aisle) { // both
    out.lay = 'both'; const n = Math.floor((D - P.v0 - 0.4) / P.sw); out.n = n;
    for (let k = 1; k < n; k++) for (const [u, sg] of [[P.edge + P.sd / 2, 1], [w - P.edge - P.sd / 2, -1]]) out.stalls.push({ u: U(u), v: P.v0 + P.sw * (k + 0.5), d: [mir ? -sg : sg, 0] });
    out.eq = { outer: U(P.edge), inner: U(P.edge + P.sd) };
  } else if (w >= P.sd + P.aisle + 0.5 && D >= P.side) { // side
    out.lay = 'side'; const n = Math.min(P.max + 1, Math.floor((D - P.v0 - 0.4) / P.sw)); out.n = n;
    for (let k = 1; k < n; k++) out.stalls.push({ u: U(P.edge + P.sd / 2), v: P.v0 + P.sw * (k + 0.5), d: [mir ? -1 : 1, 0] });
    out.eq = { outer: U(P.edge), inner: U(P.edge + P.sd) };
  } else { // front
    let n = Math.min(P.max, Math.floor((w - 2 * P.edge) / P.sw)); const need = coin ? P.pay : 0;
    while (n > 2 && w - 2 * P.edge - n * P.sw < need) n--;
    out.n = n; out.rows = !coin && D >= P.tandem + 0.4 ? 2 : 1;
    for (let row = 0; row < out.rows; row++) for (let k = 0; k < n; k++) out.stalls.push({ u: U(P.edge + P.sw * (k + 0.5)), v: P.sd / 2 + 0.3 + row * (P.sd + 0.4), d: [0, -1], col: k + 1, front: out.rows > 1 && row === 0 }); // front: 縦列의 앞줄(뒷줄 차가 지나가는 자리라 차 멈춤·번호판이 없다)
    const e0 = P.edge + n * P.sw; if (w - P.edge - e0 > 0.4) out.eq = { outer: U(w - P.edge), inner: U(e0) };
  }
  out.cap = out.stalls.length;
  return out;
}
export const OPEN = { w: [6, 12], p: 0.04, flat: 0.35, res: [0.64, 0.16, 0.2], shop: [0.32, 0.5, 0.18], big: 0.05 };
// 「급경사 주거」(4단계, 2026-12-13, 예오스: 땅 경사가 급할수록 주거 비중을 올린다. 상권은 평지·큰길에 남긴다)
// 보도 없는 길의 필지에서, 그 자리 땅 경사가 g0를 넘으면 가게가 나는 유형(잡거·저층 상가·사무소)을 집으로 바꾼다: g0에서 0%, g1부터 전부. 큰 필지는 맨션. 보도 있는 길(큰길)은 그대로다.
// 급경사 구역에서 상점가로 고른 길(citygen.js shopStreet, 지금은 꺼 둠)에 면한 필지는 이 규칙에서 빠진다. 수치는 Claude가 정했다
// 급경사 구역 안(citygen.js steep)에서는 경사와 상관없이 zone × (구역 세기)만큼 더 바꾼다(구역 전체가 주거지로 읽히게).
// split: 앞 변을 따라 땅이 split(m) 넘게 오르내리는 필지는 그만큼 나눠 계단식으로 앉힌다(필지 안 단 나누기. 나눈 폭이 그 등급의 가장 좁은 필지보다 좁아지면 덜 나눈다)
export const RES = { g0: 0.05, g1: 0.11, zone: 0.75, split: 1.5 }; // 큰 필지·좁은 필지로 보는 폭: 유형을 폭에 맞춘다
const BIG = { A: [['office', 0.5], ['mansion', 0.35], ['zakkyo', 0.15]], B: [['mansion', 0.4], ['office', 0.25], ['low', 0.2], ['zakkyo', 0.15]], C: [['mansion', 0.65], ['low', 0.25], ['zakkyo', 0.1]], D: [['mansion', 0.6], ['low', 0.2], ['zakkyo', 0.2]] };
const SLIM = { A: [['zakkyo', 0.8], ['office', 0.2]], B: [['zakkyo', 0.85], ['office', 0.15]], C: [['house', 0.75], ['zakkyo', 0.25]], D: [['house', 0.8], ['zakkyo', 0.2]] };
const gauss = rng => Math.sqrt(-2 * Math.log(1 - rng() * 0.999999)) * Math.cos(2 * Math.PI * rng());
const logn = (rng, med, sig, lo, hi) => Math.min(hi, Math.max(lo, med * Math.exp(sig * gauss(rng))));
const drawW = (rng, cls) => { const one = () => logn(rng, LOTW.med[cls], LOTW.sig, LOTW.min[cls], LOTW.max); let w = one(); if (rng() < LOTW.merge) { w += one(); if (rng() < LOTW.merge3) w += one(); } return Math.min(w, LOTW.max); };
/** s0~s1을 그 등급의 폭으로 자른다. 끝에 한 필지가 안 되는 토막이 남으면 마지막 필지에 붙인다 */
const splitRun = (rng, cls, s0, s1) => { const out = [], mn = LOTW.min[cls]; if (s1 - s0 < Math.min(4.5, mn)) return out; for (let s = s0; s1 - s > 1e-6;) { let w = drawW(rng, cls); if (s1 - s - w < mn) w = s1 - s; out.push({ u0: s, u1: s + w }); s += w; } return out; };
export const ZONE = {
  A: [['office', 0.42], ['zakkyo', 0.3], ['mansion', 0.28]],
  B: [['zakkyo', 0.5], ['office', 0.2], ['mansion', 0.18], ['low', 0.12]],
  C: [['house', 0.64], ['mansion', 0.14], ['zakkyo', 0.12], ['low', 0.1]],
  D: [['house', 0.8], ['zakkyo', 0.2]],
};
const CORNER = { // 네모가 아닌 모퉁이 필지(주택과 맞배지붕은 네모만 된다)
  A: [['office', 0.45], ['zakkyo', 0.35], ['mansion', 0.2]], B: [['zakkyo', 0.55], ['office', 0.3], ['mansion', 0.15]],
  C: [['zakkyo', 0.45], ['mansion', 0.35], ['low', 0.2]], D: [['zakkyo', 0.6], ['low', 0.4]],
};
const FLOORS = {
  A: { office: [7, 11], zakkyo: [6, 9], mansion: [7, 11] }, B: { zakkyo: [3, 8], office: [5, 8], mansion: [5, 8], low: [2, 3], house: [2, 3] /* 새 도시만(2026-12-29) */ },
  C: { house: [2, 3], mansion: [3, 5], zakkyo: [2, 4], low: [1, 2] }, D: { house: [2, 2], zakkyo: [2, 3], low: [1, 2], mansion: [2, 3] },
};
export const FH = { zakkyo: [3.1, 3.5], office: [3.6, 3.9], low: [3.8, 4.2], mansion: [2.9, 3.05], house: [2.8, 3.0] }; // 층고(기존 거리와 같다)
const SLANT = { A: 1.5, B: 1.5, C: 1.25, D: 1.25 };                           // 도로 사선의 기울기(상업 1.5, 주거 1.25)
const pickW = (rng, list) => { let r = rng() * list.reduce((s, x) => s + x[1], 0); for (const [v, w] of list) { if ((r -= w) <= 0) return v; } return list[0][0]; };
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const crs = (a, b) => a[0] * b[1] - a[1] * b[0], dot = (a, b) => a[0] * b[0] + a[1] * b[1];
function clip(r, a, b, c) { // 볼록 다각형에서 a·x + b·y ≤ c 인 쪽만
  const o = [];
  for (let i = 0; i < r.length; i++) {
    const p = r[i], q = r[(i + 1) % r.length], dp = a * p[0] + b * p[1] - c, dq = a * q[0] + b * q[1] - c;
    if (dp <= 0) o.push(p);
    if ((dp < 0 && dq > 0) || (dp > 0 && dq < 0)) { const t = dp / (dp - dq); o.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
  }
  return o;
}
/** 고리의 변마다 다른 거리로 안쪽으로 줄인다(꼭짓점 수는 그대로). 변이 뒤집히면 null */
function insetEach(r, ds) {
  const n = r.length, L = r.map((p, i) => { const q = r[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]), t = [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; return { p: [p[0] - t[1] * ds[i], p[1] + t[0] * ds[i]], t }; });
  const o = L.map((b, i) => { const a = L[(i - 1 + n) % n], den = crs(a.t, b.t); if (Math.abs(den) < 1e-6) return b.p; return add(a.p, a.t, crs(sub(b.p, a.p), b.t) / den); });
  for (let i = 0; i < n; i++) { const d = sub(o[(i + 1) % n], o[i]); if (dot(d, L[i].t) < 0.6) return null; }
  return o;
}

/** 큰 건물의 넓은 옆·뒤 벽 앞이 트였나(2026-12-27): 선로·강·공원이나 건물 없는 필지(주차장·빈터)를 7.5m 넘게 마주한 14m↑ 변. 선로 옆 12층 업무 빌딩의 46m짜리 벽이 창 하나 없이 막혀 있었다.
 *  작은 건물의 드러난 옆벽은 그대로 둔다: 이웃이 헐리고 주차장이 된 자리의 민벽은 실제로 흔하다 */
function openView(lots, lot, b) { if (b.floors < 4 || b.type === 'house') return; for (const e of b.edges) { if (e.i === 0 || e.face || e.joined || e.len < 14 || e.roadDist < 9) continue; let n = 0; for (const f of [0.2, 0.5, 0.8]) { let ok = true; for (const d of [0.7, 2.5, 5, 7.5]) { const p = [e.p[0] + e.t[0] * e.len * f + e.n[0] * d, e.p[1] + e.t[1] * e.len * f + e.n[1] * d], o = lots.find(q => q !== lot && !(q.h > 0) === false && pointInRing(p, q.gpoly || q.poly)); if (o) { ok = false; break; } } if (ok) n++; } if (n < 2) continue; e.face = 7.5; e.fhw = 0; e.clear = 6; e.open = true; e.blockH = 0; } }
/** 필지의 유형·층수·물림을 정해 lots에 넣는 함수를 준다(옛 도시의 blockLots와 새 도시의 worldlots.js가 같이 쓴다) */
/** 네모 건물의 왼쪽·뒤가 길에 면하면 그 변에도 길을 적는다(2026-12-24. makeBuilding은 오른쪽 옆길만 안다). 필지 변(lot.fp)과 나란하고 3m 안이면 면한 것 */
function sideRoads(lot, b) { const { P, E } = lot.fp; for (const e of b.edges) { if (e.i === 0 || e.roadDist < 9) continue; const m = [e.p[0] + e.t[0] * e.len / 2, e.p[1] + e.t[1] * e.len / 2]; for (let i = 0; i < P.length; i++) { const q = E[i]; if (!q || !(q.hw >= 2)) continue; const p = P[i], z = P[(i + 1) % P.length], dx = z[0] - p[0], dy = z[1] - p[1], L = Math.hypot(dx, dy) || 1, u = ((m[0] - p[0]) * dx + (m[1] - p[1]) * dy) / L, v = ((m[0] - p[0]) * dy - (m[1] - p[1]) * dx) / L; if (L < 4 || u < 0 || u > L || Math.abs(v) > 3 || Math.abs((dx * e.t[0] + dy * e.t[1]) / L) < 0.94) continue; e.roadDist = Math.max(0.2, Math.abs(v)); e.hw = q.hw; e.clear = 6; e.open = true; e.blockH = 0; if (!q.walk) e.nostair = true; break; }
  // 큰 대지에서 제 마당 너머로 길을 보는 변(2026-12-27): 한 블록을 다 쓰는 15층 건물의 큰길 쪽 벽이 창 하나 없이 막혀 있었다. face = 길까지 거리
  if (e.roadDist >= 9 && e.clear >= 6) for (let i = 0; i < P.length; i++) { const q = E[i]; if (!q || !(q.hw >= 2)) continue; const p = P[i], z = P[(i + 1) % P.length], dx = z[0] - p[0], dy = z[1] - p[1], L = Math.hypot(dx, dy) || 1, D = e.n[0] * dy - e.n[1] * dx; if (Math.abs(D) / L < 0.8) continue; const k = ((p[0] - m[0]) * dy - (p[1] - m[1]) * dx) / D, u = ((m[0] + e.n[0] * k - p[0]) * dx + (m[1] + e.n[1] * k - p[1]) * dy) / L; if (k > 0 && k < 32 && u >= 0 && u <= L && !(e.face <= k)) { e.face = k; e.fhw = q.hw; } } } }

export function dresser(rng, seed, lots, opt) {
  return (lot, table) => {
    // 「필지 가」 유형을 폭에 맞춘다: 큰 필지(16m 이상)는 맨션·사무소·저층 상가, 좁은 필지(6m 미만)는 연필빌딩이나 좁은 집. 저층 상가는 7m부터. 집은 폭 11.5m까지만 짓고 남는 폭은 옆마당이다(blockSteps)
    const cls = lot.cls, wl = lot.kind === 'rect' && !lot.corner ? lot.u1 - lot.u0 : 10;
    let type = pickW(rng, (wl >= BIGW ? BIG : wl < NARROW ? SLIM : table)[cls]);
    if (type === 'low' && wl < 7) type = 'zakkyo';
    if (lot.shop === true && (type === 'house' || (cls === 'B' && wl < BIGW))) type = 'zakkyo'; // 새 도시의 앞 길 13m 밑: 가게가 서는 자리(lots/worldheight.js shopHere, 2026-12-29)
    else if (lot.shop === false && cls === 'B' && wl < BIGW) type = pickW(mulberry32(((seed * 7919 + lots.length * 104729) ^ 0x4e61) >>> 0), [['house', 0.48], ['mansion', 0.38], ['office', 0.14]]); // 실제 폭 9~13m 길가의 가게 아닌 건물: 집 26~35%, 공동 20~27%, 업무 7~10%(신주쿠·시부야구, 도심 2.5km 밖)
    else if (lot.shop === false && (type === 'zakkyo' || type === 'low')) type = wl >= BIGW ? 'mansion' : 'house';
    if (lot.stair && FLOORS[cls].house) type = 'house'; // 「계단길」(2026-12-15, 예오스: 계단에 닿는 필지는 2~3층 집으로만)
    const rs = mulberry32(((seed * 7919 + lots.length * 104729) ^ 0x1d2f) >>> 0)(); // 「급경사 주거」 비탈일수록 주거(rng 줄기를 건드리지 않게 따로 뽑는다)
    if (!lot.walk && opt.grade && lot.kind === 'rect' && (type === 'zakkyo' || type === 'low' || type === 'office')) {
      const c = lot.poly.reduce((a, p) => [a[0] + p[0] / 4, a[1] + p[1] / 4], [0, 0]), g = opt.grade(c[0], c[1]); lot.grade = g;
      if (rs < Math.max((g - RES.g0) / (RES.g1 - RES.g0), RES.zone * (opt.steep ? opt.steep(c[0], c[1]) : 0)) && !(opt.shopStreet && opt.shopStreet(lot.poly[0][0], lot.poly[0][1], lot.t))) type = wl >= BIGW || !FLOORS[cls].house ? 'mansion' : 'house'; // 보도 없는 2차로(새 도시)에는 집 표가 없다
    }
    const [f0, f1] = FLOORS[cls][type], [h0, h1] = FH[type], fh = +(h0 + rng() * (h1 - h0)).toFixed(2);
    if (wl >= BIGW) lot.bigRoll = [rng(), rng()]; // 큰길가 큰 코인파킹 뽑기(정하는 것은 blockSteps: 땅이 기울었는지 봐야 한다). rng 줄기는 전과 같다(이 두 번을 빼면 뒤의 필지가 다 바뀐다)
    else if (lot.kind === 'rect' && !lot.corner && wl >= OPEN.w[0] && wl <= OPEN.w[1]) { const ro = mulberry32(((seed * 7919 + lots.length * 104729) ^ 0x6a91) >>> 0); lot.openRoll = [ro(), ro(), ro(), ro()]; } // 「빈 땅」 뽑기(따로 뽑는다)
    lot.bd = type === 'house' ? 5.5 + rng() * 6.5 : logn(rng, Math.min(BDEPTH[type], 0.72 * (lot.D ?? 20)), 0.4, 6, 22); // 건물 깊이. 얕은 필지에서는 가운데값을 필지 깊이의 72%로 낮춘다(다들 필지 끝까지 차면 뒤끝이 가지런해진다)
    // 길에서 물러나는 거리: 보도 있는 길은 바짝, 주택가는 앞마당만큼
    const sb = lot.walk && !(type === 'house' && lot.shop === false) ? 0.25 : type === 'house' ? (cls === 'C' ? 0.8 + rng() * 2.6 : 0.5 + rng() * 1.6) : 0.6, sbS = lot.stair ? 1 + mulberry32(((seed * 7919 + lots.length * 104729) ^ 0x51c7) >>> 0)() : sb; // 계단 쪽은 1~2m 물린다(담·옹벽은 lots/ground.js) // 「필지 가」 집 앞마당 깊이를 더 흩뜨린다(전에는 C 1.2~2.4, D 0.5~1.0)
    let floors = type === 'house' ? (rng() < 0.82 ? 2 : f1) : f0 + Math.floor(rng() * (f1 - f0 + 1));
    const free = Math.max(1, Math.floor((SLANT[cls] * (2 * lot.hw + 2 * sbS)) / fh)); // 사선에 안 걸리고 올릴 수 있는 층수
    const cap = type === 'zakkyo' || type === 'office' ? free + 2 : free;
    floors = Math.min(floors, cap);
    // 「이웃 건물」(2026-12-11 밤, 예오스: 붙은 건물이 똑같다 → 유형·층수·마감 중 최소 둘 다르게) 바로 앞 필지(줄을 따라 붙은 이웃)와 유형도 층수도 같으면 층수를 하나 바꾼다(올릴 수 있으면 올리고, 아니면 내린다). 마감(벽 색·무늬)은 rules.js가 이웃과 다르게 고른다
    const prev = lots[lots.length - 1];
    if (prev && prev.type === type && prev.floors === floors) { const hi = Math.min(cap, f1), lo = Math.max(1, f0); if (floors + 1 <= hi && (floors - 1 < lo || rng() < 0.5)) floors++; else if (floors - 1 >= lo) floors--; }
    Object.assign(lot, { type, floors, fh, h: floors * fh, sb: sbS, seed: (seed * 7919 + lots.length * 104729) | 0, slant: { W: 2 * lot.hw, k: SLANT[cls], s0: sbS } });
    lots.push(lot);
  };
}
/** 블록 하나를 필지로 나눈다. 돌려주는 필지 = { poly(대지 경계), cls(앞길 등급), … } */
export function blockLots(net, bl, seed, opt = {}) {
  const rng = mulberry32(seed), r = bl.ring, n = r.length, B = net.bounds, lots = [];
  // 1) 고리의 변이 무엇에 면했는지: 길, 맵 경계, 깎인 모퉁이
  const onLine = (p, q) => (Math.abs(p[0] - B.x0) < 1e-3 && Math.abs(q[0] - B.x0) < 1e-3) || (Math.abs(p[0] - B.x1) < 1e-3 && Math.abs(q[0] - B.x1) < 1e-3) || (Math.abs(p[1] - B.y0) < 1e-3 && Math.abs(q[1] - B.y0) < 1e-3) || (Math.abs(p[1] - B.y1) < 1e-3 && Math.abs(q[1] - B.y1) < 1e-3);
  const kinds = r.map((p, i) => {
    const q = r[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]), t = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], base = { p, q, t, n: [t[1], -t[0]] };
    if (bl.back && bl.back[i]) return { ...base, kind: 'back' }; // 「뒤 변」(3-2a 뒤, 2026-12-15): 길이 아닌 변(선로 울타리 따위). 줄을 세우지 않고 길 쪽 필지의 뒤가 된다(roads/railsplit.js)
    if (onLine(p, q)) return { ...base, kind: 'bound' };
    for (const e of net.real) { const rel = sub(m, e.a.p), s = dot(rel, e.d), g = e.C.carr + e.C.walk; if (Math.abs(crs(t, e.d)) < 0.02 && s > -1 && s < e.L + 1 && Math.abs(Math.abs(dot(rel, e.n)) - g) < 0.06) return { ...base, kind: 'road', cls: e.cls === 'S' ? 'D' : e.cls, stairRoad: e.cls === 'S', C: e.C, hw: g, walk: e.C.walk > 0 }; } // 「계단길 등급」 계단길(S)에 면한 줄은 골목(D)의 필지·건물 규칙을 쓴다(길 반폭 hw만 1.25m)
    return { ...base, kind: 'cut' };
  });
  // 2) 깎기 전의 블록(변끼리 뾰족하게 만나는 다각형)과 모퉁이
  const sides = kinds.filter(k => k.kind !== 'cut'), m = sides.length; if (m < 3) return lots;
  // 맵 경계에 잘린 변에도 건물 줄을 세운다(2026-12-11: 안쪽이 맵 밖까지 훤히 트여 보였다). 6m 길처럼 다루되 골목 어귀는 내지 않는다
  const full = a => a.kind === 'road' || a.kind === 'bound';
  for (const a of sides) if (a.kind === 'bound') Object.assign(a, { cls: 'C', C: { rank: 9, walk: 0 }, hw: 3, walk: false });
  sides.forEach((a, i) => {
    const b = sides[(i + 1) % m], cut = kinds[(kinds.indexOf(a) + 1) % n].kind === 'cut' ? kinds[(kinds.indexOf(a) + 1) % n] : null;
    const den = crs(a.t, b.t), S = cut && Math.abs(den) > 1e-6 ? add(a.p, a.t, crs(sub(b.p, a.p), b.t) / den) : a.q;
    a.P1 = S; b.P0 = S; a.cut = cut; a.sin = den; a.cos = -dot(a.t, b.t); // 이 변 끝(다음 변과 만나는 모퉁이)의 안쪽 각
  });
  for (const a of sides) a.L = dot(sub(a.P1, a.P0), a.t);
  const sharp = sides.map(a => a.P0);
  // 3) 줄의 깊이: 마주 보는 줄이 겹치거나 모퉁이 필지가 변보다 길면 다 같이 줄인다
  let ok = false, f = 1, inner = null;
  for (let it = 0; it < 16 && !ok; it++, f *= 0.9) {
    for (const a of sides) a.D = full(a) ? DEPTH[a.cls] * f : 0;
    sides.forEach((a, i) => { const b = sides[(i + 1) % m]; a.useE = Math.max(0, (b.D + a.D * a.cos) / a.sin); b.useS = Math.max(0, (a.D + b.D * a.cos) / a.sin); });
    inner = sharp;
    for (const a of sides) if (a.D > 0 && inner.length >= 3) inner = clip(inner, a.n[0], a.n[1], dot(a.P0, a.n) - a.D);
    ok = inner.length >= 3 && ringArea(inner) > 1 && sides.every(a => !full(a) || (a.L - a.useS - a.useE > -0.01 && a.D >= 6.5));
    if (sides.some(a => full(a) && a.D < 6.5)) break;
  }
  if (!ok) return lots;
  // 「안코」 블록 안쪽: 뒷골목을 내고(둘레 줄에 골목 어귀만큼 틈을 낸다) 골목가를 칸으로 나눈다
  const use = () => sides.forEach((a, i) => { const b = sides[(i + 1) % m]; a.useE = Math.max(0, (b.D + a.D * a.cos) / a.sin); b.useS = Math.max(0, (a.D + b.D * a.cos) / a.sin); });
  const plan = () => { for (const a of sides) delete a.gaps; inner = sharp; for (const a of sides) if (a.D > 0 && inner.length >= 3) inner = clip(inner, a.n[0], a.n[1], dot(a.P0, a.n) - a.D); return planAnko(sides, inner, mulberry32(seed ^ 0x51ab), opt); };
  // 긴 변 쪽 줄을 dv씩 깊게 한다. 모퉁이가 맞지 않으면 되돌리고 false
  const grow = (v, dv) => {
    const prev = sides.map(a => [a.D, a.useS, a.useE]);
    for (const a of sides) if (full(a) && Math.abs(dot(a.n, v)) > 0.9) a.D += dv;
    use(); if (sides.every(a => !full(a) || a.L - a.useS - a.useE > -0.01)) return true;
    sides.forEach((a, i) => { [a.D, a.useS, a.useE] = prev[i]; }); return false;
  };
  // 「선로 옆 필지」(3-2a 뒤): 뒤 변이 있는 블록은 뒷골목을 안 내고 길 쪽 줄의 뒤를 뒤 변까지 쓴다(planBack)
  const bk = sides.some(a => a.kind === 'back') ? planBack(sides, full, mulberry32(seed ^ 0x3c41)) : null;
  let anko = bk ? null : plan();
  // 「필지 가」 등을 맞댄 두 줄(안쪽 땅의 긴 변 쪽, 서로 반대를 보는 나란한 줄): 뒷선을 달리하거나(pairCut) 사이에 깃대 필지를 세운다(planFlags)
  let pair = null, flags = bk ? bk.flags : null;
  if (anko && anko.none) {
    const longs = sides.filter(a => full(a) && Math.abs(dot(a.n, anko.v)) > 0.9);
    if (longs.length === 2 && dot(longs[0].n, longs[1].n) < -0.99) pair = longs;
    if (pair && !opt.park && anko.wmin >= FLAG.gap[0] && anko.wid < FLAG.gap[1] && rng() < FLAG.p) flags = planFlags(pair, inner, mulberry32(seed ^ 0x2b7d));
  }
  // 남는 땅 줄이기(2026-12-11, 예오스: 자꾸 공간이 남는다)
  // ㉠ 골목을 냈는데 안쪽이 골목가 건물 두 줄(가게 10m, 집 12m)보다 넓으면 둘레 줄이 그만큼 깊어진다. 공원 블록은 그대로(공원이 깊은 땅을 쓴다)
  if (anko && !anko.none && !opt.park) { const ex = Math.min(anko.wid, anko.wmin) - (anko.W + 2 * (opt.yoko ? 10 : 12)); if (ex > 0.5 && grow(anko.v, ex / 2)) anko = plan(); }
  // ㉡ 골목을 안 낸 블록: 안쪽 땅을 긴 변 쪽 필지들이 반씩 가져간다(뒷마당). 다 못 가져가면 되는 만큼
  //    깃대 필지를 세운 블록은 줄을 그대로 둔다(안쪽 땅은 깃대 필지가 쓴다)
  if (anko && anko.none && anko.wmin > 0.5 && !flags) for (const k of [1, 0.75, 0.5, 0.25]) if (grow(anko.v, (anko.wmin / 2) * k)) break;
  // 4) 필지: 유형과 층수
  const dress = dresser(rng, seed, lots, opt);
  // 「필지 가」 줄마다 필지 자리(u0, u1, 깊이)를 먼저 잡는다. 등을 맞댄 두 줄은 같이 자른다
  const runsOf = a => { const runs = []; let rs = a.useS; for (const [g0, g1] of (a.gaps || []).slice().sort((p, q) => p[0] - q[0])) { runs.push([rs, g0]); rs = g1; } runs.push([rs, a.L - a.useE]); return runs; }; // 골목 어귀·깃대는 비운다
  const plainCut = a => runsOf(a).flatMap(([s0, s1]) => splitRun(rng, a.cls, s0, s1)).map(x => ({ ...x, D: a.D }));
  // 「급경사 주거」 필지 안 단 나누기: 앞 변을 따라 땅이 RES.split 넘게 오르내리면 필지를 나눈다(틈을 붙인 바닥은 양끝 조각이 물려받는다)
  const stepSplit = (specs, a) => !opt.G ? specs : specs.flatMap(x => {
    const g = u => opt.G(a.P0[0] + a.t[0] * u, a.P0[1] + a.t[1] * u), w = x.u1 - x.u0, n = Math.min(Math.ceil(Math.abs(g(x.u1) - g(x.u0)) / RES.split), Math.floor(w / LOTW.min[a.cls]));
    if (n < 2) return [x];
    return Array.from({ length: n }, (_, k) => ({ u0: x.u0 + (w * k) / n, u1: x.u0 + (w * (k + 1)) / n, D: x.D, hug: x.hug, fl: k === 0 ? x.fl : undefined, fr: k === n - 1 ? x.fr : undefined }));
  });
  const rows = new Map(); if (bk) for (const [a, specs] of bk.rows) rows.set(a, specs);
  if (pair && !flags) { const pc = pairCut(pair[0], pair[1], rng); if (pc) { rows.set(pair[0], pc[0]); rows.set(pair[1], pc[1]); } }
  sides.forEach((a, i) => {
    if (!full(a)) return;
    // 줄: 모퉁이 필지 사이를 폭대로 자른다
    for (const { u0, u1, D, fl, fr, hug } of stepSplit(rows.get(a) || plainCut(a), a)) {
      const at = (u, v) => [a.P0[0] + a.t[0] * u - a.n[0] * v, a.P0[1] + a.t[1] * u - a.n[1] * v];
      dress({ kind: 'rect', poly: [at(u0, 0), at(u1, 0), at(u1, D), at(u0, D)], o: a.P0, t: a.t, n: a.n, u0, u1, D, cls: a.cls, hw: a.hw, walk: a.walk, corner: false, ...(a.stairRoad ? { stair: true } : {}) }, ZONE);
      if (hug !== undefined) { lots[lots.length - 1].hug = hug; lots[lots.length - 1].backRow = 1; } // 「선로 옆 필지」 한 줄: 건물을 뒤 변(울타리)에 붙인다
      if (fl || fr) { // 「정리」 틈을 붙인 단의 바닥(반시계 순서는 poly와 같다)
        const g = [at(u0 - (fl ? fl[0] : 0), 0), at(u1 + (fr ? fr[0] : 0), 0)];
        if (fr) g.push(at(u1 + fr[0], fr[1]), at(u1, fr[1]));
        g.push(at(u1, D), at(u0, D));
        if (fl) g.push(at(u0, fl[1]), at(u0 - fl[0], fl[1]));
        lots[lots.length - 1].gpoly = g.filter((q, i) => { const r = g[(i + 1) % g.length]; return Math.hypot(q[0] - r[0], q[1] - r[1]) > 1e-4; });
      }
    }
    // 이 변 끝의 모퉁이 필지(다음 변도 길일 때)
    const b = sides[(i + 1) % m]; if (!full(b) || a.useE < 4.5 || b.useS < 4.5) return;
    const A0 = add(a.P1, a.t, -a.useE), B0 = add(a.P1, b.t, b.useS), X = add(A0, a.n, -a.D), square = Math.abs(a.cos) < 0.05;
    if (square && !a.walk && !b.walk) { // 주택가의 직각 모퉁이: 네모 건물을 깎인 모퉁이에 닿지 않게 물려 짓는다
      dress({ kind: 'rect', poly: [A0, a.P1, B0, X], o: a.P0, t: a.t, n: a.n, u0: a.L - a.useE, u1: a.L, D: a.D, cls: a.cls, hw: a.hw, walk: false, corner: true, ...(a.stairRoad || b.stairRoad ? { stair: true } : {}) }, ZONE);
      const lot = lots[lots.length - 1]; lot.sb = Math.max(lot.sb, 1.7); lot.sbSide = 1.7; lot.slant.s0 = lot.sb;
      return;
    }
    const cutA = a.cut ? a.cut.p : null, cutB = a.cut ? a.cut.q : null, first = b.C.rank < a.C.rank || (b.C.rank === a.C.rank && b.useS > a.useE) ? b : a; // 앞: 등급이 높은 길, 같으면 긴 쪽
    const poly = cutA ? [A0, cutA, cutB, B0, X] : [A0, a.P1, B0, X], sd = cutA ? [a, 'cut', b, 'nb', 'nb'] : [a, b, 'nb', 'nb'];
    dress({ kind: 'poly', poly, sd, cls: first.cls, hw: first.hw, walk: first.walk, front: sd.indexOf(first), side: sd.indexOf(first === a ? b : a), other: first === a ? b : a, ...(a.stairRoad || b.stairRoad ? { stair: true } : {}) }, CORNER);
  });
  // 「필지 가」 깃대 필지: 건물이 서는 안쪽 네모만 필지로 넘기고(네모라서 건물 생성 2가 그대로 받는다), 깃대는 땅으로만 둔다(lot.flag.pole. 바닥은 lots/ground.js)
  for (const f of flags || []) {
    const a = f.side, [h0, h1] = FH.house, fh = +(h0 + rng() * (h1 - h0)).toFixed(2), floors = rng() < 0.8 ? 2 : 3, o = add(a.P0, a.n, -a.D), P = (u, v) => [a.P0[0] + a.t[0] * u - a.n[0] * v, a.P0[1] + a.t[1] * u - a.n[1] * v];
    lots.push({ kind: 'rect', poly: [P(f.u0, a.D), P(f.u1, a.D), P(f.u1, a.D + f.D), P(f.u0, a.D + f.D)], o, t: a.t, n: a.n, u0: f.u0, u1: f.u1, D: f.D, cls: 'D', hw: f.pw / 2, walk: false, corner: false,
      flag: { pw: f.pw, g0: f.g0, g1: f.g1, len: a.D, pole: f.shared ? null : [P(f.g0, 0), P(f.g1, 0), P(f.g1, a.D), P(f.g0, a.D)], ...(f.shared ? { shared: true } : {}) }, type: 'house', floors, fh, h: floors * fh, sb: 0.6 + rng() * 2.2, bd: 5.5 + rng() * 6.5, seed: (seed * 7919 + lots.length * 104729) | 0, slant: null });
    if (f.hug !== undefined) { lots[lots.length - 1].hug = f.hug; lots[lots.length - 1].backRow = 2; } // 「선로 옆 필지」 뒤 줄: 건물 뒷면을 울타리에 0~1m로 붙이고 앞은 마당(shared: 깃대를 옆 깃대 필지와 같이 쓴다. 땅은 앞 필지가 그린다)
  }
  // 「안코」 골목가의 낡은 집: 2층, 골목에 바짝 붙는다. 사선 제한은 적용하지 않는다(다시 짓지 못해 남은 옛 집, 조사 8절)
  lots.ankoInfo = anko;
  if (anko && !anko.none) {
    const old = (sl, y0, D) => { // 칸의 y0부터 깊이 D만큼을 낡은 집 필지로. 폭이 11m를 넘으면 둘로 나눈다
      const k = sl.w > 11 ? 2 : 1, w = sl.w / k;
      for (let i = 0; i < k; i++) {
        const [h0, h1] = FH.house, fh = +(h0 + rng() * (h1 - h0)).toFixed(2), at = (x, y) => sl.at(i * w + x, y0 + y);
        lots.push({ kind: 'rect', poly: [at(0, 0), at(w, 0), at(w, D), at(0, D)], o: at(0, 0), t: sl.t, n: sl.n, u0: 0, u1: w, D, cls: 'D', hw: anko.W / 2, walk: false, corner: false, old: true, type: 'house', floors: 2, fh, h: 2 * fh, sb: 0.35 + rng() * 0.3, seed: (seed * 7919 + lots.length * 104729) | 0, slant: null });
      }
    };
    for (const sl of anko.slots) {
      if (sl.kind === 'bar') lots.push({ kind: 'bar', poly: sl.poly, sl, h: 5.8, seed: (seed * 7919 + lots.length * 104729) | 0 });
      else if (sl.kind === 'house') old(sl, 0, sl.D);
      else if ((sl.kind === 'vend' || sl.kind === 'bike') && sl.depth - sl.D >= 6.5) old(sl, sl.D, Math.min(sl.depth - sl.D, 12)); // 자판기 줄·자전거 주차장 뒤의 집(담 너머)
    }
    lots.anko = anko;
  }
  return lots;
}

// ── 블록 안쪽(안코, 2026-12-11) ──
// 예오스: 현실에 있는 방식 안에서 보고 싶은 것으로 채운다 — 자전거 주차장, 자판기가 늘어선 뒷골목, 공원 같은 공간, 놀이터(저층 주택가에만).
// 예오스(같은 날): 처음 것은 너무 규칙적이다 → 셋 다 섞는다. ① 골목 없는 블록(안쪽이 얕을수록 많이) ② 골목 모양(뚫린 길·막다른 길·한 번 꺾인 길, 폭 1.8~4m,
// 자리도 가운데·한쪽으로 치우침) ③ 칸 내용(자판기·자전거가 없는 골목도, 자리도 어귀 옆에 고정하지 않음).
// 꺾인 길: 긴 변의 길에서 직각으로 들어와 블록 안쪽에서 꺾여 막다른 데까지 간다. 비율과 수치는 Claude가 정했다.
export const ALLEY = 2.7; // 기본 폭(옛 9척 길). 골목마다 1.8~4m로 흔든다

/**
 * 「필지 가」 등을 맞댄 두 줄을 같이 자른다. 겹치는 구간을 칸으로 나누고 칸마다 뒷선을 ±BACK.dv 안에서 옮긴다: 한쪽 필지가 깊어진 만큼 등 뒤 필지가 얕아진다.
 * 칸은 폭이 넓은 등급의 줄(이끄는 줄)에서 뽑고, 그 칸이 그대로 그 줄의 필지다. 다른 줄(따르는 줄)은 칸을 제 등급의 폭으로 다시 나눈다(같은 등급이면 필지가 등을 맞대고 마주 선다, 背割り).
 * 두 줄이 나란하지 않으면(블록이 조금 비뚤다) 네모끼리 딱 맞물리지 않는다. 그래서 따르는 줄의 깊이는 이끄는 줄의 네모에 닿기 전까지로 다시 재고(겹치지 않는다),
 * 칸 경계에서는 따르는 줄 필지를 옆으로 조금 들인다(비뚠 만큼, 0~45cm의 틈). 두 줄이 3도 넘게 벌어지면 뒷선을 옮기지 않는다(null → 줄마다 따로 자른다).
 * 겹치지 않는 양끝(모퉁이 필지의 등 뒤)은 줄마다 따로 자르고 뒷선은 그대로다. 돌려주는 값: [a의 필지 자리들, b의 필지 자리들] = { u0, u1, D }
 */
function pairCut(a, b, rng) {
  const [L, F] = LOTW.med[b.cls] > LOTW.med[a.cls] ? [b, a] : [a, b], sinT = Math.abs(crs(L.t, F.t)), mnL = LOTW.min[L.cls], mnF = LOTW.min[F.cls];
  const dv = Math.min(BACK.dv, L.D - BACK.keep, F.D - BACK.keep); if (sinT > 0.0525 || dv < 0.75) return null;
  // 두 줄의 좌표를 뒷선 위에서 잇는다: 이끄는 줄의 x ↔ 따르는 줄의 s
  const toF = x => dot(sub(add(add(L.P0, L.t, x), L.n, -L.D), F.P0), F.t), toL = sv => dot(sub(add(add(F.P0, F.t, sv), F.n, -F.D), L.P0), L.t);
  const l0 = L.useS, l1 = L.L - L.useE, f0 = toL(F.L - F.useE), f1 = toL(F.useS), lo = Math.max(l0, f0), hi = Math.min(l1, f1); if (hi - lo < 2 * Math.max(mnL, mnF)) return null;
  const eps = sinT > 1e-4 ? 2 * dv * sinT + 0.03 : 0, rl = [], rf = [];
  // 양끝의 남는 토막: 한 필지가 되면 따로 자르고, 안 되면 첫·끝 칸에 붙인다(그 칸은 뒷선을 옮기지 않는다)
  const preL = lo - l0 >= mnL, postL = l1 - hi >= mnL, preF = lo - f0 >= mnF, postF = f1 - hi >= mnF;
  if (preL) rl.push(...splitRun(rng, L.cls, l0, lo).map(x => ({ ...x, D: L.D })));
  if (postF) rf.push(...splitRun(rng, F.cls, F.useS, toF(hi)).map(x => ({ ...x, D: F.D }))); // 따르는 줄은 좌표가 거꾸로 간다
  const cells = splitRun(rng, L.cls, lo, hi);
  cells.forEach((c, k) => {
    const first = k === 0, last = k === cells.length - 1, edge = (first && ((lo - l0 > 0.02 && !preL) || (lo - f0 > 0.02 && !preF))) || (last && ((l1 - hi > 0.02 && !postL) || (f1 - hi > 0.02 && !postF)));
    const d = edge ? 0 : (rng() < 0.5 ? -1 : 1) * dv * (0.3 + 0.7 * rng()), w = c.u1 - c.u0, // 작은 차이보다 큰 차이가 많게(실제 뒷선은 넷 중 하나가 7m 넘게 다르다)
      m = Math.max(1, Math.min(Math.floor(w / mnF), Math.round(w / drawW(rng, F.cls))));
    rl.push({ u0: first && !preL ? l0 : c.u0, u1: last && !postL ? l1 : c.u1, D: L.D + d });
    const sA = last ? (postF ? toF(hi) : F.useS) : toF(c.u1) + eps / 2, sB = first ? (preF ? toF(lo) : F.L - F.useE) : toF(c.u0) - eps / 2;
    for (let j = 0; j < m; j++) rf.push({ u0: sA + ((sB - sA) * j) / m, u1: sA + ((sB - sA) * (j + 1)) / m, D: F.D - d, want: true });
  });
  if (postL) rl.push(...splitRun(rng, L.cls, hi, l1).map(x => ({ ...x, D: L.D })));
  if (preF) rf.push(...splitRun(rng, F.cls, toF(lo), F.L - F.useE).map(x => ({ ...x, D: F.D })));
  rf.sort((p, q) => p.u0 - q.u0);
  // 따르는 줄의 깊이: 이끄는 줄의 네모를 따르는 줄 좌표(s, v)로 옮겨, 제 폭 안에서 가장 가까운 데까지
  const LF = rl.map(x => [[x.u0, 0], [x.u1, 0], [x.u1, x.D], [x.u0, x.D]].map(([u, v]) => { const p = add(add(L.P0, L.t, u), L.n, -v), q = sub(p, F.P0); return [dot(q, F.t), -dot(q, F.n)]; }));
  for (const x of rf) {
    if (!x.want) continue; delete x.want;
    for (const r of LF) { const c = clip(clip(r, 1, 0, x.u1), -1, 0, -x.u0); if (c.length >= 3 && Math.abs(ringArea(c)) > 1e-3) x.D = Math.min(x.D, Math.min(...c.map(p => p[1])) - 0.02); }
  }
  // 「정리」(2026-12-13, 예오스: 비뚠 블록의 필지 사이 밑판 틈 메우기) 칸 경계의 틈(eps)은 두 이웃 가운데 깊은 쪽 필지의 땅으로 붙인다: 필지(건물이 서는 네모)는 그대로 두고
  // 단의 바닥만 틈만큼 넓힌다(lot.gpoly). 틈의 깊이도 이끄는 줄의 네모에 닿기 전까지로 잰다.
  for (let k = 0; k + 1 < rf.length; k++) {
    const p = rf[k], q = rf[k + 1], g = q.u0 - p.u1; if (g < 0.02 || g > 1.2) continue;
    let d = Math.max(p.D, q.D);
    for (const r of LF) { const c = clip(clip(r, 1, 0, q.u0), -1, 0, -p.u1); if (c.length >= 3 && Math.abs(ringArea(c)) > 1e-4) d = Math.min(d, Math.min(...c.map(pt => pt[1])) - 0.02); }
    if (d < 1) continue;
    if (p.D >= q.D) p.fr = [g, Math.min(d, p.D)]; else q.fl = [g, Math.min(d, q.D)]; // [폭, 깊이]
  }
  return L === a ? [rl, rf] : [rf, rl];
}

/**
 * 「필지 가」 깃대 필지: 등을 맞댄 두 줄 사이에 남는 안쪽 땅을 집 필지로 나누고, 필지마다 앞줄 사이로 길까지 가는 통로(깃대)를 낸다.
 * 한 블록의 깃대 필지는 전부 한쪽 줄(side)의 길로 나간다(네모를 그 줄에 맞춰 세워야 서로 겹치지 않는다). 보도 없는 길 쪽을 더 자주 고른다.
 * 깃대는 그 필지의 한쪽 끝에 붙고, 앞줄에서는 골목 어귀처럼 틈(a.gaps)이 된다. 틈 옆에 한 필지가 안 되는 토막이 남는 자리는 피한다. 깃대를 못 내는 칸은 옆 깃대 필지에 붙인다.
 * 두 줄이 나란하지 않으면 필지 깊이는 칸마다 다르다(양끝 가운데 얕은 쪽). 돌려주는 값: [{ side, u0, u1(그 줄의 좌표), D, g0, g1(깃대 틈), pw }] 또는 null
 */
function planFlags(pair, inner, rng) {
  const k = rng() + (pair[0].walk ? 0.2 : 0) < rng() + (pair[1].walk ? 0.2 : 0) ? 0 : 1, a = pair[k], b = pair[1 - k], mn = LOTW.min[a.cls];
  // 안쪽 땅에서 a의 뒷선에 놓인 변과 b의 뒷선에 놓인 변: 그 사이에 들어가는 구간만 쓴다
  const ua = inner.filter(p => Math.abs(dot(sub(p, a.P0), a.n) + a.D) < 0.05).map(p => dot(sub(p, a.P0), a.t)), ub = inner.filter(p => Math.abs(dot(sub(p, b.P0), b.n) + b.D) < 0.05).map(p => dot(sub(p, a.P0), a.t));
  if (ua.length !== 2 || ub.length !== 2) return null;
  const i0 = Math.max(Math.min(...ua), Math.min(...ub)), i1 = Math.min(Math.max(...ua), Math.max(...ub)), den = -dot(a.n, b.n), cb = dot(b.P0, b.n) - b.D;
  const depth = x => (cb - dot(add(add(a.P0, a.t, x), a.n, -a.D), b.n)) / den - 0.02; // a의 뒷선 x 자리에서 b의 뒷선까지
  if (i1 - i0 < FLAG.w[0]) return null;
  const cells = []; for (let x = i0; i1 - x > 1e-6;) { let w = logn(rng, FLAG.med, FLAG.sig, FLAG.w[0], FLAG.w[1]); if (i1 - x - w < FLAG.w[0]) w = i1 - x; cells.push([x, x + w]); x += w; }
  const out = [], far = d => d < 0.05 || d >= mn, ok = (g0, g1) => g0 >= a.useS - 0.01 && g1 <= a.L - a.useE + 0.01 && far(g0 - a.useS) && far(a.L - a.useE - g1) && (a.gaps || []).every(([h0, h1]) => (g0 >= h1 - 0.01 && far(g0 - h1)) || (g1 <= h0 + 0.01 && far(h0 - g1))); // 줄 끝이나 다른 틈과는 붙어 있거나 한 필지 넘게 떨어져 있다
  for (const [x0, x1] of cells) {
    const D = Math.min(depth(x0), depth(x1)), prev = out[out.length - 1]; if (D < FLAG.gap[0] - 0.5) continue;
    const pw = FLAG.pole[0] + rng() * (FLAG.pole[1] - FLAG.pole[0]), left = rng() < 0.5; let got = null;
    for (const l of [left, !left]) { const g0 = l ? x0 : x1 - pw; if (ok(g0, g0 + pw)) { got = [g0, g0 + pw]; break; } }
    if (!got) { if (prev && Math.abs(prev.u1 - x0) < 1e-6) { prev.u1 = x1; prev.D = Math.min(prev.D, D); } continue; } // 옆 깃대 필지에 붙인다(처음 칸이면 비워 둔다)
    (a.gaps ??= []).push(got); out.push({ side: a, u0: x0, u1: x1, D, g0: got[0], g1: got[1], pw });
  }
  return out.length ? out : null;
}

/**
 * 「선로 옆 필지」(3-2a 뒤, 2026-12-15. 예오스 나안): 뒤 변(sides의 kind 'back')이 있는 블록에서, 길 쪽 줄의 안쪽으로 뒤 변까지 잰 깊이(길 가에서)가
 * BACKLOT.two 이상인 줄은 두 줄 — 앞 줄은 지금 깊이 그대로, 그 뒤는 깃대 필지(깃대 폭 FLAG.pole, 건물 뒷면을 뒤 변에서 hug(0~1m)에 붙인다. 앞 줄 건물과의 사이는 마당).
 * 모자라면 한 줄 — 필지를 뒤 변까지 깊게 하고 건물을 뒤에 붙인다. 깃대를 이웃 두 깃대 필지가 같이 쓰는 몫 BACKLOT.share.
 * 돌려주는 것: { rows: Map(줄 → [{ u0, u1, D, hug }]), flags: [{ side, u0, u1, D, g0, g1, pw, hug, shared? }] }. 수치는 Claude가 정했다(28m·0~1m·깃대 폭은 예오스)
 */
export const BACKLOT = { two: 28, hug: [0, 1], share: 0.2, minD: 7, far: 90 };
function planBack(sides, full, rng) {
  const backs = sides.filter(a => a.kind === 'back'), rows = new Map(), flags = [];
  const T = (a, u) => { const o = [a.P0[0] + a.t[0] * u, a.P0[1] + a.t[1] * u], d = [-a.n[0], -a.n[1]]; let best = Infinity; for (const b of backs) { const r = sub(b.q, b.p), den = crs(d, r); if (Math.abs(den) < 1e-9) continue; const op = sub(b.p, o), v = crs(op, r) / den, s = crs(op, d) / den; if (v > 0.5 && s >= -1e-6 && s <= 1 + 1e-6 && v < best) best = v; } return best; };
  const Tmin = (a, x0, x1) => { let m = Infinity; const n = Math.max(2, Math.ceil((x1 - x0) / 4)); for (let k = 0; k <= n; k++) m = Math.min(m, T(a, x0 + ((x1 - x0) * k) / n + (k === 0 ? 0.01 : k === n ? -0.01 : 0))); return m; };
  for (const a of sides) {
    if (!full(a) || a.kind === 'bound') continue;
    const s0 = a.useS, s1 = a.L - a.useE; if (s1 - s0 < 2) continue;
    const tm = Tmin(a, s0, s1); if (!(tm < BACKLOT.far)) continue; // 뒤 변을 마주하지 않는 줄(블록 끝의 건너는 길 쪽)은 그대로
    const hug = () => BACKLOT.hug[0] + rng() * (BACKLOT.hug[1] - BACKLOT.hug[0]);
    if (tm < BACKLOT.two) { // 한 줄
      rows.set(a, splitRun(rng, a.cls, s0, s1).map(x => { const t = Tmin(a, x.u0, x.u1); return t < BACKLOT.far ? { ...x, D: Math.max(a.D, t), hug: hug() } : { ...x, D: a.D }; })); // 뒤 변을 못 찾은 필지(블록 끝)는 보통 깊이
      a.backRow = 1; continue;
    }
    a.backRow = 2;
    // 두 줄: 앞 줄 뒤의 땅을 깃대 필지로 나눈다
    const mn = LOTW.min[a.cls], far = d => d < 0.05 || d >= mn, cells = [];
    for (let x = s0; s1 - x > 1e-6;) { let w = logn(rng, FLAG.med, FLAG.sig, FLAG.w[0], FLAG.w[1]); if (s1 - x - w < FLAG.w[0]) w = s1 - x; cells.push([x, x + w]); x += w; }
    const ok = (g0, g1) => g0 >= s0 - 0.01 && g1 <= s1 + 0.01 && far(g0 - s0) && far(s1 - g1) && (a.gaps || []).every(([h0, h1]) => (g0 >= h1 - 0.01 && far(g0 - h1)) || (g1 <= h0 + 0.01 && far(h0 - g1)));
    for (let c = 0; c < cells.length; c++) {
      const [x0, x1] = cells[c], D = Tmin(a, x0, x1) - a.D, prev = flags[flags.length - 1];
      if (!(D >= BACKLOT.minD && D < BACKLOT.far)) continue;
      const pw = FLAG.pole[0] + rng() * (FLAG.pole[1] - FLAG.pole[0]);
      // 같이 쓰는 깃대: 이 칸과 다음 칸 사이에
      if (c + 1 < cells.length && rng() < BACKLOT.share) {
        const [, x2] = cells[c + 1], D2 = Tmin(a, x1, x2) - a.D, g0 = x1 - pw / 2;
        if (D2 >= BACKLOT.minD && D2 < BACKLOT.far && ok(g0, g0 + pw)) { (a.gaps ??= []).push([g0, g0 + pw]); flags.push({ side: a, u0: x0, u1: x1, D, g0, g1: g0 + pw, pw, hug: hug() }, { side: a, u0: x1, u1: x2, D: D2, g0, g1: g0 + pw, pw, hug: hug(), shared: true }); c++; continue; }
      }
      const left = rng() < 0.5; let got = null;
      for (const l of [left, !left]) { const g0 = l ? x0 : x1 - pw; if (ok(g0, g0 + pw)) { got = [g0, g0 + pw]; break; } }
      if (!got) { if (prev && prev.side === a && Math.abs(prev.u1 - x0) < 1e-6) { prev.u1 = x1; prev.D = Math.min(prev.D, D); } continue; } // 옆 깃대 필지에 붙인다
      (a.gaps ??= []).push(got); flags.push({ side: a, u0: x0, u1: x1, D, g0: got[0], g1: got[1], pw, hug: hug() });
    }
  }
  return { rows, flags };
}

function planAnko(sides, inner, rng, opt) {
  const n = inner.length; if (n < 3) return null;
  let u = [1, 0], best = 0;
  for (let i = 0; i < n; i++) { const p = inner[i], q = inner[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > best) { best = l; u = [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; } }
  const v = [-u[1], u[0]], pu = p => dot(p, u), pv = p => dot(p, v), P = (a, b) => [u[0] * a + v[0] * b, u[1] * a + v[1] * b];
  const us = inner.map(pu), vs0 = inner.map(pv), v0 = Math.min(...vs0), v1 = Math.max(...vs0), len = Math.max(...us) - Math.min(...us), wid = v1 - v0, area = Math.abs(ringArea(inner));
  const yoko = !!opt.yoko, cutW = c => { let lo = 1e9, hi = -1e9; for (let i = 0; i < n; i++) { const p = inner[i], q = inner[(i + 1) % n], a = pu(p) - c, b = pu(q) - c; if ((a <= 0 && b >= 0) || (a >= 0 && b <= 0)) { const t = a === b ? 0 : a / (a - b), o = pv(p) + (pv(q) - pv(p)) * t; lo = Math.min(lo, o); hi = Math.max(hi, o); } } return Math.max(0, hi - lo); };
  const uMin = Math.min(...us), wmin = Math.min(cutW(uMin + 1), cutW(uMin + len - 1));
  const info = { none: true, wid, wmin, v, area, len };
  // ① 골목을 낼지(2026-12-11 고침, 예오스: 그래도 공간이 남는다): 안쪽이 얕은 주택가 블록만 골목 없이 둔다. 그 땅은 둘레 필지가 뒷마당으로 가져간다(blockLots).
  //    번화가 블록(A·B에 면함)의 안쪽은 요코초로 채운다: 통로 1.6~2.4m, 양쪽에 폭 2.6~4.2m 가게를 벽 맞대고.
  if (!yoko && !opt.park && wid < 16) return info;
  const W = yoko ? 1.6 + rng() * 0.8 : 1.8 + rng() * 2.2, H = W / 2;
  Object.assign(info, { W });
  if (wid < W + (yoko ? 3.6 : 1) || len < 9) return info;
  const cut = (ax, other, c) => { let lo = 1e9, hi = -1e9; for (let i = 0; i < n; i++) { const p = inner[i], q = inner[(i + 1) % n], a = ax(p) - c, b = ax(q) - c; if ((a <= 0 && b >= 0) || (a >= 0 && b <= 0)) { const t = a === b ? 0 : a / (a - b), o = other(p) + (other(q) - other(p)) * t; lo = Math.min(lo, o); hi = Math.max(hi, o); } } return hi - lo > 1e-6 ? [lo, hi] : null; };
  const two = wid >= W + (yoko ? 9 : 13), rank = d => { let b = null, m = -2; for (const a of sides) { const k = dot(a.n, d); if (k > m) { m = k; b = a; } } return b.kind === 'road' ? b.C.rank : 9; };
  // ② 모양
  const r = rng(), shape = yoko ? (r < 0.6 ? 'through' : r < 0.85 || !two ? 'dead' : 'bent') : r < 0.42 ? 'through' : r < 0.72 || !two ? 'dead' : 'bent';
  // 자리: 두 줄이면 가운데에서 치우치게(양쪽에 6.5m 이상 남김), 한 줄이면 등급 높은 길 쪽 건물 뒤
  const half = (wid - W) / 2, room = two ? Math.max(0, yoko ? Math.min(half - 4.5, 10 - half) : half - 6.5) : 0; // 요코초는 양쪽 가게가 10m를 넘지 않게 가운데 가까이
  const base = two ? (v0 + v1) / 2 + (rng() * 2 - 1) * room : rank([-v[0], -v[1]]) <= rank(v) ? v0 + H : v1 - H;
  const mouthOn = (a, E) => { // 줄 a의 E 자리에 낼 틈
    const um = dot(sub(E, a.P0), a.t), g0 = um - H, g1 = um + H, r0 = g0 - a.useS, r1 = a.L - a.useE - g1; if (r0 < -0.01 || r1 < -0.01) return null;
    return { a, um, g0, g1, sliver: (r0 > 0.05 && r0 < 5.5) || (r1 > 0.05 && r1 < 5.5) };
  };
  const mouthAt = E => { let a = null, m = 0.05; for (const sd of sides) { if (sd.kind !== 'road') continue; const d = Math.abs(dot(E, sd.n) - (dot(sd.P0, sd.n) - sd.D)); if (d < m) { m = d; a = sd; } } return a ? mouthOn(a, E) : null; };
  let vs = base, a0, a1, mouths = [], gapCut = null, caps = [];
  const addMouth = (m, end, Dlen = m.a.D) => { (m.a.gaps ??= []).push([m.g0, m.g1]); mouths.push({ end, o: add(m.a.P0, m.a.t, m.um), d: [-m.a.n[0], -m.a.n[1]], t: m.a.t, D: Dlen, cls: m.a.cls, walk: m.a.walk }); };
  if (shape !== 'bent') {
    let pick = null;
    for (const dl of two ? (yoko ? [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2, -2] : [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2, -2, 3, -3, 4, -4]) : [0]) {
      const vv = base + dl, sp = cut(pv, pu, vv); if (!sp) continue;
      const ms = sp.map(uu => mouthAt(P(uu, vv))), nOk = ms.filter(Boolean).length, clean = ms.every(m => !m || !m.sliver);
      if (nOk && (!pick || (clean && !pick.clean))) pick = { vv, sp, ms, clean };
      if (pick && pick.clean) break;
    }
    if (!pick) return info;
    vs = pick.vv; [a0, a1] = pick.sp;
    let ends = pick.ms.map((m, i) => (m ? i : -1)).filter(i => i >= 0);
    if (shape === 'dead' || ends.length < 2) { // 막다른 길: 어귀 하나. 요코초는 끝까지. 뒷골목은 끝까지 가거나, 끝에 집 한 채 깊이(7~12m)를 남기고 멈춘다(막다른 끝의 집)
      const e = ends[Math.floor(rng() * ends.length)], F = a1 - a0, R = yoko || F < 26 || rng() < 0.4 ? 0 : 7 + rng() * 5;
      if (e === 0) a1 -= R; else a0 += R; ends = [e];
      if (R) caps.push(e === 0 ? { ue: a1, du: 1, R } : { ue: a0, du: -1, R });
    }
    for (const e of ends) addMouth(pick.ms[e], e);
  } else {
    // 꺾인 길: 긴 변 쪽 길에서 직각으로 들어와(어귀) 골목 선 vs에서 꺾인다
    const sideRoads = sides.filter(a => a.kind === 'road' && Math.abs(dot(a.n, v)) > 0.9); // 긴 변 쪽 길
    let got = null;
    for (const a of sideRoads.sort(() => rng() - 0.5)) {
      const sp = cut(pv, pu, vs); if (!sp) break;
      for (let k = 0; k < 8 && !got; k++) {
        // 어귀는 한쪽 끝 가까이(끝에서 집 한 채 깊이 7~12m), 골목은 거기서 반대쪽 끝까지 간다
        const dir = rng() < 0.5 ? 1 : -1, R = 7 + rng() * 5, um = dir > 0 ? sp[0] + R + H : sp[1] - R - H, E = add(P(um, vs), a.n, dot(sub(a.P0, P(um, vs)), a.n) - a.D), m = sp[1] - sp[0] > R + W + 10 ? mouthOn(a, E) : null;
        if (m && !m.sliver) got = { a, m, um, sp, dir, R };
      }
      if (got) break;
    }
    if (!got) return info;
    const { a, m, um, sp, dir, R } = got, Dlen = dot(sub(a.P0, P(um, vs)), a.n) + H;
    a0 = dir > 0 ? um - H : sp[0]; a1 = dir > 0 ? sp[1] : um + H;
    caps.push(dir > 0 ? { ue: a0, du: -1, R } : { ue: a1, du: 1, R });
    addMouth(m, dir > 0 ? 0 : 1, Dlen);
    gapCut = { sgn: Math.sign(dot(a.n, v)), u0: um - H - 0.2, u1: um + H + 0.2 }; // 어귀가 지나가는 줄에서 비울 칸
  }
  // 골목가의 칸
  const capSlots = [];
  // 막다른 끝의 집: 골목 끝을 마주 보고 선다. 안쪽 땅의 폭을 8m쯤으로 나눈다
  for (const c of caps) {
    const c0 = cut(pu, pv, c.ue + c.du * 0.05), c1 = cut(pu, pv, c.ue + c.du * (c.R - 0.05)); if (!c0 || !c1) continue;
    const lo = Math.max(c0[0], c1[0]), hi = Math.min(c0[1], c1[1]), k = Math.max(1, Math.round((hi - lo) / 8)), w = (hi - lo) / k; if (w < 4 || k > 2) { if (c.du > 0) a1 += c.R; else a0 -= c.R; continue; } // 셋 이상이면 골목에 닿지 않는 집이 생긴다: 골목을 끝까지 낸다
    for (let i = 0; i < k; i++) capSlots.push({ cap: true, sgn: 0, ua: c.ue, ub: c.ue, w, depth: c.R, kind: 'house', n: [-c.du * u[0], -c.du * u[1]], t: [-c.du * v[0], -c.du * v[1]], o: P(c.ue, c.du > 0 ? hi - i * w : lo + i * w) });
  }
  const slots = [];
  for (const sgn of two ? [1, -1] : [base < (v0 + v1) / 2 ? 1 : -1]) {
    const ve = vs + sgn * H, dep = uu => { const c = cut(pu, pv, uu); return c ? (sgn > 0 ? c[1] - ve : ve - c[0]) : 0; };
    const runs = gapCut && gapCut.sgn === sgn ? [[a0, gapCut.u0], [gapCut.u1, a1]] : [[a0, a1]];
    for (const [r0, r1] of runs) for (let s0 = r0; r1 - s0 > (yoko ? 2.5 : 4);) {
      let w = yoko ? 2.6 + rng() * 1.6 : logn(rng, 7.6, 0.32, 4.8, 13); if (r1 - s0 - w < (yoko ? 2.5 : 5)) w = r1 - s0; // 「필지 가」 골목가 칸의 폭도 흩뜨린다(전에는 6.5~9.5m 고르게)
      slots.push({ sgn, ua: s0, ub: s0 + w, w, depth: Math.min(dep(s0 + 0.05), dep(s0 + w - 0.05)), kind: 'void' }); s0 += w;
    }
  }
  if (!slots.length) return info;
  // ③ 칸 내용: 공원을 먼저 잡고(다른 것이 깊은 칸을 먼저 가져가면 공원 자리가 없었다), 골목마다 자판기 줄 0~2, 자전거 주차장 0~1. 자리는 골목 아무 데나
  const free = () => slots.filter(sl => sl.kind === 'void');
  const pickOne = (ok, kind) => { const c = free().filter(ok); if (c.length) c[Math.floor(rng() * c.length)].kind = kind; };
  // 공원: 깊은 쪽 줄의 가운데 칸들을 22m까지 이어서
  if (opt.park) {
    const rows = [...new Set(slots.map(sl => sl.sgn))].map(sg => slots.filter(sl => sl.sgn === sg));
    const deep = rows.sort((p, q) => q.reduce((m, x) => m + x.depth, 0) / q.length - p.reduce((m, x) => m + x.depth, 0) / p.length)[0];
    const row = deep.filter(sl => sl.kind === 'void' && sl.depth >= 8).sort((p, q) => p.ua - q.ua);
    if (row.length) {
      const mid = Math.floor((row.length - 1) / 2), grp = [row[mid]];
      for (const k of [mid + 1, mid - 1]) if (row[k] && grp.reduce((m, x) => m + x.w, 0) + row[k].w <= 22 && (Math.abs(row[k].ua - grp.at(-1).ub) < 1e-6 || Math.abs(row[k].ub - grp[0].ua) < 1e-6)) { grp.push(row[k]); grp.sort((p, q) => p.ua - q.ua); }
      const park = { sgn: grp[0].sgn, ua: grp[0].ua, ub: grp.at(-1).ub, w: grp.at(-1).ub - grp[0].ua, depth: Math.min(16, ...grp.map(x => x.depth)), kind: 'park', play: !!opt.play };
      for (const x of grp) slots.splice(slots.indexOf(x), 1); slots.push(park);
    }
  }
  if (yoko) { for (const sl of slots) if (sl.depth >= 3.5) sl.kind = 'bar'; } // 요코초: 가게로 꽉 채운다
  else {
    const nV = rng() < 0.45 ? 0 : rng() < 0.75 ? 1 : 2;
    for (let i = 0; i < nV; i++) pickOne(sl => sl.depth >= 1.05 && sl.w >= 4, 'vend');
    if (rng() < 0.5) pickOne(sl => sl.depth >= 2.4, 'bike');
  }
  slots.push(...capSlots);
  for (const sl of slots) {
    if (sl.kind === 'void' && sl.depth >= 6.5) sl.kind = 'house';
    sl.D = sl.kind === 'bar' ? Math.min(sl.depth, 10) : sl.kind === 'house' ? Math.min(sl.depth, 12) : sl.kind === 'bike' ? Math.min(sl.depth, 5.5) : sl.kind === 'vend' ? 1.05 : sl.depth;
    if (!sl.cap) { sl.n = [-sl.sgn * v[0], -sl.sgn * v[1]]; sl.t = [-sl.n[1], sl.n[0]]; sl.o = P(sl.sgn > 0 ? sl.ua : sl.ub, vs + sl.sgn * H); } // 골목 쪽 변의 시작점, 변 방향, 골목을 보는 방향
    const at = (x, y) => [sl.o[0] + sl.t[0] * x - sl.n[0] * y, sl.o[1] + sl.t[1] * x - sl.n[1] * y];
    sl.at = at; sl.poly = [at(0, 0), at(sl.w, 0), at(sl.w, sl.D), at(0, sl.D)];
  }
  return { u, v, vs, us0: a0, us1: a1, W, shape, yoko, len, wid, wmin, area, spine: [P(a0, vs), P(a1, vs)], mouths, slots: slots.filter(sl => sl.kind !== 'void') };
}

/** 도로망의 모든 블록에 건물을 세운다. out = { form, win, roof, sign }(LBatch). 돌려주는 값: 건물, 불빛, 간판(블록 번호 bk), 부딪히는 선, 집계 */
// 문 앞 계단(「땅 높이」, 2026-12-11). 단 하나 높이와 디딤 깊이. 근거: 도쿄도 안전조례 19조 운용(옥외 통로의 계단 단 높이 16cm 이하, 디딤 26cm 이상, 경사로 1/8 이하).
// 집은 18cm(Claude가 정함: 집 앞 계단은 조금 가파르게 둔다). 디딤 30cm도 Claude가 정했다
export const RISE = 0.16, RISE_H = 0.18, TREAD = 0.30;
/** 「이웃 건물」 두 필지가 맞닿았나(한쪽 꼭짓점이 다른 쪽 변에서 0.4m 안) */
function touching(A, B) {
  const near = (P, Q) => P.some(p => Q.some((a, i) => { const c = Q[(i + 1) % Q.length], dx = c[0] - a[0], dy = c[1] - a[1], l2 = dx * dx + dy * dy || 1e-9, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)); return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t) < 0.4; }));
  return near(A, B) || near(B, A);
}
/** 필지에서 길(또는 골목)에 면한 변들 [[a, c], …] */
export function frontEdges(lot) {
  const P = lot.poly, E = i => [P[i], P[(i + 1) % P.length]];
  if (lot.kind === 'bar') return [[lot.sl.at(0, 0), lot.sl.at(lot.sl.w, 0)]];
  if (lot.kind === 'poly') return lot.sd.map((x, i) => (x === 'nb' ? null : E(i))).filter(Boolean);
  return lot.corner && !lot.old ? [E(0), E(1)] : [E(0)];
}
/** 건물 앞면(문이 나는 변)이 마주한 필지의 변 */
export function doorEdge(lot) { if (lot.kind === 'bar') return null; const P = lot.poly, i = lot.kind === 'poly' ? lot.front : 0; return [P[i], P[(i + 1) % P.length]]; }

// ── 「묶음 단」(2026-12-13, 예오스: 이웃 2~4필지를 한 단으로 묶고, 비탈 위쪽 필지는 뒤쪽 땅만큼 올린다. 평지는 그대로) ──
// 조사_도시구획.md 5절의 히나단(雛壇): 비탈의 택지는 몇 집씩 같은 높이의 단으로 닦고, 단과 단·단과 길 사이는 옹벽과 계단으로 잇는다.
// 묶는 것: 보도 없는 길에 면한 네모 필지 가운데 집·맨션. 가게가 나는 필지(잡거·저층 상가·사무소), 보도 있는 길, 모퉁이의 네모 아닌 필지, 골목가 낡은 집은 전처럼 제 앞 땅 높이다.
// 단 높이 = 묶음에서 가장 높은 앞 땅(F). 묶음 뒤쪽 땅(뒤 변에서 가장 높은 곳 R)이 더 높으면 F + up × (R − F). 그래서 문은 늘 앞 땅과 같거나 높다(전과 같은 원칙).
// shops: true면 가게 필지와 보도 있는 길의 네모 필지도 묶는다(예오스에게 미리 보인 셈은 이쪽이었다: 네모 필지의 9.5%가 앞 단차 1m 넘음. 큰길 가게가 계단 위로 올라가서 Claude가 꺼 두고 보고했다).
// 아래 수치는 Claude가 정했다: 묶음 2~4필지(고르게 뽑는다), 한 묶음의 앞 땅 높낮이가 span을 넘으면 거기서 끊는다, 뒤쪽 올림 비율 up,
// 앞 단차의 한도 max(문 앞 계단이 대지 안에 들어가고 건물 자리 keep(m)이 남는 만큼. 깊이 10m 필지는 2.16m, 12.5m 필지는 2.6m)
export const TIER = { n: [2, 4], span: 1.6, up: 0.6, max: 2.6, keep: 6.6, shops: false };
function edgeH(G, [a, c]) { let hi = -1e9, lo = 1e9, sum = 0; const n = Math.max(1, Math.ceil(Math.hypot(c[0] - a[0], c[1] - a[1]))); for (let k = 0; k <= n; k++) { const h = G(a[0] + ((c[0] - a[0]) * k) / n, a[1] + ((c[1] - a[1]) * k) / n); hi = Math.max(hi, h); lo = Math.min(lo, h); sum += h; } return { hi, lo, mean: sum / (n + 1) }; }
/** 비탈의 공원(2026-12-26, holescan이 찾음: 17m 오르는 언덕의 2.6ha 공원이 아래쪽 길 높이로 평평하게 파여 17m 구덩이가 됐다): 둘레의 땅에 맞춘 기운 판 하나로 만든다. 둘레의 높낮이가 1.2m 안이면 전처럼 평평하다. 1.2m는 Claude가 정했다 */
function slopePark(lot, G) {
  const P = lot.gpoly || lot.poly, L = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4)); for (let k = 0; k < n; k++) { const x = a[0] + ((b[0] - a[0]) * k) / n, y = a[1] + ((b[1] - a[1]) * k) / n; L.push([x, y, G(x, y)]); } }
  let hi = -1e9, lo = 1e9, x = 0, y = 0; for (const q of L) { hi = Math.max(hi, q[2]); lo = Math.min(lo, q[2]); x += q[0] / L.length; y += q[1] / L.length; } if (hi - lo < 1.2) return; const { a, b, c } = fitPlane(L); lot.pln = [a, b, c + CURB_H]; lot.gy = a * x + b * y + c; lot.slopeH = p => a * p[0] + b * p[1] + c + CURB_H;
}
/** 블록의 필지마다 단 높이를 정한다: lot.gy(단), lot.g0·lot.glo(문 쪽 앞 변의 가장 높은·낮은 땅), 묶인 필지는 lot.tier(블록 안 묶음 번호)·lot.tierN(묶음의 필지 수) */
function planTiers(lots, G, seed) {
  const r = mulberry32((seed ^ 0x71e5) >>> 0), ok = l => l.kind === 'rect' && !l.old && !l.flag && !l.open && (TIER.shops || (!l.walk && (l.type === 'house' || l.type === 'mansion')));
  let g = null, want = 0, id = 0;
  // 사도에 앞을 둔 땅은 사도의 높이(가운데 줄. groundfn.js laneH)에 맞춘다(2026-12-27): 제자리 땅 높이로 잡아서, 옆으로 기운 비탈의 아래쪽 집은 문이 길보다 1.5m 낮았다
  const LN = lots.filter(l => l.open === 'lane').map(l => { const P = l.gpoly || l.poly, m = mbr(P); return { P, G: (x, y) => { const s = Math.max(-m.L / 2, Math.min(m.L / 2, (x - m.o[0]) * m.u[0] + (y - m.o[1]) * m.u[1])); return G(m.o[0] + m.u[0] * s, m.o[1] + m.u[1] * s); } }; }), onLane = (lot, [a, c]) => { const q = [(a[0] + c[0]) / 2 + lot.n[0] * 0.5, (a[1] + c[1]) / 2 + lot.n[1] * 0.5], z = LN.find(l => pointInRing(q, l.P)); return z ? z.G : null; };
  const close = () => {
    if (!g) return;
    const F = Math.max(...g.map(x => x.f.hi)), R = Math.max(...g.map(x => x.b.hi));
    const cap = Math.min(...g.map(x => x.f.lo + Math.min(TIER.max, RISE_H * (Math.floor(Math.max(0, x.lot.D - TIER.keep) / TREAD) + 1))));
    const T = Math.max(F, Math.min(F + TIER.up * Math.max(0, R - F), cap));
    for (const x of g) { x.lot.gy = T; x.lot.tier = id; x.lot.tierN = g.length; }
    id++; g = null;
  };
  for (const lot of lots) {
    const e9 = doorEdge(lot) || frontEdges(lot)[0], f = edgeH(LN.length && !lot.open && lot.n ? onLane(lot, e9) || G : G, e9); lot.gy = lot.g0 = f.hi; lot.glo = f.lo;
    if (!ok(lot)) { close(); continue; }
    const P = lot.poly, x = { lot, f, b: edgeH(G, [P[2], P[3]]) };
    if (g) {
      const last = g[g.length - 1].lot, adj = last.o === lot.o && !last.corner && Math.abs(last.u1 - lot.u0) < 0.6; // 「필지 가」 비뚠 블록에서는 이웃 사이에 45cm까지 틈이 있다
      const hi = Math.max(f.hi, ...g.map(y => y.f.hi)), lo = Math.min(f.lo, ...g.map(y => y.f.lo));
      if (!adj || g.length >= want || hi - lo > TIER.span) close();
    }
    if (!g) { g = []; want = TIER.n[0] + Math.floor(r() * (TIER.n[1] - TIER.n[0] + 1)); }
    g.push(x);
  }
  close();
}
// 「반지하 차고」(2026-12-13, 예오스: 단이 커진 자리의 마감). 길 높이의 차고 칸을 단에 파 넣는다(掘り込み車庫). 모양은 lots/ground.js가 그린다.
// 수치는 Claude가 정했다: 앞 단차 min(m) 이상이고 폭 lot(m) 이상인 집 필지의 p만큼. 칸은 폭 w × 깊이 d, 문 높이 2.05m, 필지에서 앞 땅이 낮은 쪽 끝에 둔다. 집은 그 옆으로 비켜 짓는다(남는 폭 house 이상일 때만)
// 2026-12-13 「필지 가」 뒤에 고침(필지가 좁아져서): lot 8 → 7.5, w 3.2 → 3.0, house 4 → 3.5, p 0.8 → 0.85
export const GARAGE = { min: 0.9, lot: 7.5, p: 0.85, w: 3.0, d: 5.6, house: 3.5, open: 0.3 };

// 요코초(2026-12-11, 예오스: 너무 과하고 뜬금없다. 빈 땅은 땅 높이를 해 본 뒤에 다시 본다) → 꺼 둔다. 코드는 남긴다
const YOKO = false;

/** G(x, y) = 그 자리 차도 면의 높이(terrain.js). 필지마다 평평한 단(lot.gy, 위 「묶음 단」)을 잡고 건물을 그만큼 올린다 */
export function buildBlocks(...a) { const it = blockSteps(...a); let r; while (!(r = it.next()).done); return r.value; }
/** 필지 하나마다 쉬어 가는 꼴(「도시」 구획을 여러 프레임에 나눠 만든다). opt = { parks: 공원을 둘 블록 수(기본 4), far(b, gy): 있으면 generate 대신 이것을 부르고 겉모습을 돌려받는다(먼 구획, rules.js farBuild) } */
/** 새 도시 집의 가장 넓은 폭: 바닥이 클수록 넓다(11.5~16m, Claude) */
/** 얇은 건물의 높이(2026-12-24, 예오스: 엄청 얇은데 높은 맨션): 실제 키÷폭은 5~8층에서 5를 넘는 것이 2.7%, 9~14층에서 5를 넘는 것이 8%·6을 넘는 것이 3%(신주쿠·시부야).
 *  폭 6.5m 못 되는 5층↑은 맨션이 아니라 연필 빌딩(좁은 쪽이 길을 볼 때)이고, 넓은 쪽이 길을 보는 얇은 판이면 낮춘다 */
function tall(lot, w, narrow) {
  const r = mulberry32((lot.seed ^ 0x7a11) >>> 0), k0 = r(), k = k0 < 0.8 ? 5 : k0 < 0.96 ? 6 : 7; let f = Math.min(lot.floors, Math.max(2, Math.floor((k * w) / lot.fh))); if (!narrow && w < 7.5) f = Math.min(f, w < 6 ? 4 : 6);
  if (f >= 5 && w < 6.5 && lot.type === 'mansion') { lot.type = r() < 0.6 ? 'zakkyo' : 'office'; const h = FH[lot.type]; lot.fh = +(h[0] + r() * (h[1] - h[0])).toFixed(2); f = Math.min(f, Math.floor((k * w) / lot.fh)); }
  if (f !== lot.floors || lot.h !== f * lot.fh) { lot.floors = f; lot.h = f * lot.fh; }
}
const houseW = T => Math.max(HOUSE_W, Math.min(17, Math.sqrt(T * 1.7)));
export function* blockSteps(net, seed, out, G = () => 0, opt = {}) {
  const bs = [], lights = [], signs = [], segs = [], all = [], doors = [], stats = { 필지: 0, 건물: 0, 예전생성: 0, 깃대: 0, 월극: 0, 코인파킹: 0, 큰코인파킹: 0, 빈터: 0, 빈터모퉁이: 0, 술집: 0, 물린필지: 0, 계단옆: 0, 계단뒤: 0, 네모아님: 0, 편의점: 0, 가게: 0, 물린건물: 0, 유형: {} };
  // 공원을 둘 블록: 안쪽 땅이 넓은 순서로 넷(가구공원의 유치 거리 250m에 맞춰 드물게). 놀이터는 A·B에 면하지 않은(저층 주택뿐인) 블록의 공원에만(예오스)
  const bseed = bl => seed * 31 + bl.i * 977 + 3, ankos = [];
  // 요코초를 둘 블록: A·B에 면한 블록의 절반쯤(블록마다 다 있으면 또 규칙적으로 보인다). 나머지 번화가 블록은 주택가처럼 뒷골목이나 뒷마당
  const busy = bl => bl.fronts.some(f => f.cls === 'A' || f.cls === 'B'), cand = net.blocks.filter(bl => !bl.land && busy(bl)).map(bl => [mulberry32(seed * 53 + bl.i * 7919)(), bl.i]).sort((p, q) => p[0] - q[0]);
  const yokoSet = new Set(YOKO ? cand.slice(0, Math.ceil(cand.length * 0.45)).map(c => c[1]) : []), isYoko = bl => yokoSet.has(bl.i);
  const big = opt.world ? [] : net.blocks.filter(bl => !bl.land && !isYoko(bl)).map(bl => ({ bl, a: blockLots(net, bl, bseed(bl)).ankoInfo })).filter(x => x.a && x.a.wid >= ALLEY + 8).sort((p, q) => q.a.area - p.a.area).slice(0, opt.parks ?? 4).map(x => x.bl.i);
  const stairViews = []; // 계단길 아래 끝의 시야 점들(위 「계단 시야」)
  for (const e of net.real) { if (e.cls !== 'S') continue; const lowA = G(e.a.p[0], e.a.p[1]) <= G(e.b.p[0], e.b.p[1]), nd = lowA ? e.a : e.b, d = lowA ? [-e.d[0], -e.d[1]] : e.d;
    if (nd.out.some(h => h.e !== e && h.e.cls !== 'X' && h.d[0] * d[0] + h.d[1] * d[1] > 0.95)) continue; const pts = []; for (let t = 8; t <= 40; t += 2) pts.push([nd.p[0] + d[0] * t, nd.p[1] + d[1] * t]); stairViews.push({ pts }); }
  for (const bl of net.blocks) {
    if (bl.land) { stats.빈블록 = (stats.빈블록 || 0) + 1; continue; } // 「땅의 종류」(2단계 3-1, 2026-12-14): 강(water)과 강가의 좁은 띠(strip)에는 필지·건물·뒷골목을 두지 않는다(roads/roadnet.js의 bl.land ← citygen.js landAt)
    opt.mark?.(bl); // 여기부터 이 블록의 건물(city/blocklod.js: 블록마다 가까운 꼴·먼 꼴을 고른다)
    const lots = (opt.world ? worldBlockLots : blockLots)(net, bl, bseed(bl), { world: opt.world, konAt: opt.konAt, park: big.includes(bl.i), play: !busy(bl), yoko: isYoko(bl), grade: (x, y) => Math.hypot(G(x + 6, y) - G(x - 6, y), G(x, y + 6) - G(x, y - 6)) / 12, G, steep: opt.steep, shopStreet: opt.shopStreet });
    if (lots.anko) ankos.push({ ...lots.anko, bk: bl.i });
    stats.필지 += lots.length; all.push(...lots);
    const neighbor = (lot, p) => lots.find(o => o !== lot && pointInRing(p, (opt.world && o.gpoly) || o.poly));
    const sideOf = (lot, e) => { const nb = neighbor(lot, [e.mid[0] + e.n[0] * 0.7, e.mid[1] + e.n[1] * 0.7]); return nb ? { kind: 'wall', h: nb.h } : { kind: 'free' }; };
    if (opt.far) yield 'lot';
    const done = []; // 「이웃 건물」 이 블록에서 이미 세운 건물의 겉모습
    for (const lot of lots) { // 「빈 땅」 보통 필지에서 월극 주차장·코인파킹·빈터, 큰길가 큰 필지에서 드물게 큰 코인파킹. 앞 땅이 거의 평평한 것만
      let kind = null; if (opt.world) { if (lot.open) continue; if (opt.under?.(lot)) { lot.open = 'vacant'; lot.h = 0; lot.park = null; continue; } /* 도시 고속 고가가 길을 벗어나 지나는 밑(city/world/expway.js) */ kind = lot.want || null; } else
      if (lot.openRoll && !lot.flag && lot.openRoll[0] < OPEN.p) { const shop = lot.walk || lot.type === 'zakkyo' || lot.type === 'low' || lot.type === 'office', m = shop ? OPEN.shop : OPEN.res, x = lot.openRoll[1]; kind = x < m[0] ? 'monthly' : x < m[0] + m[1] ? 'coin' : 'vacant'; lot.openCtx = shop ? 'shop' : 'res'; }
      else if (lot.bigRoll && !lot.flag && lot.walk && (lot.cls === 'A' || lot.cls === 'B') && lot.bigRoll[0] < OPEN.big) { kind = 'coin'; lot.bigPark = true; lot.openRoll = [0, 0, lot.bigRoll[1], 1 - lot.bigRoll[1]]; lot.openCtx = 'shop'; }
      if (!kind) continue;
      const f = edgeH(G, doorEdge(lot)); if (f.hi - f.lo <= OPEN.flat || kind === 'farm' || kind === 'work') { lot.open = kind; lot.h = 0; lot.park = kind === 'monthly' || kind === 'coin' ? parkLayout(lot, kind) : null; if (opt.world && kind === 'monthly' && lot.kind === 'rect' && lot.gpoly && Math.abs(ringArea(lot.gpoly)) - (lot.u1 - lot.u0) * lot.D > 150) { lot.wide = true; lot.park = null; } /* 네모 밖에도 땅이 150㎡ 넘게 있으면 땅 전체에 칸을 짠다(lots/anko.js polyPark) */ } // h 0: 먼 구획의 덩어리도 안 선다
    }
    // 「계단 시야」(2026-12-15, 예오스: 계단 꼭대기에서 아래 길 쪽 시야를 건물이 막는 자리는 아래 끝 맞은편 필지를 낮은 집이나 빈터로):
    //   계단길 아래 끝에서 곧게 이어지는 길이 없으면, 계단을 따라 내려가는 방향 8~40m 안에 드는 필지는 집이면 1층, 집이 아니면 빈터(lot.stairView). 재는 도구 tools/stairview.mjs
    for (const lot of lots) { if (lot.open || lot.kind === 'bar') continue; if (stairViews.some(v => v.pts.some(p => pointInRing(p, lot.poly)))) { lot.stairView = true; if (lot.type === 'house') { lot.floors = 1; lot.h = lot.fh; } else { lot.open = 'vacant'; lot.h = 0; lot.park = null; } } }
    planTiers(lots, G, bseed(bl)); // 「묶음 단」 필지마다 단 높이(lot.gy)
    if (opt.world) for (const lot of lots) if (lot.open === 'site' && !lot.use) { const P = lot.gpoly || lot.poly, c = innerPt(P), w = opt.world.wholeAt ? opt.world.wholeAt(c[0], c[1]) : null, pl = w && w.n > 1 ? planPark(w) : Math.abs(ringArea(P)) > 10000 ? planPark(fitWhole(w, P)) : null; if (pl) { lot.grand = pl; lot.gy = G(c[0], c[1]); } else slopePark(lot, G); } // 1ha 넘는 공원과 눈금 선으로 나뉜 공원은 온 둘레로 설계한다(bigpark.js)
    for (const lot of lots) {
      let b;
      // 단 높이(2026-12-11 고침, 예오스: 문 앞 계단·경사로): 건물 앞면(문이 나는 변)이 마주한 필지 변 위에서 가장 높은 땅. 그래서 문은 늘 앞 땅과 같거나 높다(조사 5절: 택지는 앞 길보다 높게).
      // 모퉁이 필지의 옆길은 셈하지 않는다(옆길이 오르막이면 앞문에 계단이 여덟 단씩 붙었다). 그래서 옆길의 위쪽 끝에서는 단이 길보다 낮다
      // 비탈 아래쪽으로 갈수록 단이 드러나고, 문 앞의 높이 차는 lots/ground.js가 계단·경사로로 잇는다. 이 필지에서 넣는 면은 전부 그만큼 올라간다
      // 「묶음 단」(2026-12-13): 집·맨션은 이웃과 묶은 단, 비탈 위쪽이면 뒤쪽 땅만큼 더 올린 단이다(planTiers). 그 밖은 위 규칙 그대로
      const de = doorEdge(lot), gy = lot.gy, gmin = lot.glo;
      if (opt.world && lot.type === 'low' && !lot.street && !(lot.kon >= 0) && !lot.open && gy - gmin > 0.6) { lot.type = 'mansion'; lot.fh = 2.85; lot.floors = Math.max(2, lot.floors); lot.h = lot.floors * lot.fh; stats.비탈공장 = (stats.비탈공장 || 0) + 1; } // 앞이 길보다 60cm 넘게 높아 차가 못 드는 땅에는 공장·창고·넓은 매장 대신 다세대가 선다(2026-12-27: 옹벽 위에서 울타리를 마주 본 공장 셔터가 있었다)
      lot.bk = bl.i; for (const k in out) out[k].dy = gy;
      if (opt.far) { if (lot.kind === 'bar' || !lot.h) continue; } // 「먼 건물」(2026-12-16) 건물의 모양을 정하는 데까지는 가까운 구획과 같게 간다
      else yield 'lot';
      // 문 앞 계단이 대지 안에 들어가게 건물을 물린다(계단은 길에 내지 않는다, 건축기준법 44조). 가장 낮은 자리의 문을 기준으로: 단 하나 높이 = 집 18cm, 그 밖 16cm, 디딤 30cm
      if (de && lot.kind !== 'bar' && !lot.flag && gy - gmin > 0.02) { // 깃대 필지는 문 앞 계단 없이 깃대(비탈)로 오른다
        const n = Math.ceil((gy - gmin) / (lot.type === 'house' ? RISE_H : RISE) - 1e-6), n0 = (n - 1) * TREAD + 0.15, cap9 = opt.world && lot.kind === 'rect' ? Math.max(lot.sb, lot.D - (lot.type === 'house' ? 0.6 : 0.15) - 5.3) : 1e9, need = Math.min(n0, cap9 < n0 && n > 2 ? Math.max(cap9, Math.min(0.95, lot.D - 5.05)) /* 길가를 따라 오르는 계단이 들어갈 폭(lots/ground.js sideFlight) */ : cap9); if (cap9 < n0 && n > 2) lot.shal = true; /* 얕은 땅은 건물 깊이 5.3m를 남기고만 물린다(2026-12-28, 예오스: 이 정도로 이렇지는 않은 것 같은데. 비탈길을 따라 길쭉한 땅은 가장 낮은 끝에 계단을 놓을 깊이를 다 물려서 건물 설 자리가 없어졌다: 시드 4 가운데 36ha에서 필지 백에 셋이 이렇게 풀밭이 됐다). 계단은 옆으로 오르거나 높은 쪽 문으로 든다(lots/ground.js) */ // +15cm: 현관이 벽에서 조금 나온 집은 디딤이 모자랐다(2026-12-13 필지 가에서 2곳)
        if (need > lot.sb) { stats.물린필지++; lot.sb = need; if (lot.slant) lot.slant.s0 = need; }
      }
      if (lot.open) { stats[OPEN_NAME[lot.open]] = (stats[OPEN_NAME[lot.open]] || 0) + 1; if (lot.bigPark) stats.큰코인파킹++; lot.h = 0; continue; } // 「빈 땅」 건물 없이 둔다(바닥은 ground.js, 설비는 lots/anko.js)
      if (lot.kind === 'bar') { // 요코초의 가게(yokocho.js)
        const sg = [], bb = buildBar(out, lot.sl, lot.seed, lights, sg); for (const d of sg) signs.push({ ...d, gy, y0: d.y0 + gy, y1: d.y1 + gy, bi: 100000 + stats.술집, bk: bl.i });
        for (let i = 0; i < 4; i++) segs.push([bb.ring[i], bb.ring[(i + 1) % 4]]); stats.술집++; continue;
      }
      // 「땅 모양 바닥」(새 도시, lots/foot.js): 실제 건물이 땅을 덮는 몫만큼. 안쪽 네모로 그만큼 채워지면 네모, 아니면 땅 모양을 따른 다각형
      let foot = null; const ff = lot.fp ? fillOf(lot.type, lot.area, lot.fu) : 0, T = ff * lot.area;
      if (lot.fp) { const ho = lot.type === 'house'; if (!ho) { const rq = mulberry32(lot.seed ^ 0x77e1); lot.wantStair = (!lot.abut && lot.type === 'zakkyo' && lot.floors >= 3 && rq() < 0.55) || (lot.type === 'mansion' && rq() < 0.85); }
        foot = footRing(lot, T); if (!foot && lot.wantStair) { lot.wantStair = false; foot = footRing(lot, T); }
        const rw = lot.u1 - lot.u0 - (ho ? 1 : 0.3), rd = lot.D - lot.sb - (ho ? 0.6 : 0.15); if (foot && (!lot.abut || rw > foot.sides[0].l - 0.35) && rw * rd >= foot.area * (ho ? 0.84 : FOOT.keep) && (ho || (foot.ring.length <= 5 && mulberry32(lot.seed ^ 0x2b7)() < 0.8))) foot = null; // 안쪽 네모로도 채워진다. 집은 박공지붕을 얹을 네모를 더 좋아한다
        if (!foot) lot.bd = Math.max(ho ? 6 : lot.abut ? 3 : 5.5, Math.min(rd, T / Math.max(3.2, ho ? Math.min(rw, houseW(T)) : rw))); }
      // 뒤에 넓게 남는 땅(2026-12-27, lots/body.js): 길에서 못 들어가면 앞 건물 옆에 3.4m 통로를 내고, 지을 몫에 한참 못 미치면 뒷동을 하나 더 세운다
      const wide9 = opt.world && lot.fp && lot.kind === 'rect' && lot.type !== 'house' && lot.area >= BODY.min, P9 = lot.gpoly || lot.poly, uv9 = Q => Q.map(([u, v]) => [lot.o[0] + lot.t[0] * u - lot.n[0] * v, lot.o[1] + lot.t[1] * u - lot.n[1] * v]), box9 = () => { const a = lot.u0 + 0.15 + (lot.pass < 0 ? BODY.pass : 0), c = lot.sb; let w = lot.u1 - 0.15 - (lot.pass > 0 ? BODY.pass : 0) - a, d = Math.min(lot.D - c, lot.bd ?? 22); w = Math.min(w, d * 2.8); d = Math.min(d, w * 3.2); return uv9([[a, c], [a + w, c], [a + w, c + d], [a, c + d]]); };
      const wing9 = () => (opt.world && lot.kind === 'rect' && lot.type === 'mansion' ? wings(lot, foot ? thickOf(foot.ring) : Math.min(lot.u1 - lot.u0 - 0.3, lot.D - lot.sb, lot.bd ?? 99)) : null), now9 = () => { const g = wing9(); return g ? g.L.map(q => uv9([[q.u0, q.v0], [q.u1, q.v0], [q.u1, q.v1], [q.u0, q.v1]])) : [foot ? foot.ring : box9()]; }, sum9 = R => R.reduce((a, q) => a + Math.abs(ringArea(q)), 0), road9 = wide9 ? lot.fp.P.map((q, i, Q) => [q, Q[(i + 1) % Q.length], lot.fp.E[i]]).filter(e => e[2]) : []; let left9 = 0;
      if (wide9 && (left9 = lot.area - sum9(now9())) > BODY.left) { const flat9 = road9.some(([a, q]) => [0.25, 0.5, 0.75].some(f => Math.abs(gy - G(a[0] + (q[0] - a[0]) * f, a[1] + (q[1] - a[1]) * f)) < 0.6)), f0 = foot; let k0 = reachOf(P9, now9(), road9);
        if (flat9 && k0 < 0.35 && lot.u1 - lot.u0 > 9 && !wing9()) { let b9 = null; for (const side of [1, -1]) { lot.pass = side; foot = f0 ? footRing(lot, T) : null; if (f0 && !foot) continue; const k = reachOf(P9, now9(), road9); if (k > 0.35 && (!b9 || k > b9.k + 0.05)) b9 = { side, foot, k }; } lot.pass = b9 ? b9.side : 0; foot = b9 ? b9.foot : f0; if (b9) { k0 = b9.k; stats.차통로 = (stats.차통로 || 0) + 1; } }
        const R9 = now9(); left9 = lot.area - sum9(R9); lot.bare = bare(lot, lot.area, sum9(R9), T); lot.reach = flat9 ? k0 : 1;
        if (lot.bare && !lot.pass && lot.u1 - lot.u0 < 12 && (lot.type === 'mansion' || lot.type === 'office')) { const B9 = bodies(lot, P9, [], T, road9); if (B9.length && B9[0].w * B9[0].d > 1.8 * sum9(R9)) { lot.move = B9; stats.몸통에 = (stats.몸통에 || 0) + 1; } } } // 길에 닿는 목이 좁고 뒤가 넓은 땅: 목에 가는 탑을 세우지 않고 뒤의 넓은 데에 짓는다
      const mk9 = q => { const base = { cx: q.c[0], cy: q.c[1], rot: Math.atan2(q.m[0], -q.m[1]), w: q.w, d: q.d, floors: q.floors, fh: lot.fh, type: lot.type, seed: lot.seed, hw: lot.hw, corner: false }, probe = makeBuilding({ ...base, sides: [0, 1, 2, 3].map(() => ({ kind: 'free' })) }), z = makeBuilding({ ...base, sides: probe.edges.map(e => sideOf(lot, e)) }); Object.assign(z.edges[0], { roadDist: Infinity, hw: 0, clear: 6, open: true, blockH: 0 }); z.noShop = z.inner = z.back9 = true; z.stairPlan = -1; z.stairFrom = 0; sideRoads(lot, z); return z; };
      let BL = lot.move ? lot.move.map(mk9) : null; if (lot.move) { lot.floors = Math.max(...lot.move.map(q => q.floors)); lot.h = lot.floors * lot.fh; } else if (opt.world && lot.kind === 'rect' && lot.type === 'mansion') { const G9 = wing9(); if (G9) { // 큰 맨션: 얇은 동 몇 채로(lots/wings.js, 2026-12-27)
        lot.floors = G9.floors; lot.h = lot.floors * lot.fh; lot.wing = G9.k || '탑'; stats.동 = (stats.동 || 0) + G9.L.length; const t = lot.t, n = lot.n, M = (u, v) => [lot.o[0] + t[0] * u - n[0] * v, lot.o[1] + t[1] * u - n[1] * v];
        BL = G9.L.map(q => { const c = M((q.u0 + q.u1) / 2, (q.v0 + q.v1) / 2), m = q.f === 'n' ? n : q.f === 'r' ? t : [-t[0], -t[1]], al = q.f === 'n', W9 = al ? q.u1 - q.u0 : q.v1 - q.v0, D9 = al ? q.v1 - q.v0 : q.u1 - q.u0, road = al ? !q.in : q.f === 'r' && !!lot.corner && lot.u1 - q.u1 < 3.5, base = { cx: c[0], cy: c[1], rot: Math.atan2(m[0], -m[1]), w: W9, d: D9, floors: lot.floors, fh: lot.fh, type: lot.type, seed: lot.seed, hw: lot.hw, corner: al && !!lot.corner && lot.u1 - q.u1 < 3.5 };
          const mv = e => (e.mid[0] - lot.o[0]) * -n[0] + (e.mid[1] - lot.o[1]) * -n[1], mu = e => (e.mid[0] - lot.o[0]) * t[0] + (e.mid[1] - lot.o[1]) * t[1], at9 = { v0: e => mv(e) < q.v0 + 0.1, v1: e => mv(e) > q.v1 - 0.1, u0: e => mu(e) < q.u0 + 0.1, u1: e => mu(e) > q.u1 - 0.1 }, probe = makeBuilding({ ...base, sides: [0, 1, 2, 3].map(() => ({ kind: 'free' })) });
          const z = makeBuilding({ ...base, sides: probe.edges.map(e => (q.join && at9[q.join](e) ? { kind: 'wall', h: lot.h } : sideOf(lot, e))) }); if (!road) { Object.assign(z.edges[0], { roadDist: Infinity, hw: 0, clear: 6, open: true, blockH: 0 }); z.noShop = true; z.inner = true; } if (!al) z.wingSide = true; if (q.join) for (const e of z.edges) if (at9[q.join](e)) e.joined = true;
          z.stairPlan = q.stair ? [1, 3].find(i => at9[q.stair](z.edges[i])) ?? -1 : -1; z.stairFrom = z.stairPlan === 3 ? 1 : 0; if (lot.fp) sideRoads(lot, z); if (G9.tower) z.decks = [1, 3]; if (!lot.walk && road) { z.edges[0].nostair = true; if (z.cornerEdge === 1) z.edges[1].nostair = true; } return z; }); } }
      const EX = lot.bare && !lot.move && lot.reach > 0.2 && mulberry32((lot.seed ^ 0x2be7) >>> 0)() < BODY.p[left9 > 900 ? 1 : 0] ? bodies(lot, P9, now9(), T, road9).map(mk9) : []; if (EX.length) stats.뒷동 = (stats.뒷동 || 0) + EX.length;
      if (BL) { /* 아래에서 한 채씩 */ }
      else if (foot) {
        { const [m, l] = thin(foot.ring); tall(lot, m, foot.sides[0].l < l * 0.8); }
        const sd = foot.sides, roadSide = s => (s.k === 'front' || s.k === 'road' ? { kind: 'road', hw: s.hw, nostair: !s.walk } : null), mk = sides => makeBuildingPoly({ ring: foot.ring, front: 0, corner: foot.corner, chamfer: foot.chamfer, sides, floors: lot.floors, fh: lot.fh, type: lot.type, seed: lot.seed }), probe = mk(sd.map(s => roadSide(s) || { kind: 'free' }));
        b = mk(sd.map((s, i) => (i === foot.chamfer ? { kind: 'cut', hw: lot.hw } : roadSide(s) || (s.k === 'nb' && !s.stair ? sideOf(lot, probe.edges[i]) : { kind: 'free' }))));
        b.stairPlan = foot.stair; b.stairFrom = 0; b.shape = true; lot.shaped = true; stats.네모아님++;
      } else if (lot.kind === 'rect') {
        // 건물 바닥: 대지에서 길 쪽은 sb, 옆과 뒤는 이웃과의 틈만큼(주택은 옆 0.5m, 뒤 1~2m)
        const house = lot.type === 'house', gs = house ? 0.5 : lot.abut ? 0.04 : 0.15, r1 = mulberry32(lot.seed ^ 0x5bd1);
        let gb = house ? Math.max(0.6, Math.min(1 + r1() * 2, lot.D - lot.sb - 6)) : 0.15; // 「필지 가」 집 뒷마당 1~3m(전에는 1~2m). 얕은 필지에서는 집 깊이 6m가 남게 줄인다
        if (lot.fp && house) gb = lot.shal ? 0.5 : 0.6; // 새 도시: 뒤에 남는 마당은 덮는 몫(lot.bd)이 정한다
        if (lot.hug !== undefined) gb = lot.hug; // 「선로 옆 필지」 뒤 물림 0~1m
        let
            uA = lot.u0 + gs, uB = lot.u1 - (lot.corner ? (lot.abut ? Math.min(lot.sbSide, 0.35) : lot.sbSide) : gs);
        if (lot.pass > 0) uB -= BODY.pass; else if (lot.pass < 0) uA += BODY.pass; // 차 통로(lots/body.js)
        // 바깥 계단(2026-12-11, 예오스: 옆과 뒤를 섞는다): 계단 폭 1m + 이웃 경계에서 50cm(피난 계단 기준)만큼 그쪽 건물을 줄여 대지 안에 자리를 낸다.
        // 옆이면 이웃 쪽 변(모퉁이 필지는 옆길이 아닌 쪽), 길 쪽 끝에서 오르기 시작한다. 옆에 자리가 안 나면 뒤.
        const rs = mulberry32(lot.seed ^ 0x77e1), wants = (lot.type === 'zakkyo' && lot.floors >= 3 && rs() < 0.55 && !lot.abut) || (lot.type === 'mansion' && rs() < 0.85);
        let plan = -1, from = null;
        if (wants) {
          const sw = lot.fp ? 2.35 : 1.6, side = rs() < 0.5 && uB - uA - sw >= 5, right = !lot.corner && rs() < 0.5;
          if (side) { if (right) { uB -= sw; plan = 1; from = 0; } else { uA += sw; plan = 3; from = 1; } } // 1번 변은 앞→뒤, 3번 변은 뒤→앞으로 놓여 있다
          else if (lot.D - lot.sb - sw >= 7 && lot.hug === undefined) { gb = Math.max(gb, sw); plan = 2; from = null; } // 뒤 변에 붙는 건물(hug)은 뒤 계단을 안 단다
        }
        // 「반지하 차고」: 앞 땅이 낮은 쪽 끝에 칸을 잡고 집을 그 옆으로 비킨다(모퉁이 필지는 옆길 반대쪽)
        if (house && lot.tier !== undefined && !lot.corner && lot.u1 - lot.u0 >= GARAGE.lot && lot.D >= GARAGE.d + 1.5) {
          const rg = mulberry32((lot.seed ^ 0x6a2f) >>> 0), pick = rg(), open = rg() < GARAGE.open, gat = u => G(lot.o[0] + lot.t[0] * u, lot.o[1] + lot.t[1] * u);
          const left = gat(lot.u0 + 1.8) <= gat(lot.u1 - 1.8), g0 = left ? lot.u0 + 0.2 : lot.u1 - 0.2 - GARAGE.w, g1 = g0 + GARAGE.w;
          let fl = -1e9; for (let k = 0; k <= 4; k++) fl = Math.max(fl, gat(g0 + (GARAGE.w * k) / 4));
          const a2 = left ? Math.max(uA, g1 + 0.3) : uA, b2 = left ? uB : Math.min(uB, g0 - 0.3);
          if (gy - fl >= GARAGE.min && pick < GARAGE.p && b2 - a2 >= GARAGE.house) { uA = a2; uB = b2; lot.garage = { u0: g0, u1: g1, d: GARAGE.d, fl, open }; }
        }
        if (house && uB - uA > (lot.fp ? houseW(T) : HOUSE_W)) { const ex = uB - uA - (lot.fp ? houseW(T) : HOUSE_W), gt9 = u => G(lot.o[0] + lot.t[0] * u, lot.o[1] + lot.t[1] * u); if (lot.shal ? gt9(uA + 1.5) < gt9(uB - 1.5) /* 얕은 비탈 땅은 앞 길이 높은 쪽에 붙인다: 문 앞 계단이 짧아진다(2026-12-28) */ : lot.corner || mulberry32((lot.seed ^ 0x4c11) >>> 0)() < 0.5) uA += ex; else uB -= ex; } // 「필지 가」 넓은 필지의 집: 한쪽에 옆마당을 둔다(모퉁이 필지는 옆길 반대쪽)
        if (lot.fp) { const d = Math.min(lot.D - lot.sb - gb, lot.bd ?? 22), k = 2.8; if (uB - uA > d * k) { const ex = uB - uA - d * k; if (lot.corner || lot.seed & 4) uA += ex; else uB -= ex; } lot.bd = Math.min(d, (uB - uA) * 3.2); tall(lot, Math.min(uB - uA, lot.bd), uB - uA <= lot.bd); }
        const thin9 = opt.world && house ? 4.5 : lot.abut ? 2.9 : 5; /* 집의 깊이는 두 칸 반(4.55m)까지 */ if (opt.world && lot.bd < 5.05 && lot.D - lot.sb - gb >= thin9) lot.bd = 5.05; const w = uB - uA, d = Math.min(lot.D - lot.sb - gb, lot.bd ?? (house ? 12 : 22)) /* 새 도시는 bd = 덮는 몫에서 */; if (w < 3.2 || d < thin9) { delete lot.garage; lot.open = 'vacant'; lot.h = 0; stats.빈터++; continue; } // 「필지 가」 건물 깊이는 필지마다 다르다(lot.bd). 남는 뒤는 마당
        const cu = (uA + uB) / 2, cv = lot.hug !== undefined ? lot.D - lot.hug - d / 2 : lot.sb + d / 2 /* hug: 「선로 옆 필지」 건물을 필지 뒤(뒤 변)에서 hug(m)에 붙인다. 앞은 마당 */, base = { cx: lot.o[0] + lot.t[0] * cu - lot.n[0] * cv, cy: lot.o[1] + lot.t[1] * cu - lot.n[1] * cv, rot: Math.atan2(lot.n[0], -lot.n[1]), w, d, floors: lot.floors, fh: lot.fh, type: lot.type, seed: lot.seed, hw: lot.hw, corner: lot.corner };
        const probe = makeBuilding({ ...base, sides: [0, 1, 2, 3].map(() => ({ kind: 'free' })) });
        b = makeBuilding({ ...base, sides: probe.edges.map(e => sideOf(lot, e)) });
        b.stairPlan = plan; b.stairFrom = from ?? 0; if (lot.fp) sideRoads(lot, b);
        if (!lot.walk) { b.edges[0].nostair = true; if (lot.corner) b.edges[1].nostair = true; }
        if (lot.flag) { b.noShop = true; b.entrySide = lot.flag.g0 - lot.u0 < lot.u1 - lot.flag.g1 ? FLAG_ENTRY[0] : FLAG_ENTRY[1]; } // 깃대 필지의 집: 가게를 내지 않고, 현관은 깃대가 닿는 쪽 끝에 낸다(「정리」)
      } else {
        const ds = lot.sd.map(x => (x === 'nb' ? 0.15 : lot.sb)), ring = insetEach(lot.poly, ds); if (!ring || ringArea(ring) < 30) { lot.open = 'vacant'; lot.h = 0; stats.빈터모퉁이++; continue; } // 「빈터 표시」(2026-12-13, 예오스: 건물 없는 모퉁이에도 빈터 표시) 건물이 안 들어가는 모퉁이 필지도 빈터다(바닥과 울타리는 ground.js·anko.js)
        // 앞 변이 0번이 되게 돌린다
        const k = lot.front, rot = a => a.slice(k).concat(a.slice(0, k)), sd = rot(lot.sd), ring2 = rot(ring), nn = ring2.length;
        const mk = sides => makeBuildingPoly({ ring: ring2, front: 0, corner: sd.indexOf(lot.other), chamfer: sd.indexOf('cut'), sides, floors: lot.floors, fh: lot.fh, type: lot.type, seed: lot.seed });
        const roadSide = x => (x === 'cut' ? { kind: 'cut', hw: lot.hw } : { kind: 'road', hw: x.hw, nostair: !x.walk });
        const probe = mk(sd.map(x => (x === 'nb' ? { kind: 'free' } : roadSide(x))));
        b = mk(sd.map((x, i) => (x === 'nb' ? sideOf(lot, probe.edges[i]) : roadSide(x))));
        if (nn !== 4 || Math.abs(b.edges[0].k1 - 1) > 0.02) stats.네모아님++;
        b.stairPlan = -1; // 모퉁이 필지는 옆이 이웃에 바짝 붙어 있어 계단을 달지 않는다
      }
      for (const z9 of [...(BL || [b]), ...EX]) { b = z9; if (opt.poles && !b.inner) { const [cx, cy] = b.cen || [0, 0], P9 = opt.poles.filter(p => Math.abs(p[0] - cx) < 40 && Math.abs(p[1] - cy) < 40); if (P9.length) b.polePts = P9; } /* 문 앞에 전봇대가 안 오게(kit/build.js pole9) */ if (opt.world) { openView(lots, lot, b); for (const e of b.edges) { if (e.i === (b.front || 0) || !(e.roadDist < 9)) continue; let hi = -1e9, lo = 1e9; for (const f of [0.1, 0.5, 0.9]) { const h9 = G(e.p[0] + e.t[0] * e.len * f + e.n[0] * (e.roadDist + 0.6), e.p[1] + e.t[1] * e.len * f + e.n[1] * (e.roadDist + 0.6)); hi = Math.max(hi, h9); lo = Math.min(lo, h9); } if (hi - gy > 0.6 || gy - lo > 0.6) { e.roadDist = Infinity; e.hw = 0; if (b.type !== 'house') { e.view = true; if (e.len >= 8 && b.floors >= 3) { e.face = 7.5; e.fhw = 0; e.clear = 6; e.open = true; e.blockH = 0; } } /* 길에서 다 보이는 벽이라 창은 앞처럼 낸다 */ if (b.cornerEdge === e.i) b.cornerEdge = -1; } } } /* 바닥보다 60cm 넘게 높거나 낮은 옆길 쪽에는 문도 가게도 없다(2026-12-27: 옹벽을 마주 보는 가게 문이 있었고, 3m 옹벽 위에 계단 없는 유리 가게가 섰다) */ b.slant = b.wingSide || b.inner ? null : lot.slant;
      if (opt.world) { const ok = lot.kon >= 0 && b.cornerEdge >= 0 && b.edges[b.front || 0].len >= 6 && b.edges[b.cornerEdge].len >= 4; b.konSite = ok; b.konBrand = ok ? lot.kon : -1; b.noKon = !ok; } // 새 도시: worldlots.js가 고른 필지만
      else if (opt.konAt) { const P = lot.poly, br = (lot.kind === 'poly' || lot.corner) ? opt.konAt([P.reduce((a, q) => a + q[0], 0) / P.length, P.reduce((a, q) => a + q[1], 0) / P.length]) : -1; b.konSite = br >= 0; b.konBrand = br; b.noKon = br < 0; } // 「편의점 간격」 도시: 정해 둔 자리(citygen.js konAt)의 모퉁이 건물만
      else if (lot.kind === 'poly' || lot.corner) b.noKon = mulberry32(lot.seed ^ 0x2f6b)() < (lot.walk ? 0.5 : 0.85); // 편의점은 모퉁이 둘 중 하나쯤, 주택가 모퉁이는 드물게
      if (opt.world && !lot.flag && gy - gmin > 1) { b.noShop = true; b.noKon = true; b.konSite = false; } // 앞 땅보다 1m 넘게 솟은 앞면에는 가게를 안 낸다(옹벽 위 유리 가게가 된다). 문과 계단만
      b.avoid = done.filter(x => x.lot !== lot && touching(x.lot.poly, lot.poly)).map(x => x.look); // 「이웃 건물」 맞닿은 건물의 벽 색·무늬는 피한다
      if (opt.world) b.multi = b.world = true; // 1층을 여러 가게로(buildings/rules2-base.js tenants)
      if (lot.street) { b.street = lot.street; b.mk = lot.mk; }
      if (opt.far) { b.lot = lot; done.push({ lot, look: opt.far(b, gy, !!opt.world && KIT_ON) }); continue; }
      if (lot.street) { b.street = lot.street; b.mk = lot.mk; }
      b.lot = lot; const st = (opt.world && KIT_ON && out.lace ? generateKit : generate)(b, out); done.push({ lot, look: st.look }); opt.lod?.(b, gy, !!opt.world && KIT_ON);
      b.lot = lot; b.st = st; b.bk = bl.i; bs.push(b); lights.push(...st.lights);
      for (const d of st.signs) signs.push({ ...d, gy, y0: d.y0 + gy, y1: d.y1 + gy, bi: bs.length - 1, bk: bl.i });
      for (const l of st.lights) l.gy = gy;
      if (!b.inner) for (const d of st.doors) { const e = d.e, P = t => [e.p[0] + e.t[0] * t, e.p[1] + e.t[1] * t]; doors.push({ lot, kind: d.kind, p0: P(d.a), p1: P(d.c), q0: d.pa !== undefined ? P(d.pa) : null, q1: d.pc !== undefined ? P(d.pc) : null, n: e.n }); }
      const r = b.ring; for (let i = 0; i < r.length; i++) segs.push([r[i], r[(i + 1) % r.length]]);
      if (st.stair >= 0) { const e = b.edges[st.stair], o = b.world ? 1.9 : 1.05; segs.push([[e.p[0] + e.n[0] * o, e.p[1] + e.n[1] * o], [e.q[0] + e.n[0] * o, e.q[1] + e.n[1] * o]]); }
      if (st.stair >= 0) stats[st.stair === 2 ? '계단뒤' : '계단옆']++;
      if (!b.rect) stats.예전생성++; if (lot.flag) stats.깃대++;
      stats.건물++; stats.유형[lot.type] = (stats.유형[lot.type] || 0) + 1; if (st.konbini) stats.편의점++; if (st.shop) stats.가게++; if (st.setback) stats.물린건물++;
      } }
  }
  for (const k in out) out[k].dy = 0;
  stats.안코 = ankos.length; stats.요코초 = ankos.filter(a => a.yoko).length; stats.골목모양 = ankos.reduce((m, a) => ((m[a.shape] = (m[a.shape] || 0) + 1), m), {}); stats.공원 = ankos.filter(a => a.slots.some(s => s.kind === 'park')).length;
  return { bs, lights, signs, segs, stats, lots: all, ankos, doors };
}
