// 「간접광」 화면 공간 간접광과 가림(2026-12-23, 예오스: high에 글로벌 일루미네이션을 넣을 수 있나). 화질 high에서만. claude.ai의 Claude
// 끝없는 도시라 빛을 미리 구울 수 없어서, 방금 그린 화면(색·깊이)만 보고 계산한다: 점마다 둘레 몇 m를 훑어 ① 막힌 만큼 하늘빛을 줄이고(구석·처마 밑·차 밑)
//   ② 막고 있는 면의 색을 되비침으로 더한다(가게 불빛·간판이 옆 벽과 바닥에, 볕 든 바닥이 벽에). 막힌 각은 32칸 비트로 센다(Therrien·Levesque·Gilet 2023, Screen Space Indirect Lighting with Visibility Bitmask의 생각을 새로 짠 것).
// 순서: 반 크기 법선·거리 → 되비침(점마다 다른 방향) → 앞 프레임과 섞기 → 번지게 하기(거리·법선이 다른 곳은 안 섞는다) → 화면에 더하기.
// 못 하는 것: 화면 밖에 있는 빛과 벽은 모른다(고개를 돌리면 조금 달라진다). 반지름·세기·섞는 몫은 Claude가 정했다.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const U = v => ({ value: v });
const mat = (fs, uniforms, defines = {}) => new THREE.ShaderMaterial({ uniforms, defines, vertexShader: VS, fragmentShader: fs, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending });
const VIEW = `uniform vec4 uP; vec3 vpos(vec2 uv, float z) { return vec3((uv * 2.0 - 1.0 - uP.zw) * uP.xy * z, -z); }`; // z: 카메라에서 앞으로 잰 거리(양수)
export class GiPass extends Pass {
  constructor({ camera, fog, amb }) {
    super(); this.camera = camera; this.fog = fog; this.needsSwap = true; this.strength = 1; this.ao = 1; this.fresh = true; this.n = 0; this.pv = new THREE.Matrix4(); this.scale = 0.5;
    const rt = (o = {}) => new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o }), near = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
    this.nz = [rt({ ...near, type: THREE.FloatType }), rt({ ...near, type: THREE.FloatType })]; this.col = rt({ minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true }); this.raw = rt(near); this.hist = [rt(), rt()]; this.bl = [rt(near), rt(near)];
    const P = this.P = U(new THREE.Vector4());
    this.mNZ = mat(`uniform sampler2D tD; uniform vec2 uT, uF; uniform vec2 uNF; varying vec2 vUv; ${VIEW}
// 넷 가운데 가장 먼 것: 한 화소만 한 난간 살·창살은 여기 안 담긴다(2026-12-29: 반 크기로 하나만 찍으면 살에 맞는 데와 빗나가는 데가 번갈아 와서, 난간 뒤의 벽에 까만 물결이 졌다)
float lz(vec2 uv) { float d = max(max(texture2D(tD, uv + vec2(-0.5, -0.5) * uF).r, texture2D(tD, uv + vec2(0.5, -0.5) * uF).r), max(texture2D(tD, uv + vec2(-0.5, 0.5) * uF).r, texture2D(tD, uv + vec2(0.5, 0.5) * uF).r)); return uNF.x * uNF.y / max(uNF.y - d * (uNF.y - uNF.x), 1e-5); }
void main() { float z = lz(vUv); vec3 p = vpos(vUv, z); if (z > uNF.y * 0.98) { gl_FragColor = vec4(0.0, 0.0, 1.0, 1e4); return; }
  float l = lz(vUv - vec2(uT.x, 0.0)), r = lz(vUv + vec2(uT.x, 0.0)), b = lz(vUv - vec2(0.0, uT.y)), t = lz(vUv + vec2(0.0, uT.y));
  vec3 dx = abs(l - z) < abs(r - z) ? p - vpos(vUv - vec2(uT.x, 0.0), l) : vpos(vUv + vec2(uT.x, 0.0), r) - p, dy = abs(b - z) < abs(t - z) ? p - vpos(vUv - vec2(0.0, uT.y), b) : vpos(vUv + vec2(0.0, uT.y), t) - p;
  gl_FragColor = vec4(normalize(cross(dx, dy)), z); }`, { tD: U(null), uT: U(new THREE.Vector2()), uF: U(new THREE.Vector2()), uNF: U(new THREE.Vector2()), uP: P });
    this.mCol = mat(`uniform sampler2D tS; varying vec2 vUv; void main() { vec3 c = max(texture2D(tS, vUv).rgb, 0.0); float m = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * min(1.0, 5.0 / max(m, 1e-4)), 1.0); }`, { tS: U(null) }); // 아주 밝은 점은 눌러서 반짝임을 막는다
    this.mGI = mat(`uniform sampler2D tNZ, tC; uniform vec2 uR; uniform float uSeed, uRad, uPx; varying vec2 vUv; ${VIEW}
const float PI = 3.14159265, HP = 1.57079633;
float ac(float x) { float a = abs(x), r = (-0.156583 * a + HP) * sqrt(max(1.0 - a, 0.0)); return x >= 0.0 ? r : PI - r; }
float cnt(uint v) { v = v - ((v >> 1u) & 0x55555555u); v = (v & 0x33333333u) + ((v >> 2u) & 0x33333333u); return float((((v + (v >> 4u)) & 0x0F0F0F0Fu) * 0x01010101u) >> 24u); }
uint sect(float a, float b) { uint s = uint(clamp(floor(a * 32.0 + 0.5), 0.0, 32.0)), n = uint(clamp(floor((b - a) * 32.0 + 0.5), 0.0, 32.0)); if (n == 0u || s > 31u) return 0u; return (n >= 32u ? 0xFFFFFFFFu : ((1u << n) - 1u)) << s; }
void main() {
  vec4 g = texture2D(tNZ, vUv); if (g.w > 900.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  vec3 P = vpos(vUv, g.w), N = g.xyz, V = normalize(-P); P += N * (0.004 + 0.0015 * g.w);
  vec2 px = gl_FragCoord.xy; float n0 = fract(52.9829189 * fract(dot(px + 5.588238 * uSeed, vec2(0.06711056, 0.00583715)))), n1 = fract(n0 * 7.13 + 0.61803399 * uSeed + fract(dot(px, vec2(0.7548, 0.5698))));
  float rpx = min(uRad / g.w * uPx, 0.42), vis = 0.0; vec3 L = vec3(0.0);
  for (int s = 0; s < SLICES; s++) {
    float ph = (float(s) + n0) * PI / float(SLICES); vec2 om = vec2(cos(ph), sin(ph)); vec3 D = vec3(om, 0.0), oD = D - dot(D, V) * V, A = normalize(cross(D, V)), pN = N - A * dot(N, A); float pl = length(pN), sg = sign(dot(oD, pN)), n = sg * ac(clamp(dot(pN, V) / max(pl, 1e-4), -1.0, 1.0)); uint occ = 0u;
    for (int d = 0; d < 2; d++) { float sd = d == 0 ? 1.0 : -1.0;
      for (int i = 0; i < STEPS; i++) { float t = (float(i) + n1) / float(STEPS); t = t * t + 1.5 / (rpx * uR.y + 1.0) * 0.5; vec2 uv = vUv + om * sd * t * rpx * vec2(uR.y / uR.x, 1.0); if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) break;
        vec4 h = texture2D(tNZ, uv); if (h.w > 900.0) continue; vec3 q = vpos(uv, h.w) - P; float l = length(q); vec3 dq = q / max(l, 1e-4); float fade = 1.0 - smoothstep(0.6, 1.0, l / (uRad * 1.6)); if (fade <= 0.0) continue;
        float th = 0.25 + 0.05 * h.w; vec2 fb = vec2(ac(clamp(dot(dq, V), -1.0, 1.0)), ac(clamp(dot(normalize(q - V * th), V), -1.0, 1.0))); // 두께: 얇은 기둥 뒤로는 빛이 지나간다
        fb = clamp((sd * fb - n + HP) / PI, 0.0, 1.0); fb = fb.x > fb.y ? fb.yx : fb; uint b = sect(fb.x, fb.y), nw = b & ~occ;
        if (nw != 0u) { float w = cnt(nw) / 32.0; L += textureLod(tC, uv, clamp(log2(t * rpx * uR.y * 0.35 + 1.0), 0.0, 5.0)).rgb * w * max(dot(N, dq), 0.0) * smoothstep(-0.15, 0.35, dot(h.xyz, -dq)) * fade; }
        if (fade > n1) occ |= b; } }
    vis += 1.0 - cnt(occ) / 32.0; }
  gl_FragColor = vec4(L * PI / float(SLICES), vis / float(SLICES)); }`, { tNZ: U(null), tC: U(null), uR: U(new THREE.Vector2()), uSeed: U(0), uRad: U(6), uPx: U(1), uP: P }, { SLICES: 2, STEPS: 7 });
    this.mT = mat(`uniform sampler2D tR, tH, tNZ, tPZ; uniform mat4 uRe; uniform float uK; uniform vec2 uT; varying vec2 vUv; ${VIEW}
void main() { vec4 c = texture2D(tR, vUv); float z = texture2D(tNZ, vUv).w; if (uK <= 0.0 || z > 900.0) { gl_FragColor = c; return; } vec4 q = uRe * vec4(vpos(vUv, z), 1.0); vec2 uv = q.xy / q.w * 0.5 + 0.5; float pz = texture2D(tPZ, uv).w, k = uK; if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0 || abs(pz - q.w) > 0.06 * q.w + 0.05) k = 0.0;
  vec4 a = c, b = c; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec4 s = texture2D(tR, vUv + vec2(float(x), float(y)) * uT * 1.5); a = min(a, s); b = max(b, s); } vec4 h = clamp(texture2D(tH, uv), a - 0.15 * (b - a) - 0.01, b + 0.15 * (b - a) + 0.01);
  gl_FragColor = mix(c, h, k); }`, { tR: U(null), tH: U(null), tNZ: U(null), tPZ: U(null), uRe: U(new THREE.Matrix4()), uK: U(0), uT: U(new THREE.Vector2()), uP: P });
    this.mB = mat(`uniform sampler2D tS, tNZ; uniform vec2 uT; uniform float uStep; varying vec2 vUv;
void main() { vec4 g = texture2D(tNZ, vUv), s = vec4(0.0); float w = 0.0; for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { vec2 o = vec2(float(x), float(y)), uv = vUv + o * uT * uStep; vec4 h = texture2D(tNZ, uv); float k = exp(-dot(o, o) * 0.22) * exp(-abs(h.w - g.w) / (0.02 * g.w + 0.03)) * pow(max(dot(h.xyz, g.xyz), 0.0), 8.0) + 1e-5; s += texture2D(tS, uv) * k; w += k; } gl_FragColor = s / w; }`, { tS: U(null), tNZ: U(null), uT: U(new THREE.Vector2()), uStep: U(1) });
    this.mOut = mat(`uniform sampler2D tS, tD, tG, tNZ; uniform vec2 uT, uNF; uniform vec3 uAmb; uniform float uGI, uAO, uNear, uFar, uDbg; varying vec2 vUv;
void main() { vec4 c = texture2D(tS, vUv); float d = texture2D(tD, vUv).r; gl_FragDepth = d; gl_FragColor = c; if (d >= 1.0) return; float z = uNF.x * uNF.y / max(uNF.y - d * (uNF.y - uNF.x), 1e-5);
  vec4 g = vec4(0.0); float w = 0.0; vec2 q = vUv / uT - 0.5, f = fract(q), b = (floor(q) + 0.5) * uT; for (int i = 0; i < 4; i++) { vec2 o = vec2(float(i & 1), float(i >> 1)), uv = b + o * uT; float k = (o.x > 0.5 ? f.x : 1.0 - f.x) * (o.y > 0.5 ? f.y : 1.0 - f.y) * exp(-abs(texture2D(tNZ, uv).w - z) / (0.015 * z + 0.02)) + 1e-4; g += texture2D(tG, uv) * k; w += k; } g /= w;
  float fog = max(1.0 - (uNear < 100.0 ? exp(-max(0.0, z - uNear) / 255.0) : exp(-max(0.0, z) / uNear)), smoothstep(uFar - 140.0, uFar, z)), near = (1.0 - fog) * (1.0 - smoothstep(90.0, 160.0, z)), m = max(c.r, max(c.g, c.b)), aL = dot(uAmb, vec3(0.3, 0.59, 0.11));
  float lit = smoothstep(0.55 * aL, 1.4 * aL + 0.03, m), glow = 1.0 - smoothstep(0.55, 1.1, m); // 볕이나 등불을 바로 받는 면은 가림을 덜 받고, 스스로 빛나는 면은 그대로 둔다
  vec3 alb = c.rgb / max(m / 0.62, aL * 0.9 + 0.01); float ao = mix(1.0, pow(g.a, 1.25), uAO * near * glow * (1.0 - 0.55 * lit)); // 바닥 색은 따로 안 그리므로 화면 색에서 어림한다
  gl_FragColor.rgb = c.rgb * ao + alb * g.rgb * uGI * near * glow; if (uDbg > 1.5) gl_FragColor.rgb = vec3(g.a); else if (uDbg > 0.5) gl_FragColor.rgb = g.rgb; }`, { tS: U(null), tD: U(null), tG: U(null), tNZ: U(null), uT: U(new THREE.Vector2()), uNF: U(new THREE.Vector2()), uAmb: U(amb), uGI: U(1), uAO: U(1), uNear: U(30), uFar: U(720), uDbg: U(0) });
    this.mOut.depthTest = true; this.mOut.depthWrite = true; this.mOut.depthFunc = THREE.AlwaysDepth; this.q = new FullScreenQuad(this.mNZ);
  }
  setSize(w, h) { const sc = Math.min(this.scale, 600 / h), a = Math.max(8, Math.round(w * sc)), b = Math.max(8, Math.round(h * sc)); /* 세로 600줄까지만: 4K 화면에서도 계산하는 점 수가 같다 */ this.w = a; this.h = b; for (const r of [...this.nz, this.col, this.raw, ...this.hist, ...this.bl]) r.setSize(a, b); this.fresh = true; }
  go(r, m, to) { this.q.material = m; r.setRenderTarget(to); this.q.render(r); }
  render(r, write, read) {
    const cam = this.camera, e = cam.projectionMatrix.elements, T = new THREE.Vector2(1 / this.w, 1 / this.h), auto = r.autoClear; r.autoClear = false; this.P.value.set(1 / e[0], 1 / e[5], -e[8], -e[9]); cam.updateMatrixWorld();
    const [nz, pz] = this.nz, vp = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); let U = this.mNZ.uniforms; U.tD.value = read.depthTexture; U.uT.value.copy(T); U.uF.value.set(1 / read.width, 1 / read.height); U.uNF.value.set(cam.near, cam.far); this.go(r, this.mNZ, nz);
    this.mCol.uniforms.tS.value = read.texture; this.go(r, this.mCol, this.col);
    const loops = this.fresh ? 12 : 1; // 처음(순간 이동·크기 바뀜)에는 여러 번 돌려 바로 고르게
    for (let i = 0; i < loops; i++) { this.n = (this.n + 1) % 64; U = this.mGI.uniforms; U.tNZ.value = nz.texture; U.tC.value = this.col.texture; U.uR.value.set(this.w, this.h); U.uSeed.value = this.n; U.uPx.value = e[5] / 2; this.go(r, this.mGI, this.raw);
      U = this.mT.uniforms; U.tR.value = this.raw.texture; U.tH.value = this.hist[0].texture; U.tNZ.value = nz.texture; U.tPZ.value = i ? nz.texture : pz.texture; U.uT.value.copy(T); U.uK.value = this.fresh ? i / (i + 1) : 0.88; U.uRe.value.multiplyMatrices(i ? vp : this.pv, cam.matrixWorld); this.go(r, this.mT, this.hist[1]); this.hist.reverse(); }
    this.fresh = false; this.pv.copy(vp); U = this.mB.uniforms; U.tNZ.value = nz.texture; U.uT.value.copy(T); let src = this.hist[0]; for (const [i, st] of [1, 2].entries()) { U.tS.value = src.texture; U.uStep.value = st; this.go(r, this.mB, this.bl[i]); src = this.bl[i]; }
    U = this.mOut.uniforms; U.tS.value = read.texture; U.tD.value = read.depthTexture; U.tG.value = src.texture; U.tNZ.value = nz.texture; U.uT.value.copy(T); U.uNF.value.set(cam.near, cam.far); U.uGI.value = this.strength; U.uAO.value = this.ao; U.uNear.value = this.fog.near; U.uFar.value = this.fog.far;
    r.setRenderTarget(this.renderToScreen ? null : write); r.clear(false, true, true); this.q.material = this.mOut; this.q.render(r); r.autoClear = auto; this.nz.reverse();
  }
  dispose() { for (const m of [this.mNZ, this.mCol, this.mGI, this.mT, this.mB, this.mOut]) m.dispose(); for (const r of [...this.nz, this.col, this.raw, ...this.hist, ...this.bl]) r.dispose(); this.q.dispose(); }
}
