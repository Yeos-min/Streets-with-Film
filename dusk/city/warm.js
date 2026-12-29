// 그래픽카드에 미리 올리기(2026-12-26, 웹 워커 설계 5의 5 「올리기를 나눈다」). three.js는 메시와 그림을 처음 그리는 순간에 올린다.
// 그래서 구획이 들어올 때(간판 그림 한 장에 25~40ms)와 처음 뒤돌아볼 때 멈칫했다. 장면에 넣기 전에 하나씩, 한 걸음에 하나만 올린다.
// 간판 그림(캔버스)은 다 그린 뒤 60ms를 기다렸다 올린다: 그린 직후에 올리면 브라우저가 캔버스를 마저 그리는 동안 화면 쪽이 17~34ms 멈추고, 기다렸다 올리면 0.2ms다(잰 값).
// 메시는 1×1 그림판에 빈 그리기(세모 0개)를 한 번 해서 올린다. 재질이 다르니 이 도시의 셰이더는 건드리지 않는다.
import THREE from '../../src/three.js';
const REST = 60, MINV = 300; // 점이 이보다 적은 메시는 그냥 둔다
export class Warm {
  constructor(renderer) { this.r = renderer; this.rt = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }); this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(); this.mat = new THREE.MeshBasicMaterial({ depthTest: false, depthWrite: false }); this.m = new THREE.Mesh(new THREE.BufferGeometry(), this.mat); this.m.frustumCulled = false; this.scene.add(this.m); this.tex = new WeakSet(); }
  geometry(g) { const r = this.r, old = r.getRenderTarget(), { start, count } = g.drawRange; this.m.geometry = g; g.setDrawRange(0, 0); r.setRenderTarget(this.rt); r.render(this.scene, this.cam); r.setRenderTarget(old); g.setDrawRange(start, count); }
  /** 메시들의 그림과 자료를 하나씩 올리는 걸음들. rush(): 지금은 기다리지 않는가(처음 화면, 캡처). 'wait'를 내면 그 프레임은 그만한다(city.js frame) */
  *steps(objs, rush = () => false) {
    const L = [], T = [], t0 = performance.now(); for (const o of objs) o?.traverse(m => { if (m.isMesh) L.push(m); });
    for (const m of L) { for (const q of Array.isArray(m.material) ? m.material : [m.material]) { const t = q?.map; if (t?.isCanvasTexture && !this.tex.has(t)) { this.tex.add(t); T.push(t); } } if (m.isInstancedMesh || m.geometry.isInstancedBufferGeometry || (m.geometry.attributes.position?.count || 0) < MINV) continue; this.geometry(m.geometry); yield 'up'; }
    if (T.length) while (!rush() && performance.now() - t0 < REST) yield 'wait'; for (const t of T) { this.r.initTexture(t); yield 'up(그림)'; }
  }
}
