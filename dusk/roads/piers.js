// 다리·고가의 기둥과 들보(2026-12-23, 예오스: 「다리 기둥 분명 안 저렇게 생겼는데 조사 좀 해봐라」). 근거: 조사/2026-12-23_다리기둥.md. 새 도시에서만 쓴다.
//   전철 고가: 콘크리트 뼈대 고가(ラーメン高架橋). 가는 네모 기둥이 선로 둘에 두 줄로 8.5m쯤마다 서고, 기둥 위를 가로 들보와 세로 들보가 잇는다.
//   강: 물 흐름을 따라 길쭉한 타원 벽(小判形) 위에 넓은 머리. 물 폭이 좁으면(40m 밑) 물속에 기둥이 없다.
import { lin, W } from '../../src/util.js';
export const PR = { step: 8.5, col: 0.9, tall: 1.05, beam: 0.85, slab: 0.35, one: 40, span: 32, th: 1.6 };
const CON = lin('#8e8c86'), DARK = lin('#7b7973');
/** p에서 q까지 기운 들보: 윗면 높이 zp·zq, 폭 w, 두께 d */
export function beam(B, p, q, zp, zq, w, d, col = CON) { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 0.05) return; const n = [(-(q[1] - p[1]) / l) * w / 2, ((q[0] - p[0]) / l) * w / 2], a = [p[0] + n[0], p[1] + n[1]], b = [p[0] - n[0], p[1] - n[1]], c = [q[0] - n[0], q[1] - n[1]], e = [q[0] + n[0], q[1] + n[1]];
  B.quad(W(b, zp - d), W(c, zq - d), W(c, zq), W(b, zp), col); B.quad(W(e, zq - d), W(a, zp - d), W(a, zp), W(e, zq), col); B.quad(W(a, zp - d), W(e, zq - d), W(c, zq - d), W(b, zp - d), col); B.quad(W(a, zp - d), W(b, zp - d), W(b, zp), W(a, zp), col); B.quad(W(c, zq - d), W(e, zq - d), W(e, zq), W(c, zq), col); }
/** 흐름 dir를 따라 길쭉한 물속 기둥: 가운데 c, 길이 반 h(양 끝은 반원), y0~y1. 위 1m는 넓은 머리(다리를 가로지르는 across 쪽으로 반폭 hw) */
export function riverPier(B, c, dir, h, y0, y1, across, hw, th = PR.th) { const t = th / 2, cap = Math.min(1, (y1 - y0) * 0.3), dy = B.dy; B.dy = 0; B.obox(c, dir, Math.max(0.2, h - t), t, y0, y1 - cap, CON); for (const s of [-1, 1]) B.cyl([c[0] + dir[0] * s * Math.max(0.2, h - t), c[1] + dir[1] * s * Math.max(0.2, h - t)], y0, y1 - cap, t, t, 12, CON); B.obox(c, across, hw, t + 0.25, y1 - cap, y1, CON); B.dy = dy; }
/** 다리 가운데선 m0→m1에서 물속 기둥이 서는 자리. 강 가운데에서 잰 거리로 물 폭을 나눈다. 두 강이 만나는 곳은 가까운 강이 바뀌며 자리가 겹치므로 gap(m)보다 붙은 것은 버린다. 어느 쪽에서 재도 같게 좌표가 작은 끝부터 본다 */
export function pierSpots(w, m0, m1, gap = 20) { if (m0[0] > m1[0] || (m0[0] === m1[0] && m0[1] > m1[1])) [m0, m1] = [m1, m0]; const L = Math.hypot(m1[0] - m0[0], m1[1] - m0[1]), N = Math.max(1, Math.ceil(L / 0.5)), out = []; let v0 = null;
  for (let k = 0; k <= N; k++) { const c = [m0[0] + ((m1[0] - m0[0]) * k) / N, m0[1] + ((m1[1] - m0[1]) * k) / N], v = w.riverAt(c[0], c[1]); if (v && v0 && v.o !== v0.o && Math.abs(v.o - v0.o) < 2) { const h = v.half - 5, n = 2 * v.rw <= PR.one ? 1 : Math.max(2, Math.ceil((2 * h) / PR.span)); for (let z = 1; z < n; z++) { const x = -h + (2 * h * z) / n; if ((v0.o - x) * (v.o - x) <= 0) { const q = out[out.length - 1]; if (!q || Math.hypot(q.c[0] - c[0], q.c[1] - c[1]) >= gap) out.push({ c, dir: v.dir }); } } } v0 = v; }
  return out; }
/** 고가 한 줄: 선로에 직각인 가로 들보와 기둥들. p 선로 가운데, s 옆 방향, offs 기둥 자리(옆으로), g 땅 높이 함수, y 판 밑면(들보 윗면). span: 들보가 닿는 양 끝(기둥을 뺀 자리까지 내민다), cols: 부딪히는 자리 목록 */
export function frameRow(B, p, u, s, offs, half, G, y, span = offs, cols = null) { const dy = B.dy; B.dy = 0; const lo = Math.min(...span), hi = Math.max(...span), m = (lo + hi) / 2; let H = 0, far = Math.max(offs[0] - lo, hi - offs[offs.length - 1]) * 2; for (let i = 1; i < offs.length; i++) far = Math.max(far, offs[i] - offs[i - 1]); const deep = Math.max(PR.beam, far / 11), wide = far > 9 ? 0.6 : 0.4; // 멀리 건너는 들보는 그만큼 깊다(기둥 사이의 11분의 1 [Claude])
  for (const o of offs) { const c = [p[0] + s[0] * o, p[1] + s[1] * o], gy = G(c[0], c[1]); H = y - PR.beam - gy; const w = (H > 7 ? PR.tall : PR.col) / 2; B.obox(c, u, w, w, gy - 0.4, y, CON); if (cols) cols.push([c[0], c[1], w * 1.15]); globalThis.PIERLOG?.push({ p: c, w }); }
  B.obox([p[0] + s[0] * m, p[1] + s[1] * m], s, (hi - lo) / 2 + 0.5, wide, y - deep, y, CON); B.dy = dy; }
export const DARKER = DARK;
