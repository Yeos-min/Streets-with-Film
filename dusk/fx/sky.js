// 「진짜 하늘」(2026-12-24, 예오스: 실제랑 같이 가기로 했으니 실제 같은 날씨와 하늘로). 전의 하늘(daynight.js)은 시각마다 손으로 고른 색이었다.
// - 해·달의 길: 요코하마, 날짜는 장마 첫날(6월 7일. 조사/2026-12-21_계절.md). 해 뜸 4:26, 해 짐 18:54, 가장 높을 때 77도.
// - 하늘 색·햇빛·하늘빛: 공기가 햇빛을 흩는 계산(atmos.js). 구름은 입체(clouds.js). 안개 거리는 시정에서(weather.js air).
// - 하루 24분, 낮:밤 = 1:2, 처음은 초저녁(예오스)은 그대로. 다만 시계는 박명에서 느리게 간다: 실제 블루아워는 20분쯤이라 1분=1시간이면 20초 만에 지나간다.
//   그래서 게임 시간마다 「해의 높이」를 정해 두고(TWI) 시계를 거기서 거꾸로 얻는다. 시계와 하늘은 늘 맞는다.
// - 밝기: 해가 진 뒤 빛은 백만 배 줄어든다. 사람 눈과 카메라처럼 노출이 따라간다(EXPO: 땅이 받는 빛을 화면에서 얼마로 볼지). 전의 거리 밝기에 맞춰 Claude가 정했다.
// - 가로등이 켜지는 때, 켜진 창의 몫, 번짐 같은 것은 daynight.js의 표를 그대로 읽는다. 주소 ?sky=old면 전의 하늘.
import * as THREE from 'three';
import { DayNight, DAY_MIN, SUN_UP } from './daynight.js';
import { Atmos, VW, VH, sunDay, sunAt, hourAt } from './atmos.js';
import { CloudMap } from './clouds.js';

const NIGHT = DAY_MIN - SUN_UP, RAD = Math.PI / 180, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), sst = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
export const SEASON = { doy: 158 }; // 6월 7일. 계절이 바뀌게 할 때 이 값을 움직인다
const TWI = [[0, -0.83], [1, -5], [2.8, -10.5], [4.2, -17]], TWI2 = [[14.3, -9], [15.3, -4.2], [16, -0.83]]; // [해 진 뒤 게임 분, 해의 높이(도)]
const EXPO = [[-12, 0.13], [-10.5, 0.24], [-5, 0.62], [0, 0.85], [10, 1.35], [30, 2.2], [60, 4.2], [80, 4.6]]; // [해의 높이, 갠 날 땅이 받는 빛을 화면에서]
const at = (T, x) => { let i = 1; while (i < T.length - 1 && x > T[i][0]) i++; const [a, p] = T[i - 1], [b, q] = T[i]; return p + (q - p) * clamp((x - a) / (b - a)); };
const CITY = [1, 0.8, 0.62]; // 밤하늘에 번진 도시 불빛의 색: 나트륨등·수은등·형광등이 섞인 것 [Claude 짐작]

export const SKY_GLSL = `uniform sampler2D tView, tCloudA, tCloudB, tSkyline; uniform vec3 uSunDir, uMoonDir, uSunCol, uCS, uCA, uGlow, uCityC, uDeck; uniform float uK, uCloudT, uCover, uOver, uStar, uMoonK, uSunK, uL, uEyeY, uEyeH, uSkyWin, uSkyOn;
float hw(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float hash3(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += a * vn(p); p = p * 2.02 + 7.3; a *= 0.5; } return s; }
vec3 skyWin(vec2 g, vec2 fw, float seed){ // 먼 스카이라인의 창. band: 띠창 사무실(열에 셋), 층마다 서너 칸씩 이어서 켜진다(2026-12-26: 높은 데서 보면 같은 네모 점이 고르게 박힌 벽지 같았다)
  vec2 id = floor(g), f = fract(g); float b = hw(vec2(floor(g.x / 11.0), seed)), p = mix(0.05, 0.5, b * b) * uSkyOn, band = step(0.72, hw(vec2(floor(g.x / 11.0), seed + 5.0))), on = step(1.0 - p, hw(mix(id, vec2(floor(id.x / 3.7), id.y + 31.0), band) + seed * 13.1)); vec2 sf = 0.12 + fw * 1.2;
  float m = max(band, smoothstep(0.3 + sf.x, 0.3 - sf.x, abs(f.x - 0.5))) * smoothstep(0.22 + sf.y, 0.22 - sf.y, abs(f.y - 0.5)); vec3 col = mix(vec3(1.0, 0.72, 0.42), vec3(0.82, 0.9, 1.0), step(mix(0.7, 0.25, band), hw(vec2(id.y, floor(id.x / 3.0)) + seed * 3.7))) * (0.5 + 0.5 * hw(id + 2.3));
  return mix(col * on * m, vec3(0.91, 0.81, 0.71) * p * 0.26, smoothstep(0.3, 0.8, max(fw.x, fw.y)));
}
/** 구름 없는 하늘 + 도시 불빛 */
vec3 skyClear(vec3 d){
  float el = asin(clamp(d.y, 0.0, 1.0)), hl = max(length(d.xz), 1e-4), sl = max(length(uSunDir.xz), 1e-4), az = acos(clamp(dot(d.xz, uSunDir.xz) / (hl * sl), -1.0, 1.0));
  vec2 uv = vec2(sqrt(az / 3.14159265), sqrt(el / 1.57079633)); uv = (uv * vec2(${VW - 1}.0, ${VH - 1}.0) + 0.5) / vec2(${VW}.0, ${VH}.0);
  return texture2D(tView, uv).rgb * uK + uGlow * (0.22 + 0.78 * exp(-el * 4.0));
}
/** 흐린 하늘의 고른 밝기: 머리 위가 지평선의 세 배(CIE 흐린 하늘) */
vec3 skyDeck(float y){ return uDeck * (1.0 + 2.0 * max(y, 0.0)) * 0.4286 + uGlow * 2.6 * (0.55 + 0.45 * exp(-max(y, 0.0) * 3.0)); }
vec2 cloudUV(vec3 d){ float r = 1.0 - sqrt(asin(clamp(d.y, 0.0, 1.0)) / 1.57079633); return 0.5 + 0.5 * 0.985 * r * d.xz / max(length(d.xz), 1e-4); }
/** 먼 안개의 색: 그 방향 지평선 가까이의 하늘(구름은 고르게 편 것) */
vec3 skyHaze(vec3 d){ vec3 e = normalize(vec3(d.x, clamp(d.y, 0.015, 0.5), d.z)); return mix(skyClear(e), skyDeck(e.y), uOver); }
vec3 skyAt(vec3 d, float skl){
  if (skl < 0.5) return skyHaze(d);
  float above = smoothstep(-0.012, 0.012, d.y), sd = max(dot(d, uSunDir), 0.0), md = max(dot(d, uMoonDir), 0.0); vec3 up = normalize(vec3(d.x, max(d.y, 0.0), d.z)), base = skyClear(up), o = base;
  vec3 sp = d * 170.0, sc = floor(sp); float sh = hash3(sc);
  /* 별(2026-12-28 고침): 큰 도시에서 맨눈에 보이는 별은 하늘 전체에 많아야 250개쯤(4등급까지)이고 한복판은 열다섯 개쯤이다(https://en.wikipedia.org/wiki/Limiting_magnitude, 도심 하늘은 4등급 이하 https://skyandtelescope.org/astronomy-resources/the-bortle-dark-sky-scale/). 전에는 1,600개쯤이라 산속 하늘 같았다. 밝기는 등급의 분포를 따른다: 한 등급 어두워질 때마다 수가 세 배쯤이라 대부분 흐리고 몇 개만 밝다. 낮은 데는 도시 불빛에 묻힌다 */
  o += mix(vec3(0.9, 0.95, 1.0), vec3(1.0, 0.86, 0.72), step(0.75, fract(sh * 5171.3))) * step(0.9977, sh) * smoothstep(0.3, 0.05, length(fract(sp) - 0.5)) * 0.34 * min(pow(max((sh - 0.9977) / 0.0023, 0.01), -0.8), 10.0) * uStar * above * smoothstep(0.05, 0.5, d.y);
  o += uSunCol * (smoothstep(0.999986, 0.99999, sd) * uSunK + pow(sd, 3000.0) * uSunK * 0.02) * above; // 해: 지름 0.53도
  float mAng = sqrt(max(0.0, 2.0 * (1.0 - md))), mR = 0.0048, mAA = max(fwidth(mAng), 1e-5), mDisc = 0.0;
  if (mAng < mR * 1.5) { vec3 mx = normalize(cross(uMoonDir, vec3(0.0, 1.0, 0.0))), my = cross(mx, uMoonDir), mt = d - uMoonDir * md; vec2 mu = vec2(dot(mt, mx), dot(mt, my)) / mR; float mare = smoothstep(0.42, 0.68, fbm(mu * 1.7 + vec2(4.0, 1.3))), limb = sqrt(max(0.0, 1.0 - dot(mu, mu))); mDisc = smoothstep(mR + mAA, mR - mAA, mAng) * (0.72 + 0.28 * limb) * (1.0 - 0.3 * mare); }
  o += vec3(1.0, 0.96, 0.88) * (mDisc * 1.25 + pow(md, 2000.0) * 0.1 + pow(md, 160.0) * 0.02) * uMoonK * above;
  // 구름: r 햇빛을 받은 정도, g 하늘빛을 받은 정도, b 가린 정도, a 여기까지 오며 안 흐려진 정도
  vec2 cu = cloudUV(up); vec4 c = mix(texture2D(tCloudA, cu), texture2D(tCloudB, cu), uCloudT);
  vec3 lit = uCS * c.r * 1.6 + mix(uCA, skyDeck(up.y), uOver) * c.g * 1.6 + uGlow * 2.0 * (1.0 - uOver) + uMoonK * vec3(0.03, 0.029, 0.027) * pow(md, 6.0);
  o = mix(o, mix(mix(base, skyDeck(up.y), uOver), lit, c.a), c.b);
  o = mix(o, skyHaze(d), 1.0 - smoothstep(0.0, 0.075, d.y)); // 지평선 바로 위는 먼 안개와 같은 색
  // 먼 스카이라인(skyline.js): 겹마다 그 거리만큼 안개가 덮은 건물 색
  float az = atan(d.z, d.x) * 0.15915494 + 0.5; vec2 dA = vec2(fwidth(az) * 360.0, fwidth(d.y) * 57.2958);
  if (d.y < 0.18) {
    float o3 = 0.012 / 0.19; vec3 sv = (vec3(d.y) + uEyeY / vec3(900.0, 1400.0, 2200.0) + 0.012) / 0.19, L;
    L.r = sv.x <= o3 ? 1.0 : texture2D(tSkyline, vec2(az * 3.0, min(sv.x, 0.999))).r; L.g = sv.y <= o3 ? 1.0 : texture2D(tSkyline, vec2(az * 4.0, min(sv.y, 0.999))).g; L.b = sv.z <= o3 ? 1.0 : texture2D(tSkyline, vec2(az * 5.0, min(sv.z, 0.999))).b;
    vec3 hz = mix(vec3(0.7), vec3(1.0), smoothstep(vec3(o3), vec3(o3 + 0.07), sv)), tr = exp(-vec3(900.0, 1400.0, 2200.0) / uL) * hz, fog = skyHaze(d);
    o = mix(o, mix(fog, uCityC * 1.05, tr.z), L.b); o = mix(o, mix(fog, uCityC, tr.y), L.g); o = mix(o, mix(fog, uCityC * 0.92, tr.x), L.r);
    if (uSkyWin > 0.0) {
      vec3 cw = 3.0 * 57.2958 /* 건물은 skyline.js의 S배로 크지만 창은 제 크기 */ / vec3(900.0, 1400.0, 2200.0), ch = cw * (3.4 / 3.0), vd = (sv - o3) * 10.886, w = smoothstep(vec3(0.55), vec3(0.95), L) * tr; float vr = w.x, vg = w.y * (1.0 - L.r), vb = w.z * (1.0 - L.r) * (1.0 - L.g);
      vec3 e = skyWin(vec2(az * 360.0 / cw.x, vd.x / ch.x), dA / vec2(cw.x, ch.x), 1.0) * 0.6 * vr; e += skyWin(vec2(az * 360.0 / cw.y, vd.y / ch.y), dA / vec2(cw.y, ch.y), 2.0) * 0.6 * vg; e += skyWin(vec2(az * 360.0 / cw.z, vd.z / ch.z), dA / vec2(cw.z, ch.z), 3.0) * 0.6 * vb; o += e * uSkyWin;
    }
  }
  return mix(o, vec3(0.012, 0.013, 0.016), smoothstep(-0.05, -0.12, d.y) * (1.0 - smoothstep(430.0, 580.0, uEyeH / max(-d.y, 1e-4)))); // 지평선 한참 아래(바닥 면 사이의 실틈). 높은 데서 보면 지어 놓은 도시(700m) 너머의 땅이 여기 걸린다: 그 거리부터는 안개 낀 먼 도시의 색(2026-12-28: 하늘에서 보면 도시 끝과 지평선 사이가 까만 띠였다)
}`;

export class RealSky extends DayNight {
  constructor({ skyline } = {}) {
    super(); this.real = true; this.A = new Atmos(); this.D = sunDay(SEASON.doy); this.air = { haze: 0.35, wet: 0, cover: 0.3, over: 0, rain: 0, kind: 'cu' }; this.gen = null; this.clouds = null;
    this.data = new Uint16Array(VW * VH * 4); this.tex = new THREE.DataTexture(this.data, VW, VH, THREE.RGBAFormat, THREE.HalfFloatType); this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter; const V3 = () => ({ value: new THREE.Vector3() }), old = this.sky.material.uniforms, s = this.s;
    const U = this.U = { ...old, tView: { value: this.tex }, tCloudA: { value: null }, tCloudB: { value: null }, uCloudT: { value: 0 }, uSunCol: V3(), uCS: V3(), uCA: V3(), uGlow: V3(), uCityC: V3(), uDeck: V3(), uK: { value: 1 }, uCover: { value: 0 }, uOver: { value: 0 }, uL: { value: 2000 }, uSkyOn: { value: 1 } }; U.uSunDir = { value: s.sunDir }; U.uMoonDir = { value: s.moonDir };
    this.sky.material = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: U, vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec3 vP;\n' + SKY_GLSL + '\nvoid main(){ gl_FragColor = vec4(skyAt(normalize(vP), 1.0), 1.0); }' });
    this.ready = true; this.update(0, 1 - this.dry, true);
  }
  /** 게임 분 m → 해 지는 시각부터 잰 시(0~24) */
  hours(m) {
    const D = this.D, S = hourAt(D, -0.83, true), E = e => hourAt(D, e, true) - S, M = e => hourAt(D, e, false) + 24 - S; if (m >= NIGHT) { const a = M(-0.83); return a + ((24 - a) * (m - NIGHT)) / SUN_UP; }
    if (m <= 4.2) return E(at(TWI, m)); if (m >= 14.3) return M(at(TWI2, m)); return E(-17) + ((M(-9) - E(-17)) * (m - 4.2)) / 10.1;
  }
  get clock() { return this.hourOf(this.m); }
  hourOf(m) { return this.D ? (hourAt(this.D, -0.83, true) + this.hours(m)) % 24 : super.hourOf(m); }
  set clock(h) { if (!this.D) { super.clock = h; return; } const x = (((h - hourAt(this.D, -0.83, true)) % 24) + 24) % 24; let a = 0, b = DAY_MIN; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (this.hours(m) < x) a = m; else b = m; } this.m = a % DAY_MIN; this.update(0, 1 - this.dry, true); }
  /** 날씨에서 온 공기: { haze 1km마다 흐려지는 몫, wet, cover 구름이 덮은 몫, over 온 하늘이 덮인 정도, rain 비 세기, kind 구름 종류, cirrus } */
  setAir(a) { Object.assign(this.air, a); }
  update(dt, rain, snap = false) {
    const s = super.update(dt, rain, snap); if (!this.ready) return s; const A = this.A, a = this.air, h = this.clock, sd = sunAt(this.D, h), md = sunAt({ dec: -this.D.dec, noon: this.D.noon + 12 }, h), sy = sd[2], el = Math.asin(sy) / RAD, U = this.U;
    s.sunDir.set(sd[0], sd[2], -sd[1]); s.moonDir.set(md[0], md[2], -md[1]); s.glowDir.set(sd[0], 0, -sd[1]).normalize();
    // 공기와 하늘 표: 조금씩 만든다(바로 바꿀 때만 한꺼번에)
    if (snap || !A.bm) { this.gen = null; if (!A.bm || Math.abs(A.haze / a.haze - 1) > 0.01) A.air(a.haze, a.wet); A.row = 0; A.build(sy); this.push(); }
    else { if (!this.gen && !A.row && Math.abs(A.haze / a.haze - 1) > 0.04) this.gen = A.table(a.haze, a.wet); if (this.gen) { const t = performance.now(); while (performance.now() - t < 1) if (this.gen.next().done) { this.gen = null; break; } } else { /* 해가 지평선에서 12도 안에 있을 때만 하늘이 빨리 바뀐다. 나머지는 두 프레임에 한 줄이면 2초에 한 번 새로 된다(2026-12-28: 늘 프레임마다 네 줄씩 만들어 1ms를 썼다) */ const n = this.fast ? 8 : Math.abs(el) < 12 ? 2 : (this.turn = (this.turn | 0) + 1) & 1; if (n && A.build(sy, n)) this.push(); } }
    // 땅이 받는 빛. 온통 흐리면 해와 하늘의 빛이 구름을 지나며 줄고 색이 고르게 섞인다
    const S = A.sun(0.03, sy), Sc = A.sun(2, sy), up = Math.max(0, sy), over = a.over, tau = 0.32 - 0.18 * a.rain, tot = [0, 1, 2].map(c => A.E[c] + S[c] * up), g = lum(tot), Ed = [0, 1, 2].map(c => A.E[c] * (1 - over) + (tot[c] * 0.7 + g * 0.3) * tau * over), sunK = (1 - over) ** 2 * (1 - 0.35 * a.cover);
    const got = lum(Ed) + lum(S) * up * sunK, p = 0.25 + 0.35 * sst(-2, 12, el), target = at(EXPO, el) * (got / Math.max(1e-12, g)) ** p, k = target / Math.max(got, 1e-8); this.K = k; // 밤에는 더 올리지 않는다: 하늘이 까매지고 도시 불빛이 남는다
    const glow = this.lamp * 0.026, G = CITY.map(c => c * glow), Eg = Math.PI * glow * (1.3 + 1.1 * over);
    const set = (v, c, q = 1) => v.set ? v.set(c[0] * q, c[1] * q, c[2] * q) : 0, soft = 0.22 * (1 - sst(0, 15, el)), gE = lum(Ed), E = Ed.map((x, i) => (x * (1 - soft) + gE * soft) * k + CITY[i] * Eg), hm = Math.max(E[0], E[1], E[2], 1e-6);
    // 위에서 오는 빛의 일부는 해 진 쪽·달 쪽에서 온다
    const wSun = sst(-0.015, 0.06, sy) * sunK, tw = 0.22 * (1 - sst(-0.015, 0.06, sy)) * (1 - over), moon = s.moonW * (1 - over) * sst(0, 0.15, md[2]) * sst(-9, -14, el) * 0.09, sunI = S.map(x => x * k * sunK), sm = Math.max(sunI[0], sunI[1], sunI[2]);
    s.hemiS.setRGB(E[0] / hm, E[1] / hm, E[2] / hm); s.hemiI = hm * (1 - tw); const alb = 0.16, gr = [0, 1, 2].map(c => (E[c] + sunI[c] * up) * alb); s.hemiG.setRGB(gr[0] / (hm * (1 - tw)), gr[1] / (hm * (1 - tw)), gr[2] / (hm * (1 - tw)));
    { const f = tw * hm * 2.2, n = sm + f + moon || 1e-9, c = s.dirC, H = s.hemiS; c.setRGB((sunI[0] + H.r * f + moon) / n, (sunI[1] + H.g * f + 0.95 * moon) / n, (sunI[2] + H.b * f + 0.86 * moon) / n); s.dirI = n; const q = new THREE.Vector3(s.sunDir.x, 0, s.sunDir.z).normalize().multiplyScalar(0.8); q.y = 0.6; s.dir.set(s.sunDir.x, Math.max(0.03, s.sunDir.y), s.sunDir.z).normalize().multiplyScalar(sm / n).addScaledVector(q, f / n).addScaledVector(s.moonDir, moon / n).normalize(); } // 해 + 해 진 쪽 하늘 + 달. 뚝 바뀌지 않게 섞는다
    s.wSun = wSun; s.sunUp = sunK > 0.003 ? sst(-0.015, 0.06, sy) : 0; s.exposure = 1; // sunUp: 해가 떠 있는 몫. 그림자의 세기로 쓴다(건물이 가리면 볕은 다 가려진다. 구름에 준 볕은 볕의 세기에 이미 들어 있다)
    // 하늘 셰이더
    U.uK.value = k * (this.ref || 1); set(U.uGlow.value, G); set(U.uSunCol.value, S.map(x => x / Math.max(1e-6, S[0], S[1], S[2]))); U.uSunK.value = 60 * Math.max(S[0], S[1], S[2]) * (1 - over); set(U.uCS.value, Sc, (k / Math.PI) * (1 - 0.97 * over)); set(U.uCA.value, A.E, k / Math.PI); set(U.uDeck.value, Ed, k / Math.PI); U.uCover.value = a.cover; U.uOver.value = over;
    U.uStar.value = 0.4 * (1 - over) * (1 - a.cover * 0.5) * sst(-8, -14, el); U.uMoonK.value = (1 - over) * sst(-2, -8, el) * (md[2] > -0.02 ? 1 : 0); U.uL.value = this.L = 1000 / a.haze; U.uSkyWin.value = this.lamp * Math.min(1, k / 135); U.uSkyOn.value = s.winOn ?? 1; // 먼 스카이라인의 창도 가까운 창과 같이: 해가 덜 졌을 때는 바깥빛에 묻히고(uDayK), 밤이 깊으면 줄어든다(2026-12-28: 노을 질 때 먼 창만 하얗게 박혀 있었다)
    const day = [0, 1, 2].map(c => 0.34 * ((E[c] * 0.55) + (sunI[c] * 0.3)) / Math.PI); set(U.uCityC.value, day); s.city = day;
    // 유리·차·안개가 읽는 하늘 세 색: 지평선·중간·머리 위(옆으로 고르게 평균)
    const o = [0, 0, 0]; for (const [n, e] of [['hor', 2], ['mid', 17], ['zen', 70], ['fog', 1.5]]) { const v = [0, 0, 0]; for (const z of [0.4, 1.2, 2, 2.8]) { A.read(e * RAD, z, o); for (let c = 0; c < 3; c++) v[c] += (o[c] * k) / 4; } const y = Math.sin(e * RAD), gl = 0.22 + 0.78 * Math.exp(-e * RAD * 4), cc = n === 'fog' || n === 'hor' ? 0 : a.cover * (1 - over); for (let c = 0; c < 3; c++) { const deck = ((Ed[c] * k) / Math.PI) * (1 + 2 * y) * 0.4286 + G[c] * 2.6 * (0.55 + 0.45 * Math.exp(-y * 3)), white = (A.E[c] * 0.8 + Sc[c] * 0.3) * (k / Math.PI); v[c] = (v[c] * (1 - cc) + white * cc + G[c] * gl) * (1 - over) + deck * over; } s[n].setRGB(v[0], v[1], v[2]); }
    this.clouds?.want(s.sunDir, a, this.drift, snap); if (this.clouds) { U.tCloudA.value = this.clouds.a; U.tCloudB.value = this.clouds.b; U.uCloudT.value = this.clouds.t; }
    return s;
  }
  push() { const V = this.A.view, D = this.data, f = THREE.DataUtils.toHalfFloat, q = 1 / Math.max(1e-12, lum(this.A.E)); this.ref = 1 / q; for (let i = 0; i < D.length; i++) D[i] = f(Math.min(60000, V[i] * q)); this.tex.needsUpdate = true; }
  /** 구름 그림을 그릴 준비(화면이 있을 때만) */
  attach(renderer, opt) { this.clouds = new CloudMap(renderer, opt); this.update(0, 1 - this.dry, true); }
}
