// 젖은 바닥: 평면 반사(거울 카메라) + 세로로 길게 늘이는 흐림 + 물웅덩이 마스크.
// 방법을 고른 이유(Claude): 바닥이 완전히 평평해서 평면 반사가 가장 정확하고(시점에 맞게 비친 위치가 움직인다),
// 화면 공간 반사(SSR)와 달리 화면 밖·가려진 광원도 비친다. 반사 화면의 해상도와 흐림 횟수로 품질을 낮출 수 있다.
// 비용: 장면을 한 번 더 그린다(반사용 카메라). 그래서 반사 패스에서는 옥상 설비처럼 바닥에 안 비치는 것을 뺀다.
import { COVER, COVER_GLSL } from './cover.js';
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

import { shadowGLSL, SHADOW_U } from './shadow.js'; import { SHADE, SHADE_U, SHADE_GLSL } from './shade.js'; import { TILE_U, TILE_GLSL } from './lighttile.js';
export const REFLECT_LAYER = 1; // 반사 카메라에서 빼는 것(메인 카메라만 본다)

// ── 반사용 흐림: 한 방향 9탭 가우시안 ──
const blurMat = new THREE.ShaderMaterial({
  uniforms: { tSrc: { value: null }, uDir: { value: new THREE.Vector2() } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `uniform sampler2D tSrc; uniform vec2 uDir; varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tSrc, vUv) * 0.2270270;
      c += (texture2D(tSrc, vUv + uDir) + texture2D(tSrc, vUv - uDir)) * 0.1945946;
      c += (texture2D(tSrc, vUv + uDir * 2.0) + texture2D(tSrc, vUv - uDir * 2.0)) * 0.1216216;
      c += (texture2D(tSrc, vUv + uDir * 3.0) + texture2D(tSrc, vUv - uDir * 3.0)) * 0.0540541;
      c += (texture2D(tSrc, vUv + uDir * 4.0) + texture2D(tSrc, vUv - uDir * 4.0)) * 0.0162162;
      gl_FragColor = c;
    }`,
  depthTest: false, depthWrite: false,
});

const FLOOR_VS = `
uniform mat4 textureMatrix;
varying vec3 vW; varying vec4 vR;
attribute vec4 aS, aT; varying vec4 vS, vT; varying vec3 vRel; // 「도로망」 면마다 붙은 값(city/district.js)
#include <fog_pars_vertex>
void main(){
  vS = aS; vT = aT;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz; vRel = w.xyz - cameraPosition; vR = textureMatrix * w;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); // 구획 가운데에서 잰 자리를 바로 카메라 자리로(city/pack.js). 세계 좌표를 거치면 멀리서 mm씩 떨린다
  #ifdef PAINT
  // 「횡단보도 덮임」(2026-12-15, 예오스: 높이를 올리지 말고 깊이 오프셋으로) 건널목·정지선은 깊이만 카메라 쪽으로 PAINT_PULL(m) 당긴다(화면 자리는 그대로).
  //   비탈에서 교차로 바닥(부채꼴 삼각형)이 페인트(네 귀)보다 몇 cm 위로 지나가도 페인트가 보인다. 수치는 Claude
  mvPosition.xyz *= max(0.0, 1.0 - PAINT_PULL / length(mvPosition.xyz));
  #endif
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FLOOR_FS = `
${COVER_GLSL}
uniform sampler2D tSharp, tBlur, tLight;
uniform vec4 uLightRect;  // x0, y0, 1/폭, 1/높이 (2D 좌표)
${TILE_GLSL}
uniform vec3 uAmb;        // 하늘빛이 위를 보는 면에 주는 밝기
uniform vec3 uSun;        // 「그림자」 햇빛이 위를 보는 면에 주는 밝기(그늘에서는 빠진다)
__SHADOW__
uniform float uWetRefl;   // 웅덩이가 아닌 젖은 면의 반사 세기
uniform float uStreak;    // 흐린 반사의 밝기 보정(흐림이 빛을 넓게 펴서 어두워지는 만큼 되돌린다)
uniform float uSheen;     // 「초저녁 3」 젖은 면이 불빛을 번지게 하는 세기
uniform vec4 uCar[MAXC];  // 「2단계」 차마다 x, y, 방향(라디안), 브레이크(0/1)
uniform int uCarN;
uniform vec4 uLampG[12]; uniform int uLampN; uniform float uLampK; // 「방범등」(2026-12-11) 가까운 가로등·방범등의 자리(x, 높이, z)와 종류(0 가로등, 1 방범등). 젖은 바닥에 길게 비친 줄기를 그린다(「도로망」·「도시」만)
uniform float uTime, uRip;  // 「빗방울 파문」(2026-12-11) 시간, 세기
uniform float uLightK, uCarK; // 「낮과 밤」 구운 가로등·가게 불빛의 세기, 차 불빛의 세기
varying vec3 vW; varying vec4 vR;
varying vec4 vS, vT; varying vec3 vRel; // vRel: 카메라에서 잰 자리. 원점에서 멀면 vW의 소수점이 거칠어 미분이 자글거린다
#include <fog_pars_fragment>

float hash(vec2 p){
  p -= 1024.0 * floor(p / 1024.0 + 0.5); // 원점에서 멀면 수가 커져서 소수점 아래가 없어진다(빗방울 고리가 한 줄로 늘어섰다, 2026-12-23): 1024칸마다 되풀이
  p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++){ s += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
// 선(띠) 마스크를 화면 픽셀 폭으로 부드럽게: 멀리서 반짝이지 않게
// 「빗방울 파문」(2026-12-11, 예오스: unseen.co webgl-rain 느낌). 원리만 보고 새로 썼다.
// 바닥을 RC m 칸으로 나누고, 칸마다 정해진 박자로 빗방울이 떨어져 고리가 퍼진다. 주변 3×3칸의 고리를 더해 기울기(xy)를 돌려준다.
// 한 칸이 화면에서 몇 픽셀 안 되면(멀면) 세기를 줄여서 반짝이지 않게 한다. 칸 크기·속도·모양은 Claude가 정했다.
#define RC 0.32
vec2 ripple(vec2 p, float t){
  vec2 q = p / RC, i0 = floor(q), acc = vec2(0.0);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 c = i0 + vec2(float(i), float(j));
    float h = hash(c), ph = fract(t * (0.9 + 0.5 * hash(c + 5.3)) + h);
    vec2 v = q - (c + 0.2 + 0.6 * vec2(hash(c + 1.7), hash(c + 9.1)));
    float r = length(v) + 1e-4, x = r - ph * 1.25;
    float env = (1.0 - ph) * (1.0 - ph) * exp(-x * x * 18.0);
    acc += v / r * cos(x * 26.0) * env;
  }
  return acc;
}
uniform float uAsph, uWetW, uPoolW; // 「아스팔트」(2026-12-23, 예오스: 알갱이 + 공사 자국·바퀴 길·금, 시간이 지나면 마르게). uWetW 물기, uPoolW 웅덩이(fx/weather.js)
// 돌 알갱이(2026-12-24 다시, 예오스: 보로노이가 너무 잘 보인다). 전에는 칸이 빈틈없이 맞물려 직선 테두리의 모자이크였다.
// 지금은 칸마다 크기가 다른 둥근 돌이 타르에 박혀 있다: 돌끼리 닿지 않고, 테두리는 잔 노이즈로 흐트러진다. 돌려주는 값 = 돌 밝기 난수, 돌이 드러난 정도(0 타르 ~ 1 돌), 가운데로 가는 방향
vec4 stones(vec2 p, float cs){ vec2 q = p / cs; q += (vec2(vnoise(q * 1.9), vnoise(q * 1.9 + 19.0)) - 0.5) * 0.75; vec2 i = floor(q), f = fract(q); float m = 9.0; vec2 id = vec2(0.0), vv = vec2(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)); float h = hash(i + g), h2 = hash(i + g + 31.7); vec2 v = g + 0.1 + 0.8 * vec2(h, h2) - f; float d = length(v) / (0.24 + 0.36 * fract(h * 7.7 + h2 * 3.1)); if (d < m) { m = d; id = i + g; vv = v; } }
  return vec4(hash(id + 7.3), 1.0 - smoothstep(0.62, 1.08, m), vv); }
// 「경계 층」(2026-12-24, 예오스: 영역 사이 경계가 이상하게 잘 보인다): 필지 둘레 20~40cm에 흙먼지와 이끼가 들쭉날쭉 낀다. eS 옆 경계까지, eF 길까지의 거리(m)
float inE(float d) { return d < -0.25 ? 9.0 : max(d, 0.0); } // 기준 네모 밖으로 퍼진 땅은 가장자리가 아니다
vec3 grimeE(vec3 a, vec2 p, float eS, float eF, float k) {
  float e = min(eS, eF * 2.2); if (e > 0.6) return a;
  float w = 0.05 + 0.26 * smoothstep(0.3, 0.8, vnoise(p * 0.8 + 30.0)), n = vnoise(p * 5.3 + 80.0) * 0.4 + vnoise(p * 19.0) * 0.33 + vnoise(p * 71.0) * 0.27, f = exp(-e / w);
  float s = 0.55 * f + 0.45 * smoothstep(0.52, 0.78, n + 0.45 * f - 0.12), m = f * smoothstep(0.55, 0.75, vnoise(p * 0.38 + 61.0)) * smoothstep(0.42, 0.62, n);
  a = mix(a, vec3(0.118, 0.104, 0.084) * (0.75 + 0.5 * vnoise(p * 90.0)), s * 0.42 * k * (1.0 - smoothstep(0.35, 0.6, e))); return mix(a, vec3(0.070, 0.080, 0.044) * (0.7 + 0.6 * vnoise(p * 63.0)), m * 0.55 * k); }
uniform float uSide; uniform vec3 uSunD; // 「보도」(2026-12-23) 보도 재질, 해 쪽 방향
// ── 요철(2026-12-23, 예오스: 노말맵 쓰긴 하냐). 그림 대신 무늬 식에서 기울기를 바로 낸다. 면은 평평한 그대로라 꼭짓점이 늘지 않는다 ──
// 가장자리까지 거리 e(m)와 그쪽 방향 부호로, 폭 w 안에서 깎인 모서리의 기울기(가장자리로 갈수록 내려간다)
float bev(float e, float w) { float f = fwidth(e) + 1e-5; return (e < w ? 1.0 - e / w : 0.0) * clamp(1.5 - f / w, 0.0, 1.0); } // 모서리가 한 화소보다 가늘면 뺀다(2026-12-29: 몇 m 앞 타일 줄눈이 가로등에 하얀 점선으로 반짝였다)
// 한 칸(폭 sz, m) 안의 자리 u(0~sz): 돌려주는 값 = (가까운 가장자리까지, 가장자리 쪽 부호)
vec2 edg(float u, float sz) { return u < sz * 0.5 ? vec2(u, -1.0) : vec2(sz - u, 1.0); }
// 금(2026-12-24): 잡음의 등고선이라 지렁이처럼 구불거리고 고리가 졌다. 이제 한쪽으로 달리는 줄을 꺾은선으로 흔든다: 1m쯤의 큰 꺾임 위에 27cm, 8cm, 2cm의 잔 꺾임
float ln1(float x, float s) { float i = floor(x); return mix(hash(vec2(i, s)), hash(vec2(i + 1.0, s)), x - i) - 0.5; }
float jag(float t, float s) { return ln1(t * 0.95, s) * 0.36 + ln1(t * 3.7, s + 3.0) * 0.13 + ln1(t * 13.0, s + 7.0) * 0.045 + ln1(t * 47.0, s + 11.0) * 0.012; }
float crackL(float t, float n, float s, float le, float fw) { float e = (le - abs(t)) / 0.5; if (e < 0.0 || abs(n) > 0.4) return 0.0; float w = (0.0022 + 0.0045 * (ln1(t * 1.7, s + 19.0) + 0.5)) * min(1.0, e), d = abs(n - jag(t, s)) * 0.75, a = max(fw, 0.0012); return (1.0 - smoothstep(w, w + a, d)) * min(1.0, (w * 2.0 + a * 0.3) / a); }
float band(float d, float halfW){ float fw = fwidth(d) + 1e-4; return 1.0 - smoothstep(halfW - fw, halfW + fw, d); }

vec3 asphC(float k) { return k < 1.5 ? vec3(0.118, 0.116, 0.114) : k > 2.5 ? vec3(0.088, 0.088, 0.092) : vec3(0.100, 0.100, 0.102); }
void main(){
  vec2 p = vec2(vW.x, -vW.z);
  float matK = 1.0; // 「안코」 재질마다 반사를 줄이는 몫(흙바닥)
  float narrowK = 0.0; // 「방범등」(2026-12-11) 보도 없는 좁은 길(6m·4m)의 아스팔트도 불빛에 번들거리게: 그 몫
  // 「도로망」(2026-12-11, roads/roadnet.js·roads/surface.js) 길이 축에 나란하지 않아서, 자리 계산 대신 면마다 붙은 값으로 바탕을 정한다.
  // vS = 종류(0 차도, 1 보도, 2 건널목, 3 흰 칠, 5 대지, 6 맵 바깥), 길 방향 자리, 가로 자리(보도는 연석에서 잰 거리), 차도 가장자리까지 거리
  // vT = 차도 반폭(보도는 폭), 차선 표시 종류(보도는 점자 블록 켬), 표시 켬(보도는 연석 띠 켬), 씨앗
  float kind = floor(vS.x + 0.5), sA = vS.y, aC = vS.z, sd = floor(vT.w * 97.0 + 0.5) / 97.0; // 씨앗은 면마다 같아야 하는데 보간하며 점마다 아주 조금 달라져 난수가 자글거렸다: 반올림(2026-12-23)
  // 갈래(FL): 이 셰이더 하나에 바닥 재질이 스무 가지쯤 들어 있어서, 처음 보는 컴퓨터에서 짜는 데 17초가 걸렸다(칠까지 두 벌이라 34초). 갈래마다 따로 짠다(2026-12-26). 면은 갈래 차례로 담겨 있다(city/district.js Floor.pack)
  // 0 차도(0·6), 1 보도와 경계석(1·18, 그리고 아래에 없는 것), 2 대지(5), 3 나머지(7~17·20·21), 4 칠(건널목 2·정지선 3)
#if FL == 0
  #define K0 (kind < 0.5)
#else
  #define K0 false
#endif
#if FL == 4
  #define K3 (kind == 3.0)
#else
  #define K3 false
#endif
#if FL == 0 || FL == 4
  const bool carr = true;
#else
  const bool carr = false;
#endif
#if FL == 3
  bool river = kind == 16.0;
#else
  const bool river = false;
#endif
#if FL == 1
  bool face = kind == 18.0;
#else
  const bool face = false;
#endif
  const bool inX = false;
  if (K0 && vT.x < 3.2) narrowK = 0.7; // 차도 반폭 3.2m 미만 = C(3m)·D(2m)
  if (FL == 1) aC = max(aC, 0.0); // 가장자리 화소는 면 밖의 자리로 어림되어 거리가 음수가 된다. exp(-거리)가 수만으로 튀어 색이 음수가 됐고, 미스트가 그걸 검은 구멍과 흰 테로 키웠다(2026-12-23)
  float eIn = carr ? max(vS.w, 0.0) : 0.0; vec4 aSt = vec4(0.0); float aFk = 0.0, aPor = 0.0;
  vec3 alb = vec3(0.1); float porous = 1.0, sJ = 0.0, jw5 = 0.0; vec2 slope = vec2(0.0), slopeW = vec2(0.0); // 요철: 오르막 기울기(길 방향·가로), 땅 좌표 그대로의 것, 줄눈
#if FL == 0 || FL == 4
  {
    float g = vnoise(p * 3.1) * 0.5 + vnoise(p * 11.0) * 0.5;
    alb = vec3(0.075, 0.077, 0.085) * (0.8 + 0.4 * g);
    // 칠(차선·건널목·정지선)을 먼저 센다: 덮인 자리는 돌을 계산하지 않는다(2026-12-24, 예오스: 칠에 돌무늬가 같이 들어가면 안 된다. 마스킹)
    float paint = 0.0, c = vT.x, code = floor(vT.y + 0.5), dsh = vT.y - code /* 0.3: 점선 자리도 실선(교차로 앞 30m), -0.3: 점선 자리를 비움(roads/lanes.js) */, aW = aC + (uAsph > 0.5 ? (vnoise(p * 71.0) - 0.5) * 0.003 : 0.0), ab = abs(aW), aSeam = 0.0;
    bool seg = K0 && vT.z > 0.5, bald = seg && fract(vT.z) > 0.45; float fE = seg ? clamp((fract(vT.z) - (bald ? 0.52 : 0.02)) / 0.3, 0.0, 1.0) : 0.0; // 교차로 사이의 곧은 구간. fE: 교차로에 닿는 끝에서 1(roads/surface.js cv)
#if FL == 0
    if (seg && !bald) {
      if (code == 1.0) paint = max(band(ab, 0.075) * step(fract(sA / 8.0), 0.62), band(abs(ab - (c - 1.5)), 0.07));                 // 2차선: 가운데 점선, 바깥선(연석에서 길어깨 1.5m. roadnet.js의 SHOULDER와 같은 값)
      else if (code == 2.0) paint = max(max(band(abs(ab - 3.75), 0.075) * step(fract(sA / 15.0), 0.4), band(abs(ab - (c - 1.5)), 0.075)), band(abs(ab - 0.8), 0.075)); // 4차선: 차선 사이 점선(6m 긋고 9m 띄움), 바깥선(길어깨 1.5m), 분리대 옆 선
      else if (code == 5.0) { float sh = c < 3.5 ? 0.5 : min(1.5, c - 3.25); paint = max(band(ab, 0.075) * (dsh > 0.15 ? 1.0 : dsh < -0.15 ? 0.0 : step(fract(sA / 10.0), 0.5)), band(abs(ab - (c - sh)), 0.07)); } // 새 도시 2차로(폭이 길마다 다르다): 가운데 점선(5m 긋고 5m 띄움), 길어깨 0.5~1.5m
      else if (code >= 6.0) { float a0 = code > 7.5 ? 8.15 : code > 6.5 ? 5.0 /* 7·8: 고가차도 옆 측도. 가운데는 경사로와 기둥 줄(city/world/flyover.js FK) */ : (c < 8.6 ? 0.3 : c < 12.85 ? 0.5 : 1.5) + 0.3, b0 = c - (c < 7.5 || code > 6.5 ? 0.5 : 1.5), n = max(1.0, floor((b0 - a0) / 3.1 + 0.5)), lw = (b0 - a0) / n, k = (ab - a0) / lw, kn = floor(k + 0.5); // 새 도시 넓은 길: 분리대 옆 선부터 길어깨까지를 3.1m쯤씩 나눈다(cars/roadgraph.js laneOffs와 같은 셈)
        paint = max(band(abs(ab - b0), 0.075), band(abs(ab - a0), 0.075)); if (kn > 0.5 && kn < n - 0.5) paint = max(paint, band(abs(k - kn) * lw, 0.075) * (dsh > 0.15 ? 1.0 : dsh < -0.15 ? 0.0 : step(fract(sA / 15.0), 0.4))); }
      else if (code == 3.0) paint = band(abs(ab - (c - 0.75)), 0.07);                                                              // 6m 길: 양쪽 흰 선(보행 띠)
    }
#else
    if (kind == 2.0) { float cz = (floor(aW / 0.9) + 0.5) * 0.9; paint = band(abs(fract(aW / 0.9) - 0.5), 0.23); vec2 e2 = floor(vT.xy * 50.0 + 0.5) / 50.0 + vec2(-0.01, 0.01); if (e2.y > e2.x + 0.5 && (cz - 0.2 < e2.x || cz + 0.2 > e2.y)) paint = 0.0; } // 끝 값은 2cm로 반올림하고 1cm 봐준다: 딱 걸리면 보간 오차로 점마다 갈려 자글거렸다(2026-12-25)
    // 건널목. 가장자리에서 잘린 가는 줄은 긋지 않는다
    if (kind == 3.0) paint = 1.0;                                    // 정지선
    if (kind == 2.0 && paint < 0.5) discard; // 건널목의 흰 줄 사이는 그리지 않는다: 밑의 진짜 길바닥이 보인다(2026-12-24. 전에는 여기 아스팔트 색이 길과 달라 회색 깔개처럼 보였다)
#endif
    if (uAsph > 0.5 && paint > 0.0) { float old = smoothstep(0.62, 0.9, vnoise(p * 0.31 + 40.0)); vec3 fq = length(fwidth(vRel.xz)) * vec3(23.0, 67.0, 170.0), kq = vec3(0.34, 0.36, 0.30) * (1.0 - smoothstep(vec3(0.3), vec3(1.0), fq)); float hw = 0.03 + 0.3 * (1.0 - kq.x - kq.y - kq.z); /* 화소보다 잘아진 조각은 하나하나 그리지 않고 그만큼 고르게 옅어진다(2026-12-28: 멀리서 흰 줄에 까만 점이 자글거렸다) */ paint *= 1.0 - 0.92 * smoothstep(0.03 - hw, 0.03 + hw, 0.5 + dot(vec3(vnoise(p * 23.0 + 5.0), vnoise(p * 67.0), vnoise(p * 170.0)) - 0.5, kq) - mix(0.80, 0.55, old)); } // 벗겨짐: 낡은 구간에만 손톱만 한 조각으로
#if FL == 4
    if (paint < 0.5) discard;
#endif
    // 「아스팔트」 돌 알갱이, 닳은 색, 바퀴 자리, 땅을 팠다 덮은 자국, 금. 수치 근거는 조사/2026-12-23_아스팔트.md
    if (uAsph > 0.5) {
      float fw = length(fwidth(vRel.xz)), k1 = 1.0 - smoothstep(0.3, 1.1, fw / 0.011), k2 = 1.0 - smoothstep(0.3, 1.0, fw / 0.005), kM = 1.0 - smoothstep(0.35, 1.0, fw / 0.05), aPatch = 0.0, hc = vT.x; bool sg = K0 && vT.z > 0.5, small = hc < 4.2; aFk = k1;
      aPor = K0 && (vT.y > 5.5 || abs(vT.y - 2.0) < 0.5) ? 1.0 : 0.0; // 4차로: 틈 많은 아스팔트(도쿄는 1995년부터 큰 도로에)
      float kS = small ? 1.0 : aPor > 0.5 ? 3.0 : 2.0, kJ = fE > 0.04 ? floor(vS.x / (0.1 * fE) + 0.5) : kS, porS = mix(aPor, step(2.5, kJ), fE); // 갈래: 제 것과 이어질 교차로의 것
      vec3 base = mix(asphC(kS), asphC(kJ), fE); // 닳은 아스팔트는 새것보다 밝다
      vec2 pa = mat2(0.80, 0.60, -0.60, 0.80) * p, pb = mat2(0.34, 0.94, -0.94, 0.34) * p; // 층마다 돌려서 가로세로 격자 결이 안 보이게
      base *= 0.76 + 0.40 * ((vnoise(pa * 27.0) * 0.28 + vnoise(pb * 41.0) * 0.22) * kM + 0.25 * (1.0 - kM) + vnoise(pb * 9.0 + 3.0) * 0.3 + vnoise(pa * 0.8) * 0.45);
#if FL == 0
      if (sg) {
        float ln = small ? 0.0 : hc * 0.45, ac = abs(aC) - ln, tr = exp(-pow((abs(ac) - 0.72) / 0.24, 2.0)); base *= 1.0 + (0.12 * tr - 0.11 * exp(-ac * ac / 0.05)) * (1.0 - fE); // 바퀴 자리는 닳아 밝고, 그 사이는 기름때로 어둡다
        // 땅을 팠다 덮은 자국(2026-12-23 고침, 예오스: 너무 인위적이다): 색은 거의 섞이고 가장자리만 조금 어둡다(내려앉아 때와 물이 낀다). 잘린 줄은 조금 구불거리고 군데군데 닳아 끊긴다. 길이·폭·나이가 저마다 다르다
        vec2 wob = vec2(vnoise(vec2(sA * 0.9, sd * 50.0)) - 0.5, vnoise(vec2(aC * 1.3, sd * 70.0)) - 0.5) * 0.09 + (vec2(vnoise(p * 14.0), vnoise(p * 14.0 + 7.0)) - 0.5) * 0.03; float fl = max(0.006, fw * 0.6), tone = 0.0, edge = 0.0, brk = smoothstep(0.38, 0.62, vnoise(p * 1.9 + 60.0));
        float ch = floor(sA / 31.0 + sd * 3.1), h1 = hash(vec2(ch, sd * 17.0 + 1.0)), h2 = hash(vec2(ch, sd * 17.0 + 5.0)), h5 = hash(vec2(ch, sd * 17.0 + 9.0)), s0 = fract(sA / 31.0 + sd * 3.1) * 31.0;
        if (aPor < 0.5 && h1 < 0.38) { float ctr = (h2 - 0.5) * hc * 1.1, hw = 0.5 + 0.35 * h5, d = min(hw - abs(aC + wob.x - ctr), min(s0 + wob.y - 1.0 - 9.0 * h5, 7.0 + 21.0 * h2 - s0 - wob.y)); aPatch = smoothstep(-0.015, 0.03, d); tone = mix(-0.13, 0.07, h5) * aPatch; edge = (0.25 + 0.75 * (1.0 - h5)) * (band(abs(d), fl) * brk * 0.6 + 0.09 * exp(-abs(d) / 0.05)); } // 길을 따라 판 자국(수도·가스), 폭 1~1.7m
        if (small) { float cw = floor(sA / 17.0 + sd), h3 = hash(vec2(cw, sd * 29.0 + 2.0)), h4 = hash(vec2(cw, sd * 29.0 + 8.0)), h6 = hash(vec2(cw, sd * 29.0 + 4.0)), sx = fract(sA / 17.0 + sd) * 17.0, sid = h4 > 0.5 ? 1.0 : -1.0, d = min(0.45 + 0.3 * h6 - abs(sx + wob.y - 2.5 - 34.0 * h3), min((aC + wob.x) * sid + hc * (0.8 * h6 - 0.3), hc - 0.42 - aC * sid)); if (h3 < 0.32) { float m = smoothstep(-0.015, 0.03, d); aPatch = max(aPatch, m); tone = mix(tone, mix(-0.17, 0.08, h6), m); edge = max(edge * (1.0 - m), (0.3 + 0.7 * (1.0 - h6)) * (band(abs(d), fl) * brk * 0.6 + 0.10 * exp(-abs(d) / 0.05))); } } // 집으로 들어가는 자국
        base *= 1.0 + tone * (1.0 - fE); aSeam = clamp(edge, 0.0, 0.65) * (1.0 - fE); aPatch *= 1.0 - fE;
      }
      if (K0) { // 금은 땅 좌표만 쓰므로 교차로 안까지 그대로 이어진다
        float old = smoothstep(0.50, 0.60, vnoise(p * 0.17 + 21.0)) * (1.0 - aPatch), k = 0.0; // 금: 오래된 바닥에만 드문드문. 덮은 자리에는 없다
        if (old > 0.02 && fw < 0.12) {
          vec2 cq = mat2(0.86, 0.5, -0.5, 0.86) * p / 6.5, ci = floor(cq), cf = (cq - ci - 0.5) * 6.5; float ch1 = hash(ci + 3.1), ch2 = hash(ci + 8.7); // 칸마다 하나: 한쪽으로 달리는 금과 거기서 갈라진 짧은 금
          if (ch1 < 0.46) { float an = ch2 * 3.1416, le = 1.3 + 1.5 * hash(ci + 5.5); vec2 cd = vec2(cos(an), sin(an)); float ct = dot(cf, cd), cn = dot(cf, vec2(-cd.y, cd.x)); k = crackL(ct, cn, ch1 * 90.0, le, fw); vec2 bf = cf - cd * (ch2 - 0.5) * le - vec2(-cd.y, cd.x) * jag((ch2 - 0.5) * le, ch1 * 90.0); float ba = an + (ch1 > 0.3 ? 0.9 : -0.9); vec2 bd = vec2(cos(ba), sin(ba)); float bt = dot(bf, bd); if (bt > 0.0) k = max(k, 0.8 * crackL(bt, dot(bf, vec2(-bd.y, bd.x)) + jag(0.0, ch2 * 70.0), ch2 * 70.0, 1.1, fw)); }
          if (sg) { float q1 = floor(sA / 19.0 + sd), g1 = hash(vec2(q1, sd * 41.0 + 3.0)), g2 = hash(vec2(q1, sd * 41.0 + 7.0)), t1 = fract(sA / 19.0 + sd) * 19.0 - 9.5; // 길을 따라가는 금(포장을 이어 깐 줄, 바퀴 자리)과 가로지르는 금
            if (g1 < 0.36) k = max(k, crackL(t1, aC - (g2 - 0.5) * hc * 0.8, g1 * 60.0, 8.5, fw) * (1.0 - fE)); if (g2 < 0.32) k = max(k, crackL(aC, t1 - (g1 - 0.5) * 12.0, g2 * 80.0, hc * (0.5 + 0.5 * g1), fw) * (1.0 - fE)); }
        }
        aSeam = max(aSeam, 0.85 * k * old);
      }
#endif
      if (k1 > 0.01 && paint < 0.99) { // 돌: 굵은 것(간격 11~13mm) 위에 절반 크기와 모래를 겹친다(옥타브). 멀면, 칠에 덮이면 계산하지 않는다
        vec4 a1 = stones(p, 0.012), a2 = k2 > 0.01 ? stones(p + 3.7, 0.0052) : vec4(0.5, 0.45, 0.0, 0.0); float sand = mix(0.5, vnoise(p * 410.0), k2), cov = a1.y * step(0.22, a1.x), pale = a1.x * a1.x * a1.x;
        float tar = mix(0.84, 0.66, porS), st = mix(tar, 0.92 + 0.30 * a2.x, a2.y * 0.75); st = mix(st, 0.93 + 0.16 * a1.x + 0.34 * pale, cov * 0.8) * (0.86 + 0.28 * sand); // 돌 색은 거의 비슷하고 몇 개만 밝다
        base *= mix(vec3(1.0), st * mix(vec3(1.0), vec3(1.03, 1.0, 0.95), cov * pale), k1); aSt = vec4(a1.zw * 1.6, max(cov, a2.y * 0.4), a1.x); if (uSide > 0.5) slopeW = -(a1.zw * cov + a2.zw * a2.y * 0.5 * k2) * 0.7 * k1;
      }
      alb = mix(base, vec3(0.040, 0.040, 0.042), aSeam);
    }
    // 칠은 아스팔트 위에 1.5mm쯤 덮인 층이다(돌무늬가 비치지 않는다). 벗겨진 자리에서만 바닥이 보인다
    alb = mix(alb, (K3 && vT.x > 0.5 ? vec3(0.64, 0.30, 0.035) : vec3(0.62, 0.62, 0.58)) * (0.84 + 0.16 * vnoise(p * 7.0)) * (0.80 + 0.20 * smoothstep(0.2, 0.6, vnoise(p * 1.3 + 40.0))) * mix(1.0, 0.94 + 0.12 * vnoise(p * 240.0), aFk) * (1.0 - 0.75 * aSeam), paint); porous = mix(1.0, 0.35, paint); aSt.z *= 1.0 - paint; aFk *= 1.0 - paint; if (uSide > 0.5) slopeW *= 1.0 - paint;
#if FL == 0
    // L형 측구와 빗물받이(연석·대지 끝을 따라)
    float eG = eIn - (vT.z > 1.95 || abs(vT.z - 0.25) < 0.03 ? 0.12 : 0.0), gW = (eG < eIn ? 0.31 : 0.4) + (uAsph > 0.5 ? (vnoise(p * 29.0) - 0.5) * 0.016 : 0.0); // 보도 없는 길: 경계석 폭만큼 안으로, 폭은 31cm
    if (K0 && eG < gW) {
      float gutA = sA + sd * 37.0, gj = band(abs(fract(gutA / 0.6) - 0.5) * 0.6, 0.006);
      if (!seg && vT.z < 0.05) gj = 0.0; alb = mix(vec3(0.15, 0.148, 0.14), vec3(0.11), gj); porous = 0.8; aSt.z = 0.0; aFk = 0.0; if (uSide > 0.5) { slopeW = vec2(0.0); alb *= (0.74 + 0.36 * vnoise(p * 1.7) + 0.12 * vnoise(p * 60.0)) * (1.0 - 0.35 * exp(-eG / 0.05)); }
      float ga = abs(mod(gutA, 12.0) - 6.0);
      if (seg && ga < 0.32 && eG > 0.05 && eG < (gW - 0.04)) {
        float slot = band(abs(fract(gutA / 0.045) - 0.5) * 0.045, 0.011) * (1.0 - band(abs(ga - 0.32), 0.02)) * (1.0 - band(abs(eG - (gW - 0.04)), 0.02)) * (1.0 - band(abs(eG - 0.05), 0.02));
        alb = mix(vec3(0.06, 0.06, 0.065), vec3(0.008), slot); porous = 0.3;
      }
    }
    if (K0 && uAsph > 0.5 && eIn < 0.9) alb = mix(alb, vec3(0.098, 0.088, 0.071), exp(-abs(eG - gW) / (eG < gW ? 0.035 : 0.014)) * (0.25 + 0.6 * smoothstep(0.3, 0.7, vnoise(p * 6.0)))); // 아스팔트와 도랑이 만나는 틈에 모래와 먼지가 낀다
    if (seg && !(vT.w > 899.5 && vT.w < 900.5)) { // 맨홀. 고가의 상판에는 없다(2026-12-28)
      float mc = floor(sA / 26.0), mh = hash(vec2(mc, sd * 13.0 + 3.0));
      vec2 mo = vec2(sA - (mc * 26.0 + 13.0 + (mh - 0.5) * 12.0), aC - (mh > 0.5 ? 1.0 : -1.0) * c * (0.35 + 0.3 * hash(vec2(mc, sd))));
      float md = length(mo);
      { float fs = -sign(dFdx(fE) * dFdx(sA) + dFdy(fE) * dFdy(sA)); if (fE > 0.001 && (1.0 - fE) * 4.0 - mo.x * fs < 0.55) { mo = vec2(9.0); md = 9.0; } } // 길 토막의 끝에 걸친 것은 두지 않는다(2026-12-24: 교차로 바닥과 만나는 줄에서 뚜껑이 반으로 잘렸다)
      float mfw = max(length(fwidth(vRel.xz)), 1e-4), mk = 1.0 - smoothstep(0.25, 0.9, mfw / 0.03), mt = hash(vec2(mc, sd * 19.0 + 6.0));
      // 쇠뚜껑(2026-12-24 다시, 예오스: 맨홀 질): 하수도 뚜껑(지름 60cm, 받침 고리, 둥글게 도는 무늬, 닳아서 밝은 볼록한 데), 일곱에 하나는 소화전(네모 뚜껑과 노란 테), 군데군데 수도 밸브(지름 22cm)
      if (uSide > 0.5 && mt < 0.15) {
        vec2 hq = abs(mo) - vec2(0.30, 0.21); float hd = max(hq.x, hq.y);
        if (hd < 0.0) { vec2 gq = abs(fract(mo / 0.045) - 0.5); float st = smoothstep(0.34, 0.26, max(gq.x, gq.y)); vec3 fe = mix(vec3(0.052, 0.049, 0.046), vec3(0.135, 0.130, 0.122), mix(0.5, st, mk)); fe = mix(fe, vec3(0.02), band(abs(hd + 0.035), 0.004) + band(abs(mo.x), 0.003) * step(hd, -0.035)); alb = mix(fe, vec3(0.45, 0.31, 0.035), step(max(abs(mo.x) / 0.15, abs(mo.y) / 0.10), 1.0) * 0.75 * smoothstep(0.25, 0.5, vnoise(p * 17.0))); porous = 0.35; slopeW = vec2(0.0); aFk = 0.0; aSt.z = 0.0; }
        else if (hd < 0.3) { float yl = band(abs(hd - 0.13), 0.05) * (0.55 + 0.45 * smoothstep(0.3, 0.55, vnoise(p * 9.0) * 0.6 + vnoise(p * 40.0) * 0.4)); alb = mix(alb, vec3(0.52, 0.33, 0.03), yl); aSt.z *= 1.0 - yl; }
      } else if (md < 0.335) {
        if (uSide < 0.5) { alb = vec3(0.07); }
        else {
          float an = atan(mo.y, mo.x) + mh * 6.0, rk = floor(md / 0.0475), rf = fract(md / 0.0475), nn = max(3.0, floor(rk * 5.0 + 3.0)), af = fract(an / 6.2831853 * nn + 0.5 * mod(rk, 2.0)), aw = md * 6.2831853 / nn, cell = min(min(rf, 1.0 - rf) * 0.0475, min(af, 1.0 - af) * aw), up = smoothstep(0.0025, 0.007, cell);
          float worn = 0.75 + 0.5 * vnoise(p * 7.0) + 0.2 * (vnoise(p * 90.0) - 0.5); vec3 fe = mix(vec3(0.040, 0.038, 0.036), vec3(0.150, 0.144, 0.135) * worn, mix(0.62, up, mk));
          if (md < 0.05) fe = vec3(0.125, 0.12, 0.112) * worn; // 가운데의 판
          float key = min(length(mo - 0.235 * vec2(cos(mh * 9.0), sin(mh * 9.0))), length(mo + 0.235 * vec2(cos(mh * 9.0), sin(mh * 9.0)))); fe = mix(vec3(0.012), fe, smoothstep(0.014, 0.018 + mfw, key));
          if (md > 0.285) fe = vec3(0.105, 0.100, 0.094) * worn; fe = mix(fe, vec3(0.014), max(band(abs(md - 0.287), 0.004), band(abs(md - 0.335), 0.006)) * min(1.0, 0.008 / mfw + 0.25)); // 받침 고리와 그 틈
          alb = fe; porous = 0.35; slopeW = vec2(0.0); aFk = 0.0; aSt.z = 0.0;
        }
      }
      if (uSide > 0.5 && mt > 0.6 && mo.x < 8.9 && fE < 0.8) { vec2 vo = mo - vec2(1.7 + 3.0 * mt, 0.5 * sign(mo.y + 0.01) * 0.0 + 0.45); float vd = length(vo); if (vd < 0.125) { alb = mix(vec3(0.115, 0.110, 0.104), vec3(0.02), max(band(abs(vd - 0.095), 0.004), band(abs(vd - 0.123), 0.004))); alb = mix(alb, vec3(0.05), 0.7 * mk * step(vd, 0.088) * step(0.5, fract((vo.x + vo.y) / 0.024))); porous = 0.35; slopeW = vec2(0.0); aFk = 0.0; aSt.z = 0.0; } }
    }
#endif
  }
#elif FL == 2
  {
    if (uSide < 0.5) alb = vec3(0.105, 0.103, 0.1) * (0.85 + 0.3 * vnoise(p * 0.9)); // 대지: 건물이 서기 전의 맨 콘크리트
    else { // 「대지 바닥」(2026-12-23) vT = 앞 공지 깊이, 바탕(0 모름, 1 집, 2 타일, 3 콘크리트), 타일 번호. lots/ground.js
      float st = floor(vT.y + 0.5), fw = length(fwidth(vRel.xz)), near = 1.0 - smoothstep(0.25, 1.0, fw / 0.012), mid = 1.0 - smoothstep(0.35, 1.0, fw / 0.05), dirt = vnoise(p * 1.7) * 0.4 + vnoise(p * 6.0) * 0.3 + vnoise(p * 23.0) * 0.3, grit = mix(0.5, vnoise(p * 140.0) * 0.6 + vnoise(p * 330.0) * 0.4, near), fr = st > 0.5 ? smoothstep(-0.02, 0.02, vT.x - aC + (st < 1.5 ? (vnoise(p * 6.0) - 0.5) * 0.12 : 0.0)) : 1.0; // 앞 공지인가
      // 콘크리트: 3m마다 줄눈(1cm), 빗자루 결은 길과 직각, 부은 칸마다 빛깔이 조금 다르다, 물때와 가는 금
      vec2 r = st > 0.5 ? vec2(sA, aC) : p, c3 = r / 3.0, id = floor(c3 + sd); vec2 ex = edg(fract(c3.x + sd) * 3.0, 3.0), ey = edg(fract(c3.y + sd) * 3.0, 3.0); float jd = min(ex.x, ey.x), jl = st > 0.5 ? band(jd, 0.005) * mix(0.45, 1.0, mid) : 0.0, h = hash(id + sd * 3.0);
      float br = (vnoise(vec2(r.x * 260.0, r.y * 1.4)) * 0.6 + vnoise(vec2(r.x * 90.0 + 7.0, r.y * 0.7)) * 0.4 - 0.5) * near * smoothstep(0.35, 0.6, vnoise(p * 0.8 + 50.0)), cr = 0.0, old = smoothstep(0.55, 0.7, vnoise(p * 0.15 + 71.0));
      if (old > 0.02 && fw < 0.08) { vec2 cq = p / 5.0, ci = floor(cq), cf = (cq - ci - 0.5) * 5.0; float c1 = hash(ci + 13.1), an = hash(ci + 18.7) * 3.1416; if (c1 < 0.6) cr = old * crackL(dot(cf, vec2(cos(an), sin(an))), dot(cf, vec2(-sin(an), cos(an))), c1 * 90.0, 1.2 + c1 * 1.6, fw); } // 금: 한쪽으로 달리는 꺾은선(아스팔트와 같은 셈)
      vec3 con = vec3(0.205, 0.2, 0.186) * (0.93 + 0.14 * h) * (0.70 + 0.44 * dirt) * (0.84 + 0.32 * grit) * (1.0 + 0.13 * br); con *= 1.0 - 0.22 * smoothstep(0.55, 0.8, vnoise(p * vec2(0.6, 0.6) + 13.0)); con = mix(con, vec3(0.06, 0.058, 0.052), max(jl * 0.85, cr * 0.8)); vec2 cs = vec2(br * 0.2, 0.0); jl = max(jl, cr);
      if (st == 1.0) { // 집: 옆과 뒤는 다진 흙에 잔돌
        vec3 so = vec3(0.175, 0.145, 0.108) * (0.66 + 0.5 * fbm(p * 0.9)) * (0.8 + 0.4 * vnoise(p * 13.0)); if (mid > 0.01) { vec4 z1 = stones(p, 0.046), z2 = stones(p + 2.3, 0.021); so *= mix(1.0, 0.86 + 0.3 * vnoise(p * 150.0), near); so = mix(so, vec3(0.20, 0.19, 0.172) * (0.7 + 0.5 * z2.x), z2.y * step(0.55, z2.x) * 0.55 * mid); so = mix(so, vec3(0.235, 0.226, 0.205) * (0.65 + 0.5 * z1.x), z1.y * step(0.74, fract(z1.x * 7.3)) * 0.8 * mid); } // 띄엄띄엄 박힌 잔돌(전에는 노이즈를 잘라 벌레 무늬처럼 보였다)
        alb = mix(so, con, fr); matK = mix(0.18, 1.0, fr); porous = mix(0.55, 1.0, fr); slope = cs * fr; jw5 = jl * fr;
      } else if (st == 2.0) { // 가게·빌딩: 앞은 도기 타일(10·15·30cm), 줄눈 6mm
        float tk = floor(mod(vT.z, 64.0) + 0.5), ts = tk < 4.0 ? 0.15 : tk < 8.0 ? 0.1 : 0.3, pk = mod(tk, 4.0); vec2 q = r / ts, ti = floor(q), f = fract(q) * ts, e1 = edg(f.x, ts), e2 = edg(f.y, ts); float td = min(e1.x, e2.x), th2 = hash(ti + sd), tj = band(td, 0.003) * mix(0.5, 1.0, near);
        vec3 tc = pk < 0.5 ? vec3(0.17, 0.085, 0.06) : pk < 1.5 ? vec3(0.30, 0.245, 0.175) : pk < 2.5 ? vec3(0.20, 0.195, 0.185) : vec3(0.125, 0.095, 0.075); // 붉은 갈색, 베이지, 잿빛, 짙은 갈색
        vec3 tl = tc * (0.90 + 0.2 * th2) * (0.78 + 0.32 * dirt) * (0.92 + 0.16 * grit); tl = mix(tl, vec3(0.13, 0.125, 0.115), tj * 0.8);
        alb = mix(con, tl, fr); slope = mix(cs, (vec2(th2, hash(ti + sd + 5.0)) - 0.5) * 0.025 * mid - vec2(e1.y * bev(e1.x, 0.004), e2.y * bev(e2.x, 0.004)) * 0.7 * near, fr); jw5 = mix(jl, tj, fr);
      } else { alb = con; if (st > 0.5) slope = cs; else slopeW = vec2(0.0); jw5 = jl; }
      if (st > 0.5) slope += vec2(ex.y * bev(ex.x, 0.01), ey.y * bev(ey.x, 0.01)) * -0.5 * near * (st == 2.0 ? 1.0 - fr : fr);
      if (st > 1.5) { float bd = vT.x - aC, bk = band(abs(bd - 0.05), 0.05), bj = band(abs(fract(sA / 0.6) - 0.5) * 0.6, 0.004) * mid; alb = mix(alb, vec3(0.170, 0.164, 0.150) * (0.72 + 0.45 * dirt) * (0.86 + 0.28 * grit) * (1.0 - 0.6 * bj), bk); alb *= 1.0 - 0.35 * exp(-abs(bd) / 0.012) * mid; } // 앞 타일이 끝나는 자리의 경계 블록(10cm)
      if (st > 0.5 && vT.z > 63.5) { // 건물 네모 밖으로 넓게 남은 땅(2026-12-25, 예오스 60번: 맨 콘크리트만 넓다): 포장하지 않고 자갈 섞인 흙에 풀이 난다. vT.z = 타일 번호 + 64 × 네모 깊이
        float rk = floor(vT.z / 16384.0 + 0.001), Dp = floor((vT.z - rk * 16384.0) / 64.0), od = max(max(aC - Dp, -aC - 4.0), max(-sA, sA - vS.w)), ou = smoothstep(0.0, 0.10, od - 0.25 + (vnoise(p * 5.0) - 0.5) * (abs(rk - 1.0) < 0.5 ? 0.02 : 0.35)) /* 아스팔트는 곧게 끊긴다 */, wd = smoothstep(0.46, 0.66, fbm(p * 0.42 + 17.0) + 0.16 * (vnoise(p * 3.1) - 0.5) + 0.22 * exp(-max(od, 0.0) / 0.5));
        if (ou > 0.0) { vec3 so = mix(vec3(0.175, 0.150, 0.115), vec3(0.185, 0.176, 0.160), smoothstep(0.35, 0.65, vnoise(p * 0.23 + 4.0))) * (0.66 + 0.5 * fbm(p * 0.9)) * (0.8 + 0.4 * vnoise(p * 13.0)); if (mid > 0.01) { vec4 z1 = stones(p, 0.046), z2 = stones(p + 2.3, 0.021); so = mix(so, vec3(0.20, 0.19, 0.172) * (0.7 + 0.5 * z2.x), z2.y * step(0.35, z2.x) * 0.6 * mid); so = mix(so, vec3(0.235, 0.226, 0.205) * (0.65 + 0.5 * z1.x), z1.y * step(0.6, fract(z1.x * 7.3)) * 0.8 * mid); }
          vec3 gw = mix(vec3(0.085, 0.112, 0.042), vec3(0.145, 0.150, 0.070), vnoise(p * 2.1 + 40.0)) * (0.6 + 0.7 * mix(0.5, vnoise(p * vec2(31.0, 47.0)) * 0.6 + vnoise(p * 97.0) * 0.4, mid)); if (rk > 1.5) { vec4 g1 = stones(p, 0.032), g2 = stones(p + 5.1, 0.015); so = vec3(0.19, 0.183, 0.17) * (0.82 + 0.3 * fbm(p * 0.7)) * mix(0.95, mix(0.42 + 0.55 * g2.y * (0.6 + 0.6 * g2.x), 0.72 + 0.62 * g1.x, g1.y), mid); wd *= 0.22 + 0.5 * exp(-max(od, 0.0) / 0.35); } // 자갈
          else if (rk > 0.5) { so = vec3(0.094, 0.094, 0.097) * (0.76 + 0.34 * fbm(p * 0.5 + 9.0)) * (0.84 + 0.3 * mix(0.5, vnoise(p * 60.0) * 0.5 + vnoise(p * 170.0) * 0.5, mid)); { vec2 cs9 = vec2(6.4, 4.4), pq = r / cs9, pi9 = floor(pq); float ph = hash(pi9 + sd + 2.3); if (ph < 0.3) { vec2 hs = vec2(0.7 + 3.3 * ph, 0.5 + 1.1 * hash(pi9 + sd + 3.1)), pd = hs - abs((fract(pq) - 0.5) * cs9 - (vec2(hash(pi9 + 7.7), hash(pi9 + 9.3)) - 0.5) * (cs9 - 2.0 * hs - 0.2)); float pe = min(pd.x, pd.y); so *= 1.0 - 0.13 * smoothstep(-0.01 - fw, 0.02 + fw, pe); so *= 1.0 - 0.45 * band(abs(pe), 0.012) * mid; } } /* 때운 자국(2026-12-28): 필지의 방향을 따르는 1.4~3.4m 네모와 그 둘레의 실금. 전에는 동서남북으로 놓인 큰 네모 얼룩이라 땅과 어긋나 보였다 */ wd *= 0.65 * exp(-max(od, 0.0) / 0.12); } // 낡은 아스팔트: 풀은 건물 밑동 틈에만
          so = mix(so, gw, wd * 0.85);
          alb = mix(alb, so, ou); matK = mix(matK, 0.15, ou); porous = mix(porous, 0.5, ou); slope *= 1.0 - ou; jw5 *= 1.0 - ou; } }
      if (st > 0.5) alb = grimeE(alb, p, min(inE(sA), inE(vS.w - sA)), inE(aC), 1.0);
      sJ = jw5;
    }
  }
#elif FL == 3
  if (kind == 7.0) {
    // 「안코」 뒷골목: 낡은 아스팔트(때운 자국), 한쪽 가장자리에 콘크리트 뚜껑을 덮은 도랑
    float g = vnoise(p * 2.3) * 0.5 + vnoise(p * 9.0) * 0.5;
    alb = vec3(0.092, 0.092, 0.097) * (0.8 + 0.4 * g);
    vec2 pc = floor(vec2(sA / 3.7, aC / 1.3)); if (hash(pc + sd) < 0.22) alb *= 0.74;
    if (aC > 0.1 && aC < 0.42) {
      float lj = band(abs(fract(sA / 0.6) - 0.5) * 0.6, 0.007), ls = band(abs(aC - 0.26), 0.05) * band(abs(fract(sA / 0.6) - 0.5) * 0.6 - 0.21, 0.045);
      alb = mix(vec3(0.17, 0.168, 0.16), vec3(0.03), max(lj * 0.8, ls)); porous = 0.7;
    }
  } else if (kind == 8.0) {
    // 「안코」 공원 바닥: 다진 흙
    alb = vec3(0.155, 0.125, 0.092) * (0.72 + 0.5 * fbm(p * 0.9)) * (0.9 + 0.2 * vnoise(p * 13.0)); matK = 0.4;
  } else if (kind == 21.0) { // 학교 운동장(2026-12-24, lots/school.js): 잔모래 섞은 다진 흙, 석회로 그은 달리기 길(레인 넷)과 출발선
    alb = vec3(0.325, 0.272, 0.195) * (0.80 + 0.34 * fbm(p * 0.35)) * (0.88 + 0.2 * vnoise(p * 9.0)) * (0.92 + 0.16 * vnoise(p * 47.0)); matK = 0.2; porous = 0.45;
    if (vT.y > 0.0) { vec2 q = vec2(max(abs(sA) - vT.x, 0.0), aC); float d = length(q) - vT.y, k = clamp(floor(d + 0.5), 0.0, 4.0), wr = 0.55 + 0.45 * vnoise(p * 1.7), ln = band(abs(d - k), 0.03) * smoothstep(0.12, 0.4, vnoise(p * 3.1) + 0.2);
      ln = max(ln, band(abs(sA), 0.03) * step(0.0, d) * step(d, 4.0) * step(aC, 0.0)); float wa = smoothstep(1.0, 0.0, abs(d - 2.0) - 1.6); alb *= 1.0 - 0.10 * wa; alb = mix(alb, vec3(0.66, 0.65, 0.61), ln * wr * 0.85); }
  } else if (kind == 9.0) {
    // 「안코」 자전거 주차장: 콘크리트 바닥에 흰 줄(60cm마다 한 대)
    alb = vec3(0.125, 0.123, 0.118) * (0.85 + 0.3 * vnoise(p * 1.1));
    float ln = max(band(abs(fract(sA / 0.6) - 0.5) * 0.6, 0.03) * step(0.35, aC) * step(aC, 2.25), band(abs(aC - 2.25), 0.03)) * step(0.3, sA) * step(sA, vT.x - 0.3);
    alb = mix(alb, vec3(0.6, 0.6, 0.56), ln * (0.8 + 0.2 * vnoise(p * 7.0)));
  } else if (kind == 14.0) {
    // 「빈 땅」 빈터의 맨흙(공원 흙 8과 같은 색에 굵은 얼룩·잔돌, 덜 비친다)
    alb = (uAsph > 0.5 ? vec3(0.300, 0.250, 0.182) : vec3(0.2, 0.166, 0.125)) * (0.7 + 0.5 * fbm(p * 0.9)) * (0.85 + 0.3 * vnoise(p * 13.0)) * (0.85 + 0.3 * vnoise(p * 41.0)); matK = 0.18; porous = 0.5; // 젖어도 반만 어두워진다(물이 스며든 흙)
  } else if (kind == 12.0 || kind == 13.0 || kind == 15.0) { // 15: 선로 자갈(도상·선로 띠. 아래에서 웅덩이·물결을 뺀다)
    // 「빈 땅」(2026-12-13 밤, 예오스: 빈터·주차장 손보기) 자갈: 잿빛 잔돌(굵기 두 가지)이 얼룩지게 깔린 바닥. 월극 주차장·빈터(12), 흰 줄을 그은 코인파킹(13, 줄은 아래)
    float gs = vnoise(p * 23.0) * 0.55 + vnoise(p * 51.0) * 0.45, pb = smoothstep(0.6, 0.78, vnoise(p * 37.0 + 5.0));
    alb = vec3(0.19, 0.183, 0.17) * (0.82 + 0.3 * fbm(p * 0.7)) * (0.62 + 0.6 * gs) + vec3(0.08, 0.077, 0.071) * pb; matK = 0.12; porous = 0.55; if (uAsph > 0.5 && kind != 15.0) { float fg = length(fwidth(vRel.xz)), kg = 1.0 - smoothstep(0.35, 1.1, fg / 0.025); vec3 far = vec3(0.19, 0.183, 0.17) * (0.82 + 0.3 * fbm(p * 0.7)) * 0.95; if (kg > 0.01) { vec4 s1 = stones(p, 0.032), s2 = stones(p + 5.1, 0.015); float v = mix(0.42 + 0.55 * s2.y * (0.6 + 0.6 * s2.x), 0.72 + 0.62 * s1.x, s1.y); alb = mix(far, far * v, kg); } else alb = far; } if (uAsph > 0.5 && kind == 15.0) { /* 선로 자갈(2026-12-25): 깨진 돌 4~6cm를 두 굵기로. 레일 가까이는 바퀴·레일에서 나온 녹가루로 갈색(vS.y 1 = 궤도 가운데. 레퍼런스/선로변 사진) */ float fg = length(fwidth(vRel.xz)), kg = 1.0 - smoothstep(0.35, 1.1, fg / 0.045), ru = clamp(vS.y, 0.0, 1.0) * (0.72 + 0.45 * vnoise(p * 1.3 + 9.0)); vec3 far = vec3(0.195, 0.186, 0.172) * (0.80 + 0.34 * fbm(p * 0.6)) * 0.92 * (0.84 + 0.32 * vnoise(p * 7.0) * (1.0 - smoothstep(0.3, 0.9, fg * 7.0)) + 0.16 * smoothstep(0.3, 0.9, fg * 7.0)); if (kg > 0.01) { vec4 s1 = stones(p, 0.058), s2 = stones(p + 3.7, 0.030); float v = mix(0.30 + 0.62 * s2.y * (0.55 + 0.6 * s2.x), 0.66 + 0.62 * s1.x, s1.y); alb = mix(far, far * v, kg); } else alb = far; alb = mix(alb, alb * vec3(0.98, 0.79, 0.62), clamp(ru, 0.0, 1.0) * 0.72); } if (kind == 15.0 && vS.z > 0.5) { /* 선로에 둘러싸인 철도 땅(2026-12-27. 전에는 얼룩진 콘크리트였다): 자갈 섞인 흙에 풀이 무리 지어 난다. 근거: JR동일본 기술지 32호 「선로 옆 평지」는 망초·환삼덩굴이 무성하다 */ float md = 1.0 - smoothstep(0.3, 1.0, length(fwidth(vRel.xz)) / 0.06), wd = smoothstep(0.40, 0.58, fbm(p * 0.09 + 31.0) * 0.55 + fbm(p * 0.55 + 7.0) * 0.45); vec3 so = mix(alb, vec3(0.175, 0.150, 0.115) * (0.66 + 0.5 * fbm(p * 0.9)), 0.5 * smoothstep(0.35, 0.65, vnoise(p * 0.23 + 4.0))), gw = mix(vec3(0.070, 0.098, 0.036), vec3(0.155, 0.150, 0.070), vnoise(p * 0.35 + 40.0) * 0.6 + vnoise(p * 2.1) * 0.4) * (0.55 + 0.8 * mix(0.5, vnoise(p * vec2(9.0, 13.0)) * 0.5 + vnoise(p * 41.0) * 0.5, md)); alb = mix(so, gw, wd * 0.9); matK = 0.08; } /* 빈터·주차장 자갈도 같은 돌로(2026-12-24: 벌레 무늬처럼 보였다) */ // 자갈은 거울처럼 비치지 않고, 젖어도 덜 어두워진다(물이 돌 사이로 빠진다)
  } else if (kind == 20.0) { // 밭(2026-12-24): 길과 나란한 이랑(90cm), 몇 이랑은 푸른 것이 자라고 둘레 60cm는 풀 난 두렁
    float ro = aC / 0.9 + (vnoise(vec2(sA * 0.35, aC)) - 0.5) * 0.12, ri = floor(ro), rf = abs(fract(ro) - 0.5) * 2.0, fw = length(fwidth(vRel.xz)), mid = 1.0 - smoothstep(0.2, 0.8, fw / 0.3), top = 1.0 - smoothstep(0.35, 0.8, rf), eB = min(min(inE(sA), inE(vT.x - sA)), min(inE(aC), inE(vT.y - aC)));
    vec3 so = vec3(0.150, 0.118, 0.084) * (0.72 + 0.4 * fbm(p * 0.8)) * (0.72 + 0.56 * (vnoise(p * 19.0) * 0.6 + vnoise(p * 60.0) * 0.4)); so *= mix(1.0, 0.68 + 0.5 * top, mid); slope.y = (fract(ro) - 0.5) * 1.1 * mid * step(rf, 0.85);
    float hr = hash(vec2(ri + floor(sA / 9.0) * 7.0, vT.w)), gr = 0.0; if (hr > 0.42) { float cs = hr > 0.75 ? 0.38 : 0.2; vec2 q = vec2(sA / cs, 0.0); float id = floor(q.x), r = length(vec2((fract(q.x) - 0.5) * cs, (fract(ro) - 0.5) * 0.9)) / (cs * (0.42 + 0.22 * hash(vec2(id, ri)))) + (vnoise(p * 23.0) - 0.5) * 0.7; gr = 1.0 - smoothstep(0.75, 1.0, r); }
    vec3 leaf = mix(vec3(0.060, 0.105, 0.030), vec3(0.115, 0.165, 0.050), vnoise(p * 31.0)); so = mix(so, leaf, gr * mix(0.55, 0.95, mid));
    float wd = smoothstep(0.35, 0.6, vnoise(p * 2.6) * 0.5 + vnoise(p * 17.0) * 0.5 + 0.55 * (1.0 - eB / 0.6)); wd *= 1.0 - smoothstep(0.55, 1.1, eB); alb = mix(so, mix(vec3(0.075, 0.105, 0.040), vec3(0.17, 0.155, 0.085), vnoise(p * 41.0)), wd * 0.9); matK = 0.12; porous = 0.5;
  } else if (kind == 16.0) { // 새 도시 강물(2026-12-23): 어둡고 조금 푸르다
    alb = vec3(0.018, 0.024, 0.026) * (0.85 + 0.3 * vnoise(p * 0.08)); porous = 0.0;
  } else if (kind == 17.0) { // 새 도시 제방·둔치의 풀밭: 짧게 깎은 풀, 얼룩진 색
    float gs = vnoise(p * 9.0) * 0.5 + vnoise(p * 31.0) * 0.5; alb = mix(vec3(0.11, 0.16, 0.065), vec3(0.2, 0.2, 0.105), fbm(p * 0.13)) * (0.6 + 0.7 * gs); matK = 0.05; porous = 0.3;
    if (vT.z > 0.5) { // 고수부지(2026-12-24, 풀밭뿐이라 휑했다): 물가 갈대, 제방 밑 포장길, 풀 사이로 난 길, 흙 야구장과 축구장. 자리·몫은 Claude가 정했다(다마가와 둔치에 흔한 것). lots/river.js
      float dw = vS.z, dl = vT.x, WF = dw + dl, fw = length(fwidth(vRel.xz)), n1 = vnoise(p * 0.35), n2 = vnoise(p * 2.1);
      float rd = 1.0 - smoothstep(3.0 + 6.0 * n1, 5.0 + 7.0 * n1, dw + n2 * 1.5); vec3 reed = mix(vec3(0.075, 0.095, 0.035), vec3(0.20, 0.175, 0.085), vnoise(vec2(p.x * 7.0, p.y * 7.0)) * 0.6 + n2 * 0.4); alb = mix(alb, reed * (0.7 + 0.5 * gs), rd * 0.9);
      float tx = abs(dw - 15.0 - 3.0 * (vnoise(vec2(vS.y * 0.05, floor(vT.y + 0.5))) - 0.5) * 2.0), tr = 1.0 - smoothstep(0.25, 0.7 + 0.3 * n2, tx); alb = mix(alb, vec3(0.200, 0.165, 0.118) * (0.75 + 0.4 * n2), tr * 0.75); // 밟혀서 난 길
      float HF = WF - 34.0, gi = floor(vS.y / 112.0), gid = floor(vT.y + 0.5), gh = hash(vec2(gi, gid * 7.0 + 3.0)); vec2 g = vec2((fract(vS.y / 112.0) - 0.5) * 112.0, dl - 13.0);
      if (HF > 62.0 && dl > 9.0 && dw > 17.0 && fract(vT.y + 0.1) < 0.25 /* 굽이가 급한 칸은 0.3(worldgen.js fieldAt) */) { vec3 dirt = vec3(0.245, 0.200, 0.145) * (0.78 + 0.28 * n2 + 0.18 * vnoise(p * 11.0)); float ln = 0.0, d = 0.0, wob = (vnoise(p * 0.8) - 0.5) * 2.0 + (vnoise(p * 4.0) - 0.5) * 0.6;
        if (gh < 0.42) { vec2 h = g - vec2(0.0, 9.0); float r = length(h), fo = abs(abs(h.x) - h.y) * 0.7071; d = max((1.0 - smoothstep(28.6, 29.4, length(h - vec2(0.0, 18.44)) + wob)) * smoothstep(-5.2, -4.4, h.y - abs(h.x) + wob * 0.4), 1.0 - smoothstep(6.4, 7.2, r + wob * 0.5));
          ln = band(fo, 0.05) * step(1.0, h.y) * step(r, min(72.0, HF)); vec2 b1 = vec2(abs(h.x) - 19.4, h.y - 19.4), b2 = h - vec2(0.0, 38.8); ln = max(ln, max(step(max(abs(b1.x), abs(b1.y)), 0.25), max(step(max(abs(b2.x), abs(b2.y)), 0.25), step(max(abs(h.x), abs(h.y)), 0.25)))); dirt *= 1.0 + 0.16 * (1.0 - smoothstep(2.2, 2.8, length(h - vec2(0.0, 18.44)))); } // 야구: 내야는 다 흙(일본의 하천 운동장)
        else if (gh < 0.68) { float a = 27.0, b = 45.0; vec2 h = abs(vec2(g.x, g.y - 4.0 - a)); ln = max(max(band(abs(h.x - b), 0.06) * step(h.y, a), band(abs(h.y - a), 0.06) * step(h.x, b)), max(band(h.x, 0.06) * step(h.y, a), band(abs(length(h) - 9.15), 0.06))); ln = max(ln, max(band(abs(h.x - (b - 16.5)), 0.06) * step(h.y, 20.16), band(abs(h.y - 20.16), 0.06) * step(b - 16.5, h.x) * step(h.x, b)));
          d = max(1.0 - smoothstep(4.0, 11.0, length(vec2(h.x - b + 5.0, h.y * 0.8)) + wob * 2.0), 0.55 * (1.0 - smoothstep(5.0, 16.0, length(h) + wob * 3.0))); } // 축구: 골문 앞과 가운데가 닳았다
        alb = mix(alb, dirt, d * 0.92); alb = mix(alb, vec3(0.55), ln * 0.8 * smoothstep(0.15, 0.4, n2 + 0.2)); }
      float px = abs(dl - 5.5); alb = mix(alb, vec3(0.20, 0.17, 0.12) * (0.7 + 0.5 * n2), (1.0 - smoothstep(1.6, 2.3 + 0.5 * n2, px)) * 0.8); alb = mix(alb, vec3(0.115, 0.113, 0.110) * (0.8 + 0.3 * vnoise(p * 3.0) + 0.12 * vnoise(p * 40.0)), 1.0 - smoothstep(1.5 - fw, 1.5 + fw, px + (n2 - 0.5) * 0.12)); // 제방 밑 포장길 3m
    }
  } else if (kind == 10.0) {
    // 「정리」 코인파킹(2026-12-13): 아스팔트
    float g = vnoise(p * 2.1) * 0.5 + vnoise(p * 8.0) * 0.5;
    alb = vec3(0.082, 0.082, 0.087) * (0.82 + 0.36 * g);
  }
#else
  if (face) { // 경계석의 차도 쪽 면: 60cm 토막, 위 모서리는 둥글고 아래는 물때와 타이어 자국
    float u = fract(sA / 0.6) * 0.6, id = floor(sA / 0.6), fw = length(fwidth(vec2(sA, aC))), near = uSide < 0.5 ? 0.0 : 1.0 - smoothstep(0.25, 1.0, fw / 0.012); vec2 e = edg(u, 0.6);
    alb = vec3(0.285, 0.28, 0.265); if (uSide > 0.5) { float h = hash(vec2(id, sd * 41.0)), nz = vnoise(vec2(sA * 2.3, aC * 22.0) + sd * 9.0), jl = band(e.x, 0.003); alb *= (0.86 + 0.22 * h) * (0.7 + 0.4 * nz) * (0.86 + 0.28 * mix(0.5, vnoise(vec2(sA, aC) * 160.0), near)); alb *= 1.0 - 0.5 * exp(-aC / 0.03); alb *= 1.0 - 0.38 * smoothstep(0.5, 0.75, vnoise(vec2(sA * 1.1, sd * 5.0))) * exp(-pow((aC - 0.075 - 0.02 * nz) / 0.022, 2.0)); alb = mix(alb, vec3(0.07, 0.068, 0.06), jl * 0.8); slope.x = -e.y * bev(e.x, 0.008) * 0.9 * near; }
  } else {
    if (uSide < 0.5) {
    // 보도: 30cm 블록(길 방향에 맞춘다), 연석 돌 띠, 점자 블록
    vec2 q = vec2(sA, aC) / 0.3, cell = floor(q), f = fract(q);
    float jd = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)) * 0.3, j = band(jd, 0.008);
    alb = mix(vec3(0.13, 0.125, 0.12), vec3(0.18, 0.17, 0.155), hash(cell + sd)) * (1.0 - 0.45 * j);
    float curb = vT.z > 0.5 && aC < 0.18 ? 1.0 : 0.0;
    alb = mix(alb, vec3(0.33, 0.33, 0.31), curb);
    if (mod(vT.y, 10.0) > 0.5) alb = mix(alb, vec3(0.50, 0.33, 0.04), band(abs(aC - 0.55 * vT.x), 0.15) * (1.0 - curb));
    } else {
    // 「보도」 평판·인터로킹·아스팔트, 경계석, 점자 블록. 수치 근거는 조사/2026-12-23_보도블럭.md
    float fw = length(fwidth(vRel.xz)), near = 1.0 - smoothstep(0.25, 1.0, fw / 0.012), mid = 1.0 - smoothstep(0.35, 1.0, fw / 0.05); bool curbT = vT.z > 0.5 && aC < 0.18; vec2 r = vec2(sA, aC); float jw = 0.0, dirt = vnoise(p * 1.3) * 0.6 + vnoise(p * 6.0) * 0.4;
    float grit = mix(0.5, vnoise(p * 140.0) * 0.6 + vnoise(p * 330.0) * 0.4, near); // 콘크리트의 모래알
    if (curbT) { // 경계석: 60cm 토막, 줄눈 6mm(모르타르), 차도 쪽 모서리는 둥글게(R 2.5cm)
      float u = fract(sA / 0.6) * 0.6, id = floor(sA / 0.6), h = hash(vec2(id, sd * 41.0)); vec2 e = edg(u, 0.6); float jl = band(e.x, 0.003) * mix(0.35, 1.0, mid);
      float chip = smoothstep(0.60, 0.72, vnoise(vec2(sA * 9.0, sd * 30.0)) ) * step(aC, 0.022 + 0.02 * vnoise(vec2(sA * 40.0, 3.0))) * mid; // 차도 쪽 모서리가 군데군데 깨졌다
      float rr = 0.025, x = clamp((rr - aC) / rr, 0.0, 0.94); slope.y += x / sqrt(1.0 - x * x) * mid; slope.x += -e.y * bev(e.x, 0.008) * 0.9 * near; slope += (vec2(hash(vec2(id, 3.0)), hash(vec2(id, 8.0))) - 0.5) * 0.03;
      alb = vec3(0.285, 0.28, 0.265) * (0.86 + 0.22 * h) * (0.72 + 0.4 * dirt) * (0.86 + 0.28 * grit); alb = mix(alb, vec3(0.085, 0.082, 0.075), jl * 0.8); alb *= 1.0 - 0.28 * exp(-aC / 0.02); if (vT.x > 20.5) { alb *= 0.66; chip = 0.0; slope.y = 0.0; alb = mix(alb, vec3(0.105, 0.095, 0.078), 0.5 * smoothstep(0.35, 0.7, vnoise(p * 4.0) * 0.5 + vnoise(p * 21.0) * 0.5)); } // 바닥에 묻힌 경계 블록(lots/edges.js): 밟혀서 때가 탔다
      alb = mix(alb, vec3(0.34, 0.335, 0.32), chip * 0.45); jw = jl;
    } else {
      float w0 = uSide > 1.5 ? uSide - 1.0 : floor(vT.y * 0.1 + 0.05), tc = vT.y - 10.0 * floor(vT.y * 0.1 + 0.05), tact = tc > 0.5 ? abs(aC - 0.55 * vT.x) : 9.0; vec3 dk = vec3(0.075, 0.072, 0.064);
      if (tact < 0.15) { // 점자 블록: 30cm, 막대 4줄(길을 따라) 또는 점 5×5(tc = 2), 높이 5mm
        vec2 q = vec2(sA, aC - 0.55 * vT.x + 0.15), f = mod(q, 0.3), id = floor(q / 0.3); vec2 ex = edg(f.x, 0.3), ey = edg(f.y, 0.3); float jd = min(ex.x, ey.x), top = 0.0; vec2 sl = vec2(0.0);
        if (tc > 1.5) { vec2 c = fract(f / 0.06) - 0.5; c *= 0.06; float d = length(c); top = 1.0 - smoothstep(0.006, 0.011, d); sl = c / max(d, 1e-4) * smoothstep(0.004, 0.0075, d) * (1.0 - smoothstep(0.0095, 0.0125, d)) * 1.1; }
        else { float c = (fract(f.y / 0.075) - 0.5) * 0.075, ed = max(abs(c), (abs(f.x - 0.15) - 0.125)), in2 = step(ed, 0.02); top = 1.0 - smoothstep(0.0085, 0.0135, ed); float sh = smoothstep(0.0065, 0.0095, ed) * (1.0 - smoothstep(0.0125, 0.0155, ed)); if (abs(c) >= abs(f.x - 0.15) - 0.125) sl.y = sign(c) * sh; else sl.x = sign(f.x - 0.15) * sh; }
        float worn = smoothstep(0.35, 0.75, vnoise(p * 3.0 + 9.0)), h = hash(id + sd), jl = band(jd, 0.002) * mix(0.4, 1.0, near);
        slope += sl * near * 1.0; slope += vec2(ex.y * bev(ex.x, 0.004), ey.y * bev(ey.x, 0.004)) * -0.6 * near;
        alb = mix(vec3(0.50, 0.335, 0.055), vec3(0.40, 0.30, 0.10), h * 0.7) * (0.72 + 0.35 * dirt) * (0.92 + 0.16 * grit); alb = mix(alb, vec3(0.30, 0.27, 0.19), worn * mix(0.2, 0.5 * top, near)); alb *= mix(0.86, mix(0.72, 1.06, top), near); alb = mix(alb, dk, jl); jw = max(jl, (1.0 - top) * 0.35 * near);
      } else if (w0 < 1.5) { // 평판: 30cm, 줄눈 4mm(모래), 판마다 조금씩 기울고 빛깔이 다르다. 갈아 끼운 판, 금 간 판
        r.y -= 0.18; vec2 f = mod(r, 0.3), id = floor(r / 0.3), ex = edg(f.x, 0.3), ey = edg(f.y, 0.3); float jd = min(ex.x, ey.x), h = hash(id + sd), h2 = hash(id + sd + 13.0), jl = band(jd, 0.0028) * mix(0.55, 1.0, near), newer = step(h2, 0.05), cr = step(0.965, h2);
        alb = mix(vec3(0.185, 0.18, 0.168), vec3(0.245, 0.24, 0.225), h) * (1.0 + 0.22 * newer) * (0.70 + 0.42 * dirt) * (0.82 + 0.36 * grit);
        slope += (vec2(h, hash(id + sd + 5.0)) - 0.5) * 0.045 * mid; slope += vec2(ex.y * bev(ex.x, 0.006), ey.y * bev(ey.x, 0.006)) * -0.8 * near;
        if (cr > 0.5) { float cd = abs(dot(f - 0.15, normalize(vec2(h - 0.5, 0.4))) + (vnoise(r * 40.0) - 0.5) * 0.02); jl = max(jl, band(cd, 0.0015) * near); }
        alb = mix(alb, dk, jl * 0.85); alb *= 1.0 - 0.22 * exp(-jd / 0.012) * mid; jw = jl;
      } else if (w0 < 2.5 || w0 > 3.5) { // 인터로킹: 10×20cm 물결 블록을 헤링본으로. 두 빛깔을 섞는다
        vec2 w = r + 0.0045 * sin(r.yx * 62.8318), q = w / 0.1, c = floor(q); float k = mod(c.x - c.y, 4.0); vec2 org = k < 1.5 ? vec2(c.x - k, c.y) : vec2(c.x, c.y - (k > 2.5 ? 0.0 : 1.0)), sz = k < 1.5 ? vec2(0.2, 0.1) : vec2(0.1, 0.2), f = (q - org) * 0.1, ex = edg(f.x, sz.x), ey = edg(f.y, sz.y);
        float jd = min(ex.x, ey.x), h = hash(org + sd), h2 = hash(org + sd + 13.0), jl = band(jd, 0.0016) * mix(0.5, 1.0, near); bool bg = w0 > 3.5; vec3 a = bg ? vec3(0.27, 0.225, 0.165) : vec3(0.225, 0.135, 0.105), b = bg ? vec3(0.235, 0.205, 0.16) : vec3(0.225, 0.21, 0.185); // 붉은 벽돌빛과 잿빛(상점가), 베이지 둘(도심 큰길)
        alb = mix(b, a, step(0.45, h)) * (0.86 + 0.28 * h2) * (0.70 + 0.42 * dirt) * (0.82 + 0.36 * grit); alb = mix(mix(b, a, 0.55) * (0.70 + 0.42 * dirt), alb, 1.0 - smoothstep(0.5, 1.4, fw / 0.1));
        slope += (vec2(h2, hash(org + sd + 5.0)) - 0.5) * 0.04 * mid; slope += vec2(ex.y * bev(ex.x, 0.006), ey.y * bev(ey.x, 0.006)) * -1.0 * near; alb = mix(alb, dk, jl * 0.85); alb *= 1.0 - 0.2 * exp(-jd / 0.01) * mid; jw = jl;
      } else { // 고운 아스팔트: 5mm 잔돌, 때운 자리, 경계석 옆에 모래가 낀다
        vec4 a1 = near > 0.01 ? stones(p, 0.0075) : vec4(0.5, 0.5, 0.0, 0.0); float pt = smoothstep(0.0, 0.05, vnoise(vec2(sA * 0.23, sd * 9.0)) - 0.72);
        alb = vec3(0.112, 0.111, 0.11) * (0.74 + 0.42 * dirt) * (1.0 - 0.2 * pt) * mix(1.0, 0.62 + 0.75 * a1.x * a1.y + 0.2 * a1.y, near); alb = mix(alb, vec3(0.17, 0.16, 0.14), 0.45 * exp(-max(aC - 0.18, 0.0) / 0.06) * (0.4 + 0.6 * vnoise(p * 8.0)));
        slopeW += -a1.zw * a1.y * 0.55 * near; jw = (1.0 - a1.y) * 0.4 * near;
      }
      // 검게 눌어붙은 껌 자국(지름 2~4cm)
      vec2 gq = p / 0.55, gi = floor(gq); float gh = hash(gi + 77.0); if (gh < 0.4 && tact > 0.15) { float gd = length((fract(gq) - 0.2 - 0.6 * vec2(hash(gi + 3.0), hash(gi + 9.0))) * 0.55 + (vnoise(p * 60.0) - 0.5) * 0.008); alb *= 1.0 - 0.45 * (1.0 - smoothstep(0.009 + 0.012 * gh, 0.013 + 0.012 * gh, gd)) * mid; }
    }
    sJ = jw;
    }
  }
#endif

#if FL == 3
  if (kind == 10.0 || kind == 13.0) {
    // 「빈 땅」 코인파킹의 흰 줄. vT.z = 배치 × 64 + 칸 줄 수 n(lots/lots.js parkLayout: 칸 2.5 × 5m). sA = 앞 변을 따라(뒤집은 배치는 이미 뒤집었다), aC = 깊이
    //   front(1): 앞 변에서 0.3m부터 n칸이 길을 보고 나란히. side(2): 왼쪽 0.3~5.3m에 깊이를 따라(맨 앞 칸은 설비 자리라 안 긋는다). both(3): 양쪽
    float lay = floor(vT.z / 64.0 + 0.01), n = vT.z - lay * 64.0, ln = 0.0;
    if (lay == 1.0 || lay == 4.0) ln = band(abs(fract((sA - 0.3) / 2.5 + 0.5) - 0.5) * 2.5, 0.05) * step(0.25, sA) * step(sA, 0.35 + n * 2.5) * step(0.35, aC) * step(aC, lay == 4.0 ? 10.7 : 5.3); // 4: 앞뒤 두 줄(縦列)
    else if (lay >= 2.0) {
      float inL = step(0.3, sA) * step(sA, 5.3), inR = step(2.5, lay) * step(vT.x - 5.3, sA) * step(sA, vT.x - 0.3), inD = step(3.05, aC) * step(aC, 0.65 + n * 2.5);
      ln = band(abs(fract((aC - 0.6) / 2.5 + 0.5) - 0.5) * 2.5, 0.05) * max(inL, inR) * inD;
    }
    alb = mix(alb, kind == 13.0 ? vec3(0.5, 0.5, 0.47) : vec3(0.6, 0.6, 0.56), ln * (0.75 + 0.25 * vnoise(p * 7.0)));
  }

  if ((kind == 10.0 || kind == 12.0 || kind == 13.0 || kind == 14.0) && vT.x > 0.5) alb = grimeE(alb, p, min(min(inE(sA), inE(vT.x - sA)), inE(vT.y - aC)), inE(aC), 0.9);
#endif

  // ── 물웅덩이 ──
  float gut = 0.0;
  if (carr && !inX) gut = 1.0 - smoothstep(0.1, 1.3, eIn);
  // 「초저녁 2」 비가 그친 뒤: 젖은 정도가 넓게 얼룩진다(덜 젖은 데는 반사가 약하고 덜 어둡다).
  float wetness = 0.3 + 0.7 * smoothstep(0.32, 0.66, fbm(p * 0.045 + 11.0));
  if (!carr) wetness = 0.35 + 0.65 * wetness; // 「3단계」 보도도 고루 젖어 있다(말라 보이지 않게)
  // 웅덩이: 낮은 데(길 가장자리)와 젖은 데에 생긴다. 테두리는 잔 노이즈로 들쭉날쭉하고, 둘레에 더 젖은 띠가 있다.
  float n = fbm(p * 0.23 + 3.1) + 0.12 * vnoise(p * 1.7) + 0.05 * vnoise(p * 6.1);
  float th = 0.735 - gut * 0.24 + (carr ? 0.035 * (1.0 - gut) : 0.05) - (wetness - 0.6) * 0.06; // 차도 한가운데는 웅덩이가 덜 생긴다
  th += (1.0 - uPoolW) * 0.26 + aPor * 0.07; // 웅덩이가 가장자리부터 줄어든다. 틈 많은 아스팔트(4차로)는 물이 빠져 덜 고인다
  float pud = smoothstep(th - 0.004, th + 0.03, n) * smoothstep(0.0, 0.04, uPoolW);
  float rim = smoothstep(th - 0.075, th, n) * (1.0 - pud); // 웅덩이 둘레의 축축한 띠
  wetness = max(wetness, rim);
  // 「선로 겉모습 2차」(2026-12-15, 예오스): 선로 자갈(바닥 15, 도상·선로 띠)에는 빗물 물결·고인 물이 안 생기게, 젖은 색은 조금만(물이 돌 사이로 빠진다).
  //   빈터·월극 주차장의 자갈(12)은 전처럼 웅덩이가 생긴다(예오스: 선로용 바닥 번호를 따로). 수치는 Claude
  // 마르는 차례: 물이 잘 빠지는 높은 데부터 얼룩덜룩하게, 길 가장자리·그늘·낮은 데가 마지막
  float film = 1.0; if (uWetW < 0.999) { float hold = 0.62 * smoothstep(0.34, 0.66, fbm(p * 0.31 + 5.0)) + 0.2 * gut + 0.18 * smoothstep(0.3, 0.7, fbm(p * 0.045 + 11.0)); film = smoothstep(0.0, 0.2, uWetW * 1.02 - (1.0 - hold) * 0.8); film = max(film, max(rim, sJ * 0.9) * smoothstep(0.02, 0.3, max(uPoolW, uWetW))); wetness *= film; }
  float cvr = uCovN > 0 ? covered(p, vW.y) : 0.0; if (cvr > 0.0) { wetness *= 1.0 - 0.8 * cvr; pud *= 1.0 - cvr; rim *= 1.0 - cvr; } // 지붕 밑은 마른 바닥(발에 묻어 온 물기만)
#if FL == 3
  bool gravel = kind == 15.0 || kind == 17.0;
#else
  bool gravel = face;
#endif
  if (river) { pud = 0.0; rim = 0.0; wetness = 1.0; } if (gravel) { pud = 0.0; rim = 0.0; wetness *= 0.5; }

  // ── 요철: 길 좌표의 기울기를 땅 좌표로 옮긴다 ──
  vec2 nS = slopeW; { vec2 pr = vec2(vRel.x, -vRel.z), dx = dFdx(pr), dy = dFdy(pr); float dt = dx.x * dy.y - dx.y * dy.x; if (uSide > 0.5 && !face && abs(dt) > 1e-12 && dot(slope, slope) > 1e-9) { vec2 a = vec2(dFdx(sA), dFdy(sA)), b = vec2(dFdx(aC), dFdy(aC)); nS += slope.x * vec2(a.x * dy.y - a.y * dx.y, a.y * dx.x - a.x * dy.x) / dt + slope.y * vec2(b.x * dy.y - b.y * dx.y, b.y * dx.x - b.x * dy.x) / dt; } }
  nS *= 1.0 - pud; // 물이 덮으면 요철이 안 보인다

  // ── 반사 ──
  vec2 e = vec2(0.05, 0.0);
  vec2 q1 = p * 2.7, q2 = p * 9.0;
  vec2 g = vec2(vnoise(q1 + e.xy) - vnoise(q1 - e.xy), vnoise(q1 + e.yx) - vnoise(q1 - e.yx)) / 0.1
         + 0.5 * vec2(vnoise(q2 + e.xy) - vnoise(q2 - e.xy), vnoise(q2 + e.yx) - vnoise(q2 - e.yx)) / 0.1;
  vec2 uv = vR.xy / vR.w;
  vec2 dist = g * mix(0.0065, 0.0008, pud) * vec2(0.35, 1.0);
  // 「빗방울 파문」 물이 고인 데서 가장 세고, 젖은 면은 약하게. 멀면(한 칸이 4픽셀 아래) 줄인다.
  float ripFar = 1.0 - smoothstep(0.06, 0.25, length(fwidth(p / RC)));
  vec2 rip = vec2(0.0);
  if (uRip > 0.0 && ripFar > 0.0 && !gravel && cvr < 0.5) rip = ripple(p, uTime) * uRip * ripFar * mix(0.25 * wetness, 1.0, max(pud, rim * 0.6)); // 멀거나 끄면 계산을 건너뛴다
  dist += rip * vec2(0.010, 0.016);
  // 물결(2026-12-24 다시): 전에는 거울 그림을 흐리게만 써서, 넓은 물은 지평선 안개색 한 가지로 칠한 판처럼 보였다. 크기 셋(3m·90cm·30cm)의 물결이 비추는 방향을 저마다 기울인다. 기운 물결은 더 높은 하늘을 비추므로 멀수록 거울 그림의 윗하늘 쪽을 읽는다
  vec2 wS = vec2(0.0); if (river) { float fw = length(fwidth(vRel.xz)); vec3 fq = vec3(0.34, 1.1, 3.3), am = vec3(0.10, 0.045, 0.013) * (1.0 - smoothstep(vec3(0.3), vec3(1.0), fw * fq * 1.6)); vec2 d1 = vec2(0.22, 0.13) * uTime, d2 = vec2(-0.31, 0.24) * uTime, d3 = vec2(0.5, -0.62) * uTime;
    #define WH(q) (am.x * vnoise((q) * fq.x + d1) + am.y * vnoise((q) * fq.y + d2) + am.z * vnoise((q) * fq.z + d3))
    float e0 = 0.06 + fw * 0.5, h0 = WH(p); wS = (vec2(WH(p + vec2(e0, 0.0)), WH(p + vec2(0.0, e0))) - h0) / e0; vec2 hi = -dFdy(uv); hi /= max(length(hi), 1e-6); float lost = 1.0 - (am.x + am.y + am.z) / 0.158; dist += hi * (0.035 + 0.07 * lost) + wS * vec2(0.22, 0.55); }
  if (!carr) dist += -nS * vec2(0.03, 0.08) * 0.5;
  float aGl = 0.0; if (uAsph > 0.5 && carr) { vec2 nn = -aSt.xy * aSt.z * aFk * (1.0 - pud); dist += nn * vec2(0.020, 0.055); aGl = aFk * (1.0 - pud); } // 젖은 돌마다 다른 데를 비춘다: 반사가 알갱이로 부서진다
  vec3 rS = texture2D(tSharp, uv + dist * 0.4).rgb;
  vec3 rB = texture2D(tBlur, uv + dist).rgb;
  vec3 refl = mix(rB * uStreak, rS * 1.25, smoothstep(0.0, 1.0, pud));
  vec3 V = normalize(cameraPosition - vW);
  float NdV = clamp(V.y, 0.0, 1.0);
  float F = 0.02 + 0.98 * pow(1.0 - NdV, 5.0);
  float k = F * mix(uWetRefl * mix(0.25, 1.0, wetness), 1.0, pud);
  if (!carr) k = uSide > 0.5 ? min(1.0, k * mix(1.25, 2.4, pud) + 0.035 * wetness * (1.0 - pud)) * (1.0 - 0.75 * sJ * (1.0 - pud)) : min(1.0, k * 2.4 + 0.08 * wetness * (1.0 - pud)); // 「3단계」 젖은 보도에 가게 불빛·간판이 비쳐 보이게
  if (river) { float cw = clamp(dot(V, normalize(vec3(-wS.x, 1.0, wS.y))) + 0.05, 0.02, 1.0); k = clamp(0.05 + 0.93 * (0.02 + 0.98 * pow(1.0 - cw, 5.0)), 0.0, 0.66); }
  if (!river) k *= max(film, pud);
  if (aGl > 0.0) k *= mix(1.0, 0.45 + 1.5 * aSt.z * aSt.w, aGl);
  k *= matK;
  if (gravel) k *= 0.15; // 「선로 자갈 광택」(2026-12-20, 예오스: 두 선로 사이 자갈에 물결 같은 광택 띠가 있다. 선로 자갈은 물결·웅덩이 없게) 낮은 각에서 거울 반사가 일렁이는 띠로 보였다: 선로 자갈은 반사와 젖은 빛 번짐을 거의 뺀다(수치는 Claude)

  // ── 확산(하늘빛 + 구워 둔 가로등·가게 불빛) ──
  vec3 L = texture2D(tLight, (p - uLightRect.xy) * uLightRect.zw).rgb * uLightK; if (tileOwn(p) < 0.5) L = vec3(0.14, 0.125, 0.10) * uLightK * (carr ? 1.0 : 0.2); // 구운 불빛이 없는 먼 구획(fx/lighttile.js)
  float wet = mix(1.0, carr ? 0.55 : uSide > 0.5 ? 0.5 : 0.36, porous * wetness);  // 젖으면 어두워진다(「3단계」 보도는 더 어둡게)
  float shS = sunShade(vW, vec3(0.0, 1.0, 0.0));
  vec3 sunK = uSun * shS, ambK = uAmb;
#ifdef SHADE
  { float zq = zmix(vW); if (zq > 0.0) ambK = mix(uAmb, zshade(vW, vec3(0.0, 1.0, 0.0)) / 3.14159265, zq); } // 「그늘의 빛」
#endif
  vec3 amb0 = ambK;
  if (uSide > 0.5) {
    if (face) { vec3 N0 = normalize(cross(dFdx(vRel), dFdy(vRel))); if (dot(N0, V) < 0.0) N0 = -N0; vec3 T0 = normalize(vec3(-N0.z, 0.0, N0.x)); float rt = clamp((aC - 0.128) / 0.022, 0.0, 0.94); N0 = normalize(N0 + vec3(0.0, rt / sqrt(1.0 - rt * rt), 0.0) - T0 * slope.x); // 위 모서리는 둥글게
      sunK = uSun * sunShade(vW, N0) * clamp(dot(N0, uSunD), 0.0, 1.0) / max(uSunD.y, 0.12); ambK = (amb0 * (0.52 + 0.48 * N0.y) + (amb0 + uSun * shS) * 0.5 * (1.0 - N0.y) * 0.24) * (0.72 + 0.28 * smoothstep(0.0, 0.06, aC)); L *= 0.5 + 0.5 * N0.y; }
    else if (dot(nS, nS) > 1e-7) { vec3 N1 = normalize(vec3(-nS.x, 1.0, nS.y)); // 위를 보던 면이 기운 만큼 햇빛·등불을 더 받거나 덜 받는다
      sunK *= clamp(dot(N1, uSunD) / max(uSunD.y, 0.12), 0.0, 2.2); ambK *= 0.45 + 0.55 * N1.y;
      vec2 lx = vec2(0.7, 0.0); vec3 G3 = vec3(0.333); float l0 = dot(L, G3); if (l0 > 1e-3) { float gx = dot(texture2D(tLight, (p + lx.xy - uLightRect.xy) * uLightRect.zw).rgb - texture2D(tLight, (p - lx.xy - uLightRect.xy) * uLightRect.zw).rgb, G3), gy = dot(texture2D(tLight, (p + lx.yx - uLightRect.xy) * uLightRect.zw).rgb - texture2D(tLight, (p - lx.yx - uLightRect.xy) * uLightRect.zw).rgb, G3); vec2 ld = vec2(gx, gy) * uLightK / (1.4 * l0) * 2.2; ld *= min(1.0, 1.6 / max(length(ld), 1e-3)); L *= clamp(1.0 - dot(nS, ld), 0.25, 2.0) * N1.y; } } // 등불이 오는 쪽 = 구운 빛이 밝아지는 쪽
  }
  vec3 diff = alb * wet * (ambK + sunK + L) * mix(1.0, 0.6, pud);
  #ifdef SH_DEBUG
  diff += vec3(0.3, 0.0, 0.0) * (1.0 - shS);
  #endif
  // 「초저녁 3」 젖은 보도의 번들거림: 가게·가로등 불빛이 젖은 정도만큼 바닥 색과 상관없이 번진다(보도가 불빛 색으로 물든다).
  // 차도에는 넣지 않는다(넣으면 어두운 아스팔트가 갈색으로 들뜬다).
  // 「2단계」 차 불빛. 두 가지를 더한다.
  // ① 바닥에 떨어진 빛(보는 방향과 상관없음): 전조등 앞으로 옅게 퍼지는 빛, 후미등 뒤의 붉은 빛(브레이크 밟으면 더 밝게).
  // ② 젖은 바닥에 비친 등(보는 방향에 따라 움직임): 등 하나하나를 점광원으로 보고 반사 방향과 얼마나 가까운지로 반짝임을 계산한다.
  //    비스듬히 보면 반짝임이 시선 쪽으로 길게 늘어진다. 거울 카메라의 반사는 등이 작아서 흐림을 거치면 거의 사라지기 때문에 따로 그린다.
  vec3 carL = vec3(0.0), carS = vec3(0.0); float carAO = 1.0, onFly = step(899.5, vT.w) * step(vT.w, 900.5); // 900: 고가차도의 상판(roads/flyover.js)
  vec3 Nb = normalize(vec3(-g.x * mix(0.025, 0.004, pud) - rip.x * 0.35 - nS.x * 0.5, 1.0, g.y * mix(0.025, 0.004, pud) + rip.y * 0.35 + nS.y * 0.5)); // 젖은 아스팔트의 잔 요철과 빗방울 파문
  vec3 Rv = reflect(-V, Nb);
  float gn = mix(350.0, 4000.0, pud);
  for (int i = 0; i < MAXC; i++) {
    if (i >= uCarN) break;
    vec4 c = uCar[i]; float ex9 = 0.0; if (c.w > 3.5) { c.w -= 4.0; ex9 = 2.94; } /* 버스: 반 길이가 이만큼 더 길다 */ if (abs(step(1.5, c.w) - onFly) > 0.5) continue; if (c.w > 1.5) c.w -= 2.0; vec2 dir = vec2(cos(c.z), sin(c.z)), r = p - c.xy; // w: 브레이크(0·1) + 고가차도 위면 2. 위의 차는 상판만, 밑의 차는 땅만 비춘다
    float al = dot(r, dir), la = dot(r, vec2(-dir.y, dir.x)), af = al - ex9, w = 0.45 + 0.06 * step(0.1, ex9) * 4.0 + 0.12 * max(af, 0.0);
    carL += vec3(1.0, 0.9, 0.74) * smoothstep(2.0, 4.5, af) * exp(-max(af - 2.0, 0.0) / 9.0) * exp(-la * la / (w * w)) * 0.5;
    // 차 밑은 어둡다(땅에 붙어 보이게): 차 크기만 한 부드러운 네모
    carAO *= 1.0 - 0.8 * (1.0 - smoothstep(1.9, 2.7, abs(al) - ex9)) * (1.0 - smoothstep(0.55, 1.05, abs(la) - ex9 * 0.13));
    float rb = al + 2.9 + ex9; carL += vec3(1.0, 0.04, 0.02) * exp(-rb * rb / 0.9 - la * la) * (0.25 + 0.75 * c.w) * 0.6;
    // ② 등 네 개(앞 둘, 뒤 둘)의 반짝임
    vec3 cp = vec3(c.x, 0.0, -c.y), f3 = vec3(dir.x, 0.0, -dir.y), s3 = vec3(-dir.y, 0.0, -dir.x);
    for (int j = 0; j < 4; j++) {
      float fr = j < 2 ? 1.0 : -1.0, sd = mod(float(j), 2.0) * 2.0 - 1.0;
      vec3 lp = cp + f3 * ((2.32 + ex9) * fr) + s3 * (sd * ((fr > 0.0 ? 0.63 : 0.56) + ex9 * 0.1)) + vec3(0.0, 0.6 + ex9 * 0.07, 0.0);
      vec3 Ld = lp - vW; float dl = length(Ld); Ld /= dl;
      float face = smoothstep(0.05, 0.7, dot(normalize(vec3(-Ld.x, 0.0, -Ld.z)), f3 * fr)); // 등이 비추는 쪽으로 나간 빛만
      float sp = pow(max(dot(Rv, Ld), 0.0), gn) * face / (1.0 + dl * 0.06);
      carS += (fr > 0.0 ? vec3(1.0, 0.92, 0.8) * 2.2 : vec3(1.0, 0.0, 0.0) * (0.4 + 0.9 * c.w)) * sp;
    }
  }
  carL *= uCarK; carS *= uCarK;
  // 등 아래 젖은 바닥의 반사 줄기: 차 등과 같은 식. 젖은 아스팔트를 낮은 각도로 보면 바닥 빛 웅덩이는 거의 안 보이고 이 줄기가 보인다
  for (int i = 0; i < 12; i++) {
    if (i >= uLampN) break;
    vec4 q = uLampG[i]; vec3 Ld = q.xyz - vW; float dl = length(Ld); Ld /= dl;
    float sp = pow(max(dot(Rv, Ld), 0.0), gn * 0.5) / (1.0 + dl * 0.05);
    carS += (q.w > 3.5 ? vec3(0.80, 1.0, 0.88) * 1.6 : q.w > 2.5 ? vec3(0.76, 1.0, 0.88) * 2.4 : q.w > 1.5 ? vec3(1.0, 0.56, 0.17) * 2.4 : mix(vec3(1.0, 0.86, 0.66), vec3(0.85, 0.9, 1.0), q.w) * (q.w > 0.5 ? 1.6 : 2.4)) * sp * uLampK; // 2 나트륨, 3 수은, 4 형광(새 도시)
  }
  diff += carL * (alb * wet * 3.0 + 0.02 + 0.1 * wetness) * (1.0 - 0.5 * pud);
  if (!carr) diff += L * uSheen * film * (0.15 + 0.85 * wetness) * (1.0 - 0.7 * pud) * (gravel ? 0.15 : 1.0);
  else diff += L * uSheen * narrowK * film * (0.15 + 0.85 * wetness) * (1.0 - 0.7 * pud); // 좁은 길: 방범등 아래가 젖은 빛으로 번진다(큰길 아스팔트는 그대로)
  gl_FragColor = vec4((diff * (1.0 - k) + refl * k) * carAO + carS * (0.25 + 0.75 * F) * mix(0.35, 1.0, max(wetness, pud)) * max(max(film, pud), 0.03) * (gravel ? 0.15 : 1.0), 1.0);
  gl_FragColor.rgb = clamp(gl_FragColor.rgb, 0.0, 64.0);
  #include <fog_fragment>
}`;

export class WetFloor {
  /** opt = { scale(반사 해상도 비율), vSteps(세로 흐림 단계), lightTex, lightRect } */
  constructor(renderer, scene, opt) {
    this.renderer = renderer; this.scene = scene; this.opt = opt;
    const rtOpt = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
    this.rtSharp = new THREE.WebGLRenderTarget(4, 4, { ...rtOpt, depthBuffer: true });
    this.rtA = new THREE.WebGLRenderTarget(4, 4, rtOpt);
    this.rtB = new THREE.WebGLRenderTarget(4, 4, rtOpt);
    this.vcam = new THREE.PerspectiveCamera();
    this.vcam.layers.set(0); // 반사 카메라는 0층만 본다
    this.textureMatrix = new THREE.Matrix4();
    // 거울 면: 점 pp를 지나고 법선이 pn인 평면. 기본은 y = 0. 「땅 높이」(도로망 3단계)에서는 main.js가 내가 선 땅의 면으로 매 프레임 옮긴다
    this.pp = new THREE.Vector3(); this.pn = new THREE.Vector3(0, 1, 0);
    this.quad = new FullScreenQuad(blurMat);
    const U = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uAmb: { value: new THREE.Color() }, uSun: { value: new THREE.Color() }, uWetRefl: { value: 0.8 }, uStreak: { value: 1.35 }, uSheen: { value: 0.1 }, uCarN: { value: 0 }, uTime: { value: 0 }, uRip: { value: 3.5 }, uLightK: { value: 1 }, uCarK: { value: 1 }, uLightRect: { value: new THREE.Vector4() } }]), FS = FLOOR_FS.replace('__SHADOW__', shadowGLSL() + (SHADE.on ? '#define SHADE\n' + SHADE_GLSL : ''));
    // 재질 칸마다 하나(city/district.js Floor.pack의 차례). 값 묶음(uniforms)은 같이 쓴다. three.js는 재질을 만든 차례로 그리므로 밑에 깔리는 것부터 만든다. 두 칸이 쓰는 갈래도 있다(셰이더는 하나)
    this.materials = [3, 0, 2, 2, 0, 3, 1].map(FL => new THREE.ShaderMaterial({ uniforms: U, vertexShader: FLOOR_VS, fragmentShader: FS, defines: { MAXC: 16, FL }, fog: true })); const mat = this.materials[1];
    // 텍스처는 merge가 복제하지 않게 따로 넣는다
    Object.assign(mat.uniforms, COVER, TILE_U, { uAsph: { value: opt.asphalt ? 2 : 0 }, uSide: { value: opt.side }, uSunD: { value: new THREE.Vector3(0, 1, 0) }, uWetW: { value: 1 }, uPoolW: { value: 1 }, uLampG: { value: new Float32Array(48) }, uLampN: { value: 0 }, uLampK: { value: 0 }, uCar: { value: new Float32Array(64) }, textureMatrix: { value: this.textureMatrix }, tSharp: { value: this.rtSharp.texture }, tBlur: { value: null }, tLight: { value: opt.lightTex } }, SHADOW_U, SHADE_U);
    mat.uniforms.uLightRect.value.copy(opt.lightRect);
    this.material = mat;
    this.mesh = new THREE.Group(); // 구획마다 바닥 메시를 이 묶음에 넣는다(city.js)
    this.paintMat = new THREE.ShaderMaterial({ uniforms: mat.uniforms, vertexShader: mat.vertexShader, fragmentShader: mat.fragmentShader, defines: { ...mat.defines, FL: 4, PAINT: 1, PAINT_PULL: '0.03' }, fog: true, depthWrite: false /* 깊이는 길바닥 것을 남긴다: GI·초점이 칠을 뜬 것으로 읽지 않게(2026-12-24, 예오스: 글자가 공중에 떴다). 높이는 roads/drape.js가 맞춘다 */, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }); // 건널목·정지선은 같은 셰이더로 바닥 위에 덧그린다(값 묶음은 같이 쓴다)
  }
  setSize(w, h) {
    const s = this.opt.scale, rw = Math.max(64, Math.round(w * s)), rh = Math.max(64, Math.round(h * s));
    this.rtSharp.setSize(rw, rh);
    this.rtA.setSize(Math.max(32, rw >> 1), Math.max(32, rh >> 1)); this.rtB.setSize(Math.max(32, rw >> 1), Math.max(32, rh >> 1));
  }
  /** 메인 카메라에 맞춰 반사 화면을 그리고 흐린다. sky는 반사 카메라 위치로 옮겨 그린다. */
  update(camera, sky) {
    const cp = _cp.setFromMatrixPosition(camera.matrixWorld), _n = this.pn, dist = _rp.subVectors(cp, this.pp).dot(_n);
    if (this.material.uniforms.uWetW.value < 0.01 && this.material.uniforms.uPoolW.value < 0.01 && !this.keepMirror) return; // 다 마른 바닥은 비치지 않는다: 거울 그림을 안 그린다
    if (dist <= 0.02) return;
    // three.js Reflector와 같은 방식으로 거울 카메라를 만든다(거울 면 위에서 카메라 바로 밑의 점 _rp, 법선 _n)
    _rp.copy(cp).addScaledVector(_n, -dist);
    _rot.extractRotation(camera.matrixWorld);
    _look.set(0, 0, -1).applyMatrix4(_rot).add(cp);
    _view.subVectors(_rp, cp).reflect(_n).negate().add(_rp);
    _target.subVectors(_rp, _look).reflect(_n).negate().add(_rp);
    const v = this.vcam;
    v.position.copy(_view); v.up.set(0, 1, 0).applyMatrix4(_rot).reflect(_n); v.lookAt(_target);
    v.near = camera.near; v.far = camera.far; v.updateMatrixWorld(); v.projectionMatrix.copy(camera.projectionMatrix);
    this.textureMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);
    // 비스듬한 근평면: 바닥 아래는 그리지 않는다
    _plane.setFromNormalAndCoplanarPoint(_n, _rp).applyMatrix4(v.matrixWorldInverse);
    _clip.set(_plane.normal.x, _plane.normal.y, _plane.normal.z, _plane.constant);
    const pm = v.projectionMatrix.elements;
    _q.set((Math.sign(_clip.x) + pm[8]) / pm[0], (Math.sign(_clip.y) + pm[9]) / pm[5], -1, (1 + pm[10]) / pm[14]);
    _clip.multiplyScalar(2 / _clip.dot(_q));
    pm[2] = _clip.x; pm[6] = _clip.y; pm[10] = _clip.z + 1; pm[14] = _clip.w;
    v.projectionMatrixInverse.copy(v.projectionMatrix).invert();

    const r = this.renderer, prevRT = r.getRenderTarget();
    this.mesh.visible = false; sky.position.copy(v.position);
    r.setRenderTarget(this.rtSharp); r.clear(); r.render(this.scene, v);
    this.mesh.visible = true; sky.position.copy(cp);
    // 흐림: 가로로 조금(반 해상도로 줄이면서) → 세로로 여러 번, 단계마다 폭을 넓힌다
    const A = this.rtA, B = this.rtB;
    this.pass(this.rtSharp, A, 1.2 / A.width, 0);
    let src = A, dst = B;
    for (const st of this.opt.vSteps) { this.pass(src, dst, 0, st); [src, dst] = [dst, src]; }
    this.material.uniforms.tBlur.value = src.texture;
    r.setRenderTarget(prevRT);
  }
  pass(src, dst, dx, dy) {
    blurMat.uniforms.tSrc.value = src.texture; blurMat.uniforms.uDir.value.set(dx, dy);
    this.renderer.setRenderTarget(dst); this.quad.render(this.renderer);
  }
}
const _cp = new THREE.Vector3(), _rp = new THREE.Vector3(), _rot = new THREE.Matrix4(), _look = new THREE.Vector3(), _view = new THREE.Vector3(), _target = new THREE.Vector3();
const _plane = new THREE.Plane(), _clip = new THREE.Vector4(), _q = new THREE.Vector4();

// ── 바닥 확산광 굽기 ──
// 가로등·가게 불빛이 바닥을 비추는 밝기(보는 방향과 상관없는 성분)만 미리 계산한다.
// 반사(보는 방향에 따라 움직이는 빛)는 굽지 않고 위의 거울 카메라가 매 프레임 그린다.
// 「초저녁 3」 가게 불빛이 보도를 1단계처럼 노랗게 물들이게: 세기 1.3→9, 반경 7→11, 빛 높이 2배(더 넓게 퍼진다)
// 「3단계」 보도가 너무 노랗고 말라 보여서 세기 9→5.5
const KIND = { lamp: ['#ffe2b4', 34, 20, 1], shop: ['#ffcf94', 5.5, 11, 2.0], konbini: ['#eef5ff', 2.4, 8, 1], booth: ['#e6f0ff', 3.5, 5, 1], globe: ['#ffd9a8', 7, 9, 1], vend: ['#eef3ff', 2.6, 6, 1], lantern: ['#ff5a2a', 1.3, 3.2, 1], bohan: ['#e8efff', 80, 18, 1.5] }; // bohan: 생활도로의 방범등(2026-12-11) // vend: 자판기 진열창(2026-12-11) // globe: 상점가 가로등(2026-12-11) // booth: 공중전화(2026-12-11) // 색, 세기, 영향 반경(m), 높이 배율
// 「초저녁 2」 가게마다 다른 안쪽 빛. 열쇠(aux 1~2)의 소수 자리를 64단계 정수 i로 바꿔 색·밝기를 고른다. main.js 셰이더도 같은 식을 쓴다.
// 「초저녁 3」 가게는 전부 따뜻한 색(차가운 흰빛은 편의점만): 짙은 호박색 → 따뜻한 크림색
export const SHOP_PAL = ['#ff9c45', '#ffb668', '#ffc888', '#ffd6a2', '#ffbf7a', '#ffe0b8'];
export function shopLook(key) { const i = Math.floor((key - 1) * 64); return { i, pal: i % 6, bright: 0.65 + 0.7 * ((i * 0.618034) % 1) }; }
/** 불빛 목록 → 바닥에 빛을 뿌릴 점들 [x, y, 높이, r, g, b, 반경, 시간표 번호] */
export function lightPoints(lights) {
  const c = new THREE.Color();
  const pts = [];
  for (const L of lights) {
    let [hex, I, R, hk] = KIND[L.kind];
    if (L.col) { hex = L.col; I *= L.k || 1; if (L.R) R = L.R; if (L.hk) hk = L.hk; } // 새 도시: 나트륨등·수은등·형광등(props/lod90.js)
    if (L.kind === 'shop') { const k = shopLook(L.key); hex = SHOP_PAL[k.pal]; I *= k.bright; }
    c.set(hex);
    const len = Math.hypot(L.b[0] - L.a[0], L.b[1] - L.a[1]), n = Math.max(1, Math.round(len / 0.8));
    for (let i = 0; i < n; i++) { const t = n === 1 ? 0.5 : i / (n - 1); pts.push([L.a[0] + (L.b[0] - L.a[0]) * t, L.a[1] + (L.b[1] - L.a[1]) * t, L.h * hk, c.r * I / n * (L.kind === 'lamp' || L.kind === 'globe' || L.kind === 'bohan' ? 1 : len), c.g * I / n * (L.kind === 'lamp' || L.kind === 'globe' || L.kind === 'bohan' ? 1 : len), c.b * I / n * (L.kind === 'lamp' || L.kind === 'globe' || L.kind === 'bohan' ? 1 : len), R, L.hr || 0, L.col && (L.kind === 'lamp' || L.kind === 'bohan') ? 1 : 0]); } // 끝: 가게의 시간표 번호(life.js)
  }
  return pts;
}
export { accLight } from './acclight.js'; // 일꾼(city/worker.js)도 쓴다
