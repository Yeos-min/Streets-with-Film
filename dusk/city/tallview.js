// 멀리서도 보이는 높은 것(2026-12-24, claude.ai의 Claude): 송전 철탑과 송전선, 전망대의 탑. 구획(200m)과 따로, 내 둘레 R 안의 것을 메시 하나와 선 하나로 만든다. 150m 걸을 때마다 다시.
//   720m 밖은 안개가 그 거리의 건물 색으로 묻는다(fx/fogsky.js). 멀수록 뼈대를 줄이고 굵기를 한 픽셀쯤으로 지킨다(가는 부재가 깜빡이지 않게)
//   철탑의 모양: 2회선이 양쪽에 세로로 셋씩(일본 송전선의 보통 꼴 [글]), 팔 좌우 폭 4~8m, 높이 30~50m [글]. 밑동 폭·판 나눔은 Claude가 정했다. 60m 밑이라 붉고 흰 칠은 없다(항공법)
import THREE from '../../src/three.js';
import { lin, W } from '../../src/util.js';
import { LBatch, meshOf } from './terrain.js';
import { wireData, wireOf } from '../roads/wires.js';
import { ARM, INS, sag } from './world/towers.js';
import { CURB_H } from '../roads/roadnet.js';
export const FAR = 2400;
const K = Object.fromEntries(Object.entries({ steel: '#8d9694', ins: '#6b4a3a', conc: '#c9c5b9', conc2: '#a9a59a', glass: '#33424a', white: '#e6e4dc', red: '#c23a26', dark: '#4d5355', lamp: '#ff2a18' }).map(([k, c]) => [k, lin(c)]));
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
/** a→b([x, y, 높이])의 세모 막대 */
function bar(B, a, b, w, k) { const d = unit(sub(b, a)), s = unit(cross(d, Math.abs(d[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1])), t = cross(s, d), P = (q, i) => { const c = Math.cos((i * 2 * Math.PI) / 3) * w * 0.62, e = Math.sin((i * 2 * Math.PI) / 3) * w * 0.62; return [q[0] + s[0] * c + t[0] * e, q[2] + s[2] * c + t[2] * e, -(q[1] + s[1] * c + t[1] * e)]; }; for (let i = 0; i < 3; i++) B.quad(P(a, i), P(a, i + 1), P(b, i + 1), P(b, i), k); }
/** 철탑 하나. d: 줄이 가는 방향(단위), far: 거리(m) */
function pylon(B, o, d, dist) {
  const H = o.H, lod = dist < 260 ? 0 : dist < 700 ? 1 : 2, fat = Math.max(1, dist / 260), n = [-d[1], d[0]], neck = H - ARM[2] - 1.2, w0 = 2.35, w1 = 0.72, half = z => (z < neck ? w0 + (w1 - w0) * (z / neck) ** 0.82 : w1 + (0.34 - w1) * ((z - neck) / (H - neck))), P = (a, b, z) => [o.x + d[0] * a + n[0] * b, o.y + d[1] * a + n[1] * b, o.z + CURB_H + z], c4 = z => { const h = half(z); return [P(-h, -h, z), P(h, -h, z), P(h, h, z), P(-h, h, z)]; };
  const Z = [0.2]; { const m = [9, 6, 4][lod]; let z = 0.2, h = (neck - 0.2) / m * 1.45; const r = (() => { let q = 0.9; for (let i = 0; i < 30; i++) { let s = 0, v = h; for (let k = 0; k < m; k++) { s += v; v *= q; } q += (neck - 0.2 - s) / (neck * m); } return q; })(); for (let k = 0; k < m - 1; k++) { z += h; h *= r; Z.push(z); } Z.push(neck); for (const a of [ARM[2], ARM[1], ARM[0]]) Z.push(H - a); Z.push(H); }
  const L = 0.13 * fat, S = 0.065 * fat; B.aux = 0;
  for (let i = 0; i + 1 < Z.length; i++) { const a = c4(Z[i]), b = c4(Z[i + 1]); for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; bar(B, a[k], b[k], Z[i] < neck ? L : L * 0.75, K.steel); if (lod < 2 || (k + i) % 2) bar(B, a[k], b[j], S, K.steel); if (lod < 2) bar(B, a[j], b[k], S, K.steel); if (lod === 0 || k % 2 === 0) bar(B, b[k], b[j], S, K.steel); } }
  ARM.forEach((q, i) => { const z = H - q, r = [2.3, 2.9, 2.6][i], h = half(z); for (const s of [1, -1]) { const tip = P(0, s * r, z); for (const a of [-h, h]) { bar(B, P(a, s * h, z), tip, S * 1.3, K.steel); if (lod < 2) bar(B, P(a, s * h * 0.95, z + 1.05), tip, S, K.steel); } if (lod < 2) for (let k = 0; k < 7; k++) { const y = o.z + CURB_H + z - 0.1 - (k * (INS - 0.1)) / 7; B.cyl([tip[0], tip[1]], y - 0.07, y, 0.11, 0.05, lod ? 4 : 7, K.ins); } } });
}
/** 줄 여섯과 지선 하나(꼭대기) */
function wires(out, a, b, d, dist) { const n = [-d[1], d[0]], L = Math.hypot(b.x - a.x, b.y - a.y), N = Math.max(4, Math.round(L / (dist < 300 ? 9 : 26))), run = (sd, q, dz, sg) => { let p = null; for (let k = 0; k <= N; k++) { const t = k / N, x = a.x + (b.x - a.x) * t + n[0] * sd, y = a.y + (b.y - a.y) * t + n[1] * sd, z = (a.z + a.H) * (1 - t) + (b.z + b.H) * t + CURB_H - q - dz - 4 * sg * t * (1 - t); if (p) out.push(...p, x, z, -y); p = [x, z, -y]; } }; ARM.forEach((q, i) => { const r = [2.3, 2.9, 2.6][i]; for (const s of [1, -1]) run(s * r, q, INS, sag(L)); }); run(0, 0, 0, sag(L) * 0.8); }
/** 전망대의 탑: 콘크리트 기둥, 둥근 전망 층, 붉고 흰 쇠기둥(60m 넘는 뼈대 탑은 붉고 흰 칠 [항공법]) */
export function observatory(B, q, z0, dist) {
  const p = [q.x, q.y], seg = dist < 700 ? 24 : 14, D = q.deck, H = q.H, C = (y0, y1, r0, r1, k, aux = 0, top = k) => { B.aux = aux; B.cyl(p, z0 + y0, z0 + y1, r0, r1, seg, k, top); B.aux = 0; }, near = dist < 700;
  C(6, D - 7, 3.9, 3.5, K.conc, 13.6); for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2 + Math.PI / 4, u = [Math.cos(a), Math.sin(a)]; B.aux = 13.4; B.obox([p[0] + u[0] * 4.6, p[1] + u[1] * 4.6], u, 1.5, 0.45, z0 + 6, z0 + D - 9, K.conc2); B.aux = 0; if (near) { const g = [Math.cos(a + Math.PI / 4), Math.sin(a + Math.PI / 4)]; if (!i) { B.aux = 0.55; B.obox([p[0] + g[0] * 3.75, p[1] + g[1] * 3.75], [-g[1], g[0]], 0.9, 0.12, z0 + 9, z0 + D - 8, K.glass); B.aux = 0; } } }
  C(D - 9, D - 3.4, 3.6, 9.2, K.conc2); C(D - 3.4, D - 2.3, 9.6, 9.6, K.white); C(D - 2.3, D + 0.9, 9.1, 9.5, K.glass, 0.7); C(D + 0.9, D + 1.8, 9.9, 9.9, K.white); C(D + 1.8, D + 4.6, 8.3, 8.6, K.glass, 0.62); C(D + 4.6, D + 5.5, 9, 8.8, K.white); C(D + 5.5, D + 8.2, 5.2, 4.6, K.conc); C(D + 8.2, D + 8.7, 5, 1.2, K.conc2);
  if (near) for (let i = 0; i < 24; i++) { const a = (i * Math.PI) / 12, u = [Math.cos(a), Math.sin(a)]; B.obox([p[0] + u[0] * 9.4, p[1] + u[1] * 9.4], u, 0.09, 0.06, z0 + D - 2.3, z0 + D + 0.9, K.white); B.obox([p[0] + u[0] * 8.55, p[1] + u[1] * 8.55], u, 0.08, 0.05, z0 + D + 1.8, z0 + D + 4.6, K.white); }
  const m0 = D + 8.4, n = 7, hf = z => 1.5 - (1.1 * (z - m0)) / (H - m0), fat = Math.max(1, dist / 260), c4 = z => { const h = hf(z); return [[-h, -h], [h, -h], [h, h], [-h, h]].map(v => [p[0] + v[0], p[1] + v[1], z0 + z]); }; for (let i = 0; i < n; i++) { const a = c4(m0 + ((H - m0) * i) / n), b = c4(m0 + ((H - m0) * (i + 1)) / n), k = i % 2 ? K.white : K.red; for (let j = 0; j < 4; j++) { const l = (j + 1) % 4; bar(B, a[j], b[j], 0.2 * fat, k); bar(B, a[j], b[l], 0.1 * fat, k); bar(B, b[j], b[l], 0.1 * fat, k); if (dist < 700) bar(B, a[l], b[j], 0.1 * fat, k); } } B.aux = -2.4; for (const [z, r] of [[H + 0.3, 0.28], [D + 8.8, 0.22]]) for (const s of z > H ? [0] : [-2.2, 2.2]) B.cyl([p[0] + s, p[1]], z0 + z - r, z0 + z + r, r * Math.max(1, dist / 900), r * Math.max(1, dist / 900), 8, K.lamp); B.aux = 0;
}
/** 전망대(2026-12-25, 예오스가 고름: 콘크리트 기둥 대신 도쿄타워 같은 철골): 네 다리 철골 탑. 예전 기둥은 주소 ?obs=conc. 1954~64년에 도시 한가운데 선 탑들의 갈래이고 특정한 탑을 옮긴 것이 아니다
 *  다리는 밑동 건물(반지름 15.6m) 바깥에 선다. 60m 넘는 뼈대 탑이라 누런빨강·흰색을 일곱 마디로 번갈아 칠한다 */
export const STEEL = { H: 150, deck: 90, foot: 13.8 * Math.SQRT2 };
export function obsSteel(B, q, z0, dist) {
  const p = [q.x, q.y], { H, deck: D } = STEEL, fat = Math.max(1, dist / 420), lod = dist < 700 ? 0 : 1, OR = lin('#d4532c'), T9 = D - 5, hw = z => (z < T9 ? 3.7 + 10.1 * (1 - z / T9) ** 1.75 : z < D + 8 ? 3.7 : 2.5 - 1.95 * ((z - D - 8) / (H - D - 8)) ** 0.85), Q9 = Math.SQRT1_2, U9 = [Q9, Q9], P = (a, b, z) => [p[0] + (a - b) * Q9, p[1] + (a + b) * Q9, z0 + z] /* 45도 돌려서 다리가 밑동 건물의 간판 없는 면 앞에 선다 */, c4 = z => { const h = hw(z); return [P(-h, -h, z), P(h, -h, z), P(h, h, z), P(-h, h, z)]; }, col = z => (Math.floor((z / H) * 7) % 2 ? K.white : OR), mid = (a, b, t = 0.5) => a.map((v, i) => v + (b[i] - v) * t);
  const Z = [0]; { let z = 0; while (z < T9 - 3) { z += Math.max(4.2, hw(z) * 1.05); Z.push(Math.min(z, T9)); } if (T9 - Z[Z.length - 2] < 5.5) Z.splice(Z.length - 2, 1); Z[Z.length - 1] = T9; }
  const face = (z, y, L, S) => { const a = c4(z), b = c4(y), k = col((z + y) / 2), big = hw(z) > 6.2; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; bar(B, a[i], b[i], L, k); bar(B, b[i], b[j], S * 1.2, k); if (z < 1) { bar(B, a[i], mid(b[i], b[j], 0.3), S * 1.3, k); bar(B, a[j], mid(b[i], b[j], 0.7), S * 1.3, k); continue; } /* 맨 밑은 드나드는 아치 */
      if (big) { const m = mid(b[i], b[j]), n = mid(a[i], a[j]); bar(B, a[i], m, S, k); bar(B, a[j], m, S, k); if (!lod) { bar(B, mid(a[i], b[i]), mid(a[i], m), S * 0.6, k); bar(B, mid(a[j], b[j]), mid(a[j], m), S * 0.6, k); bar(B, n, mid(a[i], m), S * 0.6, k); bar(B, n, mid(a[j], m), S * 0.6, k); } } else { bar(B, a[i], b[j], S, k); bar(B, a[j], b[i], S, k); } } };
  for (let i = 0; i + 1 < Z.length; i++) face(Z[i], Z[i + 1], (0.95 - 0.45 * (Z[i] / T9)) * fat, 0.34 * fat);
  for (const c of c4(0)) { B.aux = 13.4; B.obox([c[0], c[1]], U9, 1.5, 1.5, z0 - 0.6, z0 + 1.1, K.conc2); B.aux = 0; }
  B.aux = 13.6; B.obox(p, U9, 1.9, 1.9, z0 + 7, z0 + T9, K.conc2); B.aux = 0; // 승강기 통
  const box = (h, y0, y1, k, aux = 0) => { B.aux = aux; B.obox(p, U9, h, h, z0 + y0, z0 + y1, k); B.aux = 0; }; box(5.2, D - 6.2, D - 5, K.steel); box(7.4, D - 5, D - 3.6, K.white); box(7.1, D - 3.6, D - 0.6, K.glass, 0.7); box(7.6, D - 0.6, D + 0.5, K.white); box(7.1, D + 0.5, D + 3.6, K.glass, 0.62); box(7.4, D + 3.6, D + 4.6, K.white); box(4.4, D + 4.6, D + 8, K.steel);
  if (!lod) for (let i = 0; i < 4; i++) { const u = [[Q9, Q9], [-Q9, Q9], [-Q9, -Q9], [Q9, -Q9]][i], n = [-u[1], u[0]]; for (let j = -4; j <= 4; j++) for (const [a, b] of [[D - 3.6, D - 0.6], [D + 0.5, D + 3.6]]) B.obox([p[0] + u[0] * 7.13 + n[0] * j * 1.75, p[1] + u[1] * 7.13 + n[1] * j * 1.75], u, 0.06, 0.07, z0 + a, z0 + b, K.white); }
  const n = 12; for (let i = 0; i < n; i++) { const a = D + 8 + ((H - 12 - D - 8) * i) / n, b = D + 8 + ((H - 12 - D - 8) * (i + 1)) / n; face(a, b, 0.32 * fat, 0.16 * fat); } bar(B, P(0, 0, H - 13), P(0, 0, H), 0.5 * fat, OR);
  B.aux = -2.4; for (const [z, o] of [[H + 0.3, 0], [D + 5, 7.2], [H * 0.3, hw(H * 0.3)]]) for (const s of o ? [-1, 1] : [0]) { const r = 0.26 * Math.max(1, dist / 900); B.cyl([p[0] + s * o * Math.SQRT2, p[1]], z0 + z - r, z0 + z + r, r, r, 8, K.lamp); } B.aux = 0;
}
export const STEEL_ON = typeof location === 'undefined' || new URLSearchParams(location.search).get('obs') !== 'conc';
/** 내 둘레 FAR 안의 철탑·송전선·전망대 → 넘길 수 있는 자료 { A, w, stat }. 일꾼도 이것을 돌린다(자리는 길 그물에 맞춰 옮기므로 그물이 있는 쪽에서 만들어야 한다) */
export function tallData(gen, x, y, steel = STEEL_ON) {
  const t0 = performance.now(), TW = gen.towers, { T, L } = TW.near(x, y, FAR), B = new LBatch(), w = [], dir = new Map(), D = o => Math.hypot(o.x - x, o.y - y);
  for (const [a, b] of L) { const l = Math.hypot(b.x - a.x, b.y - a.y), d = [(b.x - a.x) / l, (b.y - a.y) / l]; for (const o of [a, b]) { const e = dir.get(o) || [0, 0]; const s = e[0] * d[0] + e[1] * d[1] < 0 ? -1 : 1; dir.set(o, [e[0] + d[0] * s, e[1] + d[1] * s]); } wires(w, a, b, d, Math.min(D(a), D(b))); }
  for (const o of T) { const e = dir.get(o); if (!e || D(o) > FAR) continue; const l = Math.hypot(...e) || 1; pylon(B, o, [e[0] / l, e[1] / l], D(o)); }
  const q = TW.obs; if (q && Math.hypot(q.x - x, q.y - y) < FAR + 200) (steel ? obsSteel : observatory)(B, q, gen.height(q.x, q.y) + CURB_H, Math.hypot(q.x - x, q.y - y));
  const n = B.tris; return { A: n ? B.pack([x, -y]) : null, w: w.length ? wireData(new Float32Array(w)) : null, stat: { 철탑: T.length, 줄: L.length, 삼각형: n, ms: Math.round(performance.now() - t0) } };
}
export class TallView {
  /** ask(x, y): 있으면 일꾼에게 맡기고(답이 오면 show), 없으면 그 자리에서 만든다 */
  constructor({ scene, gen, mats, ask = null }) { Object.assign(this, { scene, gen, mats, ask }); this.at = null; this.n = -1; this.ms = []; this.stat = {}; }
  /** ng: 지금까지 만든 길 그물의 수(늘면 철탑의 자리가 길가로 옮겨진다) */
  update(x, y, force = false, ng = this.gen.graphs ? this.gen.graphs() : 0) { if (!this.gen.towers || !this.scene) return; if (!force && this.at && ng === this.n && Math.hypot(x - this.at[0], y - this.at[1]) < 150) return; this.at = [x, y]; this.n = ng; if (this.ask) this.ask(x, y); else this.show(tallData(this.gen, x, y, this.steel ?? STEEL_ON)); }
  show({ A, w, stat }) {
    for (const m of this.ms) { this.scene.remove(m); m.geometry.dispose(); } this.ms = []; const put = m => { m.frustumCulled = false; this.scene.add(m); this.ms.push(m); };
    if (A) put(meshOf(A, this.mats.V)); if (w && this.mats.wire) put(wireOf(w, this.mats.wire)); this.stat = stat; }
}
