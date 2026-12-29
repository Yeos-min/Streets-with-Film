// 땅 높이(3단계, 2026-12-11). 근거는 조사_도시구획.md 5절. 방식과 수치는 Claude가 정했다(예오스가 정한 것: 시험 맵은 북쪽이 언덕).
// - 높이는 교차점에만 준다(시험 맵은 testmap.js의 TEST_HEIGHT). 교차로 가운데(길마다 T의 0.3배)는 평평하고, 길은 그 사이를 경사로 잇는다.
// - 길이 아닌 곳의 높이는 가까운 길들의 높이를 거리로 섞은 값이다(가까울수록 그 길을 따른다). 그래서 맵 어디서나 이어진 땅 높이 하나가 나온다.
// - 필지는 이 높이를 그대로 따르지 않고 앞 길 가운데 높이의 평평한 단으로 만든다(lots/ground.js, lots/lots.js).
// 좌표는 2D (x=동, y=북). three.js는 LBatch에만 쓴다.
import THREE from '../../src/three.js';
import { Batch } from '../../src/util.js';
import { pack, geometryOf, place } from './pack.js';

/** 길 토막들의 자료(makeTerrain의 data. 일꾼이 화면 쪽으로 보낸다) → 땅 높이 함수들.
 *  R: 그 거리 밖의 길은 셈하지 않는다(0이면 다 셈한다). 「도시」 구획마다 창이 달라도 같은 높이가 나오게 하려는 것 */
//  X: 건널목마다 { x, y, ux, uy 선로 방향, H 선로 띠의 반폭, B 길이 차지하는 반너비, d [음수 쪽, 양수 쪽] 길의 방향 }(2026-12-28, 예오스: 건널목 바닥이 솟아서 철길이 꺾인 채 떴다).
//    길이 선로로 내려가는 자리에서 길 옆 땅은 2~3m 높은데, 바닥은 가까운 길들의 높이를 섞은 값이라 길에서 3m만 벗어나도 솟았다. 띠 안에서는 선로를 따라 높이가 같다(길 가운데의 높이 그대로)
export function terrainOf({ flat, R, E, X = [] }) {
  // 길의 세로 모양: 교차로 구간은 평평, 그 사이는 곧은 경사이고 양끝 4m는 둥글게 잇는다. 가장 급한 곳의 경사 = dh / (len × (1 − k))
  const prof = (q, s) => {
    if (!q.dh) return q.h0;
    if (q.fl) { let h = q.h0; for (const f of q.fl) { if (s <= f.s0) break; if (s < f.s1) return f.h0 + ((f.h1 - f.h0) * (s - f.s0)) / (f.s1 - f.s0); h = f.h1; } return h; }
    const u = Math.max(0, Math.min(1, (s - q.t0) / q.len)), k = q.k, m = 2 * k * (1 - k);
    return q.h0 + q.dh * (u < k ? (u * u) / m : u > 1 - k ? 1 - ((1 - u) * (1 - u)) / m : (u - k / 2) / (1 - k));
  };
  /** 차도 면의 높이(보도·대지는 여기에 CURB_H를 더한다) */
  const R2 = R * R;
  const road0 = (x, y) => {
    let sw = 0, sh = 0, near = 1e18, nh = 0;
    for (const q of E) {
      const rx = x - q.ax, ry = y - q.ay, s = Math.max(0, Math.min(q.L, rx * q.dx + ry * q.dy)), px = rx - q.dx * s, py = ry - q.dy * s, d2 = px * px + py * py + 0.01;
      if (R2) { if (d2 < near) { near = d2; nh = prof(q, s); } if (d2 >= R2) continue; }
      const c = R2 ? 1 - d2 / R2 : 1, w = (c * c) / (d2 * d2);
      sw += w; sh += w * prof(q, s);
    }
    return sw > 0 ? sh / sw : nh;
  };
  const ease = t => { t = Math.max(0, Math.min(1, t)); return 1 - t * t * (3 - 2 * t); }, road = flat ? () => 0 : !X.length ? road0 : (x, y) => {
    for (const q of X) { const rx = x - q.x, ry = y - q.y, a = ry * q.ux - rx * q.uy, b = rx * q.ux + ry * q.uy, w = ease((Math.abs(a) - q.H - 0.6) / 4) * ease((Math.abs(b) - q.B) / 8); if (w <= 0) continue; const d = q.d[a > 0 ? 1 : 0], k = a / (d[1] * q.ux - d[0] * q.uy), h = road0(q.x + d[0] * k, q.y + d[1] * k); return w >= 1 ? h : h * w + road0(x, y) * (1 - w); }
    return road0(x, y); };
  /** 그 자리 땅의 위쪽 법선(three.js 좌표 x, y, z) */
  const normal = (x, y, out = [0, 1, 0]) => {
    if (flat) { out[0] = 0; out[1] = 1; out[2] = 0; return out; }
    const gx = (road(x + 0.5, y) - road(x - 0.5, y)), gy = (road(x, y + 0.5) - road(x, y - 0.5)), l = Math.hypot(gx, 1, gy);
    out[0] = -gx / l; out[1] = 1 / l; out[2] = gy / l; return out;
  };
  return { flat, road, normal };
}
/** net의 교차점마다 h를 넣고, 땅 높이 함수를 돌려준다. height(x, y)가 없으면 평지 */
export function makeTerrain(net, height, R = 0, fix = null) {
  let flat = true;
  for (const n of net.nodes.values()) { n.h = height ? (fix && fix[n.id] !== undefined ? fix[n.id] : +height(n.p[0], n.p[1]).toFixed(3)) : 0; if (n.h) flat = false; } // fix: 교차점 이름 → 높이(citygen.js의 어긋난 T자)
  // 교차로의 평평한 구간: 교차로가 길을 차지하는 길이(T)의 0.3배(2026-12-11 고침: 전에는 T 전부라서, 큰 교차로 사이의 짧은 길은 남은 길이에 높이 차가 몰려 지나치게 가팔랐다).
  // 교차로 안 바깥쪽은 길마다 제 경사를 따르고, 그 사이는 road()가 거리로 섞는다
  const FLAT = 0.3;
  const E = net.edges.map(e => { const t0 = e.T[0] * FLAT, len = Math.max(1, e.L - t0 - e.T[1] * FLAT); return { e, ax: e.a.p[0], ay: e.a.p[1], dx: e.d[0], dy: e.d[1], L: e.L, t0, len, h0: e.a.h, dh: e.b.h - e.a.h, k: Math.min(0.5, 4 / len), fl: null }; });
  // 계단길(2026-12-12): 경사 대신 계단 여러 줄과 그 사이의 평평한 참. 교차로 끝에서 1.5m 띄우고, 한 줄에 여섯 단까지, 한 단은 16cm쯤·디딤 30cm(자리가 모자라면 24cm까지).
  // 참으로 고르게 나눠서, 계단이 한곳에 몰리지 않는다(길가 집마다 문 앞 높이 차가 한 줄 안팎이다). e.fl = [{ s0, s1, h0, h1, n(단 수), tr(디딤) }], 자리가 없으면 그냥 경사
  for (const q of E) {
    const e = q.e; if (!e.stair || !q.dh) continue;
    const a = e.T[0] + 1.5, len = e.L - e.T[1] - 1.5 - a, n = Math.max(2, Math.round(Math.abs(q.dh) / 0.16)); if (len < 8) { e.stair = false; continue; }
    const tr = Math.min(0.3, (len - 2) / n); if (tr < 0.24) { e.stair = false; continue; }
    const nf = Math.ceil(n / 6), land = (len - n * tr) / (nf + 1), fl = []; let s = a + land, h = q.h0, left = n;
    for (let f = 0; f < nf; f++) { const k = Math.ceil(left / (nf - f)); fl.push({ s0: s, s1: s + k * tr, h0: h, h1: h + (q.dh * k) / n, n: k, tr }); s += k * tr + land; h += (q.dh * k) / n; left -= k; }
    q.fl = e.fl = fl;
  }
  for (const q of E) q.e.grade = q.fl ? 0 : Math.abs(q.dh) / (q.len * (1 - q.k)); // 계단길은 경사로 치지 않는다
  const X = []; for (const n of net.nodes.values()) { if (!n.xing && n.rk !== 'over') continue; /* 깎은 선로 위의 다리도: 길 가장자리가 가운데보다 7cm 낮아져 밑판이 뚫고 나왔다 */ const r = n.out.find(h => h.e.tag && h.e.tag.line === 'rail'), u = r.d, V = n.out.filter(h => h.e.cls !== 'X').map(h => ({ h, s: h.d[1] * u[0] - h.d[0] * u[1] })), arm = g => V.filter(q => q.s * g > 0.3).sort((p, q) => q.h.e.C.carr - p.h.e.C.carr || Math.abs(q.s) - Math.abs(p.s))[0], p = arm(1), m = arm(-1); if (!p && !m) continue; const dir = (q, o) => (q ? q.h.d : [-o.h.d[0], -o.h.d[1]]); X.push({ x: n.p[0], y: n.p[1], ux: u[0], uy: u[1], H: r.e.C.carr + r.e.C.walk, B: Math.max(...[p, m].filter(Boolean).map(q => (q.h.e.C.carr + q.h.e.C.walk) / Math.abs(q.s) + Math.abs(q.h.d[0] * u[0] + q.h.d[1] * u[1]) * (r.e.C.carr / Math.abs(q.s)))) + 1.2, d: [dir(m, p), dir(p, m)] }); }
  const data = { flat, R, E: E.map(({ e, ...q }) => q), ...(X.length ? { X } : {}) }, { road, normal } = terrainOf(data);
  const hs = [...net.nodes.values()].map(n => n.h);
  return { flat, road, normal, data, min: Math.min(...hs), max: Math.max(...hs), grades: Object.fromEntries(['A', 'B', 'C', 'D'].map(c => [c, +(100 * Math.max(0, ...net.edges.filter(e => e.cls === c).map(e => e.grade))).toFixed(1)])) };
}

/** 점들 [x, y, z]에 가장 잘 맞는 평면 z = a·x + b·y + c */
export function fitPlane(pts) {
  const n = pts.length; let mx = 0, my = 0, mz = 0; for (const p of pts) { mx += p[0] / n; my += p[1] / n; mz += p[2] / n; }
  let xx = 0, xy = 0, yy = 0, xz = 0, yz = 0; for (const p of pts) { const x = p[0] - mx, y = p[1] - my, z = p[2] - mz; xx += x * x; xy += x * y; yy += y * y; xz += x * z; yz += y * z; }
  const det = xx * yy - xy * xy, a = Math.abs(det) > 1e-9 ? (xz * yy - yz * xy) / det : 0, b = Math.abs(det) > 1e-9 ? (yz * xx - xz * xy) / det : 0;
  return { a, b, c: mz - a * mx - b * my };
}

/**
 * 높이를 옮겨 담는 Batch. dy: 지금부터 넣는 면을 통째로 올리는 높이(건물 하나, 소품 하나). fn(x, y): 꼭짓점마다 그 자리 땅 높이만큼 올린다(연석처럼 길을 따라가는 것).
 * dy로 올린 높이는 꼭짓점마다 aBase로 남긴다(벽 셰이더가 창·가게 안·벽 무늬의 높이를 건물 바닥 기준으로 재게).
 */
/** 굵기 등급의 경계(m): 이보다 가는 물건은 멀어지면 안 그린다(city/pack.js cellSort, city/blocklod.js) */
export const GRADE = [0.08, 0.03];
const gradeOf = t => (t < GRADE[1] ? 2 : t < GRADE[0] ? 1 : 0);
const mid3 = (a, b, c) => Math.max(Math.min(a, b), Math.min(Math.max(a, b), c));
const faceT = (a, b, c) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], w = Math.max(Math.hypot(...u), Math.hypot(...v), Math.hypot(b[0] - c[0], b[1] - c[1], b[2] - c[2])); return w ? Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / w : 0; };
export class LBatch extends Batch {
  constructor() { super(); this.dy = 0; this.fn = null; this.b = []; this.tk = null; this.thick = 0; this.hr = 0; this.lhr = 0; this.hrs = []; this._h = 0; } // lhr: 불(등·유리)에만 싣는 번호(역·마트처럼 한 건물이 통째로 닫는 곳). hr: 지금부터 넣는 것의 시간표 번호(life.js. 가게가 닫으면 숨거나 꺼진다). hrs: 번호가 바뀐 자리 [첫 정점, 번호]…
  /** 굵기 등급을 세모마다 적기 시작한다. 상자·기둥은 그 물건의 굵기(두 번째로 긴 쪽), 낱장은 그 폭 */
  graded() { this.tk = []; return this; }
  /** f 안에서 넣는 것은 전부 굵기 t인 물건 하나로 친다 */
  as(t, f) { const k = this.thick; this.thick = k || t; f(); this.thick = k; }
  ebox(e, t0, t1, o0, o1, y0, y1, col, top = col) { if (!this.tk || this.thick) return super.ebox(e, t0, t1, o0, o1, y0, y1, col, top); this.thick = mid3(Math.abs(t1 - t0), Math.abs(o1 - o0), Math.abs(y1 - y0)); super.ebox(e, t0, t1, o0, o1, y0, y1, col, top); this.thick = 0; }
  bar(c, u, hx, hy, y0, y1, col, bot, top) { if (!this.tk || this.thick) return super.bar(c, u, hx, hy, y0, y1, col, bot, top); this.thick = mid3(2 * hx, 2 * hy, Math.abs(y1 - y0)); super.bar(c, u, hx, hy, y0, y1, col, bot, top); this.thick = 0; }
  cyl(c, y0, y1, r0, r1, seg, col, top = col) { if (!this.tk || this.thick) return super.cyl(c, y0, y1, r0, r1, seg, col, top); this.thick = 2 * Math.max(r0, r1); super.cyl(c, y0, y1, r0, r1, seg, col, top); this.thick = 0; }
  tri(a, b, c, col) {
    const f = this.fn, d = this.dy;
    if (f) { a = [a[0], a[1] + f(a[0], -a[2]), a[2]]; b = [b[0], b[1] + f(b[0], -b[2]), b[2]]; c = [c[0], c[1] + f(c[0], -c[2]), c[2]]; }
    else if (d) { a = [a[0], a[1] + d, a[2]]; b = [b[0], b[1] + d, b[2]]; c = [c[0], c[1] + d, c[2]]; }
    const n = this.p.length; let h = this.hr; if (this.lhr && !h) { const x = this.aux; if (x < 0 ? x > -1.95 : (x >= 1 && x < 3) || (x > 0.249 && x < 0.451)) h = x < 0 ? this.lhr : -this.lhr; } if (h !== this._h) { this.hrs.push([n / 3, h]); this._h = h; } super.tri(a, b, c, col);
    if (this.p.length > n) { const v = f ? 0 : d; this.b.push(v, v, v); if (this.tk) this.tk.push(gradeOf(this.thick || faceT(a, b, c))); }
  }
  /** 줄여 담은 자료(city/pack.js)로 바꾸고 쌓은 것을 비운다. o: 자리를 재는 곳(세계 x, z) */
  pack(o = [0, 0], opt) { const A = pack(this, o, opt); this.free(); return A; }
  free() { this.p = []; this.n = []; this.c = []; this.l = []; this.b = []; this.hrs = []; this._h = 0; if (this.tk) this.tk = []; }
  toGeometry(o) { return geometryOf(this.pack(o)); }
  toMesh(material, o = [0, 0], opt) { return meshOf(this.pack(o, opt), material); }
}
/** 담은 자료 → 자리에 놓인 메시 */
export const meshOf = (A, material) => place(new THREE.Mesh(geometryOf(A), material), A.o);
