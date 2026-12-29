// 「칠 입히기」(2026-12-24, claude.ai의 Claude. 예오스: 도로 위 선·글자가 공중에 떴다): 건널목·정지선·노면 글자를 진짜 길바닥 삼각형에 맞춰 잘라 붙인다.
//   까닭: 칠은 네 귀만 땅에 닿은 큰 판이고 길은 3m마다 꺾여서 가운데가 5cm까지 뜨거나 묻혔다. 묻히지 않게 깊이를 30cm 당겨 두었더니 GI가 그 깊이를 읽고 칠 밑에 그늘을 깔았다
const LIFT = 0.003;
/** PT(칠 통)를 F(바닥 통)의 차도(종류 0)와 extra([[x, y, z] × 3])에 입힌다. 길이 없는 데는 전대로 둔다 */
export function drape(PT, F, extra = [], kind = 0) { // kind: 입힐 바닥의 종류(0 차도, 1 보도). 보도에 입힐 때는 보도가 없는 데를 버린다(다른 구획의 보도는 그 구획이 그린다)
  if (!PT.p.length) return; const C = 3, G = new Map(), T = [], bb = [1e9, -1e9, 1e9, -1e9]; for (let i = 0; i < PT.p.length; i += 3) { bb[0] = Math.min(bb[0], PT.p[i]); bb[1] = Math.max(bb[1], PT.p[i]); bb[2] = Math.min(bb[2], -PT.p[i + 2]); bb[3] = Math.max(bb[3], -PT.p[i + 2]); }
  const add = (a, b, c) => { const x0 = Math.min(a[0], b[0], c[0]), x1 = Math.max(a[0], b[0], c[0]), y0 = Math.min(a[1], b[1], c[1]), y1 = Math.max(a[1], b[1], c[1]); if (x1 < bb[0] || x0 > bb[1] || y1 < bb[2] || y0 > bb[3]) return; let S = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (Math.abs(S) < 1e-7) return; if (S < 0) { [b, c] = [c, b]; S = -S; }
    const id = T.push({ a, b, c, S, x0, x1, y0, y1, h: (a[2] + b[2] + c[2]) / 3 }) - 1; for (let i = Math.floor(x0 / C); i <= Math.floor(x1 / C); i++) for (let j = Math.floor(y0 / C); j <= Math.floor(y1 / C); j++) { const k = i + ',' + j; (G.get(k) || G.set(k, []).get(k)).push(id); } };
  for (let i = 0; i < F.p.length; i += 9) { if (Math.floor(F.s[(i / 3) * 4] + 0.5) !== kind) continue; const v = o => [F.p[i + o], -F.p[i + o + 2], F.p[i + o + 1]]; add(v(0), v(3), v(6)); }
  for (const t of extra) add(...t);
  const p = PT.p, s = PT.s, t = PT.t; PT.p = []; PT.s = []; PT.t = []; let kept = 0;
  for (let i = 0; i < p.length; i += 9) {
    const n = i / 3, V = [0, 1, 2].map(k => ({ x: p[i + k * 3], y: -p[i + k * 3 + 2], z: p[i + k * 3 + 1], s: s.slice((n + k) * 4, (n + k) * 4 + 4) })), tt = t.slice(n * 4, n * 4 + 4), S0 = (V[1].x - V[0].x) * (V[2].y - V[0].y) - (V[1].y - V[0].y) * (V[2].x - V[0].x), area = Math.abs(S0), hp = (V[0].z + V[1].z + V[2].z) / 3; if (area < 1e-9) continue;
    const x0 = Math.min(V[0].x, V[1].x, V[2].x), x1 = Math.max(V[0].x, V[1].x, V[2].x), y0 = Math.min(V[0].y, V[1].y, V[2].y), y1 = Math.max(V[0].y, V[1].y, V[2].y), ids = new Set(); for (let a = Math.floor(x0 / C); a <= Math.floor(x1 / C); a++) for (let b = Math.floor(y0 / C); b <= Math.floor(y1 / C); b++) for (const id of G.get(a + ',' + b) || []) ids.add(id);
    const at = (x, y) => { const u = ((V[1].x - V[0].x) * (y - V[0].y) - (V[1].y - V[0].y) * (x - V[0].x)) / S0, w = ((x - V[0].x) * (V[2].y - V[0].y) - (y - V[0].y) * (V[2].x - V[0].x)) / S0; return [0, 1, 2, 3].map(k => V[0].s[k] * (1 - u - w) + V[1].s[k] * w + V[2].s[k] * u); };
    let got = 0; const put = (P, z) => { for (let k = 1; k + 1 < P.length; k++) for (const q of [P[0], P[k], P[k + 1]]) { PT.p.push(q[0], z(q), -q[1]); PT.s.push(...at(q[0], q[1])); PT.t.push(...tt); } };
    for (const id of ids) { const r = T[id]; if (r.x1 <= x0 || r.x0 >= x1 || r.y1 <= y0 || r.y0 >= y1 || Math.abs(r.h - hp) > 2.4) continue; /* 고가의 상판에 밑의 길의 칠이 같이 붙던 것(2026-12-28): 높이가 다른 층은 뺀다 */ let P = V.map(v => [v.x, v.y]);
      for (const [a, b] of [[r.a, r.b], [r.b, r.c], [r.c, r.a]]) { const side = q => (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]), O = []; for (let k = 0; k < P.length; k++) { const m = P[k], n2 = P[(k + 1) % P.length], d0 = side(m), d1 = side(n2); if (d0 >= 0) O.push(m); if (d0 >= 0 !== d1 >= 0) { const f = d0 / (d0 - d1); O.push([m[0] + (n2[0] - m[0]) * f, m[1] + (n2[1] - m[1]) * f]); } } P = O; if (P.length < 3) break; }
      if (P.length < 3) continue; let A = 0; for (let k = 0; k < P.length; k++) { const m = P[k], n2 = P[(k + 1) % P.length]; A += m[0] * n2[1] - n2[0] * m[1]; } A = Math.abs(A); if (A < 1e-6) continue; got += A;
      const z = q => { const u = ((r.b[0] - r.a[0]) * (q[1] - r.a[1]) - (r.b[1] - r.a[1]) * (q[0] - r.a[0])) / r.S, w = ((q[0] - r.a[0]) * (r.c[1] - r.a[1]) - (q[1] - r.a[1]) * (r.c[0] - r.a[0])) / r.S; return r.a[2] * (1 - u - w) + r.b[2] * w + r.c[2] * u + LIFT; }; put(P, z); }
    if (!kind && got < area * 0.97) { kept++; for (let k = 0; k < 3; k++) { PT.p.push(p[i + k * 3], p[i + k * 3 + 1], p[i + k * 3 + 2]); PT.s.push(...V[k].s); PT.t.push(...tt); } } // 길이 다 안 깔린 데(다른 구획의 교차로)
  }
  return kept;
}
