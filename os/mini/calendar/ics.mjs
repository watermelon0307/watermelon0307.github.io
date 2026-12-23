// 行事曆檔（.ics）的讀和寫：手機的行事曆、Google 日曆都用這種檔案。不碰畫面，可以單獨測（tools/link-test/m1.test.mjs）。
// 日期、時區對不對沿用 os/agenda-ics.mjs；這裡多拿結束時間、地點、說明和重複，寫出去的時候帶上重複與提醒。
import { parse } from '../../agenda-ics.mjs';
import { base, wall, plus, isKey, times } from './days.mjs';

const utf8 = new TextEncoder(), RULE = { day: 'FREQ=DAILY', week: 'FREQ=WEEKLY', week2: 'FREQ=WEEKLY;INTERVAL=2', month: 'FREQ=MONTHLY', year: 'FREQ=YEARLY' };
/** 一行最多 75 個位元組，超過要折行（規格 RFC 5545） */
function fold(line) { let out = '', n = 0; for (const c of line) { const b = utf8.encode(c).length; if (n + b > 75) { out += '\r\n '; n = 1; } out += c; n += b; } return out; }
const esc = (s) => String(s || '').replace(/\r\n?|\u2028|\u2029/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\p{Cs}]/gu, ' ').replace(/[\\,;]/g, (c) => '\\' + c).replace(/\n/g, '\\n');
const ukey = (w) => new Date(w).toISOString().slice(0, 10), flat = (k) => k.replaceAll('-', ''), stamp = (t) => new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
/** 會換日光節約時間的地方要寫時區，其他的寫 UTC 就好（讀的那一邊不用認得時區） */
const shifts = (tz, t) => { const y = new Date(t).getUTCFullYear(), off = (m) => { const at = Date.UTC(y, m, 1); return wall(at, tz) - at; }; return !!tz && off(0) !== off(6); };
const before = (m) => { const a = Math.abs(m), d = a >= 1440 && a % 1440 === 0; return (m > 0 ? '-' : '') + (d ? 'P' + a / 1440 + 'D' : 'PT' + (a % 60 === 0 && a ? a / 60 + 'H' : a + 'M')); };

/** 活動 → .ics 的內容。items 是 store 裡的 event */
export function write(items, name = '共同日程', now = Date.now()) {
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//WARMTH//Shared Calendar//ZH-TW', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:' + esc(name)];
  for (const x of items) {
    const t = base(x), d = x.data, tz = !t.all && d.repeat && shifts(d.tz, t.start) ? d.tz : null, local = (k, w) => flat(k) + 'T' + new Date(w).toISOString().slice(11, 16).replace(':', '') + '00', w0 = t.all ? 0 : wall(t.start, tz || d.tz);
    const at = (ms) => (tz ? ';TZID=' + tz + ':' + local(ukey(wall(ms, tz)), wall(ms, tz)) : ':' + stamp(ms));
    L.push('BEGIN:VEVENT', 'UID:' + x.id + '@warmth.local', 'DTSTAMP:' + stamp(now), 'SUMMARY:' + esc(x.title || '活動'));
    if (t.all) L.push('DTSTART;VALUE=DATE:' + flat(t.from), 'DTEND;VALUE=DATE:' + flat(plus(t.to, 1))); else L.push('DTSTART' + at(t.start), 'DTEND' + at(Math.max(t.end, t.start + 6e4)));
    if (d.repeat) {
      L.push('RRULE:' + RULE[d.repeat] + (isKey(d.stop) ? ';UNTIL=' + (t.all ? flat(d.stop) : stamp(new Date(d.stop + 'T23:59:59Z').getTime() - (w0 - t.start))) : ''));
      for (const k in d) if (/^x\d{4}-\d{2}-\d{2}$/.test(k)) { const on = k.slice(1); L.push('EXDATE' + (t.all ? ';VALUE=DATE:' + flat(on) : tz ? ';TZID=' + tz + ':' + local(on, w0) : ':' + stamp(Date.parse(on) + w0 % 864e5 - (w0 - t.start)))); }
    }
    if (d.place) L.push('LOCATION:' + esc(d.place)); if (x.body) L.push('DESCRIPTION:' + esc(x.body));
    for (const m of d.remind || []) L.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc(x.title || '活動'), 'TRIGGER:' + before(m), 'END:VALARM');
    L.push('END:VEVENT');
  }
  return [...L, 'END:VCALENDAR', ''].map(fold).join('\r\n');
}

// ---------- 讀 ----------
const say = (s, max) => s.replace(/\\([nN,;\\])/g, (m, c) => (c === 'n' || c === 'N' ? '\n' : c)).replace(/[\p{Cc}\p{Cs}\u2028-\u202e\u2066-\u2069]/gu, (c) => (c === '\n' ? c : ' ')).trim().slice(0, max);
const WD = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
/** 檔案的字 → [{ title, body, place, allDay, start, end, repeat, stop, skip:[日期鍵], tz, why }]。start、end：整天的是日期鍵（end 含當天），其他是毫秒 */
export function read(text, zone = Intl.DateTimeFormat().resolvedOptions().timeZone) {
  if (text.length > 4e6) throw new Error('這個檔案太大了，先在行事曆裡選一段時間再匯出。');
  if (!/BEGIN:VCALENDAR/i.test(text)) throw new Error('這不是行事曆檔。要選副檔名是 .ics 的檔案。');
  const raw = []; let ev = null, deep = 0;
  for (const line of text.replace(/^\uFEFF/, '').replace(/(\r\n|\n|\r)[ \t]/g, '').split(/\r\n|\n|\r/)) {
    const m = /^([A-Za-z0-9-]+)((?:;[^:"]*(?:"[^"]*"[^:"]*)*)?):(.*)$/.exec(line); if (!m) continue; const name = m[1].toUpperCase(), v = m[3];
    if (name === 'BEGIN') { if (v.toUpperCase() === 'VEVENT') ev = {}; else if (ev) deep++; continue; }
    if (name === 'END') { if (v.toUpperCase() === 'VEVENT') { if (ev) raw.push(ev); ev = null; deep = 0; } else if (deep) deep--; continue; }
    if (ev && !deep) { if (name === 'EXDATE') (ev.EXDATE ||= []).push([m[2], v]); else ev[name] ||= [m[2], v]; }
  }
  if (raw.length > 3000) throw new Error('這個檔案裡的活動太多了，先在行事曆裡選一段時間再匯出。');
  // 借用既有的解析：每個日期包成一個最小的活動，讓它判斷時區、日光節約時間和不存在的日期
  const some = (list) => { try { return parse(['BEGIN:VCALENDAR', 'VERSION:2.0', ...list.flatMap(([p, v], n) => ['BEGIN:VEVENT', 'UID:w' + n, 'SUMMARY:w' + n, 'DTSTART' + p + ':' + v, 'END:VEVENT']), 'END:VCALENDAR'].join('\r\n'), zone); } catch { return list.map(() => ({})); } };
  const dates = (list) => { const out = []; for (let i = 0; i < list.length; i += 200) out.push(...some(list.slice(i, i + 200))); return out.map((r) => (r.allDay && r.day ? { day: r.day } : r.dueAt ? { at: r.dueAt } : null)); };
  const live = raw.filter((e) => e.DTSTART && !/^CANCELLED$/i.test(e.STATUS?.[1].trim() || '')), starts = live.length ? dates(live.map((e) => e.DTSTART)) : [], ends = live.length ? dates(live.map((e) => e.DTEND || e.DTSTART)) : [], out = [], heads = new Map();
  live.forEach((e, i) => {
    const s = starts[i], z = ends[i]; if (!s) return;
    const tz = /TZID="?([^";:]+)/i.exec(e.DTSTART[0])?.[1] || zone, x = { title: say(e.SUMMARY?.[1] || '', 120).replace(/\s+/g, ' ') || '沒有名字的活動', body: say(e.DESCRIPTION?.[1] || '', 2000), place: say(e.LOCATION?.[1] || '', 120).replace(/\s+/g, ' '), allDay: !!s.day, skip: [], tz };
    if (s.day) { const last = z?.day ? plus(z.day, -1) : s.day; x.start = s.day; x.end = last > s.day ? last : s.day; }
    else { const p = /^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?/.exec(e.DURATION?.[1] || ''), long = p ? ((+p[1] || 0) * 10080 + (+p[2] || 0) * 1440 + (+p[3] || 0) * 60 + (+p[4] || 0)) * 6e4 : 0; x.start = s.at; x.end = e.DTEND ? Math.max(s.at, z?.at || s.at) : s.at + long; }
    const w = s.day ? Date.parse(s.day) : wall(s.at, tz), dow = new Date(w).getUTCDay(), on = (v) => v.replace(/^(\d{4})(\d\d)(\d\d).*$/, '$1-$2-$3');
    const exact = ([p, v]) => v.split(',').filter(Boolean).map((one) => { if (s.day || !/Z$/i.test(one)) return on(one); const u = dates([[p, one]])[0]; return u?.at ? ukey(wall(u.at, tz)) : on(one); });
    if (e['RECURRENCE-ID'] && e.UID) { heads.get(e.UID[1])?.forEach((h) => h.skip.push(...exact(e['RECURRENCE-ID']))); out.push(x); return; }   // 改過的那一次：原本的拿掉，新的單獨放
    const made = [x], r = Object.fromEntries((e.RRULE?.[1] || '').toUpperCase().split(';').filter(Boolean).map((p) => p.split('=')));
    if (r.FREQ) {
      const every = +(r.INTERVAL || 1), days = (r.BYDAY || WD[dow]).split(','), md = String(new Date(w).getUTCDate()), odd = r.BYSETPOS || r.BYWEEKNO || r.BYYEARDAY || r.BYHOUR || e.RDATE || (r.BYMONTHDAY && r.BYMONTHDAY !== md);
      x.repeat = odd ? null : r.FREQ === 'DAILY' && every === 1 && !r.BYDAY ? 'day' : r.FREQ === 'WEEKLY' && every <= 2 && days.every((d) => WD.includes(d)) ? (every === 2 ? 'week2' : 'week') : r.FREQ === 'MONTHLY' && every === 1 && !r.BYDAY ? 'month' : r.FREQ === 'YEARLY' && every === 1 && !r.BYDAY ? 'year' : null;
      if (!x.repeat) x.why = '重複的規則太特別，只放第一次';
      else {
        const moves = /^week/.test(x.repeat) ? [...new Set(days.map((d) => (WD.indexOf(d) - dow + 7) % 7))].sort((a, b) => a - b) : [0], n = Math.min(+r.COUNT || 0, 5000) - 1, first = ukey(w);
        x.skip = (e.EXDATE || []).flatMap(exact); if (r.UNTIL) [x.stop] = exact(['', r.UNTIL]);
        // 一共幾次 → 最後一次是哪天
        if (n >= 0) x.stop = /^week/.test(x.repeat) ? plus(first, Math.floor(n / moves.length) * 7 * every + moves[n % moves.length]) : x.repeat === 'day' ? plus(first, n) : times({ id: 'n', data: { start: first, allDay: true, repeat: x.repeat } }, first, '9998-12-31', Math.min(n + 1, 700)).at(-1)?.on;
        // 一週好幾天的，拆成每天各一個
        for (const move of moves) { if (move) made.push({ ...x, skip: [...x.skip], start: x.allDay ? plus(x.start, move) : x.start + move * 864e5, end: x.allDay ? plus(x.end, move) : x.end + move * 864e5 }); }
        if (!moves.includes(0)) made.shift();
      }
    }
    if (e.UID) heads.set(e.UID[1], made); out.push(...made);
  });
  if (!out.length) throw new Error('這個檔案裡沒有讀得懂的活動。');
  for (const x of out) if (x.repeat) { const d0 = new Date(x.allDay ? Date.parse(x.start) : wall(x.start, x.tz)).getUTCDay(); x.skip = [...new Set(x.skip)].filter((k) => isKey(k) && (!/^week/.test(x.repeat) || new Date(Date.parse(k)).getUTCDay() === d0)); }
  return out.sort((a, b) => (a.allDay ? Date.parse(a.start) : a.start) - (b.allDay ? Date.parse(b.start) : b.start));
}
