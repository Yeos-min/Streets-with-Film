// 「때」를 그린다(2026-12-28, claude.ai의 Claude). 벽 앞 5mm의 판(자리는 city/grime.js)을 곱하기 섞기로: 벽이 어떤 빛을 받든 벽의 색이 어두워진 것과 같다. 깊이는 읽기만 하고, 비치는 것들 가운데 가장 먼저 그린다.
// 무늬는 셰이더가 그 자리에서 셈한다. 콘크리트는 벽을 따른 자리가 아니라 세계의 (x, z, 높이)로 재서 벽의 토막이 바뀌어도 이어진다. 55m부터 옅어져 80m에서 없어진다. 근거와 시험: 조사/2026-12-27_사진과_도시의_차이.md 7-2·8-3절
import THREE from '../../src/three.js'; import { SHADE_U } from './shade.js';
export const GRIME_FAR = [55, 80];
const FS = /* glsl */`
varying vec3 vA; flat varying vec4 vK; varying vec3 vP; flat varying vec3 vN; uniform float uK; uniform highp sampler2D zH; uniform vec4 zR; uniform vec2 uFar;
float h2(vec2 p) { p -= 1024.0 * floor(p / 1024.0 + 0.5); p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }
float fb(vec2 p) { return 0.55 * n2(p) + 0.3 * n2(p * 2.1 + 5.3) + 0.15 * n2(p * 4.3 + 1.7); }
float n3(vec3 p) { float i = floor(p.z), f = fract(p.z); f = f * f * (3.0 - 2.0 * f); return mix(n2(p.xy + i * vec2(37.7, 91.3)), n2(p.xy + (i + 1.0) * vec2(37.7, 91.3)), f); }
float fb3(vec3 p) { return 0.55 * n3(p) + 0.3 * n3(p * 2.1 + 5.3) + 0.15 * n3(p * 4.3 + 1.7); }
/** 폭 w인 칸마다 하나씩 흐르는 줄. cl: 그 자리의 물의 양(0이면 없다) */
float cols(float u, float d, float L, float w, float s, float cl, float e) {
  float c = u / w + s * 61.0, i = floor(c), f = fract(c) - 0.5, r = h2(vec2(i, s * 97.0)), q = h2(vec2(i, s * 97.0 + 7.1)), len = L * (0.1 + 0.9 * r * r) * cl, x = abs(f - (q - 0.5) * 0.45) * w, hw = w * (0.12 + 0.26 * q) * (1.0 - 0.45 * smoothstep(0.0, max(len, 1e-3), d));
  float a = 1.0 - smoothstep(hw * 0.35, hw + e, x); a = mix(a, 0.3, smoothstep(0.6, 1.6, e / w));
  return a * (0.3 + 0.7 * q) * (1.0 - smoothstep(len * 0.3, max(len, 1e-3), d));
}
void main() {
  float kind = floor(vK.x + 0.5), s = vK.y, u = vA.x, d = vA.y, L = vA.z, e = max(fwidth(vA.x), 1e-4), a = 0.0; vec3 tint = vec3(0.235, 0.222, 0.2);
  float far = 1.0 - smoothstep(uFar.x, uFar.y, distance(vP, cameraPosition)); if (far <= 0.0 || dot(vN, cameraPosition - vP) <= 0.0) discard; // 등진 판은 버린다(한 겹 벽은 앞뒤에 하나씩 있다)
  vec2 g = (vP.xz + vN.xz * 0.4 - zR.xy) * zR.z; float b = zR.z > 0.0 && min(g.x, g.y) > 0.0 && max(g.x, g.y) < 1.0 ? vP.y - textureLod(zH, g, 0.0).a - zR.w : 9.0; // 땅에서 잰 높이
  float wob = (n2(vec2(u * 2.3 + s * 9.0, d * 1.9)) - 0.5) * 0.035; vec3 f = vec3(1.0);
  if (kind < 1.5) { // 콘크리트·블록
    float lo = smoothstep(0.3, 0.95, max(b, 0.0) + d), kz = vK.z * (0.35 + 0.65 * lo); // 땅 위로 보이는 높이가 낮은 턱은 옅게(2026-12-29: 벽의 네모는 땅속까지 이어져 있어서 40cm 턱도 높은 옹벽만큼 검게 칠해졌다)
    vec2 h = vP.xz; float y = vP.y, fine = n3(vec3(h * 31.0, y * 1.3)) * 0.55 + n3(vec3(h * 9.0, y * 0.6 + 3.0)) * 0.45, big = fb3(vec3(h * 0.55, y * 0.5 + 7.0)); fine = mix(fine, 0.5, smoothstep(0.02, 0.09, e)); // 자리를 (x, z)로 재서 벽의 토막이 바뀌어도 이어진다
    float cl = 0.35 + 0.65 * smoothstep(0.3, 0.7, n2(h * 0.8 + 2.0)), top = exp(-d / (0.10 + 0.22 * n2(h * 1.7 + 5.0))) * (0.45 + 0.55 * n2(h * 5.3 + 1.0));
    a = 0.62 * top; a = 1.0 - (1.0 - a) * (1.0 - 0.7 * smoothstep(0.3, 0.9, fine) * mix(1.0, 0.5, smoothstep(0.0, 1.6, d)) * (0.45 + 0.9 * big)); a = 1.0 - (1.0 - a) * (1.0 - 0.62 * smoothstep(0.34, 0.72, big));
    a = 1.0 - (1.0 - a) * (1.0 - 0.6 * cols(u + wob, d, 1.1, 0.045, s, cl, e)) * (1.0 - 0.5 * cols(u + wob, d, 0.9, 0.13, s + 0.37, cl, e)); if (kind > 0.5) a *= 0.85;
    f = mix(vec3(1.0), tint, clamp(a, 0.0, 1.0) * kz);
    float edge = 0.10 + 0.42 * fb(h * 0.9 + 9.0) * (1.0 - 0.45 * vN.z), m = (1.0 - smoothstep(edge * 0.15, edge, b + (fb3(vec3(h, y) * 11.0) - 0.5) * 0.14)) * (0.3 + 0.7 * smoothstep(0.25, 0.72, fb3(vec3(h, y) * 4.0))); // 이끼: 땅에 닿은 데, 북쪽을 보는 벽이 더 높이
    f *= mix(vec3(1.0), vec3(0.44, 0.38, 0.25), 0.9 * m * vK.w * lo); f *= 1.0 - 0.45 * kz * exp(-max(b, 0.0) / 0.05); f = max(f, vec3(0.2, 0.19, 0.16));
  } else if (kind < 2.5) { // 벽의 맨 위 끝에서 흘러내린 줄: 몰린 데와 깨끗한 데가 번갈아 온다
    float cl = smoothstep(0.38, 0.72, n2(vec2(u * 0.72 + s * 31.0, s * 17.0))) * (0.45 + 0.55 * n2(vec2(u * 2.7, s * 5.0)));
    a = 1.0 - (1.0 - 0.55 * cols(u + wob, d, L, 0.036, s, cl, e)) * (1.0 - 0.6 * cols(u + wob, d, L * 0.85, 0.082, s + 0.31, cl, e)) * (1.0 - 0.45 * cols(u + wob, d, L * 0.65, 0.21, s + 0.63, cl, e));
    a = 1.0 - (1.0 - a) * (1.0 - cl * 0.6 * exp(-d / 0.14) * (0.5 + 0.5 * n2(vec2(u * 11.0, d * 5.0)))) * (1.0 - cl * 0.24 * (1.0 - smoothstep(0.0, L * 0.8, d))); f = mix(vec3(1.0), tint, a * vK.z);
  } else if (kind < 3.5) { // 창턱: 양 끝이 가장 진하고 사이는 옅다
    float W = vK.w, x0 = (u - 0.10) / 0.05, x1 = (W - 0.10 - u) / 0.05, cl = max(exp(-x0 * x0) * smoothstep(0.1, 0.55, fract(s * 13.7)) + exp(-x1 * x1) * smoothstep(0.1, 0.55, fract(s * 29.3)), 0.62 * smoothstep(0.45, 0.8, n2(vec2(u * 3.1 + s * 19.0, s)))); cl = clamp(cl, 0.0, 1.0);
    a = 1.0 - (1.0 - 0.62 * cols(u + wob, d, L, 0.045, s, cl, e)) * (1.0 - 0.45 * cols(u + wob, d, L * 0.8, 0.10, s + 0.4, cl, e)) * (1.0 - cl * 0.5 * exp(-d / 0.10)) * (1.0 - cl * 0.3 * (1.0 - smoothstep(0.2, L, d))); f = mix(vec3(1.0), tint, a * vK.z);
  } else if (kind < 4.5) { // 벽 밑동에서 번져 올라온 어둠
    float E = 0.35 + 1.25 * fb(vec2(u * 0.45 + s * 23.0, 4.0)), y = b + (fb(vec2(u * 1.9, vP.y * 1.6)) - 0.5) * 0.7 * E; a = (1.0 - smoothstep(0.1 * E, E, y)) * (0.6 + 0.4 * n2(vec2(u * 6.0, vP.y * 2.0))); f = mix(vec3(1.0), vec3(0.36, 0.36, 0.31), 0.72 * a * vK.z); f *= 1.0 - 0.35 * exp(-max(b, 0.0) / 0.05) * vK.z;
  } else { // 갓돌: 비를 바로 맞아 통째로 거뭇하고 얼룩이 있다
    float m = fb(vP.xz * 1.7 + vP.y), k = fb(vP.xz * 9.0 + 3.0); f = mix(vec3(1.0), tint, clamp(0.4 + 0.6 * smoothstep(0.25, 0.7, 0.6 * m + 0.4 * k), 0.0, 1.0) * 0.85 * vK.z);
  }
  gl_FragColor = vec4(mix(vec3(1.0), f, uK * far), 1.0);
}`;
/** 도시가 같이 쓰는 재질 하나. zH·zR은 「그늘의 빛」의 높이 그림(fx/shade.js): 땅에서 잰 높이를 읽는다. 없으면 이끼를 안 그린다 */
export const grimeMaterial = () => new THREE.ShaderMaterial({ uniforms: { uK: { value: 1 }, zH: SHADE_U.zH, zR: SHADE_U.zR, uFar: { value: new THREE.Vector2(...GRIME_FAR) } }, vertexShader: 'attribute vec3 aA; attribute vec4 aK; varying vec3 vA; flat varying vec4 vK; varying vec3 vP; flat varying vec3 vN; void main() { vA = aA; vK = aK; vP = (modelMatrix * vec4(position, 1.0)).xyz; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }' /* 자리를 세계 좌표로 바꾼 뒤 곱하면 원점에서 9km 떨어진 데라 몇 mm씩 틀려서 벽 뒤로 숨는다 */, fragmentShader: FS, side: THREE.DoubleSide, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, toneMapped: false, fog: false });
/** G: city/grime.js가 준 자료, o: 구획의 원점 [x, z] */
export function grimeMesh(G, o, mat) { const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', G.pos, 3], ['normal', G.nor, 3], ['aA', G.a, 3], ['aK', G.k, 4]]) g.setAttribute(k, new THREE.BufferAttribute(a, n)); g.setIndex(new THREE.BufferAttribute(G.idx, 1)); const m = new THREE.Mesh(g, mat); m.position.set(o[0], 0, o[1]); m.renderOrder = -1; return m; }
