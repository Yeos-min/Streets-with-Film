// 가게 거리(2026-12-24, 예오스: 우리 시장거리도 없디 알제?): 길에 붙은 표시(s.e.tag.shop, city/world/shopstreets.js)를 보고 지붕·입구 아치·가로등·깃발·붉은 등을 세운다. 새 도시만
//   roof 지붕 있는 상점가: 양옆 기둥(5m마다), 둥근 지붕틀, 빛이 드는 지붕, 매단 등과 거리 이름 깃발, 입구의 이름판
//   open·stem 상점 길: 입구 아치, 깃발 달린 가로등(16m마다 엇갈려)
//   bar 술집 골목: 입구의 작은 문틀, 머리 위로 걸린 붉은 등 줄
// 근거: 조사/2026-12-14_시장아케이드.md(전면 지붕은 폭 4~8m 길, 기둥 말고는 땅에서 6m 위, 처마가 고르면 4.5m까지. 지붕 폭의 1/8은 열어 둔다). 모양·간격은 Claude가 정했다
import { lin } from '../../src/util.js';
import { beam } from './piers.js'; import { lantern } from '../buildings/kit/lamps.js';
import { SignSheet, sheetKind } from './stationsigns.js';
const K = Object.fromEntries(Object.entries({ white: '#dcd9cf', steel: '#8a9490', dark: '#2b2d30', conc: '#9a968c', lamp: '#fff1d6', skin: '#8fa3a0', red: '#c02c1a', red2: '#d84a26', wood: '#5b4433', top: '#8e9a98' }).map(([k, v]) => [k, lin(v)]));
const AW = 1024, AH = 512, F = '"Yu Gothic","Hiragino Sans","Noto Sans JP","Meiryo",sans-serif', CELLS = { gate: [0, 0, 1024, 170], flag: [0, 176, 130, 330], flag2: [136, 176, 130, 330], hang: [272, 176, 400, 130], sale: [272, 312, 400, 130], bar: [678, 176, 340, 110], lan: [678, 292, 110, 150] };
function paint(g, o) {
  const [T, L] = o.th, box = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); }, txt = (s, c, x, y, w, px, wt = 800, sp = 0) => { g.fillStyle = c; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `${wt} ${px}px ${F}`; if ('letterSpacing' in g) g.letterSpacing = sp + 'px'; g.fillText(s, x, y, w); if ('letterSpacing' in g) g.letterSpacing = '0px'; }, col = (s, c, x, y0, y1, px) => { const n = s.length, st = Math.min(px * 1.12, (y1 - y0) / n); for (let i = 0; i < n; i++) txt(s[i], c, x, (y0 + y1) / 2 + (i - (n - 1) / 2) * st, 200, Math.min(px, st * 0.92)); };
  box(T, 0, 0, AW, AH);
  { const [x, y, w, h] = CELLS.gate; box(L, x, y, w, h); box(T, x, y, w, 16); box(T, x, y + h - 16, w, 16); txt(o.name, T, x + w / 2, y + h / 2 + 4, w * 0.86, 104, 900, 10); }
  for (const [k, a, b] of [['flag', T, L], ['flag2', L, T]]) { const [x, y, w, h] = CELLS[k]; box(a, x, y, w, h); box(b, x + 8, y + 8, w - 16, 5); box(b, x + 8, y + h - 13, w - 16, 5); col(k === 'flag' ? o.name.replace('商店街', '') : '商店街', b, x + w / 2, y + 26, y + h - 26, 58); }
  { const [x, y, w, h] = CELLS.hang; box(L, x, y, w, h); box(T, x, y + h - 14, w, 14); txt(o.name, T, x + w / 2, y + h / 2 - 4, w * 0.88, 46); }
  { const [x, y, w, h] = CELLS.sale; box('#d8321f', x, y, w, h); box('#f4cf2e', x, y, w, 12); box('#f4cf2e', x, y + h - 12, w, 12); txt(o.h < 0.5 ? '歳末大売出し' : 'お買物は商店街で', '#fff', x + w / 2, y + h / 2 + 2, w * 0.88, 50, 900); }
  { const [x, y, w, h] = CELLS.bar; box('#2a1d16', x, y, w, h); g.strokeStyle = '#c8452f'; g.lineWidth = 6; g.strokeRect(x + 7, y + 7, w - 14, h - 14); txt(o.name, '#ffdf9a', x + w / 2, y + h / 2 + 2, w * 0.82, 50, 800, 4); }
  { const [x, y, w, h] = CELLS.lan; box('#e2412a', x, y, w, h); box('#1d1513', x, y, w, 12); box('#1d1513', x, y + h - 12, w, 12); col(o.h < 0.5 ? '酒場' : '横丁', '#1d1513', x + w / 2, y + 18, y + h - 18, 52); }
}
export function arcades(c) {
  const { N, B, G, far, spec, lights, colliders } = c; if (!spec || !spec.world) return; const L9 = N.segs.filter(s => s.e.tag && s.e.tag.shop); if (!L9.length) return; const fn = B.fn, dy = B.dy; B.fn = null; B.dy = 0;
  const DR = (c.built?.doors || []).map(d => ({ p: [(d.p0[0] + d.p1[0]) / 2, (d.p0[1] + d.p1[1]) / 2], w: Math.hypot(d.p1[0] - d.p0[0], d.p1[1] - d.p0[1]) / 2 }));
  const sheets = (c.shopSigns ||= new Map()), wA = (x, f) => { const a = B.aux; B.aux = x; f(); B.aux = a; };
  for (const s of L9) { const o = s.e.tag.shop, SG = sheets.get(o.id) || sheets.set(o.id, new SignSheet(o, CELLS, paint, AW, AH)).get(o.id), th = lin(o.th[0]), P = (t, a) => [s.o[0] + s.d[0] * t + s.n[0] * a, s.o[1] + s.d[1] * t + s.n[1] * a], up = o.d[0] * s.d[0] + o.d[1] * s.d[1] > 0, tOf = t => { const p = P(t, 0); return o.t + (p[0] - o.o[0]) * o.d[0] + (p[1] - o.o[1]) * o.d[1]; }, V = (t, a, y) => { const p = P(t, a); return [p[0], y, -p[1]]; };
    /** 문 앞을 비킨다(2026-12-27, 검사 도구가 찾음: 가게 문 한가운데 앞에 지붕 기둥이 섰다): 길 자리 t의 가 쪽(q ±1)에 반폭 r인 기둥이 서도 되나 */
    const free = (t, q, r) => !DR.some(d => { const x = d.p[0] - s.o[0], y = d.p[1] - s.o[1], v = (x * s.n[0] + y * s.n[1]) * q; return v > hw - 0.5 && v < hw + 1.6 && Math.abs(x * s.d[0] + y * s.d[1] - t) < d.w + r + 0.1; });
    const L = s.e.L ?? s.s1, head = up ? o.first : o.last, tail = up ? o.last : o.first, hw = s.c + s.w, sg0 = up ? 1 : -1;
    /** 입구: 처음과 끝. 바깥(거리 밖)을 보는 쪽 d(±1: 토막의 앞 방향) */
    const ends = []; if (head) ends.push([s.s0 + 0.5, -1]); if (tail) ends.push([s.s1 - 0.5, 1]);
    if (o.kind === 'roof') roof(s); else if (o.kind === 'bar') bar(s); else shopLamps(s);

    function gate(t, d, { y0, h, post = 0.16, board = 'gate', boardW, z = 0 }) { const g = G(...P(t, 0)), W = hw - 0.12, bw = boardW || 2 * W, y = g + y0; for (const a of [-1, 1]) { const p = P(t, a * W), gy = G(...p); B.obox(p, s.d, post, post, gy - 0.3, y + h * 0.5, th); B.obox(p, s.d, post + 0.09, post + 0.09, gy - 0.3, gy + 0.55, K.conc); colliders.push([p[0], p[1], post + 0.14]); } const p = P(t, 0); B.obox(p, s.n, bw / 2 + 0.08, 0.12, y - 0.08, y + h + 0.08, K.white); B.obox(p, s.n, bw / 2 + 0.2, 0.16, y + h + 0.08, y + h + 0.2, th); for (const q of [1, -1]) SG.board(p, [s.d[0] * q, s.d[1] * q], bw, y, y + h, board, true, 0.135); void d; void z; }

    function shopLamps(s) {
      if (!far || ends.length) for (const [t, d] of ends) { if (s.s1 - s.s0 < 5) continue; const w = 2 * (hw - 0.12), h = Math.min(1.25, w * 0.166); let q = 0; while (q < 4 && !(free(t - d * (0.6 + q), 1, 0.26) && free(t - d * (0.6 + q), -1, 0.26))) q += 0.5; if (q >= 4 || s.s1 - s.s0 < 8 + q) q = 0; gate(t - d * (0.6 + q), d, { y0: 4.75, h }); }
      if (far) return; const a0 = s.w > 0 ? s.c + 0.45 : s.c - 0.28, STEP = 16; for (let k = Math.ceil((Math.min(tOf(s.s0), tOf(s.s1)) + 5) / STEP); k * STEP < Math.max(tOf(s.s0), tOf(s.s1)) - 4; k++) { let t = s.s0 + Math.abs(k * STEP - tOf(s.s0)); let side = (k & 1 ? 1 : -1) * sg0; if (hw - a0 < 1.3 && !free(t, side, 0.12)) { const q = [side, -side].flatMap(g => [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4, 3.2, -3.2].map(v => [g, v])).find(([g, v]) => free(t + v, g, 0.12)); if (q) { side = q[0]; t += q[1]; } } /* 좁은 길에서는 가게 문 앞을 비킨다(2026-12-28) */ if (t < s.s0 + 1.5 || t > s.s1 - 1.5) continue; const p = P(t, side * a0), g = G(...p) + (s.w > 0 ? 0.15 : 0), inn = [-s.n[0] * side, -s.n[1] * side]; if (c.inBr && c.inBr(p, 0.6)) continue;
        B.cyl(p, g, g + 0.7, 0.11, 0.09, 8, th); B.cyl(p, g + 0.7, g + 4.7, 0.055, 0.045, 8, th); colliders.push([p[0], p[1], 0.16]); const arm = [p[0] + inn[0] * 0.55, p[1] + inn[1] * 0.55]; beam(B, p, arm, g + 4.6, g + 4.75, 0.05, 0.06, th);
        for (const q of [0, 1]) { const z = q ? arm : [p[0] - inn[0] * 0.05, p[1] - inn[1] * 0.05], y = g + (q ? 4.35 : 4.72); B.cyl(z, y + 0.3, y + 0.38, 0.15, 0.04, 8, th); wA(-1.5, () => { B.cyl(z, y, y + 0.15, 0.08, 0.17, 8, K.lamp); B.cyl(z, y + 0.15, y + 0.3, 0.17, 0.13, 8, K.lamp); }); }
        lights.push({ a: arm, b: arm, h: 4.3, gy: G(...p), kind: 'globe' }); const fp = [p[0] + inn[0] * 0.36, p[1] + inn[1] * 0.36]; B.obox([p[0] + inn[0] * 0.33, p[1] + inn[1] * 0.33], inn, 0.33, 0.015, g + 3.9, g + 3.93, th); for (const q of [1, -1]) SG.board(fp, [s.d[0] * q, s.d[1] * q], 0.5, g + 2.62, g + 3.88, k % 4 < 2 ? 'flag' : 'flag2', false, 0.008); } }

    function bar(s) {
      for (const [t0, d0] of ends) { if (s.s1 - s.s0 < 3) continue; let t = t0; for (const v of [0, 0.5, 1, 1.5, 2, 2.5, 3]) if (s.s1 - s.s0 > 4 + v && free(t0 - d0 * v, 1, 0.1) && free(t0 - d0 * v, -1, 0.1)) { t = t0 - d0 * v; break; } const g = G(...P(t, 0)), W = hw - 0.08; for (const a of [-1, 1]) { const p = P(t, a * W); B.obox(p, s.d, 0.07, 0.07, G(...p) - 0.2, g + 3.5, K.wood); colliders.push([p[0], p[1], 0.12]); } const p = P(t, 0), w = Math.min(2 * W, 3.2), h = w * 0.3235; B.obox(p, s.n, W + 0.1, 0.06, g + 2.62, g + 2.72, K.wood); B.obox(p, s.n, w / 2 + 0.05, 0.09, g + 2.76, g + 2.84 + h, K.wood); for (const q of [1, -1]) SG.board(p, [s.d[0] * q, s.d[1] * q], w, g + 2.8, g + 2.8 + h, 'bar', true, 0.1); }
      if (far) return; const a0 = hw - 0.1; for (let t = s.s0 + 1.2, k = 0; t < s.s1 - 0.8; t += 2.1, k++) { const p = P(t, (k & 1 ? 1 : -1) * (a0 - 0.12)), g = G(...p) + 2.35; lantern(B, p, g + 0.06, g + 0.5, 0.125, 2); if (k % 3 === 0) lights.push({ a: p, b: p, h: 2.5, gy: G(...p), kind: 'lantern' }); }
      const wp = (c.catWire ||= []); for (const q of [-1, 1]) for (let t = s.s0 + 0.6; t + 4.2 < s.s1; t += 4.2) { const A = P(t, q * (a0 - 0.12)), Z = P(t + 4.2, q * (a0 - 0.12)); wp.push(A[0], G(...A) + 2.86, -A[1], Z[0], G(...Z) + 2.86, -Z[1]); } }

    /** 둥근 지붕. 갈림목에서는 이어지는 토막 쪽으로 가운데까지 뻗어 잇는다 */
    function roof(s) {
      const W = hw - 0.14, He = 5.3, Rz = Math.max(0.9, W * 0.42), t0 = head ? s.s0 + 0.2 : Math.min(s.s0, 0.02), t1 = tail ? s.s1 - 0.2 : Math.max(s.s1, L - 0.02), M = 8, arc = i => { const u = -1 + (2 * i) / M; return [u * W, He + Rz * (1 - u * u)]; }, g = t => G(...P(Math.max(s.s0, Math.min(s.s1, t)), 0));
      const n = Math.max(1, Math.round((t1 - t0) / 5)), st = (t1 - t0) / n;
      for (let k = 0; k <= n; k++) { const t = t0 + st * k, y = g(t), inS = t > s.s0 - 0.1 && t < s.s1 + 0.1; if (inS) for (const a of [-1, 1]) { let t9 = t; for (const q of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6, 2, -2]) if (t + q > s.s0 + 0.1 && t + q < s.s1 - 0.1 && free(t + q, a, 0.14)) { t9 = t + q; break; } /* 기둥만 옮긴다: 지붕틀은 옆 도리에 얹힌다 */ const p = P(t9, a * W), gy = G(...p); B.obox(p, s.d, 0.075, 0.075, gy - 0.3, y + He, K.white); if (!far) B.obox(p, s.d, 0.12, 0.12, gy - 0.3, gy + 0.9, th); colliders.push([p[0], p[1], 0.14]); }
        if (!far) { for (let i = 0; i < M; i++) { const [a0, h0] = arc(i), [a1, h1] = arc(i + 1); beam(B, P(t, a0), P(t, a1), y + h0 - 0.02, y + h1 - 0.02, 0.09, 0.14, K.white); } beam(B, P(t, -W), P(t, W), y + He + 0.02, y + He + 0.02, 0.06, 0.08, K.white); } }
      for (let k = 0; k < n; k++) { const a = t0 + st * k, b = a + st, ya = g(a), yb = g(b), m = (a + b) / 2, ym = g(m);
        for (const q of [-1, 1]) { beam(B, P(a, q * W), P(b, q * W), ya + He + 0.1, yb + He + 0.1, 0.14, 0.24, th); beam(B, P(a, q * (W + 0.1)), P(b, q * (W + 0.1)), ya + He - 0.08, yb + He - 0.08, 0.2, 0.1, K.white); } // 옆 도리와 빗물받이
        for (let i = 0; i < M; i++) { const [a0, h0] = arc(i), [a1, h1] = arc(i + 1), open = (i === 0 || i === M - 1); if (open) continue; /* 옆 두 칸은 열어 둔다(연기 빠짐) */ wA(35.4, () => B.quad(V(a, a0, ya + h0 + 0.05), V(b, a0, yb + h0 + 0.05), V(b, a1, yb + h1 + 0.05), V(a, a1, ya + h1 + 0.05), K.top)); wA(-2.2, () => B.quad(V(a, a1, ya + h1), V(b, a1, yb + h1), V(b, a0, yb + h0), V(a, a0, ya + h0), SKIN)); }
        if (far) continue; const T = Math.round(tOf(m) / 5);
        for (const q of [-0.42, 0.42]) { const p = P(m, q * W), y = ym + He + 0.35; B.obox(p, s.d, 0.7, 0.07, y - 0.05, y + 0.03, K.white); wA(-1.3, () => B.obox(p, s.d, 0.66, 0.05, y - 0.1, y - 0.05, K.lamp)); } if (((T % 2) + 2) % 2 === 0) lights.push({ a: P(m, 0), b: P(m, 0), h: 5, gy: ym, kind: 'globe' });
        const z = ((T % 3) + 3) % 3, y = ym + He - 0.12; if (z === 0) { const p = P(m, 0); for (const q of [1, -1]) SG.board(p, [s.d[0] * q, s.d[1] * q], 1.7, y - 0.55, y, 'hang', true, 0.03); B.obox(p, s.n, 0.86, 0.025, y - 0.56, y + 0.01, K.white); } else for (const q of [-0.62, 0.62]) { const p = P(m, q * W); for (const e of [1, -1]) SG.board(p, [s.d[0] * e, s.d[1] * e], 0.46, y - 1.17, y, z === 1 ? 'flag' : 'flag2', false, 0.006); } }
      for (const [t, d] of ends) { const T = d < 0 ? t0 : t1, p = P(T + d * 0.1, 0), y = g(T) + He - 0.35, w = 2 * W + 0.1, h = w * 0.166; // 입구 이름판과 박공
        B.obox(p, s.n, W + 0.12, 0.14, y - 0.06, y + h + 0.06, K.white); for (const q of [1, -1]) SG.board(p, [s.d[0] * q, s.d[1] * q], w, y, y + h, 'gate', true, 0.155); for (const a of [-1, 1]) { const z = P(T + d * 0.1, a * W); B.obox(z, s.d, 0.16, 0.16, G(...z) - 0.3, y + h, th); }
        for (let i = 0; i < M; i++) { const [a0, h0] = arc(i), [a1, h1] = arc(i + 1); beam(B, P(T + d * 0.1, a0 * 1.03), P(T + d * 0.1, a1 * 1.03), g(T) + h0 + 0.12, g(T) + h1 + 0.12, 0.3, 0.3, th); } void t; }
      (c.covers ||= []).push([...P(t0, 0), ...P(t1, 0), W, g((t0 + t1) / 2) + He, 1]); }
  }
  B.fn = fn; B.dy = dy;
}
const SKIN = lin('#8fa3a0').map(v => v * 0.42);
sheetKind('arcade', paint, AW, AH);
