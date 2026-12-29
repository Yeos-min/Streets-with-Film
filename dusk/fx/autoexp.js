// 「노출 자동」(2026-12-16, 예오스: 노출이랑 셔터스피드를 알아서 조절하는 알고리즘). 화면의 빛을 작은 그림으로 줄여 0.3초마다 읽고, 거기에 맞춰 천천히 밝기를 바꾼다.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const W = 48, H = 27, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const EV = [[-14, 4.5], [-6, 6], [0, 9.5], [6, 12], [20, 13.5]]; // 해의 높이(도) → 거리의 빛(ISO 100 기준 EV). 밤 거리 4.5, 흐린 낮 12쯤
export function lightEV(D) {
  const e = (Math.asin(clamp(D.day.s.sunDir.y, -1, 1)) * 180) / Math.PI; let v = EV[0][1];
  for (let i = 1; i < EV.length; i++) { const [a, p] = EV[i - 1], [b, q] = EV[i]; if (e >= a) v = p + (q - p) * Math.min(1, (e - a) / (b - a)); } return v - D.weather.w * 0.7;
}
/** 필름 이름의 숫자를 감도로. 없으면 400 */
export const filmISO = name => { const m = /\d{2,4}/.exec(String(name || '').replace(/VISION3|PUSH\d/g, '')); return m ? clamp(+m[0], 50, 3200) : 400; };
/** 밝기 값들(톤을 입히기 전, 개수 n) → 평균과 자리값 */
export function stats(L) { const s = Float32Array.from(L).sort(), n = s.length, q = k => s[Math.floor(k * (n - 1))]; let a = 0; for (const x of s) a += Math.log(x + 1e-4); return { avg: Math.exp(a / n), q50: q(0.5), q75: q(0.75), q90: q(0.9), q96: q(0.96) }; }

/** 잰 값 → 밝기 배율. 초저녁 거리(평균 0.045)는 그대로, 그보다 어두우면 끌어올린다. 밝은 쪽 10%가 하얗게 타기 전에 멈춘다. lo: 가장 낮은 배율(걷는 화면은 어둡게 하지 않는다) */
export const meterGain = (s, lo = 1, hi = 4.5, t = 0.045) => clamp(Math.min((t / s.avg) ** 0.85, Math.max(lo, 0.7 / Math.max(0.02, s.q90))), lo, hi);
// 「밤 밝히기」(2026-12-24, 예오스: 밤을 시험 그림만큼 밝혀 본다) 걷는 화면의 목표 밝기를 밤에만 올린다. 해가 -6도 아래로 내려가며 오르기 시작해 -12도에서 NIGHT_AVG가 된다. 초저녁(-6도 위)과 낮은 0.045 그대로다.
// 0.075는 밤·비 거리(재기 전 평균 0.029)에서 배율 2.2쯤. 레퍼런스의 밤 화면과 견준 값이고 Claude가 정했다(예오스가 정한 값 아님). 근거와 그림: 조사/2026-12-24_사진처럼_보이기.md 8절. 사진(photo/photographer.js)은 이 값을 안 쓴다
export const NIGHT_AVG = 0.075;
export const meterTarget = sunY => { const e = (Math.asin(clamp(sunY, -1, 1)) * 180) / Math.PI, u = clamp((-6 - e) / 6, 0, 1); return 0.045 + (NIGHT_AVG - 0.045) * u * u * (3 - 2 * u); };

export class MeterPass extends Pass {
  constructor() {
    super(); this.needsSwap = false; this.rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.px = new Float32Array(W * H * 4); this.L = new Float32Array(W * H); this.next = 0; this.busy = false; this.s = null; this.gain = 1; this.was = 0; this.enabled = false;
    this.m = new THREE.ShaderMaterial({ uniforms: { tS: { value: null } }, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `uniform sampler2D tS; varying vec2 vUv; void main() { vec3 c = vec3(0.0); for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++) c += clamp(texture2D(tS, vUv + (vec2(float(i), float(j)) / 4.0 - 0.375) / vec2(${W}.0, ${H}.0)).rgb, 0.0, 24.0); gl_FragColor = vec4(c / 16.0, 1.0); }` });
    this.q = new FullScreenQuad(this.m);
  }
  /** 매 프레임. 1.2초쯤에 걸쳐 따라가고, 10분의 1스톱보다 작은 차이에는 움직이지 않는다(화면이 숨 쉬듯 흔들리지 않게). snap: 바로 맞춘다 */
  /** s: 낮밤 값(daynight.js). 주면 밤에 목표 밝기를 올린다(meterTarget) */
  step(s) {
    const now = performance.now(), dt = Math.min(0.1, (now - (this.was || now)) / 1000); this.was = now;
    if (!this.s) return; const want = Math.log2(meterGain(this.s, 1, 4.5, s ? meterTarget(s.sunDir.y) : 0.045)), d = want - Math.log2(this.gain); if (!this.set) { this.set = true; this.gain = 2 ** want; return; }
    if (Math.abs(d) < 0.1 && !this.run) return; this.run = Math.abs(d) > 0.02; this.gain *= 2 ** (d * (1 - Math.exp(-dt / 1.2)));
  }
  render(r, write, read) {
    const now = performance.now(); if (this.busy || now < this.next) return; this.next = now + 300; this.busy = true;
    this.m.uniforms.tS.value = read.texture; const t = r.getRenderTarget(); r.setRenderTarget(this.rt); this.q.render(r); r.setRenderTarget(t);
    r.readRenderTargetPixelsAsync(this.rt, 0, 0, W, H, this.px).then(() => { for (let i = 0; i < W * H; i++) this.L[i] = Math.max(1e-5, 0.2126 * this.px[i * 4] + 0.7152 * this.px[i * 4 + 1] + 0.0722 * this.px[i * 4 + 2]) || 1e-5; this.s = stats(this.L); }, () => {}).finally(() => { this.busy = false; });
  }
}
