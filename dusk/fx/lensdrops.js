// 보관 중(2026-12-16, 예오스: 일단 빼 두고 삭제는 하지 말 것). 평소에는 불러오지 않고, 주소에 ?lensdrops=1이 있을 때만 main.js가 켠다.
// 유리 전체에 물막을 입히는 방식은 해 봤다가 기각됐다(예오스). 다시 만들 때 되살리지 말 것.
// 「렌즈에 맺힌 빗방울」(2026-12-16, 예오스 생각. UI 대화에서 넘겨받음): 우산을 안 쓰면 카메라 렌즈 앞유리에 빗방울이 맺힌다. 장면 속 빗줄기(raindrops.js)와는 따로다.
// - 자리: 화면 가장자리·구석에 몰리고 가운데는 비어 있다. 흐르던 방울이 가운데로 들어오면 옆으로 비키며 작아진다.
// - 그림: 우산 위 물방울(player/umbrella.js)의 방식을 쓴다. 방울마다 언덕을 더해 지도를 만들고, 높이가 문턱을 넘는 곳을 물로 본다(가까운 방울은 물처럼 이어진다). 언덕의 기울기만큼 반대쪽 거리를 거꾸로 당겨 온다.
//   렌즈에 붙어 있어 초점이 조금 안 맞으므로 테두리는 부드럽다. 긴 렌즈일수록 더 흐리다.
// - 큰 방울은 하나씩 움직인다(자라고, 합쳐지고, 무거워지면 흘러내린다). 잔방울은 가만히 맺혀 있다가 흐르는 방울에 쓸려 간다.
// - 시간·속도: 우산을 접고 비를 맞으면 가만히 서 있어도 맺히고, 빠를수록 계속 많이 맺힌다. 달리면 바람에 바깥으로 밀린다(바람은 Claude 해석). 우산을 펴면 새로 안 맺히고 사라진다.
// - 크기: 가장 큰 방울이 화면 높이의 4%쯤(예오스가 화면에서 고른 방울). 더 커질 만큼 모이면 흘러내린다.
// - 털기(2026-12-16, 예오스: 마우스 좌우로 빠르게 흔들면 터는 것처럼): 고개를 빠르게 좌우로 흔들면 방울이 관성으로 유리 위를 미끄러지며 길게 늘어나 화면 밖으로 날아간다. 제자리에서 줄어들지 않는다(예오스: 증발하는 것처럼 보인다).
// - 자동 촬영 사진과 뷰파인더에는 안 나온다(예오스). hide로 끈다. 방울이 하나도 없으면 이 단계는 통째로 건너뛴다.
// 개수·크기·빠르기는 Claude가 정했다(예오스 결정 아님).
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { noise } from '../player/umbrella.js';
const rnd = (a, b) => a + Math.random() * (b - a), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', RMAX = 0.037, SHAKE = 55; // RMAX: 가장 큰 방울의 보이는 반지름. SHAKE: 이보다 세게 흔들면(rad/s²) 떨어지기 시작한다

export class LensDropsPass extends Pass {
  /** n: 가장 많을 때의 큰 방울 수. 자리는 화면 높이의 절반이 1인 좌표(가로 -비율~비율, 세로 -1~1) */
  constructor({ n = 130 } = {}) {
    super(); this.needsSwap = true; this.enabled = false; this.hide = false; this.n = n; this.D = []; this.beads = []; this.nb = n * 4; this.A = 1.6; this.acc = this.bacc = 0; this.v = 0; this.yaw = null; this.w = 0; this.al = 0;
    const M = (this.M = n * 8 + this.nb * 2), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(M * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aA', this.a); this.b = new THREE.InstancedBufferAttribute(new Float32Array(M * 2), 2).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aB', this.b); g.instanceCount = 0; this.g = g;
    this.map = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false }); this.back = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    // 방울 지도: 빨강 = 언덕 높이의 합, 초록 = 높이 × 크기
    const m = new THREE.ShaderMaterial({ uniforms: { uA: { value: 1.6 } }, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      // aB: 꼬리가 뻗은 쪽과 길이. 꼬리로 갈수록 가늘어진다
      vertexShader: 'attribute vec4 aA; attribute vec2 aB; uniform float uA; varying vec2 vP; varying vec3 vK; void main() { float L = length(aB); vec2 t = L > 1e-5 ? aB / L : vec2(1.0, 0.0); float l = L / aA.z; vP = vec2(mix(-1.0, 1.0 + l, position.x * 0.5 + 0.5), position.y); vK = vec3(aA.zw, l); vec2 p = t * vP.x + vec2(-t.y, t.x) * vP.y; gl_Position = vec4((aA.xy + p * aA.z) / vec2(uA, 1.0), 0.0, 1.0); }',
      fragmentShader: 'varying vec2 vP; varying vec3 vK; void main() { float x = clamp(vP.x, 0.0, vK.z), k = 1.0 - 0.62 * x / max(vK.z, 1e-3) * step(1e-3, vK.z); vec2 d = vec2(vP.x - x, vP.y) / k; float q = 1.0 - dot(d, d); if (q <= 0.0) discard; float f = q * q * vK.y; gl_FragColor = vec4(f, f * vK.x * k, 0.0, 1.0); }' });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.mesh); this.cam = new THREE.OrthographicCamera(); this.m = m;
    this.mBack = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'uniform sampler2D tS; uniform vec2 uPx; varying vec2 vUv; void main() { vec3 c = vec3(0.0); for (int i = 0; i < 4; i++) c += min(texture2D(tS, vUv + (vec2(i < 2 ? -1.0 : 1.0, (i == 0 || i == 2) ? -1.0 : 1.0)) * uPx).rgb, vec3(12.0)); gl_FragColor = vec4(c * 0.25, 1.0); }', uniforms: { tS: { value: null }, uPx: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false, toneMapped: false });
    this.mOut = new THREE.ShaderMaterial({ vertexShader: VS, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { tS: { value: null }, tMap: { value: this.map.texture }, tBack: { value: this.back.texture }, tN: { value: noise() }, uPx: { value: new THREE.Vector2() }, uA: { value: 1.6 }, uSoft: { value: 0.008 } }, fragmentShader: `
uniform sampler2D tS, tMap, tBack, tN; uniform vec2 uPx; uniform float uA, uSoft; varying vec2 vUv;
const float TH = 0.25;
float h(vec2 u) { return sqrt(texture2D(tMap, u).r); }
void main() {
  vec4 s = texture2D(tS, vUv); vec2 asp = vec2(uA, 1.0), p = (vUv - 0.5) * 2.0 * asp;
  if (texture2D(tMap, vUv).r > 0.004 || texture2D(tMap, vUv + vec2(0.0, 0.006)).r > 0.004) {
    vec2 n = texture2D(tN, p * 0.031).xy - 0.5, n2 = texture2D(tN, p * 0.09 + 0.37).xy - 0.5, u = vUv + (n * 0.02 + n2 * 0.006) / asp; // 완전한 동그라미가 아니게 조금 찌그러뜨린다
    vec2 f = texture2D(tMap, u).rg; float S = max(f.y / max(f.x, 1e-3), 0.004), w = clamp(uSoft / S, 0.05, 0.23), a = smoothstep(TH - w, TH + w * 1.2, f.x);
    if (a > 0.003) {
      vec2 e = uPx * 1.5, g = vec2(h(u + vec2(e.x, 0.0)) - h(u - vec2(e.x, 0.0)), h(u + vec2(0.0, e.y)) - h(u - vec2(0.0, e.y))) / (4.0 * e * asp) * S / 1.41; // 물이 높아지는 쪽. 가장자리에서 1
      float t = min(1.0, length(g)); g *= t / max(length(g), 1e-5);
      vec2 at = vUv + g * t * (0.2 + 0.9 * S) / asp; at = abs(at); at = 1.0 - abs(1.0 - at); float lod = 1.4 + uSoft * 75.0;
      vec3 c = vec3(0.0); for (int i = 0; i < 5; i++) { float q = float(i) * 2.4, r = 0.011 * sqrt(float(i)); c += textureLod(tBack, at + vec2(cos(q), sin(q)) * r / asp, lod).rgb; } c /= 5.0;
      vec3 here = textureLod(tBack, vUv, 3.5).rgb, wide = textureLod(tBack, vec2(0.5, 0.62), 6.5).rgb;
      float edge = smoothstep(0.45, 1.0, t);
      c = mix(c, here, 0.2) * mix(1.1, 0.66, edge * (0.55 - 0.45 * g.y));                              // 테두리는 어둡게, 위쪽이 더
      c += (wide * 1.1 + here * 0.45) * smoothstep(0.35, 0.95, g.y) * 0.75;                               // 아래쪽 안에 모인 하늘빛
      c += (wide * 1.6 + here * 0.8 + 0.02) * smoothstep(0.3, 0.0, length(g - vec2(0.34, -0.5))) * smoothstep(0.02, 0.06, S) * 0.4; // 왼쪽 위의 반짝임
      s.rgb = mix(s.rgb, c, a);
    }
  }
  gl_FragColor = s;
}` });
    this.q = new FullScreenQuad();
  }
  setSize(w, h) { this.A = w / h; const k = Math.min(0.5, 1280 / Math.max(w, h)), mw = Math.max(2, Math.round(w * k)), mh = Math.max(2, Math.round(h * k)); this.map.setSize(mw, mh); this.mOut.uniforms.uPx.value.set(1 / mw, 1 / mh); const b = Math.min(1, 640 / Math.max(w, h)); this.back.setSize(Math.max(2, Math.round(w * b)), Math.max(2, Math.round(h * b))); this.mBack.uniforms.uPx.value.set(0.5 / (w * b), 0.5 / (h * b)); }
  /** 가운데에서 얼마나 먼가: 가운데 0, 변의 가운데 1, 구석 1.26 */
  edge(x, y) { return Math.cbrt(Math.abs(x / this.A) ** 3 + Math.abs(y) ** 3); }
  /** 가장자리일수록 자주 나오는 자리 하나. 없으면 null */
  spot() { for (let i = 0; i < 14; i++) { const x = rnd(-1, 1) * this.A * 1.02, y = rnd(-1.02, 1.02); if (Math.random() < clamp((this.edge(x, y) - 0.62) / 0.55, 0, 1) ** 1.5) return [x, y]; } return null; }
  make(x, y, r, o) { return { x, y, r, vx: 0, vy: 0, run: 0, wait: 0, a: 0, fade: 0, s: rnd(0, 6.28), crit: rnd(0.028, 0.04), next: rnd(0.04, 0.13), k: 1, sq: rnd(0.8, 1.15), ...o }; }
  /** 물이 보태진다. 가장 큰 크기를 넘으면 흘러내린다 */
  grow(o, r) { o.r = Math.cbrt(o.r ** 3 + r ** 3); if (o.r > RMAX) { o.r = RMAX; o.run = 1; } }
  add(x, y, r) {
    for (const o of this.D) { if (o.fly) continue; const dx = o.x - x, dy = o.y - y, q = (o.r + r) * 1.15; if (dx * dx + dy * dy < q * q) { this.grow(o, r); return; } }
    if (this.D.length < this.n) this.D.push(this.make(x, y, r));
  }
  /** 매 프레임. rain: 비 세기 0~1, open: 우산을 폈나, v: 지금 속도(m/s), yaw·pitch: 보는 방향 */
  step(dt, { rain, open, v, yaw = 0, pitch = 0 }) {
    // 흔들기: 고개가 도는 빠르기의 변화(rad/s²)
    { const d = this.yaw === null ? 0 : Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw)), w = d / Math.max(dt, 1e-3), q = 1 - Math.exp(-dt * 30), w0 = this.w; this.yaw = yaw; this.w += (w - this.w) * q; this.al = (this.w - w0) / Math.max(dt, 1e-3); }
    const D = this.D, B = this.beads; this.v += (v - this.v) * (1 - Math.exp(-dt * 2)); const V = this.v, wet = open ? 0 : rain; if (!D.length && !B.length && wet < 0.02) { this.enabled = false; return; }
    const rate = wet * (2.6 + 1.5 * V ** 1.5) * (1 + 1.2 * Math.max(0, pitch));
    for (this.acc += dt * rate; this.acc >= 1; this.acc--) { const p = this.spot(); if (p) this.add(p[0], p[1], 0.012 + 0.025 * Math.random() ** 1.7); }
    for (this.bacc += dt * rate * 4; this.bacc >= 1; this.bacc--) { const p = this.spot(); if (p && B.length < this.nb) B.push([p[0], p[1], 0.004 + 0.0065 * Math.random() ** 1.6, 0]); }
    if (!wet) for (let n = B.length * dt * (open ? 0.16 : 0.04) + Math.random(); n >= 1 && B.length; n--) B.splice((Math.random() * B.length) | 0, 1); // 마른다
    const al = this.al, shake = Math.max(0, Math.abs(al) / SHAKE - 1); // 고개를 왼쪽으로 채면(yaw +) 방울은 화면 오른쪽으로 밀린다
    if (shake > 0) for (let i = B.length - 1; i >= 0; i--) if (Math.random() < 1 - Math.exp(-dt * shake * 5)) { const b = B.splice(i, 1)[0]; if (D.length < this.n * 2.6) D.push(this.make(b[0], b[1], b[2], { a: 1, fly: 1 })); }
    const wind = clamp((V - 1.6) / 4, 0, 1.4) ** 1.2 * 5; // 걷기에는 없고 자전거에서 세다
    for (const o of D) {
      o.a = Math.min(1, o.a + dt * 6);
      if (!o.fly && shake > 0 && Math.random() < 1 - Math.exp(-dt * shake * (5 + o.r * 260))) o.fly = 1;
      if (o.fly) { // 털린다: 관성으로 미끄러진다. 바깥쪽으로는 잘 날아가고 안쪽으로는 덜 간다. 흔들기가 멎고 느려지면 그 자리에 다시 맺힌다
        const out = al * o.x > 0 ? 2.4 : 0.35, grip = 0.7 + 0.3 * Math.min(1, o.r / 0.02); o.vx = clamp(o.vx + al * 0.2 * out * grip * dt, -8, 8); const d = Math.exp(-dt * (Math.sign(o.vx) === Math.sign(o.x) ? 0.6 : 7)); o.vx *= d; o.vy = o.vy * d - dt * 0.9;
        const st = Math.hypot(o.vx, o.vy) * dt; o.x += o.vx * dt; o.y += o.vy * dt;
        if ((o.next -= st) < 0 && o.r > 0.012) { o.next = rnd(0.2, 0.6); o.r *= 0.98; (this.left ||= []).push([o.x - o.vx * dt * rnd(0.2, 1), o.y + rnd(-0.4, 0.4) * o.r, o.r * rnd(0.16, 0.3)]); } // 지나간 자리에 남는 물
        if (Math.abs(o.x) > this.A * 1.02 + o.r * 2 + Math.abs(o.vx) * 0.05 || o.y < -1.15) o.gone = 1; else if (!shake && Math.hypot(o.vx, o.vy) < 0.25) { if (o.r < 0.011) { o.gone = 1; if (B.length < this.nb) B.push([o.x, o.y, o.r, 0]); } else { o.fly = 0; o.run = 0; } } continue;
      }
      const e = this.edge(o.x, o.y), L = Math.hypot(o.x / this.A, o.y) || 1e-3;
      const fx = (o.x / this.A / L) * wind + (e < 0.8 ? Math.sign(o.x || 1) * (0.8 - e) * 2.2 : 0), fy = (o.y / L) * wind - 1, f = Math.hypot(fx, fy);
      if (wet > 0 && Math.random() < dt * wet * (0.16 + 0.05 * V)) this.grow(o, rnd(0.01, 0.02));
      if (!wet && !o.fade && !o.run && Math.random() < dt * (open ? 0.22 : 0.06)) { if (o.r > 0.02 && Math.random() < 0.6) o.run = 1; else o.fade = 1; }
      if (o.fade && (o.k -= dt * 0.22) < 0.5) o.gone = 1;
      if (!o.run) { if (o.r * o.r * f > o.crit * o.crit) o.run = 1; else { o.vx *= 1 - Math.min(1, dt * 8); o.vy *= 1 - Math.min(1, dt * 8); continue; } }
      if (o.wait > 0) o.wait -= dt; else if (Math.random() < 0.9 * dt) o.wait = rnd(0.12, 0.7); // 가다가 멈칫한다
      const sp = o.wait > 0 ? 0.012 : Math.min(1.5, 0.06 + (o.r / 0.035) ** 2 * 0.2 * f), q = 1 - Math.exp(-dt * 4); o.vx += ((fx / f) * sp - o.vx) * q; o.vy += ((fy / f) * sp - o.vy) * q;
      const st = Math.hypot(o.vx, o.vy) * dt; o.x += o.vx * dt + Math.sin(o.y * 23 + o.s) * st * 0.22; o.y += o.vy * dt; o.r -= st * (e < 0.66 ? 0.05 : 0.011);
      if ((o.next -= st) < 0) { o.next = rnd(0.035, 0.13); (this.left ||= []).push([o.x - o.vx * 0.06, o.y - o.vy * 0.06, o.r * rnd(0.18, 0.42)]); } // 지나간 자리에 작은 방울
      for (let i = B.length - 1; i >= 0; i--) { const dx = B[i][0] - o.x, dy = B[i][1] - o.y; if (dx * dx + dy * dy < o.r * o.r) B.splice(i, 1); } // 잔방울을 쓸고 간다
      for (const b of D) { if (b === o || b.gone || b.fly || (b.run && b.r > o.r)) continue; const dx = b.x - o.x, dy = b.y - o.y, w = (b.r + o.r) * 1.05; if (dx * dx + dy * dy < w * w) { b.gone = 1; this.grow(o, b.r); o.wait = 0; } }
      if (o.r < 0.01) o.gone = 1; else if (o.r * o.r * f < o.crit * o.crit * 0.35) { o.run = 0; o.crit = rnd(0.028, 0.04); }
      if (o.y < -1.12 || o.y > 1.2 || Math.abs(o.x) > this.A * 1.1) o.gone = 1;
    }
    if ((this.tk = (this.tk || 0) + 1) % 6 === 0) for (let i = B.length - 1; i >= 0; i--) for (const o of D) { const dx = B[i][0] - o.x, dy = B[i][1] - o.y, q = o.r * 1.15; if (dx * dx + dy * dy < q * q) { B.splice(i, 1); break; } } // 큰 방울에 닿은 잔방울은 합쳐진다
    this.D = D.filter(o => !o.gone); if (this.left) { for (const [x, y, r] of this.left) { if (r < 0.0115) { if (B.length < this.nb) B.push([x, y, Math.max(0.004, r), 0]); } else if (this.D.length < this.n) this.D.push(this.make(x, y, r, { a: 1, fade: this.edge(x, y) < 0.7 ? 1 : 0 })); } this.left = null; }
    this.enabled = !this.hide && (this.D.length > 0 || B.length > 0);
  }
  /** 다 닦는다 */
  wipe() { this.D = []; this.beads = []; this.enabled = false; }
  render(r, write, read) {
    const a = this.a.array, bb = this.b.array, K = 1.42; let i = 0; const put = (x, y, R, h, tx = 0, ty = 0) => { if (i < this.M) { a.set([x, y, R, h], i * 4); bb.set([tx, ty], i * 2); i++; } }; // 언덕 반지름 = 보이는 반지름 × 1.42
    for (const b of this.beads) put(b[0], b[1], b[2] * K, 1);
    for (const o of this.D) {
      const h = Math.max(0, o.k) * (0.4 + 0.6 * o.a), R = o.r * K, sp = Math.hypot(o.vx, o.vy), l = sp < 0.03 ? 0 : o.fly ? Math.min(0.34, sp * 0.055, o.r * 14) : Math.min(o.r * 1.5, sp * 0.16); // 움직이면 뒤로 늘어난다
      put(o.x, o.y, R * (o.fly ? Math.max(0.62, 1 - sp * 0.06) : 1), h, l ? (-o.vx / sp) * l : 0, l ? (-o.vy / sp) * l : 0); if (!o.run && !o.fly) put(o.x + Math.cos(o.s) * o.r * 0.36, o.y + Math.sin(o.s) * o.r * 0.36 * o.sq, R * 0.55, h * 0.28);
    }
    this.b.clearUpdateRanges(); this.b.addUpdateRange(0, i * 2); this.b.needsUpdate = true;
    this.a.clearUpdateRanges(); this.a.addUpdateRange(0, i * 4); this.a.needsUpdate = true; this.g.instanceCount = i;
    const cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(), auto = r.autoClear; r.autoClear = false; const U = this.mOut.uniforms;
    this.m.uniforms.uA.value = U.uA.value = this.A; U.uSoft.value = 0.0105 * Math.min(3.2, ((this.mm || 20) / 20) ** 0.8);
    r.setRenderTarget(this.map); r.setClearColor(0x000000, 0); r.clear(true, false, false); r.render(this.scene, this.cam); r.setClearColor(cc, ca);
    this.mBack.uniforms.tS.value = read.texture; this.q.material = this.mBack; r.setRenderTarget(this.back); this.q.render(r);
    U.tS.value = read.texture; this.q.material = this.mOut; r.setRenderTarget(this.renderToScreen ? null : write); this.q.render(r); r.autoClear = auto;
  }
  dispose() { this.map.dispose(); this.back.dispose(); this.q.dispose(); }
}
