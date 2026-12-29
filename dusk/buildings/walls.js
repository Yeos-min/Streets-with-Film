// 세로 벽 전용. uv는 벽을 따른 거리와 지면 기준 높이, fw는 한 픽셀의 폭과 높이(m)다.
export const WALL_GLSL = `
// 한 픽셀이 덮는 구간과 줄눈이 겹치는 길이로 가느다란 선의 농도를 낮춘다.
float wLine(float distanceToLine, float width, float footprint) {
  float reach = 0.5 * (width + footprint) - distanceToLine;
  return clamp(reach / footprint, 0.0, min(width / footprint, 1.0));
}
float wHash(vec2 p) {
  p -= 1024.0 * floor(p / 1024.0 + 0.5); // 원점에서 멀 때(fx/floor.js hash와 같다)
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float wNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wHash(i), wHash(i + vec2(1.0, 0.0)), f.x), mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), f.x), f.y); }

vec3 wallPattern(vec3 base, float kind, float v, vec2 uv, vec2 fw) {
  if (kind > 14.5 && kind < 15.5) { // 모르타르·뿜칠: 고운 알갱이와 아주 옅은 얼룩(2026-12-24. 전에는 칸마다 밝기를 달리해 두부모 같은 바둑판이 보였다)
    float px = max(fw.x, fw.y), k = 1.0 - smoothstep(0.004, 0.02, px); vec2 q = uv + v * 31.0;
    float m = (wNoise(q * 0.7) - 0.5) * 0.05 + (wNoise(vec2(q.x * 2.6, q.y * 0.35)) - 0.5) * 0.045; if (k > 0.01) m += k * ((wNoise(q * 95.0) - 0.5) * 0.15 + (wNoise(q * 38.0) - 0.5) * 0.09);
    return base * (1.0 + m * (1.0 - smoothstep(0.3, 1.2, px)));
  }
  if (kind > 23.5 && kind < 24.5) { // 생울타리(2026-12-29): 잎 무더기와 그 사이의 그늘. 멀면 얼룩만 남는다. 크기는 Claude가 정했다
    float px = max(fw.x, fw.y), k = 1.0 - smoothstep(0.012, 0.07, px); vec2 q = uv + v * 17.0; float a = wNoise(q * 4.3), b = wNoise(q * 13.0 + 3.0), c = k > 0.01 ? wNoise(q * 37.0 + 7.0) : 0.5, m = a * 0.34 + b * 0.40 + c * 0.26;
    base *= 0.50 + 0.62 * smoothstep(0.30, 0.58, m) + k * (c - 0.5) * 0.55 + (a - 0.5) * 0.30; return base * mix(vec3(1.0), vec3(1.22, 1.10, 0.62), k * smoothstep(0.60, 0.82, b * 0.6 + c * 0.4));
  }
  vec2 size;
  float joint, depth, variation;
  if (kind < 10.5) {        // 벽돌
    size = vec2(0.237, 0.070); joint = 0.010; depth = 0.27; variation = 0.10; if (v > 0.62) size.x = 0.118; // 二丁掛(227×60) + 줄눈 10, 열에 넷은 小口平(108×60)(2026-12-24: 24×8cm라 눈높이에서 벽돌이 커 보였다)
  } else if (kind < 11.5) { // 작은 타일
    size = v > 0.45 ? vec2(0.100, 0.050) : vec2(0.108); joint = v > 0.45 ? 0.005 : 0.008; depth = 0.24; variation = 0.055; // 45二丁(95×45)와 100角(2026-12-24. 전에는 15cm)
  } else if (kind < 12.5) { // 큰 판
    size = vec2(1.2, 0.6); joint = 0.021; depth = 0.30; variation = 0.042;
  } else if (kind < 13.5) {  // 노출 콘크리트 거푸집
    size = vec2(1.8, 0.9); joint = 0.016; depth = 0.24; variation = 0.032;
  } else if (kind < 14.5) {  // 주택 사이딩은 가로 겹침만 둔다.
    size = vec2(2.5, 0.21); joint = 0.015; depth = 0.30; variation = 0.022;
  } else if (kind < 15.5) {  // 모르타르의 고운 알갱이
    size = vec2(0.073, 0.061); joint = 0.0; depth = 0.0; variation = 0.042;
  } else if (kind < 16.5) {  // 엇갈린 가로 타일
    size = vec2(0.42, 0.15); joint = 0.013; depth = 0.29; variation = 0.040;
  } else if (kind < 17.5) { // 콘크리트 블록(390×190 + 줄눈 10, lots/ground.js 집 담)
    size = vec2(0.40, 0.20); joint = 0.010; depth = 0.30; variation = 0.060;
  } else if (kind < 18.5) { // 「묶음 단」 간지석 옹벽(間知石 谷積み): 28cm 네모 돌을 모로 세워 쌓는다. 줄눈이 깊다
    size = vec2(0.30); joint = 0.018; depth = 0.34; variation = 0.10;
    uv = vec2(uv.x + uv.y, uv.y - uv.x) * 0.7071; fw = vec2(max(fw.x, fw.y));
  } else if (kind < 19.5) { // 오야석 옹벽(大谷石): 90×30cm 켜를 엇갈려 쌓는다
    size = vec2(0.90, 0.30); joint = 0.012; depth = 0.30; variation = 0.085;
  } else if (kind < 20.5) { // 차고 셔터: 가로 살 9cm
    size = vec2(3.2, 0.09); joint = 0.014; depth = 0.34; variation = 0.0;
  } else if (kind < 21.5) { // 새 생성기(buildings/kit): 세로 골 외벽·접힌 철판
    size = vec2(0.14, 40.0); joint = 0.026; depth = 0.26; variation = 0.0;
  } else if (kind < 22.5) { // 골함석
    size = vec2(0.09, 0.9); joint = 0.022; depth = 0.24; variation = 0.02;
  } else {                  // 세로 널빤지
    size = vec2(0.18, 40.0); joint = 0.013; depth = 0.36; variation = 0.055;
  }
  if (kind > 11.5) size *= mix(0.92, 1.08, v);
  // 비스듬한 벽은 더 넓게 보이는 픽셀 축을 기준으로 먼저 지운다.
  float pixel = max(fw.x, fw.y);
  float ratio = max(fw.x / size.x, fw.y / size.y);
  float fade = (1.0 - smoothstep(0.12, 0.35, ratio)) * (1.0 - smoothstep(0.032, 0.085, pixel));
  if (fade <= 0.0) return base;

  vec2 grid = uv / size;
  if (kind < 10.5 || (kind > 15.5 && kind < 17.5) || (kind > 18.5 && kind < 19.5)) grid.x += 0.5 * mod(floor(grid.y), 2.0);
  vec2 d = abs(fract(grid + 0.5) - 0.5) * size;
  float seam = wLine(d.y, joint, fw.y);
  if (kind > 20.5) { if (kind > 21.5 && kind < 22.5) seam *= 0.8; else seam = 0.0; }
  if (kind < 13.5 || (kind > 15.5 && kind < 19.5) || kind > 20.5) seam = max(seam, wLine(d.x, joint, fw.x));
  // 칸을 넘는 픽셀은 두 칸의 색 차이를 줄여 경계가 떨리지 않게 한다.
  float inner = smoothstep(0.0, 0.65, min(d.x / fw.x, d.y / fw.y));
  float tint = (2.0 * wHash(floor(grid) + floor(v * 64.0)) - 1.0) * variation * inner;
  float shade = depth * seam;
  if (kind > 12.5 && kind < 13.5) {
    // 거푸집 한 판의 안쪽 네 곳에 작은 폼타이 자국을 둔다.
    vec2 delta = (abs(fract(grid) - 0.5) - 0.25) * size;
    float hole = 1.0 - smoothstep(0.023 - 0.5 * pixel, 0.023 + 0.5 * pixel, length(delta));
    shade += 0.29 * hole * (1.0 - smoothstep(0.018, 0.050, pixel));
  }
  return base * (1.0 + fade * (tint - shade));
}
// 지붕(2026-12-24, 위에서 보면 지붕이 다 민무늬 색판이었다). 30~32 평지붕(소수 자리 = 건물 방향), 33~35 기운 지붕(물매 방향은 면의 기울기에서). 치수는 흔히 쓰는 것: 누름 콘크리트 신축 줄눈 3m, 방수 시트 폭 1m,
// 기와 한 줄 26.5cm·한 단 23.5cm, 슬레이트(コロニアル) 한 단 18.2cm·폭 91cm, 기와봉 함석 45.5cm. 물때는 Claude가 정했다
vec3 roofPattern(vec3 base, float kind, float v, vec3 P, vec3 N) {
  vec2 p = vec2(P.x, -P.z); float px = max(length(fwidth(p)), 1e-4);
  float far = 1.0 - smoothstep(0.25, 1.2, px), big = wNoise(p * 0.21 + 7.0), mid = wNoise(p * 0.9 + 3.0), sml = wNoise(p * 4.7);
  if (kind < 32.5) {
    float a = v * 1.5708; vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * p, fq = max(fwidth(q), 1e-4);
    base *= 1.0 + far * ((big - 0.5) * 0.20 + (mid - 0.5) * 0.18 + (sml - 0.5) * 0.10);
    float pud = smoothstep(0.57, 0.68, wNoise(p * 0.33 + 40.0) * 0.62 + mid * 0.24 + sml * 0.14), rim = pud * (1.0 - pud) * 4.0; base *= 1.0 - far * (0.10 * pud + 0.05 * rim); // 물이 고였다 마른 자리: 둘레에 때가 남는다
    if (kind < 30.5) { vec2 d = abs(fract(q / 3.0) - 0.5); d = (0.5 - d) * 3.0; float j = max(wLine(d.x, 0.028, fq.x), wLine(d.y, 0.028, fq.y)); base *= 1.0 - 0.45 * j; base *= 1.0 - 0.10 * far * exp(-min(d.x, d.y) / 0.12); }
    else if (kind < 31.5) { float r = floor(q.x), y = q.y + 7.0 * wHash(vec2(r, 3.0)), t = wHash(vec2(r, floor(y / 10.0))); vec2 d = vec2(0.5 - abs(fract(q.x) - 0.5), (0.5 - abs(fract(y / 10.0) - 0.5)) * 10.0); base *= 1.0 + far * (t - 0.5) * 0.07; base *= 1.0 - 0.30 * max(wLine(d.x, 0.02, fq.x), wLine(d.y, 0.02, fq.y)); }
    return base;
  }
  vec2 dn = normalize(vec2(N.x, -N.z) * sign(N.y) + 1e-5), al = vec2(-dn.y, dn.x); vec2 q = vec2(dot(p, al), dot(p, dn) / max(abs(N.y), 0.3)), fq = max(fwidth(q), 1e-4);
  base *= 1.0 + far * ((big - 0.5) * 0.16 + (mid - 0.5) * 0.12); base *= 1.0 - far * 0.14 * smoothstep(0.55, 0.8, wNoise(vec2(q.x * 2.3, q.y * 0.25))); // 물매를 따라 흘러내린 때
  if (kind < 33.5) { vec2 z = vec2(0.265, 0.235), g = q / z, f = fract(g); float k = 1.0 - smoothstep(0.10, 0.45, max(fq.x / z.x, fq.y / z.y)); float w = sin(f.x * 6.2832); base *= 1.0 + k * (0.20 * w - 0.38 * smoothstep(0.80, 0.98, f.y) * (0.6 + 0.4 * w) + (wHash(floor(g)) - 0.5) * 0.16); base *= 1.0 - 0.10 * (1.0 - k); }
  else if (kind < 34.5) { vec2 z = vec2(0.91, 0.182); float row = floor(q.y / z.y); vec2 g = vec2(q.x / z.x + 0.5 * mod(row, 2.0), q.y / z.y), f = fract(g); float k = 1.0 - smoothstep(0.12, 0.5, fq.y / z.y); base *= 1.0 + k * ((wHash(vec2(floor(g.x), row)) - 0.5) * 0.14 - 0.34 * smoothstep(0.86, 0.97, f.y) - 0.18 * wLine((0.5 - abs(f.x - 0.5)) * z.x, 0.008, fq.x)); }
  else { float d = (0.5 - abs(fract(q.x / 0.455) - 0.5)) * 0.455; base *= 1.0 - 0.34 * wLine(abs(d - 0.02), 0.016, fq.x) + 0.12 * wLine(d, 0.022, fq.x); base = mix(base, vec3(0.20, 0.085, 0.045), far * 0.45 * smoothstep(0.52, 0.86, wNoise(vec2(q.x * 3.1, q.y * 0.5) + 11.0) * 0.45 + sml * 0.15 + big * 0.4)); } // 함석: 기와봉과 녹
  return base;
}`;
