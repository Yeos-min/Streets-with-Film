// 노면 글자(2026-12-24, claude.ai의 Claude. 새 도시 ?city=w에서만): 止まれ, 최고속도 숫자, 횡단보도 예고 마름모, 진행방향 화살표.
//   모양과 크기: 오키나와현경 「도로표식·표시 설치 도면」 34~36·44쪽의 mm 치수를 그대로 옮겼다(止まれ는 경찰청 2017 기준 145쪽과 같은 치수). 근거: 조사/2026-12-24_노면글자.md
//   자리: 止まれ = 일시정지 표지가 선 갈래(정지선 뒤 1.5m, 글자 사이 1m). 숫자 = 최고속도 표지 옆 차로마다(노랑). 마름모 = 신호 없는 횡단보도 30m 앞과 15m 더 앞. 화살표 = 한쪽 2차로 이상인 길이 신호에 들 때.
//   칠은 정지선과 같은 종류(PT, 종류 3)라 닳음·물기가 같이 나온다. T.x = 1이면 노랑(fx/floor.js).
import { FK } from '../city/world/flyover.js'; import { footOf } from './lanes.js';
import THREE from '../../src/three.js';
const arc = (x, y, r, a0, a1, n = 6) => Array.from({ length: n + 1 }, (_, i) => { const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180; return [x + r * Math.cos(a), y + r * Math.sin(a)]; }); // y는 아래로
const box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], flip = (W, P) => P.map(r => r.map(([x, y]) => [W - x, y]));
const zero = x => { const L = [...arc(x + 250, 250, 250, 270, 180), ...arc(x + 250, 4750, 250, 180, 90), ...arc(x + 250, 4450, 100, 90, 180, 4), ...arc(x + 250, 550, 100, 180, 270, 4)]; return [L, L.map(p => [2 * x + 500 - p[0], p[1]])]; };
const bow = (x0, x1, y0, y1) => [1, 2, 3].map(i => { const t = i / 4; return [x0 + (x1 - x0) * t * t, y0 + (y1 - y0) * t]; }); // 3의 허리로 휘는 곡선(y0에서 세로)
const S0 = [[[225, 0], [0, 2500], [450, 2500]], box(150, 2500, 300, 5000)];
const L0 = [[[300, 0], [0, 1100], [300, 2200], [300, 1400], [365, 1480], [420, 1600], [450, 1760], [450, 5000], [600, 5000], [600, 1500], [560, 1250], [460, 1000], [300, 800]]];
const SL = [[[525, 0], [300, 2200], [750, 2200]], box(450, 2200, 600, 5000), [[300, 2500], [0, 3600], [300, 4700], [300, 3900], [390, 4030], [450, 4250], [450, 3480], [300, 3300]]];
const LR1 = [[300, 0], [0, 1100], [300, 2200], [300, 1400], [365, 1480], [420, 1600], [450, 1760], [450, 5000], [525, 5000], [525, 1130], [430, 940], [300, 800]];
/** 글자마다 [폭, 길이, 다각형들] (mm, 위 = 차가 가는 쪽) */
const RAW = {
  止: [800, 2400, [[[325, 0], [475, 0], [475, 600], [800, 600], [800, 900], [475, 900], [475, 2100], [800, 2100], [800, 2400], [0, 2400], [0, 2100], [90, 2100], [90, 800], [240, 800], [240, 2100], [325, 2100]]]],
  ま: [800, 2400, [box(325, 0, 475, 2400), box(0, 350, 325, 650), box(475, 350, 800, 650), box(0, 900, 325, 1200), box(475, 900, 800, 1200),
    [...arc(350, 1850, 350, 265.9, 180), ...arc(350, 2050, 350, 180, 94.1), ...arc(350, 2050, 200, 97.2, 180, 5), ...arc(350, 1850, 200, 180, 262.8, 5)],
    [...arc(400, 1800, 300, 284.5, 338.7, 5), [800, 1997], [800, 2400], ...arc(400, 1800, 150, 334.2, 300, 3)]]],
  れ: [800, 2400, [box(325, 0, 475, 2400), box(0, 500, 325, 800), [[325, 1010], [0, 1765], [0, 2150], [325, 1395]], [[475, 660], [587, 400], [750, 400], [750, 1985], [800, 1960], [800, 2300], [600, 2400], [600, 753], [475, 1040]]]],
  30: [1200, 5000, [[[0, 1150], ...arc(250, 250, 250, 180, 360, 10), [500, 1750], ...bow(500, 320, 1750, 2250), [320, 2250], [320, 2750], ...bow(500, 320, 3250, 2750).reverse(), [500, 3250], ...arc(250, 4750, 250, 0, 180, 10), [0, 3700], [150, 3700], ...arc(250, 4450, 100, 180, 0, 6), [350, 3250], ...bow(350, 160, 3250, 2750), [160, 2750], [160, 2250], ...bow(350, 160, 1750, 2250).reverse(), [350, 1750], ...arc(250, 550, 100, 360, 180, 6), [150, 1150]], ...zero(700)]],
  40: [1200, 5000, [box(350, 0, 500, 5000), [[350, 0], [0, 3250], [144, 3250], [350, 1424]], box(0, 3250, 350, 3700), box(500, 3250, 600, 3700), ...zero(700)]],
  50: [1200, 5000, [[[112, 0], [500, 0], [500, 450], [240, 450], [190, 2200], ...arc(250, 2450, 250, 270, 360, 5), ...arc(250, 4750, 250, 0, 180, 10), [0, 4450], ...arc(250, 4450, 100, 180, 0, 6), ...arc(250, 2750, 100, 360, 200, 6), [0, 2700]], ...zero(700)]],
  마름모: [1500, 5000, [0, 1, 2, 3].map(i => { const o = [[0, -1], [1, 0], [0, 1], [-1, 0]], a = o[i], b = o[(i + 1) % 4], k = 0.582, v = (q, s) => [750 + 750 * s * q[0], 2500 + 2500 * s * q[1]]; return [v(a, 1), v(b, 1), v(b, k), v(a, k)]; })],
  S: [450, 5000, S0], L: [600, 5000, L0], R: [600, 5000, flip(600, L0)], SL: [750, 5000, SL], SR: [750, 5000, flip(750, SL)], LR: [1050, 5000, [LR1, flip(1050, [LR1])[0]]],
};
// SL·SR은 줄기가 가운데가 아니다: 줄기(525)가 차로 가운데에 오게 기준을 옮긴다. L·R은 폭의 가운데
const MIDX = { SL: 525, SR: 225 }, SLAB = 1.25;
const tri = p => { const c = p.map(q => new THREE.Vector2(q[0], q[1])); return THREE.ShapeUtils.triangulateShape(c, []).map(f => f.map(i => p[i])); };
const cut = (P, y, up) => { const o = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], ia = up ? a[1] >= y : a[1] <= y, ib = up ? b[1] >= y : b[1] <= y; if (ia) o.push(a); if (ia !== ib) { const t = (y - a[1]) / (b[1] - a[1]); o.push([a[0] + (b[0] - a[0]) * t, y]); } } return o; };
const cache = {};
/** 세모 목록(m, 가운데가 원점, y 아래 = 차가 오는 쪽). 긴 것은 1.25m마다 잘라 땅을 따라가게 한다 */
export function glyph(k) {
  if (cache[k]) return cache[k]; const [w, h, polys] = RAW[k], mx = MIDX[k] ?? w / 2, out = [];
  for (const P of polys) { const q = P.filter((p, i) => { const z = P[(i + 1) % P.length]; return Math.hypot(p[0] - z[0], p[1] - z[1]) > 0.5; }).map(p => [(p[0] - mx) / 1000, (p[1] - h / 2) / 1000]);
    for (const t of tri(q)) { const ys = t.map(p => p[1]), a = Math.min(...ys), b = Math.max(...ys); if (h < 3000) { out.push(t); continue; }
      for (let n = Math.floor(a / SLAB + 1e-6); n * SLAB < b - 1e-6; n++) { const c = cut(cut(t, n * SLAB, true), (n + 1) * SLAB, false); for (let i = 1; i + 1 < c.length; i++) { const A = c[0], B = c[i], C = c[i + 1]; if (Math.abs((B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0])) > 1e-7) out.push([A, B, C]); } } } }
  return (cache[k] = { w: w / 1000, h: h / 1000, tris: out });
}
export const GLYPHS = Object.keys(RAW);
const LIFT = 0.004, STEP = 1.5; // 길 바닥은 3m마다 끊겨 있어 그 사이로 묻히지 않게 4mm 띄운다. STEP: 정지선 → 止 (기준 1~2m)

/** 한쪽 차로들의 가운데 자리(가운데선에서 잰 거리). fx/floor.js의 차선 셈과 같다 */
export function lanesOf(C) {
  const c = C.carr;
  if (C.code === 6) { const a0 = (c < 8.6 ? 0.3 : c < 12.85 ? 0.5 : 1.5) + 0.3, b0 = c - (c < 7.5 ? 0.5 : 1.5), n = Math.max(1, Math.round((b0 - a0) / 3.1)); return Array.from({ length: n }, (_, k) => a0 + ((b0 - a0) * (k + 0.5)) / n); }
  if (C.fly) { const a0 = FK[C.fly].a0, b0 = c - 0.5, n = Math.max(1, Math.round((b0 - a0) / 3.1)); return Array.from({ length: n }, (_, k) => a0 + ((b0 - a0) * (k + 0.5)) / n); }
  if (C.code === 5) return [(c - (c < 3.5 ? 0.5 : Math.min(1.5, c - 3.25))) / 2];
  if (C.code === 3) return [(c - 0.75) / 2];
  return [(c - 0.3) / 2];
}
export function roadLetters(c) {
  const { N, net, Gp, PT, KIT, far, signSpots } = c; if (far || !KIT || !signSpots) return;
  const st = (c.letterStat = { 止まれ: 0, 작은止まれ: 0, 정지선더함: 0, 속도: 0, 마름모: 0, 화살표: 0, 못넣음: 0 }), S3 = [3, 0, 0, 99], done = [];
  const put = (k, p, d, s = 1, yel = 0) => { const n = [-d[1], d[0]], T = [yel, 0, 0, 0], v = q => { const x = [p[0] + n[0] * q[0] * s + d[0] * q[1] * s, p[1] + n[1] * q[0] * s + d[1] * q[1] * s]; return [...x, Gp(x, LIFT), S3, T]; }; for (const t of glyph(k).tris) PT.tri(v(t[0]), v(t[1]), v(t[2])); done.push([p, glyph(k).h * s * 0.5]); };
  /** 갈래 h를 따라 교차점에서 t만큼 나간 자리 {p(가운데선), d(나가는 쪽), C}. 굽는 점(갈래 둘)은 지나가고, 갈림목은 곧게 이어질 때만 지난다. hf = 앞뒤 반길이: 갈림목 바닥에 걸리면 null */
  const along = (h, t, hf, cross = false) => { let base = 0, first = true;
    for (let g = 0; g < 12; g++) { const e = h.e, nd2 = h.end ? e.a : e.b, L = e.L, o = nd2.out.find(q => q.e === e && q.end !== h.end), r1 = nd2.out.filter(q => q.e.cls !== 'X').length;
      const t1 = r1 >= 3 && o ? L - o.T : L;
      if (t <= base + L) { const u = t - base; if (u + hf > t1 && r1 !== 2) return null; if (first ? u - hf < 0 : h.J && u - hf < h.T) return null; if (e.cls === 'S' || (e.tag && e.tag.rail) || e.C.shop) return null; // shop: 차 없는 가게 길
        // 굽는 점 가까이에서는 두 길의 방향을 섞는다
        let d = h.d; if (r1 === 2 && L - u < hf) { const x = nd2.out.find(q => q !== o && q.e.cls !== 'X'); if (x) { const k = 0.5 * (1 - (L - u) / hf); d = [d[0] * (1 - k) + x.d[0] * k, d[1] * (1 - k) + x.d[1] * k]; const l = Math.hypot(...d); d = [d[0] / l, d[1] / l]; } }
        const st0 = h.end ? e.b.p : e.a.p; if (foot9(e) && atFoot(e, h.end ? L - u : u)) return null; return { p: [st0[0] + h.d[0] * u, st0[1] + h.d[1] * u], d, C: e.C }; }
      if (r1 < 2 || (r1 > 2 && !cross) || nd2.sig || nd2.xing) return null; /* 신호나 건널목 너머로는 안 간다(2026-12-26, 둘러보다가 찾음: 신호 너머 횡단보도의 마름모가 신호 정지선 코앞에 있었다) */
      let best = null, bv = 0.9; for (const q of nd2.out) if (q !== o && q.e.cls !== 'X' && q.e.cls === e.cls) { const v = q.d[0] * h.d[0] + q.d[1] * h.d[1]; if (v > bv) { bv = v; best = q; } }
      if (!best) return null; base += L; h = { e: best.e, end: best.end, d: best.d, T: best.T, J: r1 > 2 }; first = false; }
    return null; };
  /** 고가의 발치 앞(차로가 벌어지며 도류대가 있는 데)인가. u: 토막 처음에서 잰 자리 */ const atFoot = (e, u) => u < footOf(e, 0) + 4 || u > e.L - footOf(e, 1) - 4, foot9 = e => footOf(e, 0) > 0 || footOf(e, 1) > 0;
  const off = (q, a) => [q.p[0] - q.d[1] * a, q.p[1] + q.d[0] * a]; // 가로 자리: 나가는 쪽에서 왼쪽이 +
  const onMark = (p, r) => net.marks.some(m => { const x = p[0] - m.o[0], y = p[1] - m.o[1], s = x * m.d[0] + y * m.d[1], a = x * m.n[0] + y * m.n[1]; return s > m.s0 - r && s < m.s1 + r && a > m.a0 - 0.3 && a < m.a1 + 0.3; });
  const free = (p, r) => !onMark(p, r) && !done.some(([q, s]) => Math.hypot(p[0] - q[0], p[1] - q[1]) < r + s + 0.5);
  // ── 止まれ ──
  for (const h of signSpots.stop) {
    const C = h.e.C, s = h.tc + 0.3, a = lanesOf(C)[0], has = net.marks.some(m => m.kind === 'stop' && m.o === h.node.p && m.d === h.d); let ok = false;
    for (const k of [1, 0.75]) { const t0 = s + 0.45 + (k === 1 ? STEP : 1), P = [0, 1, 2].map(i => along(h, t0 + (1.2 + 3.4 * i) * k, 1.2 * k)); if (P.some(q => !q || Math.abs(q.C.carr - C.carr) > 0.8) || !P.every(q => free(off(q, -a), 1.2 * k))) continue;
      P.forEach((q, i) => put('止まれ'[i], off(q, -a), q.d, k)); st[k === 1 ? '止まれ' : '작은止まれ']++; ok = true; break; }
    if (!ok) { st.못넣음++; continue; }
    if (!has) { const p = (t, x) => { const q = [h.node.p[0] + h.d[0] * t + h.n[0] * x, h.node.p[1] + h.d[1] * t + h.n[1] * x]; return [...q, Gp(q, LIFT), S3, [0, 0, 0, 0]]; }, a0 = -C.carr + 0.6; PT.quad(p(s, a0), p(s + 0.45, a0), p(s + 0.45, -0.1), p(s, -0.1)); st.정지선더함++; }
  }
  // ── 최고속도 숫자: 표지를 지나 2m 뒤부터 ──
  for (const { s, t, g, v } of signSpots.speed) { const u = t + g * 4.5; if (u - 2.5 < s.s0 + 1 || u + 2.5 > s.s1 - 1 || (foot9(s.e) && atFoot(s.e, u))) { st.못넣음++; continue; } const P = lanesOf(s.C).map(a => [s.o[0] + s.d[0] * u + s.n[0] * a * g, s.o[1] + s.d[1] * u + s.n[1] * a * g]); if (!P.every(p => free(p, 2.5))) { st.못넣음++; continue; } for (const p of P) { put(String(v), p, [-g * s.d[0], -g * s.d[1]], 1, 1); st.속도++; } } // 나란한 차로는 한꺼번에 검사한다(하나씩 하면 옆 차로 글자에 걸린다)
  for (const j of N.juncs) { const nd = j.nd, O = nd.out.filter(h => h.e.cls !== 'X'); if (O.length < 3) continue;
    if (nd.sig) { // ── 화살표 ── 갈래에서 들어오는 차가 갈 수 있는 쪽. 가운데 차로도 곧게 갈 수 있으면 곧게+오른쪽(지금 차는 차로를 가려 돌지 않는다)
      for (const h of O) { const L = h.e.C.code === 6 ? lanesOf(h.e.C) : []; if (L.length < 2) continue; let l = false, r = false, f = false;
        for (const q of O) if (q !== h && q.e.C.rank <= 2 && q.e.cls !== 'S') { const dt = -(h.d[0] * q.d[0] + h.d[1] * q.d[1]), cr = -(h.d[0] * q.d[1] - h.d[1] * q.d[0]); if (dt > 0.7) f = true; else if (cr > 0) l = true; else r = true; }
        const m = net.marks.find(m => m.kind === 'stop' && m.o === nd.p && m.d === h.d); if (!m) continue;
        for (const t of [m.s1 + 5.5, m.s1 + 25.5]) { const q = along(h, t, 2.5); if (!q || q.C.code !== 6 || lanesOf(q.C).length !== L.length) continue; const X = lanesOf(q.C); if (!X.every(a => free(off(q, -a), 2.2))) continue;
          X.forEach((a, i) => { const inn = i === 0, outr = i === X.length - 1, k = f ? (outr && l ? 'SL' : inn && r ? 'SR' : 'S') : l && r ? (inn ? 'R' : outr ? 'L' : 'LR') : l ? 'L' : 'R', p = off(q, -a); put(k, p, q.d); st.화살표++; }); } } }
    else for (const m of N.marks) { if (m.kind !== 'cross' || m.o !== nd.p) continue; // ── 마름모 ── 횡단보도로 오는 두 쪽
      const h = O.find(q => q.d === m.d); if (!h) continue; let g = null, bv = -0.8; for (const q of O) if (q !== h && q.e.C.rank <= 1) { const v = q.d[0] * h.d[0] + q.d[1] * h.d[1]; if (v < bv) { bv = v; g = q; } }
      for (const [w, dist] of [[h, x => m.s1 + x], [g, x => x - m.s0]]) if (w) for (const x of [32.5, 47.5]) { const q = along(w, dist(x), 2.5, true); if (!q || q.C.rank > 1) continue; const X = lanesOf(q.C); if (!X.every(a => free(off(q, -a), 2.5))) continue; for (const a of X) { put('마름모', off(q, -a), q.d); st.마름모++; } } }
  }
}
