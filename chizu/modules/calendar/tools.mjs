// 日程的工具。這裡只有定義（開機就載入），引擎在 run、match 裡才載入。
import { store } from '../../core/store.mjs';
import { titleOf, canShareWithAI } from '../../core/registry.mjs';
import { requireRead, requireTarget, visible } from '../../core/plan-access.mjs';
import { today, addDays, diffDays, nowISO, fmtShort, fmtDuration, fmtRelDay, fmtRange, dateOf, startOfWeek } from '../../core/time.mjs';
import { occurrences, busyBetween, editEvent, dropEvent, scheduleOpts, calTz, nextOf } from '../../core/agenda.mjs';
import { CATEGORIES, catName } from '../../core/kinds.mjs';
import { isoToZoned } from '../../cal/tz.mjs';
import { RULE } from '../tasks/tools.mjs';
import { loadDraft as D } from './draft-loader.mjs';

const C = () => import('../../cal/index.mjs');
const S = (title, more) => ({ type: 'string', title, ...more }), N = (title, more) => ({ type: 'integer', title, ...more }), L = (title, items = { type: 'string' }) => ({ type: 'array', items, title });
const FIELDS = {
  date: S('日期', { description: 'YYYY-MM-DD' }), start: S('開始', { description: 'HH:mm' }), end: S('結束', { description: 'HH:mm' }), endDate: S('結束日期（跨天才填）'), durationMin: N('多久（分鐘）', { minimum: 1 }), allDay: { type: 'boolean', title: '整天' },
  location: S('地點'), url: S('網址'), people: L('一起的人'), category: S('分類', { enum: CATEGORIES.map((c) => c.id) }), priority: S('重要度', { enum: ['low', 'normal', 'high', 'critical'] }), flexibility: S('能不能移動', { enum: ['fixed', 'flexible', 'tentative'], description: 'fixed 固定、flexible 可以移動、tentative 暫定' }), recurrence: RULE, reminders: L('提前幾分鐘提醒', { type: 'integer' }), note: S('備註'), checklist: L('要準備的東西'), tags: L('標籤')
};
async function calendarQuery(text,ctx,free) {
  const {timedRequest} = await import('../../ai/timed-question.mjs');
  const result = timedRequest(text,(await D()).context(ctx));
  if (!result?.args || result.name !== (free ? 'find_free_time' : 'list_events')) return null;
  return { args:result.args,score:free ? 0.94 : 0.93 };
}

const localStart = o => isoToZoned(o.startAt,calTz()).date;
const dayText = date => isoToZoned(Date.now(),calTz()).date === today() ? fmtRelDay(date) : date;
function clockText(o) {
  const tz = calTz(), a = isoToZoned(o.startAt,tz), b = isoToZoned(o.endAt,tz);
  if (!b) return a.time;
  const fold = b.date === a.date && b.offset !== a.offset && b.time <= a.time;
  const elapsed = fold ? '（實際 '+fmtDuration((Date.parse(o.endAt)-Date.parse(o.startAt))/60000)+'）' : '';
  return a.time+' – '+(a.date === b.date ? '' : fmtShort(b.date)+' ')+b.time+elapsed;
}
export const briefOf = (o) => ({ id: o.key, 標題: titleOf(o.event), 時間: o.allDay ? `${o.startAt}${o.endAt !== o.startAt ? ' 到 ' + o.endAt : ''}（整天）` : `${localStart(o)} ${clockText(o)}`, 地點: o.event.location || undefined, 分類: catName(o.event.category), 重複: o.event.recurrence ? true : undefined, 狀態: { started: '進行中', done: '完成', cancelled: '取消' }[o.event.status], 一起: o.event.participants?.length ? o.event.participants.map((p) => p.name || p) : undefined });
const say = (o) => `${o.allDay ? '整天' : clockText(o)} ${titleOf(o.event)}${o.event.location ? `（${o.event.location}）` : ''}`;
export function listText(list) {
  const by = new Map();
  for (const o of list) {
    const date = localStart(o);
    if (!by.has(date)) by.set(date,[]);
    by.get(date).push(o);
  }
  return [...by].map(([d,l]) => `**${dayText(d)}**\n${l.map(o => '- ' + say(o)).join('\n')}`).join('\n\n');
}
const pick = { id: S('日程編號（重複的日程用 編號@日期 指定某一次）'), query: S('名稱（沒有編號時用名稱找）'), on: S('是哪一天的（YYYY-MM-DD，用名稱找時可以更準）') };
const scope = S('影響範圍', { enum: ['one', 'following', 'all'], default: 'one', description: '重複的日程才需要：one 只有這次、following 這次和之後、all 全部' }), SCOPE = { one: '只有這次', following: '這次和之後', all: '整個系列' };
const NAMES = { title: '標題', startAt: '開始', endAt: '結束', location: '地點', category: '分類', priority: '重要度', flexibility: '能不能移動', recurrence: '重複', description: '備註', participants: '一起的人', reminders: '提醒', checklist: '要準備的', status: '狀態', url: '網址', tags: '標籤' };
const val = (k, v) => (v == null || v === '' ? '沒有' : k === 'category' ? catName(v) : /At$/.test(k) ? `${fmtRelDay(dateOf(v))}${v.length > 10 ? ' ' + fmtRange(v) : ''}` : Array.isArray(v) ? v.map((x) => x.title || x.name || x.offsetMinutes || x).join('、') || '沒有' : typeof v === 'object' ? '有設定' : String(v));
// 會撞到哪些：[{ with, text }]
export async function clashes(e, key) { const { conflictsWith } = await C(), from = addDays(dateOf(e.startAt), -1), to = addDays(dateOf(e.endAt), 1); return e.allDay || e.busy === 'free' ? [] : conflictsWith(key ? { key, event: e, startAt: e.startAt, endAt: e.endAt, allDay: e.allDay } : e, busyBetween(from, to, { visible:true }), { tz: calTz(), from, to }).filter((c) => c.kind === 'overlap'); }
// 同一天先找，沒有再往後看幾天
export async function openings(min, { from = today(), to = addDays(from, 6), limit = 6, stopAt, accepts, ...o } = {}) { const { freeSlots } = await C(), list = busyBetween(addDays(from, -1), addDays(to, 1), {accepts}); return freeSlots(list, scheduleOpts({ from, to:stopAt || to, now: nowISO(), durationMin: min, limit, ...o })); }
const slotText = s => dayText(localStart(s)) + ' ' + clockText(s);

// 安排新時段仍須避開所有衝突，但模型只能取得開放項目的名稱。
function conflictTitle({with:other},ctx) {
  const item = other.event;
  if (ctx?.source === 'ai' && !(ctx.local ? visible(item,true) : canShareWithAI(item,ctx.grants))) return '其他安排';
  return titleOf(item);
}

export const calendarTools = [
  { name: 'create_event', title: '新增日程', icon: 'calendar-plus', core: true, perm: 'create', keywords: '行程 約 開會 上課 會議 活動 預約 排', desc: '在行事曆加一個有時間的安排（會議、上課、約會、整天的活動）。只是要做的事、沒有固定時段的用 create_task。使用者沒說幾點時先問。時間撞到別的安排會在結果裡說明。',
    params: { type: 'object', required: ['title'], properties: { title: S('標題'), ...FIELDS, calendarId: S('放在哪個行事曆'), conflict: S('撞到別的安排時', { enum: ['ask', 'keep', 'find_free', 'skip'], description: 'ask 先問、keep 照樣加、find_free 換到最近的空檔、skip 不加' }) } },
    brief: (a) => [a.date && (/^\d{4}-/.test(a.date) ? fmtRelDay(a.date) : a.date), a.allDay ? '整天' : a.start && a.start + (a.end ? ' – ' + (a.endDate && a.endDate !== a.date && /^\d{4}-\d\d-\d\d$/.test(a.endDate) ? fmtRelDay(a.endDate) + ' ' : '') + a.end : ''), a.recurrence && '重複', a.location].filter(Boolean).join('・') || '日程',
    async match(text, ctx) { const r = (await D()).readLine(text, ctx), x = r.items[0]; if (!x || x.kind !== 'event') return null; return { args: x.args, score: x.score, ask: x.ask, also: r.items.slice(1).map((i) => ({ tool: i.kind === 'event' ? 'create_event' : 'create_task', args: i.args, score: i.score, ask: i.ask, follow: i.follow })) }; },
    async run(a, ctx = {}) {
      const d = await D(); let e = d.eventData(a);
      requireTarget({ ...e, kind:'event' },ctx); if (!e.title) throw new Error('要給這個日程一個名稱');
      const hit = await clashes(e), who = hit[0] && conflictTitle(hit[0],ctx), len = a.durationMin || (Date.parse(e.endAt) - Date.parse(e.startAt)) / 60000; let how = a.conflict || 'keep', note = '';
      if (hit.length && how === 'ask' && ctx.ask) { const v = await ctx.ask(`${d.fullSpan(e)} 已經有「${who}」，要怎麼排？`, ['照樣加進去', '幫我換到空的時間', '先不加']); how = /換/.test(v?.label || v || '') ? 'find_free' : /不/.test(v?.label || v || '不') ? 'skip' : 'keep'; }
      if (hit.length && how === 'skip') return { undoId: null, message: `那個時間已經有「${who}」，先沒有加「${e.title}」` };
      if (hit.length && how === 'find_free') { const far = (x) => Math.abs(Date.parse(x.startAt) - Date.parse(e.startAt)), s = (await openings(len, { from: dateOf(e.startAt), limit: 16 })).sort((x, y) => far(x) - far(y))[0]; if (!s) throw new Error('接下來一週都找不到夠長的空檔'); e = { ...e, startAt: s.startAt, endAt: s.endAt }; note = `，原本的時間有「${who}」，換到空的時段`; } else if (hit.length) note = `，和「${who}」時間重疊`;
      requireTarget({ ...e, kind:'event' },ctx);
      const o = store.create('event', e, { label: `新增「${e.title}」` }); return { undoId: store.lastTx, message: `已排好「${o.title}」：${d.fullSpan(o)}${note}`, ids: [o.id], open: `#/calendar/${dateOf(o.startAt)}/${o.id}`, data: { id: o.id, startAt: o.startAt, endAt: o.endAt, 重疊: hit.map(c => conflictTitle(c,ctx)) } };
    } },
  { name: 'list_events', title: '看日程', core: true, perm: 'read', keywords: '行程 有什麼事 行事曆 安排 接下來', desc: '列出一段日期裡的日程（重複的已經展開）。', params: { type: 'object', properties: { from: S('從哪天', { description: 'YYYY-MM-DD，沒填是今天' }), to: S('到哪天'), query: S('只找名稱或地點有這些字的'), category: S('分類'), participant:S('參加的人'), after:S('幾點以後'), before:S('幾點以前'), status:S('進度',{enum:['todo','done']}), current:{type:'boolean',title:'只看當前進行中'}, remaining:{type:'boolean',title:'只看還沒結束的'}, count:{type:'boolean',title:'只看筆數'}, limit: N('最多幾筆', { default: 40 }) } },
    match: (text,ctx) => calendarQuery(text,ctx,false),
    async run(args,ctx) {
      const [draft,read] = await Promise.all([D(),import('./read.mjs')]);
      requireRead('event',ctx);
      const accepts = ctx?.source === 'ai' ? item => visible(item,true) : null;
      return read.eventReport(args,draft,{listText,briefOf,slotText,accepts});
    } },
  { name: 'update_event', title: '修改日程', core: true, perm: 'update', keywords: '改時間 改到 延後 提前 換地點 改期', desc: '改一個日程。只填要改的欄位；沒說長度就維持原本多久。', params: { type: 'object', properties: { ...pick, scope, title: S('新的標題'), ...FIELDS, status: S('狀態', { enum: ['scheduled', 'started', 'done', 'cancelled'] }), shiftMin: N('往後移幾分鐘（負數往前）'), shiftDays: N('往後移幾天（負數往前）') } },
    async preview(a,ctx) { const d = await D(), { o } = d.target(a, ['event'],ctx), p = d.changesOf(o, a), was = { ...o.event, startAt: o.startAt, endAt: o.endAt }, hit = p.startAt ? await clashes({ ...was, ...p }, o.key) : []; return { text: [o.event.recurrence && `範圍：${SCOPE[a.scope || 'one']}`, hit.length && `新的時間會和「${conflictTitle(hit[0],ctx)}」重疊`].filter(Boolean).join('\n\n'), changes: Object.entries(p).filter(([k]) => NAMES[k]).map(([k, v]) => ({ title: titleOf(o.event), field: NAMES[k], from: val(k, was[k]), to: val(k, v) })) }; },
    async match(text, ctx) {
      const { parseEdit } = await import('../../nl/index.mjs'), d = await D(), e = parseEdit(text, d.context(ctx)); if (!e || e.op === 'cancel') return null; const t = d.findTarget(e.target); if (!t || t.kind !== 'event') return null; const c = e.changes, a = { id: t.o.key || t.o.id, ...(e.scope !== 'one' && { scope: e.scope }) }, n = Object.keys(a).length;
      for (const k of ['date', 'start', 'end', 'endDate', 'durationMin', 'title', 'location', 'url', 'category', 'priority', 'flexibility', 'note', 'recurrence', 'allDay']) if (c[k] != null && c[k] !== '') a[k] = c[k]; if (c.shift?.minutes) a.shiftMin = c.shift.minutes + (c.shift.days || 0) * 1440; else if (c.shift?.days) a.shiftDays = c.shift.days; if (c.extendMin) a.durationMin = Math.max(5, (Date.parse(t.o.endAt) - Date.parse(t.o.startAt)) / 60000 + c.extendMin);
      if (c.reminders) a.reminders = c.reminders.map((r) => r.offsetMinutes); const ev = t.o.event || t.o; if (c.addReminders) a.reminders = [...(ev.reminders || []).map((r) => r.offsetMinutes), ...c.addReminders.map((r) => r.offsetMinutes)]; if (c.addParticipants) a.people = [...(ev.participants || []).map((p) => p.name), ...c.addParticipants.map((p) => p.name)]; if (c.addChecklist) a.checklist = [...(ev.checklist || []).map((x) => x.title), ...c.addChecklist.map((x) => x.title || x)];
      return Object.keys(a).length > n ? { args: a, score: Math.min(0.96, e.confidence * (0.6 + 0.4 * t.score) + 0.06) } : null;
    },
    async run(a,ctx) { const d = await D(), { o } = d.target(a, ['event'],ctx), p = d.changesOf(o, a); if (!Object.keys(p).length) throw new Error('沒有說要改什麼'); const was = { ...o.event, startAt: o.startAt, endAt: o.endAt }, hit = p.startAt ? await clashes({ ...was, ...p }, o.key) : []; requireTarget(store.peek(o.event.id),ctx); editEvent(o, p, { scope: a.scope || 'one', label: `修改「${titleOf(o.event)}」` }); const n = { ...was, ...p }; return { message: `已更新「${n.title}」${p.startAt ? `：${d.fullSpan(n)}` : ''}${o.event.recurrence ? `（${SCOPE[a.scope || 'one']}）` : ''}${hit.length ? `，和「${conflictTitle(hit[0],ctx)}」時間重疊` : ''}`, ids: [o.event.id], open: `#/calendar/${dateOf(n.startAt)}/${o.event.id}` }; } },
  { name: 'delete_event', title: '刪除日程', core: true, perm: 'delete', keywords: '取消 不去了 刪掉', desc: '刪掉一個日程，移到垃圾桶。重複的日程預設只取消這一次。', params: { type: 'object', properties: { ...pick, scope } },
    preview: async (a,ctx) => { const d = await D(), { o } = d.target(a, ['event'],ctx), e = o.event || o; return { text: e.recurrence ? `會取消${SCOPE[a.scope || 'one']}：` : '會移到垃圾桶：', items: [{ title: titleOf(e), sub: d.fullSpan(o), icon: 'calendar-x' }] }; },
    async match(text, ctx) { const { parseEdit } = await import('../../nl/index.mjs'), d = await D(), e = parseEdit(text, d.context(ctx)); if (e?.op !== 'cancel') return null; const t = d.findTarget(e.target); return t?.kind === 'event' ? { args: { id: t.o.key || t.o.id, ...(e.scope !== 'one' && { scope: e.scope }) }, score: Math.min(0.95, 0.4 + 0.55 * t.score) } : null; },
    async run(a,ctx) { const d = await D(), { o } = d.target(a, ['event'],ctx), e = o.event || o; dropEvent(o, { scope: a.scope || 'one', label: `刪除「${titleOf(e)}」` }); return { message: e.recurrence && a.scope !== 'all' ? `已取消「${titleOf(e)}」${a.scope === 'following' ? '這次和之後的' : `${fmtRelDay(dateOf(o.startAt))}這一次`}` : `「${titleOf(e)}」已移到垃圾桶` }; } },
  { name: 'find_free_time', title: '找空檔', core: true, perm: 'read', keywords: '有空 什麼時候可以 約時間 空閒 哪裡有空', desc: '找出夠長的空檔。會避開已有的日程和使用者留給自己的時間。', params: { type: 'object', properties: { from: S('從哪天'), to: S('到哪天'), durationMin: N('需要多久（分鐘）', { default: 60, minimum: 5 }), current:{type:'boolean',title:'現在就開始'}, after: S('幾點以後'), before: S('幾點以前') } },
    match: (text,ctx) => calendarQuery(text,ctx,true),
    async run(args,ctx) {
      const [draft,read] = await Promise.all([D(),import('./read.mjs')]);
      requireRead('event',ctx);
      const accepts = ctx?.source === 'ai' ? item => visible(item,true) : null;
      const result = await read.freeReport(args,draft,{openings,slotText,accepts});
      if (accepts) result.message += '\n\n只計入已開放給芝芝的安排。';
      return result;
    } },
  { name: 'plan_backward', title: '從期限倒推計畫', perm: 'create', keywords: '倒推 期限前 分階段 排進度', desc: '從截止日往回排：把一件大事分成幾個階段，每個階段排進行事曆的空檔。', params: { type: 'object', required: ['title', 'deadline'], properties: { title: S('要完成的事'), deadline: S('截止日', { description: 'YYYY-MM-DD' }), stages: L('階段', { type: 'object', properties: { title: S('階段名稱'), hours: { type: 'number', title: '需要幾小時' }, days: { type: 'integer', title: '或佔幾天' } }, required: ['title'] }) } }, bulk: (a) => a.stages?.length || 1,
    async preview(a) { const r = await backplan(a); return { text: r.some((x) => x.warning) ? r.find((x) => x.warning).warning : '會排成這樣：', items: r.filter((x) => x.startAt).map((x) => ({ title: x.parts > 1 ? `${x.title}（${x.part}/${x.parts}）` : x.title, sub: spanOf(x), icon: 'calendar-blank' })) }; },
    async run(a) { const all = await backplan(a), r = all.filter((x) => x.startAt), warn = all.find((x) => x.warning)?.warning; if (!r.length) throw new Error(warn || '截止日前排不下，試試減少時數或延後截止日'); const ids = store.tx(`倒推「${a.title}」`, () => r.map((x) => store.create('event', { title: x.parts > 1 ? `${x.title}（${x.part}/${x.parts}）` : x.title, startAt: x.startAt, endAt: x.endAt, allDay: !!x.allDay, category: 'work', flexibility: 'flexible', description: `「${a.title}」的一個階段，截止日 ${a.deadline}` }).id)); return { message: `已把「${a.title}」排成 ${ids.length} 段，第一段是${spanOf(r[0])}${warn ? `。${warn}` : ''}`, ids, open: '#/calendar/' + dateOf(r[0].startAt) }; } },
  { name: 'rearrange_day', title: '重排今天剩下的', perm: 'update', keywords: '來不及 塞車 遲到 重新安排 延誤 順延', desc: '來不及、臨時有事時，把那段時間裡可以移動的日程挪到之後的空檔；固定的不動。', params: { type: 'object', properties: { from: S('從幾點開始空不出來', { description: 'HH:mm，沒填是現在' }), until: S('到幾點', { description: 'HH:mm，沒填是今天剩下的時間都不行' }), missed: { type: 'boolean', title: '今天稍早沒做的也一起補排' }, reason: S('原因') } },
    async preview(a,ctx) { const r = await rearranged(a,ctx); return { text: r.moves.length ? '可以移動的會改成：' : '沒有需要移動的', changes: r.moves.map((m) => ({ title: titleOf(m.o.event), field: '時間', from: fmtRange(m.o.startAt, m.o.endAt), to: slotText(m) })) }; },
    match: (text) => (/^(今天)?(來不及了?|塞車了?|會?遲到了?|(幫我)?重(新)?排(一下)?今天(剩下)?(的(行程|日程))?)[。.]?$/.test(text.trim()) ? { args: {}, score: 0.92 } : null),
    async run(a,ctx) { const r = await rearranged(a,ctx); if (!r.moves.length) return { message: r.failed?.length ? `「${r.failed[0].title}」找不到可以挪的時間，要自己決定` : '後面的都排得開，不用動' }; const { movePatch } = await C(); for (const m of r.moves) requireTarget(store.peek(m.o.event.id),ctx); store.tx('重排今天剩下的', () => r.moves.forEach((m) => editEvent(m.o, movePatch(m.o.event, m) || { startAt: m.startAt, endAt: m.endAt }, { scope: 'one' }))); return { message: `挪了 ${r.moves.length} 個：\n${r.moves.map((m) => `- ${titleOf(m.o.event)} → ${slotText(m)}`).join('\n')}${r.failed?.length ? `\n「${r.failed[0].title}」找不到位置，沒有動` : ''}`, ids: r.moves.map((m) => m.o.event.id) }; } },
  { name: 'look_date', title: '查日期', perm: 'read', keywords: '農曆 國曆 星期幾 幾天 節氣 中秋 春節 還有多久', desc: '查某一天是星期幾、農曆幾號、什麼節日；或查某個節日是哪一天、離今天幾天。', params: { type: 'object', properties: { date: S('日期'), festival: S('節日名稱') } },
    async match(text, ctx) { const s = text.trim().replace(/[？?。]$/, ''), m = /^(?:今年|明年)?(.{2,5}?)(?:是|在)?(?:哪一?天|幾號|幾月幾號|什麼時候|還有(?:幾天|多久))$/.exec(s), { festivalName } = await C(); if (m && festivalName(m[1])) return { args: { festival: festivalName(m[1]) }, score: 0.95 }; const w = /農曆|星期幾|禮拜幾|節氣|週幾/.test(s) && (await import('../../nl/index.mjs')).parseWhen(s, (await D()).context(ctx)); return w || /^今天(是)?(農曆|星期幾|禮拜幾|幾月幾號|幾號)/.test(s) ? { args: { date: w?.date || today() }, score: 0.94 } : null; },
    async run({ date, festival }) { const c = await C(); if (festival) { const f = c.nextFestival(festival, today()), d = f?.date || f; if (!d) throw new Error(`沒有「${festival}」這個節日的資料`); const n = diffDays(today(), d); return { message: `${festival}是 ${c.longDay(d, { year: true })}，${n ? `還有 ${n} 天` : '就是今天'}`, data: { date: d, days: n } }; } const d = (await D()).readDate(date) || today(), l = c.lunarText(d, { year: true }), extra = [...c.festivals(d), c.solarTerm(d)].filter(Boolean); return { message: `${c.longDay(d, { year: true })}，農曆${l}${extra.length ? `，${extra.join('、')}` : ''}`, data: { date: d, lunar: c.toLunar(d), extra } }; } }
];
const spanOf = (x) => (x.allDay ? (x.startAt === x.endAt ? fmtRelDay(x.startAt) : `${fmtRelDay(x.startAt)}到${fmtRelDay(x.endAt)}`) : slotText(x));
export async function backplan({ title, deadline, stages }) { const { backward } = await C(), end = (await D()).readDate(deadline); if (!end || end < today()) throw new Error('截止日要是今天以後'); return backward({ title, deadline: end, stages }, busyBetween(today(), end), scheduleOpts({ now: nowISO() })); }
export async function rearranged({ from, until, missed, reason } = {},ctx) {
  requireRead('event',ctx);
  const protect = o => ctx?.source !== 'ai' || visible(o.event,true) ? o
    : { ...o,event:{ ...o.event,locked:true,title:'其他安排' } };
  const { rearrange, zonedToISO } = await C(), { readTime } = await D(), at = (v) => { const t = v && readTime(v); return t ? zonedToISO(today(), t, calTz()) : null; }, now = at(from) || nowISO(), end = at(until), near = occurrences(today(), addDays(today(), 4)).map(protect), list = near.filter((o) => o.date === today()), r = rearrange(near, { from: now, ...(end && end > now && { until: end }), missed: !!missed, reason: reason || '', opts: scheduleOpts({ from: today(), to: addDays(today(), 3), now }) }); return { ...r, moves: (r.moves || []).map((m) => { const o = list.find((x) => x.key === (m.key || m.id) || x.event.id === m.id); return { ...m, o, startAt: m.startAt || m.to?.startAt || m.to, endAt: m.endAt || m.to?.endAt }; }).filter((m) => m.o) }; }
export { startOfWeek, nextOf };
