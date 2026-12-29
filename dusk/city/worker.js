// 도시를 만드는 일꾼(web worker, 2026-12-26. 설계: 조사/2026-12-24_웹워커_설계.md).
// 까닭: 걸을 때 끊기던 것은 그래픽카드가 아니라 자바스크립트였다. 2km 네모의 길 그물 하나가 1.2초, 구획 하나가 1.4초고, 한 걸음이 100ms를 넘는 것도 있었다. 그 계산을 여기로 옮긴다.
// 받는 말: { t: 'init', seed, has }, { t: 'tiles', list, n }(먼저 갖춰 둘 길 그물의 네모, 도우미 수), { t: 'hand', port }(도우미와 이어진 줄), { t: 'job', id, … } / 보내는 말: { t: 'ready' }, { t: 'done', id, r, n(만든 길 그물 수), ms }, { t: 'fail', id, why }.
// 주소 뒤의 ?…는 화면 주소의 것과 같다(코드 곳곳의 시험용 값이 location.search를 읽는다).
globalThis.matchMedia ||= () => ({ matches: false, addEventListener() {} }); // 화면에만 있는 것의 빈 껍데기
const [{ openWorld, bakedOf }, { makeBuilder }, { openCache }] = await Promise.all([import('./world/open.js'), import('./builder.js'), import('./tilecache.js')]);
const Q = []; let B = null, busy = false, gen = null, cache = null; let ran = 0; const fresh = []; // cache: 브라우저에 적어 둔 네모(tilecache.js), fresh: 새로 만들어서 아직 안 적은 것
/** 받은 말이 처리될 틈을 준다 */
const ch = new MessageChannel(), wait = []; ch.port1.onmessage = () => wait.shift()?.(); const breathe = () => new Promise(r => { wait.push(r); ch.port2.postMessage(0); });
async function pump() {
  if (busy) return; busy = true;
  while (Q.length) {
    const job = Q.shift(), t0 = performance.now(); let ts = t0; if (job.t === 'tiles') { await share(job); continue; } if (cache) await fetchTiles(job);
    try {
      const it = B.run(job); let r; while (!(r = it.next()).done) if (performance.now() - ts > 40) { await breathe(); ts = performance.now(); }
      postMessage({ t: 'done', id: job.id, r: r.value.r, n: B.graphs(), ms: Math.round(performance.now() - t0) }, r.value.bufs);
    } catch (e) { postMessage({ t: 'fail', id: job.id, why: String((e && e.stack) || e) }); }
    if (cache && ++ran > 5) for (const q of fresh.splice(0, 3)) cache.put(...q); // 여는 일이 끝난 뒤에 조금씩 적는다
    await breathe();
  }
  busy = false; if (cache) for (const q of fresh.splice(0)) cache.put(...q);
}
/** 이 일이 볼 길 그물의 네모(둘레 다섯 칸씩)를 적어 둔 데서 먼저 가져온다. 없는 것은 쓸 때 만들어진다 */
async function fetchTiles(job) {
  const at = job.kind === 'view' ? [(job.i + 0.5) * 1000, (job.j + 0.5) * 1000] : job.kind === 'build' ? [(job.i + 0.5) * 200, (job.j + 0.5) * 200] : null; if (!at) return; const p = Math.floor(at[0] / 2000), q = Math.floor(at[1] / 2000), key = p + ',' + q; if (fetched.has(key)) return; fetched.add(key);
  const have = new Set(gen.tiles()), W = []; for (let u = -2; u <= 2; u++) for (let v = -2; v <= 2; v++) if (!have.has((p + u) + ',' + (q + v))) W.push([p + u, q + v]); await Promise.all(W.map(async ([i, j]) => { const t = await cache.get(i, j); if (t) gen.putTile(i, j, t); }));
}
const fetched = new Set();
let onHand = null;
/** 네모들을 n덩어리로: 긴 쪽을 반씩 잘라 가서 덩어리마다 모여 있게 */
const split = (L, n) => { if (n < 2 || L.length < 2) return [L]; const ext = k => { const v = L.map(q => q[k]); return Math.max(...v) - Math.min(...v); }, k = ext(0) >= ext(1) ? 0 : 1, S = L.slice().sort((a, b) => a[k] - b[k] || a[1 - k] - b[1 - k]), h = n >> 1, m = Math.round((L.length * h) / n); return [...split(S.slice(0, m), h), ...split(S.slice(m), n - h)]; };
/** 처음 설 자리의 네모들. 적어 둔 것이 있으면 읽고, 없으면 도우미 n명(tilehand.js)과 나눠 만든다. 도우미는 화면 쪽이 띄워 준다(일꾼 안에서 일꾼을 띄우면 못 여는 브라우저가 있다). 도우미가 4초 넘게 말이 없으면 그만 기다린다(없는 것은 쓸 때 여기서 만들어진다) */
async function share({ list, n }) {
  const t0 = performance.now(), st = { 모두: list.length, 적어둔것: 0, 도우미: 0, 읽기ms: 0, ms: 0 }, left = []; let got = 0, want = 0, wake = null, late = false;
  await Promise.all(list.map(async ([i, j]) => { const t = cache ? await cache.get(i, j) : null; if (t) { gen.putTile(i, j, t); st.적어둔것++; } else left.push([i, j]); })); st.읽기ms = Math.round(performance.now() - t0);
  if (left.length > 3) {
    const P = split(left, Math.min(n + 1, left.length >> 1)), mine = P.pop(); for (const l of P) want += l.length;
    onHand = port => { if (!port) { late = true; wake?.(); return; } port.onmessage = ({ data: m }) => { if (m.end) { port.postMessage(0); return; } got++; if (m.t) { gen.putTile(m.i, m.j, m.t); fresh.push([m.i, m.j, m.t]); st.도우미++; } wake?.(); }; };
    if (want) postMessage({ t: 'want', lists: P }); for (const [i, j] of mine) { gen.tile(i, j); await breathe(); } st.여기서ms = Math.round(performance.now() - t0);
    while (got < want && !late) { const tm = setTimeout(() => { late = true; wake?.(); }, 4000); await new Promise(r => { wake = r; }); wake = null; clearTimeout(tm); }
  }
  st.ms = Math.round(performance.now() - t0); postMessage({ t: 'share', st });
}
async function init({ seed, has }) { const [w, c] = await Promise.all([openWorld(seed), openCache(bakedOf(seed))]); gen = w.gen; cache = c; gen.hook.tile = (i, j, t) => { if (c) fresh.push([i, j, t]); }; gen.hook.drop = () => fetched.clear(); /* 멀어져 비운 네모는 다시 올 때 적어 둔 데서 먼저 찾는다 */ B = makeBuilder({ gen, seed, has }); postMessage({ t: 'ready' }); pump(); }
globalThis.onmessage = ({ data: m }) => { if (m.t === 'init') init(m).catch(e => postMessage({ t: 'dead', why: String((e && e.stack) || e) })); else if (m.t === 'job' || m.t === 'tiles') { Q.push(m); if (B) pump(); } else if (m.t === 'hand') onHand?.(m.port); else if (m.t === 'drop') { const i = Q.findIndex(q => q.id === m.id); if (i >= 0) Q.splice(i, 1); } };
postMessage({ t: 'up' });
