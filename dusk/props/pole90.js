// lab/poles90/pole.js를 옮긴 것(2026-12-23). 새 도시에서만 쓴다
// 전봇대 90~2000년대(2026-12-23, claude.ai의 Claude). lab/poles/pole.js(2026-12-16)를 그 시대 사진에 맞춰 다시 만든 것. dusk/는 고치지 않았다.
// 근거: 조사/2026-12-23_전봇대_90-00년대.md. 단위 m, +x가 길 쪽(가로대 방향), z가 길을 따라가는 방향.
// 모양 모으기와 재질은 신호등·표지판 것(roadsigns/kit.js)을 같이 쓴다. 그림은 atlas.webp 한 장.
import THREE from '../../src/three.js';
import { Kit, mat } from './kit90.js';
export const CELL = {"trf": [0.00293, 0.66064, 0.22949, 0.33643], "hw_b": [0.00293, 0.47119, 0.38477, 0.18359], "wrap0": [0.39355, 0.48438, 0.11279, 0.5127], "wrap1": [0.51221, 0.48438, 0.11279, 0.5127], "wrap2": [0.63086, 0.48438, 0.11279, 0.5127], "wrap3": [0.74951, 0.48438, 0.11279, 0.5127], "hw_s": [0.39355, 0.33594, 0.38623, 0.14258], "slv0": [0.23828, 0.6748, 0.1416, 0.32227], "slv1": [0.78564, 0.15625, 0.1416, 0.32227], "slv2": [0.00293, 0.14307, 0.1416, 0.32227], "slv3": [0.15039, 0.14307, 0.1416, 0.32227], "fl_b": [0.29785, 0.0415, 0.38428, 0.10889], "fl_s": [0.29785, 0.24268, 0.38574, 0.0874], "trs": [0.68945, 0.04785, 0.0459, 0.28223], "hari": [0.74121, 0.05566, 0.13281, 0.09473], "hari2": [0.00293, 0.04297, 0.12988, 0.09424], "tiger": [0.13867, 0.06396, 0.13428, 0.07324], "chizu": [0.87988, 0.06689, 0.11719, 0.0835], "gomi": [0.86816, 0.91455, 0.1167, 0.08252], "tape2": [0.29785, 0.16455, 0.11523, 0.07227], "ban": [0.41895, 0.16406, 0.09766, 0.07275], "keikoku": [0.52246, 0.16943, 0.10156, 0.06738], "hari_kin": [0.86816, 0.84131, 0.10156, 0.06738], "inu": [0.86816, 0.76807, 0.10059, 0.06738], "maru": [0.29785, 0.38525, 0.08008, 0.08008], "tape3": [0.86816, 0.69482, 0.09375, 0.06738], "nokori": [0.86816, 0.62744, 0.10156, 0.06152], "tape1": [0.87988, 0.00928, 0.11133, 0.05176], "fin": [0.97559, 0.67529, 0.02051, 0.2334], "tagB": [0.74121, 0.01562, 0.1001, 0.03418], "tagA": [0.13867, 0.02588, 0.09961, 0.03223], "tagC": [0.62988, 0.16699, 0.03271, 0.06982], "kensa": [0.24414, 0.01025, 0.04785, 0.04785]};
const lin = c => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; };
const C = { conc: [mat('#b9b9b2', 1), mat('#a5a49c', 1), mat('#c3c2ba', 1)], cap: mat('#8c8c86', 1), zinc: mat('#b3b8b7', 2), zincDk: mat('#8b9191', 2), por: mat('#e9e9e2', 4), porBr: mat('#6b3f2a', 4), tr: mat('#a4a8a5', 3), trDk: mat('#838886', 3), black: mat('#1b1d1f', 5), bolt: mat('#8f9594', 2), pvc: mat('#a7a79d', 6), box: mat('#b9bbb4', 3), guy: mat('#e2b51f', 3), white: mat('#d9dad3', 3), w: [1, 1, 1] };
/** 선이 붙는 자리 [x, 높이]. 고압 3가닥은 위 가로대, 저압은 세로로 4가닥, 통신은 6.7m·6.4m(도쿄전력 기준) */
export const ATT = { hv: [[-.12, 10.12], [.55, 10.12], [1.2, 10.12]], lv: [[.36, 8.02], [.36, 7.8], [.36, 7.58], [.36, 7.36]], com: [[.4, 6.7], [.24, 6.4]] };
export const H = 10.25;
const R = y => .165 - .055 * y / H;
/** 처진 선 */
export function sag(k, a, b, s, r, n, seg = 5, c = C.black) { if (k.lod === 2) return; k.tube(Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 4 * s * t * (1 - t), a[2] + (b[2] - a[2]) * t]; }), r, seg, c, false); }
const band = (k, y, h = .03, c = C.zincDk, d = .008) => k.rod([0, y, 0], [0, y + h, 0], R(y) + d, R(y + h) + d, 12, c, false);
/** 기둥을 감싼 그림: 각 a0~a1, 높이 y0~y1 */
const wrap = (k, n, a0, a1, y0, y1, d = .012, seg = 7, kind = 1) => { if (k.lod) { seg = k.lod === 1 ? Math.ceil(seg / 2) : 3; d = k.lod === 1 ? d + .004 : .03; } const [u, v, U, V] = CELL[n], P = (t, y) => { const a = a0 + (a1 - a0) * t, r = R(y) + d; return [Math.sin(a) * r, y, Math.cos(a) * r]; }, N = t => { const a = a0 + (a1 - a0) * t; return [Math.sin(a), 0, Math.cos(a)]; }; for (let i = 0; i < seg; i++) { const s = i / seg, e = (i + 1) / seg; k.quad(P(s, y0), P(e, y0), P(e, y1), P(s, y1), C.w, [N(s), N(e), N(e), N(s)], [[u + s * U, v], [u + e * U, v], [u + e * U, v + V], [u + s * U, v + V]], kind); } };
/** 붙인 것: 가운데 (각 a, 높이 y), 크기 w x h, 기울기 rot, 띄움 d */
const stick = (k, n, a, y, w, h, rot = 0, d = .004, kind = 10, seg = 6) => { if (k.lod) { if (Math.max(w, h) < (k.lod === 1 ? .1 : .2)) return; seg = k.lod === 1 ? Math.max(1, seg >> 1) : 2; d = k.lod === 1 ? .009 : .026; } const c = Math.cos(rot), z = Math.sin(rot), P = (s, t) => { const X = (s - .5) * w, Y = (t - .5) * h, q = a + (X * c - Y * z) / R(y), yy = y + X * z + Y * c, r = R(yy) + d; return [[Math.sin(q) * r, yy, Math.cos(q) * r], [Math.sin(q), 0, Math.cos(q)], [CELL[n][0] + s * CELL[n][2], CELL[n][1] + t * CELL[n][3]]]; }; for (let i = 0; i < seg; i++) { const p = [P(i / seg, 0), P((i + 1) / seg, 0), P((i + 1) / seg, 1), P(i / seg, 1)]; k.quad(...p.map(v => v[0]), C.w, p.map(v => v[1]), p.map(v => v[2]), kind); } };
/** 갓이 둘 있는 애자 */
const pin = (k, x, y, z = 0, c = C.por) => { if (k.lod === 2) { k.box(x - .045, x + .045, y, y + .15, z - .045, z + .045, c); return; } k.rod([x, y, z], [x, y + .05, z], .018, .018, 5, C.zincDk, false); k.rod([x, y + .05, z], [x, y + .09, z], .06, .045, 9, c); k.rod([x, y + .09, z], [x, y + .15, z], .05, .028, 9, c); };
/**
 * 전봇대 하나. o: tone 0~2, side 가로대를 길 쪽으로만(기본)·false면 가운데, trans 0|20|30|50 변압기, fins 방열날개, wrap·sleeve 광고 번호(-1 없음), tiger, riser, closure, guy, low 袖 광고 아래 끝
 */
export function pole90(k, o = {}) { // k가 KitLod면 멀리서 볼 때의 모양
  const { tone = 0, side = true, trans = 0, fins = true, wrap: wa = -1, sleeve = -1, tiger = false, riser = false, closure = false, guy = false, low = 4.5 } = o, Cn = C.conc[tone];
  k.rod([0, -.05, 0], [0, H, 0], R(0), R(H), 14, Cn, false); k.rod([0, H, 0], [0, H + .05, 0], R(H) + .006, .05, 12, C.cap);
  // 고압 가로대: 아연도금 각관, 길 쪽으로 치우쳐 단다
  { const x0 = side ? -.3 : -.75, x1 = side ? 1.35 : .75, y = 9.93, m = side ? 0 : -.55; k.box(x0, x1, y, y + .075, .1, .175, C.zinc); for (const [x] of ATT.hv) pin(k, x + m, y + .075, .137); k.rod([0, 9.3, .1], [side ? .8 : .5, y + .02, .14], .018, .018, 5, C.zinc); if (!side) k.rod([0, 9.3, .1], [-.5, y + .02, .14], .018, .018, 5, C.zinc); band(k, 9.28, .05); band(k, y + .01, .05); }
  // 저압: 세로 대에 넉 줄
  k.box(.3, .34, 7.24, 8.14, -.02, .02, C.zinc); for (const y of [7.42, 7.94]) { k.box(0, .32, y - .02, y + .02, -.025, .025, C.zinc); band(k, y - .025, .05); }
  for (const [x, y] of ATT.lv) k.rod([x, y - .035, 0], [x, y + .035, 0], .032, .032, 7, C.por);
  // 통신: 6.7m·6.4m 짧은 팔(0.4m 안)
  for (const [x, y] of ATT.com) { k.box(0, x + .03, y + .01, y + .05, -.02, .02, C.zinc); band(k, y, .06); k.rod([x, y + .02, 0], [x, y - .05, 0], .014, .014, 5, C.zincDk); }
  if (trans) {
    // 변압기: 앞면은 사진을 원통에 펴 바른 것. 앞이 길 쪽(+x), 양옆에 방열날개, 뚜껑 위에 갈색 사기 부싱 셋
    const z = -.52, B0 = 8.24, r = .25, q = (a, rr, y) => [Math.cos(a) * rr, y, z - Math.sin(a) * rr], nq = a => [Math.cos(a), 0, -Math.sin(a)], D = Math.PI / 180, yb = B0 + .09, yt = B0 + .68;
    const skin = (n, a0, a1, m) => { for (let i = 0; i < m; i++) { const s = i / m, e = (i + 1) / m, A = a0 + (a1 - a0) * s, B = a0 + (a1 - a0) * e, c = CELL[n]; k.quad(q(A, r, yb), q(B, r, yb), q(B, r, yt), q(A, r, yt), C.w, [nq(A), nq(B), nq(B), nq(A)], [Kit.at(c, s, 1), Kit.at(c, e, 1), Kit.at(c, e, 0), Kit.at(c, s, 0)], 11); } };
    const lo = k.lod | 0; skin('trf', -44 * D, 44 * D, [12, 5, 2][lo]); if (lo < 2) for (let i = 0; i < 8; i++) skin('trs', (44 + i * 34) * D, (78 + i * 34) * D, 2 - lo); else for (let i = 0; i < 4; i++) skin('trs', (44 + i * 68) * D, (112 + i * 68) * D, 1);
    k.rod([0, B0, z], [0, B0 + .02, z], r + .03, r + .03, 22, C.trDk); k.rod([0, B0 + .02, z], [0, yb, z], r + .004, r, 22, C.tr, false); k.rod([0, yt, z], [0, yt + .035, z], r, r + .004, 22, C.tr, false);
    k.rod([0, yt + .03, z], [0, yt + .055, z], r + .035, r + .035, 24, C.tr); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832; k.rod(q(a, r + .018, yt + .022), q(a, r + .018, yt + .07), .011, .011, 6, C.zincDk, 'b'); }
    if (fins && lo === 2) for (const s of [-1, 1]) { const e = [54, 86, 118].map(v => s * v * D), y0 = B0 + .13, y1 = B0 + .6, f = (a, b, r0, r1) => { const p = [q(a, r0, y0), q(b, r1, y0), q(b, r1, y1), q(a, r0, y1)]; k.quad(...(s > 0 ? p : p.reverse()), C.trDk); }; f(e[0], e[0], r, r + .055); f(e[0], e[1], r + .055, r + .055); f(e[1], e[2], r + .055, r + .055); f(e[2], e[2], r + .055, r); }
    if (fins && lo < 2) for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const a = s * (54 + i * 8) * D, c = CELL.fin, y0 = B0 + .13, y1 = B0 + .61, w = .0025, t = [-Math.sin(a) * w, 0, -Math.cos(a) * w], sh = (p, m) => [p[0] + t[0] * m, p[1], p[2] + t[2] * m], a0 = q(a, r - .004, y0), b0 = q(a, r + .062, y0 + .02), b1 = q(a, r + .062, y1 - .015), a1 = q(a, r - .004, y1), U = [Kit.at(c, 0, 1), Kit.at(c, 1, 1), Kit.at(c, 1, 0), Kit.at(c, 0, 0)], n1 = [-Math.sin(a), 0, -Math.cos(a)], n0 = n1.map(v => -v);
      k.quad(...[b0, a0, a1, b1].map(p => sh(p, 1)), C.w, [n1, n1, n1, n1], [U[1], U[0], U[3], U[2]], 11); k.quad(...[a0, b0, b1, a1].map(p => sh(p, -1)), C.w, [n0, n0, n0, n0], U, 11); if (!lo) k.quad(sh(b0, -1), sh(b0, 1), sh(b1, 1), sh(b1, -1), C.trDk); }
    for (const y of [B0 + .2, B0 + .56]) { k.box(-.05, .05, y - .03, y + .03, z + r, -.08, C.zinc); band(k, y - .03, .06); }
    for (const s of [-1, 1]) { k.rod(q(s * 1.9, r + .03, yt - .02), q(s * 1.9, r + .03, yt + .12), .014, .014, 7, C.zincDk); }
    // 부싱과 컷아웃 스위치 셋
    k.box(-.06, 1.06, 9.5, 9.56, -.16, -.1, C.zinc); band(k, 9.5, .06);
    [.3, .62, .94].forEach((x, i) => { const bx = [-.1, .02, .14][i], bz = z + [-.1, .08, -.1][i], y = yt + .055; if (lo) k.rod([bx, y, bz], [bx, y + .18, bz], .043, .032, 9, C.porBr); else for (let v = 0; v < 5; v++) { k.rod([bx, y + v * .034, bz], [bx, y + .012 + v * .034, bz], .026, .046 - v * .003, 10, C.porBr, false); k.rod([bx, y + .012 + v * .034, bz], [bx, y + .034 + v * .034, bz], .044 - v * .003, .026, 10, C.porBr, false); } const b = [bx, y + .215, bz]; k.rod([bx, y + .17, bz], b, .012, .009, 7, C.zinc);
      k.rod([x, 9.25, -.2], [x, 9.52, -.2], lo ? .055 : .045, lo ? .055 : .045, 9, C.por); if (!lo) for (let v = 0; v < 5; v++) k.rod([x, 9.27 + v * .046, -.2], [x, 9.285 + v * .046, -.2], .062, .054, 10, C.por); k.rod([x, 9.18, -.2], [x, 9.25, -.2], .03, .036, 7, C.black); sag(k, [x, 9.19, -.2], b, .08, .008, 7, 5); const h = ATT.hv[i]; sag(k, [x, 9.52, -.2], [h[0], h[1] - .06, .13], -.02, .008, 4, 5); });
    // 앞면 위쪽 저압 단자 넷 → 세로 대
    [-31, -10, 11, 31].forEach((a, i) => { const y = B0 + .575, p = q(a * D, r + .035, y - .02); k.rod(q(a * D, r - .005, y), q(a * D, r + .02, y - .006), .03, .024, 9, C.porBr); if (i < 3) sag(k, p, [.36, ATT.lv[2 - i][1], 0], .10, .014, 7, 6); });
  }
  // 발판 볼트: 1.8m 위부터 길을 따라 양쪽 번갈아
  for (let y = 2.1, i = 0; y < 9.2; y += .4, i++) { const s = i % 2 ? 1 : -1; if (trans && s < 0 && y > 8.1) continue; if (wa >= 0 && y < 3.25) continue; if (k.lod === 2) break; const a = [0, y, s * (R(y) - .01)], b = [0, y, s * (R(y) + .15)]; if (k.lod) { k.wc = C.bolt; k.wire(a, b, .010); } else k.rod(a, b, .009, .009, 4, C.bolt, 'b'); }
  for (const y of [4.1, 5.4, 6.1]) band(k, y, .02, C.zincDk, .004);
  // 광고: 巻(두 장 한 벌, 1.6~3.1m), 袖(1.2 x 0.45m)
  if (wa >= 0) { const t = .33 / 2 / (R(2.3) + .012); for (const m of [0, Math.PI]) wrap(k, 'wrap' + wa, m + .35 - t, m + .35 + t, 1.56, 3.06, .012, 9, 12); }
  if (sleeve >= 0) { const W = .462, H1 = 1.05, x0 = R(low) + .05, x1 = x0 + W, y0 = low, y1 = low + H1, z = .012, c = CELL['slv' + sleeve], U = [Kit.at(c, 0, 1), Kit.at(c, 1, 1), Kit.at(c, 1, 0), Kit.at(c, 0, 0)]; { const c = .065, L = [[x0 + c, y0], [x1 - c, y0], [x1, y0 + c], [x1, y1 - c], [x1 - c, y1], [x0 + c, y1], [x0, y1 - c], [x0, y0 + c]]; if (k.lod !== 2) L.forEach((a, i) => { const b = L[(i + 1) % 8]; k.quad([a[0], a[1], -z - .004], [b[0], b[1], -z - .004], [b[0], b[1], z + .004], [a[0], a[1], z + .004], C.white); }); if (!k.lod) for (const e of [z, -z]) k.tube([...L, L[0], L[1]].map(p => [p[0], p[1], e]), .007, 5, C.white, false); } k.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], C.w, null, U, 12); k.quad([x1, y0, -z], [x0, y0, -z], [x0, y1, -z], [x1, y1, -z], C.w, null, U, 12); for (const y of [y0 + .12, y1 - .12]) { k.rod([0, y, 0], [x0 + .03, y, 0], .012, .012, 6, C.zinc); band(k, y - .02, .04); for (const e of [x0 + .1, x1 - .1]) for (const s of [-1, 1]) k.rod([e, y, s * z], [e, y, s * (z + .006)], .008, .007, 6, C.zincDk); } k.rod([x0 + .012, y0 + .02, 0], [x0 + .012, y1 - .02, 0], .014, .014, 7, C.zinc); }
  if (tiger) { for (const m of [0, Math.PI]) wrap(k, 'tiger', m - Math.PI / 2, m + Math.PI / 2, .35, .95, .006, 8); }
  if (riser) { k.rod([-R(0) - .035, 0, .05], [-R(5) - .04, 5.6, .05], .03, .03, 8, C.pvc); for (const y of [.8, 2.4, 4, 5.4]) k.box(-R(y) - .075, -R(y) + .02, y, y + .03, .01, .09, C.zincDk); }
  if (closure) { const [x, y] = ATT.com[1]; k.at(x, y - .13, .95); k.rod([0, 0, -.27], [0, 0, .27], .075, .075, 10, C.black); for (const s of [-1, 1]) k.rod([0, 0, s * .27], [0, .04, s * .36], .05, .02, 8, C.black); for (const s of [-.18, .18]) k.box(-.012, .012, .06, .14, s - .012, s + .012, C.zincDk); k.pop(); }
  if (guy) { const a = [0, 7.1, .1], b = [0, 0, 2.6]; k.rod(a, b, .008, .008, 5, C.zinc, false); const t = q => a.map((v, i) => b[i] + (v - b[i]) * q); k.rod(t(.02), t(.28), .035, .035, 8, C.guy); band(k, 7.07, .06); }
  if (o.plain) return; const lo = k.lod | 0;
  // ── 눈높이의 읽을 거리: 관리표·공가표·올라가지 마시오·벽보·주의판 ──
  const hi = wa >= 0 ? 1.18 : 0; stick(k, 'tagB', .9, 2.18 + hi, .16, .052, 0, .003, 12, 4); stick(k, 'tagA', .9, 2.10 + hi, .16, .052, 0, .003, 12, 4); stick(k, 'tagC', 1.75, 2.12 + hi, .055, .117, 0, .003, 12, 2); stick(k, 'kensa', .2, 2.14 + hi, .06, .06, 0, .003, 12, 2);
  for (const [n, a, y, w, h, rot, kd] of ({ a: [['gomi', -1.2, 1.36, .30, .21, .03, 10], ['tape1', .35, 1.46, .17, .08, -.2, 10], ['keikoku', 1.65, 1.38, .22, .147, 0, 12], ['tape2', .2, 1.18, .16, .10, .3, 10]], b: [['hari', .1, 1.60, .30, .213, -.04, 10], ['chizu', -.05, 1.33, .25, .178, .05, 10], ['nokori', 1.55, 1.56, .22, .133, .02, 10], ['inu', 1.6, 1.30, .24, .161, 0, 12], ['maru', -1.45, 1.62, .13, .13, 0, 10], ['tape3', -1.35, 1.40, .16, .11, .1, 10], ['tape1', .2, 1.86, .15, .07, .15, 10]], c: [['hari_kin', .35, 1.40, .24, .16, 0, 12], ['hari2', 1.75, 1.42, .28, .203, .05, 10], ['tape2', -1.2, 1.45, .17, .107, -.3, 10]] }[o.post] || [])) stick(k, n, a, y, w, h, rot, n.startsWith('tape') ? .0055 : .004, kd);
  if (o.post === 'a') for (const e of [1.28, 1.44]) band(k, e, .006, C.zinc, .006);
  // 기둥에 바짝 붙어 내려오는 선과 클립, 감아 둔 여유 선, 접속 상자
  if (lo === 2) { k.wc = C.black; for (const [a, y0, y1] of [[2.5, 6.9, 9.3], [4.9, 5.2, 6.5]]) k.wire([Math.sin(a) * (R(y0) + .011), y0, Math.cos(a) * (R(y0) + .011)], [Math.sin(a) * (R(y1) + .011), y1, Math.cos(a) * (R(y1) + .011)], .022); }
  else { // 선 하나가 위에서 내려와 기둥 옆에서 세 바퀴 감기고(여유 선) 접속 상자 위로 들어간다. 가는 선 하나는 기둥을 돌아 상자로 간다
    const on = (a, y, r) => [Math.sin(a) * (R(y) + r), y, Math.cos(a) * (R(y) + r)], bx = z => [[-R(5) - .062, 5.30, z], [-R(5) - .07, 5.15, z]], r = .010, a0 = 4.38, top = 6.80, Rc = R(6.65), S = Math.sin(a0), K = Math.cos(a0), turn = lo ? 1 : 3, seg = lo ? 16 : 24, A = [on(2.5, 9.3, r), on(2.5, 7.02, r)];
    for (let i = 1; i <= 6; i++) { const t = i / 7; A.push(on(2.5 + 1.62 * t, 7.02 - .22 * Math.sin(t * 1.5708), r)); }
    for (let i = 0, n = turn * seg + seg / 4; i <= n; i++) { const w = i / seg, th = w * 6.28319, q = .15 + .009 * Math.sin(w * 2.3), x = q * Math.sin(th), y = top - q + q * Math.cos(th), d = Rc + r + .005 + .0185 * w + .004 * Math.sin(w * 5.1); A.push([S * d + K * x, y, K * d - S * x]); } // 고리는 위가 모이고 아래가 벌어진다
    A.push(on(4.98, 6.42, .040), on(4.97, 6.2, .013), on(4.95, 5.62, r), ...bx(.045)); k.tube(A, r, 5, C.black);
    const B = [on(2.75, 7.95, .008), on(2.75, 5.86, .008)]; for (let i = 1; i <= 7; i++) { const t = i / 7; B.push(on(2.75 + 1.62 * t, 5.86 - .30 * Math.sin(t * 1.5708), .008)); } B.push(...(lo ? bx(-.045) : Kit.bend([B[B.length - 1], ...bx(-.045)], 3).slice(1))); k.tube(B, .008, 5, C.black);
    for (const y of [top - .004, top - .296]) { k.at(S * (Rc - .004), y, K * (Rc - .004), a0); k.box(-.011, .011, -.012, .012, 0, .092, C.zincDk); k.pop(); }   // 고리를 기둥에 묶은 쇠
    for (const [a, q, ys] of [[2.5, r, [7.3, 7.85, 8.4, 8.95]], [2.75, .008, [6.15, 6.75, 7.35]], [4.96, r, [5.85]]]) for (const y of ys) { const c = on(a, y, q); k.box(c[0] - .02, c[0] + .02, y, y + .012, c[2] - .02, c[2] + .02, C.zincDk); }
  }
  k.at(-R(5) - .07, 5.02, 0, -Math.PI / 2); k.shell(.2, .3, .02, 2, [[.01, -.06], [0, -.05], [0, .05], [.01, .06]], C.box); k.decal(CELL.ban, .17, .1275, .0612); for (const [x, y] of [[-.08, .13], [.08, .13], [-.08, -.13], [.08, -.13]]) k.bolt(x, y, .06, .006, .004); if (!lo) for (const [x, r, e] of [[.05, .012, -.62], [-.05, .009, -.95]]) { const q = [[x, -.14, 0], [x, -.24, .004], [x * .7, -.32, -.03], [x * .5, -.38, -.055], [x * .5, e, -.052]]; k.tube([...Kit.bend(q.slice(0, 4), 2), q[4]], r, 6, C.black); k.box(x * .5 - .02, x * .5 + .02, e - .04, e, -.07, -.035, C.zincDk); } k.pop();
  // 쇠띠의 조임쇠, 가로대 볼트와 애자 밑 너트
  for (const y of [7.4, 7.93, 9.29, 6.42, 6.72, 4.1, 5.4]) { k.box(-.022, .022, y - .004, y + .044, -R(y) - .022, -R(y) - .004, C.zinc); k.rod([-.03, y + .02, -R(y) - .014], [.03, y + .02, -R(y) - .014], .006, .006, 4, C.zincDk); }
  for (const x of side ? [-.22, .16, .3, .9, 1.28] : [-.68, -.2, .2, .68]) k.bolt(x, 9.967, .175, .012, .01, C.zincDk);
}
/** 이웃 전봇대까지 선(길 방향으로 L만큼) */
export function span90(k, z0, z1, n = 14) {
  for (const [x, y] of ATT.hv) sag(k, [x, y, z0 + .137], [x, y, z1 + .137], .45, .009, n, 4); for (const [x, y] of ATT.lv) sag(k, [x + .035, y, z0], [x + .035, y, z1], .5, .011, n, 4);
  for (const [[x, y], r, s] of [[ATT.com[0], .02, .55], [ATT.com[1], .032, .65]]) sag(k, [x, y - .05, z0], [x, y - .05, z1], s, r, n, 5);
}
