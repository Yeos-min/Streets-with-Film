// 날씨(2026-12-11, 예오스: 비가 그치기도 하고 다시 내리기도 한다. 날씨가 바뀌어도 모두가 한꺼번에 우산을 접지 않고,
// 새로 나오는 사람만 그때 날씨에 맞춰 우산을 쓰거나 안 써서 비율이 자연스럽게 바뀐다).
// 2026-12-23 고침(예오스: 시간이 지나면 바닥이 마르게): 구름 → 비 → 그침 → 마름. 전에는 비 4~8분·그침 2~5분이라 마를 틈이 없었고 바닥은 늘 젖어 있었다.
// - w 비 세기(0~1): 빗줄기·굴절 빗방울·바닥 파문·내 우산의 방울·빗소리가 따른다. 행인은 나올 때 umbP 확률로 우산을 쓴다.
// - cloud 구름(0~1): 비보다 1분쯤 먼저 끼고, 그친 뒤 천천히 걷힌다. 그친 동안은 갠 때와 흐린 때가 있다. 하늘·햇빛·그림자가 따른다(daynight.js).
// - wet 바닥 물기, pool 웅덩이(0~1): 비가 오면 차고 그치면 줄어든다. 해가 있으면 빨리, 밤이면 느리게. 웅덩이는 물기보다 세 배쯤 오래 남는다(fx/floor.js).
// 우리 시계는 1분이 1시간이다. 비율은 기상청 도쿄 30년 평균(1991~2020, 맑음 약 52%·흐림 18%·비 27%)을 시간으로 옮긴 것: 비 4~8분, 그침 10~22분, 그친 때의 74%가 갬(2026-12-24부터 장마철 기록으로 44%가 갬). 마르는 시간은 Claude가 정했다(길이 마르는 시간을 잰 자료는 못 찾았다).
// N 키: 다음 날씨로 바로 넘어가기 시작한다(확인용). 주소 ?rain=0~1 처음 비, ?wet=0~1 처음 물기.
// 방의 텔레비전에서 날을 고르고 나오면(2026-12-29, 예오스) 그날부터 한 주의 예보를 따른다(week.js, follow). 그때는 비 오고 그치는 때를 뽑지 않고 그날의 차례대로 간다.
import { spells, wrap } from './week.js';
const mulberry32 = a => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const RAIN = [240, 480], DRY = [600, 1320], UP = 25, DOWN = 50, LEAD = 70;
const FILL = { wet: 35, pool: 150 }, GONE = { sun: 110, night: 300 }, POOL = 3; // 초. 물기가 다 차는·웅덩이가 차는 시간, 물기가 마르는 시간(갠 낮·밤), 웅덩이는 그 몇 배
const clamp = x => Math.max(0, Math.min(1, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const FINE = 27 / 61; // 비 안 오는 날 가운데 갠 날: 장마철(6/7~7/19) 도쿄 1991~2020 갬 27%·흐림 34%·비 40%(기상청)

export class Weather {
  constructor({ seed = 1, raining = true } = {}) {
    this.rng = mulberry32(seed * 977 + 3); this.raining = raining; this.lv = raining ? 1 : 0; this.sky = this.pick(); this.cloud = raining ? 1 : this.sky; this.wet = 1; this.pool = 1; this.mm = this.fall(); this.cover = raining ? 1 : this.coverTo; this.cirrus = this.cirrusTo; this.dust = this.dustTo; this.left = this.spell();
    addEventListener('keydown', e => { if (e.code === 'KeyN' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) this.toggle(); });
  }
  /** 한 주의 예보를 따른다. day: 나가는 날(week.js), now: 방에서 안 고르고 나간 오늘(비로 시작한다). 하루(24분)가 지나면 다음 날로 넘어가고 onDay로 알린다 */
  follow(day, now = false) { this.day = day; this.q = spells(day, this.rng, now); this.next(); const r = this.raining; this.lv = r ? 1 : 0; this.cloud = r ? 1 : this.sky; this.cover = r ? 1 : this.coverTo; this.cirrus = this.cirrusTo; this.dust = this.dustTo; this.wet = this.pool = r ? 1 : 0; }
  next() { const [k, s, mm, d] = this.q.shift(); if (d !== this.day) { this.day = d; this.onDay?.(d); } if (!this.q.length) this.q.push(...spells(wrap(d + 1), this.rng)); this.raining = k === 1; this.left = s; if (this.raining) this.mm = mm; else this.sky = this.pick(k === 3); }
  /** 그친 동안의 하늘: 갠 때 0, 흐린 때 0.8 */
  pick(fine = this.rng() < FINE) { const r = this.rng(); this.coverTo = fine ? 0.08 + 0.42 * r : 0.78 + 0.22 * r; this.cirrusTo = fine ? Math.max(0, this.rng() * 1.6 - 0.6) : 0.3; this.dustTo = 15 + 45 * this.rng(); return fine ? 0 : 0.8; }
  /** 비 한 차례의 세기(시간당 mm): 약한 비가 많고 센 비는 드물다. 평균 2.6 [Claude 짐작] */
  fall() { return Math.min(25, 0.5 - 2.1 * Math.log(1 - this.rng() * 0.9999)); }
  spell() { const [a, b] = this.raining ? RAIN : DRY; return a + this.rng() * (b - a); }
  toggle() { if (this.q) return this.next(); this.raining = !this.raining; if (!this.raining) this.sky = this.pick(); else this.mm = this.fall(); this.left = this.spell(); }
  /** 비가 그치고 오는 것을 바로 정한다(확인용). lv: 0~1, wet: 바닥 물기 */
  set(lv, wet = null) { this.lv = clamp(lv); this.raining = this.lv > 0.5; if (!this.raining) { this.sky = 0; this.coverTo = 0.3; this.cirrusTo = 0.35; } else this.mm = 3; this.dust = this.dustTo = 28; this.cover = this.raining ? 1 : this.coverTo; this.cirrus = this.cirrusTo; this.cloud = Math.max(this.lv, this.raining ? 1 : 0); if (wet !== null) { this.wet = clamp(wet); this.pool = clamp(wet * 1.15); } this.left = this.spell(); }
  /** sun: 햇빛 몫(0 밤 ~ 1 낮) */
  update(dt, sun = 0) {
    if ((this.left -= dt) <= 0) this.toggle();
    const to = this.raining ? 1 : 0, k = dt / (this.raining ? UP : DOWN); this.lv += Math.max(-k, Math.min(k, to - this.lv));
    const soon = this.raining || (this.left < LEAD && (!this.q || this.q[0][0] === 1)), cT = soon ? 1 : this.sky, /* 다음이 비일 때만 구름이 먼저 낀다 */ ck = dt / (cT > this.cloud ? 45 : 110); this.cloud += Math.max(-ck, Math.min(ck, cT - this.cloud));
    const vT = soon ? 1 : this.coverTo; this.cover += Math.max(-ck, Math.min(ck, vT - this.cover)); this.dust += (this.dustTo - this.dust) * Math.min(1, dt / 90); this.cirrus += Math.max(-ck, Math.min(ck, this.cirrusTo - this.cirrus));
    const w = this.w, dry = GONE.night + (GONE.sun - GONE.night) * sun * (1 - 0.6 * this.cloud); // 구름이 끼면 덜 빨리 마른다
    if (w > 0.03) { this.wet = clamp(this.wet + (dt * (0.3 + 0.7 * w)) / FILL.wet); this.pool = clamp(this.pool + (dt * w) / FILL.pool); } else { this.wet = clamp(this.wet - dt / dry); this.pool = clamp(this.pool - dt / (dry * POOL)); }
  }
  /** 「진짜 하늘」(2026-12-24) 지금의 공기와 구름. 조사/2026-12-24_날씨_하늘.md
   *  시정: 도쿄 습도·먼지 식 σ = 3.0e-6(먼지 + 32)(1 - 습도)^-0.51 /m(도쿄 기상청 2021), 먼지는 갠 날마다 15~60㎍/㎥ [Claude 짐작]. 비: σ = 0.16 R^0.74 /km(Shipley 1974, R은 시간당 mm). night 0~1: 밤에는 더 습하다 */
  air(night = 0) {
    const w = this.w, c = this.cover, over = Math.max(w, smooth(0.72, 0.96, c)), RH = Math.min(0.97, 0.56 + 0.2 * smooth(0.4, 1, c) + 0.07 * night + w * (0.12 + 0.05 * Math.min(1, this.mm / 8))), dust = 3e-3 * (this.dust + 32) * (1 - RH) ** -0.51, rain = 0.16 * (this.mm * w) ** 0.74;
    return { haze: dust + rain, wet: Math.max(w, smooth(0.8, 0.95, RH)), cover: Math.max(c, w), over, rain: w * Math.min(1, 0.35 + this.mm / 6), sheet: Math.max(w, smooth(0.6, 0.9, c)), base: 1.25 - 0.3 * smooth(0.6, 0.95, c) - 0.35 * w, top: 2.2 + 0.1 * smooth(0.6, 0.95, c) + 0.9 * w, cirrus: this.cirrus * (1 - over) };
  }
  /** 비 세기(0~1): 처음과 끝이 부드럽게 */
  get w() { const x = this.lv; return x * x * (3 - 2 * x); }
  /** 지금 나오는 사람이 우산을 쓸 확률: 비가 조금만 와도 쓰기 시작하고, 반쯤 오면 다 쓴다 */
  get umbP() { return clamp((this.w - 0.06) / 0.45); }
}
