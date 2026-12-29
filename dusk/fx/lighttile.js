// 바닥에 구운 불빛 그림은 구획 3 × 3칸(600m)을 되풀이해 쓴다. 칸마다 지금 어느 구획의 불빛이 들어 있는지 적어 두고, 셰이더가 제 구획 것일 때만 읽는다
// (2026-12-28, claude.ai의 Claude: 높은 데서 보면 300m 밖의 학교 운동장 한가운데에 다른 동네 가게의 불빛이 떨어져 있었다). 제 것이 아니면 차도에만 고른 가로등 빛을 준다. 그 밝기는 구운 그림의 길 위 평균에서 Claude가 정했다
import THREE from '../../src/three.js';
export const TILE_U = { uTile: { value: Array.from({ length: 9 }, () => new THREE.Vector2(1e6, 1e6)) }, uTileOn: { value: 0 }, /* 바닥에 구운 불빛(rgb + 등의 높이), 세운 면이 받는 빛(동·서·북·남), 그 자리 */ tLampG: { value: null }, tLampS: { value: null }, /* 땅의 높이 */ tGndH: { value: null }, uLampR: { value: new THREE.Vector4() }, uLampW: { value: 0 } };
export const TILE_GLSL = `uniform vec2 uTile[9]; uniform float uTileOn;
float tileOwn(vec2 p) { if (uTileOn < 0.5) return 1.0; vec2 d = floor(p / 200.0), m = mod(d, 3.0); vec2 o = uTile[int(m.y * 3.0 + m.x + 0.5)]; return step(abs(o.x - d.x) + abs(o.y - d.y), 0.5); }
`;
/**
 * 세운 면이 거리의 등에서 바로 받는 빛(2026-12-28, 밤에 둘러보다 찾음: 가로등 바로 옆의 벽도 캄캄했다). 벽은 등을 마주 보므로 제 발밑 바닥과 비슷하거나 더 밝고, 등보다 높은 데는 기구의 갓에 가려 어둡다.
 *   구워 둔 값(fx/acclight.js accSide)은 2.5m 높이의 것. 높이에 따라 바뀌는 꼴은 등 높이 8m, 벽까지 4~8m에서 셈한 것을 둥글렸다(Claude가 정했다)
 * lampWall(땅의 자리, 바깥쪽(땅 위 방향), 땅에서 잰 높이) → 밝기 ÷ π. lampTop: 위를 보는 면(차 지붕, 나무 위)
 */
/** TILE_GLSL 뒤에 넣는다 */
export const LAMP_GLSL = `uniform sampler2D tLampG, tLampS, tGndH; uniform vec4 uLampR; uniform float uLampW;
/** 땅에서 잰 높이. base: 실려 온 밑동 높이(0이면 안 실린 것: 땅 높이 그림을 읽는다) */
float overGnd(vec2 p, float y, float base) { return abs(base) > 0.004 ? y - base : y - texture2D(tGndH, (p - uLampR.xy) * uLampR.zw).r; }
vec3 lampHue(vec2 p, out float h) { vec4 g = texture2D(tLampG, (p - uLampR.xy) * uLampR.zw); h = max(g.a, 2.6); return g.rgb / max(dot(g.rgb, vec3(0.2126, 0.7152, 0.0722)), 1e-4); }
vec3 lampWall(vec2 p, vec2 n, float y) {
  if (uLampW <= 0.0 || y > 12.0) return vec3(0.0); vec4 s = texture2D(tLampS, (p + n * 0.8 - uLampR.xy) * uLampR.zw); float e = (abs(n.x) * (n.x > 0.0 ? s.x : s.y) + abs(n.y) * (n.y > 0.0 ? s.z : s.w)) * tileOwn(p), h; if (e < 2e-4) return vec3(0.0);
  vec3 c = lampHue(p + n * 1.2, h); return c * (e * uLampW * mix(0.72, 1.3, smoothstep(0.0, 0.7 * h, y)) * (1.0 - smoothstep(0.7 * h, 1.12 * h, y)));
}
vec3 lampTop(vec2 p, float y) { if (uLampW <= 0.0 || y > 12.0) return vec3(0.0); vec4 g = texture2D(tLampG, (p - uLampR.xy) * uLampR.zw); float h = max(g.a, 2.6); return g.rgb * (tileOwn(p) * uLampW * min(1.0 / max(1.0 - y / h, 0.45), 2.0) * (1.0 - smoothstep(0.75 * h, 1.05 * h, y))); }
/** 면 하나(세계 방향 N)가 받는 온 빛: 옆 + 위 + 바닥에서 되비친 몫 */
vec3 lampAll(vec2 p, vec3 N, float y) { return uLampW <= 0.0 ? vec3(0.0) : lampWall(p, vec2(N.x, -N.z), y) + lampTop(p, y) * max(N.y, 0.0) + texture2D(tLampG, (p - uLampR.xy) * uLampR.zw).rgb * (tileOwn(p) * uLampW * 0.2 * exp(-max(y - 0.4, 0.0) / 4.5)); }
`;
/** 구획 (i, j)의 불빛을 붙이기 시작(done = false)·끝(true) */
export function tileSet(i, j, done) { const q = TILE_U.uTile.value[(((j % 3) + 3) % 3) * 3 + (((i % 3) + 3) % 3)]; TILE_U.uTileOn.value = 1; if (done) q.set(i, j); else if (q.x !== i || q.y !== j) q.set(1e6, 1e6); }
