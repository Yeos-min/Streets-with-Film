// 「건물 생성 2」 코덱스 숙제 12·13(2026-12-12~13, prototype/codex/)를 옮긴 것. import 경로만 이 폴더에 맞게 바꿨다. 숙제 13을 예오스가 합치기로(2026-12-13), 지금 기본 생성기.
// 예전 생성기(rules.js의 generate)는 백업으로 남아 있고 주소 ?bldg=old로 볼 수 있다(lots/lots.js).
// 골조와 칸을 정한 뒤, 독립적으로 교체할 수 있는 돌출부와 지붕을 얹는다.
import { W, lin, mixc, inset } from '../../src/util.js';
import { ledge } from './rules2-base.js';
import { rectIn } from '../lots/foot.js';
import { polyRoof } from './rules.js';

export function balcony(B, e, a, c, y, p, gallery, onRoof) {
  const { col, rail } = p, d = gallery ? 1.03 : p.depth;
  const metal = col.frame, glass = mixc(lin('#6997ae'), col.accent, 0.35);
  // 뒤로 물린 첫 외랑 바닥은 이미 1층 지붕으로 덮였다.
  if (!onRoof) ledge(B, e, a, c, d + 0.04, y - 0.16, y, col.trim);
  // 뒤 계단의 도착 폭을 열어 놓는다. 복도 바닥은 중간에서 끊지 않는다.
  if (gallery && p.stair === p.E.K) {
    if (p.flip) c -= 0.81; else a += 0.81;
  }
  if (rail === 'solid') {
    B.ebox(e, a, c, d - 0.1, d, y, y + 0.92, col.wallDark);
  } else {
    const n = Math.ceil((c - a) / (rail === 'slats' ? (p.family === 'home' ? 0.18 : 0.51) : 1.3));
    for (let j = 0; j <= n; j++) {
      const x = a + (c - a) * j / n;
      B.erect(e, x - 0.034, x + 0.034, y, y + 0.95, d, metal);
    }
    if (rail === 'glass') B.erect(e, a, c, y + 0.09, y + 0.9, d - 0.025, glass);
    else for (const h of [0.22, 0.49, 0.76]) B.erect(e, a, c, y + h, y + h + 0.045, d + 0.01, metal);
  }
  B.ebox(e, a - 0.025, c + 0.025, d - 0.09, d + 0.04, y + 0.92, y + 1, metal);
  for (const x of [a, c]) {
    if (gallery && (x === a ? !p.flip : p.flip) && p.stair === p.E.K) continue;
    if (gallery && (x === a ? p.stair === (e.i + p.n - 1) % p.n : p.stair === (e.i + 1) % p.n)) continue;
    B.ebox(e, x - 0.035, x + 0.035, 0, d - 0.1, y, y + (p.deck === 'loggia' ? 1.78 : 0.92), col.trim);
  }
}

export function stairs(B, b, p, top) {
  const { stair: i, flip } = p;
  const src = p.corridor === p.E.K && i !== p.E.K ? top.edges[i] : b.edges[i];
  const e = flip ? { ...src, p: src.q, t: src.t.map(v => -v) } : src;
  const end = Math.min(e.len - 0.13, 5.3), a = 0.86, c = end - 0.81;
  const metal = p.col.frame, paint = p.col.stair, gallery = p.corridor >= 0 && i !== p.E.K;
  for (let j = 1; j < b.floors; j++) {
    const y = j * b.fh, mid = y - b.fh / 2;
    for (const [u, v, h] of [[a, c, mid], [c, a, y]]) {
      B.eramp(e, u, v, 0.04, 1, h - b.fh / 2, h, 0.15, metal);
      B.eslope(e, u, v, 1, h - b.fh / 2, h, 0.54, paint);
      B.eslope(e, u, v, 1, h - b.fh / 2 + 0.91, h + 0.91, 0.075, metal);
      for (const f of [0, 0.5, 1]) {
        const x = u + (v - u) * f, l = h - b.fh / 2 * (1 - f);
        B.erect(e, x - 0.03, x + 0.03, l + 0.54, l + 0.91, 1, metal);
      }
    }
    for (const [l, r, h] of [[c, end, mid], [gallery ? -1.07 : 0.05, a, y]]) {
      B.ebox(e, l, r, gallery && h === y ? -0.13 : 0, 1, h - 0.16, h, metal);
      B.ebox(e, l, r, 0.93, 1, h, h + 0.99, paint);
      const t = h === mid ? r - 0.07 : l;
      B.ebox(e, t, t + 0.07, 0, 0.93, h, h + 0.99, paint);
    }
  }
  for (const x of [0.09, end - 0.04]) B.ebox(e, x - 0.04, x + 0.04, 0.84, 0.92, 0, b.h - b.fh - (x > 1 ? b.fh/2 : 0), metal);
}

// 단면 절점을 앞뒤로 잇는다. 한쪽 물매·맞배·쌍박공의 벽과 처마가 같은 마루를 쓴다.
function pitched(B, t, y, p, R) {
  const e = t.edges[0], w = e.len, d = t.edges[1].len, col = p.col;
  const rise = Math.min(2.45, w * (p.roof === 'double' ? 0.13 : 0.2));
  const peaks = p.roof === 'shed' ? (R('slope')() < 0.5 ? [0, 1] : [1, 0]) :
    p.roof === 'double' ? [0, 1, 0, 1, 0] : [0, 1, 0];
  const pt = (x, z, h) => W(B.pt(e, x, z), y + h);
  for (let j = 1; j < peaks.length; j++) {
    const a = w * (j - 1) / (peaks.length - 1), c = w * j / (peaks.length - 1);
    const h = rise * peaks[j - 1], k = rise * peaks[j];
    for (const z of [0, -d]) {
      B.quad(pt(a,z,0), pt(c,z,0), pt(c,z,k), pt(a,z,h), col.wall);
    }
    const l = j === 1 ? a - 0.15 : a, r = j === peaks.length - 1 ? c + 0.15 : c;
    const q = (x, z, off = 0) => pt(x, z, h + (k - h) * (x - a) / (c - a) + off);
    B.quadUp(q(l,0.45,0.15), q(r,0.45,0.15), q(r,-d-0.16,0.15), q(l,-d-0.16,0.15), col.tile);
    B.quad(q(l,0.45), q(r,0.45), q(r,-d-0.16), q(l,-d-0.16), col.frame);
    for (const z of [0.45, -d-0.16]) B.quad(q(l,z), q(r,z), q(r,z,0.15), q(l,z,0.15), col.trim);
    for (let x = l; x < r - 0.08; x += 0.65) {
      B.quadUp(q(x,0.45,0.17), q(x+0.04,0.45,0.17), q(x+0.04,-d-0.16,0.17), q(x,-d-0.16,0.17), col.frame);
    }
    for (const x of [l, r]) B.quad(q(x,0.45), q(x,-d-0.16), q(x,-d-0.16,0.15), q(x,0.45,0.15), col.frame);
  }
  if (peaks[0]) B.erect(t.edges[3], 0, d, y, y + rise, 0, col.wall);
  if (peaks.at(-1)) B.erect(t.edges[1], 0, d, y, y + rise, 0, col.wall);
}

export function roof(B, t, b, p, st, R) {
  const y = b.h;
  const { col } = p, e0 = t.edges[0], rc = b.shape ? rectIn(inset(t.ring, 0.3), e0) : null, e = rc || e0, w = e.len, d = rc ? rc.d : t.edges[1].len; // 땅 모양 바닥은 그 안에 드는 네모 위에 옥탑·물탱크를 놓는다
  if (b.shape && (b.type === 'house' || (b.type === 'mansion' && b.floors <= 3)) && (['gable', 'double', 'shed'].includes(p.roof) || (b.type === 'mansion' && p.roof !== 'terrace' && b.floors <= 2))) { polyRoof(B, t.ring, y, 0.32 + 0.16 * R('slope')(), col.tile, col.trim); st.gable = true; return; } // 땅 모양 집: 모임지붕
  const roof = b.shape && ['gable', 'double', 'shed'].includes(p.roof) ? (b.floors < 4 ? 'crest' : 'core') : p.roof; if (b.shape && !rc) return;
  const aerial = R('roof-aerial');
  if (['gable', 'double', 'shed'].includes(roof)) {
    pitched(B, t, y, p, R);
    if (b.type !== 'house' && aerial() < 0.62) {
      const dx = roof === 'double' ? w*0.25 : w*0.5;
      const rise = Math.min(2.45, w*(roof === 'double' ? 0.13 : 0.2));
      roofAerial(B, B.pt(e, dx, -d*0.64), e.t, y+0.12+(roof === 'shed' ? rise/2 : rise), aerial, col.frame);
    }
    st.gable = roof !== 'shed';
    return;
  }
  const h = roof === 'terrace' ? 0.86 : 0.28 + 0.32 * R('parapet')();
  // 바깥·안쪽 면과 두겁만 잇는다. 모서리와 지붕 속에는 상자 끝면이 필요 없다.
  const inner = inset(t.ring, 0.16), cap = y + h, rim = cap + 0.085;
  const fenceChance = { low: 1, mansion: 1/3, zakkyo: 0.56, office: 0, house: 0 }[b.type];
  const fence = R('roof-edge')() < fenceChance;
  for (const side of t.edges) {
    const i = side.i, j = (i + 1) % t.edges.length, a = inner[i], c = inner[j];
    B.vquad(side.p, side.q, y, cap, col.wall);
    B.vquad(c, a, y, rim, col.wallDark);
    B.vquad(side.p, side.q, cap, rim, col.frame);
    B.quadUp(W(side.p, rim), W(side.q, rim), W(c, rim), W(a, rim), col.frame);
    // 간판 건축은 높인 정면 벽 대신 뒤쪽의 낮은 가장자리에 난간을 둔다.
    const railSide = roof === 'crest' && (i === 0 || i === p.E.K) ? i === p.E.K : side.roadDist <= 3.5;
    if (fence && railSide && i !== st.stair) {
      B.ebox(side, 0.2, side.len - 0.2, -0.125, -0.055, rim, rim + 0.42, col.frame);
    }
  }
  if (roof === 'crest') {
    const e = e0, w = e.len;
    B.ebox(e, 0, w, -0.16, 0, rim, y + 1.12, col.wall);
    B.ebox(e, 0, w, -0.18, 0.035, y + 1.12, y + 1.205, col.frame);
    ledge(B, e, 0.06, w - 0.06, 0.14, y + 0.57, y + 0.71, col.trim);
    ledge(B, e, w * 0.24, w * 0.76, 0.18, y + 0.71, y + 1.36, col.accent);
    for (const x of [0.13, w - 0.31]) ledge(B, e, x, x + 0.18, 0.19, st.konbini && b.floors < 2 ? y - 0.05 : y - 1.9, y + 1.1, col.trim);
  }
  // 간판 지지대의 뒤쪽을 비워 두고 반대 모서리에 설비를 나눠 놓는다.
  const choice = R('roof-landmark')();
  const tankChance = { house: 0, low: 0.46, office: 0.25, mansion: 0.69, zakkyo: 0.42 }[b.type];
  const tank = roof === 'tank' || choice < tankChance;
  const core = roof === 'core' || roof === 'terrace' || choice >= tankChance;
  const front = st.billboard ? 1.45 : 0.38;
  const a = Math.min(w * 0.38, 3.45), z = Math.min(3.6, d - front - 0.4, d*0.48);
  const x = p.side === p.E.R ? w - a - 0.48 : 0.48;
  const box = (l,r,u,v,lo,hi,tint) => B.ebox(e, l,r,-v,-u,y+lo,y+hi,tint);
  if (core) {
    const high = roof === 'terrace' ? 2.27 : 3.13;
    box(x, x+a, d-z-0.35,d-0.35,0,high,col.wallDark);
    box(x-0.09,x+a+0.09,d-z-0.44,d-0.26,high,high+0.15,col.trim);
    box(x+0.2,x+Math.min(a-0.1,1.12),d-z-0.41,d-z-0.34,0,1.98,col.frame);
    if (roof === 'screen') {
      for (let j = 0; j < 8; j++) B.erect(e, x+0.04, x+a-0.04, y+0.3+j*0.32, y+0.47+j*0.32, z-d+0.42, col.trim);
    }
  }
  if (tank) {
    const u = p.side === p.E.R ? 0.25 + w*0.19 : w*0.81 - 0.25;
    const r = Math.min(w*0.15, 1.26, (d-front-0.6)*0.35), v = d - r - 0.42;
    for (const i of [-1,1]) for (const j of [-1,1]) {
      const l = u + i * r * 0.58, m = v + j * r * 0.58;
      box(l-0.06,l+0.06,m-0.06,m+0.06,0,1.52,col.frame);
    }
    const color = lin('#aeb1a1');
    if (b.type === 'low' || R('tank-shape')() < 0.48) {
      box(u-r,u+r,v-r,v+r,1.49,3.18,color);
      box(u-r-0.04,u+r+0.04,v-r-0.04,v+r+0.04,3.18,3.25,col.frame);
    } else {
      const center = B.pt(e,u,-v);
      B.cyl(center,y+1.49,y+3.18,r,r,10,color);
      for (const lo of [1.49,3.16]) B.cyl(center,y+lo,y+lo+0.08,r+0.03,r+0.03,10,col.frame);
    }
    box(u-0.06,u+0.06,v-r-0.10,v-r+0.02,0,2.92,col.frame);
  }
  if (w > 5 && front + 1.16 < d*0.5) {
    box(0.47,1.67,front,front+0.81,0,0.86,col.trim);
    for (let j = 0; j < 4; j++) B.erect(e, 0.58, 1.56, y+0.13+j*0.17, y+0.19+j*0.17, 0.004-front, col.frame);
  }
  if (aerial() < 0.67 && d*0.5 > front+0.93) roofAerial(B, B.pt(e,w-0.95,-front-0.35), e.t, y, aerial, col.frame);
}

function roofAerial(B, p, u, y, rng, metal) {
  const v = [-u[1], u[0]], h = y + 3.45 + rng() * 1.65, n = 4 + Math.floor(rng() * 2);
  B.obox(p, u, 0.15, 0.15, y, y + 0.10, metal);
  // 멀리서 가늘게 보이는 안테나 봉은 직교하는 두 면으로 만든다.
  const edge = { p, t: u, n: v };
  B.erect(edge, -0.043, 0.043, y+0.10, h+0.16, 0, metal);
  B.vquad(B.pt(edge,0,-0.043), B.pt(edge,0,0.043), y+0.10, h+0.16, metal);
  B.erect(edge, -0.83, 0.83, h, h+0.068, 0, metal);
  for (let i = 0; i < n; i++) {
    const x = -0.70 + 1.40 * i / (n - 1), d = 0.57 - i * 0.077;
    B.vquad(B.pt(edge,x,-d), B.pt(edge,x,d), h+0.061, h+0.097, metal);
    const pt = (t,z) => W(B.pt(edge,t,z), h+0.079);
    B.quadUp(pt(x-0.019,-d), pt(x+0.019,-d), pt(x+0.019,d), pt(x-0.019,d), metal);
  }
}
