// 「자전거 앞부분」(2026-12-12, 예오스: 자전거를 탈 때 앞부분이 보여야 몰입이 잘 된다. 내려다볼 때만 보여도 된다)
// 모델: "Classic Bicycle | LowPoly | Game ready", by__Rx, Sketchfab, CC BY 4.0(models/bike_front_출처.txt). 예오스가 고른 것.
//   models/bike_front.glb(이름은 앞부분이지만 자전거 전체)는 원본을 몸체(frame)·조향축을 따라 도는 것(steer: 포크·핸들·바구니)·앞바퀴(wheel)·뒷바퀴(wheel_rear)로 나누고,
//   크기를 26인치 바퀴(반지름 0.33m)에 맞춰 이 파일의 좌표로 옮긴 것이다(claude.ai의 Claude, 2026-12-12). 텍스처는 원본 그대로 1024, JPEG로 다시 담았다.
//   처음에는 앞부분만 남겼다가 다 내려다보면 몰입이 깨져서(예오스) 통째로 넣었다. 크랭크·페달은 돌지 않는다.
// - 몸(땅) 기준으로 놓는다: 내가 가는 방향을 보고 서 있고, 고개를 돌려도 따라 돌지 않는다. 꺾을 때 기울고(gait.js의 lean), 핸들이 꺾이고, 바퀴가 돈다.
//   머리는 페달 박자로 흔들리지만 자전거는 흔들리지 않는다(땅에 붙어 있다).
// - 좌표(m): x 오른쪽, y 위(땅 0), 앞이 -z. 눈은 (0, 눈높이, 0). 앞바퀴 축 (0, 0.33, -0.65), 뒷바퀴 축 (0, 0.33, 0.44). 조향축은 steer 노드 자리를 지나고 방향은 steer.userData.axis(땅에서 약 68°).
// - 화각이 사람 눈보다 좁아서 핸들은 내려다볼 때 보인다. 보이게 하는 방법(눈높이·고개 숙임·자전거를 앞당겨 올림)은 VIEW에서 고른다.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { shadowPatch, shadowKey } from '../fx/shadow.js';

const D2R = Math.PI / 180, WR = 0.33;
// 보이게 하는 방법(?bikeview=눈높이,고개 숙임(도),올림(m),앞당김(m)). 기본값은 Claude가 정했다
const VIEW_DEF = { eye: 1.42, pitch: 8, lift: 0, pull: 0 };
// 「자전거 하차」(2026-12-14, 예오스: 계단길에서는 내려서 끈다. 핸들을 잡고 미는 모습이 보이게, 지금 자전거 모델 재사용. 내리고 타는 동작은 짧고 자연스럽게)
//   끄는 동안 자전거는 내 오른쪽 앞에 선다(side m 오른쪽, fwd m 앞, 내 쪽으로 lean도 기운다). 카메라는 선 눈높이에서 pitch도 숙인다(핸들과 앞바퀴가 화면 아래에 걸린다).
//   자전거는 앞뒤 바퀴 밑의 땅을 따라 놓이고 기운다(계단에서는 계단 경사대로). 타는 것 ↔ 끄는 것은 t초에 걸쳐 섞는다(눈높이가 오르내리고 자전거가 옆으로 빠진다).
//   손·팔은 그리지 않는다(탈 때와 같다). 수치는 Claude가 정했다(?bikepush=side,fwd,lean,pitch로 바꿔 본다)
const PUSH_DEF = { side: 0.36, fwd: 0.42, lean: 5, pitch: 7, t: 0.35 };

/** 모델의 텍스처를 쓰는 람베르트 재질에 하늘이 조금 비치게(차의 몸통과 같은 방식: 정면은 옅고 비스듬할수록 진하다). 장면에 환경 지도가 없어서 금속 PBR 재질은 검게 나온다 */
function skyLambert(src, sky, f0, k) {
  const m = new THREE.MeshLambertMaterial({ map: src.map || null, normalMap: src.normalMap || null, side: THREE.DoubleSide });
  if (src.normalMap) m.normalScale.copy(src.normalScale);
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, sky);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBW; varying vec3 vBN;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vBW = (modelMatrix * vec4(transformed, 1.0)).xyz; vBN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vBW; varying vec3 vBN; uniform vec3 uSkyZ, uSkyM, uSkyH;
vec3 bikeSky(vec3 r){ float t = max(r.y, 0.0); vec3 c = mix(uSkyH, uSkyM, smoothstep(0.0, 0.3, t)); c = mix(c, uSkyZ, smoothstep(0.25, 0.95, t)); return r.y > 0.0 ? c : mix(uSkyH * 0.3, vec3(0.02, 0.022, 0.03), smoothstep(0.0, 0.2, -r.y)); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{ vec3 V = normalize(vBW - cameraPosition), N = normalize(vBN); if (dot(N, V) > 0.0) N = -N; float cv = clamp(dot(-V, N), 0.0, 1.0);
  totalEmissiveRadiance += bikeSky(reflect(V, N)) * (${f0.toFixed(3)} + ${(1 - f0).toFixed(3)} * pow(1.0 - cv, 5.0)) * ${k.toFixed(3)}; }`);
    shadowPatch(sh);
  };
  m.customProgramCacheKey = () => 'bikeLambert' + f0 + k + shadowKey();
  return m;
}

export class BikeFront {
  /** scene에 넣는다. sky: 하늘색 uniform(차와 같은 것). 모델은 따로 받아서 다 받으면 붙인다(그 전에는 안 보인다) */
  constructor({ scene, sky, q }) {
    const raw = (q?.get('bikeview') || '').split(','), keys = Object.keys(VIEW_DEF);
    this.view = { ...VIEW_DEF }; keys.forEach((k, i) => { const v = Number(raw[i]); if (raw[i] !== undefined && raw[i] !== '' && Number.isFinite(v)) this.view[k] = v; });
    { const rp = (q?.get('bikepush') || '').split(','), kp = ['side', 'fwd', 'lean', 'pitch']; this.pushV = { ...PUSH_DEF }; kp.forEach((k, i) => { const v = Number(rp[i]); if (rp[i] !== undefined && rp[i] !== '' && Number.isFinite(v)) this.pushV[k] = v; }); }
    const root = this.root = new THREE.Group(); root.rotation.order = 'YXZ'; root.visible = false;
    const rig = this.rig = new THREE.Group(); root.add(rig); // 보이게 하는 방법(올림·앞당김)을 여기에
    scene.add(root);
    this.steer = null; this.wheel = null; this.wheelR = null; this.axis = new THREE.Vector3(0, Math.sin(68 * D2R), Math.cos(68 * D2R));
    this.ride = 0; this.pushK = 0; this.gy = null; this.gp = 0; this.yaw = 0; this.yawRate = 0; this.steerA = 0; this.spin = 0;
    this.ready = new GLTFLoader().loadAsync(new URL('../models/bike_front.glb', import.meta.url).href).then(g => {
      const m = g.scene.getObjectByName('bike_front') || g.scene, mats = new Map();
      m.traverse(n => {
        if (!n.isMesh) return;
        if (!mats.has(n.material)) mats.set(n.material, skyLambert(n.material, sky, 0.04, 0.25));
        n.material = mats.get(n.material); n.frustumCulled = false; n.castShadow = n.receiveShadow = false;
      });
      this.steer = m.getObjectByName('steer'); this.wheel = m.getObjectByName('wheel'); this.wheelR = m.getObjectByName('wheel_rear');
      if (this.steer?.userData.axis) this.axis.fromArray(this.steer.userData.axis).normalize();
      this.steer0 = this.steer?.quaternion.clone();
      rig.add(m);
    }).catch(e => console.warn('[자전거] 모델을 못 읽었다', e));
  }
  /** 매 프레임(gait.apply 다음, lift 전). 카메라를 자전거 눈높이·고개 숙임으로 맞추고 자전거를 놓는다. groundY는 지금 발밑 높이(lift가 더하기 전) */
  update(dt, { gait, player, camera, groundY, ground }) {
    const on = gait.bike, push = !!gait.push, V = this.view, PV = this.pushV;
    this.ride += ((on ? 1 : 0) - this.ride) * Math.min(1, dt / 0.25);
    this.pushK += ((push ? 1 : 0) - this.pushK) * Math.min(1, dt / (PV.t / 3)); if (!on && !push) this.pushK = 0; // 끌다가 자전거를 놓으면 바로 사라진다
    if (!on && !push && this.ride < 0.01) { this.ride = this.pushK = 0; this.gy = null; this.root.visible = false; return; }
    const r = this.ride, p = this.pushK, o = gait.view || { mdx: 0, mdy: 1 }, v = gait.v || 0;
    // 카메라: 앉은 눈높이로 내리고 조금 숙인다(타고 내릴 때 0.25초에 걸쳐). 끄는 동안은 선 눈높이에서 조금 숙인다
    camera.position.y -= (player.h - V.eye) * r; camera.rotation.x -= (V.pitch * r + PV.pitch * p) * D2R; camera.updateMatrixWorld();
    // 자전거: 가는 방향(멈춰 있으면 마지막 방향)
    const m = Math.hypot(o.mdx, o.mdy); if (m > 0.5 && (v > 0.05 || !this.root.visible)) { const ny = Math.atan2(-o.mdx, o.mdy), d = Math.atan2(Math.sin(ny - this.yaw), Math.cos(ny - this.yaw)); if (!this.root.visible) this.yaw = ny; else { this.yawRate += ((d / Math.max(dt, 1e-3)) - this.yawRate) * Math.min(1, dt / 0.15); this.yaw += d; } }
    const target = v > 0.3 ? Math.atan((1.05 * this.yawRate) / Math.max(v, 1.2)) : this.steerA; // 꺾는 만큼 핸들을 돌린다(바퀴 사이 1.05m)
    this.steerA += (Math.max(-0.6, Math.min(0.6, target)) - this.steerA) * Math.min(1, dt / 0.12);
    if (this.steer) this.steer.quaternion.setFromAxisAngle(this.axis, this.steerA).multiply(this.steer0);
    this.spin -= (v * dt) / WR; if (this.wheel) this.wheel.rotation.x = this.spin; if (this.wheelR) this.wheelR.rotation.x = this.spin;
    const root = this.root; root.visible = true;
    // 놓는 자리: 탈 때는 내 밑, 끌 때는 오른쪽 앞. 가는 방향 f = (-sin yaw, cos yaw)(거리 좌표), 오른쪽 = (cos yaw, sin yaw)
    const fx = -Math.sin(this.yaw), fy = Math.cos(this.yaw), bx = player.x + (Math.cos(this.yaw) * PV.side + fx * PV.fwd) * p, by = player.y + (Math.sin(this.yaw) * PV.side + fy * PV.fwd) * p;
    let gy = groundY, gp = 0;
    if (p > 0.01 && ground) { const hf = ground(bx + fx * 0.65, by + fy * 0.65), hr = ground(bx - fx * 0.44, by - fy * 0.44), sl = (hf - hr) / 1.09; gy += (hr + sl * 0.44 - groundY) * p; gp = Math.atan(sl) * p; } // 앞뒤 바퀴 밑의 땅을 잇는 줄 위에 놓는다
    const kk = this.gy === null ? 1 : Math.min(1, dt / 0.08); this.gy = (this.gy ?? gy) + (gy - (this.gy ?? gy)) * kk; this.gp += (gp - this.gp) * kk; // 단을 넘을 때 툭툭 튀지 않게
    root.position.set(bx, p > 0.01 ? this.gy : groundY, -by);
    root.rotation.set(this.gp, this.yaw, (gait.lean || 0) * D2R + PV.lean * D2R * p); // 기울기는 카메라와 같은 각(도 → 라디안). 끌 때는 내 쪽(왼쪽)으로 조금
    this.rig.position.set(0, V.lift, V.pull); // 보이게 하는 속임수(기본 0)
    root.updateMatrixWorld(true);
  }
}
