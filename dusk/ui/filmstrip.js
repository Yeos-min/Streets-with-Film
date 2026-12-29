// 「UI」 3단계(2026-12-15, 예오스가 정한 것: 기획 md 15장 「UI」). PC 필름 고르기를 화면 아래 필름 띠로.
// - 판을 열면(마우스가 풀리면) 화면 아래에 필름 띠. 프레임마다 지금 장면에 그 필름을 씌운 미리보기, 위에 번호(번호 ▸ 번호A), 아래에 필름 이름, 위아래 구멍 줄.
//   고른 필름은 주황 테두리. 프레임을 누르면 그 필름으로. 휠이나 마우스로 끌어서 띠를 옆으로 민다(끌기는 2026-12-15 예오스). 띠 위 오른쪽에 MIX(세기) 막대.
// - 미리보기: 필름을 씌우기 직전의 화면을 작게 한 장 찍고(GrabPass), 필름마다 같은 LUT 셰이더(fx/lut.js의 것을 복제)로 작은 그림을 만든다.
//   화면 전체를 필름마다 다시 그리지 않는다. 한 프레임에 하나씩 만들어서 멈추지 않게 한다. 판이 열려 있는 동안 3초마다 다시 찍는다.
//   그러느라 모든 필름을 받아 둔다(하나에 90KB쯤, 31종 약 3MB). 그래서 처음 한 번 연 뒤에는 Q·E로 어느 필름이든 바로 바뀐다.
// - 폰(5단계, 2026-12-15): 카메라 아이콘을 누르면 LCD 판과 함께 필름 릴(FilmReel). 가로 화면은 오른쪽, 세로 화면은 아래에 반쯤 보이는 원판.
//   사진은 원판을 따라 기울어지고 사이 간격 24px(예오스). 밀어서 돌리면 가운데 칸에 멈춘 필름으로 바뀐다(예오스: 폰은 키보드가 없다). 사진을 눌러도 그 필름으로. 미리보기는 띠와 같은 방식(FilmStrip을 물려받는다).
// 크기·간격·찍는 주기는 Claude가 정했다.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const TW = 352, TH = 198, OR = '#ffb877'; // 미리보기 그림 크기(화면에는 176×99로, 선명하게 2배로 만든다)

/** 필름을 씌우기 직전의 화면을 작게 한 장 찍는다. 평소에는 꺼져 있고 찍을 때 한 프레임만 켜진다 */
export class GrabPass extends Pass {
  constructor() {
    super(); this.needsSwap = false; this.enabled = false;
    this.rt = new THREE.WebGLRenderTarget(TW, TH, { type: THREE.UnsignedByteType, depthBuffer: false });
    this.quad = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { t: { value: null } }, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform sampler2D t; varying vec2 vUv; void main() { gl_FragColor = texture2D(t, vUv); }' }));
  }
  grab() { return new Promise(res => { this.done = res; this.enabled = true; }); }
  render(renderer, writeBuffer, readBuffer) {
    const prev = renderer.getRenderTarget(); this.quad.material.uniforms.t.value = readBuffer.texture;
    renderer.setRenderTarget(this.rt); this.quad.render(renderer);
    if (this.renderToScreen) { renderer.setRenderTarget(null); this.quad.render(renderer); } // 뒤의 패스가 다 꺼져 있으면 이 패스가 화면에 그린다
    renderer.setRenderTarget(prev); this.enabled = false; const d = this.done; this.done = null; d?.();
  }
}

export class FilmStrip {
  /** opt = { renderer, lut, grab: GrabPass, list: [이름|null], label(n), cur(), mix(), pick(n), setMix(0~1) } */
  constructor(opt) {
    Object.assign(this, opt); this.dirty = new Set(); this.open = false;
    const m = this.lut.material.clone(); m.uniforms.uDither.value = 0; this.mat = m; this.quad = new FullScreenQuad(m);
    this.rt = new THREE.WebGLRenderTarget(TW, TH, { type: THREE.UnsignedByteType, depthBuffer: false }); this.px = new Uint8Array(TW * TH * 4);
    this.css(); this.build();
    document.addEventListener('pointerlockchange', () => this.show());
    setInterval(() => { if (this.open) this.refresh(); }, 3000);
    this.show(); this.mark();
  }
  css() {
    const s = document.createElement('style');
    s.textContent = `
#strip { position: fixed; left: 0; right: 0; bottom: 0; height: 196px; z-index: 11; box-sizing: border-box; padding: 8px 0; background: #0d0a08; display: flex; flex-direction: column; gap: 7px; user-select: none; }
#strip[hidden], #mix[hidden] { display: none; }
#strip .holes { height: 8px; flex: none; background: repeating-linear-gradient(90deg, transparent 0 9px, rgba(255, 255, 255, 0.13) 9px 21px); }
#strip .sc { flex: 1; overflow-x: auto; overflow-y: hidden; scrollbar-width: none; cursor: grab; } #strip .sc.drag, #strip .sc.drag .fr { cursor: grabbing; } #strip .sc::-webkit-scrollbar { display: none; }
#strip .tr { display: flex; gap: 10px; padding: 0 24px; width: max-content; }
#strip .fr { flex: none; width: 176px; border: 0; padding: 0; margin: 0; background: none; cursor: pointer; display: flex; flex-direction: column; gap: 6px; align-items: flex-start; opacity: 0.62; font: 500 12px 'Barlow Condensed', 'Pretendard', 'Malgun Gothic', sans-serif; letter-spacing: 0.18em; color: ${OR}; text-align: left; }
#strip .fr:hover { opacity: 0.85; } #strip .fr.on { opacity: 1; } #strip .fr:focus-visible { outline: 2px solid ${OR}; outline-offset: 4px; }
#strip .fr .n { color: rgba(255, 184, 119, 0.7); white-space: nowrap; }
#strip canvas { display: block; width: 176px; height: 99px; background: #1a1512; } #strip .fr.on canvas { outline: 2px solid ${OR}; outline-offset: 2px; }
#strip .fr .t { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 176px; }
#mix { position: fixed; right: 24px; bottom: 206px; z-index: 11; display: flex; align-items: center; gap: 10px; font: 500 12px 'Barlow Condensed', sans-serif; letter-spacing: 0.18em; color: ${OR}; text-shadow: 0 1px 3px rgba(0, 0, 0, 0.6); }
#mix .cells { display: flex; gap: 2px; } #mix .cells button { width: 10px; height: 12px; padding: 0; border: 0; background: rgba(255, 154, 74, 0.18); cursor: pointer; } #mix .cells button.lit { background: #ff9a4a; box-shadow: 0 0 4px rgba(255, 120, 40, 0.6); }
#mix span:last-child { width: 36px; text-align: right; }
body.strip-open #hud { display: none; }
body.ui-off:not(.cam-up):not(.cam-lower) #strip, body.ui-off:not(.cam-up):not(.cam-lower) #mix { display: none !important; } /* UI 숨김 중에도 카메라를 들면(Esc) 카메라 판은 뜬다, 걸으면 다시 숨김(2026-12-15 23:20 예오스 안 2) */`;
    document.head.append(s);
  }
  build() {
    const st = (this.el = document.createElement('div')); st.id = 'strip'; st.setAttribute('role', 'group'); st.setAttribute('aria-label', '필름');
    st.innerHTML = '<div class="holes"></div><div class="sc"><div class="tr"></div></div><div class="holes"></div>';
    this.sc = st.querySelector('.sc'); const tr = st.querySelector('.tr');
    this.frames = this.list.map((n, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'fr'; b.setAttribute('aria-label', this.label(n));
      b.innerHTML = `<span class="n">${i + 1} ▸ ${i + 1}A</span><canvas width="${TW}" height="${TH}"></canvas><span class="t">${this.label(n)}</span>`;
      b.onclick = () => { this.pick(n); b.blur(); }; tr.append(b);
      return { n, b, cv: b.querySelector('canvas') };
    });
    this.sc.addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { this.sc.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
    // 끌어서 밀기: 5px 넘게 끌면 끌기로 보고 그 손 뗌의 누르기(필름 고르기)는 무시한다. 놓을 때 마지막 빠르기로 조금 더 미끄러진다. 수치는 Claude가 정했다
    let drag = null;
    this.sc.addEventListener('pointerdown', e => { if (e.button !== 0) return; drag = { x: e.clientX, s: this.sc.scrollLeft, moved: false, v: 0, t: performance.now(), lx: e.clientX }; cancelAnimationFrame(this.glide); });
    addEventListener('pointermove', e => {
      if (!drag) return; const dx = e.clientX - drag.x;
      if (!drag.moved && Math.abs(dx) > 5) { drag.moved = true; this.sc.classList.add('drag'); }
      if (drag.moved) { this.sc.scrollLeft = drag.s - dx; const now = performance.now(), dt = Math.max(1, now - drag.t); drag.v = (e.clientX - drag.lx) / dt; drag.t = now; drag.lx = e.clientX; }
    });
    addEventListener('pointerup', () => {
      if (!drag) return; const d = drag; drag = null; this.sc.classList.remove('drag');
      if (!d.moved) return; this.dragged = true; setTimeout(() => { this.dragged = false; }, 0);
      let v = -d.v * 16; const go = () => { if (Math.abs(v) < 0.5) return; this.sc.scrollLeft += v; v *= 0.92; this.glide = requestAnimationFrame(go); }; if (performance.now() - d.t < 80) go();
    });
    this.sc.addEventListener('click', e => { if (this.dragged) { e.stopPropagation(); e.preventDefault(); } }, true);
    this.sc.addEventListener('dragstart', e => e.preventDefault());
    const mix = (this.mixEl = document.createElement('div')); mix.id = 'mix';
    mix.innerHTML = '<span>MIX</span><span class="cells"></span><span></span>';
    this.mixCells = [...Array(10)].map((_, i) => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', `세기 ${(i + 1) * 10}%`); b.onclick = () => { const on = Math.round(this.mix() * 10); this.setMix(i + 1 === on && i === 0 ? 0 : (i + 1) / 10); b.blur(); }; mix.querySelector('.cells').append(b); return b; });
    this.mixText = mix.lastChild;
    document.body.append(st, mix);
  }
  show() {
    const open = !document.pointerLockElement && !document.body.classList.contains('touch');
    this.el.hidden = this.mixEl.hidden = !open; document.body.classList.toggle('strip-open', open);
    if (open && !this.open) { this.open = true; this.center(); this.refresh(); } else if (!open) this.open = false;
  }
  center() { const f = this.frames.find(x => x.n === this.cur()); if (f) this.sc.scrollLeft = f.b.offsetLeft - (this.sc.clientWidth - 176) / 2; }
  /** 고른 필름·세기 표시를 다시 그린다(고를 때마다 lutpicker가 부른다) */
  mark() {
    const cur = this.cur(); for (const f of this.frames) { f.b.classList.toggle('on', f.n === cur); f.b.setAttribute('aria-pressed', f.n === cur); }
    const m = this.mix(), on = Math.round(m * 10); this.mixCells.forEach((b, i) => b.classList.toggle('lit', i < on)); this.mixText.textContent = Math.round(m * 100) + '%';
    if (Math.abs(m - (this.lastMix ?? m)) > 1e-3 && this.open) this.redrawAll(); this.lastMix = m;
    const f = this.frames.find(x => x.n === cur); if (f && this.open) { const L = f.b.offsetLeft - this.sc.scrollLeft; if (L < 0 || L > this.sc.clientWidth - 176) f.b.scrollIntoView({ block: 'nearest', inline: 'center' }); }
  }
  async refresh() { await this.grab.grab(); this.redrawAll(); }
  /** 지금 고른 것에서 가까운 차례로 하나씩(한 프레임에 하나) 만든다 */
  redrawAll() {
    const i0 = Math.max(0, this.list.indexOf(this.cur())); const order = this.frames.map((f, i) => [Math.abs(i - i0), f]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
    this.queue = order; if (!this.running) { this.running = true; requestAnimationFrame(() => this.step()); }
  }
  async step() {
    const f = this.queue?.shift(); if (!f || !this.open) { this.running = false; return; }
    await this.thumb(f); requestAnimationFrame(() => this.step());
  }
  async thumb(f) {
    const U = this.mat.uniforms;
    if (f.n) { const r = await this.lut.load(f.n); if (!r.ok) return; U.tLut.value = r.tex; U.uN.value = r.n; U.uDMin.value.fromArray(r.dmin); U.uDMax.value.fromArray(r.dmax); U.uMix.value = this.mix(); }
    else U.uMix.value = 0; // 원래 색
    U.tDiffuse.value = this.grab.rt.texture;
    const R = this.renderer, prev = R.getRenderTarget(); R.setRenderTarget(this.rt); this.quad.render(R); R.setRenderTarget(prev);
    { const gl = R.getContext(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); } // 노출 자동(autoexp.js)이 값을 기다리는 동안에는 읽기 칸이 잡혀 있어 여기서 못 읽고, 앞 필름의 그림이 그대로 남았다(2026-12-17)
    R.readRenderTargetPixels(this.rt, 0, 0, TW, TH, this.px);
    const img = new ImageData(TW, TH), row = TW * 4; for (let y = 0; y < TH; y++) img.data.set(this.px.subarray((TH - 1 - y) * row, (TH - y) * row), y * row); // 그림판은 아래가 0
    f.cv.getContext('2d').putImageData(img, 0, 0);
  }
}

// ── 폰 필름 릴(5단계, 2026-12-15, 예오스: 회전 디스크처럼 몇 개만 보이게, 스와이프로 돌려 보기, 사진은 기울게, 사이 간격 24px) ──
// 시안(「초저녁 거리 UI 시안」 폰 가로 판 연 상태 오른쪽 필름 릴, 폰 세로 판 연 상태 아래 필름 릴)의 크기 그대로.
// - 가로 화면: 원판 가운데가 화면 오른쪽 밖(오른쪽 끝 + 156px, 높이 가운데). 세로 화면: 화면 아래 밖(가운데, 아래 끝 + 116px).
// - 밀면 돌아가고 놓으면 가까운 칸에 멈추고 그 칸 필름으로 바뀐다(2026-12-15 13:42 예오스: 돌리고 가운데 오는 것으로 바뀌어야 한다, 폰은 물리 키보드가 없다).
//   사진을 누르면 그 필름으로 바뀌고 가운데로 온다. 그래서 가운데 칸이 늘 지금 필름이다.
// - 가운데 칸 옆에 그 칸 필름 이름·번호, MIX(세기). MIX를 누르면 세기 막대 10칸이 열린다(Claude가 정했다: 시안에는 글자만 있었다).
// 놓은 뒤 미끄러짐, 멈춤 빠르기, 멀어질수록 옅어지는 정도는 Claude가 정했다.
const RW = 116, RH = 65, GAP = 24;
const GEO = { // 가로(l)·세로(p) 원판. 수치는 시안 그대로
  l: { R: 262, disk: 188, band: 336, ring: 158, hole: 196, along: RH, ox: 156, oy: 0 },
  p: { R: 264, disk: 216, band: 312, ring: 186, hole: 224, along: RW, ox: 0, oy: 116 },
};
export class FilmReel extends FilmStrip {
  constructor(opt) {
    super(opt);
    document.addEventListener('dusk-cam', () => this.show());
    addEventListener('resize', () => { if (this.open) this.layout(); });
  }
  css() {
    const s = document.createElement('style');
    s.textContent = `
#reel { position: fixed; inset: 0; z-index: 11; pointer-events: none; user-select: none; -webkit-user-select: none; overflow: hidden; }
#reel[hidden] { display: none; } body.ui-off:not(.cam-up):not(.cam-lower) #reel { display: none !important; }
#reel svg { position: absolute; left: 0; top: 0; }
#reel .hit { position: absolute; pointer-events: auto; touch-action: none; }
#reel .ph { position: absolute; left: 0; top: 0; width: ${RW}px; height: ${RH}px; padding: 0; margin: 0; border: 0; background: #1a1512; pointer-events: auto; touch-action: none; transform-origin: 50% 50%; }
#reel .ph canvas { display: block; width: ${RW}px; height: ${RH}px; } #reel .ph.on canvas { outline: 2px solid ${OR}; outline-offset: 2px; }
#reel .lb { position: absolute; font: 500 11px 'Barlow Condensed', 'Pretendard', 'Malgun Gothic', sans-serif; letter-spacing: 0.16em; color: ${OR}; text-shadow: 0 0 6px rgba(255, 140, 50, 0.5), 0 1px 3px rgba(0, 0, 0, 0.6); white-space: nowrap; }
#reel .lb .d { opacity: 0.6; } #reel .lb .t { font-weight: 600; }
#reel .mx { pointer-events: auto; border: 0; padding: 6px 0; margin: 0; background: none; color: rgba(255, 184, 119, 0.75); font: inherit; letter-spacing: inherit; text-shadow: inherit; }
#reel .mc { display: flex; gap: 2px; pointer-events: auto; } #reel .mc[hidden] { display: none; }
#reel .mc button { width: 9px; height: 16px; padding: 0; border: 0; background: rgba(255, 154, 74, 0.18); } #reel .mc button.lit { background: #ff9a4a; box-shadow: 0 0 4px rgba(255, 120, 40, 0.6); }
#reel.l .lb { display: flex; flex-direction: column; align-items: flex-end; text-align: right; } #reel.l .lb .t { order: 1; } #reel.l .lb .d { order: 2; font-size: 9px; } #reel.l .lb .mx { order: 3; margin-top: 12px; font-size: 10px; } #reel.l .lb .mc { order: 4; margin-top: 2px; }
#reel.p .lb { left: 0; right: 0; display: flex; flex-wrap: wrap; justify-content: center; align-items: baseline; gap: 12px; font-size: 10px; } #reel.p .lb .t { font-size: 13px; } #reel.p .mc { flex-basis: 100%; justify-content: center; }
body.touch.cam-open #hud { display: none; }`;
    document.head.append(s);
  }
  build() {
    const el = (this.el = document.createElement('div')); el.id = 'reel'; el.hidden = true; el.setAttribute('role', 'group'); el.setAttribute('aria-label', '필름');
    this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); this.svg.setAttribute('aria-hidden', 'true');
    this.hit = document.createElement('div'); this.hit.className = 'hit';
    el.append(this.svg, this.hit);
    this.off = 0; this.vel = 0;
    this.frames = this.list.map((n, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'ph'; b.setAttribute('aria-label', this.label(n));
      b.innerHTML = `<canvas width="${TW}" height="${TH}"></canvas>`; el.append(b);
      return { n, i, b, cv: b.querySelector('canvas') };
    });
    const lb = (this.lb = document.createElement('div')); lb.className = 'lb';
    lb.innerHTML = '<span class="d"></span><span class="t"></span><button type="button" class="mx"></button><span class="mc" hidden></span>';
    this.lbNum = lb.querySelector('.d'); this.lbName = lb.querySelector('.t'); this.mixBtn = lb.querySelector('.mx'); this.mixBox = lb.querySelector('.mc');
    this.mixBtn.onclick = () => { this.mixBox.hidden = !this.mixBox.hidden; this.mixBtn.blur(); };
    this.mixCells = [...Array(10)].map((_, i) => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', `세기 ${(i + 1) * 10}%`); b.onclick = () => { const on = Math.round(this.mix() * 10); this.setMix(i + 1 === on && i === 0 ? 0 : (i + 1) / 10); b.blur(); }; this.mixBox.append(b); return b; });
    el.append(lb);
    // 밀어서 돌리기. 6px 넘게 움직이면 돌리기로 보고 그 손 뗌의 누르기(필름 고르기)는 무시한다
    let drag = null;
    el.addEventListener('pointerdown', e => {
      if (!e.target.closest('.ph, .hit')) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, o: this.off, moved: false, t: performance.now(), lp: 0, v: 0, f: e.target.closest('.ph') };
      cancelAnimationFrame(this.anim); this.anim = 0;
    });
    addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return;
      const g = this.g, d = this.land ? e.clientY - drag.y : e.clientX - drag.x;
      if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6) drag.moved = true;
      if (!drag.moved) return;
      const o = this.clamp(drag.o - d / (g.R * this.ang), 0.45), now = performance.now(), dt = Math.max(1, now - drag.t);
      drag.v = (o - this.off) / dt; drag.t = now; this.off = o; this.layout();
    });
    const up = e => {
      if (!drag || e.pointerId !== drag.id) return; const d = drag; drag = null;
      if (!d.moved) { const f = this.frames.find(x => x.b === d.f); if (f) { this.pick(f.n); this.go(f.i); } return; }
      const to = Math.round(this.clamp(this.off + (performance.now() - d.t < 80 ? d.v * 220 : 0), 0)); this.go(to);
      if (this.list[to] !== this.cur()) this.pick(this.list[to]); // 멈출 칸의 필름으로
    };
    addEventListener('pointerup', up); addEventListener('pointercancel', up);
    el.addEventListener('click', e => e.preventDefault(), true);
    document.body.append(el);
  }
  clamp(o, over) { return Math.max(-over, Math.min(this.list.length - 1 + over, o)); }
  /** 가까운 칸 to로 부드럽게 돌아간다 */
  go(to) {
    cancelAnimationFrame(this.anim);
    const tick = () => { const d = to - this.off; if (Math.abs(d) < 0.002) { this.off = to; this.layout(); this.anim = 0; return; } this.off += d * 0.22; this.layout(); this.anim = requestAnimationFrame(tick); };
    tick();
  }
  show() {
    const b = document.body.classList, open = b.contains('touch') && b.contains('cam-open');
    this.el.hidden = !open;
    if (open && !this.open) { this.open = true; this.center(); this.layout(); this.mark(); this.refresh(); } else if (!open) { this.open = false; this.mixBox.hidden = true; }
  }
  center() { this.off = Math.max(0, this.list.indexOf(this.cur())); }
  layout() {
    const W = innerWidth, H = innerHeight, land = (this.land = W > H), g = (this.g = land ? GEO.l : GEO.p);
    const step = (this.ang = (g.along + GAP) / g.R), cx = land ? W + g.ox : W / 2, cy = land ? H / 2 : H + g.oy;
    this.el.className = land ? 'l' : 'p';
    // 원판·필름 띠·구멍. 구멍은 사진과 같이 돈다
    const deg = 180 / Math.PI, rot = (land ? 1 : -1) * this.off * step * deg, mid = (g.disk + g.band) / 2;
    if (this.geoKey !== `${W}x${H}`) {
      this.geoKey = `${W}x${H}`; const holes = []; const n = Math.round((2 * Math.PI * g.hole) / 13);
      for (let k = 0; k < n; k++) { const a = (k / n) * 360, w = land ? 5 : 8, h = land ? 8 : 5; holes.push(`<rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="1" transform="rotate(${a.toFixed(2)}) translate(${land ? -g.hole : 0} ${land ? 0 : -g.hole})"/>`); }
      this.svg.setAttribute('width', W); this.svg.setAttribute('height', H); this.svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      this.svg.innerHTML = `<circle cx="${cx}" cy="${cy}" r="${mid}" fill="none" stroke="#0d0a08" stroke-width="${g.band - g.disk}"/><circle cx="${cx}" cy="${cy}" r="${g.disk}" fill="#09080a"/><circle cx="${cx}" cy="${cy}" r="${g.ring}" fill="none" stroke="rgba(255,184,119,0.12)" stroke-width="1"/><g fill="rgba(255,255,255,0.13)" transform="translate(${cx} ${cy})"><g class="hs">${holes.join('')}</g></g>`;
      this.hs = this.svg.querySelector('.hs');
      const h = this.hit.style; // 밀 수 있는 자리: 필름 띠가 보이는 곳
      if (land) Object.assign(h, { left: cx - g.band + 'px', top: '0', width: g.band - g.ox + 'px', height: H + 'px', right: '', bottom: '' });
      else Object.assign(h, { left: '0', top: cy - g.band + 'px', width: W + 'px', height: g.band - g.oy + 'px', right: '', bottom: '' });
    }
    this.hs.setAttribute('transform', `rotate(${rot.toFixed(3)})`);
    for (const f of this.frames) {
      const t = (land ? this.off - f.i : f.i - this.off) * step;
      if (Math.abs(t) > 1.45) { f.b.style.display = 'none'; continue; }
      const x = land ? cx - g.R * Math.cos(t) : cx + g.R * Math.sin(t), y = land ? cy - g.R * Math.sin(t) : cy - g.R * Math.cos(t);
      const d = Math.abs(f.i - this.off), a = land ? 1 / (1 + 0.7 * d) : 1 / (1 + 0.67 * d);
      Object.assign(f.b.style, { display: '', transform: `translate(${(x - RW / 2).toFixed(1)}px, ${(y - RH / 2).toFixed(1)}px) rotate(${(t * deg).toFixed(2)}deg)`, opacity: a.toFixed(2) });
    }
    // 가운데 칸 이름(가로: 사진 왼쪽, 세로: 사진 위)
    const ci = Math.max(0, Math.min(this.list.length - 1, Math.round(this.off))), n = this.list[ci];
    if (ci !== this.lbI) { this.lbI = ci; this.lbName.textContent = this.label(n); this.lbNum.textContent = `${ci + 1} ▸ ${ci + 1}A`; }
    const L = this.lb.style;
    if (land) Object.assign(L, { left: '', right: W - (cx - g.R - RW / 2) + 8 + 'px', top: cy - 14 + 'px', bottom: '' });
    else Object.assign(L, { right: '', left: '', top: '', bottom: H - (cy - g.R - RH / 2) + 28 + 'px' });
  }
  mark() {
    const cur = this.cur(); for (const f of this.frames) { f.b.classList.toggle('on', f.n === cur); f.b.setAttribute('aria-pressed', f.n === cur); }
    const m = this.mix(), on = Math.round(m * 10); this.mixCells.forEach((b, i) => b.classList.toggle('lit', i < on)); this.mixBtn.textContent = `MIX ${Math.round(m * 100)}%`;
    if (Math.abs(m - (this.lastMix ?? m)) > 1e-3 && this.open) this.redrawAll(); this.lastMix = m;
  }
}
