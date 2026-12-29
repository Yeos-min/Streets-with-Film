// 자판기 네 대(2026-12-22~, 예오스가 제미나이로 뽑은 앞면 사진·음료·광고 → prep_all.py가 가공). 유형 A·B·C·D는 작업명세_자판기.md.
// 앞면 사진에서 창만 뚫어(투명 0) 쓰고, 단추 턱·돈 넣는 곳·꺼내는 곳은 사진을 입힌 입체로 세운다. 창 안은 caseglass.js(인테리어 매핑).
// 자리는 앞면 그림의 px(specs.js). 틀: x 오른쪽, y 위, z 앞. 등이 z = 0.
import THREE from '../../src/three.js';
import { shadowPatch, shadowKey } from '../fx/shadow.js';
import { Vending } from './vending.js';
import { SPECS } from './vendspecs.js';
import { CASE_GLSL } from './vendglass.js';
import { loadBins, BINS } from './vendbin.js';
const AS = 2048, N0 = [0, 0, 1], NL = [-1, 0, 0], NR = [1, 0, 0], W = [1, 1, 1];
const lin = c => { const q = new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace); return [q.r, q.g, q.b]; };
/** 공유할 그림을 읽는다 */
export async function loadVend4(base) {
  const L = new THREE.TextureLoader(), T = async u => { const t = await L.loadAsync(new URL('./models/vend/' + u, base).href); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const out = { drinks: await T('drinks.webp') }; await Promise.all(['A', 'B', 'C', 'D'].map(async n => { out[n] = { atlas: await T(n + '_atlas.webp'), back: await T(n + '_back.webp') }; })); const kit = Object.fromEntries('ABCD'.split('').map(n => [n, makeMachine(n, out)])); Object.defineProperty(kit, 'bins', { value: await loadBins(base).catch(e => (console.warn('vendbin', e), null)) }); return kit; // bins는 자판기 넷을 도는 데(vend4Day)에 안 잡히게 숨긴다
}
export function buildGeometry(name) {
  const S = SPECS[name], { K, L, R, st } = S, D = S.d, HW = S.w / 2, fk = S.fk;
  const X = p => (p < st[0] ? p - L : p < st[1] ? st[0] - L + (p - st[0]) * st[2] : st[0] - L + (st[1] - st[0]) * st[2] + p - st[1]) * K - HW, Y = p => (S.ground - p) * K;
  const F = (x, y) => [(x - L) * fk, (y - S.top) * fk]; // 앞면 px → 아틀라스 px
  const pos = [], nor = [], uv = [], col = [], base = lin(S.base), WH = [1985, 1990], plain = c => c;
  const vtx = (p, n, u, c) => { pos.push(...p); nor.push(...n); uv.push(u[0] / AS, 1 - u[1] / AS); col.push(...c); };
  const quad = (a, b, c, d, n, ua, ub, uc, ud, cl = W, ns = null) => { const P = [a, b, c, d], U = [ua, ub, uc, ud]; for (const i of [0, 3, 2, 0, 2, 1]) vtx(P[i], ns ? ns[i] : n, U[i], cl); };
  const WK = 1 / 0.578; // 아틀라스의 민자리(밝기 200)를 흰색으로 되돌리는 값
  const flat = (a, b, c, d, n, cl, ns) => quad(a, b, c, d, n, WH, WH, WH, WH, cl.map(v => v * WK), ns);
  /** 상자. skip에 적은 면(t 위, b 아래)은 다른 것에 가려 안 보이니 안 그린다 */
  const box = (x0, x1, y0, y1, z0, z1, cl, skip) => { flat([x0, y1, z1], [x1, y1, z1], [x1, y0, z1], [x0, y0, z1], N0, cl); flat([x1, y1, z0], [x0, y1, z0], [x0, y0, z0], [x1, y0, z0], [0, 0, -1], cl); flat([x1, y1, z1], [x1, y1, z0], [x1, y0, z0], [x1, y0, z1], NR, cl); flat([x0, y1, z0], [x0, y1, z1], [x0, y0, z1], [x0, y0, z0], NL, cl); if (!skip.includes('t')) flat([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], [0, 1, 0], cl); if (!skip.includes('b')) flat([x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0], [0, -1, 0], cl); };
  // 몸통은 닫힌 한 덩어리다(2026-12-24, 예오스: 뒤 모서리가 안 이어졌다). 앞·옆·뒤·위·아래가 같은 꼭짓점 자리를 나눠 쓴다. 검사는 tools/vendcheck.mjs
  // 앞판(모서리 1.2cm를 둥글린다). 윗선은 사진 가장자리의 그늘(6px)을 피해 14px 아래에서 자른다
  const c = 0.012, e = c / K, top = Y(S.top + 14), bot = Y(S.bot - 6), t6 = S.top + 14, b6 = S.bot - 6, xs = [L + e, st[0], st[1], R - e];
  for (let i = 0; i < 3; i++) quad([X(xs[i]), top, D], [X(xs[i + 1]), top, D], [X(xs[i + 1]), bot, D], [X(xs[i]), bot, D], N0, F(xs[i], t6), F(xs[i + 1], t6), F(xs[i + 1], b6), F(xs[i], b6));
  quad([-HW, top, D - c], [-HW + c, top, D], [-HW + c, bot, D], [-HW, bot, D - c], null, F(L + 7, t6), F(L + e, t6), F(L + e, b6), F(L + 7, b6), W, [NL, N0, N0, NL]);
  quad([HW - c, top, D], [HW, top, D - c], [HW, bot, D - c], [HW - c, bot, D], null, F(R - e, t6), F(R - 7, t6), F(R - 7, b6), F(R - e, b6), W, [N0, NR, NR, N0]);
  // 옆면: 토막 [앞뒤 a~b, 위아래 v0~v1, 글자]. 오른쪽은 글자 토막만 뒤집어 양쪽 다 바로 읽힌다(B는 사선을 피해 글자 자리만)
  const SX = 1470, zc = p => (p - 1) / 558 * (D - c), yc = v => top + (bot - top) * (v - 2) / 1195;
  const cut = name === 'B' ? [[1, 145], [145, 373], [373, 559]].flatMap(([a, b], i) => [[a, b, 2, 255, 0], [a, b, 255, 425, i === 1 ? 1 : 0], [a, b, 425, 1197, 0]]) : [[1, 140, 2, 1197, 0], [140, 378, 2, 1197, 1], [378, 559, 2, 1197, 0]];
  for (const [a, b, v0, v1, t] of cut) { const ua = SX + (t ? b : a), ub = SX + (t ? a : b), h = yc(v0), l = yc(v1);
    quad([HW, h, zc(b)], [HW, h, zc(a)], [HW, l, zc(a)], [HW, l, zc(b)], NR, [ub, v0], [ua, v0], [ua, v1], [ub, v1]);
    quad([-HW, h, zc(a)], [-HW, h, zc(b)], [-HW, l, zc(b)], [-HW, l, zc(a)], NL, [SX + a, v0], [SX + b, v0], [SX + b, v1], [SX + a, v1]); }
  // 뒤·위·아래: 옆면을 자른 깊이(zs)와 앞판을 자른 자리(fx)에 맞춰 나눈다. 안 맞추면 이음매에 틈이 보인다
  const ys = name === 'B' ? [2, 255, 425, 1197] : [2, 1197], zs = [...new Set(cut.flatMap(q => [q[0], q[1]]))].sort((a, b) => a - b).map(zc), fx = xs.map(X), dark = [.012, .012, .012], lid = base.map(v => v * .92), tri = (a, b, d, n, cl) => { for (const p of [a, b, d]) vtx(p, n, WH, cl.map(v => v * WK)); };
  for (let i = 0; i < ys.length - 1; i++) flat([HW, yc(ys[i]), 0], [-HW, yc(ys[i]), 0], [-HW, yc(ys[i + 1]), 0], [HW, yc(ys[i + 1]), 0], [0, 0, -1], base.map(v => v * .6));
  for (const [y, n, cl] of [[top, [0, 1, 0], lid], [bot, [0, -1, 0], dark]]) { const up = n[1] > 0, T = (a, b, d) => (up ? tri(a, b, d, n, cl) : tri(a, d, b, n, cl)), l = z => [-HW, y, z], q = z => [HW, y, z], z3 = zs[zs.length - 1];
    for (let i = 0; i < zs.length - 1; i++) { T(l(zs[i]), l(zs[i + 1]), q(zs[i + 1])); T(l(zs[i]), q(zs[i + 1]), q(zs[i])); }
    const f = [...fx.map(x => [x, y, D]), q(z3)]; for (let i = 0; i < f.length - 1; i++) T(l(z3), f[i], f[i + 1]); }
  for (const x of [-HW + .06, HW - .06]) for (const z of [.07, D - .05]) { box(x - .012, x + .012, .014, bot, z - .012, z + .012, [.07, .075, .08], 'tb'); box(x - .045, x + .045, 0, .014, z - .03, z + .06, [.15, .16, .17], 'b'); }
  // 단추 턱: 값표 면(곧은 면) → 둥근 단추 면. 옆에서 본 꼴을 가로로 민다
  const G = S.led, [ta, tb] = G.h, prof = [[-2, 0], [0, .012], [ta - 1, .016], [ta + 1, .026]]; for (let i = 0; i <= 5; i++) { const a = -Math.PI * .36 + i / 5 * Math.PI * .8; prof.push([(ta + tb) / 2 + Math.sin(a) * (tb - ta) * .56, .012 + Math.cos(a) * .028]); } prof.push([Math.max(tb + 1, prof[prof.length - 1][0] + .5), 0]); for (let i = prof.length - 1; i > 0; i--) if (prof[i][0] <= prof[i - 1][0]) prof.splice(i - 1, 1); // 되감기는 점은 뺀다(면이 접혔다)
  G.ys.forEach((y0, r) => { if (!S.n[r]) return;
    const xa = G.x0, xr = G.x1[r], [V0, UW, VH] = G.at[r], P = prof.map(([y, z]) => [Y(y0 + y), D + z]);
    const n = P.map((p, i) => { const a = P[Math.max(i - 1, 0)], b = P[Math.min(i + 1, P.length - 1)], ty = b[0] - a[0], tz = b[1] - a[1], l = Math.hypot(ty, tz) || 1; return [0, tz / l, -ty / l]; });
    const v = i => V0 + 2 + Math.min(Math.max(prof[i][0] / tb, 0.02), .97) * (VH - 3);
    for (let i = 0; i < P.length - 1; i++) quad([X(xa), ...P[i]], [X(xr), ...P[i]], [X(xr), ...P[i + 1]], [X(xa), ...P[i + 1]], null, [2, v(i)], [UW - 2, v(i)], [UW - 2, v(i + 1)], [2, v(i + 1)], W, [n[i], n[i], n[i + 1], n[i + 1]]);
    const ym = Y(y0 + (ta + tb) / 2), Q = P.map(([y, z]) => [ym + (y - ym) * .8, D + (z - D) * .82]), PC = name === 'B' ? [.72, .69, .60] : [.8, .81, .82];
    for (const [x, s] of [[X(xa), -1], [X(xr), 1]]) for (let i = 0; i < P.length - 1; i++) {
      const w = x + s * .007, a = [x, ...P[i]], b = [w, ...Q[i]], cc = [w, ...Q[i + 1]], d = [x, ...P[i + 1]], z0 = [w, Q[i][0], D - .002], z1 = [w, Q[i + 1][0], D - .002], m0 = [.7 * s, n[i][1] * .7, n[i][2] * .7], m1 = [.7 * s, n[i + 1][1] * .7, n[i + 1][2] * .7];
      if (s > 0) { flat(a, b, cc, d, null, PC, [n[i], m0, m1, n[i + 1]]); flat(b, z0, z1, cc, NR, PC); } else { flat(b, a, d, cc, null, PC, [m0, n[i], n[i + 1], m1]); flat(z0, b, cc, z1, NL, PC); } } });
  // 튀어나온 부품: 둥근 네모(반지름 rad)를 h만큼 세운다. 앞은 사진, 옆은 그 가장자리 색
  for (const [x0, x1, y0, y1, rad, h, plate] of S.parts) {
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, r = Math.min(rad, (x1 - x0) / 2, (y1 - y0) / 2), seg = r > 40 ? 7 : 3, pts = [], mx = plate ? p => HW - (R - p) * K : X, U = plate ? (p) => [1470 + (p[0] - 1040) * 198 / 244, 1212 + (p[1] - 760) * 640 / 788] : p => F(p[0], p[1]);
    [[1, -1, 0], [-1, -1, 1], [-1, 1, 2], [1, 1, 3]].forEach(([sx, sy, q]) => { for (let i = 0; i <= seg; i++) { const a = (q + i / seg) * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a); pts.push([cx + sx * ((x1 - x0) / 2 - r) + ca * r, cy + sy * ((y1 - y0) / 2 - r) - sa * r, ca, sa]); } });
    const b = .004 / K, bz = Math.min(.005, h * .4), inn = pts.map(p => [cx + (p[0] - cx) * (1 - b / ((x1 - x0) / 2)), cy + (p[1] - cy) * (1 - b / ((y1 - y0) / 2))]), P = (p, z) => [mx(p[0]), Y(p[1]), D + z], ni = p => { const k = 3 / ((x1 - x0) / 2), l = 3 / ((y1 - y0) / 2); return U([cx + (p[0] - cx) * (1 - k), cy + (p[1] - cy) * (1 - l)]); };
    for (let i = 0; i < pts.length; i++) { const j = (i + 1) % pts.length, A = pts[i], B = pts[j], IA = inn[i], IB = inn[j]; if (Math.hypot(A[0] - B[0], A[1] - B[1]) < .01) continue; const na = [A[2], A[3], 0], nb = [B[2], B[3], 0];
      if (i && j) { vtx(P(inn[0], h), N0, U(inn[0]), W); vtx(P(IA, h), N0, U(IA), W); vtx(P(IB, h), N0, U(IB), W); }
      quad(P(IA, h), P(IB, h), P(B, h - bz), P(A, h - bz), null, U(IA), U(IB), ni(B), ni(A), W, [N0, N0, nb, na]);
      quad(P(A, h - bz), P(B, h - bz), P(B, 0), P(A, 0), null, ni(A), ni(B), ni(B), ni(A), [.9, .9, .9], [na, nb, nb, na]); }
  }
  const g = new THREE.BufferGeometry(), set = (k, a, n) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)), M = new Map(), idx = [], o = [[], [], [], []];
  for (let i = 0; i < pos.length / 3; i++) { const v = [pos.slice(i * 3, i * 3 + 3), nor.slice(i * 3, i * 3 + 3), uv.slice(i * 2, i * 2 + 2), col.slice(i * 3, i * 3 + 3)], k = v.map(a => a.map(x => Math.round(x * 1e5)).join()).join('|'); let n = M.get(k); if (n === undefined) { M.set(k, n = M.size); v.forEach((a, j) => o[j].push(...a)); } idx.push(n); } // 자리·방향·그림·색이 다 같은 꼭짓점은 하나로
  const tr = []; for (let i = 0; i < idx.length; i += 3) if (idx[i] !== idx[i + 1] && idx[i + 1] !== idx[i + 2] && idx[i] !== idx[i + 2]) tr.push(idx[i], idx[i + 1], idx[i + 2]);
  set('position', o[0], 3); set('normal', o[1], 3); set('uv', o[2], 2); set('color', o[3], 3); g.setIndex(tr);
  return { g, X, Y, tris: tr.length / 3 };
}
function makeMachine(name, tex) {
  const S = SPECS[name], { g, X, Y, tris } = buildGeometry(name), V = (...a) => ({ value: a.length === 1 ? a[0] : a.length === 3 ? new THREE.Vector3(...a) : new THREE.Vector4(...a) });
  const ys = S.led.ys.map(y => Y(y + S.led.h[0] * .55)), wb = Y(S.win[3]); while (ys.length < 3) ys.push(wb - .5);
  const pick = new Array(42).fill(0); S.rows.forEach((r, i) => r.forEach((id, j) => { pick[i * 14 + j] = id; }));
  const U = { tCans: V(tex.drinks), tBack: V(tex[name].back), uWin: V(X(S.win[0]), X(S.win[1]), wb, Y(S.win[2])), uAdR: S.ad ? V(X(S.ad[0]), X(S.ad[1]), Y(S.ad[3]), Y(S.ad[2])) : V(9, 9, 9, 9), uShelf: V(...ys), uSlot: V(X(S.slot[0]), S.slot[1] * S.st[2] * S.K, SPECS._drink.cw * S.scale, SPECS._drink.ch * S.scale), uCount: V(...S.n), uDepth: V(.17), uCard: V(.06), uAdY: V(S.adTop ? Y(S.adTop) : wb - 1), uPick: V(pick), uLit: V(1), uEnv: V(0), uDark: V(1), uSeed: V(name.charCodeAt(0) * 7.3), uSkyA: V(new THREE.Color('#5a76b8')), uSkyB: V(new THREE.Color('#e7b48e')) };
  const mat = new THREE.MeshLambertMaterial({ map: tex[name].atlas, vertexColors: true });
  mat.customProgramCacheKey = () => 'vend4' + S.d + shadowKey(); mat.onBeforeCompile = sh => { Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLP; varying vec3 vLC;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLP = position; vLC = (inverse(modelMatrix * instanceMatrix) * vec4(cameraPosition, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + CASE_GLSL).replace('#include <emissivemap_fragment>', `
      float gl = 1.0 - diffuseColor.a; diffuseColor.a = 1.0; vec3 dPx = dFdx(vLP), dPy = dFdy(vLP);
      if (vLP.x > uAdR.x && vLP.x < uAdR.y && vLP.y > uAdR.z && vLP.y < uAdR.w && vLP.z > ${(S.d - .001).toFixed(3)}) { totalEmissiveRadiance += diffuseColor.rgb * 0.75 * uLit; diffuseColor.rgb *= mix(0.7, 0.35, uDark); } // 뒤에서 빛나는 광고 판
      if (gl > 0.02) { vec3 V = normalize(vLP - vLC), gp = vec3(clamp(vLP.x, uWin.x + 1e-3, uWin.y - 1e-3), clamp(vLP.y, uWin.z + 1e-3, uWin.w - 1e-3), vLP.z); vec3 I = vendCase(vec3(gp.xy, 0.0), V, dPx, dPy);
        vec4 rf = vendGlass(gp, V); totalEmissiveRadiance += gl * (I * uLit * 0.954 * (1.0 - rf.a) + rf.rgb); diffuseColor.rgb = mix(diffuseColor.rgb, I * 0.72 * (1.0 - rf.a) * (1.0 - uDark), gl); }`); shadowPatch(sh); };
  return { g, mat, U, tris, w: S.w, d: S.d };
}
/** 거리에 놓는 통(props/vending.js Vending과 같은 쓰임). kit = loadVend4 결과. 빈 용기 통은 vendbin.js. 유형 몫은 고르게(근거 없음) */
export class Vend4 extends Vending {
  constructor(kit) { super(); this.kit = kit; this.at4 = { A: [], B: [], C: [], D: [] }; this.atB = BINS.map(() => []); }
  /** 빈 용기 통: 모양은 자리로 고른다(같은 자리면 늘 같은 통). c는 통 가운데라 등까지 0.2m 물린다 */
  bin(c, f, y0, k) { if (!this.kit?.bins) return super.bin(c, f, y0, k); const h = Math.abs(Math.sin(c[0] * 12.9898 + c[1] * 78.233) * 43758.5453) % 1, tw = (h * 7919) % 1 - .5; this.atB[Math.floor(h * BINS.length)].push(new THREE.Matrix4().makeRotationY(Math.atan2(f[0], -f[1]) + tw * .12).setPosition(c[0] - f[0] * .2, y0, -(c[1] - f[1] * .2))); }
  row(o, t, f, len, y0, rng, max = 5) {
    let s = 0, n = 0, last = -1; const at = (a, b) => [o[0] + t[0] * a + f[0] * b, o[1] + t[1] * a + f[1] * b], ry = Math.atan2(f[0], -f[1]);
    while (n < max) { let k = Math.floor(rng() * 4); if (k === last) k = (k + 1 + Math.floor(rng() * 3)) % 4; last = k; const N = 'ABCD'[k], M = SPECS[N], bin = n === 0 || rng() < 0.55, need = M.w + (bin ? 0.5 : 0) + 0.06; if (s + need > len) break;
      const p = at(s + M.w / 2, 0.02); this.at4[N].push(new THREE.Matrix4().makeRotationY(ry).setPosition(p[0], y0, -p[1])); s += M.w + 0.06; n++; this.count++;
      if (bin) { this.bin(at(s + 0.21, 0.24), f, y0, k); s += 0.5; } }
    if (!n) return null; return { n, a: at(0, 0.9), b: at(s, 0.9), box: [at(0, 0), at(s, 0), at(s, 0.9), at(0, 0.9)], light: { a: at(0.3, 1.1), b: at(s - 0.3, 1.1), h: 1.35, kind: 'vend' } };
  }
  /** 넘길 수 있는 자료: 모양 이름 → 자리 행렬 16개씩 */
  data() { const pk = L => { const a = new Float32Array(L.length * 16); L.forEach((m, i) => a.set(m.elements, i * 16)); return a; }, at = {}, bins = []; if (this.kit) for (const [n, L] of Object.entries(this.at4)) if (L.length) at[n] = pk(L); if (this.kit?.bins) this.atB.forEach((L, i) => { if (L.length) bins[i] = pk(L); }); return { ...super.data(), at, bins }; }
}
/** 자료 → 인스턴스 메시들 { vendA, …, vendBin0, … } */
export function vend4Meshes(d, kit) { const o = {}, mk = (g, mat, a) => { const m = new THREE.InstancedMesh(g, mat, a.length / 16); m.instanceMatrix.array.set(a); m.computeBoundingSphere(); return m; }; if (!kit) return o; for (const n in d.at || {}) o['vend' + n] = mk(kit[n].g, kit[n].mat, d.at[n]); if (kit.bins) (d.bins || []).forEach((a, i) => { if (a) o['vendBin' + i] = mk(kit.bins.g[i], kit.bins.m, a); }); return o; }
/** 낮밤: 진열창 불빛과 유리에 비친 길 건너편.
 * dark: 등불이 바깥빛에 묻히지 않고 보이는 몫(main.js의 LU.uDayK. 밤 1, 갠 한낮 0.04). 2026-12-27: 낮에도 진열창이 밤의 0.6배로 스스로 빛나서 비 오는 낮에는 벽보다 네 배쯤 밝았다.
 * 낮에는 유리로 든 바깥빛이 캔을 비춘다(그늘이면 그늘만큼). env: 길 건너편의 밝기(갠 낮 두 시를 1로) */
export function vend4Day(kit, s, dark = 1, env = 1, LU = null) { for (const M of Object.values(kit)) { M.U.uLit.value = 1.4 * dark; M.U.uDark.value = dark; M.U.uEnv.value = (1 - s.lampOn) * env; if (LU) { M.U.uSkyA.value.copy(LU.uSkyZ.value).lerp(LU.uSkyM.value, 0.4); M.U.uSkyB.value.copy(LU.uSkyH.value); } /* 유리에 비치는 하늘: 지금 하늘의 색(2026-12-28: 이름이 틀려서 늘 처음 넣은 저녁 색이었다) */ } }
