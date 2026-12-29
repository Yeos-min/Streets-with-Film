// 자동 촬영 1단계 시험판(2026-12-15, 예오스가 정한 것: 기획 md 14장 「자동 촬영과 현상(콘택트 시트)이 핵심 루프」, 먼저 무작위로 찍어 보고 규칙을 정한다).
// - 2026-12-16부터 늘 불러온다(main.js 맨 끝, 예오스: 기본값으로). ?photo=0이면 이 파일을 받지도 않는다. 찍을지 말지는 화면의 켜기·끄기(아래 KEY).
// - 자동 산책(G, 자전거 포함)이 켜져 있는 동안 무작위 간격으로 지금 화면을 그대로 찍는다. 장면을 다시 그리지 않고 막 그린 캔버스를 복사한다.
//   필름 색·보케·비·화면 비율이 그대로 담기고, UI는 캔버스 밖(DOM)이라 안 찍힌다. 복사는 그린 그 순간에만 된다(다음 프레임에는 캔버스가 비어 있을 수 있다).
// - 36장이 한 롤이다. 다 찍으면 멈추고 알린다. 보관·버리기·새 롤은 rolls.js, 모아 보기 화면(K)은 sheet.js(2026-12-16). 탭이 가려지면 거리가 멈춰서 사진도 안 찍힌다(4단계).
// - meta: 찍은 때의 조건. 찍는 규칙을 정할 때와, 나중에 가려진 동안의 사진을 다시 그릴 때 쓰려고 같이 남긴다.
// 간격 8~20초, 긴 변 1600px, JPEG 0.9, K 키는 Claude가 정했다. 간격은 주소로 바꾼다: ?photo=3,6 (초)
// 2단계(2026-12-15): ?photo=1이면 「사진가」(photographer.js)가 피사체·렌즈·조리개·초점·노출을 골라 찍는다. ?photo=raw면 1단계처럼 화면 그대로.
// 3단계(2026-12-15, 예오스: 실제로 카메라 들고 찍는 것처럼 화면에 나오면 좋겠다 + 찰칵 소리): 찍는 모습이 화면에 나온다(stage.js). 매번 멈추므로 간격을 40~90초로 늘렸다(처음 한 장은 12~20초). ?photo=raw는 예전 그대로.
import { Photographer } from './photographer.js';
import { Stage, filterName } from './stage.js';
import { Rolls, MAX } from './rolls.js';
import { Sheet } from './sheet.js';
import { Snap } from './snap.js';
import { MM } from '../fx/lens.js';

// 「자동 사진 켜기·끄기」(2026-12-16, 예오스: 자동으로 걷기만 하고 싶을 때도 있다): 자동 산책과 따로 둔다. 오른쪽 위 아이콘(자동 산책 옆)이나 O. 걷는 중 한 줄의 PHOTO가 지금 상태다. 브라우저에 기억한다
const KEY = 'dusk.photo', ICON = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4"/><circle cx="12" cy="12" r="3.6"/></svg>';

const LEAD = 2.4; // 카메라를 들기 시작해서 찰칵할 수 있게 되기까지(초, stage.js의 T)
const EDGE = 1600, Q = 0.9, SEED = window.__dusk.SEED; // 지금 도시의 시드(「매번 새 도시」 2026-12-16)

export class AutoShot {
  /** canvas: 거리 캔버스. active(): 찍어도 되는 때인가. meta(): 찍은 때의 조건. range: 주소의 ?photo= 값 */
  constructor({ canvas, active, meta, range }) {
    Object.assign(this, { canvas, active, meta }); this.ms = []; this.rolls = new Rolls(() => this.view?.update()); this.view = new Sheet(this.rolls, { here: () => true, visit: m => this.visit(m) });
    this.ph = range === 'raw' ? null : new Photographer(window.__dusk); this.miss = 0;
    const r = String(range || '').split(',').map(Number); const own = r.length === 2 && r[0] > 0 && r[1] >= r[0]; this.range = own ? r : this.ph ? [40, 90] : [8, 20];
    this.wait = own || !this.ph ? this.next() : 12 + Math.random() * 8;
    if (this.ph) { this.ph.staged = true; this.stage = new Stage(window.__dusk, this.ph, { label: () => `${this.rolls.next} / ${MAX}`, take: (c, o) => this.keep(c, { filter: filterName(o.fil || { star: this.stage.lp.star, mist: this.stage.lp.mist }), mm: o.mm, f: o.f, shutter: o.shut?.t, iso: Math.round(o.shut?.iso || 0), n: o.shut?.n, focus: o.focus, ex: o.ex, kind: o.kind, port: !!o.port, at: [o.x, o.y, o.z], dir: [o.yaw, o.pitch] }) }); for (const n of ['pointermove', 'pointerdown', 'wheel']) addEventListener(n, () => { if (!document.pointerLockElement) this.touched = performance.now(); }, { passive: true }); }
    this.toggleUi(); if (this.stage) this.snap = new Snap(this);
  }
  /** 켜기·끄기 단추와 글쇠 */
  toggleUi() {
    this.on = true; try { this.on = localStorage.getItem(KEY) !== '0'; } catch (e) { /* 저장소를 못 쓰면 켜 둔다 */ } const hud = window.__dusk.hud; if (!hud) return;
    const b = (this.btn = hud.addIcon('자동 사진', 'walk', () => this.set(!this.on), hud.b.bike)); b.innerHTML = ICON; const t = (this.tag = document.createElement('span')); t.textContent = 'PHOTO'; hud.el.auto.after(t);
    addEventListener('keydown', e => { if (e.code === 'KeyO' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) this.set(!this.on); }); this.set(this.on, true);
  }
  /** 끄면 찍으러 가던 것도 그만두고 이어서 걷는다(이미 찰칵했으면 그 사진은 남긴다). 켜면 몇 초 뒤에 첫 장을 찾는다 */
  set(v, first) {
    this.next1 = null; this.on = v; if (this.btn) { this.btn.setAttribute('aria-pressed', v); this.tag.className = v ? '' : 'off'; } if (first) return; try { localStorage.setItem(KEY, v ? '1' : '0'); } catch (e) { /* 이번에만 */ }
    const S = this.stage; if (v) this.wait = Math.min(this.wait, 3 + Math.random() * 4); else if (S) { S.halt = false; if (S.on && !['lower', 'click', 'review'].includes(S.st)) S.to('lower'); }
  }
  /** 「차 안 시점」(2026-12-17, 예오스: 차에서는 자동 촬영을 안 한다) 타고 내릴 때. 찍으려던 것은 그만두고, 타면 곧 첫 장을 찾는다 */
  cab(on) { const S = this.stage; if (!S) return; this.next1 = null; if (S.on && !['click', 'review', 'lower'].includes(S.st)) { S.k = S.kr = 0; S.to('lower'); } S.halt = false; if (on) this.wait = Math.min(this.wait, 8 + Math.random() * 7); }
  get shots() { return this.rolls.cur.shots; }
  get taken() { return this.rolls.count; }
  next() { const [a, b] = this.range; return a + Math.random() * (b - a); }
  /** main.js가 화면을 그린 바로 뒤에 부른다 */
  frame(dt) {
    if (this.snap?.frame()) return; // 직접 찍는 중
    const S = this.stage; if (S?.on) { S.frame(dt); if (!S.on) this.wait = S.lost ? 3 : this.next(); S.lost = S.on && S.lost; return; }
    if (!this.on || !this.rolls.loaded || this.rolls.full || !this.active()) { if (S) S.halt = false; return; }
    if (this.next1) { const o = this.next1, D = window.__dusk, G = D.cab?.on ? this.ph.reach(o, dt) : { lost: true }; this.held += dt; if (G.lost || this.held > 8 || this.view.el || performance.now() - (this.touched || -1e9) < 4000) { this.next1 = null; this.wait = 1; } else if (G.eta <= LEAD) { this.next1 = null; S.start(o); } return; } // 차 안: 고른 자리에 닿기 2초쯤 앞에서 카메라를 든다
    this.wait -= dt; if (this.wait > 0 || this.busy) return;
    if (!this.ph) { this.wait = this.next(); this.shoot(); return; }
    // 지금 멈춰도 되나: 모아 보기가 열려 있거나, 화면을 만지는 중이거나, 차도를 건너는 중이거나, 차가 다가오면 조금 뒤에
    const D = window.__dusk, P = D.player, bike = D.gait.bike, inCab = D.cab?.on;
    if (this.view.el || performance.now() - (this.touched || -1e9) < 4000 || (!bike && !inCab && this.ph.inRoad(P.x, P.y)) || (!inCab && D.traffic.cars.some(c => { const x = P.x - c.x, y = P.y - c.y, f = x * Math.cos(c.h) + y * Math.sin(c.h); return c.v > 1 && f > 0 && f < 22 && Math.abs(x * Math.sin(c.h) - y * Math.cos(c.h)) < 1.8; }))) { this.wait = 1; S.halt = false; return; }
    if (bike) { S.halt = true; if (Math.hypot(D.gait.vx, D.gait.vy) > 0.15) return; } // 자전거는 먼저 선다
    // 고르는 동안에도 계속 걷는다(미리 보기는 프레임 사이에 하나씩). 마땅한 것이 없으면 2초 뒤에 다시 보고, 기준을 조금씩 낮춘다
    this.busy = true; this.ph.seek(0.3 - this.miss * 0.02).then(o => { if (!this.on) { S.halt = false; return; } if (o && this.active() && !!o.cab === !!D.cab?.on) { this.miss = 0; if (o.goal) { this.next1 = o; this.held = 0; } else S.start(o); } else { this.miss++; this.wait = bike ? 6 : 2; S.halt = false; } }, e => { console.warn('[자동 촬영] 고르지 못했다:', e.message); this.wait = 5; S.halt = false; }).finally(() => { this.busy = false; });
  }
  shoot() {
    const t0 = performance.now(), W = this.canvas.width, H = this.canvas.height, k = Math.min(1, EDGE / Math.max(W, H));
    const c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(H * k);
    const g = c.getContext('2d', { alpha: false }); g.imageSmoothingQuality = 'high'; g.drawImage(this.canvas, 0, 0, c.width, c.height);
    this.ms.push(performance.now() - t0); this.keep(c);
  }
  /** 사진과 함께 그 장소를 다시 찾아갈 값을 남긴다: 도시 씨앗, 자리, 각도, 시각, 비, 렌즈, 필름, 그때 둘레의 차와 사람(2026-12-16, 예오스) */
  keep(c, cam) {
    const D = window.__dusk, P = D.player, r2 = x => Math.round(x * 100) / 100, near = o => Math.hypot(o.x - P.x, o.y - P.y) < 80;
    this.rolls.add(c, { ...this.meta(), ...cam, seed: SEED, cars: D.traffic.cars.filter(near).map(o => [r2(o.x), r2(o.y), r2(o.h), r2(o.v), o.id]), people: D.crowd.ps.filter(near).map(o => [r2(o.x), r2(o.y), r2(o.hd || 0), o.kind]) }, Q);
  }
  /** 사진을 찍은 자리로 간다. 다른 도시에서 찍은 사진이면 그 시드의 도시로 페이지를 다시 불러온 뒤 간다(「매번 새 도시」 2026-12-16) */
  async visit(m) {
    if ((m.seed ?? 11) !== SEED) { const { cars, people, ...c } = m, [gx, gy] = m.at || [m.x, m.y], [w, h] = m.dir || [m.yaw, m.pitch]; window.__dusk.travel({ seed: m.seed ?? 11, x: gx, y: gy, yaw: w, pitch: h, clock: m.clock, rain: m.rain, photo: c }); return; }
    const D = window.__dusk, P = D.player, [x, y] = m.at || [m.x, m.y], [yaw, pitch] = m.dir || [m.yaw, m.pitch]; D.cab?.leave(false); if (D.sim.hasBike) D.setBike(false); D.autowalk.set(false); D.day.clock = m.clock; D.weather.set(m.rain); D.day.update(0, m.rain, true); if (m.film !== undefined) D.setLut(m.film || '');
    Object.assign(P, { x, y, yaw, pitch: Math.max(-1.2, Math.min(1.2, pitch)), up: false }); { const v = document.getElementById('view'), far = D.city.at(x, y)?.level !== 'full'; if (far && v) v.style.visibility = 'hidden'; try { await D.city.settled(x, y, 110); } finally { if (v) v.style.visibility = ''; } } /* 그 자리의 구획이 올 때까지 화면을 비운다 */ if (D.sim.jump()) D.syncCars(); D.lift(-1); const i = MM.indexOf(m.mm); if (i >= 0) { D.lens.v.mm = i; D.lens.apply(); }
  }
}
