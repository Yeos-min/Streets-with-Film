// 건물 다시 만들기(본선 19, 2026-12-23): 종류 × 지은 해 표. 한 줄이 「그해 그 종류가 어떻게 생겼나」다. design()은 이 표를 읽어 앞면을 부품 목록(m 단위)으로 내고,
// 2D 확인 그림(tools/kitsheet.mjs)과 3D 조립이 같은 목록을 읽는다. 근거: 조사/2026-12-23_건물_연대별.md · 2026-12-23_가게빌딩_2000년대.md · 2026-12-23_건물_종류표.md
//   [조] 조사한 숫자  [사] 사진에서 봄  [C] Claude가 정함
/** 해마다 바뀌는 재료의 몫. at(표, 해)가 그해의 [값, 몫] 목록을 섞어 준다 */
export const mix = (tab, y) => { const k = Object.keys(tab).map(Number).sort((a, b) => a - b); let i = k.findIndex(v => v > y); if (i === 0) return tab[k[0]]; if (i < 0) return tab[k[k.length - 1]]; const a = tab[k[i - 1]], b = tab[k[i]], t = (y - k[i - 1]) / (k[i] - k[i - 1]), o = {}; for (const q in a) o[q] = (o[q] || 0) + a[q] * (1 - t); for (const q in b) o[q] = (o[q] || 0) + b[q] * t; return o; };
export const pickMix = (o, r) => { let s = 0; for (const k in o) s += o[k]; let v = r() * s; for (const k in o) if ((v -= o[k]) <= 0) return k; return Object.keys(o)[0]; };

// 창틀: 은색은 70년대 중반까지, 색 있는 창틀 74년 11 → 77년 55 → 83년 95%, 흰색은 80년대부터 [조]. 옛 건물도 창틀은 갈아 끼운 것이 많다(refit) [C]
export const SASH = { 1960: { silver: 1 }, 1974: { silver: 89, bronze: 11 }, 1977: { silver: 45, bronze: 55 }, 1983: { silver: 5, bronze: 80, white: 10, black: 5 }, 1992: { bronze: 50, white: 25, silver: 15, black: 10 }, 2000: { bronze: 35, white: 25, silver: 28, black: 12 } };
export const SASHC = { silver: '#bfc4c6', bronze: '#4b3b30', white: '#eceae3', black: '#2c2d30', wood: '#7a5a3c' };

// 집의 벽: 모르타르 80년까지 60%↑ → 83년 45.5%, 판벽 80년 12 → 83년 25 → 90년대 뒤쪽 8할 [조]. 60년대까지는 판자·함석도 [사]
export const HWALL = { 1950: { board: 45, mortar: 40, tin: 15 }, 1965: { board: 15, mortar: 68, tin: 17 }, 1975: { mortar: 84, tin: 8, board: 8 }, 1983: { mortar: 62, siding: 25, tile: 13 }, 1990: { mortar: 42, siding: 45, tile: 13 }, 1998: { siding: 78, mortar: 16, tile: 6 } };
export const HWALLC = { mortar: ['#d9cfb8', '#cfc8ba', '#e2dccd', '#c9bfa6', '#d6d3c8', '#c8c4b4'], siding: ['#e6e0d2', '#d8cdb9', '#cfd2cf', '#e9e6de', '#c9b79f', '#bfc3b8'], board: ['#5b4636', '#4a3a2e', '#6b5542'], tin: ['#6f5b4c', '#5e6f78', '#7c6a55', '#54695e'], tile: ['#a98a72', '#c9b7a0', '#8f6b58'] };
// 집의 지붕: 80년쯤까지 기와, 그 뒤 슬레이트 [조·글]. 함석은 싼 집 [C]
export const HROOF = { 1950: { kawara: 80, tin: 20 }, 1975: { kawara: 72, tin: 16, slate: 12 }, 1985: { kawara: 42, slate: 52, tin: 6 }, 1998: { slate: 74, kawara: 18, tin: 8 } };
export const HROOFC = { kawara: ['#4d5358', '#5a5f63', '#3f474e', '#6b4a3c', '#33475a'], slate: ['#55575a', '#5b4a42', '#4b5a52', '#6a4f48'], tin: ['#7d4a3a', '#4f6470', '#5d6b57', '#6e6255'] };

// 목조 아파트(2층): 도쿄 세타가야구 미나미카라스야마의 재래 목조 130채를 직접 세어 본 몫(朴炳順·松村秀一 2002, 표 3. 1997~2000년 조사) [조]. 1965·1975·1985·1995 = 70년까지·70·80·90년대
export const WALKUP = {
  corridor: { 1965: { in: 56, out: 44 }, 1975: { in: 13, out: 76, none: 11 }, 1985: { in: 3, out: 86, none: 11 }, 1995: { out: 70, none: 10, core: 20 } }, // in 실내 복도, out 바깥 복도, none 집마다 문, core 계단실
  cover: { 1965: { eave: 70, under: 30 }, 1975: { eave: 55, under: 38, bare: 7 }, 1985: { eave: 71, under: 22, bare: 7 }, 1995: { under: 42, eave: 33, bare: 25 } }, // 바깥 복도 위: eave 따로 붙인 처마, under 본 지붕 밑, bare 없음
  stair: { 1965: { side: 42, front: 58 }, 1975: { side: 37, front: 63 }, 1985: { side: 40, front: 60 }, 1995: { side: 50, front: 50 } }, // side 박공벽 쪽, front 긴 벽 쪽
  roof: { 1965: { gable: 88, hip: 12 }, 1975: { gable: 80, hip: 20 }, 1985: { gable: 50, hip: 50 }, 1995: { gable: 47, hip: 53 } },
  top: { 1965: { tin: 28, kawara: 68, slate: 4 }, 1975: { tin: 41, kawara: 57, slate: 2 }, 1985: { tin: 32, kawara: 31, slate: 37 }, 1995: { tin: 10, kawara: 20, slate: 70 } },
  wall: { 1965: { board: 14, tin: 14, mortar: 68, siding: 4 }, 1975: { tin: 7, mortar: 85, siding: 8 }, 1985: { tin: 8, mortar: 80, siding: 12 }, 1995: { mortar: 29, siding: 71 } },
  tone: { 1965: { cream: 52, warm: 42, cool: 6 }, 1975: { cream: 52, warm: 39, gray: 9 }, 1985: { cream: 75, warm: 22, gray: 3 }, 1995: { cream: 60, gray: 30, warm: 10 } },
  sash: { 1965: { wood: 80, half: 16, alu: 4 }, 1975: { wood: 20, half: 31, alu: 49 }, 1985: { wood: 5, half: 23, alu: 72 }, 1995: { alu: 100 } },
  door: { 1965: { wood: 100 }, 1975: { wood: 69, steel: 31 }, 1985: { wood: 26, steel: 74 }, 1995: { steel: 100 } },
  hood: { 1965: 92, 1975: 84, 1985: 77, 1995: 12 }, rail: { 1965: 96, 1975: 93, 1985: 67, 1995: 45 }, amado: { 1965: 90, 1975: 85, 1985: 60, 1995: 25 }, // 창 위 차양 / 창 난간 / 덧문 집(셔터는 뺀다) (%)
  deck: { 1965: { no: 92, full: 8 }, 1975: { no: 69, full: 13, win: 18 }, 1985: { no: 51, full: 35, win: 14 }, 1995: { no: 31, full: 32, win: 37 } }, // 뒤쪽 발코니
  shop: { 1965: 16, 1975: 11, 1985: 5, 1995: 0 },
};
export const WALKC = { cream: ['#ddd5c0', '#e3dccb', '#d9d3c4', '#e6e2d6'], warm: ['#cdb698', '#c4a585', '#b99f88', '#d2bca0'], gray: ['#b9bab5', '#c4c4be'], cool: ['#a9b6b3', '#b3bcbf'] };
/** 해마다 바뀌는 숫자 하나(%)를 0~1로 */
export const pct = (tab, y) => { const k = Object.keys(tab).map(Number).sort((a, b) => a - b), i = k.findIndex(v => v > y); if (i === 0) return tab[k[0]] / 100; if (i < 0) return tab[k.at(-1)] / 100; const t = (y - k[i - 1]) / (k[i] - k[i - 1]); return (tab[k[i - 1]] * (1 - t) + tab[k[i]] * t) / 100; };

// 큰 집(맨션)의 벽: 60~70년대 뿜칠, 80년대 갈색 벽돌풍 타일, 45mm 작은 타일이 표준, 90년대는 옅은 두 색 [조·글, 사]
export const MWALL = { 1960: { spray: 92, brick: 8 }, 1972: { spray: 70, brick: 30 }, 1982: { spray: 18, brick: 46, small: 36 }, 1990: { small: 62, brick: 26, spray: 12 }, 1998: { small: 88, brick: 8, spray: 4 } };
export const MWALLC = { spray: ['#ddd8ca', '#cfcabd', '#e4e1d8', '#d8cdb6', '#c4c6c2'], brick: ['#b0714f', '#a5654a', '#bd8460', '#9a6e58', '#c49470', '#8f6450'], small: ['#cdbfa8', '#d9d2c4', '#b9a48b', '#c4c0b8', '#d3b9a6', '#a39a8e'] };
// 난간: 세로 쇠창살 → 바른 벽 난간 → 타일 난간 → 알루미늄 살·판 → 유리(2000년 무렵) [사]
export const RAIL = { 1960: { bars: 70, solid: 30 }, 1973: { bars: 45, solid: 45, panel: 10 }, 1984: { solid: 66, bars: 18, panel: 16 }, 1994: { solid: 48, panel: 32, bars: 20 }, 2000: { solid: 36, panel: 34, bars: 14, glass: 16 } };

// 빌딩의 벽과 창: 60년대 구멍창, 70년대 띠창과 콘크리트 격자, 80년대 타일과 짙은 유리, 90년대 유리벽·알루미늄 판 [사. 몫은 C]
export const BFACE = { 1960: { punch: 70, ribbon: 30 }, 1970: { punch: 38, ribbon: 44, grid: 18 }, 1980: { ribbon: 42, punch: 30, grid: 22, curtain: 6 }, 1990: { ribbon: 26, punch: 30, grid: 14, curtain: 30 }, 1999: { curtain: 46, ribbon: 20, punch: 24, grid: 10 } };
export const BWALL = { 1960: { mosaic: 55, spray: 45 }, 1972: { spray: 48, mosaic: 26, brick: 26 }, 1984: { brick: 40, small: 38, spray: 22 }, 1994: { small: 44, metal: 36, brick: 12, spray: 8 } };
export const BWALLC = { mosaic: ['#cfd3cd', '#d8d0bd', '#b9c4c2', '#c9b9a4'], spray: ['#d2cdc0', '#c5c2b8', '#dcd7c9', '#b8b4aa'], brick: ['#94675a', '#a2745a', '#85655a', '#b48a6d'], small: ['#b8b2a6', '#cfc8ba', '#9d9489', '#c6a994', '#8b8f90'], metal: ['#b6bcc0', '#d4d7d8', '#8d969c'] };
export const GLASS = { 1960: '#5d7480', 1975: '#55676f', 1984: '#4e4a45', 1995: '#4f7387' };

// 종류: 층, 앞면 폭(m), 층 높이 [1층, 위층](코덱스 조사: 주거 3.04m·사무 3.5m·상업 4m↑ [조]), 지은 해의 몫(1970까지·70·80·90년대. 집과 공동주택은 1998년 도쿄 표 [조], 나머지 [C])
export const KINDS = {
  house: { n: '단독주택', F: [2, 3], w: [5.5, 11], fh: [2.85, 2.75], era: [32, 29, 25, 15] },
  walkup: { n: '목조 아파트', F: [2, 2], w: [7, 15], fh: [2.75, 2.7], era: [15, 28, 34, 23] },
  kanban: { n: '목조 가게집', F: [2, 3], w: [4, 9], fh: [3.2, 2.8], era: [66, 22, 9, 3] },
  shoprc: { n: '콘크리트 가게집', F: [3, 5], w: [5, 12], fh: [3.5, 3], era: [16, 38, 32, 14] },
  corpo: { n: '작은 맨션', F: [3, 5], w: [9, 20], fh: [3, 2.85], era: [20, 22, 36, 22] },
  mansion: { n: '맨션', F: [6, 14], w: [14, 34], fh: [3.6, 2.9], era: [5, 26, 37, 32] },
  slim: { n: '좁은 맨션', F: [6, 11], w: [6, 9.5], fh: [3.5, 2.85], era: [4, 22, 44, 30] },
  zakkyo: { n: '잡거 빌딩', F: [4, 9], w: [6, 13], fh: [3.6, 3.3], era: [18, 34, 32, 16] },
  office: { n: '사무 빌딩', F: [5, 9], w: [10, 26], fh: [4, 3.55], era: [18, 30, 32, 20] },
  hall: { n: '저층 매장', F: [1, 3], w: [12, 28], fh: [4.4, 3.9], era: [8, 30, 34, 28] },
  works: { n: '작은 공장·창고', F: [1, 3], w: [8, 18], fh: [4, 3], era: [36, 36, 20, 8] },
};
/** 지은 해: 종류의 몫에서 연대를 뽑고 그 안에서 고르게. 1970까지는 1952~70 */
export const yearOf = (kind, r) => { const e = KINDS[kind].era, s = e.reduce((a, b) => a + b, 0); let v = r() * s, i = 0; while (i < 3 && (v -= e[i]) > 0) i++; const [a, b] = [[1952, 1970], [1971, 1980], [1981, 1990], [1991, 2001]][i]; return Math.floor(a + (b - a + 1) * r()); };
