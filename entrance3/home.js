// 랜딩 시안 B: 3D 방(2026-12-22). 스크롤하면 방 → 책상 → 베란다 → 현관으로 걷는다. 현관문을 누르면 나간다.
// - 방은 코덱스의 방(codex/room-*.js)을 부품만 뽑아 가볍게 한 것(room.glb). 빛은 미리 계산해서 구웠다: 하늘 S, 스탠드 L, 책상등 D, 현관 센서등 E(복도는 E 자리에 형광등).
//   네 빛을 따로 구워서 켜고 끄고 밝기를 바꿀 수 있다. 실시간 조명과 그림자는 없다.
// - 만질 수 있는 물건은 테두리를 그리지 않는다. 다가가면 물건이 하려는 일을 먼저 조금 한다: 신발은 제자리걸음, 카메라는 고개를 들고, 문은 손잡이가 내려가며 틈이 열린다.
// - 글은 방 안의 면에 그려 그 자리의 빛을 받는다(entrance3.html의 글을 읽어 온다). 유리창 빗방울은 room/glass.js 그대로.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './lib/meshopt_decoder.module.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { WindowRainPass } from '../room/glass.js';
import { RoomSound } from './sound.js';
import { Outside } from './outside.js';
import { Forecast } from './forecast.js';

const $ = s => document.querySelector(s), here = f => new URL(f, import.meta.url).href, Y0 = 21, V = (x, y, h) => new THREE.Vector3(x, Y0 + h, -y);
const touch = matchMedia('(pointer: coarse)').matches, calm = matchMedia('(prefers-reduced-motion: reduce)').matches, q = new URLSearchParams(location.search);
const view = $('#view'), clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t, ease = t => t * t * (3 - 2 * t), step = (a, b, v) => ease(clamp((v - a) / (b - a)));

let renderer;
try { renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }); } catch (e) { document.body.classList.add('flat'); throw e; }
renderer.toneMapping = THREE.NoToneMapping; renderer.setPixelRatio(Math.min(devicePixelRatio, touch ? 1.5 : 2)); view.append(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.05, 300); camera.rotation.order = 'YXZ';

// ── 불러오기 ──
const tl = new THREE.TextureLoader(), tex = async (f, srgb) => { const t = await tl.loadAsync(here('img/' + f)); if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
const gl = new GLTFLoader(); gl.setMeshoptDecoder(MeshoptDecoder);
// 우리 집(2026-12-29): 도시 셋의 맨션 가운데 하나를 뽑는다. 창밖이 그 집에서 찍은 것이고, 나가면 그 건물의 현관으로 나온다(dusk/city/world/homes.js). ?home=도시-번호로 고를 수 있다
const HOME = await fetch(here('../dusk/city/world/data/homes.json')).then(r => r.json()).then(o => { const L = Object.entries(o).flatMap(([s, a]) => a.map((h, i) => [+s, i, h.id || `h${s}-${i}`])).filter(h => !o.shot || o.shot.includes(h[2])), w = /^(\d+)-(\d+)$/.exec(q.get('home') || ''); let was = null; try { was = localStorage.getItem('dusk.home'); } catch (e) { /* 저장소 없음 */ } const M = L.filter(h => h[2] !== was); /* 「나갈 때마다 다른 동네예요」: 지난번에 나간 집은 뺀다 */ return (w && L.find(h => h[0] === +w[1] && h[1] === +w[2])) || M[Math.floor(Math.random() * M.length)]; });
const out = new Outside({ scene, V, base: here(`../homes/${HOME[2]}`), touch });
const [glb, , , ...light] = await Promise.all([gl.loadAsync(here('room.glb')), out.add('west'), out.add('north'), ...'SLDE'.split('').map(c => tex(`light${c}.webp`)), document.fonts.load('800 40px Voice', '가'), document.fonts.load('500 40px Info', '가')]);
for (const t of light.slice(0, 4)) { t.flipY = false; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }

// ── 구운 빛을 입히는 재질 ──
// uK: 네 빛의 세기. 색은 굽기 전에 정한 것(하늘 파랑, 스탠드 주황, 책상등, 센서등)
const SKY = [0.16, 0.30, 0.62], K = { S: 1, L: 1, D: 1, E: 0, H: 1 }, GAIN = [0.9368, 0.9362, 0.0258, 0.5778];
const G = { uKs: { value: new THREE.Vector4() }, uKh: { value: new THREE.Vector4() }, uEnv: { value: null }, uExp: { value: 3.0 }, tS: { value: light[0] }, tL: { value: light[1] }, tD: { value: light[2] }, tE: { value: light[3] }, uT: { value: 0 }, uWind: { value: 0 } };
const AGX = `
#include <tonemapping_pars_fragment>
vec3 film(vec3 c) { return AgXToneMapping(c); }`;
const LIGHT = `uniform vec4 uKs; vec3 lit(vec4 v) { v *= v * uKs; return vec3(0.007, 0.0085, 0.013) + v.x * vec3(${SKY}) + v.y * vec3(1.0, 0.55, 0.22) + v.z * vec3(1.0, 0.62, 0.27) + v.w * vec3(1.0, 0.72, 0.42); }`;
const VS = `attribute vec4 color; attribute vec2 uv1; varying vec2 vU, vL; varying vec4 vC; varying vec3 vN, vW; uniform float uT, uWind;
void main() { vU = uv; vC = color;
#ifdef WUV
 { vec3 wn = abs(normalize(mat3(modelMatrix) * normal)), wp = (modelMatrix * vec4(position, 1.0)).xyz; vU = (wn.y > 0.7 ? wp.xz : wn.x > 0.7 ? wp.zy : wp.xy) * 0.45; } // 복도: 31m 벽에 그림 한 장이 늘어나 줄무늬가 졌다. 세계 좌표로 되풀이한다(2026-12-29)
#endif
#ifdef LM
 vL = uv1;
#endif
 vec4 w = modelMatrix * vec4(position, 1.0);
#ifdef CLOTH
 float k = 1.0 - smoothstep(0.1, 2.05, w.y - ${Y0}.0); w.x += k * (uWind * (0.13 + 0.06 * sin(uT * 2.1 + w.z * 3.0)) + 0.008 * sin(uT * 0.9 + w.z * 9.0)); w.z += k * uWind * 0.05 * sin(uT * 1.7 + w.y * 2.0);
#endif
 vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`;
const FS = `uniform sampler2D map, tMR, tS, tL, tD, tE; uniform vec3 uC; uniform vec2 uMR; uniform float uA, uCut; uniform samplerCube uEnv; varying vec2 vU, vL; varying vec4 vC; varying vec3 vN, vW;
${LIGHT} ${AGX}
void main() { vec4 a = vec4(uC, uA);
#ifdef MAP
 a *= texture2D(map, vU);
#ifdef WUV
 { float k = smoothstep(4.0, 0.8, distance(vW, cameraPosition)); if (k > 0.0) { vec2 q = mat2(0.8, 0.6, -0.6, 0.8) * vU * 4.3; a.rgb *= mix(vec3(1.0), texture2D(map, q).rgb / max(textureLod(map, q, 9.0).rgb, vec3(0.04)), 0.75 * k); } } // 코앞의 벽이 뭉개지지 않게 같은 무늬를 잘게 한 번 더 얹는다
#endif
#endif
 if (a.a < uCut) discard; vec2 mr = uMR;
#ifdef MR
 vec3 t = texture2D(tMR, vU).rgb; mr = vec2(uMR.x * t.b * 0.75, max(0.22, uMR.y * t.g));
#endif
#ifdef LM
 vec4 v = vec4(texture2D(tS, vL).r, texture2D(tL, vL).r, texture2D(tD, vL).r, texture2D(tE, vL).r);
#else
 vec4 v = vC;
#endif
 
#ifdef CLOTH
 mr = vec2(0.0, 1.0);
#endif
 vec3 L = lit(v), E = normalize(vW - cameraPosition), N = normalize(vN); if (dot(N, E) > 0.0) N = -N; vec3 R = reflect(E, N);
 vec3 b0 = vec3(0.0, ${Y0}.0, -5.0), b1 = vec3(6.0, ${Y0 + 2.4}, 0.0), p = (mix(b0, b1, step(0.0, R)) - vW) / R; float d = min(min(p.x, p.y), p.z); // 방 크기에 맞춰 비친 자리를 고친다
 if (vW.x > -0.05 && vW.z < 0.05) R = vW + R * d - vec3(2.6, ${Y0 + 1.25}, -2.8);
 vec3 f0 = mix(vec3(0.04), a.rgb, mr.x), F = f0 + (max(vec3(1.0 - mr.y), f0) - f0) * pow(1.0 - abs(dot(N, E)), 5.0);
 vec3 s = textureLod(uEnv, R, mr.y * 6.5).rgb * F * min(1.0, 0.25 + 5.0 * dot(L, vec3(0.33)));
 vec3 c = film(a.rgb * (1.0 - mr.x) * L + s); gl_FragColor = vec4(c, a.a); }`;
const made = new Map();
/** 복도의 벽·천장(뿜칠)과 바닥(모르타르) 그림을 만든다(2026-12-29). 모델에 든 그림은 회색 바탕에 타원을 흩어 놓은 것이라 표범 무늬처럼 보였다. 이어 붙는 512칸짜리: 옅은 구름 + 뿜칠 알갱이(옆에서 받는 빛으로 도드라지게) */
const rough = new Map();
function plaster(floor) {
  if (rough.has(floor)) return rough.get(floor);
  const n = 512, r0 = floor ? 77 : 31, H = (x, y, m, s) => { let k = (((x % m) + m) % m) * 374761393 + (((y % m) + m) % m) * 668265263 + (s + r0) * 1442695041; k = Math.imul(k ^ (k >>> 13), 1274126177); return ((k ^ (k >>> 16)) >>> 0) / 4294967296; };
  const layer = (m, s) => { const L = new Float32Array(n * n), G9 = new Float32Array(m * m); for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) G9[y * m + x] = H(x, y, m, s) - 0.5; for (let y = 0; y < n; y++) { const v = (y / n) * m, j = v | 0, b = v - j, fb = b * b * (3 - 2 * b), j1 = (j + 1) % m; for (let x = 0; x < n; x++) { const u = (x / n) * m, i = u | 0, a = u - i, fa = a * a * (3 - 2 * a), i1 = (i + 1) % m; const p = G9[j * m + i], q = G9[j * m + i1], c = G9[j1 * m + i], d = G9[j1 * m + i1]; L[y * n + x] = p + (q - p) * fa + (c + (d - c) * fa - p - (q - p) * fa) * fb; } } return L; };
  const c1 = layer(3, 1), c2 = layer(7, 2), c3 = layer(19, 3), b1 = layer(floor ? 200 : 150, 4), b2 = layer(256, 5), px = new Uint8Array(n * n * 4), C = floor ? [122, 124, 127] : [160, 157, 149];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, r = y * n + ((x + 1) % n), d = ((y + 1) % n) * n + x, h = (k => b1[k] + 0.6 * b2[k]), lit = (h(i) - h(r)) * 0.6 + (h(i) - h(d)) * 0.4, cloud = c1[i] * 0.06 + c2[i] * 0.05 + c3[i] * (floor ? 0.05 : 0.025), v = 1 + cloud + lit * (floor ? 0.1 : 0.2) + (H(x, y, n, 9) - 0.5) * (floor ? 0.1 : 0.05); for (let k = 0; k < 3; k++) px[i * 4 + k] = Math.min(255, C[k] * v); px[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(px, n, n, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; rough.set(floor, t); return t;
}
function coat(o, extra = {}, hall) {
  const m = o.material; if (hall && m.map && !m.map.isDataTexture) m.map = plaster(m.name === 'm112'); const lm = !!o.geometry.attributes.uv1 && !o.geometry.attributes.color, key = m.uuid + lm + !!hall + JSON.stringify(extra); if (made.has(key)) return (o.material = made.get(key));
  const D = { ...extra }; if (lm) D.LM = 1; if (hall) D.WUV = 1; if (m.map) { D.MAP = 1; m.map.anisotropy = 4; if (hall) m.map.wrapS = m.map.wrapT = THREE.RepeatWrapping; } if (m.metalnessMap) D.MR = 1;
  const n = new THREE.ShaderMaterial({ defines: D, vertexShader: VS, fragmentShader: FS, side: m.side, transparent: !!extra.CLOTH, depthWrite: true, uniforms: { ...G, uKs: hall ? G.uKh : G.uKs, toneMappingExposure: G.uExp, map: { value: m.map }, tMR: { value: m.metalnessMap }, uC: { value: m.color }, uMR: { value: new THREE.Vector2(m.metalness, m.roughness) }, uA: { value: extra.CLOTH ? 0.86 : 1 }, uCut: { value: m.alphaTest || (extra.CLOTH ? 0 : 0.3) } } });
  if (extra.CLOTH) n.side = THREE.DoubleSide; made.set(key, n); return (o.material = n);
}
const root = glb.scene, N = {}; scene.add(root); root.updateMatrixWorld(true);
/** 책상 위 연필꽂이와 컵: 위가 막힌 원기둥에 꼭짓점마다 구운 빛이 얼룩져서 값싼 도형처럼 보였다(2026-12-29). 속이 빈 컵으로 바꾸고, 구운 빛은 면이 보는 쪽에 맞춰 고르게 편다. deep: 속바닥 높이(키의 몫) */
function cup(m, deep) {
  const g = m.geometry, p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color, b = new THREE.Box3().setFromBufferAttribute(p), cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2, y0 = b.min.y, h = b.max.y - y0, r = (b.max.x - b.min.x) / 2;
  const A = Array.from({ length: 4 }, () => [0, 0, 0, 0]), B = Array.from({ length: 4 }, () => [0, 0, 0, 0]), get = (a, i, k) => (a.getComponent ? a.getComponent(i, k) : [a.getX, a.getY, a.getZ, a.getW][k].call(a, i)); // 빛 = 상수 + 면이 보는 쪽(최소제곱)
  for (let i = 0; i < p.count; i++) { const v = [1, n.getX(i), n.getY(i), n.getZ(i)]; for (let q = 0; q < 4; q++) { for (let k = 0; k < 4; k++) A[q][k] += v[q] * v[k]; for (let k = 0; k < 4; k++) B[q][k] += v[q] * get(c, i, k); } }
  for (let q = 0; q < 4; q++) A[q][q] += 1e-3; for (let q = 0; q < 4; q++) { const d = A[q][q]; for (let k = 0; k < 4; k++) { A[q][k] /= d; B[q][k] /= d; } for (let w = 0; w < 4; w++) if (w !== q) { const f = A[w][q]; for (let k = 0; k < 4; k++) { A[w][k] -= f * A[q][k]; B[w][k] -= f * B[q][k]; } } }
  const t = 0.075 * r, P = [[0, 0], [0.86 * r, 0], [0.93 * r, 0.02 * h], [0.96 * r, 0.06 * h], [0.985 * r, 0.5 * h], [r, 0.975 * h], [r - t * 0.35, h], [r - t * 0.8, 0.99 * h], [r - t, 0.95 * h], [r - t * 1.3, 0.6 * h], [r - t * 1.6, (deep + 0.06) * h], [r - t * 3, deep * h], [0, deep * h]].map(q => new THREE.Vector2(...q)), o = new THREE.LatheGeometry(P, 48), op = o.attributes.position, on = o.attributes.normal, col = new Float32Array(op.count * 4), row = P.length;
  for (let i = 0; i < op.count; i++) { const j = i % row, inn = j > 7 ? 0.25 + 0.75 * clamp((op.getY(i) / h - deep) / (1 - deep)) ** 1.5 : j < 3 ? 0.5 : 1, v = [1, on.getX(i), on.getY(i), on.getZ(i)]; for (let k = 0; k < 4; k++) { let s = 0; for (let q = 0; q < 4; q++) s += v[q] * B[q][k]; col[i * 4 + k] = Math.max(0, s) * Math.sqrt(inn); } op.setXYZ(i, op.getX(i) + cx, op.getY(i) + y0, op.getZ(i) + cz); }
  o.setAttribute('color', new THREE.BufferAttribute(col, 4)); m.geometry = o; g.dispose();
}
{ const L = []; root.traverse(m => { if (m.isMesh && /^m3[01236]$/.test(m.material.name)) L.push(m); }); const pot = L.find(m => m.material.name === 'm30'), at = m => new THREE.Box3().setFromBufferAttribute(m.geometry.attributes.position), b = pot && at(pot), c = b && b.getCenter(new THREE.Vector3());
  for (const m of L) if (/^m3[123]$/.test(m.material.name) && c) { const p = m.geometry.attributes.position, q = new Float32Array(p.count * 3), y0 = at(m).min.y, y1 = at(m).max.y; let bx = 0, bz = 0, bn = 0; for (let i = 0; i < p.count; i++) if (p.getY(i) < y0 + 0.1 * (y1 - y0)) { bx += p.getX(i); bz += p.getZ(i); bn++; } const dx = (bx / bn - c.x) * -0.58, dz = (bz / bn - c.z) * -0.58; for (let i = 0; i < p.count; i++) { const k = 1 - (p.getY(i) - y0) / (y1 - y0); q.set([p.getX(i) + dx * k, p.getY(i), p.getZ(i) + dz * k], i * 3); } m.geometry.setAttribute('position', new THREE.BufferAttribute(q, 3)); } // 연필 하나가 꽂이의 옆을 뚫고 나와 있었다: 밑동을 가운데로 모은다
  for (const m of L) if (/^m3[06]$/.test(m.material.name)) cup(m, m === pot ? 0.5 : 0.1); }
for (const o of [...root.children]) { N[o.name] = o; o.traverse(m => { if (m.isMesh) { coat(m, /^curt/.test(o.name) ? { CLOTH: 1 } : {}, o.name === 'hall'); m.frustumCulled = !/^curt/.test(o.name); } }); }
/** 물건을 축 자리에 매달아 움직인다 */
const hang = (n, x, y, h) => { const g = new THREE.Group(); g.position.copy(V(x, y, h)); scene.add(g); g.updateMatrixWorld(); for (const k of [].concat(n)) if (N[k]) g.attach(N[k]); g.home = g.position.clone(); return g; };
const mid = n => { const b = new THREE.Box3().setFromObject(N[n]), c = b.getCenter(new THREE.Vector3()); return [c.x, -c.z, b.min.y - Y0]; };
N.door.traverse(m => { if (m.isMesh) m.material.uniforms.uC.value.multiplyScalar(1.25); });
const door = hang('door', 1.42, -0.025, 0), lever = new THREE.Group(); { lever.position.copy(V(0.68, -0.05, 1.0)); scene.add(lever); lever.updateMatrixWorld(); lever.attach(N.lever); door.attach(lever); door.position.x = 0.6; door.scale.x = -1; } // 경첩을 오른쪽으로 옮긴다: 왼쪽에 있으면 열린 문짝이 엘리베이터 쪽 복도를 막는다(2026-12-29)
const cam = hang('camera', ...mid('camera')), film = [hang('film1', ...mid('film1')), hang('film2', ...mid('film2'))], shoe = [hang('shoeL', ...mid('shoeL')), hang('shoeR', ...mid('shoeR'))], slide = hang('slide', 0, 2.17, 0), shade = hang('shade', 3.2, 4.7, 1.36);
shade.traverse(m => { if (m.isMesh) m.material = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...G }, vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: `uniform vec4 uKs; varying vec3 vW; void main() { float h = (vW.y - ${Y0 + 1.22}) / 0.28, on = uKs.y / ${'GAIN_L'}; gl_FragColor = vec4(mix(vec3(0.13, 0.12, 0.13), vec3(1.0, 0.80, 0.52) * (0.72 + 0.4 * exp(-pow((h - 0.5) / 0.42, 2.0))), min(on, 1.25)), 1.0); }`.replace('GAIN_L', GAIN[1].toFixed(5)) }); });

// ── 창밖 ── 우리 집에서 찍은 진짜 도시(outside.js)
const plain = (map, o = {}) => new THREE.MeshBasicMaterial({ map, toneMapped: false, fog: false, ...o }); scene.background = new THREE.Color('#4a5878');
// 복도의 엘리베이터: 나가면 왼쪽으로 돌아 여기로 간다. 그림은 1층 승강장 것(dusk/ui/lift/hbk.webp)에서 켜진 숫자만 7로 바꿨다
tex('lift7.webp', true).then(t => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.279, 2.381), plain(t, { color: new THREE.Color(0.82, 0.84, 0.86) })); t.anisotropy = 8; m.position.set(3.62, Y0 - 0.17 + 1.19, 0.131); scene.add(m); m.name = 'lift7'; });
// 비: 집 안에는 안 내린다
const rain = (() => { const n = touch ? 500 : 900, g = new THREE.InstancedBufferGeometry(), r = new Float32Array(n * 4).map(() => Math.random()); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('r', new THREE.InstancedBufferAttribute(r, 4)); g.instanceCount = n;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: G, vertexShader: `attribute vec4 r; uniform float uT; varying float vA; void main() { vec3 o = vec3(26.0, 16.0, 26.0), c = cameraPosition, p = vec3(r.x, fract(r.y - uT * (0.55 + 0.2 * r.w)), r.z) * o; p = c - o * 0.5 + mod(p - c + o * 0.5, o) ; p.y = c.y - 8.0 + fract(r.y - uT * (0.55 + 0.2 * r.w)) * 16.0;
 vec3 v = p - c; float d = length(v.xz); vec3 s = normalize(vec3(-v.z, 0.0, v.x)); p += s * position.x * (0.0016 + d * 0.00042) + vec3(0.012, 0.34, 0.0) * position.y; float in_ = step(-1.28, p.x) * step(-5.1, p.z) * step(p.z, 1.45); vA = (1.0 - in_) * smoothstep(1.0, 2.4, d) * smoothstep(13.0, 6.0, d); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`, fragmentShader: 'varying float vA; void main() { gl_FragColor = vec4(0.56, 0.68, 0.92, 0.20 * vA); }' })); m.frustumCulled = false; scene.add(m); return m; })();
// 유리에 비친 방
const glass = (x, y, w, h, z, north) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uEnv: G.uEnv, toneMappingExposure: G.uExp }, vertexShader: 'varying vec3 vN, vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: `uniform samplerCube uEnv; varying vec3 vN, vW; ${AGX} void main() { vec3 E = normalize(vW - cameraPosition), R = reflect(E, normalize(vN)); float f = 0.05 + 0.6 * pow(1.0 - abs(dot(E, normalize(vN))), 4.0); gl_FragColor = vec4(film(textureLod(uEnv, R, 1.0).rgb * f), 1.0); }` })); m.position.copy(V(x, y, z)); if (!north) m.rotation.y = Math.PI / 2; m.renderOrder = 1; scene.add(m); return m; };
slide.attach(glass(0.022, 2.17, 1.17, 1.89, 1.02)); glass(-0.026, 3.43, 1.17, 1.89, 1.02); glass(1.52, 5.0, 1.6, 1.09, 1.415, true);

// ── 방 안의 글 ──
const say = k => document.querySelector(`#text [data-el="${k}"]`).innerHTML.replaceAll('&nbsp;', '\u00a0').split(/<br\s*\/?>/).map(s => s.trim()), tall = () => innerWidth / innerHeight < 0.8, ray = new THREE.Raycaster(), words = [];
const surfaces = []; N.room.traverse(m => m.isMesh && surfaces.push(m));
/** 글 한 덩이를 텍스처로. em: 글자 크기(m), wrap: 줄 너비(m) */
function ink(lines, { em, font = 'Voice', lh = 1.34, wrap = 0, fit = 0, track = -0.045, px = 200, align = 'left' }) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), F = `${font === 'Voice' ? 800 : 500} ${px}px ${font}`; g.font = F; g.letterSpacing = track * px + 'px'; let L = lines; if (fit) em = Math.min(em, (fit * px) / Math.max(...L.map(l => g.measureText(l).width))); // fit: 이 너비(m)를 넘지 않게 줄인다
  if (wrap) { L = []; for (const l of lines) { let s = ''; for (const w of l.split(' ')) { const t = s ? s + ' ' + w : w; if (g.measureText(t).width * em / px > wrap && s) { L.push(s); s = w; } else s = t; } L.push(s); } }
  const W = Math.max(...L.map(l => g.measureText(l).width)) + px * 0.3, H = px * lh * L.length; c.width = Math.ceil(W); c.height = Math.ceil(H); g.font = F; g.letterSpacing = track * px + 'px'; g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.textAlign = align; L.forEach((l, i) => g.fillText(l, align === 'center' ? W / 2 : px * 0.12, px * lh * (i + 0.5)));
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return { t, w: (c.width * em) / px, h: (c.height * em) / px, pad: 0.12 * em };
}
/** 면에 글을 쓴다. at: 왼쪽 위(x, y, h), right·down: 글이 흐르는 쪽. 그 자리의 구운 빛을 읽어 온다 */
function write(key, at, right, down, o) {
  const k = ink(say(key).flatMap(l => (o.wrap ? l.split(/(?<=\.) /) : l)), o), r = new THREE.Vector3(right[0], right[2], -right[1]).normalize(), d = new THREE.Vector3(down[0], down[2], -down[1]).normalize(), n = new THREE.Vector3().crossVectors(d, r).normalize(), a = V(...at).addScaledVector(r, -k.pad).addScaledVector(n, 0.003), P = [], U = [];
  for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) P.push(a.clone().addScaledVector(r, k.w * u).addScaledVector(d, k.h * v));
  // 글 한가운데가 닿는 면 하나로 네 귀의 빛 자리를 셈한다(다른 물건의 빛이 섞이지 않게)
  ray.set(P[0].clone().add(P[3]).multiplyScalar(0.5).addScaledVector(n, 0.12), n.clone().negate()); ray.far = 0.4; const hit = ray.intersectObjects(surfaces, false).find(h => h.uv1);
  if (hit) { const G3 = hit.object.geometry, A = G3.attributes, [i, j, l] = [hit.face.a, hit.face.b, hit.face.c], w = q => new THREE.Vector3().fromBufferAttribute(A.position, q).applyMatrix4(hit.object.matrixWorld), t = q => new THREE.Vector2().fromBufferAttribute(A.uv1, q), p0 = w(i), e1 = w(j).sub(p0), e2 = w(l).sub(p0), t0 = t(i), t1 = t(j).sub(t0), t2 = t(l).sub(t0), d11 = e1.dot(e1), d12 = e1.dot(e2), d22 = e2.dot(e2), det = d11 * d22 - d12 * d12; for (const c of P) { const v = c.clone().sub(p0), x = v.dot(e1), y = v.dot(e2), m = (d22 * x - d12 * y) / det, o2 = (d11 * y - d12 * x) / det; U.push(t0.x + t1.x * m + t2.x * o2, t0.y + t1.y * m + t2.y * o2); } }
  const g = new THREE.BufferGeometry(), flat = !U.length; g.setAttribute('position', new THREE.Float32BufferAttribute(P.flatMap(c => [c.x, c.y, c.z]), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 0, 0, 1, 0], 2)); g.setAttribute('uv1', new THREE.Float32BufferAttribute(flat ? new Array(8).fill(0) : U, 2)); g.setIndex([0, 2, 1, 2, 3, 1]);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, defines: { ...(flat && { FLAT: 1 }), ...(o.dark && { DARK: 1 }) }, uniforms: { ...G, toneMappingExposure: G.uExp, map: { value: k.t }, uV: { value: new THREE.Vector4(...(o.light || [0.2, 0.2, 0, 0.5])) }, uShow: { value: 1 }, uGlow: { value: o.glow ?? 0.1 } },
    vertexShader: 'attribute vec2 uv1; varying vec2 vU, vL; void main() { vU = uv; vL = uv1; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D map, tS, tL, tD, tE; uniform vec4 uV; uniform float uShow, uGlow; varying vec2 vU, vL; ${LIGHT} ${AGX} void main() { float a = texture2D(map, vU).a * uShow; if (a < 0.01) discard;
#ifdef FLAT
 vec4 v = uV;
#else
 vec4 v = vec4(texture2D(tS, vL).r, texture2D(tL, vL).r, texture2D(tD, vL).r, texture2D(tE, vL).r);
#endif

 vec3 L = lit(v);
#ifdef DARK
 gl_FragColor = vec4(film(vec3(0.045, 0.026, 0.016) * L), a); return;
#endif
 gl_FragColor = vec4(film(vec3(1.0, 0.95, 0.86) * (L * 2.3 + uGlow * vec3(1.0, 0.86, 0.68))), a); }` })); m.renderOrder = 3; scene.add(m); words.push(m); m.k = k; return m;
}
// 처음 온 사람과 나가 본 사람(2026-12-29, 예오스): 문으로 나가 도시까지 나가 본 적이 있으면(dusk/home.js가 적는다) 「돌아오셨네요」로 맞는다. ?been=0·1은 확인용
const been = () => { if (q.has('been')) return q.get('been') !== '0'; try { return !!localStorage.getItem('dusk.been'); } catch (e) { return false; } }; let back = been(); const hello = k => (back ? '다시 온 ' + k : k);
let doorWord, byeWord, onGlass = [], greet = [];
function letters() {
  for (const m of words.splice(0)) { m.removeFromParent(); m.geometry.dispose(); m.material.uniforms.map.value.dispose(); m.material.dispose(); }
  const T = tall(), E = [1, 0, 0], DN = [0, 0, -1];
  greet = [write(hello('인사'), T ? [3.68, 5, 2.02] : [3.76, 5, 2.07], E, DN, { em: 0.42, fit: T ? 1.5 : 2.02, lh: 1.28, glow: 0.18 }), write(hello('한마디'), T ? [3.69, 5, 1.6] : [3.78, 5, 1.52], E, DN, { em: T ? 0.092 : 0.105, font: 'Info', track: -0.02, lh: 1.6, glow: 0.2 })];
  const a = 0.1, r = [Math.cos(a), Math.sin(a), 0], d = [Math.sin(a), -Math.cos(a), 0]; write('설명', T ? [1.02, 4.53, 0.735] : [1.4, 4.614, 0.735], r, d, { em: T ? 0.045 : 0.06, lh: 1.32, glow: 0.1 }); write('사진', T ? [1.028, 4.395, 0.735] : [1.41, 4.436, 0.735], r, d, { em: T ? 0.02 : 0.021, font: 'Info', track: -0.02, wrap: T ? 0.4 : 0.5, lh: 1.55, glow: 0.12 });
  // 발코니: 유리문에 붙은 글자. 문과 같이 밀린다(2026-12-29, 예오스: 설명을 책상과 발코니가 나눠 맡는다)
  onGlass = [write('발코니', [0.034, 1.93, 1.895], [0, 1, 0], DN, { em: 0.132, lh: 1.24, light: [0.3, 0.3, 0, 0], glow: 0.36 }), write('발코니 설명', [0.034, 1.937, 1.556], [0, 1, 0], DN, { em: 0.056, font: 'Info', track: -0.02, light: [0.3, 0.3, 0, 0], glow: 0.55 })]; for (const m of onGlass) rainPass.scene.add(m); // 빗방울보다 앞에
  write('걷기', T ? [2.53, 0, 1.93] : [3.02, 0, 1.92], [-1, 0, 0], DN, { em: T ? 0.128 : 0.175, dark: 1 }); write('걷기 설명', T ? [2.525, 0, 1.75] : [3.01, 0, 1.67], [-1, 0, 0], DN, { em: T ? 0.053 : 0.058, font: 'Info', track: -0.02, wrap: T ? 0.98 : 1.5, lh: 1.6, dark: 1 });
  door.rotation.y = 0; door.updateMatrixWorld(true); doorWord = write('현관문', [1.2, 0.003, 1.42], [-1, 0, 0], DN, { em: 0.15, light: [0.1, 0.1, 0, 0.62], glow: 0.03 }); byeWord = write('배웅', [1.3, 0.003, 1.42], [-1, 0, 0], DN, { em: 0.15, fit: 0.58, light: [0.1, 0.1, 0, 0.62], glow: 0.03 }); byeWord.material.uniforms.uShow.value = 0; door.attach(doorWord); door.attach(byeWord);
}
// 텔레비전: 한 주의 일기예보(forecast.js). 누르면 다가가고, 칸을 누르면 그날로 나간다. 다른 데를 누르거나 스크롤하면 물러난다
const TV = new Forecast({ THREE, uT: G.uT, cap: (k, d, D) => (k ? say('고른 날')[0].replace('○', D[d.w]) : say('텔레비전')[0]) }), tv = TV.mesh; tv.position.copy(V(4.568, 4.553, 0.944)); scene.add(tv);
const TVAT = () => (tall() ? [4.568, 3.36, 0.99, 0, -2, 60] : [4.568, 4.553 - Math.max(0.853, 0.99 / (innerWidth / innerHeight)), 1.0, 0, -3, 40]); let near = 0, nearTo = 0, nearS = 0;
function sit(on) { if (on && !nearTo) nearS = want(); nearTo = on ? 1 : 0; if (!on) TV.hov = -1; }
/** 화면의 점 → 텔레비전의 칸 */
const tvCol = (x, y) => { ray.setFromCamera(uv.set((2 * x) / innerWidth - 1, 1 - (2 * y) / innerHeight), camera); ray.far = 9; const h = ray.intersectObject(tv, false)[0]; return h ? TV.col(h.uv) : -1; };

// ── 서는 자리: [스크롤, x, y, 높이, 보는 쪽(도), 고개(도), 화각] ── 방향은 0이 북쪽, 왼쪽으로 돌수록 +
const WIDE = [[0, 5.45, 0.55, 1.52, 24, -4.5, 47], [0.5, 5.1, 0.85, 1.52, 24, -5, 46], [1.35, 2.85, 1.7, 1.5, 34, -14, 48], [2, 1.62, 3.66, 1.4, 11, -35, 43], [2.55, 1.6, 3.72, 1.38, 10, -35, 43], [3.08, 1.74, 2.46, 1.49, 90, -2, 45], [3.36, 1.66, 2.38, 1.49, 90, -2, 45], [4.08, -0.28, 2.2, 1.5, 86, -8, 50], [4.7, -0.5, 2.25, 1.5, 83, -9, 48], [5.4, 1.2, 2.55, 1.5, 150, -8, 50], [6.1, 1.85, 3.36, 1.58, 173, -18, 58], [6.6, 1.84, 3.3, 1.57, 173, -18, 58], [7.4, 1.04, 1.72, 1.5, 180, -4, 50]];
const TALL = [[0, 4.32, 0.62, 1.5, 0, -5, 60], [0.5, 4.32, 0.85, 1.5, 0, -5, 59], [1.35, 2.85, 1.9, 1.5, 34, -14, 60], [2, 1.2, 3.7, 1.42, 0, -42, 56], [2.55, 1.2, 3.74, 1.4, 0, -42, 56], [3.08, 2.12, 2.31, 1.49, 88, -2, 60], [3.36, 2.04, 2.28, 1.49, 88, -2, 60], [4.08, -0.28, 2.2, 1.5, 84, -8, 62], [4.7, -0.45, 2.25, 1.5, 82, -8, 60], [5.4, 1.2, 2.55, 1.5, 150, -8, 62], [6.1, 1.72, 4.02, 1.56, 177.7, -10, 60], [6.6, 1.72, 3.94, 1.56, 177.7, -10, 60], [7.4, 1.04, 1.95, 1.5, 180, -6, 60]];
const LAST = 7.4, STOPS = [0.15, 2.25, 3.28, 6.3], tan9 = (a, b, c) => ((b - a) * (c - b) <= 0 ? 0 : Math.sign(c - a) * Math.min(Math.abs(c - a) / 2, 3 * Math.abs(b - a), 3 * Math.abs(c - b))), cr = (a, b, c, d, t) => { const m = tan9(a, b, c), n = tan9(b, c, d), u = t * t, v = u * t; return (2 * v - 3 * u + 1) * b + (v - 2 * u + t) * m + (3 * u - 2 * v) * c + (v - u) * n; }; /* 자리표를 지나치지 않는다: 유리 앞에 설 때 고개가 넘어갔다 오지 않게 */
const pose = v => along(tall() ? TALL : WIDE, clamp(v, 0, LAST));
function along(A, s) { let i = 0; while (i < A.length - 2 && A[i + 1][0] <= s) i++; const g = k => A[clamp(k, 0, A.length - 1)], t = (s - A[i][0]) / (A[i + 1][0] - A[i][0]); return [1, 2, 3, 4, 5, 6].map(j => cr(g(i - 1)[j], g(i)[j], g(i + 1)[j], g(i + 2)[j], t)); }
// 발코니 유리문의 글 앞에서는 스크롤 0.4에 걸음 0.16만 간다(읽을 틈)
const DW = 3.2, DL = 0.4, DS = 0.16, END = LAST + DL - DS, walk = t => (t < DW ? t : t < DW + DL ? DW + (t - DW) * (DS / DL) : t - DL + DS), back2 = v => (v < DW ? v : v < DW + DS ? DW + (v - DW) * (DL / DS) : v + DL - DS);
const room = () => document.documentElement.scrollHeight - innerHeight, want = () => walk((scrollY / room()) * END), goto = v => scrollTo({ top: (back2(v) / END) * room(), behavior: calm ? 'auto' : 'smooth' });
document.querySelectorAll('#plan button').forEach((b, i) => { b.onclick = () => goto(STOPS[i]); });

// ── 물건이 먼저 움직인다 ── g: 0~1(다가간 정도). 누르면 act
const box = (x0, x1, y0, y1, h0, h1) => new THREE.Box3(new THREE.Vector3(x0, Y0 + h0, -y1), new THREE.Vector3(x1, Y0 + h1, -y0));
const THINGS = {
  lamp: { box: box(2.95, 3.45, 4.45, 4.95, 0.62, 1.55), at: [0, 1.6], act: () => { K.L = K.L > 0.5 ? 0 : 1; } },
  tv: { box: box(4.27, 4.87, 4.5, 4.97, 0.62, 1.15), at: [0, 1.6], act: () => sit(true) },
  camera: { box: box(1.2, 1.56, 4.5, 4.72, 0.72, 0.9), at: [0, 2.9], act: () => goto(STOPS[1]) },
  balcony: { box: box(-0.05, 0.08, 1.5, 4.1, 0, 2.05), at: [0, 3.6], act: () => goto(s > 3 ? 4.35 : STOPS[2]) },
  shoes: { box: box(0.62, 1.36, 0.86, 1.24, -0.17, 0.02), at: [5, 7.4], act: () => goto(LAST) },
  door: { box: box(0.6, 1.42, -0.06, 0.04, -0.16, 1.98), at: [5, 7.4], act: () => leave() },
};
const HINT = [[0, 1.1, ['tv', 'balcony', 'lamp']], [1.6, 2.9, ['camera']], [3, 3.6, ['balcony']], [5.6, 6.9, ['shoes', 'door']], [6.9, 9, ['door']]];
for (const k in THINGS) Object.assign(THINGS[k], { g: 0, v: 0, hint: 0 });
let now = 0, s = want(), hot = null, ptr = null, idle = 2.2, turn = 0, leaving = 0, sway = [0, 0];
const uv = new THREE.Vector2(), hitP = new THREE.Vector3();
function pick(x, y) { ray.setFromCamera(uv.set((2 * x) / innerWidth - 1, 1 - (2 * y) / innerHeight), camera); let best = null, d = 99; for (const k in THINGS) { const T = THINGS[k]; if (s < T.at[0] - 0.1 || s > T.at[1]) continue; const h = ray.ray.intersectBox(T.box, hitP); if (h && h.distanceTo(camera.position) < d) { d = h.distanceTo(camera.position); best = k; } } return best; }
addEventListener('pointermove', e => { if (e.pointerType !== 'touch') ptr = [e.clientX, e.clientY]; }); document.addEventListener('pointerleave', () => { ptr = null; });
addEventListener('click', e => { if (e.target.closest('a, button') || leaving) return; if (nearTo) { const c = tvCol(e.clientX, e.clientY); if (c < 0) return sit(false); TV.choose(c); clearTimeout(sit.t); sit.t = setTimeout(() => sit(false), 1500); return; } const k = pick(e.clientX, e.clientY); if (k) THINGS[k].act(); });
addEventListener('keydown', e => { if (!nearTo) return; const d = { ArrowLeft: -1, ArrowRight: 1 }[e.code]; if (d) { TV.choose(TV.sel + d); clearTimeout(sit.t); e.preventDefault(); } else if (e.code === 'Escape' || e.code === 'Enter') sit(false); });
// 나가면 엘리베이터를 타고 내려간다(dusk/ui/lift.js). 이 표시가 있을 때만 거리 쪽에서 처음 화면 대신 엘리베이터가 뜬다. 그림은 현관에 다가갈 때 미리 받아 둔다
const LIFT = 'front left right ceil door0 door1 strip L0 L1 fr7 cor corw fr1 hfl hcl hl hr he hd0 hd1 hbk'.split(' '); let warmed = false; const warm = () => { if (warmed) return; warmed = true; for (const n of LIFT) new Image().src = new URL(`../dusk/ui/lift/${n}.webp`, import.meta.url).href; };
const down = () => { try { sessionStorage.setItem('dusk.lift', JSON.stringify({ seed: HOME[0], home: HOME[1], id: HOME[2], ...TV.go })); localStorage.setItem('dusk.day', TV.go.day); localStorage.setItem('dusk.home', HOME[2]); localStorage.setItem('dusk.room', location.pathname); } catch (e) { /* 저장소를 못 쓰면 처음 화면이 뜬다 */ } location.href = 'dusk.html'; };
$('#out').addEventListener('click', e => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); warm(); snd.end(0.6); $('#fade').classList.add('on'); setTimeout(down, 560); });
function leave() { if (leaving) return; sit(false); leaving = now; $('#plan').classList.add('off'); document.documentElement.style.overflow = 'hidden'; warm(); out.add('south'); setTimeout(() => { $('#fade').classList.add('on'); snd.end(0.7); }, 3250); setTimeout(down, 3900); }
if (matchMedia('(pointer: coarse)').matches) { addEventListener('pagehide', () => { try { renderer.forceContextLoss(); } catch (e) { /* 이미 없어짐 */ } }); addEventListener('pageshow', e => { if (e.persisted) location.reload(); }); } // 폰: 나가면 이 방의 그래픽 메모리(280MB쯤)를 놓아준다. 브라우저가 뒤로 가기에 쓰려고 방을 통째로 쥐고 있으면 거리와 겹친다. 뒤로 오면 새로 연다(2026-12-29)
addEventListener('pageshow', e => { if (e.persisted) { if (!back && been()) { back = true; letters(); } leaving = 0; $('#plan').classList.remove('off'); document.documentElement.style.overflow = ''; $('#fade').classList.remove('on'); } });

// 돌아오는 장면(2026-12-29, 예오스: 택시를 타고 집으로 돌아온다): 현관으로 들어와 스탠드가 켜지면 「돌아오셨네요」가 보인다. [초, x, y, 높이, 보는 쪽, 고개, 화각]. 누르거나 굴리면 빨리 지나간다. 걷는 길과 때는 Claude가 정했다
const COME = () => [[0, 1.04, -0.1, 1.5, -5, -6, 58], [1.5, 1.05, 0.9, 1.5, -15, -5, 56], [2.8, 2.1, 1.2, 1.51, -32, -5, 52], [5.4, ...(tall() ? TALL : WIDE)[0].slice(1)]]; let coming = -1, hurry = 1;
function arrive() { coming = 0; view.style.backgroundImage = 'none'; K.L = lampK = 0; document.documentElement.style.overflow = 'hidden'; const fast = () => { hurry = 5; }; for (const n of ['pointerdown', 'wheel', 'keydown', 'touchmove']) addEventListener(n, fast, { once: true, passive: true }); try { sessionStorage.removeItem('dusk.back'); } catch (e) { /* 저장소 없음 */ } setTimeout(() => document.documentElement.classList.remove('in'), 60); }
function live(dt) {
  G.uT.value = now; s += (want() - s) * (calm ? 1 : 1 - Math.exp(-dt * 5.5)); if (Math.abs(want() - s) < 1e-4) s = want();
  if (nearTo && Math.abs(want() - nearS) > 0.08) sit(false); near += (nearTo - near) * (calm ? 1 : 1 - Math.exp(-dt * 4.2)); if (Math.abs(nearTo - near) < 1e-3) near = nearTo; TV.hov = nearTo && ptr ? tvCol(...ptr) : -1;
  hot = leaving || nearTo ? null : ptr ? pick(...ptr) : null; document.body.classList.toggle('hot', !!hot || TV.hov >= 0);
  if ((idle -= dt) < 0 && !calm && !leaving) { idle = 3.6; const H = HINT.find(([a, b]) => s >= a && s < b); if (H && !hot && !window.__hold) THINGS[H[2][turn++ % H[2].length]].hint = 1.25; }
  for (const k in THINGS) { const T = THINGS[k]; T.hint = Math.max(0, T.hint - dt); const to = hot === k ? 1 : T.hint > 0 ? 0.8 : 0; T.v += ((to - T.g) * 90 - T.v * 13) * dt; T.g += T.v * dt; } // 살짝 튀는 용수철
  const g = k => THINGS[k].g, open = step(3.4, 3.86, s) * (1 - step(5.0, 5.6, s)), t = now; if (s > 5.2) warm(); if (s > 4.6) out.add('south'); if (out.on.south) out.on.south.visible = s > 5.2 || !!leaving; out.step(dt, s < 6 && !leaving);
  // 베란다 유리문과 커튼
  slide.position.z = slide.home.z - Math.max(open * 1.2, clamp(g('balcony'), 0, 1.2) * 0.13); THINGS.balcony.wind = mix(THINGS.balcony.wind || 0, Math.max(open, g('balcony') * 0.8), 1 - Math.exp(-dt * 1.6)); G.uWind.value = THINGS.balcony.wind; snd.mix(Math.max(clamp(THINGS.balcony.wind), leaving ? 0.8 * step(0.3, 1.5, now - leaving) : 0)); rainPass.panes[0].mesh.position.z = -2.17 + slide.position.z - slide.home.z; for (const m of onGlass) { m.position.z = slide.position.z - slide.home.z; m.visible = coming < 0; }
  // 카메라는 고개를 들고 필름은 구른다
  const c = g('camera'); cam.position.y = cam.home.y + 0.016 * c; cam.rotation.set(-0.16 * c, 0.16 * c + 0.05 * c * Math.sin(t * 5), 0.05 * c * Math.sin(t * 3.1)); film.forEach((f, i) => { f.rotation.y = c * (i ? -1.1 : 1.4); f.position.y = f.home.y + 0.008 * Math.max(0, c) * Math.abs(Math.sin(t * 6 + i * 1.6)); });
  // 신발은 제자리걸음
  const w = g('shoes'); shoe.forEach((o, i) => { const p = Math.max(0, Math.sin(t * 7.4 + i * Math.PI)); o.position.y = o.home.y + 0.045 * w * p; o.position.z = o.home.z + 0.03 * w * p; o.rotation.x = 0.24 * w * p; });
  // 현관문: 손잡이가 먼저, 문은 그다음
  const L = leaving ? now - leaving : 0, D = clamp(g('door'), 0, 1.15); lever.rotation.z = -0.62 * Math.max(clamp(D * 1.6), leaving ? step(0, 0.25, L) * (1 - step(0.7, 1.1, L)) : 0); door.rotation.y = -Math.max(0.2 * clamp(D * 1.5 - 0.5, 0, 1.2), leaving ? step(0.2, 1.4, L) * 1.62 : 0, coming >= 0 ? 1.5 * (1 - step(0.7, 1.9, coming)) : 0); for (const m of greet) m.material.uniforms.uShow.value = coming >= 0 ? clamp(lampK) : 1; if (byeWord) { const b = leaving ? step(0.02, 0.2, L) : 0; doorWord.material.uniforms.uShow.value = 1 - b; byeWord.material.uniforms.uShow.value = b; } // 누르면 「나가기」가 「다녀오세요」로
  // 빛
  const lamp = (lampK += (K.L - lampK) * (1 - Math.exp(-dt * 9))) * (1 + 0.32 * g('lamp')); shade.rotation.z = 0.045 * g('lamp') * Math.sin(t * 6); sensor += ((step(5.35, 5.75, s) > 0.5 || (coming >= 0 && coming < 3.4) ? 1 : 0) - sensor) * (1 - Math.exp(-dt * 7));
  G.uKs.value.set(GAIN[0] * 1.5, GAIN[1] * lamp, GAIN[2] * mix(4, 9, step(1.2, 2, s) * (1 - step(2.8, 3.4, s))) * (1 + 0.15 * c), GAIN[3] * sensor); G.uKh.value.set(GAIN[0], 0, 0, GAIN[3]);
  TV.u.uOn.value += (1 - TV.u.uOn.value) * (1 - Math.exp(-dt * 7)); TV.u.uN.value = 0.02; TV.step(dt, g('tv'));
  // 나
  const P = pose(s), k = 1 - Math.exp(-dt * 3), nr = ease(near); if (nr) TVAT().forEach((v, i) => { P[i] = mix(P[i], v, nr); }); if (coming >= 0) { coming += dt * hurry; const A = COME(), T = A[A.length - 1][0]; if (coming >= T) { coming = -1; document.documentElement.style.overflow = ''; } else { along(A, coming).forEach((v, i) => { P[i] = v; }); P[2] += 0.011 * Math.sin(coming * 9.4) * step(T, T - 1.2, coming); if (coming > 2.2) K.L = 1; } } if (ptr && !calm) { sway[0] += ((ptr[0] / innerWidth - 0.5) - sway[0]) * k; sway[1] += ((ptr[1] / innerHeight - 0.5) - sway[1]) * k; }
  if (leaving) { const a = step(0.7, 2.3, L), b = step(1.45, 2.95, L); P[0] = mix(mix(P[0], 1.02, step(0, 0.9, L)), 2.3, step(1.9, 4.1, L)); P[1] = mix(P[1], -0.78, a); P[3] = mix(P[3], 180, step(0, 0.8, L)) + 101 * b; P[4] = mix(P[4], -1, a); P[5] = mix(P[5], 58, b); } // 문을 나가 왼쪽으로 돌아서 복도를 걷는다. 전에는 난간으로 곧장 나아가서 뛰어내리는 것 같았다(2026-12-29)
  camera.position.copy(V(P[0], P[1], P[2])); camera.rotation.set((P[4] - sway[1] * 2.4 * (1 - 0.7 * nr)) * Math.PI / 180, (P[3] - sway[0] * 4 * (1 - 0.7 * nr)) * Math.PI / 180, 0); if (!tall() && innerHeight < 520) P[5] *= 0.8; if (camera.fov !== P[5]) { camera.fov = P[5]; camera.updateProjectionMatrix(); }
  $('#me').setAttribute('transform', `translate(${(P[0] * 10).toFixed(1)} ${(50 - P[1] * 10).toFixed(1)}) rotate(${(-camera.rotation.y * 180 / Math.PI).toFixed(1)})`); $('#out').classList.toggle('off', s > 6.95);
}
let lampK = 1, sensor = 0; const snd = new RoomSound(); out.onCue = (n, L) => { if (L) for (const [m] of L) snd.pass(m, false); else snd.pass(n); };

// ── 그리기 ──
const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: touch ? 2 : 4 }); rt.depthTexture = new THREE.DepthTexture(4, 4);
const composer = new EffectComposer(renderer, rt); composer.renderTarget2.depthTexture?.dispose(); composer.renderTarget2.depthTexture = new THREE.DepthTexture(4, 4); composer.addPass(new RenderPass(scene, camera));
const pane = (x, y, W, H, h, rotY) => ({ center: V(x, y, h), W, H, rotY }), rainPass = new WindowRainPass({ camera, quality: touch ? 'mid' : 'high', panes: [pane(0.022, 2.17, 1.17, 1.89, 1.02, Math.PI / 2), pane(-0.026, 3.43, 1.17, 1.89, 1.02, Math.PI / 2), pane(1.52, 5.01, 1.6, 1.09, 1.415, 0)] }); composer.addPass(rainPass);
const glow = touch ? null : new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.2, 0.5, 0.86); if (glow) composer.addPass(glow); composer.addPass(new OutputPass());
let was = null; function size() { const w = innerWidth, h = innerHeight; { const H = f => (Math.atan(Math.tan((f * Math.PI) / 360) * (w / h)) * 180) / Math.PI; WIDE[0][4] = Math.min(24, H(47) - 6.5); WIDE[1][4] = Math.min(24, H(46) - 11.5); } renderer.setSize(w, h, false); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); if (was !== tall()) { was = tall(); letters(); } }
size(); addEventListener('resize', size); live(0.001);
/** 방 한가운데서 둘레를 한 번 찍어 바닥과 금속에 비친다 */
{ const C = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), cc = new THREE.CubeCamera(0.05, 200, C), black = new THREE.WebGLCubeRenderTarget(4); G.uEnv.value = black.texture; cc.position.copy(V(2.6, 2.8, 1.25)); scene.add(cc); for (const m of words) m.visible = false; const e = G.uExp.value; cc.update(renderer, scene); for (const m of words) m.visible = true; G.uExp.value = e; G.uEnv.value = C.texture; scene.remove(cc); }
rainPass.advance(renderer, 5);
// 약한 그래픽카드(2026-12-29): 한 장에 25ms가 넘는 것이 두 번(60장씩) 이어지면 번짐을 끄고 그림을 조금 작게 그린다. 많아야 세 번. 줄이기 전에 한 장을 실제로 재 본다: 화면이 초당 30장으로 묶인 것(절전, 가려진 창)은 그래픽카드 탓이 아니다. 기준은 Claude가 정했다
const cost = () => { const gl = renderer.getContext(), px = new Uint8Array(4), rd = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }; composer.render(); rd(); const t = performance.now(); for (let i = 0; i < 3; i++) composer.render(); rd(); return (performance.now() - t) / 3; };
let fps9 = [], bad = 0, cut = 0; const relief = d => { if (cut > 2 || now < 3 || d > 0.4) return; fps9.push(d); if (fps9.length < 60) return; const m = fps9.sort((a, b) => a - b)[30]; fps9 = []; bad = m > 0.025 ? bad + 1 : 0; if (bad < 2) return; bad = 0; if (cost() < 17) { cut = 9; return; } cut++; if (glow) glow.enabled = false; renderer.setPixelRatio(renderer.getPixelRatio() * 0.8); size(); };
let last = 0; function frame(ms) { if (!window.__hold) requestAnimationFrame(frame); if (document.hidden) return; relief((ms - last) / 1000 || 0.016); const dt = Math.min(0.05, (ms - last) / 1000 || 0.016); last = ms; now += dt; live(dt); composer.render(); }
window.__home = { THREE, out, size, scene, camera, renderer, composer, G, K, THINGS, N, live, pose, tv, TV, sit, at: v => { scrollTo(0, (back2(v) / END) * room()); s = v; }, run: (n, dt = 1 / 30) => { for (let i = 0; i < n; i++) { now += dt; live(dt); } composer.render(); }, leave: t => { leaving = t === null ? 0 : now - t || 1e-6; }, text: (o = {}, b = back) => { for (const k in o) document.querySelector(`#text [data-el="${k}"]`).innerHTML = o[k]; back = b; letters(); TV.draw(); } };
if (document.documentElement.classList.contains('in') || q.has('come')) { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; scrollTo(0, 0); s = 0; arrive(); }
if (!q.has('hold')) { requestAnimationFrame(frame); view.classList.add('on'); } else { window.__hold = true; view.classList.add('on'); }
window.__ready = true; if (!calm) setTimeout(() => out.film(), 900); /* 거리가 움직이기 시작한다 */ setTimeout(() => out.add('south'), 2600); // 바로 나가도 복도 밖이 비어 있지 않게 미리 읽는다
