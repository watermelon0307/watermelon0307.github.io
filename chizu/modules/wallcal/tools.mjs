// 日曆牆的工具：換檢視、開關圖層、排班。和畫面上按的是同一組函式。
import { go, link } from '../../core/router.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { store } from '../../core/store.mjs';
import { today, isDate, daysOf, diffDays } from '../../core/time.mjs';
import { VIEWS, viewOf } from '../calendar/views/index.mjs';
import { calendars } from '../calendar/layers.mjs';
import { shiftSetup, setShift, fillShifts } from '../calendar/views/shifts.mjs';

export function show({ date, view } = {}) { const d = isDate(date) ? date : today(), v = view && viewOf(view); go(link('calendar', [d], v ? { v: v.id } : undefined)); return { text: `打開${v ? `日曆的${v.name}檢視` : '日曆'}，看 ${d}` }; }
export function matchShow(text) { const t = String(text || ''), m = /^(?:打開|看|切到|換成|顯示)?(?:日曆的?|行事曆的?)?(三日|日|週|月|年|時間軸|清單|甘特圖?|熱力圖|課程表|課表|輪班表|班表|日曆牆)(?:檢視|視圖)$|^(?:打開|看|切到|換成)(甘特圖|課程表|輪班表|日曆牆|熱力圖)$/.exec(t.trim()), n = m && (m[1] || m[2]).replace('班表', '輪班表').replace('輪輪', '輪').replace(/^課表$/, '課程表').replace(/^甘特$/, '甘特圖'), v = n && VIEWS.find((x) => x.name === n); return v ? { view: v.id } : null; }

const KEYS = { lunar: ['cal.lunar', '農曆'], festivals: ['cal.festivals', '節日'], tasks: ['cal.showTasks', '待辦'], habits: ['cal.showHabits', '習慣'], birthdays: ['cal.showBirthdays', '生日與紀念日'], works: ['cal.showWorks', '作品交稿與影片發布'] };
export function layer({ layer: name, on }) {
  const want = String(name || '').trim(), k = KEYS[want] || Object.values(KEYS).find(([, l]) => want && l.includes(want)); if (k) { settings.set(k[0], !!on); return { text: `${on ? '顯示' : '隱藏'}${k[1]}了` }; }
  const c = calendars().find((x) => x.id === want || titleOf(x) === want) || calendars().find((x) => want && titleOf(x).includes(want)); if (!c) return { error: `找不到「${want}」這個圖層。有：${[...Object.values(KEYS).map(([, l]) => l), ...calendars().map(titleOf)].join('、')}` };
  if (store.peek(c.id)) store.update(c.id, { hidden: !on }, { label: `${on ? '顯示' : '隱藏'}「${titleOf(c)}」` }); else store.create('calendar', { id: c.id, title: c.title, hidden: !on }, { label: `${on ? '顯示' : '隱藏'}「${titleOf(c)}」` }); return { text: `${on ? '顯示' : '隱藏'}「${titleOf(c)}」了` };
}
export function shift({ from, to, shift: name, pattern, person }) {
  const { types, people } = shiftSetup(), end = isDate(to) ? to : from; if (!isDate(from) || end < from) return { error: '日期要寫成 YYYY-MM-DD，結束不能比開始早。' }; if (diffDays(from, end) > 400) return { error: '一次最多排 400 天。' };
  const who = person ? people.find((p) => p.name === person) : people[0], typeOf = (n) => types.find((t) => t.name === n || t.full === n || t.full.startsWith(n)); if (!who) return { error: `班表上沒有「${person}」。有：${people.map((p) => p.name).join('、')}` };
  const seq = (pattern?.length ? pattern : [name]).map((n) => (/^(清除|清掉|無)$/.test(n) ? null : typeOf(String(n || '').trim())?.id)); if (seq.includes(undefined)) return { error: `沒有這個班別。有：${types.map((t) => t.full).join('、')}` };
  if (seq.length === 1 && seq[0] === null) store.tx('清掉排班', () => daysOf(from, end).forEach((d) => setShift(who.id, d, null))); else fillShifts(who.id, seq, from, end, true); return { text: `${who.name}：${from}${end === from ? '' : ` 到 ${end}`} 排好了`, open: link('calendar', [from], { v: 'shifts' }) };
}
