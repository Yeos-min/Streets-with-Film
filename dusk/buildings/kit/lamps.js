// 가게 앞에 매달리는 불 켜진 물건: 붉은 초롱, 이발소 기둥(2026-12-26). 가게(build.js)와 가게 거리의 줄(roads/arcade.js)이 같이 쓴다
// 초롱의 댓살 마디와 기둥의 줄무늬는 셰이더가 그린다(2026-12-29, 최적화 2차: 마디 여섯 줄이 초롱 하나에 204면이었다). 그 자리는 꼭짓점 색의 소수 자리에 싣고 정수 자리는 색이다(aLit -9 밑은 색을 256배 한 수로 담는다: city/pack.js pickC)
import { lin, W } from '../../../src/util.js';
const RED = ['#c23622', '#e2492f'].map(lin), RIB = lin('#7a2014'), CAP = lin('#1d1a18'), PAINT = ['#c9302a', '#2b5ca8'].map(lin), WHITE = lin('#ecebe6'), METAL = lin('#b9bdbf');
const KNOT = 0.012, PITCH = 0.62; // 마디의 높이, 이발소 줄무늬가 한 바퀴 도는 높이
const v3 = c => `vec3(${c.map(v => v.toFixed(5)).join(', ')})`;
/** 거리 재질(citymats.js)에 넣는 글. c 꼭짓점 색, d 그 색의 fwidth → rgb 색, a 스스로 빛나는 몫. d는 갈라지는 자리 밖에서 셈해 넘긴다 */
export const HANG_GLSL = `
vec4 lanternCol(vec3 c, vec3 d) { vec3 v = c * 255.99609375, q = (fract(v) - 0.05) / 0.9; float h = q.y * 0.2, r = clamp((${KNOT} - q.x * h) / max(d.x * 284.44 * h, 1e-5) + 0.5, 0.0, 1.0); return vec4(mix(floor(v) / 255.0, ${v3(RIB)}, r), mix(q.z, 0.12, r)); } // aLit -12. 소수 자리: 마디 사이의 높이(0~1), 그 사이의 길이 ÷ 0.2m, 빛나는 몫
vec3 poleHue(float k) { float m = mod(k, 4.0); return m < 0.5 ? ${v3(PAINT[0])} : abs(m - 2.0) < 0.5 ? ${v3(PAINT[1])} : ${v3(WHITE)}; }
vec4 poleCol(vec3 c, vec3 d) { vec3 q = (fract(c * 255.99609375) - 0.05) / 0.9; float s = ${(PITCH / 4).toFixed(4)}, x = (0.13 + q.y * q.z - q.x * ${PITCH.toFixed(3)}) / s, w = max((d.y * q.z + d.x * ${PITCH.toFixed(3)}) * 284.44 / s, 1e-4), i = floor(x), f = x - i, a = clamp(0.5 - f / w, 0.0, 0.5), b = clamp(0.5 - (1.0 - f) / w, 0.0, 0.5); return vec4(poleHue(i) * (1.0 - a - b) + poleHue(i - 1.0) * a + poleHue(i + 1.0) * b, 0.4); } // aLit -11. 소수 자리: 둘레(0~1), 통의 높이(0~1), 통의 길이(m)
`;
const frac = v => 0.05 + 0.9 * Math.max(0, Math.min(1, v)), int = c => c.map(v => Math.round(Math.max(0, Math.min(1, v)) * 255));
/** 귀퉁이마다 소수 자리가 다른 네모. P 네 점, K 네 점의 소수 자리 셋씩, col 색(정수 자리) */
function quadK(B, P, K, col) { const c = int(col); for (const T of [[0, 1, 2], [0, 2, 3]]) { const m = B.c.length; B.tri(P[T[0]], P[T[1]], P[T[2]], [0, 0, 0]); if (B.c.length > m) T.forEach((i, n) => { for (let t = 0; t < 3; t++) B.c[m + n * 3 + t] = c[t] + frac(K[i][t]); }); } }
/** 옆면만 있는 통(cyl은 늘 윗면을 막는데, 이어진 통에서는 속에 묻힌다). 굵기 등급은 cyl과 같이 통의 굵기로 */
const at = (p, R, j, N, y) => { const t = (j / N) * 2 * Math.PI; return [p[0] + Math.cos(t) * R, y, -(p[1] + Math.sin(t) * R)]; }, whole = (B, t, f) => (B.as ? B.as(t, f) : f());
export const tube = (B, p, y0, y1, r0, r1, N, col) => whole(B, 2 * Math.max(r0, r1), () => { for (let j = 0; j < N; j++) B.quad(at(p, r0, j, N, y0), at(p, r0, j + 1, N, y0), at(p, r1, j + 1, N, y1), at(p, r1, j, N, y1), col); });
/** 붉은 초롱: 배가 부른 통에 댓살 마디, 위아래 검은 테(일곱모 두 토막이라 밤에 붉은 육각형 판으로 보였다). far 1 먼 꼴, 2 줄에 매단 작은 것(마디 없음) */
export function lantern(B, p, y0, y1, R, far) {
  const h = y1 - y0, P = far === 2 ? [[0.05, 0.6], [0.2, 0.9], [0.5, 1], [0.8, 0.9], [0.95, 0.6]] : far ? [[0, 0.68], [0.5, 1], [1, 0.68]] : [[0.05, 0.62], [0.17, 0.86], [0.34, 0.98], [0.5, 1], [0.66, 0.98], [0.83, 0.86], [0.95, 0.62]];
  for (let i = 0; i + 1 < P.length; i++) { const [a, r0] = P[i], [b, r1] = P[i + 1], m = 1 - Math.abs((a + b) - 1), col = RED[m > 0.6 ? 1 : 0], e = 0.34 + 0.24 * m, ya = y0 + h * a, yb = y0 + h * b, N = 12; if (far) { B.aux = -e; tube(B, p, ya, yb, R * r0, R * r1, far === 2 ? 10 : 7, col); continue; }
    B.aux = -12; const l = (yb - ya) / 0.2, k0 = [0, l, e], k1 = [1, l, e]; whole(B, 2 * R, () => { for (let j = 0; j < N; j++) quadK(B, [at(p, R * r0, j, N, ya), at(p, R * r0, j + 1, N, ya), at(p, R * r1, j + 1, N, yb), at(p, R * r1, j, N, yb)], [k0, k0, k1, k1], col); }); }
  const h0 = B.hr; B.hr = 0; /* 테는 닫아도 남는다(life.js) */ B.aux = 0; if (far !== 1 && far !== true) for (const [a, b] of [[0, 0.055], [0.945, 1]]) B.cyl(p, y0 + h * a, y0 + h * b, R * 0.6, R * 0.6, far ? 8 : 12, CAP); B.hr = h0; }
/** 이발소·미용실의 기둥(サインポール): 흰 통에 빨강·파랑 줄이 오른쪽 위로 감긴다. 위아래는 쇠 뚜껑 */
export function barberPole(B, p, y0, y1, R) {
  const a0 = y0 + 0.13, a1 = y1 - 0.13, N = 14, L = a1 - a0; // 줄은 아래에서 13cm 위(a0)부터 잰다: poleCol의 0.13
  B.aux = -11; whole(B, 2 * R, () => { for (let j = 0; j < N; j++) quadK(B, [at(p, R, j, N, a0), at(p, R, j + 1, N, a0), at(p, R, j + 1, N, a1), at(p, R, j, N, a1)], [[j / N, 0, L], [(j + 1) / N, 0, L], [(j + 1) / N, 1, L], [j / N, 1, L]], WHITE); });
  const h0 = B.hr; B.hr = 0; B.aux = 0; tube(B, p, y0, y0 + 0.05, R * 0.8, R * 1.12, N, METAL); B.cyl(p, y0 + 0.05, a0, R * 1.12, R * 1.12, N, METAL); /* 아래 뚜껑의 턱: 눈높이에서 내려다보인다 */ tube(B, p, a1, y1 - 0.05, R * 1.12, R * 1.12, N, METAL); B.cyl(p, y1 - 0.05, y1, R * 1.12, R * 0.6, N, METAL); B.hr = h0;
}
