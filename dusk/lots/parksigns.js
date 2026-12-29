// 「빈 땅」 간판(2026-12-13 밤, 예오스: 빈터·주차장 손보기. 간판 글자는 전부 우리 글꼴로).
// 월극 주차장·코인파킹·빈터의 간판과 칸 번호판은 글이 정해져 있어서, 도시 전체가 그림 한 장(PARK_AT × PARK_AT)을 같이 쓴다.
// 가게 간판(buildings/signs.js)의 그림에 넣지 않은 까닭: 구획마다 간판이 늘면 가게 간판 그림이 작아지거나 한 장이 더 생긴다.
// 글꼴은 가게 간판과 같은 Dela Gothic One(SignDela, 위 글자가 다 들어 있는 것을 확인했다). 밤낮 밝기는 가게 간판과 같은 값(SIGN_U)을 따른다.
// 모양·색·글은 Claude가 정했다. 코인파킹 간판은 노란 바탕에 흰 동그라미의 남색 P(특정 회사의 모양은 따르지 않았다).
import THREE from '../../src/three.js';
import { W } from '../../src/util.js';
import { plainSign } from '../fx/signlight.js';
import { sheetData } from '../city/pack.js';
import { sheetCanvas } from '../fx/smalltex.js';

const AT = 1024;
// 칸: [x, y, w, h](그림 안의 픽셀). 번호판 1~16은 64 × 48씩 아래 두 줄
export const CELLS = {
  coinP: [0, 0, 256, 320], pay: [256, 0, 128, 256], uri: [384, 0, 320, 192], getsu: [0, 320, 560, 210], getsuAki: [0, 540, 560, 260],
  // 공사장 가림막의 안내판(2026-12-28, claude.ai의 Claude): 「建築計画のお知らせ」는 90 × 90cm 이상에 붉은 괘선이고 아래 끝이 땅에서 1m쯤(요코하마시 중고층 건축물 조례 안내 https://www.city.yokohama.lg.jp/business/bunyabetsu/kenchiku/tetsuduki/jorei/chukosojorei/jorei.files/0130_20260821.pdf).
  // 「建設業の許可票」는 40 × 40cm(2011-12-27에 25 × 35cm로 줄기 전의 규정 https://www.mlit.go.jp/report/press/totikensangyo13_hh_000142.html), 「労災保険関係成立票」는 25 × 35cm. 색과 배치, 절하는 사람 그림은 Claude가 정했다
  plan: [704, 0, 320, 320], kyoka: [576, 330, 160, 160], rosai: [744, 330, 168, 120], kakunin: [744, 460, 168, 120], onegai: [576, 500, 150, 382], anzen: [736, 590, 288, 72], deiri: [736, 672, 288, 96], tachi: [736, 778, 180, 120],
};
for (let i = 1; i <= 16; i++) CELLS['n' + i] = [((i - 1) % 8) * 72, 820 + Math.floor((i - 1) / 8) * 56, 64, 48];

const font = px => `${px}px SignDela, sans-serif`;
function word(g, s, color, cx, cy, w, h) { // 글 한 줄을 칸 [가운데, 폭, 높이]에 맞춘다(실제 잉크 영역으로 가운데를 잡는다)
  g.save(); g.font = font(100); g.fillStyle = color;
  const m = g.measureText(s), tw = (m.actualBoundingBoxLeft + m.actualBoundingBoxRight) || 1, th = (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) || 1, k = Math.min(w / tw, h / th);
  g.translate(cx, cy); g.scale(k, k); g.fillText(s, (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2, (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2); g.restore();
}
const F9 = '"Yu Gothic","Hiragino Sans","Noto Sans JP","Meiryo",sans-serif', K9 = '#22252a';
/** 공사장의 안내판들. 작은 글은 줄로 갈음한다(가까이 가도 1cm 글자라 읽히지 않는다) */
function site(g, box) {
  const small = (s, x, y, w, px, c = K9) => { g.fillStyle = c; g.textAlign = 'left'; g.textBaseline = 'middle'; g.font = `700 ${px}px ${F9}`; g.fillText(s, x, y, w); g.textAlign = 'start'; g.textBaseline = 'alphabetic'; };
  /** 손으로 쓴 값: 짧은 획의 줄 */
  const hand = (x, y, w, h, k) => { const f = j => { const s = Math.sin(j * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); }; g.fillStyle = 'rgba(34,37,42,.72)'; for (let q = 0, i = 0; q < w - h; i++) { const n = h * (0.72 + 0.3 * f(i)), m = 2 + Math.floor(3 * f(i + 50)); for (let j = 0; j < m; j++) g.fillRect(x + q + n * 0.2 * f(i * 9 + j), y - h * 0.42 + (h * 0.8 * (j + 0.3 * f(i * 7 + j))) / m, n * (0.45 + 0.4 * f(i * 5 + j)), 1.5); g.fillRect(x + q + n * (0.12 + 0.5 * f(i + 90)), y - h * 0.44, 1.5, h * (0.5 + 0.38 * f(i + 30))); if (f(i + 70) > 0.5) g.fillRect(x + q + n * 0.72, y - h * 0.3, 1.5, h * 0.66); q += n + (f(i + 110) > 0.84 ? h : 1.6); } };
  { // 建築計画のお知らせ: 흰 판, 붉은 괘선
    const [x, y, w, h] = CELLS.plan, R = '#c23a34'; box('#f4f3ee', x, y, w, h); word(g, '建築計画のお知らせ', K9, x + w / 2, y + 27, 236, 25);
    const T = [['建築物の名称', 0.8], ['建築敷地の地名地番', 0.72], ['用途', 0.36], ['敷地面積', 0.3], ['建築面積', 0.3], ['延べ面積', 0.3], ['構造', 0.46], ['階数・高さ', 0.5], ['着工予定', 0.42], ['完了予定', 0.42], ['建築主', 0.74], ['設計者', 0.7], ['工事施工者', 0.74]], y0 = y + 50, rh = (h - 58) / T.length, x1 = x + 112;
    g.strokeStyle = R; g.lineWidth = 1.6; g.strokeRect(x + 8, y0, w - 16, rh * T.length); g.beginPath(); g.moveTo(x1, y0); g.lineTo(x1, y0 + rh * T.length); for (let i = 1; i < T.length; i++) { g.moveTo(x + 8, y0 + rh * i); g.lineTo(x + w - 8, y0 + rh * i); } g.stroke();
    T.forEach(([a, f], i) => { small(a, x + 13, y0 + rh * (i + 0.53), 94, 11.5); hand(x1 + 8, y0 + rh * (i + 0.5), (w - 128) * f, 11, i); }); }
  for (const [k, t, L, tw] of [['kyoka', '建設業の許可票', ['商号又は名称', '代表者の氏名', '主任技術者の氏名', '一般・特定の別', '許可を受けた建設業', '許可番号', '許可年月日'], 128], ['rosai', '労災保険関係成立票', ['保険関係成立年月日', '労働保険番号', '事業の期間', '事業主の住所氏名', '注文者の氏名'], 140], ['kakunin', '建築基準法による確認済', ['確認年月日番号', '建築主の氏名', '設計者の氏名', '工事施工者の氏名', '工事現場管理者'], 150]]) {
    const [x, y, w, h] = CELLS[k]; box('#f2f1eb', x, y, w, h); word(g, t, K9, x + w / 2, y + 14, tw, 14); const y0 = y + 25, rh = (h - 30) / L.length, x1 = x + 68; g.strokeStyle = '#4a4e55'; g.lineWidth = 1; g.strokeRect(x + 4, y0, w - 8, rh * L.length); g.beginPath(); g.moveTo(x1, y0); g.lineTo(x1, y0 + rh * L.length); for (let i = 1; i < L.length; i++) { g.moveTo(x + 4, y0 + rh * i); g.lineTo(x + w - 4, y0 + rh * i); } g.stroke(); L.forEach((a, i) => { small(a, x + 7, y0 + rh * (i + 0.54), 58, 7.5); hand(x1 + 5, y0 + rh * (i + 0.5), (w - 80) * (0.5 + 0.1 * ((i * 3) % 5)), 8, i + tw); }); }
  { // 「ご迷惑をおかけします」: 안전모를 쓰고 고개 숙인 사람(간단한 그림, 새로 그림)
    const [x, y, w, h] = CELLS.onegai, X = x + w / 2, BL = '#1f5fa8'; box('#f4f3ee', x, y, w, h); g.strokeStyle = BL; g.lineWidth = 5; g.strokeRect(x + 5, y + 5, w - 10, h - 10); word(g, 'お願い', '#c8262c', X, y + 34, 100, 30);
    const oval = (cx, cy, rx, ry, c, a0 = 0, a1 = 7) => { g.fillStyle = c; g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, a0, a1); g.fill(); };
    oval(X, y + 172, 47, 34, '#3f74ad', Math.PI, 2 * Math.PI); g.fillStyle = '#3f74ad'; g.fillRect(X - 47, y + 171, 94, 24); g.fillRect(X - 34, y + 194, 68, 22); oval(X - 40, y + 200, 9, 11, '#e9bd96'); oval(X + 40, y + 200, 9, 11, '#e9bd96'); // 몸과 두 손
    oval(X, y + 130, 27, 29, '#e9bd96'); oval(X, y + 114, 33, 30, '#f0bb22', Math.PI, 2 * Math.PI); g.fillStyle = '#f0bb22'; g.fillRect(X - 38, y + 111, 76, 9); g.fillStyle = '#2c8a4a'; g.fillRect(X - 3.5, y + 90, 7, 19); g.fillRect(X - 9.5, y + 96, 19, 7); // 얼굴과 안전모
    g.strokeStyle = K9; g.lineWidth = 2.6; for (const s of [-1, 1]) { g.beginPath(); g.arc(X + s * 11, y + 131, 5, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); } g.beginPath(); g.moveTo(X - 6, y + 147); g.lineTo(X + 6, y + 147); g.stroke();
    word(g, '工事中', K9, X, y + 244, 92, 30); word(g, 'ご迷惑を', BL, X, y + 283, 112, 24); word(g, 'おかけします', BL, X, y + 313, 122, 22); word(g, 'ご協力お願いします', K9, X, y + 348, 126, 14); }
  { const [x, y, w, h] = CELLS.anzen, G = '#1f8a4c'; box('#f4f3ee', x, y, w, h); word(g, '安全', G, x + 72, y + h / 2, 108, 50); word(g, '第一', G, x + w - 72, y + h / 2, 108, 50); g.fillStyle = G; g.fillRect(x + w / 2 - 6, y + 17, 12, 38); g.fillRect(x + w / 2 - 19, y + 30, 38, 12); }
  { const [x, y, w, h] = CELLS.deiri; box('#f1c21b', x, y, w, h); g.strokeStyle = K9; g.lineWidth = 5; g.strokeRect(x + 5, y + 5, w - 10, h - 10); word(g, '車両出入口', K9, x + w * 0.38, y + h / 2, w * 0.6, 44); word(g, '注意', '#c8262c', x + w * 0.84, y + h / 2, w * 0.22, 36); }
  { const [x, y, w, h] = CELLS.tachi; box('#f4f3ee', x, y, w, h); box('#c8262c', x, y, w, 44); word(g, '立入禁止', '#ffffff', x + w / 2, y + 23, 142, 30); word(g, '関係者以外の', K9, x + w / 2, y + 66, 132, 21); word(g, '立入りを禁じます', K9, x + w / 2, y + 96, 146, 18); }
}
function paint(g) {
  const box = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  g.fillStyle = '#20242c'; g.fillRect(0, 0, AT, AT);
  { // 코인파킹: 노란 바탕, 흰 동그라미의 남색 P, 아래에 「24H」와 요금, 맨 아래 「空」 등
    const [x, y, w, h] = CELLS.coinP; box('#f2b61c', x, y, w, h); box('#1d2a52', x, y, w, 8); box('#1d2a52', x, y + h - 8, w, 8);
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x + w / 2, y + 104, 82, 0, 2 * Math.PI); g.fill();
    word(g, 'P', '#1d2a52', x + w / 2, y + 106, 110, 116);
    word(g, '24H', '#1d2a52', x + w / 2, y + 212, 150, 36);
    word(g, '30分 200円', '#1d2a52', x + w / 2, y + 252, 200, 28);
    box('#1d2a52', x + 78, y + 272, 100, 38); word(g, '空', '#5be38a', x + w / 2, y + 291, 30, 30);
  }
  { // 정산기 앞판: 「精算機」 띠, 밝은 화면, 동전·지폐 구멍
    const [x, y, w, h] = CELLS.pay; box('#d9dcdf', x, y, w, h); box('#1d2a52', x, y, w, 44); word(g, '精算機', '#ffffff', x + w / 2, y + 22, 96, 26);
    box('#0d1a24', x + 14, y + 60, w - 28, 74); box('#7fd8ff', x + 20, y + 66, w - 40, 62); word(g, '0円', '#0d2a3a', x + w / 2, y + 97, 56, 24);
    box('#2a2d31', x + 24, y + 150, 34, 10); box('#2a2d31', x + 70, y + 146, 34, 18); box('#3a3e44', x + 30, y + 190, w - 60, 40);
  }
  { // 売地: 흰 판, 빨간 「売地」, 남색 「現地」
    const [x, y, w, h] = CELLS.uri; box('#f3f1ea', x, y, w, h); box('#c8262c', x, y, w, 10); word(g, '売地', '#c8262c', x + w / 2, y + 86, 220, 104); word(g, '現地', '#1d2a52', x + w / 2, y + 158, 90, 30);
  }
  for (const [k, aki] of [['getsu', false], ['getsuAki', true]]) { // 월극 주차장: 흰 판, 남색 「月極駐車場」, 「契約者以外駐車禁止」, 가끔 빨간 「空きあり」
    const [x, y, w, h] = CELLS[k]; box('#f3f1ea', x, y, w, h); box('#1d2a52', x, y, w, 8); box('#1d2a52', x, y + h - 8, w, 8);
    word(g, '月極駐車場', '#1d2a52', x + w / 2, y + 82, 500, 100);
    word(g, '契約者以外駐車禁止', '#c8262c', x + w / 2, y + 168, 400, 34);
    if (aki) { box('#c8262c', x + 120, y + 198, w - 240, 50); word(g, '空きあり', '#ffffff', x + w / 2, y + 223, 200, 36); }
  }
  site(g, box);
  for (let i = 1; i <= 16; i++) { const [x, y, w, h] = CELLS['n' + i]; box('#f3f1ea', x, y, w, h); box('#1d2a52', x, y, w, 4); word(g, String(i), '#1d2a52', x + w / 2, y + 27, i > 9 ? 44 : 26, 32); }
}
let tex = null, mat = null;
export function parkMaterial() {
  if (mat) return mat;
  const [canvas, g] = sheetCanvas(AT, AT); paint(g);
  tex = new THREE.Texture(canvas); tex.needsUpdate = true; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.minFilter = THREE.LinearMipmapLinearFilter; // CanvasTexture가 아니다: 구획을 지울 때 같이 지우지 않게(city.js remove)
  mat = new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, fog: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
  // 가게 간판과 같이: 켜진 간판(꼭짓점 밝기 0.3 넘음)은 낮에 둘레 밝기만큼, 꺼진 간판은 둘레 밝기를 따른다
  return plainSign(mat);
}
/** 간판 그림 면을 모으는 통. face()로 놓고 mesh()로 메시를 만든다 */
export class ParkSigns {
  constructor() { this.p = []; this.uv = []; this.c = []; this.count = 0; }
  /** a → b: 보는 사람에게 왼쪽 → 오른쪽(2D). y0~y1 높이. cell: CELLS의 이름. lit: 밤에 빛나는 간판 */
  face(a, b, y0, y1, cell, lit = false) {
    const [x, y, w, h] = CELLS[cell], u0 = (x + 0.5) / AT, u1 = (x + w - 0.5) / AT, v0 = 1 - (y + h - 0.5) / AT, v1 = 1 - (y + 0.5) / AT, k = lit ? 1.25 : 0.21;
    for (const [p, z, s, t] of [[a, y0, u0, v0], [b, y0, u1, v0], [b, y1, u1, v1], [a, y0, u0, v0], [b, y1, u1, v1], [a, y1, u0, v1]]) { this.p.push(...W(p, z)); this.uv.push(s, t); this.c.push(k, k, k); }
    this.count++;
  }
  /** 가운데 c에서 바깥 방향 n(보는 사람 쪽)을 보는 폭 w의 면. 앞으로 off만큼 띄운다 */
  board(c, n, w, y0, y1, cell, lit = false, off = 0.006) {
    const r = [-n[1], n[0]], o = [c[0] + n[0] * off, c[1] + n[1] * off];
    this.face([o[0] - r[0] * w / 2, o[1] - r[1] * w / 2], [o[0] + r[0] * w / 2, o[1] + r[1] * w / 2], y0, y1, cell, lit);
  }
  data(o) { return sheetData(this, o); }
}
