// 처음 열 때만 띄우는 도우미 일꾼(web worker, 2026-12-26, 성능 점검 3-12): 2km 네모의 뼈대와 안쪽 길(world/tile.js)을 나눠 만든다.
// 첫 길 그물 하나에 둘레의 네모 스물세 장쯤이 들고 그것이 여는 시간의 절반이었다. 네모는 어느 일꾼이 어떤 차례로 만들어도 같다(시드 4·1에서 25장씩 확인).
// 적어 둔 것(tilecache.js)이 없을 때 도시 일꾼(worker.js)이 달라고 하면 화면 쪽(pool.js)이 띄우고, 붙어 있는 네모 한 덩어리를 맡긴다(네모 하나도 둘레 3km를 봐서, 흩어진 것을 맡으면 겹치는 셈이 는다).
// 만든 것은 도시 일꾼에게 바로 보내고(port), 다 받았다는 말이 오면 스스로 닫는다.
import { makeTiles } from './world/tile.js';
const get = async f => { const r = await fetch(new URL('./world/' + f, import.meta.url)); if (!r.ok) throw new Error(f); return r.json(); };
globalThis.onmessage = async ({ data: { s, list, port } }) => {
  port.onmessage = () => close(); let G = null; try { G = makeTiles(...await Promise.all([get(`data/city${s}.json`), get('params.json')])); } catch (e) { /* 자료를 못 읽었다: 빈손으로 돌려준다 */ }
  for (const [i, j] of list) { let t = null; try { t = G.tile(i, j); } catch (e) { /* 못 만들면 도시 일꾼이 스스로 만든다 */ } port.postMessage({ i, j, t }); } port.postMessage({ end: true });
};
