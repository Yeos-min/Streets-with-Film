// 역 이름과 읽기(2026-12-24, 읽기는 2026-12-27에 고침). 글자 둘(앞·뒤)에 가끔 앞말(北·南…)이 붙는다.
//   읽기는 사전으로 맞췄다(IPA 사전의 지명·성씨 읽기, 조사/2026-12-27_역_다시.md): 전에는 川을 다 がわ, 田을 다 だ로 읽어 大川이 Ōgawa, 藤田가 Fujida였다. 실제 역은 大川 おおかわ, 鶴川 つるかわ, 藤田 ふじた, 町는 まち다.
export const A = [['青', 'あお', 'Ao'], ['桜', 'さくら', 'Sakura'], ['柳', 'やなぎ', 'Yanagi'], ['松', 'まつ', 'Matsu'], ['梅', 'うめ', 'Ume'], ['藤', 'ふじ', 'Fuji'], ['竹', 'たけ', 'Take'], ['杉', 'すぎ', 'Sugi'], ['白', 'しら', 'Shira'], ['若', 'わか', 'Waka'], ['石', 'いし', 'Ishi'], ['大', 'おお', 'Ō'], ['高', 'たか', 'Taka'], ['長', 'なが', 'Naga'], ['朝', 'あさ', 'Asa'], ['水', 'みず', 'Mizu'], ['金', 'かな', 'Kana'], ['鶴', 'つる', 'Tsuru'], ['亀', 'かめ', 'Kame'], ['鳥', 'とり', 'Tori'], ['中', 'なか', 'Naka'], ['岩', 'いわ', 'Iwa'], ['花', 'はな', 'Hana'], ['滝', 'たき', 'Taki']];
/** [뒤 글자, 읽기, 로마자, [그렇게 읽는 앞 글자들, 읽기, 로마자]…] */
export const Z = [['台', 'だい', 'dai'], ['沢', 'さわ', 'sawa', ['桜松梅竹石高中花滝亀金若', 'ざわ', 'zawa']], ['原', 'はら', 'hara', ['松', 'ばら', 'bara']], ['川', 'かわ', 'kawa', ['桜高亀中金岩', 'がわ', 'gawa']], ['丘', 'おか', 'oka', ['桜梅', 'がおか', 'gaoka']], ['橋', 'はし', 'hashi', ['桜柳梅竹石花', 'ばし', 'bashi']], ['町', 'まち', 'machi'], ['森', 'もり', 'mori'], ['井', 'い', 'i'], ['坂', 'さか', 'saka', ['桜石松', 'ざか', 'zaka']], ['宮', 'みや', 'miya'], ['谷', 'や', 'ya', ['梅藤朝水亀花白', 'たに', 'tani'], ['桜柳滝', 'だに', 'dani']], ['崎', 'さき', 'saki', ['松石亀梅竹滝中', 'ざき', 'zaki']], ['島', 'しま', 'shima', ['桜梅亀中石', 'じま', 'jima']], ['田', 'た', 'ta', ['桜柳松梅竹石高朝金亀中花', 'だ', 'da']], ['野', 'の', 'no'], ['塚', 'つか', 'tsuka', ['桜松石金亀花藤竹', 'づか', 'zuka']], ['浜', 'はま', 'hama']];
/** 통째로 달리 읽는 것 */
const FULL = { 柳川: ['やながわ', 'Yanagawa'], 柳井: ['やない', 'Yanai'], 滝宮: ['たきのみや', 'Takinomiya'], 金野: ['かねの', 'Kaneno'], 白田: ['しろた', 'Shirota'], 白町: ['しろまち', 'Shiromachi'] };
export const BAN = new Set(['大塚', '梅島', '大島', '大宮', '長崎', '高島', '高崎', '石川', '長野', '中野', '大森', '桜台', '桜町', '青森', '白浜', '金沢', '金町', '水戸', '岩田', '石田', '高田', '花巻', '鳥取', '高松', '長田', '大崎', '大井', '大橋', '藤沢', '藤原', '中川', '中井', '石神井', '若松', '亀井', '松原', '松島', '白井', '白川', '青山', '北大宮', '梅田', '鶴橋', '桜島', '長谷', '大田', '滝川', '柳川', '水島', '長浜', '高野', '大町', '高浜', '桜井']); // 널리 알려진 역·도시 이름과 겹치지 않게
export const NEVER = new Set(['竹島', '大坂', '鳥島']); // 앞말이 붙어도 안 쓴다(다툼이 있는 섬, 大阪의 옛 글자, 무인도)
const PRE = [['北', 'きた', 'Kita-'], ['南', 'みなみ', 'Minami-'], ['東', 'ひがし', 'Higashi-'], ['西', 'にし', 'Nishi-'], ['新', 'しん', 'Shin-'], ['上', 'かみ', 'Kami-'], ['本', 'ほん', 'Hon-']];
const NEAR = 6000; // 이 안에 같은 이름이 있으면 나중 것에 앞말을 붙인다(東·西·南·北은 먼저 것에서 본 쪽. 실제의 新横浜·東川口처럼). m
export const read = (a, z) => { const f = FULL[a[0] + z[0]]; if (f) return f; const v = z.slice(3).find(q => q[0].includes(a[0])) || ['', z[1], z[2]]; return [a[1] + v[1], a[2] + v[2]]; };
/** 역 열쇠 → { ja, kana, en }. hu = 해시(C.hu) */
export function stationNames(hu, stations) { const M = new Map(), used = new Map();
  const clash = (n, t) => (used.get(n) || []).find(v => Math.hypot(v[0] - t.x, v[1] - t.y) < NEAR), bad = (p, a, z) => BAN.has(p[0] + a[0] + z[0]) || NEVER.has(a[0] + z[0]);
  for (const t of [...stations.filter(t => t.ground), ...stations.filter(t => !t.ground)] /* 지하철역은 아직 안 보인다: 이름은 땅 위 역이 먼저 */) { if (M.has(t.key)) continue; const h = k => hu('stn', t.key, k), a = A[Math.floor(h(1) * A.length)]; let p = h(3) < 0.27 ? PRE[Math.floor(h(4) * PRE.length)] : ['', '', ''], z = Z[Math.floor(h(2) * Z.length)];
    for (let q = 0; q < Z.length && bad(p, a, z); q++) z = Z[(Z.indexOf(z) + 5) % Z.length]; /* 바꾼 이름도 다시 본다(2026-12-26: 大橋를 피하다가 大宮이 됐다) */
    const v = clash(p[0] + a[0] + z[0], t); if (v) { const dx = t.x - v[0], dy = t.y - v[1], d = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? '東' : '西') : dy > 0 ? '北' : '南'; p = [...PRE].sort((q, r) => (r[0] === d) - (q[0] === d) || (r[0] === '新') - (q[0] === '新')).find(q => !bad(q, a, z) && !clash(q[0] + a[0] + z[0], t)) || p; }
    const ja = p[0] + a[0] + z[0], [k, e] = read(a, z); (used.get(ja) || used.set(ja, []).get(ja)).push([t.x, t.y]); M.set(t.key, { ja, kana: p[1] + k, en: p[2] + e }); }
  return M; }
