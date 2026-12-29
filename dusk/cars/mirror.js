// 「차 안 시점」의 바깥 거울(2026-12-17, 예오스: 리소스를 많이 쓰면 빼고 미미하면 넣는다).
// 거울 면을 창으로 삼아, 거울 너머(뒤쪽)만 좁게 작은 화면에 그린다. 거울이 화면에 들어올 때만, 한 장을 EVERY 프레임에 한 번씩 그린다(두 장은 엇갈려서).
// 길가 소품(전봇대·울타리·나무·자전거 따위)은 거울에 안 그린다. 화질 「낮음」에서는 거울을 아예 안 그린다(예전처럼 어두운 면). 주소에 ?mirror=0을 붙여도 꺼진다.
// 거울 각은 운전석에서 뒤가 보이게 맞춘 것이다(adj). 실제 바깥 거울처럼 조금 넓게 비춘다(WIDE). 비가 와도 거울 면에는 물방울이 없다.
// 크기·각·넓이는 Claude가 정했다.
import * as THREE from 'three';

const SIZE = [256, 144], WIDE = 1.7, FAR = 2600, EVERY = 4, SKIP = ['furn', 'wire', 'tree', 'psign', 'gsign', 'vend', 'roof'];
export const CAB_LAYER = 5; // 실내와 거울만의 층. 전에 쓰던 2층은 그림자(fx/shadow.js SHADOW_LAYER)와 겹쳐서, 그림자를 그릴 때 거울이 흰 단색으로 덮여 번쩍였다(2026-12-17 예오스)
/** 거울을 안 그리는 화질(중간·낮음)의 거울 면: 비치는 쪽의 하늘색과 그 아래 어두운 길·집의 윤곽만(2026-12-29. 전에는 새까만 판이라 구멍처럼 보였다). tone: 하늘의 색(uSkyZ·uSkyM·uSkyH) */
const plain = (tone, N) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...tone, uN: { value: N.clone() } }, vertexShader: 'uniform vec3 uN; varying vec3 vW, vN; void main() { vW = (modelMatrix * vec4(position, 1.0)).xyz; vN = normalize(mat3(modelMatrix) * uN); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }',
  fragmentShader: 'uniform vec3 uSkyM, uSkyH; varying vec3 vW, vN; void main() { vec3 r = reflect(normalize(vW - cameraPosition), normalize(vN)); float a = atan(r.x, r.z), top = 0.07 + 0.035 * sin(a * 9.0) * sin(a * 23.0 + 1.0) + 0.02 * step(0.3, sin(a * 41.0)); vec3 sky = mix(uSkyH, uSkyM, smoothstep(0.05, 0.4, r.y)), low = uSkyH * mix(0.16, 0.3, smoothstep(0.02, -0.25, r.y)); gl_FragColor = vec4(mix(low, sky, smoothstep(top - 0.012, top + 0.012, r.y)) * vec3(0.78, 0.82, 0.86), 1.0); }' });
export class CabMirror {
  /** geo: 거울 면(차 좌표), eye0: 거울을 맞추는 눈(운전석), side: 오른쪽 1, 왼쪽 -1 */
  constructor({ geo, eye0, side, scene, sky, city, hide = [], off, tone }) {
    this.scene = scene; this.sky = sky; this.side = side; this.city = city; this.hide = hide; this.eye = eye0.clone(); this.n = 0; this.M = new THREE.Matrix4(); this.drawn = 0;
    const C = (this.C = new THREE.Box3().setFromBufferAttribute(geo.attributes.position).getCenter(new THREE.Vector3())), d = C.clone().sub(eye0).normalize(), r = new THREE.Vector3(-1, side ? -0.045 : -0.03, side * 0.1).normalize(); if (!side) this.wide = 1.15; // side 0: 룸미러(승용차)
    this.N = r.sub(d).normalize(); this.U = new THREE.Vector3(0, 1, 0).addScaledVector(this.N, -this.N.y).normalize(); this.R = new THREE.Vector3().crossVectors(this.N, this.U);
    const p = geo.attributes.position, v = new THREE.Vector3(), uv = new Float32Array(p.count * 2); let w = 0, h = 0; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).sub(C); uv[i * 2] = v.dot(this.R); uv[i * 2 + 1] = v.dot(this.U); w = Math.max(w, Math.abs(uv[i * 2])); h = Math.max(h, Math.abs(uv[i * 2 + 1])); } this.w = w; this.h = h;
    for (let i = 0; i < p.count; i++) { uv[i * 2] = uv[i * 2] / w / 2 + 0.5; uv[i * 2 + 1] = uv[i * 2 + 1] / h / 2 + 0.5; } const g = geo.clone(); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.rt = new THREE.WebGLRenderTarget(...SIZE, { type: THREE.HalfFloatType, samples: 2 }); this.cam = new THREE.PerspectiveCamera(); this.cam.matrixAutoUpdate = this.cam.matrixWorldAutoUpdate = false; this.cam.layers.set(0); this.cam.layers.enable(1); // 1층: 먼 구획(바닥 반사에는 안 나오는 것). 빗줄기도 여기 있어서 hide로 뺀다
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { tM: { value: this.rt.texture } }, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform sampler2D tM; varying vec2 vUv; void main() { gl_FragColor = vec4(min(texture2D(tM, vUv).rgb, vec3(1.6)) * vec3(0.78, 0.82, 0.86), 1.0); }' }));
    this.mesh.layers.set(CAB_LAYER); if (off) this.mesh.material = plain(tone, this.N); else this.mesh.onBeforeRender = r => this.draw(r);
  }
  draw(r) {
    if (this.scene.overrideMaterial || this.done === this.n || (this.drawn && (this.n + (this.side > 0 ? EVERY >> 1 : this.side < 0 ? 0 : 1)) % EVERY)) return; this.done = this.n; this.drawn++;
    const { C, N, U, R, cam } = this, e = _e.copy(this.eye).sub(C); e.addScaledVector(N, -2 * e.dot(N)).divideScalar(this.wide || WIDE); const d = -e.dot(N); if (d < 0.05) return; // e: 거울 뒤에 비친 눈
    const x = e.dot(R), y = e.dot(U); cam.projectionMatrix.makePerspective(-this.w - x, this.w - x, this.h - y, -this.h - y, d, FAR); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    cam.matrixWorld.makeBasis(R, U, _n.copy(N).negate()).setPosition(e.add(C)).premultiply(this.M); cam.matrix.copy(cam.matrixWorld); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); cam.near = d; cam.far = FAR;
    const hid = []; for (const q of this.city.ds.values()) for (const m of [...SKIP.map(k => q.data?.meshes?.[k]), ...(q.data?.propMeshes || [])]) if (m?.visible) { m.visible = false; hid.push(m); } for (const m of this.hide) if (m.visible) { m.visible = false; hid.push(m); }
    const rt = r.getRenderTarget(), au = r.autoClear, sp = this.sky && _s.copy(this.sky.position); if (this.sky) this.sky.position.setFromMatrixPosition(cam.matrixWorld); r.autoClear = true; r.setRenderTarget(this.rt); r.render(this.scene, cam); r.autoClear = au; r.setRenderTarget(rt); if (sp) this.sky.position.copy(sp); for (const m of hid) m.visible = true;
  }
}
const _e = new THREE.Vector3(), _n = new THREE.Vector3(), _s = new THREE.Vector3();
