// 공원의 물건(2026-12-27, claude.ai의 Claude. lots/park.js에서 그대로 떼어 냈다: 작은 공원과 큰 공원이 같이 쓴다). 모래밭·철봉·정글짐·음수대·시렁·화장실·등·시계.
//   자리 p에서 dir(가로)·side(세로)로 놓는다. 색 고르기만 난수 r을 쓴다. 높이는 부르는 쪽이 level(p)로 맞춰 둔 B를 따른다
import { lin } from '../../src/util.js';
import { CURB_H } from '../roads/roadnet.js';
export function parkGear({ B, spots, lights, colliders, segs, gray, Y, r }) {
  const H = CURB_H; let dir = [1, 0], side = [0, 1];
  const loc = (p, a, b) => [p[0] + dir[0] * a + side[0] * b, p[1] + dir[1] * a + side[1] * b], wallSeg = (p, a, b) => { const q = [loc(p, -a, -b), loc(p, a, -b), loc(p, a, b), loc(p, -a, b)]; for (let i = 0; i < 4; i++) segs.push([q[i], q[(i + 1) % 4]]); };
  const paint = () => lin(['#2f6fa8', '#c9483a', '#d9a92e', '#3f8a55'][Math.floor(r() * 4)]);
  return {
    set(d) { dir = d; side = [-d[1], d[0]]; }, loc, wallSeg,
    /** 모래밭 */
    sand(p) { const c1 = lin('#a9a69c'), sand = lin('#c9b68e'); for (const k of [-1, 1]) { B.obox(loc(p, 0, k * 1.9), dir, 2, 0.1, H, H + 0.22, c1); B.obox(loc(p, k * 1.9, 0), dir, 0.1, 1.8, H, H + 0.22, c1); } B.obox(p, dir, 1.8, 1.8, H, H + 0.1, sand); },
    /** 철봉 셋 */
    bars(p) { const c1 = paint(); [0.85, 1.1, 1.4].forEach((h, i) => { const a = (i - 1.5) * 1.5; B.obox(loc(p, a + 0.75, 0), dir, 0.75, 0.017, H + h - 0.017, H + h + 0.017, gray); for (const x of i < 2 ? [a, a + 1.5] : [a + 1.5]) B.cyl(loc(p, x, 0), H, H + (x === a + 1.5 && i < 2 ? [1.1, 1.4][i] : h) + 0.04, 0.035, 0.035, 6, c1); }); segs.push([loc(p, -2.25, 0), loc(p, 2.25, 0)]); },
    /** 정글짐 */
    jungle(p) { const c1 = paint(), c2 = paint(), g = 0.55; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const x = (i - 1.5) * g, z = (j - 1.5) * g, top = i === 0 || i === 3 || j === 0 || j === 3 ? 3 : 4; B.cyl(loc(p, x, z), H, H + g * top, 0.017, 0.017, 4, c1); } for (let k = 1; k < 5; k++) for (let i = k === 4 ? 1 : 0; i < (k === 4 ? 3 : 4); i++) { const x = (i - 1.5) * g, w = (k === 4 ? 0.5 : 1.5) * g; B.obox(loc(p, 0, x), dir, w, 0.016, H + k * g - 0.016, H + k * g + 0.016, k % 2 ? c1 : c2); B.obox(loc(p, x, 0), side, w, 0.016, H + k * g - 0.016, H + k * g + 0.016, k % 2 ? c1 : c2); } wallSeg(p, 0.85, 0.85); },
    /** 음수대 */
    tap(p) { const c1 = lin('#a5a29a'); B.obox(p, dir, 0.17, 0.17, H, H + 0.82, c1); B.obox(loc(p, 0, 0.34), dir, 0.3, 0.3, H, H + 0.12, c1); B.cyl(p, H + 0.82, H + 0.92, 0.02, 0.02, 5, gray); colliders.push([p[0], p[1], 0.3]); },
    /** 시렁과 긴 의자 */
    pergola(p) { const wood = lin('#6f5a45'), c1 = lin('#8f8c84'); for (const a of [-2.6, 0, 2.6]) for (const b of [-1.35, 1.35]) { B.cyl(loc(p, a, b), H, H + 2.35, 0.075, 0.075, 7, c1); colliders.push([...loc(p, a, b), 0.12]); } for (const b of [-1.35, 1.35]) B.obox(loc(p, 0, b), dir, 3.1, 0.06, H + 2.35, H + 2.5, wood); for (let a = -3; a <= 3.01; a += 0.5) B.obox(loc(p, a, 0), side, 1.85, 0.035, H + 2.5, H + 2.6, wood); for (const b of [-0.85, 0.85]) spots.push({ kind: 'bench', at: loc(p, 0, b), dir: b > 0 ? [-side[0], -side[1]] : side, h: Y(p) }); },
    /** 화장실 */
    wc(p) { const wc = lin(r() < 0.5 ? '#cfc9b8' : '#b9b3a4'), dk = lin('#1a1c1e'), rf = lin('#8c8f8c'); B.aux = 17.5; B.obox(p, dir, 2.6, 1.7, H, H + 2.6, wc); B.aux = 0; B.obox(p, dir, 2.95, 2.05, H + 2.6, H + 2.78, rf); for (const [a, k] of [[-1.3, '#2d5c96'], [1.3, '#b8403a']]) { B.obox(loc(p, a, 1.7), dir, 0.45, 0.012, H + 0.02, H + 2.05, dk); B.obox(loc(p, a + 0.75, 1.7), dir, 0.13, 0.03, H + 1.5, H + 1.76, lin(k)); B.obox(loc(p, a, -1.7), dir, 0.6, 0.012, H + 1.9, H + 2.3, dk); } wallSeg(p, 2.6, 1.7); lights.push({ a: loc(p, 0, 2), b: loc(p, 0, 2), h: 2.4, kind: 'globe' }); },
    /** 공원 등 */
    lamp(p) { B.cyl(p, H, H + 3.8, 0.055, 0.045, 6, gray); B.aux = -11; B.obox(p, dir, 0.17, 0.17, H + 3.8, H + 4.1, lin('#ffe6c4')); B.aux = 0; lights.push({ a: p, b: p, h: 3.8, kind: 'globe' }); colliders.push([p[0], p[1], 0.12]); },
    /** 시계 기둥 */
    clock(p) { B.cyl(p, H, H + 3.9, 0.07, 0.06, 8, gray); const f9 = lin('#e9e7df'); B.obox(p, dir, 0.36, 0.09, H + 3.75, H + 4.47, gray); for (const z of [1, -1]) B.obox(loc(p, 0, 0.095 * z), dir, 0.31, 0.006, H + 3.8, H + 4.42, f9); for (const z of [1, -1]) { B.obox(loc(p, 0, 0.103 * z), dir, 0.012, 0.004, H + 4.1, H + 4.34, lin('#222222')); B.obox(loc(p, 0.07, 0.103 * z), dir, 0.08, 0.004, H + 4.095, H + 4.115, lin('#222222')); } colliders.push([...p, 0.15]); },
  };
}
