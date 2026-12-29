// 선로를 건너는 길을 띠에서 곧고 같은 폭으로(2026-12-28, claude.ai의 Claude. 새 도시만).
//   까닭: 예오스가 짚은 두 자리(시드 4). 깎은 선로 위의 다리 한가운데에서 6m 길이 4m 골목으로 바뀌며 18도 꺾여서 바닥과 난간이 안 맞았고, 건널목은 바닥이 솟았다.
//        셈해 보니 시드 4의 건너는 자리 407곳 가운데 3도 넘게 꺾인 것이 106곳, 폭이 바뀌는 것이 37곳이었다. 길을 선으로 그을 때 선로를 넘는 점을 그냥 이어서다.
//   근거: 도로구조령 29조(https://www.mlit.go.jp/road/sign/kouzourei/0.pdf). 건널목은 45도 이상으로 만나고, 양쪽 30m씩은 건널목까지 곧게, 기울기 2.5% 이하로 한다(차가 아주 적거나 지형 때문에 어쩔 수 없는 데는 뺀다).
//        30m를 다 지키면 둘레 길이 다 옮겨지므로 띠 밖 4m까지만 곧게 하고 그 안의 기울기를 2.5%로 묶는다 [Claude]. 다리와 고가 밑도 같은 법으로 한다 [Claude]
import { hyp, Segs, cross } from './geo.js';
export const SX = { out: 4, keep: 5, shift: 9, dev: 0.15, grade: 0.025 }; // 띠 밖으로 곧은 길이, 남은 토막이 이보다 짧으면 그 갈림목까지, 건너는 점을 옮기는 한도(m), 이만큼은 휘어도 둔다(m), 기울기
/** 그래프 X·Y·A·E를 그 자리에서 고친다. nv(x, y) 새 점, touch(v) 그 점의 셈을 다시. 네모가 달라도 같은 차례로 고치게 자리순으로 돈다 */
export function straighten({ X, Y, A, E, C, nv, touch }) {
  const road = e => e.w > 0 && e.f !== 'rail', oth = (e, v) => (e.a === v ? e.b : e.a), V = new Set(), S = new Segs(60), put = e => S.add(X[e.a], Y[e.a], X[e.b], Y[e.b], e); let n = 0;
  for (const e of E) { put(e); if (e.f === 'rail') { V.add(e.a); V.add(e.b); } }
  const drop = e => { E.delete(e); A[e.a].delete(e); A[e.b].delete(e); }, link = e => { E.add(e); A[e.a].add(e); A[e.b].add(e); put(e); return e; };
  for (const v of [...V].sort((a, b) => X[a] - X[b] || Y[a] - Y[b])) {
    const R = [...A[v]].filter(road); if (R.length !== 2 || R.some(e => e.f || e.grid9)) continue; // 강 다리·광장 둘레 길은 그대로
    const rl = C.railAt(X[v], Y[v], 6); if (!rl || rl.d > 3) continue; const x0 = X[v], y0 = Y[v], N = [-rl.u[1], rl.u[0]], H = rl.half + SX.out, lat = (x, y) => (x - x0) * N[0] + (y - y0) * N[1];
    /** 한쪽으로 띠를 벗어날 때까지: { p 자리, node 있던 점 | null, cut 끊을 토막, far 그 저쪽 점, L 지나온 토막들, mid 지나온 점들 } */
    const arm = e => { let a = v; const L = [], mid = []; for (let k = 0; k < 8; k++) { const b = oth(e, a), la = lat(X[a], Y[a]), lb = lat(X[b], Y[b]); if (Math.abs(lb) >= H) { const f = (H * Math.sign(lb) - la) / (lb - la), l = hyp(X[b] - X[a], Y[b] - Y[a]); if (l * (1 - f) < SX.keep) { L.push(e); return { p: [X[b], Y[b]], node: b, L, mid }; } return { p: [X[a] + (X[b] - X[a]) * f, Y[a] + (Y[b] - Y[a]) * f], node: null, cut: e, far: b, L, mid }; }
        L.push(e); const nx = [...A[b]].filter(q => q !== e); if (nx.length !== 1 || !road(nx[0]) || nx[0].f) return Math.abs(lb) >= rl.half + 0.5 ? { p: [X[b], Y[b]], node: b, L, mid } : null; mid.push(b); a = b; e = nx[0]; } return null; };
    const p = arm(R[0]), q = arm(R[1]); if (!p || !q || p.node === q.node && p.node !== null || lat(...p.p) * lat(...q.p) >= 0) continue;
    const D = [q.p[0] - p.p[0], q.p[1] - p.p[1]], l = hyp(...D); if (l < 6) continue; const d = [D[0] / l, D[1] / l], sn = d[0] * N[0] + d[1] * N[1]; if (Math.abs(sn) < 0.5) continue; // 30도보다 비스듬하면 둔다
    const dev = z => Math.abs((X[z] - p.p[0]) * d[1] - (Y[z] - p.p[1]) * d[0]), w = Math.max(...R.map(e => e.w)), W = [...p.L, ...q.L, ...(p.cut ? [p.cut] : []), ...(q.cut ? [q.cut] : [])], bend = Math.max(dev(v), ...[...p.mid, ...q.mid].map(dev)), same = W.every(e => Math.abs(e.w - w) < 0.05);
    const t = -lat(...p.p) / sn; let M = [p.p[0] + d[0] * t, p.p[1] + d[1] * t]; if (bend < SX.dev) M = [x0, y0]; const r2 = C.railAt(M[0], M[1], 5); if (!r2 || r2.d > 2 || hyp(r2.x - x0, r2.y - y0) > SX.shift) continue; if (bend >= SX.dev) M = [r2.x, r2.y];
    // 새 자리가 다른 길을 가로지르면 그대로 둔다
    if (bend >= SX.dev) { const mine = new Set([...W, ...A[v]]), end = new Set([v, p.node, q.node]); let bad = false; for (const [a, b] of [[p.p, M], [M, q.p]]) S.hit(a[0], a[1], b[0], b[1], s => { const o = s.o; if (bad || !E.has(o) || mine.has(o) || o.f === 'rail' || end.has(o.a) || end.has(o.b) || (o.f === 'cut' && !o.w)) return; if (cross(a[0], a[1], b[0], b[1], s) >= 0) bad = true; }); if (bad) continue; }
    void same; X[v] = M[0]; Y[v] = M[1]; for (const z of A[v]) if (z.f === 'rail') put(z);
    for (const z of [p, q]) { for (const e of z.L) drop(e); let b = z.node; if (b === null) { b = nv(z.p[0], z.p[1]); const e = z.cut; drop(e); link({ a: b, b: z.far, w: e.w, f: e.f }); touch(z.far); } link({ a: v, b, w, f: undefined, x9: true }); touch(b); for (const m of z.mid) touch(m); }
    touch(v); n++;
  }
  return n;
}
