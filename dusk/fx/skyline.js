// 먼 스카이라인(2026-12-12, 예오스: "검은색 건물 실루엣을 퀄리티 있게, 뿌옇게 블러를 걸어서 리소스 많이 안 쓰면서 멀리 있는 건물 느낌").
// - 모양은 텍스처 한 장(가로 4096 = 한 바퀴 360도, 세로 256 = 지평선 0.7도 아래 ~ 10도 위). 채널마다 겹 하나: R 가까운 겹(약 900m), G 중간(1.4km), B 먼 겹(2.2km).
//   미터로 정한 건물 크기를 그 거리에서 보이는 각도로 바꿔 그린다. 먼 겹일수록 작고 빽빽하고 더 흐리다(미리 흐리게 그려 둔다. 화면에서 흐림을 따로 걸지 않는다).
// - 하늘 셰이더(daynight.js skyAt)가 이 텍스처를 읽어 하늘색을 겹마다 어둡게 한다. 그래서 색은 늘 그 방향 하늘색을 어둡게 한 것(색이 다른 벽이 되지 않는다).
//   먼 곳 안개(fogsky.js)도 같은 skyAt으로 녹이므로, 안개에 묻힌 아주 먼 구획(farcity.js)이 이 실루엣 속으로 그대로 이어진다. 기하는 없다(하늘을 그릴 때 텍스처 한 번 읽기).
// - 무한한 거리라 걸어도 실루엣은 따라온다(1km 넘으면 실제로도 거의 안 움직인다).
// 거리, 건물 크기·비율, 옥상 물탱크·안테나·층 물림의 비율, 흐림 정도는 Claude가 정했다(예오스 결정 아님).
import * as THREE from 'three';
import { once } from '../../src/util.js';

export const SKYLINE = { W: 4096, H: 256, below: 0.012, span: 0.19 }; // 세로: 높이(사인) -0.012 ~ 0.178
const PX_DEG = SKYLINE.W / 360, PY_DEG = SKYLINE.H / ((SKYLINE.span * 180) / Math.PI), BASE = Math.round((SKYLINE.below / SKYLINE.span) * SKYLINE.H);
// 겹마다: 거리(m), 흐림(텍스처 칸), 건물 폭·높이(m), 탑이 나올 몫, 탑 높이(m)
// tile: 한 바퀴에 같은 무늬를 몇 번 되풀이할지(2026-12-12 고침, 예오스: 늘어나 보인다). 한 번이면 텍스처 한 칸이 0.09도라 넓은 화각·큰 화면에서 1.5~2배 늘어나 흐릿했다.
//   겹마다 되풀이 수가 달라(3·4·5) 겹친 모양은 한 바퀴 안에서 되풀이되지 않는다. 셰이더(daynight.js)의 vec3(3, 4, 5)와 같아야 한다.
// S: 실제보다 크게 그리는 배율(예오스: 표가 안 난다). 실제 크기면 900m 밖 30m 건물이 2도라 길 끝에서 거의 안 보인다. Claude가 정했다
export const TILES = [3, 4, 5];
const S = 1.6;
const LAYERS = [ // 일본 지방 도시: 대부분 4~12층, 가끔 맨션 판상동, 드물게 고층 빌딩. 맨해튼처럼 탑이 빽빽하지 않게
  { D: 900, blur: 2, w: [16, 44], h: [12, 34], tower: 0.035, th: [45, 85], slab: 0.07, seed: 11, tile: TILES[0] },
  { D: 1400, blur: 3, w: [14, 40], h: [12, 32], tower: 0.05, th: [50, 100], slab: 0.08, seed: 23, tile: TILES[1] },
  { D: 2200, blur: 4, w: [12, 36], h: [10, 28], tower: 0.06, th: [55, 120], slab: 0.08, seed: 37, tile: TILES[2] },
];

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
// 둘레를 따라 부드럽게 변하는 값(0~1, 한 바퀴 이어진다): 시내 한가운데처럼 높은 데와 낮은 동네
function ring(r) { const k = [1, 2, 3, 5].map(f => [f, r() * 6.283, 0.5 + r()]); return x => { const a = (x / SKYLINE.W) * 6.283; let s = 0, n = 0; for (const [f, p, w] of k) { s += Math.sin(a * f + p) * w; n += w; } return 0.5 + 0.5 * (s / n); }; }

function drawLayer(L) {
  const { W, H } = SKYLINE, m = new Uint8Array(W * H), r = rng(L.seed), dist = ring(r);
  const mx = (L.D * Math.PI) / 180 / S, px = v => (v / mx) * PX_DEG * L.tile, py = v => (v / mx) * PY_DEG; // 미터 → 텍스처 칸(가로는 되풀이 수만큼 촘촘히)
  const rect = (x0, x1, top) => { // 바닥(BASE)부터 top(바닥에서 칸)까지. 가로는 한 바퀴 이어 그린다
    const y0 = Math.max(0, H - 1 - BASE - Math.round(top)); x0 = Math.round(x0); x1 = Math.max(x0 + 1, Math.round(x1));
    for (let x = x0; x < x1; x++) { const c = ((x % W) + W) % W; for (let y = y0; y < H; y++) m[y * W + c] = 255; }
  };
  const lerp = (a, t) => a[0] + (a[1] - a[0]) * t;
  rect(0, W, py(lerp(L.h, 0.15))); // 낮은 지붕들이 이어진 바닥(틈으로 하늘이 안 보이게)
  let x = 0;
  while (x < W) {
    const d = dist(x), tall = r() < L.tower * (0.3 + 1.7 * d * d), slab = !tall && r() < L.slab;
    const w = px(slab ? 32 + 28 * r() : tall ? lerp(L.w, 0.5 + 0.5 * r()) : lerp(L.w, r()));
    let h = tall ? lerp(L.th, r()) : slab ? 26 + 20 * r() : lerp(L.h, r()) * (0.55 + 0.9 * d);
    const H0 = py(h); rect(x, x + w, H0);
    if (tall) { // 탑: 위로 갈수록 한두 번 물리고, 꼭대기에 기계실이나 안테나
      let cw = w, ch = H0, cx = x;
      for (let k = 0; k < 2; k++) if (r() < 0.6) { const nw = cw * (0.62 + 0.2 * r()); cx += (cw - nw) * r(); cw = nw; ch += py(h * (0.08 + 0.1 * r())); rect(cx, cx + cw, ch); }
      if (r() < 0.6) rect(cx + cw * 0.45, cx + cw * 0.45 + Math.max(1, px(1.5)), ch + py(10 + 14 * r()));
      else rect(cx + cw * 0.2, cx + cw * 0.8, ch + py(4));
    } else {
      const roll = r();
      if (roll < 0.22) { const nw = w * (0.55 + 0.25 * r()), sx = x + (w - nw) * r(); rect(sx, sx + nw, H0 + py(h * (0.15 + 0.2 * r()))); } // 층 물림
      else if (roll < 0.3) { const n = Math.max(2, Math.round(w / 2)); for (let i = 0; i < n; i++) { const t = i / n; rect(x + t * w, x + (t + 1 / n) * w, H0 + py(5) * (1 - Math.abs(t * 2 - 1))); } } // 박공 지붕
      if (r() < 0.45) { const tw = px(3 + 3 * r()), tx = x + (w - tw) * r(); rect(tx, tx + tw, H0 + py(3 + 2 * r())); } // 옥상 물탱크·기계실
      if (r() < 0.2) { const ax = x + w * r(); rect(ax, ax + 1, H0 + py(6 + 10 * r())); } // 안테나
    }
    if (L.D < 2000 && r() < 0.006) { const th = py(70 + 40 * r()), bw = px(14), cx = x + w * r(); for (let k = 0; k < 24; k++) { const t = k / 24, hw = Math.max(0.5, bw * 0.5 * (1 - t) ** 1.6); rect(cx - hw, cx + hw, th * (t + 1 / 24)); } } // 철탑(드물게)
    x += w * (0.55 + 0.6 * r()); // 서로 조금씩 겹치거나 틈이 있다
  }
  blur(m, W, H, L.blur); blur(m, W, H, L.blur);
  return m;
}
// 상자 흐림(가로는 한 바퀴 이어서)
function blur(m, W, H, k) {
  if (k <= 0) return; const t = new Uint8Array(m.length), n = 2 * k + 1;
  for (let y = 0; y < H; y++) { const o = y * W; let s = 0; for (let i = -k; i <= k; i++) s += m[o + ((i + W) % W)]; for (let x = 0; x < W; x++) { t[o + x] = s / n; s += m[o + ((x + k + 1) % W)] - m[o + ((x - k + W) % W)]; } }
  for (let x = 0; x < W; x++) { let s = 0; for (let i = -k; i <= k; i++) s += t[Math.min(H - 1, Math.max(0, i)) * W + x]; for (let y = 0; y < H; y++) { m[y * W + x] = s / n; s += t[Math.min(H - 1, y + k + 1) * W + x] - t[Math.max(0, y - k) * W + x]; } }
}

/** 실루엣 텍스처(R 가까운 겹, G 중간, B 먼 겹). 세로 0번째 줄이 아래 */
export function makeSkyline() {
  const { W, H } = SKYLINE, ls = LAYERS.map(drawLayer), d = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) { const src = (H - 1 - y) * W, dst = y * W; for (let x = 0; x < W; x++) { const i = (dst + x) * 4; d[i] = ls[0][src + x]; d[i + 1] = ls[1][src + x]; d[i + 2] = ls[2][src + x]; d[i + 3] = 255; } }
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat); t.wrapS = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true;
  return once(t);
}
