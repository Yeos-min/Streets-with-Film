// 소리 둘째 묶음(2026-12-28 23:00, claude.ai의 Claude. 예오스: 소리 저번에 부탁한거 만들어짐): 열차·버스·강·저녁의 소리. 종류마다 후보가 셋이고, 예오스가 소리 판의 「고르기」(ui/panels.js)에서 눌러 듣고 고른다.
//   파일은 sounds/cand/. 원본은 맨 위 Sounds/train·street·evening(모두 CC0. 자른 구간과 녹음한 사람은 그 폴더들의 출처.txt). 48kHz 모노 mp3로 바꾸고, 되풀이하는 것은 끝에 앞부분 1초를 덧붙였다.
//   고르기 전에는 1번이 난다. 다 고르면 고른 것만 sounds/로 옮기고 「고르기」를 없앤다.
//   크기는 재서 맞춘 것이다(후보마다 -20 LUFS가 되게). Claude는 소리를 듣지 못한다.
// 언제 나나(아래 frame). 열차는 자리가 시각만으로 정해져서(cars/trains.js) 언제 멈추고 언제 내 앞을 지날지 미리 안다: 녹음 속에서 멈추는 순간·한가운데가 그때에 맞게 튼다
//   크기·거리·간격·시각은 Claude가 정했다(들어 보지 못했다). 크기는 소리 판에서 맞춘다
import { nowOpen } from './life.js';
import { RW } from './city/world/riverbank.js';
import { templeTown } from './city/world/siteuse.js';
const PKEY = 'dusk.pick';
/** 녹음 속의 때(초): 멈추는 순간, 움직이기 시작, 한가운데, 길이. 파형과 소리 그림을 보고 쟀다 */
const AT = { arrive: [18.6, 15.2, 15.7], depart: [0.9, 0.9, 0.9], pass_elevated: [7.6, 4.0, 5.6], pass_bridge: [4.3, 5.4, 4.6], bus_stop: [8.8, 1.9, 6.4], bus_go: [0.3, 0.2, 2.0], bell: [3.2, 3.2, 4.2] };
const sm = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); }, segD = (c, x, y) => { const dx = c[2] - c[0], dy = c[3] - c[1], t = Math.max(0, Math.min(1, ((x - c[0]) * dx + (y - c[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - c[0] - dx * t, y - c[1] - dy * t); };
/** [열쇠, 화면 글, 후보마다 크기를 맞추는 곱, 되풀이 길이(초)들. 한 번 나는 소리는 null] */
export const LIST = [
  ['arrive', '열차 들어옴', [0.68, 0.32, 0.41], null], ['depart', '열차 떠남', [0.7, 0.66, 0.72], null], ['door_open', '문 열림', [0.93, 2.34, 0.9], null], ['door_close', '문 닫힘', [1.01, 1.43, 0.57], null], ['bell', '발차 벨', [0.47, 0.53, 0.26], null],
  ['inside_loop', '열차 안', [0.86, 0.98, 1.0], [24, 27, 22]], ['pass_elevated', '고가 지나감', [0.74, 0.64, 0.67], null], ['pass_bridge', '철교 지나감', [0.7, 0.64, 0.65], null], ['crossing_loop', '건널목', [0.51, 0.54, 0.52], [6.036, 6.036, 6.036]],
  ['bus_stop', '버스 섬', [0.86, 0.47, 0.85], null], ['bus_go', '버스 떠남', [0.79, 0.89, 0.78], null], ['pachinko_loop', '파친코', [0.6, 0.54, 0.54], [11.85, 11.85, 11.85]],
  ['rain_tin_loop', '함석 지붕 비', [0.55, 0.51, 0.53], [14.8, 14.8, 14.8]], ['drip_loop', '처마 물', [1.19, 1.43, 2.02], [18.15, 4.75, 19]], ['river_loop', '강', [0.53, 0.62, 0.63], [13.79, 28.37, 23.2]],
  ['higurashi_loop', '쓰르라미', [0.69, 0.72, 0.76], [20, 20, 20]], ['insects_loop', '풀벌레', [0.56, 0.54, 0.29], [20, 20, 20]], ['crow', '까마귀', [0.39, 0.51, 0.42], null], ['temple_bell', '절 종', [1.15, 0.92, 1.97], null], ['thunder_far', '먼 천둥', [1.26, 1.72, 1.07], null],
  ['step_metal', '철계단', [1, 1, 1, 1, 1, 1], null], // 여섯은 후보가 아니라 번갈아 나는 한 벌
];
const ROW = Object.fromEntries(LIST.map(q => [q[0], q])), ONE = new Set(['step_metal']);

export class More {
  /** S: 거리 소리(sound.js StreetSound) */
  constructor(S) { this.S = S; this.b = new Map(); this.now = null; this.sel = {}; try { this.sel = JSON.parse(localStorage.getItem(PKEY) || '{}') || {}; } catch (e) { /* 저장소를 못 쓰면 1번 */ } }
  /** 고른 번호(1부터) */
  pick(k) { const n = this.sel[k]; return n >= 1 && n <= ROW[k][2].length ? n : 1; }
  /** 후보 k의 n번 소리. 처음 부를 때 읽는다 */
  load(k, n) { const id = k + '_' + n; let p = this.b.get(id); if (!p) { p = { buf: null, ask: (async () => { try { const r = await fetch(new URL(`sounds/cand/${id}.${ONE.has(k) ? 'wav' : 'mp3'}`, this.S.base)); if (!r.ok) throw new Error(r.status); p.buf = await this.S.ctx.decodeAudioData(await r.arrayBuffer()); } catch (e) { console.warn('[소리] 못 읽었다:', id, e.message); } return p.buf; })() }; this.b.set(id, p); } return p; }
  /** 고르는 줄들: [열쇠, 글, 후보 수, 고른 번호] */
  rows() { return LIST.map(([k, t, g]) => [k, t, ONE.has(k) ? 1 : g.length, ONE.has(k) ? 1 : this.pick(k)]); }
  choose(k, n) { this.sel[k] = n; try { localStorage.setItem(PKEY, JSON.stringify(this.sel)); } catch (e) { /* 저장하지 못해도 이번에는 바뀐다 */ } this.changed?.(k); }
  /** 듣던 것을 끈다 */
  hush() { const q = this.now; this.now = null; if (!q) return; const t = this.S.ctx.currentTime; q.g.gain.cancelScheduledValues(t); q.g.gain.setTargetAtTime(0, t, 0.04); for (const s of q.s) try { s.stop(t + 0.3); } catch (e) { /* 이미 끝났다 */ } this.S.duck(1); clearTimeout(q.end); q.off?.(); }
  /** 눌러 듣기: 도시 소리를 낮추고 후보 하나를 그대로 튼다. 되풀이하는 소리는 10초. 끝나면 off() */
  async hear(k, n, off) {
    const S = this.S; this.hush(); if (!S.ctx) await S.start(); const ctx = S.ctx, L = ONE.has(k) ? ROW[k][2].map((_, i) => i + 1) : [n], P = L.map(i => this.load(k, i)); await Promise.all(P.map(p => p.ask)); if (P.some(p => !p.buf)) { off?.(); return; }
    this.hush(); const g = ctx.createGain(), t = ctx.currentTime + 0.03, loop = ROW[k][3]; g.gain.value = 1.3 * (ONE.has(k) ? 1 : ROW[k][2][n - 1]); g.connect(S.lim); let len = 0;
    const s = P.map((p, i) => { const q = ctx.createBufferSource(); q.buffer = p.buf; q.connect(g); if (loop) { q.loop = true; q.loopStart = 0.3; q.loopEnd = 0.3 + loop[n - 1]; q.start(t, 0.3); len = 10; } else { q.start(t + i * 0.42); len = Math.max(len, i * 0.42 + p.buf.duration); } return q; });
    S.duck(0.1); this.now = { s, g, off, k, n, end: setTimeout(() => this.hush(), len * 1000 + 60) };
  }
  /** 철계단 여섯 */
  has6() { let ok = true; for (let i = 1; i <= 6; i++) if (!this.load('step_metal', i).buf) ok = false; return ok; }
  /** 다 읽어 둔 소리인가. 아니면 읽기 시작한다 */
  has(k) { return !!this.load(k, this.pick(k)).buf; }
  at(k) { return AT[k][this.pick(k) - 1]; }
  /** 한 번 나는 소리를 (x 동, h 높이, y 북)에서. at: 녹음의 이 초부터, ref: 이 거리까지는 그대로 들린다 → 손잡이 { p, g, s, end }. 아직 못 읽었으면 null */
  shot(k, bus, lv, x, h, y, { at = 0, ref = 10, roll = 1, rate = 1, n = this.pick(k) } = {}) {
    const b = this.load(k, n).buf; if (!b) return null; if (at > b.duration - 0.2) return {}; const S = this.S, ctx = S.ctx, t = ctx.currentTime, s = ctx.createBufferSource(), g = ctx.createGain(), p = S.spot(ref, roll);
    s.buffer = b; s.playbackRate.value = rate; g.gain.value = at > 0.05 ? 0 : lv * ROW[k][2][n - 1]; if (at > 0.05) g.gain.setTargetAtTime(lv * ROW[k][2][n - 1], t, 0.12); s.connect(g).connect(p).connect(S.bus[bus]); S.put(p, x, h, -y, 0.001); s.start(t, Math.max(0, at)); s.onended = () => p.disconnect(); return { p, g, s, end: t + (b.duration - at) / rate };
  }
  /** 되풀이하는 소리. id마다 하나. lv 0이면 잦아들고 없어진다. pos [동, 높이, 북], 없으면 제자리 */
  bed(id, k, bus, lv, pos = null, { ref = 10, roll = 1, rate = 1, tau = 0.4 } = {}) {
    let o = this.beds.get(id); const S = this.S, ctx = S.ctx, t = ctx.currentTime, n = this.pick(k); if (o && (lv < 0.003 || o.n !== n)) { const q = o; q.g.gain.setTargetAtTime(0, t, tau); q.s.stop(t + tau * 5 + 0.1); q.s.onended = () => q.out.disconnect(); this.beds.delete(id); o = null; } if (lv < 0.003) return;
    const b = this.load(k, n).buf; if (!b) return; if (!o) { const s = ctx.createBufferSource(), g = ctx.createGain(), p = pos ? S.spot(ref, roll) : null, len = ROW[k][3][n - 1]; s.buffer = b; s.loop = true; s.loopStart = 0.3; s.loopEnd = 0.3 + len; g.gain.value = 0; s.connect(g); if (p) { g.connect(p).connect(S.bus[bus]); S.put(p, pos[0], pos[1], -pos[2], 0.001); } else g.connect(S.bus[bus]); s.start(t, 0.3 + Math.random() * (len - 0.5)); o = { s, g, p, n, out: p || g }; this.beds.set(id, o); }
    o.g.gain.setTargetAtTime(lv * ROW[k][2][n - 1], t, tau); if (o.p && pos) S.put(o.p, pos[0], pos[1], -pos[2], 0.1); if (rate !== 1) o.s.playbackRate.setTargetAtTime(rate, t, 0.3); }
  /** 1초에 20번(sound.js frame). E: { city, gen, weather, day, sim } */
  frame(el, t, P, T, E) {
    if (!E) return; this.beds ||= new Map(); this.slow = (this.slow || 0) + el; const tick = this.slow > 0.5; if (tick) this.slow = 0; if (T) this.trains(t, P, T, E); if (this.S.under) { for (const id of [...this.beds.keys()]) if (id !== 'in') this.quiet(id); return; }
    this.buses(t, P); if (tick) this.around(t, P, E); }
  quiet(id) { const o = this.beds.get(id); if (!o) return; const t = this.S.ctx.currentTime; o.g.gain.setTargetAtTime(0, t, 0.4); o.s.stop(t + 2.2); o.s.onended = () => o.out.disconnect(); this.beds.delete(id); }
  /** 이 편성의 녹음이 나는 중인가(그동안은 만든 굴러가는 소리를 줄인다) */
  covers(id) { const o = this.tr?.get(id), t = this.S.ctx.currentTime; return !!o && (o.mine || [o.arr, o.dep, o.pass].some(q => q && q.end > t + 1)); }
  trains(t, P, T, E) {
    const A = T.sim, O = (this.tr ||= new Map()), live = new Set(), on = E.sim.ride?.on, S = this.S; if (!A?.clock) return; let inn = 0, rate = 1;
    for (const q of T.list) {
      if (q.d > 320) continue; const i = Math.floor(q.id / 1000), m = Math.floor((q.id % 1000) / 100), j = q.id % 100, L = A.line(i), p = L.pairs.find(z => z.m === m); if (!p) continue; live.add(q.id); let o = O.get(q.id); if (!o) { O.set(q.id, (o = {})); for (const k of ['arrive', 'depart', 'door_open', 'door_close', 'bell', 'pass_elevated']) this.has(k); }
      const z = A.V.proj(i, P.x, P.y); if (!z) continue; const c = A.clock(L, p, j, T.t9, z[1]), mine = (o.mine = !!on && on.i === i && on.pr?.m === m && on.j === j), leg = c.run ? 'r' + c.start + c.dir : 's' + c.end; if (o.leg !== leg) { o.leg = leg; if (c.run) o.arr = o.pass = null; else o.open = o.bell = o.close = o.dep = null; }
      const a = q.cars.reduce((u, v) => (v[5] < u[5] ? v : u)), X = a[3], Y = a[4], H = a[1][1] + 1, by = s => Math.abs(z[1] - s) < L.half + 70 && z[0] < 100, go = (k, lv, at, ref, r = 1) => this.shot(k, 'train', lv, X, H, Y, { at, ref, roll: r }), F = o.arr || {}, D = o.dep || {}, G = o.pass || {};
      if (mine) { inn = Math.min(1, q.v / 13) ** 0.7; rate = 0.82 + (0.3 * q.v) / 22; }
      if (c.run) { const end = by(c.end), beg = by(c.start) && c.from < 30, Ta = this.at('arrive'), kp = this.over(E, i, z[1]) ? 'pass_bridge' : 'pass_elevated', Tp = this.at(kp);
        if (!o.arr && end && !mine && c.to < Ta && c.to > 0.5) o.arr = go('arrive', 2.2, Ta - c.to, 14); if (!o.dep && beg && !mine && c.from < 9) o.dep = go('depart', 2.5, this.at('depart') + c.from, 12);
        if (!o.pass && !end && !beg && !mine && z[0] < 140 && c.by !== null && c.by < Tp && c.by > -1.5) o.pass = go(kp, 2.6, Tp - c.by, 22, 0.9);
      } else { const near = mine || (by(c.end) && q.d < 45); if (near) { const Tb = this.at('bell'); if (!o.open && c.w > 1.1) o.open = c.w < 4 ? go('door_open', 2.4, 0, 8) : {}; if (!o.bell && c.left < 4.4 + Tb) o.bell = c.left > 4.4 ? go('bell', 2.4, 0, 16) : {}; if (!o.close && c.left < 4.2) o.close = c.left > 2.5 ? go('door_close', 2.4, 0, 8) : {}; } if (!o.dep && !mine && by(c.end) && c.left < this.at('depart')) o.dep = go('depart', 2.5, this.at('depart') - c.left, 12); }
      for (const h of [F, D, G]) if (h.p && h.end > t) S.put(h.p, X, H, -Y, 0.08); }
    for (const id of O.keys()) if (!live.has(id)) O.delete(id); this.bed('in', 'inside_loop', 'cabin', 0.5 * inn, null, { rate, tau: 0.25 });
    const r = T.ring && T.ring.d < 170 ? T.ring : null; this.bed('x', 'crossing_loop', 'train', r ? 2.0 : 0, r && [r.x, r.h || 3, r.y], { ref: 6, roll: 1.1, tau: 0.04 }); }
  /** 내 앞의 선로가 강을 건너는 철교인가 */
  over(E, i, s) { if (this.S.under) return false; const k = i + ',' + Math.round(s / 20); if (this.ov?.k === k) return this.ov.v; const p = E.gen.V?.at?.(i, s), b = p && E.gen.C.bank(p[0], p[1]); this.ov = { k, v: !!b && b.d < b.half - 5 }; return this.ov.v; }
  /** 버스: 정류장에 다가와 서는 소리는 녹음 속에서 멈추는 순간이 진짜로 서는 순간에 오게 */
  buses(t, P) {
    const tr = this.S.traffic, O = (this.bs ||= new Map()), live = new Set(); if (!tr?.cars) return;
    for (const c of tr.cars) { if (c.kind !== 'bus') continue; const d = Math.hypot(c.x - P.x, c.y - P.y); if (d > 110) continue; live.add(c.id); let o = O.get(c.id); if (!o) { O.set(c.id, (o = { hold: !!c.hold })); this.has('bus_stop'); this.has('bus_go'); } const go = (k, lv, at) => this.shot(k, 'car', lv, c.x, (c.z || 0) + 1, c.y, { at, ref: 7, roll: 1.1 }), Ts = this.at('bus_stop');
      if (!c.hold && !o.stop && c.dec?.go && c.last !== c.dec.id && tr.stopAhead && c.leg) { const z = tr.stopAhead(c, c.leg); if (z && z.q.id === c.dec.id && z.d < 45) { const T = c.v > 0.6 ? (1.8 * Math.max(0, z.d)) / c.v : 1; if (T < Ts) o.stop = go('bus_stop', 1.2, Ts - T); } }
      if (c.hold && !o.hold) { o.hold = true; if (!o.stop) o.stop = go('bus_stop', 1.2, Ts); } else if (!c.hold && o.hold) { o.hold = false; o.stop = null; o.go = go('bus_go', 1.2, this.at('bus_go')); }
      for (const h of [o.stop, o.go]) if (h && h.p && h.end > t) this.S.put(h.p, c.x, (c.z || 0) + 1, -c.y, 0.08); }
    for (const id of O.keys()) if (!live.has(id)) O.delete(id); }
  /** 1초에 두 번: 지붕, 처마, 강, 풀밭, 까마귀, 절 종, 천둥 */
  around(t, P, E) {
    const { city, gen, weather: W, day, sim } = E, h = ((day.clock % 24) + 24) % 24, rain = W.w, { x, y } = P, H = sim.groundY || 0, R = Math.random, far = (d0, d1) => { const a = R() * 6.2832, d = d0 + R() * (d1 - d0); return [x + Math.cos(a) * d, y + Math.sin(a) * d]; };
    this.bed('tin', 'rain_tin_loop', 'rain', (city.covers || []).some(c => c[6] && segD(c, x, y) < c[4]) ? 1.1 * rain : 0); this.metal = city.bridgesAt ? city.bridgesAt(x, y).some(b => b.ground(x, y, H) !== null) : false;
    const S = [...city.ds.values()].filter(d => d.level === 'full' && d.data && city.dist(d.i, d.j, x, y) < 90), tail = rain < 0.1 && W.wet > 0.55 ? 0.6 * sm(0.55, 0.9, W.wet) : 0, dl = Math.max(0.7 * Math.min(1, rain * 2), tail); let eave = null;
    if (dl > 0.02) for (const d of S) for (const q of d.data.doors || []) { const e = Math.hypot(q.p0[0] - x, q.p0[1] - y); if (e < 7 && (!eave || e < eave[0]) && Math.abs(Math.sin(q.p0[0] * 12.9 + q.p0[1] * 78.2)) < 0.45) eave = [e, q.p0]; }
    this.bed('drip', 'drip_loop', 'rain', eave ? dl * (1 - eave[0] / 7.5) : 0, eave && [eave[1][0], H - 1.2, eave[1][1]], { ref: 1.6, roll: 1.2, tau: 0.5 });
    const b = gen.C?.bank(x, y), wd = b ? Math.max(0, Math.abs(b.d - b.side * gen.C.shift(b.r, b.s)) - RW[gen.C.riv[b.r].type]) : 1e9; this.bed('river', 'river_loop', 'nature', wd < 90 ? 1.3 * (1 - wd / 90) ** 2 : 0, null, { tau: 1 });
    // 풀벌레는 공원·절·빈터·풀 둔치에서만(2026-12-28 23:41, 예오스: 밤에 어딜 가나 풀벌레 소리가 계속 나는 게 이상하다. 전에는 가로수만 있어도 났다). 우는 벌레는 거의 풀밭에 살고, 8~9월에 가장 많고 초여름에는 적다
    //   (교토부 https://www.pref.kyoto.jp/biodic/news/documents/nakumushi_a5.pdf). 지금은 장마철(6월)이라 셋에 하나쯤의 풀밭에서만, 작게, 울다 쉬다 한다. 가까이 걸어가면 그친다. 쓰르라미는 나무가 우거진 공원·절·신사에서만. 수와 길이는 Claude가 정했다
    const dry = 1 - sm(0.05, 0.3, rain), near = k => { let b9 = null; for (const d of S) for (const q of d.data.snd?.at || []) { if (!(q[0] === 'wood' || (k === 'grass' && q[0] === 'grass')) || (k === 'grass' ? Math.abs(Math.sin(q[1] * 12.9 + q[2] * 78.2)) > 0.5 : q[3] < 16)) continue; const e = Math.max(0, Math.hypot(q[1] - x, q[2] - y) - 0.8 * q[3]); if (!b9 || e < b9.e) b9 = { e, q }; } return b9; };
    const hi = Math.max(sm(17.4, 18, h) * (1 - sm(18.9, 19.4, h)), sm(3.9, 4.3, h) * (1 - sm(4.9, 5.3, h))) * dry, ni = Math.max(sm(18.9, 20, h), 1 - sm(3.6, 4.4, h)) * (1 - 0.85 * sm(0.05, 0.4, rain)), wood = hi > 0.02 ? near('wood') : null, bankG = b && gen.C.riv[b.r].type === '다마강형' && wd < 45; let gr = ni > 0.02 ? near('grass') : null; if (bankG && (!gr || gr.e > 6)) gr = { e: 6, q: ['bank', x, y, 0] };
    this.bed('hig', 'higurashi_loop', 'nature', wood && wood.e < 90 ? 0.9 * hi * (1 - wood.e / 92) ** 1.3 : 0, wood && [wood.q[1], H + 7, wood.q[2]], { ref: 25, roll: 0.6, tau: 2 });
    { const mv = Math.hypot(x - (this.px ?? x), y - (this.py ?? y)); this.px = x; this.py = y; if (gr && gr.e < 1.5 && mv > 0.4) { this.insOn = false; this.insT = t + 7 + 8 * R(); } else if (t > (this.insT || 0)) { this.insOn = !this.insOn; this.insT = t + (this.insOn ? 14 + 22 * R() : 10 + 24 * R()); } }
    this.bed('ins', 'insects_loop', 'nature', gr && gr.e < 26 && this.insOn ? 0.4 * ni * (1 - gr.e / 28) ** 1.4 : 0, gr && [gr.q[1], H, gr.q[2]], { ref: 12, roll: 0.7, tau: 1.2 });
    // 까마귀: 새벽과 저녁. 한 마리가 한두 번에서 세 번
    const cr = Math.max(sm(4.4, 5, h) * (1 - sm(6.8, 7.6, h)), sm(16, 16.8, h) * (1 - sm(18.6, 19.2, h))) * (1 - 0.7 * sm(0.2, 0.6, rain)); if (cr > 0.05 && t > (this.crowT || 0)) { if (this.crowT) { const [a, c] = far(35, 110), r = 0.94 + 0.12 * R(), n = 1 + Math.floor(R() * 2.4); for (let k = 0; k < n; k++) setTimeout(() => this.shot('crow', 'nature', 1.6 * cr, a, H + 16, c, { ref: 30, rate: r * (0.985 + 0.03 * R()) }), k * (900 + 500 * R())); } else this.has('crow'); this.crowT = t + 22 + (60 * R()) / Math.max(0.3, cr); }
    // 절 종: 아침 6시와 저녁 6시에 세 번. 가까운 절의 종루, 없으면 절이 모인 데(1.6km까지)
    const was = this.h9; this.h9 = h; if (Math.abs(h - 5.9) < 0.25 || Math.abs(h - 17.9) < 0.25) this.has('temple_bell'); if (was !== undefined && h - was < 0.4) for (const T of [6, 18]) if (was < T && h >= T) { const q = this.temple(x, y, S, gen.seed || 0, city); if (q) { const lv = 1.5 * Math.max(0.12, 1 - q[2] / 1700) ** 1.5, m = Math.min(q[2], 260) / (q[2] || 1); [0, 21, 42].forEach(k => setTimeout(() => this.shot('temple_bell', 'far', lv, x + (q[0] - x) * m, H + 4, y + (q[1] - y) * m, { ref: 150, roll: 0.7 }), k * 1000)); } }
    if (rain > 0.4 && W.mm > 4) { if (!this.thT) { this.thT = t + 20 + 60 * R(); this.has('thunder_far'); } else if (t > this.thT) { const [a, c] = far(300, 500); this.shot('thunder_far', 'far', 1.1 + 0.7 * R(), a, H + 200, c, { ref: 400, rate: 0.9 + 0.15 * R() }); this.thT = t + 60 + 160 * R(); } } else this.thT = 0;
    // 파친코: 문 연 동안 유리 앞 30m
    for (const l of this.S.pachi || []) { const dx = l.b[0] - l.a[0], dy = l.b[1] - l.a[1], u = Math.max(0, Math.min(1, ((x - l.a[0]) * dx + (y - l.a[1]) * dy) / (dx * dx + dy * dy || 1))), a = l.a[0] + dx * u, c = l.a[1] + dy * u, e = Math.hypot(a - x, c - y); this.bed('p' + Math.round(l.a[0]) + ',' + Math.round(l.a[1]), 'pachinko_loop', 'shop', e < 30 && nowOpen(l.hr) ? 0.9 * (1 - e / 32) : 0, [a, H - 0.2, c], { ref: 5, roll: 1.1 }); }
    for (const id of [...this.beds.keys()]) if (id[0] === 'p' && !(this.S.pachi || []).some(l => id === 'p' + Math.round(l.a[0]) + ',' + Math.round(l.a[1]))) this.quiet(id); }
  temple(x, y, S, seed, city) { let b = null; for (const d of city.ds.values()) for (const q of d.data?.snd?.at || []) if (q[0] === 'bell') { const e = Math.hypot(q[1] - x, q[2] - y); if (!b || e < b[2]) b = [q[1], q[2], e]; } if (b) return b; for (let r = 150; r <= 1600; r += 145) for (let k = 0; k < 16; k++) { const a = (k / 16) * 6.2832, u = x + Math.cos(a) * r, v = y + Math.sin(a) * r; if (templeTown(u, v, seed)) return [u, v, r]; } return null; }
}
