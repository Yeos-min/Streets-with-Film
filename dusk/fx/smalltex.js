// 폰의 그림 크기(2026-12-29, 예오스 「모바일에서 근데 이거 다 돌아갈라나」). 폰 크기로 흉내 내 재니 그래픽 메모리가 650~730MB였고 그 가운데 그림이 470~530MB였다(재는 화면: tools/phonemem.html).
// 손가락 기기에서는 큰 그림판을 가로세로 반인 사본(dusk/small/, tools/half_tex.py가 만든다)으로 읽고, 화면에서 그리는 간판 그림판도 반으로 그린다. 그림 하나가 쓰는 메모리가 4분의 1이 된다.
// 줄인 그림은 그래픽카드가 멀리서 쓰는 작은 그림과 같아서, 바로 앞에서만 조금 부드럽게 보인다.
// 확인용 주소: ?small=1 PC에서도 작은 그림, ?small=0 폰에서도 큰 그림. 일꾼(web worker)도 이 파일을 읽으므로 three를 부르지 않는다
import { SMALL } from '../small/list.js';
const pick = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('small');
export const SMALL_ON = pick ? pick !== '0' : typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
/** 화면에서 그리는 그림판(간판·표지)의 배율 */
export const SHEET_K = SMALL_ON ? 0.5 : 1;
const ROOT = new URL('../', import.meta.url).href;
/** three의 읽는 도구들이 주소를 바꿔 읽게 하는 줄(main.js가 THREE.DefaultLoadingManager.setURLModifier로 건다) */
export const smallURL = u => { if (!u.startsWith(ROOT)) return u; const f = u.slice(ROOT.length).split('?')[0]; return SMALL[f] ? ROOT + 'small/' + f : u; };
/** 캔버스를 배율만큼 작게 잡고, 그리는 쪽은 처음 크기 그대로 그리게 한다 */
export function sheetCanvas(w, h) { const cv = document.createElement('canvas'); cv.width = Math.round(w * SHEET_K); cv.height = Math.round(h * SHEET_K); const g = cv.getContext && cv.getContext('2d'); if (g && SHEET_K !== 1) g.scale(cv.width / w, cv.height / h); return [cv, g]; }
