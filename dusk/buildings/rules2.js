// 「건물 생성 2」 코덱스 숙제 12·13(2026-12-12~13, prototype/codex/)를 옮긴 것. import 경로만 이 폴더에 맞게 바꿨다. 숙제 13을 예오스가 합치기로(2026-12-13), 지금 기본 생성기.
// 예전 생성기(rules.js의 generate)는 백업으로 남아 있고 주소 ?bldg=old로 볼 수 있다(lots/lots.js).
// 숙제 13. 대지는 원래 도시가 정하고, 이 모듈은 덩어리와 입면 문법을 고른다.
import { W, edgeOf, shiftEdge, mulberry32, pick } from '../../src/util.js';
import { signs, fittings, houseShutter, drying } from './rules2-detail.js';
import { generate as polygon } from './rules.js';
const BOX = { R: 1, K: 2, L: 3 }; // 네모의 오른쪽·뒤·왼쪽 변. 땅 모양 바닥(b.shape, lots/foot.js)은 b.E가 준다
import { subSeed, roomLights, finishes, street, ledge, reveal, wall, housePot } from './rules2-base.js';
import { roof, stairs, balcony } from './rules2-parts.js';
export { makeBuilding, makeBuildingPoly, GAP, TYPES, EDGE_NAME } from './rules.js';

// 한 줄이 한 건물 모형을 뜻하지 않는다. 용도·치수에 따라 쓸 수 있는 부품의 목록이다.
const families = {
  home:    ['도시 주택', 'pair slot wide', 'none pocket', 'gable shed terrace'],
  walk:    ['목조 아파트', 'doors', 'gallery', 'shed gable'],
  shop:    ['간판 건축', 'pair slot wide', 'none', 'crest'],
  tenant:  ['층별 상가', 'wide band pair stagger', 'none', 'tank core screen'],
  pencil:  ['연필 빌딩', 'band fin wide', 'none', 'core screen tank'],
  flat:    ['공동주택', 'pair wide stagger', 'pocket loggia continuous', 'core tank terrace'],
  gallery: ['외랑형 맨션', 'doors', 'gallery', 'tank core'],
  work:    ['업무 빌딩', 'fin slot band pair', 'none', 'core screen terrace'],
  hall:    ['저층 매장', 'band wide slot', 'none', 'gable shed double screen'],
  arcade:  ['상점주택', 'pair wide stagger', 'none pocket', 'gable terrace shed'],
};
const choose = (R, key, s) => pick(R(key), s.split(' '));

function plan(b, R) {
  const e = b.edges[0], w = e.len, F = b.floors, E = b.E || BOX, nE = b.edges.length, dep = b.dep ?? b.edges[1].len;
  let stair = b.stairPlan >= 1 && b.edges[b.stairPlan].len >= 4.2 && F > 1 ? b.stairPlan : -1;
  // 공용 외랑에는 한쪽 끝의 계단이 필요하다. 세대 문은 2층부터 반복한다.
  let pool = { house: 'home', zakkyo: 'tenant', mansion: 'flat', office: 'work', low: 'hall' }[b.type];
  // 도시에서는 주택 옆에 계단 자리가 없다. 집 뒤 여유 폭 안에 한 층짜리 계단을 둔다.
  const yard = b.edges[E.K].open && dep >= 6 && b.cornerEdge < 0;
  if (b.type === 'house' && w >= 6 && F === 2 && (yard || stair > 0)) pool = 'home home walk';
  if (b.type === 'mansion' && w >= 7 && stair > 0 && stair !== E.K && (!b.shape || Math.abs(stair - E.K) === 1)) pool = 'gallery flat';
  if (b.shape && pool.includes('gallery') && !shiftEdge(b.ring, E.K, 1.07)) pool = 'flat';
  if (b.type === 'zakkyo' && F <= 3) pool = 'shop arcade tenant';
  if (b.type === 'low' && F > 1) pool = 'hall shop arcade';
  if ((b.type === 'zakkyo' || b.type === 'office') && F >= 4 && w < 7.5) pool = 'pencil';
  const family = choose(R, 'family', pool);
  if (b.type === 'house' && family !== 'walk') stair = -1;
  if (family === 'walk' && stair < 0) stair = E.K;
  const [label, faces, decks, tops] = families[family];
  const { hex, col, finish } = finishes(b, R);
  const gallery = family === 'walk' || family === 'gallery';
  const corridor = !gallery ? -1 : stair === E.K || R('gallery-side')() < 0.90 ? E.K : 0;
  const rear = corridor === E.K;
  const face = choose(R, 'bays', rear ? 'pair wide stagger' : faces);
  const privateDeck = family === 'walk' ? 'none pocket' : 'continuous loggia pocket';
  const deck = choose(R, 'decks', rear ? privateDeck : decks);
  const side = R('side')() < 0.5 ? E.R : E.L;
  const mass = stair > 0 || F < 2 || deck === 'gallery' || family === 'shop' ? 'plain'
    : choose(R, 'mass', F > 3 ? 'shoulder crown plain shoulder' : 'plain crown plain');
  const pitch = (face === 'slot' ? 1.45 : face === 'fin' ? 1.95 : face === 'doors' ? 3.5 : 2.55) + R('pitch')() * 0.9;
  const border = choose(R, 'outline', 'frame stripe none');
  return { family, label, border, face, deck, corridor, hex, col, finish, side, mass, pitch, stair,
    E, n: nE, roof: choose(R, 'roof', tops), rail: choose(R, 'rail', 'slats solid glass'),
    depth: 0.62 + 0.57 * R('balcony-depth')() };
}

// 앞길의 사선과 선택한 옆 어깨·뒤 테라스를 겹친다. 옆 계단은 꼭대기까지 기대는 벽이 있을 때만 쓴다.
function volumes(b, p) {
  const tiers = [], F = b.floors, fh = b.fh, w = b.edges[0].len, d = b.dep ?? b.edges[1].len, K = p.E.K;
  for (let k = 0; k < F; k++) {
    const s = b.slant, need = s ? (k + 1) * fh / s.k - s.W - 2 * s.s0 : 0;
    const front = need < 0.4 ? 0 : Math.min(d - 3, Math.ceil(need / 0.6) * 0.6);
    const side = p.mass === 'shoulder' && k >= Math.ceil(F * 0.61) ? Math.min(3.8, w * 0.24) : 0;
    const back = p.corridor === K && k > 0 ? 1.07 : p.mass === 'crown' && k === F - 1 ? Math.min(2.6, (d - front) * 0.26) : 0;
    const last = tiers.at(-1);
    if (last && last.front === front && last.side === side && last.back === back) { last.to++; continue; }
    let ring = b.ring;
    for (const [i, amount] of [[0, front], [p.side, side], [K, back]]) {
      if (amount > 0) ring = shiftEdge(ring, i, amount) || ring;
    }
    const edges = ring === b.ring ? b.edges : ring.map((_, i) => ({ ...b.edges[i], ...edgeOf(ring, i) }));
    tiers.push({ ring, edges, from: k, to: k + 1, front, side, back });
  }
  return tiers;
}

// 같은 칸의 유리는 한 면, 프레임은 유리 바깥 가장자리와 칸막이만 차지한다.
function pane(o, e, a, c, y0, y1, col, aux, n, deep, lip) {
  const z = -deep, B = o.win, f = 0.075;
  reveal(o, e, a, c, y0, y1, deep, col, lip);
  B.erect(e, a, c, y0, y0 + f, z, col.frame);
  B.erect(e, a, c, y1 - f, y1, z, col.frame);
  const dx = (c - a - f) / n;
  for (let j = 0; j <= n; j++) {
    const x = a + j * dx;
    B.erect(e, x, x + f, y0 + f, y1 - f, z, col.frame);
    if (j === n) break;
    B.aux = aux;
    B.erect(e, x + f, x + dx, y0 + f, y1 - f, z, col.glass);
    B.aux = 0;
  }
}

function row(o, b, e, k, p, st, R) {
  const front = e.i === 0, road = front || e.i === b.cornerEdge || (b.shape && e.i === b.chamfer);
  if (b.shape && e.len < 1.5) return; // 짧은 변에는 창을 안 낸다
  const y = k * b.fh, L = e.len, B = o.form, col = p.col;
  const gallery = e.i === p.corridor && k > 0;
  if (!gallery && !e.open && (y < e.blockH || R('blind-' + e.i + '-' + k)() < 0.74)) return;
  if (!k && ((st.konbini && road) || (front && st.shop) || e.i === st.shopSide)) return;
  const main = front && k > 0;
  const face = gallery ? 'doors' : main ? p.face : road && k && p.face !== 'doors' ? p.face : 'service';
  const wrap = gallery || (main && p.deck === 'continuous');
  const n = face === 'band' ? 1 : Math.max(1, Math.round((L - 0.45) / (gallery ? 3.65 : face === 'service' ? 3.8 : p.pitch)));
  const step = (L - 0.44) / n, rng = R('row-' + e.i + '-' + k);
  const band = k === 1 && road ? st.signs.filter(d => d.kind === 'band' && d.e.p === e.p).sort((x, y) => y.y1 - x.y1)[0] : null; // 칸마다 간판 높이가 다르면 가장 높은 것에 맞춘다
  const deckY = Math.max(y, (band?.y1 ?? 0) + 0.18);
  const rail = (a, c) => {
    if (main || st.balcony < 0) st.balcony = e.i;
    balcony(B, e, a, c, deckY, p, gallery, k === 1 && e.i === p.E.K);
    if (!o.taken.has(e)) o.taken.set(e, []);
    o.taken.get(e).push({ a, c, low: deckY - 0.16, high: deckY + 1.98 });
    if (main && !gallery && c-a > 1.4 && (b.type === 'house' || b.type === 'mansion')) {
      const life = R('laundry-' + k + '-' + a.toFixed(2));
      if (life() < (b.type === 'house' ? 0.68 : 0.27)) drying(B, e, a, Math.min(c, a + 2.5), deckY, p.depth, life, col);
      else if (b.type === 'house') housePot(B, e, c - 0.31, p.depth * 0.48, deckY, life);
    }
  };
  if (wrap) rail(0.13, L - 0.13);
  // 1층 가게의 간판띠와 위층 부착 간판 아래에는 창을 뚫지 않는다.
  const plate = main && st.signs.find(d => d.kind === 'flat' && d.floor === k + 1);
  const blade = main && st.signs.find(d => d.kind === 'vsign');
  for (let j = 0; j < n; j++) {
    const x = 0.22 + step * j, mid = x + step * 0.5;
    const bay = main && (p.deck === 'loggia' || (p.deck === 'pocket' && j === (k + p.side) % n));
    const service = face === 'service';
    if (service && !road && rng() < 0.26) continue;
    // 계단 쪽은 꺾이는 지점까지 비우고, 그 너머의 방에는 채광창을 남긴다.
    if (!gallery && e.i === st.stair && (p.flip ? L - x - step : x) < 5.45) continue;
    const ratio = { slot: 0.43, pair: 0.68, wide: 0.84, band: 0.97, fin: 0.88, stagger: (j + k) % 2 ? 0.48 : 0.83, doors: 0.31, service: road ? 0.56 : 0.32 }[face];
    const width = Math.min(step - 0.15, Math.max(0.69, step * ratio));
    const center = gallery ? x + step * 0.30 : mid;
    // 돌출 간판 받침이 창을 관통하지 않게 끝 칸의 여백을 남긴다.
    const a = Math.max(center - width/2, blade && blade.t0 < 1 ? 0.44 : 0);
    const c = Math.min(center + width/2, blade && blade.t1 > L-1 ? L-0.44 : L);
    if (!k && front && o.entry) {
      const [l, r] = o.porch || o.entry;
      if (c > l - 0.18 && a < r + 0.18) continue;
    }
    if (bay) rail(x + 0.055, x + step - 0.055);
    let sill = service ? 1.05 : face === 'slot' ? 0.52 : face === 'fin' || face === 'band' ? 0.48 : 0.83;
    if (wrap || bay) sill = deckY - y + 0.08;
    const low = Math.max(y + sill, (band?.y1 ?? 0) + 0.09, (plate?.y1 ?? 0) + 0.07);
    const high = Math.min(y + b.fh - (face === 'fin' ? 0.23 : 0.45), low + (service ? 1.04 : gallery ? 2.08 : 2.64));
    const count = Math.max(1, Math.round(width / (face === 'pair' ? 1.1 : 1.45)));
    if (gallery) {
      reveal(o, e, a, c, low, high, 0.13, col, 0);
      B.erect(e, a, c, low, high, -0.13, col.accent);
      B.ebox(e, c - 0.16, c - 0.12, -0.14, -0.07, low + 0.84, low + 1.14, col.trim);
      pane(o, e, x + step * 0.58, x + step * 0.88, y + 1.22, high, col, o.light(y, j), 1, 0.14, 0.105);
    } else if (b.type === 'house' && !front && !bay && !wrap && e.open && width > 1 && rng() < 0.36) {
      houseShutter(o, e, a, c, low, high, col);
    } else {
      // 발코니의 출입문·층간 간판과 맞닿는 곳은 턱을 내밀지 않는다.
      const lip = !e.open || wrap || bay || plate || band ? 0 : k ? 0.105 : 0.018;
      pane(o, e, a, c, low, high, col, o.light(y, j), count, face === 'fin' ? 0.24 : 0.16, lip);
    }
    if (wrap && !gallery && j && b.type === 'mansion') {
      B.ebox(e, x - 0.034, x + 0.034, 0, p.depth - 0.13, deckY, y + b.fh - 0.18, col.trim);
    }
    if (main && face === 'fin') ledge(B, e, x - 0.07, x + 0.06, 0.42, y + (plate ? 0.66 : 0), y + b.fh, col.trim);
    if (main && b.type === 'office' && j && face !== 'fin') {
      ledge(B, e, x - 0.08, x + 0.08, 0.17, Math.max(y, (band?.y1 ?? 0) + 0.02), y + b.fh, col.trim);
    }
    if (!bay && !wrap && ((main && (face === 'pair' || face === 'stagger')) || (front && e.hw < 3))) {
      ledge(B, e, a - 0.07, c + 0.07, e.hw < 3 ? 0.41 : 0.22, high, high + 0.085, col.accent);
      if (e.hw < 3) for (const t of [a - 0.04, c + 0.04]) {
        const base = B.pt(e, t, 0), tip = B.pt(e, t, 0.34);
        B.quad(W(base, high - 0.26), W(tip, high - 0.04), W(tip, high), W(base, high - 0.22), col.frame);
      }
    }
  }
  if (main && face === 'band') {
    ledge(B, e, 0, L, 0.19, y + b.fh - 0.38, y + b.fh - 0.09, col.accent);
    if (p.family === 'pencil') ledge(B, e, 0, 0.18, 0.25, y, y + b.fh, col.trim);
  }
}

export function generate(b, output) {
  // 깎은 모퉁이는 원래의 꺾인 편의점과 사선 처리를 그대로 쓴다.
  if (!b.rect && !b.shape) return polygon(b, output);
  const R = name => mulberry32(subSeed(b.seed, name));
  const p = plan(b, R); if (b.world && b.konSite && b.floors < 3) p.roof = 'crest'; /* 편의점에 박공지붕이 얹혀 있었다(2026-12-24). 평지붕에 앞만 세운 벽 */
  const tiers = volumes(b, p), top = tiers.at(-1);
  const o = { ...output, finish: p.finish, cuts: new Map(), taken: new Map(), light: roomLights(b, R('rooms')) };
  const st = { setback: tiers.length - 1, gable: false, shop: false, awning: false, konbini: false,
    stair: -1, balcony: -1, vsign: 0, billboard: false, ribbon: p.face === 'band' && b.floors > 1,
    lights: [], signs: [], doors: [], look: { wall: p.hex, pat: Math.floor(p.finish.upper) },
    design: { label: p.label, family: p.family, face: p.face, deck: p.deck, rail: p.rail, mass: p.mass, roof: p.roof, corridor: p.corridor, border: p.border } };
  street(o, b, st, p.col, R);
  signs(o, b, tiers, st, R, p.col);
  if (st.vsign && p.deck === 'pocket') p.deck = st.design.deck = 'none';
  if (p.stair > 0 && (p.corridor === p.E.K || !(p.stair === p.E.K ? top.back : top.front || (p.side === p.stair && top.side)))) {
    st.stair = p.stair;
    p.flip = p.stair === p.E.K ? !!b.stairFrom : (p.stair < p.E.K) === (p.corridor === p.E.K);
    stairs(o.form, b, p, top);
  }
  for (const t of tiers) {
    for (const e of t.edges) {
      for (let k = t.from; k < t.to; k++) {
        row(o, b, e, k, p, st, R);
      }
      const base = Math.max(t.from, 1) * b.fh, cap = t.to * b.fh;
      if (e.i === 0 && cap > base && p.deck === 'none' && p.face !== 'fin') {
        if (p.border === 'frame') {
          for (const x of [0, e.len - 0.18]) ledge(o.form, e, x, x + 0.18, 0.21, base, cap, p.col.trim);
          ledge(o.form, e, 0.18, e.len - 0.18, 0.21, cap - 0.15, cap, p.col.trim);
        } else if (p.border === 'stripe' && p.face !== 'band') {
          for (let y = base + b.fh; y < cap - 0.1; y += b.fh) ledge(o.form, e, 0, e.len, 0.13, y - 0.17, y + 0.03, p.col.accent);
        }
      }
      const near = st.signs.filter(d => d.e.p === e.p && d.lit && d.kind !== 'board');
      if (t.from === 0) {
        wall(o, e, 0, b.fh, p.col, near);
      }
      if (t.to > 1) wall(o, e, Math.max(1, t.from) * b.fh, t.to * b.fh, p.col, near);
    }
    o.form.cap(t.ring, t.to * b.fh, p.col.top);
    if (t !== top && p.corridor !== p.E.K) {
      const next = tiers[tiers.indexOf(t) + 1], y = t.to * b.fh;
      const i = next.front > t.front ? 0 : next.side > t.side ? p.side : p.E.K, e = t.edges[i];
      o.form.ebox(e, 0.08, e.len - 0.08, -0.18, -0.05, y, y + 0.77, p.col.trim);
      o.form.ebox(e, 0.06, e.len - 0.06, -0.21, -0.03, y + 0.77, y + 0.85, p.col.frame);
    }
  }
  fittings(o, b, p, st, tiers, R);
  roof(o.roof, top, b, p, st, R);
  return st;
}
