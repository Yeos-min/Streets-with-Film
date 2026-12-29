// 「롤」(2026-12-16, 예오스: 한 롤을 다 찍으면 보관하는 것, 버리는 것, 새로 찍는 것이 없다). 사진을 서른여섯 장짜리 롤로(처음에는 30장이었다. 예오스: 필름은 평균 36장) 묶어 브라우저(IndexedDB)에 둔다. 새로고침해도 남는다.
// - 지금 롤(cur) 하나에 찍고, 새 롤을 넣으면 앞의 롤은 보관된다. 한 장을 버리면 그 번호가 비고, 지금 롤이면 그 칸을 다시 찍는다.
// - 저장소를 못 쓰면(비공개 창 등) 열려 있는 동안만 남는다.
export const MAX = 36;
const DB = 'dusk.photos', id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export class Rolls {
  constructor(change) { this.change = change; this.list = []; this.cur = this.make(); this.db = null; this.loaded = false; this.ready = this.load().catch(e => { this.memory = true; console.warn('[자동 촬영] 사진을 저장할 수 없어 이번에만 남는다:', e?.message || e); }).then(() => { this.loaded = true; this.change(); }); }
  make() { const r = { id: id(), no: 1 + Math.max(0, ...this.list.map(r => r.no)), at: Date.now(), done: false, shots: [] }; this.list.push(r); return r; }
  open() { return new Promise((ok, no) => { const q = indexedDB.open(DB, 1); q.onupgradeneeded = () => { q.result.createObjectStore('rolls', { keyPath: 'id' }); q.result.createObjectStore('shots', { keyPath: 'id' }).createIndex('roll', 'roll'); }; q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); q.onblocked = () => no(new Error('blocked')); }); }
  tx(stores, fn) { if (!this.db) return Promise.resolve(); return new Promise((ok, no) => { const t = this.db.transaction(stores, 'readwrite'); fn(...stores.map(s => t.objectStore(s))); t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error); }).catch(e => { this.full0 = e?.name === 'QuotaExceededError'; console.warn('[자동 촬영] 저장하지 못했다:', e?.message || e); }); }
  async load() {
    this.db = await this.open(); const all = s => new Promise((ok, no) => { const q = this.db.transaction(s).objectStore(s).getAll(); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }), [rs, ss] = await Promise.all([all('rolls'), all('shots')]);
    const got = rs.map(r => ({ ...r, shots: ss.filter(s => s.roll === r.id).sort((a, b) => a.n - b.n).map(s => ({ ...s, url: URL.createObjectURL(s.blob) })) })).filter(r => r.shots.length).sort((a, b) => a.no - b.no); if (!got.length) return;
    const live = got.filter(r => !r.done).pop(); for (const r of got) if (!r.done && r !== live) r.done = true; this.list = got; this.cur = live || this.make();
  }
  row(r) { const { shots, ...x } = r; return x; }
  get count() { return this.cur.shots.length; }
  get full() { return this.count >= MAX; }
  /** 지금 롤에서 다음에 찍힐 번호: 비어 있는 가장 앞 칸 */
  get next() { const u = new Set(this.cur.shots.map(s => s.n)); for (let n = 1; n <= MAX; n++) if (!u.has(n)) return n; return MAX; }
  add(canvas, meta, quality) {
    const r = this.cur, s = { id: id(), roll: r.id, n: this.next, at: Date.now(), w: canvas.width, h: canvas.height, meta, url: '' }; r.shots.push(s); r.shots.sort((a, b) => a.n - b.n);
    canvas.toBlob(b => { if (s.gone) return; if (!b) { r.shots = r.shots.filter(x => x !== s); console.warn('[자동 촬영] 사진을 만들지 못했다', s.n); return; } s.blob = b; s.url = URL.createObjectURL(b); const { url, ...row } = s; this.tx(['rolls', 'shots'], (R, S) => { R.put(this.row(r)); S.put(row); }); this.change(s); }, 'image/jpeg', quality); return s;
  }
  /** 새 롤을 넣는다. 지금 롤은 보관 */
  load2() { if (!this.count) return this.cur; const r = this.cur; r.done = true; this.tx(['rolls'], R => R.put(this.row(r))); this.cur = this.make(); this.change(); return this.cur; }
  drop(r) {
    for (const s of r.shots) { s.gone = true; if (s.url) URL.revokeObjectURL(s.url); } this.tx(['rolls', 'shots'], (R, S) => { R.delete(r.id); for (const s of r.shots) S.delete(s.id); });
    if (r === this.cur) Object.assign(r, { id: id(), at: Date.now(), shots: [] }); else this.list = this.list.filter(x => x !== r); this.change();
  }
  dropShot(r, s) { s.gone = true; r.shots = r.shots.filter(x => x !== s); if (s.url) URL.revokeObjectURL(s.url); const empty = !r.shots.length && r !== this.cur; this.tx(['rolls', 'shots'], (R, S) => { S.delete(s.id); if (empty) R.delete(r.id); }); if (empty) this.list = this.list.filter(x => x !== r); this.change(); }
}
