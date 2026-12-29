// 「UI」 4단계(2026-12-15, 예오스가 정한 것: 기획 md 15장 「UI」의 「이어서 정한 것」). PC 소리 판·설정 판. 생김새는 카메라 LCD 판(ui/lcd.js)과 같다.
// - 오른쪽 위 아이콘(ui/hud.js)으로 연다: 소리(스피커), 설정(톱니바퀴). 한 번에 하나. 같은 아이콘을 다시 누르거나 마우스가 잠기면 닫힌다.
// - 소리 판: 전체와 묶음(날씨·거리·멀리·나, sound.js GROUPS)만. 묶음을 누르면 판 왼쪽에 그 묶음의 채널이 펼쳐진다(예오스: 소리가 계속 늘어나니 묶음으로).
//   막대 10칸이 0~250%(한 칸 25%, 100%는 4칸). 아래에 MUTE(M과 같다)·RESET(전부 100%). 전체 줄을 눌러도 음소거가 켜졌다 꺼진다.
// - 설정 판: 화질(고르면 다시 불러온다, 폰과 같은 저장), 걸을 때 흔들림(0~150%, 저장 dusk.step, 주소 ?step이 있으면 주소가 먼저), 시간 빨리(T를 누르고 있는 것과 같다), 전체 화면(V와 같다), 처음 자리(R과 같다).
//   예전 전체 화면 단추는 PC에서 숨긴다(이 판이 대신한다). 「속도 표시」「GPU 측정」은 개발용이라 넣지 않았다(P 키는 그대로).
// - 폰(5단계, 2026-12-15): 같은 판을 쓴다(예전 touch.js 설정 판·sound.js 소리 판 대신). 아이콘 줄 아래 오른쪽. 세로 화면에서는 묶음 채널 판이 소리 판 아래에 열린다.
//   폰 설정 판에서 빠진 것: 「속도 표시」「GPU 측정」(PC처럼 개발용). 「전체 화면」은 그 폰 브라우저가 지원할 때만(예전 폰 판과 같다).
//   카메라 판(LCD + 필름 릴)과도 한 번에 하나만 열린다. 장면을 만지면 다 닫힌다(linkCam).
// 크기·칸 수·자리는 Claude가 정했다.
import { svg } from './icons.js';
import { INK, GLASS, seg } from './lcd.js';
import { CH, GROUPS } from '../sound.js';
import { QKEY } from '../player/touch.js';
import { spotLink } from '../player/trip.js';

const SKEY = 'dusk.step';
const GICON = { weather: 'umbrella', street: 'walk', far: 'city', me: 'bike' };
const CITY = '<path d="M3 20V11l4-2v11M7 20V6l5-2v16M12 20V9l5 2v9M17 20v-6l4 1v5M2 20h20"/>';
const RESET = '<path d="M4 12a8 8 0 1 0 2.3-5.6M4 4v4h4"/>';
const icon = (k, s = 16) => (k === 'city' ? `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${CITY}</svg>` : svg(k, s));
const CHEV = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>';

let styled = false;
function css() {
  if (styled) return; styled = true;
  const s = document.createElement('style');
  s.textContent = `
.lp { position: fixed; z-index: 12; box-sizing: border-box; padding: 10px; border-radius: 14px; background: #141518; box-shadow: 0 12px 30px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.08); color: ${INK}; user-select: none; text-shadow: 0 0 6px rgba(255, 120, 40, 0.5); }
.lp[hidden] { display: none; } .lp.main { right: 14px; top: 70px; width: 376px; } .lp.side { width: 278px; padding: 8px; border-radius: 10px; z-index: 13; }
.lp .lg { border-radius: 6px; overflow: hidden; background: linear-gradient(180deg, #19120c, #0d0a08); box-shadow: inset 0 2px 6px rgba(0, 0, 0, 0.35); }
.lp .hd { height: 36px; display: flex; align-items: center; gap: 8px; padding: 0 14px; border-bottom: 2px solid rgba(255, 154, 74, 0.2); font: 13px 'Pretendard', 'Malgun Gothic', sans-serif; }
.lp .hd.inv { background: ${INK}; color: ${GLASS}; text-shadow: none; border-bottom: 0; height: 30px; }
.lp .row { width: 100%; box-sizing: border-box; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 0 12px 0 14px; border: 0; margin: 0; background: transparent; color: ${INK}; font: 13px 'Pretendard', 'Malgun Gothic', sans-serif; text-align: left; border-top: 1px solid rgba(255, 154, 74, 0.1); text-shadow: inherit; }
.lp .row:first-child { border-top: 0; } .lp .row.sep { border-top: 2px solid rgba(255, 154, 74, 0.2); }
.lp .row > span:first-child { display: flex; align-items: center; gap: 8px; white-space: nowrap; } .lp .row > span:last-child { display: flex; align-items: center; gap: 12px; }
.lp button.row { cursor: pointer; } .lp button.row:hover { background: #1c140d; } .lp button.row.on { background: rgba(255, 154, 74, 0.12); }
.lp .chev { display: flex; opacity: 0.5; } .lp .row.on .chev { opacity: 1; }
.lp .cells { display: flex; gap: 2px; } .lp .cells button { width: 10px; height: 12px; padding: 0; border: 0; background: rgba(255, 154, 74, 0.1); cursor: pointer; } .lp .cells button.lit { background: ${INK}; box-shadow: 0 0 4px rgba(255, 120, 40, 0.6); }
.lp.side .cells button { width: 8px; }
.lp .num { display: inline-block; width: 46px; text-align: right; }
.lp .ft { display: flex; gap: 2px; padding: 8px 10px 10px; border-top: 2px solid rgba(255, 154, 74, 0.2); }
.lp .pk { border: 0; margin: 0; padding: 5px 8px; background: transparent; color: ${INK}; cursor: pointer; font: inherit; text-shadow: inherit; display: flex; align-items: center; }
.lp .pk.on { background: ${INK}; color: ${GLASS}; text-shadow: none; } .lp .pk:hover:not(.on) { background: #1c140d; }
.lp .pk.on .sg i { color: rgba(18, 13, 9, 0.14); } .lp .pk.on .sg b { text-shadow: none; }
.lp.side.sel { width: 268px; } .lp.side.sel .lg { max-height: calc(100vh - 60px); overflow-y: auto; scrollbar-width: thin; scrollbar-color: rgba(255, 154, 74, 0.35) transparent; } .lp .pk.now { outline: 1px solid ${INK}; outline-offset: -1px; }
.lp .ib { box-sizing: border-box; width: 44px; height: 30px; justify-content: center; border: 1px solid rgba(255, 154, 74, 0.45); }
.lp button:focus-visible { outline: 2px solid ${INK}; outline-offset: -2px; }
body:not(.touch) #fsBtn { display: none !important; }
body.touch .lp.main { right: calc(10px + env(safe-area-inset-right)); top: calc(58px + env(safe-area-inset-top)); width: min(376px, calc(100vw - 20px)); max-height: calc(100% - 68px - env(safe-area-inset-top)); overflow-y: auto; }
body.touch .lp .cells button { height: 16px; } body.touch .lp .pk { min-height: 34px; }
body.ui-off:not(.cam-up):not(.cam-lower) .lp { display: none !important; } /* UI 숨김 중에도 카메라를 들면(Esc) 카메라 판은 뜬다, 걸으면 다시 숨김(2026-12-15 23:20 예오스 안 2) */`;
  document.head.append(s);
}
/** 막대: n칸, 켜진 칸 수 get(), 칸을 누르면 set(켤 칸 수). 첫 칸만 켜져 있을 때 첫 칸을 다시 누르면 0 */
function bar(n, get, set, label) {
  const d = document.createElement('span'); d.className = 'cells'; const on = get();
  for (let i = 0; i < n; i++) { const b = document.createElement('button'); b.type = 'button'; b.className = i < on ? 'lit' : ''; b.setAttribute('aria-label', `${label} ${i + 1}`); b.onclick = e => { e.stopPropagation(); set(i + 1 === on && i === 0 ? 0 : i + 1); b.blur(); }; d.append(b); }
  return d;
}
const pct = v => Math.round(v * 100);

/** 둘 중 하나만 열린다 */
const open = { cur: null, all: [] };
function only(p) { for (const x of open.all) if (x !== p) x.close(); }
/** 폰 카메라 판(hud.setCam)도 「하나만 열린다」에 넣고, 장면(canvas)을 만지면 열린 판을 다 닫는다(예전 touch.js 막대와 같다) */
export function linkCam(hud, canvas) {
  const cam = { close: () => hud.setCam(false) }; open.all.push(cam); hud.onCamOpen = () => only(cam);
  canvas.addEventListener('touchstart', () => { for (const x of open.all) x.close(); }, { passive: true });
}

class Panel {
  constructor(hud) {
    css(); this.hud = hud; this.box = document.createElement('div'); this.box.className = 'lp main'; this.box.hidden = true; document.body.append(this.box);
    open.all.push(this);
    document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement) this.close(); });
  }
  toggle() { if (this.box.hidden) { only(this); this.box.hidden = false; this.draw(); } else this.close(); this.hud.draw(true); }
  close() { if (!this.box.hidden) { this.box.hidden = true; this.closed?.(); this.hud.draw(true); } }
  get isOpen() { return !this.box.hidden; }
}

export class SoundPanel extends Panel {
  constructor({ sound, hud }) {
    super(hud); this.sound = sound; this.grp = null;
    this.side = document.createElement('div'); this.side.className = 'lp side'; this.side.hidden = true; document.body.append(this.side);
    hud.sndOpen = () => this.isOpen; hud.b.snd.onclick = () => { this.toggle(); hud.b.snd.blur(); };
    hud.b.snd.setAttribute('aria-label', '소리');
    sound.draw = () => { if (this.isOpen) this.draw(); hud.draw(true); }; // M 키로 끄고 켤 때도
  }
  closed() { this.grp = null; this.side.hidden = true; if (this.sound.more.now) this.sound.more.hush(); }
  draw() {
    const S = this.sound, V = S.vol, lg = document.createElement('div'); lg.className = 'lg';
    lg.innerHTML = `<div class="hd">${icon(V.mute ? 'mute' : 'sound')}<span>소리</span></div>`;
    const set = (k, c) => { V[k] = c / 4; V.mute = false; S.apply(); };
    const row = (k, name, ic, grp, first) => {
      const r = document.createElement(grp || first ? 'button' : 'div'); r.className = 'row' + (grp && this.grp === grp ? ' on' : '') + (grp === GROUPS[0][0] ? ' sep' : ''); if (grp) { r.type = 'button'; r.setAttribute('aria-expanded', this.grp === grp); }
      if (first) { r.type = 'button'; r.setAttribute('aria-pressed', V.mute); ic = V.mute ? 'mute' : ic; } // 전체 줄을 누르면 음소거 켜고 끄기(예오스: MUTE 단추와 둘 다 둔다)
      r.style.height = '44px';
      r.innerHTML = `<span>${grp ? `<span class="chev">${CHEV}</span>` : '<span style="width: 14px"></span>'}${icon(ic)}${name}</span><span></span>`;
      const right = r.lastChild; right.append(bar(10, () => Math.round(V[k] * 4), c => set(k, c), name)); const n = document.createElement('span'); n.className = 'num'; n.innerHTML = seg(String(pct(V[k])), 7, 18); right.append(n);
      if (grp) r.onclick = () => { this.grp = this.grp === grp ? null : grp; this.draw(); r.blur(); };
      if (first) r.onclick = () => { V.mute = !V.mute; S.apply(); r.blur(); };
      return r;
    };
    const body = document.createElement('div'); body.append(row('all', '전체', 'sound', null, true));
    for (const [g, name] of GROUPS) body.append(row('g_' + g, name, GICON[g], g));
    lg.append(body);
    const ft = document.createElement('div'); ft.className = 'ft';
    const mute = document.createElement('button'); mute.type = 'button'; mute.className = 'pk' + (V.mute ? ' on' : ''); mute.setAttribute('aria-pressed', V.mute); mute.innerHTML = seg('MUTE', 14, 15); mute.onclick = () => { V.mute = !V.mute; S.apply(); mute.blur(); };
    const reset = document.createElement('button'); reset.type = 'button'; reset.className = 'pk'; reset.innerHTML = seg('RESET', 14, 15); reset.onclick = () => { for (const k of Object.keys(V)) if (k !== 'mute') V[k] = 1; V.mute = false; S.apply(); reset.blur(); };
    const sel = document.createElement('button'); sel.type = 'button'; sel.className = 'pk' + (this.grp === 'pick' ? ' on' : ''); sel.setAttribute('aria-expanded', this.grp === 'pick'); sel.textContent = '고르기'; sel.style.marginLeft = 'auto'; sel.onclick = () => { this.grp = this.grp === 'pick' ? null : 'pick'; this.draw(); }; // 「소리 고르기」(2026-12-28, sound90.js). 다 고르면 없앤다
    ft.append(mute, reset, sel); lg.append(ft);
    this.box.replaceChildren(lg); this.drawSide();
  }
  drawSide() {
    const g = GROUPS.find(x => x[0] === this.grp), d = this.side; d.classList.toggle('sel', this.grp === 'pick'); if (this.grp === 'pick' && this.isOpen) return this.drawPick(d);
    if (!g || !this.isOpen) { d.hidden = true; return; }
    const V = this.sound.vol, lg = document.createElement('div'); lg.className = 'lg';
    lg.innerHTML = `<div class="hd inv">${icon(GICON[g[0]], 15)}<span>${g[1]}</span></div>`;
    for (const k of g[2]) {
      const name = CH.find(c => c[0] === k)?.[1] || k, r = document.createElement('div'); r.className = 'row'; r.style.height = '36px';
      r.innerHTML = `<span>${name}</span><span></span>`;
      r.lastChild.append(bar(10, () => Math.round(V[k] * 4), c => { V[k] = c / 4; V.mute = false; this.sound.apply(); }, name));
      const n = document.createElement('span'); n.className = 'num'; n.innerHTML = seg(String(pct(V[k])), 7, 16); r.lastChild.append(n); lg.append(r);
    }
    d.replaceChildren(lg); d.hidden = false;
    const R = this.box.getBoundingClientRect(), row = this.box.querySelector('.row.on')?.getBoundingClientRect() || R;
    if (document.body.classList.contains('touch') && innerWidth < innerHeight) { d.style.left = R.left + 'px'; d.style.width = R.width + 'px'; d.style.top = R.bottom + 8 + 'px'; return; } // 폰 세로: 소리 판 아래
    d.style.width = '';
    d.style.left = R.left - 10 - d.offsetWidth + 'px'; d.style.top = Math.max(R.top, Math.min(row.top - 10, innerHeight - d.offsetHeight - 14)) + 'px';
  }
}

/** 「소리 고르기」(2026-12-28): 번호를 누르면 그 후보가 나고 고른 것이 된다. 나는 동안 다시 누르면 멈춘다 */
SoundPanel.prototype.drawPick = function (d) {
  const M = this.sound.more, lg = document.createElement('div'), top = d.firstChild?.scrollTop || 0; lg.className = 'lg'; lg.innerHTML = `<div class="hd inv">${icon('sound', 15)}<span>고르기</span></div>`;
  for (const [k, name, n, cur] of M.rows()) {
    const r = document.createElement('div'); r.className = 'row'; r.style.height = '34px'; r.innerHTML = `<span>${name}</span><span style="gap: 2px"></span>`;
    for (let i = 1; i <= n; i++) { const b = document.createElement('button'), on = M.now && M.now.k === k && M.now.n === i; b.type = 'button'; b.className = 'pk' + (i === cur ? ' on' : '') + (on ? ' now' : ''); b.style.minWidth = '34px'; b.style.justifyContent = 'center'; b.setAttribute('aria-label', `${name} ${i}`); b.setAttribute('aria-pressed', i === cur); b.innerHTML = on ? '■' : seg(String(i), 7, 14); b.onclick = () => { if (M.now && M.now.k === k && M.now.n === i) { M.hush(); return; } M.choose(k, i); M.hear(k, i, () => this.isOpen && this.drawSide()).then(() => this.isOpen && this.drawSide()); }; r.lastChild.append(b); }
    lg.append(r);
  }
  const ft = document.createElement('div'), cp = document.createElement('button'); ft.className = 'ft'; cp.type = 'button'; cp.className = 'pk'; cp.textContent = '번호 복사'; cp.onclick = async () => { try { await navigator.clipboard.writeText(M.rows().filter(q => q[2] > 1).map(q => q[1] + ' ' + q[3]).join(', ')); cp.textContent = '복사됨'; } catch (e) { cp.textContent = '복사 안 됨'; } setTimeout(() => (cp.textContent = '번호 복사'), 1200); }; ft.append(cp); lg.append(ft);
  d.replaceChildren(lg); d.hidden = false; lg.scrollTop = top; const R = this.box.getBoundingClientRect(); if (document.body.classList.contains('touch') && innerWidth < innerHeight) { d.style.left = R.left + 'px'; d.style.width = R.width + 'px'; d.style.top = R.bottom + 8 + 'px'; return; } d.style.width = ''; d.style.left = R.left - 10 - d.offsetWidth + 'px'; d.style.top = Math.max(14, Math.min(R.top, innerHeight - d.offsetHeight - 14)) + 'px';
};

export class OptPanel extends Panel {
  constructor({ hud, gait, q, day, player, START, quality, before }) {
    super(hud); Object.assign(this, { gait, q, day, player, START, quality });
    if (!q.has('step') && !q.has('pos')) try { const v = parseFloat(localStorage.getItem(SKEY)); if (Number.isFinite(v)) gait.step = Math.max(0, Math.min(1.5, v)); } catch (e) { /* 저장소를 못 쓰면 처음 값 */ }
    this.btn = hud.addIcon('설정', 'gear', () => this.toggle(), before);
    const draw0 = hud.draw.bind(hud); hud.draw = f => { draw0(f); this.btn.setAttribute('aria-pressed', this.isOpen); };
    document.addEventListener('fullscreenchange', () => { if (this.isOpen) this.draw(); });
  }
  draw() {
    const lg = document.createElement('div'); lg.className = 'lg';
    lg.innerHTML = `<div class="hd">${icon('gear')}<span>설정</span></div>`;
    const row = (name, ...right) => { const r = document.createElement('div'); r.className = 'row'; r.style.height = '44px'; r.innerHTML = `<span>${name}</span><span></span>`; r.lastChild.append(...right); lg.append(r); };
    const pick = (opts, cur, fn) => opts.map(([v, label]) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'pk' + (v === cur ? ' on' : ''); b.setAttribute('aria-pressed', v === cur); b.innerHTML = seg(label, 14, 15); b.onclick = () => { fn(v); b.blur(); this.draw(); }; return b; });
    const holder = (...xs) => { const s = document.createElement('span'); s.style.display = 'flex'; s.style.gap = '2px'; s.append(...xs); return s; };
    row('화질', holder(...pick([['low', 'LOW'], ['mid', 'MID'], ['high', 'HIGH']], this.quality, v => { if (v === this.quality) return; try { localStorage.setItem(QKEY, v); } catch (e) { /* 저장 못 하면 이번에만 */ } (window.__dusk?.stay ? window.__dusk.stay() : location.reload()); })));
    const n = document.createElement('span'); n.className = 'num'; n.innerHTML = seg(String(pct(this.gait.step)), 7, 18);
    row('걸을 때 흔들림', bar(15, () => Math.round(this.gait.step * 10), c => { this.gait.step = c / 10; try { localStorage.setItem(SKEY, String(this.gait.step)); } catch (e) { /* 이번에만 */ } this.draw(); }, '흔들림'), n);
    row('시간 빨리', holder(...pick([[true, 'ON'], [false, 'OFF']], !!this.day.fastLock, v => { this.day.fastLock = v; })));
    const fs = !!document.fullscreenElement;
    if (document.fullscreenEnabled || !document.body.classList.contains('touch')) row('전체 화면', holder(...pick([[true, 'ON'], [false, 'OFF']], fs, v => { try { const p = v ? document.documentElement.requestFullscreen() : document.fullscreenElement && document.exitFullscreen(); p?.catch?.(() => {}); } catch (e) { /* 막힌 창 */ } })));
    const back = document.createElement('button'); back.type = 'button'; back.className = 'pk ib'; back.setAttribute('aria-label', '처음 자리로'); back.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${RESET}</svg>`;
    back.onclick = () => { Object.assign(this.player, this.START); back.blur(); };
    row('처음 자리', back);
    { const b = document.createElement('button'), set = t => (b.textContent = t); b.type = 'button'; b.className = 'pk'; set('복사'); // 「이 자리 보내기」: 이 자리를 여는 주소(player/trip.js). 폰은 보내기 창
      b.onclick = async () => { b.blur(); const D = window.__dusk, P = this.player, url = spotLink({ seed: D.SEED, x: P.x, y: P.y, z: D.groundY, yaw: P.yaw, pitch: P.pitch, clock: this.day.clock, rain: D.weather.w }); try { if (document.body.classList.contains('touch') && navigator.share) { await navigator.share({ url }); return; } await navigator.clipboard.writeText(url); set('복사됨'); } catch (e) { if (e?.name === 'AbortError') return; set('복사 안 됨'); } setTimeout(() => set('복사'), 1200); };
      row('이 자리 주소', b); }
    const cr = document.createElement('a'); cr.className = 'pk ib'; cr.href = 'credits.html'; cr.target = '_blank'; cr.rel = 'noopener'; cr.setAttribute('aria-label', '출처 보기'); cr.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 7h9v9M17 7 7 17"/></svg>'; row('출처', cr); // 모델·필름 색·글꼴의 출처(CC BY는 보이는 곳에 적어야 한다)
    this.box.replaceChildren(lg);
  }
}
