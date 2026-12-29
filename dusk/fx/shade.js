// 「그늘의 빛」(2026-12-28, claude.ai의 Claude. 예오스가 하라고 한 날: 12-28 15:51). 시험장의 식(prototype/lab/alley/city.js)을 도시로 옮겼다.
// 왜: 사진 속 그늘은 자리마다 다르다. 벽 위는 맞은편 벽에 든 볕이 튕겨 와 밝고 따뜻하고, 바닥은 머리 위 푸른 하늘만 받아 어둡고 푸르다. 좁은 골목은 넓은 길보다 어둡다.
//   전에는 하늘빛이 어디서나 고른 빛 하나(main.js HemisphereLight)였다. 근거와 시험: 조사/2026-12-27_사진과_도시의_차이.md 3·7·8-2절.
// 하는 일
//   ① 높이 그림: 그림자를 드리우는 것(SHADOW_LAYER)을 위에서 한 번, 밑에서 한 번, 바닥도 위에서 한 번, 밑에서 한 번 깊이로 그린다. 둘레 128m, 한 칸 12.5cm.
//      칸마다 [꼭대기, 덮개 밑(바닥에서 1.6m 넘게 떠 있는 것만: 처마·발코니·고가), 해가 들기 시작하는 높이, 바닥]
//   ② 빛 격자: 1m 칸 128×128 × 바닥에서 잰 높이 여덟 단 × 여섯 방향. 점마다 둘레 96방향을 훑어 그림 한 장(1024×768)에 적는다.
//      받는 빛 = 보이는 하늘 + 맞은편 벽에 든 볕이 튕긴 빛 + 그늘진 벽이 되비치는 빛 + 바닥이 되비치는 빛. 둘레가 트인 자리에서는 고른 하늘빛과 똑같다
//   ③ 재질은 격자를 읽기만 한다: Lambert는 shadowPatch(fx/shadow.js)가 끼우고, 바닥(floor.js)·나무(props/trees2.js)·간판(signlight.js)·행인(people/walkers.js)은 저마다 읽는다
// 굽기는 여러 프레임에 나눈다(높이 다섯 → 해 하나 → 격자 스물넷 → 바꿔 끼우기). 다 구울 때까지는 앞의 그림을 쓴다. 하늘이 밝아지고 어두워지는 것은 그 사이에도 바로 따라간다(uniform zK).
// 숫자(둘레·칸·단의 높이·벽이 되비치는 몫 0.42·다시 굽는 간격)는 Claude가 정했다.
import THREE from '../../src/three.js';

const S = 128, N = 1024, OFF = 60, FAR = 260, G = 128, LV = [0.05, 0.6, 1.5, 3, 5.5, 9, 14, 22], TILES = LV.length * 6, EN = 512, REACH = 1.7; // EN·REACH: 창에 비치는 벽의 그림(zE) 한 변의 칸 수, 벽의 선에서 닿는 거리
export const SHADE = { on: false, layer: 20 }; // on: 재질을 만들기 전에 정한다(셰이더 글이 달라진다). layer: 바닥만 그리는 층
const v3 = () => ({ value: new THREE.Vector3() }), v4 = () => ({ value: new THREE.Vector4() });
const zL = v3(), zSun = v3();
/** 재질이 읽는 값: 높이 그림, 격자, 높이 그림의 자리(왼쪽 위 x·z, 1/변, 바닥 높이), 가장자리(가운데 x·z, 옅어지기 시작·끝), 켜짐, 굽고 나서 하늘이 바뀐 몫, 해의 방향과 볕(유리에 비치는 맞은편 벽만 쓴다) */
export const SHADE_U = { zH: { value: null }, zG: { value: null }, zE: { value: null }, zR: v4(), zC: v4(), zOn: { value: 0 }, zK: { value: new THREE.Vector3(1, 1, 1) }, zL, zSun };
/** 굽는 셰이더의 값 */
const U = { zH: { value: null }, zG: { value: null }, zR: v4(), zC: v4(), zOn: { value: 1 }, zK: { value: new THREE.Vector3(1, 1, 1) }, zL, zSun, zSky: v3(), zZ: v3(), zM: v3(), zHo: v3(), zB: { value: 1 }, zAl: { value: 0.42 } };

/** 높이 그림을 훑어 한 점이 받는 빛을 셈하는 글(격자를 구울 때만 쓴다) */
const MARCH = /* glsl */`
uniform highp sampler2D zH; uniform vec4 zR; uniform vec3 zL, zSun, zSky, zZ, zM, zHo; uniform float zB, zAl;
vec4 zhf(vec2 p) { return textureLod(zH, (p - zR.xy) * zR.z, 0.0); }
vec3 zsky(vec3 w) { float t = max(w.y, 0.0), s = max(dot(w, zL), 0.0); vec3 c = mix(zHo, zM, smoothstep(0.0, 0.3, t)); c = mix(c, zZ, smoothstep(0.25, 0.95, t)); return c * (1.0 + 1.3 * pow(s, 8.0)); }
/** 한 방향으로 본 띠(올려다본 각 a~b)가 주는 몫. nh·ny: 법선의 가로(그 방향)·세로 성분 */
float zF(float nh, float ny, float a, float b) { if (b <= a) return 0.0; float sa = sin(a), sb = sin(b); return nh * (0.5 * (b - a) + 0.25 * (sin(2.0 * b) - sin(2.0 * a))) + ny * 0.5 * (sb * sb - sa * sa); }
/** x 가장 높이 가리는 벽의 기울기, y 그 벽까지, z 그 벽에 볕이 들기 시작하는 기울기. ov: 머리 위 덮개의 앞·뒤 기울기 */
vec3 zmarch(vec2 o, vec2 d, float y, out vec2 ov) {
  vec3 r = vec3(-1e3, 1.0, -1e3); ov = vec2(1e3, -1e3); float t = 0.14, tp = 0.03; vec4 p = zhf(o); // p: 앞 걸음의 칸
  for (int i = 0; i < 18; i++) {
    vec4 h = zhf(o + d * t); bool c = h.g > 0.01, cp = p.g > 0.01;
    if (c != cp && (c ? h.g : p.g) > y + 0.02) { float a = tp, b = t; for (int j = 0; j < 4; j++) { float m = 0.5 * (a + b); if ((zhf(o + d * m).g > 0.01) == cp) a = m; else b = m; } if (c) ov.y = max(ov.y, (h.r - y) / b); else ov.x = min(ov.x, (p.g - y) / a); } // 덮개의 앞 끝과 뒤 끝을 좁힌다
    if (c) { if (h.g > y + 0.02) { ov.x = min(ov.x, (h.g - y) / t); ov.y = max(ov.y, (h.r - y) / t); } }
    else if ((h.r - y) / t > r.x) { float a = tp, b = t; if (h.r > y + 0.3) for (int j = 0; j < 4; j++) { float m = 0.5 * (a + b); vec4 w = zhf(o + d * m); if (w.g < 0.01 && w.r > h.r - 0.4) b = m; else a = m; } r = vec3((h.r - y) / b, b, (zhf(o + d * max(b - 0.25, 0.02)).b - y) / b); } // 볕이 드는 높이는 벽 바로 앞 칸의 것이다. 벽 속 칸은 제 지붕에 가려 꼭대기까지 그늘로 적혀 있어서, 맞은편 벽에 든 볕이 거의 안 튕겨 왔다(2026-12-29)
    p = h; tp = t; t *= 1.5;
  }
  return r;
}
/** 높이 y에서 맞은편 벽(거리 W, 꼭대기 T, 볕이 드는 높이 Q)을 보는 벽이 받는 빛: 그 위로 보이는 하늘 + 맞은편의 볕 띠 */
vec3 zwall(float y, float W, float T, float Q, float lit) { float a = sin(atan((T - y) / W)), b = sin(atan((min(T, Q) - y) / W)); return zSky * 0.5 * (1.0 - max(a, 0.0)) + zSun * lit * zAl * 0.5 * max(a - max(b, 0.0), 0.0) + zSky * 0.05; }
vec3 zambient(vec3 P0, vec3 N) {
  const int DIR = 96; vec3 P = vec3(P0.x, P0.y - zR.w, P0.z), E = vec3(0.0); vec2 o = P.xz; float q = 6.2831853 / float(DIR);
  for (int i = 0; i < 5; i++) { vec4 h = zhf(o); if (h.g < 0.01 && h.r > P.y + 0.05) o += N.xz * 0.1; } o += N.xz * 0.04;
  for (int k = 0; k < DIR / 2; k++) { // 마주 보는 두 방향을 같이 훑는다: 한쪽 벽이 받는 빛을 알려면 맞은편 벽의 높이가 있어야 한다
    float ph = (float(k) + 0.5) * q; vec2 d = vec2(cos(ph), sin(ph)), va, vb; vec3 A = zmarch(o, d, P.y, va), B = zmarch(o, -d, P.y, vb);
    for (int m = 0; m < 2; m++) {
      vec2 e = m == 0 ? d : -d, V = m == 0 ? va : vb; vec3 a = m == 0 ? A : B, b = m == 0 ? B : A; float nh = dot(N.xz, e), ny = N.y, lo = -1.5707, hi = 1.5707;
      if (ny > 0.001) lo = -atan(nh / ny); else if (ny < -0.001) hi = atan(nh / -ny); else if (nh <= 0.0) continue; if (hi <= -1.5 || lo >= 1.55) continue;
      float ah = atan(a.x), as = min(ah, atan(a.z)), au = atan(V.x), c, a0 = max(max(ah, lo), 0.0), a1 = min(au, hi), a2 = max(a0, atan(V.y));
      if (a1 > a0) { c = 0.5 * (a0 + a1); E += q * zsky(vec3(e.x * cos(c), sin(c), e.y * cos(c))) * zF(nh, ny, a0, a1); }
      if (V.y > -1e2 && hi > a2) { c = 0.5 * (a2 + hi); E += q * zsky(vec3(e.x * cos(c), sin(c), e.y * cos(c))) * zF(nh, ny, a2, hi); }
      float W = a.y + b.y, wn = max(-dot(e, zL.xz), 0.0), wb = max(dot(e, zL.xz), 0.0), T = P.y + b.x * b.y, Q = P.y + b.z * b.y; vec3 al = zAl * vec3(1.05, 1.0, 0.92) / 3.14159265;
      if (ah > 0.0) { float s0 = max(as, 0.0), y1 = P.y + tan(0.5 * (s0 + ah)) * a.y, y2 = P.y + tan(0.5 * s0) * a.y; E += q * al * (zB * zwall(y1, W, T, Q, wb) + zSun * wn) * zF(nh, ny, max(s0, lo), min(ah, hi)); E += q * al * zB * zwall(y2, W, T, Q, wb) * zF(nh, ny, max(0.0, lo), min(s0, hi)); }
      vec4 g = zhf(o + e * 1.3); float gl = zL.y > 0.02 && g.b < g.r + 0.15 ? 1.0 : 0.0; E += q * 0.15 / 3.14159265 * (zSky * 0.5 + zSun * max(zL.y, 0.0) * gl) * zF(nh, ny, lo, min(0.0, hi));
      if (V.x < 1e2) E += q * 0.3 / 3.14159265 * zSky * 0.25 * zF(nh, ny, max(a1, max(lo, 0.0)), min(max(a2, a1), hi)); // 덮개의 밑면
    }
  }
  return max(E, vec3(0.0));
}`;
const LVS = `const float zLv[8] = float[8](${LV.map(v => v.toFixed(3)).join(', ')});`;
/** 재질에 넣는 글: 격자에서 읽기만 한다. zshade(자리, 방향) = 받는 빛(HemisphereLight의 irradiance와 같은 단위. 색에 곱할 때는 π로 나눈다), zmix(자리) = 격자를 쓰는 몫 */
export const SHADE_GLSL = /* glsl */`
uniform highp sampler2D zH, zG; uniform vec4 zR, zC; uniform float zOn; uniform vec3 zK; ${LVS}
vec3 zcell(vec2 uv, int l, int f) { vec2 c = clamp(uv * ${G}.0, 0.5, ${G}.0 - 0.5); return textureLod(zG, (vec2(float(l), float(f)) * ${G}.0 + c) / vec2(${G * 8}.0, ${G * 6}.0), 0.0).rgb; }
vec4 zcol(vec2 p) { return textureLod(zH, (p - zR.xy) * zR.z, 0.0); }
float zgnd(vec2 p) { return zcol(p).a; }
vec3 zshade(vec3 P, vec3 N) {
  vec2 q = P.xz + N.xz * 0.35; vec4 cl = zcol(q); float y = P.y - zR.w, gr = cl.a;
  bool dk = false; // 고가 위의 바닥(승강장)인가
  if (N.y > 0.5 && y - gr > 0.0) {
    if (cl.g < 0.01 && cl.r > y + 0.3) for (int k = 0; k < 8; k++) { float a = float(k) * 0.7854; vec4 c2 = zcol(P.xz + vec2(cos(a), sin(a)) * 1.1); if (c2.g > 0.01 && c2.g < y) { cl = c2; gr = c2.a; break; } } // 지붕 밑의 승강장: 바로 밑에 고가 기둥이 선 칸은 땅에서 지붕까지 통째로 찬 것으로 적혀 있다. 옆 칸으로 읽는다(2026-12-29: 8m마다 까만 네모가 졌다)
    dk = cl.g > 0.01 && y > cl.g - 0.1;
  }
  if (N.y > 0.5) { if (y - gr < 0.6) gr = y; } // 바닥·턱·계단: 높이 그림의 칸(12.5cm)이 턱 너머로 삐져나온 자리에서 칸 모양의 얼룩이 지지 않게, 어느 칸에 들었든 맨 아래 단을 읽는다(2026-12-28: 담 밑 측구에 세모 얼룩이 줄지어 보였다)
  else if (gr > y + 0.12) for (int k = 0; k < 8; k++) { float a = float(k) * 0.7854; vec2 o = P.xz + vec2(cos(a), sin(a)) * 0.9; vec4 c2 = zcol(o); if (c2.a < y + 0.12) { q = o; cl = c2; gr = c2.a; break; } }
  vec2 uv = (q - zR.xy) * zR.z; float h = clamp(y - gr + N.y * 0.05, zLv[0], zLv[7]); int i = 0; for (int k = 0; k < 7; k++) if (h >= zLv[k]) i = k; int j = min(i + 1, 7);
  float t = clamp((h - zLv[i]) / max(zLv[j] - zLv[i], 1e-3), 0.0, 1.0); vec3 n = N * N, E = vec3(0.0);
  if (cl.g > 0.01) { float u = cl.g - gr; if (y > cl.g - 0.1) { if (dk || zLv[i] < u) t = 1.0; /* 상판 위의 바닥이면 밑 단은 늘 상판 속이나 그 밑이다 */ } else if (zLv[j] > u) t = 0.0; } // 덮개를 사이에 둔 두 단을 섞지 않는다: 위에서는 위 단만, 밑에서는 밑 단만
  if (n.x > 0.01) { int f = N.x > 0.0 ? 0 : 1; E += n.x * mix(zcell(uv, i, f), zcell(uv, j, f), t); } if (n.y > 0.01) { int f = N.y > 0.0 ? 2 : 3; E += n.y * mix(zcell(uv, i, f), zcell(uv, j, f), t); } if (n.z > 0.01) { int f = N.z > 0.0 ? 4 : 5; E += n.z * mix(zcell(uv, i, f), zcell(uv, j, f), t); }
  return E * zK;
}
/** 격자 가장자리에서는 고른 하늘빛으로 서서히 돌아간다 */
float zmix(vec3 P) { return zOn <= 0.0 ? 0.0 : zOn * (1.0 - smoothstep(zC.z, zC.w, max(abs(P.x - zC.x), abs(P.z - zC.y)))); }
`;
/** 유리에 비치는 맞은편(citymats.js skyCol): 되비친 방향으로 높이 그림을 훑어 건물에 닿으면 그 벽, 땅에 닿으면 길을 준다. 안 닿으면 o(하늘과 먼 건물의 윤곽) 그대로.
 *  왜: 전에는 골목의 창에도 트인 지평선의 하늘이 비쳐서, 그늘진 벽보다 창이 훨씬 밝았다.
 *  건물의 벽은 높이 그림(12.5cm 칸)이 아니라 건물 둘레의 변에서 곧은 선·꼭대기·벽 색을 읽는다(wallMesh → zE. 2026-12-28: 칸에서 읽으니 비스듬한 벽이 계단으로 비치고, 칸이 벽 속에 걸린 데마다 검은 세로줄이 졌다).
 *  비친 벽의 창은 층(꼭대기 높이를 3.1m쯤으로 나눈 것)과 칸(2.4~3.8m)에 맞춘 무늬다. 진짜 창의 자리는 아니다(Claude가 정했다) */
export const SHADE_GLASS = /* glsl */`
uniform vec3 zL, zSun; uniform highp sampler2D zE;
vec2 zuv(vec2 p) { return (p - zR.xy) * zR.z; }
/** p의 둘레 ${REACH}m 안에 있는 가장 가까운 벽: x 밖을 보는 방향의 각, y 칸 가운데(c)에서 벽까지(밖이 +), z 꼭대기, w 색(없으면 0) */
vec4 zedge(vec2 p, out vec2 c) { vec2 u = floor(zuv(p) * ${EN}.0); c = (u + 0.5) / ${EN}.0 / zR.z + zR.xy; return texelFetch(zE, clamp(ivec2(u), ivec2(0), ivec2(${EN - 1})), 0); }
/** q에서 (방향 d, 기울기 m)으로 간 첫 벽이나 땅까지의 거리(없으면 -1). h 그 칸, n 벽이 보는 방향(건물의 벽이 아니면 0), k 벽의 꼭대기와 색 */
float zray(vec2 q, float y, vec2 d, float m, out vec4 h, out vec2 n, out vec2 k) {
  float t = 0.8, tp = 0.2; n = vec2(0.0); k = vec2(0.0);
  for (int i = 0; i < 15; i++) {
    h = textureLod(zH, zuv(q + d * t), 0.0); bool on = h.r > y + m * t; // on: 이 자리에서 이미 지붕 밑이다. 아니어도 올라가는 빛은 앞벽에 막혔을 수 있다
    if (h.g < 0.01 && (on || m > 0.0 && h.r + 1.0 > y + m * tp)) {
      float a = tp, b = t; for (int j = 0; j < 6; j++) { float c = 0.5 * (a + b); if (textureLod(zH, zuv(q + d * c), 0.0).r > (on ? y + m * c : h.r - 0.6)) b = c; else a = c; }
      vec2 x; vec4 e = zedge(q + d * (b - 0.2), x); if (e.w < 0.5) e = zedge(q + d * (b + 0.02), x); vec2 o = vec2(cos(e.x), sin(e.x)); float f = dot(d, o);
      if (e.w > 0.5 && f < -0.03) { float c = max(-(e.y + dot(q - x, o)) / f, 0.05); if (y + m * c < e.z) { n = o; k = e.zw; return c; } if (on) return b; }
      else if (on || y + m * b < h.r) return b;
    }
    tp = t; t *= 1.32;
  }
  return -1.0;
}
vec3 zglass(vec3 P, vec3 r, vec3 o) {
  vec3 V = P - cameraPosition, N = normalize(vWN); if (dot(N, V) > 0.0) N = -N; vec3 T = vec3(-N.z, 0.0, N.x); float u = dot(P, T), v = P.y;
  r += T * 0.0025 * sin(u * 6.1 + v * 2.7 + 2.0 * sin(v * 3.3)); r.y += 0.0025 * sin(v * 5.3 - u * 2.9 + 2.0 * sin(u * 4.1)); // 유리판의 휨: 비친 곧은 선이 조금 일렁인다
  float l = max(length(r.xz), 1e-3), m = r.y / l; vec2 d = r.xz / l, q = P.xz + N.xz * 0.3, n, k; vec4 h; float c = zray(q, P.y - zR.w, d, m, h, n, k); if (c < 0.0) return o;
  vec3 H = vec3(q.x + d.x * c, P.y + m * c, q.y + d.y * c); float up = zL.y > 0.02 ? 1.0 : 0.0;
  if (n == vec2(0.0)) { // 땅, 지붕, 차, 담, 나무
    bool gnd = h.r < h.a + 0.15; float s = gnd ? h.r + 0.15 : H.y - zR.w + 0.1; vec2 g = H.xz - d * 0.4;
    return (gnd ? 0.13 : 0.2) / 3.14159265 * (zshade(vec3(g.x, gnd ? h.a + zR.w : H.y, g.y), gnd ? vec3(0.0, 1.0, 0.0) : normalize(vec3(-d.x, 0.8, -d.y))) + zSun * max(zL.y, 0.0) * up * step(textureLod(zH, zuv(g), 0.0).b, s));
  }
  vec3 al = vec3(mod(floor(k.y / 65536.0), 256.0), mod(floor(k.y / 256.0), 256.0), mod(k.y, 256.0)) / 255.0, w3 = vec3(n.x, 0.0, n.y); al *= al;
  vec4 f1 = textureLod(zH, zuv(H.xz + n * 0.3), 0.0); float hy = H.y - zR.w, g = min(f1.b, textureLod(zH, zuv(H.xz + n * 1.6), 0.0).b), px = (length(V) + c) * 0.0012, tall = max(k.x - f1.a, 3.0), fh = tall / max(1.0, floor(tall / 3.1 + 0.5)), b = 2.4 + 1.4 * fract(k.y * 0.00137), s = dot(H.xz, vec2(-n.y, n.x)) / b;
  float a = abs(fract(s) - 0.5) * b, e = (hy - f1.a) / fh, z = abs(fract(e) - 0.55) * fh, aw = 0.04 + px, win = (1.0 - smoothstep(b * 0.29 - aw, b * 0.29 + aw, a)) * (1.0 - smoothstep(0.62 - aw, 0.62 + aw, z)) * step(0.0, e) * (1.0 - smoothstep(0.2, 0.5, px)); // 비친 벽의 창
  al = mix(al, vec3(0.05, 0.055, 0.06), win * 0.8);
  return al / 3.14159265 * (zshade(H, w3) + zSun * max(dot(w3, zL), 0.0) * up * smoothstep(-0.2, 0.2, hy - g));
}
`;
/** Lambert 재질에 끼운다. pos: 세계 좌표를 담은 varying(fx/shadow.js의 vShW) */
export function shadePatch(sh, pos) {
  if (!SHADE.on) return; Object.assign(sh.uniforms, SHADE_U);
  sh.fragmentShader = sh.fragmentShader.replace(`varying vec3 ${pos};`, `varying vec3 ${pos};\n${SHADE_GLSL}`)
    .replace('#include <lights_fragment_end>', `{ float zq = zmix(${pos}); if (zq > 0.0) irradiance = mix(irradiance, zshade(${pos}, inverseTransformDirection(normal, viewMatrix)), zq); }\n#include <lights_fragment_end>`);
}
export const shadeKey = () => (SHADE.on ? 'z1' : '');

const VS = 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', _d = new THREE.Vector3(), _col = new THREE.Color();
const sst = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

const fillMat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
/** 건물의 속 채우기(2026-12-28). 건물은 벽과 지붕만 있고 바닥이 없어서, 밑에서 본 깊이에 지붕의 안쪽이 찍혔다. 그러면 건물이 통째로 「기둥 없는 지붕」이 되고 벽은 한 칸(12.5cm)짜리 선이 되어,
 *  훑는 걸음이 벽을 건너뛸 때마다 하늘빛이 건물을 뚫고 샜다(벽에 세로 띠가 지고 골목이 덜 어두웠다). 밑에서 볼 때만 보이는 판을 땅 밑 20m에 깔아 속이 찬 덩어리로 만든다. T: 세모들의 자리(city/district.js fillOf), o: 구획의 원점 */
export function fillMesh(T, o) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(T, 3)); const m = new THREE.Mesh(g, fillMat); m.position.set(o[0], 0, o[1]); m.layers.set(SHADE.layer + 1); m.name = 'fill'; return m; }

/** 창에 비치는 벽의 선들(2026-12-28). E: 변마다 [x0, z0, x1, z1, 꼭대기, 색 셋](city/district.js wallsOf), o: 구획의 원점. 변마다 양쪽으로 REACH만큼 뻗은 천막 꼴의 판을 깔아서, 칸마다 가장 가까운 벽이 남게 한다(깊이 = 선까지의 거리) */
let wallMat = null; const BASE = { value: 0 };
export function wallMesh(E, o) {
  wallMat ||= new THREE.ShaderMaterial({ uniforms: { zR: SHADE_U.zR, base: BASE }, side: THREE.DoubleSide, vertexShader: `attribute vec4 e, h; varying float s; flat varying vec2 a; flat varying vec3 c; uniform vec4 zR; uniform float base;
void main() { vec2 O = modelMatrix[3].xz, p = e.xy + O, q = e.zw + O, t = normalize(q - p), n = vec2(-t.y, t.x), w = mix(p - t * 0.03, q + t * 0.03, position.x) + n * position.y * ${REACH.toFixed(2)}; s = position.y * ${REACH.toFixed(2)}; a = vec2(atan(n.y, n.x), h.x - base); c = h.yzw; gl_Position = vec4((w - zR.xy) * zR.z * 2.0 - 1.0, abs(position.y) * 1.8 - 0.9, 1.0); }`,
    fragmentShader: `varying float s; flat varying vec2 a; flat varying vec3 c; void main() { vec3 k = floor(sqrt(clamp(c, 0.0, 1.0)) * 255.0 + 0.5); gl_FragColor = vec4(a.x, s, a.y, max(1.0, k.r * 65536.0 + k.g * 256.0 + k.b)); }` });
  const g = new THREE.InstancedBufferGeometry(), b = new THREE.InstancedInterleavedBuffer(E, 8); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0]), 3)); g.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4, 4, 3, 5]); g.setAttribute('e', new THREE.InterleavedBufferAttribute(b, 4, 0)); g.setAttribute('h', new THREE.InterleavedBufferAttribute(b, 4, 4)); g.instanceCount = E.length / 8;
  const m = new THREE.Mesh(g, wallMat); m.position.set(o[0], 0, o[1]); m.frustumCulled = false; m.layers.set(SHADE.layer + 2); m.name = 'wallE'; return m;
}

/** 도시에서 하나. main.js가 프레임마다 update()를 부른다 */
export class Shade {
  /** floor: 바닥 묶음(three 물체. 그 아래의 메시들을 땅으로 본다), shadowLayer: 그림자를 드리우는 층 */
  constructor(renderer, scene, floor, shadowLayer) {
    this.r = renderer; this.scene = scene; this.floor = floor; this.sl = shadowLayer; this.job = null; this.last = null; this.kept = null; this.cur = 0; this.people = null; this.stat = { 굽기: 0, 가장긴걸음ms: 0 };
    const depth = () => new THREE.WebGLRenderTarget(N, N, { format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: new THREE.DepthTexture(N, N, THREE.UnsignedIntType), generateMipmaps: false });
    const flt = (w, h, type, f) => new THREE.WebGLRenderTarget(w, h, { type, depthBuffer: false, minFilter: f, magFilter: f, generateMipmaps: false });
    const near = THREE.NearestFilter, rt = (this.rt = { top: depth(), bot: depth(), gnd: depth(), low: depth(), h0: flt(N, N, THREE.FloatType, near), ppl: flt(G, G, THREE.FloatType, near), e: new THREE.WebGLRenderTarget(EN, EN, { type: THREE.FloatType, minFilter: near, magFilter: near, generateMipmaps: false }) }); SHADE_U.zE.value = rt.e.texture; this.ecam = new THREE.Camera(); this.ecam.layers.set(SHADE.layer + 2);
    this.set = [0, 1].map(() => ({ h: flt(N, N, THREE.FloatType, near), g: flt(G * 8, G * 6, THREE.HalfFloatType, THREE.LinearFilter) }));
    const o = () => new THREE.OrthographicCamera(-S / 2, S / 2, S / 2, -S / 2, 1, FAR); this.down = o(); this.up = o(); this.qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.depthMat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
    const sm = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader, depthTest: false, depthWrite: false });
    // 위에서 본 그림은 위아래가, 밑에서 본 그림은 좌우도 뒤집혀 있다
    this.join = sm({ a: { value: rt.top.depthTexture }, b: { value: rt.bot.depthTexture }, g: { value: rt.gnd.depthTexture }, w: { value: rt.low.depthTexture }, yT: { value: 0 }, yB: { value: 0 }, base: { value: 0 } }, `uniform highp sampler2D a, b, g, w; uniform float yT, yB, base; varying vec2 v;
void main() { float da = texture2D(a, vec2(v.x, 1.0 - v.y)).r, dg = texture2D(g, vec2(v.x, 1.0 - v.y)).r, db = texture2D(b, 1.0 - v).r, top = yT - (1.0 + da * ${FAR - 1}.0), gr = dg > 0.9999 ? base : yT - (1.0 + dg * ${FAR - 1}.0), bot = yB + (1.0 + db * ${FAR - 1}.0), dw = texture2D(w, 1.0 - v).r, lw = yB + (1.0 + dw * ${FAR - 1}.0); if (dw < 0.9999 && db < 0.9999 && gr - lw > 3.0 && bot > lw + 1.6 && bot < gr + 0.3) gr = lw; /* 고가의 상판: 그 밑이 비어 있으면 밑의 땅이 바닥이다 */ bool has = da < 0.9999 && top > gr + 0.12, over = has && db < 0.9999 && bot > gr + 1.6; gl_FragColor = vec4((has ? top : gr) - base, over ? bot - base : 0.0, gr - base, 1.0); }`);
    this.sunM = sm({ h: { value: rt.h0.texture }, L: U.zL }, `uniform highp sampler2D h; uniform vec3 L; varying vec2 v;
void main() { vec4 c = texture2D(h, v); float l = max(length(L.xz), 1e-4), m = L.y / l, s = -100.0, t = 0.2; vec2 d = L.xz / l; if (L.y > 0.02) for (int i = 0; i < 260; i++) { vec2 q = v + d * t / ${S}.0; if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) break; s = max(s, texture2D(h, q).r - m * t); t += t < 24.0 ? 0.125 : 0.3; } gl_FragColor = vec4(c.rg, L.y > 0.02 ? s : 1000.0, c.b); }`);
    this.gridM = sm(U, `varying vec2 v; ${MARCH} ${LVS}
bool open(vec2 o, int l, out vec4 h) { h = zhf(o); return !(h.g < 0.01 && h.r > h.a + zLv[l] + 0.05); }
void main() { vec2 px = v * vec2(${G * 8}.0, ${G * 6}.0), tl = floor(px / ${G}.0), c = px - tl * ${G}.0; int l = int(tl.x + 0.5), f = int(tl.y + 0.5); vec3 N = f == 0 ? vec3(1, 0, 0) : f == 1 ? vec3(-1, 0, 0) : f == 2 ? vec3(0, 1, 0) : f == 3 ? vec3(0, -1, 0) : f == 4 ? vec3(0, 0, 1) : vec3(0, 0, -1);
  vec2 p = zR.xy + c / ${G}.0 / zR.z, o = p; vec4 h; bool ok = open(o, l, h); // 벽 속에 든 칸은 그 면이 보는 쪽으로 밀어 바깥의 값으로 채운다(안 그러면 벽 가까이가 까맣게 번진다)
  if (!ok) { if (f < 2 || f > 3) { for (int i = 1; i <= 7; i++) { o = p + N.xz * 0.25 * float(i); if (open(o, l, h)) { ok = true; break; } } } else for (int i = 0; i < 16; i++) { float a = float(i) * 0.7854; o = p + vec2(cos(a), sin(a)) * (i < 8 ? 0.5 : 1.0); if (open(o, l, h)) { ok = true; break; } } }
  gl_FragColor = vec4(ok ? zambient(vec3(o.x, h.a + zLv[l] + zR.w, o.y), N) : zSky * 0.25, 1.0); }`);
    // 행인: 가슴 높이(1.5m)에서 네 옆면이 받는 빛과 볕이 드는 몫을, 트인 데서 볕을 받는 사람과 견준 배수
    this.pplM = sm(U, `varying vec2 v; ${SHADE_GLSL} uniform vec3 zL, zSun, zSky;
float zsun(vec3 P) { float s = textureLod(zH, (P.xz - zR.xy) * zR.z, 0.0).b; return s > 900.0 ? 1.0 : smoothstep(-0.3, 0.3, P.y - zR.w - s); }
void main() { const vec3 w = vec3(0.2126, 0.7152, 0.0722); vec2 p = zR.xy + v / zR.z; float e = 0.25 * dot(zcell(v, 2, 0) + zcell(v, 2, 1) + zcell(v, 2, 4) + zcell(v, 2, 5), w), up = step(0.02, zL.y), s = 0.0; for (int i = 0; i < 9; i++) { vec2 q = p + (vec2(float(i % 3), float(i / 3)) - 1.0) * 0.3; s += zsun(vec3(q.x, zgnd(q) + zR.w + 1.1, q.y)) / 9.0; }
  float k = dot(zSun, w) * up * 0.3; gl_FragColor = vec4((e + k * s) / max(dot(zSky, w) * 0.55 + k, 1e-4), s, 0.0, 1.0); }`);
  }
  /** 창에 비치는 벽의 그림. 높이 그림의 자리(SHADE_U.zR)가 바뀌는 그 프레임에 그린다 */
  walls(base) { const { r, scene } = this, bg = scene.background, fog = scene.fog, ov = scene.overrideMaterial; BASE.value = base; scene.background = null; scene.fog = null; scene.overrideMaterial = null; r.setClearColor(0, 0); r.setRenderTarget(this.rt.e); r.render(scene, this.ecam); scene.background = bg; scene.fog = fog; scene.overrideMaterial = ov; }
  full(m, to) { this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.quad, this.qc); }
  /** 지금 시각의 볕과 하늘. 하늘 세 색은 트인 데서 받는 빛이 고른 하늘빛(HemisphereLight)과 같아지게 맞춘다 */
  light(s) {
    const C = ['x', 'y', 'z'], E = [0, 0, 0], K = 60, M = 48; U.zL.value.copy(s.sunDir); U.zSun.value.set(s.dirC.r, s.dirC.g, s.dirC.b).multiplyScalar(s.wSun > 0 ? s.dirI : 0); U.zSky.value.set(s.hemiS.r, s.hemiS.g, s.hemiS.b).multiplyScalar(s.hemiI); for (const [k, c] of [['zZ', s.zen], ['zM', s.mid], ['zHo', s.hor]]) U[k].value.set(c.r, c.g, c.b);
    for (let i = 0; i < K; i++) for (let j = 0; j < M; j++) { const e = ((i + 0.5) / K) * Math.PI / 2, a = ((j + 0.5) / M) * 2 * Math.PI, y = Math.sin(e), sd = Math.max(0, Math.cos(e) * Math.cos(a) * U.zL.value.x + y * U.zL.value.y + Math.cos(e) * Math.sin(a) * U.zL.value.z), w = (1 + 1.3 * sd ** 8) * Math.cos(e) * y * (Math.PI / 2 / K) * ((2 * Math.PI) / M), p = sst(0, 0.3, y), q = sst(0.25, 0.95, y); C.forEach((c, n) => { const v = U.zHo.value[c] * (1 - p) + U.zM.value[c] * p; E[n] += (v * (1 - q) + U.zZ.value[c] * q) * w; }); }
    C.forEach((c, n) => { const k = U.zSky.value[c] / Math.max(1e-6, E[n]); for (const q of ['zZ', 'zM', 'zHo']) U[q].value[c] *= k; });
  }
  /** 다시 굽는 걸음들. move: 높이 그림부터(자리를 옮겼거나 구획이 늘었다), 아니면 빛만 */
  *steps(cam, s, ground, move) {
    const { r, scene, rt, down, up } = this, T = this.set[1 - this.cur];
    if (move || !this.kept) {
      cam.getWorldDirection(_d); _d.y = 0; if (_d.lengthSq() > 1e-6) _d.normalize(); const K = (this.kept = { y0: ground, base: ground - OFF, x0: Math.round(cam.position.x + _d.x * 28 - S / 2), z0: Math.round(cam.position.z + _d.z * 28 - S / 2), /* 1m에 맞춘다: 다시 구워도 칸이 같은 자리라 화면이 움찔하지 않는다 */ x: cam.position.x, z: cam.position.z, ok: false }), cx = K.x0 + S / 2, cz = K.z0 + S / 2;
      for (const [q, y] of [[down, K.y0 + 180], [up, K.y0 - 60]]) { q.position.set(cx, y, cz); q.up.set(0, 0, -1); q.lookAt(cx, K.y0, cz); q.updateMatrixWorld(); q.layers.set(this.sl); } up.layers.enable(SHADE.layer + 1); // 건물의 속(fillMesh)은 밑에서 볼 때만
      const shape = (c, t) => { const ov = scene.overrideMaterial, fog = scene.fog; scene.fog = null; scene.overrideMaterial = this.depthMat; r.setRenderTarget(t); r.render(scene, c); scene.overrideMaterial = ov; scene.fog = fog; };
      shape(down, rt.top); yield; shape(up, rt.bot); yield; this.floor.traverse(o => o.layers.enable(SHADE.layer)); down.layers.set(SHADE.layer); shape(down, rt.gnd); yield; up.layers.set(SHADE.layer); shape(up, rt.low); yield;
      const j = this.join.uniforms; j.yT.value = K.y0 + 180; j.yB.value = K.y0 - 60; j.base.value = K.base; this.full(this.join, rt.h0); K.ok = true; yield;
    }
    const K = this.kept; this.light(s); const L = U.zL.value.clone(), sky = U.zSky.value.clone(); this.full(this.sunM, T.h); yield;
    U.zH.value = T.h.texture; U.zR.value.set(K.x0, K.z0, 1 / S, K.base); U.zC.value.set(K.x0 + S / 2, K.z0 + S / 2, S / 2 - 12, S / 2 - 3); T.g.scissorTest = true;
    for (let k = 0; k < TILES; k++) { T.g.scissor.set((k % 8) * G, Math.floor(k / 8) * G, G, G); this.full(this.gridM, T.g); if (k & 1) yield; }
    T.g.scissorTest = false; U.zG.value = T.g.texture; this.full(this.pplM, rt.ppl); const P = new Float32Array(G * G * 4), at = { x0: K.x0, z0: K.z0, P: null }; r.readRenderTargetPixelsAsync(rt.ppl, 0, 0, G, G, P).then(() => { at.P = P; }, () => {}); yield;
    this.cur = 1 - this.cur; SHADE_U.zH.value = T.h.texture; SHADE_U.zG.value = T.g.texture; SHADE_U.zR.value.copy(U.zR.value); SHADE_U.zC.value.copy(U.zC.value); if (K.walls !== true) { K.walls = true; this.walls(K.base); } SHADE_U.zOn.value = 1; SHADE_U.zK.value.set(1, 1, 1); this.people = at; this.last = { x: K.x, z: K.z, L, sky, rev: this.jobRev, t: performance.now() }; this.stat.굽기++;
  }
  /** 프레임마다. cam: 카메라, s: 낮밤 값(day.s), ground: 발밑 높이, rev: 도시의 판 번호(구획이 늘고 줄면 바뀐다). all: 한꺼번에 끝낸다(찍을 때, 멀리 옮겼을 때) */
  update(cam, s, ground, rev, all = false) {
    const l = this.last, r = this.r, far = !this.kept || Math.hypot(cam.position.x - this.kept.x, cam.position.z - this.kept.z), now = performance.now();
    if (l) { const k = SHADE_U.zK.value, a = [s.hemiS.r, s.hemiS.g, s.hemiS.b].map(c => c * s.hemiI), b = l.sky; k.set(a[0] / Math.max(b.x, 1e-6), a[1] / Math.max(b.y, 1e-6), a[2] / Math.max(b.z, 1e-6)); }
    if (far === true || far > 70 || all) { this.job = null; if (far === true || far > 70) { this.kept = null; SHADE_U.zOn.value = 0; } } // 멀리 옮겼다: 하던 것을 버리고 처음부터
    if (!this.job) {
      const move = !this.kept || !this.kept.ok || far > 16 || (rev !== this.rev && now - (this.t || 0) > 1200), turn = l && s.sunDir.y > -0.05 && l.L.dot(s.sunDir) < Math.cos(0.02), sky = l && Math.abs(Math.log(Math.max(SHADE_U.zK.value.y, 1e-4))) > 0.5;
      if (!l || move || turn || sky || all) { if (move) { this.jobRev = this.rev = rev; this.t = now; } this.job = this.steps(cam, s, ground, move || all && far > 1); }
    }
    if (!this.job) return; const t = r.getRenderTarget(), ac = r.autoClear, al = r.getClearAlpha(); r.getClearColor(_col); r.autoClear = true;
    for (;;) { const t0 = performance.now(), q = this.job.next(); this.stat.가장긴걸음ms = Math.max(this.stat.가장긴걸음ms, performance.now() - t0); if (q.done) { this.job = null; break; } if (!all && l) break; if (!all && !l && performance.now() - now > 12) break; }
    r.autoClear = ac; r.setClearColor(_col, al); r.setRenderTarget(t);
  }
  /** 행인이 선 자리의 밝기 배수(three.js x, z) */
  at(x, z) { const p = this.people; if (!SHADE_U.zOn.value || !p || !p.P) return 1; const i = Math.floor(x - p.x0), j = Math.floor(z - p.z0); if (i < 0 || j < 0 || i >= G || j >= G) return 1; const e = Math.min(i, j, G - 1 - i, G - 1 - j), k = p.P[(j * G + i) * 4]; return e > 12 ? k : 1 + (k - 1) * sst(3, 12, e); }
}
/** 그늘이 깊어진 만큼 되돌리는 배수(해의 높이의 사인 → 배수): 낮 1.7, 해 질 녘 2.1, 밤 1. 도시의 다섯 자리에서 화면의 가운데 밝기가 전과 같아지는 값의 가운데쯤(낮 셋은 1.7에서 41→41, 33→32, 39→43. 초저녁 둘은 하늘빛만 1.75배일 때 22→19, 19→13이라 올렸다. 2026-12-28) */
/** 그 몫 가운데 노출로 밝히는 몫(0~1). 나머지는 하늘빛과 볕을 세게 한다(main.js skyLit). 낮에는 노출로: 하늘도 같이 밝아져 사진과 가까워진다. 해 질 녘에는 빛으로: 노출로 밝히니 흰 간판의 글씨가 날아가고 짙던 하늘이 옅어졌다(2026-12-28) */
export const shadeSplit = y => sst(-2, 10, (Math.asin(Math.max(-1, Math.min(1, y))) * 180) / Math.PI);
export const shadeGain = y => { const e = (Math.asin(Math.max(-1, Math.min(1, y))) * 180) / Math.PI; return 1 + 1.1 * sst(-12, -5, e) - 0.4 * sst(0, 12, e); };
