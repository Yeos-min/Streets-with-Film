// 땅 모양 B(예오스, 2026-12-20). ../k3c/land.py와 같은 식. 좌표와 해시만 읽는다
const hsh = (i, j, s) => { let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(s, 2147483647) + Math.imul(Math.imul(s, s), 1013)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; h = Math.imul(h ^ (h >>> 16), 2246822519) >>> 0; return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
export function vn(x, y, c, s) { const gx = x / c, gy = y / c, i = Math.floor(gx), j = Math.floor(gy), fx = gx - i, fy = gy - j, f = t => t * t * t * (t * (t * 6 - 15) + 10), u = f(fx), v = f(fy), g = (a, b) => { const an = 2 * Math.PI * hsh(i + a, j + b, s); return Math.cos(an) * (fx - a) + Math.sin(an) * (fy - b); }; return 1.5 * ((g(0, 0) * (1 - u) + g(1, 0) * u) * (1 - v) + (g(0, 1) * (1 - u) + g(1, 1) * u) * v); }
const cl = (t, a, b) => Math.max(a, Math.min(b, t)), ss = t => { t = cl(t, 0, 1); return t * t * (3 - 2 * t); };
export const P = { top: 25, big: 2200, low: -0.22, vmain: 1150, vside: 520, wm: 0.055, ws: 0.05, reach: 0.55, sc: 0.20, soft: 5.2, warp: 230, oct: 0.12, ox: 0, oy: 0 };
/** rivers: [{ y: x => 강 가운데 y, half }] */
export function makeLand(seed, rivers = [], o = {}) { const Q = { ...P, ...o };
  return (x, y) => { const X = x + Q.ox, Y = y + Q.oy, wx = X + Q.warp * vn(X, Y, 620, seed + 1) + 0.35 * Q.warp * vn(X, Y, 230, seed + 2), wy = Y + Q.warp * vn(X, Y, 620, seed + 3) + 0.35 * Q.warp * vn(X, Y, 230, seed + 4);
    let n = vn(wx, wy, Q.big, seed + 5) + Q.oct * vn(wx, wy, Q.big * 0.42, seed + 6) - Q.low;
    for (const r of rivers) { const yc = r.y(x), d = Math.abs(y - yc) - r.half, w0 = (40 + 330 * cl(0.45 + 0.8 * vn(x, yc + Math.sign(y - yc) * 300, 650, seed + 9), 0, 1.3)) * (r.val ?? 1); n = Math.min(n, (d - w0) / 1100); }
    if (n <= 0) return 0;
    const up = cl(n / Q.reach, 0, 1), m = Math.abs(vn(wx, wy, Q.vmain, seed + 7)), s = Math.abs(vn(wx, wy, Q.vside, seed + 8)), k = Q.soft * (1 + 0.75 * vn(X, Y, 760, seed + 12)), wall = (a, w) => ss((a - w * 0.35) / (w * k));
    const fm = up ** 1.1, fs = cl(up * 1.15 + 0.42 + 0.5 * (1 - Math.exp(-m / 0.12)), 0, 1), e = ss(n / (Q.sc * (1 + 0.6 * vn(X, Y, 900, seed + 13)))), hm = fm + (1 - fm) * wall(m, Q.wm + 0.05 * (1 - up)), hs = fs + (1 - fs) * wall(s, Q.ws);
    return Math.max(0, Q.top * e * Math.min(hm, hs) * (0.9 + 0.10 * vn(X, Y, 900, seed + 10) + 0.05 * vn(X, Y, 340, seed + 11))); }; }
