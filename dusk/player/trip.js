// 「매번 새 도시」(2026-12-16, 예오스: 시드가 매번 같으면 랜덤한 도시가 아니다) 열 때마다 도시 시드를 새로 뽑는다.
// - 시드 하나가 도시, 시작 자리(citygen.js cityStartAt), 자동 이동의 갈림길, 차·행인, 비 오고 그치는 때를 다 정한다. ?seed=번호면 똑같이 다시 열린다.
// - 확인용 주소(?pos ?lutsheet ?start)는 예전처럼 시드 11이다. ?start=번호는 시작 자리만 따로 고른다(0은 예전 자리).
// - 다른 도시에서 찍은 사진의 「이 자리로」와 화질 바꾸기는 페이지를 다시 불러온다. 갈 곳을 sessionStorage에 한 번 적어 두고, 다시 열릴 때 읽고 지운다(주소는 안 바꾼다. 새로고침하면 다시 새 도시다).
const KEY = 'dusk.go';
/** 「이 자리 보내기」(2026-12-29): 이 도시, 이 자리, 보는 쪽, 시각, 비를 그대로 여는 주소. 지인이 이상한 데를 보면 이것을 보낸다. #시드_동_북_발높이_yaw_pitch_시각_비 */
export const spotLink = g => `${location.origin}${location.pathname}#${[g.seed, g.x.toFixed(1), g.y.toFixed(1), g.z.toFixed(1), g.yaw.toFixed(2), g.pitch.toFixed(2), g.clock.toFixed(2), g.rain.toFixed(2)].join('_')}`;
const linked = () => { const a = (globalThis.location?.hash || '').slice(1).split('_'), v = a.map(Number); return a.length === 8 && a.every(s => s !== '') && v.every(Number.isFinite) ? { seed: v[0], x: v[1], y: v[2], z: v[3], yaw: v[4], pitch: v[5], clock: v[6], rain: Math.max(0, Math.min(1, v[7])) } : null; };
/** 이번에 열 도시: { seed, trip(시작 자리 번호), go(갈 곳. 없으면 null) } */
export function openTrip(q) {
  let go = null; try { go = JSON.parse(sessionStorage.getItem(KEY)); sessionStorage.removeItem(KEY); } catch (e) { /* 저장소를 못 쓰면 새 도시 */ }
  if (go && Number.isFinite(go.seed) && Number.isFinite(go.x) && Number.isFinite(go.y)) return { seed: go.seed, trip: go.trip ?? go.seed, go };
  const H = linked(); if (H) return { seed: H.seed, trip: H.seed, go: H };
  const L = globalThis.__lift; if (L && Number.isFinite(L.seed)) return { seed: L.seed, trip: L.home || 0, go: null }; // 방(entrance3.html)에서 온 사람: 창밖으로 보던 그 집(ui/start.js)
  const fixed = q.has('pos') || q.has('lutsheet'), seed = +q.get('seed') || (fixed || q.has('start') ? 11 : 1 + Math.floor(Math.random() * 999999));
  return { seed, trip: q.has('start') ? Math.abs(+q.get('start') | 0) : fixed ? 0 : seed, go: null };
}
/** 페이지를 다시 불러와 go = { seed, trip?, x, y, yaw, pitch, clock, rain, photo?(사진의 조건) }로 연다. go가 없으면 저장 없이 다시 부르기만 한다 */
export function reopen(go) { try { sessionStorage.setItem(KEY, JSON.stringify(go)); } catch (e) { /* 못 적으면 새 도시로 열린다 */ } location.reload(); }
