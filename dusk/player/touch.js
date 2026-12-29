// 손가락 조작(폰·태블릿). 마우스와 키보드가 하던 일을 화면에서 하게 한다.
// - 왼쪽 아래를 누르면 그 자리에 조이스틱이 생긴다. 바깥 고리까지 밀면 뛴다. 나머지 화면을 끌면 둘러본다.
// - 오른쪽 위 단추: 카메라, 필름, 소리, 설정(화질, 흔들림 세기, 처음 자리, 초당 장면 수, 전체 화면). 한 번에 하나만 열린다.
//   「UI」 5단계(2026-12-15): bar: false면 이 단추 막대와 설정 판을 만들지 않는다(아이콘 줄 ui/hud.js와 판 ui/lcd.js·ui/panels.js가 대신한다). 조이스틱·둘러보기는 그대로.
// - 컴퓨터에서는 아무것도 안 보인다. 처음 손가락이 닿으면 켜진다.
// 모양, 크기, 감도는 Claude가 정했다(예오스 결정 아님).
const R = 52, RUN = 1.45, DEAD = 0.18; // 조이스틱 반지름(px), 뛰기 시작하는 거리(반지름의 배), 안 움직이는 가운데
export const QKEY = 'dusk.q';
const save = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* 저장 못 해도 이번에는 된다 */ } };

export class Touch {
  constructor({ canvas, startEl, statsEl, player, start, gait, quality, lookScale, bar = true }) {
    Object.assign(this, { canvas, startEl, statsEl, player, startPos: start, gait, quality, lookScale, bar, on: false, f: 0, s: 0, run: false, stick: null, look: null });
    if (matchMedia('(pointer: coarse)').matches) this.enable(); else addEventListener('touchstart', () => this.enable(), { once: true, passive: true });
  }
  enable() {
    if (this.on) return; this.on = true; document.body.classList.add('touch'); this.build();
    const c = this.canvas, o = { passive: false };
    c.addEventListener('touchstart', e => { e.preventDefault(); this.open(null); for (const t of e.changedTouches) this.down(t); }, o);
    c.addEventListener('touchmove', e => { e.preventDefault(); for (const t of e.changedTouches) this.move(t); }, o);
    for (const n of ['touchend', 'touchcancel']) c.addEventListener(n, e => { e.preventDefault(); for (const t of e.changedTouches) this.up(t); }, o);
    addEventListener('blur', () => this.clear()); document.addEventListener('visibilitychange', () => this.clear());
    for (const n of ['gesturestart', 'contextmenu']) document.addEventListener(n, e => e.preventDefault());
  }
  down(t) {
    if (!this.stick && !document.body.classList.contains('in-cab') && t.clientX < innerWidth * 0.45 && t.clientY > innerHeight * 0.35) { this.stick = { id: t.identifier, x: t.clientX, y: t.clientY }; this.base.style.left = t.clientX + 'px'; this.base.style.top = t.clientY + 'px'; this.base.classList.add('use'); this.knob(0, 0); }
    else if (!this.look) this.look = { id: t.identifier, x: t.clientX, y: t.clientY };
  }
  move(t) {
    if (this.stick?.id === t.identifier) {
      let dx = (t.clientX - this.stick.x) / R, dy = (t.clientY - this.stick.y) / R; const m = Math.hypot(dx, dy);
      this.run = m > RUN; if (m > DEAD) { this.s = dx / m; this.f = -dy / m; } else this.f = this.s = 0;
      const k = Math.min(1, (this.run ? RUN : 1) / Math.max(m, 1e-6)); this.knob(dx * k, dy * k); this.base.classList.toggle('run', this.run);
    } else if (this.look?.id === t.identifier) {
      const g = 0.0052 * this.lookScale(), p = this.player; p.yaw -= (t.clientX - this.look.x) * g; p.pitch = Math.max(-1.4, Math.min(1.4, p.pitch - (t.clientY - this.look.y) * g * 0.8)); this.look.x = t.clientX; this.look.y = t.clientY;
    }
  }
  up(t) { if (this.stick?.id === t.identifier) this.clear(true); if (this.look?.id === t.identifier) this.look = null; }
  clear(stickOnly) { this.stick = null; this.f = this.s = 0; this.run = false; if (this.base) { this.base.classList.remove('use', 'run'); this.base.style.left = this.base.style.top = ''; this.knob(0, 0); } if (!stickOnly) this.look = null; }
  knob(x, y) { this.kn.style.transform = `translate(${x * R}px, ${y * R}px)`; }
  open(id) { this.panel = this.panel === id ? null : id; for (const n of ['film', 'snd', 'cam', 'opt']) document.getElementById(n)?.classList.toggle('open', n === this.panel); for (const b of this.btns) b.setAttribute('aria-expanded', b.dataset.p === this.panel); }
  build() {
    const css = document.createElement('style');
    css.textContent = `
body.touch { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; overscroll-behavior: none; -webkit-tap-highlight-color: transparent; }
body.touch #film, body.touch #snd, body.touch #cam, #opt { display: none; left: auto; right: calc(12px + env(safe-area-inset-right)); top: calc(66px + env(safe-area-inset-top)); bottom: auto; width: 210px; max-height: calc(100% - 84px - env(safe-area-inset-top) - env(safe-area-inset-bottom)); overflow: auto; touch-action: pan-y; }
body.touch #film.open { display: flex; } body.touch #snd.open, body.touch #cam.open, #opt.open { display: block; } body.touch #film header small { display: none; } body.touch #film label small { display: inline; } body.touch #film button { padding: 10px 8px; } body.touch #snd input, body.touch #film input, body.touch #cam input, #opt input { height: 28px; } body.touch #snd button, body.touch #cam button { padding: 9px 0; }
#opt { position: fixed; z-index: 12; box-sizing: border-box; padding: 10px 12px 12px; color: #fff; font-size: 13px; line-height: 1.6; background: rgba(16, 24, 48, .78); border-radius: 10px; } #opt b { font-weight: 600; } #opt div { display: flex; gap: 6px; margin: 4px 0 10px; } #opt label { display: block; margin-bottom: 6px; } #opt label span { float: right; opacity: .75; } #opt input { width: 100%; margin: 0; accent-color: #ffb877; }
#opt button { flex: 1; padding: 9px 0; border: 0; border-radius: 6px; background: rgba(255, 255, 255, .14); color: inherit; font: inherit; font-size: 13px; } #opt button[aria-pressed=true] { background: #ffb877; color: #1a1f33; font-weight: 600; }
#tbar { position: fixed; z-index: 13; right: calc(12px + env(safe-area-inset-right)); top: calc(12px + env(safe-area-inset-top)); display: flex; gap: 8px; } #tbar button { min-width: 54px; height: 44px; padding: 0 12px; border: 0; border-radius: 10px; background: rgba(16, 24, 48, .55); color: #fff; font: inherit; font-size: 14px; } #tbar button[aria-expanded=true] { background: #ffb877; color: #1a1f33; font-weight: 600; }
#stick { position: fixed; z-index: 9; left: calc(84px + env(safe-area-inset-left)); top: calc(100% - 104px - env(safe-area-inset-bottom)); width: 0; height: 0; pointer-events: none; opacity: .45; transition: opacity .2s; } #stick.use { opacity: .9; }
#stick i { position: absolute; border-radius: 50%; box-sizing: border-box; } #stick i:nth-child(1) { width: ${2 * R * RUN + 14}px; height: ${2 * R * RUN + 14}px; left: ${-R * RUN - 7}px; top: ${-R * RUN - 7}px; border: 1.5px dashed rgba(255, 255, 255, .35); } #stick.run i:nth-child(1) { border: 2px solid #ffb877; }
#stick i:nth-child(2) { width: ${2 * R}px; height: ${2 * R}px; left: ${-R}px; top: ${-R}px; border: 2px solid rgba(255, 255, 255, .6); background: rgba(16, 24, 48, .25); } #stick i:nth-child(3) { width: 48px; height: 48px; left: -24px; top: -24px; background: rgba(255, 255, 255, .75); } #stick.run i:nth-child(3) { background: #ffb877; }
body.touch #stats { top: calc(12px + env(safe-area-inset-top)); left: calc(12px + env(safe-area-inset-left)); z-index: 8; font-size: 11px; max-width: 46vw; white-space: pre-wrap; }
body.touch #start .pc { display: none; } body:not(.touch) #start .ph { display: none; } body.touch #start div { margin: 0 16px; }`;
    document.head.append(css);
    this.base = document.createElement('div'); this.base.id = 'stick'; this.base.innerHTML = '<i></i><i></i><i></i>'; this.kn = this.base.lastChild;
    if (!this.bar) { this.btns = []; document.body.append(this.base); return; }
    const bar = document.createElement('div'); bar.id = 'tbar';
    this.btns = [['cam', '카메라'], ['film', '필름'], ['snd', '소리'], ['opt', '설정']].map(([p, n]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.dataset.p = p; b.setAttribute('aria-expanded', false); b.onclick = () => this.open(p); bar.append(b); return b; });
    const opt = document.createElement('div'); opt.id = 'opt';
    const group = (title, items) => { const h = document.createElement('b'), d = document.createElement('div'); h.textContent = title; const bs = items.map(([n, fn, on]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = n; if (on !== undefined) b.setAttribute('aria-pressed', on); b.onclick = () => fn(b); d.append(b); return b; }); opt.append(h, d); return bs; };
    group('화질 (다시 불러온다)', [['낮음', 'low'], ['중간', 'mid'], ['높음', 'high']].map(([n, v]) => [n, () => { save(QKEY, v); (window.__dusk?.stay ? window.__dusk.stay() : location.reload()); }, v === this.quality]));
    const l = document.createElement('label'), sp = document.createElement('span'), r = document.createElement('input'); r.type = 'range'; r.min = 0; r.max = 150; r.step = 10; r.value = this.gait.step * 100; l.append('걸을 때 흔들림', sp, r); opt.append(l);
    const show = () => { sp.textContent = Math.round(this.gait.step * 100) + '%'; }; r.oninput = () => { this.gait.step = r.value / 100; show(); }; show();
    const more = [['처음 자리', () => { Object.assign(this.player, this.startPos); this.open(null); }], ['속도 표시', b => { this.statsEl.hidden = !this.statsEl.hidden; b.setAttribute('aria-pressed', !this.statsEl.hidden); }, !this.statsEl.hidden], ['시간 빨리', b => { const d = window.__dusk?.day; if (d) { d.fastLock = !d.fastLock; b.setAttribute('aria-pressed', d.fastLock); } }, false], ['GPU 측정', () => { this.open(null); this.statsEl.hidden = false; this.statsEl.textContent = '재는 중… (몇 초 걸린다)'; setTimeout(() => window.__dusk?.measure(), 50); }]];
    if (document.fullscreenEnabled) more.push(['전체 화면', () => { (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}); }]);
    group('그 밖', more);
    document.body.append(this.base, bar, opt);
  }
}
