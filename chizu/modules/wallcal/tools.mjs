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

const KEYS = { lunar: ['cal.lunar', '農曆'], festivals: ['cal.festivals', '節日'], tasks: ['cal.showTasks', '待辦'], habits: ['cal.showHabits', '習慣'], birthdays: ['cal.showBirthdays', '生日與紀念日'], works: ['cal.showWorks', '交稿、發布與直播'] };
// 「日曆不要顯示習慣」「把作品交稿的日期顯示在日曆上」「隱藏工作行事曆」
const HIDE = '(?:不要|別|不用|先不要|不想)(?:再)?(?:顯示|出現|看到|放|有)|隱藏|藏起來|關掉|拿掉|收起來', SHOW = '顯示|秀出來?|出現|打開|標出來?|看得到', CAL = '(?:日曆|行事曆|月曆)(?:上面?|裡面?)?', NAMED = [['lunar', /農曆|陰曆/], ['festivals', /節日|國定假日|連假|假日/], ['works', /作品|交稿|截稿|稿子|影片發布|發片|創作/], ['birthdays', /生日|紀念日/], ['habits', /習慣/], ['tasks', /待辦|任務/]];
export function matchLayer(text) {
  const t = String(text).trim().replace(/[。！!]+$/, '').replace(/^(?:請|幫我|麻煩|可以|把|將|讓)+/, ''), off = new RegExp(HIDE).test(t), on = !off && new RegExp(SHOW).test(t); if ((!off && !on) || t.length > 30 || /提醒|[?？]$|什麼|哪|幾/.test(t)) return null;
  const own = calendars().find((c) => titleOf(c).length > 1 && t.includes(titleOf(c)) && !new RegExp(`${titleOf(c)}(?:上面?|裡面?)`).test(t)); if (!own && !new RegExp(CAL).test(t)) return null;
  const what = t.replace(new RegExp(HIDE, 'g'), '').replace(new RegExp(SHOW, 'g'), '').replace(new RegExp(`(?:在|到|從)?${CAL}(?:的)?`, 'g'), ''), k = NAMED.find(([, re]) => re.test(what))?.[0]; if (!k && !own) return null;
  // 剩下的字也要說得通：「日曆顯示待辦」可以，「日曆上顯示小安的待辦」不是在開關圖層
  if (k && what.replace(NAMED.find(([n]) => n === k)[1], '').replace(/作品|交稿|截稿|影片|發布|的|日期?|日子|時間|事項|與|和|跟|國定|我|所有|全部|都|清單|上|在|也|再/g, '').trim().length > 1) return null; return { args: { layer: k || titleOf(own), on }, score: 0.94 };
}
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
