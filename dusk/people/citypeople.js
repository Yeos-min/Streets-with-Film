// 「도시」의 행인 길(4단계, 2026-12-11. 예오스: 새 화면에도 사람이 다닌다).
// 블록마다 둘레를 한 바퀴 도는 길 하나: 대지 경계에서 1.3m 바깥(보도 위, 보도 없는 길은 길 가장자리). 사람은 건물 문에서 나와 걷다가 다른 문으로 들어간다.
// 길의 양 끝(나타나고 사라지는 자리)은 그 블록에서 가장 조용한 길(등급이 낮은 길)의 가운데에 둔다.
// 아직 안 하는 것: 길 건너기(사람은 자기 블록 둘레만 돈다. 2026-12-12부터 육교로는 건넌다: bridgeRoute). 수치는 Claude가 정했다.
// 「행인 자리」(2026-12-11. 예오스: 행인이 생각보다 안 보인다. 버그 고치고 내 주변에 생기게. 멀리 있는 행인은 반투명 그림자라 어차피 잘 안 보인다)
//   고친 버그: 길 목록을 바꿀 때 멀어진 사람을 지우고 1.4초에 한 명씩만 채워서, 걷는 동안 평균 28명 중 13명만 있었다(0명일 때도). 이제 지운 만큼 바로 채운다.
//   내 주변: 블록 길은 가운데가 75m 안인 것만 쓰고 50m 밖은 멀수록 덜 고른다(75m에서 0.3배). 95m 넘게 멀어진 사람은 지운다. 번화가 무게는 3배에서 1.6배로(골목에도 사람이 다니게).
//   바로 채우는 사람은 내 뒤쪽(14m 밖)이나 50m 밖에 둔다(눈앞에서 갑자기 나타나지 않게). 반지름·무게·거리는 Claude가 정했다.
// 「행인 밀도」(2026-12-11, 예오스: 예전 1자 거리만큼, B안) 사람 72명, 반지름 120m → 75m. 예전 거리는 보도 1m에 0.052명이었다(28명 / 540m).
// 길을 만드는 곳은 routes.js다(2026-12-26, 웹 워커). 구획마다 d.data.routes에 들어 있다.

// 「행인 흩뿌리기」(2026-12-12, 예오스: 사람 많은 건 좋은데 너무 몰려 있다. 가까울수록 많게, 멀수록 적게) 사람 수(72)는 그대로 두고 반지름 75m → 150m로 넓힌다.
//   블록 길의 무게: 길이 × (번화가 1.6) × 1/(1+(r/45)²)(r: 길 가운데까지 거리. 45m에서 절반, 90m에서 1/5, 150m에서 1/12). 170m 넘게 멀어진 사람은 지운다. 수치는 Claude가 정했다
// 「역 앞」(2026-12-27) 역 입구가 붙은 보도(routes.js gateRoutes)는 무게 12: 75m 길에 늘 대여섯 명이 있다(역까지 오가는 길이 짧아 금방 사라져서 무게가 커야 한다). 값은 Claude의 어림
const NEAR = 50, FAR_R = 150, KEEP = 170, FALL = 45, GATE = 12;
/** 내 둘레 구획의 길 목록. 무게: 번화가 블록과 가까운 블록에 사람이 더 많다 */
export function cityRoutes(city, x, y) {
  const out = [];
  for (const d of city.ds.values()) {
    if (d.level !== 'full' || city.dist(d.i, d.j, x, y) > FAR_R + 40) continue;
    for (const R of d.data.routes) { const r = Math.hypot(R.c[0] - x, R.c[1] - y); if (r > FAR_R) continue; R.w = R.L * (R.bridge ? 2.5 : R.gate ? GATE : R.mk ? 3.6 : R.shop ? 2.2 : R.busy ? 1.6 : 1) / (1 + (r / FALL) ** 2); out.push(R); }
  }
  return out;
}
/** 길 목록을 바꾼다: 없어진 길 위의 사람과 멀어진 사람은 지우고, 모자란 만큼 바로 채운다(yaw: 내가 보는 쪽. 채우는 사람은 내 뒤나 60m 밖에) */
export function setRoutes(crowd, routes, x, y, yaw = null) {
  const old = crowd.routes; crowd.routes = routes; crowd.wsum = routes.reduce((a, r) => a + (r.w ?? r.L), 0);
  crowd.ps = crowd.ps.filter(p => { const i = routes.indexOf(old[p.r]); if (i < 0 || Math.hypot(p.x - x, p.y - y) > KEEP) return false; p.r = i; return true; });
  if (!routes.length) return;
  const fx = yaw === null ? 0 : -Math.sin(yaw), fy = yaw === null ? 0 : Math.cos(yaw);
  for (let tries = 0; crowd.ps.length < crowd.n && tries < 400; tries++) {
    const r = crowd.pickRoute(), R = routes[r], p = crowd.make(r, 3 + crowd.rng() * (R.L - 6), crowd.rng() < 0.5 ? 1 : -1, 'walk');
    const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy);
    if (d < 14 || d > FAR_R || (d < NEAR && dx * fx + dy * fy > -0.2 * d) || !crowd.clear(p, 2.0)) continue;
    if (crowd.cars && crowd.cars().some(c => Math.hypot(c.x - p.x, c.y - p.y) < 4)) continue; // 차 위에 나타나지 않는다
    crowd.goal(p, false); crowd.ps.push(p);
  }
}
