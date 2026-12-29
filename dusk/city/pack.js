// 그래픽카드에 올릴 꼴로 줄여 담기(2026-12-26, 성능 점검 3-7: 정점 하나에 60바이트, 삼각형마다 점 셋을 따로 담아서 정점 자료만 490MB였다).
// - 네모(이어 넣은 삼각형 둘 a b c, a c d)는 점 넷과 번호 여섯으로 담는다. 점 수가 3분의 2가 된다.
// - 법선은 바이트(0.2도 어긋난다. 같은 벽의 조각들은 똑같이 어긋나므로 이음매가 안 생긴다). 건물 밑동 높이(aBase)는 색의 넷째 칸에 1/128m 단위로(-64~448m).
//   정점 하나 60 → 28바이트.
// - 색은 0~1을 16비트로. 정점마다 다른 수를 실은 색(복도 천장의 번진 빛, aLit < -8.5)은 256배 한 정수로 담고 셰이더가 되돌린다(citymats.js).
// - aRoom(가게 유리 너머의 방)은 그 유리에만 필요하다. 유리만 따로 담는다(split).
// - 자리는 구획 가운데(o)에서 잰다. 원점에서 수 km 떨어진 데서는 float 하나가 1mm씩 끊기고, 카메라 행렬을 곱하면 2~3mm씩 떨려서 창틀·간판처럼 붙은 면이 자글거렸다.
// - 올린 뒤에는 자바스크립트 쪽 배열을 버린다(같은 양이 메모리에 한 벌 더 남아 있었다).
import THREE from '../../src/three.js';

const EMPTY = { Float32Array: new Float32Array(0), Uint16Array: new Uint16Array(0), Uint32Array: new Uint32Array(0), Int16Array: new Int16Array(0), Int8Array: new Int8Array(0), Uint8Array: new Uint8Array(0) };
function drop() { this.array = EMPTY[this.array.constructor.name] || this.array; }
/** 올린 뒤 배열을 버리는 버퍼 */
export const buf = (a, s, norm = false) => { const b = new THREE.BufferAttribute(a, s, norm); b.onUploadCallback = drop; return b; };

const near = (a, i, j, e) => Math.abs(a[i] - a[j]) < e && Math.abs(a[i + 1] - a[j + 1]) < e && Math.abs(a[i + 2] - a[j + 2]) < e;
const same = (a, i, j, s) => { for (let k = 0; k < s; k++) if (a[i * s + k] !== a[j * s + k]) return false; return true; };
/**
 * B = 삼각형 묶음 { p 자리, n 법선, c 색, l aLit, b aBase? } (정점마다). ex = [[배열, 칸 수]…] 정점마다 더 있는 값.
 * use: 담을 삼각형만 고르는 함수(번호 → 참/거짓). cuts: 삼각형 번호의 목록 — 거기서 끊어 담고, 번호 배열의 어디인지를 at으로 돌려준다.
 * pr: 배열을 주면 네모·세모마다 [번호 배열의 시작, 첫 삼각형 번호]를 적는다(cellSort).
 * 돌려주는 것: { src 쓴 정점 번호, idx, at }
 */
export function quads(B, ex = [], use = null, cuts = null, pr = null) {
  const { p, n, c, l, b } = B, T = p.length / 9, src = [], idx = [], at = []; let k = 0, q = 0;
  const E = [...(c ? [[c, 3]] : []), ...(l ? [[l, 1]] : []), ...(b ? [[b, 1]] : []), ...ex];
  while (k < T) {
    while (cuts && q < cuts.length && cuts[q] <= k) { at.push(idx.length); q++; }
    if (use && !use(k)) { k++; continue; }
    const v = k * 3, m = src.length; if (pr) pr.push(idx.length, k);
    if (k + 1 < T && !(cuts && q < cuts.length && cuts[q] === k + 1) && (!use || use(k + 1)) && same(p, v, v + 3, 3) && same(p, v + 2, v + 4, 3) && (!n || (near(n, v * 3, v * 3 + 9, 1e-4) && near(n, v * 3 + 6, v * 3 + 12, 1e-4))) && E.every(([a, s]) => same(a, v, v + 3, s) && same(a, v + 2, v + 4, s))) {
      src.push(v, v + 1, v + 2, v + 5); idx.push(m, m + 1, m + 2, m, m + 2, m + 3); k += 2;
    } else { src.push(v, v + 1, v + 2); idx.push(m, m + 1, m + 2); k++; }
  }
  while (cuts && q < cuts.length) { at.push(idx.length); q++; }
  return { src, idx: src.length > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), at };
}
export const pickF = (a, s, src) => { const o = new Float32Array(src.length * s); let q = 0; for (let i = 0; i < src.length; i++) { const v = src[i] * s; for (let k = 0; k < s; k++) o[q++] = a[v + k]; } return o; };
/** 자리: o(구획 가운데의 세계 x, z)에서 잰다 */
export const pickP = (p, src, o) => { const a = new Float32Array(src.length * 3); for (let i = 0, q = 0; i < src.length; i++) { const v = src[i] * 3; a[q++] = p[v] - o[0]; a[q++] = p[v + 1]; a[q++] = p[v + 2] - o[1]; } return a; };
/** 색: 16비트 넷. 넷째 칸은 밑동 높이 b(없으면 1). l이 -8.5 밑이면 수 그대로 256배. 밑동 높이를 되돌리는 셰이더 글은 BASE_GLSL */
export const pickC = (c, l, src, b = null) => { const a = new Uint16Array(src.length * 4); for (let i = 0, q = 0; i < src.length; i++) { const v = src[i], k = l && l[v] < -8.5 ? 256 : 65535; for (let j = 0; j < 3; j++) a[q++] = Math.max(0, Math.min(65535, Math.round(c[v * 3 + j] * k))); a[q++] = b ? Math.max(0, Math.min(65535, Math.round((b[v] + 64) * 128))) : 65535; } return a; };
/** 정점 셰이더에서 밑동 높이: 줄여 담은 메시는 색의 넷째 칸, 아니면 aBase */
export const BASE_GLSL = `
#ifdef USE_COLOR_ALPHA
  float base0 = color.a * 511.9921875 - 64.0;
#else
  float base0 = aBase;
#endif
`;
/** 법선: 바이트 넷. 넷째 칸은 가게의 시간표 번호(life.js. hrs: 번호가 바뀐 자리 [첫 정점, 번호]…, src는 작은 것부터) */
export const pickN = (n, src, hrs = null) => { const a = new Int8Array(src.length * 4); let q = 0, h = 0; for (let i = 0; i < src.length; i++) { for (let k = 0; k < 3; k++) a[i * 4 + k] = Math.round(Math.max(-1, Math.min(1, n[src[i] * 3 + k])) * 127); if (hrs && hrs.length) { while (q < hrs.length && hrs[q][0] <= src[i]) h = hrs[q++][1]; a[i * 4 + 3] = h; } } return a; };
/** 메시 자료(그대로 다른 줄(worker)에 넘길 수 있다) → 지오메트리. A = { at: { 이름: [배열, 칸 수, 0~1로 읽기] }, idx, o, box: [가운데 x, y, z, 반지름] } */
export function geometryOf(A) { // A.inst: 인스턴스 수(있으면 인스턴스 지오메트리). 값의 넷째 칸이 참이면 인스턴스마다 하나(farbuild.js packSplit)
  const g = A.inst !== undefined ? new THREE.InstancedBufferGeometry() : new THREE.BufferGeometry(); if (A.inst !== undefined) g.instanceCount = A.inst;
  for (const [k, [a, s, norm, per]] of Object.entries(A.at)) if (k === 'normal' && s === 4) { const ib = per ? new THREE.InstancedInterleavedBuffer(a, 4, 1) : new THREE.InterleavedBuffer(a, 4); ib.onUploadCallback = drop; g.setAttribute('normal', new THREE.InterleavedBufferAttribute(ib, 3, 0, true)); g.setAttribute('aHr', new THREE.InterleavedBufferAttribute(ib, 1, 3, false)); } /* 넷째 칸(시간표 번호)을 aHr로 읽는다. 버퍼는 하나다 */ else if (per) { const q = new THREE.InstancedBufferAttribute(a, s, !!norm); q.onUploadCallback = drop; g.setAttribute(k, q); } else g.setAttribute(k, buf(a, s, !!norm)); if (A.idx) g.setIndex(buf(A.idx, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(A.box[0], A.box[1], A.box[2]), A.box[3]); return g;
}
/** 둘레 공 */
export function sphere(p) { if (!p.length) return [0, 0, 0, 0]; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < p.length; i += 3) { const x = p[i], y = p[i + 1], z = p[i + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; } const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2; let r = 0; for (let i = 0; i < p.length; i += 3) { const a = p[i] - cx, b = p[i + 1] - cy, c = p[i + 2] - cz, d = a * a + b * b + c * c; if (d > r) r = d; } return [cx, cy, cz, Math.sqrt(r)]; }
/** 길가 시설을 칸(50m)과 굵기 차례로 다시 늘어놓는다(2026-12-26, 성능 점검 3-6): 그릴 때 화면 밖의 칸과, 멀어서 반 화소도 안 되는 가는 것을 뺀다(city/blocklod.js).
 *  열쇠 = 굵기 등급(terrain.js GRADE: 0 굵은 것, 1 8cm 밑, 2 3cm 밑) × 16 + 칸(이웃한 칸끼리 이어지게 Z 차례). at: 열쇠마다 번호 배열의 시작(끝 하나 더), box: 열쇠마다 세계 좌표 x0 x1 y0 y1 z0 z1 */
export const CELLN = 4, CELLM = 50;
function cellSort(q, P, o, pr, tk) {
  const n = pr.length / 2, K = new Uint8Array(n), cnt = new Uint32Array(3 * 16 + 1), box = new Float32Array(3 * 16 * 6), ix = q.idx, end = i => (i + 1 < n ? pr[i * 2 + 2] : ix.length), c4 = v => Math.max(0, Math.min(3, Math.floor(v / CELLM + 2)));
  for (let k = 0; k < 48; k++) for (let a = 0; a < 6; a++) box[k * 6 + a] = a & 1 ? -1e9 : 1e9;
  for (let i = 0; i < n; i++) { const s = pr[i * 2], e = end(i); let x = 0, z = 0; for (let j = s; j < e; j++) { x += P[ix[j] * 3]; z += P[ix[j] * 3 + 2]; } const cx = c4(x / (e - s)), cz = c4(z / (e - s)), k = (tk ? tk[pr[i * 2 + 1]] : 0) * 16 + (cx & 1) + (cz & 1) * 2 + (cx >> 1) * 4 + (cz >> 1) * 8; K[i] = k; cnt[k + 1] += e - s;
    for (let j = s; j < e; j++) { const v = ix[j] * 3, b = k * 6; for (let a = 0; a < 3; a++) { const w = P[v + a] + (a === 0 ? o[0] : a === 2 ? o[1] : 0); if (w < box[b + a * 2]) box[b + a * 2] = w; if (w > box[b + a * 2 + 1]) box[b + a * 2 + 1] = w; } } }
  for (let k = 0; k < 48; k++) cnt[k + 1] += cnt[k]; const at = cnt.slice(), out = new ix.constructor(ix.length), pos = cnt; for (let i = 0; i < n; i++) { const k = K[i], e = end(i); for (let j = pr[i * 2]; j < e; j++) out[pos[k]++] = ix[j]; }
  q.idx = out; return { at, box };
}
/** LBatch 하나를 담는다. cells: 칸과 굵기 차례로(cellSort). room: 정점마다 aRoom(rooms.js roomsOf). 있으면 그 유리만 glass로 따로 */
export function pack(B, o = [0, 0], { ex = [], names = [], cuts = null, room = null, base = true, cells = false } = {}) {
  const make = (use, cut, r) => { const pr = cells ? [] : null, q = quads(B, r ? [...ex, [r, 4]] : ex, use, cut, pr), P = pickP(B.p, q.src, o), cs = cells ? cellSort(q, P, o, pr, B.tk) : null, at = { position: [P, 3], normal: [pickN(B.n, q.src, B.hrs), 4, true], color: [pickC(B.c, B.l, q.src, base ? B.b : null), 4, true], aLit: [pickF(B.l, 1, q.src), 1] }; ex.forEach(([a, s], i) => { at[names[i]] = [pickF(a, s, q.src), s]; }); if (r) at.aRoom = [pickF(r, 4, q.src), 4]; return { at, idx: q.idx, o, box: sphere(P), cuts: q.at, ...(cs ? { cells: cs } : {}) }; };
  if (!room) return make(null, cuts, null);
  const has = k => B.l[k * 3] >= 1 && B.l[k * 3] < 3, out = make(k => !has(k), cuts, null); let any = false; for (let k = 0; k * 3 < B.l.length; k++) if (has(k)) { any = true; break; } if (any) out.glass = make(has, cuts, room); return out;
}
/** 자리에 놓인 메시. o만큼 옮겨 놓는다 */
export function place(m, o) { m.position.set(o[0], 0, o[1]); m.updateMatrix(); m.matrixAutoUpdate = false; m.castShadow = m.receiveShadow = false; return m; }
/** 이미 만든 메시(세계 좌표)를 o에서 잰 자리로 옮긴다. 붙은 메시(간판이 벽에 비춘 빛)도 같이 */
export function localize(m, o) { const f = q => { const a = q.geometry?.attributes.position; if (!a || q.isInstancedMesh || !(a.array instanceof Float32Array)) return false; for (let i = 0; i < a.array.length; i += 3) { a.array[i] -= o[0]; a.array[i + 2] -= o[1]; } q.geometry.boundingSphere = null; q.geometry.boundingBox = null; return true; }; if (!f(m)) return m; for (const c of m.children) f(c); return place(m, o); }
/** 지오메트리의 삼각형을 세계 좌표로 하나씩(검사용): f(ax, ay, az, bx, …, 첫 정점 번호) */
export function eachTri(m, f) { const g = m.geometry || m, p = g.attributes.position.array, ix = g.index?.array, ox = m.position ? m.position.x : 0, oz = m.position ? m.position.z : 0, n = ix ? ix.length : p.length / 3; for (let k = 0; k < n; k += 3) { const i = (ix ? ix[k] : k) * 3, j = (ix ? ix[k + 1] : k + 1) * 3, q = (ix ? ix[k + 2] : k + 2) * 3; f(p[i] + ox, p[i + 1], p[i + 2] + oz, p[j] + ox, p[j + 1], p[j + 2] + oz, p[q] + ox, p[q + 1], p[q + 2] + oz, i / 3); } }
/** 그림에서 오려 붙이는 판들(간판·글): 자리 p, 그림 자리 uv, 밝기 c → 넘길 수 있는 자료 */
export function sheetData(q, o) { const P = new Float32Array(q.p); for (let i = 0; i < P.length; i += 3) { P[i] -= o[0]; P[i + 2] -= o[1]; } return { at: { position: [P, 3], uv: [new Float32Array(q.uv), 2], color: [new Float32Array(q.c), 3] }, idx: null, o, box: sphere(P) }; }
/** 메시 자료 안의 배열들의 버퍼(일꾼이 화면 쪽으로 넘길 때 베끼지 않고 건네는 것) */
export function buffersOf(v, out = new Set()) { if (!v || typeof v !== 'object') return out; if (ArrayBuffer.isView(v)) { out.add(v.buffer); return out; } if (typeof v[0] === 'number' || v instanceof Map || v instanceof Set) return out; for (const k in v) buffersOf(v[k], out); return out; }
