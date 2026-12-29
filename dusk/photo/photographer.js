// 자동 촬영 2단계 「사진가」(2026-12-15, 예오스: 화각·카메라 설정을 실제 사진가처럼 자율적으로 조작해서 찍어야 한다).
// 찍을 때마다 이렇게 한다: ① 둘레에서 피사체를 찾는다(가게·사람·차·길·올려다본 간판·젖은 바닥·작은 불빛)
//   ② 피사체마다 설 자리·높이·렌즈·조리개·초점·가로세로·놓을 자리를 정한다 ③ 작은 그림으로 미리 보고(노출도 여기서 잰다) 점수를 매긴다
//   ④ 방금 찍은 것과 비슷하면 깎는다 ⑤ 제일 나은 것도 모자라면 안 찍고 조금 더 걷는다.
// 화각·흐림은 fx/lens.js의 35mm 필름 식 그대로 쓴다. 사진은 3:2(세로 사진은 카메라를 90도 돌린다). 내 우산은 안 나온다.
// 피사체의 종류·무게·점수 식·간격은 Claude가 정했다(예오스 결정 아님).
// 「새 피사체」(2026-12-24, 예오스: 자동 촬영은 파일이 안 겹치니 고쳐도 된다. 근거: 조사/2026-12-24_자동촬영_알고리즘_점검.md 1·2):
//   12월 18일 뒤에 도시에 생긴 것을 후보로 넣는다. 고가·둑(길이 선로 밑을 지나는 자리를 마주 보기), 고가 따라·선로변(선로를 따라), 비탈(긴 렌즈로 눌러서), 세워 둔 차.
//   옆 벽이 화면을 덮는 구도는 거른다(sides). 빈 거리는 앞이 24m 넘게 트였을 때만(건너편 건물 벽만 찍힌 것이 시험에서 세 번 나왔다).
//   강은 넣지 않았다: 물가 3m에 서도 물이 호안 벽 밑에 가려 길바닥만 찍혔다(시험 촬영, 메구로강형). 난간에 붙거나 다리 가운데로 찾아가는 것은 「설 자리」를 고치는 일이다(점검 문서 4).
//   사람은 해가 떠 있으면 뒤에 가게 불빛이 없어도 후보로 둔다(전에는 밤 기준 하나뿐이었다). 거리·렌즈·무게는 Claude가 시험 촬영으로 정했다.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { MM } from '../fx/lens.js';
import { PhotoFx, lights } from '../fx/flare.js';
import { meterGain } from '../fx/autoexp.js';
import { CarSmearPass, ExposePass, expose, plan, samples } from './shutter.js';

const PW = 120, PH = 80, TRY = 8, REACH = 3.5; // 미리 보는 그림 크기, 한 번에 미리 보는 수, 걷는 자리에서 벗어나는 거리(m)
const FNS = [1.2, 1.4, 2, 2.8, 4, 5.6, 8];
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), near = (a, x) => a.reduce((p, q) => (Math.abs(Math.log(q / x)) < Math.abs(Math.log(p / x)) ? q : p));
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const aces = x => clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0, 1);

export class Photographer {
  /** D: main.js의 window.__dusk(장면·카메라·도시·행인·차·렌즈) */
  constructor(D, rnd = Math.random) {
    this.D = D; this.rnd = rnd; this.log = []; this.used = new Map();
    this.cam = new THREE.PerspectiveCamera(40, 1.5, D.camera.near, D.camera.far); this.cam.rotation.order = 'YXZ'; this.cam.layers.mask = D.camera.layers.mask;
    this.fx = new PhotoFx({ HALO: '0.2 * exp(-d * 24.0)', RAY: '(l.z < 0.0 ? 0.0 : exp(-d / (l.z * 3.0 + 0.002)))', RAYF: '4.0' }); /* 빛번짐·빛 갈래를 걷는 화면(fx/flare.js의 WalkFlare)과 같게: 뷰파인더로 본 것과 찍힌 것이 같아야 한다 */ D.composer.insertPass(this.fx, D.composer.passes.findIndex(p => p.foc) + 1); // 비네트·플레어: 조리개 뒤, 번짐 앞. 평소에는 꺼져 있다
    this.sm = new CarSmearPass(D.camera); D.composer.insertPass(this.sm, D.composer.passes.indexOf(D.dropPass)); this.xp = new ExposePass(); D.composer.insertPass(this.xp, D.composer.passes.indexOf(this.fx) + 1); // 「셔터스피드」 빛을 모으는 단계
    this.rt = new THREE.WebGLRenderTarget(PW, PH, { type: THREE.FloatType }); this.rt.depthTexture = new THREE.DepthTexture(PW, PH); this.px = new Float32Array(PW * PH * 4);
    this.rz = new THREE.WebGLRenderTarget(PW, PH, { type: THREE.FloatType, depthBuffer: false }); this.pz = new Float32Array(PW * PH * 4); this.qz = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { tD: { value: null }, uN: { value: 0.1 }, uF: { value: 1000 } }, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'uniform sampler2D tD; uniform float uN, uF; varying vec2 vUv; void main() { float z = texture2D(tD, vUv).r; gl_FragColor = vec4(uN * uF / (uF - z * (uF - uN)), 0.0, 0.0, 1.0); }' })); // 「풍경 초점」 거리 그림
  }
  r(a, b) { return a + this.rnd() * (b - a); }
  // ── 서 있을 수 있나, 보이나 ──
  /** 두 점 사이를 벽이 막는가 */
  blocked(ax, ay, bx, by, pole = 0) {
    const W = this.D.W, dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1e-6, x0 = Math.min(ax, bx), x1 = Math.max(ax, bx), y0 = Math.min(ay, by), y1 = Math.max(ay, by);
    for (const s of W.segs) {
      const [p, q] = s; if (s[2] || Math.max(p[0], q[0]) < x0 || Math.min(p[0], q[0]) > x1 || Math.max(p[1], q[1]) < y0 || Math.min(p[1], q[1]) > y1) continue;
      const ex = q[0] - p[0], ey = q[1] - p[1], den = dx * ey - dy * ex; if (Math.abs(den) < 1e-9) continue;
      const t = ((p[0] - ax) * ey - (p[1] - ay) * ex) / den, u = ((p[0] - ax) * dy - (p[1] - ay) * dx) / den; if (t > 0.001 && t < 0.999 && u >= 0 && u <= 1) return true;
    }
    if (pole) for (const c of W.colliders) { if (c[3] !== undefined) continue; const t = ((c[0] - ax) * dx + (c[1] - ay) * dy) / (L * L); if (t < 0 || t > 0.8) continue; if (t * L < (pole > 0.07 ? 18 : 6) && Math.hypot(ax + dx * t - c[0], ay + dy * t - c[1]) < c[2] + pole * t * L) return true; }
    if (pole > 0.07) for (const c of this.D.traffic.cars) { const t = ((c.x - ax) * dx + (c.y - ay) * dy) / (L * L); if (t > 0 && t < 0.95 && Math.hypot(ax + dx * t - c.x, ay + dy * t - c.y) < 2.6) return true; } // 지나가는 차가 앞을 막는다
    return false;
  }
  /** 구도의 좌우 가장자리 쪽(화각 절반의 0.6)으로도 need(m)만큼 트였나. 바로 옆 벽이 화면을 덮는 구도를 거른다(시험 촬영 2026-12-24: 가운데만 트였는지 보면 가게 벽이 화면의 8할인 사진이 뽑혔다) */
  sides(o, need = 8, max = 32) { const hw = Math.atan((o.port ? 12 : 18) / o.mm) * 0.6; return this.clear(o.x, o.y, o.yaw - hw, max) >= need && this.clear(o.x, o.y, o.yaw + hw, max) >= need; }
  /** 걷는 자리 둘레에서 설 자리 하나. toward: 이쪽으로 치우쳐 선다 */
  spot(reach = REACH) {
    const { player: P, sim } = this.D; if (this.staged && this.D.gait.bike) return [P.x, P.y]; // 「찍는 모습」 자전거에서는 선 자리에서 찍는다
    for (let k = 0; k < 8; k++) { const a = this.r(0, 6.283), d = reach * Math.sqrt(this.rnd()), [x, y] = sim.collide(P.x + Math.cos(a) * d, P.y + Math.sin(a) * d, 0.45); if (Math.hypot(x - P.x, y - P.y) < reach + 0.5 && !this.blocked(P.x, P.y, x, y) && !(this.staged && this.inRoad(x, y))) return [x, y]; }
    return [P.x, P.y];
  }
  /** 「찍는 모습」 보도가 있는 길의 차도인가(정말 걸어가서 찍으므로 차도로 내려서지 않는다) */
  inRoad(x, y) { const N = this.D.autowalk.planner?.netAt?.(x, y); if (!N) return false; for (const e of N.real) { if (!(e.C.walk > 0)) continue; const px = x - e.a.p[0], py = y - e.a.p[1], t = Math.max(0, Math.min(e.L, px * e.d[0] + py * e.d[1])); if (Math.hypot(px - e.d[0] * t, py - e.d[1] * t) < e.C.carr + 0.1) return true; } return false; }
  clear(x, y, yaw, max = 90) { const ux = -Math.sin(yaw), uy = Math.cos(yaw); for (let d = 8; d <= max; d += 8) if (this.blocked(x, y, x + ux * d, y + uy * d)) return d - 8; return max; }
  // ── 구도 하나: 목표 점 T(x, y, 높이)가 화면의 (u, v)에 오게 한다. u, v는 -1~1(오른쪽·위가 +) ──
  frame(o, T) {
    const dx = T[0] - o.x, dy = T[1] - o.y, d = Math.hypot(dx, dy), hw = (o.port ? 12 : 18) / o.mm, hh = (o.port ? 18 : 12) / o.mm;
    o.z = this.D.sim.ground(o.x, o.y) + o.h; o.yaw = Math.atan2(-dx, dy) + Math.atan(o.u * hw); o.pitch = o.level ? 0 : clamp(Math.atan2(T[2] - o.z, d) - Math.atan(o.v * hh), -0.9, 1.1);
    o.dist = Math.hypot(d, T[2] - o.z); if (!o.focus) o.focus = o.dist; return o;
  }
  // ── ① ② 피사체와 구도 ──
  ideas() {
    const { D } = this, P = D.player, G = (x, y) => D.sim.ground(x, y), out = [], R = this.r.bind(this), pick = a => a[Math.floor(this.rnd() * a.length)], rain = D.weather.w > 0.3, dusk = D.day.s.hemiI > 0.9, sunUp = D.day.s.sunDir.y > 0.05;
    const add = (o, T, g) => { const [x, y] = o.at || this.spot(o.reach); o.x = x; o.y = y; if (o.fit) { const d = Math.hypot(T[0] - x, T[1] - y); o.mm = (o.fit[1] * (o.fit[0] === 'w' ? (o.port ? 24 : 36) : o.port ? 36 : 24) * d) / o.fit[2]; if (o.mm < 18 || o.mm > 120) return; } o.mm = near(MM, o.mm); this.frame(o, T); if (o.los !== false && this.blocked(x, y, T[0], T[1], o.pole ?? 0.04)) return; if (o.side && !this.sides(o, o.side)) return; o.geo = g; out.push(o); };
    const lit = D.W.lights.filter(l => Math.hypot(l.a[0] - P.x, l.a[1] - P.y) < 45), shops = lit.filter(l => l.kind === 'shop' || l.kind === 'konbini');
    // 가게 정면: 마주 설수록 좋다. 수직선이 서게 카메라를 눕히지 않는다
    for (const l of shops) {
      const ex = l.b[0] - l.a[0], ey = l.b[1] - l.a[1], len = Math.hypot(ex, ey); if (len < 2.4) continue; const cx = (l.a[0] + l.b[0]) / 2, cy = (l.a[1] + l.b[1]) / 2, gy = G(cx, cy), d0 = Math.hypot(cx - P.x, cy - P.y); if (d0 < 3.5 || d0 > 26) continue;
      const id = 'shop' + Math.round(cx) + ',' + Math.round(cy), sq = Math.abs((cx - P.x) * ey - (cy - P.y) * ex) / (d0 * len);
      if (sq > 0.93) { for (let k = 0; k < 2; k++) add({ kind: '가게', pole: 0.09, id, h: R(1.3, 1.65), fit: ['w', pick([0.45, 0.6, 0.8]), len], f: pick([2.8, 4, 5.6]), u: pick([0, 0, -0.25, 0.25]), v: 0, level: true, port: len < 5 && this.rnd() < 0.5 }, [cx, cy, gy + 1.5], sq); }
      else if (sq > 0.35 && d0 < 14) add({ kind: '가게 비스듬히', pole: 0.08, id, h: R(1.2, 1.6), fit: ['w', 0.5, len * Math.max(0.5, sq)], f: 2, u: pick([-0.33, 0.33]), v: 0, level: true, port: this.rnd() < 0.5 }, [cx, cy, gy + 1.5], 0.75);
      // 유리 안의 조각
      if (d0 > 5 && d0 < 16 && sq > 0.7) { const t = R(0.2, 0.8); add({ kind: '창 안', pole: 0.09, id, h: 1.5, mm: pick([70, 85]), f: 2, u: R(-0.3, 0.3), v: R(-0.2, 0.2), port: this.rnd() < 0.6 }, [l.a[0] + ex * t, l.a[1] + ey * t, gy + R(1.3, 1.9)], 0.8); }
    }
    // 사람: 뒤에 밝은 가게가 있으면 실루엣이 산다. 걷는 쪽을 비워 둔다
    for (const p of D.crowd.ps) {
      const d = Math.hypot(p.x - P.x, p.y - P.y); if (d < 5 || d > 32) continue; const ux = (p.x - P.x) / d, uy = (p.y - P.y) / d; let back = 0;
      for (const l of shops) { const cx = (l.a[0] + l.b[0]) / 2 - p.x, cy = (l.a[1] + l.b[1]) / 2 - p.y, t = cx * ux + cy * uy; if (t > 0.5 && t < 22) back = Math.max(back, 1 - Math.abs(cx * uy - cy * ux) / 4); }
      if (back < 0.35 && !sunUp) continue; // 투명 실루엣이라 뒤에 불빛이 없으면 어둠에 묻힌다. 해가 떠 있으면 벽·길을 배경으로도 보인다(2026-12-24)
      const across = Math.cos(p.hd) * uy - Math.sin(p.hd) * ux, port = this.rnd() < 0.55; // +: 화면 오른쪽으로 걷는다
      add({ kind: '사람', sub: p, up: 1.0, reach: this.staged ? 0.5 : undefined, id: 'p' + p.kind + p.r + Math.round(p.v0 * 100), h: R(1.0, 1.5), fit: ['h', R(0.3, 0.55), 1.75], f: pick([1.4, 2]), u: -Math.sign(across) * 0.3, v: -0.15, port, pole: 0.02 }, [p.x, p.y, G(p.x, p.y) + 1.0], back < 0.35 ? 0.6 : 0.6 + 0.6 * Math.max(0, back));
    }
    // 차: 낮은 자리에서 긴 렌즈로, 전조등을 앞에 둔다
    for (const c of D.traffic.cars) { const d = Math.hypot(c.x - P.x, c.y - P.y); if (d < 9 || d > 60) continue; const face = -(Math.cos(c.h) * (c.x - P.x) + Math.sin(c.h) * (c.y - P.y)) / d; add({ kind: '차', sub: c, up: 0.9, reach: this.staged ? 0.5 : undefined, id: 'c' + c.id, h: R(0.5, 1.2), fit: ['w', R(0.22, 0.45), 2.6], f: pick([2, 2.8]), u: pick([-0.33, 0.33]), v: -0.3, port: this.rnd() < 0.5 }, [c.x, c.y, G(c.x, c.y) + 0.9], 0.55 + 0.45 * Math.abs(face)); }
    // 길: 긴 렌즈로 간판을 겹치거나, 표준 렌즈로. 가운데를 피한다
    const look = D.autowalk.on && D.autowalk.look !== undefined ? D.autowalk.look : P.yaw;
    for (let k = 0; k < 4; k++) { const a = look + (k % 2 ? Math.PI : 0) + R(-0.08, 0.08), at = this.spot(), L = this.clear(at[0], at[1], a); if (L < 32) continue; const mm = pick([35, 50, 70, 85, 85]), far = Math.min(L, 60); add({ kind: mm >= 70 ? '길 겹치기' : '길', side: 8, id: 'st' + Math.round(a * 2) + Math.round(P.x / 40) + Math.round(P.y / 40), at, h: R(1.2, 1.7), mm, f: pick([2.8, 4, 5.6]), u: R(-0.35, 0.35), v: mm >= 70 ? -0.35 : pick([-0.4, 0.25]), port: this.rnd() < 0.6, los: false, focus: mm >= 70 ? 28 : 12 }, [at[0] - Math.sin(a) * far, at[1] + Math.cos(a) * far, G(at[0], at[1]) + 1.6], 0.5 + L / 180); }
    // 올려다보기: 하늘빛이 남았을 때 건물 윤곽과 전선
    for (let k = 0; k < (dusk ? 3 : 1); k++) { const at = this.spot(), a = look + pick([0, Math.PI]) + pick([-1, 1]) * R(0.15, 0.6), d = 14; add({ kind: '올려다보기', id: 'up' + Math.round(a * 2) + Math.round(P.x / 30) + Math.round(P.y / 30), at, h: 1.5, mm: pick([24, 28, 35, 50]), f: 5.6, u: 0, v: 0, port: this.rnd() < 0.7, los: false, focus: 20 }, [at[0] - Math.sin(a) * d, at[1] + Math.cos(a) * d, G(at[0], at[1]) + R(7, 13)], dusk ? 0.75 : 0.4); }
    // 젖은 바닥: 쪼그려 앉아 건너편 불빛이 바닥에 길게 비친 것
    if (rain) for (const l of shops) { const cx = (l.a[0] + l.b[0]) / 2, cy = (l.a[1] + l.b[1]) / 2, d = Math.hypot(cx - P.x, cy - P.y); if (d < 8 || d > 34) continue; add({ kind: '젖은 바닥', id: 'shop' + Math.round(cx) + ',' + Math.round(cy), h: R(0.22, 0.4), mm: pick([28, 35, 50]), f: pick([2, 2.8]), u: pick([-0.3, 0, 0.3]), v: R(0.3, 0.55), port: this.rnd() < 0.65 }, [cx, cy, G(cx, cy) + 1.6], 0.85); }
    // 작은 불빛: 자판기·등. 가까이 맞추고 뒤를 크게 흐린다
    for (const l of lit) { if (l.kind !== 'vend' && l.kind !== 'lantern' && l.kind !== 'globe') continue; const cx = (l.a[0] + l.b[0]) / 2, cy = (l.a[1] + l.b[1]) / 2, d = Math.hypot(cx - P.x, cy - P.y); if (d < 3 || d > 20) continue; add({ kind: l.kind === 'vend' ? '자판기' : '등', id: 'l' + Math.round(cx) + ',' + Math.round(cy), h: 1.4, fit: l.kind === 'vend' ? ['h', 0.5, 2] : undefined, mm: 70, f: 1.4, u: pick([-0.35, 0.35]), v: l.kind === 'vend' ? 0 : 0.2, port: this.rnd() < 0.6 }, [cx, cy, G(cx, cy) + Math.min(l.h, 4) * (l.kind === 'vend' ? 0.75 : 1)], 1); }
    this.terrain(add, look);
    if (!this.narrow) { const W = ['빈 거리', '물에 비친 대칭', '멀리 겹친 건물']; if (this.rnd() < 0.3) W.push('기울인 구도'); for (const k of W) { if (k === '물에 비친 대칭' && !rain) continue; const a = this.wide(k).sort((p, q) => q.geo - p.geo).slice(0, 5); for (const o of a) { o.wide = 1; o.geo = Math.min(1, o.geo); } out.push(...a); } }
    return out;
  }
  // ── 「새 피사체」(2026-12-24): 선로(고가·둑·선로변)·비탈·세워 둔 차. 걷는 자리 가까이에 있을 때만 후보가 된다 ──
  /** 지금 불러 둔 구획들(새 도시 city=w에만 있다. 없으면 빈 목록이라 새 피사체가 안 나올 뿐이다) */
  dists() { const m = this.D.city?.ds; return m ? [...m.values()] : []; }
  /** 둘레의 선로 점(4m마다 있는 것을 8m마다). up: 땅에서 선로까지 높이, dir: 선로 방향 */
  railsNear(R) {
    const { D } = this, P = D.player, out = []; for (const d of this.dists()) for (const r of d.data?.net?.spec?.rails || []) { const p = r.pts; for (let i = 1; i < p.length - 1; i += 2) { const q = p[i], dd = Math.hypot(q[0] - P.x, q[1] - P.y); if (dd < R) out.push({ x: q[0], y: q[1], up: q[2] - D.sim.ground(q[0], q[1]), d: dd, dir: Math.atan2(-(p[i + 1][0] - p[i - 1][0]), p[i + 1][1] - p[i - 1][1]), half: r.half || 5 }); } }
    return out.sort((a, b) => a.d - b.d);
  }
  /** 길이 선로 밑을 지나는 자리(고가 밑·굴다리)의 가운데 점. 가까운 것부터 */
  railGaps(R) {
    const { D } = this, P = D.player, out = []; for (const d of this.dists()) for (const r of d.data?.net?.spec?.rails || []) for (const g of r.gaps || []) { if (g[2] !== 'under' && g[2] !== 'low' && g[2] !== 'foot') continue; const tm = (g[0] + g[1]) / 2, p = r.pts; let k = -1; for (let i = 0; i < p.length; i++) if (Math.abs(p[i][3] - tm) < 4 && (k < 0 || Math.abs(p[i][3] - tm) < Math.abs(p[k][3] - tm))) k = i; if (k < 0) continue; const q = p[k], dd = Math.hypot(q[0] - P.x, q[1] - P.y); if (dd < R && !out.some(o => Math.hypot(o.x - q[0], o.y - q[1]) < 6)) out.push({ x: q[0], y: q[1], up: q[2] - D.sim.ground(q[0], q[1]), d: dd, half: r.half || 5 }); }
    return out.sort((a, b) => a.d - b.d);
  }
  terrain(add, look) {
    const { D } = this, P = D.player, R = this.r.bind(this), pick = a => a[Math.floor(this.rnd() * a.length)], G = (x, y) => D.sim.ground(x, y), ux = a => -Math.sin(a), uy = a => Math.cos(a);
    // 고가·둑: 길이 선로 밑을 지나는 자리를, 그 길 위에서 마주 본다(길 양옆 건물 사이로 다리가 가로지르는 구도). 선로에서 가장 가까운 점을 그냥 올려다보면 옆 건물 벽이 화면을 덮었다(시험 촬영 2026-12-24)
    for (const q of this.railGaps(60).slice(0, 2)) { if (q.up < 2.5 || q.d < q.half + 8 || q.d > 50) continue; const at = this.spot(), dd = Math.hypot(q.x - at[0], q.y - at[1]), a = Math.atan2(-(q.x - at[0]), q.y - at[1]); if (this.clear(at[0], at[1], a, 48) < Math.min(40, Math.floor((dd - q.half - 2) / 8) * 8)) continue;
      add({ kind: q.up >= 6.5 ? '고가' : '둑', side: 8, id: 'ru' + Math.round(q.x / 12) + ',' + Math.round(q.y / 12), at, h: R(1.1, 1.6), fit: ['h', R(0.4, 0.6), q.up + 3], f: pick([4, 5.6]), u: R(-0.25, 0.25), v: R(-0.15, 0.1), port: this.rnd() < 0.5, los: false, focus: dd }, [q.x, q.y, G(q.x, q.y) + q.up * 0.6], 1.4); } // 무게 1.4: 드물게 만나는 것이라 보통 후보(1 안팎)보다 조금 앞세운다. 굴다리는 어두운 면이 넓어 그림 점수가 0.4쯤으로 낮게 나온다
    // 선로를 따라: 같은 선로에서 가까운 점 하나씩(20m 넘게 떨어진 것만 따로 센다). 나와 선로 사이를 건물이 막으면 뺀다(선로 띠의 가장자리 바로 앞까지 보이는지 본다)
    const seen = []; for (const q of this.railsNear(40)) { if (seen.some(s => Math.hypot(s.x - q.x, s.y - q.y) < 20) || seen.length >= 2) continue; seen.push(q);
      const key = Math.round(q.x / 12) + ',' + Math.round(q.y / 12), gy = G(q.x, q.y), k = Math.min(1, (q.half + 1.5) / Math.max(q.d, 0.1)), ex = q.x + (P.x - q.x) * k, ey = q.y + (P.y - q.y) * k, open = at => q.d < q.half + 1.5 || !this.blocked(at[0], at[1], ex, ey);
      // 고가 따라: 고가 바로 옆에서 기둥 줄을. 선로변: 긴 렌즈로 선로를, 둑이면 조금 올려다본다
      if (q.up >= 6.5 ? q.d < q.half + 12 : q.d < q.half + 26) for (const s of [0, Math.PI]) { const a = q.dir + s, at = this.spot(), L = this.clear(at[0], at[1], a, 72), hi = q.up >= 6.5; if (L < (hi ? 24 : 32) || !open(at)) continue;
        add({ kind: hi ? '고가 따라' : '선로변', side: 8, id: (hi ? 'ra' : 'rs') + key + s, at, h: hi ? R(1.0, 1.6) : R(1.3, 1.7), mm: pick(hi ? [28, 35, 50] : [50, 70, 85]), f: pick([4, 5.6]), u: R(-0.3, 0.3), v: hi ? R(-0.25, 0.05) : R(-0.3, 0), port: this.rnd() < (hi ? 0.4 : 0.5), los: false, focus: hi ? 18 : 30 }, [q.x + ux(a) * (hi ? 40 : 60), q.y + uy(a) * (hi ? 40 : 60), gy + (hi ? q.up * 0.55 : Math.max(0, q.up) + 1.2)], (hi ? 0.6 : 0.55) + L / 180); } }
    // 비탈: 길이 2m 넘게, 4% 넘는 기울기로 오르내리면 긴 렌즈로 눌러 찍는다(멀리 있는 것이 겹쳐 보인다). 시드 9 시작 자리에서 곧게 보이는 가장 큰 비탈이 48m에 2.3m(4.8%)였다
    for (let k = 0; k < 12; k++) { const a = look + (k * Math.PI) / 6 + R(-0.06, 0.06), at = this.spot(), L = this.clear(at[0], at[1], a, 96); if (L < 40) continue; const far = Math.min(L, 80), g0 = G(at[0], at[1]), g1 = G(at[0] + ux(a) * far, at[1] + uy(a) * far), rise = g1 - g0, grade = Math.abs(rise) / far; if (Math.abs(rise) < 2 || grade < 0.04) continue;
      add({ kind: '비탈', side: 8, id: 'sl' + Math.round(a * 2) + Math.round(P.x / 40) + Math.round(P.y / 40), at, h: R(1.3, 1.7), mm: pick([70, 85, 85, 105]), f: pick([5.6, 8]), u: R(-0.25, 0.25), v: rise > 0 ? R(-0.1, 0.2) : R(-0.3, 0), port: this.rnd() < 0.65, los: false, focus: far * 0.6 }, [at[0] + ux(a) * far, at[1] + uy(a) * far, g1 + 1.5], 0.6 + Math.min(0.4, grade * 4)); }
    // 세워 둔 차: 낮은 자리에서, 차가 화면 폭의 반쯤
    let n = 0; for (const d of this.dists()) for (const c of d.data?.parked || []) { const dd = Math.hypot(c.x - P.x, c.y - P.y); if (dd < 4.5 || dd > 13 || n >= 3) continue; n++; add({ kind: '세워 둔 차', id: 'pk' + Math.round(c.x) + ',' + Math.round(c.y), h: R(0.5, 1.1), fit: ['w', R(0.4, 0.6), 4.2], f: pick([2, 2.8]), u: pick([-0.25, 0.25]), v: -0.2, port: false, pole: 0.09 }, [c.x, c.y, (c.z ?? G(c.x, c.y)) + 0.8], 0.6); }
  }
  // ── 넓고 비어 있는 구도(2026-12-15, 예오스: 네가 찍어 보면서 좋은지 별로인지 확인해 보라). kind를 주면 그것만 ──
  // 일곱 종류를 네 자리에서 찍어 Claude가 골랐다. 쓴다: 빈 거리, 물에 비친 대칭, 멀리 겹친 건물(서 있는 높이에서만), 기울인 구도(가끔).
  // 뺐다: 작은 사람(투명 실루엣이라 작으면 안 보인다), 육교 높이(벽이 앞을 막는다), 옥상 높이(예오스: 나도 못 가니 빼).
  wide(kind) {
    const { D } = this, P = D.player, R = this.r.bind(this), pick = a => a[Math.floor(this.rnd() * a.length)], G = (x, y) => D.sim.ground(x, y), out = [], look = D.autowalk.look ?? P.yaw, on = k => !kind || k === kind;
    const along = (o, a, far, up) => { const at = o.at || (o.at = this.spot(o.reach ?? 4)); o.x = at[0]; o.y = at[1]; o.kind = o.k; o.id = o.k + Math.round(a * 2) + Math.round(P.x / 30) + Math.round(P.y / 30); o.los = false; this.frame(o, [at[0] - Math.sin(a) * far, at[1] + Math.cos(a) * far, G(at[0], at[1]) + up]); o.focus = o.fo; if (o.k !== '물에 비친 대칭' && !this.sides(o, 8)) return; o.open = this.clear(at[0], at[1], a, 120); if (o.k === '빈 거리' && o.open < 24) return; o.geo = 0.5 + o.open / 240; out.push(o); };
    const road = () => look + pick([0, Math.PI]) + R(-0.25, 0.25);
    if (on('빈 거리')) for (let i = 0; i < 12; i++) along({ k: '빈 거리', h: R(1.1, 1.6), mm: pick([14, 16, 18, 20, 24]), f: 5.6, u: R(-0.3, 0.3), v: pick([-0.55, -0.45, -0.35]), port: false, fo: 14 }, look + R(0, 6.28), 40, 1.5); // 하늘이 절반 넘게
    if (on('물에 비친 대칭')) for (let i = 0; i < 12; i++) along({ k: '물에 비친 대칭', h: R(0.15, 0.3), mm: pick([16, 18, 20, 24, 28]), f: 8, u: R(-0.3, 0.3), v: R(-0.05, 0.08), port: this.rnd() < 0.3, fo: 15 }, look + R(0, 6.28), 40, 0.4);
    if (on('기울인 구도')) for (let i = 0; i < 12; i++) along({ k: '기울인 구도', h: R(0.9, 1.6), mm: pick([16, 18, 20, 24]), f: 4, u: R(-0.3, 0.3), v: R(-0.3, 0.2), port: false, roll: pick([-1, 1]) * R(0.2, 0.4), fo: 12 }, road(), 40, 2);
    if (on('멀리 겹친 건물')) for (let i = 0; i < 12; i++) along({ k: '멀리 겹친 건물', h: R(1.3, 1.7), mm: pick([50, 70, 85]), f: 5.6, u: R(-0.3, 0.3), v: pick([-0.6, -0.45]), port: this.rnd() < 0.3, fo: 90 }, look + R(0, 6.28), 120, 6);
    return out;
  }
  /** 넓은 구도의 점수: 비어 있어도 깎지 않는다. 벽만 있거나 깜깜하거나 한 덩어리로 하얀 것만 거른다 */
  wideScore(o) { const { dark, hot, m, sd, grad, cells, mix } = o.im, c = (x, a, b) => clamp((x - a) / b, 0, 1); return o.geo ** 0.7 * Math.exp(-(((m - 0.27) / 0.2) ** 2)) * (0.3 + 0.7 * c(sd, 0.04, 0.14)) * (0.3 + 0.7 * c(grad, 0.012, 0.035)) * (1 - 0.9 * c(dark, 0.6, 0.35)) * (1 - 0.8 * c(hot, 0.1, 0.25)) * (0.6 + 0.4 * Math.min(1, cells / 5)) * (0.85 + 0.5 * mix); }
  // ── ④ 방금 찍은 것과 얼마나 다른가 ──
  fresh(o) {
    let k = 1; const L = this.log.slice(-5).reverse();
    L.forEach((p, i) => { const w = 1 - i * 0.18; if (p.kind === o.kind) k *= 1 - 0.5 * w; if (p.mm === o.mm) k *= 1 - 0.18 * w; if (p.port === o.port) k *= 1 - 0.08 * w; if (Math.abs(p.h - o.h) < 0.25) k *= 1 - 0.04 * w; if (Math.abs(wrap(p.yaw - o.yaw)) < 0.35) k *= 1 - 0.15 * w; });
    if (this.used.has(o.id)) k *= 0.25;
    // 넓은 사진은 세 장에 한 장쯤
    const near2 = this.log.slice(-2); if (o.wide) k *= near2.some(p => p.wide) ? 0.5 : near2.length === 2 ? 1.5 : 1; return k;
  }
  pose(cam, o, aspect) { const port = !!o.port; cam.position.set(o.x, o.z, -o.y); cam.rotation.set(o.pitch, o.yaw, (port ? Math.PI / 2 : 0) + (o.roll || 0)); if (port) { cam.rotation.order = 'YXZ'; } cam.fov = (2 * Math.atan(12 / o.mm) * 180) / Math.PI; cam.aspect = aspect; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); }
  // ── ③ 작은 그림으로 미리 본다: 노출을 재고 점수를 매긴다 ──
  async preview(o) {
    const { renderer: r, scene, floor, sky, camera } = this.D, c = this.cam, back = o.goal && this.carry(o); this.pose(c, o, 1.5); sky.position.copy(c.position);
    floor.update(c, sky); const t = r.getRenderTarget(); r.setRenderTarget(this.rt); r.clear(); r.render(scene, c); /* 이 프로젝트는 autoClear가 꺼져 있다: 안 지우면 앞 그림의 깊이에 가려 새 그림이 안 그려진다 */ const scen = !o.sub && o.los === false; if (scen) { const u = this.qz.material.uniforms; u.tD.value = this.rt.depthTexture; u.uN.value = c.near; u.uF.value = c.far; r.setRenderTarget(this.rz); this.qz.render(r); }
    back?.(); r.setRenderTarget(t); sky.position.copy(camera.position); const base = this.D.sim.ground(o.x, o.y), E = c.matrixWorld.elements, cam = [E[1], E[5], E[9], E[13]];
    await r.readRenderTargetPixelsAsync(this.rt, 0, 0, PW, PH, this.px); if (scen) { await r.readRenderTargetPixelsAsync(this.rz, 0, 0, PW, PH, this.pz); this.aimFocus(o, cam, base); }
    return this.judge(o, this.px);
  }
  /** 「풍경 초점」(2026-12-16, 예오스): 예전에는 길 28m, 빈 거리 14m처럼 정해 둔 거리에 맞춰서 그 자리에 아무것도 없으면 사진이 통째로 흐렸다.
   *  이제 밝고 윤곽이 또렷한 것(간판·가게·창)이 어느 거리에 가장 많이 모였는지 보고 거기에 맞춘다. 하늘과 바닥(물에 비친 빛)은 뺀다. 화면 가장자리는 덜 친다. 무게는 Claude가 정했다 */
  aimFocus(o, cam, base) {
    const near = { '길': 9, '길 겹치기': 16, '올려다보기': 9, '멀리 겹친 건물': 45, '물에 비친 대칭': 8, '기울인 구도': 7, '빈 거리': 7 }[o.kind] ?? 4; // 코앞의 간판에 붙어 길이 흐려지지 않게, 사진마다 이보다 가까운 것은 안 본다
    const px = this.px, pz = this.pz, NB = 26, W = new Float32Array(NB), hx = 18 / o.mm, hy = 12 / o.mm, lum = i => Math.min(2, 0.2126 * px[i * 4] + 0.7152 * px[i * 4 + 1] + 0.0722 * px[i * 4 + 2]) || 0, bin = d => Math.floor((Math.log(d / 2) / Math.log(100)) * NB), P = [];
    for (let y = 1; y < PH - 1; y++) for (let x = 1; x < PW - 1; x++) {
      const i = y * PW + x, d = pz[i * 4]; if (!(d > near && d < 195)) continue; const X = (2 * (x + 0.5)) / PW - 1, Y = (2 * (y + 0.5)) / PH - 1, h = cam[3] + d * (cam[0] * X * hx + cam[1] * Y * hy - cam[2]) - base; if (h < 0.5) continue; // 카메라 앞 d(m)인 점의 높이
      const l = lum(i), g = Math.abs(l - lum(i - 1)) + Math.abs(l - lum(i + 1)) + Math.abs(l - lum(i - PW)) + Math.abs(l - lum(i + PW)), w = (Math.min(1, g) + 0.15 * Math.min(1, l)) * (1 - 0.6 * Math.max(Math.abs(X), Math.abs(Y)) ** 2); if (w < 0.004) continue; const b = bin(d); if (b < 0 || b >= NB) continue; W[b] += w; P.push([b, d, w, X, Y]);
    }
    let best = -1, bw = 0; for (let b = 0; b < NB; b++) { const w = W[b] + 0.6 * ((W[b - 1] || 0) + (W[b + 1] || 0)); if (w > bw) { bw = w; best = b; } } if (best < 0 || bw < 1.5) return; // 맞출 것이 없으면 정해 둔 거리 그대로
    const N = P.filter(p => Math.abs(p[0] - best) <= 1).sort((a, b) => a[1] - b[1]); let s = 0, t = 0; for (const p of N) t += p[2]; let d = N[0][1]; for (const p of N) { s += p[2]; if (s >= t / 2) { d = p[1]; break; } }
    o.focus = d; let top = null, tv = 0; for (const p of N) if (Math.abs(p[1] - d) < d * 0.08 + 0.3 && p[2] > tv) { tv = p[2]; top = p; } if (top) o.af = o.port ? [-top[4], top[3]] : [top[3], top[4]]; // 뷰파인더의 초점 괄호 자리
  }
  judge(o, px) {
    const n = PW * PH, L = new Float32Array(n); let sl = 0, warm = 0, cool = 0;
    for (let i = 0; i < n; i++) { const R = Math.min(px[i * 4], 24) || 0, G = Math.min(px[i * 4 + 1], 24) || 0, B = Math.min(px[i * 4 + 2], 24) || 0, l = (L[i] = Math.max(1e-5, 0.2126 * R + 0.7152 * G + 0.0722 * B)); sl += Math.log(l + 1e-4); const m = Math.min(1, l * 6); if (R > B * 1.35) warm += m; else if (B > R * 1.15) cool += m; }
    const s = Float32Array.from(L).sort(), q = k => s[Math.floor(k * (n - 1))], avg = Math.exp(sl / n);
    // 노출: 어두우면 열고 밝으면 조인다. 밝은 곳(위 4%)이 타지 않는 데까지만, 밤은 밤으로 남게 1.6스톱까지만
    o.ex = meterGain({ avg, q90: q(0.9) }, 0.6, 5); // 걷는 화면의 「노출 자동」과 같은 식(fx/autoexp.js). 사진은 밝으면 조이기도 한다
    let dark = 0, hot = 0, m = 0, m2 = 0, grad = 0; const V = new Float32Array(n); for (let i = 0; i < n; i++) { const v = (V[i] = aces(L[i] * o.ex * 0.75) ** (1 / 2.2)); if (v < 0.13) dark++; if (v > 0.95) hot++; m += v; m2 += v * v; }
    m /= n; const sd = Math.sqrt(Math.max(0, m2 / n - m * m)); for (let y = 1; y < PH; y++) for (let x = 1; x < PW; x++) { const i = y * PW + x; grad += Math.min(0.5, Math.abs(V[i] - V[i - 1]) + Math.abs(V[i] - V[i - PW])); } grad /= n;
    dark /= n; hot /= n; // 빛이 있는 칸이 화면에 얼마나 퍼져 있나(9칸 중): 한쪽 구석에만 있으면 깎는다
    let cells = 0; for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) { let k = 0; for (let y = 0; y < 26; y += 2) for (let x = 0; x < 40; x += 2) if (V[(b * 26 + y) * PW + a * 40 + x] > 0.3) k++; if (k > 18) cells++; }
    const bell = (x, a, w) => Math.exp(-(((x - a) / w) ** 2)), mix = Math.min(warm, cool) / Math.max(1, warm + cool);
    o.im = { dark, hot, m, sd, grad, cells, mix }; o.img = bell(m, 0.31, 0.2) * (0.35 + 0.65 * clamp(sd / 0.2, 0, 1)) * (0.3 + 0.7 * clamp(grad / 0.055, 0, 1)) * (1 - clamp((dark - 0.45) / 0.4, 0, 0.9)) * (1 - clamp((hot - 0.08) / 0.25, 0, 0.8)) * (0.55 + 0.45 * Math.min(1, cells / 5)) * (0.85 + 0.5 * mix);
    return o;
  }
  /** 「필터」(2026-12-16, 예오스: 크로스·미스트는 사진가에게 맡긴다) 밤에 어울리는 장면에서 가끔만. 카메라 판에 켜 둔 필터가 있으면 그것을 그대로 쓴다 */
  filter(o) {
    const { D } = this, v = D.lens.v; o.fil = null; if ((v.mist && v.amt) || (v.star && v.samt) || D.day.s.lampOn < 0.5) return; const rare = this.log.slice(-3).some(p => p.fil) ? 0.25 : 1;
    if (/길|거리|구도|바닥|올려다/.test(o.kind)) { this.pose(this.cam, o, 1.5); const ls = lights(D, this.cam, o, (a, b, x, y) => this.blocked(a, b, x, y)).filter(l => l.r > 0 && l.s > 0.15 && !this.blocked(o.x, o.y, l.x, l.y)); if (ls.length >= 2 && ls.every(l => l.r < 0.018) && this.rnd() < 0.5 * rare) { o.fil = { star: this.rnd() < 0.6 ? 4 : 6, starAmt: this.r(0.25, 0.4) }; return; } } // 가로등이 둘 넘게 보이는 거리: 크로스. 등이 가까우면 별이 화면을 덮으므로 안 쓴다
    if (/가게|창 안|사람|자판기|등|겹치기/.test(o.kind) && this.rnd() < 0.35 * rare) o.fil = { mist: 1, amount: this.r(0.3, 0.5) }; // 불빛 가까이: 블랙 미스트
  }
  /** 「차 안 시점」(2026-12-17) 앉은 자리에서 찍는 구도: 앞유리, 옆 창(가까운 쪽을 더), 뒷유리(뒷자리만). 차가 달리므로 방향은 차에 대한 각(rel)으로 갖고 있다가 찍는 동안 stage.js가 자리와 방향을 차에 맞춘다.
   *  방향·렌즈·무게는 Claude가 정했다 */
  cabIdeas() {
    const { D } = this, C = D.cab, c = D.camera.position, R = this.r.bind(this), pick = a => a[Math.floor(this.rnd() * a.length)], rear = C.seat > 1, near = C.seat === 1 || C.seat === 2 ? 1 : -1, out = [];
    const v = C.car.v, add = (k, rel, pitch, mm, geo, port = false) => { const go = v > 1 ? Math.min(56, v * R(2.9, 6)) : 0, o = { go, cab: true, kind: '차 안 ' + k, id: 'cab' + k + Math.round(c.x / 60) + Math.round(c.z / 60), rel, pitch, mm, f: pick([2.8, 4, 5.6]), u: 0, v: 0, port, los: false, focus: 14, h: 1.2, geo }; if (!this.ahead(o)) return; let d = 2; while (d < 14 && !this.blocked(o.x, o.y, o.x - Math.sin(o.yaw) * d, o.y + Math.cos(o.yaw) * d)) d += 2; o.geo *= 0.4 + 0.6 * ((d - 2) / 12); out.push(o); }; // 코앞이 벽이면 깎는다(예오스: 자꾸 벽을 찍는다)
    for (let i = 0; i < 4; i++) add('앞', R(-0.22, 0.22), R(-0.06, 0.05), pick(rear ? [24, 28, 35] : [28, 35, 50]), 0.8, this.rnd() < 0.25);
    for (let i = 0; i < 5; i++) add('옆', near * R(0.9, 1.75), R(-0.04, 0.12), pick([28, 35, 50, 70]), 1, this.rnd() < 0.4);
    for (let i = 0; i < 2; i++) add('건너편', -near * R(0.8, 1.5), R(-0.03, 0.06), pick([35, 50]), 0.7);
    if (rear) for (let i = 0; i < 2; i++) add('뒤', Math.PI + R(-0.2, 0.2), R(-0.04, 0.04), pick([35, 50]), 0.7);
    return out;
  }
  /** 차 안 구도를 지금 차의 자리와 방향에 맞춘다(카메라가 앉은 자리에 있을 때 부른다) */
  seat(o) { const p = this.D.camera.position; o.x = p.x; o.y = -p.z; o.z = p.y; o.yaw = this.D.cab.h - Math.PI / 2 + o.rel; }
  /** 「차 안 시점」 고침(2026-12-18, 예오스: 찍으려는 것은 이미 지나가고 벽을 찍는다): 고르고 카메라를 들어 찰칵하기까지 2초 넘게 걸리는데, 예전에는 고르던 순간의 자리에서 본 그림으로 골랐다.
   *  이제 차가 갈 길 위 go(m) 앞의 자리에서 미리 보고 고른 뒤, 차가 그 자리에 닿을 때 찍는다. 그 자리를 못 정하면 false */
  ahead(o) {
    const { cab: C, traffic: T } = this.D, c = C.car, e = C.eye; let x, y, h = C.h; if (!c) return false;
    if (!(o.go > 0)) { x = c.x; y = c.y; } else { const s = T.path(c).find(s => o.go >= s[5] && o.go < s[5] + s[4]); if (!s) return false; const a = o.go - s[5]; x = s[0] + s[2] * a - s[3] * c.lat; y = s[1] + s[3] * a + s[2] * c.lat; h = Math.atan2(s[3], s[2]); }
    const cs = Math.cos(h), sn = Math.sin(h); o.goal = [x, y]; o.gh = h; o.last = o.go; o.over = 0; o.x = x + e.x * cs + e.z * sn; o.y = y + e.x * sn - e.z * cs; o.gz = T.G(x, y); o.z = o.gz + e.y; o.yaw = h - Math.PI / 2 + o.rel; return true;
  }
  /** 고른 자리까지 남은 시간(eta, 초). 지나친 지 오래거나 다른 길로 갔으면 lost */
  reach(o, dt) {
    const { cab: C, traffic: T } = this.D, c = C.car; if (!c) return { lost: true, eta: 9 }; const v = Math.max(c.v, 0.5), s = T.hit(T.path(c), o.goal[0], o.goal[1], 2, c.lat);
    if (s !== Infinity) { o.last = s; o.over = 0; return { eta: Math.max(0, s) / v }; } o.over += c.v * dt; return { eta: 0, lost: o.last > 4 || o.over > 1.5 + c.v * 0.25 };
  }
  /** 미리 보는 동안만 차 실내를 그 자리로 옮긴다. 되돌리는 함수를 준다 */
  carry(o) { const g = this.D.cab.group, was = g.matrix.clone(); g.matrix.makeRotationY(o.gh).setPosition(o.goal[0], o.gz, -o.goal[1]); g.matrixWorldNeedsUpdate = true; return () => { g.matrix.copy(was); g.matrixWorldNeedsUpdate = true; g.updateMatrixWorld(true); }; }
  /** 한 번 둘러보고 제일 나은 구도를 고른다. min보다 나은 것이 없으면 null */
  async seek(min = 0.3) {
    const C = this.D.cab, inCab = C?.on, a = inCab ? this.cabIdeas() : this.ideas(); this.cam.layers.mask = this.D.camera.layers.mask; for (const o of a) { o.fr = this.fresh(o); o.pre = o.geo * o.fr * this.r(0.75, 1.15); } a.sort((p, q) => q.pre - p.pre);
    const n = {}, short = []; for (const o of a) { if ((n[o.kind] = (n[o.kind] || 0) + 1) > 2) continue; short.push(o); if (short.length >= TRY) break; } { const w = a.filter(o => o.wide && !short.includes(o)).slice(0, 2); if (!short.some(o => o.wide)) short.splice(-w.length || short.length, w.length, ...w); }
    for (const o of short) { if (inCab) { if (!C.on) return null; } await this.preview(o); o.score = o.wide ? this.wideScore(o) * o.fr * 0.8 : o.geo ** 0.5 * o.fr * o.img; }
    short.sort((p, q) => q.score - p.score); this.seen = short; const b = short[0]; if (!b || b.score < min) return null; this.filter(b); return b;
  }
  // ── 찍기: 카메라를 잠깐 옮겨 한 장 그리고 복사한 뒤, 걷는 화면으로 되돌려 다시 그린다(같은 프레임 안이라 화면은 안 바뀐다) ──
  shoot(o, edge = 1600) {
    const D = this.D, { camera: c, composer, renderer: r, sky, floor, rain, traffic, player: P, dropPass } = D, lp = composer.passes.find(p => p.foc), um = composer.passes.find(p => p.constructor.name === 'UmbrellaPass'), dom = r.domElement, A = dom.width / dom.height;
    const keep = { pos: c.position.clone(), rot: c.rotation.clone(), fov: c.fov, asp: c.aspect, l: lp && { f: lp.f, focus: lp.focus, en: lp.enabled, fil: { mist: lp.mist, amount: lp.amount, star: lp.star, starAmt: lp.starAmt }, first: lp.first, foc: lp.foc.slice(), af: lp.af }, um: um?.enabled, ex: um?.extra, dr: dropPass.enabled, te: r.toneMappingExposure, P: [P.x, P.y] }, bl = D.bloom, bt = bl && [bl.threshold, bl.strength];
    const wf = D.flare, wfOn = wf?.enabled; const ld = D.lensDrops, ldOn = ld?.enabled; if (ld) ld.enabled = false; /* 사진에는 렌즈 빗방울이 안 나온다(2026-12-16 예오스) */ if (wf) wf.enabled = false; // 걷는 화면의 플레어는 사진에 겹치지 않게 끈다
    const draw = () => { sky.position.copy(c.position); rain.update(traffic.t, c.position, floor.material.uniforms.uCarN.value); floor.update(c, sky); composer.render(); };
    P.x = o.x; P.y = o.y; D.syncWalkers(); this.pose(c, o, A); if (A < 1.5) { c.fov = (2 * Math.atan(18 / o.mm / A) * 180) / Math.PI; c.updateProjectionMatrix(); }
    if (lp) { lp.f = o.f; lp.focus = o.focus; lp.enabled = true; lp.first = true; Object.assign(lp, o.fil); } if (um) { um.enabled = false; um.extra = null; } dropPass.enabled = D.weather.w > 0.001; const ex = D.lens.exOf(o); r.toneMappingExposure = keep.te * ex; if (bl) bl.threshold = bt[0] / Math.max(1, ex) ** 0.5;
    this.fx.enabled = !this.plain; const aim = () => this.fx.aim(D, c, o, (a, b, x, y) => this.blocked(a, b, x, y)), W = dom.width, H = dom.height, ch = A < 1.5 ? Math.round(W / 1.5) : H, cw = Math.round(ch * 1.5);
    const S = (o.shut = plan(D, o)), n = this.n || Math.max(10, Math.min(samples(S.t), Math.round(1800 / (this.msEach || 50)))), t0 = performance.now(); // 느린 컴퓨터에서는 앞 사진에서 잰 시간으로 횟수를 줄여 1.8초 안에 끝낸다
    expose(D, this.xp, this.sm, { ...S, n, draw, aim, cell: (cw / edge) * 1.35 }); this.fx.enabled = false;
    { const gl = r.getContext(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); S.ms = performance.now() - t0; S.n = n; this.msEach = S.ms / n; }
    const k = Math.min(1, edge / cw), w = Math.round(cw * k), h = Math.round(ch * k), out = document.createElement('canvas'); out.width = o.port ? h : w; out.height = o.port ? w : h;
    const g = out.getContext('2d', { alpha: false }); g.imageSmoothingQuality = 'high'; if (o.port) { g.translate(0, w); g.rotate(-Math.PI / 2); } g.drawImage(dom, (W - cw) / 2, (H - ch) / 2, cw, ch, 0, 0, w, h);
    c.position.copy(keep.pos); c.rotation.copy(keep.rot); c.fov = keep.fov; c.aspect = keep.asp; c.updateProjectionMatrix(); c.updateMatrixWorld(); [P.x, P.y] = keep.P; if (lp) Object.assign(lp, keep.l.fil, { f: keep.l.f, focus: keep.l.focus, enabled: keep.l.en, first: true }); if (um) { um.enabled = keep.um; um.extra = keep.ex; } dropPass.enabled = keep.dr; r.toneMappingExposure = keep.te; if (bl) bl.threshold = bt[0]; if (wf) wf.enabled = wfOn; if (ld) ld.enabled = ldOn; D.syncWalkers(); if (!this.noRestore) draw();
    this.log.push(o); this.used.set(o.id, 1); return out;
  }
}
