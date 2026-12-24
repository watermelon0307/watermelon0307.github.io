// parseSchedule：一段話 → 一件一件可以直接建立的草稿。
import { fold, R } from './fold.mjs';
import { tighten } from './space.mjs';
import { makeEnv, clockText, toMin, timeLabel, diffDays, dateLabel } from './env.mjs';
import { pullMods } from './mods.mjs';
import { hideContent, tellings, scanTokens, groupTokens, expandAlts, cover, fitRule, HIDE } from './when.mjs';
import { makeRule } from './repeat.mjs';
import { readLines, inlineNumbers, splitItems, splitActions, listRanges, isShopping } from './split.mjs';
import { findPeople, findPlace, wholePlace } from './who.mjs';
import { piece, cleanTitle, isFiller, politeLength, guessKind, guessCategory, ASK_SOMEONE } from './title.mjs';
import { resolve, minutesOf } from './resolve.mjs';
import { missing } from './ask.mjs';
import { toMinutes, suggestTimes, dayKind } from './clock.mjs';
import { startsAction, actionLength, EVENT_WORD, TASK_WORD, BIRTHDAY } from './lexicon.mjs';
import { N, num } from './number.mjs';
import { isChatter, hasNoteHeader, isArticle, firstClause } from './prose.mjs';

const CHANNEL = 'notification', NO_WHEN = { marks: [], alts: [], toks: [] };
const pushSpan = (list, src, field, from, to) => {
  while (from < to && /[\s,，。、;；:：]/.test(src[from])) from++;
  while (to > from && /[\s,，。、;；:：]/.test(src[to - 1])) to--;
  if (to > from) list.push({ field, from, to, text: src.slice(from, to) });
};

/** 讀懂整句話的結構：每一件事由哪些片段組成。parseWhen 與 parseEdit 也用得到前半段。 */
export function analyse(src, env) {
  const key = fold(src), lines = readLines(key), numbers = inlineNumbers(key);
  let start = key;
  for (const l of lines) for (const r of [l.bullet, l.label && [l.label.from, l.label.to]]) if (r) start = cover(start, r[0], r[1]);
  for (const [a, b] of numbers) start = cover(start, a, b);
  for (const [a, b] of tellings(start)) start = cover(start, a, b, HIDE);
  const { work, mods } = pullMods(src, start, env), scanned = hideContent(work), groups = groupTokens(scanTokens(scanned, env), scanned);
  let plain = work, body = scanned;
  for (const g of groups) if (!g.soft) { plain = cover(plain, g.from, g.to); body = cover(body, g.from, g.to); }
  return { text: src, key, plain, body, groups, mods, lines, numbers };
}

// ---- 標題、地點、人 ----
function cutOut(parts, cuts) {
  let out = parts;
  for (const [a, b] of cuts) out = out.flatMap((p) => (b <= p.from || a >= p.to ? [p] : [{ from: p.from, to: Math.max(p.from, a) }, { from: Math.min(p.to, b), to: p.to }].filter((x) => x.to > x.from)));
  return out;
}
// 「訂餐廳」「借會議室」：地方是要處理的東西，不是要去的地點
const USE_ONLY = R`^(?:借用|租借|使用|預[約訂定]|登記|保留|打掃|清潔|消毒|整理|維修|施工|裝潢)$`, FOR_PLACE = R`^[\s\ue001]*(?:要|去)?(?:訂|預[訂定約]|借|租|找|約|佈置|布置|裝潢)[\s\ue001]*(?:的|$)`;
// 「能不能去決定於週五的天氣」：在說一件事要看另一件事，不是約在那天，整句留著當標題
const RESTS_ON = R`(?:取決|決定)$`, HELD = R`^\s*(?:舉行|舉辦|召開|進行)?\s*$`;
function restsOn({ parts }, text, key) { const i = parts.findIndex((p) => key[p.to] === '于' && RESTS_ON.test(key.slice(p.from, p.to))), last = parts.at(-1); return i >= 0 && parts[i + 1] && !HELD.test(key.slice(parts[i + 1].from, last.to)) ? piece(text, key, parts[0].from, last.to) : null; }
function readContent(item, input) {
  const { text, key, plain, tight } = input, out = { location: null, participants: [], spans: [] };
  let parts = item.parts, meet = false;
  // 說了「在哪裡」的優先，其次是自己成一段的地點，最後才從字面猜
  const all = [...item.parts, ...item.aside], place = item.where ? { at: item.where, cut: [] } : firstOf(all, (p) => findPlace(plain, p.from, p.to, { bare: false })) ?? wholePlace(plain, item.parts, { timed: !!item.w?.clock }) ?? (item.parts.some((p) => FOR_PLACE.test(plain.slice(p.from, p.to))) ? null : firstOf(all, (p) => findPlace(plain, p.from, p.to)));
  if (place) {
    out.location = place.name ?? tight.raw(...place.at).trim();
    parts = cutOut(parts, place.cut); meet = place.meet;
    if (place.at ?? place.mark) pushSpan(out.spans, text, 'location', ...(place.at ?? place.mark));
  }
  const people = item.who ? listRanges(plain, ...item.who, { spaces: true }).map(([from, to]) => ({ from, to })) : [...parts, ...item.aside].flatMap((p) => findPeople(plain, p.from, p.to, text));
  for (const p of people) { const name = tight.raw(p.from, p.to).trim(); if (name && !out.participants.some((x) => x.name === name)) { out.participants.push({ name }); pushSpan(out.spans, text, 'participants', p.from, p.to); } }
  const titleOf = (list) => cleanTitle(list.map((p) => afterTime(piece(text, key, p.from, p.to), plain)), { timed: !!item.w, repeated: !!item.w?.repeat, asked: input.asked, kept: (i) => plain[i] === HIDE }), short = titleOf(parts);
  // 「會議室 B 借用」：只剩「借用」看不出是借什麼，地點留在標題裡
  const cleaned = restsOn(item, text, key) || (place && USE_ONLY.test(short.key) ? titleOf(item.parts) : short);
  // 「幫我記一下，明天三點，謝謝」：沒說要做什麼，標題留空才會問
  const empty = isFiller(cleaned.key.replace(/\s/g, '')), day = item.w?.named;
  // 「12/31 跨年 22:00」：日期說過了，跨年就是這件事的名字
  const title = empty ? (day ? piece(text, key, day.from, day.to) : { raw: '', key: '', pos: [] }) : cleaned;
  // 「每週運動兩次」：次數寫進規則，另外問要排在哪幾天
  const often = item.w?.repeat?.rule?.freq === 'weekly' && !item.w.repeat.rule.byWeekday ? OFTEN.exec(title.key) : null;
  if (often) { const n = often[1].length; Object.assign(title, { raw: title.raw.slice(0, n), key: title.key.slice(0, n), pos: title.pos.slice(0, n) }); }
  return { ...out, title, name: tight.spaced(title.raw, title.pos), times: often ? num(often[2]) : 0, meet, parts, people };
}
const OFTEN = R`^(.{2,}?)(${N})[次回]$`;
// 「（後天上午十點）的會議」：時間拿掉後，接在後面的「的」也不要
const afterTime = (p, plain) => { const m = /^\s*的/.exec(p.key); return m && plain[p.pos[0] - 1] === '\ue001' ? { raw: p.raw.slice(m[0].length), key: p.key.slice(m[0].length), pos: p.pos.slice(m[0].length) } : p; };
const firstOf = (list, fn) => { for (const x of list) { const r = fn(x); if (r) return r; } return null; };

// ---- 準備事項 ----
const ITEM_HEAD = R`^[\s,、:]*(?:還要|也要|還有|要|記得|別忘了|先|再|另外)*(?:帶|攜帶|準備|自備|備妥|穿)?(?:上|著|好|去)?(?!子|狀)\s*`, ITEM_TAIL = R`(?:\)|喔|哦|唷|啦|等等?|去|過去|來|謝謝|這些|[\s,。、;!~])+$`;
function toItem(input, [from, to]) {
  const key = input.key.slice(from, to), head = ITEM_HEAD.exec(key)?.[0].length ?? 0, tail = ITEM_TAIL.exec(key.slice(head));
  const a = from + (head < key.length ? head : 0), open = key.includes('('), b = tail && tail.index > 0 && !(open && tail[0].includes(')')) ? from + head + tail.index : to;
  return { from: a, to: b, title: input.tight.raw(a, b).trim() };
}
function readChecklist(item, content, input) {
  const out = [], guests = []; let name = '';
  for (const b of item.bring) {
    const people = b.mark === undefined ? [] : findPeople(input.plain, b.mark, b.to, input.text);
    if (people.length && people[people.length - 1].to >= b.to - 1) { guests.push(...people); continue; }
    for (const r of listRanges(input.plain, b.from, b.to, { both: !!b.list })) out.push(toItem(input, r));
  }
  if (!item.bring.length) { const then = thenBuy(content, input); name = then?.name || ''; out.push(...(then?.list || listInTitle(content, input))); }
  return { list: out.filter((x) => x.title), guests, name };
}
// 「買牛奶、雞蛋和麵包」：標題維持一句，另外列成可以勾的清單
const ANY_VERB = R`^(?:(?:順便|順路|下班)*(?:去|到)[^,。、]{0,8}?)?(?:順便|順路)?(?:買|採買|採購|購買|帶|攜帶|準備|拿|領|訂購|buy\s|get\s|order\s|pick up\s|bring\s)`;
// 「買菜 要買蛋、牛奶、吐司」「去全聯要買衛生紙、洗碗精」：前半是這件事的名字，後半才是要買的
const THEN_BUY = R`^(.{2,16}?)[\s,:]*(?:還)?(?:要|得|需要|記得)(?:買|採買|採購|購買|補)\s*(?!.{0,6}(?:什麼|哪|幾|多少|嗎))(?=[^\s,、]{1,16}\s*[、,])`, SHOP_AT = R`超市|市場|賣場|全聯|家樂福|好市多|costco|超商|便利商店|藥局|藥妝|書局|文具店|五金行|夜市|百貨|商場`;
function thenBuy({ title, people }, input) {
  const m = THEN_BUY.exec(title.key), pos = title.pos.filter((p) => p >= 0), from = pos[0], to = pos[pos.length - 1] + 1;
  if (!m || people.length || to - from !== title.key.length || !(SHOP_AT.test(m[1]) || startsAction(m[1]))) return null;
  const list = listRanges(input.plain, from + m[0].length, to).map((r) => toItem(input, r)).filter((x) => x.title); return list.length > 1 ? { list, name: input.tight.raw(from, from + m[1].length).trim() } : null;
}
function listInTitle({ title, people }, input) {
  const pos = title.pos.filter((p) => p >= 0), from = pos[0], to = pos[pos.length - 1] + 1;
  if (!pos.length || people.length || to - from !== title.key.length) return [];
  const shopping = isShopping(title.key), marked = /[、,]/.test(title.key);
  if (!shopping && (!marked || !startsAction(title.key))) return [];
  const ranges = listRanges(input.plain, from, to), verb = ANY_VERB.exec(title.key)?.[0].length ?? 0;
  if (ranges.length < (shopping ? 2 : 3)) return [];
  const head = shopping ? verb : actionLength(title.key) || 1;
  const out = ranges.map((r, k) => toItem(input, k ? r : [r[0] + head, r[1]])).filter((x) => x.title);
  return out.length > 1 ? out : [];
}

// ---- 提醒 ----
const nearestBefore = (clock, start) => { const sure = toMinutes(clock); if (sure !== null) return sure; const am = clock.h * 60 + clock.m, fit = [am + 720, am].find((m) => m < start); return fit ?? minutesOf(clock).min; };
function reminderOffset(r, draft, startMin, env) {
  if (r.offsetMinutes !== undefined) return { offsetMinutes: r.offsetMinutes, channel: CHANNEL };
  if (!r.clock && !r.part) return { offsetMinutes: r.days * 1440, channel: CHANNEL };
  const base = startMin ?? 0, min = r.clock ? (r.days ? minutesOf(r.clock).min : nearestBefore(r.clock, base || 1440)) : toMin(suggestTimes(r.part, env)[0]);
  // at：使用者講的是「哪天幾點」；開始時刻改變時要靠它重算
  return { offsetMinutes: base + r.days * 1440 - min, channel: CHANNEL, at: { dayOffset: -r.days || 0, time: clockText(min) } };
}
function remindAt(w, draft, env) {
  const at = resolve(w, env, { kind: 'reminder', title: '', prev: draft.date ? { date: draft.date, startMin: null } : null }), days = at.date && draft.date ? diffDays(at.date, draft.date) : 0;
  return { days: Math.max(0, w.date || w.span ? days : 0), clock: w.clock ?? null, part: w.part ?? null };
}
const sayingOf = ({ tight }, [from, to]) => tight.raw(from, to).replace(/^[\s,，。、;；:：]+|[\s,，。、;；:：]+$/g, '');
function readReminders(item, draft, startMin, env, shared, input) {
  const own = item.mods.filter((m) => m.kind === 'remind').flatMap((m) => (m.say ? m.value.map((r) => ({ ...r, text: sayingOf(input, m.say) })) : m.value)), at = item.mods.filter((m) => m.kind === 'remindAt').map((m) => remindAt(m.w, draft, env));
  const list = [...own, ...at, ...(own.length || at.length ? [] : shared)].map((r) => ({ ...reminderOffset(r, draft, startMin, env), ...(r.text && { text: r.text }) }));
  if (!list.length && draft.kind === 'reminder') list.push({ offsetMinutes: 0, channel: CHANNEL });
  return list.filter((r, k) => list.findIndex((x) => x.offsetMinutes === r.offsetMinutes) === k);
}

// ---- 限制 ----
const PART_LIMIT = { dawn: { notBefore: '06:00' }, am: { notBefore: '12:00' }, night: { notAfter: '18:00' }, late: { notAfter: '22:00' }, pm: { notAfter: '12:00' } };
function readConstraints(item, resolved) {
  const out = { avoidWeekdays: [], notBefore: resolved.notBefore, notAfter: resolved.notAfter };
  for (const tok of item.excepts.flatMap((w) => w.except)) {
    if (tok.t === 'span' && tok.unit === 'weekend') out.avoidWeekdays.push(6, 7); else if (tok.t === 'weekdays') out.avoidWeekdays.push(...tok.days); else if (tok.t === 'date' && tok.say === 'weekday') out.avoidWeekdays.push(tok.wd);
    else if (tok.t === 'part') Object.assign(out, PART_LIMIT[dayKind(tok.part)]);
  }
  out.avoidWeekdays = [...new Set(out.avoidWeekdays)].sort();
  return out;
}

// ---- 種類與信心 ----
const ALARM = R`^(?:起床)?鬧鐘$|^alarm$`, REMEMBER_ONLY = R`^[\s,]*(?:請|要|得)*(?:記得|別忘(?:了|記)?|不要忘(?:了|記)?)(?:要)?\s*$`;
function decideKind(item, w, content, input) {
  const asks = item.mods.some((m) => m.kind === 'remindMe'), first = item.parts[0];
  // 「提醒我週五前交報告」：有期限的是待辦，提醒掛在期限上
  if (asks && w.deadline) return 'task';
  if (asks || ALARM.test(content.title.key)) return 'reminder';
  if (item.context.kind) return item.context.kind;
  // 「跟媽媽說…」「複習今天學的單字」：是要去做的事，沒說幾點就不是日程
  if (!w.clock && !w.deadline && (w.which || tellings(content.title.key).length)) return 'task';
  if (w.clock && !w.deadline && first && REMEMBER_ONLY.test(input.key.slice(first.from, first.to))) return 'reminder';
  if (item.w?.span && !w.clock && !w.part && item.w.span.unit === 'month' && startsAction(content.title.key) && !EVENT_WORD.test(content.title.key)) return 'task';
  return guessKind(content.title.key, w);
}
// 事情說完才加一句「提醒我」（明天十點開會提醒我）：還是日程，只是要提醒
function isTrailingAsk(item, content) {
  const k = item.mods.findIndex((m) => m.kind === 'remindMe'), mod = item.mods[k], last = item.parts[item.parts.length - 1];
  return !!mod && !!item.w?.clock && !!content.title.raw && last.to <= mod.from && item.w.from < last.from && item.w.to <= last.from;
}
function confidenceOf(draft, content, item, asks) {
  const { key } = content.title, timed = draft.start || draft.dueTime, asked = item.mods.some((m) => m.kind !== 'url' && !m.soft) || item.context.kind;
  let c = 0.3 + (timed ? 0.3 : draft.fuzzy.length ? 0.2 : 0) + (draft.date ? 0.2 : 0) + (draft.recurrence ? 0.1 : 0) + (asked ? 0.1 : 0) + (draft.allDay ? 0.1 : 0);
  if (TASK_WORD.test(key) || startsAction(key) || ASK_SOMEONE.test(key) || tellings(key).length) c += 0.3; else if (EVENT_WORD.test(key)) c += 0.15;
  if (!key) c -= 0.15;
  return Math.round(Math.min(0.98, Math.max(0.2, c - asks.filter((q) => q.field !== 'start' && q.field !== 'date').length * 0.05 - (draft.start && asks.length ? 0.1 : 0))) * 100) / 100;
}

// ---- 一件事 → 草稿 ----
function whenOf(item, prev, env) {
  let w = item.w ?? null;
  // 「晚上八點準備明天的簡報」：時刻說了，就是今天晚上，明天是簡報的事
  const soft = !w || (!w.date && !w.span && !w.repeat && !w.clock && !w.part) ? item.soft.find((g) => (g.which === 'due' || (g.which === 'need' && !g.span) ? !g.date || g.date.date >= env.today : g.date?.date >= env.today)) : null;
  if (soft) w = { ...(w ?? NO_WHEN), ...(soft.which === 'due' && { deadline: true, span: soft.span }), date: soft.date ?? (soft.span ? undefined : { t: 'date', date: env.today, say: 'day' }), marks: [...(w?.marks ?? []), ...soft.marks], fromTitle: !w, which: soft.which };
  if (!w) return null;
  // 「每天早上六點跑步，晚上十點背單字」：重複也往後帶
  const timeOnly = (w.clock || w.part) && !w.date && !w.span && !w.repeat && !w.weekdays && !w.streak;
  if (timeOnly && prev?.w?.repeat && !item.line) w = { ...w, repeat: prev.w.repeat, since: prev.w.since, until: prev.w.until, count: prev.w.count };
  return w;
}
// 「重要會議」「十分重要的報告」：形容詞留在標題裡，只記下優先級；「整理重要文件」說的是文件，不算
const PRIORITY_ORDER = ['critical', 'high', 'low'], URGENT_TITLE = R`^(?:緊急(?!聯絡|出口|醫療|避難|照明|應變)|急件)`, IMPORTANT_TITLE = R`^(?:參加|開|準備)?(?:真的|非常|超級?|很|十分|特別|最)?重要(?!性|度)`;

// 「媽媽生日是 9 月 15 日」：只說了誰、哪一天，就是每年的那一天（農曆的照農曆）
const everyYear = (w, { title }) => (w?.date?.date && !w.repeat && !w.clock && !w.part && !w.deadline && !w.streak && BIRTHDAY.test(title.key) ? { ...w, repeat: fitRule({ rule: makeRule('yearly', 1) }, w.date) } : w);

function build(item, input, env, prev, shared) {
  const { tight } = input, content = readContent(item, input), base = everyYear(whenOf(item, prev, env), content);
  if (content.times > 1) base.repeat = { ...base.repeat, need: 'weekday', times: content.times };
  // 「每天跑步，假日休息」：週末也不要
  const off = base?.repeat?.rule?.freq === 'daily' && item.mods.some((m) => m.kind === 'skipHolidays' && m.value === 'weekend') ? [{ t: 'weekdays', days: [6, 7] }] : [];
  const w = { ...(base ?? NO_WHEN), excepts: [...item.excepts.flatMap((g) => g.except), ...off] };
  const trailing = isTrailingAsk(item, content) || (!!w.deadline && item.mods.some((m) => m.kind === 'remindMe')), kind = decideKind(trailing ? { ...item, mods: item.mods.filter((m) => m.kind !== 'remindMe') } : item, w, content, input);
  const carry = prev && (!item.line || item.w || item.context.header) ? prev : null;
  const r = resolve(w, env, { kind, title: content.title.key, phrase: w.phrase ? tight.raw(...w.phrase).trim() : '', prev: carry });
  const pick = (name) => item.mods.filter((m) => m.kind === name), draft = blankDraft(kind, env);
  Object.assign(draft, { title: content.name, date: r.date, endDate: r.endDate, start: r.start, end: r.end, durationMin: r.durationMin, allDay: r.allDay, recurrence: r.recurrence, exceptionDates: r.exceptionDates, due: r.due, dueTime: r.dueTime, location: content.location, participants: content.participants });
  draft.fuzzy = r.fuzzy.map(({ meal, ...f }) => (meal ? { ...f, phrase: content.title.raw.slice(...meal) } : f));
  if (pick('zone').length) draft.timezone = pick('zone')[0].value;
  const url = pick('url')[0]?.value;
  if (url) { draft.url = url.url; draft.location ??= url.place; }
  const own = guessCategory(content.title.key), { topic } = item.context;
  draft.category = own === 'other' && topic ? guessCategory(fold(topic)) : own;
  draft.priority = PRIORITY_ORDER.find((p) => pick('priority').some((m) => m.value === p)) ?? (URGENT_TITLE.test(content.title.key) ? 'critical' : IMPORTANT_TITLE.test(content.title.key) ? 'high' : 'normal');
  draft.flexibility = pick('flexibility').some((m) => m.value === 'tentative') ? 'tentative' : pick('flexibility').length || w.approx ? 'flexible' : 'fixed';
  draft.skipHolidays = kind === 'event' && !!r.recurrence && pick('skipHolidays').length > 0;
  draft.conflict = pick('conflict')[0]?.value ?? (w.someday?.find ? 'find_free' : 'ask');
  draft.constraints = readConstraints(item, r);
  const { list, guests, name } = readChecklist(item, content, input); if (name) draft.title = name;
  draft.checklist = list.map((x) => ({ title: x.title, completed: false }));
  for (const g of guests) draft.participants.push({ name: tight.raw(g.from, g.to) });
  draft.reminders = item.mods.some((m) => m.kind === 'noRemind') ? [] : readReminders(item, draft, draft.dueTime ? toMin(draft.dueTime) : r.startMin, env, shared, input);
  if (trailing && !draft.reminders.length) draft.reminders = [{ offsetMinutes: 0, channel: CHANNEL }];
  const notes = [...item.notes, ...pick('note').map((m) => [m.from, m.to]), ...(draft.skipHolidays ? [] : pick('skipHolidays').map((m) => [m.from, m.to]))].map(([a, b]) => tight.raw(a, b)).map((x) => x.replace(/^[\s,，。、;；:：]+|[\s,，。、;；:：]+$/g, '')).filter(Boolean);
  draft.note = [...(topic ? [tight.restore(topic)] : []), ...notes].join('\n');
  const asks = questionsFor(draft, r.asks, item, env, trailing);
  // 從前一件拆出來的「記得跟誰說…」「記得問誰…」：只會新增日程的地方（日曆）可以靠這個記號把它掛回前一件當小步驟
  if (item.told) draft.told = true;
  draft.confidence = confidenceOf(draft, content, item, asks);
  draft.spans = spansOf(item, w, content, list, input);
  return { draft, asks, state: { date: draft.date, startMin: r.startMin, explicit: r.explicit || !!(carry?.explicit && !item.w?.date), w } };
}
const blankDraft = (kind, env) => ({
  kind, title: '', date: null, endDate: null, start: null, end: null, durationMin: null, allDay: false, timezone: env.tz, recurrence: null, exceptionDates: [], skipHolidays: false, reminders: [], category: 'other', priority: 'normal', flexibility: 'fixed', conflict: 'ask',
  constraints: { avoidWeekdays: [], notBefore: null, notAfter: null }, location: null, url: null, participants: [], checklist: [], note: '', due: null, dueTime: null, fuzzy: [], confidence: 0.3, spans: []
});

const EARLY = [[0, '準時'], [10, '10 分鐘前'], [30, '30 分鐘前'], [60, '1 小時前'], [1440, '1 天前']];
function questionsFor(draft, asks, item, env, trailing) {
  const out = [...asks, ...(item.choose ? [item.choose] : [])];
  for (const q of missing(draft, env)) if (!out.some((x) => x.field === q.field)) out.push(q);
  if (trailing) out.push({ field: 'reminders', text: '要提前多久提醒？', options: EARLY.map(([n, label]) => ({ label, value: [{ offsetMinutes: n, channel: CHANNEL }] })) });
  return out;
}
// 「週三或週四」「三點或四點」：先用第一個，把每個選項都列出來問
function chooseOne(list, env, title) {
  const all = list.map((w) => resolve({ ...w, either: false }, env, { kind: 'event', title, phrase: '', prev: null })), unique = (key) => [...new Set(all.map((r) => r[key]).filter(Boolean))], dates = unique('date'), starts = unique('start');
  if (dates.length > 1) return { field: 'date', text: '要選哪一天？', options: dates.map((d) => ({ label: dateLabel(d, env), value: d })) };
  return starts.length > 1 ? { field: 'start', text: '要選哪個時間？', options: starts.map((t) => ({ label: timeLabel(t), value: t })) } : null;
}

const MOD_FIELD = { skipHolidays: 'skipHolidays', url: 'url', zone: 'timezone', conflict: 'conflict', remind: 'reminders', remindAt: 'reminders', noRemind: 'reminders', remindMe: 'reminders', used: 'reminders', priority: 'priority', flexibility: 'flexibility', note: 'note' };
function spansOf(item, w, content, list, { text: src, tight }) {
  const out = [];
  for (const m of w.marks) pushSpan(out, src, m.field, m.from, m.to);
  for (const g of item.excepts) pushSpan(out, src, 'constraints', g.from, g.to);
  for (const m of item.mods) pushSpan(out, src, MOD_FIELD[m.kind], ...(m.at ?? [m.from, m.to]));
  for (const x of list) pushSpan(out, src, 'checklist', x.from, x.to);
  for (const [a, b] of item.notes) pushSpan(out, src, 'note', a, b);
  for (let k = 0, pos = content.title.pos; k < pos.length; ) {
    let j = k;
    while (j + 1 < pos.length && pos[j + 1] === pos[j] + 1) j++;
    if (pos[k] >= 0) pushSpan(out, src, 'title', pos[k], pos[j] + 1);
    k = j + 1;
  }
  return [...out, ...content.spans].sort((a, b) => a.from - b.from || a.to - b.to).map((x) => ({ field: x.field, from: tight.at(x.from), to: tight.at(x.to - 1) + 1, text: tight.raw(x.from, x.to) }));
}

// ---- 展開 ----
/** 「週二和週四下午三點上課」是兩件；「洗衣服、倒垃圾、回信」是三件。 */
function expandItems(items, input, env) {
  return items.flatMap((item) => {
    const many = item.w ? expandAlts(item.w).map((w) => ({ ...item, w })) : [item];
    if (item.w?.either) return [{ ...many[0], choose: chooseOne(many.map((x) => x.w), env, item.parts.map((p) => input.plain.slice(p.from, p.to)).join('')) }];
    const solid = item.parts.filter((p) => !isFiller(cleanTitle([piece(input.plain, input.plain, p.from, p.to)], { timed: true }).key.replace(/[\s\ue001]/g, '')));
    if (many.length > 1 || solid.length !== 1 || item.form) return many;
    const { from, to } = solid[0], ranges = splitActions(input.plain, from, to, item.w);
    return ranges ? ranges.map(([a, b], k) => ({ ...item, parts: [{ from: a, to: b }], mods: k && k < ranges.length - 1 ? item.mods.filter((m) => m.kind === 'priority') : item.mods, bring: k === ranges.length - 1 ? item.bring : [], notes: k === ranges.length - 1 ? item.notes : [], w: item.w })) : [item];
  });
}
const isEmpty = (d) => !d.title && !d.date && !d.start && !d.recurrence && !d.checklist.length && !d.fuzzy.length && !d.url && !d.durationMin;
// 「週三晚上不要排事情」是一條規矩，不是一件事：原句放進 rest 交給上層
const IS_RULE = R`^(?:任何|其他|別的)?(?:的)?(?:事情?|行程|東西|活動|會議|工作)?$`, isRule = (item, content) => item.excepts.length > 0 && !item.w && IS_RULE.test(content);

const TITLE_ONLY = { questions: [], rest: '' };
const asNote = (src, env, skip) => { const title = firstClause(src.slice(skip)), at = src.indexOf(title, skip); return { ...TITLE_ONLY, items: [{ ...blankDraft('task', env), title, note: title === src.trim() ? '' : src.trim(), confidence: 0.2, spans: title ? [{ field: 'title', from: at, to: at + title.length, text: title }] : [] }] }; };
// 有自己說時刻、期限或以後的日期，才算真的在安排
const isPlan = ({ draft, item }, env) => !!(draft.start || draft.dueTime || draft.recurrence || (item.w?.deadline && draft.due) || (item.w?.date && draft.date > env.today));
/** 混在行程裡的閒聊拿掉（放進 rest）；整段都像在寫東西就不拆。回 null 表示整段是一篇文字。 */
function dropChatter(built, input, env) {
  const talk = built.map(({ draft, item }) => !item.mods.length && !draft.start && !draft.dueTime && isChatter(fold(draft.title))), count = talk.filter(Boolean).length, listed = input.numbers.length || input.lines.some((l) => l.bullet || l.label);
  if (isArticle(built.length, built.filter((b) => isPlan(b, env)).length, listed)) return null;
  if (!count) return built;
  const kept = built.filter((b, k) => !talk[k]);
  return kept.some((b) => isPlan(b, env)) ? kept : count * 2 >= built.length ? null : built;
}

export function parseSchedule(text, ctx) {
  const env = makeEnv(ctx), src = String(text ?? '');
  if (!src.trim()) return { items: [], questions: [], rest: '' };
  const skip = politeLength(fold(src)), tight = tighten(src, skip), input = { ...analyse(tight.text, env), tight, asked: skip > 0 };
  if (hasNoteHeader(input.key)) return asNote(src, env, skip);
  const found = expandItems(splitItems(input), input, env);
  // 「都提前十分鐘提醒我」「撞到就幫我找空檔」說的是前面每一件
  const shared = found.flatMap((x) => x.mods).filter((m) => m.kind === 'remind' && m.all).flatMap((m) => m.value), conflict = found.length > 1 ? found[found.length - 1].mods.find((m) => m.kind === 'conflict') : null;
  const built = [];
  let prev = null;
  for (const item of found) {
    const one = build(conflict && !item.mods.some((m) => m.kind === 'conflict') ? { ...item, mods: [...item.mods, conflict] } : item, input, env, prev, shared);
    if (isEmpty(one.draft) || isRule(item, fold(one.draft.title))) continue;
    built.push({ ...one, item }); prev = one.state;
  }
  const kept = built.length ? dropChatter(built, input, env) : built;
  if (!kept) return asNote(src, env, skip);
  const left = kept.length < built.length ? built.filter((b) => !kept.includes(b)).map((b) => b.draft.title).join('，') : '';
  return { items: kept.map((b) => b.draft), questions: kept.flatMap((b, k) => b.asks.map((q) => ({ item: k, ...q }))), rest: kept.length ? left : src.trim() };
}
