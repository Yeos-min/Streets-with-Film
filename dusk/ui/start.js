// 「UI」 처음 화면(2026-12-15, 예오스가 정한 것: 기획 md 15장 「처음 화면」, 시안 「처음 화면 B 다시」).
// - 이름은 넣지 않는다(아직 없다). 오른쪽 아래 구석에 사진 날짜 각인 같은 주황 글자: 소개 한 줄(「필름 한 롤, 낯선 거리」, 예오스), 조작법, 세그먼트 LOAD 숫자.
// - 불러오는 동안은 장면이 아직 없다: 까만 바탕 + 옅은 필름 입자 + 주황 보케(몽글몽글한 원이 떠다니며 크기·밝기가 바뀐다).
//   보케는 진행률만큼 하나씩 늘어난다(한두 개에서 시작, 과하지 않게: PC 9개·폰 6개까지, 예오스).
// - 다 불러오면 장면이 노출되듯 밝아지고 옅은 보케 몇 개만 남는다. 숫자 자리에 START. 그때부터 누르면 시작(그 전에는 눌러도 안 된다).
// - 진행률은 어림이다(정확한 %가 아니다). main.js가 돌기 전까지는 받은 파일 수로 50%까지, 그 뒤는 main.js가 거리를 만들며 알리는 단계(window.__startStage)로.
//   거리를 만드는 동안은 화면이 잠깐씩 멈출 수 있다(숫자도 그 사이 안 바뀐다). 다 되면 START.
// - 시작 전에는 걷는 중 UI(아이콘·한 줄·카메라 판·필름 띠·릴·조이스틱)를 숨긴다(body.prestart).
// - main.js보다 먼저 뜨도록 dusk.html에서 따로 부른다. 다른 파일을 가져오지 않는다(three 등을 기다리지 않게).
// 크기·여백·보케 색과 움직임·입자 세기·밝아지는 시간은 Claude가 정했다(시안 수치 그대로, 보케 수만 줄임).
const IMP = '#ff7d24', GLOW = 'text-shadow: 0 0 6px rgba(255, 110, 30, 0.75), 0 0 1px rgba(255, 170, 90, 0.9)';
const COL = [[255, 120, 40], [255, 150, 70], [255, 92, 30], [255, 190, 120], [230, 70, 30]];
const base = new URL('../', import.meta.url); // dusk/

const el = document.getElementById('start'), body = document.body, phone = body.classList.contains('touch');
// 「엘리베이터」(2026-12-29, ui/lift.js) 방(entrance3.html)에서 나온 사람은 처음 화면 대신 엘리베이터를 타고 내려온다. 방이 떠나면서 한 번만 적어 둔 표시를 읽고 지운다(새로고침하면 처음 화면). ?lift는 확인용
const LIFT = (() => { let v = null; try { v = sessionStorage.getItem('dusk.lift'); sessionStorage.removeItem('dusk.lift'); window.__lift = JSON.parse(v); /* { seed, home }: 방에서 창밖으로 보던 집(player/trip.js) */ } catch (e) { /* 저장소 없음 */ } return !!v || new URLSearchParams(location.search).has('lift'); })();
const PRE = 'body.X #hud, body.X #icons, body.X #lcd, body.X #lcdDrop, body.X #strip, body.X #mix, body.X #reel, body.X #stick, body.X #fsBtn, body.X .lp, body.X #uiShow, body.X #afPt';
if (LIFT) {
  const log = window.__startLog = []; window.__startStage = at => log.push([at]); window.__startPlot = (n, m) => log.push([n, m]); body.classList.add('prestart');
  const st = document.createElement('style'); st.textContent = `${PRE.replaceAll('X', 'prestart')} { display: none !important; } ${PRE.replaceAll('X', 'glide')} { display: none !important; }`; document.head.append(st);
  // 걸어 나온 뒤: 알아서 걷고, 카메라 판은 마우스를 잠그거나(화면을 누름) Esc를 누를 때까지 안 보인다. 그동안은 잠그지 않아도 마우스로 둘러본다(main.js)
  const begin = async (D, H) => { if (!phone) body.classList.add('glide'); if (H?.mode) await new Promise(r => { H.onDone = r; }); body.classList.remove('prestart'); D.autowalk?.set(true); if (phone) return; const off = () => { body.classList.remove('glide'); document.removeEventListener('pointerlockchange', off); removeEventListener('keydown', esc, true); }, esc = e => { if (e.code === 'Escape') { off(); document.dispatchEvent(new Event('pointerlockchange')); } }; document.addEventListener('pointerlockchange', off); addEventListener('keydown', esc, true); };
  window.__startFail = m => { const t = document.createElement('div'); t.style.cssText = 'position:absolute;left:0;right:0;bottom:12vh;text-align:center;color:#ffd24e;font:14px/1.6 "Malgun Gothic",sans-serif'; t.textContent = String(m); el.append(t); }; if (window.__duskFail) window.__startFail(window.__duskFail);
  import('./lift.js').then(m => m.run({ el, body, phone, begin })).catch(e => { console.warn('[엘리베이터] ' + e.message); el.className = ''; el.style.cssText = ''; classic(); });
} else classic();
function classic() {
const MAX = phone ? 6 : 9, KEEP = 3; // 보케 최대 수, 다 불러온 뒤 남기는 수
const seg = (v, f, size) => `<span class="sg" style="font-family: ${f === 7 ? 'DSEG7' : 'DSEG14'}; font-size: ${size}px"><b>${f === 14 ? v.replace(/S/g, '<span style="font-family: DSEG7">5</span>') : v}</b></span>`; // 14칸 글꼴의 S는 사선이 끼어 이상해 보인다: S만 7칸 글꼴의 5 모양으로(2026-12-15 23:18 예오스) // 꺼진 세그먼트(88)는 그리지 않는다: 날짜 각인에는 없고 글자가 깨져 보였다(2026-12-15 23:05 예오스)
const svg = (inner, s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
const I_JOY = '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.5"/>';
const I_DRAG = '<circle cx="12" cy="12" r="2.2"/><path d="M3.5 12h5M15.5 12h5M6 9.5L3.5 12 6 14.5M18 9.5l2.5 2.5-2.5 2.5"/>';
const I_CAM = '<path d="M4 8h3l2-2.5h6L17 8h3v11H4z"/><circle cx="12" cy="13.5" r="3.5"/>'; // ui/icons.js의 camera와 같다

const css = document.createElement('style');
css.textContent = `
@font-face { font-family: 'DSEG7'; src: url(${new URL('fonts/DSEG7Classic-Bold.woff2', base).href}) format('woff2'); }
@font-face { font-family: 'DSEG14'; src: url(${new URL('fonts/DSEG14Classic-Bold.woff2', base).href}) format('woff2'); }
#start { position: fixed; inset: 0; z-index: 10; display: block; background: #050404; cursor: default; overflow: hidden; transition: background-color 1.6s ease; user-select: none; -webkit-user-select: none; }
#start.ready { background: rgba(6, 9, 20, 0.38); cursor: pointer; }
#start .bks { position: absolute; inset: 0; pointer-events: none; }
#start .bk { position: absolute; border-radius: 50%; mix-blend-mode: screen; opacity: 0; transition: opacity 1.4s ease; animation: var(--k) var(--d) ease-in-out var(--dl) infinite alternate; }
#start .bk.on { opacity: 1; } #start .bk.dim { opacity: 0.45; }
@keyframes stbk1 { 0% { transform: translate(0, 0) scale(1); filter: var(--b) brightness(0.85); } 50% { transform: translate(14px, -18px) scale(1.12); filter: var(--b) brightness(1.15); } 100% { transform: translate(-8px, 10px) scale(0.9); filter: var(--b) brightness(0.75); } }
@keyframes stbk2 { 0% { transform: translate(0, 0) scale(0.92); filter: var(--b) brightness(0.75); } 50% { transform: translate(-16px, 12px) scale(1.08); filter: var(--b) brightness(1.1); } 100% { transform: translate(10px, 20px) scale(1); filter: var(--b) brightness(0.9); } }
@keyframes stbk3 { 0% { transform: translate(0, 0) scale(1.05); filter: var(--b) brightness(1.1); } 50% { transform: translate(10px, 16px) scale(0.88); filter: var(--b) brightness(0.8); } 100% { transform: translate(-12px, -10px) scale(1.1); filter: var(--b) brightness(1.05); } }
@media (prefers-reduced-motion: reduce) { #start .bk { animation: none; } }
#start .gr { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0.09; mix-blend-mode: screen; pointer-events: none; transition: opacity 1.6s ease; } #start.ready .gr { opacity: 0.05; }
#start .imp { position: absolute; right: calc(56px + env(safe-area-inset-right)); bottom: calc(52px + env(safe-area-inset-bottom)); display: flex; flex-direction: column; align-items: flex-end; gap: 14px; color: ${IMP}; font-family: 'Pretendard', 'Malgun Gothic', system-ui, sans-serif; filter: blur(0.3px); text-align: right; }
#start .imp p { margin: 0; font-size: 16px; letter-spacing: 0.08em; ${GLOW}; }
#start .keys { display: flex; gap: 22px; } #start .keys > span { display: inline-flex; align-items: baseline; gap: 6px; } #start .kt { font-size: 12px; ${GLOW}; }
#start .rows { display: flex; flex-direction: column; gap: 10px; align-items: flex-end; } #start .rows div { display: flex; align-items: center; gap: 10px; font-size: 13px; ${GLOW}; } #start .rows svg { filter: drop-shadow(0 0 4px rgba(255, 110, 30, 0.6)); }
#start .ld { display: flex; align-items: baseline; gap: 14px; margin-top: 6px; }
#start .err { max-width: 70vw; font-size: 12px; ${GLOW}; }
#start .sg { position: relative; display: inline-block; line-height: 1; } #start .sg i { position: absolute; right: 0; top: 0; font-style: normal; color: rgba(255, 125, 36, 0.1); text-shadow: none; } #start .sg b { position: relative; font-weight: normal; ${GLOW}; }
#start.ready .ld { animation: stblink 1.2s steps(1) infinite; } @keyframes stblink { 50% { opacity: 0.25; } }
body.touch #start .imp { right: calc(22px + env(safe-area-inset-right)); bottom: calc(34px + env(safe-area-inset-bottom)); }
body.touch #start .imp p { font-size: 15px; }
${PRE.replaceAll('X', 'prestart')} { display: none !important; }`;
document.head.append(css);
body.classList.add('prestart');

// 각인 글자
const PC_KEYS = [['WASD', '걷기'], ['MOUSE', '둘러보기'], ['SHIFT', '뛰기'], ['ESC', '카메라 들기']];
const PH_ROWS = [[I_JOY, '왼쪽 아래를 밀어서 걷기'], [I_DRAG, '화면을 끌어서 둘러보기'], [I_CAM, '카메라 들기']];
const how = phone ? `<div class="rows">${PH_ROWS.map(([i, t]) => `<div><span>${t}</span>${svg(i)}</div>`).join('')}</div>`
  : `<div class="keys">${PC_KEYS.map(([k, t]) => `<span>${seg(k, 14, 13)}<span class="kt">${t}</span></span>`).join('')}</div>`;
el.setAttribute('aria-label', '필름 한 롤, 낯선 거리');
el.innerHTML = `<div class="bks" aria-hidden="true"></div>
<svg class="gr" aria-hidden="true"><filter id="stGrain"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><rect width="100%" height="100%" filter="url(#stGrain)"/></svg>
<div class="imp"><p>필름 한 롤, 낯선 거리</p>${how}<div class="ld" role="progressbar" aria-label="불러오는 중" aria-valuemin="0" aria-valuemax="100"></div></div>`;
const ld = el.querySelector('.ld'), bks = el.querySelector('.bks'), big = phone ? 46 : 58, small = phone ? 18 : 22;

// 보케: 화면 왼쪽에 몰린 원. 자리·크기·색·움직임은 무작위(열 때마다 다르다)
const W = innerWidth, H = innerHeight, sz = phone ? [40, 170] : [50, 230], spread = phone ? 0.75 : 0.55;
const disc = ([r, g, b], a) => `radial-gradient(circle, rgba(${r},${g},${b},${(a * 0.55).toFixed(2)}) 0, rgba(${r},${g},${b},${(a * 0.42).toFixed(2)}) 52%, rgba(${Math.min(255, r + 20)},${Math.min(255, g + 40)},${Math.min(255, b + 40)},${(a * 0.75).toFixed(2)}) 66%, rgba(${r},${g},${b},0) 72%)`;
const rnd = (a, b) => a + Math.random() * (b - a);
const bk = [...Array(MAX)].map(() => {
  const d = document.createElement('div'), s = Math.round(rnd(...sz));
  d.className = 'bk';
  d.style.cssText = `left: ${Math.round(Math.random() ** 1.6 * W * spread - s / 3)}px; top: ${Math.round(rnd(-s / 3, H - s / 2))}px; width: ${s}px; height: ${s}px; background: ${disc(COL[Math.floor(Math.random() * COL.length)], rnd(0.45, 1))}; --b: blur(${[1, 2, 3, 5, 7][Math.floor(Math.random() * 5)]}px); --k: stbk${1 + Math.floor(Math.random() * 3)}; --d: ${rnd(5.5, 11).toFixed(1)}s; --dl: ${(-rnd(0, 8)).toFixed(1)}s`;
  bks.append(d); return d;
});

// 진행률: 받은 파일마다 남은 만큼의 조금씩(받는 게 멈추면 숫자도 멈춘다). 다 되면 START
let p = 0, cap = 0.5, ready = false, failed = false, shown = -1; // cap: 지금 단계에서 숫자가 갈 수 있는 끝
function draw() {
  if (failed) return;
  if (ready) { ld.innerHTML = seg('START', 14, phone ? 28 : 34); ld.removeAttribute('aria-valuenow'); return; }
  const n = Math.min(99, Math.round(p * 100)); if (n === shown) return; shown = n;
  ld.innerHTML = seg('LOAD', 14, small) + seg(String(n).padStart(2, ' '), 7, big); ld.setAttribute('aria-valuenow', n);
  const on = 1 + Math.round(p * (MAX - 1)); bk.forEach((d, i) => d.classList.toggle('on', i < on));
}
const bump = k => { p += (cap - p) * k; draw(); };
window.__startStage = (at, next) => { p = Math.max(p, at); cap = Math.max(cap, next); draw(); }; // main.js가 부른다
try { new PerformanceObserver(l => { for (const _ of l.getEntries()) bump(0.045); }).observe({ type: 'resource', buffered: true }); } catch (e) { /* 못 쓰는 브라우저: 시간으로만 */ }
const slow = setInterval(() => bump(0.004), 250); // 받는 게 없어도 아주 조금은 움직인다(멈춘 것처럼 안 보이게)
draw();
const wait = setInterval(() => {
  if (!window.__dusk) return;
  clearInterval(wait); clearInterval(slow); ready = true;
  el.classList.add('ready'); el.setAttribute('role', 'button'); el.tabIndex = 0;
  bk.forEach((d, i) => { d.classList.toggle('on', false); d.classList.toggle('dim', i < KEEP); });
  draw();
}, 100);
// 다 되기 전에는 눌러도 시작하지 않는다(main.js의 시작은 그대로 두고 앞에서 막는다). 시작하면 걷는 중 UI를 보인다
el.addEventListener('click', e => { if (!ready) { e.stopImmediatePropagation(); return; } body.classList.remove('prestart'); }, true);
el.addEventListener('keydown', e => { if (ready && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); el.click(); } });
// 열지 못했을 때(dusk.html이 잡은 오류): 숫자 자리에 ERR, 그 밑에 까닭
function fail(m) { if (window.__dusk || failed) return; failed = true; clearInterval(slow); ld.innerHTML = seg('ERR', 14, big * 0.7); const t = document.createElement('div'); t.className = 'err'; t.textContent = String(m); ld.after(t); }
window.__startFail = fail; if (window.__duskFail) fail(window.__duskFail);
}
