// 「먼 건물」(2026-12-16, 예오스: 먼 건물의 창이 너무 크고 듬성듬성해서 진짜 건물로 바뀔 때 괴리감이 크다).
// 전에는 180~330m의 건물은 종류와 상관없이 2m 네모 창 하나로, 330m 밖은 덩치부터 다른 상자로 그렸다.
// 이제 둘 다 진짜 필지(lots.js)와 진짜 건물 규칙(buildings/rules.js farBuild)으로 만든다: 덩치·단 물림·지붕·벽 색·층고·창의 폭과 간격·띠창이 가까이 갔을 때와 같다.
// 창은 면으로 만들지 않고 셰이더가 벽에 그린다(벽마다 창 규칙을 정점에 싣는다). 켜진 창의 빛은 가까운 창과 같은 식(buildings/windows.js windowLight)이다. 사무실·잡거·저층은 켜진 층도 같다. 집·맨션은 켜진 비율만 같다.
import { LBatch } from './terrain.js';
import { quads, pickC, pickF, pickN, pickP, sphere } from './pack.js';
import { lin } from '../../src/util.js';

/** 문의 색(kit/far.js code가 가장 가까운 것의 번호를 싣는다). 가까운 꼴의 문 색들이다 */
export const DOORS = ['#8b9391', '#7d8b88', '#a08a6a', '#93928a', '#7a5a3c', '#5b3b2a', '#3b3f45', '#bfc4c6'].map(lin);

/** 벽에 창 규칙을 싣는 묶음. 정점마다 f0 = (종류+1, 층고, 씨앗×100, 벽 길이), f1 = (창 폭, 창 높이, 창턱, 간격), f2 = (꼴, 가게 값, 창이 시작되는 높이, 발코니), f3 = (벽을 따른 거리, 건물 바닥에서의 높이), f4 = 층마다 켜진 빛(사무실·잡거·저층, rules.js farBuild) */
export class FarBatch extends LBatch {
  /** min: 창 없는 면 중 이 넓이(m²)보다 작은 것은 뺀다(지붕 처마 끝처럼 멀어서 안 보이는 것) */
  constructor(min = 0.12) { super(); this.min = min; this.f0 = []; this.f1 = []; this.f2 = []; this.f3 = []; this.f4 = []; this.w = null; }
  tri(a, b, c, col) {
    const n = this.p.length, w = this.w; if (!w) { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; if (Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) < 2 * this.min) return; }
    super.tri(a, b, c, col); if (this.p.length === n) return;
    for (const v of [a, b, c]) { if (w) { this.f0.push(...w.f0); this.f1.push(...w.f1); this.f2.push(...w.f2); this.f4.push(...(w.f4 || [0, 0, 0]).slice(0, 3)); this.f3.push((v[0] - w.p[0]) * w.t[0] + (-v[2] - w.p[1]) * w.t[1], v[1] - (w.y0 || 0)); } else { this.f0.push(0, 0, 0, 0); this.f1.push(0, 0, 0, 0); this.f2.push(0, 0, 0, 0); this.f4.push(0, 0, 0); this.f3.push(0, 0); } }
  }
  /** 창이 있는 벽 한 면 */
  wall(e, y0, y1, col, w) { this.w = { ...w, p: e.p, t: e.t }; this.vquad(e.p, e.q, y0, y1, col); this.w = null; }
  /** 벽의 한 조각(a~c, 새 건물 kit/far.js). w.y0에서 잰 층마다 같은 자리의 창 하나를 싣는다: f0 = (종류+1, 층고, 씨앗, 짝 수), f1 = (창 폭, 창 높이, 창턱, 창 왼쪽), f2 = (5, 가게 값, 살 난간이 있으면 1, 이 조각이 시작되는 층), f4 = 층마다 여섯 자리 */
  strip(e, a, c, y0, y1, col, w) { this.w = { ...w, p: e.p, t: e.t }; this.vquad(this.pt(e, a, 0), this.pt(e, c, 0), y0, y1, col); this.w = null; }
  /** 정점이 많아서 작게 담는다: 창 규칙은 256분의 1 단위 정수(Int16, ±128), 법선·색은 바이트. 안 쓰는 값(aLit·aBase)은 뺀다 */
  pack(o = [0, 0], { cuts = null, use = null, lod = false } = {}) { // lod: 벽 무늬(aLit)와 건물 밑동 높이(색의 넷째 칸)도 싣는다(city/blocklod.js)
    const i16 = (a, s, src) => { const r = new Int16Array(src.length * s); let q = 0; for (let i = 0; i < src.length; i++) for (let k = 0; k < s; k++) r[q++] = Math.max(-32768, Math.min(32767, Math.round(a[src[i] * s + k] * 256))); return r; };
    const F = [['f0', 4], ['f1', 4], ['f2', 4], ['f3', 2]], q = quads(lod ? this : { p: this.p, n: this.n, c: this.c, l: null }, [...F.map(([k, s]) => [this[k], s]), [this.f4, 3]], use, cuts), src = q.src, P = pickP(this.p, src, o);
    const A = { at: { position: [P, 3], normal: [pickN(this.n, src), 4, true], color: [pickC(this.c, lod ? this.l : null, src, lod ? this.b : null), 4, true], ...(lod ? { aLit: [pickF(this.l, 1, src), 1] } : {}) }, idx: q.idx, o, box: sphere(P), cuts: q.at }; for (const [k, s] of F) A.at['a' + k.toUpperCase()] = [i16(this[k], s, src), s]; A.at.aF4 = [pickF(this.f4, 3, src), 3];
    this.free(); return A;
  }
  /** 아주 먼 구획(2026-12-29, 최적화. farcity.js): 창 규칙이 실린 세모를 인스턴스로 담는다. 벽 한 면(네모 = 세모 둘)의 네 귀퉁이 자리와 색·법선·창 규칙을 한 번씩만.
   *  전에는 창 규칙 36바이트를 꼭짓점마다 실어 꼭짓점 하나가 64바이트였고, 창이 없는 면(3분의 1)도 0을 들고 있었다(구획 하나 0.9MB, 폰에서 서른일곱 곳 34MB).
   *  귀퉁이마다의 값은 전과 같다(자리는 그대로 32비트 실수, 나머지도 pack과 같은 식으로 줄인다). 세모 하나짜리는 넷째 귀퉁이를 셋째와 같게 둔다(둘째 세모의 넓이가 0).
   *  세모 안에서 색·법선·창 규칙이 꼭짓점마다 다른 것이 하나라도 있으면 null: 그 구획은 예전 꼴(pack)로 담는다.
   *  돌려주는 것: { rest: 창 규칙이 없는 나머지(보통 메시 자료), walls: 인스턴스 자료(없으면 null) } */
  packSplit(o = [0, 0]) {
    const { p, n, c, f0, f1, f2, f3, f4 } = this, T = p.length / 9, i16 = v => Math.max(-32768, Math.min(32767, Math.round(v * 256))), eq = (a, i, j, s) => { for (let k = 0; k < s; k++) if (a[i * s + k] !== a[j * s + k]) return false; return true; };
    const plain = k => { for (let q = k * 3; q < k * 3 + 3; q++) { for (let a = 0; a < 4; a++) if (f0[q * 4 + a] || f1[q * 4 + a] || f2[q * 4 + a]) return false; if (f3[q * 2] || f3[q * 2 + 1] || f4[q * 3] || f4[q * 3 + 1] || f4[q * 3 + 2]) return false; } return true; };
    const one = (i, j) => eq(n, i, j, 3) && eq(c, i, j, 3) && eq(f0, i, j, 4) && eq(f1, i, j, 4) && eq(f2, i, j, 4) && eq(f4, i, j, 3), P = [[], [], [], []], N = [], C = [], F0 = [], F1 = [], F2 = [], F4 = [], Fa = [], Fb = [], all = [], isP = new Uint8Array(T); let m = 0;
    for (let k = 0; k < T; k++) isP[k] = plain(k) ? 1 : 0;
    for (let k = 0; k < T;) { if (isP[k]) { k++; continue; } const v = k * 3; if (!one(v, v + 1) || !one(v, v + 2)) return null;
      const two = k + 1 < T && !isP[k + 1] && eq(p, v, v + 3, 3) && eq(p, v + 2, v + 4, 3) && one(v, v + 3) && one(v, v + 4) && one(v, v + 5), Q = two ? [v, v + 1, v + 2, v + 5] : [v, v + 1, v + 2, v + 2];
      Q.forEach((q, a) => { const x = p[q * 3] - o[0], y = p[q * 3 + 1], z = p[q * 3 + 2] - o[1]; P[a].push(x, y, z); all.push(x, y, z); (a < 2 ? Fa : Fb).push(i16(f3[q * 2]), i16(f3[q * 2 + 1])); });
      for (let a = 0; a < 3; a++) { N.push(Math.round(Math.max(-1, Math.min(1, n[v * 3 + a])) * 127)); C.push(Math.max(0, Math.min(65535, Math.round(c[v * 3 + a] * 65535)))); F4.push(f4[v * 3 + a]); } N.push(0); C.push(65535);
      for (let a = 0; a < 4; a++) { F0.push(i16(f0[v * 4 + a])); F1.push(i16(f1[v * 4 + a])); F2.push(i16(f2[v * 4 + a])); } m++; k += two ? 2 : 1; }
    const q = quads({ p, n, c, l: null }, [], k => isP[k] === 1), R = pickP(p, q.src, o), rest = { at: { position: [R, 3], normal: [pickN(n, q.src), 4, true], color: [pickC(c, null, q.src, null), 4, true] }, idx: q.idx, o, box: sphere(R), cuts: [] };
    const walls = m ? { inst: m, at: { position: [new Float32Array([0, 0, 0, 1, 0, 0, 2, 0, 0, 3, 0, 0]), 3], iA: [new Float32Array(P[0]), 3, false, true], iB: [new Float32Array(P[1]), 3, false, true], iC: [new Float32Array(P[2]), 3, false, true], iD: [new Float32Array(P[3]), 3, false, true], normal: [new Int8Array(N), 4, true, true], color: [new Uint16Array(C), 4, true, true],
      aF0: [new Int16Array(F0), 4, false, true], aF1: [new Int16Array(F1), 4, false, true], aF2: [new Int16Array(F2), 4, false, true], iF3a: [new Int16Array(Fa), 4, false, true], iF3b: [new Int16Array(Fb), 4, false, true], aF4: [new Float32Array(F4), 3, false, true] }, idx: new Uint16Array([0, 1, 2, 0, 2, 3]), o, box: sphere(all), cuts: [] } : null;
    this.free(); return { rest, walls };
  }
  free() { super.free(); this.f0 = []; this.f1 = []; this.f2 = []; this.f3 = []; this.f4 = []; }
}

// 벽에 그리는 셰이더. LU(citymats.js)의 값과 windows.js의 windowLight를 쓴다
export const FAR_VERT = 'attribute vec4 aF0, aF1, aF2; attribute vec2 aF3; attribute vec3 aF4; flat varying vec4 vF0, vF1, vF2; flat varying vec3 vF4; varying vec2 vF3; varying vec3 vWP; varying vec3 vWN;';
export const FAR_GLSL = `
flat varying vec4 vF0, vF1, vF2; flat varying vec3 vF4; varying vec2 vF3; const vec3 DOOR[8] = vec3[8](${DOORS.map(c => `vec3(${c.map(v => v.toFixed(4)).join(', ')})`).join(', ')});
float fhs(vec3 p){ p = fract(p * vec3(0.1031, 0.1137, 0.1369)); p += dot(p, p.yzx + 31.32); return fract((p.x + p.y) * p.z); }
vec4 gDif = vec4(0.0); const vec3 GLASS = vec3(0.0497, 0.0802, 0.0976); // 새 건물의 유리가 덮는 자리의 바탕색(가까운 창 citymats.js와 같게: 켜진 창·꺼진 창·커튼). 전에는 벽색이 15% 남아서 흰 벽의 창이 허옇게 떴다(2026-12-26)
float fcov(float x, float a, float b, float w){ return clamp((min(b, x + 0.5 * w) - max(a, x - 0.5 * w)) / w, 0.0, 1.0); } // 폭 w인 화소 안에서 a~b가 덮는 몫
/** 낮의 가게 유리: 안으로 든 바깥빛과 유리에 비친 거리(가까운 가게 rooms.js·citymats.js와 같은 뜻). 초저녁·밤에는 0 */
vec3 shopDay(vec3 V, vec3 N) { return uDayK > 0.999 ? vec3(0.0) : uDayIn * 0.14 + skyCol(reflect(V, N)) * (0.08 + 0.92 * pow(1.0 - clamp(dot(-V, N), 0.0, 1.0), 5.0)) * (1.0 - uDayK); }
/** 벽의 한 점: rgb = 더할 빛, a = 유리가 덮는 몫 */
vec4 farWall(vec3 V, vec3 N, vec2 wUV, vec2 fw) {
  float ty = floor(vF0.x - 0.5), fh = vF0.y, sd = vF0.z * 0.01, len = vF0.w, u = vF3.x, y = vF3.y, k = floor(y / fh), yl = y - k * fh; vec4 o = vec4(0.0);
  fw = max(fw * 1.15, 1e-4);
  // 새 건물(kit/far.js): 조각마다 창 하나. 1층 가게는 불 켜진 유리만(간판은 따로 세운 면)
  bool kit = vF2.x > 4.5;
  if (kit && abs(vF2.y) > 0.5) { float s2 = abs(vF2.y), i = floor(fract(s2) * 64.0), op = openOf(floor(s2) - 1.0) /* 정수 자리 = 1 + 시간표 번호(life.js) */, g = fcov(u, vF1.w, vF1.w + vF1.x, fw.x) * fcov(y, vF1.z, vF1.z + vF1.y, fw.y); vec3 c = uShopPal[int(mod(i, 6.0))] * (0.65 + 0.7 * fract(i * 0.618034)) * uShopI; o.rgb = g * op * (c * uDayK * (0.16 + 0.3 * smoothstep(0.4, 2.2, y)) * (0.75 + 0.5 * fhs(vec3(floor(u / 0.9), sd * 91.0, 3.0))) + shopDay(V, N)); o.a = g; gDif = vec4(mix(vF2.y > 0.0 ? vec3(0.34, 0.36, 0.34) : GLASS * 0.06, GLASS * 0.06, op) * g, g); return o; } // 닫았으면 셔터
  // 1층 가게: 불 켜진 유리와 그 위 간판 띠
  if (vF2.y > 0.5 && y < 4.0) {
    float i = floor((vF2.y - 1.0) * 64.0), gt = min(2.5, fh - 0.5), y0 = min(2.85, fh - 0.25), in1 = fcov(u, 0.35, len - 0.35, fw.x); vec3 c = uShopPal[int(mod(i, 6.0))] * (0.65 + 0.7 * fract(i * 0.618034)) * uShopI;
    float g = in1 * fcov(y, 0.15, gt, fw.y); o.rgb += g * (c * uDayK * (0.16 + 0.3 * smoothstep(0.4, 2.2, y)) * (0.75 + 0.5 * fhs(vec3(floor(u / 0.9), sd * 91.0, 3.0))) + shopDay(V, N));
    float b = in1 * fcov(y, y0, y0 + 0.7, fw.y), q = fhs(vec3(sd * 57.0, 5.0, 1.0)); vec3 hue = q < 0.3 ? vec3(1.0, 0.93, 0.8) : q < 0.5 ? vec3(0.9, 0.12, 0.08) : q < 0.68 ? vec3(0.95, 0.65, 0.15) : q < 0.84 ? vec3(0.12, 0.3, 0.8) : vec3(0.1, 0.5, 0.35);
    o.rgb += hue * b * 0.7 * uLampOn; o.a = max(g, b); return o;
  }
  if (vF2.x < 0.5 || (!kit && y < vF2.z) || k < 0.0) return o;
  float a, b, y0 = vF1.z, y1 = vF1.z + vF1.y, unit = 0.0, panes = 1.0, per = vF1.w;
  float kp = 0.0; if (kit) { a = vF1.w; b = a + vF1.x; panes = vF0.w; per = 1000.0; unit = floor(a); if (k > 11.5) return o; float p4 = k < 4.0 ? vF4.x : k < 8.0 ? vF4.y : vF4.z, kq = mod(k, 4.0); kp = floor(mod(p4 / (kq < 0.5 ? 1.0 : kq < 1.5 ? 64.0 : kq < 2.5 ? 4096.0 : 262144.0), 64.0)); if (kp < 0.5) return o; // 여섯 자리의 뜻은 kit/far.js code
  } else if (vF2.x < 1.5) { // 창 칸(winGrid)
    float w = vF1.x, n = floor((len - 1.1 + per - w) / per); if (n < 1.0 || vF1.y < 0.4) return o; float s = (len - ((n - 1.0) * per + w)) * 0.5;
    unit = clamp(floor((u - s + (per - w) * 0.5) / per), 0.0, n - 1.0); a = s + unit * per; b = a + w; if (w > 1.6) panes = 2.0;
  } else if (vF2.x < 2.5) { a = 0.45; b = len - 0.45; if (b - a < 1.2) return o; panes = max(1.0, floor((b - a) / 1.5 + 0.5)); per = (b - a) / panes; if (k < 0.5) y0 = 0.3; y1 = fh - 0.5; // 띠창(winRibbon)
  } else if (vF2.x < 3.5) { // 집(winHouse)
    float span = len - 1.06; if (span < 1.0) return o; float n = span > 8.6 && fhs(vec3(sd * 71.0, k, 2.0)) < 0.38 ? 3.0 : span > 4.7 ? 2.0 : 1.0; per = span / n; unit = clamp(floor((u - 0.53) / per), 0.0, n - 1.0);
    vec3 id = vec3(sd * 83.0, k, unit + len); float q = fhs(id), w = min(per - 0.3, q < 0.25 ? 0.85 : q < 0.5 ? 1.35 : q < 0.75 ? 1.95 : 2.38); a = 0.53 + unit * per + (per - w) * (0.18 + 0.67 * fhs(id + 4.0)); b = a + w;
    y0 = w < 1.1 ? 1.18 + 0.43 * fhs(id + 8.0) : 0.64 + 0.65 * fhs(id + 8.0); y1 = min(fh - 0.27, y0 + (w < 1.1 ? 0.8 : 1.25)); if (w > 1.22) panes = 2.0;
  } else { // 맨션 발코니 쪽: 두 짝 유리문이 난간 위로 보인다
    float n = max(1.0, floor((len - 0.5) / 5.5 + 0.5)); per = (len - 0.5) / n; unit = clamp(floor((u - 0.25) / per), 0.0, n - 1.0); a = 0.95 + unit * per; b = a + per - 1.4; if (b - a < 1.0) return o; y0 = 1.14; y1 = min(2.08, fh - 0.28); panes = 2.0;
  }
  if (!kit && vF2.w > 0.5 && fhs(vec3(sd * 37.0, k, 11.0)) < vF2.w) return o; // 이웃 위로 드러난 벽은 대부분 민벽
  float big = smoothstep(0.35, 0.9, fw.x / per); // 창 간격이 화소보다 작아지면 고르게 번진 빛으로
  float cx = mix(fcov(u, a + 0.06, b - 0.06, fw.x), (b - a) / (vF2.x > 1.5 && vF2.x < 2.5 ? b - a : per), big), cv = cx * fcov(yl, y0 + 0.06, y1 - 0.06, fw.y);
  if (panes > 1.5) { float pw = (b - a) / panes, d = abs(fract((u - a) / pw + 0.5) - 0.5) * pw; cv *= 1.0 - 0.9 * clamp((0.04 + 0.5 * fw.x - d) / fw.x, 0.0, 1.0) * min(1.0, 0.08 / fw.x + 0.0) * step(0.2, u - a) * step(0.2, b - u); }
  if (cv <= 0.001) return o;
  bool kOn = kit && mod(kp, 2.0) > 0.5, kSp = kit && mod(kp, 4.0) < 0.5; float kn = floor(kp / 4.0); if (kSp && kn < 11.5) { gDif = vec4(DOOR[int(min(kn, 8.0)) - 1] * cv, cv); o.a = cv; return o; } // 문
  float room = ty > 1.5 && ty < 2.5 || ty < 0.5 ? unit : 0.0, chance = ty < 0.5 ? 0.62 : ty < 1.5 ? 0.4 : ty < 2.5 ? 0.35 : ty < 3.5 ? 0.44 : 0.38; // rules.js roomLights와 같은 비율: 사무실·잡거·저층은 층째로, 집·맨션은 방마다
  vec3 rid = vec3(sd * 113.0, k + 1.0, room + (ty < 0.5 || vF2.x > 3.5 ? len : 0.0)); float on = step(fhs(rid), chance * (1.0 - 0.5 * big) + 0.5 * big) ;
  float cool = ty > 0.5 ? step(fhs(rid + 17.0), ty > 2.5 && ty < 3.5 ? 0.82 : ty > 1.5 && ty < 2.5 ? 0.15 : 0.41) : 0.0, st = ty < 0.5 ? 7.0 + floor(5.0 * fhs(rid + 23.0)) : floor(16.0 * fhs(rid + 23.0));
  float fix = 0.0; if (kit) { on = kOn || kSp ? 1.0 : 0.0; cool = mod(floor(kp / 2.0), 2.0); st = kn; fix = 1.0; } else if ((ty > 0.5 && ty < 1.5 || ty > 2.5) && k < 12.0 && vF4.x + vF4.y + vF4.z > 0.5) { // 층마다 진짜 건물과 같은 빛
    float p4 = k < 4.0 ? vF4.x : k < 8.0 ? vF4.y : vF4.z, m6 = floor(mod(p4 / pow(64.0, mod(k, 4.0)) + 0.001, 64.0)); on = mod(m6, 2.0); cool = floor(mod(m6 / 2.0, 2.0)); st = floor(m6 / 4.0); fix = 1.0; }
  float code = ty < 0.5 ? 7008.0 + clamp(floor(fh * 100.0 + 0.5) - 270.0, 0.0, 60.0) * 16.0 + st : floor(fh * 100.0 + 0.5) * 16.0 + st, v = kSp ? 0.27 + 0.05 * (kn - 12.0) : (cool > 0.5 ? 0.982 : 0.001) + (code + 0.5) * 0.000001; // kSp: 불 켜진 현관 유리
  on *= fix > 0.5 ? step(fract(v * 53.7 + 0.31), uWinOn) : step(fhs(rid + 31.0), uWinOn);
  vec3 R = reflect(V, N); R.y = R.y * 1.2 + 0.06; float cr = clamp(dot(-V, N), 0.0, 1.0);
  float hc = fhs(rid + 41.0), kc = kit && !kOn && !kSp ? kn : 0.0; if (kit) hc = kOn || kSp ? fract(v * 37.1) : 0.15 + 0.375 * (kc < 2.5 ? kc : kc < 5.5 ? kc - 3.0 : kc - 6.0); // 커튼: 가까이서 볼 때와 같은 창에(kit/far.js code)
  vec3 dark = skyCol(normalize(R)) * mix(0.3, 1.0, pow(1.0 - cr, 3.0)) * uRefl * (0.75 + 0.35 * hc); if (hc > 0.42) dark = dark * 0.8 + (kit ? vec3(0.0) : uSkyH * (hc > 0.86 ? 0.1 : 0.17)); // 커튼(citymats.js와 같은 몫)
  float cur = kc < 2.5 ? 0.0 : clamp(kc < 5.5 ? (fcov(u, a, a + (b - a) * 0.42, fw.x) + fcov(u, a + (b - a) * 0.66, b, fw.x)) / max(cx, 0.05) : fcov(yl, mix(y0, y1, 0.42), y1, fw.y) / max(fcov(yl, y0, y1, fw.y), 0.05), 0.0, 1.0); dark *= 1.0 - cur; // 걷은 커튼·내린 블라인드
  if (kit) gDif = vec4(mix(on > 0.5 ? GLASS * 0.25 : hc > 0.42 ? (hc > 0.86 ? vec3(0.17, 0.145, 0.115) : vec3(0.27, 0.268, 0.255)) : GLASS * 0.15, kc < 5.5 ? vec3(0.258, 0.233, 0.196) : vec3(0.288, 0.3, 0.277), cur) * cv, cv);
  bool hall = kSp; float u9 = 1.0 - smoothstep(0.1, 0.9, uDayK); if (hall && u9 > 0.0) { o.rgb = (windowLight(v, uWinWarm, uWinCool, uWinI * uDayK * on, V, N, vec2(wUV.x, y + vF2.w * fh), fw) + shopDay(V, N) - uDayIn * 0.14) * cv; gDif = vec4(GLASS * 0.1 * cv, cv); o.a = cv; return o; } // 낮의 현관 유리(citymats.js와 같게)
  o.rgb = (on > 0.5 ? windowLight(v, uWinWarm, uWinCool, uWinI * uDayK, V, N, vec2(wUV.x, kit ? y + vF2.w * fh : y), fw) + dark * u9 : dark) * cv * (fix > 0.5 ? 1.0 : mix(1.0, chance * 2.0, big)); o.a = cv; return o;
}`;
export const FAR_FRAG = `
      if (vF0.x > 8.5) { if (vF1.x > 0.01) { if (vF1.y > 0.5) { totalEmissiveRadiance += vec3(1.0, 0.07, 0.04) * uSignI * 5.0 * uLampOn * beaconOn(vF1.z); diffuseColor.rgb = vec3(0.0); } /* 항공 장애등 */
          else { float nt = uSignAmb * 0.25 * (1.0 - uSgK); totalEmissiveRadiance += vColor.rgb * max(nt, vF1.x > 0.3 ? vF1.x * uSgLit * openOf(vF1.w) - uSgV : 0.0); diffuseColor.rgb = vColor.rgb * 0.85; } /* nt: 밤에 거리 불빛을 받는 몫의 어림 */  } /* 가까운 간판(fx/signlight.js)과 같은 빛: 낮에는 벽처럼 빛을 받고, 켜진 만큼만 스스로 빛난다 */ else if (vF0.x < 10.5) { totalEmissiveRadiance += vColor.rgb * uSignI * 0.75 * uLampOn; diffuseColor.rgb *= 0.3; } } // 세로 간판
      else if (vF0.x > 0.5 && abs(vWN.y) < 0.5) { vec3 fN = normalize(vWN), fV = normalize(vWP - cameraPosition); vec2 fu = vec2(dot(vWP, vF2.x > 4.5 ? normalize(vec3(-fN.z, 0.0, fN.x) + 1e-5) : vec3(-fN.z, 0.0, fN.x)), vF3.y); vec4 fw4 = farWall(fV, fN, fu, max(fwidth(vF3), 1e-5)); totalEmissiveRadiance += fw4.rgb; diffuseColor.rgb = vF2.x > 4.5 ? diffuseColor.rgb * (1.0 - gDif.a) + gDif.rgb : diffuseColor.rgb * (1.0 - 0.85 * fw4.a);
        if (vF2.x > 4.5 && vF2.z > 0.5) { float yl = mod(vF3.y, vF0.y), fy = max(fwidth(vF3.y), 1e-5), dk = clamp(fcov(yl, 0.0, 0.05, fy) + fcov(yl, vF0.y - 0.14, vF0.y, fy) + fcov(yl, 1.03, 1.1, fy) + 0.2 * fcov(yl, 0.05, 1.03, fy), 0.0, 1.0); totalEmissiveRadiance *= 1.0 - dk; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.49, 0.45), dk); } } // 살 난간이 달린 발코니·복도: 바닥 옆면과 손잡이의 밝은 줄`;
