// 깨진 값 지우기(2026-12-13, 예오스: 검은 네모가 보인다).
// 원인: 화면 몇 화소에서 계산이 깨진 값(NaN·무한대)이 나오면 불빛 번짐(bloom)이 흐림을 거치며 그걸 퍼뜨려 검은 네모로 커진다.
// 번짐 바로 앞에서 깨진 화소는 이웃 넷 가운데 멀쩡한 것의 평균으로 바꾸고(없으면 검게), 너무 밝은 값(반딧불처럼 번지는 것)은 눌러 둔다.
// ?nanflag: 깨진 화소를 빨갛게 칠한다(어느 물체에서 나오는지 찾을 때). 어느 물체가 원인인지는 아직 모른다.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

export class SanitizePass extends Pass {
  constructor({ flag = false, max = 64 } = {}) {
    super(); this.needsSwap = true;
    this.U = { tS: { value: null }, uTexel: { value: new THREE.Vector2() }, uFlag: { value: flag ? 1 : 0 }, uMax: { value: max } };
    this.m = new THREE.ShaderMaterial({
      uniforms: this.U, depthTest: false, depthWrite: false, toneMapped: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `
uniform sampler2D tS; uniform vec2 uTexel; uniform float uFlag, uMax; varying vec2 vUv;
bool bad(vec4 c){ return any(isnan(c)) || any(isinf(c)); }
void main() {
  vec4 c = texture2D(tS, vUv);
  if (bad(c)) {
    if (uFlag > 0.5) { gl_FragColor = vec4(1.0, 0.0, 0.0, 1.0); return; }
    vec4 s = vec4(0.0); float n = 0.0;
    for (int i = 0; i < 4; i++) {
      vec2 o = i == 0 ? vec2(1.0, 0.0) : i == 1 ? vec2(-1.0, 0.0) : i == 2 ? vec2(0.0, 1.0) : vec2(0.0, -1.0);
      vec4 t = texture2D(tS, vUv + o * uTexel);
      if (!bad(t)) { s += t; n += 1.0; }
    }
    c = n > 0.0 ? s / n : vec4(0.0, 0.0, 0.0, 1.0);
  }
  gl_FragColor = vec4(clamp(c.rgb, 0.0, uMax), clamp(c.a, 0.0, 1.0));
}`,
    });
    this.q = new FullScreenQuad(this.m);
  }
  render(r, write, read) {
    this.U.tS.value = read.texture; this.U.uTexel.value.set(1 / read.width, 1 / read.height);
    const auto = r.autoClear; r.autoClear = false; // 화면을 다 덮어 그리므로 지우지 않는다(깊이를 남긴다: 픽셀 외곽선이 읽는다)
    r.setRenderTarget(this.renderToScreen ? null : write); this.q.render(r); r.autoClear = auto;
  }
  dispose() { this.m.dispose(); this.q.dispose(); }
}
