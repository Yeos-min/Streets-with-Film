// 꾸러미 하나에서 그림 여러 장을 꺼낸다(2026-12-29, claude.ai의 Claude). 우리 집의 창밖(homes/*.bin)이 집마다 그림 열여섯 장이라 두 파일로 묶었다. 묶는 것은 tools/homebag.py
//   꼴: [머리 길이 4바이트][머리 JSON [[이름, 크기], …]][내용…]
const TY = { webp: 'image/webp', json: 'application/json' }, got = new Map();
/** 주소의 꾸러미 → { 이름: Blob }. 같은 주소는 한 번만 받는다 */
export function bag(url) {
  url = String(url); if (!got.has(url)) got.set(url, (async () => { const r = await fetch(url); if (!r.ok) throw new Error(`${url} ${r.status}`); const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0, true), M = {}; let k = 4 + n; for (const [name, size] of JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)))) { M[name] = new Blob([new Uint8Array(b, k, size)], { type: TY[name.split('.').pop()] || '' }); k += size; } return M; })().catch(e => { got.delete(url); throw e; }));
  return got.get(url);
}
/** Blob → 다 풀린 <img> */
export function image(blob) { return new Promise((ok, no) => { const i = new Image(), u = URL.createObjectURL(blob); i.onload = () => { (i.decode ? i.decode().catch(() => {}) : Promise.resolve()).then(() => ok(i)); }; i.onerror = () => { URL.revokeObjectURL(u); no(new Error('그림을 못 읽었다')); }; i.src = u; }); }
