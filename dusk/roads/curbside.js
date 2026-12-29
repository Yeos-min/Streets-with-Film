// 보도 가를 따라 늘어서는 것(가로등·가로수)의 자리(2026-12-26, claude.ai의 Claude. 새 도시 ?city=w에서만).
//   전에는 길 토막마다 처음부터 다시 셌다. 큰길은 굽는 점과 옆길마다 20~40m 토막으로 나뉘어서 가로등은 토막마다 하나씩 몰리고, 「교차로에서 10m」를 굽는 점에서도 띄운 가로수는 거의 못 심었다.
//   지금은 차선과 같은 이어서 잰 길이(길의 ph, roads/lanes.js)로 세어 길 전체에 고르게 놓는다. 간격은 전과 같다(가로등 30·36m 엇갈리게, 가로수 10m: 조사/2026-12-23_가로등_90-00년대.md, 2026-12-17_가로수.md)
/** 갈래 h의 왼쪽(left) 보도가 이 점에서 모퉁이를 돌지 않고(45도 안) 다음 길의 보도로 이어지나. 이어지면 그 갈래 */
export function walkOn(h, left) {
  if (!h || !(h.e.C.walk > 0)) return null; const nd = h.node, O = nd.out, n = O.length, i = O.indexOf(h);
  for (let q = 1; q < n; q++) { const o = O[(i + (left ? q : n - q)) % n]; if (o.e.cls === 'X') { if (o.e.C.carr + o.e.C.walk > 0 && !nd.under && !nd.passR) return null; continue; } return o !== h && o.e.C.walk > 0 && h.d[0] * o.d[0] + h.d[1] * o.d[1] < -0.7 ? o : null; }
  return null;
}
export const halfOf = (e, k) => (k ? e.b : e.a).out.find(h => h.e === e && h.end === k);
/** 길 구간 s의 쪽 g에서 앞뒤 보도가 모퉁이 없이 이어지나 [a 끝, b 끝] */
export const runsOn = (s, g) => [!!walkOn(halfOf(s.e, 0), g > 0), !!walkOn(halfOf(s.e, 1), g < 0)];
// 가로등의 배치(2026-12-28 밤, 예오스: 가로등이 ㅋㅋ). 전에는 2차로도 양쪽에 엇갈리게 36m씩이라 18m마다 하나였고, 갈림목에 걸린 것을 토막 끝으로 옮기면서 양쪽 것이 한자리로 몰려 6.5m 폭의 길에서 팔 끝이 서로 닿았다.
//   그 시대의 기준(도로조명시설설치기준 1981년 표 3-4, https://www.mlit.go.jp/notice/noticedata/sgml/070/79000124/79000124.html): 등의 높이 H가 차도 폭 W의 1.0~1.1배부터면 한쪽에만, 0.7~0.8배부터면 엇갈리게, 0.5~0.6배부터면 마주 보게. 간격은 H의 3~3.5배까지(한쪽이고 H가 1.7W부터면 4배)
//   우리 2차로는 H 6.2m에 W 6~7m → 한쪽에만, 전봇대가 없는 쪽 보도에 24m마다(3.9배. 조금 넓게 봤다 [Claude]). 폭이 넓은 2차로는 엇갈리게 22m마다(한쪽은 44m). 큰길은 그대로 한쪽 30m
const lampRule = C => (C.rank === 0 ? { gap: 30, n: 3 } : 2 * C.carr <= 7.6 ? { gap: 24, n: 3, one: true } : { gap: 44, n: 5 });
/** 전봇대가 서는 쪽(furniture.js poleSpots와 같은 셈) */
export const wireSide = s => (s.n[0] * 0.31 + s.n[1] * 0.95 > 0 ? 1 : -1);
const left = (e, g) => (e.ph[1] > e.ph[0] ? g : -g) > 0; // left: 이어서 잰 길이가 느는 쪽을 볼 때 왼쪽인가(길 토막마다 a·b가 뒤집혀도 같은 쪽)
/** 이어서 잰 길이의 눈금(gap마다, off부터)이 이 길에 드는 자리들. 교차점에서 교차점까지를 저마다 맡는다 */
const marksOn = (e, gap, off) => { const k = e.ph[1] > e.ph[0] ? 1 : -1, a = Math.min(...e.ph), b = Math.max(...e.ph), o = []; for (let m = Math.ceil((a - off) / gap); m * gap + off < b - 1e-6; m++) o.push((m * gap + off - e.ph[0]) * k); return o; };
/** 가로등 자리 [{ g, t }]. 갈림목 안에 드는 것은 구간의 끝(모퉁이면 5m, 이어지면 1m 안쪽)으로 옮긴다 */
function rawSpots(s) {
  const o = [], { gap, one } = lampRule(s.C), G = one ? [-wireSide(s)] : [1, -1]; if (!s.e.ph) { for (const g of G) for (let t = s.s0 + 5 + (one || g > 0 ? 0 : gap / 2); t < s.s1 - 3; t += gap) o.push({ g, t, mv: 0 }); return o; }
  for (const g of G) { const on = runsOn(s, g), lo = s.s0 + (on[0] ? 1 : 5), hi = s.s1 - (on[1] ? 1 : 5); if (hi < lo) continue; for (const t of marksOn(s.e, gap, one || left(s.e, g) ? 0 : gap / 2)) { const q = Math.max(lo, Math.min(hi, t)); o.push({ g, t: q, mv: Math.abs(q - t) }); } }
  return o;
}
/** 길 그물의 가로등 모두 [{ s, g, t, p }]와 신호 교차로 모퉁이의 등(corner). 서로 14m 안이면(넓은 큰길을 사이에 두고 마주 본 것은 그보다 멀다) 하나만 남긴다: 모퉁이의 등 > 큰길 > 제자리에 있는 것 > 많이 안 옮긴 것.
 *  둘씩만 견준다(남은 것끼리 다시 세지 않는다): 옆 구획에서 셈해도 같은 등이 남는다 */
export function lampsOf(net, fp, carrDist) {
  if (net.lamps9) return net.lamps9; const L = [], C = [...net.nodes.values()].flatMap(nd => cornerLamps(nd, net, carrDist).map(q => ({ ...q, nd }))), hash = p => Math.abs(Math.sin(p[0] * 12.9898 + p[1] * 78.233) * 43758.5453) % 1;
  for (const s of net.segs) if (s.w > 0) for (const q of rawSpots(s)) { const p = fp(s, q.t, q.g * (s.c + 0.55)); L.push({ ...q, s, p, w: (s.C.rank === 0 ? 0 : 100) + Math.min(40, q.mv) + hash(p) }); }
  const G = new Map(), key = (x, y) => x + ',' + y; for (const q of L) { const k = key(Math.floor(q.p[0] / 14), Math.floor(q.p[1] / 14)); (G.get(k) || G.set(k, []).get(k)).push(q); }
  const ok = q => { if (C.some(o => Math.hypot(o.p[0] - q.p[0], o.p[1] - q.p[1]) < 12)) return false; const i = Math.floor(q.p[0] / 14), j = Math.floor(q.p[1] / 14); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const o of G.get(key(i + a, j + b)) || []) if (o !== q && o.w < q.w && Math.hypot(o.p[0] - q.p[0], o.p[1] - q.p[1]) < 14) return false; return true; };
  return (net.lamps9 = { all: L.filter(ok), corner: C }); }
/** 가로수 자리 [{ g, t }]: 가로등 사이에 셋(넓은 2차로는 다섯. 8~10m마다). 옆길이 붙은 쪽은 모퉁이에서 junc만큼 띄운다 */
export function treeSpots(s, junc) {
  const o = [], R = lampRule(s.C), gap = R.gap / R.n; if (!s.e.ph) return o;
  for (const g of [1, -1]) { const on = runsOn(s, g), lo = s.s0 + (on[0] ? 0 : junc), hi = s.s1 - (on[1] ? 0 : junc), base = R.one || left(s.e, g) ? 0 : R.gap / 2; for (const t of marksOn(s.e, gap, (base + gap / 2) % gap)) if (t >= lo && t <= hi) o.push({ g, t }); }
  return o;
}
/** 모퉁이 없이 이어지는 보도(굽는 점, 옆길의 맞은편)에서의 가로수 자리: 갈래 a의 왼쪽 보도에서 b의 오른쪽 보도까지, 연석 선 curb에서 off 안쪽 */
export function treeAcross(a, b, off, curb) {
  const Ca = a.e.C, Cb = b.e.C, o = []; if (!a.e.ph || !b.e.ph || Ca.code !== Cb.code || curb.length < 2) return o;
  const S = h => h.e.ph[0] + ((h.e.ph[1] - h.e.ph[0]) * (h.end ? h.e.L - h.T : h.T)) / h.e.L, Sa = S(a), Sb = S(b); if (Math.abs(Math.abs(Sb - Sa) - a.T - b.T) > 0.5) return o;
  const D = [0]; for (let i = 1; i < curb.length; i++) D.push(D[i - 1] + Math.hypot(curb[i][0] - curb[i - 1][0], curb[i][1] - curb[i - 1][1])); const G = D[D.length - 1]; if (G < 0.5) return o;
  const R = lampRule(Ca), gap = R.gap / R.n, base = R.one || left(a.e, a.end ? -1 : 1) ? 0 : R.gap / 2, f = (base + gap / 2) % gap, lo = Math.min(Sa, Sb), hi = Math.max(Sa, Sb);
  for (let m = Math.ceil((lo - f) / gap); m * gap + f < hi; m++) { const x = ((m * gap + f - Sa) / (Sb - Sa)) * G; let i = 0; while (i + 2 < D.length && D[i + 1] < x) i++; const l = D[i + 1] - D[i] || 1, u = (x - D[i]) / l, d = [(curb[i + 1][0] - curb[i][0]) / l, (curb[i + 1][1] - curb[i][1]) / l]; o.push(Object.assign([curb[i][0] + d[0] * l * u + d[1] * off, curb[i][1] + d[1] * l * u - d[0] * off], { d, q: [curb[i][0] + d[0] * l * u, curb[i][1] + d[1] * l * u] })); }
  return o;
}
/**
 * 교차로 조명(2026-12-28. 밤에 둘러보다 찾음: 신호 교차로가 길 가운데 토막의 반도 안 되게 어두웠다. 모퉁이에 등이 없고, 큰길끼리 만나는 데는 둘레 7m 안에 하나도 없었다).
 *   실제로는 교차로가 길보다 밝다. 기준은 길의 평균 노면 휘도 1.0·0.7·0.5cd/㎡(아스팔트에서 15·10.5·7.5lx)에 교차로 30·20·15lx이고, 재 본 열두 곳은 9~46.5lx(가운데 값 18)였다.
 *   모퉁이(隅切り)에 세우는 것이 표준 배치의 하나다(국토기술정책총합연구소 자료 289호 3장 https://www.nilim.go.jp/lab/bcg/siryou/tnn/tnn0289pdf/ks0289010.pdf , 2장 ks0289006.pdf)
 *   큰길이 끼면 모퉁이마다, 2차로끼리면 하나 걸러. 삼거리는 옆길이 없는 쪽 가운데에도. 12m 안의 길가 가로등은 뺀다(lampsOf. 수와 간격은 Claude가 정했다).
 * → [{ p 기둥 자리(연석에서 0.55m), u 교차로 가운데 쪽, main 0 2차로끼리·1 큰길이 낌·2 큰길끼리 }]
 */
export function cornerLamps(nd, net, carrDist) {
  if (!nd.sig || nd.real < 3) return []; const ok = h => h.e.cls !== 'X' && h.e.C.rank <= 1 && h.e.C.walk > 0.9, n0 = nd.out.filter(h => h.e.cls !== 'X' && h.e.C.rank === 0).length, main = n0 > 2 ? 2 : n0 ? 1 : 0, L = [];
  const W = nd.lampW ||= net.walks.filter(w => w.nd === nd && w.stone && ok(w.hi) && ok(w.hj)); // 모퉁이 보도와 그 연석 선(roads/roadnet.js)
  const inCw = p => nd.out.some(h => { const s = (p[0] - nd.p[0]) * h.d[0] + (p[1] - nd.p[1]) * h.d[1], a = (p[0] - nd.p[0]) * h.n[0] + (p[1] - nd.p[1]) * h.n[1]; return h.e.cls !== 'X' && h.e.C.rank <= 1 && s > h.cw - 0.5 && s < h.cw + 4.1 && Math.abs(a) < h.e.C.carr + 2.5; });
  for (const w of W) {
    const P = w.stone[0], D = [0]; for (let i = 1; i < P.length; i++) D.push(D[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const G = D[D.length - 1]; if (G < 1) continue;
    for (const x of [0, 0.7, -0.7, 1.4, -1.4, 2.1, -2.1, 2.8, -2.8, 3.5, -3.5]) { // 연석 선의 가운데부터. 횡단보도에 드는 자리는 비킨다
      const t = G / 2 + x; if (t < 0.3 || t > G - 0.3) continue; let i = 0; while (i + 2 < D.length && D[i + 1] < t) i++; const l = D[i + 1] - D[i] || 1, d = [(P[i + 1][0] - P[i][0]) / l, (P[i + 1][1] - P[i][1]) / l], k = t - D[i], p = [P[i][0] + d[0] * k + d[1] * 0.55, P[i][1] + d[1] * k - d[0] * 0.55];
      if (inCw(p) || carrDist(net, p[0], p[1], 1) < 0.4) continue; const u = [nd.p[0] - p[0], nd.p[1] - p[1]], m = Math.hypot(...u) || 1; L.push({ p, u: [u[0] / m, u[1] / m], main }); break;
    }
  }
  if (!W.length && !nd.out.some(ok)) nd.out.forEach(h => { // 보도 없는 10m 길끼리의 신호 교차로(2026-12-29: 시드 9 큰 시내 네 곳에 등이 하나도 없었다): 모퉁이 보도가 없으니 신호 기둥 곁, 길 끝에 세운다
    if (h.e.cls === 'X' || h.e.C.rank > 1 || h.e.L < h.cw + 9) return; let o = h.e.C.carr + 0.3, p; const at = () => [nd.p[0] + h.d[0] * (h.cw + 5.7) + h.n[0] * o, nd.p[1] + h.d[1] * (h.cw + 5.7) + h.n[1] * o]; p = at(); while (o < h.e.C.carr + 2.5 && carrDist(net, p[0], p[1], 1) < 0.28) { o += 0.05; p = at(); }
    const u = [nd.p[0] - p[0], nd.p[1] - p[1]], m = Math.hypot(...u) || 1; L.push({ p, u: [u[0] / m, u[1] / m], main, low: h.d });
  });
  if (main) return L; const K = []; L.forEach((q, i) => { if (i % 2 === 0 && K.every(o => Math.hypot(o.p[0] - q.p[0], o.p[1] - q.p[1]) > 12)) K.push(q); }); return K; // 2차로끼리: 좁은 길을 사이에 두고 마주 서지 않게
}
