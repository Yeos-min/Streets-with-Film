// 「가게 안」 1층 가게·편의점 유리 너머의 방 (작업명세_초저녁거리.md "가게 안").
// 방식(interior mapping): 유리 뒤에 상자 방(양 끝 옆벽, 천장, 바닥, 안쪽 벽)이 있다고 치고, 보는 방향의 광선이 어디에 먼저 닿는지 셰이더가 계산한다.
// 방 안에는 깊이가 다른 판(앞·가운데·안쪽 벽) 몇 장을 세운다. 판 그림은 이 파일이 Canvas2D로 그린다(사진·이미지 파일·실제 상품·상표 없음, 사람 없음).
// 걸어가면 판마다 깊이가 달라서 서로 다르게 움직인다(앞이 빨리, 안쪽이 느리게). 판 그림은 밉맵으로 거리에 따라 부드럽게 뭉개진다.
// 가게 폭은 street.lights의 shop·konbini 항목에서 가져온다(rules.js가 빛 선을 유리 양 끝에서 0.3m 안으로, 0.6m 바깥에 둔다).
// 종류는 가게 열쇠(aux 1~2)의 64단계 i로 정한다: shopKind(key). 바닥에 비친 빛의 색·밝기(floor.js shopLook의 pal·bright)는 그대로 둔다.
// 수치는 전부 Claude가 잡은 것이다(예오스가 정한 값 아님).
import THREE from '../../src/three.js';
import { once } from '../../src/util.js';
import { ROOM_IMGS, ROOM_PHOTOS, PHOTO_W } from './roomimgs.js';

export const ROOM_KINDS = ['찻집', '레코드점', '서점', '옷가게', '식당', '전파상', '편의점'];
/** 가게 열쇠(aux 1~2) → 종류 번호 0~5. 셰이더와 같은 식. 편의점(aux 2~3)은 6. */
export function shopKind(key) {
  if (key >= 2) return 6;
  const x = (key - 1) * 64, i = Math.floor(x); if (x - i < 0.35) return 11 + (i % 2); /* 시장 가게(생선·고기·반찬·쌀)와 꽃집(홀수. 2026-12-29): 소수 자리가 0.2 */ if (x - i > 0.65) return 7 + (Math.floor(i / 6) % 4); // 사진 판(roomimgs.js ROOM_PHOTOS): 소수 자리가 0.8이면. i % 6은 그대로 빛 색
  return (i + Math.floor(i / 6) + 5) % 6; // 빛 색(i % 6)과 겹치지 않게 엇갈린다. +5: 시작 자리 앞 가게(i 42)가 전처럼 찻집으로 남게
}

// ── 판 그림 ──
const SW = 1024, SH = 384, HM = 3.0; // 판 한 장: 가로 SW px = 한 주기 P m, 세로 SH px = 3 m
const WOOD = { dk: '#3a2316', md: '#6a4128', lt: '#a5733f', pale: '#c49a64' };
const JACKET = ['#d4553b', '#e6b03c', '#3b7ea6', '#e6dcc4', '#2f5d50', '#c2588a', '#f0e0ae', '#203654', '#df7a44', '#7db6ae', '#b13a3a', '#f0c69e', '#5b4a8a', '#9cbf5a'];
const BOOK = ['#6b2a2a', '#2e3f5c', '#4f5a32', '#c9b48a', '#8a5a2b', '#3a3a3a', '#a3442f', '#d6cfb8', '#55406a', '#2f5a5a', '#b08a3a', '#7a6a58'];
const CLOTH = ['#2d3a5a', '#c8b89a', '#7a2e2e', '#e6e0d4', '#3f5a46', '#d49a5a', '#5a5a62', '#b56a7a', '#1f2a3a', '#9ab0c8', '#e0c070', '#6a4a7a'];
const GOODS = ['#e04a3a', '#f2c23a', '#3a9a5a', '#3a6ad0', '#f4f2ea', '#f08a3a', '#e86a9a', '#8a3a2a', '#5ab0d0', '#2a2a2a', '#c8d84a'];

function rngOf(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const pick = (r, a) => a[Math.floor(r() * a.length) % a.length];
const rr = (r, a, b) => a + (b - a) * r();

/** 미터 단위로 그리는 붓. glow가 참이면 빛 그림만, 거짓이면 색 그림만 그린다(같은 코드를 두 번 돌려 위치가 맞는다). */
class Pen {
  constructor(ctx, glow) { this.c = ctx; this.glow = glow; }
  _f(c) { this.c.fillStyle = c; }
  rect(x0, y0, x1, y1, c) { if (this.glow) return; this._f(c); this.c.fillRect(x0, y0, x1 - x0, y1 - y0); }
  poly(pts, c) { if (this.glow) return; this._path(pts); this._f(c); this.c.fill(); }
  ell(x, y, rx, ry, c, rot = 0) { if (this.glow) return; this.c.beginPath(); this.c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); this._f(c); this.c.fill(); }
  line(x0, y0, x1, y1, w, c) { if (this.glow) return; this.c.beginPath(); this.c.moveTo(x0, y0); this.c.lineTo(x1, y1); this.c.lineWidth = w; this.c.strokeStyle = c; this.c.stroke(); }
  ring(x, y, r, w, c) { if (this.glow) return; this.c.beginPath(); this.c.arc(x, y, r, 0, Math.PI * 2); this.c.lineWidth = w; this.c.strokeStyle = c; this.c.stroke(); }
  rrect(x0, y0, x1, y1, rad, c) { if (this.glow) return; this.c.beginPath(); this.c.roundRect(x0, y0, x1 - x0, y1 - y0, rad); this._f(c); this.c.fill(); }
  /** 빛 그림(빛나는 부분): 갓, 브라운관 화면, 부엌, 냉장고 */
  grect(x0, y0, x1, y1, c) { if (!this.glow) return; this._f(c); this.c.fillRect(x0, y0, x1 - x0, y1 - y0); }
  grrect(x0, y0, x1, y1, rad, c) { if (!this.glow) return; this.c.beginPath(); this.c.roundRect(x0, y0, x1 - x0, y1 - y0, rad); this._f(c); this.c.fill(); }
  gpoly(pts, c) { if (!this.glow) return; this._path(pts); this._f(c); this.c.fill(); }
  gell(x, y, rx, ry, c) { if (!this.glow) return; this.c.beginPath(); this.c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); this._f(c); this.c.fill(); }
  _path(pts) { this.c.beginPath(); this.c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) this.c.lineTo(pts[i][0], pts[i][1]); this.c.closePath(); }
  /** 점(x, y)을 중심으로 a 라디안 돌려서 그린다 */
  rot(x, y, a, fn) { this.c.save(); this.c.translate(x, y); this.c.rotate(a); fn(); this.c.restore(); }
}

// ── 종류별 판 ── (P: 판 한 주기 m. 주기마다 반복되므로 판 끝에 걸친 것은 양쪽에 같이 그려진다)
// 찻집: 등받이 의자와 작은 탁자(앞), 카운터·높은 의자·매단 등(가운데), 컵 선반·나무 벽(안쪽)
function cafeFront(g, r, P) {
  const velvet = pick(r, ['#6e2626', '#2e4a3c', '#7a5a2a', '#5a2a3e']);
  for (let x = rr(r, 0.6, 1.4); x < P - 0.6; x += rr(r, 2.6, 3.6)) {
    g.rect(x - 0.03, 0.03, x + 0.03, 0.71, WOOD.dk); g.ell(x, 0.03, 0.2, 0.03, WOOD.dk);
    g.rect(x - 0.36, 0.7, x + 0.36, 0.75, WOOD.md); g.rect(x - 0.36, 0.745, x + 0.36, 0.755, WOOD.lt);
    if (r() < 0.8) { const cx = x + rr(r, -0.2, 0.2); g.rect(cx - 0.07, 0.755, cx + 0.07, 0.765, '#e6dfd2'); g.rect(cx - 0.04, 0.765, cx + 0.04, 0.83, '#efe8da'); g.ring(cx + 0.055, 0.8, 0.018, 0.008, '#efe8da'); }
    for (const dir of [-1, 1]) { // 탁자 양쪽 의자(옆모습): 등받이는 탁자 반대쪽
      const cx = x + dir * 0.62, bx = cx + dir * 0.2;
      g.rect(cx - 0.2, 0.02, cx - 0.17, 0.45, WOOD.dk); g.rect(cx + 0.17, 0.02, cx + 0.2, 0.45, WOOD.dk);
      g.rect(cx - 0.22, 0.43, cx + 0.22, 0.5, velvet); g.rect(cx - 0.22, 0.43, cx + 0.22, 0.45, WOOD.dk);
      g.rect(bx - 0.03, 0.43, bx + 0.03, 1.0, WOOD.dk); g.rrect(Math.min(bx, bx - dir * 0.07), 0.55, Math.max(bx, bx - dir * 0.07), 0.95, 0.02, velvet);
    }
  }
}
function cafeMid(g, r, P) {
  const x0 = rr(r, 0.3, 0.9), x1 = P - rr(r, 0.6, 1.4);
  g.rect(x0, 0, x1, 1.0, '#4a2c1a');
  for (let x = x0 + 0.5; x < x1 - 0.2; x += 0.6) g.rect(x, 0.08, x + 0.02, 0.92, '#3a2014');
  g.rect(x0 - 0.04, 0.99, x1 + 0.04, 1.05, WOOD.lt); g.rect(x0, 0, x1, 0.06, '#24140c');
  for (let x = x0 + 0.4; x < x1 - 0.3; x += rr(r, 0.55, 0.9)) { // 카운터 위 병·컵·유리 커피 기구
    const k = r();
    if (k < 0.3) { g.rect(x - 0.04, 1.05, x + 0.04, 1.12, '#efe8da'); }
    else if (k < 0.55) { g.rect(x - 0.012, 1.05, x + 0.012, 1.32, '#4a3a2a'); g.ell(x, 1.16, 0.06, 0.07, '#c9b89a'); g.ell(x, 1.36, 0.05, 0.05, '#d8ccb0'); }
    else if (k < 0.75) { g.rect(x - 0.05, 1.05, x + 0.05, 1.25, pick(r, ['#2a3a2a', '#5a2a1a', '#c8b070'])); }
  }
  for (let x = x0 + 0.35; x < x1 - 0.2; x += rr(r, 0.7, 0.95)) { // 높은 의자
    g.rect(x - 0.02, 0, x + 0.02, 0.72, '#2a1a10'); g.rect(x - 0.12, 0.02, x + 0.12, 0.04, '#2a1a10');
    g.rect(x - 0.17, 0.25, x + 0.17, 0.27, '#2a1a10'); g.rrect(x - 0.19, 0.7, x + 0.19, 0.77, 0.03, '#6e2626');
  }
  for (let x = rr(r, 0.5, 1.2); x < P; x += rr(r, 1.4, 1.9)) { // 매단 등
    const yb = rr(r, 1.92, 2.08);
    g.line(x, 3.0, x, yb + 0.2, 0.012, '#1e140c');
    const shade = [[x - 0.05, yb + 0.2], [x + 0.05, yb + 0.2], [x + 0.18, yb], [x - 0.18, yb]];
    g.poly(shade, '#b47a34'); g.ell(x, yb - 0.02, 0.08, 0.08, '#f0d8a8');
    g.gpoly(shade, '#8a5a2a'); g.gell(x, yb - 0.02, 0.09, 0.09, '#fff0d0'); g.gell(x, yb, 0.17, 0.04, '#ffd8a0');
  }
}
function cafeBack(g, r, P) {
  g.rect(0, 0, P, HM, '#c8a27a'); g.rect(0, 0, P, 1.0, '#4a2c1a'); g.rect(0, 0.98, P, 1.04, WOOD.md);
  for (let x = 0.3; x < P; x += 0.9) g.rect(x, 0.1, x + 0.6, 0.88, '#43281a');
  const s0 = rr(r, 0.3, 1.0), s1 = s0 + rr(r, 3.2, 4.4);
  for (const y of [1.36, 1.72, 2.08]) {
    g.rect(s0, y - 0.03, s1, y, '#5a3820');
    for (let x = s0 + 0.08; x < s1 - 0.1; x += rr(r, 0.12, 0.22)) {
      if (r() < 0.2) continue;
      const c = pick(r, ['#ebe4d6', '#d8d0c0', '#c9d3dc', '#b8653a', '#e6dcc0', '#4a6a8a']);
      g.rect(x, y, x + 0.075, y + 0.075, c); g.ring(x + 0.09, y + 0.04, 0.015, 0.007, c);
    }
  }
  const fx = s1 + rr(r, 0.6, 1.4); // 이름 없는 그림 액자
  if (fx + 1.1 < P) { g.rect(fx, 1.35, fx + 1.1, 2.25, '#2a180e'); g.rect(fx + 0.06, 1.41, fx + 1.04, 2.19, '#c8a870'); g.ell(fx + 0.6, 1.85, 0.2, 0.2, '#c8603a'); g.rect(fx + 0.06, 1.41, fx + 1.04, 1.6, '#6a7a5a'); }
}
// 레코드점: 레코드가 비스듬히 기댄 통(앞·가운데), 벽에 건 네모난 재킷(안쪽)
function jacket(g, x, y, s, r, a) {
  const c0 = pick(r, JACKET), c1 = pick(r, JACKET), k = Math.floor(r() * 5);
  g.rot(x, y, a, () => {
    const h = s / 2;
    g.rect(-h, -h, h, h, c0);
    if (k === 0) g.ell(0, 0, s * 0.3, s * 0.3, c1);
    else if (k === 1) g.poly([[-h, -h], [h, h], [h, -h]], c1);
    else if (k === 2) { for (let i = 0; i < 3; i++) g.rect(-h, -h + s * (0.15 + i * 0.25), h, -h + s * (0.25 + i * 0.25), c1); }
    else if (k === 3) { g.ell(0, 0, s * 0.38, s * 0.38, c1); g.ell(0, 0, s * 0.22, s * 0.22, c0); }
    else g.rect(-h, -h, 0, h, c1);
  });
}
function recordBins(g, r, P) {
  for (let x = rr(r, 0.3, 0.8); x < P - 0.8; x += rr(r, 0.45, 0.9)) {
    const w = rr(r, 1.1, 1.5), x1 = Math.min(x + w, P + 0.4), lean = r() < 0.5 ? -1 : 1;
    for (let rx = x + 0.2; rx < x1 - 0.12; rx += rr(r, 0.16, 0.3)) // 통 안 레코드: 위 끝이 테두리 위로 나와 비스듬히 기댄다
      jacket(g, rx, 0.86, 0.31, r, lean * rr(r, 0.3, 0.55));
    g.rect(x, 0.12, x1, 0.83, pick(r, ['#2b2622', '#4a3020', '#1e2226']));
    g.rect(x - 0.02, 0.8, x1 + 0.02, 0.86, '#5a4636'); g.rect(x + 0.06, 0, x + 0.1, 0.12, '#1a1714'); g.rect(x1 - 0.1, 0, x1 - 0.06, 0.12, '#1a1714');
    for (let t = x + 0.3; t < x1 - 0.2; t += rr(r, 0.3, 0.5)) g.rect(t, 0.86, t + 0.07, 0.92, '#d8d0bc'); // 칸 표(글자 없음)
    if (r() < 0.35) jacket(g, x1 + 0.2, 0.17, 0.31, r, 0.18); // 바닥에 기댄 한 장
    x = x1;
  }
}
function recordBack(g, r, P) {
  g.rect(0, 0, P, HM, '#6a5848'); g.rect(0, 0, P, 1.1, '#3a302a');
  for (const y of [0.1, 0.6]) { g.rect(0, y + 0.45, P, y + 0.48, '#4a3a2e'); for (let x = 0.05; x < P - 0.02; x += rr(r, 0.008, 0.016)) g.rect(x, y + 0.08, x + 0.006, y + 0.44, pick(r, ['#1a1a1a', '#3a2a28', '#5a4a40', '#2a3040', '#6a5a4a'])); }
  for (let x = rr(r, 0.1, 0.5); x < P - 0.3; x += 0.37) {
    if (r() < 0.12) { x += 0.4; continue; }
    for (const y of [1.48, 1.85, 2.22, 2.59]) if (r() < 0.85) jacket(g, x + 0.155, y, 0.31, r, 0);
  }
}
// 서점: 낮은 책 더미(앞), 서가(가운데), 천장까지 닿는 책장(안쪽)
function spines(g, r, x0, x1, y0, hMax) {
  for (let x = x0; x < x1 - 0.02;) {
    const w = rr(r, 0.018, 0.05), h = hMax * rr(r, 0.65, 0.98);
    if (r() < 0.06) { x += rr(r, 0.04, 0.12); continue; }
    g.rect(x, y0, Math.min(x + w, x1), y0 + h, pick(r, BOOK)); if (r() < 0.3) g.rect(x, y0 + h * 0.8, Math.min(x + w, x1), y0 + h * 0.84, '#d8c890');
    x += w + 0.002;
  }
}
function pile(g, r, x, y, n) {
  let yy = y;
  for (let i = 0; i < n; i++) { const w = rr(r, 0.18, 0.28), t = rr(r, 0.025, 0.05), dx = rr(r, -0.02, 0.02); g.rect(x - w / 2 + dx, yy, x + w / 2 + dx, yy + t, pick(r, BOOK)); g.rect(x - w / 2 + dx, yy + t - 0.004, x + w / 2 + dx, yy + t, '#e6dcc4'); yy += t; }
}
function bookFront(g, r, P) {
  for (let x = rr(r, 0.4, 1.0); x < P - 1.2; x += rr(r, 0.9, 1.6)) {
    const w = rr(r, 1.4, 2.0);
    g.rect(x + 0.05, 0, x + 0.09, 0.7, WOOD.dk); g.rect(x + w - 0.09, 0, x + w - 0.05, 0.7, WOOD.dk); g.rect(x, 0.66, x + w, 0.72, WOOD.md);
    for (let px = x + 0.2; px < x + w - 0.15; px += rr(r, 0.3, 0.42)) pile(g, r, px, 0.72, 2 + Math.floor(r() * 6));
    x += w;
    if (r() < 0.6) pile(g, r, x + 0.35, 0, 4 + Math.floor(r() * 8));
  }
}
function bookMid(g, r, P) {
  for (let x = rr(r, 0.2, 0.8); x < P - 1.0; x += rr(r, 1.0, 1.6)) {
    const w = rr(r, 1.4, 2.0), H = rr(r, 1.55, 1.75);
    g.rect(x, 0, x + w, H, '#2a1a10'); g.rect(x - 0.03, 0, x, H + 0.02, WOOD.md); g.rect(x + w, 0, x + w + 0.03, H + 0.02, WOOD.md); g.rect(x - 0.03, H, x + w + 0.03, H + 0.03, WOOD.md);
    for (let y = 0.06; y < H - 0.2; y += 0.34) { g.rect(x, y - 0.02, x + w, y, WOOD.md); spines(g, r, x + 0.01, x + w - 0.01, y, 0.29); }
    x += w;
  }
}
function bookBack(g, r, P) {
  g.rect(0, 0, P, HM, '#4a3020');
  for (let x = 0; x < P; x += 0.92) {
    g.rect(x, 0, x + 0.03, HM, WOOD.md);
    for (let y = 0.08; y < 2.85; y += 0.36) { g.rect(x, y - 0.025, x + 0.92, y, WOOD.md); spines(g, r, x + 0.04, x + 0.9, y, 0.3); }
  }
}
// 옷가게: 마네킹·낮은 진열대(앞), 옷걸이 봉(가운데), 거울·접은 옷 선반(안쪽)
function mannequin(g, r, x) {
  const top = pick(r, CLOTH), pants = pick(r, ['#2d3a5a', '#1f2a3a', '#c8b89a', '#5a5a62', '#3a3028']), skin = '#d6d0c8';
  g.ell(x, 0.02, 0.2, 0.025, '#2a2a2a'); g.rect(x - 0.01, 0.02, x + 0.01, 0.15, '#8a8a8a');
  g.poly([[x - 0.13, 0.15], [x - 0.02, 0.15], [x - 0.01, 0.98], [x - 0.15, 0.98]], pants); g.poly([[x + 0.02, 0.15], [x + 0.13, 0.15], [x + 0.15, 0.98], [x + 0.01, 0.98]], pants);
  g.poly([[x - 0.17, 0.92], [x + 0.17, 0.92], [x + 0.22, 1.4], [x + 0.12, 1.46], [x - 0.12, 1.46], [x - 0.22, 1.4]], top);
  g.rect(x - 0.27, 0.95, x - 0.19, 1.4, top); g.rect(x + 0.19, 0.95, x + 0.27, 1.4, top);
  g.rect(x - 0.035, 1.46, x + 0.035, 1.53, skin); g.ell(x, 1.63, 0.085, 0.11, skin);
}
function clothFront(g, r, P) {
  const xm = rr(r, 0.6, 1.8); mannequin(g, r, xm);
  if (r() < 0.5) mannequin(g, r, xm + rr(r, 0.7, 0.9));
  const tx = xm + rr(r, 2.0, 2.6), tw = rr(r, 1.2, 1.8); // 낮은 진열대 위 접은 옷
  if (tx + tw < P - 0.3) {
    g.rect(tx, 0, tx + tw, 0.7, '#e2dcd2'); g.rect(tx, 0.68, tx + tw, 0.72, WOOD.lt);
    for (let x = tx + 0.12; x < tx + tw - 0.3; x += rr(r, 0.36, 0.46)) { let y = 0.72; const c = pick(r, CLOTH); for (let i = 0, n = 2 + Math.floor(r() * 4); i < n; i++) { g.rect(x, y, x + 0.3, y + 0.05, c); g.rect(x, y + 0.045, x + 0.3, y + 0.05, '#00000033'); y += 0.05; } }
  }
}
function clothMid(g, r, P) {
  for (let x = rr(r, 0.2, 0.8); x < P - 1.0; x += rr(r, 0.7, 1.4)) {
    const w = rr(r, 1.6, 2.4), H = pick(r, [1.5, 1.55, 1.2]), set = [pick(r, CLOTH), pick(r, CLOTH), pick(r, CLOTH)];
    g.rect(x, 0, x + 0.025, H + 0.04, '#9a9a98'); g.rect(x + w - 0.025, 0, x + w, H + 0.04, '#9a9a98'); g.rect(x - 0.1, 0, x + 0.12, 0.02, '#7a7a78'); g.rect(x + w - 0.12, 0, x + w + 0.1, 0.02, '#7a7a78');
    g.rect(x, H, x + w, H + 0.025, '#b4b4b0');
    for (let cx = x + 0.08; cx < x + w - 0.08; cx += rr(r, 0.045, 0.085)) { // 옆으로 걸린 옷: 좁은 세로 판
      const c = pick(r, set), L = H > 1.3 ? rr(r, 0.6, 1.05) : rr(r, 0.45, 0.7), d = rr(r, 0.04, 0.07);
      g.line(cx, H + 0.025, cx, H - 0.04, 0.006, '#c8c8c4'); g.rect(cx - d / 2, H - 0.04 - L, cx + d / 2, H - 0.03, c); g.rect(cx - d / 2, H - 0.06, cx + d / 2, H - 0.03, '#00000022');
    }
    x += w;
  }
}
function clothBack(g, r, P) {
  g.rect(0, 0, P, HM, '#cfc6b8'); g.rect(0, 0, P, 0.1, '#5a5048');
  const mx = rr(r, 0.4, 1.2); // 거울
  g.rect(mx, 0.1, mx + 0.8, 2.15, '#2a2a2a'); g.rect(mx + 0.04, 0.14, mx + 0.76, 2.11, '#8a949e');
  g.poly([[mx + 0.04, 1.2], [mx + 0.76, 1.9], [mx + 0.76, 2.11], [mx + 0.55, 2.11], [mx + 0.04, 1.6]], '#aeb6be'); g.rect(mx + 0.04, 0.14, mx + 0.76, 0.6, '#6e7680');
  const s0 = mx + rr(r, 1.2, 1.6), s1 = s0 + rr(r, 2.4, 3.2);
  for (const y of [1.15, 1.55, 1.95]) { g.rect(s0, y - 0.03, s1, y, WOOD.lt); for (let x = s0 + 0.06; x < s1 - 0.32; x += rr(r, 0.38, 0.5)) { let yy = y; const c = pick(r, CLOTH); for (let i = 0, n = 2 + Math.floor(r() * 4); i < n; i++) { g.rect(x, yy, x + 0.3, yy + 0.055, c); g.rect(x, yy + 0.05, x + 0.3, yy + 0.055, '#00000030'); yy += 0.055; } } }
  const hx = s1 + rr(r, 0.5, 0.9); // 벽 봉에 앞을 보고 걸린 셔츠
  if (hx + 1.5 < P) { g.rect(hx, 1.92, hx + 1.6, 1.94, '#8a8a88'); for (let x = hx + 0.25; x < hx + 1.5; x += 0.48) { const c = pick(r, CLOTH); g.poly([[x - 0.12, 1.9], [x + 0.12, 1.9], [x + 0.2, 1.8], [x + 0.17, 1.15], [x - 0.17, 1.15], [x - 0.2, 1.8]], c); } }
}
// 식당: 노렌(앞), 카운터와 둥근 의자(가운데), 밝은 부엌·글자 없는 나무 차림표(안쪽)
function dinerFront(g, r, P) {
  const x0 = rr(r, 0.5, 2.0), w = rr(r, 1.1, 1.5), y1 = rr(r, 2.48, 2.56), y0 = y1 - rr(r, 0.55, 0.75), c = pick(r, ['#2a4070', '#8a2a26', '#c4b89c', '#c4b89c', '#40583e']), n = 3 + Math.floor(r() * 2);
  g.rect(x0 - 0.05, y1, x0 + w + 0.05, y1 + 0.03, '#3a2a1a');
  for (let i = 0; i < n; i++) { const a = x0 + (w * i) / n + 0.012, b = x0 + (w * (i + 1)) / n - 0.012; g.rect(a, y0, b, y1, c); g.rect(a, y0, b, y0 + 0.03, '#00000030'); }
  g.ell(x0 + w / 2, y0 + (y1 - y0) * 0.55, 0.1, 0.1, c === '#c4b89c' ? '#7a2424' : '#c4b89c');
}
function dinerMid(g, r, P) {
  g.rect(0, 0, P, 1.0, '#5a3a22'); for (let x = 0.4; x < P; x += 0.9) g.rect(x, 0.05, x + 0.02, 0.95, '#43291a');
  g.rect(0, 0.99, P, 1.06, '#b08050'); g.rect(0, 1.06, P, 1.22, '#4a3020'); g.rect(0, 1.21, P, 1.25, '#b08050');
  for (let x = rr(r, 0.2, 0.6); x < P - 0.1; x += rr(r, 0.35, 0.7)) { const k = r(); if (k < 0.4) g.poly([[x - 0.07, 1.25], [x + 0.07, 1.25], [x + 0.08, 1.31], [x - 0.08, 1.31]], '#e8e0d0'); else if (k < 0.6) g.rect(x - 0.015, 1.25, x + 0.015, 1.38, '#2a1a12'); }
  for (let x = rr(r, 0.25, 0.5); x < P - 0.1; x += 0.62) { g.rect(x - 0.02, 0, x + 0.02, 0.68, '#8a8a88'); g.rect(x - 0.15, 0.02, x + 0.15, 0.04, '#6a6a68'); g.rrect(x - 0.17, 0.66, x + 0.17, 0.74, 0.03, '#8a2a22'); }
}
function dinerBack(g, r, P) {
  g.rect(0, 0, P, HM, '#3a2a20'); g.rect(0, 0, P, 1.05, '#2a2420');
  const k0 = 0.3, k1 = P - 0.3; // 부엌 구멍: 밝은 타일 벽, 그 앞에 냄비·선반 실루엣
  g.rect(k0, 1.05, k1, 2.08, '#e8ddc8'); for (let y = 1.15; y < 2.05; y += 0.15) g.rect(k0, y, k1, y + 0.006, '#c8bca8');
  g.grect(k0, 1.05, k1, 2.08, '#6a5e50');
  for (let x = k0 + 0.3; x < k1 - 0.4; x += rr(r, 0.5, 1.1)) { const w = rr(r, 0.22, 0.38), h = rr(r, 0.14, 0.3); g.rect(x, 1.05, x + w, 1.05 + h, pick(r, ['#5a5a58', '#3a3a38', '#8a8a86'])); g.grect(x, 1.05, x + w, 1.05 + h, '#5a5048'); }
  for (let x = k0 + 0.5; x < k1 - 1.0; x += rr(r, 1.8, 2.8)) { g.rect(x, 1.62, x + 0.9, 1.65, '#6a6a68'); g.grect(x, 1.62, x + 0.9, 1.65, '#403830'); for (let bx = x + 0.05; bx < x + 0.85; bx += 0.14) { g.poly([[bx, 1.65], [bx + 0.11, 1.65], [bx + 0.12, 1.72], [bx - 0.01, 1.72]], '#f0ece4'); } }
  g.rect(0, 1.86, P, 2.12, '#9a9a98'); g.grect(0, 1.86, P, 2.12, '#000000'); // 후드
  g.rect(0, 2.18, P, 2.22, '#24140c');
  for (let x = 0.15; x < P - 0.1; x += 0.115) { if (r() < 0.08) continue; g.rect(x, 2.24, x + 0.095, 2.74, r() < 0.8 ? '#e8d8b0' : '#c8a070'); } // 글자 없는 나무 차림표
}
// 전파상: 라디오·카세트 상자(앞), 켜진 브라운관 텔레비전 더미(가운데), 상자 선반·구멍판(안쪽)
function radio(g, r, x, y) {
  const w = rr(r, 0.3, 0.46), h = rr(r, 0.16, 0.26), c = pick(r, ['#b8b4ac', '#2a2a2a', '#a08868', '#c8c0b0', '#6a2a22']);
  g.rrect(x, y, x + w, y + h, 0.02, c); g.ell(x + w * 0.27, y + h * 0.45, h * 0.32, h * 0.32, '#00000055'); g.rect(x + w * 0.55, y + h * 0.5, x + w * 0.92, y + h * 0.72, '#e8e0c8');
  g.ell(x + w * 0.65, y + h * 0.25, 0.018, 0.018, '#1a1a1a'); g.ell(x + w * 0.82, y + h * 0.25, 0.018, 0.018, '#1a1a1a'); g.rect(x + w * 0.2, y + h, x + w * 0.24, y + h + 0.08, '#8a8a8a');
  return w;
}
function crt(g, r, x, y, w, h, lit) {
  const body = pick(r, ['#3a3a38', '#5a3a22', '#c8c0b0', '#2a2a2a', '#8a8680']), scr = pick(r, ['#8fb8ff', '#a8e4cc', '#ffd29a', '#e6eeff', '#b8a4ff', '#ffb0a0']);
  g.rrect(x, y, x + w, y + h, 0.03, body);
  const sx0 = x + w * 0.08, sx1 = x + w * (lit > 1 ? 0.92 : 0.74), sy0 = y + h * 0.12, sy1 = y + h * 0.88;
  g.rrect(sx0, sy0, sx1, sy1, 0.04, '#141a20');
  if (lit) { g.grrect(sx0, sy0, sx1, sy1, 0.04, scr); g.grrect(sx0, sy0, sx1, (sy0 + sy1) / 2, 0.04, '#ffffff22'); }
  if (lit < 2) { g.ell(x + w * 0.86, y + h * 0.7, 0.02, 0.02, '#1a1a1a'); g.ell(x + w * 0.86, y + h * 0.5, 0.02, 0.02, '#1a1a1a'); }
}
function radioFront(g, r, P) {
  for (let x = rr(r, 0.3, 0.8); x < P - 1.2; x += rr(r, 0.6, 1.2)) {
    const w = rr(r, 1.6, 2.4);
    g.rect(x, 0, x + w, 0.72, '#3a3632'); g.rect(x - 0.02, 0.72, x + w + 0.02, 0.76, '#5a544c'); g.rect(x + 0.05, 0.36, x + w - 0.05, 0.38, '#2a2622');
    for (let px = x + 0.06; px < x + w - 0.4;) {
      const k = r();
      if (k < 0.5) px += radio(g, r, px, 0.76) + rr(r, 0.04, 0.12);
      else if (k < 0.75) { let y = 0.76; for (let i = 0, n = 2 + Math.floor(r() * 5); i < n; i++) { g.rect(px, y, px + 0.11, y + 0.07, pick(r, ['#e8e0cc', '#2a2a2a', '#d84a3a', '#3a6ad0', '#f2c23a'])); g.rect(px + 0.02, y + 0.02, px + 0.09, y + 0.05, '#00000040'); y += 0.072; } px += 0.16; }
      else { crt(g, r, px, 0.76, 0.36, 0.3, 1); px += 0.42; }
    }
    for (let px = x + 0.1; px < x + w - 0.3; px += rr(r, 0.35, 0.6)) if (r() < 0.6) radio(g, r, px, 0.4);
    x += w;
  }
}
function radioMid(g, r, P) {
  for (let x = rr(r, 0.2, 0.6); x < P - 1.0; x += rr(r, 0.8, 1.4)) {
    const cols = 2 + Math.floor(r() * 3); let cx = x;
    g.rect(x, 0, x + cols * 0.62 + 0.05, 0.45, '#2a2724');
    for (let c = 0; c < cols; c++) {
      let y = 0.45; const w = rr(r, 0.5, 0.6);
      for (let k = 0, n = 2 + Math.floor(r() * 2); k < n; k++) { const h = rr(r, 0.4, 0.48); crt(g, r, cx + (0.6 - w) / 2, y, w, h, r() < 0.78 ? 1 + Math.floor(r() * 2) : 0); y += h + 0.01; }
      cx += 0.62;
    }
    x = cx;
  }
}
function radioBack(g, r, P) {
  g.rect(0, 0, P, HM, '#7a6e5e');
  for (let y = 1.0; y < 2.2; y += 0.55) {
    g.rect(0, y - 0.03, P, y, '#3a342e');
    for (let x = rr(r, 0, 0.3); x < P - 0.3;) { const k = r(); if (k < 0.45) { const w = rr(r, 0.25, 0.45), h = rr(r, 0.18, 0.4); g.rect(x, y, x + w, y + h, pick(r, ['#8a6a44', '#a8a090', '#9a7a50', '#c8c0b0'])); g.rect(x, y + h * 0.4, x + w, y + h * 0.46, '#00000025'); x += w + 0.03; } else if (k < 0.7) x += radio(g, r, x, y) + 0.05; else if (k < 0.85) { g.ring(x + 0.12, y + 0.14, 0.1, 0.025, '#1a1a1a'); x += 0.28; } else x += rr(r, 0.4, 1.2); }
  }
  g.rect(0, 0, P, 0.95, '#4a423a');
}
// 편의점: 창가 잡지대(앞), 상품 진열대(가운데 세 줄), 빛나는 냉장고 문(안쪽)
function konFront(g, r, P) {
  g.rect(0, 0, P, 0.25, '#d8d8d4');
  for (const [y0, y1] of [[0.25, 0.6], [0.62, 0.98]]) {
    g.rect(0, y0, P, y0 + 0.03, '#c8c8c4');
    for (let x = 0.02; x < P - 0.2; x += rr(r, 0.16, 0.24)) { if (r() < 0.12) { x += 0.2; continue; } const c = pick(r, GOODS), top = y1 - rr(r, 0, 0.05); g.rect(x, y0 + 0.03, x + 0.2, top, c); g.rect(x + 0.02, y0 + 0.08, x + 0.18, top - 0.1, pick(r, ['#f4f2ea', '#e8e4da', c])); g.rect(x, top - 0.06, x + 0.2, top - 0.02, pick(r, GOODS)); }
  }
}
function konShelf(g, r, P) {
  for (let x = rr(r, 0.2, 0.6); x < P - 1.5; x += rr(r, 1.0, 1.5)) {
    const w = rr(r, 2.4, 3.2);
    g.rect(x, 0, x + w, 1.42, '#e6e6e2'); g.rect(x, 0, x + w, 0.12, '#bcbcb8'); g.rect(x, 1.4, x + w, 1.44, '#d0d0cc');
    for (let y = 0.12; y < 1.3; y += 0.3) {
      g.rect(x, y, x + w, y + 0.03, '#f6f6f2');
// 물건: 상자·깡통·봉지·병·컵을 같은 것끼리 몇 개씩(2026-12-24. 전에는 좁고 긴 네모만 늘어서서 책장으로 보였다)
      for (let px = x + 0.02; px < x + w - 0.08;) { const t = r(), [pw, ph, nk, st] = t < 0.34 ? [rr(r, 0.12, 0.22), rr(r, 0.08, 0.19), 0, 1] : t < 0.52 ? [0.072, 0.108, 0, 2] : t < 0.74 ? [rr(r, 0.14, 0.2), rr(r, 0.15, 0.22), 1, 1] : t < 0.88 ? [0.075, rr(r, 0.19, 0.25), 2, 1] : [0.1, 0.09, 0, 2], c = pick(r, GOODS), c2 = pick(r, ['#f4f2ea', '#f4f2ea', '#efe0a0', pick(r, GOODS)]), n = 2 + Math.floor(r() * 4);
        for (let k = 0; k < n && px + pw < x + w - 0.02; k++) { for (let q = 0; q < st; q++) { const y0 = y + 0.03 + q * (ph + 0.004); if (nk === 2) { g.rect(px + 0.008, y0, px + pw - 0.01, y0 + ph * 0.72, c); g.rect(px + 0.026, y0 + ph * 0.72, px + pw - 0.028, y0 + ph, c2); g.rect(px + 0.008, y0 + ph * 0.25, px + pw - 0.01, y0 + ph * 0.5, c2); } else { g.rect(px, y0, px + pw - 0.008, y0 + ph, c); if (nk) { g.rect(px + pw * 0.14, y0 + ph * 0.3, px + pw * 0.8, y0 + ph * 0.72, c2); g.rect(px, y0 + ph - 0.012, px + pw - 0.008, y0 + ph, '#d9d9d2'); } else g.rect(px, y0 + ph * 0.34, px + pw - 0.008, y0 + ph * 0.62, c2); } } px += pw; } if (r() < 0.2) px += 0.08; }
      for (let q = x + 0.1; q < x + w - 0.1; q += 0.3) g.rect(q, y - 0.004, q + 0.07, y + 0.034, r() < 0.25 ? '#e8c93a' : '#fdfdf8');
    }
    x += w;
  }
}
function konBack(g, r, P) {
  g.rect(0, 0, P, HM, '#d4d8dc'); g.rect(0, 0, P, 0.15, '#8a8e92');
  for (let x = 0; x < P; x += 0.75) {
    g.rect(x, 0.15, x + 0.75, 2.05, '#b8bec4');
    g.rect(x + 0.04, 0.19, x + 0.71, 2.01, '#7a8a96'); g.grect(x + 0.04, 0.19, x + 0.71, 2.01, '#d8ecff');
    for (let y = 0.25; y < 1.9; y += 0.36) {
      g.rect(x + 0.04, y, x + 0.71, y + 0.015, '#c8d0d8'); g.grect(x + 0.04, y, x + 0.71, y + 0.015, '#ffffff');
      for (let bx = x + 0.07; bx < x + 0.66; bx += 0.085) { const c = pick(r, GOODS), h = rr(r, 0.18, 0.26); g.rect(bx, y + 0.015, bx + 0.065, y + 0.015 + h, c); g.grect(bx, y + 0.015, bx + 0.065, y + 0.015 + h, '#3a4048'); g.rect(bx + 0.02, y + h - 0.01, bx + 0.045, y + h + 0.03, c); }
    }
  }
  g.rect(0, 2.05, P, 2.14, '#9aa0a6');
}

// 시장 가게(2026-12-29): 생선·고기·반찬·쌀·두부 가게의 안. 흰 타일 벽, 스테인리스 냉장고 문, 선반의 쟁반과 상자, 세로로 늘어뜨린 값 종이, 뒷방 어귀의 포렴. 가운데 판은 작업대·저울·알전구.
//   짜임은 사진에서: 생선 가게 https://commons.wikimedia.org/wiki/File:魚屋さん_2016_日本_(26629127852).jpg (확인 2026-12-29). 그림은 새로 그렸다
function mktBack(g, r, P) {
  g.rect(0, 0, P, HM, '#cbbf9f'); g.rect(0, 0, P, 2.05, '#d9ddd9'); for (let y = 0.15; y < 2.05; y += 0.15) g.rect(0, y, P, y + 0.008, '#b9c0bd'); for (let x = 0; x < P; x += 0.15) g.rect(x, 0, x + 0.007, 2.05, '#bfc6c3'); g.rect(0, 2.05, P, 2.1, '#8f8468'); g.rect(0, 0, P, 0.22, '#9fa5a2');
  // 냉장고 문 둘
  for (const x of [0.5, 5.6]) { g.rect(x - 0.06, 0.05, x + 1.06, 2.02, '#8c9496'); g.rect(x, 0.1, x + 1.0, 1.97, '#aeb7b9'); g.rect(x + 0.08, 0.1, x + 0.2, 1.97, '#bcc5c7'); g.rect(x + 0.78, 0.9, x + 0.94, 0.98, '#5d6466'); g.rect(x - 0.02, 1.6, x + 0.16, 1.68, '#6d7577'); g.rect(x - 0.02, 0.42, x + 0.16, 0.5, '#6d7577'); g.ring(x + 0.5, 2.24, 0.09, 0.02, '#4a4a46'); }
  // 선반: 쟁반·상자·병
  for (const [x0, x1] of [[1.85, 5.2], [7.95, P]]) for (const y of [1.12, 1.46, 1.8]) { g.rect(x0, y - 0.035, x1, y, '#7f8688'); for (let x = x0 + 0.03; x < x1 - 0.3;) { const k = r(); if (k < 0.4) { const n = 2 + Math.floor(r() * 5), w = rr(r, 0.3, 0.42); for (let q = 0; q < n; q++) { g.rect(x, y + q * 0.045, x + w, y + q * 0.045 + 0.036, q % 2 ? '#d8cf9e' : '#e4dcb2'); } x += w + 0.03; } else if (k < 0.75) { const w = rr(r, 0.24, 0.4), h = rr(r, 0.14, 0.26); g.rect(x, y, x + w, y + h, pick(r, ['#b08a5a', '#e8eaea', '#c49a64', '#dfe3e4', '#a97f50'])); g.rect(x + w * 0.2, y + h * 0.35, x + w * 0.8, y + h * 0.6, pick(r, ['#b3342a', '#2d5a94', '#3a7a4a'])); x += w + 0.03; } else { for (let q = 0; q < 4; q++) { const c = pick(r, GOODS), h = rr(r, 0.14, 0.24); g.rect(x, y, x + 0.07, y + h, c); g.rect(x + 0.015, y + h, x + 0.055, y + h + 0.03, '#e8e4d8'); x += 0.085; } x += 0.04; } } }
  // 뒷방 어귀와 포렴
  g.rect(6.95, 0, 7.8, 2.0, '#241f1b'); for (let q = 0; q < 3; q++) g.rect(6.97 + q * 0.275, 1.28, 7.235 + q * 0.275, 2.0, '#2c4a7a'); g.ell(7.37, 1.62, 0.12, 0.12, '#d9d6c8'); g.rect(6.9, 2.0, 7.85, 2.06, '#6a4c32');
  // 값 종이
  for (let x = 0.15; x < P - 0.12; x += rr(r, 0.2, 0.34)) { if (r() < 0.14) { x += 0.25; continue; } const h = rr(r, 0.36, 0.5), c = pick(r, ['#f1d23a', '#f4efdf', '#f1d23a', '#e98f3a', '#f4efdf']); g.rect(x, 2.62 - h, x + 0.15, 2.62, c); const k = c === '#f4efdf' && r() < 0.5 ? '#23211f' : '#b3221a'; for (let q = 0; q < 4; q++) g.rect(x + 0.035 + rr(r, 0, 0.015), 2.62 - 0.05 - q * (h - 0.06) / 4 - 0.055, x + 0.115 - rr(r, 0, 0.015), 2.62 - 0.05 - q * (h - 0.06) / 4, k); }
  // 달력·시계, 천장 밑 형광등
  g.rect(2.2, 2.12, 2.24, 2.16, '#333'); g.ell(5.38, 2.36, 0.15, 0.15, '#2f2b28'); g.ell(5.38, 2.36, 0.125, 0.125, '#f0ede2'); g.line(5.38, 2.36, 5.38, 2.44, 0.012, '#222'); g.line(5.38, 2.36, 5.44, 2.33, 0.012, '#222');
  for (let x = 0.4; x < P; x += 2.4) { g.rect(x, 2.76, x + 1.25, 2.82, '#f4f6f2'); g.grect(x, 2.76, x + 1.25, 2.82, '#dfe6e2'); }
}
function mktMid(g, r, P) {
  for (let x = 0.2; x < P - 2.2; x += rr(r, 3.2, 3.9)) { const w = rr(r, 1.7, 2.3), k = Math.floor(r() * 3); g.rect(x, 0.78, x + w, 0.86, '#a9b1b3'); g.rect(x, 0.835, x + w, 0.86, '#c6cdce'); for (const q of [x + 0.04, x + w - 0.08]) g.rect(q, 0.02, q + 0.04, 0.78, '#8a9294'); g.rect(x + 0.04, 0.24, x + w - 0.04, 0.28, '#8f9799');
    for (let q = x + 0.15; q < x + w - 0.45; q += 0.46) { const n = 1 + Math.floor(r() * 3); for (let m = 0; m < n; m++) g.rect(q, 0.28 + m * 0.15, q + 0.42, 0.28 + m * 0.15 + 0.14, pick(r, ['#e6e9ea', '#b28d5e', '#dfe3e4'])); }
    if (k === 0) { const sx = x + w * 0.62; g.rect(sx - 0.17, 0.86, sx + 0.17, 0.95, '#d9dcd8'); g.rect(sx - 0.2, 0.99, sx + 0.2, 1.01, '#b9c0c2'); g.ell(sx, 1.2, 0.15, 0.15, '#dfe3df'); g.ell(sx, 1.2, 0.125, 0.125, '#f6f4ea'); g.line(sx, 1.2, sx + 0.06, 1.28, 0.012, '#b3221a'); } // 바늘 저울
    if (k === 1) { g.rect(x + 0.2, 0.86, x + 0.75, 0.9, '#c9a26a'); g.rect(x + 0.25, 0.9, x + 0.5, 0.925, '#d9dcd8'); }
    for (let m = 0; m < 2 + Math.floor(r() * 4); m++) g.rect(x + w - 0.52, 0.86 + m * 0.085, x + w - 0.08, 0.86 + m * 0.085 + 0.075, m % 2 ? '#e8e2bc' : '#dcd4a4'); }
  for (let x = 0.55; x < P; x += rr(r, 1.0, 1.5)) { const y = rr(r, 1.92, 2.12); g.rect(x - 0.006, y + 0.07, x + 0.006, HM, '#1f1c1a'); g.rect(x - 0.022, y + 0.05, x + 0.022, y + 0.13, '#2a2624'); g.ell(x, y, 0.045, 0.055, '#ffe9bd'); g.gell(x, y, 0.05, 0.06, '#ffd79a'); g.gell(x, y, 0.13, 0.13, '#3a2a14'); }
}
// 꽃집(2026-12-29): 층층이 놓인 양동이와 꽃다발, 유리문 꽃 냉장고, 포장 종이 두루마리. 전에는 청과 가게 그림을 같이 써서 꽃집에 귤이 쌓여 있었다
const PETAL = ['#d8355a', '#f2c23a', '#f4f0e6', '#e07ab0', '#9a5ab8', '#e8742c', '#f2e07a', '#c22a2a', '#f4f0e6', '#e8a0c0'];
function bunch(g, r, x, y, s) { const c = pick(r, PETAL), c2 = pick(r, PETAL), n = 15 + Math.floor(r() * 8); for (let k = 0; k < 9; k++) { const a = rr(r, -0.6, 0.6); g.line(x + a * 0.05 * s, y, x + Math.sin(a) * 0.3 * s, y + Math.cos(a) * 0.36 * s, 0.012, k % 2 ? '#3f6b34' : '#557f3c'); } for (let k = 0; k < 10; k++) g.ell(x + rr(r, -0.17, 0.17) * s, y + rr(r, 0.1, 0.32) * s, 0.05 * s, 0.022 * s, k % 2 ? '#35602f' : '#4c7a3a', rr(r, -1.2, 1.2)); for (let k = 0; k < n; k++) { const a = rr(r, -1.3, 1.3), d = rr(r, 0.16, 0.36) * s, px = x + Math.sin(a) * d * 0.72, py = y + 0.12 * s + Math.cos(a) * d * 0.95, q = rr(r, 0.028, 0.044) * s, h = k % 5 ? c : c2; g.ell(px, py, q, q * 0.9, h); g.ell(px, py - q * 0.25, q * 0.8, q * 0.5, '#00000022'); g.ell(px, py + q * 0.1, q * 0.32, q * 0.3, '#ffffff55'); } }
function pailF(g, r, x, y, s) { const c = pick(r, ['#2f7a4d', '#8d9698', '#3d6a9a', '#a9b1b3', '#4a4a46']), w = 0.13 * s, h = 0.26 * s; bunch(g, r, x, y + h * 0.9, s); g.poly([[x - w * 0.8, y], [x + w * 0.8, y], [x + w, y + h], [x - w, y + h]], c); g.rect(x - w, y + h - 0.02 * s, x + w, y + h, '#ffffff30'); g.rect(x + w * 0.35, y, x + w * 0.8, y + h, '#00000022'); }
function flowBack(g, r, P) {
  g.rect(0, 0, P, HM, '#c9cbb2'); g.rect(0, 0, P, 0.9, '#8f9678'); g.rect(0, 0, P, 0.1, '#5a5f4c');
  for (const [x0, x1] of [[0.1, 3.0], [4.7, 6.6]]) for (const y of [1.62, 0.95, 0.3]) { g.rect(x0, y - 0.05, x1, y, WOOD.md); g.rect(x0, y - 0.012, x1, y, WOOD.lt); for (let x = x0 + 0.18; x < x1 - 0.12; x += rr(r, 0.27, 0.35)) pailF(g, r, x, y, y > 1.5 ? 0.86 : 1); }
  // 꽃 냉장고(유리문 둘, 안에 불)
  g.rect(3.15, 0.05, 4.55, 2.25, '#7d8486'); for (const x of [3.22, 3.89]) { g.rect(x, 0.35, x + 0.6, 2.1, '#d9e4dc'); for (const y of [0.4, 0.95, 1.5]) { g.rect(x, y - 0.02, x + 0.6, y, '#9aa3a4'); for (let q = 0; q < 2; q++) pailF(g, r, x + 0.16 + q * 0.29, y, 0.78); } g.rect(x + 0.02, 0.35, x + 0.05, 2.1, '#ffffff40'); g.grect(x, 0.35, x + 0.6, 2.1, '#2f3a34'); }
  // 포장 종이, 리본, 계산대
  g.rect(6.8, 0, 8.7, 0.95, WOOD.md); g.rect(6.75, 0.93, 8.75, 1.0, WOOD.lt); for (let q = 0; q < 6; q++) g.rect(6.95, 1.35 + q * 0.13, 8.55, 1.44 + q * 0.13, ['#e6d8b8', '#e8a0b0', '#a8c890', '#f0ece0', '#c8a8d0', '#d8b070'][q]); g.rect(7.1, 1.0, 7.5, 1.2, '#4a4a48'); g.rect(7.9, 1.0, 8.4, 1.06, '#f0ece0');
  for (let x = 0.3; x < P; x += rr(r, 0.45, 0.8)) { g.rect(x - 0.004, 2.55, x + 0.004, 2.75, '#6a5a44'); for (let k = 0; k < 9; k++) g.ell(x + rr(r, -0.09, 0.09), 2.42 + rr(r, -0.12, 0.1), 0.03, 0.028, pick(r, ['#a8504a', '#c8a070', '#8a7a9a', '#b8b088'])); }
  for (let x = 0.4; x < P; x += 2.4) { g.rect(x, 2.8, x + 1.25, 2.86, '#f4f6f2'); g.grect(x, 2.8, x + 1.25, 2.86, '#dfe6e2'); }
}
// 종류 표. E: 노출(편의점은 빛이 희고 세서 낮춘다). layers: 앞에서부터 { 그림, 깊이 z(m), 윗면 높이 top(m, 0이면 없음), 주기 P(m) }. D: 안쪽 벽 깊이. ceil: 천장 0 어두운 나무 1 작은 등 2 조명판 3 형광등 줄 4 편의점 빛 줄. flr: 바닥 0 나무 1 타일.
const KINDS = [
  { E: 1.0, D: 3.6, ceil: 0, flr: 0, back: [cafeBack, 9.0], layers: [[cafeFront, 0.95, 0.75, 7.0], [cafeMid, 2.2, 1.05, 8.0]] },
  { E: 1.0, D: 3.4, ceil: 1, flr: 0, back: [recordBack, 9.0], layers: [[recordBins, 0.85, 0.86, 7.0], [recordBins, 2.05, 0.86, 8.0]] },
  { E: 1.0, D: 3.6, ceil: 2, flr: 0, back: [bookBack, 9.0], layers: [[bookFront, 0.75, 0.72, 7.0], [bookMid, 1.95, 0, 8.0]] },
  { E: 1.0, D: 3.8, ceil: 1, flr: 1, back: [clothBack, 9.0], layers: [[clothFront, 0.9, 0.72, 7.0], [clothMid, 2.0, 0, 8.0]] },
  { E: 0.85, D: 3.3, ceil: 0, flr: 1, back: [dinerBack, 9.0], layers: [[dinerFront, 0.45, 0, 7.0], [dinerMid, 1.55, 1.25, 8.0]] },
  { E: 1.0, D: 3.2, ceil: 3, flr: 1, back: [radioBack, 9.0], layers: [[radioFront, 0.8, 0.76, 7.0], [radioMid, 1.75, 0, 8.0]] },
  { E: 0.4, D: 6.0, ceil: 4, flr: 1, back: [konBack, 9.0], layers: [[konFront, 0.5, 0, 7.0], [konShelf, 1.7, 1.44, 8.0], [konShelf, 3.1, 1.44, 8.0], [konShelf, 4.5, 1.44, 8.0]] },
];
const NL = 4; // 종류마다 판 칸 수(안쪽 벽 제외)

// ── 그림 판(2026-12-13~): 예오스가 만든 그림으로 판을 바꾼다. 목록은 roomimgs.js, 그림은 lab/rooms_src/<폴더>/.
// 거리(dusk.html)는 주소에 ?room=img 일 때만, 시험장(lab/rooms.html)은 늘 켠다(globalThis.__ROOM_IMG).
// 목록의 kind가 기존 종류 자리면 그 종류를 그림으로 바꾸고, -1이면 새 종류로 뒤에 붙인다(거리의 가게는 아직 0~6만 고르므로 시험장에서만 보인다).
export const ROOM_IMG_ON = !!globalThis.__ROOM_IMG || (globalThis.location && new URLSearchParams(globalThis.location.search).get('room')) === 'img';
const NV = 4; // 벽 그림 변형 최대 장수(가게마다 하나 고른다)
const imgP = s => (s.x1 - s.x0) / s.ppm;
const blank = name => { const f = () => {}; Object.defineProperty(f, 'name', { value: name }); return f; }; // 판 칸만 잡아 두고(투명) 그림은 loadRoomImages가 채운다
if (ROOM_IMG_ON) for (const R of ROOM_IMGS) {
  const backs = R.back.slice(0, NV).map((b, v) => [blank(`img:${R.dir}:back${v}`), imgP(b), b]);
  const K = { E: R.E ?? 0.6, D: R.D ?? 3.6, ceil: R.ceil ?? 0, flr: R.flr ?? 0, img: R, back: backs[0].slice(0, 2), backs,
    layers: R.layers.slice(0, NL).map((l, j) => [blank(`img:${R.dir}:L${j}`), l.z, l.top || 0, imgP(l), l]) };
  if (R.kind >= 0 && R.kind < KINDS.length) KINDS[R.kind] = K; else { KINDS.push(K); ROOM_KINDS.push(R.name); }
}

// 사진 판: 판 번호 1000부터는 따로 둔 텍스처(uRoomPho)에서 읽는다. 그린 판(3m = 384칸)보다 또렷하게(576칸)
const PHO = [...new Set(ROOM_PHOTOS.flatMap(R => [R.back.f, ...R.layers.map(l => l.f)]))], pho = f => 1000 + PHO.indexOf(f); while (KINDS.length > 7) { KINDS.pop(); ROOM_KINDS.pop(); }
for (const R of ROOM_PHOTOS) { KINDS.push({ E: R.E, D: R.D, ceil: R.ceil, flr: R.flr, img: null, photo: true, back: [pho(R.back.f), R.back.P], layers: R.layers.map(l => [pho(l.f), l.z, 0, l.P]) }); ROOM_KINDS.push(R.name); }
KINDS.push({ E: 0.5, D: 3.2, ceil: 3, flr: 1, back: [mktBack, 9.0], layers: [[mktMid, 1.35, 0, 8.0]] }); ROOM_KINDS.push('시장 가게'); // 11
KINDS.push({ E: 0.6, D: 1.9, ceil: 3, flr: 1, back: [flowBack, 9.0], layers: [] }); ROOM_KINDS.push('꽃집'); // 12
/** 사진 판을 담는 텍스처. 그림은 뒤에서 읽어 채운다 */
export function photoTexture(renderer, scale = 1) {
  const W = Math.round(PHOTO_W * scale), H = W >> 1, N = PHO.length, data = new Uint8Array(W * H * 4 * N), t = new THREE.DataArrayTexture(data, W, H, N);
  Object.assign(t, { format: THREE.RGBAFormat, type: THREE.UnsignedByteType, colorSpace: THREE.SRGBColorSpace, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()), needsUpdate: true });
  t.ready = Promise.all(PHO.map(async (f, s) => { const img = new Image(); img.src = new URL('../models/rooms/' + f + '.webp', import.meta.url).href; try { await img.decode(); } catch (e) { console.warn('사진 판을 못 읽음:', img.src); return; } const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d', { willReadFrequently: true }); c.drawImage(img, 0, 0, W, H); const q = c.getImageData(0, 0, W, H).data; for (let y = 0; y < H; y++) { let a = (H - 1 - y) * W * 4, b = (s * H + y) * W * 4; for (let i = 0; i < W; i++, a += 4, b += 4) { const k = q[a + 3]; data[b] = (q[a] * k + 127) / 255; data[b + 1] = (q[a + 1] * k + 127) / 255; data[b + 2] = (q[a + 2] * k + 127) / 255; data[b + 3] = k; } } })).then(() => { once(t); t.needsUpdate = true; });
  return t;
}

/** 판 그림을 그려 텍스처 배열 두 개(색: 미리 곱한 알파, 빛)를 만든다. scale 1 = 1024×384 */
export function buildRoomTextures(renderer, scale = 1) {
  const W = Math.round(SW * scale), H = Math.round(SH * scale), GW = W >> 1, GH = H >> 1;
  const fns = []; const sliceOf = new Map();
  const slice = (fn, P) => { if (typeof fn === 'number') return fn; const k = fn.name + '@' + P; if (!sliceOf.has(k)) { sliceOf.set(k, fns.length); fns.push([fn, P]); } return sliceOf.get(k); };
  const table = KINDS.map(K => ({ back: slice(...K.back), backP: K.back[1], backs: (K.backs || [K.back]).map(([fn, P]) => ({ s: slice(fn, P), P })), layers: K.layers.map(([fn, z, top, P]) => ({ s: slice(fn, P), z, top, P })) }));
  const N = fns.length, col = new Uint8Array(W * H * 4 * N), glow = new Uint8Array(GW * GH * 4 * N);
  const cv = document.createElement('canvas'), gv = document.createElement('canvas');
  cv.width = W; cv.height = H; gv.width = GW; gv.height = GH;
  const cx = cv.getContext('2d', { willReadFrequently: true }), gx = gv.getContext('2d', { willReadFrequently: true });
  fns.forEach(([fn, P], s) => {
    for (const [ctx, w, h, out, isGlow] of [[cx, W, H, col, false], [gx, GW, GH, glow, true]]) {
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, w, h);
      if (isGlow) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h); }
      for (const sh of [-P, 0, P]) { // 주기 끝에 걸친 것이 반대쪽에도 그려지게(이음매 없음)
        ctx.setTransform(w / P, 0, 0, -h / HM, (sh * w) / P, h);
        fn(new Pen(ctx, isGlow), rngOf(0x9e3779b9 ^ (s * 7919 + 17)), P);
      }
      const img = ctx.getImageData(0, 0, w, h).data, base = s * w * h * 4;
      for (let y = 0; y < h; y++) { // 위아래 뒤집기(v=0이 바닥) + 색은 알파를 미리 곱한다(밉맵이 가장자리를 바르게 섞게)
        const src = (h - 1 - y) * w * 4, dst = base + y * w * 4;
        for (let i = 0; i < w * 4; i += 4) {
          const a = isGlow ? 255 : img[src + i + 3];
          out[dst + i] = (img[src + i] * a + 127) / 255; out[dst + i + 1] = (img[src + i + 1] * a + 127) / 255; out[dst + i + 2] = (img[src + i + 2] * a + 127) / 255; out[dst + i + 3] = a;
        }
      }
    }
  });
  const mk = (data, w, h) => {
    const t = new THREE.DataArrayTexture(data, w, h, N);
    t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true;
    return ROOM_IMG_ON ? t : once(t);
  };
  return { tex: mk(col, W, H), glow: mk(glow, GW, GH), table, slices: N, bytes: col.length + glow.length, sliceOf, ...(ROOM_IMG_ON ? { col, glowData: glow } : {}), W, H, GW, GH, kinds: KINDS.length };
}

/** 그림 판을 불러와 판 칸을 덮어쓴다(색은 그대로, 빛 그림은 밝고 노란·주황인 곳만 뽑는다). 그림 바깥(바닥 줄 아래, x0~x1 밖)은 안 쓴다. */
export async function loadRoomImages(rooms) {
  const { W, H, GW, GH, col, glowData } = rooms, jobs = [];
  for (const K of KINDS) if (K.img) {
    const base = new URL('../../lab/rooms_src/' + encodeURIComponent(K.img.dir) + '/', import.meta.url);
    for (const [fn, , , P, s] of K.layers) jobs.push([fn.name + '@' + P, s, base]);
    for (const [fn, P, s] of K.backs) jobs.push([fn.name + '@' + P, s, base]);
  }
  await Promise.all(jobs.map(async ([key, s, base]) => {
    const sl = rooms.sliceOf.get(key); if (sl === undefined) return;
    const img = new Image(); img.src = new URL(s.f, base).href;
    try { await img.decode(); } catch (e) { console.warn('그림 판을 못 읽음:', img.src); return; }
    for (const [w, h, out, isGlow] of [[W, H, col, false], [GW, GH, glowData, true]]) {
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, s.x0, s.fy - HM * s.ppm, s.x1 - s.x0, HM * s.ppm, 0, 0, w, h);
      const px = ctx.getImageData(0, 0, w, h).data, b0 = sl * w * h * 4;
      for (let y = 0; y < h; y++) {
        const src = (h - 1 - y) * w * 4, dst = b0 + y * w * 4;
        for (let i = 0; i < w * 4; i += 4) {
          const r = px[src + i], g = px[src + i + 1], bl = px[src + i + 2], a = px[src + i + 3];
          if (isGlow) { // 등갓·전등: 밝고(lum) 노란·주황(r−b)인 곳
            const lum = (0.3 * r + 0.55 * g + 0.15 * bl) / 255, warm = (r - bl) / 255;
            const k = Math.min(1, Math.max(0, (lum - 0.62) / 0.25)) * Math.min(1, Math.max(0, (warm - 0.2) / 0.16)) * (a / 255);
            out[dst + i] = r * k; out[dst + i + 1] = g * k; out[dst + i + 2] = bl * k; out[dst + i + 3] = 255;
          } else { out[dst + i] = (r * a + 127) / 255; out[dst + i + 1] = (g * a + 127) / 255; out[dst + i + 2] = (bl * a + 127) / 255; out[dst + i + 3] = a; }
        }
      }
    }
  }));
  rooms.tex.needsUpdate = true; rooms.glow.needsUpdate = true;
}

/** 셰이더 상수: 종류 표를 GLSL 배열로 */
function kindConsts(table) {
  const f = x => (Number.isInteger(x) ? x.toFixed(1) : String(x)), nK = KINDS.length;
  const L = [], V = [];
  table.forEach((k, i) => {
    for (let j = 0; j < NL; j++) { const l = k.layers[j]; L.push(l ? `vec4(${f(l.s)}, ${f(l.z)}, ${f(l.top)}, ${f(l.P)})` : 'vec4(-1.0, 99.0, 0.0, 1.0)'); }
    for (let v = 0; v < NV; v++) { const b = k.backs[v] || k.backs[0]; V.push(`vec2(${f(b.s)}, ${f(b.P)})`); }
  });
  return `const vec4 RK_L[${L.length}] = vec4[${L.length}](${L.join(', ')});
const float RK_E[${nK}] = float[${nK}](${KINDS.map(k => f(k.E)).join(', ')});
const float RK_H[${nK}] = float[${nK}](${KINDS.map(k => (k.img || k.photo ? '0.0' : '1.0')).join(', ')});
const vec4 RK_B[${nK}] = vec4[${nK}](${table.map((k, i) => `vec4(${f(k.back)}, ${f(k.backP)}, ${f(KINDS[i].D)}, ${f(KINDS[i].ceil * 2 + KINDS[i].flr)})`).join(', ')});
const vec2 RK_V[${V.length}] = vec2[${V.length}](${V.join(', ')});
const float RK_N[${nK}] = float[${nK}](${table.map(k => f(Math.min(NV, k.backs.length))).join(', ')});
`;
}

/** 셰이더 코드. citymats.js의 duskify가 가게·편의점 유리(aux 1~3)에서 shopRoom(...)을 부른다. */
export function roomGLSL(table) {
  return kindConsts(table) + String.raw`
float rHash(vec2 p){ p -= 1024.0 * floor(p / 1024.0 + 0.5); p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// 주기 Pq, 폭 w인 줄의 덮임(픽셀 크기 f로 걸러서): 멀어지면 평균값으로 녹는다(반짝임 없음)
float rStripe(float q, float Pq, float w, float f){
  float e = max(f, 1e-4), d = abs(fract(q / Pq) - 0.5) * Pq;
  float s = clamp((0.5 * w - d) / e + 0.5, 0.0, 1.0) * min(1.0, 1.5 * w / e);
  return mix(s, w / Pq, smoothstep(0.2 * Pq, 0.6 * Pq, e));
}
float rGE = 1.0; // 빛 그림 노출(종류마다)
// 판 하나를 앞에서 뒤로 겹친다(C: 쌓인 빛, A: 가려진 정도)
// 「낮의 가게 안」(2026-12-27): 유리로 드는 바깥빛. 유리에서 z미터 안쪽(1m 0.72, 2m 0.39, 3m 0.22, 5m 0.09). 초저녁·밤에는 uDayIn이 0이라 그대로다
vec3 rDay(float z){ return uDayIn / (1.0 + 0.39 * z * z); }
void rCard(float sl, vec2 uv, vec2 gx, vec2 gy, vec3 lc, vec3 dl, float shade, float hue, inout vec3 C, inout float A){
  vec4 s;
  if (sl > 999.5) { s = textureGrad(uRoomPho, vec3(uv, sl - 1000.0), gx, gy); C += (1.0 - A) * s.rgb * (lc * shade * uRoomK + dl); A += (1.0 - A) * s.a; return; } // 사진 판
  s = textureGrad(uRoomTex, vec3(uv, sl), gx, gy);
  vec3 g = textureGrad(uRoomGlow, vec3(uv, sl), gx, gy).rgb;
  vec3 al = mix(s.rgb, s.gbr, hue);
  C += (1.0 - A) * (al * (lc * shade * uRoomK + dl) + g * uRoomGlowK * uFixK * rGE * mix(vec3(1.0), lc / max(max(lc.r, lc.g), 1e-3), 0.35));
  A += (1.0 - A) * s.a;
}
// 평면(축 k의 값 c)에 닿는 광선 t와 그 점의 화면 미분
float rHit(vec3 o, vec3 d, vec3 dox, vec3 doy, vec3 ddx, vec3 ddy, int k, float c, out vec3 p, out vec3 px, out vec3 py){
  vec3 n = k == 0 ? vec3(1.0, 0.0, 0.0) : k == 1 ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, 1.0); // 축(벡터를 변수 번호로 집지 않는다: ANGLE에서 깨졌다)
  float dn = dot(d, n), t = (c - dot(o, n)) / dn;
  p = o + t * d;
  float tx = (-dot(dox, n) - t * dot(ddx, n)) / dn, ty = (-dot(doy, n) - t * dot(ddy, n)) / dn;
  px = dox + tx * d + t * ddx; py = doy + ty * d + t * ddy;
  return t;
}
float rShade(float y, float t){ return (0.42 + 0.7 * smoothstep(-0.2, 2.6, y)) * exp(-0.05 * t); }
// wp: 유리 위의 점, V: 눈→점, N: 눈 쪽을 보는 유리 법선, room: 가게 양 끝(xz, xz), dWx/dWy: wp의 화면 미분, lc: 가게 빛, kind 0~6
vec3 shopRoom(vec3 wp, vec3 V, vec3 N, vec4 room, vec3 dWx, vec3 dWy, vec3 lc, float kindF){
  int kind = int(kindF + 0.5);
  if (kind > 6) lc = mix(vec3(dot(lc, vec3(0.3, 0.59, 0.11)) * 1.12), lc, kind == 9 ? 0.05 : kind == 7 ? 0.45 : 0.25); // 사진 판: 형광등 아래라 덜 주황이다
  lc *= RK_E[kind]; rGE = sqrt(RK_E[kind]); vec3 l0 = lc; lc *= uDayK * (kind == 6 ? mix(4.5, 1.0, uDayK) : 1.0); // l0: 전등 자체, lc: 등불이 비추는 면(낮에는 바깥빛에 묻힌다). 편의점(6)의 노출 0.4는 밤에 하얗게 타지 않게 낮춘 값이라 낮에는 되돌린다(2026-12-28: 보통 가게보다 훨씬 밝은 가게가 낮에 제일 어두웠다)
  vec2 A2 = room.xy, AB = room.zw - room.xy; float Wd = length(AB);
  vec2 T2 = Wd > 0.1 ? AB / Wd : normalize(vec2(-N.z, N.x) + 1e-5);
  if (Wd < 0.1) { Wd = 1e4; A2 = wp.xz - T2 * 5e3; }
  vec3 X = vec3(T2.x, 0.0, T2.y), Z = -N;
  float dist = length(wp - cameraPosition);
  vec3 dVx = (dWx - V * dot(V, dWx)) / dist, dVy = (dWy - V * dot(V, dWy)) / dist;
  vec3 o = vec3(dot(wp.xz - A2, T2), wp.y, 0.0), d = vec3(dot(V, X), V.y, max(dot(V, Z), 0.04));
  vec3 dox = vec3(dot(dWx, X), dWx.y, 0.0), doy = vec3(dot(dWy, X), dWy.y, 0.0);
  vec3 ddx = vec3(dot(dVx, X), dVx.y, dot(dVx, Z)), ddy = vec3(dot(dVy, X), dVy.y, dot(dVy, Z));
  // 가게마다 다른 값: 판 밀기·뒤집기·깊이 흔들기·색 조금 돌리기
  float h = rHash(room.xy * 0.731 + room.zw * 0.379), flip = h < 0.5 ? -1.0 : 1.0, hue = 0.2 * fract(h * 41.7) * RK_H[kind]; // 그림 판은 색을 돌리지 않는다
  vec4 B = RK_B[kind]; float D = B.z;
  { float nv = RK_N[kind]; vec2 bv = RK_V[kind * ${NV} + int(min(floor(fract(h * 5.917) * nv), nv - 1.0))]; B.xy = bv; } // 벽 그림 변형: 가게마다 하나
  // 방의 면: 안쪽 벽, 옆벽 둘, 천장, 바닥 중 가장 가까운 것
  vec3 p, px, py, q, qx, qy; float tS = rHit(o, d, dox, doy, ddx, ddy, 2, D, p, px, py); int face = 0;
  if (d.x > 1e-4) { float t = rHit(o, d, dox, doy, ddx, ddy, 0, Wd, q, qx, qy); if (t < tS) { tS = t; p = q; px = qx; py = qy; face = 1; } }
  if (d.x < -1e-4) { float t = rHit(o, d, dox, doy, ddx, ddy, 0, 0.0, q, qx, qy); if (t < tS) { tS = t; p = q; px = qx; py = qy; face = 1; } }
  if (d.y > 1e-4) { float t = rHit(o, d, dox, doy, ddx, ddy, 1, 2.9, q, qx, qy); if (t < tS) { tS = t; p = q; px = qx; py = qy; face = 2; } }
  if (d.y < -1e-4) { float t = rHit(o, d, dox, doy, ddx, ddy, 1, 0.0, q, qx, qy); if (t < tS) { tS = t; p = q; px = qx; py = qy; face = 3; } }
  vec3 C = vec3(0.0); float Acc = 0.0;
  // 판: 앞에서부터
  for (int j = 0; j < ${NL}; j++) {
    vec4 L = RK_L[kind * ${NL} + j];
    if (L.x < 0.0) break;
    float fj = float(j) + 1.0, z = L.y + (fract(h * 13.7 * fj) - 0.5) * 0.24;
    vec3 c, cx, cy; float t = rHit(o, d, dox, doy, ddx, ddy, 2, z, c, cx, cy);
    if (t >= tS) break;
    float off = fract(h * 7.13 * fj + 0.37 * fj);
    vec2 uv = vec2(c.x * flip / L.w + off, c.y / 3.0), gx = vec2(cx.x * flip / L.w, cx.y / 3.0), gy = vec2(cy.x * flip / L.w, cy.y / 3.0);
    rCard(L.x, uv, gx, gy, lc, rDay(z), rShade(c.y, t), hue, C, Acc);
    if (L.z > 0.0 && d.y < -1e-4 && Acc < 0.995) { // 윗면(카운터·통·탁자): 판의 그 높이 바로 아래 줄이 덮인 곳에만 있다
      float tt = rHit(o, d, dox, doy, ddx, ddy, 1, L.z, c, cx, cy);
      if (c.z > z && c.z < z + 0.5 && tt < tS) {
        vec2 ut = vec2(c.x * flip / L.w + off, (L.z - 0.02) / 3.0);
        vec4 s = textureGrad(uRoomTex, vec3(ut, L.x), vec2(cx.x * flip / L.w, 0.0), vec2(cy.x * flip / L.w, 0.0));
        float lum = dot(s.rgb, vec3(0.3, 0.5, 0.2));
        C += (1.0 - Acc) * mix(s.rgb, vec3(lum), 0.3) * (lc * 1.15 * uRoomK * exp(-0.05 * tt) * (0.85 + 0.15 * smoothstep(0.0, 0.5, c.z - z)) + 1.2 * rDay(c.z));
        Acc += (1.0 - Acc) * s.a;
      }
    }
  }
  if (Acc > 0.995) return C;
  // 방의 면
  vec3 S; float ceilS = floor(B.w / 2.0), flrS = B.w - 2.0 * ceilS;
  if (face == 0 || face == 1) {
    float u = face == 0 ? p.x * flip / B.y + 0.5 * h : (p.z + (p.x > 1.0 ? 0.41 : 0.0) * B.y) / B.y;
    vec2 g1 = face == 0 ? vec2(px.x * flip / B.y, px.y / 3.0) : vec2(px.z / B.y, px.y / 3.0), g2 = face == 0 ? vec2(py.x * flip / B.y, py.y / 3.0) : vec2(py.z / B.y, py.y / 3.0);
    vec3 s = vec3(0.0); float a = 0.0;
    rCard(B.x, vec2(u, p.y / 3.0), g1, g2, lc, rDay(p.z) * (face == 1 ? 0.5 : 1.0), rShade(p.y, tS) * (face == 1 ? 0.72 : 1.0), hue, s, a);
    S = s;
  } else if (face == 2) { // 천장
    float fx = max(abs(px.x), abs(py.x)), fz = max(abs(px.z), abs(py.z)), lit = 0.0, base = 0.16;
    if (ceilS < 0.5) { base = 0.17; lit = 0.0; }
    else if (ceilS < 1.5) lit = rStripe(p.x + h * 3.0, 1.3, 0.12, fx) * rStripe(p.z + 0.4, 1.1, 0.12, fz) * 9.0;
    else if (ceilS < 2.5) lit = rStripe(p.x + h * 3.0, 1.8, 0.6, fx) * rStripe(p.z + 0.3, 1.5, 0.36, fz) * 3.0;
    else if (ceilS < 3.5) lit = rStripe(p.z + 0.2, 1.2, 0.06, fz) * rStripe(p.x + h * 3.0, 1.6, 1.25, fx) * 6.0;
    else { lit = rStripe(p.z + 0.3, 1.5, 0.26, fz) * 3.2; base = mix(0.5, 0.16, uDayK); } // 흰 천장판: 바닥에서 되비친 빛
    S = (lc * base + l0 * lit * uFixK) * exp(-0.05 * tS) + 0.2 * rDay(p.z);
  } else {                // 바닥: 나무 널(가로줄) 또는 타일
    float fx = max(abs(px.x), abs(py.x)), fz = max(abs(px.z), abs(py.z));
    float ln = flrS < 0.5 ? rStripe(p.z, 0.16, 0.012, fz) : max(rStripe(p.z, 0.45, 0.012, fz), rStripe(p.x, 0.45, 0.012, fx));
    S = (lc * exp(-0.05 * tS) * (1.0 - 0.5 * smoothstep(0.0, D, p.z)) + 1.6 * rDay(p.z)) * (flrS < 0.5 ? 0.16 : 0.24) * (1.0 - 0.45 * ln);
  }
  return C + (1.0 - Acc) * S;
}`;
}

/**
 * 가게·편의점 유리 삼각형마다 그 가게의 양 끝(세계 xz 두 점)을 aRoom(vec4)으로 붙인다.
 * geos: aLit가 1~3인 유리를 가진 지오메트리들(form, win). others: 같은 재질을 쓰는 나머지(0으로 채운다).
 */
export function attachRooms(geos, others, lights) {
  const R = roomsOf(geos.map(g => ({ p: g.attributes.position.array, l: g.attributes.aLit.array })), lights); geos.forEach((g, i) => g.setAttribute('aRoom', new THREE.BufferAttribute(R.rooms[i], 4)));
  for (const g of others) g.setAttribute('aRoom', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 4), 4));
  return R;
}
/** 삼각형 묶음 { p 자리, l aLit }마다 정점 수 × 4의 aRoom을 만든다. 담기(city/pack.js) 전에 부른다 */
export function roomsOf(batches, lights) {
  const L = lights.filter(l => l.kind === 'shop' || l.kind === 'konbini').map(l => {
    const dx = l.b[0] - l.a[0], dy = l.b[1] - l.a[1], len = Math.hypot(dx, dy);
    return { l, a: l.a, d: [dx / len, dy / len], len, ext: [0, 0] };
  });
  // 편의점은 모퉁이를 돌아 두 변에 유리가 있다: 모퉁이 쪽 끝은 옆벽을 세우지 않고 방을 5m 더 늘린다
  const kon = L.filter(x => x.l.kind === 'konbini'), end = (x, k) => (k ? [x.a[0] + x.d[0] * x.len, x.a[1] + x.d[1] * x.len] : x.a);
  for (let i = 0; i < kon.length; i++) for (let j = i + 1; j < kon.length; j++) for (const ki of [0, 1]) for (const kj of [0, 1]) {
    const p = end(kon[i], ki), q = end(kon[j], kj);
    if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 2.0) { kon[i].ext[ki] = 5; kon[j].ext[kj] = 5; }
  }
  let found = 0, missed = 0; const rooms = [];
  for (const { p: pos, l: lit } of batches) {
    const n = lit.length, room = new Float32Array(n * 4);
    for (let v = 0; v < n; v += 3) {
      const k = lit[v];
      if (!(k >= 1 && k < 3)) continue;
      const cx = (pos[v * 3] + pos[v * 3 + 3] + pos[v * 3 + 6]) / 3, cy = -(pos[v * 3 + 2] + pos[v * 3 + 5] + pos[v * 3 + 8]) / 3;
      let best = null, bd = 1e9;
      for (const x of L) {
        if (k < 2 ? x.l.kind !== 'shop' || Math.abs(x.l.key - k) > 1e-5 : x.l.kind !== 'konbini') continue;
        const s = (cx - x.a[0]) * x.d[0] + (cy - x.a[1]) * x.d[1];
        if (s < -0.6 - x.ext[0] || s > x.len + 0.6 + x.ext[1]) continue;
        const wx = cx - x.a[0] - s * x.d[0], wy = cy - x.a[1] - s * x.d[1], w = Math.hypot(wx, wy);
        if (w < 0.7 || w > 1.4 || Math.abs(w - 1.05) >= bd) continue;
        bd = Math.abs(w - 1.05); best = [x, wx, wy];
      }
      if (!best) { missed++; continue; }
      found++;
      const [x, wx, wy] = best, s0 = -0.3 - x.ext[0], s1 = x.len + 0.3 + x.ext[1];
      const r = [x.a[0] + x.d[0] * s0 + wx, -(x.a[1] + x.d[1] * s0 + wy), x.a[0] + x.d[0] * s1 + wx, -(x.a[1] + x.d[1] * s1 + wy)];
      for (let i = 0; i < 3; i++) room.set(r, (v + i) * 4);
    }
    rooms.push(room);
  }
  return { rooms, found, missed };
}
