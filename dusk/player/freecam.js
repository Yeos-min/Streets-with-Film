// 「자유 시점」(2026-12-14, 예오스: 개발·확인용. 주소에 ?dev=1이 있을 때만 쓴다. 일반 사용자 화면에는 안 보인다).
// - 켜고 끄기: ` 키(Backquote, 1 왼쪽). 켜면 중력·충돌 없이 보는 방향으로 난다. WASD(화살표 위아래) 앞뒤·옆, Space 위, C 아래. 휠로 속도(한 칸에 1.5배).
// - 구획은 지금처럼 카메라 둘레로 만든다(player.x·y가 카메라를 따라간다). 높이는 이 파일의 z(눈높이, 땅 높이 0 기준 절대 높이).
// - 끄면 카메라 바로 아래 길·보도에 내려선다. 물·블록(건물·필지) 위면 가장 가까운 길로(land).
// - 화면 구석에 좌표·높이·보는 방향·속도, L 키로 「dusk.html?pos=x,y&yaw=a」를 클립보드에 복사한다.
// - 자동 산책·소리·시간·날씨는 그대로 돈다. 자동 산책은 나는 동안 길을 고르지 않고(몸이 카메라에 있다) 내려선 자리에서 이어 간다.
// 수치(기본 속도, 최대 속도, 최대 높이, 키)는 Claude가 정했다. 최대 속도는 구획 만들기가 따라오는 빠르기로 묶었다(prototype/tools/flytest.mjs).
export const FLY = {
  v0: 16, // 처음 속도(m/s). 자전거 그냥 밟기(4.2m/s)의 4배쯤
  vMin: 1, vMax: 40, // 40m/s(144km/h): 이보다 빠르면 다 만드는 구획(180m 안)이 밀리기 시작하고 남은 일이 쌓인다(flytest, 이 작업 공간의 기계)
  step: 1.5, // 휠 한 칸에 곱하는 배수
  zMax: 600, // 가장 높이(m)
  floor: 0.3, // 땅(차도 면) 위로 이만큼 아래로는 안 내려간다(m)
  key: 'Backquote', up: 'Space', down: 'KeyC', copy: 'KeyL',
};

export class FreeCam {
  /** opt = { player, keys(Set), height(x, y): 땅 높이, land(x, y): 내려설 자리 [x, y], onEnter(), onLand(x, y) } */
  constructor(opt) {
    Object.assign(this, opt); this.on = false; this.z = 0; this.v = FLY.v0; this.msg = ''; this.msgT = 0;
    const hud = (this.hud = document.createElement('div'));
    hud.style.cssText = 'position:fixed;left:10px;bottom:10px;z-index:20;padding:5px 8px;border-radius:6px;background:rgba(0,0,0,.55);color:#e8f0ff;font:12px/1.45 ui-monospace,Menlo,Consolas,monospace;white-space:pre;pointer-events:none';
    hud.hidden = true; document.body.append(hud);
    addEventListener('keydown', e => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === FLY.key && !e.repeat) { e.preventDefault(); this.set(!this.on); }
      else if (e.code === FLY.copy && !e.repeat && this.on) this.copy();
      else if (this.on && e.code === FLY.up) e.preventDefault(); // 쪽 내림·눌린 단추 막기
    });
    // 휠: 나는 동안은 속도(렌즈 화각 바꾸기보다 먼저 받아서 넘기지 않는다)
    addEventListener('wheel', e => { if (!this.on) return; e.preventDefault(); e.stopPropagation(); this.v = Math.max(FLY.vMin, Math.min(FLY.vMax, this.v * (e.deltaY < 0 ? FLY.step : 1 / FLY.step))); }, { capture: true, passive: false });
  }
  /** eyeZ: 켤 때 지금 눈 높이(카메라) */
  set(v, eyeZ) {
    if (v) this.want = false; if (v === this.on) return;
    if (v) { this.z = eyeZ ?? this.eyeZ?.() ?? 1.6; this.on = true; this.hud.hidden = false; this.onEnter?.(); return; }
    const p = this.player, q = this.land(p.x, p.y); if (!q) { this.want = true; return; } this.want = false; const [x, y] = q; /* want: 내려설 구획이 아직 없다. 생기면 내려선다(frame) */ this.on = false; this.hud.hidden = true; p.x = x; p.y = y; p.up = false; this.onLand?.(x, y);
  }
  /** 한 프레임: 보는 방향(yaw·pitch)으로 난다. 충돌·중력 없음 */
  frame(dt) {
    if (this.want) { this.set(false); if (!this.on) return; } const p = this.player, k = this.keys;
    const f = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0), s = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0), u = (k.has(FLY.up) ? 1 : 0) - (k.has(FLY.down) ? 1 : 0);
    const cy = Math.cos(p.pitch), fx = -Math.sin(p.yaw) * cy, fy = Math.cos(p.yaw) * cy, fz = Math.sin(p.pitch), rx = Math.cos(p.yaw), ry = Math.sin(p.yaw); // 앞(보는 방향, 거리 좌표 x·y와 위 z), 오른쪽(수평)
    let mx = f * fx + s * rx, my = f * fy + s * ry, mz = f * fz + u; const l = Math.hypot(mx, my, mz);
    if (l > 1e-6) { const d = (this.v * dt) / Math.max(1, l); p.x += mx * d; p.y += my * d; this.z += mz * d; }
    this.z = Math.max(this.height(p.x, p.y) + FLY.floor, Math.min(FLY.zMax, this.z));
    if (this.msgT > 0) this.msgT -= dt;
  }
  /** 카메라를 놓는다(흔들림 없음). fov는 걷기와 같은 값(렌즈·화면 비율) */
  apply(camera, fov) {
    const p = this.player; camera.position.set(p.x, this.z, -p.y); camera.rotation.set(p.pitch, p.yaw, 0);
    if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
    camera.updateMatrixWorld();
  }
  /** 북쪽 0, 시계 방향(도). 주소의 yaw와 같다 */
  yawDeg() { const a = (-this.player.yaw * 180) / Math.PI; return a - Math.round(a / 360) * 360; }
  url() { const p = this.player, u = new URL(location.href); return `${u.origin}${u.pathname}?pos=${p.x.toFixed(1)},${p.y.toFixed(1)}&yaw=${Math.round(this.yawDeg())}&seed=${window.__dusk?.SEED ?? 11}`; }
  copy() {
    const t = this.url(), done = () => { this.msg = t; this.msgT = 2; };
    const old = () => { const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.append(a); a.select(); try { document.execCommand('copy'); done(); } catch (e) { /* 못 했다 */ } a.remove(); };
    try { navigator.clipboard.writeText(t).then(done, old); } catch (e) { old(); }
  }
  /** 구석 글. 높이: 절대 높이(땅 위 높이) */
  draw() {
    if (!this.on) return; const p = this.player, g = this.height(p.x, p.y);
    const a = `x ${p.x.toFixed(1)}  y ${p.y.toFixed(1)}\n높이 ${this.z.toFixed(1)}m (땅 위 ${(this.z - g).toFixed(1)}m)\n방향 ${Math.round(this.yawDeg())}°  숙임 ${Math.round((-p.pitch * 180) / Math.PI)}°\n속도 ${this.v.toFixed(this.v < 10 ? 1 : 0)}m/s`;
    const t = this.msgT > 0 ? a + '\n복사: ' + this.msg : a; if (t !== this.last) { this.hud.textContent = t; this.last = t; }
  }
}

/** 내려설 자리: (x, y)가 길·보도 위면 그대로, 블록(물·필지·빈 땅) 안이면 가장 가까운 길(보도가 있으면 보도 가운데, 없으면 차도 가에서 0.5m 안)의 점. net: 그 자리 구획의 길 그물 */
export function landSpot(net, x, y) {
  if (!net || !inBlock(net, x, y)) return [x, y];
  let best = null, bd = Infinity;
  for (const s of net.segs) {
    if (s.cls === 'X') continue;
    const px = x - s.o[0], py = y - s.o[1], t = Math.max(s.s0, Math.min(s.s1, px * s.d[0] + py * s.d[1])), a = px * s.n[0] + py * s.n[1], sg = a < 0 ? -1 : 1;
    const lat = s.w > 0 ? s.c + s.w / 2 : Math.max(0, s.c - 0.5), o = sg * Math.min(Math.abs(a), lat);
    const q = [s.o[0] + s.d[0] * t + s.n[0] * o, s.o[1] + s.d[1] * t + s.n[1] * o], d = Math.hypot(q[0] - x, q[1] - y);
    if (d < bd && !inBlock(net, q[0], q[1])) { bd = d; best = q; }
  }
  return best || [x, y];
}
const BB = new WeakMap(); // 블록마다 둘레 네모(블록 자료에는 아무것도 더하지 않는다)
function inBlock(net, x, y) {
  for (const b of net.blocks) {
    const r = b.ring; let bb = BB.get(b); if (!bb) BB.set(b, (bb = r.reduce((m, p) => [Math.min(m[0], p[0]), Math.max(m[1], p[0]), Math.min(m[2], p[1]), Math.max(m[3], p[1])], [1e9, -1e9, 1e9, -1e9])));
    if (x < bb[0] || x > bb[1] || y < bb[2] || y > bb[3]) continue;
    let ins = false; for (let i = 0, k = r.length - 1; i < r.length; k = i++) { const a = r[i], c = r[k]; if ((a[1] > y) !== (c[1] > y) && x < a[0] + ((y - a[1]) * (c[0] - a[0])) / (c[1] - a[1])) ins = !ins; }
    if (ins) return true;
  }
  return false;
}
