// 「차 안 시점」의 유리 빗방울과 와이퍼(2026-12-16, 예오스: 차 유리에 맺히는 빗방울 표현이 중요하다. 우산과 같은).
// 방 창문(room/glass.js)과 같은 방법·같은 셰이더다: 우산 코드(player/umbrella.js)가 내보낸 Stamps·HILL·noise·waterGLSL을 그대로 쓴다.
// 다른 점: 유리가 차 모델의 휜 앞유리·옆유리 그대로다. 방울은 유리 기울기만큼의 중력과 맞바람을 같이 받는다(서 있으면 아래로, 달리면 앞유리는 거의 멈추고 옆유리는 뒤로 비스듬히).
// 와이퍼는 두 개. 지나간 자리의 잔방울과 큰 방울을 쓸어 낸다. 비가 약할수록 오래 쉬고, 그치면 멈춘다. 오른쪽 핸들이라 왼쪽으로 누워 있다가 오른쪽으로 일어선다.
// 방울 양, 바람 세기, 와이퍼의 자리·길이·빠르기는 Claude가 정했다(예오스 결정 아님).
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { Stamps, HILL, noise, waterGLSL } from '../player/umbrella.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const VS = 'varying vec2 vUv; varying vec3 vN, vV; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = w.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w; }';
const WIPE = { r0: 0.13, r1: 0.6, rest: 3.07, up: 1.45, go: 0.6, back: 0.8, at: [[0.47, -0.4], [-0.15, -0.4]] }; // 날의 안쪽·바깥쪽 반지름(m), 누운 각·선 각, 올라가기·내려오기(초. 녹음한 와이퍼 소리와 같은 박자), 축의 자리(유리 위 좌표 m)

/** 유리 한 장. geo: 차 좌표의 유리 면. U 가로(오른쪽), V 위쪽(유리를 따라) */
class Pane {
  constructor({ geo, U, N, NB, perM2, shared, rainK }) {
    this.rainK = rainK; const p = geo.attributes.position, box = new THREE.Box3().setFromBufferAttribute(p), O = this.O = box.getCenter(new THREE.Vector3()), n = new THREE.Vector3(), v = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), a = new THREE.Vector3(), I = geo.index;
    for (let i = 0; i < I.count; i += 3) { a.fromBufferAttribute(p, I.getX(i)); e1.fromBufferAttribute(p, I.getX(i + 1)).sub(a); e2.fromBufferAttribute(p, I.getX(i + 2)).sub(a); v.crossVectors(e1, e2); if (v.dot(n) < 0) v.negate(); n.add(v); }
    n.normalize(); this.U3 = U.clone().addScaledVector(n, -U.dot(n)).normalize(); this.V3 = new THREE.Vector3().crossVectors(n, this.U3); if (this.V3.y < 0) this.V3.negate(); this.n3 = n;
    let w = 0, h = 0; const uv = new Float32Array(p.count * 2), rows = []; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).sub(O); const x = v.dot(this.U3), y = v.dot(this.V3); uv[i * 2] = x; uv[i * 2 + 1] = y; w = Math.max(w, Math.abs(x)); h = Math.max(h, Math.abs(y)); rows.push([x, y, v.dot(n)]); }
    this.W = w * 2; this.H = h * 2; const area = this.area = this.W * this.H, MAPW = this.MAPW = Math.max(this.W, this.H) * 1.02; this.limit = Math.round(area * perM2); this.fit(rows);
    for (let i = 0; i < uv.length; i++) uv[i] = uv[i] / MAPW + 0.5; const g = (this.geo = geo.clone()); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const map = (k, type) => new THREE.WebGLRenderTarget(k, k, { depthBuffer: false, minFilter: THREE.LinearFilter, type }); this.small = map(N, THREE.UnsignedByteType); this.big = map(NB, THREE.HalfFloatType);
    const max = { blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }, add = { ...max, blendEquation: THREE.AddEquation };
    this.sDot = new Stamps(1400, HILL(0), max); this.sPath = new Stamps(3000, HILL(1), max); this.sBig = new Stamps(3800, HILL(0), add);
    this.sWipe = new Stamps(4500, 'void main() { float q = 1.0 - dot(vP, vP); if (q <= 0.0) discard; float a = smoothstep(0.0, 0.55, q); gl_FragColor = vec4(a, a, 0.0, 0.0); }', { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcColorFactor });
    for (const s of [this.sDot, this.sPath, this.sBig, this.sWipe]) s.mesh.material.uniforms.uW.value = MAPW;
    this.drops = []; this.full = false; this.dry = 0; this.ready = false; const G = (this.G = Math.ceil(MAPW / 0.02)); this.head = new Int16Array(G * G); this.link = new Int16Array(this.limit + 8);
    const { HEAD, WATER } = waterGLSL(MAPW), uni = { ...shared, tBig: { value: this.big.texture }, tSmall: { value: this.small.texture }, uPx: { value: 1 / N } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: uni, vertexShader: VS, transparent: true, toneMapped: false, fragmentShader: HEAD + WATER })); this.mesh.renderOrder = 2; this.mesh.frustumCulled = false;
  }
  /** 휜 유리의 높이를 이차식으로 맞춘다(와이퍼가 유리 면을 따라가게) */
  fit(rows) {
    const B = r => [1, r[0], r[1], r[0] * r[0], r[1] * r[1], r[0] * r[1]], M = Array.from({ length: 6 }, () => new Float64Array(7));
    for (const r of rows) { const b = B(r); for (let i = 0; i < 6; i++) { for (let j = 0; j < 6; j++) M[i][j] += b[i] * b[j]; M[i][6] += b[i] * r[2]; } } for (let i = 0; i < 6; i++) M[i][i] += 1e-9;
    for (let i = 0; i < 6; i++) { let k = i; for (let j = i + 1; j < 6; j++) if (Math.abs(M[j][i]) > Math.abs(M[k][i])) k = j; [M[i], M[k]] = [M[k], M[i]]; for (let j = 0; j < 6; j++) if (j !== i) { const f = M[j][i] / M[i][i]; for (let c = i; c < 7; c++) M[j][c] -= f * M[i][c]; } }
    const K = M.map((r, i) => r[6] / r[i]); this.hAt = (x, y) => K[0] + K[1] * x + K[2] * y + K[3] * x * x + K[4] * y * y + K[5] * x * y;
  }
  /** 유리 위 (x, y)의 차 좌표. out: 유리에서 바깥으로 띄우는 거리 */
  at(x, y, out, v) { return v.copy(this.O).addScaledVector(this.U3, x).addScaledVector(this.V3, y).addScaledVector(this.n3, this.hAt(x, y) + out * this.side); }
  sim(dt, rain, v) {
    const D = this.drops, c = this.sDot, w = this.sWipe, path = this.sPath, wd = this.W / 2, hd = this.H / 2, A = this.area; rain *= this.rainK(v);
    // 옆유리·뒷유리(2026-12-17, 예오스: 옆유리 빗물이 정적이다): 달릴수록 방울이 덜 붙어 있고(cf), 흐르는 방울이 많아지고(go), 잔방울이 빨리 갈린다. 바람에 밀려 뒤로 비스듬히 흐른다
    const side = !this.out, sp = side ? Math.min(1.3, v / 8) : 0, cf = 1 - 0.5 * Math.min(1, sp), go = 1 + 7 * sp;
    const lump = r => Array.from({ length: Math.random() < 0.45 ? 2 : 1 }, () => { const a = rnd(0, 6.283), d = r * rnd(0.55, 1.15); return [Math.cos(a) * d, Math.sin(a) * d, r * rnd(0.4, 0.8)]; });
    const put = (x, y, r) => { w.add(x, y, r * 1.1); for (const b of D) { const q = (r + b.r) * 0.8, bx = b.x - x, by = b.y - y; if (bx < q && bx > -q && bx * bx + by * by < q * q) { b.r = Math.cbrt(b.r ** 3 + r ** 3); return; } } if (D.length < this.limit) D.push({ x, y, r, v: 0, run: 0, wait: 0, turn: 0, crit: rnd(0.0038, 0.0056), lump: lump(r), tail: [], next: rnd(0.003, 0.012), born: 1, len: rnd(0, 1) }); };
    const any = () => [rnd(-wd, wd) * 0.99, rnd(-hd, hd) * 0.99], fine = () => 0.00055 + 0.0017 * Math.random() ** 2.6, mid = () => 0.0015 + 0.0042 * Math.random() ** 2.1;
    if (!this.full && rain > 0.1) { this.full = true; this.fill = Math.ceil(11 * A); for (let i = 0; i < this.limit * 0.8; i++) put(...any(), mid()); }
    if (this.fill > 0) { this.fill--; for (let i = 0; i < 1150; i++) c.add(...any(), fine()); }
    for (let n = 420 * A * dt * rain + Math.random() * rain; n >= 1; n--) c.add(...any(), fine());
    for (let n = this.limit * 0.2 * dt * rain + Math.random() * rain; n >= 1; n--) put(...any(), mid());
    for (let n = 7 * A * dt * rain * go + Math.random() * (side ? 1 : rain); n >= 1; n--) for (let k = 0; k < 12; k++) { const o = D[(Math.random() * D.length) | 0]; if (o && !o.run && o.r > 0.0022 * (0.6 + 0.4 * cf)) { o.r = Math.max(o.r, o.crit * cf) * rnd(1.05, 1.3); o.run = 1; break; } }
    const G = this.G, cell = q => Math.max(1, Math.min(G - 2, ((q / this.MAPW + 0.5) * G) | 0)), head = this.head.fill(-1), link = this.link; for (let i = 0; i < D.length; i++) { const k = cell(D[i].y) * G + cell(D[i].x); link[i] = head[k]; head[k] = i; }
    const wind = (side ? 0.17 : 0.1) * v * v, fx = -9.8 * this.U3.y - wind * this.U3.x, fy = -9.8 * this.V3.y - wind * this.V3.x, big = 0.0058; // 차 좌표의 앞이 +x: 바람은 -x로 분다
    for (const o of D) {
      if (o.gone) continue; const ox = fx + this.out * o.x * wind * 0.5, f = Math.max(0.3, Math.hypot(ox, fy)), hold = o.crit * o.crit * 3.9 * cf * cf; o.born = Math.max(0, o.born - dt * 9);
      if (!o.run) { if (Math.random() < 0.5 * dt) o.r = Math.cbrt(o.r ** 3 + rnd(0.0012, 0.0024) ** 3); if (o.r > big || o.r * o.r * f > hold) o.run = 1; continue; }
      if (o.wait > 0) o.wait -= dt; else if (Math.random() < 0.9 * dt) o.wait = rnd(0.1, 0.7);
      const want = o.wait > 0 ? 0.006 : Math.min(0.95, 0.05 + (o.r / 0.005) ** 2 * f * 0.043); o.v += (want - o.v) * (1 - Math.exp(-dt * (want > o.v ? 4 + f * 0.4 : 9)));
      o.turn += (-o.turn * 3 + rnd(-1, 1) * 10 * Math.min(1, o.v * 8)) * Math.min(dt, 0.033); const a = Math.atan2(fy, ox) + Math.max(-0.6, Math.min(0.6, o.turn)), st = o.v * dt, dx = Math.cos(a) * st, dy = Math.sin(a) * st, m = Math.min(18, Math.ceil(st / (o.r * 0.22)));
      for (let k = 1; k <= m; k++) { const x = o.x + (dx * k) / m, y = o.y + (dy * k) / m; w.add(x, y, o.r * 0.95); path.add(x - Math.cos(a) * o.r * 0.5, y - Math.sin(a) * o.r * 0.5, o.r * (0.4 + 0.07 * Math.sin((o.len + (st * k) / m) * 190) + 0.05 * Math.sin((o.len + (st * k) / m) * 71))); } o.len += st;
      o.x += dx; o.y += dy; o.r = Math.cbrt(Math.max(1e-10, o.r ** 3 - 0.022 * o.r ** 2 * st));
      o.gap = (o.gap || 0) + st; if (o.gap > o.r * 0.55) { o.gap = 0; o.tail.unshift([o.x, o.y]); o.tail.length = Math.min(o.tail.length, 5); }
      if ((o.next -= st) < 0) { c.add(o.x - Math.cos(a) * o.r * 1.9 + rnd(-1, 1) * o.r * 0.4, o.y - Math.sin(a) * o.r * 1.9 + rnd(-1, 1) * o.r * 0.4, o.r * rnd(0.16, 0.42)); o.next = rnd(0.004, 0.022); }
      for (const l of o.lump) { const k = Math.exp(-dt * 5); l[0] *= k; l[1] *= k; }
      const X = cell(o.x), Y = cell(o.y);
      for (let k = 0; k < 9; k++) for (let i = head[(Y - 1 + ((k / 3) | 0)) * G + X - 1 + (k % 3)]; i >= 0; i = link[i]) { const b = D[i]; if (b === o || b.gone || o.gone) continue; const bx = b.x - o.x, by = b.y - o.y, q = (o.r + b.r) * 0.95; if (bx * bx + by * by > q * q) continue; b.gone = 1; o.lump = [[bx, by, b.r * 0.9], ...o.lump].slice(0, 3); o.r = Math.min(0.0066, Math.cbrt(o.r ** 3 + b.r ** 3)); }
      if (o.r * o.r * Math.max(f, 3) < hold * 0.38) { o.run = 0; o.v = 0; o.crit = rnd(0.0038, 0.0056); o.lump = lump(o.r); }
      if (Math.abs(o.y) > hd || Math.abs(o.x) > wd) o.gone = 1;
    }
    this.wipe?.(dt); this.drops = D.filter(o => !o.gone); const B = this.sBig;
    for (const o of this.drops) { const h = o.r * (o.lump.length ? 0.88 : 1) * (1 + 0.35 * o.born); B.add(o.x, o.y, h); for (const l of o.lump) B.add(o.x + l[0], o.y + l[1], l[2] * (o.run ? 0.7 : 1)); if (o.run) o.tail.forEach((p, i) => B.add(p[0], p[1], o.r * (0.66 - i * 0.07))); }
  }
  step(r, dt, rain, v, cam2, q, mDry) {
    this.sim(dt, rain, v); const cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(), auto = r.autoClear; r.autoClear = false; r.setClearColor(0, 0);
    r.setRenderTarget(this.small); if (!this.ready) { r.clear(); this.ready = true; }
    if ((this.dry += dt * (this.out ? 1 : 1 + 0.35 * v)) > 0.055) { this.dry = 0; q.material = mDry; q.render(r); }
    for (const s of [this.sWipe, this.sDot, this.sPath]) if (s.flush()) r.render(s.scene, cam2);
    r.setRenderTarget(this.big); r.clear(); this.sBig.flush(); r.render(this.sBig.scene, cam2); r.setClearColor(cc, ca); r.autoClear = auto;
  }
}

export class CabGlassPass extends Pass {
  /** front·left·right·rear(뒷유리, 뒷문 왼쪽·오른쪽): 유리 면(차 좌표, 앞 +x, 위 +y, 오른쪽 +z). group의 자리를 부르는 쪽이 차에 맞춘다 */
  constructor({ camera, front, left = null, right = null, rear = [], quality, wipe }) {
    super(); const WP = (this.wp = { ...WIPE, ...wipe }); void WP; this.camera = camera; this.needsSwap = true; this.enabled = false; this.rain = 1; this.v = 0; this.last = 0; const hi = quality === 'high', lo = quality === 'low';
    this.back = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.shared = { tS: { value: null }, tBack: { value: this.back.texture }, tN: { value: noise() }, uRes: { value: new THREE.Vector2(1, 1) }, uK: { value: 0.3 } };
    this.scene = new THREE.Scene(); this.group = new THREE.Group(); this.group.matrixAutoUpdate = false; this.scene.add(this.group);
    const Z = hi ? [2048, 2048, 1024] : lo ? [768, 384, 384] : [1024, 512, 512]; // 그림판 크기(2026-12-17, 예오스: 폰에서 느리다): 앞유리 잔방울, 앞유리 큰 방울, 나머지 유리
    const mk = (geo, U, big, rainK, out) => { const p = new Pane({ geo, U, N: big ? Z[0] : Z[2], NB: big ? Z[1] : Z[2], perM2: hi ? 300 : lo ? 140 : 210, shared: this.shared, rainK }); p.out = out; p.side = 1; this.group.add(p.mesh); return p; };
    const R = new THREE.Vector3(0, 0, 1), F = new THREE.Vector3(1, 0, 0); this.front = mk(front, R, true, v => 0.65 + 0.06 * v, 1); this.panes = [this.front, ...[left, right].filter(Boolean).map(g => mk(g, F, false, v => 0.45 + 0.06 * v, 0)), ...rear.filter(Boolean).map((g, i) => mk(g, i ? F : R, false, v => 0.45 + (i ? 0.06 : 0.03) * v, 0))];
    this.frus = new THREE.Frustum(); this.ball = new THREE.Sphere(); this.pv = new THREE.Matrix4();
    if (this.front.n3.y < 0) this.front.side = -1; // 바깥쪽은 위를 보는 쪽
    this.wipers(); this.cam2 = new THREE.OrthographicCamera(); this.q = new FullScreenQuad();
    const vs = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
    this.mDry = new THREE.ShaderMaterial({ vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'void main() { gl_FragColor = vec4(0.0, 0.0, 2.0 / 255.0, 0.0); }', blending: THREE.CustomBlending, blendEquation: THREE.ReverseSubtractEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
    this.mCopy = new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: 'uniform sampler2D tS, tD; varying vec2 vUv; void main() { gl_FragColor = texture2D(tS, vUv); gl_FragDepth = texture2D(tD, vUv).r; }', uniforms: { tS: { value: null }, tD: { value: null } }, depthFunc: THREE.AlwaysDepth, toneMapped: false });
    this.mBack = new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: 'uniform sampler2D tS; varying vec2 vUv; void main() { gl_FragColor = vec4(min(texture2D(tS, vUv).rgb, vec3(12.0)), 1.0); }', uniforms: { tS: { value: null } }, depthTest: false, depthWrite: false, toneMapped: false });
  }
  /** 와이퍼: 각 하나(wa)로 두 개가 같이 움직인다 */
  wipers() {
    const WIPE = this.wp, P = this.front, S = 10, W = (this.W = { t: 0, a: WIPE.rest, was: WIPE.rest, wait: 0.6, dir: 0 }), mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, toneMapped: false, uniforms: { tBack: this.shared.tBack, uRes: this.shared.uRes }, vertexShader: 'attribute float aT; varying float vT; void main() { vT = aT; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform sampler2D tBack; uniform vec2 uRes; varying float vT; void main() { vec3 w = textureLod(tBack, vec2(0.5, 0.7), 7.0).rgb; gl_FragColor = vec4(w * mix(0.05, 0.3, vT) + 0.002, 1.0); }' });
    this.bars = WIPE.at.map(() => { const g = new THREE.BufferGeometry(), n = S + 1; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 2 * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aT', new THREE.BufferAttribute(Float32Array.from({ length: n * 4 }, (_, i) => (i % 2 ? 1 : 0)), 1)); const I = []; for (let b = 0; b < 2; b++) for (let i = 0; i < S; i++) { const k = (b * n + i) * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } g.setIndex(I); const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 1; this.group.add(m); return g; });
    const v = new THREE.Vector3(), draw = () => this.bars.forEach((g, b) => { // 날(유리에 붙은 검은 줄)과 팔(조금 띄운 줄)
      const [px, py] = WIPE.at[b], c = Math.cos(W.a), s = Math.sin(W.a), a = g.attributes.position; let k = 0;
      for (const [r0, r1, w0, w1, out] of [[WIPE.r0, WIPE.r1, 0.0055, 0.0055, 0.006], [0, WIPE.r1 * 0.62, 0.008, 0.004, 0.022]]) for (let i = 0; i <= S; i++) { const r = r0 + ((r1 - r0) * i) / S, w = w0 + ((w1 - w0) * i) / S; for (const d of [-1, 1]) { P.at(px + c * r - s * w * d, py + s * r + c * w * d, out, v); a.setXYZ(k++, v.x, v.y, v.z); } } a.needsUpdate = true;
    });
    P.wipe = dt => {
      const rain = this.rain; W.was = W.a;
      if (!W.dir) { if ((W.wait -= dt * (rain > 0.05 ? 0.35 + 0.65 * rain : 0)) < 0) { W.dir = 1; W.t = 0; this.onWipe?.(); } }
      else { W.t += dt / (W.dir > 0 ? WIPE.go : WIPE.back); const k = Math.min(1, W.t), e = 0.5 - 0.5 * Math.cos(Math.PI * k); W.a = W.dir > 0 ? WIPE.rest + (WIPE.up - WIPE.rest) * e : WIPE.up + (WIPE.rest - WIPE.up) * e; if (k >= 1) { this.edge(W.a, W.dir); W.t = 0; W.dir = W.dir > 0 ? -1 : 0; W.wait = 1.7; } }
      if (W.a !== W.was) { const lo = Math.min(W.a, W.was), hi = Math.max(W.a, W.was), n = Math.max(1, Math.ceil((hi - lo) / 0.02));
        for (const [px, py] of WIPE.at) {
          for (let j = 0; j <= n; j++) { const a = lo + ((hi - lo) * j) / n, c = Math.cos(a), s = Math.sin(a); for (let r = WIPE.r0; r <= WIPE.r1; r += 0.011) P.sWipe.add(px + c * r, py + s * r, 0.012); }
          for (const o of P.drops) { const x = o.x - px, y = o.y - py, r = Math.hypot(x, y); if (r < WIPE.r0 || r > WIPE.r1) continue; let a = Math.atan2(y, x); if (a < -1) a += 6.2832; if (a > lo - 0.03 && a < hi + 0.03) o.gone = 1; }
        } }
      draw();
    };
    draw();
  }
  /** 쓸기가 끝난 자리에 밀려온 물이 줄로 남는다 */
  edge(a, dir) { const WIPE = this.wp, P = this.front, c = Math.cos(a), s = Math.sin(a), k = dir > 0 ? -0.014 : 0.014; if (this.rain < 0.05) return; for (const [px, py] of WIPE.at) for (let r = WIPE.r0; r < WIPE.r1; r += rnd(0.004, 0.02)) P.sDot.add(px + c * r - s * k * rnd(0.5, 1.4), py + s * r + c * k * rnd(0.5, 1.4), rnd(0.0012, 0.0028)); }
  setSize(w, h) { this.shared.uRes.value.set(w, h); const k = Math.min(1, 640 / Math.max(w, h)); this.back.setSize(Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k))); }
  render(r, write, read) {
    const now = performance.now(), dt = Math.min(0.05, Math.max(0.001, (now - this.last) / 1000)); this.last = now; const auto = r.autoClear; r.autoClear = false;
    // 앞유리는 와이퍼 때문에 늘, 나머지는 화면에 들어올 때만 움직인다(안 보이는 동안은 물방울이 그대로 멈춰 있다)
    this.frus.setFromProjectionMatrix(this.pv.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse)); const seen = p => { p.geo.boundingSphere || p.geo.computeBoundingSphere(); return this.frus.intersectsSphere(this.ball.copy(p.geo.boundingSphere).applyMatrix4(this.group.matrix)); };
    if (!this.hold) for (const p of this.panes) if (p === this.front || (p.mesh.visible = seen(p))) p.step(r, dt, this.rain, this.v, this.cam2, this.q, this.mDry);
    this.mBack.uniforms.tS.value = read.texture; this.q.material = this.mBack; r.setRenderTarget(this.back); this.q.render(r);
    this.mCopy.uniforms.tS.value = this.shared.tS.value = read.texture; this.mCopy.uniforms.tD.value = read.depthTexture; this.shared.uK.value = 0.5 * Math.min(1.5, 0.6 / Math.tan((this.camera.fov * Math.PI) / 360));
    r.setRenderTarget(this.renderToScreen ? null : write); r.clear(false, true, true); this.q.material = this.mCopy; this.q.render(r); r.render(this.scene, this.camera); r.autoClear = auto;
  }
  dispose() { this.back.dispose(); for (const p of this.panes) { p.small.dispose(); p.big.dispose(); } }
}
