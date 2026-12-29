// 방의 소리(2026-12-29): 유리 너머 빗소리. 베란다 문이 열리면 확 커지고 또렷해지고, 닫히면 다시 먹먹해진다. 난간에 떨어지는 빗방울이 드문드문 섞인다.
// - 브라우저는 처음 누르거나 키를 누를 때까지 소리를 막는다. 그때부터 난다. M: 끄고 켜기(거리와 같은 저장 칸 dusk.sound의 mute를 쓴다)
// - 녹음은 거리의 빗소리(dusk/sounds/rain_street.mp3)를 같이 쓴다. 거르는 정도와 크기, 빗방울 소리는 Claude가 정했다(듣고 고른 것이 아니다)
const KEY = 'dusk.sound', read = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } };
export class RoomSound {
  constructor() {
    this.k = 0; this.mute = !!read().mute; this.next = 0; const go = () => { if (!this.c) this.start(); else if (this.c.state !== 'running') this.c.resume(); }; for (const n of ['pointerdown', 'keydown', 'touchend', 'click']) addEventListener(n, go, true);
    addEventListener('keydown', e => { if (e.code !== 'KeyM' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return; this.mute = !this.mute; try { localStorage.setItem(KEY, JSON.stringify({ ...read(), mute: this.mute })); } catch (_) { /* 저장소 없음 */ } this.level(0.1); });
    document.addEventListener('visibilitychange', () => { if (this.c) document.hidden ? this.c.suspend() : this.c.resume(); });
  }
  async start() {
    const C = window.AudioContext || window.webkitAudioContext; if (!C || this.c) return; const c = this.c = new C(); c.resume(); this.out = c.createGain(); this.out.gain.value = 0; this.out.connect(c.destination);
    this.f = c.createBiquadFilter(); this.f.type = 'lowpass'; this.f.Q.value = 0.5; this.g = c.createGain(); this.f.connect(this.g).connect(this.out); this.set(this.k, 0.01); this.level(1.2);
    const n = c.createBuffer(1, c.sampleRate * 0.12, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (c.sampleRate * 0.012)); this.tick = n;
    try { const b = await c.decodeAudioData(await (await fetch(new URL('../dusk/sounds/rain_street.mp3', import.meta.url))).arrayBuffer()), s = c.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = 0.3; s.connect(this.f); s.start(0, 0.3 + Math.random() * 4); this.ok = true; for (const n of this.want || []) this.pass(n, false); } catch (e) { console.warn('[소리] 빗소리를 못 읽었다: ' + e.message); }
  }
  level(tau) { if (this.c) this.out.gain.setTargetAtTime(this.mute ? 0 : 1, this.c.currentTime, tau); }
  /** k: 바깥이 열린 만큼(0 닫힌 방, 1 베란다) */
  set(k, tau = 0.25) { const t = this.c.currentTime; this.f.frequency.setTargetAtTime(420 + 8200 * k ** 1.6, t, tau); this.g.gain.setTargetAtTime(0.34 + 0.5 * k, t, tau); }
  mix(k) {
    if (!this.c) { this.k = k; return; } if (Math.abs(k - this.k) > 0.004) { this.k = k; this.set(k); } const t = this.c.currentTime;
    if (this.ok && t > this.next && !this.mute) { this.next = t + 0.05 + Math.random() ** 2 * (0.9 - 0.45 * k); const s = this.c.createBufferSource(), f = this.c.createBiquadFilter(), g = this.c.createGain(), p = this.c.createStereoPanner(); s.buffer = this.tick; f.type = 'bandpass'; f.frequency.value = 900 + Math.random() * 2600; f.Q.value = 5 + 9 * Math.random(); g.gain.value = (0.05 + 0.13 * Math.random() ** 2) * (0.25 + 0.75 * k); p.pan.value = Math.random() * 1.4 - 0.7; s.connect(f).connect(g).connect(p).connect(this.out); s.start(t); }
  }
  /** 창밖에서 지나가는 것(전철)의 소리. 빗소리와 같은 유리를 지난다: 문이 닫혀 있으면 먹먹하다. 미리 읽어 두려면 play를 false로 */
  async pass(name, play = true) { const M = this.B ||= {}; if (!this.c) { if (!play) (this.want ||= new Set()).add(name); return; } try { M[name] ||= fetch(new URL(`../dusk/sounds/cand/${name}.mp3`, import.meta.url)).then(r => r.arrayBuffer()).then(b => this.c.decodeAudioData(b)); const b = await M[name]; if (!play || this.mute) return; const s = this.c.createBufferSource(), g = this.c.createGain(); s.buffer = b; g.gain.value = 1.15; s.connect(g).connect(this.f); s.start(); } catch (e) { /* 소리 없이 지나간다 */ } }
  end(sec) { if (this.c) this.out.gain.setTargetAtTime(0, this.c.currentTime, sec / 3); }
}
