// 먼 곳 안개를 하늘 색으로(2026-12-12, 예오스 A안: "안개라기보단 그냥 짤린 것처럼 보인다, 옛날 마크 월드 끝마냥").
// 원인: 안개는 시간대마다 정한 한 가지 색인데 그 뒤의 하늘은 높이·해 쪽·도시 불빛에 따라 색이 다르다. 그래서 안개에 다 묻힌 먼 건물이
//   하늘 앞에 안개 색 그대로 평평한 벽처럼 남았다(지평선 2도 띠만 안개 색이라 그 위로 솟은 건물은 경계가 보였다).
// 2차(같은 날, 먼 스카이라인과 함께): 250m 넘는 건물은 하늘색보다 조금 진한 실루엣 색으로 묻힌다(skyline.js). 안개에는 스카이라인 무늬를 넣지 않는다(앞 건물에 뒤 실루엣이 얼룩처럼 묻어서).
// 고침: 장면을 그린 바로 다음, 화면의 색과 깊이를 옮겨 적으면서 픽셀마다 안개가 덮은 몫만큼 안개 색을 그 방향의 하늘 색으로 바꾼다.
//   재질이 이미 mix(색, 안개색, f)로 칠했으므로 (하늘색 - 안개색) × f를 더하면 mix(색, 하늘색, f)가 된다. 하늘 색은 하늘 셰이더와 같은 함수(daynight.js SKY_GLSL)와 같은 값.
// - 깊이도 그대로 옮겨 적는다(뒤의 빗방울·우산·조리개가 깊이를 읽는다). 하늘(깊이 1)은 건드리지 않는다.
// - 안개 몫 계산은 main.js가 바꾼 fog_fragment와 같은 식이어야 한다(바꾸면 둘 다).
// - 웅덩이에 비친 먼 건물은 고치지 않는다(반사 그림은 따로 그린다).
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { SKY_GLSL } from './daynight.js';

export class FogSkyPass extends Pass {
  /** sky: 하늘 메시의 uniforms(같은 객체를 같이 쓴다), fog: scene.fog */
  constructor({ camera, sky, fog, glsl = SKY_GLSL, real = false }) { // real: 「진짜 하늘」(sky.js). 안개 거리는 fog.near에 담긴다(100m 넘는 값이면 안개 길이, 작으면 예전처럼 시작 거리. 방 페이지가 예전 값을 쓴다)
    super(); this.camera = camera; this.fog = fog; this.needsSwap = true;
    this.U = { ...sky, tS: { value: null }, tD: { value: null }, uPI: { value: new THREE.Matrix4() }, uCW: { value: new THREE.Matrix4() }, uFogC: { value: new THREE.Color() }, uNear: { value: 30 }, uFar: { value: 720 } };
    this.m = new THREE.ShaderMaterial({
      uniforms: this.U, depthFunc: THREE.AlwaysDepth, toneMapped: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: (real ? '#define REAL\n' : '') + glsl + `
uniform sampler2D tS, tD; uniform mat4 uPI, uCW; uniform vec3 uFogC; uniform float uNear, uFar; varying vec2 vUv;
void main() {
  vec4 c = texture2D(tS, vUv); float z = texture2D(tD, vUv).r; gl_FragDepth = z;
  if (z < 1.0) {
    vec4 v = uPI * vec4(vUv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0); v /= v.w;
    float fd = -v.z, fe = uNear < 100.0 ? 1.0 - exp(-max(0.0, fd - uNear) / 255.0) : 1.0 - exp(-fd / uNear), f = max(fe, smoothstep(uFar - 140.0, uFar, fd));
    #ifdef REAL
    vec3 dw = normalize((uCW * vec4(v.xyz, 0.0)).xyz); if (f > 0.0005) { vec3 fc = max(uFogC * f, vec3(1e-4)), kv = c.rgb / fc; float cov = clamp(min(kv.r, min(kv.g, kv.b)), 0.0, 1.0); /* 가장자리 픽셀은 여러 표본의 평균인데 깊이는 하나다. 덜 덮인 만큼만 바꾼다(2026-12-25: 먼 건물·철탑 둘레에 까만 점선이 생겼다. 빼는 안개가 픽셀의 색보다 많았다) */ c.rgb += ((skyHaze(dw) - uFogC) * f + (uCityC - skyHaze(dw)) * (f - fe)) * cov; } // 720m에서 끊기는 몫은 그 거리의 건물 색으로(뒤의 스카이라인과 이어지게)
    #else
    // 먼 건물(250m 넘어)은 하늘색 그대로가 아니라 먼 스카이라인 가까운 겹보다 조금 진한 실루엣 색으로 묻힌다: 아주 먼 구획 → 스카이라인 겹으로 갈수록 옅어진다(뒤가 앞보다 진해지지 않게)
    if (f > 0.002) c.rgb += (skyAt(normalize((uCW * vec4(v.xyz, 0.0)).xyz), 0.0) * (1.0 - uSkyDk.x * 1.15 * smoothstep(250.0, 700.0, fd)) - uFogC) * f;
    #endif
  }
  gl_FragColor = c;
}`,
    });
    this.q = new FullScreenQuad(this.m);
  }
  render(r, write, read) {
    const U = this.U, cam = this.camera;
    U.tS.value = read.texture; U.tD.value = read.depthTexture; U.uPI.value.copy(cam.projectionMatrixInverse); U.uCW.value.copy(cam.matrixWorld);
    U.uFogC.value.copy(this.fog.color); U.uNear.value = this.fog.near; U.uFar.value = this.fog.far;
    const auto = r.autoClear; r.autoClear = false; r.setRenderTarget(this.renderToScreen ? null : write); r.clear(false, true, true); this.q.render(r); r.autoClear = auto;
  }
  dispose() { this.m.dispose(); this.q.dispose(); }
}
