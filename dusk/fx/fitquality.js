// 약한 그래픽카드에 화질을 맞춘다(2026-12-29, claude.ai의 Claude. 지인들이 여러 컴퓨터에서 열어 볼 것이라서). 설정 판에서 화질을 직접 고른 사람에게는 아무것도 하지 않는다.
//   ① 열 때: 지난번에 이 컴퓨터에서 잰 값이 있으면 그것으로, 없으면 그래픽카드 이름으로 low·mid·high를 고른다.
//   ② 셰이더가 다 짜인 뒤(엘리베이터가 내려가는 동안): 한 장을 실제로 몇 번 그려 재고, 느리면 간접광을 끄고 그림을 작게 그린다. 잰 값은 적어 두었다가 다음에 열 때 쓴다.
//   기준(Claude가 정했다): PC는 한 장 15ms(초당 60장에 조금 남는 만큼), 폰은 26ms(초당 30장)
const KEY = 'dusk.autoq', NAMES = ['low', 'mid', 'high'];
const WEAK = /SwiftShader|llvmpipe|Basic Render|Intel.*\bU?HD Graphics|Mali-(?:4|T|G3|G5)|Adreno.*\b[3-5]\d\d\b/i, SOFT = /Intel.*\bIris|Radeon(?:\(TM\))? (?:Vega \d+ )?Graphics|GeForce (?:MX|GT |GTX? ?(?:6|7|9)\d\d)|Mali|Adreno|PowerVR/i;
/** 그래픽카드 이름(브라우저가 알려 주면) */
export function gpuName(renderer) { try { const gl = renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); return String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || ''); } catch (e) { return ''; } }
export function guessQuality(renderer, phone) {
  const g = gpuName(renderer); try { const o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (o && o.gpu === g && NAMES.includes(o.q)) return o.q; } catch (e) { /* 저장소를 못 쓰면 이름으로 */ }
  return WEAK.test(g) ? 'low' : SOFT.test(g) || phone ? 'mid' : 'high';
}
/** bench(n): n장을 그려 평균 ms. scale(k): 그림 크기(1이 제 크기)를 읽거나 바꾼다 → { q 다음에 쓸 화질, ms 잰 값들, scale } */
export function fitQuality({ phone, name, bench, gi, scale }) {
  const goal = phone ? 26 : 15, slow = goal * 1.25, ms = [], run = () => { const a = bench(1); const t = a > 200 ? a : bench(4); ms.push(+t.toFixed(1)); return t; }; bench(1);
  const t0 = run(); let t = t0; if (t > slow && gi?.enabled) { gi.enabled = false; t = run(); }
  if (t > slow) { const was = t, k = Math.max(0.55, Math.min(1, Math.sqrt(goal / t))); scale(k); t = run(); if (t > was * 0.92) { scale(1); t = was; } /* 그림 크기 탓이 아니다(계산이 느린 컴퓨터): 흐리게만 되니 되돌린다 */ }
  const i = NAMES.indexOf(name), r = t0 / goal; const next = name === 'high' ? (r > 3 ? 'low' : r > 1.7 ? 'mid' : 'high') : name === 'mid' ? (r > 2 ? 'low' : r < 0.5 && !phone ? 'high' : 'mid') : r < 0.33 ? 'mid' : 'low';
  return { q: NAMES[Math.max(0, NAMES.indexOf(next))] || NAMES[i], ms, scale: +scale().toFixed(2) };
}
/** 잰 값을 적어 둔다 */
export function keepQuality(renderer, q) { try { localStorage.setItem(KEY, JSON.stringify({ gpu: gpuName(renderer), q })); } catch (e) { /* 저장소 없음 */ } }
