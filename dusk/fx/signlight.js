// 간판·포스터·안내판이 낮에 받는 빛(2026-12-27). 이 면들은 빛을 셈하지 않는 재질(MeshBasicMaterial)이라 그림의 색에 밝기 하나(uSignAmb)를 곱해 왔다.
// 그 밝기가 시각표에서 온 볕 받는 벽의 값이라, 그늘의 간판이 제 벽보다 2.8~3.6배, 비 오는 낮에는 2.8~5.5배 밝아서 불이 켜진 것처럼 보였다.
// 지금은 벽(Lambert)과 같은 빛을 그 자리에서 셈한다: 하늘빛 + 볕 × 그림자. 색은 되비치는 몫이고, 가장 흰 면을 0.85로 본다(흰 칠의 몫. Claude가 정했다).
// 켜진 간판의 빛도 바깥빛에 묻힌다: 해가 아직 높은 다섯 시에 켜면 거의 안 보이고, 해가 지면서 드러난다(가게 안의 등불과 같은 몫 LU.uDayK).
// 밤에는 바닥에 구워 둔 거리 불빛을 벽과 같은 식으로 읽는다(2026-12-28). 전에는 밤에 정해 둔 밝기(0.09)였는데 벽이 받는 하늘빛은 0.011이라, 불 꺼진 간판이 벽보다 여덟 배 밝았다. 먼 간판(city/farbuild.js)만 해가 6도 아래로 내려간 뒤부터 12도까지 정해 둔 값으로 넘어간다.
import THREE from '../../src/three.js';
import { SHADOW_U, shadowGLSL, shadowKey } from './shadow.js'; import { SHADE, SHADE_U, SHADE_GLSL } from './shade.js';
import { LIFE_U, LIFE_GLSL } from '../life.js'; import { TILE_U, TILE_GLSL, LAMP_GLSL } from './lighttile.js';

const WHITE = 0.85, sst = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** 모든 간판 그림이 같이 쓰는 값: 켜진 간판의 빛이 보이는 몫, 밤에 불 꺼진 면의 밝기 / 낮의 빛을 쓰는 몫, 머리 위·땅·볕(밝기 ÷ π × WHITE), 볕의 방향, 그늘진 세운 면의 밝기, 벽에 닿는 거리 불빛(세기·바닥에 구운 그림·그 자리, citymats.js uWallL와 같다) */
export const SIGN_U = { uSgLit: { value: 1 }, uSignAmb: { value: 0.21 }, uSgK: { value: 0 }, uSgS: { value: new THREE.Color(0, 0, 0) }, uSgG: { value: new THREE.Color(0, 0, 0) }, uSgD: { value: new THREE.Color(0, 0, 0) }, uSgL: { value: new THREE.Vector3(0, 1, 0) }, uSgV: { value: 0 }, uSgW: { value: 0 }, tSgW: { value: null }, uSgR: { value: new THREE.Vector4() } };
/** s: 낮밤 값(main.js applyDay). dark: 등불이 바깥빛에 묻히지 않고 보이는 몫(LU.uDayK). real: 진짜 하늘(fx/sky.js)을 쓸 때만 낮의 빛을 셈한다(전의 하늘은 시각표의 밝기와 짝이 맞는다) */
export function signDay(s, dark, real, LU) {
  const U = SIGN_U, h = (s.hemiI / Math.PI) * WHITE, d = (s.dirI / Math.PI) * WHITE; U.uSgLit.value = s.signOn * (real ? dark : 1); U.uSignAmb.value = s.signAmb; U.uSgK.value = real ? sst(-0.208, -0.105, s.sunDir.y) : 0;
  if (LU) { U.uSgW.value = real ? LU.uWallL.value * 0.2 * WHITE : -1; U.tSgW.value = LU.tLightW.value; U.uSgR.value.copy(LU.uLightRectW.value); }
  U.uSgS.value.copy(s.hemiS).multiplyScalar(h); U.uSgG.value.copy(s.hemiG).multiplyScalar(h); U.uSgD.value.copy(s.dirC).multiplyScalar(d); U.uSgL.value.copy(s.dir).normalize();
  const a = U.uSgS.value, b = U.uSgG.value; U.uSgV.value = 0.5 * (0.2126 * (a.r + b.r) + 0.7152 * (a.g + b.g) + 0.0722 * (a.b + b.b));
}
const FRAG = () => `varying vec3 vSgP, vSgV; uniform float uSgLit, uSignAmb, uSgK, uSgW; uniform vec3 uSgS, uSgG, uSgD, uSgL; uniform sampler2D tSgW; uniform vec4 uSgR;
${shadowGLSL()}
${SHADE.on ? SHADE_GLSL : ''}${TILE_GLSL}${LAMP_GLSL}
/** 하늘빛과 볕. 세모의 방향은 화면에서 잰다(이 그림들은 방향 값을 싣지 않는다) */
vec3 signSky(out vec3 n) {
  n = cross(dFdx(vSgV), dFdy(vSgV)); n /= max(length(n), 1e-12); if (dot(n, vSgV) > 0.0) n = -n; // 카메라에서 잰 자리로 잰다. 세계 좌표는 가운데에서 9km 떨어진 데서 1mm로 끊겨서, 화소마다 방향이 몇 도씩 튀어 간판이 자글자글했다(2026-12-28)
  float nl = dot(n, uSgL); vec3 e = mix(uSgG, uSgS, 0.5 + 0.5 * n.y);${SHADE.on ? ' { float zq = zmix(vSgP); if (zq > 0.0) e = mix(e, zshade(vSgP + n * 0.2, n) * ' + (WHITE / Math.PI).toFixed(5) + ', zq); }' : ''} if (nl > 0.0) e += uSgD * nl * sunShade(vSgP, n);
  return e;
}
/** 땅에서 h(m) 높이의 판이 받는 빛(2026-12-28): 밤에도 벽과 같이 하늘빛과 거리 불빛만 받는다. 전에는 밤에 정해 둔 밝기 하나라, 문 닫은 가게의 간판이 어두운 거리에서도 혼자 희게 떠 보였다 */
vec3 signAmbAt(float h) { if (uSgW < 0.0) return vec3(uSignAmb); vec3 n, e = signSky(n); if (uSgW > 0.0) { vec2 p = vec2(vSgP.x, -vSgP.z); e += texture2D(tSgW, (p - uSgR.xy) * uSgR.zw).rgb * (uSgW * exp(-max(h - 0.4, 0.0) / 4.5)) + lampWall(p, vec2(n.x, -n.z), h) * 0.85; } return e; }
/** a: signAmbAt(h), on: 가게가 열려 있나(life.js), sv: 꼭짓점에 실린 밝기. 0.3 넘으면 켜지는 간판(꺼지면 둘레의 빛만), 아니면 켜지지 않는 판 */
vec3 signLight(float sv, vec3 a, float on) { return sv > 0.3 ? max(a, vec3(sv * uSgLit * on)) : a * (sv / 0.21); }
`;
/** 재질의 onBeforeCompile 안에서 부른다. 그 뒤 셰이더에서 signLight(vColor.r, signAmbAt(높이), 열린 몫)을 색에 곱한다 */
export function signPatch(sh) {
  Object.assign(sh.uniforms, SIGN_U, SHADOW_U, TILE_U, SHADE_U);
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSgP, vSgV;').replace('#include <project_vertex>', '#include <project_vertex>\nvSgP = (modelMatrix * vec4(transformed, 1.0)).xyz; vSgV = mat3(modelMatrix) * transformed + (modelMatrix[3].xyz - cameraPosition);');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG());
}
/** 때를 입히지 않는 판(주차장 간판·길가 판·역 간판)의 재질에 끼운다. sheet: 색의 둘째 칸에 시간표 번호(life.js), 셋째 칸에 땅에서의 높이 ÷ 64m(1이면 모른다: 2.5m로 친다)가 실린 그림(roads/stationsigns.js SignSheet) */
export function plainSign(mat, sheet = false) {
  mat.onBeforeCompile = sh => { signPatch(sh); if (!sheet) { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb *= signLight(vColor.r, signAmbAt(1.6), 1.0);'); return; }
    Object.assign(sh.uniforms, LIFE_U); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + LIFE_GLSL).replace('#include <color_fragment>', 'diffuseColor.rgb *= signLight(vColor.r, signAmbAt(vColor.b > 0.99 ? 2.5 : vColor.b * 64.0), openOf(vColor.g * 255.0));'); };
  mat.customProgramCacheKey = () => (sheet ? 'sheetSign' : 'plainSign') + shadowKey(); return mat;
}
