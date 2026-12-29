// 필름 고르기(예오스 요청): 화면에서 바로 고른다. 목록은 luts/list.json(만들기: node prototype/tools/lut_list.js).
// - 마우스가 풀려 있을 때(시작 화면, Esc) 오른쪽에 목록과 세기가 보인다. 누르면 바로 바뀐다.
// - 걷는 중에는 Q 앞 필름, E 다음 필름, X 원래 색과 번갈아 보기. 이름이 잠깐 뜬다.
// - 고른 것은 주소(?lut=, ?lutmix=)에 남아서 새로고침해도 그대로다.
// 모양과 키는 Claude가 정했다(예오스 결정 아님). 시험용이라 작품의 UI가 아니다.
// 「UI」 3단계(2026-12-15): strip을 넘기면(PC) 오른쪽 목록 대신 화면 아래 필름 띠(ui/filmstrip.js)를 쓴다. 키·주소·미리 받기는 그대로. 폰은 예전 목록.
const HIDE = /^(identity|test_[a-z])$/; // 시험 파일은 목록에서 뺀다(?lut=로는 열린다)
const label = n => (n ? n.replace(/-SRGB$/i, '').replace(/-/g, ' ') : '원래 색');

/** preload(name): 「필름 빨리 바꾸기」 그 필름을 미리 받아 둔다(없어도 된다) */
export async function lutPicker({ set, base, q, preload = null, strip = null }) {
  let names;
  try { const r = await fetch(new URL('luts/list.json', base), { cache: 'no-store' }); if (!r.ok) throw 0; names = (await r.json()).map(n => n.replace(/\.cube$/i, '')); } catch (e) { console.warn('[LUT] luts/list.json을 못 읽어서 필름 목록을 만들지 않는다.'); return; }
  const list = [null, ...names.filter(n => !HIDE.test(n))];
  let cur = q.get('lut') ? q.get('lut').replace(/\.cube$/i, '') : null, mix = q.has('lutmix') ? Math.max(0, Math.min(1, +q.get('lutmix') || 0)) : 1, last = cur, raw = false;

  let ui = null, btns = [], ul, rng, pct, box;
  const toast = document.createElement('div'); toast.id = 'filmName'; toast.setAttribute('role', 'status'); document.body.append(toast);
  if (!strip) {
  const css = document.createElement('style');
  css.textContent = `
#film { position: fixed; right: 14px; top: 14px; bottom: 14px; width: 190px; z-index: 12; display: flex; flex-direction: column; color: #fff; font-size: 13px; background: rgba(16, 24, 48, .78); border-radius: 10px; overflow: hidden; }
#film[hidden] { display: none; }
#film header { padding: 10px 12px 8px; line-height: 1.6; } #film b { font-weight: 600; } #film small { opacity: .75; font-size: 11px; }
#film label { display: block; margin-top: 4px; }
#film input { width: 100%; margin: 4px 0 0; accent-color: #ffb877; }
#film ul { list-style: none; margin: 0; padding: 0 6px 8px; overflow: auto; flex: 1; }
#film button { width: 100%; text-align: left; padding: 6px 8px; border: 0; border-radius: 6px; background: none; color: inherit; font: inherit; cursor: pointer; }
#film button:hover { background: rgba(255, 255, 255, .12); } #film button:focus-visible { outline: 2px solid #ffb877; } #film button[aria-pressed=true] { background: #ffb877; color: #1a1f33; font-weight: 600; }
#filmName { position: fixed; left: 50%; bottom: 36px; transform: translateX(-50%); z-index: 12; color: #fff; font-size: 15px; background: rgba(16, 24, 48, .7); padding: 8px 16px; border-radius: 8px; opacity: 0; transition: opacity .25s; pointer-events: none; }`;
  document.head.append(css);
  box = document.createElement('div'); box.id = 'film';
  box.innerHTML = '<header><b>필름</b><br><small>걷는 중: Q · E 바꾸기<br>X 원래 색과 비교</small><label><small>세기 <span></span></small><input type="range" min="0" max="100" step="5"></label></header><ul></ul>';
  document.body.append(box);
  ul = box.querySelector('ul'); rng = box.querySelector('input'); pct = box.querySelector('span');
  btns = list.map(n => { const li = document.createElement('li'), b = document.createElement('button'); b.textContent = label(n); b.onclick = () => { pick(n); b.blur(); }; li.append(b); ul.append(li); return b; });
  }

  let tt = 0;
  function say(t) { toast.textContent = t; toast.style.opacity = 1; clearTimeout(tt); tt = setTimeout(() => { toast.style.opacity = 0; }, 1600); }
  function mark() { if (ui) return ui.mark(); btns.forEach((b, i) => b.setAttribute('aria-pressed', list[i] === cur)); pct.textContent = Math.round(mix * 100) + '%'; rng.value = mix * 100; }
  function keep() { const u = new URL(location.href); cur ? u.searchParams.set('lut', cur) : u.searchParams.delete('lut'); cur && mix < 1 ? u.searchParams.set('lutmix', mix.toFixed(2)) : u.searchParams.delete('lutmix'); try { history.replaceState(null, '', u); } catch (e) { /* 주소를 못 바꾸는 곳(아티팩트)에서는 남기지 않는다 */ } }
  // 「필름 빨리 바꾸기」(2026-12-12) Q·E로 넘길 때 바로 바뀌게, 지금 필름의 앞뒤 둘씩을 미리 받아 둔다(하나에 90KB쯤)
  function near() { if (!preload) return; const i = Math.max(0, list.indexOf(cur)), n = list.length; for (const k of [1, -1, 2, -2]) { const nm = list[(i + k + n) % n]; if (nm) preload(nm); } }
  function pick(n) { cur = n; if (n) last = n; raw = false; set(cur, mix); near(); mark(); keep(); if (!ui) btns[list.indexOf(cur)]?.scrollIntoView({ block: 'nearest' }); if (document.pointerLockElement) say(label(cur)); }
  if (rng) { rng.oninput = () => { mix = rng.value / 100; raw = false; set(cur, mix); mark(); keep(); }; rng.onchange = () => rng.blur(); }
  if (strip) ui = strip({ list, label, cur: () => (raw ? null : cur), mix: () => mix, pick, setMix: v => { mix = Math.max(0, Math.min(1, v)); raw = false; set(cur, mix); mark(); keep(); } });
  addEventListener('keydown', e => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const i = Math.max(0, list.indexOf(cur)), n = list.length;
    if (e.code === 'KeyQ') pick(list[(i + n - 1) % n]);
    else if (e.code === 'KeyE') pick(list[(i + 1) % n]);
    else if (e.code === 'KeyX' /* F는 촬영(2026-12-16, 예오스) */ && (cur || last)) { if (!cur) return pick(last); raw = !raw; set(raw ? null : cur, mix); mark(); say(raw ? '원래 색' : label(cur)); }
  });
  if (box) { const show = () => { box.hidden = !!document.pointerLockElement; }; document.addEventListener('pointerlockchange', show); show(); }
  mark();
  if (!ui) btns[list.indexOf(cur)]?.scrollIntoView({ block: 'center' });
  (window.requestIdleCallback || (f => setTimeout(f, 1500)))(near);
}
