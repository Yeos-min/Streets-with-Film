// 방의 텔레비전: 한 주의 일기예보(2026-12-29, 예오스). 다가가서 날을 고르고 나가면 그날 날씨로 걷는다. 안 고르면 오늘이다: 창밖이 늘 비 오는 저녁이라 오늘은 늘 비 오는 날이다.
// 날씨는 2000년 도쿄 장마의 진짜 기록(dusk/fx/week.js). 화면은 그 무렵 텔레비전의 주간 예보 꼴: 날짜와 요일, 그림, 비 올 확률, 최고와 최저. 색과 자리는 Claude가 정했다.
// 고른 칸은 하얗다. 「안 고른 모습」과 「고른 모습」을 두 장으로 그려 두고 셰이더가 고른 칸만 바꿔 끼운다(칸이 미끄러져 움직여도 다시 그리지 않는다).
import * as W from '../dusk/fx/week.js';
const J = '"Yu Gothic","Hiragino Sans","Noto Sans JP","Malgun Gothic",sans-serif', X0 = 20, CW = 67.5, Y0 = 62, CH = 256, DAY = '日月火水木金土', KDAY = '일월화수목금토';
const pen = (g, x, y, s, f) => { g.save(); g.translate(x, y); g.scale(s, s); f(); g.restore(); };
const ICON = {
  1: (g, x, y, s) => pen(g, x, y, s, () => { g.fillStyle = '#7fd4ff'; g.beginPath(); g.arc(0, 2, 17, Math.PI, 0); for (let i = 0; i < 4; i++) g.arc(12.75 - i * 8.5, 2, 4.25, 0, Math.PI, true); g.closePath(); g.fill(); g.strokeStyle = '#eaf7ff'; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, -18); g.lineTo(0, 16); g.arc(5, 16, 5, Math.PI, 0, true); g.stroke(); }),
  2: (g, x, y, s) => pen(g, x, y, s, () => { g.fillStyle = '#e3e6ea'; g.beginPath(); g.arc(-9, 4, 9, 0, 7); g.arc(1, -4, 12, 0, 7); g.arc(12, 4, 8, 0, 7); g.rect(-9, 3, 21, 10); g.fill(); }),
  3: (g, x, y, s) => pen(g, x, y, s, () => { g.fillStyle = '#ff9d2e'; for (let i = 0; i < 12; i++) { g.rotate(Math.PI / 6); g.fillRect(-1.6, -21, 3.2, 7); } g.beginPath(); g.arc(0, 0, 12, 0, 7); g.fill(); }) };

export class Forecast {
  /** o = { THREE, uT, cap(고른 칸 k, 그날): 아래 자막 } */
  constructor({ THREE, uT, cap }) {
    let d = NaN; try { d = parseInt(localStorage.getItem('dusk.day'), 10); } catch (e) { /* 저장소를 못 쓰면 아무 날 */ }
    this.day0 = W.today(d); this.days = Array.from({ length: 7 }, (_, k) => W.DAYS[W.wrap(this.day0 + k)]); this.sel = 0; this.at = 0; this.hov = -1; this.cap = cap;
    const map = on => { const c = document.createElement('canvas'); c.width = 1024; c.height = 768; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.g = c.getContext('2d'); t.on = on; return t; }; this.maps = [map(false), map(true)]; this.draw();
    const U = (this.u = { map: { value: this.maps[0] }, mapOn: { value: this.maps[1] }, uT, uOn: { value: 0 }, uN: { value: 0 }, uSel: { value: 0 }, uHov: { value: -9 } });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.452, 0.345), new THREE.ShaderMaterial({ uniforms: U, vertexShader: 'varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `uniform sampler2D map, mapOn; uniform float uT, uOn, uN, uSel, uHov; varying vec2 vU; float h(vec2 p) { return fract(sin(dot(p, vec2(12.98, 78.23)) + uT) * 43758.5); }
 vec3 pic(vec2 u) { float y = (1.0 - u.y) * 384.0, x = (u.x * 512.0 - ${X0.toFixed(1)}) / ${CW}, in1 = step(${Y0.toFixed(1)}, y) * step(y, ${(Y0 + CH).toFixed(1)}); vec3 a = texture2D(map, u).rgb; a += 0.09 * in1 * step(abs(x - uHov - 0.5), 0.46); return mix(a, texture2D(mapOn, u).rgb, in1 * step(abs(x - uSel - 0.5), 0.5)); }
 void main() { vec2 p = vU * 2.0 - 1.0, q = p * (1.0 + 0.05 * dot(p, p)); float on = clamp(uOn * 2.0 - 0.6, 0.0, 1.0); q.y /= max(on, 0.02); q.x += uN * 0.05 * (h(vec2(floor(vU.y * 60.0), 1.0)) - 0.5); vec2 u = q * 0.5 + 0.5; if (abs(q.x) > 1.0 || abs(q.y) > 1.0 || uOn < 0.02) { gl_FragColor = vec4(0.006, 0.007, 0.009, 1.0); return; }
 vec3 c = vec3(pic(u + vec2(0.0016, 0.0)).r, pic(u).g, pic(u - vec2(0.0016, 0.0)).b); c = mix(c, vec3(h(floor(u * vec2(180.0, 130.0)))), uN * 0.35); c *= 0.9 + 0.1 * sin(u.y * 420.0); c += (1.0 - on) * 0.8; gl_FragColor = vec4(c * (1.0 - 0.3 * dot(p, p) * 0.5) * 1.12, 1.0); }` }));
  }
  draw() {
    for (const t of this.maps) {
      const g = t.g, on = t.on; g.setTransform(2, 0, 0, 2, 0, 0); g.textBaseline = 'middle'; const bg = g.createLinearGradient(0, 0, 0, 384); bg.addColorStop(0, '#14308f'); bg.addColorStop(1, '#2c63c8'); g.fillStyle = bg; g.fillRect(0, 0, 512, 384);
      g.fillStyle = '#fff'; g.textAlign = 'left'; g.font = `800 31px ${J}`; g.fillText('週間天気', X0 + 4, 35); g.textAlign = 'center';
      this.days.forEach((d, i) => {
        const x = X0 + i * CW, m = x + CW / 2, red = on ? '#d02a22' : '#ff9488', blue = on ? '#1b50c9' : '#9fd6ff', ink = on ? '#14235f' : '#fff'; g.fillStyle = on ? '#fff' : 'rgba(255,255,255,0.13)'; g.fillRect(x + 2.5, Y0, CW - 5, CH);
        g.fillStyle = d.w === 0 ? red : d.w === 6 ? blue : ink; g.font = `700 18px ${J}`; g.fillText(i && d.d > 1 ? d.d : `${d.m}/${d.d}`, m, Y0 + 16); g.font = `800 29px ${J}`; g.fillText(DAY[d.w], m, Y0 + 43);
        const y = Y0 + 62, h = 96; g.fillStyle = on ? '#2a57bd' : 'rgba(10,24,90,0.55)'; g.fillRect(x + 6, y, CW - 12, h);
        if (!d.b) ICON[d.a](g, m, y + h / 2, 1.15); else { ICON[d.a](g, m - 8, y + 26, d.how === '/' ? 0.86 : 0.76); ICON[d.b](g, m + 10, y + h - 23, d.how === '/' ? 0.62 : 0.76); g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 2; g.beginPath(); if (d.how === '/') { g.moveTo(m - 20, y + h - 14); g.lineTo(m - 6, y + h - 34); } else { g.moveTo(m - 22, y + h - 34); g.lineTo(m - 16, y + h - 26); g.lineTo(m - 10, y + h - 34); } g.stroke(); }
        g.fillStyle = ink; g.font = `700 20px ${J}`; g.fillText(d.p + '%', m, Y0 + 178); g.font = `800 24px ${J}`; g.fillStyle = red; g.fillText(d.hi, m, Y0 + 209); g.fillStyle = blue; g.fillText(d.lo, m, Y0 + 238);
      });
      g.fillStyle = '#0a1a5e'; g.fillRect(0, 330, 512, 54); g.fillStyle = '#fff'; g.font = '500 25px Info'; g.letterSpacing = '-0.5px'; g.fillText(this.cap(this.sel, this.days[this.sel], KDAY), 256, 358); g.letterSpacing = '0px'; t.needsUpdate = true;
    }
  }
  /** 화면의 자리(uv) → 칸 번호. 칸이 아니면 -1 */
  col(uv) { const p = [uv.x * 2 - 1, uv.y * 2 - 1], k = 1 + 0.05 * (p[0] * p[0] + p[1] * p[1]), x = ((p[0] * k * 0.5 + 0.5) * 512 - X0) / CW, y = (1 - (p[1] * k * 0.5 + 0.5)) * 384; return y > Y0 - 6 && y < Y0 + CH + 6 && x >= 0 && x < 7 ? Math.floor(x) : -1; }
  choose(k) { k = Math.max(0, Math.min(6, k)); if (k === this.sel) return; this.sel = k; this.draw(); }
  /** g: 다가간 정도(0~1). 고른 하얀 칸이 옆 칸으로 살짝 밀렸다 돌아온다 */
  step(dt, g) { const to = this.sel + (this.sel < 6 ? 1 : -1) * Math.max(0, Math.min(1, g)) * 0.55; this.at += (to - this.at) * (1 - Math.exp(-dt * 12)); this.u.uSel.value = this.at; this.u.uHov.value = this.hov < 0 || this.hov === this.sel ? -9 : this.hov; }
  /** 거리로 넘길 것: 나가는 날, 안 고른 오늘인가, 마른 날씨로 나가나 */
  get go() { const d = this.days[this.sel]; return { day: d.i, today: !this.sel, dry: !!this.sel && d.a !== 1 }; }
}
