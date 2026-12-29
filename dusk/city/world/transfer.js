// 갈아타는 계단의 자리(2026-12-27): 선로 둘이 위아래로 엇갈리는 역에서 위 노선에 길에서 들어갈 데가 없으면, 밑 노선의 승강장에서 위 노선의 승강장으로 바로 오른다.
//   본보기: 西国分寺(武蔵野線 승강장의 계단을 내려가면 바로 밑 中央線 승강장), 秋葉原(山手線·京浜東北線의 고가 위를 総武線이 직각으로 지난다). 근거: 조사/2026-12-27_갈아타는_계단.md
//   위 노선은 바깥벽에 붙은 승강장 둘(상대식)이다. 계단은 위 선로 띠의 양옆에 하나씩, 밑 노선의 승강장 위를 따라 놓인다: 어느 선로도 가로지르지 않는다. 그리는 것은 roads/stationxfer.js
import { axis } from '../../roads/floors.js';
export const XT = { rise: 0.165, tread: 0.28, land: 1.2, flight: 4, top: 1.2, wall: 0.1, side: 0.75 }; // 단 높이·디딤판, 참(높이 4m마다), 계단 머리에서 위 승강장까지, 옆벽 두께, 상대식 승강장에 놓일 때의 반폭
/** 위 노선에 길 쪽 입구가 없는 역: '역 열쇠|위 노선' → [밑 노선, 뒤집음(밑이 땅 역이면 어느 승강장에 어느 계단을), 머리에서 위 승강장까지의 길이 둘]. 열차 시간표(cars/trains.js)도 승강장의 꼴을 알아야 해서, 길 그물을 봐야 나오는 답을 미리 찾아 적어 둔다(시작 자리 둘레 9km, tools/stationfix.mjs … xfer) */
const XF = {
  4: { '1851126176|27': [25, 0, 1.2, 1.2] },
  9: { '1632851745|0': [67, 0, 1.2, 1.2], '1627842439|21': [19, 0, 1.2, 1.2], '1549722029|50': [22, 0, 1.2, 5.7], '207281300|23': [67, 0, 23.7, 1.2], '1539371857|36': [32, 0, 23.7, 1.2], '13340101|35': [32, 0, 1.2, 5.7], '2134561751|36': [67, 0, 11.7, 1.2] },
};
/** list·lowOf = stations.js의 역 목록과 땅 역인가 */
export function makeTransfer(C, V, { list, lowOf }, bare) {
  const T = (!bare && XF[C.B.seed]) || {}, UN = new Map(), M = new Map(); for (const [k, [j]] of Object.entries(T)) { const [key, i] = k.split('|'), n = key + '|' + j; (UN.get(n) || UN.set(n, []).get(n)).push(+i); }
  /** 그리는 쪽과 같은 틀(worldgen.js railsOf: 선로를 4m 눈금으로 잰 점, roads/floors.js axis): 굽은 데서 승강장 가장자리는 점들의 고른 옆 방향으로 벌어진다 */
  const AX = new Map(), ax = (i, s) => { const k0 = Math.round(s / 40), id = i * 1e5 + k0; let o = AX.get(id); if (!o) { const P = [], len = V.len(i); for (let k = Math.max(0, k0 * 10 - 45); k <= k0 * 10 + 45 && k * 4 <= len; k++) { const p = V.at(i, k * 4); P.push([p[0], p[1], 0, k * 4]); } AX.set(id, (o = axis(P))); } return o; };
  const half = (i, s) => (C.RAILW[C.trOf(i, s)] || 11) / 2 - 0.2, mkPt = (i, s0) => { const { at, side } = ax(i, s0); return (t, o) => { const q = at(t), n = side(q); return [q.p[0] + n[0] * o, q.p[1] + n[1] * o]; }; };
  /** 점에서 선로로(s0 둘레): [선로 자리, 옆 자리(왼쪽 +)] */
  const mkOff = (i, s0) => { const { at, side } = ax(i, s0); return (x, y) => { let t = V.proj(i, x, y)?.[1] ?? s0, o = 0; for (let k = 0; k < 12; k++) { const q = at(t), n = side(q), dx = x - q.p[0], dy = y - q.p[1]; o = dx * n[0] + dy * n[1]; const e = (dx - n[0] * o) * q.u[0] + (dy - n[1] * o) * q.u[1]; t += e; if (Math.abs(e) < 1e-4) break; } return [t, o]; }; };
  /** 위 노선 i, 밑 노선 j, 역 key → { i, j, up: { c, zr }, L: [계단 둘(종점이면 하나일 수도)], head } 또는 null.
   *  계단 = { sg(머리에서 발로 가는 쪽), g(상대식이면 어느 승강장), c 옆 자리, w 안쪽 반폭, t1 머리, t0 발, n 단 수, nf 토막 수, edge [[옆 자리, 위 선로 띠에 닿는 자리]…], side(위 선로의 어느 쪽), s [위 선로에서 트이는 자리] } */
  const plan = (i, j, key, flip = 0, ta = XT.top, tb = XT.top) => { const id = [i, j, key, flip, ta, tb].join(); let R = M.get(id); if (R !== undefined) return R; const a = list(i).find(q => q.key === key), b = list(j).find(q => q.key === key); R = a && b ? mk(i, j, a, b, !!flip, [ta, tb]) : null; M.set(id, R); return R; };
  function mk(i, j, a, b, flip, top) { const off = mkOff(i, a.s), pt = mkPt(j, b.s);
    let tc = null, pv = null; const len = V.len(j); for (let t = Math.max(1, b.s - 90); t <= Math.min(len - 1, b.s + 90); t++) { const p = V.at(j, t), e = V.proj(i, p[0], p[1]) && off(p[0], p[1]); if (e && pv && e[1] * pv[1] <= 0 && Math.abs(e[1] - pv[1]) < 3 && (tc === null || Math.abs(t - b.s) < Math.abs(tc - b.s))) tc = t - Math.abs(e[1]) / (Math.abs(e[1]) + Math.abs(pv[1]) || 1); pv = e; } if (tc === null) return null;
    const pa = V.at(i, a.s), pb = V.at(j, b.s), zu = V.railZ(i, a.s), zl = V.railZ(j, b.s), dz = zu - zl, nt = C.trOf(j, b.s), H = half(j, tc), low = lowOf(j, b); if (dz < 5.5 || dz > 16 || nt < 2) return null;
    const w = low ? XT.side : Math.min(1.1, (nt === 2 ? H - 1.8 : nt === 4 ? H - 5.4 : H - 9) - 2.5), W = w + XT.wall, n = Math.max(12, Math.round(dz / XT.rise)), nf = Math.max(1, Math.ceil(dz / XT.flight)), run = (n - nf) * XT.tread + (nf - 1) * XT.land, L = []; let hd = 6; // hd: 종점의 머리 건물 깊이
    for (const sg of [1, -1]) { const g = low ? ((sg > 0) !== flip ? 1 : -1) : 0, c = g * (H - (zl - C.height(pb[0], pb[1]) <= -1 ? 0.3 : 0.12) - 0.05 - W), e0 = off(...pt(tc + sg * 45, c)), side = Math.sign(e0[1]), Hi = half(i, e0[0]) + 0.02;
      const edge = o => { let x0 = tc - sg * 40, x1 = tc + sg * 70; for (let k = 0; k < 32; k++) { const m = (x0 + x1) / 2, e = off(...pt(m, o)); side * e[1] < Hi ? (x0 = m) : (x1 = m); } return (x0 + x1) / 2; }, E = [-1, -0.5, 0, 0.5, 1].map(k => [c + k * W, edge(c + k * W)]), t1 = tc + sg * (Math.max(...E.map(e => (e[1] - tc) * sg)) + top[sg > 0 ? 0 : 1]), s = [c - w, c + w].map(o => off(...pt(edge(o), o))[0]).sort((p, q) => p - q);
      if (a.term) { const d = s.map(v => (a.se - v) * a.term); if (Math.min(...d) < -1.45 || Math.max(...d) > 11.5) continue; hd = Math.max(hd, ...d); }
      L.push({ sg, g, c, w, t1, t0: t1 + sg * run, run, n, nf, edge: E, side, s }); }
    if (!L.length || (a.term && low)) return null;
    /* 위 노선이 여기서 끝나면(池上線 五反田 꼴) 끝에 머리 건물을 두고 계단은 그 옆으로 들어간다. 승강장은 섬 그대로. d = 선로 끝에서 안쪽으로 건물 벽까지 */
    return { i, j, key: a.key, up: { c: [pa[0], pa[1]], zr: zu }, L, ...(a.term ? { head: { e: a.term, se: a.se, d: +(hd + 0.7).toFixed(2) } } : {}) }; }
  return { plan, /** 위 노선 i의 역 q가 밑 노선에서 올라오나 */ of: (i, q) => { const t = T[q.key + '|' + i]; return t ? plan(i, t[0], q.key, t[1], t[2], t[3]) : null; }, /** 밑 노선 j의 역 q에서 올라가는 것들 */ from: (j, q) => (UN.get(q.key + '|' + j) || []).map(i => plan(i, j, q.key, ...T[q.key + '|' + i].slice(1))).filter(Boolean) };
}
/** 계단의 디딤판: v = 발에서 머리 쪽으로 잰 거리. [[v0, v1, 단 번호(1부터)]…]. 마지막 단은 머리의 바닥이다 */
export function treads(z) { const o = []; let v = 0, k = 0; for (let f = 0; f < z.nf; f++) { const m = Math.floor((z.n * (f + 1)) / z.nf) - Math.floor((z.n * f) / z.nf); for (let r = 0; r < m; r++) { k++; const d = r < m - 1 ? XT.tread : f < z.nf - 1 ? XT.land : 0; if (d) o.push([v, v + d, k]); v += d; } } return o; }
