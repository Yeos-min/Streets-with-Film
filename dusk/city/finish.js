// 구획의 마무리(2026-12-26, 웹 워커): 계산이 끝난 자료(city/district.js rawSteps — 숫자 배열과 평범한 자료뿐이라 일꾼이 그대로 보낼 수 있다)에서 메시·간판 그림·높이 함수를 만든다.
// 화면 쪽에서만 돈다. 짧은 걸음으로 나눠서 한 프레임에 조금씩 한다.
import { grimeMesh } from '../fx/grime.js'; import { SHADE, fillMesh, wallMesh } from '../fx/shade.js';
import THREE from '../../src/three.js';
import { mulberry32 } from '../../src/util.js';
import { meshOf, terrainOf } from './terrain.js';
import { localize } from './pack.js';
import { wireOf } from '../roads/wires.js';
import { bridgeSites } from '../roads/footbridge.js';
import { floorOf } from '../roads/floors.js';
import { makeGround, waterFn } from '../lots/groundfn.js';
import { signSteps, carveHoles } from '../buildings/signs.js';
import { buildTrees } from '../props/trees.js';
import { buildTrees as buildTreesX } from '../props/trees2.js';
import { PropSet } from '../props/props.js';
import { vendMesh } from '../props/vending.js';
import { vend4Meshes } from '../props/vend4.js';
import { parkMaterial } from '../lots/parksigns.js';
import { goodMaterial } from '../roads/goodsigns.js';
import { sheetMaterial } from '../roads/stationsigns.js';

/** opt = { mats, hasFont, signSize, treeAtlas, props, spec(물 높이. 새 도시: 화면 쪽 gen에서) } */
export function* finishSteps(raw, { mats, hasFont = false, signSize = 2048, treeAtlas = null, props = null, spec = null }) {
  const { far, o, seed, net, N, lights } = raw, meshes = {};
  for (const [k, [m, A]] of Object.entries(raw.parts)) { if (k === 'kit' && !mats.kit) continue; meshes[k] = meshOf(A, mats[m]); if (raw.lod && A.cuts?.length) meshes[k].userData.cuts = A.cuts; if (A.cells) meshes[k].userData.cells = A.cells; if (m === 'lace') meshes[k].onBeforeRender = mats.lace.userData?.before || (() => {}); }
  if (raw.wire && mats.wire) meshes.wire = wireOf(raw.wire, mats.wire); if (raw.grime && mats.grime) meshes.grime = grimeMesh(raw.grime, o, mats.grime); if (raw.fill && raw.fill.length && SHADE.on) meshes.fill = fillMesh(raw.fill, o); if (raw.wallE && raw.wallE.length && SHADE.on) meshes.wallE = wallMesh(raw.wallE, o);
  yield 'meshes';
  if (raw.vend.old) meshes.vend = vendMesh(raw.vend.old); Object.assign(meshes, vend4Meshes(raw.vend, mats.vend4));
  for (const [k, q] of raw.sheets) { const m = k === 'psign' ? parkMaterial() : k === 'gsign' ? goodMaterial() : sheetMaterial(q.sheet, q.st); if (!m) continue; meshes[k] = meshOf(q, m); yield 'sheet'; }
  let propMeshes = []; if (props && raw.props && raw.props.size) { const PS = new PropSet(); PS.items = raw.props; PS.setLod('near'); propMeshes = PS.meshes(props); } // 맵이 작아서 가까운 단계 모양만 쓴다
  // 나무: 공원·마당·가로수의 자리마다
  const trees = treeAtlas && raw.trees.length ? (treeAtlas.x ? buildTreesX : buildTrees)(raw.trees, treeAtlas, seed) : null;
  if (trees) { meshes.tree = trees.mesh; meshes.treeShadow = trees.shadow; }
  for (const m of Object.values(meshes)) m.castShadow = m.receiveShadow = false;
  yield 'props';
  // 간판 그림: 간판 하나마다 쉬어 간다. signsAt(size)로 다른 크기의 그림을 다시 만들 수 있다(가까운 구획만 크게)
  const signsAt = function* (size) { const ms = []; for (const [i, g] of raw.signs.entries()) { const it = signSteps(g, hasFont, { size, rnd: mulberry32(seed * 53 + i) }); let r; while (!(r = it.next()).done) yield 'sign'; localize(r.value.mesh, o); ms.push(r.value); } return ms; };
  const signMeshes = []; for (const sg of yield* signsAt(signSize)) { carveHoles(meshes.sign.geometry, sg.holes, o); signMeshes.push(sg.mesh); }
  yield 'signs';
  const ter = terrainOf(raw.ter), G = ter.road, water = waterFn(spec), { blockGround, roadGround, groundAt } = makeGround(raw.gnd, { G, net, water });
  const bridges = bridgeSites(N.segs, raw.sites, G), floors = raw.floors.map(floorOf), lamps = lights.filter(l => l.kind === 'lamp' || l.kind === 'bohan');
  // 자판기 진열창: 낮에는 줄이고(주변 밝기에 맞춰 줄이는 실제 기계처럼) 밤에는 다 켠다
  const applyDay = (s, lightTex, lightRect) => { if (raw.vend.old) meshes.vend.material.emissiveIntensity = 0.45 + 0.85 * s.lampOn; trees?.applyDay(s, lightTex, lightRect); };
  const { doors, routes, colliders, segs, parked, covers, shade, trk, xings, waits, browse, wideDoors, bus, stats, p90, roomStats, snd } = raw;
  return { lod: raw.lod || null, net, N, doors, routes, meshes, signMeshes, propMeshes, signsAt, ter, G, blockGround, roadGround, groundAt, bridges, floors, applyDay, lights, lamps, colliders, segs, parked, covers, shade, trk, xings, waits, browse, wideDoors, bus, water: raw.water, stats, p90, roomStats, snd };
}
