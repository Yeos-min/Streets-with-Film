// 길가 소품 모델(가로등·신호등·전봇대 등). Tripo로 뽑아 Blender에서 다듬은 glb를 인스턴스로 깐다.
// 담당: Claude Code(작업명세_소품모델.md). claude.ai의 Claude는 이 파일과 streetparts.js를 고치지 않는다.
// 모델이 없는 종류는 streetparts.js의 스크립트 모양이 그대로 쓰인다(가로등·신호등·전봇대는 아직 모델이 없다).
//
// 약속(바꾸려면 claude.ai의 Claude와 먼저 맞춘다):
// - loadProps(base) → lib 또는 null. main.js가 한 번 부르고 결과를 mats.props로 구간마다 넘긴다.
// - new PropSet(): 구간 하나의 소품 자리 모음. streetparts.js의 함수들이 마지막 인자로 받아 add()로 자리를 넣는다.
// - PropSet.meshes(lib) → THREE.InstancedMesh 배열. infinite.js가 구간 묶음에 넣고, 구간을 지울 때 각 메시의 dispose()만 부른다(모양·재질은 lib가 계속 갖는다).
// - PropSet.setLod('far' | 'near'): infinite.js가 구간을 만들 때 'far', 가까워지면(upgradeChunk) 'near'를 부른다. 먼 단계용 가벼운 모델로 바꿔 끼우는 자리.
// - PROPS_U: 낮밤 값. main.js의 applyDay가 uLampOn(가로등이 켜진 정도 0~1)을 매 프레임 넣는다. 등 머리의 빛나는 면이 이 값을 따라야 한다.
// - (2026-12-11 Claude Code 더함) PropSet.add의 6번째 인자 h = 놓는 땅 높이(m, 기본 0). 앞 다섯 인자는 그대로다.
// - (2026-12-11 Claude Code 더함) placeSpot(P, spot, h): netmap.js의 spots 하나(bikerack·bench·slide·swing)를 P에 넣는다. 그 밖의 kind는 false를 돌려주고 아무것도 안 한다.
//
// 「안코 소품」(2026-12-11, 예오스: 스크립트로 만들고, 별로면 예오스가 Tripo나 Blender로 바꾼다)
// 자전거 거치대·자전거·긴 의자·미끄럼틀·그네는 아래 코드가 모양을 짠다(glb 아님). 텍스처는 소품 트림시트(models/props_trim.png,
// 원본은 「3D assets/props_trim.png」. 서버가 prototype/ 밖을 못 주므로 복사본을 쓴다)의 띠에 UV를 맞추고 정점 색을 곱한다.
// 크기는 조사한 실물 값(작업 기록 12장)에 맞췄고, 모양·색·삼각형 상한은 Claude가 정했다(예오스 결정 아님).
// 모델 좌표: 원점 = 땅에 닿는 가운데, 1단위 = 1m, three.js Y가 위. 로컬 +X = spot.dir(길이 방향).
import THREE from '../../src/three.js';
import { shadowPatch, shadowKey } from '../fx/shadow.js';

export const PROPS_U = { uLampOn: { value: 1 } };

// ── 트림시트 띠(props_trim_make.py와 같은 자리, 위에서부터 px). 2048px = 4m, U는 4m마다 되풀이 ──
const TEX = 2048, MPU = 4;
const BAND = { concrete: [8, 544], metal: [568, 64], paint: [648, 410], porcelain: [1074, 80], white: [1170, 80] };
const bandV = name => { const [y, h] = BAND[name]; return [1 - (y + h - 2) / TEX, 1 - (y + 2) / TEX]; }; // 위아래 2px 안쪽(번짐 막기)

/** 소품 모양 통: 정점마다 위치·법선·UV·색. 삼각형 감는 방향은 법선을 보고 스스로 맞춘다 */
class PB {
  constructor() { this.P = []; this.N = []; this.U = []; this.C = []; this.I = []; }
  get tris() { return this.I.length / 3; }
  v(p, n, u, v, c) {
    const ao = 0.6 + 0.4 * Math.min(1, Math.max(0, p[1] / 0.45)); // 땅 가까이 어둡게(구운 그늘 대신). Claude가 정한 값
    this.P.push(p[0], p[1], p[2]); this.N.push(n[0], n[1], n[2]); this.U.push(u, v); this.C.push(c[0] * ao, c[1] * ao, c[2] * ao);
    return this.P.length / 3 - 1;
  }
  tri(a, b, c) {
    const P = this.P, N = this.N, g = i => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], A = g(a), B = g(b), C = g(c);
    const e1 = sub(B, A), e2 = sub(C, A), fn = cross(e1, e2);
    const vn = [N[a * 3] + N[b * 3] + N[c * 3], N[a * 3 + 1] + N[b * 3 + 1] + N[c * 3 + 1], N[a * 3 + 2] + N[b * 3 + 2] + N[c * 3 + 2]];
    if (dot(fn, vn) < 0) this.I.push(a, c, b); else this.I.push(a, b, c);
  }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
  /** 상자: 가운데 c, 서로 직각인 단위축 ax·ay·az, 반 크기 hx·hy·hz */
  box(c, ax, ay, az, hx, hy, hz, band, col) {
    const [v0, v1] = bandV(band), bh = (v1 - v0) * MPU;
    const F = [[ax, hx, ay, hy, az, hz], [ay, hy, az, hz, ax, hx], [az, hz, ax, hx, ay, hy]];
    for (const [n, hn, s, hs, t, ht] of F) for (const sg of [1, -1]) {
      const nn = scl(n, sg), long = hs >= ht, Lh = long ? hs : ht, Sh = long ? ht : hs;
      const vs = 2 * Sh <= bh ? (2 * Sh) / MPU : v1 - v0;
      const ids = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => {
        const p = add(c, scl(nn, hn), scl(s, hs * i), scl(t, ht * j)), a = long ? i : j, b = long ? j : i;
        return this.v(p, nn, ((a + 1) * Lh) / MPU, v0 + ((b + 1) / 2) * vs, col);
      });
      this.quad(...ids);
    }
  }
  /** a→b 방향 상자(단면 hy·hz). up = 단면의 위쪽을 정하는 방향 */
  beam(a, b, hy, hz, band, col, up = [0, 1, 0]) {
    const d = sub(b, a), L = len(d), ax = scl(d, 1 / L);
    let ay = sub(up, scl(ax, dot(up, ax))); if (len(ay) < 1e-4) ay = Math.abs(ax[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], ay = sub(ay, scl(ax, dot(ay, ax)));
    ay = norm(ay); const az = cross(ax, ay);
    this.box(scl(add(a, b), 0.5), ax, ay, az, L / 2, hy, hz, band, col);
  }
  /** a→b 관(반지름 r0→r1, seg 각). caps면 두 끝을 막는다 */
  tube(a, b, r0, r1, seg, band, col, caps = true) {
    const [v0, v1] = bandV(band), bh = (v1 - v0) * MPU, d = sub(b, a), L = len(d), dn = scl(d, 1 / L);
    const up = Math.abs(dn[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], e1 = norm(cross(up, dn)), e2 = cross(dn, e1);
    const arc = 2 * Math.PI * Math.max(r0, r1), vs = arc <= bh ? arc / MPU : v1 - v0, ring = [[], []];
    for (let i = 0; i <= seg; i++) {
      const th = (i / seg) * Math.PI * 2, n = add(scl(e1, Math.cos(th)), scl(e2, Math.sin(th)));
      ring[0].push(this.v(add(a, scl(n, r0)), n, 0, v0 + (i / seg) * vs, col));
      ring[1].push(this.v(add(b, scl(n, r1)), n, L / MPU, v0 + (i / seg) * vs, col));
    }
    for (let i = 0; i < seg; i++) this.quad(ring[0][i], ring[0][i + 1], ring[1][i + 1], ring[1][i]);
    if (!caps) return;
    for (const [k, p, r, s] of [[0, a, r0, -1], [1, b, r1, 1]]) {
      const n = scl(dn, s), vm = (v0 + v1) / 2, cId = this.v(p, n, 0, vm, col), rid = [];
      for (let i = 0; i < seg; i++) { const th = (i / seg) * Math.PI * 2; rid.push(this.v(add(p, scl(add(scl(e1, Math.cos(th)), scl(e2, Math.sin(th))), r)), n, 0, vm, col)); }
      for (let i = 0; i < seg; i++) this.tri(cId, rid[i], rid[(i + 1) % seg]);
    }
  }
  /** 고리(바퀴 타이어): 가운데 c, 고리 면의 두 축 u·w, 큰 반지름 R, 관 반지름 r */
  torus(c, u, w, R, r, segR, segr, band, col) {
    const [v0, v1] = bandV(band), n0 = cross(u, w), g = [];
    for (let i = 0; i <= segR; i++) {
      const th = (i / segR) * Math.PI * 2, rd = add(scl(u, Math.cos(th)), scl(w, Math.sin(th))), row = [];
      for (let j = 0; j <= segr; j++) {
        const ph = (j / segr) * Math.PI * 2, n = add(scl(rd, Math.cos(ph)), scl(n0, Math.sin(ph)));
        row.push(this.v(add(c, scl(rd, R), scl(n, r)), n, (i / segR) * (2 * Math.PI * R) / MPU, v0 + (j / segr) * (v1 - v0), col));
      }
      g.push(row);
    }
    for (let i = 0; i < segR; i++) for (let j = 0; j < segr; j++) this.quad(g[i][j], g[i + 1][j], g[i + 1][j + 1], g[i][j + 1]);
  }
  /** 길을 따라 단면을 밀어낸다(미끄럼틀 바닥). path = 점 목록, side = 단면 가로 방향(고정), prof = 닫힌 단면 [[가로, 위], …] */
  sweep(path, side, prof, band, col) {
    const [v0, v1] = bandV(band); let s = 0;
    for (let k = 0; k + 1 < path.length; k++) {
      const a = path[k], b = path[k + 1], t = norm(sub(b, a)), upA = norm(cross(side, t)), L = len(sub(b, a));
      for (let e = 0; e < prof.length; e++) {
        const p = prof[e], q = prof[(e + 1) % prof.length], o = (pt, base) => add(base, scl(side, pt[0]), scl(upA, pt[1]));
        const n = norm(cross(t, sub(o(q, a), o(p, a)))), w = Math.hypot(q[0] - p[0], q[1] - p[1]);
        const vv = Math.min(v1, v0 + w / MPU), ids = [this.v(o(p, a), n, s / MPU, v0, col), this.v(o(q, a), n, s / MPU, vv, col), this.v(o(q, b), n, (s + L) / MPU, vv, col), this.v(o(p, b), n, (s + L) / MPU, v0, col)];
        this.quad(...ids);
      }
      s += L;
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
    g.setIndex(this.I); g.computeBoundingSphere();
    return g;
  }
}
const add = (...v) => v.reduce((s, x) => [s[0] + x[0], s[1] + x[1], s[2] + x[2]]);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scl = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const norm = a => scl(a, 1 / (len(a) || 1));
/** 색: 트림 띠의 밝기로 나눠 두어, 곱하면 원하는 색이 나오게(흰 플라스틱 띠 ≈ 0.80, 아연도금 ≈ 0.38) */
const col = (hex, band = 'white') => { const c = new THREE.Color(hex), k = band === 'metal' ? 0.38 : band === 'concrete' ? 0.27 : 0.8; return [c.r / k, c.g / k, c.b / k]; };
// three.js 좌표로: 로컬 2D (x = 길이 방향, y = 2D 왼쪽) + 높이 h  →  (x, h, −y)
const T = (x, y, h) => [x, h, -y];
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];

// ── 자전거(일본 시티사이클, 26인치) ── 로컬 +X = 앞바퀴 쪽, 가운데 = 두 바퀴 축 사이. 길이 약 1.86m, 핸들 폭 0.58m, 핸들 높이 1.02m
const BIKE_COLORS = ['#b9bdc1', '#2c3b57', '#d8cdb2', '#7a2a2c']; // 은색·남색·크림·적갈색(Claude가 정함)
function bike(B, frame, near) {
  const fr = col(frame), dark = col('#1b1b1c'), silver = col('#d0d3d6', 'metal'), seat = col('#2a2421'), sR = near ? 5 : 3;
  const RA = [-0.575, 0.33, 0], FA = [0.575, 0.33, 0], BB = [-0.12, 0.27, 0];
  for (const c of [RA, FA]) {
    B.torus(c, X, Y, 0.312, 0.022, near ? 16 : 8, 3, 'white', dark);
    if (!near) continue;
    for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI, d = [Math.cos(a) * 0.29, Math.sin(a) * 0.29, 0]; B.tube(sub(c, d), add(c, d), 0.003, 0.003, 3, 'metal', silver, false); } // 바큇살 대신 가는 막대 넷
    B.tube(add(c, [0, 0, -0.05]), add(c, [0, 0, 0.05]), 0.025, 0.025, sR, 'metal', silver);                                           // 허브
  }
  const H0 = [0.45, 0.68, 0], H1 = [0.4, 0.86, 0], S = [-0.3, 0.78, 0];
  const tub = (a, b, r = 0.016) => B.tube(a, b, r, r, sR, 'white', fr, false); // 가는 관은 끝을 막지 않는다(이음매에 묻힌다)
  tub(H0, H1, 0.02); tub(BB, S, 0.016);
  const dt = [H0, [0.28, 0.42, 0], [0.06, 0.28, 0], BB]; for (let i = 0; i < 3; i++) tub(dt[i], dt[i + 1], 0.02); // 내려앉은 아래 관(타기 쉬운 모양)
  for (const z of near ? [-0.045, 0.045] : [0]) {
    tub([RA[0], RA[1], z], [BB[0], BB[1], z * 0.6], 0.01); tub([RA[0], RA[1], z], [-0.29, 0.72, z * 0.4], 0.01);           // 뒤 아래·위 갈래
    tub([0.45, 0.66, z * 0.8], [FA[0], FA[1], z], 0.012);                                                                  // 앞 포크
  }
  // 핸들: 위로 세운 줄기에서 뒤로 휜 손잡이
  const st = [0.39, 0.98, 0]; tub(H1, st, 0.014);
  if (near) for (const z of [-1, 1]) { const m = [0.3, 1.0, 0.2 * z], g = [0.2, 1.02, 0.29 * z]; B.tube(st, m, 0.011, 0.011, sR, 'metal', silver, false); B.tube(m, g, 0.011, 0.011, sR, 'metal', silver, false); B.tube(g, add(g, [-0.02, 0, 0.1 * z]), 0.017, 0.017, sR, 'white', dark); }
  else B.tube([0.22, 1.02, -0.32], [0.22, 1.02, 0.32], 0.013, 0.013, 3, 'metal', silver, false);
  // 안장·안장대
  if (near) B.tube(S, [-0.33, 0.83, 0], 0.012, 0.012, sR, 'metal', silver, false);
  B.box([-0.34, 0.86, 0], X, Y, Z, 0.13, 0.035, 0.085, 'white', seat);
  // 앞 바구니(철사 바구니를 상자로), 뒤 짐받이
  B.box([0.64, 0.92, 0], X, Y, Z, 0.17, 0.12, 0.19, 'metal', col('#7d8287', 'metal'));
  if (!near) return;
  B.box([-0.62, 0.745, 0], X, Y, Z, 0.2, 0.012, 0.085, 'metal', silver);
  for (const z of [-0.07, 0.07]) B.tube([-0.5, 0.74, z], [RA[0], RA[1], z * 0.7], 0.007, 0.007, 3, 'metal', silver, false);
  // 흙받기(바퀴 위 호, 양면 띠), 체인 덮개, 앞 등
  for (const [c, a0, a1] of [[RA, 0.15, 2.5], [FA, 0.35, 2.75]]) {
    const path = []; for (let i = 0; i <= 6; i++) { const t = a0 + ((a1 - a0) * i) / 6; path.push(add(c, [Math.cos(t) * 0.345, Math.sin(t) * 0.345, 0])); }
    B.sweep(path, Z, [[-0.026, 0], [0.026, 0]], 'metal', silver);
  }
  B.box([-0.35, 0.3, 0.07], X, Y, Z, 0.3, 0.075, 0.006, 'white', fr);
  B.box([0.6, 0.66, 0], X, Y, Z, 0.04, 0.035, 0.035, 'white', col('#e9e6dc'));
}

// ── 자전거 거치대(지붕 달린, 뒤쪽 기둥이 앞으로 내민 지붕을 받친다) ──
// 칸(bikerack_bay) 하나 = 0.6m(바닥 흰 줄 간격, 한 대). 칸을 이어 붙이고, 기둥(bikerack_post)을 끝과 2.4m마다 세운다.
// 로컬 +X = 길이 방향(spot.dir), 로컬 2D +y = 안쪽(골목 반대쪽, 기둥 쪽). 원점 = spot.at(바닥 흰 줄 깊이의 가운데)
const RACK = { front: -1.0, back: 1.1, hF: 2.05, hB: 2.15, postY: 1.05 }; // 지붕 앞 끝·뒤 끝(로컬 y), 높이. 사이클포트 실물 높이 1.8~2.0m, 안길이 1.8~2.2m
const roofH = y => RACK.hF + ((y - RACK.front) / (RACK.back - RACK.front)) * (RACK.hB - RACK.hF);
function rackBay(B, near) {
  const frame = col('#a7a297'), roof = col('#4c5357'), rail = col('#c8ccd0', 'metal'), w = 0.3;
  const slope = norm(sub(T(0, RACK.back, RACK.hB), T(0, RACK.front, RACK.hF))), up = norm(cross(X, slope)); // 지붕 면의 위쪽
  const mid = scl(add(T(0, RACK.front, RACK.hF), T(0, RACK.back, RACK.hB)), 0.5), rl = len(sub(T(0, RACK.back, RACK.hB), T(0, RACK.front, RACK.hF))) / 2;
  B.box(add(mid, scl(up, 0.03)), X, up, cross(X, up), w, 0.006, rl, 'white', roof);                                   // 지붕 판(폴리카보네이트, 연기색)
  B.box(T(0, RACK.front, RACK.hF - 0.02), X, Y, Z, w, 0.05, 0.025, 'white', frame);                                    // 앞 테두리(물받이)
  B.box(T(0, RACK.back, RACK.hB - 0.03), X, Y, Z, w, 0.06, 0.04, 'white', frame);                                      // 뒤 들보
  if (near) B.beam(T(0, RACK.front + 0.03, RACK.hF), T(0, RACK.back - 0.04, RACK.hB), 0.025, 0.015, 'white', frame);   // 서까래
  // 땅의 앞바퀴 받침: 가로 관 하나와 칸마다 바퀴 끼우는 고리
  B.tube(T(-w, 0.8, 0.3), T(w, 0.8, 0.3), 0.02, 0.02, near ? 6 : 4, 'metal', rail, false);
  if (near) for (const s of [-0.04, 0.04]) { const a = T(s, 0.45, 0.02), b = T(s, 0.45, 0.28), c = T(s, 0.8, 0.3); B.tube(a, b, 0.008, 0.008, 4, 'metal', rail, false); B.tube(b, c, 0.008, 0.008, 4, 'metal', rail, false); }
}
function rackPost(B, near) {
  const frame = col('#a7a297'), y = RACK.postY, top = roofH(y);
  B.box(T(0, y, 0.03), X, Y, Z, 0.14, 0.03, 0.14, 'concrete', col('#8e8f8b', 'concrete'));                              // 밑판
  B.box(T(0, y, top / 2), X, Y, Z, 0.04, top / 2, 0.04, 'white', frame);                                               // 기둥 80mm
  B.beam(T(0, y, top - 0.02), T(0, RACK.front + 0.03, RACK.hF - 0.02), 0.05, 0.025, 'white', frame);                   // 앞으로 내민 팔
  if (near) B.beam(T(0, y, top - 0.6), T(0, y - 0.65, top - 0.04), 0.025, 0.02, 'white', frame);                        // 버팀
}

// ── 긴 의자(공원, 등받이 있는 것) ── 로컬 +X = 길이, 앉은 사람이 보는 쪽 = 로컬 2D −y. 길이 1.8m, 앉는 높이 0.42m, 등받이 위 0.8m
function bench(B, near) {
  const wood = col('#8a5d3b'), iron = col('#35383b');
  const legX = [-0.72, 0.72], back = h => 0.2 + (h / 0.8) * 0.08, bup = norm(sub(T(0, back(0.8), 0.8), T(0, back(0), 0)));
  if (near) {
    for (const y of [-0.15, -0.01, 0.13]) B.box(T(0, y, 0.4), X, Y, Z, 0.9, 0.018, 0.06, 'white', wood);
    for (const h of [0.56, 0.72]) B.beam(T(-0.9, back(h) - 0.035, h), T(0.9, back(h) - 0.035, h), 0.06, 0.016, 'white', wood, bup);
  } else {
    B.box(T(0, -0.01, 0.4), X, Y, Z, 0.9, 0.02, 0.21, 'white', wood);
    B.beam(T(-0.9, back(0.64) - 0.035, 0.64), T(0.9, back(0.64) - 0.035, 0.64), 0.14, 0.016, 'white', wood, bup);
  }
  for (const x of legX) {
    B.beam(T(x, -0.18, 0), T(x, -0.18, 0.39), 0.02, 0.025, 'white', iron, X);            // 앞다리
    B.beam(T(x, back(0), 0), T(x, back(0.8), 0.8), 0.02, 0.025, 'white', iron, X);        // 뒷다리 겸 등받이 받침
    B.beam(T(x, -0.22, 0.37), T(x, back(0.37), 0.37), 0.02, 0.02, 'white', iron, Y);      // 앉는 판 받침
    if (near) { B.beam(T(x, -0.24, 0.62), T(x, back(0.64), 0.64), 0.02, 0.025, 'white', iron, Y); B.beam(T(x, -0.2, 0.4), T(x, -0.2, 0.62), 0.018, 0.018, 'white', iron, X); } // 팔걸이
  }
}

// ── 미끄럼틀(철제, 떨어지는 높이 1.5m) ── 로컬 +X = 사다리에서 내려오는 쪽. 전체 길이 4.6m, 폭 0.66m, 손잡이 위 2.45m
function slide(B, near) {
  const post = col('#2e62a6'), top = col('#e0b23a'), steel = col('#e6e8ea', 'metal'), sR = near ? 8 : 4, r = 0.03;
  const P0 = -1.5, P1 = -0.9, W = 0.3, H = 1.5, HT = 2.45;
  for (const x of [P0, P1]) for (const z of [-W, W]) B.tube([x, 0, z], [x, HT, z], r, r, sR, 'white', post);           // 발판 네 기둥
  B.box([(P0 + P1) / 2, H - 0.025, 0], X, Y, Z, 0.3, 0.025, W, 'metal', col('#a0a6aa', 'metal'));                      // 발판
  for (const z of [-W, W]) { B.tube([P0, HT, z], [P1, HT, z], 0.025, 0.025, sR, 'white', top); if (near) B.tube([P0, 2.0, z], [P1, 2.0, z], 0.02, 0.02, 6, 'white', top); } // 옆 난간
  B.tube([P1, HT, -W], [P1, HT, W], 0.025, 0.025, sR, 'white', top);                                                  // 앞(내려가는 쪽) 위 가로대
  if (near) B.tube([P1, 1.85, -W], [P1, 1.85, W], 0.02, 0.02, 6, 'white', top);                                         // 앉아서 잡는 가로대
  // 사다리: 땅 −2.3에서 발판 뒤 끝까지. 계단 다섯
  const L0 = -2.3;
  for (const z of [-0.28, 0.28]) B.tube([L0, 0, z], [P0, H, z], r, r, sR, 'white', post);
  for (let i = 1; i <= 5; i++) { const t = i / 6, x = L0 + (P0 - L0) * t; B.box([x, H * t, 0], X, Y, Z, 0.04, 0.015, 0.26, 'metal', col('#a0a6aa', 'metal')); }
  // 미끄럼면: 위와 아래가 평평하게 이어지는 곡선(높이 1.5 → 0.32), 끝 0.6m는 평평. 스테인리스 U자 골
  const h = x => { const s = Math.min(1, Math.max(0, (x - P1) / 2.6)); return 0.32 + (H - 0.32) * (1 - s * s * (3 - 2 * s)); };
  const n = near ? 12 : 5, path = []; for (let i = 0; i <= n; i++) { const x = P1 + ((2.3 - P1) * i) / n; path.push([x, h(x), 0]); }
  const prof = near ? [[-0.29, 0.22], [-0.29, -0.02], [0.29, -0.02], [0.29, 0.22], [0.26, 0.22], [0.26, 0.01], [-0.26, 0.01], [-0.26, 0.22]] : [[-0.29, 0.2], [-0.29, -0.02], [0.29, -0.02], [0.29, 0.2]];
  B.sweep(path, Z, prof, 'metal', steel);
  // 미끄럼면 받침 다리
  for (const x of [0.6, 2.05]) for (const z of [-0.22, 0.22]) B.tube([x, 0, z], [x, h(x) - 0.02, z], 0.025, 0.025, near ? 6 : 4, 'white', post);
}

// ── 그네(두 자리, A자 틀) ── 로컬 +X = 들보 방향(spot.dir), 흔들리는 쪽 = 로컬 2D ±y. 들보 2.5m, 높이 2.3m, 다리 벌림 1.9m, 앉는 판 높이 0.4m
function swing(B, near) {
  const fr = col('#3a7a50'), chain = col('#c3c7cb', 'metal'), seat = col('#202224'), sR = near ? 10 : 4, HB = 2.3;
  B.tube([-1.3, HB, 0], [1.3, HB, 0], 0.045, 0.045, sR, 'white', fr);
  for (const x of [-1.22, 1.22]) for (const y of [-0.95, 0.95]) B.tube(T(x, y, 0), [x, HB + 0.02, 0], 0.04, 0.04, near ? 8 : 4, 'white', fr);
  if (near) for (const x of [-1.22, 1.22]) B.tube(T(x, -0.62, 0.75), T(x, 0.62, 0.75), 0.025, 0.025, 6, 'white', fr); // 다리 사이 가로대
  for (const sx of [-0.6, 0.6]) {
    for (const dz of [-0.21, 0.21]) {
      if (near) B.box([sx + dz, HB - 0.06, 0], X, Y, Z, 0.03, 0.05, 0.03, 'metal', chain);                              // 매다는 쇠
      B.tube([sx + dz, HB - 0.1, 0], [sx + dz, 0.44, 0], 0.006, 0.006, 3, 'metal', chain, false);                         // 사슬(가는 관)
    }
    B.box([sx, 0.42, 0], X, Y, Z, 0.24, 0.015, 0.085, 'white', seat);                                                     // 앉는 판(고무)
  }
}

const BUILD = {
  bench: { f: bench }, slide: { f: slide }, swing: { f: swing },
  bikerack_bay: { f: rackBay }, bikerack_post: { f: rackPost },
  ...Object.fromEntries(BIKE_COLORS.map((c, i) => [`bike_${i}`, { f: (B, near) => bike(B, c, near) }])),
};

/** glb를 읽어 소품 목록을 만든다(지금은 스크립트 모양 + 트림시트). 그림을 못 읽으면 null */
export async function loadProps(base) {
  const phone = matchMedia('(pointer: coarse)').matches, url = new URL('./models/props_trim.png', base).href;
  let img; try { img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; }); } catch (e) { console.warn('props: 트림시트를 못 읽었다', url); return null; }
  let src = img; if (phone) { const c = document.createElement('canvas'); c.width = c.height = 1024; c.getContext('2d').drawImage(img, 0, 0, 1024, 1024); src = c; } // 폰은 1024
  const map = new THREE.Texture(src); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = THREE.RepeatWrapping; map.wrapT = THREE.ClampToEdgeWrapping; map.anisotropy = 4; map.needsUpdate = true;
  const mat = new THREE.MeshLambertMaterial({ map, vertexColors: true });
  mat.onBeforeCompile = sh => shadowPatch(sh); mat.customProgramCacheKey = () => 'props' + shadowKey();
  const geo = {}, tris = {};
  for (const [k, { f }] of Object.entries(BUILD)) {
    geo[k] = {}; tris[k] = {};
    for (const lod of ['near', 'far']) { const B = new PB(); f(B, lod === 'near'); geo[k][lod] = B.geometry(); tris[k][lod] = B.tris; }
  }
  return { mat, geo, tris, map };
}

/** 구간 하나의 소품 자리. kind = 모델 이름, x·y = 2D 자리(x 동, y 북), yaw = 돌림(라디안, three.js Y축), h = 땅 높이 */
export class PropSet {
  constructor() { this.items = new Map(); this.lod = 'far'; this.made = []; this.lib = null; }
  setLod(lod) {
    this.lod = lod;
    for (const { mesh, kind } of this.made) { const g = this.lib?.geo[kind]?.[lod]; if (g) mesh.geometry = g; }
  }
  add(kind, x, y, yaw = 0, scale = 1, h = 0) { if (!this.items.has(kind)) this.items.set(kind, []); this.items.get(kind).push([x, y, yaw, scale, h]); }
  meshes(lib) {
    if (!lib) return [];
    this.lib = lib; const out = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
    for (const [kind, list] of this.items) {
      const g = lib.geo[kind]?.[this.lod]; if (!g) continue;
      const mesh = new THREE.InstancedMesh(g, lib.mat, list.length);
      list.forEach(([x, y, yaw, sc, h], i) => { p.set(x, h, -y); q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, yaw); s.setScalar(sc); mesh.setMatrixAt(i, m.compose(p, q, s)); });
      mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere(); mesh.name = 'prop:' + kind;
      this.made.push({ mesh, kind }); out.push(mesh);
    }
    return out;
  }
}

/** 2D 방향 → yaw(로컬 +X가 그 방향을 보게) */
const yawOf = d => Math.atan2(d[1], d[0]);
/** 같은 자리면 같은 결과가 나오는 난수 */
function rngAt(x, y) { let a = (Math.imul(Math.round(x * 100), 73856093) ^ Math.imul(Math.round(y * 100), 19349663)) >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/**
 * netmap.js의 spots 하나를 P에 넣는다. h = 땅 높이(안코는 0.15). 넣었으면 true.
 * - bench·slide·swing: spot.at에 하나, 로컬 +X = spot.dir
 * - bikerack: 길이 spot.len을 0.6m 칸으로 나눠 지붕 칸·기둥을 깔고, 칸의 약 60%에 자전거를 세운다(앞바퀴가 안쪽)
 */
export function placeSpot(P, sp, h = 0.15) {
  if (!['bench', 'slide', 'swing', 'bikerack'].includes(sp.kind) || !sp.dir) return false;
  const [x, y] = sp.at, d = sp.dir, yaw = yawOf(d), l = [-d[1], d[0]]; // l = 로컬 2D +y(dir의 왼쪽)
  if (sp.kind !== 'bikerack') { P.add(sp.kind, x, y, yaw, 1, h); return true; }
  const n = Math.floor(sp.len / 0.6 + 1e-6); if (n < 1) return false;
  const at = (s, t) => [x + d[0] * s + l[0] * t, y + d[1] * s + l[1] * t], R = rngAt(x, y), s0 = -sp.len / 2 + 0.3;
  for (let i = 0; i < n; i++) { const [px, py] = at(s0 + i * 0.6, 0); P.add('bikerack_bay', px, py, yaw, 1, h); }
  const posts = [0.06]; for (let k = 4; k < n; k += 4) posts.push(k * 0.6); posts.push(n * 0.6 - 0.06);
  for (const s of posts) { const [px, py] = at(-sp.len / 2 + s, 0); P.add('bikerack_post', px, py, yaw, 1, h); }
  for (let i = 0; i < n; i++) {
    if (R() > 0.6) continue;
    const st = (i % 2 ? 0.18 : -0.05) + (R() - 0.5) * 0.06, [px, py] = at(s0 + i * 0.6 + (R() - 0.5) * 0.06, st); // 핸들이 옆 자전거와 안 겹치게 한 칸 걸러 앞뒤로 엇갈린다
    P.add(`bike_${Math.floor(R() * BIKE_COLORS.length)}`, px, py, yaw + Math.PI / 2 + (R() - 0.5) * 0.08, 1, h);
  }
  return true;
}

/** 연결용 안내(이름, 크기, 원점, 방향). 확인할 때 콘솔에서 본다 */
export const PROP_INFO = {
  bench: '긴 의자 1.8×0.5×0.8m. 원점 = 앉는 판 가운데 아래 땅. +X = dir, 앉은 사람은 dir의 오른쪽(로컬 2D −y)을 본다',
  slide: '미끄럼틀 4.6×0.66×2.45m. 원점 = 전체 길이 가운데 땅. +X = dir, −X 끝이 사다리, +X 끝이 내려오는 곳',
  swing: '그네 두 자리 2.6×1.9×2.3m. 원점 = 들보 가운데 아래 땅. +X = dir(들보), 흔들리는 쪽은 dir의 양옆',
  bikerack: 'placeSpot이 bikerack_bay(0.6m 칸)·bikerack_post·bike_0~3으로 나눠 넣는다. 원점 = spot.at, +X = dir, 기둥은 dir의 왼쪽 1.05m',
};
