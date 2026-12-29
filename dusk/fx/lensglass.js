// 「렌즈에 맺힌 빗방울」 새로 만든 것(2026-12-17). 예전 것(lensdrops.js)은 방울이 예쁘게 맺히지 않아 예오스가 뺐다.
// 차 앞유리(cabglass.js)와 같은 방울이다: 카메라 바로 앞에 작은 유리 한 장을 두고, 맺히고 커지고 흘러내린다. 물막은 없다. 우산을 쓰거나 비가 그치면 천천히 마른다.
// 아직 기본은 꺼짐이다(주소 ?lensdrops=1). 켤지는 예오스가 정한다. 유리 크기, 방울 양, 마르는 빠르기는 Claude가 정했다.
import * as THREE from 'three';
import { CabGlassPass } from './cabglass.js';
const H = 0.62, W = 1.5; // 유리의 높이와 폭(m). 클수록 방울이 작아 보인다
export class LensGlassPass extends CabGlassPass {
  constructor({ camera, quality }) { super({ camera, front: new THREE.PlaneGeometry(W, H, 16, 8), frontU: new THREE.Vector3(1, 0, 0), quality, wipe: null }); this.front.rainK = () => 0.3; this.hide = false; }
  /** main.js가 매 프레임 부른다. rain 비 세기, open 우산을 폈나 */
  step(dt, { rain, open }) {
    const inCab = document.body.classList.contains('in-cab'), w = open || inCab ? 0 : rain, D = this.front.drops; this.rain = w; this.v = 0; if (w < 0.05) { this.front.full = false; for (const o of D) { o.r *= Math.exp(-dt * 0.25); if (o.r < 0.0011) o.gone = 1; } }
    this.wet = w > 0.05 ? 6 : Math.max(0, (this.wet || 0) - dt); this.enabled = !this.hide && !inCab && (this.wet > 0 || D.length > 0); const d = H / 2 / Math.tan((this.camera.fov * Math.PI) / 360);
    this.group.matrix.copy(this.camera.matrixWorld).multiply(_m.makeTranslation(0, 0, -d)); this.group.matrixWorldNeedsUpdate = true;
  }
}
const _m = new THREE.Matrix4();
