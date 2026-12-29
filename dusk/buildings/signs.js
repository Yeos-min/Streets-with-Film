// 빛나는 간판 앞면과 벽에 닿는 빛. 글꼴 출처와 이용 조건은 ../dusk/fonts/글꼴_출처.txt에 있다.
import THREE from '../../src/three.js';
import { W } from '../../src/util.js';
import { shopKind } from './rooms.js';
import { LIFE_U, LIFE_GLSL } from '../life.js';
import { SIGN_U, signPatch } from '../fx/signlight.js'; // 간판 불이 켜진 정도와 낮에 받는 빛(main.js가 시각에 맞춰 바꾼다)
import { shadowKey } from '../fx/shadow.js';

const FONTS = {
  Dela: 'DelaGothicOne-Regular.subset.woff2', Mincho: 'ShipporiMinchoB1-ExtraBold.subset.woff2',
  Brush: 'YujiSyuku-Regular.subset.woff2', Maru: 'ZenMaruGothic-Black.subset.woff2',
  Reggae: 'ReggaeOne-Regular.subset.woff2', Pop: 'MochiyPopOne-Regular.subset.woff2',
};
/**
 * 「새 건물」 간판의 재료(2026-12-24, 예오스: 사진에 비해 간판이 너무 깨끗하다). 그림(글자·색)은 그대로 두고 셰이더가 실제 크기(m)로 덧입힌다.
 * vS = (왼쪽에서 x, 아래에서 y, 폭, 높이), vG = (나이 0~1, 재료 0 불 켜는 상자·1 칠한 철판·2 붙인 글자, 씨)
 * 상자: 알루미늄 틀, 1.8m 아크릴 이음, 1.2m 형광등의 밝은 줄과 끝의 어두운 틈, 나이 든 등, 누런 빛, 바닥에 쌓인 먼지
 * 철판: 0.91m 이음, 나사, 바랜 칠, 벗겨진 자리와 녹, 나사·위 모서리에서 흐른 빗물
 */
let DIRT = null;
function dirtTex() {
  if (DIRT) return DIRT;
  const N = 256, out = new Uint8Array(N * N * 4), hash = (x, y, k) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(k, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
  const vn = (u, v, nx, ny, k) => { const x = u * nx, y = v * ny, i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g), H = (p, q) => hash(p % nx, q % ny, k); return (H(i, j) * (1 - a) + H(i + 1, j) * a) * (1 - b) + (H(i, j + 1) * (1 - a) + H(i + 1, j + 1) * a) * b; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, o = (y * N + x) * 4;
    out[o] = 255 * (0.42 * vn(u, v, 4, 4, 1) + 0.28 * vn(u, v, 9, 9, 2) + 0.18 * vn(u, v, 21, 21, 3) + 0.12 * vn(u, v, 53, 53, 4)); // 얼룩
    out[o + 1] = 255 * (0.5 * vn(u, v, 23, 2, 5) + 0.32 * vn(u, v, 61, 3, 6) + 0.18 * vn(u, v, 128, 7, 7)); // 흘러내린 줄
    out[o + 2] = 255 * (0.55 * vn(u, v, 40, 40, 8) + 0.45 * vn(u, v, 110, 110, 9)); out[o + 3] = 255; // 잔 알갱이
  }
  DIRT = new THREE.DataTexture(out, N, N); DIRT.wrapS = DIRT.wrapT = THREE.RepeatWrapping; DIRT.magFilter = THREE.LinearFilter; DIRT.minFilter = THREE.LinearMipmapLinearFilter; DIRT.generateMipmaps = true; DIRT.anisotropy = 4; DIRT.needsUpdate = true;
  return DIRT;
}
const AGE_GLSL = `
  float sv = vColor.r, sOn = sv > 0.3 ? uSgLit * vSgO : 0.0;
  vec3 sA = signAmbAt(vColor.b * 64.0), sLight = signLight(sv, sA, vSgO);
  if (vS.z > 0.0) {
    vec2 p = vS.xy, s = vS.zw, q = min(p, s - p); float ag = vG.x, sd = vG.z, top = s.y - p.y, aa = max(fwidth(p.x), fwidth(p.y));
    vec3 n1 = texture2D(uDirt, p / 2.6 + sd * vec2(3.7, 7.1)).rgb, n2 = texture2D(uDirt, vec2(p.x / 1.7, p.y / 4.0) + sd * 5.3).rgb, n3 = texture2D(uDirt, p / 0.6 + sd * 9.1).rgb, C = diffuseColor.rgb;
    float run = smoothstep(0.5, 0.78, n2.g) * exp(-top / (0.2 + 0.45 * s.y)), blot = smoothstep(0.42, 0.72, n1.r);
    if (vG.y < 0.5) {
      float rows = max(1.0, floor(s.y / 0.55 + 0.5)), v = abs(fract(p.y / s.y * rows) - 0.5) * 2.0, len = s.x / max(1.0, floor(s.x / 1.24 + 0.5)), u = abs(fract(p.x / len) - 0.5) * 2.0;
      float worn = fract(sin(floor(p.x / len) * 12.9 + sd * 78.2) * 437.58), glow = (1.12 - 0.42 * v * v) * (1.0 - 0.3 * smoothstep(0.78, 1.0, u)) * (1.0 - 0.3 * exp(-min(q.x, q.y) * 12.0));
      glow *= worn < ag * 0.22 ? 0.5 : 1.0 - 0.16 * worn * ag;
      C *= mix(vec3(1.0), vec3(1.0, 0.88, 0.62), ag * 0.75); C *= mix(1.0, glow, sOn);
      C *= 1.0 - ag * (0.42 * run + 0.24 * blot) - (0.12 + 0.4 * ag) * exp(-p.y * 16.0) * (0.35 + n1.r);
      float pw = s.x / max(1.0, floor(s.x / 1.82 + 0.5)), sx = abs(fract(p.x / pw + 0.5) - 0.5) * pw; C *= 1.0 - 0.55 * (1.0 - smoothstep(0.004, 0.004 + aa * 1.2, sx)) * step(0.3, q.x);
      diffuseColor.rgb = C * sLight;
      float fr = 1.0 - smoothstep(0.032, 0.032 + aa, min(q.x, q.y));
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.36, 0.37, 0.37), vec3(0.2, 0.17, 0.14), ag * (0.35 + 0.65 * blot)) * (0.75 + 0.5 * n3.b) * sA * (min(q.x, q.y) > 0.026 ? 0.5 : 1.0), fr);
    } else {
      float tin = step(vG.y, 1.5), L = dot(C, vec3(0.3, 0.59, 0.11));
      C = mix(C, vec3(L) * 0.85 + 0.07, 0.34 * ag) * (0.86 + 0.28 * n1.r);
      float seam = abs(fract(p.x / 0.91 + 0.5) - 0.5) * 0.91, bot = exp(-p.y * 9.0), from = max(max(bot, 0.8 * exp(-top * 14.0)), max(0.75 * exp(-seam * 16.0), 0.85 * exp(-min(p.x, s.x - p.x) * 10.0))); // 녹은 테두리와 이음매에서 시작한다
      float bare = smoothstep(0.6, 0.66, n1.r * 0.42 + n3.b * 0.34 + 0.27 * from - 0.13 * (1.0 - ag)) * tin;
      vec3 rust = mix(vec3(0.105, 0.036, 0.014), vec3(0.26, 0.1, 0.035), n3.b);
      vec2 g = vec2(abs(fract(p.x / 0.455 + 0.5) - 0.5) * 0.455, min(abs(p.y - 0.045), abs(top - 0.045))); float dr = length(g), scr = (1.0 - smoothstep(0.009, 0.009 + aa, dr)) * tin;
      float tail = tin * exp(-g.x * g.x * 9000.0) * exp(-max(0.0, s.y - 0.045 - p.y) * 3.2) * step(p.y, s.y - 0.045) * smoothstep(0.35, 0.65, n2.g);
      C *= 1.0 - ag * (0.5 * run + 0.26 * blot) - 0.3 * ag * bot;
      C = mix(C, rust, clamp(0.55 * ag * tail + 0.5 * ag * tin * smoothstep(0.45, 0.8, bot * 0.7 + n2.g * 0.45), 0.0, 0.8));
      C = mix(C, mix(vec3(0.2, 0.2, 0.19), rust, smoothstep(0.4, 0.6, n3.r)), bare * smoothstep(0.15, 0.6, ag));
      C *= 1.0 - 0.6 * tin * (1.0 - smoothstep(0.003, 0.003 + aa * 1.2, seam)) * step(0.1, q.x);
      C = mix(C, mix(vec3(0.3), rust, ag * 0.8), scr); C *= 0.55 + 0.45 * smoothstep(0.0, 0.03, min(q.x, q.y));
      diffuseColor.rgb = C * sLight;
    }
  } else diffuseColor.rgb *= sLight;`;
export async function loadSignFont() {
  const loaded = await Promise.all(Object.entries(FONTS).map(async ([name, file]) => {
    try {
      const font = new FontFace('Sign' + name, await (await fetch(new URL('../fonts/' + file, import.meta.url))).arrayBuffer());
      document.fonts.add(await font.load());
      return true;
    } catch (err) { console.warn('간판 글꼴을 읽지 못함', name, err); return false; }
  }));
  return loaded[0];
}

// 업종, 영문 부제, 글꼴, 도형, 지어낸 상호 순서다.
const SHOPS = [
  ['純喫茶', 'COFFEE', 'Mincho', 'cup', '月の帆 茜雲坂 こはく舟 夕映し 汐だより 雨の笛'],
  ['レコード', 'RECORDS', 'Reggae', 'disc', '星めぐり 夜の汽笛 波音堂 紺の波 銀の音 風の港'],
  ['洋食', 'KITCHEN', 'Maru', 'star', '桃の汽笛 夕なぎ亭 丸い月 星波軒 白い帽子 銀のさじ'],
  ['鮨', 'SUSHI', 'Brush', 'wave', '汐つばめ 夕潮丸 渚の松 青帆舟 波の椿 みなと雪'],
  ['書房', 'BOOKS', 'Mincho', 'book', '北の灯 月と珀 ひばり坂 文の舟 空の橋 紙の森'],
  ['写真館', 'PHOTO', 'Dela', 'camera', '光の岬 霧の港 七つ灯 星うつし 銀の雨 風の影'],
  ['眼鏡店', 'OPTICAL', 'Maru', 'lens', '水晶坂 ふたつ星 七つ波 空めがね 朝の港 すみれ橋'],
  ['歯科', 'DENTAL', 'Maru', 'cross', '白帆坂 若葉通 みどり浜 朝日ノ坂 しお風口 白いしお'],
  ['旅行社', 'TRAVEL', 'Dela', 'sun', '虹の汽車 青い帆 夕なぎ島 旅の鴎 雲の街 南風丸'],
  ['英会話', 'ENGLISH', 'Pop', 'book', '星の小道 青空橋 はるか坂 しらゆり坂 港の風 夢の街'],
  ['洋菓子', 'PATISSERIE', 'Pop', 'star', '花と月 おかし雲 甘い星 もも日和 すみれ灯 夢の森'],
  ['中華', 'CHINESE', 'Brush', 'wave', '赤い燕 金波楼 華の海 福の舟 夕陽園 月と燕'],
  ['花店', 'FLOWERS', 'Mincho', 'flower', '花ほたる 夕菊庵 椿の雨 桃しずく 風と蘭 茜の葉'],
  ['文具', 'STATIONERY', 'Maru', 'book', '七つ筆 月の紙 小舟堂 朝の森 ひかり坂 夢の線'],
  ['時計店', 'WATCH', 'Dela', 'clock', '星の時 七時橋 日のしずく 明日坂 月の朝 金の時'],
  ['洋装店', 'BOUTIQUE', 'Reggae', 'flower', '紺の花 紫の帆 波と星 恋の布 花の影 港の月'],
  ['そば処', 'SOBA', 'Brush', 'wave', '霧の谷 麦の月 松と雪 竹の川 夕山庵 石の橋'],
  ['音楽教室', 'MUSIC', 'Pop', 'disc', '音の小道 夢の笛 うた小屋 空の音 風のうた 夕空堂'],
  ['電器', 'RADIO', 'Dela', 'radio', '光の輪 青い灯 星の声 北の波 夜の光 銀の灯 風の声 虹の灯 朝の光 月の声 波の灯 空の声'],
  ['マート', 'MARKET', 'Pop', 'sun', '朝もや通 朝の波 星の小屋 みなと日和 なぎさ坂 つばめ空'],
];
// 유리 안에 보이는 가게 종류(rooms.js ROOM_KINDS 순서) → 1층 간판에 쓸 업종
const INSIDE = [['純喫茶'], ['レコード'], ['書房'], ['洋装店'], ['洋食', '鮨', '中華', 'そば処'], ['電器']];
const catalog = SHOPS.flatMap(([trade, english, font, mark, words]) =>
  words.split(' ').map(name => ({ trade, english, font, mark, name })));
const colors = [
  ['#ffedc8', '#212943', '#b72723'], ['#ae231d', '#fff2ce', '#ffbf48'],
  ['#142b53', '#ffeab9', '#ef7744'], ['#f3b739', '#302038', '#a52619'],
  ['#f7ebd7', '#8d1916', '#202e4a'], ['#213f39', '#fff1cb', '#efb640'],
  ['#572232', '#ffdea2', '#f79453'], ['#1b385c', '#fffcde', '#e24a2d'],
  ['#f8db9a', '#452335', '#b93727'], ['#c1341d', '#fff3d4', '#432339'],
];
// 「실제 브랜드」(2026-12-11, 예오스: 일단 넣어 보고 비주얼을 보고 정한다). 후보는 prototype/codex/조사.md(숙제 5).
// 로고·전용 글꼴은 따라 그리지 않는다. 이름을 우리 글꼴로 쓰고, 1980년대 사진에서 읽은 색·배치만 따른다.
// 자리는 기본 시드(11)의 거리에서 고른 좌표에 가장 가까운 간판이다(시드가 바뀌어도 가장 가까운 것을 쓴다).
const BRANDS = [
  { brand: 'famima', kind: 'band', konbini: true, near: [8, 86], palette: ['#fbfcfb', '#0b5bb0', '#12a04a'] },  // 지금의 패밀리마트(2026-12-11, 예오스: 지금 로고로): 흰 판, 초록·파랑 줄, 파란 영문
  { brand: 'bank', kind: 'vsign', near: [-8, 99], palette: ['#16244a', '#f4f1e6', '#c9a24a'] },              // 三井銀行 세로판(P12): 짙은 판에 흰 한자
  { brand: 'kfc', kind: 'band', near: [8, 45], palette: ['#fbf4e8', '#9c1b16', '#c3271f'] },                 // 켄터키(P13): 밝은 긴 띠, 굵은 가타카나, 작은 영문 둘째 줄
  { brand: 'kenwood', kind: 'board', near: [-14, 80], palette: ['#14193a', '#f7f4ea', '#e6e2d6'] },          // 켄우드 옥상(P03): 짙은 면을 가르는 밝은 삼각형과 흰 영문
  { brand: 'panasonic', kind: 'board', near: [8, 136], palette: ['#1e2a4a', '#eef3ff', '#5b6b8c'] },         // 파나소닉 옥상 골조(P10): 글자 사이로 하늘이 뚫린다
];
// 「편의점 3사」(2026-12-11, 예오스: 지금 친숙하고 유명해서 일본으로 바로 읽히는 것). 무한 걷기의 편의점은 전부 셋 중 하나가 된다.
// 로고(7 문장, 우유통 그림)는 그리지 않는다. 이름을 우리 글꼴로 쓰고 지금 간판의 색 배치만 따른다. 비율은 Claude가 정했다.
const KONBINI = [
  [{ brand: 'seven', palette: ['#fbfbf8', '#0f7a52', '#f0831e'] }, 0.42],   // 흰 판에 주황·빨강·초록 줄
  [{ brand: 'famima', palette: ['#fbfcfb', '#0b5bb0', '#12a04a'] }, 0.3],   // 흰 판에 초록·파랑 줄
  [{ brand: 'lawson', palette: ['#1d5fae', '#ffffff', '#ffffff'] }, 0.28],  // 파란 판에 흰 영문
  // 새 도시의 편의점(2026-12-24. 진짜 상표를 안 쓰기로 해서 지어낸 셋. 이름·색은 Claude가 정했다). 뽑히는 무게는 0: city/world/corners.js가 번호로 정한 자리에만
  [{ brand: 'kon3', palette: ['#fbfbf8', '#0d7f86', '#f3b61f'], name: 'DAYLINK' }, 0],
  [{ brand: 'kon3', palette: ['#cf3a2b', '#ffffff', '#ffffff'], name: 'MARUCO' }, 0],
  [{ brand: 'kon3', palette: ['#27406f', '#ffffff', '#ef8fa8'], name: 'NIGHTPORT' }, 0],
];
function brandize(items, rnd = null) {
  // rnd가 있으면(「무한 걷기」) 정한 좌표 대신 구간마다 브랜드마다 35% 확률로, 맞는 종류의 간판 하나를 무작위로 고른다. 편의점은 전부 3사 중 하나.
  if (rnd) {
    const kb = [...new Set(items.filter(it => it.d.konbini).map(it => it.d.bi))];
    for (const bi of kb) {
      let r = rnd() * KONBINI.reduce((a, x) => a + x[1], 0), pick = KONBINI[0][0];
      for (const [b, w] of KONBINI) if ((r -= w) <= 0) { pick = b; break; }
      const kb0 = items.find(it => it.d.konbini && it.d.bi === bi).d.kbrand; if (kb0 >= 0) pick = KONBINI[kb0][0]; // 「편의점 간격」 도시가 정해 둔 브랜드(이웃과 겹치지 않게 고른 것). 난수는 그대로 한 번 쓴다
      for (const it of items.filter(it => it.d.konbini && it.d.bi === bi)) { it.brand = pick.brand; it.palette = pick.palette; it.d = { ...it.d, lit: true }; }
    }
    for (const b of BRANDS) {
      if (b.konbini) continue;
      if (rnd() > 0.35) continue;
      const pool = items.filter(it => !it.d.own && !items.some(q => q.d.bi === it.d.bi && q.d.kbrand >= 3) /* 새 도시: 진짜 상표 안 씀 */ && it.d.kind === b.kind && !!it.d.konbini === !!b.konbini && !it.brand); if (!pool.length) continue;
      const best = pool[Math.floor(rnd() * pool.length)];
      if (b.brand === 'panasonic') best.hole = true;
      for (const it of b.konbini ? items.filter(it => it.d.konbini && it.d.bi === best.d.bi) : [best]) { it.brand = b.brand; it.palette = b.palette; it.d = { ...it.d, lit: true }; }
    }
    return;
  }
  for (const b of BRANDS) {
    let best = null, gap = Infinity;
    for (const it of items) {
      if (it.d.own || it.d.kind !== b.kind || !!it.d.konbini !== !!b.konbini || it.brand) continue;
      const g = Math.hypot(it.at[0] - b.near[0], it.at[1] - b.near[1]);
      if (g < gap) { gap = g; best = it; }
    }
    if (!best || gap > 12) { console.warn('[브랜드 간판] 자리를 못 찾음', b.brand); continue; }
    const group = b.konbini ? items.filter(it => it.d.konbini && it.d.bi === best.d.bi) : [best]; // 편의점은 모퉁이 두 면을 같이
    if (b.brand === 'panasonic') best.hole = true; // 판 몸체를 지워서 하늘이 뚫리게(main.js가 carveHoles로 지운다)
    for (const it of group) { it.brand = b.brand; it.palette = b.palette; it.d = { ...it.d, lit: true }; }
  }
}
// 영문 한 줄을 통째로 재서 칸에 맞춘다(한 글자씩 놓는 label()은 영문 간격이 벌어진다). 가로는 0.8배까지 눌러 담는다.
function fit(g, word, font, color, cx, cy, w, h) {
  g.save(); g.font = '100px Sign' + font + ', SignDela, sans-serif'; g.fillStyle = color;
  const m = g.measureText(word), tw = m.actualBoundingBoxLeft + m.actualBoundingBoxRight, th = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  const k = Math.min(h / th, w / (tw * 0.8)), sx = Math.min(1, w / (tw * k));
  g.translate(cx, cy); g.scale(k * sx, k);
  g.fillText(word, (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2, (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
  g.restore();
}
// 브랜드 간판 그리기. 좌표는 paint()와 같다(짧은 변 100, 긴 변은 실제 비율).
function paintBrand(g, item, W, H, spine) {
  const { brand, palette, d } = item, [bg, fg, accent] = palette;
  const text = (word, color, cx, cy, width, height, face = 'Dela', down = false) => label(g, word, face, color, cx, cy, width, height, down);
  if (brand === 'famima') {
    box(g, bg, 0, 0, W, H);
    box(g, accent, 0, 0, W, 9); box(g, fg, 0, 9, W, 9);                                  // 위: 초록·파랑 줄
    fit(g, 'FamilyMart', 'Maru', fg, W / 2, 58, Math.min(W * 0.6, 560), 40);
  } else if (brand === 'seven') {
    box(g, bg, 0, 0, W, H);
    box(g, '#f0831e', 0, 70, W, 8); box(g, '#e2231a', 0, 78, W, 8); box(g, '#0f7a52', 0, 86, W, 8); // 아래: 주황·빨강·초록 줄
    fit(g, '7-ELEVEN', 'Dela', fg, W / 2, 36, Math.min(W * 0.5, 420), 38);
  } else if (brand === 'kon3') {
    const nm = (KONBINI.find(k => k[0].palette === palette) || KONBINI[3])[0].name; box(g, bg, 0, 0, W, H); box(g, accent, 0, 78, W, 14); if (nm === 'DAYLINK') box(g, fg, 0, 64, W, 8);
    fit(g, nm, nm === 'MARUCO' ? 'Maru' : 'Dela', fg, W / 2, 38, Math.min(W * 0.5, 420), 40);
  } else if (brand === 'lawson') {
    box(g, bg, 0, 0, W, H); box(g, '#ffffff', 0, 84, W, 3);
    fit(g, 'LAWSON', 'Maru', fg, W / 2, 44, Math.min(W * 0.46, 380), 44);
    fit(g, 'STATION', 'Maru', fg, W / 2, 72, Math.min(W * 0.2, 160), 11);
  } else if (brand === 'bank') {
    box(g, bg, 0, 0, W, H);
    if (spine) { text('三井銀行', fg, 50, H / 2, 70, H * 0.8, 'Mincho', true); return; }
    g.strokeStyle = fg; g.lineWidth = 6; g.beginPath(); g.arc(50, 50, 28, 0, 2 * Math.PI); g.stroke(); // 문장 자리(실제 문장은 그리지 않는다)
    box(g, accent, 14, 94, 72, 3);
    text('三井銀行', fg, 50, (H + 100) / 2, 76, H - 128, 'Mincho', true);
  } else if (brand === 'kfc') {
    box(g, bg, 0, 0, W, H); box(g, accent, 0, 0, W, 5); box(g, accent, 0, 95, W, 5);
    text('ケンタッキーフライドチキン', fg, W / 2, 40, W * 0.9, 50, 'Dela');
    fit(g, 'Kentucky Fried Chicken', 'Maru', '#3a2a24', W / 2, 79, W * 0.4, 14);
  } else if (brand === 'kenwood') {
    box(g, bg, 0, 0, W, H);
    g.fillStyle = accent; g.beginPath(); g.moveTo(0, 0); g.lineTo(W * 0.42, 0); g.lineTo(0, H * 0.62); g.closePath(); g.fill();
    fit(g, 'KENWOOD', 'Dela', fg, W * 0.58, H * 0.7, W * 0.74, H * 0.3);
  } else if (brand === 'panasonic') {
    // 바탕을 비워서(알파 0) 골조와 글자 사이로 하늘이 보이게 한다. 재질의 alphaTest가 빈 곳을 버린다.
    g.clearRect(0, 0, W, H);
    g.fillStyle = accent; // 골조: 위아래 난간과 기둥만(사진 P10처럼 글자 뒤가 비어 있다)
    box(g, accent, 0, 2, W, 5); box(g, accent, 0, H - 7, W, 5);
    for (let x = 2; x < W; x += W / 6) box(g, accent, x, 0, 3.5, H);
    fit(g, 'Panasonic', 'Dela', fg, W / 2, H * 0.52, W * 0.94, H * 0.66);
  }
}
const AT0 = matchMedia('(pointer: coarse)').matches ? 2048 : 4096, PAD = 5; // 폰은 메모리를 아끼려고 반으로
let AT = AT0; // 간판 그림 한 장의 크기. 「무한 걷기」는 구간마다 따로 작게 만든다(buildSigns의 opt.size)
const point = (e, t, o) => [e.p[0] + e.t[0] * t + e.n[0] * o, e.p[1] + e.t[1] * t + e.n[1] * o];

const seat = (e, t, y) => { const v = Math.sin(e.p[0] * 12.9898 + e.p[1] * 78.233 + t * 37.7 + y * 11.3) * 43758.5453; return v - Math.floor(v); }; // 자리마다 늘 같은 0~1
// 덜 쓴 상호를 우선한다. 40m 안에서는 상호 자체를 바꾸고 편의점 모퉁이만 두 면을 한 점포로 묶는다.
function plan(signs) {
  const used = new Map(), corners = new Map();
  return signs.map((d, i) => {
    const at = point(d.e, (d.t0 + d.t1) / 2, (d.o0 + d.o1) / 2);
    if (d.own) { const o = d.own; o.seed ??= seat(d.e, d.t0, d.y0); o.age ??= Math.min(1, Math.max(0.12, o.old != null ? o.old / 30 : 0.12 + 0.75 * seat(d.e, d.t1, d.y1) ** 1.6)); /* 가게 간판은 고친 해에서(30년이면 1), 나이가 없는 위층 간판은 자리에서 뽑는다 [Claude 짐작] */ const vertical = d.kind === 'vsign', width = vertical ? d.o1 - d.o0 : d.t1 - d.t0; return { d, at, shop: { trade: d.own.sub, name: d.own.t, font: d.own.serif ? 'Mincho' : 'Dela' }, palette: [d.own.c, d.own.f, d.own.f2 || d.own.f], style: 0, ratio: width / (d.y1 - d.y0), vertical, side: false }; } // 「새 건물」(buildings/kit) 글과 색을 생성기가 정한 간판
    const wrap = d.konbini && corners.get(d.bi);
    const trades = d.key ? INSIDE[shopKind(d.key)] : null;
    let shop = wrap?.shop, best = Infinity, spare = null, far = -1;
    if (!shop) {
      for (let j = 0; j < catalog.length; j++) {
        const candidate = catalog[(i * 37 + j * 43 + 11) % catalog.length];
        if ((candidate.english === 'MARKET') !== !!d.konbini) continue;
        if (trades && !trades.includes(candidate.trade)) continue;
        const last = used.get(candidate) || [], gap = Math.min(...last.map(p => Math.hypot(at[0] - p[0], at[1] - p[1])));
        if (gap > far) { far = gap; spare = candidate; } // 맞는 업종의 이름이 모자라면 가장 멀리 있는 것을 다시 쓴다
        if (last.length >= best || last.some(p => Math.hypot(at[0] - p[0], at[1] - p[1]) < 40)) continue;
        shop = candidate; best = last.length;
        if (!best) break;
      }
      shop ||= spare;
    }
    const places = used.get(shop) || [];
    places.push(at); used.set(shop, places);
    const vertical = d.kind === 'vsign', width = vertical ? d.o1 - d.o0 : d.t1 - d.t0;
    const ratio = width / (d.y1 - d.y0);
    const style = (i * 5 + d.bi * 3 + places.length) % 8;
    const palette = wrap?.palette || colors[(i * 7 + d.bi + places.length * 3) % colors.length];
    const item = { d, at, shop, palette, style, ratio, vertical, side: !!wrap };
    if (d.konbini && !wrap) corners.set(d.bi, item);
    return item;
  });
}
function planAll(signs, rnd) { const items = plan(signs); brandize(items, rnd); return items; }

// 높이가 비슷한 칸끼리 한 줄에 넣고, 전체가 한 장에 들어가는 최대 배율을 찾는다.
function pack(items) {
  function place(scale) {
    const cells = items.map(item => {
      const { ratio, vertical, d } = item;
      const side = scale * (d.own ? (vertical ? 120 : Math.max(55, Math.min(210, (d.y1 - d.y0) * 105))) : vertical ? 142 : d.kind === 'board' ? 198 : d.kind === 'flat' ? 88 : 105);
      const w = Math.ceil(vertical ? side : side * Math.min(14, ratio));
      const h = Math.ceil(vertical ? side * Math.min(6.5, 1 / ratio) : side);
      const spine = vertical ? Math.ceil(side * 0.24) + PAD : 0;
      return { item, w, h, spine };
    }).sort((a, b) => b.h - a.h);
    let x = 0, y = 0, row = 0;
    for (const { item, w, h, spine } of cells) {
      const width = w + spine + PAD * 2;
      if (x + width > AT) { x = 0; y += row; row = 0; }
      if (width > AT || y + h + PAD * 2 > AT) return false;
      item.rect = [x + PAD, y + PAD, w, h];
      if (spine) item.end = [x + w + 2 * PAD, y + PAD, spine - PAD, h];
      row = Math.max(row, h + 2 * PAD);
      x += width;
    }
    return true;
  }
  let lo = 0, hi = 3;
  for (let i = 0; i < 11; i++) {
    const mid = (lo + hi) / 2;
    if (place(mid)) lo = mid; else hi = mid;
  }
  place(lo);
}

function box(g, color, x, y, w, h) {
  g.fillStyle = color; g.fillRect(x, y, w, h);
}
function dot(g, color, x, y, r) {
  g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, 2 * Math.PI); g.fill();
}
// 실제 잉크 영역으로 가운데를 잡아 서체마다 다른 여백을 보정한다.
function label(g, word, font, color, x, y, w, h, vertical = false) {
  g.fillStyle = color; g.font = '100px Sign' + font + ', SignDela, sans-serif';
  const chars = [...word], count = chars.length;
  const step = vertical ? Math.min(h / count, w * 1.35) : Math.min(w / count, h * 1.48);
  const size = vertical ? Math.min(w, step * 0.94) : Math.min(h, step * 0.96);
  g.save(); g.translate(x, y); g.scale(size / 100, size / 100);
  chars.forEach((ch, i) => {
    const m = g.measureText(ch), pos = (i - (count - 1) / 2) * step * 100 / size;
    g.fillText(ch, (vertical ? 0 : pos) + (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2,
      (vertical ? pos : 0) + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
  });
  g.restore();
}
function mark(g, type, x, y, radius, ink, paper) {
  g.save(); g.translate(x, y); g.scale(radius / 50, radius / 50);
  g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = 7; g.strokeStyle = ink;
  const ring = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 2 * Math.PI); g.stroke(); };
  const path = (...p) => { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
  if (type === 'cup') {
    ring(26, 6, 13); box(g, ink, -36, -8, 59, 20); dot(g, ink, -6, 9, 26); path(-41, 36, 33, 36);
    for (const a of [-18, 0]) path(a, -20, a + 4, -28, a, -37);
  } else if (type === 'disc') {
    dot(g, ink, 0, 0, 44); dot(g, paper, 0, 0, 18); dot(g, ink, 0, 0, 5);
    g.strokeStyle = paper; g.lineWidth = 2;
    for (const r of [28, 34]) { g.beginPath(); g.arc(0, 0, r, 3.45, 4.7); g.stroke(); }
  } else if (type === 'lens') {
    ring(-24, 5, 19); ring(24, 5, 19); path(-5, 3, 0, -3, 5, 3); path(-44, 0, -47, -12); path(44, 0, 47, -12);
  } else if (type === 'book') {
    path(-41, -31, -14, -27, 0, -18, 14, -27, 41, -31, 41, 27, 17, 30, 0, 38, -17, 30, -41, 27, -41, -31); path(0, -18, 0, 36);
  } else if (type === 'camera') {
    box(g, ink, -43, -23, 86, 57); box(g, ink, -24, -35, 29, 13); dot(g, paper, 2, 5, 22); dot(g, ink, 2, 5, 14);
  } else if (type === 'flower') {
    for (let j = 0; j < 6; j++) { dot(g, ink, 0, -27, 17); g.rotate(Math.PI / 3); }
    dot(g, paper, 0, 0, 12);
  } else if (type === 'cross') {
    box(g, ink, -13, -41, 26, 82); box(g, ink, -41, -13, 82, 26);
  } else if (type === 'radio') {
    box(g, ink, -44, -18, 88, 54); dot(g, paper, -18, 9, 18); dot(g, ink, -18, 9, 11); box(g, paper, 10, -6, 24, 8); box(g, paper, 10, 12, 24, 6); path(-30, -18, 22, -42);
  } else if (type === 'clock') {
    ring(0, 0, 40); path(0, -27, 0, 0, 19, 8);
  } else if (type === 'wave' || type === 'sun') {
    dot(g, ink, 0, -12, 26);
    for (let j = 0; j < 3; j++) {
      const b = 6 + j * 13; box(g, paper, -46, b - 5, 92, 10);
      g.beginPath(); g.moveTo(-42, b); g.bezierCurveTo(-12, b - 17, 12, b + 17, 42, b); g.stroke();
    }
  } else {
    g.beginPath(); for (let j = 0; j < 10; j++) { const r = j % 2 ? 20 : 46; g.lineTo(r * Math.sin(j * Math.PI / 5), -r * Math.cos(j * Math.PI / 5)); }
    g.fillStyle = ink; g.fill();
  }
  g.restore();
}

/** 「새 건물」 간판: 글·색·꼴은 kit/shopfront.js가 정한다 */
// 줄여 둔 글꼴 다섯 개에 없는 글자. 하나라도 들면 그 말을 통째로 Dela로 쓴다(한 간판에 두 글꼴이 섞이지 않게)
const NOGLYPH = new Set('丘体備券剤匙占婚展帯式承携有校砂精結習胃腸衣見賃質配開雑養駅鮮鳩便町第貯郵');
function paintOwn(g, d, W, H, spine, vertical) {
  const q = d.own, hv = Math.floor((q.seed || 0) * 100), all = q.t + (q.sub || ''), font = [...all].some(c => NOGLYPH.has(c)) ? 'Dela' : q.st === 'paint' ? (q.serif ? 'Brush' : 'Maru') : q.serif ? (hv % 3 ? 'Mincho' : 'Brush') : hv % 5 < 2 ? 'Maru' : 'Dela', put = (t, c, x, y, w, h, f = font, down = false) => t && label(g, t, f, c, x, y, w, h, down); box(g, q.c, 0, 0, W, H);
  if (spine) { g.scale(1, (d.t1 - d.t0) / (d.o1 - d.o0)); return; }
  if (vertical) { const n = [...q.t].length, sub = q.sub && H > 150 ? 34 : 0, hh = H - sub - 14; if (n > 4 && H < 330) { const ch = [...q.t], m = Math.ceil(n / 2); put(ch.slice(0, m).join(''), q.f, 73, 7 + hh / 2, 43, hh * 0.96, font, true); put(ch.slice(m).join(''), q.f, 27, 7 + (hh * (n - m)) / m / 2, 43, ((hh * (n - m)) / m) * 0.96, font, true); } else put(q.t, q.f, 50, 7 + hh / 2, 84, hh * 0.97, font, true); if (sub) put(q.sub, q.f, 50, H - 20, 70, 24); return; }
  if (d.kind === 'board') { const s = q.sub ? 1 : 0; for (let x = 180; x < W - 40; x += 180) box(g, 'rgba(0,0,0,.12)', x, 0, 1.2, H); put(q.t, q.f, W / 2, s ? 42 : 50, W * 0.88, s ? 56 : 66); if (s) put(q.sub, q.f, W / 2, 84, W * 0.7, 16); return; }
  if (d.kind === 'flat' && q.cover) { box(g, q.f, 0, 76, W, 24); put(q.t, q.f, W / 2, 38, W * 0.9, 58); put(q.sub, q.c, W / 2, 88, W * 0.9, 16); return; }
  if (q.st === 'letters') { const pale = parseInt(q.c.slice(1, 3), 16) * 0.3 + parseInt(q.c.slice(3, 5), 16) * 0.59 + parseInt(q.c.slice(5, 7), 16) * 0.11 > 150; box(g, pale ? '#3a332b' : '#ddd6c4', 0, 0, W, H); put(q.t, q.c, W / 2, 50, W * 0.9, 74); return; }
  if (q.st === 'band') { box(g, q.f, 0, 85, W, 15); box(g, q.f2 || q.f, 0, 0, W, 9); }
  const s = q.sub && W > 300; if (s) { const x0 = W * 0.75, w = W * 0.22; if (q.st === 'box' && W > 380) { box(g, q.f, x0, 18, w, 64); put(q.sub, q.c, x0 + w / 2, 50, w * 0.88, 36); } else put(q.sub, q.f, x0 + w / 2, 50, w * 0.9, 34); }
  put(q.t, q.f, s ? W * 0.4 : W / 2, 49, s ? W * 0.66 : W * 0.9, q.st === 'plain' ? 78 : 68);
}

// 짧은 변을 100으로 두고 실제 간판 비율로 배치한다. 인쇄 여백도 바탕색으로 채워 축소할 때 옆 칸이 비치지 않게 한다.
function paint(g, item, spine = false) {
  const { d, shop, style, ratio, vertical, palette, side } = item;
  const [x, y, w, h] = spine ? item.end : item.rect;
  const W = vertical ? 100 : Math.min(ratio, 20) * 100, H = vertical ? 100 / ratio : 100;
  const [bg, fg, accent] = palette;
  const { name, trade, font, english } = shop;
  const paper = d.konbini && !item.brand ? '#fff1d2' : bg;
  const pad = spine ? 2 : PAD;
  if (item.brand === 'panasonic') g.clearRect(x - pad, y - pad, w + pad * 2, h + pad * 2);
  else box(g, paper, x - pad, y - pad, w + pad * 2, h + pad * 2);
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.translate(x, y); g.scale(w / W, h / H);
  if (d.own) { paintOwn(g, d, W, H, spine, vertical); g.restore(); return; }
  if (item.brand) {
    if (spine && item.brand === 'bank') g.scale(1, (d.t1 - d.t0) / (d.o1 - d.o0)); // 앞 모서리 면은 폭이 좁아서 paint()처럼 세로를 맞춘다
    paintBrand(g, item, W, spine && item.brand === 'bank' ? H * (d.o1 - d.o0) / (d.t1 - d.t0) : H, spine);
    g.restore(); return;
  }
  const text = (word, color, cx, cy, width, height, face = 'Dela', down = false) =>
    label(g, word, face, color, cx, cy, width, height, down);
  const border = (color, inset, weight) => {
    g.strokeStyle = color; g.lineWidth = weight; g.strokeRect(inset, inset, W - inset * 2, H - inset * 2);
  };
  const logo = (cx, cy, r, color = fg, back = bg) => mark(g, shop.mark, cx, cy, r, color, back);
  const floor = d.floor + 'F';
  if (spine) {
    box(g, accent, 0, 0, W, H * 0.045); box(g, accent, 0, H * 0.955, W, H * 0.045);
    const height = H * (d.t1 - d.t0) / (d.o1 - d.o0);
    g.scale(1, height / H);
    text(name, fg, 50, H * H / (2 * height), 79, H * H / height * 0.81, font, true);
  } else if (d.konbini) {
    const ink = '#162c50';
    box(g, d.stripe, 0, 4, W, 12); box(g, ink, 0, 86, W, 8);
    const center = W * (side ? 0.57 : 0.48);
    logo(center - 304, 51, 36, '#be391e', paper);
    text(name + trade, ink, center, 49, 520, 60, font);
    text(side ? 'OPEN' : '24 H', ink, side ? 86 : W - 110, 51, 156, 39);
  } else if (vertical) {
    const tall = H > 310;
    if (style === 0 || style === 4) {
      border(fg, 4, 1.8);
      text(trade, fg, 50, 23, 81, 24, 'Mincho');
      box(g, accent, 16, 39, 68, 3);
      text(name, fg, 50, (H + 38) / 2, 78, H - 56, font, true);
    } else if (style === 1 || style === 5) {
      const head = Math.min(82, H * 0.27);
      box(g, fg, 0, 0, W, head);
      if (tall) logo(50, head / 2, 34, bg, fg);
      else text(trade, bg, 50, head / 2, 88, head * 0.7, 'Maru');
      text(name, fg, 50, (H + head - 32) / 2, 84, H - head - 42, font, true);
      text(floor, fg, 50, H - 18, 68, 27);
    } else if (style === 2 || style === 6) {
      for (const a of [6, 94]) for (let j = 8; j < H - 3; j += 14) dot(g, '#ffe099', a, j, 2.5);
      text(name, fg, 50, H * 0.45, 73, H * 0.82, font, true);
      text(trade, fg, 50, H * 0.92, 76, Math.min(26, H * 0.12), 'Maru');
    } else {
      box(g, accent, 0, 0, 7, H);
      text(name, fg, 54, H * 0.49, 80, H * 0.89, font, true);
      if (tall) text(english, fg, 53, H - 15, 83, 14);
    }
  } else if (d.kind === 'board') {
    if (style % 2) {
      logo(W * 0.19, 50, Math.min(W * 0.14, 37));
      text(trade, fg, W * 0.65, 21, W * 0.55, 20, 'Maru');
      text(name, fg, W * 0.65, 62, W * 0.62, 55, font);
    } else {
      border(accent, 4, 2.2);
      text(name, fg, W * 0.5, 43, W - 22, 56, font);
      text(trade + '  ' + english, fg, W * 0.5, 81, W - 25, 15);
    }
  } else if (d.kind === 'flat') {
    box(g, fg, 0, 0, 85, H); text(floor, bg, 42, 50, 73, 46);
    text(trade, fg, 89 + (W - 90) * 0.19, 50, (W - 90) * 0.33, 43, 'Maru');
    text(name, fg, 89 + (W - 90) * 0.68, 50, (W - 90) * 0.58, 69, font);
  } else if (style === 0 || style === 4) {
    // 세로로 구분한 업종 칸과 양끝 가는 선
    const panel = W * 0.28;
    box(g, fg, 0, 0, panel, 100); text(trade, bg, panel / 2, 50, panel * 0.87, 50, 'Maru');
    text(name, fg, W * 0.625, 50, W * 0.60, 75, font);
    logo(W * 0.94, 50, Math.min(34, W * 0.046), fg);
    box(g, accent, panel, 3, W - panel, 4); box(g, accent, panel, 93, W - panel, 4);
  } else if (style === 1 || style === 6) {
    // 가는 이중 테두리와 영문 부제
    border(fg, 5, 1.8); border(fg, 9, 0.8);
    text(trade, fg, W * 0.16, 50, W * 0.25, 41, 'Mincho');
    text(name, fg, W * 0.51, 50, W * 0.42, 68, font);
    text(english, fg, W * 0.85, 51, W * 0.24, 24);
  } else if (style === 2 || style === 7) {
    // 원형 문장과 긴 띠
    box(g, accent, 0, 76, W, 12); box(g, fg, 0, 91, W, 5);
    dot(g, fg, W * 0.14, 41, 34); logo(W * 0.14, 41, 29, bg, fg);
    text(name, fg, W * 0.465, 39, W * 0.47, 61, font);
    text(trade, fg, W * 0.84, 38, W * 0.24, 41);
  } else {
    // 가운데 상호와 양쪽 장식
    for (const y of [7, 93]) for (let x = 9; x < W - 6; x += 19) dot(g, '#ffe09b', x, y, 2.6);
    text(trade + ' ' + name, fg, W / 2, 49, W * 0.77, 65, font);
    for (const x of [0.07, 0.93]) logo(W * x, 50, Math.min(32, W * 0.045));
  }
  g.restore();
}

// 같은 그림의 양면을 각각 바깥에서 읽을 수 있도록 감는 방향을 바꾼다.
function face(A, a, b, d, rect, intensity) {
  const FW = Math.hypot(b[0] - a[0], b[1] - a[1]), FH = d.y1 - d.y0, ow = d.own;
  const [x, y, w, h] = rect;
  const u = (x + 0.5) / AT, v = 1 - (y + h - 0.5) / AT, r = (x + w - 0.5) / AT, t = 1 - (y + 0.5) / AT;
  for (const [p, z, s, q] of [[a,d.y0,u,v], [b,d.y0,r,v], [b,d.y1,r,t], [a,d.y0,u,v], [b,d.y1,r,t], [a,d.y1,u,t]]) {
    A.p.push(...W(p, z)); A.uv.push(s, q); A.c.push(intensity, (d.hr || 0) / 255, Math.max(0, Math.min(1, (z - (d.gy ?? d.y0 - 2.8)) / 64))); // 둘째 칸: 가게의 시간표 번호(life.js. 닫으면 간판 불이 꺼진다). 셋째 칸: 땅에서의 높이 ÷ 64m(거리 불빛을 받는 몫)
    if (ow) A.s.push(p === b ? FW : 0, z === d.y1 ? FH : 0, FW, FH); else A.s.push(0, 0, 0, 0); A.g.push(ow ? ow.age : 0, ow ? (ow.st === 'letters' ? 2 : !d.lit ? 1 : 0) : 0, ow ? ow.seed : 0);
  }
}

function faces(A, item) {
  const { d, vertical, rect, end, palette } = item;
  const { e, t0, t1, o0, o1 } = d, eps = 0.006;
  const color = new THREE.Color(palette[0]);
  // 채점 때 Claude가 올린 밝기: 흰 바탕은 글자가 남을 만큼, 짙은 바탕은 색이 젖은 바닥에 비칠 만큼. 짙을수록 세게 한다.
  const lum = 0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b;
  const area = (d.y1 - d.y0) * (vertical ? d.o1 - d.o0 : d.t1 - d.t0), light = !d.lit ? 0.21 : Math.min(2.7, 1.22 * Math.pow(0.85 / Math.max(lum, 0.02), 0.45)) * (d.own ? Math.max(0.5, Math.min(0.85, 1.05 - area * 0.035)) : 1); // 큰 판은 안쪽 등이 듬성해서 어둡다. 안 그러면 밤에 하얗게 날아간다
  if (vertical) {
    face(A, point(e, t1 + eps, o1), point(e, t1 + eps, o0), d, rect, light);
    face(A, point(e, t0 - eps, o0), point(e, t0 - eps, o1), d, rect, light);
  }
  face(A, point(e, t0, o1 + eps), point(e, t1, o1 + eps), d, vertical ? end : rect, light);
}

// 벽 조각에만 가산하는 간판 빛. 벽의 바깥 모서리와 창 안으로는 면 자체가 넘어가지 않는다.
function spillMesh(items) {
  const xyz = [], delta = [], extent = [], colors = [], hrs = [];
  for (const { d, palette, vertical } of items) {
    if (!d.spill) continue;
    const color = new THREE.Color(d.stripe || palette[0]);
    if (color.r + color.g + color.b < 0.28) color.lerp(new THREE.Color(palette[1]), 0.36);
    color.multiplyScalar(vertical ? 0.26 : 0.19);
    for (const [a, c, low, high] of d.spill) {
      for (const [x, y] of [[a,low], [c,low], [c,high], [a,low], [c,high], [a,high]]) {
        xyz.push(...W(point(d.e, x, 0.006), y));
        delta.push(x - (d.t0 + d.t1) / 2, y - (d.y0 + d.y1) / 2);
        extent.push((d.t1 - d.t0) / 2, (d.y1 - d.y0) / 2);
        colors.push(color.r, color.g, color.b); hrs.push(d.hr || 0);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(delta, 2));
  geo.setAttribute('extent', new THREE.Float32BufferAttribute(extent, 2));
  geo.setAttribute('tint', new THREE.Float32BufferAttribute(colors, 3)); geo.setAttribute('aHr', new THREE.Float32BufferAttribute(hrs, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uSignOn: SIGN_U.uSgLit, uOpenT: LIFE_U.uOpenT },
    vertexShader: `
      attribute vec2 extent; attribute vec3 tint; attribute float aHr; ${LIFE_GLSL}      varying vec2 offsetUV, halfSize; varying vec3 lamp;
      void main() {
        offsetUV = uv; halfSize = extent; lamp = tint * openOf(aHr);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 offsetUV, halfSize; varying vec3 lamp; uniform float uSignOn;
      void main() {
        vec2 dist = max(abs(offsetUV) - halfSize, 0.) / vec2(0.68, 0.52);
        float f = 1.0 - smoothstep(0.0, 1.0, length(dist));
        gl_FragColor = vec4(lamp * f * f * uSignOn, 1.0);
      }`,
  });
  return new THREE.Mesh(geo, mat);
}

// 간판 몸체(rules.js signBody의 상자) 가운데 지정한 판의 삼각형을 없앤다. 겹치지 않게 점 하나로 접는다.
// 담은 꼴(city/pack.js)이라 번호 배열에서 그 삼각형을 접는다. o: 자리를 잰 곳(세계 x, z)
export function carveHoles(geo, holes, o = [0, 0]) {
  if (!holes.length) return 0; const a = geo.attributes.position.array, ix = geo.index.array; let n = 0;
  for (let q = 0; q < ix.length; q += 3) {
    const i = ix[q] * 3, j = ix[q + 1] * 3, k = ix[q + 2] * 3, cx = (a[i] + a[j] + a[k]) / 3 + o[0], cy = (a[i + 1] + a[j + 1] + a[k + 1]) / 3, cz = -((a[i + 2] + a[j + 2] + a[k + 2]) / 3 + o[1]);
    for (const { e, t0, t1, o0, o1, y0, y1 } of holes) {
      const dx = cx - e.p[0], dz = cz - e.p[1], t = dx * e.t[0] + dz * e.t[1], u = dx * e.n[0] + dz * e.n[1];
      if (t > t0 - 0.02 && t < t1 + 0.02 && u > o0 - 0.02 && u < o1 + 0.02 && cy > y0 - 0.02 && cy < y1 + 0.02) { ix[q + 1] = ix[q + 2] = ix[q]; n++; break; }
    }
  }
  return n;
}
/** 간판 그림과 앞면을 만든다. 「무한 걷기」는 buildSignsSliced로 간판 하나마다 쉬어 가며 만든다. */
export function buildSigns(signs, hasFont, opt = {}) { const it = signSteps(signs, hasFont, opt); let r; while (!(r = it.next()).done); return r.value; }
export async function buildSignsSliced(signs, hasFont, opt, tick) { const it = signSteps(signs, hasFont, opt); let r; while (!(r = it.next()).done) await tick(); return r.value; }
export function* signSteps(signs, hasFont, opt = {}) {
  const size = opt.size || AT0; AT = size;
  if (!hasFont) console.warn('기본 글꼴로 간판 문자를 표시한다.');
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = AT;
  const g = canvas.getContext('2d'), items = planAll(signs, opt.rnd), A = { p: [], uv: [], c: [], s: [], g: [] }, report = [];
  box(g, '#171c27', 0, 0, AT, AT);
  pack(items);
  yield;
  for (const item of items) {
    const { d, at, shop, style, rect, side } = item;
    paint(g, item);
    if (item.vertical) paint(g, item, true);
    faces(A, item);
    report.push({ kind: d.kind, brand: item.brand, text: item.brand || shop.trade + ' ' + shop.name, at, y: d.y0, style, rect, side, bi: d.bi });
    yield; AT = size; // 쉬는 사이에 다른 구간이 AT를 바꿨을 수 있다
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(A.p, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(A.uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(A.c, 3)); geo.setAttribute('aS', new THREE.Float32BufferAttribute(A.s, 4)); geo.setAttribute('aG', new THREE.Float32BufferAttribute(A.g, 3));
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  const mat = new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, fog: true, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
  // 「낮과 밤」 켜진 간판(꼭짓점 밝기 0.3 넘음)은 낮에 꺼져서 둘레 밝기만큼만, 꺼진 간판은 둘레 밝기를 따른다
  mat.onBeforeCompile = sh => {
    signPatch(sh); sh.uniforms.uDirt = { value: dirtTex() }; Object.assign(sh.uniforms, LIFE_U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aS; attribute vec3 aG; varying vec4 vS; varying vec3 vG; flat varying float vSgO; ' + LIFE_GLSL).replace('#include <begin_vertex>', '#include <begin_vertex>\nvS = aS; vG = aG; vSgO = openOf(color.g * 255.0);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uDirt; varying vec4 vS; varying vec3 vG; flat varying float vSgO;').replace('#include <color_fragment>', AGE_GLSL);
  };
  mat.customProgramCacheKey = () => 'signAge4' + shadowKey();
  const mesh = new THREE.Mesh(geo, mat); // alphaTest: 비운 곳(파나소닉 골조)은 버린다
  mesh.add(spillMesh(items));
  return { mesh, report, canvas, holes: items.filter(it => it.hole).map(it => it.d) };
}
