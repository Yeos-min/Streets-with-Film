// 낮과 밤(2026-12-11, 예오스: 낮밤이 없다. 일출·일몰·블루아워를 다 즐기고 싶다. 낮:밤 = 1:2, 하루 길이는 Claude가 정한다).
// - 하루 24분: 해가 떠 있는 8분(아침 노을 → 낮 → 저녁 노을), 해가 진 16분(초저녁 블루아워 → 밤 → 새벽 블루아워).
// - 처음 여는 시각은 해 진 뒤 1분(초저녁). 이 시각의 값은 낮밤을 넣기 전의 거리(예오스가 봐 온 초저녁)와 같다. 달라진 것은 노을빛의 방향뿐(해가 진 쪽 = 길 끝).
// - 해의 길: 뒤에서 떠서 왼쪽 낮은 하늘(가장 높을 때 32도)을 지나 길 끝으로 진다. 가상의 거리라 실제 방위·해의 길과 다르다.
//   낮 동안 길 오른쪽 건물 앞면이 볕을 받고, 해 질 때 마지막 30초쯤은 해가 길 끝에 곧게 내려앉는다(뜰 때는 뒤쪽 길 끝에서).
// - 날씨(weather.js)와 이어진다: 비가 오면 구름이 덮이고 해·달·별이 가려지며 하늘이 잿빛이 된다. 그치면 구름이 걷힌다.
// - 그림자는 없다(이 거리는 그림자를 그리지 않는다). 낮에는 해 쪽 면이 밝고 반대쪽이 어두운 정도까지다.
// - T를 누르고 있으면 시간이 60배로 흐른다(확인용). 주소 ?time=시(0~24, 예: 12, 17.5, 22)로 시각을 정해 열 수 있다.
// 시간 배분, 해의 길, 모든 색과 밝기는 Claude가 정했다(예오스 결정 아님).
import * as THREE from 'three';
import { makeSkyline } from './skyline.js';

export const DAY_MIN = 24, SUN_UP = 8, START_M = 1.0; // 하루(분), 해가 떠 있는 시간(분), 처음 시각(해 진 뒤 분)
const NIGHT = DAY_MIN - SUN_UP, TILT = (32 * Math.PI) / 180, AXIS = (6 * Math.PI) / 180; // 해가 가장 높을 때 32도, 6도 아래에서는 길 방향

// 열쇠 장면들. m = 해가 진 뒤 지난 분. 색은 화면색(hex), 배열은 곱하거나 더하는 값(선형).
// zen·mid·hor 하늘(꼭대기·중간·지평선), glow 해 쪽 지평선 빛, fog 안개, cShade 구름이 하늘에 곱하는 값, cAdd 구름에 늘 더하는 빛(밤의 도시 불빛),
// cWhite 갠 날 구름의 흰빛, cSunT 해 가까운 구름의 물든 빛, grey 비 올 때 하늘이 잿빛이 되는 정도, hemi 하늘빛, dir 해·노을·달빛,
// winOn 켜진 창의 몫, lightK 바닥에 구운 가로등·가게 불빛의 세기, wallL 그 불빛이 벽 아래쪽을 비추는 세기, signAmb 불 꺼진 간판 면의 밝기
const K = [
  { m: 0, zen: '#2f4c96', mid: '#8479b2', hor: '#ee9a6c', glow: '#ff9650', glowK: 1.15, fog: '#93859c', cShade: [0.62, 0.60, 0.70], cAdd: [0, 0, 0], cWhite: [0.05, 0.04, 0.05], cSunT: [0.9, 0.38, 0.22], grey: 0.45,
    hemiS: '#b8b6de', hemiG: '#3a3436', hemiI: 1.6, rainDim: 0.12, dirC: '#ff9c60', dirI: 1.0, rainSun: 0.8, sunC: '#ff9a5a', sunK: 14, moonK: 0, moonW: 0, star: 0,
    winOn: 0.85, winI: 0.75, lightK: 0.8, wallL: 0, signAmb: 0.42, exposure: 1, bloomS: 0.3, bloomT: 1.2, walker: 1.3 },
  // 초저녁(처음 시각): 낮밤을 넣기 전의 값 그대로
  { m: 1.0, zen: '#33497b', mid: '#5b71a3', hor: '#94a2c4', glow: '#b1a3b9', glowK: 0.846, fog: '#717fa0', cShade: [0.70, 0.73, 0.80], cAdd: [0, 0, 0], cWhite: [0.02, 0.02, 0.03], cSunT: [0.25, 0.12, 0.10], grey: 0,
    hemiS: '#a9bbe6', hemiG: '#2c2e38', hemiI: 1.25, rainDim: 0, dirC: '#c6cfe9', dirI: 0.32, rainSun: 0, sunC: '#ff9a5a', sunK: 0, moonK: 0, moonW: 0, star: 0,
    winOn: 1, winI: 0.75, lightK: 1, wallL: 0, signAmb: 0.21, exposure: 1, bloomS: 0.32, bloomT: 1.15, walker: 1 },
  { m: 2.8, zen: '#182650', mid: '#2d3f76', hor: '#55659a', glow: '#7f79a8', glowK: 0.6, fog: '#3c4770', cShade: [0.78, 0.78, 0.86], cAdd: [0.004, 0.004, 0.006], cWhite: [0.008, 0.008, 0.012], cSunT: [0.05, 0.02, 0.03], grey: 0.15,
    hemiS: '#8698d2', hemiG: '#20222c', hemiI: 0.78, rainDim: 0, dirC: '#aab4dd', dirI: 0.2, rainSun: 0, sunC: '#ff9a5a', sunK: 0, moonK: 0.6, moonW: 0.4, star: 0.35,
    winOn: 1, winI: 0.78, lightK: 1, wallL: 0.6, signAmb: 0.14, exposure: 1.03, bloomS: 0.34, bloomT: 1.12, walker: 0.7 },
  { m: 4.2, zen: '#080d20', mid: '#111935', hor: '#27294a', glow: '#3a3358', glowK: 0.35, fog: '#191e33', cShade: [0.95, 0.9, 1.0], cAdd: [0.012, 0.010, 0.016], cWhite: [0.004, 0.004, 0.006], cSunT: [0, 0, 0], grey: 0.2,
    hemiS: '#5d6db0', hemiG: '#17181f', hemiI: 0.44, rainDim: 0, dirC: '#8fa2e0', dirI: 0.12, rainSun: 0.5, sunC: '#ff9a5a', sunK: 0, moonK: 1, moonW: 1, star: 1,
    winOn: 0.95, winI: 0.8, lightK: 1, wallL: 1, signAmb: 0.09, exposure: 1.08, bloomS: 0.36, bloomT: 1.1, walker: 0.5 },
  { m: 9, same: 3, winOn: 0.5 },   // 깊은 밤: 켜진 창이 줄어든다
  { m: 13, same: 3, winOn: 0.3 },
  { m: 14.3, zen: '#111a3a', mid: '#22305c', hor: '#4b5486', glow: '#7c6f9e', glowK: 0.5, fog: '#2c3658', cShade: [0.85, 0.83, 0.92], cAdd: [0.006, 0.006, 0.009], cWhite: [0.008, 0.008, 0.012], cSunT: [0.04, 0.02, 0.03], grey: 0.15,
    hemiS: '#7385c4', hemiG: '#1c1e28', hemiI: 0.6, rainDim: 0, dirC: '#a8a8d8', dirI: 0.14, rainSun: 0.3, sunC: '#ffa27a', sunK: 0, moonK: 0.7, moonW: 0.6, star: 0.5,
    winOn: 0.28, winI: 0.8, lightK: 1, wallL: 0.8, signAmb: 0.11, exposure: 1.05, bloomS: 0.34, bloomT: 1.12, walker: 0.6 },
  { m: 15.3, zen: '#2b4176', mid: '#566a9f', hor: '#a09cc2', glow: '#d3a2b0', glowK: 0.85, fog: '#6c7798', cShade: [0.70, 0.72, 0.80], cAdd: [0, 0, 0], cWhite: [0.02, 0.02, 0.03], cSunT: [0.3, 0.14, 0.14], grey: 0.1,
    hemiS: '#a6b5e2', hemiG: '#2a2c36', hemiI: 1.1, rainDim: 0, dirC: '#d0c8e2', dirI: 0.28, rainSun: 0, sunC: '#ffa27a', sunK: 0, moonK: 0.3, moonW: 0, star: 0.05,
    winOn: 0.32, winI: 0.75, lightK: 0.95, wallL: 0.15, signAmb: 0.19, exposure: 1, bloomS: 0.32, bloomT: 1.15, walker: 0.9 },
  { m: 16, zen: '#324e98', mid: '#8683b6', hor: '#f0a288', glow: '#ff9c72', glowK: 1.1, fog: '#978b9f', cShade: [0.64, 0.62, 0.72], cAdd: [0, 0, 0], cWhite: [0.05, 0.04, 0.05], cSunT: [0.9, 0.42, 0.3], grey: 0.45,
    hemiS: '#bab8de', hemiG: '#3a3538', hemiI: 1.6, rainDim: 0.12, dirC: '#ffb48a', dirI: 0.95, rainSun: 0.8, sunC: '#ffa27a', sunK: 14, moonK: 0, moonW: 0, star: 0,
    winOn: 0.3, winI: 0.75, lightK: 0.75, wallL: 0, signAmb: 0.42, exposure: 1, bloomS: 0.3, bloomT: 1.2, walker: 1.3 },
  { m: 17, zen: '#3a6cc4', mid: '#93aadc', hor: '#f6c9a0', glow: '#ffc490', glowK: 0.9, fog: '#aeacbc', cShade: [0.66, 0.67, 0.74], cAdd: [0, 0, 0], cWhite: [0.22, 0.2, 0.2], cSunT: [0.5, 0.3, 0.2], grey: 0.65,
    hemiS: '#c4d0f0', hemiG: '#4a4642', hemiI: 1.9, rainDim: 0.2, dirC: '#ffc08a', dirI: 2.0, rainSun: 0.8, sunC: '#ffd9a0', sunK: 12, moonK: 0, moonW: 0, star: 0,
    winOn: 0.18, winI: 0.72, lightK: 0.4, wallL: 0, signAmb: 0.7, exposure: 1, bloomS: 0.22, bloomT: 1.4, walker: 1.7 },
  { m: 18.2, zen: '#2f6fd4', mid: '#5f9be6', hor: '#a9cdf0', glow: '#ffffff', glowK: 0.3, fog: '#a9c0dc', cShade: [0.66, 0.68, 0.72], cAdd: [0, 0, 0], cWhite: [0.34, 0.34, 0.35], cSunT: [0.25, 0.24, 0.2], grey: 0.8,
    hemiS: '#dbe7ff', hemiG: '#5c5c5a', hemiI: 2.5, rainDim: 0.28, dirC: '#fff0da', dirI: 2.1, rainSun: 0.85, sunC: '#fff6e6', sunK: 10, moonK: 0, moonW: 0, star: 0,
    winOn: 0, winI: 0.7, lightK: 0.12, wallL: 0, signAmb: 0.85, exposure: 1, bloomS: 0.16, bloomT: 1.6, walker: 2.0 },
  { m: 22, same: 10 },
  { m: 23.1, zen: '#3566be', mid: '#8fa2d6', hor: '#f6bd84', glow: '#ffbb6e', glowK: 1.0, fog: '#b0a8b4', cShade: [0.66, 0.66, 0.74], cAdd: [0, 0, 0], cWhite: [0.2, 0.17, 0.16], cSunT: [0.6, 0.32, 0.18], grey: 0.65,
    hemiS: '#c6cdee', hemiG: '#4c443c', hemiI: 1.85, rainDim: 0.2, dirC: '#ffb066', dirI: 2.1, rainSun: 0.8, sunC: '#ffd9a0', sunK: 13, moonK: 0, moonW: 0, star: 0,
    winOn: 0.45, winI: 0.72, lightK: 0.4, wallL: 0, signAmb: 0.7, exposure: 1, bloomS: 0.22, bloomT: 1.4, walker: 1.7 },
];
const COL = ['zen', 'mid', 'hor', 'glow', 'fog', 'hemiS', 'hemiG', 'dirC', 'sunC'], VEC = ['cShade', 'cAdd', 'cWhite', 'cSunT'];
for (const [i, k] of K.entries()) { if (k.same !== undefined) { const { m, same, ...over } = k; K[i] = { ...K[same], ...over, m }; } }
for (const k of K) for (const c of COL) k[c] = new THREE.Color(k[c]);
const NUM = Object.keys(K[0]).filter(n => n !== 'm' && !COL.includes(n) && !VEC.includes(n));
// 가로등: 해 지기 20초쯤 전에 켜지고 해 뜨기 직전에 꺼진다. 간판: 저녁 노을 때 켜지고 아침 노을 때 꺼진다(해 진 뒤 분)
const LAMP = [DAY_MIN - 0.35, 15.85], SIGN = [22.9, 16.4];
const inRange = (m, [a, b]) => (a < b ? m >= a && m < b : m >= a || m < b);
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// 하늘 색 계산은 함수로 떼어 둔다. 먼 곳 안개(fogsky.js)가 같은 함수로 그 방향의 하늘 색을 구해, 안개에 다 묻힌 건물이 하늘과 똑같은 색이 되게 한다(2026-12-12)
export const SKY_GLSL = `uniform vec3 cZ, cM, cH, cG, uGlowDir, uSunDir, uMoonDir, cShade, cAdd, cWhite, cSunT, uSunCol, cF;
uniform float uCity, uFarK, uGlowK, uCov, uDry, uStar, uSunK, uMoonK, uDrift;
uniform sampler2D tSkyline; uniform vec3 uSkyDk; uniform float uEyeY; uniform float uSkyWin;
// 「먼 스카이라인」 창문: 칸(가로 기둥 3m, 세로 층 3.4m)마다 켜졌는지 정한다. 7칸씩을 한 건물로 보고 건물마다 켜진 몫이 다르다(꺼진 건물, 환한 사무실).
// 칸이 화면 한 칸보다 작아지면 하나하나 그리지 않고 평균 밝기로 바꾼다(멀리서 반짝이지 않게). 흐림은 칸의 0.12 + 화면 한 칸
float hw(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 skyWin(vec2 g, vec2 fw, float seed){
  vec2 id = floor(g), f = fract(g);
  float b = hw(vec2(floor(g.x / 7.0), seed)), p = mix(0.12, 0.75, b);
  float on = step(1.0 - p, hw(id + seed * 13.1));
  vec2 sf = 0.12 + fw * 1.2;
  float m = smoothstep(0.3 + sf.x, 0.3 - sf.x, abs(f.x - 0.5)) * smoothstep(0.22 + sf.y, 0.22 - sf.y, abs(f.y - 0.5));
  vec3 col = mix(vec3(1.0, 0.72, 0.42), vec3(0.82, 0.9, 1.0), step(0.55, hw(id.yx + seed * 3.7)));
  return mix(col * on * m, vec3(0.91, 0.81, 0.71) * p * 0.26, smoothstep(0.3, 0.8, max(fw.x, fw.y)));
}
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float hash3(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += a * vn(p); p = p * 2.02 + 7.3; a *= 0.5; } return s; }
vec3 skyAt(vec3 d, float skl){ // skl: 먼 스카이라인을 그릴지(하늘 1, 안개 0)
  float t = max(d.y, 0.0);
  vec3 c = mix(cH, cM, smoothstep(0.0, 0.3, t)); c = mix(c, cZ, smoothstep(0.25, 0.95, t));
  // 해 쪽 지평선이 밝다(진 뒤에도 그쪽에 빛이 남는다)
  float g = pow(max(dot(normalize(vec3(d.x, 0.0, d.z)), uGlowDir), 0.0), 2.0) * (1.0 - smoothstep(0.0, 0.4, t));
  c = mix(c, cG, g * uGlowK);
  // 「먼 도시」 A: 지평선 바로 위(2도쯤)는 안개색. 멀리 안개에 묻힌 건물과 하늘 사이에 밝은 틈이 안 생기게
  c = mix(c, mix(cF, c, smoothstep(0.0, 0.035, t)), uFarK); // uFarK: 도시 모드에서만 1(예전 거리는 그대로)
  // 구름: 두꺼운 데는 어둡고 얇은 데는 밝다. 비가 그치면 걷힌다(uCov만큼 문턱이 올라간다). 천천히 흘러간다.
  vec2 uv = d.xz / (t + 0.18) * 0.9 + vec2(0.004, 0.0015) * uDrift;
  float n = fbm(uv * 0.7 + vec2(3.0, 1.0)), n2 = fbm(uv * 2.3 - 5.0);
  float cl = smoothstep(0.38 + uCov, 0.72 + uCov, n * 0.75 + n2 * 0.35) * smoothstep(0.0, 0.12, t);
  float above = smoothstep(-0.012, 0.012, d.y), sd = max(dot(d, uSunDir), 0.0), md = max(dot(d, uMoonDir), 0.0);
  vec3 sky = c * 1.06;
  // 별: 방향을 잘게 나눈 칸 가운데 일부에 점 하나씩
  vec3 sp = d * 170.0, sc = floor(sp); float sh = hash3(sc);
  sky += vec3(0.9, 0.95, 1.0) * step(0.985, sh) * smoothstep(0.3, 0.05, length(fract(sp) - 0.5)) * (0.4 + 1.2 * fract(sh * 91.7)) * uStar * above * skl;
  // 해와 달(구름 뒤에서는 가려진다)
  sky += uSunCol * (smoothstep(0.99972, 0.9998, sd) * uSunK + pow(sd, 700.0) * uSunK * 0.06 + pow(sd, 48.0) * uSunK * 0.012) * above * skl; // skl: 안개(먼 건물)에는 해·달·별을 넣지 않는다
  // 달(2026-12-12 고침, 예오스: 너무 크고 부자연스럽다): 전에는 지름 3.3도의 납작한 원판(실제의 6배). 이제 실제와 같은 지름 0.55도,
  // 가장자리는 화면 한 칸만큼만 흐리고, 바다(어두운 무늬)와 가장자리가 조금 어두워지는 것, 둘레의 옅은 빛무리. 무늬·밝기는 Claude가 정했다
  float mAng = sqrt(max(0.0, 2.0 * (1.0 - md))), mR = 0.0048, mAA = max(fwidth(mAng), 1e-5), mDisc = 0.0;
  if (mAng < mR * 1.5) {
    vec3 mx = normalize(cross(uMoonDir, vec3(0.0, 1.0, 0.0))), my = cross(mx, uMoonDir), mt = d - uMoonDir * md;
    vec2 mu = vec2(dot(mt, mx), dot(mt, my)) / mR;
    float mare = smoothstep(0.42, 0.68, fbm(mu * 1.7 + vec2(4.0, 1.3))), limb = sqrt(max(0.0, 1.0 - dot(mu, mu)));
    mDisc = smoothstep(mR + mAA, mR - mAA, mAng) * (0.72 + 0.28 * limb) * (1.0 - 0.3 * mare);
  }
  sky += vec3(0.86, 0.9, 1.0) * (mDisc * 1.25 + pow(md, 2000.0) * 0.12 + pow(md, 160.0) * 0.035) * uMoonK * above * skl;
  vec3 cloud = c * cShade + cAdd + cWhite * uDry + cSunT * pow(sd, 5.0) * uDry + vec3(0.86, 0.9, 1.0) * pow(md, 40.0) * 0.05 * uMoonK;
  // 「먼 도시」 D: 밤에는 스카이라인 바로 위 하늘에 도시 불빛이 번진다(비구름이 끼면 더)
  vec3 o = mix(sky, cloud, cl) + vec3(0.06, 0.032, 0.014) * uCity * uFarK * smoothstep(0.0, 0.03, t) * (1.0 - smoothstep(0.03, 0.4, t));
  // 「먼 스카이라인」(skyline.js): 겹마다 그 방향 하늘색을 어둡게 한다(가까운 겹이 가장 어둡다). 밑동은 지평선 안개에 묻힌다
  // 겹마다 그 거리(900m·1.4km·2.2km)의 땅(높이 0)에 서 있다: 눈이 높으면(언덕·높은 데) 그만큼 밑동이 지평선 아래로 내려간다. 밑동 아래는 이어진 지붕(가득)
  float az = atan(d.z, d.x) * 0.15915494 + 0.5;
  vec2 dA = vec2(fwidth(az) * 360.0, fwidth(d.y) * 57.2958); // 화면 한 칸이 몇 도(가지 밖에서 구한다)
  if (skl > 0.0 && d.y < 0.18) {
    float o3 = 0.012 / 0.19;
    vec3 sv = (vec3(d.y) + uEyeY / vec3(900.0, 1400.0, 2200.0) + 0.012) / 0.19, L;
    L.r = sv.x <= o3 ? 1.0 : texture2D(tSkyline, vec2(az * 3.0, min(sv.x, 0.999))).r;
    L.g = sv.y <= o3 ? 1.0 : texture2D(tSkyline, vec2(az * 4.0, min(sv.y, 0.999))).g;
    L.b = sv.z <= o3 ? 1.0 : texture2D(tSkyline, vec2(az * 5.0, min(sv.z, 0.999))).b;
    vec3 hz = mix(vec3(0.55), vec3(1.0), smoothstep(vec3(o3), vec3(o3 + 0.07), sv)); // 밑동은 땅 안개로 옅다
    vec3 o0 = o;
    o = mix(o, o0 * (1.0 - uSkyDk.z * hz.z), L.b);
    o = mix(o, o0 * (1.0 - uSkyDk.y * hz.y), L.g);
    o = mix(o, o0 * (1.0 - uSkyDk.x * hz.x), L.r);
    if (uSkyWin > 0.0) { // 창문: 칸 크기(도) = 3m·3.4m ÷ (거리 ÷ 1.6). 1.6은 skyline.js의 S와 같아야 한다. 앞 겹에 가린 만큼 뒤 겹 창은 안 보인다
      vec3 cw = 3.0 * 57.2958 * 1.6 / vec3(900.0, 1400.0, 2200.0), ch = cw * (3.4 / 3.0), vd = (sv - o3) * 10.886;
      vec3 w = smoothstep(vec3(0.55), vec3(0.95), L) * hz;
      float vr = w.x, vg = w.y * (1.0 - L.r), vb = w.z * (1.0 - L.r) * (1.0 - L.g);
      vec3 e = skyWin(vec2(az * 360.0 / cw.x, vd.x / ch.x), dA / vec2(cw.x, ch.x), 1.0) * 0.34 * vr;
      e += skyWin(vec2(az * 360.0 / cw.y, vd.y / ch.y), dA / vec2(cw.y, ch.y), 2.0) * 0.24 * vg;
      e += skyWin(vec2(az * 360.0 / cw.z, vd.z / ch.z), dA / vec2(cw.z, ch.z), 3.0) * 0.16 * vb;
      o += e * uSkyWin;
    }
  }
  // 도시 모드: 지평선 한참 아래(3~7도 밑)는 어두운 땅색. 거기는 늘 땅에 가려 있고, 바닥 면 사이의 실틈으로만 보인다(틈이 밝은 하늘색 점으로 반짝이지 않게. 2026-12-11)
  o = mix(o, vec3(0.012, 0.013, 0.016), uFarK * smoothstep(-0.05, -0.12, d.y));
  return o;
}`;
const SKY_FS = 'varying vec3 vP;\n' + SKY_GLSL + '\nvoid main(){ gl_FragColor = vec4(skyAt(normalize(vP), 1.0), 1.0); }';

/** 갠 낮의 볕: 햇빛을 몇 배 더(boost), 하늘빛을 얼마나 덜(cut), 노출을 얼마나 낮출지(exp). 숫자는 Claude가 정했다 */
export const SUNNY = { boost: 1.8, cut: 0.3, exp: 0.12 };
export class DayNight {
  constructor({ m = START_M } = {}) {
    this.skyDk = 1; // 「먼 스카이라인」 진하기 배율(주소 ?skydk=1.5, 0이면 끔)
    this.m = m; this.fast = false; this.dry = 0; this.lamp = inRange(m, LAMP) ? 1 : 0; this.sign = inRange(m, SIGN) ? 1 : 0; this.drift = 0;
    const s = this.s = { sunDir: new THREE.Vector3(), moonDir: new THREE.Vector3(), dir: new THREE.Vector3(), glowDir: new THREE.Vector3() };
    for (const c of COL) s[c] = new THREE.Color(); for (const v of VEC) s[v] = new THREE.Vector3();
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(2000, 48, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { cZ: { value: s.zen }, cM: { value: s.mid }, cH: { value: s.hor }, cG: { value: s.glow }, uGlowDir: { value: s.glowDir }, uSunDir: { value: s.sunDir }, uMoonDir: { value: s.moonDir },
        cShade: { value: s.cShade }, cAdd: { value: s.cAdd }, cWhite: { value: s.cWhite }, cSunT: { value: s.cSunT }, uSunCol: { value: s.sunC }, cF: { value: s.fog }, tSkyline: { value: makeSkyline() }, uSkyDk: { value: new THREE.Vector3() }, uEyeY: { value: 1.6 }, uEyeH: { value: 1.6 }, uSkyWin: { value: 0 }, uCity: { value: 0 }, uFarK: { value: 0 },
        uGlowK: { value: 0 }, uCov: { value: 0 }, uDry: { value: 0 }, uStar: { value: 0 }, uSunK: { value: 0 }, uMoonK: { value: 0 }, uDrift: { value: 0 } },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: SKY_FS,
    }));
    this.sky.renderOrder = -1;
    this.update(0, 1, true);
  }
  /** 시계(0~24시): 해가 떠 있는 동안이 6:30~17:30 */
  get clock() { return this.hourOf(this.m); }
  /** 게임 분 m(0~24) → 시계의 시 */
  hourOf(m) { return (m < NIGHT ? 17.5 + m * (13 / NIGHT) : 6.5 + (m - NIGHT) * (11 / SUN_UP)) % 24; }
  set clock(h) { h = ((h % 24) + 24) % 24; this.m = h >= 6.5 && h < 17.5 ? NIGHT + (h - 6.5) * (SUN_UP / 11) : (((h - 17.5 + 24) % 24) * NIGHT) / 13; this.update(0, 1 - this.dry, true); }
  get clockText() { const h = this.clock, hh = Math.floor(h), mm = Math.floor((h - hh) * 60); return String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0'); }
  /** dt초 흐른다. rain = 비 세기(0~1). snap이면 가로등·구름이 바로 그 시각의 상태가 된다 */
  update(dt, rain, snap = false) {
    const sp = this.fast ? 60 : 1; this.m = (this.m + (dt * sp) / 60) % DAY_MIN; this.drift += dt * sp;
    const m = this.m, s = this.s;
    // 구름은 비보다 천천히 바뀐다
    this.dry = snap ? 1 - rain : this.dry + (1 - rain - this.dry) * Math.min(1, (dt * sp) / 40);
    const dry = this.dry, wet = 1 - dry;
    let i = K.length - 1; while (i > 0 && K[i].m > m) i--;
    const a = K[i], b = K[(i + 1) % K.length], span = (b.m - a.m + DAY_MIN) % DAY_MIN || DAY_MIN, t = ((m - a.m + DAY_MIN) % DAY_MIN) / span;
    for (const c of COL) s[c].copy(a[c]).lerp(b[c], t);
    for (const v of VEC) s[v].set(a[v][0] + (b[v][0] - a[v][0]) * t, a[v][1] + (b[v][1] - a[v][1]) * t, a[v][2] + (b[v][2] - a[v][2]) * t);
    for (const n of NUM) s[n] = a[n] + (b[n] - a[n]) * t;
    // 비가 오면 하늘과 안개가 잿빛으로
    const g = s.grey * wet;
    for (const c of ['zen', 'mid', 'hor', 'fog']) { const C = s[c], l = 0.2126 * C.r + 0.7152 * C.g + 0.0722 * C.b; C.r += (l * 0.94 - C.r) * g; C.g += (l * 0.97 - C.g) * g; C.b += (l * 1.03 - C.b) * g; }
    s.hemiI *= 1 - s.rainDim * wet; s.dirI *= 1 - s.rainSun * wet;
    // 해: 뒤(+z)에서 떠서 왼쪽(-x) 낮은 하늘을 지나 길 끝(-z)으로 진다. 높이 6도 아래에서는 길과 같은 방향에 있다가(길 끝에서 곧게 뜨고 진다),
    // 높아질수록 옆으로 돌아 가장 높을 때 바로 왼쪽에 온다. 실제 해의 길(한 평면 위의 원)과는 다르게 그린 것이다.
    const up = m >= NIGHT, fr = up ? (m - NIGHT) / SUN_UP : m / NIGHT, el = (up ? 1 : -1) * TILT * Math.sin(Math.PI * fr);
    const x = Math.max(0, (Math.abs(el) - AXIS) / (TILT - AXIS)), off = (Math.PI / 2) * Math.pow(x * x * (3 - 2 * x), 0.6);
    const az = up ? (fr < 0.5 ? Math.PI - off : off) : (fr < 0.5 ? -off : off - Math.PI); // 길 끝 쪽에서 왼쪽으로 잰 각
    s.sunDir.set(-Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
    const mt = m / NIGHT, maz = ((60 - 100 * mt) * Math.PI) / 180, mel = ((18 + 30 * Math.sin(Math.PI * Math.min(1, Math.max(0, mt)))) * Math.PI) / 180;
    s.moonDir.set(Math.sin(maz) * Math.cos(mel), Math.sin(mel), -Math.cos(maz) * Math.cos(mel));
    s.glowDir.set(s.sunDir.x, 0, s.sunDir.z).normalize();
    // 비추는 빛의 방향: 낮에는 해, 해가 진 동안에는 서쪽 하늘(낮밤을 넣기 전과 같은 방향), 밤에는 달
    const wSun = sstep(-0.02, 0.09, s.sunDir.y), wMoon = s.moonW * (1 - wSun), wTwi = (1 - wSun) * (1 - s.moonW);
    s.dir.set(0, 0, 0).addScaledVector(_v.set(s.sunDir.x, Math.max(0.06, s.sunDir.y), s.sunDir.z).normalize(), wSun).addScaledVector(_v.set(-1, 0.55, 0.3).normalize(), wTwi).addScaledVector(s.moonDir, wMoon).normalize();
    // 「그림자」 갠 낮에는 햇빛을 세게, 하늘빛을 약하게 한다(볕 든 곳과 그늘의 차이). 비 오는 낮, 해 질 녘, 밤은 그대로다
    { const sun = dry * wSun; s.dirI *= 1 + SUNNY.boost * sun; s.hemiI *= 1 - SUNNY.cut * sun; s.exposure *= 1 - SUNNY.exp * sun; }
    // 가로등·간판은 정해진 때에 1.5초에 걸쳐 켜지고 꺼진다
    const step = (cur, on) => (snap ? (on ? 1 : 0) : Math.max(0, Math.min(1, cur + (on ? 1 : -1) * (dt / 1.5))));
    this.lamp = step(this.lamp, inRange(m, LAMP)); this.sign = step(this.sign, inRange(m, SIGN));
    s.lampOn = this.lamp; s.signOn = this.sign; s.wSun = wSun; s.sunUp = wSun * (0.15 + 0.85 * dry); // sunUp: 그림자의 세기
    this.sky.material.uniforms.uCity.value = this.lamp * (0.6 + 0.7 * wet); // 「먼 도시」 D: 가로등이 켜진 동안, 비구름이 끼면 더(세기는 Claude가 정했다)
    const u = this.sky.material.uniforms;
    u.uGlowK.value = s.glowK * (1 - 0.35 * wet); u.uCov.value = 0.17 * dry; u.uDry.value = dry; u.uStar.value = s.star * dry * dry;
    u.uSkyDk.value.set(0.42, 0.3, 0.19).multiplyScalar((1 - 0.3 * wet) * this.skyDk); // 「먼 스카이라인」 겹마다 어둡게 하는 몫. 비가 오면 더 뿌옇다(Claude가 정했다)
    u.uSkyWin.value = this.lamp * (1 - 0.3 * wet); // 「먼 스카이라인」 창문은 가로등과 같이 켜진다. 비 오면 조금 흐리다(Claude가 정했다)
    u.uSunK.value = s.sunK * dry * dry; u.uMoonK.value = s.moonK * (0.12 + 0.88 * dry); u.uDrift.value = this.drift;
    return s;
  }
}
const _v = new THREE.Vector3();
