// 초저녁 거리 실험용 규칙 (작업명세_초저녁거리.md 1단계, 2026-12-07).
// prototype/gen/rules.js를 복사해서 출발점으로 썼다. gen에서 뺐던 켜지는 창·가게 불빛·빛나는 간판을
// prototype/src/rules.js의 aux(켜지는 면 표시)를 참고해 되살렸다. 「초저녁」으로 표시한 곳이 gen/rules.js와 다른 곳이다.
// 그 밖의 「변경」「추가」 표시는 gen/rules.js가 src/rules.js와 다른 곳이다. 규칙과 수치는 전부 Claude가 임시로 잡은 것이다.
// 벽에 들어간 창과 가게, 층 띠·기둥·발코니·지붕 테두리는 코덱스가 만들었다(prototype/codex 숙제 1, 2026-12-08). 출입문·셔터·박공지붕 두께도 코덱스(숙제 2).
//
// 「초저녁」 aux(켜지는 면) 값의 뜻. 시각을 고정했으므로 src처럼 '켜지는 시점'이 아니라 '무엇으로 빛나는지'를 담는다.
//   0       꺼짐
//   0~0.5   창, 따뜻한 등 / 0.5~1 창, 흰 형광등 (소수 자리로 밝기를 흔든다)
//   0.001~0.010과 0.982~0.991은 점등된 일반 창이다. 층고와 실내 변형을 windows.js에서 푼다(7008 이상은 주택: 층고 270cm 기준).
//   1~1.6   가게 안, 따뜻한 등 / 1.6~2 가게 안, 흰 등
//   2~3     편의점 유리(밝은 흰빛)
//   3~4     「초저녁 2」 불 꺼진 창 유리(하늘이 비친다)
//   10 이상 세로 벽 재료. 정수부 10 벽돌, 11 작은 타일, 12 큰 판, 13 노출 콘크리트, 14 사이딩, 15 모르타르, 16 가로 타일, 17 콘크리트 블록(집 담), 18 간지석 옹벽, 19 오야석 옹벽, 20 차고 셔터(18~20은 lots/ground.js의 단 마감, 2026-12-13). 소수부 0.02~0.98은 건물별 치수와 색 변화.
//   음수    자기 색으로 빛남(간판·등·신호). 절댓값이 세기 배수.
//   1~3의 가게·편의점 유리는 main.js가 유리 너머에 방을 그린다(안쪽 조명·진열대 실루엣). 소수 자리가 가게마다 다른 빛의 색·밝기·배치를 고른다.
import { lin, pick, inset, pointInRing, shiftEdge, edgeOf, W, mixc, mulberry32, ringArea } from '../../src/util.js';
import { hip } from '../lots/foot.js';
import { P } from '../../src/palette.js';
import THREE from '../../src/three.js'; const { OctahedronGeometry, Vector3 } = THREE;

export const TYPES = [['house', '주택'], ['zakkyo', '잡거빌딩'], ['mansion', '맨션'], ['office', '오피스'], ['low', '저층 대형']];
export const EDGE_NAME = ['앞', '오른쪽', '뒤', '왼쪽'];
// 건물과 길, 건물과 붙은 이웃 사이의 틈(m). 원본에서 데이터로 잰 값의 가장 작은 경우에 맞췄다.
export const GAP = { road: 0.25, nb: 0.25 };

// 「변경」 원본은 건물마다 난수 줄기가 하나라서, 입력 하나를 바꾸면 상관없는 부위(옥상, 간판 등)까지 같이 바뀐다.
// 여기서는 시드에서 규칙별 줄기를 따로 뽑는다. 같은 입력과 같은 시드면 항상 같은 건물이 나온다.
function subSeed(seed, name) {
  let h = (seed | 0) ^ 0x9e3779b9;
  for (let i = 0; i < name.length; i++) { h = Math.imul(h ^ name.charCodeAt(i), 0x01000193); h ^= h >>> 13; }
  return h | 0;
}

/**
 * 「초저녁」 거리 위에 놓인 직사각형 대지 → 생성기가 읽는 건물.
 * gen은 원점에 앞이 남쪽인 한 채만 만들었지만, 여기서는 길을 따라 여러 채를 돌려 놓아야 해서
 * 평면을 회전·이동한 뒤 넘긴다. 변 순서는 그대로: 0 앞, 1 오른쪽(앞에서 볼 때), 2 뒤, 3 왼쪽.
 * lot = { cx, cy, rot(라디안, 0이면 앞이 남쪽), w, d, floors, fh, type, seed, hw(앞길 반폭), corner, sides:[{kind:'wall'|'free', h}] ×4 }
 */
export function makeBuilding(lot) {
  const { cx, cy, rot, w, d, floors, fh, type, seed, hw, corner, sides } = lot;
  const cs = Math.cos(rot), sn = Math.sin(rot), T = ([x, y]) => [cx + x * cs - y * sn, cy + x * sn + y * cs];
  const ring = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(T);
  const edges = ring.map((_, i) => edgeOf(ring, i));
  // clear: 앞이 트인 거리(원본은 6m까지만 잰다), roadDist: 길까지 거리, hw: 그 길의 반폭, blockH: 막고 선 이웃의 높이
  const set = (e, clear, roadDist, ehw, blockH) => { e.clear = clear; e.open = clear >= 1.0; e.roadDist = roadDist; e.hw = ehw; e.blockH = blockH; };
  edges.forEach((e, i) => {
    if (i === 0 || (i === 1 && corner)) set(e, 6, GAP.road, hw, 0); // 앞길, 길모퉁이면 오른쪽이 옆길
    else if (sides[i].kind === 'wall') set(e, GAP.nb, Infinity, 0, sides[i].h);
    else set(e, 6, Infinity, 0, 0);
  });
  const ru = [cs, sn], rv = [-sn, cs];
  const obb = w >= d ? { c: [cx, cy], u: ru, v: rv, hl: w / 2, hs: d / 2 } : { c: [cx, cy], u: rv, v: [-ru[0], -ru[1]], hl: d / 2, hs: w / 2 };
  return { seed, type, ring, edges, area: w * d, h: floors * fh, floors, fh, obb, rect: 1, cen: [cx, cy], front: 0, cornerEdge: corner ? 1 : -1 };
}

/**
 * 「도로망 2단계」(2026-12-11) 네모가 아닌 대지 → 생성기가 읽는 건물. 비스듬한 교차로의 모퉁이, 모퉁이를 깎은(隅切り) 대지에 쓴다.
 * lot = { ring(반시계, 건물 바닥 윤곽), front(앞 변 번호), corner(옆길 쪽 변 번호 또는 -1), chamfer(깎인 면의 변 번호 또는 -1),
 *         sides: 변마다 { kind: 'road'|'cut'|'wall'|'free', hw(길 반폭), h(붙은 이웃 높이), nostair }, floors, fh, type, seed }
 * 주택(house)과 맞배지붕은 네모를 전제로 만들어져서 여기로는 넘기지 않는다(rect: 0이라 맞배지붕은 꺼진다).
 */
/** 변의 구실: R 앞에서 오른쪽, K 뒤(앞과 마주 보는 긴 변), L 왼쪽. 네모면 1·2·3 */
const roles = (E, f, ch) => { const n = E.length, a = E[f].n; let K = -1, s = 0.3; E.forEach((e, i) => { if (i === f) return; const v = -(e.n[0] * a[0] + e.n[1] * a[1]) * Math.sqrt(e.len); if (v > s) { s = v; K = i; } }); if (K < 0) K = n >> 1; const R = ch === 1 && n > 4 ? 2 : 1, L = n - 1; return { R: R === K ? 1 : R, K, L }; };
export function makeBuildingPoly(lot) {
  const { ring, floors, fh, type, seed, front, corner = -1, chamfer = -1, sides } = lot, n = ring.length;
  const edges = ring.map((_, i) => edgeOf(ring, i));
  const set = (e, clear, roadDist, ehw, blockH) => { e.clear = clear; e.open = clear >= 1.0; e.roadDist = roadDist; e.hw = ehw; e.blockH = blockH; };
  edges.forEach((e, i) => {
    const sd = sides[i];
    if (sd.kind === 'road' || sd.kind === 'cut') { set(e, 6, GAP.road, sd.hw, 0); if (sd.kind === 'cut' || sd.nostair) e.nostair = true; }
    else if (sd.kind === 'wall') set(e, GAP.nb, Infinity, 0, sd.h);
    else set(e, 6, Infinity, 0, 0);
  });
  // 꼭짓점에서 꺾이는 각의 절반의 탄젠트: 안으로 물린 면(가게 유리)끼리 만나는 자리를 구할 때 쓴다(직각이면 1)
  const k = ring.map((_, i) => { const a = edges[(i - 1 + n) % n].t, b = edges[i].t; return Math.tan(Math.max(0, Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1])) / 2); });
  edges.forEach((e, i) => { e.k0 = k[i]; e.k1 = k[(i + 1) % n]; });
  const u = edges[front].t, v = [-u[1], u[0]], us = ring.map(p => p[0] * u[0] + p[1] * u[1]), vs = ring.map(p => p[0] * v[0] + p[1] * v[1]);
  const u0 = Math.min(...us), u1 = Math.max(...us), v0 = Math.min(...vs), v1 = Math.max(...vs), cu = (u0 + u1) / 2, cv = (v0 + v1) / 2, c = [u[0] * cu + v[0] * cv, u[1] * cu + v[1] * cv];
  const obb = u1 - u0 >= v1 - v0 ? { c, u, v, hl: (u1 - u0) / 2, hs: (v1 - v0) / 2 } : { c, u: v, v: [-u[0], -u[1]], hl: (v1 - v0) / 2, hs: (u1 - u0) / 2 };
  const cen = [ring.reduce((a, p) => a + p[0], 0) / n, ring.reduce((a, p) => a + p[1], 0) / n];
  return { seed, type, ring, edges, area: ringArea(ring), h: floors * fh, floors, fh, obb, rect: 0, cen, front, cornerEdge: corner, chamfer, E: roles(edges, front, chamfer), dep: v1 - v0 };
}

// 오피스와 점포는 층 단위, 맨션은 세대 단위로 점등한다. 같은 층의 다른 변도 같은 결정을 쓴다.
function roomLights(b, rng) {
  const rooms = new Map(), apartment = b.type === 'mansion';
  // 주택 0.62(2026-12-11, 예오스: 골목 주택이 초저녁에도 늘 어둡다. 저녁엔 대부분 집에 사람이 있다). 밤이 깊으면 daynight.js winOn이 줄인다
  const chance = { office: 0.44, zakkyo: 0.40, low: 0.38, house: 0.62, mansion: 0.35 }[b.type];
  return (yb, unit = 0) => {
    const key = Math.round(yb / b.fh) + '/' + (apartment || b.type === 'house' ? unit : 0);
    if (!rooms.has(key)) {
      let value;
      if (rng() >= chance) value = 3 + rng() * 0.99;
      else {
        // 문 유리의 기존 값과 구별되는 범위에 층고(cm)와 블라인드·조명 변형 16종을 담는다.
        const home = b.type === 'house';
        const cool = !home && rng() < (b.type === 'office' ? 0.82 : apartment ? 0.15 : 0.41);
        const style = home ? 7 + Math.floor(rng() * 5) : Math.floor(rng() * 16);
        // 주택은 7008(=16×438)부터(층고 270cm를 0으로): windows.js가 주택 창을 따로 밝힌다. 다른 건물은 6800 아래다
        const code = home ? 7008 + Math.max(0, Math.min(60, Math.round(b.fh * 100) - 270)) * 16 + style : Math.round(b.fh * 100) * 16 + style;
        value = (cool ? 0.982 : 0.001) + (code + 0.5) * 0.000001;
      }
      rooms.set(key, value);
    }
    return rooms.get(key);
  };
}

// 앞면과 글자는 signs.js에서 그린다. 몸통은 무광 금속색으로 통일한다.
function signBody(o, st, d) {
  o.sign.ebox(d.e, d.t0, d.t1, d.o0, d.o1, d.y0, d.y1, lin('#414451'));
  st.signs.push({ ...d, e: { p: d.e.p, t: d.e.t, n: d.e.n, len: d.e.len } });
}

// 편의점 1층(임시 규칙). 길모퉁이일 때만, 유형별 확률로 나온다.
const KON = {
  p: { house: 0, zakkyo: 0.5, mansion: 0.5, office: 0.3, low: 0.6 },
  minFront: 6, minSide: 4, minFh: 3.0, // 앞 6m, 옆 4m, 층고 3m는 돼야 들어간다
  wrap: 7,         // 옆길 쪽으로 감아 도는 길이(최대)
  panel: 1.8,      // 유리 한 장의 폭(대략)
  knee: 0.45,      // 유리 아래 턱 높이
  glassTop: 2.5,   // 유리 윗선(층고가 낮으면 층고-0.6)
  band: 0.8,       // 간판 띠 높이
  stripe: ['#d8352a', '#f2c230', '#2456a6', '#2f8f5b', '#ef7d22', '#e86b9a', '#2aa3a3'], // 띠의 색 줄(팔레트 sign에서 흰색·검정 제외)
};

// 같은 층의 모든 변과 창 옆면이 무늬 번호와 치수 변화를 공유한다.
/** 「이웃 건물」 목록에서 하나를 고르되, 피할 값(avoid)이면 목록에서 다음 것으로(난수는 한 번만 쓴다) */
function pickAv(rng, list, avoid) { const i0 = Math.floor(rng() * list.length); if (!avoid || !avoid.size) return list[i0]; for (let k = 0; k < list.length; k++) { const v = list[(i0 + k) % list.length]; if (!avoid.has(v)) return v; } return list[i0]; }
// avoid: 「이웃 건물」 맞닿은 건물의 무늬 번호(0은 민무늬)
function wallFinish(type, fh, rng, avoid = null) {
  if (type === 'house') {
    const upper = pickAv(rng, [14, 15, 16], avoid), ground = rng() < 0.34 ? 16 : upper;
    const v = 0.02 + rng() * 0.95;
    return { fh, ground: ground + v, upper: upper + v };
  }
  const choices = {
    office: [12, 12, 12, 13, 11], mansion: [11, 11, 10, 13, 13],
    zakkyo: [10, 11, 11, 12, 13], low: [10, 12, 12, 13],
  };
  if (rng() < 0.20 && !(avoid && avoid.has(0))) return { fh, ground: 0, upper: 0 };
  const upper = pickAv(rng, choices[type], avoid);
  const ground = rng() < 0.40 ? (upper === 12 ? 11 : 12) : upper;
  const v = 0.02 + 0.96 * rng();
  return { fh, ground: ground + v, upper: upper + v };
}

/** o = { form, win, roof, sign } (각각 Batch). 돌려주는 값: 이번 건물에 적용된 규칙 */
export function generate(b, o) {
  // 「초저녁」 lights: 바닥을 비추는 가게 불빛(선 광원) 목록. 바닥 조명을 구울 때 쓴다.
  const st = { setback: 0, gable: false, shop: false, awning: false, konbini: false, stair: -1, balcony: -1, vsign: 0, billboard: false, ribbon: false, lights: [], signs: [], doors: [], look: { wall: null, pat: 0 } }; // doors: 「땅 높이」 문 자리(변, 변 위의 범위, 종류). 모양에는 쓰지 않는다
  const R = name => mulberry32(subSeed(b.seed, name));
  const rl = R('lit');
  const F = b.floors, fh = b.fh, h = b.h, rc = R('color');
  // 「이웃 건물」(2026-12-11 밤) b.avoid = 맞닿은 건물들의 겉모습 [{ wall, pat }]. 벽 색과 벽 무늬를 그것과 다르게 고른다(고를 것이 남아 있으면)
  const avW = b.avoid?.length ? new Set(b.avoid.map(x => x.wall)) : null, avP = b.avoid?.length ? new Set(b.avoid.map(x => x.pat)) : null;
  const wallHex = pickAv(rc, P.walls[b.type], avW);
  const col = {
    wall: lin(wallHex), top: lin(pick(rc, P.roofTop)), tile: lin(pick(rc, P.tile)),
    glass: lin(pick(rc, P.glass)), frame: lin(pick(rc, P.frame)), stair: lin(pick(rc, P.stair)), awning: lin(pick(rc, P.awning)),
  };
  st.look.wall = wallHex;
  const home = b.type === 'house' ? { deck: null } : null;
  if (home) {
    const tint = R('house-paint');
    st.look.wall = pickAv(tint, ['#beb3a5', '#c7beb0', '#a3aaa2', '#ab988a', '#9da5ab', '#a99d83'], avW); col.wall = lin(st.look.wall);
    col.plinth = mixc(col.wall, lin('#716b61'), 0.60);
  }
  col.trim = mixc(col.wall, [1, 1, 1], 0.35);
  col.wallDark = mixc(col.wall, lin('#5a6274'), 0.25);
  const front = b.front >= 0 ? b.edges[b.front] : null;
  const side = b.cornerEdge >= 0 ? b.edges[b.cornerEdge] : null; // 「변경」 길모퉁이의 옆길 쪽 변

  // ── 1. 형태: 단(세트백) ──
  let tiers = [{ ring: b.ring, edges: b.edges, y0: 0, y1: h }];
  if (b.slant && front) {
    // 「도로망 2단계」 도로 사선 제한(조사_도시구획.md 4절): 층의 천장 높이가 사선(앞길 반대편 경계에서 기울기 k) 위로 나오면 그 층부터 앞면을 물린다.
    // b.slant = { W(앞길 폭), k(주거 1.25, 상업 1.5), s0(건물이 길에서 물러난 거리) }. 도로망의 건물만 이 값을 갖는다(기존 거리는 아래의 예전 규칙 그대로).
    const { W: roadW, k: sk, s0 } = b.slant, list = [];
    let ring = b.ring, shift = 0;
    for (let j = 0; j < F; j++) {
      const need = ((j + 1) * fh) / sk - roadW - 2 * s0, sft = need < 0.4 ? 0 : Math.ceil(need / 0.6) * 0.6;
      if (sft > shift) { const r = shiftEdge(b.ring, b.front, sft); if (r) { ring = r; shift = sft; } }
      const last = list[list.length - 1];
      if (last && last.ring === ring) last.y1 = (j + 1) * fh; else list.push({ ring, edges: ring === b.ring ? b.edges : copyEdges(ring, b.edges), y0: j * fh, y1: (j + 1) * fh });
    }
    list[list.length - 1].y1 = h; tiers = list; st.setback = tiers.length - 1;
  } else if ((b.type === 'zakkyo' || b.type === 'office') && F >= 5 && front && front.hw < 6.5 && b.ring.length <= 8) {
    // 좁은 길에 면한 높은 건물은 위층을 길 쪽에서 물린다(도로 사선 제한 흉내)
    const steps = F >= 8 ? 2 : 1, yA = (F - steps) * fh;
    let r = shiftEdge(b.ring, b.front, 1.8);
    if (r) {
      tiers = [{ ring: b.ring, edges: b.edges, y0: 0, y1: yA }];
      for (let s = 1; s <= steps && r; s++) {
        tiers.push({ ring: r, edges: copyEdges(r, b.edges), y0: yA + (s - 1) * fh, y1: yA + s * fh });
        r = s < steps ? shiftEdge(r, b.front, 1.8) : null;
      }
      tiers[tiers.length - 1].y1 = h; st.setback = tiers.length - 1;
    }
  }
  // 오피스 일부는 뒤쪽 꼭대기 층에만 테라스를 낸다. 거리 쪽 간판과 앞선은 그대로다.
  const upper = R('roof-upper');
  let rearTerrace = false;
  if (b.type === 'office' && front && F >= 6 && b.ring.length === 4 && !st.setback && upper() < 0.24) {
    const ring = shiftEdge(b.ring, (b.front + 2) % 4, 1.0 + upper() * 0.72);
    if (ring) {
      tiers[0].y1 = h - fh;
      tiers.push({ ring, edges: copyEdges(ring, b.edges), y0: h - fh, y1: h });
      st.setback = 1;
      rearTerrace = true;
    }
  }
  // 변마다 개구부를 모아 두고 유리와 틀이 모두 정해진 뒤 남은 벽만 채운다.
  o = { ...o, light: roomLights(b, R('rooms')), cuts: new Map(), entry: null, finish: wallFinish(b.type, fh, R(home ? 'house-material' : 'material'), avP) };
  st.look.pat = Math.floor(o.finish.upper);
  const top = tiers[tiers.length - 1];
  const gable = b.type === 'low' && b.rect >= 0.8 && b.obb.hs < 7 && R('gable')() < 0.8;
  const profile = home || gable ? null : ROOF_PROFILE[b.type];
  const edgeStyle = profile ? Math.floor(R('roof-edge')() * 3) : 0;
  const par = profile ? profile.parapet[edgeStyle] : 0;

  for (const t of tiers) o.form.cap(t.ring, t.y1, col.top);
  if (profile) parapet(o.form, top.ring, top.y1, par, edgeStyle, col, o.finish.upper);
  if (home) st.gable = houseRoof(o.form, b, col, o.finish.upper, R('house-roof'), R('house-roof-material'));
  else if (gable) { gableRoof(o.form, b, col, o.finish.upper); st.gable = true; }

  // ── 무엇을 어느 변에 붙일지 먼저 정한다 ──
  const rShop = R('shop'), rStair = R('stair'), shopRoll = rShop(), stairRoll = rStair();
  // 「추가」 편의점: 길모퉁이일 때만. 편의점이 되면 일반 점포 규칙은 건너뛴다. b.noKon: 「도로망」 모퉁이마다 서지 않게 lots.js가 솎는다
  const konbini = !!(front && side && !b.noKon && front.len >= KON.minFront && side.len >= KON.minSide && fh >= KON.minFh && (b.konSite ? KON.p[b.type] > 0 : R('konbini')() < KON.p[b.type])); // b.konSite: 「편의점 간격」 도시가 정해 둔 자리면 유형이 되는 한 편의점
  // 「초저녁」 번화가라서 1층 가게 확률을 올리고, 오피스·맨션 1층에도 가게가 들어설 수 있게 했다.
  const SHOP_P = { zakkyo: 0.92, house: 0.4, low: 0.95, office: 0.6, mansion: 0.55 };
  const shop = !konbini && !b.noShop && !!front && front.roadDist <= 2.5 && front.len >= 3 && shopRoll < SHOP_P[b.type];
  let balEdge = null, stairEdge = null;
  if (b.type === 'mansion') {
    let s0 = 0;
    for (const e of b.edges) { if (!e.open || e.clear < 1.6 || e.len < 6) continue; const s = e.len * (1 + 0.4 * Math.max(0, -e.n[1])); if (s > s0) { s0 = s; balEdge = e; } }
  }
  // 「초저녁」 세트백과 외부 계단이 겹치면 계단이 허공에 서는 알려진 문제가 있어서, 세트백이 있으면 계단을 달지 않는다.
  if (b.stairPlan !== undefined) {
    // 「도로망」(2026-12-11, 예오스: 계단이 보도를 침범한다. 옆과 뒤를 섞는다) 계단 자리는 lots.js가 대지 안에 미리 비워 두고 변 번호로 넘긴다(-1이면 없음).
    // 계단은 대지 안에만 선다(건축기준법 44조). 옆이면 길 쪽 끝에서 오르기 시작해 대지 안쪽으로 올라간다. 앞면을 물린 건물은 옆 계단이 허공에 뜨므로 뒤만 된다.
    const e = b.stairPlan >= 0 ? b.edges[b.stairPlan] : null;
    if (e && (!st.setback || b.stairPlan === 2) && e !== balEdge) stairEdge = e;
  } else if (!st.setback && ((b.type === 'zakkyo' && F >= 3 && stairRoll < 0.55) || (b.type === 'mansion' && stairRoll < 0.85))) {
    let s0 = 0;
    for (const e of b.edges) {
      if (e === front || e === balEdge || e.clear < 1.4 || e.len < 3.6 || e.nostair) continue; // nostair: 「도로망」 보도 없는 길과 깎인 면에는 계단을 내지 않는다
      if (e.roadDist < 1.2 && e.hw < 3) continue; // 좁은 길을 막지 않는다
      if (konbini && e === side) continue; // 「추가」 편의점 유리 앞에는 계단을 세우지 않는다
      const s = e.len + (e.roadDist === Infinity ? 3 : 0); if (s > s0) { s0 = s; stairEdge = e; }
    }
  }

  // ── 1. 형태: 점포 개구부·차양, 발코니, 바깥 계단 ──
  if (konbini) {
    st.konbini = true;
    if (b.chamfer >= 0 || side.i !== (front.i + 1) % b.edges.length || Math.abs((front.k1 ?? 1) - 1) > 0.02) konbiniBent(o, b, front, side, fh, R('konbini-form'), balEdge === front || balEdge === side, st, col); // 「도로망」 깎인 모퉁이, 직각이 아닌 모퉁이
    else { st.kbrand = b.konBrand ?? -1; konbiniFloor(o, front, side, fh, R('konbini-form'), balEdge === front || balEdge === side, st, col); } // kbrand: 「편의점 간격」 도시가 정한 브랜드
  } else if (shop) {
    st.shop = true;
    const e = front, t0 = 0.35, t1 = e.len - 0.35;
    st.doors.push({ e, a: (t0 + t1) / 2 - Math.min(0.8, (t1 - t0) / 2), c: (t0 + t1) / 2 + Math.min(0.8, (t1 - t0) / 2), kind: 'shop' }); // 가게는 문을 따로 그리지 않는다. 유리 가운데 1.6m를 문 자리로 본다
    // 「초저녁」 불 켜진 가게: 유리면이 가게 안 불빛으로 빛나고, 앞 보도를 비추는 선 광원을 하나 남긴다.
    const shopLit = rl() < 0.93 ? 1 + (Math.floor(rl() * 64) + 0.5) / 64 : 0, gTop = Math.min(2.5, fh - 0.5);
    storefront(o, e, t0, t1, gTop, col);
    if (shopLit) {
      o.form.aux = shopLit; o.form.erect(e, t0, t1, STEP, gTop, -SHOP_DEPTH, lin(P.shopDark)); o.form.aux = 0;
      st.lights.push({ a: o.form.pt(e, t0 + 0.3, 0.6), b: o.form.pt(e, t1 - 0.3, 0.6), h: gTop * 0.55, kind: 'shop', key: shopLit });
    } else shutter(o.form, e, t0, t1, gTop, col, R('shutter'));
    if (rShop() < 0.7) { // 차양
      st.awning = true;
      const a = o.form.pt(e, t0 - 0.1, 0.02), c = o.form.pt(e, t1 + 0.1, 0.02), a2 = o.form.pt(e, t0 - 0.1, 0.95), c2 = o.form.pt(e, t1 + 0.1, 0.95);
      const yw = Math.min(2.75, fh - 0.3), yo = yw - 0.38;
      o.form.quadUp(W(a, yw), W(c, yw), W(c2, yo), W(a2, yo), col.awning);
      o.form.vquad(a2, c2, yo - 0.18, yo, col.awning);
    }
    if (fh >= 3.0) {
      const y0 = Math.min(2.85, fh - 0.25), y1 = Math.min(y0 + 0.75, fh + 0.35);
      signBody(o, st, { kind: 'band', e, t0, t1, o0: 0.02, o1: 0.14, y0, y1, lit: rl() < 0.92, key: shopLit }); // key: 유리 안의 가게 종류(rooms.js shopKind)와 간판 업종을 맞춘다
    }
  } else if (front && home && front.len >= 3) {
    houseEntry(o, b, front, col, R('house-entry'), R('house-porch-life'));
    st.doors.push({ e: front, a: o.entry[0], c: o.entry[1], pa: o.porch[0], pc: o.porch[1], kind: 'house' });
  } else if (front) {
    const center = Math.min(front.len - 1.6, 0.6 + R('door')() * Math.max(0, front.len - 2.4)) + 0.65;
    entrance(o, front, b.type, center, col, R('entry-lit'));
    st.doors.push({ e: front, a: o.entry[0], c: o.entry[1], kind: b.type });
  }
  if (front && home && F >= 2) {
    const deck = R('house-veranda'), life = R('house-life');
    if (!shop && front.len > 4.6 && deck() < 0.64) {
      const span = Math.min(front.len - 1.1, 2.10 + deck() * 1.68);
      const a = 0.54 + (front.len - span - 1.08) * deck();
      home.deck = { a, c: a + span, y: fh, d: 0.62 + deck() * 0.20 };
      st.balcony = front.i;
      houseVeranda(o.form, front, home.deck, col, life);
    }
    const equipment = R('house-ac');
    if (front.len > 3.8 && equipment() < (home.deck ? 0.48 : 0.84)) {
      const margin = 0.58, width = 0.66 + equipment() * 0.13;
      const spots = [margin, front.len - margin - width];
      const clear = spots.filter(a => !home.deck || a > home.deck.c + 0.18 || a + width < home.deck.a - 0.18);
      if (clear.length) {
        const a = pick(equipment, clear), band = st.signs.find(d => d.kind === 'band');
        const y = Math.max(fh + 0.19, (band?.y1 || 0) + 0.12);
        home.ac = { a, c: a + width, high: y + 0.39 };
        houseAC(o.form, front, a, width, y);
      }
    }
  }
  if (balEdge) { st.balcony = balEdge.i; balconies(o, b, balEdge, col, R('balcony'), st); }
  if (stairEdge && stair(o.form, b, stairEdge, col, rStair, b.stairPlan !== undefined ? b.stairFrom : null)) st.stair = stairEdge.i; else stairEdge = null;

  // ── 2. 창문·층 구분 ──
  const homeWin = R('house-window');
  const rw = R('win'), ribR = rw(), pitch = 2.0 + rw() * 0.8;
  const ribbon = st.ribbon = (b.type === 'zakkyo' || b.type === 'office') && ribR < 0.55;
  for (const t of tiers) {
    const k0 = Math.round(t.y0 / fh), k1 = Math.round(t.y1 / fh);
    for (const e of t.edges) {
      if (e.len < 1.7 || (stairEdge && e.i === stairEdge.i)) continue;
      const isFront = e.i === b.front, onRoad = e.roadDist <= 3.5;
      for (let k = k0; k < k1; k++) {
        const yb = k * fh;
        if (k === 0 && isFront && (shop || konbini)) continue;
        if (k === 0 && konbini && (e.i === b.cornerEdge || e.i === b.chamfer)) continue; // 「추가」 편의점의 옆길 쪽 1층(「도로망」 깎인 면도)
        const exposed = e.open || yb + 1 > e.blockH + 0.3;
        if (!exposed) continue;
        if (!e.open && rw() < 0.85) continue; // 이웃 위로 드러난 경계벽은 대부분 민벽
        if (e === balEdge) { if (k === 0) winGrid(o, e, yb, { w: 1.5, hg: 1.2, sill: 0.95, pitch: 3.2 }, col); continue; }
        if (home) {
          if (!onRoad && homeWin() < 0.42) continue;
          winHouse(o, e, yb, fh, col, home, homeWin);
        } else if (b.type === 'zakkyo' || b.type === 'office') {
          if (onRoad || b.type === 'office') { if (ribbon) winRibbon(o, e, yb, fh, col, k === 0 && isFront, b.type === 'office'); else winGrid(o, e, yb, { w: pitch * 0.62, hg: fh - 1.55, sill: 0.95, pitch }, col); }
          else if (rw() < 0.7) winGrid(o, e, yb, { w: 0.8, hg: 0.9, sill: 1.1, pitch: 3.4 }, col);
        } else if (b.type === 'mansion') {
          winGrid(o, e, yb, { w: 0.9, hg: 1.0, sill: 1.05, pitch: 2.9 }, col);
        } else { // low
          if (onRoad) winGrid(o, e, yb, { w: 1.8, hg: 1.3, sill: 0.9, pitch: 3.0 }, col); else if (rw() < 0.5) winGrid(o, e, yb, { w: 0.9, hg: 0.8, sill: 1.3, pitch: 4 }, col);
        }
      }
    }
  }

  // ── 돌출 간판과 벽 부착 간판 ──
  const rv = R('vsign'), vRoll = rv(), size = R('sign-size'), glow = R('sign-lit');
  const limit = (rearTerrace ? h : tiers[0].y1) - 0.30, band = st.signs.find(d => d.kind === 'band');
  const first = Math.max(fh + 0.14, (band?.y1 || 0) + 0.32);
  if (front && front.roadDist <= 2.5 && (b.type === 'zakkyo' ? vRoll < 0.75 : b.type === 'house' ? shop && vRoll < 0.3 : b.type === 'office' && vRoll < 0.3)) {
    const e = front, tc = rv() < 0.5 ? e.len - 0.30 : 0.30;
    const half = 0.085 + 0.086 * size(), reach = 0.93 + size() * 0.53;
    const tall = size() < 0.37, gap = 0.10 + 0.09 * size();
    const step = tall ? Math.min(limit - first, 4.6 + size() * 3.4) : Math.min(fh, 1.65 + size() * 1.30);
    const count = tall ? 1 : Math.min(6, 2 + Math.floor(size() * Math.max(1, F - 1)));
    for (let i = 0; i < count; i++) {
      const y0 = first + i * step, y1 = Math.min(y0 + step - gap, limit);
      if (y1 - y0 < 1.38) break;
      signBody(o, st, { kind: 'vsign', e, t0: tc - half, t1: tc + half, o0: 0.22, o1: reach,
        y0, y1, floor: Math.min(F, i + 2), lit: glow() < 0.91 });
      st.vsign++;
    }
  }
  // 층 띠 위와 다음 창턱 사이의 벽만 쓴다. 모퉁이 돌출 간판 양쪽에 여백을 남긴다.
  const flat = R('wall-sign');
  if (front && b.type === 'zakkyo' && F >= 3 && front.len > 4.5 && flat() < 0.62) {
    const k = 2 + Math.floor(flat() * Math.min(2, F - 2)), y0 = k * fh + 0.18;
    const w = Math.min(front.len - 1.4, 3.0 + flat() * 3.6), x = 0.7 + flat() * (front.len - w - 1.4);
    if (y0 + 0.62 < limit) signBody(o, st, { kind: 'flat', e: front, t0: x, t1: x + w, o0: 0, o1: 0.095,
      y0, y1: y0 + 0.62, floor: k + 1, lit: glow() < 0.87 });
  }
  const rb = R('billboard'), bRoll = rb();
  let board = null;
  if (!gable && front && F >= 4 && front.hw >= 4.5 && (b.type === 'zakkyo' || b.type === 'office') && bRoll < 0.4) {
    const e = top.edges[b.front], L = Math.min(e.len - 1, 7.5);
    if (L >= 3) {
      st.billboard = true;
      const t0 = (e.len - L) / 2, y0 = top.y1 + (b.type === 'office' ? 1.0 : 0.7) + 0.9, y1 = y0 + 2.4 + rb() * 1.2;
      const plate = { kind: 'board', e, t0, t1: t0 + L, o0: -0.65, o1: -0.55, y0, y1, lit: glow() < 0.92 };
      signBody(o, st, plate);
      const space = Math.max(...top.ring.map(p => (e.p[0] - p[0]) * e.n[0] + (e.p[1] - p[1]) * e.n[1]));
      board = { ...plate, depth: Math.min(1.28, space - 0.45) };
      billboardFrame(o.roof, board, top.y1, R('roof-board-frame'));
    }
  }
  if (profile) rooftop(o.roof, b, top, col, edgeStyle, st.stair, board, R);
  else if (gable) {
    const aerial = R('roof-aerial');
    if (aerial() < 0.55) antenna(o.roof, b, aerial);
  }
  const belt = 0.15 + R('belt')() * 0.13;
  for (const t of tiers) for (const e of t.edges) {
    const nearby = st.signs.filter(d => d.lit && d.kind !== 'board' && d.e.p === e.p);
    wall(o, e, t.y0, t.y1 + (t === top ? par : 0), col, nearby);
    if (e.open && e.roadDist <= 3.5) facade(o, b, t, e, col, st, belt, gable, par);
  }
  return st;
}

/**
 * 「먼 건물」(2026-12-16) 건물 하나를 멀리서 보는 꼴로 B(city/farbuild.js FarBatch)에 넣는다. generate와 같은 난수 줄기를 써서 벽 색·단 물림·지붕·띠창인지·창 간격·가게 불빛이 가까이 갔을 때와 같다.
 * generate의 해당 줄을 고치면 여기도 같이 고칠 것. 돌려주는 값은 이웃 건물이 색을 피하는 데 쓰는 겉모습
 */
export function farBuild(B, b) {
  const R = name => mulberry32(subSeed(b.seed, name)), F = b.floors, fh = b.fh, h = b.h, rc = R('color'), ty = { house: 0, zakkyo: 1, mansion: 2, office: 3, low: 4 }[b.type], home = b.type === 'house';
  const avW = b.avoid?.length ? new Set(b.avoid.map(x => x.wall)) : null, avP = b.avoid?.length ? new Set(b.avoid.map(x => x.pat)) : null; let wallHex = pickAv(rc, P.walls[b.type], avW); const col = { wall: lin(wallHex), top: lin(pick(rc, P.roofTop)), tile: lin(pick(rc, P.tile)), glass: lin(pick(rc, P.glass)), frame: lin(pick(rc, P.frame)) };
  if (home) { wallHex = pickAv(R('house-paint'), ['#beb3a5', '#c7beb0', '#a3aaa2', '#ab988a', '#9da5ab', '#a99d83'], avW); col.wall = lin(wallHex); col.plinth = mixc(col.wall, lin('#716b61'), 0.60); }
  col.trim = mixc(col.wall, [1, 1, 1], 0.35); col.wallDark = mixc(col.wall, lin('#5a6274'), 0.25);
  const front = b.front >= 0 ? b.edges[b.front] : null, side = b.cornerEdge >= 0 ? b.edges[b.cornerEdge] : null; let tiers = [{ ring: b.ring, edges: b.edges, y0: 0, y1: h }];
  if (b.slant && front) {
    const { W: roadW, k: sk, s0 } = b.slant, list = []; let ring = b.ring, shift = 0;
    for (let j = 0; j < F; j++) { const need = ((j + 1) * fh) / sk - roadW - 2 * s0, sft = need < 0.4 ? 0 : Math.ceil(need / 0.6) * 0.6; if (sft > shift) { const r = shiftEdge(b.ring, b.front, sft); if (r) { ring = r; shift = sft; } } const last = list[list.length - 1]; if (last && last.ring === ring) last.y1 = (j + 1) * fh; else list.push({ ring, edges: ring === b.ring ? b.edges : copyEdges(ring, b.edges), y0: j * fh, y1: (j + 1) * fh }); }
    list[list.length - 1].y1 = h; tiers = list;
  }
  const fin = wallFinish(b.type, fh, R(home ? 'house-material' : 'material'), avP), top = tiers[tiers.length - 1], gable = b.type === 'low' && b.rect >= 0.8 && b.obb.hs < 7 && R('gable')() < 0.8, profile = home || gable ? null : ROOF_PROFILE[b.type], par = profile ? profile.parapet[Math.floor(R('roof-edge')() * 3)] : 0;
  for (const t of tiers) B.cap(t.ring, t.y1, col.top);
  if (home && b.shape) { const rm = R('house-roof-material'); const paint = [['#634944', '#80584d', '#444250'], ['#535a64', '#656470', '#514e4b'], ['#4c6264', '#685453', '#465469']]; polyRoof(B, b.ring, b.h, 0.42, lin(pick(rm, pick(rm, paint))), col.trim); } else if (home) houseRoof(B, b, col, 0, R('house-roof'), R('house-roof-material')); else if (gable) gableRoof(B, b, col, 0); B.aux = 0;
  const konbini = !!(front && side && !b.noKon && front.len >= KON.minFront && side.len >= KON.minSide && fh >= KON.minFh && (b.konSite ? KON.p[b.type] > 0 : R('konbini')() < KON.p[b.type]));
  const SHOP_P = { zakkyo: 0.92, house: 0.4, low: 0.95, office: 0.6, mansion: 0.55 }, shop = !konbini && !b.noShop && !!front && front.roadDist <= 2.5 && front.len >= 3 && R('shop')() < SHOP_P[b.type], rl = R('lit'), shopLit = shop && rl() < 0.93 ? 1 + (Math.floor(rl() * 64) + 0.5) / 64 : 0;
  let bal = null; if (b.type === 'mansion') { let s0 = 0; for (const e of b.edges) { if (!e.open || e.clear < 1.6 || e.len < 6) continue; const s = e.len * (1 + 0.4 * Math.max(0, -e.n[1])); if (s > s0) { s0 = s; bal = e; } } }
  const rw = R('win'), ribR = rw(), pitch = 2.0 + rw() * 0.8, ribbon = (b.type === 'zakkyo' || b.type === 'office') && ribR < 0.55, sd = mulberry32(b.seed ^ 0x3a71)(), none = [1, 1, 1, 3], none0 = [0, 0, 0, 0];
  // 켜진 층(사무실·잡거·저층): roomLights와 같은 줄기를 같은 차례로 뽑아 층마다 여섯 자리(켜짐 1, 흰 등 2, 무늬 4~32)로 담는다. 네 층이 숫자 하나
  const lit = [0, 0, 0]; if (ty === 1 || ty === 3 || ty === 4) { const rr = R('rooms'), chance = { office: 0.44, zakkyo: 0.40, low: 0.38 }[b.type], seq = [], g0 = shop || konbini; for (const [ti, t] of tiers.entries()) { for (let k = Math.round(t.y0 / fh); k < Math.round(t.y1 / fh); k++) if (k || !g0) seq.push(k); if (!ti && g0) seq.push(0); }
    for (const k of seq) { let c = 0; if (rr() >= chance) rr(); else { const cool = rr() < (b.type === 'office' ? 0.82 : 0.41); c = 1 + (cool ? 2 : 0) + 4 * Math.floor(rr() * 16); } if (k < 12) lit[k >> 2] += c * 64 ** (k & 3); } }
  // 세로 간판: generate의 「돌출 간판」과 같은 자리와 크기. 글자는 멀어서 안 그리고 바탕색으로 빛난다(색은 진짜 간판과 다를 수 있다)
  { const rv = R('vsign'), vRoll = rv(), size = R('sign-size'), glow = R('sign-lit'), limit = tiers[0].y1 - 0.30, bandY = shop && fh >= 3 ? Math.min(Math.min(2.85, fh - 0.25) + 0.75, fh + 0.35) : 0, first = Math.max(fh + 0.14, bandY + 0.32);
    if (!B.nosign && front && front.roadDist <= 2.5 && (b.type === 'zakkyo' ? vRoll < 0.75 : home ? shop && vRoll < 0.3 : b.type === 'office' && vRoll < 0.3)) {
      const e = front, tc = rv() < 0.5 ? e.len - 0.30 : 0.30, half = 0.085 + 0.086 * size(), reach = 0.93 + size() * 0.53, tall = size() < 0.37, gap = 0.10 + 0.09 * size(), step = tall ? Math.min(limit - first, 4.6 + size() * 3.4) : Math.min(fh, 1.65 + size() * 1.30), count = tall ? 1 : Math.min(6, 2 + Math.floor(size() * Math.max(1, F - 1))), hue = mulberry32(b.seed ^ 0x51f3);
      for (let i = 0; i < count; i++) { const y0 = first + i * step, y1 = Math.min(y0 + step - gap, limit); if (y1 - y0 < 1.38) break; const on = glow() < 0.91, c = lin(pick(hue, ['#f2efe6', '#f2efe6', '#e8c33a', '#d8412f', '#2f6fc4', '#2f8f6f', '#b0305a'])); B.w = { p: e.p, t: e.t, f0: [on ? 10 : 11, 1, 0, 1], f1: none0, f2: none0, f4: none0 }; B.ebox(e, tc - half, tc + half, 0.22, reach, y0, y1, c); B.w = null; }
    } }
  for (const t of tiers) for (const e of t.edges) {
    const isF = e.i === b.front, onRoad = e.roadDist <= 3.5, y1 = t.y1 + (t === top ? par : 0); let mode = 0, g = none, skip = e.open ? 0 : 0.85, from = e.open ? 0 : Math.max(0, Math.ceil((b.edges[e.i]?.blockH ?? e.blockH ?? 0) / fh)) * fh;
    if (e.len >= 1.7) {
      if (b.edges[e.i] === bal) mode = 4;
      else if (home) { mode = 3; if (!onRoad) skip = Math.max(skip, 0.42); }
      else if (b.type === 'zakkyo' || b.type === 'office') { if (onRoad || b.type === 'office') { if (ribbon) { mode = 2; g = [1.5, fh - 1.45, 0.95, 1.5]; } else { mode = 1; g = [pitch * 0.62, fh - 1.55, 0.95, pitch]; } } else { mode = 1; g = [0.8, 0.9, 1.1, 3.4]; skip = Math.max(skip, 0.3); } }
      else if (b.type === 'mansion') { mode = 1; g = [0.9, 1.0, 1.05, 2.9]; }
      else { mode = 1; g = onRoad ? [1.8, 1.3, 0.9, 3.0] : [0.9, 0.8, 1.3, 4]; if (!onRoad) skip = Math.max(skip, 0.5); }
    }
    if (isF && (shop || konbini) || konbini && (e.i === b.cornerEdge || e.i === b.chamfer) || mode === 4) from = Math.max(from, fh);
    // 지붕 턱까지는 창이 없다: 창이 있는 벽은 단 꼭대기까지만
    B.wall(e, t.y0 ? t.y0 : -2, t.y1, col.wall, { f0: [ty + 1, fh, sd * 100, e.len], f1: g, f2: [mode, t.y0 ? 0 : konbini && (isF || e.i === b.cornerEdge || e.i === b.chamfer) ? 1.02 : isF ? shopLit : 0, from, skip], f4: lit }); if (y1 > t.y1) B.vquad(e.p, e.q, t.y1, y1, col.trim);
  }
  if (par) B.cap(top.ring, top.y1 + par, col.top);
  return { wall: wallHex, pat: Math.floor(fin.upper) };
}

function copyEdges(ring, base) {
  return ring.map((_, i) => { const e = edgeOf(ring, i), s = base[i]; e.clear = s.clear; e.open = s.open; e.roadDist = s.roadDist; e.hw = s.hw; e.blockH = s.blockH; return e; });
}

// 「추가」 편의점 1층: 브랜드 없이 형태로만. 통유리가 앞길에서 옆길로 감아 돌고, 그 위로 가로로 긴 간판 띠가 지나간다.
function konbiniFloor(o, front, side, fh, rng, underBalcony, st, col) {
  const BH = underBalcony ? 0.55 : KON.band;
  const bandTop = Math.min(Math.min(KON.glassTop, fh - 0.6) + 0.08 + BH, underBalcony ? fh - 0.16 : fh + 0.3);
  const bandBot = bandTop - BH, gTop = bandBot - 0.08;
  const glass = lin(P.glass[4]), frame = lin(P.frame[0]), stripeHex = pick(rng, KON.stripe);
  const Ls = Math.min(side.len - 0.3, KON.wrap);
  // 모퉁이에 기둥을 세우지 않고, 안으로 물린 두 유리의 끝을 한 점에서 맞춘다.
  for (const [e, tA, tB, hasDoor] of [[front, 0.3, front.len - 0.25, true], [side, 0.25, Ls, false]]) {
    const a = hasDoor ? tA : SHOP_DEPTH, c = hasDoor ? e.len - SHOP_DEPTH : tB;
    storefront(o, e, hasDoor ? a : 0, hasDoor ? e.len : c, gTop, col);
    const n = Math.max(1, Math.round((tB - tA) / KON.panel)), pw = (c - a) / n, m = 0.03, yT = gTop - 0.07;
    const di = !hasDoor ? -1 : n >= 3 ? 1 + Math.floor(rng() * (n - 2)) : Math.floor(rng() * n);
    const pane = (x0, x1, y0, y1, color, aux = 0) => {
      o.win.aux = aux; o.win.erect(e, x0, x1, y0, y1, -SHOP_DEPTH, color); o.win.aux = 0;
    };
    pane(a, c, yT, gTop, frame);
    for (let i = 0; i <= n; i++) {
      const x = a + i * pw;
      pane(Math.max(a, x - m), Math.min(c, x + m), STEP, yT, frame);
    }
    for (let i = 0; i < n; i++) {
      const x0 = a + i * pw + m, x1 = a + (i + 1) * pw - m;
      if (i === di) {
        const mid = (x0 + x1) / 2;
        st.doors.push({ e, a: x0, c: x1, kind: 'konbini' });
        pane(x0, mid - 0.02, STEP, yT, glass, 2.5);
        pane(mid - 0.02, mid + 0.02, STEP, yT, frame);
        pane(mid + 0.02, x1, STEP, yT, glass, 2.5);
      } else {
        pane(x0, x1, STEP, KON.knee - 0.07, col.wallDark);
        pane(x0, x1, KON.knee - 0.07, KON.knee, frame);
        pane(x0, x1, KON.knee, yT, glass, 2.5);
      }
    }
    st.lights.push({ a: o.win.pt(e, tA + 0.3, 0.6), b: o.win.pt(e, tB - 0.3, 0.6), h: gTop * 0.55, kind: 'konbini' });
  }
  // 두 변에 같은 상호를 쓰고 각 변의 비율에 맞춰 글자를 재배치한다.
  for (const [e, end] of [[front, front.len], [side, Ls + 0.3]]) {
    signBody(o, st, { kind: 'band', e, t0: 0, t1: end, o0: 0.02, o1: 0.14, y0: Math.max(2.5, bandBot),
      y1: bandTop, stripe: stripeHex, lit: true, konbini: true, kbrand: st.kbrand });
  }
}

// 「도로망 2단계」 깎인 모퉁이나 직각이 아닌 모퉁이의 편의점: 앞·(깎인 면)·옆길 변을 고리 순서대로 잇고, 안으로 물린 유리끼리 꺾이는 점에서 맞춘다.
// 치수와 유리 나누기는 konbiniFloor와 같다. 문은 앞 변에만 둔다.
export function konbiniBent(o, b, front, side, fh, rng, underBalcony, st, col) {
  const BH = underBalcony ? 0.55 : KON.band;
  const bandTop = Math.min(Math.min(KON.glassTop, fh - 0.6) + 0.08 + BH, underBalcony ? fh - 0.16 : fh + 0.3);
  const bandBot = bandTop - BH, gTop = bandBot - 0.08;
  const glass = lin(P.glass[4]), frame = lin(P.frame[0]), stripeHex = pick(rng, KON.stripe);
  const n = b.edges.length, cutE = b.chamfer >= 0 ? b.edges[b.chamfer] : null, Ls = Math.min(side.len - 0.3, KON.wrap);
  const after = (side.i - front.i + n) % n <= 2, chain = (after ? [front, cutE, side] : [side, cutE, front]).filter(Boolean);
  chain.forEach((e, ci) => {
    const j0 = ci > 0, j1 = ci < chain.length - 1, hasDoor = e === front;
    const tA = j0 ? 0 : e === front ? 0.3 : e.len - Ls, tB = j1 ? e.len : e === front ? e.len - 0.3 : Ls; // 이 변에서 가게가 차지하는 범위
    const a = j0 ? SHOP_DEPTH * (e.k0 ?? 1) : tA, c = j1 ? e.len - SHOP_DEPTH * (e.k1 ?? 1) : tB;       // 유리의 양 끝
    if (c - a < 0.5) return;
    storefront(o, e, tA, tB, gTop, col);
    const np = Math.max(1, Math.round((tB - tA) / KON.panel)), pw = (c - a) / np, m = 0.03, yT = gTop - 0.07;
    const di = !hasDoor ? -1 : np >= 3 ? 1 + Math.floor(rng() * (np - 2)) : Math.floor(rng() * np);
    const pane = (x0, x1, y0, y1, color, aux = 0) => { o.win.aux = aux; o.win.erect(e, x0, x1, y0, y1, -SHOP_DEPTH, color); o.win.aux = 0; };
    pane(a, c, yT, gTop, frame);
    for (let i = 0; i <= np; i++) { const x = a + i * pw; pane(Math.max(a, x - m), Math.min(c, x + m), STEP, yT, frame); }
    for (let i = 0; i < np; i++) {
      const x0 = a + i * pw + m, x1 = a + (i + 1) * pw - m;
      if (i === di) { const mid = (x0 + x1) / 2; st.doors.push({ e, a: x0, c: x1, kind: 'konbini' }); pane(x0, mid - 0.02, STEP, yT, glass, 2.5); pane(mid - 0.02, mid + 0.02, STEP, yT, frame); pane(mid + 0.02, x1, STEP, yT, glass, 2.5); }
      else { pane(x0, x1, STEP, KON.knee - 0.07, col.wallDark); pane(x0, x1, KON.knee - 0.07, KON.knee, frame); pane(x0, x1, KON.knee, yT, glass, 2.5); }
    }
    if (tB - tA > 1.2) st.lights.push({ a: o.win.pt(e, tA + 0.3, 0.6), b: o.win.pt(e, tB - 0.3, 0.6), h: gTop * 0.55, kind: 'konbini' });
    signBody(o, st, { kind: 'band', e, t0: j0 ? 0 : Math.max(0, tA - 0.3), t1: j1 ? e.len : Math.min(e.len, tB + 0.3), o0: 0.02, o1: 0.14, y0: Math.max(2.5, bandBot), y1: bandTop, stripe: stripeHex, lit: true, konbini: true, kbrand: st.kbrand });
  });
}

// 맞배지붕: OBB의 긴 축을 용마루로
function gableRoof(B, b, col, wallAux) {
  const { c, u, v, hl, hs } = b.obb, h = b.h, ov = 0.35, rise = Math.min(2.2, hs * 0.55), yE = h - rise * (ov / hs), yR = h + rise;
  const at = (a, s) => [c[0] + u[0] * a + v[0] * s, c[1] + u[1] * a + v[1] * s];
  const L = hl + ov, S = hs + ov;
  B.quadUp(W(at(-L, 0), yR), W(at(L, 0), yR), W(at(L, S), yE), W(at(-L, S), yE), col.tile);
  B.quadUp(W(at(-L, 0), yR), W(at(L, 0), yR), W(at(L, -S), yE), W(at(-L, -S), yE), col.tile);
  B.aux = wallAux; // 지붕 아래 삼각형 벽까지만 이어진다.
  for (const a of [-hl, hl]) B.tri(W(at(a, -hs), h), W(at(a, hs), h), W(at(a, 0), yR), col.wall);
  B.aux = 0;
  if (b.type !== 'low') return;
  // 지붕 외곽을 반시계로 따라가며 양 박공과 긴 처마에 같은 두께의 옆면을 잇는다.
  const rim = [[-L, -S, yE], [L, -S, yE], [L, 0, yR], [L, S, yE], [-L, S, yE], [-L, 0, yR]];
  const thick = 0.36;
  for (let i = 0; i < rim.length; i++) {
    const [x0, s0, h0] = rim[i], [x1, s1, h1] = rim[(i + 1) % rim.length];
    const p = at(x0, s0), q = at(x1, s1);
    B.quad(W(p, h0 - 0.065), W(q, h1 - 0.065), W(q, h1), W(p, h0), col.tile);
    B.quad(W(p, h0 - thick), W(q, h1 - thick), W(q, h1 - 0.065), W(p, h0 - 0.065), col.trim);
  }
  for (const side of [-1, 1]) {
    const x = side * L, s = side * S;
    B.quad(W(at(-x, 0), yR - thick), W(at(-x, s), yE - thick),
      W(at(x, s), yE - thick), W(at(x, 0), yR - thick), col.wallDark);
  }
}

// 지붕은 건물 둘레에 맞춰 덮고, 이웃에 붙은 변에서는 처마만 짧게 한다.
/** 땅 모양 바닥의 집 지붕(lots/foot.js hip). 가까운 집(rules2-parts.js)과 먼 집(farBuild)이 같이 쓴다. col: 기와 색 */
export function polyRoof(B, ring, y0, slope, tile, rim) {
  const H = hip(ring), y = d => y0 + 0.14 + (d + 0.35) * slope;
  for (const [p, q, r, s, d0, d1] of H.faces) { B.quadUp(W(p, y(d0)), W(q, y(d0)), W(r, y(d1)), W(s, y(d1)), tile); if (d0 < -0.3) { B.vquad(p, q, y(d0) - 0.13, y(d0), rim); } }
  const e = H.faces.filter(f => f[4] < -0.3).map(f => f[0]); if (e.length > 2) B.cap(e, y(-0.35) - 0.13, rim, false); if (H.cap) B.cap(H.cap, y(H.d), tile); // 처마 밑면과 꼭대기
}
function houseRoof(B, b, col, wallAux, shape, material) {
  const direction = shape(), overhang = 0.30 + shape() * 0.26;
  const kind = Math.floor(shape() * 3); // 맞배, 모임, 한쪽 물매
  // 한쪽 물매는 길에서도 처마선이 비스듬하게 보이도록 폭 방향으로 높이를 바꾼다.
  const e = b.edges[kind === 2 || direction >= 0.22 ? 1 : 0], i = e.i;
  const a1 = e.len, s1 = b.edges[(i + 1) % 4].len;
  const over = j => {
    const edge = b.edges[(i + j) % 4];
    if (!edge.open) return 0.10;
    return edge.roadDist < 3.5 ? overhang : Math.min(0.22, overhang * 0.48);
  };
  const a = -over(3), c = a1 + over(1), s = -over(0), t = s1 + over(2), m = (s + t) / 2;
  const rise = kind === 2 ? Math.min(1.64, (t - s) * 0.22) : Math.min(2.58, (t - s) * (0.20 + shape() * 0.09));
  const hip = kind === 1 ? Math.min((c - a) * 0.43, (t - s) * 0.36) : 0;
  const y0 = b.h + 0.14, thick = 0.13;
  const hAt = (x, z) => {
    const across = (z - s) / (t - s);
    if (kind === 2) return y0 + rise * across;
    const slope = 2 * Math.min(across, 1 - across);
    return y0 + rise * (hip ? Math.min(slope, (x - a) / hip, (c - x) / hip) : slope);
  };
  const pt = (x, z) => B.pt(e, x, -z);
  const p = (x, z, dy = 0) => W(pt(x, z), hAt(x, z) + dy);
  const paint = [
    ['#634944', '#80584d', '#444250'], // 기와
    ['#535a64', '#656470', '#514e4b'], // 슬레이트
    ['#4c6264', '#685453', '#465469'], // 함석
  ];
  const finish = Math.floor(material() * paint.length), color = lin(pick(material, paint[finish]));
  const edge = mixc(color, col.trim, 0.27), under = mixc(col.wallDark, lin('#504747'), 0.58);
  const rim = [[a, s], [c, s], ...(kind === 0 ? [[c, m]] : []), [c, t], [a, t], ...(kind === 0 ? [[a, m]] : [])];
  const r0 = a + hip, r1 = c - hip;
  const slopes = kind === 2 ? [[[a, s], [c, s], [a, t], [c, t]]] : [
    [[a, s], [c, s], [r0, m], [r1, m]],
    [[c, t], [a, t], [r1, m], [r0, m]],
    ...(hip ? [[[c, s], [c, t], [r1, m], [r1, m]], [[a, t], [a, s], [r0, m], [r0, m]]] : []),
  ];
  const lerp = (u, v, f) => u.map((value, j) => value + (v[j] - value) * f);
  for (const [l, r, u, v] of slopes) {
    const strip = (lo, hi, tint) => B.quadUp(...[
      pt3(lerp(l, u, lo)), pt3(lerp(r, v, lo)), pt3(lerp(r, v, hi)), pt3(lerp(l, u, hi)),
    ], tint);
    const pt3 = q => p(...q);
    if (finish === 2) {
      strip(0, 1, color);
      // 낮은 접합선을 물 흐르는 방향으로 놓고 지붕 면 안에서 끝낸다.
      const count = Math.ceil(Math.hypot(r[0] - l[0], r[1] - l[1]) / 0.72);
      for (let j = 1; j < count; j++) {
        const f = j / count, g = f + 0.045 / count;
        B.quadUp(p(...lerp(l, r, f), 0.008), p(...lerp(l, r, g), 0.008),
          p(...lerp(u, v, g), 0.008), p(...lerp(u, v, f), 0.008), mixc(color, edge, 0.34));
      }
    } else {
      const count = Math.max(4, Math.min(18, Math.ceil(Math.hypot(l[0] - u[0], l[1] - u[1]) / (finish === 0 ? 0.42 : 0.57))));
      const seam = color.map(k => k * (finish === 0 ? 0.74 : 0.80));
      for (let j = 0; j < count; j++) {
        const start = j / count, end = (j + 1) / count;
        const slot = (j + 0.085) / count;
        strip(start, slot, seam);
        strip(slot, end, j % 2 ? color : color.map(k => k * 1.045));
      }
    }
    const low = [p(...l, -thick), p(...r, -thick), p(...v, -thick), p(...u, -thick)];
    // 아래쪽 면의 법선은 위쪽 면과 반대로 둔다.
    const ny = (low[1][2] - low[0][2]) * (low[2][0] - low[0][0]) - (low[1][0] - low[0][0]) * (low[2][2] - low[0][2]);
    B.quad(...(ny > 0 ? low.reverse() : low), under);
  }
  for (let j = 0; j < rim.length; j++) {
    const l = rim[j], r = rim[(j + 1) % rim.length];
    B.quad(p(...l, -thick), p(...r, -thick), p(...r), p(...l), edge);
  }

  // 박공과 높은 벽을 지붕 밑면까지 닫는다. 경사가 바뀌는 지점에서만 벽을 나눈다.
  B.aux = wallAux;
  const inner = [[0, 0], [a1, 0], [a1, s1], [0, s1]];
  for (let j = 0; j < 4; j++) {
    const l = inner[j], r = inner[(j + 1) % 4], along = j % 2 === 0;
    let cuts = [0, 1];
    if (kind === 0 && !along) cuts.push((m - l[1]) / (r[1] - l[1]));
    if (hip) {
      if (along) {
        const f = 2 * Math.min(l[1] - s, t - l[1]) / (t - s);
        cuts.push((a + hip * f - l[0]) / (r[0] - l[0]), (c - hip * f - l[0]) / (r[0] - l[0]));
      } else {
        const f = Math.min(l[0] - a, c - l[0]) / hip;
        if (f < 1) cuts.push((s + (t - s) * f / 2 - l[1]) / (r[1] - l[1]), (t - (t - s) * f / 2 - l[1]) / (r[1] - l[1]));
        else cuts.push((m - l[1]) / (r[1] - l[1]));
      }
    }
    cuts = cuts.filter(f => f >= 0 && f <= 1).sort((x, y) => x - y);
    for (let k = 1; k < cuts.length; k++) {
      const j0 = lerp(l, r, cuts[k - 1]), j1 = lerp(l, r, cuts[k]);
      B.quad(W(pt(...j0), b.h), W(pt(...j1), b.h), p(...j1, -thick), p(...j0, -thick), col.wall);
    }
  }
  B.aux = 0;
  return kind === 0;
}

// 담과 집 앞 소품은 앞벽을 들여 만든 현관 공간 안에 놓는다.
function houseEntry(o, b, e, col, porch, life) {
  const B = o.form, w = Math.min(e.len - 0.66, 2.55 + porch() * 1.45), side0 = Math.floor(porch() * 3), side = b.entrySide ?? side0; // b.entrySide: rules2-base.js와 같다
  const a = [0.40, (e.len - w) / 2, e.len - w - 0.40][side] - (e.len - w < 0.8 && side === 0 ? 0.08 : 0);
  const c = a + w, d = 1.23 + porch() * 0.48, h = b.fh - 0.24, dark = mixc(col.wall, col.frame, 0.34);
  const p = (t, z, y) => W(B.pt(e, t, z), y);
  const stone = lin(pick(porch, ['#8d8380', '#888e8b', '#a39685']));
  col.door = lin(pick(porch, ['#90634f', '#546265', '#795f48']));
  const back = { ...e, p: B.pt(e, 0, -d) };
  o.porch = [a, c];
  cut(o, e, a, c, 0, h);
  B.ebox(e, a, c, -d, 0, 0, 0.055, stone);
  B.quad(p(a, -d, h), p(c, -d, h), p(c, 0, h), p(a, 0, h), dark);
  B.vquad(B.pt(e, a, 0), B.pt(e, a, -d), 0.055, h, col.wall);
  B.vquad(B.pt(e, c, -d), B.pt(e, c, 0), 0.055, h, col.wall);
  const center = a + w * (side === 2 ? 0.64 : 0.36);
  entrance(o, back, 'house', center, col, porch);
  const [da, dc] = o.entry;
  // 뒤벽의 개구부만 따로 채워 문틀과 만난다.
  B.erect(back, a, da, 0.055, h, 0, col.wall);
  B.erect(back, dc, c, 0.055, h, 0, col.wall);
  B.erect(back, da, dc, 0.055, 0.09, 0, stone);
  B.erect(back, da, dc, 2.24, h, 0, col.wall);
  o.entry = [a, c];

  const metal = lin('#3b4447'), trim = mixc(col.door, metal, 0.25);
  const awning = porch() < 0.5;
  if (awning) {
    B.ebox(e, a, c, -0.25, 0.13, h, h + 0.10, trim);
    B.ebox(e, a, c, -0.25, 0.133, h + 0.10, h + 0.13, metal);
  } else {
    B.ebox(e, a, c, -0.52, -0.08, h - 0.10, h, trim);
    for (const x of [a + 0.08, c - 0.08]) B.ebox(e, x - 0.045, x + 0.045, -0.17, -0.08, 0.055, h - 0.10, trim);
  }

  const left = side === 2, edge = left ? a : c, end = edge + (left ? 1 : -1) * (w * 0.36);
  const f0 = Math.min(edge, end), f1 = Math.max(edge, end);
  const block = porch() < 0.48, sill = block ? 0.68 : 0.26, top = 0.86;
  B.ebox(e, f0, f1, -0.26, -0.085, 0.055, sill, stone);
  if (block) {
    const joint = mixc(stone, metal, 0.30);
    for (const y of [0.26, 0.47]) B.erect(e, f0, f1, y, y + 0.012, -0.082, joint);
    B.ebox(e, f0, f1, -0.277, -0.065, sill, sill + 0.045, col.trim);
  } else {
    for (let x = f0 + 0.10; x < f1 - 0.05; x += 0.16) B.ebox(e, x - 0.024, x + 0.024, -0.20, -0.155, sill, top, trim);
    B.ebox(e, f0, f1, -0.21, -0.145, top, top + 0.042, metal);
  }
  B.ebox(e, end - 0.067, end + 0.067, -0.28, -0.060, 0.055, top + 0.075, stone);
  // 열린 대문 잎은 담 끝에서 안쪽으로 접어 통로를 비운다.
  for (const y of [0.25, 0.74]) B.ebox(e, end - 0.024, end + 0.024, -0.78, -0.24, y, y + 0.035, metal);
  for (const z of [-0.76, -0.62, -0.48, -0.34]) B.ebox(e, end - 0.018, end + 0.018, z - 0.018, z + 0.018, 0.25, 0.775, metal);
  B.ebox(e, end - 0.126, end + 0.126, -0.20, -0.047, top + 0.075, top + 0.25, col.door);
  B.erect(e, end - 0.083, end + 0.083, top + 0.19, top + 0.208, -0.043, metal);

  const lampX = left ? da - 0.15 : dc + 0.15;
  B.ebox(back, lampX - 0.085, lampX + 0.085, 0, 0.108, 1.67, 1.95, metal);
  B.aux = -1.8;
  B.erect(back, lampX - 0.054, lampX + 0.054, 1.71, 1.90, 0.11, lin('#ffcb80'));
  B.aux = 0;
  if (life() < 0.68) {
    housePot(B, e, edge + (left ? 0.32 : -0.32), -0.58, 0.055, life);
    if (w > 3.2 && life() < 0.45) housePot(B, e, edge + (left ? 0.34 : -0.34), -1.00, 0.055, life);
  } else {
    // 벽 쪽으로 돌아가며 세운 자전거 고정대
    const x = edge + (left ? 0.22 : -0.22);
    for (const z of [-0.99, -0.62]) B.ebox(e, x - 0.027, x + 0.027, z - 0.032, z + 0.032, 0.055, 0.42, metal);
    B.ebox(e, x - 0.027, x + 0.027, -1.02, -0.59, 0.40, 0.45, metal);
  }
}

const HOUSE_LEAVES = new OctahedronGeometry(1, 0).attributes.position.array;
function housePot(B, e, t, z, y, rng) {
  const p = B.pt(e, t, z), f = 0.75 + rng() * 0.43;
  B.cyl(p, y, y + 0.27 * f, 0.15 * f, 0.20 * f, 8, lin(pick(rng, ['#9b654e', '#7b7770', '#aa8a68'])), lin('#38332a'));
  for (let i = 0; i < 4; i++) {
    const a = rng() * 6.283, r = i ? 0.14 * f : 0;
    B.blob(HOUSE_LEAVES, p[0] + Math.cos(a) * r, y + (i ? 0.40 : 0.52) * f, -p[1] + Math.sin(a) * r, 0.17 * f, 0.20 * f, 0.16 * f, a, lin(i % 2 ? '#526545' : '#3e593e'));
  }
}

function houseVeranda(B, e, deck, col, life) {
  const { a, c, y, d } = deck, metal = lin('#4a5356');
  B.ebox(e, a, c, -0.012, d, y + 0.03, y + 0.17, col.wallDark, col.trim);
  const rail = (l, r, o0, o1, h0, h1, tint = metal) => B.ebox(e, l, r, o0, o1, y + h0, y + h1, tint);
  for (const x of [a, c - 0.042]) {
    rail(x, x + 0.042, d - 0.068, d, 0.17, 1.14);
    rail(x, x + 0.042, 0.025, d, 1.10, 1.14);
    rail(x, x + 0.042, 0.025, d, 0.27, 0.31);
    for (let z = 0.13; z < d - 0.07; z += 0.15) rail(x, x + 0.027, z, z + 0.026, 0.31, 1.10);
  }
  rail(a, c, d - 0.06, d, 1.09, 1.15);
  rail(a, c, d - 0.06, d, 0.27, 0.32);
  for (let x = a + 0.16; x < c - 0.09; x += 0.17) rail(x, x + 0.026, d - 0.05, d - 0.015, 0.32, 1.09);
  if (life() < 0.60) {
    const x = c - 0.25, height = 1.83 + life() * 0.17;
    for (const t of [a + 0.23, x]) rail(t - 0.022, t + 0.022, d - 0.24, d - 0.194, 0.17, height);
    rail(a + 0.23, x, d - 0.24, d - 0.194, height - 0.035, height);
    if (life() < 0.74) {
      const width = Math.min(0.52, (c - a) * 0.22), tint = lin(pick(life, ['#d6bfaa', '#a7b6b6', '#a18d8f']));
      for (const t of [a + 0.40, c - 0.42 - width]) {
        const h = height - 0.49 - life() * 0.19, z = d - 0.218;
        B.ebox(e, t, t + width, z - 0.013, z + 0.013, y + h, y + height - 0.028, tint);
      }
    }
  } else housePot(B, e, c - 0.27, d * 0.53, y + 0.17, life);
}

function houseAC(B, e, a, width, y) {
  const c = a + width, z = 0.29;
  const shell = lin('#a9a8a1'), fan = lin('#555958');
  for (const t of [a + 0.09, c - 0.14]) B.ebox(e, t, t + 0.065, 0, z, y - 0.063, y, fan);
  B.ebox(e, a, c, 0.045, z, y, y + 0.39, shell);
  B.erect(e, a + 0.065, a + 0.37, y + 0.046, y + 0.344, z + 0.002, fan);
  for (let i = 0; i < 6; i++) {
    const h = y + 0.068 + i * 0.045;
    B.erect(e, a + 0.078, a + 0.358, h, h + 0.011, z + 0.003, shell);
  }
}

function balconies(o, b, e, col, rng, st) {
  const F = b.floors, fh = b.fh, t0 = 0.25, t1 = e.len - 0.25, D = 1.3;
  const units = Math.max(1, Math.round((t1 - t0) / 5.5)), uw = (t1 - t0) / units;
  const panel = rng() < 0.5 ? col.trim : mixc(col.wall, lin('#6f8fa8'), 0.35);
  const sign = st.signs.find(d => d.kind === 'band' && d.e.p === e.p);
  for (let k = 1; k <= F; k++) {
    const y = k === 1 && sign ? Math.max(fh, sign.y1 + 0.29) : k * fh;
    ledge(o.form, e, t0, t1, D + 0.05, y - 0.24, y, col.trim);
    if (k === F) break;
    o.form.ebox(e, t0, t1, D - 0.08, D, y, y + 1.04, panel);
    for (const a of [t0, t1 - 0.08]) o.form.ebox(e, a, a + 0.08, 0, D - 0.08, y, y + 1.04, panel);
    o.form.ebox(e, t0 - 0.02, t1 + 0.02, D - 0.13, D + 0.04, y + 1.04, y + 1.14, col.frame);
    for (const a of [t0, t1 - 0.08]) o.form.ebox(e, a - 0.02, a + 0.10, 0, D - 0.13, y + 1.04, y + 1.14, col.frame);
    for (let u = 1; u < units; u++) o.form.ebox(e, t0 + u * uw - 0.03, t0 + u * uw + 0.03, 0, D - 0.14, y, (k + 1) * fh - 0.24, col.trim);
    for (let u = 0; u < units; u++) {
      const a = t0 + u * uw + 0.7, c = t0 + (u + 1) * uw - 0.7;
      if (c - a >= 1) windowBay(o, e, a, c, y + 0.09, Math.min(y + 2.08, (k + 1) * fh - 0.28), col, o.light(k * fh, u), 2);
    }
  }
}

// 바깥 철골 계단: 한 평면 안에서 지그재그
// from: 「도로망」 첫 단을 둘 끝(0 = 변의 시작점 쪽, 1 = 끝점 쪽). null이면 예전처럼 무작위
function stair(B, b, e, col, rng, from = null) {
  const F = b.floors, fh = b.fh, R = Math.min(e.len - 0.4, 4.4);
  if (R < 3.2) return false;
  if (from === 1) e = { ...e, p: e.q, t: [-e.t[0], -e.t[1]] }; // 변을 거꾸로 읽으면 첫 단이 끝점 쪽에 온다(면 방향은 양면 재질이라 상관없다)
  const t0 = from !== null ? 0.2 : rng() < 0.5 ? 0.2 : e.len - 0.2 - R, a = t0 + 0.95, c = t0 + R - 0.95, o0 = 0.04, o1 = 1.0, sc = col.stair, sp = mixc(sc, [1, 1, 1], 0.25);
  for (let k = 0; k < F; k++) {
    const y0 = k * fh, ym = y0 + fh / 2, y1 = y0 + fh;
    B.eramp(e, a, c, o0, o1, y0, ym, 0.14, sc); B.eslope(e, a, c, o1, y0, ym, 0.95, sp);
    B.ebox(e, c, t0 + R, o0, o1, ym - 0.14, ym, sc); B.ebox(e, t0 + R - 0.05, t0 + R, o0, o1, ym, ym + 0.95, sp); B.ebox(e, c, t0 + R, o1 - 0.05, o1, ym, ym + 0.95, sp);
    B.eramp(e, c, a, o0, o1, ym, y1, 0.14, sc); B.eslope(e, c, a, o1, ym, y1, 0.95, sp);
    B.ebox(e, t0, a, o0, o1, y1 - 0.14, y1, sc); B.ebox(e, t0, t0 + 0.05, o0, o1, y1, y1 + 0.95, sp); B.ebox(e, t0, a, o1 - 0.05, o1, y1, y1 + 0.95, sp);
  }
  for (const t of [t0 + 0.04, t0 + R - 0.04]) B.ebox(e, t - 0.04, t + 0.04, o1 - 0.08, o1, 0, F * fh + 0.95, sc);
  return true;
}

// 도로에 면한 벽의 층 구분과 간판 받침. 간판 좌표는 원래 값 그대로 쓴다.
function facade(o, b, t, e, col, st, belt, gable, par) {
  const B = o.form, fh = b.fh, zakkyo = b.type === 'zakkyo';
  const signs = st.signs.filter(d => d.e.p === e.p);
  const band = signs.find(d => d.kind === 'band');
  if (band) ledge(B, e, band.t0, Math.min(e.len, band.t1), 0.025, band.y0 + 0.01, band.y1 - 0.01, col.wallDark);
  for (const d of signs) if (d.kind === 'vsign') {
    const x = (d.t0 + d.t1) / 2;
    for (const y of [d.y0 + 0.42, d.y1 - 0.26]) ledge(B, e, x - 0.05, x + 0.05, d.o0 + 0.01, y, y + 0.09, col.frame);
  }
  if (b.type === 'house') return;
  const first = Math.max(fh - 0.09, band ? band.y1 + 0.055 : 0);
  if (b.floors > 1 && !t.y0 && st.balcony !== e.i) {
    ledge(B, e, 0, e.len, 0.10, first, first + 0.22, col.trim);
  }
  if (zakkyo) {
    for (let k = Math.max(2, Math.round(t.y0 / fh)); k < Math.round(t.y1 / fh); k++) {
      ledge(B, e, 0, e.len, 0.09, k * fh - belt / 2, k * fh + belt / 2, col.trim);
    }
  } else if (b.type === 'office') {
    const start = t.y0 || first + 0.22, end = t.y1 === b.h ? b.h + par - 0.07 : t.y1;
    const row = (o.cuts.get(e) || []).filter(h => h.low >= start && h.low < start + fh);
    if (start >= end) return;
    const pier = x => ledge(B, e, x - 0.12, x + 0.12, 0.19, start, end, col.trim);
    pier(0.15); pier(e.len - 0.15);
    for (let i = 1; i < row.length; i++) pier((row[i - 1].c + row[i].a) / 2);
  } else if (b.type === 'low') {
    const y = b.h + (gable ? -0.21 : par - 0.07);
    ledge(B, e, 0, e.len, 0.23, y - 0.48, y, col.trim);
  }
}

function cut(o, e, a, c, low, high) {
  if (!o.cuts.has(e)) o.cuts.set(e, []);
  o.cuts.get(e).push({ a, c, low, high });
}
function wall(o, e, bottom, top, col, nearby) {
  // 빛이 닿는 직사각형은 실제로 벽을 쌓는 범위와 교차시킨다. 유리나 허공으로 새지 않는다.
  const fill = (a, c, low, high, color) => {
    o.form.erect(e, a, c, low, high, 0, color);
    for (const d of nearby) {
      const l = Math.max(a, d.t0 - 0.68), r = Math.min(c, d.t1 + 0.68);
      const y0 = Math.max(low, d.y0 - 0.52), y1 = Math.min(high, d.y1 + 0.52);
      if (l < r && y0 < y1) (d.spill ??= []).push([l, r, y0, y1]);
    }
  };
  // 문과 창 높이가 다르므로 개구부의 위아래에서 벽을 나눠 각 구간의 빈 폭만 채운다.
  const holes = (o.cuts.get(e) || []).sort((a, b) => a.a - b.a);
  const { fh, ground, upper } = o.finish;
  const heights = new Set([bottom, top, ...holes.flatMap(h => [h.low, h.high])]);
  // 재료가 바뀌는 벽만 층 경계에서 나눈다. 외곽과 개구부 위치는 유지한다.
  if (ground !== upper && bottom < fh && fh < top) heights.add(fh);
  if (col.plinth && bottom < 0.22 && top > 0.22) heights.add(0.22);
  const levels = [...heights].sort((a, b) => a - b);
  for (let i = 1; i < levels.length; i++) {
    const low = levels[i - 1], high = levels[i], color = high === STEP ? col.trim : col.plinth && high <= 0.22 ? col.plinth : col.wall;
    o.form.aux = high === STEP ? 0 : low < fh ? ground : upper;
    let x = 0;
    for (const h of holes) {
      if (h.low >= high || h.high <= low) continue;
      if (x < h.a) fill(x, h.a, low, high, color);
      x = h.c;
    }
    if (x < e.len) fill(x, e.len, low, high, color);
  }
  o.form.aux = 0;
}

// 벽에 붙는 돌출부는 뒤판을 빼서 벽면과 겹치지 않게 한다.
function ledge(B, e, a, c, d, low, high, color) {
  const p = B.pt(e, a, 0), q = B.pt(e, c, 0), r = B.pt(e, c, d), s = B.pt(e, a, d);
  B.vquad(p, s, low, high, color); B.vquad(s, r, low, high, color); B.vquad(r, q, low, high, color);
  B.quad(W(p, high), W(s, high), W(r, high), W(q, high), color);
  B.quad(W(p, low), W(q, low), W(r, low), W(s, low), color);
}

// 양쪽 벽 두께와 인방 밑면. 모퉁이 통유리는 턱과 천장을 대각선으로 맞댄다.
function reveal(o, e, a, c, low, high, depth, col, lip) {
  cut(o, e, a, c, low, high);
  const B = o.form, p = B.pt(e, a, 0), q = B.pt(e, c, 0);
  const l = B.pt(e, a === 0 ? depth * (e.k0 ?? 1) : a, -depth), r = B.pt(e, c === e.len ? c - depth * (e.k1 ?? 1) : c, -depth); // k0·k1: 「도로망」 직각이 아닌 모퉁이에서 이웃 변과 만나는 자리
  const shade = mixc(col.wall, col.frame, 0.50);
  B.aux = low < o.finish.fh ? o.finish.ground : o.finish.upper;
  if (a > 0) B.vquad(p, l, low, high, shade);
  if (c < e.len) B.vquad(r, q, low, high, shade);
  B.aux = 0;
  B.quad(W(l, high), W(r, high), W(q, high), W(p, high), shade);
  const left = B.pt(e, a, lip), right = B.pt(e, c, lip);
  B.quad(W(l, low), W(left, low), W(right, low), W(r, low), col.trim);
  if (lip > 0) {
    const y = low - 0.075;
    B.vquad(p, left, y, low, col.trim); B.vquad(left, right, y, low, col.trim); B.vquad(right, q, y, low, col.trim);
    B.quad(W(p, y), W(q, y), W(right, y), W(left, y), col.wallDark);
  }
}

const SHOP_DEPTH = 0.45, STEP = 0.12;
function storefront(o, e, a, c, high, col) {
  reveal(o, e, a, c, STEP, high, SHOP_DEPTH, col, 0);
  const stone = mixc(col.wall, col.trim, 0.64);
  if (a > 0) ledge(o.form, e, a - 0.29, a, 0.018, 0, high, stone);
  if (c < e.len) ledge(o.form, e, c, c + 0.29, 0.018, 0, high, stone);
  ledge(o.form, e, Math.max(0, a - 0.29), Math.min(e.len, c + 0.29), 0.12, high, high + 0.075, stone);
}

const FRAME = 0.065;
// 한 개구부 안의 유리와 틀은 서로 겹치지 않게 같은 깊이에서 맞댄다.
function windowBay(o, e, a, c, low, high, col, light, panes = 1) {
  const B = o.win, f = FRAME, d = 0.21;
  if (!e.open) { // 이웃에 가린 변은 기존처럼 평면 유리만 남긴다.
    const w = (c - a) / panes, gap = panes > 1 ? 0.04 : 0;
    B.aux = light;
    for (let i = 0; i < panes; i++) B.erect(e, a + i * w + gap, a + (i + 1) * w - gap, low, high, 0.04, col.glass);
    B.aux = 0;
    return;
  }
  reveal(o, e, a, c, low, high, d, col, low < 2.4 ? 0.018 : 0.105);
  const z = -d, w = (c - a - 2 * f) / panes;
  B.erect(e, a, c, low, low + f, z, col.frame);
  B.erect(e, a, c, high - f, high, z, col.frame);
  B.erect(e, a, a + f, low + f, high - f, z, col.frame);
  B.erect(e, c - f, c, low + f, high - f, z, col.frame);
  for (let i = 0; i < panes; i++) {
    const x = a + f + i * w;
    if (i) B.erect(e, x - 0.04, x + 0.04, low + f, high - f, z, col.frame);
    B.aux = light;
    B.erect(e, x + (i ? 0.04 : 0), x + w - (i + 1 < panes ? 0.04 : 0), low + f, high - f, z, col.glass);
    B.aux = 0;
  }
}

// 위층의 창 간격과 폭을 유지하고, 문틀과 14cm 이상 떨어진 창만 남긴다.
function winGrid(o, e, yb, spec, col) {
  const { pitch, w, hg, sill } = spec, n = Math.floor((e.len - 1.1 + pitch - w) / pitch);
  if (n < 1 || hg < 0.4) return;
  const s = (e.len - ((n - 1) * pitch + w)) / 2;
  for (let i = 0; i < n; i++) {
    const t = s + i * pitch;
    if (!yb && e.i === 0 && o.entry && t + w > o.entry[0] - 0.14 && t < o.entry[1] + 0.14) continue;
    windowBay(o, e, t, t + w, yb + sill, yb + sill + hg, col, o.light(yb, i));
  }
}
function winRibbon(o, e, yb, fh, col, ground, office) {
  const t0 = 0.45, t1 = e.len - 0.45; if (t1 - t0 < 1.2) return;
  const y0 = yb + (ground ? 0.3 : 0.95), y1 = yb + fh - 0.5, n = Math.max(1, Math.round((t1 - t0) / 1.5));
  const light = o.light(yb), groups = office && e.roadDist <= 3.5 && (yb || ground) ? Math.max(1, Math.floor(n / 2)) : 1;
  for (let i = 0; i < groups; i++) {
    const l = Math.round(n * i / groups), r = Math.round(n * (i + 1) / groups);
    const a = t0 + (t1 - t0) * l / n + (i ? 0.15 : 0), c = t0 + (t1 - t0) * r / n - (i + 1 < groups ? 0.15 : 0);
    if (!ground || !o.entry || c <= o.entry[0] - 0.14 || a >= o.entry[1] + 0.14) {
      windowBay(o, e, a, c, y0, y1, col, light, r - l);
      continue;
    }
    // 띠창은 양끝 틀을 뺀 한 칸 단위로만 줄인다. 한 줄의 점등값은 그대로 공유한다.
    const pitch = (c - a - 2 * FRAME) / (r - l);
    const left = Math.floor((o.entry[0] - 0.14 - a - 2 * FRAME) / pitch);
    const right = Math.floor((c - o.entry[1] - 0.14 - 2 * FRAME) / pitch);
    if (left > 0) windowBay(o, e, a, a + left * pitch + 2 * FRAME, y0, y1, col, light, left);
    if (right > 0) windowBay(o, e, c - right * pitch - 2 * FRAME, c, y0, y1, col, light, right);
  }
}
function winHouse(o, e, yb, fh, col, home, rng) {
  const deck = yb === fh && e.i === 0 ? home.deck : null;
  const runs = !yb && e.i === 0 && o.entry ? [[0.42, o.entry[0] - 0.22], [o.entry[1] + 0.22, e.len - 0.42]] : [[0.53, e.len - 0.53]];
  for (const [a, c] of runs) {
    const span = c - a;
    if (span < 1.0) continue;
    const count = span > 8.6 && rng() < 0.38 ? 3 : span > 4.7 ? 2 : 1;
    const room = span / count;
    for (let j = 0; j < count; j++) {
      const w = Math.min(room - 0.3, pick(rng, [0.85, 1.35, 1.95, 2.38]) * (0.91 + rng() * 0.20));
      let l = a + j * room + (room - w) * (0.18 + rng() * 0.67);
      if (deck && l < deck.c + 0.18 && l + w > deck.a - 0.18) {
        if (l + w / 2 < (deck.a + deck.c) / 2) l = deck.a - w - 0.22;
        else l = deck.c + 0.22;
        if (l < a + j * room || l + w > a + (j + 1) * room) continue;
      }
      const sill = w < 1.1 ? 1.18 + rng() * 0.43 : 0.64 + rng() * 0.65;
      const ac = e.i === 0 && yb === fh ? home.ac : null;
      const base = ac && l < ac.c + 0.13 && l + w > ac.a - 0.13 ? Math.max(sill, ac.high - yb + 0.16) : sill;
      const low = yb + base, high = yb + Math.min(fh - 0.27, base + (w < 1.1 ? 0.69 : 1.12) + rng() * 0.26);
      if (high - low < 0.32 || (!e.open && low < e.blockH + 0.28)) continue;
      if (e.open && w > 1.05 && rng() < 0.25) houseShutter(o, e, l, l + w, low, high, col);
      else windowBay(o, e, l, l + w, low, high, col, o.light(yb, e.i * 4 + j + (l > e.len / 2 ? 16 : 0)), w > 1.22 ? 2 : 1);
    }
  }
  if (deck) windowBay(o, e, deck.a + 0.22, deck.c - 0.22, yb + 0.17, yb + Math.min(fh - 0.25, 2.14), col, o.light(yb, 40), 2);
}

function houseShutter(o, e, a, c, low, high, col) {
  reveal(o, e, a, c, low, high, 0.16, col, 0.018);
  const B = o.win, metal = mixc(col.frame, lin('#a19a8b'), 0.54);
  B.ebox(e, a, c, -0.14, -0.048, low, high, metal);
  B.ebox(e, a, c, -0.13, -0.027, high - 0.09, high, col.frame);
  const dark = metal.map(n => n * 0.72);
  for (let y = low + 0.09; y < high - 0.12; y += 0.085) B.erect(e, a + 0.04, c - 0.04, y, y + 0.012, -0.046, dark);
}
// 가게가 없는 건물의 현관. 기존 문의 중심을 기준으로 양쪽 폭을 늘리거나 줄인다.
function entrance(o, e, type, center, col, rng) {
  const [width, high] = {
    office: [2.10, 2.52], mansion: [1.86, 2.40], zakkyo: [1.22, 2.58],
    low: [2.42, 2.55], house: [1.12, 2.24],
  }[type];
  const w = Math.min(width, e.len - 0.6), a = Math.max(0.3, Math.min(center - w / 2, e.len - w - 0.3)), c = a + w;
  const B = o.win, z = -0.40, bottom = 0.09, f = 0.085;
  o.entry = [a, c];
  reveal(o, e, a, c, bottom, high, -z, col, 0.018);
  const metal = mixc(col.frame, lin(P.shopDark), 0.56), edge = mixc(col.trim, lin(P.frame[0]), 0.55);
  // 문 하나의 유리, 옆창과 윗창은 같은 실내를 공유한다. 기존 창 난수는 소비하지 않는다.
  const light = rng() < 0.70 ? (rng() < (type === 'office' ? 0.8 : 0.35) ? 0.5 : 0.01) + rng() * 0.48 : 3 + rng() * 0.99;
  const glass = (l, r, y0, y1) => {
    B.aux = light; B.erect(e, l, r, y0, y1, z, col.glass); B.aux = 0;
  };
  const frame = (l, r, y0, y1) => B.ebox(e, l, r, z - 0.012, z + 0.065, y0, y1, metal);
  // 문틀과 은색 문지방
  frame(a, a + f, bottom, high); frame(c - f, c, bottom, high);
  const l = a + f, r = c - f, top = high - f;
  frame(l, r, top, high);
  B.ebox(e, l, r, z - 0.01, z + 0.14, bottom, bottom + 0.035, edge);
  function pull(x) {
    const y0 = 0.82, y1 = type === 'office' ? 1.63 : 1.43;
    for (const y of [y0 + 0.05, y1 - 0.11]) B.ebox(e, x - 0.035, x + 0.035, z, z + 0.125, y, y + 0.06, metal);
    B.ebox(e, x - 0.029, x + 0.029, z + 0.125, z + 0.18, y0, y1, light < 1 ? lin(P.shopDark) : edge, edge);
  }
  function leaf(x0, x1, y1, hingeRight) {
    const y0 = bottom + 0.035, rail = type === 'low' ? 0.34 : 0.18;
    const x = hingeRight ? x0 + 0.15 : x1 - 0.15;
    frame(x0, x1, y0, y0 + rail);
    if (type === 'house') {
      B.erect(e, x0, x1, y0 + rail, y1, z, col.door || lin('#aa7147'));
      for (let t = x0 + 0.16; t < x1 - 0.14; t += 0.18) B.erect(e, t, t + 0.014, y0 + rail, y1, z + 0.001, col.wallDark);
    } else {
      glass(x0, x1, y0 + rail, y1);
    }
    pull(x);
  }
  if (type === 'office' || type === 'low') {
    const m = (l + r) / 2;
    frame(m - 0.048, m + 0.048, bottom + 0.035, top);
    leaf(l, m - 0.048, top, false); leaf(m + 0.048, r, top, true);
  } else if (type === 'mansion') {
    const m = l + (r - l) * 0.62;
    leaf(l, m, top, false);
    frame(m, m + f, bottom + 0.035, top);
    frame(m + f, r, bottom + 0.035, 0.51);
    glass(m + f, r, 0.51, top);
  } else if (type === 'zakkyo') {
    leaf(l, r, 2.10, false);
    frame(l, r, 2.10, 2.18);
    glass(l, r, 2.18, top);
  } else leaf(l, r, top, false);
}

// 닫힌 가게는 유리 대신 접힌 금속판으로 개구부를 막는다.
function shutter(B, e, a, c, high, col, rng) {
  const base = mixc(col.wall, lin(P.poleMetal), 0.22 + rng() * 0.38);
  const rail = mixc(base, lin(P.shopDark), 0.52), bevel = mixc(base, col.trim, 0.54);
  const z = -SHOP_DEPTH, top = high - 0.27, bottom = STEP + 0.105;
  B.ebox(e, a, c, z, z + 0.33, top, high, base);
  B.ebox(e, a, c, z + 0.33, z + 0.345, top, top + 0.05, rail);
  // 긴 점포의 중간 레일은 양쪽 셔터가 함께 쓴다.
  const bays = Math.ceil((c - a) / 5.2), pitch = (c - a - 0.12) / bays;
  const n = Math.round((top - bottom) / 0.135), dy = (top - bottom) / n;
  for (let i = 0; i <= bays; i++) {
    const x = a + pitch * i;
    B.ebox(e, x, x + 0.12, z, z + 0.18, STEP, top, rail);
    if (i === bays) break;
    const l = x + 0.12, r = x + pitch;
    B.ebox(e, l, r, z, z + 0.12, STEP, bottom, rail);
    const at = (t, y, d) => W(B.pt(e, t, z + d), y);
    const strip = (y0, d0, y1, d1, color) => B.quad(at(l, y0, d0), at(r, y0, d0), at(r, y1, d1), at(l, y1, d1), color);
    for (let j = 0; j < n; j++) {
      const y = bottom + j * dy;
      strip(y, 0.045, y + dy * 0.17, 0.078, rail);
      strip(y + dy * 0.17, 0.078, y + dy * 0.84, 0.078, base);
      strip(y + dy * 0.84, 0.078, y + dy, 0.045, bevel);
    }
  }
}

// ── 옥상 ──
// 유형에 따라 옥탑·수조·실외기·철탑·안테나를 뽑는 확률. 놓을 자리가 있어야 실제로 설치한다.
const ROOF_PROFILE = {
  zakkyo: { parapet: [0.47, 0.63, 0.84], features: [0.37, 0.59], tankBase: 2.65, core: 3.18, mast: 5.7, aerial: 0.57 },
  office: { parapet: [0.51, 0.77, 1.02], features: [0.22, 0.52], tankBase: 2.77, core: 4.24, mast: 6.6, aerial: 0.41 },
  mansion: { parapet: [0.33, 0.49, 0.72], features: [0.67, 0.76], tankBase: 2.42, core: 3.28, mast: 5.2, aerial: 0.71 },
  low: { parapet: [0.30, 0.48, 0.66], features: [0.39, 0.49], tankBase: 2.20, core: 2.68, mast: 4.6, aerial: 0.59 },
};

// 비스듬한 봉에도 네 면의 두께를 둔다. 두 점은 Batch와 같은 월드 좌표다.
function roofBar(B, from, to, width, color) {
  const p = new Vector3(...from), q = new Vector3(...to);
  const axis = q.clone().sub(p).normalize();
  const ref = Math.abs(axis.y) > 0.95 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
  const u = ref.cross(axis).normalize(), v = axis.clone().cross(u);
  const corners = c => [[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j]) =>
    c.clone().addScaledVector(u, i * width / 2).addScaledVector(v, j * width / 2).toArray());
  const a = corners(p), b = corners(q);
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; B.quad(a[i], a[j], b[j], b[i], color); }
  // 각 봉의 끝은 받침이나 다른 봉과 맞닿으므로 끝면은 생략한다.
}

// 파라펫의 속면을 닫고 그 윗면을 금속 또는 돌 두겁으로 덮는다.
function parapet(B, ring, y, par, style, col, wallAux) {
  const inner = inset(ring, 0.23), n = ring.length, h = y + par;
  const cap = style === 1 ? mixc(col.top, lin('#656f76'), 0.58) : mixc(col.trim, col.wallDark, 0.33);
  const out = inset(ring, style === 2 ? -0.11 : -0.045), inside = inset(ring, 0.255);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    B.aux = wallAux;
    B.vquad(inner[j], inner[i], y, h, col.wallDark);
    B.aux = 0;
    B.quadUp(W(out[i], h + 0.075), W(out[j], h + 0.075), W(inside[j], h + 0.075), W(inside[i], h + 0.075), cap);
    B.vquad(out[i], out[j], h, h + 0.075, cap);
    B.vquad(inside[j], inside[i], h, h + 0.075, cap);
    B.quad(W(inside[i], h), W(inside[j], h), W(out[j], h), W(out[i], h), cap);
    if (style === 2) { const e = edgeOf(ring, i); ledge(B, e, 0, e.len, 0.06, y - 0.16, y - 0.055, col.trim); }
  }
}

function roofFence(B, top, par, stairSide, color) {
  const rim = inset(top.ring, 0.135), y = top.y1 + par + 0.075;
  for (let i = 0; i < rim.length; i++) {
    if (i === stairSide || top.edges[i].roadDist > 3.5) continue;
    const e = edgeOf(rim, i);
    if (e.len > 1) B.ebox(e, 0.20, e.len - 0.20, -0.034, 0.034, y, y + 0.42, color);
  }
}

// 도로 쪽 모서리부터 자리를 찾는다. 간판 발판과 다른 설비의 여유를 먼저 뺀다.
function rooftop(B, b, top, col, style, stairSide, board, R) {
  const e = top.edges[b.front < 0 ? 0 : b.front], y = top.y1;
  const depth = Math.max(...top.ring.map(p => (e.p[0] - p[0]) * e.n[0] + (e.p[1] - p[1]) * e.n[1]));
  const profile = ROOF_PROFILE[b.type], safe = inset(top.ring, 0.37);
  const steel = lin('#59696f'), brace = lin('#77878a');
  const pt = (t, d) => B.pt(e, t, -d);
  const box = (a, c, s, t, lo, hi, color, cap) => B.ebox(e, a, c, -t, -s, lo, hi, color, cap);
  const bar = (a, c, w, tint = steel) => roofBar(B, W(pt(a[0], a[1]), a[2]), W(pt(c[0], c[1]), c[2]), w, tint);
  const taken = board ? [[board.t0 - 0.08, board.t1 + 0.08, 0.42, board.depth + 0.16]] : [];
  function place(w, d, rng) {
    const inset = 0.40, left = inset + w / 2, near = inset + d / 2;
    if (2 * left >= e.len || 2 * near >= depth) return null;
    const flip = rng() < 0.5, cols = flip ? [0.02, 0.98, 0.28, 0.72, 0.5] : [0.98, 0.02, 0.72, 0.28, 0.5];
    const rows = [0, Math.min(0.16, 1.25 / (depth - 2 * near)), 0.28, 0.58];
    for (const v of rows) for (const u of cols) {
      const t = left + (e.len - 2 * left) * u, z = near + (depth - 2 * near) * v;
      const r = [t - w / 2, t + w / 2, z - d / 2, z + d / 2];
      if (![[r[0],r[2]], [r[1],r[2]], [r[1],r[3]], [r[0],r[3]]].every(([a,s]) => pointInRing(pt(a, s), safe))) continue;
      if (taken.some(q => r[0] < q[1] + 0.16 && r[1] > q[0] - 0.16 && r[2] < q[3] + 0.16 && r[3] > q[2] - 0.16)) continue;
      taken.push(r);
      return { t, z };
    }
    return null;
  }

  if (style === 0 && b.type !== 'office') roofFence(B, top, profile.parapet[style], stairSide, steel);

  const choice = R('roof-landmark')(), type = b.type;
  const tank = R('roof-tank'), mast = R('roof-mast'), core = R('roof-core');
  if (choice < profile.features[0]) {
    const size = Math.min(e.len * 0.32, 1.86 + tank() * 0.76), room = place(size + 0.27, size + 0.27, tank);
    if (room) {
      const { t, z } = room, r = size / 2;
      const h = y + profile.tankBase + tank() * 1.31, topY = h + 1.58 + tank() * 0.65;
      const color = lin(pick(tank, ['#aeb1a1', '#a99679', '#8b9ca8']));
      const w = r - 0.09;
      for (const i of [-w,w]) for (const j of [-w,w]) box(t+i-0.057,t+i+0.057,z+j-0.057,z+j+0.057,y,h,steel);
      bar([t-w,z-w,y+0.20],[t+w,z-w,h-0.13],0.072);
      bar([t+w,z+w,y+0.20],[t-w,z+w,h-0.13],0.072);
      box(t-r-0.10,t+r+0.10,z-r-0.10,z+r+0.10,h-0.14,h,brace);
      if (tank() < 0.52) B.cyl(pt(t,z),h,topY,r,r*0.93,10,color,mixc(color,col.trim,0.35));
      else box(t-r,t+r,z-r,z+r,h,topY,color,mixc(color,col.trim,0.35));
    }
  } else if (choice < profile.features[1] && (b.floors >= 3 || type === 'low')) {
    const pos = place(2.38, 2.38, mast);
    // 항공 장애등은 철탑 꼭대기까지 땅에서 60m 이상일 때만(일본 항공법 51조, 2026-12-11 예오스). 난수는 예전과 같은 순서로 뽑는다
    // 60m가 안 되면 철탑도 세우지 않는다(2026-12-11 예오스: 불만 끄는 게 아니라 구조물을 없앤다. 코드는 남긴다). 그 자리는 빈 옥상
    if (pos) { const mh = profile.mast + mast() * 1.65, lit = mast() < 0.72, tall = y + mh >= 60; if (tall) roofTower(B, pt, bar, pos.t, pos.z, y, mh, steel, brace, lit, true); }
  } else {
    const office = type === 'office', w = Math.min(e.len * 0.58, (office ? 3.5 : 2.45) + core() * 1.28), d = office ? 2.95 : 2.26;
    const pos = place(w + 0.28, d + 0.28, core);
    if (pos) {
      const { t: x, z } = pos, a = x - w / 2, c = x + w / 2, s = z - d / 2, t = z + d / 2;
      const h = y + profile.core + core() * 0.96, wall = mixc(col.wall, lin('#aaa299'), 0.39);
      const lid = mixc(col.top, lin('#777b78'), 0.49);
      box(a,c,s,t,y,h,wall,lid);
      if (type === 'mansion') {
        // 맨션 계단실은 길 쪽에서 경사진 지붕의 옆윤곽이 보인다.
        const high = h + 0.78, p = (a, s, h) => W(pt(a, s), h);
        B.vquad(pt(c,s),pt(c,t),h,high,wall);
        B.tri(p(a,s,h),p(c,s,h),p(c,s,high),wall);
        B.tri(p(c,t,h),p(a,t,h),p(c,t,high),wall);
        const rise = (high - h) / (c - a);
        const rim = [[a-0.11,s-0.12],[c+0.11,s-0.12],[c+0.11,t+0.12],[a-0.11,t+0.12]];
        const w = ([x,z], thick) => p(x,z,h + (x - a) * rise + thick);
        B.quadUp(...rim.map(q => w(q, 0.113)), lid);
        B.quad(...rim.slice().reverse().map(q => w(q, 0)), lid);
        for (let j = 0; j < rim.length; j++) {
          const q = rim[j], r = rim[(j + 1) % rim.length];
          B.quad(w(q,0),w(r,0),w(r,0.113),w(q,0.113),lid);
        }
      } else {
        box(a-0.13,c+0.13,s-0.13,t+0.13,h,h+0.13,lid);
        if (office && core() < 0.66) box(a+0.34,c-0.27,s+0.45,t-0.18,h+0.13,h+1.02,wall,lid);
      }
      if (office) {
        B.erect(e,a+0.19,c-0.19,y+0.92,h-0.48,-s+0.004,lin('#414e53'));
        for (let j = 1; j <= 4; j++) {
          const z = y + 0.92 + (h - y - 1.40) * j / 5;
          B.erect(e, a + 0.19, c - 0.19, z, z + 0.075, -s + 0.008, brace);
        }
      } else {
        B.erect(e,a+0.25,a+1.02,y,y+2.10,-s+0.005,steel);
        if (R('roof-lamp')() < 0.65) {
          B.aux = -1.8;
          B.erect(e,a+0.58,a+0.70,y+2.22,y+2.31,-s+0.009,lin('#ffcd91'));
          B.aux = 0;
        }
      }
    }
  }

  const antenna = R('roof-aerial');
  if (antenna() < profile.aerial && !(choice >= profile.features[0] && choice < profile.features[1])) {
    const pos = place(1.92, 1.46, antenna);
    if (pos) roofAerial(B, pt(pos.t,pos.z), e.t, y, antenna, steel);
  }
}

function roofTower(B, pt, bar, x, z, y, h, metal, pale, lit, beacon = true) {
  const corners = (r, H) => [[x-r,z-r,H],[x+r,z-r,H],[x+r,z+r,H],[x-r,z+r,H]];
  const base = corners(1.02, y + 0.065), mid = corners(0.63, y + h * 0.49), top = corners(0.28, y + h);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    B.obox(pt(base[i][0], base[i][1]), [1, 0], 0.134, 0.134, y, y + 0.080, metal);
    bar(base[i], mid[i], 0.115, pale); bar(mid[i], top[i], 0.092, pale);
    bar(mid[i], mid[j], 0.074); bar(top[i], top[j], 0.069);
    bar(base[i], mid[j], 0.065); bar(mid[j], top[i], 0.063);
  }
  const p = pt(x, z);
  B.obox(p, [1, 0], 0.26, 0.26, y+h-0.035,y+h+0.065,metal);
  B.obox(p, [1, 0], 0.045, 0.045, y+h+0.065,y+h+0.28,metal);
  if (!beacon) return; // 60m가 안 되면 장애등 몸통도 없다
  if (lit) B.aux = -2.4;
  B.obox(p, [1, 0], 0.067, 0.067, y+h+0.28,y+h+0.40,lin('#dc372f'));
  B.aux = 0;
}

function roofAerial(B, p, u, y, rng, metal) {
  const v = [-u[1], u[0]], h = y + 3.45 + rng() * 1.65, n = 4 + Math.floor(rng() * 2);
  B.obox(p, u, 0.15, 0.15, y, y + 0.10, metal);
  B.obox(p, u, 0.043, 0.043, y + 0.10, h + 0.16, metal);
  B.obox(p, u, 0.83, 0.034, h, h + 0.068, metal);
  for (let i = 0; i < n; i++) {
    const offset = -0.70 + 1.40 * i / (n - 1);
    B.obox([p[0] + u[0] * offset, p[1] + u[1] * offset], v, 0.57 - i * 0.077, 0.019, h + 0.061, h + 0.097, metal);
  }
}

function billboardFrame(B, d, y, rng) {
  const { e, t0, t1, y0, y1, depth } = d, metal = lin('#6f7b83');
  const front = -0.69, back = -depth, a = t0 + 0.26, c = t1 - 0.26, h = y1 + 0.69 + rng() * 0.59;
  const p = (x, z, h) => W(B.pt(e, x, z), h);
  const bar = (x0,z0,h0,x1,z1,h1,w) => roofBar(B, p(x0,z0,h0), p(x1,z1,h1), w, metal);
  for (const x of [a,c]) {
    B.ebox(e,x-0.12,x+0.12,back-0.12,back+0.12,y,y+0.085,metal);
    bar(x,front,y,x,front,y1-0.12,0.080);
    bar(x,back,y+0.085,x,back,h,0.104);
    bar(x,back,y0+0.27,x,front,y1-0.12,0.063);
  }
  bar(a,back,h,c,back,h,0.097);
  bar(a,back,y0+0.27,c,back,y0+0.27,0.071);
  bar(a,back,y0+0.27,c,back,h,0.064);
  bar(c,back,y0+0.27,a,back,h,0.064);
}

function antenna(B, b, rng) { // 맞배 지붕의 용마루에 직접 고정한다.
  const { c, u, hl, hs } = b.obb, s = (rng() < 0.5 ? -1 : 1) * Math.max(0, hl - 1.1);
  roofAerial(B, [c[0] + u[0] * s,c[1] + u[1] * s], u, b.h + Math.min(2.2, hs * 0.55), rng, lin(P.poleMetal));
}
