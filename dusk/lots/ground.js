// 필지 둘레의 땅(2026-12-12에 netmap.js에서 나눴다): 단과 블록 밑판, 문 앞 계단·경사로, 옹벽 마감·반지하 차고(2026-12-13), 집 담, 발밑 높이 함수.
// district.js의 netSteps가 순서대로 부른다. c = 구간들이 주고받는 묶음. 수치와 색은 Claude가 정했다(예오스가 정한 값은 주석에 따로 적었다).
import { restKind, bareSlope, BARE } from './yard.js';
import { FAC, planFacility } from './facility.js';
import { TALL, planTall } from './tall.js';
import { planMarket } from './market.js';
import { gateOfSchool, planSchool } from './school.js';
import { planEstate } from './estate.js';
import { planTemple, planShrine, gatesOf } from './shaji.js';
import { planCivic } from './civic.js';
import { terraceGoods } from './terrace.js'; import { riverBlock, railing } from './river.js';
import { lin, W, ringArea, mulberry32, pick, pointInRing } from '../../src/util.js';
import { CURB_H, carrDist } from '../roads/roadnet.js';
import { RISE, TREAD, RISE_H, frontEdges } from './lots.js';
import { railZAt, cutDepth } from '../roads/railsplit.js';
import { fitPlane } from '../city/terrain.js'; import { parkGrid, parkFloor } from './bigpark.js'; import { gridH } from './groundfn.js';
import { findMouths, mouthH, mouthCuts } from './mouths.js';
import { paved } from './anko.js';
import { planAprons, bindAprons, drawAprons, meet } from './apron.js'; import { lowFn, poleFn, makeGround, waterFn, laneH } from './groundfn.js';
import { convexCut, split, mbr } from './parcels.js'; import { passRect, hallFloor } from '../roads/station.js'; import { axis } from '../roads/floors.js';

/** 단: 필지·골목가 칸의 평평한 단과 블록 밑판, 문 앞 계단·경사로 */
export function* terraces(c) {
  const { N, built, Gp, G, B, F, ter, spec, segs } = c;

  // ── 「단」(3단계): 필지와 골목가의 칸은 앞 변 가운데 높이의 평평한 단이다. 이웃과 높이가 다르면 단의 옆면(옹벽)이 드러난다 ──
  // 블록마다 밑판을 하나 깐다: 블록 둘레 높이에 맞춘 평면을, 그 블록의 모든 단과 골목보다 낮아질 때까지 내린 것. 어디에도 안 쓰인 땅은 이 밑판이 보인다.
  // 단·골목·블록 둘레에서 밑판까지는 세로면으로 막는다. 그래서 빈틈이 없고, 평지 블록에서는 밑판이 3cm 아래라 전과 똑같이 보인다.
  const frontD = new Map(); for (const b of built.bs) { const l = b.lot; if (l.kind !== 'rect') continue; let d = 1e9; for (const p of b.ring) d = Math.min(d, -((p[0] - l.poly[0][0]) * l.n[0] + (p[1] - l.poly[0][1]) * l.n[1])); frontD.set(l, Math.max(0.05, Math.min(d, frontD.get(l) ?? 1e9))); } // 건물 앞벽의 깊이
  const conc = lin('#8d8e8a'), pipe = lin('#c9cdd2'), top = l => l.gy + CURB_H, topAt = (l, p) => (l.slopeH ? l.slopeH(p) : top(l));
  // 사도는 땅을 따라 기운다(2026-12-25, 검사 도구가 찾음: 비탈 동네에서 사도가 평평한 단이라 어귀가 1~3m 낭떠러지였다). 옆 필지의 앞 높이도 같은 땅(G)에서 나온다
  if (spec && spec.world && !c.far) for (const l of c.built.lots) if (l.open === 'lane') { const m = mbr(l.gpoly || l.poly); l.ax = [m.o[0], m.o[1], m.u[0], m.u[1], m.L / 2]; l.slopeH = p => laneH(l.ax, p, Gp); }
  const lanes9 = new Map(); for (const l of c.built.lots) if (l.ax) (lanes9.get(l.bk) || lanes9.set(l.bk, []).get(l.bk)).push(l);
  /** 필지 l의 변 밖(m은 안쪽)에 닿은 길의 높이: 사도면 사도의 높이 */
  const outG = (l, p, m) => { const q = [p[0] - m[0] * 0.2, p[1] - m[1] * 0.2]; for (const o of lanes9.get(l.bk) || []) if (o !== l && pointInRing(q, o.gpoly || o.poly)) return o.slopeH(p); return Gp(p, spec && spec.world && carrDist(c.net, q[0], q[1], 1) < 0.03 ? 0 : CURB_H); }; // 보도가 없는 길은 땅 끝이 바로 길바닥이다(2026-12-28: 경계석만큼 높은 줄로 알고 계단을 한 단 덜 놓아, 길에서 첫 단이 35cm였다)
  if (spec && spec.world) for (const l of c.built.lots) if (l.grand) { l.hg = parkGrid(l.gpoly || l.poly, l.grand, G, spec.world.heightAt, c.far ? 10 : 5); l.slopeH = p => gridH(l.hg, p[0], p[1]); } // 큰 공원(lots/bigpark.js)
  if (spec && spec.world) for (const l of c.built.lots) { if (l.slopeH) continue; const d9 = bareSlope(l, Gp); if (d9) { l.slopeH = p => Gp(p, CURB_H); l.bare = d9; } } // 비탈의 빈 땅(lots/yard.js)
  const blk = new Map(N.blocks.map(bl => [bl.i, { bl, lots: [], slots: [], strips: [], poles: [], low: null }]));
  const fcut = new WeakSet(), gcut = new WeakSet(); // 단에 판 홈의 꼭짓점: 문 앞 계단, 차고
  for (const l of built.lots) { blk.get(l.bk).lots.push(l); l.fpoly = (l.gpoly || l.poly).slice(); } c.blk = blk; planAprons(c, gcut); const aprons = c.aprons; // 「앞마당 높이」(lots/apron.js) / gpoly: 비뚠 블록에서 이웃과의 틈을 붙인 바닥(lots.js pairCut)
  // ── 문 앞 계단·경사로(2026-12-11, 예오스: 문 앞 계단과 경사로를 만든다) ──
  // 단(문 높이)과 문 앞 대지 경계의 땅 높이 차를 대지 안에서 잇는다. 계단은 길(보도)에 내지 않는다(건축기준법 44조). 단을 문 폭만큼 파내고 그 자리에 계단을 놓는다.
  // 경사로: 편의점·가게·사무소·저층 상가에서 높이 차가 16cm 이하이고 1/8 경사가 들어갈 때(도쿄도 안전조례 19조 운용의 옥외 통로 기준). 그 밖은 계단.
  // 한 단(16~18cm 이하)이면 대지 경계의 턱이 그대로 한 단이다. 폭: 문 폭 + 양쪽 15cm, 집은 문 가운데로 1.2m. 수치는 Claude가 정했다
  const flights = [], fs = { 계단: 0, 경사로: 0, 한단: 0, 평평: 0, 못놓음: 0, 계단길참: 0, 계단길디딤: 0 };
  // 「계단길 문 앞」(2026-12-13, 예오스: 계단에 면한 집 문 앞 계단이 길의 단과 맞는지 확인한다 → 확인해 보니 절반쯤이 계단 줄에 걸려 두 단 넘게 어긋났다. 그래서 고쳤다)
  // 문 앞 계단이 계단길에 닿는 자리를 길의 참(계단 줄 사이의 평평한 곳)으로 옮긴다: 현관 폭 안에서만 옮기고, 폭은 0.9m까지 줄인다(계단길참).
  // 참에 못 맞추면 맨 아랫단의 밑을 그 폭에서 가장 높은 길 디딤에 맞춘다(계단길디딤: 높은 쪽 디딤과는 평평하게 이어지고, 낮은 쪽은 그 차이만큼 챌면이 선다). 수치는 Claude가 정했다
  const treadH = (e, sv) => { for (const f of e.fl) { if (sv <= f.s0) return f.h0; if (sv < f.s1) { const r = (f.h1 - f.h0) / f.n, k = Math.min(f.n - 1, Math.floor((sv - f.s0) / f.tr)); return r > 0 ? f.h0 + (k + 1) * r : f.h0 + k * r; } } return e.fl[e.fl.length - 1].h1; };
  /** 필지 변(A에서 u 쪽으로)이 계단길에 면했으면 { e, toE(변 좌표 → 길 좌표) } */
  const stairFront = (A, u) => { for (const sg of c.stairSegs || []) { const e = sg.e, q = [A[0] - e.a.p[0], A[1] - e.a.p[1]], o = q[0] * e.n[0] + q[1] * e.n[1], k = u[0] * e.d[0] + u[1] * e.d[1]; if (Math.abs(Math.abs(o) - e.C.carr) > 0.12 || Math.abs(k) < 0.98) continue; const sA = q[0] * e.d[0] + q[1] * e.d[1]; if (sA < -60 || sA > e.L + 60) continue; return { e, toE: sv => sA + (k > 0 ? sv : -sv) }; } return null; };
  /** 창 [s0, s1]을 [lo, hi] 안에서 참으로 옮긴다. 못 옮기면 null */
  const fitLanding = (sf, s0, s1, lo, hi) => {
    const e = sf.e, fl = e.fl, lands = [[-1e9, fl[0].s0], ...fl.map((f, i) => [f.s1, i + 1 < fl.length ? fl[i + 1].s0 : 1e9])], c0 = (s0 + s1) / 2; let best = null;
    for (const [a, b] of lands) { // 참 [a, b](길 좌표)을 변 좌표로
      const x0 = Math.max(lo, Math.min(sf.toE(0) < sf.toE(1) ? a - sf.toE(0) : sf.toE(0) - b, 1e9)) + 0.04, x1 = Math.min(hi, sf.toE(0) < sf.toE(1) ? b - sf.toE(0) : sf.toE(0) - a) - 0.04; if (x1 - x0 < 0.9) continue;
      const w = Math.min(s1 - s0, x1 - x0), cc = Math.max(x0 + w / 2, Math.min(x1 - w / 2, c0)), sh = Math.abs(cc - c0); if (!best || sh < best[2]) best = [cc - w / 2, cc + w / 2, sh];
    }
    return best;
  };
  const sub2 = (a, c) => [a[0] - c[0], a[1] - c[1]], dot2 = (a, c) => a[0] * c[0] + a[1] * c[1];
  /** 앞이 얕은 높은 땅(2026-12-27): 곧은 계단이 안 들어가면 길가를 따라 옆으로 오른다. 바깥쪽은 길로 트이고 난간이 붙는다. 위 끝이 문 앞, 아래 끝은 길이 높은 쪽. 단 19~21.5cm·디딤 22~25cm, 폭 0.8~1.1m */
  const ringsOf = new Map(); for (const b of built.bs) (ringsOf.get(b.lot) || ringsOf.set(b.lot, []).get(b.lot)).push(b.ring);
  const sideFlight = (l, d, { A, u, m, L, sc, i }, T, dist) => { const WD = Math.min(1.1, dist - 0.1); if (WD < 0.75) return null; /* 계단 폭의 한도 75cm(건축기준법 시행령 23조) */ const at = (s, v) => [A[0] + u[0] * s + m[0] * v, A[1] + u[1] * s + m[1] * v], R = ringsOf.get(l) || []; let b = null;
    for (const g of [1, -1]) { const hi = sc - g * 0.55; for (const [rs, td] of [[0.19, 0.25], [0.215, 0.22]]) { let run = 1, gl = 0, n = 0; for (let k = 0; k < 4; k++) { gl = outG(l, at(Math.max(0, Math.min(L, hi - g * run)), 0), m); n = Math.ceil((T - gl) / rs - 1e-6); run = Math.max(0.5, (n - 1) * td); } const lo = hi - g * run; if (n < 3 || Math.min(lo, hi) < 0.15 || Math.max(lo, hi) > L - 0.15) continue; if ([0, 0.25, 0.5, 0.75, 1].some(f => { const p = at(lo + (hi - lo) * f, WD + 0.05); return R.some(q => pointInRing(p, q)); })) continue; if (!b || T - gl < b.rise - 0.15) b = { g, lo, hi, n, tr: td, gl, rise: T - gl, run }; break; } }
    if (!b) return null; const r = l.fpoly, { g, lo, hi, n, tr, gl, rise, run } = b, a0 = Math.min(lo, hi), a1 = Math.max(lo, hi), cut = [at(a0, 0), at(a0, WD), at(a1, WD), at(a1, 0)]; for (const q of cut) fcut.add(q); r.splice(i + 1, 0, ...cut);
    const A9 = at(lo, 0), u9 = g > 0 ? [-m[0], -m[1]] : m, m9 = [u[0] * g, u[1] * g], s0 = g > 0 ? -WD : 0, s1 = g > 0 ? 0 : WD; d.sf = [at(a0, 0), at(a1, 0)];
    return { l, A: A9, u: u9, m: m9, s0, s1, depth: run, n, tr, h: rise / n, gc: gl, T, ramp: false, P: (sv, dv) => [A9[0] + u9[0] * sv + m9[0] * dv, A9[1] + u9[1] * sv + m9[1] * dv], sf: d.sf, side: { g, n: [-m[0], -m[1]], u } }; };
  // 문이 여럿인 2층 연립(2026-12-27, 예오스 화면에서 찾음): 문마다 축대를 따로 파서 계단이 넷이었고, 그 위로 담이 막혀 있었다. 마당으로 이어지니 가장 낮게 오르는 문 하나에만 계단과 어귀(l.gates)를 낸다
  const G1 = new Map(), DS = []; if (spec && spec.world) for (const d of built.doors) if (d.lot.type === 'house' && d.kind === 'mansion' && !d.lot.flag) (G1.get(d.lot) || G1.set(d.lot, { ds: [], done: false }).get(d.lot)).ds.push(d);
  for (const [l, g] of G1) { const r = l.fpoly, up = d => { const p = [(d.p0[0] + d.p1[0]) / 2, (d.p0[1] + d.p1[1]) / 2]; let t = 0; while (t < 20 && pointInRing([p[0] + d.n[0] * (t + 0.1), p[1] + d.n[1] * (t + 0.1)], r)) t += 0.25; return Math.abs(top(l) - Gp([p[0] + d.n[0] * (t + 0.2), p[1] + d.n[1] * (t + 0.2)], CURB_H)); }; g.ds = g.ds.map(d => [up(d), d]).sort((a, b) => a[0] - b[0]).map(q => q[1]); }
  { const put = new Set(); for (const d of built.doors) { const g = G1.get(d.lot); if (!g || d.kind !== 'mansion') DS.push(d); else if (!put.has(g)) { put.add(g); DS.push(...g.ds); } } }
  /** 연립의 문에서 곧장 나가 닿는 땅 끝에 담이 비울 어귀(폭 1.6m)를 적는다 */
  const gateRay = (l, d, mid) => { const P = l.gpoly || l.poly; let b = null; P.forEach((a, i) => { const q = P[(i + 1) % P.length], L = Math.hypot(q[0] - a[0], q[1] - a[1]); if (L < 0.5) return; const u = [(q[0] - a[0]) / L, (q[1] - a[1]) / L], D9 = d.n[0] * u[1] - d.n[1] * u[0]; if (Math.abs(D9) < 0.3) return; const w = [a[0] - mid[0], a[1] - mid[1]], t = (w[0] * u[1] - w[1] * u[0]) / D9, v = (w[0] * d.n[1] - w[1] * d.n[0]) / D9; if (t < 0 || v < 0 || v > L || (b && t >= b.t)) return; const c9 = Math.max(Math.min(L / 2, 0.95), Math.min(L - Math.min(L / 2, 0.95), v)); b = { t, g: [c9 - 0.8, c9 + 0.8].map(z => [a[0] + u[0] * z, a[1] + u[1] * z]) }; }); if (b) (l.gates ||= []).push(b.g); };
  /** 건물 앞면과 땅 끝 사이가 85cm가 안 되면 문들이 마당으로 이어지지 않는다(2026-12-28, gatescan이 찾음: 문 셋이 폭 45cm 틈으로 어귀 하나를 나눠 썼다). 그런 연립은 문마다 어귀를 낸다 */
  const tight = (l, d, mid, to) => { let v = 0; for (const b of built.bs) if (b.lot === l) for (const p of b.ring) if (Math.abs((p[0] - mid[0]) * d.n[1] - (p[1] - mid[1]) * d.n[0]) < 12) v = Math.max(v, (p[0] - mid[0]) * d.n[0] + (p[1] - mid[1]) * d.n[1]); return to - v < 0.85; };
  const gateAll = (l, d, mid, g1) => { gateRay(l, d, mid); const g = l.gates && l.gates[l.gates.length - 1]; if (!g || g1.ds.length < 2) return; const to = ((g[0][0] + g[1][0]) / 2 - mid[0]) * d.n[0] + ((g[0][1] + g[1][1]) / 2 - mid[1]) * d.n[1]; if (tight(l, d, mid, to)) for (const e of g1.ds) if (e !== d) gateRay(l, e, [(e.p0[0] + e.p1[0]) / 2, (e.p0[1] + e.p1[1]) / 2]); };
  /** 문이 옆집을 마주 보는 건물(2026-12-28, gatescan이 찾음: 옆 통로로 드나드는 맨션의 계단이 이웃 마당으로 내려가고 길 쪽은 난간으로 막혀 있었다): 통로를 따라 나가 닿는 길 쪽 변에 계단을 놓는다. 문에서 곧게 걸어 닿는 데만 */
  const roadEdge = (l, d, mid, nb) => { const r = l.fpoly, sg = ringArea(r) > 0 ? 1 : -1, R = built.bs.filter(b => b.lot === l).map(b => b.ring), hit = p => R.some(q => pointInRing(p, q)), S0 = [mid[0] + d.n[0] * 0.7, mid[1] + d.n[1] * 0.7]; let b = null;
    for (let i = 0; i < r.length; i++) { const A = r[i], C = r[(i + 1) % r.length], L = Math.hypot(C[0] - A[0], C[1] - A[1]); if (L < 1.7 || (fcut.has(A) && fcut.has(C))) continue; const u = [(C[0] - A[0]) / L, (C[1] - A[1]) / L], m = [-u[1] * sg, u[0] * sg], at = (s, v) => [A[0] + u[0] * s + m[0] * v, A[1] + u[1] * s + m[1] * v];
      for (let s = 0.85; s <= L - 0.85 + 1e-6; s += Math.min(0.5, Math.max(0.05, L - 1.7))) { if (nb(at(s, -0.5)) || pointInRing(at(s, -0.5), r)) continue; let v = 0; while (v < 5 && !hit(at(s, v + 0.3)) && pointInRing(at(s, v + 0.1), r)) v += 0.1; if (v < 0.6) continue; const p = at(s, Math.min(v, 1)), q = Math.hypot(p[0] - S0[0], p[1] - S0[1]); if (b && q >= b.q) continue; let ok = true; for (let k = 1; k < 24 && ok; k++) { const z = [S0[0] + ((p[0] - S0[0]) * k) / 24, S0[1] + ((p[1] - S0[1]) * k) / 24]; ok = !hit(z) && pointInRing(z, r); } if (ok) b = { q, A, u, m, L, dist: v, sc: s, i, alt: true }; } }
    return b; };
  for (const d of DS) {
    const l = d.lot, mid = [(d.p0[0] + d.p1[0]) / 2, (d.p0[1] + d.p1[1]) / 2], g1 = d.kind === 'mansion' ? G1.get(l) : null; if (g1 && g1.done) { fs.이어짐 = (fs.이어짐 || 0) + 1; continue; }
    if (l.flag) { // 「필지 가」 깃대 필지: 문 앞 계단 없이 깃대(비탈)로 단에 오른다
      const q = spec && spec.world && !l.flag.up && l.flag.mouth; l.flag.up = true; if (q) { // 새 도시의 깃대는 필지 바닥과 한 단이다. 어귀의 길이 22cm 넘게 낮으면 어귀부터 1/8 비탈로, 길이가 모자라면 계단으로 오른다(2026-12-28, doorreach가 찾음: 길보다 93cm 높은 어귀)
        const A = q[0], L = Math.hypot(q[1][0] - A[0], q[1][1] - A[1]), u = [(q[1][0] - A[0]) / L, (q[1][1] - A[1]) / L], c0 = [(A[0] + q[1][0]) / 2, (A[1] + q[1][1]) / 2]; let m = [-u[1], u[0]]; if (!pointInRing([c0[0] + m[0] * 0.3, c0[1] + m[1] * 0.3], l.fpoly)) m = [u[1], -u[0]];
        const r = l.fpoly, S = p => dot2(sub2(p, A), u), P = (sv, dv) => [A[0] + u[0] * sv + m[0] * dv, A[1] + u[1] * sv + m[1] * dv], T = top(l), gc = outG(l, c0, m), rise = T - gc, ramp0 = rise * 8, n0 = Math.ceil(rise / RISE_H - 1e-6), reach = (a, b) => { let v = 0; while (v < l.flag.len - 0.4 && [a - 0.05, (a + b) / 2, b + 0.05].every(s => pointInRing(P(s, v + 0.2), r))) v += 0.1; return v; }; let s0 = 0.12, s1 = L - 0.12, len = reach(s0, s1); /* 깃대가 어귀에서 비스듬히 뻗으면 그 안에 드는 만큼만. 모자라면 폭 90cm로 좁혀 가장 깊은 데에 */ if (rise > 0.22 && len < ramp0 && len < (n0 - 1) * 0.24 && s1 - s0 > 1) for (let v = 0.12; v + 0.9 <= L - 0.12; v += 0.1) { const q9 = reach(v, v + 0.9); if (q9 > len + 0.05) { len = q9; s0 = v; s1 = v + 0.9; } } const ramp = ramp0 <= len, n = ramp ? 1 : n0, tr = ramp ? TREAD : Math.min(TREAD, len / Math.max(1, n - 1)), depth = ramp ? ramp0 : (n - 1) * tr;
        if (rise > 0.22 && s1 - s0 > 0.8 && (ramp || (n > 1 && tr >= 0.21))) for (let i = 0; i < r.length; i++) { const a = r[i], e = r[(i + 1) % r.length]; if (Math.abs(dot2(sub2(a, A), m)) > 0.05 || Math.abs(dot2(sub2(e, A), m)) > 0.05) continue; const sa = S(a), sc = S(e); if (s0 < Math.min(sa, sc) + 0.03 || s1 > Math.max(sa, sc) - 0.03) continue;
          const cut = sa < sc ? [P(s0, 0), P(s0, depth), P(s1, depth), P(s1, 0)] : [P(s1, 0), P(s1, depth), P(s0, depth), P(s0, 0)]; for (const v of cut) fcut.add(v); r.splice(i + 1, 0, ...cut); flights.push({ l, A, u, m, s0, s1, depth, n, tr, h: rise / n, gc, T, ramp, P }); fs.깃대어귀 = (fs.깃대어귀 || 0) + 1; break; } }
      fs.평평++; continue; }
    // 문이 마주 보는 필지 변: 문 바깥쪽(d.n)으로 가장 가까이 있고 문과 나란한 변
    let best = null; const PL = l.shaped ? l.fp.P : l.poly; // 땅 모양 바닥은 필지 둘레에서 찾는다
    for (let i = 0; i < PL.length; i++) {
      const A = PL[i], C = PL[(i + 1) % PL.length], L = Math.hypot(C[0] - A[0], C[1] - A[1]); if (L < 1) continue;
      const u = [(C[0] - A[0]) / L, (C[1] - A[1]) / L]; if (Math.abs(dot2(u, d.n)) > 0.08) continue;
      const m = dot2([-u[1], u[0]], d.n) < 0 ? [-u[1], u[0]] : [u[1], -u[0]], dist = dot2(sub2(mid, A), m), sc = dot2(sub2(mid, A), u); // m: 대지 안쪽
      if (dist < -0.05 || sc < 0 || sc > L) continue;
      if (!best || dist < best.dist) best = { A, u, m, L, dist, sc };
    }
    // 새 도시(2026-12-27): 네모 바닥의 앞 변이나 곧게 편 둘레는 진짜 땅 끝(fpoly)과 몇 cm에서 30cm까지 어긋나서, 아래의 「단에 홈을 판다」가 짝이 되는 변을 못 찾았다. 문 이백 곳(16구획)이 계단 없이 1~2m 벽 위에 있었다. 문이 바라보는 진짜 변에서 찾는다
    if (spec && spec.world) { const r = l.fpoly, sg = ringArea(r) > 0 ? 1 : -1; let b9 = null; for (let i = 0; i < r.length; i++) { const A = r[i], C = r[(i + 1) % r.length], L = Math.hypot(C[0] - A[0], C[1] - A[1]); if (L < 1.1 || (fcut.has(A) && fcut.has(C))) continue; const u = [(C[0] - A[0]) / L, (C[1] - A[1]) / L], m = [-u[1] * sg, u[0] * sg], k = -dot2(m, d.n); if (k < 0.7) continue; /* 땅 끝이 비스듬해도(45도까지) 그 변에 직각으로 오른다(2026-12-27: 18도로 끊어서 비뚠 땅의 맨션 현관이 2m 축대를 마주 봤다) */ const w = sub2(A, mid), t = dot2(w, m) / dot2(d.n, m); if (t < -0.05 || t > 30) continue; const h = [mid[0] + d.n[0] * t, mid[1] + d.n[1] * t], sc = dot2(sub2(h, A), u); if (sc < 0 || sc > L || (b9 && t >= b9.dist)) continue; b9 = { A, u, m, L, dist: t, sc, i, h }; } if (b9 && l.apron) { const P9 = l.gpoly || l.poly, h = b9.h; if (!P9.some((a, i) => { const q = P9[(i + 1) % P9.length], dx = q[0] - a[0], dy = q[1] - a[1], t = Math.max(0, Math.min(1, ((h[0] - a[0]) * dx + (h[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(h[0] - a[0] - dx * t, h[1] - a[1] - dy * t) < 0.03; })) { fs.앞마당 = (fs.앞마당 || 0) + 1; if (g1 && !l.gates) gateAll(l, d, mid, g1); continue; } } /* 앞마당(apron.js)을 떼어 낸 안쪽 변이면 앞은 이미 길 높이다 */ if (b9) { b9.sc = Math.max(0.3, Math.min(b9.L - 0.3, dot2(sub2(mid, b9.A), b9.u))); /* 문에서 그 변에 내린 수선의 발: 계단은 변에 직각으로 오르므로 그 위 끝이 문 앞에 온다 */ best = b9; }
      if (b9 && !l.flag) { const nb = p => (blk.get(l.bk)?.lots || []).some(o => o !== l && o.open !== 'lane' && o.kind !== 'bar' && pointInRing(p, o.gpoly || o.poly)); if (nb([b9.h[0] + d.n[0] * 0.5, b9.h[1] + d.n[1] * 0.5])) { best = roadEdge(l, d, mid, nb); if (!best) { fs.못놓음++; continue; } fs.길쪽으로 = (fs.길쪽으로 || 0) + 1; } } }
    if (!best) { fs.못놓음++; continue; }
    const gate = (a, b) => { if (g1) (l.gates ||= []).push([a, b].map(v => [best.A[0] + best.u[0] * v, best.A[1] + best.u[1] * v])); }; // 담(houseWalls)이 비울 어귀
    if (l.apron && l.apron.some(z => Math.abs(dot2(z.nn, best.m)) > 0.97 && Math.abs(dot2(sub2(best.A, z.a), z.nn)) < 0.35)) { fs.앞마당 = (fs.앞마당 || 0) + 1; if (g1 && !l.gates) gateAll(l, d, mid, g1); continue; } // 앞마당이 길 높이라 디딤돌은 건물 앞에 놓는다(apron.js)
    const { A, u, m, L } = best, S = p => dot2(sub2(p, A), u); let { dist } = best;
    let s0, s1;
    if (d.kind === 'house') { const c = best.sc, lo = Math.min(S(d.q0), S(d.q1)) + 0.1, hi = Math.max(S(d.q0), S(d.q1)) - 0.1; s0 = Math.max(lo, c - 0.6); s1 = Math.min(hi, c + 0.6); }
    else { s0 = Math.min(S(d.p0), S(d.p1)) - 0.15; s1 = Math.max(S(d.p0), S(d.p1)) + 0.15; }
    if (best.alt) { s0 = best.sc - 0.75; s1 = best.sc + 0.75; }
    if (best.i !== undefined) { const w = Math.min(s1 - s0, L - 0.3), c9 = Math.max(0.15 + w / 2, Math.min(L - 0.15 - w / 2, d.kind === 'house' ? best.sc : (s0 + s1) / 2)); s0 = c9 - w / 2; s1 = c9 + w / 2; } // 변 안으로 옮긴다
    s0 = Math.max(0.15, s0); s1 = Math.min(L - 0.15, s1); if (s1 - s0 < 0.6) { fs.못놓음++; continue; }
    if (best.i !== undefined && !best.alt) dist = Math.max(0, Math.min(...[s0, s1].map(v => { const p = [A[0] + u[0] * v, A[1] + u[1] * v]; return dot2(sub2(p, d.p0), d.n) / -dot2(m, d.n); }))); // 비스듬한 변에서 벽까지의 짧은 쪽
    const sf = stairFront(A, u); let onStair = 0; // 「계단길 문 앞」
    if (sf) { const bay = d.kind === 'house' && d.q0 ? [Math.max(0.15, Math.min(S(d.q0), S(d.q1)) + 0.1), Math.min(L - 0.15, Math.max(S(d.q0), S(d.q1)) - 0.1)] : [s0, s1], fit = fitLanding(sf, s0, s1, Math.min(bay[0], s0), Math.max(bay[1], s1)); if (fit) { s0 = fit[0]; s1 = fit[1]; onStair = 1; } else { onStair = 2; const w = Math.min(1.2, s1 - s0), sp = x => { let lo = 1e9, hi = -1e9; for (let k = 0; k <= 4; k++) { const h = treadH(sf.e, sf.toE(x + (w * k) / 4)); lo = Math.min(lo, h); hi = Math.max(hi, h); } return hi - lo; }; let bx = s0, bs = 1e9; for (const x of [(s0 + s1 - w) / 2, s0, s1 - w]) { const v = sp(x); if (v < bs - 1e-6) { bs = v; bx = x; } } s0 = bx; s1 = bx + w; } } // 참에 못 맞추면: 폭 1.2m로 줄여 디딤이 가장 덜 걸치는 자리(가운데·왼쪽 끝·오른쪽 끝 가운데)
    const P = (sv, dv) => [A[0] + u[0] * sv + m[0] * dv, A[1] + u[1] * sv + m[1] * dv], gc = onStair === 2 ? Math.max(treadH(sf.e, sf.toE(s0)), treadH(sf.e, sf.toE(s1)), treadH(sf.e, sf.toE((s0 + s1) / 2))) + CURB_H : outG(l, P((s0 + s1) / 2, 0), m), T = top(l), rise = T - gc;
    if (rise < 0.05) { fs.평평++; if (g1) { g1.done = true; gate(s0, s1); } continue; } // 5cm 미만은 문턱으로 본다
    const free = ['konbini', 'shop', 'office', 'low'].includes(d.kind), ramp = free && rise <= RISE + 1e-6 && rise * 8 <= dist + 0.02;
    let n = 1, tr = TREAD, depth;
    if (ramp) depth = Math.max(rise * 8, 0.3);
    else {
      n = Math.ceil(rise / (d.kind === 'house' ? RISE_H : RISE) - 1e-6); if (n < 2) { fs.한단++; if (g1) { g1.done = true; gate(s0, s1); } continue; }
      if ((n - 1) * tr > dist + 0.02) tr = dist / (n - 1); // 자리가 모자라면 디딤을 줄인다(26cm까지)
      let lim = 0.26; if (tr < lim && spec && spec.world) { const ho = d.kind === 'house', n2 = Math.ceil(rise / (ho ? 0.215 : 0.2) - 1e-6), t2 = Math.min(TREAD, dist / Math.max(1, n2 - 1)); lim = ho ? 0.21 : 0.24; if (n2 > 1 && t2 >= lim) { n = n2; tr = t2; } } /* 그래도 모자라면 가파르게(2026-12-27): 높은 축대 위 집의 문 앞. 건축기준법 시행령 23조의 바깥 한도는 집 단 23cm·디딤 15cm, 공동주택 20·24, 그 밖 22·21cm */
      if (tr < lim) { const f = best.i !== undefined && sideFlight(l, d, best, T, dist); if (!f) { fs.못놓음++; continue; } flights.push(f); fs.계단++; fs.옆계단 = (fs.옆계단 || 0) + 1; if (g1) (l.gates ||= []).push(f.sf); continue; }
      depth = (n - 1) * tr;
      if (g1 && g1.ds.length > 1 && dist - depth < 0.85 && dist >= 1.95 && best.i !== undefined) { const f = sideFlight(l, d, best, T, dist); if (f) { flights.push(f); fs.계단++; fs.옆계단 = (fs.옆계단 || 0) + 1; (l.gates ||= []).push(f.sf); g1.done = true; continue; } } // 마당이 얕으면 길가를 따라 오르고 뒤에 마당 길을 남긴다
    }
    // 단에 홈을 판다: 문이 마주한 변을 찾아 네 점을 끼운다
    const r = l.fpoly; let ok = false;
    for (let i = 0; i < r.length && !ok; i++) {
      const a = r[i], c = r[(i + 1) % r.length]; if (Math.abs(dot2(sub2(a, A), m)) > 1e-3 || Math.abs(dot2(sub2(c, A), m)) > 1e-3) continue;
      const sa = S(a), sc = S(c); if (Math.min(s0, s1) < Math.min(sa, sc) + 0.05 || Math.max(s0, s1) > Math.max(sa, sc) - 0.05) continue;
      const cut = sa < sc ? [P(s0, 0), P(s0, depth), P(s1, depth), P(s1, 0)] : [P(s1, 0), P(s1, depth), P(s0, depth), P(s0, 0)];
      for (const q of cut) fcut.add(q); r.splice(i + 1, 0, ...cut); ok = true;
    }
    if (!ok) { fs.못놓음++; continue; }
    if (g1) { gate(s0, s1); if (dist - depth >= 0.85) g1.done = true; } // 계단 위에 마당 길 85cm가 남아야 다른 문까지 이어진다
    flights.push({ l, A, u, m, s0, s1, depth, n, tr, h: rise / n, gc, T, ramp, P }); fs[ramp ? '경사로' : '계단']++; if (onStair) fs[onStair === 1 ? '계단길참' : '계단길디딤']++;
  }
  // 절·신사 문 앞 계단(2026-12-25): 길보다 높은 터는 담 사이의 문 앞을 파고 계단을 놓는다. 문은 계단 깊이만큼 안에 선다(lots/shaji.js가 S.stepD를 읽는다). 앞마당이 있는 변은 이미 길 높이라 뺀다
  if (spec && spec.world) for (const l of built.lots) { if (l.open !== 'site' || !l.use || (l.use.k !== 'temple' && l.use.k !== 'shrine')) continue;
    for (const g of gatesOf(c, l)) { g.S.stepD = 0; const e = g.e, A = e.p, u = e.t, m = [-e.n[0], -e.n[1]], s0 = g.t - g.hw, s1 = g.t + g.hw, P = (sv, dv) => [A[0] + u[0] * sv + m[0] * dv, A[1] + u[1] * sv + m[1] * dv], gc = Gp(P(g.t, 0), CURB_H), T = top(l), rise = T - gc, n = Math.ceil(rise / RISE - 1e-6); if (n < 2 || (l.apron && l.apron.some(z => Math.abs(dot2(z.nn, m)) > 0.97 && Math.abs(dot2(sub2(A, z.a), z.nn)) < 0.35))) continue; let tr = 0.32; if ((n - 1) * tr > g.room - 1) tr = (g.room - 1) / (n - 1); if (tr < 0.26) { fs.못놓음++; continue; } const depth = (n - 1) * tr, r = l.fpoly, S = p => dot2(sub2(p, A), u); let ok = false;
      for (let i = 0; i < r.length && !ok; i++) { const a = r[i], q = r[(i + 1) % r.length]; if (Math.abs(dot2(sub2(a, A), m)) > 0.05 || Math.abs(dot2(sub2(q, A), m)) > 0.05) continue; const sa = S(a), sc = S(q); if (s0 < Math.min(sa, sc) + 0.05 || s1 > Math.max(sa, sc) - 0.05) continue; const cut = sa < sc ? [P(s0, 0), P(s0, depth), P(s1, depth), P(s1, 0)] : [P(s1, 0), P(s1, depth), P(s0, depth), P(s0, 0)]; for (const v of cut) fcut.add(v); r.splice(i + 1, 0, ...cut); ok = true; }
      if (!ok) { fs.못놓음++; continue; } g.S.stepD = depth; flights.push({ l, A, u, m, s0, s1, depth, n, tr, h: rise / n, gc, T, ramp: false, P }); fs.계단++; } }
  // 학교 교문(2026-12-29): 마당이 길보다 높으면 문 뒤를 파서 비탈(9분의 1)로 오르고, 1.1m가 넘으면 계단. 길이 높으면 안으로 내려가는 비탈. 자리는 lots/school.js가 고른다. 전에는 길에서 50~90cm 뜬 문 앞을 축대 위 난간이 막고 있었다
  if (spec && spec.world) for (const l of built.lots) { if (l.open !== 'site' || !l.use || l.use.k !== 'school') continue; const g = gateOfSchool(c, l)?.gate; if (!g) continue; g.cut = 0; const e = g.e, A = e.p, u = e.t, m = [-e.n[0], -e.n[1]], s0 = g.t - 3.05, s1 = g.t + 3.05, P = (sv, dv) => [A[0] + u[0] * sv + m[0] * dv, A[1] + u[1] * sv + m[1] * dv], gc = Gp(P(g.t, 0), CURB_H), T = top(l), rise = T - gc, a9 = Math.abs(rise); if (a9 < 0.1) continue; const ramp = rise < 1.15 /* 길이 더 높으면(음수) 안으로 내려가는 비탈 */, n = ramp ? 1 : Math.ceil(rise / RISE - 1e-6), tr = ramp ? 0 : Math.max(0.27, Math.min(0.33, (g.room - 0.6) / (n - 1))), depth = ramp ? Math.max(0.8, Math.min(a9 * 9, g.room - 0.4)) : (n - 1) * tr, r = l.fpoly, sv9 = p => dot2(sub2(p, A), u); let ok = false; if (depth > g.room - 0.3) { fs.못놓음++; continue; }
    for (let i = 0; i < r.length && !ok; i++) { const a = r[i], q = r[(i + 1) % r.length]; if (Math.abs(dot2(sub2(a, A), m)) > 0.05 || Math.abs(dot2(sub2(q, A), m)) > 0.05) continue; const sa = sv9(a), sc = sv9(q); if (s0 < Math.min(sa, sc) + 0.05 || s1 > Math.max(sa, sc) - 0.05) continue; const cut = sa < sc ? [P(s0, 0), P(s0, depth), P(s1, depth), P(s1, 0)] : [P(s1, 0), P(s1, depth), P(s0, depth), P(s0, 0)]; for (const v of cut) fcut.add(v); r.splice(i + 1, 0, ...cut); ok = true; }
    if (!ok) { fs.못놓음++; continue; } g.cut = depth; flights.push({ l, A, u, m, s0, s1, depth, n, tr, h: rise / n, gc, T, ramp, P }); fs[ramp ? '경사로' : '계단']++; }
  // ── 「반지하 차고」(2026-12-13, 예오스: 단이 커진 자리의 마감). 자리는 lots.js가 잡는다(lot.garage). 단을 칸만큼 파내고 길 높이의 칸을 넣는다 ──
  // 칸 안 높이 2.05m, 그 위 판 20cm. 단이 그보다 낮으면 칸이 단 위로 솟는다(반지하). 셔터를 내린 칸은 30cm만 들어가 보인다. 수치와 색은 Claude가 정했다
  const garages = [], GH = 2.05, GS = 0.2;
  for (const l of built.lots) {
    const g = l.garage; if (!g) continue;
    const A = l.poly[0], u = l.t, m = [-l.n[0], -l.n[1]], s0 = g.u0 - l.u0, s1 = g.u1 - l.u0, P = (sv, dv) => [A[0] + u[0] * sv + m[0] * dv, A[1] + u[1] * sv + m[1] * dv], r = l.fpoly; let ok = false;
    for (let i = 0; i < r.length && !ok; i++) {
      const a = r[i], q = r[(i + 1) % r.length]; if (Math.abs(dot2(sub2(a, A), m)) > 1e-3 || Math.abs(dot2(sub2(q, A), m)) > 1e-3) continue;
      const sa = dot2(sub2(a, A), u), sc = dot2(sub2(q, A), u); if (s0 < Math.min(sa, sc) + 0.05 || s1 > Math.max(sa, sc) - 0.05) continue;
      const cut = sa < sc ? [P(s0, 0), P(s0, g.d), P(s1, g.d), P(s1, 0)] : [P(s1, 0), P(s1, g.d), P(s0, g.d), P(s0, 0)];
      for (const p of cut) gcut.add(p); r.splice(i + 1, 0, ...cut); ok = true;
    }
    if (!ok) { delete l.garage; continue; } // 문 앞 계단과 겹치면 두지 않는다
    const fl = g.fl + CURB_H + 0.01, T = top(l), roof = Math.max(T, fl + GH + GS);
    g.prot = roof - T > 0.05; garages.push({ l, A, u, m, s0, s1, d: g.d, fl, T, roof, open: g.open, prot: g.prot, P });
  }
  findMouths(c); bindAprons(c); // 「드나드는 자리」 경계석을 낮출 자리
  // ── 「필지 가」 깃대(2026-12-13, 예오스: 깃대는 땅으로만). 길 끝에서는 길 높이, 안쪽 끝에서는 깃대 필지의 단 높이인 비탈 바닥이다. 옆은 밑판까지 세로면 ──
  const poles = [];
  for (const l of built.lots) {
    if (!l.flag || !l.flag.pole) continue; // 같이 쓰는 깃대(선로 옆 필지)는 앞 필지가 그린다
    const [p0, p1, p2, p3] = l.flag.pole, T = top(l), len = l.flag.len, d = [-l.n[0], -l.n[1]]; // p0·p1 길 쪽, p2·p3 안쪽. d: 길에서 안쪽으로
    // 「급경사 주거」(4단계, 2026-12-13, 예오스: 좁은 계단 골목) 깃대가 1/8보다 가파르면 비탈 대신 계단이다: 단 높이 16cm 이하로 고르게 나눈다(디딤은 깃대 길이를 단 수로 나눈 만큼)
    const rise = T - Math.min(Gp(p0, CURB_H), Gp(p1, CURB_H)), n = rise / len > 0.125 ? Math.ceil(rise / RISE) : 0;
    const h = poleFn({ p0, d, len, T, n }, Gp);
    const po = { l, ring: [p0, p1, p2, p3], h, p0, d, t: l.t, len, w: l.flag.pw, n, T }; poles.push(po); blk.get(l.bk).poles.push(po);
  }
  for (const A of built.ankos) {
    const e = blk.get(A.bk);
    for (const sl of A.slots) { sl.gy = Gp(sl.at(sl.w / 2, 0)); if (sl.kind !== 'house' && sl.kind !== 'bar') e.slots.push(sl); }
    // 골목 바닥 띠: [시작점, 방향, 폭 방향, 길이, 시작·끝에서 땅보다 높은 만큼]. 보도 없는 길의 어귀에는 턱을 오르는 비탈이 붙는다
    e.strips.push({ A, o: A.spine[0], d: A.u, t: A.v, len: A.us1 - A.us0, h0: CURB_H, h1: CURB_H });
    for (const m of A.mouths) { e.strips.push({ A, o: m.o, d: m.d, t: m.t, len: m.D, h0: CURB_H, h1: CURB_H }); if (!m.walk) e.strips.push({ A, o: [m.o[0] - m.d[0] * 0.45, m.o[1] - m.d[1] * 0.45], d: m.d, t: m.t, len: 0.45, h0: 0.004, h1: CURB_H, ramp: true }); }
  }
  const sp = (st, s, a) => [st.o[0] + st.d[0] * s + st.t[0] * a, st.o[1] + st.d[1] * s + st.t[1] * a], sh = (st, s, a) => Gp(sp(st, s, a), st.h0 + ((st.h1 - st.h0) * s) / st.len);
  /** 세로면 하나: a→c의 오른쪽을 본다. 위는 hi(p), 아래는 lo(p). 높이 차가 8cm 미만이면 건너뛴다. both = 반대쪽 면도 */
  const face = (a, c, hi, lo, both = false) => {
    const ya = hi(a), yc = hi(c), la = lo(a) - 0.05, lc = lo(c) - 0.05; if (ya - la < 0.08 && yc - lc < 0.08) return;
    B.quad(W(a, la), W(c, lc), W(c, yc), W(a, ya), conc); if (both) B.quad(W(c, lc), W(a, la), W(a, ya), W(c, yc), conc);
  };
  /** 고리의 바깥 세로면 */
  const skirt = (ring, hi, lo) => { const ccw = ringArea(ring) > 0; for (let i = 0; i < ring.length; i++) { const a = ring[i], c = ring[(i + 1) % ring.length]; if (ccw) face(a, c, hi, lo); else face(c, a, hi, lo); } };
  // ── 「단 마감」(2026-12-13, 예오스: 단이 커진 자리에 옹벽 종류·기단·높은 담·반지하 차고를 입힌다. 묶음 경계의 큰 단은 계단이나 옹벽) ──
  // 단의 옆면은 변마다 밖(길·이웃 단·골목·밑판)이 얼마나 낮은지를 재서 마감을 고른다. 드러난 높이 = 그 변에서 가장 큰 차이.
  //   10cm 미만: 전과 같은 콘크리트 면(거의 안 보인다) / 45cm 미만: 기단(콘크리트 턱, 묶음 단은 갓돌) / 그 위: 옹벽.
  // 옹벽 재료는 묶음 단마다 하나(한 번에 닦은 택지처럼 보이게): 간지석(모로 쌓은 돌) · 콘크리트(거푸집 자국 + 물 빼는 구멍) · 오야석 · 콘크리트 블록.
  //   블록은 1.2m까지, 오야석은 2m까지만(그보다 높으면 콘크리트). 오래된 동네는 돌이 많고 새 동네는 콘크리트가 많다. 옹벽 위에는 갓돌을 올린다.
  // 묶음 경계: 필지끼리 맞닿아 있어 사이에 지나갈 틈이 없다 → 전부 옹벽이고, 위쪽 필지에 난간을 둔다(houseWalls). 비율·치수·색은 Claude가 정했다
  const eraW = (spec && spec.era) || (() => 0), cen2 = r => r.reduce((a, p) => [a[0] + p[0] / r.length, a[1] + p[1] / r.length], [0, 0]);
  const RW = { // [색들, 무늬(walls.js), 높이 한도, 물구멍]
    stone: [[lin('#807c74'), lin('#746f66'), lin('#8a877f')], 18, 9, true], rc: [[lin('#979893'), lin('#8d8e8a'), lin('#a09f99')], 13, 9, true],
    oya: [[lin('#b0aa95'), lin('#a59f8c'), lin('#b9b4a2')], 19, 2.0, false], cb: [[lin('#9c9a93'), lin('#8f8c85'), lin('#a8a39a')], 17, 1.2, false],
  };
  const RWP = [[['stone', 0.4], ['oya', 0.25], ['cb', 0.2], ['rc', 0.15]], [['rc', 0.45], ['cb', 0.25], ['stone', 0.2], ['oya', 0.1]]]; // 오래된 동네 / 그 밖
  const capC = lin('#aeaca4'), holeC = lin('#1d1e1f'), rws = { 기단: 0, 옹벽: 0, 옹벽m: 0, 재료: {}, 차고: 0, 차고열림: 0, 차고솟음: 0, 물구멍: 0 };
  const faceC = (a, c, hi, lo, col) => { const ya = hi(a), yc = hi(c), la = lo(a) - 0.05, lc = lo(c) - 0.05; if (ya - la < 0.08 && yc - lc < 0.08) return; B.quad(W(a, la), W(c, lc), W(c, yc), W(a, ya), col); };
  /** 그 자리의 바깥 높이(l 말고): 블록 밖은 길, 이웃 단, 골목가 칸, 골목 바닥, 그 밖은 밑판 */
  const outH = (e, l, p) => {
    if (!pointInRing(p, e.bl.ring)) return Gp(p, CURB_H);
    for (const o of e.lots) if (o !== l && pointInRing(p, o.gpoly || o.poly)) return topAt(o, p);
    for (const sl of e.slots) if (pointInRing(p, sl.poly)) return top(sl);
    for (const po of e.poles) if (pointInRing(p, po.ring)) return po.h(p);
    for (const st of e.strips) { const px = p[0] - st.o[0], py = p[1] - st.o[1], sv = px * st.d[0] + py * st.d[1], a = px * st.t[0] + py * st.t[1]; if (sv >= -0.05 && sv <= st.len + 0.05 && Math.abs(a) <= st.A.W / 2 + 0.05) return sh(st, Math.max(0, Math.min(st.len, sv)), a); }
    return e.low(p);
  };
  const matOf = l => { // 묶음 단(없으면 필지)마다 옹벽 재료 하나
    const r = mulberry32((l.tier !== undefined ? l.bk * 7919 + l.tier * 104729 + 17 : l.seed ^ 0x51c3) >>> 0), c0 = cen2(l.poly), list = RWP[eraW(c0[0], c0[1]) === 0 ? 0 : 1];
    let x = r(), k = list[0][0]; for (const [n, w] of list) { if ((x -= w) <= 0) { k = n; break; } }
    return { k, ci: Math.floor(r() * 3), v: 0.1 + r() * 0.8 };
  };
  /** 변 a→q에 경계석이 서 있나(옹벽이 바로 붙어 돌을 뺀 변은 아니다: c.walls) */
  const capG = new Map(), ck = p => Math.floor(p[0] / 6) + ',' + Math.floor(p[1] / 6); for (const k of c.caps || []) { const m = [(k[0][0] + k[1][0]) / 2, (k[0][1] + k[1][1]) / 2], q = ck(m); (capG.get(q) || capG.set(q, []).get(q)).push(k); }
  const capOn = (a, q) => { const m = [(a[0] + q[0]) / 2, (a[1] + q[1]) / 2]; if ((c.walls || []).some(w => { const d = [m[0] - w.a[0], m[1] - w.a[1]], t = d[0] * w.u[0] + d[1] * w.u[1]; return Math.abs(d[0] * w.u[1] - d[1] * w.u[0]) < 0.06 && t > -0.05 && t < w.L + 0.05; })) return false; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const k of capG.get((Math.floor(m[0] / 6) + i) + ',' + (Math.floor(m[1] / 6) + j)) || []) { const x = k[1][0] - k[0][0], y = k[1][1] - k[0][1], l2 = x * x + y * y; if (l2 < 1e-6) continue; const t = ((m[0] - k[0][0]) * x + (m[1] - k[0][1]) * y) / l2; if (t > -0.02 && t < 1.02 && Math.hypot(m[0] - k[0][0] - x * t, m[1] - k[0][1] - y * t) < 0.04) return true; } return false; };
  /** 필지 단의 옆면: 변마다 드러난 높이를 재고 마감을 입힌다. l.rw = 드러난 변들(houseWalls가 담과 난간을 올린다) */
  /** 기운 사도의 바닥: 4m쯤마다 잘라 땅을 따라가고, 바깥이 낮은 변에는 옆면 */
  const laneFloor = (e, l, at) => { const P = l.fpoly; if (P.length < 3) return; l.rw = []; let b = [0, P[0], P[1]]; for (const p of P) for (const q of P) { const k = Math.hypot(p[0] - q[0], p[1] - q[1]); if (k > b[0]) b = [k, p, q]; } const [L, p0, q0] = b, u = [(q0[0] - p0[0]) / (L || 1), (q0[1] - p0[1]) / (L || 1)], n = Math.max(1, Math.round(L / 4)); let Q = [P]; for (let k = 1; k < n; k++) Q = Q.flatMap(z => split(z, [p0[0] + (u[0] * L * k) / n, p0[1] + (u[1] * L * k) / n], [-u[1], u[0]])); if (l.grand) parkFloor(F, l.fpoly, l.grand, l.hg); else { l.laneQ = Q.filter(z => Math.abs(ringArea(z)) > 0.02); const L4 = l.laneQ.map(r => ({ r, h: l.slopeH })); if (l.apron) meet(L4, aprons.filter(o => o.l === l).flatMap(o => (o.parts || [o.ring]).map(r => ({ r })))); /* 앞마당 조각과 꼭짓점을 맞춘다(lots/apron.js, 2026-12-29) */ const A4 = attrOf(l); for (const q of L4) F.polyH(q.r, l.slopeH, A4); }
    const cw = ringArea(P) > 0 ? 1 : -1; for (let i = 0; i < P.length; i++) { const a = P[i], q = P[(i + 1) % P.length], m = Math.hypot(q[0] - a[0], q[1] - a[1]); if (m < 0.1) continue; const N = Math.max(1, Math.round(m / 2)), nn = [((q[1] - a[1]) / m) * cw, (-(q[0] - a[0]) / m) * cw], pt = (k, o = 0) => [a[0] + ((q[0] - a[0]) * k) / N + nn[0] * o, a[1] + ((q[1] - a[1]) * k) / N + nn[1] * o]; for (let k = 0; k < N; k++) { const A9 = pt(k), Z9 = pt(k + 1), oa = outH(e, l, pt(k + 0.04, 0.15)), oz = outH(e, l, pt(k + 0.96, 0.15)); if ((l.open === 'lane' || (l.open !== 'farm' && !l.grand)) && !cutE(l, a, q) && Math.max(l.slopeH(A9) - oa, l.slopeH(Z9) - oz) > (l.open === 'lane' ? 0.75 : 1)) (l.lrail ||= []).push([A9, Z9, nn]); /* 떨어지는 가장자리: houseWalls가 난간을 세운다. 기운 빈터·주차장은 1m부터(2026-12-27) */ face(A9, Z9, l.slopeH, p => Math.min(l.slopeH(p), (p === A9 ? oa : oz)) - (l.pln || l.grand ? 0.4 : 0), true); /* 밑끝도 토막의 두 끝에서 잰다(2026-12-27: 가운데 한 값이라 가파른 길가에서 톱니처럼 어긋났다) */ } } void at; };
  /** 앞마당·차고를 떼어 내느라 새로 생긴 변인가. 앞마당(lots/apron.js)은 남은 바닥의 꼭짓점을 다 표시해서, 원래 필지 둘레에 있는 변은 표시가 있어도 잘린 변이 아니다(2026-12-25: 앞마당이 하나라도 있는 필지는 나머지 변의 축대가 다 빠져서 1.3m 높은 절이 떠 있었다) */
  const cutE = (l, a, q) => { if (!gcut.has(a) || !gcut.has(q)) return false; if (l.garage) return true; const m = [(a[0] + q[0]) / 2, (a[1] + q[1]) / 2], P = l.gpoly || l.poly; for (let i = 0; i < P.length; i++) { const p0 = P[i], p1 = P[(i + 1) % P.length], x = p1[0] - p0[0], y = p1[1] - p0[1], l2 = x * x + y * y; if (l2 < 1e-6) continue; const t = ((m[0] - p0[0]) * x + (m[1] - p0[1]) * y) / l2; if (t > -0.01 && t < 1.01 && Math.hypot(m[0] - p0[0] - x * t, m[1] - p0[1] - y * t) < 0.03) return false; } return true; };
  /** 옹벽 한 변에 땅 밑 층의 창을 낸다: 건물이 3.2m 안에 붙어 서 있고 앞이 1.2m 넘게 트인 칸만. 층 높이 2.9m, 창 폭 1.7m, 칸 3.4m는 Claude가 정했다 */
  const underFloors = (e, l, { a, u, n, L, T }) => {
    const mine9 = c.built.bs.filter(b => b.lot === l).map(b => b.ring), others = c.built.bs.filter(b => b.lot && b.lot !== l && b.lot.bk === l.bk).map(b => b.ring), FH9 = 2.9, N = Math.floor((L - 0.6) / 3.4); if (!mine9.length || N < 1) return false; let put = 0; const s0 = (L - N * 3.4) / 2, deep = (p, R) => R.some(r => pointInRing(p, r));
    for (let i = 0; i < N; i++) { const t = s0 + (i + 0.5) * 3.4, at9 = (x, d) => [a[0] + u[0] * x + n[0] * d, a[1] + u[1] * x + n[1] * d]; if (![0.8, 2, 3.2].some(d => deep(at9(t, -d), mine9)) || [0.5, 1.2].some(d => deep(at9(t, d), others))) continue; const o = Math.max(outH(e, l, at9(t - 0.9, 0.3)), outH(e, l, at9(t + 0.9, 0.3)));
      for (let y1 = T - 0.55; y1 - 1.25 > o + 0.75; y1 -= FH9) { const y0 = y1 - 1.25, c0 = at9(t, 0.015), bar = (x, w, z0, z1) => B.obox(at9(t + x, 0.03), u, w, 0.04, z0, z1, winC); { const h9 = Math.abs(Math.sin(((l.seed >>> 0) % 8191) * 12.9898 + i * 78.233 + Math.round(y1 * 3) * 37.719) * 43758.5453) % 1, st9 = Math.floor(h9 * 997) % 16; B.aux = h9 < 0.45 ? ((h9 * 31) % 1 < 0.15 ? 0.982 : 0.001) + (290 * 16 + st9 + 0.5) * 1e-6 : 3 + h9 * 0.98; } /* 방의 불빛 값(buildings/windows.js). 2026-12-28: 현관 유리 값을 써서 저녁에 다른 창의 다섯 배로 타고 있었다 */ B.obox(c0, u, 0.85, 0.015, y0, y1, winG); B.aux = 0; bar(0, 0.9, y0 - 0.05, y0); bar(0, 0.9, y1, y1 + 0.05); for (const x of [-0.875, 0, 0.875]) bar(x, 0.022, y0, y1); put++; }
    }
    if (put) for (let y = T - FH9; y > T - 12; y -= FH9) { let run = null; const m = Math.max(1, Math.round(L / 2)); for (let k = 0; k <= m; k++) { const t = (L * k) / m, ok = k < m && y > outH(e, l, [a[0] + u[0] * (t + L / m / 2) + n[0] * 0.3, a[1] + u[1] * (t + L / m / 2) + n[1] * 0.3]) + 0.4; if (ok && run === null) run = t; if (!ok && run !== null) { const x = (run + t) / 2; B.obox([a[0] + u[0] * x + n[0] * 0.02, a[1] + u[1] * x + n[1] * 0.02], u, (t - run) / 2, 0.035, y - 0.09, y + 0.09, capC); run = null; } } } // 층 띠
    if (put) { rws.땅밑층창 = (rws.땅밑층창 || 0) + put; if (!l.unf || put > l.unf.n) l.unf = { n: put, p: [a[0] + u[0] * L / 2, a[1] + u[1] * L / 2], nn: n, h: T - outH(e, l, [a[0] + u[0] * L / 2 + n[0] * 0.3, a[1] + u[1] * L / 2 + n[1] * 0.3]) }; } return put > 0;
  };
  const winC = lin('#b9bdbd'), winG = lin('#5b6872');
  const retain = (e, l, at0) => {
    // 옆면의 밑은 밑판과 길 가운데 낮은 쪽까지(2026-12-26: 밑판이 길보다 높은 비탈에서 학교 축대 밑이 길가를 따라 까맣게 떠 있었다)
    const at = spec && spec.world && !ter.flat ? p => Math.min(at0(p), Gp(p) - 0.05) : at0;
    const T = top(l), mat = matOf(l); l.rw = [];
    // 앞마당을 떼고 남은 바닥이 여러 조각이면 조각마다 두른다(2026-12-25, 예오스: 벽을 그리다 만 건가? 공중에 떴네?): 가장 큰 조각(fpoly)만 둘러서 모퉁이의 작은 조각은 윗면만 떠 있었다
    for (const ring of [l.fpoly, ...aprons.filter(o => !o.z && o.l === l && Math.abs(ringArea(o.ring)) > 0.05).map(o => o.ring)]) { const ccw = ringArea(ring) > 0; for (let i = 0; i < ring.length; i++) {
      let a = ring[i], q = ring[(i + 1) % ring.length]; if (!ccw) [a, q] = [q, a];
      if (c.caps && spec && spec.world && !cutE(l, a, q) && capOn(a, q)) { const L9 = Math.hypot(q[0] - a[0], q[1] - a[1]) || 1, n9 = [(-(q[1] - a[1]) / L9) * 0.03, ((q[0] - a[0]) / L9) * 0.03]; a = [a[0] + n9[0], a[1] + n9[1]]; q = [q[0] + n9[0], q[1] + n9[1]]; } // 경계석이 선 변: 옆면을 3cm 물려 돌과 겹치지 않게(2026-12-24)
      if (cutE(l, a, q)) continue; // 차고 칸의 변은 차고가 그린다
      const L = Math.hypot(q[0] - a[0], q[1] - a[1]); if (L < 0.02) continue;
      if (fcut.has(a) && fcut.has(q)) { B.aux = 13.37; faceC(a, q, () => T, at, conc); continue; } // 문 앞 계단의 옆면
      const u = [(q[0] - a[0]) / L, (q[1] - a[1]) / L], n = [u[1], -u[0]], ns = Math.max(1, Math.ceil(L / 2)), hs = []; let ex = -1e9, lo = 1e9;
      for (let k = 0; k < ns; k++) { const t = ((k + 0.5) * L) / ns, p = [a[0] + u[0] * t, a[1] + u[1] * t], o = outH(e, l, [p[0] + n[0] * 0.3, p[1] + n[1] * 0.3]); hs.push([p, o]); ex = Math.max(ex, T - o); lo = Math.min(lo, T - o); }
      if (ex < 0.45) { // 기단: 콘크리트 턱. 묶음 단의 20cm 넘는 턱에는 갓돌을 올린다
        B.aux = 13.37; faceC(a, q, () => T, at, conc); B.aux = 0; if (ex >= 0.1) rws.기단++;
        if (ex >= 0.2 && l.tier !== undefined && !c.far) B.obox([(a[0] + q[0]) / 2 - n[0] * 0.06, (a[1] + q[1]) / 2 - n[1] * 0.06], u, L / 2, 0.06, T - 0.03, T + 0.03, capC);
        if (lo < -0.3) l.rw.push({ a, q, u, n, L, ex, lo }); continue;
      }
      let k = mat.k; if (ex > RW[k][2]) k = k === 'cb' && ex <= RW.oya[2] && mat.v < 0.5 ? 'oya' : 'rc';
      const [cols, kind, , weep] = RW[k];
      l.wallM = { aux: kind + mat.v, col: cols[mat.ci], cap: capC }; /* 앞마당 비탈의 옆면(lots/apron.js)도 같은 벽으로 이어진다 */ B.aux = kind + mat.v; { const k9 = at === at0 ? 1 : Math.max(1, Math.round(L / 8)), m9 = k => (k === k9 ? q : [a[0] + u[0] * ((L * k) / k9), a[1] + u[1] * ((L * k) / k9)]); for (let k = 0; k < k9; k++) faceC(m9(k), m9(k + 1), () => T, at, cols[mat.ci]); } B.aux = 0;
      l.rw.push({ a, q, u, n, L, ex, lo }); rws.옹벽++; rws.옹벽m += L; rws.재료[k] = (rws.재료[k] || 0) + 1;
      if (c.far) continue; // 먼 구획: 면만
      const mc = [(a[0] + q[0]) / 2 - n[0] * 0.06, (a[1] + q[1]) / 2 - n[1] * 0.06]; B.obox(mc, u, L / 2, 0.06, T - 0.03, T + 0.04, capC); // 갓돌
      // 비탈의 맨션(2026-12-26): 맨션이 바로 뒤에 선 3.6m 넘는 옹벽은 맨 콘크리트가 아니라 땅 밑 층(地下室マンション)의 벽이다. 창과 층 띠를 낸다. 요코하마 조례는 땅과 만나는 높이가 3m 넘게 다르면 비탈 맨션으로 본다(조사/2026-12-26_비탈_맨션.md)
      const under = spec && spec.world && l.type === 'mansion' && !l.open && k === 'rc' && ex > 3.6 && underFloors(e, l, { a, u, n, L, T });
      if (weep && !under) for (const [p, o] of hs) { // 물 빼는 구멍: 2m쯤마다, 바깥 땅에서 35cm 위. 2.2m 넘는 벽은 한 줄 더
        if (T - o < 0.8) continue;
        for (const y of T - o > 2.2 ? [o + 0.35, o + 1.6] : [o + 0.35]) { const p0 = [p[0] + n[0] * 0.012 - u[0] * 0.04, p[1] + n[1] * 0.012 - u[1] * 0.04], p1 = [p[0] + n[0] * 0.012 + u[0] * 0.04, p[1] + n[1] * 0.012 + u[1] * 0.04]; B.quad(W(p0, y), W(p1, y), W(p1, y + 0.08), W(p0, y + 0.08), holeC); rws.물구멍++; }
      }
    } }
  };
  /** 새 도시(2026-12-23): 어느 필지도 안 닿는 자투리(모퉁이·틈)는 밑판이 낮으면 구덩이가 된다. 1.5m 칸으로 땅 높이까지 메운다. 필지·골목에 걸친 칸은 그 바닥 밑으로 들어간다 */
  const leftover = (e, at) => {
    const hit = (r, x, y) => { let k = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) k = !k; return k; }, bb = r => r.reduce((b, p) => [Math.min(b[0], p[0]), Math.max(b[1], p[0]), Math.min(b[2], p[1]), Math.max(b[3], p[1])], [1e9, -1e9, 1e9, -1e9]);
    const L = [...e.lots.map(l => [l.fpoly, p => topAt(l, p)]), ...e.slots.map(l => [l.poly, () => top(l)]), ...e.poles.map(l => [l.ring, l.h]), ...aprons.filter(o => o.bk === e.bl.i).map(o => [o.ring, o.h]), ...flights.filter(f => f.l.bk === e.bl.i).map(f => [[f.P(f.s0, -0.05), f.P(f.s1, -0.05), f.P(f.s1, f.depth), f.P(f.s0, f.depth)], () => Math.min(f.gc, f.T)]), ...garages.filter(g => g.l.bk === e.bl.i).map(g => [[g.P(g.s0, -0.05), g.P(g.s1, -0.05), g.P(g.s1, g.d), g.P(g.s0, g.d)], () => g.fl])] /* 계단과 차고로 파낸 자리는 빈 땅이 아니다(2026-12-27: 계단 위에 흙무더기 같은 판이 솟았다) */.map(q => [...q, bb(q[0])]), ring = e.bl.ring, R = bb(ring), G = 1.5, x0 = Math.floor(R[0] / G), x1 = Math.ceil(R[1] / G), y0 = Math.floor(R[2] / G), y1 = Math.ceil(R[3] / G), V = new Map();
    const v = (i, j) => { const k = i * 100003 + j; let o = V.get(k); if (o) return o; const p = [i * G, j * G], g = Gp(p, CURB_H) - 0.02; let z = g, free = hit(ring, p[0], p[1]); if (!free) z = g; else { for (const [r, h, b] of L) if (p[0] >= b[0] && p[0] <= b[1] && p[1] >= b[2] && p[1] <= b[3] && hit(r, p[0], p[1])) { z = Math.min(z, h(p) - 0.05); free = false; } for (const st of e.strips) { const q = [p[0] - st.o[0], p[1] - st.o[1]], a = q[0] * st.d[0] + q[1] * st.d[1], o2 = q[0] * st.t[0] + q[1] * st.t[1]; if (a > -0.5 && a < st.len + 0.5 && Math.abs(o2) < st.A.W / 2 + 0.1) { z = Math.min(z, sh(st, a, o2) - 0.05); free = false; } } } V.set(k, (o = { p, z, free, in: hit(ring, p[0], p[1]), deep: g - at(p) > 0.3 })); return o; };
    const q = o => [...o.p, o.z, [5, 0, 0, 0], [0, 0, 0, e.bl.i]]; for (let i = x0; i < x1; i++) for (let j = y0; j < y1; j++) { const a = v(i, j), b = v(i + 1, j), c2 = v(i + 1, j + 1), d = v(i, j + 1); if ((a.free && a.deep) || (b.free && b.deep) || (c2.free && c2.deep) || (d.free && d.deep)) { rws.메운칸 = (rws.메운칸 || 0) + 1; const O = [a, b, c2, d]; if (O.every(o => o.in)) { F.quad(q(a), q(b), q(c2), q(d)); continue; }
      const zAt = p => { const s = p[0] / G - i, t = p[1] / G - j; return a.z * (1 - s) * (1 - t) + b.z * s * (1 - t) + c2.z * s * t + d.z * (1 - s) * t; }; // 블록 끝에 걸친 칸은 블록 모양대로 자른다(2026-12-24: 칸이 통째로 나가 길 위에 세모 바닥이 얹혔다)
      for (const P of convexCut(ring, O.map(o => o.p))[0]) F.polyH(P, zAt, () => [[5, 0, 0, 0], [0, 0, 0, e.bl.i]]); } }
  };
  /** 새 도시: 길(다리로 오르는 비탈 따위)보다 안쪽 땅이 0.8m 넘게 낮은 길가에 난간 */
  const drop = e => { const hit = (r, x, y) => { let k = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) k = !k; return k; }, R = e.bl.ring, cw = ringArea(R) > 0 ? 1 : -1;
    for (let i = 0; i < R.length; i++) { const a = R[i], b = R[(i + 1) % R.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.3) continue; const n = Math.max(1, Math.round(l / 4)), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], nn = [-u[1] * cw, u[0] * cw];
      for (let k = 0; k < n; k++) { const p = [a[0] + u[0] * (l * k) / n, a[1] + u[1] * (l * k) / n], q = [a[0] + u[0] * (l * (k + 1)) / n, a[1] + u[1] * (l * (k + 1)) / n], m = [(p[0] + q[0]) / 2 + nn[0] * 0.7, (p[1] + q[1]) / 2 + nn[1] * 0.7], zp = Gp(p, CURB_H), zq = Gp(q, CURB_H); if (e.strips.some(st => { const d = [m[0] - st.o[0], m[1] - st.o[1]], s = d[0] * st.d[0] + d[1] * st.d[1], o = d[0] * st.t[0] + d[1] * st.t[1]; return s > -2 && s < st.len + 2 && Math.abs(o) < st.A.W / 2 + 0.6; })) continue; const l2 = e.lots.find(l3 => hit(l3.fpoly, m[0], m[1])), z = l2 ? topAt(l2, m) : Gp(m, CURB_H); if (e.poles.some(po => hit(po.ring, m[0], m[1])) || (zp + zq) / 2 - z < 0.8) continue; let S9 = [[0, 1]]; const L9 = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, d9 = [(q[0] - p[0]) / L9, (q[1] - p[1]) / L9]; for (const f of flights) if (f.l.bk === e.bl.i && f.l.use && f.l.use.k === 'school') { const T9 = [f.s0, f.s1].map(v => { const z9 = f.P(v, 0), x = z9[0] - p[0], y = z9[1] - p[1]; return [(x * d9[0] + y * d9[1]) / L9, Math.abs(x * d9[1] - y * d9[0])]; }); if (Math.max(T9[0][1], T9[1][1]) > 0.7) continue; const t0 = Math.min(T9[0][0], T9[1][0]) - 0.1 / L9, t1 = Math.max(T9[0][0], T9[1][0]) + 0.1 / L9; S9 = S9.flatMap(([x, y]) => (t1 <= x || t0 >= y ? [[x, y]] : [[x, t0], [t1, y]].filter(v => (v[1] - v[0]) * L9 > 0.4))); } /* 교문 앞은 비운다 */ for (const [x, y] of S9) (c.roadRails ||= []).push([[p[0] + (q[0] - p[0]) * x, p[1] + (q[1] - p[1]) * x], [p[0] + (q[0] - p[0]) * y, p[1] + (q[1] - p[1]) * y], zp + (zq - zp) * x, zp + (zq - zp) * y, -cw]); /* 세우는 것은 집 담을 놓은 뒤(houseWalls 끝의 roadRails) */ rws.길가난간 = (rws.길가난간 || 0) + 1; } } };
  B.aux = 13.37; // 블록 담과 같은 무늬
  /** 필지 바닥의 재료(fx/floor.js에 넘기는 값) */
  // 월극 주차장(2026-12-24, 예오스: 주차장인데 주차선이 없나): 여섯에 넷은 아스팔트에 흰 줄, 나머지는 자갈에 줄(로프는 lots/anko.js). 비율은 Claude가 정했다
  const attrOf = l => { const e = blk.get(l.bk);
      // 「빈 땅」(2026-12-13 밤) 바닥: 빈터는 자갈(12)이나 맨흙(14), 월극 주차장은 자갈(12, 줄 없음), 코인파킹은 아스팔트(10)나 자갈(13)에 흰 줄. 풀 바닥(11)은 뺐다
      //   흰 줄을 긋게 필지 좌표(sA = 앞 변을 따라, 뒤집은 배치는 뒤집어서, aC = 깊이)와 폭·깊이, 배치(lay × 64 + 칸 줄 수)를 넘긴다(fx/floor.js). 자갈·흙 고르기는 Claude가 정했다(반반, 코인파킹은 아스팔트 55%)
      const ofl = !l.open ? 0 : l.shopBit ? 10 /* 가게 거리의 남는 자투리: 콘크리트 바닥(lots/stalls.js가 채운다) */ : l.open === 'coin' ? ((l.openRoll?.[3] ?? 0.3) < 0.55 ? 10 : 13) : l.open === 'monthly' ? (l.kind === 'rect' && paved(l) ? 10 : 12) : l.open === 'lane' ? 6 : l.open === 'site' ? 8 : l.open === 'farm' && l.kind === 'rect' ? 20 : ((l.openRoll?.[3] ?? (((l.seed >>> 0) % 100) / 100)) < 0.5 ? 12 : 14);
      if ((l.bare > BARE.steep && l.open === 'vacant') || (l.open === 'yard' && spec && spec.world && Math.abs(ringArea(l.fpoly || l.poly)) > 60)) return () => [[5, 999, 999, 0], [0, 3, 64, 1 + ((l.seed >>> 0) % 89)]]; // 건물 없는 뒤뜰: 자갈 섞인 흙에 풀(2026-12-25)
      const lay = l.park ? (l.park.lay === 'front' && l.park.rows > 1 ? 4 : { front: 1, side: 2, both: 3 }[l.park.lay]) * 64 + l.park.n : 0, w0 = l.u1 - l.u0;
      const sch = l.open === 'site' && l.use && l.use.k === 'school' ? planSchool(l) : null; if (sch && sch.ok) { const T = sch.track; return p => [[21, p[0] * sch.u[0] + p[1] * sch.u[1] - (T ? T.c[0] : 0), p[0] * sch.v[0] + p[1] * sch.v[1] - (T ? T.c[1] : 0), 99], [T ? T.s : 0, T ? T.r : -1, 4, e.bl.i + 40]]; } // 학교 운동장(lots/school.js): 달리기 길의 가운데에서 잰 자리
      if (l.open === 'site' && l.use && l.use.k === 'estate' && planEstate(l).ok) return () => [[17, 0, 0, 99], [0, 0, 0, e.bl.i + 40]]; // 단지: 잔디
      if (l.open === 'site' && l.use && ((l.use.k === 'temple' && planTemple(l).ok) || (l.use.k === 'shrine' && planShrine(l).ok))) return () => [[l.use.k === 'temple' ? 12 : 14, 0, 0, 99], [0, 0, 0, e.bl.i + 40]]; // 절: 자갈, 신사: 다진 흙
      if (l.open === 'site' && l.use && FAC[l.use.k] && planFacility(l).ok) return () => [[5, 0, 0, 0], [0, 0, 0, e.bl.i + 40]]; // 동네 시설: 콘크리트 바닥
      if (l.open === 'site' && l.use && l.use.k === 'obs') { const O = planTall(l); return p => { const d = [p[0] - l.use.x, p[1] - l.use.y]; return [[1, d[0] * O.u[0] + d[1] * O.u[1] + 200, d[1] * O.u[0] - d[0] * O.u[1] + 200, 0], [400, 20, 0, e.bl.i + 1]]; }; } // 전망대: 역 앞과 같은 벽돌빛 블록
      if (l.open === 'site' && l.use && TALL[l.use.k]) return () => [[l.use.k === 'pylon' ? 12 : 5, 0, 0, l.use.k === 'pylon' ? 99 : 0], [0, 0, 0, e.bl.i + 40]]; // 송전 철탑: 자갈, 전망대: 포장
      if (l.open === 'site' && l.use && ['mart', 'gms', 'dept'].includes(l.use.k) && planMarket(l).ok) return () => [[l.use.k === 'dept' ? 5 : 6, 0, 0, l.use.k === 'dept' ? 0 : 99], [l.use.k === 'dept' ? 0 : 3, 0, 0, e.bl.i + 40]]; // 마트: 아스팔트 마당(주차장), 백화점: 콘크리트
      if (l.open === 'site' && l.use && ['hospital', 'clinic', 'ward', 'police', 'library', 'old'].includes(l.use.k) && planCivic(l).ok) return () => [[5, 0, 0, 0], [0, 0, 0, e.bl.i + 40]]; // 병원·관청: 콘크리트 마당
      const open = !l.open ? null : l.kind === 'rect' ? p => { const q = sub2(p, l.poly[0]), u = dot2(q, l.t); return [[ofl, l.park?.mir ? w0 - u : u, -dot2(q, l.n), 99], [w0, l.D, lay, e.bl.i + 40]]; } : () => [[ofl, 0, 0, 99], [ofl === 6 ? 3 : 0, 0, 0, e.bl.i + 40]]; // 사도(lane)는 길과 같은 아스팔트(2026-12-24. 전에는 흙·자갈이었다)
      // 「대지 바닥」(2026-12-23) 건물이 선 네모 필지: 필지 좌표(앞 변을 따라, 깊이)와 앞 공지의 깊이, 바탕(1 집: 앞은 콘크리트·옆과 뒤는 흙, 2 가게·빌딩: 앞은 타일, 3 가게·빌딩: 콘크리트), 타일 크기·빛깔 번호. 비율은 Claude가 정했다
      const hs = l.type === 'house' || l.kind === 'bar', gr = (l.seed >>> 0) % 997, fd = frontD.get(l), left9 = spec && spec.world && l.kind === 'rect' && l.gpoly && Math.abs(ringArea(l.gpoly)) - w0 * l.D > 60 ? 64 * Math.max(1, Math.round(l.D)) + 16384 * restKind(l) : 0 /* 네모 밖에 60㎡ 넘게 남은 땅이 있으면 그 밖은 흙과 풀(fx/floor.js) */, yard = !l.open && l.kind === 'rect' && !l.old ? p => { const q = sub2(p, l.poly[0]); return [[5, dot2(q, l.t), -dot2(q, l.n), w0], [hs ? (l.sb || 0.5) + 0.4 : fd ?? (l.sb || 0.5) + 1.2 /* 앞 타일은 건물 앞벽에서 끝난다(2026-12-24. 전에는 1.2m 더 들어가 건물 사이에서 일자로 끊겼다) */, hs ? 1 : gr % 100 < 62 ? 2 : 3, (hs ? 0 : gr % 12) + left9, 1 + (gr % 89)]]; } : null;
      const bit = l.kind === 'poly' && l.open === 'monthly' && Math.abs(ringArea(l.fpoly)) < 90; // 차를 댈 수 없는 자투리(90㎡ 밑, Claude)는 자갈 주차장이 아니라 콘크리트
      return (!bit && open) || yard || (() => [[5, 0, 0, 0], [0, 0, 0, e.bl.i]]); };
  /** 역 건물 터의 밑판은 광장 둘레 길에 맞춘다(2026-12-26): 뒤쪽 선로 밑의 비탈까지 넣어 맞추면 역 건물 앞이 기울었다 */
  const stnFront = bl => { const p = bl.land === 'station' && spec && spec.world && (spec.world.squares || []).find(q => { const [u, v] = q.uv([bl.ring.reduce((t, z) => t + z[0], 0) / bl.ring.length, bl.ring.reduce((t, z) => t + z[1], 0) / bl.ring.length]); return Math.abs(u) < q.hw && v > q.o - 6 && v < q.near; }); if (!p) return null; const L = [p.us[0] + 6, 0, p.us[1] - 6].map(u => [p.x + p.u[0] * u + p.n[0] * (p.near - 4), p.y + p.u[1] * u + p.n[1] * (p.near - 4)]); return L.flatMap(q => { const h = Gp(q, CURB_H); return [[q[0], q[1], h], [q[0] - p.n[0] * 12, q[1] - p.n[1] * 12, h]]; }); };
  /** 선로 사이의 역 통로(roads/station.js passage)가 땅속을 지나는 데: 그 네모 안의 땅을 통로 바닥 밑으로 내린다 */
  let PASS = null; const passes = () => (PASS ||= (spec.rails || []).flatMap(r => (r.sta || []).filter(q => q.hall && q.hall.link && q.hall.s > r.pts[0][3] && q.hall.s < r.pts[r.pts.length - 1][3]).map(q => { const R = passRect(q.hall, r.half, axis(r.pts)), [d0, d1] = R.d, [o0, o1] = R.o, C4 = [R.P(d0 - 0.2, o0), R.P(d1 + 0.2, o0), R.P(d1 + 0.2, o1), R.P(d0 - 0.2, o1)]; return { ring: ringArea(C4) < 0 ? C4.reverse() : C4, y: hallFloor(r, q.hall, G) - 0.12 }; })).concat((spec.yards || []).flatMap(r => (r.sta || []).filter(q => q.hall).map(q => { /* 넓은 승강장 밑의 홀(2026-12-29)은 네모 통째로 */ const { at, side } = axis(r.pts), h = q.hall, H = r.half + 0.3, C4 = [[-0.2, H], [h.L + 0.2, H], [h.L + 0.2, -H], [-0.2, -H]].map(([d, o]) => { const m = at(h.s + h.sg * d), n = side(m); return [m.p[0] + n[0] * o, m.p[1] + n[1] * o]; }); return { ring: ringArea(C4) < 0 ? C4.reverse() : C4, y: hallFloor(r, h, G) - 0.12 }; }))));
  /** 토막에서 통로가 지나는 데를 뺀 것(2026-12-27: 철도 땅의 가장자리 턱이 통로 안 머리 높이를 가로질렀다) */
  const offPass = (p, q) => { let L = [[0, 1]]; for (const { ring: R } of passes()) { let t0 = 0, t1 = 1; for (let i = 0; i < R.length && t0 < t1; i++) { const a = R[i], b = R[(i + 1) % R.length], n = [a[1] - b[1], b[0] - a[0]], d0 = (p[0] - a[0]) * n[0] + (p[1] - a[1]) * n[1], d1 = (q[0] - a[0]) * n[0] + (q[1] - a[1]) * n[1]; if (d0 < 0 && d1 < 0) t0 = 1; else if (d0 < 0) t0 = Math.max(t0, d0 / (d0 - d1)); else if (d1 < 0) t1 = Math.min(t1, d0 / (d0 - d1)); } if (t0 < t1) L = L.flatMap(([a, b]) => [[a, Math.min(b, t0)], [Math.max(a, t1), b]].filter(v => v[1] - v[0] > 1e-3)); } const P = t => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; return L.map(([a, b]) => [P(a), P(b)]); };
  const holed9 = (ring, at) => { let L = [[ring, at]]; for (const p of passes()) { const X = p.ring.map(v => v[0]), Y = p.ring.map(v => v[1]), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y); L = L.flatMap(([P, f]) => { if (Math.min(...P.map(v => v[0])) > x1 || Math.max(...P.map(v => v[0])) < x0 || Math.min(...P.map(v => v[1])) > y1 || Math.max(...P.map(v => v[1])) < y0) return [[P, f]]; const [I, O] = convexCut(P, p.ring); return [...O.map(q => [q, f]), ...I.map(q => [q, v => Math.min(f(v), p.y)])]; }); } return L; };
  /** 판이 땅보다 솟는 변만 4m마다 점을 더한 고리(판을 땅에 맞춰 누를 자리. groundfn.js lowFn k = 3) */
  const fine = (r, L) => r.flatMap((a, i) => { const b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(l / 4); if (n < 2) return [a]; const P = Array.from({ length: n }, (_, k) => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]); return [...P, b].some(p => L.a * p[0] + L.b * p[1] + L.c > G(p[0], p[1]) + CURB_H - 0.02) ? P : [a]; });
  for (const e of blk.values()) {
    // 「강」(2단계 3-1, 2026-12-14): 강 블록(강변 길과 다리로 둘러싸인 면)의 밑판은 물 면이다. 높이는 강마다 하나(spec.water. 평평하다)이고 블록 둘레(강변 길 끝·다리 옆)에서 물 면까지는 다른 블록처럼 세로면(호안)이 선다.
    //   물의 그림·둔치·다리의 모양은 4단계에서 만든다. 지금은 블록 밑판과 같은 바닥이다
    const water = e.bl.land === 'water', ring = e.bl.ring, pl = water ? { a: 0, b: 0, c: spec.world ? 0 : typeof spec.water === 'function' ? spec.water(ring) : spec.water ?? -2.5 } : fitPlane(stnFront(e.bl) || ring.map(p => [p[0], p[1], Gp(p, CURB_H)])), cz = e.bl.band && spec && spec.rails ? p => cutDepth(railZAt(spec.rails, p)) : null, wf = water && spec.world && typeof spec.water === 'function' ? p => spec.water([p]) : null, at = lowFn((pl.k = wf ? 1 : cz ? 2 : spec && spec.world && !e.bl.land ? 3 : 0, pl), { water: wf, rails: spec && spec.rails, G }), raw9 = p => (pl.k === 3 ? pl.a * p[0] + pl.b * p[1] + pl.c : at(p)) /* 그려지는 판은 둘레 꼭짓점 사이를 잇는 세모라 안쪽에서는 at보다 높아질 수 있다. 눌러 맞추기 전의 판으로 잰다(2026-12-27: 사도의 산 쪽 가장자리로 판이 비집고 나왔다) */; let ex = 0; // 「묶음 4」(2026-12-20) 깎은 선로: 선로 띠 블록의 밑판은 선로 바닥까지 내려간다(cz = 깎은 깊이. 옹벽·바닥 자갈·다리는 roads/rail.js)
    for (const l of e.lots) for (const p of l.fpoly) ex = Math.max(ex, at(p) - topAt(l, p));
    for (const l of e.lots) if (l.slopeH) for (let i = 0, P = l.fpoly; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3); for (let k = 0; k < n; k++) { const p = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]; ex = Math.max(ex, (l.ax ? raw9(p) : at(p)) - l.slopeH(p)); } } // 땅을 따라 기운 사도는 꼭짓점 사이에서도 밑판이 비집고 나오지 않게(2026-12-26)
    for (const l of e.lots) if (l.grand) { const g = l.hg; for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) { const x = g.x0 + i * g.st, y = g.y0 + j * g.st, h = g.h[j * g.nx + i]; ex = Math.max(ex, pl.a * x + pl.b * y + pl.c - (l.grand.inPond(x, y, 6) ? g.zp - 0.45 : h - 0.12)); } } // 큰 공원: 안쪽 눈금마다. 못 밑까지 내린다
    for (const f of flights) if (f.l.bk === e.bl.i) for (const sv of [f.s0, f.s1]) { const p = f.P(sv, 0); ex = Math.max(ex, at(p) - Gp(p, CURB_H) + 0.05); }
    for (const f of flights) if (f.side && f.l.bk === e.bl.i) for (const sv of [f.s0, f.s1]) for (let k = 0; k < f.n; k++) { const p = f.P(sv, k * f.tr); ex = Math.max(ex, raw9(p) - f.gc - k * f.h + 0.05); } // 길가를 따라 오르는 계단: 안쪽 땅이 디딤을 덮지 않게
    for (const g of garages) if (g.l.bk === e.bl.i) for (const sv of [g.s0, g.s1]) for (const dv of [0, g.d]) { const p = g.P(sv, dv); ex = Math.max(ex, at(p) - Math.min(g.fl, Gp(g.P(sv, 0), CURB_H)) + 0.08); }
    const apr = aprons.filter(o => o.bk === e.bl.i); for (const o of apr) for (const p of o.ring) ex = Math.max(ex, at(p) - o.h(p) + 0.05);
    for (const sl of e.slots) for (const p of sl.poly) ex = Math.max(ex, at(p) - top(sl));
    for (const po of e.poles) for (const p of po.ring) ex = Math.max(ex, at(p) - po.h(p) + 0.05);
    for (const st of e.strips) { const H = st.A.W / 2; for (let k = 0, n = Math.max(1, Math.ceil(st.len / 3)); k <= n; k++) for (const a of [-H, H]) ex = Math.max(ex, at(sp(st, (st.len * k) / n, a)) - sh(st, (st.len * k) / n, a)); }
    pl.c -= ex + 0.03; e.low = at; e.lowD = pl; e.drop = ex;
    if (water && spec && spec.world) { const cells = riverBlock({ F, B, bl: e.bl, w: spec.world, low: at, far: c.far, face, segs: c.segs, road: p => Gp(p, CURB_H), blocks: N.blocks, ways: N.segs }); if (!c.far) { terraceGoods(c, e.bl, cells, p => Gp(p, CURB_H)); if (cells.length) { const v = []; for (const q of cells) for (const p of q.poly) v.push(p[0], p[1], q.z(p)); e.bank = { n: cells.map(q => q.poly.length), v }; } for (const [a, q] of cells.fence || []) segs.push([a, q, [-1e9, 1e9]]); } } else { // 새 도시의 강가(lots/river.js)
    if (!(spec && spec.world && (e.bl.land === 'station' || e.bl.land === 'plaza'))) /* 역 터·광장의 바닥은 lots/square.js */ for (const [P9, h9] of e.bl.land === 'railway' ? holed9(ring, at) : [[pl.k === 3 ? fine(ring, pl) : ring, at]]) F.polyH(P9, h9, e.bl.band || e.bl.land === 'railway' ? () => [[15, 0, e.bl.band ? 0 : 1 /* 선로에 둘러싸인 철도 땅: 풀 난 자갈 */, 99], [0, 0, 0, e.bl.i + 40]] : () => [[5, 0, 0, 0], [0, 0, 0, e.bl.i]]); // 「선로 겉모습」 선로 띠 블록의 밑판은 선로 자갈(floor 15)
    // 블록 둘레(보도·길 끝)에서 밑판까지: 4m쯤마다 나눠 땅을 따라간다. 안쪽을 본다. 어귀(사도·주차장)에서는 낮춘 경계석을 따라 내린다(2026-12-27: 어귀마다 돌 뒤로 6cm 턱이 솟아 있었다)
    const ms9 = (c.mouths || []).filter(m => m.bk === e.bl.i);
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], c = ring[(i + 1) % ring.length], n = ter.flat ? 1 : Math.max(1, Math.round(Math.hypot(c[0] - a[0], c[1] - a[1]) / 4));
      for (let k = 0; k < n; k++) { let p = [a[0] + ((c[0] - a[0]) * k) / n, a[1] + ((c[1] - a[1]) * k) / n], q = [a[0] + ((c[0] - a[0]) * (k + 1)) / n, a[1] + ((c[1] - a[1]) * (k + 1)) / n]; if (cz && cz([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]) < -0.3) continue; /* 깎은 선로의 옆은 옹벽(rail.js)이 서고, 다리 밑은 뚫려 있다 */ const wi9 = spec && spec.world && !e.bl.land; if (wi9) { const l9 = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, n9 = [(-(c[1] - a[1]) / l9) * 0.04, ((c[0] - a[0]) / l9) * 0.04]; p = [p[0] + n9[0], p[1] + n9[1]]; q = [q[0] + n9[0], q[1] + n9[1]]; } /* 새 도시: 경계석 앞면과 같은 자리라 겹쳐 깜빡였다(2026-12-24, 예오스: 경계석 z파이팅 계속 생기네). 4cm 안으로, 4cm 낮게 */ for (const [p9, q9] of e.bl.land === 'railway' ? offPass(p, q) : [[p, q]]) { if (!wi9 || !ms9.length) { face(p9, q9, wi9 ? r => Gp(r, CURB_H) - 0.04 : r => Gp(r, CURB_H), at, !(spec && spec.world) || !!e.bl.land); continue; } const T9 = mouthCuts(ms9, p9, q9), on9 = t => [p9[0] + (q9[0] - p9[0]) * t, p9[1] + (q9[1] - p9[1]) * t]; for (let z = 0; z + 1 < T9.length; z++) face(on9(T9[z]), on9(T9[z + 1]), r => Gp(r, mouthH(ms9, r)) - 0.04, at, false); } }
    }
    }
    for (const l of e.lots) { if (l.slopeH) { laneFloor(e, l, at); continue; } F.poly(l.fpoly, top(l), attrOf(l)); retain(e, l, at); }
    B.aux = 13.37;
    for (const po of e.poles) { // 깃대 바닥(골목 바닥과 같은 재질)과 옆면
      const [p0, p1, p2, p3] = po.ring, v = (p, sv, a) => [p[0], p[1], po.h(p), [7, sv, a, 99], [po.w, 0, 0, e.bl.i + 40]];
      if (!po.n) F.quad(v(p0, 0, 0), v(p1, 0, po.w), v(p2, po.len, po.w), v(p3, po.len, 0));
      else for (let k = 0; k < po.n; k++) { // 계단 깃대: 디딤(바닥)과 챌면(콘크리트)
        const q = (p, t) => [p[0] + po.d[0] * po.len * t, p[1] + po.d[1] * po.len * t], t0 = k / po.n, t1 = (k + 1) / po.n, tm = (t0 + t1) / 2, a0 = q(p0, t0), b0 = q(p1, t0), a1 = q(p0, t1), b1 = q(p1, t1), ya = po.h(q(p0, tm)), yb = po.h(q(p1, tm));
        F.quad([...a0, ya, [7, po.len * t0, 0, 99], [po.w, 0, 0, e.bl.i + 40]], [...b0, yb, [7, po.len * t0, po.w, 99], [po.w, 0, 0, e.bl.i + 40]], [...b1, yb, [7, po.len * t1, po.w, 99], [po.w, 0, 0, e.bl.i + 40]], [...a1, ya, [7, po.len * t1, 0, 99], [po.w, 0, 0, e.bl.i + 40]]);
        const la = k ? po.h(q(p0, tm - 1 / po.n)) : Gp(a0, CURB_H), lb = k ? po.h(q(p1, tm - 1 / po.n)) : Gp(b0, CURB_H); B.quad(W(a0, la), W(b0, lb), W(b0, yb), W(a0, ya), conc);
      }
      skirt(po.ring, po.h, at);
    }
    for (const sl of e.slots) skirt(sl.poly, () => top(sl), at);
    if (spec && spec.world && !water && !e.bl.land && !c.far) { leftover(e, at); drop(e); }
    yield 'terrace';
  }
  B.aux = 0; drawAprons(c, attrOf);
  yield 'terrace';
  // 계단과 경사로: 디딤·경사면은 바닥(젖은 바닥 재질, 대지와 같은 종류), 챌면은 콘크리트. 옆면은 단의 옆면(skirt)이 된다
  const stoneStep = lin('#a3a39d');
  for (const f of flights) {
    const sd = [[5, 0, 0, 0], [0, 0, 0, f.l.bk]], v = (sv, dv, y) => [...f.P(sv, dv), y, ...sd];
    if (f.ramp) { F.quad(v(f.s0, 0, Gp(f.P(f.s0, 0), CURB_H)), v(f.s1, 0, Gp(f.P(f.s1, 0), CURB_H)), v(f.s1, f.depth, f.T), v(f.s0, f.depth, f.T)); continue; }
    for (let k = 0; k < f.n - 1; k++) {
      const y = f.gc + (k + 1) * f.h, d0 = k * f.tr, d1 = (k + 1) * f.tr;
      F.quad(v(f.s0, d0, y), v(f.s1, d0, y), v(f.s1, d1, y), v(f.s0, d1, y));
      face(f.P(f.s0, d0), f.P(f.s1, d0), () => y, k ? () => y - f.h : f.side ? p => outG(f.l, p, [-f.side.n[0], -f.side.n[1]]) - 0.03 : p => outG(f.l, p, f.m) - 0.03, true);
      if (k) B.quad(W(f.P(f.s0, d0), y), W(f.P(f.s1, d0), y), W(f.P(f.s1, d0 + 0.03), y + 0.012), W(f.P(f.s0, d0 + 0.03), y + 0.012), stoneStep); // 디딤 끝의 띠(미끄럼 막이처럼 보이게)
    }
    if (f.side) { const { g, n } = f.side, col = lin('#8f9a98'), e = v9 => f.P(0, v9), nk = f.n - 1; // 옆 계단: 길 쪽 옆면과 난간
      for (let k = 0; k < nk; k++) { const y = f.gc + (k + 1) * f.h, p = e(k * f.tr), q = e((k + 1) * f.tr); face(...(g > 0 ? [p, q] : [q, p]), () => y, z => outG(f.l, z, [-n[0], -n[1]]) - 0.03, true); }
      const m = Math.max(1, Math.round(f.depth / 1.3)), I = v9 => { const p = e(v9); return [p[0] - n[0] * 0.05, p[1] - n[1] * 0.05]; }, Y = v9 => f.gc + f.h * (1 + v9 / f.tr); for (let k = 0; k <= m; k++) { const p = I((f.depth * k) / m), y = Math.min(f.T, Y((f.depth * k) / m)); for (const w of [f.m, n]) B.quad(W([p[0] - w[0] * 0.02, p[1] - w[1] * 0.02], y - f.h), W([p[0] + w[0] * 0.02, p[1] + w[1] * 0.02], y - f.h), W([p[0] + w[0] * 0.02, p[1] + w[1] * 0.02], y + 0.85), W([p[0] - w[0] * 0.02, p[1] - w[1] * 0.02], y + 0.85), col); }
      for (const h of [0.42, 0.82]) { const p = I(0), q = I(f.depth), y0 = Y(0) + h, y1 = f.T + h; B.quad(W(p, y0), W(q, y1), W(q, y1 + 0.04), W(p, y0 + 0.04), col); } segs.push([I(0.6), I(f.depth)]); } }
  // 차고 칸: 문틀 위 벽, 안쪽 세 벽·천장·바닥(열린 칸) 또는 셔터(닫힌 칸), 지붕(단이 낮으면 단 위로 솟은 상자)
  const gWall = lin('#90918d'), gIn = lin('#6b6c69'), gCeil = lin('#4c4d4c'), gFloor = lin('#6f706d'), shut = [lin('#a9aba8'), lin('#b9b4a4'), lin('#7f8a86'), lin('#8a8f96')];
  /** 세로 네모: a→q, y0~y1. dir(2D) 쪽을 본다 */
  const vq = (a, q, y0, y1, col, dir) => { const rx = q[1] - a[1], ry = -(q[0] - a[0]); if (rx * dir[0] + ry * dir[1] < 0) [a, q] = [q, a]; B.quad(W(a, y0), W(q, y0), W(q, y1), W(a, y1), col); };
  for (const g of garages) {
    const { P, s0, s1, d, fl, T, roof, u, m, l } = g, out = [-m[0], -m[1]], nu = [-u[0], -u[1]], sd = [[5, 0, 0, 0], [0, 0, 0, l.bk]], rr = mulberry32((l.seed ^ 0x2d61) >>> 0), dIn = g.open ? d - 0.2 : 0.3, y1 = fl + GH;
    B.aux = 13.6;
    vq(P(s0, 0), P(s1, 0), y1, roof, gWall, out); // 문틀 위
    for (const sv of [s0, s1]) vq(P(sv, 0), P(sv + (sv === s0 ? 0.2 : -0.2), 0), Math.min(fl, Gp(P(sv, 0), CURB_H)) - 0.05, y1, gWall, out); // 문설주(20cm)
    faceC(...(ringArea([P(s0, 0), P(s1, 0), P(s1, 1)]) > 0 ? [P(s0, 0), P(s1, 0)] : [P(s1, 0), P(s0, 0)]), () => fl, p => Gp(p, CURB_H), gWall); // 바닥 앞 턱(길이 기운 만큼)
    if (g.prot) { vq(P(s0, 0), P(s0, d), T - 0.02, roof, gWall, nu); vq(P(s1, 0), P(s1, d), T - 0.02, roof, gWall, u); vq(P(s0, d), P(s1, d), T - 0.02, roof, gWall, m); } // 단 위로 솟은 상자의 바깥 벽
    B.aux = g.open ? 13.6 : 0;
    const i0 = s0 + 0.2, i1 = s1 - 0.2, wc = g.open ? gIn : gWall;
    vq(P(i0, 0), P(i0, dIn), fl - 0.02, y1, wc, u); vq(P(i1, 0), P(i1, dIn), fl - 0.02, y1, wc, nu); // 안쪽 옆벽
    B.aux = 0;
    B.quad(W(P(i0, 0), y1), W(P(i0, dIn), y1), W(P(i1, dIn), y1), W(P(i1, 0), y1), gCeil); // 천장(재질이 양면)
    B.quadUp(W(P(i0, 0), fl), W(P(i1, 0), fl), W(P(i1, dIn), fl), W(P(i0, dIn), fl), gFloor);
    if (g.open) { B.aux = 13.6; vq(P(i0, dIn), P(i1, dIn), fl - 0.02, y1, gIn, out); B.aux = 0; rws.차고열림++; }
    else { B.aux = 20.3 + rr() * 0.4; vq(P(i0, dIn), P(i1, dIn), fl + 0.06, y1, shut[Math.floor(rr() * shut.length)], out); B.aux = 0; vq(P(i0, dIn - 0.01), P(i1, dIn - 0.01), fl, fl + 0.06, gCeil, out); segs.push([P(s0, 0.15), P(s1, 0.15)]); }
    F.quad([...P(s0, 0), roof, ...sd], [...P(s1, 0), roof, ...sd], [...P(s1, d), roof, ...sd], [...P(s0, d), roof, ...sd]); // 지붕: 단과 같은 높이면 단이 이어지고, 솟았으면 상자 위
    rws.차고++; if (g.prot) rws.차고솟음++;
  }
  Object.assign(c, { blk, sp, sh, face, conc, pipe, top, flights, sub2, dot2, fs, outH, garages, rws }); // 여기의 poles(깃대 땅)는 넘기지 않는다: 전봇대 목록(c.poles)을 덮어써서 가로수가 전봇대에 붙어 섰다(2026-12-28, 둘러보다 찾음)
}

const segD9 = (p, a, b) => { const x = b[0] - a[0], y = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (x * x + y * y || 1))); return Math.hypot(p[0] - a[0] - x * t, p[1] - a[1] - y * t); };
/** 집 담: 오래된 동네 주택의 낮은 블록담. 「단 마감」(2026-12-13) 단이 높은 집의 담과 옹벽 위 난간 */
export function houseWalls(c) {
  const { built, B, segs, spec, Gp } = c, FAR9 = !!(c.far && spec.world), XL9 = FAR9 ? null : c.lace; // 담의 세로살을 그리는 살 묶음(buildings/kit/lace.js). 먼 구획에는 없다

  // ── 집 담(2026-12-11, 예오스: 오래된 동네의 주택에만, 낮게. 집 불빛이 담 위로 보이게) ──
  // 길에 면한 필지 경계(앞 변, 모퉁이는 옆길 변도)를 따라 블록담을 두고, 현관 앞(rules.js houseEntry의 현관 공간 폭)만 비운다.
  // 옆 경계는 길에서 건물 앞면 조금 뒤까지만 돌린다. 모양·높이·비율·색은 Claude가 정했다:
  // 담을 두는 집 85%. ㉠ 블록만 1.0~1.2m(60%) ㉡ 블록 0.6m 위에 세로살 펜스, 합쳐 1.15m(40%). 블록 39×19cm 줄눈(walls.js 17), 두께 12cm, 위에 갓돌.
  // 「단 마감」(2026-12-13, 예오스: 높은 담). Claude가 정했다:
  //   ① 앞 단차가 50cm 이상인 집은 동네·확률과 상관없이 앞 담을 둔다(옹벽 위의 담: 길에서 보면 옹벽 + 담이 한 벽으로 높다).
  //   ② 길이 단보다 30cm 넘게 높은 변(모퉁이 집의 옆길 위쪽)은 담을 그만큼 더 올린다.
  //   ③ 옆·뒤가 60cm 넘게 낮은 변(옹벽 위)에는 난간: 블록 한 켜(20cm) 위에 기둥과 가로대 셋, 합쳐 1.1m. 솟은 차고 자리는 비운다.
  const WL9 = []; /* 선 담들: [끝, 끝, 윗면 높이] */ const eraW = spec.era || (() => 0), hasB = new Set(built.bs.filter(b => !b.st.shop && !b.st.konbini).map(b => b.lot)), hw = { 담: 0, 담m: 0, 높은담: 0, 난간: 0, 난간m: 0 }; // 1층에 가게를 낸 집은 뺀다
  const blockC = [lin('#9c9a93'), lin('#8f8c85'), lin('#a8a39a')], capC = lin('#b0aea6'), fenceC = [lin('#3e4446'), lin('#6c6a63'), lin('#d9d8d2')];
  const FL9 = new Map(); for (const f of c.flights || []) (FL9.get(f.l) || FL9.set(f.l, []).get(f.l)).push([f.P(f.s0, 0), f.P(f.s1, 0)]);
  for (const l of built.lots) {
    if (l.type !== 'house' || l.kind === 'bar' || !hasB.has(l) || (l.walk && !spec.world)) continue; // 새 도시는 인도 있는 길가의 집에도 담이 선다(2026-12-29)
    const c0 = l.poly.reduce((a, p) => [a[0] + p[0] / l.poly.length, a[1] + p[1] / l.poly.length], [0, 0]);
    const raised = l.gy - (l.glo ?? l.gy) >= 0.5, rw = l.rw || [], r = mulberry32(l.seed ^ 0x3a17);
    const front = !l.flag && (l.sb ?? 0) >= 0.45 && ((eraW(c0[0], c0[1]) === 0 && r() <= 0.85) || raised); // 앞 담을 두나. 「필지 가」 깃대 필지는 앞이 길이 아니라 앞집 뒤라서 두지 않는다(깃대 어귀를 막는다)
    // 새 도시(2026-12-24, 예오스: 담이 끊겨 / 무엇을 위한 담인가): 네모가 아니라 실제 땅 끝(gpoly)의 길 쪽 변을 따라 선다. 전에는 안쪽 네모를 따라 서서 땅 끝에 뜻 모를 띠가 남고 이웃과의 담과 안 이어졌다
    const GP = spec.world && l.kind === 'rect' && l.gpoly && !l.garage && c.rimAt ? l.gpoly : null, BR9 = GP ? c.blk.get(l.bk).bl.ring : null, ge = GP ? GP.map((a, i) => [a, GP[(i + 1) % GP.length]]).filter(([a, b]) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.5) return false; const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; return c.rimAt.at(m) !== null && !pointInRing([m[0] + (b[1] - a[1]) / L * 0.25, m[1] - (b[0] - a[0]) / L * 0.25], ringArea(GP) > 0 ? BR9 : []); }) : [], wd = GP && ringArea(GP) > 0 && ge.length > 0;
    // 담이 서는 길가 변만 뺀다(2026-12-27: 사도 쪽 변은 담도 난간도 없이 2.5m 벽 위에 열려 있었다)
    const rails = l.kind === 'rect' ? rw.filter(x => x.ex >= 0.6 && !(wd ? ge : frontEdges(l)).some(([A, C]) => Math.abs((x.a[0] - A[0]) * (C[1] - A[1]) - (x.a[1] - A[1]) * (C[0] - A[0])) < 0.02 && Math.abs((x.q[0] - A[0]) * (C[1] - A[1]) - (x.q[1] - A[1]) * (C[0] - A[0])) < 0.02)) : [];
    if (!front && !rails.length) continue;
    const fence = r() < 0.4, H0 = fence ? 0.6 : 1.0 + Math.floor(r() * 2) * 0.2, col = pick(r, blockC), fcol = pick(r, fenceC), T = 0.06, y0 = CURB_H - 0.02 - (l.apron ? 0.6 : 0) /* 앞마당이 낮은 데서 담 밑이 뜨지 않게 */; let H = H0, top = fence ? 1.15 : H;
    B.dy = l.gy;
    const run = (a, c) => { // a→c 한 토막(대지 안쪽으로 6cm 들인 선)
      const dx = c[0] - a[0], dy = c[1] - a[1], L = Math.hypot(dx, dy); if (L < 0.2) return; const u = [dx / L, dy / L], m = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2];
      B.aux = 17.5; B.obox(m, u, L / 2, T, y0, CURB_H + H, col, capC); B.aux = 0;
      B.obox(m, u, L / 2 + 0.01, T + 0.02, CURB_H + H, CURB_H + H + 0.045, capC);
      if (fence) {
        const y1 = CURB_H + H + 0.045, y2 = CURB_H + top, n = Math.max(1, Math.round(L / 0.11));
        B.obox(m, u, L / 2, 0.018, y2 - 0.035, y2, fcol); B.obox(m, u, L / 2, 0.015, y1 + 0.04, y1 + 0.07, fcol);
        // 세로살(11cm마다 폭 1.8cm): 살 그림 한 장(buildings/kit/lace.js). 살의 자리는 전과 같다(2026-12-29: 살마다 판 한 장이라 구획 하나에 8천 면이 넘었다). 먼 구획에는 안 세운다: 70m부터 안 그리던 것이다
        const at9 = t => [m[0] + u[0] * t, m[1] + u[1] * t]; if (XL9) { const X = XL9, p9 = (L - 0.06) / n / 0.115, t0 = L / 2 - 0.021, dy9 = X.dy, fn9 = X.fn; X.dy = l.gy; X.fn = null; X._q(at9(-t0), at9(t0), y1, y2 - 0.035, -0.009 / p9, 0, (2 * t0 - 0.009) / p9, y2 - 0.035 - y1, 2.2, fcol); X.dy = dy9; X.fn = fn9; }
        else if (!FAR9) for (let k = 0; k <= n; k++) { const t = -L / 2 + 0.03 + ((L - 0.06) * k) / n; B.quad(W(at9(t - 0.009), y1), W(at9(t + 0.009), y1), W(at9(t + 0.009), y2 - 0.035), W(at9(t - 0.009), y2 - 0.035), fcol); }
      }
      segs.push([a, c]); WL9.push([a, c, l.gy + CURB_H + top]); hw.담m += L;
    };
    const post = (p, u = [1, 0]) => { /* 담과 나란히 선다(2026-12-27: 늘 동서로 놓여서 비스듬한 길의 대문 기둥이 담과 틀어졌다) */ B.aux = 17.5; B.obox(p, u, 0.13, 0.13, y0, CURB_H + top + 0.12, col, capC); B.aux = 0; B.obox(p, u, 0.15, 0.15, CURB_H + top + 0.12, CURB_H + top + 0.17, capC); };
    // 문(현관 공간)이 이 변에 닿는 구간: 그만큼 비운다
    const drs = built.doors.filter(d => d.lot === l && d.kind === 'house' && d.q0);
    const fe = wd ? ge : frontEdges(l), ins = 0.06 + T, gar = l.garage && l.garage.prot ? [l.garage.u0 - l.u0 - 0.05, l.garage.u1 - l.u0 + 0.05] : null;
    /** 난간 한 토막(③): 블록 한 켜 + 기둥 + 가로대 셋 */
    const rail = (a, c) => {
      const dx = c[0] - a[0], dy = c[1] - a[1], L = Math.hypot(dx, dy); if (L < 0.6) return; const u = [dx / L, dy / L], m = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2], yb = CURB_H + 0.2, yt = CURB_H + 1.1, n = Math.max(1, Math.round(L / 1.8));
      B.aux = 17.5; B.obox(m, u, L / 2, 0.05, y0, yb, col, capC); B.aux = 0;
      const at = (t, o = 0) => [m[0] + u[0] * t - u[1] * o, m[1] + u[1] * t + u[0] * o]; // 기둥과 가로대는 판(재질이 양면): 기둥은 판 둘을 엇갈려 세운다
      for (let k = 0; k <= n; k++) { const t = -L / 2 + 0.03 + ((L - 0.06) * k) / n; B.quad(W(at(t - 0.02), yb), W(at(t + 0.02), yb), W(at(t + 0.02), yt), W(at(t - 0.02), yt), fcol); B.quad(W(at(t, -0.02), yb), W(at(t, 0.02), yb), W(at(t, 0.02), yt), W(at(t, -0.02), yt), fcol); }
      for (const y of [yb + 0.12, (yb + yt) / 2, yt - 0.04]) B.quad(W(at(-L / 2), y), W(at(L / 2), y), W(at(L / 2), y + 0.03), W(at(-L / 2), y + 0.03), fcol);
      segs.push([a, c]); hw.난간m += L;
    };
    for (const x of rails) { // 옹벽 위 난간: 변에서 12cm 들이고 양끝도 그만큼 줄인다
      const a = [x.a[0] + x.u[0] * ins - x.n[0] * ins, x.a[1] + x.u[1] * ins - x.n[1] * ins], q = [x.q[0] - x.u[0] * ins - x.n[0] * ins, x.q[1] - x.u[1] * ins - x.n[1] * ins];
      if (gar && l.kind === 'rect') { // 솟은 차고가 닿는 옆 변은 차고 뒤부터
        const sv = p => (p[0] - l.poly[0][0]) * l.t[0] + (p[1] - l.poly[0][1]) * l.t[1], dv = p => -((p[0] - l.poly[0][0]) * l.n[0] + (p[1] - l.poly[0][1]) * l.n[1]), near = p => sv(p) > gar[0] - 0.4 && sv(p) < gar[1] + 0.4;
        if (near(a) && near(q) && Math.abs(sv(a) - sv(q)) < 0.3) { const d0 = l.garage.d + 0.15, lo = dv(a) < dv(q) ? a : q, hi = lo === a ? q : a; if (dv(hi) - d0 < 0.6) continue; const k = (d0 - dv(lo)) / (dv(hi) - dv(lo)); if (k > 0) { lo[0] += (hi[0] - lo[0]) * k; lo[1] += (hi[1] - lo[1]) * k; } }
      }
      const Lr = Math.hypot(q[0] - a[0], q[1] - a[1]) || 1, ur = [(q[0] - a[0]) / Lr, (q[1] - a[1]) / Lr], cr = []; for (const p of c.lotCars?.get(l) || []) { const t = (p[0] - a[0]) * ur[0] + (p[1] - a[1]) * ur[1], o = Math.abs((p[0] - a[0]) * -ur[1] + (p[1] - a[1]) * ur[0]); if (Math.abs(p[2][0] * ur[0] + p[2][1] * ur[1]) > 0.98 && o < 4 && t > -p[3] && t < Lr + p[3]) cr.push([t - p[3], t + p[3]]); } // 차 드나드는 자리는 난간도 비운다
      for (const [p, q9] of [...(l.gates || []), ...(FL9.get(l) || [])]) { const tv = z => (z[0] - a[0]) * ur[0] + (z[1] - a[1]) * ur[1], ov = z => Math.abs((z[0] - a[0]) * -ur[1] + (z[1] - a[1]) * ur[0]), t0 = Math.min(tv(p), tv(q9)), t1 = Math.max(tv(p), tv(q9)); if (Math.max(ov(p), ov(q9)) < 0.5 && t1 > 0.3 && t0 < Lr - 0.3) cr.push([Math.max(0, t0 - 0.05), Math.min(Lr, t1 + 0.05)]); } // 문 앞 계단과 어귀도(2026-12-28, gatescan이 찾음: 길 쪽 변을 못 알아본 땅에서 옹벽 난간이 계단 위를 가로막았다)
      let r9 = 0; for (const [g0, g1] of cr.sort((x9, y9) => x9[0] - y9[0])) { if (g0 - r9 > 0.6) rail([a[0] + ur[0] * r9, a[1] + ur[1] * r9], [a[0] + ur[0] * g0, a[1] + ur[1] * g0]); r9 = Math.max(r9, g1); } if (Lr - r9 > 0.6) rail([a[0] + ur[0] * r9, a[1] + ur[1] * r9], q); hw.난간++;
    }
    if (!front) { B.dy = 0; continue; }
    if (raised) hw.높은담++;
    for (const [A, C] of fe) {
      const L = Math.hypot(C[0] - A[0], C[1] - A[1]); if (L < (wd ? 0.5 : 1)) continue;
      // ② 길이 단보다 높은 변: 그 차이만큼 담을 올린다(가장 높은 자리 기준, 1.5m까지)
      { let up = 0; const n = Math.max(1, Math.ceil(L / 2)); for (let k = 0; k <= n; k++) up = Math.max(up, Gp([A[0] + ((C[0] - A[0]) * k) / n, A[1] + ((C[1] - A[1]) * k) / n], CURB_H) - (l.gy + CURB_H)); up = up > 0.3 ? Math.min(1.5, Math.ceil(up / 0.2) * 0.2) : 0; H = H0 + up; top = fence ? 1.15 + up : H; }
      const u = [(C[0] - A[0]) / L, (C[1] - A[1]) / L], m = [u[1], -u[0]], inn = pointInRing([(A[0] + C[0]) / 2 + m[0] * 0.3, (A[1] + C[1]) / 2 + m[1] * 0.3], wd ? GP : l.poly) ? m : [-m[0], -m[1]];
      const at = s => [A[0] + u[0] * s + inn[0] * ins, A[1] + u[1] * s + inn[1] * ins], S = p => (p[0] - A[0]) * u[0] + (p[1] - A[1]) * u[1];
      const gaps = [];
      const sfOn = d => d.sf && d.sf.every(p => Math.abs((p[0] - A[0]) * inn[0] + (p[1] - A[1]) * inn[1]) < 0.12); for (const d of drs) if (sfOn(d)) { const a = S(d.sf[0]), b = S(d.sf[1]); if (Math.max(a, b) > 0 && Math.min(a, b) < L) gaps.push([Math.max(0, Math.min(a, b)), Math.min(L, Math.max(a, b))]); } // 길가를 따라 오르는 계단: 대문은 문 앞이 아니라 계단 자리
      if (wd) for (const d of drs) { if (d.sf) continue; const face = ([a, b]) => { const l9 = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, md = [(d.q0[0] + d.q1[0]) / 2, (d.q0[1] + d.q1[1]) / 2], t = ((md[0] - a[0]) * (b[0] - a[0]) + (md[1] - a[1]) * (b[1] - a[1])) / l9, k = (d.n[0] * (b[1] - a[1]) - d.n[1] * (b[0] - a[0])) / l9; return k - Math.max(0, 0.6 - t, t - l9 + 0.6) * 0.3; }; if (fe.some(e => face(e) > face([A, C]) + 1e-9)) continue; /* 문이 마주 보는 변 하나에 대문을 낸다 */ const md = (S(d.q0) + S(d.q1)) / 2, hw9 = Math.max(0.6, Math.abs(S(d.q1) - S(d.q0)) / 2), mm = Math.max(Math.min(L / 2, hw9 + 0.2), Math.min(L - Math.min(L / 2, hw9 + 0.2), md)); gaps.push([Math.max(0, mm - hw9), Math.min(L, mm + hw9)]); }
      if (wd) for (const p of c.lotCars?.get(l) || []) { const t = S(p), o = (p[0] - A[0]) * inn[0] + (p[1] - A[1]) * inn[1]; if (Math.abs(p[2][0] * u[0] + p[2][1] * u[1]) > 0.999 && o > 0 && o < 4 && t > 0 && t < L) gaps.push([Math.max(0, t - p[3]), Math.min(L, t + p[3])]); } /* 차 드나드는 자리(2026-12-24, 예오스: 펜스가 쳐져 있는데 주차 어떻게 했노) */
      for (const [p, q] of l.gates || []) { const o = z => Math.abs((z[0] - A[0]) * inn[0] + (z[1] - A[1]) * inn[1]), a = Math.min(S(p), S(q)) - 0.05, b = Math.max(S(p), S(q)) + 0.05; if (Math.max(o(p), o(q)) < 0.4 && b > 0.3 && a < L - 0.3) gaps.push([Math.max(0, a), Math.min(L, b)]); } // 연립의 어귀(terraces가 정한 자리)
      for (const d of drs) { if (wd || d.sf || Math.abs(d.n[0] * inn[0] + d.n[1] * inn[1]) < 0.9) continue; const g0 = Math.min(S(d.q0), S(d.q1)), g1 = Math.max(S(d.q0), S(d.q1)); if (g1 > 0 && g0 < L) gaps.push([Math.max(0, g0), Math.min(L, g1)]); }
      if (gar && A === l.poly[0]) gaps.push([Math.max(0, gar[0]), Math.min(L, gar[1])]); // 단 위로 솟은 차고 자리
      const cuts = [0]; for (const [g0, g1] of gaps.sort((p, q) => p[0] - q[0])) { if (g0 < cuts[cuts.length - 1] + 0.5 && cuts.length > 1) cuts[cuts.length - 1] = Math.max(cuts[cuts.length - 1], g1); else cuts.push(g0, g1); } cuts.push(L);
      // 땅의 끝이 꺾이는 데: 이웃 변의 담과 마주 닿게 줄이거나 늘인다(2026-12-28: 굽은 길의 담마다 꺾이는 자리에 2~3cm 틈이 까맣게 갈라지고, 모퉁이에서는 한쪽 담의 끝이 튀어나왔다)
      const miter = end => { if (!wd) return ins; const e = fe.find(q => (end ? q[0] === C : q[1] === A)); if (!e) return 0.02; const l9 = Math.hypot(e[1][0] - e[0][0], e[1][1] - e[0][1]), v = [(e[1][0] - e[0][0]) / l9, (e[1][1] - e[0][1]) / l9], [p, q] = end ? [u, v] : [v, u], cr = (p[0] * q[1] - p[1] * q[0]) * (inn[0] * -u[1] + inn[1] * u[0] > 0 ? 1 : -1), t = Math.min(1.5, Math.abs(cr) / Math.max(0.05, 1 + p[0] * q[0] + p[1] * q[1])); return cr > 0 ? (ins - T) * t : -(ins + T) * t; };
      for (let k = 0; k + 1 < cuts.length; k += 2) { const s0 = cuts[k] + (k ? 0.13 : miter(false)), s1 = cuts[k + 1] - (k + 2 < cuts.length ? 0.13 : miter(true)); if (s1 - s0 > 0.25) run(at(s0), at(s1)); }
      for (let k = 1; k + 1 < cuts.length; k++) post(at(cuts[k]), u); // 대문 기둥
      if (cuts.length > 2) { const G = (c.gateAt ||= new Map()), L9 = G.get(l) || G.set(l, []).get(l); for (let k = 1; k + 1 < cuts.length; k++) { const d9 = k % 2 ? 1 : -1; L9.push({ p: at(cuts[k]), u: [u[0] * d9, u[1] * d9], inn, H, top, fence, y: l.gy + CURB_H, up: l.gy - (l.glo ?? l.gy), wall: k % 2 ? cuts[k] - cuts[k - 1] : cuts[k + 1] - cuts[k] }); } } // 우편함(lots/gear.js)이 붙을 자리. u: 문 쪽
    }
    // 옆 경계: 네모 필지만. 길에서 건물 앞면 30cm 뒤까지
    if (wd) l.wallTo = 0.02; else if (l.kind === 'rect') {
      const back = Math.min(l.D - 0.2, l.sb + 0.3), P0 = l.poly[0], P1 = l.poly[1], tt = l.t, nn = [-l.n[0], -l.n[1]];
      const side = (Q, sgn) => run([Q[0] + tt[0] * sgn * ins + nn[0] * ins, Q[1] + tt[1] * sgn * ins + nn[1] * ins], [Q[0] + tt[0] * sgn * ins + nn[0] * back, Q[1] + tt[1] * sgn * ins + nn[1] * back]);
      H = H0; top = fence ? 1.15 : H;
      const railed = Q => rails.some(x => Math.abs(x.u[0] * tt[0] + x.u[1] * tt[1]) < 0.1 && (Math.hypot(x.a[0] - Q[0], x.a[1] - Q[1]) < 0.05 || Math.hypot(x.q[0] - Q[0], x.q[1] - Q[1]) < 0.05)); // 그 옆 변에 난간이 이미 있나
      l.wallTo = back + 0.12; if (!railed(P0) && !(gar && gar[0] < 0.5)) side(P0, 1); if (!(l.corner && !l.old) && !railed(P1) && !(gar && gar[1] > l.u1 - l.u0 - 0.5)) side(P1, -1);
    }
    B.dy = 0; hw.담++;
  }
  // 길가 난간(drop이 자리를 잡는다): 길보다 0.7m 넘게 솟은 담이 바로 뒤에 서 있으면 난간은 없다(2026-12-28: 비탈 동네에서 블록담 앞에 난간이 겹으로 서 있었다). 담 사이의 대문·차 드나드는 자리도 막지 않는다
  for (const [p, q, zp, zq, sg] of c.roadRails || []) { const L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(2, Math.ceil(L / 0.25)), at = t => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], z = t => zp + (zq - zp) * t; if (L < 0.3) continue; const M = at(0.5), N9 = WL9.filter(([a, b]) => segD9(M, a, b) < L / 2 + 0.6), cov = k => N9.some(([a, b, y]) => y > z((k + 0.5) / n) + 0.7 && segD9(at((k + 0.5) / n), a, b) < 0.4);
    let s = null; for (let k = 0; k <= n; k++) { const w = k === n || cov(k); if (!w) { if (s === null) s = k; continue; } if (s === null) continue; const len = ((k - s) / n) * L; if (!(s > 0 && k < n && len < 3.2) && len > 0.5) railing(B, at(s / n), at(k / n), z(s / n), z(k / n), sg); s = null; } }
  // 집이 아닌 땅(아파트·빌딩·주차장)의 옹벽 위에도 난간을 둔다(2026-12-24: 1.5m 벽 끝에 아무것도 없었다). 새 도시만
  if (spec.world && !c.far) { const by = new Map(); for (const b of built.bs) { if (!by.has(b.lot)) by.set(b.lot, []); by.get(b.lot).push(b.ring); }
    // 사도의 떨어지는 가장자리(2026-12-27): 비탈을 따라 오르는 4m 길 옆이 2m 낭떠러지인데 아무것도 없었다. 기둥 2m쯤마다, 가로대 셋(높이 1.1m)이 길의 기울기를 따라간다
    { const rg = new Map(); for (const b of built.bs) (rg.get(b.lot.bk) || rg.set(b.lot.bk, []).get(b.lot.bk)).push(b.ring); const col = lin('#8f9a98'); B.dy = 0; for (const l of built.lots) { if (!l.lrail) continue; const R = rg.get(l.bk) || [], hit = p => R.some(r => { for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); if (Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t) < 0.45) return true; } return false; });
      for (const [a, q, n] of l.lrail) { const L = Math.hypot(q[0] - a[0], q[1] - a[1]); if (L < 0.4) continue; const u = [(q[0] - a[0]) / L, (q[1] - a[1]) / L], p = [a[0] - n[0] * 0.1, a[1] - n[1] * 0.1], z = [q[0] - n[0] * 0.1, q[1] - n[1] * 0.1], y0 = l.slopeH(a), y1 = l.slopeH(q); if (hit([(p[0] + z[0]) / 2, (p[1] + z[1]) / 2])) continue; for (const [c0, y] of [[p, y0], [z, y1]]) for (const [dx, dy] of [[u[0] * 0.03, u[1] * 0.03], [n[0] * 0.03, n[1] * 0.03]]) B.quad(W([c0[0] - dx, c0[1] - dy], y - 0.02), W([c0[0] + dx, c0[1] + dy], y - 0.02), W([c0[0] + dx, c0[1] + dy], y + 1.1), W([c0[0] - dx, c0[1] - dy], y + 1.1), col);
        for (const h of [0.35, 0.7, 1.04]) { B.quad(W(p, y0 + h), W(z, y1 + h), W(z, y1 + h + 0.05), W(p, y0 + h + 0.05), col); B.quad(W([p[0] - n[0] * 0.025, p[1] - n[1] * 0.025], y0 + h + 0.05), W([z[0] - n[0] * 0.025, z[1] - n[1] * 0.025], y1 + h + 0.05), W([z[0] + n[0] * 0.025, z[1] + n[1] * 0.025], y1 + h + 0.05), W([p[0] + n[0] * 0.025, p[1] + n[1] * 0.025], y0 + h + 0.05), col); } segs.push([p, z]); hw.난간m += L; } } }
    // 보도 있는 길의 필지도(2026-12-27, tools/fallscan.mjs가 찾음): 전에는 통째로 빼서, 사무소 옆 통로와 현관 앞 단이 1.5~2m 벽 위에 맨몸으로 열려 있었다. 문 앞 계단 자리는 변이 이미 갈라져 있어 막지 않는다
    for (const l of built.lots) { if (!l.rw || (l.open === 'site' && l.use && (l.use.k === 'temple' || l.use.k === 'shrine' || l.use.k === 'school')) /* 담이 선다 */ || (l.type === 'house' && l.kind !== 'bar' && hasB.has(l) && (!l.walk || spec.world))) continue; const R = by.get(l) || [], col = fenceC[l.seed % 3], pc = lin('#8f9a98'), cl = [l.seed % 5 < 2 ? pc : col][0]; B.dy = l.gy;
      const near = p => R.some(r => { for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); if (Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t) < 0.4) return true; } return pointInRing(p, r); });
      for (const x of l.rw) { if (x.ex < 0.75 || x.L < 0.8) continue; const n = Math.max(1, Math.round((x.L - 0.2) / 1.8)), at = (t, o = 0) => [x.a[0] + x.u[0] * t - x.n[0] * (0.1 + o), x.a[1] + x.u[1] * t - x.n[1] * (0.1 + o)], y0 = CURB_H, y1 = CURB_H + 1.05, st = (x.L - 0.2) / n, LC9 = (c.lotCars?.get(l) || []).filter(p => Math.abs(p[2][0] * x.u[0] + p[2][1] * x.u[1]) > 0.98).map(p => [(p[0] - x.a[0]) * x.u[0] + (p[1] - x.a[1]) * x.u[1], Math.abs((p[0] - x.a[0]) * x.n[0] + (p[1] - x.a[1]) * x.n[1]), p[3]]).filter(p => p[1] < 4) /* 차 드나드는 자리 */; let run = null;
        for (let k = 0; k <= n; k++) { const t = 0.1 + st * k, ok = k < n && !LC9.some(q => q[0] + q[2] > t && q[0] - q[2] < t + st) && !near(at(t + st / 2)) && !near(at(t + 0.1)) && !near(at(t + st - 0.1)); if (ok || run !== null) { B.quad(W(at(t - 0.025), y0), W(at(t + 0.025), y0), W(at(t + 0.025), y1), W(at(t - 0.025), y1), cl); B.quad(W(at(t, -0.025), y0), W(at(t, 0.025), y0), W(at(t, 0.025), y1), W(at(t, -0.025), y1), cl); }
          if (ok) { if (run === null) run = t; } else if (run !== null) { for (const y of [y0 + 0.3, y0 + 0.65, y1 - 0.05]) B.obox(at((run + t) / 2), x.u, (t - run) / 2, 0.02, y, y + 0.045, cl); segs.push([at(run), at(t)]); hw.난간++; hw.난간m += t - run; run = null; } } } }
    // 문 앞 계단으로 판 자리의 양옆(2026-12-27, tools/fallscan.mjs): 단에서 계단으로 1~2m를 떨어지게 열려 있었다. 1m 넘는 계단에는 손잡이와 옆 막음을 단다(건축기준법 시행령 25조. 1m 아래는 뺀다)
    B.dy = 0; const pipeC = lin('#8f9a98'); for (const f of c.flights) { const l = f.l, H9 = f.T - f.gc; if (f.ramp || H9 < 1 || !l.fpoly || f.s1 - f.s0 < 0.5) continue; const R = by.get(l) || [], D9 = f.depth * (1 - 0.5 / H9), wide = f.s1 - f.s0 > 2.4;
      const near = p => R.some(r => { for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); if (Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t) < 0.2) return true; } return pointInRing(p, r); });
      for (const [sv, o] of [[f.s0, -1], [f.s1, 1]]) { if (f.side && Math.abs(sv) < 0.01) continue; // 옆으로 오르는 계단의 길 쪽은 이미 난간이 있다
        const at = (v, d) => f.P(sv + o * d, v), n = Math.max(1, Math.ceil((D9 - 0.05) / 1.8)); if (D9 > 0.4 && pointInRing(at(D9 / 2, 0.15), l.fpoly)) for (let k = 0, on = false; k <= n; k++) { const v0 = 0.05 + ((D9 - 0.05) * k) / n, v1 = 0.05 + ((D9 - 0.05) * (k + 1)) / n, ok = k < n && !near(at((v0 + v1) / 2, 0.06)); if (ok || on) { const p = at(v0, 0.06); for (const w of [f.u, f.m]) B.quad(W([p[0] - w[0] * 0.02, p[1] - w[1] * 0.02], f.T), W([p[0] + w[0] * 0.02, p[1] + w[1] * 0.02], f.T), W([p[0] + w[0] * 0.02, p[1] + w[1] * 0.02], f.T + 1.05), W([p[0] - w[0] * 0.02, p[1] - w[1] * 0.02], f.T + 1.05), pipeC); } if (ok) { const p = at(v0, 0.06), q = at(v1, 0.06); for (const y of [0.35, 0.7, 1.02]) B.quad(W(p, f.T + y), W(q, f.T + y), W(q, f.T + y + 0.045), W(p, f.T + y + 0.045), pipeC); segs.push([p, q]); hw.난간m += v1 - v0; } on = ok; }
        if (wide || o > 0) { const p = at(0.15, -0.08), q = at(f.depth, -0.08), y0 = f.gc + 0.85 + (0.15 / f.depth) * H9, y1 = f.T + 0.85; B.quad(W(p, y0), W(q, y1), W(q, y1 + 0.04), W(p, y0 + 0.04), pipeC); for (const [z, y] of [[p, y0], [q, y1]]) B.quad(W([z[0] - f.m[0] * 0.02, z[1] - f.m[1] * 0.02], y - 0.85), W([z[0] + f.m[0] * 0.02, z[1] + f.m[1] * 0.02], y - 0.85), W([z[0] + f.m[0] * 0.02, z[1] + f.m[1] * 0.02], y + 0.03), W([z[0] - f.m[0] * 0.02, z[1] - f.m[1] * 0.02], y + 0.03), pipeC); } } }
    B.dy = 0; }
  B.aux = 0;
  Object.assign(c, { hw });
}

/** 발밑 높이의 자료(2026-12-26, 웹 워커: 숫자만 화면 쪽으로 보낸다). 길과 보도는 땅 높이(+연석), 필지와 칸 안은 그 단, 골목은 땅 높이, 그 밖의 블록 안쪽은 밑판. 함수는 lots/groundfn.js makeGround가 만든다 */
export function groundData(c) {
  const { blk, top, flights, garages } = c, P = v => [v[0], v[1]], by = (L, i) => L.filter(q => q.l.bk === i);
  const bbox = r => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of r) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); } return [x0, x1, y0, y1]; };
  const flat = (poly, y) => ({ poly, y, bb: bbox(poly) }), Z = new Map(); // Z: 앞마당 하나를 여러 조각이 같이 쓴다
  const zOf = z => { if (!z) return null; if (!Z.has(z)) Z.set(z, { a: P(z.a), u: z.u, nn: z.nn, S: z.S, O: z.O.map(P), H: z.H, d: z.d, open: z.open }); return Z.get(z); };
  return { nw: !!(c.spec && c.spec.world), rails: [...blk.values()].some(e => e.lowD.k === 2) ? c.spec.rails.map(r => ({ pts: r.pts })) : null, drv: [...(c.drives || []).map(({ s, g, a, b }) => [s.o[0], s.o[1], s.d[0], s.d[1], s.n[0] * g, s.n[1] * g, s.c, Math.min(1.2, s.w * 0.6) /* driveway.js DRV.dep */, a, b]), ...(c.cz || []).map(z => [...z.o, ...z.d, ...z.n, z.c, z.dep, z.a, z.b, z.tap, z.lip]) /* 횡단보도 앞(roads/cwramp.js) */], steps: (c.apSteps || []).map(s => ({ m: s.m, t: s.t, hw: s.hw, hd: s.hd, y: s.y })), blocks: [...blk.values()].map(e => { const i = e.bl.i, wet = e.bl.land === 'water' ? (e.bl.parts || []).filter(z => z.block).map(z => z.poly) : [], { k, a, b, c: c0 } = e.lowD; return {
    bb: bbox(e.bl.ring), ring: e.bl.ring, wet: wet.length ? wet : null, low: { k, a, b, c: c0 }, bank: e.bank || null,
    flats: [...e.lots.filter(l => !l.slopeH).map(l => flat(l.fpoly, top(l))), ...e.slots.map(l => flat(l.poly, top(l)))],
    flights: by(flights, i).map(f => ({ A: P(f.A), u: f.u, m: f.m, s0: f.s0, s1: f.s1, depth: f.depth, n: f.n, tr: f.tr, h: f.h, gc: f.gc, T: f.T, ramp: f.ramp })),
    poles: [...e.poles.map(q => ({ ring: q.ring, p0: q.p0, d: q.d, len: q.len, T: q.T, n: q.n })), ...e.lots.filter(l => l.slopeH).map(l => ({ ring: l.fpoly, lane: true, ax: l.ax || null, pln: l.pln || null, hg: l.hg || null }))],
    aprons: (c.aprons || []).filter(o => o.bk === i).map(o => ({ ring: o.ring, T: o.T, slope: !!o.l.slopeH, ax: o.l.ax || null, z: zOf(o.z), zs: o.zs ? o.zs.map(zOf) : null, ms: o.ms && o.ms.length ? o.ms.map(m => ({ a: P(m.a), u: m.u, L: m.L, tap: m.tap, lip: m.lip })) : null })),
    garages: by(garages, i).map(g => ({ A: P(g.A), u: g.u, m: g.m, s0: g.s0, s1: g.s1, d: g.d, fl: g.fl })),
    strips: e.strips.map(st => ({ o: P(st.o), d: st.d, t: st.t, len: st.len, h0: st.h0, h1: st.h1, H: st.A.W / 2 })) }; }) };
}
/** 단 끝의 턱을 막는 벽. 발밑 높이는 위의 자료로 만든 함수를 그대로 쓴다 */
export function* groundFns(c) {
  const { G, net, segs } = c, gnd = groundData(c), steps = gnd.blocks, { blockGround, roadGround, groundAt } = makeGround(gnd, { G, net, water: waterFn(c.spec) });
  yield 'rooms';
  // 단 끝의 턱: 바깥이 40cm 넘게 낮거나 높은 변은 벽처럼 막는다(옹벽 위에서 떨어지거나 벽을 뚫고 오르지 않게)
  // 안쪽 높이는 단의 높이가 아니라 앞마당까지 셈한 바닥(2026-12-25: 앞마당이 길 높이로 낮아진 데에도 보이지 않는 벽이 서서 차도 사람도 못 드나들었다)
  const inH = (x, y, h) => blockGround(x, y) ?? h;
  let nStep = 0; const c9 = !!(c.spec && c.spec.world);
  for (const b of steps) for (const f of b.flats) {
    const r = f.poly, ccw = ringArea(r) > 0;
    for (let i = 0; i < r.length; i++) {
      const a = r[i], c = r[(i + 1) % r.length], dx = c[0] - a[0], dy = c[1] - a[1], l = Math.hypot(dx, dy) || 1, k = ccw ? 1 : -1, m = [(a[0] + c[0]) / 2 + (k * dy * 0.3) / l, (a[1] + c[1]) / 2 - (k * dx * 0.3) / l];
      if (c9 && (b.flights || []).some(q => [a, c].every(p => { const x = p[0] - q.A[0], y = p[1] - q.A[1], v = x * q.m[0] + y * q.m[1], s = x * q.u[0] + y * q.u[1]; return Math.abs(v - q.depth) < 0.04 && s > q.s0 - 0.04 && s < q.s1 + 0.04; }))) continue; /* 문 앞 계단의 맨 위: 두 단짜리는 깊이가 30cm라 계단이 아니라 길바닥과 견줘서 막혔다(2026-12-28) */
      if (c9 && l > 2.4) { // 새 도시: 비탈길에 닿은 긴 변은 높이 차가 자리마다 달라서 1.2m씩 본다(2026-12-25: 변 가운데 하나로 정해서 길과 나란한 데까지 막혀 차가 못 나갔다)
        const n9 = Math.ceil(l / 1.2), o9 = [m[0] - (a[0] + c[0]) / 2, m[1] - (a[1] + c[1]) / 2]; let run = null; for (let q = 0; q <= n9; q++) { const t = (q + 0.5) / n9, on = q < n9 && Math.abs(groundAt(a[0] + dx * t + o9[0], a[1] + dy * t + o9[1]) - inH(a[0] + dx * t - o9[0], a[1] + dy * t - o9[1], f.y)) > 0.4; if (on && run === null) run = q; if (!on && run !== null) { segs.push([[a[0] + (dx * run) / n9, a[1] + (dy * run) / n9], [a[0] + (dx * q) / n9, a[1] + (dy * q) / n9]]); nStep++; run = null; } }
        continue; }
      if (Math.abs(groundAt(m[0], m[1]) - (c9 ? inH(a[0] + c[0] - m[0], a[1] + c[1] - m[1], f.y) : f.y)) > 0.4) { segs.push([a, c]); nStep++; }
    }
  }
  Object.assign(c, { nStep, gnd, blockGround, roadGround, groundAt });
}
