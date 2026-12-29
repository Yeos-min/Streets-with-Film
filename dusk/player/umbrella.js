// 내가 쓴 투명 우산과 그 위의 빗방울(예오스: 나도 우산을 쓴다, 투명 우산이다, 켜짐이 기본이고 끌 수 있다).
// 참고한 효과: Codrops "Rain & Water Effect Experiments"(Lucas Bebber). 코드는 가져오지 않고 원리(큰 방울은 하나씩 움직이고, 잔방울은 그림에 쌓아 두고, 큰 방울이 지나간 길의 잔방울을 지운다)만 배워 새로 썼다.
// - 물방울 지도(펼친 우산 그림)를 GPU에서 바로 그린다. 2D 캔버스를 매번 올리지 않아서 가볍다. 큰 방울의 움직임만 CPU가 계산한다(많아야 수백 개).
// - 방울 속에는 뒤의 거리가 거꾸로 비친다. 방울의 거리를 깊이에 적어서 조리개를 열면 방울도 흐려진다(lens.js).
// - 우산은 몸을 조금 늦게 따라온다.
// 모양, 크기, 방울의 양과 속도는 Claude가 정했다(예오스 결정 아님).
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const RIM = 0.56, SAG = 0.2, RIBS = 8;                                 // 우산 반지름, 볼록한 높이(m), 살 개수
const SR = (RIM * RIM + SAG * SAG) / (2 * SAG), PHI = Math.asin(RIM / SR), ARC = SR * PHI; // 공의 반지름, 벌어진 각, 꼭대기에서 끝까지의 길이
const OFF = { right: 0.13, front: 0.11, rim: 0.2 };                    // 눈에서 우산 가운데까지(오른쪽, 앞), 우산 끝 높이(눈 위)
export const RMAX = 0.007; const MAPW = 2 * ARC * 1.02, KEY = 'dusk.umb';          // 큰 방울 반지름 상한(m), 지도 한 변의 길이(m)
const rnd = (a, b) => a + Math.random() * (b - a);

/** 펼친 자리 (x, y m) → 우산 위의 점. 살 사이는 조금 처진다. */
function dome(x, y, out, lift = 0) {
  const rho = Math.hypot(x, y), a = Math.atan2(y, x), p = rho / SR, k = rho / ARC, sag = 0.5 - 0.5 * Math.cos(RIBS * a);
  const r = (SR + lift) * Math.sin(p) * (1 - 0.035 * sag * k * k);
  return out.set(Math.cos(a) * r, (SR + lift) * Math.cos(p) - SR * Math.cos(PHI) - 0.014 * sag * k * k, -Math.sin(a) * r); // 높이 0 = 우산 끝
}
const QV = 'attribute vec4 aD; attribute float aS; uniform float uW; varying vec2 vP; varying float vR; void main() { vP = position.xy; vR = aD.z; gl_Position = vec4((aD.xy + position.xy * aD.z * vec2(1.0 / aS, aS) * 1.5) / uW * 2.0, 0.0, 1.0); }';

export class Stamps { // 지도에 찍는 동그라미 묶음 (방 창문 room/glass.js도 쓴다)
  constructor(n, fs, blend) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    this.d = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage); this.s = new THREE.InstancedBufferAttribute(new Float32Array(n).fill(1), 1).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aD', this.d); g.setAttribute('aS', this.s); g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({ vertexShader: QV, fragmentShader: 'varying vec2 vP; varying float vR; ' + fs, uniforms: { uW: { value: MAPW } }, depthTest: false, depthWrite: false, transparent: true, toneMapped: false, ...blend });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.max = n; this.n = 0; this.scene = new THREE.Scene(); this.scene.add(this.mesh);
  }
  add(x, y, r, s = 1) { if (this.n >= this.max) return; const a = this.d.array, i = this.n * 4; a[i] = x; a[i + 1] = y; a[i + 2] = r; this.s.array[this.n++] = s; }
  flush() { for (const [a, k] of [[this.d, 4], [this.s, 1]]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * k); a.needsUpdate = this.n > 0; } this.mesh.geometry.instanceCount = this.n; const n = this.n; this.n = 0; return n; }
}
// 방울 모양: 가운데가 높고 가장자리가 0인 부드러운 언덕. 큰 방울은 언덕 여러 개를 더해서 찌그러진 모양을 만든다. 초록 칸에는 방울 크기, 파랑 칸에는 물길을 담는다.
export const HILL = c => 'void main() { float q = 1.0 - dot(vP, vP); if (q <= 0.0) discard; float f = q * q * 0.8; gl_FragColor = ' + (c ? 'vec4(0.0, 0.0, f, 1.0)' : 'vec4(f, f * vR / ' + RMAX.toFixed(5) + ' * 0.5, 0.0, 1.0)') + '; }';
/** 찌그러뜨리는 데 쓰는 얼룩 그림 */
export function noise() { const d = new Uint8Array(256 * 256 * 4); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 256; const t = new THREE.DataTexture(d, 256, 256); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; }

/** 물방울 셰이더(지도 한 변 W m): HEAD는 공통 부분(물방울 지도 읽기·얼룩), WATER는 물방울을 그리는 main(). 우산과 방 창문(room/glass.js)이 같이 쓴다.
 *  쓰는 uniform: tS, tBack(장면을 줄이고 밉맵을 만든 것), tBig, tSmall, tN, uRes, uPx(지도 한 칸), uK(굴절 세기). varying: vUv(지도 자리), vN, vV */
export function waterGLSL(W) {
  const HEAD = `uniform sampler2D tS, tBack, tBig, tSmall, tN; uniform vec2 uRes; uniform float uPx, uK; varying vec2 vUv; varying vec3 vN, vV;
vec2 field(vec2 u, float n) { vec2 b = texture2D(tBig, u).rg; vec3 s = texture2D(tSmall, u).rgb; float w = clamp(s.b * 1.6 - 1.1 * n * smoothstep(0.72, 0.25, s.b), 0.0, 0.6); return b + (w > s.r ? vec2(w, w * 0.09) : s.rg); }
vec4 soft(vec2 m) { vec2 p = m + 0.5, i = floor(p), f = p - i; return textureLod(tN, (i + f * f * f * (f * (f * 6.0 - 15.0) + 10.0) - 0.5) / 256.0, 0.0); } // 모서리 없는 얼룩
const float TH = 0.28;
`;
  const WATER = `
void main() {
  vec2 m = vUv * ${W.toFixed(4)}; vec4 n1 = soft(m / 0.0058), n2 = soft(m / 0.0027 + 91.3); // 얼룩 한 칸 5.8mm, 2.7mm
  vec2 u = vUv + ((n1.xy - 0.5) * 0.0036 + (n2.xy - 0.5) * 0.0011) / ${W.toFixed(4)}; float nb = mix(n1.z, n2.z, 0.3); // 물길은 얇아질수록 얼룩을 따라 방울로 끊어진다
  vec2 f = field(u, nb); if (f.x < TH * 0.8) discard;
  vec2 ux = dFdx(vUv), uy = dFdy(vUv); float e = max(uPx, 0.5 * max(length(ux), length(uy)));
  vec2 g = vec2(sqrt(field(u + vec2(e, 0.0), nb).x) - sqrt(field(u - vec2(e, 0.0), nb).x), sqrt(field(u + vec2(0.0, e), nb).x) - sqrt(field(u - vec2(0.0, e), nb).x)) / (2.0 * e);
  float size = f.y / max(f.x, 0.05) * 2.0, t = min(1.0, length(g) * size * ${((RMAX * 1.5) / W / 1.143).toFixed(6)});
  vec2 s = vec2(dot(g, ux), dot(g, uy)); s *= t / max(length(s), 1e-7);                              // 화면에서 물이 높아지는 쪽
  vec2 scr = gl_FragCoord.xy / uRes, asp = vec2(uRes.y / uRes.x, 1.0), at = scr + s * asp * uK * (0.6 + 0.4 * min(size, 1.0)), bs = vec2(textureSize(tBack, 0));
  float lod = clamp(log2(max(length(dFdx(at) * bs), length(dFdy(at) * bs)) + 1e-4) - 0.3, 0.6, 5.0);
  at = abs(at); at = 1.0 - abs(1.0 - at);
  vec3 c = textureLod(tBack, at, lod).rgb, here = textureLod(tBack, scr, 2.5).rgb, wide = textureLod(tBack, vec2(0.5, 0.75), 7.0).rgb;
  float in1 = smoothstep(TH, TH + 0.3, f.x); c = mix(c, here, 0.18) * mix(0.62, 1.06, in1);          // 가장자리만 조금 어둡다
  c += (wide * 0.55 + here * 0.2) * (1.0 - in1) * smoothstep(0.15, 0.9, s.y);                        // 아래쪽 가장자리에 하늘빛
  c += (wide + 0.03) * 0.5 * smoothstep(0.16, 0.0, length(s - vec2(-0.2, -0.42))) * smoothstep(0.25, 0.6, size);
  gl_FragColor = vec4(min(c, vec3(1.6)), smoothstep(TH * 0.8, TH * 1.1, f.x));
}`;
  return { HEAD, WATER };
}

export class UmbrellaPass extends Pass {
  constructor({ camera, player, quality }) {
    super(); Object.assign(this, { camera, player }); const hi = quality === 'high', N = this.N = hi ? 3072 : 1536, NB = hi ? 2048 : 1024; this.limit = hi ? 420 : quality === 'mid' ? 260 : 160;
    const map = (n, type) => new THREE.WebGLRenderTarget(n, n, { depthBuffer: false, minFilter: THREE.LinearFilter, type });
    this.small = map(N, THREE.UnsignedByteType); this.big = map(NB, THREE.HalfFloatType); this.back = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const max = { blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }, add = { ...max, blendEquation: THREE.AddEquation };
    this.sDot = new Stamps(1200, HILL(0), max); this.sPath = new Stamps(3000, HILL(1), max); this.sBig = new Stamps(3800, HILL(0), add);
    this.sWipe = new Stamps(3000, 'void main() { float q = 1.0 - dot(vP, vP); if (q <= 0.0) discard; float a = smoothstep(0.0, 0.55, q); gl_FragColor = vec4(a, a, 0.0, 0.0); }', { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcColorFactor });
    this.mDry = new THREE.ShaderMaterial({ vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'void main() { gl_FragColor = vec4(0.0, 0.0, 2.0 / 255.0, 0.0); }', blending: THREE.CustomBlending, blendEquation: THREE.ReverseSubtractEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }); this.dry = 0; // 물길이 마른다
    this.cam2 = new THREE.OrthographicCamera(); this.q = new FullScreenQuad();
    this.mCopy = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'uniform sampler2D tS, tD; varying vec2 vUv; void main() { gl_FragColor = texture2D(tS, vUv); gl_FragDepth = texture2D(tD, vUv).r; }', uniforms: { tS: { value: null }, tD: { value: null } }, depthFunc: THREE.AlwaysDepth, toneMapped: false });
    this.mBack = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'uniform sampler2D tS; varying vec2 vUv; void main() { gl_FragColor = vec4(min(texture2D(tS, vUv).rgb, vec3(12.0)), 1.0); }', uniforms: { tS: { value: null } }, depthTest: false, depthWrite: false, toneMapped: false });
    this.rain = 1; this.drops = []; this.hang = []; this.full = false; this.last = 0; this.yaw = null; this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.tilt = 0; this.lx = this.ly = 0; this.F = { x: 0, y: 0, w: 0, al: 0, vx: 0, vy: 0 }; // 우산이 움직여서 방울이 받는 힘(m/s²): 쏠림 x, y, 도는 빠르기 w(rad/s), 그 변화 al
    this.build();
  }
  build() {
    const S = this.scene = new THREE.Scene(), G = this.group = new THREE.Group(); S.add(G);
    // 비닐: 펼친 자리(uv)를 지도와 맞춘 격자
    const A = 96, B = 22, P = [], T = [], Nn = [], I = [], v = new THREE.Vector3();
    for (let j = 0; j <= B; j++) for (let i = 0; i <= A; i++) { const a = (i / A) * 2 * Math.PI, r = (j / B) * ARC, x = Math.cos(a) * r, y = Math.sin(a) * r; dome(x, y, v); P.push(v.x, v.y, v.z); Nn.push(v.x, v.y + SR * Math.cos(PHI), v.z); T.push(x / MAPW + 0.5, y / MAPW + 0.5); if (i < A && j < B) { const k = j * (A + 1) + i; I.push(k, k + 1, k + A + 1, k + 1, k + A + 2, k + A + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I);
    const U = this.U = { tS: { value: null }, tBack: { value: null }, tBig: { value: this.big.texture }, tSmall: { value: this.small.texture }, uRes: { value: new THREE.Vector2(1, 1) }, uPx: { value: 1 / this.N }, uK: { value: 0.3 }, tN: { value: noise() } };
    const VS = 'varying vec2 vUv; varying vec3 vN, vV; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = w.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w; }';
    const { HEAD, WATER } = waterGLSL(MAPW);
    // 비닐 자체: 살짝 뿌옇고, 비스듬하면 하늘이 비치고, 접힌 자국이 빛을 조금 흔든다
    const film = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: U, vertexShader: VS, depthWrite: false, toneMapped: false, fragmentShader: HEAD + `
void main() {
  vec2 scr = gl_FragCoord.xy / uRes, p = (vUv - 0.5) * ${MAPW.toFixed(4)}; float rho = length(p), ang = atan(p.y, p.x), k = rho / ${ARC.toFixed(4)};
  vec3 V = normalize(vV), N = normalize(vN); float cv = abs(dot(V, N)), fr = 0.04 + 0.5 * pow(1.0 - cv, 4.0);
  float seam = abs(fract(ang / 6.2831853 * ${RIBS}.0 + 0.5) - 0.5) * 6.2831853 / ${RIBS}.0 * rho; // 살까지의 거리(m)
  float fold = sin(ang * 29.0 + 6.0 * sin(ang * 7.0)) * sin(rho * 17.0 + 4.0 * sin(ang * 5.0)) * smoothstep(0.1, 0.5, k);
  vec3 c = texture2D(tS, scr + vec2(fold, -fold * 0.6) * 0.0004).rgb, soft = textureLod(tBack, scr, 3.0).rgb, wide = textureLod(tBack, scr, 5.5).rgb;
  c = mix(c, soft, 0.16) * 0.95 + wide * (0.035 + fr * 0.22 + 0.05 * max(fold, 0.0));
  c += (wide + 0.02) * 0.12 * exp(-pow(seam / 0.004, 2.0));                                        // 살에 붙인 자리
  float hem = smoothstep(0.972, 0.978, k), edge = smoothstep(0.992, 0.996, k); c = mix(c, c * 0.72 + wide * 0.34 + 0.012, hem * 0.75); c = mix(c, wide * 0.9 + 0.05, edge * 0.6); // 끝단
  gl_FragColor = vec4(c, 1.0);
}` });
    // 물방울: 방울 안의 자리만큼 뒤의 거리를 거꾸로 당겨 온다. 깊이를 적는다.
    const water = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: U, vertexShader: VS, transparent: true, toneMapped: false, fragmentShader: HEAD + `${WATER}` });
    const mF = new THREE.Mesh(g, film), mW = new THREE.Mesh(g, water); mF.renderOrder = 1; mW.renderOrder = 2; G.add(mF, mW); for (const m of [mF, mW]) m.frustumCulled = false;
    // 살과 대: 둥근 막대. 빛은 하늘과 둘레의 밝기를 섞는다
    const metal = new THREE.ShaderMaterial({ uniforms: { ...U, uC: { value: new THREE.Color(0.62, 0.65, 0.7) } }, toneMapped: false, vertexShader: 'centroid varying vec3 vN, vV; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = w.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: 'uniform sampler2D tBack; uniform vec2 uRes; uniform vec3 uC; centroid varying vec3 vN, vV; void main() { vec3 N = normalize(vN), R = reflect(normalize(vV), N); vec3 wide = textureLod(tBack, gl_FragCoord.xy / uRes, 6.0).rgb, refl = textureLod(tBack, clamp(gl_FragCoord.xy / uRes + (mat3(viewMatrix) * R).xy * 0.25, 0.01, 0.99), 4.0).rgb; gl_FragColor = vec4(uC * (wide * (0.62 + 0.1 * N.y) + refl * 0.06 + 0.01), 1.0); }' });
    const tube = (pts, r, seg = 18) => { const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, 7), metal); m.frustumCulled = false; m.renderOrder = 3; G.add(m); };
    const runner = SAG - 0.2;
    for (let i = 0; i < RIBS; i++) {
      const a = (i / RIBS) * 2 * Math.PI, pt = (k, lift) => dome(Math.cos(a) * ARC * k, Math.sin(a) * ARC * k, new THREE.Vector3(), lift);
      tube([0.02, 0.2, 0.4, 0.6, 0.8, 1.008].map(k => pt(k, -0.004)), 0.0017); tube([pt(0.5, -0.006), new THREE.Vector3(Math.cos(a) * 0.016, runner, -Math.sin(a) * 0.016)], 0.0015, 1);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.0042, 8, 6), metal); tip.position.copy(pt(1.012, -0.003)); tip.frustumCulled = false; G.add(tip);
    }
    for (const [a, b, r] of [[SAG + 0.05, -0.62, 0.0052], [runner + 0.018, runner - 0.045, 0.0105]]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, a - b, 16), metal); m.position.y = (a + b) / 2; m.frustumCulled = false; m.renderOrder = 3; G.add(m); }
    // 끝에서 떨어지는 물
    const n = 120, dg = new THREE.BufferGeometry(); this.fall = Array.from({ length: n }, () => ({ t: -1 })); this.fa = new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage); dg.setAttribute('position', this.fa);
    const line = new THREE.LineSegments(dg, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, toneMapped: false, vertexShader: 'void main() { gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform sampler2D tBack; uniform vec2 uRes; void main() { gl_FragColor = vec4(textureLod(tBack, vec2(gl_FragCoord.x / uRes.x, 0.62), 4.0).rgb * 1.5 + 0.02, 0.5); }' })); line.frustumCulled = false; line.renderOrder = 4; S.add(line);
  }
  setSize(w, h) { this.U.uRes.value.set(w, h); const k = Math.min(1, 640 / Math.max(w, h)); this.back.setSize(Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k))); }
  /** 방울 움직임(m, 초). 방울이 받는 힘 = 기울기(중력) + 우산이 움직여서 쏠리는 힘. 무거울수록, 힘이 셀수록 잘 떨어진다(크기² × 힘). 힘은 우산 전체에 하나라서 거의 공짜다. 맺힌 방울은 붙어 있다가, 무거워지거나 빗방울을 맞으면 바깥으로 주르륵 흐르며 물길을 남긴다. */
  sim(dt) {
    const D = this.drops, c = this.sDot, w = this.sWipe, path = this.sPath;
    const lump = r => Array.from({ length: Math.random() < 0.45 ? 2 : 1 }, () => { const a = rnd(0, 6.283), d = r * rnd(0.55, 1.15); return [Math.cos(a) * d, Math.sin(a) * d, r * rnd(0.4, 0.8)]; });
    const put = (x, y, r) => { w.add(x, y, r * 1.1); for (const b of D) { const q = (r + b.r) * 0.8, bx = b.x - x, by = b.y - y; if (bx < q && bx > -q && bx * bx + by * by < q * q) { b.r = Math.cbrt(b.r ** 3 + r ** 3); return; } } if (D.length < this.limit) D.push({ x, y, r, v: 0, run: 0, wait: 0, turn: 0, crit: rnd(0.0038, 0.0056), lump: lump(r), tail: [], next: rnd(0.003, 0.012), born: 1, len: rnd(0, 9) }); };
    const any = () => { const r = ARC * Math.sqrt(Math.random()) * 0.985, a = rnd(0, 2 * Math.PI); return [Math.cos(a) * r, Math.sin(a) * r]; }, fine = () => 0.00055 + 0.0017 * Math.random() ** 2.6, mid = () => 0.0015 + 0.0042 * Math.random() ** 2.1;
    if (!this.full && this.rain > 0.3) { this.full = true; this.fill = 11; for (let i = 0; i < this.limit * 0.8; i++) put(...any(), mid()); }
    if (this.fill > 0) { this.fill--; for (let i = 0; i < 1150; i++) c.add(...any(), fine()); }
    for (let n = 260 * dt * this.rain + Math.random() * this.rain; n >= 1; n--) c.add(...any(), fine()); // 「날씨」 비가 약해지면 새 방울도 줄고, 그치면 맺힌 방울만 남는다
    for (let n = this.limit * 0.12 * dt * this.rain + Math.random() * this.rain; n >= 1; n--) put(...any(), mid());
    // 빗방울이 맺힌 방울을 때려서 흐르게 한다
    for (let n = (7 * dt + Math.random()) * this.rain; n >= 1; n--) for (let k = 0; k < 12; k++) { const o = D[(Math.random() * D.length) | 0]; if (o && !o.run && o.r > 0.0022) { o.r = Math.max(o.r, o.crit) * rnd(1.05, 1.3); o.run = 1; break; } }
    // 가까운 방울만 찾게 바둑판 칸(약 2cm)에 나눠 담는다
    const G = 64, cell = v => Math.max(1, Math.min(G - 2, ((v / MAPW + 0.5) * G) | 0)), head = (this.head ||= new Int16Array(G * G)).fill(-1), link = (this.link ||= new Int16Array(this.limit + 8)); for (let i = 0; i < D.length; i++) { const k = cell(D[i].y) * G + cell(D[i].x); link[i] = head[k]; head[k] = i; }
    const F = this.F, run = Math.min(1, Math.hypot(F.vx, F.vy) / 3.2), tx = F.x + 0.49, ty = F.y + 9.8 * (0.05 + 0.1 * run), w2 = F.w * F.w, big = 0.0058;
    for (const o of D) {
      if (o.gone) continue;
      const rho = Math.hypot(o.x, o.y) || 1e-6, g = (9.8 * Math.max(0.16, Math.sin(rho / SR))) / rho + w2, fx = o.x * g + o.y * F.al + tx, fy = o.y * g - o.x * F.al + ty, f = Math.hypot(fx, fy), hold = o.crit * o.crit * 3.9; o.born = Math.max(0, o.born - dt * 9);
      if (!o.run) { if (Math.random() < 0.5 * dt) o.r = Math.cbrt(o.r ** 3 + rnd(0.0012, 0.0024) ** 3); if (o.r > big || o.r * o.r * f > hold) o.run = 1; continue; }
      if (f > 8) o.wait = 0; else if (o.wait > 0) o.wait -= dt; else if (Math.random() < 0.9 * dt) o.wait = rnd(0.1, 0.7); // 가다가 멈칫한다
      const want = o.wait > 0 ? 0.006 : Math.min(0.95, 0.05 + (o.r / 0.005) ** 2 * f * 0.043); o.v += (want - o.v) * (1 - Math.exp(-dt * (want > o.v ? 4 + f * 0.4 : 9)));
      o.turn += (-o.turn * 3 + rnd(-1, 1) * 10 * Math.min(1, o.v * 8)) * Math.min(dt, 0.033); const a = Math.atan2(fy, fx) + Math.max(-0.6, Math.min(0.6, o.turn)), st = o.v * dt, dx = Math.cos(a) * st, dy = Math.sin(a) * st, m = Math.min(18, Math.ceil(st / (o.r * 0.22)));
      for (let k = 1; k <= m; k++) { const x = o.x + (dx * k) / m, y = o.y + (dy * k) / m; w.add(x, y, o.r * 0.95); path.add(x - Math.cos(a) * o.r * 0.5, y - Math.sin(a) * o.r * 0.5, o.r * (0.4 + 0.07 * Math.sin((o.len + (st * k) / m) * 190) + 0.05 * Math.sin((o.len + (st * k) / m) * 71))); } o.len += st; // 물길 굵기는 천천히 변한다
      o.x += dx; o.y += dy; o.r = Math.cbrt(Math.max(1e-10, o.r ** 3 - 0.022 * o.r ** 2 * st)); // 물길에 물을 남기고 작아진다
      o.gap = (o.gap || 0) + st; if (o.gap > o.r * 0.55) { o.gap = 0; o.tail.unshift([o.x, o.y]); o.tail.length = Math.min(o.tail.length, 5); }
      if ((o.next -= st) < 0) { c.add(o.x - Math.cos(a) * o.r * 1.9 + rnd(-1, 1) * o.r * 0.4, o.y - Math.sin(a) * o.r * 1.9 + rnd(-1, 1) * o.r * 0.4, o.r * rnd(0.16, 0.42)); o.next = rnd(0.004, 0.022); }
      for (const l of o.lump) { const k = Math.exp(-dt * 5); l[0] *= k; l[1] *= k; }
      const X = cell(o.x), Y = cell(o.y);
      for (let k = 0; k < 9; k++) for (let i = head[(Y - 1 + ((k / 3) | 0)) * G + X - 1 + (k % 3)]; i >= 0; i = link[i]) { const b = D[i]; if (b === o || b.gone || o.gone) continue; const bx = b.x - o.x, by = b.y - o.y, q = (o.r + b.r) * 0.95; if (bx * bx + by * by > q * q) continue; b.gone = 1; o.lump = [[bx, by, b.r * 0.9], ...o.lump].slice(0, 3); o.r = Math.min(0.0066, Math.cbrt(o.r ** 3 + b.r ** 3)); o.wait = 0; } // 길에 있던 방울을 먹는다
      if (o.r * o.r * Math.max(f, 3) < hold * 0.38) { o.run = 0; o.v = 0; o.crit = rnd(0.0038, 0.0056); o.lump = lump(o.r); }
      if (Math.hypot(o.x, o.y) > ARC * 0.985 && !o.gone) { o.gone = 1; this.hang.push({ a: Math.atan2(o.y, o.x), r: o.r, v: o.v, t: f > 8 ? 0 : rnd(0.05, 0.5) }); }
    }
    this.drops = D.filter(o => !o.gone);
    const v = new THREE.Vector3(), B = this.sBig;
    for (const o of this.drops) { const h = o.r * (o.lump.length ? 0.88 : 1) * (1 + 0.35 * o.born); B.add(o.x, o.y, h); for (const l of o.lump) B.add(o.x + l[0], o.y + l[1], l[2] * (o.run ? 0.7 : 1)); if (o.run) o.tail.forEach((p, i) => B.add(p[0], p[1], o.r * (0.66 - i * 0.07))); }
    this.hang = this.hang.filter(o => { B.add(Math.cos(o.a) * ARC * 0.988, Math.sin(o.a) * ARC * 0.988, Math.min(0.005, o.r)); if ((o.t -= dt) > 0) return true; const f = this.fall.find(x => x.t < 0); if (f) { const c1 = Math.cos(o.a), s1 = Math.sin(o.a), ca = Math.cos(this.yaw), sa = Math.sin(this.yaw), lx = c1 * o.v - s1 * F.w * RIM, lz = -s1 * o.v - c1 * F.w * RIM; dome(c1 * ARC, s1 * ARC, v); v.applyMatrix4(this.group.matrixWorld); Object.assign(f, { t: 0, x: v.x, y: v.y, z: v.z, vy: 0, vx: ca * lx + sa * lz + this.vel.x, vz: -sa * lx + ca * lz + this.vel.z }); } return false; }); // 돌던 빠르기와 걷던 빠르기를 갖고 날아간다
    this.fall.forEach((f, i) => { const p = this.fa.array; if (f.t >= 0) { f.t += dt; f.vy -= 9.8 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; const q = 0.014, l = 0.004; if (f.y < 0) f.t = -1; else { p.set([f.x - f.vx * q, f.y - f.vy * q + l, f.z - f.vz * q, f.x, f.y, f.z], i * 6); return; } } p.fill(0, i * 6, i * 6 + 6); }); this.fa.needsUpdate = true;
  }
  /** 물방울 지도 한 번 그리기 */
  step(r, dt) {
    this.sim(dt); const cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(), auto = r.autoClear; r.autoClear = false; r.setClearColor(0, 0);
    r.setRenderTarget(this.small); if (!this.ready) { r.clear(); this.ready = true; }
    if ((this.dry += dt) > 0.055) { this.dry = 0; this.q.material = this.mDry; this.q.render(r); }
    for (const s of [this.sWipe, this.sDot, this.sPath]) if (s.flush()) r.render(s.scene, this.cam2);
    r.setRenderTarget(this.big); r.clear(); this.sBig.flush(); r.render(this.sBig.scene, this.cam2); r.setClearColor(cc, ca); r.autoClear = auto;
  }
  /** 지붕 밑에서 나오며 편다(2026-12-29): 0.45초에 살짝 지나쳤다 돌아온다 */
  pop() { this.op = 0; }
  /** 우산 자리: 눈을 따라오되 조금 늦게 돌고, 걸을 때 살짝 흔들린다 */
  follow(dt) {
    const c = this.camera.position, p = this.player, far = this.yaw === null || Math.hypot(c.x - this.pos.x, c.z - this.pos.z) > 1; let d = p.yaw - (this.yaw ?? 0); d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI;
    const was = this.yaw ?? p.yaw, F = this.F; if (far) { Object.assign(F, { x: 0, y: 0, w: 0, al: 0, vx: 0, vy: 0 }); this.yaw = p.yaw; this.pos.copy(c); this.vel.set(0, 0, 0); } else {
      const k = 1 - Math.exp(-dt * 5.5); d = Math.max(-0.7, Math.min(0.7, d)); this.yaw = p.yaw - d * (1 - k);
      const vx = dt > 1e-4 ? (c.x - this.lx) / dt : 0, vz = dt > 1e-4 ? (c.z - this.ly) / dt : 0, q = 1 - Math.exp(-dt * 4); this.vel.x += (vx - this.vel.x) * q; this.vel.z += (vz - this.vel.z) * q;
      // 우산의 속도와 도는 빠르기를 조금 고르게 해서 바로 앞 순간과의 차이만 본다(움직임을 기록하지 않는다)
      const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), h = 1 - Math.exp(-dt * 14), cut = (v, m) => Math.max(-m, Math.min(m, v)), ax = cut(((vx - F.vx) * h) / dt, 14), az = cut(((vz - F.vy) * h) / dt, 14); F.vx += (vx - F.vx) * h; F.vy += (vz - F.vy) * h;
      const sp = Math.hypot(F.vx, F.vy) * 0.14, ix = -ax - F.vx * sp, iz = -az - F.vy * sp; F.x = cy * ix - sy * iz; F.y = -(sy * ix + cy * iz);                                  // 쏠리는 힘 + 맞바람
      const w = cut((this.yaw - was) / dt, 9), al = ((w - F.w) * h) / dt; F.w += (w - F.w) * h; F.al = cut(al * 0.5, 14);
      this.pos.x = c.x; this.pos.z = c.z; this.pos.y += (c.y - this.pos.y) * (1 - Math.exp(-dt * 12));
    }
    this.lx = c.x; this.ly = c.z; const G = this.group, ca = Math.cos(this.yaw), sa = Math.sin(this.yaw), run = Math.min(1, Math.hypot(this.vel.x, this.vel.z) / 3.2);
    G.position.set(this.pos.x + ca * OFF.right - sa * OFF.front, this.pos.y + OFF.rim, this.pos.z - sa * OFF.right - ca * OFF.front); this.tilt += (-0.05 - 0.1 * run - this.tilt) * (far ? 1 : 1 - Math.exp(-dt * 3));
    G.rotation.set(this.tilt, this.yaw, -0.05, 'YXZ'); if (this.op < 1) { this.op = Math.min(1, this.op + dt / 0.45); const q = this.op - 1, k = Math.max(0.06, 1 + 2.4 * q * q * q + 1.4 * q * q); G.scale.set(k, 1.35 - 0.35 * k, k); } G.updateMatrixWorld(true);
  }
  render(r, write, read) {
    const now = performance.now(), dt = Math.min(0.05, Math.max(0.001, (now - this.last) / 1000)); this.last = now; const auto = r.autoClear; r.autoClear = false;
    this.follow(dt); this.step(r, dt);
    const U = this.U;
    this.mBack.uniforms.tS.value = read.texture; this.q.material = this.mBack; r.setRenderTarget(this.back); this.q.render(r);
    this.mCopy.uniforms.tS.value = U.tS.value = read.texture; this.mCopy.uniforms.tD.value = read.depthTexture; U.tBack.value = this.back.texture; U.uK.value = 0.5 * Math.min(1.5, 0.6 / Math.tan((this.camera.fov * Math.PI) / 360)) ;
    r.setRenderTarget(this.renderToScreen ? null : write); r.clear(false, true, true); this.q.material = this.mCopy; this.q.render(r); this.extra?.(r, read); r.render(this.scene, this.camera); r.autoClear = auto; // extra: 화면 복사를 합칠 때 빗방울(raindrops.js)을 여기서 그린다
  }
  dispose() { for (const t of [this.small, this.big, this.back]) t.dispose(); }
}
/** 켜고 끄기(저장). U 키, 카메라 판의 단추. */
export class UmbrellaSwitch {
  constructor({ pass, q, sound }) {
    this.pass = pass; this.sound = sound; this.on = !q.has('pos'); if (!q.has('pos')) try { this.on = localStorage.getItem(KEY) !== '0'; } catch (e) { /* 저장소를 못 쓰면 켜 둔다 */ }
    if (q.has('umb')) this.on = q.get('umb') !== '0'; // 주소: ?umb=0 끄기, ?pos=로 열 때는 ?umb=1이어야 켜진다
    addEventListener('keydown', e => { if (e.code === 'KeyU' && !document.body.classList.contains('in-cab') && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) this.set(!this.on); });
    const cam = document.getElementById('cam');
    if (cam) { const l = document.createElement('label'), d = document.createElement('div'); l.textContent = '투명 우산 (U)'; this.b = [['켬', true], ['끔', false]].map(([n, v]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.onclick = () => { this.set(v); b.blur(); }; d.append(b); return [b, v]; }); cam.append(l, d); }
    this.set(this.on);
  }
  show(v) { this.on = v; this.pass.enabled = v; this.sound?.umbrella(v); this.b?.forEach(([b, x]) => b.setAttribute('aria-pressed', x === v)); }
  /** 고른 날의 날씨를 따른다(2026-12-29): 비가 그치고 조금 지나면 접고, 다시 오면 편다. 내가 접어 둔 우산(U)은 그대로 둔다 */
  weather(w, dt) { this.dry = w < 0.01 ? (this.dry || 0) + dt : 0; if (!this.want) return; const v = this.on ? this.dry < 12 : w > 0.06; if (v !== this.on) this.show(v); }
  set(v) { this.want = v; this.show(v); if (!new URLSearchParams(location.search).has('pos')) try { localStorage.setItem(KEY, v ? '1' : '0'); } catch (e) { /* 저장 못 해도 이번에는 된다 */ } }
}
