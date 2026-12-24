// 日曆牆的工具：換檢視、開關圖層、排班。和畫面上按的是同一組函式。
import { go, link } from '../../core/router.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { store } from '../../core/store.mjs';
import { today, isDate, daysOf, diffDays, fmtRelDay, fmtShort, weekday, WEEK } from '../../core/time.mjs';
import { VIEWS } from '../calendar/views/index.mjs';
import { calendars } from '../calendar/layers.mjs';
import { shiftSetup, shiftMap, setShift, fillShifts } from '../calendar/views/shift-data.mjs';
import { LAYER_NAMES } from './late.mjs';

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ---------- 換檢視 ----------
// 使用者自己說的、按的（聊天、語音、搜尋列）就真的換過去；自動化和外掛在背景跑的不搶畫面，只給連結，話也不說「換到」
const BEHIND = ['flow', 'plugin'];
export function show({ date, view } = {}, ctx) {
  const d = isDate(date) ? date : today(), v = VIEWS.find((x) => x.id === view), open = link('calendar', [d], v ? { v: v.id } : undefined), what = v ? `日曆的「${v.name}」` : '日曆';
  if (BEHIND.includes(ctx?.source) || ctx?.session?.sub) return { message: `${what}在這裡，看${fmtRelDay(d)}`, open };
  go(open); return { message: v ? `日曆換到「${v.name}」，看${fmtRelDay(d)}` : `打開日曆，看${fmtRelDay(d)}`, open };
}
// 「切到週檢視」「日曆換成月檢視」「打開日曆的課程表」。只說「打開甘特圖」「打開日曆牆」的有別人接（專案的甘特圖、日曆牆那一頁），這裡不搶
const VIEW_SAID = /^(?:請|幫我)*(?:把)?(?:日曆|行事曆)?(?:的)?(?:打開|看|切換?[到成]|換[成到]|改[成用]|顯示|用)?(?:日曆|行事曆)?(?:的)?(三日|日|週|周|月|年|時間軸|清單|甘特圖?|熱力圖|課程表|課表|輪班表|班表|日曆牆)(?:檢視|視圖|模式)(?:來?看)?$/, IN_CAL = /^(?:請|幫我)*(?:打開|看|切換?到|換[成到])(?:日曆|行事曆)(?:的|裡的)?(時間軸|清單|甘特圖|熱力圖|課程表|課表|輪班表|班表)$/;
const VIEW_NAME = { 周: '週', 甘特: '甘特圖', 課表: '課程表', 班表: '輪班表' };
export function matchShow(text) {
  const t = String(text || '').trim().replace(/[。.!！]+$/, ''), m = VIEW_SAID.exec(t) || IN_CAL.exec(t), v = m && VIEWS.find((x) => x.name === (VIEW_NAME[m[1]] || m[1]));
  return v ? { args: { view: v.id }, score: 0.93 } : null;
}

// ---------- 圖層 ----------
// [設定的鍵, 畫面上的名字, 還沒動過開關時有沒有顯示]（和 calendar/layers.mjs 的開關同一組）
const N = LAYER_NAMES, KEYS = { lunar: ['cal.lunar', N.lunar, () => true], festivals: ['cal.festivals', N.festivals, () => settings.peek('cal.lunar', true)], tasks: ['cal.showTasks', N.tasks, () => true], habits: ['cal.showHabits', N.habits, () => false], birthdays: ['cal.showBirthdays', N.birthdays, () => true], works: ['cal.showWorks', N.works, () => true] };
// 「日曆不要顯示習慣」「把作品交稿的日期顯示在日曆上」「隱藏工作行事曆」
// 問句不是要開關：「日曆顯示習慣嗎」「日曆有沒有顯示節日」「可以把農曆顯示在日曆上嗎」是在問現在怎樣、做不做得到
const ASKING = /[?？嗎呢]$|了沒$|什麼|哪|幾|有沒有|是不是|會不會|能不能|可不可以|為什麼|為何|怎麼|如何/;
const HIDE = '(?:不要|別|不用|先不要|不想)(?:再)?(?:顯示|出現|看到|放|有)|隱藏|藏起來|關掉|拿掉|收起來', SHOW = '顯示|秀出來?|出現|打開|標出來?|看得到', CAL = '(?:日曆|行事曆|月曆)(?:上面?|裡面?)?', NAMED = [['lunar', /農曆|陰曆/], ['festivals', /節日|國定假日|連假|假日/], ['works', /作品|交稿|截稿|稿子|影片發布|發片|創作/], ['birthdays', /生日|紀念日/], ['habits', /習慣/], ['tasks', /待辦|任務/]];
export function matchLayer(text) {
  const t = String(text).trim().replace(/[。！!]+$/, '').replace(/^(?:請|幫我|麻煩|可以|把|將|讓)+/, ''), off = new RegExp(HIDE).test(t), on = !off && new RegExp(SHOW).test(t); if ((!off && !on) || t.length > 30 || ASKING.test(t) || /提醒|檢視|視圖/.test(t)) return null;
  const own = calendars().find((c) => titleOf(c).length > 1 && t.includes(titleOf(c)) && !new RegExp(`${esc(titleOf(c))}(?:上面?|裡面?)`).test(t)); if (!own && !new RegExp(CAL).test(t)) return null;
  const what = t.replace(new RegExp(HIDE, 'g'), '').replace(new RegExp(SHOW, 'g'), '').replace(new RegExp(`(?:在|到|從)?${CAL}(?:的)?`, 'g'), ''), k = NAMED.find(([, re]) => re.test(what))?.[0]; if (!k && !own) return null;
  // 剩下的字也要說得通：「日曆顯示待辦」可以，「日曆上顯示小安的待辦」不是在開關圖層
  if (k && what.replace(NAMED.find(([n]) => n === k)[1], '').replace(/作品|交稿|截稿|影片|發布|的|日期?|日子|時間|事項|與|和|跟|國定|我|所有|全部|都|清單|上|在|也|再/g, '').trim().length > 1) return null; return { args: { layer: k || titleOf(own), on }, score: 0.94 };
}
/** 說的是哪個圖層 → { key: KEYS 的一項 }｜{ cal: 行事曆 }；找不到就說有哪些 */
function layerOf(name) {
  const want = String(name || '').trim(), key = KEYS[want] || Object.values(KEYS).find(([, l]) => want && l.includes(want)); if (key) return { key };
  const cal = calendars().find((x) => x.id === want || titleOf(x) === want) || calendars().find((x) => want && titleOf(x).includes(want)); if (cal) return { cal };
  throw new Error(`找不到「${want}」這個圖層。有：${[...Object.values(KEYS).map(([, l]) => l), ...calendars().map(titleOf)].join('、')}`);
}
const shown = ({ key, cal }) => (key ? !!settings.peek(key[0], key[2]()) : !cal.hidden), layerName = ({ key, cal }) => (key ? key[1] : `「${titleOf(cal)}」`), SAY = (on) => (on ? '顯示' : '不顯示');
export function lookLayer({ layer: name, on }) { const l = layerOf(name); return shown(l) === !!on ? { none: `日曆本來就${on ? '有' : '沒有'}顯示${layerName(l)}` } : [{ title: layerName(l), before: SAY(!on), after: SAY(!!on) }]; }
export function layer({ layer: name, on }) {
  const l = layerOf(name), message = `日曆${on ? '會' : '不再'}顯示${layerName(l)}了`;
  // 開關存在設定裡，不是物件，所以自己帶復原
  if (l.key) { const was = settings.peek(l.key[0]); settings.set(l.key[0], !!on); return { message, undo: () => settings.set(l.key[0], was), open: '#/calendar' }; }
  const c = l.cal, label = `${on ? '顯示' : '隱藏'}「${titleOf(c)}」`; if (store.peek(c.id)) store.update(c.id, { hidden: !on }, { label }); else store.create('calendar', { id: c.id, title: c.title, hidden: !on }, { label });
  return { message, ids: [c.id], open: '#/calendar' };
}

// ---------- 排班 ----------
const typeBy = (types, n) => { const s = String(n ?? '').trim(); return s ? types.find((t) => t.name === s || t.full === s) || types.find((t) => t.full.startsWith(s) || s.startsWith(t.full) || s === t.name + '班') : undefined; };
/** 把參數讀成要排的每一天 → { who, days:[{ date, type（null＝清掉）, old }] }；說不通就丟出原因 */
function shiftPlan({ from, to, shift: name, pattern, person }) {
  const { types, people } = shiftSetup(), end = isDate(to) ? to : from; if (!isDate(from) || end < from) throw new Error('日期要寫成 YYYY-MM-DD，結束不能比開始早。'); if (diffDays(from, end) > 400) throw new Error('一次最多排 400 天。');
  const who = person ? people.find((p) => p.name === person || p.id === person) : people[0]; if (!who) throw new Error(`班表上沒有「${person}」。有：${people.map((p) => p.name).join('、')}`);
  const said = pattern?.length ? pattern : [name], seq = said.map((n) => (/^(清除|清掉|無)$/.test(String(n ?? '').trim()) ? null : typeBy(types, n))); if (seq.includes(undefined)) throw new Error(`${said.filter((_, i) => seq[i] === undefined).map((n) => `沒有「${n || ''}」這個班別`).join('，')}。有：${types.map((t) => t.full).join('、')}`);
  const map = shiftMap(from, end), old = (d) => { const e = map.get(`${who.id}|${d}`)?.event; return e ? types.find((t) => t.id === e.shift.type) || { full: titleOf(e) } : null; };
  return { who, seq, from, end, days: daysOf(from, end).map((date, i) => ({ date, type: seq[i % seq.length], old: old(date) })) };
}
const dayName = (d) => `${fmtShort(d)}（${WEEK[weekday(d) % 7]}）`, spanName = (p) => (p.from === p.end ? dayName(p.from) : `${fmtShort(p.from)} 到 ${fmtShort(p.end)}`);
export function lookShift(a) {
  const p = shiftPlan(a), row = (x) => ({ title: `${p.who.name}・${dayName(x.date)}`, before: x.old?.full || '沒排', after: x.type?.full || '沒排' }), changed = p.days.filter((x) => (x.old?.full || '') !== (x.type?.full || ''));
  if (!changed.length) return { none: `${p.who.name} ${spanName(p)}本來就是這樣排的` }; if (p.days.length <= 7) return changed.map(row);
  const over = p.days.filter((x) => x.old).length, way = p.seq.length > 1 ? `照「${p.seq.map((t) => t?.name || '空').join('')}」一直輪` : p.seq[0] ? `都排${p.seq[0].full}` : '都清掉';
  return { text: `${p.who.name}：${spanName(p)} 共 ${p.days.length} 天，${way}。${over ? `其中 ${over} 天已經排過，會換掉。` : ''}`, changes: changed.slice(0, 5).map(row) };
}
export function shift(a) {
  const p = shiftPlan(a);
  if (p.seq.length === 1 && p.seq[0] === null) store.tx('清掉排班', () => p.days.forEach((x) => setShift(p.who.id, x.date, null))); else fillShifts(p.who.id, p.seq.map((t) => t?.id ?? null), p.from, p.end, true);
  const what = p.seq.length > 1 ? `照「${p.seq.map((t) => t?.name || '空').join('')}」排好了` : p.seq[0] ? `排${p.seq[0].full}` : '的班清掉了';
  return { message: `${p.who.name} ${spanName(p)}${p.days.length > 1 && p.seq.length === 1 ? ` 這 ${p.days.length} 天` : ''}${what}`, open: link('calendar', [p.from], { v: 'shifts' }) };
}
// 「明天排早班」「下週一到週五排晚班」「這個月照早早晚晚休休輪」「把後天的班改成休假」「小安 12/28 排大夜班」「清掉下週的班」
// 點名原本那一班的也是改班：「把明天的早班改成晚班」「明天早班改休假」（原本是不是那一班，預覽的「之前」會寫）
// 班別和人名都照班表上現在有的；後面還接著別的事（明天上早班前買咖啡）不是在排班
// 班是一整天一格：說了時段（下午排休、明天晚上排早班）就不是這裡排得出來的，不接，免得半天變成整天
export async function matchShift(text) {
  const s = String(text || '').trim().replace(/[。.!！]+$/, ''); if (s.length > 40 || /[?？嗎]$|幾點|什麼|哪|誰|有沒有|提醒/.test(s) || !/班|休|排/.test(s)) return null;
  const { types, people } = shiftSetup(), T = types.flatMap((t) => [t.full, t.name + '班', t.name]).sort((a, b) => b.length - a.length).map(esc).join('|'), one = types.map((t) => t.name).sort((a, b) => b.length - a.length).map(esc).join('|');
  const who = people.slice(1).find((p) => p.name.length > 1 && s.startsWith(p.name)), rest = (who ? s.slice(who.name.length) : s).replace(/^(?:請|幫我|麻煩)+/, '').replace(/^(?:把|將)/, '').replace(/^我(?:的)?/, '');
  const m = new RegExp(`^(.{1,16}?)(?:的班表?|的)?(?:都|全部)?(?:(?:排|排成|改成|換成|改排|改上|上|值|是|輪)(?:的是)?(${T})|(?:照|照著|用|排|輪)[「『]?((?:${one}){2,14})[」』]?(?:的順序)?(?:一直)?(?:排|輪|排下去|輪下去)?|(?:${T})(?:改成|換成|改排|改上|改|換)(${T}))$`).exec(rest) || new RegExp(`^(?:清掉|清除|拿掉|取消)(.{1,16}?)(?:的班表?|的排班|排的班)()()$`).exec(rest); if (!m) return null;
  const [{ parseWhen }, { nlContext }] = await Promise.all([import('../../nl/index.mjs'), import('../../ai/rules.mjs')]), day = m[1].trim(), w = parseWhen(day, nlContext()); if (!w || w.span[0] !== 0 || w.span[1] !== day.length || w.time || w.fuzzy) return null;
  // 「下週一到週五」讀出來是每週重複到週五：中間每一天都算才是一段；隔天的（一三五）一次說不完，不接
  const r = w.recurrence, to = w.range?.to || w.endDate || (r?.until && daysOf(w.date, r.until).length === (r.byWeekday || []).length ? r.until : null), from = w.range?.from || w.date; if (!from || (r && !to) || (r && r.freq !== 'weekly')) return null;
  const named = m[2] || m[4], type = named ? typeBy(types, named) : null, seq = m[3] ? m[3].match(new RegExp(one, 'g')) : null; if (named && !type) return null;
  // 點名原本那一班的只接一天：「下週的早班改成晚班」是只改原本排早班的那幾天，一整段照排會連別的班一起換掉
  if (m[4] && to && to !== from) return null;
  return { args: { from, ...(to && to !== from && { to }), ...(seq ? { pattern: seq } : { shift: type ? type.full : '清除' }), ...(who && { person: who.name }) }, score: 0.92 };
}
