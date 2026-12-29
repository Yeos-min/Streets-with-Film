// 켜진 창의 빛. uv는 벽을 따른 거리와 지면 기준 높이(m), fw는 픽셀이 덮는 길이다.
// 반사와 꺼진 창, 1층 가게의 실내는 main.js가 따로 그린다.
export const WINDOW_GLSL = `
#define HOME_K 1.8
float wh21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wn1(float x){ float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(wh21(vec2(i, 7.0)), wh21(vec2(i + 1.0, 7.0)), f); }
float wcov(float x, float h, float w) { return clamp((h + 0.5 * w - abs(x)) / w, 0.0, min(1.0, 2.0 * h / w)); }
/** 블라인드·커튼을 안 친 켜진 창 너머의 방(2026-12-28: 가까이서 보면 위가 밝은 민판이었다). x 벽을 따른 자리, y 층 바닥에서 높이, H 층 높이, h 방의 씨앗, cool 사무실(형광등) / 아니면 집·가게(둥근 등).
 *  천장 2.6m쯤, 형광등은 길이 1.25m를 3.2m 칸에 둘(사무소 건물 기준층 천장의 평균 2.56~2.76m, 日本ビルヂング協会連合会 2023. 3.2m 칸·천장 2.7m·40W 형광등, 電気設備学会의 견본 사무실). 가구와 색은 자리만 닮게 그린다(Claude) */
float roomView(float x, float y, float H, float h, bool cool, vec3 V, vec3 N, vec2 fw) {
  vec3 T = normalize(vec3(-N.z, 0.0, N.x)); float d = max(-dot(V, N), 0.06), dx = dot(V, T) / d, dy = V.y / d, D = cool ? 4.4 + 4.0 * h : 3.0 + 1.6 * h, Hc = min(H - 0.32, 2.62); if (y > Hc) return 0.10;
  float zc = dy > 1e-3 ? (Hc - y) / dy : 1e3, zf = dy < -1e-3 ? y / -dy : 1e3, z = min(D, min(zc, zf)), qx = x + dx * z, qy = y + dy * z, c; vec2 w = fw * (1.0 + 0.5 * z) + 0.002;
  if (z >= zc) { float wz = w.y * 1.5 / max(dy, 0.06); // 천장
    if (cool) { bool o = fract(h * 7.7) > 0.5; vec2 k = o ? vec2(1.6, 3.2) : vec2(3.2, 1.6), a = o ? vec2(0.11, 0.62) : vec2(0.62, 0.11), p = (fract(vec2(qx + h * 9.0, z + 0.2) / k) - 0.5) * k; c = mix(0.40, 4.6, wcov(p.x, a.x, w.x) * wcov(p.y, a.y, wz)); }
    else { vec2 p = vec2((fract(qx / 3.4 + h * 5.0) - 0.5) * 3.4, z - D * 0.5); float r = length(p); c = 0.26 + 0.42 * exp(-r * 1.1) + 3.4 * (1.0 - smoothstep(0.22, 0.26 + max(w.x, wz), r)); } }
  else if (z >= zf) c = 0.10 + 0.10 * exp(-pow((z - D * 0.55) / 1.4, 2.0)); // 바닥
  else { float s = qx / 0.9 + h * 31.0, i = floor(s), u = (fract(s) - 0.5) * 0.9, k = wh21(vec2(i, floor(h * 97.0))); c = (cool ? 0.42 : 0.34) * (0.62 + 0.38 * smoothstep(0.0, Hc, qy)); // 안쪽 벽
    float top = k < 0.22 ? 1.79 : k < 0.5 ? 0.88 : k > 0.93 ? 2.02 : 0.0; if (top > 0.0) c = mix(c, (cool ? 0.27 : 0.15) * (0.8 + 0.4 * fract(k * 13.0)) * (1.0 - 0.5 * wcov(abs(u) - 0.445, 0.006, w.x)) * (1.0 - 0.35 * wcov(qy - 0.88, 0.006, w.y)), wcov(qy - top * 0.5, top * 0.5, w.y)); // 서류장·문
    else if (k > 0.72) c = mix(c, cool ? 0.62 : 0.5 * fract(k * 7.0) + 0.1, wcov(u, 0.32, w.x) * wcov(qy - 1.45, 0.3, w.y)); } // 벽에 붙인 것
  float z1 = 0.9 + 0.7 * fract(h * 3.3); if (z1 < z) { float x1 = x + dx * z1, y1 = y + dy * z1, s = x1 / 1.15 + h * 17.0, i = floor(s), u = (fract(s) - 0.5) * 1.15, k = wh21(vec2(i, 3.0 + floor(h * 53.0))); vec2 w1 = fw * 1.6 + 0.002; // 창가의 책상과 그 위의 화면(까만 그림자)
    float a = cool ? wcov(y1 - 0.36, 0.36, w1.y) * step(0.12, k) : wcov(y1 - 0.2, 0.2 + 0.25 * step(0.6, k), w1.y) * step(0.35, k); if (cool && k > 0.35) a = max(a, wcov(u - 0.12, 0.19, w1.x) * wcov(y1 - 0.93, 0.20, w1.y)); if (cool && k > 0.55) a = max(a, wcov(u + 0.34, 0.13, w1.x) * wcov(y1 - 0.86, 0.13, w1.y)); c = mix(c, 0.055, a * 0.92); }
  return c;
}
vec3 windowLight(float v, vec3 warm, vec3 cool, float power, vec3 V, vec3 N, vec2 uv, vec2 fw) {
  vec3 lamp = mix(warm, cool, step(0.5, v));
  // 현관은 기존 색과 세기를 유지한다.
  if (v > 0.249 && v < 0.451) { // 새 건물의 현관(buildings/kit/build.js entry·lobby): 유리 너머의 방(2026-12-24. 전에는 빛나는 판 한 장이었다). 안쪽 벽 3m, 천장 2.5m. 우편함·엘리베이터·매입등은 자리만 닮게 그린다
    vec3 T = normalize(vec3(-N.z, 0.0, N.x)); float d = max(-dot(V, N), 0.05), dx = dot(V, T) / d, dy = V.y / d, h = fract(v * 91.7), D = 2.4 + 1.6 * h, z = D; if (dy < -1e-4) z = min(z, (uv.y - 0.08) / -dy); if (dy > 1e-4) z = min(z, (2.5 - uv.y) / dy);
    vec2 q = vec2(uv.x + dx * z, uv.y + dy * z), qf = fw * (1.0 + z * 0.6) + 0.002; vec3 c; float zz = z;
    if (q.y < 0.1) { vec2 g = abs(fract(vec2(q.x, z) / 0.3) - 0.5); c = vec3(0.40, 0.36, 0.31) * (1.0 - 0.25 * smoothstep(0.5 - qf.x / 0.3 - 0.02, 0.5, max(g.x, g.y))) + 0.25 * exp(-pow((z - 1.4) / 0.8, 2.0)); }
    else if (q.y > 2.48) { float r = length(vec2(fract(q.x / 1.7) - 0.5, (z - D * 0.5) / 1.7) * 1.7); c = vec3(0.80, 0.77, 0.70) + 2.2 * (1.0 - smoothstep(0.07, 0.10 + qf.x, r)); }
    else { float sx = q.x / 2.6 + h * 7.0, ci = floor(sx), u = (fract(sx) - 0.5) * 2.6, k = wh21(vec2(ci, 5.0)); c = vec3(0.86, 0.80, 0.70) * (0.62 + 0.38 * smoothstep(0.0, 2.2, q.y));
      if (k < 0.45 && abs(u) < 0.62 && q.y > 0.75 && q.y < 1.75) { vec2 g = abs(fract(vec2((u + 0.62) / 0.31, (q.y - 0.75) / 0.167)) - 0.5); c = vec3(0.60, 0.62, 0.62) * (1.0 - 0.5 * smoothstep(0.42 - qf.x * 2.0, 0.5, max(g.x, g.y))); } // 우편함
      else if (k > 0.7 && abs(u) < 0.5 && q.y < 2.08) { c = vec3(0.50, 0.52, 0.53) * (1.0 - 0.6 * (1.0 - smoothstep(0.006, 0.012 + qf.x, abs(u)))) * (abs(u) > 0.44 || q.y > 2.02 ? 0.62 : 1.0); } } // 엘리베이터 문
    return c * (lamp * power * (0.55 + 0.35 * fract(v * 23.7)) * (1.0 - 0.10 * zz) + uDayIn / (1.0 + 0.39 * zz * zz)); // 뒤쪽은 낮에 유리로 드는 바깥빛(uDayIn, citymats.js)
  }
  if (v >= 0.01 && v < 0.982) return lamp * power * (0.65 + 0.7 * fract(v * 23.7));
  lamp = mix(lamp, warm, 0.3); // 어두워진 형광등이 회색 철판처럼 보이지 않게(채점 때 Claude가 더함)
  float code = floor((v - (v < 0.5 ? 0.001 : 0.982)) * 1000000.0);
  float home = step(7007.5, code); // 주택(rules.js roomLights): 커튼 너머 거실 불빛이라 더 밝다
  float storey = max(1.0, (floor(code / 16.0) - home * (438.0 - 270.0)) * 0.01);
  float style = mod(code, 16.0);
  float y = mod(uv.y, storey) / storey;
  float top = smoothstep(0.22, 0.82, y);
  float brightness = mix(0.13, 0.50, top) * (0.78 + 0.075 * mod(style, 5.0));
  // 「구역」(2026-12-12, 예오스: 층이 통째로 같은 빛이라 되풀이로 보인다): 주택이 아닌 창은 한 층을 6~12m 구역으로 나눠
  //   구역마다 켜짐(72%)·빛 색(따뜻한/흰)·블라인드 높이가 다르고, 벽을 따라 밝기가 천천히 흔들린다. 구역 경계는 0.15칸에 걸쳐 섞는다(창틀과 안 맞아도 실내 빛이 줄어드는 것처럼 보이게)
  float blindAt = 0.52 + style * 0.035, zone = 1.0;
  if (home < 0.5) {
    float hv = floor(fract(v * 917.3) * 256.0) / 256.0, fl = floor(uv.y / storey), secW = 6.0 + 6.0 * fract(hv * 7.3);
    float pn = floor(uv.x / 1.5), xq = (pn + 0.5) * 1.5, sx = xq / secW + hv * 13.0, si = floor(sx), bl = smoothstep(0.85, 1.0, fract(sx));
    float hA = wh21(vec2(si, fl) + hv * 37.0), hB = wh21(vec2(si + 1.0, fl) + hv * 37.0);
    float on = mix(step(hA, 0.72), step(hB, 0.72), bl);
    lamp = mix(lamp, mix(mix(warm, cool, step(0.55, fract(hA * 13.1))), mix(warm, cool, step(0.55, fract(hB * 13.1))), bl), 0.75);
    zone = mix(0.04, 1.0, on) * (0.78 + 0.4 * wn1(uv.x * 0.45 + hv * 50.0)); brightness *= zone;
    float pj = wh21(vec2(pn, fl) + hv * 11.0); blindAt = 0.42 + 0.56 * fract((bl < 0.5 ? hA : hB) * 5.7); blindAt = pj < 0.62 ? blindAt : clamp(blindAt + (pj - 0.81) * 1.6, 0.30, 0.98); /* 블라인드는 창짝마다 따로 내린다(2026-12-24: 구역 사이를 부드럽게 섞어서 블라인드 끝이 물결로 휘었다) */ // 0.98 가까우면 블라인드가 거의 걷혔다
  }
  if (style < 7.0) {
    // 위에서 조금 내린 블라인드. 얇은 날은 픽셀이 커지면 평균색에 섞는다.
    float cover = smoothstep(blindAt, blindAt + 0.02, y);
    float slat = cos(uv.y * 54.0) * (1.0 - smoothstep(0.014, 0.055, fw.y));
    brightness *= 1.0 - cover * (0.32 + 0.16 * slat);
  } else if (style < 12.0) {
    float fold = cos(uv.x * 18.0 + style) * (1.0 - smoothstep(0.04, 0.15, fw.x));
    brightness *= 0.81 + 0.11 * fold;
  }
  vec3 col = lamp * power * brightness * (1.0 + home * HOME_K);
  // 「창 안의 등」(2026-12-16, 예오스: 먼 창의 빛이 보케나 필터를 안 받는다): 창의 빛은 1보다 약해서 번짐·크로스 필터가 못 잡고 보케도 묻힌다.
  //   멀리서 보면(한 화소가 1.5cm를 넘을 때부터) 열린 창 몇 곳에 진짜 등 하나가 보인다. 흰 등은 가로로 긴 형광등, 따뜻한 등은 둥근 등. 가까이서는 사라진다. 자리·비율·세기는 Claude가 정했다
  float far = smoothstep(0.015, 0.04, fw.y);
  if (far < 1.0 && home < 0.5 && (style < 7.0 || style > 11.5)) { float open = style > 11.5 ? 1.0 : 1.0 - smoothstep(blindAt - 0.5 * fw.y / storey, blindAt + 0.5 * fw.y / storey + 1e-4, y); // 가린 것이 없는 데: 유리 너머의 방
    if (open > 0.0) { float hr = fract(v * 917.3); vec3 room = lamp * power * zone * (0.80 + 0.06 * mod(style, 5.0)) * roomView(uv.x, y * storey, storey, hr, v > 0.5, V, N, fw); col = mix(col, room, open * (1.0 - far)); } }
  if (far > 0.0 && y * storey < blindAt * storey) {
    float cw = home > 0.5 ? 1.8 : 2.6, ci = floor(uv.x / cw), q = wh21(vec2(ci * 1.7 + style, floor(uv.y / storey) * 3.1 + v * 977.0));
    if (q < 0.4) { float px = (fract(uv.x / cw) - 0.35 - 0.3 * fract(q * 37.0)) * cw, py = y * storey - storey * 0.64, cool2 = step(lamp.r, lamp.b * 1.12); vec2 hf = mix(vec2(0.11), vec2(0.42, 0.04), cool2), f = max(fw * 1.3, 0.02);
      vec2 cv = clamp((min(hf, vec2(px, py) + 0.5 * f) - max(-hf, vec2(px, py) - 0.5 * f)) / f, 0.0, 1.0); col += lamp * cv.x * cv.y * mix(7.0, 9.0, cool2) * far * min(1.0, brightness * 5.0); }
  }
  return col;
}`;
