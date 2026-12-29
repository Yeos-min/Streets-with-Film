// 도시를 만드는 일(2026-12-26, 웹 워커). 일꾼(worker.js)과 시험(tools)이 같이 쓴다. 화면·메시는 모른다: 자료만 만들어 돌려준다(메시는 화면 쪽 finish.js·farcity.js·tallview.js).
import { stationData } from '../sub/station.js';
import { CITY } from './citygen.js';
import { mainV } from './mainv.js';
import { rawSteps, wireForm } from './district.js';
import { rawFarFar } from './farcity.js';
import { buffersOf } from './pack.js';
import { tallData } from './tallview.js';
import { RoadGraph, sliceView } from '../cars/roadgraph.js';
import { bakeSteps } from '../fx/acclight.js';
import THREE from '../../src/three.js';

/** 구획 하나를 만드는 데 넘기는 값(화면 쪽 city.js와 같아야 같은 도시가 나온다) */
export const districtOpt = (gen, seed, i, j, level, sp) => ({ seed: seed * 7919 + i * 131 + j * 977, spec: sp, height: gen.height, own: sp.own, terR: CITY.R, far: level === 'far', parks: 1, mainV, o: [(i + 0.5) * CITY.S, -(j + 0.5) * CITY.S] });

/** has = { mats: 있는 재질들의 이름표, trees, props }: 화면 쪽에 그 모형이 있을 때만 자리를 만든다 */
export function makeBuilder({ gen, seed, has }) {
  const roads = new RoadGraph(gen);
  const kinds = {
    /** 구획 하나. level = 'full' | 'far' | 'far2' */
    *build({ i, j, level }) {
      if (level === 'far2') { const raw = yield* rawFarFar(gen, i, j, seed, !!has.mats?.farI); return { r: raw, bufs: [...buffersOf(raw)] }; }
      const sp = gen.district(i, j); yield 'district';
      return wireForm(yield* rawSteps({ ...districtOpt(gen, seed, i, j, level, sp), mats: has.mats, treeAtlas: has.trees, props: has.props }));
    },
    /** 차가 다니는 길과 건널목: 1km 칸 하나와 그 둘레 */
    *view({ i, j }) { const x = (i + 0.5) * CELL, y = (j + 0.5) * CELL, v = roads.at(x, y); yield 'view'; return { r: sliceView(v, gen, i, j), bufs: [] }; },
    /** 구획 한 칸의 바닥 불빛 그림(city.js bake) */
    *bake({ pts, x0, y0, n, tex, shade }) { const H = yield* bakeSteps(pts, x0, y0, n, tex, THREE.DataUtils.toHalfFloat, shade, gen.height); return { r: H, bufs: [H.buffer] }; },
    /** 지하철역 하나(sub/station.js) */
    *sub({ st }) { const r = yield* stationData(gen.sub.st[st], gen.C.hu), bufs = []; for (const q of [r.cave, r.boards, ...r.come]) for (const k in q) bufs.push(q[k].buffer); return { r, bufs }; },
    /** 철탑·송전선·전망대 */
    *tall({ x, y }) { const r = tallData(gen, x, y); return { r, bufs: [...buffersOf(r)] }; },
  };
  return { run: job => kinds[job.kind](job), graphs: () => (gen.graphs ? gen.graphs() : 0) };
}
/** 길 보기 한 칸의 크기(m) */
export const CELL = 1000;
