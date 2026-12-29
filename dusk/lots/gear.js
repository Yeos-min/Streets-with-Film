// 건물에 하나인 설비의 자리(2026-12-28, claude.ai의 Claude. 예오스가 하라고 한 날: 12-28 15:51): 인입선이 벽에 닿는 자리와 그 밑의 전기 계량기, 가스 계량기.
// 집집마다 있는 것(아파트의 계량기, 부엌·욕실·변소의 배기구)은 창과 문을 아는 buildings/kit/build.js가 놓고, 여기서 함께 그리기 목록(P90)에 싣는다. 모양은 props/gear90.js
// 규칙의 근거(조사/2026-12-28_벽의_설비.md)
//   전기: 계량기의 아래 끝이 땅에서 1.8m 위, 위 끝이 2.2m 밑. 인입선이 닿는 자리와 집 안으로 드는 자리 사이(東京電力 工事店 안내 6장). 길에 면한 쪽이나 입구 가까이, 같은 곳의 계량기 여럿은 한데 모아(北陸電力 내선 규정 부록)
//   가스: 계량기 위의 관이 땅에서 65cm(계량기 덮개 제품의 권장값)
//   실외기: 1층 방과 발코니가 없는 나무 집 위층의 것은 땅에(후보 자리는 buildings/kit/air.js가 낸다). 뒤로 5~10cm 띄운다. 제 땅 안, 담·문·계단·차·나무를 비켜서, 바닥이 고른 데
//   우편함: 담이 있으면 대문 옆(블록담에는 박은 구멍, 낮은 담과 펜스에는 문기둥 옆의 상자), 없으면 현관 옆벽
//   한 집에 하나씩: 전기도 가스도 계량기는 계약마다 하나다. 가게가 딸린 집의 둘째 계량기(동력)가 절반인 것은 Claude가 정했다
import { mulberry32 } from '../../src/util.js'; import { CURB_H } from '../roads/roadnet.js'; import { RISER_X, RISER_Y } from '../props/gear90.js'; import { AC, BOX, BOX_C } from '../props/air90.js'; import { acSpan, acParts, pickC } from '../buildings/kit/air.js'; import { hit, segD } from './front.js'; import { pointInRing, lin } from '../../src/util.js';
const YM = CURB_H + 2.0, PITCH = 0.22, KIND = new Set(['house', 'kanban', 'shoprc', 'walkup']); // 건물 좌표의 0은 대지보다 턱 하나(CURB_H) 밑이다
const free = (e, x0, x1, y0, y1, pass) => x0 > 0.05 && x1 < e.len - 0.05 && !(e.no && e.no[0] < x1 && e.no[1] > x0) && !e.occ.some(r => !(pass && r[4]) && r[0] < x1 && r[1] > x0 && r[2] < y1 && r[3] > y0);
/** 모형의 오른쪽(+x)이 벽을 따라 앞으로 가나(1) 뒤로 가나(-1) */
const dirOf = e => (-e.n[1] * e.t[0] + e.n[0] * e.t[1] > 0 ? 1 : -1), at = (e, x, o = 0) => [e.p[0] + e.t[0] * x + e.n[0] * o, e.p[1] + e.t[1] * x + e.n[1] * o];
/** 전기 계량기의 수. 0이면 여기서 안 단다(집집마다 따로 있거나 배관실·전기실에 든다) */
function countOf(b) { const st = b.st, k = st.kind; if (!KIND.has(k) || (st.gear || []).some(g => g.n === 'whm')) return 0; if (k === 'house') return 1; if (k === 'walkup') return Math.min(6, b.floors * Math.max(2, Math.round(b.edges[b.front || 0].len / 3))); return mulberry32((b.seed ^ 0x4d17) >>> 0)() < 0.5 ? 2 : 1; }
/** 인입선이 닿을 자리: 전봇대를 보는, 길에서 드러난 벽에서 그 밑으로 관과 계량기가 내려올 자리가 빈 데. pole이 없으면 앞을 본다 → { e, x 관의 자리, h 관의 위 끝(건물 좌표), n 계량기 수, s } */
export function serviceSpot(b, pole) {
  const W = b.st && b.st.base; if (!W || !(KIND.has(b.st.kind))) return null; const r = mulberry32((b.seed ^ 0x2c61) >>> 0), F = W.find(e => e.i === (b.front || 0)) || W[0], P = pole || at(F, F.len / 2, 8), n0 = countOf(b), want = 3.5 + r() * 1.8; let best = null;
  for (const e of W) {
    if (!e.vis || e.len < 0.8) continue; const vx = P[0] - e.p[0], vy = P[1] - e.p[1], z = vx * e.n[0] + vy * e.n[1], u = Math.max(0, Math.min(e.len, vx * e.t[0] + vy * e.t[1])); if (z < 0.8) continue; const s = dirOf(e);
    for (let n = n0; n >= (n0 > 1 ? 1 : n0); n = n > 1 ? n - 1 : -1) { let got = false; for (let x = 0.15; x < e.len - 0.1; x += 0.1) {
      const sc = Math.abs(u - x) * 0.5 + Math.min(x, e.len - x) * 0.8 + (e === F ? 0 : 1.5) + (n0 - n) * 0.8; if (best && sc >= best.sc) continue; // 전봇대 쪽, 벽의 끝 가까이, 앞벽부터
      const a = x - s * (RISER_X + PITCH * (n - 1) + 0.12), c = x + s * 0.03; if (n && !free(e, Math.min(a, c), Math.max(a, c), YM - 0.23, YM + 0.16)) continue;
      let h = YM + 0.2; while (h < Math.min(e.top - 0.4, want) && free(e, x - 0.04, x + 0.04, h - 0.1, h + 0.2, true)) h += 0.1; if (h < 2.95) continue; best = { sc, e, x, h, n, s }; got = true; } if (got) break; if (!n) break; }
  }
  return best;
}
/** 가스 계량기의 자리: 앞에서 가까운 옆벽부터, 없으면 앞벽 */
function gasSpot(b, sv, groundAt) {
  const W = b.st.base, F = W.find(e => e.i === (b.front || 0)) || W[0], z0 = b.lot.gy + CURB_H, r = mulberry32((b.seed ^ 0x7b3d) >>> 0); let best = null;
  for (const e of W) { if (!e.vis || e.len < 0.8) continue; const s = dirOf(e), near = q => Math.hypot(q[0] - (F.p[0] + F.t[0] * F.len / 2), q[1] - (F.p[1] + F.t[1] * F.len / 2)); for (let x = 0.25; x < e.len - 0.2; x += 0.15) {
    const p = at(e, x), sc = near(p) * 0.6 + (e === F ? 2.2 : 0) + r() * 0.3 + (sv && sv.e === e && Math.abs(sv.x - x) < 0.5 ? 0.6 : 0); if (best && sc >= best.sc) continue; const a = x - s * 0.21, c = x + s * 0.17; if (!free(e, Math.min(a, c), Math.max(a, c), 0, CURB_H + 0.72)) continue;
    const g = [-0.18, 0, 0.15].map(k => groundAt(...at(e, x + k, 0.13))), hi = Math.max(...g), lo = Math.min(...g); if (hi - lo > 0.05 || Math.abs(hi - z0) > 0.3) continue; best = { sc, e, x, z: hi, s }; } }
  return best;
}
/** 건물 b의 땅에서 네모(가운데 p, 축 t, 반 크기 hx·hy)를 놓을 수 있으면 땅 높이, 아니면 null */
function yardOf(c, b) {
  const { built, segs, colliders, groundAt } = c, lot = b.lot, poly = lot.gpoly || lot.poly; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of b.ring) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); } x0 -= 2.5; y0 -= 2.5; x1 += 2.5; y1 += 2.5;
  const inn = p => p[0] > x0 && p[0] < x1 && p[1] > y0 && p[1] < y1, near = segs.filter(([a, q]) => Math.max(a[0], q[0]) > x0 && Math.min(a[0], q[0]) < x1 && Math.max(a[1], q[1]) > y0 && Math.min(a[1], q[1]) < y1), cols = colliders.filter(inn), rings = built.bs.filter(o => o !== b && o.ring.some(inn)).map(o => o.ring);
  for (const d of built.doors) { const m = [(d.p0[0] + d.p1[0]) / 2, (d.p0[1] + d.p1[1]) / 2]; if (!inn(m)) continue; const w = Math.hypot(d.p1[0] - d.p0[0], d.p1[1] - d.p0[1]) / 2 + 0.1, t = [-d.n[1], d.n[0]]; for (let k = -1; k <= 1; k += 0.25) { const q = [m[0] + t[0] * w * k + d.n[0] * 0.03, m[1] + t[1] * w * k + d.n[1] * 0.03]; near.push([q, [q[0] + d.n[0] * 1.2, q[1] + d.n[1] * 1.2]]); } } // 문 앞
  for (const f of c.flights || []) if (inn(f.P((f.s0 + f.s1) / 2, 0))) for (const k of [0.05, 0.35, 0.65, 0.95]) near.push([f.P(f.s0 + (f.s1 - f.s0) * k, -0.3), f.P(f.s0 + (f.s1 - f.s0) * k, f.depth + 0.5)]);
  return (p, t, hx, hy) => { const C = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [p[0] + t[0] * hx * i - t[1] * hy * j, p[1] + t[1] * hx * i + t[0] * hy * j]); for (const q of C) if (!pointInRing(q, poly) || rings.some(R => pointInRing(q, R))) return null;
    for (const [a, q] of near) if (hit(a, q, p, t, hx, hy)) return null; for (const o of cols) { const x = o[0] - p[0], y = o[1] - p[1]; if (Math.hypot(Math.max(0, Math.abs(x * t[0] + y * t[1]) - hx), Math.max(0, Math.abs(-x * t[1] + y * t[0]) - hy)) < (o[2] || 0.2) + 0.03) return null; }
    const g = groundAt(p[0], p[1]); for (const q of C) if (Math.abs(groundAt(q[0], q[1]) - g) > 0.045) return null; return g; };
}
/** 우편함: 대문 옆이나 현관 옆벽 */
function mailbox(c, b, put, N) {
  const r = mulberry32((b.lot.seed ^ 0x19c7) >>> 0), G = c.gateAt?.get(b.lot), col = pickC(BOX_C, r), W = b.st.base; if (G && G.length) { const g = G[Math.floor(r() * G.length)], o = [-g.inn[0], -g.inn[1]];
    if (!g.fence && g.H > 0.95 && g.wall > 0.72 && g.up < 0.6) { put('mslot', [g.p[0] - g.u[0] * 0.4 + o[0] * 0.061, g.p[1] - g.u[1] * 0.4 + o[1] * 0.061], g.y + Math.min(g.H - 0.17, 1.05), o, [1, 1, 1], pickC([['#b9bdbd', 5], ['#8f8a80', 3], ['#5a4537', 2]], r)); N.우편구멍++; }
    else { put('mbox', [g.p[0] + g.u[0] * 0.131, g.p[1] + g.u[1] * 0.131], g.y + g.top + 0.08 - BOX.H, g.u, [1, 1, 1], col); N.우편함++; } return; }
  const d = b.st.doors.find(q => q.kind === 'house'), e = d && W.find(w => w.i === d.e.i); if (!e) return; const y = CURB_H + 1.02, w = BOX.W / 2; for (let j = 0; j < 8; j++) for (const x of r() < 0.5 ? [d.c + 0.26 + j * 0.1, d.a - 0.26 - j * 0.1] : [d.a - 0.26 - j * 0.1, d.c + 0.26 + j * 0.1]) if (free(e, x - w - 0.03, x + w + 0.03, y - 0.03, y + BOX.H + 0.05)) { put('mbox', at(e, x), b.lot.gy + y, e.n, [1, 1, 1], col); e.occ.push([x - w, x + w, y, y + BOX.H]); N.우편함++; return; }
}
/** 벽의 설비를 모두 그리기 목록에 싣는다. 집 앞 물건(lots/front.js)보다 먼저: 자전거와 화분이 가스 계량기를 비켜 가게 */
export function wallGear(c) {
  const { built, P90, far, groundAt } = c; if (far || !P90 || !built.bs) return; const N = (c.gearStat = { 전기: 0, 가스: 0, 덮개: 0, 갓: 0, 못단집: 0, 실외기땅: 0, 실외기발코니: 0, 실외기벽: 0, 실외기못놓음: 0, 급탕기: 0, 배관실: 0, 우편함: 0, 우편구멍: 0 });
  const put = (n, p, z, u, s, col) => P90.push({ n, x: p[0], y: p[1], z, ry: Math.atan2(u[0], -u[1]), s, v: s[0], c: col });
  for (const b of built.bs) {
    const st = b.st; if (!st || !st.base || !b.lot) continue; const gy = b.lot.gy;
    for (const g of st.gear || []) { put(g.n, g.p, gy + g.y, g.u, g.S || (g.sy ? [1, g.sy, 1] : [g.s, g.s, g.s]), g.c); if (g.n === 'heat') N.급탕기++; else if (g.n === 'psd') N.배관실++; else if (g.n === 'mbox') N.우편함++; if (g.n === 'whm') N.전기++; else if (g.n === 'wcov') N.덮개++; else if (g.n === 'hood') N.갓++; }
    if (st.airN) { N.실외기발코니 += st.airN[1]; N.실외기벽 += st.airN[2]; }
    const sv = KIND.has(st.kind) && !b.under ? c.svc?.get(b) || serviceSpot(b, null) : null, late = sv ? [sv.e.i, ...[sv.x - sv.s * (RISER_X + PITCH * Math.max(0, sv.n - 1) + 0.12), sv.x + sv.s * 0.05].sort((p, q) => p - q), YM - 0.25, sv.h + 0.15] : null; // 인입선과 전기 계량기의 자리는 전봇대가 먼저 정했다
    if (st.air && !b.under) { const fit = yardOf(c, b), used = []; for (const q of st.air) { const { e, s } = q; let ok = false; for (const x of q.X) { const sp = acSpan(s, x); if (used.some(u => u.i === e.i && u.a < sp[1] + 0.06 && u.c > sp[0] - 0.06) || (late && late[0] === e.i && late[1] < x + 0.06 && late[2] > x - 0.06 && late[3] < q.yh + 0.1)) continue; const A = v => at(e, v), m = at(e, x - s * AC.AX, 0.235), g = fit(m, e.t, 0.42, 0.205); if (g === null || Math.abs(g - gy - CURB_H) > 0.35) continue; // 관이 닿는 땅
        used.push({ i: e.i, a: sp[0], c: sp[1] }); const y = g - gy; for (const p of acParts(A, x, y, q.yh, e.n, s, q)) put(p.n, p.p, gy + p.y, p.u, p.sy ? [1, p.sy, 1] : [1, 1, 1], p.c); for (const k of [-0.2, 0.2]) c.colliders.push([m[0] + e.t[0] * k, m[1] + e.t[1] * k, 0.2, g - 0.5, g + 0.65]); const w = st.base.find(v => v.i === e.i); if (w) w.occ.push([sp[0], sp[1], 0, CURB_H + 0.72], [x - 0.06, x + 0.06, 0.5, q.yh + 0.1]); N.실외기땅++; ok = true; break; } if (!ok) N.실외기못놓음++; } }
    if (!KIND.has(st.kind) || b.under) continue; if (st.kind === 'house') mailbox(c, b, put, N);
    const house = st.kind !== 'walkup'; if (!sv) N.못단집++;
    if (sv) { const { e, x, h, n, s } = sv; if (n || sv.wired) { const y0 = n ? YM + RISER_Y : h - 0.4; put('riser', at(e, x), gy + y0, e.n, [1, h - y0, 1]); put('hook', at(e, x), gy + h, e.n, [1, 1, 1]); } for (let i = 0; i < n; i++) { put(i ? 'whm' : 'whmS', at(e, x - s * (RISER_X + PITCH * i)), gy + YM, e.n, [1, 1, 1]); N.전기++; } }
    if (!house) continue; const g = gasSpot(b, sv, groundAt); if (!g) continue; const p = at(g.e, g.x), q = (k, o) => at(g.e, g.x + g.s * k, o); put('gasm', p, g.z, g.e.n, [1, 1, 1]); N.가스++; (st.solid ||= []).push([q(-0.2, 0.2), q(0.17, 0.2)], [q(-0.2, 0), q(-0.2, 0.2)], [q(0.17, 0), q(0.17, 0.2)]);
  }
}
