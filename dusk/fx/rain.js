// 「3단계」 불빛에 비친 빗줄기: 가로등·전조등·가게 불빛 앞에서 밝아진다. 2026-12-11부터 굴절 빗방울(raindrops.js)과 바닥 파문(floor.js)이 같이 그려진다(예오스: 비를 진하게).
// 방법(Claude가 고름): 카메라를 둘러싼 상자(가로 36m, 높이 14m) 안에 짧은 선을 뿌리고, 셰이더에서 시간에 따라 떨어뜨리며 상자 안으로 되감는다.
// 선마다 밝기는 그 자리의 불빛으로 정한다. ① 바닥에 구워 둔 가로등·가게 불빛(floor.js bakeFloorLight)을 그 자리에서 읽고
// ② 차마다 전조등이 비추는 원뿔 안이면 더한다. 불빛이 없는 데서는 거의 0이라 보이지 않는다.
// 바닥 반사에는 그리지 않는다(메인 카메라만 보는 층).
import * as THREE from 'three';
import { COVER, COVER_GLSL } from './cover.js';

const VS = `
attribute vec4 aSeed;          // xyz: 상자 안 처음 자리(0~1), w: 떨어지는 속도 차이
attribute float aEnd;          // 0 = 선의 위 끝, 1 = 아래 끝
uniform float uTime;
uniform vec3 uBox, uCam, uFall;
uniform sampler2D tLight; uniform vec4 uLightRect;
uniform vec4 uCar[MAXC]; uniform int uCarN;
uniform float uLen, uGain, uHead, uLampI;
uniform vec4 uLamp[NLAMP];  // 가로등 머리: 월드 x, y(높이), z
varying float vB;
${COVER_GLSL}
void main(){
  vec3 fall = uFall * (0.85 + 0.3 * aSeed.w);
  // 상자 안 자리: 처음 자리 + 떨어진 거리, 카메라를 가운데에 두고 되감는다
  vec3 p = aSeed.xyz * uBox + fall * uTime;
  p = mod(p - uCam + uBox * 0.5, uBox) + uCam - uBox * 0.5;
  p.y = mod(p.y - uGy, uBox.y) - 0.5 + uGy;              // 높이는 내가 선 땅(uGy)의 -0.5부터 13.5m까지(2026-12-24: 절대 높이 0~13.5m에 묶여 있어서 높은 동네에는 비가 안 보였다)
  p -= normalize(fall) * uLen * aEnd;                    // 선 길이(떨어지는 방향으로 늘인 자국)
  // 2D 좌표(x=동, y=북)
  vec2 q = vec2(p.x, -p.z);
  vec3 Vd = normalize(p - cameraPosition);
  // ① 가게 불빛: 구운 바닥 빛이 가게 앞만큼 밝은 데서만(길 전체에 퍼진 가로등 빛은 문턱 아래로 빠진다), 높이 4m 아래
  vec3 L = texture2D(tLight, (q - uLightRect.xy) * uLightRect.zw).rgb;
  vec3 c = L * smoothstep(0.55, 0.95, L.r) * (1.0 - smoothstep(2.0, 4.5, p.y - uGy)) * uGain;
  // ② 가로등: 등 머리 아래 원뿔 안, 가까울수록 밝다. 빛이 빗방울 뒤에 있을 때(앞으로 산란) 더 밝다.
  for (int i = 0; i < NLAMP; i++) {
    vec3 dl = p - uLamp[i].xyz; float d2 = dot(dl, dl);
    if (d2 > 49.0) continue;
    float down = -dl.y * inversesqrt(d2 + 1e-4);
    float ph = 0.35 + 0.65 * smoothstep(-0.3, 0.8, dot(Vd, -dl * inversesqrt(d2 + 1e-4)));
    c += vec3(1.0, 0.89, 0.71) * smoothstep(0.35, 0.75, down) * ph / (1.0 + d2 * 0.15) * (1.0 - d2 / 49.0) * uLampI;
  }
  for (int i = 0; i < MAXC; i++) {
    if (i >= uCarN) break;
    vec4 cr = uCar[i]; vec2 dir = vec2(cos(cr.z), sin(cr.z)), r = q - cr.xy;
    float al = dot(r, dir) - 2.3 - (cr.w > 3.5 ? 2.94 : 0.0), la = dot(r, vec2(-dir.y, dir.x));
    float cone = step(0.0, al) * (1.0 - smoothstep(0.6 + 0.22 * al, 1.0 + 0.3 * al, abs(la))) * (1.0 - smoothstep(0.3 + 0.12 * al, 0.9 + 0.2 * al, abs(p.y - uGy - 0.6)));
    float ph = 0.3 + 0.7 * smoothstep(-0.2, 0.9, dot(Vd.xz, vec2(-dir.x, dir.y)));
    c += vec3(1.0, 0.93, 0.8) * cone * exp(-max(al, 0.0) / 9.0) * ph * uHead; // 아주 먼 뒤쪽 차(무한 걷기)에서 exp가 넘쳐 0 × ∞ = NaN이 되지 않게
  }
  // 상자 가장자리에서 서서히(되감길 때 튀지 않게), 아주 가까운 것은 빼고
  vec3 d = abs(p - uCam) / (uBox * 0.5);
  float edge = (1.0 - smoothstep(0.7, 1.0, max(d.x, d.z))) * smoothstep(1.5, 4.0, length(p - uCam)); // 코앞은 화면을 가르는 긴 선이 되므로 뺀다(2026-12-11)
  vB = edge * (0.35 + 0.65 * aEnd);                       // 아래 끝이 조금 밝다(떨어지는 방향)
  vCol = c * (1.0 - covered(q, p.y)); // 지붕 밑(fx/cover.js)
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`.replace('varying float vB;', 'varying float vB; varying vec3 vCol;');

const FS = `
varying float vB; varying vec3 vCol;
void main(){ gl_FragColor = vec4(vCol * vB, 1.0); }`;

/** n: 선 개수. lightTex/lightRect: 구운 바닥 빛. cars: Float32Array(MAXC*4)(floor와 같은 배열) */
export function makeRain({ n = 5000, lightTex, lightRect, carLights, lamps = [], maxc = 16, seed = 7, maxLamps = 0 }) {
  // maxLamps: 「무한 걷기」처럼 가로등이 바뀌면 자리 수를 정해 두고 setLamps로 채운다(남는 자리는 땅 밑 멀리)
  const NL = Math.max(1, maxLamps || lamps.length), lampA = new Float32Array(NL * 4);
  const setLamps = list => { for (let i = 0; i < NL; i++) { const l = list[i]; lampA.set(l ? [l.a[0], l.h + (l.gy || 0), -l.a[1], 0] : [0, -999, 0, 0], i * 4); } };
  setLamps(lamps);
  let s = seed >>> 0; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const seedA = new Float32Array(n * 2 * 4), endA = new Float32Array(n * 2), pos = new Float32Array(n * 2 * 3);
  for (let i = 0; i < n; i++) {
    const a = [rnd(), rnd(), rnd(), rnd()];
    for (let k = 0; k < 2; k++) { seedA.set(a, (i * 2 + k) * 4); endA[i * 2 + k] = k; }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); // 셰이더가 자리를 정한다(자리만 차지)
  g.setAttribute('aSeed', new THREE.BufferAttribute(seedA, 4));
  g.setAttribute('aEnd', new THREE.BufferAttribute(endA, 1));
  const U = {
    uTime: { value: 0 }, uBox: { value: new THREE.Vector3(36, 14, 36) }, uCam: { value: new THREE.Vector3() },
    uFall: { value: new THREE.Vector3(0.5, -7.5, 0.25) }, // 초속 7.5m로 떨어지고 바람에 조금 기운다
    tLight: { value: lightTex }, uLightRect: { value: lightRect }, uCar: { value: carLights }, uCarN: { value: 0 },
    uLen: { value: 0.18 }, uGain: { value: 0.18 }, uHead: { value: 0.7 }, uLampI: { value: 1.3 }, uLamp: { value: lampA },
  };
  Object.assign(U, COVER);
  const mat = new THREE.ShaderMaterial({
    uniforms: U, vertexShader: VS, fragmentShader: FS, defines: { MAXC: maxc, NLAMP: NL },
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  });
  const mesh = new THREE.LineSegments(g, mat);
  mesh.frustumCulled = false; mesh.renderOrder = 20; // 행인(10·11) 다음에
  return { mesh, U, setLamps, setAmount(w) { g.setDrawRange(0, Math.round(n * w) * 2); mesh.visible = w > 0.001; }, update(t, camPos, carN) { U.uTime.value = t; U.uCam.value.copy(camPos); U.uCarN.value = carN; } };
}
