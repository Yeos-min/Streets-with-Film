// 「건물 생성 2」 코덱스 숙제 12·13(2026-12-12~13, prototype/codex/)를 옮긴 것. import 경로만 이 폴더에 맞게 바꿨다. 숙제 13을 예오스가 합치기로(2026-12-13), 지금 기본 생성기.
// 예전 생성기(rules.js의 generate)는 백업으로 남아 있고 주소 ?bldg=old로 볼 수 있다(lots/lots.js).
// 원본 ../dusk/buildings/rules.js에서 분리한 공통부. 대지·창 점등 키와 1층 유리, 문, 광원은 호환용으로 유지한다.
// 원본을 수정할 수 없는 시험판이다. 합칠 때는 이 부분을 양쪽 생성기가 공유한다.
import { lin, pick, W, mixc, mulberry32 } from '../../src/util.js';
import { P } from '../../src/palette.js';
import THREE from '../../src/three.js'; const { OctahedronGeometry } = THREE;
import { konbiniBent } from './rules.js';

export function subSeed(seed, name) {
  let h = (seed | 0) ^ 0x9e3779b9;
  for (let i = 0; i < name.length; i++) { h = Math.imul(h ^ name.charCodeAt(i), 0x01000193); h ^= h >>> 13; }
  return h | 0;
}

// 오피스와 점포는 층 단위, 맨션은 세대 단위로 점등한다. 같은 층의 다른 변도 같은 결정을 쓴다.
export function roomLights(b, rng) {
  const rooms = new Map(), apartment = b.type === 'mansion';
  // 주택 0.62(2026-12-11, 예오스: 골목 주택이 초저녁에도 늘 어둡다. 저녁엔 대부분 집에 사람이 있다). 밤이 깊으면 daynight.js winOn이 줄인다
  const chance = (b.world ? { office: 0.6, zakkyo: 0.62, low: 0.6, house: 0.74, mansion: 0.6 } : { office: 0.44, zakkyo: 0.40, low: 0.38, house: 0.62, mansion: 0.35 })[b.type]; // world: 새 도시(2026-12-24, 예오스: 빛이 없는 건물). 저녁 7~10시의 몫 [Claude 짐작]. 밤이 깊으면 winOn이 줄인다(평일 새벽 1시에 90%가 잔다, 2001년 사회생활기본조사)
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
export function signBody(o, st, d) {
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

function houseEntry(o, b, e, col, porch, life) {
  const B = o.form, w = Math.min(e.len - 0.66, 2.55 + porch() * 1.45), side0 = Math.floor(porch() * 3), side = b.entrySide ?? side0; // b.entrySide: 현관을 어느 쪽에 낼지 정해 준 집(깃대 필지, lots/lots.js)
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
export function housePot(B, e, t, z, y, rng) {
  const p = B.pt(e, t, z), f = 0.75 + rng() * 0.43;
  B.cyl(p, y, y + 0.27 * f, 0.15 * f, 0.20 * f, 8, lin(pick(rng, ['#9b654e', '#7b7770', '#aa8a68'])), lin('#38332a'));
  for (let i = 0; i < 4; i++) {
    const a = rng() * 6.283, r = i ? 0.14 * f : 0;
    B.blob(HOUSE_LEAVES, p[0] + Math.cos(a) * r, y + (i ? 0.40 : 0.52) * f, -p[1] + Math.sin(a) * r, 0.17 * f, 0.20 * f, 0.16 * f, a, lin(i % 2 ? '#526545' : '#3e593e'));
  }
}

function cut(o, e, a, c, low, high) {
  if (!o.cuts.has(e)) o.cuts.set(e, []);
  o.cuts.get(e).push({ a, c, low, high });
}
export function wall(o, e, bottom, top, col, nearby) {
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
  const holes = (o.cuts.get(e) || []).filter(h => h.low >= bottom && h.high <= top).sort((a, b) => a.a - b.a);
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
export function ledge(B, e, a, c, d, low, high, color) {
  const p = B.pt(e, a, 0), q = B.pt(e, c, 0), r = B.pt(e, c, d), s = B.pt(e, a, d);
  B.vquad(p, s, low, high, color); B.vquad(s, r, low, high, color); B.vquad(r, q, low, high, color);
  B.quad(W(p, high), W(s, high), W(r, high), W(q, high), color);
  B.quad(W(p, low), W(q, low), W(r, low), W(s, low), color);
}

// 양쪽 벽 두께와 인방 밑면. 모퉁이 통유리는 턱과 천장을 대각선으로 맞댄다.
export function reveal(o, e, a, c, low, high, depth, col, lip) {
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

// 한 건물 1층의 가게 수: [앞면 폭(m) 밑, 1·2·3·4칸의 쌓은 몫]. 27m 위는 폭 6~10m마다 한 칸(신주쿠·시부야에서 둘레 45m에 가게 25곳 넘는 데의 건물 384채, OSM × PLATEAU, 조사/2026-12-23_건물바닥_모양.md 7절)
const TEN = [[8, 0.75, 0.98, 1], [12, 0.6, 0.87, 0.96, 1], [18, 0.55, 0.78, 0.95, 1], [27, 0.36, 0.57, 0.78, 1]];
function tenants(o, b, st, e, col, R, tag, entry) {
  const r = R('tenant-' + tag), T = 0.35, ew = b.type === "office" ? 2.7 : 1.9, wA = e.len - 2 * T, hasE = entry && wA - ew >= 3.2, wS = hasE ? wA - ew : wA, row = TEN.find(q => e.len < q[0]), u = r();
  let n = row ? Math.max(1, row.findIndex((v, i) => i > 0 && u <= v)) : Math.max(4, Math.round(wS / (6 + 4 * u))); if (b.type === 'low' && r() < 0.5) n = 1; n = Math.max(1, Math.min(n, Math.floor(wS / 2.9)));
  const g = Array.from({ length: n }, () => 0.7 + 0.8 * r()), sum = g.reduce((x, y) => x + y, 0), at = !hasE ? -1 : r() < 0.7 ? (r() < 0.5 ? 0 : n) : Math.floor(r() * (n + 1)); let x = T;
  const door = () => { entrance(o, e, b.type === 'low' ? 'zakkyo' : b.type, x + ew / 2, col, R('entry-lit')); st.doors.push({ e, a: o.entry[0], c: o.entry[1], kind: b.type === 'house' ? 'mansion' : b.type }); x += ew; };
  for (let i = 0; i < n; i++) {
    if (i === at) door();
    const w = (wS * g[i]) / sum, t0 = x + (i || at === 0 ? 0.16 : 0), t1 = x + w - (i < n - 1 || at === n ? 0.16 : 0), gTop = Math.min(2.3 + 0.35 * r(), b.fh - 0.5), lit = r() < 0.927 ? 1 + (Math.floor(r() * 64) + 0.5) / 64 : 0, mid = (t0 + t1) / 2; x += w; // 0.927: 빈 가게 7.3%(2003년 무렵 상점가 전국 평균)
    storefront(o, e, t0, t1, gTop, col); st.doors.push({ e, a: mid - Math.min(0.8, (t1 - t0) / 2), c: mid + Math.min(0.8, (t1 - t0) / 2), kind: 'shop' });
    if (lit) { o.form.aux = lit; o.form.erect(e, t0, t1, STEP, gTop, -SHOP_DEPTH, lin(P.shopDark)); o.form.aux = 0; st.lights.push({ a: o.form.pt(e, t0 + 0.3, 0.6), b: o.form.pt(e, t1 - 0.3, 0.6), h: gTop * 0.55, kind: 'shop', key: lit }); }
    else shutter(o.form, e, t0, t1, gTop, col, R('shutter-' + tag + i));
    const aw = r() < 0.4, ac = lin(pick(r, P.awning)), bh = 0.5 + 0.35 * r(), y0 = Math.min(gTop + 0.16 + 0.12 * r(), b.fh - 0.3), y1 = Math.min(y0 + bh, b.fh + 0.3), lk = r() < 0.92;
    if (aw) { st.awning = true; const p = (t, z) => o.form.pt(e, t, z), a = p(t0 - 0.05, 0.02), c = p(t1 + 0.05, 0.02), d = 0.7 + 0.4 * r(), a2 = p(t0 - 0.05, d), c2 = p(t1 + 0.05, d), yw = y0 - 0.03, yo = yw - 0.34; o.form.quadUp(W(a, yw), W(c, yw), W(c2, yo), W(a2, yo), ac); o.form.vquad(a2, c2, yo - 0.18, yo, ac); }
    if (b.fh >= 2.9 && (lit || r() < 0.6)) signBody(o, st, { kind: 'band', e, t0, t1, o0: 0.02, o1: 0.1 + 0.08 * r(), y0, y1, lit: !!lit && lk, key: lit });
  }
  if (at === n) door();
}

// 위층은 이 함수에서 만들지 않는다. 기존 1층과 같은 난수 줄기를 같은 순서로 소비한다.
export function street(o, b, st, col, R) {
  const front = b.edges[b.front], side = b.edges[b.cornerEdge], fh = b.fh;
  const rl = R('lit'), rShop = R('shop'), shopRoll = rShop();
  const konbini = !!(side && !b.noKon && front.len >= KON.minFront && side.len >= KON.minSide && fh >= KON.minFh &&
    (b.konSite ? KON.p[b.type] > 0 : R('konbini')() < KON.p[b.type]));
  const home = b.type === 'house';
  const SHOP_P = { zakkyo: 0.92, house: 0.4, low: 0.95, office: 0.6, mansion: 0.55 };
  const shop = !konbini && !b.noShop && front.roadDist <= 2.5 && front.len >= 3 && shopRoll < SHOP_P[b.type];
  if (konbini) {
    st.konbini = true;
    st.kbrand = b.konBrand ?? -1;
    // 유리 윗선은 기존 맨션의 발코니 후보로 계산한다. 새 난간은 유리와 간판이 정해진 뒤 올린다.
    let balcony = null, best = 0;
    if (b.type === 'mansion') for (const edge of b.edges) {
      if (!edge.open || edge.clear < 1.6 || edge.len < 6) continue;
      const score = edge.len * (1 + 0.4 * Math.max(0, -edge.n[1]));
      if (score > best) { best = score; balcony = edge; }
    }
    if (b.shape && (b.chamfer >= 0 || Math.abs((front.k1 ?? 1) - 1) > 0.02)) konbiniBent(o, b, front, side, fh, R('konbini-form'), balcony === front || balcony === side, st, col); // 직각이 아닌 모퉁이
    else konbiniFloor(o, front, side, fh, R('konbini-form'), balcony === front || balcony === side, st, col);
  } else if (shop && b.multi) { // 새 도시: 1층을 가게 여러 칸으로 나누고 위층으로 가는 입구를 둔다. 길모퉁이면 옆길 쪽에도
    st.shop = true; tenants(o, b, st, front, col, R, 'front', b.floors >= 3 || b.type === 'mansion' || b.type === 'office');
    if (side && side.len >= 5 && side.roadDist <= 2.5 && R('side-shops')() < (b.type === 'zakkyo' || b.type === 'low' ? 0.8 : 0.45)) { tenants(o, b, st, side, col, R, 'side', false); st.shopSide = side.i; }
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
}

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

// 거리의 색과 이웃 회피 순서를 그대로 공유한다. 주택의 도장과 지붕 표면은 원본의 전용 줄기를 쓴다.
export function finishes(b, R) {
  const rc = R('color'), home = b.type === 'house';
  const avW = b.avoid?.length ? new Set(b.avoid.map(x => x.wall)) : null, avP = b.avoid?.length ? new Set(b.avoid.map(x => x.pat)) : null;
  let wallHex = pickAv(rc, P.walls[b.type], avW);
  const col = {
    wall: lin(wallHex), top: lin(pick(rc, P.roofTop)), tile: lin(pick(rc, P.tile)),
    glass: lin(pick(rc, P.glass)), frame: lin(pick(rc, P.frame)), stair: lin(pick(rc, P.stair)), awning: lin(pick(rc, P.awning)),
  };
  if (home) {
    const tint = R('house-paint');
    wallHex = pickAv(tint, ['#beb3a5', '#c7beb0', '#a3aaa2', '#ab988a', '#9da5ab', '#a99d83'], avW); col.wall = lin(wallHex);
    col.plinth = mixc(col.wall, lin('#716b61'), 0.60);
    const paint = [
      ['#634944', '#80584d', '#444250'], // 기와
      ['#535a64', '#656470', '#514e4b'], // 슬레이트
      ['#4c6264', '#685453', '#465469'], // 함석
    ];
    const material = R('house-roof-material');
    col.tile = lin(pick(material, pick(material, paint)));
  }
  col.trim = mixc(col.wall, [1, 1, 1], 0.35);
  col.wallDark = mixc(col.wall, lin('#5a6274'), 0.25);
  col.accent = mixc(col.wallDark, col.frame, 0.35);
  const finish = wallFinish(b.type, b.fh, R(home ? 'house-material' : 'material'), avP);
  return { col, finish, hex: wallHex };
}
