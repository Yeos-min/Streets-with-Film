// 초저녁 거리 한 구간 (작업명세_초저녁거리.md).
// 단독 페이지다. 화면은 끝없는 도시 하나다(예전의 #street·#fixed·#net 모드는 2026-12-12에 지웠다, 예오스).
// 색·밝기·배치 수치는 전부 Claude가 임시로 잡은 것이다(예오스가 정한 값 아님).
import * as THREE from 'three';
import { SceneComposer } from './fx/composer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { WetFloor, REFLECT_LAYER } from './fx/floor.js';
import { loadSignFont } from './buildings/signs.js'; import { signDay } from './fx/signlight.js';
import { loadCars, signalAt, MAXC } from './cars/cars.js'; import { BusView } from './cars/bus.js'; import { BusStop } from './people/busstop.js';
import { Cab } from './cars/cab.js';
import { Homeward } from './cars/homeward.js';
import { makeRain } from './fx/rain.js';
import { TrainView } from './cars/trainview.js';
import { SubWorld, SUB_LAYER } from './sub/world.js'; import { SubFolk } from './sub/folk.js'; import { CAVE_U } from './sub/cave.js'; // 지하철(2026-12-28)
import { COVER, setCovers } from './fx/cover.js';
import { RainDropPass } from './fx/raindrops.js';
import { loadWalkers } from './people/walkers.js';
import { Waiters } from './people/waiters.js'; import { Shoppers } from './people/shoppers.js';
import { stepFromURL } from './player/gait.js';
import { LutPass, lutSheet } from './fx/lut.js';
import { lutPicker } from './fx/lutpicker.js';
import { StreetSound } from './sound.js';
import { Touch, QKEY } from './player/touch.js';
import { LensPass, Lens, MM, photoOn } from './fx/lens.js';
import { WalkFlare } from './fx/flare.js';
import { FlashPass } from './fx/flash.js';
import { Guide } from './ui/guide.js';
import { FogSkyPass } from './fx/fogsky.js';
import { MeterPass } from './fx/autoexp.js'; import { SHADE, Shade, shadeGain, shadeSplit } from './fx/shade.js'; import { grimeMaterial } from './fx/grime.js';
import { SanitizePass } from './fx/sanitize.js';
import { PixelPass } from './fx/pixel.js'; // 픽셀아트 시험(?px=4). 지울 때 이 줄과 아래 pixel 줄을 같이
import { UmbrellaPass, UmbrellaSwitch } from './player/umbrella.js';
import { BikeFront } from './player/bike.js';
import { Weather } from './fx/weather.js';
import { GiPass } from './fx/gi.js';
import { laceMaterial } from './buildings/kit/lace.js';
import { makeCityMats } from './citymats.js'; import { TILE_U } from './fx/lighttile.js';
import { DayNight, SUNNY } from './fx/daynight.js';
import { RealSky, SKY_GLSL as REAL_GLSL } from './fx/sky.js';
import { loadProps, PROPS_U } from './props/props.js';
import { CityWorld, nearCells } from './city/city.js';
import { CityPool } from './city/pool.js';
import { makeCity, cityStartAt } from './city/citygen.js';
import { openWorld, bakedOf, SEEDS } from './city/world/open.js';
import { openTrip, reopen } from './player/trip.js';
import { Sim } from './sim.js';
import { HomeHall } from './home.js'; import { HOMES } from './city/world/homes.js'; // 우리 집의 현관(2026-12-29)
import { setHour, ridersAt } from './life.js';
import { SunShadow, SHADOW_LAYER } from './fx/shadow.js';
import { loadTrees } from './props/trees.js';
import { loadTrees as loadTreesX } from './props/trees2.js';
import { loadVend4, vend4Day } from './props/vend4.js';
import { loadPoles } from './props/lod90.js';
import { shade, standIns, passQuads, shaded, prewarm } from './fx/prewarm.js'; // 셰이더와 그림을 미리
import { loadKitAtlas, kitMaterial } from './props/roadkit.js';
import { FreeCam, landSpot } from './player/freecam.js';
import { Hud } from './ui/hud.js'; // 「UI」 1단계(2026-12-15): 걷는 중 한 줄·오른쪽 위 아이콘·UI 숨김(H)
import { Lcd } from './ui/lcd.js'; // 「UI」 2단계(2026-12-15): PC 카메라 LCD 판과 드롭다운
import { FilmStrip, FilmReel, GrabPass } from './ui/filmstrip.js'; // 「UI」 3단계(2026-12-15): PC 필름 띠와 미리보기. 5단계: 폰 필름 릴
import { CamRaise } from './ui/camraise.js'; // 「UI」 카메라 들기·내리기(2026-12-15)
import { guessQuality, fitQuality, keepQuality } from './fx/fitquality.js'; import { SMALL_ON, smallURL } from './fx/smalltex.js'; if (SMALL_ON) THREE.DefaultLoadingManager.setURLModifier(smallURL); // 폰은 큰 그림판을 반 크기 사본으로 읽는다
import { SoundPanel, OptPanel, linkCam } from './ui/panels.js'; // 「UI」 4단계(2026-12-15): PC 소리 판(묶음)·설정 판. 5단계: 폰도 같은 판

const t0 = performance.now(), steps = [], step = n => steps.push([n, Math.round(performance.now())]); step('시작'); // steps: 여는 데 걸린 시간(확인용, __dusk.steps)
const q = new URLSearchParams(location.search);
// ── 품질: 폰을 위해 낮출 수 있는 것은 반사 해상도, 세로 흐림 단계, 번짐(bloom), 안티에일리어싱, 픽셀 비율 ──
const QUALITY = {
  high: { dpr: 2, refl: 0.7, vSteps: [0.003, 0.0065, 0.014, 0.028], bloom: true, msaa: 4, rain: 4500, drops: 4000 },
  mid: { dpr: 1.5, refl: 0.45, vSteps: [0.004, 0.009, 0.02], bloom: true, msaa: 2, rain: 3000, drops: 2500 }, // 폰 기본(설정에서 바꾼다)
  low: { dpr: 1, refl: 0.3, vSteps: [0.005, 0.012, 0.026], bloom: false, msaa: 0, rain: 2000, drops: 1200 },
};
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }), PHONE9 = matchMedia('(pointer: coarse)').matches;
let qSaved = null; try { qSaved = localStorage.getItem(QKEY); } catch (e) { /* 저장소를 못 쓰면 기본값 */ } const qPicked = !!QUALITY[qSaved] || !!QUALITY[q.get('q')]; qSaved = QUALITY[qSaved] ? qSaved : guessQuality(renderer, PHONE9); // 「UI」 4단계(2026-12-15): PC도 설정 판에서 고른 화질을 쓴다(예전에는 폰만)
const qName = QUALITY[q.get('q')] ? q.get('q') : qSaved || 'high', Qs = QUALITY[qName];
const { seed: SEED0, trip: TRIP, go: GO } = openTrip(q); // 「매번 새 도시」(2026-12-16) 열 때마다 새 시드. GO: 다시 불러오며 갈 곳(사진의 「이 자리로」, 화질 바꾸기). player/trip.js
// 「하나로」(2026-12-28 23:00, 예오스: 이제 좀 하나로 통합하자) dusk.html만 열면 새 도시(city/world)다. 옛 도시는 ?city=old로만, 그리고 옛 도시에서 찍은 사진의 「이 자리로」만. 구운 도시가 셋(시드 4·1·9)이라 뽑은 시드를 그 번호로 바꾼다: 도시는 셋 가운데 하나, 시작 자리는 뽑은 시드(TRIP)대로
const NEW_CITY = q.get('city') !== 'old' && !(GO && !SEEDS.includes(GO.seed)), SEED = NEW_CITY ? bakedOf(SEED0) : SEED0;
const DEV = q.get('dev') === '1'; // 「자유 시점」(2026-12-14) 개발·확인용 기능은 ?dev=1일 때만(player/freecam.js)

// ── 렌더러 ──
let dprK = 1; const dprNow = () => Math.min(devicePixelRatio, Qs.dpr) * dprK; // dprK: 느린 컴퓨터에서 그림을 작게 그리는 정도(아래 fitNow)
renderer.setPixelRatio(dprNow());
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.info.autoReset = false;
// 「화면 비율」(2026-12-11, 예오스: 21:9·16:9·4:3 등으로 잘라 남는 곳은 레터박스처럼 검게, 그 부분은 그리지 않는다).
// 캔버스를 그 비율 크기로만 만들고 검은 판 가운데에 둔다. 전체 화면을 잘라 낸 것과 같은 그림이 되게 세로 시야각을 같이 줄인다(gait.fovK).
// 손가락·클릭·휠은 검은 곳에서도 받는다(view). 비율 목록은 Claude가 정했다(예오스 결정 아님). 주소: ?aspect=21:9
const ASPECTS = [['전체', 0], ['2.39:1', 2.39], ['21:9', 21 / 9], ['16:9', 16 / 9], ['3:2', 3 / 2], ['4:3', 4 / 3]], AKEY = 'dusk.aspect';
let aspectI = 0; try { aspectI = Math.max(0, ASPECTS.findIndex(a => a[0] === localStorage.getItem(AKEY))); } catch (e) { /* 저장소를 못 쓰면 전체 */ }
if (q.has('aspect')) aspectI = Math.max(0, ASPECTS.findIndex(a => a[0] === q.get('aspect')));
// 프레임 제한(2026-12-12, 예오스): PC 60, 폰(터치) 30으로 고정. 폰 발열이 줄었다. 고르는 줄과 24는 없앴다(시네마틱이 아니라 프레임 드랍처럼 보였다)
const FPS_CAP = matchMedia('(pointer: coarse)').matches ? 30 : 60;
const view = document.createElement('div'); view.id = 'view'; view.style.cssText = 'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:#000;touch-action:none';
view.append(renderer.domElement); document.body.prepend(view);
let frameK = 1, gaitRef = null; // gait는 아래에서 만든다
let wholeView = false, sizeDirty = false; // 「촬영 모드」(2026-12-18, photo/snap.js) 동안은 고른 비율과 상관없이 화면을 다 쓰고, 비율은 뷰파인더 틀이 보여 준다. 크기는 다음 그림 바로 앞에서 바꾼다(그사이 화면이 깜빡이지 않게)
function fullFrame(v) { if (wholeView === v) return; wholeView = v; if (aspectI) sizeDirty = true; }
/** 사진 모양(w×h)의 그림판으로 바꾼다. 크기를 안 주면 화면 크기로 되돌린다 */
function photoFrame(w, h) { if (!w) { renderer.setPixelRatio(dprNow()); resize(); return; } renderer.setPixelRatio(1); renderer.setSize(w, h, false); composer.setPixelRatio(1); composer.setSize(w, h); floor.setSize(w, h); wireMat.setScreenH(h); }
function frameSize() { const W = innerWidth, H = innerHeight, a = wholeView ? 0 : ASPECTS[aspectI][1]; if (!a) return [W, H]; return W / H > a ? [Math.round(H * a), H] : [W, Math.round(W / a)]; }

// ── 하늘과 빛: 해 지기 전 초저녁, 비구름. 해는 구름 뒤(서쪽 낮게)라 직접 비추지 않고 그림자도 없다. ──
const SKY = { zen: '#33497b', mid: '#5b71a3', hor: '#94a2c4', glow: '#b1a3b9', fog: '#717fa0' };
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(SKY.fog, 255, 320); // near = 안개 길이(m): 이만큼 가면 37%가 남는다. 「진짜 하늘」에서는 시정에서 온다(applyDay)
// 「먼 도시」 2차(2026-12-11, 예오스 B안): 안개를 멀리까지 서서히. 30m부터 짙어지되(255m마다 남은 것의 63%가 묻힌다) 580m 넘으면 빨리 덮여 720m에서 다 가린다.
//   100m 안은 전과 거의 같고(100m에서 24%로 같다) 150~320m는 전보다 덜 뿌옇다. 값은 Claude가 정했다
{
  scene.fog.far = 720;
  THREE.ShaderChunk.fog_fragment = THREE.ShaderChunk.fog_fragment.replace('float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );',
    'float fogFactor = max( 1.0 - exp( - max( 0.0, vFogDepth ) / fogNear ), smoothstep( fogFar - 140.0, fogFar, vFogDepth ) );');
}
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 2600);
camera.rotation.order = 'YXZ';
camera.layers.enable(REFLECT_LAYER);

// 「낮과 밤」(daynight.js, 2026-12-11) 하늘·해·달·별과 시각에 따른 색. 처음 시각(해 진 뒤 1분)은 예전의 초저녁과 같다. ?time=시(0~24)
if (q.has('sunny')) { const [b, c, e] = q.get('sunny').split(',').map(Number); Object.assign(SUNNY, { boost: b, cut: c, exp: e }); } // ?sunny=햇빛 배수,하늘빛 깎기,노출 깎기(확인용)
const REAL = q.get('sky') !== 'old', day = REAL ? new RealSky() : new DayNight(); // 「진짜 하늘」(2026-12-24, 예오스)
if (REAL) day.attach(renderer, { size: matchMedia('(pointer: coarse)').matches ? 512 : 1024 });
if (q.has('time')) day.clock = +q.get('time');
const LIFE = q.get('life') !== '0'; if (LIFE) setHour(day.clock); let lifeH = -9; // 「시각마다 달라지는 생활」(life.js, 2026-12-28). ?life=0 끄기(가게는 늘 열려 있고 사람·차·열차는 늘 같다)
const sky = day.sky;
if (q.has('skydk')) day.skyDk = Math.max(0, +q.get('skydk') || 0); // 「먼 스카이라인」 진하기(skyline.js)
scene.add(sky);
// 「초저녁 2」 벽을 조금 밝혔다(해가 진 직후라 하늘빛이 아직 남아 있다): 하늘빛 0.95→1.25, 서쪽 빛 0.22→0.32
// 「그림자」(shadow.js) 해가 떠 있을 때 건물·기둥·차가 햇빛을 가린다. 재질보다 먼저 만든다. ?shadow=0: 끔
const sunShadow = new SunShadow(renderer, q.get('shadow') === '0' ? 'low' : qName, q.has('shdebug')); SHADE.on = sunShadow.on && NEW_CITY && q.get('shade') !== '0' && (q.has('shade') || !matchMedia('(pointer: coarse)').matches); /* 「그늘의 빛」(fx/shade.js. 2026-12-28): 새 도시, PC. 폰에서는 ?shade=1일 때만(굽는 값이 비싸다). 재질을 만들기 전에 정한다 */ let skyIn = null;
const SHADOW_K = q.has('shk') ? +q.get('shk') : 1; // ?shk=0~1 그림자 세기(확인용)
let shadowOn = true; // GPU 측정이 끄고 켠다
const hemi = new THREE.HemisphereLight('#a9bbe6', '#2c2e38', 1.25);
const fill = new THREE.DirectionalLight('#c6cfe9', 0.32); fill.position.set(-1, 0.55, 0.3); // 서쪽 하늘에서 오는 부드러운 빛(그림자 없음)
scene.add(hemi, fill);

// ── 거리 재질(citymats.js, 2026-12-12에 이 파일에서 떼어 냈다): 켜지는 면·먼 건물·신호등 렌즈·전선 ──
const { LU, rooms, duskify, matV, matDecal, matFar, matLod, matFarI, farIStand, sigMat, sigU, setSignals, wireMat } = makeCityMats({ renderer, sky, quality: qName });

// ── 걷는 사람(나): 눈높이 1.6m. 확인용 시점 지정(입력 패널이 아니라 주소로만): ?pos=x,y&yaw=도(0=북, 90=동)&pitch=도 ──
// 「도시」(2026-12-11, 예오스: 사방으로 이어지는 동네가 기본 화면이 된다) 끝없는 도시(city.js) 하나뿐이다.
// 「새 뼈대」 도시(city/world, 2026-12-23)
// 「일꾼」(2026-12-26, 웹 워커): 새 도시의 계산은 다른 줄에서 한다(city/worker.js). 여기서 도시를 여는 동안 일꾼도 제 도시를 연다. ?worker=0: 끔
const GRIME_ON = q.get('grime') !== '0' && (q.has('grime') || !matchMedia('(pointer: coarse)').matches); // 「때」(fx/grime.js. 2026-12-28): 새 도시만, 손가락 기기는 재 볼 때까지 끈다. ?grime=0 끔, ?grime=1 손가락 기기에서도
const poolP = NEW_CITY && q.get('worker') !== '0' ? CityPool.open({ seed: SEED, has: { mats: { grime: GRIME_ON ? 1 : 0, V: 1, decal: 1, far: 1, farI: q.get('fari') === '0' ? 0 : 1 /* 아주 먼 구획의 벽을 인스턴스로(city/farbuild.js packSplit). ?fari=0이면 예전 꼴(견줄 때) */, sig: 1, wire: 1, lace: 1, kit: 1, lod: q.get('lod') === '0' ? 0 : 1, p90: q.has('nop90') ? 0 : 1, vend4: { bins: 1 } }, trees: 1, props: 1 } }) : null;
const WORLD = NEW_CITY ? await openWorld(SEED) : null; step('도시 자료');
const cityGen = WORLD ? WORLD.gen : makeCity(SEED);
const START = WORLD ? WORLD.start(TRIP) : cityStartAt(cityGen, TRIP);
const player = { ...START, h: 1.6 }; if (GO) Object.assign(player, { x: GO.x, y: GO.y, yaw: GO.yaw || 0, pitch: Math.max(-1.2, Math.min(1.2, GO.pitch || 0)) });
if (q.has('pos')) { const [x, y] = q.get('pos').split(',').map(Number); player.x = x; player.y = y; }
if (q.has('yaw')) player.yaw = (-q.get('yaw') * Math.PI) / 180;
if (q.has('pitch')) player.pitch = (q.get('pitch') * Math.PI) / 180;
poolP?.then(p => p?.prime(player.x, player.y, nearCells(player.x, player.y))); // 재질과 모형을 읽는 동안 처음 설 자리를 먼저 만든다

// ── 거리 생성 ──
window.__startStage?.(0.5, 0.7); // 「UI」 처음 화면(2026-12-15): 진행률 단계(ui/start.js)
const hasFont = await loadSignFont(); step('글꼴');
let city = null, baked, vend4 = null, kitMat = null, poles90 = null;
{
  const phone = matchMedia('(pointer: coarse)').matches;
  const W4 = cityGen.world || cityGen.isWorld || NEW_CITY; if (W4) { vend4 = await loadVend4(import.meta.url).catch(() => null); kitMat = await loadKitAtlas(import.meta.url).then(t => kitMaterial(t, sigU)).catch(() => null); poles90 = q.has("nop90") ? null : await loadPoles(import.meta.url, true).catch(e => (console.warn('p90', e), null)); if (poles90) scene.add(poles90.group); }
  city = new CityWorld({ scene, renderer, seed: SEED, gen: cityGen, pool: await poolP, mats: { V: matV, decal: matDecal, far: matFar, farI: q.get('fari') === '0' ? null : matFarI, lod: q.get('lod') === '0' ? null : matLod, sig: sigMat, wire: wireMat, vend4, kit: kitMat, p90: poles90, lace: laceMaterial(LU), grime: W4 && GRIME_ON ? grimeMaterial() : null }, hasFont, treeAtlas: await (W4 ? loadTreesX : loadTrees)(import.meta.url).catch(() => null), props: await loadProps(import.meta.url).catch(() => null), signLow: phone ? 256 : 512, signHigh: phone ? 1024 : 2048, fullIn: qName === 'high' ? 180 : 120, lodK: q.has('lodk') ? +q.get('lodk') : qName === 'high' ? 1 : 0.85, mainLayer: REFLECT_LAYER,
    adopt(ms, props) { for (const m of Object.values(ms)) m.castShadow = m.receiveShadow = false; ms.roof?.layers.set(REFLECT_LAYER); ms.grime?.layers.set(REFLECT_LAYER); for (const n of ['form', 'roof', 'sign', 'furn', 'far', 'lod', 'vend', 'vendA', 'vendB', 'vendC', 'vendD', 'kit']) ms[n]?.layers.enable(SHADOW_LAYER); for (const m of props) m.layers.enable(SHADOW_LAYER); } });
  scene.onBeforeRender = (r, s, c, t) => city.lod?.before(c, Math.max(r.domElement.height, t ? t.height : 0)); // 블록마다 가까운 꼴·먼 꼴(city/blocklod.js). ?lod=0 끄기, ?lodk=거리 배율(0이면 늘 가까운 꼴)
  step('소품·나무'); baked = { tex: city.tex, rect: city.rect, points: 0 };
}

// ── 젖은 바닥 ──
const floor = new WetFloor(renderer, scene, { scale: Qs.refl, vSteps: Qs.vSteps, lightTex: baked.tex, lightRect: baked.rect, city: true, asphalt: q.get('asph') !== '0', side: q.has('side') ? +q.get('side') : 1 });
window.__startStage?.(0.72, 0.8); // 「UI」 처음 화면(2026-12-15): 진행률 단계(ui/start.js)
scene.add(floor.mesh);
LU.tLightW.value = baked.tex; LU.uLightRectW.value.copy(baked.rect); TILE_U.tLampG.value = baked.tex; TILE_U.tLampS.value = city.texS; TILE_U.tGndH.value = city.texG; TILE_U.uLampR.value.copy(baked.rect);
const carsP = loadCars(new URL('./models/', import.meta.url).href, { uSkyZ: LU.uSkyZ, uSkyM: LU.uSkyM, uSkyH: LU.uSkyH }, () => [camera.position.x, -camera.position.z, Math.tan((camera.fov * Math.PI) / 360) / 0.6], camera); carsP.catch(() => {}); // 차 모형은 도시를 만드는 동안 읽는다
const shadeIn = objs => shade({ renderer, camera, scene }, objs); // 셰이더를 미리 맡긴다(fx/prewarm.js)
{ city.floor = floor; step('바닥'); shadeIn(standIns([...floor.materials, floor.paintMat])); shadeIn([farIStand]); await city.init(player.x, player.y, d => shadeIn([...d.objs, d.fm, d.pm])); step('첫 구획'); sunShadow.setRegion(player.x - 230, player.x + 230, -player.y - 230, -player.y + 230); }

// ── 움직임(sim.js): 나·차·행인. 차는 90초 먼저 돌려서 처음부터 거리에 차가 있게 한다(같은 시드면 같은 장면). ?cars=차 시드, ?crowd=행인 시드, ?people=사람 수(기본 72, 최대 72) ──
const sim = new Sim({ city, cityGen, player, seed: TRIP || SEED, carSeed: +q.get('cars') || 5 + TRIP, crowdSeed: +q.get('crowd') || 3 + TRIP, people: q.has('people') ? +q.get('people') : 72, step: stepFromURL(q), fov: camera.fov });
const { W, traffic, crowd, routes, gait } = sim;
const cars = await carsP;
step('차'); window.__startStage?.(0.82, 0.88); // 「UI」 처음 화면(2026-12-15): 진행률 단계(ui/start.js)
const trains = cityGen.world && q.get('train') !== '0' ? new TrainView(cityGen, LU, qName) : null; if (trains) { scene.add(trains.group); trains.setCity(city.ds); traffic.trains = trains.sim; sim.setTrains(trains.sim); trains.sim.clockM = dt => (day.m + dt / 60) % 24; if (LIFE) trains.sim.clockH = dt => day.hourOf((day.m + dt / 60 + 24) % 24); trains.sim.force = q.get('sleeper') === '1'; sim.onRide = on => { if (on) sim.autowalk?.set(false); sound?.setTrain(on ? () => sim.ride.f : null); if (!on) setCovers(city.covers, player.x, player.y); }; } const waiters = trains ? new Waiters(trains.sim, city) : null; /* 승강장에서 기다리는 사람 */ // 열차와 건널목(cars/trainview.js). ?train=0 끄기
const subw = trains && cityGen.sub && q.get('sub') !== '0' ? new SubWorld(cityGen, sim, { scene, quality: qName, View: TrainView, Folk: SubFolk, pool: () => city.pool }) : null; if (subw) { hemi.layers.enable(SUB_LAYER); fill.layers.enable(SUB_LAYER); subw.trains.clockH = trains.sim.clockH; } // 「지하철」 역·굴·열차(sub/world.js). ?sub=0 끄기
const under = { on: false, mask: 0, keep: null }; // 땅 밑을 그리는 중인가(subFrame·subMode)
const buses = cityGen.world && q.get('bus') !== '0' ? new BusView(LU) : null, busq = buses ? new BusStop(traffic, crowd, (x, y) => sim.ground(x, y)) : null; if (buses) scene.add(buses.group); /* 노선버스(cars/bus.js). ?bus=0 끄기 */ if (!buses) traffic.o.noBus = true;
scene.add(cars.group); scene.add(cars.parkedGroup); // 「세워 둔 차」(2026-12-13) 코인파킹의 서 있는 차
const bikeFront = new BikeFront({ scene, sky: { uSkyZ: LU.uSkyZ, uSkyM: LU.uSkyM, uSkyH: LU.uSkyH }, q }); // 「자전거 앞부분」(player/bike.js) 자전거를 탈 때 보이는 앞부분(공개 모델, models/bike_front_출처.txt)
const headMats = [...new Set(cars.parts.filter(p => p.name === 'headlight').map(p => p.im.material))], HEAD0 = new THREE.Color(1.0, 0.93, 0.78);
floor.material.uniforms.uCar.value = cars.lights;
// 「3단계」 빗줄기(약하게, 불빛 앞에서만 보이게). 반사 카메라에는 안 보이는 층에 둔다. 가까운 가로등 48개만.
const NEAR_LAMPS = 48;
const rain = makeRain({ n: Qs.rain, lightTex: baked.tex, lightRect: baked.rect, carLights: cars.lights, lamps: [], maxLamps: NEAR_LAMPS, maxc: MAXC });
rain.mesh.layers.set(REFLECT_LAYER); scene.add(rain.mesh);
// 「3단계」 우산 쓴 행인(반투명 단색 실루엣: 몸은 평면 그림, 우산은 3D). ?alpha=몸 불투명도(기본 0.7, 예오스 결정), ?soft=가장자리 흐림 cm(기본 0.7)
const walkers = await loadWalkers(new URL('./models/walkers.glb', import.meta.url).href, { alpha: q.has('alpha') ? +q.get('alpha') : 0.7, soft: q.has('soft') ? +q.get('soft') / 100 : 0.007, umb: q.get('crowdumb') !== '0' }); // ?crowdumb=0: 행인이 우산 없이 팔을 흔들며 걷는다
scene.add(walkers.group); if (subw) walkers.group.traverse(o => { if (o.layers.mask & 1) o.layers.enable(SUB_LAYER); });
step('행인'); window.__startStage?.(0.88, 0.94); // 「UI」 처음 화면(2026-12-15): 진행률 단계(ui/start.js)
// 그 자리의 구운 바닥 빛(가로등·가게 불빛) 색: 행인 색을 살짝 물들인다
function lightAt(x, y, out) { return city.sample(x, y, out); }
const inLight = (x, y, o) => { o[0] = o[1] = o[2] = 0; }; // 땅 밑: 구운 바닥 빛이 없다
const shoppers = cityGen.world && q.get('shoppers') !== '0' ? new Shoppers(city, crowd) : null; // 시장 좌판 앞의 손님(people/shoppers.js). ?shoppers=0 끄기
function syncWalkers() { sim.tellCrowd(); if (waiters || busq) { const a = waiters ? waiters.at(traffic.t, player.x, player.y, day.clock) : [], b = busq ? busq.at(traffic.t, player.x, player.y, LIFE ? day.clock : 14) : []; crowd.wait = !b.length ? a : a.length ? [...a, ...b] : b; const s9 = shoppers ? shoppers.at(traffic.t, player.x, player.y, LIFE ? day.clock : 16) : []; if (s9.length) crowd.wait = crowd.wait.length ? [...crowd.wait, ...s9] : s9; } walkers.sync(crowd, lightAt, renderer); } // 「육교」 내 높이(다리 위·아래의 사람은 서로 비키지 않는다)
// 「보도 단차」 내 눈높이: 보도에 올라서면 15cm 올라간다(한 걸음에 걸쳐 부드럽게)
const ground = (x, y, yRef) => sim.ground(x, y, yRef); // yRef: 「육교」 내 발 높이(다리 위에 있는지 밑에 있는지)
const terNormal = (x, y, o) => city.normal(x, y, o);
function lift(dt) { const groundY = sim.liftY(dt); COVER.uGy.value = groundY; camera.position.y += groundY; camera.updateMatrixWorld(); mirrorPlane(dt); }
// 「땅 높이」(도로망 3단계) 젖은 바닥의 거울 면을 내가 선 땅의 면으로 옮긴다: 발밑 점을 지나고 그 자리 땅의 기울기를 따른다(기울기는 천천히 따라가게 한다).
// 그래서 내가 선 길의 반사는 맞고, 높이나 기울기가 다른 먼 길과 단 위의 반사는 조금 어긋난다(예오스 승인: 먼저 이 방식으로 해 본다).
const mirN = [0, 1, 0], mirT = [0, 1, 0];
function mirrorPlane(dt) {
  terNormal(player.x, player.y, mirT); const k = dt < 0 ? 1 : Math.min(1, dt * 4);
  for (let i = 0; i < 3; i++) mirN[i] += (mirT[i] - mirN[i]) * k;
  // 「육교」 다리 위에 있을 때는 거울 면을 다리 밑 땅에 둔다(내려다보이는 길의 반사가 맞게)
  const baseY = ground(player.x, player.y);
  floor.pn.set(mirN[0], mirN[1], mirN[2]).normalize(); floor.pp.set(player.x, sim.groundY - baseY > 1.5 || sim.groundY < baseY - 0.2 ? baseY : sim.groundY, -player.y);
}
function syncCars() { cars.reLod(); floor.material.uniforms.uCarN.value = cars.sync(traffic); buses?.sync(traffic, day.s?.lampOn ?? 1, LIFE ? ridersAt(day.clock) : 0.45, camera.position.x, -camera.position.z); setSignals(traffic.t); }
syncCars();
let sound = null;
const home = WORLD && HOMES.list.length ? new HomeHall({ scene, sim, player, gait, camera, LU }) : null; if (home) { home.onCover = () => setCovers(covs(), player.x, player.y); home.onOut = () => gait.reset(player.x, player.y); }
// 「도시」 내 둘레 구획이 바뀌면(20m 넘게 걷거나 구획이 새로 생기면): 부딪히는 것·불빛, 가게 소리, 먼 그림자 범위
let cityJump = null; // 캡처로 멀리 옮겼을 때 차·행인을 다시 까는 일(아래에서 채운다)
const CITY_BUDGET = 5; // 구획을 만드는 데 한 프레임에 쓰는 시간(ms)
const covs = () => (home?.covers.length ? [...home.covers, ...(city.covers || [])] : city.covers); // 우리 집 현관의 처마까지
function cityChanged() {
  sim.syncWorld();
  setCovers(covs(), player.x, player.y); // 비를 막는 지붕(fx/cover.js)
  trains?.setCity(city.ds); cars.setParked(city.parked, [player.x, player.y]);
  lampAt[0] = 1e9; sound?.setShops(W.lights);
  sunShadow.setRegion(player.x - 230, player.x + 230, -player.y - 230, -player.y + 230);
  sim.refreshRoutes();
}
cityJump = () => { if (sim.jump()) syncCars(); };
// 「도로망」 비가 읽는 가로등: 가까운 것만. 20m 넘게 움직이면 다시 고른다
const lampAt = [1e9, 1e9];
// 「방범등」(2026-12-11) 젖은 바닥에 비친 등 줄기: 내 둘레 가로등·방범등 12개(floor.js uLampG). 「도로망」·「도시」만
function lampGlints() { const fu = floor.material.uniforms, a = fu.uLampG.value, L = W.lamps.map(l => [l, (l.a[0] - player.x) ** 2 + (l.a[1] - player.y) ** 2]).sort((p, q) => p[1] - q[1]).slice(0, 12); L.forEach(([l], i) => a.set([l.a[0], l.h + (l.gy || 0), -l.a[1], l.tone ? l.tone + 1 : l.kind === 'bohan' ? 1 : 0], i * 4)); fu.uLampN.value = L.length; }
city.onChange = cityChanged;
function nearLamps() { if (Math.hypot(player.x - lampAt[0], player.y - lampAt[1]) < 20) return; lampAt[0] = player.x; lampAt[1] = player.y; lampGlints(); rain.setLamps(W.lamps.map(l => [l, (l.a[0] - player.x) ** 2 + (l.a[1] - player.y) ** 2]).sort((a, b) => a[1] - b[1]).slice(0, NEAR_LAMPS).map(a => a[0])); }
nearLamps();
// 「날씨」(weather.js, 2026-12-11 예오스: 비가 그치고 다시 온다. 행인은 나올 때의 날씨로 우산을 정한다). ?rain=0~1: 처음 비 세기(확인용)
const weather = new Weather({ seed: TRIP || SEED, raining: !q.has('rain') || +q.get('rain') > 0.5 });
if (q.has('cover')) { weather.set(0, q.has('wet') ? +q.get('wet') : 0); weather.cover = weather.coverTo = +q.get('cover'); weather.sky = weather.cloud = weather.cover > 0.7 ? 0.8 : 0; } // ?cover=0~1 구름이 덮은 몫(확인용)
if (q.has('rain') || q.has('wet')) { weather.set(q.has('rain') ? +q.get('rain') : 0, q.has('wet') ? +q.get('wet') : null); crowd.umbP = weather.umbP; if (crowd.umbP < 1) crowd.reset(); } // 처음부터 그친 날씨면 행인도 처음부터 우산 없이
else if (Number.isFinite(window.__lift?.day) && !q.has('cover')) { weather.onDay = d => { try { localStorage.setItem('dusk.day', d); } catch (e) { /* 저장소 없음 */ } }; weather.follow(window.__lift.day, !!window.__lift.today); crowd.umbP = weather.umbP; if (crowd.umbP < 1) crowd.reset(); } // 방의 텔레비전에서 고른 날(fx/week.js, 2026-12-29)

// ── 후처리: HDR로 그린 뒤 밝은 빛만 번지게 하고, 마지막에 톤 매핑 ──
const composer = new SceneComposer(renderer, Qs.msaa); // MSAA는 장면과 모양을 그리는 단계에만(fx/composer.js)
composer.addPass(new RenderPass(scene, camera));
let gi = null; if ((qName === 'high' && q.get('gi') !== '0') || q.get('gi') === '1') { gi = new GiPass({ camera, fog: scene.fog, amb: floor.material.uniforms.uAmb.value }); composer.addPass(gi); } // 「간접광」(2026-12-23, 예오스: high에 글로벌 일루미네이션) fx/gi.js. ?gi=0 끔
const fogSky = new FogSkyPass({ camera, sky: sky.material.uniforms, fog: scene.fog, ...(REAL ? { glsl: REAL_GLSL, real: true } : {}) }); composer.addPass(fogSky); // 먼 곳 안개를 그 방향의 하늘 색으로(fogsky.js). 월드 끝이 평평한 벽처럼 안 보이게
const flash = new FlashPass(camera); composer.addPass(flash); // 「플래시」 사진을 찍는 순간에만(fx/flash.js)
const dropPass = new RainDropPass({ camera, n: Qs.drops }); dropPass.ms = true; composer.addPass(dropPass); // 굴절 빗방울(raindrops.js). 우산 앞에
let dropsOn = true; // 굴절 빗방울을 그릴지(측정이 끄고 켠다)
const umbPose = { yaw: 0 }, umbPass = new UmbrellaPass({ camera, player: umbPose, quality: qName }); umbPass.ms = true; composer.addPass(umbPass); // 내 투명 우산과 빗방울(umbrella.js)
const lensPass = new LensPass(camera, { high: 110, mid: 48, low: 28 }[qName]); composer.addPass(lensPass); // 미스트 필터와 조리개. 꺼져 있으면 건너뛴다
const flare = new WalkFlare({ gain: q.has('flare') ? Math.max(0, +q.get('flare') || 0) : 1 }); composer.addPass(flare); // 「플레어」(2026-12-15, 예오스) 가로등·전조등이 화면에 들어올 때만(fx/flare.js). 빛이 없으면 건너뛴다. ?flare=0 끔, 1 기본, 2면 두 배
// 「렌즈에 맺힌 빗방울」(fx/lensdrops.js)은 빼 두었다(2026-12-16, 예오스: 일단 빼 두고 삭제는 하지 말고, 나중에 다시 넣어 발전시킬 수도 있다). 평소에는 불러오지 않는다. ?lensdrops=1이면 켠다
let lensDrops = null; if (q.get('lensdrops') === '1') import('./fx/lensdrops.js').then(m => { lensDrops = new m.LensDropsPass({ n: { high: 130, mid: 95, low: 60 }[qName] }); composer.insertPass(lensDrops, composer.passes.indexOf(flare) + 1); });
composer.addPass(new SanitizePass({ flag: q.has('nanflag') })); const meter = new MeterPass(); composer.addPass(meter); /* 「노출 자동」 화면의 빛을 잰다(fx/autoexp.js). 자동일 때만 */ // 번짐 앞에서 깨진 값(NaN) 지우기(fx/sanitize.js). 검은 네모
let bloom = null;
if (Qs.bloom) { bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.32, 0.5, 1.15); { const m = bloom.materialHighPassFilter, a = 'luminance( texel.xyz )'; if (m.fragmentShader.includes(a)) { m.fragmentShader = m.fragmentShader.replace(a, 'max( luminance( texel.xyz ), texel.r * 0.55 )'); m.needsUpdate = true; } else console.warn('[번짐] 빨간 불을 못 넣었다'); } composer.addPass(bloom); } // 빨간 불(차 뒷등·신호)도 번지게(2026-12-17, 예오스)
const outPass = new OutputPass(); composer.addPass(outPass);
// 「색감 B」(2026-12-25, 예오스: 건물에 색이 너무 없다 → B로): ACES는 옅은 벽 색의 채도를 반으로 뺐다(화면 채도 가운데값 2.9, 실제 거리 사진 6.1). 낮과 초저녁은 색을 덜 빼는 Neutral(어두워지는 만큼 노출 1.25배), 깊은 밤은 예전 그대로 ACES(나트륨등 벽이 누렇게 뜨고 어두운 데가 물들어서). 시각에 따라 섞는다. 주소 ?tone=aces 는 늘 예전 색
const TONE = q.get('tone') === 'aces' ? 0 : 1, toneK = { value: TONE }, toneAt = h => { const f = (a, b) => { const x = Math.max(0, Math.min(1, (h - a) / (b - a))); return x * x * (3 - 2 * x); }; return TONE * f(4.5, 5.6) * (1 - f(19.5, 20.7)); };
{ const m = outPass.material, a = 'gl_FragColor.rgb = ACESFilmicToneMapping( gl_FragColor.rgb );'; if (m.fragmentShader.includes(a)) { m.uniforms.uToneK = toneK; m.fragmentShader = m.fragmentShader.replace('varying vec2 vUv;', 'varying vec2 vUv;\nuniform float uToneK;').replace(a, 'vec3 tc = gl_FragColor.rgb; gl_FragColor.rgb = mix( ACESFilmicToneMapping( tc ), NeutralToneMapping( tc * 1.25 ), uToneK );'); m.needsUpdate = true; } else console.warn('[색감] OutputPass의 글이 바뀌었다'); }
// 「필름 색」 OutputPass 뒤에 .cube LUT을 씌운다. ?lut=파일이름(luts/ 안, .cube 빼고), ?lutmix=0~1(기본 1). ?lut=가 없으면 이 패스는 꺼져 있다.
const lut = new LutPass(renderer, import.meta.url);
composer.addPass(lut);
const pixel = new PixelPass(camera, renderer); pixel.enabled = q.has('px'); pixel.U.uSize.value = +q.get('px') || 4; if (q.has('pxc')) pixel.U.uLevels.value = +q.get('pxc'); if (q.has('pxo')) pixel.U.uOutline.value = +q.get('pxo'); composer.insertPass(pixel.grab, composer.passes.indexOf(fogSky) + 1); composer.addPass(pixel); // 픽셀아트 시험(fx/pixel.js). 외곽선용 깊이는 안개 패스 바로 뒤에서 따로 적어 둔다(pixel.grab)
const grab = new GrabPass(); composer.insertPass(grab, composer.passes.indexOf(lut)); // 「UI」 3단계: 필름 띠 미리보기용으로 필름을 씌우기 직전 화면을 작게 찍는다. 평소에는 꺼져 있다(ui/filmstrip.js)
const lutReady = q.has('lut') ? lut.set(q.get('lut'), q.has('lutmix') ? +q.get('lutmix') : 1) : Promise.resolve();
function resize() {
  const [w, h] = frameSize(); frameK = h / innerHeight; if (gaitRef) gaitRef.fovK = frameK; // 위아래를 잘랐으면 그만큼 세로 시야각도 좁힌다(전체 화면의 가운데를 잘라 낸 그림)
  renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
  composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); wireMat.setScreenH(h * renderer.getPixelRatio());
  const s = renderer.getDrawingBufferSize(new THREE.Vector2()); floor.setSize(s.x, s.y);
}
addEventListener('resize', resize); resize();

const keys = new Set();
const startEl = document.getElementById('start');
addEventListener('keydown', e => { keys.add(e.code); }); // R(처음 자리로)은 2026-12-18에 뺐다. 예오스: R은 촬영 모드에서 카메라 돌리기(photo/snap.js). 처음 자리는 설정 판에 있다
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
// 포인터 잠금이 막힌 곳(앱 안 브라우저 창, iframe 등)에서는 마우스를 누른 채 끌어서 둘러본다.
let dragLook = false;
let fly = null; // 「자유 시점」(아래에서 만든다)
const lookScale = () => Math.min(1.3, Math.tan((camera.fov * Math.PI) / 360) / 0.6); // 긴 렌즈에서는 천천히 돈다(20mm가 1)
function lock() {
  startEl.style.display = 'none';
  if (document.body.classList.contains('touch')) dragLook = true; // 폰에서는 마우스를 잠그지 않는다
  if (dragLook) return;
  try { const p = renderer.domElement.requestPointerLock(); if (p && p.catch) p.catch(() => { if (!everLocked) dragLook = true; }); } catch (e) { if (!everLocked) dragLook = true; }
}
startEl.addEventListener('click', lock);
view.addEventListener('click', lock);
document.addEventListener('pointerlockchange', () => { if (!dragLook && document.pointerLockElement) startEl.style.display = 'none'; }); // 「UI」 처음 화면(2026-12-15): Esc로 마우스가 풀려도 처음 화면을 다시 띄우지 않는다(Esc는 카메라 들기). 장면을 누르면 다시 걷는다
document.addEventListener('pointerlockerror', () => { if (!everLocked) dragLook = true; });
// 「UI」 고침(2026-12-15 22:50, 예오스가 찾음: 카메라를 든 상태에서 화면을 눌렀는데 카메라 UI가 안 사라졌다): 크롬은 Esc로 푼 직후 1초쯤 다시 잠그기를 막는다.
// 그때 누른 한 번의 실패로 「끌어서 둘러보기」로 영영 바뀌던 것을, 한 번이라도 잠긴 적이 있으면 바꾸지 않게 했다(다시 누르면 잠긴다). 처음부터 잠금이 막힌 창은 그대로 끌어서 둘러보기
let everLocked = false; document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement) everLocked = true; });
addEventListener('mousemove', e => {
  if (!document.pointerLockElement && !(dragLook && e.buttons & 1) && !document.body.classList.contains('glide')) return; // glide: 엘리베이터에서 막 나왔을 때(ui/start.js). 누르기 전에도 둘러본다
  const k = 0.0022 * lookScale(), lim = fly?.on ? 1.55 : 1.4; player.yaw -= e.movementX * k; player.pitch = Math.max(-lim, Math.min(lim, player.pitch - e.movementY * k)); // 자유 시점에서는 거의 바로 아래까지
});
// 확인용 시점 지정(입력 패널이 아니라 주소로만): ?pos=x,y&yaw=도(0=북, 90=동)&pitch=도
if (q.has('pos')) startEl.style.display = 'none';
gaitRef = gait; gait.fovK = frameK;
const lens = new Lens({ pass: lensPass, gait, q, canvas: view, ui: !q.has('pos') && !q.has('lutsheet') && 'lcd' }); lens.meter = meter; lens.env = { day, weather, lut }; lens.apply(); // 화각, 조리개, 미스트 필터(lens.js). 「UI」 2단계(2026-12-15): 예전 판 대신 LCD 판(ui/lcd.js). 5단계(2026-12-15): 폰도
{ // 카메라 판에 「화면 비율」
  const box = document.getElementById('cam');
  if (box) {
    const t = document.createElement('label'); t.textContent = '화면 비율'; box.append(t);
    const bs = [];
    for (let r = 0; r < 2; r++) { const d = document.createElement('div'); for (const [i, [n]] of ASPECTS.entries()) if ((i < 3) === (r === 0)) { const b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.onclick = () => { setAspect(i); b.blur(); }; d.append(b); bs[i] = b; } box.append(d); }
    const draw = () => bs.forEach((b, i) => b.setAttribute('aria-pressed', i === aspectI)); draw(); setAspect.draw = draw;
    // 「픽셀」(2026-12-13, 예오스: 픽셀아트 시험이 좋다, 설정할 수 있게 UI에) 칸 크기·색 단계·외곽선. 주소 ?px가 없으면 저장해 둔 값(fx/pixel.js)
    const PXS = [0, 3, 4, 6, 8], U = pixel.U, PKEY = 'dusk.pixel';
    Object.assign(box.style, { maxHeight: 'calc(100vh - 28px)', overflowY: 'auto' }); // 줄이 늘어 낮은 화면에서 넘치면 판 안에서 내린다
    if (!q.has('px')) try { const sv = JSON.parse(localStorage.getItem(PKEY) || '{}'); if (sv.size) { pixel.enabled = true; U.uSize.value = sv.size; } if (Number.isFinite(sv.lv)) U.uLevels.value = sv.lv; if (Number.isFinite(sv.ol)) U.uOutline.value = sv.ol; } catch (e) { /* 저장소를 못 쓰면 처음 값 */ }
    const save = () => { try { localStorage.setItem(PKEY, JSON.stringify({ size: pixel.enabled ? U.uSize.value : 0, lv: U.uLevels.value, ol: U.uOutline.value })); } catch (e) { /* 이번에만 */ } };
    const pt = document.createElement('label'); pt.textContent = '픽셀'; const pd = document.createElement('div'); box.append(pt, pd);
    const pbs = PXS.map(n => { const b = document.createElement('button'); b.type = 'button'; b.textContent = n ? String(n) : '끔'; b.onclick = () => { pixel.enabled = n > 0; if (n) U.uSize.value = n; pdraw(); save(); b.blur(); }; pd.append(b); return b; });
    const pslide = (name, min, max, step, get, set, text) => { const l = document.createElement('label'), sp = document.createElement('span'), r = document.createElement('input'); r.type = 'range'; r.min = min; r.max = max; r.step = step; l.append(name, sp, r); box.append(l); r.oninput = () => { set(+r.value); sp.textContent = text(+r.value); save(); }; r.value = get(); sp.textContent = text(get()); return r; };
    pslide('색 단계', 3, 16, 1, () => U.uLevels.value, x => { U.uLevels.value = x; }, x => String(x));
    pslide('외곽선', 0, 100, 5, () => Math.round(U.uOutline.value * 100), x => { U.uOutline.value = x / 100; }, x => x + '%');
    const pdraw = () => pbs.forEach((b, i) => b.setAttribute('aria-pressed', pixel.enabled ? PXS[i] === U.uSize.value : i === 0)); pdraw();
  }
}
// 「전체 화면」(2026-12-13, 예오스: 전체화면으로 보기 버튼). PC는 카메라 판 옆 버튼과 V 키. 폰은 설정 판의 「전체 화면」(「UI」 5단계부터 ui/panels.js).
// 브라우저가 막은 창(권한 없는 iframe)에서는 버튼에 안 된다고 2초 적는다. 위치·글자·키는 Claude가 정했다
if (!document.body.classList.contains('touch') && !q.has('pos') && !q.has('lutsheet')) {
  const b = Object.assign(document.createElement('button'), { type: 'button', id: 'fsBtn', textContent: '전체 화면' });
  b.style.cssText = 'position:fixed;left:452px;top:14px;z-index:12;padding:8px 12px;border:0;border-radius:10px;background:rgba(16,24,48,.78);color:#fff;font:inherit;font-size:13px;cursor:pointer'; // 소리·카메라 판 옆. 다른 판처럼 마우스가 잠긴 동안은 숨긴다
  const show = () => { b.hidden = !!document.pointerLockElement; }; document.addEventListener('pointerlockchange', show); show();
  const draw = () => { const on = !!document.fullscreenElement; b.textContent = on ? '전체 화면 끄기' : '전체 화면'; b.setAttribute('aria-pressed', on); };
  const fail = () => { b.textContent = '이 창에서는 안 된다'; setTimeout(draw, 2000); };
  const toggle = () => { try { const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); if (p && p.then) p.then(draw, fail); } catch (e) { fail(); } b.blur(); };
  b.onclick = toggle; document.addEventListener('fullscreenchange', draw); draw(); document.body.append(b);
  addEventListener('keydown', e => { if (e.code === 'KeyV' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) toggle(); });
}
function setAspect(i) { aspectI = i; try { localStorage.setItem(AKEY, ASPECTS[i][0]); } catch (e) { /* 저장 못 해도 이번에는 된다 */ } resize(); setAspect.draw?.(); }
gait.frame(0, () => ({ f: 0, s: 0, run: false, yaw: player.yaw }), player);

// ── 소리(sound.js) ──
sound = q.has('pos') || q.has('lutsheet') || q.get('sound') === '0' ? null : new StreetSound({ base: import.meta.url, lights: W.lights, traffic, signal: () => signalAt(traffic.t), junction: (x, y) => traffic.nearSig(x, y), late: cityGen?.nearStation, panel: false }); if (sound) { sound.trains = trains; sound.env = { city, gen: cityGen, weather, day, sim }; } // 「UI」 4단계: PC는 소리 판(ui/panels.js). 5단계: 폰도

const umbrella = new UmbrellaSwitch({ pass: umbPass, q, sound }); if (weather.q) umbrella.weather(weather.w, 99); // 마른 날로 나오면 접고 나온다
umbPass.player = player;

// ── 그리기 ──
const statsEl = document.getElementById('stats'); if (q.has('stats')) statsEl.hidden = false;
const touch = new Touch({ canvas: view, startEl, statsEl, player, start: START, gait, quality: qName, lookScale, bar: q.has('pos') || q.has('lutsheet') }); // 손가락 조작(touch.js). 「UI」 5단계: 예전 글자 막대 대신 아이콘 줄(ui/hud.js)
// 「자동 걷기」(autowalk.js) G 또는 폰 위 막대의 '자동'. 걷기 키나 조이스틱을 쓰면 꺼진다
const autowalk = sim.makeAuto({ keysUsed: () => touch.stick || ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ArrowUp', 'ArrowDown'].some(k => keys.has(k)) }), bikePlanner = sim.bikePlanner;
// 「자전거」(2026-12-12, 예오스: 지금 자전거로 다니고 싶다. 뛰기의 2배, 화면에 안 보이게, 키 하나와 버튼) 도시에서 B 또는 막대의 '자전거'로 타고 내린다. 속도와 흔들림은 gait.js GAIT.bike.
//   육교 위에서는 못 탄다(Claude가 정했다). 「자동 자전거」(2026-12-12, 예오스: 자동일 때는 법대로) 자동과 자전거를 같이 켜면 차도 왼쪽 끝으로 법대로 달린다(autowalk.js BikePlanner). 자동을 켠 채 타고 내리면 그 자리에서 길을 다시 잡는다
const bikeBtn = document.getElementById('tbar') ? Object.assign(document.createElement('button'), { type: 'button', textContent: '자전거' }) : null;
function setBike(v) { if (sim.setBike(v)) bikeBtn?.setAttribute('aria-pressed', v); }
if (bikeBtn) { bikeBtn.setAttribute('aria-pressed', false); bikeBtn.onclick = () => setBike(!sim.hasBike); document.getElementById('tbar').prepend(bikeBtn); }
addEventListener('keydown', e => { if (e.code === 'KeyB' && !cab?.on && !sim.ride?.on && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) setBike(!sim.hasBike); }); // 「자전거 하차」(2026-12-14) 계단길에서는 내려서 끈다(sim.hasBike는 그대로 true). 끄는 중에 B를 누르면 자전거를 놓는다
// 「희귀 장소」 확인용(2026-12-13 밤, 예오스: 가장 가까운 계단길 아래로 순간 이동. 화면 설명 문구는 넣지 않는다) J: 계단길 아래 끝 갈림목에서 계단 쪽을 본다(생성 규칙에서 찾는다: citygen rare)
addEventListener('keydown', e => {
  if (e.code !== 'KeyJ' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (!cityGen.rare) return; // 새 도시에는 희귀 장소 목록이 아직 없다
  let best = null, bd = Infinity; for (const R of [800, 2500, 6000]) { for (const q of cityGen.rare(player.x, player.y, R, ['stairs'])) { const d = Math.hypot(q.low[0] - player.x, q.low[1] - player.y); if (d > 25 && d < bd) { bd = d; best = q; } } if (best) break; } // 25m 안의 것(방금 간 곳)은 건너뛴다: 누를 때마다 다음 계단길로
  if (!best) return;
  const dx = best.high[0] - best.low[0], dy = best.high[1] - best.low[1], l = Math.hypot(dx, dy);
  Object.assign(player, { x: best.low[0], y: best.low[1], yaw: Math.atan2(-dx / l, dy / l), pitch: 0.12, up: false });
  if (autowalk.on) { autowalk.planner.reset(); autowalk.fresh = true; }
});
// 「자유 시점」(2026-12-14, 예오스: 개발·확인용, ?dev=1일 때만) ` 키로 켜고 끈다. 끄면 카메라 바로 아래 길·보도에 내려서 걷는다(player/freecam.js)
if (DEV) {
  const fovNow = () => { const f0 = gait.fov0, k = gait.fovK; return k && k !== 1 ? (2 * Math.atan(Math.tan((f0 * Math.PI) / 360) * k) * 180) / Math.PI : f0; };
  const built = (x, y) => { for (let g = 0; g < 400 && city.at(x, y)?.level !== 'full'; g++) city.frame(x, y, 50); }; // 내려설 자리의 구획을 그 자리에서 다 만든다(빨리 날아와 아직 못 만들었으면)
  fly = new FreeCam({ player, keys, fovNow, height: (x, y) => cityGen.height(x, y), eyeZ: () => camera.position.y,
    land(x, y) { const full = (a, b) => city.at(a, b)?.level === 'full'; if (city.pool && !full(x, y)) return null; /* 일꾼이 만드는 중: 다 될 때까지 떠 있는다 */ built(x, y); let p = landSpot(city.netAt(x, y), x, y); if (!full(p[0], p[1])) { if (city.pool) return null; built(p[0], p[1]); p = landSpot(city.netAt(p[0], p[1]), p[0], p[1]); } return p; },
    onEnter() { setBike(false); bikeFront.update(1, { gait, player, camera, groundY: sim.groundY }); traffic.flying = true; }, // 나는 동안 차는 나를 사람으로 보지 않는다(밑의 차가 서지 않게). 내려서면 걷는다
    onLand(x, y) { traffic.flying = false; city.frame(x, y, 0); sim.groundY = sim.ground(x, y); lift(-1); cityJump?.(); lampAt[0] = 1e9; if (autowalk.on) { autowalk.planner.reset(); autowalk.fresh = true; } } });
}
const M = { shTris: 0, firstFrameMs: 0, buildMs: performance.now() - t0, fps: 0, tris: 0, calls: 0, reflTris: 0, reflCalls: 0, quality: qName, lightPoints: baked.points };
let last = performance.now(), acc = 0, frames = 0, fpsT = performance.now();
// 「자전거 WASD」(2026-12-16, 예오스: 자전거가 WASD가 아닌 건 말이 안 된다) 직접 탈 때: W 밟기, S 브레이크, A·D 핸들, Shift 세게 밟기. 폰은 조이스틱 좌우가 핸들. 예전에는 보는 쪽(마우스)으로만 꺾였고 A·D는 안 먹었다.
// 핸들을 꺾으면 보는 방향도 같이 돈다. 마우스는 둘러보기만 한다(가는 방향은 그대로). 옆을 보다가 A·D를 누르면 고개가 앞으로 돌아온다.
// 꺾이는 빠르기는 속도에 따라(옆으로 쏠리는 힘 4.2m/s²까지, 가장 빨라도 1초에 100도), 서 있을 때는 발로 디뎌 1초에 70도. 수치는 Claude가 정했다
let bikeYaw = null, bikeSteer = 0;
function steerBike(dt, inp) {
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), v = gait.v || 0; if (bikeYaw === null) { bikeYaw = v > 0.5 ? Math.atan2(-gait.mdx, gait.mdy) : player.yaw; bikeSteer = 0; }
  bikeSteer += (Math.max(-1, Math.min(1, inp.s)) - bikeSteer) * (1 - Math.exp(-dt / 0.12));
  const turn = -bikeSteer * (v < 0.5 ? 1.22 : Math.min(1.75, 4.2 / v)) * dt; bikeYaw += turn; player.yaw += turn;
  if (Math.abs(inp.s) > 0.2) player.yaw += wrap(bikeYaw - player.yaw) * (1 - Math.exp(-dt * 2.5));
  inp.yaw = bikeYaw;
}
// 「침대차」 눕고 일어날 때 고개를 창 쪽으로 돌린다. 침대 단추는 침대에 앉았을 때만 나온다
let lieT = null, bedBtn = null; function lieDown() { if (!sim.ride?.lie()) return; const o = sim.ride.on, f = sim.ride.f; if (o.lying) { const s = Math.sign(o.lz), d = [-0.45, s], x = f.u[0] * d[0] + f.u[1] * d[1], y = f.u[1] * d[0] - f.u[0] * d[1], yw = -Math.atan2(x, y); lieT = { t: 0, a: player.yaw, da: Math.atan2(Math.sin(yw - player.yaw), Math.cos(yw - player.yaw)), p: player.pitch, dp: 0.1 - player.pitch }; } else lieT = null; }
function lieView(dt) { const b = !!sim.ride?.bed; if (bedBtn && bedBtn.hidden === b) { bedBtn.hidden = !b; bedBtn.style.display = b ? '' : 'none'; } if (!lieT) return; const z = Math.min(1, lieT.t / 1.3), e = k => k * k * (3 - 2 * k), z1 = Math.min(1, (lieT.t += dt) / 1.3); player.yaw += lieT.da * (e(z1) - e(z)); player.pitch += lieT.dp * (e(z1) - e(z)); if (z1 >= 1) lieT = null; }
const lane9 = { k: 1, was: 0, set: false, run: false }; // laneLift(그늘진 좁은 길의 노출)의 지금 값. applyDay를 처음 부르기 전에 있어야 한다
let cab = null; // 「차 안 시점」 window.__dusk 앞에서 만든다(cars/cab.js)
let autoShot = null; // 「자동 촬영」 맨 끝에서 만든다(photo/autoshot.js)
function tick(now) {
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now; if (sizeDirty) { sizeDirty = false; resize(); }
  const f = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0), s = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
  if (keys.has('ArrowLeft')) player.yaw += 1.6 * dt; if (keys.has('ArrowRight')) player.yaw -= 1.6 * dt;
  if (cab?.on) cab.frame(dt); // 「차 안 시점」(2026-12-16)
  else if (fly?.on) { fly.frame(dt); fly.apply(camera, fly.fovNow()); sim.groundY = fly.z - player.h; mirrorPlane(dt); fly.draw(); } // 「자유 시점」 충돌·중력 없이 난다. 자동 산책은 길을 고르지 않고 기다린다(내려선 자리에서 이어 간다)
  else {
    const tv = touch.stick, inp = home?.input() || autowalk?.input(player, dt) || { f: tv ? touch.f : f, s: tv ? touch.s : s, run: tv ? touch.run : keys.has('ShiftLeft') || keys.has('ShiftRight'), yaw: player.yaw };
    if (gait.bike && inp.vt === undefined) steerBike(dt, inp); else bikeYaw = null;
    sim.move(dt, inp); home?.frame(); gait.apply(camera, player); home?.view(camera); { const h = sim.ride?.on && sim.ride.shift(); if (h) { camera.position.x += h[0]; camera.position.z -= h[1]; } lieView(dt); } bikeFront.update(dt, { gait, player, camera, groundY: sim.groundY, ground: (x, y) => sim.ground(x, y, sim.groundY) }); lift(dt);
  }
  subFrame(dt); { const c = subw?.ahead(); city.frame(c ? c[0] : player.x, c ? c[1] : player.y, CITY_BUDGET); } // 지하철을 타고 있으면 다음 역 위의 거리를 짓는다
  nearLamps();
  day.fast = keys.has('KeyT') || !!day.fastLock; weather.update(dt * (day.fast ? 60 : 1), day.s.wSun || 0); applyWeather(); if (weather.q) umbrella.weather(weather.w, dt);
  airNow(); day.update(dt, weather.cloud); day.clouds?.step(); applyDay(); // T를 누르고 있으면 시간이 빨리 흐른다
  sky.position.copy(camera.position); sky.material.uniforms.uEyeY.value = camera.position.y; if (sky.material.uniforms.uEyeH) sky.material.uniforms.uEyeH.value = Math.max(1.6, camera.position.y - city.groundAt(camera.position.x, -camera.position.z)); // 「먼 스카이라인」 밑동 높이(skyline.js), 땅에서 잰 눈높이(sky.js)
  if (LIFE) { const h = day.clock, j = Math.abs(((h - lifeH + 36) % 24) - 12) > 0.5; lifeH = h; if (setHour(h)) city.unlit ||= now; city.relight(player.x, player.y, now); sim.life(h, j); } // j: 시각을 건너뛰었다
  sim.cars(dt); if (under.on) { sim.tellCrowd(); const c = subw.people(dt, day.clock); if (c) walkers.sync(c, inLight, renderer); } else { syncCars(); sim.people(dt); syncWalkers(); } if (trains) trains.hm = day.clockText; if (!under.on) trains?.update(sim.now, player.x, player.y, day.s.lampOn, sim.ride === subw?.ride ? null : sim.ride, dt); if (subw?.under) subw.draw(sim.now, dt); if (sim.ride?.on) setCovers([sim.ride.cover(), ...(covs() || [])], player.x, player.y); // 열차 안에는 비가 안 온다
  if (sound) { if (home) sound.setIndoor(home.deep || 0); camera.updateMatrixWorld(); if (LIFE) sound.clock = day.clock; sound.frame(dt, camera, player, gait); }
  renderer.info.reset();
  drawShadow();
  applyMerge(); streetDraw();
  M.reflTris = renderer.info.render.triangles - sunShadow.tris; M.reflCalls = renderer.info.render.calls - sunShadow.calls; M.shTris = sunShadow.tris;
  if (under.on) flare.enabled = false; else flare.step(dt, { W: sim.W, traffic, sim, day }, camera, lensPass.f);
  if (lensDrops) { lensDrops.mm = 12 / Math.tan((camera.fov * Math.PI) / 360); lensDrops.step(dt, { rain: weather.w, open: umbrella.on || !!sim.ride?.on, v: fly?.on ? 0 : Math.hypot(gait.vx, gait.vy), yaw: player.yaw, pitch: player.pitch }); }
  composer.render(); autoShot?.frame(dt);
  M.tris = renderer.info.render.triangles; M.calls = renderer.info.render.calls;
  if (!M.firstFrameMs) M.firstFrameMs = performance.now();
  frames++;
  if (now - fpsT > 500) { M.fps = (frames * 1000) / (now - fpsT); frames = 0; fpsT = now; }
  acc += dt;
  if (!statsEl.hidden && acc > 0.25 && performance.now() > measuring) {
    acc = 0;
    statsEl.textContent = `${M.fps.toFixed(0)} fps · 품질 ${qName} · 비 ${weather.w.toFixed(2)} 구름 ${weather.cloud.toFixed(2)} 물기 ${weather.wet.toFixed(2)} 웅덩이 ${weather.pool.toFixed(2)} · ${day.clockText}\n삼각형 ${(M.tris / 1000).toFixed(0)}k (반사 ${(M.reflTris / 1000).toFixed(0)}k, 그림자 ${(M.shTris / 1000).toFixed(0)}k) · 호출 ${M.calls} (반사 ${M.reflCalls})\n첫 화면 ${M.firstFrameMs.toFixed(0)}ms · 생성 ${M.buildMs.toFixed(0)}ms\n위치 ${player.x.toFixed(1)}, ${player.y.toFixed(1)}`;
  }

}
step('셰이더 앞'); window.__startStage?.(0.94, 0.98); // 「UI」 처음 화면(2026-12-15): 진행률 단계(ui/start.js)
shadeIn([scene, ...passQuads(composer)]); await shaded(renderer); step('셰이더'); // 나머지 셰이더도 한꺼번에 맡기고, 다 되면 그린다
await lutReady; // ?lut=가 있으면 다 읽은 뒤에 첫 화면을 그린다(필름 색 없는 화면이 먼저 번쩍이지 않게)
// 첫 화면은 기다리지 않고 바로 한 번 그린다(셰이더 컴파일 포함). 창이 숨겨져 있어도 첫 화면 시간을 잴 수 있게.
if (GO) { if (Number.isFinite(GO.z)) sim.groundY = GO.z; /* 육교나 승강장 위 */ if (Number.isFinite(GO.clock)) day.clock = GO.clock; if (Number.isFinite(GO.rain)) weather.set(GO.rain); }
applyWeather(); airNow(); day.update(0, weather.cloud, true); applyDay(); syncWalkers();
gait.apply(camera, player); lift(-1); sky.position.copy(camera.position);
drawShadow(); applyMerge(); floor.material.uniforms.uTime.value = dropPass.time = traffic.t; rain.update(traffic.t, camera.position, floor.material.uniforms.uCarN.value); floor.update(camera, sky); composer.render(); renderer.getContext().finish();
M.firstFrameMs = performance.now(); M.firstFrameFromScript = M.firstFrameMs - t0;
let drawn = 0; // 「프레임 제한」 다음 그림의 기준 시각. 정해진 간격만큼씩 나아가서 평균이 정확히 그 fps가 된다. 화면 주사율이 그 배수가 아니면(144Hz에서 60fps) 1·2프레임씩 번갈아 기다린다. 많이 밀리면(탭 전환) 지금으로 맞춘다
const loop = now => { requestAnimationFrame(loop); if (window.__duskPause) { last = now; return; } { const iv = 1000 / FPS_CAP, e = now - drawn; if (e < iv - 2) return; drawn = e < iv * 3 ? drawn + iv : now; } tick(now); }; // __duskPause: 시험에서 화면 돌기를 멈춘다(시험이 직접 한 걸음씩 진행할 때 둘이 겹치지 않게)
requestAnimationFrame(loop);

// 확인용: 화면 갱신(rAF)과 상관없이 한 프레임을 n번 그려 평균 시간(ms)을 잰다. GPU가 끝날 때까지 기다린다.
function bench(n = 20, noRefl = false) {
  const gl = renderer.getContext(), px = new Uint8Array(4), one = () => { drawShadow(); applyMerge(); floor.material.uniforms.uTime.value = dropPass.time = traffic.t; rain.update(traffic.t, camera.position, floor.material.uniforms.uCarN.value); if (!noRefl) floor.update(camera, sky); composer.render(); };
  one(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const t = performance.now(); for (let i = 0; i < n; i++) one(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  return (performance.now() - t) / n;
}
// GPU 측정(2026-12-11, 예오스: 최적화할 곳을 찾는다). 지금 화면을 그대로 두고, 하나씩 끄면서 한 프레임에 걸리는 시간을 잰다.
// 뺀 만큼이 그것의 비용이다. 결과는 속도 표시 칸에 뜨고 콘솔에도 남는다. 컴퓨터는 P, 폰은 설정의 'GPU 측정'.
// 2026-12-26(성능 점검 5): 먼저 20프레임을 돌려 그래픽카드를 깨우고, 켠 것과 끈 것을 번갈아 다섯 번씩 재서 가운데 값을 쓴다. 전에는 기준을 처음에 한 번만 재서, 깨어나는 동안의 느린 값이 모든 항목에 3~4ms씩 얹혔다.
function measure(n = 6, rounds = 5) {
  const fr = floor.material.uniforms.uRip, cases = [
    ['굴절 빗방울', () => { dropsOn = false; }, () => { dropsOn = true; }],
    ['바닥 파문', () => { fr.value0 = fr.value; fr.value = 0; }, () => { fr.value = fr.value0; }],
    ['불빛 빗줄기', () => { rain.mesh.visible = false; }, () => { rain.mesh.visible = true; }],
    ['바닥 반사', null, null, true],
    ['행인', () => { walkers.group.visible = false; }, () => { walkers.group.visible = true; }],
  ];
  if (sunShadow.on && day.s.wSun > 0) cases.push(['그림자', () => { shadowOn = false; }, () => { shadowOn = true; }]); // 해가 떠 있을 때만
  if (gi?.enabled) cases.push(['간접광(GI)', () => { gi.enabled = false; }, () => { gi.enabled = true; gi.fresh = true; }]);
  if (bloom?.enabled) cases.push(['블룸', () => { bloom.enabled = false; }, () => { bloom.enabled = true; }]);
  if (umbPass.enabled) cases.push(['내 우산', () => { umbPass.enabled = false; }, () => { umbPass.enabled = true; }]);
  if (flare.enabled) cases.push(['플레어', () => { flare.enabled = false; }, () => { flare.enabled = true; }]);
  if (lensDrops?.enabled) cases.push(['렌즈 빗방울', () => { lensDrops.enabled = false; }, () => { lensDrops.enabled = true; }]);
  if (lensPass.enabled) cases.push(['조리개·필터', () => { lensPass.enabled = false; }, () => { lensPass.enabled = true; }]);
  bench(20); const med = a => a.sort((x, y) => x - y)[a.length >> 1], all = [], size = renderer.getDrawingBufferSize(new THREE.Vector2()), lines = [];
  for (const [name, off, on, noRefl] of cases) { const A = [], B = []; for (let r = 0; r < rounds; r++) { A.push(bench(n)); off?.(); B.push(bench(n, noRefl)); on?.(); } all.push(...A); lines.push(`${name} ${(med(A) - med(B)).toFixed(2)}ms`); }
  lines.unshift(`한 프레임 ${med(all).toFixed(1)}ms · ${size.x}×${size.y} · 품질 ${qName}`);
  const text = lines.join('\n'); statsEl.hidden = false; statsEl.textContent = text; measuring = performance.now() + 15000; console.log('[GPU 측정]\n' + text); return text;
}
let measuring = 0;
// 화면 복사 합치기(2026-12-11, 예오스가 켜고 끄며 재 보고 확정: 7.2→5.9ms, 화면 차이 없음). 우산이 켜져 있으면 빗방울을 우산 단계 안에서 그려서 화면 전체 복사를 한 번 줄인다.
function applyMerge() { if (cab?.on || sim.ride?.on || under.on || subw?.zone?.s > 0.4 || home?.inside) { umbPass.enabled = false; under.umb = true; } else if (under.umb) { under.umb = false; umbPass.enabled = umbrella.on; umbPass.pop?.(); } /* 전에는 열차에서 내린 뒤 우산이 돌아오지 않았다(2026-12-28) */ const d = dropsOn && weather.w > 0.001 && !under.on, m = d && umbPass.enabled; dropPass.enabled = d && !m; umbPass.extra = m ? (r, read) => dropPass.draw(r, read) : null; }
// 「날씨」 비 세기를 비·바닥 파문·내 우산·빗소리에, 우산 쓸 확률을 새로 나오는 행인에 건넨다
// 「낮과 밤」 시각에 따른 값을 하늘빛·안개·벽·바닥·비·간판·행인·차에 건넨다(하늘은 daynight.js가 직접 바꾼다)
// 「그림자」 세기: 해가 떠 있는 만큼, 비구름이 낀 만큼 옅게(구름 낀 하늘에서는 또렷한 그림자가 안 생긴다). 0이면 그리지 않는다
/** 그늘이 깊어진 만큼 되돌린다(fx/shade.js shadeGain): [빛이 세진 낮밤 값, 노출에 곱할 배수] */
function skyLit() { const s = day.s, y = s.sunDir.y, g = SHADE.on ? shadeGain(y) : 1, xe = g ** shadeSplit(y), xl = g / xe; return [xl > 1.001 ? { ...s, hemiI: s.hemiI * xl, dirI: s.dirI * xl } : s, xe]; }
function drawShadow(all = false) { if (under.on) return; const [s] = skyLit(); camera.updateMatrixWorld(); if (SHADE.on) { skyIn ||= new Shade(renderer, scene, floor.mesh, SHADOW_LAYER); walkers.U.shade = skyIn; skyIn.update(camera, s, sim.groundY || 0, city.rev, all === true); } poles90?.update(camera, renderer.domElement.height); sunShadow.update(renderer, scene, camera, s.sunDir, shadowOn ? s.sunUp * SHADOW_K : 0, day.fast); }
function airNow() { if (REAL) day.setAir(weather.air(1 - Math.min(1, Math.max(0, day.s.sunDir.y * 3 + 0.3)))); }
/** 「그늘진 좁은 길」(2026-12-29) 낮에 볕이 안 드는 길에 들면 눈이 익듯 조금 더 밝게 본다. 자동 노출은 하늘 한 조각이 밝으면 못 올려서, 그늘이 깊어진 뒤로(fx/shade.js) 좁은 골목이 거의 검었다(가운데 밝기 26 → 13, 거의 검은 몫 12 → 42%).
 *  e: 여기까지의 노출. 화면 가운데 값 × 노출이 0.081 밑이면 그 제곱근만큼, 2.2배까지. 해가 지면 그대로(밤 밝기는 fx/autoexp.js). 그늘을 넣기 전과 같은 가운데 밝기가 되게 맞췄고(조사/2026-12-27_사진과_도시의_차이.md 6절의 원칙) 비 오는 저녁의 골목도 같이 밝아진다. 수는 Claude가 정했다 */
function laneLift(s, e) {
  const now = performance.now(), dt = Math.min(0.1, (now - (lane9.was || now)) / 1000), d = Math.min(1, Math.max(0, s.sunDir.y / 0.1)), m = meter.s; lane9.was = now;
  const want = m && d > 0 && !cab?.on && !sim.ride?.on ? 1 + (Math.min(2.2, Math.max(1, (0.081 / Math.max(1e-4, m.q50 * e)) ** 0.5)) - 1) * d : 1, q = Math.log2(want / lane9.k);
  if (!lane9.set && m) { lane9.set = true; lane9.k = want; } else if (Math.abs(q) > (lane9.run ? 0.02 : 0.1)) { lane9.run = true; lane9.k *= 2 ** (q * (1 - Math.exp(-dt / 1.2))); } else lane9.run = false; return lane9.k; }
function applyDay() {
  const [s, xs] = skyLit(), fu = floor.material.uniforms;
  scene.fog.color.copy(s.fog); if (REAL) scene.fog.near = day.L;
  city.far2.U.uWin.value = s.winOn * s.lampOn; // 「먼 도시」 2차: 아주 먼 구획의 창
  hemi.color.copy(s.hemiS); hemi.groundColor.copy(s.hemiG); hemi.intensity = s.hemiI;
  fill.color.copy(s.dirC); fill.intensity = s.dirI; fill.position.copy(s.dir);
  { const ka = s.hemiI / Math.PI, ks = (s.dirI * (REAL ? s.sunUp : s.wSun) * Math.max(0, s.dir.y)) / Math.PI; fu.uAmb.value.setRGB(s.hemiS.r * ka, s.hemiS.g * ka, s.hemiS.b * ka); fu.uSun.value.setRGB(s.dirC.r * ks, s.dirC.g * ks, s.dirC.b * ks); fu.uSunD.value.copy(s.dir); } // 바닥: 하늘빛 + 낮의 햇빛(「그림자」 햇빛은 그늘에서 빠진다)
  fu.uLightK.value = s.lightK; fu.uCarK.value = s.lampOn; fu.uLampK.value = s.lampOn;
  PROPS_U.uLampOn.value = s.lampOn; // 「소품 모델」 등 머리
  city.applyDay(s); // 자판기 진열창, 나무의 빛
  { const k = day.K ? Math.min(1, day.K / 135) : 0.04 + 0.96 * Math.exp(-Math.max(0, Math.asin(s.sunDir.y)) * 12.5); LU.uDayK.value = k; LU.uFixK.value = k ** 0.3; LU.uDayIn.value.copy(s.hemiS).multiplyScalar(s.hemiI * 0.08 * (1 - k)); } // 「낮의 가게 안」(2026-12-27, 조사/2026-12-27_낮의_가게_안.md): 화면이 눈을 가늘게 뜬 만큼(진짜 하늘의 노출 배율 day.K) 등불도 어두워진다. 해가 질 때부터 뜰 때까지는 1. 한낮 0.04, 흐린 낮 0.07. 0.08 = 유리로 드는 하늘빛(벽이 받는 몫 0.6 × 맞은편에 가린 뒤 0.5 × 유리 0.85 ÷ π)
  LU.uWinOn.value = s.winOn; LU.uWinI.value = s.winI; LU.uLampOn.value = s.lampOn; LU.uWallL.value = TILE_U.uLampW.value = s.wallL;
  const dl = c => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b, dv = Math.min(1, ((0.5 * (dl(s.hemiS) + dl(s.hemiG)) * s.hemiI + 0.4 * dl(s.dirC) * s.dirI) / Math.PI) / 0.69); // 세운 면이 받는 바깥빛(갠 낮 두 시의 하늘빛 0.30 + 볕 0.4 × 0.96을 1로)
  if (vend4) vend4Day(vend4, s, LU.uDayK.value, dv, LU); poles90?.day(s, LU); if (kitMat) kitMat.userData.glow.value = 0.9 + 1.7 * LU.uDayK.value; /* 신호등: 한낮에는 볕 든 흰 벽만큼(전구 렌즈의 휘도 5천~만 cd/㎡에 해당한다고 보고 Claude가 정했다) */ signDay(s, LU.uDayK.value, REAL, LU);
  rain.U.uGain.value = 0.18 * s.lightK; rain.U.uLampI.value = 1.3 * s.lampOn; rain.U.uHead.value = 0.7 * s.lampOn;
  dropPass.U.uBase.value = 0.10 * Math.min(2.2, s.hemiI / 1.25);
  if (lens.v.ea === 1) { const m0 = meter.s; if (m0 && xs !== 1) meter.s = { ...m0, avg: m0.avg * xs, q90: m0.q90 * xs }; meter.step(s); meter.s = m0; } /* 잰 밝기에 xs를 곱해서 보게 한다(안 그러면 두 번 밝힌다) */ const eg = lens.gain * xs * (lens.v.ea === 1 ? laneLift(s, s.exposure * lens.gain * xs) : 1); renderer.toneMappingExposure = s.exposure * eg; /* xs: 그늘이 깊어진 만큼(fx/shade.js) */ if (bloom) { bloom.strength = s.bloomS; bloom.threshold = s.bloomT / Math.max(1, eg) ** 0.5; } // eg: 「노출」(카메라 판). 밝게 찍으면 밝은 곳의 번짐도 일찍 시작한다(자동 촬영과 같은 식)
  toneK.value = toneAt(day.clock); if (subw) subLight(s); walkers.U.sat = (1 - 0.6 * toneK.value) * (1 - 0.65 * (s.moonK || 0)); // 행인 윤곽의 남색이 새 색감에서 새파래진다. 밤에도 덜어 낸다(2026-12-29: 어둡고 누런 밤거리에서 사람만 파랗게 떴다)
  walkers.U.amb = s.walker; walkers.U.lightK = s.lightK; walkers.setDay(s);
  for (const m of headMats) m.color.copy(HEAD0).multiplyScalar(0.9 * (REAL ? dv : 1) + 9.1 * s.lampOn);       // 전조등은 가로등과 같이 켜진다
}
/** 「지하철」 땅 밑에 들면 거리의 것은 안 그리고(층 SUB_LAYER만), 하늘·비·간접광·플레어를 끈다 */
function subFrame(dt) {
  if (!subw) return; if (fly?.on || cab?.on) { if (under.on) subMode(false); subw.passive(); return; } subw.update(dt, 3, LIFE ? day.clock : 12); if (subw.deep !== under.on) subMode(subw.deep); if (under.on && autowalk.on) autowalk.set(false);
  if (subw.zone && subw.zone.s > 6 && !under.on) { const g = sim.groundY, x = player.x, y = player.y; setCovers([[x - 8, y, x + 8, y, 6, g + 2.6], ...(covs() || [])], x, y); under.cov = true; } else if (under.cov) { under.cov = false; setCovers(covs(), player.x, player.y); } }
function subMode(on) {
  under.on = on; if (on) { under.mask = camera.layers.mask; camera.layers.set(SUB_LAYER); under.keep = [!!gi?.enabled, fogSky.enabled]; if (gi) gi.enabled = false; fogSky.enabled = false; } else { camera.layers.mask = under.mask; if (gi) { gi.enabled = under.keep[0]; gi.fresh = true; } fogSky.enabled = under.keep[1]; cityJump?.(); }
  traffic.flying = on || !!sim.ride?.on; if (sound) { sound.trains = on ? subw.view : trains; sound.setUnder?.(on ? 1 : 0); } }
/** 눈이 익는 만큼(subw.k 0 거리 → 1 실내) 노출을 옮긴다. 땅 밑의 밝기는 화면에 나오는 값(밝기 × 노출)으로 정한다: 거리에서 보면 등불이 낮에 어두워지는 만큼(LU.uDayK), 다 내려가면 1 */
function subLight(s) {
  const k = subw.k, e0 = renderer.toneMappingExposure, p0 = LU.uDayK.value * e0, p1 = 1.02 * (lens.v.ea ? 1 : lens.gain), P = p0 ** (1 - k) * p1 ** k, E = under.on ? p1 : e0 * Math.min(6, Math.max(1, p1 / p0)) ** k; CAVE_U.uLamp9.value = P / E; renderer.toneMappingExposure = E; subw.gain(P / E); CAVE_U.uT9.value = sim.now % 1000; toneK.value += (1 - toneK.value) * k; const a = (s.hemiI / Math.PI) * 1.7; { const h = s.hemiS, m = 0.2126 * h.r + 0.7152 * h.g + 0.0722 * h.b; CAVE_U.uSky.value.setRGB(h.r + (m - h.r) * 0.45, h.g + (m - h.g) * 0.45, h.b + (m - h.b) * 0.45).multiplyScalar(a); } // 벽과 바닥에서 되비친 빛이 섞여 하늘보다 덜 푸르다
  if (bloom && k > 0) { bloom.strength += (0.2 - bloom.strength) * k; bloom.threshold += ((1.2 * P) / E - bloom.threshold) * k; }
  if (under.on) { const l = subw.light() * Math.PI; hemi.color.setRGB(1, 1.0, 0.96); hemi.groundColor.setRGB(0.55, 0.53, 0.49); hemi.intensity = l; fill.intensity = 0; walkers.U.amb = 2.0; walkers.U.lightK = 0; } }
/** 거리의 비·바닥(거울)을 한 프레임만큼 */
function streetDraw() { if (under.on) return; floor.material.uniforms.uTime.value = dropPass.time = traffic.t; rain.update(traffic.t, camera.position, floor.material.uniforms.uCarN.value); floor.update(camera, sky); }
function applyWeather() { const w = weather.w * Math.min(1, 0.45 + weather.mm / 6); /* 약한 비와 센 비(2026-12-24) */ rain.setAmount(w); dropPass.setAmount(w); floor.material.uniforms.uRip.value = 3.5 * w; floor.material.uniforms.uWetW.value = weather.wet; floor.material.uniforms.uPoolW.value = weather.pool; if (cityGen.world) { const b = cityGen.C.bank(player.x, player.y); floor.keepMirror = !!city.water || (!!b && b.d < b.half + 160); /* 바다도(2026-12-24: 강만 봐서, 마른 날 바다는 다른 데서 그린 옛 그림을 비췄다) */ } /* 강이 가까우면 마른 날에도 물에 비친다 */ umbPass.rain = w; crowd.umbP = weather.umbP; sound?.setRain(w); if (sound) sound.roadWet = weather.wet; /* 마른 길에서는 젖은 타이어 소리를 줄인다 */ }
addEventListener('keydown', e => { if (e.code === 'KeyP' && !e.repeat) { const was = statsEl.hidden; statsEl.hidden = false; statsEl.textContent = '재는 중… (몇 초 걸린다)'; setTimeout(() => { measure(); if (was) setTimeout(() => { statsEl.hidden = true; }, 15000); }, 50); } });
// 확인용: 정해진 해상도로 한 장 그려 PNG 데이터로 돌려준다(창 크기와 상관없이 전후 비교를 같은 크기로 하려고).
async function capture(view, w = 1280, h = 800) {
  if (view) Object.assign(player, { x: view.x, y: view.y, yaw: (-view.yaw * Math.PI) / 180, pitch: (view.pitch * Math.PI) / 180, up: !!view.up }); // up: 육교 위에 세운다
  await city.settled(player.x, player.y); cityJump?.();
  lampAt[0] = 1e9; nearLamps(); // 옮긴 자리의 등(비 줄기·바닥 반사 줄기)
  applyWeather(); airNow(); day.update(0, weather.cloud); applyDay();
  if (under.on) { const c = subw.people(0, day.clock); if (c) walkers.sync(c, inLight, renderer); } else syncWalkers();
  const pr = renderer.getPixelRatio();
  renderer.setPixelRatio(1); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  composer.setPixelRatio(1); composer.setSize(w, h); floor.setSize(w, h); wireMat.setScreenH(h);
  const fk = gait.fovK; gait.fovK = 1; gait.apply(camera, player, true); gait.fovK = fk; if (fly?.on) fly.apply(camera, camera.fov); /* 공중에서 본 캡처(tools/shots.mjs z) */ if (sim.hasBike) bikeFront.update(0, { gait, player, camera, groundY: sim.groundY, ground: (x, y) => sim.ground(x, y, sim.groundY) }); if (fly?.on) { sim.groundY = fly.z - player.h; camera.updateMatrixWorld(); mirrorPlane(0); } else lift(-1); /* 날 때는 높이가 이미 절대 높이다: 땅 높이를 한 번 더 더해서 높은 땅에서는 그만큼 떠 찍혔다(2026-12-26) */ // 자전거를 갖고 있으면 캡처에도 자전거와 그 눈높이가 나온다(2026-12-14) sky.position.copy(camera.position); // 흔들림·숨·시야각 변화 없이, 화면 비율과 상관없이
  sunShadow.dirty = true; drawShadow(true);
  applyMerge(); streetDraw(); if (!under.on) flare.step(-1, { W: sim.W, traffic, sim, day }, camera, lensPass.f); composer.render();
  const blob = await new Promise(r => renderer.domElement.toBlob(r, 'image/png'));
  renderer.setPixelRatio(pr); resize();
  return blob;
}
/** 필름 색 바꾸기: __dusk.setLut('PORTRA-400-SRGB', 0.8). 이름이 비면 원래 색. */
const setLut = (name, mix = 1) => lut.set(name, mix);
if (!q.has('pos') && !q.has('lutsheet')) lutPicker({ set: setLut, base: import.meta.url, q, preload: n => lut.load(n), strip: api => new (document.body.classList.contains('touch') ? FilmReel : FilmStrip)({ renderer, lut, grab, ...api }) }); // 화면에서 필름 고르기(시점을 정해 여는 캡처 때는 안 보인다)
// 「UI」 1단계(2026-12-15, 기획 md 15장): 걷는 중 필름 테두리 글자 한 줄, 오른쪽 위 아이콘, UI 숨김(H). 캡처 때는 안 만든다(ui/hud.js)
const hud = !q.has('pos') && !q.has('lutsheet') ? new Hud({ lut, lensMM: () => MM[lens.v.mm], aspect: () => (aspectI ? ASPECTS[aspectI][0] : ''), autowalk, sim, setBike, umbrella, sound, base: import.meta.url }) : null;
// 「UI」 2단계(2026-12-15, 기획 md 15장 LCD 3): PC 카메라 판. 화각·조리개·초점·AF·보케·미스트·크로스·화면 비율·픽셀을 칸과 드롭다운으로(ui/lcd.js). 5단계: 폰도(카메라 아이콘으로 연다)
const lcd = hud ? new Lcd({ flash, guide: new Guide(), lens, pixel, q, aspects: ASPECTS, aspect: () => aspectI, setAspect, film: () => hud.film, base: import.meta.url }) : null;
// 「UI」 4단계(2026-12-15, 기획 md 15장): PC 소리 판(전체 + 묶음, 묶음을 누르면 채널)·설정 판(화질·흔들림·시간 빨리·전체 화면·처음 자리). 오른쪽 위 소리·톱니바퀴 아이콘으로 연다(ui/panels.js)
if (lcd) { const sp = sound ? new SoundPanel({ sound, hud }) : null; new OptPanel({ hud, gait, q, day, player, START, quality: qName, before: hud.b.hide, sound: sp }); linkCam(hud, view); new CamRaise({ view }); } // 「UI」 카메라 들기·내리기: Esc(폰은 카메라 아이콘)로 들고 내릴 때 움직임(ui/camraise.js)
// 확인용: ?lutsheet로 열면 luts/list.json의 모든 필름을 같은 시점 세 곳에서 찍은 비교 그림(필름비교.jpg)을 내려받는다(목록 만들기: node prototype/tools/lut_list.js)
if (q.has('lutsheet')) lutSheet({ lut, capture, base: import.meta.url }).then(({ blob }) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = '필름비교.jpg'; a.click(); }, e => console.warn('[LUT] 비교 그림을 만들지 못했다:', e.message));
if (!q.has('pos') && !q.has('lutsheet')) cab = new Cab({ hud, scene, camera, composer, umbPass, player, sim, traffic, city, weather, day, gait, sound, cars, lens: lensPass, umbrella, autowalk, setBike, lift, quality: qName, skyMesh: sky, rain: rain.mesh, sky: { uSkyZ: LU.uSkyZ, uSkyM: LU.uSkyM, uSkyH: LU.uSkyH }, fly, base: import.meta.url });
const homeward = cab ? new Homeward({ hud, cab, player, sim, traffic, sound, fly, under }) : null; // 「집으로」 택시(2026-12-29)
if (SMALL_ON) { addEventListener('pagehide', () => { try { city.pool?.w?.terminate(); renderer.forceContextLoss(); } catch (e) { /* 이미 없어짐 */ } }); addEventListener('pageshow', e => { if (e.persisted) window.__dusk.stay(); }); } // 폰: 집으로 돌아가면 거리의 메모리를 놓아준다(방과 겹치지 않게). 뒤로 오면 서 있던 자리에서 다시 연다(2026-12-29)
if (cab) { cab.onLie = lieDown; bedBtn = hud?.addIcon('눕기', 'bed', lieDown, hud.b.snd); if (bedBtn) { bedBtn.hidden = true; bedBtn.style.display = 'none'; } } else addEventListener('keydown', e => { if (e.code === 'KeyC' && !e.repeat) lieDown(); }); // 「침대차」 C
step('끝'); window.__dusk = { home, get skyIn() { return skyIn; }, steps, lieDown, buses, busq, trains, subw, under, subFrame, gi, weather, flash, cab, homeward, flare, fullFrame, photoFrame, flareSnap: f => flare.step(-1, { W: sim.W, traffic, sim, day }, camera, f), get lensDrops() { return lensDrops; }, hud, lcd, fly, pixel, fogSky, sim, setBike, bikeFront, bikePlanner, lift, get groundY() { return sim.groundY; }, city, cityGen, START, SEED, TRIP, travel: reopen, stay: () => reopen({ seed: SEED, trip: TRIP, x: player.x, y: player.y, yaw: player.yaw, pitch: player.pitch, clock: day.clock, rain: weather.w }), refreshRoutes: () => sim.refreshRoutes(), player, M, sunShadow, drawShadow, SUNNY, day, applyDay, autowalk, W, weather, applyWeather, measure, dropPass, umbrella, lens, sound, rooms, setLut, lut, lutSheet: (opt) => lutSheet({ lut, capture, base: import.meta.url }, opt), gait, crowd, walkers, routes, syncWalkers, rain, traffic, cars, syncCars, signalAt, capture, bench, tick, keys, collide: (x, y, r) => sim.collide(x, y, r), composer, M, player, floor, renderer, scene, camera, bloom, LU, hemi, fill, sky, baked };
// 「자동 촬영」(2026-12-15, 16일부터 늘 켜짐. ?photo=0이면 끔): 자동 산책 중 무작위 간격으로 찍는다(간격은 ?photo=3,6초). K로 모아 보기(photo/autoshot.js)
if (photoOn(q)) import('./photo/autoshot.js').then(m => { autoShot = window.__dusk.autoShot = new m.AutoShot({ canvas: renderer.domElement, range: q.get('photo') || '1', active: () => (autowalk.on || cab?.on) && !fly?.on && !document.body.classList.contains('prestart'), meta: () => ({ x: player.x, y: player.y, h: camera.position.y, yaw: player.yaw, pitch: player.pitch, clock: day.clock, rain: weather.w, film: lut.enabled ? lut.name : null, mm: MM[lens.v.mm], bike: sim.hasBike }) }); if (GO?.photo) autoShot.visit({ ...GO.photo, seed: SEED }); }, e => console.warn('[자동 촬영] 불러오지 못했다:', e.message));
// 그래픽이 끊겼다 돌아오면(드라이버가 죽거나 절전) 그 자리로 다시 연다: 정점 배열은 올린 뒤에 버려서(city/pack.js) 다시 올릴 것이 없다. 1분 안에 또 끊기면 그대로 둔다
renderer.domElement.addEventListener('webglcontextrestored', () => { let t = 0; try { t = +sessionStorage.getItem('dusk.lost') || 0; sessionStorage.setItem('dusk.lost', Date.now()); } catch (e) { /* 저장소를 못 쓰면 그냥 연다 */ } if (Date.now() - t > 60000) window.__dusk.stay(); });
console.log('dusk build', M.buildMs.toFixed(0), 'ms', city.stats);
const fitNow = () => { if (qPicked || q.has('pos')) return; M.fit = fitQuality({ phone: PHONE9, name: qName, bench, gi, scale: k => { if (k !== undefined) { dprK = k; renderer.setPixelRatio(dprNow()); resize(); } return dprK; } }); keepQuality(renderer, M.fit.q); if (M.fit.ms.length > 1) console.log('[화질] 이 그래픽카드에 맞췄다', JSON.stringify(M.fit)); }; // 약한 그래픽카드(2026-12-29) fx/fitquality.js
prewarm({ renderer, scene, camera, composer, ready: fitNow, extra: [city.props, city.treeAtlas, vend4, kitMat] }).then(r => { M.prewarm = r; }, e => console.warn('[미리 올리기]', e.message)); // 셰이더와 그림을 미리: 처음 화면이 덮고 있는 동안
