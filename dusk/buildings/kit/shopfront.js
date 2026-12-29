// 1층 가게 앞과 위층 간판. 거리 사진 24장(레퍼런스/가게_빌딩/거리사진판_2002-2010.jpg)에서 본 모양. 몫은 전부 [C](사진이 번화가로 치우쳐 몫의 근거가 못 된다)
import { SASHC } from './table.js'; import { shopHr, NIGHT } from '../../life.js';
/** look: 가게 앞 생김새 → 업종. n: 동네·역 앞에서 뽑히는 무게 */
export const LOOKS = {
  open: { n: [26, 8], t: ['青果', '鮮魚', '精肉', '乾物', '生花', 'くだもの', '衣料', '雑貨', 'おかず', '米'] }, // 문 없이 열고 길에 물건을 내놓는다
  eat: { n: [20, 32], t: ['そば', '寿司', '居酒屋', '中華', '焼肉', 'うなぎ', 'とんかつ', '串焼', 'ラーメン', '小料理'] }, // 어두운 벽, 포렴, 등
  cafe: { n: [6, 8], t: ['喫茶', '珈琲', '純喫茶', '洋食'] },
  bright: { n: [9, 20], t: ['くすり', 'コンビニ', 'ドラッグ', '百円', '携帯'] }, // 희고 환한 체인점
  paper: { n: [9, 10], t: ['不動産', '旅行', '金券', '賃貸'] }, // 유리에 종이를 붙인다
  barber: { n: [9, 3], t: ['理容', '美容室', 'パーマ', 'クリーニング'] },
  glass: { n: [21, 19], t: ['書店', '電器', '文具', '靴', '時計', '眼鏡', 'かばん', '洋品', '写真', '酒'] },
};
/** 2026-12-28: 실제 체인과 겹치던 넷을 바꿨다(三洋堂 책방, 八百幸 청과, 大吉 꼬치구이, くすりのコスモ) */
/** 가게 이름: 업종에 맞게(2026-12-24. 전에는 꽃집이 「夢の線」, 고깃집이 「月と珀」였다). 다 지어낸 흔한 꼴이고, 글꼴 묶음에 있는 글자만 쓴다 */
const SN = { 青果: ['八百福', '八百清', '丸福'], くだもの: ['八百松', '丸福', '桃園'], 鮮魚: ['魚幸', '魚清', '魚松'], 精肉: ['肉の丸福', '肉の松月', '丸八'], 生花: ['花つむぎ', '花みつ', '花水木'], 衣料: ['みどり', '若葉', '丸清'], 雑貨: ['こまどり', '青空', 'ひまわり'], 乾物: ['山川', '丸清'], おかず: ['おふくろ', '若松'], 米: ['丸米', '山川米店'], 菓子: ['松月堂', '花月堂', '若松'], 茶: ['山川園', '若葉園'], 豆腐: ['丸福', '松風'], パン: ['ひまわり', 'みどり'],
  そば: ['松月庵', '長寿庵'], うなぎ: ['松風', '花車', '若松'], とんかつ: ['三幸', '若竹'], 焼肉: ['福吉', '幸楽', '福来'], 居酒屋: ['福吉', '鳥福', '若竹', '花車', '福来'], 串焼: ['福吉', '鳥福', '若竹'], 小料理: ['花車', '松風', '若竹'], // 2026-12-26: 고깃집이 「長寿庵」(메밀집 이름), 책방이 「光電社」였다
  書店: ['光文堂', '文林堂', '松風堂'], 文具: ['文林堂', '小林', '田中'], 電器: ['光電社', '中村', 'みなと'], 時計: ['時光堂', '青木'], 眼鏡: ['時光堂', '田中'], 靴: ['青木', '小林', 'みなと'], かばん: ['青木', '田中', 'みなと'], 洋品: ['青木', '小林', 'みなと'], 写真: ['田中', '中村', 'みなと'], 酒: ['小林', '田中', '中村'],
  eat: ['松月庵', '長寿庵', '若松', '鳥福', '若竹', '福吉', '福来', '三幸', '松風', '花車'], 中華: ['来来軒', '幸楽', '金華', '桃園', '福寿'], ラーメン: ['来来軒', '幸楽', '三幸'], 寿司: ['松寿司', '三幸', '若松'], cafe: ['琥珀', 'モナミ', 'ルナ', 'シャルム', '銀の月', '灯台', 'エリーゼ'], bright: ['青葉堂', '三和', '東和', 'アポロ', 'ひかり', 'さくら'],
  paper: ['三和', '大和', '東和', '青空', 'ホーム', '港'], barber: ['ふじみ', '銀星', 'マリ', 'スター', '山本', 'はるか'], glass: ['松風堂', '光文堂', '文林堂', '時光堂', '光電社', '青木', '小林', '田中', '中村', 'みなと'] };
/** 간판의 작은 글(2026-12-27: 옷가게 간판에 「배달합니다」가 섰다): 배달은 무겁거나 자주 쓰는 것을 파는 집, 예약은 자리나 시간을 잡는 집만. 어느 업종에 붙이나는 Claude가 정했다 */
const DELIV = new Set(['酒', '米', '電器', '青果', 'くだもの', 'クリーニング', '書店']), RESV = new Set(['理容', '美容室', 'パーマ', '寿司', 'うなぎ', '小料理', '居酒屋', '焼肉', '串焼', '洋食', '旅行', '写真']);
/** 시장 거리(city/world/shopstreets.js mk)에만 나오는 업종(2026-12-29) */
const MKT_ONLY = ['菓子', '茶', '豆腐', 'パン'];
export const WORDS = [...Object.values(LOOKS).flatMap(o => o.t), ...MKT_ONLY]; // 그림판의 word 칸 차례. 뒤에만 더한다
/** 시장 거리의 가게: 생김새의 몫과, 내놓고 파는 가게(open)의 업종. 업종의 비는 오타구 1999년 상업통계(조사/2026-12-21_1층쓰임_시설자리.md): 채소·과일 3.9, 생선 2.3, 정육 2.7, 쌀 3.0, 과자·빵 6.7, 그 밖의 식료품(두부·반찬·차) 14.3, 옷 9, 그릇·철물 2.2%.
 *  시장이라 먹을거리를 늘리고 옷을 줄였다. 생김새의 몫은 Claude가 정했다 */
const MKL = [['open', 0.66], ['eat', 0.12], ['glass', 0.08], ['barber', 0.04], ['bright', 0.04], ['cafe', 0.04], ['paper', 0.02]], MKO = [['青果', 4.2], ['くだもの', 1.2], ['鮮魚', 3], ['精肉', 2.8], ['おかず', 3.4], ['乾物', 1.6], ['米', 1.3], ['菓子', 2.6], ['パン', 1.4], ['茶', 1.1], ['豆腐', 1.2], ['生花', 1.5], ['衣料', 3], ['雑貨', 2.2]];
const pickL = (r, L) => { let v = r() * L.reduce((a, q) => a + q[1], 0); for (const q of L) if ((v -= q[1]) <= 0) return q[0]; return L[0][0]; };
/** 간판의 온 이름. 업종 말이 앞에 오는 집(居酒屋大吉·ラーメン幸楽)과 뒤에 오는 집(青木靴店·大和旅行·中村電器)이 다르다. 2026-12-27: 다 앞에 붙여서 「旅行港」「靴青木」「書店光文堂」이 나왔다 */
const post = z => n => n + z, pre = z => n => z + n, bare = n => n;
const FULL = { 青果: n => (n.startsWith('八百') ? n : n + '青果'), くだもの: n => (n.startsWith('八百') ? n : n + 'フルーツ'), 鮮魚: bare, 精肉: n => (n.startsWith('肉の') ? n : n + '精肉店'), 生花: bare, 衣料: post('衣料店'), 乾物: post('乾物店'), おかず: pre('おかずの'), 米: n => (n.endsWith('米店') ? n : 'お米の' + n), 菓子: n => '御菓子司 ' + n, 茶: n => 'お茶の' + n, 豆腐: post('豆腐店'), パン: post('ベーカリー'),
  そば: n => (n.endsWith('庵') ? 'そば処' : 'そば') + n, 寿司: n => (n.endsWith('寿司') ? n : n + '寿司'), 中華: pre('中華料理'), 珈琲: post('珈琲店'), くすり: pre('くすりの'), コンビニ: post('ストア'), 百円: pre('百円ショップ'), 携帯: pre('携帯電話の'), 不動産: post('不動産'), 旅行: n => (n === 'ホーム' ? '青空' : n) + '旅行', 金券: pre('金券の'), 賃貸: n => (n === 'ホーム' ? '賃貸' : '賃貸の') + n, クリーニング: post('クリーニング'),
  書店: post('書店'), 電器: n => (n.endsWith('社') ? n : n + '電器'), 文具: post('文具店'), 靴: post('靴店'), 時計: post('時計店'), 眼鏡: post('眼鏡店'), かばん: post('かばん店'), 洋品: post('洋品店'), 写真: post('写真館'), 酒: post('酒店') };
const fullName = (tr, nm) => (FULL[tr] ? FULL[tr](nm) : tr + nm);
const FC = { open: [['#f3efe2', '#1f6a3c'], ['#2f7d4f', '#fff'], ['#f0c23b', '#a3231c'], ['#f3efe2', '#b3261e'], ['#2d62a3', '#fff']], eat: [['#2b221c', '#e9d9b0'], ['#8f1f1b', '#fff4d8'], ['#f0e6cf', '#2b221c'], ['#5a3a24', '#f3e3bd'], ['#c8372d', '#ffe08a'], ['#22324f', '#fff']], cafe: [['#4b3424', '#ecd9b2'], ['#ece2cb', '#5a3a24'], ['#5b2a2a', '#f1e3c6']], bright: [['#1f5fae', '#fff'], ['#d8372d', '#fff'], ['#f6f6f2', '#d8372d'], ['#f6f6f2', '#1c7a46'], ['#e8742c', '#fff'], ['#f3d23c', '#c0281f']], paper: [['#1f5fae', '#fff'], ['#f3d23c', '#1d3f8f'], ['#f6f6f2', '#1c7a46'], ['#d8372d', '#fff']], barber: [['#f3f1ea', '#1d3f8f'], ['#e9c3cc', '#7a2a45'], ['#dbe6e4', '#24504d'], ['#f3f1ea', '#333']], glass: [['#f3f1ea', '#222'], ['#1f5fae', '#fff'], ['#33495c', '#fff'], ['#f3f1ea', '#b3261e'], ['#7a2a45', '#fff'], ['#2f7d4f', '#fff']] };
export const LIT = [['#f6f5ef', '#c8281f'], ['#f6f5ef', '#1d3f8f'], ['#f6f5ef', '#1a1a1a'], ['#d8301f', '#fff'], ['#f4cf2e', '#b01c14'], ['#f4cf2e', '#1a1a1a'], ['#1f5fae', '#fff'], ['#167a4a', '#fff'], ['#1d1b1a', '#f4cf2e'], ['#e8742c', '#fff'], ['#c23b78', '#fff'], ['#f6f5ef', '#167a4a']];
export const UPTRADE = ['居酒屋', '焼肉', 'カラオケ', '麻雀', '歯科', '英会話', 'ビリヤード', '個室ビデオ', 'まんが喫茶', '占い', 'スナック', 'パブ', '整体', '学習塾', '司法書士', 'サウナ', '旅行', '人材', 'ローン', '囲碁', '美容室', '質'];
/** 고가 밑 가게(street 'sta'. roads/underrail.js): 도쿄 고가역 스무 곳의 고가 밑에 든 가게 159곳(OSM, 조사/2026-12-27_역_다시.md)에서 먹고 마시는 집이 55%, 빵·편의점·약국·슈퍼 15%, 나머지가 옷·신·표·세탁·사진. 업종 안의 몫은 Claude가 나눴다. 가게 안 그림이 없는 생선·고기·쌀은 뺀다 */
const STA = [['eat', 'そば', 4], ['eat', '居酒屋', 4], ['eat', 'ラーメン', 3], ['eat', '中華', 2], ['eat', '串焼', 2], ['eat', 'とんかつ', 1.5], ['eat', '寿司', 1.5], ['cafe', '喫茶', 2], ['cafe', '珈琲', 1.5], ['bright', 'くすり', 2.2], ['bright', 'ドラッグ', 1], ['bright', 'コンビニ', 1.5], ['open', 'くだもの', 1], ['open', '雑貨', 0.7], ['open', '衣料', 0.8], ['paper', '金券', 1], ['paper', '不動産', 0.7], ['barber', 'クリーニング', 1.1], ['barber', '理容', 0.5], ['glass', '書店', 1.6], ['glass', '写真', 1], ['glass', '靴', 0.8], ['glass', '時計', 0.7], ['glass', '眼鏡', 0.5]], STAW = STA.reduce((a, q) => a + q[2], 0);
const NOKON = ['百円', 'くすり', '携帯', 'ドラッグ'];
const pickSta = r => { let v = r() * STAW; for (const q of STA) if ((v -= q[2]) <= 0) return q; return STA[0]; };
/** 가게 안 그림이 아직 없는 업종(2026-12-27): 안이 다 과일가게로 보여서 「花つむぎ」(꽃집)에 귤이 쌓여 있었다. 그림이 올 때까지 안 뽑고, 그만큼 그 생김새의 몫도 준다. 그림을 넣으면(build.js PHOTO) 여기서 지운다 */
const NOIMG = new Set(['生花', '鮮魚', '精肉', '乾物', 'おかず', '米']), TR = Object.fromEntries(Object.entries(LOOKS).map(([k, o]) => [k, o.t.filter(t => !NOIMG.has(t))])), WT = Object.fromEntries(Object.entries(LOOKS).map(([k, o]) => [k, o.n.map(n => (n * TR[k].length) / o.t.length)]));
const pickN = (r, i) => { const E = Object.entries(WT); let v = r() * E.reduce((a, [, n]) => a + n[i], 0); for (const [k, n] of E) if ((v -= n[i]) <= 0) return k; return 'glass'; };

/** 가게 한 칸. 건물 지은 해(yr)와 가게를 고친 해(fy)를 따로 뽑는다. busy 0 동네 1 큰길 2 역 앞 */
export function shopUnit(put, r, { a, b, top, yr, busy, name, i, walk = true, street, mk = 0, reach = 0, kon = false, seen = null }) {
  const uniq = f => { let v = f(); if (seen) { for (let k = 0; k < 4 && seen.has(v); k++) v = f(); seen.add(v); } return v; }; // 한 건물에 같은 업종·같은 이름이 나란히 서지 않게(seen: 그 건물에서 이미 쓴 말)
  const w = b - a, fy = Math.max(yr, Math.round(2001 - Math.min(34, -Math.log(1 - r()) * (busy > 1 ? 6 : 11)))), old = 2001 - fy, SQ = street === 'sta' ? pickSta(r) : null, KN = !!(SQ && kon && r.p(0.7)), look = KN ? 'bright' : SQ ? SQ[0] : mk ? pickL(r, MKL) : street === 'bar' ? (r.p(0.86) ? 'eat' : 'cafe') : street && street !== 'stem' && r.p(0.3) ? 'open' : pickN(r, street === 'stem' || busy < 1 ? 0 : street ? 0 : 1), /* 가게 거리: 시장다운 업종(내놓고 파는 가게)을 늘린다. 술집 골목은 거의 먹고 마시는 집 */ t0 = SQ ? SQ[1] : mk && look === 'open' ? uniq(() => pickL(r, MKO)) : uniq(() => r.of(TR[look])), n0 = Math.floor(w * 997), tr = KN ? 'コンビニ' : t0 === 'コンビニ' ? [0, 1, 2, 3].map(k => NOKON[(n0 + k) % 4]).find(t => !(seen && seen.has(t))) || 'くすり' : t0, /* 편의점은 정해 둔 자리에만 선다(예오스, 2026-12-12. 새 도시는 city/world/corners.js, 고가 밑은 roads/underrail.js). 여기서 아무 데나 뽑혀서 두 집이 나란히 섰다(2026-12-28) */ nm = uniq(() => r.of(SN[tr] || SN[look] || [name()])), closed = r.p(street ? (mk ? 0.035 : 0.06) : busy ? 0.03 : 0.09), c = r.of(FC[look]);
  const gt = look === 'eat' || look === 'cafe' ? 2.25 : r.of([2.35, 2.5, 2.65]), ps = mk && look === 'open' && street !== 'roof' && !/精肉|おかず|豆腐|パン|菓子/.test(tr) && r.p(0.4) ? 1 : 0 /* 천막 대신 파라솔(lots/stalls.js) */, aw = !closed && !ps && r.p(mk && look === 'open' ? (street === 'roof' ? 0.7 : 1) : { open: 0.85, eat: 0.18, cafe: 0.4, bright: 0.12, paper: 0.1, barber: 0.35, glass: 0.45 }[look] * (mk ? 1.6 : 1) * (old > 8 ? 1.1 : 0.7)), y1 = Math.min(gt, top - 0.8), awD = mk && aw ? Math.min(reach || 9, look === 'open' ? (street === 'roof' ? r.u(1.1, 1.5) : r.u(1.7, 2.4)) : r.u(0.9, 1.4)) : 0;
  const fr = old > 24 ? r.of([SASHC.wood, SASHC.silver]) : old > 10 ? r.of([SASHC.silver, SASHC.bronze]) : r.of(['#e9e9e4', '#33302d', SASHC.silver]);
  const s9 = Math.floor(r() * 1e6), hr = closed ? 0 : shopHr(tr, busy || street ? 1 : 0, s9); // hr: 여닫는 시각(life.js). 아주 닫은 가게(closed)는 늘 셔터다
  put('front', { x0: a, x1: b, y0: 0.05, y1, look: closed ? 'closed' : look, t: tr, fr, old, c: c[0], s: s9, hr, aw: awD, ps });
  // 간판: 가게마다 높이·꼴이 다르다. 낡은 것은 칠한 판, 90년대 뒤는 불 들어오는 상자
  const base = y1 + (aw ? 0.28 : 0.06), room = top + 0.45 - base, h = Math.min(room, look === 'bright' ? r.u(0.95, 1.25) : r.u(0.55, 1.1)); put('sign', { x0: a - 0.08, x1: b + 0.08, y0: base, y1: base + h, c: c[0], f: c[1], t: r.p(0.45) ? nm : fullName(tr, nm), sub: r.p(0.6) ? tr : r.of(['since ' + (fy - Math.floor(r.u(0, 30))), DELIV.has(tr) && '配達いたします', RESV.has(tr) && 'ご予約承ります', '定休日 水曜'].filter(Boolean)), shut: closed /* 문 닫은 가게는 간판 불도 끈다(2026-12-24) */, st: old > 18 ? 'paint' : look === 'bright' ? 'band' : r.of(['box', 'box', 'letters']), f2: r.of(LIT)[0], serif: look === 'eat' || look === 'cafe' ? r.p(0.75) : r.p(0.2), dim: old > 15, old, hr });
  if (aw) put('awning', { x0: a - 0.1, x1: b + 0.1, y: y1 + 0.18, sl: mk ? 0.19 : 0, d: mk ? awD : look === 'open' ? r.u(1.4, 2) : r.u(0.8, 1.2), c: look === 'open' ? r.of(['#2f6b4a', '#2d5c96', '#c4442f', '#d8cfae', '#8c4a78']) : r.of(['#8a2f2a', '#2f5b48', '#2d4f86', '#7d4a2c', '#d9d2c2']), st: r.p(0.35), old });
  if (closed) return; const o = { front: true, hr };
  if (look === 'open' && !mk) put('goods', { x0: a + 0.1, x1: b - 0.1, t: tr, s: Math.floor(r() * 1e6), ...o });
  if (look === 'bright' && r.p(0.6)) put('goods', { x0: a + 0.1, x1: a + w * r.u(0.3, 0.55), t: 'pile', s: Math.floor(r() * 1e6), ...o });
  if (walk) { if (r.p(mk && look === 'open' ? 0.12 : busy > 1 ? 0.45 : 0.3)) put('stand', { x: r.p(0.5) ? a + 0.35 : b - 0.4, c: [...r.of(LIT), WORDS.indexOf(tr)], t: tr, h: r.u(0.9, 1.5), ...o }); if (r.p((mk ? { open: 0.02, eat: 0.5, bright: 0.6, glass: 0.3 } : { open: 0.3, eat: 0.35, bright: 0.45 })[look] || 0.12)) { const q = r.of(LIT), n = 1 + Math.floor(r.u(0, 2.6)); for (let k = 0; k < n; k++) put('nobori', { x: a + 0.3 + k * r.u(0.7, 1), c: q, t: r.of(look === 'eat' || look === 'cafe' || look === 'barber' || look === 'paper' ? [tr, tr, '営業中'] : [tr, '大売出し', '特売']), ...o }); } if (r.p(mk && look === 'open' ? 0 : busy > 1 ? 0.15 : 0.3)) { const n = 1 + Math.floor(r.u(0, 3)); for (let k = 0; k < n; k++) put('bike', { x: b - 1.6 - k * 0.45, c: r.of(['#555c60', '#8a2f2a', '#3b5676', '#b9bcb9', '#4d6a55']), ...o }); } }
}

/** 뽑은 말로 목록에서 하나를 고른다(뽑는 횟수를 그대로 두려고) */
export const pickBy = (s, L) => L[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % L.length];
/** 위층 간판. 층의 세입자에서 나온다. 역 앞(2)은 벽을 덮고, 큰길(1)은 절반, 동네(0)는 두세 개 */
export function upperSigns(put, r, { w, F, Y, a0, a1, busy, name, side, DK = [] }) {
  const top = Math.min(F, busy ? 99 : 4), lim = k => Y(k + 1) <= 32, tx = () => (r.p(0.6) ? r.of(UPTRADE) : name());
  const occ = [0, 0], mark = (x, W) => (occ[x > w / 2 ? 1 : 0] = W + 0.12);
  const tower = x => { const W = Math.min(w * 0.2, r.u(0.95, 1.45)), k0 = 1, gap = r.p(0.55) ? 0 : 0.18; let k = k0; mark(x, W); while (k < top && lim(k)) { const n = r.p(0.18) ? 2 : 1, e = Math.min(top, k + n), c = r.of(LIT); if (r.p([0.6, 0.72, 0.93][busy])) put('vsign', { x, y0: Y(k) + 0.05 + gap / 2, y1: Y(e) - gap / 2, w: W, c: c[0], f: c[1], t: tx(), sub: k + 1 + 'F' }); k = e; } };
  const tall = x => { const k0 = 1 + Math.floor(r.u(0, Math.max(1, F / 3))), k1 = Math.min(top, k0 + Math.max(2, Math.ceil(F * r.u(0.45, 0.8)))), c = r.of(LIT); const W = Math.min(w * 0.22, r.u(1.1, 1.7)); if (lim(k1 - 1)) mark(x, W), put('vsign', { x, y0: Y(k0) + 0.1, y1: Y(k1) - 0.1, w: W, c: c[0], f: c[1], t: r.of(['カラオケ七つ星', 'まんが喫茶', '居酒屋' + name(), '焼肉' + pickBy(name(), ['福吉', '幸楽', '福来', '南風', '大福屋']), 'ゲーム', 'カメラの' + pickBy(name(), ['みなと', 'ひかり']), '紳士服' + pickBy(name(), ['みなと', '若葉', 'ひかり']), 'めがねの' + pickBy(name(), ['みなと', 'ひかり', '青葉'])]), big: true }); };
  const s2 = side || (r.p(0.5) ? w : 0), mode = r(); if (busy > 1 && mode < 0.35) { tall(s2); if (w > 6) tower(w - s2); } else { tower(s2); if (r.p([0, 0.3, 0.6][busy]) && w > 6) (r.p(0.5) ? tall : tower)(w - s2); }
  a0 = Math.max(a0, occ[0]); a1 = Math.min(a1, w - occ[1]); const p = [0.08, 0.2, 0.42][busy]; for (let k = 1; k < F; k++) { if (!lim(k) || !r.p(p * (k < 4 ? 1.3 : 0.75))) continue; const b0 = Math.max(a0, (DK[k] || 0) + 0.2, (DK[k + 1] || 0) + 0.2) /* DK: 그 층 발코니의 끝. 벽 간판이 발코니 안에 들어앉아 창을 가리고 난간에 잘려 있었다(2026-12-28) */; if (a1 - b0 < 1.5) continue; const c = r.of(LIT), full = r.p(0.45), ww = Math.min(9, full ? a1 - b0 : (a1 - b0) * r.u(0.4, 0.7)), q = full && a1 - b0 <= 9 ? b0 : r.u(b0, a1 - ww), cover = r.p(0.55); // cover: 창을 통째로 가린 판
    const t5 = tx(), s5 = r.of(['営業中', '年中無休', '朝5時まで', '駅前店', '予約受付中']); put('panel', { x0: q, x1: q + ww, y0: cover ? Y(k) + 0.55 : Y(k + 1) - 0.75, y1: cover ? Y(k + 1) - 0.35 : Y(k + 1) + (k === F - 1 ? -0.05 : 0.3), c: c[0], f: c[1], t: t5, sub: k + 1 + 'F ' + (s5 === '朝5時まで' && !NIGHT.test(t5) ? '営業中' : s5) /* 새벽 다섯 시까지 하는 것은 술집·노래방 같은 집만(2026-12-28: 미용실에 붙어 있었다) */, cover }); }
}
export const BOARD = ['ローン', 'カメラ', 'でんわ', 'ビール', '英会話', 'カラオケ', 'スキー', '旅行', '時計', '予備校', 'ウイスキー', 'ミシン', '胃腸薬', '中古車', '結婚式場', 'パソコン', 'テレビ', '宝石', 'お茶', '栄養剤'];
