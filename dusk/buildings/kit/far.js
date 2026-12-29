// 새 건물을 멀리서 보는 꼴(2026-12-24, 본선 19). 따로 규칙을 두지 않고 generateKit을 그대로 돌리되, 잔 부품은 버리고 창은 셰이더가 그리게 벽에 싣는다.
// 그래서 덩치·벽 색·창 자리·켜진 방·간판 색·지붕이 가까이 갔을 때와 같다(전에는 rules.js farBuild가 예전 건물을 세웠다).
import { Batch, W, lin, mixc } from '../../../src/util.js';
import { DOORS } from '../../city/farbuild.js';

/** 아무것도 안 그리는 묶음(문틀·난간 살·물건) */
export class Noop extends Batch { tri() {} cap() {} bars() {} barsAt() {} cell() {} cellAt() {} }

/** 큰 면만 FarBatch로 넘기는 묶음 */
export class KitFar extends Batch {
  /** lod: 가까운 구획의 먼 블록(100m쯤부터 보인다). 한 구획 밖(180m~)보다 잔 면까지 남긴다: 0.3㎡, 두께 12cm */
  constructor(FB, lod = false) { super(); this.FB = FB; this.lod = this.nosign = lod; this.min = lod ? 0.3 : Math.max(0.9, FB.min); }
  tri(a, b, c, col) { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; if (Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) < 2 * this.min) return; this.FB.aux = this.aux; this.FB.tri(a, b, c, col); this.FB.aux = 0; }
  erect(e, t0, t1, y0, y1, off, col) { if ((t1 - t0) * (y1 - y0) > (this.lod ? 0.6 : 2)) super.erect(e, t0, t1, y0, y1, off, col); }
  ebox(e, t0, t1, o0, o1, y0, y1, col, top = col) {
    const x = t1 - t0, z = o1 - o0, y = y1 - y0, p = (t, o) => this.pt(e, t, o);
    if (this.lod) { if (y < 0.12 || Math.max(x * y, z * y, x * z) < 0.7) return; if (x * y > 0.35) { this.vquad(p(t0, o1), p(t1, o1), y0, y1, col); if (o0 > 0.3 || o0 < -0.02) this.vquad(p(t1, o0), p(t0, o0), y0, y1, col); /* 옥상 턱의 안쪽 면도 */ } if (z * y > 0.35) { this.vquad(p(t0, o0), p(t0, o1), y0, y1, col); this.vquad(p(t1, o1), p(t1, o0), y0, y1, col); } if (x * z > 0.35) { this.quadUp(W(p(t0, o0), y1), W(p(t1, o0), y1), W(p(t1, o1), y1), W(p(t0, o1), y1), top); if (y0 > 2 && z > 0.6) this.quadDn(W(p(t0, o0), y0), W(p(t1, o0), y0), W(p(t1, o1), y0), W(p(t0, o1), y0), col); } return; }
    if (y < 0.35 || Math.max(x * y, z * y) < 2.5) return; if (x * y > 2) { this.vquad(p(t0, o1), p(t1, o1), y0, y1, col); if (z > 1.5) this.vquad(p(t1, o0), p(t0, o0), y0, y1, col); } if (z * y > 2) { this.vquad(p(t0, o0), p(t0, o1), y0, y1, col); this.vquad(p(t1, o1), p(t1, o0), y0, y1, col); } if (x * z > 2) this.quadUp(W(p(t0, o0), y1), W(p(t1, o0), y1), W(p(t1, o1), y1), W(p(t0, o1), y1), top);
  }
  /** 아래를 보는 네모(발코니 밑) */
  quadDn(a, b, c, d, col) { const up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) > 0; up ? this.quad(a, d, c, b, col) : this.quad(a, b, c, d, col); }
  eslope() {} eramp() {} cyl(c, y0, y1, r0, r1, seg, col) { if ((y1 - y0) * (r0 + r1) > 2) this.obox(c, [1, 0], (r0 + r1) * 0.45, (r0 + r1) * 0.45, y0, y1, col); }
  /** 간판: 글자는 못 읽는 거리라 바탕색에 글자 색을 조금 섞은 빛나는 면 */
  sign(d) {
    if (this.nosign) return; // 가까운 구획의 먼 블록(city/blocklod.js): 간판은 진짜 간판을 그대로 쓴다
    const { e, t0, t1, o0, o1, y0, y1, own } = d, w = t1 - t0, h = y1 - y0, v = d.kind === 'vsign'; if ((v ? o1 - o0 : w) * h < (v ? 0.8 : 1.2)) return; const c = mixc(lin(own.c || '#f2efe6'), lin(own.f || '#333333'), own.st === 'letters' ? 0.5 : 0.1), F = this.FB, z = [0, 0, 0, 0], q = lin(own.c || '#f2efe6'), lum = 0.2126 * q[0] + 0.7152 * q[1] + 0.0722 * q[2], light = !d.lit ? 0.21 : Math.min(2.7, 1.22 * Math.pow(0.85 / Math.max(lum, 0.02), 0.45)) * Math.max(0.5, Math.min(0.85, 1.05 - w * h * 0.035)); /* 밝기는 signs.js faces와 같은 식 */ F.w = { p: e.p, t: e.t, f0: [10, 1, 0, 1], f1: [light, 0, 0, d.hr || 0] /* 넷째: 시간표 번호(life.js) */, f2: z, f4: z };
    const p = (t, o) => this.pt(e, t, o); if (v) { F.vquad(p(t0, o0), p(t0, o1), y0, y1, c); F.vquad(p(t1, o1), p(t1, o0), y0, y1, c); } else { F.vquad(p(t0, o1), p(t1, o1), y0, y1, c); if (d.kind === 'board') F.vquad(p(t1, o0), p(t0, o0), y0, y1, c); } F.w = null;
  }
}

const TY = { house: 0, zakkyo: 1, mansion: 2, office: 3, low: 4 };
/** 층마다 싣는 여섯 자리(farbuild.js farWall이 읽는다). 0이면 창이 없다.
 * - 홀수: 켜진 창. 1 + 2·흰 등 + 4·무늬(rules2-base.js roomLights의 style 16가지 그대로). 가까이서 볼 때와 같은 창이 같은 색으로 켜진다(2026-12-26. 전에는 무늬를 반만 실어서 가까이 가면 불빛 색이 바뀌었다)
 * - 2 + 4·k: 꺼진 창. k는 커튼: 0 없음, 1 레이스, 2 두꺼운 것(citymats.js의 h와 같은 몫), 3~5 거기에 양옆으로 걷은 커튼, 6·7 거기에 내린 블라인드(build.js pane)
 * - 4·k: 문. k 1~8 색(DOORS), 12~15 불 켜진 현관 유리 */
const code = q => {
  const v = q.lit, cur = q.cur || 0; if (q.door) { const c = lin(q.door); let m = 0, d = 9; DOORS.forEach((k, i) => { const e = Math.abs(k[0] - c[0]) + Math.abs(k[1] - c[1]) + Math.abs(k[2] - c[2]); if (e < d) { d = e; m = i; } }); return 4 * (m + 1); }
  if (v > 0.2 && v < 0.5) return 4 * (12 + Math.max(0, Math.min(3, Math.round((v - 0.27) / 0.05))));
  if (v >= 3 || v <= 0) { const h = v * 37.1 - Math.floor(v * 37.1), k = h > 0.86 ? 2 : h > 0.42 ? 1 : 0; return 2 + 4 * (cur === 2 ? 6 + (k ? 1 : 0) : cur ? 3 + k : k); }
  const cool = v > 0.5; return 1 + (cool ? 2 : 0) + 4 * (Math.max(0, Math.round((v - (cool ? 0.982 : 0.001)) * 1e6 - 0.5)) % 16);
};

/** 변 하나의 벽: 창을 층마다 같은 자리끼리 기둥으로 묶고, 기둥 하나를 벽 한 조각으로 세운다. 층마다 창이 있는지·켜졌는지는 f4에 담는다 */
export function farSkin(S, e, t, walls, dx, colOf, auxOf = () => 0) {
  const { FB, b, fh } = S, wins = S.fw.get(e) || [], F0 = t.from, F1 = t.to, wall = (x, y) => { let q = null; for (const w of walls) if (w.x0 - dx <= x && w.x1 - dx >= x && w.y0 <= y && w.y1 >= y) q = w; return q || walls[0]; };
  const same = k => walls.map(w => (w.y0 <= (k + 0.5) * fh && w.y1 >= (k + 0.5) * fh ? 1 : 0)).join(''), groups = []; for (let k = F0; k < F1; k++) { const g = groups.at(-1), s = same(k); if (g && k > 1 && g.s === s && k - g.k < 12) g.to = k + 1; else groups.push({ k, to: k + 1, s }); }
  const base = { f0: [TY[b.type] + 1, fh, ((b.seed >>> 4) % 97), 1], f1: [0, 0, 0, 0], f2: [5, 0, S.deck.get(e) || 0, 0], f4: [0, 0, 0] };
  for (const g of groups) {
    const L = wins.map(w => ({ ...w, k: Math.floor((w.y0 + 0.02) / fh) })).filter(w => w.k >= g.k && w.k < g.to).sort((p, q) => p.a - q.a), cols = [], ym = (g.k + 0.5) * fh, lo = g.k ? g.k * fh : -2, hi = g.to * fh;
    for (const w of L) { const c = cols.at(-1); if (c && w.a < c.c - 0.05) { c.c = Math.max(c.c, w.c); c.l.push(w); } else cols.push({ c: w.c, l: [w] }); }
    if (!cols.length) { FB.aux = auxOf(wall(e.len / 2, ym)); FB.strip(e, 0, e.len, lo, hi, colOf(wall(e.len / 2, ym)), { ...base, f2: g.k ? base.f2 : [0, 0, 0, 0], y0: g.k * fh }); continue; } let x = 0;
    cols.forEach((c, i) => {
      const V = new Map(); for (const w of c.l) { const key = Math.round((w.c - w.a) * 3) + ',' + Math.round((w.y0 - w.k * fh) * 3), o = V.get(key) || { s: 0, l: [] }; o.s += (w.c - w.a) * (w.y1 - w.y0); o.l.push(w); V.set(key, o); }
      const best = [...V.values()].sort((p, q) => q.s - p.s)[0], w = best.l[0], end = i === cols.length - 1 ? e.len : (Math.max(...c.l.map(q => q.c)) + cols[i + 1].l[0].a) / 2, f4 = [0, 0, 0], seen = new Set(); if (!w.shop) for (const q of best.l) { const j = q.k - g.k; if (!seen.has(j)) { seen.add(j); f4[j >> 2] += code(q) * 64 ** (j & 3); } }
      FB.aux = auxOf(wall((w.a + w.c) / 2, ym)); FB.strip(e, x, end, lo, hi, colOf(wall((w.a + w.c) / 2, ym)), { f0: [base.f0[0], fh, base.f0[2], Math.min(120, w.n || 1)], f1: [w.c - w.a, w.y1 - w.y0, w.y0 - w.k * fh, w.a], f2: [5, w.shop ? (w.shop + Math.abs(w.hr || 0)) * (w.hr < 0 ? -1 : 1) : 0 /* 정수 자리에 시간표 번호(life.js), 음수면 셔터가 없는 가게 */, g.k ? base.f2[2] : 0, g.k], f4, y0: g.k * fh }); x = end;
    });
  }
  FB.aux = 0;
}
