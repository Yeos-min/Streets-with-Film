// 「촬영 모드」(2026-12-18, 예오스: F를 누르면 바로 찍지 않고 촬영 모드로 들어간다. 자동 사진과 비슷한 틀이 나오고, 스페이스바로 찰칵, Esc나 F로 다시 관람. R은 카메라 돌리기. 구도 보조선은 이때만).
// - 12-16의 「직접 찍기」(F를 누르면 지금 화면을 그대로)를 바꾼 것이다. 뷰파인더·들고 내리는 움직임·셔터 소리는 자동 사진의 것(stage.js)을 그대로 빌린다.
// - 틀 안이 곧 찍히는 사진이다. 카메라 판의 값 그대로(화각·조리개·초점·노출·셔터·필터·필름·화면 비율). FULL이면 자동 사진처럼 3:2. 우산을 쓰고 있으면 우산도 나온다. 사진가는 끼어들지 않는다.
// - 세로(R): 카메라를 90도 돌린 것과 같다. 같은 렌즈로 위아래가 넓어진다. 틀만 서고, 찍을 때 화면 밖에서 그 모양의 큰 그림으로 그린다(화면 크기에 묶이지 않는다).
// - 드는 동안 걷기 키로 움직일 수 있다. 자동 산책은 그 자리에 서서 기다렸다가 내리면 이어서 걷는다. 차 안에서도 된다(차는 달린다).
// - G: 이때만 구도 보조선을 바꾼다(자동 산책 글쇠는 이 동안 안 듣는다). 폰은 셔터 단추로 들어가고, 안에 돌리기·보조선·나가기 단추가 있다.
// - Esc로 마우스가 풀려도 카메라 판은 안 뜬다(관람). 한 번 더 누르면 카메라 판. 화면을 누르면 다시 둘러본다.
// 보여 주는 시간, 틀 크기, G, 폰 단추의 자리와 크기는 Claude가 정했다.
import { FN, MM, FOCUS, shutText } from '../fx/lens.js';
import { expose, plan, samples } from './shutter.js';
import { filterName } from './stage.js';
import { GUIDES } from '../ui/guide.js';

const UP = 0.45, DOWN = 0.35, TURN = 0.22, EDGE = 1600, ease = x => x * x * (3 - 2 * x), tan = d => Math.tan((d * Math.PI) / 360), fov = t => (2 * Math.atan(t) * 180) / Math.PI;
const I = p => `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const ROT = '<rect x="3" y="10.5" width="12" height="9" rx="1"/><path d="M13 4.5a6.5 6.5 0 0 1 6.5 6.5M19.5 11l-2.3-2.1M19.5 11l2-2.4"/>', GRID = '<rect x="3.5" y="5" width="17" height="14"/><path d="M9.2 5v14M14.8 5v14M3.5 9.7h17M3.5 14.3h17"/>', X = '<path d="M6 6l12 12M18 6L6 18"/>';

export class Snap {
  /** A: AutoShot */
  constructor(A) {
    this.A = A; this.S = A.stage; this.on = false; this.want = false; this.k = 0; this.st = null; this.t0 = 0; this.port = innerHeight > innerWidth; this.r = this.port ? 1 : 0; this.free = false; this.last = performance.now();
    const s = document.createElement('style'); s.textContent = `
#finder .ctl { display: none; } #finder.man .info { gap: 4px 20px; } #finder .info b { white-space: nowrap; } #finder.man .fr { transition: opacity 0.2s; } #finder:not(.man) #guide { display: none; } #finder .fr:has(.rev.in) #guide, #finder .fr:has(.rev.in) .af { visibility: hidden; }
#snapBtn { display: none; } body.touch #snapBtn { position: fixed; z-index: 10; right: calc(26px + env(safe-area-inset-right)); bottom: calc(64px + env(safe-area-inset-bottom)); display: block; } #snapBtn, #finder .sh { width: 68px; height: 68px; padding: 0; border: 3px solid rgba(255, 255, 255, 0.85); border-radius: 50%; background: transparent; touch-action: none; -webkit-tap-highlight-color: transparent; } #snapBtn::after, #finder .sh::after { content: ''; position: absolute; inset: 5px; border-radius: 50%; background: rgba(255, 255, 255, 0.85); transition: transform 0.08s; } #snapBtn:active::after, #finder .sh:active::after { transform: scale(0.88); }
#snapBtn:focus-visible, #finder .ctl button:focus-visible { outline: 2px solid #ffb877; outline-offset: 3px; } body.cam-open #snapBtn, body.ui-off #snapBtn, body.shooting #snapBtn, body.prestart #snapBtn { display: none !important; } body.shooting #fsBtn { opacity: 0; pointer-events: none; }
body.touch #finder.man .ctl { display: contents; } #finder .ctl button { position: absolute; pointer-events: auto; } #finder .ctl .b { width: 48px; height: 48px; padding: 0; border: 0; border-radius: 50%; background: rgba(0, 0, 0, 0.35); color: rgba(236, 239, 242, 0.9); display: flex; align-items: center; justify-content: center; touch-action: none; -webkit-tap-highlight-color: transparent; } #finder .ctl .b[aria-pressed=true] { color: #ffb877; }
#finder .sh { right: calc(26px + env(safe-area-inset-right)); top: calc(50% - 34px); } #finder .ro { right: calc(36px + env(safe-area-inset-right)); top: calc(50% + 58px); } #finder .gr { right: calc(36px + env(safe-area-inset-right)); top: calc(50% - 106px); } #finder .x { right: calc(10px + env(safe-area-inset-right)); top: calc(8px + env(safe-area-inset-top)); }
@media (orientation: portrait) { #finder .sh { right: auto; left: calc(50% - 34px); top: auto; bottom: calc(26px + env(safe-area-inset-bottom)); } #finder .ro, #finder .gr { top: auto; bottom: calc(36px + env(safe-area-inset-bottom)); } #finder .ro { right: calc(50% - 110px); } #finder .gr { right: auto; left: calc(50% - 110px); } }`;
    document.head.append(s);
    const mk = (cls, name, fn, html = '') => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.setAttribute('aria-label', name); b.innerHTML = html; b.onclick = () => { fn(); b.blur(); }; return b; };
    const b = (this.btn = mk('', '카메라 들기', () => this.toggle())); b.id = 'snapBtn'; document.body.append(b);
    const c = document.createElement('div'); c.className = 'ctl'; c.append(mk('sh', '찍기', () => this.press()), mk('b ro', '세로·가로', () => this.turn(), I(ROT)), (this.gb = mk('b gr', '구도 보조선', () => this.grid(), I(GRID))), mk('b x', '나가기', () => this.set(false), I(X))); this.S.el.removeAttribute('aria-hidden'); this.S.el.append(c); this.ctl = c;
    this.guide = window.__dusk.lcd?.guide; this.guide?.mount(this.S.fr);
    // 촬영 모드의 글쇠는 다른 것보다 먼저 받는다
    addEventListener('keydown', e => {
      if (e.ctrlKey || e.metaKey || e.altKey || document.body.classList.contains('prestart') || this.A.view.el) return; const B = e.target?.closest?.('button, input, select, textarea');
      if (e.code === 'KeyF') { if (B || window.__dusk.fly?.on) return; e.preventDefault(); if (!e.repeat) this.toggle(); return; }
      if (!this.on && !this.want) { if (e.code === 'Escape' && this.free && !document.pointerLockElement) { this.free = false; document.dispatchEvent(new Event('pointerlockchange')); } return; } // 관람으로 돌아온 뒤의 Esc: 미뤄 둔 카메라 판을 연다
      const f = { Space: () => this.press(), KeyR: () => this.turn(), KeyG: () => this.grid(), Escape: () => this.set(false) }[e.code]; if (!f) return; e.preventDefault(); e.stopPropagation(); if (!e.repeat) f();
    }, true);
    // 크롬은 마우스가 잠긴 동안의 Esc를 글쇠로 알려 주지 않고 잠금만 푼다. 그 알림을 여기서 먼저 받아 카메라 판이 뜨지 않게 한다
    document.addEventListener('pointerlockchange', e => { if (document.pointerLockElement) { this.free = false; return; } if (!this.on || this.A.view.el || document.hidden || !document.hasFocus()) { if (this.on) this.set(false); return; } e.stopImmediatePropagation(); this.free = true; this.freeAt = performance.now(); this.set(false); }, true);
    document.getElementById('view').addEventListener('click', () => { if (!this.free) return; setTimeout(() => { if (this.free && !document.pointerLockElement) window.__dusk.renderer.domElement.requestPointerLock()?.catch?.(() => {}); }, Math.max(0, 1350 - (performance.now() - this.freeAt))); }); // Esc 직후 1초쯤은 크롬이 다시 잠그기를 막는다
  }
  // ── 들고 내리기 ──
  toggle() { this.set(!(this.on || this.want)); }
  set(v) {
    const A = this.A, S = this.S, D = window.__dusk; if (!v) { this.want = false; if (!this.on) return; this.on = false; this.k0 = this.k; S.el.classList.remove('in'); this.t = 0; S.raiser.scene(false); return; }
    if (this.on || A.view.el || D.fly?.on || document.body.classList.contains('prestart')) return; if (S.on) { this.want = true; S.halt = false; if (!['click', 'review', 'lower'].includes(S.st)) S.to('lower'); return; } // 자동 사진이 찍으려던 중이면 그만두게 하고 이어서 든다
    if (!document.body.classList.contains('touch') && !document.pointerLockElement) D.renderer.domElement.requestPointerLock()?.catch?.(() => {});
    if (document.body.classList.contains('touch') && !this.k) { this.port = innerHeight > innerWidth; this.r = this.port ? 1 : 0; } // 폰은 들고 있는 방향으로 시작한다
    document.activeElement?.blur?.(); this.want = false; this.on = true; this.free = false; this.k0 = this.k; this.t = 0; this.hk = ''; S.man = this; S.halt = false; S.loadClick(); S.raiser.scene(true); document.body.classList.add('shooting'); S.rev.replaceChildren(); S.rev.classList.remove('in'); S.blk.hidden = true; S.el.classList.remove('ok'); S.el.classList.add('man'); S.el.hidden = false; D.fullFrame(true); this.at0 = [D.player.x, D.player.y];
    if (D.hud?.cam) D.hud.setCam(false); this.mark(); this.layout();
  }
  done() { const S = this.S, D = window.__dusk, W = D.autowalk; this.k = 0; S.man = null; S.el.hidden = true; S.el.classList.remove('man'); S.rev.replaceChildren(); document.body.classList.remove('shooting'); D.fullFrame(false); S.lp.f = FN[D.lens.v.f]; if (W.on && Math.hypot(D.player.x - this.at0[0], D.player.y - this.at0[1]) > 1) { W.planner.reset?.(); W.fresh = true; } this.A.wait = Math.max(this.A.wait, 8); }
  turn() { if (this.on && !this.st) this.port = !this.port; }
  grid() { const g = this.guide; if (!g || !this.on) return; g.set((g.i + 1) % GUIDES.length); window.__dusk.lcd.draw(); this.mark(); }
  mark() { this.gb.setAttribute('aria-pressed', !!this.guide?.i); }
  press() { const A = this.A; if (!this.on || this.k < 0.9 || this.st || (this.r > 0 && this.r < 1) || !A.rolls.loaded || A.rolls.full) return; this.st = 'ask'; }
  // ── 틀 ──
  /** 필름의 긴 변 ÷ 짧은 변. FULL이면 3:2 */
  get ar() { const L = window.__dusk.lcd; return L?.aspects[L.aspect()][1] || 1.5; }
  /** 지금 렌즈로 사진에 담기는 위아래 절반(탄젠트). 36×24mm 필름에서 비율만큼 잘라 쓴다 */
  half(port, ar = this.ar) { const long = Math.min(36, 24 * ar); return (port ? long : long / ar) / 2 / MM[window.__dusk.lens.v.mm]; }
  layout() {
    const S = this.S, D = window.__dusk, c = D.renderer.domElement.getBoundingClientRect(), ar = this.ar, q = ease(this.r), mix = (a, b) => a + (b - a) * q, side = document.body.classList.contains('touch') && innerWidth > innerHeight, mw = side ? c.width - 230 : c.width * 0.92, h0 = Math.min(c.height * 0.82, mw / ar), h1 = Math.min(c.height * 0.82, mw * ar), w = mix(h0 * ar, h1 / ar), h = mix(h0, h1);
    this.box = h / c.height; this.hh = mix(this.half(false, ar), this.half(true, ar));
    const p = S.lp, dof = p.f > 0 && !FOCUS[D.lens.v.foc] && p.af > 0, key = [w, h, c.left, c.top, c.width, dof && p.af === 1 ? p.pt.x + '/' + p.pt.y : dof].join(); if (key !== this.key) {
      this.key = key; Object.assign(S.fr.style, { width: w + 'px', height: h + 'px', left: c.left + (c.width - w) / 2 + 'px', top: c.top + (c.height - h) / 2 + 'px' }); this.guide?.draw(w, h);
      const [u, v] = p.af === 1 ? [p.pt.x - 0.5, 0.5 - p.pt.y] : [0, 0]; S.af.style.display = dof ? '' : 'none'; S.af.style.left = 50 + ((u * c.width) / w) * 100 + '%'; S.af.style.top = 50 + ((v * c.height) / h) * 100 + '%'; }
    if (!(this.n = ((this.n || 0) + 1) % 8) || !this.hk) { const f = FN[D.lens.v.f], t = plan(D, { self: true, f: D.lens.stop, ex: 1 }).t, fl = p.enabled ? filterName({ star: p.starAmt ? p.star : 0, mist: p.amount ? p.mist : 0 }) : '', hk = [MM[D.lens.v.mm], f, t, fl, this.A.rolls.next].join(); if (hk !== this.hk) { this.hk = hk; S.info.innerHTML = `<b>${MM[D.lens.v.mm]}<i>mm</i></b>${f ? `<b>F${f}</b>` : ''}<b>${shutText(t)}</b>${fl ? `<b>${fl}</b>` : ''}<b class="n">${S.label()}</b>`; } }
  }
  // ── stage.js가 끼어드는 자리에서 부른다 ──
  /** 자동 산책: 걷기 키를 쓰면 그대로 걷고, 아니면 그 자리에 선다(꺼지지는 않는다) */
  walk(orig, p, dt) { const W = window.__dusk.autowalk; if (!W.on) return orig(p, dt); return W.keysUsed() ? null : { f: 0, s: 0, run: false, yaw: W.yaw, vt: 0 }; }
  /** 화각: 틀 안이 사진이 되게 */
  pose() { const c = window.__dusk.camera, a = tan(c.fov), b = this.hh / this.box; c.fov = fov(Math.exp(Math.log(a) + (Math.log(b) - Math.log(a)) * this.k)); c.updateProjectionMatrix(); c.updateMatrixWorld(); }
  /** 흐림: 틀이 화면보다 작은 만큼, 자른 만큼 조리개를 고쳐야 틀 안의 흐림이 사진과 같다 */
  get fn() { return FN[window.__dusk.lens.v.f]; }
  blur(bx) { const D = window.__dusk, c = D.camera, p = this.S.lp, v = c.aspect < 1, me = (12 / tan(c.fov)) * (v ? 1.5 : 1), mm = MM[D.lens.v.mm]; return (me * me * this.fn * 2 * this.hh * mm) / ((v ? 36 : 24) * mm * mm * bx); }
  optics() { if (this.fn) this.S.lp.f = this.fn + (this.blur(this.box) - this.fn) * this.k; }
  // ── 매 프레임(화면을 그린 바로 뒤). 일하는 중이면 true ──
  frame() {
    const S = this.S, D = window.__dusk, now = performance.now(), dt = Math.min(0.05, (now - this.last) / 1000); this.last = now; if (!S.buf && !this.tried && D.sound?.ctx) { this.tried = true; S.loadClick(); } // 셔터 소리를 미리 읽어 둔다(누르는 순간 늦지 않게)
    if (this.want && !S.on) { this.want = false; this.set(true); } if (S.man !== this) return false;
    if (this.A.view.el || D.fly?.on) this.set(false);
    const turn = this.port ? 1 : 0; if (this.r !== turn) this.r = turn ? Math.min(1, this.r + dt / TURN) : Math.max(0, this.r - dt / TURN);
    if (!this.st) { this.t += dt; if (this.on) { this.k = this.k0 + (1 - this.k0) * ease(Math.min(1, this.t / UP)); if (this.t > 0.12) S.el.classList.add('in'); } else { this.k = this.k0 * (1 - ease(Math.min(1, this.t / DOWN))); if (this.t >= DOWN) { this.done(); return true; } } }
    this.layout();
    if (this.st === 'ask') { S.blk.hidden = false; S.quiet(); S.click(); this.st = 'open'; this.t0 = now; }
    else if (this.st === 'open') { const [c, cam] = this.shoot(); this.shut = cam.shutter; this.A.keep(c, cam); S.rev.replaceChildren(c); this.st = 'dark'; } // 까만 화면이 먼저 나간 다음 프레임에 찍는다
    else if (this.st === 'dark') { if (now - this.t0 >= Math.max(0.11, this.shut) * 1000) { S.blk.hidden = true; S.rev.classList.add('in'); this.st = 'show'; this.t1 = now; } }
    else if (this.st === 'show' && now - this.t1 > (this.shut > 1 / 30 ? 1300 : 800)) { S.rev.classList.remove('in'); this.st = null; } // 흐른 사진은 화면과 다르므로 조금 더 보여 준다
    return true;
  }
  shoot(edge = EDGE) {
    const D = window.__dusk, { camera: c, composer, renderer: r, sky, floor, rain, traffic, lens, player: P } = D, ph = this.A.ph, lp = this.S.lp, dom = r.domElement, ar = this.ar, port = this.port, keep = { pos: c.position.clone(), rot: c.rotation.clone(), fov: c.fov };
    const long = Math.min(edge, Math.max(dom.width, dom.height)), short = Math.round(long / ar), W = port ? short : long, H = port ? long : short, o = { self: true, f: lens.stop, ex: 1 }, S = plan(D, o), n = ph.n || Math.max(10, Math.min(samples(S.t), Math.round(1800 / (ph.msEach || 50)))), out = document.createElement('canvas');
    const ld = D.lensDrops, ldOn = ld?.enabled, draw = () => { sky.position.copy(c.position); rain.update(traffic.t, c.position, floor.material.uniforms.uCarN.value); floor.material.uniforms.uTime.value = D.dropPass.time = traffic.t; floor.update(c, sky); composer.render(); };
    D.photoFrame(W, H); let t0 = performance.now(); // 사진 모양의 그림판으로 바꿔 그리고, 다 그리면 화면 크기로 되돌린다(그동안 화면은 까맣다)
    try {
      c.aspect = W / H; c.fov = fov(this.hh); c.updateProjectionMatrix(); c.updateMatrixWorld(); const f0 = lp.f; D.flareSnap(this.fn); if (this.fn) lp.f = this.blur(1); if (ld) ld.enabled = false; lp.hold = true; // 열려 있는 동안 초점은 그대로
      try { expose(D, ph.xp, ph.sm, { ...S, n, draw, aim: () => {}, cell: 1.35 }); } finally { lp.hold = false; lp.f = f0; if (ld) ld.enabled = ldOn; }
      out.width = W; out.height = H; out.getContext('2d', { alpha: false }).drawImage(dom, 0, 0, W, H); ph.msEach = (performance.now() - t0) / n;
    } finally { c.position.copy(keep.pos); c.rotation.copy(keep.rot); c.fov = keep.fov; D.photoFrame(); c.updateMatrixWorld(); }
    return [out, { self: true, port, mm: MM[lens.v.mm], f: this.fn || undefined, shutter: S.t, iso: Math.round(S.iso), n, filter: lp.enabled ? filterName({ star: lp.starAmt ? lp.star : 0, mist: lp.amount ? lp.mist : 0 }) : '', at: [P.x, P.y, c.position.y], dir: [P.yaw, P.pitch] }];
  }
}
