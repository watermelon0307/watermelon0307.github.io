// 把日程換成「哪段時間有事」，再從可以排的時間扣掉保護時段、已有行程與緩衝，剩下的就是空檔。
// 找空檔、自動安排、忙碌程度、分享空檔都用這一份，結果才不會互相矛盾。
import { dayNum, dayStr, toMin, weekdayOf, isDate, asList } from './day.mjs';
import { zone, toMs, homeTz, isoToZoned } from './tz.mjs';
import { expand } from './recur.mjs';

export const MIN = 60000;

/** 沒有給設定時用的值。晚上與週末也算可以排的時間：這是生活用的行事曆，不是只有上班。 */
export const DEFAULTS = { workHours: { start: '09:00', end: '21:00' }, protect: [], buffer: 0, step: 15, durationMin: 60, minFreeRatio: 0.2, days: 7, lead: 0 };

/** 建議放進設定頁當初始值的保護時段（引擎不會自己套用，要由呼叫的人傳進來）。 */
export const SUGGESTED_PROTECT = [
  { label: '午餐', start: '12:00', end: '13:00' }, { label: '晚餐', start: '18:00', end: '19:00' }, { label: '睡覺', start: '23:00', end: '07:30' }
];

export const PRIORITY = { low: 0, normal: 1, high: 2, critical: 3 };
export const rank = (event) => PRIORITY[event?.priority] ?? 1;

/** 待辦估計要幾分鐘；沒估過回 0。 */
export const estimateOf = (task) => +(task?.estimate ?? task?.estimateMinutes) || 0;
/** 待辦還剩幾分鐘要做（估計扣掉已經花的）。 */
export const leftOf = (task) => Math.max(0, estimateOf(task) - (+task?.spentMinutes || 0));

// ── 區段運算：[起, 迄) 毫秒，依起點排好 ─────────────────────────

export function union(list) {
  const out = [];
  for (const [a, b] of [...list].sort((x, y) => x[0] - y[0])) {
    const last = out[out.length - 1];
    if (b <= a) continue;
    if (last && a <= last[1]) last[1] = Math.max(last[1], b); else out.push([a, b]);
  }
  return out;
}

export function subtract(list, cuts) {
  const out = [], holes = union(cuts);
  for (const [start, end] of list) {
    let a = start;
    for (const [x, y] of holes) {
      if (y <= a) continue;
      if (x >= end) break;
      if (x > a) out.push([a, x]);
      a = y;
      if (a >= end) break;
    }
    if (a < end) out.push([a, end]);
  }
  return out;
}

export const clip = (list, lo, hi) => list.map(([a, b]) => [Math.max(a, lo), Math.min(b, hi)]).filter(([a, b]) => a < b);
export const totalMinutes = (list) => list.reduce((n, [a, b]) => n + (b - a) / MIN, 0);

// ── 每天幾點到幾點 ───────────────────────────────────────

// 工作時間與保護時段可以寫成一段、很多段（各自限定星期），或 { 1: { start, end }, 7: null } 逐日指定
function spansOn(value, weekday) {
  if (!value) return [];
  const list = Array.isArray(value) ? value : value.start !== undefined || value.from !== undefined ? [value] : [].concat(value[weekday] ?? []);
  return list.filter((s) => s && (!s.weekdays?.length || s.weekdays.includes(weekday))).map((s) => {
    const a = toMin(s.start ?? s.from), b = toMin(s.end ?? s.to);
    return { a, b: b <= a ? b + 1440 : b, label: s.label }; // 結束比開始早＝跨過午夜（睡覺 23:00–07:30）
  }).filter((s) => Number.isFinite(s.a) && Number.isFinite(s.b));
}

const clockMs = (z, day, min) => z.toMs(day + Math.floor(min / 1440), min % 1440);
export const spansOfDay = (z, day, value) => spansOn(value, weekdayOf(day)).map(({ a, b }) => [clockMs(z, day, a), clockMs(z, day, b)]);

// 「晚上八點以後」「七點以前」這種明講的條件，可以把平常的時段往外推，不然下班後永遠找不到空檔
function limited(spans, { notBefore, notAfter } = {}, need = 60) {
  const lo = toMin(notBefore), hi = toMin(notAfter);
  if (Number.isNaN(lo) && Number.isNaN(hi)) return spans;
  const a = Number.isNaN(lo) ? 0 : lo, b = Number.isNaN(hi) ? 1440 : hi, room = Math.max(need, 180);
  const inside = spans.map((s) => ({ ...s, a: Math.max(s.a, a), b: Math.min(s.b, b) })).filter((s) => s.b - s.a >= need);
  if (inside.length || !spans.length) return inside;
  return [Number.isNaN(lo) ? { a: Math.max(0, b - room), b } : { a, b: Math.min(b, a + room) }].filter((s) => s.b - s.a >= need);
}

// ── 日程 → 區段 ─────────────────────────────────────────

const DAY = 1440 * MIN;

/**
 * 這筆會不會佔時間：'busy' 有事、'tentative' 還沒確定、null 不佔（取消、有空、只是一個時間點）。
 * 全天日程預設（'auto'）只有跨兩天以上又標成忙碌的才擋掉整天——旅行、出差要擋，生日、交報告不該讓那天排不了事。
 */
function occupancy(event, whole, length, allDay) {
  if (event.status === 'cancelled' || event.deletedAt || event.busy === 'free' || length <= 0) return null;
  if (whole && (allDay === 'ignore' || (allDay === 'auto' && (event.busy !== 'busy' || length <= DAY * 1.1)))) return null;
  return isTentative(event) ? 'tentative' : 'busy';
}
/** 還沒確定的（性質或忙碌狀態是暫定）。 */
export const isTentative = (event) => event?.busy === 'tentative' || event?.flexibility === 'tentative';
/** 這一段擋不擋別的安排：選項 tentative 是 'free' 時，暫定的不擋。 */
export const takesTime = (state, tentative) => state === 'busy' || (state === 'tentative' && tentative !== 'free');

/**
 * 「可以挪動的範圍」整理成排程看得懂的樣子：{ from, to（哪天到哪天）, notBefore, notAfter（幾點到幾點）, avoidWeekdays（避開星期幾，1＝週一） }。
 * 什麼都沒寫回 null。
 */
export function moveRange(c) {
  const out = {}, days = [...new Set(asList(c?.avoidWeekdays))].filter((n) => n >= 1 && n <= 7).sort(), [from, to] = isDate(c?.from) && isDate(c?.to) ? [c.from, c.to].sort() : [c?.from, c?.to];
  if (isDate(from)) out.from = from; if (isDate(to)) out.to = to;
  for (const k of ['notBefore', 'notAfter']) if (toMin(c?.[k]) >= 0) out[k] = c[k];
  if (days.length && days.length < 7) out.avoidWeekdays = days;
  return Object.keys(out).length ? out : null;
}

/**
 * 日程或展開後的每一次 → 區段。沒展開的重複日程要給 from、to 才會展開，不然只看第一次。
 * 回傳 [{ lo, hi, whole, state, item, event, id, key, rank }]，依開始時間排好。
 */
export function toBlocks(list, { tz, from, to, allDay = 'auto', exclude } = {}) {
  const z = zone(tz), skip = new Set([].concat(exclude ?? [])), out = [];
  const add = (item) => {
    const event = item.event ?? item, whole = item.allDay ?? isDate(item.startAt), own = homeTz(event, tz), dayOf = (v) => dayNum(isoToZoned(v, own)?.date);
    if (skip.has(event.id) || skip.has(item.key)) return;
    const lo = whole ? z.toMs(dayOf(item.startAt), 0) : toMs(item.startAt, own);
    const end = whole ? z.toMs((dayOf(item.endAt) || dayOf(item.startAt)) + 1, 0) : toMs(item.endAt ?? item.startAt, own), hi = end > lo ? end : lo;
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) return;
    out.push({ lo, hi, whole, state: occupancy(event, whole, hi - lo, allDay), item, event, id: event.id, key: item.key ?? event.id, rank: rank(event) });
  };
  for (const item of list ?? []) {
    if (!item || typeof item !== 'object') continue;
    if (!item.event && item.recurrence && from && to) for (const o of expand(item, { from, to, tz })) add(o); else add(item);
  }
  return out.sort((a, b) => a.lo - b.lo || b.hi - a.hi);
}

const defined = (o) => Object.fromEntries(Object.entries(o ?? {}).filter(([, v]) => v !== undefined && v !== null));
/** 沒指定時區時，用第一筆日程的時區看「一天」。 */
export const tzOf = (list, tz) => { const x = (list ?? []).find(Boolean); return tz ?? homeTz(x?.event ?? x); };
/** 日期（整天；end 表示要那天的結尾）或 ISO 時刻 → 毫秒，看不懂回 NaN。 */
export const moment = (z, v, end = false) => (isDate(v) ? z.toMs(dayNum(v) + (end ? 1 : 0), 0) : toMs(v, z.name));

/**
 * 一段期間的行事曆板：哪幾天、每天哪些時間可以排、已經排了什麼。自動安排時一邊放一邊更新。
 * 選項見 DEFAULTS；from／to 是日期（整天，to 含當天）或 ISO 時刻，沒給 from 就從 now 開始，沒給 to 就看 days 天。
 */
export class Board {
  constructor(list, options) {
    const o = (this.opts = { ...DEFAULTS, ...defined(options) }), start = o.from ?? o.now;
    this.tz = tzOf(list, o.tz);
    this.z = zone(this.tz);
    if (start === undefined) throw new Error('要說從哪一天開始找（from 或 now）');
    this.lo = Math.max(moment(this.z, start), o.now === undefined ? -Infinity : moment(this.z, o.now) + o.lead * MIN);
    const day = Number.isFinite(this.lo) ? this.z.local(this.lo).day : NaN;
    this.hi = Number.isNaN(day) ? NaN : o.to === undefined ? this.z.toMs(day + Math.max(1, o.days), 0) : moment(this.z, o.to, true);
    if (!Number.isFinite(this.hi)) throw new Error('看不懂要找的日期範圍，請用 2026-12-24 這種寫法');
    const last = this.hi > this.lo ? this.z.local(this.hi - 1).day : day - 1;
    this.blocks = toBlocks(list, { tz: this.tz, from: dayStr(day - 1), to: dayStr(Math.max(day, last) + 1), allDay: o.allDay, exclude: o.exclude }).filter((b) => b.hi > this.lo - DAY && b.lo < this.hi + DAY);
    this.protects = [];
    for (let n = day - 1; n <= last + 1; n++) this.protects.push(...spansOfDay(this.z, n, o.protect));
    this.days = [];
    for (let n = day; n <= last; n++) this.days.push({ day: n, date: dayStr(n), weekday: weekdayOf(n), index: n - day });
    this.cache = new Map();
  }

  /** 複製一份來試排，不會動到原本的。 */
  clone() {
    const b = Object.create(Board.prototype);
    return Object.assign(b, this, { blocks: [...this.blocks], cache: new Map() });
  }

  occupies(b) { return takesTime(b.state, this.opts.tentative); }
  /** 放一段進去，回傳放進去的那一塊（之後可以交給 remove 拿掉）。先前拿出來的原封不動放回去，才認得出是同一塊。 */
  add(block) {
    const b = block.state === undefined ? { state: 'busy', whole: false, rank: 1, ...block } : block;
    this.blocks = [...this.blocks, b].sort((x, y) => x.lo - y.lo);
    this.cache.clear();
    return b;
  }
  remove(block) { this.blocks = this.blocks.filter((b) => b !== block); this.cache.clear(); }

  /** 這一天可以排事情的時段（已扣掉保護時段，還沒扣行程）；limit 是這件事自己的條件。 */
  windows(d, limit, need) {
    if ((limit?.from && d.date < limit.from) || (limit?.to && d.date > limit.to)) return [];
    if (limit?.avoidWeekdays?.includes(d.weekday) || (limit?.weekdays?.length && !limit.weekdays.includes(d.weekday))) return [];
    let spans = spansOn(this.opts.workHours, d.weekday);
    if (!spans.length && limit?.anyDay) spans = spansOn(DEFAULTS.workHours, d.weekday); // 明講了那一天，就算平常不排也要找
    if (limit?.also && spans.length) spans = [...spans, limit.also];
    const list = limited(spans, limit, need).map(({ a, b }) => [clockMs(this.z, d.day, a), clockMs(this.z, d.day, b)]);
    return subtract(clip(union(list), this.lo, this.hi), this.protects);
  }

  /** 這一天真正的空檔：前後都留了 buffer 分鐘。 */
  gaps(d, { limit, need = 0, buffer = this.opts.buffer } = {}) {
    const windows = this.windows(d, limit, need);
    if (!windows.length) return [];
    const pad = buffer * MIN, lo = windows[0][0] - pad, hi = windows[windows.length - 1][1] + pad;
    const busy = this.blocks.filter((b) => b.lo < hi && b.hi > lo && this.occupies(b)).map((b) => [b.lo - pad, b.hi + pad]);
    return subtract(windows, busy).filter(([a, b]) => b - a >= Math.max(need * MIN, MIN));
  }

  /** 這一天的份量：可以排幾分鐘、已經用掉幾分鐘、照留白比例還能再自動排幾分鐘。 */
  load(d) {
    let r = this.cache.get(d.day);
    if (!r) {
      const windows = this.windows(d), work = totalMinutes(windows), start = this.z.toMs(d.day, 0), end = this.z.toMs(d.day + 1, 0);
      const today = this.blocks.filter((b) => b.lo < end && b.hi > start), busy = today.filter((b) => this.occupies(b));
      const used = work - totalMinutes(subtract(windows, busy.map((b) => [b.lo, b.hi])));
      r = { work, used, ratio: work ? used / work : 1, room: work * (1 - this.opts.minFreeRatio) - used, busy, allDay: today.filter((b) => b.whole && !this.occupies(b) && b.event.status !== 'cancelled') };
      this.cache.set(d.day, r);
    }
    return r;
  }

  /** 空檔裡可以開始的時刻，對齊整點、15 分這種好記的時間；剛好卡在中間、對不齊時才用空檔開頭。 */
  starts([lo, hi], need, step = this.opts.step) {
    const out = [], size = Math.max(1, step) * MIN, last = hi - need * MIN, { min, sec } = this.z.local(lo);
    const first = lo + (Math.ceil((min + sec / 60) / Math.max(1, step) - 1e-9) * Math.max(1, step) - min - sec / 60) * MIN;
    for (let t = first; t <= last; t += size) out.push(t);
    return out.length || lo > last ? out : [lo];
  }

  iso(ms) { return this.z.iso(ms); }
  dateOf(ms) { return dayStr(this.z.local(ms).day); }
}
