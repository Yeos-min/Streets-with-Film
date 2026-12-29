// 「때」(2026-12-28, claude.ai의 Claude. 예오스가 하라고 한 날: 12-28 15:51). 시험장의 식(prototype/lab/alley/citygrime.js)을 도시로 옮겼다. 다 지어 담은 벽의 네모를 읽어서, 벽 앞 5mm에 「곱하는 판」의 자리를 셈한다(일꾼에서 돈다). 그리는 것은 fx/grime.js.
// 곱하기 섞기라서 벽이 어떤 빛을 받든, 재질이 무엇이든 벽의 색이 어두워진 것과 똑같다.
//
// 어디에(근거: 조사/2026-12-27_사진과_도시의_차이.md 8-3)
//   ① 콘크리트·블록(옹벽·블록담·갓돌·기단·건물 굽도리): 다. 예오스의 사진에서 가까이 보이는 콘크리트·블록 열 곳이 모두 때가 있다. 위 끝이 가장 검고 세로로 얼룩지며, 땅에 닿은 데는 이끼와 흙
//   ② 건물 벽: 몇 채만, 지은 지 오래된 것부터. 7.5m 넘는 건물은 모두 합쳐 열에 넷쯤(사진에서 16채 가운데 6~7), 낮은 집은 스물에 하나쯤(지바의 주택가 8,776채 가운데 2.7%에 빗물 줄, 日大生産工 2010). 난간벽의 맨 위 끝과 창턱의 양 끝에서 시작한다
//   ③ 북쪽을 보는 벽이 남쪽보다 2.5배 잦다(같은 조사: 북 37 동 26 서 22 남 15%)
// 크기: 줄의 폭 2.4~6cm, 길이 0.7~1.3m(같은 조사의 재료별 평균). 해마다 얼마나 끼는지 잰 자료는 못 찾아서, 나이에 따른 몫은 위의 합에 맞게 Claude가 정했다
const RULE = { sill: 0.6, foot: 0.3, run: 1.5, off: 0.005, high: 7.5 }, NOW = 2000, sst = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
/** 건물 하나에 때가 낄 확률(북쪽을 보는 벽의 몫을 곱하기 전). H 높이(앞벽의 갓은 뺀다), age 지은 지 몇 해. shop: 앞벽을 지붕보다 높게 세운 옛 목조 가게(모르타르 벽이라 집보다 잦게. 센 자료는 못 찾았다) */
export const dirtOdds = (H, age, shop) => (H >= RULE.high ? 0.68 * sst(5, 30, age) : shop ? 0.24 * sst(8, 40, age) : 0.012 + 0.07 * sst(8, 40, age));
const hash = (a, b = 0) => { let t = (Math.imul(Math.round(a * 1000) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(Math.round(b * 100) + 0x51ed27, 0xc2b2ae35)) >>> 0; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const L16 = h => [1, 3, 5].map(i => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return Math.round((v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4) * 65535); }), CAP = L16('#aeaca4'), FOOT = L16('#9a968b'); // 갓돌(lots/ground.js capC), 건물 굽도리(buildings/kit/build.js ledge)
const is = (C, a, c) => Math.abs(C[a * 4] - c[0]) < 40 && Math.abs(C[a * 4 + 1] - c[1]) < 40 && Math.abs(C[a * 4 + 2] - c[2]) < 40;

/** 묶음 하나(city/pack.js가 담은 것)에서 세로 네모를 뽑는다. want(무늬 번호, 색인지 묻는 함수, 높이) → 종류 이름(없으면 버린다). flat: 위를 보는 네모를 받는 통 */
function walls(A, want, flat = null) {
  const P = A.at.position[0], N = A.at.normal[0], C = A.at.color[0], L = A.at.aLit[0], I = A.idx, out = [];
  for (let k = 0; k + 5 < I.length;) {
    const a = I[k], same = (i, j) => P[i * 3] === P[j * 3] && P[i * 3 + 1] === P[j * 3 + 1] && P[i * 3 + 2] === P[j * 3 + 2], two = !(I[k + 3] === a && I[k + 4] === I[k + 2]); if (two && !(same(a, I[k + 3]) && same(I[k + 2], I[k + 4]) && L[a] === L[I[k + 3]])) { k += 3; continue; } const V4 = [a, I[k + 1], I[k + 2], I[k + 5]]; k += 6; const v = i => V4[i] * 3, col = c => is(C, a, c); // two: 굽은 벽은 두 세모의 방향이 조금 달라 네모로 안 담겨 있다
    if (Math.abs(N[a * 4 + 1]) > 30) { if (flat && N[a * 4 + 1] > 120 && want(L[a], col, 0)) flat.push([0, 1, 2, 3].map(i => [P[v(i)], P[v(i) + 1], P[v(i) + 2]])); continue; }
    const near = (i, j) => Math.abs(P[v(i)] - P[v(j)]) < 0.012 && Math.abs(P[v(i) + 2] - P[v(j) + 2]) < 0.012, pr = near(0, 3) && near(1, 2) ? [[0, 3], [1, 2]] : near(0, 1) && near(2, 3) ? [[0, 1], [3, 2]] : null; if (!pr) continue;
    let [p, q] = pr.map(([i, j]) => { const s = P[v(i) + 1] <= P[v(j) + 1]; return { x: P[v(i)], z: P[v(i) + 2], b: P[v(s ? i : j) + 1], t: P[v(s ? j : i) + 1] }; }); const kind = want(L[a], col, Math.max(p.t - p.b, q.t - q.b)); if (!kind) continue;
    const len = Math.hypot(q.x - p.x, q.z - p.z); if (len < 0.05) continue; let nx = (q.z - p.z) / len, nz = -(q.x - p.x) / len; if (nx * N[a * 4] + nz * N[a * 4 + 2] < 0) { nx = -nx; nz = -nz; [p, q] = [q, p]; } // p에서 q로 가면 벽을 따른 자리 u(축 (-nz, nx))가 는다
    out.push({ p, q, nx, nz, len, kind, lit: L[a], f: L[a] % 1, base: C[a * 4 + 3] / 128 - 64 });
  }
  return out;
}
/** 같은 벽면끼리 묶는다. 방향은 가장 긴 네모의 것을 쓰고, 두 끝이 그 면에서 1.2cm 안이면 같은 면이다 */
class Planes {
  constructor(Q) { this.M = new Map(); this.L = []; for (const q of Q.sort((a, b) => b.len - a.len)) { const g = this.find(q, -0.012, 0.012)[0] || this.add(q); this.join(g, q); } }
  at(nx, nz, x, z) { return [Math.round((Math.atan2(nz, nx) / 6.2831853) * 120), Math.floor(nx * x + nz * z)]; }
  add(q) { const [i, j] = this.at(q.nx, q.nz, q.p.x, q.p.z), k = ((i + 120) % 120) * 4096 + j, g = { nx: q.nx, nz: q.nz, d: q.nx * q.p.x + q.nz * q.p.z, q: [] }; if (!this.M.has(k)) this.M.set(k, []); this.M.get(k).push(g); this.L.push(g); return g; }
  /** 네모 q의 앞쪽(바깥) lo~hi 사이에 있는 나란한 면들. 가까운 것부터 */
  find(q, lo, hi) { const [i, j] = this.at(q.nx, q.nz, q.p.x, q.p.z), R = []; for (let a = -1; a <= 1; a++) for (let b = Math.floor(lo); b <= Math.ceil(hi); b++) for (const g of this.M.get(((i + a + 120) % 120) * 4096 + j + b) || []) { if (g.nx * q.nx + g.nz * q.nz < 0.995) continue; const e = [q.p, q.q].map(p => g.d - g.nx * p.x - g.nz * p.z); if (Math.min(...e) >= lo && Math.max(...e) <= hi) R.push([Math.abs(e[0]), g]); } return R.sort((a, b) => a[0] - b[0]).map(r => r[1]); }
  join(g, q) { const u = p => -g.nz * p.x + g.nx * p.z; q.u0 = u(q.p); q.u1 = u(q.q); q.g = g; g.q.push(q); return q; }
}
const over = (a, b) => Math.min(a.u1, b.u1) - Math.max(a.u0, b.u0);
/** [a, b]에서 L의 토막들을 뺀 나머지 */
const cut = (a, b, L) => { let S = [[a, b]]; for (const [p, q] of L) S = S.flatMap(([x, y]) => (q <= x || p >= y ? [[x, y]] : [[x, Math.min(y, p)], [Math.max(x, q), y]].filter(v => v[1] - v[0] > 0.02))); return S; };

/** 구획 하나의 자료(city/district.js parts) → 판의 자료. bs: 건물 목록(lots.js built.bs. 지은 해를 읽는다), o: 구획의 원점 [x, z], site: 큰 터의 건물(학교의 동들: { f 벽 무늬의 소수 자리, ring, yr, h }) */
export function grime(parts, bs = [], o9 = [0, 0], site = []) {
  const pos = [], nor = [], A = [], K = [], idx = [], st = { 콘크리트: 0, 갓: 0, 굽도리: 0, 위끝: 0, 창턱: 0, 밑동: 0, 건물: 0, 때낀건물: 0 }, quad = () => { const m = pos.length / 3; idx.push(m, m + 2, m + 1, m, m + 3, m + 2); };
  /** 판 하나. at: 네 귀(왼밑, 오른밑, 오른위, 왼위)의 [벽을 따른 자리, 높이, 선에서 아래로 잰 거리], k: [종류, 씨앗, 세기, 폭(콘크리트는 이끼의 몫)], L: 가장 긴 길이, w0: 줄의 자리를 재는 처음 */
  const put = (g, at, k, L, w0 = 0) => { quad(); for (const [u, y, d] of at) { pos.push(-g.nz * u + g.nx * (g.d + RULE.off), y, g.nx * u + g.nz * (g.d + RULE.off)); nor.push(g.nx, 0, g.nz); A.push(u - w0, d, L); K.push(...k); } };
  /** 벽의 네모 q를 통째로 덮는 판. 묶은 면이 아니라 제 자리에서 띄운다(굽은 벽은 토막마다 방향이 조금씩 달라 묶은 면에서 1cm까지 벗어난다) */
  const cover = (q, up, k, side) => { quad(); const o = RULE.off * side; for (const [v, y, d, u] of [[q.p, q.p.b, q.p.t - q.p.b, q.u0], [q.q, q.q.b, q.q.t - q.q.b, q.u1], [q.q, q.q.t, 0, q.u1], [q.p, q.p.t, 0, q.u0]]) { pos.push(v.x + q.nx * o, y, v.z + q.nz * o); nor.push(q.nx * side, 0, q.nz * side); A.push(u, d + up, 1); K.push(...k); } };
  const rect = (g, u0, u1, y0, y1, top, k, L, w0) => put(g, [[u0, y0, top - y0], [u1, y0, top - y0], [u1, y1, top - y1], [u0, y1, top - y1]], k, L, w0);
  // ① 콘크리트·블록. 갓돌이 얹힌 벽은 갓돌부터 검다
  const flat = [], conc = new Planes([...walls(parts.furn[1], (l, col, h) => { const k = Math.floor(l + 1e-3); return k === 13 || (k > 16 && k < 20) ? (h > 0.05 ? k : 0) : l === 0 && h < 0.1 && col(CAP) ? 1 : 0; }, flat), ...walls(parts.form[1], (l, col, h) => (l === 0 && h > 0.2 && h < 0.45 && col(FOOT) ? 2 : 0))]);
  for (const g of conc.L) for (const q of g.q) { const s = hash(g.d, q.u0), up = q.kind > 2 && g.q.some(r => r !== q && r.kind > 2 && over(q, r) > 0.05 && Math.abs((r.p.b + r.q.b - q.p.t - q.q.t) / 2) < 0.06) ? 3 : 0, k = q.kind === 1 ? 6 : q.kind === 17 ? 1 : 0, m = q.kind < 3 ? 1 : Math.max(0, Math.min(1, (Math.max(q.p.t - q.p.b, q.q.t - q.q.b) - 0.3) / 0.45)); if (m <= 0) continue; // 30cm 밑의 턱(보도 끝)은 두고, 75cm까지 서서히: 낮은 턱까지 하면 길가에 까만 띠가 생긴다
    for (const side of q.kind > 2 ? [1, -1] : [1]) /* 옹벽·선로 벽은 한 겹이고 재질이 양면이라 어느 쪽에서 보일지 모른다 */ cover(q, up, [k, s, (q.kind === 2 ? 0.8 : 0.92) * (0.3 + 0.7 * m), q.kind === 2 ? 0.25 : m], side); st[q.kind === 1 ? '갓' : q.kind === 2 ? '굽도리' : '콘크리트']++; }
  for (const v of flat) { quad(); for (const p of v) { pos.push(p[0], p[1] + 0.004, p[2]); nor.push(0, 1, 0); A.push(p[0], 0, 1); K.push(6, 0.5, 0.85, 0); } st.갓++; }
  // ②③ 건물. 벽 무늬의 씨앗(aLit의 소수 자리. kit/build.js skin의 v)과 자리로 어느 건물인지 찾아 지은 해를 읽는다
  const byF = new Map(); for (const b of bs) { const f = (((b.seed >>> 3) % 97) / 100 + 0.01).toFixed(3), X = b.ring.map(p => p[0]), Y = b.ring.map(p => p[1]), q = { yr: b.st?.design?.yr, id: ((b.seed >>> 0) % 1e6) / 1000, h: b.h, shop: b.st?.kind === 'kanban', x0: Math.min(...X) - 2, x1: Math.max(...X) + 2, y0: Math.min(...Y) - 2, y1: Math.max(...Y) + 2 }; if (byF.has(f)) byF.get(f).push(q); else byF.set(f, [q]); }
  site.forEach((b, i) => { const f = b.f.toFixed(3), X = b.ring.map(p => p[0]), Y = b.ring.map(p => p[1]), q = { yr: b.yr, id: hash(X[0], Y[0]) * 900 + i, h: b.h, site: true, x0: Math.min(...X) - 1.5, x1: Math.max(...X) + 1.5, y0: Math.min(...Y) - 1.5, y1: Math.max(...Y) + 1.5 }; if (byF.has(f)) byF.get(f).unshift(q); else byF.set(f, [q]); });
  const bldg = q => { const x = (q.p.x + q.q.x) / 2 + o9[0], y = -((q.p.z + q.q.z) / 2 + o9[1]); return (byF.get(q.f.toFixed(3)) || []).find(r => x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1); };
  const siteF = new Set(site.map(b => b.f.toFixed(3))), near3 = f => Math.abs(f - 0.3) < 0.002, wallK = l => l > 9.5 && l < 24 && !(l >= 17 && l < 21) && Math.floor(l + 1e-3), W = new Planes([...walls(parts.form[1], wallK), ...(site.length ? walls(parts.furn[1], l => l < 24 && siteF.has((l % 1).toFixed(3)) && wallK(l)) : [])]), B = new Map(), north = g => 0.96 + 0.08 * g.nx * g.nx * Math.sign(g.nx) - 0.44 * g.nz + 0.08 * g.nz * g.nz; // 세계 z는 남쪽이 +
  const own = q => { const m = bldg(q), k = m || q.base + '|' + q.f.toFixed(3); let b = B.get(k); if (!b) B.set(k, (b = { f: m ? m.id : q.f, base: q.base, top: -1e9, h: m ? m.h : 0, shop: !!(m && m.shop), site: !!(m && m.site), age: m && m.yr ? Math.max(0, NOW - m.yr) : 18 })); return b; }; // 씨앗이 97가지뿐이라 자리까지 봐야 한다(2026-12-28: 평지에서는 낮은 집이 옆의 높은 건물과 한 채로 묶여 때가 세 배 잦았다)
  for (const g of W.L) for (const q of g.q) if (!near3(q.f)) { q.o = own(q); q.o.top = Math.max(q.o.top, q.p.t); }
  for (const g of W.L) for (const q of g.q) if (!q.o) { let b = null, m = 0.05; for (const r of g.q) if (r.o && r.base === q.base && over(q, r) > m) { m = over(q, r); b = r.o; } if (!b) for (const h of W.find(q, -1.7, -0.02)) { for (const r of h.q) if (r.o && r.base === q.base && !near3(r.f) && Math.min(r.u1, Math.max(-h.nz * q.p.x + h.nx * q.p.z, -h.nz * q.q.x + h.nx * q.q.z)) - Math.max(r.u0, Math.min(-h.nz * q.p.x + h.nx * q.p.z, -h.nz * q.q.x + h.nx * q.q.z)) > m) { b = r.o; break; } if (b) break; } if ((q.o = b)) b.top = Math.max(b.top, q.p.t); }
  const dirt = (o, g) => { if (!o) return 0; const H = o.top - o.base; if (H < 2.6) return 0; return hash(o.f + 3, o.base) < dirtOdds(o.h || H, o.age, o.shop) * north(g) ? 0.5 + 0.25 * sst(8, 35, o.age) + 0.25 * hash(o.f, 11) : 0; }, hitB = new Set(); st.건물 = B.size;
  for (const g of W.L) for (const q of g.q) {
    const s = dirt(q.o, g); if (!s) continue; hitB.add(q.o);
    if ((near3(q.f) || (q.o.site && q.p.t > q.o.top - 0.06)) && q.u1 - q.u0 > 0.3) { const y = q.p.t; for (const [a, b] of cut(q.u0, q.u1, g.q.filter(r => r !== q && r.p.b < y + 0.03 && r.p.t > y + 0.04).map(r => [r.u0, r.u1]))) { if (b - a < 0.3) continue; const k = [2, hash(g.d, y), s, b - a]; for (const r of g.q) { const u0 = Math.max(a, r.u0), u1 = Math.min(b, r.u1), y1 = Math.min(y, r.p.t), y0 = Math.max(y - RULE.run, r.p.b); if (u1 - u0 > 0.03 && y1 - y0 > 0.03) { rect(g, u0, u1, y0, y1, y, k, RULE.run); st.위끝++; } } } } // 난간벽·발코니 벽의 맨 위 끝
    if (q.p.b - q.base < 1.7 && !near3(q.f) && hash(q.o.f, 23) < RULE.foot) { rect(g, q.u0, q.u1, Math.max(q.p.b, q.base - 0.1), Math.min(q.p.t, q.base + 1.8), q.base + 1.8, [4, hash(q.o.f, 3), s, 0], 1); st.밑동++; }
  }
  // 창턱: 유리 네모(buildings/kit/build.js pane: 틀 5.5cm, 턱은 벽에서 5cm 나와 밑으로 7.5cm)의 앞에 있는 벽
  const pane = (l, col, h) => ((l > 0 && l < 1) || (l >= 3 && l < 9)) && h > 0.3 && h < (site.length ? 2.4 : 1.7);
  for (const w of [...(parts.win ? walls(parts.win[1], (l, col, h) => h < 1.7 && pane(l, col, h)) : []), ...(site.length ? walls(parts.furn[1], pane) : [])]) {
    const y = w.p.b - 0.055; let hit = null; for (const g of W.find(w, 0.02, 0.6)) { const u = p => -g.nz * p.x + g.nx * p.z, r0 = { u0: u(w.p), u1: u(w.q) }; if (g.q.some(r => r.o && Math.abs(r.p.t - y) < 0.09 && over(r, r0) > 0.1 && dirt(r.o, g))) { hit = [g, r0]; break; } } if (!hit) continue;
    const [g, r0] = hit, a = r0.u0 - 0.10, b = r0.u1 + 0.10, y0 = y - 0.075; if (hash(r0.u0, y) > RULE.sill) continue; for (const r of g.q) { const s = dirt(r.o, g), u0 = Math.max(a, r.u0), u1 = Math.min(b, r.u1), y1 = Math.min(y0, r.p.t), y2 = Math.max(y0 - 1.3, r.p.b); if (s && u1 - u0 > 0.02 && y1 - y2 > 0.03) { rect(g, u0, u1, y2, y1, y0, [3, hash(r0.u0, 5), s, b - a], 1.3, a); st.창턱++; } }
  }
  st.때낀건물 = hitB.size; return { pos: new Float32Array(pos), nor: new Float32Array(nor), a: new Float32Array(A), k: new Float32Array(K), idx: pos.length / 3 > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), st };
}
