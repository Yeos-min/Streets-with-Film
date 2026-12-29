// 발밑 높이를 자료에서 만든다(2026-12-26, 웹 워커). 도시를 만드는 일꾼은 함수를 못 넘기므로 숫자만 보내고, 화면 쪽이 여기서 함수를 만든다.
// 일꾼 없이 한 줄로 돌 때(화면 없는 시험, 옛 도시)도 같은 것을 쓴다. 자료를 만드는 쪽은 lots/ground.js groundData, 역 바닥은 roads/stationway.js·stationland.js.
import THREE from '../../src/three.js'; import { pointInRing } from '../../src/util.js';
import { CURB_H, carrDist } from '../roads/roadnet.js'; import { fanAt } from '../roads/juncfan.js';
import { cutDepth, railZAt } from '../roads/railsplit.js';
import { apronH } from './apron.js';
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], dot = (a, b) => a[0] * b[0] + a[1] * b[1], crs = (a, b) => a[0] * b[1] - a[1] * b[0];
const within = (bb, x, y) => x >= bb[0] && x <= bb[1] && y >= bb[2] && y <= bb[3];
/** 블록 밑판의 높이. L = { k: 0 기운 판, 1 물, 2 깎은 선로 띠, a, b, c } */
export const lowFn = (L, { water, rails, G }) => (L.k === 1 ? p => water(p) + L.c : L.k === 2 ? p => L.a * p[0] + L.b * p[1] + L.c + cutDepth(railZAt(rails, p)) : L.k === 3 ? p => Math.min(L.a * p[0] + L.b * p[1] + L.c, G(p[0], p[1]) + CURB_H - 0.04) /* 새 도시: 길보다 솟지 않는다(2026-12-27: 길고 좁은 블록의 판이 길이 내려간 데서 1.2m 턱이 되어 鶴川駅 입구를 막았다) */ : p => L.a * p[0] + L.b * p[1] + L.c);
/** 깃대(좁은 진입로)의 높이. q = { p0, d, len, T, n } */
export const poleFn = (q, Gp) => p => { let k = Math.max(0, Math.min(1, dot(sub(p, q.p0), q.d) / q.len)); const g = Gp([p[0] - q.d[0] * k * q.len, p[1] - q.d[1] * k * q.len], CURB_H); if (q.n) k = Math.min(q.n, Math.floor(k * q.n + 1e-6) + 1) / q.n; return g + (q.T - g) * k; };
/** 큰 공원의 땅(lots/bigpark.js parkGrid): 칸마다 왼쪽 아래에서 오른쪽 위로 그은 선으로 나뉜 두 판 */
export const gridH = (g, x, y) => { const u = (x - g.x0) / g.st, v = (y - g.y0) / g.st, i = Math.max(0, Math.min(g.nx - 2, Math.floor(u))), j = Math.max(0, Math.min(g.ny - 2, Math.floor(v))), a = u - i, b = v - j, k = j * g.nx + i, h = g.h, p = h[k], r = h[k + g.nx + 1]; return a >= b ? p + (h[k + 1] - p) * a + (r - h[k + 1]) * b : p + (h[k + g.nx] - p) * b + (r - h[k + g.nx]) * a; };
/** 그 자리의 물 높이: 새 도시는 자리마다(city/world/levels.js waterAt) */
export const waterFn = spec => (spec && spec.world && typeof spec.water === 'function' ? p => spec.water([p]) : () => 0);
/** 강가의 칸들(lots/river.js)에서 그 자리의 높이(2026-12-27: 전에는 강 블록 안이 다 물 높이라 물가 벽을 지나 물 위를 걸어 다녔다). bank = { n: 칸마다 꼭짓점 수, v: [x, y, 높이]… }. 칸 밖(물)이면 null */
export function bankFn(bank) {
  const G = 8, H = new Map(), C = []; let k = 0; for (const n of bank.n) { const P = []; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < n; i++, k += 3) { const x = bank.v[k], y = bank.v[k + 1]; P.push([x, y, bank.v[k + 2]]); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } for (let i = Math.floor(x0 / G); i <= Math.floor(x1 / G); i++) for (let j = Math.floor(y0 / G); j <= Math.floor(y1 / G); j++) { const q = i * 100003 + j; (H.get(q) || H.set(q, []).get(q)).push(C.length); } C.push(P); }
  return (x, y) => { for (const i of H.get(Math.floor(x / G) * 100003 + Math.floor(y / G)) || []) { const P = C[i], a = P[0]; for (let j = 1; j + 1 < P.length; j++) { const b = P[j], c = P[j + 1], bx = b[0] - a[0], by = b[1] - a[1], cx = c[0] - a[0], cy = c[1] - a[1], D = bx * cy - by * cx; if (Math.abs(D) < 1e-9) continue; const px = x - a[0], py = y - a[1], u = (px * cy - py * cx) / D, v = (bx * py - by * px) / D; if (u >= -1e-3 && v >= -1e-3 && u + v <= 1.001) return a[2] + (b[2] - a[2]) * u + (c[2] - a[2]) * v; } } return null; };
}
/** 사도의 높이(2026-12-27): 가운데 줄의 땅 높이. 옆으로는 평평하다. 전에는 자리마다 제 땅 높이를 따라서, 옆으로 기운 비탈에서는 폭 4m 길이 반으로 접힌 지붕처럼 꺾였다. ax = [가운데 x, y, 축 x, y, 반길이] */
export const laneH = (ax, p, Gp) => { const s = Math.max(-ax[4], Math.min(ax[4], (p[0] - ax[0]) * ax[2] + (p[1] - ax[1]) * ax[3])); return Gp([ax[0] + ax[2] * s, ax[1] + ax[3] * s], CURB_H); };
/** D = groundData의 자료. G(x, y): 땅 높이, net: 길 그물, water(p): 그 자리의 물 높이 */
export function makeGround(D, { G, net, water }) {
  const Gp = (p, dh = 0) => G(p[0], p[1]) + dh, lane = p => Gp(p, CURB_H), rails = D.rails;
  const S = D.blocks.map(b => ({ ...b, low: lowFn(b.low, { water, rails, G }), bank: b.bank ? bankFn(b.bank) : null, poles: b.poles.map(q => ({ ring: q.ring, h: q.hg ? p => gridH(q.hg, p[0], p[1]) : q.pln ? p => q.pln[0] * p[0] + q.pln[1] * p[1] + q.pln[2] : q.lane ? (q.ax ? p => laneH(q.ax, p, Gp) : lane) : poleFn(q, Gp) })), aprons: b.aprons.map(o => { const q = { l: o.slope ? { slopeH: o.ax ? p => laneH(o.ax, p, Gp) : lane } : null, T: o.T, z: o.z, zs: o.zs }; return { ring: o.ring, h: p => apronH(q, p, o.ms) }; }) }));
  /** 블록(제 것) 안이면 그 자리 높이, 아니면 null */
  const blockGround = (x, y) => {
    for (const b of S) {
      if (!within(b.bb, x, y) || !pointInRing([x, y], b.ring)) continue;
      if (b.wet && b.wet.some(z => pointInRing([x, y], z))) continue; // 강가의 건물 띠: 물 블록 안에 있지만 땅은 그 띠의 필지 것이다(2026-12-25: 물 높이로 잡혀서 가게 앞이 2.6m 낭떠러지로 막혀 있었다)
      for (const f of b.flights) { const q = sub([x, y], f.A), sv = dot(q, f.u), dv = dot(q, f.m); if (sv >= f.s0 && sv <= f.s1 && dv >= -0.02 && dv <= f.depth + 0.02) return f.ramp ? Gp([x, y], CURB_H) + (f.T - Gp([x, y], CURB_H)) * Math.max(0, Math.min(1, dv / f.depth)) : f.gc + (Math.min(f.n - 2, Math.max(0, Math.floor(dv / f.tr))) + 1) * f.h; }
      for (const g of b.garages) { const q = sub([x, y], g.A), sv = dot(q, g.u), dv = dot(q, g.m); if (sv >= g.s0 && sv <= g.s1 && dv >= -0.02 && dv <= g.d + 0.02) return g.fl; } // 차고 칸 바닥
      for (const o of b.aprons) if (pointInRing([x, y], o.ring)) { for (const s of D.steps) { const d = [x - s.m[0], y - s.m[1]]; if (Math.abs(dot(d, s.t)) < s.hw && Math.abs(crs(d, s.t)) < s.hd) return s.y; } return o.h([x, y]); } // 앞마당과 문 앞 디딤돌
      for (const po of b.poles) if (pointInRing([x, y], po.ring)) return po.h([x, y]); // 깃대(비탈)
      for (const f of b.flats) if (within(f.bb, x, y) && pointInRing([x, y], f.poly)) return f.y;
      for (const st of b.strips) { const px = x - st.o[0], py = y - st.o[1], s = px * st.d[0] + py * st.d[1], a = px * st.t[0] + py * st.t[1]; if (s >= -0.05 && s <= st.len + 0.05 && Math.abs(a) <= st.H + 0.05) return G(x, y) + st.h0 + ((st.h1 - st.h0) * Math.max(0, Math.min(1, s / st.len))); }
      if (b.bank) { const v = b.bank(x, y); if (v !== null) return v; }
      return b.low([x, y]);
    }
    return null;
  };
  /** 차도와 보도의 높이 */
  //   차 드나드는 자리(lots/driveway.js)에서는 보도의 차도 쪽이 비탈로 내려간다. drv = [길의 시작 x, y, 길 방향 x, y, 보도 쪽 x, y, 차도 반폭, 비탈 깊이, a, b, (옆 비탈 길이 0.6, 턱 0.05)](2026-12-28: 그림만 낮고 발밑은 그대로라 행인이 10cm 떠서 걸었다)
  const drv = D.drv || [], dip = (x, y) => { let k = 0; for (const v of drv) { const px = x - v[0], py = y - v[1], q = px * v[4] + py * v[5] - v[6]; if (q < 0 || q > v[7]) continue; const t = px * v[2] + py * v[3], f = Math.max(0, v[8] - t, t - v[9]) / (v[10] ?? 0.6); if (f < 1) k = Math.max(k, (1 - f) * (1 - q / v[7]) * (CURB_H - (v[11] ?? 0.05))); } return k; };
  // 그려진 길의 높이(2026-12-28, 재 보고 찾음): 길 구간은 가운데 줄과 연석 줄, 보도 뒤끝을 곧게 잇고 교차로는 가운데에서 부채꼴로 잇는다(roads/surface.js). 땅 높이 함수(G)는 그 사이에서 굽어서, 그대로 쓰면 넓은 길과 큰 교차로에서 행인과 차가 10~20cm 뜨거나 묻혔다(시드 9 (184,271) 구획: 차도의 8%가 5cm 넘게)
  const fans = new Map(), fan = j => { let f = fans.get(j); if (f) return f; const P = j.ring.map(q => q.p), n = P.length, Z = P.map(p => G(p[0], p[1])), o = fanAt(P), z = o && G(o[0], o[1]), T = o ? P.map((a, i) => { const k = (i + 1) % n; return [o, a, P[k], z, Z[i], Z[k]]; }) : THREE.ShapeUtils.triangulateShape(P.map(p => new THREE.Vector2(p[0], p[1])), []).map(([a, b, c]) => [P[a], P[b], P[c], Z[a], Z[b], Z[c]]);
    f = { T, bb: P.reduce((b, p) => [Math.min(b[0], p[0]), Math.max(b[1], p[0]), Math.min(b[2], p[1]), Math.max(b[3], p[1])], [1e9, -1e9, 1e9, -1e9]) }; fans.set(j, f); return f; };
  const drawn = !D.nw ? G : (x, y) => {
    for (const s of net.segs) { const px = x - s.o[0], py = y - s.o[1], t = px * s.d[0] + py * s.d[1]; if (t < s.s0 || t > s.s1) continue; const a = px * s.n[0] + py * s.n[1], o = Math.abs(a); if (o > s.c + (s.w || 0) || !(s.c > 0.5)) continue; if (s.e && s.e.fl && s.e.fl.length) return G(x, y); /* 계단길 */ const g = a < 0 ? -1 : 1, at = r => G(s.o[0] + s.d[0] * t + s.n[0] * g * r, s.o[1] + s.d[1] * t + s.n[1] * g * r), zc = at(s.c); if (o <= s.c) { const z0 = at(0); return z0 + ((zc - z0) * o) / s.c; } return zc + ((at(s.c + s.w) - zc) * (o - s.c)) / s.w; }
    for (const j of net.juncs) { const f = fan(j); if (!within(f.bb, x, y)) continue; for (const [o, a, b, z0, z1, z2] of f.T) { const ax = a[0] - o[0], ay = a[1] - o[1], bx = b[0] - o[0], by = b[1] - o[1], q = ax * by - ay * bx; if (Math.abs(q) < 1e-6) continue; const X = x - o[0], Y = y - o[1], u = (X * by - Y * bx) / q, v = (ax * Y - ay * X) / q; if (u >= 0 && v >= 0 && u + v <= 1) return z0 + (z1 - z0) * u + (z2 - z0) * v; } }
    return G(x, y);
  };
  const roadGround = (x, y) => { const t = Math.min(1, carrDist(net, x, y, 0.3) / 0.25), h = CURB_H * t * t * (3 - 2 * t); return drawn(x, y) + (drv.length && h > 0 ? Math.max(0, h - dip(x, y)) : h); };
  return { blockGround, roadGround, groundAt: (x, y) => blockGround(x, y) ?? roadGround(x, y) };
}
