// 「UI」 2단계(2026-12-15, 예오스가 정한 것: 기획 md 15장 「UI」의 LCD 3). PC의 카메라 판을 세그먼트 LCD로.
// - 생김새: 검은 테두리 안의 LCD 유리. 맨 위 줄 필름 통 기호·필름 이름·번호, 3×3 칸(화각·조리개·초점 / AF 영역·보케·필터 / 화면 비율·빈칸·빈칸). 칸 이름은 각 칸 왼쪽 아래(2026-12-15 23:05 예오스: 처음엔 맨 아래 한 줄에 가리킨 칸 이름만 떴는데 눈에 안 띄었다).
//   필터 칸(2026-12-15, 예오스: 미스트·크로스·픽셀을 한 칸으로): 세 기호가 켜진 것만 불이 들어온다. 드롭다운은 세 구역. 빈칸 둘은 나중에 구도 보조선 자리.
// - 색: 짙은 필름 베이스 색 유리에 주황 세그먼트 글자와 옅은 빛. 켜지지 않은 세그먼트가 옅게 비친다. 고른 칸은 반전(주황 바탕에 짙은 글자).
// - 글꼴: 세그먼트 DSEG7·DSEG14(fonts/, OFL). 줄임말은 쓰지 않는다(예오스: 처음 쓰는 사람은 줄임말을 모른다). 한글(칸 이름)은 보통 글꼴.
// - 칸을 누르면 판 옆에 드롭다운: 값 목록, 미스트·크로스는 세기 막대, 픽셀은 색 단계·외곽선 막대. 같은 칸을 다시 누르거나 마우스가 잠기면 닫힌다.
// - 값은 지금 쓰는 것(fx/lens.js의 lens.v, main.js의 화면 비율, fx/pixel.js)을 그대로 바꾼다. 저장도 그쪽 방식 그대로(픽셀은 여기서 dusk.pixel에).
// - 마우스가 풀려 있을 때만 보인다(다른 판처럼).
// - 폰(5단계, 2026-12-15): 같은 판을 작게(시안 크기: 칸 높이 58, 글자 0.65배). 카메라 아이콘을 누르면 필름 릴과 같이 열린다(body.cam-open).
//   가로 화면은 왼쪽 위, 드롭다운은 판 오른쪽. 세로 화면은 아이콘 줄 아래 가로 꽉, 드롭다운은 판 아래(필름 릴 위까지, 넘치면 안에서 내린다).
// 크기·여백·색 세부·막대 칸 수는 Claude가 정했다.
import { GUIDES } from './guide.js';
import { svg } from './icons.js';
import { MM, FN, FOCUS, STAR, EVM, evText, SHUT, shutText, photoOn } from '../fx/lens.js';

export const INK = '#ff9a4a', GLASS = '#120d09'; const PKEY = 'dusk.pixel', PXS = [0, 3, 4, 6, 8];
const IC = { // 칸 기호(24칸 선)
  mm: '<path d="M12 19L4.5 7M12 19L19.5 7M6.4 10.4a9 9 0 0 1 11.2 0"/>',
  f: '<circle cx="12" cy="12" r="8.5"/><path d="M12 6.5l4.8 2.75v5.5L12 17.5l-4.8-2.75v-5.5z"/>',
  foc: '<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4"/><circle cx="12" cy="12" r="1.6"/>',
  af: '<path d="M3 8V5h3.5M17.5 5H21v3M21 16v3h-3.5M6.5 19H3v-3"/><path d="M8 12h8" stroke-dasharray="2 2"/>',
  bub: '<circle cx="9" cy="10" r="4.5"/><circle cx="15.5" cy="14.5" r="4.5"/><circle cx="7.5" cy="17" r="2.2"/>',
  mist: '<circle cx="12" cy="12" r="8.5"/><path d="M7 10.5c1.5-1 3-1 4.5 0s3 1 4.5 0M7 14c1.5-1 3-1 4.5 0s3 1 4.5 0"/>',
  star: '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/>',
  asp: '<rect x="3" y="6" width="18" height="12" rx="1.5"/><rect x="6.5" y="9" width="11" height="6"/>',
  ev: '<rect x="3.5" y="3.5" width="17" height="17" rx="2"/><path d="M19 5L5 19M8.8 6.3v5M6.3 8.8h5M13 15.6h5"/>',
  sh: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 13.5l3.2-3.2M12 6V3M9.5 3h5"/>',
  flash: '<path d="M13 2.5L5.5 13.5H11L10 21.5l8-11.5h-5.5z"/>',
  guide: '<rect x="3.5" y="5" width="17" height="14"/><path d="M9.2 5v14M14.8 5v14M3.5 9.7h17M3.5 14.3h17"/>',
  px: '<rect x="4" y="4" width="7" height="7"/><rect x="13" y="4" width="7" height="7"/><rect x="4" y="13" width="7" height="7"/><rect x="13" y="13" width="7" height="7"/>',
  filt: '<path d="M12 4l8 4-8 4-8-4z"/><path d="M4 12l8 4 8-4M4 16l8 4 8-4"/>', // 겹쳐 씌우는 필터: 겹친 판
  film: '<rect x="4" y="6.5" width="10" height="13" rx="1.5"/><path d="M7 6.5V4.5h4v2M14 9.5h6v7h-6"/>',
};
// 크로스 아이콘: 날 개수는 갈래 수와 같게, 첫 줄은 세로로 똑바로(예오스: 실제 필터의 45° 각도를 따르면 돌아가 보인다). 끔은 아이콘 없음
const starPath = n => { if (!n) return ''; let d = ''; for (let k = 0; k < n / 2; k++) { const a = Math.PI / 2 + (k * Math.PI) / (n / 2), x = 9 * Math.cos(a), y = -9 * Math.sin(a); d += `M${(12 - x).toFixed(2)} ${(12 - y).toFixed(2)}L${(12 + x).toFixed(2)} ${(12 + y).toFixed(2)}`; } return `<path d="${d}"/>`; };
const svgOf = (inner, s) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
const ic = (k, s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k]}</svg>`;
const ghost = (v, f) => (f === 7 ? v.replace(/\d/g, '8') : v.replace(/[^.: ]/g, '~'));
const seg1 = (v, f, size) => `<span class="sg" style="font-family: ${f === 7 ? 'DSEG7' : 'DSEG14'}; font-size: ${size}px"><i>${ghost(v, f)}</i><b>${v}</b></span>`;
/** 세그먼트 글자. 14칸 글자에 섞인 숫자(+1.0, 1/60 등)는 7칸으로 그린다: 14칸 글꼴은 0에 사선을 긋고 3·1 모양이 어색하다(2026-12-16 예오스) */
export const seg = (v, f, size) => (f === 14 && /\d/.test(v) ? `<span class="sgs" style="display: inline-flex; align-items: baseline; white-space: nowrap">${v.match(/[\d.]+|[^\d.]+/g).map(r => seg1(r, /\d/.test(r) ? 7 : 14, size)).join('')}</span>` : seg1(v, f, size)); // 한 덩어리로 묶는다(칸·목록의 정렬이 조각마다 벌리지 않게)
const ASPN = n => (n === '전체' ? 'FULL' : n.replace(/:1$/, ''));

export class Lcd {
  /** opt = { lens, pixel, q, aspects: [[이름, 값]], aspect(): 지금 자리, setAspect(i), film(): { name, num }, base: main.js의 import.meta.url } */
  constructor(opt) {
    Object.assign(this, opt); this.open = null; this.hover = null;
    this.loadPixel(); this.css(); this.build();
    this.lens.draw = () => this.draw(); // 휠로 화각을 바꾸면 다시 그린다
    document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement) this.toggle(null); this.show(); });
    document.addEventListener('dusk-cam', () => { this.show(); if (this.box.hidden) this.toggle(null); }); // 폰 카메라 아이콘
    addEventListener('resize', () => { if (this.open) this.drawDrop(); });
    setInterval(() => this.drawHead(), 300); this.draw(); this.show();
  }
  // 「픽셀」 저장값(예전에는 main.js의 카메라 판 블록이 읽었다). 주소 ?px가 있으면 주소가 먼저
  loadPixel() {
    const U = this.pixel.U;
    if (!this.q.has('px')) try { const sv = JSON.parse(localStorage.getItem(PKEY) || '{}'); if (sv.size) { this.pixel.enabled = true; U.uSize.value = sv.size; } if (Number.isFinite(sv.lv)) U.uLevels.value = sv.lv; if (Number.isFinite(sv.ol)) U.uOutline.value = sv.ol; } catch (e) { /* 저장소를 못 쓰면 처음 값 */ }
  }
  savePixel() { const U = this.pixel.U; try { localStorage.setItem(PKEY, JSON.stringify({ size: this.pixel.enabled ? U.uSize.value : 0, lv: U.uLevels.value, ol: U.uOutline.value })); } catch (e) { /* 이번에만 */ } }
  css() {
    const f = n => new URL('fonts/' + n, this.base).href, s = document.createElement('style');
    s.textContent = `
@font-face { font-family: 'DSEG7'; src: url(${f('DSEG7Classic-Bold.woff2')}) format('woff2'); }
@font-face { font-family: 'DSEG14'; src: url(${f('DSEG14Classic-Bold.woff2')}) format('woff2'); }
#lcd, #lcdDrop { position: fixed; z-index: 12; box-sizing: border-box; padding: 12px; border-radius: 16px; background: #141518; box-shadow: 0 12px 30px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.08); color: ${INK}; user-select: none; }
#lcd { left: 40px; top: 40px; width: 548px; } #lcd[hidden], #lcdDrop[hidden] { display: none; }
#lcdDrop { width: 196px; padding: 8px; border-radius: 10px; z-index: 13; }
.lg { border-radius: 6px; overflow: hidden; background: linear-gradient(180deg, #19120c, #0d0a08); box-shadow: inset 0 2px 6px rgba(0, 0, 0, 0.35); }
#lcd .hd { height: 38px; display: flex; align-items: center; justify-content: space-between; padding: 0 14px; } #lcd .hd > span { display: flex; align-items: center; gap: 8px; }
#lcd .fn { font: 600 15px 'Barlow Condensed', 'Pretendard', 'Malgun Gothic', sans-serif; letter-spacing: 0.12em; }
#lcd .rollw { display: flex; align-items: baseline; gap: 3px; margin-right: -6px; padding: 3px 8px; border: 1px solid rgba(255, 154, 74, 0.45); border-radius: 6px; background: rgba(255, 154, 74, 0.06); color: inherit; font: inherit; cursor: pointer; } #lcd .rollw:hover { background: rgba(255, 154, 74, 0.14); } #lcd .rollw em { font: 600 13px 'Barlow Condensed', sans-serif; font-style: normal; letter-spacing: 0.1em; opacity: 0.7; } body.touch #lcd .rollw { padding: 1px 6px; margin-right: -4px; } body.touch #lcd .rollw em { font-size: 11px; }
#lcd .grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 2px; background: rgba(255, 154, 74, 0.2); border-top: 2px solid rgba(255, 154, 74, 0.2); }
#lcd .cell { border: 0; margin: 0; padding: 8px 12px; height: 78px; box-sizing: border-box; background: ${GLASS}; color: ${INK}; display: flex; flex-direction: column; justify-content: space-between; text-align: left; cursor: pointer; font: inherit; }
#lcd .cell:hover { background: #1c140d; } #lcd .cell:focus-visible, #lcdDrop button:focus-visible { outline: 2px solid ${INK}; outline-offset: -2px; }
#lcd .cell.on, #lcdDrop .opt.on { background: ${INK}; color: ${GLASS}; }
#lcd .v { display: flex; align-items: baseline; justify-content: flex-end; }
#lcd .bt { display: flex; align-items: flex-end; justify-content: space-between; gap: 6px; } #lcd .cn { flex: none; font: 12px 'Pretendard', 'Malgun Gothic', system-ui, sans-serif; line-height: 1; opacity: 0.8; white-space: nowrap; } /* 칸 이름: 왼쪽 아래(2026-12-15 23:05 예오스: 아래 이름 줄은 눈에 안 띈다) */
#lcd .u, #lcd .p { font: 600 13px 'Barlow Condensed', sans-serif; margin-left: 4px; } #lcd .p { font-size: 15px; margin: 0 4px 0 0; }
.sg { position: relative; display: inline-block; line-height: 1; } .sg i { position: absolute; right: 0; top: 0; font-style: normal; color: rgba(255, 154, 74, 0.08); } .sg b { position: relative; font-weight: normal; text-shadow: 0 0 6px rgba(255, 120, 40, 0.6); }
.on .sg i { color: rgba(18, 13, 9, 0.14); } .on .sg b { text-shadow: none; }
#lcd .hd, #lcd .cell:not(.on), #lcdDrop .opt:not(.on), #lcdDrop .bar { text-shadow: 0 0 6px rgba(255, 120, 40, 0.5); }
#lcdDrop .lg { display: flex; flex-direction: column; } #lcdDrop, #lcdDrop .lg { scrollbar-width: thin; scrollbar-color: rgba(255, 154, 74, 0.35) transparent; } #lcdDrop .lg.scroll { max-height: calc(100vh - 120px); overflow-y: auto; }
#lcdDrop .opt { border: 0; margin: 0; min-height: 34px; padding: 0 14px; display: flex; align-items: center; justify-content: space-between; background: transparent; color: ${INK}; cursor: pointer; font: inherit; }
#lcdDrop .opt:hover:not(.on) { background: #1c140d; }
#lcdDrop .bar { padding: 10px 14px 12px; border-top: 2px solid rgba(255, 154, 74, 0.2); } #lcdDrop .bar > span { display: block; font: 12px 'Pretendard', 'Malgun Gothic', sans-serif; margin-bottom: 6px; } #lcdDrop .bar > span em { float: right; font-style: normal; }
#lcdDrop .cells { display: flex; gap: 2px; } #lcdDrop .cells button { flex: 1; height: 12px; padding: 0; border: 0; background: rgba(255, 154, 74, 0.1); cursor: pointer; } #lcdDrop .cells button.lit { background: ${INK}; box-shadow: 0 0 4px rgba(255, 120, 40, 0.6); }
body.touch #lcd { left: calc(12px + env(safe-area-inset-left)); top: calc(10px + env(safe-area-inset-top)); width: 350px; padding: 8px; border-radius: 12px; }
body.touch #lcd .hd { height: 28px; padding: 0 10px; } body.touch #lcd .fn { font-size: 12px; } body.touch #lcd .cell { height: 58px; padding: 6px 9px; }
body.touch #lcd .ic svg, body.touch #lcd .hd svg { width: 15px; height: 15px; } body.touch #lcd .pics svg { width: 16px; height: 16px; }
body.touch #lcd .cn { font-size: 10px; } body.touch #lcd .u { font-size: 10px; } body.touch #lcd .p { font-size: 11px; } body.touch #lcd .pics { gap: 6px; }
@media (orientation: portrait) { body.touch #lcd { top: calc(62px + env(safe-area-inset-top)); width: auto; right: calc(12px + env(safe-area-inset-right)); } }
body.touch #lcdDrop { width: 160px; padding: 6px; overflow-y: auto; } body.touch #lcdDrop.wide { width: 300px; } body.touch #lcdDrop .opt { min-height: 44px; } body.touch #lcdDrop .row .opt { min-height: 40px; } body.touch #lcdDrop .cells button { height: 16px; } body.touch #lcdDrop .lg.scroll { max-height: none; }
#lcd .cell.empty { cursor: default; } #lcd .cell.empty:hover { background: ${GLASS}; }
#lcd .pics { display: flex; gap: 10px; justify-content: flex-end; } #lcd .pics span { display: flex; color: rgba(255, 154, 74, 0.13); text-shadow: none; } #lcd .pics span.lit { color: ${INK}; filter: drop-shadow(0 0 4px rgba(255, 120, 40, 0.6)); }
#lcd .cell.on .pics span { color: rgba(18, 13, 9, 0.18); filter: none; } #lcd .cell.on .pics span.lit { color: ${GLASS}; }
#lcdDrop.wide { width: 312px; } #lcdDrop .sec { border-top: 2px solid rgba(255, 154, 74, 0.2); } #lcdDrop .sec:first-child { border-top: 0; }
#lcdDrop .sh { display: flex; align-items: center; gap: 8px; padding: 10px 14px 6px; font: 12px 'Pretendard', 'Malgun Gothic', sans-serif; text-shadow: 0 0 6px rgba(255, 120, 40, 0.5); }
#lcdDrop .row { display: flex; gap: 2px; padding: 0 10px 4px; } #lcdDrop .row.w3 { display: grid; grid-template-columns: repeat(3, 1fr); padding-bottom: 8px; } #lcdDrop .row .opt { flex: 1 1 auto; justify-content: center; gap: 6px; padding: 0 6px; min-height: 36px; }
#lcdDrop .sec .bar { border-top: 0; padding-top: 6px; }
body.ui-off:not(.cam-up):not(.cam-lower) #lcd, body.ui-off:not(.cam-up):not(.cam-lower) #lcdDrop { display: none !important; } /* UI 숨김 중에도 카메라를 들면(Esc) 카메라 판은 뜬다, 걸으면 다시 숨김(2026-12-15 23:20 예오스 안 2) */`;
    document.head.append(s);
  }
  build() {
    const box = (this.box = document.createElement('div')); box.id = 'lcd'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', '카메라');
    box.innerHTML = `<div class="lg"><div class="hd"><span>${ic('film', 20)}<span class="fn"></span></span><span class="num"></span></div><div class="grid"></div></div>`;
    this.hdName = box.querySelector('.fn'); this.hdNum = box.querySelector('.num');
    const grid = box.querySelector('.grid');
    this.cells = this.items().map(it => {
      if (!it) { const e = document.createElement('div'); e.className = 'cell empty'; e.setAttribute('aria-hidden', 'true'); grid.append(e); return null; }
      const b = document.createElement('button'); b.type = 'button'; b.className = 'cell'; b.setAttribute('aria-label', it.name);
      b.innerHTML = `<span class="ic" style="display: flex">${ic(it.k)}</span><span class="bt"><span class="cn">${it.name}</span><span class="v"></span></span>`; b.onclick = () => { this.toggle(this.open === it.k ? null : it.k); b.blur(); };
      grid.append(b); return { ...it, b, v: b.querySelector('.v'), icEl: b.querySelector('.ic') };
    }).filter(Boolean);
    const drop = (this.drop = document.createElement('div')); drop.id = 'lcdDrop'; drop.hidden = true;
    document.body.append(box, drop);
  }
  /** 칸 아홉. text(): [값, 글꼴 7|14, 크기, 단위, 앞글자]. opts: [[보이는 값, 글꼴]] 와 pick(i), cur() */
  items() {
    const L = this.lens, v = L.v, set = (k, i) => { v[k] = i; L.apply(); }, P = this.pixel, U = P.U, A = this.aspects;
    return [
      { k: 'mm', name: '화각', text: () => [String(MM[v.mm]), 7, 34, 'mm'], opts: MM.map(n => [String(n), 7]), cur: () => v.mm, pick: i => set('mm', i) },
      { k: 'f', name: '조리개', text: () => (FN[v.f] ? [String(FN[v.f]), 7, 34, '', 'F'] : ['OFF', 14, 24]), opts: FN.map(n => (n ? [String(n), 7] : ['OFF', 14])), cur: () => v.f, pick: i => set('f', i) },
      { k: 'foc', name: '초점', text: () => (FOCUS[v.foc] ? [String(FOCUS[v.foc]), 7, 30, 'm'] : ['AF', 14, 26]), opts: FOCUS.map(n => (n ? [String(n), 7] : ['AF', 14])), cur: () => v.foc, pick: i => set('foc', i) },
      { k: 'af', name: 'AF 영역', text: () => [['WIDE', 'TOUCH', 'CENTER'][v.af], 14, 20], opts: [['WIDE', 14], ['TOUCH', 14], ['CENTER', 14]], cur: () => v.af, pick: i => set('af', i) },
      { k: 'bub', name: '보케', text: () => [['NORMAL', 'BUBBLE'][v.bub], 14, 20], opts: [['NORMAL', 14], ['BUBBLE', 14]], cur: () => v.bub, pick: i => set('bub', i) },
      { k: 'filt', name: '필터', html: () => `<span class="pics"><span class="${v.mist ? 'lit' : ''}">${ic('mist', 22)}</span><span class="${STAR[v.star] ? 'lit' : ''}">${svgOf(starPath(STAR[v.star] || 6), 22)}</span><span class="${P.enabled ? 'lit' : ''}">${ic('px', 22)}</span><span class="${this.flash?.on ? 'lit' : ''}">${ic('flash', 20)}</span></span>`,
        sections: [
          { k: 'mist', name: '미스트 필터', opts: [['OFF', 14], ['BLACK', 14], ['WHITE', 14]], cur: () => v.mist, pick: i => set('mist', i),
            bars: [{ name: '세기', n: 20, get: () => Math.round(v.amt / 5), set: c => { v.amt = c * 5; L.apply(); }, text: () => v.amt + '%' }] },
          { k: 'star', name: '크로스 필터', opts: STAR.map(n => (n ? [String(n), 7] : ['OFF', 14])), iconOf: (i, sz) => (STAR[i] ? svgOf(starPath(STAR[i]), sz) : ''), cur: () => v.star, pick: i => set('star', i),
            bars: [{ name: '세기', n: 20, get: () => Math.round(v.samt / 5), set: c => { v.samt = c * 5; L.apply(); }, text: () => v.samt + '%' }] },
          { k: 'px', name: '픽셀', opts: PXS.map(n => (n ? [String(n), 7] : ['OFF', 14])), cur: () => (P.enabled ? Math.max(0, PXS.indexOf(U.uSize.value)) : 0),
            pick: i => { P.enabled = PXS[i] > 0; if (PXS[i]) U.uSize.value = PXS[i]; this.savePixel(); },
            bars: [{ name: '색 단계', n: 14, get: () => U.uLevels.value - 2, set: c => { U.uLevels.value = Math.max(3, c + 2); this.savePixel(); }, text: () => String(U.uLevels.value) },
              { name: '외곽선', n: 20, get: () => Math.round(U.uOutline.value * 20), set: c => { U.uOutline.value = c / 20; this.savePixel(); }, text: () => Math.round(U.uOutline.value * 100) + '%' }] },
          { k: 'flash', name: '플래시', opts: [['OFF', 14], ['ON', 14]], cur: () => (this.flash?.on ? 1 : 0), pick: i => { if (this.flash) this.flash.on = !!i; } }, // 2026-12-17. 사진에만 나온다
        ] },
      { k: 'asp', name: '화면 비율', text: () => [ASPN(A[this.aspect()][0]), this.aspect() ? 7 : 14, this.aspect() ? 28 : 22], sections: [
          { k: 'asp', wrap: 1, name: '화면 비율', opts: A.map(([n], i) => [ASPN(n), i ? 7 : 14]), cur: () => this.aspect(), pick: i => this.setAspect(i) },
          { k: 'guide', wrap: 1, name: '구도 보조선', opts: GUIDES.map(n => [n, 14]), cur: () => this.guide?.i || 0, pick: i => this.guide?.set(i) }, // 2026-12-17, 예오스: 화면 비율 칸에 합친다
        ] },
      { k: 'ev', name: '노출', text: () => (v.ea ? ['AUTO', 14, 20] : [evText(v.ev), 14, 26]), opts: [['AUTO', 14], ...Array.from({ length: EVM * 2 + 1 }, (_, i) => [evText(EVM - i), 14])], cur: () => (v.ea ? 0 : 1 + EVM - v.ev), pick: i => { if (!i) return L.setMode(1); v.ev = EVM + 1 - i; L.setMode(0); } }, // 2026-12-16, 예오스. 위가 밝다. 수동(M)은 2026-12-17에 뺐다(예오스)
      photoOn(this.q) ? { k: 'sh', name: '셔터스피드', text: () => { const s = shutText(SHUT[v.sh]); return [s, 14, s.length > 5 ? 15 : s.length > 4 ? 17 : 20]; }, opts: SHUT.map(t => [shutText(t), 14]), cur: () => v.sh, pick: i => { v.sh = i; L.apply(); } } : null, // 2026-12-16, 예오스. 사진에만 들어가므로 자동 촬영(?photo)일 때만 나온다. 구도 보조선은 화면 비율 칸에 합친다
    ];
  }

  toggle(k) { this.open = k; this.draw(); }
  get touch() { return document.body.classList.contains('touch'); }
  get k() { return this.touch ? 0.65 : 1; } // 폰 세그먼트 글자 크기 배수
  show() { const b = document.body.classList, off = !!document.pointerLockElement || (b.contains('touch') && !b.contains('cam-open')); this.box.hidden = off; if (off) this.drop.hidden = true; }
  drawHead() {

    const f = this.film?.(); if (!f) return; const A = window.__dusk?.autoShot, R = A?.rolls?.loaded ? A.rolls : null, key = f.name + '|' + f.num + '|' + (R ? R.count : '-'); if (key === this.hk) return; this.hk = key; this.hdName.textContent = f.name;
    // ?photo: 맨 위 오른쪽은 지금 롤의 장수 창(07/36). 누르면 모아 보기(2026-12-16 예오스 안 A). 롤이 없으면 전처럼 몇 번째 필름
    if (R) { this.hdNum.innerHTML = `<button type="button" class="rollw" aria-label="찍은 사진 ${R.count}장, 모아 보기">${seg(String(R.count).padStart(2, '0'), 7, Math.round(22 * this.k))}<em>/${A.view.max}</em></button>`; this.hdNum.firstChild.onclick = e => { e.stopPropagation(); A.view.toggle(); }; }
    else this.hdNum.innerHTML = seg(f.num.padStart(2, ' '), 7, Math.round(24 * this.k)); }
  draw() {
    for (const c of this.cells) {
      if (c.html) c.v.innerHTML = c.html();
      else { const [v, f, size, unit, pre] = c.text(); c.v.innerHTML = (pre ? `<span class="p">${pre}</span>` : '') + seg(v, f, Math.round(size * this.k)) + (unit ? `<span class="u">${unit}</span>` : ''); }
      if (c.iconOf) c.icEl.innerHTML = c.iconOf(c.cur(), this.touch ? 15 : 18);
      c.b.classList.toggle('on', c.k === this.open); c.b.setAttribute('aria-expanded', c.k === this.open);
    }
    this.drawHead(); this.drawDrop();
  }
  drawDrop() {
    const c = this.cells.find(x => x.k === this.open), d = this.drop;
    if (!c || this.box.hidden) { d.hidden = true; return; }
    d.classList.toggle('wide', !!c.sections);
    if (c.sections) return this.drawSections(c);
    const cur = c.cur(), lg = document.createElement('div'); lg.className = 'lg' + (c.opts.length > 8 ? ' scroll' : '');
    c.opts.forEach(([v, f], i) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'opt' + (i === cur ? ' on' : ''); b.setAttribute('aria-pressed', i === cur);
      b.innerHTML = (c.iconOf ? c.iconOf(i, 16) : ic(c.k, 16)) + seg(v, f, this.touch ? 18 : 20); b.onclick = () => { c.pick(i); this.draw(); b.blur(); }; lg.append(b);
    });
    this.addBars(lg, c.bars);
    this.place(lg, c);
  }
  addBars(lg, bars) {
    for (const bar of bars || []) {
      const w = document.createElement('div'); w.className = 'bar'; w.innerHTML = `<span>${bar.name}<em>${bar.text()}</em></span><div class="cells"></div>`;
      const on = bar.get(), cs = w.querySelector('.cells');
      for (let i = 0; i < bar.n; i++) { const b = document.createElement('button'); b.type = 'button'; b.className = i < on ? 'lit' : ''; b.setAttribute('aria-label', `${bar.name} ${i + 1}`); b.onclick = () => { bar.set(i + 1 === on && i === 0 ? 0 : i + 1); this.draw(); b.blur(); }; cs.append(b); }
      lg.append(w);
    }
  }
  /** 필터 칸: 미스트·크로스·픽셀 구역. 구역마다 값은 가로 한 줄, 그 밑에 막대 */
  drawSections(c) {
    const lg = document.createElement('div'); lg.className = 'lg';
    for (const sc of c.sections) {
      const sec = document.createElement('div'); sec.className = 'sec';
      sec.innerHTML = `<div class="sh">${ic(sc.k, 16)}<span>${sc.name}</span></div><div class="row"></div>`;
      const row = sec.querySelector('.row'), cur = sc.cur(); if (sc.wrap) row.classList.add('w3');
      sc.opts.forEach(([v, f], i) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'opt' + (i === cur ? ' on' : ''); b.setAttribute('aria-pressed', i === cur); b.setAttribute('aria-label', `${sc.name} ${v}`);
        b.innerHTML = (sc.iconOf ? sc.iconOf(i, 14) : '') + seg(v, f, 16); b.onclick = () => { sc.pick(i); this.draw(); b.blur(); }; row.append(b);
      });
      this.addBars(sec, sc.bars); lg.append(sec);
    }
    this.place(lg, c);
  }
  place(lg, c) { this.put(lg, c); if (c.sections) return; // 목록이 길어 안에서 내리는 화면(폰)에서는 고른 값이 가운데 오게(2026-12-16)
    const on = lg.querySelector('.opt.on'); if (!on) return;
    for (const e of [lg, this.drop]) if (e.scrollHeight > e.clientHeight + 1) { const a = on.getBoundingClientRect(), b = e.getBoundingClientRect(); e.scrollTop += a.top + a.height / 2 - b.top - b.height / 2; }
  }
  put(lg, c) {
    const d = this.drop; d.replaceChildren(lg); d.hidden = false;
    const r = this.box.getBoundingClientRect(), cr = c.b.getBoundingClientRect();
    d.style.maxHeight = '';
    if (this.touch && innerWidth < innerHeight) { // 폰 세로: 판 아래, 필름 릴 이름 줄 위까지
      const top = r.bottom + 8; d.style.left = r.left + 'px'; d.style.top = top + 'px'; d.style.maxHeight = Math.max(140, innerHeight - 250 - top) + 'px'; return;
    }
    if (this.touch) { const top = Math.max(r.top, 58); d.style.left = r.right + 8 + 'px'; d.style.top = top + 'px'; d.style.maxHeight = innerHeight - top - 10 + 'px'; return; } // 폰 가로: 판 오른쪽, 아이콘 줄 아래부터
    d.style.left = r.right + 10 + 'px'; d.style.top = Math.max(r.top, Math.min(cr.top - 10, innerHeight - d.offsetHeight - 14)) + 'px';
  }
}
