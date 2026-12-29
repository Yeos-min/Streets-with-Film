// 「집으로」(2026-12-29, 예오스: 택시를 타고 집으로 돌아온다. 랜딩 = 집이라는 문법). 오른쪽 위 집 아이콘이나 R을 누르면 택시 뒷자리에 타고 있고, 조금 달리다 어두워지면 방(entrance3.html)으로 돌아간다.
// - 길찾기는 없다(예오스 2026-12-12: 바로 넘어간다). 지나가던 차 하나를 택시로 삼아 그 차가 가는 대로 달린다. 다시 누르면 바로 집이고, C로 내리면 그만둔다.
// - 이미 차에 타고 있으면 그 차가 데려다준다. 열차나 지하에 있으면 차 없이 바로 돌아간다.
// - 방은 sessionStorage 'dusk.back'을 보고 현관으로 들어오는 것부터 보여 준다(entrance3/home.js). 방의 주소는 방이 나올 때 적어 둔다('dusk.room')
// 달리는 시간, 뒷자리에서 보는 쪽, 어두워지는 빠르기, 글쇠 R은 Claude가 정했다.
const RIDE = 24, LATEST = 38, wait = ms => new Promise(r => setTimeout(r, ms));
export class Homeward {
  /** o = { hud, cab, player, sim, traffic, sound, fly, under } */
  constructor(o) {
    Object.assign(this, o); this.on = false; const b = (this.black = document.createElement('div')); b.style.cssText = 'position:fixed;inset:0;z-index:40;background:#04060b;opacity:0;pointer-events:none'; document.body.append(b);
    this.btn = this.hud?.addIcon('집으로', 'home', () => this.go(), this.hud.b.snd);
    addEventListener('keydown', e => { const c = document.body.classList; if (e.code === 'KeyR' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !c.contains('prestart') && !c.contains('cam-up')) this.go(); });
    addEventListener('pageshow', e => { if (e.persisted) { this.fade(0, 10); this.end(); if (this.sound) { this.sound.dk = 1; this.sound.apply(0.3); } } }); // 뒤로 가기로 되돌아왔을 때
  }
  fade(v, ms) { this.black.style.transition = `opacity ${ms}ms ease`; this.black.style.opacity = v; return wait(ms); }
  end() { this.on = false; this.btn?.setAttribute('aria-pressed', false); clearInterval(this.tick); }
  /** 택시로 삼을 차: 가까운 택시, 없으면 가까운 승용차. 트럭과 버스는 뺀다 */
  near() { const P = this.player; let best = null, bs = 1e9; for (const c of this.traffic.cars) { if (c.kind === 'bus' || c.kind === 'truck') continue; const s = Math.hypot(c.x - P.x, c.y - P.y) + (c.kind === 'taxi' ? 0 : 60) + (c.v < 1 ? 25 : 0); if (s < bs) { bs = s; best = c; } } return best; }
  async go() {
    if (this.fly?.on || this.cab?.busy) return; if (this.on) return this.arrive(); this.on = true; this.btn?.setAttribute('aria-pressed', true); const C = this.cab;
    if (!C.on && !this.sim.ride?.on && !this.under?.on) {
      await this.fade(1, 420); await C.load('taxi'); const c = this.near(); if (!C.kit || !c) return this.arrive();
      C.enter(c); C.seat = 2; C.eye.copy(C.seats[2]); C.from.copy(C.eye); C.mt = 1; C.marks(); this.player.yaw += 0.42; this.player.pitch = -0.03; await wait(260); this.fade(0, 900);
    }
    if (!C.on) return this.arrive(); const t0 = performance.now(); clearInterval(this.tick);
    this.tick = setInterval(() => { if (!C.on) return this.end(); const t = (performance.now() - t0) / 1000; if (t > LATEST || (t > RIDE && C.car.v > 4)) this.arrive(); }, 200);
  }
  async arrive() {
    clearInterval(this.tick); if (this.gone) return; this.gone = true; if (this.sound) { this.sound.dk = 0; this.sound.apply?.(0.35); } await this.fade(1, 1100); this.gone = false;
    let to = null; try { to = localStorage.getItem('dusk.room'); sessionStorage.setItem('dusk.back', '1'); } catch (e) { /* 저장소를 못 쓰면 들어오는 장면 없이 방이 열린다 */ }
    if (!to) to = await fetch('entrance3.html', { method: 'HEAD' }).then(r => (r.ok ? 'entrance3.html' : './'), () => './'); location.href = to;
  }
}
