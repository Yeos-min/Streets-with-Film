// 한 주의 날씨(2026-12-29, 예오스: 텔레비전이 날씨를 알려 주고, 원하는 날씨를 고르는 장치가 된다. 한 주의 일기예보에서 떠올렸다). 방의 텔레비전(entrance3/forecast.js)과 거리의 날씨(weather.js)가 같이 쓴다. 다른 파일을 가져오지 않는다.
// 날씨는 지어내지 않고 2000년 도쿄의 장마(6월 9일~7월 16일)를 그대로 쓴다. 자료: 일본 기상청 「過去の気象データ」 東京 日ごとの値 2000年6月·7月(www.data.jma.go.jp/stats/etrn, 2026-12-29에 읽음. 날마다의 비를 더하면 그 달의 합계 232.0mm·373.5mm와 같다).
// 한 칸: [낮의 날씨, 비 mm, 최고, 최저]. 낮의 날씨는 天気概況(昼)을 옮긴 것: 1 비, 2 흐림(薄曇도), 3 갬. 1>2는 「雨のち曇」, 1/2는 「雨時々(一時)曇」.
// 비 올 확률은 기록에 없어서 날씨에 맞춰 붙였고, 하루 안에서 날씨가 바뀌는 때도 Claude가 정했다. 거리의 하루는 나간 때부터 24분이다(우리 시계는 1분이 1시간).
const R = '1/2 7.5 27 19|2/1 3 22 18|1>2 21 19 17|1/2 13 20 17|1 45 20 16|1>2 27.5 21 18|3/2 0 26 18|3 0 31 20|2>1 8 26 18|2/1 .5 29 18|3 0 30 22|3/2 0 30 21|2 0 28 22|3>2 0 30 24|1/2 9 24 20|1 38 22 19|1>2 5 22 17|2 1.5 24 17|2>1 0 27 20|1 38 26 23|2/1 0 28 23|2 .5 30 24|3 0 34 25|3>1 7.5 33 24|3>1 30 33 23|2>1 112 32 20|2>3 0 28 21|2>3 0 29 21|2>1 70 25 21|1>3 115 32 21|3 4 31 23|2>3 0 31 23|3 0 32 24|2>3 0 29 24|2/3 0 33 26|2/3 0 32 26|2>1 0 32 25|3/2 0 33 26';
const CHANCE = { 1: 90, '1/2': 80, '1>2': 70, '1>3': 60, '2>1': 60, '2/1': 60, '3>1': 40, 2: 30, '2/3': 20, '2>3': 20, '3>2': 20, '3/2': 10, 3: 10 }, DAY = 1440;
export const DAYS = R.split('|').map((s, i) => { const [k, mm, hi, lo] = s.split(' '), t = new Date(Date.UTC(2000, 5, 9 + i)); return { i, k, a: +k[0], how: k[1] || '', b: +k[2] || 0, mm: +mm, hi: +hi, lo: +lo, p: CHANCE[k], m: t.getUTCMonth() + 1, d: t.getUTCDate(), w: t.getUTCDay() }; });
const N = DAYS.length; export const wrap = i => ((i % N) + N) % N;
const wet = d => d.a === 1 || d.b === 1;
/** 방에서 볼 수 있는 「오늘」: 방의 창밖은 늘 비 오는 저녁이라 비 오는 날이고, 앞으로 이레 안에 갠 날과 흐린 날이 다 있다 */
export const START = DAYS.filter(d => wet(d) && d.k !== '3>1' && d.k !== '1>3' && d.i + 6 < N && [3, 2].every(k => DAYS.slice(d.i + 1, d.i + 7).some(e => e.a === k && !wet(e)))).map(d => d.i);
/** i일 다음에 오는(그날도 되는) 첫 「오늘」. i가 없으면 아무 날 */
export const today = i => (Number.isFinite(i) ? START.find(s => s >= i) ?? START[0] : START[Math.floor(Math.random() * START.length)]);
/** 그날 거리의 차례: [[1 비·2 흐림·3 갬, 초, 비 mm/h, 날], …] 합이 24분. now: 방에서 안 고르고 나간 오늘은 비로 시작한다 */
export function spells(i, rng, now = false) {
  const D = DAYS[wrap(i)], r = (a, b) => a + rng() * (b - a), S = []; let t = 0; const put = (k, s) => { s = Math.min(s, DAY - t); if (s > 0) { S.push([k, s, 0, D.i]); t += s; } }, fill = (k, to) => { while (t < to - 1) { put(k, k === 1 ? Math.min(to - t, r(300, 480)) : to - t); if (k === 1 && to - t > 150) put(2, r(60, 150)); } };
  if (now && D.a !== 1) put(1, r(240, 420));
  if (!D.b) fill(D.a, DAY); else if (D.how === '>') { fill(D.a, t + r(600, 800)); fill(D.b, DAY); } else while (t < DAY - 1) { put(D.a, r(300, 480)); put(D.b, r(150, 260)); }
  const h = S.reduce((s, x) => s + (x[0] === 1 ? x[1] / 60 : 0), 0) || 1; for (const x of S) if (x[0] === 1) x[2] = Math.max(1.2, Math.min(14, D.mm / h)) * r(0.75, 1.4); if (now) S[0][2] = Math.max(2, S[0][2]); return S;
}
