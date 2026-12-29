// 「희귀 장소」(2026-12-13 밤, 예오스: 자동 산책에 희귀 장소 가중치. 첫 대상은 급경사 구역과 계단길. 지금 갈림길 고르기는 그대로 두고,
// 반경 400m 안 희귀 장소 쪽 방향의 선택지에 가중치를 얹는다. 다녀온 곳은 한동안 낮춘다. 자동 걷기에 먼저, 자동 자전거는 급경사 구역 입구까지만).
// 장소 목록은 city/citygen.js의 rare(x, y, R)가 생성 규칙에서 계산한다(안 만들어진 구획도 된다). 여기서는 다녀온 곳을 기억하고 갈림길의 무게에 곱할 값을 준다.
//   무게: 선택지(갈림목 from → 다음 갈림목 to)가 장소에 다가가는 몫 prog(-1~1, 곧장 다가가면 1)로
//     곱 = 1 + 가장 큰 K[kind] × 세기 × 가까움 × max(0, prog). 가까움 = 1 − near × (거리 / R)(멀수록 약하다). 세기는 다녀온 뒤 hold초 동안 0, 그 뒤 ramp초 동안 1로 돌아온다.
//     계단길은 선분까지의 거리로 재고, 그 계단길 조각 자체를 고르는 선택지는 prog 1이다. 급경사 구역은 가운데까지의 거리로 잰다.
//   닿음: 계단길은 선분 위(양끝 3m 안쪽, 옆으로 3m 안), 급경사 구역은 반지름 r 안. 같은 곳을 다시 센 것은 그 장소를 leave(m) 넘게 벗어났다가 돌아온 때만.
//   걷기는 계단길·급경사 구역. 자전거는 처음에 급경사 구역만이었다(구역에 들어서면 닿은 것이라 그 뒤로는 안 끌린다 = 입구까지).
//   2026-12-14(예오스: 자전거 하차. 희귀 장소 가중치를 자동 자전거에도 계단길까지): 자전거도 계단길에 끌린다(계단 앞에서 내려 끌고 지나간다. sim.js).
//   수치는 Claude가 정했다(아래 RARE_W).
export const RARE_W = {
  R: 400, near: 0.4, hold: 900, ramp: 900, refresh: 60,
  walk: { stairs: 8.0, steep: 4.0, market: 5.0 }, bike: { stairs: 10.0, steep: 6.0 }, /* market: 시장 거리(2026-12-29, 예오스와 정한 것: 자동 산책이 시장 쪽으로 끌리게. 세기는 Claude) */ // 2026-12-14(예오스: 자동 자전거에도 계단길까지) bike.stairs를 더했다. 10.0은 Claude가 정했다(6.0으로는 30분에 한 번도 안 골랐다: 자전거는 멀리 가서 계단길 곁을 한두 번만 지난다)
  reach: { stairs: 3, edge: 3 }, leave: { stairs: 30, steep: 60, market: 25 },
};
/** 새 도시: 지금 만들어 둔 구획들의 시장 거리(city/world/shopstreets.js mk). 거리 하나가 { kind: 'market', key, P: [[a, b]…] 토막들, w 폭 }. 생성 규칙을 화면 쪽에서 다시 셈하지 않고 있는 구획에서 모은다 */
export function marketsNear(city, x, y, R) { const M = new Map(); for (const d of city.ds?.values() || []) for (const s of d.data?.N?.segs || []) { const h = s.e.tag && s.e.tag.shop; if (!h || !h.mk || h.kind === 'bar') continue; const a = [s.o[0] + s.d[0] * s.s0, s.o[1] + s.d[1] * s.s0], b = [s.o[0] + s.d[0] * s.s1, s.o[1] + s.d[1] * s.s1]; if (Math.min(Math.hypot(a[0] - x, a[1] - y), Math.hypot(b[0] - x, b[1] - y)) > R) continue; let q = M.get(h.id); if (!q) M.set(h.id, (q = { kind: 'market', key: 'mkt' + h.id, P: [], w: 2 * (s.c + s.w) })); q.P.push([a, b]); } return [...M.values()]; }
export class RareGuide {
  /** rare(x, y, R): 희귀 장소 목록(citygen). on: false면 무게를 얹지 않고 닿은 것만 센다(시험의 「전」) */
  constructor({ rare, on = true }) { this.rare = rare; this.on = on; this.t = 0; this.acc = 0; this.list = []; this.at = null; this.seenAt = new Map(); this.inside = new Set(); this.visits = new Map(); this.log = []; }
  near(x, y) { if (!this.at || Math.hypot(x - this.at[0], y - this.at[1]) > RARE_W.refresh) { this.list = this.rare(x, y, RARE_W.R + 60); this.at = [x, y]; } return this.list; }
  /** 선분 a-b 위의 자리: [옆으로 거리, 선분을 따라 t, 길이] */
  seg(q, x, y) { const dx = q.b[0] - q.a[0], dy = q.b[1] - q.a[1], L = Math.hypot(dx, dy), t = ((x - q.a[0]) * dx + (y - q.a[1]) * dy) / L, tc = Math.max(0, Math.min(L, t)); return [Math.hypot(x - q.a[0] - (dx * tc) / L, y - q.a[1] - (dy * tc) / L), t, L]; }
  dist(q, x, y) { if (q.kind === 'market') { let m = 1e9; for (const [a, b] of q.P) m = Math.min(m, this.seg({ a, b }, x, y)[0]); return m; } return q.kind === 'stairs' ? this.seg(q, x, y)[0] : Math.hypot(x - q.x, y - q.y); }
  /** 매 프레임(sim.step): 시각을 세고, 0.25초마다 닿았는지 본다 */
  tick(dt, x, y) {
    this.t += dt; this.acc += dt; if (this.acc < 0.25) return; this.acc = 0;
    for (const q of this.near(x, y)) {
      let inn, out;
      if (q.kind === 'stairs') { const [o, t, L] = this.seg(q, x, y); inn = o < RARE_W.reach.stairs && t > RARE_W.reach.edge && t < L - RARE_W.reach.edge; out = o > RARE_W.leave.stairs || t < -RARE_W.leave.stairs || t > L + RARE_W.leave.stairs; }
      else if (q.kind === 'market') { const d = this.dist(q, x, y); inn = d < q.w / 2 + 1; out = d > RARE_W.leave.market; if (out && this.inside.has(q.key)) this.seenAt.set(q.key, this.t); /* 시장은 다 걷고 벗어났을 때 다녀온 것으로 친다(들어서자마자 치면 첫 갈림목에서 빠져나간다) */ }
      else { const d = Math.hypot(x - q.x, y - q.y); inn = d < q.r; out = d > q.r + RARE_W.leave.steep; }
      if (inn && !this.inside.has(q.key)) { this.inside.add(q.key); if (q.kind !== 'market') this.seenAt.set(q.key, this.t); this.visits.set(q.key, (this.visits.get(q.key) || 0) + 1); this.log.push({ t: this.t, key: q.key, kind: q.kind }); }
      else if (out && this.inside.has(q.key)) this.inside.delete(q.key);
    }
  }
  strength(q) { const tv = this.seenAt.get(q.key); return tv === undefined ? 1 : Math.max(0, Math.min(1, (this.t - tv - RARE_W.hold) / RARE_W.ramp)); }
  /** 갈림목 from에서 to로 가는 선택지의 무게에 곱할 값. K: 종류별 세기(RARE_W.walk / RARE_W.bike) */
  mult(K, from, to) {
    if (!this.on) return 1;
    let best = 0; const L = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
    for (const q of this.near(from[0], from[1])) {
      const k = K[q.kind]; if (!k) continue; const s = this.strength(q); if (s <= 0) continue;
      const d0 = this.dist(q, from[0], from[1]); if (d0 > RARE_W.R) continue;
      let prog = (d0 - this.dist(q, to[0], to[1])) / L;
      if (q.kind === 'stairs' && this.seg(q, from[0], from[1])[0] < 1.5 && this.seg(q, to[0], to[1])[0] < 1.5) prog = 1; // 그 계단길 조각을 고르는 선택지
      if (q.kind === 'market' && this.dist(q, (from[0] + to[0]) / 2, (from[1] + to[1]) / 2) < q.w / 2 + 1) prog = 1; // 시장을 따라가는 선택지(가운데 점이 시장 위): 어귀에서 들어가고, 안에서는 끝까지 간다
      const g = k * s * (1 - RARE_W.near * (d0 / RARE_W.R)) * Math.max(0, Math.min(1, prog)); if (g > best) best = g;
    }
    return 1 + best;
  }
  /** 시험용: 종류별 닿은 횟수, 같은 곳을 다시 닿은 횟수, 닿은 곳 수 */
  stats() { const by = {}; let again = 0; for (const e of this.log) by[e.kind] = (by[e.kind] || 0) + 1; for (const v of this.visits.values()) again += Math.max(0, v - 1); return { ...by, 다시: again, 곳: this.visits.size }; }
}
