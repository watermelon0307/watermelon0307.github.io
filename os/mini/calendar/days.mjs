// 共同日程的日期算法。不碰畫面、不碰網路，可以單獨測（tools/link-test/m1.test.mjs）。
//
// 活動的時間放在 data：start、end 是 ISO 時刻，整天的活動是日期鍵（end＝最後一天，含當天）。
// repeat：day week week2 month year；stop＝重複到哪一天；'x2027-01-09': 1＝那一次拿掉；tz＝寫下活動的人的時區。
// 重複照「牆上的時間」算：每週六 14:00 遇到日光節約時間還是 14:00。每月 31 日碰到沒有 31 日的月份就跳過（跟手機行事曆一樣）。
import { dayKey, fromKey } from '../../social/time.mjs';

const DAY = 864e5, HERE = Intl.DateTimeFormat().resolvedOptions().timeZone;
const ukey = (w) => new Date(w).toISOString().slice(0, 10);
export const isKey = (k) => /^\d{4}-\d{2}-\d{2}$/.test(k || '') && !Number.isNaN(fromKey(k));
/** 日期鍵加幾天；兩個日期鍵差幾天 */
export const plus = (k, n) => ukey(Date.parse(k) + n * DAY);
export const gap = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);

// ---------- 時區：「牆上的時間」用同樣數字的 UTC 毫秒表示，加減日期不會被日光節約時間推走 ----------
const clocks = new Map();
function clockOf(tz) {
  if (!tz || tz === HERE) return null;
  if (!clocks.has(tz)) { let f = null; try { f = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch { /* 不認得的時區：當成這台裝置的 */ } clocks.set(tz, f); }
  return clocks.get(tz);
}
export function wall(t, tz) {
  const f = clockOf(tz); if (!f) { const d = new Date(t); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()); }
  const o = {}; for (const p of f.formatToParts(t)) o[p.type] = +p.value; return Date.UTC(o.year, o.month - 1, o.day, o.hour, o.minute);
}
export function moment(w, tz) {
  if (!clockOf(tz)) { const d = new Date(w); return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes()).getTime(); }
  const t = w - (wall(w, tz) - w); return t - (wall(t, tz) - w);
}

// ---------- 活動占哪幾天 ----------
/** 半夜才散的聚會算前一天的：結束在清晨六點前，不多占一天 */
function lastDay(start, end) { const a = dayKey(start); if (end <= start) return a; const e = new Date(end - 1), b = dayKey(e); return b > a && e.getHours() < 6 ? plus(b, -1) : b; }
/** 第一次的時間：{ all, start, end, from, to }。start、end 毫秒；from、to 是第一天、最後一天 */
export function base(x) {
  const d = x.data;
  if (d.allDay) { const from = isKey(String(d.start).slice(0, 10)) ? String(d.start).slice(0, 10) : dayKey(x.due), last = String(d.end || '').slice(0, 10), to = isKey(last) && last > from ? last : from; return { all: true, from, to, start: fromKey(from), end: fromKey(plus(to, 1)) }; }
  const start = Date.parse(d.start) || x.due || 0, end = Math.max(start, Date.parse(d.end) || start); return { all: false, start, end, from: dayKey(start), to: lastDay(start, end) };
}
const STEP = { day: 1, week: 7, week2: 14 };
/** 從 a 到 b（日期鍵，含頭尾）的每一次：{ x, on, all, start, end, from, to }。on＝這一次的名字（照活動自己的時區），改或拿掉一次都用它 */
export function times(x, a, b, most = 400) {
  const t = base(x), d = x.data, out = [], len = gap(t.from, t.to), long = t.end - t.start, tz = t.all ? null : d.tz, w0 = t.all ? Date.parse(t.from) : wall(t.start, tz), o = new Date(w0);
  const put = (w) => { const on = ukey(w); if (d['x' + on]) return; const start = t.all ? fromKey(on) : moment(w, tz), end = t.all ? fromKey(plus(on, len + 1)) : start + long, from = t.all ? on : dayKey(start), to = t.all ? plus(on, len) : lastDay(start, end); if (to >= a && from <= b) out.push({ x, on, all: t.all, start, end, from, to }); };
  if (!d.repeat) { put(w0); return out; }
  const A = Date.parse(a) - (len + 2) * DAY, last = Math.min(Date.parse(b) + 2 * DAY, d.stop ? Date.parse(d.stop) + DAY : Infinity), near = new Date(A), months = (near.getUTCFullYear() - o.getUTCFullYear()) * 12 + near.getUTCMonth() - o.getUTCMonth();
  let n = Math.max(0, STEP[d.repeat] ? Math.floor((A - w0) / (STEP[d.repeat] * DAY)) : d.repeat === 'month' ? months : Math.floor(months / 12));
  for (let i = 0; i < 800 && out.length < most; i++, n++) {
    const w = STEP[d.repeat] ? w0 + n * STEP[d.repeat] * DAY : Date.UTC(o.getUTCFullYear() + (d.repeat === 'year' ? n : 0), o.getUTCMonth() + (d.repeat === 'month' ? n : 0), o.getUTCDate(), o.getUTCHours(), o.getUTCMinutes());
    if (w >= last) break;
    if (new Date(w).getUTCDate() === o.getUTCDate() || STEP[d.repeat]) put(w);
  }
  return out;
}
/** t 之後還沒結束的下一次；沒有就 null */
export function next(x, t) { const a = dayKey(t); return times(x, a, plus(a, x.data.repeat === 'year' ? 3000 : 400), 60).find((o) => (o.all ? o.end : Math.max(o.end, o.start + 6e4)) > t) || null; }
/** 那一天的那一次；日期對不上（活動改過時間）就給最近的一次 */
export function onDay(x, on, t = Date.now()) { return (on && times(x, plus(on, -40), plus(on, 40)).find((o) => o.on === on)) || (on && isKey(on) && next(x, fromKey(on))) || next(x, t) || times(x, '1970-01-01', dayKey(t)).at(-1) || { x, on: base(x).from, ...base(x) }; }

// ---------- 一週裡的長條怎麼排 ----------
/** list＝這幾天的活動；days＝七個日期鍵；most＝最多幾排。回傳 { bars:[{ o, at, span, lane, head, tail }], more:[每天放不下幾個] } */
export function lanes(list, days, most) {
  const a = days[0], z = days[days.length - 1], busy = [], bars = [], more = days.map(() => 0), wide = (o) => gap(o.from, o.to);
  for (const o of list.filter((o) => o.to >= a && o.from <= z).sort((p, q) => (p.from < a ? a : p.from).localeCompare(q.from < a ? a : q.from) || wide(q) - wide(p) || q.all - p.all || p.start - q.start || (p.x.id < q.x.id ? -1 : 1))) {
    const at = Math.max(0, gap(a, o.from)), to = Math.min(days.length - 1, gap(a, o.to)); let lane = 0;
    while (busy[lane]?.some(([p, q]) => p <= to && q >= at)) lane++;
    (busy[lane] ||= []).push([at, to]);
    if (lane >= most) { for (let i = at; i <= to; i++) more[i]++; continue; }
    bars.push({ o, at, span: to - at + 1, lane, head: o.from >= a, tail: o.to <= z });
  }
  return { bars, more };
}

// ---------- 農曆 ----------
const NUM = '一二三四五六七八九十', MON = ['正', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];
const cn = (n) => (n <= 10 ? '初' + NUM[n - 1] : n < 20 ? '十' + NUM[n - 11] : n === 20 ? '二十' : n < 30 ? '廿' + NUM[n - 21] : '三十');
let moon; const seen = new Map(), dark = new Map();
/** 第 n 個新月是臺北的哪一天（2000 年 1 月 6 日是第 0 個；Meeus《Astronomical Algorithms》第 49 章，誤差約一分鐘）。
    瀏覽器自己的農曆，新月落在半夜前後就會差一天，2027 和 2030 年的春節都是錯的，所以初一自己算，只問瀏覽器那是幾月 */
function newMoon(n) {
  if (dark.has(n)) return dark.get(n);
  const s = (x) => Math.sin(x * Math.PI / 180), T = n / 1236.85, E = 1 - .002516 * T, M = 2.5534 + 29.1053567 * n, m = 201.5643 + 385.81693528 * n + .0107582 * T * T, F = 160.7108 + 390.67050284 * n - .0016118 * T * T;
  const t = 2451550.09766 + 29.530588861 * n + .00015437 * T * T - .4072 * s(m) + .17241 * E * s(M) + .01608 * s(2 * m) + .01039 * s(2 * F) + .00739 * E * s(m - M) - .00514 * E * s(m + M) + .00208 * E * E * s(2 * M) - .00111 * s(m - 2 * F) - .00057 * s(m + 2 * F)
    + .00056 * E * s(2 * m + M) - .00042 * s(3 * m) + .00042 * E * s(M + 2 * F) + .00038 * E * s(M - 2 * F) - .00024 * E * s(2 * m - M) - .00017 * s(124.7746 - 1.56375588 * n) - .00007 * s(m + 2 * M)
    + .000325 * s(299.77 + .107408 * n) + .000165 * s(251.88 + .016321 * n) + .000164 * s(251.83 + 26.651886 * n) + .000126 * s(349.42 + 36.412478 * n) + .00011 * s(84.66 + 18.206239 * n);
  const k = ukey((t - 2440587.5) * DAY - 7e4 + 8 * 36e5); if (dark.size > 400) dark.clear(); dark.set(n, k); return k;
}
/** 農曆：{ year, month, leap, day, text:'初一', full:'十一月十五' }；瀏覽器沒有農曆就 null */
export function lunar(k) {
  if (seen.has(k)) return seen.get(k);
  let out = null;
  try {
    moon ||= new Intl.DateTimeFormat('en-u-ca-chinese', { timeZone: 'Asia/Taipei', year: 'numeric', month: 'numeric', day: 'numeric' });
    const n = Math.round(gap('2000-01-06', k) / 29.530588861), first = [n + 1, n, n - 1].map(newMoon).find((f) => f <= k), o = {}; for (const p of moon.formatToParts(Date.parse(first) + 14 * DAY + 4 * 36e5)) o[p.type] = p.value;
    const month = parseInt(o.month, 10), day = gap(first, k) + 1, leap = /bis/.test(o.month), name = (leap ? '閏' : '') + MON[month - 1] + '月';
    if (month && day) out = { year: +o.relatedYear, month, leap, day, text: day === 1 ? name : cn(day), name, full: name + cn(day) };
  } catch { /* 這個瀏覽器沒有農曆 */ }
  if (seen.size > 2000) seen.clear(); seen.set(k, out); return out;
}
/** 干支：丙午年 */
export const ganzhi = (y) => '甲乙丙丁戊己庚辛壬癸'[(y + 6) % 10] + '子丑寅卯辰巳午未申酉戌亥'[(y + 8) % 12] + '年';

// ---------- 節氣：太陽走到 15 度的倍數那一天（視黃經的近似式，誤差約一刻鐘） ----------
const TERM = ['春分', '清明', '穀雨', '立夏', '小滿', '芒種', '夏至', '小暑', '大暑', '立秋', '處暑', '白露', '秋分', '寒露', '霜降', '立冬', '小雪', '大雪', '冬至', '小寒', '大寒', '立春', '雨水', '驚蟄'];
function sun(t) {
  const T = ((t + 69e3) / DAY - 10957.5) / 36525, r = Math.PI / 180, M = (357.52911 + 35999.05029 * T - .0001537 * T * T) * r, o = (125.04 - 1934.136 * T) * r;
  return (((280.46646 + 36000.76983 * T + .0003032 * T * T + (1.914602 - .004817 * T) * Math.sin(M) + (.019993 - .000101 * T) * Math.sin(2 * M) + .000289 * Math.sin(3 * M) - .00569 - .00478 * Math.sin(o)) % 360) + 360) % 360;
}
export function term(k) { const t = Date.parse(k) - 8 * 36e5, a = Math.floor(sun(t) / 15), b = Math.floor(sun(t + DAY) / 15); return a === b ? '' : TERM[b % 24]; }

// ---------- 節日 ----------
const SUN = { '01-01': '元旦', '02-14': '情人節', '04-04': '兒童節', '05-01': '勞動節', '08-08': '父親節', '10-31': '萬聖節', '12-24': '平安夜', '12-25': '聖誕節' }, MOON = { '1-1': '春節', '1-15': '元宵', '5-5': '端午', '7-7': '七夕', '7-15': '中元', '8-15': '中秋', '9-9': '重陽' };
const RED = new Set(['元旦', '除夕', '春節', '清明', '勞動節', '端午', '中秋']);
/** 日期底下那一行小字：節日 → 節氣 → 農曆。red＝印成紅字的日子 */
export function almanac(k) {
  const l = lunar(k), md = k.slice(5), d = new Date(Date.parse(k)), t = term(k);
  const name = (l && !l.leap && MOON[l.month + '-' + l.day]) || (l && l.month === 12 && lunar(plus(k, 1))?.month === 1 && '除夕') || SUN[md] || (md.startsWith('05') && d.getUTCDay() === 0 && d.getUTCDate() > 7 && d.getUTCDate() < 15 && '母親節') || '';
  return { name: name || t, day: name || t || l?.text || '', term: t, lunar: l, red: RED.has(name) || t === '清明' || (l?.month === 1 && !l.leap && l.day <= 3) };
}

// ---------- 一句話變成活動 ----------
const C2N = (s) => { if (/^\d+$/.test(s)) return +s; const [a, b] = s.includes('十') ? s.split('十') : [null, s], n = (c) => '零一二三四五六七八九'.indexOf(c === '兩' ? '二' : c); return a === null ? n(b) : (a ? n(a) : 1) * 10 + (b ? n(b) : 0); };
const N = '(\\d{1,2}|[一二兩三四五六七八九]?十[一二三四五六七八九]?|[一二兩三四五六七八九])', PART = '(凌晨|清晨|早上|上午|中午|下午|傍晚|晚上|今晚|明晚|明早|今早|晚)?\\s*';   // lint-ok 這幾行是比對用的式子
const CLOCK = PART + '(?:(\\d{1,2})[:：](\\d{2})|' + N + '\\s*點(?:(半)|(\\d{1,2}|[一二三四五]?十[一二三四五六七八九]?|[一二三四五六七八九])\\s*分?)?(?:鐘|整)?)';   // lint-ok
const SPAN = new RegExp(CLOCK + '(?:\\s*(?:到|至|[-~～–])\\s*' + CLOCK + ')?'), TO = '(?:\\s*(?:到|至|[-~～–])\\s*(?:(\\d{1,2})\\s*[月/]\\s*)?(\\d{1,2})(?![\\d:：點])\\s*[日號]?)?';
/** 「星期六下午兩點到四點 看展」→ { title, day, last, allDay, start, end, dated }。沒寫日期就是 day 那一天，沒寫時間就是整天 */
export function speak(text, day, now = Date.now()) {
  let s = ' ' + String(text).replace(/\s+/g, ' ').replace(/(\d{1,2})\s*([-~～–到至])\s*(\d{1,2}\s*點)/, '$1點$2$3') + ' ', k = null, last = null, t = null, u = null;
  const today = dayKey(now), year = +today.slice(0, 4), dow = new Date(Date.parse(today)).getUTCDay() || 7;
  // 後面接「的」是在形容東西（12 點的電影），時間照用，字留著
  const cut = (re, fn) => { const m = re.exec(s); if (!m || fn(m) === false) return false; const end = m.index + m[0].length; if (s[end] !== '的') s = s.slice(0, m.index) + ' ' + s.slice(end); return true; };
  const mk = (y, m, d) => { const r = y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0'); return isKey(r) ? r : null; };
  const md = (y, m, d, m2, d2) => { let r = mk(y || year, m, d); if (!y && r && r < plus(today, -60)) r = mk(year + 1, m, d); if (!r) return false; k = r; if (d2) { const z = mk(+r.slice(0, 4), m2 || m, d2); if (z > r && gap(r, z) < 60) last = z; } return true; };
  cut(new RegExp('(\\d{4})\\s*[年/.-]\\s*(\\d{1,2})\\s*[月/.-]\\s*(\\d{1,2})\\s*[日號]?' + TO), (m) => md(+m[1], +m[2], +m[3], +m[4], +m[5])) || cut(new RegExp('(\\d{1,2})\\s*[月/]\\s*(\\d{1,2})\\s*[日號]?' + TO), (m) => md(0, +m[1], +m[2], +m[3], +m[4]))
    || cut(/(下|這|本)?個?週末/, (m) => { k = plus(today, 6 - dow + (m[1] === '下' ? 7 : dow === 7 && !m[1] ? 7 : 0)); last = plus(k, 1); })
    || cut(/(下下|下|這|本)?個?(?:星期|禮拜|週|周)([一二三四五六日天])/, (m) => { const w = '一二三四五六日'.indexOf(m[2] === '天' ? '日' : m[2]) + 1; k = m[1] ? plus(today, w - dow + (m[1] === '下' ? 7 : m[1] === '下下' ? 14 : 0)) : plus(today, (w - dow + 7) % 7); })
    || cut(/(大後天|後天|明天|今天)/, (m) => { k = plus(today, { 今天: 0, 明天: 1, 後天: 2, 大後天: 3 }[m[1]]); })
    || cut(/^\s*(\d{1,2})\s*[日號](?![碼電線店館])/, (m) => { const d = +m[1], past = d < +today.slice(8), n = new Date(Date.UTC(year, +today.slice(5, 7) - 1 + (past ? 1 : 0), d)); if (n.getUTCDate() !== d) return false; k = ukey(n.getTime()); });
  // 一天裡的第幾分鐘。沒說早晚的「三點」是下午三點
  const read = (m, i) => { const p = m[i] || '', h0 = m[i + 1] ? +m[i + 1] : C2N(m[i + 3]), mi = m[i + 1] ? +m[i + 2] : m[i + 4] ? 30 : m[i + 5] ? C2N(m[i + 5]) : 0; let h = h0; if (h > 24 || mi > 59) return null; if (!k && /今|明/.test(p)) k = plus(today, /明/.test(p) ? 1 : 0); if (/下午|傍晚|晚/.test(p) ? h < 12 : /中午/.test(p) ? h < 6 : !p && !m[i + 1] && h > 0 && h < 7) h += 12; else if (/凌晨/.test(p) && h === 12) h = 0; return h * 60 + mi; };
  cut(SPAN, (m) => { t = read(m, 1); if (t == null) return false; if (!m[8] && !m[10]) return true; u = read(m, 7); if (u == null) return true; if (!m[7]) u %= 720; while (u <= t) u += m[7] ? 1440 : 720; return true; });
  const title = s.replace(/\s+/g, ' ').replace(/^[\s，,、。:：]+|[\s，,、。:：]+$/g, '').trim(), on = k || day || today, clock = (m) => { const [y, mo, d] = on.split('-').map(Number); return new Date(y, mo - 1, d, 0, m).getTime(); };
  return t == null ? { title, allDay: true, day: on, last: last || on, dated: !!k } : { title, allDay: false, day: on, last: on, dated: !!k, start: clock(t), end: clock(u ?? t + 60) };
}
