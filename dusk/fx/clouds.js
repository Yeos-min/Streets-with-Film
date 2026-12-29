// 입체 구름(2026-12-24). 하늘은 땅에서 보면 방향만의 그림이라, 구름을 반구 그림 한 장에 조금씩(한 프레임에 1/64) 그려 두고 하늘 셰이더가 읽는다. 다 그리면 앞 장에서 새 장으로 천천히 넘어간다.
// 그림의 네 값: 햇빛을 받은 정도, 하늘빛을 받은 정도, 가린 정도, 구름까지 오며 안 흐려진 정도. 색은 하늘(sky.js)이 그때의 해와 하늘로 칠한다.
// 종류는 숫자로 이어진다(weather.js air): 밑면 높이·윗면 높이(km), 덮은 몫, 층구름다움(sheet 0 뭉게구름 ~ 1 온통 낀 구름), 새털구름(cirrus).
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const V = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const NOISE = `precision highp float; varying vec2 vUv; uniform float uZ;
vec3 h3(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float worley(vec3 p, float n){ p *= n; vec3 i = floor(p), f = fract(p); float d = 9.0; for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { vec3 o = vec3(x, y, z), q = o + h3(mod(i + o, n) + n * 7.0) - f; d = min(d, dot(q, q)); } return 1.0 - clamp(sqrt(d), 0.0, 1.0); }
float grad(vec3 i, vec3 f, float n, vec3 o){ vec3 g = h3(mod(i + o, n) + 3.7) * 2.0 - 1.0; return dot(normalize(g), f - o); }
float perlin(vec3 p, float n){ p *= n; vec3 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(mix(grad(i, f, n, vec3(0,0,0)), grad(i, f, n, vec3(1,0,0)), u.x), mix(grad(i, f, n, vec3(0,1,0)), grad(i, f, n, vec3(1,1,0)), u.x), u.y), mix(mix(grad(i, f, n, vec3(0,0,1)), grad(i, f, n, vec3(1,0,1)), u.x), mix(grad(i, f, n, vec3(0,1,1)), grad(i, f, n, vec3(1,1,1)), u.x), u.y), u.z); }
void main(){ vec3 p = vec3(vUv, uZ); float w = worley(p, 4.0) * 0.625 + worley(p, 8.0) * 0.25 + worley(p, 16.0) * 0.125, pf = 0.0, a = 0.5, n = 4.0; for (int i = 0; i < 4; i++) { pf += a * perlin(p, n); a *= 0.5; n *= 2.0; }
  float pw = clamp(pf * 0.75 + 0.5, 0.0, 1.0); pw = mix(pw, 1.0, 0.0); float base = clamp((pw - (w - 1.0)) / (2.0 - w), 0.0, 1.0); // 펄린에 워리를 섞어 몽글한 덩어리
  float d = worley(p, 6.0) * 0.55 + worley(p, 12.0) * 0.3 + worley(p, 24.0) * 0.15; gl_FragColor = vec4(base, d, pw, w); }`;
const MARCH = `precision highp float; precision highp sampler3D; varying vec2 vUv; uniform sampler3D tN; uniform vec3 uSun; uniform vec4 uC; uniform float uSheet, uCirrus, uHaze, uDrift, uRain;
// uC = 밑면, 윗면(km), 덮은 몫, 씨앗
float dens(vec3 p, float hf, float lod){ // lod: 0 다 봄 ~ 1 잔 결 없이. 먼 구름은 한 칸이 그림의 한 점보다 작아 하얀 부스러기로 부서져 보였다(2026-12-24): 멀수록 잔 결을 평균값으로
  vec3 w = vec3(uDrift, 0.0, uDrift * 0.35); vec3 q = p + w; float big = texture(tN, vec3(q.xz / 17.0, uC.w * 0.13).xzy).b, cv = clamp(uC.z + (big - 0.5) * 1.9 * uC.z * (1.0 - uC.z) * 2.0, 0.0, 1.0);
  float s = texture(tN, q / vec3(4.6, 3.4, 4.6)).r, tall = 0.45 + 0.55 * texture(tN, vec3(q.xz / 6.3, 0.37).xzy).b;
  float cu = smoothstep(0.0, 0.07, hf) * (1.0 - smoothstep(tall * 0.35, tall, hf)), sh = smoothstep(0.0, 0.18, hf) * (1.0 - smoothstep(0.6, 1.0, hf)), g = mix(cu, sh, uSheet), th = 1.0 - cv * mix(0.72, 1.02, uSheet), d = clamp((s * g - th * 0.86) / max(0.05, 1.0 - th * 0.86), 0.0, 1.0);
  if (d <= 0.0 || lod > 1.5) return d; float e = mix(texture(tN, q / 0.95 + vec3(0.0, uDrift * 0.2, 0.0)).g, 0.42, lod); return clamp(d - (1.0 - e) * 0.42 * (1.0 - d) * mix(1.0, 0.45, uSheet), 0.0, 1.0);
}
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float hg(float c, float g){ return (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5); }
float up(float sy, float h){ return -6360.0 * sy + sqrt(6360.0 * 6360.0 * sy * sy + 12720.0 * h); }
void main(){
  vec2 c = (vUv - 0.5) / (0.5 * 0.985); float r = min(1.0, length(c)), el = (1.0 - r) * (1.0 - r) * 1.57079633, sy = sin(el); vec3 d = vec3(c / max(length(c), 1e-5) * cos(el), sy).xzy;
  float a0 = up(sy, uC.x), a1 = min(up(sy, uC.y), a0 + 26.0), T = 1.0, S = 0.0, A = 0.0, dist = 0.0, ws = 0.0; const int N = 44; float ds = (a1 - a0) / float(N), t = a0 + ds * hash(gl_FragCoord.xy), nu = dot(d, uSun), EXT = mix(26.0, 9.0, uSheet);
  float ph = min(2.2, mix(hg(nu, 0.72), hg(nu, -0.18), 0.45)); vec3 sd = normalize(vec3(uSun.x, max(uSun.y, 0.04), uSun.z));
  if (uC.z > 0.005 && a0 < 160.0) for (int i = 0; i < N; i++, t += ds) {
    vec3 p = d * t; float h = p.y + dot(p.xz, p.xz) / 12720.0, hf = (h - uC.x) / (uC.y - uC.x); vec3 q = vec3(p.x, h, p.z); float fr = smoothstep(9.0, 26.0, t), k = dens(q, hf, fr); k = mix(k, smoothstep(0.0, 0.5, k) * 0.35, smoothstep(26.0, 70.0, t)); if (k < 0.004) continue;
    float od = 0.0, st = 0.05; for (int j = 0; j < 5; j++) { vec3 l = q + sd * st; od += dens(l, (l.y - uC.x) / (uC.y - uC.x), 2.0) * st * 0.9; st *= 1.9; } od *= EXT;
    float sun = exp(-od) * (0.35 + 0.65 * ph) + 0.42 * exp(-od * 0.35) * (0.7 + 0.3 * ph) + 0.2 * exp(-od * 0.1); // 여러 번 흩은 빛의 어림: 두꺼워도 조금은 샌다
    float amb = 0.42 + 0.58 * clamp(hf, 0.0, 1.0); if (uSheet > 0.01) { vec3 g = vec3((q.xz + uDrift) / 11.0, 0.3).xzy; float lump = texture(tN, g).b * 0.5 + texture(tN, g * vec3(2.7, 1.0, 2.7) + 0.4).b * 0.32 + texture(tN, g * vec3(7.1, 1.0, 7.1) + 0.7).b * 0.18; amb = mix(amb, mix(0.4 + 1.15 * smoothstep(0.38, 0.62, lump), 0.62 + 0.62 * smoothstep(0.38, 0.62, lump), uRain), uSheet); } /* 온통 낀 구름: 얇은 데는 밝고 두꺼운 데는 어둡다 */ float e = exp(-k * EXT * ds), w = T * (1.0 - e); S += w * sun; A += w * amb; dist += w * t; ws += w; T *= e; if (T < 0.01) break;
  }
  if (ws > 0.0) dist /= ws; float al = 1.0 - T; if (al > 0.97) al = 1.0; al *= mix(1.0, smoothstep(0.4, 0.95, al), 1.0 - smoothstep(0.03, 0.14, sy)); T = 1.0 - al; // 지평선 가까이(8도 밑)에서는 얇은 조각을 지운다(2026-12-26: 그림 한두 점짜리 조각이 밝은 실선으로 늘어섰다)
  // 새털구름: 9km 위의 얇은 결
  if (uCirrus > 0.01) { float tc = up(sy, 9.0); vec3 p = d * tc; vec2 q = (p.xz + uDrift * 2.5) / 34.0; q = mat2(0.86, -0.5, 0.5, 0.86) * q; vec2 wv = vec2(texture(tN, vec3(q * 0.5, 0.2)).b, texture(tN, vec3(q * 0.5, 0.7)).b) - 0.5; float f = texture(tN, vec3(q.x * 0.55 + wv.x * 0.5, q.y * 4.2 + wv.y * 1.6, 0.45)).b * 0.6 + texture(tN, vec3(q.x * 2.1 + wv.y, q.y * 9.0, 0.1)).b * 0.4, m = texture(tN, vec3(q * 0.33 + 0.3, 0.55)).b;
    float ca = smoothstep(0.45, 0.85, f + (m - 0.5) * 1.1) * uCirrus * 0.55 * smoothstep(0.02, 0.12, sy), w = T * ca; S += w * (0.45 + 0.5 * min(ph, 2.0)); A += w * 0.7; dist = mix(dist, tc * 0.25, w / max(1e-4, ws + w)); al = 1.0 - T * (1.0 - ca); ws += w; }
  float n = max(1e-4, ws), hz = exp(-uHaze * min(dist, 1.2 / max(sy, 0.02) * (1.0 - exp(-uC.x / 1.2)))); gl_FragColor = vec4(clamp(S / n / 1.6, 0.0, 1.0), clamp(A / n / 1.6, 0.0, 1.0), al, hz);
}`;

export class CloudMap {
  constructor(renderer, { size = 1024, tiles = 8 } = {}) {
    this.r = renderer; this.n = size; this.k = tiles; const rt = () => { const t = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); return t; }; this.rt = [rt(), rt(), rt()]; this.i = 0; this.t = 1; this.tile = 0; this.live = false;
    const N = 64, v = this.vol = new THREE.WebGL3DRenderTarget(N, N, N, { depthBuffer: false }); Object.assign(v.texture, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, wrapR: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat });
    const m = new THREE.ShaderMaterial({ uniforms: { uZ: { value: 0 } }, vertexShader: V, fragmentShader: NOISE, depthTest: false, depthWrite: false, toneMapped: false }), q = new FullScreenQuad(m); this.hold(() => { for (let z = 0; z < N; z++) { m.uniforms.uZ.value = (z + 0.5) / N; renderer.setRenderTarget(v, z); q.render(renderer); } }); m.dispose();
    this.m = new THREE.ShaderMaterial({ uniforms: { tN: { value: v.texture }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uC: { value: new THREE.Vector4(1.2, 2, 0.3, 1) }, uSheet: { value: 0 }, uCirrus: { value: 0 }, uHaze: { value: 0.35 }, uDrift: { value: 0 }, uRain: { value: 0 } }, vertexShader: V, fragmentShader: MARCH, depthTest: false, depthWrite: false, toneMapped: false }); this.q = new FullScreenQuad(this.m);
  }
  hold(f) { const r = this.r, t = r.getRenderTarget(), a = r.autoClear, s = r.shadowMap.autoUpdate; r.autoClear = false; f(); r.autoClear = a; r.shadowMap.autoUpdate = s; r.setRenderTarget(t); }
  get a() { return this.rt[this.i].texture; } get b() { return this.rt[(this.i + 1) % 3].texture; }
  set(sun, a, drift) { const U = this.m.uniforms; U.uSun.value.copy(sun); U.uC.value.set(a.base ?? 1.2, a.top ?? 2, a.cover, 1); U.uSheet.value = a.sheet ?? 0; U.uCirrus.value = a.cirrus ?? 0; U.uHaze.value = a.haze; U.uDrift.value = drift * 0.012; U.uRain.value = a.rain || 0; } // 바람 12m/s
  /** 지금 하늘을 바란다. snap이면 바로 다 그린다 */
  want(sun, a, drift, snap) { this.w = [sun, a, drift]; if (snap || !this.live) { this.live = true; this.set(sun, a, drift); this.hold(() => { for (const k of [0, 1]) { const t = this.rt[(this.i + k) % 3]; t.scissorTest = false; this.r.setRenderTarget(t); this.q.render(this.r); } }); this.tile = 0; this.t = 1; } }
  /** 한 프레임에 조각 하나 */
  step() {
    if (!this.live) return; const n = this.k * this.k, t = this.rt[(this.i + 2) % 3], c = this.n / this.k; if (!this.tile) this.set(...this.w); const x = (this.tile % this.k) * c, y = Math.floor(this.tile / this.k) * c;
    this.hold(() => { t.scissorTest = true; t.scissor.set(x, y, c, c); this.r.setRenderTarget(t); this.q.render(this.r); t.scissorTest = false; });
    this.tile++; this.t = Math.min(1, this.tile / n + 1 / n); if (this.tile >= n) { this.tile = 0; this.i = (this.i + 1) % 3; this.t = 0; }
  }
}
