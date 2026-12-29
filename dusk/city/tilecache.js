// 길 그물의 네모(world/tile.js)를 브라우저에 적어 두는 곳(2026-12-26, 성능 점검 3-12). 네모 하나에 0.2~0.4초(처음 것은 2초), 여는 데 서른 장이 든다. 두 번째부터는 적어 둔 것을 읽는다.
// 올린 곳에서는 우리 집 스물다섯 곳 둘레의 네모를 미리 구워 같이 올린다(2026-12-29, tools/tilebake.mjs. 한 집에 0.7MB쯤): 처음 온 사람도 만들지 않고 받는다. 여기 폴더의 world/tiles/list.json은 비어 있다.
// 열쇠에 네모를 만드는 코드와 도시 자료의 해시가 들어 있다: 그 코드나 자료가 한 글자라도 바뀌면 새로 만들고, 옛것은 지운다. 못 쓰는 곳(비공개 창)에서는 그냥 만든다. ?tilecache=0이면 끈다.
const FILES = ['tile.js', 'citydata.js', 'skel.js', 'strokes.js', 'strokecut.js', 'zonegen.js', 'land.js', 'geo.js', 'hash.js', 'params.json'], MAX = 160; // MAX: 도시 하나에 적어 두는 수(한 장 0.4MB쯤)
const h32 = (t, h = 0x811c9dc5) => { for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 0x01000193); return h >>> 0; };
const done = q => new Promise((ok, no) => { q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
/** 네모를 만드는 코드와 도시 자료의 지문. text(파일 이름) → 글. 줄바꿈의 갈래(윈도)는 안 본다 */
export async function tileKey(s, text) { const T = await Promise.all([...FILES, `data/city${s}.json`].map(text)); let a = 0x811c9dc5, b = 0x1234567; for (let t of T) { t = t.replace(/\r\n/g, '\n'); a = h32(t, a); b = h32(t, b); } return a.toString(36) + b.toString(36); }
/** 네모 ↔ 글. 배열에 이름이 붙은 것(면의 다각형에 붙는 .site)은 JSON이 버려서 { $: 배열, 이름 }으로 싼다 */
export const packTile = t => JSON.stringify(t, (k, v) => (Array.isArray(v) && Object.keys(v).length > v.length ? { $: [...v], ...Object.fromEntries(Object.entries(v).slice(v.length)) } : v));
export const openTile = s => { const t = JSON.parse(s); for (const f of t.faces) if (f.poly.$) { const { $, ...r } = f.poly; f.poly = Object.assign($, r); } return t; };
export async function openCache(s) {
  if (new URLSearchParams(location.search).get('tilecache') === '0') return null; const at = f => new URL('./world/' + f, import.meta.url); let key = '';
  try { key = await tileKey(s, async f => { const r = await fetch(at(f)); if (!r.ok) throw new Error(f); return r.text(); }); } catch (e) { return null; }
  const baked = typeof DecompressionStream === 'undefined' ? null : await fetch(at('tiles/list.json')).then(r => (r.ok ? r.json() : {})).then(L => (L[s]?.key === key ? new Set(L[s].at) : null)).catch(() => null); // 미리 구운 것
  const read = async (i, j) => { const r = await fetch(at(`tiles/${s}_${i}_${j}.bin`)); if (!r.ok) return null; return openTile(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).text()); };
  let st = null, n = 0; const pre = s + '/' + key + '/';
  try {
    if (typeof indexedDB !== 'undefined') {
      const q = indexedDB.open('dusk-tiles', 1); q.onupgradeneeded = () => q.result.createObjectStore('t'); const db = await done(q); st = m => db.transaction('t', m).objectStore('t');
      for (const k of await done(st('readonly').getAllKeys(IDBKeyRange.bound(s + '/', s + '0')))) if (k.startsWith(pre)) n++; else st('readwrite').delete(k); // 옛 코드로 만든 것은 지운다
    }
  } catch (e) { st = null; /* 비공개 창처럼 못 쓰는 곳 */ }
  if (!st && !baked) return null;
  return { async get(i, j) { const t = st && (await done(st('readonly').get(pre + i + ',' + j)).catch(() => null)); return t || (baked?.has(i + ',' + j) ? read(i, j).catch(() => null) : null); },
    put(i, j, t) { if (!st || n++ > MAX) return; const { uses, ...q } = t; /* uses는 나중에 붙는 땅 쓰임(siteuse.js)이라 적지 않는다 */ try { st('readwrite').put(q, pre + i + ',' + j).onerror = e => e.preventDefault(); } catch (e) { /* 자리가 없으면 적지 않는다 */ } } };
}
