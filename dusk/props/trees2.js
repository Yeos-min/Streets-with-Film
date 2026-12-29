// 새 도시의 나무(2026-12-23에 lab/trees/trees.js를 옮김. 그림은 models/tree2 = bake/x768). 「나무」 lab 사본(2026-12-17~18, 예오스: 지금 나무 퀄이 너무 낮다 — 고퀄 오픈소스 나무로 바꾼다). 원래 dusk/props/trees.js는 안 고쳤다.
//   원본 나무: Mantissa(Midge Sinnaeve) Generic Tree 001, CC0(mantissa.xyz/free.html). 잎 그림이 없는 팩이라 같은 작가의 일본 단풍 잎 그림을 초록으로 돌려 입혔다.
//   굽기: 블렌더(Cycles)로 수평 방향마다 한 장 — 색(가지 안쪽 가림 포함)과 법선(R·G)·덮임(B). bake/<이름>/ 폴더마다 한 벌, 주소 ?trees=<이름>으로 고른다(없으면 x768).
//     x1024·x768·x512: X자가 쓰는 네 방향(90°)만 묶은 것. v16·v8은 원본 묶음. 굽는 스크립트는 bake/_tools, 설명은 bake/README.md.
// 그리기 = 「X자」(2026-12-18 확정, 예오스: 이때까지 한 것 중 제일 자연스럽다): 나무마다 판 두 장을 세상에 고정해 십자로 세운다(나를 따라 돌지 않는다).
//   판 k(0·1)는 방향 k·VIEWS/4로 구운 그림을 붙이고, 뒤에서 보면 반대편(+VIEWS/2) 그림을 좌우 뒤집어 붙인다(그래서 양면).
//   거의 옆에서 보이는 판은 잎 가장자리부터 깎아 없앤다(시선과 판이 11° 밑이면 다 깎임, 24° 위면 그대로) — 잎이 화면 점보다 잘아져 점무늬가 되는 걸 막는다.
//   빛은 구운 법선으로 그 자리에서 계산한다(하늘빛, 해·달빛, 가로등·가게 불빛). 그래서 낮밤과 날씨를 그대로 따른다.
//   접은 것(2026-12-17~18): 나를 보고 도는 판 한 장(8·16방향 섞기) — 나무가 날 따라온다. 판을 구운 방향에 고정 — 툭툭 끊긴다.
//     깊이 시차 + 위아래 각도 — 가까이·나무 밑에서 줄무늬로 깨진다. 두 그림을 화면 점무늬로 섞기 — 점무늬가 보인다.
//   남은 티: 비스듬히 보면 두 판의 밝기가 달라 줄기 양쪽 색이 갈리고, 줄기가 두 판에 다 있어 조금 굵어 보인다(예오스: 엄청 거슬리지는 않음).
//     밝기가 갈리던 것은 고쳤다(2026-12-26, 화면을 보다가 나무 한가운데 세로줄을 찾음): 구운 법선에서 「그 그림을 찍은 카메라가 본 둥근 수관」의 몫을 빼고 「지금 내가 보는 둥근 수관」의 몫을 넣는다. 잎 하나하나의 결은 구운 그대로라, 두 판이 만나는 줄에서 밝기가 이어진다
// 그림자(2026-12-26, 성능 점검 3-4): 그림자 그림에만 보이는 판을 나무마다 하나, 해를 마주 보게 놓고 잎 모양대로 뚫는다. 줄기는 세운 띠 하나. 나무 하나에 4면.
//   전에는 공 여섯 개와 기둥(488면)이라 8구획에 117만 면이었고, 그림자가 동그라미 여섯이 겹친 모양이었다.
// 깎는 각도, 빛 계산, 덩어리 수, AO 거리·칸 크기·잎 색 값은 Claude가 정했다(예오스가 정한 값 아님).
import { SHADE, SHADE_U, SHADE_GLSL } from '../fx/shade.js';
import { TILE_U, TILE_GLSL, LAMP_GLSL } from '../fx/lighttile.js';
import THREE from '../../src/three.js';
import { SHADOW_OWN_LAYER, SHADOW_U, shadowGLSL } from '../fx/shadow.js'; import { SMALL_ON, smallURL } from '../fx/smalltex.js';

const src = async u => u; // 아티팩트로 올릴 때만 build.py가 이 줄을 바꾼다(그림을 json으로 싸서 읽는다)
async function tex(url, srgb) {
  const img = new Image(); img.src = await src(SMALL_ON ? smallURL(url) : url); await img.decode();
  const t = new THREE.Texture(img); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return t;
}
/** 구운 그림을 읽는다. base: main.js 주소 */
export async function loadTrees(base) {
  const u = f => new URL('./models/tree2/' + f, base).href;
  const meta = await fetch(u('tree.json')).then(r => r.json());
  const [a, n] = await Promise.all([tex(u('tree_a.webp'), true), tex(u('tree_n.webp'), false)]);
  for (const tx of [a, n]) tx.anisotropy = 16; // 비스듬한 판에서 잎이 덜 뭉개지게
  return { a, n, meta, x: true };
}

const VS = `
attribute vec4 aBase; attribute float aRot, aLayer;
uniform vec2 uMeta;
varying vec2 vUv, vNk; varying float vView, vRot; varying vec3 vWP; varying vec4 vCr;
#include <fog_pars_vertex>
void main(){
  vec2 d = cameraPosition.xz - aBase.xz, tc = d / max(length(d), 1e-4);
  float S = uMeta.x * aBase.w;
  float ik = aLayer * VIEWS / 4.0, a = ik / VIEWS * 6.2831853 + aRot; vec2 nk = vec2(cos(a), sin(a)); // 판 k의 앞쪽(구운 카메라 쪽)
  float sd = dot(tc, nk), fl = sd >= 0.0 ? 1.0 : -1.0;
  vec3 wp = aBase.xyz + vec3(nk.y * position.x * S, uMeta.y * aBase.w + position.y * S, -nk.x * position.x * S);
  vUv = vec2(position.x * fl, position.y) * 0.5 + 0.5; vView = sd >= 0.0 ? ik : mod(ik + VIEWS / 2.0, VIEWS);
  vNk = nk * fl; vRot = aRot; vWP = wp; vCr = vec4(aBase.xyz + vec3(0.0, CROWN_Y * aBase.w, 0.0), CROWN_R * aBase.w);
  vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const FS = `
uniform sampler2D tA, tN, tLight; uniform vec4 uLightRect;
${TILE_GLSL}${LAMP_GLSL}
uniform vec3 uHemiS, uHemiG, uSun, uSunDir; uniform float uWallL;
varying vec2 vUv, vNk; varying float vView, vRot; varying vec3 vWP; varying vec4 vCr;
#include <fog_pars_fragment>
vec2 cell(float i){ return vec2((mod(i, COLS) + vUv.x) / COLS, 1.0 - (floor(i / COLS) + 1.0 - vUv.y) / ROWS); }
vec3 nrm(vec3 t, float i){ // 구운 법선(그 그림을 찍은 카메라 기준) → 세계
  float a = i / VIEWS * 6.2831853 + vRot; vec2 tc = vec2(cos(a), sin(a)); vec2 n = t.xy * 2.0 - 1.0;
  return vec3(tc.y, 0.0, -tc.x) * n.x + vec3(0.0, 1.0, 0.0) * n.y + vec3(tc.x, 0.0, tc.y) * sqrt(max(1.0 - dot(n, n), 0.0));
}
void main(){
  // 그림 번호는 반올림: vView가 정수(예: 4.0)라도 보간 오차로 화면 점마다 3.9999·4.0001로 갈리면 이웃 점이 다른 칸을 읽어 밉맵이 튀고 점무늬가 된다
  float i0 = mod(floor(vView + 0.5), VIEWS);
  vec2 u0 = cell(i0); vec3 n0 = texture2D(tN, u0).rgb;
  // 거의 옆에서 보이는 판은 문턱을 올려 잎 가장자리부터 깎아 없앤다(덮임에 곱해 흐리게 빼면 알파 투 커버리지가 점무늬로 깐다)
  float th = mix(1.05, 0.5, smoothstep(0.19, 0.4, abs(dot(normalize(cameraPosition - vWP), vec3(vNk.x, 0.0, vNk.y)))));
  float cov = n0.b, aa = (cov - th) / max(fwidth(cov), 1e-4) + 0.5;
  if (aa <= 0.0) discard;
  vec3 alb = texture2D(tA, u0).rgb; float gr = (alb.g - alb.r) / max(alb.g, 1e-3), leaf = smoothstep(0.1, 0.26, gr), q9 = fract(vRot * 7.13);
  alb *= mix(vec3(1.13, 0.9, 1.0), mix(vec3(0.93, 0.95, 0.92), vec3(1.08, 1.04, 0.94), q9), leaf); // 껍질은 잿빛 갈색으로(2026-12-27: 구운 그림의 줄기가 풀빛 도는 회색이라 그늘에서 초록 기둥으로 보였다), 잎은 나무마다 조금씩 다르게
  vec3 dC = (vWP - vCr.xyz) / vCr.w; float dl = length(dC); dC *= min(1.0, 0.98 / max(dl, 1e-4)); float zC = sqrt(max(1.0 - dot(dC, dC), 0.0)); vec2 vw = normalize(cameraPosition.xz - vCr.xz);
  vec3 N = normalize(nrm(n0, i0) + zC * vec3(vw.x - vNk.x, 0.0, vw.y - vNk.y)); // 둥근 수관의 앞쪽 몫만 구운 카메라 쪽(vNk)에서 내 쪽으로 돌린다
  float ndl = dot(N, uSunDir);
  float sh = sunShade(vWP + uSunDir * max(0.35 - dot(vWP - vCr.xyz, uSunDir), 0.0), uSunDir); // 건물·다른 나무의 그늘(2026-12-27: 그늘에 선 나무도 볕을 받고 있었다). 제 그림자 판(수관 한가운데, 해를 마주 본다)보다 앞에서 읽는다
  vec3 L = mix(uHemiG, uHemiS, N.y * 0.5 + 0.5);
#ifdef SHADE
  { float zq = zmix(vWP); if (zq > 0.0) L = mix(L, zshade(vWP, N) / 3.14159265, zq); } // 「그늘의 빛」
#endif
  L += uSun * sh * (max(ndl, 0.0) + 0.22 * max(-ndl, 0.0)); // 잎은 뒤에서 오는 빛도 조금 통과시킨다
  { vec2 pG = vec2(vWP.x, -vWP.z); float yG = max(vWP.y - vCr.y + vCr.w * CROWN_Y / CROWN_R, 0.0); L += texture2D(tLight, (pG - uLightRect.xy) * uLightRect.zw).rgb * (tileOwn(pG) * uWallL * 0.3 * exp(-yG / 6.0)) + lampWall(pG, vec2(N.x, -N.z), yG) + 0.3 * lampWall(pG, vec2(-N.x, N.z), yG) + lampTop(pG, yG) * (max(N.y, 0.0) + 0.2); } // 가로등 빛(2026-12-28): 땅에서 잰 높이로. 전에는 바다에서 잰 높이라 땅이 높은 동네의 나무는 밤에 까맸다. 잎은 뒤에서 오는 빛도 조금 통과시킨다
  gl_FragColor = vec4(alb * L, clamp(aa, 0.0, 1.0));
  #include <fog_fragment>
}`;

// 그림자용: 수관 그림(칸의 가로 0.11~0.89, 세로 0.30~1.0)을 해를 마주 보는 판에 붙인다. 위에서 내리쬐어도 수관이 둥글어서 옆모습을 그대로 쓴다
const SVS = `attribute vec4 aBase; attribute float aRot; uniform vec3 uShL; uniform vec2 uMeta; varying vec2 vT; varying float vI;
void main(){
  vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), uShL)), u = cross(uShL, r), wp = aBase.xyz; float h = aBase.w, S = uMeta.x * h, k = floor(fract(aRot * 1.273) * 8.0);
  if (position.z > 0.5) { wp += r * (position.x * 0.022 * h) + vec3(0.0, (position.y * 0.5 + 0.5) * 0.66 * h, 0.0); vT = vec2(-1.0); vI = 0.0; }
  else { wp += vec3(0.0, uMeta.y * h + 0.3 * S, 0.0) + r * (position.x * 0.78 * S) + u * (position.y * 0.7 * S); vT = vec2(0.5 + position.x * (k < 4.0 ? 0.39 : -0.39), 0.65 + position.y * 0.35); vI = mod(k, 4.0); }
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`, SFS = `uniform sampler2D tN; varying vec2 vT; varying float vI;
void main(){ if (vT.x > -0.5) { float i = floor(vI + 0.5); if (texture2D(tN, vec2((mod(i, COLS) + vT.x) / COLS, 1.0 - (floor(i / COLS) + 1.0 - vT.y) / ROWS)).b < 0.5) discard; } gl_FragColor = vec4(1.0); }`;
function shadowMat(atlas) {
  const m = atlas.meta; return (atlas.shMat ||= new THREE.ShaderMaterial({ vertexShader: SVS, fragmentShader: SFS, colorWrite: false, side: THREE.DoubleSide, uniforms: { tN: { value: atlas.n }, uShL: SHADOW_U.uShL, uMeta: { value: new THREE.Vector2(m.half, m.cy) } }, defines: { COLS: m.cols.toFixed(1), ROWS: m.rows.toFixed(1) } }));
}

/** list = [{ at: [x, y], y0(땅 높이), h(키 m), rot }] → { mesh, shadow, U(낮밤 값) } */
export function buildTrees(list, atlas, seed = 1) {
  const m = atlas.meta, n = list.length;
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const L = 2, base = new Float32Array(n * L * 4), rot = new Float32Array(n * L), layer = new Float32Array(n * L); // 나무마다 판 두 장(X자)
  list.forEach((t, i) => { for (let k = 0; k < L; k++) { const j = i * L + k; base.set([t.at[0], t.y0, -t.at[1], t.h], j * 4); rot[j] = t.rot; layer[j] = k; } });
  g.setAttribute('aBase', new THREE.InstancedBufferAttribute(base, 4)); g.setAttribute('aRot', new THREE.InstancedBufferAttribute(rot, 1)); g.setAttribute('aLayer', new THREE.InstancedBufferAttribute(layer, 1)); g.instanceCount = n * L;
  const U = { tA: { value: atlas.a }, tN: { value: atlas.n }, tLight: { value: null }, uLightRect: { value: new THREE.Vector4() }, uMeta: { value: new THREE.Vector2(m.half, m.cy) },
    uHemiS: { value: new THREE.Color() }, uHemiG: { value: new THREE.Color() }, uSun: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uWallL: { value: 0 } };
  const mat = new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]), vertexShader: VS, fragmentShader: shadowGLSL() + (SHADE.on ? '#define SHADE\n' + SHADE_GLSL : '') + FS, fog: true, alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, /* 화면의 알파는 그대로 둔다(잎 가장자리에 흰 테가 생겼다, 2026-12-23) */ side: THREE.DoubleSide, // 판은 뒤에서도 보인다(뒤 그림을 뒤집어 붙임)
    defines: { VIEWS: m.views.toFixed(1), COLS: m.cols.toFixed(1), ROWS: m.rows.toFixed(1), CROWN_Y: (m.crownY ?? 0.62).toFixed(3), CROWN_R: (m.crownR ?? 0.36).toFixed(3) } });
  Object.assign(mat.uniforms, U, SHADOW_U, TILE_U, SHADE_U);
  const mesh = new THREE.Mesh(g, mat); { const b = new THREE.Box3(), v = new THREE.Vector3(); for (const t of list) { b.expandByPoint(v.set(t.at[0], t.y0, -t.at[1])); b.expandByPoint(v.set(t.at[0], t.y0 + t.h, -t.at[1])); } g.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); g.boundingSphere.radius += 0.6 * Math.max(...list.map(t => t.h)); } // 화면에 안 드는 구획의 나무는 안 그린다
  const sg = new THREE.InstancedBufferGeometry(), sb = new Float32Array(n * 4), sr = new Float32Array(n); list.forEach((t, i) => { sb.set([t.at[0], t.y0, -t.at[1], t.h], i * 4); sr[i] = Math.abs(t.rot) + i * 0.37; });
  sg.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0, -1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1], 3)); sg.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]); sg.setAttribute('aBase', new THREE.InstancedBufferAttribute(sb, 4)); sg.setAttribute('aRot', new THREE.InstancedBufferAttribute(sr, 1)); sg.instanceCount = n; sg.boundingSphere = g.boundingSphere;
  const shadow = new THREE.Mesh(sg, shadowMat(atlas)); shadow.layers.set(SHADOW_OWN_LAYER);
  /** 낮밤 값(main.js applyDay의 s)과 구운 바닥 빛 */
  const applyDay = (s, lightTex, lightRect) => { const k = s.hemiI / Math.PI, d = s.dirI / Math.PI; U.uHemiS.value.copy(s.hemiS).multiplyScalar(k); U.uHemiG.value.copy(s.hemiG).multiplyScalar(k); U.uSun.value.copy(s.dirC).multiplyScalar(d); U.uSunDir.value.copy(s.dir).normalize(); U.uWallL.value = s.wallL; U.tLight.value = lightTex; U.uLightRect.value.copy(lightRect); };
  return { mesh, shadow, applyDay, count: n };
}
