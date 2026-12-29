// 노선버스의 치수·회사·글(2026-12-28, claude.ai의 Claude). 근거: 조사/2026-12-28_버스.md
// 그리기(bus.js)·움직임(worldtraffic.js)·차 종류표(cars.js)가 같이 읽는다. three를 쓰지 않는다(화면 없는 시험도 읽는다).
// [자료] 1990년대의 큰 노선버스 한 차종: 길이 10.48m, 폭 2.49m, 축거 5.0m, 높이 3.12m(중고차의 제원). 타이어 11R22.5(지름 1.05m), 한 단 낮춘 바닥 80~90cm(두 단으로 오른다).
//        앞·뒤로 내민 길이와 창·문의 자리는 수치를 못 찾아 Claude가 정했다(앞문은 앞바퀴 앞, 가운데문은 뒷바퀴 바로 앞).
export const BUS = { half: 5.24, w: 1.245, fa: 2.9, ra: -2.1, R: 0.525, floor: 0.85, front: [3.66, 4.66], mid: [-1.36, -0.16], stop: 4.95 }; // front·mid: 문의 처음과 끝(앞쪽이 +), stop: 정류장 기둥이 차 가운데에서 이만큼 앞에 온다(앞문 앞 모서리)
/** 전조등·깜빡이·뒷등 자리(cars.js KINDS.lamp와 같은 꼴) */
export const BUS_LAMP = { tx: -5.25, ty: 1.12, tz: 0.95, bf: [5.13, 0.8, 1.06], br: [-5.25, 1.4, 0.95], hx: 5.2, hy: 0.8, hz: 0.82 };
// [이름, 몸, 아래, 가는 줄]. 정류장 판에 「市バス」라고 적혀 있어서(roads/goodsigns.js) 버스도 시에서 하는 것 하나다. 색은 판의 초록에 맞춰 Claude가 지었다(실제 회사의 색·문양은 안 쓴다). 회사를 늘리면 4km 칸마다 하나씩 맡는다
export const LINES = [['市バス', '#e9e3d1', '#1d6a5a', '#d8a23e']];
const H = (a, b, c) => { let h = (Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483647 - 1640531)) >>> 0; h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0; h = Math.imul(h ^ (h >>> 13), 3266489917) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export const lineAt = (x, y, seed) => Math.floor(H(Math.floor(x / 4000), Math.floor(y / 4000), seed + 77) * LINES.length) % LINES.length;
/** 행선판의 글: 가는 쪽 앞의 역이 끝, 지나온 쪽의 역이 처음. 계통 번호는 두 역으로 정해져서 같은 길의 오가는 버스가 같은 번호를 단다(실제처럼 역 이름의 첫 글자 + 두 자리 수) */
export function routeOf(stn, x, y, dx, dy) {
  let a = null, b = null; for (const s of stn) { const px = s.x - x, py = s.y - y, d = Math.hypot(px, py); if (d < 350 || d > 5200) continue; const c = (px * dx + py * dy) / d, w = d * (1.9 - c); if (c > 0.25 && (!a || w < a.w)) a = { w, s }; const v = d * (1.9 + c); if (c < -0.25 && (!b || v < b.w)) b = { w: v, s }; }
  const to = (a || b)?.s, from = b && b.s !== to ? b.s : null; if (!to) return { code: '', to: '循環', via: '' };
  const K = [to, from].filter(Boolean).sort((p, q) => p.x - q.x || p.y - q.y), n = 1 + Math.floor(H(Math.round(K[0].x), Math.round(K[0].y), Math.round(K[K.length - 1].x + K[K.length - 1].y)) * 38); return { code: K[0].ja.replace(/^[東西南北新上本]/, '')[0] + String(n).padStart(2, '0'), to: to.ja + '駅前', from: from ? from.ja + '駅前' : '', via: '' }; }
