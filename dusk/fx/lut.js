// 필름 색(LUT): 톤 매핑과 sRGB 변환이 끝난 화면(OutputPass 뒤)에 .cube 3D LUT을 씌운다(작업명세_초저녁거리.md "필름 색").
// - 그래서 Rec.709(sRGB) 입력용 .cube만 맞다. 로그 입력용이라고 적힌 파일은 씌우되 콘솔에 알린다.
// - 읽기는 직접 한다(three.js LUTCubeLoader는 기본이 8비트라 하늘에 띠가 생길 수 있다). 값은 half float 3D 텍스처로 올리고 선형 보간한다.
//   half float은 WebGL2에서 늘 선형 보간이 되어 폰에서도 쓸 수 있다(float32는 확장이 있어야 한다).
// - 1D LUT, 깨진 파일, 없는 파일은 원래 색으로 두고 콘솔에 이유를 적는다.
// - 바꿀 때: 새 파일은 백그라운드 작업자(Worker)에서 읽고, 다 읽은 뒤에 한 번에 바꾼다(화면이 멈추거나 검게 번쩍이지 않게). 한 번 읽은 것은 기억해 둔다.
// 세부 값(디더 세기 등)은 Claude가 정한 것(예오스 결정 아님).
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const LOG_RE = /\b(log[\s_-]?c\d?|s[\s_-]?log\d?|cineon|log3g1[02]|v[\s_-]?log|c[\s_-]?log\d?|f[\s_-]?log\d?|n[\s_-]?log|d[\s_-]?log|l[\s_-]?log|acescct?|redlog\w*|log)\b/i;

// .cube 읽기(Worker 안에서 돈다). 결과: { ok, why, title, n, dmin, dmax, half(Uint16Array RGBA), logHint }
function parseCube(text) {
  const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
  const toHalf = v => { f32[0] = v; const x = u32[0], s = (x >>> 16) & 0x8000; let e = ((x >>> 23) & 0xff) - 112; const m = x & 0x7fffff;
    if (((x >>> 23) & 0xff) === 0xff) return s | 0x7c00 | (m ? 0x200 : 0);
    if (e <= 0) { if (e < -10) return s; const mm = (m | 0x800000) >> (1 - e); return s | ((mm + 0x1000) >> 13); }
    if (e >= 31) return s | 0x7c00;
    return s | ((e << 10) + ((m + 0x1000) >> 13)); };
  let n = 0, title = '', dmin = [0, 0, 0], dmax = [1, 1, 1], oneD = 0, comments = '';
  const vals = []; let bad = 0, lineNo = 0;
  for (const raw of text.split(/\r\n|\r|\n/)) {
    lineNo++;
    const line = raw.trim(); if (!line) continue;
    if (line[0] === '#') { comments += line + '\n'; continue; }
    const p = line.split(/\s+/), k = p[0].toUpperCase();
    if (k === 'TITLE') { title = line.slice(5).trim().replace(/^"|"$/g, ''); continue; }
    if (k === 'LUT_3D_SIZE') { n = parseInt(p[1], 10); continue; }
    if (k === 'LUT_1D_SIZE') { oneD = parseInt(p[1], 10); continue; }
    if (k === 'DOMAIN_MIN') { dmin = p.slice(1, 4).map(Number); continue; }
    if (k === 'DOMAIN_MAX') { dmax = p.slice(1, 4).map(Number); continue; }
    if (k === 'LUT_3D_INPUT_RANGE') { const a = +p[1], b = +p[2]; dmin = [a, a, a]; dmax = [b, b, b]; continue; }
    if (k === 'LUT_1D_INPUT_RANGE') continue;
    if (/^[A-Z_]+$/.test(k)) continue; // 모르는 머리글은 넘어간다
    if (p.length < 3) { bad = bad || lineNo; continue; }
    const r = +p[0], g = +p[1], b = +p[2];
    if (!isFinite(r) || !isFinite(g) || !isFinite(b)) { bad = bad || lineNo; continue; }
    vals.push(r, g, b);
  }
  const logHint = LOG_RE.test(title + '\n' + comments.replace(/catalog|blog|logo/gi, '')) && !/sRGB\s*(to|->|→)\s*sRGB|Input:\s*sRGB|Rec\.?\s*709\s*(to|->)/i.test(title + '\n' + comments);
  if (oneD && !n) return { ok: false, why: `1D LUT이다(LUT_1D_SIZE ${oneD}). 3D LUT만 쓴다.` };
  if (oneD && n) return { ok: false, why: '1D와 3D가 같이 든 파일이다(1D 셰이퍼). 지원하지 않는다.' };
  if (!(n >= 2 && n <= 256)) return { ok: false, why: `LUT_3D_SIZE가 없거나 이상하다(${n}).` };
  if (bad) return { ok: false, why: `${bad}번째 줄의 숫자를 읽을 수 없다.` };
  if (vals.length !== n * n * n * 3) return { ok: false, why: `값이 ${vals.length / 3}줄인데 ${n}³ = ${n * n * n}줄이어야 한다.` };
  if (dmin.some(v => !isFinite(v)) || dmax.some(v => !isFinite(v)) || dmax.some((v, i) => v <= dmin[i])) return { ok: false, why: `DOMAIN_MIN/MAX가 이상하다(${dmin} / ${dmax}).` };
  const half = new Uint16Array(n * n * n * 4);
  for (let i = 0, j = 0; i < vals.length; i += 3, j += 4) { half[j] = toHalf(vals[i]); half[j + 1] = toHalf(vals[i + 1]); half[j + 2] = toHalf(vals[i + 2]); half[j + 3] = 0x3c00; }
  return { ok: true, title, n, dmin, dmax, half, logHint };
}

// 「필름 빨리 바꾸기」(2026-12-12, 피드백: 필름이 늦게 바뀌어 바뀐 건지 모르겠다) 이진 사본(luts/bin/이름.bin, prototype/tools/lut_bin.js가 만든다)을 푼다(Worker 안에서 돈다).
// 사본은 90KB쯤(.cube는 1.2MB쯤). 값은 16비트(차이 0.00001 미만)이고 이웃 칸에서 미루어 본 값과의 차이를 gzip으로 누른 것이다. 결과는 parseCube와 같은 모양
async function decodeBin(buf) {
  let raw; try { raw = new Uint8Array(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); } catch (e) { return { ok: false, why: '이진 사본을 풀지 못했다: ' + e.message }; }
  const dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  if (raw.length < 56 || String.fromCharCode(raw[0], raw[1], raw[2], raw[3]) !== 'DLT1') return { ok: false, why: '이진 사본이 아니다.' };
  const n = dv.getUint32(4, true), N = n * n * n, tl = dv.getUint32(52, true), off = 56 + Math.ceil(tl / 4) * 4;
  if (!(n >= 2 && n <= 256) || raw.length !== off + N * 6) return { ok: false, why: '이진 사본의 크기가 맞지 않는다.' };
  const dmin = [0, 1, 2].map(i => dv.getFloat32(8 + i * 4, true)), dmax = [0, 1, 2].map(i => dv.getFloat32(20 + i * 4, true)), lo = dv.getFloat64(32, true), hi = dv.getFloat64(40, true);
  const title = new TextDecoder().decode(raw.subarray(56, 56 + tl)), logHint = !!(dv.getUint32(48, true) & 1);
  const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
  const toHalf = v => { f32[0] = v; const x = u32[0], s = (x >>> 16) & 0x8000; let e = ((x >>> 23) & 0xff) - 112; const m = x & 0x7fffff;
    if (e <= 0) { if (e < -10) return s; const mm = (m | 0x800000) >> (1 - e); return s | ((mm + 0x1000) >> 13); }
    if (e >= 31) return s | 0x7c00;
    return s | ((e << 10) + ((m + 0x1000) >> 13)); };
  const half = new Uint16Array(N * 4), q = new Uint16Array(N), k = (hi - lo) / 65535, n2 = n * n;
  for (let c = 0; c < 3; c++) {
    const L = off + c * N, H = off + N * 3 + c * N;
    for (let z = 0, i = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, i++) {
      const X = x > 0, Y = y > 0, Z = z > 0;
      const pr = (X ? q[i - 1] : 0) + (Y ? q[i - n] : 0) + (Z ? q[i - n2] : 0) - (X && Y ? q[i - 1 - n] : 0) - (X && Z ? q[i - 1 - n2] : 0) - (Y && Z ? q[i - n - n2] : 0) + (X && Y && Z ? q[i - 1 - n - n2] : 0);
      q[i] = (pr + (raw[L + i] | (raw[H + i] << 8))) & 65535; half[i * 4 + c] = toHalf(lo + q[i] * k);
    }
  }
  for (let i = 3; i < N * 4; i += 4) half[i] = 0x3c00;
  return { ok: true, title, n, dmin, dmax, half, logHint };
}
const BIN_JSON = false; // 아티팩트는 .bin을 그대로 주지 못해서 빌드가 base64 JSON으로 싸고 이 값을 true로 바꾼다
const canBin = typeof DecompressionStream !== 'undefined';

let worker = null, jobs = 0; const waiting = new Map();
/** job = { text }(.cube) 또는 { bin }(이진 사본, ArrayBuffer) */
function parseInWorker(job) {
  if (!worker) {
    const src = `const LOG_RE = ${LOG_RE};\n${parseCube.toString()}\n${decodeBin.toString()}\nonmessage = async e => { const r = e.data.bin ? await decodeBin(e.data.bin) : parseCube(e.data.text); postMessage({ id: e.data.id, r }, r.half ? [r.half.buffer] : []); };`;
    worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    worker.onmessage = e => { const w = waiting.get(e.data.id); waiting.delete(e.data.id); w(e.data.r); };
  }
  const id = ++jobs; return new Promise(res => { waiting.set(id, res); worker.postMessage({ id, ...job }, job.bin ? [job.bin] : []); });
}

export class LutPass extends Pass {
  constructor(renderer, baseUrl) {
    super();
    this.renderer = renderer; this.base = baseUrl; this.cache = new Map(); this.name = null; this.mix = 1; this.token = 0;
    // 처음 쓸 때 셰이더를 만드느라 멈추지 않게, 2×2×2 그대로 LUT으로 미리 한 번 그려 둔다
    const id = new Uint16Array(8 * 4); for (let i = 0; i < 8; i++) { id[i * 4] = (i & 1) * 0x3c00; id[i * 4 + 1] = ((i >> 1) & 1) * 0x3c00; id[i * 4 + 2] = ((i >> 2) & 1) * 0x3c00; id[i * 4 + 3] = 0x3c00; }
    this.idTex = this.tex3D(id, 2);
    this.material = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, tLut: { value: this.idTex }, uN: { value: 2 }, uMix: { value: 1 }, uDMin: { value: new THREE.Vector3(0, 0, 0) }, uDMax: { value: new THREE.Vector3(1, 1, 1) }, uDither: { value: 0.5 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `precision highp sampler3D;
uniform sampler2D tDiffuse; uniform sampler3D tLut; uniform float uN, uMix, uDither; uniform vec3 uDMin, uDMax; varying vec2 vUv;
float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  vec4 c = texture2D(tDiffuse, vUv);
  vec3 x = clamp((c.rgb - uDMin) / (uDMax - uDMin), 0.0, 1.0);
  vec3 l = texture(tLut, x * ((uN - 1.0) / uN) + 0.5 / uN).rgb;
  vec3 o = mix(c.rgb, l, uMix);
  // 아주 약한 디더(±0.5/255 안, 삼각 분포): 8비트 화면으로 줄일 때 하늘에 띠가 생기지 않게. ±0.5라서 원본과의 차이는 1단계를 넘지 않는다.
  o += (h(gl_FragCoord.xy) + h(gl_FragCoord.xy + 71.7) - 1.0) * uDither / 255.0;
  gl_FragColor = vec4(clamp(o, 0.0, 1.0), c.a);
}`,
      depthTest: false, depthWrite: false,
    });
    this.fsQuad = new FullScreenQuad(this.material);
    const warm = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType });
    const src = new THREE.DataTexture(new Uint8Array(4), 1, 1); src.needsUpdate = true;
    const prev = renderer.getRenderTarget(); this.material.uniforms.tDiffuse.value = src; renderer.setRenderTarget(warm); this.fsQuad.render(renderer); renderer.setRenderTarget(prev); warm.dispose(); src.dispose();
    this.enabled = false;
  }
  tex3D(data, n) {
    const t = new THREE.Data3DTexture(data, n, n, n);
    t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = false; t.unpackAlignment = 1; t.needsUpdate = true;
    return t;
  }
  url(name) { return new URL('luts/' + name.split('/').map(encodeURIComponent).join('/') + '.cube', this.base).href; }
  async load(name) {
    if (this.cache.has(name)) return this.cache.get(name);
    const p = (async () => {
      // 이진 사본이 있으면 그것부터(작다). 없거나 못 풀면 .cube를 읽는다
      let r0 = null;
      if (canBin) try {
        const res = await fetch(new URL('luts/bin/' + name.split('/').map(encodeURIComponent).join('/') + (BIN_JSON ? '.bin.json' : '.bin'), this.base).href);
        if (res.ok) { const bin = BIN_JSON ? Uint8Array.from(atob((await res.json()).b64), c => c.charCodeAt(0)).buffer : await res.arrayBuffer(); r0 = await parseInWorker({ bin }); if (!r0.ok) r0 = null; }
      } catch (e) { r0 = null; }
      let text;
      if (!r0) try { const res = await fetch(this.url(name)); if (!res.ok) return { ok: false, why: `파일을 열 수 없다(${res.status}): ${this.url(name)}` }; text = await res.text(); }
      catch (e) { return { ok: false, why: '파일을 읽지 못했다: ' + e.message }; }
      const r = r0 || await parseInWorker({ text });
      if (!r.ok) return r;
      if (r.logHint) console.warn(`[LUT] "${name}"은(는) 로그 입력용으로 보인다(제목·주석에 log 표기). 이 화면은 sRGB 입력에 씌우므로 색이 망가지는 게 정상이다.`);
      r.tex = this.tex3D(r.half, r.n); delete r.half;
      this.renderer.initTexture(r.tex); // 바꾸는 순간 올리느라 멈추지 않게 미리 올린다
      return r;
    })();
    this.cache.set(name, p);
    return p;
  }
  /** 필름 색 바꾸기. name이 비었으면 원래 색. mix는 0~1(세기). 읽는 동안은 앞의 색을 그대로 둔다. */
  async set(name, mix = 1) {
    name = (name || '').replace(/\.cube$/i, '').trim();
    const tok = ++this.token;
    this.mix = Math.max(0, Math.min(1, +mix)); this.material.uniforms.uMix.value = isFinite(this.mix) ? this.mix : 1;
    if (!name) { this.enabled = false; this.name = null; return { ok: true, name: null }; }
    const r = await this.load(name);
    if (tok !== this.token) return { ok: false, why: '그 사이에 다른 필름으로 바뀌었다.' };
    if (!r.ok) { console.warn(`[LUT] "${name}"을(를) 쓰지 않고 원래 색으로 둔다: ${r.why}`); this.cache.delete(name); this.enabled = false; this.name = null; return r; }
    const u = this.material.uniforms;
    u.tLut.value = r.tex; u.uN.value = r.n; u.uDMin.value.fromArray(r.dmin); u.uDMax.value.fromArray(r.dmax);
    this.name = name; this.enabled = true;
    return { ok: true, name, title: r.title, size: r.n };
  }
  render(renderer, writeBuffer, readBuffer) {
    this.material.uniforms.tDiffuse.value = readBuffer.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    if (this.clear && !this.renderToScreen) renderer.clear();
    this.fsQuad.render(renderer);
  }
  dispose() { this.material.dispose(); this.fsQuad.dispose(); for (const p of this.cache.values()) p.then(r => r.tex && r.tex.dispose()); worker && worker.terminate(); }
}

/**
 * 비교 그림: 원본과 luts/의 모든 .cube를 같은 시점 세 곳에서 찍어 한 장(PNG Blob)으로.
 * 파일 목록은 luts/list.json(만들기: node prototype/tools/lut_list.js). 찍는 동안 거리(차·사람)를 멈춰서 모든 칸이 같은 순간이다.
 */
export async function lutSheet({ lut, capture, base }, opt = {}) {
  const views = opt.views || [
    { x: -3.9, y: 33.5, yaw: -20, pitch: -2 }, { x: 3.6, y: 22, yaw: -90, pitch: 10 }, { x: -5.6, y: 0, yaw: 0, pitch: 0 },
  ];
  let names = opt.names;
  if (!names) { const res = await fetch(new URL('luts/list.json', base), { cache: 'no-store' }); if (!res.ok) throw new Error('luts/list.json이 없다. node prototype/tools/lut_list.js를 먼저 돌린다.'); names = await res.json(); }
  const before = { name: lut.name, mix: lut.mix };
  for (const n of names) await lut.load(n); // 다 읽어 둔 뒤에 찍는다
  // 본 그리기 루프를 잠깐 멈춘다(같은 순간을 찍으려고)
  const raf = window.requestAnimationFrame; let pending = null;
  window.requestAnimationFrame = cb => { pending = cb; return 0; };
  await new Promise(r => setTimeout(r, 60));
  const TW = opt.tw || 400, TH = opt.th || 250, PAD = 8, LAB = 30, perRow = opt.perRow || 3;
  const cells = [null, ...names], CW = TW * views.length + PAD * (views.length - 1), CH = LAB + TH;
  const rows = Math.ceil(cells.length / perRow);
  const cv = document.createElement('canvas'); cv.width = perRow * CW + (perRow + 1) * 24; cv.height = rows * (CH + 24) + 24 + 56;
  const c = cv.getContext('2d'); c.fillStyle = '#16181d'; c.fillRect(0, 0, cv.width, cv.height);
  c.fillStyle = '#eee'; c.font = '600 26px "Malgun Gothic", system-ui, sans-serif';
  c.fillText(`필름 색(LUT) 비교 — 원본 + ${names.length}개, 세기 1. 시점(x, y, yaw, pitch): ${views.map((v, i) => '①②③④⑤'[i] + ` (${v.x}, ${v.y}, ${v.yaw}, ${v.pitch})`).join('  ')}`, 24, 44);
  const results = [];
  try {
    for (let i = 0; i < cells.length; i++) {
      const name = cells[i], r = await lut.set(name, 1);
      const x0 = 24 + (i % perRow) * (CW + 24), y0 = 56 + 24 + Math.floor(i / perRow) * (CH + 24);
      c.fillStyle = r.ok ? '#eee' : '#ff8a80'; c.font = '600 19px "Malgun Gothic", system-ui, sans-serif';
      c.fillText(name ? `${name}${r.ok ? '' : ' — 못 씌움: ' + r.why}` : '원본(LUT 없음)', x0, y0 + 21);
      for (let k = 0; k < views.length; k++) {
        await capture(views[k], 16, 10); // 시점을 크게 옮긴 뒤 첫 장은 사람 그림이 한 박자 늦어서, 작게 한 번 미리 그린다
        const blob = await capture(views[k], TW * 2, TH * 2), bm = await createImageBitmap(blob);
        c.drawImage(bm, x0 + k * (TW + PAD), y0 + LAB, TW, TH); bm.close();
      }
      results.push({ name: name || '원본', ok: r.ok, why: r.why });
    }
  } finally {
    await lut.set(before.name, before.mix);
    window.requestAnimationFrame = raf; if (pending) raf(pending);
  }
  const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.9));
  return { blob, results };
}
