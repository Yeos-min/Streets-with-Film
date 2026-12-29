// 동네 이름과 번지(2026-12-28, claude.ai의 Claude). 교차로 이름판(roads/furniture.js signals)·방면표지(roads/roadsigns.js)·街区表示板(roads/townplates.js)이 같이 쓴다.
//   전에는 온 도시의 교차로에 이름 넷(若葉町·港中央·新浜橋·桜台下)이 되풀이됐다.
//   동네(町)는 자리마다 흩은 점(760m 칸에 하나)에서 가장 가까운 것이고, 그 안을 380m쯤의 丁目으로 나눈다. 블록은 제 가운데가 든 丁目에 속하므로 경계는 늘 길을 따라간다. 街区 번호는 65m 칸을 지그재그로 센 차례다.
//   이름은 역 이름과 같은 글자 묶음(stationnames.js). 역에서 가까운 동네는 그 역의 이름을 쓴다. 칸의 크기·번호 세는 법·뒷말은 Claude가 정했다
import { A, Z, read, BAN, NEVER } from './stationnames.js';
export const TOWN = { T: 760, S: 380, B: 65, near: 760, stn: 220 };
const NUM = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'], num = n => (n <= 10 ? NUM[n] : n < 20 ? '十' + NUM[n - 10] : NUM[Math.floor(n / 10)] + '十' + NUM[n % 10]);
/** 동네의 뒷말: [글자, 로마자, 몫] */
const TAIL = [['町', 'cho', 0.74], ['本町', 'honcho', 0.1], ['台', 'dai', 0.09], ['が丘', 'gaoka', 0.07]];
/** 교차로의 뒷말(같은 동네의 다른 교차로와 겹치지 않게 차례로): [글자, 로마자] */
const WORD = [['中央', 'Chuo'], ['入口', 'Iriguchi'], ['仲町', 'Nakacho'], ['新町', 'Shinmachi'], ['上', 'Kami'], ['下', 'Shimo'], ['前田', 'Maeda'], ['谷戸', 'Yato'], ['久保', 'Kubo'], ['境', 'Sakai'], ['宿', 'Juku']], WAY = { 東: 'Higashi', 西: 'Nishi', 南: 'Minami', 北: 'Kita' };
const flat = s => s.replace(/Ō/g, 'O').replace(/ō/g, 'o').replace(/[Ūū]/g, 'u'); // 도로 표지의 로마자에는 장음 표시가 없다
/** 이름에 쓰는 글자 모두(글자 묶음을 그리는 쪽이 쓴다: roads/nameglyphs.js) */
export const NAME_CHARS = [...new Set([...A.map(a => a[0]), ...Z.map(z => z[0]), ...'北南東西新上本', ...TAIL.flatMap(t => [...t[0]]), ...WORD.flatMap(w => [...w[0]]), ...'駅前丁目番橋詰方面地下鉄線出入口', ...NUM.join('')])].join('');
/** hu 해시, stations 역 [{ x, y, name: { ja, en } }], keys 땅 위 역만 */
export function townNames(hu, stations) {
  const { T, S, B } = TOWN, TN = new Map(), SB = new Map(), key = (i, j) => i + ',' + j, hyp = Math.hypot;
  const site = (tag, c, i, j) => [(i + 0.2 + 0.6 * hu(tag, i, j, 0)) * c, (j + 0.2 + 0.6 * hu(tag, i, j, 1)) * c];
  const cells = new Map(); for (const s of stations) { const k = key(Math.floor(s.x / 2000), Math.floor(s.y / 2000)); (cells.get(k) || cells.set(k, []).get(k)).push(s); }
  const stnNear = (x, y, r) => { let b = null, d = r; for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) for (const s of cells.get(key(Math.floor(x / 2000) + a, Math.floor(y / 2000) + c)) || []) { const e = hyp(s.x - x, s.y - y); if (e < d) { d = e; b = s; } } return b; };
  const nearest = (tag, c, x, y) => { const i0 = Math.floor(x / c), j0 = Math.floor(y / c); let b = null, d = Infinity; for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) { const p = site(tag, c, i, j), e = hyp(p[0] - x, p[1] - y); if (e < d) { d = e; b = [i, j, p]; } } return b; };
  /** 동네 (i, j) */
  const town = (i, j) => { const k = key(i, j); let t = TN.get(k); if (t) return t; if (TN.size > 4000) TN.clear(); const p = site('town', T, i, j);
    const s = stnNear(p[0], p[1], TOWN.near), q = s && nearest('town', T, s.x, s.y); let ja, en; // 역에서 가장 가까운 동네만 그 역의 이름을 얻는다
    if (s && q[0] === i && q[1] === j) { ja = s.name.ja; en = flat(s.name.en); }
    else { let a = A[Math.floor(hu('tnA', i, j) * A.length)], n = Math.floor(hu('tnZ', i, j) * Z.length), z = Z[n]; for (let g = 0; g < Z.length && (BAN.has(a[0] + z[0]) || NEVER.has(a[0] + z[0])); g++) z = Z[(n = (n + 5) % Z.length)]; const r = read(a, z); ja = a[0] + z[0]; en = flat(r[1]); }
    let w = hu('tnS', i, j), tail = ['', '']; if (!/[町台丘]$/.test(ja)) for (const t9 of TAIL) { if ((w -= t9[2]) <= 0) { tail = t9; break; } }
    t = { i, j, p, ja, en, full: ja + tail[0], fen: en + tail[1], subs: null }; TN.set(k, t); return t; };
  /** 丁目 (i, j): 동네와 그 안의 차례 */
  const sub = (i, j) => { const k = key(i, j); let s = SB.get(k); if (s) return s; if (SB.size > 8000) SB.clear(); const p = site('tsub', S, i, j), q = nearest('town', T, p[0], p[1]), t = town(q[0], q[1]);
    if (!t.subs) { const L = [], R = Math.ceil((T * 1.7) / S), a = Math.floor(t.p[0] / S), b = Math.floor(t.p[1] / S); for (let m = a - R; m <= a + R; m++) for (let n = b - R; n <= b + R; n++) { const u = site('tsub', S, m, n), v = nearest('town', T, u[0], u[1]); if (v[0] === t.i && v[1] === t.j) L.push([m, n, u]); } const h = hu('tnO', t.i, t.j) * 2 * Math.PI, cx = Math.cos(h), cy = Math.sin(h); t.subs = L.sort((m, n) => (m[2][0] - n[2][0]) * cx + (m[2][1] - n[2][1]) * cy || m[0] - n[0] || m[1] - n[1]); }
    s = { i, j, p, t, n: t.subs.length, cho: t.subs.findIndex(v => v[0] === i && v[1] === j) + 1, no: null }; SB.set(k, s); return s; };
  const at = (x, y) => { const q = nearest('tsub', S, x, y); return sub(q[0], q[1]); };
  /** 街区 번호: 그 丁目에 드는 65m 칸을 지그재그로 센다 */
  const blockNo = (x, y) => { const s = at(x, y); if (!s.no) { s.no = new Map(); let n = 0; const u0 = Math.floor((s.p[0] - 2 * S) / B), u1 = Math.ceil((s.p[0] + 2 * S) / B), v0 = Math.floor((s.p[1] - 2 * S) / B), v1 = Math.ceil((s.p[1] + 2 * S) / B); for (let v = v1; v >= v0; v--) for (let g = 0; g <= u1 - u0; g++) { const u = v & 1 ? u0 + g : u1 - g, q = nearest('tsub', S, (u + 0.5) * B, (v + 0.5) * B); if (q[0] === s.i && q[1] === s.j) s.no.set(key(u, v), ++n); } }
    const u = Math.floor(x / B), v = Math.floor(y / B), e = s.no.get(key(u, v)); if (e) return e; let b = 1, d = Infinity; for (const [k, n] of s.no) { const [a, c] = k.split(',').map(Number), f = hyp((a + 0.5) * B - x, (c + 0.5) * B - y); if (f < d) { d = f; b = n; } } return b; };
  /** 그 丁目 안의 옛 땅 이름 하나(字): 행정 이름이 아니라 정류장에만 남아 있는 이름(中里·太子堂 같은 것이 도쿄 정류장의 18%) */
  const aza = s => { if (s.az) return s.az; const near = new Set(); for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) near.add(town(s.t.i + a, s.t.j + b).ja); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of cells.get(key(Math.floor(s.p[0] / 2000) + a, Math.floor(s.p[1] / 2000) + b)) || []) near.add(q.name.ja); /* 둘레의 동네·역 이름과는 다르게 */ const a = A[Math.floor(hu('azA', s.i, s.j) * A.length)]; let n = Math.floor(hu('azZ', s.i, s.j) * Z.length), z = Z[n]; for (let g = 0; g < Z.length && (BAN.has(a[0] + z[0]) || NEVER.has(a[0] + z[0]) || near.has(a[0] + z[0])); g++) z = Z[(n = (n + 5) % Z.length)]; let ja = a[0] + z[0]; const w = hu('azW', s.i, s.j), k = hu('azV', s.i, s.j); if (w < 0.42) { const p = '上下東西南北中新'[Math.floor(k * 8)]; if (p !== a[0][0]) ja = p + ja; } else if (w < 0.72) { const p = ['台', '原', '沢', '下', '境', '久保', '谷戸'][Math.floor(k * 7)]; if (p !== z[0]) ja += p; } return (s.az = ja); }; // 두 글자 이름은 실제 정류장의 3%뿐이라 앞뒤에 한 글자를 붙인다
  const chome = s => (s.n > 1 ? { ja: s.t.full + num(s.cho) + '丁目', en: s.t.fen + ' ' + s.cho } : { ja: s.t.full, en: s.t.fen });
  /** 신호 있는 교차로들의 이름: P = [[x, y], …](그물 하나의 모두) → 자리로 찾는 함수. 같은 동네 안에서는 겹치지 않는다. 동네는 폭 1.2km쯤이라 그물의 여분(1km) 안에서 늘 같은 차례가 나온다 */
  const crossings = P => { const M = new Map(), by = new Map(), kp = (x, y) => Math.round(x) + ',' + Math.round(y); for (const [x, y] of P) { const s = at(x, y), k = key(s.t.i, s.t.j); (by.get(k) || by.set(k, []).get(k)).push({ x, y, s, h: hu('tnX', Math.round(x), Math.round(y)) }); }
    for (const L of by.values()) { L.sort((a, b) => a.h - b.h || a.x - b.x); const used = new Set(), t = L[0].s.t, put = (q, ja, en) => { if (used.has(ja)) return false; used.add(ja); M.set(kp(q.x, q.y), { ja, en }); q.done = true; return true; };
      for (const [q, s] of L.map(q => [q, stnNear(q.x, q.y, TOWN.stn)]).filter(z => z[1]).sort((a, b) => hyp(a[0].x - a[1].x, a[0].y - a[1].y) - hyp(b[0].x - b[1].x, b[0].y - b[1].y) || a[0].h - b[0].h)) put(q, s.name.ja + '駅前', flat(s.name.en) + ' Sta.'); // 역에서 가까운 교차로부터
      for (const q of [...L].sort((a, b) => hyp(a.x - a.s.p[0], a.y - a.s.p[1]) - hyp(b.x - b.s.p[0], b.y - b.s.p[1]) || a.h - b.h)) if (!q.done) { const c = chome(q.s); put(q, c.ja, c.en); } // 丁目의 가운데에서 가까운 것부터 「○○町二丁目」
      const rest = L.filter(q => !q.done); if (rest.length > 1) for (const [w, dx, dy] of [['東', 1, 0], ['西', -1, 0], ['北', 0, 1], ['南', 0, -1]]) { const q = rest.filter(q => !q.done).sort((a, b) => (b.x - a.x) * dx + (b.y - a.y) * dy || a.h - b.h)[0]; if (q && (q.x - t.p[0]) * dx + (q.y - t.p[1]) * dy > 150) put(q, t.ja + w, t.en + ' ' + WAY[w]); }
      let n = Math.floor(hu('tnW', t.i, t.j) * WORD.length); for (const q of rest) for (let g = 0; g < WORD.length && !q.done; g++) { const w = WORD[(n + g) % WORD.length]; if (put(q, t.ja + w[0], t.en + ' ' + w[1])) n += g + 1; } for (const q of rest) if (!q.done) M.set(kp(q.x, q.y), chome(q.s)); }
    return (x, y) => M.get(kp(x, y)) || M.get(kp(x + 0.4, y + 0.4)) || M.get(kp(x - 0.4, y - 0.4)) || chome(at(x, y)); };
  /** 길을 따라 (dx, dy) 쪽으로 나아가면 닿는 큰 데: 부채꼴(좌우 35도) 안 0.9~6km의 가장 가까운 역, 없으면 2km 앞의 동네 */
  const toward = (x, y, dx, dy, not = []) => { const i = Math.floor(x / 2000), j = Math.floor(y / 2000); let b = null, d = 6000; for (let a = -3; a <= 3; a++) for (let c = -3; c <= 3; c++) for (const s of cells.get(key(i + a, j + c)) || []) { const u = s.x - x, v = s.y - y, e = hyp(u, v); if (e > 900 && e < d && (u * dx + v * dy) / e > 0.82 && !not.includes(s.name.ja)) { d = e; b = s; } } if (b) return { ja: b.name.ja, en: flat(b.name.en), d }; for (const k of [2000, 2800, 1300, 3600]) { const t = at(x + dx * k, y + dy * k).t; if (!not.includes(t.ja)) return { ja: t.ja, en: t.en, d: k }; } return null; };
  /** 길 번호(두 자리): 방향과 옆으로 떨어진 자리로 뽑는다. 곧은 길 하나에서는 같다 */
  const route = (x, y, dx, dy) => { let a = Math.atan2(dy, dx); if (a < 0) a += Math.PI; const k = Math.round(a / (Math.PI / 8)) % 8, b = (k * Math.PI) / 8; return 11 + Math.floor(hu('rte', k, Math.floor((x * Math.sin(b) - y * Math.cos(b)) / 900)) * 87); };
  return { at, blockNo, chome, aza, crossings, toward, route };
}
