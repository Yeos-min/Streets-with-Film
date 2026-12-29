// 창유리의 빗방울(2026-12-13, 예오스: 창문 물 표현은 기존에 쓰던 물 표현을 참고).
// 거리의 투명 우산(dusk/player/umbrella.js)과 같은 방법·같은 셰이더다: 잔방울은 지도(GPU)에 쌓고, 큰 방울만 CPU가 하나씩 움직이며
// 지나간 길의 잔방울을 지우고 물길을 남긴다. 방울 안에는 뒤의 장면(창밖)이 거꾸로 비친다.
// 우산 코드에서 내보낸 것을 그대로 쓴다: Stamps(지도에 찍기), HILL(방울 모양), noise(얼룩), RMAX, waterGLSL(물방울 셰이더).
// 우산과 다른 점(Claude가 정했다, 예오스 결정 아님): 판이 평평하고 곧게 서 있어서 방울은 늘 아래로 흐른다. 우산의 움직임에서 오는 힘과
// 끝에서 떨어지는 물은 없다. 방울 수·잔방울 양은 유리 넓이에 맞춰 늘렸다(우산 1㎡ 기준). 바닥 끝에 닿은 방울은 사라진다.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { Stamps, HILL, noise, RMAX, waterGLSL } from '../dusk/player/umbrella.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const VS = 'varying vec2 vUv; varying vec3 vN, vV; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = w.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w; }';

/** 유리 한 장: 가운데 center(three), 가로 W·세로 H(m), rotY(판을 세로축으로 돌린 각) */
class Pane {
  constructor({ center, W, H, rotY = 0, N, NB, limit, shared }) {
    Object.assign(this, { W, H, limit, area: W * H });
    this.MAPW = Math.max(W, H) * 1.02;
    const map = (n, type) => new THREE.WebGLRenderTarget(n, n, { depthBuffer: false, minFilter: THREE.LinearFilter, type });
    this.small = map(N, THREE.UnsignedByteType); this.big = map(NB, THREE.HalfFloatType);
    const max = { blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }, add = { ...max, blendEquation: THREE.AddEquation };
    this.sDot = new Stamps(1200, HILL(0), max); this.sPath = new Stamps(3000, HILL(1), max); this.sBig = new Stamps(3800, HILL(0), add);
    this.sWipe = new Stamps(3000, 'void main() { float q = 1.0 - dot(vP, vP); if (q <= 0.0) discard; float a = smoothstep(0.0, 0.55, q); gl_FragColor = vec4(a, a, 0.0, 0.0); }', { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcColorFactor });
    for (const s of [this.sDot, this.sPath, this.sBig, this.sWipe]) s.mesh.material.uniforms.uW.value = this.MAPW; // 우산 지도 대신 이 유리의 지도 크기
    this.drops = []; this.full = false; this.dry = 0; this.ready = false;
    const G = this.G = Math.ceil(this.MAPW / 0.02); this.head = new Int16Array(G * G); this.link = new Int16Array(limit + 8);
    // 유리 판: uv = 지도 자리
    const g = new THREE.PlaneGeometry(W, H), uv = g.attributes.uv, p = g.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / this.MAPW + 0.5, p.getY(i) / this.MAPW + 0.5);
    this.U = { ...shared, tBig: { value: this.big.texture }, tSmall: { value: this.small.texture }, uPx: { value: 1 / N } };
    const { HEAD, WATER } = waterGLSL(this.MAPW);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: this.U, vertexShader: VS, transparent: true, toneMapped: false, fragmentShader: HEAD + WATER }));
    this.mesh.position.copy(center); this.mesh.rotation.y = rotY; this.mesh.renderOrder = 2; this.mesh.frustumCulled = false;
  }
  /** 방울 움직임(m, 초). 우산(sim)의 식을 평평하게 선 유리에 맞춘 것 */
  sim(dt, rain) {
    const D = this.drops, c = this.sDot, w = this.sWipe, path = this.sPath, wd = this.W / 2, hd = this.H / 2, A = this.area;
    const lump = r => Array.from({ length: Math.random() < 0.45 ? 2 : 1 }, () => { const a = rnd(0, 6.283), d = r * rnd(0.55, 1.15); return [Math.cos(a) * d, Math.sin(a) * d, r * rnd(0.4, 0.8)]; });
    const put = (x, y, r) => { w.add(x, y, r * 1.1); for (const b of D) { const q = (r + b.r) * 0.8, bx = b.x - x, by = b.y - y; if (bx < q && bx > -q && bx * bx + by * by < q * q) { b.r = Math.cbrt(b.r ** 3 + r ** 3); return; } } if (D.length < this.limit) D.push({ x, y, r, v: 0, run: 0, wait: 0, turn: 0, crit: rnd(0.0038, 0.0056), lump: lump(r), tail: [], next: rnd(0.003, 0.012), born: 1, len: rnd(0, 1) }); };
    const any = () => [rnd(-wd, wd) * 0.99, rnd(-hd, hd) * 0.99], fine = () => 0.00055 + 0.0017 * Math.random() ** 2.6, mid = () => 0.0015 + 0.0042 * Math.random() ** 2.1;
    if (!this.full && rain > 0.3) { this.full = true; this.fill = Math.ceil(11 * A); for (let i = 0; i < this.limit * 0.8; i++) put(...any(), mid()); }
    if (this.fill > 0) { this.fill--; for (let i = 0; i < 1150; i++) c.add(...any(), fine()); }
    for (let n = 260 * A * dt * rain + Math.random() * rain; n >= 1; n--) c.add(...any(), fine());
    for (let n = this.limit * 0.12 * dt * rain + Math.random() * rain; n >= 1; n--) put(...any(), mid());
    for (let n = (7 * A * dt + Math.random()) * rain; n >= 1; n--) for (let k = 0; k < 12; k++) { const o = D[(Math.random() * D.length) | 0]; if (o && !o.run && o.r > 0.0022) { o.r = Math.max(o.r, o.crit) * rnd(1.05, 1.3); o.run = 1; break; } }
    const G = this.G, cell = v => Math.max(1, Math.min(G - 2, ((v / this.MAPW + 0.5) * G) | 0)), head = this.head.fill(-1), link = this.link;
    for (let i = 0; i < D.length; i++) { const k = cell(D[i].y) * G + cell(D[i].x); link[i] = head[k]; head[k] = i; }
    const fx = 0, fy = -9.8, f = 9.8, big = 0.0058; // 곧게 선 유리: 중력이 그대로 아래로
    for (const o of D) {
      if (o.gone) continue;
      const hold = o.crit * o.crit * 3.9; o.born = Math.max(0, o.born - dt * 9);
      if (!o.run) { if (Math.random() < 0.5 * dt) o.r = Math.cbrt(o.r ** 3 + rnd(0.0012, 0.0024) ** 3); if (o.r > big || o.r * o.r * f > hold) o.run = 1; continue; }
      if (o.wait > 0) o.wait -= dt; else if (Math.random() < 0.9 * dt) o.wait = rnd(0.1, 0.7); // 가다가 멈칫한다
      const want = o.wait > 0 ? 0.006 : Math.min(0.95, 0.05 + (o.r / 0.005) ** 2 * f * 0.043); o.v += (want - o.v) * (1 - Math.exp(-dt * (want > o.v ? 4 + f * 0.4 : 9)));
      o.turn += (-o.turn * 3 + rnd(-1, 1) * 10 * Math.min(1, o.v * 8)) * Math.min(dt, 0.033); const a = Math.atan2(fy, fx) + Math.max(-0.6, Math.min(0.6, o.turn)), st = o.v * dt, dx = Math.cos(a) * st, dy = Math.sin(a) * st, m = Math.min(18, Math.ceil(st / (o.r * 0.22)));
      for (let k = 1; k <= m; k++) { const x = o.x + (dx * k) / m, y = o.y + (dy * k) / m; w.add(x, y, o.r * 0.95); path.add(x - Math.cos(a) * o.r * 0.5, y - Math.sin(a) * o.r * 0.5, o.r * (0.4 + 0.07 * Math.sin((o.len + (st * k) / m) * 190) + 0.05 * Math.sin((o.len + (st * k) / m) * 71))); } o.len += st;
      o.x += dx; o.y += dy; o.r = Math.cbrt(Math.max(1e-10, o.r ** 3 - 0.022 * o.r ** 2 * st));
      o.gap = (o.gap || 0) + st; if (o.gap > o.r * 0.55) { o.gap = 0; o.tail.unshift([o.x, o.y]); o.tail.length = Math.min(o.tail.length, 5); }
      if ((o.next -= st) < 0) { c.add(o.x - Math.cos(a) * o.r * 1.9 + rnd(-1, 1) * o.r * 0.4, o.y - Math.sin(a) * o.r * 1.9 + rnd(-1, 1) * o.r * 0.4, o.r * rnd(0.16, 0.42)); o.next = rnd(0.004, 0.022); }
      for (const l of o.lump) { const k = Math.exp(-dt * 5); l[0] *= k; l[1] *= k; }
      const X = cell(o.x), Y = cell(o.y);
      for (let k = 0; k < 9; k++) for (let i = head[(Y - 1 + ((k / 3) | 0)) * G + X - 1 + (k % 3)]; i >= 0; i = link[i]) { const b = D[i]; if (b === o || b.gone || o.gone) continue; const bx = b.x - o.x, by = b.y - o.y, q = (o.r + b.r) * 0.95; if (bx * bx + by * by > q * q) continue; b.gone = 1; o.lump = [[bx, by, b.r * 0.9], ...o.lump].slice(0, 3); o.r = Math.min(0.0066, Math.cbrt(o.r ** 3 + b.r ** 3)); }
      if (o.r * o.r * Math.max(f, 3) < hold * 0.38) { o.run = 0; o.v = 0; o.crit = rnd(0.0038, 0.0056); o.lump = lump(o.r); }
      if (o.y < -hd || Math.abs(o.x) > wd) o.gone = 1; // 유리 밖(아래 틀)으로 나갔다
    }
    this.drops = D.filter(o => !o.gone);
    const B = this.sBig;
    for (const o of this.drops) { const h = o.r * (o.lump.length ? 0.88 : 1) * (1 + 0.35 * o.born); B.add(o.x, o.y, h); for (const l of o.lump) B.add(o.x + l[0], o.y + l[1], l[2] * (o.run ? 0.7 : 1)); if (o.run) o.tail.forEach((p, i) => B.add(p[0], p[1], o.r * (0.66 - i * 0.07))); }
  }
  /** 물방울 지도 한 번 그리기(우산 step과 같다) */
  step(r, dt, rain, cam2, q, mDry) {
    this.sim(dt, rain); const cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(), auto = r.autoClear; r.autoClear = false; r.setClearColor(0, 0);
    r.setRenderTarget(this.small); if (!this.ready) { r.clear(); this.ready = true; }
    if ((this.dry += dt) > 0.055) { this.dry = 0; q.material = mDry; q.render(r); }
    for (const s of [this.sWipe, this.sDot, this.sPath]) if (s.flush()) r.render(s.scene, cam2);
    r.setRenderTarget(this.big); r.clear(); this.sBig.flush(); r.render(this.sBig.scene, cam2); r.setClearColor(cc, ca); r.autoClear = auto;
  }
}

export class WindowRainPass extends Pass {
  /** panes: [{ center: Vector3, W, H, rotY }], quality: high|mid|low */
  constructor({ camera, panes, quality }) {
    super(); this.camera = camera; this.needsSwap = true; this.rain = 1; this.last = 0; this.manual = false;
    const hi = quality === 'high', lo = quality === 'low';
    this.back = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.shared = { tS: { value: null }, tBack: { value: this.back.texture }, tN: { value: noise() }, uRes: { value: new THREE.Vector2(1, 1) }, uK: { value: 0.3 } };
    this.scene = new THREE.Scene();
    this.panes = panes.map(p => { const big = p.W * p.H > 3; const pane = new Pane({ ...p, N: big ? (hi ? 2048 : 1536) : (hi ? 1536 : 1024), NB: big ? (hi ? 2048 : 1024) : 1024, limit: Math.round(p.W * p.H * (hi ? 150 : lo ? 70 : 100)), shared: this.shared }); this.scene.add(pane.mesh); return pane; });
    this.cam2 = new THREE.OrthographicCamera(); this.q = new FullScreenQuad();
    this.mDry = new THREE.ShaderMaterial({ vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'void main() { gl_FragColor = vec4(0.0, 0.0, 2.0 / 255.0, 0.0); }', blending: THREE.CustomBlending, blendEquation: THREE.ReverseSubtractEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
    this.mCopy = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'uniform sampler2D tS, tD; varying vec2 vUv; void main() { gl_FragColor = texture2D(tS, vUv); gl_FragDepth = texture2D(tD, vUv).r; }', uniforms: { tS: { value: null }, tD: { value: null } }, depthFunc: THREE.AlwaysDepth, toneMapped: false });
    this.mBack = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'uniform sampler2D tS; varying vec2 vUv; void main() { gl_FragColor = vec4(min(texture2D(tS, vUv).rgb, vec3(12.0)), 1.0); }', uniforms: { tS: { value: null } }, depthTest: false, depthWrite: false, toneMapped: false });
    this.pending = 0;
  }
  setSize(w, h) { this.shared.uRes.value.set(w, h); const k = Math.min(1, 640 / Math.max(w, h)); this.back.setSize(Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k))); }
  /** 확인용: 화면 없이 시간을 흘린다(캡처 전에 방울을 쌓아 둔다) */
  advance(r, sec, step = 1 / 30) { for (let t = 0; t < sec; t += step) for (const p of this.panes) p.step(r, step, this.rain, this.cam2, this.q, this.mDry); }
  render(r, write, read) {
    const now = performance.now(), dt = Math.min(0.05, Math.max(0.001, (now - this.last) / 1000)); this.last = now; const auto = r.autoClear; r.autoClear = false;
    if (!this.manual) for (const p of this.panes) p.step(r, dt, this.rain, this.cam2, this.q, this.mDry);
    this.mBack.uniforms.tS.value = read.texture; this.q.material = this.mBack; r.setRenderTarget(this.back); this.q.render(r);
    this.mCopy.uniforms.tS.value = this.shared.tS.value = read.texture; this.mCopy.uniforms.tD.value = read.depthTexture;
    this.shared.uK.value = 0.5 * Math.min(1.5, 0.6 / Math.tan((this.camera.fov * Math.PI) / 360)); // 우산과 같은 굴절 세기
    r.setRenderTarget(this.renderToScreen ? null : write); r.clear(false, true, true); this.q.material = this.mCopy; this.q.render(r); r.render(this.scene, this.camera);
    r.autoClear = auto;
  }
  dispose() { this.back.dispose(); for (const p of this.panes) { p.small.dispose(); p.big.dispose(); } }
}
