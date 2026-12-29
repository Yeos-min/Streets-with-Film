// 화면 쪽에서 일꾼(city/worker.js)에게 일을 맡기는 곳(2026-12-26). 일꾼을 못 띄우면 open이 null을 돌려주고, 도시는 예전처럼 화면 쪽에서 조금씩 만든다(?worker=0도).
import { CELL } from './builder.js';
const TILE = 2000; // world/tile.js T
const far9 = ([i, j], x, y) => Math.hypot(Math.max(i * 200 - x, 0, x - (i + 1) * 200), Math.max(j * 200 - y, 0, y - (j + 1) * 200)) + Math.hypot((i + 0.5) * 200 - x, (j + 0.5) * 200 - y) * 1e-3; // 구획까지의 거리(같으면 가운데가 가까운 것 먼저)
/** 여는 동안만 쓰는 도우미의 수: 코어 절반쯤에서 여덟까지. 폰은 메모리 때문에 하나. ?hands=0이면 없다 */
const handsN = () => { if (new URLSearchParams(location.search).get('hands') === '0') return 0; const n = Math.max(0, Math.min(8, Math.floor((navigator.hardwareConcurrency || 4) / 2) - 1)); return matchMedia('(pointer: coarse)').matches || (navigator.deviceMemory || 8) < 4 ? Math.min(1, n) : n; };
/** 여는 동안만 쓰는 「곁일꾼」의 수(2026-12-29, 최적화): 처음 설 자리의 구획(둘~넷)을 도시 일꾼 하나가 차례로 만들었고 그것이 여는 시간의 4분의 3이었다. 같은 일꾼을 하나 더 띄워 나눠 만든다.
 *  구획은 어느 일꾼이 어떤 차례로 만들어도 같다(시드 9 시작 자리 네 구획의 자료 지문으로 확인). 곁일꾼은 도시 자료를 한 벌 더 들므로 메모리가 넉넉한 컴퓨터에서만 띄우고, 맡은 일이 끝나면 바로 닫는다.
 *  컴퓨터: 코어 넷·메모리 8GB부터 하나. 폰: 없음(메모리). 둘·셋을 띄워도 더 빨라지지 않았다(일꾼마다 길 그물을 새로 다듬는 2초와 코드가 데워지는 시간이 든다. 예오스 컴퓨터에서 첫 구획까지 0: 13.4초, 1: 11.9초, 2: 11.8초, 3: 11.6초). ?aides=수로 바꿔 본다(0이면 없음, 많아야 셋) */
const aidesN = cells => { const q = new URLSearchParams(location.search).get('aides'), hc = navigator.hardwareConcurrency || 4, mem = navigator.deviceMemory || 8, phone = matchMedia('(pointer: coarse)').matches, n = q !== null ? +q || 0 : !phone && hc >= 4 && mem >= 8 ? 1 : 0; return Math.max(0, Math.min(n, cells - 1, 3)); };
export class CityPool {
  /** 일꾼을 띄운다. opt = { seed(도시 시드), has(builder.js) } */
  static async open(opt) {
    if (typeof Worker === 'undefined') return null; let w = null;
    try { w = new Worker(new URL('./worker.js', import.meta.url).href + (typeof location === 'undefined' ? '' : location.search), { type: 'module', name: 'city' }); } catch (e) { console.warn('[일꾼] 못 띄웠다:', e.message); return null; }
    const up = await new Promise(ok => { const no = why => { console.warn('[일꾼] 못 띄웠다:', why); ok(false); }, tm = setTimeout(() => no('대답이 없다'), 8000); w.onmessage = e => { if (e.data.t === 'up') { clearTimeout(tm); ok(true); } }; w.onerror = e => { clearTimeout(tm); no(e.message || '오류'); }; });
    if (!up) { w.terminate(); return null; } return new CityPool(w, opt);
  }
  constructor(w, opt) {
    this.w = w; this.id = 0; this.wait = new Map(); this.primed = new Map(); // primed: 도시를 다 차리기 전에 미리 맡긴 구획('i,j단계' → 약속)
    this.graphs = 0; this.dead = null; this.log = { 일: 0, ms: 0, 가장긴ms: 0, 뜬때: Math.round(performance.now()), 열린때: 0, 온때: [] }; // 온때: 처음 열 일이 끝난 때(여는 시간을 볼 때)
    w.onmessage = ({ data: m }) => { if (m.t === 'ready') { this.log.열린때 = Math.round(performance.now()); return; } if (m.t === 'dead') return this.fail(m.why); if (m.t === 'share') { this.log.네모 = m.st; if (m.st.적어둔것 === m.st.모두) this.aid(opt); /* 길 그물의 네모가 다 적혀 있을 때만: 없으면 곁일꾼마다 네모를 새로 만들어야 해서 도리어 늦다 */ return; } if (m.t === 'want') return this.help(m.lists, opt.seed); const q = this.wait.get(m.id); if (!q) return; this.wait.delete(m.id); if (m.t === 'fail') { console.error('[일꾼]', q.job.kind, JSON.stringify(q.job), m.why); q.no(new Error(m.why)); return; } this.graphs = m.n; if (this.log.온때.length < 10) this.log.온때.push([q.job.kind + (q.job.level || ''), Math.round(performance.now()), m.ms]); this.log.일++; this.log.ms += m.ms; this.log.가장긴ms = Math.max(this.log.가장긴ms, m.ms); q.ok(m.r); };
    w.onerror = e => this.fail(e.message || '오류'); w.postMessage({ t: 'init', ...opt });
  }
  /** 일 하나를 맡긴다 → 자료의 약속. job = { kind: 'build' | 'view' | 'tall', … } */
  ask(job) { return this.dead ? Promise.reject(new Error(this.dead)) : new Promise((ok, no) => { const id = ++this.id; this.wait.set(id, { ok, no, job }); this.w.postMessage({ t: 'job', id, ...job }); }); }
  /** 처음 설 자리 둘레를 미리 맡긴다(재질·모형을 읽는 동안 일꾼이 먼저 시작한다). cells = [[i, j]…] */
  prime(x, y, cells) { const i = Math.floor(x / CELL), j = Math.floor(y / CELL);
    { const Q = new Map(); for (const [a, b] of [[(i + 0.5) * CELL, (j + 0.5) * CELL], ...cells.map(([p, q]) => [(p + 0.5) * 200, (q + 0.5) * 200])]) for (let u = -2; u <= 2; u++) for (let v = -2; v <= 2; v++) { const p = Math.floor(a / TILE) + u, q = Math.floor(b / TILE) + v; Q.set(p + ',' + q, [p, q]); } this.w.postMessage({ t: 'tiles', list: [...Q.values()], n: handsN() }); } // 길 그물 하나는 둘레 다섯 칸씩의 네모를 본다
    this.first = { k: i + ',' + j, p: this.ask({ kind: 'view', i, j }) }; this.first.p.catch(() => {}); this.firsts = []; for (const [i, j] of cells.slice().sort((a, b) => far9(a, x, y) - far9(b, x, y))) { const p = this.ask({ kind: 'build', i, j, level: 'full' }); p.catch(() => {}); this.primed.set(i + ',' + j + 'full', p); this.firsts.push(this.id); } } // 가까운 구획부터
  /** 곁일꾼을 띄워 처음 구획의 일부를 넘긴다: 도시 일꾼의 줄에서 빼고(drop) 곁일꾼에게 맡긴다. 곁일꾼이 못 하면 도시 일꾼에게 되돌린다. 먼저 온 답을 쓴다 */
  aid(opt) {
    const F = this.firsts || [], n = this.dead ? 0 : aidesN(F.length); this.firsts = null; if (!n) return; this.log.곁일꾼 = n; const url = new URL('./worker.js', import.meta.url).href + location.search;
    for (let a = 0; a < n; a++) {
      const ids = F.filter((id, k) => k % (n + 1) === a + 1 && this.wait.has(id)); if (!ids.length) continue; let w = null, left = ids.length;
      let tm = 0; const end = () => { clearTimeout(tm); try { w?.terminate(); } catch (e) { /* 이미 닫힘 */ } w = null; }, back = () => { if (!w) return; for (const id of ids) { const q = this.wait.get(id); if (q && !q.back) { q.back = true; this.w.postMessage({ t: 'job', id, ...q.job }); } } end(); };
      try { w = new Worker(url, { type: 'module', name: 'city-aide' }); } catch (e) { continue; }
      for (const id of ids) this.w.postMessage({ t: 'drop', id });
      tm = setTimeout(back, 8000); // 못 뜨거나(8초) 말없이 멈추면(일 하나에 45초) 도시 일꾼에게 되돌린다
      w.onerror = back; w.onmessage = ({ data: m }) => {
        if (m.t === 'up') { w.postMessage({ t: 'init', ...opt }); for (const id of ids) { const q = this.wait.get(id); if (q) w.postMessage({ t: 'job', id, ...q.job }); else left--; } clearTimeout(tm); if (left <= 0) return end(); tm = setTimeout(back, 45000); return; }
        if (m.t === 'dead' || m.t === 'fail') return back(); if (m.t !== 'done') return;
        const q = this.wait.get(m.id); if (q) { this.wait.delete(m.id); if (this.log.온때.length < 10) this.log.온때.push(['곁:' + q.job.kind + (q.job.level || ''), Math.round(performance.now()), m.ms]); this.log.일++; q.ok(m.r); }
        clearTimeout(tm); if (--left <= 0) end(); else tm = setTimeout(back, 45000); };
    }
  }
  /** 길 그물의 네모를 나눠 만들 도우미를 덩어리마다 하나씩 띄우고, 도시 일꾼과 바로 이어 준다 */
  help(lists, s) { for (const list of lists) { const ch = new MessageChannel(); try { const h = new Worker(new URL('./tilehand.js', import.meta.url).href, { type: 'module', name: 'tile' }); h.onerror = () => this.w.postMessage({ t: 'hand' }); h.postMessage({ s, list, port: ch.port1 }, [ch.port1]); this.w.postMessage({ t: 'hand', port: ch.port2 }, [ch.port2]); } catch (e) { this.w.postMessage({ t: 'hand' }); return; } } }
  /** 맡긴 일 가운데 아직 안 끝난 구획의 수 */
  get building() { let n = 0; for (const q of this.wait.values()) if (q.job.kind === 'build') n++; return n; }
  fail(why) { if (this.dead) return; this.dead = why; console.error('[일꾼] 멈췄다. 화면 쪽에서 만든다:', why); this.w.terminate(); for (const q of this.wait.values()) q.no(new Error(why)); this.wait.clear(); this.onDead?.(); }
}
/** 차가 다니는 길과 건널목을 일꾼에게서 받아 둔다(1km 칸마다). 다음 칸이 오기 전에는 지금 칸을 그대로 쓴다: 칸마다 둘레를 넉넉히 담았다 */
export class RoadViews {
  /** netAt(i, j): 그 구획의 길 그물(화면에 있는 구획에서) */
  constructor(pool, netAt) { this.pool = pool; this.net = netAt; this.cells = new Map(); this.asked = new Map(); this.last = null; }
  need(i, j) { const k = i + ',' + j; if (this.cells.has(k)) return Promise.resolve(); if (!this.asked.has(k)) this.asked.set(k, (this.pool.first?.k === k ? this.pool.first.p : this.pool.ask({ kind: 'view', i, j })).then(r => { const key = q => q[0] + '_' + q[1]; r.get = q => r.N.get(key(q)); this.cells.set(k, r); this.last ||= r; if (this.cells.size > 9) this.cells.delete(this.cells.keys().next().value); }).finally(() => this.asked.delete(k))); return this.asked.get(k); }
  view(x, y) {
    const i = Math.floor(x / CELL), j = Math.floor(y / CELL), v = this.cells.get(i + ',' + j); if (v) this.last = v; else this.need(i, j).catch(() => {});
    const u = x - i * CELL, w = y - j * CELL, a = u < 250 ? -1 : u > CELL - 250 ? 1 : 0, b = w < 250 ? -1 : w > CELL - 250 ? 1 : 0; if (v && this.asked.size === 0) { if (a) this.need(i + a, j).catch(() => {}); if (b) this.need(i, j + b).catch(() => {}); } // 가장자리에 다가가면 옆 칸을 미리
    return this.last; }
  gates(x, y) { return this.view(x, y)?.gates || []; }
}
