// 우리 집(2026-12-29, 예오스: 공동현관에서 나올 때 건물에서 나온 것이 아니라 갑자기 도로에 나온 느낌이다. 뒤를 돌아보면 건물이 없다).
//   도시에 있는 7층 맨션 가운데 고른 것이 우리 집이다(tools/homefind.mjs가 찾고 data/homes.json에 적는다). 방의 창밖, 엘리베이터 창, 나오는 현관이 다 이 건물 하나다.
//   건물을 지을 때(buildings/kit/build.js) 이 자리의 현관은 유리판을 붙이지 않고 비워 둔다. 그 안에 진짜 현관(home.js)이 들어간다.
export const HOMES = { list: [] };
/** 현관 유리 한가운데가 (x, y)인 집. 없으면 null */
export const homeAt = (x, y, r = 0.7) => HOMES.list.find(h => Math.abs(h.m[0] - x) < r && Math.abs(h.m[1] - y) < r) || null;
/** 현관이 길보다 물러난 깊이(m): 처마 밑. 안쪽 방의 크기는 home.js */
export const PORCH = 1.1;
