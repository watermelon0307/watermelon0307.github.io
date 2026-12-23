// 日期與時刻：試算表序號（1899-12-30 起算的天數）、文字解析、時區換算。calc/ 裡所有日期都走這裡。
export const DAY_MS = 86400000;
const UNIX_SERIAL = 25569; // 1970-01-01 在試算表裡是第 25569 天

/** 年月日 → 序號；月、日超出範圍會自動進位（2026-13-01 ＝ 2027-01-01）。 */
export function serialOf(y, m, d) {
  const t = new Date(0);
  t.setUTCFullYear(y, m - 1, d);
  return Math.round(t.getTime() / DAY_MS) + UNIX_SERIAL;
}

/** 序號 → { y, m, d, hh, mm, ss, ms, dow }；dow 是 0＝週日。 */
export function partsOf(serial) {
  let day = Math.floor(serial), ms = Math.round((serial - day) * DAY_MS);
  if (ms >= DAY_MS) { day += 1; ms -= DAY_MS; }
  const t = new Date((day - UNIX_SERIAL) * DAY_MS);
  return {
    y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(), dow: t.getUTCDay(),
    hh: Math.floor(ms / 3600000), mm: Math.floor(ms / 60000) % 60, ss: Math.floor(ms / 1000) % 60, ms: ms % 1000
  };
}

const FIRST_DAY = serialOf(1, 1, 1), LAST_DAY = serialOf(9999, 12, 31);
/** 西元 1 年到 9999 年才算日期；再大的數字畫不出日曆，一天一天數也數不完。 */
export const inCalendar = (serial) => serial >= FIRST_DAY && serial < LAST_DAY + 1;
export const OUT_OF_CALENDAR = '日期超出能計算的範圍（西元 1 年到 9999 年）。';

export const daysInMonth = (y, m) => new Date(Date.UTC(2000 + (y % 400), m, 0)).getUTCDate();
export const isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const pad = (n, w = 2) => String(n).padStart(w, '0');
const offsetText = (min) => `${min < 0 ? '-' : '+'}${pad(Math.floor(Math.abs(min) / 60))}:${pad(Math.abs(min) % 60)}`;

/**
 * 日期值。kind：date 只有日期、datetime 有時刻、time 一天裡的時刻、duration 累計時數（可超過 24 小時）。
 * offset 是和世界標準時間差幾分鐘；沒有時區資訊就是 null。
 */
export class DateValue {
  constructor(serial, kind = 'date', offset = null) { this.serial = serial; this.kind = kind; this.offset = offset; }
  valueOf() { return this.serial; }
  /** 有時差的話換成同一條時間軸，沒有就用牆上的時間。 */
  get instant() { return this.offset === null ? this.serial : this.serial - this.offset / 1440; }
  /** 存檔與交給其他模組用的字串：'2026-12-24'、'2026-12-24T15:00:00+08:00'、'15:00'、'25:30'。 */
  toISO() {
    if (this.kind === 'time' || this.kind === 'duration') return clockText(this.serial, this.kind === 'duration');
    const p = partsOf(this.serial), date = `${p.y < 0 ? '-' : ''}${pad(Math.abs(p.y), 4)}-${pad(p.m)}-${pad(p.d)}`;
    if (this.kind === 'date') return date;
    return `${date}T${pad(p.hh)}:${pad(p.mm)}:${pad(p.ss)}${this.offset === null ? '' : offsetText(this.offset)}`;
  }
  toJSON() { return this.toISO(); }
  /** 給人看的字串：2026/12/24、2026/12/24 15:00。 */
  toString() {
    if (this.kind === 'time' || this.kind === 'duration') return clockText(this.serial, this.kind === 'duration');
    const p = partsOf(this.serial), date = `${p.y}/${p.m}/${p.d}`;
    return this.kind === 'date' ? date : `${date} ${pad(p.hh)}:${pad(p.mm)}${p.ss ? ':' + pad(p.ss) : ''}`;
  }
}

/** 小數天數 → 15:00、15:00:30；duration 會超過 24 小時，也可以是負的。 */
export function clockText(serial, duration = false) {
  const total = Math.round(Math.abs(serial) * 86400), s = total % 60, m = Math.floor(total / 60) % 60;
  const h = duration ? Math.floor(total / 3600) : Math.floor(total / 3600) % 24;
  return `${serial < 0 ? '-' : ''}${duration ? h : pad(h)}:${pad(m)}${s ? ':' + pad(s) : ''}`;
}

/** 有小數就算有時刻，沒有就是純日期。 */
export const dateOrTime = (serial, offset = null) => new DateValue(serial, Number.isInteger(serial) ? 'date' : 'datetime', offset);

// ── 文字 → 日期 ─────────────────────────────────────────────
const RE_ISO = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:[.,](\d{1,9}))?)?\s?(Z|[+-]\d{2}:?\d{2})?)?$/;
const RE_CLOCK = /^(上午|下午|早上|晚上|中午|凌晨|AM|PM)?\s*(\d{1,5}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?\s*(AM|PM|A\.M\.|P\.M\.)?$/i;
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const DATE_SHAPES = [
  { re: /^(\d{4})\s*([-/.])\s*(\d{1,2})\s*\2\s*(\d{1,2})/, pick: (m) => [+m[1], +m[3], +m[4]] },
  { re: /^(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*[日號号]?/, pick: (m) => [+m[1], +m[2], +m[3]] },
  { re: /^(?:中華民國|民國|中华民国|民国)\s*(\d{1,3})\s*[年/.-]\s*(\d{1,2})\s*[月/.-]\s*(\d{1,2})\s*[日號号]?/, pick: (m) => [+m[1] + 1911, +m[2], +m[3]] },
  { re: /^(\d{2,3})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*[日號号]?/, pick: (m) => [+m[1] + 1911, +m[2], +m[3]] },
  { re: /^(1\d{2})\/(\d{1,2})\/(\d{1,2})/, pick: (m) => [+m[1] + 1911, +m[2], +m[3]] }, // 公文與發票上的 115/12/24
  { re: /^(\d{1,2})\/(\d{1,2})\/(\d{4})/, pick: (m) => (+m[1] > 12 ? [+m[3], +m[2], +m[1]] : [+m[3], +m[1], +m[2]]) },
  { re: /^(\d{2})\/(\d{1,2})\/(\d{1,2})/, pick: (m) => [twoDigitYear(+m[1]), +m[2], +m[3]] },
  { re: /^(\d{1,2})[\s-]([A-Za-z]{3,9})\.?[\s,-]+(\d{4}|\d{2})\b/, pick: (m) => [fullYear(m[3]), monthOf(m[2]), +m[1]] },
  { re: /^([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/, pick: (m) => [+m[3], monthOf(m[1]), +m[2]] }
];
const SHORT_SHAPES = [/^(\d{1,2})\/(\d{1,2})/, /^(\d{1,2})\s*月\s*(\d{1,2})\s*[日號号]?/];

const RE_WEEKDAY = /^\s*(?:[（(](?:週|周|星期|禮拜)?[一二三四五六日天][）)]|(?:週|周|星期|禮拜)[一二三四五六日天])?[\s,T]*/;

const twoDigitYear = (y) => (y < 30 ? 2000 + y : 1900 + y);
const fullYear = (s) => (s.length === 2 ? twoDigitYear(+s) : +s);
function monthOf(word) {
  const i = MONTHS.indexOf(word.slice(0, 3).toLowerCase());
  return i < 0 ? NaN : i + 1;
}
const validYMD = (y, m, d) => m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m);

/** '15:00'、'下午 3:30'、'3:30 PM'、'25:30' → DateValue；不是時刻回 null。 */
export function parseClock(text) {
  const m = RE_CLOCK.exec(text.trim());
  if (!m) return null;
  let h = +m[2];
  const mm = +m[3], ss = +(m[4] || 0), ms = +((m[5] || '').padEnd(3, '0')) || 0, half = (m[1] || m[6] || '').toUpperCase().replace(/\./g, '');
  if (mm > 59 || ss > 59) return null;
  if (half) {
    if (h > 23) return null;
    if (/^(PM|下午|晚上)$/.test(half) && h < 12) h += 12;
    if (/^(AM|上午|凌晨|晚上)$/.test(half) && h === 12) h = 0; // 晚上 12:30 是半夜，不是中午
    if (half === '中午' && h < 3) h += 12;
  }
  return new DateValue((h * 3600000 + mm * 60000 + ss * 1000 + ms) / DAY_MS, h > 23 ? 'duration' : 'time');
}

/** 帶時差的 ISO 字串換成 zone（IANA 名稱或分鐘數）的牆上時間；zone 沒給就保留原本的時差。 */
export function parseISO(text, zone = null) {
  const m = RE_ISO.exec(text);
  if (!m || !validYMD(+m[1], +m[2], +m[3])) return null;
  const day = serialOf(+m[1], +m[2], +m[3]);
  if (m[4] === undefined) return new DateValue(day, 'date');
  if (+m[4] > 24 || +m[5] > 59 || +(m[6] || 0) > 59) return null;
  const ms = Math.round(+('0.' + (m[7] || '0')) * 1000);
  const serial = day + (+m[4] * 3600000 + +m[5] * 60000 + +(m[6] || 0) * 1000 + ms) / DAY_MS;
  if (!m[8]) return new DateValue(serial, 'datetime');
  const offset = m[8] === 'Z' ? 0 : (m[8][0] === '-' ? -1 : 1) * (+m[8].slice(1, 3) * 60 + +m[8].slice(-2));
  return inZone(new DateValue(serial, 'datetime', offset), zone);
}

/**
 * 盡量看懂使用者寫的日期：2026/12/24、2026年12月24日、民國115年12月24日、24 Dec 2026、12/24（要給 year）、
 * 後面可以接時刻。看不懂回 null，不會亂猜。
 */
export function parseDate(text, { zone = null, year = null } = {}) {
  const s = String(text).trim();
  if (!s || s.length > 60 || !/\d/.test(s)) return null;
  const iso = parseISO(s, zone);
  if (iso) return iso;
  const clock = parseClock(s);
  if (clock) return clock;
  let hit = null, rest = '';
  for (const { re, pick } of DATE_SHAPES) {
    const m = re.exec(s);
    if (m) { hit = pick(m); rest = s.slice(m[0].length); break; }
  }
  if (!hit && year !== null) {
    for (const re of SHORT_SHAPES) {
      const m = re.exec(s);
      if (m) { hit = [year, +m[1], +m[2]]; rest = s.slice(m[0].length); break; }
    }
  }
  if (!hit || !validYMD(...hit)) return null;
  const day = serialOf(...hit);
  rest = rest.replace(RE_WEEKDAY, '');
  if (!rest) return new DateValue(day, 'date');
  const time = parseClock(rest);
  return time && time.kind === 'time' ? new DateValue(day + time.serial, 'datetime') : null;
}

// ── 時區 ────────────────────────────────────────────────────
const FORMATTERS = new Map();
function formatterOf(tz) {
  let f = FORMATTERS.get(tz);
  if (!f) {
    try {
      f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
    } catch { throw new RangeError(`不認得時區「${tz}」，要像 Asia/Taipei 這樣寫`); }
    FORMATTERS.set(tz, f);
  }
  return f;
}

/** 某個瞬間在 tz 的時差（分鐘）。 */
export function offsetAt(ms, tz) {
  const p = {};
  for (const { type, value } of formatterOf(tz).formatToParts(ms)) p[type] = +value;
  const wall = Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second);
  return Math.round((wall - Math.floor(ms / 1000) * 1000) / 60000);
}

/**
 * 牆上時間（當成世界標準時間的毫秒數）在 tz 對應到哪個瞬間。
 * 夏令時間會跳過或重複一段：跳過時 gap＝true、ms 是跳過後的第一個瞬間；重複時回較早的那次，later 是較晚的。
 */
export function resolveLocal(wallMs, tz) {
  const before = offsetAt(wallMs - DAY_MS, tz), after = offsetAt(wallMs + DAY_MS, tz);
  const hits = [...new Set([before, after])].map((o) => ({ ms: wallMs - o * 60000, offset: o })).filter((h) => offsetAt(h.ms, tz) === h.offset).sort((a, b) => a.ms - b.ms);
  if (hits.length) return { ...hits[0], gap: false, later: hits[1] || null };
  let lo = wallMs - DAY_MS - before * 60000, hi = wallMs + DAY_MS - after * 60000;
  const start = offsetAt(lo, tz);
  while (hi - lo > 60000) {
    const mid = Math.floor((lo + hi) / 120000) * 60000;
    if (mid <= lo || mid >= hi) break;
    if (offsetAt(mid, tz) === start) lo = mid; else hi = mid;
  }
  return { ms: hi, offset: offsetAt(hi, tz), gap: true, later: null };
}

/** 換到指定時區的牆上時間；zone 可以是 IANA 名稱或固定的時差分鐘數。 */
export function inZone(date, zone) {
  if (zone === null || zone === undefined || date.offset === null) return date;
  const target = typeof zone === 'number' ? zone : offsetAt(Math.round((date.instant - UNIX_SERIAL) * DAY_MS), zone);
  return target === date.offset ? date : new DateValue(date.serial + (target - date.offset) / 1440, date.kind, target);
}

/** 瞬間（毫秒）→ 指定時區的 DateValue。 */
export function fromInstant(ms, zone = null) {
  return inZone(new DateValue(ms / DAY_MS + UNIX_SERIAL, 'datetime', 0), zone);
}

/** 帶時差的 ISO 字串：2026-12-24T07:00:00+08:00。 */
export const instantToISO = (ms, tz) => fromInstant(ms, tz).toISO();
