// UI 1단계(2026-12-15, 예오스가 정한 것: 기획 md 15장 「UI」). 걷는 중 필름 테두리 글자 한 줄, 오른쪽 위 아이콘, UI 숨김.
// - 한 줄(#hud): 화면 아래 가장자리. 왼쪽 자동·자전거, 가운데 번호 ▸ 필름 이름 ▸ 번호A, 오른쪽 화각·화면 비율.
//   번호는 지금 롤에서 다음에 찍을 장(?photo일 때, 진짜 필름 가장자리의 프레임 번호처럼). 롤이 없으면 번호와 ▸는 빼고 필름 이름만(2026-12-16 예오스).
//   예전에는 필름 목록의 몇 번째 필름이었다(뜻이 안 통했다). 카메라 판 맨 위 숫자(this.film.num)는 그대로 몇 번째 필름.
//   번호는 필름 목록(luts/list.json, 필름 고르기와 같은 차례)에서의 자리다. 자동 촬영이 생기면 매수로 바꾼다.
//   필름 이름은 lut.name을 보고 바꾼다: 색이 실제로 바뀐 뒤에 이름이 바뀐다(「필름이 늦게 바뀐다」 피드백의 「이름이 색보다 먼저 뜬다」).
// - 아이콘(#icons): 마우스가 풀려 있을 때만(다른 판처럼). 우산·자동·자전거·소리·설정·UI 숨김. 소리·설정 아이콘은 4단계(ui/panels.js)에서 판을 연다.
//   3단계(2026-12-15)에서 오른쪽 필름 목록이 아래 띠로 바뀌어 오른쪽 끝으로 옮겼다.
//   폰(5단계, 2026-12-15): 예전 글자 막대(touch.js) 대신 같은 아이콘 줄을 늘 보인다. 맨 앞에 카메라 아이콘: LCD 판과 필름 릴을 같이 연다(body.cam-open, 'dusk-cam' 알림).
//   화면(장면)을 만지면 열린 판이 닫힌다(예전 막대와 같다, ui/panels.js linkCam).
// - UI 숨김: H 또는 눈 아이콘. 한 줄·아이콘·판·알림을 다 숨기고 장면만 남긴다. 폰도 숨김 단추는 아이콘 줄 끝. 숨긴 동안 구석에 옅은 눈 하나만 남고, 조이스틱은 손가락을 대면 나온다.
// 크기·여백·투명도·자리는 Claude가 정했다.
import { ICON, svg } from './icons.js';

const HIDE = /^(identity|test_[a-z])$/; // 필름 고르기(fx/lutpicker.js)와 같은 목록을 쓴다
const label = n => (n ? n.replace(/-SRGB$/i, '').replace(/-/g, ' ') : '원래 색');
const OR = '#ffb877';

export class Hud {
  /** opt = { lut, lensMM(): 화각 mm, aspect(): 화면 비율 이름(전체면 ''), autowalk, sim, setBike, umbrella, sound, base: main.js의 import.meta.url } */
  constructor(opt) {
    Object.assign(this, opt); this.list = [null]; this.off = false; this.last = '';
    this.touch = document.body.classList.contains('touch') || matchMedia('(pointer: coarse)').matches;
    this.css(); this.build();
    fetch(new URL('luts/list.json', this.base), { cache: 'no-store' }).then(r => (r.ok ? r.json() : [])).then(a => { this.list = [null, ...a.map(n => n.replace(/\.cube$/i, '')).filter(n => !HIDE.test(n))]; this.last = ''; this.draw(); }).catch(() => {});
    addEventListener('keydown', e => { if (e.code === 'KeyH' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) this.setOff(!this.off); });
    document.addEventListener('pointerlockchange', () => this.show());
    addEventListener('touchstart', () => { if (!this.touch) { this.touch = true; this.show(); } }, { once: true, passive: true });
    setInterval(() => this.draw(), 150); this.draw(); this.show();
  }
  css() {
    const f = n => new URL('fonts/' + n, this.base).href, s = document.createElement('style');
    s.textContent = `
@font-face { font-family: 'Barlow Condensed'; font-weight: 500; src: url(${f('BarlowCondensed-Medium.latin.woff2')}) format('woff2'); font-display: swap; }
@font-face { font-family: 'Barlow Condensed'; font-weight: 600; src: url(${f('BarlowCondensed-SemiBold.latin.woff2')}) format('woff2'); font-display: swap; }
#hud { position: fixed; left: 0; right: 0; bottom: calc(16px + env(safe-area-inset-bottom)); padding: 0 32px; display: flex; justify-content: space-between; align-items: baseline; z-index: 9; pointer-events: none; font: 500 15px 'Barlow Condensed', 'Pretendard', 'Malgun Gothic', sans-serif; letter-spacing: 0.16em; color: ${OR}; text-shadow: 0 0 8px rgba(255, 140, 50, 0.45), 0 1px 3px rgba(0, 0, 0, 0.55); white-space: nowrap; }
#hud > div { display: flex; gap: 20px; align-items: baseline; } #hud .c { gap: 16px; } #hud .dim { opacity: 0.55; } #hud .off { opacity: 0.3; } #hud .nm { font-size: 21px; font-weight: 600; letter-spacing: 0.22em; }
body.touch #hud { justify-content: center; font-size: 12px; } body.touch #hud .l, body.touch #hud .r { display: none; } body.touch #hud .nm { font-size: 17px; }
@media (orientation: portrait) { body.touch #hud { justify-content: flex-end; padding-right: calc(16px + env(safe-area-inset-right)); bottom: calc(18px + env(safe-area-inset-bottom)); } body.touch #hud .n1, body.touch #hud .a1 { display: none; } }
#icons { position: fixed; right: 14px; top: 14px; z-index: 12; display: flex; gap: 6px; } #icons[hidden] { display: none; }
body.touch #icons { right: calc(10px + env(safe-area-inset-right)); top: calc(8px + env(safe-area-inset-top)); gap: 2px; } body.touch #icons button { width: min(44px, calc((100vw - 38px) / 11)); } body:not(.touch) #icons .cam { display: none; }
#icons button, #uiShow { width: 44px; height: 44px; padding: 0; border: 0; border-radius: 50%; background: transparent; color: rgba(236, 239, 242, 0.8); display: flex; align-items: center; justify-content: center; cursor: pointer; }
#icons button:hover { background: rgba(255, 255, 255, 0.08); } #icons button[aria-pressed=true] { background: rgba(255, 184, 119, 0.14); color: ${OR}; } #icons button:focus-visible, #uiShow:focus-visible { outline: 2px solid ${OR}; }
#uiShow { position: fixed; z-index: 13; right: calc(10px + env(safe-area-inset-right)); top: calc(8px + env(safe-area-inset-top)); opacity: 0.3; display: none; }
#filmName, #mmName { display: none !important; }
body.ui-off #hud, body.ui-off:not(.cam-up):not(.cam-lower) #icons, body.ui-off #snd, body.ui-off #cam, body.ui-off #film, body.ui-off:not(.cam-up):not(.cam-lower) #fsBtn, body.ui-off #afPt, body.ui-off #tbar, body.ui-off #opt { display: none !important; }
body.ui-off #stick:not(.use) { opacity: 0 !important; } body.ui-off:not(.cam-up) #uiShow { display: flex; } /* PC도(2026-12-15 23:05 예오스: 다시 켜는 힌트). 마우스가 잠겨 있으면 H, 풀려 있으면 눌러도 된다 */`;
    document.head.append(s);
  }
  build() {
    const h = (this.hud = document.createElement('div')); h.id = 'hud'; h.setAttribute('aria-hidden', 'true');
    h.innerHTML = '<div class="l"><span class="auto">AUTO</span><span class="bike">BIKE</span></div><div class="c"><span class="dim n1"></span><span class="dim a1">▸</span><span class="nm"></span><span class="dim a2">▸</span><span class="dim n2"></span></div><div class="r"><span class="mm"></span><span class="dim asp"></span></div>';
    this.el = { auto: h.querySelector('.auto'), bike: h.querySelector('.bike'), n1: h.querySelector('.n1'), a1: h.querySelector('.a1'), a2: h.querySelector('.a2'), nm: h.querySelector('.nm'), n2: h.querySelector('.n2'), mm: h.querySelector('.mm'), asp: h.querySelector('.asp') };
    const bar = (this.bar = document.createElement('div')); bar.id = 'icons';
    const mk = (name, icon, fn) => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', name); b.innerHTML = svg(icon); b.onclick = () => { fn(); b.blur(); this.draw(true); }; bar.append(b); return b; };
    this.cam = false;
    this.b = {
      cam: mk('카메라', 'camera', () => this.setCam(!this.cam)),
      umb: this.umbrella ? mk('우산', 'umbrella', () => this.umbrella.set(!this.umbrella.on)) : null,
      auto: mk('자동 산책', 'walk', () => this.autowalk.set(!this.autowalk.on)),
      bike: mk('자전거', 'bike', () => this.setBike(!this.sim.hasBike)),
      snd: this.sound ? mk('소리', 'sound', () => { this.sound.vol.mute = !this.sound.vol.mute; this.sound.apply(); }) : null,
      hide: mk('UI 숨김', 'eyeOff', () => this.setOff(true)),
    };
    const show = (this.showBtn = document.createElement('button')); show.type = 'button'; show.id = 'uiShow'; show.setAttribute('aria-label', 'UI 보이기'); show.innerHTML = svg('eye'); show.onclick = () => this.setOff(false);
    this.b.cam.classList.add('cam');
    document.body.append(h, bar, show);
  }
  /** 「UI」 4단계: 아이콘을 밖에서 더한다(설정 톱니바퀴). before: 이 아이콘 앞에 */
  addIcon(name, icon, fn, before) { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', name); b.innerHTML = svg(icon); b.onclick = () => { fn(); b.blur(); this.draw(true); }; this.bar.insertBefore(b, before || null); return b; }
  setOff(v) { this.off = v; document.body.classList.toggle('ui-off', v); }
  /** 폰 카메라 판(LCD + 필름 릴) 열고 닫기. onCamOpen: 다른 판을 닫는다(ui/panels.js linkCam) */
  setCam(v) { if (this.cam === v) return; this.cam = v; document.body.classList.toggle('cam-open', v); if (v) this.onCamOpen?.(); document.dispatchEvent(new Event('dusk-cam')); this.draw(true); }
  show() { this.bar.hidden = !!document.pointerLockElement && !this.touch; }
  draw(force) {
    const name = this.lut.enabled ? this.lut.name : null, i = Math.max(0, this.list.indexOf(name)), num = String(i + 1);
    this.film = { name: label(name), num }; // LCD 판(ui/lcd.js) 맨 위 줄이 읽는다
    const auto = !!this.autowalk.on, bike = !!this.sim.hasBike, mm = this.lensMM() + 'mm', asp = this.aspect(), umb = !!this.umbrella?.on, mute = !!this.sound?.vol.mute;
    const roll = window.__dusk?.autoShot?.rolls, fr = roll?.loaded ? String(roll.next) : ''; // 롤의 다음 장(없으면 빈칸)
    const key = [name, num, fr, auto, bike, mm, asp, umb, mute].join('|'); if (key === this.last && !force) return; this.last = key;
    const e = this.el; e.nm.textContent = label(name); e.n1.textContent = fr; e.n2.textContent = fr && fr + 'A'; for (const x of [e.n1, e.a1, e.a2, e.n2]) x.hidden = !fr; e.mm.textContent = mm; e.asp.textContent = asp;
    e.auto.className = 'auto' + (auto ? '' : ' off'); e.bike.className = 'bike' + (bike ? '' : ' off');
    const p = (b, v) => b?.setAttribute('aria-pressed', v);
    p(this.b.cam, this.cam); p(this.b.umb, umb); p(this.b.auto, auto); p(this.b.bike, bike);
    if (this.b.snd) { this.b.snd.innerHTML = svg(mute ? 'mute' : 'sound'); this.b.snd.setAttribute('aria-pressed', !!this.sndOpen?.()); this.b.snd.setAttribute('aria-label', '소리'); }
  }
}
