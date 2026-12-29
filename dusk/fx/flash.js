// 「플래시」(2026-12-17, 예오스: 플래시 시험). 사진을 찍는 순간에만 켜진다. 걷는 화면은 그대로다.
// 카메라 바로 위에서 터지는 작은 플래시: 가까운 것은 하얗게, 멀어질수록 거리의 제곱으로 어두워진다. 물건의 원래 색은 모르므로 지금 보이는 색에서 짐작한다.
// 비가 오면 렌즈 바로 앞의 빗방울이 빛을 되쏘아 흐린 동그라미로 찍힌다. 세기·닿는 거리·동그라미 수는 Claude가 정했다.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
export class FlashPass extends Pass {
  constructor(camera) {
    super(); this.camera = camera; this.enabled = false; this.on = false; this.rain = 0;
    this.U = { tS: { value: null }, tD: { value: null }, uIP: { value: new THREE.Matrix4() }, uK: { value: 1 }, uRain: { value: 0 }, uSeed: { value: 0 }, uAsp: { value: 1.5 } };
    this.q = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: this.U, depthFunc: THREE.AlwaysDepth, toneMapped: false, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: `
uniform sampler2D tS, tD; uniform mat4 uIP; uniform float uK, uRain, uSeed, uAsp; varying vec2 vUv;
vec3 at(vec2 u) { vec4 v = uIP * vec4(u * 2.0 - 1.0, texture2D(tD, u).r * 2.0 - 1.0, 1.0); return v.xyz / v.w; }
float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031 + uSeed); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  vec4 c = texture2D(tS, vUv); float z = texture2D(tD, vUv).r; gl_FragDepth = z; vec3 f = vec3(0.0);
  if (z < 1.0) {
    vec2 px = 1.0 / vec2(textureSize(tD, 0)); vec3 p = at(vUv), a = at(vUv + vec2(px.x, 0.0)) - p, b = p - at(vUv - vec2(px.x, 0.0)), e = at(vUv + vec2(0.0, px.y)) - p, g = p - at(vUv - vec2(0.0, px.y));
    vec3 dx = abs(a.z) < abs(b.z) ? a : b, dy = abs(e.z) < abs(g.z) ? e : g, n = normalize(cross(dx, dy)); float d = length(p), nv = clamp(dot(n, -p / d), 0.0, 1.0), l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
    vec3 al = mix(vec3(0.32), c.rgb / (l + 0.02) * 0.3, 0.75) * mix(0.55, 1.25, smoothstep(0.004, 0.25, l)); // 원래 색의 짐작
    f = clamp(al, 0.0, 1.1) * vec3(1.0, 0.985, 0.96) * (0.25 + 0.75 * nv) * uK / (0.6 + d * d) * (1.0 - smoothstep(14.0, 26.0, d));
  }
  if (uRain > 0.0) for (int k = 0; k < 3; k++) { // 코앞의 빗방울
    float s = 5.0 + 4.0 * float(k); vec2 u = (vUv - 0.5) * vec2(uAsp, 1.0) * s + float(k) * 7.3, i = floor(u), q = fract(u); float r = h(i + float(k) * 31.0); if (r > 0.34 * uRain) continue;
    vec2 o = vec2(h(i + 3.1), h(i + 8.7)) * 0.5 + 0.25; float R = mix(0.07, 0.24, h(i + 5.5)), m = length(q - o) / R, a = (1.0 - smoothstep(0.86, 1.0, m)) * (0.65 + 0.5 * smoothstep(0.5, 0.95, m)); f += vec3(0.9, 0.95, 1.0) * a * mix(0.02, 0.14, h(i + 1.7)) * (0.1 / R); }
  gl_FragColor = vec4(c.rgb + f, c.a);
}` }));
  }
  render(r, write, read) {
    const U = this.U, d = this.camera; U.tS.value = read.texture; U.tD.value = read.depthTexture; U.uIP.value.copy(d.projectionMatrixInverse); U.uK.value = 26; U.uRain.value = this.rain; U.uAsp.value = read.width / read.height;
    const auto = r.autoClear; r.autoClear = false; r.setRenderTarget(this.renderToScreen ? null : write); r.clear(false, true, true); this.q.render(r); r.autoClear = auto;
  }
  dispose() { this.q.dispose(); }
}
