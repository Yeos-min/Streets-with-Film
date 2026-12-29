// 우리 집의 현관(2026-12-29, 예오스: 공동현관에서 나올 때 건물에서 나온 것이 아니라 갑자기 도로에 나온 느낌이다. 뒤를 돌아보면 건물이 없고 도로만 있다).
// - 도시의 7층 맨션 하나가 우리 집이다(city/world/homes.js). 그 건물의 현관 유리 자리를 비워 두고(buildings/kit/build.js) 안에 진짜 현관을 세운다: 우편함, 게시판, 관리인실 창, 엘리베이터 문, 활짝 열어 둔 유리문.
// - 방(entrance3.html)에서 나온 사람은 1층에 선 엘리베이터 안(ui/lift.js)에서 이 현관을 보고, 걸어서 유리문을 지나 비 오는 길로 나온다. 뒤돌아보면 불 켜진 현관과 그 건물이 그대로 있다. 다시 들어갈 수도 있다.
// - 그림은 블렌더로 지은 현관을 면마다 뽑은 것이다(ui/lift/h*.webp, 엘리베이터 창으로 보던 것과 같은 것).
// 좌표: 엘리베이터와 같은 mm 자리(X 오른쪽, Y 밖으로, Z 위. 눈이 Y 80)를 쓰고, 건물 앞면을 Y 7400에 맞춘다. 현관의 크기, 물러난 깊이, 밝기, 나오는 빠르기는 Claude가 정했다.
import THREE from '../src/three.js';
import { HOMES, PORCH } from './city/world/homes.js';
import { REFLECT_LAYER } from './fx/floor.js';
const DIR = new URL('./ui/lift/', import.meta.url), FACE = 7400, X0 = 50, EYE = 80, CURB = 0.15, SEE = 130, LIFT = 0.012; // LIFT: 도시의 땅이 바로 밑에 겹쳐 있다. gy가 cm까지만 적혀 있어서 땅이 5mm까지 높을 수 있고, 4mm만 띄웠을 때는 스물다섯 집 가운데 세 집의 현관 바닥이 아스팔트로 보였다(2026-12-29)
const HW = 1.5, HL = -(FACE - 1510) / 1000, DOOR = 0.9, FR = -PORCH + 0.05; // 현관의 반폭, 승강장 벽, 문의 반폭, 유리문 틀이 선 줄(앞면에서 잰 m. 안쪽이 -)
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), smooth = t => t * t * (3 - 2 * t), hyp = Math.hypot;
/** 면: [그림, 왼위, 오른위, 왼아래(mm), 그림에서 쓰는 네모 u0 v0 u1 v1(왼위가 0,0), 앞뒤 다 보이나] */
const P = [
  ['hfl', [-1550, 7500, 0], [1450, 7500, 0], [-1550, 1350, 0]],
  ['hcl', [-1550, 1510, 2450], [1450, 1510, 2450], [-1550, 7600, 2450]],
  ['hl', [-1550, 1510, 2450], [-1550, 6300, 2450], [-1550, 1510, 0]],
  ['hr', [1450, 6300, 2450], [1450, 1510, 2450], [1450, 6300, 0]],
  ['hbk', [1450, 1510, 2450], [-1550, 1510, 2450], [1450, 1510, 0]],
  ['he', [-1550, 6330, 2450], [1450, 6330, 2450], [-1550, 6330, 0], null, 1],
  ['hd0', [-950, 6400, 2100], [-950, 7280, 2100], [-950, 6400, 0], null, 1],
  ['hd1', [850, 7280, 2100], [850, 6400, 2100], [850, 7280, 0], null, 1],
  // 처마 밑의 바닥: 현관 바닥보다 양옆으로 넓다
  ['hfl', [-1850, 7500, 0], [-1550, 7500, 0], [-1850, 6330, 0], [0, 0, 0.1, 0.19]], ['hfl', [1450, 7500, 0], [1750, 7500, 0], [1450, 6330, 0], [0.9, 0, 1, 0.19]],
  // 유리문 틀과 건물 구멍 사이: 갈색 타일 벽
  ['hr', [-1550, 6330, 2560], [-1880, 6330, 2560], [-1550, 6330, 0], [0.02, 0, 0.09, 1]], ['hr', [1780, 6330, 2560], [1450, 6330, 2560], [1780, 6330, 0], [0.02, 0, 0.09, 1]], ['hr', [1450, 6330, 2560], [-1550, 6330, 2560], [1450, 6330, 2450], [0.02, 0.9, 0.65, 0.95]],
];
const loc = ([x, y, z]) => [(x + X0) / 1000, z / 1000, (FACE - y) / 1000];

export class HomeHall {
  /** o = { scene, sim, player, gait, camera, LU } */
  constructor(o) { Object.assign(this, o); this.on = null; this.mode = null; this.v = 9; this.inside = false; this.covers = []; this.mats = {}; this.at = null; this.G0 = 1.3; o.sim.home = this; }
  /** 가까운 집 하나를 세워 둔다 */
  pick(x, y) {
    if (this.at && hyp(x - this.at[0], y - this.at[1]) < 12) return; this.at = [x, y]; let b = null, bd = SEE; for (const h of HOMES.list) { const d = hyp(h.m[0] - x, h.m[1] - y); if (d < bd) { bd = d; b = h; } }
    if (b === this.h) return; this.h = b; if (this.group) this.group.visible = !!b; if (!b) { this.covers = []; return; } this.group ||= this.build(); this.place(b);
  }
  place(h) {
    this.yaw = Math.atan2(-h.n[0], h.n[1]); this.T = h.gy + CURB + LIFT; const g = this.group; g.position.set(h.m[0], this.T, -h.m[1]); g.rotation.y = this.yaw; g.visible = true; g.updateMatrixWorld(true);
    const w = (u, v) => this.world(u, v), a = w(0, HL - 1), b = w(0, 0.55); this.covers = [[a[0], a[1], b[0], b[1], 1.95, this.T + 2.62]]; this.onCover?.();
  }
  /** 집의 자리(u 오른쪽, v 밖으로. 앞면 한가운데가 0) ↔ 세계 */
  world(u, v) { const h = this.h, n = h.n; return [h.m[0] + n[1] * u + n[0] * v, h.m[1] - n[0] * u + n[1] * v]; }
  local(x, y) { const h = this.h, a = x - h.m[0], b = y - h.m[1], n = h.n; return [a * n[1] - b * n[0], a * n[0] + b * n[1]]; }
  build() {
    const G = new THREE.Group(), L = new THREE.TextureLoader(), by = new Map(); G.name = '우리 집 현관'; G.rotation.order = 'YXZ';
    for (const [k, A, B, D, uv, two] of P) { const m = two ? k + '2' : k; if (!by.has(m)) by.set(m, { k, two, p: [], u: [], i: [] }); const q = by.get(m), n = q.p.length / 3, C = B.map((v, i) => v + D[i] - A[i]), [u0, v0, u1, v1] = uv || [0, 0, 1, 1]; for (const s of [A, B, C, D]) q.p.push(...loc(s)); q.u.push(u0, 1 - v0, u1, 1 - v0, u1, 1 - v1, u0, 1 - v1); q.i.push(n, n + 3, n + 2, n, n + 2, n + 1); }
    for (const [m, q] of by) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(q.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(q.u, 2)); g.setIndex(q.i); g.computeVertexNormals();
      const t = L.load(new URL(q.k + '.webp', DIR).href); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      const M = (this.mats[m] = new THREE.MeshBasicMaterial({ map: t, fog: false, side: q.two ? THREE.DoubleSide : THREE.FrontSide, transparent: !!q.two, depthWrite: !q.two, alphaTest: q.two ? 0.02 : 0 })), o = new THREE.Mesh(g, M); o.layers.enable(REFLECT_LAYER); o.renderOrder = q.two ? 3 : 0; o.matrixAutoUpdate = true; G.add(o);
    }
    this.scene.add(G); return G;
  }
  // ── 걷기(sim.js가 부른다) ──
  /** 현관 안의 바닥. 밖이면 null */
  floor(x, y) { if (!this.h) return null; const [u, v] = this.local(x, y); return v < 0 && v > HL - 1.6 && Math.abs(u) < 1.8 ? this.T : null; }
  /** 현관 안에서는 도시의 벽 대신 현관의 벽이 막는다 */
  collide(x, y, r) {
    if (!this.h) return null; if (this.mode) return [x, y]; let [u, v] = this.local(x, y); if (v > r + 0.06 || v < HL - 0.2 || Math.abs(u) > 1.9) return null;
    if (v > -PORCH - r && Math.abs(u) > DOOR + 0.15 && v > r * 0.5) return null; // 문 옆의 벽 앞: 도시의 벽이 막는다
    const lim = v > -PORCH - r && v < 0.02 ? DOOR - 0.05 - r : HW - 0.03 - r, u1 = clamp(u, -lim, lim), v1 = Math.max(v, HL + r + 0.05); return this.world(u1, v1);
  }
  // ── 나오기(ui/lift.js가 부른다) ──
  /** 1층에 선 엘리베이터 안에 선다. fov: 엘리베이터의 시야각(세로, 도) */
  enter(fov) { const p = this.player, a = this.world(-EYE * 0, -(FACE - EYE) / 1000); p.x = a[0]; p.y = a[1]; p.yaw = this.yaw; p.pitch = 0; this.sim.groundY = this.T; this.gait.reset(p.x, p.y); this.fov = fov; this.mode = 'car'; this.v = -(FACE - EYE) / 1000; return this; }
  go() { this.mode = 'walk'; }
  /** 엘리베이터의 눈에서 걸어 나온 거리(mm) */
  get gone() { return (this.v + (FACE - EYE) / 1000) * 1000; }
  /** 스스로 걸어 나오는 동안의 걷는 입력. 아니면 null */
  input() { if (!this.mode) return null; if (this.mode === 'walk' && this.v > 1.1) { this.mode = null; try { localStorage.setItem('dusk.been', '1'); } catch (e) { /* 저장소 없음 */ } /* 문으로 나가 거리까지 왔다: 방이 다음부터 「돌아오셨네요」로 맞는다(entrance3/home.js) */ this.onOut?.(); this.onDone?.(); return null; } return { f: this.mode === 'walk' ? 1 : 0, s: 0, run: false, yaw: this.yaw }; }
  /** 매 프레임(움직인 뒤) */
  frame() {
    const p = this.player; this.pick(p.x, p.y); if (!this.h) { this.inside = false; return; } const [u, v] = this.local(p.x, p.y); this.v = v; this.inside = v < 0.35 && v > HL - 2 && Math.abs(u) < 1.9; this.deep = this.inside ? clamp(-v / 4) : 0;
    const g = this.G0 * (0.05 + 0.95 * this.LU.uDayK.value); for (const k in this.mats) this.mats[k].color.setScalar(g);
  }
  /** 걸어 나오는 동안 시야각과 눈높이를 엘리베이터의 것에서 거리의 것으로 */
  view(cam) { if (!this.mode) return; if (this.rig) { const [a, b, up] = this.rig(); cam.rotation.set(b, this.yaw - a, 0, 'YXZ'); cam.position.y += up; } const k = smooth(clamp((this.v + 5.9) / 4.2)); cam.fov = this.fov + (cam.fov - this.fov) * k; cam.position.y -= 0.08 * (1 - k); cam.updateProjectionMatrix(); }
}
