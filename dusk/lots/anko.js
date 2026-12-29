// 블록 안쪽(안코, 2026-12-12에 netmap.js에서 나눴다): 뒷골목 바닥, 자판기 줄, 자전거 주차장, 공원. 자리는 lots.js planAnko가 정한다.
// district.js의 netSteps가 부른다. c = 구간들이 주고받는 묶음. 수치와 색은 Claude가 정했다(예오스가 정한 값 아님).
import { FAC, planFacility, drawFacility } from './facility.js';
import { planTall, drawTall } from './tall.js';
import { planMarket, drawMarket } from './market.js';
import { Vending } from '../props/vending.js';
import { Vend4 } from '../props/vend4.js';
import { CURB_H } from '../roads/roadnet.js';
import { mulberry32, lin, ringArea, pointInRing } from '../../src/util.js';
import { ParkSigns } from './parksigns.js';
import { PARKL } from './lots.js'; import { BARE } from './yard.js'; import { polyPlan } from './polypark.js';
import { beam } from '../roads/piers.js'; import { drawWork } from './worksite.js'; import { drawPark } from './park.js'; import { drawBigPark } from './bigpark.js'; import { parkCut } from './worldlots.js';
import { drawSchool, planSchool } from './school.js';
import { drawEstate, planEstate } from './estate.js';
import { planTemple, drawTemple, planShrine, drawShrine } from './shaji.js';
import { drawCivic, planCivic } from './civic.js';

const SITE = { pylon: [planTall, drawTall], obs: [planTall, drawTall], school: [planSchool, drawSchool], temple: [planTemple, drawTemple], shrine: [planShrine, drawShrine], estate: [planEstate, drawEstate], ...Object.fromEntries(['hospital', 'clinic', 'ward', 'police', 'library', 'old'].map(k => [k, [planCivic, drawCivic]])), ...Object.fromEntries(['mart', 'gms', 'dept'].map(k => [k, [planMarket, drawMarket]])), ...Object.fromEntries(Object.keys(FAC).map(k => [k, [planFacility, drawFacility]])) };
/** 블록 안쪽(안코): 뒷골목 바닥, 자판기 줄, 자전거 주차장, 공원, 뒷골목 방범등 */
export const paved = l => (((l.seed >>> 0) % 1013) / 1013) < 0.64; // 월극 주차장이 아스팔트인가
export function anko(c) {
  const { blk, ter, sp, sh, B, F, face, Gp, conc, segs, built, bohan, lights, pipe, colliders, gray, seed } = c;

  // ── 블록 안쪽(안코, lots.js planAnko): 뒷골목 바닥, 자판기 줄, 자전거 주차장, 공원 ──
  // 긴 의자·자전거 거치대·놀이기구는 자리만 spots에 남기고, 아래에서 소품 모델(props.js, Claude Code가 만듦)을 놓는다. 나무는 구운 평면(trees.js).
  const vend = c.spec && c.spec.world ? new Vend4(c.mats && c.mats.vend4) : new Vending(), spots = (c.spots ||= []);
  // 골목 바닥은 땅 높이를 따라간다(3m쯤마다 나눈다). 옆은 밑판까지 세로면으로 막는다
  for (const e of blk.values()) for (const st of e.strips) {
    const H = st.A.W / 2, sd = st.A.bk + 40, n = ter.flat ? 1 : Math.max(1, Math.ceil(st.len / 3)), v = (s, a) => [...sp(st, s, a), sh(st, s, a), [7, s, a + H, 99], [st.A.W, 0, 0, sd]];
    B.aux = 13.37;
    for (let k = 0; k < n; k++) {
      const s0 = (st.len * k) / n, s1 = (st.len * (k + 1)) / n;
      F.quad(v(s0, -H), v(s1, -H), v(s1, H), v(s0, H));
      if (!st.ramp) for (const a of [-H, H]) face(sp(st, s0, a), sp(st, s1, a), p => Gp(p, CURB_H), e.low, true);
    }
    B.aux = 0;
  }
  const wall = (a, c, h, th = 0.06) => { const dx = c[0] - a[0], dy = c[1] - a[1], l = Math.hypot(dx, dy); B.aux = 13.37; B.obox([(a[0] + c[0]) / 2, (a[1] + c[1]) / 2], [dx / l, dy / l], l / 2, th, CURB_H, CURB_H + h, conc); B.aux = 0; segs.push([a, c]); };
  for (const A of built.ankos) { // 뒷골목의 방범등: 골목 한쪽 가장자리, 20m 간격(Claude가 정함)
    const L = A.us1 - A.us0, n = Math.max(1, Math.round(L / 20)), H = A.W / 2 - 0.2, g = A.bk & 1 ? 1 : -1;
    for (let k = 0; k < n; k++) { const t = (L * (k + 0.5)) / n, p = [A.spine[0][0] + A.u[0] * t + A.v[0] * g * H, A.spine[0][1] + A.u[1] * t + A.v[1] * g * H]; bohan(p, [-A.v[0] * g, -A.v[1] * g]); }
  }
  for (const A of built.ankos) {
    const ar = mulberry32(seed * 71 + A.bk * 131 + 9), sd = A.bk + 40;
    for (const sl of A.slots) {
      const at = sl.at, w = sl.w, D = sl.D, gy = sl.gy, n0 = spots.length; B.dy = gy; // 이 칸에 놓는 것은 칸의 단 높이만큼 올라간다
      if (sl.kind === 'vend') {
        // 자판기 줄: 골목을 보고 서고, 바로 뒤에 블록 담
        const r = vend.row(at(w - 0.4, 0.98), [-sl.t[0], -sl.t[1]], sl.n, w - 0.8, CURB_H + gy, ar, 5);
        if (r) { r.light.n = r.n; lights.push(r.light); for (let i = 0; i < 4; i++) segs.push([r.box[i], r.box[(i + 1) % 4]]); }
        wall(at(0, 1.05), at(w, 1.05), 1.9);
        const v = (a, c) => [...at(a, c), CURB_H + gy, [5, 0, 0, 0], [0, 0, 0, A.bk]]; F.quad(v(0, 0), v(w, 0), v(w, D), v(0, D));
      } else if (sl.kind === 'bike') {
        const v = (a, b) => [...at(a, b), CURB_H + gy, [9, a, b, 99], [w, D, 0, sd]];
        F.quad(v(0, 0), v(w, 0), v(w, D), v(0, D));
        if (sl.depth > D + 0.5) wall(at(0, D), at(w, D), 1.6);
        spots.push({ kind: 'bikerack', at: at(w / 2, 1.3), dir: sl.t, len: w - 0.6 });
      } else if (sl.kind === 'park') {
        const v = (a, b) => [...at(a, b), CURB_H + gy, [8, a, b, 99], [w, D, 0, sd]];
        F.quad(v(0, 0), v(w, 0), v(w, D), v(0, D));
        // 파이프 울타리(세 면)와 골목 쪽의 차 막이(거꾸로 된 U자)
        const rail = (a, c) => { const dx = c[0] - a[0], dy = c[1] - a[1], l = Math.hypot(dx, dy), u = [dx / l, dy / l], mid = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2]; for (const h of [0.5, 0.85]) B.obox(mid, u, l / 2, 0.022, CURB_H + h - 0.022, CURB_H + h + 0.022, pipe); for (let q = 0; q <= l + 0.01; q += l / Math.max(1, Math.round(l / 2))) B.cyl([a[0] + u[0] * q, a[1] + u[1] * q], CURB_H, CURB_H + 0.88, 0.028, 0.028, 5, pipe); segs.push([a, c]); };
        rail(at(0, 0.2), at(0, D - 0.15)); rail(at(0, D - 0.15), at(w, D - 0.15)); rail(at(w, D - 0.15), at(w, 0.2));
        for (const a of [w * 0.5 - 1.3, w * 0.5, w * 0.5 + 1.3]) { const p = at(a, 0.25), q = at(a + 0.55, 0.25); for (const e of [p, q]) B.cyl(e, CURB_H, CURB_H + 0.78, 0.03, 0.03, 6, pipe); B.obox([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], sl.t, 0.3, 0.03, CURB_H + 0.75, CURB_H + 0.81, pipe); colliders.push([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, 0.3]); }
        for (const [a0, a1] of [[0, w * 0.5 - 1.9], [w * 0.5 + 2.45, w]]) if (a1 - a0 > 0.6) rail(at(a0, 0.2), at(a1, 0.2));
        // 공원 등
        const lp = at(2.2, 1.6), lh = 3.6; B.cyl(lp, CURB_H, CURB_H + lh, 0.055, 0.045, 6, gray); B.aux = -11; B.obox(lp, sl.t, 0.17, 0.17, CURB_H + lh, CURB_H + lh + 0.3, lin('#ffe6c4')); B.aux = 0;
        lights.push({ a: lp, b: lp, h: lh, kind: 'globe' }); colliders.push([lp[0], lp[1], 0.12]);
        // 자리: 나무(간격 5m 이상), 긴 의자, 놀이기구(저층 주택가의 공원만)
        const trees = []; for (let i = 0; i < 60 && trees.length < Math.max(2, Math.round((w * D) / 60)); i++) { const p = [2.4 + ar() * (w - 4.8), 3 + ar() * (D - 5.4)]; if (trees.every(q => Math.hypot(p[0] - q[0], p[1] - q[1]) > 5) && Math.hypot(p[0] - 2.2, p[1] - 1.6) > 2) trees.push(p); }
        for (const p of trees) spots.push({ kind: 'tree', at: at(p[0], p[1]), s: 0.85 + ar() * 0.35, rot: ar() * 6.283 });
        spots.push({ kind: 'bench', at: at(w * 0.3, D - 1), dir: sl.t }, { kind: 'bench', at: at(w * 0.7, D - 1), dir: sl.t });
        if (sl.play) spots.push({ kind: 'slide', at: at(w * 0.68, D * 0.45), dir: sl.t }, { kind: 'swing', at: at(w * 0.32, D * 0.5), dir: sl.n });
      }
      for (let i = n0; i < spots.length; i++) spots[i].h = CURB_H + gy;
    }
    B.dy = 0;
  }
  // ── 「빈 땅」 월극 주차장·코인파킹·빈터(2026-12-13 밤, 예오스: 빈터·주차장 손보기. 근거는 조사/2026-12-13_코인파킹_빈터.md) ──
  // 자리와 칸 배치는 lots.js(lot.open, lot.park = parkLayout), 바닥은 ground.js·fx/floor.js. 여기서는 그 위에 놓는 것만. 간판 글은 lots/parksigns.js(우리 글꼴, 그림 한 장).
  //   월극 주차장: 칸마다 콘크리트 차 멈춤 블록 둘과 칸 번호판(말뚝), 입구 한쪽에 「月極駐車場」 판(PARKS.aki만큼 「空きあり」). 울타리는 PARKS.chain만큼 옆·뒤에 낮은 쇠사슬, 나머지는 없다.
  //   코인파킹: 칸마다 차 멈춤 막대와 잠금판(플랩: 차가 선 칸은 올라와 있다), 정산기 하나(밤에 화면·등이 빛난다), 노란 P 간판(기둥 위, 양면, 밤에 빛난다). 옆·뒤 파이프 울타리는 전과 같다.
  //     뒤 변 가운데의 등 기둥: 큰길가 큰 코인파킹은 늘, 작은 코인파킹은 PARKS.lamp(절반쯤. 2026-12-13 밤 예오스: 작은 코인파킹의 절반쯤에 다시 둔다).
  //   자판기: 코인파킹·월극 주차장의 설비 자리(앞쪽 구석)에 들어가는 만큼 1~3대(뒷골목 자판기 줄과 같은 vend.row, 모양 그대로).
  //   세워 둔 차(cars/cars.js setParked): 월극 주차장은 칸의 PARKS.monthly, 코인파킹은 PARKS.coin(30~60%, 지난 「세워 둔 차」 값)만큼. 부딪히는 것은 차 길이를 따라 원 셋(반지름 0.9m).
  //   빈터: 자갈이나 맨흙 바닥(ground.js), 길에 면한 변마다 낮은 말뚝에 로프(노랑·검정)나 쇠사슬, PARKS.uri만큼 「売地」 판. 풀은 없다(전의 풀 포기를 뺐다).
  //   수치·색·모양은 Claude가 정했다
  const PARKS = { monthly: [0.5, 0.8], coin: [0.3, 0.6], aki: 0.4, chain: 0.5, uri: 0.35, rope: 0.5, lamp: 0.5 };
  const PS = new ParkSigns(), parked = (c.parked ||= []), coinN = [];
  const yel = lin('#d7a21c'), stopC = lin('#b9b6ad'), blockC = lin('#9d9a93'), boardC = lin('#e8e6df'), machC = lin('#c9ccd0'), darkC = lin('#2b2d31'), chainC = lin('#5d5f62'), ropeY = lin('#c9a21a'), ropeK = lin('#1c1c1e'), postW = lin('#d8d6d0');
  let nLamp = 0, nMon = 0, nCoin = 0, nVac = 0, nParkVend = 0, nStall = 0, nParked = 0, nUri = 0, nPark = 0;
  /** 네모 밖까지 넓은 월극 주차장(2026-12-28): 칸 배치는 lots/polypark.js. 포장한 땅은 흰 줄, 자갈은 로프 */
  function polyPark(l) {
    const Q9 = c.lace ? polyPlan(l) : null; if (!Q9) return 0; const { pt, u, S } = Q9, z0 = CURB_H + l.gy, zAt = p => (l.slopeH ? l.slopeH(p) : z0);
    const rp = mulberry32((l.seed ^ 0x51ca) >>> 0), fill = PARKS.monthly[0] + (PARKS.monthly[1] - PARKS.monthly[0]) * rp(), seen = new Set(); let n = 0; nMon++; nStall += S.length;
    for (const [xc, y, d] of S) { const q = pt(xc, y), dir = [u[0] * d, u[1] * d];
      for (const g of [-1.25, 1.25]) { const key = xc.toFixed(1) + ',' + (y + g).toFixed(1); if (seen.has(key)) continue; seen.add(key); const e = k => { const p = pt(xc - 2.4 + 0.8 * k, y + g); return [p, zAt(p) + 0.012]; }; if (l.wide && paved(l) && c.PT) { const h = (k, o) => { const p = pt(xc - 2.5 + k, y + g + o); return [p[0], p[1], zAt(p) + 0.008, [3, k, o, 99], [0, 0, 0, 0]]; }; c.PT.quad(h(0, -0.05), h(5, -0.05), h(5, 0.05), h(0, 0.05)); } else for (let k = 0, v = e(0); k < 6; k++) { const w = e(k + 1); c.lace.rope(v[0], w[0], v[1], w[1], 0.014, true); v = w; } }
      if (rp() < fill) { parked.push({ x: q[0], y: q[1], h: Math.atan2(dir[1], dir[0]), z: zAt(q), k: rp(), l }); n++; for (const k of [-1.45, 0, 1.45]) colliders.push([q[0] + dir[0] * k, q[1] + dir[1] * k, 0.9]); } }
    return n;
  }
  for (const l of built.lots) {
    if (l.use && SITE[l.use.k]) { const [plan, draw] = SITE[l.use.k]; if (plan(l).ok) { draw(c, l, { lace: c.lace }); continue; } } // 큰 터의 쓰임
    if (!l.open || (c.far && !l.grand)) continue;
    const r = mulberry32((l.seed ^ 0x7a31) >>> 0), rect = l.kind === 'rect', w = l.u1 - l.u0, D = l.D, gy = l.gy, o = l.poly[0], y0 = CURB_H + gy;
    const at = (u, v) => [o[0] + l.t[0] * u - l.n[0] * v, o[1] + l.t[1] * u - l.n[1] * v], wd = d => [l.t[0] * d[0] - l.n[0] * d[1], l.t[1] * d[0] - l.n[1] * d[1]]; // 필지 좌표 → 땅(점, 방향)
    B.dy = gy;
    const rail = (a, q, hs) => { const dx = q[0] - a[0], dy = q[1] - a[1], len = Math.hypot(dx, dy); if (len < 0.5) return; const u = [dx / len, dy / len], mid = [(a[0] + q[0]) / 2, (a[1] + q[1]) / 2]; for (const h of hs) B.obox(mid, u, len / 2, 0.02, CURB_H + h - 0.02, CURB_H + h + 0.02, pipe); for (let k = 0, n = Math.max(1, Math.round(len / 2)); k <= n; k++) B.cyl([a[0] + (dx * k) / n, a[1] + (dy * k) / n], CURB_H, CURB_H + hs[hs.length - 1] + 0.03, 0.026, 0.026, 5, pipe); segs.push([a, q]); };
    /** 낮은 말뚝(키 h)과 처진 줄: 쇠사슬(chain) 또는 노랑·검정 로프. 말뚝 사이 span(m) */
    const sag = (a, q, h, chain, span = 2.4) => {
      const dx = q[0] - a[0], dy = q[1] - a[1], len = Math.hypot(dx, dy); if (len < 0.6) return; const n = Math.max(1, Math.round(len / span)), u = [dx / len, dy / len];
      for (let k = 0; k <= n; k++) { const p = [a[0] + (dx * k) / n, a[1] + (dy * k) / n]; B.cyl(p, CURB_H, CURB_H + h + 0.04, 0.04, 0.035, 6, chain ? gray : postW); if (!chain) B.cyl(p, CURB_H + h * 0.55, CURB_H + h * 0.7, 0.042, 0.042, 6, lin('#b8302a')); }
      const h9 = p => (B.fn ? B.fn(p[0], p[1]) : B.dy); // 줄은 말뚝 사이에서 12cm 처진다. 네 토막을 기울여 잇는다(2026-12-27, 찍은 화면에서: 토막이 다 수평이라 마디마다 끊겨 보였다)
      for (let k = 0; k < n; k++) for (let j = 0; j < 4; j++) { const F9 = [j / 4, (j + 1) / 4], [p0, p1] = F9.map(f => [a[0] + (dx * (k + f)) / n, a[1] + (dy * (k + f)) / n]), [z0, z1] = F9.map(f => CURB_H + h - 0.48 * f * (1 - f)); if (chain || !c.lace) B.as?.(0.024, () => beam(B, p0, p1, z0, z1, 0.02, 0.024, chainC)); else c.lace.rope(p0, p1, z0 + h9(p0), z1 + h9(p1)); }
      segs.push([a, q]);
    };
    /** 두 말뚝 위의 판(폭 bw, 높이 bh, 밑 by). 길(n 쪽)을 본다 */
    const board = (u, v, bw, bh, by, cell) => { const p = at(u, v); for (const sg of [-1, 1]) B.cyl([p[0] + l.t[0] * sg * (bw / 2 - 0.08), p[1] + l.t[1] * sg * (bw / 2 - 0.08)], CURB_H, y0 - gy + by + bh, 0.03, 0.03, 6, gray); B.obox(p, l.t, bw / 2, 0.02, CURB_H + by, CURB_H + by + bh, boardC); PS.board([p[0] + l.n[0] * 0.02, p[1] + l.n[1] * 0.02], l.n, bw - 0.04, y0 + by + 0.02, y0 + by + bh - 0.02, cell); colliders.push([p[0], p[1], 0.3]); };
    if (l.open === 'site' && l.grand) { drawBigPark(c, l, l.grand, l.hg, { F, B, spots, lights, colliders, segs, pipe, gray }); nPark++; continue; } // 큰 공원
    if (l.open === 'site') { drawPark(c, l, { F, B, spots, lights, colliders, segs, pipe, gray, blr: blk.get(l.bk).bl.ring, cutAt: (m, u, n) => parkCut(c, blk.get(l.bk).bl, m, u, n) }); nPark++; continue; } // 동네 공원
    if (l.open === 'work') { // 공사장: 둘레에 흰 철판 가림막(仮囲い, 법은 1.8m 이상, 보통 3m), 길 쪽 가장 긴 변에 주름 문. 50cm 판 이음매는 길 쪽에만
      const ring = l.gpoly || l.poly, ccw = ringArea(ring) > 0, blr = blk.get(l.bk).bl.ring, m = ring.length, Hw = 3, wht = lin('#d9dcdc'), seam = lin('#aab0b2'), kick = lin('#7e8486'), gate = lin('#d3d6d5'), alu = lin('#959b9e'), E = [];
      for (let i = 0; i < m; i++) { const a = ring[i], q = ring[(i + 1) % m], L = Math.hypot(q[0] - a[0], q[1] - a[1]); if (L < 0.3) continue; const u = [(q[0] - a[0]) / L, (q[1] - a[1]) / L], n = ccw ? [u[1], -u[0]] : [-u[1], u[0]], mid = [(a[0] + q[0]) / 2, (a[1] + q[1]) / 2]; E.push({ a, q, L, u, n, mid, out: !pointInRing([mid[0] + n[0] * 0.4, mid[1] + n[1] * 0.4], blr) }); }
      const G0 = E.filter(e => e.out && e.L > 5).sort((x, y) => y.L - x.L)[0], y1 = CURB_H + Hw, planN = []; /* 「建築計画のお知らせ」를 건 길들 */
      for (const e of E) { const pt = (t, o) => [e.a[0] + e.u[0] * t - e.n[0] * (0.12 - o), e.a[1] + e.u[1] * t - e.n[1] * (0.12 - o)], gw = e === G0 ? Math.min(5.4, e.L - 1.2) : 0, g0 = (e.L - gw) / 2, W = gw ? [[0, g0], [g0 + gw, e.L]] : [[0, e.L]];
        for (const [t0, t1] of W) { const c = pt((t0 + t1) / 2, 0); B.obox(c, e.u, (t1 - t0) / 2, 0.025, CURB_H + 0.12, y1, wht); B.obox(c, e.u, (t1 - t0) / 2, 0.035, CURB_H, CURB_H + 0.12, kick); B.obox(c, e.u, (t1 - t0) / 2, 0.035, y1, y1 + 0.05, kick); if (e.out) for (let t = t0 + 0.5; t < t1 - 0.1; t += 0.5) B.vquad(pt(t - 0.018, 0.029), pt(t + 0.018, 0.029), CURB_H + 0.12, y1, seam); }
        if (gw) { // 바퀴 달린 접이 판문(キャスターパネルゲート): 폭 55cm쯤의 판을 지그재그로 잇는다. 판마다 알루미늄 테(위·가운데·아래 살과 세로 기둥), 바깥 꺾임에 바퀴. 높이 3m, 폭 1.8~6.3m(ゲート工業 Dシリーズ https://www.ipros.com/product/detail/2000057039/). 전에는 테 없는 잿빛 천처럼 보였다(2026-12-27)
          const k = 2 * Math.round(gw / 1.1), d = gw / k, o = j => (j % 2 ? 0.13 : -0.09), b0 = CURB_H + 0.1, t9 = y1 - 0.03;
          for (let j = 0; j < k; j++) { const t = g0 + d * j, a = [t, o(j)], b = [t + d, o(j + 1)]; for (const [p, q, s] of [[a, b, 1], [b, a, -1]]) { const P = (z, h) => pt(z[0], z[1] + s * h); B.vquad(P(p, 0), P(q, 0), b0, t9, gate); for (const [r0, r1] of [[b0, b0 + 0.05], [b0 + 1.42, b0 + 1.47], [t9 - 0.05, t9]]) B.vquad(P(p, 0.012), P(q, 0.012), r0, r1, alu); } }
          for (let j = 0; j <= k; j++) { const c = pt(g0 + d * j, o(j)); B.obox(c, e.u, 0.022, 0.022, b0 - 0.02, t9 + 0.01, alu); if (j % 2) B.obox(c, e.u, 0.045, 0.02, CURB_H, CURB_H + 0.09, kick); }
          for (const t of [g0, g0 + gw]) B.obox(pt(t, 0), e.u, 0.09, 0.09, CURB_H, y1 + 0.1, kick); }
        if (e.out && e.L > 5) { // 안내판(2026-12-28. 전에는 길 쪽도 빈 철판뿐이었다). 크기의 근거는 lots/parksigns.js. 건축 계획의 표지는 땅이 닿는 길마다 하나씩, 문 둘레에 나머지
          const hang = (t, w, h0, h, cell, box9) => { if (t - w / 2 < 0.25 || t + w / 2 > e.L - 0.25 || (gw && t + w / 2 > g0 - 0.12 && t - w / 2 < g0 + gw + 0.12)) return 0; if (box9) B.obox(pt(t, 0.042), e.u, w / 2, 0.012, CURB_H + h0, CURB_H + h0 + h, boardC); PS.board(pt(t, box9 ? 0.054 : 0.032), e.n, w, y0 + h0, y0 + h0 + h, cell); return 1; }, plan = t => { if (!planN.some(q => q[0] * e.n[0] + q[1] * e.n[1] > 0.7) && hang(t, 0.9, 1.05, 0.9, 'plan', 1)) planN.push(e.n); };
          if (gw) { const s = (l.seed & 1 ? 1 : -1), a = s > 0 ? g0 + gw : g0, b = s > 0 ? g0 : g0 + gw; hang(a + s * 0.75, 0.6, 1.35, 0.4, 'tachi'); plan(a + s * 1.95); hang(a + s * 2.85, 0.4, 1.25, 0.4, 'kyoka'); hang(a + s * 3.35, 0.35, 1.4, 0.25, 'rosai'); hang(a + s * 3.8, 0.35, 1.4, 0.25, 'kakunin'); hang(b - s * 0.95, 1.2, 2.2, 0.4, 'deiri'); hang(b - s * 0.75, 0.55, 0.16, 1.4, 'onegai', 1); if ((e.L - gw) / 2 > 4.4) hang(b - s * 3.1, 2.4, 2.1, 0.6, 'anzen'); }
          else { plan(e.L / 2); if (e.L > 9) hang(e.L * 0.25, 2.4, 2.1, 0.6, 'anzen'); } }
        segs.push([e.a, e.q]); }
      if (c.spec && c.spec.world) drawWork(c, l, { B, colliders, segs, lights }); B.dy = 0; continue;
    }
    if (l.open === 'vacant' && !l.shopBit) {
      // 빈터: 길에 면한 변(바깥 0.4m가 블록 밖)마다 낮은 말뚝과 로프·쇠사슬. 네모 필지는 가끔 「売地」
      if (l.bare > BARE.steep) { nVac++; B.dy = 0; continue; } /* 비탈로 남은 땅: 줄도 판도 없다(lots/yard.js bareSlope) */ const fn9 = B.fn; if (l.slopeH) { B.fn = (x, y) => l.slopeH([x, y]) - CURB_H; B.dy = 0; }
      const ring = l.poly, ccw = ringArea(ring) > 0, blr = blk.get(l.bk).bl.ring, m = ring.length, chain = r() >= PARKS.rope;
      for (let i = 0; i < m; i++) {
        const a = ring[i], q = ring[(i + 1) % m], L = Math.hypot(q[0] - a[0], q[1] - a[1]); if (L < 0.8) continue;
        const u = [(q[0] - a[0]) / L, (q[1] - a[1]) / L], n = ccw ? [u[1], -u[0]] : [-u[1], u[0]], mid = [(a[0] + q[0]) / 2, (a[1] + q[1]) / 2]; // n: 바깥쪽
        if (pointInRing([mid[0] + n[0] * 0.4, mid[1] + n[1] * 0.4], blr)) continue;
        sag([a[0] + u[0] * 0.25 - n[0] * 0.25, a[1] + u[1] * 0.25 - n[1] * 0.25], [q[0] - u[0] * 0.25 - n[0] * 0.25, q[1] - u[1] * 0.25 - n[1] * 0.25], 0.55, chain);
      }
      B.fn = fn9; if (rect && !l.slopeH && r() < PARKS.uri && w >= 4) { board(w * (0.3 + 0.4 * r()), 0.9, 0.9, 0.56, 0.75, 'uri'); nUri++; }
      nVac++; B.dy = 0; continue;
    }
    if ((!rect || l.wide) && l.open === 'monthly' && c.spec && c.spec.world) nParked += polyPark(l);
    const P = l.park; if (!P || !rect) { B.dy = 0; continue; }
    const coin = l.open === 'coin', fill = coin ? PARKS.coin : PARKS.monthly;
    // 칸: 차 멈춤(차 뒤쪽), 코인파킹은 잠금판, 월극 주차장은 번호판
    const rp = mulberry32((l.seed ^ 0x51ca) >>> 0), order = P.stalls.map((s, i) => i);
    for (let i = order.length - 1; i > 0; i--) { const k = Math.floor(rp() * (i + 1)); [order[i], order[k]] = [order[k], order[i]]; }
    const pf = at(w / 2, 0), gap9 = c.spec && c.spec.world ? Math.abs(c.Gp(pf, CURB_H) - y0) : 0, want = gap9 > 0.6 ? 0 : Math.round(P.stalls.length * (fill[0] + (fill[1] - fill[0]) * rp())) /* 길과 60cm 넘게 높이가 다르면 차가 못 드나든다: 세워 둔 차 없음 */, taken = new Set(order.slice(0, want));
    // 앞뒤 두 줄(縦列)은 길이 9~10m의 칸 하나를 한 집이 쓴다(실제 월극 주차장 구획도: at-parking.jp 331860 「縦列駐車 9.1m」). 뒤에 차가 있으면 앞은 셋에 둘 비워 둔다(2026-12-27, 예오스: 안쪽 차는 어떻게 빼냐). 몫은 Claude의 어림
    if (P.rows === 2) for (let k = 0; k < P.n; k++) if (taken.has(k) && taken.has(k + P.n) && rp() < 0.67) taken.delete(k);
    P.stalls.forEach((st, i) => {
      const cc = at(st.u, st.v), d = wd(st.d), side = [-d[1], d[0]], back = k => [cc[0] - d[0] * k, cc[1] - d[1] * k], full = taken.has(i);
      if (coin) {
        B.obox(back(1.78), side, 0.82, 0.08, CURB_H, CURB_H + 0.1, stopC); // 차 멈춤 막대
        const fp = back(0.05); B.obox(fp, d, 0.5, 0.36, CURB_H, CURB_H + 0.035, darkC); for (const sg of [-1, 1]) B.obox([fp[0] + d[0] * sg * 0.47, fp[1] + d[1] * sg * 0.47], side, 0.36, 0.03, CURB_H + 0.035, CURB_H + 0.045, yel); // 잠금판 틀
        if (full) B.obox(back(0.15), d, 0.3, 0.3, CURB_H + 0.035, CURB_H + 0.2, lin('#4b4e53')); // 올라온 판(차 밑)
      } else {
        if (!st.front) for (const sg of [-1, 1]) B.obox([back(1.78)[0] + side[0] * sg * 0.5, back(1.78)[1] + side[1] * sg * 0.5], side, 0.3, 0.08, CURB_H, CURB_H + 0.11, blockC); // 콘크리트 블록 둘
        // 번호판: 칸 뒤 말뚝(밑 95cm라 차 너머로 보인다). 縦列(앞뒤 두 줄)은 뒷줄 뒤에만, 세로줄 번호(앞줄은 같은 번호를 같이 쓴다)
        const np = back(2.32), num = st.col || i + 1;
        if (!st.front) { B.cyl(np, CURB_H, CURB_H + 1.15, 0.025, 0.025, 5, gray); B.obox(np, side, 0.14, 0.012, CURB_H + 0.95, CURB_H + 1.15, boardC); PS.board([np[0] + d[0] * 0.013, np[1] + d[1] * 0.013], d, 0.25, y0 + 0.96, y0 + 1.14, 'n' + (((num - 1) % 16) + 1)); colliders.push([np[0], np[1], 0.06]); }
      }
      if (full) { parked.push({ x: cc[0], y: cc[1], h: Math.atan2(d[1], d[0]), z: y0, k: rp() }); nParked++; for (const k of [-1.45, 0, 1.45]) colliders.push([cc[0] + d[0] * k, cc[1] + d[1] * k, 0.9]); }
    });
    if (paved(l) && c.PT) { const seen9 = new Set(), y9 = y0 + 0.008; for (const st of P.stalls) { if (!st.mid) continue; const cc = at(st.u, st.v), d = wd(st.d), sd9 = [-d[1], d[0]]; // 가운데 줄들의 흰 줄: 바닥 그림(fx/floor.js 10)은 양쪽 끝 줄만 그린다
      for (const g of [-1, 1]) { const m = [cc[0] + (sd9[0] * g * PARKL.sw) / 2, cc[1] + (sd9[1] * g * PARKL.sw) / 2], key = m.map(v => v.toFixed(1)).join(); if (seen9.has(key)) continue; seen9.add(key); const v = (k, o) => [m[0] + d[0] * k + sd9[0] * o, m[1] + d[1] * k + sd9[1] * o, y9, [3, k + 2.5, o, 99], [0, 0, 0, 0]]; c.PT.quad(v(-2.5, -0.05), v(2.5, -0.05), v(2.5, 0.05), v(-2.5, 0.05)); } } }
    nStall += P.stalls.length;
    // 설비 자리: 코인파킹은 정산기(안쪽 끝), 자판기는 바깥 끝부터. 설비 자리가 없는 코인파킹은 정산기를 줄 뒤에
    let pay = null, vendLen = 0, sgn = 1;
    if (P.eq) { const E = Math.abs(P.eq.inner - P.eq.outer); sgn = Math.sign(P.eq.inner - P.eq.outer) || 1; if (coin && E >= 0.6) pay = [P.eq.inner - sgn * 0.33, 0.55]; vendLen = E - (coin ? 0.75 : 0.1); }
    if (coin && !pay && P.lay === 'front' && D >= 6.6) pay = [P.mir ? w - 0.6 : 0.6, 5.95]; // 앞에 자리가 없으면 칸 줄 뒤에서 칸을 본다
    if (vendLen >= 0.9) {
      const vr = vend.row(at(P.eq.outer + sgn * 0.08, 0.98), [l.t[0] * sgn, l.t[1] * sgn], l.n, vendLen, y0, r, 1 + Math.floor(r() * 3));
      if (vr) { vr.light.n = vr.n; vr.light.park = true; lights.push(vr.light); for (let i = 0; i < 4; i++) segs.push([vr.box[i], vr.box[(i + 1) % 4]]); nParkVend += vr.n; }
    }
    if (coin) {
      if (pay) { // 정산기: 길(앞)을 본다. 앞판(「精算機」, 화면)은 밤에 빛나고 위에 작은 등
        const mp = at(pay[0], pay[1]), f = l.n; // 줄 뒤의 정산기도 칸(길 쪽)을 본다
        B.obox(mp, l.t, 0.26, 0.18, CURB_H, CURB_H + 1.45, machC, darkC); B.obox(mp, l.t, 0.29, 0.21, CURB_H + 1.45, CURB_H + 1.52, darkC);
        B.aux = -11; B.obox([mp[0], mp[1]], l.t, 0.06, 0.06, CURB_H + 1.52, CURB_H + 1.62, lin('#ffb347')); B.aux = 0;
        PS.board([mp[0] + f[0] * 0.18, mp[1] + f[1] * 0.18], f, 0.4, y0 + 0.62, y0 + 1.42, 'pay', true);
        colliders.push([mp[0], mp[1], 0.35]); lights.push({ a: mp, b: mp, h: 1.55, kind: 'globe' });
      }
      // P 간판: 앞 변의 정산기 쪽 끝 기둥 위(정산기가 없으면 설비 자리 반대쪽 끝), 길을 따라 양면
      const su = P.eq ? P.eq.outer : P.mir ? w - 0.35 : 0.35, spp = at(su + (su < w / 2 ? 0.1 : -0.1), 0.22), sh = 2.9;
      B.cyl(spp, CURB_H, CURB_H + sh - 0.7, 0.05, 0.045, 6, gray); B.aux = -11; B.obox(spp, l.n, 0.33, 0.06, CURB_H + sh - 0.8, CURB_H + sh, yel); B.aux = 0;
      for (const sg of [-1, 1]) { const f = [l.t[0] * sg, l.t[1] * sg]; PS.board([spp[0] + f[0] * 0.06, spp[1] + f[1] * 0.06], f, 0.62, y0 + sh - 0.79, y0 + sh - 0.01, 'coinP', true); }
      colliders.push([spp[0], spp[1], 0.12]); lights.push({ a: spp, b: spp, h: sh - 0.4, kind: 'globe' });
      rail(at(0.15, 0.4), at(0.15, D - 0.15), [0.45, 0.8]); rail(at(0.15, D - 0.15), at(w - 0.15, D - 0.15), [0.45, 0.8]); rail(at(w - 0.15, D - 0.15), at(w - 0.15, 0.4), [0.45, 0.8]);
      if (l.bigPark || mulberry32((l.seed ^ 0x3c1d) >>> 0)() < PARKS.lamp) { const lp = at(w / 2, D - 0.6), lh = 4.2; nLamp++; B.cyl(lp, CURB_H, CURB_H + lh, 0.055, 0.045, 6, gray); B.aux = -11; B.obox(lp, l.t, 0.2, 0.2, CURB_H + lh, CURB_H + lh + 0.25, lin('#ffe6c4')); B.aux = 0; lights.push({ a: lp, b: lp, h: lh, kind: 'globe' }); colliders.push([lp[0], lp[1], 0.12]); }
      coinN.push(P.stalls.length); nCoin++;
    } else {
      // 자갈 주차장은 칸을 노랑·검정 로프로 나눈다(땅에 붙여 핀으로 박는다)
      if (!paved(l) && c.lace) { const seenL = new Set(); for (const st of P.stalls) { const cc = at(st.u, st.v), d = wd(st.d), sd = [-d[1], d[0]]; for (const g of [-1, 1]) { const m = [cc[0] + sd[0] * g * PARKL.sw / 2, cc[1] + sd[1] * g * PARKL.sw / 2], key = m.map(v => v.toFixed(1)) + ''; if (seenL.has(key)) continue; seenL.add(key); const pt9 = k => { const p = [m[0] + d[0] * (-2.4 + 0.8 * k), m[1] + d[1] * (-2.4 + 0.8 * k)]; return [p, (c.apronAt?.(l, p) ?? y0) + 0.012]; }; for (let k = 0, a = pt9(0); k < 6; k++) { const b = pt9(k + 1); c.lace.rope(a[0], b[0], a[1], b[1], 0.014, true); a = b; } /* 어귀의 비탈을 따라 */ } } }
      // 월극 주차장 판: 뒤 변에서 길을 본다(앞 변은 칸 입구라 막지 않는다). 밑이 1m라 세워 둔 차 너머로 보인다. side·both는 통로 끝
      const aki = r() < PARKS.aki, bu = P.lay === 'side' ? (P.mir ? w - 7.05 : 7.05) : w / 2;
      board(Math.max(0.7, Math.min(w - 0.7, bu)), D - 0.35, 1.1, aki ? 0.52 : 0.42, 1.0, aki ? 'getsuAki' : 'getsu');
      if (r() < PARKS.chain) { const h = 0.5; sag(at(0.2, 0.6), at(0.2, D - 0.2), h, true); sag(at(0.2, D - 0.2), at(w - 0.2, D - 0.2), h, true); sag(at(w - 0.2, D - 0.2), at(w - 0.2, 0.6), h, true); }
      nMon++;
    }
    B.dy = 0;
  }
  c.parkSigns = PS;
  Object.assign(c, { vend, spots, parked, openStats: { 공원: nPark, 월극: nMon, 코인파킹: nCoin, 코인파킹등: nLamp, 빈터: nVac, 売地: nUri, 코인파킹칸: coinN, 코인파킹자판기: nParkVend, 주차칸: nStall, 세워둔차: nParked } });
}
