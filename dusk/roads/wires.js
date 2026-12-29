// 전선(2026-12-11, 예오스: 멀리 있는 전선이 두꺼워 보인다 — 화면에 늘 같은 두께로 그려서였다).
// 예전에는 1픽셀 선(LineSegments)이라 거리와 상관없이 화면에서 같은 굵기였다. 멀리 있는 전선이 가까운 것만큼 굵어 보였다.
// 지금은 카메라를 보는 가는 띠로 그린다. 굵기는 실제 전선 굵기(지름 1.6cm)라 멀수록 가늘어진다.
// 화면에서 1.5픽셀보다 가늘어지면 굵기는 1.5픽셀로 두고 그만큼 옅게 한다(멀리서 끊기거나 반짝이지 않게. raindrops.js와 같은 방법).
// 굵기, 색은 Claude가 정했다(예오스 결정 아님).
import THREE from '../../src/three.js';
import { buf, sphere } from '../city/pack.js';

const VS = `
attribute vec3 aB; attribute float aSide;
uniform float uR, uScreenH;
varying float vS, vA;
#include <fog_pars_vertex>
void main() {
  vec3 p = position, dir = normalize(aB - p), toC = cameraPosition - p; float d = length(toC);
  vec3 side = normalize(cross(dir, toC / max(d, 1e-4)));
  float px = 2.0 * d / (projectionMatrix[1][1] * uScreenH); // 이 거리에서 한 픽셀의 크기(m)
  float w = max(uR, px * 0.75);                               // 반폭: 실제 반지름, 또는 화면에서 0.75픽셀(전체 1.5픽셀)
  vA = uR / w; vS = aSide;
  vec4 mvPosition = viewMatrix * vec4(p + side * w * aSide, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const FS = `
uniform vec3 uColor; varying float vS, vA;
#include <fog_pars_fragment>
void main() {
  float a = vA * (1.0 - smoothstep(0.35, 1.0, abs(vS)));
  gl_FragColor = vec4(uColor, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

/** 여러 전선이 같이 쓰는 재질. 화면 높이가 바뀌면 setScreenH */
export function wireMaterial(color = '#1b1f27', radius = 0.008) {
  const m = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uColor: { value: new THREE.Color(color) }, uR: { value: radius }, uScreenH: { value: 800 } }]),
    vertexShader: VS, fragmentShader: FS, fog: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  m.setScreenH = h => { m.uniforms.uScreenH.value = h; };
  return m;
}

/** 선분 목록(Float32Array: 선분마다 끝점 두 개의 x, y, z) → 띠의 정점 자료(넘길 수 있다) */
export function wireData(pos) {
  const n = pos.length / 6, P = new Float32Array(n * 12), B = new Float32Array(n * 12), S = new Int8Array(n * 4), idx = n * 4 > 65535 ? new Uint32Array(n * 6) : new Uint16Array(n * 6);
  for (let i = 0; i < n; i++) {
    const o = i * 12, q = i * 6, v = i * 4;
    for (let k = 0; k < 3; k++) { const a = pos[q + k], b = pos[q + 3 + k]; P[o + k] = P[o + 3 + k] = B[o + 6 + k] = B[o + 9 + k] = a; P[o + 6 + k] = P[o + 9 + k] = B[o + k] = B[o + 3 + k] = b; }
    S[v] = S[v + 2] = -1; S[v + 1] = S[v + 3] = 1; // b 쪽은 방향이 뒤집혀 옆도 뒤집힌다: (b,-1)이 (a,+1)과 같은 쪽
    idx[q] = idx[q + 3] = v; idx[q + 1] = v + 1; idx[q + 2] = idx[q + 4] = v + 2; idx[q + 5] = v + 3;
  }
  return { P, B, S, idx, box: sphere(P) };
}
export function wireOf(d, mat) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', buf(d.P, 3)); g.setAttribute('aB', buf(d.B, 3)); g.setAttribute('aSide', buf(d.S, 1)); g.setIndex(buf(d.idx, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(d.box[0], d.box[1], d.box[2]), d.box[3]);
  const m = new THREE.Mesh(g, mat); m.renderOrder = 5;
  return m;
}
export const wireMesh = (pos, mat) => wireOf(wireData(pos), mat);
