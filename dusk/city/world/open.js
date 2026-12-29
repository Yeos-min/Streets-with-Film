// 새 도시를 여는 곳(2026-12-23, 걸음 8): 구운 도시(data/city시드.json)와 시작 자리 목록(data/start시드.json, tools/worldstart.mjs가 찾은 것)을 받아 온다
import { makeWorldCity } from './worldgen.js'; import { HOMES } from './homes.js';
export const SEEDS = [4, 1, 9]; // 구워 둔 도시
const get = async f => { const r = await fetch(new URL(f, import.meta.url)); if (!r.ok) throw new Error(f); return r.json(); };
/** 도시 시드 → 구워 둔 도시의 번호 */
export const bakedOf = seed => (SEEDS.includes(seed) ? seed : SEEDS[Math.abs(seed) % SEEDS.length]);
export async function openWorld(seed) {
  const s = bakedOf(seed), [baked, params, list, sub, homes] = await Promise.all([get(`./data/city${s}.json`), get('./params.json'), get(`./data/start${s}.json`), get(`./data/sub${s}.json`).catch(() => null), get('./data/homes.json').catch(() => ({}))]); // sub: 지하철역 자리(tools/subbake.mjs). 없으면 지하철 없이
  const H = (HOMES.list = homes[s] || []); // 우리 집(homes.js). 화면 쪽과 일꾼이 같은 것을 읽는다
  return { seed: s, gen: makeWorldCity(baked, params, sub), start: n => { if (H.length) { const i = Math.abs(n) % H.length, h = H[i]; return { x: h.m[0] + h.n[0] * 1.2, y: h.m[1] + h.n[1] * 1.2, yaw: Math.atan2(-h.n[0], h.n[1]), pitch: 0, home: i }; } /* 우리 집 현관 앞에서 밖을 보고 선다 */ const q = list[Math.abs(n) % list.length]; return { x: q.x, y: q.y, yaw: q.yaw, pitch: 0 }; } };
}
