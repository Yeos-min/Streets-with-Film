// 「구도 보조선」(2026-12-17, 예오스: 화면 비율 칸에 합친다. 2026-12-18 예오스: 촬영 모드(F)에서만 보인다). 뷰파인더 틀 안에 얇은 선으로(photo/snap.js가 틀에 붙인다). 사진에는 안 찍힌다(캔버스 밖).
// 3X3: 셋으로 나눈 선, GOLD: 황금비로 나눈 선, DIAG: 대각선과 모서리에서 내린 직각선, CROSS: 가운데 십자. 종류·굵기·진하기는 Claude가 정했다.
// 고르는 곳: 카메라 판의 화면 비율 칸, 촬영 모드 안에서는 G(폰은 단추).
export const GUIDES = ['OFF', '3X3', 'GOLD', 'DIAG', 'CROSS']; const KEY = 'dusk.guide';
export class Guide {
  constructor() {
    this.i = 0; this.w = this.h = 0; try { this.i = Math.max(0, GUIDES.indexOf(localStorage.getItem(KEY))); } catch (e) { /* 이번에만 */ }
    const s = document.createElement('style'); s.textContent = `#guide { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; overflow: hidden; } #guide[hidden] { display: none; } #guide path { fill: none; stroke: rgba(255, 255, 255, 0.5); stroke-width: 1; vector-effect: non-scaling-stroke; filter: drop-shadow(0 0 1px rgba(0, 0, 0, 0.55)); }`; document.head.append(s);
    this.el = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); this.el.id = 'guide'; this.el.setAttribute('aria-hidden', 'true'); this.el.setAttribute('preserveAspectRatio', 'none'); this.el.innerHTML = '<path/>';
  }
  /** 뷰파인더 틀 안에 붙인다 */
  mount(fr) { fr.prepend(this.el); }
  set(i) { this.i = i; try { localStorage.setItem(KEY, GUIDES[i]); } catch (e) { /* 이번에만 */ } this.draw(); }
  /** W, H: 틀의 크기(px) */
  draw(W = this.w, H = this.h) {
    this.w = W; this.h = H; const k = GUIDES[this.i], e = this.el; if (k === 'OFF' || !W) { e.setAttribute('hidden', ''); return; } e.removeAttribute('hidden');
    e.setAttribute('viewBox', `0 0 ${W} ${H}`); const L = (x0, y0, x1, y1) => `M${x0} ${y0}L${x1} ${y1}`, cut = a => a.map(t => L(W * t, 0, W * t, H) + L(0, H * t, W, H * t)).join('');
    let d = ''; if (k === '3X3') d = cut([1 / 3, 2 / 3]); else if (k === 'GOLD') d = cut([0.382, 0.618]); else if (k === 'CROSS') { const m = Math.min(W, H) * 0.06; d = L(W / 2 - m, H / 2, W / 2 + m, H / 2) + L(W / 2, H / 2 - m, W / 2, H / 2 + m); }
    else { const t = (H * H) / (W * W + H * H), x = W * t, y = H * t; d = L(0, H, W, 0) + L(0, 0, x, H - y) + L(W, H, W - x, y); }
    e.firstChild.setAttribute('d', d);
  }
}
