// 비를 막는 지붕(2026-12-24, 설계_길그물 7-3: 지붕 밑에는 비가 안 온다). 시장 거리의 지붕, 고가 판 밑. 비 셋(rain·raindrops·floor)이 같은 자리표를 읽는다
// 지붕 하나 = 가운데선 a→b, 반폭, 밑 높이. 내 둘레에서 가까운 N개만
import * as THREE from 'three';
const N = 8;
export const COVER = { uCovN: { value: 0 }, uCov: { value: Array.from({ length: N }, () => new THREE.Vector4()) }, uCovH: { value: Array.from({ length: N }, () => new THREE.Vector2(0, -999)) }, uGy: { value: 0 } };
export const COVER_GLSL = `
uniform int uCovN; uniform vec4 uCov[${N}]; uniform vec2 uCovH[${N}]; uniform float uGy;
/** 자리 q(동, 북), 높이 y가 지붕 밑이면 1 */
float covered(vec2 q, float y) { float k = 0.0; for (int i = 0; i < ${N}; i++) { if (i >= uCovN) break; vec4 c = uCov[i]; vec2 d = c.zw - c.xy, r = q - c.xy; float l2 = dot(d, d) + 1e-6, t = dot(r, d) / l2; if (t < 0.0 || t > 1.0 || y > uCovH[i].y) continue; float o = abs(r.x * d.y - r.y * d.x) / sqrt(l2); k = max(k, 1.0 - smoothstep(uCovH[i].x - 0.35, uCovH[i].x + 0.15, o)); } return k; }
`;
const segD = (c, x, y) => { const dx = c[2] - c[0], dy = c[3] - c[1], t = Math.max(0, Math.min(1, ((x - c[0]) * dx + (y - c[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - c[0] - dx * t, y - c[1] - dy * t); };
/** L: [ax, ay, bx, by, 반폭, 높이]… */
export function setCovers(L, x, y) { const Q = (L || []).map(c => [segD(c, x, y), c]).filter(q => q[0] < 70).sort((a, b) => a[0] - b[0]).slice(0, N); COVER.uCovN.value = Q.length; Q.forEach(([, c], i) => { COVER.uCov.value[i].set(c[0], c[1], c[2], c[3]); COVER.uCovH.value[i].set(c[4], c[5]); }); }
/** 내가 지붕 밑인가 */
export const underCover = (L, x, y) => (L || []).some(c => segD(c, x, y) < c[4] - 0.2);
