// 바닥의 실금 메우기(2026-12-28, claude.ai의 Claude. 낮춘 보도를 가까이서 보다가 찾음: 보도가 이어지는 자리마다 까만 점이 한 줄로 찍혔다).
//   한쪽은 긴 변 하나, 맞은편은 그 위에 꼭짓점이 더 있어 둘로 나뉜 변이면(T자 이음) 두 변이 같은 직선이어도 화면의 화소가 어느 쪽에도 안 들어서 틈으로 비친다. 구획 하나에 640군데 3.1km가 그랬다.
//   한쪽만 쓰인 변을 찾아 그 위에 놓인 꼭짓점에서 세모를 나눈다. 나눈 점은 맞은편 꼭짓점과 똑같은 자리다. 구획의 바닥 전체를 담기 직전에 한 번 한다(terrain·district의 pack).
//   옆으로 1.5mm, 위아래로 2.5mm 안의 점만 본다: 몇 mm 덧깐 것(풀 위의 흙, 점자 블록)은 따로다
const TOL = 0.0015, TOZ = 0.0025, END = 0.006, C = 1.5;
/** B = { p 자리(세모마다 아홉), s·t 정점마다 넷, v 세모마다 하나 } → 나눈 것(나눌 게 없으면 그대로). [더한 세모 수] */
export function weld(B) {
  const { p, s, t, v } = B, T = p.length / 9, n = T * 3; if (!T) return 0;
  // 같은 자리의 점은 같은 번호(0.25mm 칸)
  let x0 = Infinity, y0 = Infinity, z0 = Infinity; for (let i = 0; i < p.length; i += 3) { if (p[i] < x0) x0 = p[i]; if (p[i + 2] < y0) y0 = p[i + 2]; if (p[i + 1] < z0) z0 = p[i + 1]; }
  const cap = 1 << Math.ceil(Math.log2(n * 2 + 2)), M = cap - 1, slot = new Int32Array(cap).fill(-1), id = new Int32Array(n), first = [], qx = [], qy = [], qz = [];
  for (let i = 0; i < n; i++) { const a = Math.round((p[i * 3] - x0) * 4000), b = Math.round((p[i * 3 + 2] - y0) * 4000), c = Math.round((p[i * 3 + 1] - z0) * 4000); let h = (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791)) & M; for (;;) { const k = slot[h]; if (k < 0) { slot[h] = id[i] = first.length; first.push(i); qx.push(a); qy.push(b); qz.push(c); break; } if (qx[k] === a && qy[k] === b && qz[k] === c) { id[i] = k; break; } h = (h + 1) & M; } }
  // 한쪽만 쓰인 변
  const N = first.length, ek = new Float64Array(cap).fill(-1), eh = new Int32Array(cap), ec = new Uint8Array(cap), next = i => (i % 3 === 2 ? i - 2 : i + 1);
  for (let i = 0; i < n; i++) { const a = id[i], b = id[next(i)]; if (a === b) continue; const lo = a < b ? a : b, hi = a < b ? b : a, k = lo * N + hi; let h = (Math.imul(lo, 2654435761) ^ Math.imul(hi, 40503)) & M; for (;;) { if (ek[h] < 0) { ek[h] = k; eh[h] = i; ec[h] = 1; break; } if (ek[h] === k) { if (ec[h] < 3) ec[h]++; break; } h = (h + 1) & M; } }
  const open = [], used = new Uint8Array(N), cells = new Map(), ck = (a, b) => (a + 4096) * 65536 + b + 4096; for (let h = 0; h < cap; h++) if (ek[h] >= 0 && ec[h] === 1) { const i = eh[h]; open.push(i); used[id[i]] = used[id[next(i)]] = 1; }
  for (let k = 0; k < N; k++) if (used[k]) { const i = first[k] * 3, q = ck(Math.floor((p[i] - x0) / C), Math.floor((p[i + 2] - y0) / C)); const L = cells.get(q); if (L) L.push(k); else cells.set(q, [k]); }
  // 변마다 그 위의 점
  const hits = new Map(), stamp = new Int32Array(N).fill(-1); let add = 0;
  open.forEach((i, no) => { const a = i * 3, b = next(i) * 3, ax = p[a], ay = p[a + 2], az = p[a + 1], dx = p[b] - ax, dy = p[b + 2] - ay, dz = p[b + 1] - az, l2 = dx * dx + dy * dy + dz * dz, l = Math.sqrt(l2); if (l < 2 * END) return; stamp[id[i]] = stamp[id[next(i)]] = no; let L = null; const m = Math.max(1, Math.ceil(Math.hypot(dx, dy) / C)); let pc = -1;
    const look = q => { const K = cells.get(q); if (!K) return; for (const k of K) { if (stamp[k] === no) continue; stamp[k] = no; const f = first[k] * 3, x = p[f] - ax, y = p[f + 2] - ay, z = p[f + 1] - az, u = (x * dx + y * dy + z * dz) / l2; if (u * l < END || (1 - u) * l < END) continue; if (Math.hypot(x - dx * u, y - dy * u) > TOL || Math.abs(z - dz * u) > TOZ) continue; (L ||= []).push([u, first[k]]); } };
    for (let j = 0; j <= m; j++) { const x = Math.floor((ax + (dx * j) / m - x0) / C), y = Math.floor((ay + (dy * j) / m - y0) / C), q = ck(x, y); if (q === pc) continue; pc = q; for (let g = -1; g <= 1; g++) for (let h = -1; h <= 1; h++) look(ck(x + g, y + h)); }
    if (!L) return; L.sort((c, d) => c[0] - d[0]); const G = L.filter((c, j) => !j || (c[0] - L[j - 1][0]) * l > END); hits.set(i, G); add += G.length; });
  if (!add) return 0;
  // 다시 담기: 점이 놓인 변이 있는 세모만 나눈다. 점 = [자리 셋, s 넷, t 넷]
  const p2 = new Float64Array((T + add) * 9), s2 = new Float64Array((T + add) * 12), t2 = new Float64Array((T + add) * 12), v2 = []; let w = 0;
  const get = i => ({ p: [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]], a: [s[i * 4], s[i * 4 + 1], s[i * 4 + 2], s[i * 4 + 3], t[i * 4], t[i * 4 + 1], t[i * 4 + 2], t[i * 4 + 3]] }), put = (V, lay) => { for (let c = 0; c < 3; c++) { for (let k = 0; k < 3; k++) p2[w * 9 + c * 3 + k] = V[c].p[k]; for (let k = 0; k < 4; k++) { s2[w * 12 + c * 4 + k] = V[c].a[k]; t2[w * 12 + c * 4 + k] = V[c].a[k + 4]; } } v2.push(lay); w++; };
  /** V 세 점, H 변마다 [[자리 점], …](a→b, b→c, c→a 차례). 한 번에 한 점에서 나눈다 */
  const cut = (V, H, lay) => { let e = -1, m = 0; for (let k = 0; k < 3; k++) if (H[k].length > m) { m = H[k].length; e = k; } if (e < 0) return put(V, lay); const a = V[e], b = V[(e + 1) % 3], c = V[(e + 2) % 3], q = H[e].length >> 1, x = H[e][q]; cut([a, x, c], [H[e].slice(0, q), [], H[(e + 2) % 3]], lay); cut([x, b, c], [H[e].slice(q + 1), H[(e + 1) % 3], []], lay); };
  for (let k = 0; k < T; k++) { const i = k * 3, h0 = hits.get(i), h1 = hits.get(i + 1), h2 = hits.get(i + 2); if (!h0 && !h1 && !h2) { for (let j = 0; j < 9; j++) p2[w * 9 + j] = p[k * 9 + j]; for (let j = 0; j < 12; j++) { s2[w * 12 + j] = s[k * 12 + j]; t2[w * 12 + j] = t[k * 12 + j]; } v2.push(v[k]); w++; continue; }
    const V = [get(i), get(i + 1), get(i + 2)], on = (h, a, b) => (h || []).map(([u, f]) => ({ p: [p[f * 3], p[f * 3 + 1], p[f * 3 + 2]], a: a.a.map((z, j) => z + (b.a[j] - z) * u) })); cut(V, [on(h0, V[0], V[1]), on(h1, V[1], V[2]), on(h2, V[2], V[0])], v[k]); }
  B.p = p2; B.s = s2; B.t = t2; B.v = v2; return add;
}
