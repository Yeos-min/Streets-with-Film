// 「차 안 시점」 시험판(2026-12-16, 예오스: 지나가는 차를 골라 그 차 안에서 도시를 돌아다닌다. 운전은 내가 하지 않는다. 목적지 없이 내릴 때까지 달린다).
// - C: 화면 가운데에 가까운 차에 탄다(45m 안. 없으면 가장 가까운 차). 다시 C: 왼쪽 보도에 내린다. 마우스로 둘러본다.
// - 자리 옮기기(2026-12-16, 예오스: 차 안에서 원하는 자리에 앉는다. 기본은 운전석): 1 운전석, 2 조수석, 3 뒤 왼쪽, 4 뒤 오른쪽. 앞뒤로는 앞자리 사이로 넘어간다. 탈 때는 늘 운전석이다.
// - 실내는 차마다 다르다(아래 SPEC). 사람은 안 보인다(예오스: 지금 단계에서는 밖만 잘 보이면 된다).
// - 유리의 빗방울과 와이퍼는 fx/cabglass.js, 차 안 소리는 sound.js setCabin. 지붕 빗소리와 와이퍼는 차 안에서 녹음한 것이다(sounds/출처.txt).
// - 타고 있는 동안 내 자리(player)는 차를 따라가므로 도시와 차가 계속 이어진다. 차와 행인은 나를 사람으로 보지 않는다(sim.riding, traffic.flying).
// 눈 자리, 흔들림, 실내 밝기, 글쇠 C는 Claude가 정했다.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { skyish, blinkOf, blinkOn } from './cars.js';
import { CabGlassPass } from '../fx/cabglass.js';
import { CabMirror, CAB_LAYER } from './mirror.js';
import { landSpot } from '../player/freecam.js';

const CAB_EXT = '.glb', MOVE = 0.7, FAR = 45, NL = 4, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
// 차마다 실내(2026-12-17, 예오스: 차 관련된 거 지금 하고 싶다). seats: 눈 자리(운전석, 조수석, 뒤 왼쪽, 뒤 오른쪽). 트럭은 앞 두 자리뿐이다. wipe: 앞유리 위 와이퍼의 축과 길이. eng: 엔진 소리 높이. hood 없음: 보닛이 안 보인다
// 크라운·택시: 실내가 들어 있던 원본 그대로. 승용차(kiri)·트럭(lct): 원본의 왼쪽 핸들 실내를 오른쪽 핸들로 뒤집었다(tools/cars/cab2.py)
const CROWN = { file: 'cab_crown', seats: [[0.12, 1.17, 0.42], [0.12, 1.17, -0.42], [-0.72, 1.16, -0.4], [-0.72, 1.16, 0.4]], eng: 1 };
const SPEC = { crown: CROWN, taxi: CROWN,
  kiri: { file: 'cab_kiri', seats: [[-0.12, 1.1, 0.34], [-0.12, 1.1, -0.34], [-0.8, 1.12, -0.17], [-0.8, 1.12, 0.17]], eng: 1.12, wipe: { r1: 0.56, at: [[0.4, -0.42], [-0.16, -0.42]] } },
  truck: { file: 'cab_lct', seats: [[1.62, 1.86, 0.53], [1.62, 1.86, -0.53]], eng: 0.72, wipe: { r1: 0.62, at: [[0.62, -0.39], [-0.16, -0.39]] } } };
for (const k of new Set(Object.values(SPEC))) k.seats = k.seats.map(a => new THREE.Vector3(...a));

/** 실내 재질: 하늘빛은 조금만 들고, 지나가는 가로등 빛이 유리로 들어와 실내를 훑는다. 계기판은 밤에 숫자·눈금·바늘만 켜진다(2026-12-17, 예오스: 계기판만 이상하게 밝다) */
// 계기판 바늘(2026-12-17): 사진에 박힌 바늘은 지웠고(tools/cars/cab.py), 그 자리에 속도·회전 바늘을 그린다. 자리는 계기판 그림(512×256)의 칸
const NEEDLE = `{ vec2 q = vMapUv * 1024.0 - vec2(0.0, 256.0); if (q.x < 512.0 && q.y > 0.0 && q.y < 256.0) for (int i = 0; i < 2; i++) { vec2 o = q - (i == 0 ? vec2(171.0, 122.0) : vec2(319.0, 122.0)), d = vec2(cos(uNeed[i]), sin(uNeed[i])); o.y *= 0.5; float a = dot(o, d), b = abs(o.x * d.y - o.y * d.x), w = fwidth(q.x) * 0.6 + 0.2; float k = (1.0 - smoothstep(1.1 - w, 1.1 + w, b)) * step(7.5, abs(a)) * step(a, 48.0) * step(-14.0, a); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.42, 0.03), k); } if (q.x < 512.0 && q.y > 200.0) { float gr = diffuseColor.g - diffuseColor.r, s = q.x < 245.0 ? uBlink.x : uBlink.y; if (q.x > 226.0 && q.x < 264.0 && gr > 0.004) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.1, 1.0, 0.32), s); } }`; // 바늘과 깜빡이 화살표
function inside(mat, U, glow = false) {
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP, vWN; varying float vH;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal); vH = transformed.y;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP, vWN; varying float vH; uniform vec4 uCabLamp[${NL}]; uniform float uCabLit, uCabGlow; uniform vec3 uSkyH; uniform vec2 uNeed, uBlink;`).replace('#include <map_fragment>', '#include <map_fragment>\n' + (glow ? NEEDLE : '')).replace('#include <opaque_fragment>', `
      { float ao = mix(0.45, 1.0, smoothstep(0.35, 0.95, vH)); vec3 alb = diffuseColor.rgb, L = vec3(0.0), N = normalize(vWN), V = normalize(vWP - cameraPosition); if (dot(N, V) > 0.0) N = -N;
        for (int i = 0; i < ${NL}; i++) { vec3 d = uCabLamp[i].xyz - vWP; float r2 = dot(d, d), r = sqrt(r2), el = d.y / r; L += vec3(1.0, 0.84, 0.6) * max(0.0, dot(N, d) / r) * (1.0 - smoothstep(0.62, 0.9, el)) * uCabLamp[i].w / (1.0 + r2 * 0.012); }
        outgoingLight = outgoingLight * 0.75 * ao + uSkyH * (alb + 0.012) * 0.95 * ao + alb * L * uCabLit * ao + uSkyH * diffuseColor.a * 0.1 * ao * pow(1.0 - clamp(-dot(V, N), 0.0, 1.0), 2.0);
        ${glow ? 'if (vMapUv.x < 0.5) { float l = dot(alb, vec3(0.3, 0.5, 0.2)); outgoingLight = outgoingLight * 0.6 + alb * (0.1 + 1.3 * smoothstep(0.06, 0.4, l)) * uCabGlow; } else { vec2 q = vMapUv * 1024.0 - vec2(512.0, 256.0); float ch = max(alb.r, max(alb.g, alb.b)) - min(alb.r, min(alb.g, alb.b)); outgoingLight += alb * uCabGlow * (0.04 + 1.6 * smoothstep(0.16, 0.4, ch)); }' : ''} }
      #include <opaque_fragment>`);
  }; mat.customProgramCacheKey = () => 'cab' + glow; return mat;
}

export class Cab {
  /** d: main.js가 건네는 것들(scene, camera, composer, umbPass, player, sim, traffic, city, weather, day, gait, sound, cars, lens, umbrella, autowalk, setBike, lift, quality, sky, base) */
  constructor(d) {
    Object.assign(this, d); this.car = null; this.kit = null; this.loading = null; this.lx = this.st = this.yr = 0; this.t = 0; this.eye = CROWN.seats[0].clone(); this.from = this.eye.clone(); this.spec = null; this.seat = 0; this.mt = 1;
    addEventListener('keydown', e => { const n = /^(Digit|Numpad)([1-4])$/.exec(e.code); if (n && this.on && !e.ctrlKey && !e.metaKey && !e.altKey) return this.sit(n[2] - 1); if (e.code !== 'KeyC' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || document.body.classList.contains('prestart') || this.fly?.on) return; this.toggle(); });
    if (this.hud) this.ui();
  }
  /** 단추(2026-12-17, 예오스: 폰이랑 PC 둘 다 차 타는 버튼): 오른쪽 위 아이콘 줄에 차(타기·내리기), 그 아래에 자리 고르기(위에서 본 좌석. 동그라미가 운전석). 모양과 자리는 Claude가 정했다 */
  ui() {
    const H = this.hud, s = document.createElement('style'); s.textContent = `
#seats { position: fixed; z-index: 12; right: 14px; top: 66px; display: none; grid-template-columns: 44px 44px; gap: 6px; padding: 8px; border-radius: 22px 22px 14px 14px; background: rgba(10, 12, 16, 0.42); } body.in-cab #seats { display: grid; } body.touch #seats { right: calc(10px + env(safe-area-inset-right)); top: calc(58px + env(safe-area-inset-top)); }
#seats button { width: 44px; height: 44px; padding: 0; border: 1.6px solid rgba(236, 239, 242, 0.5); border-radius: 10px 10px 14px 14px; background: transparent; cursor: pointer; display: flex; align-items: center; justify-content: center; -webkit-tap-highlight-color: transparent; } #seats button::after { content: ''; width: 16px; height: 16px; border-radius: 50%; box-sizing: border-box; } #seats button.wh::after { border: 1.6px solid rgba(236, 239, 242, 0.6); }
#seats button:hover { background: rgba(255, 255, 255, 0.08); } #seats button[aria-pressed=true] { border-color: #ffb877; background: rgba(255, 184, 119, 0.2); } #seats button.wh[aria-pressed=true]::after { border-color: #ffb877; } #seats button:focus-visible { outline: 2px solid #ffb877; outline-offset: 2px; } #seats button[hidden] { display: none; }
body.ui-off #seats, body.cam-open #seats, body.cam-up #seats, body.shooting #seats, body.prestart #seats, #seats[hidden], body.in-cab #stick { display: none !important; }`;
    document.head.append(s); this.btn = H.addIcon('차 타기', 'car', () => this.toggle(), H.b.snd); const el = (this.seatEl = document.createElement('div')); el.id = 'seats'; el.setAttribute('role', 'group'); el.setAttribute('aria-label', '자리');
    this.seatB = [[1, '조수석'], [0, '운전석'], [2, '뒤 왼쪽'], [3, '뒤 오른쪽']].map(([n, name]) => { const k = document.createElement('button'); k.type = 'button'; k.setAttribute('aria-label', name); if (!n) k.className = 'wh'; k.onclick = () => { this.sit(n); k.blur(); }; el.append(k); return [n, k]; }); document.body.append(el);
    const show = () => { el.hidden = !!document.pointerLockElement && !H.touch; }; document.addEventListener('pointerlockchange', show); show(); this.marks();
  }
  marks() { if (!this.btn) return; this.btn.setAttribute('aria-pressed', this.on); this.btn.setAttribute('aria-label', this.on ? '내리기' : '차 타기'); for (const [n, k] of this.seatB) { k.hidden = !this.seats[n]; k.setAttribute('aria-pressed', this.seat === n); } }
  get on() { return !!this.car; }
  get seats() { return this.spec?.seats || CROWN.seats; }
  /** 그 종류의 실내를 준비한다. 한 번에 한 벌만 갖고 있고, 다른 종류를 타면 앞의 것을 버린다 */
  load(kind) {
    const S = SPEC[kind] || CROWN; if (this.spec === S && this.kit) return Promise.resolve(); if (this.loading && this.want === S) return this.loading; this.want = S;
    return (this.loading = (async () => {
      const url = new URL('models/' + S.file + CAB_EXT, this.base).href, root = (await new GLTFLoader().loadAsync(url)).scene.getObjectByName('cab0'), G = {}; let map = null; for (const o of root.children) { G[o.name] = o.geometry; map ||= o.material.map; } map.anisotropy = 8; this.drop(); this.spec = S;
      const U = (this.U = { uCabLamp: { value: Array.from({ length: NL }, () => new THREE.Vector4()) }, uCabLit: { value: 1 }, uCabGlow: { value: 0 }, uNeed: { value: new THREE.Vector2(3.66, 3.3) }, uBlink: { value: new THREE.Vector2() }, uSkyH: this.sky.uSkyH }), g = (this.group = new THREE.Group()); g.matrixAutoUpdate = false; g.visible = false;
      const add = (name, mat, to = g) => { if (!G[name]) return new THREE.Mesh(); const m = new THREE.Mesh(G[name], mat); m.frustumCulled = false; m.layers.set(CAB_LAYER); to.add(m); return m; }; // 바닥 반사·그림자 카메라는 안 보는 층
      this.paint = skyish(new THREE.MeshLambertMaterial({ color: '#111' }), this.sky, 0.04, 0.55); add('paint', this.paint); add('cab', inside(new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide }), U)); add('gauge', inside(new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide }), U, true));
      this.mirrors = [['mirR', 1], ['mirL', -1], ['mirC', 0]].filter(q => G[q[0]]).map(([k, side]) => { const m = new CabMirror({ geo: G[k], eye0: S.seats[0], side, scene: this.scene, sky: this.skyMesh, city: this.city, hide: [this.rain], off: this.quality !== 'high' || /[?&]mirror=0/.test(location.search), tone: this.sky }); g.add(m.mesh); return m; });
      const b = new THREE.Box3().setFromBufferAttribute(G.steer.attributes.position), c = b.getCenter(new THREE.Vector3()); this.wheel = new THREE.Group(); this.wheel.position.copy(c); g.add(this.wheel); add('steer', inside(new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide }), U), this.wheel).position.copy(c).negate();
      { const a = G.steer.attributes.position; let sxy = 0, syy = 0; for (let i = 0; i < a.count; i++) { const x = a.getX(i) - c.x, y = a.getY(i) - c.y; sxy += x * y; syy += y * y; } this.axis = new THREE.Vector3(1, -sxy / syy, 0).normalize(); } // 핸들 축: 테가 누운 만큼
      this.camera.layers.enable(CAB_LAYER); this.scene.add(g);
      const P = (this.glass = new CabGlassPass({ camera: this.camera, front: G.glassF, left: G.glassL, right: G.glassR, rear: [G.glassB, G.glassBL, G.glassBR, G.glassT], quality: this.quality, wipe: S.wipe })), R = this.composer; P.ms = true; R.insertPass(P, R.passes.indexOf(this.umbPass) + 1); P.setSize(R._width * R._pixelRatio, R._height * R._pixelRatio); P.enabled = false; P.onWipe = () => this.sound?.wiper(); this.kit = G; this.map = map;
    })().catch(e => { this.kit = null; this.spec = null; console.warn('[차 안] 불러오지 못했다:', e.message); }).finally(() => { this.loading = null; }));
  }
  /** 갖고 있던 실내를 버린다 */
  drop() {
    if (!this.kit) return; this.composer.removePass(this.glass); this.glass.dispose(); this.scene.remove(this.group); this.group.traverse(o => { if (o.isMesh) { o.material?.dispose?.(); o.geometry?.dispose?.(); } }); for (const m of this.mirrors) m.rt.dispose(); for (const g of Object.values(this.kit)) g.dispose(); this.map.dispose(); this.kit = null; this.spec = null;
  }
  pick() {
    const P = this.player, fx = -Math.sin(P.yaw), fy = Math.cos(P.yaw); let best = null, bs = 1e9;
    for (const c of this.traffic.cars) { if (c.kind === 'bus') continue; /* 버스는 실내가 없다 */ const dx = c.x - P.x, dy = c.y - P.y, d = Math.hypot(dx, dy); if (d > 90) continue; const a = Math.acos(Math.max(-1, Math.min(1, (dx * fx + dy * fy) / (d || 1)))), s = d < FAR && a < 0.5 ? a * 60 + d : 1000 + d; if (s < bs) { bs = s; best = c; } }
    return best;
  }
  async toggle() { if (this.sim.ride?.on) { this.onLie?.(); return; } /* 열차 안: 침대에 눕고 일어난다(player/ride.js) */ if (this.on) return this.leave(); if (this.busy) return; this.busy = true; try { const c = this.pick(); if (c) { await this.load(c.kind); if (this.kit && this.traffic.cars.includes(c)) this.enter(c); } } finally { this.busy = false; } }
  /** 자리 옮기기. n: 0 운전석, 1 조수석, 2 뒤 왼쪽, 3 뒤 오른쪽 */
  sit(n) { if (n === this.seat || !this.seats[n]) return; this.from.copy(this.eye); this.seat = n; this.mt = 0; this.marks(); }
  enter(c) {
    this.seat = 0; this.mt = 1; this.eye.copy(this.seats[0]); this.rpm = 750; if (this.sound) this.sound.cabPitch = this.spec.eng;
    if (this.sim.hasBike) this.setBike(false); this.autowalk.set(false); this.car = c; c.ride = true; this.cars.hide = c.id; this.traffic.flying = true; this.sim.riding = true; Object.assign(this.gait, { vx: 0, vy: 0, v: 0 });
    const q = this.traffic.pos(c); this.h = q[2]; this.z = q[3]; this.pt = q[4] || 0; this.st = this.yr = this.lx = 0; this.player.yaw = this.h - Math.PI / 2; this.player.pitch = -0.02; this.paint.color.set(c.paint); this.group.visible = true; this.glass.enabled = true; this.lens.minD = 2.6; this.sound?.setCabin(true); document.body.classList.add('in-cab'); this.icons(false); this.marks(); window.__dusk?.autoShot?.cab(true); this.frame(0);
  }
  /** 차 안에서 쓸 수 없는 것(우산·자동 산책·자전거)의 아이콘은 타고 있는 동안 치운다. 글쇠 U·G·B도 그동안 안 듣는다(body.in-cab. 2026-12-17 예오스) */
  icons(show) { const b = window.__dusk?.hud?.b; if (b) for (const k of ['umb', 'auto', 'bike']) if (b[k]) b[k].style.display = show ? '' : 'none'; }
  leave(land = true) {
    const c = this.car; if (!c) return; this.car = null; c.ride = false; this.cars.hide = null; this.traffic.flying = false; this.sim.riding = false; this.group.visible = false; this.glass.enabled = false; this.umbPass.enabled = this.umbrella.on; this.lens.minD = 0; this.sound?.setCabin(false, c); document.body.classList.remove('in-cab'); this.icons(true); this.marks(); window.__dusk?.autoShot?.cab(false); if (!land) return;
    const P = this.player, side = c.leg?.cls === 'A' && c.lane ? 9 : 4.5; let p = [c.x - Math.sin(c.h) * side, c.y + Math.cos(c.h) * side]; p = landSpot(this.city.netAt(p[0], p[1]) || this.city.netAt(c.x, c.y), p[0], p[1]); Object.assign(P, { x: p[0], y: p[1], pitch: 0, up: false }); this.sim.groundY = this.sim.ground(P.x, P.y); this.lift(-1);
  }
  /** 한 프레임: 카메라와 실내를 차에 맞춘다 */
  frame(dt) {
    dt = Math.max(0, dt); const c = this.car, P = this.player, cam = this.camera; if (!this.traffic.cars.includes(c)) return this.leave(false);
    const q = this.traffic.pos(c), k = dt ? 1 - Math.exp(-dt * 14) : 1, dh = wrap(q[2] - this.h) * k; this.h = wrap(this.h + dh); this.z += (q[3] - this.z) * k; this.pt += ((q[4] || 0) - this.pt) * k; P.yaw += dh; this.t += dt;
    const rate = dt ? dh / dt : 0; this.yr += (rate - this.yr) * (1 - Math.exp(-dt * 5)); const want = Math.max(-5, Math.min(5, (this.yr * 2.7 * 15) / Math.max(1.5, c.v))); this.st += (want - this.st) * (1 - Math.exp(-dt * 6)); this.wheel.quaternion.setFromAxisAngle(this.axis, -this.st);
    this.lx += (Math.max(-0.06, Math.min(0.05, -c.a * 0.014)) - this.lx) * (1 - Math.exp(-dt * 3)); // 밟으면 몸이 뒤로, 서면 앞으로
    const t = this.t, v = c.v, b = Math.min(1, v / 8), by = (Math.sin(t * 9.1) * 0.5 + Math.sin(t * 13.7 + 1) * 0.35 + Math.sin(t * 23.3) * 0.2) * 0.0016 * b + Math.sin(t * 84) * 0.00025, M = this.group.matrix.makeRotationY(this.h).multiply(_m.makeRotationZ(this.pt + this.lx * 0.12)).setPosition(q[0], this.z + by * 0.6, -q[1]);
    this.group.matrixWorldNeedsUpdate = true; this.glass.group.matrix.copy(M); this.glass.group.matrixWorldNeedsUpdate = true; this.glass.v = v; this.glass.rain = this.weather.w; if (this.sound) this.sound.cabV = v;
    P.pitch = Math.max(-0.9, Math.min(0.7, P.pitch)); this.gait.apply(cam, P, true); 
    if (this.mt < 1) { this.mt = Math.min(1, this.mt + dt / MOVE); const a = this.from, b = this.seats[this.seat], k = this.mt * this.mt * (3 - 2 * this.mt), row = Math.abs(a.x - b.x) > 0.3 ? 4 * k * (1 - k) : 0; this.eye.lerpVectors(a, b, k); this.eye.z *= 1 - 0.9 * row; this.eye.y += 0.03 * Math.sin(Math.PI * k); } // 앞뒤로 옮길 때는 가운데(앞자리 머리받이 사이)로
    _e.copy(this.eye); _e.x += this.lx; _e.y += by; _e.applyMatrix4(M); cam.position.copy(_e); P.x = _e.x; P.y = -_e.z; this.sim.groundY = this.z;
    cam.quaternion.setFromRotationMatrix(_r.extractRotation(M)).multiply(_q.setFromAxisAngle(_y, -this.h)).multiply(_q.setFromEuler(_u.set(P.pitch, P.yaw, 0, 'YXZ'))); cam.updateMatrixWorld();
    for (const m of this.mirrors) { m.n++; m.eye.copy(this.eye); m.M.copy(M); }
    { const kmh = v * 3.6, r = v < 4.2 ? 750 + v * 330 : v < 7.5 ? 900 + v * 150 : 800 + v * 85, N = this.U.uNeed.value; this.rpm = (this.rpm || 750) + (r + Math.max(0, c.a) * 250 - (this.rpm || 750)) * (1 - Math.exp(-dt * 4)); N.set(((210 - kmh * 1.3333) * Math.PI) / 180, ((210 - this.rpm * 0.03) * Math.PI) / 180); const bl = blinkOf(c), lit = blinkOn(this.traffic.t + c.id * 0.37) ? 1 : 0; this.U.uBlink.value.set(bl > 0 ? lit : 0, bl < 0 ? lit : 0); if (bl && lit !== this.blk) this.sound?.relay?.(lit); this.blk = bl ? lit : 0; } // 속도 0~180km/h, 회전 0~8000. 변속은 흉내
    const s = this.day.s, L = this.U.uCabLamp.value; this.U.uCabLit.value = 3.6 * s.lampOn; this.U.uCabGlow.value = 0.55 * s.lampOn;
    const near = this.sim.W.lamps.map(l => [l, Math.hypot(l.a[0] - P.x, l.a[1] - P.y)]).filter(n => n[1] < 32).sort((x, y) => x[1] - y[1]); for (let i = 0; i < NL; i++) { const n = near[i]; if (n) L[i].set(n[0].a[0], n[0].h + (n[0].gy || 0), -n[0].a[1], 1 - Math.max(0, (n[1] - 24) / 8)); else L[i].set(0, 99, 0, 0); }
  }
}
const _m = new THREE.Matrix4(), _r = new THREE.Matrix4(), _e = new THREE.Vector3(), _q = new THREE.Quaternion(), _u = new THREE.Euler(), _y = new THREE.Vector3(0, 1, 0);
