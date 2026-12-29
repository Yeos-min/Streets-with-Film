// 가로수(2026-12-23, claude.ai의 Claude. 새 도시 ?city=w에서만). lab/trees/furniture.js의 streetTrees를 옮겼다. 근거: 조사/2026-12-17_가로수.md
//   인도 3.5m 넘는 길에만, 10m마다, 교차로 10m·가로등 5m를 띄우고, 건물·주차장 앞은 비운다. 억지로 끼워 넣지 않는다(예오스).
//   2026-12-26: 자리는 길을 따라 이어서 센다(roads/curbside.js). 굽는 점과 옆길의 맞은편은 교차로로 치지 않는다. 전선 밑에는 낮은 나무(4.9~5.5m)를 둔다: 실제로 전선 밑 가로수는 가지를 쳐서 낮게 키우고, 보도 3m에는 키 5~10m 나무(단풍·배롱나무)가 맞다(야마나시현 자료)
import { mulberry32 } from '../../src/util.js'; import { cwNear } from './cwramp.js';
import { CURB_H, carrDist } from './roadnet.js'; import { PIT } from '../lots/driveway.js';
import { subSeed } from '../buildings/rules2-base.js'; import { lampsOf, treeSpots, treeAcross, walkOn } from './curbside.js';
export function streetTrees(c) {
  const { N, fp, Gp, inBr, built, far, seed, spots, net } = c, inRail = c.inRail || (() => false), wp = c.wp || [], poles = c.poles || [];
  const lab = (c.treeStat = { 자리: 0, 심음: 0, 전선: 0, 건물: 0, 주차장: 0, 가로등: 0, 육교선로: 0 });
  if (far || !spots) return;
  const CY = 0.64, CR = 0.356, JUNC = 10, LAMP = 4.4, OFF = PIT.curb + (PIT.D - PIT.w) / 2 /* 화단의 가운데(0.79m) */, H0 = 6.5, H1 = 8.0; // LAMP: 가로등에서 5m(가장 가까워도 3m). 가로등 자리가 모퉁이에서 밀리면 4.4m까지는 둔다
  const rng = mulberry32(seed * 6151 + 29); // 따로 쓰는 난수(다른 구간의 난수 순서를 안 바꾼다)
  // 건물 장애물(lab/poles/furniture.js와 같은 방법): 몸통(지붕 몫까지), 발코니, 돌출 세로 간판, 다른 구획의 블록(높이 끝없음, 0.3m 덜 막힌 걸로)
  const obs = [];
  for (const b of built.bs || []) { const g0 = (b.lot?.gy ?? 0) + CURB_H, h = b.h || 0;
    obs.push({ ring: b.ring, lo: g0, hi: g0 + h + 1.2, pad: 0 });
    const be = b.st && b.st.balcony >= 0 ? b.edges[b.st.balcony] : null;
    if (be && be.p && be.q) { const D = 0.62 + 0.57 * mulberry32(subSeed(b.seed, 'balcony-depth'))() + 0.08, fh = b.fh || 3; obs.push({ ring: [be.p, be.q, [be.q[0] + be.n[0] * D, be.q[1] + be.n[1] * D], [be.p[0] + be.n[0] * D, be.p[1] + be.n[1] * D]], lo: g0 + fh - 0.3, hi: g0 + Math.max(1, (b.floors || 2) - 1) * fh + 1.25, pad: 0 }); }
    for (const s of (b.st && b.st.signs) || []) { if (s.kind !== 'vsign' || !s.e || !s.e.t) continue; const e = s.e, P = (tt, oo) => [e.p[0] + e.t[0] * tt + e.n[0] * oo, e.p[1] + e.t[1] * tt + e.n[1] * oo];
      obs.push({ ring: [P(s.t0, 0), P(s.t1, 0), P(s.t1, s.o1 + 0.1), P(s.t0, s.o1 + 0.1)], lo: g0 + s.y0, hi: g0 + s.y1, pad: 0 }); } }
  const own = new Set(N.blocks); for (const bl of net ? net.blocks : []) if (!own.has(bl) && !bl.land && bl.ring) obs.push({ ring: bl.ring, lo: -1e9, hi: 1e9, pad: 0.3 });
  const segD = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1e-9, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)); return Math.hypot(a[0] + dx * t - p[0], a[1] + dy * t - p[1]); };
  const inside = (p, r) => { let k = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < ((r[j][0] - r[i][0]) * (p[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) k = !k; return k; };
  const ringD = (p, r) => { if (inside(p, r)) return 0; let d = 1e9; for (let i = 0; i < r.length; i++) d = Math.min(d, segD(p, r[i], r[(i + 1) % r.length])); return d; };
  const openLots = (built.lots || []).filter(l => l.open && l.poly);
  const okAt = (p, h, y0, R) => { const lo = y0 + (CY - CR) * h, hi = y0 + h; // 이 키의 나무가 그 자리에 되나: 막는 것의 이름, 없으면 ''
    for (let i = 0; i < wp.length; i += 3) { const y = wp[i + 1], q = [wp[i], -wp[i + 2]]; if (y > lo - 0.3 && y < hi + 0.5 && Math.hypot(q[0] - p[0], q[1] - p[1]) < R + 0.3) return '전선'; }
    for (const P of poles) { const q = P.p || P.at; if (q && Math.hypot(q[0] - p[0], q[1] - p[1]) < R) return '전선'; } // 전봇대 가로대·변압기
    if (obs.some(o => o.hi > lo && o.lo < hi && ringD(p, o.ring) + o.pad < R - 0.3)) return '건물'; return ''; };
  const LM = lampsOf(net, fp, carrDist), lampAt = [...LM.all, ...LM.corner].map(q => q.p); // 가로등과 교차로 조명의 자리(다른 구획의 것도)
  c.treePits = [];
  const put = (p, pit) => { lab.자리++; const y0 = Gp(p, CURB_H), r1 = rng(), r2 = rng(); let h = H0 + (H1 - H0) * r1;
    if (inBr(p, 3) || inRail(p, 3)) { lab.육교선로++; return; }
    if (cwNear(c.cz, p, 1.5)) { lab.횡단보도 = (lab.횡단보도 || 0) + 1; return; }
    if (c.noTree && c.noTree.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < q[2])) { lab.정류장 = (lab.정류장 || 0) + 1; return; }
    if (lampAt.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < LAMP)) { lab.가로등++; return; }
    if (openLots.some(l => ringD(p, l.poly) < 4.3)) { lab.주차장++; return; }
    let no = okAt(p, h, y0, CR * h); if (no === '전선') { h = 4.9 + 0.6 * r1; no = okAt(p, h, y0, CR * h); if (!no) lab.낮은나무 = (lab.낮은나무 || 0) + 1; } if (no) { lab[no]++; return; }
    spots.push({ kind: 'tree', at: p, h: y0, s: h / 8.6, rot: r2 * 6.283, street: true }); if (pit) c.treePits.push({ ...pit, no: c.treePits.length }); lab.심음++; };
  const bad = e => { const tg = e.tag; return !(e.C.walk >= 3.5) || (tg && (tg.bridge || tg.rail)); }; // 인도 3.5m부터(유효폭 2m + 가로수 1.5m. 도로구조령). 다리 위, 선로 밑·옆 길은 뺀다
  for (const s of N.segs) if (!bad(s.e)) for (const { g, t } of treeSpots(s, JUNC)) put(fp(s, t, g * (s.c + OFF)), { s, g, a: t - PIT.L / 2, b: t + PIT.L / 2, grass: s.C.rank === 0, P: (x, e) => fp(s, t + x, g * (s.c + PIT.curb + e)) }); // 화단(2026-12-27: 나무가 보도 블록에서 바로 솟아 있었다). 넓은 길은 풀, 2차로는 흙 [Claude]
  for (const w of N.walks) if (w.stone && !bad(w.hi.e) && !bad(w.hj.e) && walkOn(w.hi, true) === w.hj) for (const p of treeAcross(w.hi, w.hj, OFF, w.stone[0])) put(p, { grass: w.hi.e.C.rank === 0, P: (x, e) => [p.q[0] + p.d[0] * x + p.d[1] * (PIT.curb + e), p.q[1] + p.d[1] * x - p.d[0] * (PIT.curb + e)] });
}
