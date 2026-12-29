// 거리 소리(러프). 소리 조각은 sounds/(출처.txt). 녹음 한 덩어리를 트는 게 아니라 조각을 따로 틀어서 자리와 움직임에 맞춘다.
// - 비·우산·먼 도시: 늘 깔린다. 발소리: 걸음 박자(gait.ph)가 한 걸음 넘어갈 때. 가게: 찻집·식당 앞에서만 새어 나온다. 차: 실제로 지나가는 차의 자리와 속도.
// - 브라우저는 누르기 전에는 소리를 못 낸다. 화면을 처음 누르거나 키를 누를 때 시작한다.
// - 마우스가 풀려 있을 때 왼쪽에 크기 조절 판이 보인다. M은 끄고 켜기. ?sound=0이면 아예 안 켠다. ?pos=로 열면 소리가 없다.
// 크기 기본값, 조절 판의 모양, M 키는 Claude가 정했다(예오스 결정 아님). Claude는 소리를 들을 수 없어서 예오스가 듣고 맞춘다.
import { shopKind } from './buildings/rooms.js';
import { nowOpen, LIFE_U } from './life.js';
import { More } from './sound90.js'; // 열차·버스·강·저녁(2026-12-28)

// 「자전거 소리」 녹음(2026-12-12): Freesound 719482 Rudmer_Rotteveel(페달·굴러감), 160160 unfa(브레이크: 젖은 아스팔트를 긁는 소리), 둘 다 CC0. 클립마다 [평균 크기를 맞추는 곱, 녹음할 때의 속도 m/s(재생 속도 = 지금 속도 / 이 값)]. 속도는 프리휠 딸깍 간격으로 어림했다(Claude)
const PUSH_G = 0.45; // 「자전거 하차」 끄는 동안 굴러가는 소리(느린 프리휠 토막)의 크기 배수. 걷는 속도라 재생 속도는 0.5배쯤이다. Claude가 정했고 들어 보지 못했다
const BIKE = ['bike_pedal', 'bike_coast_fast', 'bike_coast_slow', 'bike_stop'], BK = { bike_pedal: [1.53, 6.5], bike_coast_fast: [0.6, 7.0], bike_coast_slow: [1.06, 2.8], bike_brake: [0.17] }; // bike_brake: 예오스가 자른 것이 전 토막보다 4.9dB 커서 그만큼 줄였다
const DB = d => 10 ** (d / 20), LOOP = { rain_street: 24, rain_umbrella: 24, city: 24, cafe: 24, car_wet: 12, car_engine: 12, cab_rain: 24, cab_rain_light: 24 };
const CAB = ['cab_rain.mp3', 'cab_rain_light.mp3', 'cab_wiper1.wav', 'cab_wiper2.wav', 'cab_wiper3.wav'], WIPER_G = 0.5; // 「차 안 시점」 처음 탈 때 읽는 소리, 와이퍼 크기
// 이름, 화면 글, 기본 크기(조절 판의 100%)
const BELOW = new Set(['train', 'step', 'cabin']); // 땅 밑에서도 들리는 것
export const CH = [['cross', '횡단보도', DB(-9)], ['rain', '비', DB(-3)], ['umbrella', '우산에 떨어지는 비', DB(-5)], ['city', '먼 도시', DB(-6)], ['step', '발소리', DB(-17)], ['shop', '가게', DB(1)], ['car', '차', DB(-1)], ['bike', '자전거', DB(-8)], ['hum', '자판기·형광등', DB(-4)], ['far', '먼 소리', DB(-6)], ['train', '열차', DB(-7)], ['cabin', '차 안', DB(1)], ['nature', '강·벌레·새', DB(-8)]];
const SHOP_FAR = 10, CAR_FAR = 45, CAR_N = 5, KEY = 'dusk.sound';
// 「소리 묶음」(2026-12-15, 예오스: 소리가 계속 늘어나니 채널을 다 늘어놓지 않는다. 묶음 나누기는 Claude 제안). 묶음 크기(vol.g_이름)를 채널 크기에 곱한다.
//   새 소리(CH)를 더하면 여기서 묶음도 정한다. 묶음이 없는 채널은 곱하지 않는다(1).
export const GROUPS = [['weather', '날씨', ['rain', 'umbrella']], ['street', '거리', ['cross', 'shop', 'car', 'hum', 'train']], ['far', '멀리', ['city', 'far', 'nature']], ['me', '나', ['step', 'bike', 'cabin']]];
const GROUP_OF = Object.fromEntries(GROUPS.flatMap(([g, , ks]) => ks.map(k => [k, g])));
// 「생활 소리」(2026-12-12, 예오스가 이어샷 결과에서 고름. 이어샷으로 만든 소리, 출처.txt): 자판기 웅웅(자판기 줄 앞 7m 안), 형광등 지직(편의점 유리 앞 6m 안, 작게),
//   먼 셔터(25~130m 떨어진 가게의 셔터가 정말로 움직일 때 그 자리에서, 1~3분에 한 번까지. 2026-12-28. 전에는 정해 둔 시간대에 아무 방향에서). 벨(bike_bell)은 내일 넣을 자전거 탄 행인용으로 받아만 둔다.
//   거리·크기·간격·시간대는 Claude가 정했다(들어 보지 못했다)
const HUM = { vend: ['vending_hum', 7, 1.0], konbini: ['fluorescent', 6, 0.45] }, EXTRA = ['vending_hum', 'fluorescent', 'shutter_far'];

export class StreetSound {
  constructor({ base, lights, traffic, signal, junction, late = null, panel = true }) { this.late = late; /* late(x, y): 역 앞인가(횡단보도 소리가 늦게까지 울린다) */
    this.base = base; this.more = new More(this); this.traffic = traffic; this.signal = signal; this.junction = junction; this.callT = 0; this.callN = 0; this.ctx = null; this.ready = false;
    this.shops = lights.filter(l => l.kind === 'shop' && [0, 4, 8].includes(shopKind(l.key))).map(l => ({ a: l.a, b: l.b, hr: l.hr || 0, on: null })); // 찻집, 식당
    this.hums = lights.filter(l => HUM[l.kind]).map(l => ({ a: l.a, b: l.b, k: l.kind, hr: l.hr || 0, on: null })); this.shutT = 0; this.rolls = lights.filter(l => l.roll && l.hr); this.pachi = lights.filter(l => l.snd === 'pachi');
    this.cars = new Map(); this.step = null; this.lastStep = -1; this.umbOn = 1; this.rainLv = 1; this.foot = 1; this.t = 0;
    this.vol = { all: 1, mute: false }; for (const [k] of CH) this.vol[k] = 1; for (const [g] of GROUPS) this.vol['g_' + g] = 1;
    try { Object.assign(this.vol, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* 저장소를 못 쓰면 기본값 */ }
    const go = () => { removeEventListener('pointerdown', go, true); removeEventListener('keydown', go, true); this.start(); };
    addEventListener('pointerdown', go, true); addEventListener('keydown', go, true);
    for (const n of ['touchend', 'click']) addEventListener(n, () => { if (!this.ctx) this.start(); else if (this.ctx.state !== 'running' && !document.hidden) this.ctx.resume(); }, true); // 아이폰은 손을 뗄 때만 소리를 허락한다
    addEventListener('keydown', e => { if (e.code === 'KeyM' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) { this.vol.mute = !this.vol.mute; this.apply(); } });
    document.addEventListener('visibilitychange', () => { if (this.ctx) document.hidden ? this.ctx.suspend() : this.ctx.resume(); });
    if (panel) this.panel(); // 「UI」 4단계(2026-12-15): PC는 ui/panels.js의 소리 판, 폰은 이 판(5단계에서 바꾼다)
  }
  async start() {
    const C = window.AudioContext || window.webkitAudioContext; if (!C || this.ctx) return;
    const ctx = this.ctx = new C(); ctx.resume();
    const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -8; lim.ratio.value = 12; lim.knee.value = 4; lim.attack.value = 0.003; lim.release.value = 0.15; lim.connect(ctx.destination); this.lim = lim; // 여러 소리가 겹쳐도 찢어지지 않게
    this.master = ctx.createGain(); this.master.gain.value = 0; this.master.connect(lim);
    this.bus = {}; this.muf = ctx.createBiquadFilter(); this.muf.type = 'lowpass'; this.muf.frequency.value = 20000; this.muf.Q.value = 0.4; this.mufG = ctx.createGain(); this.muf.connect(this.mufG).connect(this.master); // 「차 안 시점」 바깥 소리는 모두 이 문을 지난다. 차 안이면 먹먹하고 작게
    for (const [k] of CH) { this.bus[k] = ctx.createGain(); this.bus[k].connect(k === 'cabin' ? this.master : this.muf); }
    const names = [...Object.keys(LOOP).filter(n => !n.startsWith('cab_')).map(n => n + '.mp3'), ...[1, 2, 3, 4, 5, 6].flatMap(i => [`step${i}.wav`, `puddle${i}.wav`]), ...BIKE.map(n => n + '.wav'), ...EXTRA.map(n => n + '.wav')];
    this.buf = {};
    await Promise.all(names.map(async n => {
      try { const r = await fetch(new URL('sounds/' + n, this.base)); if (!r.ok) throw new Error(r.status); this.buf[n.split('.')[0]] = await ctx.decodeAudioData(await r.arrayBuffer()); } catch (e) { console.warn('[소리] 못 읽었다:', n, e.message); }
    }));
    for (const [n, k] of [['rain_street', 'rain'], ['rain_umbrella', 'umbrella'], ['city', 'city']]) this.loop(n)?.connect(this.bus[k]);
    this.ready = true; this.apply(1.5);
  }
  /** 눌러 듣는 동안 도시 소리를 낮춘다(sound90.js). k: 남기는 몫 */
  duck(k) { this.dk = k; if (this.ready) this.master.gain.setTargetAtTime(this.vol.mute ? 0 : 1.2 * this.vol.all * k, this.ctx.currentTime, 0.12); }
  loop(name, at = Math.random()) {
    const b = this.buf[name]; if (!b) return null;
    const s = this.ctx.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = 0.3; s.loopEnd = 0.3 + LOOP[name]; s.start(0, 0.3 + at * (LOOP[name] - 1)); return s;
  }
  spot(ref, roll) { const p = this.ctx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = ref; p.rolloffFactor = roll; return p; }
  put(node, x, y, z, tau = 0.03) { const t = this.ctx.currentTime; if (node.positionX) { node.positionX.setTargetAtTime(x, t, tau); node.positionY.setTargetAtTime(y, t, tau); node.positionZ.setTargetAtTime(z, t, tau); } else node.setPosition(x, y, z); }
  apply(tau = 0.08) {
    if (this.ready) { const t = this.ctx.currentTime; this.master.gain.setTargetAtTime(this.vol.mute ? 0 : 1.2 * this.vol.all * (this.dk ?? 1), t, tau); for (const [k, , g] of CH) this.bus[k].gain.setTargetAtTime((this.under && !BELOW.has(k) ? 0.03 : 1) * g * this.vol[k] * (GROUP_OF[k] ? this.vol['g_' + GROUP_OF[k]] ?? 1 : 1) * (k === 'umbrella' ? (this.cabin ? 0 : this.umbOn) * this.rainLv : k === 'rain' ? (this.cabin && this.cabN?.rain ? 0 : this.rainLv) * (1 - 0.8 * (this.ind || 0)) : 1), t, 0.08); }
    try { localStorage.setItem(KEY, JSON.stringify(this.vol)); } catch (e) { /* 저장하지 못해도 소리는 난다 */ }
    this.draw?.();
  }
  /** 「날씨」 비 세기(0~1)에 따라 빗소리와 우산 소리를 줄이고 키운다. 조금씩 바뀔 때만 다시 건다. */
  /** 우리 집 현관 안(home.js): 안으로 들어갈수록 비가 먹먹하다. d 0 밖 ~ 1 안 */
  setIndoor(d) { if (Math.abs(d - (this.ind || 0)) < 0.02 && (d > 0 || !this.ind)) return; this.ind = d; this.apply(0.15); }
  setRain(w) { if (Math.abs(w - this.rainLv) < 0.01 && (w > 0 || this.rainLv === 0)) return; this.rainLv = w; this.apply(0.4); }
  /** 「무한 걷기」 구간이 바뀌면 소리 나는 가게를 바꾼다. 계속 있는 가게는 소리를 이어 간다. */
  setShops(lights) {
    const key = s => s.a[0].toFixed(2) + ',' + s.a[1].toFixed(2), old = new Map(this.shops.map(s => [key(s), s]));
    this.shops = lights.filter(l => l.kind === 'shop' && [0, 4, 8].includes(shopKind(l.key))).map(l => old.get(key(l)) || { a: l.a, b: l.b, hr: l.hr || 0, on: null }); this.rolls = lights.filter(l => l.roll && l.hr); this.pachi = lights.filter(l => l.snd === 'pachi'); // rolls: 셔터가 있는 가게
    const keep = new Set(this.shops); for (const s of old.values()) if (!keep.has(s) && s.on) { s.on.src.stop(); s.on.p.disconnect(); s.on = null; }
    const oldH = new Map(this.hums.map(s => [key(s), s]));
    this.hums = lights.filter(l => HUM[l.kind]).map(l => oldH.get(key(l)) || { a: l.a, b: l.b, k: l.kind, hr: l.hr || 0, on: null });
    const keepH = new Set(this.hums); for (const s of oldH.values()) if (!keepH.has(s) && s.on) { s.on.src.stop(); s.on.p.disconnect(); s.on = null; }
  }
  /** 「횡단보도 소리」(2026-12-11, 예오스: 일본 특유의 횡단보도 소리가 없다). 녹음이 아니라 여기서 만든 소리다.
   *  보행 신호가 초록인 동안(깜빡이기 전까지) 건널목 양쪽 끝에서 번갈아 운다(鳴き交わし).
   *  큰길을 건너는 건널목은 '피요', 옆길을 건너는 건널목은 '깟코'. 어느 쪽에 무엇을 붙일지, 음 높이·길이·간격은 Claude가 정했다. */
  crossing(player) {
    if (!this.signal || !this.junction) return; const h = this.clock ?? 12; if (h >= 22 || h < 7) { this.callT = 0; return; } // 밤에는 안 울린다(2026-12-28). 실제로 7~8시부터 19~20시까지가 많고 역 앞은 22시까지다(사이타마·홋카이도 경찰의 목록)
    const ctx = this.ctx, now = ctx.currentTime, s = this.signal(), j = this.junction(player.x, player.y);
    if (!j || Math.hypot(player.x - j[0], player.y - j[1]) > 70) return;
    if (h >= 20 && this.late && !this.late(j[0], j[1])) { this.callT = 0; return; }
    const mainG = s.cross === 'g' && s.left > 4, sideG = s.main === 'g' && s.left > 4; // 큰길을 건너는 사람은 옆길 신호를 따른다
    if (!mainG && !sideG) { this.callT = 0; return; }
    if (!this.callT) this.callT = now + 0.05;
    while (this.callT < now + 0.25) {
      const k = this.callN++ % 2;
      if (mainG) for (const sy of [-1, 1]) { const y = j[1] + sy * 5.75, x = (k ? 1 : -1) * 5.3; this.piyo(this.callT, x, y, k); }
      else for (const sx of [-1, 1]) { const x = j[0] + sx * 5.75, y = j[1] + (k ? 1 : -1) * 5.3; this.cuckoo(this.callT, x, y, k); }
      this.callT += mainG ? 0.8 : 1.1;
    }
  }
  tone(at, x, y, segs, wave = 'sine') {
    const ctx = this.ctx, p = this.spot(4, 1.4); this.put(p, x, 3.0, -y, 0.001); p.connect(this.bus.cross);
    for (const [t0, dur, f0, f1, g] of segs) {
      const o = ctx.createOscillator(), v = ctx.createGain(); o.type = wave;
      o.frequency.setValueAtTime(f0, at + t0); o.frequency.exponentialRampToValueAtTime(f1, at + t0 + dur);
      v.gain.setValueAtTime(0, at + t0); v.gain.linearRampToValueAtTime(g, at + t0 + 0.008); v.gain.setValueAtTime(g, at + t0 + dur - 0.02); v.gain.linearRampToValueAtTime(0, at + t0 + dur);
      o.connect(v).connect(p); o.start(at + t0); o.stop(at + t0 + dur + 0.02);
    }
    setTimeout(() => p.disconnect(), (at - this.ctx.currentTime + 1.5) * 1000);
  }
  /** 피요: 짧게 내려가는 새소리 두 번(한쪽은 '피요', 맞은편은 '피요피요') */
  piyo(at, x, y, k) { const one = t => [[t, 0.07, 3100, 2400, 0.5], [t + 0.09, 0.1, 2700, 1900, 0.45]]; this.tone(at, x, y, k ? [...one(0), ...one(0.26)] : one(0)); }
  /** 깟코: 높은음 짧게, 낮은음 길게(한쪽은 '깟코', 맞은편은 '깟깟코') */
  cuckoo(at, x, y, k) { const a = [[0, 0.13, 1180, 1170, 0.5]], b = t => [[t, 0.32, 930, 920, 0.45]]; this.tone(at, x, y, k ? [...a, [0.2, 0.12, 1180, 1170, 0.5], ...b(0.4)] : [...a, ...b(0.2)]); }
  /** 지하철역(sub/world.js): 거리의 소리는 거의 안 들리고 발소리와 열차만 남는다. 역의 소리(방송·개찰)는 아직 없다 */
  setUnder(on) { this.under = on ? 1 : 0; this.apply(0.4); }
  /** 열차 안(player/ride.js): 바깥 소리는 먹먹해지고, 문이 열린 동안은 다시 트인다. f(): 타고 있는 칸. 세기는 Claude가 정했고 들어 보지 못했다 */
  setTrain(f) { this.trainIn = f; if (!f && this.ready) { const t = this.ctx.currentTime; this.muf.frequency.setTargetAtTime(20000, t, 0.1); this.mufG.gain.setTargetAtTime(1, t, 0.1); } }
  /** 「차 안 시점」(2026-12-16, 예오스: 차 안에서 들리는 빗소리가 킥이다). 바깥 소리를 먹먹하게 하고, 지붕에 떨어지는 비와 엔진을 안에서 들려준다.
   *  빗소리는 실제 차 운전석에서 양쪽 귀 자리로 녹음한 것(예오스가 고름, 출처.txt). 약한 비와 굵은 비 두 토막을 비 세기에 따라 섞는다. 파일은 처음 탈 때 읽는다.
   *  크기와 바깥 소리를 깎는 높이는 Claude가 정했고 들어 보지 못했다 */
  setCabin(on) {
    this.cabin = on; if (!this.ready) return; const ctx = this.ctx, t = ctx.currentTime; this.muf.frequency.setTargetAtTime(on ? 520 : 20000, t, on ? 0.12 : 0.05); this.mufG.gain.setTargetAtTime(on ? 0.6 : 1, t, 0.12); this.apply(); if (on) this.loadCab();
    if (on && !this.cabN) {
      const N = (this.cabN = { out: ctx.createGain(), hard: ctx.createGain(), soft: ctx.createGain(), eng: ctx.createGain(), src: [] }); N.hard.gain.value = N.soft.gain.value = N.eng.gain.value = 0; for (const k of ['hard', 'soft', 'eng']) N[k].connect(N.out); N.out.connect(this.bus.cabin);
      N.e = this.loop('car_engine'); if (N.e) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 240; N.e.connect(f).connect(N.eng); N.src.push(N.e); }
    } else if (!on && this.cabN) { const N = this.cabN; this.cabN = null; N.out.gain.setTargetAtTime(0, t, 0.08); for (const s of N.src) s.stop(t + 0.6); setTimeout(() => N.out.disconnect(), 900); }
  }
  loadCab() { return (this.cabLoad ||= Promise.all(CAB.map(async n => { try { const r = await fetch(new URL('sounds/' + n, this.base)); if (!r.ok) throw new Error(r.status); this.buf[n.split('.')[0]] = await this.ctx.decodeAudioData(await r.arrayBuffer()); } catch (e) { console.warn('[소리] 못 읽었다:', n, e.message); } }))); }
  /** 차 안: 비 세기와 속도에 맞춘다 */
  cabFrame(t) {
    const N = this.cabN, v = this.cabV || 0, w = this.rainLv, k = Math.max(0, Math.min(1, (w - 0.25) / 0.6));
    if (!N.rain && this.buf.cab_rain && this.buf.cab_rain_light) { N.rain = true; this.apply(0.4); /* 차 안 빗소리가 나기 시작하면 바깥 빗소리는 끈다 */ for (const [n, g] of [['cab_rain', N.hard], ['cab_rain_light', N.soft]]) { const s = this.loop(n); s.connect(g); N.src.push(s); } }
    N.hard.gain.setTargetAtTime(Math.sin((k * Math.PI) / 2), t, 0.3); N.soft.gain.setTargetAtTime(Math.cos((k * Math.PI) / 2) * Math.min(1, w * 4), t, 0.3);
    N.eng.gain.setTargetAtTime(0.35 + 0.3 * Math.min(1, v / 8), t, 0.2); N.e?.playbackRate.setTargetAtTime((0.75 + 0.07 * v) * (this.cabPitch || 1), t, 0.25);
  }
  /** 깜빡이 딸깍(2026-12-17). 켜질 때와 꺼질 때 높이가 조금 다르다. 만든 소리이고 Claude는 들어 보지 못했다 */
  relay(on) { const N = this.cabN; if (!N) return; const x = this.ctx, t = x.currentTime, o = x.createOscillator(), g = x.createGain(), f = x.createBiquadFilter(); o.type = 'square'; o.frequency.setValueAtTime(on ? 1900 : 1450, t); o.frequency.exponentialRampToValueAtTime(on ? 700 : 520, t + 0.012); f.type = 'bandpass'; f.frequency.value = on ? 1700 : 1300; f.Q.value = 1.2; g.gain.setValueAtTime(0.05, t); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.03); o.connect(f).connect(g).connect(N.out); o.start(t); o.stop(t + 0.04); }
  /** 와이퍼가 한 번 왕복한다(fx/cabglass.js가 쓸기 시작할 때 부른다). 녹음 세 번을 번갈아: 0.6초에 꼭대기, 1.4초에 멈춘다 */
  wiper() { const N = this.cabN, b = this.buf?.['cab_wiper' + ((this.wipeN = ((this.wipeN || 0) + 1 + Math.floor(Math.random() * 2)) % 3) + 1)]; if (!N || !b) return; const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = b; g.gain.value = WIPER_G * (0.9 + 0.2 * Math.random()); s.connect(g).connect(N.out); s.start(); }
  /** 우산을 접으면 우산에 떨어지는 비 소리도 없앤다 */
  umbrella(on) { this.umbOn = on ? 1 : 0; this.apply(); }
  /** 한 프레임. 거리 좌표 (x 동, y 북)는 화면 좌표 (x, 높이, -y)다. */
  /** 열차와 건널목(2026-12-24). 녹음이 없어 소리를 만들어 쓴다: 굴러가는 소리 = 낮은 잡음(속도만큼 커지고 높아진다), 모터 = 속도에 따라 오르는 낮은 음, 건널목 = 「캉캉」 1분에 130번쯤.
   *  크기·음색은 Claude가 정했고 들어 보지 못했다(예오스가 듣고 맞춘다). 소리 파일이 생기면 바꾼다 */
  trainFrame(ctx, t, player) {
    if (!this.trBuf) { const R = ctx.sampleRate, n = R * 4, a = ctx.createBuffer(1, n, R), d = a.getChannelData(0); let b = 0; for (let i = 0; i < n; i++) { b = b * 0.985 + (Math.random() * 2 - 1) * 0.12; d[i] = b * 1.6; } for (let i = 0; i < 2000; i++) { const k = i / 2000; d[i] = d[i] * k + d[n - 2000 + i] * (1 - k); } this.trBuf = a;
      const m = Math.round(R * 0.92), q = ctx.createBuffer(1, m, R), w = q.getChannelData(0); for (const [s, f] of [[0, 1], [0.46, 1]]) for (let i = Math.round(s * R), k = 0; i < m; i++, k++) { const u = k / R; w[i] += f * Math.exp(-u * 11) * (0.5 * Math.sin(6.2832 * 712 * u) + 0.32 * Math.sin(6.2832 * 1462 * u) + 0.16 * Math.sin(6.2832 * 2590 * u)) * Math.min(1, u * 900); } this.bellBuf = q; this.trN = new Map(); }
    const T = this.trains, live = new Set(), Q = T.list.filter(q => q.d < 240).sort((a, b) => a.d - b.d).slice(0, 2);
    for (const q of Q) { live.add(q.id); let n = this.trN.get(q.id), z = q.cars.reduce((a, c) => (c[5] < a[5] ? c : a)); if (!n) { const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), p = this.spot(14, 1.15), o = ctx.createOscillator(), og = ctx.createGain(); src.buffer = this.trBuf; src.loop = true; f.type = 'lowpass'; f.Q.value = 0.5; g.gain.value = 0; og.gain.value = 0; o.type = 'triangle'; src.connect(f).connect(g).connect(p); o.connect(og).connect(p); p.connect(this.bus.train); src.start(0, Math.random() * 3); o.start(); n = { src, f, g, p, o, og }; this.trN.set(q.id, n); this.put(p, z[3], z[1][1] + 0.6, -z[4], 0.001); }
      this.put(n.p, z[3], z[1][1] + 0.6, -z[4], 0.08); const v = q.v / 22, k9 = this.more.covers(q.id) ? 0.18 : 1; /* 녹음이 나는 동안은 만든 소리를 줄인다 */ n.g.gain.setTargetAtTime((0.03 + 1.1 * v ** 1.4) * k9, t, 0.2); n.f.frequency.setTargetAtTime(260 + 1500 * v, t, 0.2); n.o.frequency.setTargetAtTime(60 + 330 * v, t, 0.15); n.og.gain.setTargetAtTime(q.v > 0.3 ? 0.035 * (1 - 0.5 * v) * k9 : 0, t, 0.3); }
    for (const [id, n] of this.trN) if (!live.has(id)) { n.g.gain.setTargetAtTime(0, t, 0.3); n.og.gain.setTargetAtTime(0, t, 0.3); n.src.stop(t + 1.5); n.o.stop(t + 1.5); setTimeout(() => n.p.disconnect(), 1700); this.trN.delete(id); }
    const r = T.ring && T.ring.d < 160 && !this.more.has('crossing_loop') ? T.ring : null; /* 녹음(sound90.js)을 못 읽었을 때만 만든 소리 */ if (r && !this.bell) { const src = ctx.createBufferSource(), g = ctx.createGain(), p = this.spot(5, 1.1); src.buffer = this.bellBuf; src.loop = true; g.gain.value = 0; src.connect(g).connect(p).connect(this.bus.train); src.start(); this.bell = { src, g, p }; }
    if (this.bell) { if (r) { this.put(this.bell.p, r.x, r.h, -r.y, 0.05); this.bell.g.gain.setTargetAtTime(0.5, t, 0.05); } else { const b = this.bell; b.g.gain.setTargetAtTime(0, t, 0.05); b.src.stop(t + 0.4); this.bell = null; } }
  }
  frame(dt, camera, player, gait) {
    const k = Math.floor(gait.ph);
    if (!this.ready) { this.lastStep = k; return; }
    const ctx = this.ctx, t = ctx.currentTime, L = ctx.listener, e = camera.matrixWorld.elements, c = camera.position;
    if (L.positionX) { L.positionX.value = c.x; L.positionY.value = c.y; L.positionZ.value = c.z; L.forwardX.value = -e[8]; L.forwardY.value = -e[9]; L.forwardZ.value = -e[10]; L.upX.value = e[4]; L.upY.value = e[5]; L.upZ.value = e[6]; }
    else { L.setPosition(c.x, c.y, c.z); L.setOrientation(-e[8], -e[9], -e[10], e[4], e[5], e[6]); }
    if (this.cabin && !this.cabN) this.setCabin(true); if (this.cabN) this.cabFrame(t);
    this.bikeFrame(gait); // 「자전거 소리」 페달·바퀴 소리는 매 프레임
    // 발소리
    if (k !== this.lastStep) { if (k > this.lastStep && k < this.lastStep + 4 && gait.E > 0.15) this.footfall(gait.r || 0, gait.E); this.lastStep = k; }
    this.t += dt; if (this.t < 0.05) return; const el = this.t; this.t = 0; // 나머지는 1초에 20번이면 충분하다
    const lev = s => { const o = nowOpen(s.hr) ? 1 : 0; s.lv = s.lv === undefined ? o : Math.max(0, Math.min(1, s.lv + (o ? el : -el) / 1.5)); return s.lv; }; // 닫은 가게(life.js)에서는 소리가 안 난다. 1.5초에 걸쳐 잦아든다
    // 가게: 유리를 따라 나와 가장 가까운 자리에서 소리가 난다
    for (const s of this.shops) {
      const dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1], u = Math.max(0, Math.min(1, ((player.x - s.a[0]) * dx + (player.y - s.a[1]) * dy) / (dx * dx + dy * dy || 1))), x = s.a[0] + dx * u, y = s.a[1] + dy * u, d = Math.hypot(x - player.x, y - player.y), lv = lev(s);
      if (d < SHOP_FAR && lv > 0 && !s.on) {
        const src = this.loop('cafe'); if (!src) continue;
        const f = ctx.createBiquadFilter(), g = ctx.createGain(), p = this.spot(2, 1); f.type = 'lowpass'; f.frequency.value = 1500; g.gain.value = 0; src.connect(f).connect(g).connect(p).connect(this.bus.shop); s.on = { src, g, p };
      }
      if (!s.on) continue;
      this.put(s.on.p, x, 1.5, -y, 0.08); s.on.g.gain.setTargetAtTime(lv * Math.max(0, 1 - d / SHOP_FAR) ** 1.5, t, 0.15);
      if (d > SHOP_FAR + 2 || !lv) { const o = s.on; o.src.stop(); o.p.disconnect(); s.on = null; }
    }
    if (this.trainIn && !this.cabin) { const k = this.trainIn()?.door || 0; this.muf.frequency.setTargetAtTime(1100 * (20000 / 1100) ** k, t, 0.15); this.mufG.gain.setTargetAtTime(0.75 + 0.25 * k, t, 0.15); }
    if (this.trains) this.trainFrame(ctx, t, player); if (!this.bad90) try { this.more.frame(el, t, player, this.trains, this.env); /* 열차·버스·강·저녁(sound90.js) */ } catch (e) { this.bad90 = e; console.warn('[소리] 열차·버스·저녁 소리를 껐다:', e); } // 소리 때문에 화면이 멈추지 않게
    // 자판기·편의점: 줄을 따라 나와 가장 가까운 자리에서
    for (const s of this.hums) {
      const [name, R, G0] = HUM[s.k], dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1], u = Math.max(0, Math.min(1, ((player.x - s.a[0]) * dx + (player.y - s.a[1]) * dy) / (dx * dx + dy * dy || 1))), x = s.a[0] + dx * u, y = s.a[1] + dy * u, d = Math.hypot(x - player.x, y - player.y), lv = lev(s);
      if (d < R && lv > 0 && !s.on && this.buf[name]) {
        const src = ctx.createBufferSource(), g = ctx.createGain(), p = this.spot(1.5, 1); src.buffer = this.buf[name]; src.loop = true; g.gain.value = 0; src.connect(g).connect(p).connect(this.bus.hum); src.start(0, Math.random() * this.buf[name].duration); s.on = { src, g, p };
      }
      if (!s.on) continue;
      this.put(s.on.p, x, 1.2, -y, 0.08); s.on.g.gain.setTargetAtTime(lv * G0 * Math.max(0, 1 - d / R) ** 1.5, t, 0.15);
      if (d > R + 2 || !lv) { const o = s.on; o.src.stop(); o.p.disconnect(); s.on = null; }
    }
    // 먼 셔터: 지금 셔터가 오르내리는 가게 하나에서(life.js. 2026-12-28)
    if (this.buf.shutter_far && t >= this.shutT) {
      const T = LIFE_U.uOpenT.value, c = this.rolls.filter(q => { const k = T[q.hr]; if (k < 0.02 || k > 0.98) return false; const d = Math.hypot(q.a[0] - player.x, q.a[1] - player.y); return d > 25 && d < 130; });
      if (c.length) {
        const q = c[Math.floor(Math.random() * c.length)], src = ctx.createBufferSource(), g = ctx.createGain(), p = this.spot(25, 1);
        src.buffer = this.buf.shutter_far; g.gain.value = 0.5 + 0.4 * Math.random(); src.playbackRate.value = 0.92 + 0.16 * Math.random(); src.connect(g).connect(p).connect(this.bus.far);
        this.put(p, (q.a[0] + q.b[0]) / 2, 2, -(q.a[1] + q.b[1]) / 2, 0.001); src.start(t); src.onended = () => p.disconnect();
        this.shutT = t + 60 + Math.random() * 120;
      }
    }
    this.crossing(player);
    // 차: 가까운 몇 대만. 젖은 타이어는 속도를 따르고, 멈추면 엔진만 남는다.
    const near = this.traffic.cars.map(o => { const q = this.traffic.pos(o); return { o, q, d: Math.hypot(q[0] - player.x, q[1] - player.y) }; }).filter(n => n.d < CAR_FAR).sort((a, b) => a.d - b.d).slice(0, CAR_N), live = new Set();
    for (const { o, q, d } of near) {
      live.add(o.id); let n = this.cars.get(o.id);
      if (!n) {
        const a = this.loop('car_wet'), b = this.loop('car_engine'); if (!a || !b) break;
        const ga = ctx.createGain(), gb = ctx.createGain(), p = this.spot(4, 1.3); ga.gain.value = gb.gain.value = 0; a.connect(ga).connect(p); b.connect(gb).connect(p); p.connect(this.bus.car);
        this.put(p, q[0], 0.5, -q[1], 0.001); n = { a, b, ga, gb, p, d }; this.cars.set(o.id, n);
      }
      const edge = Math.min(1, (CAR_FAR - d) / 10), v = o.v, rate = 1 / (1 + Math.max(-20, Math.min(20, (d - n.d) / el)) / 340); n.d = d;
      this.put(n.p, q[0], 0.5 + (o.up || 0), -q[1], 0.05);
      n.ga.gain.setTargetAtTime(edge * (0.2 + 0.8 * (this.roadWet ?? 1)) * Math.min(1.3, (v / 8) ** 1.4), t, 0.12); n.gb.gain.setTargetAtTime(edge * (0.3 + 0.25 * Math.min(1, v / 8)) * (o.kind === 'bus' ? 1.6 : 1), t, 0.2);
      n.a.playbackRate.setTargetAtTime(rate * (0.85 + 0.02 * v), t, 0.1); n.b.playbackRate.setTargetAtTime(rate * (o.kind === 'bus' ? 0.58 + 0.05 * v + 0.12 * Math.max(0, o.a || 0) : 0.9 + 0.09 * v), t, 0.25); // 버스(2026-12-28)는 같은 소리를 낮게, 떠날 때 조금 높게. 버스를 녹음한 소리가 생기면 바꾼다
    }
    for (const [id, n] of this.cars) if (!live.has(id)) { n.ga.gain.setTargetAtTime(0, t, 0.1); n.gb.gain.setTargetAtTime(0, t, 0.1); n.a.stop(t + 0.6); n.b.stop(t + 0.6); this.cars.delete(id); }
  }
  /** 「자전거 소리」(2026-12-12, 예오스: 자전거 소리가 없는 게 크다. 만든 소리는 가짜 같다 → 녹음으로 바꿈)
   *  녹음(sounds/bike_*.wav, Freesound 719482 CC0, 프리휠 자전거 한 대를 가까이서 녹음)에서 잘라 썼다:
   *  - 페달: 밟는 동안. 녹음 15~19초를 이어 돌린다. 재생 속도 = 지금 속도 / 6.5m/s(0.55~1.6배).
   *  - 굴러감(프리휠 따르르): 안 밟고 굴러갈 때. 빠른 것(22.0~22.8초, 7m/s쯤)과 느린 것(25.0~25.8초, 2.8m/s쯤)을 속도에 따라 섞는다(3~5m/s 사이). 딸깍 간격이 속도를 따라간다.
   *  - 브레이크(S·↓): 예오스가 직접 자른 토막(sounds/bike_stop.wav, 원본 Sounds/Bike stop.wav, 1.47초, 2026-12-12) 하나를 그대로 튼다. 1.5m/s보다 빠를 때 잡으면 처음부터.
   *    놓으면 0.15초에 소리만 줄이고 0.6초 동안은 계속 흘려 둔다. 그 안에 다시 잡으면 처음부터 다시 틀지 않고 흐르던 자리에서 0.04초에 키운다(끊어 누를 때 삑삑거리지 않게). 0.6초가 지나면 끈다.
   *    토막이 끝나면 더 길게 잡아도 소리는 없다. 크기·놓을 때 줄이는 시간·다시 잡는 시간은 Claude가 정했다.
   *    (전의 세 토막 bike_brake_a·loop·end는 안 쓴다. 파일은 sounds/에 남아 있다.)
   *  - 만든 소리(바람, 젖은 길의 쉬익)는 뺐다(예오스, 2026-12-12: 바람 소리가 계속 들린다. 쉬익이 바람처럼 들렸다). 자전거 소리는 녹음만 쓴다.
   *  - 끄는 동안(「자전거 하차」 2026-12-14): 느린 굴러감 토막만 작게(PUSH_G). 페달·브레이크 소리는 없다. 발소리는 걷기 그대로 난다.
   *  크기·섞는 속도·재생 속도 범위는 Claude가 정했고 들어 보지 못했다. 크기는 조절 판의 '자전거'로 맞춘다 */
  bikeFrame(gait) {
    const ctx = this.ctx, on = !!gait.bike, push = !!gait.push, v = on || push ? gait.v || 0 : 0; // push: 「자전거 하차」(2026-12-14, 예오스: 끄는 동안은 바퀴 굴러가는 소리만 작게)
    let B = this.bk; if (!B && !on && !push) return;
    if (!B) { // 처음 탈 때 만든다
      B = this.bk = { rec: {} };
    }
    for (const k of ['bike_pedal', 'bike_coast_fast', 'bike_coast_slow']) if (!B.rec[k] && this.buf[k]) { // 녹음 고리: 받아지면 만든다(소리 시작 직후에는 아직 없을 수 있다)
      const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = this.buf[k]; s.loop = true; g.gain.value = 0; s.connect(g).connect(this.bus.bike); s.start(0, Math.random() * this.buf[k].duration); B.rec[k] = { s, g };
    }
    const t = ctx.currentTime, g = (node, val, tau = 0.06) => node.gain.setTargetAtTime(val, t, tau);
    const R = B.rec, pedal = on && gait.pedal && v > 0.3, coast = (on && !gait.pedal && v > 0.6) || (push && v > 0.3), pk = push ? PUSH_G : 1, rate = (k, lo, hi) => R[k]?.s.playbackRate.setTargetAtTime(Math.max(lo, Math.min(hi, v / BK[k][1])), t, 0.1);
    if (R.bike_pedal) { g(R.bike_pedal.g, pedal ? BK.bike_pedal[0] * Math.min(1, 0.35 + v / 6) : 0, pedal ? 0.08 : 0.05); rate('bike_pedal', 0.55, 1.6); }
    const fast = Math.max(0, Math.min(1, (v - 3) / 2)); // 3m/s 아래는 느린 것, 5m/s 위는 빠른 것
    if (R.bike_coast_fast) { g(R.bike_coast_fast.g, coast ? BK.bike_coast_fast[0] * fast * Math.min(1, 0.4 + v / 8) : 0, 0.08); rate('bike_coast_fast', 0.5, 1.8); }
    if (R.bike_coast_slow) { g(R.bike_coast_slow.g, coast ? BK.bike_coast_slow[0] * (1 - fast) * Math.min(1, 0.4 + v / 8) * pk : 0, push ? 0.2 : 0.08); rate('bike_coast_slow', 0.3, 1.9); }
    const br = on && gait.brk && v > 1.5, held = on && gait.brk, buf = this.buf;
    const play = (k, gain, fadeIn = 0, loop = false) => { const s = ctx.createBufferSource(), bg = ctx.createGain(); s.buffer = buf[k]; s.loop = loop; bg.gain.setValueAtTime(fadeIn ? 0 : gain, t); if (fadeIn) bg.gain.linearRampToValueAtTime(gain, t + fadeIn); s.connect(bg).connect(this.bus.bike); s.start(t); return { s, g: bg, t0: t, k }; };
    const kill = (n, tau) => { if (!n) return; n.g.gain.cancelScheduledValues(t); n.g.gain.setValueAtTime(n.g.gain.value, t); n.g.gain.linearRampToValueAtTime(0, t + tau); n.s.stop(t + tau + 0.02); };
    const G0 = BK.bike_brake[0];
    let n = B.br;
    if (n && t - n.t0 >= buf.bike_stop.duration) n = B.br = null; // 토막이 끝났다
    if (br && !B.brk && buf.bike_stop) { // 잡는 순간
      if (n && n.muted) { n.g.gain.cancelScheduledValues(t); n.g.gain.setValueAtTime(n.g.gain.value, t); n.g.gain.linearRampToValueAtTime(G0, t + 0.04); n.muted = false; } // 놓은 지 0.6초 안: 흐르던 자리에서 다시 키운다
      else { kill(n, 0.03); n = B.br = { ...play('bike_stop', G0), muted: false }; }
    }
    if (n) {
      if (!held && !n.muted) { n.g.gain.cancelScheduledValues(t); n.g.gain.setValueAtTime(n.g.gain.value, t); n.g.gain.linearRampToValueAtTime(0, t + 0.15); n.muted = true; n.relT = t; } // 놓았다: 줄이기만
      else if (n.muted && t - n.relT > 0.6) { kill(n, 0.02); B.br = null; } // 0.6초 지나면 끈다
    }
    B.brk = br || (held && B.brk);
  }
  footfall(run, size) {
    const ctx = this.ctx, t = ctx.currentTime; this.foot = -this.foot;
    const p = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain(); if (p.pan) p.pan.value = 0.1 * this.foot; p.connect(this.bus.step);
    const iron = this.more.metal && this.more.has6(); // 육교의 쇠 바닥(sound90.js)
    for (const [name, g] of [['step', iron ? 1.1 : 1], ['puddle', (0.5 + 0.35 * run) * (iron ? 0.4 : 1)]]) {
      let i; do i = 1 + Math.floor(Math.random() * 6); while (i === this[name + 'L']); this[name + 'L'] = i; // 바로 앞 걸음과 같은 소리는 피한다
      const b = iron && name === 'step' ? this.more.load('step_metal', i).buf : this.buf[name + i]; if (!b) continue;
      const s = ctx.createBufferSource(), v = ctx.createGain(); s.buffer = b; s.playbackRate.value = 0.93 + Math.random() * 0.14; v.gain.value = g * (0.8 + Math.random() * 0.4) * (0.5 + 0.5 * size) * (1 + 0.7 * run); s.connect(v).connect(p); s.start(t);
    }
  }
  // 크기 조절 판
  panel() {
    const css = document.createElement('style');
    css.textContent = `
#snd { position: fixed; left: 14px; top: 14px; width: 190px; z-index: 12; padding: 10px 12px 12px; color: #fff; font-size: 13px; line-height: 1.6; background: rgba(16, 24, 48, .78); border-radius: 10px; }
#snd[hidden] { display: none; } #snd b { font-weight: 600; } #snd small { opacity: .75; font-size: 11px; } #snd label { display: block; margin-top: 4px; } #snd label span { float: right; opacity: .75; }
#snd input { width: 100%; margin: 0; accent-color: #ffb877; } #snd div { display: flex; gap: 6px; margin-top: 8px; }
#snd button { flex: 1; padding: 5px 0; border: 0; border-radius: 6px; background: rgba(255, 255, 255, .14); color: inherit; font: inherit; font-size: 12px; cursor: pointer; } #snd button:hover { background: rgba(255, 255, 255, .24); } #snd button:focus-visible { outline: 2px solid #ffb877; }`;
    document.head.append(css);
    const box = document.createElement('div'); box.id = 'snd';
    box.innerHTML = '<b>소리</b> <small>M 끄고 켜기</small>'; const rows = [];
    for (const [k, name] of [['all', '전체'], ...CH]) {
      const l = document.createElement('label'), sp = document.createElement('span'), r = document.createElement('input');
      r.type = 'range'; r.min = 0; r.max = 250; r.step = 5; l.append(name, sp, r); box.append(l);
      r.oninput = () => { this.vol[k] = r.value / 100; this.vol.mute = false; this.apply(); }; r.onchange = () => r.blur(); rows.push([k, sp, r]);
    }
    const bar = document.createElement('div'), copy = document.createElement('button'), reset = document.createElement('button'), mute = document.createElement('button'); mute.onclick = () => { this.vol.mute = !this.vol.mute; this.apply(); mute.blur(); }; copy.textContent = '값 복사'; reset.textContent = '처음 값'; bar.append(mute, copy, reset); box.append(bar);
    copy.onclick = async () => { const s = rows.map(([k]) => `${k === 'all' ? '전체' : CH.find(c => c[0] === k)[1]} ${Math.round(this.vol[k] * 100)}`).join(', '); try { await navigator.clipboard.writeText(s); copy.textContent = '복사됨'; } catch (e) { copy.textContent = '복사 안 됨'; console.log('[소리]', s); } setTimeout(() => { copy.textContent = '값 복사'; }, 1400); copy.blur(); };
    reset.onclick = () => { for (const [k] of rows) this.vol[k] = 1; this.vol.mute = false; this.apply(); reset.blur(); };
    this.draw = () => { mute.textContent = this.vol.mute ? '켜기' : '끄기'; for (const [k, sp, r] of rows) { r.value = this.vol[k] * 100; sp.textContent = k === 'all' && this.vol.mute ? '꺼짐' : Math.round(this.vol[k] * 100) + '%'; } };
    this.draw(); document.body.append(box);
    const show = () => { box.hidden = !!document.pointerLockElement; }; document.addEventListener('pointerlockchange', show); show();
  }
}
