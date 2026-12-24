// 沒有模型時，這句話是不是在叫日程的工具。回 { args, score, ask }；看不出來就回 null，缺資訊就問，不替使用者決定。
import { calTz, occurrences } from '../../../core/agenda.mjs';
import { today, addDays, addMinutes, diffDays, diffMinutes, dateOf } from '../../../core/time.mjs';
import { zonedToISO } from '../../../cal/tz.mjs';
import { has, same } from '../../../core/find.mjs';
import { store } from '../../../core/store.mjs';
import { titleOf } from '../../../core/registry.mjs';
import { parseSchedule, parseEdit, parseQuery, parseWhen, parseBirthday, chineseNumber } from '../../../nl/index.mjs';
import { tellings } from '../../../nl/when.mjs';
import { fold } from '../../../nl/fold.mjs';
import { readText, asksOf, problems } from './draft.mjs';
import { timeChoices } from '../plan/choices.mjs';
import { sayDay, localDay, localTime } from './words.mjs';
import { changesOf, followSkip, followUpdate, followDrop } from './follow.mjs';
import { arranging, arrangeWork, callAway, copyMany, loadOf, planBack, shiftMany, travelTo } from './arrange.mjs';

// last 是剛剛做出來的東西的編號，只有「接著上一句改」用得到（follow.mjs）；別的句子不能因為它而多幾分把握
const ctxOf = (c) => ({ ...c, tz: calTz(), last: null });
// 「下午茶 120 元」是一筆花費，不是下午的行程
const MONEY = /\d\s*(?:元|塊錢?|圓|円|台幣|日圓|美金|港幣|人民幣)|[$＄¥￥]\s*\d/, CLOCK = /[點:：]\s*(?:\d|半|整|鐘|到|開|去|見|和|跟|$)|\d\s*點|[一二兩三四五六七八九十]點/;
// 問日曆的句子，至少會提到時間、行程或約好的事。日期的寫法很多（12/28、明早、三天後、明年），這裡列不完的由 dated() 用 parseWhen 補
const CAL = /[今明昨後前]天|今晚|[今明昨][早晚]|[今明去後前]年|天[後前]|\d{1,2}\s*[/月]\s*\d|週|周|星期|禮拜|月|[號日]|早上|上午|中午|下午|晚上|幾點|什麼時候|何時|下一[個場堂次件項]|接下來|等一下|待會|稍後|晚一?點|這[幾兩]天|年[底初]|(?:什麼|哪些|幾件)事|行程|日程|日曆|安排|計[畫劃]|活動|會議|開會|幾[個場]會|[上下有]課|[約見聚]|考試|面試|看診|回診|班|飛機|航班|高鐵|火車|幹嘛|忙什麼|要忙|\b(?:today|tomorrow|tonight|week|weekend|calendar|schedule|agenda|meetings?)\b/i;
const dated = (text, c) => { const w = parseWhen(text, ctxOf(c)); return !!(w?.date || w?.range); };
// 「記得問阿哲星期六有沒有空」「跟阿哲說我星期六有空」：有空是要講給別人聽的話，不是在找自己的空檔
const toldTo = (text) => tellings(fold(text)).length > 0;
const TASKY = /(?:待辦|代辦|任務|todo|to-do|買|繳|記得(?!帶)|別忘了|提醒我(?!開會|上課)|截止)/i, LOOK = /(?:有什麼|有哪些|幾點|什麼時候|有沒有|排了|多少|幾個|在哪|[嗎?？]\s*$)/;

// ---------- 新增 ----------
// 「改成十點」是在改剛剛那個，不能多出一個叫「改成」的日程
const EDITING = /^(?:[再也就先都還是]|那|啊|不對)*(?:改|換|延|挪|移|調)(?:成|到|為|回|至|在|後|去|約)?$/;
// 「把下週三下午三點的會議換算成紐約時間」是在問那邊幾點，交給換算
const CONVERT = /換算|時差|(?:換|轉)(?:成|為|到).{1,10}(?:時間|時區)|是.{1,8}(?:的)?幾點/;
// 「匯出 12/25 到 12/31 的日程」是要檔案，不是那幾天有一個叫「匯出日程」的安排
const exporting = (text) => /匯出|導出/.test(text) && /(?:日曆|行事曆|日程|行程|ics)/i.test(text);
function create(text, c) {
  if (exporting(text) && !CLOCK.test(text)) return null;
  const x = ctxOf(c); if (LOOK.test(text) && !/安排|加|排一|約/.test(text.replace(/紐約/g, ''))) return null; if (CONVERT.test(text) || arranging(text, c)) return null;
  if (parseBirthday(text, x)) return null;      // 生日記在聯絡人或倒數，日曆會從那裡拿來顯示，不另外存一份
  if (MONEY.test(text) && !CLOCK.test(text)) return null; const items = parseSchedule(text, x).items; if (!items.length || items.every((d) => d.kind !== 'event')) return null;
  const { forms } = readText(text, {}), f = forms[0]; if (!f?.title || EDITING.test(f.title)) return null; const said = items[0].confidence ?? 0.6, verb = /(?:日程|行程|行事曆|日曆|安排|約|開會|上課|會議)/.test(text); if (!f.date && !f.start && !verb) return null;   // 「看醫生」沒說哪天，先當待辦
  const score = Math.min(0.97, Math.max(0.6, said) + (verb ? 0.08 : 0) - (TASKY.test(text) && !f.start ? 0.35 : 0));
  const args = { text, ...(forms.length === 1 && { title: f.title }) }, qs = forms.length === 1 ? asksOf(f) : []; if (!qs.length) return { args, score };
  // 「明天下午」只給建議，讓使用者選；連哪一天都沒說的，選了日子再選時刻，也可以是整天
  const whole = { label: '整天', value: 'allDay' }, apply = (a, v) => { if (v === 'allDay') { a.allDay = true; delete a.start; } }, ask = qs.map((q) => (q.field === 'start' ? { field: 'start', text: q.text, type: 'time', options: [...timeChoices(f).map((o) => ({ label: `${o.label}${o.note ? `（${o.note}）` : ''}`, value: o.value })), whole], apply } : { field: q.field, text: q.text, options: q.options }));
  if (!f.date && !f.start && !f.allDay) ask.splice(1, 0, { field: 'start', text: '幾點開始？', type: 'time', options: [whole], apply });
  return { args, score, ask };
}
// ---------- 改、刪、狀態 ----------
// 找叫這個名字的日程：還沒結束的先，再看離現在多近；past：說的是「做完了、開始了」，剛過去的也算近。已經取消的，只有找不到別的時才算
const over = (o) => (o.allDay ? o.endAt < today() : Date.parse(o.endAt) <= Date.now());
export const findNear = (q, date, days = 60, past = false) => { const t = today(), all = occurrences(date || addDays(t, -7), date || addDays(t, days), { all: true }), live = all.filter((o) => o.event.status !== 'cancelled'), k = String(q || '').trim(); const near = (l) => (k ? l.filter((o) => has(titleOf(o.event), k)) : date ? l : []), some = near(live), hit = some.length ? some : near(all); return hit.sort((a, b) => (past ? 0 : over(a) - over(b)) || Math.abs(Date.parse(a.startAt) - Date.now()) - Math.abs(Date.parse(b.startAt) - Date.now())); };
// 重複的日程只留排最前面的那一次
export const uniq = (l) => { const seen = new Set(); return l.filter((o) => !seen.has(o.event.id) && seen.add(o.event.id)); };
// 找到好幾個就讓使用者選；要改成什麼，等知道是哪一次才算得出來
// near：只是要看的，同名的好幾個（一週兩堂的課）直接拿最近的那一個
export const nearest = (l) => (l.length > 1 && l.every((o) => titleOf(o.event) === titleOf(l[0].event)) ? l.slice(0, 1) : l);
function target(query, date, build, score, { past, near } = {}) {
  const all = uniq(findNear(query, date, 60, past)), l = near ? nearest(all) : all; if (!l.length) return null; const fill = (o) => ({ ...build(o), id: o.event.id, date: o.originalDate, query: titleOf(o.event) }); if (l.length === 1) return { args: fill(l[0]), score };
  const some = l.slice(0, 5); return { args: {}, score, ask: [{ field: 'query', text: '哪一個？', options: some.map((o) => ({ label: `${titleOf(o.event)}（${sayDay(dateOf(o.startAt))}${o.allDay ? '' : ' ' + localTime(o.startAt)}）`, value: o.key })), apply: (a, v) => { const o = some.find((x) => x.key === v); if (o) Object.assign(a, fill(o)); } }] };
}
const edit = (build) => (text, c) => { const e = parseEdit(text, ctxOf(c)); if (!e || (e.confidence ?? 0) < 0.5 || (!e.target?.query && !e.target?.date)) return null; const make = build(e); return make && target(e.target.query, e.target.date, make, Math.min(0.96, e.confidence)); };
// 「把讀書會改成兩小時」「讀書會加上小安」：說了名字、改的不只是開始時間
const named = (text, c) => { const e = parseEdit(text, ctxOf(c)); if (!e?.target?.query || !Object.keys(e.changes || {}).length || !(e.op === 'update' || (e.op === 'move' && e.changes.end)) || (e.confidence ?? 0) < 0.5) return null; return target(e.target.query, e.target.date, (o) => ({ changes: changesOf(o, e, c), ...(isSeries(o.event) && e.scope && e.scope !== 'one' ? { scope: e.scope } : null) }), Math.min(0.9, e.confidence)); };
const mark = (re) => (text) => { const q = re.exec(text.trim())?.groups?.q?.replace(/^(?:把|將|我)|(?:的)?(?:日程|行程)$/g, '').trim(); return q && findNear(q).length ? target(q, null, () => ({}), 0.86, { past: true }) : null; };
// 新的日期、時刻、位移 → 新的開始和結束
const moveTo = (e) => { const x = e.changes || {}; if (e.op !== 'move' || !(x.date || x.start || x.shift || x.durationMin)) return null; return (o) => { const shift = x.shift ? (x.shift.days || 0) * 1440 + (x.shift.minutes || 0) : 0, len = x.durationMin || (o.allDay ? 60 : diffMinutes(o.startAt, o.endAt)), day = x.date || localDay(o.startAt), scope = isSeries(o.event) && e.scope && e.scope !== 'one' ? { scope: e.scope } : null; if (shift) return { ...by(o, shift), ...scope }; if (o.allDay && !x.start) return { startAt: day, endAt: addDays(day, diffDays(o.startAt, o.endAt)), ...scope }; const startAt = zonedToISO(day, x.start || localTime(o.startAt), calTz()); return { startAt, endAt: x.end ? zonedToISO(x.end <= x.start ? addDays(day, 1) : day, x.end, calTz()) : addMinutes(startAt, len), ...scope }; }; };
const by = (o, minutes) => (o.allDay ? { startAt: addDays(o.startAt, Math.round(minutes / 1440)), endAt: addDays(o.endAt, Math.round(minutes / 1440)) } : { startAt: addMinutes(o.startAt, minutes), endAt: addMinutes(o.endAt, minutes) });
const isSeries = (ev) => !!(ev.recurrence || ev.extraDates?.length);
// 「把讀書會往後一週」
const N = { 一: 1, 兩: 2, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7 };
function later(text) { const m = /^(?:把|將)?(?<q>.{1,20}?)(?:往|向)?(?<way>後|前)(?:挪|移|延|推|調)?\s*(?<n>\d{1,2}|[一兩二三四五六七])\s*個?(?<u>天|週|星期|禮拜|小時)/.exec(text.trim()); if (!m) return null; const g = m.groups, k = (N[g.n] || +g.n) * ({ 天: 1440, 小時: 60 }[g.u] || 10080) * (g.way === '前' ? -1 : 1); return target(g.q.trim(), null, (o) => by(o, k), 0.84); }
const GONE = /(?:刪|移除|拿掉|丟掉)/;

// 「把讀書會的地點改成圖書館」「讀書會的提醒改成提前一小時」「把讀書會連到筆記讀書心得」
// how.loose：說的名字只是某個日程標題的一部分（「把小安連到阿哲」碰巧有一個「和小安吃晚餐」）時給的分數，比同名的低，讓「兩邊都是別的東西」的工具先接
const FIELD = { 地點: 'location', 名稱: 'title', 標題: 'title', 備註: 'description', 連結: 'url' }, bare = (v) => v.trim().replace(/^[「『"]|[」』"。]$/g, '');
const said = (re, make, how) => (text, c) => { const g = re.exec(text.trim())?.groups; if (!g) return null; const q = g.q.replace(/^(?:把|將|我)/, '').trim(), hit = q ? findNear(q) : [], args = hit.length ? make(g, c) : null; return args && target(q, null, () => args, how?.loose && !hit.some((o) => same(titleOf(o.event), q)) ? how.loose : 0.9, how); };
const bells = (v, c) => { const l = parseSchedule(`今天九點開會，${v}${/提醒/.test(v) ? '' : '提醒我'}`, ctxOf(c)).items[0]?.reminders; return l?.length ? { reminders: l.map((r) => ({ offsetMinutes: r.offsetMinutes })) } : null; };

// 「畢業專題截止前三個工作天寄給老師」：照別的日期算的。節日前幾天會直接變成那一天的待辦，這裡只接日程和專案（日期會變的）
const UNITS = { 工作天: 'workday', 工作日: 'workday', 上班日: 'workday', 天: 'day', 日: 'day', 週: 'week', 周: 'week', 星期: 'week', 禮拜: 'week', 月: 'month' }, OFFSET = /^(?:在|幫我在)?(?<q>.{2,20}?)(?:的)?(?:截止|到期|期限|交件|開始|舉行)?(?:日|那天)?(?:的)?(?:之|以)?(?<way>前|後)(?:的)?\s*(?<n>\d{1,3}|[一兩二三四五六七八九十]{1,3})\s*個?(?<u>工作天|工作日|上班日|天|日|週|周|星期|禮拜|月)(?:要|得|記得|提醒我|幫我|，|,|、|：|:|\s)*(?<t>\S.{0,39})$/;
async function formulaEvent(text) {
  const g = OFFSET.exec(text.trim())?.groups; if (!g || /^(?:內|左右|以[內上下]|才|再|的)/.test(g.t)) return null; const { findBase } = await import('../extras/formula.mjs'), base = findBase(g.q); if (!base?.id) return null;
  return { args: { title: g.t.replace(/[。.!！]$/, ''), baseType: base.type, base: base.name, n: chineseNumber(g.n) * (g.way === '前' ? -1 : 1), unit: UNITS[g.u] }, score: 0.9 };
}
const FINISH = /(?:哪一?天|幾號|什麼時候|何時|多久)(?:才|可以|能夠|能|會|可能)*(?:做|寫|弄|畫|趕|處理)?(?:得|的)?(?:完成?|好)|來得及|趕得[上完]/;
function finishOf(text) {
  if (!FINISH.test(text)) return null; const live = store.all('project').filter((p) => p.status !== 'done' && !p.archived), hit = live.filter((p) => titleOf(p).length > 1 && has(text, titleOf(p))).sort((a, b) => titleOf(b).length - titleOf(a).length)[0];
  if (hit) return { args: { project: titleOf(hit) }, score: 0.92 }; if (!/專案/.test(text) || !live.length) return null;
  return live.length === 1 ? { args: { project: titleOf(live[0]) }, score: 0.88 } : { args: {}, score: 0.88, ask: [{ field: 'project', text: '哪一個專案？', options: live.slice(0, 8).map((p) => ({ label: titleOf(p), value: titleOf(p) })) }] };
}

export const match = {
  create_formula_event: formulaEvent, estimate_finish: finishOf,
  get_event: said(/^(?:看看?|看一下|打開)?(?<q>.{1,20}?)(?:的(?:內容|詳細|細節)|(?:是|要)?(?:在哪裡?|幾點|什麼時候|帶什麼|準備什麼|跟誰))[?？嗎]*$/, () => ({}), { near: true }),
  update_event: (text, c) => said(/^(?<q>.{1,20}?)的(?<f>地點|名稱|標題|備註|連結)(?:改成|改為|換成|設成|寫)(?<v>.+)$/, (g) => ({ changes: { [FIELD[g.f]]: bare(g.v) } }))(text, c) || named(text, c) || followSkip(text, c) || followUpdate(text, c),
  set_reminders: (text, c) => said(/^(?<q>.{1,20}?)的?(?:不用|不要|取消|關掉)提醒了?$/, () => ({ reminders: [] }))(text, c) || said(/^(?<q>.{1,20}?)的?提醒(?:時間)?(?:改成|改為|設成|設為|換成|改)(?<v>.+)$/, (g) => bells(g.v, c))(text, c) || said(/^(?<q>.{2,20}?)(?:的時候)?[，,\s]*(?:要|請|幫我)*(?<v>(?:提前|提早|事先|開始前|前)\s*[\d一兩二三四五六七八九十半].*提醒.*)$/, (g) => bells(g.v, c))(text, c),
  link_event_object: said(/^(?<q>.{1,20}?)(?:連到|連結到|關聯到|關聯)(?:筆記|待辦|專案)?(?<v>.+)$/, (g) => ({ objectQuery: bare(g.v) }), { loose: 0.8 }),
  create_event: create,
  create_batch_events: (text, c) => { if (!/\n/.test(text)) return null; const f = readText(text, {}).forms.filter((x) => !problems(x).length); return f.length > 2 ? { args: { text }, score: 0.7 } : null; },
  // 沒說要找什麼字的（12/28 有什麼、明早有什麼、等等要幹嘛）：提到行程的字，或讀得出是哪一天就接；什麼都沒說的「有哪些」不接。
  // 有說要找什麼字的（今天有什麼新聞）還要有行程的字，不然只是剛好有「什麼」的別種問題
  search_events: (text, c) => { if (/(?:花了?多少|多少錢|支出|收入|消費|花費|帳單|記帳)/.test(text)) return null; const q = parseQuery(text, ctxOf(c)); if (!q || !['list', 'count', 'next'].includes(q.type)) return null; if (!CAL.test(text) && (q.filters?.text || q.filters?.query || (q.type !== 'next' && !dated(text, c)))) return null; const r = q.range || {}; return { args: { ...(q.filters?.text || q.filters?.query ? { query: q.filters.text || q.filters.query } : null), ...(q.filters?.category ? { category: q.filters.category } : null), from: r.from || today(), to: r.to || (q.type === 'next' ? addDays(today(), 30) : r.from || addDays(today(), 7)), ...(q.type === 'next' ? { limit: 1, upcoming: true } : null) }, score: /待辦|筆記|任務/.test(text) ? 0.4 : 0.82 }; },
  find_free_slots: (text, c) => { const q = parseQuery(text, ctxOf(c)); if (q?.type !== 'free' && (!/(?:有空|空檔|空閒|沒事)/.test(text) || toldTo(text))) return null; const r = q?.range || {}; return { args: { from: r.from || today(), to: r.to || r.from || addDays(today(), 6), ...(q?.durationMin ? { durationMinutes: q.durationMin } : null), ...(q?.filters?.timeFrom ? { after: q.filters.timeFrom } : null), ...(q?.filters?.timeTo ? { before: q.filters.timeTo } : null), ...(/週末不|不要週末|平日/.test(text) ? { avoidWeekend: true } : null) }, score: q?.type === 'free' ? 0.9 : 0.66 }; },
  detect_conflicts: (text) => ((/(?:撞|衝突|重疊|強碰)/.test(text) || (/(?:來不及|趕不上|太趕)/.test(text) && /(?:行程|日程|安排|日曆)/.test(text) && !/怎麼辦/.test(text))) && /(?:有沒有|會不會|檢查|看看|哪些|嗎)/.test(text) && !/安排|加/.test(text) ? { args: { from: today(), to: addDays(today(), 13) }, score: 0.85 } : null),
  suggest_schedule: arrangeWork, plan_backward: planBack, shift_events: shiftMany, travel_mode: travelTo,
  copy_events: (text, c) => copyMany(text, c, (q, date, build, score) => target(q, date, build, score)),
  reschedule_event: (text, c) => edit(moveTo)(text, c) || later(text),
  // 「刪掉、移除」是真的不要了；「取消」留著紀錄，只標成取消
  delete_event: (text, c) => (GONE.test(text) ? edit((e) => (e.op === 'cancel' ? (o) => (isSeries(o.event) && e.scope && e.scope !== 'one' ? { scope: e.scope } : {}) : null))(text, c) : null) || followDrop(text, c, true),
  cancel_event: (text, c) => (GONE.test(text) ? null : edit((e) => (e.op === 'cancel' ? () => ({}) : null))(text, c)) || followDrop(text, c, false),
  complete_event: mark(/^(?<q>.{1,30}?)(?:已經)?(?:做完|完成|結束|上完|開完)了?[。.!！]?$/), start_event: mark(/^(?:開始|現在開始)(?<q>.{1,30})$/),
  snooze_event: (text) => { const m = /(?<q>.{0,20}?)(?:延後|晚)\s*(?<n>\d{1,3})\s*分/.exec(text), q = m?.groups.q.replace(/^(?:把|將)/, '').trim(); return q ? target(q, null, () => ({ minutes: +m.groups.n }), 0.93) : null; },
  sync_calendar: (text) => (/同步/.test(text) && /(?:日曆|行事曆|日程|google|行程)/i.test(text) ? { args: {}, score: 0.9 } : null),
  undo_event_change: (text) => (/^(?:復原|撤銷|還原|undo).{0,8}(?:日程|行程|會議)/i.test(text) ? { args: {}, score: 0.85 } : null),
  rearrange_schedule: callAway, schedule_capacity: loadOf,
  review_schedule: (text) => (/(?:回顧|時間花在哪|完成了多少)/.test(text) && !/日記|專案/.test(text) ? { args: { from: addDays(today(), -6), to: today() }, score: 0.72 } : null),
  // 給自己的寫完整內容，給別人的會遮掉；沒說給誰就先問
  export_calendar: (text, c) => {
    if (!exporting(text)) return null;
    const w = parseWhen(text, ctxOf(c)), days = w?.range || (w?.date && { from: w.date, to: w.endDate || w.date }), args = days ? { from: days.from, to: days.to } : {};
    if (/(?:自己|我)(?:要)?[用看]|完整|備份|(?:加|放|匯出|存)[進到]?我的?(?:手機|平板|電腦)/.test(text)) return { args: { ...args, full: true }, score: 0.88 };
    if (/(?:給|傳|寄|分享)(?!我)(?!自己).{1,12}$|別人|對方/.test(text)) return { args: { ...args, full: false }, score: 0.88 };
    return { args, score: 0.88, ask: [{ field: 'full', type: 'pick', text: '這一份給誰用？給別人看的，設成「只有我」的只會寫時間和「忙碌」。', options: [{ label: '我自己用', value: true }, { label: '給別人看', value: false }] }] };
  }
};
