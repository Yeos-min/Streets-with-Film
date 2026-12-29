// 음료 자판기(2026-12-11, 예오스: 예전 것을 쓰지 말고 실제 일본 길거리 자판기를 조사해서 새로 만든다. 빛을 내는 소품).
// 조사한 것(조사_도시구획.md 9절): 표준형은 높이 1830mm, 폭 1027~1335mm, 깊이 660~868mm(20·30칸 1030, 36칸 1185, 42칸 1321).
//   기계마다 옆에 회수함(30L 이상)을 둔다. 기계와 회수함은 도로로 나오면 안 된다. 조명은 LED이고 주변 밝기와 시간에 따라 줄인다.
// 모양: 위는 진열창(견본 세 단, 견본 밑에 값과 누름단추. 찬 것은 파랑, 따뜻한 것은 빨강), 가운데는 돈 넣는 곳과 광고 판, 아래는 꺼내는 곳.
// 실제 회사의 이름·로고·제품 그림은 쓰지 않았다(몸통 색과 일반 낱말만). 색·낱말·견본 배치는 Claude가 정했다(예오스가 정한 값 아님).
// 앞면은 그림 한 장(색 + 빛나는 곳)이고 몸통은 상자 하나다(기계 하나에 삼각형 12개, 회수함 12개).
import THREE from '../../src/three.js';
import { shadowPatch, shadowKey } from '../fx/shadow.js';

export const VEND_H = 1.83;
const CW = 256, CH = 448, ROW = 64;                      // 앞면 한 칸(픽셀), 아래 줄(몸통 색·회수함)
const KINDS = [
  { w: 1.03, d: 0.7, body: '#f1f2ee', accent: '#c9242b', word: 'DRINK', sub: 'つめた〜い', bin: '#8f9aa3' },
  { w: 1.185, d: 0.746, body: '#c4262c', accent: '#f4f1ea', word: 'のみもの', sub: 'あたたか〜い', bin: '#b5332f' },
  { w: 1.03, d: 0.7, body: '#1f4fa0', accent: '#f2f5fb', word: 'COFFEE', sub: 'HOT & COLD', bin: '#3a5f9c' },
  { w: 1.32, d: 0.84, body: '#f3f3ef', accent: '#2c8a57', word: 'お茶', sub: 'つめた〜い', bin: '#6f8f7c' },
  { w: 1.185, d: 0.746, body: '#20242c', accent: '#e9b23c', word: 'DRINK', sub: 'あたたか〜い', bin: '#555a62' },
];
const CANS = ['#d43a2f', '#f0c330', '#2f6fd0', '#2f9a5f', '#f4f4f0', '#1d2433', '#e9843a', '#7c4a2d', '#9fd0e8', '#b0303a', '#3aa7a0', '#e8e2c8'];
const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };

function drawFront(g, e, x0, k, K) {
  const dark = (hex, t) => { const c = new THREE.Color(hex).multiplyScalar(t); return '#' + c.getHexString(); };
  const lit = (x, y, w, h, a) => { e.globalAlpha = a; e.drawImage(g.canvas, x0 + x, y, w, h, x0 + x, y, w, h); e.globalAlpha = 1; }; // 그 자리를 빛나는 그림에도 옮긴다
  g.fillStyle = K.body; g.fillRect(x0, 0, CW, CH);
  // 위 띠: 낱말
  g.fillStyle = K.accent; g.fillRect(x0 + 8, 6, CW - 16, 34);
  g.fillStyle = K.body; g.font = '700 24px "Zen Maru Gothic", "Noto Sans JP", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(K.word, x0 + CW / 2, 24);
  lit(8, 6, CW - 16, 34, 0.8);
  // 진열창: 세 단
  const wx = 12, wy = 48, ww = CW - 24, wh = 190, n = K.w > 1.25 ? 12 : K.w > 1.1 ? 10 : 8, cw = (ww - 12) / n;
  g.fillStyle = '#20232a'; g.fillRect(x0 + wx - 3, wy - 3, ww + 6, wh + 6);
  g.fillStyle = '#f6f9ff'; g.fillRect(x0 + wx, wy, ww, wh);
  for (let r = 0; r < 3; r++) {
    const y = wy + 6 + r * 62, hot = (k + r) % 3 === 2;
    for (let i = 0; i < n; i++) {
      const h1 = hash(k * 37 + r * 11 + i * 3), bottle = h1 < 0.35, x = x0 + wx + 6 + i * cw + cw * 0.14, w = cw * 0.72, hh = bottle ? 42 : 32, yy = y + 42 - hh, col = CANS[Math.floor(hash(k * 13 + r * 7 + Math.floor(i / (h1 < 0.6 ? 1 : 2)) * 5) * CANS.length)];
      g.fillStyle = col; rr(g, x, yy + (bottle ? 6 : 0), w, hh - (bottle ? 6 : 0), 3);
      if (bottle) { g.fillStyle = dark(col, 0.8); g.fillRect(x + w * 0.3, yy, w * 0.4, 7); }
      g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(x + 1, yy + hh * 0.42, w - 2, hh * 0.24);       // 상표 띠
      g.fillStyle = '#d9dde4'; g.fillRect(x - cw * 0.1, y + 45, cw * 0.92, 11);                          // 값 칸
      g.fillStyle = hot && i >= n / 2 ? '#f0473a' : '#2c7df0'; rr(g, x + w * 0.15, y + 47, w * 0.7, 7, 2); // 누름단추
    }
    g.fillStyle = '#b9c0cc'; g.fillRect(x0 + wx, y + 57, ww, 2);
  }
  lit(wx, wy, ww, wh, 1);
  // 가운데: 광고 판(왼쪽), 돈 넣는 곳(오른쪽)
  g.fillStyle = K.accent; g.fillRect(x0 + 14, 252, 138, 78);
  g.fillStyle = K.body; g.font = '700 21px "Zen Maru Gothic", "Noto Sans JP", sans-serif'; g.fillText(K.sub, x0 + 83, 280);
  g.fillStyle = hash(k + 5) < 0.5 ? '#2c7df0' : '#f0473a'; g.fillRect(x0 + 30, 302, 106, 12);
  lit(14, 252, 138, 78, 0.5);
  g.fillStyle = dark(K.body, 0.78); g.fillRect(x0 + 166, 250, 78, 84);
  g.fillStyle = '#111317'; g.fillRect(x0 + 176, 260, 30, 12); g.fillRect(x0 + 216, 258, 6, 26); g.fillRect(x0 + 176, 308, 44, 8);  // 표시창, 동전 구멍, 지폐 구멍
  g.fillStyle = '#58f08a'; g.fillRect(x0 + 180, 263, 14, 6); lit(176, 260, 30, 12, 1);
  g.fillStyle = '#c9ccd2'; rr(g, x0 + 226, 300, 12, 20, 3);                                             // 반환 손잡이
  // 꺼내는 곳
  g.fillStyle = dark(K.body, 0.7); g.fillRect(x0 + 26, 348, CW - 52, 62);
  g.fillStyle = 'rgba(16,18,24,.92)'; g.fillRect(x0 + 32, 354, CW - 64, 50);
  g.fillStyle = 'rgba(255,255,255,.10)'; g.fillRect(x0 + 32, 354, CW - 64, 8);
  // 걸레받이
  g.fillStyle = dark(K.body, 0.45); g.fillRect(x0, CH - 26, CW, 26);
  // 아래 줄: 몸통 색, 회수함 앞면(구멍 둘)
  g.fillStyle = K.body; g.fillRect(x0, CH, 64, ROW);
  g.fillStyle = K.bin; g.fillRect(x0 + 64, CH, 128, ROW);
  // 이 칸은 가로 0.42m, 세로 0.86m에 붙으므로 세로로 4배쯤 늘어난다. 구멍이 둥글게 보이게 납작하게 그린다
  g.fillStyle = '#0c0d10'; for (const cx of [98, 158]) { g.beginPath(); g.ellipse(x0 + cx, CH + 9, 16, 4, 0, 0, 7); g.fill(); }
  g.fillStyle = 'rgba(255,255,255,.7)'; g.fillRect(x0 + 84, CH + 20, 88, 5);
}

let shared = null;
/** 자판기 그림과 재질(한 번만 만든다) */
export function vendingMaterial() {
  if (shared) return shared;
  const c = document.createElement('canvas'), em = document.createElement('canvas'); c.width = em.width = CW * KINDS.length; c.height = em.height = CH + ROW;
  const g = c.getContext('2d'), e = em.getContext('2d'); e.fillStyle = '#000'; e.fillRect(0, 0, em.width, em.height);
  KINDS.forEach((K, k) => drawFront(g, e, k * CW, k, K));
  const tex = cv => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const mat = new THREE.MeshLambertMaterial({ map: tex(c), emissiveMap: tex(em), emissive: 0xffffff, emissiveIntensity: 1.3, side: THREE.DoubleSide });
  mat.onBeforeCompile = sh => shadowPatch(sh); mat.customProgramCacheKey = () => 'vend' + shadowKey();
  return (shared = { mat, canvas: c });
}

/** 자판기들을 모으는 통. row()로 줄을 놓고 mesh()로 메시를 만든다 */
export class Vending {
  constructor() { this.p = []; this.n = []; this.uv = []; this.count = 0; }
  box(c, f, w, d, y0, h, front, side) { // c: 바닥 가운데(2D), f: 앞면이 보는 방향, front·side: 그림 칸 [u0, v0, u1, v1](v는 위가 0)
    const r = [-f[1], f[0]], P = (a, b, y) => [c[0] + r[0] * a + f[0] * b, y, -(c[1] + r[1] * a + f[1] * b)];
    const AW = CW * KINDS.length, AH = CH + ROW, U = (q, s, t) => [(q[0] + (q[2] - q[0]) * s) / AW, 1 - (q[1] + (q[3] - q[1]) * t) / AH];
    const face = (a, b, cc, dd, nrm, q) => { // a 왼쪽 위, b 오른쪽 위, cc 오른쪽 아래, dd 왼쪽 아래
      for (const [v, s, t] of [[a, 0, 0], [dd, 0, 1], [cc, 1, 1], [a, 0, 0], [cc, 1, 1], [b, 1, 0]]) { this.p.push(...v); this.n.push(nrm[0], nrm[1], nrm[2]); this.uv.push(...U(q, s, t)); }
    };
    const y1 = y0 + h, hw = w / 2, hd = d / 2, F = [f[0], 0, -f[1]], R = [r[0], 0, -r[1]];
    face(P(-hw, hd, y1), P(hw, hd, y1), P(hw, hd, y0), P(-hw, hd, y0), F, front);
    face(P(hw, -hd, y1), P(-hw, -hd, y1), P(-hw, -hd, y0), P(hw, -hd, y0), [-F[0], 0, -F[2]], side);
    face(P(hw, hd, y1), P(hw, -hd, y1), P(hw, -hd, y0), P(hw, hd, y0), R, side);
    face(P(-hw, -hd, y1), P(-hw, hd, y1), P(-hw, hd, y0), P(-hw, -hd, y0), [-R[0], 0, -R[2]], side);
    face(P(-hw, -hd, y1), P(hw, -hd, y1), P(hw, hd, y1), P(-hw, hd, y1), [0, 1, 0], side);
  }
  /**
   * 한 줄: o에서 t 방향으로 길이 len 안에 기계를 늘어놓는다. 앞면은 f를 본다(등은 o–t 선에 붙는다). y0: 땅 높이.
   * 돌려주는 값: { n, a, b(앞면 선의 양 끝), light(바닥을 비추는 선 광원) }
   */
  row(o, t, f, len, y0, rng, max = 5) {
    let s = 0, n = 0, last = -1; const at = (a, b) => [o[0] + t[0] * a + f[0] * b, o[1] + t[1] * a + f[1] * b];
    while (n < max) {
      let k = Math.floor(rng() * KINDS.length); if (k === last) k = (k + 1 + Math.floor(rng() * (KINDS.length - 1))) % KINDS.length; // 같은 기계가 나란히 서지 않게
      last = k; const K = KINDS[k], bin = n === 0 || rng() < 0.55, need = K.w + (bin ? 0.5 : 0) + 0.06;
      if (s + need > len) break;
      this.box(at(s + K.w / 2, K.d / 2), f, K.w, K.d, y0, VEND_H, [k * CW, 0, (k + 1) * CW, CH], [k * CW + 8, CH + 8, k * CW + 56, CH + 56]);
      s += K.w + 0.06; n++; this.count++;
      if (bin) { this.box(at(s + 0.21, 0.24), f, 0.42, 0.36, y0, 0.86, [k * CW + 64, CH, k * CW + 192, CH + ROW], [k * CW + 68, CH + 40, k * CW + 76, CH + 48]); s += 0.5; }
    }
    if (!n) return null;
    return { n, a: at(0, 0.9), b: at(s, 0.9), box: [at(0, 0), at(s, 0), at(s, 0.9), at(0, 0.9)], light: { a: at(0.3, 1.1), b: at(s - 0.3, 1.1), h: 1.35, kind: 'vend' } };
  }
  /** 회수함 하나(새 자판기 props/vend4.js가 같이 쓴다) */
  bin(c, f, y0, k) { this.box(c, f, 0.42, 0.36, y0, 0.86, [k * CW + 64, CH, k * CW + 192, CH + ROW], [k * CW + 68, CH + 40, k * CW + 76, CH + 48]); }
  /** 넘길 수 있는 자료(숫자 배열만). 메시는 vendMeshes가 만든다 */
  data() { return this.p.length ? { old: [new Float32Array(this.p), new Float32Array(this.n), new Float32Array(this.uv)] } : {}; }
}
export function vendMesh([p, n, uv]) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.computeBoundingSphere();
  return new THREE.Mesh(g, vendingMaterial().mat);
}
