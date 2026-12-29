// 「엘리베이터」(2026-12-29) 방(entrance3.html)에서 나온 사람에게 처음 화면(ui/start.js) 대신 보이는 불러오는 화면. 예오스: 그 시절 엘리베이터를 구현할 수 있으면 하고, 흔하지 않았으면 계단으로.
// - 7층에서 문이 닫히고 1층까지 내려간다. 문 위 띠에 켜진 층 숫자가 불러오는 정도다. 도시가 다 되면 1층에서 문이 열린다. 문밖은 도시에 진짜로 서 있는 현관(../home.js)이고, 거기부터는 거리 화면이 스스로 걸어 나간다. 시작 단추는 없다.
// - 그림은 블렌더로 지은 엘리베이터·복도·현관을 눈에서 면마다 똑바로 보고 뽑은 것(ui/lift/*.webp). 그 면들을 CSS 3D로 제자리에 세운다(1px = 1mm).
//   움직임은 다 transform이라 도시를 만드느라 자바스크립트가 멈춰 있어도 브라우저가 따로 이어서 움직인다.
// - 근거: 생김새는 日立評論 1989-10(문 위의 층 숫자 띠, 바닥에서 2.1m·20도 기울기, 검은 세로 단추판)과 1997-09, 문의 창은 2001년 국토교통성·경찰청 지침, 빠르기 45·60·90m/분은 1989년 표. 조사/2026-12-29_엘리베이터.md
//   눈 자리·문 여닫는 시간·속도 고르는 법·소리는 Claude가 정했다.
import { bag, image } from './bag.js'; import { svg } from './icons.js';
const DIR = new URL('./lift/', import.meta.url), SND = new URL('../sounds/', import.meta.url), EY = 80, EZ = 1520, FH = 2900, TOP = 7, MM = n => Math.round(n * 1000), PX = Math.max(1, Math.min(3, globalThis.devicePixelRatio || 1)); /* 화면의 촘촘함(폰은 3). 브라우저는 면을 CSS 크기 × 이만큼으로 칠해 두므로, 그만큼 작게 잡고 크게 늘인다: 그림 한 화소가 칠한 한 화소. 그대로 두면 폰에서 앞면 하나가 114MB였다(2026-12-29) */
// 면: [보는 쪽, 그 면의 자리, 가로 처음·끝, 세로 처음·끝](mm. 눈에서 똑바로 본 그림이라 가로·세로가 그대로 맞는다)
const R = {
  front: ['+Y', 1150, -525, 525, 0, 2280], left: ['-X', -525, 250, 1150, 0, 2280], right: ['+X', 525, 250, 1150, 0, 2280], ceil: ['+Z', 2280, -525, 525, 800, 1150], // 눈 옆·머리 위로 화면에 안 들어오는 데는 뺐다(카의 바닥도 안 보인다). 눈에 바짝 붙은 면을 두면 크롬이 그림의 일부를 안 그린다
  door0: ['+Y', 1202, -490, -55, 0, 2120], door1: ['+Y', 1172, -75, 360, 0, 2120],
  strip: ['+Y', 1265, -950, 550, -500, 2400], L0: ['+Y', 1288, -490, -55, 0, 2120], L1: ['+Y', 1256, -75, 360, 0, 2120], fr7: ['+Y', 1410, -620, 500, -20, 2300], cor: ['+Y', 3010, -1400, 1100, -2000, 3500], corw: ['+Y', 3012, -950, 620, -2000, 3500], // corw: 지나가는 층의 복도. 문의 창으로만 보여서 가운데만 작게 둔다
  fr1: ['+Y', 1410, -620, 500, -20, 2300],
  city: ['+Y', 30080, -20250, 20250, -25480, 28520], // 복도 너머의 도시: 우리 집에서 그 층 높이로 찍은 것(homes/*-b.bin의 l7~l2). 30m 앞에 세워서 내려가는 동안 조금씩 올라간다
};
const css = `
@font-face { font-family: 'LiftSign'; font-weight: 700; font-display: swap; src: url(${new URL('../fonts/lift-sign.woff2', import.meta.url).href}) format('woff2'); }
#start.lf { background: #000; cursor: default; overflow: hidden; }
.lf .cam { position: absolute; inset: 0; perspective: 59.6vh; overflow: hidden; }
.lf .cam div { position: absolute; }
.lf .g { left: 0; top: 0; width: 0; height: 0; transform-style: preserve-3d; }
.lf .eye { left: 50%; top: 50%; transform: translateZ(59.6vh); }
.lf .look { transition: transform .35s cubic-bezier(.2, .6, .3, 1); }
.lf .p { will-change: transform; background-size: 100% 100%; background-repeat: no-repeat; backface-visibility: visible; }
.lf .n { width: 80px; height: 60px; margin: -30px 0 0 -40px; font: 700 47.5px/60px Arial, 'Liberation Sans', Helvetica, sans-serif; text-align: center; color: #ffd24e; text-shadow: 0 0 5px rgba(255, 196, 70, .95), 0 0 18px rgba(255, 170, 40, .6); opacity: 0; }
.lf .n.on { opacity: 1; }
.lf .dn { width: 13px; height: 12px; margin: -6px 0 0 -6px; background: #ffd24e; clip-path: polygon(0 0, 100% 0, 50% 100%); opacity: 0; } .lf .dn.on { opacity: 1; }
.lf .one { width: 42px; height: 36px; margin: -18px 0 0 -21px; box-sizing: border-box; border: 3px solid #ffd24e; border-radius: 4px; font: 700 19px/30px Arial, 'Liberation Sans', Helvetica, sans-serif; text-align: center; color: #ffd24e; box-shadow: 0 0 9px rgba(255, 190, 60, .55), inset 0 0 6px rgba(255, 190, 60, .35); }
.lf .bill { width: 1020px; height: 1440px; box-sizing: border-box; background: linear-gradient(178deg, #d6d1c3 0%, #cdc7b7 45%, #aea793 100%); color: #1b1a1c; font-family: 'LiftSign', 'Malgun Gothic', 'Apple SD Gothic Neo', sans-serif; font-weight: 700; letter-spacing: -.02em; box-shadow: 0 10px 22px rgba(0, 0, 0, .5); }
.lf .bill h2 { margin: 0; height: 172px; padding: 0 64px; box-sizing: border-box; background: #2f5d94; color: #e9e4d6; font-size: 86px; line-height: 176px; font-weight: 700; letter-spacing: .02em; }
.lf .bill .say { margin: 0; padding: 50px 64px 44px; font-size: 71px; line-height: 1.3; border-bottom: 5px solid #1b1a1c; }
.lf .bill dl { margin: 0; padding: 26px 64px 0; display: grid; grid-template-columns: 416px 1fr; } .lf .bill dt, .lf .bill dd { margin: 0; height: 106px; display: flex; align-items: center; gap: 10px; white-space: nowrap; } .lf .bill dt { justify-content: flex-end; padding-right: 40px; } .lf .bill dd { font-size: 57px; }
.lf .bill.ph dl { grid-template-columns: 138px 1fr; padding-top: 34px; } .lf .bill.ph dt { justify-content: flex-start; padding: 0; } .lf .bill.ph dt, .lf .bill.ph dd { height: 128px; } .lf .bill.ph dd { font-size: 60px; }
.lf .bill kbd { display: inline-flex; align-items: center; justify-content: center; min-width: 88px; height: 88px; padding: 0 20px; box-sizing: border-box; border: 5px solid #1b1a1c; border-bottom-width: 13px; border-radius: 15px; background: #e6e1d4; font: 700 47px/1 'LiftSign', 'Malgun Gothic', sans-serif; letter-spacing: 0; }
.lf .bill svg { width: 92px; height: 92px; fill: none; stroke: #1b1a1c; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
.lf .bill i { position: absolute; top: 20px; width: 34px; height: 34px; border-radius: 50%; background: radial-gradient(circle at 36% 30%, #f08a78, #b7301f 48%, #7c1b11); box-shadow: 9px 15px 9px rgba(0, 0, 0, .42); } .lf .bill i:nth-of-type(1) { left: 26px; } .lf .bill i:nth-of-type(2) { right: 26px; }
.lf .blk { inset: 0; background: #000; pointer-events: none; }
@keyframes lfshake { 0% { transform: translate3d(0, 0, 0); } 25% { transform: translate3d(.5px, .9px, 0); } 50% { transform: translate3d(-.3px, -.7px, 0); } 75% { transform: translate3d(.2px, .5px, 0); } 100% { transform: translate3d(0, 0, 0); } }
.lf .g.mv { animation: lfshake .37s linear infinite; }
@media (prefers-reduced-motion: reduce) { .lf .g.mv { animation: none; } }`;
const div = (cls, par) => { const d = document.createElement('div'); d.className = cls; par?.append(d); return d; }, wait = ms => new Promise(r => setTimeout(r, ms)), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const load = n => new Promise((ok, no) => { const i = new Image(); i.onload = () => (i.decode ? i.decode().catch(() => {}) : Promise.resolve()).then(() => ok(i)); i.onerror = () => no(new Error('엘리베이터 그림을 못 읽었다: ' + n)); i.src = new URL(n + '.webp', DIR); });
/** 면 하나를 제자리에. f: 층(그만큼 위에 있다). 그림 화소 → mm */
function put(par, name, img, f = 1) {
  const [ax, at, u0, u1, v0, v1] = R[name], W = u1 - u0, H = v1 - v0, um = (u0 + u1) / 2, vm = (v0 + v1) / 2, w = img.naturalWidth / PX, h = img.naturalHeight / PX; let x, y, z, r = '';
  if (ax === '+Y') { x = um; y = at; z = vm; } else if (ax === '-X' || ax === '+X') { x = at; y = um; z = vm; r = ax === '-X' ? 'rotateY(90deg)' : 'rotateY(-90deg)'; } else { x = um; y = vm; z = at; r = ax === '+Z' ? 'rotateX(-90deg)' : 'rotateX(90deg)'; }
  const d = div('p', par), Y = -(z - EZ) - (f - 1) * FH, Z = -(y - EY), k = `${r} scale(${W / w},${H / h})`; d.style.cssText = `left:${-w / 2}px;top:${-h / 2}px;width:${w}px;height:${h}px;background-image:url(${img.src});transform:translate3d(${x}px,${Y}px,${Z}px) ${k}`; d.base = [x, Y, Z, k]; d.px = [w, h, W / w]; d.fl = f; return d;
}
/** 면을 가로로 dx만큼 미끄러뜨린다(문) */
const slide = (d, a, b, ms, ease, delay = 0) => { const [x, y, z, r] = d.base, T = q => `translate3d(${x + q}px,${y}px,${z}px) ${r}`; d.style.transform = T(b); return d.animate([{ transform: T(a) }, { transform: T(b) }], { duration: ms, easing: ease, delay, fill: 'backwards' }); };

/** 소리: 비(문이 열린 만큼), 기계, 문, 도착. 브라우저가 막으면 처음 누를 때부터 난다 */
class Snd {
  constructor() {
    this.on = new URLSearchParams(location.search).get('sound') !== '0'; try { if (JSON.parse(localStorage.getItem('dusk.sound') || '{}').mute) this.on = false; } catch (e) { /* 저장소 없음 */ }
    const C = window.AudioContext || window.webkitAudioContext; if (!C || !this.on) { this.on = false; return; }
    const c = this.c = new C(), g = this.out = c.createGain(); g.gain.value = 0.9; g.connect(c.destination); c.resume().catch(() => {}); this.go = () => c.resume(); for (const n of ['pointerdown', 'keydown', 'touchend']) addEventListener(n, this.go, true);
    const n = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = n;
    this.rf = c.createBiquadFilter(); this.rf.type = 'lowpass'; this.rf.frequency.value = 5200; this.rg = c.createGain(); this.rg.gain.value = 0; this.rf.connect(this.rg).connect(g);
    fetch(new URL('rain_street.mp3', SND)).then(r => r.arrayBuffer()).then(b => c.decodeAudioData(b)).then(b => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = 0.3; s.connect(this.rf); s.start(0, 0.3 + Math.random() * 5); }).catch(() => {});
    // 기계: 낮은 모터 소리 + 레일을 타는 바람 섞인 소리
    this.mg = c.createGain(); this.mg.gain.value = 0; this.mg.connect(g); this.osc = [[59, 0.30, 'triangle'], [118, 0.12, 'sine'], [177, 0.045, 'sine'], [412, 0.012, 'sine']].map(([f, v, t]) => { const o = c.createOscillator(), q = c.createGain(); o.type = t; o.frequency.value = f; q.gain.value = v; o.connect(q).connect(this.mg); o.start(); return [o, f]; });
    const s = c.createBufferSource(), bf = c.createBiquadFilter(), bg = c.createGain(); s.buffer = n; s.loop = true; bf.type = 'bandpass'; bf.frequency.value = 260; bf.Q.value = 0.6; bg.gain.value = 0.16; s.connect(bf).connect(bg).connect(this.mg); s.start();
  }
  rain(k, tau = 0.8, at = 0) { if (!this.on) return; const t = this.c.currentTime + at; this.rg.gain.setTargetAtTime(0.03 + 0.55 * k, t, tau); this.rf.frequency.setTargetAtTime(260 + 6500 * k * k, t, tau); }
  motor(v, at = 0) { if (!this.on) return; const t = this.c.currentTime + at, k = v / 1000; this.mg.gain.setTargetAtTime(v ? 0.22 + 0.12 * k : 0, t, v ? 0.5 : 0.35); for (const [o, f] of this.osc) o.frequency.setTargetAtTime(f * (0.82 + 0.18 * k), t, 0.6); }
  hit(f, g, d, at = 0) { if (!this.on) return; const c = this.c, t = c.currentTime + at, o = c.createOscillator(), q = c.createGain(); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.6, t + d); q.gain.setValueAtTime(g, t); q.gain.exponentialRampToValueAtTime(0.0008, t + d); o.connect(q).connect(this.out); o.start(t); o.stop(t + d + 0.02); }
  door(ms, at = 0) { if (!this.on) return; const c = this.c, t = c.currentTime + at, T = ms / 1000, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true; f.type = 'bandpass'; f.frequency.setValueAtTime(320, t); f.frequency.linearRampToValueAtTime(640, t + T * 0.5); f.frequency.linearRampToValueAtTime(300, t + T); f.Q.value = 0.9; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.11, t + T * 0.18); g.gain.setValueAtTime(0.11, t + T * 0.7); g.gain.linearRampToValueAtTime(0, t + T); s.connect(f).connect(g).connect(this.out); s.start(t, Math.random()); s.stop(t + T + 0.05); this.hit(96, 0.32, 0.16, at + T - 0.06); this.hit(210, 0.08, 0.07, at + T - 0.06); }
  bell() { if (!this.on) return; const c = this.c, t = c.currentTime; for (const [f, g, d] of [[784, 0.16, 1.9], [1568, 0.045, 1.1], [2352, 0.014, 0.6]]) { const o = c.createOscillator(), q = c.createGain(); o.frequency.value = f; q.gain.setValueAtTime(0, t); q.gain.linearRampToValueAtTime(g, t + 0.006); q.gain.exponentialRampToValueAtTime(0.0006, t + d); o.connect(q).connect(this.out); o.start(t); o.stop(t + d + 0.05); } }
  end(sec) { if (!this.on) return; this.out.gain.setTargetAtTime(0, this.c.currentTime, sec / 3); setTimeout(() => { for (const n of ['pointerdown', 'keydown', 'touchend']) removeEventListener(n, this.go, true); this.c.close().catch(() => {}); }, sec * 1000 + 400); }
}

// ── 내려가기: 가속도 0.65m/초², 표로 만들어 브라우저에 통째로 맡긴다 ──
const ACC = 650;
/** 높이 h·빠르기 v에서 goal까지 vm으로: [초, 높이, 빠르기]의 표 */
function course(h, v, goal, vm) { const L = [[0, h, v]], dt = 0.04; let x = h - goal, u = v, t = 0; while (x > 0.6 && t < 200) { const stop = Math.sqrt(2 * ACC * x); u = Math.min(u < vm ? Math.min(vm, u + ACC * dt) : Math.max(vm, u - ACC * dt), Math.max(24, stop)); x -= u * dt; t += dt; L.push([t, goal + Math.max(0, x), u]); } L.push([t + 0.05, goal, 0]); return L; }

export async function run({ el, body, phone, begin }) {
  const st = document.createElement('style'); st.textContent = css; document.head.append(st); el.className = 'lf'; el.innerHTML = ''; el.setAttribute('role', 'progressbar'); el.setAttribute('aria-label', '불러오는 중'); body.classList.add('prestart');
  el.addEventListener('click', e => { e.stopImmediatePropagation(); hurry = true; }, true); let hurry = false;
  const t0 = performance.now(), names = Object.keys(R).filter(n => n !== 'bill' && n !== 'city'), I = Object.fromEntries((await Promise.all(names.map(load))).map((im, i) => [names[i], im])), S = new Snd(); for (const n of ['hfl', 'hcl', 'hl', 'hr', 'he', 'hd0', 'hd1', 'hbk']) new Image().src = new URL(n + '.webp', DIR).href; // 현관(../home.js)이 쓸 그림을 미리 받는다
  // 면마다 겹을 따로 두고 뒤에서 앞으로 쌓는다. 맞닿은 두 면이 한 덩이(preserve-3d)에 있으면 크롬이 서로 자르다가 한쪽을 잃어버린다(천장, 옆벽의 끝). 겹마다 같은 눈·걸음을 건다
  const LAY = {}; for (const n of ['city', 'cor', 'fr', 'L0', 'strip', 'L1', 'door0', 'door1', 'front', 'ceil', 'left', 'bill', 'right']) { const cam = div('cam', el), turn = div('g', div('g eye', cam)), look = div('g look', turn), dolly = div('g', look); LAY[n] = { cam, turn, look, dolly, g: div('g', dolly) }; } const all = Object.values(LAY), shafts = ['city', 'cor', 'fr', 'L0', 'strip', 'L1'].map(n => LAY[n].g), CAR = ['door0', 'door1', 'front', 'ceil', 'left', 'bill', 'right'], cars = CAR.map(n => LAY[n].g), blk = div('blk', el);
  // 카 안
  const C = {}; for (const n of CAR) if (n !== 'bill') C[n] = put(LAY[n].g, n, I[n]);
  const face = div('', C.front); face.style.cssText = `left:0;top:0;width:0;height:0;transform-origin:0 0;transform:scale(${1 / PX})`; /* 앞면 그림의 화소로 적은 자리들 */ const N = [], nm = (cls, x, y, t) => { const d = div(cls, face); d.style.left = x + 'px'; d.style.top = y + 'px'; if (t) d.textContent = t; return d; }; for (let i = 0; i < TOP; i++) N.push(nm('n', 348 + 78.7 * i, 98, String(i + 1))); const dn = nm('dn', 945, 98); nm('one', 1081, 1060, '1');
  // 왼쪽 게시판의 큰 종이: 조작 방법(2026-12-29, 예오스: 플레이 방법을 고친다. 전에는 문 아래쪽의 작은 종이 넉 줄이었다). 타고 있는 동안 고개가 이쪽으로 조금 돈다
  { const key = t => `<kbd>${t}</kbd>`, mouse = '<svg viewBox="0 0 24 24"><rect x="6.5" y="2.5" width="11" height="19" rx="5.5"/><path d="M12 6v4"/></svg>', joy = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.6"/></svg>', drag = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="2.4"/><path d="M3 12h5M16 12h5M6 9L3 12l3 3M18 9l3 3-3 3"/></svg>';
    const L = phone ? [[joy, '왼쪽 아래를 밀면 직접 걷기'], [drag, '화면을 끌면 둘러보기'], [svg('walk'), '다시 알아서 걷기'], [svg('bike'), '자전거'], [svg('car'), '지나가는 차 타기'], [svg('home'), '택시 타고 집으로'], [svg('camera'), '필름, 렌즈 바꾸기']] : [['WASD'.split('').map(key).join(''), '직접 걷기'], [key('SHIFT'), '뛰기'], [mouse, '둘러보기'], [key('G'), '다시 알아서 걷기'], [key('F'), '사진 찍기'], [key('B'), '자전거'], [key('C'), '지나가는 차 타기'], [key('R'), '택시 타고 집으로'], [key('ESC'), '필름, 렌즈 바꾸기']];
    const bz = Math.min(1, 1.5 / PX), n = div(phone ? 'bill ph' : 'bill', div('', LAY.bill.g)); n.parentNode.style.cssText = `left:0;top:0;width:0;height:0;transform:translate3d(-513px,${-(1439 - EZ)}px,${-(624 - EY)}px) rotateY(90deg) scale(${1 / 3 / bz})`; n.style.cssText = `left:-510px;top:-720px;zoom:${bz}`; /* 종이도 폰에서는 작게 짜서 늘인다 */ n.innerHTML = `<i></i><i></i><h2>조작 방법</h2><p class="say">가만히 두면<br>알아서 걷습니다.</p><dl>${L.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`; }
  // 층마다: 복도, 문틀, 승강장 문의 뒷면. 1층의 문밖은 거리 화면이다
  const F = []; for (let f = TOP; f >= 1; f--) { const o = { f, a: [] }, q = (l, n) => { const d = put(LAY[l].g, n, I[n], f); o.a.push(d); return d; }; if (f > 1) o.cor = q('cor', 'corw'); else q('fr', 'fr1'); q('strip', 'strip'); o.L = [q('L0', 'L0'), q('L1', 'L1')]; F[f] = o; }
  // 층마다 그 높이의 도시. 하나씩만 보인다(다른 층 것은 같은 자리에 겹친다)
  const CT = []; bag(new URL(`../../homes/${window.__lift?.id || 'h4-4'}-b.bin`, import.meta.url)).then(B => { for (let f = TOP; f > 1; f--) image(B[`l${f}.webp`]).then(im => { CT[f] = put(LAY.city.g, 'city', im, f); CT[f].style.opacity = f === near ? 1 : 0; cityOn?.(); }); }).catch(() => {}); let near = TOP, cityOn = null;
  // 문이 열리는 층(7층, 가다가 서는 층)에만 복도 전체와 문틀을 세운다. 층마다 다 세우면 그림이 차지하는 메모리가 180MB라 크롬이 옆벽의 일부를 안 그렸다
  const full = f => { if (f > 1 && !F[f].full) F[f].full = [put(LAY.cor.g, 'cor', I.cor, f), put(LAY.fr.g, 'fr7', I.fr7, f)]; }, bare = f => { for (const d of F[f].full || []) d.remove(); F[f].full = null; }; full(TOP);
  // 문: 두 짝이 왼쪽으로. 안쪽 짝은 80cm, 바깥 짝은 40cm
  let open = 0; const EASE = 'cubic-bezier(.42, .04, .38, 1)', leaf = (f, a, b, ms, delay = 0) => { for (const [d, k] of [[C.door0, -400], [C.door1, -800], [F[f].L[0], -400], [F[f].L[1], -800]]) slide(d, k * a, k * b, ms, EASE, delay); open = b; };
  const WET = window.__lift?.dry ? 0 : 1; // 방에서 마른 날을 골랐으면 내려가는 동안 비가 멎는다(2026-12-29)
  const door = async (f, b, ms) => { S.door(ms); S.rain(b * WET, ms / 2600); leaf(f, open, b, ms); await wait(ms); };
  // 둘러보기(눈만 조금)
  const turn = e => { if (e.pointerType === 'touch') return; const q = `rotateX(${((0.5 - e.clientY / innerHeight) * 5).toFixed(2)}deg) rotateY(${((e.clientX / innerWidth - 0.5) * 7).toFixed(2)}deg)`; for (const l of all) l.look.style.transform = q; }; addEventListener('pointermove', turn);

  // ── 언제 다 되나 ── 지난번에 걸린 시간(처음이면 CPU의 줄 수로)에서 시작해, 구획이 하나씩 될 때마다 고친다. 첫 구획이 다 되면 거의 끝난 것이다(예오스 컴: 첫 구획 8.2~15.4초, 다 됨 12.1~19.5초)
  let ready = false, last = 0; try { last = +localStorage.getItem('dusk.boot') || 0; } catch (e) { /* 저장소 없음 */ }
  const sec = () => performance.now() / 1000, cpu = navigator.hardwareConcurrency || 4, L0 = last ? clamp(last / 1000, 6, 90) : 0, rest0 = cpu >= 16 ? 0.35 : cpu >= 8 ? 0.7 : 1.6 /* 첫 구획 뒤에 남는 몫: 줄이 적으면 구획을 차례로 짓는다 */; let est = L0 || (cpu >= 16 ? 18 : cpu >= 8 ? 28 : 45);
  const plot = (n, m) => { est = Math.max(sec() * (1 + (rest0 * (m - n)) / m) + 0.6, n < m ? L0 * 0.85 : 0); }, early = window.__startLog || []; window.__startStage = () => {}; window.__startPlot = plot; for (const [a, b] of early) if (b) plot(a, b);
  const poll = setInterval(() => { if (!window.__dusk) return; clearInterval(poll); ready = true; try { localStorage.setItem('dusk.boot', String(Math.round(performance.now()))); } catch (e) { /* 저장소 없음 */ } }, 120);
  const left = () => (ready ? 0 : Math.max(0.8, Math.max(est, sec() * 1.06) - sec())); // 남은 초

  // ── 자리 ──
  let h = (TOP - 1) * FH, plan = null, at0 = 0, an = [], la = []; const rest = y => { for (const g of shafts) g.style.transform = `translateY(${y}px)`; }, moving = on => { for (const g of cars) g.classList.toggle('mv', on); };
  const now = () => { if (!plan) return [h, 0]; const t = (performance.now() - at0) / 1000; if (t < 0) return [plan[0][1], 0]; let i = 1; while (i < plan.length && plan[i][0] < t) i++; if (i >= plan.length) return [plan[plan.length - 1][1], 0]; const a = plan[i - 1], b = plan[i], k = (t - a[0]) / (b[0] - a[0]); return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; };
  const show = first => { const [y] = now(), f = clamp(Math.round(y / FH) + 1, 1, TOP); near = f; N.forEach((d, i) => d.classList.toggle('on', i + 1 === f)); CT.forEach((d, i) => { d.style.opacity = i === f ? 1 : 0; }); for (let k = 1; k <= TOP; k++) { const z = (k - 1) * FH, on = z < y + 2700 && z > y - (first ? 7600 : 4600) ? '' : 'none'; if (F[k].full && z > y + 2700) bare(k); if (F[k].on !== on) { F[k].on = on; for (const d of F[k].a) d.style.display = on; } } if (y < 1500) F[2].cor.style.display = 'none'; /* 2층 복도 그림의 아래쪽이 1층 현관을 가린다 */ el.setAttribute('aria-valuenow', Math.round((1 - y / ((TOP - 1) * FH)) * 100)); return f; };
  const go = (goal, vm, delay = 0) => { const [y, v] = now(); plan = course(y, v, goal, vm); at0 = performance.now() + delay; const T = plan[plan.length - 1][0], K = [], FL = [], n = Math.max(2, Math.ceil(T / 0.12)); let j = 0; for (let i = 0; i <= n; i++) { const t = (T * i) / n; while (j < plan.length - 2 && plan[j + 1][0] < t) j++; const a = plan[j], b = plan[j + 1], k = clamp((t - a[0]) / (b[0] - a[0] || 1), 0, 1); const q = a[1] + (b[1] - a[1]) * k; K.push({ transform: `translateY(${q.toFixed(2)}px)`, offset: i / n }); FL.push(clamp(Math.round(q / FH) + 1, 1, TOP)); } for (const q of an) q.cancel(); rest(goal); an = shafts.map(g => g.animate(K, { duration: T * 1000, delay, fill: 'backwards' }));
    for (const q of la) q.cancel(); const lit = (d, i) => { const L = []; let p = -1; FL.forEach((f, j) => { const o = f === i + 1 ? 1 : 0; if (o !== p) { L.push({ opacity: o, offset: j / n, easing: 'steps(1, end)' }); p = o; } }); L.push({ opacity: p, offset: 1 }); return d.animate(L, { duration: T * 1000, delay, fill: 'both' }); }; const lt = performance.now(); la = N.map(lit); CT.forEach((d, f) => la.push(lit(d, f - 1))); cityOn = () => { const k = performance.now() - lt; CT.forEach((d, f) => { if (!d.an) { const a = (d.an = lit(d, f - 1)); a.currentTime = k; la.push(a); } }); }; CT.forEach(d => { d.an = 1; }); return T; }; // 층 숫자의 불도 미리 맡긴다
  rest(h); show(true);
  // 고개: 문이 닫히면 게시판 쪽으로. 폰은 화면이 좁아서 종이 앞으로 다가가 읽고 다시 문을 본다. 옆벽은 눈 앞 17cm부터 있어서(R.left) 화면 끝이 거기를 넘지 않을 만큼만 돈다
  const half = (Math.atan(0.839 * innerWidth / innerHeight) * 180) / Math.PI, side = phone && half < 35 ? 50 : clamp(Math.max(12, 62 - half), 0, Math.max(0, 67.5 - half)), lean = side === 50 ? 'translate3d(205px, 0px, 225px)' : 'translate3d(0px, 0px, 0px)', FRONT = 'rotateY(0deg) translate3d(0px, 0px, 0px)', BOARD = `rotateY(${-side}deg) ${lean}`;
  const head = (a, b, ms, delay = 0) => { for (const l of all) { l.turn.style.transform = b; l.turn.animate([{ transform: a }, { transform: b }], { duration: ms, delay, easing: 'cubic-bezier(.45, .05, .3, 1)', fill: 'backwards' }); } }; let facing = 0;

  // ── 거리 화면의 눈 ── 도시가 다 되면 우리 집 1층 승강장 앞에 세우고(home.js enter), 카의 높이와 고개를 그대로 따라 하게 한다. 문의 창으로 현관이 제자리에 보인다
  const eyes = () => { const q = new DOMMatrix(getComputedStyle(all[0].turn).transform).multiply(new DOMMatrix(getComputedStyle(all[0].look).transform)), n = Math.hypot(q.m13, q.m23, q.m33) || 1; return [Math.atan2(-q.m13, q.m33), Math.asin(clamp(q.m23 / n, -1, 1)), now()[0] / 1000]; };
  let H = null; const meet = () => { if (H || !window.__dusk?.home?.h) return; H = window.__dusk.home.enter(80); H.rig = eyes; };

  // ── 순서 ──
  const film = (d, a, b, ms) => { d.style.opacity = b; return d.animate([{ opacity: a }, { opacity: b }], { duration: ms, easing: 'ease' }); };
  // 처음 몇 초는 도시의 코드를 읽느라 자바스크립트가 잇달아 막힌다(예오스 컴에서 4초쯤). 그래서 문이 닫히고 내려가기 시작하는 것까지 한꺼번에 맡겨 둔다
  const HOLD = 900, CLOSE = 2500, REST = 300; let stops = 0, goal = 0, vm = 1000; film(blk, 1, 0, 420); S.rain(1, 0.05); leaf(TOP, 1, 0, CLOSE, HOLD); S.door(CLOSE, HOLD / 1000); S.rain(0, 0.9, (HOLD + 700) / 1000);
  { const D = HOLD + CLOSE + REST; go(goal, vm, D); S.hit(130, 0.16, 0.12, D / 1000); S.motor(vm, D / 1000); } setTimeout(() => { moving(true); dn.classList.add('on'); }, HOLD + CLOSE + REST); head(FRONT, BOARD, 1700, HOLD + CLOSE - 500); facing = 1; const front = ms => { if (facing) { facing = 0; head(BOARD, FRONT, ms); } }; if (side === 50) setTimeout(() => front(1500), HOLD + CLOSE + 9000);
  for (;;) {
    await wait(140); if (performance.now() < at0) continue; const f = show(), [y, v] = now(), rem = left();
    if (ready) meet(); if (goal === 0 && ready && y < 4200) front(1500); if (H && y < 2000) el.style.background = 'none';
    if (y <= goal + 0.5) {
      moving(false); S.motor(0); S.hit(110, 0.14, 0.14); if (goal === 0) break;
      stops++; await wait(420); await door(f, 1, 1900); await wait(1500); await door(f, 0, 2300); await wait(260); goal = 0; S.hit(130, 0.16, 0.12); S.motor(vm); moving(true); go(goal, vm); continue;
    }
    // 빠르기: 1층에 닿을 때쯤 다 되게(분당 45~90m). 다 되면 90m, 누르면 더 빨리. 45m로도 한참 이르면 가까운 층에 한 번 선다(누가 눌러 놓고 계단으로 갔다)
    const want = hurry && ready ? 3400 : ready ? 1500 : clamp((y - goal) / Math.max(0.6, rem - 0.8), 750, 1500);
    if (goal === 0 && !ready && stops < 5 && rem > y / 750 + 6) { const k = Math.floor((y - (v * v) / (2 * ACC) - 700) / FH); if (k >= 1) { goal = k * FH; full(k + 1); vm = Math.max(750, Math.min(vm, 1000)); go(goal, vm); S.motor(vm); continue; } }
    if (goal === 0 && Math.abs(want - vm) > 0.07 * vm) { vm += clamp(want - vm, -160, hurry ? 900 : 160); go(goal, vm); S.motor(vm); }
  }
  dn.classList.remove('on'); show(); while (!ready) await wait(100); front(900);
  // ── 1층: 문이 열리고 걸어 나간다 ──
  meet(); const D = window.__dusk; S.bell(); el.style.background = 'none'; await wait(380); S.rain(0.34 * WET, 1.4); D.sound?.start?.(); S.door(2100); leaf(1, 0, 1, 2100); for (const l of all) l.look.style.transform = ''; removeEventListener('pointermove', turn); await wait(1050);
  if (H) { // 걷는 것은 거리 화면이 한다(진짜 걸음). 엘리베이터는 그만큼 뒤로 물러난다
    H.go(); let cut = 0; await new Promise(done => { const f = () => { const q = H.gone, e = D.camera.position.y - H.T; if (!cut) for (const l of all) l.dolly.style.transform = `translate3d(0px, ${((e - EZ / 1000) * 1000).toFixed(1)}px, ${q.toFixed(1)}px)`; if (!cut && q > 1330) { cut = 1; H.rig = null; for (const n of ['L0', 'strip', 'L1', 'cor', ...CAR]) LAY[n].cam.style.display = 'none'; } if (q > 1450 || !H.mode) { LAY.fr.cam.style.display = 'none'; done(); } else requestAnimationFrame(f); }; f(); });
  } else { film(blk, 0, 1, 500); await wait(520); }
  el.style.display = 'none'; for (const l of all) l.cam.remove(); blk.remove(); setTimeout(() => S.end(2.2), H ? 2600 : 0); // 도시의 빗소리(sound.js)로 넘어간다
  await begin?.(D, H);
}
