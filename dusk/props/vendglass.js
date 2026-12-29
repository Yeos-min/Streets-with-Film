// 「자판기 진열창」(2026-12-22, 예오스: 음료가 놓인 안쪽은 이미지 한 장이 아니라 인테리어 매핑으로 깊이를 낸다).
// 방식은 가게 안(dusk/buildings/rooms.js)과 같다: 유리 뒤에 상자가 있다고 치고 광선이 어느 면에 먼저 닿는지 셰이더가 계산한다. 창 하나에 삼각형을 더 쓰지 않는다.
// 앞에서부터: 광고 판(맨 앞 1cm) → 음료 줄(판, 투명) → 선반 → 뒤판(로고 인쇄, 음료 그늘) · 옆벽 · 천장 · 바닥
export const CASE_GLSL = String.raw`
uniform sampler2D tCans, tBack; uniform vec4 uWin, uAdR; uniform vec3 uShelf; uniform vec4 uSlot; uniform vec3 uCount; uniform float uDepth, uCard, uAdY, uPick[42], uLit, uEnv, uDark, uSeed; uniform vec3 uSkyA, uSkyB;
varying vec3 vLP; varying vec3 vLC;
// uSlot: 첫 칸 가운데 x, 칸 간격, 음료 칸의 실제 폭·높이(m). 음료 그림은 14×2칸이고 바닥에 맞춰 있다
vec4 vCan(vec2 p, int r, float lod, vec2 gx, vec2 gy){
  float n = r == 0 ? uCount.x : r == 1 ? uCount.y : uCount.z, s = (p.x - uSlot.x) / uSlot.y + 0.5, i = floor(s);
  if (i < 0.0 || i >= n) return vec4(0.0);
  float y0 = r == 0 ? uShelf.x : r == 1 ? uShelf.y : uShelf.z;
  vec2 q = vec2((s - i - 0.5) * uSlot.y / uSlot.z + 0.5, (p.y - y0) / uSlot.w);
  if (q.x <= 0.0 || q.x >= 1.0 || q.y <= 0.0 || q.y >= 1.0) return vec4(0.0);
  float id = uPick[r * 14 + int(i)], col = mod(id, 14.0), row = floor(id / 14.0);
  vec2 uv = vec2((col + clamp(q.x, 0.02, 0.98)) / 14.0, (1.0 - row + clamp(q.y, 0.006, 0.994)) / 2.0), k = vec2(1.0 / (uSlot.z * 14.0), 0.5 / uSlot.w);
  return lod > 0.0 ? textureLod(tCans, uv, lod) : textureGrad(tCans, uv, gx * k, gy * k);
}
// 형광등: 창 맨 위와 선반 밑의 앞쪽에 한 줄씩. 등에 가까운 곳은 하얗게 타고, 칸 아래와 양 끝은 어둡다
float vRowLight(vec2 p){
  float top = p.y > uShelf.x ? uWin.w : p.y > uShelf.y ? uShelf.x : p.y > uShelf.z ? uShelf.y : uShelf.z, d = max(top - p.y, 0.0);
  float w = uWin.y - uWin.x, e = min(p.x - uWin.x, uWin.y - p.x), ends = smoothstep(-0.06, 0.24 * w, e);
  return (0.30 + 1.25 * exp(-d / 0.062) + 0.34 * exp(-d / 0.20)) * mix(0.50, 1.0, ends);
}
float vH(float n){ return fract(sin(n * 127.1 + 11.7) * 43758.5453); }
// 유리에 비친 길 건너편: 8m 앞에 건물 벽이 서 있다고 치고 반사 광선이 닿는 곳을 구한다(걸으면 비친 것도 따라 움직인다). uEnv 0 밤 ~ 1 낮
vec3 vStreet(vec3 o, vec3 R){
  float rz = max(R.z, 0.12); vec2 q = o.xy + R.xy / rz * 8.0; float soft = 0.26 + 0.25 * (1.0 - R.z);
  float sx = q.x + uSeed, b = floor(sx / 6.5), h = 5.0 + 6.0 * vH(b), fx = fract(sx / 6.5) * 6.5; h = mix(h, 0.0, step(0.86, vH(b + 3.0)));
  vec3 sky = mix(uSkyB, uSkyA, smoothstep(2.0, 18.0, q.y));
  vec3 wall = mix(vec3(0.020, 0.024, 0.040), mix(vec3(0.42, 0.40, 0.37), vec3(0.62, 0.58, 0.52), vH(b + 9.0)), uEnv);
  vec2 c = vec2(fx / 1.62, (q.y - 0.7) / 2.8), id = floor(c), f = fract(c); float s2 = soft * 0.9;
  float win = smoothstep(0.20, 0.20 + s2, f.x) * smoothstep(0.84, 0.84 - s2, f.x) * smoothstep(0.24, 0.24 + s2, f.y) * smoothstep(0.80, 0.80 - s2, f.y) * step(0.0, q.y - 0.7);
  float on = step(0.66, vH(b * 17.0 + id.x * 3.1 + id.y * 7.7)); vec3 lamp = mix(vec3(0.62, 0.42, 0.23), vec3(0.42, 0.50, 0.60), step(0.8, vH(id.x + b * 5.0 + id.y)));
  wall = mix(wall, mix(lamp * on, wall * 0.35, uEnv), win);
  float shop = smoothstep(0.1, 0.9, q.y) * smoothstep(2.9, 2.1, q.y) * step(0.45, vH(b + 21.0)) * step(0.5, h); wall += shop * mix(vec3(0.60, 0.50, 0.36), vec3(0.05), uEnv);
  vec3 C = mix(wall, sky, smoothstep(h - soft * 2.0, h + soft * 2.0, q.y));
  vec3 road = mix(vec3(0.035, 0.038, 0.055), vec3(0.30, 0.30, 0.30), uEnv); return mix(road, C, smoothstep(-0.8, 0.5, q.y));
}
/** 유리 한 장: rgb 비친 빛, a 안쪽을 가리는 몫. 앞뒤 두 면이 비치므로 정면에서도 9% */
vec4 vendGlass(vec3 lp, vec3 V){
  float cv = clamp(-V.z, 0.0, 1.0), fr = 0.09 + 0.86 * pow(1.0 - cv, 4.0);
  vec3 R = normalize(vec3(V.x, V.y, -V.z)), e = vStreet(vec3(lp.xy, 0.0), R);
  float u = (lp.x - uWin.x) / (uWin.y - uWin.x), y = (lp.y - uWin.z) / (uWin.w - uWin.z);
  float smear = 0.5 + 0.5 * sin(lp.x * 21.0 + sin(lp.y * 5.0) * 1.7 + uSeed) * sin(lp.x * 7.3 - lp.y * 3.1), edge = smoothstep(0.10, 0.0, min(min(u, 1.0 - u), min(y, 1.0 - y)));
  float dust = 0.012 + 0.016 * smear + 0.05 * edge; // 손자국·빗물 자국·먼지: 안쪽 불빛과 하늘빛을 받아 뿌옇다
  vec3 haze = (vec3(0.80, 0.86, 0.92) * uLit * 0.55 + uSkyA * uEnv * 0.9) * dust;
  return vec4(e * fr + haze, clamp(fr + dust * 1.4, 0.0, 1.0));
}
vec3 vendCase(vec3 o, vec3 V, vec3 dox, vec3 doy){
  vec3 d = vec3(V.x, V.y, max(-V.z, 0.03)); // z는 안쪽이 +
  // 유리 위의 점이 옆으로 1px 갈 때 판 위의 점도 거의 같이 간다. 밉맵 고르기에는 이 미분에 깊이만큼 더한 값을 쓴다
  float far = 1.0 + uCard / max(length(vLC - vLP), 0.05); vec2 gx = dox.xy * far, gy = doy.xy * far;
  if (o.y < uAdY) { vec2 p = o.xy + d.xy / d.z * 0.01; if (p.y < uAdY) { vec2 uv = (p - uWin.xz) / (uWin.yw - uWin.xz), k = 1.0 / (uWin.yw - uWin.xz); vec3 a = textureGrad(tBack, uv, gx * k, gy * k).rgb; float m = min(p.x - uWin.x, uWin.y - p.x); return a * (0.55 + 0.45 * smoothstep(0.0, 0.16, m)) * (0.72 + 0.38 * smoothstep(uWin.z, uAdY, p.y)); } }
  vec3 C = vec3(0.0); float A = 0.0;
  { vec2 p = o.xy + d.xy / d.z * uCard; int r = p.y > uShelf.x ? 0 : p.y > uShelf.y ? 1 : 2;
    if (p.x > uWin.x && p.x < uWin.y && p.y > uAdY) { vec4 c = vCan(p, r, 0.0, gx, gy);
      float w = fract((p.x - uSlot.x) / uSlot.y + 0.5) - 0.5; w *= uSlot.y / 0.033; // 캔 옆이 어두워지게(둥근 느낌)
      C = c.rgb * vRowLight(p.xy) * (1.0 - 0.38 * smoothstep(0.55, 1.05, abs(w))) * c.a; A = smoothstep(0.35, 0.65, c.a); C = c.rgb * vRowLight(p.xy) * (1.0 - 0.38 * smoothstep(0.55, 1.05, abs(w))) * A; } }
  if (A > 0.99) return C;
  float t = uDepth / d.z; int f = 0; float q;
  if (d.x > 1e-4) { q = (uWin.y - o.x) / d.x; if (q < t) { t = q; f = 1; } } else if (d.x < -1e-4) { q = (uWin.x - o.x) / d.x; if (q < t) { t = q; f = 1; } }
  if (d.y > 1e-4) { q = (uWin.w - o.y) / d.y; if (q < t) { t = q; f = 2; } } else if (d.y < -1e-4) { q = (max(uWin.z, uAdY) - o.y) / d.y; if (q < t) { t = q; f = 5; } }
  for (int i = 0; i < 3; i++) { float y = (i == 0 ? uShelf.x : i == 1 ? uShelf.y : uShelf.z); // 선반: 유리에서 9cm까지
    if (abs(d.y) > 1e-4) { q = (y - o.y) / d.y; if (q > 0.0 && q < t && q * d.z < 0.095) { t = q; f = 3 + (d.y > 0.0 ? 1 : 0); } } }
  vec3 p = o + d * t; vec3 S;
  if (f == 0) { vec2 k = 1.0 / (uWin.yw - uWin.xz), uv = (vec2(p.x, max(p.y, uAdY + 0.02)) - uWin.xz) * k; S = textureGrad(tBack, uv, gx * k, gy * k).rgb;
    int r = p.y > uShelf.x ? 0 : p.y > uShelf.y ? 1 : 2; float sh = vCan(p.xy + vec2(0.0, 0.018), r, 3.5, gx, gy).a; S *= vRowLight(p.xy) * (1.0 - 0.42 * sh); S *= 0.8 + 0.2 * smoothstep(0.0, 0.05, min(p.x - uWin.x, uWin.y - p.x)); }
  else if (f == 1) S = vec3(0.80, 0.82, 0.82) * vRowLight(p.xy) * (1.35 - 3.4 * p.z);
  else if (f == 2) S = mix(vec3(3.0, 3.1, 3.2), vec3(0.75) * exp(-p.z * 7.0), smoothstep(0.03, 0.045, p.z)); // 천장 앞쪽의 형광등
  else if (f == 3) { int r = p.y > uShelf.x - 1e-3 ? 0 : p.y > uShelf.y - 1e-3 ? 1 : 2; float sh = abs(p.z - uCard) < 0.035 ? vCan(vec2(p.x, p.y + 0.02), r, 2.5, gx, gy).a : 0.0; S = vec3(0.62, 0.64, 0.65) * (1.0 - 0.6 * sh) * mix(1.05, 0.55, smoothstep(0.0, 0.09, p.z)); }
  else if (f == 5) S = vec3(0.58, 0.60, 0.61) * exp(-p.z * 4.0);
  else S = mix(vec3(2.8, 2.9, 3.0), vec3(0.55) * exp(-p.z * 9.0), smoothstep(0.02, 0.035, p.z)); // 선반 밑 형광등
  return C + (1.0 - A) * S;
}`;
