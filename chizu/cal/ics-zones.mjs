// 行事曆檔的時區：認出別家的寫法（Windows 名稱、加了前綴的 IANA 名稱、只給規則的 VTIMEZONE），以及產生匯出要附的 VTIMEZONE。
import { dayNum, dayStr, toDay, fromDay, daysInMonth, weekdayOf, fromMin } from './day.mjs';
import { zone, isTz, offsetName, DEFAULT_TZ } from './tz.mjs';
import { parseRRule, ruleDates, lastDate } from './rule.mjs';
import { propOf, propsOf, listOf } from './ics-text.mjs';

const MIN = 60000, DAY = 86400000;

// Outlook 與 Exchange 用的 Windows 時區名稱（省略「Standard Time」）→ IANA，出處是 Unicode CLDR 的 windowsZones
const WINDOWS = new Map(('AUS Central=Australia/Darwin|AUS Eastern=Australia/Sydney|Afghanistan=Asia/Kabul|Alaskan=America/Anchorage|Alberta=America/Edmonton|Aleutian=America/Adak|Altai=Asia/Barnaul|Arab=Asia/Riyadh|'
  + 'Arabian=Asia/Dubai|Arabic=Asia/Baghdad|Argentina=America/Argentina/Buenos_Aires|Astrakhan=Europe/Astrakhan|Atlantic=America/Halifax|Aus Central W.=Australia/Eucla|Azerbaijan=Asia/Baku|Azores=Atlantic/Azores|'
  + 'Bahia=America/Bahia|Bangladesh=Asia/Dhaka|Belarus=Europe/Minsk|Bougainville=Pacific/Bougainville|British Columbia=America/Vancouver|Canada Central=America/Regina|Cape Verde=Atlantic/Cape_Verde|Caucasus=Asia/Yerevan|'
  + 'Cen. Australia=Australia/Adelaide|Central America=America/Guatemala|Central Asia=Asia/Bishkek|Central Brazilian=America/Cuiaba|Central Europe=Europe/Budapest|Central European=Europe/Warsaw|Central Pacific=Pacific/Guadalcanal|'
  + 'Central=America/Chicago|Central (Mexico)=America/Mexico_City|Chatham Islands=Pacific/Chatham|China=Asia/Shanghai|Cuba=America/Havana|Dateline=Etc/GMT+12|E. Africa=Africa/Nairobi|E. Australia=Australia/Brisbane|'
  + 'E. Europe=Europe/Chisinau|E. South America=America/Sao_Paulo|Easter Island=Pacific/Easter|Eastern=America/New_York|Eastern (Mexico)=America/Cancun|Egypt=Africa/Cairo|Ekaterinburg=Asia/Yekaterinburg|FLE=Europe/Kyiv|Fiji=Pacific/Fiji|'
  + 'GMT=Europe/London|GTB=Europe/Bucharest|Georgian=Asia/Tbilisi|Greenland=America/Nuuk|Greenwich=Atlantic/Reykjavik|Haiti=America/Port-au-Prince|Hawaiian=Pacific/Honolulu|India=Asia/Kolkata|Iran=Asia/Tehran|Israel=Asia/Jerusalem|'
  + 'Jordan=Asia/Amman|Kaliningrad=Europe/Kaliningrad|Korea=Asia/Seoul|Libya=Africa/Tripoli|Line Islands=Pacific/Kiritimati|Lord Howe=Australia/Lord_Howe|Magadan=Asia/Magadan|Magallanes=America/Punta_Arenas|Manitoba=America/Winnipeg|'
  + 'Marquesas=Pacific/Marquesas|Mauritius=Indian/Mauritius|Middle East=Asia/Beirut|Montevideo=America/Montevideo|Morocco=Africa/Casablanca|Mountain=America/Denver|Mountain (Mexico)=America/Mazatlan|Myanmar=Asia/Yangon|'
  + 'N. Central Asia=Asia/Novosibirsk|Namibia=Africa/Windhoek|Nepal=Asia/Kathmandu|New Zealand=Pacific/Auckland|Newfoundland=America/St_Johns|Norfolk=Pacific/Norfolk|North Asia East=Asia/Irkutsk|North Asia=Asia/Krasnoyarsk|'
  + 'North Korea=Asia/Pyongyang|Omsk=Asia/Omsk|Pacific SA=America/Santiago|Pacific=America/Los_Angeles|Pacific (Mexico)=America/Tijuana|Pakistan=Asia/Karachi|Paraguay=America/Asuncion|Qyzylorda=Asia/Qyzylorda|Romance=Europe/Paris|'
  + 'Russia Time Zone 10=Asia/Srednekolymsk|Russia Time Zone 11=Asia/Kamchatka|Russia Time Zone 3=Europe/Samara|Russian=Europe/Moscow|SA Eastern=America/Cayenne|SA Pacific=America/Bogota|SA Western=America/La_Paz|SE Asia=Asia/Bangkok|'
  + 'Saint Pierre=America/Miquelon|Sakhalin=Asia/Sakhalin|Samoa=Pacific/Apia|Sao Tome=Africa/Sao_Tome|Saratov=Europe/Saratov|Singapore=Asia/Singapore|South Africa=Africa/Johannesburg|South Sudan=Africa/Juba|Sri Lanka=Asia/Colombo|'
  + 'Sudan=Africa/Khartoum|Syria=Asia/Damascus|Taipei=Asia/Taipei|Tasmania=Australia/Hobart|Tocantins=America/Araguaina|Tokyo=Asia/Tokyo|Tomsk=Asia/Tomsk|Tonga=Pacific/Tongatapu|Transbaikal=Asia/Chita|Turkey=Europe/Istanbul|'
  + 'Turks And Caicos=America/Grand_Turk|US Eastern=America/Indiana/Indianapolis|US Mountain=America/Phoenix|Ulaanbaatar=Asia/Ulaanbaatar|Venezuela=America/Caracas|Vladivostok=Asia/Vladivostok|Volgograd=Europe/Volgograd|'
  + 'W. Australia=Australia/Perth|W. Central Africa=Africa/Lagos|W. Europe=Europe/Berlin|W. Mongolia=Asia/Hovd|West Asia=Asia/Tashkent|West Bank=Asia/Hebron|West Pacific=Pacific/Port_Moresby|Yakutsk=Asia/Yakutsk|Yukon=America/Whitehorse')
  .split('|').map((x) => { const [a, b] = x.split('='); return [a.toLowerCase(), b]; }));

// 中文、日文、韓文版 Outlook 會把時區名稱也翻譯掉；另外補上顯示名稱裡常見的城市
const NAMES = new Map(Object.entries({
  台北標準時間: 'Asia/Taipei', 臺北標準時間: 'Asia/Taipei', 台北: 'Asia/Taipei', 臺北: 'Asia/Taipei', 中國標準時間: 'Asia/Shanghai', 中国标准时间: 'Asia/Shanghai', 北京: 'Asia/Shanghai', 香港: 'Asia/Hong_Kong',
  東京標準時間: 'Asia/Tokyo', 东京标准时间: 'Asia/Tokyo', '東京 (標準時)': 'Asia/Tokyo', 東京: 'Asia/Tokyo', 韓國標準時間: 'Asia/Seoul', 韩国标准时间: 'Asia/Seoul', '대한민국 표준시': 'Asia/Seoul', 新加坡標準時間: 'Asia/Singapore',
  beijing: 'Asia/Shanghai', 'hong kong': 'Asia/Hong_Kong', 'tzone://microsoft/utc': 'UTC', 'coordinated universal time': 'UTC'
}));
// 時差一樣的地方很多，挑大家聽過的城市，畫面上才不會冒出「布達佩斯時間」
const FAMILIAR = ['Asia/Tokyo', 'Asia/Shanghai', 'Europe/London', 'Europe/Berlin', 'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'Australia/Sydney'];
const CITIES = new Map([...WINDOWS.values()].map((v) => [v.split('/').pop().replace(/_/g, ' ').toLowerCase(), v]));

const properCase = (s) => s.toLowerCase().replace(/(^|[/_-])([a-z])/g, (_, a, b) => a + b.toUpperCase());

/** 認得的時區名稱 → IANA（或 UTC、固定時差）；只看名字認不出來回 null。 */
export function zoneName(tzid) {
  const name = String(tzid ?? '').trim();
  if (!name) return null;
  if (name.includes('/') && (name === name.toLowerCase() || name === name.toUpperCase()) && isTz(properCase(name))) return properCase(name);
  if (isTz(name)) { const z = zone(name); return z.formatter ? name : z.off ? offsetName(z.off) : 'UTC'; }
  const plain = name.replace(/^\((?:UTC|GMT)[^)]*\)\s*/i, '').replace(/\s+(?:standard|daylight|summer)?\s*time\b/i, '').replace(/\s*\(US & Canada\)$/i, '').toLowerCase();
  const hit = NAMES.get(name.toLowerCase()) ?? NAMES.get(plain) ?? WINDOWS.get(plain);
  if (hit) return hit;
  // /mozilla.org/20050126_1/America/New_York、/freeassociation.sourceforge.net/Tzfile/Asia/Taipei 這種加了前綴的
  const parts = name.split('/').filter(Boolean);
  for (const n of [3, 2]) if (parts.length >= n && isTz(parts.slice(-n).join('/'))) return parts.slice(-n).join('/');
  // 「(UTC+09:00) 大阪、札幌、東京」「(UTC+01:00) Amsterdam, Berlin, Bern」：挑一個認得的城市
  for (const word of plain.split(/[,、]/)) { const city = NAMES.get(word.trim()) ?? CITIES.get(word.trim()); if (city) return city; }
  return null;
}

// ── 只給規則的 VTIMEZONE ─────────────────────────────────────

function offsetMinutes(text) {
  const m = /^([+-])(\d{2}):?(\d{2})/.exec(String(text ?? '').trim());
  return m ? (m[1] === '-' ? -1 : 1) * (+m[2] * 60 + +m[3]) : null;
}

// 這個時區換時差的每一刻 [{ at, from, to }]：year 前一年到後兩年，加上更早以前最後一次
function changesOf(vtz, year) {
  const out = [];
  for (const c of vtz.children) {
    const to = offsetMinutes(propOf(c, 'TZOFFSETTO')?.value), from = offsetMinutes(propOf(c, 'TZOFFSETFROM')?.value) ?? to, m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})/.exec(propOf(c, 'DTSTART')?.value ?? '');
    if (to === null || !m) continue;
    const start = `${m[1]}-${m[2]}-${m[3]}`, min = +m[4] * 60 + +m[5], days = new Set([start]);
    const rule = parseRRule(propOf(c, 'RRULE')?.value ?? '', { startAt: start, allDay: true }).rule;
    if (rule) {
      const last = lastDate(rule, start);
      if (last) days.add(last);
      for (const d of ruleDates(rule, { start, from: `${year - 1}-01-01`, to: `${year + 2}-12-31` })) days.add(d);
    }
    for (const p of propsOf(c, 'RDATE')) for (const v of listOf(p.value)) days.add(`${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}`);
    for (const d of days) if (!Number.isNaN(dayNum(d))) out.push({ at: dayNum(d) * DAY + (min - from) * MIN, from, to });
  }
  return out.sort((a, b) => a.at - b.at);
}

function offsetFrom(changes, ms) {
  let off = changes[0].from;
  for (const c of changes) if (c.at <= ms) off = c.to; else break;
  return off;
}

/**
 * 時區名稱認不出來時，用 VTIMEZONE 的規則找一個時差完全一樣的地區（先試使用者自己的時區），找不到就用那個時候的固定時差。
 * 回傳 { tz, exact }；exact 為 false 表示只對得到固定時差。連規則都沒有回 null。
 */
export function zoneFromRules(vtz, year, prefer = []) {
  const named = ['X-LIC-LOCATION', 'X-WR-TIMEZONE', 'TZURL'].map((k) => zoneName(propOf(vtz, k)?.value.replace(/\.ics$/i, ''))).find(Boolean);
  if (named) return { tz: named, exact: true };
  const changes = changesOf(vtz, year);
  if (!changes.length) return null;
  const lo = toDay(year, 1, 1) * DAY, hi = toDay(year + 2, 1, 1) * DAY, inside = changes.filter((c) => c.at > lo && c.at < hi);
  const checks = [lo, lo + 182 * DAY, hi, ...inside.flatMap((c) => [c.at - MIN, c.at])].map((at) => [at, offsetFrom(changes, at)]);
  // 逐一問 Intl 就好，不必替一百多個時區都建整年的時差表
  const fits = (name) => { const z = zone(name); return checks.every(([at, off]) => (z.formatter ? z.probe(at) : z.off) === off); };
  const tz = [...prefer, DEFAULT_TZ, ...FAMILIAR, ...WINDOWS.values()].find((name) => isTz(name) && fits(name));
  return tz ? { tz, exact: true } : { tz: offsetName(offsetFrom(changes, lo + 182 * DAY)), exact: !inside.length };
}

// ── 匯出用的 VTIMEZONE ──────────────────────────────────────

const RR_DAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
const offsetText = (min) => offsetName(min).replace(':', '');
const stamp = (day, min) => dayStr(day).replace(/-/g, '') + 'T' + fromMin(min).replace(':', '') + '00';
const utcStamp = (ms) => { const day = Math.floor(ms / DAY); return stamp(day, Math.round((ms - day * DAY) / MIN)) + 'Z'; };

/** 寫在檔案裡的時區代號。固定時差寫成 'GMT+0800'：有些程式看到 UTC 開頭就當成 UTC，會差好幾個小時。 */
export const zoneId = (tz) => { const { name, formatter, off } = zone(tz); return formatter ? name : name === 'UTC' ? 'Etc/UTC' : 'GMT' + offsetText(off); };

// 第一年到最後一年之間每次換時差：在當地（還沒換以前的時間）是幾月第幾個星期幾、幾點
function transitions(z, first, last) {
  const out = [];
  let before = null;
  for (let y = first; y <= last; y++) for (const [at, , to] of z.segments(y)) {
    if (before !== null && to !== before) {
      const local = at + before * MIN, day = Math.floor(local / DAY), { y: year, m, d } = fromDay(day);
      out.push({ at, from: before, to, year, m, day, min: Math.round((local - day * DAY) / MIN), weekday: weekdayOf(day), nth: Math.ceil(d / 7), last: d + 7 > daysInMonth(year, m) });
    }
    before = to;
  }
  return out;
}

const groupBy = (list, keyOf) => { const map = new Map(); for (const x of list) { const k = keyOf(x); map.set(k, [...(map.get(k) ?? []), x]); } return [...map.values()]; };
// 每年都是同一個月的第幾個（或最後一個）星期幾，才能寫成 RRULE
const isRegular = (g) => g.length > 1 && g.every((t, i) => !i || t.year === g[i - 1].year + 1) && (g.every((t) => t.last) || g.every((t) => t.nth === g[0].nth));

const kindOf = (t) => (t.to > t.from ? 'DAYLIGHT' : 'STANDARD');
function observance(kind, day, min, from, to, more = []) {
  return [`BEGIN:${kind}`, `DTSTART:${stamp(day, min)}`, ...more, `TZOFFSETFROM:${offsetText(from)}`, `TZOFFSETTO:${offsetText(to)}`, `END:${kind}`];
}

// 截止多留一天：有些程式把 UNTIL 的 UTC 時間當成當地時間，剛好寫在最後一次的話，那一次會被漏掉
function ruleBlock(g, end) {
  const [t] = g, tail = g[g.length - 1], until = tail.year === end ? '' : `;UNTIL=${utcStamp(tail.at + DAY)}`;
  return observance(kindOf(t), t.day, t.min, t.from, t.to, [`RRULE:FREQ=YEARLY;BYMONTH=${t.m};BYDAY=${g.every((x) => x.last) ? -1 : t.nth}${RR_DAYS[t.weekday - 1]}${until}`]);
}
// 一次換時差寫一段，不用 RDATE 合成一段：有些程式只讀 RDATE 的第一個日期
const singleBlock = (t) => observance(kindOf(t), t.day, t.min, t.from, t.to);

/** 這個時區在 first～last 年之間的 VTIMEZONE（一行一行的陣列）。有規律的寫成 RRULE，沒規律的（摩洛哥跟著齋戒月、智利）逐次列出。 */
export function zoneLines(tz, first, last) {
  const z = zone(tz), head = ['BEGIN:VTIMEZONE', `TZID:${zoneId(tz)}`], end = Math.max(last, first + 5);
  if (z.formatter) head.push(`X-LIC-LOCATION:${z.name}`);
  // 從前一年看起，第一年一月的時間才查得到是哪一種時差；至少看五年，才分得出「第四個」和「最後一個」
  const list = z.formatter ? transitions(z, first - 1, end) : [], families = groupBy(list, (t) => [t.from, t.to, t.m, t.weekday, t.min].join());
  const out = families.flatMap((g) => (isRegular(g) ? ruleBlock(g, end) : g.flatMap(singleBlock)));
  // 標準規定至少要有一段 STANDARD；第一次換時差以前的時間也要查得到
  if (!list.some((t) => kindOf(t) === 'STANDARD' && t.year < first)) { const off = z.formatter ? z.offsetAt(toDay(first - 1, 1, 1) * DAY + DAY) : z.off; out.unshift(...observance('STANDARD', list.length ? toDay(first - 1, 1, 1) : 0, 0, off, off)); }
  return [...head, ...out, 'END:VTIMEZONE'];
}
