// 요코초의 가게(2026-12-11, 예오스: 일본의 아주 좁은 골목에 음식점이 다닥다닥 붙은 것. 번화가 블록의 남는 안쪽 땅을 이것으로 채운다).
// 조사(조사_도시구획.md 10절): 전후 암시장에서 시작한 술집 골목. 좁은 통로 양쪽에 카운터 자리뿐인 작은 가게가 나가야처럼 벽을 맞대고 늘어선다.
// 가게 하나: 폭 2.6~4.2m, 깊이 8m까지, 대부분 2층. 1층은 격자 미닫이 유리문과 노렌, 처마 밑 붉은 등롱, 문 위 작은 간판. 2층은 작은 창과 실외기.
// rules.js의 건물 규칙은 앞면 3m 이상을 전제로 해서 따로 만들었다. 모양·치수·색은 전부 Claude가 정했다(예오스가 정한 값 아님).
import { lin, mulberry32, pick, mixc } from '../../src/util.js';
import { CURB_H } from '../roads/roadnet.js';
import { shopKind } from './rooms.js';

// 유리 너머 방은 rooms.js의 여섯 종류 중 식당과 찻집만 쓴다(술집 방 그림은 아직 없다). 간판 업종도 이 열쇠를 따라간다
const KEYS = [4, 0].map(k => Array.from({ length: 64 }, (_, i) => 1 + (i + 0.5) / 64).filter(key => shopKind(key) === k));

const WALL = [['#5b4a3c', 14], ['#6f5d4b', 14], ['#8a8172', 15], ['#4a4f55', 13], ['#7a6a5a', 10], ['#3d4046', 14], ['#9a8f7d', 15], ['#6a4338', 16]]; // 색, 벽 무늬(rules.js 머리말의 10~16)
const NOREN = ['#1f3a6b', '#f2ede2', '#7a1f24', '#2e5d49', '#1d1f24', '#c9a24a'];

/** sl = 골목가의 칸 { at(a, b), t, n, w, D }. out = { form, win, sign }. 불빛은 lights에, 간판은 signs에 넣는다. 돌려주는 값: { ring, h } */
export function buildBar(out, sl, seed, lights, signs) {
  const r = mulberry32(seed), F = out.form, g = 0.03, w = sl.w - 2 * g, d = sl.D - 0.13, y0 = CURB_H;
  const fh = 2.55 + r() * 0.3, floors = r() < 0.82 ? 2 : r() < 0.5 ? 1 : 3, h = y0 + floors * fh + 0.25;
  const e = { p: sl.at(g, 0.08), t: sl.t, n: sl.n, len: w }, P = (a, o) => F.pt(e, a, o);
  const [hex, pat] = pick(r, WALL), wall = lin(hex), dark = mixc(wall, lin('#15171c'), 0.6), aux = pat + 0.05 + r() * 0.9;
  const A = P(0, 0), B = P(w, 0), C = P(w, -d), D = P(0, -d);
  // 몸통: 옆·뒤 벽과 지붕
  F.aux = aux; F.vquad(B, C, y0, h, wall); F.vquad(C, D, y0, h, wall); F.vquad(D, A, y0, h, wall); F.aux = 0;
  F.cap([A, B, C, D], h, lin(pick(r, ['#8b8c88', '#6f7478', '#7d7468', '#5d6268'])));
  // 1층 앞: 문 자리만 비우고 벽을 세운다
  const dw = Math.min(w - 0.7, 1.5 + r() * 0.9), a = 0.35 + r() * (w - 0.7 - dw), c = a + dw, gTop = 2.05, key = pick(r, KEYS[r() < 0.85 ? 0 : 1]);
  F.aux = aux; F.erect(e, 0, a, y0, y0 + fh, 0, wall); F.erect(e, c, w, y0, y0 + fh, 0, wall); F.erect(e, a, c, y0 + gTop, y0 + fh, 0, wall);
  if (floors > 1) F.erect(e, 0, w, y0 + fh, h, 0, wall);
  F.vquad(P(a, 0), P(a, -0.45), y0, y0 + gTop, dark); F.vquad(P(c, -0.45), P(c, 0), y0, y0 + gTop, dark); F.aux = 0;
  // 유리(가게 안이 보인다)와 격자 미닫이 살
  F.aux = key; F.erect(e, a, c, y0 + 0.02, y0 + gTop, -0.45, lin('#2a3140')); F.aux = 0;
  const bar = lin('#2b2019'); for (let x = a; x <= c + 0.01; x += (c - a) / Math.max(3, Math.round((c - a) / 0.34))) F.erect(e, x - 0.016, x + 0.016, y0, y0 + gTop, -0.43, bar);
  F.erect(e, a, c, y0 + 0.82, y0 + 0.9, -0.43, bar); F.erect(e, a, c, y0, y0 + 0.14, -0.43, bar);
  lights.push({ a: P(a + 0.25, 0.6), b: P(c - 0.25, 0.6), h: gTop * 0.55, kind: 'shop', key });
  // 처마와 노렌
  const ey = y0 + 2.2 + r() * 0.2; // 처마 높이는 가게마다 조금씩 다르다
  F.ebox(e, Math.max(0, a - 0.3), Math.min(w, c + 0.3), 0, 0.32 + r() * 0.16, ey, ey + 0.06, dark);
  if (r() < 0.8) { const nc = lin(pick(r, NOREN)), n = Math.max(2, Math.round(dw / 0.5)), pw = dw / n; for (let i = 0; i < n; i++) F.erect(e, a + i * pw + 0.015, a + (i + 1) * pw - 0.015, y0 + 1.52 + 0.06 * ((i + (seed & 1)) % 2) * (r() < 0.3 ? 1 : 0), y0 + 2.04, 0.03, nc); }
  // 붉은 등롱(아카초친): 가로등처럼 어두워지면 켜진다
  if (r() < 0.68) {
    const t = Math.min(w - 0.22, Math.max(0.22, a > w - c ? a - 0.26 : c + 0.26)), q = P(t, 0.3);
    const red = lin('#ff4422'), R = 0.14;
    F.aux = -1.15; F.cyl(q, y0 + 1.72, y0 + 1.8, R * 0.7, R, 10, red, red); F.cyl(q, y0 + 1.8, y0 + 2.08, R, R, 10, red, red); F.cyl(q, y0 + 2.08, y0 + 2.16, R, R * 0.7, 10, red, red); F.aux = 0;
    F.cyl(q, y0 + 2.16, y0 + 2.2, 0.08, 0.08, 6, bar); F.cyl(q, y0 + 1.68, y0 + 1.72, 0.08, 0.095, 6, bar);
    lights.push({ a: q, b: q, h: 2.0, kind: 'lantern' });
  }
  // 문 위 간판(글자는 signs.js가 그린다)
  if (r() < 0.7) { const s = { kind: 'band', e: { p: e.p, t: e.t, n: e.n, len: w }, t0: 0.12, t1: w - 0.12, o0: 0.02, o1: 0.11, y0: ey + 0.14, y1: Math.min(y0 + fh + 0.25, ey + 0.14 + 0.5), lit: r() < 0.85, key }; out.sign.ebox(e, s.t0, s.t1, s.o0, s.o1, s.y0, s.y1, lin('#414451')); signs.push(s); }
  // 위층: 작은 창 하나, 실외기
  for (let k = 1; k < floors; k++) {
    const yb = y0 + k * fh, ww = 0.85 + r() * 0.45, wa = 0.3 + r() * Math.max(0, w - 0.6 - ww), lit = r() < 0.45;
    out.win.aux = lit ? 0.12 + r() * 0.3 : 3 + r() * 0.99; out.win.erect(e, wa, wa + ww, yb + 1.0, yb + 1.95, 0.012, lin('#1f3b61')); out.win.aux = 0;
    F.erect(e, wa - 0.05, wa + ww + 0.05, yb + 0.94, yb + 1.0, 0.03, dark);
    if (r() < 0.5) { const x = wa + ww + 0.25 < w - 0.85 ? wa + ww + 0.25 : wa > 0.95 ? wa - 0.9 : -1; if (x >= 0) F.ebox(e, x, x + 0.68, 0.02, 0.3, yb + 0.25, yb + 0.8, lin('#c9cac5')); }
  }
  return { ring: [A, B, C, D], h };
}
