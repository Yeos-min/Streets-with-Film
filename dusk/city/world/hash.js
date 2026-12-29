// 동네 층 해시 hu(…) (skel2w.py 와 값이 같다). 64비트 SplitMix 를 32비트 두 조각으로. BigInt 는 쓰지 않는다
let H = 0, L = 0; // 지금 값(위·아래 32비트)
const mul = (ah, al, bh, bl) => { // 64비트 곱의 아래 64비트
  const a0 = al & 0xffff, a1 = al >>> 16, b0 = bl & 0xffff, b1 = bl >>> 16;
  const p00 = a0 * b0, p01 = a0 * b1, p10 = a1 * b0, p11 = a1 * b1, m = (p00 >>> 16) + (p01 & 0xffff) + (p10 & 0xffff);
  L = ((p00 & 0xffff) | (m << 16)) >>> 0; H = (p11 + (p01 >>> 16) + (p10 >>> 16) + (m >>> 16) + Math.imul(ah, bl) + Math.imul(al, bh)) >>> 0;
};
const shx = n => { const h = H, l = L; L = (l ^ ((l >>> n) | (h << (32 - n)))) >>> 0; H = (h ^ (h >>> n)) >>> 0; }; // x ^= x >> n (n < 32)
const mix = () => { const s = L + 0x7f4a7c15; L = s >>> 0; H = (H + 0x9e3779b9 + (s > 0xffffffff ? 1 : 0)) >>> 0; shx(30); mul(H, L, 0xbf58476d, 0x1ce4e5b9); shx(27); mul(H, L, 0x94d049bb, 0x133111eb); shx(31); };
const SH = new Map(); const enc = new TextEncoder();
const hs = s => { let r = SH.get(s); if (r) return r; const h = H, l = L; H = L = 0; for (const c of enc.encode(s)) { L = (L ^ c) >>> 0; mix(); } r = [H, L]; H = h; L = l; SH.set(s, r); return r; };
/** 값들 → 0~1. 묻는 횟수가 아주 많아서(네모 하나에 수십만) 한 몸으로 풀어 썼다(2026-12-26): 위의 H·L처럼 바깥 변수에 32비트 수를 적으면 적을 때마다 물건이 하나씩 생겨 쓰레기가 쌓인다. 값은 전과 같다 */
export function hasher(seed) {
  const s0 = BigInt(seed) * 1315423911n, IH = Number((s0 >> 32n) & 0xffffffffn) | 0, IL = Number(s0 & 0xffffffffn) | 0;
  return function (a0, a1, a2, a3, a4, a5) {
    const n = arguments.length; let h = IH, l = IL;
    for (let i = 0; i < n; i++) {
      const v = i === 0 ? a0 : i === 1 ? a1 : i === 2 ? a2 : i === 3 ? a3 : i === 4 ? a4 : i === 5 ? a5 : arguments[i];
      if (typeof v === 'string') { const r = hs(v); h ^= r[0]; l ^= r[1]; } else { h ^= Math.floor(v / 4294967296); l ^= v; }
      const s = (l >>> 0) + 0x7f4a7c15; l = s | 0; h = (h + 0x9e3779b9 + (s > 0xffffffff ? 1 : 0)) | 0;
      l ^= (l >>> 30) | (h << 2); h ^= h >>> 30;
      { const x0 = l & 0xffff, x1 = l >>> 16, p0 = x0 * 0xe5b9, p1 = x0 * 0x1ce4, p2 = x1 * 0xe5b9, m = (p0 >>> 16) + (p1 & 0xffff) + (p2 & 0xffff), q = x1 * 0x1ce4 + (p1 >>> 16) + (p2 >>> 16) + (m >>> 16) + Math.imul(h, 0x1ce4e5b9) + Math.imul(l, 0xbf58476d); l = (p0 & 0xffff) | (m << 16); h = q | 0; }
      l ^= (l >>> 27) | (h << 5); h ^= h >>> 27;
      { const x0 = l & 0xffff, x1 = l >>> 16, p0 = x0 * 0x11eb, p1 = x0 * 0x1331, p2 = x1 * 0x11eb, m = (p0 >>> 16) + (p1 & 0xffff) + (p2 & 0xffff), q = x1 * 0x1331 + (p1 >>> 16) + (p2 >>> 16) + (m >>> 16) + Math.imul(h, 0x133111eb) + Math.imul(l, 0x94d049bb); l = (p0 & 0xffff) | (m << 16); h = q | 0; }
      l ^= (l >>> 31) | (h << 1); h ^= h >>> 31;
    }
    return ((h >>> 0) * 2097152 + (l >>> 11)) / 9007199254740992;
  };
}
