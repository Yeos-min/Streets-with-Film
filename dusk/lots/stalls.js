// 시장 거리 꾸미기(2026-12-29, 예오스: 아케이드 형태의 시장도 없어서 시장거리 같은거 차이점도 잘 못 느끼겠고). 새 도시의 가까운 구획만.
//   가게 앞 좌판(상자를 층층이 기울여 놓은 것), 유리 진열대, 값표와 늘어뜨린 값 종이, 알전구, 파라솔, 길을 가로지르는 삼각 깃발 줄, 자투리땅의 자전거·빈 상자.
//   어느 거리인가: city/world/shopstreets.js의 mk. 가게 자리는 buildings/kit/build.js가 st.fronts에 적는다. 물건 그림은 models/deco90.webp의 g_·box·pop·tan 칸(tools/market/, 블렌더로 그린 것)
// 본 사진(위키미디어 커먼스, 확인 2026-12-29): 요코하마 洪福寺松原商店街(깃발 줄·파라솔·길까지 나온 좌판·처마 위의 빈 상자), 横浜橋通, 藤棚, 목록은 조사/2026-12-29_역_학교_시장.md 1-1절. 치수와 몫은 Claude가 사진에서 어림했다
import { lin, mulberry32 } from '../../src/util.js';
import { LBatch } from '../city/terrain.js'; import { Lace } from '../buildings/kit/lace.js'; import { beam } from '../roads/piers.js';
export const STALL = { cw: 0.47, rd: 0.315, lo: 0.36, step: 0.15, tilt: 0.085, max: 1.35, clear: 2.7, gap: 1.0, car: 0.32, flag: 5.4 }; // cw·rd: 상자 하나의 폭과 앞뒤, clear: 길 가운데에 남기는 폭, gap: 가게로 드나드는 틈, car: 차가 다니는 길로 나와도 되는 거리
const K = Object.fromEntries(Object.entries({ card: '#a98a5f', foam: '#dadfe0', green: '#2f7a4d', orange: '#c65f22', blue: '#3d70ae', tarp: '#2c5f9e', steel: '#aab2b4', steel2: '#8d9698', enamel: '#e4e2d8', dark: '#23262a', cord: '#1c1b1a', bulb: '#ffe2b0', pole: '#c9ccc6', wood: '#8f6f4a', lampw: '#eef3ee' }).map(([k, v]) => [k, lin(v)]));
const BOX = { card: [0, 1, 2, 3], foam: [4], green: [5], orange: [6], blue: [7] };
/** 업종 → [꼴, 물건] 꼴: crate 상자 층, case 유리 진열대, shelf 봉지·콩 상자 층, rack 옷걸이·수레, bucket 꽃 양동이 */
const GOODS = {
  青果: { k: 'crate', g: ['tomato', 'cucumber', 'eggplant', 'cabbage', 'greens', 'carrot', 'potato', 'onion', 'daikon', 'negi', 'orange', 'banana'], b: ['card', 'card', 'card', 'green', 'orange'] },
  くだもの: { k: 'crate', g: ['orange', 'apple', 'banana', 'peach', 'melon', 'peach', 'melon', 'apple'], b: ['card'] },
  鮮魚: { k: 'crate', g: ['ajis', 'tai', 'fillet', 'ebi', 'himono', 'fillet', 'ajis'], b: ['foam', 'foam', 'blue'], rows: 3, lo: 0.52, step: 0.1, tilt: 0.05, tan: ['まぐろ', '生いわし', '本日の特売', 'うなぎ', 'あじ開き'] },
  精肉: { k: 'case', g: ['niku', 'niku', 'sozai'], tan: ['国産牛', 'コロッケ', '本日の特売', '焼きとり'] },
  おかず: { k: 'case', g: ['sozai', 'sozai', 'himono'], tan: ['手作りおかず', 'コロッケ', '焼きとり'] },
  豆腐: { k: 'case', g: ['tofu', 'tofu', 'sozai'], tan: ['手作りおかず'] },
  パン: { k: 'case', g: ['pan', 'pan', 'pan'], tan: [] },
  菓子: { k: 'case', g: ['wagashi', 'packs', 'wagashi'], tan: [] },
  乾物: { k: 'crate', g: ['beans', 'himono', 'packs', 'beans', 'packs'], b: ['card', 'card'], rows: 3 },
  米: { k: 'crate', g: ['beans', 'beans', 'packs'], b: ['card'], rows: 3 },
  茶: { k: 'crate', g: ['packs', 'packs', 'beans'], b: ['card'], rows: 3, tan: ['新茶'] },
  生花: { k: 'bucket' }, 衣料: { k: 'rack', g: ['cloth', 'pile'] }, 雑貨: { k: 'rack', g: ['pile', 'cloth', 'pile'] } };
const TAN = ['まぐろ', '生いわし', '本日の特売', 'うなぎ', '国産牛', 'コロッケ', '焼きとり', '新茶', '産直野菜', '大安売り', 'あじ開き', '手作りおかず'], AWN = ['#2f6b4a', '#2d5c96', '#b8402e', '#c9a93a', '#8c4a78', '#d8d2bd'], FLAGS = [['#d8357a'], ['#d8357a'], ['#cf2f2b', '#2f62b0', '#2f8f52', '#e78ab0', '#e8c33a'], ['#cf2f2b', '#f1efe6'], ['#2f62b0', '#e8c33a', '#cf2f2b']];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1], sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
/** 가게 거리의 토막들과 그 옆의 가게 앞면. 좌판·깃발·자투리 */
export function stalls(c) {
  const { N, built, groundAt, lights, colliders, segs, spec, far } = c; if (far || !spec || !spec.world || !built.bs || !c.lace) return null; const S9 = N.segs.concat((c.net?.segs || []).filter(s => !N.segs.includes(s))).filter(s => s.e.tag && s.e.tag.shop && s.e.tag.shop.mk); if (!S9.length) return null;
  const B = new LBatch().graded(), X = new Lace().graded(), st = { 좌판: 0, 진열대: 0, 파라솔: 0, 깃발줄: 0, 자투리: 0 }, nCol = colliders.length, own = new Set(N.segs), hr = (v, f) => { const h = [B.hr, X.hr]; B.hr = X.hr = v; f(); [B.hr, X.hr] = h; }, wA = (x, f) => { const a = B.aux; B.aux = x; f(); B.aux = a; }, G = p => groundAt(p[0], p[1]);
  /** 네모 상자(윗면·옆면): 아래 네 귀 P(왼앞부터 반시계 u·z), 높이 */
  const wall = (p, q, y0, y1, col) => { const dy = B.dy; B.dy = 0; B.vquad(p, q, y0, y1, col); B.dy = dy; };
  B.thick = X.thick = 0.06; // 굵기 등급(city/terrain.js GRADE): 좌판과 깃발은 190m쯤부터 안 그린다
  for (const b of built.bs) for (const f of b.st.fronts || []) if (f.mk && f.look !== 'closed') front(b, f);
  for (const s of S9) if (own.has(s)) pennants(s);
  for (const l of built.lots) if (l.shopBit && l.shopBit !== 'bar') bit(l);
  if (!B.p.length && !X.p.length) return null; c.stallStat = st; return { B, X };

  function front(b, f) {
    const v = sub(f.b, f.a), w = Math.hypot(v[0], v[1]); if (w < 1.6) return; const t = [v[0] / w, v[1] / w], n = f.n, m = [(f.a[0] + f.b[0]) / 2, (f.a[1] + f.b[1]) / 2], P = (u, z) => [f.a[0] + t[0] * u + n[0] * z, f.a[1] + t[1] * u + n[1] * z];
    // 앞 길: 이 앞면이 보는 가게 거리의 토막. 없으면 그냥 앞 길
    let s = null, d0 = 1e9; for (const q of S9) { const x = sub(m, q.o), a = dot(x, q.d), o = dot(x, q.n); if (a < q.s0 - 3 || a > q.s1 + 3 || Math.abs(dot(q.n, n)) < 0.8 || dot(q.n, n) * o > 0) continue; if (Math.abs(o) < d0) { d0 = Math.abs(o); s = q; } } let mk9 = !!s && d0 <= s.c + s.w + 2.6; if (!mk9) { if (f.look !== 'open') return; s = null; d0 = 1e9; for (const q of c.net?.segs || []) { const x = sub(m, q.o), a = dot(x, q.d), o = dot(x, q.n); if (a < q.s0 - 6 || a > q.s1 + 6 || Math.abs(dot(q.n, n)) < 0.8 || dot(q.n, n) * o > 0) continue; if (Math.abs(o) < d0) { d0 = Math.abs(o); s = q; } } if (!s || d0 > s.c + s.w + 3) s = null; } // 시장 어귀의 모퉁이 가게가 옆길을 볼 때: 찻길로 32cm까지만. 길 토막이 없으면(사도·골목 마당) 앞면에서 35cm
    const o9 = (mk9 && s.e.tag.shop) || {}, half = s ? s.c + s.w : d0, ped = !!o9.ped, D = !s ? 0.35 : Math.min(STALL.max, ped ? d0 - STALL.clear / 2 : d0 - half + (s.w > 1.4 ? Math.min(s.w - 1.3, 0.9) : STALL.car)), r = mulberry32((b.seed ^ Math.imul(f.s + 7, 0x9e3779b1)) >>> 0), g0 = f.gy ?? G(P(w / 2, 0.35)), up = g0 - G(P(w / 2, Math.max(0.9, D))), Q = GOODS[f.t]; // up: 가게 바닥이 길보다 높은 만큼(비탈의 가게는 앞에 단이 있다)
    const roofed = o9.kind === 'roof';
    if (f.look === 'open' && Q && D > 0.3) { const y9 = 2.12;
      if (Q.k === 'crate') crates(f, Q, P, t, n, w, D, r, roofed); else if (Q.k === 'case') cases(f, Q, P, t, n, w, D, r, up > 0.3 ? g0 : null, roofed); else if (Q.k === 'bucket') buckets(f, P, w, D, r, roofed); else racks(f, Q, P, w, D, r, roofed);
      if (Q.k === 'crate' || Q.k === 'case') { bulbs(f, P, t, n, w, Math.max(0.35, Math.min(D, 1) * 0.6), y9, r, g0); if (Q.tan && Q.tan.length) strips(f, Q, P, w, r, g0); }
      if (f.ps && !roofed) { const z = Math.max(0.55, Math.min(D - 0.1, 1.05)), R = Math.min(1.3, (ped ? d0 : D + 0.35) - z - 0.05); if (w > 4.4) { parasol(f, P, w, z, R, r, 0.27); parasol(f, P, w, z, R, r, 0.73); } else parasol(f, P, w, z, R, r, 0.5); }
    }
    if (f.look === 'open' && D > 0.3) { const p = P(w < 3.3 ? 0.55 : w / 2 + (r() - 0.5) * 0.3, 0.3); (c.browse ||= []).push([p[0], p[1], G(p), Math.atan2(n[1], n[0]), f.hr || 0, 1, (Math.round(p[0] * 31) ^ Math.imul(Math.round(p[1] * 31), 7919)) >>> 0, 1]); } // 가게 사람
    if (f.look === 'glass' && /靴|かばん|洋品|文具|書店|写真/.test(f.t) && D > 0.45 && r() < 0.6) racks(f, { g: [f.t === '洋品' ? 'cloth' : 'pile'] }, P, w, D, r, roofed); // 유리 가게도 시장에서는 수레를 내놓는다
    if (f.ps && !roofed) eaves(f, P, w, t, n, r, g0, /青果|くだもの|鮮魚|乾物/.test(f.t) && r() < 0.8); // 차양과 빈 상자 더미
  }
  /** 전봇대·가로등·기둥이 이 네모에 걸리나 */
  function busy(P, u0, u1, z0, z1) { const c0 = P((u0 + u1) / 2, (z0 + z1) / 2), R = Math.hypot(u1 - u0, z1 - z0) / 2; for (let i = 0; i < nCol; i++) { const q = colliders[i]; if (q.length > 4 && q[4] < 0.2 + G(c0)) continue; if (Math.abs(q[0] - c0[0]) > R + 0.5 || Math.abs(q[1] - c0[1]) > R + 0.5) continue; const A = P(0, 0), x = q[0] - A[0], y = q[1] - A[1], e = P(1, 0), h = P(0, 1), u = x * (e[0] - A[0]) + y * (e[1] - A[1]), z = x * (h[0] - A[0]) + y * (h[1] - A[1]); if (u > u0 - q[2] && u < u1 + q[2] && z > z0 - q[2] && z < z1 + q[2]) return true; } return false; }
  /** 이 네모의 땅 [낮은 데, 높은 데]. 단(문 앞 계단)이 걸리면 둘의 차가 크다 */
  function lev(P, u0, u1, z0, z1) { let lo = 1e9, hi = -1e9; for (const u of [u0, (u0 + u1) / 2, u1]) for (const z of [z0, z1]) { const h = G(P(u, z)); if (h < lo) lo = h; if (h > hi) hi = h; } return [lo, hi]; }
  /** 문으로 드나드는 틈을 남긴 자리들 [u0, u1] */
  function spans(w, r) { const g = STALL.gap / 2, m = w / 2; if (w < 3.3) return r() < 0.5 ? [[0.06, w - STALL.gap - 0.05]] : [[STALL.gap + 0.05, w - 0.06]]; return [[0.06, m - g], [m + g, w - 0.06]]; }
  /** 그 앞에 손님이 설 자리(people/shoppers.js) */
  function browse(P, u0, u1, z1, f, roofed) { const n = Math.max(1, Math.round((u1 - u0) / 0.85)); for (let i = 0; i < n; i++) { const u = u0 + ((u1 - u0) * (i + 0.5)) / n, p = P(u, z1 + 0.36); if (!busy(P, u - 0.2, u + 0.2, z1 + 0.16, z1 + 0.56)) (c.browse ||= []).push([p[0], p[1], G(p), Math.atan2(-f.n[1], -f.n[0]), f.hr || 0, 0, (Math.round(p[0] * 31) ^ Math.imul(Math.round(p[1] * 31), 7919)) >>> 0, roofed ? 1 : 0]); } }
  /** 좌판을 막는 벽(나와 사람이 못 지나간다). 닫아도 빈 상자와 덮개는 남는다. gone: 닫으면 치우는 것(sim.js가 여닫는 시각을 본다) */
  function block(P, u0, u1, z1, f, roofed, gone) { browse(P, u0, u1, z1, f, roofed); const q = [P(u0, 0.02), P(u0, z1), P(u1, z1), P(u1, 0.02)]; for (let i = 0; i < 3; i++) segs.push(gone && f.hr ? [q[i], q[i + 1], undefined, undefined, f.hr] : [q[i], q[i + 1]]); (c.stallBox ||= []).push(q); }

  /** 상자를 층층이 기울여 놓은 좌판. 밑은 빈 상자 두 단 */
  function crates(f, Q, P, t, n, w, D, r, roofed) {
    const cw = STALL.cw, rd = STALL.rd, nr = Math.max(1, Math.min(Q.rows || 4, Math.floor((D + 0.22) / rd))), lo = Q.lo ?? STALL.lo, step = Q.step ?? STALL.step, tilt = Q.tilt ?? STALL.tilt, zf = Math.min(D, nr * rd - 0.05), pick = L => L[Math.floor(r() * L.length)];
    for (const [a0, a1] of spans(w, r)) { const nc = Math.floor((a1 - a0 + 0.04) / cw); if (nc < 1) continue; const x0 = a0 < 0.2 ? a0 : a1 - nc * cw, on = [], gs = []; for (let i = 0; i < nc; i++) { const [lo9, hi9] = lev(P, x0 + i * cw + 0.03, x0 + (i + 1) * cw - 0.03, 0.12, zf); gs.push(hi9); on.push(hi9 - lo9 < 0.24 /* 경계석 한 단까지 */ && !busy(P, x0 + i * cw, x0 + (i + 1) * cw, 0.05, zf)); }
      const kinds = Array.from({ length: nr }, () => { const L = []; let g = null, left = 0; for (let i = 0; i < nc; i++) { if (left-- <= 0) { g = pick(Q.g); left = Q.k9 ?? (r() < 0.45 ? 1 : r() < 0.6 ? 0 : 2); } L.push(g); } return L; }), base = pick(Q.b);
      let run = null; const close = i => { if (run === null) return; block(P, x0 + run * cw, x0 + i * cw, zf, f, roofed); run = null; };
      for (let i = 0; i < nc; i++) { if (!on[i]) { close(i); continue; } if (run === null) run = i; st.좌판++; const u0 = x0 + i * cw + 0.006, u1 = x0 + (i + 1) * cw - 0.006, g = gs[i], gl = Math.min(G(P(u0, zf)), G(P(u1, zf))) - 0.02, openL = i === 0 || !on[i - 1] || gs[i - 1] < g - 0.01, openR = i === nc - 1 || !on[i + 1] || gs[i + 1] < g - 0.01;
        // 밑: 뒤집은 빈 상자 두 단
        const yb = g + lo, ym = g + lo * 0.5; for (const [y0, y1] of [[gl, ym], [ym, yb]]) { const bx = BOX[base === 'card' ? 'card' : base], k = bx[(i * 5 + (y0 === gl ? 1 : 0) + f.s) % bx.length]; X.leaf([[...P(u0, zf), y0], [...P(u1, zf), y0], [...P(u1, zf), y1], [...P(u0, zf), y1]], 'box' + k, { u0: 0.01, u1: 0.99 }); }
        for (const [q, o] of [[u0, openL], [u1, openR]]) if (o) { const A = P(q, zf), Z = P(q, 0.02); q === u0 ? wall(Z, A, gl, yb, K[base]) : wall(A, Z, gl, yb, K[base]); }
        for (let k = 0; k < nr; k++) { const zA = zf - k * rd, zB = Math.max(-0.25, zA - rd), yA = yb + k * step, yB = yA + tilt, name = 'g_' + kinds[k][i], T = [[...P(u0, zA), yA + 0.012], [...P(u1, zA), yA + 0.012], [...P(u1, zB), yB + 0.012], [...P(u0, zB), yB + 0.012]];
          // 상자 앞 턱
          if (k) wall(P(u0, zA), P(u1, zA), yA - (step - tilt) - 0.02, yA + 0.012, K[base]); else wall(P(u0, zA + 0.004), P(u1, zA + 0.004), yA - 0.05, yA + 0.012, K[base]);
          // 닫은 뒤에 보이는 덮개, 그 위의 물건(가운데가 불룩하게 넷으로)
          const dy = B.dy; B.dy = 0; const V = q => [q[0], q[2] - 0.01, -q[1]]; B.quad(V(T[0]), V(T[1]), V(T[2]), V(T[3]), K.tarp); B.dy = dy;
          hr(f.hr, () => { const C = [...P((u0 + u1) / 2, (zA + zB) / 2), (yA + yB) / 2 + 0.05]; const M = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2 + 0.018], [p0, p1, p2, p3] = T, e0 = M(p0, p1), e1 = M(p1, p2), e2 = M(p2, p3), e3 = M(p3, p0);
            X.leaf([p0, e0, C, e3], name, { lit: true, u1: 0.5, v1: 0.5 }); X.leaf([e0, p1, e1, C], name, { lit: true, u0: 0.5, v1: 0.5 }); X.leaf([C, e1, p2, e2], name, { lit: true, u0: 0.5, v0: 0.5 }); X.leaf([e3, C, e2, p3], name, { lit: true, u1: 0.5, v0: 0.5 }); });
          for (const [q, o] of [[u0, openL], [u1, openR]]) if (o) { const A = P(q, zA), Z = P(q, zB), col = K[base], V2 = (p, y) => [p[0], y, -p[1]], dy2 = B.dy; B.dy = 0; q === u0 ? B.quad(V2(Z, yb - 0.01), V2(A, yb - 0.01), V2(A, yA + 0.012), V2(Z, yB + 0.012), col) : B.quad(V2(A, yb - 0.01), V2(Z, yb - 0.01), V2(Z, yB + 0.012), V2(A, yA + 0.012), col); B.dy = dy2; }
          // 값표: 물건이 바뀌는 자리마다 하나
          if (kinds[k][i] !== kinds[k][i - 1] || !on[i - 1]) { const uc = (u0 + u1) / 2 + (r() - 0.5) * 0.12, y = yB + 0.05 + 0.05 * r(), zc = zB + 0.03, j = Math.floor(r() * 16), hw = 0.105, tw = (r() - 0.5) * 0.05; hr(f.hr, () => { X.leaf([[...P(uc - hw, zc), y], [...P(uc + hw, zc), y + tw], [...P(uc + hw, zc - 0.03), y + 0.152 + tw], [...P(uc - hw, zc - 0.03), y + 0.152]], 'pop' + j, { lit: true }); }); } } }
      close(nc); }
  }
  /** 유리 진열대(정육·반찬·두부·빵·과자): 가게 앞면에 걸쳐 서고 길로는 42cm만 나온다. 셔터는 그 앞으로 내려오므로 닫으면 안 보인다(그래서 통째로 가게의 시간표를 단다) */
  function cases(f, Q, P, t, n, w, D, r, gy, roofed) { // gy: 가게 바닥이 길보다 높으면 그 바닥 위에 올린다
    const z1 = gy === null ? Math.min(0.42, D) : 0.0, z0 = -0.33; hr(f.hr, () => { for (const [a0, a1] of spans(w, r)) { const L = a1 - a0; if (L < 0.7 || (gy === null && busy(P, a0, a1, 0, z1))) continue; const [lo9, hi9] = gy === null ? lev(P, a0, a1, 0.1, z1) : [gy, gy]; if (hi9 - lo9 > 0.4) continue; st.진열대++; const g = hi9, gl = lo9 - 0.02, V = (u, z, y) => [...P(u, z), g + y], nb = Math.max(1, Math.round(L / 0.62)), bw = L / nb, y1 = 1.16, zt = z1 - 0.2, face = (u0, u1, z, lo, hi, col) => wall(P(u0, z), P(u1, z), lo, hi, col);
      const H = (u0, u1, zA, zB, y, col) => { const dy = B.dy; B.dy = 0; const W = (u, z) => { const p = P(u, z); return [p[0], g + y, -p[1]]; }; B.quad(W(u0, zA), W(u1, zA), W(u1, zB), W(u0, zB), col); B.dy = dy; };
      face(a0, a1, z1, gl, g + 0.4, K.enamel); face(a0, a1, z1 + 0.004, gl, g + 0.07, K.dark); face(a0, a1, z1 + 0.006, g + 0.36, g + 0.42, K.steel); wall(P(a0, z0), P(a0, z1), gl, g + y1, K.steel2); wall(P(a1, z1), P(a1, z0), gl, g + y1, K.steel2); face(a0, a1, z0 + 0.03, g + 0.4, g + y1, K.lampw);
      H(a0, a1, zt, z0, y1 + 0.03, K.steel); face(a0, a1, zt, g + y1 - 0.03, g + y1 + 0.03, K.steel); wA(-1.4, () => face(a0 + 0.04, a1 - 0.04, zt - 0.05, g + y1 - 0.075, g + y1 - 0.035, K.lampw));
      for (let i = 0; i <= nb; i++) { const u = a0 + i * bw; beam(B, P(u, z1), P(u, zt), g + 0.42, g + y1, 0.022, 0.02, K.steel); }
      const N9 = Q.g; for (let i = 0; i < nb; i++) { const u0 = a0 + i * bw + 0.014, u1 = u0 + bw - 0.028; X.leaf([V(u0, z1 - 0.03, 0.43), V(u1, z1 - 0.03, 0.43), V(u1, z0 + 0.05, 0.56), V(u0, z0 + 0.05, 0.56)], 'g_' + N9[(i + f.s) % N9.length], { lit: 0.72 }); X.leaf([V(u0, zt - 0.03, 0.79), V(u1, zt - 0.03, 0.79), V(u1, z0 + 0.05, 0.9), V(u0, z0 + 0.05, 0.9)], 'g_' + N9[(i * 2 + 1 + f.s) % N9.length], { lit: 0.72 }); face(u0, u1, zt - 0.028, g + 0.755, g + 0.79, K.steel);
        if (r() < 0.6) { const j = Math.floor(r() * 16), uc = (u0 + u1) / 2, zc = zt - 0.1; X.leaf([V(uc - 0.085, zc, y1 + 0.03), V(uc + 0.085, zc, y1 + 0.03), V(uc + 0.085, zc - 0.03, y1 + 0.15), V(uc - 0.085, zc - 0.03, y1 + 0.15)], 'pop' + j, { lit: true }); } }
      if (gy === null) browse(P, a0, a1, z1, f, roofed); } });
  }
  /** 꽃 양동이 두 줄. 양동이마다 그림 두 장을 엇갈려 세운다(길을 따라 볼 때도 보이게) */
  function buckets(f, P, w, D, r, roofed) { for (const [a0, a1] of spans(w, r)) { const L = a1 - a0, R2 = D > 0.6 ? [[0.66, 0], [0.26, 0.24]] : [[0.32, 0]], zf = R2[0][0] + 0.22; if (L < 0.6) continue; const [lo9, hi9] = lev(P, a0, a1, 0.12, zf); if (hi9 - lo9 > 0.3 || busy(P, a0, a1, 0.05, zf)) continue; st.좌판++; const n9 = Math.max(1, Math.floor(L / 0.42));
      hr(f.hr, () => { for (const [z, h] of R2) { if (h) { wall(P(a0, z + 0.19), P(a1, z + 0.19), lo9 - 0.02, hi9 + h, K.wood); const dy = B.dy; B.dy = 0; const V = (u, q) => { const p = P(u, q); return [p[0], hi9 + h, -p[1]]; }; B.quad(V(a0, z + 0.19), V(a1, z + 0.19), V(a1, 0.03), V(a0, 0.03), K.wood); B.dy = dy; } for (let i = 0; i < n9; i++) { const u = a0 + (L * (i + 0.5)) / n9 + (r() - 0.5) * 0.06, k = Math.floor(r() * 6), g = (h ? hi9 : G(P(u, z))) + h, s = 0.24 + 0.03 * r(), H = 0.66 + 0.08 * r(), o = { lit: true, u0: k / 6 + 0.004, u1: (k + 1) / 6 - 0.004 }; X.leaf([[...P(u - s, z), g], [...P(u + s, z), g], [...P(u + s, z), g + H], [...P(u - s, z), g + H]], 'flower', o); X.leaf([[...P(u, z + s), g], [...P(u, z - s), g], [...P(u, z - s), g + H], [...P(u, z + s), g + H]], 'flower', o); } } });
      block(P, a0, a1, zf, f, roofed, 1); } }
  /** 옷걸이와 수레. 그림은 앞에서 본 것 하나라, 앞뒤 두 장에 옆 장과 윗면을 더해 상자로 세운다(길을 따라 볼 때 한 줄로 보였다) */
  function racks(f, Q, P, w, D, r, roofed) { for (const [i, [a0, a1]] of spans(w, r).entries()) { const name = Q.g[(i + f.s) % Q.g.length], CL = name === 'cloth', L = a1 - a0, W9 = CL ? 1.27 : 1.12, dp = CL ? 0.44 : 0.56, zf = Math.min(D, 0.98), n9 = Math.max(1, Math.floor((L + 0.12) / (W9 + 0.12))), k = Math.min(1, L / W9), gap = (L - n9 * W9 * k) / n9; if (L < 0.85) continue; let e0 = null, e1 = 0; const flush = () => { if (e0 !== null) block(P, e0, e1, zf + 0.04, f, roofed, 1); e0 = null; };
      for (let j = 0; j < n9; j++) { const u0 = a0 + gap / 2 + j * (W9 * k + gap), u1 = u0 + W9 * k, z0 = zf - dp, [lo9, hi9] = lev(P, u0, u1, Math.max(0.12, z0), zf); if (hi9 - lo9 > 0.26 || busy(P, u0, u1, z0, zf)) { flush(); continue; } st.좌판++; if (e0 === null) e0 = u0; e1 = u1; const g = hi9 - 0.01, v = (f.s + j) & 1, at = (a, z, y) => [...P(a, z), g + y];
        hr(f.hr, () => { if (CL) { const o = v ? { u0: 0.031, u1: 0.453, lit: true } : { u0: 0.569, u1: 0.991, lit: true }; for (const z of [zf - 0.05, z0 + 0.05]) X.leaf([at(u0, z, 0), at(u1, z, 0), at(u1, z, 1.62), at(u0, z, 1.62)], name, o); // 옷마다 앞모습: 길을 따라 보면 한 벌씩 겹쳐 보인다
            for (let q = 0; q < 7; q++) { const u = u0 + 0.1 + ((u1 - u0 - 0.2) * q) / 6, L9 = (f.s + q * 3) % 3, h0 = 0.62 + 0.1 * ((q * 7) % 3), s = [0.089, 0.163, 0.236, 0.327][(q + v) % 4]; X.leaf([at(u, zf - 0.02, h0), at(u, z0 + 0.02, h0), at(u, z0 + 0.02, 1.56), at(u, zf - 0.02, 1.56)], 'laundry' + (L9 ? 3 : 0), { lit: true, u0: L9 ? s - 0.03 : s, u1: (L9 ? s - 0.03 : s) + 0.07, v0: 0.02, v1: 0.93 }); } }
          else { const o = v ? { u0: 0.013, u1: 0.387, lit: true } : { u0: 0.478, u1: 0.853, lit: true }, H = 1.12; for (const z of [zf, z0]) X.leaf([at(u0, z, 0), at(u1, z, 0), at(u1, z, H), at(u0, z, H)], name, o); for (const u of [u0 + 0.01, u1 - 0.01]) X.leaf([at(u, zf, 0), at(u, z0, 0), at(u, z0, H), at(u, zf, H)], name, o); X.leaf([at(u0 + 0.03, zf - 0.02, 0.86), at(u1 - 0.03, zf - 0.02, 0.86), at(u1 - 0.03, z0 + 0.02, 0.9), at(u0 + 0.03, z0 + 0.02, 0.9)], name, { ...o, v0: 0.56, v1: 0.86 }); }
          const q = Math.floor(r() * 16), uc = u0 + 0.3, h = CL ? 1.62 : 1.06; X.leaf([at(uc - 0.14, zf + 0.02, h), at(uc + 0.14, zf + 0.02, h), at(uc + 0.14, zf + 0.01, h + 0.2), at(uc - 0.14, zf + 0.01, h + 0.2)], 'pop' + q, { lit: true }); }); }
      flush(); } }
  /** 처마 밑에 매단 알전구. 불빛은 가게마다 한 줄. 모양은 늘 나를 보는 그림 두 장(buildings/kit/lace.js bulb. 2026-12-29: 지름 7.6cm에 52면이었다). 가게가 닫으면 전선과 같이 걷힌다(전에는 전선만 걷히고 유리알이 허공에 남았다) */
  function bulbs(f, P, t, n, w, z, y, r, g0) { const k = Math.max(2, Math.round(w / 1.15)); hr(f.hr, () => { for (let i = 0; i < k; i++) { const u = (w * (i + 0.5)) / k + (r() - 0.5) * 0.16, p = P(u, z), yb = g0 + y - 0.12 - 0.1 * r(); X.bulb(p, yb, g0 + 2.5, K.bulb, K.cord); } }); lights.push({ a: P(0.4, z + 0.1), b: P(w - 0.4, z + 0.1), h: 1.9, gy: g0, kind: 'globe', hr: f.hr }); }
  /** 늘어뜨린 값 종이: 처마 끝에서 */
  function strips(f, Q, P, w, r, g0) { const k = Math.min(9, Math.floor(w / 0.42)), z = 0.24, y1 = g0 + 2.42; hr(f.hr, () => { for (let i = 0; i < k; i++) { if (r() < 0.16) continue; const j = TAN.indexOf(r() < 0.7 ? Q.tan[Math.floor(r() * Q.tan.length)] : '大安売り'), u = (w * (i + 0.5)) / k + (r() - 0.5) * 0.1, hw = 0.075, h = 0.325; X.leaf([[...P(u - hw, z + 0.02), y1 - h], [...P(u + hw, z + 0.02), y1 - h], [...P(u + hw, z), y1], [...P(u - hw, z), y1]], 'tan' + Math.max(0, j), { lit: true }); } }); }
  /** 파라솔(지름 2.2~2.7m): 여덟 폭 */
  function parasol(f, P, w, z, R, r, k0) { const u = w * k0 + (r() - 0.5) * 0.3, p = P(u, z); if (R < 0.85 || busy(P, u - 0.2, u + 0.2, z - 0.2, z + 0.2)) return; const g = G(p), c1 = lin(AWN[Math.floor(r() * 5)]), c2 = r() < 0.4 ? lin('#e6dfc6') : c1, y0 = 2.08, y1 = 2.62, at = (k, q) => { const a = (k * Math.PI) / 4 + f.s; return [p[0] + Math.cos(a) * q, p[1] + Math.sin(a) * q]; }; st.파라솔++;
    hr(f.hr, () => { B.cyl(p, g, g + 0.07, 0.24, 0.22, 10, K.dark); B.cyl(p, g + 0.07, g + y1 + 0.06, 0.021, 0.021, 6, K.pole); for (let k = 0; k < 8; k++) { const A = at(k, R), Z = at(k + 1, R), A2 = at(k, R * 0.5), Z2 = at(k + 1, R * 0.5), col = k & 1 ? c2 : c1; X.cloth([[...A, g + y0], [...Z, g + y0], [...Z2, g + y0 + 0.36], [...A2, g + y0 + 0.36]], col); X.cloth([[...A2, g + y0 + 0.36], [...Z2, g + y0 + 0.36], [...p, g + y1]], col); X.cloth([[...A, g + y0 - 0.12], [...Z, g + y0 - 0.12], [...Z, g + y0], [...A, g + y0]], col); } }); colliders.push([p[0], p[1], 0.12]); }
  /** 파라솔을 편 가게의 납작한 차양과, 그 위에 산더미로 쌓아 둔 빈 골판지 상자(사진: 커먼스 「Vegetable shops in Koufukuji Matsubara Shopping street.jpg」, 妖精書士, CC0) */
  function eaves(f, P, w, t, n, r, g0, pile) {
    const y = g0 + f.y1 + 0.02, d = 1.02, col = lin(['#24563f', '#2b4f7d', '#5a5e60'][Math.floor(r() * 3)]), W = (u, z, h) => { const p = P(u, z); return [p[0], h, -p[1]]; }, dy = B.dy; B.dy = 0; B.quad(W(0, d, y), W(w, d, y), W(w, 0.02, y + 0.05), W(0, 0.02, y + 0.05), col); B.dy = dy; wall(P(0, d), P(w, d), y - 0.2, y, col); for (const u of [0.02, w - 0.02]) beam(B, P(u, 0.02), P(u, d), y - 0.36, y - 0.02, 0.03, 0.03, K.steel2);
    if (!pile) return; for (const [z, m] of [[0.32, 3.4], [0.74, 2.3]]) for (let u = 0.3; u < w - 0.25; u += 0.4 + 0.12 * r()) { const k = Math.floor(r() * m); let y0 = y + 0.05 * (1 - z / d) + 0.004; for (let q = 0; q < k; q++) { const a = (r() - 0.5) * (q ? 0.7 : 0.3), c9 = Math.cos(a), s9 = Math.sin(a), tu = [t[0] * c9 + n[0] * s9, t[1] * c9 + n[1] * s9], nu = [n[0] * c9 - t[0] * s9, n[1] * c9 - t[1] * s9], h = 0.17 + 0.09 * r(), hx = 0.18 + 0.045 * r(), hy = 0.14, p = P(u + (r() - 0.5) * 0.08, z), e = i => [p[0] + nu[0] * (hy + 0.003) + tu[0] * hx * i, p[1] + nu[1] * (hy + 0.003) + tu[1] * hx * i]; B.obox(p, tu, hx, hy, y0, y0 + h, K.card); X.leaf([[...e(-1), y0], [...e(1), y0], [...e(1), y0 + h], [...e(-1), y0 + h]], 'box' + Math.floor(r() * 4)); y0 += h; } }
  }

  /** 삼각 깃발 줄: 길을 비스듬히 오가며 가로지른다. 지붕이 있는 거리에는 없다 */
  function pennants(s) {
    const o = s.e.tag.shop; if (o.kind === 'roof' || s.s1 - s.s0 < 4) return; const hw = s.c + s.w, F = FLAGS[Math.floor(((o.h * 977) % 1) * FLAGS.length)].map(lin), P = (t, a) => [s.o[0] + s.d[0] * t + s.n[0] * a, s.o[1] + s.d[1] * t + s.n[1] * a], up = o.d[0] * s.d[0] + o.d[1] * s.d[1] > 0, base = o.t + (P(0, 0)[0] - o.o[0]) * o.d[0] + (P(0, 0)[1] - o.o[1]) * o.d[1], tOf = t => base + (up ? t : -t), k0 = Math.ceil(Math.min(tOf(s.s0), tOf(s.s1)) / STALL.flag), k1 = Math.floor(Math.max(tOf(s.s0), tOf(s.s1)) / STALL.flag), yT = 4.9;
    for (let k = k0; k <= k1; k++) { const g9 = (k * STALL.flag - base) * (up ? 1 : -1), t0 = g9, t1 = Math.max(s.s0, Math.min(s.s1, g9 + (up ? 2.6 : -2.6))), q = k & 1 ? 1 : -1, a = P(t0, q * (hw + 0.05)), b = P(t1, -q * (hw + 0.05)), ga = G(P(t0, 0)) + yT + ((k * 7) % 3) * 0.12, gb = G(P(t1, 0)) + yT + ((k * 5) % 3) * 0.12, L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(6, Math.round(L / 0.4)), sag = 0.075 * L, at = i => { const v = i / n; return [a[0] + (b[0] - a[0]) * v, a[1] + (b[1] - a[1]) * v, ga + (gb - ga) * v - sag * 4 * v * (1 - v)]; }; st.깃발줄++;
      for (let i = 0; i < n; i++) { const p = at(i), z = at(i + 1), m = at(i + 0.5), ax = [(z[0] - p[0]) * 0.27, (z[1] - p[1]) * 0.27, (z[2] - p[2]) * 0.27], h = 0.31; X.cloth([[p[0], p[1], p[2] - 0.006], [z[0], z[1], z[2] - 0.006], [z[0], z[1], z[2] + 0.006], [p[0], p[1], p[2] + 0.006]], K.pole); X.cloth([[m[0] - ax[0], m[1] - ax[1], m[2] - ax[2]], [m[0], m[1], m[2] - h], [m[0] + ax[0], m[1] + ax[1], m[2] + ax[2]]], F[(((i + k * 3) % F.length) + F.length) % F.length], [0, 1, 0]); } }
  }
  /** 가게가 못 서는 자투리땅: 자전거 줄, 빈 상자 더미 */
  function bit(l) {
    const R = l.gpoly || l.poly; let e = null; for (let i = 0; i < R.length; i++) { const a = R[i], b = R[(i + 1) % R.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; for (const s of S9) { const x = sub(m, s.o), u = dot(x, s.d), o = Math.abs(dot(x, s.n)); if (u > s.s0 - 2 && u < s.s1 + 2 && Math.abs(o - s.c - s.w) < 0.9 && Math.abs(dot([(b[0] - a[0]) / L, (b[1] - a[1]) / L], s.d)) > 0.9 && (!e || L > e.L)) e = { a, b, L, s }; } } if (!e || e.L < 1.6) return; st.자투리++;
    const t = [(e.b[0] - e.a[0]) / e.L, (e.b[1] - e.a[1]) / e.L], c0 = R.reduce((q, p) => [q[0] + p[0] / R.length, q[1] + p[1] / R.length], [0, 0]), sg = (c0[0] - e.a[0]) * -t[1] + (c0[1] - e.a[1]) * t[0] > 0 ? 1 : -1, n = [-t[1] * sg, t[0] * sg], r = mulberry32((l.seed ^ 0x37c1) >>> 0), at = (u, z) => [e.a[0] + t[0] * u + n[0] * z, e.a[1] + t[1] * u + n[1] * z];
    if (r() < 0.72) for (let u = 0.55; u < e.L - 0.4; u += 0.5 + 0.14 * r()) { if (r() < 0.12) continue; const p = at(u, 1.0); if (colliders.slice(0, nCol).some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.9)) continue; (c.rackBikes ||= []).push([p[0], p[1], Math.atan2(n[1], n[0]) + (r() - 0.5) * 0.12, G(p)]); }
    else for (let u = 0.4; u < e.L - 0.5; u += 0.5) { const n9 = Math.floor(r() * 5); for (let q = 0; q < n9; q++) { const p = at(u + 0.22, 0.75), g = G(p), k = Math.floor(r() * 8), y0 = g + q * 0.19, a = at(u, 0.6), b = at(u + 0.44, 0.6); X.leaf(sg > 0 ? [[...a, y0], [...b, y0], [...b, y0 + 0.185], [...a, y0 + 0.185]] : [[...b, y0], [...a, y0], [...a, y0 + 0.185], [...b, y0 + 0.185]], 'box' + k); B.obox(at(u + 0.22, 0.765), t, 0.218, 0.16, y0, y0 + 0.182, K[['card', 'card', 'card', 'card', 'foam', 'green', 'orange', 'blue'][k]]); } if (n9) colliders.push([...at(u + 0.22, 0.76), 0.24]); }
  }
}
