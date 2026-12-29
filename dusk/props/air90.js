// 벽에 붙은 설비 둘째 묶음(2026-12-28, claude.ai의 Claude. 예오스가 하라고 한 날: 12-28 18:39): 에어컨 실외기와 배관(테이프 감은 관·덮개), 급탕기, 맨션 복도의 배관실 문, 우편함.
// 단위 m, 위는 +y, 벽에서 나오는 쪽이 +z(벽면이 z 0). 어느 방에 어떻게 놓는지는 buildings/kit/air.js와 lots/gear.js, 그리기는 props/lod90.js.
// 크기의 근거(2026-12-28에 확인, 조사/2026-12-28_벽의_설비.md)
//   실외기 폭 80 · 높이 55 · 안길이 30cm가 표준(ヨドバシ), 뒤로 5~10cm(シャープ·日立 설치 설명서). 관은 앞에서 봐서 오른쪽에 물린다
//   배관: 보통 공사는 테이프 감기(ダイキン), 덮개는 폭 75 × 두께 63mm(因幡 SD-77), 벽 구멍을 가리는 것 100 × 188mm(LDW-70)
//   급탕기: 폭 47 · 높이 60 · 안길이 24cm(20호, ノーリツ GT-2060), 급탕만 되는 것 35 × 52 × 17cm. 배기구의 밑이 바닥에서 1.8m쯤(パロマ 설치 설명서)
//   우편함: 폭 29 · 높이 39 · 안길이 10cm, 넣는 구멍 262 × 36mm
// 색: 재질 번호에 .25가 붙은 자리만 인스턴스 색으로 칠한다(kit90.js)
import { Kit, mat } from './kit90.js';
const T = m => mat([1, 1, 1], m + .25), PAINT = T(3), PLAS = T(5), DARK = mat('#17191a', 5), IN = mat('#0d0e0f', 5), GRILL = mat('#8f918c', 3), BLADE = mat('#5a5e5f', 5), HUB = mat('#7c807f', 3), COIL = mat('#5c6261', 2), GUARD = mat('#9a9d99', 3), SEAM = mat('#6f706b', 5), LABEL = mat('#e3e1d9', 4), INK = mat('#6a6a64', 4), RED = mat('#b5463a', 4), BLOCK = mat('#8d8b84', 5), ZINC = mat('#969b99', 2), HOSE = mat('#b9b4a4', 5), PUTTY = mat('#c2b9a3', 5), LAG = mat('#b7b3a6', 5), RUB = mat('#3b3d3c', 5), GASP = mat('#cbc7ba', 3), IVORY = mat('#d8d4c7', 3), KNOB = mat('#a9adac', 2);
const TAU = Math.PI * 2;
/** 앞에서 본 네모 한 장 */
const face = (k, x0, x1, y0, y1, z, c) => k.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], c);
/** 상자에서 벽 쪽 뒷면을 뺀 것 */
const slab = (k, x0, x1, y0, y1, z0, z1, c) => { face(k, x0, x1, y0, y1, z1, c); k.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], c); k.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], c); k.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], c); k.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], c); };
const P = (x, y, r, a, z) => [x + Math.cos(a) * r, y + Math.sin(a) * r, z];
/** 앞을 보는 둥근 판과 고리 */
const disc = (k, x, y, z, r, n, c) => { for (let i = 0; i < n; i++) k.tri([[x, y, z], P(x, y, r, i / n * TAU, z), P(x, y, r, (i + 1) / n * TAU, z)], c); };
const ring = (k, x, y, z, r0, r1, n, c) => { for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU; k.quad(P(x, y, r0, a, z), P(x, y, r1, a, z), P(x, y, r1, b, z), P(x, y, r0, b, z), c); } };
/** 둥근 구멍이 난 앞판. 네모의 귀를 지나는 각을 끼워서 귀가 잘리지 않는다 */
function holed(k, x0, x1, y0, y1, x, y, r, n, z, c) {
  const A = [...Array.from({ length: n }, (_, i) => i / n * TAU), ...[[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([p, q]) => (Math.atan2(q - y, p - x) + TAU) % TAU)].sort((p, q) => p - q), out = a => { const u = Math.cos(a), v = Math.sin(a), t = Math.min(u > 1e-9 ? (x1 - x) / u : u < -1e-9 ? (x0 - x) / u : 1e9, v > 1e-9 ? (y1 - y) / v : v < -1e-9 ? (y0 - y) / v : 1e9); return [x + u * t, y + v * t, z]; };
  for (let i = 0; i < A.length; i++) { const a = A[i], b = A[(i + 1) % A.length] + (i + 1 === A.length ? TAU : 0); if (b - a > 1e-6) k.quad(P(x, y, r, a, z), out(a), out(b), P(x, y, r, b, z), c); }
}

/** 실외기의 크기. AX: 관의 축에서 몸통 가운데까지, TOP: 관이 휘기 시작하는 높이 */
export const AC = { W: .78, H: .54, D: .285, AX: .49, TOP: .62, Z: .085 };
/** 실외기. y 0이 땅(또는 발코니 바닥). hung: 벽에 박은 받침에 건 것(y 0이 받침의 윗면).
 *  앞면은 네모 한 장이고 둥근 바람구멍·철망·날개는 셰이더가 그린다(props/kit90.js 재질 번호 8. 2026-12-28, 예오스: 실외기는 철망 텍스처로 하는 게 맞지? 리소스 아껴야 된다. 전에는 철망의 고리와 살까지 모델이라 한 대에 650면이었다) */
const FAN = { x: -.112, r: .204 };
function unit(k, hung) {
  const L = k.lod | 0, { W, H, D } = AC, z0 = hung ? .06 : AC.Z, z1 = z0 + D, y0 = hung ? .004 : .075, y1 = y0 + H, x0 = -W / 2, x1 = W / 2, b = .014, cy = y0 + H * .5;
  const front = (a, c, z) => k.quad([a, y0, z], [c, y0, z], [c, y1, z], [a, y1, z], [1, 1, 1], null, [[a, y0], [c, y0], [c, y1], [a, y1]].map(([x, y]) => [(x - FAN.x) / FAN.r, (y - cy) / FAN.r]), 8.25);
  for (const x of [-.26, .26]) if (hung) { if (L < 2) { slab(k, x - .02, x + .02, -.34, .07, 0, .005, ZINC); k.box(x - .02, x + .02, -.004, 0, .005, z1 + .03, ZINC); if (!L) k.rod([x, -.3, .004], [x, -.03, z1 - .08], .008, .008, 4, ZINC, false); } } // ㄱ자 쇠와 버팀쇠
    else if (L < 2) slab(k, x - .045, x + .045, 0, y0, z0 - .035, z1 + .04, BLOCK); // 받침돌
  if (L === 2) { slab(k, x0, x1, y0, y1, z0, z1 - .002, PAINT); front(x0, x1, z1); return; }
  const S = [[x0, z0], [x0, z1 - b], [x0 + b, z1], [x1 - b, z1], [x1, z1 - b], [x1, z0]], q = (i, j) => { const [ax, az] = S[i], [bx, bz] = S[j]; k.quad([ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az], PAINT); }; q(0, 1); q(1, 2); q(3, 4); q(4, 5); // 옆면과 앞의 두 모서리
  for (let i = 1; i + 1 < S.length; i++) { k.tri([[S[0][0], y1, S[0][1]], [S[i][0], y1, S[i][1]], [S[i + 1][0], y1, S[i + 1][1]]], PAINT); if (hung) k.tri([[S[0][0], y0, S[0][1]], [S[i + 1][0], y0, S[i + 1][1]], [S[i][0], y0, S[i][1]]], COIL); }
  k.quad([x0 - .0015, y0 + .03, z0 + .004], [x0 - .0015, y0 + .03, z1 - .07], [x0 - .0015, y1 - .035, z1 - .07], [x0 - .0015, y1 - .035, z0 + .004], COIL); // 왼쪽 옆: 바람이 드는 얇은 날개판
  { const c0 = y0 + .045, c1 = y0 + .245, a = z0 + .09, e = z0 + .225, x = x1 + .046; k.quad([x, c0, e], [x, c0, a], [x, c1, a], [x, c1, e], PAINT); k.quad([x1, c0, e], [x, c0, e], [x, c1, e], [x1, c1, e], PAINT); k.quad([x1, c1, e], [x, c1, e], [x, c1, a], [x1, c1, a], PAINT); } // 오른쪽: 관이 물리는 자리의 덮개
  front(x0 + b, x1 - b, z1); if (L) return;
  for (let i = 0; i < 5; i++) { const y = y0 + .08 + i * .09; k.quad([x0 - .004, y, z0 + .004], [x0 - .004, y, z1 - .066], [x0 - .004, y + .005, z1 - .066], [x0 - .004, y + .005, z0 + .004], GUARD); }
  face(k, .199, .202, y0 + .004, y1 - .004, z1 + .0006, SEAM); face(k, .226, .352, y1 - .1, y1 - .05, z1 + .0008, LABEL); // 점검 판의 틈, 이름표
}
/** 실외기에 물리는 관의 아래쪽. x 0이 벽을 타고 내려온 관의 축, y 0이 실외기의 바닥: 벽에서 앞으로 휘어 나와 왼쪽의 덮개로 들어간다. 물 빠지는 호스는 바닥으로 */
function pend(k) {
  const L = k.lod | 0; if (L === 2) return; const m = L ? 1 : 2;
  k.tube(Kit.bend([[0, AC.TOP + .02, .036], [0, .47, .045], [-.004, .34, .12], [-.018, .245, .2], [-.05, .222, .235], [-.075, .22, .24]], m), .027, L ? 5 : 7, PLAS, false);
  if (!L) k.tube(Kit.bend([[.02, .6, .052], [.03, .32, .1], [.036, .09, .115], [.044, .012, .15], [.052, .009, .25], [.03, .009, .36]], 1), .0085, 4, HOSE, 'b');
}
/** 벽을 타는 관 1m(세로로 늘여 쓴다). 밑이 y 0 */
const ptape = k => k.rod([0, 0, .036], [0, 1, .036], .028, .028, 9, PLAS, false);
/** 관이 벽 속으로 드는 자리: 굽은 관과 빗물을 막은 퍼티. y 0이 구멍 */
function ptop(k) { const L = k.lod | 0; if (L === 2) return; k.tube(Kit.bend([[0, -.12, .036], [0, -.05, .037], [0, -.012, .024], [0, .004, -.008]], L ? 1 : 2), .028, L ? 5 : 7, PLAS, false); const n = L ? 6 : 8; for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU; k.quad(P(0, 0, .05, a, 0), P(0, 0, .05, b, 0), P(0, 0, .026, b, .018), P(0, 0, .026, a, .018), PUTTY); } }
/** 덮개 1m(세로로 늘여 쓴다). 앞 모서리를 접은 납작한 통. 밑은 막혔다(관이 나오는 자리) */
function pduct(k) { const S = [[-.0375, 0], [-.0375, .05], [-.0255, .063], [.0255, .063], [.0375, .05], [.0375, 0]]; for (let i = 0; i + 1 < S.length; i++) k.quad([S[i][0], 0, S[i][1]], [S[i + 1][0], 0, S[i + 1][1]], [S[i + 1][0], 1, S[i + 1][1]], [S[i][0], 1, S[i][1]], PLAS); for (let i = 1; i + 1 < S.length; i++) k.tri([[S[0][0], 0, S[0][1]], [S[i + 1][0], 0, S[i + 1][1]], [S[i][0], 0, S[i][1]]], PLAS); }
/** 벽 구멍을 가리는 덮개. y 0이 구멍, 밑에서 덮개가 이어진다 */
function pcap(k) { const w = .05, B = [[-.115, 0], [-.115, .066], [.02, .0675], [.055, .05], [.073, 0]]; for (let i = 0; i + 1 < B.length; i++) k.quad([-w, B[i][0], B[i][1]], [w, B[i][0], B[i][1]], [w, B[i + 1][0], B[i + 1][1]], [-w, B[i + 1][0], B[i + 1][1]], PLAS); for (const s of [-1, 1]) for (let i = 1; i + 1 < B.length; i++) { const t = [[s * w, ...B[0]], [s * w, ...B[i]], [s * w, ...B[i + 1]]]; k.tri(s < 0 ? t : t.reverse(), PLAS); } }

/** 급탕기의 크기: 폭·높이·안길이, 배기구의 밑이 바닥판에서 얼마나 위인가 */
export const HEAT = { W: .47, H: .6, D: .24, EX: .462 };
/** 벽걸이 급탕기. y 0이 밑판. 급탕만 되는 작은 것은 줄여서 쓴다 */
function heat(k) {
  const L = k.lod | 0, { W, H, D, EX } = HEAT, z0 = .01, z1 = z0 + D, w = W / 2; if (L === 2) { k.box(-w, w, 0, H, z0, z1, PAINT); face(k, -.1, .1, EX, EX + .08, z1 + .004, DARK); return; }
  k.at(0, H / 2, 0); k.shell(W, H, .018, L ? 1 : 3, [[0, z0], [0, z1 - .014], [.012, z1]], PAINT); k.pop();
  slab(k, -.105, .105, EX - .012, EX + .092, z1, z1 + .02, PAINT); face(k, -.093, .093, EX, EX + .08, z1 + .0206, IN); if (L) return; // 배기구
  for (const y of [.02, .043, .066]) k.quad([-.093, EX + y - .006, z1 + .0212], [.093, EX + y - .006, z1 + .0212], [.093, EX + y + .002, z1 + .028], [-.093, EX + y + .002, z1 + .028], GRILL); for (const x of [-.047, 0, .047]) face(k, x - .0015, x + .0015, EX, EX + .08, z1 + .0285, GRILL);
  face(k, -w + .02, w - .02, .405, .4075, z1 + .0006, SEAM); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const x = s * (w + .0008), y = .17 + i * .026, a = [x, y, z0 + .05], b = [x, y, z1 - .05], c = [x, y + .008, z1 - .05], d = [x, y + .008, z0 + .05]; s > 0 ? k.quad(b, a, d, c, DARK) : k.quad(a, b, c, d, DARK); } // 앞판의 틈, 옆의 바람 구멍
  face(k, -.2, -.135, .075, .165, z1 + .0008, LABEL); face(k, -.196, -.139, .143, .16, z1 + .0014, RED); for (const y of [.085, .098, .111, .124]) face(k, -.194, -.143, y, y + .004, z1 + .0014, INK); face(k, .1, .2, .1, .15, z1 + .0008, LABEL); for (const y of [.112, .124, .136]) face(k, .107, .19, y, y + .003, z1 + .0014, INK); for (const [x, y] of [[-.21, .02], [.21, .02], [-.21, H - .02], [.21, H - .02]]) k.bolt(x, y, z1 - .002, .006, .004, KNOB);
}
const HP = [[-.15, .011, GASP], [-.066, .021, LAG], [.004, .021, LAG], [.082, .017, RUB], [.142, .017, RUB]];
/** 급탕기 밑의 관 1m: 땅까지 내려간다. 세로로 늘여 쓴다. 밑이 y 0. 욕조를 데우는 것은 다섯(가스·물·더운물·욕조 둘), 급탕만 되는 것은 셋 */
const hpipe = n => k => { for (const [x, r, c] of HP.slice(0, n)) k.rod([x, 0, .12], [x, 1, .12], r, r, 8, c, false); };
/** 위층에서는 30cm 밑에서 벽 속으로 든다. y 0이 급탕기의 밑판 */
function hbend(k) { const L = k.lod | 0; if (L === 2) return; for (const [x, r, c] of HP.slice(0, 3)) k.tube(Kit.bend([[x, .004, .12], [x, -.13, .12], [x, -.225, .095], [x, -.27, .04], [x, -.275, -.01]], 1), r, L ? 4 : 6, c, false); }
/** 맨션 복도의 배관실(PS) 문: 두 집 사이. 위쪽에 급탕기의 앞판이 드러나고(標準設置) 그 밑에 계량기를 보는 작은 창. y 0이 복도 바닥 */
function psd(k) {
  const L = k.lod | 0, w = .3; slab(k, -w, w, .06, 2.0, 0, .016, PAINT); if (L === 2) { face(k, -.17, .17, 1.36, 1.88, .02, IVORY); return; }
  slab(k, -.178, .178, 1.34, 1.88, .016, .034, IVORY); slab(k, -.085, .085, 1.765, 1.835, .034, .05, IVORY); face(k, -.077, .077, 1.772, 1.828, .0506, IN); if (L) return; // 급탕기 앞판과 배기구
  for (const y of [1.786, 1.8, 1.814]) face(k, -.077, .077, y - .002, y + .002, .052, GRILL); for (const [a, b, c, d] of [[-w + .014, w - .014, .075, .0775], [-w + .014, w - .014, 1.2825, 1.285], [-w + .014, -w + .0165, .075, 1.285], [w - .0165, w - .014, .075, 1.285]]) face(k, a, b, c, d, .0166, SEAM); face(k, w - .06, w - .03, .7, .8, .0168, KNOB); face(k, w - .052, w - .038, .745, .785, .0174, SEAM); face(k, -.06, .06, 1.06, 1.16, .0168, DARK); // 문의 틈, 누르는 손잡이, 계량기를 보는 창
}

/** 우편함 하나(벽걸이). y 0이 밑. 위 뚜껑이 앞으로 기울었고 그 밑이 넣는 구멍 */
export const BOX = { W: .27, H: .37, D: .105 };
function mbox(k) {
  const L = k.lod | 0, { W, H, D } = BOX, w = W / 2, B = [[0, 0], [0, D], [H - .055, D], [H - .05, D + .012], [H - .012, D + .004], [H, D - .03], [H, 0]]; // [높이, 벽에서]
  if (L === 2) { k.box(-w, w, 0, H, 0, D, PAINT); return; } for (let i = 1; i + 1 < B.length; i++) k.quad([-w, ...B[i]], [w, ...B[i]], [w, ...B[i + 1]], [-w, ...B[i + 1]], PAINT); k.quad([-w, 0, 0], [w, 0, 0], [w, 0, D], [-w, 0, D], PAINT);
  for (const s of [-1, 1]) for (let i = 1; i + 1 < B.length; i++) { const t = [[s * w, ...B[0]], [s * w, ...B[i]], [s * w, ...B[i + 1]]]; k.tri(s < 0 ? t : t.reverse(), PAINT); }
  face(k, -w + .012, w - .012, H - .083, H - .0575, D + .0008, IN); if (L) return; // 넣는 구멍
  for (const [a, b, c, d] of [[-w + .014, w - .014, .02, .022], [-w + .014, w - .014, .262, .264], [-w + .014, -w + .016, .02, .264], [w - .016, w - .014, .02, .264]]) face(k, a, b, c, d, D + .0008, SEAM); k.rod([w - .035, .14, D], [w - .035, .14, D + .014], .009, .008, 8, KNOB, 'b'); face(k, -.055, .055, .2, .235, D + .001, LABEL); // 꺼내는 문, 손잡이, 이름표
}
/** 블록담에 박은 우편 구멍(口金): 가운데가 y 0 */
function mslot(k) { const L = k.lod | 0, w = .18, h = .06; slab(k, -w, w, -h, h, 0, .008, PAINT); if (L === 2) return; face(k, -w + .022, w - .022, -h + .02, h - .02, .0086, SEAM); slab(k, -w + .026, w - .026, -h + .026, h - .022, .008, .0125, PAINT); if (!L) k.rod([-w + .03, h - .021, .013], [w - .03, h - .021, .013], .0035, .0035, 5, KNOB, false); }

export const AIR = { acu: k => unit(k, false), acuH: k => unit(k, true), pend, ptape, ptop, pduct, pcap, heat, hpipe: hpipe(5), hpipe3: hpipe(3), hbend, psd, mbox, mslot };
/** 그림자를 안 드리우는 것 */
export const AIR_NOCAST = ['pend', 'ptape', 'ptop', 'pduct', 'pcap', 'hpipe', 'hpipe3', 'hbend', 'psd', 'mslot'];
/** 화소를 따질 때의 크기(m) */
export const AIR_SEEN = { acu: .3, acuH: .3, pend: .12, ptape: .15, ptop: .08, pduct: .17, pcap: .12, heat: .3, hpipe: .13, hpipe3: .11, hbend: .13, psd: .32, mbox: .18, mslot: .12 };
/** 칠 [색, 몫]. 몫은 Claude가 정했다(세어 본 자료를 못 찾음) */
export const AC_C = [['#cdc8ba', 5], ['#d6d3c8', 3], ['#bfbab0', 2]], TAPE_C = [['#cbc4b2', 6], ['#b9b4a6', 2], ['#d8d4c8', 2]], DUCT_C = [['#d4ccb8', 5], ['#d9d8d2', 2], ['#6a574a', 2], ['#5b5e60', 1]], HEAT_C = [['#d3cfc2', 5], ['#dcdad2', 3], ['#b9b7af', 1]], BOX_C = [['#b9bdbd', 4], ['#b23a2c', 3], ['#e2dfd6', 2], ['#4b5a4c', 1], ['#5a4537', 1]];
