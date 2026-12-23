// 時區換算。只靠瀏覽器內建的 Intl 查時差，不帶時區資料庫。
// 每個時區每年先查出「哪一刻換成什麼時差」存成小表，之後都是整數比大小——逐次呼叫 Intl 換算上萬筆會慢到看得出來。
import { dayNum, dayStr, toDay, fromDay, fromMin, pad2, weekdayOf } from './day.mjs';

export const DEFAULT_TZ = 'Asia/Taipei';
const MIN = 60000, DAY = 86400000, WEEK = 7 * DAY;

// 同一個地方的新舊名稱：舊瀏覽器不認得新名稱（反之亦然），同步到另一台裝置時不能因此算不出來
const RENAMED = [
  ['Europe/Kyiv', 'Europe/Kiev'], ['Asia/Kolkata', 'Asia/Calcutta'], ['Asia/Ho_Chi_Minh', 'Asia/Saigon'], ['Asia/Kathmandu', 'Asia/Katmandu'], ['Asia/Yangon', 'Asia/Rangoon'],
  ['America/Nuuk', 'America/Godthab'], ['Pacific/Kanton', 'Pacific/Enderbury'], ['Atlantic/Faroe', 'Atlantic/Faeroe'], ['America/Argentina/Buenos_Aires', 'America/Buenos_Aires'],
  ['America/Ciudad_Juarez', 'America/Denver'], ['Asia/Qostanay', 'Asia/Almaty'], ['Pacific/Pohnpei', 'Pacific/Ponape'], ['Pacific/Chuuk', 'Pacific/Truk']
];

/** 時差分鐘 → '+08:00' */
export const offsetName = (min) => (min < 0 ? '-' : '+') + fromMin(Math.abs(min));
class Zone {
  constructor(name, formatter, fixed = 0) {
    this.name = name;
    this.formatter = formatter;
    this.years = new Map();
    // 上次查到的那一段：重複日程幾乎都在同一段裡，先比這段就好
    this.lo = formatter ? Infinity : -Infinity;
    this.hi = formatter ? -Infinity : Infinity;
    this.off = fixed;
  }

  // 直接問 Intl：這一刻當地比 UTC 快幾分鐘
  probe(ms) {
    const p = {};
    for (const { type, value } of this.formatter.formatToParts(ms)) p[type] = +value;
    return Math.round((toDay(p.year, p.month, p.day) * DAY + (((p.hour % 24) * 60 + p.minute) * 60 + p.second) * 1000 - Math.floor(ms / 1000) * 1000) / MIN);
  }

  // 一年內時差固定的各段 [起, 迄, 分鐘]。每週取樣一次再二分：摩洛哥齋戒月只停一個月夏令時間，取樣太疏會漏掉
  segments(year) {
    let list = this.years.get(year);
    if (list) return list;
    list = [];
    const end = toDay(year + 1, 1, 1) * DAY;
    let from = toDay(year, 1, 1) * DAY, cur = this.probe(from);
    for (let t = from; t < end;) {
      const next = Math.min(t + WEEK, end - MIN), off = next > t ? this.probe(next) : cur;
      if (off !== cur) {
        let a = t, b = next;
        while (b - a > MIN) { const mid = Math.floor((a + b) / 2 / MIN) * MIN; if (this.probe(mid) === cur) a = mid; else b = mid; }
        list.push([from, b, cur]);
        from = t = b;
        cur = this.probe(b);
      } else t = next + (next === end - MIN ? MIN : 0);
    }
    list.push([from, end, cur]);
    this.years.set(year, list);
    return list;
  }

  /** 這一刻的時差（分鐘，東邊為正）。 */
  offsetAt(ms) {
    if (ms >= this.lo && ms < this.hi) return this.off;
    if (!(Math.abs(ms) <= 8.64e15)) return 0; // 不是時間（NaN）或超出日期能表示的範圍：算下去還是 NaN，由呼叫的人略過
    const seg = this.segments(fromDay(Math.floor(ms / DAY)).y).find((s) => ms < s[1]);
    [this.lo, this.hi, this.off] = seg;
    return this.off;
  }

  /** 當地時間（毫秒，當成 UTC 算）前後一天時差都沒變的話回這個時差，正在換時差的那幾天回 null。 */
  steady(local) {
    this.offsetAt(local);
    return local - DAY >= this.lo && local + DAY < this.hi ? this.off : null;
  }

  /**
   * 當地第 day 天的第 min 分鐘 → 毫秒。
   * 春天跳過的那一小時往後順延（02:30 → 03:30），秋天重複的那一小時取第一次——和 RFC 5545 及各家行事曆一致。
   */
  toMs(day, min) {
    const local = day * DAY + min * MIN;
    const off = this.steady(local);
    if (off !== null) return local - off * MIN;
    const before = this.offsetAt(local - DAY), after = this.offsetAt(local + DAY);
    if (before === after) return local - before * MIN;
    const early = local - before * MIN, late = local - after * MIN;
    return this.offsetAt(early) === before || this.offsetAt(late) !== after ? early : late;
  }

  /** 毫秒 → 當地 { day, min, sec, offset } */
  local(ms) {
    const offset = this.offsetAt(ms), t = ms + offset * MIN, day = Math.floor(t / DAY), sec = Math.floor((t - day * DAY) / 1000);
    return { day, min: Math.floor(sec / 60), sec: sec % 60, offset };
  }

  /** 毫秒 → 帶時差的 ISO 字串 */
  iso(ms) {
    const { day, min, sec, offset } = this.local(ms);
    return `${dayStr(day)}T${fromMin(min)}:${pad2(sec)}${offsetName(offset)}`;
  }
}

const zones = new Map();
function makeZone(name) {
  const m = /^(?:UTC|GMT)?([+-])(\d{1,2})(?::?(\d{2}))?$/i.exec(name);
  if (m) return new Zone(name, null, (m[1] === '-' ? -1 : 1) * (+m[2] * 60 + +(m[3] ?? 0)));
  if (/^(utc|gmt|z|etc\/utc|etc\/gmt)$/i.test(name)) return new Zone('UTC', null, 0);
  const twin = RENAMED.find((r) => r.includes(name));
  for (const n of new Set([name, ...(twin ?? [])])) {
    try {
      return new Zone(n, new Intl.DateTimeFormat('en-US', { timeZone: n, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    } catch { /* 這個名稱瀏覽器不認得，換下一個 */ }
  }
  return null;
}
function lookup(name) {
  if (!zones.has(name)) zones.set(name, makeZone(name));
  return zones.get(name);
}

/** 瀏覽器認得這個時區嗎（IANA 名稱、UTC、'+08:00' 這種固定時差都算）。 */
export const isTz = (tz) => typeof tz === 'string' && tz !== '' && lookup(tz) !== null;

/** 取得時區物件（offsetAt／toMs／local／iso）。空的或不認得的時區退回台北，畫面才不會整頁壞掉；要提醒使用者時先用 isTz 檢查。 */
export const zone = (tz) => (typeof tz === 'string' && tz && lookup(tz)) || lookup(DEFAULT_TZ);

const ISO = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2})(?:[.,]\d+)?)?)?\s*(Z|[+-]\d{2}:?\d{2})?$/i;

/** ISO 字串（或毫秒數）→ 毫秒。沒寫時差的當成 tz 的當地時間；只有日期的當成當天 00:00。看不懂回 NaN。 */
export function toMs(iso, tz) {
  if (typeof iso === 'number') return iso;
  if (iso instanceof Date) return iso.getTime();
  const m = ISO.exec(iso ?? '');
  if (!m) return NaN;
  const day = dayNum(m[1]), min = +(m[2] ?? 0) * 60 + +(m[3] ?? 0), sec = +(m[4] ?? 0) * 1000;
  if (Number.isNaN(day) || min > 1440) return NaN;
  if (!m[5]) return zone(tz).toMs(day, min) + sec;
  const o = /^([+-])(\d{2}):?(\d{2})$/.exec(m[5]);
  return day * DAY + (min - (o ? (o[1] === '-' ? -1 : 1) * (+o[2] * 60 + +o[3]) : 0)) * MIN + sec;
}

/** 毫秒 → tz 當地、帶時差的 ISO 字串。 */
export const toISO = (ms, tz) => (Number.isFinite(ms) ? zone(tz).iso(ms) : null);

/**
 * 當地日期＋時刻 → '2026-12-24T15:00:00+08:00'。
 * 時刻可以是 'HH:mm'、'HH:mm:ss' 或 '24:00'（隔天零點）；不是真的日期或時刻回 null。
 */
export function zonedToISO(date, time, tz) {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(time ?? '00:00'), day = dayNum(date);
  if (!m || Number.isNaN(day)) return null;
  const min = +m[1] * 60 + +m[2], sec = +(m[3] ?? 0);
  if (+m[2] > 59 || sec > 60 || min > 1440) return null;
  const z = zone(tz);
  return z.iso(z.toMs(day, min) + sec * 1000);
}

/** ISO → tz 當地的 { date, time:'HH:mm', offset:'+08:00', weekday }。全天的日期字串回 { date, time: null, offset: null, weekday }。看不懂回 null。 */
export function isoToZoned(iso, tz) {
  if (typeof iso === 'string' && iso.length === 10) {
    const day = dayNum(iso);
    return Number.isNaN(day) ? null : { date: iso, time: null, offset: null, weekday: weekdayOf(day) };
  }
  const ms = toMs(iso, tz);
  if (!Number.isFinite(ms)) return null;
  const { day, min, offset } = zone(tz).local(ms);
  return { date: dayStr(day), time: fromMin(min), offset: offsetName(offset), weekday: weekdayOf(day) };
}

// '2026-12-24T15:00:00-05:00' → '-05:00'
const writtenOffset = (iso) => /T[\d:.]+(Z|[+-]\d{2}:?\d{2})$/i.exec(typeof iso === 'string' ? iso : '')?.[1] ?? null;

/**
 * 這筆日程要用哪個時區：自己有存的優先，再來是使用者的（tz）。都沒有就照開始時間帶的時差——固定時差不會跟著夏令時間變，
 * 所以重複日程最好存 timezone 或把 tz 傳進來。
 */
export function homeTz(item, tz) {
  if (isTz(item?.timezone)) return item.timezone;
  if (isTz(tz)) return tz;
  const off = writtenOffset(item?.startAt);
  return !off || off === '+08:00' ? DEFAULT_TZ : off;
}

/** 現在（now 由外面傳進來）在 tz 是幾月幾日幾點：{ date, time, offset, weekday, iso }。 */
export function tzNow(now, tz) {
  const ms = toMs(now, tz);
  return Number.isFinite(ms) ? { ...isoToZoned(toISO(ms, tz), tz), iso: toISO(ms, tz) } : null;
}

// 用城市稱呼比「東部時間」清楚；沒列到的才問瀏覽器
const CITIES = {
  'Asia/Taipei': '台北', 'Asia/Tokyo': '東京', 'Asia/Seoul': '首爾', 'Asia/Shanghai': '上海', 'Asia/Hong_Kong': '香港', 'Asia/Macau': '澳門', 'Asia/Singapore': '新加坡', 'Asia/Kuala_Lumpur': '吉隆坡',
  'Asia/Bangkok': '曼谷', 'Asia/Ho_Chi_Minh': '胡志明市', 'Asia/Saigon': '胡志明市', 'Asia/Jakarta': '雅加達', 'Asia/Manila': '馬尼拉', 'Asia/Kolkata': '印度', 'Asia/Calcutta': '印度', 'Asia/Dubai': '杜拜',
  'Europe/London': '倫敦', 'Europe/Paris': '巴黎', 'Europe/Berlin': '柏林', 'Europe/Amsterdam': '阿姆斯特丹', 'Europe/Madrid': '馬德里', 'Europe/Rome': '羅馬', 'Europe/Zurich': '蘇黎世', 'Europe/Vienna': '維也納', 'Europe/Istanbul': '伊斯坦堡', 'Europe/Moscow': '莫斯科',
  'America/New_York': '紐約', 'America/Chicago': '芝加哥', 'America/Denver': '丹佛', 'America/Los_Angeles': '洛杉磯', 'America/Toronto': '多倫多', 'America/Vancouver': '溫哥華', 'America/Sao_Paulo': '聖保羅',
  'Australia/Sydney': '雪梨', 'Australia/Melbourne': '墨爾本', 'Australia/Brisbane': '布里斯本', 'Australia/Perth': '伯斯', 'Pacific/Auckland': '奧克蘭', 'Pacific/Honolulu': '檀香山'
};

/** 時區的中文叫法：'Asia/Taipei' → '台北時間'；固定時差 → 'UTC+08:00'。 */
export function tzLabel(tz) {
  const z = zone(tz);
  if (CITIES[z.name]) return CITIES[z.name] + '時間';
  // 'Etc/GMT-8' 其實是 UTC+8（正負相反），照名稱寫會看錯
  const off = !z.formatter ? z.off : z.name.startsWith('Etc/') ? z.offsetAt(0) : null;
  if (off !== null) return off ? 'UTC' + offsetName(off) : 'UTC';
  try {
    // 名稱會隨年代變（各國換過時區），固定用近年的
    const name = new Intl.DateTimeFormat('zh-TW', { timeZone: z.name, timeZoneName: 'longGeneric' }).formatToParts(Date.UTC(2026, 0, 1)).find((p) => p.type === 'timeZoneName')?.value;
    if (name && /[㐀-鿿]/.test(name)) return name.replace(/標準|\s+/g, '');
  } catch { /* 舊瀏覽器沒有 longGeneric */ }
  return z.name.split('/').pop().replace(/_/g, ' ') + ' 時間';
}

/** 給時區選單用：瀏覽器支援的全部 IANA 時區；太舊的瀏覽器只給常用的幾個。 */
export const timeZones = () => {
  try { return Intl.supportedValuesOf('timeZone'); } catch {
    return ['Asia/Taipei', 'Asia/Tokyo', 'Asia/Seoul', 'Asia/Shanghai', 'Asia/Hong_Kong', 'Asia/Singapore', 'Asia/Bangkok', 'Asia/Kolkata', 'Europe/London', 'Europe/Paris', 'Europe/Berlin', 'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'Australia/Sydney', 'Pacific/Auckland', 'UTC'];
  }
};
