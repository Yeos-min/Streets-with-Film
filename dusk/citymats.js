// 거리 재질: 켜지는 면(창·가게·간판·벽 무늬), 먼 건물, 신호등 렌즈, 전선.
// 2026-12-12 dusk/main.js에서 그대로 떼어 냈다(예오스 승인: 방 페이지 창밖에 같은 도시를 그리려고). 옮기면서 값과 식은 바꾸지 않았다.
// makeCityMats({ renderer, sky, quality }) → { LU, rooms, duskify, matV, matDecal, matFar, matLod, sigU, sigMat, setSignals, wireMat }
//   sky: daynight.js의 하늘 메시(불 꺼진 창·유리에 비치는 하늘 색을 같이 쓴다), quality: 'high'면 가게 안 판 그림을 제 해상도로
import * as THREE from 'three';
import { SHOP_PAL } from './fx/floor.js';
import { FAR_VERT, FAR_GLSL, FAR_FRAG } from './city/farbuild.js';
import { WINDOW_GLSL } from './buildings/windows.js';
import { WALL_GLSL } from './buildings/walls.js';
import { SIGN_U } from './fx/signlight.js'; import { TILE_U, TILE_GLSL, LAMP_GLSL } from './fx/lighttile.js';
import { signalAt } from './cars/cars.js';
import { buildRoomTextures, photoTexture, roomGLSL, loadRoomImages, ROOM_IMG_ON } from './buildings/rooms.js';
import { wireMaterial } from './roads/wires.js';
import { shadowPatch, shadowKey } from './fx/shadow.js'; import { SHADE, SHADE_GLASS } from './fx/shade.js';
import { BASE_GLSL } from './city/pack.js'; import { LIFE_U, LIFE_GLSL } from './life.js'; import { HANG_GLSL } from './buildings/kit/lamps.js';
import { SMALL_ON } from './fx/smalltex.js';
/** 항공 장애등(60m 넘는 건물 꼭대기)의 깜빡임: 1.6초마다(1분에 20~60번 [항공법 시행규칙]). ph: 건물마다 다른 때. 먼 도시(city/farcity.js)와 같은 식 */
const BEACON_GLSL = 'uniform float uClock; float beaconOn(float ph){ float f = fract(uClock / 1.6 + ph); return smoothstep(0.0, 0.12, f) * (1.0 - smoothstep(0.42, 0.6, f)); }\n';

export function makeCityMats({ renderer, sky, quality }) {
  const qName = quality;
  // ── 켜지는 면: aux 값(rules.js 머리말)에 따라 빛을 더한다 ──
  const LU = {
    uWinWarm: { value: new THREE.Color('#ffd59a') }, uWinCool: { value: new THREE.Color('#e3ebff') }, uWinI: { value: 0.75 },
    uShopPal: { value: SHOP_PAL.map(h => new THREE.Color(h)) }, uShopI: { value: 1.5 },
    uKon: { value: new THREE.Color('#eef5ff') }, uKonI: { value: 2.1 }, uSignI: { value: 1.6 },
    // 「낮의 가게 안」(2026-12-27): 등불의 몫(초저녁·밤 1), 유리로 드는 바깥빛, 전등 자체의 밝기. main.js applyDay가 넣는다
    uDayK: { value: 1 }, uDayIn: { value: new THREE.Color(0, 0, 0) }, uFixK: { value: 1 },
    // 불 꺼진 창에 비치는 하늘: 하늘 셰이더와 같은 색 객체를 같이 쓴다
    uSkyZ: sky.material.uniforms.cZ, uSkyM: sky.material.uniforms.cM, uSkyH: sky.material.uniforms.cH, uRefl: { value: 1.0 },
    // 「낮과 밤」 켜진 창의 몫, 가로등 켜짐, 바닥에 구운 가로등·가게 불빛이 벽 아래쪽을 비추는 세기와 그 그림
    uWinOn: { value: 1 }, uLampOn: { value: 1 }, uClock: { value: 0 }, uWallL: { value: 0 }, tLightW: { value: null }, uLightRectW: { value: new THREE.Vector4() },
  };
  // 유리에 비치는 하늘(불 꺼진 창·가게 유리·편의점 유리가 같이 쓴다)
  // shade: 「그늘의 빛」의 높이 그림으로 맞은편 건물을 비춘다(fx/shade.js zglass. 먼 구획에는 없다)
  const ROOM_GLSL = shade => String.raw`uniform float uDayK, uFixK; uniform vec3 uDayIn; float zWk = 1.0; /* 비친 벽의 세기. 아래 darkWin은 하늘을 실제보다 진하게 비추는데(30%부터) 볕 든 맞은편 벽까지 그러면 벽만큼 환했다. 실제 유리는 비스듬히 봐도 10~20%라 절반으로(2026-12-28) */${shade ? SHADE_GLASS : ''}
  vec3 skyCol(vec3 r){
    float t = max(r.y, 0.0);
    vec3 c = mix(uSkyH, uSkyM, smoothstep(0.0, 0.3, t)); c = mix(c, uSkyZ, smoothstep(0.25, 0.95, t));
    float az = atan(r.z, r.x) * 7.0, ai = floor(az), h1 = fract(sin(ai * 12.9898) * 43758.5453), h2 = fract(sin(ai * 78.233 + 4.1) * 24634.6345), sk = 0.02 + 0.24 * h1 * h1; // 유리에 비친 맞은편 거리의 윤곽: 건물마다 높이와 밝기가 다르다(2026-12-24. 전에는 모든 창이 지평선에서 자로 그은 듯 위아래로 갈렸다)
    vec3 lo = mix(uSkyH * 0.34, uSkyH * 0.2 + vec3(0.004, 0.0044, 0.006), smoothstep(0.0, 0.5, -r.y)); lo *= mix(1.0, 0.75 + 0.95 * h2, smoothstep(-0.25, -0.02, r.y));
    vec3 o = mix(lo, c, smoothstep(sk - 0.012, sk + 0.012, r.y)); // 아래쪽은 거리와 맞은편 벽: 하늘빛의 5분의 1쯤(2026-12-24. 전에는 늘 거의 검은색이라 낮에 위에서 본 창이 다 까만 구멍이었다)
    ${shade ? 'float z9 = zmix(vWP); if (z9 > 0.0) { vec3 g9 = zglass(vWP, r, vec3(-1.0)); if (g9.r >= 0.0) o = mix(o, g9 * zWk, z9); }' : ''} return o;
  }
  // 불 꺼진 창: 하늘이 비친다. 정면으로 보면 옅고 비스듬할수록 진하다(Claude가 고른 예술적 프레넬).
  vec3 darkWin(float v, vec3 V, vec3 N, float cv, vec2 uv, vec2 fw, inout vec3 dif) {
    float h = fract(v * 37.1);
    vec3 R = reflect(V, N); R.y = R.y * 1.2 + 0.06; // 길에서 올려다보는 창에는 지평선보다 높은(더 푸른) 하늘이 비치게
    zWk = mix(0.5, 1.0, pow(1.0 - cv, 3.0)); vec3 em = skyCol(normalize(R)) * mix(0.3, 1.0, pow(1.0 - cv, 3.0)) * uRefl * (0.75 + 0.35 * h); zWk = 1.0;
    dif *= 0.15; if (h > 0.42) { float fk = 1.0 - smoothstep(0.02, 0.07, fw.x); dif = (h > 0.86 ? vec3(0.17, 0.145, 0.115) : vec3(0.27, 0.268, 0.255)) * (1.0 - 0.22 * fk * (0.5 + 0.5 * sin(uv.x * 52.0 + 3.0 * sin(uv.x * 7.0)))); em *= 0.8; } // 낮에도 레이스 커튼을 치고 지내는 집이 많다. 몇 집은 두꺼운 커튼(2026-12-24)
    return em;
  }`;
  // 「가게 안」 유리 너머의 방은 rooms.js가 그린다(판 그림 텍스처 + 셰이더). 폰 품질(low)에서는 판 그림 해상도를 반으로.
  const rooms = buildRoomTextures(renderer, qName === 'high' && !SMALL_ON ? 1 : 0.5);
  Object.assign(LU, { uRoomTex: { value: rooms.tex }, uRoomGlow: { value: rooms.glow }, uRoomPho: { value: photoTexture(renderer, SMALL_ON ? 0.25 : qName === 'high' ? 1 : 0.5) }, uRoomGlowK: { value: 3.0 }, uRoomK: { value: 2.2 } });
  if (ROOM_IMG_ON) loadRoomImages(rooms).catch(e => console.warn('room img', e)); // 그림 판 시험(?room=img)
  // vLit은 flat(2026-12-13): 삼각형 세 꼭짓점이 늘 같은 값인데, 보간하면 픽셀마다 아주 조금 달라져 windows.js의 내림(code·구역)이 갈리고 창이 z파이팅처럼 자글거렸다
  const clock = () => { LU.uClock.value = (performance.now() * 0.001) % 3600; };
  function duskify(mat) {
    mat.onBeforeRender = clock;
    mat.defaultAttributeValues = { aBase: [0], aRoom: [0, 0, 0, 0], aHr: [0] }; // aBase가 없는 메시(기존 거리)는 0. aRoom은 가게 유리에만 있다(city/pack.js)
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, LU, TILE_U, LIFE_U);
      // aHr(life.js 가게 시간표 번호. 2026-12-28): 무늬 값이 없는 물건은 양수면 닫기 시작할 때 들여놓고(내놓은 물건), 음수면 셔터가 다 내려온 뒤에 숨는다(유리틀). 켜지는 면은 닫으면 꺼진다
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aLit, aBase, aHr; attribute vec4 aRoom; flat varying float vLit; flat varying float vBase; flat varying vec2 vHr; flat varying vec4 vRoom; varying vec3 vWP; varying vec3 vWN; ' + LIFE_GLSL).replace('#include <begin_vertex>', '#include <begin_vertex>\nvHr = vec2(aHr, openOf(aHr)); if (aHr != 0.0 && (aLit == 0.0 || abs(aLit + 0.12) < 0.01 && aHr < 0.0) && vHr.y < (aHr > 0.0 ? 0.6 : 0.02)) transformed.y -= 80.0;\nvLit = aLit; ' + BASE_GLSL + 'vBase = base0; vRoom = aRoom; vWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nflat varying float vLit; flat varying float vBase; flat varying vec2 vHr; flat varying vec4 vRoom; varying vec3 vWP; varying vec3 vWN; ' + TILE_GLSL + LAMP_GLSL + BEACON_GLSL + 'uniform vec3 uWinWarm, uWinCool, uKon, uSkyZ, uSkyM, uSkyH; uniform vec3 uShopPal[6]; uniform float uWinI, uShopI, uKonI, uSignI, uRefl, uRoomGlowK, uRoomK, uWinOn, uLampOn, uWallL; uniform sampler2D tLightW; uniform vec4 uLightRectW; uniform highp sampler2DArray uRoomTex, uRoomGlow, uRoomPho;\n' + ROOM_GLSL(SHADE.on) + roomGLSL(rooms.table) + WALL_GLSL + WINDOW_GLSL + HANG_GLSL)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        vec3 dWx = dFdx(vWP), dWy = dFdy(vWP); // 가게 안 판 그림의 밉맵 고르기용(분기 밖에서 구한다)
        vec3 wP = vec3(vWP.x, vWP.y - vBase, vWP.z); // 「땅 높이」 건물 바닥 기준의 높이(aBase = 건물을 올린 만큼. 없으면 0)
        vec3 wN = normalize(vWN); vec2 wUV = vec2(dot(vWP, normalize(vec3(-wN.z, 0.0, wN.x) + 1e-5)), wP.y), wFW = max(fwidth(wUV), 1e-5); vec3 dCo = fwidth(vColor.rgb);
        if (vLit > 9.5) { // 벽 무늬(walls.js): 세로 벽에만
          if (abs(wN.y) < 0.5) diffuseColor.rgb = wallPattern(diffuseColor.rgb, floor(vLit + 1e-3), fract(vLit + 1e-3), wUV, wFW); else if (vLit > 29.5) diffuseColor.rgb = roofPattern(diffuseColor.rgb, floor(vLit + 1e-3), fract(vLit + 1e-3), vWP, wN); else if (vLit > 23.5 && vLit < 25.0) diffuseColor.rgb = wallPattern(diffuseColor.rgb, 24.0, fract(vLit), vWP.xz, max(fwidth(vWP.xz), 1e-5));
        } else if (vLit != 0.0) {
          vec3 em = vec3(0.0);
          vec3 V = normalize(vWP - cameraPosition), N = normalize(vWN); if (dot(N, V) > 0.0) N = -N;
          float cv = clamp(dot(-V, N), 0.0, 1.0), fres = 0.04 + 0.96 * pow(1.0 - cv, 5.0);
          if (vLit < -10.5) { float on = uLampOn * vHr.y; vec4 k9 = vLit < -11.5 ? lanternCol(vColor.rgb, dCo) : poleCol(vColor.rgb, dCo); em = k9.rgb * uSignI * k9.a * on; diffuseColor.rgb = k9.rgb * mix(1.0, 0.25, on); } // 붉은 초롱과 이발소 기둥(buildings/kit/lamps.js)
          else if (vLit < -8.5) { vec3 lc = vColor.rgb * 255.99609375, kc = floor(lc) / 255.0; vec2 q = ((fract(lc.rg) - 0.05) / 0.9 - 0.5) * 2.8; float g = 1.0 / (1.0 + dot(q, q) * 9.0) - 0.05; diffuseColor.rgb = kc; em = kc * vec3(1.0, 0.80, 0.50) * max(g, 0.0) * 0.55 * uSignI * uLampOn; } // 복도 천장에 번진 빛(buildings/kit/build.js lampOn)
          else if (abs(vLit + 3.4) < 0.05) { em = vec3(1.0, 0.07, 0.04) * uSignI * 5.0 * uLampOn * beaconOn(vColor.b); diffuseColor.rgb = vec3(0.25, 0.02, 0.015); } // 항공 장애등(buildings/kit/build.js beacons)
          else if (vLit < -6.99) { em = vColor.rgb * uSignI * (-vLit - 7.0) * mix(0.6, 1.0, uLampOn); diffuseColor.rgb *= 0.25; } // 늘 켜진 실내(roads/floors.js LITE. 2026-12-29: 역의 홀이 낮이면 등이 꺼져 어두컴컴했다). 0.6: 볕에 맞춘 눈으로 본 실내라 조금 어둡다(Claude)
          else if (vLit < 0.0) { float on = (abs(vLit + 2.2) < 0.05 ? uDayK : uLampOn) * vHr.y; em = vColor.rgb * uSignI * (-vLit) * on; diffuseColor.rgb *= mix(1.0, 0.25, on); } // 등(가로등·현관등·상점가 등은 밤에만, 공중전화 -2.2는 늘)
          else if (vLit > 0.249 && vLit < 0.451) { em = windowLight(vLit, uWinWarm, uWinCool, uWinI * uDayK * step(fract(vLit * 53.7 + 0.31), uWinOn), V, N, wUV, wFW) + skyCol(reflect(V, N)) * mix(0.08 + 0.92 * pow(1.0 - cv, 5.0), fres * 0.5, uDayK); diffuseColor.rgb *= mix(0.1, 0.25, uDayK); } // 현관 유리: 낮에도 안쪽이 어둑하게 보이고 커튼은 안 친다(2026-12-27)
          else if (vLit < 1.0 && fract(vLit * 53.7 + 0.31) < uWinOn && vHr.y > 0.3) { /* vHr.y: 음식점의 문(life.js) */ float u = 1.0 - smoothstep(0.1, 0.9, uDayK); vec3 d1 = diffuseColor.rgb, e1 = u > 0.0 ? darkWin(vLit, V, N, cv, wUV, wFW, d1) : vec3(0.0); // 해가 높을수록 켜진 창도 꺼진 창처럼 보인다
            em = windowLight(vLit, uWinWarm, uWinCool, uWinI * uDayK, V, N, wUV, wFW) + mix(skyCol(reflect(V, N)) * fres * 0.5, e1, u); diffuseColor.rgb = mix(diffuseColor.rgb * 0.25, d1, u); }
          else if (vLit >= 1.0 && vLit < 3.0 && vHr.x > 0.5 && wP.y > 2.8 * vHr.y) { // 닫은 가게의 셔터(2026-12-28): 유리 앞으로 위에서 내려온다. 색은 가게마다(자리에서 뽑는다), 살은 차고 셔터와 같은 무늬
            float h9 = fract(sin(dot(floor(vRoom.xy * 4.0), vec2(12.9898, 78.233))) * 43758.5453); vec3 c9 = h9 < 0.3 ? vec3(0.397, 0.412, 0.392) : h9 < 0.5 ? vec3(0.275, 0.323, 0.296) : h9 < 0.68 ? vec3(0.474, 0.445, 0.371) : h9 < 0.86 ? vec3(0.323, 0.386, 0.407) : h9 < 0.94 ? vec3(0.115, 0.212, 0.235) : vec3(0.31, 0.2, 0.13);
            diffuseColor.rgb = wallPattern(c9, 20.0, 0.4, wUV, wFW); if (vHr.y > 0.002) diffuseColor.rgb *= mix(0.45, 1.0, smoothstep(0.02, 0.07, wP.y - 2.8 * vHr.y));
          } else if (vLit >= 1.0 && vLit < 3.0) {
            // 가게(1~2)·편의점(2~3) 유리 너머의 방(rooms.js). 가게는 소수 자리 → 64단계 i → 빛 색 6가지·밝기(floor.js shopLook과 같은 식), 종류 6가지(rooms.js shopKind와 같은 식)
            vec3 col; float kind;
            if (vLit < 2.0) { float i = floor((vLit - 1.0) * 64.0); col = uShopPal[int(mod(i, 6.0))] * (0.65 + 0.7 * fract(i * 0.618034)) * uShopI; kind = fract((vLit - 1.0) * 64.0) < 0.35 ? 11.0 + mod(i, 2.0) : fract((vLit - 1.0) * 64.0) > 0.65 ? 7.0 + mod(floor(i / 6.0), 4.0) : mod(i + floor(i / 6.0) + 5.0, 6.0); }
            else { col = uKon * uKonI; kind = 6.0; }
            em = shopRoom(wP, V, N, vRoom, dWx, dWy, col, kind); if (vHr.x < -0.5) em *= mix(0.004, 1.0, vHr.y); // 셔터가 없는 가게(음식점의 작은 창)는 불만 꺼진다
            float u = dot(vWP, normalize(vec3(-N.z, 0.0, N.x)));
            if (kind < 6.5) em *= step(0.04, fract(u / 1.75)) * step(0.3, wP.y); // 유리틀(1.75m마다)과 아래 걸레받이
            em += skyCol(reflect(V, N)) * mix(0.08 + 0.92 * pow(1.0 - cv, 5.0), fres * 0.6, uDayK); // 유리에 하늘과 맞은편 거리가 비친다(낮에는 유리 두 면의 8%부터)
            diffuseColor.rgb *= 0.06;
          } else {
            em = darkWin(vLit, V, N, cv, wUV, wFW, diffuseColor.rgb); // 불 꺼진 창(3~4, 그리고 「낮과 밤」 지금은 꺼져 있는 창)
          }
          totalEmissiveRadiance += em;
        }
        // 「낮과 밤」 밤에는 가로등·가게 불빛이 벽 아래쪽을 비춘다: 그 자리 바닥에 구워 둔 빛을 읽어 높이에 따라 줄인다
        if (uWallL > 0.0) { vec2 pG = vec2(vWP.x, -vWP.z); vec3 fN = gl_FrontFacing ? wN : -wN; float yG = overGnd(pG, vWP.y, vBase); totalEmissiveRadiance += diffuseColor.rgb * (texture2D(tLightW, (pG - uLightRectW.xy) * uLightRectW.zw).rgb * (tileOwn(pG) * uWallL * 0.2 * exp(-max(yG - 0.4, 0.0) / 4.5)) + lampWall(pG, vec2(fN.x, -fN.z), yG) + lampTop(pG, yG) * max(fN.y, 0.0)); } // 되비친 몫 + 등에서 바로 받는 몫(fx/lighttile.js)`);
      shadowPatch(sh);
    };
    mat.customProgramCacheKey = () => 'dusk16' + shadowKey();
    return mat;
  }
  const matV = duskify(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  const matDecal = duskify(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }));
  // 먼 건물(city/farbuild.js, 2026-12-16): 벽마다 실린 진짜 창 규칙으로 창을 그린다. 켜진 창의 빛은 가까운 창과 같은 windowLight
  // lod(2026-12-26, city/blocklod.js): 가까운 구획의 먼 블록(100m쯤부터). 같은 셰이더에 벽·지붕 무늬(aLit)와 벽 아래쪽을 비추는 거리 불빛을 더한다: 가까운 꼴(matV)과 바뀌는 자리가 안 보이게
  const farMat = (lod, inst = false) => { const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: lod ? THREE.DoubleSide : THREE.FrontSide }); mat.onBeforeRender = clock; // 양면: 옥상 턱의 안쪽이 한 겹짜리 면이다
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, LU, TILE_U, SIGN_U, LIFE_U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + FAR_VERT + (inst ? '\nattribute vec3 iA, iB, iC, iD; attribute vec4 iF3a, iF3b;' : '') + (lod ? '\nattribute float aLit, aBase; flat varying float vLit; flat varying float vBase;' : '')).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (inst ? 'transformed = position.x < 0.5 ? iA : position.x < 1.5 ? iB : position.x < 2.5 ? iC : iD; vF3 = (position.x < 0.5 ? iF3a.xy : position.x < 1.5 ? iF3a.zw : position.x < 2.5 ? iF3b.xy : iF3b.zw) / 256.0;' /* 벽 인스턴스(farbuild.js packSplit): 네 귀퉁이 가운데 제 것을 고른다 */ : 'vF3 = aF3 / 256.0;') + ' vF0 = aF0 / 256.0; vF1 = aF1 / 256.0; vF2 = aF2 / 256.0; vF4 = aF4; vWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);' + (lod ? '\nvLit = aLit; ' + BASE_GLSL + 'vBase = base0;' : ''));
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN; ' + TILE_GLSL + LAMP_GLSL + BEACON_GLSL + 'uniform vec3 uWinWarm, uWinCool, uSkyZ, uSkyM, uSkyH; uniform vec3 uShopPal[6]; uniform float uWinI, uWinOn, uLampOn, uShopI, uSignI, uRefl, uSgLit, uSignAmb, uSgK, uSgV;\n' + (lod ? 'flat varying float vLit; flat varying float vBase; uniform float uWallL; uniform sampler2D tLightW; uniform vec4 uLightRectW;\n' : '') + ROOM_GLSL(lod && SHADE.on) + (lod ? WALL_GLSL : '') + WINDOW_GLSL + LIFE_GLSL + FAR_GLSL)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>' + (lod ? `
        { vec3 wN = normalize(vWN); if (vLit > 9.5) { vec2 wUV = vec2(dot(vWP, normalize(vec3(-wN.z, 0.0, wN.x) + 1e-5)), vWP.y - vBase), wFW = max(fwidth(wUV), 1e-5); if (abs(wN.y) < 0.5) diffuseColor.rgb = wallPattern(diffuseColor.rgb, floor(vLit + 1e-3), fract(vLit + 1e-3), wUV, wFW); else if (vLit > 29.5) diffuseColor.rgb = roofPattern(diffuseColor.rgb, floor(vLit + 1e-3), fract(vLit + 1e-3), vWP, wN); else if (vLit > 23.5 && vLit < 25.0) diffuseColor.rgb = wallPattern(diffuseColor.rgb, 24.0, fract(vLit), vWP.xz, max(fwidth(vWP.xz), 1e-5)); }
          else if (vLit < -8.5) { vec3 lc = vColor.rgb * 255.99609375, kc = floor(lc) / 255.0; vec2 q = ((fract(lc.rg) - 0.05) / 0.9 - 0.5) * 2.8; diffuseColor.rgb = kc; totalEmissiveRadiance += kc * vec3(1.0, 0.80, 0.50) * max(1.0 / (1.0 + dot(q, q) * 9.0) - 0.05, 0.0) * 0.55 * uSignI * uLampOn; } // 복도 천장에 번진 빛과 등: matV와 같은 식
          else if (abs(vLit + 3.4) < 0.05) { totalEmissiveRadiance += vec3(1.0, 0.07, 0.04) * uSignI * 5.0 * uLampOn * beaconOn(vColor.b); diffuseColor.rgb = vec3(0.25, 0.02, 0.015); }
          else if (vLit < -6.99) { totalEmissiveRadiance += vColor.rgb * uSignI * (-vLit - 7.0) * mix(0.6, 1.0, uLampOn); diffuseColor.rgb *= 0.25; }
          else if (vLit < 0.0) { float on = abs(vLit + 2.2) < 0.05 ? uDayK : uLampOn; totalEmissiveRadiance += vColor.rgb * uSignI * (-vLit) * on; diffuseColor.rgb *= mix(1.0, 0.25, on); } }` : '') + FAR_FRAG + (lod ? `
        if (uWallL > 0.0) { vec2 pG = vec2(vWP.x, -vWP.z); vec3 fN = normalize(vWN); if (!gl_FrontFacing) fN = -fN; float yG = overGnd(pG, vWP.y, vBase); totalEmissiveRadiance += diffuseColor.rgb * (texture2D(tLightW, (pG - uLightRectW.xy) * uLightRectW.zw).rgb * (tileOwn(pG) * uWallL * 0.2 * exp(-max(yG - 0.4, 0.0) / 4.5)) + lampWall(pG, vec2(fN.x, -fN.z), yG) + lampTop(pG, yG) * max(fN.y, 0.0)); }` : ''));
      shadowPatch(sh, lod);
    };
    mat.customProgramCacheKey = () => (lod ? 'duskLod8' : inst ? 'duskFarI1' : 'duskFar7') + shadowKey(); return mat; };
  const matFar = farMat(false), matLod = farMat(true), matFarI = farMat(false, true); // matFarI: 아주 먼 구획의 벽 인스턴스
  const farIStand = (() => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3)); g.setAttribute('color', new THREE.InstancedBufferAttribute(new Uint16Array(4), 4, true)); g.instanceCount = 1; return new THREE.Mesh(g, matFarI); })(); // 셰이더를 미리 짜 둘 때 쓰는 대신(색이 네 칸이어야 진짜 것과 같은 프로그램이 나온다)

  // ── 신호등 렌즈: 무리(aux = 번호 + 1)마다 켜고 끈다. 켜진 렌즈는 HDR로 밝게(번지고 바닥에 비친다). 두 거리가 같이 쓴다 ──
  const sigU = { uSig: { value: new Float32Array(10) } };
  const sigMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  sigMat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, sigU);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aLit; varying float vSig;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSig = aLit;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSig; uniform float uSig[10];').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= uSig[int(vSig + 0.5) - 1];');
  };
  sigMat.customProgramCacheKey = () => 'duskSig';
  function setSignals(t) {
    const s = signalAt(t), on = (k, x) => (k === x ? 1 : 0), V = 9.6, Pd = 6.4, OFF = 0.05, u = sigU.uSig.value;
    ['g', 'y', 'r'].forEach((k, i) => { u[i] = on(s.main, k) ? V : OFF; u[3 + i] = on(s.cross, k) ? V : OFF; });
    // 보행 신호: 초록이 끝나기 4초 전부터 깜빡인다(2026-12-11). 깜빡일 때는 빨강도 꺼져 있다.
    const blink = s.left < 4 && Math.floor(t * 4) % 2 === 1;
    u[6] = s.cross === 'g' && !blink ? Pd : OFF; u[7] = s.cross === 'g' ? OFF : Pd; // 큰길을 건너는 사람: 옆길이 초록일 때 건넌다
    u[8] = s.main === 'g' && !blink ? Pd : OFF; u[9] = s.main === 'g' ? OFF : Pd;
  }
  const wireMat = wireMaterial(); // 전선: 실제 굵기의 띠(wires.js). 멀수록 가늘어진다
  return { LU, rooms, duskify, matV, matDecal, matFar, matLod, matFarI, farIStand, sigU, sigMat, setSignals, wireMat };
}
