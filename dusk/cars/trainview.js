// 열차와 건널목의 움직이는 부분을 그린다(2026-12-24). 움직임은 trains.js. 근거: 조사/2026-12-24_열차.md
// 차체는 여기서 만든다: 20m 네 문짝 통근 전철(실제 회사 것이 아니다). 앞차(운전실)·가운데차·팬터그래프 있는 가운데차 세 벌을 인스턴싱.
// 창 안은 텍스처 없이 셰이더가 그린다: 창으로 들어간 시선을 차 안 상자(바닥·천장·건너편 벽과 창)에 부딪혀 보고, 긴 의자에 앉은 사람과 선 사람, 형광등 두 줄을 얹는다
import * as THREE from 'three';
import { shadowPatch, shadowKey, SHADOW_DYN_LAYER } from '../fx/shadow.js';
import { Trains, TR } from './trains.js';
import { TrainRoom } from './trainroom.js';
import { sleeperShell, SleeperRoom } from './sleeper.js'; // 침대차 「宵待」
const FAR = 620, MAX = 90, W = 1.42, FL = 1.15, HL = 9.72; // 보이는 거리, 한 번에 그리는 칸 수, 반폭, 바닥 높이(레일에서), 반길이
const DOORS = [-7.2, -2.4, 2.4, 7.2], DW = 0.65, WB = 1.95, WT = 2.86, DT = 3.02, PK = 0.64; // PK: 열린 문짝이 들어가는 벽
/** kind: 0 정해진 색, 1 노선 색, 2 차체 색, 3 유리(안이 보인다), 4 앞등, 5 행선 글, 6 앞 유리, 8 뒷등 */
class Bat { constructor() { this.p = []; this.n = []; this.c = []; this.k = []; this.d = []; this.i = []; }
  quad(a, b, c, d, kind, col = [0, 0, 0], leaf = 0) { const o = this.p.length / 3, tri = d.every((v, i) => Math.abs(v - a[i]) < 1e-9), u = b.map((v, i) => v - a[i]), w = (tri ? c : d).map((v, i) => v - a[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1; for (const q of [a, b, c, d]) { this.p.push(...q); this.n.push(n[0] / l, n[1] / l, n[2] / l); this.c.push(...col); this.k.push(kind); this.d.push(leaf); } this.i.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  /** 옆면의 네모(sz ±1 쪽을 본다) */
  side(x0, x1, y0, y1, z, sz, kind, col, leaf = 0) { if (x1 - x0 < 1e-4 || y1 - y0 < 1e-4) return; const Z = z * sz; if (sz > 0) this.quad([x0, y0, Z], [x1, y0, Z], [x1, y1, Z], [x0, y1, Z], kind, col, leaf); else this.quad([x1, y0, Z], [x0, y0, Z], [x0, y1, Z], [x1, y1, Z], kind, col, leaf); }
  box(x0, x1, y0, y1, z0, z1, kind, col, skip = '') { const Q = this; if (!skip.includes('t')) Q.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], kind, col); if (!skip.includes('b')) Q.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], kind, col); Q.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], kind, col); Q.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], kind, col); if (!skip.includes('f')) Q.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], kind, col); if (!skip.includes('r')) Q.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], kind, col); }
  geo() { const g = new THREE.BufferGeometry(), A = (n, a, s) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), s)); A('position', this.p, 3); A('normal', this.n, 3); A('aC', this.c, 3); A('aK', this.k, 1); A('aD', this.d, 1); g.setIndex(this.i); return g; } }
const L = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const COL = { dark: L('#26282b'), under: L('#3a3b3d'), under2: L('#4a4a49'), bogie: L('#2f2e2d'), wheel: L('#5a5552'), roof: L('#8b8f8f'), ac: L('#b3b7b6'), rub: L('#17181a'), gang: L('#3b3c3f'), frame: L('#8f9496'), steel: L('#a7adaf'), pan: L('#6f7575'), white: L('#f3efe2') };
/** 대차 둘 */
function bogies(B) {
  for (const c of [-6.9, 6.9]) { for (const s of [1, -1]) { B.box(c - 1.5, c + 1.5, 0.44, 0.66, s > 0 ? 0.86 : -1.02, s > 0 ? 1.02 : -0.86, 0, COL.bogie); B.box(c - 0.32, c + 0.32, 0.6, 0.98, s > 0 ? 0.8 : -1.1, s > 0 ? 1.1 : -0.8, 0, COL.bogie, 'b'); for (const w of [-1.05, 1.05]) { B.box(c + w - 0.14, c + w + 0.14, 0.32, 0.56, s > 0 ? 0.9 : -1.08, s > 0 ? 1.08 : -0.9, 0, COL.under2); const N = 12, r = 0.43; for (let k = 0; k < N; k++) { const a = (k / N) * 6.2832, b = ((k + 1) / N) * 6.2832, P = (t, z, q = r) => [c + w + Math.cos(t) * q, r + Math.sin(t) * q, z]; s > 0 ? B.quad(P(a, 0.66, 0), P(a, 0.66), P(b, 0.66), P(b, 0.66, 0), 0, COL.wheel) : B.quad(P(a, -0.66, 0), P(b, -0.66), P(a, -0.66), P(a, -0.66, 0), 0, COL.wheel); const z0 = s * 0.53, z1 = s * 0.66; s > 0 ? B.quad(P(a, z0), P(b, z0), P(b, z1), P(a, z1), 0, COL.under) : B.quad(P(a, z1), P(b, z1), P(b, z0), P(a, z0), 0, COL.under); } } } B.box(c - 0.3, c + 0.3, 0.5, 0.95, -0.86, 0.86, 0, COL.dark, 'tb'); }
}
/** open: 유리를 뺀 차체(안은 trainroom.js가 그린다) */
function carGeo(lead, pan, open = false) {
  const B = new Bat(), ROOF = [[3.2, W], [3.34, 1.38], [3.46, 1.27], [3.56, 1.02], [3.63, 0.62], [3.655, 0]];
  if (open) { const q0 = B.quad; B.quad = function (a, b, c, d, k, ...r) { if (k !== 3) q0.call(B, a, b, c, d, k, ...r); }; }
  const X1 = lead ? 9.42 : HL;
  // 옆벽: 문 자리는 비우고, 창은 유리. 줄마다 이어지는 칸은 한 네모로
  const wins = []; for (let k = 0; k < 3; k++) wins.push([DOORS[k] + DW + PK, DOORS[k + 1] - DW - PK]); wins.push([-HL + 0.42, DOORS[0] - DW - PK]); if (!lead) wins.push([DOORS[3] + DW + PK, HL - 0.42]); wins.sort((a, b) => a[0] - b[0]);
  const doors = DOORS.slice(), xs = [-HL, ...doors.flatMap(d => [d - DW, d + DW]), X1];
  for (const s of [1, -1]) {
    for (let k = 0; k < xs.length; k += 2) { const a = xs[k], b = xs[k + 1]; // 문과 문 사이의 벽
      const w = wins.filter(q => q[0] >= a && q[1] <= b); for (const [y0, y1, kd] of [[1.0, 1.6, 2], [1.6, 1.86, 1], [1.86, WB, 2], [WT, DT, 2], [DT, 3.13, 1], [3.13, 3.2, 2]]) B.side(a, b, y0, y1, W, s, kd);
      let x = a; for (const [p, q] of w) { B.side(x, p - 0.04, WB, WT, W, s, 2); B.side(p - 0.04, p, WB, WT, W, s, 0, COL.rub); B.side(q, q + 0.04, WB, WT, W, s, 0, COL.rub); const m = (p + q) / 2, big = q - p > 1.4; if (big) { B.side(p, m - 0.03, WB, WT, W - 0.015, s, 3); B.side(m - 0.03, m + 0.03, WB, WT, W, s, 0, COL.frame); B.side(m + 0.03, q, WB, WT, W - 0.015, s, 3); } else B.side(p, q, WB, WT, W - 0.015, s, 3); x = q + 0.04; } B.side(x, b, WB, WT, W, s, 2); }
    for (const d of doors) { // 문: 안이 보이는 구멍, 그 앞의 문짝 둘(열리면 벽 뒤로), 문 위
      B.side(d - DW, d + DW, 1.0, FL, W, s, 0, COL.dark); B.side(d - DW, d + DW, DT, 3.13, W, s, 1); B.side(d - DW, d + DW, 3.13, 3.2, W, s, 2); B.side(d - DW, d + DW, FL, DT, W - 0.09, s, 3);
      for (const g of [-1, 1]) { const a = g < 0 ? d - DW : d + 0.006, b = g < 0 ? d - 0.006 : d + DW, z = W - 0.035, p = a + 0.12, q = b - 0.12, lf = g; const a9 = g < 0 ? a - 0.05 : a, b9 = g < 0 ? b : b + 0.05; /* 문틀 뒤로 5cm 들어간다 */ B.side(a9, b9, FL, 1.6, z, s, 2, undefined, lf); B.side(a9, b9, 1.6, 1.86, z, s, 1, undefined, lf); B.side(a9, b9, 1.86, WB, z, s, 2, undefined, lf); B.side(a9, p, WB, WT, z, s, 2, undefined, lf); B.side(q, b9, WB, WT, z, s, 2, undefined, lf); B.side(p, q, WB, WT, z - 0.01, s, 3, undefined, lf); B.side(a9, b9, WT, DT + 0.05, z, s, 2, undefined, lf); }
      for (const g of [-1, 1]) B.side(g < 0 ? d - 0.012 : d, g < 0 ? d : d + 0.012, FL, DT, W - 0.036, s, 0, COL.rub, g); }
    if (lead) { B.side(8.3, 8.9, 1.2, WB, W + 0.004, s, 0, COL.steel); B.side(8.36, 8.84, WB + 0.02, WT - 0.05, W + 0.006, s, 6); } // 승무원 문
  }
  // 지붕
  for (let k = 0; k + 1 < ROOF.length; k++) { const [y0, z0] = ROOF[k], [y1, z1] = ROOF[k + 1]; for (const s of [1, -1]) { const a = [-HL, y0, z0 * s], b = [X1, y0, z0 * s], c = [X1, y1, z1 * s], d = [-HL, y1, z1 * s]; s > 0 ? B.quad(a, b, c, d, 0, COL.roof) : B.quad(b, a, d, c, 0, COL.roof); } }
  B.box(pan ? -5.2 : -2.3, pan ? -0.6 : 2.3, 3.6, 4.02, -0.95, 0.95, 0, COL.ac, 'b'); if (!pan) { B.box(-6.6, -5.7, 3.6, 3.78, -0.4, 0.4, 0, COL.ac, 'b'); B.box(5.7, 6.6, 3.6, 3.78, -0.4, 0.4, 0, COL.ac, 'b'); }
  // 뒤(와 앞) 끝벽과 통로 막
  const end = (x, f) => { const pts = [[1.0, W], ...ROOF]; for (let k = 0; k + 1 < pts.length; k++) { const [y0, z0] = pts[k], [y1, z1] = pts[k + 1], q = [[x, y0, z0], [x, y0, -z0], [x, y1, -z1], [x, y1, z1]]; f > 0 ? B.quad(q[0], q[1], q[2], q[3], 2) : B.quad(q[1], q[0], q[3], q[2], 2); } }; end(-HL, -1); B.box(-HL - 0.28, -HL, 1.12, 3.12, -0.52, 0.52, 0, COL.gang, 'f'); if (!lead) { end(HL, 1); B.box(HL, HL + 0.28, 1.12, 3.12, -0.52, 0.52, 0, COL.gang, 'r'); }
  // 밑: 기기 상자, 대차, 바퀴
  B.quad([-HL, 1.0, -W], [X1, 1.0, -W], [X1, 1.0, W], [-HL, 1.0, W], 0, COL.dark); let x = -4.5; for (const [w, h, c] of pan ? [[1.6, 0.6, 0], [2.6, 0.62, 1], [1.2, 0.5, 0], [2.0, 0.6, 1]] : [[1.2, 0.5, 1], [0.8, 0.42, 0], [2.4, 0.56, 1], [1.4, 0.45, 0]]) { for (const s of [1, -1]) B.box(x, x + w, 1.0 - h, 1.0, s > 0 ? 0.5 : -1.3, s > 0 ? 1.3 : -0.5, 0, c ? COL.under : COL.under2, 't'); x += w + 0.35; }
  bogies(B);
  if (pan) { // 마름모 팬터그래프: 레일 위 5.1m의 전차선에 닿는다
    const px = 3.4, rod = (a, b, w = 0.022) => { const d = b.map((v, i) => v - a[i]), l = Math.hypot(...d), u = d.map(v => v / l), e = Math.abs(u[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1], n1 = [u[1] * e[2] - u[2] * e[1], u[2] * e[0] - u[0] * e[2], u[0] * e[1] - u[1] * e[0]], m = Math.hypot(...n1), f = n1.map(v => (v / m) * w), g = [u[1] * f[2] - u[2] * f[1], u[2] * f[0] - u[0] * f[2], u[0] * f[1] - u[1] * f[0]], P = (o, i, j) => o.map((v, k) => v + f[k] * i + g[k] * j); for (const [i, j, p, q] of [[1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1], [-1, 1, 1, 1]]) B.quad(P(a, p, q), P(b, p, q), P(b, i, j), P(a, i, j), 0, COL.pan); };
    B.box(px - 1.0, px + 1.0, 3.66, 3.78, -0.75, 0.75, 0, COL.pan, 'b'); for (const s of [1, -1]) { for (const g of [1, -1]) { rod([px + g * 0.35, 3.8, s * 0.6], [px + g * 1.15, 4.42, s * 0.42]); rod([px + g * 1.15, 4.42, s * 0.42], [px + g * 0.12, 5.06, s * 0.3]); } rod([px - 1.15, 4.42, 0.42], [px - 1.15, 4.42, -0.42]); rod([px + 1.15, 4.42, 0.42], [px + 1.15, 4.42, -0.42]); } for (const g of [1, -1]) B.box(px + g * 0.12 - 0.05, px + g * 0.12 + 0.05, 5.05, 5.1, -0.62, 0.62, 0, COL.pan); }
  if (lead) { // 얼굴: 가운데 판과 양옆으로 물러난 판. 위는 유리, 유리 밑 띠, 등
    const xc = 9.92, zc = 0.86, xe = X1, F = (z, y) => { const a = Math.abs(z), t = Math.max(0, (a - zc) / (W - zc)); return [xc + (xe - xc) * t * t * 0.9 + (xe - xc) * t * 0.1 - Math.max(0, y - 2.0) * 0.1, y, z]; }, col = [-W, -1.16, -zc, -0.38, 0.38, zc, 1.16, W], rows = [[1.0, 1.42, 2], [1.42, 1.86, 1], [1.86, 2.02, 2], [2.02, 2.9, 6], [2.9, 3.2, 6]];
    for (const [y0, y1, k] of rows) for (let c = 0; c + 1 < col.length; c++) { const a = col[c], b = col[c + 1]; B.quad(F(b, y0), F(a, y0), F(a, y1), F(b, y1), k); }
    { const top = [[3.2, W], ...ROOF.slice(1)]; for (let c = 0; c + 1 < col.length; c++) { const h = z => { const a = Math.abs(z); for (let k = 0; k + 1 < top.length; k++) if (a <= top[k][1] && a >= top[k + 1][1]) { const t = (top[k][1] - a) / (top[k][1] - top[k + 1][1]); return top[k][0] + (top[k + 1][0] - top[k][0]) * t; } return 3.2; }, a = col[c], b = col[c + 1], G = z => [xe, h(z), z]; B.quad(F(b, 3.2), F(a, 3.2), G(a), G(b), 2); } } // 이마: 지붕 끝까지 비스듬히
    const pl = (z0, z1, y0, y1, k, col2, o = 0.012) => { const v = (z, y) => { const p = F(z, y); return [p[0] + o, y, z]; }; B.quad(v(z1, y0), v(z0, y0), v(z0, y1), v(z1, y1), k, col2); };
    pl(-0.62, 0.62, 2.94, 3.14, 5, [0, 0, 0], 0.02); for (const s of [1, -1]) { const z = q => (s > 0 ? q : [-q[1], -q[0]]); let q = z([0.93, 1.16]); pl(q[0], q[1], 1.5, 1.72, 4, COL.white, 0.02); q = z([0.7, 0.9]); pl(q[0], q[1], 1.5, 1.72, 8, [0.5, 0.02, 0.02], 0.02); q = z([0.66, 1.2]); pl(q[0], q[1], 1.46, 1.76, 0, COL.rub, 0.01); }
    pl(-0.4, -0.36, 2.02, 2.9, 0, COL.rub, 0.01); pl(0.36, 0.4, 2.02, 2.9, 0, COL.rub, 0.01); B.box(9.3, 9.86, 0.28, 0.98, -1.2, 1.2, 0, COL.under, 't'); B.box(9.8, 10.12, 0.72, 0.98, -0.16, 0.16, 0, COL.dark, 'r'); }
  return B.geo();
}
const GLSL = `
uniform float uDay9; // 낮(1): 건너편 창으로 밖이 보인다
float th1(float n){ return fract(sin(n * 127.1 + 3.7) * 43758.5453); }
vec3 gSeat = vec3(0.23, 0.30, 0.46); // 의자 색(부르는 쪽이 노선 색으로 바꾼다)
/** 차 안: p 유리 위의 자리, d 시선(차 좌표). s 어느 쪽 창인가. 형광등 빛 1을 기준으로 한 색 */
vec3 trainRoom(vec3 p, vec3 d, float s, float seed, float full){
  d += 1e-5; vec3 q = vec3(0.0); float zf = -s * 1.34, tz = (zf - p.z) / d.z, ty = ((d.y > 0.0 ? 3.28 : 1.15) - p.y) / d.y; if (tz < 0.0) tz = 1e3; if (ty < 0.0) ty = 1e3; float t = min(tz, ty); vec3 h = p + d * t; vec3 c;
  float dx = abs(mod(h.x, 4.8) - 2.4); // 문 가운데까지의 거리
  if (tz < ty) { c = vec3(0.80, 0.77, 0.69); bool dr = dx < 0.65; if (h.y > 1.95 && h.y < 2.86 && (dr ? abs(dx - 0.33) < 0.21 : dx > 1.29)) c = mix(vec3(0.035, 0.045, 0.06), uSkyH * 0.5 / max(uIn, 0.05), uDay9); else if (dr) c = vec3(0.56, 0.58, 0.58); else if (h.y < 2.0) c = h.y > 1.52 ? gSeat : vec3(0.36, 0.35, 0.33); else if (h.y > 2.9) { float a = floor(h.x / 0.62); c = mix(vec3(0.86), vec3(th1(a + seed), th1(a + 7.0), th1(a * 3.0 + 1.0)) * 0.7 + 0.2, step(0.08, fract(h.x / 0.62)) * step(2.95, h.y) * step(h.y, 3.2)); } }
  else if (d.y > 0.0) { c = vec3(0.72, 0.71, 0.66); float l = min(abs(h.z - 0.5), abs(h.z + 0.5)); if (l < 0.07 && fract(h.x / 1.3) > 0.08) c = vec3(3.0, 3.0, 2.8); float ad = step(0.12, fract(h.x / 0.75)) * step(0.62, abs(h.z)) * step(abs(h.z), 0.95); c = mix(c, vec3(0.9, 0.86, 0.75) * (0.55 + 0.45 * th1(floor(h.x / 0.75) + seed)), ad); }
  else c = vec3(0.27, 0.25, 0.23) * (0.7 + 0.3 * smoothstep(1.3, 0.2, abs(h.z)));
  // 사람: 건너편 의자 → 선 사람 → 이쪽 의자(등과 뒤통수). 먼 것부터 덮는다
  for (int k = 0; k < 4; k++) { float z = k == 0 ? -s * 0.98 : k == 1 ? -s * 0.3 : k == 2 ? s * 0.35 : s * 1.0, tt = (z - p.z) / d.z; if (tt < 0.0 || tt > t) continue; vec3 g = p + d * tt; bool sit = k == 0 || k == 3; float pit = sit ? 0.47 : 0.62, id = floor(g.x / pit), r = th1(id * 1.7 + float(k) * 31.0 + seed * 91.0), u = (fract(g.x / pit) - 0.5) * pit + (r - 0.5) * 0.1; float gx = abs(mod((id + 0.5) * pit, 4.8) - 2.4); if (sit ? (gx < 0.95 || r > full * 1.25) : r > full * 0.42 + (gx < 0.9 ? 0.18 * full : 0.0)) continue;
    float top = sit ? 2.44 + 0.1 * r : 2.76 + 0.2 * fract(r * 17.0), hd = length(vec2(u, (g.y - top + 0.12) * 0.85)); vec3 cl = vec3(0.10, 0.11, 0.15); float w = fract(r * 53.0); cl = w < 0.35 ? cl : w < 0.55 ? vec3(0.62, 0.60, 0.56) : w < 0.72 ? vec3(0.32, 0.26, 0.20) : w < 0.86 ? vec3(0.20, 0.25, 0.36) : vec3(0.45, 0.16, 0.15);
    float sh = (sit ? 0.205 : 0.215) * smoothstep(0.0, 0.10, top - 0.24 - g.y); bool face = k == 0 || (k == 1 && fract(r * 7.0) > 0.5); if (hd < 0.105) { c = g.y > top - 0.1 || !face ? vec3(0.035, 0.03, 0.028) : vec3(0.62, 0.45, 0.35); } else if (g.y < top - 0.2 && abs(u) < max(sh, 0.05) && (sit || g.y > 1.95 || abs(u) < 0.17)) c = cl * (0.8 + 0.4 * smoothstep(0.2, 0.0, abs(u))); }
  // 손잡이 줄
  for (int k = 0; k < 2; k++) { float z = k == 0 ? -s * 0.62 : s * 0.62, tt = (z - p.z) / d.z; if (tt < 0.0 || tt > t) continue; vec3 g = p + d * tt; float u = (fract(g.x / 0.36) - 0.5) * 0.36, y = g.y - 2.72; if (abs(length(vec2(u, y)) - 0.040) < 0.007 || (abs(u) < 0.009 && y > 0.05 && y < 0.24) || abs(g.y - 2.97) < 0.013) c = mix(c, vec3(0.70, 0.69, 0.66), 0.7); }
  return c; }
`;
export class TrainView {
  /** LU: 거리 재질의 유니폼(하늘 색, 등 켜짐, 창 밝기) */
  constructor(gen, LU, quality = 'high') {
    this.sim = new Trains(gen); this.group = new THREE.Group(); this.rows = this.sim.rows; this.xings = []; this.quality = quality; this.LU = LU; this.list = [];
    this.U = { uSkyZ: LU.uSkyZ, uSkyM: LU.uSkyM, uSkyH: LU.uSkyH, uLampOn: LU.uLampOn, uIn: { value: 1 }, uDay9: { value: 0 }, tSign: { value: null } }; this.LU = LU; this.eye = 0;
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 32 * 32; this.cg = cv.getContext('2d'); this.tex = new THREE.CanvasTexture(cv); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4; this.U.tSign.value = this.tex; this.signs = new Map();
    const mat = new THREE.MeshLambertMaterial({ color: '#ffffff' }); mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, this.U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aC, iB; attribute float aK, aD; attribute vec4 iS, iA; varying vec3 vC, vA, vB, vP, vD, vNW; varying float vLt; flat varying float vK; flat varying vec4 vS;').replace('#include <begin_vertex>', `#include <begin_vertex>
        float dOp = iS.z > 1.5 ? iS.z - 2.0 : max(0.0, iS.z * sign(position.z)); /* 2 + 열린 몫: 양쪽 문 */ transformed.x += aD * dOp * 0.62; vC = aC; vA = iA.rgb; vLt = iA.a; vB = iB; vK = aK; vS = iS; vP = position; vP.x += aD * dOp * 0.62;
        { mat3 im = mat3(instanceMatrix); vec4 wp = modelMatrix * instanceMatrix * vec4(transformed, 1.0); vec3 dw = wp.xyz - cameraPosition; vD = vec3(dot(dw, im[0]), dot(dw, im[1]), dot(dw, im[2])); vNW = im * normal; }`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vC, vA, vB, vP, vD, vNW; varying float vLt; flat varying float vK; flat varying vec4 vS; uniform vec3 uSkyZ, uSkyM, uSkyH; uniform float uLampOn, uIn; uniform sampler2D tSign;
        vec3 tSky(vec3 r){ float t = max(r.y, 0.0); vec3 c = mix(uSkyH, uSkyM, smoothstep(0.0, 0.3, t)); c = mix(c, uSkyZ, smoothstep(0.25, 0.95, t)); return r.y > 0.0 ? c : mix(uSkyH * 0.3, vec3(0.02, 0.022, 0.03), smoothstep(0.0, 0.2, -r.y)); }` + GLSL)
        .replace('#include <color_fragment>', `#include <color_fragment>
        float K = floor(vK + 0.5); vec3 body = vA; if (vS.w > 0.0 && vP.y < 1.62) body *= 1.0 - 0.10 * smoothstep(0.3, 0.7, abs(fract(vP.y * 12.0) - 0.5) * 2.0) * (1.0 - smoothstep(0.02, 0.08, fwidth(vP.y) * 1.0)); // 스테인리스 차체 아래쪽의 골
        diffuseColor.rgb = K < 0.5 ? vC : K < 1.5 ? vB : K < 2.5 ? body : vec3(0.012);`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec3 N = normalize(vNW), V = normalize(vD);  float cv = clamp(abs(dot(normalize(vD), normalize(vec3(0.0, 0.0, sign(vP.z))))), 0.0, 1.0), fr = 0.04 + 0.96 * pow(1.0 - cv, 5.0); vec3 sk = tSky(vec3(0.0, max(V.y, 0.02) + 0.05, 1.0));
          if (K < 2.5) totalEmissiveRadiance += diffuseColor.rgb * 0.22 * vLt * uLampOn * smoothstep(0.5, 1.5, vP.y) * (0.55 + 0.45 * abs(normalize(vD).z)); // 역에 선 열차: 승강장의 형광등을 받는다(roads/station.js LAMPED)
          if (K == 3.0) { float fw = max(fwidth(vP.x), fwidth(vP.y)); { float l = dot(vB, vec3(0.3, 0.6, 0.1)); gSeat = mix(vec3(l), vB, 0.6) * 0.24 / max(l, 0.05); } vec3 c = trainRoom(vP, V, sign(vP.z), fract(vS.x), abs(vS.y) > 5.0 || abs(vS.y - 0.2) < 0.01 ? 0.0 : 0.62); c = mix(c, vec3(0.62, 0.60, 0.54), smoothstep(0.08, 0.35, fw)); totalEmissiveRadiance += c * vec3(1.0, 0.985, 0.93) * uIn + sk * fr * 0.8; }
          else if (K == 9.0) { // 침대차의 창: 방마다 가리개를 내렸거나 불을 껐다
            float id = floor((vP.x + 4.32) / 1.98) + (vP.y > 2.6 ? 0.0 : 20.0) + (vP.z > 0.0 ? 40.0 : 0.0), h = th1(id * 1.37 + fract(vS.x) * 91.0), top = vP.y > 2.6 ? 3.56 : vP.y > 1.7 ? 2.42 : 1.6; vec3 c; if (h < 0.5) c = vec3(0.05, 0.062, 0.055) * (0.6 + 0.4 * step(0.2, fract(vP.y * 40.0))) + vec3(1.0, 0.75, 0.45) * (h < 0.28 ? 0.05 : 0.006); else if (h < 0.74) c = vec3(0.012, 0.013, 0.016); else { c = vec3(0.80, 0.66, 0.42) * (0.55 + 0.45 * smoothstep(0.9, 0.0, top - vP.y)); if (top - vP.y < 0.07) c = vec3(1.8, 1.5, 1.1); }
            totalEmissiveRadiance += c * uIn + sk * fr * 0.8; }
          else if (K == 6.0) { totalEmissiveRadiance += sk * 0.10 + vec3(0.02, 0.022, 0.025) * uIn; }
          else if (K == 4.0) { diffuseColor.rgb = vec3(0.7); if (vS.y > 0.5) totalEmissiveRadiance += vec3(1.0, 0.93, 0.78) * mix(4.0, 14.0, uLampOn); }
          else if (K == 8.0) { diffuseColor.rgb = vec3(0.22, 0.01, 0.01); if (vS.y < -0.5) totalEmissiveRadiance += vec3(3.2, 0.12, 0.06) * mix(0.5, 1.0, uLampOn); }
          else if (K == 5.0) { vec2 uv = vec2(0.5 - vP.z / 1.24, (vP.y - 2.94) / 0.2); float r = floor(vS.x); vec3 c = texture2D(tSign, vec2(uv.x, 1.0 - (r + 1.0 - uv.y) / 32.0)).rgb; diffuseColor.rgb = c * 0.6; totalEmissiveRadiance += c * mix(0.15, 1.0, uLampOn); }
          else if (K == 2.0 || K == 1.0) { float g = vS.w > 0.0 ? 0.16 : 0.05; float f2 = 0.04 + 0.96 * pow(1.0 - clamp(abs(dot(V, vec3(0.0, 0.0, 1.0))), 0.0, 1.0), 5.0); totalEmissiveRadiance += tSky(vec3(0.0, 0.25 + 0.4 * V.y, 1.0)) * mix(g, 0.5, f2 * 0.6) * (K == 2.0 ? 1.0 : 0.4); } }`);
      shadowPatch(sh); }; mat.customProgramCacheKey = () => 'train3' + shadowKey();
    this.im = [carGeo(true, false), carGeo(false, false), carGeo(false, true), carGeo(true, false, true), carGeo(false, false, true), carGeo(false, true, true), ...[false, true].flatMap(o => [[true, false], [false, false], [false, true]].map(([l, p]) => { const B = new Bat(); sleeperShell(B, bogies, COL, l, p, o); return B.geo(); }))].map((g, k) => { const n = (k > 2 && k < 6) || k > 8 ? 1 : k > 5 ? 16 : MAX; for (const [k, s] of [['iA', 4], ['iB', 3], ['iS', 4]]) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(n * s), s)); const m = new THREE.InstancedMesh(g, mat, n); m.count = 0; m.frustumCulled = false; m.layers.enable(SHADOW_DYN_LAYER); m.name = 'train'; this.group.add(m); return m; });
    // 건널목: 붉은 등과 차단기 막대
    const lg = new THREE.CylinderGeometry(0.115, 0.115, 0.03, 14); lg.rotateX(Math.PI / 2); this.lamp = new THREE.InstancedMesh(lg, new THREE.MeshBasicMaterial({ color: '#ffffff' }), 64); this.lamp.setColorAt(0, new THREE.Color()); const ag = new THREE.BoxGeometry(1, 0.075, 0.05); ag.translate(0.5, 0, 0);
    this.arm = new THREE.InstancedMesh(ag, new THREE.MeshLambertMaterial({ color: '#ffffff' }), 200); this.arm.setColorAt(0, new THREE.Color()); for (const m of [this.lamp, this.arm]) { m.count = 0; m.frustumCulled = false; this.group.add(m); }
    this.wasOn = false; this.room = new TrainRoom(this.U, GLSL); this.group.add(this.room.group); this.sleep = new SleeperRoom(this.U); this.group.add(this.sleep.group); this.mine = null;
  }
  /** 행선 글 한 줄의 번호(그림판 32줄) */
  sign(txt) { let r = this.signs.get(txt); if (r !== undefined) return r; r = this.signs.size % 32; for (const [k, v] of this.signs) if (v === r) this.signs.delete(k); this.signs.set(txt, r); const g = this.cg; g.fillStyle = '#101114'; g.fillRect(0, r * 32, 256, 32); g.fillStyle = '#f4f1e6'; g.font = '700 25px "Noto Sans JP", "Yu Gothic", "Hiragino Sans", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 128, r * 32 + 17, 236); this.tex.needsUpdate = true; return r; }
  /** 구획이 바뀌면: 선로가 그려진 자리들을 다시 모은다 */
  setCity(ds) { this.sim.setRows(ds); this.xings = []; for (const d of ds.values()) if (d.data?.xings) this.xings.push(...d.data.xings); }
  /** ride: player/ride.js(타고 있는 칸). 타고 있거나 곧 탈 칸 하나는 안을 진짜로 그린다 */
  update(t, px, py, night, ride, dt = 0) {
    { // 창 안의 밝기. 밖에서 보면 낮의 열차 안은 어둡고 건너편 창만 밝다(2026-12-27: 낮에도 볕 든 벽만큼 밝았다). 0.1 = 두 옆창으로 드는 하늘빛(바닥이 받는 빛의 6%로 보고 Claude가 정했다). 타면 눈이 익듯 1초쯤에 걸쳐 전의 밝기로
      const K = this.LU.uDayK.value, E = 0.42 + 0.36 * night, O = E * K + 0.1 * (1 - K), e = ride?.on ? 1 : 0; this.eye = dt > 0 ? this.eye + (e - this.eye) * Math.min(1, dt * 1.5) : e; this.U.uIn.value = O + (E - O) * this.eye; this.U.uDay9.value = 1 - K; }
    const N = new Array(12).fill(0), on = ride?.on; this.t9 = t; this.sim.me = [px, py]; let best = null, M9 = null; const cand = []; const M = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), col = new THREE.Color(); this.list.length = 0;
    for (const [i, a] of this.rows) { if (!a.length) continue; const S = this.sim, L = S.line(i), s0 = a[0][1] - L.half, s1 = a[a.length - 1][8] + L.half, me = on ? null : this.stopAt(i, px, py);
      for (const q of S.near(i, s0, s1, t)) { const cars = []; let near = 1e9;
        for (let c = 0; c < L.N; c++) { const P2 = S.bogies(a, q, L, c); if (!P2) continue; const [A, B] = P2; const mx = (A[0] + B[0]) / 2, my = (A[2] + B[2]) / 2, d = Math.hypot(mx - px, my - py); if (d > FAR) continue; near = Math.min(near, d); cars.push([c, A, B, mx, my, d]); }
        const my9 = on ? (on.i === i && q.id === i * 1000 + on.pr.m * 100 + on.j ? on.c : -1) : me ? Math.max(0, Math.min(L.N - 1, Math.floor((me[0] + L.half - me[1]) / TR.car))) : -1; // 내 앞에 설 칸(타고 있으면 그 칸)
        if (!cars.length) continue; const ln = L.col, sty = L.look < 0.62 ? 0 : L.look < 0.84 ? 1 : 2, ends = this.gen0(i), dest = q.dir > 0 ? ends[1] : ends[0], S9 = q.kind === 'S', row = this.sign((S9 ? '寝台特急 宵待 ' : L.pairs.length > 1 && q.m === 0 ? '急行 ' : '各停 ') + dest); this.list.push({ x: cars[0][3], y: cars[0][4], d: near, v: q.v, id: q.id, cars });
        const put = ([c, A, B, mx, my, d9], own) => { const lead = c === 0 || c === L.N - 1, flip = c === L.N - 1; let k = (S9 ? 6 : 0) + (lead ? 0 : c % 2 && !L.noPan ? 2 : 1); /* noPan: 셋째 레일로 달리는 옛 지하철에는 팬터그래프가 없다 */ if (own) k += 3; const n = N[k]; if (n >= (S9 ? 16 : MAX)) return; let p = A, r = B; if (flip) { p = B; r = A; } X.set(r[0] - p[0], r[1] - p[1], -(r[2] - p[2])).normalize(); Z.crossVectors(X, Y.set(0, 1, 0)).normalize(); Y.crossVectors(Z, X); M.makeBasis(X, Y, Z); M.setPosition(mx, (A[1] + B[1]) / 2, -my); const [pf, two] = q.door > 0 ? S.doors(L, q, c) : [0, false], m = this.im[k]; m.setMatrixAt(n, M); if (own) { best = { d: d9, f: S.frameOf(q, L, c, [A, B]), L, q, c, S9 }; M9 = M.clone(); } const g = m.geometry.attributes, fwd = (q.dir > 0) === !flip;
          col.set(S9 ? '#29344f' : sty === 0 ? '#a9b0b3' : sty === 1 ? ln : '#e2dcc8'); g.iA.setXYZW(n, col.r, col.g, col.b, S.lampAt(L, q.c + (L.half - TR.car / 2 - c * TR.car))); col.set(S9 ? '#c9682f' : sty === 1 ? '#e9e4d4' : ln); if (sty === 1 && !S9) { const b = new THREE.Color(ln); col.lerp(b, 0.82); } g.iB.setXYZ(n, col.r, col.g, col.b); g.iS.setXYZW(n, row + ((q.id * 0.137 + c * 0.311) % 1) * 0.98 + 0.005, (lead ? (fwd ? 1 : -1) : 0) * (c === my9 ? 9 : 1) || (c === my9 ? 0.2 : 0), two ? 2 + q.door : q.door * pf * (fwd ? 1 : -1), sty === 0 && !S9 ? 1 : 0); N[k]++; }; for (const z of cars) if (z[0] === my9 && (on || z[5] < 60)) cand.push([z[5], put, z]); else put(z, false); } }
    cand.sort((a, b) => a[0] - b[0]).forEach(([, put, z], k) => put(z, k === 0)); // 가장 가까운 한 칸만 진짜 실내로
    this.im.forEach((m, k) => { m.count = N[k]; m.instanceMatrix.needsUpdate = true; for (const n of ['iA', 'iB', 'iS']) m.geometry.attributes[n].needsUpdate = true; m.visible = N[k] > 0; });
    if (best) { const L = best.L, z = this.sim.gen.stops(L.i); this.gen0(L.i); let h = 0; z.forEach((q, k) => { if (Math.abs(q.s - best.q.c) < Math.abs(z[h].s - best.q.c)) h = k; }); if (best.S9) { this.room.hide(); this.sleep.show(M9, best.f, { i: L.i, names: z.map(q => q.name.ja) }, h, best.q.id * 10 + best.c, on ? on : null, this.hm, dt); } else this.sleep.hide(); if (!best.S9) this.room.show(M9, best.f, { i: L.i, col: L.col, names: z.map(q => q.name.ja) }, h, 'モハ' + (1000 + (L.i % 9) * 100 + best.c + 1)); const v = best.f.v * (best.f.fwd ? 1 : -1); if (dt > 0 && !best.S9) { const a = this.v0 === undefined ? 0 : Math.max(-2, Math.min(2, (v - this.v0) / dt)); this.v0 = v; this.room.swing(dt, a, 0, best.f.v); } } else { this.room.hide(); this.sleep.hide(); this.v0 = undefined; }
    let nl = 0, na = 0; const blink = Math.floor(t * 1.9) & 1, H = new THREE.Vector3(), D = new THREE.Vector3(); this.ring = null;
    for (const x of this.xings) { const d = Math.hypot(x.x - px, x.y - py); if (d > 260) continue; const g = this.sim.gate(x.i, x.s, t); if (g.on && (!this.ring || d < this.ring.d)) this.ring = { x: x.x, y: x.y, d, h: x.lamps[0]?.[2] ?? 0 };
      for (const q of x.lamps) { if (nl >= 64) break; H.set(q[3], 0, -q[4]); Y.set(0, 1, 0); D.crossVectors(H, Y); M.makeBasis(H, Y, D); M.setPosition(q[0], q[2], -q[1]); this.lamp.setMatrixAt(nl, M); const on = g.on && (q[5] === blink); this.lamp.setColorAt(nl, col.setRGB(on ? 7 : 0.10, on ? 0.35 : 0.006, on ? 0.2 : 0.006)); nl++; }
      for (const q of x.arms) { const an = (1 - g.arm) * 1.48, cs = Math.cos(an), sn = Math.sin(an), n = Math.ceil(q[5] / 0.45); for (let k = 0; k < n && na < 200; k++) { const a = k * 0.45, l = Math.min(0.45, q[5] - a); X.set(q[3] * cs, sn, -q[4] * cs); Z.set(-X.z, 0, X.x).normalize(); Y.crossVectors(Z, X); M.makeBasis(X.clone().multiplyScalar(l), Y, Z); M.setPosition(q[0] + q[3] * cs * a, q[2] + sn * a, -(q[1] + q[4] * cs * a)); this.arm.setMatrixAt(na, M); this.arm.setColorAt(na, col.set(k & 1 ? '#d9b21a' : '#1d1d1f')); na++; } } }
    this.lamp.count = nl; this.arm.count = na; for (const m of [this.lamp, this.arm]) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }
  /** 노선 i의 역 승강장에 있으면 [역 자리, 내 자리] */
  stopAt(i, x, y) { const z = this.sim.along(i, x, y); if (!z || z[0] > 40) return null; const L = this.sim.line(i); for (const q of this.sim.gen.stops(i)) if (Math.abs(q.s - z[1]) < L.half + 30) return [q.s, z[1]]; return null; }
  /** 노선 두 끝 역의 이름 */
  gen0(i) { const L = this.sim.line(i); if (!L.names) { const s = this.sim.gen.stops(i); L.names = s.length ? [s[0].name.ja, s[s.length - 1].name.ja] : ['中央', '中央']; } return L.names; }
}
