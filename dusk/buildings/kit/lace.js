// 살과 잔물건(lace): 난간 살·창살·옥상 울타리는 셰이더가 면 위에 그리고, 내놓은 물건·빨래·자전거·깃발은 그림 한 장(models/deco90.webp)에서 오려 붙인다.
// 그림은 지금 tools/decosheet.mjs가 그린 임시 것이다. 제미나이 사진이 오면 칸만 바꾼다.
import THREE from '../../../src/three.js';
import { LBatch } from '../../city/terrain.js';
import { W } from '../../../src/util.js';
import { shadowPatch, shadowKey } from '../../fx/shadow.js'; import { TILE_U, TILE_GLSL, LAMP_GLSL } from '../../fx/lighttile.js'; import { LIFE_U, LIFE_GLSL } from '../../life.js';
import { CELL } from './cells.js';
export { CELL };
const MODE = { rail: 1, bar: 2, hedge: 2.2, fence: 3, cross: 4, net: 5, rope: 6, solid: 7, bulb: 13, cord: 14 };
// 틀까지 한 장에 그리는 살(2026-12-29, 최적화 2차): 정수 자리 = 꼴, 소수 자리 = 판의 높이나 폭 ÷ 8(8m까지). 8 창살(세로살과 위아래 틀 4.5cm), 9 창 난간의 앞(세로살과 아랫대 2.5cm·손잡이 4cm), 10 창 난간의 옆(아래 받침 2.5cm, 위 받침은 눕힌 판까지 3.5cm), 11 창 난간의 위아래에 눕힌 ㄷ 꼴(앞 가로대와 양쪽 받침 3cm)
const framed = (k, m) => k + Math.min(7.9, m) / 8;
export class Lace extends LBatch {
  constructor() { super(); this.uv = []; }
  _q(a, b, y0, y1, u0, v0, u1, v1, mode, col) { this.aux = mode; const n = this.p.length; this.vquad(a, b, y0, y1, col); if (this.p.length - n === 18) this.uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1); else for (let k = (this.p.length - n) / 3; k > 0; k--) this.uv.push(0, 0); this.aux = 0; }
  barsAt(a, b, y0, y1, kind, col) { this._q(a, b, y0, y1, 0, 0, Math.hypot(b[0] - a[0], b[1] - a[1]), y1 - y0, MODE[kind], col); }
  bars(e, t0, t1, y0, y1, o, kind, col) { this.barsAt(this.pt(e, t0, o), this.pt(e, t1, o), y0, y1, kind, col); }
  /** 창살: 세로살과 위아래 틀을 한 장으로(전에는 틀 둘이 따로 면이었다). a·c·y0·y1은 틀의 바깥 끝. 살의 자리는 왼쪽 끝에서 1cm 안쪽부터 잰다 */
  grille(e, a, c, y0, y1, o, col) { this._q(this.pt(e, a, o), this.pt(e, c, o), y0, y1, -0.01, 0, c - a - 0.01, y1 - y0, framed(8, y1 - y0), col); }
  /** 창 난간: 앞 한 장, 옆 두 장, 위아래에 눕힌 ㄷ 꼴 두 장(가로대와 받침의 두께)으로 열 면. 전에는 가로대 둘과 받침 넷이 상자 여섯(72면)이었다. y: 창턱의 높이, 난간은 그 위 4.5~42cm. o: 벽에서 앞면까지 */
  winRail(e, a, c, y, o, col) {
    const A = this.pt(e, a, 0), C = this.pt(e, c, 0), a1 = this.pt(e, a, o), c1 = this.pt(e, c, o), W9 = c - a, yb = y + 0.045, yt = y + 0.42;
    this._q(a1, c1, yb, yt, 0, 0, W9, yt - yb, framed(9, yt - yb), col); for (const [p, q] of [[A, a1], [c1, C]]) this._q(p, q, yb, yt - 0.005, 0, 0, o, yt - yb - 0.005, framed(10, yt - yb - 0.005), col);
    for (const [h, d] of [[y + 0.385, 0], [yb + 0.002, 0.008]]) { this.aux = framed(11, W9); const n = this.p.length, P = (t, z) => W(this.pt(e, t, z), h), q = 0.001; this.quad(P(a - q, o), P(c + q, o), P(c + q, 0), P(a - q, 0), col); /* 옆 판을 1mm 뚫고 나온다: 변끼리 딱 맞대면 이음매에 벽이 점점이 비친다 */ if (this.p.length - n === 18) this.uv.push(0, d, W9, d, W9, d + o, 0, d, W9, d + o, 0, d + o); else for (let k = (this.p.length - n) / 3; k > 0; k--) this.uv.push(0, 0); this.aux = 0; } }
  /** 매단 알전구를 그림 두 장(네 면)으로: 유리알은 늘 나를 보는 판, 그 위의 소켓과 전선은 세로축으로만 도는 판. 판은 꼭짓점 셰이더가 uv(m)만큼 편다(여기서는 0.2mm짜리 점). y: 유리알 바닥, top: 전선 끝(절대 높이) */
  bulb(p, y, top, glass, cord) {
    const dy = this.dy, fn = this.fn, e = 1e-4, put = (mode, ya, yb, x, v0, v1, col) => { this.aux = mode; const n = this.p.length; this.quad([p[0] - e, ya, -p[1]], [p[0] + e, ya, -p[1]], [p[0] + e, yb, -p[1]], [p[0] - e, yb, -p[1]], col); if (this.p.length - n === 18) this.uv.push(-x, v0, x, v0, x, v1, -x, v0, x, v1, -x, v1); else for (let k = (this.p.length - n) / 3; k > 0; k--) this.uv.push(0, 0); }; this.dy = 0; this.fn = null;
    this.as(0.076, () => { put(MODE.bulb, y + 0.038 - e, y + 0.038 + e, 0.041, -0.041, 0.047, glass); put(MODE.cord, y + 0.072, top, 0.022, 0.072, top - y, cord); }); this.aux = 0; this.dy = dy; this.fn = fn; }
  /** 노랑·검정 줄(トラロープ) p → q. 높이 zp·zq(절대), 굵기 w. 세 가닥을 꼰 것이라(노랑 둘, 검정 하나) 무늬는 셰이더가 비스듬한 줄로 그린다. ground: 땅에 붙인 것(눕힌 면만)
   *  근거: 「3ツ打ち(黄2、黒1)」, 쓰는 곳은 주차장 칸 나누기 https://www.monotaro.com/s/c-121307/?si=5 (2026-12-27에 확인). 전에는 60cm마다 노랑·검정이 번갈았다 */
  rope(p, q, zp, zq, w = 0.012, ground = false) {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 0.02) return; const L = Math.hypot(l, zq - zp), n = [(-(q[1] - p[1]) / l) * w / 2, ((q[0] - p[0]) / l) * w / 2], dy = this.dy, fn = this.fn; this.aux = MODE.rope; this.dy = 0; this.fn = null; // 높이를 절대값으로 받는다(건물마다 올린 dy가 남아 있어서 줄이 두 배 높이에 떴다)
    const put = (...v) => { const k = this.p.length; this.quad(...v, [1, 1, 1]); if (this.p.length - k === 18) this.uv.push(0, 0, L, 0, L, w, 0, 0, L, w, 0, w); else for (let i = (this.p.length - k) / 3; i > 0; i--) this.uv.push(0, 0); };
    if (!ground) put([p[0], zp - w / 2, -p[1]], [q[0], zq - w / 2, -q[1]], [q[0], zq + w / 2, -q[1]], [p[0], zp + w / 2, -p[1]]);
    put([p[0] - n[0], zp, -(p[1] - n[1])], [q[0] - n[0], zq, -(q[1] - n[1])], [q[0] + n[0], zq, -(q[1] + n[1])], [p[0] + n[0], zp, -(p[1] + n[1])]); this.aux = 0; this.dy = dy; this.fn = fn; }
  /** lit: 가게 불빛을 받는 자리(가게 앞). 0.72면 안에 등이 든 판(입간판) */
  cellAt(a, b, y0, y1, name, part = 1, lit = false) { const c = CELL.at[name]; if (!c) return; this._q(a, b, y0, y1, c[0], c[1], c[0] + (c[2] - c[0]) * part, c[3], lit === true ? 0.6 : lit || 0.5, [1, 1, 1]); }
  cell(e, t0, t1, y0, y1, o, name, part = 1, lit = false) { this.cellAt(this.pt(e, t0, o), this.pt(e, t1, o), y0, y1, name, part, lit); }
  /** 아무렇게나 기운 네 점 [x, y, 높이](왼아래, 오른아래, 오른위, 왼위)에 그림 한 칸을 붙인다. 높이는 절대값. u0·u1·v0·v1: 칸 안에서 쓸 몫(시장 좌판. lots/stalls.js, 2026-12-29) */
  leaf(P, name, { lit = false, u0 = 0, u1 = 1, v0 = 0, v1 = 1 } = {}) { const c = CELL.at[name]; if (!c) return; const f = (a, b, k) => a + (b - a) * k, U0 = f(c[0], c[2], u0), U1 = f(c[0], c[2], u1), V0 = f(c[1], c[3], v0), V1 = f(c[1], c[3], v1); this._f(P, lit === true ? 0.6 : lit || 0.5, [U0, V0, U1, V0, U1, V1, U0, V1], [1, 1, 1]); }
  /** 그림 없이 색만 있는 얇은 면(두 쪽 다 보인다): 파라솔·깃발. w: 바람에 흔들리는 몫(점마다 0~1), 없으면 안 흔들린다 */
  cloth(P, col, w = null) { this._f(P, MODE.solid, (w || [0, 0, 0, 0]).flatMap(v => [v, 0]), col); }
  _f(P, mode, uv, col) { const dy = this.dy, fn = this.fn, n = this.p.length, Q = P.map(p => [p[0], p[2], -p[1]]), I = P.length === 3 ? [0, 1, 2] : [0, 1, 2, 0, 2, 3]; this.dy = 0; this.fn = null; this.aux = mode; if (P.length === 3) this.tri(Q[0], Q[1], Q[2], col); else { this.tri(Q[0], Q[1], Q[2], col); this.tri(Q[0], Q[2], Q[3], col); } if (this.p.length - n === I.length * 3) for (const i of I) this.uv.push(uv[2 * i], uv[2 * i + 1]); else for (let k = (this.p.length - n) / 3; k > 0; k--) this.uv.push(0, 0); this.aux = 0; this.dy = dy; this.fn = fn; }
  pack(o, opt) { return super.pack(o, { ...opt, ex: [[this.uv, 2]], names: ['uv'] }); }
  free() { super.free(); this.uv = []; }
}
export function laceMaterial(LU) {
  const tex = new THREE.TextureLoader().load(new URL('../../models/deco90.webp', import.meta.url).href); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const uMS = { value: 0 }, uWT = { value: 0 }; // uWT: 깃발이 흔들리는 시계
  // 지금 그리는 그림판에 MSAA가 있나(거울 그림·낮은 화질에는 없다)
  // 알파 투 커버리지: 전에는 덮은 몫만큼 화소를 통째로 흩뿌려서 난간 살이 구슬 꿴 줄처럼 보였다(2026-12-24)
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  mat.userData.before = r => { uWT.value = (performance.now() * 0.001) % 4096; uMS.value = r.getRenderTarget()?.samples > 0 ? 1 : 0; };
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, LU, LIFE_U, TILE_U, { tDeco: { value: tex }, uMS, uWT });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aLit, aHr; uniform float uWT; flat varying float vM, vOp, vBase; varying vec2 vL; varying vec3 vWP; ' + LIFE_GLSL).replace('#include <begin_vertex>', '#include <begin_vertex>\nvOp = openOf(aHr); if (vOp < 0.01) transformed.y -= 80.0; vM = aLit; vL = uv; if (vM > 6.5 && vM < 7.5 && uv.x > 0.0) { vec3 q9 = (modelMatrix * vec4(transformed, 1.0)).xyz; float g9 = 0.55 + 0.45 * sin(uWT * 0.7 + q9.x * 0.05 + q9.z * 0.07); transformed += uv.x * g9 * vec3(0.09 * sin(uWT * 3.1 + q9.x * 2.3 + q9.z * 1.1), 0.03 * sin(uWT * 4.3 + q9.x * 1.7), 0.09 * cos(uWT * 2.7 + q9.z * 2.1 + q9.x)); } /* 삼각 깃발: 바람 */ if (vM > 12.5) { vec3 v9 = (modelMatrix * vec4(transformed, 1.0)).xyz - cameraPosition, r9 = normalize(vec3(-v9.z, 0.0, v9.x) + vec3(1e-5, 0.0, 0.0)); transformed += r9 * uv.x + (vM < 13.5 ? cross(r9, normalize(v9)) * uv.y : vec3(0.0)); } /* 알전구: 판을 내 쪽으로 편다 */ \n#ifdef USE_COLOR_ALPHA\nvBase = color.a * 511.9921875 - 64.0;\n#else\nvBase = 0.0;\n#endif\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
flat varying float vM, vOp, vBase; varying vec2 vL; varying vec3 vWP; uniform sampler2D tDeco, tLightW; uniform vec4 uLightRectW; uniform float uMS, uDayK, uLampOn, uWallL, uSignI; vec3 lGlow = vec3(0.0);
${TILE_GLSL}${LAMP_GLSL}
float lSlat(float x, float pitch, float w, float f) { float d = abs(fract(x / pitch + 0.5) - 0.5) * pitch; return mix(clamp((0.5 * (w + f) - d) / f, 0.0, min(1.0, w / f)), w / pitch, smoothstep(0.3, 0.62, f / pitch)); } // 한 화소가 살 간격의 절반을 넘으면 살을 하나씩 그릴 수 없다: 고른 몫으로 바꾼다(2026-12-29: 멀리 선 외복도 난간에 물결 무늬가 졌고, 더 멀면 난간이 옅어졌다)
float lEnds(float y, float h, float a, float b, float f) { return clamp(max(a - y, y - h + b) / f + 0.5, 0.0, 1.0); } // 판의 아래 a, 위 b만큼
float lDither() { vec2 p = mod(floor(gl_FragCoord.xy), 4.0); float a = mod(p.x, 2.0), b = mod(p.y, 2.0), c = floor(p.x / 2.0), d = floor(p.y / 2.0); return (4.0 * mod(2.0 * b + 3.0 * a, 4.0) + mod(2.0 * d + 3.0 * c, 4.0) + 0.5) / 16.0; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  diffuseColor.a = 1.0; { float cover; vec2 f = max(fwidth(vL), vec2(1e-5)); if (uMS < 0.5 && (vM > 7.5 || abs(vM - 2.2) < 0.05)) f = vec2(1e-5); // 면이었다가 살 그림이 된 것은 모서리 다듬기가 없는 그림판에서 면처럼 딱 잘린다(흩뿌리면 점선으로 보인다)
   
    if (vM < 0.75) { vec4 t = texture2D(tDeco, vL); diffuseColor.rgb = t.rgb; cover = t.a; }
    else if (vM < 1.5) cover = lSlat(vL.x, 0.12, 0.022, f.x);
    else if (vM < 2.5) cover = lSlat(vL.x, 0.115, vM > 2.1 ? 0.0188 : 0.02, f.x); // 2.2: 집 담의 세로살(11cm마다 1.8cm)
    else if (vM < 3.5) cover = max(lSlat(vL.x, 1.4, 0.05, f.x), lSlat(vL.y - 0.02, 0.35, 0.04, f.y));
    else if (vM > 13.5) { float r = vL.y < 0.13 ? 0.019 : 0.006; cover = clamp((min(vL.x + 0.5 * f.x, r) - max(vL.x - 0.5 * f.x, -r)) / f.x, 0.0, 1.0); if (vL.y < 0.13) diffuseColor.rgb = vec3(0.0168, 0.0194, 0.0232); } // 알전구의 소켓과 전선
    else if (vM > 12.5) { float g = max(f.x, f.y), n = abs(vL.x) - mix(0.0335, 0.019, smoothstep(0.015, 0.045, vL.y)); cover = max(clamp(0.5 - (length(vL) - 0.038) / g, 0.0, 1.0), step(0.015, vL.y) * step(vL.y, 0.045) * clamp(0.5 - n / g, 0.0, 1.0)); lGlow = diffuseColor.rgb * uSignI * 1.7 * uLampOn; diffuseColor.rgb *= mix(1.0, 0.25, uLampOn); } // 알전구의 유리알: 둥근 배와 목. 밝기는 거리 재질의 등(aLit -1.7)과 같다
    else if (vM > 7.5) { float k9 = floor(vM), h9 = (vM - k9) * 8.0; // 틀까지 한 장에 그리는 살(위 framed)
      if (k9 < 8.5) cover = max(lSlat(vL.x, 0.115, 0.02, f.x), lEnds(vL.y, h9, 0.045, 0.045, f.y));
      else if (k9 < 9.5) cover = max(lSlat(vL.x, 0.115, 0.02, f.x), lEnds(vL.y, h9, 0.025, 0.04, f.y));
      else if (k9 < 10.5) cover = lEnds(vL.y, h9, 0.025, 0.035, f.y);
      else cover = max(lEnds(vL.x, h9, 0.03, 0.03, f.x), clamp((0.03 - vL.y) / f.y + 0.5, 0.0, 1.0)); }
    else if (vM > 6.5) cover = 1.0; // 색만 있는 천(파라솔·깃발)
    else if (vM > 5.5) { float s = vL.x / 0.038 + vL.y / 0.036, w = fwidth(s), k = 1.0 - smoothstep(0.1667 - 0.5 * w, 0.1667 + 0.5 * w, abs(fract(s) - 0.5)); cover = 1.0; diffuseColor.rgb = mix(vec3(0.58, 0.36, 0.022), vec3(0.018, 0.018, 0.020), mix(k, 0.333, smoothstep(0.35, 0.9, w))); } // 노랑·검정 줄: 굵기 12mm면 한 바퀴에 38mm쯤(굵기의 세 곱, Claude)
    else if (vM > 4.5) { vec2 d = vec2(vL.x + vL.y, vL.x - vL.y) * 0.7071, fd = max(fwidth(d), vec2(1e-5)); cover = max(lSlat(d.x, 0.05, 0.004, fd.x), lSlat(d.y, 0.05, 0.004, fd.y)); } // 그물 울타리(학교): 5cm 마름모
    else { float x = mod(vL.x, 1.0), y = vL.y / 1.0; cover = max(max(lSlat(x - y, 1.0, 0.06, f.x + f.y), lSlat(x + y, 1.0, 0.06, f.x + f.y)), lSlat(vL.x, 1.0, 0.05, f.x)); }
    if (vOp < 0.99) cover *= step(lDither(), vOp); // 가게가 닫히는 동안: 포렴과 내놓은 물건이 흩어지며 걷힌다(life.js)
    if (vM > 0.7 && vM < 0.75) lGlow = diffuseColor.rgb * 0.8 * uLampOn; // 안에 등이 든 입간판
    else if (vM > 0.55 && vM < 0.75) lGlow = diffuseColor.rgb * vec3(1.0, 0.84, 0.64) * 0.34 * uDayK; // 가게 앞: 가게 불빛(낮에는 바깥빛에 묻힌다. 2026-12-27: 그늘의 과일이 낮에도 불 켜진 듯했다)
    if (uMS > 0.5) { diffuseColor.a = clamp(cover + (lDither() - 0.5) * 0.25 * step(cover, 0.97), 0.0, 1.0); if (diffuseColor.a < 0.1) discard; } // 모서리 다듬기가 있는 그림판: 덮은 몫을 표본 넷에 나눈다. 넷 사이의 나머지만 흩뿌린다
    else if (cover < 0.04 || cover < mix(lDither(), 0.5, step(0.97, cover))) discard; }`).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (vM > 12.5) { vec2 q9 = clamp(vec2(vL.x, vM < 13.5 ? vL.y : 0.0) / (vM < 13.5 ? 0.041 : vL.y < 0.13 ? 0.02 : 0.0065), -1.0, 1.0); normal = normalize(vec3(q9, sqrt(max(1.0 - dot(q9, q9), 0.04)))); } /* 알전구: 판이지만 둥글게 빛을 받는다 */').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += lGlow; if (uWallL > 0.0) totalEmissiveRadiance += texture2D(tLightW, (vec2(vWP.x, -vWP.z) - uLightRectW.xy) * uLightRectW.zw).rgb * diffuseColor.rgb * (uWallL * 0.2 * exp(-max((abs(vBase) > 0.004 ? vWP.y - vBase : vWP.y - texture2D(tGndH, (vec2(vWP.x, -vWP.z) - uLightRectW.xy) * uLightRectW.zw).r) - 0.4, 0.0) / 4.5)); /* 밤에는 벽(citymats.js)과 같은 거리 불빛을 받는다(2026-12-28: 깃발·빨래가 밝은 가게 앞에서도 까맸다) */\nif (uWallL > 0.0 && (vM > 7.5 || abs(vM - 2.2) < 0.05)) { vec2 pG = vec2(vWP.x, -vWP.z); vec3 n9 = inverseTransformDirection(normal, viewMatrix); float y9 = overGnd(pG, vWP.y, vBase); totalEmissiveRadiance += diffuseColor.rgb * (lampWall(pG, vec2(n9.x, -n9.z), y9) + lampTop(pG, y9) * max(n9.y, 0.0)); } /* 상자였다가 살 그림이 된 것(난간의 틀·담의 세로살)은 거리의 등도 벽(matV)과 같이 받는다 */');
    shadowPatch(sh);
  };
  mat.customProgramCacheKey = () => 'lace14' + shadowKey();
  return mat;
}
