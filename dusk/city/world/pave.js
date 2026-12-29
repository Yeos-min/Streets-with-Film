// 인도 바닥(2026-12-23, 예오스: 셋을 동네에 따라 섞자): 길 가운데 자리와 폭 → 바닥 종류와 점자 블록. 근거는 조사/2026-12-23_보도블럭.md
//   1 콘크리트 평판, 2 물결 블록(벽돌빛·잿빛, 상점가·역 앞), 3 고운 아스팔트, 4 물결 블록(베이지, 도심 큰길)
// 거리(m)는 Claude가 정했다. shop: 작은 역·큰 역·중심에서 상점가로 보는 거리, slab: 두 차로 길에 평판을 까는 거리, tact: 점자 블록을 까는 거리(1985년 건설성 지침: 역과 시설을 잇는 길)
export const PAVE = { shop: 220, shopBig: 380, core: 900, slab: 700, tact: 260, tactBig: 500 };
export function paver(baked) {
  const S = baked.stations, B = S.filter(s => s.big), C = baked.centers.filter(c => c.lv < 3), L = baked.centers.filter(c => c.lv >= 3), near = (Q, x, y) => { let m = 1e18; for (const q of Q) { const dx = q.x - x, dy = q.y - y, d = dx * dx + dy * dy; if (d < m) m = d; } return Math.sqrt(m); };
  return (x, y, w) => {
    const s = near(S, x, y), b = near(B, x, y), c = near(C, x, y), l = near(L, x, y), hub = Math.min(b, c), big = w >= 19.5;
    const pave = big ? (hub < PAVE.core ? 4 : 1) : s < PAVE.shop || hub < PAVE.shopBig || l < PAVE.shop ? 2 : w >= 13 && Math.min(s, hub) < PAVE.slab ? 1 : 3;
    return { pave, tact: s < PAVE.tact || hub < PAVE.tactBig };
  };
}
