// 픽셀아트 시험(2026-12-13, 예오스: "픽셀아트의 로망을 못 버렸다. 코드만 짜 주면 내가 보고, 별로면 바로 지운다").
// 주소 ?px=4(한 칸 크기, 화면 px. 3~8 정도)일 때만 켜진다. 다른 파일은 main.js에서 이 패스를 붙이는 두 줄만 바뀐다(지울 때 이 파일과 그 두 줄만 지우면 된다).
// 맨 마지막(필름 LUT 다음)에 화면을 칸으로 나눠
//   1) 칸마다 색 하나(칸 안 네 점의 평균: 한 점만 집으면 걸을 때 더 지글거린다)
//   2) 깊이를 보고 뒤가 멀리 떨어진 칸(앞 물체의 윤곽)을 어둡게(외곽선)
//   3) 채널마다 색 단계를 줄이고 4×4 바이어 디더(칸 좌표 기준)
// 조절: __dusk.pixel.U.uSize / uLevels(채널당 단계) / uDither(0~1) / uOutline(0~1). 주소 ?pxc=단계, ?pxo=외곽선 세기.
// 수치는 전부 Claude가 고른 첫 값.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

export class PixelPass extends Pass {
  constructor(camera, renderer) {
    super(); this.camera = camera; this.renderer = renderer; this.needsSwap = true; this.grab = new DepthGrabPass(camera, this);
    this.U = { tS: { value: null }, tD: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uSize: { value: 4 }, uPR: { value: 1 },
      uLevels: { value: 10 }, uDither: { value: 0.6 }, uOutline: { value: 0.55 }, uNear: { value: 0.1 }, uFar: { value: 1000 } };
    this.m = new THREE.ShaderMaterial({
      uniforms: this.U, depthTest: false, depthWrite: false, toneMapped: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `
uniform sampler2D tS, tD; uniform vec2 uRes; uniform float uSize, uPR, uLevels, uDither, uOutline, uNear, uFar;
float lin(vec2 b, float s){ return texture2D(tD, (b + 0.5) * s / uRes).r; } // DepthGrabPass가 적어 둔 거리(m)
float bayer(vec2 p){ // 4×4, 0~1
  int x = int(mod(p.x, 4.0)), y = int(mod(p.y, 4.0)), i = x + y * 4;
  int m[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
  return (float(m[i]) + 0.5) / 16.0;
}
void main() {
  float s = max(1.0, floor(uSize * uPR + 0.5));
  vec2 b = floor(gl_FragCoord.xy / s);
  vec3 c = vec3(0.0);
  float n = 0.0;
  for (int i = 0; i < 2; i++) for (int j = 0; j < 2; j++) { vec3 t = texture2D(tS, (b + vec2(0.25 + 0.5 * float(i), 0.25 + 0.5 * float(j))) * s / uRes).rgb; if (!any(isnan(t)) && !any(isinf(t))) { c += t; n += 1.0; } } // 깨진 값 하나가 칸 전체를 검게 만들지 않게
  c /= max(n, 1.0);
  if (uOutline > 0.0) { // 이웃 칸이 이 칸보다 확 멀면 이 칸은 앞 물체의 가장자리
    float d = lin(b, s), far = max(max(lin(b + vec2(1, 0), s), lin(b - vec2(1, 0), s)), max(lin(b + vec2(0, 1), s), lin(b - vec2(0, 1), s)));
    if (far - d > 0.12 * d + 0.4) c *= 1.0 - uOutline;
  }
  float L = max(2.0, uLevels) - 1.0, t = mix(0.5, bayer(b), uDither);
  c = floor(clamp(c, 0.0, 1.0) * L + t) / L;
  gl_FragColor = vec4(c, 1.0);
}`,
    });
    this.q = new FullScreenQuad(this.m);
  }
  render(r, write, read) {
    const U = this.U;
    U.tS.value = read.texture; U.tD.value = this.grab.rt.texture; U.uRes.value.set(read.width, read.height); U.uPR.value = r.getPixelRatio();
    U.uNear.value = this.camera.near; U.uFar.value = this.camera.far;
    const auto = r.autoClear; r.autoClear = false; r.setRenderTarget(this.renderToScreen ? null : write); this.q.render(r); r.autoClear = auto;
  }
  dispose() { this.m.dispose(); this.q.dispose(); }
}

/** 안개 패스 바로 뒤에 붙여 그때의 깊이를 거리(m)로 따로 적어 둔다(뒤 패스들이 같은 버퍼를 지우며 깊이가 사라져서). 픽셀이 꺼져 있으면 아무것도 안 한다. */
export class DepthGrabPass extends Pass {
  constructor(camera, pixel) {
    super(); this.camera = camera; this.pixel = pixel; this.needsSwap = false;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, format: THREE.RedFormat, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.U = { tD: { value: null }, uNear: { value: 0.1 }, uFar: { value: 1000 } };
    this.q = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: this.U, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'uniform sampler2D tD; uniform float uNear, uFar; varying vec2 vUv; void main() { float z = texture2D(tD, vUv).r; gl_FragColor = vec4(uNear * uFar / (uFar - z * (uFar - uNear)), 0.0, 0.0, 1.0); }' }));
  }
  render(r, write, read) {
    if (!this.pixel.enabled || !read.depthTexture) return;
    if (this.rt.width !== read.width || this.rt.height !== read.height) this.rt.setSize(read.width, read.height);
    this.U.tD.value = read.depthTexture; this.U.uNear.value = this.camera.near; this.U.uFar.value = this.camera.far;
    const prev = r.getRenderTarget(); r.setRenderTarget(this.rt); this.q.render(r); r.setRenderTarget(prev);
  }
  dispose() { this.rt.dispose(); this.q.material.dispose(); this.q.dispose(); }
}
