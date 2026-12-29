// 창밖(2026-12-29, 예오스: 방 창밖의 도시가 가짜 배경 이미지로 보인다). 우리 집으로 고른 맨션 7층에서 진짜 도시를 찍은 것이다(tools/homecap.js, 자리는 dusk/city/world/homes.js).
// - 그림마다 깊이가 있어서 납작한 배경이 아니라 진짜 거리에 놓인 면이 된다: 방 안을 걸으면 건너편 건물이 먼 건물 앞에서 움직인다.
// - 가까운 건물(45m 안) 뒤로 드러나는 자리는 그 건물을 지우고 한 번 더 찍은 그림(…f.webp)이 메운다.
// - 서쪽(베란다 쪽)은 건물의 오른쪽 옆, 남쪽(현관문 밖 복도)은 현관이 있는 길 쪽, 북쪽(책상 창)은 건물 뒤다. 저마다 제 창으로만 보인다.
import * as THREE from 'three'; import { bag, image } from '../dusk/ui/bag.js';
const R = Math.PI / 180, NEAR = 1 / 45, K = 0.32, FAR = 280;
/** at: 찍은 자리(방의 x 동, y 북, 높이), a0: 왼끝 방위(북 0, 왼쪽으로 +), aw·eh: 너비·키(도), e1: 위끝. hole: 방 안에서 볼 때 지나야 하는 창 */
const SIDE = {
  west: { at: [-1.2, 2.4, 1.52], a0: 155, aw: 135, e1: 30, eh: 72, far: true, hole: 'if (c.z > 0.02) discard; if (c.x > 0.0) { float z = mix(c.z, vW.z, c.x / (c.x - vW.x)); if (z < -4.3 || z > -1.3) discard; }' },
  south: { at: [1.1, -1.85, 1.52], a0: 274, aw: 135, e1: 30, eh: 72, far: true, hole: 'if (c.z < 0.0) { float x = mix(c.x, vW.x, c.z / (c.z - vW.z)); if (x < 0.4 || x > 1.6) discard; }' },
  north: { at: [1.5, 6.1, 1.52], a0: 60, aw: 110, e1: 22, eh: 64, far: false, hole: 'if (c.z > 0.02) discard; if (c.z > -5.0) { float x = mix(c.x, vW.x, (c.z + 5.0) / (c.z - vW.z)); if (x < 0.5 || x > 2.5) discard; }' },
};
/** 깊이 그림을 숫자로 */
async function depth(b) { const im = await createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); return { w: im.width, h: im.height, d: g.getImageData(0, 0, im.width, im.height).data }; }
/** 한 조각의 면. ch: 0 전체, 1 가까운 것을 지운 것. st: 깊이 몇 화소마다 꼭짓점 하나 */
function sheet(D, S, ch, st, cut) {
  const nx = Math.ceil(D.w / st), ny = Math.ceil(D.h / st), V = new Float32Array(nx * ny * 3), U = new Float32Array(nx * ny * 2), Q = new Float32Array(nx * ny), I = [], inv = (x, y) => { const v = D.d[(Math.min(D.h - 1, Math.max(0, y)) * D.w + Math.min(D.w - 1, Math.max(0, x))) * 4 + ch] / 255; return v * v * K; };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const px = Math.min(D.w - 1, i * st), py = Math.min(D.h - 1, j * st), u = i === 0 ? 0 : i === nx - 1 ? 1 : (px + 0.5) / D.w, v = j === 0 ? 0 : j === ny - 1 ? 1 : (py + 0.5) / D.h; let q = 0; for (let a = -st; a <= st; a++) for (let b = -st; b <= st; b++) q = Math.max(q, inv(px + a, py + b)); // 둘레에서 가장 가까운 것: 테두리의 화소가 가까운 건물을 따라간다
    const k = j * nx + i, az = (S.a0 - u * S.aw) * R, el = (S.e1 - v * S.eh) * R, r = Math.min(FAR, 1 / Math.max(q, 1e-4)) * (ch ? 1.012 : 1); Q[k] = q; V.set([-Math.sin(az) * Math.cos(el) * r, Math.sin(el) * r, -Math.cos(az) * Math.cos(el) * r], k * 3); U.set([u, 1 - v], k * 2);
  }
  for (let j = 0; j + 1 < ny; j++) for (let i = 0; i + 1 < nx; i++) { const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1, n = Math.max(Q[a], Q[b], Q[c], Q[d]), f = Math.min(Q[a], Q[b], Q[c], Q[d]); if (cut && n > NEAR && f < NEAR && n > f * 1.45) continue; /* 가까운 건물의 테두리: 끊어서 뒤의 그림을 보인다 */ I.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(V, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setIndex(I); return g;
}
// 움직이는 것(차, 사람, 신호, 물웅덩이): 같은 자리에서 찍어 되풀이하게 만든 영상(tools/homefilm.py)을 찍은 방향 그대로 그림 위에 비춘다
const FILM = `uniform sampler2D film, fm; uniform vec4 uB; uniform vec3 uR, uU, uE; uniform vec2 uT9; uniform float uF; varying vec3 vP;
vec3 filmed(vec3 c) { if (uF <= 0.0) return c; float z = dot(vP, uE); if (z <= 0.0) return c; vec2 p = vec2(dot(vP, uR), -dot(vP, uU)) / z / uT9 * 0.5 + 0.5, q = (p - uB.xy) / (uB.zw - uB.xy); if (min(q.x, q.y) <= 0.0 || max(q.x, q.y) >= 1.0) return c; q.y = 1.0 - q.y;
  vec3 v = texture2D(film, q).rgb; v = mix(v / 12.92, pow((v + 0.055) / 1.055, vec3(2.4)), step(0.04045, v)); return mix(c, v, texture2D(fm, q).r * uF); }`;
export class Outside {
  /** V: 방의 자리 → 세계, base: 집의 꾸러미 주소(뒤에 -a.bin, -b.bin, .mp4가 붙는다) */
  constructor({ scene, V, base, touch }) { Object.assign(this, { scene, V, base, touch }); this.on = {}; }
  async add(side) {
    if (this.on[side]) return this.on[side]; const S = SIDE[side], G = new THREE.Group(), F = await bag(`${this.base}-${side === 'south' ? 'b' : 'a'}.bin`), tex = async n => { const t = new THREE.Texture(await image(F[n + '.webp'])); t.needsUpdate = true; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; };
    const [D, a, b] = await Promise.all([depth(F[side + '-d.webp']), tex(side), S.far ? tex(side + 'f') : null]), st = this.touch ? 2 : 1;
    const FU = side === 'west' && (this.fu = { film: { value: null }, fm: { value: null }, uB: { value: new THREE.Vector4(0, 0, 1, 1) }, uR: { value: new THREE.Vector3() }, uU: { value: new THREE.Vector3() }, uE: { value: new THREE.Vector3() }, uT9: { value: new THREE.Vector2(1, 1) }, uF: { value: 0 } });
    const skin = (map, back) => new THREE.ShaderMaterial({ depthWrite: !back, side: THREE.DoubleSide, toneMapped: false, uniforms: { map: { value: map }, ...(FU || {}) }, vertexShader: 'varying vec2 vU; varying vec3 vW, vP; void main() { vU = uv; vP = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: `uniform sampler2D map; varying vec2 vU; varying vec3 vW; ${FU ? FILM : ''} void main() { vec3 c = cameraPosition; ${S.hole} vec3 o = texture2D(map, vU).rgb; ${FU ? 'o = filmed(o);' : ''} gl_FragColor = vec4(o, 1.0); }` });
    G.add(new THREE.Mesh(sheet(D, S, 0, st, S.far), skin(a))); if (b) G.add(new THREE.Mesh(sheet(D, S, 1, st * 2, false), skin(b, true))); G.children.forEach((m, i) => { m.frustumCulled = false; m.renderOrder = -1 - i; }); /* 메우는 그림은 먼저 칠하고 그 위에 앞 그림을 덮는다: 끊긴 틈으로만 보인다 */ G.position.copy(this.V(...S.at)); this.scene.add(G); return (this.on[side] = G);
  }
  /** 거리를 움직인다. 못 틀면(절전 따위) 멈춘 그림 그대로 둔다 */
  async film() {
    if (this.vid || !this.fu) return; const v = (this.vid = document.createElement('video')), U = this.fu, R9 = Math.PI / 180, F = await bag(this.base + '-a.bin'); if (!F['film.json']) return; const J = JSON.parse(await F['film.json'].text());
    Object.assign(v, { muted: true, loop: true, playsInline: true, preload: 'auto' }); v.src = this.base + '.mp4'; const fm = new THREE.Texture(await image(F['film.webp'])); fm.needsUpdate = true; try { await v.play(); } catch { return; }
    const t = new THREE.VideoTexture(v), a = J.az * R9, e = J.el * R9; U.film.value = t; U.fm.value = fm; U.uB.value.set(...J.box); U.uT9.value.set(...J.tan); U.uE.value.set(-Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); U.uR.value.set(Math.cos(a), 0, -Math.sin(a)); U.uU.value.set(Math.sin(a) * Math.sin(e), Math.cos(e), Math.cos(a) * Math.sin(e)); this.cue = J.cue || []; this.moving = true; if (this.cue.length) this.onCue?.(null, this.cue);
  }
  /** 매 장: 영상을 서서히 켠다. see: 서쪽이 보이는가(안 보이면 세워 둔다) */
  step(dt, see = true) { if (!this.moving) return; const v = this.vid, t = v.currentTime, w = this.at9 ?? t; this.at9 = t; for (const [n, s] of this.cue) if (see && (t >= w ? s > w && s <= t : s > w || s <= t)) this.onCue?.(n); /* 지나가는 것의 소리 */ if (see && v.paused) v.play().catch(() => {}); else if (!see && !v.paused) v.pause(); this.fu.uF.value = Math.min(1, this.fu.uF.value + dt / 1.2); }
}
