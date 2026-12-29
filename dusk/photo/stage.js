// 「찍는 모습」(2026-12-15, 예오스: 실제로 카메라 들고 사진 찍는 것처럼 화면에 나오면 좋겠다, 찍을 때는 찰칵 소리도).
// 걷다가 선다 → 찍을 자리로 몇 걸음 → 카메라를 든다(ui/camraise.js의 움직임을 그대로 쓴다) → 렌즈를 맞추고 겨눈다 → 초점 → 찰칵(잠깐 까맣다) → 찍힌 사진 → 내리고 다시 걷는다.
// - 뷰파인더의 틀 안이 곧 찍히는 사진이다(화각·흐림·노출이 같다). 세로 사진은 틀을 세운다.
// - 사람·차는 겨누는 동안 따라간다. 그 사이 벽에 가리거나 너무 멀어지면 안 찍고 내린다.
// - 걷기 키를 누르면 바로 그만둔다. main.js는 안 고치고 자동 산책의 입력·도시 갱신·플레어 앞에 끼어든다(?photo일 때만).
// 시간·틀 크기는 Claude가 정했다(예오스 결정 아님).
import { CamRaise } from '../ui/camraise.js';
import { MM, shutText } from '../fx/lens.js';
import { plan } from './shutter.js';
/** 필터 이름. 뷰파인더와 크게 보기에 나온다 */
export const filterName = F => [F.star && 'CROSS ' + F.star, F.mist && (F.mist === 1 ? 'BLACK MIST' : 'WHITE MIST')].filter(Boolean).join('  ');

const T = { raise: 0.42, aim: 1.25, aimSub: 0.8, focus: 0.55, hold: 0.3, black: 0.11, review: 1.4, lower: 0.75 }, INK = '#ffb877';
const ease = x => { x = Math.max(0, Math.min(1, x)); return x * x * x * (x * (x * 6 - 15) + 10); }, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), mix = (a, b, k) => a + (b - a) * k;

export class Stage {
  /** D: __dusk, ph: Photographer, take(canvas, o): 찍은 사진을 넘긴다, label(): 지금까지 찍은 수 */
  constructor(D, ph, { take, label }) {
    Object.assign(this, { D, ph, take, label }); this.st = null; this.halt = false; this.lp = D.composer.passes.find(p => p.foc); this.um = D.composer.passes.find(p => p.constructor.name === 'UmbrellaPass');
    const view = document.getElementById('view'); this.raiser = Object.assign(Object.create(CamRaise.prototype), { view, calm: matchMedia('(prefers-reduced-motion: reduce)').matches }); // 들고 내리는 장면 움직임만 빌린다
    const inp = D.autowalk.input.bind(D.autowalk); D.autowalk.input = (p, dt) => this.input(inp, p, dt);
    const cf = D.city.frame.bind(D.city); D.city.frame = (...a) => { this.pose(); return cf(...a); }; // 카메라 자리가 다 정해진 바로 뒤
    const fs = D.flare.step.bind(D.flare); D.flare.step = (...a) => { if (this.man) { this.man.optics(); a[3] = this.man.fn; } else this.optics(); return fs(...a); }; // 노출이 정해진 뒤, 그리기 바로 앞
    this.ui();
  }
  get on() { return !!this.st; }
  // ── 걷기 ──
  input(orig, p, dt) {
    if (this.man) return this.man.walk(orig, p, dt); // 「촬영 모드」(snap.js)가 들고 있다
    const W = this.D.autowalk; if (!this.st && !this.halt) return orig(p, dt);
    if (!W.on || W.keysUsed()) { this.halt = false; if (this.st && this.st !== 'lower') this.to('lower'); return orig(p, dt); }
    if (this.st === 'lower' && this.k < 0.5) return orig(p, dt);
    const stop = { f: 0, s: 0, run: false, yaw: W.yaw, vt: 0 }; if (this.st !== 'go') return stop;
    const dx = this.o.x - p.x, dy = this.o.y - p.y, d = Math.hypot(dx, dy); this.stuck = this.lx !== undefined && Math.hypot(p.x - this.lx, p.y - this.ly) < 0.15 * dt ? (this.stuck || 0) + dt : 0; this.lx = p.x; this.ly = p.y;
    if (d < 0.3 || this.t > 4.5 || this.stuck > 0.7 || this.D.gait.bike) { this.to('raise'); return stop; }
    return { f: Math.min(1, 0.35 + d * 0.6), s: 0, run: false, yaw: Math.atan2(-dx, dy) };
  }
  start(o) {
    this.o = o; this.lx = undefined; this.stuck = 0; this.halt = false; this.k = 0; this.kr = 0; this.shot = null; this.hushed = false; document.body.classList.add('shooting'); this.loadClick(); this.to(o.cab ? 'raise' : 'go'); // 차 안에서는 앉은 채로 바로 든다
  }
  to(s) {
    const was = this.st; this.st = s; this.t = 0; const L = this.lp, o = this.o;
    if (s === 'raise') this.raiser.scene(true);
    if (s === 'aim') this.frameBox();
    if (s === 'lower') { this.k0 = this.k; this.el.classList.remove('in', 'ok'); this.rev.classList.remove('in'); if (was !== 'go') this.raiser.scene(false); else if (this.k0 < 0.01) this.k0 = 0.01; this.lensOff = false; }
    if (s === null) { document.body.classList.remove('shooting'); this.lensBack(); this.rev.replaceChildren(); this.el.hidden = true; this.o = null; this.k = this.kr = 0; }
  }
  // ── 카메라 ──
  /** 화면 안에 사진 틀을 놓는다. box: 틀 높이 ÷ 화면 높이 */
  frameBox() {
    const o = this.o, c = this.D.renderer.domElement.getBoundingClientRect(), r = o.port ? 1 / 1.5 : 1.5, h = Math.min(c.height * 0.82, (c.width * 0.92) / r); this.box = h / c.height;
    const s = this.fr.style; s.width = h * r + 'px'; s.height = h + 'px'; s.left = c.left + (c.width - h * r) / 2 + 'px'; s.top = c.top + (c.height - h) / 2 + 'px';
    const q = x => Math.max(-0.8, Math.min(0.8, x || 0)); const A = o.af || [o.u, o.v]; this.af.style.left = 50 + q(A[0]) * 50 + '%'; this.af.style.top = 50 - q(A[1]) * 50 + '%';
    this.info.innerHTML = `<b>${o.mm}<i>mm</i></b><b>F${o.f}</b><b>${shutText(plan(this.D, o).t)}</b>${o.fil ? `<b>${filterName(o.fil)}</b>` : ''}<b class="n">${this.label()}</b>`; this.el.hidden = false;
  }
  fovOf(o) { return (2 * Math.atan((o.port ? 18 : 12) / o.mm / (this.box || 0.82)) * 180) / Math.PI; }
  /** 움직이는 것을 따라간다. 못 따라가면 false */
  follow(fit) {
    const o = this.o, s = o.sub; if (o.cab) return this.D.cab.on; if (!s) return true; const T = [s.x, s.y, this.D.sim.ground(s.x, s.y) + o.up], d = Math.hypot(T[0] - o.x, T[1] - o.y); if (d < 3 || d > 60 || this.ph.blocked(o.x, o.y, T[0], T[1], 0.04)) return false;
    if (fit && o.fit) { const m = (o.fit[1] * (o.fit[0] === 'w' ? (o.port ? 24 : 36) : o.port ? 36 : 24) * d) / o.fit[2]; if (m < 16 || m > 130) return false; o.mm = MM.reduce((a, b) => (Math.abs(Math.log(b / m)) < Math.abs(Math.log(a / m)) ? b : a)); }
    o.focus = 0; this.ph.frame(o, T); return true;
  }
  pose() {
    if (this.man) return this.man.pose(); if (!this.st) return; const c = this.D.camera, o = this.o, P = this.D.player;
    if (o.cab && this.D.cab.on) this.ph.seat(o); const tz = o.z, k = this.k, kr = this.kr; if (k <= 0 && kr <= 0) return;
    const sway = k * 0.0011 * (o.mm > 40 ? 40 / o.mm : 1), n = performance.now() / 1000, dy = wrap(o.yaw - c.rotation.y);
    c.position.set(mix(c.position.x, o.x, k), mix(c.position.y, tz, k), mix(c.position.z, -o.y, k));
    c.rotation.set(mix(c.rotation.x, o.pitch, kr) + sway * Math.sin(n * 1.9), c.rotation.y + dy * kr + sway * Math.sin(n * 1.3 + 1), mix(c.rotation.z, o.roll || 0, kr));
    if (k > 0) { const a = Math.tan((c.fov * Math.PI) / 360), b = Math.tan((this.fovOf(o) * Math.PI) / 360); c.fov = (2 * Math.atan(Math.exp(mix(Math.log(a), Math.log(b), k))) * 180) / Math.PI; c.updateProjectionMatrix(); }
    c.updateMatrixWorld(); if (this.D.bikeFront?.root && k > 0.02) this.D.bikeFront.root.visible = false;
  }
  /** 렌즈·노출·우산. 든 동안만 */
  optics() {
    const D = this.D, r = D.renderer, o = this.o, L = this.lp, B = D.bloom; this.te = r.toneMappingExposure; if (B) this.bt = B.threshold; if (!this.st || !this.up) return;
    const ex = Math.exp(Math.log(D.lens.exOf(o)) * this.k); r.toneMappingExposure = this.te * ex; if (B) B.threshold = this.bt / Math.max(1, ex) ** 0.5;
    if (this.um) this.um.enabled = false; D.dropPass.enabled = D.weather.w > 0.001;
    const c = D.camera, sd = c.aspect < 1 ? 36 : 24, me = (12 / Math.tan((c.fov * Math.PI) / 360)) * (c.aspect < 1 ? 1.5 : 1), bx = this.box || 0.82; // 틀이 화면보다 작은 만큼 조리개를 고쳐야 틀 안의 흐림이 사진과 같다
    L.f = (me * me * o.f * (o.port ? 36 : 24)) / (sd * o.mm * o.mm * bx) / Math.max(0.2, this.k); L.focus = this.sharp ? o.focus : 2.2; L.enabled = true; const F = o.fil; if (F) { if (F.star) { L.star = F.star; L.starAmt = F.starAmt * this.k; } if (F.mist) { L.mist = F.mist; L.amount = F.amount * this.k; } }
  }
  lensOn() { if (this.up) return; const L = this.lp, u = this.um; this.keep = { fil: { mist: L.mist, amount: L.amount, star: L.star, starAmt: L.starAmt }, f: L.f, focus: L.focus, enabled: L.enabled, um: u?.enabled, ex: u?.extra }; if (u) u.extra = null; if (this.D.lensDrops) this.D.lensDrops.hide = true; /* 사진에는 렌즈 빗방울이 안 나온다(예오스) */ L.first = true; this.up = true; this.sharp = false; }
  lensBack() { if (!this.up) return; const k = this.keep, L = this.lp; Object.assign(L, k.fil, { f: k.f, focus: k.focus, enabled: k.enabled, first: true }); if (this.um) { this.um.enabled = k.um; this.um.extra = k.ex; } if (this.D.lensDrops) this.D.lensDrops.hide = false; this.up = false; }
  // ── 매 프레임(화면을 그린 바로 뒤) ──
  frame(dt) {
    if (!this.st) return; if (this.o?.goal && /raise|aim|focus/.test(this.st)) this.ph.reach(this.o, dt); this.t += dt; const t = this.t, o = this.o, ta = o.sub || o.cab ? T.aimSub : T.aim;
    if (this.st === 'go') this.kr = Math.min(0.45, this.kr + dt * 0.35);
    else if (this.st === 'raise') { if (t > T.raise * 0.375) this.lensOn(); if (t >= T.raise) { this.kr0 = this.kr; if (this.follow(true)) this.to('aim'); else this.to('lower'); this.lost = this.st === 'lower'; } }
    else if (this.st === 'aim') {
      if (!this.follow()) { this.lost = true; this.to('lower'); return; } const e = ease(t / ta); this.k = e; this.kr = mix(this.kr0, 1, e); if (t > 0.05) this.el.classList.add('in'); if (t > ta * 0.75) this.sharp = true; if (t >= ta) this.to('focus');
    } else if (this.st === 'focus') { this.k = this.kr = 1; if (!this.follow()) { this.lost = true; this.to('lower'); return; } if (t >= T.focus) { this.el.classList.add('ok'); this.to('hold'); } }
    else if (this.st === 'hold') { this.follow(); const G = o.goal && this.ph.reach(o, dt); if (G && (G.lost || t > 4)) { this.lost = true; this.to('lower'); return; } /* 차 안: 고른 자리에 닿는 순간 찍는다. 이미 지나갔거나 차가 서서 못 가면 안 찍는다 */ if (t >= T.hold - 0.06 && (!G || G.eta < 0.07) && !this.hushed) { this.hushed = true; this.quiet(); } if (t >= T.hold && (!G || G.eta < 0.02)) { this.blk.hidden = false; this.click(); this.to('click'); } }
    else if (this.st === 'click') { // 까만 화면이 먼저 나간 다음 프레임에 찍는다(찍는 동안의 끊김이 안 보인다)
      if (!this.shot) { this.t1 = performance.now(); const r = this.D.renderer; r.toneMappingExposure = this.te; if (this.D.bloom) this.D.bloom.threshold = this.bt; this.ph.noRestore = true; this.shot = this.ph.shoot(o); this.ph.noRestore = false; this.take(this.shot, o); this.rev.replaceChildren(this.shot); }
      else if (performance.now() - this.t1 >= Math.max(T.black, (o.shut?.t || 0)) * 1000) { // 셔터가 열려 있는 동안 까맣다(진짜 카메라처럼 거울이 올라가 있다)
        this.blk.hidden = true; this.rev.classList.add('in'); this.to('review'); }
    } else if (this.st === 'review') { if (t >= T.review) this.to('lower'); }
    else if (this.st === 'lower') { const e = 1 - ease(t / T.lower); this.k = this.k0 * e; this.kr = Math.min(this.kr, Math.max(this.k, this.kr * e)); if (t > T.raise * 0.375) this.lensBack(); if (t >= T.lower) this.to(null); }
  }
  // ── 소리: 셔터(2026-12-16 예오스가 후보 다섯에서 고름: 미놀타 XG-1 녹음, sounds/camera_shutter.wav. 빗소리에 묻히면 낮은 소리부터 사라져 장난감처럼 들려서, 찍는 순간만 거리 소리를 줄인다). 소리 판의 전체 크기·끔을 따른다 ──
  /** 카메라를 들 때 미리 읽어 둔다(누르는 순간 늦지 않게) */
  async loadClick() {
    const x = this.D.sound?.ctx; if (!x || this.buf || this.loading) return; this.loading = true;
    try { const r = await fetch(new URL('../sounds/camera_shutter.wav', import.meta.url)); if (!r.ok) throw new Error(r.status); this.buf = await x.decodeAudioData(await r.arrayBuffer()); if (!this.hush) { const S = this.D.sound; this.hush = x.createGain(); this.hush.connect(S.master); for (const b of Object.values(S.bus)) { b.disconnect(); b.connect(this.hush); } } } catch (e) { console.warn('[자동 촬영] 셔터 소리를 못 읽었다:', e.message); } this.loading = false;
  }
  /** 찍기 바로 앞에 거리 소리를 35%로 줄였다가 0.8초 안에 되돌린다 */
  quiet() { if (!this.buf || !this.hush) return; const g = this.hush.gain, t = this.hush.context.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0.35, t + 0.06); g.setValueAtTime(0.35, t + 0.28); g.linearRampToValueAtTime(1, t + 0.86); }
  click() {
    const S = this.D.sound, x = S?.ctx; if (!this.buf || !S.master || x.state !== 'running') return;
    const s = x.createBufferSource(), g = x.createGain(); s.buffer = this.buf; g.gain.value = 1; s.connect(g).connect(S.master); s.start();
  }
  // ── 뷰파인더 ──
  ui() {
    const s = document.createElement('style'); s.textContent = `
body.shooting :is(#hud, #icons, #lcd, #lcdDrop, #strip, #mix, #reel, #camVig, #uiShow, #afPt) { opacity: 0 !important; pointer-events: none !important; transition: opacity 0.2s; }
#finder { position: fixed; inset: 0; z-index: 30; pointer-events: none; overflow: hidden; color: ${INK}; font: 500 16px 'Barlow Condensed', 'Pretendard', sans-serif; letter-spacing: 0.06em; } #finder[hidden], #finder [hidden] { display: none; }
#finder .fr { position: absolute; opacity: 0; transition: opacity 0.25s; box-shadow: 0 0 0 200vmax rgba(6, 5, 4, 0.8); } #finder.in .fr { opacity: 1; } #finder .fr:has(.rev.in) { box-shadow: 0 0 0 200vmax #060504; }
#finder .af { position: absolute; width: 44px; height: 30px; margin: -15px 0 0 -22px; opacity: 0.55; --c: #fff; background: linear-gradient(var(--c) 0 0) 0 0 / 10px 1.5px, linear-gradient(var(--c) 0 0) 0 0 / 1.5px 8px, linear-gradient(var(--c) 0 0) 100% 0 / 10px 1.5px, linear-gradient(var(--c) 0 0) 100% 0 / 1.5px 8px, linear-gradient(var(--c) 0 0) 0 100% / 10px 1.5px, linear-gradient(var(--c) 0 0) 0 100% / 1.5px 8px, linear-gradient(var(--c) 0 0) 100% 100% / 10px 1.5px, linear-gradient(var(--c) 0 0) 100% 100% / 1.5px 8px; background-repeat: no-repeat; } #finder.ok .af { --c: ${INK}; opacity: 1; }
#finder .info { position: absolute; left: 0; right: 0; top: calc(100% + 10px); display: flex; gap: 20px; font-variant-numeric: tabular-nums; } #finder .info b { font-weight: 500; } #finder .info i { font-style: normal; font-size: 13px; margin-left: 2px; } #finder .info .n { margin-left: auto; }
#finder .rev { position: absolute; inset: 0; opacity: 0; transition: opacity 0.35s; } #finder .rev.in { opacity: 1; transition: none; } #finder .rev canvas { display: block; width: 100%; height: 100%; }
#finder .blk { position: absolute; inset: 0; background: #000; }`;
    document.head.append(s); const el = (this.el = document.createElement('div')); el.id = 'finder'; el.hidden = true; el.setAttribute('aria-hidden', 'true'); el.innerHTML = '<div class="fr"><div class="af"></div><div class="rev"></div><div class="info"></div></div><div class="blk" hidden></div>'; document.body.append(el);
    const $ = q => el.querySelector(q); this.fr = $('.fr'); this.af = $('.af'); this.rev = $('.rev'); this.info = $('.info'); this.blk = $('.blk');
  }
}
