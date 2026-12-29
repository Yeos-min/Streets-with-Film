// 시설과 버스 정류장의 이름(2026-12-28, claude.ai의 Claude). 다 그 자리의 이름이다: 시설은 제 동네(townnames.js)의 이름을 따고, 정류장은 곁에 있는 것(역·학교·병원·구청·다리·공원·이름난 교차로)이나 제 丁目, 그 자리의 옛 땅 이름을 딴다.
//   근거: 도쿄 206.6㎢의 정류장 3,574개를 이름으로 묶은 1,658곳(OpenStreetMap, 2026-12에 받은 것). 丁目 24%, 동네 이름 그대로 23%, 역 14%(○○駅 6.1·○○駅前 5.4·○○駅東口 2.1), 학교 7%, 다리 5%, 절·신사 4%, 구청·회관 4%, 공원 3%, 병원 2%. 같은 이름이 떨어진 두 데에 있는 것은 여섯뿐. 열에 여덟이 3~6자
//   전에는 온 도시가 열여섯 이름을 되풀이했고, 학교도 병원도 없는 데에 「小学校前」「病院入口」가 서 있었다. 거리와 차례의 몫은 Claude가 정했다
export const NEAR = { stn: 150, exit: 90, use: 45, bridge: 75, park: 40, cross: 75 };
const SIDE = (dx, dy) => (Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? '東' : '西') : dy > 0 ? '北' : '南');
/** 시설의 동네 이름: 동네 한가운데에서 250m 넘게 떨어졌으면 방향을 붙인다(한 동네에 학교가 둘이어도 이름이 갈린다: 岩井小学校·岩井東小学校) */
export function placeName(towns, x, y, r = 250) { const t = towns.at(x, y).t, dx = x - t.p[0], dy = y - t.p[1]; return t.ja + (Math.hypot(dx, dy) > r ? SIDE(dx, dy) : ''); }
/** 큰 터(학교·병원·구청)마다 이름 nm과, 학교면 어느 학교인가 jun(0 초, 1 중, 2 고). 초·중학교는 1㎢에 둘쯤(둘에 하나꼴로 중학교: 도쿄 23구), 고등학교는 터가 넓은 데에 셋에 하나쯤(2026-12-29) */
export function nameUses(L, towns, hu) { for (const q of L) if (q.use) { q.nm = q.use === 'school' ? placeName(towns, q.x, q.y) : towns.at(q.x, q.y).t.ja; if (q.use === 'school') { const h = hu('jun', q.id), big = (q.A ?? 0) > 9000; q.jun = big ? (h < 0.4 ? 2 : h < 0.62 ? 1 : 0) : h < 0.12 ? 2 : h < 0.4 ? 1 : 0; } }
  /* 한 동네에 같은 이름의 학교가 둘이면 뒤엣것은 第二·第三(2026-12-29: 白島北小学校가 300m 안에 둘이었다) */ const S = new Map(); for (const q of L.filter(q => q.use === 'school').sort((a, b) => a.id - b.id)) { const k = q.nm + q.jun, n = (S.get(k) || 0) + 1; S.set(k, n); if (n > 1) q.nm = towns.at(q.x, q.y).t.ja + '第' + (n > 2 ? '三' : '二'); } return L; }
const LABEL = { school: q => q.nm + ['小学校', '中学校', '高校'][Number(q.jun) || 0], hospital: q => q.nm + '病院', ward: q => q.nm + '区役所' };
/** 정류장마다 이름 nm을 적는다. L: corners.js busStops의 것(같은 id가 길 양쪽의 짝). o = { towns, hu, box: 네모 [x0, x1, y0, y1], stn(x, y) → [{ ja, d, x, y }] 가까운 것부터, use(x, y) → 터, park(x, y), height(x, y), bridges: [[x, y], …], sig: [[x, y], …], cross(x, y) → { ja } } */
export function nameStops(L, o) {
  const used = new Set(), by = new Map(), { towns, hu } = o, mine = p => p[0] >= o.box[0] && p[0] < o.box[1] && p[1] >= o.box[2] && p[1] < o.box[3]; for (const b of L) (by.get(b.id) || by.set(b.id, []).get(b.id)).push(b);
  const G = [...by.values()].map(P => { const x = P.reduce((s, b) => s + b.p[0], 0) / P.length, y = P.reduce((s, b) => s + b.p[1], 0) / P.length, h = hu('stp', Math.round(P[0].p[0]), Math.round(P[0].p[1])); return { P, x, y, h, v: hu('stq', Math.round(P[0].p[0]), Math.round(P[0].p[1])), nm: null }; });
  const put = (q, ...N) => { if (q.nm) return; for (const n of N) if (n && !used.has(n)) { used.add(n); q.nm = n; return; } };
  const ring = (q, r, f) => { for (const b of q.P) for (let k = 0; k < 12; k++) { const a = (k * Math.PI) / 6; for (const s of [r, r * 0.55]) { const z = f(b.p[0] + Math.cos(a) * s, b.p[1] + Math.sin(a) * s); if (z) return z; } } return null; };
  const near = (q, A, r) => { let b = null, d = r; for (const p of A) for (const z of q.P) { const e = Math.hypot(p[0] - z.p[0], p[1] - z.p[1]); if (e < d) { d = e; b = p; } } return b; };
  // 역에 가까운 것부터: 역 이름은 몇 없으니 먼저 준다
  for (const q of G) q.S = o.stn(q.x, q.y); for (const q of G.filter(q => q.S.length).sort((a, b) => a.S[0].d - b.S[0].d || a.h - b.h)) { const s = q.S[0], j = s.ja, m = mine([s.x, s.y]), e = j + '駅' + SIDE(q.x - s.x, q.y - s.y) + '口'; put(q, m && (q.h < 0.55 ? j + '駅前' : j + '駅'), e, m && j + '駅前', m && j + '駅'); }
  for (const q of G) { if (q.nm) continue; const u = q.v < 0.34 ? ring(q, NEAR.use, o.use) : null; if (u && LABEL[u.use]) { const n = LABEL[u.use](u); if (used.has(n) || used.has(n + '前')) continue; put(q, q.h < 0.55 ? n + '前' : n); } }
  for (const q of G) { if (q.nm || q.v > 0.75) continue; const b = near(q, o.bridges, NEAR.bridge); if (b) put(q, towns.at(b[0], b[1]).t.ja + '橋', placeName(towns, b[0], b[1]) + '橋'); }
  for (const q of G) { if (q.nm || q.v > 0.7) continue; if (ring(q, NEAR.park, o.park)) { const n = placeName(towns, q.x, q.y) + '公園'; put(q, q.h < 0.4 ? n + '前' : n, n); } }
  // 비탈길: 앞뒤 100m의 높이가 7m 넘게 다르면 坂上·坂下(도쿄 정류장의 2.5%)
  for (const q of G) { if (q.nm || q.v > 0.65) continue; const b = q.P[0], z = [-100, -50, 0, 50, 100].map(k => o.height(b.p[0] + b.d[0] * k, b.p[1] + b.d[1] * k)), lo = Math.min(...z), hi = Math.max(...z); if (hi - lo < 7) continue; const u = (z[2] - lo) / (hi - lo), s = towns.at(q.x, q.y), n = s.t.ja.replace(/坂$/, '') + '坂'; put(q, u > 0.7 ? n + '上' : u < 0.3 ? n + '下' : n, n + '上', n + '下'); }
  // 나머지: 丁目, 동네 이름, 곁의 교차로. 그 丁目(동네)의 한가운데가 이웃 네모에 있으면 방향을 붙인다(이웃 네모의 정류장과 같은 이름이 안 되게: 上原二丁目南 같은 이름이 실제로 1%쯤 있다)
  const rest = G.filter(q => !q.nm).sort((a, b) => a.h - b.h); for (const q of rest) { const s = towns.at(q.x, q.y), c = towns.chome(s).ja, t = s.t, ch = mine(s.p) ? c : null, tn = mine(t.p) ? t.full : null, sg = near(q, o.sig, NEAR.cross), x = sg && mine(sg) ? o.cross(sg[0], sg[1]).ja : null, az = mine(s.p) ? towns.aza(s) : null, far = c + SIDE(q.x - s.p[0], q.y - s.p[1]); put(q, ...(q.v < 0.36 ? [ch, tn, az, x] : q.v < 0.62 ? [tn, az, ch, x] : q.v < 0.8 ? [az, ch, tn, x] : [x, az, ch, tn]), az, far, t.ja + SIDE(q.x - t.p[0], q.y - t.p[1]), c + '東', c + '西', c + '南', c + '北', c); if (!q.nm) q.nm = c; }
  for (const q of G) for (const b of q.P) b.nm = q.nm;
  return L;
}
/** 정류장 이름에 쓰는 글자 가운데 townnames.js에 없는 것(roads/nameglyphs.js) */
export const STOP_CHARS = '公園小学校病院区役所高第';
