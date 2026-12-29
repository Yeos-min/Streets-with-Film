// 새 도시의 전봇대·가로등(2026-12-23, claude.ai의 Claude). lab/poles90/lod.js를 구획이 생기고 없어질 때 넣고 빼게 고친 것. 근거: 조사/2026-12-23_전봇대_90-00년대.md, 가로등_90-00년대.md
// 종류마다 세 단계 모양을 만들어 두고, 화면에서 1m가 몇 화소로 보이나(45·15)로 골라 인스턴스로 그린다. 망원 렌즈로 당기면 먼 것도 자세한 모양이 된다.
// 화면에서 5화소가 안 되는 것(먼 자전거·화분·풀)은 그리지 않고, 등 뒤의 것은 본 화면과 반사에서 뺀다(2026-12-26, 성능 점검 3-5).
import THREE from '../../src/three.js';
import { Kit, KitLod, kitMaterial, loadAtlas, loadGrain, GRAIN, CITY_L } from './kit90.js';
import { pole90, ATT } from './pole90.js';
import { poleFluor, curvedLamp, fluorPole, GLOW } from './lamp90.js';
import { FRONT, NOCAST, PLANT_GRID } from './front90.js'; import { GEAR, GEAR_NOCAST, GEAR_SEEN } from './gear90.js'; import { AIR, AIR_NOCAST, AIR_SEEN } from './air90.js';
import { Wedge } from '../fx/wedge.js';
import { castMesh, castReach, CAST_STEP, SHADOW_NEAR_LAYER, SHADOW_FAR_LAYER } from '../fx/shadow.js';
export const KINDS = {
  p0: k => pole90(k, { tiger: true, riser: true, closure: true, post: 'a' }), p1: k => pole90(k, { tone: 1, post: 'b' }), p2: k => pole90(k, { tone: 2, tiger: true, closure: true, post: 'c' }),
  w0: k => pole90(k, { tone: 1, wrap: 0, tiger: true, post: 'a' }), w1: k => pole90(k, { wrap: 1, closure: true, post: 'c' }), w2: k => pole90(k, { tone: 2, wrap: 2, post: 'a' }), w3: k => pole90(k, { wrap: 3, sleeve: 3, tiger: true, post: 'c' }),
  s0: k => pole90(k, { tone: 2, sleeve: 0, post: 'b' }), s1: k => pole90(k, { sleeve: 1, tiger: true, post: 'a' }), s2: k => pole90(k, { tone: 1, sleeve: 2, closure: true, post: 'b' }),
  t0: k => pole90(k, { trans: 30, wrap: 0, tiger: true, riser: true, closure: true, post: 'a' }), t1: k => pole90(k, { tone: 2, trans: 50, fins: false, sleeve: 1, post: 'b' }), t2: k => pole90(k, { tone: 1, trans: 30, riser: true, post: 'c' }), t3: k => pole90(k, { trans: 50, tiger: true, closure: true, post: 'b' }),
  bohan: k => poleFluor(k), bohanPost: k => fluorPole(k), lampA: k => curvedLamp(k, { h: 8.2, reach: 2.1, glow: GLOW.sodium }), lampB: k => curvedLamp(k, { h: 6.3, reach: 1.5, glow: GLOW.mercury }),
};
/** 도시가 쓰는 값: 세기 배율 k(예전 살구빛 등과 바닥 밝기가 비슷하게. 나트륨등은 색이 짙어 그대로 두면 어둡다), 빛깔(바닥에 굽는 색·렌즈 플레어)과 등이 기둥에서 나온 거리 */
export const LIGHT = { lampA: { k: 3.2 /* 2026-12-28: 1.7에서. 간선은 2차로의 1.4배쯤 밝아야 하는데(1.0·0.7cd/㎡) 반이었다 */, col: '#ff9a35', reach: 2.46, h: 8.1 }, lampB: { k: 1.2, col: '#cdeedd', reach: 1.86, h: 6.2 }, bohan: { k: 0.5, col: '#e2f5ea', reach: 0.6, h: 4.9 }, bohanPost: { k: 0.5, col: '#e2f5ea', reach: 0.5, h: 4.7 } };
/** 전봇대에서 선이 붙는 자리 [길 쪽으로, 높이, 30m 처짐]: 고압 셋, 저압 넷(세로로), 통신 둘 */
export const WIRES = [...ATT.hv.map(([x, y]) => [x, y, 0.45]), ...ATT.lv.map(([x, y]) => [x + 0.035, y, 0.5]), [ATT.com[0][0], ATT.com[0][1] - 0.05, 0.55], [ATT.com[1][0], ATT.com[1][1] - 0.05, 0.65]];
/** 접속함이 달린 종류 → 안 달린 종류 */
export const NOBOX = { p0: 'p1', p2: 'p1', w1: 'w2', s2: 's0', t0: 't1', t3: 't2' };
/** 전봇대 종류 고르기. r 난수 셋, trans 변압기, ad 광고가 붙을 확률 */
export function pickPole(trans, ad, r) { const a = r[0] < ad; if (trans) return a ? ['t0', 't1'][Math.floor(r[1] * 2)] : ['t2', 't3'][Math.floor(r[1] * 2)]; return a ? ['w0', 'w1', 'w2', 'w3', 's0', 's1', 's2'][Math.floor(r[1] * 7)] : ['p0', 'p1', 'p2'][Math.floor(r[1] * 3)]; }
export const PX = [45, 15], MINPX = 5;
const V = new THREE.Vector3(), M = new THREE.Matrix4(), E = new THREE.Euler(0, 0, 0, 'YXZ');
export class LodSet {
  /** cast: 그림자를 드리우나. kinds: 만들 종류. tint: 인스턴스마다 색을 받는다. nocast: 그림자를 안 드리우는 종류 */
  constructor(atlas, cast = false, { kinds = KINDS, tint = 0, nocast = null, seen = {} } = {}) {
    this.gAt = new THREE.Vector3(1e9, 0, 0); this.gK = 1; this.tint = tint; this.nocast = nocast; this.front = null; // front: 집 앞 물건(front90.js). 같은 목록으로 받아 종류로 나눈다
    this.near = kitMaterial(atlas, { tint }); this.far = kitMaterial(atlas, { far: true, tint }); this.far.U.uL = this.near.U.uL; this.group = new THREE.Group(); this.group.name = 'p90'; this.at = new THREE.Vector3(1e9, 0, 0); this.k = 0; this.W = new Wedge(); this.small = kinds !== KINDS; /* 집 앞 물건: 작아서 먼 그림자 그림에도 둘레 것만 */ this.cast = cast; this.sAt = new THREE.Vector3(1e9, 0, 0); this.sK = 0; this.sets = new Map(); this.dirty = false; this.tris = 0; this.n = [0, 0, 0]; this.kind = new Map();
    for (const n in kinds) this.kind.set(n, { list: [], cap: 0, m: null, r: 0, g: [0, 1, 2].map(l => { const k = l ? new KitLod(l) : new Kit(); kinds[n](k); const g = k.geometry(); g.computeBoundingSphere(); return g; }) }); for (const [n, K] of this.kind) { K.r = K.g[0].boundingSphere.radius; K.see = seen[n] || K.r; /* 화소를 따질 때의 크기: 가는 관은 길어도 가까이서만 보인다 */ }
  }
  /** 구획 하나의 것들: [{ n 종류, x, y, z 땅 높이, ry }] (x, y는 도시 좌표) */
  put(key, list) { if (this.front) { this.front.put(key, list.filter(q => this.front.kind.has(q.n))); list = list.filter(q => this.kind.has(q.n)); } this.sets.set(key, list.map(q => ({ n: q.n, x: q.x, z: -q.y, l: -1, c: q.c, r: Math.max(...(q.s || [1])), v: q.v || Math.max(...(q.s || [1])), M: M.makeRotationFromEuler(E.set(q.rx || 0, q.ry, 0)).scale(V.set(...(q.s || [1, 1, 1]))).setPosition(q.x, q.z, -q.y).clone() }))); this.dirty = true; }
  drop(key) { this.front?.drop(key); if (this.sets.delete(key)) this.dirty = true; }
  /** 그릴 후보를 모은다. 작은 것(집 앞 물건·벽의 설비)은 보일 만한 거리에 30m를 더한 데까지만: 구획이 늘어도 걸을 때 훑는 수가 늘지 않는다(2026-12-28) */
  gather(p, k) { this.gAt.copy(p); this.gK = k; for (const K of this.kind.values()) K.list.length = 0; for (const s of this.sets.values()) for (const q of s) { const K = this.kind.get(q.n); if (!this.small || Math.hypot(q.x - p.x, q.z - p.z) < Math.max(75, (2 * K.see * q.v * k) / MINPX) + 30) K.list.push(q); }
    for (const [n, K] of this.kind) { if (K.list.length <= K.cap) continue; K.cap = Math.ceil(K.list.length * 1.5) + 16; if (K.m) for (const m of K.m) { this.group.remove(m); m.dispose(); } K.m = K.g.map((g, l) => { const m = new THREE.InstancedMesh(g, l === 2 ? this.far.m : this.near.m, K.cap); m.count = 0; m.name = n + l; m.frustumCulled = false; m.n = m.nv = 0; m.onBeforeRender = (r, sc, c) => { m.count = this.W.ok(c) ? m.nv : m.n; }; if (this.tint) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(K.cap * 3).fill(1), 3); this.group.add(m); return m; }); if (!this.cast || this.nocast?.has(n)) continue; if (K.s) for (const m of K.s) { this.group.remove(m); m.dispose(); } K.s = [SHADOW_NEAR_LAYER, SHADOW_FAR_LAYER].map((y, i) => { const m = castMesh(K.g[1 + i], K.cap, y); m.name = n + '그림자' + i; this.group.add(m); return m; }); } this.dirty = false; this.at.x = this.sAt.x = 1e9; }
  /** 그림자용 벌을 담는다: 가까운 그림에는 그림자가 닿는 둘레 것만, 먼 그림에는 다(집 앞 물건은 75m까지) */
  shade(p, k) { if (!this.cast || (this.sAt.distanceTo(p) < CAST_STEP && Math.abs(k / this.sK - 1) < 0.25)) return; this.sAt.copy(p); this.sK = k; const far = this.small ? Math.max(75, (75 * k) / 900) : 1e9;
    for (const K of this.kind.values()) { if (!K.s) continue; const c = [0, 0]; for (const q of K.list) { const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < castReach(2 * K.r * q.r)) K.s[0].setMatrixAt(c[0]++, q.M); if (d < far) K.s[1].setMatrixAt(c[1]++, q.M); } K.s.forEach((m, i) => { m.count = c[i]; m.visible = c[i] > 0; m.instanceMatrix.needsUpdate = true; }); } }
  /** 카메라가 1.5m 넘게 움직였거나 화각이 바뀌거나 고개를 돌리면 단계와 보이는 쪽을 다시 나눈다. h: 화면 세로 화소 */
  update(cam, h) { this.front?.update(cam, h); const p = V.setFromMatrixPosition(cam.matrixWorld).clone(), k = h / 2 / Math.tan(cam.fov * Math.PI / 360); if (this.dirty || (this.small && (this.gAt.distanceTo(p) > 25 || k / this.gK > 1.15))) this.gather(p, k); this.shade(p, k); if (this.at.distanceTo(p) < 1.5 && Math.abs(k / this.k - 1) < 0.03 && this.W.ok(cam)) return; this.at.copy(p); this.k = k; this.W.set(cam); this.tris = 0; this.n = [0, 0, 0];
    for (const K of this.kind.values()) { if (!K.m) continue; const c = [0, 0, 0], back = [], put = q => { if (this.tint && q.c) K.m[q.l].instanceColor.array.set(q.c, c[q.l] * 3); K.m[q.l].setMatrixAt(c[q.l]++, q.M); };
      for (const q of K.list) { const v = k / Math.max(1, Math.hypot(q.x - p.x, q.z - p.z)), e = i => PX[i] * (q.l <= i && q.l >= 0 ? 0.94 : 1.06); if (v * 2 * K.see * q.v < MINPX) { q.l = -1; continue; } q.l = v > e(0) ? 0 : v > e(1) ? 1 : 2; if (this.W.has(q.x, q.z, K.r * q.r)) put(q); else back.push(q); }
      K.m.forEach((m, l) => { m.nv = c[l]; }); for (const q of back) put(q);
      K.m.forEach((m, l) => { m.n = m.count = c[l]; m.visible = c[l] > 0; if (c[l]) { m.instanceMatrix.needsUpdate = true; if (this.tint) m.instanceColor.needsUpdate = true; } this.n[l] += c[l]; this.tris += c[l] * m.geometry.index.count / 3; }); } }
  /** 낮밤: s = daynight.js의 지금 값, LU = citymats.js */
  day(s, LU) { this.near.U.uL.value = s.lampOn; if (this.front) this.front.near.U.uL.value = s.lampOn; CITY_L.uWallL.value = LU.uWallL.value; CITY_L.tLightW.value = LU.tLightW.value; CITY_L.uLightRectW.value.copy(LU.uLightRectW.value); const k = s.hemiI / Math.PI, d = s.dirI / Math.PI; GRAIN.uSkyA.value.copy(LU.uSkyZ.value).lerp(LU.uSkyM.value, 0.4); GRAIN.uSkyB.value.copy(LU.uSkyH.value); GRAIN.uGnd.value.copy(s.hemiG).multiplyScalar(k * 0.5); GRAIN.uSunC.value.copy(s.dirC).multiplyScalar(d); GRAIN.uSunD.value.copy(s.dir).normalize(); }
}
/** cast: 그림자를 드리우나 */
export async function loadPoles(base, cast) { const u = f => new URL('./models/p90/' + f, base).href; const [a, f] = await Promise.all([loadAtlas(u('atlas.webp')), loadAtlas(u('plants.webp')).catch(() => null), loadGrain(u('grain.webp'))]), S = new LodSet(a, cast); if (f) { S.front = new LodSet(f, cast, { kinds: { ...FRONT, ...GEAR, ...AIR }, tint: PLANT_GRID, nocast: new Set([...NOCAST, ...GEAR_NOCAST, ...AIR_NOCAST]), seen: { ...GEAR_SEEN, ...AIR_SEEN } }); S.group.add(S.front.group); } return S; }
