// 「진짜 하늘」의 계산(2026-12-24, 예오스: 실제 같은 날씨와 하늘). 하늘색을 고르지 않고 공기가 햇빛을 흩는 것을 계산한다.
// 방법: S. Hillaire 2020 「A Scalable and Production Ready Sky and Atmosphere Rendering Technique」의 식(한 번 흩은 빛 + 여러 번 흩은 빛의 어림)을 자바스크립트로 옮겼다. 표는 작고 여러 프레임에 나눠 만든다.
// 공기의 값(같은 논문과 Bruneton 2008): 공기 분자(파랑을 많이 흩는다), 오존(초저녁이 파란 까닭), 먼지·물방울(지평선이 흰 까닭). 먼지의 양은 시정에서 온다(weather.js) → 안개 거리와 하늘 색이 한 숫자로 묶인다.
// 파장: 논문처럼 세 파장(680·550·440nm)을 화면의 빨강·초록·파랑으로 바로 쓰면 초저녁이 보라색이 된다. 다섯 파장으로 계산하고 눈의 색 감도(CIE 1931, Wyman 2013의 어림식)로 화면 색에 옮긴다.
//   분자는 파장의 네제곱에 반비례, 오존은 샤퓌 띠(600nm쯤이 가장 세다. 세기 비는 [Claude의 지식]). 이것이 블루아워를 파랗게 한다.
// 단위: 거리 km, 빛은 대기 밖 햇빛을 1로. three를 쓰지 않아 화면 없이 시험할 수 있다(tools/skytest.mjs).
const RG = 6360, RT = 6460, PI = Math.PI, HR = 8, HM = 1.2, NM = [650, 595, 540, 490, 440], N5 = 5, BR = NM.map(l => 13.558e-3 * (550 / l) ** 4), BO = [1.37e-3, 2.8e-3, 1.65e-3, 0.4e-3, 0.1e-3], SSA = 0.9, G = 0.7, ALB = 0.15;
const TW = 96, TH = 24, MW = 38, MD = 30, MH = 9, clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const VW = 48, VH = 48; // 하늘 표: 가로 = 해에서 옆으로 잰 각(0~180도, 제곱근), 세로 = 높이(0~90도, 제곱근)

/** 다섯 파장 → 화면의 선형 빨강·초록·파랑. 대기 밖 햇빛이 흰색(1, 1, 1)이 되게 맞춘다 */
const TO = (() => {
  const g = (x, m, a, b) => Math.exp(-0.5 * ((x - m) / (x < m ? a : b)) ** 2), X = l => 1.056 * g(l, 599.8, 37.9, 31) + 0.362 * g(l, 442, 16, 26.7) - 0.065 * g(l, 501.1, 20.4, 26.2), Y = l => 0.821 * g(l, 568.8, 46.9, 40.5) + 0.286 * g(l, 530.9, 16.3, 31.1), Z = l => 1.217 * g(l, 437, 11.8, 36) + 0.681 * g(l, 459, 26, 13.8), sun = l => 1 / (l ** 5 * (Math.exp(14387770 / (l * 5778)) - 1));
  const M = [[3.2406, -1.5372, -0.4986], [-0.9689, 1.8758, 0.0415], [0.0557, -0.204, 1.057]], R = [0, 1, 2].map(() => new Array(N5).fill(0)); for (let l = 385; l <= 745; l += 2) { const v = [X(l), Y(l), Z(l)].map(x => x * sun(l)); let w = new Array(N5).fill(0); if (l >= NM[0]) w[0] = 1; else if (l <= NM[N5 - 1]) w[N5 - 1] = 1; else for (let i = 1; i < N5; i++) if (l >= NM[i]) { const t = (l - NM[i]) / (NM[i - 1] - NM[i]); w[i - 1] = t; w[i] = 1 - t; break; } for (let c = 0; c < 3; c++) { const q = M[c][0] * v[0] + M[c][1] * v[1] + M[c][2] * v[2]; for (let i = 0; i < N5; i++) R[c][i] += q * w[i]; } }
  const WB = [1.033,0.998,0.924]; // 카메라의 「태양광」 화이트밸런스: 갠 날 해가 60도일 때 땅이 받는 빛(해 + 하늘)을 흰색으로 본다
  return R.map((r, c) => { const s = r.reduce((a, x) => a + x, 0) * WB[c]; return r.map(x => x / s); });
})();
export const toRGB = (q, o) => { for (let c = 0; c < 3; c++) { const t = TO[c]; o[c] = Math.max(0, t[0] * q[0] + t[1] * q[1] + t[2] * q[2] + t[3] * q[3] + t[4] * q[4]); } return o; };

export class Atmos {
  /** haze: 땅에서 1km마다 흐려지는 몫(먼지·습기·비), wet: 0 마른 먼지(파랑을 더 흩는다) ~ 1 물방울(색 없음) */
  constructor() { this.haze = 0; this.T = new Float32Array(TW * TH * N5); this.M = new Float32Array(MW * MH * N5); this.view = new Float32Array(VW * VH * 4); this.next = new Float32Array(VW * VH * 4); this.row = 0; this.E = [0, 0, 0]; this.acc = [0, 0, 0]; }
  air(haze, wet = 0) { const g = this.table(haze, wet); while (!g.next().done); }
  /** 높이 h에서 먼지·분자·오존 → 흩는 값 sr·sm, 사라지는 값 ex */
  med(h, o) { const r = Math.exp(-h / HR), m = Math.exp(-h / HM), z = Math.max(0, 1 - Math.abs(h - 25) / 15); for (let i = 0; i < N5; i++) { const a = BR[i] * r, b = this.bm[i] * m; o[i] = a; o[N5 + i] = b * SSA; o[2 * N5 + i] = a + b + BO[i] * z; } }
  /** 공기가 바뀌면 표를 다시 만든다. 조금씩 쉬어 간다. 하는 동안에도 앞 표로 하늘을 그릴 수 있다 */
  *table(haze, wet) {
    const B = Object.create(Atmos.prototype); B.haze = haze; B.bm = NM.map(l => haze * (550 / l) ** (1.2 * (1 - wet))); B.T = new Float32Array(TW * TH * N5); B.M = this.M;
    const o = new Float64Array(15), T = B.T, H = Math.sqrt(RT * RT - RG * RG);
    for (let j = 0; j < TH; j++, yield) for (let i = 0; i < TW; i++) { // 대기를 빠져나가는 동안 남는 빛
      const rho = (H * j) / (TH - 1), r = Math.sqrt(rho * rho + RG * RG), d0 = RT - r, d1 = rho + H, d = Math.max(1e-4, d0 + ((d1 - d0) * i) / (TW - 1)), mu = clamp((H * H - rho * rho - d * d) / (2 * r * d), -1, 1), t = [0, 0, 0, 0, 0], n = 28; let pr = 0;
      for (let k = 0; k < n; k++) { const u = (k + 1) / n, x = d * u * u, dx = x - pr, mid = pr + dx / 2, h = Math.sqrt(r * r + mid * mid + 2 * r * mid * mu) - RG; pr = x; B.med(h, o); for (let c = 0; c < N5; c++) t[c] += o[2 * N5 + c] * dx; }
      for (let c = 0; c < N5; c++) T[(j * TW + i) * N5 + c] = Math.exp(-t[c]);
    }
    const L = [0, 0, 0, 0, 0], F = [0, 0, 0, 0, 0], dirs = []; for (let a = 0; a < 4; a++) for (let b = 0; b < 8; b++) { const z = 1 - (2 * (a + 0.5)) / 4, s = Math.sqrt(1 - z * z), p = (b * PI) / 4; dirs.push([s * Math.cos(p), z, s * Math.sin(p)]); }
    const m2 = new Float32Array(MW * MH * N5);
    for (let j = 0; j < MH; j++) for (let i = 0; i < MW; i++) { // 여러 번 흩어진 빛
      const h = 0.01 + 99 * (j / (MH - 1)) ** 2, cs = i <= MD ? -0.35 + (0.42 * i) / MD : 0.07 + (0.93 * (i - MD)) / (MW - 1 - MD), ss = Math.sqrt(1 - cs * cs); L.fill(0); F.fill(0); if (i % 6 === 0) yield;
      for (const d of dirs) B.march(h, d, [ss, cs, 0], 14, (c, l, f) => { L[c] += l / dirs.length; F[c] += f / dirs.length; }); for (let c = 0; c < N5; c++) m2[(j * MW + i) * N5 + c] = Math.log(L[c] / (1 - Math.min(0.95, F[c])) + 1e-13);
    }
    this.haze = haze; this.wet = wet; this.bm = B.bm; this.T = T; this.M = m2;
  }
  /** 높이 h, 천정각 코사인 mu 방향으로 대기 밖까지 남는 빛. 땅에 가리면 0 */
  trans(h, mu, out) {
    const r = RG + clamp(h, 0, 99.9), hor = -Math.sqrt(Math.max(0, 1 - (RG * RG) / (r * r))), H = Math.sqrt(RT * RT - RG * RG), rho = Math.sqrt(r * r - RG * RG), m = Math.max(mu, hor), d = -r * m + Math.sqrt(Math.max(0, r * r * (m * m - 1) + RT * RT)), d0 = RT - r, d1 = rho + H, x = clamp((d - d0) / (d1 - d0), 0, 1) * (TW - 1), y = clamp(rho / H, 0, 1) * (TH - 1), i = Math.min(TW - 2, x | 0), j = Math.min(TH - 2, y | 0), fx = x - i, fy = y - j, T = this.T, a = (j * TW + i) * N5, b = a + TW * N5;
    const vis = clamp((mu - hor) / 0.0093 + 0.5, 0, 1); for (let c = 0; c < N5; c++) out[c] = vis * ((T[a + c] * (1 - fx) + T[a + N5 + c] * fx) * (1 - fy) + (T[b + c] * (1 - fx) + T[b + N5 + c] * fx) * fy); return out;
  }
  /** 높이 h에서 본 햇빛(화면 색) */
  sun(h, mu) { return toRGB(this.trans(h, mu, []), []); }
  multi(h, cs, out) { const x = cs < 0.07 ? Math.max(0, ((cs + 0.35) / 0.42) * MD) : MD + ((cs - 0.07) / 0.93) * (MW - 1 - MD), y = Math.sqrt(clamp(h / 99, 0, 1)) * (MH - 1), i = Math.min(MW - 2, x | 0), j = Math.min(MH - 2, y | 0), fx = x - i, fy = y - j, M = this.M, a = (j * MW + i) * N5, b = a + MW * N5; for (let c = 0; c < N5; c++) out[c] = Math.exp((M[a + c] * (1 - fx) + M[a + N5 + c] * fx) * (1 - fy) + (M[b + c] * (1 - fx) + M[b + N5 + c] * fx) * fy); return out; } // 해질 무렵은 촘촘히, 로그로 잇는다(빛이 3도에 열 배씩 준다)
  /** 표를 만들 때: 모든 쪽으로 고르게 흩는다고 보고 훑는다 */
  march(h0, d, s, n, add) {
    const r0 = RG + h0, b = r0 * d[1], g = b * b - r0 * r0 + RG * RG, hit = g > 0 && d[1] < 0, len = hit ? -b - Math.sqrt(g) : -b + Math.sqrt(b * b - r0 * r0 + RT * RT), o = new Float64Array(15), t = [1, 1, 1, 1, 1], S = [0, 0, 0]; let pr = 0; const up = [0, 0, 0];
    for (let k = 0; k < n; k++) { const u = (k + 1) / n, x = len * u * u, dx = x - pr, m = pr + dx / 2; pr = x; const px = d[0] * m, py = r0 + d[1] * m, pz = d[2] * m, r = Math.sqrt(px * px + py * py + pz * pz), h = r - RG; this.med(h, o); this.trans(h, (px * s[0] + py * s[1] + pz * s[2]) / r, S); for (let c = 0; c < N5; c++) { const sc = o[c] + o[N5 + c], e = Math.exp(-o[2 * N5 + c] * dx), k1 = ((1 - e) / Math.max(1e-9, o[2 * N5 + c])) * t[c]; add(c, (sc * S[c] * k1) / (4 * PI), sc * k1); t[c] *= e; } }
    if (hit) { up[0] = d[0] * len; up[1] = r0 + d[1] * len; const mu = (up[0] * s[0] + up[1] * s[1]) / RG; this.trans(0, mu, S); for (let c = 0; c < N5; c++) add(c, (t[c] * S[c] * Math.max(0, mu) * ALB) / PI, 0); }
  }
  /** 하늘 한 방향의 빛. el 높이(라디안), az 해에서 옆으로 잰 각, sy 해 높이의 사인 */
  sky(el, az, sy, out, h0 = 0.03) {
    const cy = Math.sqrt(1 - sy * sy), dy = Math.sin(el), dh = Math.cos(el), dx = dh * Math.cos(az), dz = dh * Math.sin(az), nu = dx * cy + dy * sy, r0 = RG + h0, b = r0 * dy, len = -b + Math.sqrt(b * b - r0 * r0 + RT * RT), n = 26, o = this._o || (this._o = new Float64Array(15)), S = this._s || (this._s = [0, 0, 0]), Q = this._q || (this._q = [0, 0, 0]);
    const pR = (3 / (16 * PI)) * (1 + nu * nu), g = G, pM = ((3 / (8 * PI)) * ((1 - g * g) * (1 + nu * nu))) / ((2 + g * g) * (1 + g * g - 2 * g * nu) ** 1.5); const tt = this._t || (this._t = new Float64Array(N5)); tt.fill(1); let pr = 0; for (let c = 0; c < N5; c++) out[c] = 0;
    for (let k = 0; k < n; k++) { const u = (k + 1) / n, x = len * u * u * u, m = (pr + x) / 2, d = x - pr; pr = x; const px = dx * m, py = r0 + dy * m, pz = dz * m, r = Math.sqrt(px * px + py * py + pz * pz), h = r - RG, mu = (px * cy + py * sy) / r; this.med(h, o); this.trans(h, mu, S); this.multi(h, mu, Q);
      for (let c = 0; c < N5; c++) { const e = Math.exp(-o[2 * N5 + c] * d), t = tt[c], src = (o[c] * pR + o[N5 + c] * pM) * S[c] + (o[c] + o[N5 + c]) * Q[c]; out[c] += (t * src * (1 - e)) / Math.max(1e-9, o[2 * N5 + c]); tt[c] *= e; } }
    return out;
  }
  /** 하늘 표를 rows줄 만큼 만든다. 한 장이 끝나면 true (E: 땅이 하늘에서 받는 빛) */
  build(sy, rows = VH) {
    if (!this.row) { this.sy = sy; this.acc.fill(0); } const q = [0, 0, 0, 0, 0], o = [0, 0, 0], N = this.next;
    for (; rows-- > 0 && this.row < VH; this.row++) { const v = this.row / (VH - 1), el = (v * v * PI) / 2, w = ((2 * v * PI) / 2 / (VH - 1)) * Math.sin(el) * Math.cos(el); for (let i = 0; i < VW; i++) { const u = i / (VW - 1), az = u * u * PI; this.sky(el, az, this.sy, q); toRGB(q, o); const k = (this.row * VW + i) * 4, W2 = w * ((2 * u * PI) / (VW - 1)) * 2 * (i === VW - 1 ? 0.5 : 1); for (let c = 0; c < 3; c++) { N[k + c] = o[c]; this.acc[c] += o[c] * W2; } N[k + 3] = 1; } }
    if (this.row < VH) return false; this.row = 0; [this.view, this.next] = [this.next, this.view]; this.E = this.acc.slice(); return true;
  }
  /** 표에서 읽기 */
  read(el, az, out) { const x = Math.sqrt(clamp(az / PI, 0, 1)) * (VW - 1), y = Math.sqrt(clamp(el / (PI / 2), 0, 1)) * (VH - 1), i = Math.min(VW - 2, x | 0), j = Math.min(VH - 2, y | 0), fx = x - i, fy = y - j, V = this.view, a = (j * VW + i) * 4, b = a + VW * 4; for (let c = 0; c < 3; c++) out[c] = (V[a + c] * (1 - fx) + V[a + 4 + c] * fx) * (1 - fy) + (V[b + c] * (1 - fx) + V[b + 4 + c] * fx) * fy; return out; }
}

// ── 해의 길 ── 요코하마(북위 35.44, 동경 139.64). 날짜 doy = 1월 1일부터의 날
export const SITE = { lat: 35.44, lon: 139.64, tz: 135 };
/** 그날의 해: 적위와 남중 시각(시) */
export function sunDay(doy) { const g = (2 * PI * (doy - 1)) / 365, dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g), eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g)); return { dec, noon: 12 - (SITE.lon - SITE.tz) / 15 - eq / 60 }; }
/** 시각 h(시)의 방향 [동, 북, 위] */
export function sunAt(D, h) { const H = ((h - D.noon) * PI) / 12, la = (SITE.lat * PI) / 180, sd = Math.sin(D.dec), cd = Math.cos(D.dec); return [-cd * Math.sin(H), sd * Math.cos(la) - cd * Math.cos(H) * Math.sin(la), sd * Math.sin(la) + cd * Math.cos(H) * Math.cos(la)]; }
/** 해가 높이 el(도)에 오는 시각. eve: 저녁이면 true. 거기까지 안 내려가면 null */
export function hourAt(D, el, eve) { const la = (SITE.lat * PI) / 180, c = (Math.sin((el * PI) / 180) - Math.sin(D.dec) * Math.sin(la)) / (Math.cos(D.dec) * Math.cos(la)); if (Math.abs(c) > 1) return null; const H = (Math.acos(c) * 12) / PI; return D.noon + (eve ? H : -H); }
