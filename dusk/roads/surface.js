// 길 바닥(2026-12-12에 netmap.js에서 나눴다). 구획 하나의 차도·보도·연석·교차로·건널목을 바닥 통(F, PT)과 덩어리 통(B)에 넣는다.
// district.js의 netSteps가 순서대로 부른다. c = 구간들이 주고받는 묶음(길 그물 N, 땅 높이 G, 통, 난수 …). 수치와 색은 Claude가 정했다(예오스가 정한 값 아님).
const segDist = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1e-9))); return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t); };
import THREE from '../../src/three.js'; import { goreMarks, jog } from './gore.js'; import { tactile } from './tactile.js'; import { cwZones, cwDrop, cwTris, cwLine } from './cwramp.js'; import { fanAt, seesAll } from './juncfan.js';
import { lin, W, pointInRing } from '../../src/util.js';
import { CURB_H, offsetRight } from './roadnet.js'; import { laneLines, lineAt, footOf } from './lanes.js';

/** 길 바닥: 길 구간(차도·보도·연석, 계단길의 단), 교차로 차도, 모퉁이 보도, 중앙분리대, 건널목·정지선 */
export function* roadSurface(c) {
  const { N, net, fp, Gp, ter, F, B, G, PT } = c;

  // ── 길 구간: 차도(가운데에서 반씩), 보도, 연석 세로면. 경사를 따라가게 3m쯤마다 나눈다 ──
  const stone = lin('#9a9b97');
  // 계단길(2026-12-12, terrain.js가 e.fl에 계단 줄을 넣는다): 참은 길 바닥 그대로, 계단 줄은 단마다 디딤(콘크리트 바닥)과 챌면. 난간과 차막이는 아래 울타리 대목에서 놓는다
  // 보도 없는 길의 경계석(2026-12-24, 예오스가 짚음: 윗면이 없었다). 폭 12cm(JIS A 5371 地先境界ブロック A). 돌은 길 땅에 선다: 대지는 앞 땅보다 높은 데가 많아(열에 일곱) 대지 쪽에 얹으면 묻힌다.
  //   도랑과 빗물받이는 돌 폭만큼 안으로 민다(fx/floor.js eG. 표시: 길 구간 vT.z = 2, 교차로 0.25)
  const nw = !!(N.spec && N.spec.world), rim = (c.rim = []); // 새 도시(2026-12-24): 경계석이 필지 쪽(길 선에서 안으로 12cm)에 놓이고 필지 앞마당이 그 높이에 맞춘다(lots/apron.js). 보도 있는 길과 돌 자리가 같아져 모퉁이에서 어긋나지 않는다. rim: 길 쪽 바닥의 끝 선
  const CW = 0.12, caps = (c.caps = []), cap = (o0, o1, i0, i1, a0, a1, to, sd) => { caps.push([o0, o1, i0, i1, a0, a1, to, sd, CW]); }; // 그리기는 필지를 정한 뒤에(lots/mouths.js drawCaps): 사도·주차장 어귀에서 낮춘다
  const stairSegs = [], stepC = lin('#8d8e8a'), nose = lin('#a3a39d');
  const bbR = r => r.reduce((b, p) => [Math.min(b[0], p[0]), Math.max(b[1], p[0]), Math.min(b[2], p[1]), Math.max(b[3], p[1])], [1e9, -1e9, 1e9, -1e9]), BL = N.blocks.map(b => [b.ring, bbR(b.ring)]), OT = net.blocks.filter(b => !N.blocks.includes(b) && b.ring).map(b => [b.ring, bbR(b.ring)]), inB = (L, p) => L.some(([r, b]) => p[0] >= b[0] && p[0] <= b[1] && p[1] >= b[2] && p[1] <= b[3] && pointInRing(p, r)), mine = (p, own) => inB(BL, p) || (own && !inB(OT, p));
  const ownS = new Set(N.segs), ownF = new Set(N.faces);
  const LN = nw ? laneLines(net) : null; // 갈림목을 지나 이어지는 차선(roads/lanes.js)
  /** 갈림목 안의 굽이: 갈래 a의 끝에서 b의 끝까지(교차점 쪽으로 당겨지는 2차 곡선). at(x, o): a의 끝에서 x m, a에서 밖을 볼 때 왼쪽으로 o */
  const bend = (nd, a, b) => { const P = nd.p, A = [P[0] + a.d[0] * a.T, P[1] + a.d[1] * a.T], Z = [P[0] + b.d[0] * b.T, P[1] + b.d[1] * b.T], n = 32, C = t => { const u = 1 - t; return [u * u * A[0] + 2 * u * t * P[0] + t * t * Z[0], u * u * A[1] + 2 * u * t * P[1] + t * t * Z[1]]; }, D = [0]; let q = A; for (let i = 1; i <= n; i++) { const r = C(i / n); D.push(D[i - 1] + Math.hypot(r[0] - q[0], r[1] - q[1])); q = r; }
    return { G: D[n], at: (x, o) => { let i = 0; while (i + 1 < n && D[i + 1] < x) i++; const t = (i + Math.max(0, Math.min(1, (x - D[i]) / (D[i + 1] - D[i] || 1)))) / n, c = C(t), k = Math.max(1e-3, Math.min(1 - 1e-3, t)), dx = (1 - k) * (P[0] - A[0]) + k * (Z[0] - P[0]), dy = (1 - k) * (P[1] - A[1]) + k * (Z[1] - P[1]), l = Math.hypot(dx, dy) || 1; return [c[0] + (dy / l) * o, c[1] - (dx / l) * o]; } }; };
  /** 갈래 h의 왼쪽(left) 보도가 이 점에서 꺾이지 않고 다음 길의 보도로 이어지나(2026-12-26): 이어지면 점자 블록 줄도 잇는다. 전에는 굽는 점과 옆길 맞은편마다 5~20m씩 끊기고 그 양 끝에 멈춤 블록이 있었다 */
  const joins = (p, q) => p && q && p !== q && p.e.C.walk > 0 && q.e.C.walk > 0 && Math.abs(p.e.C.walk - q.e.C.walk) < 0.4 && p.e.C.tact !== false && q.e.C.tact !== false && p.d[0] * q.d[0] + p.d[1] * q.d[1] < -0.7;
  const onward = (h, left) => { const nd = h.node, O = nd.out, n = O.length, i = O.indexOf(h); for (let q = 1; q < n; q++) { const o = O[(i + (left ? q : n - q)) % n]; if (o.e.cls === 'X') { if (o.e.C.carr + o.e.C.walk > 0 && !nd.under && !nd.passR) return false; continue; } return joins(h, o); } return false; };
  /** 길 구간의 쪽 g에서 양 끝에 멈춤 블록(점)을 놓나 */
  const CZ = (c.cz = nw && !c.far ? cwZones(net) : null), zAt = new Map(); if (CZ) for (const z of CZ) (zAt.get(z.nd) || zAt.set(z.nd, []).get(z.nd)).push(z); // 횡단보도 앞의 낮춘 보도(roads/cwramp.js)
  const TQ = nw ? (c.tactile = tactile(c, joins)) : null; // 모퉁이를 돌아 잇는 줄과 횡단보도 앞의 점(roads/tactile.js)
  const dotEnds = nw ? (s, g) => { const half = k => (k ? s.e.b : s.e.a).out.find(h => h.e === s.e && h.end === k), go = (h, left) => onward(h, left) || TQ.turned(h, left); return [!go(half(0), g > 0), !go(half(1), g < 0)]; } : () => [true, true];
  const sameMed = (p, q) => Math.abs((p.median || 0) - (q.median || 0)) < 0.01;
  /** 중앙분리대 한 토막: 옆은 연석, 위는 연석 돌 두 줄과 그 사이(3m 폭이면 풀, 좁거나 다리 위면 콘크리트). at(t, o): 길 자리 t, 가로 자리 o의 점. cap0·cap1: 끝을 막나(이어지는 끝은 안 막는다: 풀을 가로지르는 돌 줄이 보였다). 3m마다 나눠 길을 따라간다(2026-12-24, 예오스: 가운데 블록이 땅에 묻혔다) */
  const median = (at, s0, s1, w, sd, brg, cap0, cap1, step = 3) => { const L = s1 - s0, n = ter.flat ? 1 : Math.max(1, Math.round(L / step)), h = w / 2, t = Math.min(0.15, h * 0.4), H = 0.2, soil = w > 2.4, put = (a, b, o0, o1, f) => { const v = (x, o, i) => { const p = at(x, o); return [...p, ...f(p, x, o, i)]; }; F.quad(v(a, o0, 0), v(b, o0, 0), v(b, o1, 1), v(a, o1, 1)); };
    const rim9 = (p, x, o, i) => [Gp(p, H), [1, x, i ? t : 0, 0], [20, 10, 1, sd]], fill = p => [Gp(p, H + (soil ? -0.05 : 0)), [soil && !brg ? 17 : 5, 0, 0, 99], [0, 0, 0, sd]];
    for (let k = 0; k < n; k++) { const a = s0 + (L * k) / n, b = s0 + (L * (k + 1)) / n; for (const g of [1, -1]) F.curb(at(a, g * h), at(b, g * h), a, b, Gp, H, at(a, g * (h + 2)), sd); put(a, b, -h, -h + t, rim9); put(a, b, h - t, h, rim9); put(a, b, -h + t, h - t, fill); }
    for (const [x, on, g] of [[s0, cap0, 0.5], [s1, cap1, -0.5]]) if (on) { const p = at(x, 0), q = at(x + g, 0); F.curb(at(x, -h), at(x, h), 0, w, Gp, H, [2 * p[0] - q[0], 2 * p[1] - q[1]], sd); } };
  /** 길 s의 옆(g ±1) t 자리의 보도는 이 구획의 것인가: 그 옆 블록의 임자를 따른다(2026-12-24. 차 드나드는 자리를 필지의 구획이 정하므로 보도·가드파이프도 같은 구획이 그려야 한다) */
  const soM = new Map(), sideOwn = c.sideOwn = nw ? (s, g) => { let o = soM.get(s); if (!o) soM.set(s, (o = {})); return (o[g] ??= mine(fp(s, (s.s0 + s.s1) / 2, g * (s.c + s.w + 0.3)), ownS.has(s))); } : null; /* 한 토막의 한쪽은 통째로 한 구획이 그린다(토막 안에서 임자가 갈리면 두 구획의 나눈 자리가 달라 구멍이 났다) */
  const late = nw ? (c.lateWalk = []) : null; // 보도 바닥과 경계석은 차 드나드는 자리를 정한 뒤에 그린다(lots/driveway.js)
  for (const s of N.segs) {
    const c = s.c, sd = s.e.i + 1, T = [c, s.C.code, s.w > 0 || nw ? 1 : 2, sd], pv = 10 * (s.C.pave || 1), tk = s.C.tact === false ? 0 : 1, TW = [s.w, pv + tk, 1, sd], TD = [s.w, pv + 2 * tk, 1, sd], fl = s.e.fl || null;
    // 「아스팔트 이음새」(2026-12-24, 예오스: 아스팔트 경계): 교차로 바닥과 만나는 끝 4m에서 바퀴 자국·덮은 자국을 흐리고, 색을 교차로의 아스팔트로 옮긴다(전에는 줄 하나에서 뚝 끊겼다)
    //   vT.z = 1(보도 있음)·2(없음) + 0.02 + 끝에 가까운 만큼 0~0.3 + 칠 없는 토막이면 0.5.  vS.x = 0.1 × 교차로의 아스팔트 갈래(1 좁은 길, 2 두 차로, 3 틈 많은 큰길) × 끝에 가까운 만큼
    const pd = s.C.shop, PV = [2 * c, s.e.tag?.shop?.kind === 'bar' ? 10 : 20, 0, sd], cp = (t, a) => { const p = fp(s, t, a); return [...p, Gp(p), [1, t, a + c + 0.02, 0], PV]; }; // 차 없는 가게 길(2026-12-24): 바닥 전체가 인도 블록
    const kOf = nd => { const C = nd.out.reduce((m, h) => (h.e.C.carr > m.carr ? h.e.C : m), nd.out[0].e.C); return C.carr < 4.2 ? 1 : C.code > 5.5 || C.code === 2 ? 3 : 2; }, KA = kOf(s.e.a), KB = kOf(s.e.b);
    //   칠 없는 토막: 정지선(신호 있는 곳) 또는 건널목보다 교차로 쪽. 전에는 차선이 정지선을 지나 건널목까지 이어졌다
    const near2 = (p, q) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) < 0.02, cwE = (nd, sg) => net.marks.reduce((m, q) => (q.kind === 'cross' && near2(q.o, nd.p) && (q.d[0] * s.d[0] + q.d[1] * s.d[1]) * sg > 0.999 ? Math.max(m, q.s1 + 0.2) : m), 0), np0 = LN ? LN.paint(s.e).n0 : Math.max(s.e.stop[0] || 0, cwE(s.e.a, 1)), np1 = LN ? LN.paint(s.e).n1 : s.e.L - Math.max(s.e.stop[1] || 0, cwE(s.e.b, -1));
    // 점선의 자리는 신호에서 신호까지 이어서 잰 길이다(roads/lanes.js). LP: 이 토막에서 점선이 아니라 실선이나 빈칸인 자리
    const lined = LN && s.C.code >= 5 && !fl && !s.C.shop, sa = lined ? t => lineAt(s.e, t) : t => t, LP = lined ? LN.plan(s.e) : null, off5 = LN ? !LN.shown(s.e) : Math.min(np1, s.s1) - Math.max(np0, s.s0) < 5; // off5: 5m도 안 되는 외톨이 토막에는 차선을 긋지 않는다(50cm짜리 선 부스러기가 남았다)
    const cv = (t, a, bald, kind = 0, z = null) => { const p = fp(s, t, a), da = t - s.s0, db = s.s1 - t, f = Math.max(0, 1 - Math.min(da, db) / 4); return [...p, z ?? Gp(p), [0.1 * (da < db ? KA : KB) * f, sa(t), a, c - Math.abs(a)], [T[0], T[1] + 0.3 * kind, T[2] + 0.02 + 0.3 * f + (bald ? 0.5 : 0), T[3]]]; }; // kind: 1 점선 자리도 실선, -1 점선을 비움(fx/floor.js)
    const wv = (t, a, W = TW) => { const p = fp(s, t, a); return [...p, Gp(p, CURB_H), [1, t, Math.abs(a) - c, 0], W]; };
    /** 점선이 실선으로 바뀌는 자리에서 차도만 더 나눈다(높이는 토막의 두 끝을 이은 그대로라 보도와 어긋나지 않는다) */
    const laned = (t0, t1, g) => { const Q = [t0, t1]; for (const [u, v] of LP[g]) for (const x of [u, v]) if (x > t0 + 0.02 && x < t1 - 0.02) Q.push(x); Q.sort((p, q) => p - q); const zs = [0, g * c].map(a => [Gp(fp(s, t0, a)), Gp(fp(s, t1, a))]), z = (k, t) => (t === t0 ? zs[k][0] : t === t1 ? zs[k][1] : zs[k][0] + ((zs[k][1] - zs[k][0]) * (t - t0)) / (t1 - t0)); for (let i = 0; i + 1 < Q.length; i++) { const p = Q[i], q = Q[i + 1], m = (p + q) / 2, w = LP[g].find(r => m > r[0] && m < r[1]), kd = w ? w[2] : 0; F.quad(cv(p, 0, false, kd, z(0, p)), cv(q, 0, false, kd, z(0, q)), cv(q, g * c, false, kd, z(1, q)), cv(p, g * c, false, kd, z(1, p))); } };
    // 끊는 자리: 보통은 3m쯤마다. 계단길은 계단 줄의 처음과 끝에서도 끊는다
    const cuts = [s.s0]; { const marks = fl ? [...fl.flatMap(f => [f.s0, f.s1]), s.s1] : [s.s1]; for (const m of marks) { const a = cuts[cuts.length - 1], n = ter.flat ? 1 : Math.max(1, Math.round((m - a) / 3)); for (let k = 1; k <= n; k++) cuts.push(a + ((m - a) * k) / n); } }
    if (!fl) { for (const t of [np0, np1]) if (t > s.s0 + 0.15 && t < s.s1 - 0.15 && !cuts.some(q => Math.abs(q - t) < 0.02)) cuts.push(t); cuts.sort((p, q) => p - q); }
    if (fl) stairSegs.push(s); const DE = {};
    for (let k = 0; k + 1 < cuts.length; k++) {
      const t0 = cuts[k], t1 = cuts[k + 1], f = fl && fl.find(q => t0 >= q.s0 - 1e-6 && t1 <= q.s1 + 1e-6);
      if (f) continue; // 계단 줄은 아래에서 한꺼번에
      for (const g of [1, -1]) {
        const bald = (t0 + t1) / 2 < np0 || (t0 + t1) / 2 > np1 || off5; pd ? F.quad(cp(t0, 0), cp(t1, 0), cp(t1, g * c), cp(t0, g * c)) : bald || !LP || !LP[g].length ? F.quad(cv(t0, 0, bald), cv(t1, 0, bald), cv(t1, g * c, bald), cv(t0, g * c, bald)) : laned(t0, t1, g);
        if (s.w > 0) { const [dA, dB] = (DE[g] ||= dotEnds(s, g)), E = [t0, ...(dA && k === 0 && t1 - t0 > 0.9 ? [t0 + 0.6] : []), ...(dB && k + 2 === cuts.length && t1 - t0 > 1.5 ? [t1 - 0.6] : []), t1]; for (let i = 0; i + 1 < E.length; i++) { const W = (dA && k === 0 && i === 0) || (dB && k + 2 === cuts.length && i + 2 === E.length) ? TD : TW; if (late) { if (sideOwn(s, g, (E[i] + E[i + 1]) / 2)) late.push({ s, g, t0: E[i], t1: E[i + 1], W }); } else F.quad(wv(E[i], g * c, W), wv(E[i + 1], g * c, W), wv(E[i + 1], g * (c + s.w), W), wv(E[i], g * (c + s.w), W)); } }
        if (s.w > 0) { if (late) { if (sideOwn(s, g, (t0 + t1) / 2)) late.push({ s, g, t0, t1, W: TW, curb: true }); } else F.curb(fp(s, t0, g * c), fp(s, t1, g * c), t0, t1, Gp, CURB_H, fp(s, t0, 0), sd); }
      }
    }
    if (fl) { // 높이는 계단 줄의 값 그대로(길 가운데의 땅 높이와 같다)
      B.fn = null; const at = [[5, 0, 0, 0], [0, 0, 0, sd]], v = (t, a, y) => [...fp(s, t, a), y, ...at];
      for (const f of fl) { const r = (f.h1 - f.h0) / f.n, up = r > 0, ar = Math.abs(r);
        for (let k = 0; k < f.n; k++) {
          const ta = f.s0 + k * f.tr, tb = ta + f.tr, y = up ? f.h0 + (k + 1) * r : f.h0 + k * r, tr = up ? ta : tb; // 디딤 높이, 챌면 자리
          F.quad(v(ta, -c, y), v(tb, -c, y), v(tb, c, y), v(ta, c, y));
          B.quad(W(fp(s, tr, -c), y - ar), W(fp(s, tr, c), y - ar), W(fp(s, tr, c), y), W(fp(s, tr, -c), y), stepC);
          { const e0 = up ? ta : tb - 0.035, e1 = e0 + 0.035; B.quad(W(fp(s, e0, -c), y + 0.006), W(fp(s, e1, -c), y + 0.006), W(fp(s, e1, c), y + 0.006), W(fp(s, e0, c), y + 0.006), nose); } // 단 끝의 띠
          for (const g of [1, -1]) B.vquad(fp(s, ta, g * c), fp(s, tb, g * c), y - ar - 0.02, y + CURB_H, stone); // 옆(연석 턱)
        }
      }
      B.fn = G;
    }
    yield 'roads';
  }
  if (late) for (const s of net.segs) { if (ownS.has(s) || !(s.w > 0) || (s.e.fl && s.e.fl.length)) continue; const sd = s.e.i + 1, pv = 10 * (s.C.pave || 1), tk = s.C.tact === false ? 0 : 1, TW = [s.w, pv + tk, 1, sd], TD = [s.w, pv + 2 * tk, 1, sd], L = s.s1 - s.s0; if (!BL.some(([, b]) => { const p = fp(s, s.s0, 0), q = fp(s, s.s1, 0), m = s.c + s.w + 1; return Math.max(p[0], q[0]) > b[0] - m && Math.min(p[0], q[0]) < b[1] + m && Math.max(p[1], q[1]) > b[2] - m && Math.min(p[1], q[1]) < b[3] + m; })) continue;
    const DE = {}, n = ter.flat ? 1 : Math.max(1, Math.round(L / 3)); for (let k = 0; k < n; k++) { const t0 = s.s0 + (L * k) / n, t1 = s.s0 + (L * (k + 1)) / n; for (const g of [1, -1]) { if (!sideOwn(s, g, (t0 + t1) / 2)) continue; late.push({ s, g, t0, t1, W: TW, curb: true }); const [dA, dB] = (DE[g] ||= dotEnds(s, g)), E = [t0, ...(dA && k === 0 && t1 - t0 > 0.9 ? [t0 + 0.6] : []), ...(dB && k + 1 === n && t1 - t0 > 1.5 ? [t1 - 0.6] : []), t1]; for (let i = 0; i + 1 < E.length; i++) late.push({ s, g, t0: E[i], t1: E[i + 1], W: (dA && k === 0 && i === 0) || (dB && k + 1 === n && i + 2 === E.length) ? TD : TW }); } } }
  // ── 교차로 차도: 가운데에서 부채꼴로. 가장자리까지 거리(e)는 연석에 붙은 조각만 진짜 거리(변에서 0, 가운데는 그 변까지의 수직 거리), 길 어귀 쪽 조각은 멀다고 둔다.
  //   전에는 가운데에 어림 거리 하나를 붙여서, 빗물 도랑이 세모 하나를 통째로 덮기도 했다(2026-12-23) ──
  // 도랑(2026-12-24, 예오스가 짚은 경계): 전에는 부채꼴 조각이 저마다 연석까지의 거리로 도랑을 그려서 길 어귀에서 세모로 끊겼다. 연석 선을 따라 도랑 폭의 띠를 따로 깔고, 부채꼴은 그 안쪽만 채운다
  //   띠의 끝은 길과 직각으로 잘라 길 구간의 도랑과 똑바로 이어진다. 표시 vT.z: 0.25 보도 없는 길(경계석 폭만큼 안으로), 0.15 보도 있는 길
  // 두 길의 가장자리 선이 만나는 점은 두 길에 다 맞는다: 제 어귀(h.T)에서 끝나는 길을 고른다(2026-12-25, 까만 틈)
  const inner = new Map(), kp = p => Math.round(p[0] * 200) + ',' + Math.round(p[1] * 200), GUT = [], mouthZ = new Map(), Gm = p => mouthZ.get(kp(p)) ?? Gp(p); // mouthZ(2026-12-27): 어귀 줄 위에 있는 도랑의 안쪽 점은 길 구간의 끝 변(가운데~연석)을 이은 높이로. 땅 높이를 그대로 쓰면 넓은 길에서 4~8mm 어긋나 어귀에 가는 틈이 보였다
  const endH = (nd, e) => { const dx = e[0] - nd.p[0], dy = e[1] - nd.p[1]; let H = null, best = 0.05; for (const h of nd.out) { if (h.e.cls === 'X') continue; const u = dx * h.d[0] + dy * h.d[1], w = dx * h.n[0] + dy * h.n[1], k = Math.abs(Math.abs(w) - h.e.C.carr) + (h.T >= 0 ? 0.04 * Math.min(1, Math.abs(u - h.T)) : 0); if (u > 0 && k < best) { best = k; H = h; } } return H; };
  /** 이 모퉁이의 두 길이 다 보도가 없나(한쪽만 있으면 보도 쪽 돌 띠가 감싼다). 전에는 교차로에 보도가 하나라도 있으면 다 있는 것으로 봐서 경계석이 중간에서 툭 시작했다 */
  const isBare = line => { const a = endH(line.nd, line[0]), b = endH(line.nd, line[line.length - 1]); return a || b ? !(a && a.e.C.walk > 0) && !(b && b.e.C.walk > 0) : !line.nd.out.some(h => h.e.C.walk > 0); };
  const endN = (nd, e) => { const dx = e[0] - nd.p[0], dy = e[1] - nd.p[1]; let H = null, best = 0.05; for (const h of nd.out) { if (h.e.cls === 'X') continue; const u = dx * h.d[0] + dy * h.d[1], w = dx * h.n[0] + dy * h.n[1], k = Math.abs(Math.abs(w) - h.e.C.carr) + (h.T >= 0 ? 0.04 * Math.min(1, Math.abs(u - h.T)) : 0); if (u > 0 && k < best) { best = k; H = [h.n[0] * Math.sign(w), h.n[1] * Math.sign(w)]; } } return H; }; // 그 끝이 닿은 길의 바깥쪽 방향
  for (const line of N.faces) { const nd = line.nd, m = line.length; if (m < 2) continue; const bare = isBare(line), w = bare && !nw ? 0.43 : 0.4, a = line[0], b = line[1], o = nd.p, sg = (b[0] - a[0]) * (o[1] - a[1]) - (b[1] - a[1]) * (o[0] - a[0]) > 0 ? 1 : -1, I = offsetRight(line, -w * sg);
    // 끝: 길 구간의 도랑은 길에 직각으로 끝난다. 모퉁이가 바로 꺾이면 두 안쪽 선이 만나는 점까지 쐐기를 채운다(2026-12-24, 예오스: 한쪽으로 찌그러졌다. 전에는 직각 끝에서 다음 점으로 비스듬히 그었다)
    const X0 = [], X1 = []; for (const k of [0, m - 1]) { const h = endH(nd, line[k]); if (!h) continue; const sg = Math.sign((line[k][0] - nd.p[0]) * h.n[0] + (line[k][1] - nd.p[1]) * h.n[1]), pe = [line[k][0] - h.n[0] * sg * w, line[k][1] - h.n[1] * sg * w], o = k ? line[k - 1] : line[1], v = [o[0] - line[k][0], o[1] - line[k][1]], den = h.d[0] * v[1] - h.d[1] * v[0], t = Math.abs(den) > 0.02 * Math.hypot(...v) ? ((I[k][0] - pe[0]) * v[1] - (I[k][1] - pe[1]) * v[0]) / den : 0;
      if (nw && h.e.C.carr > w) { const T9 = h.T, zc = Gp([nd.p[0] + h.d[0] * T9, nd.p[1] + h.d[1] * T9]), ze = Gp(line[k]); mouthZ.set(kp(pe), ze + ((zc - ze) * w) / h.e.C.carr); }
      if (t < -0.01 && t > -3) { I[k] = [pe[0] + h.d[0] * t, pe[1] + h.d[1] * t]; (k ? X1 : X0).push(pe); } else I[k] = pe; }
    let bad = false; for (let k = 0; k + 1 < m; k++) if ((I[k + 1][0] - I[k][0]) * (line[k + 1][0] - line[k][0]) + (I[k + 1][1] - I[k][1]) * (line[k + 1][1] - line[k][1]) <= 0) bad = true; if (bad) continue; // 토막이 짧아 안쪽 선이 뒤집히면 전처럼 둔다
    let q = inner.get(nd); if (!q) inner.set(nd, (q = new Map())); for (let k = 0; k < m; k++) q.set(kp(line[k]), [...(k ? [] : X0), I[k], ...(k === m - 1 ? X1 : [])]); GUT.push([Object.assign([...(X0.length ? [line[0]] : []), ...line, ...(X1.length ? [line[m - 1]] : [])], { nd }), [...X0, ...I, ...X1], bare, w]); }
  for (const [line, I, bare, w] of GUT) { const nd = line.nd, C1 = nd.out.reduce((m, h) => (h.e.C.carr > m.carr ? h.e.C : m), nd.out[0].e.C), T = [C1.carr, C1.code, bare && !nw ? 0.25 : 0.15, nd.out[0].e.i + 0.5]; let acc = 0;
    for (let k = 0; k + 1 < line.length; k++) { const l = Math.hypot(line[k + 1][0] - line[k][0], line[k + 1][1] - line[k][1]), v = (p, t, e) => [p[0], p[1], Gm(p), [0, t, 0, e], T]; if (l > 0.005 || Math.hypot(I[k + 1][0] - I[k][0], I[k + 1][1] - I[k][1]) > 0.005) F.quad(v(line[k], acc, 0), v(line[k + 1], acc + l, 0), v(I[k + 1], acc + l, w), v(I[k], acc, w)); acc += l; } }
  for (const j of N.juncs) {
    const M = inner.get(j.nd), r = M ? j.ring.flatMap(q => { const i = q.e === 0 && M.get(kp(q.p)); return i ? i.map(p => ({ p, e: 0.5 })) : [q]; }) : j.ring, n = r.length; let cx = 0, cy = 0, ar = 0; // 넓이 중심(점이 곡선 쪽에 몰려 있어도 가운데가 치우치지 않게)
    for (let i = 0; i < n; i++) { const a = r[i].p, q = r[(i + 1) % n].p, k = a[0] * q[1] - q[0] * a[1]; ar += k; cx += (a[0] + q[0]) * k; cy += (a[1] + q[1]) * k; }
    cx /= 3 * ar; cy /= 3 * ar; if (nw) { const P9 = r.map(q => q.p), o9 = fanAt(j.ring.map(q => q.p)), o = o9 && seesAll(P9, o9) ? o9 : fanAt(P9); if (o) [cx, cy] = o; } // 새 도시: 가장자리가 다 보이는 점(roads/juncfan.js). 도랑을 빼기 전의 고리로 먼저 찾는다: 발밑 높이(lots/groundfn.js)와 같은 점
    let acc = 0; const C1 = j.nd.out.reduce((m, h) => (h.e.C.carr > m.carr ? h.e.C : m), j.nd.out[0].e.C), T = [C1.carr, C1.code, nw || j.nd.out.some(h => h.e.C.walk > 0) ? 0 : 0.25, j.nd.out[0].e.i + 0.5] /* 가장 넓은 길의 아스팔트를 잇는다: 전에는 늘 큰길 색이라 어귀에서 바닥색이 잘렸다(2026-12-24) */, cv = e => [cx, cy, G(cx, cy), [0, 0, 0, e], T];
    { if (nw && !seesAll(r.map(q => q.p), [cx, cy])) { F.polyH(r.map(q => q.p), p => Gm(p), () => [[0, 0, 0, 20], T]); continue; } } // 가운데에서 다 안 보이는 모양(좁은 길이 비스듬히 붙은 교차로): 부채꼴로 깔면 뒤집힌 데가 구멍이 된다
    for (let i = 0; i < n; i++) { const a = r[i], q = r[(i + 1) % n], dx = q.p[0] - a.p[0], dy = q.p[1] - a.p[1], l = Math.hypot(dx, dy), on = a.e === 0 && q.e === 0 && l > 1e-6, v = (z, t) => [z.p[0], z.p[1], Gm(z.p), [0, t, 0, on ? 0 : 20], T];
      F.tri(cv(on ? Math.min(20, Math.abs(dx * (cy - a.p[1]) - dy * (cx - a.p[0])) / l) : 20), v(a, acc), v(q, acc + l)); acc += l; }
  }
  // ── 새 도시: 굽는 자리(갈래 둘)와, 옆길이 붙는 신호 없는 갈림목의 앞서는 길에서는 차선과 중앙분리대가 이어진다(2026-12-23, 2026-12-26. 전에는 옆길마다 11~75m씩 끊겨 빈 아스팔트가 됐다) ──
  if (nw) for (const j of N.juncs) {
    const nd = j.nd, Q = nd.out.filter(h => h.e.cls !== 'X'), O = Q.length === 2 ? Q : nd.main; if (!O || LN.mate(O[0].e, O[0].end) !== O[1]) continue; const [a, b] = O, Ca = a.e.C, Cb = b.e.C, W2 = bend(nd, a, b), G9 = W2.G; if (G9 < 0.05) continue;
    /** 가운데선에서 왼쪽으로 oa(a 쪽)·ob(b 쪽)인 선을 굽이의 자리 x0~x1에. hw 반폭 */
    const strip = (oa, ob, hw, x0 = 0, x1 = G9) => { const n = Math.max(1, Math.ceil((x1 - x0) / 1.5)), P = Array.from({ length: n + 1 }, (_, i) => { const x = x0 + ((x1 - x0) * i) / n, o = oa + ((ob - oa) * x) / G9; return [W2.at(x, o - hw), W2.at(x, o + hw)]; }), v = z => [...z, Gp(z), [3, 0, 0, 99], [0, 0, 0, 0]]; for (let i = 0; i < n; i++) PT.quad(v(P[i][0]), v(P[i + 1][0]), v(P[i + 1][1]), v(P[i][1])); };
    const lines = C => { const c = C.carr; if (C.code === 5) return { out: [], dash: [0] }; const a0 = (c < 8.6 ? 0.3 : c < 12.85 ? 0.5 : 1.5) + 0.3, b0 = c - (c < 7.5 ? 0.5 : 1.5), n = Math.max(1, Math.round((b0 - a0) / 3.1)); return { out: [a0], dash: Array.from({ length: n - 1 }, (_, k) => a0 + ((b0 - a0) * (k + 1)) / n) }; }, la = lines(Ca), lb = lines(Cb); // floor.js의 code 5·6과 같은 셈
    for (const g of [1, -1]) { la.out.forEach((o, k) => strip(g * o, g * lb.out[k], 0.075)); if (la.dash.length === lb.dash.length && !(Ca.code === 5 && g < 0)) { const X9 = LN.across(a, b, G9, g); la.dash.forEach((o, k) => { for (const [x0, x1] of X9) strip(g * o, g * lb.dash[k], 0.075, x0, x1); }); } }
    if (Ca.median && Cb.median && !Ca.fly && !Cb.fly && (Q.length === 2 || nd.bend)) median(W2.at, 0, G9, Math.min(Ca.median, Cb.median), a.e.i + 3, false, !sameMed(Ca, Cb) && Ca.median > Cb.median, !sameMed(Ca, Cb) && Cb.median > Ca.median, 1.2);
  }
  // 길가 흰 선(2026-12-24, 예오스: 선이 원래 끊어져야 되는 거냐): 꺾이는 데와, 옆길이 안 붙은 쪽(T자의 맞은편)에서는 이어진다. 전에는 큰길이 굽는 데서만 이었다
  if (N.spec && N.spec.world) { const off = C => { const c = C.carr; return C.code === 3 ? c - 0.75 : C.code === 5 ? c - (c < 3.5 ? 0.5 : Math.min(1.5, c - 3.25)) : C.code === 6 ? c - (c < 7.5 ? 0.5 : 1.5) : 0; }; // fx/floor.js의 code 3·5·6과 같은 자리
    const cwAt = (nd, h) => net.marks.some(q => q.kind === 'cross' && Math.abs(q.o[0] - nd.p[0]) + Math.abs(q.o[1] - nd.p[1]) < 0.02 && q.d[0] * h.d[0] + q.d[1] * h.d[1] > 0.999), drawn = (nd, h) => off(h.e.C) && !h.e.stop[h.end] && !cwAt(nd, h) && !h.e.fl && LN.shown(h.e);
    for (const j of N.juncs) { const nd = j.nd, O = nd.out.filter(h => h.e.cls !== 'X'), n = O.length; if (n < 2) continue;
      for (let i = 0; i < n; i++) { const a = O[i], b = O[(i + 1) % n]; let th = Math.atan2(b.d[1], b.d[0]) - Math.atan2(a.d[1], a.d[0]); if (th <= 1e-9) th += 2 * Math.PI; if ((n > 2 && Math.abs(th - Math.PI) > 0.8) || !drawn(nd, a) || !drawn(nd, b)) continue; if (!nd.sig && jog(a, b)) continue; /* 폭이 달라 연석이 턱지는 쪽은 roads/gore.js가 그린다 */ if (!nd.under && !nd.passR && nd.out.some(h => h.e.cls === 'X' && h.e.C.carr > 0.5 && (() => { let t = Math.atan2(h.d[1], h.d[0]) - Math.atan2(a.d[1], a.d[0]); while (t < 0) t += 2 * Math.PI; return t < th; })())) continue; /* 두 갈래 사이에 선로 띠가 끼면 잇지 않는다(2026-12-24, 예오스: 선이 끝까지 이어져 있네. 고가 밑 주차장을 가로질렀다) */
        const P = nd.p, oa = off(a.e.C), ob = off(b.e.C), A = [P[0] + a.d[0] * a.T - a.d[1] * oa, P[1] + a.d[1] * a.T + a.d[0] * oa], Z = [P[0] + b.d[0] * b.T + b.d[1] * ob, P[1] + b.d[1] * b.T - b.d[0] * ob], den = a.d[0] * b.d[1] - a.d[1] * b.d[0]; let M = [(A[0] + Z[0]) / 2, (A[1] + Z[1]) / 2]; if (Math.abs(den) > 0.05) { const w = [Z[0] - A[0], Z[1] - A[1]], t = (w[0] * b.d[1] - w[1] * b.d[0]) / den, q = [A[0] + a.d[0] * t, A[1] + a.d[1] * t]; if (Math.hypot(q[0] - M[0], q[1] - M[1]) < 25) M = q; }
        const K = Math.hypot(Z[0] - A[0], Z[1] - A[1]) < 0.02 ? 0 : Math.abs(den) > 0.05 ? 10 : 1, L = [], hw = 0.07; for (let k = 0; k <= K; k++) { const t = k / K, u = 1 - t; L.push([u * u * A[0] + 2 * u * t * M[0] + t * t * Z[0], u * u * A[1] + 2 * u * t * M[1] + t * t * Z[1]]); }
        const nm = (p, q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [-(q[1] - p[1]) / l, (q[0] - p[0]) / l]; }, NN = L.map((p, k) => (k === 0 ? [a.d[1], -a.d[0]] : k === K ? [-b.d[1], b.d[0]] : nm(L[k - 1], L[k + 1]))), v = (k, g) => { const z = [L[k][0] + NN[k][0] * hw * g, L[k][1] + NN[k][1] * hw * g]; return [...z, Gp(z), [3, 0, 0, 99], [0, 0, 0, 0]]; }; for (let k = 0; k < K; k++) PT.quad(v(k, -1), v(k + 1, -1), v(k + 1, 1), v(k, 1)); } } }
  if (nw) goreMarks({ N, PT, Gp, LN, bend }); // 뾰족하게 갈라지는 갈림목의 도류대와 안내 점선(roads/gore.js)
  // 다른 구획이 까는 길 가운데 내 칠이 얹히는 것: 높이만 넘긴다(roads/drape.js)
  { const X = (c.roadX = []), near = N.marks.map(m => fp(m, m.s0, 0)); for (const s of net.segs) { if (N.segs.includes(s) || s.e.fl) continue; const L = s.s1 - s.s0, a = fp(s, s.s0, 0), b = fp(s, s.s1, 0); if (!near.some(p => Math.min(Math.hypot(p[0] - a[0], p[1] - a[1]), Math.hypot(p[0] - b[0], p[1] - b[1])) < 45)) continue; const n = Math.max(1, Math.round(L / 3)), v = (t, o) => { const p = fp(s, t, o); return [p[0], p[1], Gp(p)]; }; for (let k = 0; k < n; k++) for (const g of [1, -1]) { const t0 = s.s0 + (L * k) / n, t1 = s.s0 + (L * (k + 1)) / n, A = v(t0, 0), B2 = v(t1, 0), C2 = v(t1, g * s.c), D2 = v(t0, g * s.c); X.push([A, B2, C2], [A, C2, D2]); } } }
  if (nw) for (const r of N.voids || []) F.polyH(r, p => Gp(p) - 0.03, () => [[5, 0, 0, 0], [0, 0, 0, 7]]); // 길 폭에 다 먹혀 블록이 없는 좁은 면(roadnet.js voids)
  // ── 모퉁이 보도와 연석 돌 띠 ──
  /** 꺾이지 않고 이어지는 보도(joins): 판과 점자 블록 줄(폭의 55% 자리)이 앞뒤 구간과 이어진다. 꼴을 꺾임마다 반으로 가르는 선에서 잘라 토막마다 제 길 방향으로 판을 깐다(2026-12-27).
   *  전에는 대지 쪽 점의 가로 자리를 다 보도 폭으로 적어서, 굽은 데에서는 세모 하나가 통째로 늘어난 판이 되고 줄이 비스듬히 몰렸다. 12도 넘게 꺾이면 판이 그 선에서 잘려 만나고(실제의 자른 판), 그보다 덜 꺾이면 판을 조금 늘여 잇는다 */
  const halve = (R, o, t) => { const A = [], Z = [], d = R.map(p => (p[0] - o[0]) * t[0] + (p[1] - o[1]) * t[1]), e = 1e-3; for (let i = 0; i < R.length; i++) { const k = (i + 1) % R.length, p = R[i], q = R[k]; if (d[i] <= e) A.push(p); if (d[i] >= -e) Z.push(p); if ((d[i] < -e && d[k] > e) || (d[i] > e && d[k] < -e)) { const u = d[i] / (d[i] - d[k]), m = [0, 1, 2].map(j => p[j] + (q[j] - p[j]) * u); A.push(m); Z.push(m); } } return [A, Z]; };
  const area9 = R => { let a = 0; for (let i = 0; i < R.length; i++) { const p = R[i], q = R[(i + 1) % R.length]; a += p[0] * q[1] - p[1] * q[0]; } return Math.abs(a) / 2; };
  const ramp9 = (Zw, bits) => cwTris(Zw, bits.map(b => b[0]), r => THREE.ShapeUtils.triangulateShape(r.map(p => new THREE.Vector2(p[0], p[1])), [])).forEach((L, i) => { const at9 = bits[i][1], v = p => [p[0], p[1], p[3], ...at9(p)]; for (const [a, b, d] of L) F.tri(v(a), v(b), v(d)); }); // 횡단보도 앞의 낮춘 보도(cwramp.js)
  const bentWalk = (w, pv, sd, Zw) => { const bits = [];
    const near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]), unit = (x, y) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; }, I = w.stone[1].filter((p, i, L) => !i || i === L.length - 1 || (near(p, L[i - 1]) > 0.05 && near(p, L[L.length - 1]) > 0.05)), n = I.length - 1, R = w.poly.map(p => [p[0], p[1], Gp(p, CURB_H)]), m0 = R.reduce((a, p) => [a[0] + p[0] / R.length, a[1] + p[1] / R.length], [0, 0]);
    const d = [], acc = [0]; for (let k = 0; k < n; k++) { d.push(unit(I[k + 1][0] - I[k][0], I[k + 1][1] - I[k][1])); acc.push(acc[k] + near(I[k], I[k + 1])); } let sg = 0; for (let k = 0; k < n; k++) sg += (d[k][0] * (m0[1] - I[k][1]) - d[k][1] * (m0[0] - I[k][0])) * (acc[k + 1] - acc[k]); sg = sg < 0 ? -1 : 1;
    const nr = d.map(v => [-v[1] * sg, v[0] * sg]), cut = I.map((p, k) => (k > 0 && k < n ? { t: unit(d[k - 1][0] + d[k][0], d[k - 1][1] + d[k][1]), b: unit(nr[k - 1][0] + nr[k][0], nr[k - 1][1] + nr[k][1]), hard: d[k - 1][0] * d[k][0] + d[k - 1][1] * d[k][1] < 0.978 } : null)), W0 = w.hi.e.C.walk, W1 = w.hj.e.C.walk; let rest = R;
    for (let k = 0; k < n; k++) { let P = rest; if (k + 1 < n) [P, rest] = halve(rest, I[k + 1], cut[k + 1].t); if (P.length < 3 || area9(P) < 1e-3) continue; const L = acc[k + 1] - acc[k], sh = (c, a) => (c ? (a * (c.b[0] * d[k][0] + c.b[1] * d[k][1])) / Math.max(0.2, c.b[0] * nr[k][0] + c.b[1] * nr[k][1]) : 0);
      const at9 = p => { const x = (p[0] - I[k][0]) * d[k][0] + (p[1] - I[k][1]) * d[k][1], a = (p[0] - I[k][0]) * nr[k][0] + (p[1] - I[k][1]) * nr[k][1], C0 = cut[k], C1 = cut[k + 1], on = (c0, c1) => { const x0 = sh(c0, a), x1 = L + sh(c1, a); return x1 - x0 > 0.2 * L ? acc[k] + (L * (x - x0)) / (x1 - x0) : acc[k] + x; }, u = Math.max(0, Math.min(1, on(C0, C1) / acc[n])); return [[1, on(C0 && !C0.hard ? C0 : null, C1 && !C1.hard ? C1 : null), Math.max(0.18, a + 0.18), 0], [W0 + (W1 - W0) * u, pv + 1, 0, sd]]; }; if (Zw.length) bits.push([P, at9]); else F.polyH(P, p => p[2], at9); }
    if (Zw.length) ramp9(Zw, bits);
  };
  for (const w of N.walks) {
    const f = w.f, sd = w.nd.out[0].e.i + 1, pv = 10 * (f.pave || 1); const Zw = (zAt.get(w.nd) || []).filter(z => (z.h === w.hi && z.g > 0) || (z.h === w.hj && z.g < 0));
    const loc = p => { const x = p[0] - f.o[0], y = p[1] - f.o[1]; return [x * f.d[0] + y * f.d[1], x * f.n[0] + y * f.n[1] - f.c]; };
    if (nw && joins(w.hi, w.hj) && w.stone) bentWalk(w, pv, sd, Zw);
    else { const at9 = p => { const [t, d] = loc(p); return [[1, t, Math.max(d, 0.3), 0], [20, pv, 0, sd]]; }; if (Zw.length) ramp9(Zw, [[w.poly.map(p => [p[0], p[1], Gp(p, CURB_H)]), at9]]); else F.polyH(w.poly, p => Gp(p, CURB_H), at9); }
    if (w.stone) { const [o, i] = w.stone, T = [20, pv, 1, sd]; let acc = 0; for (let k = 0; k + 1 < o.length; k++) { const l = Math.hypot(o[k + 1][0] - o[k][0], o[k + 1][1] - o[k][1]), v = (p, t, a) => [p[0], p[1], Gp(p, CURB_H - (Zw.length ? cwDrop(Zw, p) : 0)), [1, t, a, 0], T];
      if (Zw.length) { const uo = cwLine(Zw, o[k], o[k + 1]), ui = cwLine(Zw, i[k], i[k + 1]), U = [[0, 0]]; for (const [x, z, t] of uo) { const q = ui.find(y => y[1] === z && y[2] === t); if (q) U.push([x, q[0]]); } U.push([1, 1]); const mix = (p, q, u, t, a) => { const m = [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u], z0 = Gp(p, CURB_H), z1 = Gp(q, CURB_H); return [...m, z0 + (z1 - z0) * u - cwDrop(Zw, m), [1, t, a, 0], T]; }; for (let j = 0; j + 1 < U.length; j++) { const [a0, b0] = U[j], [a1, b1] = U[j + 1]; if (a1 <= a0 || b1 <= b0) continue; F.quad(mix(o[k], o[k + 1], a0, acc + l * a0, 0), mix(o[k], o[k + 1], a1, acc + l * a1, 0), mix(i[k], i[k + 1], b1, acc + l * a1, 0.179), mix(i[k], i[k + 1], b0, acc + l * a0, 0.179)); } acc += l; continue; }
      F.quad(v(o[k], acc, 0), v(o[k + 1], acc + l, 0), v(i[k + 1], acc + l, 0.179), v(i[k], acc, 0.179)); acc += l; } }
  }
  // 보도 없는 길의 경계석은 길이 아니라 그 돌이 둘러싼 블록의 구획이 그린다(2026-12-24): 구획의 끝에서 길과 필지의 임자가 달라, 어귀에서 돌을 낮출 때 서로를 몰랐다
  if (nw) { const nearB = (p, q) => BL.some(([, b]) => Math.max(p[0], q[0]) > b[0] - 1 && Math.min(p[0], q[0]) < b[1] + 1 && Math.max(p[1], q[1]) > b[2] - 1 && Math.min(p[1], q[1]) < b[3] + 1), add = (p, q, bare) => { if (nearB(p, q)) rim.push([p, q, bare]); };
    for (const s of net.segs) { const o = s.c + s.w, L = s.s1 - s.s0, n = ter.flat ? 1 : Math.max(1, Math.round(L / 3)); if (s.e.fl) continue; for (const g of [1, -1]) for (let k = 0; k < n; k++) add(fp(s, s.s0 + (L * k) / n, g * o), fp(s, s.s0 + (L * (k + 1)) / n, g * o), !(s.w > 0)); }
    for (const w of net.walks) for (let i = 0; i < w.poly.length; i++) add(w.poly[i], w.poly[(i + 1) % w.poly.length], false);
    for (const f of net.faces) if (isBare(f)) for (let i = 0; i + 1 < f.length; i++) add(f[i], f[i + 1], true); }
  for (const s of net.segs) { if (s.w > 0) continue; const c = s.c, sd = s.e.i + 1, fl = s.e.fl || null, own = ownS.has(s), p0 = fp(s, s.s0, 0), p1 = fp(s, s.s1, 0); if (!own && !BL.some(([, b]) => Math.max(p0[0], p1[0]) > b[0] - c - 1 && Math.min(p0[0], p1[0]) < b[1] + c + 1 && Math.max(p0[1], p1[1]) > b[2] - c - 1 && Math.min(p0[1], p1[1]) < b[3] + c + 1)) continue;
    const cuts = [s.s0]; for (const m of fl ? [...fl.flatMap(f => [f.s0, f.s1]), s.s1] : [s.s1]) { const a = cuts[cuts.length - 1], n = ter.flat ? 1 : Math.max(1, Math.round((m - a) / 3)); for (let k = 1; k <= n; k++) cuts.push(a + ((m - a) * k) / n); }
    for (let k = 0; k + 1 < cuts.length; k++) { const t0 = cuts[k], t1 = cuts[k + 1]; if (fl && fl.some(q => t0 >= q.s0 - 1e-6 && t1 <= q.s1 + 1e-6)) continue;
      for (const g of [1, -1]) { if (!mine(fp(s, (t0 + t1) / 2, g * (c + 0.3)), own)) continue; { const q0 = nw ? c : c - CW; cap(fp(s, t0, g * q0), fp(s, t1, g * q0), fp(s, t0, g * (q0 + CW)), fp(s, t1, g * (q0 + CW)), t0, t1, fp(s, t0, 0), sd); }
        for (const [on, t, d] of [[k === 0, t0, -1], [k + 2 === cuts.length, t1, 1]]) if (on && !nw) F.curb(fp(s, t, g * (c - CW)), fp(s, t, g * c), 0, CW, Gp, CURB_H, fp(s, t + d, g * c), sd); } } } // 돌의 마구리: 보도 모퉁이와 만나는 끝이 뚫려 까맣게 보였다
  for (const line of net.faces) { let acc = 0; const nd = line.nd, bare = isBare(line), m = line.length, own = ownF.has(line); if (!own && (!bare || !BL.some(([, b]) => nd.p[0] > b[0] - 30 && nd.p[0] < b[1] + 30 && nd.p[1] > b[2] - 30 && nd.p[1] < b[3] + 30))) continue; let O = null; const okP = (p, o) => mine([p[0] + (p[0] - o[0]) * 2.5, p[1] + (p[1] - o[1]) * 2.5], own);
    if (nw && bare && m > 1) { const a = line[0], b = line[1], o = nd.p, sg = (b[0] - a[0]) * (o[1] - a[1]) - (b[1] - a[1]) * (o[0] - a[0]) > 0 ? 1 : -1, I = offsetRight(line, CW * sg); // 돌은 필지 쪽. 끝은 길 구간의 돌과 만나는 직각 선에서 자른다
      for (const k of [0, m - 1]) { const h = endH(nd, line[k]); if (!h) continue; const s2 = Math.sign((line[k][0] - o[0]) * h.n[0] + (line[k][1] - o[1]) * h.n[1]), q = k ? line[k - 1] : line[1], l = Math.hypot(q[0] - line[k][0], q[1] - line[k][1]) || 1, cs = Math.abs(((q[0] - line[k][0]) * h.d[0] + (q[1] - line[k][1]) * h.d[1]) / l), w = Math.min(0.24, CW / Math.max(0.3, cs)); I[k] = [line[k][0] + h.n[0] * s2 * w, line[k][1] + h.n[1] * s2 * w]; }
      let t = 0; for (let k = 0; k + 1 < m; k++) { const p = line[k], q = line[k + 1], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > 0.01 && okP([(p[0] + q[0]) / 2 + (I[k][0] - p[0]) * 0.01, (p[1] + q[1]) / 2 + (I[k][1] - p[1]) * 0.01], [(p[0] + q[0]) / 2 - (I[k][0] + I[k + 1][0] - p[0] - q[0]) * 0.5, (p[1] + q[1]) / 2 - (I[k][1] + I[k + 1][1] - p[1] - q[1]) * 0.5])) cap(p, q, I[k], I[k + 1], t, t + l, nd.p, 1); t += l; } continue; }
    if (bare && m > 1) { const a = line[0], b = line[1], o = nd.p, sg = (b[0] - a[0]) * (o[1] - a[1]) - (b[1] - a[1]) * (o[0] - a[0]) > 0 ? 1 : -1; O = offsetRight(line, -CW * sg); // 차도가 왼쪽이면 돌은 왼쪽으로
      for (const [e, x] of [[a, O[0]], [line[m - 1], O[m - 1]]]) { // 길 구간의 돌과 만나는 끝: 꺾인 만큼 벌어진 세모를 메운다
        const dx = e[0] - o[0], dy = e[1] - o[1]; let H = null, best = 0.05; for (const h of nd.out) { const u = dx * h.d[0] + dy * h.d[1], w = dx * h.n[0] + dy * h.n[1], k = Math.abs(Math.abs(w) - h.e.C.carr) + (h.T >= 0 ? 0.04 * Math.min(1, Math.abs(u - h.T)) : 0); if (u > 0 && k < best) { best = k; H = [h, Math.sign(w)]; } }
        if (H) { const q = [e[0] - H[0].n[0] * H[1] * CW, e[1] - H[0].n[1] * H[1] * CW]; if (Math.hypot(q[0] - x[0], q[1] - x[1]) > 0.012 && okP(e, x)) cap(q, x, e, e, 0.1, 0.2, o, 1); } } }
    for (let k = 0; k + 1 < m; k++) { const p = line[k], q = line[k + 1], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (O) { if (l > 0.01 && okP([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], [(O[k][0] + O[k + 1][0]) / 2, (O[k][1] + O[k + 1][1]) / 2])) cap(O[k], O[k + 1], p, q, acc, acc + l, nd.p, 1); } else { const Zf = zAt.get(nd) || [], U = Zf.length ? [0, ...cwLine(Zf, p, q).map(x => x[0]), 1] : [0, 1], m9 = u => [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u], up9 = z => CURB_H - (Zf.length ? cwDrop(Zf, z) : 0); for (let j = 0; j + 1 < U.length; j++) { const a = m9(U[j]), b = m9(U[j + 1]), z0 = Gp(p), z1 = Gp(q), g9 = r => z0 + (z1 - z0) * (r === a ? U[j] : U[j + 1]); F.curb(a, b, acc + l * U[j], acc + l * U[j + 1], g9, up9(a), nd.p, 1, 0, up9(b)); } } acc += l; } }
  // 대지 윗면은 아래 「단」에서 필지마다 깐다
  // ── 중앙분리대(A) ──
  // 3m마다 나눠 길을 따라간다(2026-12-24, 예오스: 가운데 블록이 땅에 묻혔다. 상자 하나로 이어서 길이 굽이치면 가운데가 묻혔다). 옆은 연석, 위는 연석 돌 두 줄과 그 사이(넓으면 풀·낮은 나무 심는 흙)
  for (const m of N.medians) { if (m.e.C.fly) continue; /* 고가차도 밑과 경사로는 roads/flyover.js */ if (!nw) { B.obox(fp(m, (m.s0 + m.s1) / 2, 0), m.d, (m.s1 - m.s0) / 2, m.w / 2, 0, 0.2, stone, lin('#8b8c88')); continue; }
    const end = k => { const h = LN.mate(m.e, k); return !(h && h.e.C.median && (sameMed(h.e.C, m.e.C) || h.e.C.median > m.w)); }; const f0 = footOf(m.e, 0), f1 = footOf(m.e, 1), a9 = Math.max(m.s0, f0 && f0 + 0.5), b9 = Math.min(m.s1, m.e.L - (f1 && f1 + 0.5)); if (b9 - a9 > 0.8) median((t, o) => fp(m, t, o), a9, b9, m.w, m.e.i + 3, !!(m.e.tag && m.e.tag.bridge), f0 > 0 || end(0), f1 > 0 || end(1)); }
  // ── 건널목·정지선(바닥 위에 덧그린다) ──
  const sigP = new Set(), medOf = new Map(); for (const nd of net.nodes.values()) { if (nd.sig) sigP.add(nd.p); medOf.set(nd.p, m => { const h = nd.out.find(h => h.d === m.d); return h ? (h.e.C.median || 0) / 2 : 0; }); }
  for (const m of N.marks) {
    const S = m.kind === 'cross' ? 2 : 3, v = (t, a) => { const p = fp(m, t, a); return [...p, Gp(p), [S, t, a, 99], S === 2 ? [m.a0, m.a1, 0, 0] : [0, 0, 0, 0]]; };
    PT.quad(v(m.s0, m.a0), v(m.s1, m.a0), v(m.s1, m.a1), v(m.s0, m.a1));
    if (nw && S === 2 && !sigP.has(m.o) && m.a1 > 2.2) { const w = (t, a) => { const p = fp(m, t, a); return [...p, Gp(p), [3, t, a, 99], [0, 0, 0, 0]]; }, z = -(medOf.get(m.o)?.(m) || 0) - 0.1; PT.quad(w(m.s1 + 2, m.a0), w(m.s1 + 2.45, m.a0), w(m.s1 + 2.45, z), w(m.s1 + 2, z)); } // 신호 없는 횡단보도의 정지선: 오는 차로 쪽만, 2m 앞
  }
  B.fn = null;
  Object.assign(c, { stairSegs });
}
