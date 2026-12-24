// parseEdit：「改到後天下午三點」「把日文複習改成線上」「之後都改成四點」→ 要改哪一件、改什麼、影響到哪裡。
// 看不出是在改既有的東西就回 null，交給 parseSchedule 當成新的事情（改作業、買延長線、修改履歷）。
import { fold, R, Y, at } from './fold.mjs';
import { tighten } from './space.mjs';
import { makeEnv, toMin, clockText, addDays, weekday } from './env.mjs';
import { analyse } from './schedule.mjs';
import { resolve, minutesOf } from './resolve.mjs';
import { toMinutes } from './clock.mjs';
import { amounts } from './mods.mjs';
import { mergeWhen } from './when.mjs';
import { findPeople, findPlace } from './who.mjs';
import { listRanges } from './split.mjs';
import { QTY, num } from './number.mjs';
import { startsAction } from './lexicon.mjs';

const CHANNEL = 'notification', remind = (min, more) => ({ offsetMinutes: min, channel: CHANNEL, ...more });
const END = '(?:一下|了|吧|喔|哦|唷|囉|啦|好了|就好|就可以|謝謝|[\\s,。!?~])*$';

// ---- 影響範圍與對象 ----
const SCOPES = [
  ['all', R`(?:整個系列|整系列|全系列|全部(?:的)?|所有(?:的)?(?:場次|次數)?|每一次|每次(?=都|的)|每一場|all of them|the whole series|every one)(?:都)?`], ['following', R`(?:從(?:這|下)(?:一)?次(?:開始|起)|(?:這次)?(?:以後|之後|往後(?!挪|延|移|推|調)|今後|接下來)(?:的)?(?:每次|每一次|每週)?(?:都)?|from now on|following|future ones?)`],
  ['one', R`(?:只(?:有|要|改)?(?=.{1,10}[那這]一?次)|只(?:有|要)?(?:這|那)一?次|就?這一?次|那一?次|這一?場|單次|just this (?:one|time)|only this (?:one|time))`]
];
function takeScope(s) {
  // 「以後每次都」兩種都有時，以「以後」為準
  const hits = SCOPES.map(([scope, re]) => ({ scope, m: re.exec(s) })).filter((x) => x.m), found = hits.find((x) => x.scope === 'following') ?? hits[0];
  if (!found) return { s, scope: null };
  let out = s;
  for (const { m } of hits) out = blank(out, m.index, m[0].length);
  // 「只有下週三那次」：「只有」和「那次」都是在說範圍
  const that = THAT_TIME.exec(out);
  if (that && found.scope === 'one') out = blank(out, that.index, that[0].length);
  return { s: out, scope: found.scope };
}
const THAT_TIME = R`[那這]一?次`;
const blank = (s, i, n) => s.slice(0, i) + ' '.repeat(n) + s.slice(i + n);
const PRONOUN = R`^(?:把|將|那|就|請|幫我|the|my|\s)*(?:整個(?:行程|活動)?|整件事?|它|他|這個|那個|這件(?:事)?|那件(?:事)?|這筆|那筆|這一?個|那一?個|(?:剛剛|剛才|剛|上一?個|上面|前面|最後|前一個|最新)(?:的)?(?:那|這)?(?:一)?(?:個|件|筆)?(?:行程|事|事情|日程|活動)?|時間|日期|it|that|this(?: one)?|the last one)?(?:的)?(?:時間|日期)?(?:也|都|先|再|就|可以|幫我|想|要|會|應該|改|的|\s)*$`;
const THAT_ONE = R`(?:的)?[那這]一?(?:件事情?|個(?:行程|活動|待辦|提醒)|[個件筆場堂次])$`;
const TRIM_HEAD = R`^(?:\s|'s\s|把|將|請|麻煩|幫我|替我|可以|可不可以|能不能|我想|我要|想|要|那[個場件堂次筆]?|這[個場件堂次筆]|就|先|再|還是|the\s|my\s|please\s|of\s|的|,)+`, TRIM_TAIL = R`(?:\s|的|先|也|都|就|再|可以|幫我|我們?|要|想|時間|日期|'s|,)+$`;

/** 被改的是哪一件：名稱，加上「明天的」「下午三點的」這種線索。 */
function readTarget(src, from, to, env) {
  const key = fold(src).slice(from, to);
  if (PRONOUN.test(key)) return { last: true };
  const part = src.slice(from, to), input = analyse(part, env), w = input.groups.reduce((a, g) => (a ? mergeWhen(a, g, input.key) ?? a : g), null), out = {};
  let a = 0, b = input.plain.length, plain = input.plain.replace(/\ue001/g, ' ');
  if (input.groups.some((g) => g.soft)) for (const g of input.groups) plain = blank(plain, g.from, g.to - g.from);
  for (let m; (m = TRIM_HEAD.exec(plain.slice(a, b))) && m[0]; ) a += m[0].length;
  for (let m; (m = TRIM_TAIL.exec(plain.slice(a, b))) && m[0]; ) b -= m[0].length;
  const that = THAT_ONE.exec(plain.slice(a, b));
  if (that && that.index > 0) b -= that[0].length;
  const query = part.slice(a, b).replace(/\s+/g, ' ').replace(/^[「『"']|[」』"']$/g, '').trim();
  if (query) out.query = query;
  if (w) {
    const r = resolve(w, env, { kind: 'event', title: fold(query), phrase: '', prev: null });
    if (r.date && (w.date || w.span || w.repeat)) out.date = r.date;
    if (r.start) out.start = r.start;
  }
  if (!query) out.last = true;
  return out;
}

// ---- 改成什麼 ----
const lastStart = (env) => { const t = env.last?.start ?? /T(\d{2}:\d{2})/.exec(env.last?.startAt ?? '')?.[1]; return t ? toMin(t) : null; };
// 「改到五點」沒說早晚：選離原本時間最近的
function nearest(clock, near, title) {
  if (toMinutes(clock) !== null) return clock;
  // 不知道原本幾點，就看名稱（聚餐、起床）猜早晚
  if (near === null) { const { min } = minutesOf(clock, { title }); return { ...clock, h: Math.floor(min / 60), m: min % 60, exact: true }; }
  const am = clock.h * 60 + clock.m, min = Math.abs(am - near) < Math.abs(am + 720 - near) ? am : am + 720;
  return { ...clock, h: Math.floor(min / 60), m: min % 60, exact: true };
}
const lastDate = (env) => env.last?.date ?? env.last?.startAt?.slice(0, 10) ?? null;
// 「下週三那次改到週五」說的是同一個星期的週五，不是離今天最近的
function sameWeek(tok, base, env) {
  if (tok?.say !== 'weekday' || tok.prefix || !base) return null;
  const d = addDays(base, tok.wd - weekday(base));
  return d >= env.today ? d : null;
}
const VALUE_FILLER = R`^(?:的|時候|時間|去|吧|喔|哦|好了|同一?個?時間|一樣的?時間|原本的?時間|時間不變|same time|at|to|on|for|再|再說|開始|就好|就可以|比較好|了|一次|\s|[,。!?~\ue001])*$`;
/** 整段都是時間 → 要改的欄位；還有別的字就回 null。 */
function timeChanges(src, from, to, env, target) {
  const part = src.slice(from, to), input = analyse(part, env), groups = input.groups;
  if (!groups.length || !VALUE_FILLER.test(input.plain)) return null;
  const w = groups.slice(1).reduce((a, g) => a && mergeWhen(a, g, input.key), groups[0]);
  if (!w) return null;
  const near = target.start ? toMin(target.start) : lastStart(env), out = {};
  if (w.repeat || w.weekdays) { const r = resolve(w, env, { kind: 'event', title: '', phrase: '', prev: null }); out.recurrence = r.recurrence; if (r.start) out.start = r.start; return out; }
  if (w.length && !w.clock && !w.date) return { durationMin: w.length };
  if (w.days && !w.date && !w.clock) return w.whole ? { allDay: true } : { durationMin: w.days * 1440 };
  const when = w.clock ? { ...w, clock: nearest(w.clock, near, fold(target.query ?? env.last?.title ?? '')) } : w, r = resolve(when, env, { kind: 'event', title: '', phrase: part.slice(...(w.phrase ?? [0, 0])).trim(), prev: null });
  if (w.date || w.moment) out.date = sameWeek(w.date, target.date ?? lastDate(env), env) ?? r.date;
  if (w.span) Object.assign(out, r.date ? { date: r.date } : null, { fuzzy: [{ field: 'date', phrase: part.slice(w.from, w.to).trim(), suggest: r.asks[0]?.options.map((o) => o.value) ?? [] }] });
  if (r.start) out.start = r.start;
  if (w.endClock) out.end = r.end; else if (w.length) out.durationMin = w.length;
  if (r.endDate && w.date && r.date && r.endDate !== r.date && (w.endDate || w.date.endDate || w.days)) { out.endDate = r.endDate; if (r.allDay) out.allDay = true; }
  if (w.whole) out.allDay = true;
  if (r.fuzzy.length) out.fuzzy = [...(out.fuzzy ?? []), ...r.fuzzy];
  return Object.keys(out).length && out.date !== null ? out : null;
}
const PRIORITIES = [['critical', R`^(?:最|非常|超)?(?:緊急|急件|很急|最急|最高|最重要|最優先|第一優先|優先處理|urgent)`], ['high', R`^(?:很|比較|非常)?(?:重要|高|優先|high|important)`], ['low', R`^(?:不急|不重要|低|low)`], ['normal', R`^(?:普通|一般|正常|中|normal)`]];
const CATEGORY_NAMES = [['study', R`^(?:學習|讀書|學校)`], ['work', R`^(?:工作|公事)`], ['life', R`^(?:生活|日常|家庭)`], ['create', R`^創作`], ['fun', R`^(?:娛樂|休閒|玩樂)`], ['other', R`^其他`]];
const FLEX = [['tentative', R`^(?:暫定|未定|待定|tentative)`], ['flexible', R`^(?:彈性|可以調整|flexible)`], ['fixed', R`^(?:固定|確定)`]], ALL_DAY = R`^(?:全天|整天|一整天|all day)`, ONLINE = R`^(?:線上|視訊|遠端|online)`;
const nameOf = (table, s) => table.find(([, re]) => re.test(s))?.[0] ?? null;
const clean = (s) => s.replace(/^[\s:：,，「『"']+|[\s,，。!！~」』"']+$/g, '').replace(/(?:吧|喔|哦|囉|好了|就好)$/, '').trim();

/** 「提前一小時」「前一天晚上八點」「準時」→ 提醒 */
const DAY_BEFORE = Y`(?:前(${QTY}|一)?(?:天|日)|前一?晚|當天)`, ON_TIME = R`準時|當下|開始時|到時候?`, NO_REMIND = R`不(?:用|要|必)?提醒|不要|取消|關掉|關閉|沒有`;
function reminderValue(src, from, to, env) {
  const s = fold(src).slice(from, to).trim(), list = amounts(s);
  if (NO_REMIND.test(s)) return [];
  if (ON_TIME.test(s)) return [remind(0)];
  const m = at(DAY_BEFORE, s, 0);
  if (m) {
    const days = /^当/.test(m[0]) ? 0 : m[1] ? num(m[1]) : 1, input = analyse(src.slice(from, to), env), w = input.groups.find((g) => g.clock || g.part);
    if (!w) return days ? [remind(days * 1440)] : null;
    const r = resolve({ ...w, date: null, span: null }, env, { kind: 'reminder', title: '', phrase: '', prev: null }), time = r.start ?? r.fuzzy[0]?.suggest[0], start = lastStart(env);
    return time ? [remind((start ?? 0) + days * 1440 - toMin(time), { at: { dayOffset: -days || 0, time } })] : null;
  }
  return list.length ? list.map((n) => remind(n)) : null;
}

// ---- 有指名欄位：「標題改成…」「地點換成…」「提醒改成…」 ----
const TO = '(?:改成|改為|改到|改在|換成|換到|換為|變成|變更為|更改為|更新為|設成|設為|設定為|調成|調到|調整為|提前到|提早到|延後到|延到|訂為|改|換|是|為|:|to\\b)', FIELDS = [
  ['title', '(?:標題|名稱|名字|主題|題目|title|name)'], ['location', '(?:地點|位置|場地|地址|教室|會議室|location|place)'], ['reminders', '(?:提醒(?:時間)?|通知|reminder)'], ['note', '(?:備註|註記|附註|說明|note)'], ['priority', '(?:優先(?:級|順序|權|度)?|重要(?:性|程度)|priority)'],
  ['category', '(?:分類|類別|類型|category)'], ['end', '(?:結束時間|結束|end time|end)'], ['length', '(?:長度|時長|時間長度|duration)'], ['when', '(?:開始時間|開始|時間|日期|time|date)'], ['recurrence', '(?:重複|頻率|週期)'], ['participants', '(?:參加者|參與者|與會者|人員)']
].map(([name, words]) => [name, R`^(.*?)(?:的)?${words}\s*(?:也|都|就|再|請|幫我|直接|\s)*${TO}\s*`]);
function namedField(c) {
  for (const [name, re] of FIELDS) {
    const m = re.exec(c.s);
    if (!m) continue;
    const from = c.from + m[0].length, value = clean(c.src.slice(from, c.to)), s = fold(value), target = readTarget(c.src, c.from, c.from + m[1].length, c.env);
    if (!value) return null;
    const changes = fieldValue(name, value, s, c, from, target);
    return changes && { target, changes };
  }
  return null;
}
// 「結束時間改成六點」沒說早晚：選開始之後的那一個
const SAYS_PART = R`早|上午|中午|下午|晚|凌晨|傍晚|[ap]m|:`, clockOf = (env) => { const m = lastStart(env); return m === null ? null : clockText(m); };
function laterThan(end, start, said) {
  if (!start || SAYS_PART.test(said)) return end;
  const min = toMin(end), other = (min + 720) % 1440, from = toMin(start), fits = [min, other].filter((m) => m > from).sort((a, b) => a - b);
  return fits.length ? clockText(fits[0]) : end;
}
function fieldValue(name, value, s, c, from, target) {
  if (name === 'title' || name === 'location') return { [name]: name === 'location' && ONLINE.test(s) ? '線上' : value };
  if (name === 'reminders') { const list = reminderValue(c.src, from, c.to, c.env); return list && { reminders: list }; }
  if (name === 'note') return { note: value };
  if (name === 'priority') { const p = nameOf(PRIORITIES, s); return p && { priority: p }; }
  if (name === 'category') { const p = nameOf(CATEGORY_NAMES, s); return p && { category: p }; }
  if (name === 'participants') return { participants: listRanges(value, 0, value.length, { spaces: true }).map(([a, b]) => ({ name: value.slice(a, b).trim() })) };
  const t = timeChanges(c.src, from, c.to, c.env, target);
  if (!t) return null;
  if (name === 'end') return t.start ? { end: laterThan(t.start, target.start ?? clockOf(c.env), s) } : null;
  return name === 'length' ? (t.durationMin ? { durationMin: t.durationMin } : null) : t;
}

// ---- 提醒、準備事項、備註、參與者 ----
const AMOUNT = `(?:${QTY}\\s?(?:個半|個)?\\s?(?:天|日|小時|鐘頭|分鐘|分|週|星期|禮拜|個?月)(?:半)?(?:又|\\s)*)+`;
const MORE_REMIND = R`(?:再|多|加|新增|增加).{0,3}(?:一個|一次)?(?:提醒|通知)`, REMIND_EARLY = R`(?:提前|提早|前)\s*${AMOUNT}(?:前)?(?:的時候)?(?:也|再|都|就|先|要)*(?:提醒|通知|叫)|(?:提醒|通知)(?:我)?(?:時間)?\s*(?:設(?:在|為|成)?)?\s*(?:提前|提早)\s*${AMOUNT}|${AMOUNT}前(?:也|再|都|就|先|要)*(?:提醒|通知|叫)`, STOP_REMIND = R`(?:不要|不用|不必|別|取消|關掉|關閉|刪掉)(?:再)?(?:提醒|通知)|(?:提醒|通知)(?:都)?(?:取消|關掉|關閉|刪掉|拿掉)`;
function reminderEdit(c) {
  const { s } = c, target = () => { const m = /^(.*?)(?=再|多|提醒|提前|提早|不要|不用|不必|别|取消|关|删|通知|加)/.exec(s); return readTarget(c.src, c.from, c.from + (m ? m[1].length : 0), c.env); };
  if (STOP_REMIND.test(s)) return { target: target(), changes: { reminders: [] } };
  const early = amounts(s);
  if (MORE_REMIND.test(s) && early.length) return { target: target(), changes: { addReminders: early.map((n) => remind(n)) } };
  // 自己帶日期時刻的是新的提醒（明天早上九點提醒我…），不是改設定
  if (!REMIND_EARLY.test(s) || !early.length || analyse(c.src.slice(c.from, c.to), c.env).groups.some((g) => g.clock || g.date)) return null;
  return { target: target(), changes: { reminders: early.map((n) => remind(n)) } };
}
const LIST_ADD = R`^(.*?)(?:再|還|也|多|另外)*(?:加上?|新增|增加|補上?|多)(?:一?[個項樣件條])?(?:要)?(?:準備(?:事項|物品)?|要帶的?(?:東西|物品)?|攜帶(?:物品)?|待帶|清單|檢查項目)\s*[:]?\s*`, LIST_TO = R`^(.*?)(?:的)?(?:準備(?:事項|物品)|攜帶(?:物品|清單)|要帶的(?:東西|物品)?|清單|檢查項目)(?:裡|上|再|也|還|多|要|幫我)*(?:加上?|新增|增加|補上?|多)(?:一?[個項樣件條])?\s*[:]?\s*(?=[^\s:])`, LIST_MORE = R`^(?:再|還|也|另外)+(?:要|得|需要|記得)*(?:帶|準備)(?:上)?\s*[:]?\s*`, LIST_DROP = R`^(.*?)(?:不用|不要|不必|不需要)(?:再)?(?:帶|準備)\s*`, LIST_DROP_AFTER = R`^(.+?)(?:就)?(?:不用|不要|不必)(?:再)?(?:帶|準備)了?${END}`;
const tidyItems = (src, from, to) => listRanges(fold(src), from, to).map(([a, b]) => clean(src.slice(a, b)).replace(/了$/, '')).filter(Boolean);
function checklistEdit(c) {
  let m = LIST_TO.exec(c.s) ?? LIST_ADD.exec(c.s) ?? LIST_MORE.exec(c.s);
  if (m) { const list = tidyItems(c.src, c.from + m[0].length, c.to); return list.length ? { target: readTarget(c.src, c.from, c.from + (m[1]?.length ?? 0), c.env), changes: { addChecklist: list.map((title) => ({ title, completed: false })) } } : null; }
  m = LIST_DROP_AFTER.exec(c.s);
  if (m && !/^\s*$/.test(m[1])) return { target: { last: true }, changes: { removeChecklist: tidyItems(c.src, c.from, c.from + m[1].length) } };
  m = LIST_DROP.exec(c.s);
  const list = m ? tidyItems(c.src, c.from + m[0].length, c.to) : [];
  return list.length ? { target: readTarget(c.src, c.from, c.from + m[1].length, c.env), changes: { removeChecklist: list } } : null;
}
const NOTE = R`^(.*?)(?:的)?(?:(?:再|幫我|請)*(?:加上?|新增|補上?|補充|寫)(?:一?[個條])?)?(?:備註|註記|附註)(?:裡|上|再|也|要|幫我)*(?:加上|加入|加|寫上|寫|補充|補上|補|新增|記)?\s*[:]?\s*`;
const noteEdit = (c) => { const m = NOTE.exec(c.s), note = m && clean(c.src.slice(c.from + m[0].length, c.to)); return note ? { target: readTarget(c.src, c.from, c.from + m[1].length, c.env), changes: { note } } : null; };
const GUEST_ADD = R`^(.*?)(?:再|也|還|另外|多)*(?:加上|加入|加|邀請?|多(?:找|約|叫|加))(?:一?[個位])?(?:人|參加者|與會者)?\s*[:]?\s*(?=[^\s:])`, GUEST_IN = R`^(?:把|讓)(.+?)(?:也|一起)*(?:加進來|加入|加進去|拉進來|加上)${END}`, GUEST_OUT = R`^(.*?)(?:不要|不用|不)(?:再)?(?:找|約|叫|邀請?|跟)\s*`;
const wholePeople = (c, from) => { const s = `跟${fold(c.src).slice(from, c.to)}`, list = findPeople(s, 0, s.length, `跟${c.src.slice(from, c.to)}`), end = list[list.length - 1]?.to; return list.length && VALUE_FILLER.test(s.slice(end).replace(R`^(?:一起|進來|進去|參加|來|去|的)+`, '')) ? list.map((p) => c.src.slice(from + p.from - 1, from + p.to - 1).trim()) : null; };
const GUEST_FIELD = R`^(.*?)(?:的)?(?:參加者|參與者|與會者|人員|名單|(?:參加|參與|與會|同行|一起)的人)(?:再|也|還|要|多|請|幫我)*(?:加上?|加入|新增|增加|補上?)\s*`;
// 已經說了是「參加的人」，兩三個字的就都當成名字
const LIKE_NAME = /^(?:[\u4e00-\u9fff]{2,4}|[a-z][a-z.'-]*(?: [a-z][a-z.'-]*)?)$/;
function listedNames(c, from) {
  const value = clean(c.src.slice(from, c.to)), names = listRanges(fold(value), 0, value.length).map(([a, b]) => value.slice(a, b).trim());
  return names.length && names.every((x) => LIKE_NAME.test(fold(x))) ? names : null;
}
function guestEdit(c) {
  const listed = GUEST_FIELD.exec(c.s), named = listed && (listedNames(c, c.from + listed[0].length) ?? wholePeople(c, c.from + listed[0].length));
  if (named) return { target: readTarget(c.src, c.from, c.from + listed[1].length, c.env), changes: { addParticipants: named.map((name) => ({ name })) } };
  let m = GUEST_IN.exec(c.s);
  if (m) { const from = c.from + 1, people = wholePeople({ ...c, to: from + m[1].length }, from); if (people) return { target: { last: true }, changes: { addParticipants: people.map((name) => ({ name })) } }; }
  m = GUEST_ADD.exec(c.s);
  const add = m && wholePeople(c, c.from + m[0].length);
  if (add) return { target: readTarget(c.src, c.from, c.from + m[1].length, c.env), changes: { addParticipants: add.map((name) => ({ name })) } };
  m = GUEST_OUT.exec(c.s);
  const drop = m && wholePeople(c, c.from + m[0].length);
  return drop ? { target: readTarget(c.src, c.from, c.from + m[1].length, c.env), changes: { removeParticipants: drop } } : null;
}

// ---- 取消、重複 ----
const NOT_EVENT = R`計時|番茄鐘|音樂|播放|錄音|訂閱|續訂|續費|續約|自動續|會籍|會員|訂單|帳號|扣款|信用卡|合約|方案|服務|追蹤|授權|照片|檔案|信件|郵件|^文化$|文字|底色|粗體|斜體|底線|字體|格式|樣式|選取|置頂|收藏|靜音|勾選|縮排|\bapps?\b|軟體|文件|影片|垃圾|訂房|訂位|機票|保險|按讚|subscription|membership|order|account|photos?|files?|emails?`;
const DROP = '(?:取消掉?|刪掉|刪除|刪了|刪(?![減節改去繁修])|移除|拿掉|砍掉|作廢)', CANCEL_HEAD = R`^(?:先|就|都|直接|幫我|請|\s)*${DROP}(?:掉|了)?\s*(?:這個|那個)?`, CANCEL_TAIL = R`^(.*?)(?:先|都|就|全部|直接|幫我|\s)*(?:${DROP}|不(?:去|開|上|用|要|參加|辦|約|做|來|見|吃|看)了|停課|停一次|請假一次|請一次假|暫停(?:一次)?|作罷|免了|不去|不開)(?:掉|了|吧|好了|\s|[,。!~])*$`, CANCEL_EN = /^(?:please )?(?:cancel|delete|remove|drop|scrap)\s+/;
const NO_REPEAT = R`(?:不要|不用|不|取消|停止|別)(?:再)?重複|(?:只要|就)(?:這)?一次就好`, UNTIL = R`^(.*?)(?:重複|只)?(?:到|直到)(.+?)(?:為止|就好|結束|就停)${END}`, REPEAT_TO = R`^(.*?)(?:重複|循環|持續|每次)(?:到|直到|至)(.+?)${END}`;
function cancelEdit(c) {
  if (NO_REPEAT.test(c.s)) return { target: { last: true }, changes: { recurrence: null } };
  let m = CANCEL_HEAD.exec(c.s) ?? CANCEL_EN.exec(c.s);
  let from = c.from, to = c.to;
  if (m) from = c.from + m[0].length; else { m = CANCEL_TAIL.exec(c.s); if (!m) return null; to = c.from + m[1].length; }
  const rest = fold(c.src).slice(from, to);
  if (NOT_EVENT.test(rest)) return null;
  const target = readTarget(c.src, from, to, c.env);
  // 「明天的牙醫不去了」是取消；「早餐不吃了」這種沒有行程可對的，信心放低讓上層決定
  return { op: 'cancel', target, changes: {} };
}
// 「把地點拿掉」「清空備註」：清掉的是那一欄，不是整件事
const CLEAR = '(?:清空|清掉|清除|拿掉|刪掉|刪除|移除|去掉|取消|不要了|不要)', FIELD_EMPTY = [
  ['location', null, '(?:地點|位置|場地|地址)'], ['url', null, '(?:會議|線上)?(?:連結|網址|鏈接)'], ['note', '', '(?:備註|註記|附註)'], ['participants', [], '(?:參加者|參與者|與會者|參加的人)'], ['checklist', [], '(?:準備(?:事項|物品)|攜帶物品|要帶的東西|檢查項目)'], ['recurrence', null, '(?:重複)']
].map(([name, value, words]) => [name, value, R`^(.*?)(?:的)?${words}(?:全部|都|先|也|就|\s)*${CLEAR}${END}`, R`^(?:先|就|都|幫我|請|\s)*${CLEAR}(.*?)(?:的)?${words}${END}`]);
function clearEdit(c) {
  for (const [name, value, after, before] of FIELD_EMPTY) {
    const m = after.exec(c.s) ?? before.exec(c.s);
    if (m) { const i = c.from + (m[1] ? m[0].indexOf(m[1]) : 0); return { target: readTarget(c.src, i, i + m[1].length, c.env), changes: { [name]: value } }; }
  }
  return null;
}
function untilEdit(c) {
  const m = UNTIL.exec(c.s) ?? REPEAT_TO.exec(c.s), from = m && c.from + m[0].indexOf(m[2], m[1].length);
  const t = m && timeChanges(c.src, from, from + m[2].length, c.env, {});
  return t?.date && !t.start ? { target: readTarget(c.src, c.from, c.from + m[1].length, c.env), changes: { until: t.date } } : null;
}

// ---- 往前往後挪、加長縮短 ----
const LATER = '(?:延後|往後(?:挪|延|移|推|調)?|推遲|順延|延遲|延(?!長)|晚)', EARLIER = '(?:提前|提早|往前(?:挪|移|推|調|提)?|早)';
const SHIFT = R`^(.*?)(?:再|都|也|先|就|要|想|可以|幫我|全部|\s)*(?:(${LATER})|(${EARLIER}))(?:個)?\s*(${AMOUNT})(?:開始|再開始|左右)?${END}`, EXTEND = R`^(.*?)(?:再|都|也|先|就|\s)*(?:(延長|加長|拉長|多)|(縮短|減少|少))(?:個)?\s*(${AMOUNT})${END}`;
const SHIFT_EN = /^(?:please )?(?:(postpone|delay|push(?: back)?)|(advance|bring forward))\s*(.*?)\s*(?:back\s+)?(?:by\s+)?((?:\d+|an?|half an?|one|two|three)\s*(?:minute|min|hour|hr|day|week)s?)[\s.!]*$/, EN_DAYS = /day|week/;
function split(s) {
  let days = 0, minutes = 0;
  for (const m of s.matchAll(new RegExp(EACH_AMOUNT.source, 'g'))) { const n = amounts(m[0])[0] ?? 0; if (n % 1440 === 0 && !/[时分]|钟头/.test(m[0])) days += n / 1440; else minutes += n; }
  return { days, minutes };
}
const EACH_AMOUNT = R`${QTY}\s?(?:個半|個)?\s?(?:天|日|小時|鐘頭|分鐘|分|週|星期|禮拜|個?月)(?:半)?`;
function shiftEdit(c) {
  let m = EXTEND.exec(c.s);
  if (m) { const { days, minutes } = split(m[4]); return { target: readTarget(c.src, c.from, c.from + m[1].length, c.env), changes: { extendMin: (m[3] ? -1 : 1) * (days * 1440 + minutes) } }; }
  m = SHIFT.exec(c.s);
  if (m && !isDoing(m[1])) { const { days, minutes } = split(m[4]), sign = m[3] ? -1 : 1; return { target: readTarget(c.src, c.from, c.from + m[1].length, c.env), changes: { shift: { days: sign * days || 0, minutes: sign * minutes || 0 } } }; }
  m = SHIFT_EN.exec(c.s);
  if (!m) return null;
  const n = (/^half/.test(m[4]) ? 0.5 : parseInt(m[4], 10) || { two: 2, three: 3 }[m[4].split(' ')[0]] || 1) * (m[2] ? -1 : 1), unit = /week/.test(m[4]) ? 7 : /day/.test(m[4]) ? 1 : /h(?:ou)?r/.test(m[4]) ? 60 : 1, at0 = m[3] ? c.from + c.s.indexOf(m[3], m[1]?.length ?? m[2].length) : c.from;
  return { target: readTarget(c.src, at0, at0 + m[3].length, c.env), changes: { shift: EN_DAYS.test(m[4]) ? { days: n * unit, minutes: 0 } : { days: 0, minutes: n * unit } } };
}
// 「明天晚半小時下班」前面是在講自己做什麼，不是挪行程
const isDoing = (s) => R`(?:下班|上班|起床|睡|出門|到)$`.test(s.trim());

// ---- 改到…、改成… ----
const CHANGE = '(?:更改|變更|調整|改|換|挪|移|調|搬|排)', MOVE_TO = R`^(.*?)(?:(?:先|都|就|再|也|直接|\s)*)(?:往前|往後|提前|提早|延後|順延|推遲|延長|縮短|拉長|延|拖|${CHANGE})+(?:到|成|為|至|在|去|作)\s*`, MOVE_BARE = R`^(.*?)(?:都|就|先|也)?(?:改|換|(?:調|移|挪)(?=回))(?:約|訂|排|在|回)?\s*(?=線上|今|明|後|大後|下|這|本|週|星期|禮拜|早|晚|上午|中午|\d|[一兩二三四五六七八九十]+[點月])`;
const NOT_PLACE_MOVE = R`^\s*(?:搬|排|拖)`;
const MOVE_EN = /^(?:please )?(?:move|reschedule|shift|change|push|switch)\s+(.*?)\s*\b(?:to|until|for)\s+/, MAKE_EN = /^(?:please )?make it\s+/, RENAME = R`^(.*?)(?:重新命名|改名字?|更名|改叫|rename\s)(?:為|成|叫|做)?\s*`;
const RENAME_EN = /^(?:please )?rename\s+(.*?)\s*\bto\s+(.+)$/;
function moveEdit(c) {
  const en = RENAME_EN.exec(c.s), renamed = en && clean(c.src.slice(c.to - en[2].length, c.to));
  if (renamed) { const at0 = c.from + c.s.indexOf(en[1], 6); return { target: readTarget(c.src, at0, at0 + en[1].length, c.env), changes: { title: renamed } }; }
  const r = RENAME.exec(c.s), named = r && clean(c.src.slice(c.from + r[0].length, c.to));
  if (named) return { target: readTarget(c.src, c.from, c.from + r[1].length, c.env), changes: { title: named } };
  const m = MOVE_TO.exec(c.s) ?? MOVE_EN.exec(c.s) ?? MAKE_EN.exec(c.s) ?? MOVE_BARE.exec(c.s);
  if (!m) return null;
  const headAt = m[1] ? c.from + m[0].indexOf(m[1]) : c.from, target = readTarget(c.src, headAt, headAt + (m[1]?.length ?? 0), c.env), from = c.from + m[0].length, value = clean(c.src.slice(from, c.to)), s = fold(value);
  if (!value) return null;
  const time = timeChanges(c.src, from, c.to, c.env, target);
  // 「縮短成半小時」「延長到五點」改的是長度與結束，不是開始
  if (time && /[长短]/.test(m[0].slice(m[1]?.length ?? 0))) return time.durationMin ? { target, changes: { durationMin: time.durationMin } } : time.start ? { target, changes: { end: time.start } } : null;
  if (time) return { target, changes: time };
  // 「搬到新家」「排到前面」不是在改行程的地點
  if (NOT_PLACE_MOVE.test(m[0].slice(m[1]?.length ?? 0))) return null;
  const changes = plainValue(c, s, value, target, from);
  return changes && { target, changes };
}
function plainValue(c, s, value, target, from) {
  if (ALL_DAY.test(s)) return { allDay: true };
  if (ONLINE.test(s) && s.length <= 6) return { location: '線上' };
  const flex = nameOf(FLEX, s), priority = nameOf(PRIORITIES, s);
  if (flex && s.length <= 4) return { flexibility: flex };
  if (priority && s.length <= 6 && s.length > 1) return { priority };
  const category = /[类]|分类/.test(s) ? nameOf(CATEGORY_NAMES, s) : null;
  if (category) return { category };
  const spot = `在${s}`, place = findPlace(spot, 0, spot.length);
  if (place && (place.name || place.at[1] >= spot.length)) return { location: place.name ?? value };
  // 「把日文複習改成英文複習」：前後有共同的字，是改名字
  const q = fold(target.query ?? '');
  return q.length >= 2 && s.length >= 2 && (s.endsWith(q.slice(-2)) || s.startsWith(q.slice(0, 2))) ? { title: value } : null;
}
const LEVEL = { 高: 'high', 低: 'low' }, RAISE = R`^(.*?)(?:的)?(?:優先(?:級|順序|權|度)?|重要(?:性|程度))\s*(?:調|拉|提|降|改|設|變)(?:到|成|為)?\s*([高低])|^(.*?)(?:調|提|拉|降)([高低])(?:.{0,3})(?:優先|重要)`;
// 「改短一點，45 分鐘就好」「拉長到兩小時」說的是新的長度；「縮短一小時」是減掉一小時，交給下面
const RESIZE = R`^(.*?)(?:改|縮|拉|調|弄|變)(?:短|長)(?:一?[點些][\s,]*(?:到|成|為|改成)?|[\s,]*(?:到|成|為|改成)|\s*,)\s*(.+)$`;
function resizeEdit(c) {
  const m = RESIZE.exec(c.s), from = m && c.from + m[0].length - m[2].length, time = m && timeChanges(c.src, from, c.to, c.env, {});
  return time?.durationMin ? { target: readTarget(c.src, c.from, c.from + m[1].length, c.env), changes: { durationMin: time.durationMin } } : null;
}
// 「聚餐的時間改一下，七點半」；只說要改、沒說改成什麼時 changes 是空的，由上層問
const ALTER = R`^(.*?)(?:的)?(?:時間|日期|時段)?(?:想|要|得|可以|能不能|需要|麻煩|幫我|\s)*(?:改一?下(?:時間|日期)?|換一?下(?:時間|日期)?|調一?下(?:時間|日期)?|調整一?下(?:時間|日期)?|改個?(?:時間|日期|期)|換個?(?:時間|日期)|改時間|改期|換時間|喬時間|調時間)(?:了|吧|嗎|\s|[,。!?])*(?:改)?(?:到|成|為)?\s*(.*)$`;
function alterEdit(c) {
  const m = ALTER.exec(c.s);
  if (!m) return null;
  const target = readTarget(c.src, c.from, c.from + m[1].length, c.env), time = m[2] ? timeChanges(c.src, c.from + m[0].length - m[2].length, c.to, c.env, target) : {};
  return time && (target.last || target.query) ? { op: 'move', target, changes: time, unsaid: !m[2] } : null;
}
const PIN = R`^(.*?)(?:標(?:成|記為|記成|為)|設(?:成|為)|當(?:成|作))\s*(.+)$`;
function markEdit(c) {
  const level = RAISE.exec(c.s);
  if (level) return { target: readTarget(c.src, c.from, c.from + (level[1] ?? level[3] ?? '').length, c.env), changes: { priority: LEVEL[level[2] ?? level[4]] } };
  const m = PIN.exec(c.s), priority = m && nameOf(PRIORITIES, m[2]);
  if (priority) return { target: readTarget(c.src, c.from, c.from + m[1].length, c.env), changes: { priority } };
  return m && ALL_DAY.test(m[2]) ? { target: readTarget(c.src, c.from, c.from + m[1].length, c.env), changes: { allDay: true } } : null;
}
const URL_HEAD = R`^(.*?)(?:的)?(?:(?:會議|線上|zoom)?(?:連結|網址|鏈接|link|url)|(?:再|也|要|請|幫我|\s)*(?:加|改|換|補|貼|放|附))`;
const URL_ADD = /(?:(?:加|改|换|补|贴).{0,6}?(?:连结|网址|链接|link|url)|(?:连结|网址|链接|link|url).{0,4}?(?:加|改|换|补|贴|是|为|:|to)).{0,4}?(https?:\/\/\S+)/, SCOPE_ONLY = R`^(?:只|就|先|都|要|改|動|用|套用|也|\s)*(?:改|動|這樣|套用|適用)?(?:就好|就可以|了|吧|\s|[,。!])*$`;

const RULES = [reminderEdit, clearEdit, namedField, noteEdit, checklistEdit, cancelEdit, resizeEdit, shiftEdit, alterEdit, moveEdit, markEdit, untilEdit, guestEdit];
function readClause(src, from, to, env) {
  const key = fold(src), lead = R`^(?:\s|,|芝芝|嗯|喔|好|ok|不對|不是|等等|請|麻煩你?|拜託|可以|那就|那|幫我|替我)*`.exec(key.slice(from, to))[0].length, scoped = takeScope(key.slice(from + lead, to));
  const url = URL_ADD.exec(scoped.s);
  if (url) { const i = from + lead + url.index + url[0].length - url[1].length; const head = URL_HEAD.exec(scoped.s)?.[1].length ?? 0; return { target: readTarget(src, from + lead, from + lead + head, env), changes: { url: src.slice(i, i + url[1].length) }, scope: scoped.scope }; }
  if (scoped.scope && SCOPE_ONLY.test(scoped.s)) return { op: 'scope', target: { last: true }, changes: {}, scope: scoped.scope };
  // 「之後的瑜伽課」：說範圍的字也要從原文拿掉，不然會變成名稱的一部分
  const masked = [...scoped.s].map((ch, k) => (ch === ' ' ? ' ' : src[from + lead + k])).join(''), c = { src: src.slice(0, from + lead) + masked + src.slice(to), s: scoped.s, from: from + lead, to, env };
  for (const rule of RULES) { const hit = rule(c); if (hit) return { ...hit, scope: scoped.scope }; }
  return null;
}

const MOVES = ['date', 'start', 'end', 'endDate', 'shift', 'fuzzy'];
const opOf = (parts, changes) => (parts.some((p) => p.op === 'cancel') ? 'cancel' : Object.keys(changes).some((k) => MOVES.includes(k)) ? 'move' : Object.keys(changes).length ? 'update' : parts[0].op ?? 'update');

/** 看懂「修改既有事情」的話；不是修改回 null。 */
export function parseEdit(text, ctx) {
  const env = makeEnv(ctx), said = String(text ?? '').trim().replace(/[\s。.!！~～]+$/, '');
  if (!said || said.length > 200) return null;
  const tight = tighten(said), src = tight.text;
  const whole = readClause(src, 0, src.length, env), parts = [];
  if (whole && !/[,，;；。]\s*\S/.test(src)) parts.push(whole);
  else {
    let from = 0;
    for (const piece of src.split(/([,，;；。\n])/)) { if (/^[,，;；。\n]?$/.test(piece)) { from += piece.length; continue; } const hit = readClause(src, from, from + piece.length, env); if (hit) parts.push(hit); else if (!from) parts.unread = true; from += piece.length; }
    // 「再多提醒一次，提前十分鐘」要連在一起才看得懂
    if (whole && (!parts.length || parts.some((p) => p.unsaid) || whole.changes.addReminders || whole.changes.reminders || (parts.unread && whole.changes.durationMin))) { parts.length = 0; parts.push(whole); }
  }
  if (!parts.length || (parts.unread && !parts[0])) return null;
  const changes = Object.assign({}, ...parts.map((p) => p.changes)), target = parts.map((p) => p.target).find((t) => t.query) ?? parts[0].target, scope = parts.map((p) => p.scope).find(Boolean) ?? 'one';
  return { op: opOf(parts, changes), scope, target: spaced(target, tight), changes: spaced(changes, tight), confidence: confidenceOf(target, changes, env) };
}
// 比對時拿掉的空格（B1 會議室、第 3 章），回傳的名稱與內容要補回來
const spaced = (v, tight) => (typeof v === 'string' ? tight.restore(v) : Array.isArray(v) ? v.map((x) => spaced(x, tight)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'recurrence' || k === 'reminders' || k === 'suggest' ? x : spaced(x, tight)])) : v);
function confidenceOf(target, changes, env) {
  let c = 0.75;
  if (target.query) c += startsAction(fold(target.query)) && target.query.length > 6 ? 0 : 0.1; else c += env.last ? 0.2 : 0;
  if (Object.keys(changes).length > 1) c += 0.05;
  return Math.round(Math.min(0.98, c) * 100) / 100;
}
