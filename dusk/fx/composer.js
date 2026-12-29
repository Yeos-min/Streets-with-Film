// 후처리 엮기(2026-12-24, 성능 점검 3-2): 모서리를 다듬는 MSAA 그림판은 모양(메시)을 그리는 단계에만 쓴다.
// 전에는 EffectComposer의 두 장이 다 MSAA 4배라, 화면을 덮는 네모 한 장을 그릴 뿐인 단계까지 단계마다 4배로 칠하고 풀어 냈다(4K에서 한 프레임의 3분의 1).
//   장면은 ms에 그린다. 다음 단계가 읽을 때 한 번 풀리고(색과 깊이), 그 뒤는 MSAA 없는 두 장(renderTarget1·2)을 오간다.
//   모양을 그리는 뒤 단계(내 우산, 굴절 빗방울, 차 유리)는 pass.ms = true: ms에 그려서 우산살과 물방울의 가장자리가 전과 같다. 그때 ms의 장면은 이미 쓰고 난 것이라 덮어써도 된다.
//   그런 단계가 둘 이어지면(비 오는 날 차 안: 빗방울 → 차 유리) 둘째는 ms를 읽는 중이라 ms2에 그린다. ms2는 그때만 만들고, 안 쓰면 치운다.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';

const target = samples => { const t = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples }); t.depthTexture = new THREE.DepthTexture(4, 4); return t; }; // 깊이 그림: 조리개·안개 하늘·빗방울·우산이 거리를 읽는다
export class SceneComposer extends EffectComposer {
  constructor(renderer, samples = 0) {
    super(renderer, target(0));
    this.renderTarget2.depthTexture?.dispose(); this.renderTarget2.depthTexture = new THREE.DepthTexture(4, 4); // 복사본은 거리 그림을 같이 쓴다. 읽으면서 쓰게 되어 화면이 깨지므로 따로 준다
    this.samples = samples; this.ms = samples ? target(samples) : null; this.ms2 = null; this.idle = 0;
  }
  setSize(w, h) { super.setSize(w, h); for (const t of [this.ms, this.ms2]) t?.setSize(this.renderTarget1.width, this.renderTarget1.height); }
  /** 장면을 그릴 그림판 */
  first() { return this.ms || this.renderTarget2; }
  /** read를 읽는 단계가 그릴 그림판 */
  next(pass, read) {
    if (!pass.ms || !this.ms) return read === this.renderTarget1 ? this.renderTarget2 : this.renderTarget1;
    if (read !== this.ms) return this.ms;
    if (!this.ms2) { this.ms2 = target(this.samples); this.ms2.setSize(this.ms.width, this.ms.height); }
    this.idle = 0; return this.ms2;
  }
  render(dt = 0) {
    const r = this.renderer, was = r.getRenderTarget(); let read = this.first();
    for (let i = 0; i < this.passes.length; i++) {
      const p = this.passes[i]; if (!p.enabled) continue;
      const write = this.next(p, read); p.renderToScreen = this.renderToScreen && this.isLastEnabledPass(i); p.render(r, write, read, dt, false); if (p.needsSwap) read = write;
    }
    r.setRenderTarget(was); if (this.ms2 && ++this.idle > 120) { this.ms2.dispose(); this.ms2.depthTexture.dispose(); this.ms2 = null; }
  }
  dispose() { super.dispose(); this.ms?.dispose(); this.ms2?.dispose(); }
}
