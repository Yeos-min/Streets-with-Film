// 침대차 「宵待」의 평면과 걸어 다니기(2026-12-25, claude.ai의 Claude. 예오스: 기차는 선라이즈 호처럼 탈 수 있게 만들고 싶고). three.js를 안 쓴다.
//   치수 근거: 조사/2026-12-25_열차_실내.md 2절(285계를 잰 값). 겉모습·색·이름은 지어냈다. 앞 칸도 가운데 칸도 이쪽(-x) 절반의 안은 같다
//   높이(레일에서): 타는 바닥 1.16 → 다섯 단 올라 2층 2.19, 다섯 단 내려가 1층 0.25. 가운데 복도 양쪽에 1인실. 방은 길이 1.98 × 폭 1.0, 천장 1.83
export const SL = { XE: -9.55, XV: -7.48, XA: -6.1, XS: -5.42, RUN: 0.22, XT: -4.32, P: 1.98, NU: 5, NL: 4, XL: -2.6, CW: 0.34, ZL: 0.97, FD: 1.16, FU: 2.19, FB: 0.25, D0: 0.1, D1: 0.735, BED: 0.38, DOOR: -8.4, DW: 0.38, R: 0.17 };
/** 방 r(0~17)의 자리: { x0, s 어느 쪽, F 바닥, up } */
export const roomAt = r => (r < 10 ? { x0: SL.XT + (r % 5) * SL.P, s: r < 5 ? 1 : -1, F: SL.FU, up: true } : { x0: SL.XL + ((r - 10) % 4) * SL.P, s: r < 14 ? 1 : -1, F: SL.FB, up: false });
export const ROOMS = 18;
const { XE, XV, XA, XS, XT, XL, CW, ZL, R } = SL, XU1 = XT + SL.NU * SL.P, XL1 = XL + SL.NL * SL.P;
const SEG = { D: [[XE, -1.34, XE, 1.34], [XE, 1.34, XV, 1.34], [XE, -1.34, XV, -1.34], [XV, CW, XV, 1.34], [XV, -CW, XV, -1.34], [XV, CW, XT, CW], [XV, -CW, XA, -CW], [XA, -CW, XA, -ZL], [XA, -ZL, XT, -ZL], [XS, -0.33, XT, -0.33]],
  U: [[XS, CW, XT, CW], [XS, -0.33, XT, -0.33], [XU1, -CW, XU1, CW]], L: [[XS, -ZL, XL, -ZL], [XS, -0.33, XT, -0.33], [XT, -0.33, XT, CW], [XT, CW, XL, CW], [XL, -ZL, XL, -CW], [XL1, -CW, XL1, CW]] };
for (const [k, a, n] of [['U', 0, 5], ['L', 10, 4]]) for (const s of [1, -1]) for (let i = 0; i < n; i++) { const x0 = (k === 'U' ? XT : XL) + i * SL.P; SEG[k].push([x0, s * CW, x0 + SL.D0, s * CW], [x0 + SL.D1, s * CW, x0 + SL.P, s * CW]); }
const push = (x, z, g, r) => { const dx = g[2] - g[0], dz = g[3] - g[1], t = Math.max(0, Math.min(1, ((x - g[0]) * dx + (z - g[1]) * dz) / (dx * dx + dz * dz || 1))), px = g[0] + dx * t, pz = g[1] + dz * t, d = Math.hypot(x - px, z - pz); return d < r && d > 1e-6 ? [px + ((x - px) / d) * r, pz + ((z - pz) / d) * r] : [x, z]; };
export const SleeperPlan = {
  kind: 'S', doors: [SL.DOOR], dw: SL.DW, wall: 1.34, rad: 0.3,
  /** 타는 순간 */
  enter(o) { Object.assign(o, { lv: 'D', room: -1, y: SL.FD, dr: new Float32Array(ROOMS), hold: new Float32Array(ROOMS), lie: 0, lying: false, bed: false }); },
  /** 문이 여닫히고, 눕고 일어난다. dt초 */
  step(o, dt) { for (let r = 0; r < ROOMS; r++) { o.hold[r] = Math.max(0, o.hold[r] - dt); const g = o.hold[r] > 0 ? 1 : 0; o.dr[r] += Math.max(-dt * 1.7, Math.min(dt * 2.4, g - o.dr[r])); } if (o.lying && o.room < 0) o.lying = false; o.lie += Math.max(-dt / 0.9, Math.min(dt / 1.3, (o.lying ? 1 : 0) - o.lie)); },
  collide(lx, lz, r0, f, o) {
    const r = lx < XV ? 0.28 : R, had = [o.lx, o.lz];
    if (o.lie > 0) return had; // 누워 있거나 일어나는 중
    if (o.room >= 0) { const q = roomAt(o.room), a = q.x0, s = q.s; let z = lz * s, x = lx; const gap = x > a + SL.D0 + 0.1 && x < a + SL.D1 - 0.1, op = o.dr[o.room] > 0.6; if (gap && z < CW + R + 0.03) o.hold[o.room] = 0.9; // 문 앞에 서면 열린다
      if (!(gap && op)) z = Math.max(CW + R + 0.01, z); else if (z < CW + R) x = Math.max(a + SL.D0 + 0.13, Math.min(a + SL.D1 - 0.13, x)); const bed = z > 0.64 || x > a + 0.88; if (bed) { x = Math.max(a + 0.62, Math.min(a + SL.P - 0.3, x)); z = Math.min(1.06, z); } else x = Math.max(a + 0.36, x); return [x, z * s]; }
    let x = lx, z = lz; const S = SEG[o.lv], n0 = o.lv === 'U' ? 0 : 10, c = o.lv === 'U' ? 5 : 4, xb = o.lv === 'U' ? XT : XL; if (o.lv !== 'D' && x > xb) { const i = Math.floor((x - xb) / SL.P), s = z > 0 ? 1 : -1; if (i >= 0 && i < c) { const rm = n0 + (s > 0 ? 0 : c) + i, a = xb + i * SL.P; if (x > a + SL.D0 + 0.08 && x < a + SL.D1 - 0.08) { if (Math.abs(z) > CW - R - 0.008) { o.hold[rm] = 0.9; } if (o.dr[rm] < 0.6) z = s * Math.min(Math.abs(z), CW - R); } else if (o.dr[rm] < 0.6) z = s * Math.min(Math.abs(z), CW - R); } }
    for (let k = 0; k < 2; k++) for (const g of S) [x, z] = push(x, z, g, r); return [x, z]; },
  settle(o) { const { lx, lz } = o; if (o.room >= 0) { if (lz * roomAt(o.room).s < CW - 0.02) o.room = -1; } else if (lx < XS) o.lv = 'D'; else if (lx < XT) { if (o.lv === 'D') o.lv = lz > -0.33 ? 'U' : 'L'; } else if (o.lv !== 'D' && Math.abs(lz) > CW + 0.06 && lx > (o.lv === 'U' ? XT : XL)) { const U = o.lv === 'U', i = Math.floor((lx - (U ? XT : XL)) / SL.P); o.room = (U ? 0 : 10) + (lz > 0 ? 0 : U ? 5 : 4) + i; }
    if (o.room >= 0) { const q = roomAt(o.room); o.bed = lz * q.s > 0.64 || lx > q.x0 + 0.88; } else o.bed = false; },
  /** 눈높이 - 1.6 (레일에서). 걸을 때는 1.6m, 침대에 앉으면 1.16m, 누우면 0.6m */
  floor(o, dt) { const st = Math.max(0, Math.min(5, Math.floor((o.lx - XS) / SL.RUN) + 1)); let y = o.lx < XS ? SL.FD : o.lv === 'U' ? SL.FD + ((SL.FU - SL.FD) * st) / 5 : SL.FD - ((SL.FD - SL.FB) * st) / 5; if (o.lv === 'D') y = SL.FD; if (o.bed) y += SL.BED + 0.78 - 1.6; o.y += (y - o.y) * Math.min(1, dt * (o.bed ? 5 : 9)); if (!(o.lie > 0)) return o.y; const k = o.lie * o.lie * (3 - 2 * o.lie); return o.y + (roomAt(o.room).F + SL.BED + 0.35 - 1.6 - o.y) * k; },
  /** 누울 때 머리 자리: 차 안 [lx, lz]. 눕는 동안 화면만 옮긴다(걷는 자리는 그대로) */
  head(o) { if (!(o.lie > 0) || o.room < 0) return null; const q = roomAt(o.room), k = o.lie * o.lie * (3 - 2 * o.lie); return [(q.x0 + SL.P - 0.24 - o.lx) * k, (q.s * 1.0 - o.lz) * k]; },
};
