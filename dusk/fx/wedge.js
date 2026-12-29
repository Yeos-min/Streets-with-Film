// 보는 쪽에 있는 인스턴스만 그리기(2026-12-26, 성능 점검 3-3·3-5: 인스턴스 묶음은 통째로 그려서 등 뒤의 차·자전거까지 그렸다).
// 묶음을 [보이는 쪽 … | 나머지 …] 차례로 담아 두고, 그릴 때(onBeforeRender) 카메라가 그 부채꼴 안을 보면 앞쪽 몫만 그린다.
// 부채꼴은 여유(margin)를 두고 잡으므로 고개를 조금 돌리는 동안은 다시 담지 않는다. 그림자 카메라(직교)나 부채꼴 밖을 보는 카메라에는 다 그린다.
const TAU = Math.PI * 2, wrap = a => a - TAU * Math.round(a / TAU);
/** 카메라가 보는 방위 [가운데, 반각]. 하늘이나 발밑이 화면에 들면 [_, π] */
function span(cam) {
  const P = cam.projectionMatrix.elements, M = cam.matrixWorld.elements, x0 = (-1 + P[8]) / P[0], x1 = (1 + P[8]) / P[0], y0 = (-1 + P[9]) / P[5], y1 = (1 + P[9]) / P[5], fx = -M[8], fz = -M[10], a = Math.atan2(fx, fz), fl = Math.hypot(fx, fz); if (fl < 0.2) return [a, Math.PI]; let h = 0;
  for (const y of [y0, 0, y1]) for (const x of [x0, x1]) { const dx = M[0] * x + M[4] * y - M[8], dz = M[2] * x + M[6] * y - M[10]; if (dx * fx + dz * fz < 0.12 * fl) return [a, Math.PI]; h = Math.max(h, Math.abs(wrap(Math.atan2(dx, dz) - a))); }
  return [a, h];
}
export class Wedge {
  constructor(margin = 0.3) { this.m = margin; this.a = 0; this.h = Math.PI; this.x = this.z = 1e9; }
  /** 지금 카메라로 부채꼴을 잡는다 */
  set(cam) { const [a, h] = span(cam); this.a = a; this.h = h >= Math.PI ? Math.PI : Math.min(Math.PI, h + this.m); this.x = cam.matrixWorld.elements[12]; this.z = cam.matrixWorld.elements[14]; return this; }
  /** 이 카메라로 그릴 때 앞쪽 몫만 그려도 되나 */
  ok(cam) { if (!cam.isPerspectiveCamera) return false; const e = cam.matrixWorld.elements; if (Math.hypot(e[12] - this.x, e[14] - this.z) > 10) return false; if (this.h >= Math.PI) return true; const [a, h] = span(cam); return h < Math.PI && Math.abs(wrap(a - this.a)) + h <= this.h; }
  /** 크기 r인 것이 부채꼴에 드나(세계 좌표 x, z). 카메라가 10m까지 옮겨 갈 수 있으므로 가까운 것은 다 든다 */
  has(x, z, r = 3) { if (this.h >= Math.PI) return true; const dx = x - this.x, dz = z - this.z, d = Math.hypot(dx, dz); return d < r + 14 || Math.abs(wrap(Math.atan2(dx, dz) - this.a)) <= this.h + Math.asin(Math.min(1, (r + 10) / d)); }
}
