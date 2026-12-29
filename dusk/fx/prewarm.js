// 처음 화면이 뜬 뒤 미리 해 두는 일(2026-12-26, 웹 워커 설계 5의 6, 성능 점검 3-12): 아직 안 쓴 재질의 셰이더를 짜고, 아직 안 올린 그림을 하나씩 올린다.
// three.js는 둘 다 처음 보이는 순간에 한다. 자판기 그림 한 장(2048)에 27~44ms, 셰이더 하나에 30~100ms라, 걷다가 처음 보는 물건이 나오거나 카메라를 처음 켤 때 멈칫했다. 처음 화면(ui/start.js)이 덮고 있는 동안 한다.
import * as THREE from 'three';
let rt0 = null;
/** 셰이더 짜기를 맡기기만 한다(2026-12-26, 성능 점검 3-12). 그래픽 드라이버가 여러 줄에서 한꺼번에 짠다. 그냥 두면 처음 그리는 순간에 하나씩 차례로 짜서, 처음 온 컴퓨터(셰이더가 안 적혀 있는)에서는 여는 데 33초가 더 걸렸다.
 * objs: 메시나 묶음(아직 장면에 없어도 된다), scene: 빛과 안개를 볼 장면. 장면은 그림판에 그리므로(선형 색) 그림판을 걸어 두고 짠다: 그래야 진짜로 쓸 때와 같은 것이 나온다 */
export function shade({ renderer, camera, scene }, objs) { const was = renderer.getRenderTarget(); renderer.setRenderTarget((rt0 ||= new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }))); try { for (const o of objs) if (o) renderer.compile(o, camera, scene); } catch (e) { console.warn('[셰이더]', e.message); } finally { renderer.setRenderTarget(was); } }
/** 바닥 재질처럼 메시가 오기 전에 먼저 맡길 재질들: 세모 하나짜리 대신 */
export const standIns = mats => mats.map(m => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3)); return new THREE.Mesh(g, m); });
/** 후처리 단계의 네모들 */
export const passQuads = composer => { const L = []; for (const p of composer.passes) for (const k in p) if (p[k]?._mesh?.isMesh) L.push(p[k]._mesh); return L; };
/** 맡긴 것이 다 될 때까지(가장 오래 기다리는 시간 ms) */
export const shaded = (renderer, ms = 60000) => new Promise(ok => { const t0 = performance.now(), look = () => { if (performance.now() - t0 > ms || renderer.info.programs.every(p => p.isReady())) ok(Math.round(performance.now() - t0)); else setTimeout(look, 12); }; look(); });
/** extra: 장면에 아직 없는 모형들(소품·자판기·나무 그림). 그 안의 그림도 찾아 올린다 */
export async function prewarm({ renderer, scene, camera, composer, extra = [], ready = null }) {
  const t0 = performance.now(), P = renderer.properties, rest = ms => new Promise(r => setTimeout(r, ms)), n0 = renderer.info.programs.length;
  shade({ renderer, camera, scene }, [scene, ...passQuads(composer)]); // 후처리 단계의 네모(조리개·필름처럼 켤 때 처음 쓰는 것)까지
  await shaded(renderer, 8000); try { ready?.(); } catch (e) { console.warn('[화질] 재지 못했다', e.message); } /* 셰이더가 다 짜였으니 한 장이 얼마나 걸리는지 잴 수 있다 */ const prog = renderer.info.programs.length - n0, t1 = performance.now();
  const T = new Set(), look = t => { if (t?.isTexture && !t.isRenderTargetTexture && t.image && t.version > 0 && !P.get(t).__webglTexture) T.add(t); };
  scene.traverse(o => { for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) { for (const k in m) look(m[k]); if (m.uniforms) for (const k in m.uniforms) look(m.uniforms[k].value); } });
  { const seen = new Set(), dig = (v, k) => { if (!v || typeof v !== 'object' || k > 4 || seen.has(v) || ArrayBuffer.isView(v)) return; seen.add(v); if (v.isTexture) { look(v); return; } for (const q of v instanceof Map ? v.values() : Array.isArray(v) ? v : Object.values(v)) dig(q, k + 1); }; for (const v of extra) dig(v, 0); }
  for (const t of T) { if (P.get(t).__webglTexture) continue; renderer.initTexture(t); await rest(30); }
  return { 프로그램: prog, 프로그램ms: Math.round(t1 - t0), 그림: T.size, ms: Math.round(performance.now() - t0) };
}
