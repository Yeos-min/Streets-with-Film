// 나무(2026-12-11, 예오스: 행인처럼 구워서 평면으로, 보는 각도마다 다르게. 현실적인 나무를 가볍게).
// 원본 나무는 ez-tree(MIT, github.com/dgreenheck/ez-tree)로 만들었다(Oak Medium, 잎을 더 촘촘하게). 그 라이브러리는 굽는 데만 썼고 여기에는 안 들어온다.
//   잎·껍질 그림은 ez-tree의 것을 쓰지 않고 굽는 도구에서 새로 그렸다. 굽는 도구는 claude.ai 쪽 작업 공간에 있다(폴더에는 구운 그림만).
// 구운 것: 8방향(45도 간격)에서 본 그림 두 장. models/tree_a.webp = 색(가지 안쪽이 어두운 정도까지), models/tree_n.webp = 법선(R·G)과 가림(B).
// 그리기: 나무 하나가 네모 한 장이다. 네모는 세로축을 돌아 늘 나를 보고, 보는 방향에 가까운 두 그림을 섞는다.
//   빛은 구운 법선으로 그 자리에서 계산한다(하늘빛, 해·달빛, 가로등·가게 불빛). 그래서 낮밤과 날씨를 그대로 따른다.
// 그림자: 네모는 그림자를 못 드리우므로, 그림자 그림에만 보이는 둥근 덩어리 몇 개를 수관 자리에 둔다.
// 섞는 방식, 빛 계산, 덩어리 수는 Claude가 정했다(예오스가 정한 값 아님).
import { TILE_U, TILE_GLSL, LAMP_GLSL } from '../fx/lighttile.js';
import THREE from '../../src/three.js';
import { mulberry32 } from '../../src/util.js';
import { SHADOW_LAYER } from '../fx/shadow.js';

const src = async u => u; // 아티팩트로 올릴 때만 build.py가 이 줄을 바꾼다(그림을 json으로 싸서 읽는다)
async function tex(url, srgb) {
  const img = new Image(); img.src = await src(url); await img.decode();
  const t = new THREE.Texture(img); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return t;
}
/** 구운 그림을 읽는다. base = import.meta.url */
export async function loadTrees(base) {
  const u = f => new URL('./models/' + f, base).href;
  const [a, n, meta] = await Promise.all([tex(u('tree_a.webp'), true), tex(u('tree_n.webp'), false), fetch(u('tree.json')).then(r => r.json())]);
  return { a, n, meta };
}

const VS = `
attribute vec4 aBase; attribute float aRot;
uniform vec2 uMeta;
varying vec2 vUv; varying float vView, vRot, vTB; varying vec3 vWP;
#include <fog_pars_vertex>
void main(){
  vec2 d = cameraPosition.xz - aBase.xz, tc = d / max(length(d), 1e-4);
  float S = uMeta.x * aBase.w;
  vec3 wp = aBase.xyz + vec3(tc.y * position.x * S, uMeta.y * aBase.w + position.y * S, -tc.x * position.x * S); // 오른쪽 = 위 × (나를 보는 방향)
  vUv = position.xy * 0.5 + 0.5; vRot = aRot; vWP = wp; vTB = aBase.y;
  vView = (atan(tc.y, tc.x) - aRot) / 6.2831853 * VIEWS;
  vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const FS = `
uniform sampler2D tA, tN, tLight; uniform vec4 uLightRect;
${TILE_GLSL}${LAMP_GLSL}
uniform vec3 uHemiS, uHemiG, uSun, uSunDir; uniform float uWallL;
varying vec2 vUv; varying float vView, vRot, vTB; varying vec3 vWP;
#include <fog_pars_fragment>
vec2 cell(float i){ return vec2((mod(i, COLS) + vUv.x) / COLS, 1.0 - (floor(i / COLS) + 1.0 - vUv.y) / ROWS); }
vec3 nrm(vec3 t, float i){ // 구운 법선(그 그림을 찍은 카메라 기준) → 세계
  float a = i / VIEWS * 6.2831853 + vRot; vec2 tc = vec2(cos(a), sin(a)); vec2 n = t.xy * 2.0 - 1.0;
  return vec3(tc.y, 0.0, -tc.x) * n.x + vec3(0.0, 1.0, 0.0) * n.y + vec3(tc.x, 0.0, tc.y) * sqrt(max(1.0 - dot(n, n), 0.0));
}
void main(){
  float v = mod(vView, VIEWS), i0 = floor(v), i1 = mod(i0 + 1.0, VIEWS), w = smoothstep(0.3, 0.7, v - i0);
  vec2 u0 = cell(i0), u1 = cell(i1);
  vec3 n0 = texture2D(tN, u0).rgb, n1 = texture2D(tN, u1).rgb;
  float cov = mix(n0.b, n1.b, w), aa = (cov - 0.5) / max(fwidth(cov), 1e-4) + 0.5;
  if (aa <= 0.0) discard;
  vec3 alb = mix(texture2D(tA, u0).rgb, texture2D(tA, u1).rgb, w), N = normalize(mix(nrm(n0, i0), nrm(n1, i1), w));
  float ndl = dot(N, uSunDir);
  vec3 L = mix(uHemiG, uHemiS, N.y * 0.5 + 0.5) + uSun * (max(ndl, 0.0) + 0.22 * max(-ndl, 0.0)); // 잎은 뒤에서 오는 빛도 조금 통과시킨다
  { vec2 pG = vec2(vWP.x, -vWP.z); float yG = max(vWP.y - vTB, 0.0); L += texture2D(tLight, (pG - uLightRect.xy) * uLightRect.zw).rgb * (tileOwn(pG) * uWallL * 0.3 * exp(-yG / 6.0)) + lampWall(pG, vec2(N.x, -N.z), yG) + 0.3 * lampWall(pG, vec2(-N.x, N.z), yG) + lampTop(pG, yG) * (max(N.y, 0.0) + 0.2); } // 가로등 빛(2026-12-28): 땅에서 잰 높이로. 전에는 바다에서 잰 높이라 땅이 높은 동네의 나무는 밤에 까맸다. 잎은 뒤에서 오는 빛도 조금 통과시킨다
  gl_FragColor = vec4(alb * L, clamp(aa, 0.0, 1.0));
  #include <fog_fragment>
}`;

/** list = [{ at: [x, y], y0(땅 높이), h(키 m), rot }] → { mesh, shadow, U(낮밤 값) } */
export function buildTrees(list, atlas, seed = 1) {
  const m = atlas.meta, n = list.length;
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const base = new Float32Array(n * 4), rot = new Float32Array(n);
  list.forEach((t, i) => { base.set([t.at[0], t.y0, -t.at[1], t.h], i * 4); rot[i] = t.rot; });
  g.setAttribute('aBase', new THREE.InstancedBufferAttribute(base, 4)); g.setAttribute('aRot', new THREE.InstancedBufferAttribute(rot, 1)); g.instanceCount = n;
  const U = { tA: { value: atlas.a }, tN: { value: atlas.n }, tLight: { value: null }, uLightRect: { value: new THREE.Vector4() }, uMeta: { value: new THREE.Vector2(m.half, m.cy) },
    uHemiS: { value: new THREE.Color() }, uHemiG: { value: new THREE.Color() }, uSun: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uWallL: { value: 0 } };
  const mat = new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]), vertexShader: VS, fragmentShader: FS, fog: true, alphaToCoverage: true,
    defines: { VIEWS: m.views.toFixed(1), COLS: m.cols.toFixed(1), ROWS: m.rows.toFixed(1) } });
  Object.assign(mat.uniforms, U, TILE_U);
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false;
  // 그림자용 덩어리: 수관 자리에 공 여섯 개와 줄기. 그림자 그림에만 보인다
  const P = [], ico = new THREE.IcosahedronGeometry(1, 1).toNonIndexed().attributes.position.array, rng = mulberry32(seed * 977 + 13);
  for (const t of list) {
    const cx = t.at[0], cz = -t.at[1], cyy = t.y0 + m.crownY * t.h, R = m.crownR * t.h;
    for (let k = 0; k < 6; k++) { const a = rng() * 6.283, d = k ? R * (0.25 + 0.35 * rng()) : 0, r = R * (k ? 0.36 + 0.14 * rng() : 0.5), ox = Math.cos(a) * d, oz = Math.sin(a) * d, oy = (rng() - 0.4) * R * 0.5; for (let i = 0; i < ico.length; i += 3) P.push(cx + ox + ico[i] * r, cyy + oy + ico[i + 1] * r * 0.8, cz + oz + ico[i + 2] * r); }
    const tr = 0.022 * t.h, top = t.y0 + m.crownY * t.h; for (const [x0, z0, x1, z1] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) P.push(cx + x0 * tr, t.y0, cz + z0 * tr, cx + x1 * tr, t.y0, cz + z1 * tr, cx + x1 * tr, top, cz + z1 * tr, cx + x0 * tr, t.y0, cz + z0 * tr, cx + x1 * tr, top, cz + z1 * tr, cx + x0 * tr, top, cz + z0 * tr);
  }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); sg.computeBoundingSphere();
  const shadow = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide })); shadow.layers.set(SHADOW_LAYER);
  /** 낮밤 값(main.js applyDay의 s)과 구운 바닥 빛 */
  const applyDay = (s, lightTex, lightRect) => { const k = s.hemiI / Math.PI, d = s.dirI / Math.PI; U.uHemiS.value.copy(s.hemiS).multiplyScalar(k); U.uHemiG.value.copy(s.hemiG).multiplyScalar(k); U.uSun.value.copy(s.dirC).multiplyScalar(d); U.uSunDir.value.copy(s.dir).normalize(); U.uWallL.value = s.wallL; U.tLight.value = lightTex; U.uLightRect.value.copy(lightRect); };
  return { mesh, shadow, applyDay, count: n };
}
