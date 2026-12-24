// 沒有模型時的排程句：一次挪很多個、複製一整週、排進空檔、往回排、臨時有事、旅行模式、哪天最忙。
// 讀得出來就回 { args, score, ask }；看起來像、但少了關鍵的（挪多久、貼到哪天、忙到幾點）就問，不替使用者決定。
import { calTz, occurrences, openTasks } from '../../../core/agenda.mjs';
import { addDays, dateOf, diffDays, endOfMonth, mins, minsToTime, weekday } from '../../../core/time.mjs';
import { titleOf } from '../../../core/registry.mjs';
import { parseSchedule, parseQuery, parseWhen } from '../../../nl/index.mjs';
import { QTY, num } from '../../../nl/number.mjs';
import { ZONES } from '../../../nl/lexicon.mjs';
import { fold } from '../../../nl/fold.mjs';
import { findCity, CITIES } from '../../calc/cities.mjs';
import { readWork, spanIn } from './work.mjs';
import { localTime, sayDay } from './words.mjs';

const trim = (s) => String(s).trim().replace(/[。.!！~～\s]+$/, ''), ctxOf = (c) => ({ ...c, tz: calTz(), last: null }), day0 = (c) => dateOf(c.now), later = (a, b) => (a > b ? a : b);
// 「幫我把……」是叫芝芝做事，後面才是要做的
const PLEASE = /^(?:請|麻煩|拜託|可以|能不能|能否|你|幫忙|(?:幫|替)我們?|我想要?|我要|想要?|把|將|\s)+/, bare = (s) => trim(s).replace(PLEASE, '').replace(/(?:好嗎|可以嗎|嗎|吧|謝謝)[?？]?$/, '');
const PLAN = '(?:行程|日程|行事曆|日曆|安排|排程)', EVERY = /(?:全部|全都|通通|統統|都|一起|所有的?|整個|每一?個|一律)/g, ASKING = /[?？]\s*$|怎麼|如何|為什麼|什麼(?!時候都)/;

// ---- 說的是哪些日程 ----
/** 「下週的會議」「今天下午所有的行程」→ { from, to, after, before, query, many }；many：說的是一大批，不是某一個 */
function groupIn(what, c, all = what) {
  const w = parseWhen(what, c), span = spanIn(what.replace(/(?:剩下|接下來|之後)(?=的)/, ''), c), left = (w?.span ? what.slice(0, w.span[0]) + what.slice(w.span[1]) : what).replace(/接下來|未來|剩下|之後|這幾天|\d+\s*天/g, ''), name = left.replace(EVERY, '').replace(/^[的\s]+|[的\s]+$/g, ''), query = name.replace(new RegExp(`的?${PLAN}$`), '').replace(/^的|的$/g, '').trim();
  const part = span && span.from === span.to ? parseQuery(`${what.slice(w?.span?.[0] ?? 0, w?.span?.[1] ?? undefined)}的行程`, c)?.filters || {} : {};
  return { ...(span || { from: null, to: null }), after: part.timeFrom || null, before: part.timeTo || null, query, many: new RegExp(EVERY.source).test(all) || (!query && new RegExp(PLAN).test(what)) };
}
const groupArgs = (g, c) => ({ ...(g.query && { query: g.query }), ...(g.from && { from: later(g.from, day0(c)), to: g.to }), ...(g.after && { after: g.after }), ...(g.before && { before: g.before }) });
const askGroup = (c) => { const t = day0(c), sun = addDays(t, 7 - weekday(t)); return { field: 'from', type: 'pick', text: '要挪哪一段時間的？', options: [['今天', t, t], ['這週', t, sun], ['下週', addDays(sun, 1), addDays(sun, 7)], ['這個月', t, endOfMonth(t)]].map(([label, a, b]) => ({ label, value: `${a}/${b}` })), apply: (a, v) => { const [from, to] = String(v).split('/'); Object.assign(a, { from, to }); } }; };

// ---- 批量改期 ----
const UNIT = '(?:天|日|個?(?:週|周|星期|禮拜)|個?(?:小時|鐘頭)|分鐘|分|刻鐘)', WAY = '(?:往|向)?(?:後|前)|延後|順延|延遲|延|提前|提早', MOVED = '(?:挪|移|延|推|調|搬|順延)?(?:動)?';
const SHIFT = new RegExp(`^(?<what>.+?)(?:都|全部|一起|再)*(?<way>${WAY})${MOVED}\\s*(?<n>${QTY})\\s*(?<unit>${UNIT})(?<half>半)?(?:就好)?$`), SHIFT_BARE = new RegExp(`^(?<what>.+?)(?:都|全部|一起|再)*(?<way>${WAY})${MOVED}$`), SHIFT_TO = /^(?<what>.+?)(?:都|全部|一起|整個)*(?:挪|移|延|改|搬|調|順延)(?:動)?(?:到|至|去)(?<to>.+)$/;
const amount = (n, unit, half) => { const v = num(n) + (half ? 0.5 : 0); return /週|周|星期|禮拜/.test(unit) ? { days: Math.round(v * 7) } : /天|日/.test(unit) ? { days: Math.round(v) } : { minutes: Math.round(v * (/刻/.test(unit) ? 15 : /分/.test(unit) ? 1 : 60)) }; };
const signed = (by, way) => { const k = /前|早/.test(way) ? -1 : 1; return Object.fromEntries(Object.entries(by).map(([u, v]) => [u, v * k])); };
const HOW_FAR = [['一小時', { minutes: 60 }], ['一天', { days: 1 }], ['一週', { days: 7 }]];
/** 「下週的行程都往後挪一天」：一次動很多個。只說一個名字的（「把讀書會往後一週」）交給 reschedule_event */
export function shiftMany(text, ctx) {
  const c = ctxOf(ctx), s = bare(text); if (ASKING.test(s) || /待辦|任務|筆記/.test(s)) return null;
  const m = SHIFT.exec(s)?.groups, to = !m && SHIFT_TO.exec(s)?.groups, half = !m && !to && SHIFT_BARE.exec(s)?.groups, said = m || to || half, g = said && groupIn(said.what, c, s); if (!g?.many) return null;
  const args = groupArgs(g, c), ask = g.from || g.query ? [] : [askGroup(c)];
  if (m) Object.assign(args, signed(amount(m.n, m.unit, m.half), m.way));
  if (to) { const at = spanIn(to.to, c); if (!at || !g.from || at.from === g.from) return null; args.days = diffDays(g.from, at.from); }
  if (half) ask.push({ field: 'days', type: 'pick', text: `要${/前|早/.test(half.way) ? '提前' : '往後挪'}多久？`, options: HOW_FAR.map(([label]) => ({ label, value: label })), apply: (a, v) => { delete a.days; const by = HOW_FAR.find(([l]) => l === v)?.[1]; if (by) Object.assign(a, signed(by, half.way)); } });
  return { args, score: ask.length ? 0.88 : 0.94, ask };
}

// ---- 複製 ----
const COPY = [/^(?:複製|拷貝)(?<what>.+?)(?:貼)?(?:到|至|去|給)(?<to>.+)$/, /^(?<what>.+?)(?:複製|拷貝|照抄)(?:一份|一次)?(?:過去|過來)?(?:貼)?(?:到|至|去|給)(?<to>.+)$/, /^(?<to>.+?)(?:也|就)?(?:照|比照|沿用|複製|跟|和)(?<what>.+?)(?:再?排(?:一次|一遍)?|一樣|一份)?$/];
/** 「複製這週的行程到下週」。整週的對齊星期；只說一個名字的，複製那一個 */
export function copyMany(text, ctx, find) {
  const c = ctxOf(ctx), s = bare(text), m = COPY.map((re) => re.exec(s)?.groups).find(Boolean); if (!m || ASKING.test(s) || /待辦|任務|筆記|文件|檔案/.test(s)) return null;
  const to = spanIn(m.to, c), g = groupIn(m.what, c); if (!to) return null;
  // 「下週跟這週一樣」要有「行程」這種字，或本來就是在說複製，不然可能只是在聊天
  if (g.from && !g.query) { if (!/複製|拷貝|照抄/.test(s) && !(new RegExp(PLAN).test(s) && /照|沿用|一樣/.test(s))) return null; const days = diffDays(g.from, g.to) + 1; return to.from === g.from ? null : { args: { from: g.from, days, to: alignWeek(g.from, to, days) }, score: 0.94 }; }
  if (!g.query || !/複製|拷貝|照抄/.test(s)) return null; return find(g.query, g.from === g.to ? g.from : null, (o) => ({ id: o.event.id, to: to.from === to.to ? to.from : alignWeek(dateOf(o.startAt), to, 7) }), 0.93);
}
const alignWeek = (from, to, days) => (days < 7 || diffDays(to.from, to.to) < 6 ? to.from : addDays(to.from, (weekday(from) - weekday(to.from) + 7) % 7));

// ---- 排進空檔 ----
const ARRANGE = /(?:幫|替)(?:我們?|忙)?(?:把|將)?.{0,40}?(?:安排|規劃|分配|排(?!練(?!習)|版|隊|球|除|名|骨|毒|水))|(?:安排|分配|排|拆|塞|放)(?:進|到|入)(?:去|我|行|日|空|這|本|下|接|今|明|後|週|周)|時間塊|排程方案|(?:規劃|分配)(?:一下)?.{0,8}時間|排(?:一下|個|出)?時間/;
// 約人、開會、看診是一段說好的時間，不是可以拆開塞進空檔的事
const MEETING = /^(?:[跟和與約]|.{0,6}(?:會議|開會|聚餐|聚會|約會|面試|看診|看醫生|回診|上課|家長會|飯局))/, SPLIT_OTHER = /拆成.{0,6}(?:待辦|步驟|任務|小事|清單|卡片|單字卡|筆記|段落|章節)/;
const askWork = { field: 'text', type: 'text', text: '要排哪些事、各要多久？例如「寫報告 3 小時、讀書兩次每次一小時」', apply: () => {} };
const howLong = (x, i) => ({ field: `minutes${i}`, type: 'number', text: `「${x.title}」一共要多久？`, options: [[30, '半小時'], [60, '1 小時'], [120, '2 小時'], [180, '3 小時'], [300, '5 小時']].map(([value, label]) => ({ value, label })), apply: (a, v) => { delete a[`minutes${i}`]; a.items[i].minutes = v; } });
const taskWork = () => openTasks().filter((t) => !t.plannedAt).sort((a, b) => (a.due || '9').localeCompare(b.due || '9')).slice(0, 8).map((t) => ({ title: titleOf(t), minutes: Math.max(15, (t.estimate || 60) - (t.spentMinutes || 0)), ...(t.due && { deadline: dateOf(t.due) }), taskId: t.id }));
/** 「幫我排寫企劃書六小時、整理資料兩小時，週五前」→ 每件事、多久、期限；說好幾點的、每週都有的是日程，交給 create_event */
export function arrangeWork(text, ctx) {
  const c = ctxOf(ctx), s = trim(text); if (!ARRANGE.test(s) || SPLIT_OTHER.test(s) || ASKING.test(s) || s.length > 160) return null;
  if (parseSchedule(s, c).items.some((d) => d.start || d.recurrence)) return null; const work = readWork(s, c); let { items } = work;
  if (items.length === 1 && /^(?:所有|全部|今天|還沒做)?的?(?:待辦|任務)(?:事項)?$/.test(items[0].title)) items = taskWork();
  const args = { items, ...(work.from && { from: later(work.from, day0(c)), to: work.to }) };
  // 「幫我排今天」說的是待辦（plan_today）；說了行程、或是一整段日子才在這裡問
  if (!items.length) return (work.from && (work.from !== work.to || new RegExp(PLAN).test(s))) || /時間塊|排程方案/.test(s) ? { args: { ...args, items: undefined }, score: 0.86, ask: [askWork] } : null;
  const one = items.length === 1, put = /(?:排|拆|塞|放|分配)(?:進|到|入)/.test(s);
  // 只有一件、又說了是哪一天：直接問幾點比看三種排法快，交給 create_event
  if (one && (MEETING.test(items[0].title) || (!put && ((work.from && work.from === work.to) || (!items[0].minutes && !work.from && !/時間/.test(s)))))) return null; const ask = items.map((x, i) => !x.minutes && howLong(x, i)).filter(Boolean).slice(0, 4);
  return { args, score: ask.length ? 0.86 : 0.93, ask };
}

// ---- 往回排 ----
const BACK = /往回(?:排|推算?|安排|規劃)|倒著(?:排|推)|倒推|回推|逆推|反推|往前推算/g;
/** 「報告 12/31 要交，幫我往回排」 */
export function planBack(text, ctx) {
  if (!text.match(BACK) || ASKING.test(text)) return null; const c = ctxOf(ctx), rest = trim(text).replace(BACK, ' ').replace(/幫我|替我|請|麻煩|從(?=截止|期限|[\d一二三四五六七八九十])|截止日(?:期)?|(?:每個|各個?)階段|(?:要做的)?(?:步驟|進度|時間|行程)|把|將/g, ' ').trim();
  const d = rest ? parseSchedule(rest, c).items[0] : null, title = (d?.title || '').replace(/^(?:繳交|交出?|繳|寫完|做完|完成|送出|提交|截止|要)+(?=.{2})/, '').replace(/[，,、\s]+/g, ' ').trim(), deadline = d?.due || d?.date || null, t = day0(c);
  const ask = [!title && { field: 'title', type: 'text', text: '是什麼事要往回排？' }, !deadline && { field: 'deadline', type: 'date', text: '什麼時候要好？', options: [7, 14, 30].map((n) => ({ label: `${n === 30 ? '一個月' : n === 14 ? '兩週' : '一週'}後（${sayDay(addDays(t, n), { plain: true })}）`, value: addDays(t, n) })) }].filter(Boolean);
  return { args: { ...(title && { title }), ...(deadline && { deadline }) }, score: ask.length ? 0.88 : 0.94, ask };
}

// ---- 臨時有事 ----
const SUDDEN = /臨時|突然|忽然|突發|臨時起意/, AWAY = /有(?:點|些)?事|沒空|走不開|開會|加班|出門|外出|出差|回家|處理|看醫生|去醫院|請假|被叫去|趕回|接(?:小孩|孩子|人)|不能/, REDO = /重新(?:安排|排|規劃)|重排|(?:挪|排|移)開|騰出|讓出|往後(?:挪|排|延)|改期|調整/;
const PARTS = { 早上: ['08:00', '12:00'], 上午: ['08:00', '12:00'], 中午: ['11:30', '13:30'], 下午: ['12:00', '18:00'], 傍晚: ['17:00', '19:00'], 晚上: ['18:00', '23:45'], 整天: ['00:00', '23:45'], 一整天: ['00:00', '23:45'] };
const busyOn = (day, from) => occurrences(day).some((o) => o.event.status !== 'cancelled' && !o.allDay && localTime(o.endAt) > from);
/** 「突然要開會，幫我重新安排今天」：沒說忙到幾點就問。tool 要的是一段沒空的時間 */
export function callAway(text, ctx) {
  const c = ctxOf(ctx), s = trim(text), sudden = SUDDEN.test(s) && (AWAY.test(s) || REDO.test(s)), blocked = /沒空了|都?沒空/.test(s) && /安排|挪|改|排/.test(s), redo = /重新(?:安排|排|規劃)|重排/.test(s) && /今天|明天|後天|這天|早上|下午|晚上/.test(s); if ((!sudden && !blocked && !redo) || ASKING.test(s)) return null;
  const d = parseSchedule(s, c).items.find((x) => x.start || x.date), day = d?.date || day0(c), isToday = day === day0(c), now = minsToTime(Math.min(1425, Math.ceil((mins(localTime(c.now)) + 1) / 15) * 15)), part = PARTS[/一?整天|早上|上午|中午|下午|傍晚|晚上/.exec(s)?.[0]];
  if (!sudden && !blocked && !busyOn(day, isToday ? now : '00:00')) return null;      // 只說「重新安排今天」、行事曆又是空的：想排的是待辦
  const from = d?.start || (part && !(isToday && part[0] < now) ? part[0] : isToday ? now : '08:00'), until = d?.start && d?.end && d.end !== d.start && saidEnd(s) ? d.end : !d?.start && part && part[1] > from ? part[1] : null, at = (t) => `${day}T${t}`;
  if (until) return { args: { from: at(from), until: at(until) }, score: 0.93 };
  const plus = [60, 120, 180].map((n) => mins(from) + n).filter((n) => n < 1425).map(minsToTime);
  return { args: { from: at(from) }, score: 0.9, ask: [{ field: 'until', type: 'time', text: `${isToday && from === now ? '從現在' : `從 ${from} `}開始，幾點才有空？`, options: [...plus.map((t) => ({ label: `${t}（${(mins(t) - mins(from)) / 60} 小時）`, value: t })), { label: isToday ? '今天都沒空' : '那天都沒空', value: '23:45' }], apply: (a, v) => { a.until = /T/.test(v) ? v : at(v); } }] };
}
// 引擎沒聽到結束會自己補一小時；要真的說了才算
const saidEnd = (s) => /(?:到|至|[-–—~～])\s*(?:下午|晚上|傍晚|中午|早上|上午|凌晨)?\s*[\d一二三四五六七八九十]/.test(s) || new RegExp(`(?:${QTY})\\s*個?半?(?:小時|鐘頭|分鐘)`).test(s);

// ---- 旅行模式 ----
const WORDS = ZONES.flatMap(([tz, set]) => [...set].filter((w) => !/^[a-z]+$/.test(w)).map((w) => [w, tz])).sort((a, b) => b[0].length - a[0].length);
const zoneIn = (text) => { const key = fold(text); return WORDS.find(([w]) => key.includes(w))?.[1] || CITIES.find((x) => [x.name, ...x.also.split(' ')].some((n) => n && text.includes(n)))?.tz || null; };
const HOME = /(?:結束|關掉|關閉|關|取消|離開|退出|停止).{0,3}旅行模式|旅行模式.{0,2}(?:結束|關掉|關閉|取消)|(?:切回|換回|回到)(?:平常|原本|原來|台灣|家裡|本地).{0,2}(?:的)?(?:時區|時間)/, TRIP = /旅行模式|(?:在|去|到|飛|待).{1,12}(?:用|照|依|改成?|換成?|切成?)(?:著|用)?(?:當地|那邊|那裡)的?(?:時間|時區)|(?:切換?|換|改)(?:到|成|用)?.{1,8}(?:的)?時區|(?:日程|行程|行事曆|日曆).{0,6}(?:改成?|換成?|切換?成?|用).{1,8}(?:的)?(?:時區|時間)(?:看|顯示)?$/;
/** 「旅行模式 東京」「行事曆改用紐約時間」；結束旅行就是不帶時區 */
export function travelTo(text) {
  const s = trim(text); if (HOME.test(s)) return { args: {}, score: 0.96 }; if (!TRIP.test(s) || ASKING.test(s)) return null; const timezone = zoneIn(s); if (timezone) return { args: { timezone }, score: 0.96 };
  if (!/旅行模式/.test(s)) return null; return { args: {}, score: 0.88, ask: [{ field: 'timezone', type: 'text', text: '去哪裡？', options: ['東京', '首爾', '曼谷', '倫敦', '紐約'].map((l) => ({ label: l, value: zoneIn(l) })), apply: (a, v) => { a.timezone = zoneIn(String(v)) || findCity(String(v))?.tz || v; } }] };
}

// ---- 哪天最忙 ----
const LOAD = /(?:哪|那)(?:一|幾|兩|三)?天(?:比較|最|會|的)*(?:忙|滿|空|閒|輕鬆|累|多事)|會不會太[滿忙]|(?:多|太)[滿忙](?!足)|忙不忙|滿不滿|(?:很|最)忙的(?:一|那)?天|(?:行程|日程|行事曆).{0,6}(?:很|太|有點)?滿(?:嗎|不)|容量/;
export function loadOf(text, ctx) {
  const s = trim(text); if (!LOAD.test(s) || /待辦|專案/.test(s)) return null; const c = ctxOf(ctx), t = day0(c), span = spanIn(s, c), from = !span ? t : /空|閒|輕鬆/.test(s) ? later(span.from, t) : span.from;
  return { args: { from, days: span ? Math.min(60, Math.max(1, diffDays(from, span.to) + 1)) : 7 }, score: 0.93 };
}

/** 這句話是在排程，不是要新增一個叫這個名字的日程 */
export const arranging = (text, c) => !!(callAway(text, c) || shiftMany(text, c) || copyMany(text, c, () => true) || planBack(text, c) || travelTo(text) || arrangeWork(text, c));
