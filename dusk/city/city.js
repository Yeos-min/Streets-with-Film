// 끝없는 도시(4단계, 2026-12-11. 예오스: 사방으로 이어지는 동네, 기존 무한 맵을 이것으로 바꾼다).
// 걷는 사람 둘레의 구획(citygen.js, 한 변 200m)을 여러 프레임에 나눠 만들고, 멀어지면 지운다. 구획 하나는 district.js의 netSteps가 만든다.
// - 가까운 구획(180m 안)은 다 만든 것(full), 그 바깥 330m까지는 길과 건물 덩어리만(far). 안개가 320m에서 다 가리므로 그 밖은 없다.
// - 간판 그림은 작게(512) 만들어 두고, 내가 50m 안에 들어간 구획만 크게(2048) 다시 그린다. 멀어지면 큰 그림은 버린다.
// - 젖은 바닥에 비치는 것은 110m 안 구획의 것만 그린다(반사 그림에 쓰는 삼각형을 줄인다). 옥상 설비는 원래 안 비친다.
// - 바닥에 굽는 불빛은 3×3 구획이 한 장에 돌아가며 담긴다(무한 거리의 LightRing을 두 방향으로 넓힌 것).
// - 「먼 도시」(2026-12-11, 예오스 B안) 330~700m는 아주 먼 구획(far2, farcity.js): 땅과 건물 상자뿐인 메시 하나. 길 끝이 막히지 않고 안개 속으로 이어진다.
// - 「일꾼」(2026-12-26, 웹 워커): 계산은 city/worker.js가 다른 줄에서 하고, 화면 쪽은 온 자료에서 메시와 간판 그림만 만든다(finish.js). 한 번에 둘씩 맡긴다. 일꾼을 못 띄우면(또는 ?worker=0, 화면 없는 시험) 예전처럼 한 줄에서 조금씩.
// 거리 값과 크기는 Claude가 정했다(예오스가 정한 값 아님).
import * as THREE from 'three';
import { TallView } from './tallview.js';
import { makeCity, CITY } from './citygen.js';
import { netSteps } from './district.js'; import { finishSteps } from './finish.js'; import { districtOpt, CELL } from './builder.js'; import { RoadViews } from './pool.js'; import { mainV } from './mainv.js';
import { nowOpen } from '../life.js'; import { lightPoints } from '../fx/floor.js'; import { bakeSteps, SIDE_TEX, GND_TEX } from '../fx/acclight.js';
import { CURB_H } from '../roads/roadnet.js';
import { rawFarFar, farFarMeshes, farMaterial, farStub } from './farcity.js'; import { tileSet } from '../fx/lighttile.js';
import { meshOf } from './terrain.js';
import { BlockLod } from './blocklod.js'; import { Warm } from './warm.js'; import { SMALL_ON } from '../fx/smalltex.js';

const FAR_IN = 330, FAR_OUT = 352, FAR2_IN = 700, FAR2_OUT = 730, RING = 4, HI_IN = 50, HI_OUT = 85, REFL_IN = 110, REFL_OUT = 126, TEX = SMALL_ON ? 1 / 2 : 1 / 3 /* 바닥에 굽는 불빛의 한 칸(m) */, FIRST = 110, HANDS = 2; // FIRST: 처음에 다 만들고 시작하는 거리(m), HANDS: 일꾼에게 한 번에 맡기는 구획의 수
const mod = (n, d) => ((n % d) + d) % d;
export { mainV };
/** 점 (x, y)에서 R 안에 걸치는 구획들 [[i, j]…] */
export const nearCells = (x, y, R = FIRST) => { const S = CITY.S, o = []; for (let i = Math.floor((x - R) / S); i <= Math.floor((x + R) / S); i++) for (let j = Math.floor((y - R) / S); j <= Math.floor((y + R) / S); j++) if (Math.hypot(Math.max(i * S - x, 0, x - (i + 1) * S), Math.max(j * S - y, 0, y - (j + 1) * S)) < R) o.push([i, j]); return o; };

export class CityWorld {
  /** opt = { scene, renderer, seed, mats: { V, decal, far, sig }, hasFont, treeAtlas, props, signLow, signHigh, fullIn(다 만드는 거리, 기본 180), mainLayer(반사에 안 나오는 층), adopt(meshes, propMeshes): 층·그림자 설정, pool: 일꾼(pool.js) } */
  constructor(opt) {
    Object.assign(this, opt); this.fullIn ??= 180; this.fullOut = this.fullIn + 16;
    this.gen = opt.gen || makeCity(opt.seed); /* gen: 새 도시(city/world/worldgen.js) */ this.ds = new Map(); this.jobs = []; this.job = null; this.onChange = null; this.floor = null;
    this.lights = []; this.lamps = []; this.segs = []; this.colliders = []; this.parked = []; /* 「세워 둔 차」 내 둘레 150m 구획의 것 */ this.nearAt = [1e9, 1e9]; this.rev = 0;
    const n = (this.n = Math.round(CITY.S / TEX)), N = n * 3;
    this.half = new Uint16Array(N * N * 4); const one = THREE.DataUtils.toHalfFloat(1); for (let i = 3; i < this.half.length; i += 4) this.half[i] = one;
    this.tex = new THREE.DataTexture(this.half, N, N, THREE.RGBAFormat, THREE.HalfFloatType);
    this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter; this.tex.wrapS = this.tex.wrapT = THREE.RepeatWrapping; this.tex.needsUpdate = true;
    this.rect = new THREE.Vector4(0, 0, 1 / (3 * CITY.S), 1 / (3 * CITY.S)); this.texReady = false;
    this.m = Math.round(CITY.S / SIDE_TEX); this.halfS = new Uint16Array((this.m * 3) ** 2 * 4); this.texS = new THREE.DataTexture(this.halfS, this.m * 3, this.m * 3, THREE.RGBAFormat, THREE.HalfFloatType); this.texS.minFilter = this.texS.magFilter = THREE.LinearFilter; this.texS.wrapS = this.texS.wrapT = THREE.RepeatWrapping; this.texS.needsUpdate = true; // 세운 면이 받는 빛(fx/acclight.js accSide)
    this.g9 = Math.round(CITY.S / GND_TEX); this.halfG = new Uint16Array((this.g9 * 3) ** 2); this.texG = new THREE.DataTexture(this.halfG, this.g9 * 3, this.g9 * 3, THREE.RedFormat, THREE.HalfFloatType); this.texG.minFilter = this.texG.magFilter = THREE.LinearFilter; this.texG.wrapS = this.texG.wrapT = THREE.RepeatWrapping; this.texG.needsUpdate = true; // 땅의 높이(2026-12-29): 밑동 높이가 안 실린 것(옹벽·난간·계단·울타리)이 등을 얼마나 높이서 받는지 재는 데 쓴다. 전에는 바다에서 잰 높이로 셈해서, 해발 10m가 넘는 동네에서는 가로등 바로 옆의 옹벽도 밤에 새까맸다
    this.tall = this.gen.towers ? new TallView({ scene: this.scene, gen: this.gen, mats: this.mats, ask: this.pool ? (x, y) => this.pool.ask({ kind: 'tall', x, y }).then(r => this.tall.show(r), () => {}) : null }) : null; // 송전 철탑·전망대(city/tallview.js)
    this.flying = new Map(); this.baking = new Set(); this.bad = new Set(); this.eye = [0, 0]; // 일꾼에게 맡긴 구획, 두 번 못 만든 구획
    if (this.pool) { this.roads = new RoadViews(this.pool, (i, j) => this.ds.get(this.key(i, j))?.data.net || null); this.gen.remote = this.roads; this.pool.onDead = () => { this.pool = null; this.gen.remote = null; if (this.tall) this.tall.ask = null; this.flying.clear(); for (const d of this.baking) if (this.ds.get(this.key(d.i, d.j)) === d) this.wantBake(d); this.baking.clear(); this.planRev = -1; }; }
    this.far2 = farMaterial(); // 아주 먼 구획들이 함께 쓰는 재질
    this.lod = this.mats.lod ? new BlockLod(this.lodK ?? 1) : null; // 가까운 구획 안에서 블록마다 가까운 꼴·먼 꼴(city/blocklod.js)
    this.warm = this.renderer?.isWebGLRenderer ? new Warm(this.renderer) : null; // 장면에 넣기 전에 그래픽카드에 올려 둔다(city/warm.js)
    this._box = new THREE.Box2(); this._at = new THREE.Vector2(); this.log = { 만든구획: 0, 가장긴걸음ms: 0, 걸음: {} }; // 걸음: 일의 단계마다 가장 오래 걸린 한 걸음(ms)
  }
  key(i, j) { return i + ',' + j; }
  dist(i, j, x, y) { const S = CITY.S, dx = Math.max(i * S - x, 0, x - (i + 1) * S), dy = Math.max(j * S - y, 0, y - (j + 1) * S); return Math.hypot(dx, dy); }
  at(x, y) { return this.ds.get(this.key(Math.floor(x / CITY.S), Math.floor(y / CITY.S))); }
  /** 구획 하나를 만드는 걸음들(일꾼 없이). level = 'full' | 'far' | 'far2' */
  *build(i, j, level) {
    if (level === 'far2') return this.dressFar(i, j, yield* rawFarFar(this.gen, i, j, this.seed, !!this.mats.farI));
    const sp = this.gen.district(i, j), data = yield* netSteps({ ...districtOpt(this.gen, this.seed, i, j, level, sp), mats: this.mats, hasFont: this.hasFont, signSize: this.signLow, treeAtlas: this.treeAtlas, props: this.props });
    return this.dress(i, j, level, data, data.floorA, data.paintA);
  }
  /** 일꾼이 보낸 자료를 마무리하는 걸음들 */
  *finish({ i, j, level, raw }) {
    if (level === 'far2') return yield* this.lift(this.dressFar(i, j, raw));
    const data = yield* finishSteps(raw, { mats: this.mats, hasFont: this.hasFont, signSize: this.signLow, treeAtlas: this.treeAtlas, props: this.props, spec: { world: true, water: p => this.gen.V.waterAt(p[0][0], p[0][1]) } });
    return yield* this.lift(this.dress(i, j, level, data, raw.floorA, raw.paintA));
  }
  /** 구획 하나를 장면에 넣기 전에 올려 둔다 */
  *lift(d) { if (this.warm) yield* this.warm.steps([...d.objs, d.fm, d.pm], () => !this.texReady || this.hurry); return d; }
  /** 바닥 메시: 갈래마다 제 재질로 그린다(fx/floor.js FL) */
  floorMesh(A) { const M = this.floor.materials, L = A.fl; if (L.length < 2) return meshOf(A, M[L[0]?.[2] ?? 0]); const m = meshOf(A, M); for (const q of L) m.geometry.addGroup(...q); return m; }
  dress(i, j, level, data, floorA, paintA) {
    const objs = [...Object.values(data.meshes), ...data.signMeshes, ...data.propMeshes];
    const fm = this.floorMesh(floorA), pm = meshOf(paintA, this.floor.paintMat); data.floorA = data.paintA = null; pm.renderOrder = 1; // 「횡단보도 덮임」 페인트는 바닥 다음에 그린다(깊이는 fx/floor.js PAINT_PULL)
    this.adopt?.(data.meshes, data.propMeshes);
    return { i, j, level, data, objs, fm, pm, hi: null, refl: true, pts: level === 'far' ? [] : lightPoints(data.lights) };
  }
  dressFar(i, j, raw) { const f = farFarMeshes(raw, this.far2.mat, this.mats.far, this.mats.farI || this.mats.far); this.adopt?.({ far2: f.mesh, far2b: f.homes, ...(f.walls ? { far2w: f.walls } : {}) }, []); return { i, j, level: 'far2', data: farStub(this.gen, CURB_H), objs: f.walls ? [f.mesh, f.homes, f.walls] : [f.mesh, f.homes], fm: f.floorA ? this.floorMesh(f.floorA) : null, pm: null, hi: null, refl: true, pts: [], tris: f.tris }; }
  install(d) {
    const k = this.key(d.i, d.j), old = this.ds.get(k); if (old) this.remove(old);
    for (const o of d.objs) this.scene.add(o); if (d.fm) this.floor.mesh.add(d.fm); if (d.pm) this.floor.mesh.add(d.pm); this.ds.set(k, d); if (d.data.p90) this.mats.p90?.put(k, d.data.p90); this.lod?.put(k, d.data); this.log.만든구획++;
    if (d.level === 'full') for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const q = this.ds.get(this.key(d.i + a, d.j + b)); if (q && q.level === 'full') this.wantBake(q); }
    this.changed();
  }
  remove(d) {
    for (const o of [...d.objs, ...(d.hi || [])]) { this.scene.remove(o); if (o.isInstancedMesh) o.dispose(); else { o.geometry?.dispose(); if (o.material?.map?.isCanvasTexture) { o.material.map.dispose(); o.material.dispose(); } } }
    if (d.fm) { this.floor.mesh.remove(d.fm); d.fm.geometry.dispose(); } if (d.pm) { this.floor.mesh.remove(d.pm); d.pm.geometry.dispose(); } d.data.meshes.tree?.material.dispose();
    this.lod?.drop(this.key(d.i, d.j)); if (d.data.p90) this.mats.p90?.drop(this.key(d.i, d.j)); this.ds.delete(this.key(d.i, d.j)); this.jobs = this.jobs.filter(q => q.d !== d);
  }
  reflect(d, on) { d.refl = on; const { roof, treeShadow, grime, fill, wallE } = d.data.meshes; for (const o of [...d.objs, ...(d.hi || [])]) { if (o === roof || o === treeShadow || o === grime || o === fill || o === wallE) continue; /* 나무 그림자용 덩어리는 그림자 층에만 있어야 한다(2026-12-24, 성능 점검 3-1: 본 화면과 반사에 깊이만 쓰며 64만 삼각형이 그려졌다) */ o.traverse(m => { if (on) m.layers.enable(0); else { m.layers.disable(0); m.layers.enable(this.mainLayer); } }); } }
  changed() { this.rev++; this.nearAt[0] = 1e9; }
  /** 부딪히는 것·불빛은 내 둘레 구획 것만 모은다(20m 넘게 움직이면 다시) */
  refresh(x, y) { this.tall?.update(x, y, false, this.pool ? this.pool.graphs : undefined);
    if (Math.hypot(x - this.nearAt[0], y - this.nearAt[1]) < 20) return false;
    this.nearAt = [x, y]; const L = [], P = [], G = [], C = [], K = [], V = []; for (const d of this.ds.values()) { const g = d.data?.meshes?.grime; if (g) g.visible = this.dist(d.i, d.j, x, y) < 105; } /* 「때」는 80m 너머에서 안 보인다(20m 움직일 때마다 다시 본다) */
    for (const d of this.ds.values()) { if (d.level !== 'full') continue; const r = this.dist(d.i, d.j, x, y); if (r < 150) { L.push(...d.data.lights); P.push(...d.data.lamps); if (d.data.parked) K.push(...d.data.parked); } if (r < 90 && d.data.covers) V.push(...d.data.covers); if (r < 45) { G.push(...d.data.segs); C.push(...d.data.colliders); } }
    this.covers = V; this.lights = L; this.lamps = P; this.segs = G; this.colliders = C; this.parked = K; this.water = [...this.ds.values()].some(d => d.data && d.data.water && this.dist(d.i, d.j, x, y) < 400); this.onChange?.(); return true;
  }
  // ── 바닥 불빛: 구획 하나의 칸을 굽는다(이웃 구획 불빛이 넘어오는 것까지) ──
  wantBake(d) { if (!this.jobs.some(q => q.kind === 'bake' && q.d === d)) this.jobs.push({ kind: 'bake', d, pri: -1 }); }
  /** 구획 d의 칸에 닿는 등의 점들(이웃 구획 것까지) */
  bakePts(d) { const S = CITY.S, x0 = d.i * S, y0 = d.j * S, P = []; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const q = this.ds.get(this.key(d.i + a, d.j + b)); if (!q || q.level !== 'full') continue; for (const p of q.pts) if (nowOpen(p[7]) && (!(a || b) || (p[0] > x0 - p[6] && p[0] < x0 + S + p[6] && p[1] > y0 - p[6] && p[1] < y0 + S + p[6]))) P.push(p); } d.litK = this.litKey(d); return { pts: P, x0, y0, n: this.n, tex: TEX, shade: this.shadeAt(x0, y0) }; }
  /** 구획 둘레 45m 안 건물의 바닥 토막(가로등 빛을 막는다) */
  shadeAt(x0, y0) { const S = CITY.S, M = 45, I = Math.floor(x0 / S + 0.5), K = Math.floor(y0 / S + 0.5), o = []; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const s = this.ds.get(this.key(I + a, K + b))?.data?.shade; if (!s) continue; for (let i = 0; i < s.length; i += 4) if (s[i] > x0 - M && s[i] < x0 + S + M && s[i + 1] > y0 - M && s[i + 1] < y0 + S + M) o.push(s[i], s[i + 1], s[i + 2], s[i + 3]); } return new Float32Array(o); }
  /** 이 구획의 바닥에 불빛이 닿는 가게들이 지금 열려 있나를 적은 글 */
  litKey(d) { let s = ''; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const q = this.ds.get(this.key(d.i + a, d.j + b)); if (!q || q.level !== 'full') continue; q.hrc ||= [...new Set(q.pts.map(p => p[7]))].filter(Boolean).sort((x, y) => x - y); for (const c of q.hrc) s += nowOpen(c) ? 1 : 0; s += '|'; } return s; }
  /** 가게가 여닫히면(life.js. 2026-12-28) 그 불빛이 닿던 구획의 바닥 불빛을 다시 굽는다. 가까운 구획부터 한 번에 하나씩, 한 구획은 내 둘레면 6초, 먼 데면 25초에 한 번까지(가게마다 몇 분씩 어긋나 닫아서 저녁에는 몇 초마다 바뀐다) */
  relight(x, y, now) { if (!this.unlit || now < this.unlit || this.baking.size || this.jobs.some(q => q.kind === 'bake' || q.kind === 'paste')) return; let b = null, left = false; for (const d of this.ds.values()) { if (d.level !== 'full' || d.litK === undefined || d.litK === this.litKey(d)) continue; left = true; const r = this.dist(d.i, d.j, x, y); if (now - (d.litT || -1e9) < (r < 40 ? 6000 : 25000)) continue; if (!b || r < b.r) b = { d, r }; } if (!left) { this.unlit = 0; return; } this.unlit = now + 400; if (b) { b.d.litT = now; this.wantBake(b.d); } }
  /** 일꾼에게 맡긴다. 그림이 오면 옮겨 붙이는 일(paste)로 줄에 넣는다 */
  sendBake(d) { this.baking.add(d); const on = H => { if (!this.baking.delete(d) || !H || this.ds.get(this.key(d.i, d.j)) !== d) return; this.jobs.unshift({ kind: 'paste', d, H, pri: -2 }); }; this.pool.ask({ kind: 'bake', ...this.bakePts(d) }).then(on, () => { if (this.pool) on(null); }); }
  *bake(d) { const { pts, x0, y0, n, tex, shade } = this.bakePts(d); yield* this.paste(d, yield* bakeSteps(pts, x0, y0, n, tex, THREE.DataUtils.toHalfFloat, shade, this.gen.height)); }
  *paste(d, P) {
    const n = this.n, N = n * 3, ox = mod(d.i, 3) * n, oy = mod(d.j, 3) * n, H = this.half; tileSet(d.i, d.j, false); for (let r = 0; r < n; r++) H.set(P.subarray(r * n * 4, (r + 1) * n * 4), ((oy + r) * N + ox) * 4); yield 'paste';
    const m9 = this.m, X9 = mod(d.i, 3) * m9, Y9 = mod(d.j, 3) * m9, S9 = n * n * 4; for (let r = 0; r < m9; r++) this.halfS.set(P.subarray(S9 + r * m9 * 4, S9 + (r + 1) * m9 * 4), ((Y9 + r) * m9 * 3 + X9) * 4);
    const g9 = this.g9, Z9 = S9 + m9 * m9 * 4; if (P.length >= Z9 + g9 * g9) { for (let r = 0; r < g9; r++) this.halfG.set(P.subarray(Z9 + r * g9, Z9 + (r + 1) * g9), (mod(d.j, 3) * g9 + r) * g9 * 3 + mod(d.i, 3) * g9); this.texG.needsUpdate = true; }
    if (!this.texReady) { this.tex.needsUpdate = this.texS.needsUpdate = true; tileSet(d.i, d.j, true); return; }
    this._box.min.set(X9, Y9); this._box.max.set(X9 + m9, Y9 + m9); this._at.set(X9, Y9); this.renderer.copyTextureToTexture(this.texS, this.texS, this._box, this._at); yield 'paste';
    for (let r = 0; r < n; r += 100) { const m = Math.min(n, r + 100); if (r) yield 'paste'; this._box.min.set(ox, oy + r); this._box.max.set(ox + n, oy + m); this._at.set(ox, oy + r); this.renderer.copyTextureToTexture(this.tex, this.tex, this._box, this._at); } tileSet(d.i, d.j, true); // 여섯 토막으로 올린다(2026-12-26: 한 번에 올리면 10ms가 걸렸다)
  }
  sample(x, y, out) {
    const N = this.n * 3, span = 3 * CITY.S, i = Math.floor(mod(x, span) / TEX), j = Math.floor(mod(y, span) / TEX), k = (Math.min(N - 1, j) * N + Math.min(N - 1, i)) * 4, fh = THREE.DataUtils.fromHalfFloat;
    out[0] = fh(this.half[k]); out[1] = fh(this.half[k + 1]); out[2] = fh(this.half[k + 2]); return out;
  }
  // ── 무엇을 만들지 고른다 ──
  plan(x, y) {
    const S = CITY.S, ci = Math.floor(x / S), cj = Math.floor(y / S);
    for (const d of [...this.ds.values()]) {
      const r = this.dist(d.i, d.j, x, y);
      if (r > FAR2_OUT) { this.remove(d); this.changed(); }
      else if (d.level !== 'far2' && r > FAR_OUT && !this.pending(d.i, d.j)) this.jobs.push({ kind: 'build', i: d.i, j: d.j, level: 'far2', pri: r + 600 }); // 멀어지면 아주 먼 구획으로 바꾼다(바뀔 때까지 그대로 둔다)
      else if (d.level === 'full' && r > this.fullOut && !this.pending(d.i, d.j)) this.jobs.push({ kind: 'build', i: d.i, j: d.j, level: 'far', pri: r + 500 });
    }
    for (let i = ci - RING; i <= ci + RING; i++) for (let j = cj - RING; j <= cj + RING; j++) {
      const r = this.dist(i, j, x, y), d = this.ds.get(this.key(i, j)), want = r < this.fullIn ? 'full' : r < FAR_IN ? 'far' : r < FAR2_IN ? 'far2' : null;
      if (!want || this.pending(i, j) || this.bad.has(this.key(i, j) + want)) continue;
      if (!d || (want === 'full' && d.level !== 'full') || (want === 'far' && d.level === 'far2')) this.jobs.push({ kind: 'build', i, j, level: want, pri: r + (want === 'far' ? 300 : want === 'far2' ? 600 : 0) });
    }
    // 바닥에 비치는 구획: 가까운 것만(0번 층에 있는 것만 반사 그림에 나온다)
    for (const d of this.ds.values()) { const r = this.dist(d.i, d.j, x, y), want = d.level === 'full' && (r < REFL_IN || (d.refl && r < REFL_OUT)); if (want !== d.refl) this.reflect(d, want); }
    // 간판 그림: 가까운 구획만 크게
    for (const d of this.ds.values()) {
      if (d.level !== 'full' || !d.data.signMeshes.length) continue; const r = this.dist(d.i, d.j, x, y);
      if (!d.hi && r < HI_IN && !this.jobs.some(q => q.kind === 'signs' && q.d === d)) this.jobs.push({ kind: 'signs', d, pri: r - 100 });
      else if (d.hi && r > HI_OUT) { for (const m of d.hi) { this.scene.remove(m); m.geometry.dispose(); m.material.map?.dispose(); m.material.dispose(); } d.hi = null; for (const m of d.data.signMeshes) m.visible = true; }
    }
    for (const q of this.jobs) if (q.kind === 'build') q.pri = this.dist(q.i, q.j, x, y) + (q.level === 'far' ? 300 : q.level === 'far2' ? 600 : 0);
    this.jobs.sort((a, b) => a.pri - b.pri);
  }
  pending(i, j) { const it = q => (q.kind === 'build' || q.kind === 'finish') && q.i === i && q.j === j; return this.jobs.some(it) || (this.job && it(this.job.q)) || this.flying.has(this.key(i, j)); }
  /** 일꾼에게 구획 하나를 맡긴다. 자료가 오면 마무리할 일로 줄에 넣는다 */
  send(q) {
    const k = this.key(q.i, q.j), id = k + q.level; this.flying.set(k, q);
    return (this.pool.primed.get(id) || this.pool.ask({ kind: 'build', i: q.i, j: q.j, level: q.level })).then(raw => { this.pool?.primed.delete(id); if (this.flying.get(k) !== q) return; this.flying.delete(k); if (this.dist(q.i, q.j, ...this.eye) < FAR2_OUT) { this.jobs.unshift({ kind: 'finish', i: q.i, j: q.j, level: q.level, raw, pri: q.pri - 1e4 }); } else this.planRev = -1; },
      () => { if (this.flying.get(k) !== q) return; this.flying.delete(k); if (this.pool) { if (this.bad.has(id + '?')) this.bad.add(id); this.bad.add(id + '?'); } this.planRev = -1; });
  }
  feed() { for (let k; this.texReady && (k = this.jobs.findIndex(q => q.kind === 'bake' && !this.baking.has(q.d))) >= 0;) this.sendBake(this.jobs.splice(k, 1)[0].d);
    while (this.pool && this.flying.size < HANDS) { const k = this.jobs.findIndex(q => q.kind === 'build'); if (k < 0) return; this.send(this.jobs.splice(k, 1)[0]); } }
  start(q) {
    if (q.kind === 'build') return this.build(q.i, q.j, q.level); if (q.kind === 'finish') return this.finish(q);
    if (q.kind === 'bake') return this.bake(q.d); if (q.kind === 'paste') return this.paste(q.d, q.H);
    const self = this, d = q.d; return (function* () { const ms = yield* d.data.signsAt(self.signHigh); if (self.warm) yield* self.warm.steps(ms.map(s => s.mesh), () => self.hurry); if (!self.ds.has(self.key(d.i, d.j)) || self.ds.get(self.key(d.i, d.j)) !== d) { for (const s of ms) { s.mesh.geometry.dispose(); s.mesh.material.map?.dispose(); } return null; } d.hi = ms.map(s => s.mesh); for (const m of d.hi) { self.scene.add(m); if (!d.refl) m.traverse(c => { c.layers.disable(0); c.layers.enable(self.mainLayer); }); } for (const m of d.data.signMeshes) m.visible = false; return null; })();
  }
  /** 매 프레임: budget(ms)만큼만 만든다. budget이 없으면 지금 필요한 것을 다 만든다 */
  frame(x, y, budget = 5) {
    this.eye = [x, y]; if (!this.job && (this.planAt === undefined || Math.hypot(x - this.planAt[0], y - this.planAt[1]) > 4 || this.planRev !== this.rev)) { this.plan(x, y); this.planAt = [x, y]; this.planRev = this.rev; }
    if (this.pool) this.feed();
    const t0 = performance.now();
    while (performance.now() - t0 < budget) {
      if (!this.job) { const n = this.pool ? this.jobs.findIndex(q => q.kind !== 'build' && !(q.kind === 'bake' && this.texReady)) : 0, q = n < 0 ? null : this.jobs.splice(n, 1)[0]; if (!q) break; if (q.d && !this.ds.has(this.key(q.d.i, q.d.j))) continue; this.job = { q, it: this.start(q) }; }
      const ts = performance.now(), r = this.job.it.next(), el = performance.now() - ts, lb = (r.done ? 'end' : r.value || '?') + (this.job.q.level === 'far' ? '(far)' : this.job.q.level === 'far2' ? '(far2)' : ''); this.log.가장긴걸음ms = Math.max(this.log.가장긴걸음ms, el); if (el > (this.log.걸음[lb] || 0)) this.log.걸음[lb] = Math.round(el);
      if (r.done) { const q = this.job.q; this.job = null; if ((q.kind === 'build' || q.kind === 'finish') && r.value) this.install(r.value); } else if (r.value === 'wait') break; // 그림을 올리기 전에 쉬는 중(warm.js)
    }
    this.refresh(x, y);
  }
  /** 처음: 내 둘레의 가까운 구획은 다 만들고 시작한다. 일꾼이 있으면 약속을 돌려준다(기다렸다가 쓴다). onPlot(구획): 하나가 들어올 때마다(셰이더를 미리 맡긴다, fx/prewarm.js) */
  init(x, y, onPlot = null) {
    this.eye = [x, y]; this.plan(x, y);
    const now = this.jobs.filter(q => q.kind === 'build' && q.level === 'full' && this.dist(q.i, q.j, x, y) < FIRST); this.jobs = this.jobs.filter(q => !now.includes(q));
    const all = it => { let r; while (!(r = it.next()).done); return r.value; }, light = () => {
      for (let q; (q = this.jobs.find(z => z.kind === 'bake'));) { this.jobs.splice(this.jobs.indexOf(q), 1); all(this.bake(q.d)); }
      this.renderer.initTexture(this.tex); this.texReady = true; this.refresh(x, y); };
    if (!this.pool) { for (const q of now) this.install(all(this.build(q.i, q.j, 'full'))); light(); return null; }
    const take = () => { for (let q; (q = this.jobs.find(z => z.kind === 'finish'));) { this.jobs.splice(this.jobs.indexOf(q), 1); const d = all(this.finish(q)); if (!d) continue; this.install(d); onPlot?.(d); } }; // 오는 대로 마무리한다: 일꾼이 다음 구획을 만드는 동안
    let dn = 0; return Promise.all([this.roads.need(Math.floor(x / CELL), Math.floor(y / CELL)), ...now.map(q => this.send(q).then(r => { take(r); globalThis.__startPlot?.(++dn, now.length); /* 불러온 정도(ui/lift.js) */ }))]).then(() => { take(); light(); });
  }
  /** 둘레의 남은 일을 다 끝낼 때까지(R 안의 구획만 볼 수도 있다). 일꾼이 있을 때도 쓸 수 있는 꼴 */
  async settled(x, y, R = Infinity) {
    if (!this.pool) { this.settle(x, y); return; }
    for (let g = 0; g < 20000; g++) { this.frame(x, y, 1e9); if (R < Infinity ? nearCells(x, y, R).every(([i, j]) => this.ds.get(this.key(i, j))?.level === 'full' || this.bad.has(this.key(i, j) + 'full')) && !this.baking.size && !this.jobs.some(q => q.kind === 'bake' || q.kind === 'paste') : !this.jobs.length && !this.job && !this.flying.size && !this.baking.size && (this.plan(x, y), !this.jobs.length)) return; await new Promise(r => setTimeout(r, 8)); }
  }
  /** 캡처용: 남은 일을 다 끝낸다(일꾼이 있으면 settled를 쓴다) */
  settle(x, y) { this.hurry = true; try { if (this.pool) { this.frame(x, y, 1e9); return; } for (let g = 0; g < 400; g++) { this.frame(x, y, 1e9); this.planRev = -1; if (!this.jobs.length && !this.job) { this.plan(x, y); if (!this.jobs.length) break; } } } finally { this.hurry = false; } }
  // ── 걷기 ──
  /** yRef: 내 발 높이. 주면 육교(계단·다리 위)도 본다: 발이 거기에 닿아 있을 때만 그 높이를 돌려주고, 아니면 다리 밑의 땅이다(footbridge.js). 행인은 주지 않는다 */
  groundAt(x, y, yRef) {
    const S = CITY.S, ci = Math.floor(x / S), cj = Math.floor(y / S), d0 = this.ds.get(this.key(ci, cj));
    if (!d0) return this.gen.height(x, y) + CURB_H;
    if (yRef !== undefined) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const d = a || b ? this.ds.get(this.key(ci + a, cj + b)) : d0; if (!d || !d.data.bridges) continue; for (const br of d.data.bridges) { const h = br.ground(x, y, yRef); if (h !== null) return h; } }
    if (yRef !== undefined) { const h = this.floorAt(x, y, yRef); if (h !== null) return h; }
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const d = a || b ? this.ds.get(this.key(ci + a, cj + b)) : d0; if (!d) continue; const h = d.data.blockGround(x, y); if (h !== null) return h; }
    return d0.data.roadGround(x, y);
  }
  /** 역 안의 바닥(roads/stationway.js: 홀·계단·승강장) 가운데 내 발이 닿은 것. 없으면 null */
  floorAt(x, y, yRef) { const S = CITY.S, ci = Math.floor(x / S), cj = Math.floor(y / S); let h = null; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const d = this.ds.get(this.key(ci + a, cj + b)); if (!d || !d.data?.floors?.length) continue; for (const f of d.data.floors) { const v = f.ground(x, y, yRef); if (v !== null && (h === null || v > h)) h = v; } } return h; }
  /** 내 둘레(3×3 구획)의 육교들 */
  bridgesAt(x, y) { const S = CITY.S, ci = Math.floor(x / S), cj = Math.floor(y / S), out = []; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const d = this.ds.get(this.key(ci + a, cj + b)); if (d && d.level === 'full' && d.data.bridges) out.push(...d.data.bridges); } return out; }
  /** 길과 보도만 본 높이(행인·차) */
  roadAt(x, y) { const d = this.at(x, y); return d ? d.data.roadGround(x, y) : this.gen.height(x, y) + CURB_H; }
  G(x, y) { const d = this.at(x, y); return d ? d.data.G(x, y) : this.gen.height(x, y); }
  normal(x, y, out) { const d = this.at(x, y); if (d) return d.data.ter.normal(x, y, out); out[0] = 0; out[1] = 1; out[2] = 0; return out; }
  netAt(x, y) { return this.at(x, y)?.data.net || null; }
  applyDay(s) { for (const d of this.ds.values()) d.data.applyDay(s, this.tex, this.rect); }
  get stats() { let full = 0, far = 0, far2 = 0, hi = 0; for (const d of this.ds.values()) { if (d.level === 'full') full++; else if (d.level === 'far') far++; else far2++; if (d.hi) hi++; } return { 구획: full, 먼구획: far, 아주먼구획: far2, 큰간판: hi, 남은일: this.jobs.length + (this.job ? 1 : 0) + this.flying.size + this.baking.size, ...this.log }; }
}
