// 육교(横断歩道橋, 2026-12-12. 예오스: 지면이 완만하게만 이어져 계단이 없다 → 4차로 길 중간에 육교를 놓고, 행인과 자동 걷기도 그리로 다닌다)
// 근거: 立体横断施設技術基準(1978, 건설성 통달)과 지방정비국 설계요령. 계단 유효 폭 1.5m 이상, 높이 3m를 넘으면 가운데에 참, 통로 폭 2.0m(보행자 적고 자전거 없음),
//   계단을 놓고 남는 보도 폭 2.0m 이상(여기서는 1.8m: 4차로 보도 3.5m에서 연석 쪽 1.7m를 계단이 쓴다. 기준에 0.2m 모자란다).
// 모양(수치는 Claude가 정했다): 다리는 길을 직각으로 건넌다(폭 2.0m, 바닥은 차도에서 5.0m = 차도 위 4.7m + 바닥 두께 0.3m).
//   계단은 양쪽 보도의 연석 쪽 띠(연석에서 0.2~1.7m)에 길과 나란히 놓인다. 한 단 15.5cm쯤·디딤 30cm, 가운데에 1.2m 참. 길이 11m쯤.
//   왼쪽 보도의 계단은 길의 뒤쪽(−)으로, 오른쪽 보도의 계단은 앞쪽(+)으로 내려간다(위에서 보면 Z자). 그래서 왼쪽 보도를 앞으로 걷던 사람은 계단을 바로 올라 건넌 뒤 그대로 앞으로 내려간다.
// 좌표는 2D (x=동, y=북). 길 구간 s = { o, d, n, s0, s1, c(차도 반폭), w(보도 폭) } 위의 자리는 (t: 길 따라, a: 왼쪽으로).
// 걷기: ground(x, y, yRef) = 그 자리가 계단·다리 위이고 내 발 높이(yRef)가 거기에 닿아 있으면 그 높이, 아니면 null(다리 밑의 땅을 걷는다).
//   segs = [[p, q, [lo, hi]]…] 벽. 셋째 값이 있으면 내 발 높이가 그 범위일 때만 막는다(다리 위 난간은 다리 위에서만, 계단 밑을 막는 벽은 땅에서만).
//   cols = [[x, y, r, lo, hi]…] 기둥(같은 뜻의 범위).
import { lin } from '../../src/util.js';
import { CURB_H } from './roadnet.js';

export const BR = { HD: 1.0, CLEAR: 4.7, TH: 0.3, SW: 0.75, SA: 0.95, EDGE: 1.7, TR: 0.3, RISE: 0.155, LAND: 1.2, NEED: 13.5 };
const fp = (s, t, a) => [s.o[0] + s.d[0] * t + s.n[0] * a, s.o[1] + s.d[1] * t + s.n[1] * a];

/** 육교 자리들. list = citygen의 bridges([{ p, id }]), segs = 이 구획 것인 길 구간, G(x, y) = 차도 높이. 곧은 구간이 27m(계단 둘이 엇갈려 놓일 길이)보다 짧으면 놓지 않는다 */
export function bridgeSites(segs, list, G) {
  const out = [];
  for (const b of list) for (const s of segs) {
    if (s.cls !== 'A') continue;
    const qx = b.p[0] - s.o[0], qy = b.p[1] - s.o[1], t = qx * s.d[0] + qy * s.d[1], a = qx * s.n[0] + qy * s.n[1];
    if (Math.abs(a) > 0.6 || t < s.s0 - 6 || t > s.s1 + 6 || s.s1 - s.s0 < 2 * BR.NEED) continue;
    out.push(plan(s, Math.max(s.s0 + BR.NEED, Math.min(s.s1 - BR.NEED, t)), G, b.id)); break; // 칸 가운데에 자리가 모자라면 그 구간 안에서 옮긴다
  }
  return out;
}

function plan(s, t, G, id) {
  const { HD, CLEAR, TH, SW, SA, EDGE, TR, RISE, LAND } = BR, c = s.c, aS = c + SA, ctr = fp(s, t, 0), Y0 = G(ctr[0], ctr[1]), Yd = Y0 + CLEAR + TH;
  const stairs = [[1, -1], [-1, 1]].map(([sg, dir]) => {
    const tTop = t + dir * HD; let run = 10.8, tb = 0, base = 0, n = 0;
    for (let it = 0; it < 3; it++) { tb = tTop + dir * run; const p = fp(s, tb, sg * aS); base = G(p[0], p[1]) + CURB_H; n = Math.max(8, Math.round((Yd - base) / RISE)); run = n * TR + LAND; }
    tb = tTop + dir * run;
    const n1 = Math.ceil(n / 2), r = (Yd - base) / n, U = [-dir * s.d[0], -dir * s.d[1]];
    /** 아래 끝에서 u만큼 올라간 자리의 높이(걷는 면: 계단은 고른 비탈로 본다) */
    const hAt = u => (u <= 0 ? base : u < n1 * TR ? base + (r * u) / TR : u < n1 * TR + LAND ? base + n1 * r : Math.min(Yd, base + n1 * r + (r * (u - n1 * TR - LAND)) / TR));
    return { sg, dir, tTop, tb, n, n1, r, run, base, hAt, O: fp(s, tb, sg * aS), U, app: fp(s, tb + dir * 1.0, sg * aS), top: fp(s, t, sg * aS), out: fp(s, tb + dir * 2.6, sg * (c + s.w - 1.2)) };
  });
  const ek = s.e.a.id < s.e.b.id ? s.e.a.id + '|' + s.e.b.id : s.e.b.id + '|' + s.e.a.id;
  const B = { id, s, t, c, Yd, Y0, stairs, ek, aid: s.e.a.id, ctr };
  B.ground = (x, y, yRef) => {
    const qx = x - s.o[0], qy = y - s.o[1], tt = qx * s.d[0] + qy * s.d[1]; if (Math.abs(tt - t) > 14) return null;
    const a = qx * s.n[0] + qy * s.n[1]; if (Math.abs(a) > c + EDGE + 0.05 || yRef === undefined) return null;
    for (const st of stairs) { if (Math.abs(a - st.sg * aS) > SW) continue; const u = (st.tb - tt) * st.dir; if (u >= -0.05 && u <= st.run) { const h = st.hAt(u); return yRef > h - 1.0 ? h : null; } }
    return Math.abs(tt - t) <= HD && yRef > Yd - 1.5 ? Yd : null;
  };
  /** 계단·다리 위의 높이(행인 길을 만들 때). 그 위가 아니면 null */
  B.surf = (x, y) => B.ground(x, y, 1e9);
  /** 그 점이 계단·다리 밑 띠(보도의 연석 쪽) 안인가: 가로등·전봇대·울타리를 여기에는 놓지 않는다 */
  B.strip = (p, m = 0) => {
    const qx = p[0] - s.o[0], qy = p[1] - s.o[1], tt = qx * s.d[0] + qy * s.d[1], a = qx * s.n[0] + qy * s.n[1];
    for (const st of stairs) { if (a * st.sg < c - 0.2 - m || a * st.sg > c + EDGE + m) continue; const lo = Math.min(st.tb + st.dir * 2.2, st.tTop - st.dir * 2 * HD) - m, hi = Math.max(st.tb + st.dir * 2.2, st.tTop - st.dir * 2 * HD) + m; if (tt >= lo && tt <= hi) return true; }
    return false;
  };
  // 벽
  const up = [Yd - 1.5, 1e9], low = [-1e9, Yd - 1.5], segs = [], E = c + EDGE, I = c + SA - SW;
  segs.push([fp(s, t - HD, -E), fp(s, t - HD, I), up], [fp(s, t + HD, -I), fp(s, t + HD, E), up]); // 다리 긴 변(계단이 붙는 자리는 열어 둔다): 왼쪽 계단은 t−HD 쪽, 오른쪽 계단은 t+HD 쪽
  for (const sg of [1, -1]) segs.push([fp(s, t - HD, sg * E), fp(s, t + HD, sg * E), up]);
  for (const st of stairs) {
    for (const a of [I, E]) segs.push([fp(s, st.tb, st.sg * a), fp(s, st.tTop, st.sg * a)]);   // 계단 옆(어느 높이에서나)
    segs.push([fp(s, st.tTop, st.sg * I), fp(s, st.tTop, st.sg * E), low]);                     // 계단 윗부분 밑으로는 못 들어간다
    segs.push([fp(s, st.tb, st.sg * I), fp(s, st.tb, st.sg * E), low, 'bike']);                  // 「자전거」 자전거로는 계단을 못 오른다(내려서 걷는다)
  }
  B.segs = segs;
  B.cols = [1, -1].map(sg => [...fp(s, t, sg * aS), 0.3, -1e9, Yd - 1.5]); // 다리 밑 기둥(땅에서만 막는다): [x, y, 반지름, 발 높이 범위]
  return B;
}

/** 육교의 색(old = 오래된 동네) */
export const brCol = old => ({ body: lin(old ? '#9fb2a2' : '#b9b5aa'), dark: lin(old ? '#7f9384' : '#98958b'), tread: lin('#54585b'), rail: lin(old ? '#a9bbab' : '#c2beb4') });
/** 난간 한 줄: 위 가로대(1.1m), 아래 가로대, 세로살(14cm마다). e = 변 기준 좌표({ p, t, n }), a0~a1 = 변을 따라, o = 바깥으로 띄운 거리, y0(a) = 그 자리 바닥 높이.
 *  both: 세로살을 안팎 양쪽에서 보이게(「묶음 4」 깎은 선로 위의 다리 난간은 다리 위와 선로 바닥 양쪽에서 본다. 육교는 전처럼 한쪽만) */
export function deckRail(B, e, a0, a1, o, y0, rail, both = false) {
  B.ebox(e, a0, a1, o - 0.025, o + 0.025, y0(a0) + 1.05, y0(a0) + 1.1, rail); B.ebox(e, a0, a1, o - 0.015, o + 0.015, y0(a0) + 0.2, y0(a0) + 0.24, rail);
  const n = Math.max(1, Math.round((a1 - a0) / 0.14)); for (let k = 0; k <= n; k++) { const x = a0 + ((a1 - a0) * k) / n; B.erect(e, x - 0.012, x + 0.012, y0(x) + 0.24, y0(x) + 1.05, o, rail); if (both) B.erect(e, x + 0.012, x - 0.012, y0(x) + 0.24, y0(x) + 1.05, o, rail); }
}
/** 「묶음 4」(2026-12-20, 예오스: 깎은 선로를 건너는 골목은 육교(footbridge.js 재사용)) 땅 높이에 놓는 보행 다리: 육교의 다리 부분(바닥 판 + 옆판(거더) + 난간)만. 계단·기둥은 없다.
 *  e = { p(가운데), t(다리를 따라), n }, -L~L = 다리 길이, hw = 다리 반폭, y = 걷는 면의 높이. 걷는 면은 그 자리의 길 바닥이 그린다(판은 그 밑 3cm부터) */
export function drawFootSpan(B, e, L, hw, y, old) {
  const { body, dark, rail } = brCol(old), TH = BR.TH;
  B.ebox(e, -L, L, -hw - 0.1, hw + 0.1, y - TH, y - 0.03, body, body);
  for (const sg of [-1, 1]) { const o = sg * (hw + 0.15); B.ebox(e, -L, L, o - 0.05, o + 0.05, y - 0.8, y + 0.2, body, dark); deckRail(B, e, -L, L, o, () => y, rail, true); } // 거더(옆판)와 그 위 난간
}

/** 육교 하나를 그린다. B = 벽 묶음(LBatch. fn과 dy는 꺼 둔 채로 부른다), G = 차도 높이, old = 오래된 동네(색이 다르다) */
export function drawBridge(B, br, G, old) {
  const { HD, TH, SW, SA, EDGE, TR, LAND } = BR, { s, t, c, Yd, stairs } = br, E = c + EDGE, I = c + SA - SW;
  const { body, dark, tread, rail } = brCol(old);
  const ED = { p: br.ctr, t: s.n, n: s.d }; // 다리를 따라(길을 가로질러) t, 길 방향으로 o
  B.ebox(ED, -E, E, -HD, HD, Yd - TH, Yd, body, tread);
  for (const o of [-HD, HD]) B.ebox(ED, -E, E, o - (o < 0 ? 0.1 : 0), o + (o < 0 ? 0 : 0.1), Yd - 0.8, Yd + 0.2, body, dark); // 거더(옆판)
  const fence = (e, a0, a1, o, y0 = () => Yd) => deckRail(B, e, a0, a1, o, y0, rail); // 난간: 위 가로대, 아래 가로대, 세로살(14cm마다)
  fence(ED, -E, I, -HD - 0.05); fence(ED, -I, E, HD + 0.05);
  for (const sg of [1, -1]) fence({ p: fp(s, t, sg * (E + 0.05)), t: s.d, n: [s.d[1], -s.d[0]] }, -HD, HD, 0);
  // 기둥: 다리 양 끝(보도), 분리대 위
  const col = (p, y1, r) => B.cyl(p, G(p[0], p[1]), y1, r, r, 10, body, dark);
  for (const sg of [1, -1]) col(fp(s, t, sg * (c + SA)), Yd - TH, 0.26);
  if (s.C.median > 0) col(br.ctr, Yd - TH, 0.3);
  for (const st of stairs) {
    const ES = { p: st.O, t: st.U, n: [st.U[1], -st.U[0]] }, { n, n1, r, base } = st, yT = i => base + (i + 1) * r, u0 = i => i * TR + (i >= n1 ? LAND : 0);
    for (let i = 0; i < n; i++) B.ebox(ES, u0(i), u0(i) + TR, -SW, SW, yT(i) - r - 0.03, yT(i), body, tread);
    const yL = base + n1 * r, uL = n1 * TR;
    B.ebox(ES, uL, uL + LAND, -SW, SW, yL - 0.2, yL, body, tread);                                                           // 참
    B.eramp(ES, 0, uL, -SW, SW, base - r - 0.03, yL - r - 0.03, 0.14, dark); B.eramp(ES, uL + LAND, st.run, -SW, SW, yL - r - 0.03, Yd - r - 0.03, 0.14, dark); // 계단 밑판
    for (const o of [-SW - 0.03, SW + 0.03]) {
      B.eslope(ES, 0, uL, o, base - 0.2, yL - 0.2, 0.5, body); B.erect(ES, uL, uL + LAND, yL - 0.25, yL + 0.3, o, body); B.eslope(ES, uL + LAND, st.run, o, yL - 0.2, Yd - 0.2, 0.5, body); // 옆판
      // 난간: 비탈을 따라가는 가로대와 세로살(30cm마다)
      const bar = (uA, uB, yA, yB) => { B.eramp(ES, uA, uB, o - 0.025, o + 0.025, yA + 1.0, yB + 1.0, 0.05, rail); const m = Math.max(1, Math.round((uB - uA) / 0.3)); for (let k = 0; k <= m; k++) { const u = uA + ((uB - uA) * k) / m, y = yA + ((yB - yA) * k) / m; B.erect(ES, u - 0.012, u + 0.012, y + 0.3, y + 0.96, o, rail); } };
      bar(0, uL, base + r * 0.5, yL + r * 0.5); bar(uL, uL + LAND, yL, yL); bar(uL + LAND, st.run, yL + r * 0.5, Yd + r * 0.5);
    }
    const pc = B.pt(ES, uL + LAND / 2, 0); B.cyl(pc, G(pc[0], pc[1]) + CURB_H, yL - 0.2, 0.16, 0.16, 8, body, dark); // 참 밑 기둥
  }
}
