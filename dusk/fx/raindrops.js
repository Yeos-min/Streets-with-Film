// 굴절 빗방울(2026-12-11, 예오스: https://unseen.co/labs/webgl-rain/ 느낌으로 비를 진하게).
// 참고한 것은 원리뿐이다(코드는 가져오지 않았다): 빗방울이 뒤의 장면을 비틀어 보여 주면, 불빛이 없는 데서도 유리 줄처럼 빗줄기가 보인다.
// - 장면 다음, 우산 앞에 그린다. 우산이 켜져 있으면 화면 복사를 우산 단계와 합친다(main.js applyMerge: 우산 단계가 옮겨 적은 그림판에 빗방울을 그린다).
// - 혼자 그릴 때는 우산 단계(umbrella.js)처럼 장면의 색과 깊이를 그대로 옮겨 적고 그 위에 빗방울을 그린다(뒤 단계의 조리개가 깊이를 그대로 읽게).
// - 빗방울 하나는 떨어지는 방향으로 늘인 가는 띠(셔터에 찍힌 자국)다. 띠의 가로 단면을 원기둥으로 보고, 그 기울기만큼 옆의 장면을 가져와 보여 준다.
// - 멀어서 한 픽셀보다 가늘어지면 폭은 한 픽셀 반으로 두고 그만큼 옅게 한다(멀리서 반짝이거나 끊기지 않게).
// - 불빛 앞에서 밝게 빛나는 빗줄기는 그대로 rain.js가 그린다. 둘이 겹쳐 보인다.
// 길이는 셔터 1/50초쯤에 찍힌 빗줄기(초속 7.5m × 0.02초 ≈ 15cm). 코앞의 빗방울은 화면을 가르는 긴 선이 되므로 뺀다(예오스: 선이 그어지는 느낌이 거슬린다, 2026-12-11).
// 개수, 길이, 폭, 굴절 세기, 밝기는 Claude가 정했다(예오스 결정 아님).
import * as THREE from 'three';
import { COVER, COVER_GLSL } from './cover.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const VS = `
attribute vec4 aSeed;
uniform float uTime, uLen, uWid, uPxK;
uniform vec3 uBox, uCam, uFall;
varying vec2 vQ; varying float vA;
${COVER_GLSL}
void main() {
  vec3 fall = uFall * (0.85 + 0.3 * aSeed.w);
  vec3 p = aSeed.xyz * uBox + fall * uTime;
  p = mod(p - uCam + uBox * 0.5, uBox) + uCam - uBox * 0.5;
  p.y = mod(p.y - uGy, uBox.y) - 0.3 + uGy; // 내가 선 땅에서(rain.js와 같다)
  vec3 dir = normalize(fall), toCam = cameraPosition - p; float dist = length(toCam);
  vec3 side = normalize(cross(dir, toCam / dist));
  float px = uWid * uPxK / dist, wid = uWid * max(1.0, 1.5 / px);           // 화면에서 1.5픽셀보다 가늘면 넓히고
  vec3 d = abs(p - uCam) / (uBox * 0.5);
  vA = min(1.0, px / 1.5) * (1.0 - smoothstep(0.65, 1.0, max(d.x, d.z))) * smoothstep(1.5, 4.0, dist); // 그만큼 옅게, 상자 끝과 코앞(1.5~4m에서 서서히)은 빼고
  vA *= 1.0 - covered(vec2(p.x, -p.z), p.y);
  vQ = vec2(position.x * 2.0, position.y);
  vec3 w = p - dir * uLen * (0.7 + 0.6 * aSeed.w) * position.y + side * wid * position.x;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;
const FS = `
uniform sampler2D tScene; uniform vec2 uRes; uniform float uRefr, uBase, uAlpha; uniform vec3 uTint;
varying vec2 vQ; varying float vA;
void main() {
  float m = 1.0 - vQ.x * vQ.x; if (m <= 0.0) discard;
  float ends = smoothstep(0.0, 0.18, vQ.y) * (1.0 - smoothstep(0.55, 1.0, vQ.y)); // 아래(머리)가 진하고 위로 갈수록 옅다
  vec2 suv = gl_FragCoord.xy / uRes;
  vec3 bg = texture2D(tScene, suv + vec2(-vQ.x * uRefr * uRes.y / uRes.x, uRefr * 0.35 * m)).rgb; // 원기둥 단면: 가장자리일수록 옆의 장면을 크게 끌어온다
  vec3 c = bg * (1.0 + 0.35 * m) + uTint * uBase;
  gl_FragColor = vec4(c, m * ends * vA * uAlpha);
}`;

export class RainDropPass extends Pass {
  /** n: 빗방울 수 */
  constructor({ camera, n = 6000, seed = 29 }) {
    super(); this.camera = camera; this.time = 0; this.needsSwap = true;
    let s = seed >>> 0; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    const base = new THREE.PlaneGeometry(1, 1); base.translate(0, 0.5, 0);
    const g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.setAttribute('position', base.attributes.position); g.instanceCount = n; this.g = g; this.n = n;
    const a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = rnd();
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(a, 4));
    this.U = {
      uTime: { value: 0 }, uBox: { value: new THREE.Vector3(22, 12, 22) }, uCam: { value: new THREE.Vector3() }, uFall: { value: new THREE.Vector3(0.5, -7.5, 0.25) }, // rain.js와 같은 비
      uLen: { value: 0.15 }, uWid: { value: 0.007 }, uPxK: { value: 600 },
      tScene: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uRefr: { value: 0.035 }, uBase: { value: 0.10 }, uAlpha: { value: 1 }, uTint: { value: new THREE.Color('#9fb2dc') },
    };
    Object.assign(this.U, COVER);
    const mat = new THREE.ShaderMaterial({ uniforms: this.U, vertexShader: VS, fragmentShader: FS, transparent: true, depthTest: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }); // 판의 앞뒤가 보는 방향에 따라 바뀐다
    const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false;
    this.scene = new THREE.Scene(); this.scene.add(mesh);
    this.mCopy = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'uniform sampler2D tS, tD; varying vec2 vUv; void main() { gl_FragColor = texture2D(tS, vUv); gl_FragDepth = texture2D(tD, vUv).r; }', uniforms: { tS: { value: null }, tD: { value: null } }, depthFunc: THREE.AlwaysDepth, toneMapped: false });
    this.q = new FullScreenQuad(this.mCopy);
  }
  setSize(w, h) { this.U.uRes.value.set(w, h); }
  /** 「날씨」 비 세기 0~1: 빗방울 수를 그만큼만 그린다(씨앗이 고르게 흩어져 있어 앞쪽 일부만 그려도 고르다) */
  setAmount(w) { this.g.instanceCount = Math.round(this.n * w); }
  /** 지금 잡혀 있는 그림판(장면 색과 깊이가 이미 옮겨진 것)에 빗방울만 그린다. read는 굴절에 쓸 원래 장면. */
  draw(r, read) {
    const U = this.U, cam = this.camera, auto = r.autoClear; r.autoClear = false;
    U.uTime.value = this.time; U.uCam.value.copy(cam.position); U.uPxK.value = U.uRes.value.y / (2 * Math.tan((cam.fov * Math.PI) / 360)); U.tScene.value = read.texture;
    r.render(this.scene, cam); r.autoClear = auto;
  }
  render(r, write, read) {
    const auto = r.autoClear; r.autoClear = false;
    this.mCopy.uniforms.tS.value = read.texture; this.mCopy.uniforms.tD.value = read.depthTexture;
    r.setRenderTarget(this.renderToScreen ? null : write); r.clear(false, true, true); this.q.render(r); r.autoClear = auto;
    this.draw(r, read);
  }
  dispose() { this.q.dispose(); }
}
