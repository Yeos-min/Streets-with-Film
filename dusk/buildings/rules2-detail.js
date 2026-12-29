// 「건물 생성 2」 코덱스 숙제 12·13(2026-12-12~13, prototype/codex/)를 옮긴 것. import 경로만 이 폴더에 맞게 바꿨다. 숙제 13을 예오스가 합치기로(2026-12-13), 지금 기본 생성기.
// 예전 생성기(rules.js의 generate)는 백업으로 남아 있고 주소 ?bldg=old로 볼 수 있다(lots/lots.js).
// 숙제 13. 거리층의 유리·문·차양을 확정한 뒤 비어 있는 벽만 설비 자리로 쓴다.
import { lin, pick, mixc } from '../../src/util.js';
import { housePot, ledge, reveal, signBody } from './rules2-base.js';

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

export function houseShutter(o, e, a, c, low, high, col) {
  reveal(o, e, a, c, low, high, 0.16, col, 0.018);
  const B = o.win, metal = mixc(col.frame, lin('#a19a8b'), 0.54);
  B.ebox(e, a, c, -0.14, -0.048, low, high, metal);
  B.ebox(e, a, c, -0.13, -0.027, high - 0.09, high, col.frame);
  const dark = metal.map(n => n * 0.72);
  for (let y = low + 0.09; y < high - 0.12; y += 0.085) B.erect(e, a + 0.04, c - 0.04, y, y + 0.012, -0.046, dark);
}

function downpipe(B, e, x, height, col, offset) {
  const pipe = mixc(col.wall, lin('#737d80'), 0.68);
  B.ebox(e, x - 0.042, x + 0.042, offset, offset + 0.085, 0.14, height, pipe);
  for (let y = 0.34; y < height; y += 2.8) {
    B.erect(e, x - 0.061, x + 0.061, y, y + 0.05, offset + 0.09, col.frame);
    B.vquad(B.pt(e, x, 0), B.pt(e, x, offset), y, y + 0.05, col.frame);
  }
  ledge(B, e, x - 0.052, x + 0.052, offset + 0.14, 0.08, 0.17, pipe);
}

function meter(B, e, x, top) {
  const body = lin('#acaea2'), cap = lin('#656d71');
  B.ebox(e, x - 0.125, x + 0.125, 0, 0.13, 1.24, 1.60, body);
  B.ebox(e, x - 0.14, x + 0.14, 0, 0.16, 1.60, 1.64, cap);
  B.erect(e, x - 0.083, x + 0.083, 1.40, 1.52, 0.134, lin('#3e5059'));
  B.erect(e, x - 0.065, x + 0.036, 1.43, 1.49, 0.137, lin('#9bada7'));
  for (const [y0,y1] of [[0.16,1.24],[1.64,top]]) {
    B.erect(e, x - 0.021, x + 0.021, y0, y1, 0.015, cap);
  }
}

// 묶음별로 필요한 폭을 먼저 떼어 놓는다. 유리, 현관, 난간과 간판 영역은 제외한다.
function vacant(o, st, e, width, low, high, right, margin) {
  const holes = [...(o.cuts.get(e) || []), ...(o.taken.get(e) || [])];
  for (const d of st.signs) if (d.e.p === e.p && d.kind !== 'board') {
    holes.push({ a: d.t0, c: d.t1, low: d.y0, high: d.y1 });
  }
  const sign = right ? -1 : 1;
  let x = right ? e.len - margin - width : margin;
  while (x >= margin - 1e-5 && x + width <= e.len - margin + 1e-5) {
    const hit = holes.find(h => h.low < high && h.high > low && h.a < x + width && h.c > x);
    if (!hit) {
      if (!o.taken.has(e)) o.taken.set(e, []);
      o.taken.get(e).push({ a: x, c: x + width, low, high });
      return x;
    }
    x = (right ? hit.a - width : hit.c) + 0.035 * sign;
  }
  return null;
}

export function fittings(o, b, p, st, tiers, R) {
  const e = b.edges[0], B = o.form, home = b.type === 'house';
  const small = home || b.type === 'low' || b.floors <= 3;
  const lane = e.hw < 3 && small, right = R('utilities-side')() < 0.5;
  const sides = [e, ...b.edges.slice(1).filter(s => s.open && s.i !== st.stair && s.i !== b.cornerEdge)];
  const height = tiers[0].to * b.fh;
  // 모퉁이 편의점의 유리·간판이 꺾이는 자리는 비운다.
  if (!st.konbini) {
    const x = vacant(o, st, e, 0.15, 0, height, right, 0.043);
    if (x !== null) {
      const frame = p.border === 'frame' && p.deck === 'none' && b.floors > 1;
      downpipe(B, e, x + 0.075, height, p.col, frame || p.face === 'band' ? 0.22 : 0.045);
    }
  }
  // 큰길의 단층 매장은 통유리 양옆의 좁은 기둥을 비워 둔다.
  const clearShop = b.type === 'low' && !lane && st.shop;
  if (lane || (small && !clearShop && R('meters')() < 0.48)) {
    for (const side of sides) {
      const x = vacant(o, st, side, 0.30, 0, b.fh - 0.18, !right, 0.027);
      if (x !== null) { meter(B, side, x + 0.15, b.fh - 0.18); break; }
    }
  }
  if (lane || (home && R('wall-ac')() < 0.87) || (!home && !clearShop && R('side-ac')() < 0.30)) {
    const width = 0.66 + R('ac-width')() * 0.13;
    for (const side of sides) {
      const levels = [0.25];
      if (height > b.fh + 1) levels.unshift(b.fh + 0.20);
      let placed = false;
      for (const y of levels) {
        const x = vacant(o, st, side, width + 0.13, y - 0.10, y + 0.46, right, 0.24);
        if (x === null) continue;
        houseAC(B, side, x, width, y);
        ledge(B, side, x + width, x + width + 0.09, 0.17, y + 0.08, y + 0.16, p.col.frame);
        placed = true;
        break;
      }
      if (placed) break;
    }
  }
  if (lane && !st.konbini && !st.shop) {
    const x = vacant(o, st, e, 0.78, 0.20, 1.21, !right, 0.22);
    if (x !== null) {
      ledge(B, e, x, x + 0.78, 0.36, 0.25, 0.33, p.col.frame);
      housePot(B, e, x + 0.38, 0.18, 0.33, R('garden'));
    }
  }
}

// 빨래봉은 구획 안에서만 쓰고 공용 복도의 통행 폭은 비운다.
export function drying(B, e, a, c, y, d, rng, col) {
  const z = d - 0.22, l = a + 0.2, r = c - 0.2;
  for (const x of [l,r]) B.ebox(e, x - 0.018, x + 0.018, z - 0.02, z + 0.02, y, y + 1.82, col.frame);
  B.ebox(e, l, r, z - 0.023, z + 0.023, y + 1.81, y + 1.85, col.trim);
  if (rng() < 0.74) {
    const tint = lin(pick(rng, ['#d6bfaa', '#a7b6b6', '#a18d8f']));
    for (const x of [l + 0.07, r - 0.45]) B.erect(e, x, x + 0.38, y + 1.22, y + 1.83, z + 0.024, tint);
  }
}

export function signs(o, b, tiers, st, R, col) {
  const front = b.edges[0], fh = b.fh, F = b.floors, h = b.h, shop = st.shop;
  const top = tiers.at(-1), firstShift = tiers.find(t => t.front || t.side);
  const rv = R('vsign'), vRoll = rv(), size = R('sign-size'), glow = R('sign-lit');
  const limit = (firstShift ? firstShift.from * fh : h) - 0.30, band = st.signs.find(d => d.kind === 'band');
  const first = Math.max(fh + 0.14, (band?.y1 || 0) + 0.32);
  // 새 도시의 여러 가게 빌딩: 층마다 세입자 간판 하나씩 세로로 쌓는다. 앞면이 넓으면 양 끝에, 길모퉁이면 옆길 쪽에도. 꼭대기는 큰길 32m·그 밖 16m(신주쿠구 2008~09년 간판 조사)
  if (b.multi && b.type === 'zakkyo' && F >= 2 && front.roadDist <= 2.5) {
    const top0 = Math.min(limit, front.hw >= 9 ? 32 : 16), side = b.edges[b.cornerEdge], S = [[front, vRoll < 0.5 ? 0 : 1]]; if (front.len > 13) S.push([front, vRoll < 0.5 ? 1 : 0]); if (side && side.len > 5 && side.roadDist <= 2.5) S.push([side, side.i > 0 && side.i <= 2 ? 0 : 1]);
    S.forEach(([e, end], si) => { if (rv() > (si ? 0.62 : 0.9)) return; const tc = end ? e.len - 0.3 : 0.3, half = 0.085 + 0.086 * size(), reach = 0.93 + size() * 0.45, gap = 0.1 + 0.09 * size();
      for (let k = 1; k < F; k++) { const y0 = Math.max(first, k * fh + gap / 2), y1 = Math.min((k + 1) * fh - gap / 2, k * fh + 2.9); if (y1 > top0 || y1 - y0 < 1.2) { if (y1 > top0) break; continue; } if (rv() > 0.84) continue;
        signBody(o, st, { kind: 'vsign', e, t0: tc - half, t1: tc + half, o0: 0.46, o1: reach, y0, y1, floor: k + 1, lit: glow() < 0.91 }); for (const y of [y0 + 0.15, y1 - 0.23]) ledge(o.form, e, tc - 0.04, tc + 0.04, 0.46, y, y + 0.08, col.frame); st.vsign++; } });
    const fr = R('floor-flat'); for (let k = 2; k < Math.min(F, 6); k++) if (front.len > 4.5 && fr() < 0.3) { const y0 = k * fh + 0.06, w = Math.min(front.len - 1.4, 2.6 + fr() * 3.4), x = 0.7 + fr() * (front.len - w - 1.4); if (y0 + 0.56 < limit) signBody(o, st, { kind: 'flat', e: front, t0: x, t1: x + w, o0: 0, o1: 0.095, y0, y1: y0 + 0.56, floor: k + 1, lit: glow() < 0.87 }); }
  } else if (front && front.roadDist <= 2.5 && (b.type === 'zakkyo' ? vRoll < 0.86 : b.type === 'house' ? shop && vRoll < 0.40 : b.type === 'office' && vRoll < 0.36)) {
    const e = front, tc = rv() < 0.5 ? e.len - 0.30 : 0.30;
    const half = 0.085 + 0.086 * size(), reach = 0.93 + size() * 0.53;
    const tall = size() < 0.37, gap = 0.10 + 0.09 * size();
    const step = tall ? Math.min(limit - first, 4.6 + size() * 3.4) : Math.min(fh, 1.65 + size() * 1.30);
    const count = tall ? 1 : Math.min(6, 2 + Math.floor(size() * Math.max(1, F - 1)));
    for (let i = 0; i < count; i++) {
      const y0 = first + i * step, y1 = Math.min(y0 + step - gap, limit);
      if (y1 - y0 < 1.38) break;
      signBody(o, st, { kind: 'vsign', e, t0: tc - half, t1: tc + half, o0: 0.46, o1: reach,
        y0, y1, floor: Math.min(F, i + 2), lit: glow() < 0.91 });
      for (const y of [y0 + 0.15, y1 - 0.23]) ledge(o.form, e, tc - 0.04, tc + 0.04, 0.46, y, y + 0.08, col.frame);
      st.vsign++;
    }
  }
  // 층 띠 위와 다음 창턱 사이의 벽만 쓴다. 모퉁이 돌출 간판 양쪽에 여백을 남긴다.
  const flat = R('wall-sign');
  if (front && !b.multi && b.type === 'zakkyo' && F >= 3 && front.len > 4.5 && flat() < 0.78) {
    const k = 2 + Math.floor(flat() * Math.min(2, F - 2)), y0 = k * fh + 0.06;
    const w = Math.min(front.len - 1.4, 3.0 + flat() * 3.6), x = 0.7 + flat() * (front.len - w - 1.4);
    if (y0 + 0.56 < limit) signBody(o, st, { kind: 'flat', e: front, t0: x, t1: x + w, o0: 0, o1: 0.095,
      y0, y1: y0 + 0.56, floor: k + 1, lit: glow() < 0.87 });
  }
  const rb = R('billboard'), bRoll = rb();
  if (F >= 4 && front.hw >= 4.5 && (b.type === 'zakkyo' || b.type === 'office') && bRoll < (b.multi ? (front.hw >= 9 ? 0.3 : 0.03) : 0.45)) {
    const e = top.edges[b.front], L = Math.min(e.len - 1, 7.5);
    if (L >= 3) {
      st.billboard = true;
      const t0 = (e.len - L) / 2, y0 = h + (b.type === 'office' ? 1.0 : 0.7) + 0.9, y1 = y0 + 2.4 + rb() * 1.2;
      const plate = { kind: 'board', e, t0, t1: t0 + L, o0: -0.65, o1: -0.55, y0, y1, lit: glow() < 0.92 };
      signBody(o, st, plate);
      const metal = lin('#6f7b83');
      for (const x of [t0 + 0.24, t0 + L - 0.24]) {
        for (const z of [-0.73, -1.24]) o.roof.ebox(e, x-0.06, x+0.06, z-0.07, z+0.07, h, y1+0.18, metal);
        o.roof.ebox(e, x-0.05, x+0.05, -1.30, -0.63, y0-0.09, y0+0.05, metal);
      }
      o.roof.ebox(e, t0+0.18, t0+L-0.18, -1.3, -1.17, y1+0.08, y1+0.19, metal);
    }
  }
}
