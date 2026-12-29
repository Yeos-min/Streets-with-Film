// 「그림자」(2026-12-11, 예오스: 그림자를 넣는다. 성능은 그림자 해상도를 낮추고 흐리게 해서 잡는다)
// 해가 떠 있을 때만 해 쪽에서 본 깊이 그림 두 장을 그리고, 벽·바닥·차가 그 그림을 읽어 햇빛을 가린다.
// - 가까운 그림(0): 내 둘레 반지름 R0. 서 있는 것(건물·기둥)은 가끔만 그려 두고(해가 움직이는 만큼, 내가 옮겨 간 만큼),
//   매 프레임에는 그 그림을 베낀 위에 움직이는 것(차·행인·우산)만 덧그린다.
// - 먼 그림(1): 지금 떠 있는 구간 전체. 서 있는 것만 넣고 가끔 다시 그린다.
// 흐림: 낮은 해상도의 깊이 그림을 읽을 때 둘레 칸을 텐트 모양 가중치로 섞는다(하드웨어 비교 읽기 4번 또는 9번).
//   깊이 그림 자체를 흐리는 방식(분산 그림자)은 건물이 겹치는 곳에서 빛이 새서 쓰지 않았다.
// 밤·해 질 녘(k = 0)에는 그리지도 읽지도 않는다. 달빛·가로등 그림자는 없다.
// 아래 숫자(해상도, 범위, 다시 그리는 간격, 치우침)는 전부 Claude가 정했다(예오스 결정 아님).
//
// 쓰는 법
// - 그림자를 드리울 메시: 서 있는 것은 mesh.layers.enable(SHADOW_LAYER), 움직이는 것은 SHADOW_DYN_LAYER
//   (재질과 상관없이 모양만 그린다. 인스턴스 메시도 된다. 움직이는 것은 가까운 그림에만 들어간다)
// - 그림자를 받을 Lambert 재질: onBeforeCompile 안에서 shadowPatch(shader)   (하나뿐인 방향광의 직사광만 가린다)
// - 직접 쓴 셰이더: SHADOW_GLSL을 넣고 uniforms에 SHADOW_U를 더한 뒤 sunShade(세계 좌표, 세계 법선)을 햇빛 항에 곱한다
import THREE from '../../src/three.js'; import { shadePatch, shadeKey } from './shade.js';

/** 화면을 덮는 세모 한 장(three의 Pass.js FullScreenQuad와 같은 일. 이 파일은 도시를 만드는 일꾼도 읽어서 addons를 안 쓴다) */
const cover = material => { const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 3, 0, -1, -1, 0, 3, -1, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 2, 0, 0, 2, 0], 2)); const m = new THREE.Mesh(g, material); return { render: r => r.render(m, cam) }; };
export const SHADOW_LAYER = 2;      // 깊이 그림에 그릴 것(모양만): 서 있는 것
export const SHADOW_SELF_LAYER = 3; // 가까운 깊이 그림에 자기 재질로 그릴 것(행인 판)
export const SHADOW_DYN_LAYER = 4;  // 가까운 깊이 그림에 매 프레임 그릴 것(모양만): 움직이는 것
export const SHADOW_OWN_LAYER = 6;  // 서 있는 것 가운데 자기 재질로 그릴 것: 잎 모양대로 그리는 나무(props/trees2.js). 5는 차 안(cars/mirror.js)
export const SHADOW_NEAR_LAYER = 7; // 서 있는 것 가운데 가까운 그림에만
export const SHADOW_FAR_LAYER = 8;  // 서 있는 것 가운데 먼 그림에만
/** 그림자만 드리우는 인스턴스 묶음(2026-12-26, 성능 점검 2-5: 낮에는 화면 밖의 자전거·세워 둔 차까지 자세한 모양으로 다시 그려서, 여섯 프레임마다 130만 면이 더 들었다).
 * 본 화면의 모양과 따로 가벼운 모양을 쓰고, 가까운 그림에는 내 둘레 것만, 먼 그림에는 넓게 담는다. layer: 위의 층 가운데 하나 */
let castMat = null; export function castMesh(geometry, cap, layer) { const m = new THREE.InstancedMesh(geometry, (castMat ||= new THREE.MeshBasicMaterial({ colorWrite: false })), cap); m.count = 0; m.visible = m.frustumCulled = false; m.layers.set(layer); return m; }
/** 가까운 그림에 그림자가 닿을 수 있는 거리: 그림의 반지름 + 앞으로 당긴 거리 + 가장 긴 그림자(해 높이 8도) + 다시 담을 때까지 걸을 수 있는 거리. h: 물건 높이 */
export const castReach = h => 22 + 10 + h / 0.1405 + CAST_STEP;
export const CAST_STEP = 6; // 이만큼 걸으면 다시 담는다
// s0: 가까운 그림 한 변(칸), w1·h1: 먼 그림, n0·n1: 서 있는 것을 몇 프레임마다 다시 그릴지, taps: 읽을 때 섞는 횟수
const QUAL = {
  high: { s0: 1024, w1: 1024, h1: 4096, n0: 6, n1: 12, taps: 9 },
  mid: { s0: 768, w1: 512, h1: 2048, n0: 12, n1: 24, taps: 4 },
  low: null, // 폰 낮음: 그림자 없음
};
const R0 = 22, FWD = 10, CY0 = 4, DRIFT = 2; // 가까운 그림: 반지름(m), 보는 쪽으로 당겨 놓는 거리, 중심 높이, 이만큼 벗어나면 바로 다시 그린다
const BACK = 420;                    // 해 쪽으로 이만큼 떨어진 것까지 드리운다(낮은 해의 긴 그림자)
const MIN_Y = 0.14;                  // 그림자 방향의 해 높이 아래 끝(8도). 더 낮으면 그림자가 끝없이 길어진다
const H_MAX = 72;                    // 먼 그림이 담는 높이
const CFG = { on: false, taps: 9, debug: false }; // debug: 그늘을 빨갛게 칠한다(확인용 ?shdebug)

export const SHADOW_U = {
  tSh0: { value: null }, tSh1: { value: null },
  uShM0: { value: new THREE.Matrix4() }, uShM1: { value: new THREE.Matrix4() },
  uShS0: { value: new THREE.Vector2(1, 1) }, uShS1: { value: new THREE.Vector2(1, 1) }, // 그림 크기(칸)
  uShL: { value: new THREE.Vector3(0, 1, 0) }, // 해 쪽 방향
  uShK: { value: 0 },                          // 세기(0이면 그림자 없음)
  uShC: { value: new THREE.Vector4(0, 0, 0, R0) }, // 가까운 그림의 중심과 반지름
  uShB: { value: new THREE.Vector4() },        // 법선 쪽으로 미는 거리(가까운, 먼), 깊이 치우침(가까운, 먼)
  uShX: { value: new THREE.Vector3() }, uShY: { value: new THREE.Vector3() }, uShT: { value: new THREE.Vector4() }, // 그림의 가로·세로 축(세계), 한 칸의 크기 ÷ 깊이의 폭(가까운 가로·세로, 먼 가로·세로)
};

const TENT = /* glsl */`
// g.xy: 옆 칸으로 갈 때 받는 면의 깊이가 바뀌는 만큼. 비스듬히 볕을 받는 벽은 옆 칸의 깊이가 칸 크기보다 더 바뀌어서, 한 깊이로 견주면 제 벽에 가린 칸이 섞인다(창 위쪽과 처마 밑에 빗살 무늬가 졌다. 2026-12-28)
// g.z: 해에서 먼 쪽 칸은 이만큼까지만 뒤로 본다. 끝없이 뒤로 보면 문턱과 창턱이 제 앞에 선 벽에 그늘을 지운다
float shTent(highp sampler2DShadow t, vec3 c, vec2 size, vec3 g) {
  // 텐트 가중치 흐림을 하드웨어 2×2 비교 읽기로 묶은 것(Castaño, "Shadow Mapping Summary", The Witness)
  vec2 uv = c.xy * size, b = floor(uv + 0.5), ts = 1.0 / size; float s = uv.x + 0.5 - b.x, q = uv.y + 0.5 - b.y; b = (b - 0.5) * ts;
#if SH_TAPS == 9
  float uw0 = 4.0 - 3.0 * s, uw1 = 7.0, uw2 = 1.0 + 3.0 * s, u0 = (3.0 - 2.0 * s) / uw0 - 2.0, u1 = (3.0 + s) / uw1, u2 = s / uw2 + 2.0;
  float vw0 = 4.0 - 3.0 * q, vw1 = 7.0, vw2 = 1.0 + 3.0 * q, v0 = (3.0 - 2.0 * q) / vw0 - 2.0, v1 = (3.0 + q) / vw1, v2 = q / vw2 + 2.0;
#define SHT(U, V) texture(t, vec3(b + vec2(U, V) * ts, min(c.z + min(g.x * ((U) - s) + g.y * ((V) - q), g.z), 1.0)))
  float r = uw0 * vw0 * SHT(u0, v0) + uw1 * vw0 * SHT(u1, v0) + uw2 * vw0 * SHT(u2, v0)
          + uw0 * vw1 * SHT(u0, v1) + uw1 * vw1 * SHT(u1, v1) + uw2 * vw1 * SHT(u2, v1)
          + uw0 * vw2 * SHT(u0, v2) + uw1 * vw2 * SHT(u1, v2) + uw2 * vw2 * SHT(u2, v2);
  return r / 144.0;
#else
  float uw0 = 3.0 - 2.0 * s, uw1 = 1.0 + 2.0 * s, u0 = (2.0 - s) / uw0 - 1.0, u1 = s / uw1 + 1.0;
  float vw0 = 3.0 - 2.0 * q, vw1 = 1.0 + 2.0 * q, v0 = (2.0 - q) / vw0 - 1.0, v1 = q / vw1 + 1.0;
#define SHT(U, V) texture(t, vec3(b + vec2(U, V) * ts, min(c.z + min(g.x * ((U) - s) + g.y * ((V) - q), g.z), 1.0)))
  float r = uw0 * vw0 * SHT(u0, v0) + uw1 * vw0 * SHT(u1, v0) + uw0 * vw1 * SHT(u0, v1) + uw1 * vw1 * SHT(u1, v1);
  return r / 16.0;
#endif
}`;
/** 셰이더에 넣는 글: float sunShade(vec3 세계 좌표, vec3 세계 법선) → 1 = 햇빛, 0 = 그늘. 그림자를 끈 품질에서는 늘 1 */
export function shadowGLSL() {
  if (!CFG.on) return 'float sunShade(vec3 wp, vec3 n) { return 1.0; }\n';
  return `#define SH_TAPS ${CFG.taps}
uniform highp sampler2DShadow tSh0, tSh1; uniform mat4 uShM0, uShM1; uniform vec2 uShS0, uShS1; uniform vec3 uShL, uShX, uShY; uniform float uShK; uniform vec4 uShC, uShB, uShT;
${TENT}
float sunShade(vec3 wp, vec3 n) {
  if (uShK <= 0.0) return 1.0;
  float nl = dot(n, uShL); if (nl <= 0.0) return 1.0; // 해를 등진 면은 어차피 햇빛을 안 받는다
  float sl = sqrt(max(0.0, 1.0 - nl * nl)); vec2 sg = vec2(dot(n, uShX), dot(n, uShY)) / max(nl, 0.08);
  float w0 = 1.0 - smoothstep(uShC.w - 4.0, uShC.w - 0.5, distance(wp, uShC.xyz)), s = 0.0;
  if (w0 > 0.0) { vec3 c = (uShM0 * vec4(wp + n * (uShB.x * sl), 1.0)).xyz; c.z = min(c.z - uShB.z, 1.0); s += w0 * shTent(tSh0, c, uShS0, vec3(sg * uShT.xy, uShB.z * 1.5)); }
  if (w0 < 1.0) {
    vec3 c = (uShM1 * vec4(wp + n * (uShB.y * sl), 1.0)).xyz; c.z = min(c.z - uShB.w, 1.0);
    vec2 e = min(c.xy, 1.0 - c.xy) * uShS1; float inside = clamp(min(e.x, e.y) / 8.0, 0.0, 1.0); // 그림 가장자리에서는 그림자를 푼다
    s += (1.0 - w0) * mix(1.0, shTent(tSh1, c, uShS1, vec3(sg * uShT.zw, uShB.w * 2.0)), inside);
  }
  return mix(1.0, s, uShK);
}
${CFG.debug ? '#define SH_DEBUG' : ''}
`;
}
/** Lambert 재질의 onBeforeCompile 안에서 부른다. 방향광(하나뿐)의 직사광에 그림자를 곱한다 */
export function shadowPatch(sh, shade = true) {
  if (!CFG.on) return;
  Object.assign(sh.uniforms, SHADOW_U);
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vShW;').replace('#include <project_vertex>', `#include <project_vertex>
  { vec4 shw = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    shw = instanceMatrix * shw;
  #endif
    vShW = (modelMatrix * shw).xyz; }`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vShW;\n' + shadowGLSL())
    .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
  { float shS = sunShade(vShW, inverseTransformDirection(normal, viewMatrix)); reflectedLight.directDiffuse *= shS;
  #ifdef SH_DEBUG
    reflectedLight.indirectDiffuse += vec3(0.5, 0.0, 0.0) * (1.0 - shS) * clamp(dot(inverseTransformDirection(normal, viewMatrix), uShL) * 12.0, 0.0, 1.0); // 해와 나란한 면은 어차피 햇빛이 0이라 칠하지 않는다
  #endif
  }`);
  if (shade) shadePatch(sh, 'vShW'); // 「그늘의 빛」(fx/shade.js): 고른 하늘빛 대신 그 자리에서 보이는 하늘만큼
}
/** 재질 캐시 열쇠에 붙일 글(품질에 따라 셰이더가 달라진다) */
export const shadowKey = () => (CFG.on ? 'sh' + CFG.taps + (CFG.debug ? 'd' : '') + shadeKey() : 'sh0');

const _f = new THREE.Vector3(), _c = new THREE.Vector3(), _up = new THREE.Vector3(), _rt = new THREE.Vector3(), _v = new THREE.Vector3(), _col = new THREE.Color();
const BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

export class SunShadow {
  /** quality: 'high' | 'mid' | 'low'(끔). 재질을 만들기 전에 만들어야 한다(셰이더 글이 품질에 따라 달라진다) */
  constructor(renderer, quality, debug = false) {
    CFG.debug = debug;
    const q = this.q = QUAL[quality] || null; this.on = CFG.on = !!q; this.tris = 0; this.calls = 0; this.idle = true; this.dirty = true; this.frame = 0;
    this.region = { x0: -90, x1: 90, z0: -400, z1: 400 };
    if (!q) return;
    CFG.taps = q.taps;
    const rt = (w, h, cmp) => {
      const d = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
      if (cmp) { d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; } // 읽을 때 하드웨어가 깊이를 비교하고 2×2를 섞는다
      return new THREE.WebGLRenderTarget(w, h, { format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: d, generateMipmaps: false });
    };
    this.rt0s = rt(q.s0, q.s0, false); this.rt0 = rt(q.s0, q.s0, true); this.rt1 = rt(q.w1, q.h1, true);
    // 한 번 비워 둔다: 밤에 시작하면 그림을 그린 적이 없는데, 만들어지지 않은 깊이 그림을 셰이더가 물고 있으면 그 물체가 아예 안 그려진다
    { const prev = renderer.getRenderTarget(); for (const t of [this.rt0s, this.rt0, this.rt1]) { renderer.setRenderTarget(t); renderer.clear(); } renderer.setRenderTarget(prev); }
    this.cam0 = new THREE.OrthographicCamera(-R0, R0, R0, -R0, 1, BACK + R0 + 2); this.cam1 = new THREE.OrthographicCamera();
    // 모양만 그린다. 기울어진 면일수록 깊이를 더 뒤로 민다(자기 그림자 얼룩 막기)
    this.depthMat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1.2, polygonOffsetUnits: 4 });
    // 서 있는 것의 깊이 그림을 그대로 베끼는 판
    this.copy = cover(new THREE.ShaderMaterial({
      uniforms: { t: { value: this.rt0s.depthTexture } }, colorWrite: false, depthFunc: THREE.AlwaysDepth,
      vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'uniform highp sampler2D t; varying vec2 v; void main() { gl_FragDepth = texture2D(t, v).r; gl_FragColor = vec4(1.0); }',
    }));
    this.L = new THREE.Vector3(0, 1, 0); this.c0 = new THREE.Vector3(0, -1e6, 0);
    SHADOW_U.tSh0.value = this.rt0.depthTexture; SHADOW_U.tSh1.value = this.rt1.depthTexture;
    SHADOW_U.uShS0.value.set(q.s0, q.s0); SHADOW_U.uShS1.value.set(q.w1, q.h1);
  }
  /** 먼 그림이 담을 범위(three.js x, z). 구간이 바뀌면 다시 부른다 */
  setRegion(x0, x1, z0, z1) { Object.assign(this.region, { x0, x1, z0, z1 }); this.dirty = true; }
  /** 해 쪽 방향에 수직인 두 축: 위(_up)는 길 방향을 눕힌 것, 오른쪽(_rt) */
  basis(L) { _up.set(0, 0, -1).addScaledVector(L, L.z).normalize(); _rt.crossVectors(_up, L).normalize(); }
  /** cam이 보는 깊이를 rt에 그린다. layers: [층, 모양만 그릴지, 같이 그릴 층]. clear가 false면 있던 그림 위에 덧그린다 */
  draw(renderer, scene, cam, rt, layers, clear = true) {
    const ov = scene.overrideMaterial, t0 = renderer.info.render.triangles, c0 = renderer.info.render.calls;
    renderer.setRenderTarget(rt);
    for (const [layer, shapeOnly, more] of layers) {
      renderer.autoClear = clear; clear = false;
      scene.overrideMaterial = shapeOnly ? this.depthMat : null; cam.layers.set(layer); if (more) cam.layers.enable(more); renderer.render(scene, cam);
    }
    scene.overrideMaterial = ov;
    this.tris += renderer.info.render.triangles - t0; this.calls += renderer.info.render.calls - c0;
  }
  /** sun: 해 쪽 단위 벡터, k: 세기(0~1). fast: 시간이 빨리 흐르는 중(서 있는 것도 매번 그린다). 이번 프레임에 그린 삼각형 수는 this.tris */
  update(renderer, scene, camera, sun, k, fast = false) {
    this.tris = this.calls = 0;
    SHADOW_U.uShK.value = this.on ? k : 0;
    if (!this.on || k <= 0) { this.idle = true; return; }
    const q = this.q, L = this.L.set(sun.x, Math.max(MIN_Y, sun.y), sun.z).normalize(), first = this.idle || this.dirty || fast; this.idle = false; this.frame++;
    const prevRT = renderer.getRenderTarget(), ac = renderer.autoClear, a = renderer.getClearAlpha(); renderer.getClearColor(_col); renderer.setClearColor(0xffffff, 1);
    SHADOW_U.uShL.value.copy(L);
    // ── 가까운 그림 ──
    camera.getWorldDirection(_f); _f.y = 0; if (_f.lengthSq() > 1e-6) _f.normalize();
    _c.copy(camera.position).addScaledVector(_f, FWD); _c.y = CY0;
    const n0 = L.y < 0.35 ? Math.max(1, q.n0 >> 1) : q.n0; // 해가 낮으면(20도 아래) 그림자 끝이 빨리 움직이므로 두 배 자주
    if (first || this.frame % n0 === 0 || _c.distanceTo(this.c0) > DRIFT) {
      // 서 있는 것: 중심을 그림 한 칸 단위로 맞춘다(다시 그릴 때 그림자 가장자리가 일렁이지 않게)
      const cam = this.cam0, T = (2 * R0) / q.s0;
      this.basis(L); this.c0.copy(_c);
      const x = _c.dot(_rt), y = _c.dot(_up); _c.addScaledVector(_rt, Math.round(x / T) * T - x).addScaledVector(_up, Math.round(y / T) * T - y);
      cam.up.copy(_up); cam.position.copy(_c).addScaledVector(L, BACK); cam.lookAt(_c); cam.updateMatrixWorld();
      SHADOW_U.uShM0.value.copy(BIAS).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
      SHADOW_U.uShC.value.set(_c.x, _c.y, _c.z, R0);
      SHADOW_U.uShB.value.x = T * 0.5; SHADOW_U.uShB.value.z = 0.02 / (cam.far - cam.near); SHADOW_U.uShX.value.copy(_rt); SHADOW_U.uShY.value.copy(_up); SHADOW_U.uShT.value.x = SHADOW_U.uShT.value.y = T / (cam.far - cam.near);
      this.draw(renderer, scene, cam, this.rt0s, [[SHADOW_LAYER, true, SHADOW_NEAR_LAYER], [SHADOW_OWN_LAYER, false]]);
    }
    // 매 프레임: 서 있는 것의 그림을 베끼고 움직이는 것(차·우산, 행인 판)을 덧그린다
    renderer.setRenderTarget(this.rt0); renderer.autoClear = true; this.copy.render(renderer);
    this.draw(renderer, scene, this.cam0, this.rt0, [[SHADOW_DYN_LAYER, true], [SHADOW_SELF_LAYER, false]], false);
    // ── 먼 그림: 떠 있는 구간 전체를 해 쪽에서 본 네모에 맞춘다. 가까운 그림과 다른 프레임에 그린다 ──
    if (first || (this.frame + 1) % q.n1 === 0) {
      const cam = this.cam1, R = this.region;
      this.basis(L);
      _c.set((R.x0 + R.x1) / 2, H_MAX / 2, (R.z0 + R.z1) / 2);
      cam.up.copy(_up); cam.position.copy(_c).addScaledVector(L, BACK + 300); cam.lookAt(_c); cam.updateMatrixWorld();
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, zf = Infinity;
      for (let i = 0; i < 8; i++) {
        _v.set(i & 1 ? R.x1 : R.x0, i & 2 ? H_MAX : -1, i & 4 ? R.z1 : R.z0).applyMatrix4(cam.matrixWorldInverse);
        x0 = Math.min(x0, _v.x); x1 = Math.max(x1, _v.x); y0 = Math.min(y0, _v.y); y1 = Math.max(y1, _v.y); zf = Math.min(zf, _v.z);
      }
      cam.left = x0; cam.right = x1; cam.bottom = y0; cam.top = y1; cam.near = 1; cam.far = -zf + 2; cam.updateProjectionMatrix();
      SHADOW_U.uShM1.value.copy(BIAS).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
      SHADOW_U.uShB.value.y = Math.max((x1 - x0) / q.w1, (y1 - y0) / q.h1) * 0.5; SHADOW_U.uShB.value.w = 0.05 / (cam.far - cam.near); SHADOW_U.uShT.value.z = (x1 - x0) / q.w1 / (cam.far - cam.near); SHADOW_U.uShT.value.w = (y1 - y0) / q.h1 / (cam.far - cam.near);
      this.draw(renderer, scene, cam, this.rt1, [[SHADOW_LAYER, true, SHADOW_FAR_LAYER], [SHADOW_OWN_LAYER, false]]);
    }
    this.dirty = false;
    renderer.autoClear = ac; renderer.setClearColor(_col, a); renderer.setRenderTarget(prevRT);
  }
}
