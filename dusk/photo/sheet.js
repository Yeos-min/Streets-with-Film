// 「모아 보기」(2026-12-16 UI 다시, 예오스: 처음 판은 파일 관리 화면 같고 단추도 별로 → 시안 「거리 위에 필름 띠」 1과 2를 섞기로).
// - 거리를 어둡게 흐려 깔고 그 위에 필름 띠를 띄운다. 띠 뒤로 주황 빛이 번지고 구멍으로 빛이 샌다.
// - 1(처음 열면): 여섯 장짜리 띠가 여섯 줄(폰 세로는 세 장짜리 띠 열두 줄). 위에 롤 탭, 장수 창(07/36), 새 롤·저장·버리기·닫기.
// - 2(한 장을 누르면, 끌어서 넘김. 가운데 사진을 또 누르면 3: 화면 가득): PC·폰 가로는 그 줄의 띠가 양옆으로 이어지며 크게 당겨진다(구멍·가장자리 글자도 같이 커진다). 옆으로 넘긴다.
//   폰 세로는 누른 사진이 가운데로 날아가고 둘레에 세로 띠가 나타난다. 위아래로 넘긴다. 오른쪽 위 끝 뒤로(‹), 띠 바깥 빈 곳, Esc로 1로 돌아간다(돌아갈 때는 거꾸로).
// - 2에서는 이 자리로(찍은 곳·시각·날씨·필름으로)·저장(한 장)·버리기(두 번 눌러야). 1의 버리기는 롤 통째로.
// - 여는 길: 카메라 판 맨 위 장수 창(ui/lcd.js), K, 오른쪽 위 사진 아이콘, 한 롤을 다 찍었을 때 뜨는 알림. 열려 있는 동안 글쇠는 여기서만 받는다.
// 배치·크기·움직임 값은 Claude가 정했다(방향은 예오스가 시안에서 고름). 처음 판(롤 목록 + 밀착 인화 + 크게 보기)은 _작업중\UI_모아보기\sheet.js.
import { MAX } from './rolls.js';
import { shutText } from '../fx/lens.js';
import { seg } from '../ui/lcd.js';

const OR = '#ffb877', INK = '#ff9a4a', EDGE = '#e8a04a', LIT = '#ffd9a8', FONT = "'Barlow Condensed', 'Pretendard', 'Malgun Gothic', sans-serif", two = n => String(n).padStart(2, '0');
const film = n => (n ? n.replace(/-SRGB$/i, '').replace(/-/g, ' ') : '원래 색'), spec = m => [m.mm && m.mm + 'mm', m.f && 'F' + m.f, m.shutter && shutText(m.shutter)].filter(Boolean).join('  ');
const clock = h => `${two(Math.floor(h) % 24)}:${two(Math.floor((h % 1) * 60))}`;
/** 프레임 번호 줄 오른쪽에 찍는 날짜: 찍은 날(실제) + 거리의 시각 */
const stamp = s => { const d = new Date(s.at); return `${d.getMonth() + 1}.${d.getDate()}` + (s.meta.clock === undefined ? '' : ' ' + clock(s.meta.clock)); };
const P = {
  shots: '<rect x="3" y="5" width="18" height="14" rx="1.5"/><path d="M3 9h18M3 15h18M7 5v4M12 5v4M17 5v4M7 15v4M12 15v4M17 15v4"/>',
  plus: '<rect x="5" y="7" width="9" height="13" rx="1.5"/><path d="M8 7V4.5h3V7M18 9v6M15 12h6"/>', save: '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19h14"/>',
  trash: '<path d="M4.5 7h15M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v5M14 11v5"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', pin: '<path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
  grid: '<rect x="3.5" y="5" width="7.5" height="6" rx="1"/><rect x="13" y="5" width="7.5" height="6" rx="1"/><rect x="3.5" y="13" width="7.5" height="6" rx="1"/><rect x="13" y="13" width="7.5" height="6" rx="1"/>',
  l: '<path d="M15 5l-7 7 7 7"/>', r: '<path d="M9 5l7 7-7 7"/>',
};
const ic = (k, s = 20) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[k]}</svg>`;
const ICON = ic('shots', 22);
// claude.ai에 올린 페이지는 내려받기를 막는다(tools/build_artifact.mjs가 true로 바꾼다). 그때는 사진을 화면에 띄워 브라우저의 「이미지 저장」을 쓰게 한다
const NO_DOWNLOAD = false; let holdEl = null;
const hold = blob => { holdEl?.remove(); const d = (holdEl = document.createElement('div')), i = new Image(), p = document.createElement('p'), u = URL.createObjectURL(blob), touch = document.body.classList.contains('touch'); d.style.cssText = `position:fixed;inset:0;z-index:60;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:20px;box-sizing:border-box;background:#050404;color:${OR};touch-action:auto`; i.src = u; i.alt = '저장할 사진'; i.style.cssText = 'max-width:100%;max-height:calc(100% - 48px);min-height:0;object-fit:contain;-webkit-touch-callout:default'; p.textContent = touch ? '길게 눌러 저장' : '오른쪽 클릭해서 저장'; p.style.cssText = `margin:0;font:500 16px ${FONT};letter-spacing:.04em`; d.append(i, p); d.onclick = e => { e.stopPropagation(); unhold(); }; d.shut = () => URL.revokeObjectURL(u); document.body.append(d); };
const unhold = () => { if (!holdEl) return false; holdEl.shut(); holdEl.remove(); holdEl = null; return true; };
const down = (blob, name) => { if (NO_DOWNLOAD) return hold(blob); const a = document.createElement('a'), u = URL.createObjectURL(blob); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 10000); };
const EZ = 'cubic-bezier(.3, .75, .2, 1)', TILT = [-0.3, 0.2, -0.15, 0.3, -0.2, 0.15];
const T = (x, y, k = 1) => `translate(${x}px, ${y}px) scale(${k})`;
const RB = 35; // 띠 위아래 가장자리(구멍 + 글자) 높이
const h = (tag, cls, html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; if (tag === 'button') e.type = 'button'; return e; };
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export class Sheet {
  constructor(rolls, { here, visit }) {
    Object.assign(this, { R: rolls, here, visit, max: MAX }); this.css(); this.el = null; this.at = null;
    addEventListener('keydown', e => {
      if (holdEl) { e.stopPropagation(); if (e.code === 'Escape') { e.preventDefault(); unhold(); } return; }
      if (e.ctrlKey || e.metaKey || e.altKey) return; if (!this.el) { if (e.code === 'KeyK' && !e.repeat) this.toggle(); return; }
      if (e.code === 'Tab' || e.code === 'Enter' || e.code === 'Space') { e.stopPropagation(); return; } e.stopPropagation(); if (/^Arrow|Escape/.test(e.code)) e.preventDefault();
      const v = this.vert; if (e.code === 'KeyK' && !e.repeat) this.toggle(); else if (e.code === 'Escape') { if (this.full) this.close3(); else if (this.at) this.zoom(null); else this.toggle(); }
      else if (this.at && (e.code === (v ? 'ArrowUp' : 'ArrowLeft') || e.code === 'ArrowLeft')) this.go(-1); else if (this.at && (e.code === (v ? 'ArrowDown' : 'ArrowRight') || e.code === 'ArrowRight')) this.go(1);
    }, true);
    addEventListener('resize', () => { if (this.el) { this.layout(); this.draw(); } });
    // 오른쪽 위 아이콘 줄에 사진 아이콘, 다 찍었을 때의 알림
    const b = (this.btn = document.createElement('button')); b.type = 'button'; b.className = 'shotsBtn'; b.setAttribute('aria-label', '찍은 사진'); b.innerHTML = ICON + '<i></i>'; b.onclick = () => { this.toggle(); b.blur(); }; document.getElementById('icons')?.prepend(b);
    const t = (this.tip = document.createElement('button')); t.type = 'button'; t.id = 'rollEnd'; t.hidden = true; t.innerHTML = `${ICON}<span>필름을 다 썼어요</span><kbd>K</kbd>`; t.onclick = () => this.toggle(); document.body.append(t); this.mark();
  }
  mark() { const n = this.R.count; this.btn.querySelector('i').textContent = n || ''; this.tip.hidden = !this.R.full || !!this.el; }
  /** 사진이 늘거나 롤이 바뀌었을 때 */
  update() { this.mark(); if (!this.el) return; if (!this.R.list.includes(this.roll)) { this.roll = this.R.cur; this.at = null; } if (this.at && !this.roll.shots.includes(this.at)) this.at = null; this.draw(); }
  /** 폰 세로면 2를 세로 띠로 */
  get vert() { return matchMedia('(max-width: 700px) and (orientation: portrait)').matches; }
  toggle() {
    if (this.el) { const el = this.el; this.el = null; this.at = null; this.mark(); el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: still() ? 0 : 180 }).finished.then(() => el.remove()); return; }
    if (document.pointerLockElement) document.exitPointerLock(); this.roll = this.R.cur.shots.length ? this.R.cur : this.R.list.filter(r => r.shots.length).pop() || this.R.cur; this.at = null;
    const el = (this.el = h('div')); el.id = 'shots'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', '찍은 사진');
    el.innerHTML = '<div class="glow" aria-hidden="true"></div><div class="sc"><div class="rows"></div></div><div class="two"><div class="fade" aria-hidden="true"></div><div class="info"></div><div class="act2"></div><button type="button" class="ar al" aria-label="앞 사진"></button><button type="button" class="ar arr" aria-label="다음 사진"></button></div><div class="top"><div class="tabs" role="tablist" aria-label="롤"></div><button type="button" class="back"></button><span class="win"></span><div class="act"></div></div>';
    el.querySelector('.back').innerHTML = ic('l', 26); el.querySelector('.back').setAttribute('aria-label', '전체로'); /* 2026-12-16 예오스: 뒤로가기 아이콘만(PC·폰), 12-17 오른쪽 위 끝으로 */ el.querySelector('.back').onclick = () => this.zoom(null);
    el.querySelector('.al').innerHTML = ic('l', 26); el.querySelector('.al').onclick = () => this.go(-1); el.querySelector('.arr').innerHTML = ic('r', 26); el.querySelector('.arr').onclick = () => this.go(1);
    this.drag(el.querySelector('.two')); document.body.append(el); el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: still() ? 0 : 220 }); this.mark(); this.layout(); this.draw();
  }
  /** 아이콘 + 짧은 글 단추 */
  button(k, text, fn, cls = '') { const b = h('button', 'bt ' + cls, `${ic(k)}<span>${text}</span>`); b.onclick = fn; return b; }
  /** 두 번 눌러야 되는 단추 */
  danger(k, text, fn) { const b = this.button(k, text, () => { const t = b.querySelector('span'); if (b.dataset.sure) { clearTimeout(b.tm); fn(); return; } b.dataset.sure = 1; t.textContent = '한 번 더 누르면 버려요'; b.tm = setTimeout(() => { delete b.dataset.sure; t.textContent = text; }, 3000); }, 'no'); return b; }
  /** 띠 크기: 1의 칸 너비, 2의 배율·자리 */
  layout() {
    const W = innerWidth, H = innerHeight, v = this.vert, top = this.el.querySelector('.top'); this.cols = v ? 3 : 6;
    this.topH = top.offsetHeight; const avail = Math.min(W - (v ? 24 : 48), v ? 420 : 1120); this.fw = Math.floor((avail - 8) / this.cols - 8); this.fh = Math.round((this.fw * 2) / 3);
    const low = H < 500, bot = low ? 64 : 124; this.bot = bot;
    if (v) { this.FW = Math.min(W - 96, 420); this.FH = Math.round((this.FW * 2) / 3); this.cy = this.topH + (H - this.topH - 170) / 2; }
    else { this.k = Math.max(1, Math.min((0.62 * W) / this.fw, (H - this.topH - bot - 16) / (this.fh + RB * 2))); this.cy = this.topH + (H - this.topH - bot) / 2; }
    this.el.style.setProperty('--top', this.topH + 'px');
  }
  /** 띠 하나: 위 가장자리에 번호, 아래에 필름 이름 */
  strip(ns, fw, fh, by) {
    const st = h('div', 'st'), top = h('div', 'eg'), fr = h('div', 'fs'), bot = h('div', 'eg'); st.style.setProperty('--fw', fw + 'px'); st.style.setProperty('--fh', fh + 'px');
    for (const n of ns) {
      const s = by.get(n); top.append(h('span', '', `${n}<em> ▸${n}A</em>`)); bot.append(h('span', '', s ? film(s.meta.film) : ''));
      const c = h(s ? 'button' : 'div', 'fr' + (s ? '' : ' none')); c.dataset.n = n;
      if (s) { c.setAttribute('aria-label', `${n}번 사진`); if (s.url) { const i = new Image(); i.src = s.url; i.alt = ''; i.draggable = false; c.append(i); } c.onclick = () => (this.at ? (s === this.at ? this.big3(s) : this.show(s)) : this.zoom(s, c)); }
      fr.append(c);
    }
    st.append(h('i', 'hl'), top, fr, bot, h('i', 'hl')); return st;
  }
  vstrip(ns, by) {
    const st = h('div', 'vst'), a = h('div', 'eg'), fr = h('div', 'fs'), b = h('div', 'eg'); st.style.setProperty('--fw', this.FW + 'px'); st.style.setProperty('--fh', this.FH + 'px');
    for (const n of ns) { const s = by.get(n); a.append(h('span', '', `${n}<em> ▸${n}A</em>`)); b.append(h('span', '', s ? film(s.meta.film) : '')); const c = h(s ? 'button' : 'div', 'fr' + (s ? '' : ' none')); c.dataset.n = n; if (s) { c.setAttribute('aria-label', `${n}번 사진`); if (s.url) { const i = new Image(); i.src = s.url; i.alt = ''; i.draggable = false; c.append(i); } c.onclick = () => (s === this.at ? this.big3(s) : this.show(s)); } fr.append(c); }
    st.append(h('i', 'hl'), a, fr, b, h('i', 'hl')); return st;
  }
  draw() {
    const { R, el, roll: r } = this, $ = q => el.querySelector(q), cur = r === R.cur, has = r.shots.length > 0; this.by = new Map(r.shots.map(s => [s.n, s]));
    $('.tabs').replaceChildren(...[...R.list].reverse().map(x => { const b = h('button', 'tab', `${x === R.cur ? '지금 롤' : '롤 ' + x.no} <em>${x.shots.length} / ${MAX}</em>`); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', x === r); b.onclick = () => { this.roll = x; this.at = null; this.draw(); }; return b; }));
    $('.win').innerHTML = seg(two(r.shots.length), 7, this.vert ? 20 : 24) + `<em>/${MAX}</em>`; $('.win').setAttribute('aria-label', `${r.shots.length}장 / ${MAX}장`);
    const A = []; if (cur && has) A.push(this.button('plus', '새 롤', () => { this.roll = R.load2(); this.draw(); }, R.full ? 'main' : '')); if (has) A.push(this.button('save', '저장', () => this.save(r)), this.danger('trash', '버리기', () => R.drop(r))); A.push(this.button('x', '닫기', () => this.toggle())); $('.act').replaceChildren(...A);
    const sc = $('.sc'), top = sc.scrollTop, rows = []; for (let i = 0; i < MAX; i += this.cols) { const st = this.strip(Array.from({ length: Math.min(this.cols, MAX - i) }, (_, j) => i + j + 1), this.fw, this.fh, this.by); st.style.transform = `rotate(${TILT[(i / this.cols) % TILT.length]}deg)`; rows.push(st); }
    $('.rows').replaceChildren(...rows); sc.scrollTop = top; this.rowEls = rows; this.layout();
    // 2가 열려 있으면 움직임 없이 다시 세운다
    el.querySelector('.long')?.remove(); el.querySelector('.hero')?.remove(); this.full?.remove(); this.full = null; if (this.at) this.open2(this.at, null); else this.mode(false);
  }
  mode(two) { this.el.classList.toggle('on2', two); this.el.querySelector('.sc').inert = two; for (const r of this.rowEls || []) { r.getAnimations().forEach(a => a.cancel()); r.style.opacity = ''; } }
  /** 1 → 2. from: 누른 칸(없으면 움직임 없이) */
  zoom(s, from) {
    if (!s) return this.close2(); if (!s.url) return; this.open2(s, from);
  }
  /** 2의 띠를 세운다 */
  open2(s, from) {
    const el = this.el, v = this.vert, anim = !!from && !still(), n = s.n; this.at = s; el.querySelector('.long')?.remove();
    const all = Array.from({ length: MAX }, (_, i) => i + 1), L = v ? this.vstrip(all, this.by) : this.strip(all, this.fw, this.fh, this.by); L.classList.add('long'); el.querySelector('.two').prepend(L);
    this.fill(s); this.mode(true); this.pos = this.place(n); const end = T(this.pos.x, this.pos.y, this.pos.k);
    L.style.transform = end; if (!anim) return;
    const row = from.closest('.st'), ri = this.rowEls.indexOf(row), rect = from.getBoundingClientRect();
    this.rowEls.forEach((r, i) => { const d = i < ri ? -40 : i > ri ? 40 : 0; r.animate([{ opacity: 1, transform: r.style.transform }, { opacity: 0, transform: `${r.style.transform} translateY(${d}px)` }], { duration: 300, easing: 'ease-out', fill: 'forwards' }); });
    if (v) return this.fly(s, rect, true);
    const p = this.pitch, f0 = ri * this.cols, Lc = f0 * p, Rc = MAX * p + 8 - Lc - (this.cols * p + 8), x = 8 + (n - 1) * p;
    L.animate([{ transform: T(rect.left - x, rect.top - RB), clipPath: `inset(0px ${Rc}px 0px ${Lc}px)` }, { transform: end, clipPath: 'inset(0px 0px 0px 0px)' }], { duration: 560, easing: EZ });
  }
  get pitch() { return this.fw + 8; }
  /** 2에서 칸 n을 가운데로 오게 하는 자리 */
  place(n) {
    if (this.vert) { const y = 8 + (n - 1) * (this.FH + 8); return { x: 0, y: this.cy - y - this.FH / 2, k: 1 }; }
    const x = 8 + (n - 1) * this.pitch, k = this.k; return { x: innerWidth / 2 - (x + this.fw / 2) * k, y: this.cy - (RB + this.fh / 2) * k, k };
  }
  /** 폰 세로: 사진만 날아간다(1의 칸 ↔ 세로 띠의 칸) */
  fly(s, rect, out) {
    const el = this.el, L = el.querySelector('.long'), slot = L.querySelector(`.fr[data-n="${s.n}"]`), to = slot.getBoundingClientRect(), hero = h('div', 'hero'), i = new Image(); i.src = s.url; i.alt = ''; hero.append(i);
    Object.assign(hero.style, { left: to.left + 'px', top: to.top + 'px', width: to.width + 'px', height: to.height + 'px' }); el.append(hero); slot.style.visibility = 'hidden';
    const a = T(rect.left - to.left, rect.top - to.top, rect.width / to.width), b = T(0, 0, 1), k = out ? [a, b] : [b, a];
    L.animate([{ opacity: out ? 0 : 1 }, { opacity: out ? 1 : 0 }], { duration: 420, easing: 'ease-out', delay: out ? 140 : 0, fill: 'both' });
    return hero.animate([{ transform: k[0] }, { transform: k[1] }], { duration: 520, easing: EZ }).finished.then(() => { slot.style.visibility = ''; hero.remove(); });
  }
  /** 2 → 1 */
  async close2() {
    const el = this.el, s = this.at, L = el.querySelector('.long'); if (!s || !L) { this.at = null; return this.mode(false); }
    const anim = !still(), v = this.vert, n = s.n, ri = Math.floor((n - 1) / this.cols), row = this.rowEls[ri], cell = row.querySelector(`.fr[data-n="${n}"]`), sc = el.querySelector('.sc');
    const rr = row.getBoundingClientRect(), sr = sc.getBoundingClientRect(); if (rr.top < sr.top || rr.bottom > sr.bottom) sc.scrollTop += rr.top - sr.top - (sr.height - rr.height) / 2; // 그 줄이 보이게
    this.at = null; el.classList.remove('on2'); const rect = cell.getBoundingClientRect();
    this.rowEls.forEach(r => { r.getAnimations().forEach(a => { a.reverse(); }); });
    if (anim && v) { await this.fly(s, rect, false); } else if (anim) {
      const p = this.pitch, f0 = ri * this.cols, Lc = f0 * p, Rc = MAX * p + 8 - Lc - (this.cols * p + 8), x = 8 + (n - 1) * p;
      await L.animate([{ transform: L.style.transform, clipPath: 'inset(0px 0px 0px 0px)' }, { transform: T(rect.left - x, rect.top - RB), clipPath: `inset(0px ${Rc}px 0px ${Lc}px)` }], { duration: 480, easing: EZ, fill: 'forwards' }).finished;
    }
    if (this.at) return; L.remove(); this.mode(false);
  }
  /** 2에서 다른 칸으로 */
  show(s) { if (!s?.url || !this.at) return; const L = this.el.querySelector('.long'); this.pos = this.place(s.n); const end = T(this.pos.x, this.pos.y, this.pos.k); this.at = s; this.fill(s); if (still()) { L.style.transform = end; return; } L.animate([{ transform: L.style.transform }, { transform: end }], { duration: 380, easing: EZ }); L.style.transform = end; }
  go(k) {
    const a = this.roll.shots.filter(s => s.url), n = a[a.indexOf(this.at) + k]; if (!n) return false; this.show(n);
    if (this.full) { const i = this.bigImg, to = this.fit(n); i.src = n.url; i.alt = `${n.n}번 사진`; Object.assign(i.style, { left: to.l + 'px', top: to.t + 'px', width: to.w + 'px', height: to.h + 'px' }); const x = i.style.transform || `translateX(${k * 60}px)`; i.style.transform = ''; if (!still()) i.animate([{ transform: x.replace(/-?[\d.]+px/, v => `${-Math.sign(k) * Math.min(80, Math.abs(parseFloat(v)) || 60)}px`), opacity: 0.3 }, { transform: 'translateX(0px)', opacity: 1 }], { duration: 260, easing: EZ }); }
    return true;
  }
  /** 2의 정보 줄과 단추 */
  fill(s) {
    const el = this.el, r = this.roll, m = s.meta, k = r.shots.indexOf(s), $ = q => el.querySelector(q);
    el.querySelectorAll('.long .fr').forEach(c => c.toggleAttribute('aria-current', +c.dataset.n === s.n));
    $('.info').innerHTML = `<span class="n">${s.n} ▸ ${s.n}A</span><span>${film(m.film)}</span><span>${spec(m)}</span>${m.filter ? `<span>${m.filter}</span>` : ''}<span>${stamp(s)}</span>`;
    $('.al').disabled = k <= 0; $('.arr').disabled = k >= r.shots.length - 1;
    $('.act2').replaceChildren(...(this.here(m) ? [this.button('pin', '이 자리로', () => { this.toggle(); this.visit(m); })] : []), this.button('save', '저장', () => down(s.blob, `초저녁거리_롤${r.no}_${two(s.n)}.jpg`)),
      this.danger('trash', '버리기', () => { const nx = r.shots[k + 1] || r.shots[k - 1]; this.at = nx?.url ? nx : null; this.R.dropShot(r, s); }));
    const v = this.vert, H = innerHeight, f = $('.fade');
    if (v) { const a = this.cy - this.FH / 2 - 20, b = this.cy + this.FH / 2 + 20; f.style.background = `linear-gradient(rgba(6,5,4,.95) ${a - 60}px, rgba(6,5,4,.8) ${a - 12}px, rgba(6,5,4,0) ${a}px, rgba(6,5,4,0) ${b}px, rgba(6,5,4,.85) ${b + 12}px, rgba(6,5,4,.95) ${b + 70}px)`; $('.info').style.top = b + 14 + 'px'; }
    else { const w = (this.fw * this.k) / 2 + 22, c = innerWidth / 2; f.style.background = `linear-gradient(90deg, rgba(6,5,4,.92) 0, rgba(6,5,4,.7) ${c - w - 30}px, rgba(6,5,4,0) ${c - w}px, rgba(6,5,4,0) ${c + w}px, rgba(6,5,4,.7) ${c + w + 30}px, rgba(6,5,4,.92) 100%)`; $('.info').style.top = Math.min(H - this.bot + 8, this.cy + ((this.fh + RB * 2) * this.k) / 2 + 12) + 'px'; }
  }
  /** 끌어서 넘기기(마우스·손가락). 2는 띠가 손을 따라오다 가까운 사진에 멈춘다. 3은 옆으로 밀면 앞뒤 사진 */
  drag(layer) {
    let st = null; const dist = (e, o = st) => (this.full || !this.vert ? e.clientX - o.x : e.clientY - o.y);
    layer.addEventListener('pointerdown', e => { if (!this.at || e.button > 0 || e.target.closest('.bt, .ar')) return; const L = this.el.querySelector('.long'); if (L) st = { x: e.clientX, y: e.clientY, id: e.pointerId, on: false, L }; });
    layer.addEventListener('pointermove', e => {
      if (!st || e.pointerId !== st.id) return; const d = dist(e);
      if (!st.on) { if (Math.abs(d) < 8) return; st.on = true; layer.setPointerCapture(e.pointerId); this.el.classList.add('drag'); if (!this.full) { st.L.getAnimations().forEach(a => a.cancel()); } }
      if (this.full) { this.bigImg.style.transform = `translateX(${d}px)`; return; }
      const p = this.pos; st.L.style.transform = this.vert ? T(0, p.y + d) : T(p.x + d, p.y, p.k);
    });
    const end = e => {
      if (!st || e.pointerId !== st.id) return; const o = st; st = null; if (!o.on) return; this.el.classList.remove('drag'); this.dragged = performance.now(); const d = e.type === 'pointercancel' ? 0 : dist(e, o) || 0;
      if (this.full) { const i = this.bigImg; if (Math.abs(d) > 60 && this.go(d < 0 ? 1 : -1)) return; i.animate([{ transform: i.style.transform }, { transform: 'translateX(0px)' }], { duration: 220, easing: EZ }); i.style.transform = ''; return; }
      const p = this.pos, at = this.vert ? (this.cy - (p.y + d) - 8 - this.FH / 2) / (this.FH + 8) + 1 : ((innerWidth / 2 - (p.x + d)) / p.k - 8 - this.fw / 2) / this.pitch + 1;
      const a = this.roll.shots.filter(s => s.url); let t = a.reduce((b, s) => (Math.abs(s.n - at) < Math.abs(b.n - at) ? s : b), this.at);
      if (t === this.at && Math.abs(d) > 40) t = a[a.indexOf(this.at) + (d < 0 ? 1 : -1)] || t; this.at = t; this.show2(t);
    };
    layer.addEventListener('pointerup', end); layer.addEventListener('pointercancel', end);
    layer.addEventListener('click', e => { if (performance.now() - (this.dragged || 0) < 250) { e.stopPropagation(); e.preventDefault(); } }, true);
    // 2에서 띠 바깥 빈 곳을 누르면 1로(2026-12-16 예오스, 「전체」 단추도 그대로)
    if (layer.classList.contains('two')) layer.addEventListener('click', e => { if (performance.now() - (this.dragged || 0) < 250 || !this.at || this.full || e.target.closest('.long, .bt, .ar, .info')) return; this.zoom(null); });
  }
  /** show와 같지만 지금 자리(끌던 곳)에서 출발 */
  show2(s) { const L = this.el.querySelector('.long'); this.pos = this.place(s.n); const end = T(this.pos.x, this.pos.y, this.pos.k); this.fill(s); if (still()) { L.style.transform = end; return; } L.animate([{ transform: L.style.transform }, { transform: end }], { duration: 320, easing: EZ }); L.style.transform = end; }
  /** 사진이 띠 칸 안에서 실제로 차지하는 자리(칸은 3:2, 사진은 contain) */
  inBox(r, s) { const a = s.w / s.h, b = r.width / r.height, w = a > b ? r.width : r.height * a, hh = a > b ? r.width / a : r.height; return { l: r.left + (r.width - w) / 2, t: r.top + (r.height - hh) / 2, w, h: hh }; }
  fit(s) { const m = innerWidth < 700 ? 8 : 24, W = innerWidth - m * 2, H = innerHeight - m * 2, a = s.w / s.h, w = Math.min(W, H * a), hh = w / a; return { l: (innerWidth - w) / 2, t: (innerHeight - hh) / 2, w, h: hh }; }
  slot(s) { const L = this.el.querySelector('.long'); L.getAnimations().forEach(a => a.finish()); return this.inBox(L.querySelector(`.fr[data-n="${s.n}"]`).getBoundingClientRect(), s); }
  /** 3: 2에서 가운데 사진을 한 번 더 누르면 화면 가득. 누르거나 Esc면 2로 */
  big3(s) {
    if (this.full || !s?.url) return; const from = this.slot(s), to = this.fit(s), B = (this.full = h('div', 'big3')), i = (this.bigImg = new Image()); i.src = s.url; i.alt = `${s.n}번 사진`; i.draggable = false; B.append(h('i', 'bg'), i); B.setAttribute('role', 'img'); B.setAttribute('aria-label', `${s.n}번 사진 크게`);
    Object.assign(i.style, { left: to.l + 'px', top: to.t + 'px', width: to.w + 'px', height: to.h + 'px' }); B.onclick = () => this.close3(); this.drag(B); this.el.append(B); if (still()) return;
    B.firstChild.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300 }); i.animate([{ transform: `translate(${from.l - to.l}px, ${from.t - to.t}px) scale(${from.w / to.w})`, transformOrigin: '0 0' }, { transform: 'none', transformOrigin: '0 0' }], { duration: 420, easing: EZ });
  }
  async close3() {
    const B = this.full, s = this.at; if (!B) return; this.full = null; if (!still() && s) { const i = this.bigImg, from = i.getBoundingClientRect(), to = this.slot(s); B.firstChild.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' }); await i.animate([{ transform: 'none', transformOrigin: '0 0' }, { transform: `translate(${to.l - from.left}px, ${to.t - from.top}px) scale(${to.w / from.width})`, transformOrigin: '0 0' }], { duration: 360, easing: EZ, fill: 'forwards' }).finished; }
    B.remove();
  }
  /** 롤 한 장에: 필름 띠 여섯 줄 */
  async save(r) {
    const C = 6, W = 480, H = 320, G = 22, P = 48, hole = 44, txt = 34, rh = hole * 2 + txt * 2 + H, gap = 26, w = P * 2 + C * W + (C + 1) * G, c = document.createElement('canvas'), rows = Math.ceil(Math.max(...r.shots.map(s => s.n)) / C); c.width = w; c.height = P * 2 + rows * rh + (rows - 1) * gap; const g = c.getContext('2d');
    await document.fonts?.load?.("500 22px 'Barlow Condensed'").catch(() => {}); g.fillStyle = '#1b1613'; g.fillRect(0, 0, c.width, c.height); g.textBaseline = 'middle'; g.font = `500 22px ${FONT}`; const by = new Map(r.shots.map(s => [s.n, s]));
    for (let y = 0; y < rows; y++) { const Y = P + y * (rh + gap); g.fillStyle = '#070504'; g.fillRect(P, Y, w - P * 2, rh); g.fillStyle = '#1b1613'; for (let x = P + 12; x < w - P - 18; x += 34) for (const v of [Y + 12, Y + rh - 12 - 20]) { g.beginPath(); g.roundRect(x, v, 18, 20, 4); g.fill(); }
      for (let x = 0; x < C; x++) { const n = y * C + x + 1, s = by.get(n), X = P + G + x * (W + G); if (n > MAX) break; g.fillStyle = OR; g.globalAlpha = s ? 0.8 : 0.35; g.fillText(`${n} ▸ ${n}A`, X, Y + hole + txt / 2); if (s) { g.textAlign = 'right'; g.fillText(stamp(s), X + W, Y + hole + txt / 2); g.textAlign = 'left'; } g.globalAlpha = 1; g.fillStyle = '#0f0c0a'; g.fillRect(X, Y + hole + txt, W, H); if (!s?.url) continue; const im = new Image(); im.src = s.url; await im.decode(); const k = Math.min(W / s.w, H / s.h), iw = s.w * k, ih = s.h * k; g.imageSmoothingQuality = 'high'; g.drawImage(im, X + (W - iw) / 2, Y + hole + txt + (H - ih) / 2, iw, ih); g.fillStyle = OR; g.globalAlpha = 0.8; g.fillText(film(s.meta.film), X, Y + hole + txt + H + txt / 2); g.globalAlpha = 1; } }
    c.toBlob(b => b && down(b, `초저녁거리_롤${r.no}.jpg`), 'image/jpeg', 0.92);
  }
  css() {
    const s = document.createElement('style'); s.textContent = `
#shots { --top: 64px; position: fixed; inset: 0; z-index: 40; overflow: hidden; background: rgba(6, 5, 4, 0.62); -webkit-backdrop-filter: blur(7px); backdrop-filter: blur(7px); color: ${OR}; font: 500 14px ${FONT}; letter-spacing: 0.06em; user-select: none; -webkit-user-select: none; scrollbar-width: thin; scrollbar-color: rgba(255, 184, 119, 0.35) transparent; }
#shots button { font: inherit; letter-spacing: inherit; color: inherit; cursor: pointer; } #shots button:focus-visible, #rollEnd:focus-visible { outline: 2px solid ${OR}; outline-offset: 2px; }
#shots .glow { position: absolute; left: 8%; right: 8%; top: 10%; bottom: 0; pointer-events: none; background: radial-gradient(ellipse at center, rgba(255, 150, 70, 0.26), rgba(255, 150, 70, 0) 70%); }
#shots .sg { position: relative; display: inline-block; line-height: 1; } #shots .sg i { position: absolute; right: 0; top: 0; font-style: normal; color: rgba(255, 154, 74, 0.08); } #shots .sg b { position: relative; font-weight: normal; text-shadow: 0 0 6px rgba(255, 120, 40, 0.6); }
#shots .top { position: absolute; left: 0; right: 0; top: 0; z-index: 3; display: flex; align-items: center; gap: 0 18px; padding: 10px 20px 10px 28px; background: linear-gradient(rgba(6, 5, 4, 0.7), rgba(6, 5, 4, 0)); }
#shots .tabs { display: flex; min-width: 0; overflow-x: auto; scrollbar-width: none; } #shots .tab { flex: none; height: 44px; padding: 0 12px; border: 0; background: none; font-weight: 600; font-size: 15px; letter-spacing: 0.08em; white-space: nowrap; opacity: 0.5; } #shots .tab em { font-style: normal; font-weight: 500; opacity: 0.75; } #shots .tab[aria-selected=true] { opacity: 1; box-shadow: inset 0 -2px 0 ${INK}; text-shadow: 0 0 8px rgba(255, 140, 50, 0.5); }
#shots .win { flex: none; display: flex; align-items: baseline; gap: 3px; color: ${INK}; } #shots .win em { font: 600 13px ${FONT}; font-style: normal; opacity: 0.7; }
#shots .act, #shots .act2 { display: flex; } #shots .act { margin-left: auto; }
#shots .bt { display: inline-flex; align-items: center; gap: 6px; height: 44px; padding: 0 10px; border: 0; background: none; color: ${OR}; font: 500 14px 'Pretendard', 'Malgun Gothic', sans-serif; letter-spacing: 0; white-space: nowrap; opacity: 0.85; } #shots .bt:hover { opacity: 1; text-shadow: 0 0 8px rgba(255, 140, 50, 0.5); } #shots .bt.main { color: ${INK}; opacity: 1; text-shadow: 0 0 8px rgba(255, 140, 50, 0.6); } #shots .bt[data-sure] { color: #ff8a70; opacity: 1; }
#shots .back { display: none; align-items: center; justify-content: center; width: 44px; height: 44px; padding: 0; margin-right: -8px; border: 0; background: none; font: 500 14px 'Pretendard', 'Malgun Gothic', sans-serif; letter-spacing: 0; }
#shots.on2 .tabs, #shots.on2 .act { display: none; } #shots.on2 .back { display: inline-flex; order: 1; } /* 2026-12-17 예오스: 뒤로를 1의 닫기 자리(오른쪽 위 끝)로 */ #shots.on2 .win { margin-left: auto; }
#shots .sc { position: absolute; inset: var(--top) 0 0 0; overflow: hidden auto; touch-action: pan-y; transition: opacity 0.3s; } #shots.on2 .sc { opacity: 0; pointer-events: none; transition-delay: 0.15s; }
#shots .rows { display: flex; flex-direction: column; align-items: center; gap: 18px; padding: 12px 0 48px; }
#shots .st { position: relative; flex: none; box-sizing: border-box; display: flex; flex-direction: column; gap: 4px; padding: 5px 0; background: rgba(18, 12, 8, 0.94); box-shadow: 0 0 0 1px rgba(255, 170, 90, 0.08), 0 0 36px rgba(255, 140, 60, 0.22), 0 10px 24px rgba(0, 0, 0, 0.5); }
#shots .hl { display: block; flex: none; height: 10px; background: repeating-linear-gradient(90deg, transparent 0 10px, ${LIT} 10px 22px, transparent 22px 28px); opacity: 0.75; filter: drop-shadow(0 0 3px rgba(255, 170, 90, 0.8)); }
#shots .eg { display: flex; height: 12px; line-height: 12px; padding: 0 8px; font: 600 10px ${FONT}; letter-spacing: 0.2em; color: ${EDGE}; opacity: 0.85; white-space: nowrap; overflow: hidden; } #shots .st .eg span { flex: none; width: calc(var(--fw) + 8px); } #shots .eg em { font-style: normal; opacity: 0.7; }
#shots .fs { display: flex; gap: 8px; padding: 0 8px; } #shots .fr { position: relative; flex: none; width: var(--fw); height: var(--fh); margin: 0; padding: 0; border: 0; border-radius: 0; background: #0b0806; box-shadow: inset 0 0 0 1px rgba(255, 170, 90, 0.06); } #shots .fr img, #shots .hero img { position: absolute; inset: 0; display: block; width: 100%; height: 100%; object-fit: contain; }
#shots button.fr { cursor: zoom-in; } #shots button.fr:hover, #shots button.fr:focus-visible { outline: 2px solid ${OR}; outline-offset: 3px; z-index: 1; }
#shots .two { position: absolute; inset: 0; z-index: 2; pointer-events: none; touch-action: none; } #shots.on2 .two { pointer-events: auto; }
#shots .long { position: absolute; left: 0; top: 0; transform-origin: 0 0; will-change: transform; } #shots .long .fr { cursor: pointer; } #shots .long button.fr[aria-current] { cursor: zoom-in; } #shots .long button.fr:hover { outline: 0; }
#shots .vst { position: absolute; left: 50%; top: 0; margin-left: calc(var(--fw) / -2 - 37px); display: flex; gap: 4px; padding: 0 5px; background: rgba(18, 12, 8, 0.94); box-shadow: 0 0 36px rgba(255, 140, 60, 0.22), 0 10px 24px rgba(0, 0, 0, 0.5); }
#shots .vst .hl { width: 10px; height: auto; background: repeating-linear-gradient(180deg, transparent 0 10px, ${LIT} 10px 22px, transparent 22px 28px); } #shots .vst .eg { flex-direction: column; width: 14px; height: auto; line-height: 14px; padding: 8px 0; } #shots .vst .eg span { flex: none; height: calc(var(--fh) + 8px); writing-mode: vertical-rl; } #shots .vst .fs { flex-direction: column; padding: 8px 0; }
#shots img { -webkit-user-drag: none; user-select: none; } #shots.drag, #shots.drag * { cursor: grabbing !important; } #shots .two { cursor: zoom-out; } #shots .long { cursor: grab; } #shots .info { cursor: default; }
#shots .big3 { position: absolute; inset: 0; z-index: 5; cursor: zoom-out; touch-action: none; } #shots .big3 .bg { position: absolute; inset: 0; background: rgba(4, 3, 2, 0.96); } #shots .big3 img { position: absolute; display: block; box-shadow: 0 12px 40px rgba(0, 0, 0, 0.6); }
#shots .hero { position: absolute; z-index: 1; transform-origin: 0 0; background: #0b0806; pointer-events: none; }
#shots .fade, #shots .info, #shots .act2, #shots .ar { opacity: 0; transition: opacity 0.25s; } #shots.on2 .fade, #shots.on2 .info, #shots.on2 .act2, #shots.on2 .ar { opacity: 1; transition-delay: 0.3s; }
#shots .fade { position: absolute; inset: 0; pointer-events: none; }
#shots .info { position: absolute; left: 20px; right: 20px; display: flex; flex-wrap: wrap; justify-content: center; gap: 6px 22px; font-size: 15px; letter-spacing: 0.1em; white-space: pre; font-variant-numeric: tabular-nums; text-shadow: 0 0 8px rgba(255, 140, 50, 0.45); } #shots .info .n { opacity: 0.7; }
#shots .act2 { position: absolute; left: 0; right: 0; bottom: max(20px, env(safe-area-inset-bottom)); justify-content: center; gap: 8px; }
#shots .ar { position: absolute; top: 50%; width: 52px; height: 72px; margin-top: -36px; display: flex; align-items: center; justify-content: center; border: 0; background: none; } #shots .al { left: 12px; } #shots .arr { right: 12px; } #shots .ar:disabled { opacity: 0 !important; pointer-events: none; }
#icons .shotsBtn { position: relative; } #icons .shotsBtn i { position: absolute; right: 1px; top: 3px; min-width: 16px; font: 600 12px ${FONT}; color: ${OR}; text-align: center; }
#rollEnd { position: fixed; left: 50%; bottom: 64px; transform: translateX(-50%); z-index: 14; display: flex; align-items: center; gap: 10px; height: 44px; padding: 0 16px; border: 0; border-radius: 6px; background: #120d09; color: ${OR}; font: 500 16px ${FONT}; letter-spacing: 0.06em; cursor: pointer; } #rollEnd[hidden], body.strip-open #rollEnd, body.cam-open #rollEnd, body.ui-off #rollEnd, body.shooting #rollEnd { display: none; } #rollEnd kbd { font: 600 13px ${FONT}; padding: 2px 7px; border: 1px solid rgba(255, 184, 119, 0.5); border-radius: 3px; } body.touch #rollEnd kbd { display: none; }
@media (max-width: 430px) { body.touch #icons button { width: 38px; } } /* 폰 세로: 아이콘이 아홉 개가 되어도 한 줄에 들어간다 */
@media (max-width: 700px) and (orientation: portrait) { #shots .top { flex-wrap: wrap; padding: max(6px, env(safe-area-inset-top)) 6px 6px; } #shots .tabs { width: 100%; } #shots .tab { padding: 0 9px; font-size: 14px; } #shots .win { margin-left: 10px; } #shots .act { margin-left: auto; } #shots .bt { padding: 0 7px; font-size: 13px; } #shots.on2 .top { flex-wrap: nowrap; } #shots .back { margin-right: 0; } #shots .ar { display: none; } #shots .info { font-size: 14px; gap: 4px 14px; } }
@media (max-height: 500px) { #shots .top { padding-top: 4px; padding-bottom: 4px; } #shots .act2 { bottom: 8px; } #shots .info { font-size: 13px; } }
@media (prefers-reduced-motion: reduce) { #shots .sc, #shots .fade, #shots .info, #shots .act2, #shots .ar { transition: none !important; } }`;
    document.head.append(s);
  }
}
