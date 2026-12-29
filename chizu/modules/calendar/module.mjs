import { defineModule, titleOf } from '../../core/registry.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { addReminders } from '../../core/remind.mjs';
import { go } from '../../core/router.mjs';
import { addMinutes, fmtRange, dateOf, nowISO, toDate, ymd } from '../../core/time.mjs';
import { calTz, setTaskDone, setEventStatus, editEvent, occurrenceByKey, hiddenCalendars } from '../../core/agenda.mjs';
import { calendarTools } from './tools.mjs';
import { loadDraft } from './draft-loader.mjs';

const view = () => import('./view.mjs'), editor = () => import('./editor.mjs');
// 日程和待辦的提醒都從這裡出去。追問、安靜時段的順延由引擎算好，這裡只決定卡片上寫什麼、能按什麼
async function reminders({ from, to }) {
  const { remindersFor } = await import('../../cal/remind.mjs'), off = hiddenCalendars(), iso = (t) => new Date(t).toISOString(), q = settings.peek('remind.quiet', { on: true, from: '23:00', to: '07:30' });
  const items = [...store.all('event', { archived: false }).filter((e) => !off.includes(e.calendarId) && e.status !== 'cancelled' && (e.reminders?.length || e.followUp?.enabled)), ...store.all('task', { archived: false }).filter((t) => t.reminders?.length && t.status !== 'done' && t.status !== 'cancelled')];
  return remindersFor(items, { from: iso(from), to: iso(to), tz: calTz(), quiet: q }).map((r) => {
    const e = r.event, task = store.peek(e.id)?.kind === 'task', key = r.occurrence?.key || r.key.split('#')[0], occ = () => occurrenceByKey(key) || store.peek(e.id);
    const later = (min) => ({ id: 'later' + min, label: `${min} 分鐘後再說`, run: () => settings.set('cal.snooze', (l = []) => [...l.filter((x) => Date.parse(x.at) > Date.now() - 864e5 && x.key !== r.key), { key: r.key, at: addMinutes(nowISO(), min), title: titleOf(e), id: e.id, occ: key, body: r.text }]) });
    return { key: r.key, at: Date.parse(r.at), title: titleOf(e), body: [r.text, !task && !e.allDay && fmtRange(r.startAt, r.endAt), e.location, task && e.firstStep && `先做：${e.firstStep}`].filter(Boolean).join('・'), icon: task ? 'check-circle' : 'calendar-blank', tone: task ? 'cheese' : 'sea', open: task ? '#/tasks/' + e.id : `#/calendar/${dateOf(r.startAt)}/${e.id}`, urgent: r.urgent,
      actions: task ? [{ id: 'done', label: '完成了', run: () => setTaskDone(e.id, true) }, later(15)] : r.kind === 'before' ? [{ id: 'ok', label: '知道了', run() {} }, later(10)] : [{ id: 'start', label: '開始了', run: () => setEventStatus(occ(), 'started') }, { id: 'later', label: '延後 15 分鐘', run: () => { const o = occ(); editEvent(o, { startAt: addMinutes(o.startAt, 15), endAt: addMinutes(o.endAt, 15) }, { scope: 'one', label: '延後 15 分鐘' }); } }, { id: 'no', label: '這次不做', run: () => setEventStatus(occ(), 'cancelled') }] };
  });
}
// 按過「等一下再說」的，到時間再提醒一次
const snoozed = ({ from, to }) => settings.peek('cal.snooze', []).filter((s) => { const t = Date.parse(s.at); return t >= from && t <= to && store.has(s.id); }).map((s) => { const o = store.peek(s.id), task = o.kind === 'task'; return { key: s.key + '~' + s.at, at: Date.parse(s.at), title: s.title, body: s.body, icon: task ? 'check-circle' : 'calendar-blank', tone: task ? 'cheese' : 'sea', open: task ? '#/tasks/' + s.id : `#/calendar/${dateOf(occurrenceByKey(s.occ)?.startAt || o.startAt)}/${s.id}`, actions: [task ? { id: 'done', label: '完成了', run: () => setTaskDone(s.id, true) } : { id: 'ok', label: '知道了', run() {} }] }; });

export default defineModule({
  id: 'calendar', name: '日程', en: 'Calendar', icon: 'calendar-dots', tint: 'sea', group: 'core', order: 3, base: import.meta.url, desc: '行事曆、提醒、找空檔、農曆節氣', keywords: '行事曆 日曆 起司日曆 schedule',
  tools: calendarTools,
  acts: () => { const open = (fn) => async () => (await import('./sheets.mjs'))[fn](); return [{ label: '找空檔', icon: 'calendar-search', run: open('openFree') }, { label: '待辦排進空檔', icon: 'calendar-clock', run: open('openArrange') }, { label: '重排今天', icon: 'refresh-cw', run: open('openRearrange') }, { label: '從截止日往回排', icon: 'flag', run: open('openBackplan') }, { label: '明天有什麼事', icon: 'sun', tool: 'list_events', args: { from: '明天' } }]; },
  commands: [
    { id: 'calendar.new', title: '新增日程', icon: 'calendar-plus', keys: 'alt+e', keywords: '行程 約 開會 上課', run: async () => (await editor()).openEditor(null) },
    { id: 'calendar.free', title: '找空檔', icon: 'magnifying-glass', keywords: '有空 約時間 空閒 時段', run: async () => (await import('./sheets.mjs')).openFree() },
    { id: 'calendar.late', title: '今天來不及了，重排剩下的', icon: 'refresh-cw', keywords: '遲到 塞車 延誤 順延 重新安排', run: async () => (await import('./sheets.mjs')).openRearrange() },
    { id: 'calendar.today', title: '看今天的日程', icon: 'calendar-days', keywords: '行程 今日', run: () => go('#/calendar/' + ymd(new Date())) }
  ],
  // 在搜尋列打「12/25」「下週五」就能跳到那一天
  finders: [{ id: 'date', title: '日期', order: 2, async run(q) {
    const t = q.trim(); if (t.length < 2 || t.length > 12) return []; const [{ parseWhen }, { context }, c] = await Promise.all([import('../../nl/index.mjs'), loadDraft(), import('../../cal/index.mjs')]), w = parseWhen(t, context()); if (!w?.date || (w.text && w.text.length < t.replace(/\s/g, '').length - 2)) return [];
    const l = c.lunarText(w.date), f = c.festivals(w.date); return [{ id: 'date-' + w.date, icon: 'calendar-blank', title: c.longDay(w.date, { year: toDate(w.date).getFullYear() !== new Date().getFullYear() }), sub: ['農曆' + l, ...f].join('・'), run: () => go('#/calendar/' + w.date) }];
  } }],
  quick: [{ id: 'event', title: '日程', act: '加日程', icon: 'calendar-plus', tint: 'sea', order: 2, tool: 'create_event', hint: '例如：週六晚上六點和小安吃飯', args: async (t, ctx) => (await loadDraft()).readAs('event', t, ctx) }],
  settings: [{ id: 'calendar', cat: 'ui', page: true, title: '日程', note: '一週起始、時區、可排的時間', icon: 'calendar-dots', order: 20, load: () => import('./settings.mjs') }],
  load: view,
  onBoot() { addReminders('agenda', reminders); addReminders('snooze', snoozed); }
});
