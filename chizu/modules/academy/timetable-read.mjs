// 課表匯入的讀法：貼上的文字、從網頁或試算表複製的表格、照片辨識出來的文字框、.ics。全部變成同一種「課」：
//   { title, day 1～7, from, to, parity, room, teacher, line 原文 }
// 只負責讀，不寫任何資料；讀不懂的行放在 left，讓使用者自己補。
import { periodTime, periods as nowPeriods } from './terms.mjs';

const DAY = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 7, 天: 7, 月: 1, 火: 2, 水: 3, 木: 4, 金: 5, 土: 6, 월: 1, 화: 2, 수: 3, 목: 4, 금: 5, 토: 6, 일: 7, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6, sun: 7 };
const ZH_DAY = '(?:星期|週|周|禮拜)\\s*([一二三四五六日天])', EN_DAY = '\\b(mon|tue|wed|thu|fri|sat|sun)[a-z]*\\b';
const TIME = '(\\d{1,2})[:：](\\d{2})', RANGE = new RegExp(`${TIME}\\s*(?:[-–—~～至到]|\\s)\\s*${TIME}`);
const ROOM = /(?:^|\s)((?:[A-Z]{1,4}[- ]?\d{2,4}[A-Z]?)|(?:[\u4e00-\u9fff]{1,6}(?:教室|大樓|樓|館|廳|室|中心)\s?[A-Z]?\d{0,4})|(?:[\u4e00-\u9fff]{1,3}\d{3,4}))(?=\s|$)/;
const TEACHER = /(?:^|\s)([\u4e00-\u9fff]{1,4}\s?(?:老師|教授|講師))(?=\s|$)/;
const pad = (h, m) => String(h).padStart(2, '0') + ':' + m;
const tidy = (s) => String(s || '').replace(/[\u3000\u00a0]/g, ' ').replace(/[（]/g, '(').replace(/[）]/g, ')').replace(/[，、]/g, ' ').replace(/[ \t]+/g, ' ').trim();
/** 儲存格開頭的星期：「一」「週一」「(一)」「Mon」「月」都算 */
export function headDay(cell) { const s = tidy(cell).replace(/[()]/g, '').toLowerCase(), m = s.match(/^(?:星期|週|周|禮拜)?([一二三四五六日天月火水木金土월화수목금토일])(?:曜日?|요일)?$/) || s.match(/^(mon|tue|wed|thu|fri|sat|sun)/); return m ? DAY[m[1]] : null; }

/** 「34」「3-4」「3,4」「第3~4節」→ [3, 4]。只收節次表裡有的 */
function periodSpan(s, list) {
  const m = s.match(/第?\s*([0-9]{1,2}|[A-Z])\s*(?:節)?\s*(?:[-–—~～至到,]\s*第?\s*([0-9]{1,2}|[A-Z]))?\s*節?/); if (!m) return null;
  if (m[1].length === 2 && !m[2] && !periodTime(m[1], null, list)) return [m[1][0], m[1][1]];   // 「(一)34」是第 3、4 節
  return [m[1], m[2] || m[1]];
}
function details(rest) {
  let s = ' ' + rest + ' '; const room = s.match(ROOM); if (room) s = s.replace(room[1], ' ');
  const teacher = s.match(TEACHER); if (teacher) s = s.replace(teacher[1], ' ');
  const odd = /[(\s](單週|單周|雙週|雙周)[)\s]/.exec(s); if (odd) s = s.replace(odd[1], ' ');
  return { room: room ? room[1].trim() : '', teacher: teacher ? teacher[1].trim() : '', parity: odd ? (odd[1][0] === '單' ? 'odd' : 'even') : 'every', title: s.replace(/\(\s*\)/g, ' ').replace(/^[\s\-–—|:：·.]+|[\s\-–—|:：·.]+$/g, '').replace(/\s+/g, ' ').trim() };
}

/** 一行一堂課：「週一 3-4 日文會話 E301」「日文會話 (一)34 E301 王老師」「星期二 10:10-12:00 微積分」 */
export function readLine(line, list = nowPeriods()) {
  let s = tidy(line); const d = s.match(new RegExp(ZH_DAY)) || s.match(/\(([一二三四五六日])\)/) || s.match(new RegExp(EN_DAY, 'i')) || s.match(/^([一二三四五六日])(?=\s*\d)/); if (!d) return null;
  const day = DAY[d[1].toLowerCase()], after = s.slice(d.index + d[0].length), time = s.match(RANGE); let when = null, rest;
  if (time) { when = { from: pad(time[1], time[2]), to: pad(time[3], time[4]) }; rest = s.replace(time[0], ' ').replace(d[0], ' '); }
  else { const p = periodSpan(after.match(/^\s*第?\s*[0-9A-Z][^\u4e00-\u9fff]*節?/)?.[0] || '', list); if (!p) return null; when = periodTime(p[0], p[1], list); const m = after.match(/^\s*第?\s*(?:[0-9]{1,2}|[A-Z])\s*節?\s*(?:[-–—~～至到,]\s*第?\s*(?:[0-9]{1,2}|[A-Z])(?![\w]))?\s*節?/); rest = s.slice(0, d.index) + ' ' + after.slice(m ? m[0].length : 0); }
  if (!when || when.from >= when.to) return null;
  const x = details(rest); return x.title ? { ...x, day, ...when, line } : null;
}

/** 表格：第一列是星期，第一欄是節次或時間，格子裡寫課名（換行後是教室、老師） */
export function readGrid(rows, list = nowPeriods()) {
  const top = rows.findIndex((r) => r.filter((c) => headDay(c)).length >= 3); if (top < 0) return null;
  const days = rows[top].map(headDay), slots = [];
  rows.slice(top + 1).forEach((r, i) => {
    const head = tidy(r[0]), t = head.match(RANGE), p = t ? null : periodSpan(head, list), when = t ? { from: pad(t[1], t[2]), to: pad(t[3], t[4]) } : (p && periodTime(p[0], p[1], list)) || (list[i] ? { from: list[i].from, to: list[i].to } : null); if (!when) return;
    r.forEach((cell, c) => { const text = tidy(String(cell || '').replace(/\n/g, ' ')); if (!days[c] || !text || /^[-–—.、無]+$/.test(text) || (c === 0 && !days[0])) return; const x = details(text); if (x.title) slots.push({ ...x, day: days[c], ...when, line: text }); });
  });
  return merge(slots);
}
/** 連堂：同一天、同一門課、中間只隔下課時間，合成一堂 */
export function merge(slots) {
  const key = (s) => `${s.day}|${s.title}|${s.parity}`, out = [];
  for (const s of [...slots].sort((a, b) => a.day - b.day || (a.from < b.from ? -1 : 1))) {
    const last = out.findLast?.((o) => key(o) === key(s)) || [...out].reverse().find((o) => key(o) === key(s));
    if (last && toMin(s.from) - toMin(last.to) <= 25) { last.to = s.to > last.to ? s.to : last.to; last.room ||= s.room; last.teacher ||= s.teacher; } else out.push({ ...s });
  }
  return out;
}
const toMin = (t) => +t.slice(0, 2) * 60 + +t.slice(3);

/** 貼上的文字。有定位字元或直線分隔、且有一列是星期，就當表格讀；否則一行一堂 */
export function readTimetable(text, list = nowPeriods()) {
  const src = String(text || '').replace(/\r/g, ''), lines = src.split('\n').filter((l) => l.trim());
  const sep = lines.some((l) => l.includes('\t')) ? '\t' : lines.filter((l) => l.includes('|')).length > 2 ? '|' : null;
  if (sep) { const grid = readGrid(lines.map((l) => (sep === '|' ? l.replace(/^\s*\|/, '').replace(/\|\s*$/, '') : l).split(sep)).filter((r) => !r.every((c) => /^[\s:-]*$/.test(c))), list); if (grid?.length) return { slots: grid, left: [], by: 'table' }; }
  const slots = [], left = []; for (const l of lines) { const s = readLine(l, list); if (s) slots.push(s); else left.push(l.trim()); }
  return { slots: merge(slots), left, by: 'lines' };
}

/** 照片辨識的文字框：先找星期那一列定出每一欄的中心，再把下面的字放進最近的欄 */
export function readBoxes(boxes, list = nowPeriods()) {
  const all = boxes.filter((b) => b.box && tidy(b.text)).map((b) => ({ text: tidy(b.text), x: b.box.x + b.box.w / 2, y: b.box.y + b.box.h / 2, h: b.box.h })), heads = all.filter((b) => headDay(b.text));
  const row = heads.map((h) => heads.filter((o) => Math.abs(o.y - h.y) < Math.max(h.h, o.h) * 1.2)).sort((a, b) => b.length - a.length)[0] || [];
  if (row.length < 3) return readTimetable(boxes.map((b) => b.text).join('\n'), list);
  const cols = [...row].sort((a, b) => a.x - b.x), gap = (cols.at(-1).x - cols[0].x) / (cols.length - 1), below = all.filter((b) => b.y > row[0].y + row[0].h && !row.includes(b)), left = [];
  const rows = below.filter((b) => b.x < cols[0].x - gap / 2).map((b) => { const t = b.text.match(RANGE), p = t ? null : periodSpan(b.text, list), when = t ? { from: pad(t[1], t[2]), to: pad(t[3], t[4]) } : p && periodTime(p[0], p[1], list); return when && { ...when, y: b.y }; }).filter(Boolean);
  if (!rows.length) return { slots: [], left: below.map((b) => b.text), by: 'photo' };
  const cells = new Map();
  for (const b of below.filter((x) => x.x >= cols[0].x - gap / 2).sort((a, c) => a.y - c.y)) {
    const c = cols.reduce((a, o) => (Math.abs(o.x - b.x) < Math.abs(a.x - b.x) ? o : a)), r = rows.reduce((a, o) => (Math.abs(o.y - b.y) < Math.abs(a.y - b.y) ? o : a)), k = headDay(c.text) + '|' + r.from;
    cells.set(k, { day: headDay(c.text), from: r.from, to: r.to, text: (cells.get(k)?.text ? cells.get(k).text + ' ' : '') + b.text });
  }
  const slots = []; for (const c of cells.values()) { const x = details(c.text); if (x.title) slots.push({ ...x, day: c.day, from: c.from, to: c.to, line: c.text }); else left.push(c.text); }
  return { slots: merge(slots), left, by: 'photo' };
}

/** .ics（cal 的 parseICS 結果）→ 課。只收每週重複、有時間的；其他的照一般日程匯入比較合適，回報數量 */
export function fromICS(parsed) {
  const slots = [], left = [];
  for (const e of parsed.events || []) {
    const r = e.recurrence; if (e.allDay || !e.startAt || r?.freq !== 'weekly') { left.push(e.title || '沒有標題'); continue; }
    const day0 = ((new Date(e.startAt.slice(0, 10) + 'T12:00:00Z').getUTCDay() + 6) % 7) + 1;
    for (const day of r.byWeekday?.length ? r.byWeekday : [day0]) slots.push({ title: e.title || '課', day, from: e.startAt.slice(11, 16), to: (e.endAt || e.startAt).slice(11, 16), parity: (r.interval || 1) === 2 ? 'odd' : 'every', room: e.location || '', teacher: '', line: e.title });
  }
  return { slots: merge(slots), left, by: 'ics' };
}
