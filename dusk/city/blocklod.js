// 블록마다 가까운 꼴과 먼 꼴 고르기(2026-12-26, 성능 점검 3-8: 가까운 구획은 한 변 200m라서 380m 밖 건물의 창까지 면으로 그렸다. 창 하나가 삼각형 서른 개쯤이다).
// - 가까운 구획은 건물을 두 벌 갖고 있다: 창·난간·계단까지 면으로 만든 것(form·win·lace·가게 유리)과, 큰 면만 있고 창은 셰이더가 벽에 그리는 것(lod, buildings/kit/far.js).
//   메시는 구획마다 하나씩이고 번호 배열이 블록 차례로 담겨 있다(cuts). 블록마다 어느 벌의 토막을 그릴지 정해서 그리기 묶음(geometry.groups)으로 준다. 정점은 다시 안 올린다.
// - 간판·옥상 물건은 늘 진짜 것 하나다. 담·길가 시설(furn)은 진짜 것 하나를 50m 칸과 굵기 차례로 담아 두고(pack.js cellSort), 화면 밖의 칸과 멀어서 반 화소가 안 되는 가는 것(8cm 밑은 190m쯤, 3cm 밑은 70m쯤부터)만 뺀다.
// - 바꾸는 거리: 창이 벽에서 물린 깊이 13cm가 화면에서 한 점쯤 되는 자리. 렌즈를 당기거나 화면이 크면 멀어지고, 작은 화면에서는 가까워진다. 값은 Claude가 정했다.
// - 그릴 때마다(scene.onBeforeRender) 그 카메라의 거리로 고르고, 그 카메라의 화면 밖에 있는 블록은 뺀다: 본 화면, 바닥 반사, 거울, 사진, 그림자 그림이 저마다 제 것만 그린다. 먼 그림자 그림(한 점이 50cm쯤)에는 늘 먼 꼴이다.
const CELLS = ['furn', 'mk', 'mkx'], NEAR = ['form', 'win', 'lace', 'glassV', 'glassW'], DEPTH = 0.11, MIN = 45;
export const THIN = [0, 0.2, 0.075]; // 굵기 등급마다 안 그리기 시작하는 거리 몫(시험에서 고쳐 볼 수 있게 내보낸다)
/** 번호 배열의 토막들을 이어서 그리기 묶음으로. 묶음 객체는 다시 쓴다 */
const RUN = { q: null, m: 0, s: -1, e: 0, flush() { if (this.s < 0) return; const { q } = this, o = q.pool[this.m] || (q.pool[this.m] = { start: 0, count: 0, materialIndex: 0 }); o.start = this.s; o.count = this.e - this.s; q.g.groups[this.m++] = o; this.s = -1; }, put(a, f) { if (f <= a) return; if (this.s >= 0 && a === this.e) { this.e = f; return; } this.flush(); this.s = a; this.e = f; }, end() { this.flush(); this.q.g.groups.length = this.m; } }, runs = q => { RUN.q = q; RUN.m = 0; RUN.s = -1; RUN.e = 0; return RUN; };
export class BlockLod {
  /** k: 거리 배율(화질). 0이면 늘 가까운 꼴 */
  constructor(k = 1) { this.k = k; this.D = new Map(); this.M = new Float64Array(16); this.pl = new Float64Array(16); this.n = [0, 0, 0]; }
  /** 구획 하나를 넣는다. data = finish.js의 구획 자료(lod: 블록마다 [x0, x1, y0, y1], 메시의 userData.cuts: 블록마다 번호 배열의 시작 자리와 끝) */
  put(key, data) {
    this.D.delete(key); const M = data.meshes, C = [], G = []; for (const n of CELLS) { const m = M[n]; if (!m?.userData.cells) continue; if (!Array.isArray(m.material)) m.material = [m.material]; m.geometry.groups = []; C.push({ g: m.geometry, ...m.userData.cells, pool: [] }); } if (!data.lod) { if (C.length) this.D.set(key, { B: [], G, C, y0: 0, y1: 0 }); return; }
    const add = (m, far) => { if (!m?.userData.cuts) return; const g = m.geometry; if (!Array.isArray(m.material)) m.material = [m.material]; g.groups = []; G.push({ g, c: m.userData.cuts, far, end: g.index.count, pool: [] }); };
    for (const n of NEAR) add(M[n], false); add(M.lod, true); const s = M.form?.geometry.boundingSphere;
    this.D.set(key, { B: data.lod.map(([x0, x1, v0, v1]) => ({ x0, x1, z0: -v1, z1: -v0, near: null, see: true })), G, C, y0: s ? s.center.y - s.radius : -100, y1: s ? s.center.y + s.radius : 300 });
  }
  drop(key) { this.D.delete(key); }
  /** 이 카메라로 그리기 직전. h: 그림판 세로 화소(본 화면보다 작으면 본 화면 것) */
  before(cam, h) {
    const p = cam.projectionMatrix.elements, v = cam.matrixWorldInverse.elements, w = cam.matrixWorld.elements, M = this.M, pl = this.pl; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) M[i * 4 + j] = p[j] * v[i * 4] + p[4 + j] * v[i * 4 + 1] + p[8 + j] * v[i * 4 + 2] + p[12 + j] * v[i * 4 + 3];
    for (let k = 0; k < 4; k++) { const r = k >> 1, s = k & 1 ? -1 : 1; for (let i = 0; i < 4; i++) pl[k * 4 + i] = M[i * 4 + 3] + s * M[i * 4 + r]; } // 화면의 네 옆면. 앞뒤 면은 안 본다(반사는 물 면으로 비스듬히 자르고, 그림자는 화면 밖의 것도 드리운다)
    const eye = cam.isPerspectiveCamera, x = w[12], y = Math.abs(w[13]), z = w[14], S = (h / 2) * p[5] * this.k, wide = !eye && 2 / p[0] > 100, R = this.k ? Math.max(MIN, DEPTH * this.k * (h / 2) * p[5]) : 1e9, n = [0, 0, 0]; if (eye) this.R = R;
    for (const d of this.D.values()) {
      const up = Math.max(0, y - d.y1); // 하늘에서 볼 때
      for (const b of d.B) {
        if (eye) { const s = Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.z0 - z, 0, z - b.z1), up); b.near = s < R * (b.near === true ? 1.06 : 1); }
        let ok = true; for (let k = 0; k < 16 && ok; k += 4) { const a = pl[k], e = pl[k + 1], c = pl[k + 2]; if (a * (a > 0 ? b.x1 : b.x0) + e * (e > 0 ? d.y1 : d.y0) + c * (c > 0 ? b.z1 : b.z0) + pl[k + 3] < 0) ok = false; } b.see = ok; n[ok ? (b.near === false ? 1 : 0) : 2]++;
      }
      for (const q of d.C) { // 길가 시설: 칸마다
        const b = q.box, r = runs(q); for (let k = 0; k < 48; k++) {
          if (q.at[k + 1] === q.at[k]) continue; const g = k >> 4, i = k * 6; if (g && this.k) { if (wide) continue; if (eye && Math.hypot(Math.max(b[i] - x, 0, x - b[i + 1]), Math.max(b[i + 4] - z, 0, z - b[i + 5]), Math.max(0, y - b[i + 3])) > THIN[g] * S) continue; }
          let ok = true; for (let j = 0; j < 16 && ok; j += 4) if (pl[j] * (pl[j] > 0 ? b[i + 1] : b[i]) + pl[j + 1] * (pl[j + 1] > 0 ? b[i + 3] : b[i + 2]) + pl[j + 2] * (pl[j + 2] > 0 ? b[i + 5] : b[i + 4]) + pl[j + 3] < 0) ok = false; if (ok) r.put(q.at[k], q.at[k + 1]); }
        r.end();
      }
      for (const q of d.G) {
        const c = q.c, r = runs(q);
        for (let i = 0; i < d.B.length; i++) { const b = d.B[i]; if (b.see && (wide ? false : b.near !== false) !== q.far) r.put(c[i], c[i + 1]); } if (!q.far) r.put(c[c.length - 1], q.end); /* 블록에 안 드는 것(고가 밑 가게)은 늘 */ r.end();
      }
    }
    if (eye) this.n = n;
  }
}
