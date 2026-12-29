// 「가게 안」 그림 판 목록 (2026-12-13~). rooms.js가 읽는다. 시험장: lab/rooms.html, 거리: dusk.html?room=img
// 그림은 예오스가 만들어 lab/rooms_src/<dir>/ 에 넣는다(투명 배경 PNG, 정면 입면도).
//
// 종류 하나:
//   name  시험장 버튼 이름
//   kind  기존 종류 자리(0 찻집, 1 레코드점, 2 서점, 3 옷가게, 4 식당, 5 전파상, 6 편의점)면 그 종류를 그림으로 바꾼다. -1이면 새 종류(시험장에서만 보인다).
//   dir   그림 폴더 이름
//   E     가게 빛을 얼마나 곱할지(그림에 불빛이 이미 칠해져 있으면 낮게). D 안쪽 벽 깊이(m).
//   ceil  천장 0 어두운 나무 1 작은 등 2 조명판 3 형광등 줄 4 편의점 빛 줄.  flr 바닥 0 나무 1 타일
//   layers  앞에서부터 판(최대 4장): z 유리 뒤 깊이(m), top 윗면 높이(m, 탁자·카운터처럼 위가 평평하면. 없으면 0)
//   back    안쪽 벽(변형 최대 4장, 가게마다 하나 고른다)
// 판 그림 하나: f 파일, x0~x1 쓸 가로 범위(px, 이 폭이 판 한 주기로 되풀이된다), fy 바닥 줄(px), ppm 1m당 px.
//   fy 아래와 x0~x1 바깥은 안 쓴다. 판 높이는 바닥에서 3m까지.
// 수치는 Claude가 그림에서 잰 것(탁자 0.75m, 카운터 1.05m, 벽 허리판 0.9m 기준).
export const ROOM_IMGS = [
  {
    name: '찻집', kind: 0, dir: '찻집', E: 0.6, D: 3.6, ceil: 0, flr: 0,
    layers: [
      { f: 'front.png', z: 0.95, top: 0.75, x0: 0, x1: 864, fy: 971, ppm: 235 },
      { f: 'mid.png', z: 2.2, top: 1.05, x0: 0, x1: 700, fy: 1095, ppm: 183 },
    ],
    back: [
      { f: 'back.png', x0: 105, x1: 755, fy: 1005, ppm: 239 }, // 기둥 가운데서 기둥 가운데까지(이음매가 기둥에 숨는다)
    ],
  },
];

// ── 사진 판(2026-12-24, 예오스가 제미나이로 뽑고 Claude가 자름: tools/gemini_cut.py) ──
// 거리에 늘 켜져 있다. 종류 번호는 7부터. 새 건물(kit/build.js)이 업종에 맞춰 고른다. f: dusk/models/rooms/<f>.webp(가로 = P m, 세로 = 3m), z: 유리 뒤 깊이(m)
export const PHOTO_W = 2048; // 판 한 장의 가로 칸(세로는 절반)
export const ROOM_PHOTOS = [
  { name: '과일가게', E: 0.62, D: 3.4, ceil: 3, flr: 1, layers: [{ f: 'fruit_m', z: 1.1, P: 4.339 }], back: { f: 'fruit_b', P: 5.584 } },
  { name: '라멘집', E: 0.62, D: 3.2, ceil: 3, flr: 1, layers: [{ f: 'ramen_m', z: 1.45, P: 2.523 }], back: { f: 'ramen_b', P: 4.348 } },
  { name: '약국', E: 0.62, D: 4.6, ceil: 4, flr: 1, layers: [{ f: 'drug_m', z: 1.2, P: 3.967 }, { f: 'drug_m', z: 2.7, P: 3.967 }], back: { f: 'drug_b', P: 5.855 } },
  { name: '책방', E: 0.62, D: 3.8, ceil: 3, flr: 1, layers: [{ f: 'book_m', z: 1.0, P: 3.93 }], back: { f: 'book_b', P: 5.272 } },
];
