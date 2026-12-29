// 바닥에 굽는 불빛의 셈(2026-12-26에 floor.js에서 떼어 냈다: 일꾼에서도 돌게 three 없이).
/**
 * 도로 조명 기구의 빛 갈래(2026-12-28): 바로 밑보다 옆 60도쯤으로 더 세게 보내서 30m쯤 떨어진 등 사이도 고르게 밝힌다(길의 밝기는 가장 어두운 데가 평균의 0.4 넘게:
 *   도로조명시설설치기준의 종합 균제도, https://www2.panasonic.biz/jp/lighting/plam/manual/plan/road/ ). 전에는 사방으로 같은 점 하나라 등 밑만 밝고 사이는 캄캄했다.
 * 생활도로의 방범등도 같은 꼴로 본다(기준: 길의 평균 5lx·3lx, 가운데 줄에서 가장 어두운 데 1lx·0.5lx. 일본방범설비협회 SES E1901 https://ssaj.or.jp/pubdoc/pdf/sese/E1901-4.pdf).
 * r2 땅에서 잰 거리의 제곱, h 등 높이. 온 빛의 양은 전과 같다(갈래의 꼴은 Claude가 정했다)
 */
export function batwing(r2, h) { const c = h / Math.sqrt(r2 + h * h), s = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }; return 0.91 * (0.75 + s(0.1, 0.5, 1 - c)) * s(0.1, 0.3, c); }
const BINS = 96, TAU = 2 * Math.PI;
/**
 * 가로등에서 사방으로 첫 건물까지의 거리(2026-12-28): 전에는 빛이 건물을 뚫고 뒷골목까지 닿았다. shade = 건물 바닥 둘레의 토막들 [x0, y0, x1, y1, …]
 * → 96방향의 거리(막는 것이 없으면 R)
 */
export function skyline(px, py, R, shade) {
  const D = new Float32Array(BINS).fill(R + 9);
  for (let i = 0; i < shade.length; i += 4) {
    const ax = shade[i] - px, ay = shade[i + 1] - py, bx = shade[i + 2] - px, by = shade[i + 3] - py; if (Math.min(ax, bx) > R || Math.max(ax, bx) < -R || Math.min(ay, by) > R || Math.max(ay, by) < -R) continue;
    const a0 = Math.atan2(ay, ax); let da = Math.atan2(by, bx) - a0; if (da > Math.PI) da -= TAU; else if (da < -Math.PI) da += TAU; const lo = (da < 0 ? a0 + da : a0) / TAU * BINS, hi = (da < 0 ? a0 : a0 + da) / TAU * BINS, ex = bx - ax, ey = by - ay;
    for (let k = Math.ceil(lo); k <= hi; k++) { const a = (k / BINS) * TAU, c = Math.cos(a), s = Math.sin(a), den = c * ey - s * ex; if (Math.abs(den) < 1e-6) continue; const t = (ax * ey - ay * ex) / den, m = ((k % BINS) + BINS) % BINS; if (t > 0.3 && t < D[m]) D[m] = t; }
  }
  return D;
}
/** 방향 (x, y), 거리 r인 데에 빛이 닿나 0~1. over: 막힌 데서 더 들어가는 거리(벽이 제 빛을 읽을 자리) */
function open(D, x, y, r, over) { const a = ((Math.atan2(y, x) / TAU) * BINS + BINS) % BINS, i = Math.floor(a) % BINS, f = a - Math.floor(a), v = d => { const q = (d + over + 0.25 - r) / 0.5; return q < 0 ? 0 : q > 1 ? 1 : q; }; return v(D[i]) * (1 - f) + v(D[(i + 1) % BINS]) * f; }
/** 점들의 빛을 격자(rect 왼쪽 아래부터 nx×ny칸, 칸 크기 texel)에 더한다. acc는 칸마다 rgb와 「밝기 × 등 높이」 */
export function accLight(pts, rect, texel, nx, ny, acc) {
  for (const [px, py, h, r, g, b, R, , bat, D] of pts) {
    const i0 = Math.max(0, Math.floor((px - R - rect.x0) / texel)), i1 = Math.min(nx - 1, Math.ceil((px + R - rect.x0) / texel)), lh = (0.2126 * r + 0.7152 * g + 0.0722 * b) * h;
    const j0 = Math.max(0, Math.floor((py - R - rect.y0) / texel)), j1 = Math.min(ny - 1, Math.ceil((py + R - rect.y0) / texel));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = rect.x0 + (i + 0.5) * texel - px, y = rect.y0 + (j + 0.5) * texel - py, r2 = x * x + y * y;
      if (r2 >= R * R) continue;
      const d2 = r2 + h * h, wnd = (1 - r2 / (R * R)) ** 2; let f = ((h / (d2 * Math.sqrt(d2))) * wnd) / Math.PI; if (bat === 1) f *= batwing(r2, h); if (D) { f *= open(D, x, y, Math.sqrt(r2), 0.4); if (!f) continue; }
      const k = (j * nx + i) * 4; acc[k] += r * f; acc[k + 1] += g * f; acc[k + 2] += b * f; acc[k + 3] += lh * f;
    }
  }
}
/**
 * 세운 면이 등에서 바로 받는 빛(2026-12-28. 전에는 벽이 바닥에서 되비친 몫(0.2)만 받아서 가로등 바로 옆의 벽도 캄캄했다): 땅에서 2.5m 높이에서 동·서·북·남을 보는 벽이 받는 밝기 넷.
 * 비스듬한 벽은 셰이더가 두 쪽을 섞는다(같은 사분면의 등이면 참값과 같다. fx/lighttile.js)
 */
export function accSide(pts, rect, texel, n, acc) {
  for (const [px, py, h, r, g, b, R, , bat, D] of pts) {
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b, dh = Math.max(0.6, h - 2.5), i0 = Math.max(0, Math.floor((px - R - rect.x0) / texel)), i1 = Math.min(n - 1, Math.ceil((px + R - rect.x0) / texel)), j0 = Math.max(0, Math.floor((py - R - rect.y0) / texel)), j1 = Math.min(n - 1, Math.ceil((py + R - rect.y0) / texel));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = px - rect.x0 - (i + 0.5) * texel, y = py - rect.y0 - (j + 0.5) * texel, r2 = x * x + y * y; if (r2 >= R * R) continue;
      const d2 = r2 + dh * dh; let f = (lum * (1 - r2 / (R * R)) ** 2) / (d2 * Math.sqrt(d2) * Math.PI); if (bat === 1) f *= batwing(r2, dh); if (D) { f *= open(D, -x, -y, Math.sqrt(r2), 1.4); if (!f) continue; }
      const k = (j * n + i) * 4; if (x > 0) acc[k] += f * x; else acc[k + 1] -= f * x; if (y > 0) acc[k + 2] += f * y; else acc[k + 3] -= f * y;
    }
  }
}
/** 세운 면의 빛 그림의 칸(m). GND_TEX: 땅 높이 그림의 칸 */
export const SIDE_TEX = 1, GND_TEX = 4;
/**
 * 구획 한 칸의 불빛 그림 둘을 한 배열에: 바닥(반정밀 rgb + 등의 평균 높이, n×n), 세운 면(동·서·북·남, m×m, m = n·texel), 땅의 높이(GND_TEX칸. hgt가 있을 때만). pts = 둘레의 등 점들(floor.js lightPoints), shade = 둘레 건물의 바닥 토막, toH: 수 → 반정밀. 걸음마다 쉰다
 */
export function* bakeSteps(pts, x0, y0, n, texel, toH, shade, hgt = null) {
  const acc = new Float32Array(n * n * 4), ms = Math.round((n * texel) / SIDE_TEX), side = new Float32Array(ms * ms * 4), gs = hgt ? Math.round((n * texel) / GND_TEX) : 0, H = new Uint16Array(n * n * 4 + ms * ms * 4 + gs * gs); let m = 0;
  if (shade && shade.length) { let q = 0; pts = pts.slice(); for (let k = 0; k < pts.length; k++) if (pts[k][8]) { const p = pts[k].slice(); p[9] = skyline(p[0], p[1], p[6], shade); pts[k] = p; if (++q % 12 === 0) yield 'bake'; } }
  for (let k = 0, s = 0; k < pts.length; k++) { m += pts[k][6] * pts[k][6]; if (m < 1500 && k < pts.length - 1) continue; const P = pts.slice(s, k + 1); accLight(P, { x0, y0 }, texel, n, n, acc); accSide(P, { x0, y0 }, SIDE_TEX, ms, side); s = k + 1; m = 0; yield 'bake'; } // 등마다 닿는 넓이가 달라서 넓이로 끊는다(전에는 60개씩: 한 걸음이 33ms까지 갔다)
  for (let r = 0; r < n; r++) { for (let c = 0, o = r * n * 4; c < n; c++, o += 4) { const l = 0.2126 * acc[o] + 0.7152 * acc[o + 1] + 0.0722 * acc[o + 2]; H[o] = toH(acc[o]); H[o + 1] = toH(acc[o + 1]); H[o + 2] = toH(acc[o + 2]); H[o + 3] = toH(l > 1e-6 ? acc[o + 3] / l : 0); } if (r % 100 === 99) yield 'bake'; }
  for (let k = 0, o = n * n * 4; k < side.length; k++) H[o + k] = toH(side[k]);
  for (let j = 0, o = n * n * 4 + side.length; j < gs; j++) { for (let i = 0; i < gs; i++) H[o++] = toH(hgt(x0 + (i + 0.5) * GND_TEX, y0 + (j + 0.5) * GND_TEX)); if (j % 12 === 11) yield 'bake'; }
  return H;
}
