// 초저녁 거리의 차. 「차 모델 바꾸기」(2026-12-16, 예오스: 자동차 모델을 바꿀 시점이 됐다. 공개 모델로) 세 모델(models/car_*.glb, 출처는 models/차_출처.txt)을 인스턴싱으로 그린다.
// - 종류(KINDS): 승용차(kiri), 큰 승용차(crown), 택시(crown에 지붕 표시등과 초록 번호판), 트럭(lct). 비율·색·길이는 Claude가 정했다.
// - 모델마다 세 벌: 가까운 차(면 5~9천), 먼 차(_far, 4천 안팎), 아주 먼 차(models/carlow.glb, 천 면. 2026-12-26, 성능 점검 3-3). 긴 렌즈로 당기면 멀어도 가까운 벌을 쓴다(eye).
// - 등 뒤의 차는 본 화면과 반사에 그리지 않는다(fx/wedge.js). 그림자는 따로 둔 아주 먼 벌(차 하나에 천 면, 그리기 한 번)이 드리운다: 가까운 그림에는 내 둘레 차만, 먼 그림에는 세워 둔 차 전부. 세워 둔 차는 「서 있는 것」이다(예전에는 매 프레임 44만 면을 다시 그렸다).
// - 바깥에서는 유리가 어두운 반사면이라 안이 안 보인다(예오스: 3인칭으로 보는 차에 사람은 필요 없다). 실내는 이 파일에 없다.
// 차의 움직임은 citytraffic.js가 정한다(신호 주기 signalAt과 차 색 PAINT는 여기 있다). 예전 T자 거리의 차(Traffic)는 2026-12-12에 지웠다.
// 수치는 전부 Claude가 정한 것이다(예오스가 정한 값 아님).
import { TILE_U, TILE_GLSL, LAMP_GLSL } from '../fx/lighttile.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { shadowPatch, shadowKey, SHADOW_NEAR_LAYER, SHADOW_FAR_LAYER, SHADOW_DYN_LAYER, castMesh, castReach } from '../fx/shadow.js';
import { Wedge } from '../fx/wedge.js'; import { BUS, BUS_LAMP } from './busplan.js';
import { sheetCanvas } from '../fx/smalltex.js';

export const MAXC = 16;                 // 바닥·비 셰이더가 불빛을 그리는 차의 최대 수(셰이더 배열 크기와 같다). 「차 늘리기」(2026-12-12) 도시에서는 이보다 많이 다니고, 불빛은 가까운 16대만 그린다
export const MAXPARK = 110;             // 「세워 둔 차」(2026-12-13) 한 번에 그리는 세워 둔 차의 최대 수(가까운 것부터). 수치는 Claude가 정했다
export const MAXCAR = 28;               // 「차 늘리기」 한 번에 그리는 차의 최대 수(도시). 수치는 Claude가 정했다
// 신호 주기(초): 큰길 초록 → 노랑 → 모두 빨강 → 옆길 초록 → 노랑 → 모두 빨강
export const CYCLE = [['g', 'r', 24], ['y', 'r', 3], ['r', 'r', 2], ['r', 'g', 14], ['r', 'y', 3], ['r', 'r', 2]];
const CYC_T = CYCLE.reduce((s, c) => s + c[2], 0);
export function signalAt(t) {
  let u = ((t % CYC_T) + CYC_T) % CYC_T;
  for (const [m, c, d] of CYCLE) { if (u < d) return { main: m, cross: c, left: d - u }; u -= d; }
  return { main: 'r', cross: 'r', left: 0 };
}
// 차 색: 그 시절 흔하던 흰색·은색이 많고, 짙은 남색·자주·베이지·검정·짙은 초록이 섞인다
export const PAINT = [['#e9e7df', 5], ['#b9bcc0', 3], ['#2a3550', 1.4], ['#5c2430', 1.2], ['#b8a588', 1.2], ['#17181b', 1.2], ['#2f4a3e', 0.8], ['#8c1f24', 0.6]];

const SKY_GLSL = `
vec3 carSkyCol(vec3 r){
  float t = max(r.y, 0.0);
  vec3 c = mix(uSkyH, uSkyM, smoothstep(0.0, 0.3, t)); c = mix(c, uSkyZ, smoothstep(0.25, 0.95, t));
  return r.y > 0.0 ? c : mix(uSkyH * 0.3, vec3(0.02, 0.022, 0.03), smoothstep(0.0, 0.2, -r.y));
}`;
/** 차 몸통·유리에 하늘이 비치게(정면은 옅고 비스듬할수록 진하다) */
export function skyish(mat, sky, f0, k, mask = false) { // mask: 그림의 알파가 크롬처럼 반짝이는 정도(0~1)
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, sky, TILE_U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCW; varying vec3 vCN; varying float vCY;').replace('#include <begin_vertex>', `#include <begin_vertex>
      mat4 cm = modelMatrix;
      #ifdef USE_INSTANCING
      cm = modelMatrix * instanceMatrix;
      #endif
      vCW = (cm * vec4(transformed, 1.0)).xyz; vCN = normalize(mat3(cm) * objectNormal); vCY = transformed.y;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCW; varying vec3 vCN; varying float vCY; uniform vec3 uSkyZ, uSkyM, uSkyH;' + SKY_GLSL + TILE_GLSL + LAMP_GLSL)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { vec3 V = normalize(vCW - cameraPosition), N = normalize(vCN); if (dot(N, V) > 0.0) N = -N;
        float cv = clamp(dot(-V, N), 0.0, 1.0); totalEmissiveRadiance += diffuseColor.rgb * lampAll(vec2(vCW.x, -vCW.z), N, max(vCY, 0.0)); // 가로등 빛(2026-12-28. 전에는 가로등 밑의 차도 캄캄했다)
        totalEmissiveRadiance += carSkyCol(reflect(V, N)) * (${f0.toFixed(3)} + ${(1 - f0).toFixed(3)} * pow(1.0 - cv, 5.0)) * ${k.toFixed(3)}${mask ? ' * mix(0.25, 1.0, diffuseColor.a) + carSkyCol(reflect(V, N)) * 0.42 * diffuseColor.a' : ''}; }`);
    shadowPatch(sh);
  };
  mat.customProgramCacheKey = () => 'carSky' + f0 + k + mask + shadowKey();
  return mat;
}

/** 뒷등: 그림에서 빨간 자리만 켜지고(인스턴스 색), 흰 자리(후진등)는 꺼진 렌즈로 남는다 */
function redLens(mat) {
  mat.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `
    { float rd = smoothstep(1.3, 2.2, diffuseColor.r / (diffuseColor.b + 0.03));
      #ifdef USE_COLOR
      diffuseColor.rgb = mix(diffuseColor.rgb * 0.05, diffuseColor.rgb * vColor.rgb, rd);
      #endif
    }`); };
  mat.customProgramCacheKey = () => 'carTail'; return mat;
}
const CROWN = { tx: -2.26, ty: 0.78, tz: 0.68, bf: [2.2, 0.62, 0.62], br: [-2.285, 0.72, 0.72] };
/** lamp: 뒷등 자리(tx, ty, ±tz)와 깜빡이 자리(bf 앞, br 뒤. 차 좌표) */
/** 깜빡이(2026-12-17): 꺾기 30m 앞부터 다 꺾을 때까지. 0 안 켬, 1 왼쪽, -1 오른쪽 */
export function blinkOf(c) { if (c.sgn) return c.sgn; /* 정류장에 드나드는 버스 */ const t = c.leg.kind === 'turn' ? c.leg : c.turn && c.leg.L - c.s < 30 ? c.turn : null; if (!t) return 0; const d = Math.atan2(Math.sin(t.H[t.H.length - 1] - t.H[0]), Math.cos(t.H[t.H.length - 1] - t.H[0])); return Math.abs(d) < 0.35 ? 0 : d > 0 ? 1 : -1; }
export const blinkOn = t => (t * 1.4) % 1 < 0.55;
/** 재질 이름표: 길이(half: 반 길이, 움직임이 쓴다), 색, 뽑히는 무게(w), 세워 둔 차로 뽑히는 무게(pw) */
export const KINDS = {
  kiri: { model: 'kiri', half: 2.17, lamp: { tx: -2.06, ty: 0.735, tz: 0.6, bf: [2.03, 0.63, 0.7], br: [-2.08, 0.735, 0.7] }, w: 0.54, pw: 0.6, paint: PAINT },
  crown: { model: 'crown', half: 2.34, lamp: CROWN, w: 0.18, pw: 0.4, paint: [['#e9e7df', 3], ['#17181b', 3], ['#b9bcc0', 2], ['#2a3550', 1.4], ['#5c2430', 0.6]] },
  taxi: { model: 'crown', half: 2.34, lamp: CROWN, w: 0.17, pw: 0, paint: [['#101114', 5], ['#11162a', 1.5], ['#2f4a3e', 1], ['#e9e7df', 1]] },
  truck: { model: 'lct', half: 3.02, lamp: { tx: -2.88, ty: 0.6, tz: 0.78, bf: [2.83, 0.84, 0.95], br: [-2.9, 0.6, 0.92] }, w: 0.11, pw: 0, paint: [['#e9e7df', 6], ['#b9bcc0', 2], ['#3b5f8c', 1]] },
  bus: { model: null, half: BUS.half, lamp: BUS_LAMP, w: 0, pw: 0, paint: [['#e9e3d1', 1]] }, // 노선버스(2026-12-28): 그리기는 bus.js, 몇 대를 어디에 두는지는 worldtraffic.js
};
const pick = (k, list, w) => { const sum = list.reduce((a, p) => a + w(p), 0); let x = k * sum; for (const p of list) if ((x -= w(p)) <= 0) return p; return list[0]; };
/** 0~1 두 값으로 종류와 색을 고른다. ok(종류 이름): 쓸 수 있는 종류만 */
export function pickCar(a, b, key = 'w', ok = null) { const ks = Object.keys(KINDS).filter(k => KINDS[k][key] > 0 && (!ok || ok(k))), kind = pick(a, ks, k => KINDS[k][key]); return { kind, paint: pick(b, KINDS[kind].paint, p => p[1])[0] }; }

const CAR_EXT = '.glb', NEAR = 28, MIDF = 46; // NEAR: 이 안의 차는 가까운 벌로 그린다(m, 화각 62도 기준). MIDF: 이 밖은 아주 먼 벌(1080p에서 1m가 20화소쯤)
/** 같은 재질로 그릴 모양들을 하나로 */
function joinGeo(L) { let nv = 0, ni = 0; for (const g of L) { nv += g.attributes.position.count; ni += g.index.count; } const o = new THREE.BufferGeometry(), ix = new Uint16Array(ni); for (const [k, s] of [['position', 3], ['normal', 3], ['uv', 2]]) { const a = new Float32Array(nv * s); let v = 0; for (const g of L) { const b = g.attributes[k]; for (let i = 0; i < b.count; i++) for (let c = 0; c < s; c++) a[v++] = b.getComponent(i, c); } o.setAttribute(k, new THREE.BufferAttribute(a, s)); } let v = 0, q = 0; for (const g of L) { for (let i = 0; i < g.index.count; i++) ix[q++] = g.index.getX(i) + v; v += g.attributes.position.count; } o.setIndex(new THREE.BufferAttribute(ix, 1)); return o; }
/** base: models 폴더의 주소. eye(): 눈 [x, y, 화각 배율(62도가 1, 당길수록 작다)]. cam: 보는 카메라(등 뒤의 차를 빼는 데 쓴다) */
export async function loadCars(base, sky, eye = null, cam = null) {
  const names = [...new Set(Object.values(KINDS).map(k => k.model).filter(Boolean))], load = async n => { const url = new URL('car_' + n + CAR_EXT, base).href; return await new GLTFLoader().loadAsync(url); };
  const [low, ...files] = await Promise.all([new GLTFLoader().loadAsync(new URL('carlow.glb', base).href).catch(e => (console.warn('carlow.glb', e), null)), ...names.map(load)]), warm = new THREE.Color(1.0, 0.93, 0.78);
  const paint = skyish(new THREE.MeshLambertMaterial({ color: '#ffffff' }), sky, 0.04, 0.55), glass = skyish(new THREE.MeshLambertMaterial({ color: '#06080d', side: THREE.DoubleSide }), sky, 0.12, 0.9);
  const _m = new THREE.Matrix4(), _t9 = new THREE.Matrix4(), _w = new THREE.Matrix4(), _r = new THREE.Matrix4(), _f = new THREE.Matrix4(), _q = new THREE.Matrix4(), _c = new THREE.Color();
  // 번호판(2026-12-17): 차마다 다른 번호. 흰 판(자가용) 16장, 초록 판(영업용: 택시·트럭) 16장을 한 그림에 그려 두고 차 번호로 고른다. 지명과 번호는 지어낸 조합이다
  const PLN = 16, plMap = (() => {
    const [c, g] = sheetCanvas(1024, 1024), R = k => { const x = Math.sin(k * 127.1 + 11.7) * 43758.5; return x - Math.floor(x); }, kana = 'さすせそたちつてとなにぬねのはひふほまみむめもやゆよ', biz = 'あいうえかきくけこ'; g.textBaseline = 'middle'; g.textAlign = 'center';
    for (let i = 0; i < PLN * 2; i++) { const x = (i % 4) * 256, y = Math.floor(i / 4) * 128, gr = i >= PLN, fg = gr ? '#eef2ea' : '#1d5a3c'; g.fillStyle = gr ? '#1c5a3a' : '#eceee8'; g.fillRect(x, y, 256, 128); g.strokeStyle = fg; g.globalAlpha = 0.5; g.lineWidth = 3; g.strokeRect(x + 5, y + 5, 246, 118); g.globalAlpha = 1; g.fillStyle = fg;
      g.font = '600 30px "Noto Sans JP", "Yu Gothic", "Hiragino Sans", sans-serif'; g.fillText(['横浜', '川崎', '湘南', '品川'][Math.floor(R(i) * 4)] + ' ' + (gr ? [100, 500, 501, 130][Math.floor(R(i + 40) * 4)] : [300, 301, 500, 502, 530][Math.floor(R(i + 40) * 5)]), x + 128, y + 30);
      g.font = '600 28px "Noto Sans JP", "Yu Gothic", "Hiragino Sans", sans-serif'; const ks = gr ? biz : kana; g.fillText(ks[Math.floor(R(i + 80) * ks.length)], x + 30, y + 84);
      const d = k => Math.floor(R(i * 7 + k + 3) * 10), n = `${1 + Math.floor(R(i * 7 + 2) * 9)}${d(1)}-${d(2)}${d(3)}`; g.font = '700 66px "Barlow Condensed", "Arial Narrow", Arial, sans-serif'; g.fillText(n, x + 148, y + 84, 190); }
    const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  })();
  const plMat = skyish(new THREE.MeshLambertMaterial({ map: plMap }), sky, 0.03, 0.2); { const f = plMat.onBeforeCompile; plMat.onBeforeCompile = sh => { f(sh); sh.vertexShader = 'attribute float aPl;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n{ float k = floor(aPl + 0.5); vMapUv = (uv * vec2(0.98, 0.96) + vec2(0.01, 0.02) + vec2(mod(k, 4.0), floor(k / 4.0))) / vec2(4.0, 8.0); }'); }; const k = plMat.customProgramCacheKey; plMat.customProgramCacheKey = () => 'plate' + k(); }
  /** 판마다 그림 자리를 0~1로(사각형마다 네 점) */
  const plGeo = g0 => { const g = g0.clone(), p = g.attributes.position, u = new Float32Array(p.count * 2), nx = g.attributes.normal; for (let i = 0; i < p.count; i++) { const f = nx.getX(i) > 0 ? 1 : -1; let y0 = 9, y1 = -9, z0 = 9, z1 = -9; for (let k = 0; k < p.count; k++) if ((nx.getX(k) > 0 ? 1 : -1) === f) { y0 = Math.min(y0, p.getY(k)); y1 = Math.max(y1, p.getY(k)); z0 = Math.min(z0, p.getZ(k)); z1 = Math.max(z1, p.getZ(k)); } const s = (p.getZ(i) - z0) / (z1 - z0); u[i * 2] = f > 0 ? 1 - s : s; u[i * 2 + 1] = 1 - (p.getY(i) - y0) / (y1 - y0); } g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); return g; };
  const blMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 2.3, 0.12) }), blGeo = new THREE.BoxGeometry(0.03, 0.075, 0.15);
  const models = {}; names.forEach((n, i) => {
    const car = files[i].scene.getObjectByName('car'), geo = {}; let map = null; for (const o of car.children) { geo[o.name] = o.geometry; map ||= o.material.map; }
    map.anisotropy = 8; const tex = skyish(new THREE.MeshLambertMaterial({ map }), sky, 0.03, 0.8, true);
    for (const f of ['', '_far']) geo['plate' + f] = plGeo(geo['plate' + f]);
    { const L = low?.scene.getObjectByName(n); if (L) { for (const o of L.children) geo[o.name.slice(n.length + 1) + '_low'] = o.geometry; geo.plate_low = geo.plate_far; geo.off_low = joinGeo([geo.tex_low, geo.headlight_low, geo.taillight_low]); } } // off_low: 세워 둔 차는 등도 그림 재질이라 몸통과 한 덩이
    const cast = joinGeo(geo.tex_low ? [geo.paint_low, geo.glass_low, geo.tex_low] : [geo.paint_far, geo.glass_far, geo.tex_far]); // 그림자를 드리울 모양
    models[n] = { geo, cast, wheels: car.userData.wheels, mat: { paint, glass, tex, plate: plMat, wheel: tex, wheelr: tex, headlight: new THREE.MeshBasicMaterial({ map, color: warm.clone().multiplyScalar(n === 'crown' ? 10 : 26) }), taillight: redLens(new THREE.MeshBasicMaterial({ map, color: new THREE.Color(5, 5, 5) })), lamp: new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.8, 0.5).multiplyScalar(1.5) }) } };
  });
  const ONLY = { lamp: k => k === 'taxi' };
  // 모델·벌·재질마다 인스턴스 메시 하나. 바퀴는 차마다 넷. off: 「세워 둔 차」 불을 끈 차
  const makeSet = (max, off = false) => {
    const parts = [], group = new THREE.Group(), W = new Wedge();
    for (const [n, M] of Object.entries(models)) for (const [gn, g] of Object.entries(M.geo)) {
      const lod = gn.endsWith('_far') ? 1 : gn.endsWith('_low') ? 2 : 0; let name = gn.replace(/_(far|low)$/, ''); if (lod === 2 && (off ? name === 'tex' || name === 'headlight' || name === 'taillight' : name === 'off')) continue; if (name === 'off') name = 'tex';
      const isWheel = name.startsWith('wheel'), lit = name === 'headlight' || name === 'taillight' || name === 'lamp';
      const N = isWheel ? max * 4 : max, im = new THREE.InstancedMesh(name === 'plate' ? g.clone() : g, off && lit && name !== 'lamp' /* 역 앞에서 손님을 기다리는 택시는 지붕의 등이 켜져 있다 */ ? M.mat.tex : M.mat[name], N); im.count = 0; im.visible = false; im.frustumCulled = false; im.castShadow = im.receiveShadow = false;
      if (name === 'paint' || (!off && name === 'taillight')) im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3);
      if (name === 'plate') im.geometry.setAttribute('aPl', new THREE.InstancedBufferAttribute(new Float32Array(N), 1));
      const p = { im, isWheel, name, model: n, lod, M, n: 0, nv: 0, only: ONLY[name] }; im.onBeforeRender = (r, sc, c) => { im.count = W.ok(c) ? p.nv : p.n; }; parts.push(p); group.add(im);
    }
    let blink = null; if (!off) { blink = new THREE.InstancedMesh(blGeo, blMat, max * 2); blink.count = 0; blink.visible = false; blink.frustumCulled = false; group.add(blink); } // 깜빡이
    const cast = {}; for (const [n, M] of Object.entries(models)) { cast[n] = (off ? [SHADOW_NEAR_LAYER, SHADOW_FAR_LAYER] : [SHADOW_DYN_LAYER]).map(y => { const im = castMesh(M.cast, max, y); im.n = 0; group.add(im); return im; }); } // 「그림자」 드리우기: 모델마다 [가까운 그림, 먼 그림]
    return { parts, group, blink, bn: 0, W, cast };
  };
  /** 차 하나를 그 모델·벌의 메시들에 더한다. m: 차의 자리 */
  const add = (S, kind, lod, m, color, spin, brake, id = 0, near = true) => { // near: 가까운 그림자 그림에 들 만큼 가깝나
    const n = KINDS[kind].model, [a, b] = S.cast[n]; if (near) a.setMatrixAt(a.n++, m); b?.setMatrixAt(b.n++, m);
    for (const p of S.parts) {
      if (p.model !== n || p.lod !== lod || (p.only && !p.only(kind))) continue;
      if (p.isWheel) for (const [wx, wy, wz, rear] of p.M.wheels) {
        if ((p.name === 'wheelr') !== !!rear) continue; const right = wz > 0;
        _w.makeTranslation(wx, wy, wz); if (right) _f.makeRotationY(Math.PI); else _f.identity(); // 오른쪽 바퀴는 휠 면이 바깥을 보게 돌린다
        _r.makeRotationZ(right ? spin : -spin); p.im.setMatrixAt(p.n++, _q.copy(m).multiply(_w).multiply(_f).multiply(_r));
      } else {
        p.im.setMatrixAt(p.n, m); if (p.name === 'plate') p.im.geometry.attributes.aPl.setX(p.n, (Math.abs(Math.floor(id * 7.13 + 3)) % PLN) + (kind === 'taxi' || kind === 'truck' ? PLN : 0)); if (p.name === 'paint') p.im.setColorAt(p.n, _c.set(color));
        if (p.name === 'taillight' && p.im.instanceColor) p.im.setColorAt(p.n, _c.setRGB(1.0, 0.0, 0.0).multiplyScalar(brake ? 1.1 : 0.5)); // 1보다 밝으면 톤 매핑(ACES)이 빨강을 주황으로 바래게 해서 낮게 둔다
        p.n++;
      }
    }
  };
  /** 깜빡이 한 쌍(앞·뒤). side: 1 왼쪽, -1 오른쪽 */
  const blinkAt = (S, kind, m, side) => { const L = KINDS[kind].lamp; for (const q of [L.bf, L.br]) S.blink.setMatrixAt(S.bn++, _q.copy(m).multiply(_w.makeTranslation(q[0], q[1], -side * q[2]))); };
  const casts = (S, f) => { for (const L of Object.values(S.cast)) for (const m of L) f(m); }, begin = S => { S.bn = 0; for (const p of S.parts) p.n = p.nv = 0; casts(S, m => { m.n = 0; }); }, half = S => { for (const p of S.parts) p.nv = p.n; } /* 여기까지가 보이는 쪽 */, end = S => { casts(S, m => { m.count = m.n; m.visible = m.n > 0; if (m.n) m.instanceMatrix.needsUpdate = true; }); if (S.blink) { S.blink.count = S.bn; S.blink.visible = S.bn > 0; S.blink.instanceMatrix.needsUpdate = true; } for (const p of S.parts) { p.im.count = p.n; p.im.visible = p.n > 0; if (!p.n) continue; p.im.instanceMatrix.needsUpdate = true; if (p.im.instanceColor) p.im.instanceColor.needsUpdate = true; if (p.name === 'plate') p.im.geometry.attributes.aPl.needsUpdate = true; } };
  const REACH = castReach(2.4), nearBy = (x, y, E) => !E || Math.hypot(x - E[0], y - E[1]) < REACH;
  const lodOf = (x, y, E) => { if (!E) return 0; const d = Math.hypot(x - E[0], y - E[1]) * E[2]; return d <= NEAR ? 0 : d <= MIDF || !low ? 1 : 2; };
  /** 보이는 쪽을 앞으로 */
  const split = (S, L, at) => { if (!cam) return [L, []]; const a = [], b = []; for (const c of L) { const [x, y] = at(c); (S.W.has(x, -y) ? a : b).push(c); } return [a, b]; };
  const S1 = makeSet(MAXCAR), S2 = makeSet(MAXPARK, true), lights = new Float32Array(MAXC * 4);
  /** 시뮬레이션 상태를 인스턴스에 옮긴다. 바닥 셰이더에 넘길 [x, y, 방향, 브레이크]도 채운다. */
  function sync(traffic) {
    const cs = traffic.cars, n = Math.min(cs.length, MAXCAR), E = eye?.();
    // 「차 늘리기」 불빛(바닥 반사·비)은 나에게 가까운 MAXC대만: 가까운 순서로 앞 칸에 넣는다
    const me = traffic.me || traffic.at, ord = me && n > MAXC ? [...cs.slice(0, n).keys()].sort((a, b) => Math.hypot(cs[a].x - me[0], cs[a].y - me[1]) - Math.hypot(cs[b].x - me[0], cs[b].y - me[1])) : null, slot = new Int16Array(n).fill(-1);
    if (ord) ord.slice(0, MAXC).forEach((ci, k) => { slot[ci] = k; }); else for (let i = 0; i < Math.min(n, MAXC); i++) slot[i] = i;
    begin(S1); if (cam && !S1.W.ok(cam)) S1.W.set(cam);
    for (const [q, G] of split(S1, [...Array(n).keys()], i => traffic.pos(cs[i])).entries()) { if (q) half(S1); for (const i of G) {
      const c = cs[i], [x, y, h, z = 0, pt = 0] = traffic.pos(c), brake = c.a < -0.4 || c.v < 0.3 ? 1 : 0; // z·pt: 「도시」 땅 높이와 앞뒤 기울기
      _m.makeRotationY(h); if (pt) _m.multiply(_f.makeRotationZ(pt)); _m.setPosition(x, z, -y);
      if (c.id !== api.hide && c.kind !== 'bus') add(S1, c.kind || 'kiri', lodOf(x, y, E), _m, c.paint, c.spin, brake, c.id, nearBy(x, y, E)); if (c.id !== api.hide) { const b = blinkOf(c); if (b && blinkOn(traffic.t + c.id * 0.37)) blinkAt(S1, c.kind || 'kiri', _m, b); } // hide: 내가 탄 차(cab.js)
      const k = slot[i]; if (k >= 0) { lights[k * 4] = x; lights[k * 4 + 1] = y; lights[k * 4 + 2] = h; lights[k * 4 + 3] = brake + (c.up > 1.5 ? 2 : 0) + (c.kind === 'bus' ? 4 : 0); } // 4: 긴 차
    } }
    end(S1); return Math.min(n, MAXC);
  }
  // 「세워 둔 차」(2026-12-13, 예오스: 코인파킹에 세워 둔 차. 기존 차 모델로, 움직이지 않는 차, 인스턴스) 같은 모델의 둘째 인스턴스 묶음. 불은 꺼져 있고 바닥에 불빛을 비추지 않는다.
  // setParked(list, me): list = [{ x, y, h(방향), z(바닥 높이), k(종류와 색을 고르는 0~1) }…](city.parked). 나(me = [x, y])에게 가까운 MAXPARK대만 그린다. 그린 수를 돌려준다
  function setParked(list, me) {
    const L = list.length > MAXPARK ? [...list].sort((a, b) => Math.hypot(a.x - me[0], a.y - me[1]) - Math.hypot(b.x - me[0], b.y - me[1])).slice(0, MAXPARK) : list, E = eye?.(); last = [list, me[0], me[1], E ? E[2] : 1];
    if (cam) S2.W.set(cam); begin(S2); for (const [q, G] of split(S2, L, c => [c.x, c.y]).entries()) { if (q) half(S2); for (const c of G) { const { kind, paint } = c.tx !== undefined ? { kind: 'taxi', paint: pick(c.tx, KINDS.taxi.paint, p => p[1])[0] } : pickCar((c.k * 97.13) % 1, c.k, 'pw'); _m.makeRotationY(c.h); if (c.p || c.q) { _m.multiply(_t9.makeRotationZ(c.p || 0)); _m.multiply(_t9.makeRotationX(c.q || 0)); } /* 기운 바닥: p 앞이 들림, q 왼쪽이 들림 */ _m.setPosition(c.x, c.z, -c.y); add(S2, kind, lodOf(c.x, c.y, E), _m, paint, 0, 0, (c.tx ?? c.k) * 977, nearBy(c.x, c.y, E)); } }
    end(S2); return L.length;
  }
  let last = null;
  /** 걸어서 8m 넘게 옮겼거나 화각이 바뀌거나 고개를 돌리면 세워 둔 차의 벌(가까운·먼·아주 먼)과 보이는 쪽을 다시 고른다 */
  function reLod() { if (!last || !eye) return; const E = eye(); if (Math.hypot(E[0] - last[1], E[1] - last[2]) > 8 || Math.abs(E[2] - last[3]) > 0.08 || (cam && !S2.W.ok(cam))) setParked(last[0], [E[0], E[1]]); }
  const group = S1.group, parkedGroup = S2.group;
  const api = { group, sync, lights, parts: S1.parts, parkedGroup, setParked, reLod, hide: null }; return api;
}
