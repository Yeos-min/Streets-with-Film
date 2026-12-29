// 끝없는 도시의 길 그물(4단계, 2026-12-11. 예오스: 사방으로 이어지는 동네). 규칙과 수치는 전부 Claude가 정했다(예오스가 정한 값 아님).
// 순수 계산이다(three.js 없음). 같은 시드면 어디서 계산해도 같은 길이 나온다.
//
// 전역 격자: 세로줄 k(x)와 가로줄 m(y)이 44m쯤마다 있고, 줄이 만나는 곳이 교차점 (k, m)이다.
//   줄의 등급: 번호를 12로 나눈 나머지가 0이면 A(4차로, 528m마다), 4·8이면 B(2차로), 나머지는 C(6m)나 D(4m 골목).
//   동네(줄 4칸 = 176m쯤, B·A 길로 둘러싸인 칸)마다 결이 있다: 가로결 H(홀수 세로줄을 없앤다 → 가로로 긴 88×44 블록),
//   세로결 V(홀수 가로줄을 없앤다), 잔결 F(다 둔다, 44×44), 큰결 W(홀수 줄을 다 없앤다, 88×88).
//   결이 다른 동네가 만나는 B·A 길에서 없어진 줄이 T자로 끝난다. 막다른 길과 꺾인 길 끝은 생기지 않는다.
// 「길 규칙 바꾸기」(2026-12-11, 예오스: 길이 너무 일직선이다. C·D는 블록마다 꺾고, B는 완만하게 굽히고, A는 곧게, 어긋난 T자도 넣는다)
//   교차점 자리: 줄마다 교차점에서 옆으로 옮긴다. A는 0. B는 긴 물결(±7m, 줄 6칸 = 264m쯤마다 매듭). C·D는 교차점마다 따로(±6m, 가운데에 몰린 분포).
//   길은 네거리에서만 꺾인다: 길이 곧게 지나가기만 하는 자리(T자의 지나가는 쪽, 갈림목이 아닌 자리)는 양쪽 가장 가까운 네거리·길 끝을 이은 곧은 선 위에 놓는다.
//     (그래서 블록의 변 가운데가 꺾이지 않는다. 필지 나누기(lots.js)와 모퉁이 계산(roadnet.js)이 변 가운데의 얕은 꺾임을 다루지 못한다)
//   어긋난 T자(食い違い): B·A 사이의 띠(줄 4칸) 가운데 35%는 '짝 띠'다. 짝 띠에서는 첫째 줄과 둘째 줄이 18m 떨어진 두 자리(띠의 큰길에서 57m, 75m)로 당겨지고,
//     구간(가운데 줄 = 4로 나눈 나머지가 2인 가로줄에서 다음 그런 줄까지, 176m쯤)마다 둘 중 하나만 있다. 이웃 구간이 다른 쪽을 고르면 그 가로줄에서 길이 18m 어긋난다.
//     짝 띠의 셋째 줄은 늘 있다(블록이 너무 넓어지지 않게). 세로 짝 띠와 가로 짝 띠가 겹치는 칸에서는 어긋나지 않는다(둘 다 가던 쪽으로 간다).
//     어긋난 두 T자의 땅 높이는 같다(둘 사이 18m가 급한 비탈이 되지 않게. hfix).
// 구획(district): 한 변 S = 200m의 네모 칸 (i, j). 구획마다 둘레를 넉넉히 넓힌 창으로 길 그물을 잘라 buildNet에 넘기고,
//   그 구획 '것'(가운데 점이 구획 안에 있는 길·교차로·블록)만 만든다. 이웃 구획도 같은 교차로를 똑같이 계산하므로 이음매가 맞는다.
// 땅 높이: 부드러운 잡음. 1/3쯤은 평지(0m)이고 나머지는 언덕(높은 곳 18~24m, 고갯마루가 군데군데). 큰길(A·B)은 길을 따라 높이를 고르게 해서 골목보다 완만하다.
//
// 「2단계 준비」(2026-12-14, 예오스: 길 그물을 실제 도시 코드에 넣는다. 첫 걸음은 준비만, 화면은 지금과 같아야 한다. 설계_길그물.md 11-2의 1)
//   자리를 만들었다(이름과 나눈 방식은 Claude가 정했다). 「2단계 2」(같은 날)에서 변형에 가(모퉁이 흔들기 100m)를 넣었다. 층 0~2는 아직 비어 있다. makeCity(시드, null, { jit: 0 })은 흔들기 전의 도시다(전과 한 글자도 다르지 않다).
//   좌표가 둘이다: 줄 좌표(지금까지의 자리. gpos)와 세계 좌표(화면에 놓이는 자리. pos). 변형(warp)이 없으면 둘은 같다.
//     - 이 파일 안의 규칙(길의 있고 없음, 땅 높이, 급경사 구역, 편의점, 연대)은 전부 줄 좌표에서 계산한다. 밖으로 나가는 자리만 세계 좌표로 옮기고(pos, district의 교차점),
//       밖에서 세계 좌표로 묻는 것(height, era, steep, konAt, shopStreet)은 줄 좌표로 거꾸로 옮긴 뒤 묻는다(unwarp).
//     - 거꾸로 옮기기는 격자 칸을 걸어서 찾는다: 그 점이 든 칸(옮겨진 네 교차점의 네모)을 찾고 칸 안에서는 쌍선형을 거꾸로 푼다. 변형 식을 되풀이해 풀지 않는다(교차점 자리는 기억해 둔 것을 쓴다).
//     - 구획의 창은 줄 좌표에서 잡는다(district). 변형이 있으면 「구획 + 135m」를 거꾸로 옮겨 그것을 덮는 줄 좌표의 네모에서 전과 같은 규칙으로 창을 잡고, 길도 줄 좌표에서 자른 뒤 교차점 자리만 옮긴다.
//       그러면 창의 둘레가 네모가 아니라 다각형이 된다: 둘레 순서를 spec.rim으로 넘긴다(roads/roadnet.js buildNet).
//     - 길이로 정하는 것(계단길의 경사, 급경사 구역을 고르는 조각의 길이)은 세계 좌표의 길이로 잰다(wlen). 밖으로 나가는 자리(rare·steepZone·fixedZones)는 세계 좌표로 옮겨서 낸다.
//       아직 줄 좌표에서 보는 것: 급경사 구역의 반지름과 둔덕(줄 좌표의 원이라 세계에서는 조금 찌그러진 원이다), shopStreet의 길 방향(꺼져 있다).
//   길 조각의 속성(설계 10-1)은 tag(무리, 줄, 자리)가 돌려주고 spec.roads[].tag → buildNet의 edge.tag로 실려 간다. 지금은 늘 null이다.
//   층 0~2(설계 1절)는 frame(뼈대 줄의 종류)·zoneAt(구역의 성격)·siteAt(부지)이다. 지금은 전부 '없다'를 돌려준다.
// 「2단계 3-1」(2026-12-14, 예오스: 뼈대 줄 가운데 좁아지는 구간과 강만 실제 도시에 넣는다. 설계_길그물.md 4절·6-1). 아래 것들의 자리와 값 가운데 예오스가 정한 것은 물결의 크기·바닥 한도 88m·좁은 띠 286m·다리의 비율·좁아지는 구간의 비율이고, 나머지는 Claude가 정했다
//   - 층 0(frame): 가로줄의 4차로 줄 자리 몇 개가 강이다. 강 줄에는 길이 없다. 강 줄의 양옆 줄은 강변 길(늘 있다, 6m 길), 그 사이가 강 통로다.
//   - 세로줄은 다리가 놓이는 줄만 강 통로를 건넌다(4차로 늘 · 2차로 55% · 짝수 줄 12%는 보행 다리). 나머지는 강변 길에서 T자로 끝난다. 다리는 강변 길 갈림목에서 갈림목까지 곧은 길 하나다(tag.bridge).
//   - 변형(warp)에 강의 물결과 둘레 격자 휘기·건너는 길 돌리기가 더해졌다(frameWarp). 강변 길의 갈림목은 변형을 그대로 받는다(다른 T자처럼 양쪽 닻 사이에 곧게 놓지 않는다).
//   - 강 옆 구역은 눌린다: 띠 안의 줄끼리도 자리를 본다(drop). 강가의 좁은 띠(폭 286m 아래)는 안쪽 길을 비운다(strip. 강변 공원이 될 자리. 공원은 아직 없다).
//   - 땅: 강 가운데에서 60m까지 높이 0(height), 강 통로의 갈림목 높이 0(nodeH). 강 블록은 landAt·spec.land가 'water'로 알려 준다(필지 없음, 밑판이 물 면. lots/lots.js·lots/ground.js).
//   - 좁아지는 구간(lane2): 4차로 줄의 구역 변 하나가 2차로. 길 그물에서는 등급 B + tag.wide(roads/roadnet.js CLS_WIDE). vcls·hcls는 A 그대로이고 차는 lanes2()를 보고 2차로처럼 다닌다.
//   - makeCity(seed, null, { frame: false }): 뼈대 줄을 끈 도시(2단계 2의 도시와 같다. 견줘 보는 용도)
// 「2단계 3-2a」(2026-12-15, 예오스: 선로만 실제 도시에 넣는다. 역과 도시 고속형 고가는 3-2b. 설계_길그물.md 5절·6-2). 물결 ±60/700 + ±150/2,000m·남북만·높이의 몫은 예오스가 정한 값, 나머지는 Claude가 정했다
//   - 층 0(frame): 세로줄의 4차로 줄 자리 몇 개가 선로다(뽑는 식·소금은 시안과 같다). 선로 줄에는 길이 없다. 양옆 줄(가운데에서 50m)은 선로 옆 길로 늘 있다. 그 사이가 선로 통로(땅 'rail', 필지 없음).
//   - 변형: 강과 같은 식(lineOff에 선로의 물결, 둘레 격자 휘기·통로는 안 누름·건너는 길 돌리기). 선로에는 바닥 한도가 없다(시안과 같다). 선로 옆 길의 갈림목은 변형을 그대로 받는다.
//   - 높이(railZ0): 1,056m 토막마다 땅 0 · 둑 4.8 · 고가 8.2m(40·25·35%), 토막 사이 약 320m에 걸쳐 오르내린다. 시작 동쪽 선로는 지정(FIXR).
//   - 건너는 길(crossKind, 설계 5-2): 가로줄이 통로를 건너는 조각은 선로 옆 길 갈림목에서 갈림목까지 곧은 길 하나다. 종류 xing 건널목 · under 밑으로(굴다리, 고가 밑) · dip 4차로가 밑으로 ·
//     fly 4차로가 고가차도로 넘는 자리(예오스: 3D에서는 늘 열린 건널목으로 둔다. 오르내림은 4단계) · low 낮은 굴다리(foot: 사람만). 끊기는 줄은 선로 옆 길에서 T자로 끝난다.
//   - 굴다리(예오스): 길은 파지 않는다. 길이 밑으로 지나는 자리에서는 선로가 높이 제한 + 구조 두께(RAIL.deck)만큼 서 있어야 하고, 모자라면 그 둘레의 선로를 올린다(railZ, 기울기 RAIL.grade 3.5%: 일본 철도의 한계).
//     그래서 땅 위여야 하는 자리가 뜨면(예오스): 건널목은 끊고(선로 옆 길에서 T자), 땅 위 역은 그 토막의 다른 후보 자리로 옮긴다(후보가 다 안 되면 그 토막에는 역이 없다).
//   - 역(station): 자리만 계산한다(시안과 같은 식. 시작 동쪽 고가 역은 지정). 땅 위 역 둘레에서는 역 앞 길만 건넌다. 광장은 3-2b.
//   - makeCity(seed, null, { rail: false }): 선로를 끈 도시(3-1의 도시와 같다. 견줘 보는 용도)
// 「묶음 4: 깎은 선로와 고가차도 자리 정리」(2026-12-20, 예오스. 페이블_할일.md). 깎음 깊이·몫·다리 밑 높이·해시는 Claude가 정했다
//   - 높이 종류에 깎음(掘割, 'c': 선로 바닥이 땅보다 RAIL.Z.c 6.5m 아래)을 더했다. 땅 위 토막(railMode0이 'g') 가운데 양옆 토막의 하나 이상이 땅 위이고 강이 지나지 않는 것의 RAIL.cut.p다(처음 65% → 예오스, 2026-12-20: 1. 될 수 있는 토막은 다 깎음이다).
//     오르내림은 둑과 같은 길이(토막의 0.3, 약 320m)다. 옆 토막이 둑·고가면 한 번에 오르지 않고 깎음 → 땅(토막 안쪽에서) → 둑·고가로 두 번 오른다(한 번에 가면 기울기가 평균 3.6~4.6%가 된다).
//   - 깎음 구간을 건너는 길('over'): 길은 평지 그대로 다리다. 선로 바닥이 다리 밑 높이(RAIL.cut.need 6.3m = 다리 두께 1m + 레일 위 4.5m + 자갈·침목·레일 0.8m)만큼 내려간 자리에서만 2차로는 늘, 6m 길은 35%, 골목은 20%가 사람만 건너는 다리(foot)로 건넌다.
//     4차로는 늘 건넌다: 오르내리는 구간(선로가 땅 밑 0.6m ~ 6.3m)이면 그 둘레의 선로를 더 깎는다(dig. 둑 올리기와 같은 기울기 3.5%). 깎기가 둑 올리기보다 먼저다: 그래서 높이가 모자라게 된 굴다리는 끊는다(crossKind).
//   - 고가차도 자리(4차로가 땅 위 선로를 건너는 자리): 깎음 구간이면 다리('over'). 나머지는 해시로 반반(flyPlan): 반은 선로를 둑으로 올려 4차로가 밑으로('dip', 둑 올리기 규칙 그대로. was: 'fly'),
//     반은 「고가차도 예정」('fly': 표시만 하고 3D는 전처럼 늘 열린 건널목. 진짜 고가차도는 따로 된 일). 시작 지점 1~2km 안(RAIL.plan)에 예정이 하나도 없으면 그 안의 후보 하나를 예정으로 한다.
//   - 둑으로 올리면 그 오르막이 땅 위 역의 승강장에 닿는 고가차도 자리는 「고가차도 예정」이다(예오스, 2026-12-20: 둑으로 올리면 승강장 자리가 없어져 역이 준다 → 처음엔 역이 서는 토막이면 다, 같은 날 닿을 때만으로 좁혔다). 역은 고가차도 자리를 다 예정으로 놓고 고른 것으로 본다(stPre·stSeg).
//   - 역은 깎음 구간에 두지 않는다(3-2b에서 정한다). → 3-2b 1걸음에서 깎음 역을 넣었다(아래).
// 「3-2b 역, 1걸음: 역 뼈대」(2026-12-20, 예오스. 페이블_할일.md 「3-2b 역」. 규칙과 2D 지도만이고 3D는 2·3걸음). 몫(깎음 역 1/3, 광장 1/3)은 예오스가 정한 시작 값, 나머지 수치는 Claude
//   - 역의 종류(stKind): 땅 위 'g' · 둑 'b' · 고가 'v' · 깎음 'c'(메지로역처럼 선로는 깎은 바닥, 역 건물은 길 높이). 깎음 토막은 셋에 하나(RAIL.cutSt)에 역이 선다: 승강장 다섯 줄이 다 깎은 바닥이고 역 앞 길(2차로)이 다리로 건너는 자리.
//   - 승강장 구간은 역 앞 길에서 선로를 따라 양쪽 85m(RAIL.plat 170m. 세계 거리로 잰다. 전에는 줄 좌표 ±85라 세계에서 63~263m였다). 역 앞 길 ±2줄 밖으로는 나가지 않아서 좁아지는 구간의 역은 승강장이 짧다.
//   - 승강장 구간에서는 선로 띠가 넓어진다(가운데 ±5 → ±7.5m. roads/railsplit.js BAND.plat: 양쪽에 승강장 한 줄씩).
//   - 역 부지(stInfo): 정면 쪽(side) 선로 옆 띠에서, 역 앞 길의 한쪽(half: 북 +1, 남 -1)에 둔다. 광장 있는 역(RAIL.plazaP 1/3)은 역 앞 길에서 승강장 끝까지(약 77 × 40m), 없는 역은 역 앞 길에서 RAIL.bld(30m)까지(역 건물 + 자전거 주차장).
//     나머지 띠(정면 쪽의 다른 반, 뒤쪽)는 전처럼 뒤가 선로인 필지다(전에는 승강장 구간에 걸리는 띠를 통째로 비웠다).
//     half: 4줄 떨어진 4차로가 「고가차도 예정」이면 그 반대쪽(예오스: 나중에 경사로가 4차로를 따라 양쪽 250~300m 붙는다. 광장·역 건물을 그쪽에 두지 않는다), 아니면 해시.
//     고른 쪽이 강(건너는 길 없이 강 줄까지 이어지는 통로 블록은 통째로 물이다)이나 강가의 빈 띠면 반대쪽으로 옮기고, 양쪽 다 그러면 부지가 없다(par null).
//   - 5단계(승강장 들어가기)를 위해 역마다 남기는 것(stInfo): 승강장 높이(platZ)·승강장 구간(t0~t1)·개찰구 자리(gate)·계단 자리(stairs). 개찰구·계단 자리는 2걸음에서 역 건물을 놓으며 확정한다.
//   - 「1걸음 뒤 손보기」(2026-12-20, 예오스): 승강장이 강에 걸리거나 부지를 둘 데가 없는 역은 강에서 먼 쪽 다음 후보 줄로 옮기고, 옮길 데가 없으면 그 토막에는 역을 두지 않는다(stRaw의 rivDir).
//     「걸린다」는 역 앞 길 ±2줄부터 강 줄까지 선로를 건너는 길이 없다는 것이다: 그 통로 블록은 강 블록과 한 덩어리가 되어, 구획에 따라 물·선로 띠·필지로 나온다. 강가의 빈 띠 옆도 걸린 것이다.
//     길 그물이 멈추던 두 가지도 같이 고쳤다: 좁은 띠의 경계 줄(room의 chordScale), 길게 눌린 짝 띠(track의 TRACK_LIM).
//   - makeCity(seed, null, { station: false }): 3-2b 전의 도시(견줘 보는 용도)
//   (묶음 4) makeCity(seed, null, { cut: false }): 묶음 4 전의 도시(견줘 보는 용도. 3-2b도 같이 꺼진다)

export const CITY = { S: 200, P: 44, J: 6, JC: 3.5, JB: 7, JP: 4.5, PAIR: 0.35, TA: 57, TB: 75, R: 70, JIT: 100, ROOM: 4 }; // JIT: 「가. 모퉁이 흔들기」의 가장 큰 거리(m. 예오스가 정한 값). ROOM: 눌린 자리에서 길 토막에 남겨야 하는 곧은 구간(m)
const mod = (n, d) => ((n % d) + d) % d;
const lerp = (a, b, t) => a + (b - a) * t;

export function makeCity(seed = 11, hillOpt = null, lab = null) { // hillOpt: 언덕 수치를 바꿔 보는 시험용. lab: 견줘 보는 용도({ jit: 0 } 흔들기 전의 도시, { frame: false } 흔들기만 한 도시(뼈대 줄 없음), { warp: { fwd(gx, gy) → [x, y] } } 다른 변형 식). 화면은 주지 않는다
  const { S, P, J, JC, JB, JP, PAIR, TA, TB, ROOM } = CITY;
  const hash = (a, b, c = 0) => { let h = (Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul((c + seed * 101) | 0, 1274126177)) | 0; h = Math.imul(h ^ (h >>> 13), 1103515245); h = Math.imul(h ^ (h >>> 15), 2246822519); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
  // ── 줄 ──
  const rank = n => { const r = mod(n, 12); return r === 0 ? 'A' : r % 4 === 0 ? 'B' : null; };
  const base = n => { const r = mod(n, 12), q = mod(n, 4); return n * P + (r === 1 ? 6 : r === 11 ? -6 : q === 1 ? 2 : q === 3 ? -2 : 0); }; // A·B 옆 칸은 조금 넓게
  // ── 층 0. 뼈대 줄(2단계 3-1, 2026-12-14. 예오스: 뼈대 줄 가운데 「좁아지는 구간」과 「강」만 넣는다. 선로·도시 고속형 고가는 3-2) ── 설계_길그물.md 1-4·4절·6-1
  //   4차로 줄 자리(줄 번호 12N)의 종류를 해시로 뽑는다. 뽑는 식과 소금은 시안(map/draft.js의 frame·lane2. 옵션 rev2)과 같다:
  //     가로줄은 다섯 개 묶음마다 강 후보 하나(80%), 세로줄은 네 개 묶음마다 선로 후보 하나(85%). 이웃한 두 줄이 다 강(선로)이 되지는 않는다. 남은 줄은 열두 개 묶음마다 고가 후보 하나(50%).
  //   FIXF: 시작 둘레에 지정한 것(G15). 남쪽 가로줄(-1)이 강, 동쪽 세로줄(1)이 선로.
  //   frame0은 뽑힌 종류 그대로, frame은 지금 도시에 실제로 들어간 것만 돌려준다: 강('RIV')뿐이다. 선로·고가 줄은 아직 4차로('A')다(3-2에서 frame이 그것들도 돌려주게 한다).
  //   좁아지는 구간(lane2)은 뽑힌 종류가 4차로인 줄에만 둔다(선로·고가가 될 줄은 뺀다: 3-2에서 그 줄이 바뀌어도 좁아지는 구간의 자리는 그대로다).
  //   lab.jit이 0이거나(흔들기 전의 도시) lab.frame이 false면(흔들기만 한 도시) 뼈대 줄이 없다(전부 4차로, 좁아지는 구간 없음)
  const FRAME_ON = !(lab && (lab.jit === 0 || lab.frame === false || lab.warp)), FIXF = { '0:1': 'RAIL', '1:-1': 'RIV' }, AZ = 12 * P;
  const RAIL_ON = FRAME_ON && !(lab && lab.rail === false); // 3-2a: 선로를 넣는가(lab.rail false면 3-1의 도시)
  const ST_ON = RAIL_ON && !(lab && (lab.cut === false || lab.station === false)); // 3-2b: 역 뼈대(깎음 역, 넓어지는 띠, 역 부지)를 넣는가
  const CUT_ON = RAIL_ON && !(lab && lab.cut === false); // 묶음 4: 깎음과 고가차도 자리 정리를 넣는가(lab.cut false면 그 전의 도시)
  // 선로(3-2a): wave 물결(예오스) · flat 선로 가운데에서 이 거리까지 땅 높이 0 · Z 높이(땅·둑·고가) · seg 높이 토막 · deck 굴다리 위 구조 두께 · grade 올린 둑의 기울기 · gnd 이보다 낮으면 땅 위 선로 · via 이보다 높으면 고가
  const RAIL = { wave: [[60, 700], [150, 2000]], flat: 60, Z: { g: 0, b: 4.8, v: 8.2, c: -6.5 }, seg: 1056, clear: 4.5, low: [2, 3], deck: 1.2, grade: 0.035, gnd: 0.6, via: 6.5, plat: 170, alley: 0.2, cut: { p: 1, need: 6.3 }, plan: [1050, 1950], cutSt: 1 / 3, plazaP: 1 / 3, bld: 30, platH: 1.1 }; // 3-2b: cutSt 깎음 토막에 역이 서는 몫 · plazaP 광장 있는 역의 몫 · bld 광장 없는 역의 부지 길이(m) · platH 승강장 높이(레일 면에서) // 묶음 4: Z.c 깎음 바닥 · cut.p 깎음이 될 수 있는 땅 위 토막 가운데 깎음의 몫 · cut.need 다리 밑에서 선로 바닥이 내려가 있어야 하는 깊이 · plan 「고가차도 예정」이 하나는 있어야 하는 시작 지점에서의 거리(m. 시작 지점과 건너는 자리를 어림한 것이라 50m씩 안으로 잡았다)
  // // plat: 역 승강장 구간 길이(m, 3-2a 뒤. 선로 옆 필지를 비우는 데만 쓴다. Claude)
  const FIXR = { '1:0': 'v', '1:1': 'g' }, FIXS = { '1:0': { i: 4, side: 1 } }; // G15: 시작 동쪽 선로의 높이 토막과 고가 역(시안의 START와 같다)
  const RIV = { wave: [[60, 528], [250, 1600]], floor: 88, strip: 286, flat: 60, water: 29, level: -2.5 }; // wave: 물결 겹마다 [옆으로 가장 멀리 m, 매듭 간격 m](예오스) · floor: 이웃 뼈대 줄에 이보다 가까이 안 간다 · strip: 좁은 띠의 기준 폭 · flat: 강 가운데에서 이 거리까지 땅 높이 0 · water: 물의 반폭 · level: 물 면의 높이(Claude가 정했다: 설계 4-1의 「땅보다 2~3m 아래」)
  const cand = (fam, N, G, salt, p) => { const g = Math.floor(N / G); return hash(g, fam, salt) < p && mod(N, G) === Math.floor(hash(g, fam, salt + 1) * G); };
  const fmemo = new Map();
  /** 뼈대 줄 (무리 fam: 0 세로줄, 1 가로줄 · 번호 N: 줄 번호 12N)의 뽑힌 종류: 'A' 4차로 · 'RIV' 강 · 'RAIL' 선로 · 'EL' 4차로 + 고가 */
  const frame0 = (fam, N) => {
    if (!FRAME_ON) return 'A'; const key = fam + ':' + N; let v = fmemo.get(key); if (v) return v; const fx = k => FIXF[fam + ':' + k];
    v = fx(N) || (fam === 1 && cand(fam, N, 5, 201, 0.8) && !cand(fam, N - 1, 5, 201, 0.8) && fx(N - 1) !== 'RIV' && fx(N + 1) !== 'RIV' ? 'RIV' : fam === 0 && cand(fam, N, 4, 211, 0.85) && !cand(fam, N - 1, 4, 211, 0.85) && fx(N - 1) !== 'RAIL' && fx(N + 1) !== 'RAIL' ? 'RAIL' : cand(fam, N, 12, 221, 0.5) ? 'EL' : 'A');
    if (fmemo.size > 4000) fmemo.clear(); fmemo.set(key, v); return v;
  };
  /** 층 0. 뼈대 줄의 종류(지금 도시에 들어간 것만): 'A' 4차로 · 'RIV' 강 · 'RAIL' 선로(3-2a) */
  const frame = (fam, N) => (!FRAME_ON ? 'A' : fam === 1 ? (frame0(1, N) === 'RIV' ? 'RIV' : 'A') : RAIL_ON && frame0(0, N) === 'RAIL' ? 'RAIL' : 'A');
  /** 세로줄 k가 선로 줄인가 */
  const isRail = k => RAIL_ON && mod(k, 12) === 0 && frame(0, k / 12) === 'RAIL';
  /** 세로줄 k가 선로 옆 길(선로 줄의 양옆 줄)이면 [선로의 번호 N, 쪽(+1 동, -1 서)], 아니면 null */
  const railSide = k => { if (!RAIL_ON) return null; const r = mod(k, 12); return r === 1 && frame(0, (k - 1) / 12) === 'RAIL' ? [(k - 1) / 12, 1] : r === 11 && frame(0, (k + 1) / 12) === 'RAIL' ? [(k + 1) / 12, -1] : null; };
  /** 가로줄의 i번째 조각(i → i+1)이 선로 통로(서쪽 선로 옆 길 ~ 선로 줄 ~ 동쪽 선로 옆 길)를 건너는 조각이면 그 선로의 번호, 아니면 null */
  const railCorr = i => { if (!RAIL_ON) return null; const N = mod(i + 1, 12) === 0 ? (i + 1) / 12 : mod(i, 12) === 0 ? i / 12 : null; return N !== null && frame(0, N) === 'RAIL' ? N : null; };
  /** 가로줄 m이 강 줄인가 */
  const isRiv = m => FRAME_ON && mod(m, 12) === 0 && frame(1, m / 12) === 'RIV';
  /** 가로줄 m이 강변 길(강 줄의 양옆 줄)이면 [강의 번호 N, 쪽(+1 북, -1 남)], 아니면 null */
  const rivSide = m => { if (!FRAME_ON) return null; const r = mod(m, 12); return r === 1 && frame(1, (m - 1) / 12) === 'RIV' ? [(m - 1) / 12, 1] : r === 11 && frame(1, (m + 1) / 12) === 'RIV' ? [(m + 1) / 12, -1] : null; };
  /** 세로줄 n이 강 N을 건너는가(G8): 0 안 건넌다(강변 길에서 끝난다) · 1 다리(4차로는 늘, 2차로는 55%) · 2 보행 다리(6m 길인 짝수 줄의 12%) */
  const spanKind = (n, N) => { const r = rank(n); return r === 'A' ? 1 : r === 'B' ? (hash(n, N, 261) < 0.55 ? 1 : 0) : mod(n, 2) === 0 && hash(n, N, 262) < 0.12 ? 2 : 0; };
  /** 세로줄의 i번째 조각(i → i+1)이 강 통로(남쪽 강변 길 ~ 강 줄 ~ 북쪽 강변 길)를 건너는 조각이면 그 강의 번호, 아니면 null */
  const corrOf = i => { if (!FRAME_ON) return null; const N = mod(i + 1, 12) === 0 ? (i + 1) / 12 : mod(i, 12) === 0 ? i / 12 : null; return N !== null && frame(1, N) === 'RIV' ? N : null; };
  /** 4차로 줄 (무리, N)의 J번째 구역 변(교차점에서 교차점까지 528m)이 2차로로 좁아진 구간인가(G2: 구역 변의 22%) */
  const lane2 = (fam, N, J) => FRAME_ON && frame0(fam, N) === 'A' && hash(N, J, fam ? 232 : 231) < 0.22;
  // ── 선로의 높이·역·건너는 길(3-2a. 설계 5-1~5-3. 높이 토막·역의 식과 소금은 시안 map/draft.js의 railMode·railZ·stRaw·seg0과 같다) ──
  /** 선로 N의 J번째 높이 토막(1,056m), 깎음을 넣기 전: 'g' 땅 40% · 'b' 둑 25% · 'v' 고가 35% */
  const railMode0 = (N, J) => FIXR[N + ':' + J] || (h => (h < 0.4 ? 'g' : h < 0.65 ? 'b' : 'v'))(hash(N, J, 245));
  /** 묶음 4. 땅 위 토막 J가 깎음인가: 지정한 토막이 아니고, 양옆 토막의 하나 이상이 땅 위이고, 강이 그 토막(양 끝과 가운데의 가로줄 12·2J ~ 12·(2J+2))을 지나지 않을 때 RAIL.cut.p */
  const isCut = (N, J) => CUT_ON && !FIXR[N + ':' + J] && hash(N, J, 246) < RAIL.cut.p && (railMode0(N, J - 1) === 'g' || railMode0(N, J + 1) === 'g') && ![2 * J, 2 * J + 1, 2 * J + 2].some(M => isRiv(12 * M));
  /** 선로 N의 J번째 높이 토막: 'g' 땅 · 'b' 둑 · 'v' 고가 · 'c' 깎음(묶음 4. 땅 위 토막에서만 생긴다) */
  const railMode = (N, J) => { const m = railMode0(N, J); return m === 'g' && isCut(N, J) ? 'c' : m; };
  /** 선로 N이 줄 좌표 t(선로를 따라 잰 자리 = 가로 자리 y)에서의 높이(m), 굴다리 둑 올리기 전. 토막 사이는 약 320m에 걸쳐 오르내린다.
   *  깎음(묶음 4)은 땅 위 높이(0)에 깎은 깊이를 더한 것이다: 옆 토막이 땅 위면 토막 경계에 걸쳐(둑과 같은 자리), 둑·고가면 깎음 토막 안쪽에서 먼저 땅까지 오른 뒤 경계에 걸쳐 둑·고가로 오른다 */
  const railZ0 = (N, t) => {
    const g = t / RAIL.seg - 0.5, i0 = Math.floor(g), f = g - i0, sm = v => { const u = Math.max(0, Math.min(1, v)); return u * u * (3 - 2 * u); }, a = railMode(N, i0), b = railMode(N, i0 + 1), za = a === 'c' ? 0 : RAIL.Z[a], zb = b === 'c' ? 0 : RAIL.Z[b], z = lerp(za, zb, sm((f - 0.35) / 0.3));
    return a !== 'c' && b !== 'c' ? z : z + RAIL.Z.c * (a === 'c' && b === 'c' ? 1 : a === 'c' ? 1 - sm((f - (zb > 0 ? 0.05 : 0.35)) / 0.3) : sm((f - (za > 0 ? 0.65 : 0.35)) / 0.3));
  };
  /** 역 후보: 선로의 1,056m 토막(줄 24칸) S마다 하나(80%). 2차로와 만나는 자리(역 앞 길)에, 오르내리는 구간은 피한다. { N, S, i(건너는 가로줄 번호), z, side(정면: +1 동, -1 서) } */
  //   loose: 시안처럼 높이 토막만 보고 고른다(railstat이 「옮긴 역」을 셀 때만). 아니면 땅 위 후보는 승강장(가운데 ±2줄)이 둑 올리기로 뜨지 않는 자리만 받는다
  const stRaw = (N, S, loose = false, zf = railZs, noRiv = false) => { // noRiv: 강에 걸린 역을 옮기기 전의 자리(railstat이 셀 때만)
    const fx = FIXS[N + ':' + S]; if (fx) return { N, S, i: fx.i, z: railZ0(N, fx.i * P), side: fx.side };
    const cutSeg = ST_ON && railMode(N, S) === 'c'; // 3-2b: 깎음 토막(역의 토막과 높이 토막은 같은 24줄이다)은 셋에 하나에 역
    if (cutSeg ? hash(N, S, 254) >= RAIL.cutSt : hash(N, S, 251) >= 0.8) return null;
    const off = [4, 8, 16, 20], r0 = Math.floor(hash(N, S, 252) * 4), deep = i => [-2, -1, 0, 1, 2].every(d => railZ0(N, (i + d) * P) <= -RAIL.cut.need);
    const acc = (i, z) => z > 4 || (cutSeg && deep(i)) || (Math.abs(z) < RAIL.gnd && (loose || [-2, -1, 0, 1, 2].every(d => Math.abs(zf(N, (i + d) * P)) < RAIL.gnd)));
    let i = null; for (let q = 0; q < 4 && i === null; q++) { const c = 24 * S + off[(r0 + q) % 4]; if (acc(c, railZ0(N, c * P))) i = c; }
    if (i === null) return null;
    // 「강에 걸린 역」(2026-12-20, 예오스): 승강장이 강 위에 걸리거나 부지를 둘 데가 없는 자리면 강에서 먼 쪽 다음 후보 줄로 옮긴다(같은 토막 안에서). 옮길 데가 없으면 그 토막에는 역이 없다
    if (ST_ON && !loose && !noRiv) { const w = rivDir(N, i, Math.abs(railZ0(N, i * P)) < RAIL.gnd); if (w) { let j = null; if (w !== 2) for (let k = off.indexOf(i - 24 * S) - w; k >= 0 && k < 4 && j === null; k -= w) { const c = 24 * S + off[k], z = railZ0(N, c * P); if (acc(c, z) && !rivDir(N, c, Math.abs(z) < RAIL.gnd)) j = c; } if (j === null) return null; i = j; } }
    return { N, S, i, z: railZ0(N, i * P), side: hash(N, S, 253) < 0.5 ? 1 : -1 };
  };
  /** 역 후보 줄 i(선로 N)가 강에 걸리는가: 0 아니다 · -1 강이 남쪽(줄 번호가 작은 쪽) · 1 북쪽 · 2 양쪽. 걸린다 = 역 앞 길 ±2줄(승강장이 닿는 데)부터 강 줄까지 건너는 길이 없다(그 통로 블록은 강과 한 덩어리가 된다: 통째로 물이 되어 승강장이 물 위에 놓이거나, 선로 띠·필지가 강을 건너간다. 바로 옆 줄 ±1의 건너는 길은 승강장 밑·위라 막아 주지 못한다),
   *  또는 그쪽 선로 옆이 강가의 빈 띠다(필지를 못 둔다). 건너는 길은 역과 둑 올리기를 보지 않은 규칙(crossNS)으로 본다: 역 자리를 고르는 중이라 둑 올리기로 끊기는 건널목은 알 수 없다. ground는 쓰지 않는다(전에는 땅 위 역이 끊는 ±1줄만 뺐다) */
  const rivDir = (N, i, ground) => {
    let lo = false, hi = false;
    for (const h of [-1, 1]) {
      for (let d = 1; d <= 8; d++) { const n = i + h * d; if (mod(n, 12) === 0) { if (isRiv(n)) { if (h < 0) lo = true; else hi = true; } break; } if (d > 1 && crossNS(n, N)) break; }
      for (const d of [0.5, 1.2]) for (const sx of [-25, 25]) { const x = N * AZ + sx, y = (i + h * d) * P; if (landG(x, y) === 'strip') { const M = Math.floor(y / AZ), j = Math.floor(x / (4 * P)); if (strip(M, 1, j)) lo = true; if (strip(M + 1, -1, j)) hi = true; } }
    }
    return lo && hi ? 2 : lo ? -1 : hi ? 1 : 0;
  };
  const smemo = new Map();
  /** 역(앞 역과 528m 안이면 포기. 지정한 역은 늘 있다) */
  const station = (N, S) => { const key = N + ':' + S; if (smemo.has(key)) return smemo.get(key); let s = frame(0, N) !== 'RAIL' ? null : stRaw(N, S); if (s && !FIXS[key]) { const p = stRaw(N, S - 1), q = FIXS[N + ':' + (S + 1)]; if ((p && s.i - p.i < 12) || (q && q.i - s.i < 12)) s = null; } if (smemo.size > 4000) smemo.clear(); smemo.set(key, s); return s; };
  /** 선로 N에서 가로줄 i 근처(±r줄)의 역 */
  const stationNear = (N, i, r = 1) => { for (const S of [Math.floor(i / 24) - 1, Math.floor(i / 24), Math.floor(i / 24) + 1]) { const s = station(N, S); if (s && Math.abs(s.i - i) <= r) return s; } return null; };
  const xmemo = new Map(), HW = { A: 12, B: 7.5, C: 3, D: 2 };
  /** 가로줄 n이 선로 N의 통로를 건너는 법(설계 5-2). null이면 끊긴다(선로 옆 길에서 T자로 끝난다).
   *  { k: 'xing' 건널목 · 'under' 밑으로(둑의 굴다리, 고가 밑) · 'dip' 4차로가 밑으로 · 'fly' 4차로 고가차도 자리 · 'low' 낮은 굴다리, cls(그 줄의 등급), hw(길 반폭), clear(밑으로 지날 때 높이 제한 m), foot(사람만) }.
   *  baseOn: 선로가 없을 때 그 줄이 통로 자리에 있었나(link0). 선로 높이는 둑 올리기 전(railZ0)으로 본다 */
  const dAlley = (n, N, c, baseOn) => !rank(n) && c === 'D' && baseOn && !isRiv(n) && hash(n, N, 267) < RAIL.alley;
  // 「건널목」(2026-12-15, 예오스): 땅 위 선로에서 골목(D)도 가끔(RAIL.alley, 20% 안팎) 사람·자전거만 건너는 건널목(차막이 기둥 + 경보기). 간격 제한은 없다(처음의 60m 규칙은 같은 날 없앴다)
  /** 묶음 4. 고가차도 자리 (가로줄 n, 선로 N)이 「고가차도 예정」인가(아니면 선로를 둑으로 올린다). 해시로 반반. 시작 지점에서 RAIL.plan 안의 고가차도 자리 가운데 예정이 하나도 없으면 해시가 가장 작은 것을 예정으로 한다 */
  let planFix = null;
  const flyPlan = (n, N) => {
    if (planFix === null) {
      planFix = new Set(); const c = [], W2 = (x, y) => (warp ? warp.fwd(x, y) : [x, y]), [sx, sy] = W2(base(4), 1.5 * P); // 시작 지점(cityStart)은 줄 (4, 1)~(4, 2)의 가운데 옆이다
      for (let R = -4; R <= 5; R++) { if (frame(0, R) !== 'RAIL') continue; for (let M = -5; M <= 5; M++) { const m = 12 * M; if (isRiv(m)) continue; const tc = tcOf(m, R), z = railZ0(R, tc), q = W2(R * AZ, tc), d = Math.hypot(q[0] - sx, q[1] - sy); if (z > -RAIL.gnd && z < 2.2 && d >= RAIL.plan[0] && d <= RAIL.plan[1]) c.push([stSeg(m, R) ? -1 : hash(m, R, 268), m + ':' + R]); } }
      c.sort((p, q) => p[0] - q[0]); if (c.length && c[0][0] >= 0.5) planFix.add(c[0][1]);
    }
    return planFix.has(n + ':' + N) || stSeg(n, N) || hash(n, N, 268) < 0.5;
  };
  /** 고가차도 자리 (가로줄 n, 선로 N)을 둑으로 올리면 그 오르막이 땅 위 역의 승강장에 닿는가(예오스, 2026-12-20: 닿을 때만 「고가차도 예정」, 아니면 원래대로 반반. 처음에는 역이 서는 토막이면 다 예정이었는데 둑 밑이 거의 없어졌다).
   *  오르막은 둑 올리기 그대로(4차로 가장자리 + 2m에서 높이 제한 4.5 + 판 1.2m, 기울기 RAIL.grade). 승강장은 역 고르기(stRaw)가 보는 다섯 줄(역 앞 길 ±2줄)이고, 거기서 선로가 땅 위 높이(RAIL.gnd)를 넘으면 닿는 것이다.
   *  역은 고가차도 자리를 다 예정으로 놓고 고른 것(stPre)으로 본다: 그래서 둑 올리기로 없어지는 역이 없다 */
  const spmemo = new Map(), stPre = (N, S) => mm(spmemo, N + ':' + S, () => (frame(0, N) !== 'RAIL' ? null : stRaw(N, S, false, railZp)));
  const stSeg = (n, N) => { const tc = tcOf(n, N), top = RAIL.clear + RAIL.deck, S0 = Math.floor(n / 24); for (const S of [S0 - 1, S0, S0 + 1]) { const st = stPre(N, S); if (st && Math.abs(st.z) < RAIL.gnd && [-2, -1, 0, 1, 2].some(d => top - RAIL.grade * Math.max(0, Math.abs((st.i + d) * P - tc) - HW.A - 2) >= RAIL.gnd)) return true; } return false; };
  const crossRaw = (n, N, useSt, noD, allPlan) => {
    let x = null; const rk = rank(n), i = 12 * N;
    if (!isRiv(n)) {
      const baseOn = link0(1, n, i - 1) || link0(1, n, i), z = railZ0(N, tcOf(n, N)), st = useSt ? stationNear(N, n, 1) : null, c = rk || (mod(n, 2) === 0 || rivSide(n) ? 'C' : hash(n, Math.floor(i / 4), 8) < 0.3 ? 'D' : 'C'), big = rk === 'A';
      const mk = (k, o = {}) => ({ k, cls: o.foot ? 'D' : c, hw: HW[o.foot ? 'D' : c], ...o });
      if (useSt && st && Math.abs(st.z) < RAIL.gnd && n !== st.i) x = null; // 땅 위 역: 역 앞 길(2차로)만 건넌다
      else if (z >= RAIL.via) x = baseOn || big || rk ? mk('under', { clear: RAIL.clear }) : null; // 고가: 다 지나간다
      else if (z <= -RAIL.gnd) { const dig = RAIL.cut.need; // 묶음 4. 깎음과 그 오르내리는 구간(선로가 땅 밑): 길은 평지 그대로 다리. 4차로는 늘(모자라면 선로를 더 깎는다), 나머지는 선로가 다 내려간 자리에서만(2차로 늘, 6m 길 35%, 골목 20%는 사람만)
        x = big ? mk('over', { dig }) : z > -dig ? null : rk === 'B' || (baseOn && c === 'C' && hash(n, N, 263) < 0.35) ? mk('over', { dig }) : !noD && dAlley(n, N, c, baseOn) ? mk('over', { dig, foot: true }) : null; }
      else if (big) x = z >= 2.2 ? mk('dip', { clear: RAIL.clear }) : !CUT_ON || allPlan || flyPlan(n, N) ? mk('fly') : mk('dip', { clear: RAIL.clear, was: 'fly' }); // 4차로는 늘 건넌다: 선로가 높으면 밑으로. 낮으면 고가차도 자리 — 묶음 4: 반은 「고가차도 예정」(fly, 지금은 늘 열린 건널목), 반은 선로를 둑으로 올려 밑으로(dip)
      else if (z < RAIL.gnd) { x = rk === 'B' || (baseOn && c === 'C' && hash(n, N, 263) < 0.35) ? mk('xing') : null; // 건널목
        if (!x && !noD && dAlley(n, N, c, baseOn)) x = mk('xing', { foot: true }); } // 골목 건널목(간격 제한 RAIL.xgap은 2026-12-15 예오스가 없앴다: 골목 옆 줄은 늘 2차로 건널목이라 60m 규칙이면 하나도 안 생겼다)
      else if (z >= 4) x = rk === 'B' ? mk('under', { clear: RAIL.clear }) : baseOn && hash(n, N, 264) < (c === 'C' ? 0.6 : 0.25) ? mk('low', { clear: lerp(RAIL.low[0], RAIL.low[1], hash(n, N, 266)), foot: c !== 'C' }) : null; // 둑: 굴다리, 낮은 굴다리(6m 길은 차도 높이 제한 안에서, 골목은 사람만)
      else x = baseOn && c === 'C' && z >= 2.2 && hash(n, N, 265) < 0.3 ? mk('low', { clear: lerp(RAIL.low[0], RAIL.low[1], hash(n, N, 266)), foot: true }) : null; // 오르내리는 구간: 사람만 지나는 낮은 굴다리가 가끔
    }
    return x;
  };
  //   crossNS: 역을 보지 않은 규칙(역 자리를 고를 때 둑 올리기를 어림하는 데만 쓴다. 역이 끊는 건널목은 높이 제한이 없어 둑 올리기에 안 들어가므로, 이것으로 어림한 둑은 실제보다 낮지 않다)
  //   cross0: 역까지 본 규칙. crossKind: cross0에서 둑 올리기로 뜬 건널목을 끊은 것(최종)
  const xmemoNS = new Map(), xmemo0 = new Map(), mm = (M, key, f) => { if (M.has(key)) return M.get(key); const v = f(); if (M.size > 20000) M.clear(); M.set(key, v); return v; };
  const xmemoP = new Map(), crossP = (n, N) => mm(xmemoP, n + ':' + N, () => crossRaw(n, N, false, false, true)); // 역을 보지 않고 고가차도 자리를 다 예정으로 놓은 규칙(역이 서는 토막을 정할 때만)
  const crossNS = (n, N) => mm(xmemoNS, n + ':' + N, () => crossRaw(n, N, false)), cross0 = (n, N) => mm(xmemo0, n + ':' + N, () => crossRaw(n, N, true));
  const crossKind = (n, N) => mm(xmemo, n + ':' + N, () => { const x = cross0(n, N); if (!x) return x; const z = railZ(N, tcOf(n, N)); return (x.k === 'xing' && Math.abs(z) >= RAIL.gnd) || (x.clear && x.k !== 'dip' && z < x.clear + RAIL.deck - 0.05) || (x.k === 'over' && x.cls !== 'A' && z > 0.05 - x.dig) ? null : x; }); // 묶음 4: 선로를 더 깎아서 땅 밑으로 간 건널목, 높이가 모자라게 된 굴다리, 깊이가 모자란 다리도 끊는다
  /** 가로줄 n이 선로 N을 건너는 자리(선로를 따라 잰 줄 좌표 y). 줄의 옆 자리(coord)라 교차점 자리를 부르지 않는다(길의 있고 없음과 돌지 않게) */
  const tcOf = (n, N) => coord(1, n, 12 * N);
  /** 가로줄 n의 k번째 조각이 사람만 지나는 낮은 굴다리인가 */
  const railFoot = (n, k) => { const R = railCorr(k); if (R === null) return false; const x = crossKind(n, R); return !!(x && x.foot); };
  /** 선로 N의 높이(m). 길이 밑으로 지나는 자리(under·dip·low)에서는 높이 제한 + 구조 두께(RAIL.deck)만큼 서 있게, 모자라면 그 둘레를 기울기 RAIL.grade로 올린다(예오스: 길은 파지 않는다) */
  const rzmemo = new Map(), rzmemoS = new Map();
  const bumpZ = (N, t, kf, memo) => {
    let z = railZ0(N, t), lo = 1e9; const n0 = Math.round(t / P); // 묶음 4: 다리('over')가 있는 자리는 선로 바닥이 dig만큼 내려가 있게 그 둘레를 깎는다(lo). 깎기가 올리기보다 먼저다
    for (let n = n0 - 6; n <= n0 + 6; n++) { const need = mm(memo, N + ':' + n, () => { const x = kf(n, N); return x && x.clear ? [x.clear + RAIL.deck, x.hw + 2, tcOf(n, N)] : x && x.dig ? [-x.dig, x.hw + 2, tcOf(n, N)] : null; }); if (!need) continue; const d = RAIL.grade * Math.max(0, Math.abs(t - need[2]) - need[1]); if (need[0] > 0) z = Math.max(z, need[0] - d); else lo = Math.min(lo, need[0] + d); }
    return Math.min(z, lo);
  };
  const rzmemoP = new Map(), railZp = (N, t) => bumpZ(N, t, crossP, rzmemoP);
  const railZ = (N, t) => bumpZ(N, t, cross0, rzmemo), railZs = (N, t) => bumpZ(N, t, crossNS, rzmemoS); // 건널목을 끊어도 둑 올리기는 그대로다(건널목에는 높이 제한이 없다)
  // ── 짝 띠(어긋난 T자) ──  fam 0 = 세로줄의 띠(K = 줄 번호 / 4), fam 1 = 가로줄의 띠
  const pair = (fam, K) => hash(K, fam, 41) < PAIR && !(fam === 1 && mod(K, 3) === 0 && isRiv(4 * K)) && !(fam === 0 && mod(K, 3) === 0 && isRail(4 * K)); // 선로의 동쪽 옆 띠도 같다(3-2a) // 강의 북쪽 옆 띠는 짝 띠가 아니다(그 띠의 첫 줄이 강변 길이라 늘 있어야 한다)
  /** 짝 띠 K의 구간 s(가로질러 가는 줄 4s+2에서 4s+6까지)에서 어느 쪽 줄이 있는가(0 = 첫째, 1 = 둘째). 가로지르는 띠도 짝 띠면 앞 구간과 같다 */
  // 「짧은 길 막기」(2단계 2, 2026-12-14. 예오스: 눌린 자리에는 어긋난 T자를 두지 않고, 큰 교차로에 붙어 버린 큰길 바로 옆 줄은 뺀다):
  //   구간 경계(줄 4s+2)의 18m 토막에 곧은 구간이 ROOM만큼 안 남으면(tight), 또는 경계가 되는 줄이 그 자리에서 빠졌으면(drop) 그 경계에서는 앞 구간의 줄을 이어받는다(어긋나지 않는다).
  //   이어받은 구간들이 건너는 큰길에서 양옆 큰길과 짝 줄 사이 토막이 모자라면 다른 쪽 줄로 바꾸고, 둘 다 모자라면 그 구간들에는 짝 줄을 두지 않는다(-1).
  //   변형이 없으면 tight는 늘 거짓이고 전과 같다
  // 「길게 눌린 짝 띠」(2026-12-20, 넓은 점검에서 찾음: 시드 3·2·13의 길 그물이 멈춘 자리 여덟 곳): 선로 옆 둘째 동네 칸의 짝 띠는 선로를 따라 8~11km(구간 48~61개)씩 내리 눌려 있다.
  //   이어받는 구간을 거슬러 찾는 한도가 40구간이라, 그보다 긴 묶음에서는 구간마다 「첫 구간」이 달라져(자기에서 40구간 앞) 고른 줄이 묶음 안에서 엇갈렸고, 눌린 경계에 어긋난 T자(곧은 구간 -0.1 ~ -1.5m)가 생겨 길 계산이 멈췄다.
  //   한도를 4,000구간(704km)으로 올리고 첫 구간을 적어 둔다. 40구간 아래의 묶음은 답이 전과 같다. 변형이 없는 도시(lab.jit 0)는 전의 코드 그대로다(한도 12)
  const TRACK_LIM = 4000, startMemo = new Map();
  const trackMemo = new Map();
  const track = (fam, K, s) => {
    const lim = warp ? TRACK_LIM : 12, join = t => pair(1 - fam, t) || tight(fam, K, t) || drop(1 - fam, 4 * t + 2, K); let t = s;
    if (!warp) for (let i = 0; i < lim && join(t); i++) t--;
    else { // 이어받는 구간들의 첫 구간(같은 묶음의 구간은 다 같은 답이어야 한다). 찾은 답은 지나온 구간마다 적어 둔다
      const kk = q => fam + ':' + K + ':' + q, path = []; let hit;
      for (let i = 0; i < lim && join(t); i++) { path.push(t); t--; if ((hit = startMemo.get(kk(t))) !== undefined) { t = hit; break; } }
      if (startMemo.size > 40000) startMemo.clear(); for (const q of path) startMemo.set(kk(q), t); startMemo.set(kk(t), t);
    }
    const c = hash(K, t, fam ? 43 : 42) < 0.5 ? 0 : 1; if (!warp) return c;
    const key = fam + ':' + K + ':' + t; let v = trackMemo.get(key);
    if (v === undefined) {
      let u = t; while (u - t < lim && join(u + 1)) u++;
      const bad = [false, false]; for (let q = t; q <= u; q++) for (const cc of [0, 1]) if (!bad[cc] && (room(fam, 4 * K, 4 * K + 1 + cc, 4 * q + 4) < ROOM || room(fam, 4 * K + 1 + cc, hiA(fam, K), 4 * q + 4) < ROOM)) bad[cc] = true;
      v = !bad[c] ? c : !bad[1 - c] ? 1 - c : -1; if (trackMemo.size > 20000) trackMemo.clear(); trackMemo.set(key, v);
    }
    return v;
  };
  /** 줄 n의 i번째 자리 조각(i → i+1)이 있는가. grain(i 쪽 번호 기준)은 아래에서 */
  // 「선로」(3-2a): 선로 줄에는 길이 없다 · 선로 옆 길은 늘 있다(강 통로를 건너는 조각은 빼고: 홀수 줄이라 다리가 없다) · 선로 통로를 건너는 조각은 crossKind가 정한다. 나머지는 link0(3-1까지의 규칙)
  const link = (fam, n, i) => {
    if (RAIL_ON) { if (fam === 0) { if (isRail(n)) return false; if (railSide(n) && corrOf(i) === null) return true; } else { const R = railCorr(i); if (R !== null && !isRiv(n)) return !!crossKind(n, R); } }
    return link0(fam, n, i);
  };
  const link0 = (fam, n, i) => {
    const q = mod(n, 4), K = Math.floor(n / 4);
    if (FRAME_ON) { // 3-1: 강 줄에는 길이 없다 · 강변 길(강 줄의 양옆 줄)은 늘 있다 · 강 통로를 건너는 조각은 다리가 놓이는 줄에만 있다(나머지 줄은 강변 길에서 끝난다) · 좁은 띠 안쪽의 길은 비운다
      if (fam === 1) { if (isRiv(n)) return false; if (rivSide(n)) return true; if (mod(n, 12) !== 0 && stripCut(1, n, i)) return false; }
      else { const N = corrOf(i); if (N !== null) return spanKind(n, N) > 0; if (q !== 0 && stripCut(0, n, i)) return false; }
    }
    if (q === 0) return true;
    if (pair(fam, K)) return q === 3 ? !drop(fam, n, Math.floor(i / 4)) : track(fam, K, Math.floor((i - 2) / 4)) === q - 1;
    if (drop(fam, n, Math.floor(i / 4))) return false; // 눌리거나 비스듬해서 큰 교차로에 붙어 버린 줄: 이 동네 칸에서는 뺀다(아래 drop)
    if (q === 2) return true;
    const g = fam ? gAt(i, n) : gAt(n, i); return fam ? g === 'H' || g === 'F' : g === 'V' || g === 'F';
  };
  /** 줄 n이 i번째 자리에서 옆으로 놓인 좌표(가로지르는 줄에 매이기 전의 값) */
  const coord = (fam, n, i) => {
    const r = rank(n); if (r === 'A') return base(n);
    if (r === 'B') { const g = i / 6, i0 = Math.floor(g), f = g - i0, sm = f * f * (3 - 2 * f); return base(n) + JB * (2 * lerp(hash(n, i0, fam ? 14 : 13), hash(n, i0 + 1, fam ? 14 : 13), sm) - 1); }
    const q = mod(n, 4), K = Math.floor(n / 4);
    if (q !== 3 && pair(fam, K)) return 4 * K * P + (q === 1 ? TA : TB) + JP * (2 * hash(K, i, fam ? 45 : 44) - 1); // 짝의 두 줄은 같은 만큼 옮긴다(둘 사이는 늘 18m)
    // 교차점마다 따로 ±J. 다만 양옆 교차점의 가운데 값에서 JC 넘게 벗어나지 않게 한다(한 교차점에서 20도 넘게 꺾이는 일을 줄인다)
    const o = t => J * (hash(n, t, fam ? 11 : 12) + hash(n, t, fam ? 16 : 15) - 1), mid = (o(i - 1) + o(i + 1)) / 2;
    return base(n) + Math.max(mid - JC, Math.min(mid + JC, o(i)));
  };
  const raw = (k, m) => [coord(0, k, m), coord(1, m, k)];
  // ── 동네의 결과 길의 있고 없음 ──
  const grain = (K, M) => { const h = hash(K, M, 3); return h < 0.44 ? 'H' : h < 0.88 ? 'V' : h < 0.94 ? 'F' : 'W'; };
  const gAt = (k, m) => grain(Math.floor(k / 4), Math.floor(m / 4));
  // 「동네 연대」(2026-12-11, 예오스: 현대화된 동네는 바뀐 것, 좀 오래된 동네는 옛것. 나중에 건물 종류·디자인도 이걸로 나눈다)
  // 0 = 오래된 동네, 1 = 새로 정비된 동네. 결(grain)과 같은 4×4칸마다. 오래된 동네 55%는 Claude가 정했다
  const era = (K, M) => (hash(K, M, 31) < 0.55 ? 0 : 1);
  const eraAt = (x, y) => era(Math.floor(idx(x) / 4), Math.floor(idx(y) / 4));
  /** 세로 길 조각 (k, m)→(k, m+1)이 있는가 */
  const vlink = (k, m) => link(0, k, m);
  /** 가로 길 조각 (k, m)→(k+1, m)이 있는가 */
  const hlink = (k, m) => link(1, m, k);
  const vcls = (k, m) => (footAt(0, k, m) ? 'D' : rank(k) || (mod(k, 2) === 0 ? 'C' : hash(k, Math.floor(m / 4), 7) < 0.3 ? 'D' : 'C')); // 보행 다리는 골목 폭(4m). 차는 못 다닌다(nocar)
  const hcls = (k, m) => (railFoot(m, k) ? 'D' : rank(m) || (mod(m, 2) === 0 || rivSide(m) ? 'C' : hash(m, Math.floor(k / 4), 8) < 0.3 ? 'D' : 'C')); // 강변 길은 늘 6m 길 · 사람만 지나는 낮은 굴다리는 골목 폭(3-2a)
  /** 교차점의 갈래 [북, 동, 남, 서] */
  const arms = (k, m) => [vlink(k, m), hlink(k, m), vlink(k, m - 1), hlink(k - 1, m)];
  /** 갈림목인가(셋 이상 만나거나, 두 길이 꺾여 만난다). 곧게 지나가기만 하는 자리는 아니다 */
  const isNode = (k, m) => { const [n, e, s, w] = arms(k, m), c = n + e + s + w; return c >= 3 || (c === 2 && !((n && s) || (e && w))); };
  /** 세로 길(fam 0)이나 가로 길(fam 1)이 곧게 지나가기만 하는 자리인가(가로지르는 길이 네거리를 이루지 않는다) */
  const thru = (fam, k, m) => { const [n, e, s, w] = arms(k, m); return fam ? e && w && !(n && s) : n && s && !(e && w); };
  const memo = new Map(); let guard = 0;
  // dry: 메모를 건드리지 않고 자리를 묻는 중(posDry). 교차점 자리는 드물게(서로 물린 T자) 묻는 순서에 따라 달라지므로, 꾸밈 자리를 재느라 묻는 것이 길 그물의 값을 바꾸지 않게 따로 적는다(2026-12-20)
  let dry = null;
  /** 교차점 (k, m)의 자리(줄 좌표). 곧게 지나가기만 하는 길 위의 자리는 그 길의 양쪽 닻(네거리나 길 끝)을 이은 선 위에 놓는다 */
  const gpos = (k, m, d = 0) => {
    const key = k + '_' + m; let p = memo.get(key) || (dry && dry.g.get(key)); if (p) return p;
    p = raw(k, m);
    if (d > 8) { if (!dry) guard++; return p; } // 바람개비처럼 서로 물린 T자(아주 드물다): 매이지 않은 자리로 둔다
    if (thru(0, k, m)) { let a = m - 1, b = m + 1; while (thru(0, k, a) && m - a < 12) a--; while (thru(0, k, b) && b - m < 12) b++; const A = gpos(k, a, d + 1), B = gpos(k, b, d + 1); p = [lerp(A[0], B[0], (p[1] - A[1]) / (B[1] - A[1])), p[1]]; }
    else if (thru(1, k, m)) { let a = k - 1, b = k + 1; while (thru(1, a, m) && k - a < 12) a--; while (thru(1, b, m) && b - k < 12) b++; const A = gpos(a, m, d + 1), B = gpos(b, m, d + 1); p = [p[0], lerp(A[1], B[1], (p[0] - A[0]) / (B[0] - A[0]))]; }
    if (dry) { dry.g.set(key, p); return p; }
    if (memo.size > 60000) memo.clear();
    memo.set(key, p); return p;
  };
  // ── 「변형」(2단계) ── warp가 없으면(lab.jit 0) pos = gpos이고 아래 것들은 아무 일도 하지 않는다
  // 「가. 모퉁이 흔들기」(2단계 2, 2026-12-14. 예오스: 4차로 교차점을 100m까지 흔든다. 4차로는 교차로 사이에서 곧다)
  //   4차로 줄이 만나는 교차점 (12K, 12M)마다 해시로 옮기는 양을 뽑는다(반지름 JIT의 원 안에 고르게). 구역 칸(528m) 안쪽은 네 모퉁이의 옮기는 양을 쌍선형으로 섞는다.
  //   4차로 줄 위에서는 양끝 교차점의 것만 섞이므로 4차로는 교차점에서 교차점까지 곧고 교차점에서 꺾인다. 해시의 소금(811·812)과 식은 시안(map/draft.js의 jitRaw·dispAt)과 같다: 시안 4a와 같은 자리가 나온다.
  //   강·선로 줄 위의 교차점은 그 줄에 직각인 쪽으로는 흔들지 않고 물결을 따르게 되는데(설계 1-1), 그것은 뼈대 줄을 넣는 다음 걸음의 일이다. 지금은 모든 교차점을 흔든다.
  const JITR = lab && lab.jit !== undefined ? lab.jit : CITY.JIT, jmemo = new Map();
  /** 4차로 교차점 (12K, 12M)을 옮기는 양 [dx, dy] */
  const jit = (K, M) => { const key = K + ',' + M; let v = jmemo.get(key); if (!v) { const a = hash(K, M, 811) * Math.PI * 2, r = JITR * Math.sqrt(hash(K, M, 812)); v = [r * Math.cos(a), r * Math.sin(a)]; if (jmemo.size > 4000) jmemo.clear(); jmemo.set(key, v); } return v; };
  const jitWarp = { fwd(x, y) { const K = Math.floor(x / AZ), M = Math.floor(y / AZ), u = x / AZ - K, v = y / AZ - M, a = jit(K, M), b = jit(K + 1, M), c = jit(K, M + 1), d = jit(K + 1, M + 1); return [x + lerp(lerp(a[0], b[0], u), lerp(c[0], d[0], u), v), y + lerp(lerp(a[1], b[1], u), lerp(c[1], d[1], u), v)]; } };
  // 「강의 물결과 둘레 격자」(2단계 3-1, 2026-12-14. 예오스: 두 겹 물결 ±60/528 + ±250/1,600m, 둘레 격자 휘기(통로는 안 누름, 바닥 한도 88m), 건너는 길 돌리기. 설계_길그물.md 4절)
  //   식과 해시의 소금은 시안(map/draft.js의 wave1·lineOff·dispAt. 옵션 W3 + RIV_A + rivFloor)과 같다. 선로의 물결은 3-2에서 같은 자리에 더한다(lineOff가 선로 줄에도 값을 돌려주면 된다).
  //   - 강 줄(가로줄 12N)은 옆으로(남북으로) 물결친다: 매듭마다 해시 값, 사이는 매끄럽게. 두 겹을 더한다. 이웃 뼈대 줄(흔들린 자리)에 RIV.floor보다 가까이 가지 않게 끝을 누른다.
  //   - 강 줄 위의 4차로 교차점은 남북으로는 흔들지 않고 물결을 따른다(jitF). 동서로만 흔든다.
  //   - 강과 나란한 줄은 강과 같이 옮겨지고, 옮겨지는 양은 이웃 뼈대 줄까지 고르게 줄어 0이 된다. 강에서 첫 줄(강변 길)까지는 강과 한 몸으로 옮긴다(통로는 누르지 않는다. keepT).
  //   - 건너는 길 돌리기: 구역 안쪽에서 강을 건너는 줄은 강 가까이에서 강에 직각으로 돌았다가 이웃 뼈대 줄에 닿기 전에 제 방향으로 돌아온다(hT). 뼈대 줄 위에서는 0이다(4차로는 교차로 사이에서 곧다).
  //   - 물결은 옮겨진 자리의 좌표로 읽는다(한 번 어림한 뒤 다시. 3-2에서 선로가 누른 구역을 지나는 강의 물결이 같이 눌리지 않게). 강이 없는 구역은 흔들기뿐이라 한 번만 계산한다
  const sst = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
  const corr0 = (fam, N) => frame(fam, N) !== 'A'; // 통로가 있는 뼈대 줄(지금은 강뿐)
  const jitF = (K, M) => { const v = jit(K, M), cx = corr0(0, K), cy = corr0(1, M); return cx || cy ? [cx ? 0 : v[0], cy ? 0 : v[1]] : v; };
  const wave1 = (fam, N, t, w, i) => { const g = t / w[1], i0 = Math.floor(g), salt = (i ? 1241 + 10 * i : 241) + fam; return w[0] * (2 * lerp(hash(N, i0, salt), hash(N, i0 + 1, salt), sst(g - i0)) - 1); };
  /** 뼈대 줄 (무리, N)이 길을 따라 t(m) 자리에서 옆으로 옮겨 간 거리. 4차로는 0 */
  const lineOff = (fam, N, t) => {
    const ft = frame(fam, N); if (ft === 'RAIL') { let v = 0; for (let i = 0; i < RAIL.wave.length; i++) v += wave1(fam, N, t, RAIL.wave[i], i); return v; } // 선로(3-2a): 바닥 한도가 없다(시안과 같다)
    if (ft !== 'RIV') return 0; let v = 0; for (let i = 0; i < RIV.wave.length; i++) v += wave1(fam, N, t, RIV.wave[i], i);
    const j = Math.floor(t / AZ), s = t / AZ - j, far = d => { const a = fam ? jitF(j, N + d) : jitF(N + d, j), b = fam ? jitF(j + 1, N + d) : jitF(N + d, j + 1); return lerp(a[fam ? 1 : 0], b[fam ? 1 : 0], s); };
    const hi = AZ + far(1) - RIV.floor, lo = -AZ + far(-1) + RIV.floor, m = 80; if (v > hi - m) v = hi - m + m * Math.tanh((v - hi + m) / m); else if (v < lo + m) v = lo + m - m * Math.tanh((lo + m - v) / m);
    return v;
  };
  const keepT = (t, c0, c1) => { const a = c0 ? 1 / 12 : 0, b = c1 ? 1 / 12 : 0; return Math.max(0, Math.min(1, (t - a) / (1 - a - b))); }, hT = t => t * (1 - t) * (1 - t);
  const slope = (fam, N, t) => (frame(fam, N) === 'A' ? 0 : (lineOff(fam, N, t + 3) - lineOff(fam, N, t - 3)) / 6);
  /** 줄 좌표 (x, y)가 옮겨지는 양 [dx, dy, 강 옆 구역인가]. tx·ty: 가로줄·세로줄의 물결을 읽는 자리 */
  const dispAt = (x, y, tx, ty) => {
    const K = Math.floor(x / AZ), M = Math.floor(y / AZ), u = x / AZ - K, v = y / AZ - M, cK = corr0(0, K), cK1 = corr0(0, K + 1), cM = corr0(1, M), cM1 = corr0(1, M + 1), any = cK || cK1 || cM || cM1;
    let dx = 0, dy = 0;
    if (any) {
      const x0 = lineOff(0, K, ty), x1 = lineOff(0, K + 1, ty), y0 = lineOff(1, M, tx), y1 = lineOff(1, M + 1, tx);
      dx = lerp(x0, x1, keepT(u, cK, cK1)); dy = lerp(y0, y1, keepT(v, cM, cM1));
      const gu = sst(Math.min(u, 1 - u) * 6), gv = sst(Math.min(v, 1 - v) * 6), wy = Math.min(AZ, AZ + y1 - y0), wx = Math.min(AZ, AZ + x1 - x0); // 늘어난 구역에서는 덜 돌린다(격자가 접히지 않게)
      dx -= gu * wy * (slope(1, M, tx) * hT(v) - slope(1, M + 1, tx) * hT(1 - v)); dy -= gv * wx * (slope(0, K, ty) * hT(u) - slope(0, K + 1, ty) * hT(1 - u));
    }
    const a = jitF(K, M), b = jitF(K + 1, M), c = jitF(K, M + 1), d = jitF(K + 1, M + 1);
    return [dx + lerp(lerp(a[0], b[0], u), lerp(c[0], d[0], u), v), dy + lerp(lerp(a[1], b[1], u), lerp(c[1], d[1], u), v), any];
  };
  const frameWarp = { fwd(x, y) { let d = dispAt(x, y, x, y); if (d[2]) d = dispAt(x, y, x + d[0], y + d[1]); return [x + d[0], y + d[1]]; } };
  /** 변형: 줄 좌표 → 세계 좌표. 가(모퉁이 흔들기) + 강의 물결과 둘레 격자(3-1). 다(흐름장 비틀기)·선로의 물결이 다음 걸음들에서 여기에 더해진다. lab.jit이 0이면 없다(흔들기 전의 도시), lab.frame이 false면 흔들기만(2단계 2의 도시) */
  const warp = (lab && lab.warp) || (JITR > 0 ? (FRAME_ON ? frameWarp : jitWarp) : null);
  // 눌린 자리 재기: 두 줄 n1·n2(무리 fam) 사이, 가로지르는 줄 i 위에 놓인 길 토막에서 양끝 교차로가 차지하는 길이를 빼고 남는 곧은 구간(m).
  //   토막의 세계 좌표 길이 = 줄 좌표 길이 × 그 자리에서 변형이 늘이거나 줄이는 배수.
  //   교차로가 길을 차지하는 길이(occ)는 roads/roadnet.js의 모퉁이 계산(corner)과 같은 식으로 어림한다. θ = 두 무리의 줄이 그 자리에서 만나는 각(뾰족한 쪽), 두 값 가운데 큰 것:
  //     대지 경계 쪽 (만나는 길의 반폭 + 제 반폭 × cos θ) / sin θ + 모퉁이 깎기 길이 · 연석 곡선 쪽 (만나는 길의 차도 반폭 + 제 차도 반폭 × cos θ) / sin θ + 곡선 반경 / tan(θ / 2)
  //     반폭은 차도 + 보도(4차로 12, 2차로 7.5, 그 밖은 6m 길로 쳐서 3). 뾰족한 4차로 교차로는 곡선 쪽이 커서 35도면 59m를 차지한다.
  //   교차점마다의 작은 꺾임(±6m)은 넣지 않는다: 그래서 roadnet.js가 멈추는 2m가 아니라 ROOM(4m)을 남긴다. 변형이 없으면 부르지 않는다
  const nom = (fam, n) => { const q = mod(n, 4), K = Math.floor(n / 4); return q !== 0 && q !== 3 && pair(fam, K) ? 4 * K * P + (q === 1 ? TA : TB) : base(n); };
  const GW = [12, 7.5, 3], CW = [8.5, 4.5, 3], LEGC = [[10, 5, 3], [5, 5, 3], [3, 3, 3]], RAD = [[10, 6, 3.5], [6, 6, 3.5], [3.5, 3.5, 0]], rk = n => { const r = rank(n); return r === 'A' ? 0 : r === 'B' ? 1 : 2; }, roomMemo = new Map();
  /** 줄 좌표 (x, y)에서 변형의 생김새 [가로로 늘이는 배수, 세로로 늘이는 배수, 두 무리의 줄이 만나는 각의 |cos|, sin] */
  const shape = (x, y) => {
    const p0 = warp.fwd(x - 1, y), p1 = warp.fwd(x + 1, y), q0 = warp.fwd(x, y - 1), q1 = warp.fwd(x, y + 1), ex = [(p1[0] - p0[0]) / 2, (p1[1] - p0[1]) / 2], ey = [(q1[0] - q0[0]) / 2, (q1[1] - q0[1]) / 2];
    const sx = Math.hypot(ex[0], ex[1]), sy = Math.hypot(ey[0], ey[1]), cos = Math.abs(ex[0] * ey[0] + ex[1] * ey[1]) / (sx * sy); return [sx, sy, cos, Math.sqrt(Math.max(1e-6, 1 - cos * cos))];
  };
  /** 등급 rw인 길이 등급 ro인 길과 만나는 교차로에서, 교차로가 rw 길을 차지하는 길이(0 = 4차로, 1 = 2차로, 2 = 그 밖) */
  const occ = (ro, rw, cos, sin) => Math.max((GW[ro] + GW[rw] * cos) / sin + LEGC[rw][ro], (CW[ro] + CW[rw] * cos) / sin + (RAD[rw][ro] * (1 + cos)) / sin);
  /** 「좁은 띠의 경계 줄」(2026-12-20, 시드 5 (2968, -1642)에서 길 그물이 멈춘 것을 고침): 세로줄 i(4의 배수)의 한쪽 동네 칸이 강가의 좁은 띠면 그쪽으로는 가로줄이 없다(강변 길과 뼈대 줄만 남는다).
   *  그래서 줄 i는 강변 길에서 이웃 뼈대 줄까지(11~12줄) 네거리 없이 곧게 지나가고, 반대쪽에서 와서 붙는 T자들은 그 곧은 선 위에 줄 좌표의 비율대로 놓인다(wpos). 변형의 배수는 그 사이에서 고르지 않아서(강 쪽이 더 눌린다)
   *  덜 눌린 쪽의 토막은 그 자리의 배수(shape)로 어림한 것보다 짧아진다(그 자리 0.75배로 어림 36m, 실제는 곧은 구간 평균 0.60배라 29m). room이 이것을 못 봐서 큰길 바로 옆 줄이 남았고 곧은 구간이 0.1m가 됐다.
   *  돌려주는 것: 줄 i가 가로줄 n 자리에서 좁은 띠의 경계면 그 곧은 구간(강변 길 ~ 뼈대 줄)의 평균 배수, 아니면 1e9 */
  const chordMemo = new Map();
  const chordScale = (i, n) => {
    if (!FRAME_ON || mod(i, 4) !== 0) return 1e9; const M = Math.floor(n / 12), j = i / 4, key = i + ':' + M; let v = chordMemo.get(key); if (v !== undefined) return v;
    const cut = jj => strip(M, 1, jj) || strip(M + 1, -1, jj); v = 1e9;
    if (cut(j - 1) !== cut(j)) { const lo = isRiv(12 * M) ? 12 * M + 1 : 12 * M, hi = isRiv(12 * M + 12) ? 12 * M + 11 : 12 * M + 12, ya = coord(1, lo, i), yb = coord(1, hi, i), A = warp.fwd(coord(0, i, lo), ya), B = warp.fwd(coord(0, i, hi), yb); v = Math.hypot(B[0] - A[0], B[1] - A[1]) / Math.abs(yb - ya); }
    if (chordMemo.size > 20000) chordMemo.clear(); chordMemo.set(key, v); return v;
  };
  const room = (fam, n1, n2, i) => {
    const key = fam + ':' + n1 + ':' + n2 + ':' + i; let v = roomMemo.get(key); if (v !== undefined) return v;
    if (FRAME_ON && (fam === 0 ? isRiv(i) || isRail(n1) || isRail(n2) : isRiv(n1) || isRiv(n2) || isRail(i))) return 1e9; // 강·선로 줄에는 길이 없다: 그 줄 위의 토막도, 그 줄에서 끝나는 토막도 없다
    // 강 옆 구역(3-1)에서는 줄의 제자리(nom) 대신 그 자리에서 옆으로 옮겨진 좌표(coord: 2차로의 긴 물결 ±7m, 6m 길의 ±6m)로 잰다: 강이 누른 구역에서는 그 몇 m가 남는 구간의 절반이다. 다른 구역은 2단계 2와 같다
    const rz = m => isRiv(12 * Math.floor(m / 12)) || isRiv(12 * Math.floor(m / 12) + 12), rzR = k => isRail(12 * Math.floor(k / 12)) || isRail(12 * Math.floor(k / 12) + 12);
    const riv = FRAME_ON && ((fam === 1 ? rz(n1) : rz(i) || (mod(i, 12) === 0 && rz(i - 1))) || (fam === 0 ? rzR(n1) : rzR(i) || (mod(i, 12) === 0 && rzR(i - 1)))); // 선로 옆 구역(3-2a)도 강 옆 구역처럼 잰다
    const a = riv ? coord(fam, n1, i) : nom(fam, n1), b = riv ? coord(fam, n2, i) : nom(fam, n2), c = riv ? coord(1 - fam, i, n1) : nom(1 - fam, i), rw = rk(i); v = 1e9;
    // 토막의 양옆을 따로 잰다: 토막이 4차로 줄 위에 있으면 양옆이 다른 구역이라 만나는 각이 다르다(교차로가 차지하는 길이는 뾰족한 쪽이 정한다)
    const cs = riv && fam === 1 ? chordScale(i, Math.min(n1, n2)) : 1e9; // 좁은 띠의 경계 줄에서는 그 줄이 곧게 지나가는 구간의 평균 배수로도 잰다(아래 chordScale)
    for (const o of [-2.5, 2.5]) { const sh = fam ? shape(c + o, (a + b) / 2) : shape((a + b) / 2, c + o); v = Math.min(v, Math.abs(b - a) * Math.min(sh[fam ? 1 : 0], cs) - occ(rk(n1), rw, sh[2], sh[3]) - occ(rk(n2), rw, sh[2], sh[3])); }
    if (riv) v -= 1.5; // 강 옆 구역에서는 1.5m 더 남긴다(굽은 격자라 어림이 덜 맞는다. 값은 Claude가 정했다)
    if (roomMemo.size > 60000) roomMemo.clear(); roomMemo.set(key, v); return v;
  };
  /** 짝 띠 K의 구간 경계(줄 4t+2)에서 어긋난 T자를 둘 자리가 모자라는가(두 짝 줄 사이 18m 토막) */
  const tight = (fam, K, t) => !!warp && room(fam, 4 * K + 1, 4 * K + 2, 4 * t + 2) < ROOM;
  /** 줄 n(큰길이 아닌 줄)을 동네 칸 J(가로지르는 줄 4J ~ 4J+4)에서 빼야 하는가: 그 칸의 가로지르는 줄 어느 하나에서라도, 양옆 큰길(줄 4K, 4K+4)과 n 사이 토막에 자리가 모자라면 뺀다.
   *  큰길 바로 옆 줄(50m)이 먼저 걸리고, 아주 뾰족한 큰 교차로 옆에서는 그다음 줄(94m)까지 걸린다. 칸의 끝 줄(큰길)에서 모자라면 그 큰길 건너편 칸에서도 빠진다(같은 줄을 본다):
   *  그래서 그 교차점이 통째로 없어지고 큰길은 곧게 지나간다. 막다른 길은 생기지 않는다(칸 안에서 통째로 빠지고 가로지르는 줄은 그대로 지나간다) */
  const dropMemo = new Map();
  // 「3-1」(강): 강 둘레는 흔들기만 할 때보다 훨씬 눌린다(강이 다가온 쪽은 줄 간격이 절반까지). 그래서 띠 안의 줄끼리도 본다: 가운데 줄(4K+2)을 먼저 양옆 큰길과 견주고,
  //   그 옆 줄(4K+1, 4K+3)은 큰길과 가운데 줄(가운데 줄이 빠졌으면 건너편 큰길) 사이에 자리가 있어야 남는다. 강 줄 옆 띠에서는 강변 길이 큰길 노릇을 한다(강 줄에는 길이 없다). 강변 길은 빼지 않는다.
  //   뼈대 줄을 끈 도시(lab.frame false)에서는 전의 규칙 그대로다(큰길과만 견준다)
  const loA = (fam, K) => ((fam === 1 && isRiv(4 * K)) || (fam === 0 && isRail(4 * K)) ? 4 * K + 1 : 4 * K), hiA = (fam, K) => ((fam === 1 && isRiv(4 * K + 4)) || (fam === 0 && isRail(4 * K + 4)) ? 4 * K + 3 : 4 * K + 4); // 선로 옆 띠에서는 선로 옆 길이 큰길 노릇(3-2a)
  const drop = (fam, n, J) => {
    if (!warp) return false; const key = fam + ':' + n + ':' + J; let v = dropMemo.get(key); if (v !== undefined) return v;
    const K = Math.floor(n / 4), lo = 4 * K, fits = (a, b) => { for (let i = 4 * J; i <= 4 * J + 4; i++) if (room(fam, a, b, i) < ROOM) return false; return true; };
    if (!FRAME_ON) v = !(fits(lo, n) && fits(n, lo + 4));
    else if ((fam === 1 && rivSide(n)) || (fam === 0 && railSide(n))) v = false;
    else {
      const a = loA(fam, K), b = hiA(fam, K), c = lo + 2, q = n - lo;
      if (pair(fam, K)) v = !(fits(a, n) && fits(n, b) && (q !== 3 || fits(c, n))); // 짝 띠의 셋째 줄: 짝의 둘째 줄(75m 자리)과도 견준다
      else if (q === 2) v = !(fits(a, c) && fits(c, b));
      else { const mid = !drop(fam, c, J); v = q === 1 ? !(fits(a, n) && fits(n, mid ? c : b)) : !(fits(mid ? c : a, n) && fits(n, b)); }
    }
    if (dropMemo.size > 60000) dropMemo.clear(); dropMemo.set(key, v); return v;
  };
  // 「강가의 좁은 띠」(3-1, 예오스: 강변 공원 띠는 이번에 만들지 않는다. 좁은 띠가 어디인지 표시만):
  //   띠 = 강 N의 s쪽(+1 북, -1 남) 구역을 강을 따라 줄 4칸(176m)씩 자른 것 j(세로줄 4j ~ 4j+4). 띠 안에서 폭(강 가운데 ~ 이웃 뼈대 줄, 세계 좌표)이 가장 좁은 곳이 RIV.strip(286m)보다 좁으면 좁은 띠다(설계 4-4).
  //   좁은 띠에서는 줄 간격이 22m 아래로 눌려(가장 좁은 곳은 4m) 길을 만들 수 없다. 그래서 띠 안쪽의 길은 비운다(Claude가 정했다): 강과 나란한 줄(강변 길과 뼈대 줄은 남긴다)과, 띠를 가로지르는 줄 가운데 2차로·4차로가 아닌 것.
  //   남은 것은 강변 길·이웃 4차로·띠의 경계인 2차로로 둘러싸인 빈 땅 하나다(공원은 설계 11-2의 7번에서 만든다. 그때 강변 길도 지운다). 폭은 격자 줄의 제자리(base)에서 잰다(길의 있고 없음을 정하는 값이라 교차점 자리를 부를 수 없다)
  const stripMemo = new Map();
  const stripW = (N, s, j) => { let w = 1e9; for (let i = 4 * j; i <= 4 * j + 4; i++) { const x = base(i), a = warp.fwd(x, N * AZ), b = warp.fwd(x, (N + s) * AZ); w = Math.min(w, Math.hypot(b[0] - a[0], b[1] - a[1])); } return w; };
  const strip = (N, s, j) => { if (!FRAME_ON || frame(1, N) !== 'RIV') return false; const key = N + ',' + s + ',' + j; let v = stripMemo.get(key); if (v === undefined) { v = stripW(N, s, j) < RIV.strip; if (stripMemo.size > 20000) stripMemo.clear(); stripMemo.set(key, v); } return v; };
  /** 세계 좌표의 네모에 걸치는 좁은 띠가 있는가(띠의 네 귀를 덮는 네모로 어림한다) */
  const stripNear = (x0, x1, y0, y1) => {
    const b = gridBox(x0, x1, y0, y1), M = Math.floor(b[2] / AZ), M1 = Math.floor(b[3] / AZ), j0 = Math.floor(b[0] / (4 * P)), j1 = Math.floor(b[1] / (4 * P));
    for (let N = M; N <= M1 + 1; N++) { if (frame(1, N) !== 'RIV') continue; for (const sd of [-1, 1]) { const ya = Math.min(N, N + sd) * AZ, yb = Math.max(N, N + sd) * AZ; if (yb < b[2] || ya > b[3]) continue; for (let j = j0; j <= j1; j++) if (strip(N, sd, j)) return true; } }
    return false;
  };
  /** 줄 n(무리 fam)의 i번째 조각이 좁은 띠 안인가(강 통로의 조각·강변 길·뼈대 줄은 부르기 전에 걸러 낸다) */
  const stripCut = (fam, n, i) => { const M = Math.floor((fam ? n : i) / 12), j = Math.floor((fam ? i : n) / 4); return strip(M, 1, j) || strip(M + 1, -1, j); };
  const wmemo = new Map(), mix = (A, B, t) => [lerp(A[0], B[0], t), lerp(A[1], B[1], t)];
  /** 교차점 (k, m)의 세계 좌표. 갈림목은 변형을 그대로 받고, 곧게 지나가기만 하는 자리는 옮겨진 양쪽 닻을 이은 선 위(줄 좌표에서와 같은 비율)에 놓는다: 길은 갈림목 사이에서 곧다 */
  const wpos = (k, m, d = 0) => {
    const key = k + '_' + m; let p = wmemo.get(key) || (dry && dry.w.get(key)); if (p) return p;
    const g = gpos(k, m); p = warp.fwd(g[0], g[1], k, m);
    if (d > 8) return p;
    if (thru(0, k, m) && !railSide(k)) { let a = m - 1, b = m + 1; while (thru(0, k, a) && m - a < 12) a--; while (thru(0, k, b) && b - m < 12) b++; const A = gpos(k, a), B = gpos(k, b); p = mix(wpos(k, a, d + 1), wpos(k, b, d + 1), (g[1] - A[1]) / (B[1] - A[1])); } // 선로 옆 길(3-2a)도 강변 길처럼 갈림목이 변형을 그대로 받는다
    // 강변 길(3-1)은 빼고: 강변 길에서 네거리는 다리 자리뿐이라(나머지는 전부 T자다) 닻과 닻 사이가 528m까지 벌어지고, 그 사이를 곧게 이으면 굽은 강에서 14m까지 벗어나 옆 블록을 누른다.
    //   강변 길의 갈림목은 변형을 그대로 받는다(갈림목마다 얕게 꺾이며 강을 따라간다). 꺾이는 쪽 블록은 강이라 필지가 없고, 도시 쪽 블록은 갈림목이 모퉁이라 변 가운데가 꺾이지 않는다
    else if (thru(1, k, m) && !rivSide(m)) { let a = k - 1, b = k + 1; while (thru(1, a, m) && k - a < 12) a--; while (thru(1, b, m) && b - k < 12) b++; const A = gpos(a, m), B = gpos(b, m); p = mix(wpos(a, m, d + 1), wpos(b, m, d + 1), (g[0] - A[0]) / (B[0] - A[0])); }
    if (dry) { dry.w.set(key, p); return p; }
    if (wmemo.size > 60000) wmemo.clear();
    wmemo.set(key, p); return p;
  };
  /** 교차점 (k, m)의 자리(세계 좌표). 밖에서 쓰는 자리는 전부 이것이다 */
  const pos = warp ? wpos : gpos;
  /** 교차점 (k, m)의 자리를 메모를 건드리지 않고 묻는다(이미 적힌 자리는 그대로 쓴다) */
  const dryMaps = { g: new Map(), w: new Map() }, posDry = (k, m) => { const o = dry; if (dryMaps.g.size > 20000) { dryMaps.g.clear(); dryMaps.w.clear(); } dry = dryMaps; try { return pos(k, m); } finally { dry = o; } };
  /** 줄 n(무리 fam)의 a번째 자리에서 b번째 자리까지의 길이(세계 좌표) */
  const wlen = (fam, n, a, b) => { const p = fam ? pos(a, n) : pos(n, a), q = fam ? pos(b, n) : pos(n, b); return Math.hypot(q[0] - p[0], q[1] - p[1]); };
  /** 한 격자(from)의 점을 다른 격자(to)의 같은 자리로 옮기는 함수를 만든다. 점이 든 칸을 걸어서 찾고(앞에 찾은 칸에서 시작한다) 칸 안에서는 쌍선형을 거꾸로 푼다 */
  const quadMap = (from, to) => {
    let ck = 0, cm = 0, lx = 1e18, ly = 1e18;
    return (x, y) => {
      let k = ck, m = cm; if (Math.abs(x - lx) + Math.abs(y - ly) > 400) { k = Math.floor(x / P); m = Math.floor(y / P); }
      let a, b, c, e;
      for (let it = 0; it < 600; it++) { // 칸의 네 변마다 점이 바깥쪽이면 그쪽 이웃 칸으로 간다
        a = from(k, m); b = from(k + 1, m); c = from(k + 1, m + 1); e = from(k, m + 1);
        if ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]) < -1e-9) m--; else if ((c[0] - b[0]) * (y - b[1]) - (c[1] - b[1]) * (x - b[0]) < -1e-9) k++;
        else if ((e[0] - c[0]) * (y - c[1]) - (e[1] - c[1]) * (x - c[0]) < -1e-9) m++; else if ((a[0] - e[0]) * (y - e[1]) - (a[1] - e[1]) * (x - e[0]) < -1e-9) k--; else break;
      }
      ck = k; cm = m; lx = x; ly = y;
      // p = a + u·E + v·F + u·v·G 를 푼다
      const Ex = b[0] - a[0], Ey = b[1] - a[1], Fx = e[0] - a[0], Fy = e[1] - a[1], Gx = a[0] - b[0] + c[0] - e[0], Gy = a[1] - b[1] + c[1] - e[1], Hx = x - a[0], Hy = y - a[1];
      const k2 = Gx * Fy - Gy * Fx, k1 = Ex * Fy - Ey * Fx + Hx * Gy - Hy * Gx, k0 = Hx * Ey - Hy * Ex; let v;
      if (Math.abs(k2) < 1e-9 * Math.abs(k1)) v = -k0 / k1; else { const w = Math.sqrt(Math.max(0, k1 * k1 - 4 * k0 * k2)), v1 = (-k1 + w) / (2 * k2), v2 = (-k1 - w) / (2 * k2); v = Math.abs(v1 - 0.5) < Math.abs(v2 - 0.5) ? v1 : v2; }
      const dx = Ex + Gx * v, dy = Ey + Gy * v, u = Math.abs(dx) > Math.abs(dy) ? (Hx - Fx * v) / dx : (Hy - Fy * v) / dy;
      const A = to(k, m), B = to(k + 1, m), C = to(k + 1, m + 1), E = to(k, m + 1);
      return [A[0] + (B[0] - A[0]) * u + (E[0] - A[0]) * v + (A[0] - B[0] + C[0] - E[0]) * u * v, A[1] + (B[1] - A[1]) * u + (E[1] - A[1]) * v + (A[1] - B[1] + C[1] - E[1]) * u * v];
    };
  };
  /** 세계 좌표 → 줄 좌표 */
  const unwarp = warp ? quadMap(wpos, gpos) : (x, y) => [x, y];
  /** 줄 좌표 → 세계 좌표(교차점이 아닌 점. 교차점은 pos) */
  const toWorld = warp ? quadMap(gpos, wpos) : (x, y) => [x, y];
  /** 세계 좌표의 네모를 덮는 줄 좌표의 네모 [x0, x1, y0, y1]: 둘레를 22m쯤마다 거꾸로 옮겨 그 테두리를 잡는다 */
  const gridBox = (x0, x1, y0, y1) => {
    if (!warp) return [x0, x1, y0, y1];
    let a0 = 1e18, a1 = -1e18, b0 = 1e18, b1 = -1e18; const nx = Math.max(1, Math.ceil((x1 - x0) / 22)), ny = Math.max(1, Math.ceil((y1 - y0) / 22));
    const see = (x, y) => { const g = unwarp(x, y); if (g[0] < a0) a0 = g[0]; if (g[0] > a1) a1 = g[0]; if (g[1] < b0) b0 = g[1]; if (g[1] > b1) b1 = g[1]; };
    for (let t = 0; t < nx; t++) see(x0 + ((x1 - x0) * t) / nx, y0); for (let t = 0; t < ny; t++) see(x1, y0 + ((y1 - y0) * t) / ny);
    for (let t = nx; t > 0; t--) see(x0 + ((x1 - x0) * t) / nx, y1); for (let t = ny; t > 0; t--) see(x0, y0 + ((y1 - y0) * t) / ny);
    return [a0, a1, b0, b1];
  };
  /** 세계 좌표로 묻는 함수를 줄 좌표 함수에 잇는다(변형이 없으면 그 함수 그대로) */
  const world = f => (warp ? (x, y, ...r) => { const g = unwarp(x, y); return f(g[0], g[1], ...r); } : f);

  // ── 층 1·2와 길 조각의 속성(2단계 준비. 설계_길그물.md 1절·10절) ── 층 0(뼈대 줄)은 맨 위에 있다. 층 1·2는 아직 비어 있다
  /** 층 1. 구역 (K, M)(4차로 줄 12K~12K+12, 12M~12M+12의 칸)의 성격과 묶음 { kind, group }. 지금은 없다 */
  const zone = (K, M) => null;
  /** 층 2. 구역 (K, M)에 놓인 부지들 [{ kind, k0, k1, m0, m1, … }]. 지금은 없다 */
  const sites = (K, M) => [];
  /** 줄 n(무리 fam)의 i번째 조각이 좁아지는 구간인가 */
  const wideAt = (fam, n, i) => rank(n) === 'A' && lane2(fam, n / 12, Math.floor(i / 12));
  /** 세로줄 n의 i번째 조각이 보행 다리인가 */
  const footAt = (fam, n, i) => { if (fam !== 0) return false; const N = corrOf(i); return N !== null && spanKind(n, N) === 2; };
  /** 길 조각(무리 fam, 줄 n의 i번째 자리 → i+1)에 붙는 속성(설계 10-1). 없으면 null. 3-1에서 넣은 것:
   *  { wide: true, lanes: 2 } 좁아지는 구간(4차로 줄의 2차로 구간. 길 폭은 그대로, 보도가 넓다) · { bridge: true, river: N, foot?: true } 다리(강변 길에서 강변 길까지. foot: 보행 다리, 차는 못 다닌다)
   *  { riverside: true, river: N, side: ±1 } 강변 길(side: 강의 북쪽 +1, 남쪽 -1). 갈림목에서 갈림목까지의 길 하나는 첫 조각의 속성을 받는다 */
  const tag = (fam, n, i) => {
    if (!FRAME_ON) return null;
    if (fam === 0) { const N = corrOf(i); if (N !== null) return spanKind(n, N) === 2 ? { bridge: true, foot: true, river: N } : wideAt(0, n, i) ? { bridge: true, river: N, wide: true, lanes: 2 } : { bridge: true, river: N }; const rl = railSide(n); if (rl) return { railside: true, rail: rl[0], side: rl[1] }; }
    else { const R = railCorr(i); if (R !== null) { const x = crossKind(n, R); if (x) { const o = { rail: R, cross: x.k, z: +railZ(R, n * P).toFixed(2) }; if (x.clear) o.clear = x.clear; if (x.foot) o.foot = true; if (wideAt(fam, n, i)) { o.wide = true; o.lanes = 2; } return o; } } const rs = rivSide(n); if (rs) return { riverside: true, river: rs[0], side: rs[1] }; }
    return wideAt(fam, n, i) ? { wide: true, lanes: 2 } : null;
  };
  /** 그 자리(줄 좌표)의 땅이 무엇인가: 'water' 강 통로의 가운데(강변 길 사이) · 'strip' 강가의 좁은 띠(폭 RIV.strip 아래. 길을 비웠다. 강변 공원이 될 자리) · null 보통 땅 */
  const landG = (x, y) => { if (!FRAME_ON) return null; const M = Math.floor(y / AZ); for (const [N, s] of [[M, 1], [M + 1, -1]]) { if (frame(1, N) !== 'RIV') continue; const d = Math.abs(y - N * AZ); if (d < 30) return 'water'; if (d > 62 && strip(N, s, Math.floor(x / (4 * P)))) return 'strip'; }
    if (RAIL_ON) { const K = Math.floor(x / AZ); for (const N of [K, K + 1]) if (frame(0, N) === 'RAIL' && Math.abs(x - N * AZ) < 30) return 'rail'; } // 선로 통로(3-2a. 선로 옆 길 사이): 필지 없음
    return null; };
  /** 블록(세계 좌표의 고리)의 땅. 꼭짓점들을 줄 좌표로 옮겨 평균한 자리로 본다: 강은 세계 좌표에서 굽어서 긴 강 블록의 넓이 중심이 강 밖에 놓일 수 있지만, 줄 좌표에서는 곧은 띠라 평균이 띠 가운데에 온다 */
  const landRing = ring => { let x = 0, y = 0; for (const p of ring) { const g = unwarp(p[0], p[1]); x += g[0]; y += g[1]; } return landG(x / ring.length, y / ring.length); };
  /** 격자 칸 (k, m)~(k+1, m+1)의 땅(먼 도시가 건물을 안 세울 칸을 고른다): 'water' · 'strip' · null */
  const cellLand = (k, m) => (!FRAME_ON ? null : corrOf(m) !== null ? 'water' : railCorr(k) !== null ? 'rail' : stripCut(0, k, m) ? 'strip' : null); // 'rail': 선로 통로(3-2a)

  /** 어긋난 T자의 짝: 교차점 (k, m)이 그 한쪽이면 짝의 번호 [k2, m2], 아니면 null */
  const mate = (k, m) => {
    for (const fam of [0, 1]) {
      const n = fam ? m : k, i = fam ? k : m, q = mod(n, 4), K = Math.floor(n / 4);
      if ((q !== 1 && q !== 2) || mod(i, 4) !== 2 || !pair(fam, K) || pair(1 - fam, Math.floor(i / 4))) continue;
      const s = Math.floor((i - 2) / 4); if (track(fam, K, s - 1) === track(fam, K, s)) continue;
      const n2 = q === 1 ? n + 1 : n - 1; return fam ? [k, n2] : [n2, m];
    }
    return null;
  };

  // ── 땅 높이 ──
  const vnoise = (x, y, cell, salt) => {
    const gx = x / cell, gy = y / cell, i = Math.floor(gx), j = Math.floor(gy), fx = gx - i, fy = gy - j, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    return lerp(lerp(hash(i, j, salt), hash(i + 1, j, salt), sx), lerp(hash(i, j + 1, salt), hash(i + 1, j + 1, salt), sx), sy);
  };
  // 언덕(2026-12-11, 예오스: 20m, 평지 1/3): 큰 덩어리(600m·340m 잡음)가 문턱을 넘는 곳이 언덕이고, 그 위에 능선 무늬(290m)가 고갯마루를 만든다.
  const HILL = { top: 25, t0: 0.36, w: 0.48, c1: 600, c2: 340, cr: 290, ar: 0.35, va: 0.6, vr: 264, smA: 60, smB: 95, near: 0.45, ...hillOpt };
  const height = (x, y) => {
    const H = HILL, n = 0.72 * vnoise(x, y, H.c1, 21) + 0.28 * vnoise(x + 137, y - 59, H.c2, 22), u = Math.max(0, Math.min(1, (n - H.t0) / H.w)), hill = u * u * (3 - 2 * u);
    if (hill <= 0) return 0;
    const rg = 1 - Math.abs(2 * vnoise(x + 71, y + 23, H.cr, 23) - 1), A = 12 * P, ax = mod(x, A), ay = mod(y, A), sm = d => { const t = Math.min(1, d / H.vr); return H.va + (1 - H.va) * t * t * (3 - 2 * t); }, dy = Math.min(ay, A - ay);
    // 4차로(A) 줄 가까이는 낮다(줄 위에서 va배, vr 밖은 그대로): 큰길은 골을 따라간다. 강 줄 둘레는 0으로 누른다(3-1): 강 가운데에서 RIV.flat(m)까지는 0, 거기서 vr까지 올라온다
    const fy = isRiv(12 * (ay < A - ay ? Math.floor(y / A) : Math.floor(y / A) + 1)) ? (dy <= RIV.flat ? 0 : sst((dy - RIV.flat) / (H.vr - RIV.flat))) : sm(dy);
    const dx = Math.min(ax, A - ax), fx = isRail(12 * (ax < A - ax ? Math.floor(x / A) : Math.floor(x / A) + 1)) ? (dx <= RAIL.flat ? 0 : sst((dx - RAIL.flat) / (H.vr - RAIL.flat))) : sm(dx); // 선로 줄 둘레도 0으로 누른다(3-2a. 선로는 언덕을 오르내리지 못한다)
    return H.top * hill * (1 - H.ar + H.ar * rg) * fx * fy;
  };
  // ── 급경사 주거 구역(4단계, 2026-12-13, 예오스: 언덕 가장자리 몇 군데에만 급경사 구역. 도시 전체 경사·평지 1/3·큰길 쪽 상권은 그대로. 구역 안 골목은 12%를 넘어 계단길이 생긴다) ──
  // 구역 자리: cell(m) 칸마다 후보 하나(p만큼만). 칸 안에서 언덕 비탈 한가운데(높이 hill[0]~hill[1]m)이고 원래 경사가 gmin을 넘는, 계단길이 될 수 있는 길 조각 가운데 가장 가파른 것이 중심이다. 없으면 구역도 없다.
  // 구역 안에서는 그 중심 높이 둘레 band(m)의 높이 띠를 좁은 벼랑처럼 몰아 세운다(띠의 위아래는 평평해지고 가운데는 pow배쯤 가팔라진다. 띠 밖과 언덕의 최고 높이는 그대로다).
  // 큰길(A·B) 줄의 교차점은 원래 높이 그대로 둔다(아래 nodeH0). 수치는 전부 Claude가 정했다.
  // shopStreet: 구역마다 비탈을 오르는 길 하나를 상점가로 고르는 스위치(예오스: 비탈 상점가는 코덱스가 조사한 뒤에 넣는다. 자리만 남긴다). 켜면 그 길에 면한 필지는 「비탈일수록 주거」 규칙에서 빠진다(lots.js).
  // 지정 구역(2026-12-13, 예오스: 급경사 구역 하나를 시작 지점에서 300~400m 안에 지정한다. 나머지 구역 규칙은 그대로): fixed의 구역은 위 규칙과 따로 늘 있다.
  //   시작 지점 300~400m 안은 원래 땅이 3%쯤의 완만한 비탈(높이 4~8m)이고 골목 조각이 88m씩이라, 높이 띠를 몰아 세우는 것만으로는 12%가 나오지 않는다.
  //   그래서 이 구역만 땅을 돋운다(둔덕): 계단길로 지정한 조각(세로줄 n의 a번째 갈림목에서 다음 갈림목까지)의 높은 쪽 끝을 꼭대기로, 반지름 R 안을 lift(m)까지 올린다(꼭대기에서 멀어지는 만큼 고르게 낮아지는 원뿔꼴: 사방의 길이 같은 경사가 된다).
  //   큰길(A·B) 줄의 교차점은 다른 구역처럼 그대로 둔다. 지정한 조각은 짝수 줄이어도 계단길이다(양옆 블록은 다른 길로 차가 닿는다). r: 필지 규칙(주거 비중·단 나누기)이 미치는 반지름.
  //   자리·lift·R·r은 Claude가 정했다: 계단길(89m)이 평균 12%를 넘고(12.7%), 둔덕을 오르는 찻길은 갈림목 사이 평균 9~11%에 머무는 값이다(길 가운데의 가장 급한 곳은 12%를 넘는다).
  const STEEP = { cell: 460, p: 0.85, r: [120, 180], band: 10, pow: 7, gmin: 0.04, seg: 62, hill: [4, 16], shopStreet: false, fixed: [{ fam: 0, n: 6, a: 8, lift: 8.7, R: 89, r: 120, shop: { fam: 1, n: 10 } }], ...(hillOpt && hillOpt.steep) };
  const grad0 = (x, y, d = 20) => [(height(x + d, y) - height(x - d, y)) / (2 * d), (height(x, y + d) - height(x, y - d)) / (2 * d)];
  const zoneMemo = new Map();
  const steepZone = (I, J) => {
    const key = I + ',' + J; let z = zoneMemo.get(key); if (z !== undefined) return z;
    z = null;
    if (STEEP.p > 0 && hash(I, J, 91) < STEEP.p) {
      // 계단길이 될 수 있는 길 조각(큰길이 아닌 홀수 줄, 짝 띠가 아닌 줄, 갈림목 사이 seg(m) 이하) 가운데 원래 경사가 가장 급한 것을 찾아 그 가운데를 구역 중심으로 삼는다.
      // 벼랑의 가운데 높이를 그 조각의 가운데에 맞추므로 그 조각은 늘 12%를 넘는다(계단길). 나란한 이웃 줄도 같은 벼랑을 넘는다.
      const C = STEEP.cell, lo = v => Math.ceil(((v + 0.15) * C) / P), hi = v => Math.floor(((v + 0.85) * C) / P); let best = 0;
      for (const fam of [0, 1]) for (let n = lo(fam ? J : I); n <= hi(fam ? J : I); n++) {
        if (rank(n) || mod(n, 2) === 0 || pair(fam, Math.floor(n / 4))) continue;
        const at = t => (fam ? gpos(t, n) : gpos(n, t)), nd = t => (fam ? isNode(t, n) : isNode(n, t));
        for (let a = lo(fam ? I : J); a < hi(fam ? I : J); a++) {
          if (!nd(a) || !link(fam, n, a)) continue; let b = a + 1; while (!nd(b) && b - a < 3 && link(fam, n, b)) b++; if (!nd(b) || rank(a) || rank(b)) continue; // 큰길 위의 교차점은 높이를 안 바꾸므로 양끝이 다 골목 교차점인 조각만
          const pa = at(a), pb = at(b), L = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]), Lw = wlen(fam, n, a, b); if (Lw > STEEP.seg) continue; // 길이·경사는 세계 좌표의 길이로 잰다(변형이 없으면 L과 같다). 방향 dir은 줄 좌표의 것
          const ha = height(pa[0], pa[1]), hb = height(pb[0], pb[1]), hc = (ha + hb) / 2, g = Math.abs(hb - ha) / Lw; if (hc < STEEP.hill[0] || hc > STEEP.hill[1] || g < STEEP.gmin || g <= best) continue;
          const sg = hb >= ha ? 1 : -1; best = g; z = { x: (pa[0] + pb[0]) / 2, y: (pa[1] + pb[1]) / 2, hc, g, dir: [(sg * (pb[0] - pa[0])) / L, (sg * (pb[1] - pa[1])) / L], r: STEEP.r[0] + (STEEP.r[1] - STEEP.r[0]) * hash(I, J, 94), I, J };
        }
      }
      if (z) { const up = Math.abs(z.dir[0]) >= Math.abs(z.dir[1]); z.shop = { fam: up ? 1 : 0, n: Math.round((up ? z.y : z.x) / P / 2) * 2 }; } // 상점가 자리: 비탈을 오르는 쪽으로 난 짝수 줄(차가 다니는 줄) 가운데 중심에 가까운 것
    }
    if (zoneMemo.size > 4000) zoneMemo.clear(); zoneMemo.set(key, z); return z;
  };
  /** 지정 구역들(STEEP.fixed): { x, y(둔덕 꼭대기), mid(계단길 가운데), ends, hc, dir, r, R, lift, fixed, key(계단길 조각), shop } */
  let fixedMemo = null;
  const fixedZones = () => {
    if (fixedMemo) return fixedMemo; fixedMemo = [];
    for (const f of STEEP.fixed || []) {
      const at = t => (f.fam ? gpos(t, f.n) : gpos(f.n, t)), nd = t => (f.fam ? isNode(t, f.n) : isNode(f.n, t)); let b = f.a + 1; while (!nd(b) && b - f.a < 8) b++;
      const pa = at(f.a), pb = at(b), ha = height(pa[0], pa[1]), hb = height(pb[0], pb[1]), up = hb >= ha, top = up ? pb : pa, L = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]), sg = up ? 1 : -1, Lw = wlen(f.fam, f.n, f.a, b);
      // 돋우는 높이는 계단길의 세계 좌표 길이에 맞춰 늘이거나 줄인다(lift는 줄 좌표 길이 89m에 맞춘 값): 변형이 계단길을 늘이거나 줄여도 계단길의 평균 경사가 정한 값(12.7%)으로 남는다
      fixedMemo.push({ x: top[0], y: top[1], mid: [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2], ends: [pa, pb], hc: (ha + hb) / 2, g: Math.abs(hb - ha) / Lw, dir: [(sg * (pb[0] - pa[0])) / L, (sg * (pb[1] - pa[1])) / L], r: f.r, R: f.R, lift: (f.lift * Lw) / L, fixed: true, key: f.fam + ':' + f.n + ':' + f.a, shop: f.shop });
    }
    return fixedMemo;
  };
  /** 그 자리에 걸친 급경사 구역들 [[구역, 세기 0~1]…] */
  const steepNear = (x, y) => { const I = Math.floor(x / STEEP.cell), J = Math.floor(y / STEEP.cell), out = []; for (const z of fixedZones()) { const d = Math.hypot(x - z.x, y - z.y); if (d < z.r) { const t = Math.max(0, Math.min(1, (z.r - d) / (0.35 * z.r))); out.push([z, t * t * (3 - 2 * t)]); } } for (let a = I - 1; a <= I + 1; a++) for (let b = J - 1; b <= J + 1; b++) { const z = steepZone(a, b); if (!z) continue; const d = Math.hypot(x - z.x, y - z.y); if (d < z.r) { const t = Math.max(0, Math.min(1, (z.r - d) / (0.35 * z.r))); out.push([z, t * t * (3 - 2 * t)]); } } return out; };
  const steepAt = (x, y) => steepNear(x, y).reduce((m, [, w]) => Math.max(m, w), 0);
  /** 급경사 구역을 넣은 땅 높이 */
  const heightS = (x, y) => {
    let h = height(x, y); if (h <= 0) return h;
    for (const [z, w] of steepNear(x, y)) { if (z.fixed) { const d = Math.hypot(x - z.x, y - z.y); if (d < z.R) h += z.lift * (1 - d / z.R); continue; } /* 지정 구역: 둔덕 */ const a = z.hc - STEEP.band / 2, t = (h - a) / STEEP.band; if (t <= 0 || t >= 1) continue; const tp = Math.pow(t, STEEP.pow), sp = tp / (tp + Math.pow(1 - t, STEEP.pow)); h += (a + STEEP.band * sp - h) * w; }
    return h;
  };
  /** 상점가로 고른 길인가(shopStreet 스위치가 켜졌을 때만): 그 점이 구역 안이고, 길 방향 t가 고른 줄과 나란하고, 그 줄 위다 */
  const shopStreet = (x, y, t) => { if (!STEEP.shopStreet) return false; for (const [z] of steepNear(x, y)) { const horiz = Math.abs(t[0]) > Math.abs(t[1]); if ((z.shop.fam === 1) === horiz && idx(z.shop.fam === 1 ? y : x) === z.shop.n) return true; } return false; };
  /** 큰길(A·B) 줄 n이 i번째 자리에서, 길을 따라 고르게 한 높이와 그 자리 높이의 차. A는 앞뒤 180m(60m씩, 무게 4·3·2·1), B는 앞뒤 95m(무게 2·1) */
  const ease = (fam, n, i) => {
    const p = fam ? gpos(i, n) : gpos(n, i), A = rank(n) === 'A', d = A ? HILL.smA : HILL.smB, W = A ? [4, 3, 2, 1] : [2, 1], h0 = height(p[0], p[1]); if (!d) return 0;
    let sum = W[0] * h0, ws = W[0];
    for (let q = 1; q < W.length; q++) { sum += W[q] * (fam ? height(p[0] - q * d, p[1]) + height(p[0] + q * d, p[1]) : height(p[0], p[1] - q * d) + height(p[0], p[1] + q * d)); ws += 2 * W[q]; }
    return sum / ws - h0;
  };
  /** 교차점 (k, m)의 땅 높이. 큰길(A·B)은 길을 따라 고르게 해서 골목보다 완만하다(언덕을 조금 깎고 골을 조금 메운 셈). 큰길 바로 옆 줄은 그 절반쯤(near)을 따라간다.
   *  어긋난 T자 둘은 같은 높이(둘의 평균) */
  const nodeH0 = (k, m) => {
    if (isRiv(m) || rivSide(m) || isRail(k) || railSide(k)) return 0; // 강 통로(강변 길과 다리)·선로 통로(선로 옆 길과 건너는 길)는 평평하다(높이 0)
    const p = gpos(k, m), kr = Math.round(k / 4) * 4, mr = Math.round(m / 4) * 4, wv = k === kr ? 1 : Math.abs(k - kr) === 1 ? HILL.near : 0, wh = m === mr ? 1 : Math.abs(m - mr) === 1 ? HILL.near : 0;
    let h = wv === 1 || wh === 1 ? height(p[0], p[1]) : heightS(p[0], p[1]); /* 큰길 줄은 급경사 구역을 넣기 전의 높이(큰길은 그대로 둔다) */ if (wv || wh) h += ((wv ? wv * ease(0, kr, m) : 0) + (wh ? wh * ease(1, mr, k) : 0)) / Math.max(1, wv + wh);
    return Math.max(0, h);
  };
  const nodeH = (k, m) => { const t = mate(k, m); return t ? (nodeH0(k, m) + nodeH0(t[0], t[1])) / 2 : nodeH0(k, m); };

  // ── 계단길(階段道)과 육교(横断歩道橋) ── (2026-12-12, 예오스: 지면이 완만하게만 이어져 계단이 없다. 육교는 4차로 길 중간에, 언덕에는 계단길)
  /** 계단길: 큰길이 아닌 홀수 줄의 한 줄기(갈림목에서 갈림목까지)가 STAIR.dh(m) 넘게 오르고 평균 경사가 STAIR.g를 넘으면, 차가 못 다니는 계단길이다.
   *  짝수 줄은 늘 차가 다닌다(블록마다 차가 닿는 길이 남는다). 짝 띠(어긋난 T자)의 줄은 뺀다. 줄 n의 i번째 조각(i → i+1)이 계단길이면 true */
  // 「계단길 폭」(2026-12-15, 예오스: 2.5m → 계단길마다 3.5~5m. 레퍼런스 스가 신사 계단): 줄 조각 (무리, 줄, 시작 자리)로 해시. 폭 4m 넘으면 가운데 난간(roads/furniture.js)
  const stairW = (fam, n, i) => +(STAIR.w[0] + (STAIR.w[1] - STAIR.w[0]) * hash(n, i, fam ? 272 : 271)).toFixed(2);
  const STAIR = { dh: 1.8, g: 0.12, w: [3.5, 5] }, stairMemo = new Map(); // 2026-12-11 밤 g 0.04 → 0.12(예오스 B안: 일본 도로 경사 한계 12%를 넘는 곳만. 4%는 실제라면 그냥 비탈길이다)
  const stairs = (fam, n, i) => {
    if (rank(n) || !link(fam, n, i)) return false;
    const nd = t => (fam ? isNode(t, n) : isNode(n, t)); let a = i, b = i + 1; while (!nd(a) && i - a < 8) a--; while (!nd(b) && b - i < 8) b++;
    const key = fam + ':' + n + ':' + a; let v = stairMemo.get(key);
    if (v === undefined && fixedZones().some(z => z.key === key)) { v = true; stairMemo.set(key, v); } // 지정 구역의 계단길
    if (v === undefined && (mod(n, 2) === 0 || pair(fam, Math.floor(n / 4)))) return false;
    if (v === undefined) { const dh = Math.abs((fam ? nodeH(b, n) : nodeH(n, b)) - (fam ? nodeH(a, n) : nodeH(n, a))), L = wlen(fam, n, a, b); /* 세계 좌표의 길이 */ v = dh >= STAIR.dh && dh / L >= STAIR.g; if (stairMemo.size > 20000) stairMemo.clear(); stairMemo.set(key, v); }
    return v;
  };
  /** 육교: 4차로(A) 줄 n에서, 신호 교차로 사이(줄 4칸) 열 곳에 세 곳쯤. 가운데 갈림목 옆 칸(4로 나눈 나머지 1이나 2) 하나에 둔다. i번째 조각에 육교가 있으면 true */
  const bridge = (fam, n, i) => { if (rank(n) !== 'A' || (fam === 1 && isRiv(n)) || (fam === 0 && isRail(n)) || wideAt(fam, n, i)) return false; /* 강 줄에는 길이 없고, 좁아지는 구간에는 육교를 두지 않는다(횡단보도) */ const q = mod(i, 4), J = Math.floor(i / 4); return (q === 1 || q === 2) && hash(n, J, fam ? 53 : 52) < 0.3 && (hash(n, J, fam ? 55 : 54) < 0.5 ? 1 : 2) === q; };

  // ── 구획 ──
  const idx = v => Math.round(v / P); // 그 좌표(줄 좌표) 근처의 줄 번호
  /** 세계 좌표 (x, y) 근처의 줄 번호 [세로줄 k, 가로줄 m]. 밖에서는 idx 대신 이것을 쓴다(변형이 있으면 세계 좌표 하나로는 줄 번호를 알 수 없다) */
  const lineAt = (x, y) => { const g = unwarp(x, y); return [idx(g[0]), idx(g[1])]; };
  /** 세계 좌표의 네모 [x0, x1] × [y0, y1]을 덮는 줄 번호 범위 [k0, k1, m0, m1](양쪽으로 pad줄 더) */
  const span = (x0, x1, y0, y1, pad = 0) => { const b = gridBox(x0, x1, y0, y1); return [idx(b[0]) - pad, idx(b[1]) + pad, idx(b[2]) - pad, idx(b[3]) + pad]; };
  // ── 「희귀 장소」(2026-12-13 밤, 예오스: 자동 산책에 희귀 장소 가중치. 목록은 생성 규칙에서 계산으로 얻는다. 안 만들어진 구획도 조회되게, 나중에 다른 희귀 장소를 붙일 수 있게 목록 형태로) ──
  // RARE: 종류마다 { kind, find(x, y, R) → [장소…] }. 장소 = { kind, key(같은 곳이면 같은 글), x, y(끌어당기는 점), r(이 안이면 닿았다. 계단길은 a·b 선분 위 3m), … }.
  // 새 희귀 장소는 여기에 하나를 더하면 된다(player/rareguide.js가 kind로 무게를 고른다). 구획 메시를 만들지 않고 길 그물 규칙(stairs, steepZone)만 부른다
  const RARE = [
    { kind: 'stairs', find(x, y, R) { // 계단길: 반경 안의 줄 조각마다 stairs()(기억해 둔다)
      const out = [], seen = new Set(), k0 = idx(x), m0 = idx(y), w = Math.ceil(R / P) + 1;
      for (const fam of [0, 1]) for (let n = (fam ? m0 : k0) - w; n <= (fam ? m0 : k0) + w; n++) for (let i = (fam ? k0 : m0) - w; i <= (fam ? k0 : m0) + w; i++) {
        if (!stairs(fam, n, i)) continue; const nd = t => (fam ? isNode(t, n) : isNode(n, t)); let a = i, b = i + 1; while (!nd(a) && i - a < 8) a--; while (!nd(b) && b - i < 8) b++;
        const key = 's:' + fam + ':' + n + ':' + a; if (seen.has(key)) continue; seen.add(key);
        const pa = fam ? gpos(a, n) : gpos(n, a), pb = fam ? gpos(b, n) : gpos(n, b), ha = fam ? nodeH(a, n) : nodeH(n, a), hb = fam ? nodeH(b, n) : nodeH(n, b), c = [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2];
        if (Math.hypot(c[0] - x, c[1] - y) > R) continue;
        out.push({ kind: 'stairs', key, x: c[0], y: c[1], a: pa, b: pb, low: ha <= hb ? pa : pb, high: ha <= hb ? pb : pa, rise: Math.abs(hb - ha) });
      }
      return out;
    } },
    { kind: 'steep', find(x, y, R) { // 급경사 구역: 칸마다 steepZone()과 지정 구역
      const out = [], C = STEEP.cell, e = R + STEEP.r[1];
      for (let I = Math.floor((x - e) / C); I <= Math.floor((x + e) / C); I++) for (let J = Math.floor((y - e) / C); J <= Math.floor((y + e) / C); J++) { const z = steepZone(I, J); if (z && Math.hypot(z.x - x, z.y - y) - z.r <= R) out.push({ kind: 'steep', key: 'z:' + I + ',' + J, x: z.x, y: z.y, r: z.r }); }
      for (const z of fixedZones()) if (Math.hypot(z.x - x, z.y - y) - z.r <= R) out.push({ kind: 'steep', key: 'zf:' + z.key, x: z.x, y: z.y, r: z.r });
      return out;
    } },
  ];
  /** 반경 R 안의 희귀 장소 목록. kinds: 고를 종류(없으면 전부) */
  const rare = (x, y, R, kinds = null) => RARE.filter(q => !kinds || kinds.includes(q.kind)).flatMap(q => q.find(x, y, R));
  /** 편의점 자리(2026-12-11 밤, 예오스: 모퉁이마다 편의점이 붙고 이웃 브랜드가 같다 → 간격 규칙, 브랜드 이웃 겹치지 않게).
   *  교차점을 2×2칸씩 묶고, 칸마다 교차점 하나를 후보로 뽑는다(KON.on의 확률로만 쓴다). 이웃 칸의 후보와 교차점 한 칸(44m) 안으로 붙으면 해시가 작은 쪽만 남는다.
   *  남은 후보 교차점에서 모퉁이 하나(사분면 q)만 편의점이 될 수 있다. 그 모퉁이 건물이 편의점이 못 되는 건물(주택, 좁은 땅)이면 그 자리는 비어 있다.
   *  브랜드: 해시로 뽑되(세븐 0.42, 패밀리마트 0.3, 로손 0.28), 교차점 세 칸(132m) 안의 앞선 후보와 같으면 다음 브랜드로. 수치는 Claude가 정했다(실제 밀도는 확인 못 함) */
  const KON = { C: 2, on: 0.85 };
  const konCand = (K, M) => { if (hash(K, M, 61) >= KON.on) return null; const k = K * KON.C + Math.floor(hash(K, M, 62) * KON.C), m = M * KON.C + Math.floor(hash(K, M, 63) * KON.C); return isNode(k, m) ? { k, m, pr: hash(k, m, 64) } : null; };
  const konMemo = new Map(), cheb = (a, b) => Math.max(Math.abs(a.k - b.k), Math.abs(a.m - b.m));
  const konNear = (K, M, R) => { const o = []; for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) { if (!a && !b) continue; const c = konCand(K + a, M + b); if (c) o.push(c); } return o; };
  /** 후보 c가 살아남나(교차점 한 칸 안에 앞선 후보가 없다) */
  const konLive = c => !konNear(Math.floor(c.k / KON.C), Math.floor(c.m / KON.C), 1).some(o => cheb(o, c) <= 1 && o.pr < c.pr);
  /** 살아남은 후보의 브랜드: 해시로 뽑되, 교차점 세 칸(132m) 안의 앞선(해시가 작은) 살아남은 후보와 같으면 다음 브랜드로. 앞선 후보부터 정해지므로 끝난다 */
  const konBrand = c => {
    const key = 'b' + c.k + '_' + c.m; if (konMemo.has(key)) return konMemo.get(key);
    const W = [0.42, 0.3, 0.28]; let r = hash(c.k, c.m, 65), br = 0; for (; br < 2 && (r -= W[br]) > 0; br++);
    const taken = new Set(konNear(Math.floor(c.k / KON.C), Math.floor(c.m / KON.C), 2).filter(o => o.pr < c.pr && cheb(o, c) <= 3 && konLive(o)).map(konBrand));
    for (let t = 0; t < 3 && taken.has(br); t++) br = (br + 1) % 3;
    konMemo.set(key, br); return br;
  };
  const konSite = (k, m) => {
    const key = k + '_' + m; if (konMemo.has(key)) return konMemo.get(key);
    const c = konCand(Math.floor(k / KON.C), Math.floor(m / KON.C)); let out = null;
    if (c && c.k === k && c.m === m && konLive(c)) out = { q: Math.floor(hash(k, m, 66) * 4), brand: konBrand(c) };
    if (konMemo.size > 40000) konMemo.clear(); konMemo.set(key, out); return out;
  };
  /** 건물(필지 가운데 p)이 편의점이 될 수 있으면 브랜드 번호(0 세븐, 1 패밀리마트, 2 로손), 아니면 -1. 가장 가까운 교차점(30m 안)의 사분면으로 본다 */
  const konAt = p => {
    let best = null, bd = 30; const k0 = idx(p[0]), m0 = idx(p[1]);
    for (let k = k0 - 1; k <= k0 + 1; k++) for (let m = m0 - 1; m <= m0 + 1; m++) { if (!isNode(k, m)) continue; const q = gpos(k, m), d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < bd) { bd = d; best = [k, m, q]; } }
    if (!best) return -1; const site = konSite(best[0], best[1]); if (!site) return -1;
    const q = (p[0] > best[2][0] ? 1 : 0) + (p[1] > best[2][1] ? 2 : 0); return q === site.q ? site.brand : -1;
  };
  /** 구획 (i, j)의 길 그물 명세. { bounds, nodes, roads, heights, own(p), core } */
  function district(i, j) {
    const cx0 = i * S, cx1 = cx0 + S, cy0 = j * S, cy1 = cy0 + S, STUB = 40;
    // 창의 여유(구획 밖으로 보는 거리)는 135m다. 강가의 좁은 띠(길을 비운 빈 땅 하나가 176m × 240m까지다) 둘레의 구획만 180m로 넓힌다(3-1): 블록이 창에 잘리지 않게(블록의 넓이 중심이 구획 안이면 블록 전체가 창 안에 들어야 한다)
    const M0 = FRAME_ON && stripNear(cx0 - 60, cx1 + 60, cy0 - 60, cy1 + 60) ? 180 : 135;
    // 「줄 번호로 자르는 창」(2단계 준비): 창은 줄 좌표에서 잡는다. 변형이 없으면 줄 좌표가 세계 좌표라 q = c(전과 같다).
    // 변형이 있으면 「구획 + 135m」(세계 좌표)를 거꾸로 옮겨 그것을 덮는 줄 좌표의 네모를 구하고, 그 네모에서 135m를 뺀 것을 구획 자리로 삼아 아래 규칙을 그대로 쓴다.
    const gb = warp ? gridBox(cx0 - M0, cx1 + M0, cy0 - M0, cy1 + M0) : null;
    const qx0 = gb ? gb[0] + M0 : cx0, qx1 = gb ? gb[1] - M0 : cx1, qy0 = gb ? gb[2] + M0 : cy0, qy1 = gb ? gb[3] - M0 : cy1;
    // 창의 변: 구획에서 135m 넘게 떨어진 첫 줄의 바깥 24m. 줄이 옮겨 가는 폭까지 본다(창 안에 드는 범위에서)
    const kA = idx(qx0) - 9, kB = idx(qx1) + 9, mA = idx(qy0) - 9, mB = idx(qy1) + 9;
    const ext = (fam, n, lo, hi) => { let a = 1e9, b = -1e9; for (let t = lo; t <= hi; t++) { const p = fam ? gpos(t, n) : gpos(n, t), v = p[fam ? 1 : 0]; a = Math.min(a, v); b = Math.max(b, v); } return [a, b]; };
    let kw = idx(qx0); while (ext(0, kw, mA, mB)[1] > qx0 - M0) kw--; let ke = idx(qx1); while (ext(0, ke, mA, mB)[0] < qx1 + M0) ke++;
    let ms = idx(qy0); while (ext(1, ms, kA, kB)[1] > qy0 - M0) ms--; let mn = idx(qy1); while (ext(1, mn, kA, kB)[0] < qy1 + M0) mn++;
    // 다음 줄이 창 변(그 줄의 바깥 24m) 안에 들면(짝 띠의 두 줄은 18m 사이다) 그 줄 밖으로 창을 넓힌다. 창 변 바로 안에 교차점이 있으면 잘린 길이 너무 짧아진다
    while (ext(0, kw - 1, mA, mB)[1] > ext(0, kw, mA, mB)[0] - 27) kw--; while (ext(0, ke + 1, mA, mB)[0] < ext(0, ke, mA, mB)[1] + 27) ke++;
    while (ext(1, ms - 1, kA, kB)[1] > ext(1, ms, kA, kB)[0] - 27) ms--; while (ext(1, mn + 1, kA, kB)[0] < ext(1, mn, kA, kB)[1] + 27) mn++;
    const X0 = Math.round(ext(0, kw, mA, mB)[0] - 24), X1 = Math.round(ext(0, ke, mA, mB)[1] + 24), Y0 = Math.round(ext(1, ms, kA, kB)[0] - 24), Y1 = Math.round(ext(1, mn, kA, kB)[1] + 24);
    const inside = p => p[0] > X0 && p[0] < X1 && p[1] > Y0 && p[1] < Y1;
    const nodes = {}, roads = [], meta = {};
    const hfix = {}; // 교차점의 땅 높이(nodeH). 창에 잘린 길 끝은 terrain.js가 그 자리의 height로 채운다
    const put = (k, m) => { const id = k + '_' + m; if (!nodes[id]) { nodes[id] = pos(k, m); meta[id] = { k, m }; hfix[id] = +nodeH(k, m).toFixed(3); } return id; };
    let nc = 0;
    const cuts = []; // 변형이 있을 때만: 창에 잘린 길 끝 [이름, 줄 좌표] (둘레 순서와 높이에 쓴다)
    const road = (r, ka, ma, kb) => { const t = r.cls === 'X' ? null : ka === kb ? tag(0, ka, ma) : tag(1, ma, ka); if (t) r.tag = t; if (r.stair) r.tag = { ...(r.tag || {}), sw: stairW(ka === kb ? 0 : 1, ka === kb ? ka : ma, ka === kb ? ma : ka) }; roads.push(r); }; // sw: 계단길 폭 // 길 조각의 속성(지금은 없다)을 실어 넣는다
    const seg = (ka, ma, kb, mb, cls) => { // 갈림목에서 갈림목까지 곧은 길 하나: 창으로 자른다(줄 좌표에서)
      const a = gpos(ka, ma), b = gpos(kb, mb), ia = inside(a), ib = inside(b), stair = ka === kb ? stairs(0, ka, ma) : stairs(1, ma, ka);
      if (stair) cls = 'S'; else if (cls === 'A' && (ka === kb ? wideAt(0, ka, ma) : wideAt(1, ma, ka))) cls = 'B'; // 「좁아지는 구간」: 길 그물에서는 2차로(B)이고 tag.wide가 붙는다(길 폭은 4차로와 같고 보도가 넓다. roads/roadnet.js CLS.W). vcls·hcls는 그대로 A를 돌려준다 // 「계단길 등급」(2026-12-13, 예오스: 계단길 전용 길 등급, 폭 2~3m) 길 그물에서는 S(roads/roadnet.js CLS.S). vcls·hcls는 그대로 C·D를 돌려준다(차·먼 도시는 stairs()를 따로 본다)
      if (ia && ib) { road({ cls, path: [put(ka, ma), put(kb, mb)], stair }, ka, ma, kb); return; }
      // 선분과 창의 만남(Liang–Barsky)
      let t0 = 0, t1 = 1; const dx = b[0] - a[0], dy = b[1] - a[1];
      for (const [p, q] of [[-dx, a[0] - X0], [dx, X1 - a[0]], [-dy, a[1] - Y0], [dy, Y1 - a[1]]]) { if (Math.abs(p) < 1e-12) { if (q < 0) return; continue; } const r = q / p; if (p < 0) { if (r > t1) return; if (r > t0) t0 = r; } else { if (r < t0) return; if (r < t1) t1 = r; } }
      if (t1 - t0 < 1e-9) return;
      const snap = p => [Math.abs(p[0] - X0) < 1e-6 ? X0 : Math.abs(p[0] - X1) < 1e-6 ? X1 : p[0], Math.abs(p[1] - Y0) < 1e-6 ? Y0 : Math.abs(p[1] - Y1) < 1e-6 ? Y1 : p[1]];
      const end = (inn, k, m, t) => {
        if (inn) return put(k, m); const id = 'c' + nc++, g = snap([a[0] + dx * t, a[1] + dy * t]);
        if (!warp) { nodes[id] = g; return id; }
        // 변형이 있으면: 옮겨진 길 위의 같은 비율 자리. 다만 창 안쪽 교차점에서 STUB(m)보다 가까우면 그만큼 밖으로 민다(눌리거나 비스듬한 곳에서 잘린 토막이 교차로보다 짧아지지 않게. 비스듬한 4차로 교차로는 35m까지 차지한다). 둘레 순서는 줄 좌표의 자리(g)로 잡는다
        const wa = pos(ka, ma), wb = pos(kb, mb), Lw = Math.hypot(wb[0] - wa[0], wb[1] - wa[1]), ik = ia ? ka : kb, im = ia ? ma : mb, gi = gpos(ik, im), v = ka === kb, out = ia ? 3 : -3; // 안쪽 교차점이 이 길을 차지하는 길이를 어림해(길의 양옆을 따로) 그보다 8m는 길게 남긴다
        let oc = 0; for (const o of [-2.5, 2.5]) { const sh = v ? shape(gi[0] + o, gi[1] + out) : shape(gi[0] + out, gi[1] + o); oc = Math.max(oc, occ(rk(v ? im : ik), rk(v ? ik : im), sh[2], sh[3])); }
        const need = Math.min(0.97, Math.max(STUB, oc + 8) / Lw);
        const tt = ia && !ib ? Math.max(t, need) : ib && !ia ? Math.min(t, 1 - need) : t;
        nodes[id] = mix(wa, wb, tt); cuts.push([id, g, [a[0] + dx * tt, a[1] + dy * tt]]);
        return id;
      };
      road({ cls, path: [end(ia, ka, ma, t0), end(ib, kb, mb, t1)], stair }, ka, ma, kb);
    };
    // 「긴 조각」(3-1): 강가의 좁은 띠에서는 갈림목 사이가 줄 12칸까지 벌어진다(띠 안쪽 길을 비워서). 훑는 범위 밖에서 시작하거나 밖에서 끝나는 조각을 놓치지 않게,
    //   범위의 양끝에서 길을 따라 가장 가까운 갈림목까지(줄 13칸까지) 더 나간다. 뼈대 줄이 없는 도시에서는 갈림목 사이가 줄 2칸을 넘지 않아 전과 같다
    const reach = (on, nd, t, dir) => { if (!FRAME_ON) return t; let u = t; for (let q = 0; q < 13 && !nd(u) && on(dir < 0 ? u - 1 : u); q++) u += dir; return nd(u) ? u : t; };
    for (let k = kw - 1; k <= ke + 1; k++) { // 세로 길: 이어진 조각을 갈림목에서 끊는다
      let from = null; const on = m => vlink(k, m), nd = m => isNode(k, m);
      for (let m = reach(on, nd, ms - 2, -1), m1 = reach(on, nd, mn + 2, 1); m <= m1; m++) {
        if (from !== null && isNode(k, m)) { seg(k, from, k, m, vcls(k, from)); from = null; }
        if (vlink(k, m)) { if (from === null) from = isNode(k, m) ? m : null; } else from = null;
      }
    }
    for (let m = ms - 1; m <= mn + 1; m++) {
      let from = null; const on = k => hlink(k, m), nd = k => isNode(k, m);
      for (let k = reach(on, nd, kw - 2, -1), k1 = reach(on, nd, ke + 2, 1); k <= k1; k++) {
        if (from !== null && isNode(k, m)) { seg(from, m, k, m, hcls(from, m)); from = null; }
        if (hlink(k, m)) { if (from === null) from = isNode(k, m) ? k : null; } else from = null;
      }
    }
    // 「강을 나누는 선」(3-1): 강 블록(강변 길과 다리로 둘러싸인 면)은 다리에서 다리까지라 구획의 창(구획 + 135m)보다 길어질 수 있다(4차로 다리 사이 528m). 창에 잘린 블록은 제 구획을 못 찾는다.
    //   그래서 다리가 없는 2차로 줄 자리마다(줄 4칸 = 176m쯤) 강변 길에서 강변 길까지 폭 0인 선(등급 X: 창의 둘레와 같은 것. 길이 아니다)을 넣어 강 블록을 나눈다. 길 그물·차·사람은 이 선을 길로 치지 않는다
    if (FRAME_ON) for (let N = Math.floor((ms - 2) / 12); N <= Math.ceil((mn + 2) / 12); N++) { if (frame(1, N) !== 'RIV') continue; for (let k = Math.ceil((kw - 1) / 4) * 4; k <= ke + 1; k += 4) if (!spanKind(k, N) && !isRail(k) && isNode(k, 12 * N - 1) && isNode(k, 12 * N + 1)) seg(k, 12 * N - 1, k, 12 * N + 1, 'X'); } // 선로가 강을 건너는 자리(철교. 3-2a)에는 다리가 없지만 양옆 2차로 줄(12N±4)에 다리나 나누는 선이 늘 있어서 강 블록은 352m를 안 넘는다
    // 육교 자리: 4차로 줄의 그 조각 가운데(길 가운데선 위의 점과 길 방향). 놓을지는 city/district.js가 그 자리의 곧은 구간 길이를 보고 정한다
    const bridges = [];
    const half = (k, m, k2, m2) => (warp ? mix(pos(k, m), pos(k2, m2), 0.5) : null); // 변형이 있으면 육교 자리도 옮겨진 길 위에
    for (let k = kw - 1; k <= ke + 1; k++) if (rank(k) === 'A') for (let m = ms - 2; m <= mn + 2; m++) if (bridge(0, k, m)) { const a = gpos(k, m), b = gpos(k, m + 1), p = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (inside(p)) bridges.push({ p: half(k, m, k, m + 1) || p, id: 'v' + k + '_' + m }); }
    for (let m = ms - 1; m <= mn + 1; m++) if (rank(m) === 'A') for (let k = kw - 2; k <= ke + 2; k++) if (bridge(1, m, k)) { const a = gpos(k, m), b = gpos(k + 1, m), p = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (inside(p)) bridges.push({ p: half(k, m, k + 1, m) || p, id: 'h' + k + '_' + m }); }
    // 「선로」(3-2a): 창 안의 선로를 4m마다 [x, y, 높이, 줄 좌표 t]와, 밑이 비는 구간 gaps [t0, t1, 'span'(길이 밑으로 지난다) | 'road'(건널목·고가차도 예정: 땅 위에서 길이 건넌다) | 'over'(묶음 4. 깎은 선로 위의 다리: 선로는 밑으로 이어진다) | 'water'(철교)]. 모양은 city/district.js(roads/rail.js)
    const rails = [];
    if (RAIL_ON) for (let N = Math.floor((kw - 1) / 12); N <= Math.ceil((ke + 1) / 12); N++) {
      if (frame(0, N) !== 'RAIL') continue; const gaps = [], t0 = (ms - 2) * P, t1 = (mn + 2) * P;
      for (let n = ms - 3; n <= mn + 3; n++) { const x = crossKind(n, N); if (!x) continue; const tc = crossT(n, N); /* 묶음 4: 길이 실제로 선로를 건너는 자리. 처음엔 다리만이었고 2026-12-20(예오스)부터 건널목·굴다리 따위도 다(전에는 줄 좌표의 자리 tcOf라 꾸밈·울타리 틈·다리 판이 길과 어긋났다) */ gaps.push([tc - x.hw - (x.k === 'over' ? 0 : 1.5), tc + x.hw + (x.k === 'over' ? 0 : 1.5), x.k === 'over' ? 'over' : x.clear ? 'span' : 'road', { k: x.k, cls: x.cls, hw: x.hw, foot: !!x.foot, tc }]); } // 묶음 4: 'over'(깎음 위의 다리. 선로는 그 밑으로 이어진다) // 넷째: 건너는 자리(건널목 꾸밈, roads/rail.js)
      for (let M = Math.floor((ms - 2) / 12); M <= Math.ceil((mn + 2) / 12); M++) if (isRiv(12 * M)) gaps.push([tcOf(12 * M - 1, N) + 4.5, tcOf(12 * M + 1, N) - 4.5, 'water']);
      const pts = []; for (let t = t0; t <= t1; t += 4) { const p = warp.fwd(N * AZ, t); pts.push([p[0], p[1], railZ(N, t), t]); }
      const st = []; for (let S = Math.floor((ms - 3) / 24) - 1; S <= Math.floor((mn + 3) / 24) + 1; S++) { const s0 = station(N, S); if (s0) { const tc = tcOf(s0.i, N); st.push([tc - RAIL.plat / 2, tc + RAIL.plat / 2]); } } // 역 승강장 구간(선로 옆 필지를 비운다. 3-2a 뒤)
      if (ST_ON) { st.length = 0; for (let S = Math.floor((ms - 3) / 24) - 1; S <= Math.floor((mn + 3) / 24) + 1; S++) { const q = stInfo(N, S); if (q) st.push({ N, S, kind: q.kind, side: q.side, half: q.half, plaza: q.plaza, tc: q.tc, t0: q.t0, t1: q.t1, par: q.par, ws: q.len / (q.t1 - q.t0 || 1) }); } } // 3-2b: 승강장 구간에서 띠가 넓어지고, 정면 쪽 띠의 par 구간이 역 부지다(roads/railsplit.js)
      rails.push({ N, pts, gaps, st });
    }
    const own = p => p[0] >= cx0 && p[0] < cx1 && p[1] >= cy0 && p[1] < cy1;
    const sp = { i, j, rails, ...(lab && lab.railLots === false ? { railLots: false } : {}), bounds: [X0, X1, Y0, Y1], nodes, roads, meta, own, core: [cx0, cx1, cy0, cy1], era: W.era, hfix, bridges, konAt: W.konAt, steep: W.steep, shopStreet: W.shopStreet, land: FRAME_ON ? landRing : null, water: RIV.level };
    if (warp) {
      // 창의 둘레(줄 좌표에서는 네모)를 세계 좌표로 옮기면 다각형이다. 네 귀와 잘린 길 끝을 둘레 순서(남쪽 변을 서→동, 동쪽 변, 북쪽 변, 서쪽 변)로 늘어놓아 넘긴다.
      // 잘린 끝과 네 귀의 땅 높이는 줄 좌표에서 읽어 hfix에 넣는다(terrain.js가 세계 좌표로 다시 묻지 않게)
      const E = 1e-6, per = p => (Math.abs(p[1] - Y0) < E && p[0] < X1 - E ? p[0] - X0 : Math.abs(p[0] - X1) < E && p[1] < Y1 - E ? X1 - X0 + p[1] - Y0 : Math.abs(p[1] - Y1) < E && p[0] > X0 + E ? X1 - X0 + Y1 - Y0 + X1 - p[0] : Math.abs(p[0] - X0) < E ? 2 * (X1 - X0) + Y1 - Y0 + Y1 - p[1] : -1);
      for (const [id, g] of [['_sw', [X0, Y0]], ['_se', [X1, Y0]], ['_ne', [X1, Y1]], ['_nw', [X0, Y1]]]) { nodes[id] = toWorld(g[0], g[1]); cuts.push([id, g]); }
      for (const [id, g, h] of cuts) { const q = h || g; hfix[id] = +heightS(q[0], q[1]).toFixed(3); }
      sp.rim = cuts.filter(c => per(c[1]) >= 0).sort((a, b) => per(a[1]) - per(b[1])).map(c => c[0]);
      let x0 = 1e18, x1 = -1e18, y0 = 1e18, y1 = -1e18; for (const id of sp.rim) { const p = nodes[id]; x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
      sp.bounds = [x0, x1, y0, y1]; sp.gbounds = [X0, X1, Y0, Y1]; // bounds: 다각형의 테두리 네모(세계 좌표). gbounds: 줄 좌표의 창
    }
    return sp;
  }
  // 밖으로 나가는 자리는 세계 좌표로 옮긴다(변형이 없으면 그대로)
  const wpt = p => toWorld(p[0], p[1]), wdir = (p, d) => { const a = wpt(p), b = toWorld(p[0] + d[0], p[1] + d[1]), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  /** 급경사 구역 하나를 세계 좌표로(가운데·방향·계단길 양끝. 반지름은 줄 좌표의 값 그대로다) */
  const zoneW = z => { if (!z || !warp) return z; const c = wpt([z.x, z.y]), o = { ...z, x: c[0], y: c[1], dir: wdir([z.x, z.y], z.dir) }; if (z.mid) { o.mid = wpt(z.mid); o.ends = z.ends.map(wpt); } return o; };
  /** 반경 R(세계 좌표) 안의 희귀 장소. 줄 좌표에서 찾은 뒤 자리를 옮긴다 */
  const rareW = !warp ? rare : (x, y, R, kinds = null) => {
    const g = unwarp(x, y); let Rg = 0; for (let t = 0; t < 24; t++) { const a = (t * Math.PI) / 12, q = unwarp(x + R * Math.cos(a), y + R * Math.sin(a)); Rg = Math.max(Rg, Math.hypot(q[0] - g[0], q[1] - g[1])); }
    return rare(g[0], g[1], Rg * 1.03 + 20, kinds).map(q => { const c = wpt([q.x, q.y]), o = { ...q, x: c[0], y: c[1] }; for (const k of ['a', 'b', 'low', 'high']) if (q[k]) o[k] = wpt(q[k]); return o; }).filter(q => Math.hypot(q.x - x, q.y - y) - (q.kind === 'steep' ? q.r : 0) <= R);
  };
  // 밖에서 세계 좌표로 묻는 것들(변형이 없으면 안의 함수 그대로)
  const W = { era: world(eraAt), height: world(heightS), height0: world(height), steep: world(steepAt), steepNear: world(steepNear), shopStreet: world(shopStreet), konAt: warp ? p => konAt(unwarp(p[0], p[1])) : konAt,
    zoneAt: world((x, y) => zone(Math.floor(x / (12 * P)), Math.floor(y / (12 * P)))), siteAt: world((x, y) => null), landAt: world(landG) }; // zoneAt·siteAt: 층 1·2를 좌표로 묻는다(설계 10-3. 구역 칸은 4차로 줄 사이다). 지금은 늘 null
  /** 묶음 4. 가로줄 n의 건너는 길(선로 옆 길 갈림목에서 갈림목까지 곧은 길)이 선로 N의 가운데 선과 실제로 만나는 자리(선로의 줄 좌표 t). 줄 좌표의 자리 tcOf와 몇 m 다르다(시드 11 가운데값 2.9m, 최대 13m) */
  const crossT = (n, N) => { const a = posDry(12 * N - 1, n), b = posDry(12 * N + 1, n), dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, f = t => { const c = warp.fwd(N * AZ, t); return ((c[1] - a[1]) * dx - (c[0] - a[0]) * dy) / L; }; let t = tcOf(n, N); for (let q = 0; q < 4; q++) { const e = f(t), d = f(t + 1) - e; t -= e / (Math.abs(d) > 0.2 ? d : 1); } return t; };
  /** 역의 종류: 'g' 땅 위 · 'b' 둑 · 'v' 고가 · 'c' 깎음 */
  const stKind = z => (z >= RAIL.via ? 'v' : z > 4 ? 'b' : z <= -RAIL.gnd ? 'c' : 'g');
  /** 3-2b. 역 (선로 N, 토막 S)의 뼈대. 없으면 null. { N, S, i, z, kind, side(정면: +1 동, -1 서), half(역 부지가 역 앞 길의 북 +1 · 남 -1), plaza, tc(역 앞 길이 선로와 만나는 자리), t0·t1(승강장 구간. 줄 좌표), len(승강장 길이 m. 세계 거리),
   *  par([t 시작, t 끝]: 역 부지. 양쪽 반이 다 강·강가 띠면 null), fly(4줄 떨어진 4차로가 고가차도 예정인가), platZ(승강장 높이 m), c(가운데 세계 좌표), u(선로 방향), e(정면 쪽 방향), gate(개찰구 자리), stairs(승강장마다 계단 자리. 땅 위 역은 없다) } */
  const simemo = new Map();
  /** 선로 N의 줄 좌표 tc에서 선로를 따라 세계 거리 d(부호 있음)만큼 간 자리의 줄 좌표. lim(줄 좌표)을 넘지 않는다. 줄 좌표는 흔들기·좁아지는 구간 때문에 세계에서 0.4~1.5배로 늘고 줄어서, 역의 길이는 세계 거리로 잰다 */
  const arcT = (N, tc, d, lim) => { const sg = d < 0 ? -1 : 1, D = Math.abs(d); let t = tc, l = 0, p = warp.fwd(N * AZ, tc); for (let q = 0; q < 400; q++) { let tn = t + sg * 2, end = false; if (lim !== undefined && sg * (tn - lim) >= 0) { tn = lim; end = true; } const c = warp.fwd(N * AZ, tn), dl = Math.hypot(c[0] - p[0], c[1] - p[1]); if (l + dl >= D) return t + (tn - t) * ((D - l) / (dl || 1)); if (end) return lim; l += dl; t = tn; p = c; } return t; };
  const stInfo = (N, S) => mm(simemo, N + ':' + S, () => {
    const s = station(N, S); if (!s || !ST_ON) return null;
    const kind = stKind(s.z), tc = crossKind(s.i, N) ? crossT(s.i, N) : tcOf(s.i, N), r = mod(s.i, 12), n4 = r === 4 ? s.i - 4 : r === 8 ? s.i + 4 : null, x4 = n4 === null ? null : crossKind(n4, N), fly = !!(x4 && x4.k === 'fly');
    // 역 앞 길의 h쪽 띠에 부지를 둘 수 없는가: 건너는 길 없이 강 줄까지 이어지는 통로 블록은 통째로 물이고(roads/roadnet.js의 땅 종류), 강가의 빈 띠(strip)에도 필지를 두지 않는다
    const wet = h => { for (let d = 1; d <= 8; d++) { const n = s.i + h * d; if (mod(n, 12) === 0) { if (isRiv(n)) return true; break; } if (crossKind(n, N)) break; } return [0.5, 1.2].some(d => { const l = landG(N * AZ + s.side * 25, (s.i + h * d) * P); return l === 'water' || l === 'strip'; }); };
    const h0 = fly ? (r === 4 ? 1 : -1) : hash(N, S, 256) < 0.5 ? 1 : -1, none = wet(h0) && wet(-h0), half = wet(h0) && !none ? -h0 : h0, plaza = hash(N, S, 255) < RAIL.plazaP;
    // 승강장 구간: 역 앞 길에서 선로를 따라 양쪽 RAIL.plat / 2(세계 거리). 높이를 본 범위(역 앞 길 ±2줄) 밖으로는 나가지 않고, 땅 위 역은 ±2줄에 건널목이 있으면 그 앞에서 끝난다(좁아지는 구간에서는 승강장이 짧아진다: len)
    const lim = h => (s.i + 2 * h) * P - h * (kind === 'g' && crossKind(s.i + 2 * h, N) ? 6 : 0), t0 = arcT(N, tc, -RAIL.plat / 2, lim(-1)), t1 = arcT(N, tc, RAIL.plat / 2, lim(1));
    const arc = (a, b) => { let l = 0, p = warp.fwd(N * AZ, a); for (let t = a; t < b; ) { t = Math.min(b, t + 2); const c2 = warp.fwd(N * AZ, t); l += Math.hypot(c2[0] - p[0], c2[1] - p[1]); p = c2; } return l; }, len = +arc(t0, t1).toFixed(1);
    const par = none ? null : plaza ? (half > 0 ? [tc, t1] : [t0, tc]) : half > 0 ? [tc, arcT(N, tc, HW.B + RAIL.bld)] : [arcT(N, tc, -HW.B - RAIL.bld), tc]; // none: 양쪽 다 강·강가 띠라 부지가 없는 역
    const c = warp.fwd(N * AZ, tc), c2 = warp.fwd(N * AZ, tc + 2), ul = Math.hypot(c2[0] - c[0], c2[1] - c[1]) || 1, u = [(c2[0] - c[0]) / ul, (c2[1] - c[1]) / ul], e = [u[1] * s.side, -u[0] * s.side];
    const at = (a, b) => [+(c[0] + u[0] * a + e[0] * b).toFixed(2), +(c[1] + u[1] * a + e[1] * b).toFixed(2)], along = half * (HW.B + 8);
    return { N, S, i: s.i, z: s.z, kind, side: s.side, half, plaza, fly, tc, t0, t1, len, par, platZ: +(s.z + RAIL.platH).toFixed(2), c, u, e, gate: at(along, kind === 'g' ? 12.5 : 0), stairs: kind === 'g' ? [] : [at(along + half * 6, 5.5), at(along + half * 6, -5.5)] };
  });
  return { seed, pos, arms, isNode, vlink, hlink, vcls, hcls, rank, grain: gAt, era: W.era, height: W.height, height0: W.height0, steep: W.steep, steepNear: W.steepNear, steepZone: (I, J) => zoneW(steepZone(I, J)), fixedZones: () => fixedZones().map(zoneW), STEEP, shopStreet: W.shopStreet, rare: rareW, RARE, district, idx, mate, pair, nodeH, stairs, bridge, konSite, konAt: W.konAt, get guard() { return guard; },
    // 2단계 준비: 줄 좌표와 세계 좌표 사이, 층 0~2, 길 조각의 속성
    warped: !!warp, railLots: RAIL_ON && !(lab && lab.railLots === false), gpos, unwarp, toWorld, lineAt, span, frame, frame0, lane2, lanes2: (fam, n, i) => (mod(i, 12) === 0 && (fam === 1 ? railCorr(i) !== null && crossKind(n, i / 12) : corrOf(i) !== null && spanKind(n, i / 12)) ? wideAt(fam, n, i - 1) : wideAt(fam, n, i)), /* 선로·강을 건너는 조각(12N-1 → 12N+1)은 길 그물에서 한 길이고 첫 조각(12N-1)의 등급을 받는다(630줄). 차도 같게: 12N → 12N+1 조각도 12N-1의 것을 본다(2단계 3-2a. 안 그러면 좁아지는 구간이 선로·강 줄에서 끝날 때 차가 뒤 반을 다른 등급 차선으로 달렸다. 강 다리는 3-1부터, 예오스가 고치라고 함) */ nocar: (fam, n, i) => stairs(fam, n, i) || footAt(fam, n, i) || (fam === 1 && railFoot(n, i)), rail: { is: N => frame(0, N) === 'RAIL', center: (N, y) => warp.fwd(N * AZ, y), z: railZ, z0: railZ0, mode: railMode, mode0: railMode0, plan: flyPlan, cutOn: CUT_ON, station, stationNear, stRaw, rivDir, stInfo, stKind, stOn: ST_ON, cross: crossKind, cross0, tc: tcOf, crossT, side: railSide, corr: railCorr, K: RAIL }, isRail, river: { is: N => frame(1, N) === 'RIV', center: (N, x) => warp.fwd(x, N * AZ), strip, stripW, span: spanKind, side: rivSide, K: RIV }, landAt: W.landAt, cellLand, fwd: warp ? (x, y) => warp.fwd(x, y) : (x, y) => [x, y], zone, sites, zoneAt: W.zoneAt, siteAt: W.siteAt, tag, jit, room, tight, drop, track };
}

/** 처음 서는 자리: 2차로(세로줄 4)의 서쪽 보도(가운데선에서 6.3m = 차도 반폭 4.5m + 연석에서 1.8m), 북쪽을 보고 */
export function cityStart(city) { const a = city.pos(4, 1), b = city.pos(4, 2), l = Math.hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; return { x: (a[0] + b[0]) / 2 - d[1] * 6.3, y: (a[1] + b[1]) / 2 + d[0] * 6.3, yaw: Math.atan2(-d[0], d[1]), pitch: 0 }; }
/** 「시작 자리」(2026-12-16, 예오스: 시작하는 곳과 자동 이동 길이 늘 똑같다) 같은 도시 안에서 번호 n마다 다른 시작 자리. 0이면 예전 자리(cityStart).
 *  가운데에서 사방 START_R 구역(한 구역 528m) 안의 길 조각을 하나 뽑아 그 왼쪽 보도에 길을 따라 선다. 4차로 25% · 2차로 55% · 6m 골목 20%.
 *  다리, 강변 길, 선로 옆 길·건널목, 급경사 구역, 좁아지는 구간은 피한다. 범위와 비율은 Claude가 정했다 */
export const START_R = 6;
export function cityStartAt(city, n) {
  if (!n) return cityStart(city);
  let a = (n * 2654435761) | 0; const rnd = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const int = (lo, hi) => lo + Math.floor(rnd() * (hi - lo));
  for (let q = 0; q < 200; q++) {
    const fam = rnd() < 0.5 ? 0 : 1, r = rnd(), N = 12 * int(-START_R, START_R), want = r < 0.25 ? 'A' : r < 0.8 ? 'B' : 'C', line = N + (want === 'A' ? 0 : want === 'B' ? (rnd() < 0.5 ? 4 : 8) : 2 * int(1, 6)), i = 12 * int(-START_R, START_R) + int(1, 11);
    const on = j => (fam ? city.hlink(j, line) : city.vlink(line, j)), cls = fam ? city.hcls(i, line) : city.vcls(line, i); if (cls !== want || !on(i - 1) || !on(i) || !on(i + 1) || [-1, 0, 1].some(k => city.tag(fam, line, i + k))) continue;
    const A = fam ? city.pos(i, line) : city.pos(line, i), B = fam ? city.pos(i + 1, line) : city.pos(line, i + 1), s = rnd() < 0.5 ? 1 : -1, l = Math.hypot(B[0] - A[0], B[1] - A[1]); if (l < 24 || city.steep((A[0] + B[0]) / 2, (A[1] + B[1]) / 2) > 0) continue;
    const d = [(s * (B[0] - A[0])) / l, (s * (B[1] - A[1])) / l], o = want === 'A' ? 10.3 : want === 'B' ? 6.3 : 2.2; // 가운데선에서 왼쪽 보도까지
    return { x: (A[0] + B[0]) / 2 - d[1] * o, y: (A[1] + B[1]) / 2 + d[0] * o, yaw: Math.atan2(-d[0], d[1]), pitch: 0, road: want };
  }
  return cityStart(city);
}
