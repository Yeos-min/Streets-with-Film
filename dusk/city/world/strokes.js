// 큰길 획을 「필요할 때 하나씩」 계산한다(창 없음). free(씨앗) → skip(씨앗) → cut(씨앗). 규칙은 skel2w.py 와 같고, 우선순위가 더 높은 획만 부르므로 반드시 끝난다.
import { PBR } from './citydata.js'; import { K } from './geo.js';
const PI = Math.PI, ang = a => Math.atan2(Math.sin(a), Math.cos(a)), d2 = a => Math.abs(Math.atan2(Math.sin(2 * a), Math.cos(2 * a))) / 2, rad = d => (d * PI) / 180, lerp = (K, d) => { const u = Math.min(K.length - 1.001, d / 1000), k = Math.floor(u); return K[k] + (K[k + 1] - K[k]) * (u - k); };
export function makeStrokes(D) {
  const { g, hu, OX, OY, PK, dC, vn2, vn1, band } = D, STEP = 40, C = 100, S = g.cseed ?? 450, MAXH = Math.max(...g.lch) * 500 + 40; // 한쪽으로 뻗는 가장 긴 길이
  const pw = (s, c, ...t) => { const u = s / c, i = Math.floor(u), f = (u - i) * c, tr = g.wtr ?? 80; if (f < c - tr) return hu(...t, i); let q = (f - (c - tr)) / tr; q = q * q * (3 - 2 * q); return hu(...t, i) * (1 - q) + hu(...t, i + 1) * q; };
  const sp = (x, y) => 2000 / Math.max(0.8, lerp(g.dh, dC(x, y)) * (1 + g.gd * (vn2(x, y, g.gc, 'gd') * 2 - 1)));
  const snap4 = (tg, h) => { let b = 0, bd = 9; for (let j = 0; j < 4; j++) { const z = tg + (j * PI) / 2, d = Math.abs(ang(z - h)); if (d < bd) { bd = d; b = z; } } return b; };
  const M = new Map(), key = K, st = { free: 0, cut: 0, skip: 0 };
  const seed = (i, j) => { const k = key(i, j); let s = M.get(k); if (!s) M.set(k, (s = { i, j, k, x: (i + 0.5 + (hu('ts', i, j, 0) * 2 - 1) * 0.45) * S - OX, y: (j + 0.5 + (hu('ts', i, j, 1) * 2 - 1) * 0.45) * S - OY, pri: hu('pri', i, j) })); return s; };
  const lmax = s => { if (s.L) return s.L; const r = hu('lm', s.i, s.j); let a = 0; s.L = g.lch[g.lch.length - 1] * 1000; for (let q = 0; q < g.lch.length; q++) { a += g.lp[q]; if (r < a) { s.L = g.lch[q] * 1000; break; } } return s.L; };
  // 자유 경로: 씨앗에서 두 쪽으로. 점 하나에 수 셋(x, y, 방향)을 한 줄 배열에 이어 담는다(점마다 배열을 두면 쓰레기 치우는 시간이 셈하는 시간만큼 들었다, 2026-12-26)
  const BUF = new Float64Array(3 * (Math.ceil(MAXH / STEP) + 8)), free = s => { if (s.f) return s.f; st.free++; const { i, j } = s, old = hu('old', i, j) < g.old, L = lmax(s), h0 = old ? hu('h0', i, j) * PI : PK.near(s.x, s.y)[0].r + (hu('ax2', i, j) < 0.5 ? PI / 2 : 0);
    const wa = rad(g.wamp[0] + hu('wa', i, j) * (g.wamp[1] - g.wamp[0])), wl = g.wlen[0] + hu('wl', i, j) * (g.wlen[1] - g.wlen[0]), ph = hu('ph', i, j) * 5000, mx = rad(g.turn ?? 6), o = [];
    for (const sg of [1, -1]) { let x = s.x, y = s.y, h = h0 + (sg > 0 ? 0 : PI), run = 0; const h00 = h; let n = 0; while (run < L / 2 && Math.abs(h - h00) < rad(g.maxturn ?? 75)) { let t = h; if (old) { const fa = rad(180 * vn1((x + OX) * 0.7 + (y + OY) * 0.3, g.oc ?? 2500, 'of', i, j)); t = h + (0.35 * Math.atan2(Math.sin(2 * (fa - h)), Math.cos(2 * (fa - h)))) / 2; } else { const p = PK.near(x, y)[0]; if (hu('fol', ...p.k) < g.fol) { const b = snap4(p.r, h); if (Math.abs(ang(b - h)) < rad(g.snap)) t = b; } }
        const dl = ang(t - h); h += Math.max(-mx, Math.min(mx, dl)); const hw = h + wa * (pw(run * sg + ph, wl, 'wb', i, j) * 2 - 1); x += STEP * Math.cos(hw); y += STEP * Math.sin(hw); run += STEP; BUF[n++] = x; BUF[n++] = y; BUF[n++] = h; } o.push(BUF.slice(0, n)); }
    return (s.f = o); };
  // 어떤 자리 (x,y) 둘레 R 안을 지나갈 수 있는 씨앗: 제 길이만큼만 멀리서 온다
  const higher = (x, y, R, pri, fn) => { const q = (MAXH + R) / S, a = Math.floor((x + OX) / S), b = Math.floor((y + OY) / S), n = Math.ceil(q) + 1; for (let i = a - n; i <= a + n; i++) for (let j = b - n; j <= b + n; j++) { const s = seed(i, j); if (s.pri <= pri) continue; const D2 = (s.x - x) ** 2 + (s.y - y) ** 2; if (D2 < (lmax(s) / 2 + STEP + R) ** 2) if (fn(s)) return true; } return false; };
  const A = D.art.map((r, n) => ({ n, K: r.k, P: r.pts.map((p, t) => { const q = r.pts, a = q[Math.max(t - 1, 0)], b = q[Math.min(t + 1, q.length - 1)]; return [p[0], p[1], Math.atan2(b[1] - a[1], b[0] - a[0])]; }) })), AG = new Map(); // 간선
  const cell = (x, y) => K(Math.floor(x / C), Math.floor(y / C)), put = (G, p, o) => { const k = cell(p[0], p[1]); let a = G.get(k); a ? a.push([p, o]) : G.set(k, [[p, o]]); };
  for (const a of A) for (const p of a.P) put(AG, p, a);
  const inR = (G, x, y, R, fn) => { const n = Math.floor(R / C) + 1, a = Math.floor(x / C), b = Math.floor(y / C); for (let i = a - n; i <= a + n; i++) for (let j = b - n; j <= b + n; j++) { const q = G.get(K(i, j)); if (q) for (const e of q) if ((e[0][0] - x) ** 2 + (e[0][1] - y) ** 2 < R * R) fn(e); } };
  const skip = s => { if (s.sk !== undefined) return s.sk; st.skip++; const R = sp(s.x, s.y) * g.skipr; let hit = false; inR(AG, s.x, s.y, R, () => (hit = true)); if (!hit) { const R2 = R * R, sx = s.x, sy = s.y; hit = higher(sx, sy, R, s.pri, q => { for (const P of free(q)) for (let i = 0; i < P.length; i += 3) { const u = P[i] - sx, v = P[i + 1] - sy; if (u * u + v * v < R2) return true; } return false; }); } return (s.sk = hit); };
  return { D, A, hu, st, seed, free, skip, sp, band, higher, inR, AG, cell, put, S, OX, OY, STEP, C, PK, snap4, g, lmax, M, MAXH, PBR };
}
