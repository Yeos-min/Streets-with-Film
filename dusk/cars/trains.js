// 열차의 움직임(2026-12-24, 예오스: 전철쪽 작업은 언제 할껀데). 그리는 것은 trainview.js. three.js를 안 쓴다(화면 없는 시험도 같은 코드).
// 편성 하나가 노선의 두 끝 사이를 오간다. 자리는 시각만으로 정해진다: 어디서 언제 봐도 같은 시각이면 같은 자리다(기억할 것이 없다). 근거와 수: 조사/2026-12-24_열차.md
//   선로 둘이 한 짝(m = 0이 가장 안쪽)이고 짝마다 따로 다닌다. 좌측통행: 선로 번호가 커지는 쪽(+)으로 갈 때 가운데에서 왼쪽 궤도
//   승강장이 닿는 궤도의 열차만 그 역에 선다(roads/station.js trackPlan과 같은 규칙). 끝 역에서는 서 있다가 되돌아 나오며 건넘선으로 궤도를 바꾼다
import { noTrain } from '../life.js';
export const TR = { car: 20, a: 0.75, b: 0.85, dwell: [24, 34], turn: 80, warn: 24, down: 6, up: 4 }; // 한 칸 길이, 가속·감속(m/s²), 서 있는 시간, 끝 역에서 서 있는 시간, 건널목이 열차보다 먼저 울리는 시간, 차단기가 내려오고 오르는 시간(초)
const LINE = ['#1f6fb5', '#d8472b', '#2f8f4e', '#e08a1e', '#7a4fa3', '#c23a63', '#168c93', '#8a6a2f']; // 노선 색(city/world/stations.js와 같은 차례)
const mod = (a, b) => ((a % b) + b) % b;
/** 역에서 역까지 d(m)를 최고 v로: { T, s(t), t(s) } */
function hop(d, v) { const { a, b } = TR; let ta = v / a, tb = v / b, da = (v * ta) / 2, db = (v * tb) / 2; if (da + db > d) { v = Math.sqrt((2 * d * a * b) / (a + b)); ta = v / a; tb = v / b; da = (v * ta) / 2; db = (v * tb) / 2; } const tc = (d - da - db) / v, T = ta + tc + tb;
  return { T, d, s: t => (t <= 0 ? 0 : t < ta ? (a * t * t) / 2 : t < ta + tc ? da + v * (t - ta) : t < T ? d - (b * (T - t) ** 2) / 2 : d), v: t => (t <= 0 || t >= T ? 0 : t < ta ? a * t : t < ta + tc ? v : b * (T - t)), t: s => (s <= 0 ? 0 : s < da ? Math.sqrt((2 * s) / a) : s < d - db ? ta + (s - da) / v : s < d ? T - Math.sqrt((2 * (d - s)) / b) : T) }; }
export class Trains {
  /** gen: 새 도시(worldgen.js) */
  constructor(gen) { this.C = gen.C; this.V = gen.V; this.gen = gen; this.L = new Map(); this.X = new Map(); this.rows = new Map(); }
  /** 구획이 바뀌면: 그려진 선로들의 자리를 다시 모은다(그리기 trainview.js와 타기 player/ride.js가 같이 쓴다) */
  setRows(ds) { this.rows.clear(); this.wide = new Map(); for (const d of ds.values()) { for (const q of d.data?.trk || []) { let a = this.rows.get(q[0]); if (!a) this.rows.set(q[0], (a = [])); a.push(q); } for (const q of d.data?.wideDoors || []) this.wide.set(q[0] + '|' + q[1] + '|' + q[2], q); }
    // 한 줄로 이어지는 두 노선(역에서 한 노선이 끝나고 다음 노선이 시작한다): 끝 역에 선 열차의 반이 그 너머에 걸치므로 이웃 노선의 자리를 220m 이어 붙인다(2026-12-29: 松町에서 열차가 반쪽만 보였다)
    const own = new Map([...this.rows].map(([i, a]) => [i, a.slice()])); for (const [i, a] of this.rows) for (const { e, j, f } of this.joints(i)) { const L = e ? this.V.len(i) : 0, Lj = this.V.len(j); for (const q of own.get(j) || []) { const lo = f ? Lj - q[8] : q[1]; if (lo > 220) continue; const same = e ? !f : !!f, at = s => (e ? L + (f ? Lj - s : s) : f ? s - Lj : -s); if (same) a.push([q[0], at(q[1]), ...q.slice(2, 8), at(q[8]), ...q.slice(9)]); else { const o = v => v.map(z => -z).reverse(); a.push([q[0], at(q[8]), q[9], q[10], q[11], -q[12], -q[13], o(q[14]), at(q[1]), q[2], q[3], q[4], -q[5], -q[6], o(q[7])]); } } }
    for (const a of this.rows.values()) a.sort((p, q) => p[1] - q[1]); }
  /** 노선 i의 끝(e 1 끝, 0 처음)에 곧게 이어지는 노선들: { e, j, f(그 노선의 끝 1, 처음 0) } */
  joints(i) { this.jt ||= new Map(); let o = this.jt.get(i); if (o) return o; o = []; this.jt.set(i, o); const V = this.V; if (!this.C.railsAt) return o; /* 지하철(sub/world.js) */ for (const e of [0, 1]) { const p = V.at(i, e ? V.len(i) : 0); for (const j of this.C.railsAt(p[0], p[1], 2)) if (j !== i) for (const f of [0, 1]) { const q = V.at(j, f ? V.len(j) : 0); if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 2 && (q[2] * p[2] + q[3] * p[3]) * (e === f ? -1 : 1) > 0.9) o.push({ e, j, f }); } } return o; }
  /** 자리 (x, y)를 노선 i에: [떨어진 거리, 자리 s]. 이어지는 노선이 있는 끝에서는 끝 너머도 잰다 */
  along(i, x, y) { const z = this.V.proj(i, x, y), L = this.V.len(i), e = z && z[1] < 0.01 ? 0 : z && z[1] > L - 0.01 ? 1 : -1; if (z && e < 0) return z; for (const k of this.joints(i)) { if (e >= 0 && k.e !== e) continue; const p = this.V.at(i, k.e ? L : 0), a = (x - p[0]) * p[2] + (y - p[1]) * p[3], b = Math.abs((x - p[0]) * -p[3] + (y - p[1]) * p[2]); if (k.e ? a > 0 && a < 230 : a < 0 && a > -230) return [b, (k.e ? L : 0) + a]; } return z; }
  /** 자리 s, 궤도 k0→k1의 사이 f(건넘선) → [동, 레일 높이, 북, 궤도 수] 또는 null */
  spot(a, s, k0, k1, f) { let lo = 0, hi = a.length - 1; if (hi < 0 || s < a[0][1] || s > a[hi][8]) return null; while (lo < hi) { const m = (lo + hi + 1) >> 1; a[m][1] <= s ? (lo = m) : (hi = m - 1); } const q = a[lo]; if (s > q[8] + 0.6) return null; const u = Math.max(0, Math.min(1, (s - q[1]) / (q[8] - q[1] || 1))), n = q[7].length, z = (o, k) => o[Math.max(0, Math.min(n - 1, k))], A = z(q[7], k0) + (z(q[7], k1) - z(q[7], k0)) * f, B = z(q[14], k0) + (z(q[14], k1) - z(q[14], k0)) * f, x0 = q[2] + q[5] * A, y0 = q[3] + q[6] * A, x1 = q[9] + q[12] * B, y1 = q[10] + q[13] * B; return [x0 + (x1 - x0) * u, q[4] + (q[11] - q[4]) * u, y0 + (y1 - y0) * u, n]; }
  /** 편성 q의 c번째 칸의 두 대차 자리 [A(s-6.9), B(s+6.9)] 또는 null(선로가 아직 안 그려졌다) */
  bogies(a, q, L, c) { const s = q.c + (L.half - TR.car / 2 - c * TR.car), at = e => { const p0 = this.spot(a, s + e, 0, 0, 0); if (!p0) return null; const n = p0[3], h = n / 2, m = Math.min(q.m, h - 1); if (q.m > h - 1 || n < 2) return n < 2 ? p0 : null; const own = q.dir > 0 ? h + m : h - 1 - m, opp = q.dir > 0 ? h - 1 - m : h + m; return this.spot(a, s + e, opp, own, q.side); }, A = at(-6.9), B = at(6.9); return A && B ? [A, B] : null; }
  /** 칸의 좌표계: 가운데 (x, y), 레일 높이 z, 앞쪽 u(= 차체 모형의 +x), 기울기, 문이 열리는 쪽 side(차체의 오른쪽 +1). flip: 뒤집어 놓은 맨 끝 칸 */
  frameOf(q, L, c, [A, B]) { const flip = c === L.N - 1, p = flip ? B : A, r = flip ? A : B, dx = r[0] - p[0], dy = r[2] - p[2], l = Math.hypot(dx, dy) || 1, fwd = (q.dir > 0) === !flip, [pf, both] = this.doors(L, q, c); return { x: (A[0] + B[0]) / 2, y: (A[2] + B[2]) / 2, z: (A[1] + B[1]) / 2, u: [dx / l, dy / l], g: (r[1] - p[1]) / l, flip, fwd, lead: c === 0 || flip, side: pf * (fwd ? 1 : -1), both, door: q.door, v: q.v }; }
  /** 노선 i의 시간표 */
  line(i) {
    let o = this.L.get(i); if (o) return o; const C = this.C, len = this.V.len(i), hu = (k, z = 0) => C.hu('trn', i, k * 100 + z), st = this.gen.stops(i), tr = Math.max(...C.rail[i].tr.map(q => (Array.isArray(q) ? q[1] : q))), pairs = [];
    const J = [0, 1].map(e => !this.C.railsAt || this.joints(i).some(k => k.e === e)); /* 그 끝에서 다른 노선으로 곧게 이어지나: 건너편 궤도는 그 노선의 열차가 쓴다. 지하철은 전처럼 */
    const lineCol = LINE[Math.floor(C.hu('stl', i) * LINE.length)], N = tr > 2 ? 7 : hu(1) < 0.55 ? 6 : hu(1) < 0.85 ? 5 : 4, half = (N * TR.car) / 2;
    for (let m = 0; m < Math.max(1, tr / 2); m++) {
      // 이 짝의 궤도가 이어진 가장 긴 구간. 노선 가운데서 궤도가 줄면 그 앞 역에서 되돌아 나온다
      const R = C.rail[i].tr.map((q, k, A) => [q[0], k + 1 < A.length ? A[k + 1][0] : len, q[1]]), run9 = []; for (const [a, b, n] of R) { if (n < 2 * m + 2 && !(m === 0)) { run9.push(null); continue; } const z = run9[run9.length - 1]; if (z) z[1] = b; else run9.push([a, b]); } const w = run9.filter(Boolean).sort((a, b) => b[1] - b[0] - a[1] + a[0])[0]; if (!w) continue; const inn = st.filter(q => q.s > w[0] + 90 && q.s < w[1] - 90); if (m && inn.length < 2 && (w[0] > 0 || w[1] < len)) continue;
      const ends = [w[0] > 0 ? inn[0].s : st.length && st[0].s < 160 ? st[0].s : -half - 5, w[1] < len ? inn[inn.length - 1].s : st.length && len - st[st.length - 1].s < 160 ? st[st.length - 1].s : len + half + 5];
      const here = q => { const n = q.tr || tr; if (n <= 2) return true; return q.low || q.xf ? m === n / 2 - 1 : m === 0; }, P = [ends[0], ...st.filter(q => q.s > ends[0] + 60 && q.s < ends[1] - 60 && here(q)).map(q => q.s), ends[1]];
      const v = (tr > 2 ? 24 : 20) + 3 * hu(2, m), E = [], H = Math.round((tr > 2 ? 200 : 215) + 90 * hu(3, m)); let t = 0; // E: { t0, t1, s0, d(방향), h } 달리는 토막. 사이는 서 있는 시간
      const run = (A, dir) => { for (let k = 1; k < A.length; k++) { const h = hop(Math.abs(A[k] - A[k - 1]), v); E.push({ t0: t, t1: t + h.T, s0: A[k - 1], dir, h, last: k === A.length - 1, first: k === 1, fa: !J[dir > 0 ? 0 : 1], la: !J[dir > 0 ? 1 : 0] /* 떠나는 끝·닿는 끝에서 두 궤도를 번갈아 쓰나 */ }); t += h.T; if (k < A.length - 1) t += TR.dwell[0] + (TR.dwell[1] - TR.dwell[0]) * hu(4, m * 1000 + k + (dir > 0 ? 0 : 500)); } };
      run(P, 1); t += TR.turn; run(P.slice().reverse(), -1); const T = Math.ceil((t + TR.turn) / H) * H; pairs.push({ m, H, T, n: Math.round(T / H), off: hu(5, m) * H, E, v });
    }
    this.L.set(i, (o = { i, len, N, half, pairs, col: lineCol, look: Math.floor(hu(6) * 100) / 100, tr })); return o; }
  /** 노선 i, 짝 p의 j번째 편성이 시각 t에 있는 자리: { c 가운데, dir, v, door 0~1, side: 건넘선에서 궤도를 옮긴 몫(1 = 제 궤도) } */
  state(L, p, j, t) {
    const alt = j & 1 /* 끝 역에서는 편성마다 번갈아 두 궤도에 든다(2026-12-29: 늘 한쪽 궤도만 써서 큰 종점의 승강장 반이 비어 있었다). 들어올 때 건너는 편성은 나갈 때 곧게 나간다 */, u = mod(t + p.off + j * p.H, p.T), E = p.E; let a = 0, b = E.length - 1; while (a < b) { const m = (a + b + 1) >> 1; E[m].t0 <= u ? (a = m) : (b = m - 1); } const e = E[a];
    if (u < e.t1) { const q = e.h.s(u - e.t0); return { c: e.s0 + e.dir * q, dir: e.dir, v: e.h.v(u - e.t0), door: 0, side: e.first && !(alt && e.fa) ? Math.min(1, Math.max(0, (q - 90) / 90)) : e.last && alt && e.la ? 1 - Math.min(1, Math.max(0, (q - e.h.d + 200) / 90)) : 1 }; }
    const w = u - e.t1, nx = E[a + 1], left = (nx ? nx.t0 : p.T + E[0].t0) - u, turned = e.last && left < TR.turn * 0.5; /* 끝 역: 반쯤 지나면 앞뒤가 바뀐다 */ return { c: e.s0 + e.dir * e.h.d, dir: turned ? -e.dir : e.dir, v: 0, door: Math.max(0, Math.min(1, (w - 1.2) / 1.6, (left - 2.5) / 1.6)), side: e.last && alt && e.la ? (turned ? 1 : 0) : turned ? 0 : 1 }; }
  /** 소리가 묻는 것(sound90.js). s: 내 앞의 자리. 달리는 중이면 { run, to 설 때까지, from 떠난 지, by 가운데가 s를 지날 때까지(지났으면 음수, 이 토막에 없으면 null), start, end, dir }, 서 있으면 { w 선 지, left 떠날 때까지, end } */
  clock(L, p, j, t, s) { const u = mod(t + p.off + j * p.H, p.T), E = p.E; let a = 0, b = E.length - 1; while (a < b) { const m = (a + b + 1) >> 1; E[m].t0 <= u ? (a = m) : (b = m - 1); } const e = E[a], nx = E[a + 1], q = (s - e.s0) * e.dir, end = e.s0 + e.dir * e.h.d; return u < e.t1 ? { run: 1, to: e.t1 - u, from: u - e.t0, by: q >= 0 && q <= e.h.d ? e.t0 + e.h.t(q) - u : null, start: e.s0, end, dir: e.dir } : { run: 0, w: u - e.t1, left: (nx ? nx.t0 : p.T + E[0].t0) - u, end }; }
  /** 서 있는 편성 q의 c번째 칸의 문: [가는 쪽에서 본 승강장(왼쪽 -1, 오른쪽 1, 없으면 0), 양쪽 다 여나(넓은 승강장 roads/wideplat.js가 이 칸의 바깥쪽에도 있다)]. 끝 역에서 앞뒤가 바뀐 뒤(side 0)에는 건너편 궤도에 있으므로 쪽이 뒤집힌다(2026-12-29: 그때 문이 벽 쪽에서 열렸다) */
  doors(L, q, c) { const b = this.plat(L, q.m, q.c); if (!b) return [0, false]; const opp = q.side < 0.5, z = L.st.find(z => Math.abs(z.s - q.c) < 4), w = z && z.tr === 2 && q.m === 0 && this.wide?.get(L.i + '|' + z.key + '|' + (opp ? -q.dir : q.dir)), s = q.c + (L.half - TR.car / 2 - c * TR.car), pz = z && this.wide?.get(L.i + '|' + z.key + '|ps'); if (pz && (s - 7.9 < pz[3] || s + 7.9 > pz[4])) return [0, false]; /* 승강장보다 긴 편성(건널목에 잘린 승강장): 벗어난 칸은 문을 안 연다. 실제로도 짧은 역에서는 문을 가려 연다(ドアカット) */ return [opp ? -b : b, !!(w && w[3] < s - 8 && w[4] > s + 8)]; }
  /** 가는 쪽에서 본 승강장: 왼쪽 -1, 오른쪽 1 (roads/station.js trackPlan과 같은 규칙) */
  plat(L, m, c) { L.st ||= this.gen.stops(L.i); let q = null; for (const z of L.st) if (Math.abs(z.s - c) < 4) q = z; if (!q) return 0; const n = q.tr, sd = q.low || q.xf || n < 2; if (n > 2 && m !== (sd ? n / 2 - 1 : 0)) return 0; /* 네 줄·여섯 줄 역에서 승강장에 안 닿는 궤도(끝 역에서 돌려 세운 편성): 문을 안 연다(2026-12-29: 선로 위 허공으로 문이 열려 있었다) */ return sd ? -1 : 1; }
  /** 노선 L의 자리 s가 역의 등불 밑인 몫(0~1): 승강장 지붕이 있는 역 가운데 ±75m */
  lampAt(L, s) { if (!this.C.railsAt) return 0; L.st ||= this.gen.stops(L.i); let m = 0; for (const z of L.st) { const d = Math.abs(z.s - s); if (d < 82) m = Math.max(m, Math.min(1, (82 - d) / 14)); } return m; }
  /** 막차 뒤부터 첫차 앞까지(life.js noTrain)는 없는 편성인가. 2026-12-28. 내 둘레를 지나는 시각으로 정한다: 보고 있던 열차가 사라지거나 눈앞에 갑자기 나타나지 않는다. clockH(dt): 지금부터 dt초 뒤의 시(0~24). 안 넣으면(화면 없는 시험) 늘 다닌다 */
  gone(L, p, j, t) {
    if (!this.clockH || !this.me) return false; const id = L.i * 1000 + p.m * 100 + j; this.gn ||= new Map(); const o = this.gn.get(id); if (o && Math.abs(t - o.t) < 6) { o.t = t; return o.k; }
    const s = this.V.proj(L.i, this.me[0], this.me[1])?.[1], u = mod(t + p.off + j * p.H, p.T); let b = 1e9; if (s !== undefined) for (const e of p.E) { const q = (s - e.s0) * e.dir; if (q < 0 || q > e.h.d) continue; const d = mod(e.t0 + e.h.t(q) - u + 90, p.T) - 90; if (d < b) b = d; }
    const k = noTrain(this.clockH(b < p.T ? b : 0)); this.gn.set(id, { k, t }); return k; }
  /** 편성의 종류: 'C' 통근 전철, 'S' 침대차. 가장 안쪽 짝(급행)이 다니는 긴 노선에서, 내 가까운 역에 밤 9시쯤부터 처음 오는 편성이 침대차다(방향마다 하룻밤에 하나).
   *  내가 보고 있는 동안에는 바뀌지 않는다. clockM(dt): 지금부터 dt초 뒤의 하루 시각(분, daynight.js). me: 내 자리. force: 시험용으로 모두 침대차 */
  kindOf(L, p, j, t) {
    if (p.m !== 0 || L.tr < 4 || L.len < 12000) return 'C'; const id = L.i * 1000 + j; this.kd ||= new Map(); const o = this.kd.get(id); if (o && Math.abs(t - o.t) < 6) { o.t = t; return o.k; } let k = 'C';
    if (this.force) k = 'S'; else if (this.clockM && this.me) { L.st ||= this.gen.stops(L.i); const s = this.V.proj(L.i, this.me[0], this.me[1])?.[1]; let q = null; for (const z of L.st) if (s !== undefined && (!q || Math.abs(z.s - s) < Math.abs(q.s - s))) q = z; if (q) { const u = mod(t + p.off + j * p.H, p.T); let b = 1e9; for (const e of p.E) if (Math.abs(e.s0 + e.dir * e.h.d - q.s) < 2) { const d = mod(e.t1 - u + 90, p.T) - 90; if (d < b) b = d; } if (b < p.T) { const m = this.clockM(b); if (m >= 4.3 && m < 4.3 + p.H / 60) k = 'S'; } } }
    this.kd.set(id, { k, t }); return k; }
  /** 가운데가 [s0, s1] 안에 있는 편성들 */
  near(i, s0, s1, t) { const L = this.line(i), o = []; for (const p of L.pairs) for (let j = 0; j < p.n; j++) { const q = this.state(L, p, j, t); if (q.c > s0 && q.c < s1 && !this.gone(L, p, j, t)) o.push({ ...q, L, m: p.m, id: i * 1000 + p.m * 100 + j, kind: this.kindOf(L, p, j, t) }); } return o; }
  /** 노선 i의 자리 s에 있는 건널목: { on 울리는 중, arm 0(들림)~1(내려옴) } */
  gate(i, s, t) {
    const key = i + '|' + Math.round(s); let G = this.X.get(key);
    if (!G) { const L = this.line(i), R = L.half + 9; G = []; for (const p of L.pairs) for (const dir of [1, -1]) { const at = x => { for (const e of p.E) { if (e.dir !== dir) continue; const q = (x - e.s0) * dir; if (q >= -1e-6 && q <= e.h.d) return e.t0 + e.h.t(q); } return null; }, a = at(s - dir * R), b = at(s + dir * R); if (a === null && b === null) continue; const t1 = b ?? a + 30, t0 = (a ?? b - 30) - TR.warn; G.push([t0, Math.max(t1, t0 + TR.warn), p]); } this.X.set(key, G); }
    let on = false, arm = 0; for (const [a, b, p] of G) { const x = mod(t + p.off - a, p.H), w = b - a; if (this.clockH && this.gone(this.line(i), p, mod(Math.round((a + x - t - p.off) / p.H), p.n), t)) continue; /* 울리게 하는 편성이 막차 뒤의 것이면 안 울린다 */ if (w >= p.H || x < w) { on = true; arm = Math.max(arm, w >= p.H ? 1 : Math.max(Math.min(1, (x - 4) / TR.down), 1 - (x + p.H - w) / TR.up)); } else arm = Math.max(arm, 1 - (x - w) / TR.up); } return { on, arm: Math.max(0, Math.min(1, arm)) }; }
  /** 내 둘레의 건널목들(타일 하나마다 한 번 고른다): [{ x, y, i, s, w, half, u(선로 방향) }] */
  gates(x, y) { if (this.gen.remote) return this.gen.remote.gates(x, y); const T = 2000, k = Math.floor(x / T) + ',' + Math.floor(y / T); if (this.gk !== k) { this.gk = k; const g = this.gen.graph(Math.floor(x / T), Math.floor(y / T)); this.gl = []; for (const [v, q] of g.xr) if (q.k === 'xing' && !q.end) { const R = this.C.railAt(g.X[v], g.Y[v], 12); this.gl.push({ x: g.X[v], y: g.Y[v], i: q.r, s: q.s, w: q.w, half: R?.half || 5.5, u: R?.u || null }); } } return this.gl; }
}
/** 건널목에서 선로 가운데부터 경보기·정지선까지(roads/rail.js와 차가 같이 쓴다) */
export const gateAt = half => Math.max(6, half + 0.8);
