// 길 시설물(2026-12-12에 netmap.js에서 나눴다): 가로등·방범등·전봇대, 전선, 신호등, 가드파이프·볼라드·계단길 난간.
// district.js의 netSteps가 순서대로 부른다(난수 순서가 같아야 같은 도시가 나온다). c = 구간들이 주고받는 묶음. 수치와 색은 Claude가 정했다(예오스가 정한 값은 주석에 따로 적었다).
import { serviceSpot } from '../lots/gear.js';
import { overFly } from './flyover.js';
import { lin, mulberry32, pointInRing } from '../../src/util.js';
import { CURB_H, carrDist, sigMain } from './roadnet.js'; import { cwDrop } from './cwramp.js';
import { LBatch } from '../city/terrain.js';
import { Kit, signalPole, NAMES } from '../props/roadkit.js'; import { crossPlate } from './townplates.js';
import { LIGHT, WIRES, NOBOX, pickPole } from '../props/lod90.js'; import { lampsOf, wireSide } from './curbside.js';

/** 가로등(A·B 보도), 방범등(6m 길·골목), 전봇대 */
export function streetLamps(c) {
  const { B, Gp, lights, colliders, N, net, fp, inBr, far, seed } = c, inRail = c.inRail || (() => false);

  // ── 가로등: A·B의 보도, 양쪽을 엇갈리게. 모양은 기존 거리의 가로등과 같다(간선은 조금 높고 팔이 길다) ──
  const gray = lin('#5d636b'), LAMP = lin('#ffe2b4');
  // 새 도시: 1990~2000년대 모양(props/lod90.js). 길 물건의 자리만 적고 그리기는 도시가 묶어서 한다. +x가 길 쪽
  const L9 = { lampA: 30, lampB: 22, bohan: 28, bohanPost: 28 }; // 바닥에 굽는 빛이 닿는 반경(m). 나머지는 fx/floor.js KIND
  const P90 = (c.P90 = c.mats?.p90 && c.spec?.world && !far ? [] : null), put = (n, p, u, z, m = 1, R = L9[n]) => { P90.push({ n, x: p[0], y: p[1], z, ry: Math.atan2(u[1], u[0]) }); const L = LIGHT[n]; if (!L) return; const tip = [p[0] + u[0] * L.reach, p[1] + u[1] * L.reach]; lights.push({ a: tip, b: tip, h: L.h, gy: z, kind: n[0] === 'l' ? 'lamp' : 'bohan', col: L.col, k: (L.k || 1) * m, R, ...(n[0] === 'b' ? { hk: 1.1 } : {}), tone: n === 'lampA' ? 1 : n === 'lampB' ? 2 : 3 }); }; c.put90 = P90 ? put : null;
  const lamp = (p, u, h, reach, half = 8) => {
    if (P90) { const m = h > 7 ? Math.min(2.6, Math.max(1, half / 8)) : 1; put(h > 7 ? 'lampA' : 'lampB', p, u, Gp(p) + CURB_H, m, h > 7 ? Math.min(42, 30 + 1.1 * Math.max(0, half - 8)) : undefined); /* 넓은 간선일수록 센 등을 단다(노면 밝기의 기준은 폭과 상관없이 같다. 2026-12-28: 폭 30m가 넘는 큰길이 2차로의 절반 밝기였다) */ colliders.push([p[0], p[1], 0.2]); return; }
    const tip = [p[0] + u[0] * reach, p[1] + u[1] * reach], gy = (B.dy = Gp(p));
    B.cyl(p, CURB_H, h, 0.085, 0.06, 6, gray);
    B.obox([p[0] + u[0] * reach / 2, p[1] + u[1] * reach / 2], u, reach / 2 + 0.03, 0.035, h - 0.2, h - 0.12, gray);
    B.obox(tip, u, 0.38, 0.15, h - 0.32, h - 0.14, gray);
    B.aux = -11; B.obox(tip, u, 0.3, 0.1, h - 0.36, h - 0.32, LAMP); B.aux = 0;
    lights.push({ a: tip, b: tip, h: h - 0.36, gy, kind: 'lamp' }); colliders.push([p[0], p[1], 0.2]); B.dy = 0;
  };
  const world9 = !!c.spec?.world; // 등 키보다 3m 넘게 높은 고가(역 둘레의 23m짜리) 밑에는 가로등이 선다(2026-12-27: 그 밑 네거리가 통째로 캄캄했다)
  for (const s of far ? [] : N.segs) {
    if (!s.w) continue;
    const big = s.cls === 'A', gap = big ? 30 : 36;
    const spots9 = world9 ? lampsOf(net, fp, carrDist).all.filter(q => q.s === s) : [1, -1].flatMap(g => { const o = []; for (let t = s.s0 + 5 + (g > 0 ? 0 : gap / 2); t < s.s1 - 3; t += gap) o.push({ g, t }); return o; });
    for (const { g, t } of spots9) { const p = fp(s, t, g * (s.c + 0.55)); if (!inBr(p, 0.8) && !inRail(p, 2.5, world9 ? (big ? 11.5 : 9.5) : 1e9)) lamp(p, [-g * s.n[0], -g * s.n[1]], big ? 8.2 : 6.3, big ? 2.1 : 1.45, s.c); }
  }
  if (P90) { const mine9 = new Set(N.juncs.map(j => j.nd)); for (const q of lampsOf(net, fp, carrDist).corner) if (mine9.has(q.nd) && !inBr(q.p, 0.8) && !inRail(q.p, 2.5, q.main ? 11.5 : 9.5)) { if (q.low) { const D9 = c.built?.doors || [], bad = p => D9.some(d => Math.hypot(p[0] - (d.p0[0] + d.p1[0]) / 2, p[1] - (d.p0[1] + d.p1[1]) / 2) < Math.hypot(d.p1[0] - d.p0[0], d.p1[1] - d.p0[1]) / 2 + 0.9); if (bad(q.p)) for (const t of [1, 2, -1, 3, 4]) { const p = [q.p[0] + q.low[0] * t, q.p[1] + q.low[1] * t]; if (!bad(p) && carrDist(net, p[0], p[1], 1) > 0.25) { q.p = p; break; } } } put(q.main ? 'lampA' : 'lampB', q.p, q.u, Gp(q.p) + (q.low ? 0 : CURB_H), [2.2, 2, 3.4][q.main], [26, 34, 42][q.main]); colliders.push([q.p[0], q.p[1], 0.2]); } } // 교차로 조명(roads/curbside.js)
  // ── 방범등(防犯灯, 2026-12-11. 예오스: 골목길에 가로등이 없어서 너무 어둡다): 6m 길(C)과 4m 골목(D), 블록 안 뒷골목 ──
  // 생활도로에는 가로등 대신 방범등이 전봇대나 전용 기둥에 달린다. 높이 4.5m 이상(야오시 기준), 20VA급 LED는 30m 간격이면 방범등 조도 B급(샤프 DL-E22VA 자료).
  // 여기서는 전용 기둥(높이 4.8m, 팔 0.6m)을 길 가장자리 안쪽 0.25m에 한쪽으로만 28m 간격으로 세운다. 빛은 낮은 흰빛(昼白色)으로 가로등보다 약하고 좁다.
  // 간격·높이·모양·밝기·어느 쪽에 세울지는 Claude가 정했다(예오스 결정 아님)
  const BOHAN = lin('#eef3ff'), steel = lin('#8b9096');
  const bohan = (p, u, onPole = false) => { // onPole: 전봇대에 단다(기둥은 전봇대가 있으니 팔과 등만)
    if (P90) { put(onPole ? 'bohan' : 'bohanPost', p, u, Gp(p)); if (!onPole) colliders.push([p[0], p[1], 0.18]); return; }
    const h = 4.8, reach = onPole ? 0.75 : 0.6, tip = [p[0] + u[0] * reach, p[1] + u[1] * reach], gy = (B.dy = Gp(p));
    if (!onPole) B.cyl(p, 0, h + 0.15, 0.075, 0.06, 6, steel);
    B.obox([p[0] + u[0] * reach / 2, p[1] + u[1] * reach / 2], u, reach / 2 + 0.03, 0.03, h - 0.04, h + 0.02, steel);
    B.obox(tip, u, 0.24, 0.09, h - 0.1, h + 0.02, steel);
    B.aux = -6; B.obox(tip, u, 0.2, 0.07, h - 0.12, h - 0.1, BOHAN); B.aux = 0;
    lights.push({ a: tip, b: tip, h: h - 0.12, gy, kind: 'bohan' }); if (!onPole) colliders.push([p[0], p[1], 0.18]); B.dy = 0;
  };
  // ── 전봇대와 전선(2026-12-11. 예오스: 모든 길 한쪽, 약 30m마다. 집마다 들어가는 인입선까지. 방범등은 전봇대에 단다) ──
  // 전봇대는 길 한쪽(길마다 해시로 정한 쪽)에 선다. 큰길·2차로(A·B)는 보도의 연석 쪽, 가로등과 가로등 사이. 6m 길·골목(C·D)은 길 가장자리 안쪽 0.25m, 구간에 고르게.
  // 6m 길·골목의 전봇대에는 방범등을 단다(전에는 전용 기둥). 전봇대가 없는 블록 안 뒷골목은 전용 기둥 그대로.
  // 모양은 예전 거리의 전봇대(streetparts.js utilityPole)와 같다. 다만 가로대를 길에 직각으로 돌린다. 변압기는 넷에 하나쯤.
  // 간격·자리·변압기 비율은 Claude가 정했다(예오스 결정 아님)
  const pconc = lin('#8e8f8c'), POLE_W = P90 ? WIRES : [[-0.85, 10.17, 0.55], [0, 10.17, 0.55], [0.85, 10.17, 0.55], [-0.6, 9.35, 0.6], [0.6, 9.35, 0.6], [0.15, 7.0, 0.8]]; // [가로대 위 자리, 높이, 30m 처짐]
  const poles = [], prng = mulberry32(seed * 977 + 31), arng = mulberry32(seed * 1409 + 57);
  const pole = (s, t, a, nd) => {
    if (P90) { // 광고: 2004년 도쿄전력 구역에서 열에 하나쯤(68만/600만). 큰길은 규제로 거의 못 단다
      const p = fp(s, t, a), sg = a > 0 ? -1 : 1, ax = [s.n[0] * sg, s.n[1] * sg], gy = Gp(p) + (s.w ? CURB_H : 0), trans = prng() < 0.25, r = [arng(), arng()]; put(pickPole(trans, { A: 0, B: 0.12, C: 0.14, D: 0.06 }[s.cls] ?? 0, r), p, ax, gy); colliders.push([p[0], p[1], 0.25]); const P = { p, gy, ax, s, t, a, nd, drops: 0, it: P90[P90.length - 1], col: colliders[colliders.length - 1] }; poles.push(P); return P; }
    const p = fp(s, t, a), gy = Gp(p), base = s.w ? CURB_H : 0, ax = s.n; B.dy = gy;
    B.cyl(p, base, 11, 0.17, 0.12, 8, pconc);
    B.obox(p, ax, 0.95, 0.05, 10.05, 10.17, gray); B.obox(p, ax, 0.7, 0.04, 9.25, 9.35, gray);
    const trans = prng() < 0.25; if (trans) B.cyl([p[0] + s.d[0] * 0.45, p[1] + s.d[1] * 0.45], 7.4, 8.6, 0.27, 0.27, 8, lin('#9a9c98'));
    B.dy = 0; colliders.push([p[0], p[1], 0.25]);
    const P = { p, gy, ax, s, t, nd, drops: 0 }; poles.push(P); return P;
  };
  // 새 도시(2026-12-24, 예오스: 이 전봇대 둘은 왜 서로 연결이 안 돼 있나): 전에는 길 조각마다 해시로 쪽을 골라서, 조금만 굽어도 전봇대가 길을 건너뛰고 줄이 끊겼다. 구획 경계에서도 끊겼다.
  //   쪽은 길의 방향으로 정한다(늘 북쪽 보도. 굽은 길에서도 안 바뀌고 어느 구획에서 셈해도 같다). 옆 구획의 전봇대도 자리만 셈해서 경계를 넘어 잇는다
  const world = !!(c.spec && c.spec.world), SQ9 = (world && c.spec.world.squares) || [], ring9 = s => SQ9.some(q => { const [u, v] = q.uv([(s.e.a.p[0] + s.e.b.p[0]) / 2, (s.e.a.p[1] + s.e.b.p[1]) / 2]); return Math.abs(u) < q.hw + 1 && v > q.near - 1 && v < q.far + 1; }) /* 역 앞 광장 둘레 길에는 전봇대가 없다(2026-12-26: 역 이름을 가렸다) */, noPole = s => { const tg = s.e.tag; return s.s1 - s.s0 < 9 || ring9(s) || !!(tg && (tg.bridge || tg.shop?.kind === 'roof' || (tg.rail && (tg.clear || tg.cross === 'over')))); };
  const poleSpots = s => { const g = wireSide(s), o = [], span = s.s1 - s.s0; if (noPole(s)) return o; if (s.w) { const gap = s.cls === 'A' ? 30 : 36, n = Math.max(1, Math.round(span / gap)), LS = world ? lampsOf(c.net, fp, carrDist).all.filter(q => q.s === s) : []; for (let k = 0; k < n; k++) { let t = s.s0 + (span * (k + 0.5)) / n; for (const q of LS) if (q.g === g && Math.abs(q.t - t) < 2.5) t = (t >= q.t ? q.t + 2.5 < s.s1 - 1 : q.t - 2.5 < s.s0 + 1) ? q.t + 2.5 : q.t - 2.5; /* 가로등과 겹치지 않게 */ const p = fp(s, t, g * (s.c + 0.55)); if (t > s.s0 + 1 && t < s.s1 - 1 && !inBr(p, 1.2) && !inRail(p, 1.5)) o.push([t, g * (s.c + 0.55)]); } } else { const n = Math.max(1, Math.round(span / 30)); for (let k = 0; k < n; k++) { let t = s.s0 + (span * (k + 0.5)) / n; const fl = s.cls === 'S' && s.e.fl; if (fl && fl.length > 1) { let b = 1e9, w = t; for (let i = 0; i + 1 < fl.length; i++) { const m = (fl[i].s1 + fl[i + 1].s0) / 2; if (Math.abs(m - t) < b && !o.some(q => Math.abs(q[0] - m) < 0.1)) { b = Math.abs(m - t); w = m; } } t = w; } /* 계단길에서는 계단 줄 사이의 참에(2026-12-28: 디딤판 한가운데에 서 있었다) */ if (!inRail(fp(s, t, g * (s.c - 0.25)), 0.5)) o.push([t, g * (s.c - 0.25)]); } } return o; };
  if (world && !far) { const mine = new Set(N.segs), gh = (c.ghosts = []); for (const s of c.net.segs) { if (mine.has(s)) continue; const L = poleSpots(s); L.forEach(([t, a], i) => { if (i && i < L.length - 1) return; const p = fp(s, t, a), sg = a > 0 ? -1 : 1; gh.push({ p, gy: Gp(p) + (s.w ? CURB_H : 0), ax: P90 ? [s.n[0] * sg, s.n[1] * sg] : s.n, s, t, ghost: true, ...(i ? {} : { end: s.e.a }), ...(i === L.length - 1 ? { end2: s.e.b } : {}) }); }); } }
  for (const s of far ? [] : N.segs) {
    const span = s.s1 - s.s0; if (span < 9) continue;
    const tg = s.e.tag; if (tg && (tg.bridge || (tg.rail && (tg.clear || tg.cross === 'over')))) continue; /* 묶음 4: 깎은 선로 위의 다리('over')도 같다 */ // 「선로」(3-2a, 예오스: 다리·철교·고가 위에는 전봇대·전선이 없다) 강 다리와 선로 밑을 지나는 길(굴다리·고가 밑)에는 전봇대를 안 세운다. 가로등은 그대로
    if (world) { const L = poleSpots(s), row = L.map(([t, a]) => { const P = pole(s, t, a); if (!s.w) { const g = Math.sign(a); bohan(P.p, [-g * s.n[0], -g * s.n[1]], true); if (P90) { P.it2 = P90[P90.length - 1]; P.lt = lights[lights.length - 1]; } } return P; }); if (row.length) { row[0].end = s.e.a; row[row.length - 1].end2 = s.e.b; } if (P90) row.forEach((P, i) => { const z = P.ax[1] * s.d[0] - P.ax[0] * s.d[1]; if (!row[i + (z > 0 ? 1 : -1)]) P.it.n = NOBOX[P.it.n] || P.it.n; }); s.poles = row; continue; }
    const g = (s.e.i * 2654435761 >>> 7) & 1 ? 1 : -1, row = [];
    if (s.w) { // 가로등은 이쪽(g)에 s0+5(g=1) 또는 s0+5+gap/2(g=-1)부터 gap마다 선다. 전봇대는 그 사이
      const gap = s.cls === 'A' ? 30 : 36; let t = s.s0 + 5 + (g > 0 ? 0 : gap / 2) + gap / 2; if (t - gap > s.s0 + 2) t -= gap;
      for (; t < s.s1 - 2; t += gap) if (!inBr(fp(s, t, g * (s.c + 0.55)), 1.2)) row.push(pole(s, t, g * (s.c + 0.55)));
    } else {
      const n = Math.max(1, Math.round(span / 30)), gap = span / n;
      for (let k = 0; k < n; k++) { const P = pole(s, s.s0 + gap * (k + 0.5), g * (s.c - 0.25)); row.push(P); bohan(P.p, [-g * s.n[0], -g * s.n[1]], true); }
    }
    if (row.length) { row[0].end = s.e.a; row[row.length - 1].end2 = s.e.b; }
    if (P90) row.forEach((P, i) => { const z = P.ax[1] * s.d[0] - P.ax[0] * s.d[1]; if (!row[i + (z > 0 ? 1 : -1)]) P.it.n = NOBOX[P.it.n] || P.it.n; }); // 접속함은 통신선에 매달린다: 그쪽에 이웃 전봇대가 없으면 접속함 없는 종류로
    s.poles = row;
  }
  if (world) c.polePts = c.net.segs.flatMap(s => (s.w ? [] : poleSpots(s).map(([t, a]) => fp(s, t, a)))); // 보도 없는 길의 전봇대 자리(먼 구획에서도 같게 셈한다): 건물이 문을 그 앞에 안 낸다(buildings/kit/build.js pole9)
  Object.assign(c, { POLE_W, poles, bohan, gray, addPole: P90 ? pole : null });
}

/** 문과 차고의 가운데와 반폭 */
const mouthsOf = built => { const D = built.doors.map(d => ({ p: [(d.p0[0] + d.p1[0]) / 2, (d.p0[1] + d.p1[1]) / 2], w: Math.hypot(d.p1[0] - d.p0[0], d.p1[1] - d.p0[1]) / 2 })); for (const l of built.lots) if (l.garage && l.o && l.t) { const u = (l.garage.u0 + l.garage.u1) / 2; D.push({ p: [l.o[0] + l.t[0] * u, l.o[1] + l.t[1] * u], w: (l.garage.u1 - l.garage.u0) / 2 }); } return D; };
/** 문과 차고 앞에 선 전봇대를 길을 따라 4m까지 비킨다(2026-12-27, 검사 도구가 찾음: 보도 없는 길에서 문 1,634개 가운데 31개의 0.85m 앞에 전봇대가 섰다). 전봇대는 건물보다 먼저 서므로 건물이 선 뒤에 부른다. 이웃 구획의 줄과 이어지는 끝 전봇대는 그쪽이 자리를 셈해 두었으므로 옮기지 않는다. 띄우는 폭은 Claude가 정했다 */
export function slidePoles(c) {
  const { poles, built, fp, Gp, N, net, far } = c; if (far || !c.P90 || !built) return; const mine = new Set(N.segs), inner = nd => net.segs.every(s => (s.e.a !== nd && s.e.b !== nd) || mine.has(s)); let n = 0;
  const D = mouthsOf(built);
  for (const P of poles) { const { s, t, a } = P; if (!s || s.w || !P.it || (P.end && !inner(P.end)) || (P.end2 && !inner(P.end2))) continue; const g = Math.sign(a), Z = []; for (const d of D) { const x = d.p[0] - s.o[0], y = d.p[1] - s.o[1], u = x * s.d[0] + y * s.d[1], v = (x * s.n[0] + y * s.n[1]) * g; if (v > s.c - 0.5 && v < s.c + 2.2 && Math.abs(u - t) < d.w + 5) Z.push([u - d.w - 0.45, u + d.w + 0.45]); }
    const free = x => x > s.s0 + 0.8 && x < s.s1 - 0.8 && !Z.some(z => x > z[0] && x < z[1]); if (free(t) || !Z.length) continue; let to = null; for (let k = 0.25; k <= 4 && to === null; k += 0.25) to = free(t + k) ? t + k : free(t - k) ? t - k : null; if (to === null) continue;
    const q = fp(s, to, a), dx = q[0] - P.p[0], dy = q[1] - P.p[1], gy = Gp(q), dz = gy - P.gy; globalThis.SLID?.push([P.p[0], P.p[1], q[0], q[1], s.n[0] * g, s.n[1] * g]); P.t = to; P.p[0] = q[0]; P.p[1] = q[1]; P.gy = gy; if (P.col) { P.col[0] += dx; P.col[1] += dy; } for (const o of [P.it, P.it2]) if (o) { o.x += dx; o.y += dy; o.z += dz; } if (P.lt) { P.lt.a[0] += dx; P.lt.a[1] += dy; if (P.lt.b !== P.lt.a) { P.lt.b[0] += dx; P.lt.b[1] += dy; } P.lt.gy += dz; } n++; }
  c.slid = n;
}

const ringD = (r, p) => { let m = 1e9; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], vx = b[0] - a[0], vy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / (vx * vx + vy * vy || 1))); m = Math.min(m, Math.hypot(p[0] - a[0] - vx * t, p[1] - a[1] - vy * t)); } return m; };
/** 전선: 전봇대끼리 잇는 선과 건물로 들어가는 인입선 */
export function overheadWires(c) {
  const { N, bridges, POLE_W, poles, built, seed, far } = c;
  // ── 전선: 같은 길의 이웃 전봇대끼리 여섯 가닥, 교차로를 건너 가장 가까운 전봇대끼리 두 가닥, 전봇대에서 건물로 인입선(引込線) ──
  // 인입선: 건물 문마다 앞쪽 24m 안의 가장 가까운 전봇대에서, 2층 높이쯤(3.2~5.4m)의 벽으로. 전봇대 하나에 다섯 가닥까지, 문 열에 하나는 안 잇는다. 수치는 Claude가 정했다
  const wp = [], wr = mulberry32(seed * 389 + 7);
  const at3 = (P, ox, h) => [P.p[0] + P.ax[0] * ox, P.gy + h, P.p[1] + P.ax[1] * ox]; // [x, 높이, y]
  // 건물을 뚫는 줄(2026-12-24, 예오스: 전선이 건물 뚫는다): 두 끝을 잇는 곧은 선이 건물 바닥 위를 그 높이로 지나면 잇지 않는다. 실제로도 건물 모퉁이를 가로질러 매지 않고 길 건너 전봇대로 돌아간다. 이웃 구획의 건물은 모른다
  const BB = (built?.bs || []).filter(b => b.ring && b.lot).map(b => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of b.ring) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); } return { b, lot: b.lot, r: b.ring, x0, x1, y0, y1, top: (b.lot.gy || 0) + CURB_H + (b.h || b.st?.h || b.lot.h || 6) + 0.4 }; }), /* 옆 구획이 임자인 블록: 그 건물을 모르므로 땅 안으로 0.8m 넘게 들어가는 줄은 안 잇는다(2026-12-25: 2m에서 줄임. 모퉁이 건물을 스쳤다) */ OB9 = c.spec.world ? c.net.blocks.filter(b => !N.blocks.includes(b) && !b.land && b.ring).map(b => b.ring) : [], blocked = (a, b, end = 0) => { for (const r of OB9) for (let k = 1; k < 20; k++) { const p = [a[0] + ((b[0] - a[0]) * k) / 20, a[2] + ((b[2] - a[2]) * k) / 20]; if (pointInRing(p, r) && ringD(r, p) > 0.8) return true; } const L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(2, Math.ceil(L / 0.8)), X0 = Math.min(a[0], b[0]), X1 = Math.max(a[0], b[0]), Y0 = Math.min(a[2], b[2]), Y1 = Math.max(a[2], b[2]); for (const q of BB) { if (q.x0 > X1 || q.x1 < X0 || q.y0 > Y1 || q.y1 < Y0) continue; for (let k = 0; k <= n; k++) { const t = k / n; if ((1 - t) * L < end) break; const z = a[1] + (b[1] - a[1]) * t - 4.6 * t * (1 - t); if (z < q.top && pointInRing([a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t], q.r)) return true; } } return false; };
  const wire = (a, b, sag) => { if (overFly(c.spec.flys, a, b)) return; const L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(4, Math.ceil(L / 2.2)); let q = a; for (let k = 1; k <= n; k++) { const t = k / n, r = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]; wp.push(q[0], q[1], -q[2], r[0], r[1], -r[2]); q = r; } };
  const wide = (a, b) => { const L = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, n = [-(b[2] - a[2]) / L, (b[0] - a[0]) / L]; return [0, 1.1, -1.1].some(o => blocked([a[0] + n[0] * o, a[1], a[2] + n[1] * o], [b[0] + n[0] * o, b[1], b[2] + n[1] * o])); }; // 완금 폭만큼 양옆 줄도 본다
  const hitB = (a, b) => { const L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.ceil(L / 0.8); for (const q of BB) { if (q.x0 > Math.max(a[0], b[0]) || q.x1 < Math.min(a[0], b[0]) || q.y0 > Math.max(a[2], b[2]) || q.y1 < Math.min(a[2], b[2])) continue; for (let k = 0; k <= n; k++) { const t = k / n, p = [a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t]; if (a[1] + (b[1] - a[1]) * t - 5.2 * t * (1 - t) < q.top && pointInRing(p, q.r)) return true; } } return false; }; // 길을 따라 가는 줄: 완금의 건물 쪽 가닥이 처마·간판 자리로 파고들면 그 가닥은 뺀다(2026-12-25)
  /** 전봇대 둘을 잇는 줄들. 곧게 이어지는 길이면 다, 옆길이면 세 가닥. 건물에 걸리는 가닥은 빼고, 한 가닥도 안 남으면 빈 목록(2026-12-28, 예오스: 전봇대에 전깃줄이 없네. 전에는 완금 폭만큼 양옆이 다 비어야 이어서, 벽 바로 옆에 선 전봇대는 열에 하나둘이 외톨이였다. 실제로는 벽 쪽을 비우고 길 쪽으로만 줄을 낸다) */
  const links = (P, R, d) => { const v = [(R.p[0] - P.p[0]) / d, (R.p[1] - P.p[1]) / d], on = s => Math.abs(v[0] * s.d[0] + v[1] * s.d[1]) > 0.8, thru = on(P.s) && on(R.s), m = P.ax[0] * R.ax[0] + P.ax[1] * R.ax[1] < 0 ? -1 : 1, out = []; for (const [ox, h, sg] of thru ? POLE_W : c.P90 ? [POLE_W[1], POLE_W[4], POLE_W[7]] : [POLE_W[1], POLE_W[5]]) { const a = at3(P, ox, h), b = at3(R, ox * m, h); if (!blocked(a, b)) out.push([a, b, sagOf(d, sg)]); } return out; };
  /** 그래도 이웃과 못 이은 전봇대: 제 길의 끝(갈림목 모퉁이)에 하나를 더 세워 꺾어 잇는다. 그것도 안 되면 전봇대는 없고, 방범등은 전용 기둥으로 선다. 자리와 거리는 Claude가 정했다 */
  const corners = (GR, root, shut) => {
    const D = mouthsOf(built), st = (c.poleStat = { 외톨이: 0, 모퉁이: 0, 없앰: 0 }), gone = new Set();
    for (const P of poles.slice()) {
      if (P.nb || !P.s || P.it === undefined) continue; st.외톨이++; const s = P.s; let best = null;
      if (!s.w) for (const nd of [s.e.a, s.e.b]) { if (shut(nd)) continue; const L = GR.get(root(nd)) || [], t = nd === s.e.a ? s.s0 + 0.7 : s.s1 - 0.7; if (Math.abs(t - P.t) < 3) continue;
        for (const g of [Math.sign(P.a), -Math.sign(P.a)]) { const a = g * (s.c - 0.25), q = c.fp(s, t, a); if (c.inBr(q, 1.2) || c.inRail(q, 1.5) || D.some(d => Math.hypot(d.p[0] - q[0], d.p[1] - q[1]) < d.w + 1.1) || poles.some(o => Math.hypot(o.p[0] - q[0], o.p[1] - q[1]) < 5)) continue;
          const T = { p: q, gy: c.Gp(q), ax: [-s.n[0] * g, -s.n[1] * g], s, t, a }, d0 = Math.hypot(q[0] - P.p[0], q[1] - P.p[1]), near = links(P, T, d0); if (!near.length) continue;
          for (const R of L) { if (R === P || R.s === s) continue; const d = Math.hypot(R.p[0] - q[0], R.p[1] - q[1]); if (d > 45 || d < 0.5) continue; const go = links(T, R, d); if (go.length && (!best || d + d0 < best.d)) best = { d: d + d0, T, near, go, R }; } } }
      if (best) { const T = c.addPole(s, best.T.t, best.T.a); T.nb = P.nb = best.R.nb = 1; T.it.n = NOBOX[T.it.n] || T.it.n; for (const w of [...best.near, ...best.go]) wire(...w); st.모퉁이++; continue; }
      gone.add(P); st.없앰++;
    }
    if (!gone.size) return; for (const P of gone) { c.P90.splice(c.P90.indexOf(P.it), 1); if (P.it2) P.it2.n = 'bohanPost'; else { const i = c.colliders.indexOf(P.col); if (i >= 0) c.colliders.splice(i, 1); } poles.splice(poles.indexOf(P), 1); if (P.s.poles) P.s.poles = P.s.poles.filter(q => q !== P); }
  };
  const sagOf = (L, s30) => Math.min(1.6, Math.max(0.08, s30 * (L / 30) ** 2));
  for (const s of N.segs) { const row = s.poles; if (!row) continue; for (let i = 0; i + 1 < row.length; i++) { const L = Math.hypot(row[i + 1].p[0] - row[i].p[0], row[i + 1].p[1] - row[i].p[1]), over = bridges.some(b => b.s === s && (row[i].t - b.t) * (row[i + 1].t - b.t) < 0); for (const [ox, h, sg] of POLE_W) if (!(over && h < (c.P90 ? 9 : 8)) && !(hitB(at3(row[i], ox, h), at3(row[i + 1], ox, h)))) { wire(at3(row[i], ox, h), at3(row[i + 1], ox, h), sagOf(L, sg)); row[i].nb = row[i + 1].nb = 1; } } } // 육교 위를 지나는 낮은 줄(7m)은 뺀다(난간 높이와 겹친다)
  const ends = new Map(); for (const P of poles) for (const nd of [P.end, P.end2]) if (nd) { if (!ends.has(nd)) ends.set(nd, []); ends.get(nd).push(P); }
  if (c.ghosts) { // 갈림목마다: 전봇대가 없는 짧은 토막으로 이어진 갈림목은 하나로 보고, 둘레의 전봇대를 가까운 것부터 다 이어지게 묶는다(45m까지). 곧게 이어지는 길이면 줄을 다, 옆길이면 세 가닥
    const up = new Map(), root = n => { while (up.has(n)) n = up.get(n); return n; }, shut = n => n.out.some(h => h.e.tag && h.e.tag.line === 'rail'); for (const s of c.net.segs) if (s.s1 - s.s0 < 9 && !(s.e.tag && s.e.tag.bridge) && !shut(s.e.a) && !shut(s.e.b)) { const a = root(s.e.a), b = root(s.e.b); if (a !== b) up.set(a, b); }
    const GR = new Map(); for (const P of [...poles, ...c.ghosts]) for (const nd of [P.end, P.end2]) if (nd && !shut(nd)) { const k = root(nd); GR.has(k) ? GR.get(k).push(P) : GR.set(k, [P]); }
    /* 줄은 가운데가 든 구획이 긋는다. 다만 그 구획은 우리 블록의 건물을 몰라서 모퉁이를 0.8m 넘게 가로지르면 안 긋는다: 건물을 아는 우리가 봐서 비었으면 우리가 긋는다(2026-12-28: 구획 경계의 전봇대가 외톨이가 됐다) */
    const own = c.spec.own || (() => true), cutMine = (a, b) => N.blocks.some(q => { if (q.land || !q.ring) return false; for (let k = 1; k < 20; k++) { const p = [a[0] + ((b[0] - a[0]) * k) / 20, a[2] + ((b[2] - a[2]) * k) / 20]; if (pointInRing(p, q.ring) && ringD(q.ring, p) > 0.8) return true; } return false; }); for (const L of GR.values()) { const Q = []; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { if (L[i].s === L[j].s) continue; const d = Math.hypot(L[i].p[0] - L[j].p[0], L[i].p[1] - L[j].p[1]); if (d < 45 && d > 0.5) Q.push([d, i, j]); } Q.sort((a, b) => a[0] - b[0]); const id = L.map((_, i) => i), f = i => (id[i] === i ? i : (id[i] = f(id[i])));
      for (const [d, i, j] of Q) { if (f(i) === f(j)) continue; const P = L[i], R = L[j]; const go = links(P, R, d); if (!go.length) continue; id[f(i)] = f(j); const me = own([(P.p[0] + R.p[0]) / 2, (P.p[1] + R.p[1]) / 2]); for (const w of go) { const mine = me || cutMine(w[0], w[1]); if (mine) wire(...w); if (mine || !OB9.some(r => { for (let k = 1; k < 20; k++) if (pointInRing([w[0][0] + ((w[1][0] - w[0][0]) * k) / 20, w[0][2] + ((w[1][2] - w[0][2]) * k) / 20], r)) return true; return false; })) P.nb = R.nb = 1; /* 옆 구획의 블록을 스치는 줄은 그쪽 건물에 걸려 안 그어질 수 있다: 이은 것으로 안 친다 */ } } }
    if (c.addPole && !far) corners(GR, root, shut);
    ends.clear(); }
  const joined = new Set();
  for (const list of ends.values()) for (const P of list) {
    let best = null, bd = 40; for (const Q of list) { if (Q.s === P.s) continue; const d = Math.hypot(Q.p[0] - P.p[0], Q.p[1] - P.p[1]); if (d < bd) { bd = d; best = Q; } }
    if (!best || wide(at3(P, 0, 8), at3(best, 0, 8))) continue; const k = poles.indexOf(P) < poles.indexOf(best) ? poles.indexOf(P) + ',' + poles.indexOf(best) : poles.indexOf(best) + ',' + poles.indexOf(P); if (joined.has(k)) continue; joined.add(k);
    for (const [ox, h, sg] of c.P90 ? [POLE_W[1], POLE_W[4], POLE_W[7]] : [POLE_W[1], POLE_W[5]]) wire(at3(P, ox, h), at3(best, ox, h), sagOf(bd, sg));
  }
  let drops = 0; const svc = (c.svc = new Map()), W9 = !!(c.spec.world && c.P90); // svc: 건물 → 인입선이 닿은 자리(lots/gear.js가 그 밑에 계량기를 단다)
  for (const dr of far ? [] : built.doors) {
    const lot = dr.lot; if (!lot || lot.kind === 'bar' || (wr() < 0.15 && !W9)) continue;
    const c = [(dr.p0[0] + dr.p1[0]) / 2 + dr.n[0] * 0.05, (dr.p0[1] + dr.p1[1]) / 2 + dr.n[1] * 0.05];
    let best = null, bd = 24; for (const P of poles) { if (P.drops >= 5) continue; const vx = P.p[0] - c[0], vy = P.p[1] - c[1], d = Math.hypot(vx, vy); if (d < bd && vx * dr.n[0] + vy * dr.n[1] > 0.8) { bd = d; best = P; } }
    if (!best) continue;
    const me9 = W9 ? BB.find(q => q.lot === lot && pointInRing([c[0] - dr.n[0] * 0.4, c[1] - dr.n[1] * 0.4], q.r)) : null; if (me9 && svc.has(me9.b)) continue; // 인입선은 건물에 하나(2026-12-28: 가게가 셋인 건물에 줄이 셋 들어갔다)
    if (me9) { const q = serviceSpot(me9.b, best.p); if (q) { const e = q.e, b9 = [e.p[0] + e.t[0] * q.x + e.n[0] * 0.095, lot.gy + q.h + 0.08, e.p[1] + e.t[1] * q.x + e.n[1] * 0.095]; if (!blocked(at3(best, 0.4, 7), b9, 0.3)) { svc.set(me9.b, { ...q, wired: true }); wire(at3(best, 0.395, 7.36 + 0.22 * (best.drops % 4)), b9, 0.12 + 0.006 * bd); best.drops++; drops++; continue; } } }
    const tl = Math.hypot(dr.p1[0] - dr.p0[0], dr.p1[1] - dr.p0[1]) || 1, tx = (dr.p1[0] - dr.p0[0]) / tl, ty = (dr.p1[1] - dr.p0[1]) / tl, sd = (best.p[0] - c[0]) * tx + (best.p[1] - c[1]) * ty > 0 ? 0.6 : -0.6;
    const hgt = Math.max(2.6, Math.min((lot.h || 6) - 0.7, 3.2 + wr() * 2.2)), b = [c[0] + tx * sd, (lot.gy ?? best.gy) + CURB_H + hgt, c[1] + ty * sd];
    { const me = BB.find(q => q.lot === lot && pointInRing([c[0] - dr.n[0] * 0.4, c[1] - dr.n[1] * 0.4], q.r)), a9 = at3(best, 0.4, 7); if (me) for (let k = 1; k < 40; k++) { const t = k / 40, p = [a9[0] + (b[0] - a9[0]) * t, a9[2] + (b[2] - a9[2]) * t]; if (pointInRing(p, me.r)) { b[1] = Math.max(b[1], a9[1] + (b[1] - a9[1]) * t); b[0] = p[0]; b[2] = p[1]; break; } } } // 문이 안으로 들어간 건물: 줄은 문 벽이 아니라 앞벽에 닿는다(2026-12-25: 윗층을 뚫고 문까지 갔다)
    if (blocked(at3(best, 0.4, 7), b, 0.3)) continue;
    wire(c.P90 ? at3(best, 0.395, 7.36 + 0.22 * (best.drops % 4)) : at3(best, 0.15, 7.0), b, 0.12 + 0.006 * bd); best.drops++; drops++; if (me9) svc.set(me9.b, null);
  }
  for (const [k, v] of svc) if (!v) svc.delete(k);
  Object.assign(c, { wp, drops });
}

/** 신호등: 큰 교차로의 A·B 갈래마다 하나 */
export function signals(c) {
  const { N, net, Gp, B, colliders, mats, mainV, far, built } = c;
  const DR9 = built?.doors || [], atDoor9 = p => DR9.some(d => { const x = p[0] - (d.p0[0] + d.p1[0]) / 2, y = p[1] - (d.p0[1] + d.p1[1]) / 2, v = x * d.n[0] + y * d.n[1]; return v > -0.1 && v < 1.6 && Math.abs(y * d.n[0] - x * d.n[1]) < Math.hypot(d.p1[0] - d.p0[0], d.p1[1] - d.p0[1]) / 2 + 0.45; }); // 가게 문 앞 1.6m

  // ── 신호등(「도시」): 큰 교차로(A·B 갈래 셋 이상)의 A·B 갈래마다 하나. 교차로를 지나 나가는 쪽 왼편 보도에 서서, 맞은편에서 오는 차를 본다 ──
  // 렌즈 묶음(main.js setSignals): 큰길 차 1~3, 옆길 차 4~6, 큰길을 건너는 사람 7·8, 옆길을 건너는 사람 9·10. 모양과 치수는 Claude가 정했다(기존 거리의 신호등을 본떴다)
  const SG = new LBatch(), sigNodes = [], KIT = mats.kit && c.spec && c.spec.world && !far ? new Kit() : null; c.KIT = KIT;
  if (mats.sig && mainV && !far) for (const j of N.juncs) {
    const nd = j.nd; if (!nd.sig) continue;
    const isMain = h => sigMain(nd, h, mainV), mv = nd.ax ? Math.abs(nd.ax[1]) > Math.abs(nd.ax[0]) : mainV(...nd.id.split('_').map(Number)), k = nd.out.length;
    sigNodes.push({ id: nd.id, p: nd.p, mv });
    const SIG = { g: '#33e0b0', y: '#ffb020', r: '#ff3424' }, gr = lin('#8a9097'), dk = lin('#22262b');
    const disc = (c, f, y, r, col) => { const u = [f[1], -f[0]]; for (let q = 0; q < 12; q++) { const a0 = (q / 12) * 6.2832, a1 = ((q + 1) / 12) * 6.2832; SG.tri([c[0], y, -c[1]], [c[0] + u[0] * Math.cos(a0) * r, y + Math.sin(a0) * r, -(c[1] + u[1] * Math.cos(a0) * r)], [c[0] + u[0] * Math.cos(a1) * r, y + Math.sin(a1) * r, -(c[1] + u[1] * Math.cos(a1) * r)], col); } };
    nd.out.forEach((h, i) => {
      if (h.e.cls === 'X' || h.e.C.rank > 1) return;
      const C = h.e.C, at = (t, o) => [nd.p[0] + h.d[0] * t + h.n[0] * o, nd.p[1] + h.d[1] * t + h.n[1] * o], o0 = C.carr + 0.55;
      // 「신호등 자리」(2026-12-20, 예오스): 4차로끼리 만나는 모퉁이는 연석 곡선이 길어 이 자리가 아직 차도 안일 때가 있었다(기둥의 2%, 최대 1.1m). 차도 끝에서 0.45m 떨어질 때까지 바깥으로 민다. 팔은 민 만큼 길어져 등은 제자리다
      let o = o0, p = at(h.cw + 4.6, o); while (o < o0 + 3 && carrDist(net, p[0], p[1], 1) < 0.45) { o += 0.05; p = at(h.cw + 4.6, o); } if (KIT && atDoor9(p)) for (const dt of [0.8, -0.8, 1.6, -1.6, 2.4]) { const q = at(h.cw + 4.6 + dt, o); if (!atDoor9(q) && carrDist(net, q[0], q[1], 1) > 0.4) { p = q; break; } } /* 모퉁이 가게의 문 바로 앞이면 길을 따라 옮긴다 */
      const gy = Gp(p, CURB_H), hy = 5.45, reach = Math.min(C.carr + 0.55 - 1.2, 4.2, C.fly ? C.carr + 0.55 - C.median / 2 - 0.9 : 9) + o - o0;
      const arm = [-h.n[0], -h.n[1]], face = [-h.d[0], -h.d[1]], hc = [p[0] + arm[0] * reach, p[1] + arm[1] * reach], g0 = isMain(h) ? 0 : 3;
      if (KIT) { // 새 도시: 1990~2000년대 전구식(props/roadkit.js). 자리·높이·묶음 번호는 같다. 기둥 앞(+z)이 오는 차 쪽
        const ry = Math.atan2(face[0], -face[1]), nb = nd.out[(i + 1) % k], pd = [[arm, isMain(h) ? 6 : 8]]; if (nb.e.cls !== 'X' && nb.e.C.rank <= 1) pd.push([nb.n, isMain(nb) ? 6 : 8]);
        KIT.gc = g0; KIT.at(p[0], gy, -p[1], ry); signalPole(KIT, { reach, name: c.spec?.world?.towns ? 'nameB' : nd.sigName ??= NAMES[Math.abs(Math.round(nd.p[0] * 7.3 + nd.p[1] * 3.1)) % 4], peds: pd.map(([v, gp]) => [Math.atan2(v[0], -v[1]) - ry, gp]) }); KIT.pop(); colliders.push([p[0], p[1], 0.2]); const T9 = c.spec?.world?.towns; if (T9) crossPlate(c, [hc[0] + face[0] * 0.07, hc[1] + face[1] * 0.07], face, gy + 4.95, (nd.sigLabel ??= T9.cross(nd.p[0], nd.p[1]))); /* 교차로 이름(roads/townplates.js) */ return;
      }
      B.dy = SG.dy = gy;
      B.cyl(p, 0, 0.4, 0.16, 0.14, 8, dk); B.cyl(p, 0.4, hy + 0.75, 0.12, 0.1, 8, gr);
      B.obox([p[0] + arm[0] * (reach + 0.75) / 2, p[1] + arm[1] * (reach + 0.75) / 2], arm, (reach + 0.75) / 2, 0.045, hy + 0.46, hy + 0.55, gr);
      B.obox(hc, arm, 0.64, 0.07, hy - 0.19, hy + 0.19, dk, gr);
      ['g', 'y', 'r'].forEach((c, q) => { const t = (q - 1) * 0.42, c0 = [hc[0] + arm[0] * t + face[0] * 0.078, hc[1] + arm[1] * t + face[1] * 0.078]; SG.aux = g0 + q + 1; disc(c0, face, hy, 0.14, lin(SIG[c])); B.obox([c0[0] + face[0] * 0.11, c0[1] + face[1] * 0.11], arm, 0.16, 0.11, hy + 0.13, hy + 0.16, dk); });
      // 보행 신호 둘: 이 갈래를 건너는 사람용(길 건너편을 본다), 왼쪽 옆 갈래를 건너는 사람용
      const g = nd.out[(i + 1) % k], heads = [[arm, isMain(h) ? 6 : 8]]; if (g.e.cls !== 'X' && g.e.C.rank <= 1) heads.push([g.n, isMain(g) ? 6 : 8]);
      for (const [fd, pg] of heads) {
        const q = [p[0] + fd[0] * 0.24, p[1] + fd[1] * 0.24], ax = [fd[1], -fd[0]], f = [q[0] + fd[0] * 0.118, q[1] + fd[1] * 0.118];
        B.obox(q, ax, 0.2, 0.11, 2.4, 3.3, dk, gr);
        for (const [h0, c] of [[2.88, 'r'], [2.48, 'g']]) { SG.aux = pg + (c === 'r' ? 2 : 1); SG.obox(f, ax, 0.11, 0.004, h0 + 0.04, h0 + 0.33, lin(SIG[c])); B.obox([f[0] + fd[0] * 0.07, f[1] + fd[1] * 0.07], ax, 0.18, 0.07, h0 + 0.36, h0 + 0.38, dk); }
      }
      colliders.push([p[0], p[1], 0.2]); B.dy = SG.dy = 0; SG.aux = 0;
    });
  }
  Object.assign(c, { SG, sigNodes });
}

/** 가드파이프·횡단방지책·볼라드, 계단길의 난간과 차막이 */
export function guards(c) {
  const { B, colliders, fp, inBr, Gp, segs, stairSegs, net, N, built, spec, far } = c;
  // ── 가드파이프·횡단방지책·볼라드(2026-12-11) ──
  // 예오스가 정한 것: 큰길(A)은 이어서, 2차로(B)는 교차로 앞만. 볼라드는 블록 안 뒷골목 입구에도. 색은 동네 연대로: 오래된 동네는 흰색, 새로 정비된 동네는 그레이베이지
  //   (국토교통성 「景観に配慮した防護柵の整備ガイドライン」 2004 이후 새로 세우는 것의 기본색. 흰 파이프는 그 전부터 남은 것)
  // 기준(국토교통성 「防護柵の設置基準」, 지자체 매뉴얼)에서 가져온 것: 횡단방지책 높이 0.7~0.8m, 같은 조건 구간은 이어 세운다, 끝은 바깥으로 꺾는다, 교차부 시야를 막지 않는다.
  //   볼라드 높이 70~85cm·지름 10~30cm(고베시), 횡단보도 범위 밖에 둔다·휠체어가 지나갈 1m(후지사와시).
  // Claude가 정한 것: 연석 안쪽 0.25m, 높이 0.8m. 모양은 제품 치수를 본뜸(2026-12-11 다듬음, 예오스: 가드파이프가 투박하다): 아래 fence() 설명.
  //   건널목 끝에서 1m 띄운다, 2차로는 신호 교차로 건널목 끝에서 18m, 기둥·가로등 둘레 0.25m를 비운다.
  //   볼라드: 높이 0.8m·지름 11cm. 신호 교차로 모퉁이 연석 곡선 위(건널목 범위 밖만), 뒷골목 입구 안쪽 0.5m에 하나나 둘(사이 1m 넘게).
  const eraAt = spec.era || (() => 0), FCOL = [lin('#e8eae6'), lin('#98938c')];
  let nFence = 0, nBol = 0; const bolN = { 모퉁이: 0, 건널목: 0, 골목: 0, 뺌: 0, 모퉁이후보: 0 };
  // 매끈한 관: 꺾은선 pts([x, 높이, y] 절대)를 따라 반지름 r의 고리를 잇는다. 법선을 고리마다 매끈하게(면마다 꺾이지 않게). caps: 양끝을 둥근 마개로
  // pts는 절대 높이. B.dy는 벽 무늬용 aBase로만 남긴다(2026-12-11 고침: 전에는 위치에서 B.dy를 빼서, 땅이 0이 아닌 곳에서 기둥·파이프가 그만큼 내려앉거나 떴다)
  const sweep = (pts, r, sides, col, caps = false) => {
    const n = pts.length; if (n < 2) return; const base = B.dy, rings = [];
    let prevN = null;
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], c = pts[Math.min(n - 1, i + 1)], t0 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], tl = Math.hypot(...t0), t = t0.map(v => v / tl);
      let n1 = prevN || (Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]); const k = n1[0] * t[0] + n1[1] * t[1] + n1[2] * t[2];
      n1 = [n1[0] - t[0] * k, n1[1] - t[1] * k, n1[2] - t[2] * k]; const l1 = Math.hypot(...n1); n1 = n1.map(v => v / l1); prevN = n1;
      const n2 = [t[1] * n1[2] - t[2] * n1[1], t[2] * n1[0] - t[0] * n1[2], t[0] * n1[1] - t[1] * n1[0]], ring = [];
      for (let q = 0; q <= sides; q++) { const an = (q / sides) * Math.PI * 2, ca = Math.cos(an), sa = Math.sin(an), nn = [n1[0] * ca + n2[0] * sa, n1[1] * ca + n2[1] * sa, n1[2] * ca + n2[2] * sa]; ring.push([[pts[i][0] + nn[0] * r, pts[i][1] + nn[1] * r, -(pts[i][2] + nn[2] * r)], [nn[0], nn[1], -nn[2]]]); }
      rings.push({ ring, t });
    }
    const tri = (A, Bv, C) => { B.p.push(...A[0], ...Bv[0], ...C[0]); B.n.push(...A[1], ...Bv[1], ...C[1]); for (let q = 0; q < 3; q++) { B.c.push(col[0], col[1], col[2]); B.l.push(B.aux); B.b.push(base); } if (B.tk) B.tk.push(r < 0.015 ? 2 : r < 0.06 ? 1 : 0); }; // 굵기 등급(city/terrain.js): 가드파이프는 기둥(11cm)까지 한 물건으로 친다
    for (let i = 0; i + 1 < n; i++) for (let q = 0; q < sides; q++) { const a = rings[i].ring[q], b = rings[i].ring[q + 1], c = rings[i + 1].ring[q + 1], d = rings[i + 1].ring[q]; tri(a, c, b); tri(a, d, c); }
    if (caps) for (const [ri, sg] of [[0, -1], [n - 1, 1]]) { // 반구 마개(고리 둘)
      const { ring, t } = rings[ri], P = pts[ri], tip = [[P[0] + t[0] * sg * r, P[1] + t[1] * sg * r, -(P[2] + t[2] * sg * r)], [t[0] * sg, t[1] * sg, -t[2] * sg]];
      const mid = ring.map(([pp, nn]) => { const m = [nn[0] * 0.7071 + t[0] * sg * 0.7071, nn[1] * 0.7071 + t[1] * sg * 0.7071, -nn[2] * 0.7071 + t[2] * sg * 0.7071]; return [[P[0] + m[0] * r, P[1] + m[1] * r, -(P[2] + m[2] * r)], [m[0], m[1], -m[2]]]; });
      for (let q = 0; q < sides; q++) { if (sg > 0) { tri(ring[q], mid[q + 1], ring[q + 1]); tri(ring[q], mid[q], mid[q + 1]); tri(mid[q], tip, mid[q + 1]); } else { tri(ring[q], ring[q + 1], mid[q + 1]); tri(ring[q], mid[q + 1], mid[q]); tri(mid[q], mid[q + 1], tip); } }
    }
  };
  // 선로·강 앞에서 막다른 길의 끝에는 가드파이프로 막는다(2026-12-24, 예오스: 길 끝은 또 왜 이래)
  const endGuards = () => { if (far || !spec || !spec.world) return; for (const s of N.segs) for (const [nd, t, g] of [[s.e.a, s.s0, -1], [s.e.b, s.s1, 1]]) { if (nd.real !== 1 || s.c < 1.6) continue; const o = [s.o[0] + s.d[0] * (t + g * 0.35), s.o[1] + s.d[1] * (t + g * 0.35)], q = [o[0] + s.d[0] * g * 14, o[1] + s.d[1] * g * 14]; if (!(spec.rails || []).some(r => r.pts.some(p => Math.hypot(p[0] - q[0], p[1] - q[1]) < (r.half || 6) + 8)) && !spec.world.overRiver(q[0], q[1])) continue; fence({ ...s, o, d: s.n, n: [s.d[0] * g, s.d[1] * g] }, -s.c + 0.25, s.c - 0.25, 0.01, 'gp', FCOL[0]); nFence++; } };
  const near0 = (p, r) => colliders.some(c => Math.hypot(c[0] - p[0], c[1] - p[1]) < c[2] + r);
  /** 연석을 따라 가는 울타리: 길 f의 t0~t1, 가로 자리 a(부호가 보도 쪽). 기둥·가로등 둘레는 비운다.
   *  'gp' 가드파이프(歩車道境界用 Gp-Cp-2E를 본뜸): 기둥 φ114.3(높이 0.8m, 둥근 머리) 2m 간격, 가로 파이프 φ48.6 셋을 차도 쪽에 붙인다(받침쇠), 4m마다 이음 고리, 끝은 둥근 마개.
   *  'od' 횡단방지책(ペーブフェンス H=800를 본뜸): 기둥 φ60.5 3m 간격, 위 파이프 φ48.6이 기둥 머리를 잇고 양끝에서 둥글게 꺾여 끝 기둥이 된다, 아래 파이프 φ34.0 */
  const GT9 = spec && spec.world ? (spec.rails || []).flatMap(r => (r.sta || []).flatMap(q => (q.hall && q.hall.street && q.hall.fp) || [])) : [], atGate = p => GT9.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 3.3); // 역 입구 앞에는 울타리를 안 세운다(2026-12-27: 花川駅은 길에서 입구로 곧장 못 들어갔다)
  let sideChk = false; const fence = (f, t0, t1, a, kind, col) => { const so = new Map(), mineS = t => { if (!sideChk || !c.sideOwn) return true; const k = Math.floor(t / 2); let v = so.get(k); if (v === undefined) so.set(k, (v = c.sideOwn(f, Math.sign(a), k * 2 + 1))); return v; }; // 옆 블록의 임자 구획이 그 옆의 울타리를 세운다
    const sg = Math.sign(a), pieces = []; let cur = null;
    for (let t = t0; t <= t1 + 1e-6; t += 0.25) { const ok = mineS(t) && !atGate(fp(f, t, a)) && !near0(fp(f, t, a), 0.3) && !inBr(fp(f, t, a), 0.3) && !(c.busGaps && c.busGaps.some(b => b.s === f && b.g === sg && t > b.a && t < b.b)); if (ok && !cur) cur = [t, t]; else if (ok) cur[1] = t; else if (cur) { pieces.push(cur); cur = null; } }
    if (cur) pieces.push(cur);
    const P3 = (t, aa, h) => { const p = fp(f, t, aa); return [p[0], Gp(p, CURB_H) + h, p[1]]; };
    for (const [a0, a1] of pieces) {
      const L = a1 - a0; if (L < (spec?.world ? (kind === 'gp' ? 3.6 : 2.8) : kind === 'gp' ? 2.4 : 2.0)) continue; // 새 도시: 한 칸짜리 외톨이 토막은 안 세운다(2026-12-26)
      const span = kind === 'gp' ? 2 : 3, n = Math.max(1, Math.round(L / span)), ts = Array.from({ length: n + 1 }, (_, i) => a0 + (L * i) / n);
      if (kind === 'gp') {
        const off = a - sg * 0.092; // 파이프 줄: 기둥 가운데에서 차도 쪽으로 9.2cm(기둥 반지름 + 받침쇠)
        for (const t of ts) { const p = fp(f, t, a), gy = Gp(p, CURB_H); B.dy = gy; sweep([[p[0], gy, p[1]], [p[0], gy + 0.78, p[1]]], 0.057, 12, col); sweep([[p[0], gy + 0.78, p[1]], [p[0], gy + 0.8, p[1]]], 0.057, 12, col, true);
          for (const h of [0.34, 0.55, 0.76]) B.bar(fp(f, t, a - sg * 0.05), f.n, 0.03, 0.035, h - 0.035, h + 0.035, col); } // 받침쇠
        for (const h of [0.34, 0.55, 0.76]) {
          const pts = [P3(a0 - 0.12, off, h)]; for (const t of ts) pts.push(P3(t, off, h)); pts.push(P3(a1 + 0.12, off, h));
          B.dy = pts[0][1] - h; sweep(pts, 0.0243, 10, col, true);
          for (let t = a0 + 4; t < a1 - 0.5; t += 4) { const q = P3(t + 0.06, off, h), q0 = P3(t - 0.06, off, h); B.dy = q[1] - h; sweep([q0, q], 0.029, 10, col); } // 이음 고리
        }
      } else {
        const R = 0.15, top = 0.8, bot = 0.4, pts = [];
        for (let k = 0; k <= 4; k++) { const th = (k / 4) * (Math.PI / 2); pts.push(P3(a0 + R - Math.sin(th) * R, a, top - R + Math.cos(th) * R)); } // 왼쪽 끝: 위 파이프가 둥글게 내려와
        pts.reverse(); pts.unshift(P3(a0, a, 0)); // 끝 기둥이 된다
        for (const t of ts.slice(1, -1)) pts.push(P3(t, a, top));
        for (let k = 0; k <= 4; k++) { const th = (k / 4) * (Math.PI / 2); pts.push(P3(a1 - R + Math.sin(th) * R, a, top - R + Math.cos(th) * R)); }
        pts.push(P3(a1, a, 0));
        B.dy = pts[0][1]; sweep(pts, 0.0243, 10, col);
        for (const t of ts.slice(1, -1)) { const p = fp(f, t, a), gy = Gp(p, CURB_H); B.dy = gy; sweep([[p[0], gy, p[1]], [p[0], gy + top, p[1]]], 0.0303, 10, col); }
        const lo = [P3(a0, a, bot)]; for (const t of ts.slice(1, -1)) lo.push(P3(t, a, bot)); lo.push(P3(a1, a, bot)); B.dy = lo[0][1] - bot; sweep(lo, 0.017, 8, col);
      }
      segs.push([fp(f, a0, a), fp(f, a1, a)]); nFence += L; B.dy = 0;
    }
  };
  const bollard = (p, col) => { if (near0(p, 0.35)) return false; B.dy = Gp(p, CURB_H - (c.cz ? cwDrop(c.cz, p) : 0)); B.cyl(p, 0, 0.8, 0.055, 0.055, 8, col); B.cyl(p, 0.8, 0.83, 0.055, 0.03, 8, col); colliders.push([p[0], p[1], 0.07]); B.dy = 0; nBol++; return true; };
  // 계단길의 난간과 차막이(2026-12-12): 계단 줄마다 길 가운데에 손잡이 난간(높이 0.85m, 양 끝 0.3m 더), 길 양 끝에 볼라드 둘(가운데에서 0.5m씩: 차는 못 들어가고 사람은 지나간다. 폭 2.5m 계단길은 가운데 하나). 수치는 Claude가 정했다
  let nStairSt = 0, nStairStep = 0;
  endGuards();
  for (const s of stairSegs) {
    const col = FCOL[eraAt(...fp(s, (s.s0 + s.s1) / 2, 0))]; nStairSt++;
    // 집의 문이나 문 앞 계단이 닿는 디딤에는 가장자리 난간을 안 둔다(2026-12-28, gatescan이 찾음: 난간이 계단길 옆집의 어귀를 가로막았다)
    const MO = spec && spec.world && !far ? [...(c.flights || []).map(z => z.P((z.s0 + z.s1) / 2, 0)), ...(c.built?.doors || []).filter(d => Math.abs(d.n[0] * s.n[0] + d.n[1] * s.n[1]) > 0.7).map(d => [(d.p0[0] + d.p1[0]) / 2, (d.p0[1] + d.p1[1]) / 2])].map(p => { const x = p[0] - s.o[0], y = p[1] - s.o[1]; return [x * s.d[0] + y * s.d[1], x * s.n[0] + y * s.n[1]]; }).filter(q => Math.abs(q[1]) > s.c - 0.5 && Math.abs(q[1]) < s.c + 5) : [];
    for (const f of s.e.fl) {
      nStairStep += f.n; const P3 = (t, h) => { const p = fp(s, t, 0); return [p[0], h, p[1]]; }, e = 0.3, H = 0.85;
      // 「계단길 폭」(2026-12-15, 예오스): 양옆 난간은 늘(가장자리 안쪽 0.15m), 가운데 난간은 폭 4m 넘을 때만
      for (const a of s.c > 2 ? [0, -(s.c - 0.15), s.c - 0.15] : [-(s.c - 0.15), s.c - 0.15]) {
        if (a && MO.some(q => q[1] * a > 0 && q[0] > f.s0 - 0.6 && q[0] < f.s1 + 0.6)) continue;
        const P3 = (t, h) => { const p = fp(s, t, a); return [p[0], h, p[1]]; }, ee = a ? 0 : e;
        B.dy = f.h0; sweep(ee ? [P3(f.s0 - ee, f.h0), P3(f.s0 - ee, f.h0 + H), P3(f.s0, f.h0 + H), P3(f.s1, f.h1 + H), P3(f.s1 + ee, f.h1 + H), P3(f.s1 + ee, f.h1)] : [P3(f.s0, f.h0), P3(f.s0, f.h0 + H), P3(f.s1, f.h1 + H), P3(f.s1, f.h1)], 0.021, 8, col);
        if (!far) segs.push([fp(s, f.s0 - ee, a), fp(s, f.s1 + ee, a)]);
      }
    }
    B.dy = 0;
    if (!far) for (const [t, nd9] of [[s.s0 + 0.8, s.e.a], [s.s1 - 0.8, s.e.b]]) if (!(spec && spec.world) || nd9.out.some(h => h.e !== s.e && h.e.cls !== 'X' && h.e.cls !== 'S' && h.e.C.carr >= 1.75)) /* 차가 올 수 있는 길 쪽에만(2026-12-28) */ for (const a of s.c < 2 ? [0] : [0, -(s.c - 0.45), s.c - 0.45]) bollard(fp(s, t, a), col); /* 넓은 계단길(4m 넘게): 가운데와 양 가장자리(걷는 줄 0.62m·자전거 줄 0.85m를 비운다) */ // 「계단길 등급」(2026-12-13) 폭 2.5m 계단길(S)은 가운데 하나(양옆 1.2m씩: 사람은 지나가고 차는 못 들어간다)
  }
  // 건널목: 반쪽 길 h마다 { 있나, 바깥 끝(교차점에서) }
  const cwOf = new Map();
  for (const nd of net.nodes.values()) {
    if (nd.real < 3) continue; const hasC = nd.out.some(h => h.e.cls === 'C');
    for (const h of nd.out) if (h.e.cls !== 'X' && h.e.C.rank <= 1 && (nd.sig || hasC) && (!net.cwKeys || net.cwKeys.has(h.e.i + '_' + h.end))) cwOf.set(h.e.i + '_' + h.end, { end: h.cw + 3.4, sig: nd.sig, h, nd });
  }
  if (!far) {
    sideChk = true; for (const f of c.sideOwn ? net.segs : N.segs) {
      if (!f.w || (f.cls !== 'A' && f.cls !== 'B')) continue;
      const col = FCOL[eraAt(...fp(f, (f.s0 + f.s1) / 2, 0))], e = f.e, ca = cwOf.get(e.i + '_0'), cb = cwOf.get(e.i + '_1');
      const lo = Math.max(f.s0 + 0.8, ca ? ca.end + 1.0 : 0), hi = Math.min(f.s1 - 0.8, cb ? e.L - cb.end - 1.0 : e.L);
      for (const g of [-1, 1]) {
        const a = g * (f.c + 0.25);
        if (f.cls === 'A') fence(f, lo, hi, a, 'gp', col);
        else { if (ca?.sig) fence(f, lo, Math.min(hi, lo + 18), a, 'od', col); if (cb?.sig) fence(f, Math.max(lo, hi - 18), hi, a, 'od', col); }
      }
    }
    // 볼라드: 신호 교차로 모퉁이(연석 곡선 꼭짓점과 양옆), 신호 없는 건널목 끝 바깥
    const inCw = (p, x) => { const nd = x.nd, h = x.h, s1 = (p[0] - nd.p[0]) * h.d[0] + (p[1] - nd.p[1]) * h.d[1], a1 = (p[0] - nd.p[0]) * h.n[0] + (p[1] - nd.p[1]) * h.n[1]; return s1 > h.cw - 0.4 && s1 < h.cw + 4.0 && Math.abs(a1) < h.e.C.carr + 2.5; };
    for (const nd of net.nodes.values()) {
      if (!nd.sig || nd.real < 3 || !N.juncs.some(j => j.nd === nd)) continue; const k = nd.out.length, cws = nd.out.map(h => cwOf.get(h.e.i + '_' + h.end)).filter(Boolean);
      for (let i = 0; i < k; i++) {
        const h = nd.out[i], g = nd.out[(i + 1) % k]; if (h.e.cls === 'X' || g.e.cls === 'X') continue;
        const ch = h.e.C.carr, cg = g.e.C.carr, A0 = [nd.p[0] + h.n[0] * ch, nd.p[1] + h.n[1] * ch], B0 = [nd.p[0] - g.n[0] * cg, nd.p[1] - g.n[1] * cg];
        const cr = h.d[0] * g.d[1] - h.d[1] * g.d[0]; if (Math.abs(cr) < 0.3) continue;
        const t = ((B0[0] - A0[0]) * g.d[1] - (B0[1] - A0[1]) * g.d[0]) / cr, I = [A0[0] + h.d[0] * t, A0[1] + h.d[1] * t];
        const e1 = [nd.p[0] + h.d[0] * h.tc + h.n[0] * ch, nd.p[1] + h.d[1] * h.tc + h.n[1] * ch], e2 = [nd.p[0] + g.d[0] * g.tc - g.n[0] * cg, nd.p[1] + g.d[1] * g.tc - g.n[1] * cg];
        // 연석 곡선을 e1·e2에서 두 연석 줄에 닿는 원으로 본다(중심은 두 점에서 줄에 수직인 선이 만나는 곳, 보도 쪽). 두 건널목보다 교차점 쪽에 드는 곳에서 보도로 0.4m 들어간 자리
        const p1 = [-h.d[1], h.d[0]], p2 = [-g.d[1], g.d[0]], den = p1[0] * p2[1] - p1[1] * p2[0]; if (Math.abs(den) < 0.2) continue;
        const k1 = ((e2[0] - e1[0]) * p2[1] - (e2[1] - e1[1]) * p2[0]) / den, Cc = [e1[0] + p1[0] * k1, e1[1] + p1[1] * k1], R = Math.hypot(e1[0] - Cc[0], e1[1] - Cc[1]);
        if (R < 1 || R > 20 || Math.abs(Math.hypot(e2[0] - Cc[0], e2[1] - Cc[1]) - R) > 0.5) continue;
        const a1 = Math.atan2(e1[1] - Cc[1], e1[0] - Cc[0]), da = Math.atan2(Math.sin(Math.atan2(e2[1] - Cc[1], e2[0] - Cc[0]) - a1), Math.cos(Math.atan2(e2[1] - Cc[1], e2[0] - Cc[0]) - a1));
        const xh = cwOf.get(h.e.i + '_' + h.end), xg = cwOf.get(g.e.i + '_' + g.end), lim = [xh ? xh.h.cw + 0.4 : 1e9, xg ? xg.h.cw + 0.4 : 1e9], ok = [];
        for (let q = 0; q <= 40; q++) {
          const t = q / 40, an = a1 + da * t, b = [Cc[0] + Math.cos(an) * R, Cc[1] + Math.sin(an) * R], p = [b[0] + ((Cc[0] - b[0]) / R) * 0.4, b[1] + ((Cc[1] - b[1]) / R) * 0.4]; // 원 중심 쪽이 보도
          const sh = (p[0] - nd.p[0]) * h.d[0] + (p[1] - nd.p[1]) * h.d[1], sg = (p[0] - nd.p[0]) * g.d[0] + (p[1] - nd.p[1]) * g.d[1];
          bolN.모퉁이후보++; if (sh < lim[0] && sg < lim[1] && carrDist(net, p[0], p[1], 1) >= 0.3) ok.push(p); else bolN.뺌++;
        }
        if (!ok.length) continue;
        const col = FCOL[eraAt(...ok[ok.length >> 1])], mid = ok[ok.length >> 1], put = [mid];
        for (const dir of [-1, 1]) { let acc = 0; for (let q = (ok.length >> 1) + dir; q >= 0 && q < ok.length; q += dir) { acc += Math.hypot(ok[q][0] - ok[q - dir][0], ok[q][1] - ok[q - dir][1]); if (acc >= 1.2) { put.push(ok[q]); break; } } }
        for (const p of put) if (bollard(p, col)) bolN.모퉁이++;
      }
    }
    // (2026-12-11 뺐다, 예오스: 신호 없는 2차로 건널목 끝의 볼라드 하나씩은 볼품없다)
    // 뒷골목 입구: 골목 폭 3.2m 넘으면 둘, 아니면 가운데 하나(차는 못 들어가고 사람·자전거는 지나간다)
    for (const A of built.ankos) for (const m of A.mouths) {
      const W = A.W, c = [m.o[0] + m.d[0] * 0.5, m.o[1] + m.d[1] * 0.5], col = FCOL[eraAt(...c)];
      for (const o of W > 3.2 ? [-W / 6, W / 6] : [0]) if (bollard([c[0] + m.t[0] * o, c[1] + m.t[1] * o], col)) bolN.골목++;
    }
  }
  Object.assign(c, { nFence, nBol, bolN, nStairSt, nStairStep });
}
