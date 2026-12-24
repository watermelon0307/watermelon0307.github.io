// 芝芝用說的操作習慣。
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today, addDays, isDate, isTime, fmtRelDay, daysOf } from '../../core/time.mjs';
import * as L from './logic.mjs';
import { createHabit, draftOf, dataOf } from './form.mjs';

const plain = (s) => String(s || '').toLowerCase().replace(/[\s「」，。、！!?？]/g, '');
const loose = (s) => plain(s).replace(/(\d+|[一二兩三四五六七八九十半]+)\s*(杯|次|頁|分鐘|分|小時|公里|下|顆|本|組|回|個|ml)/g, '').replace(/[了過完有的]/g, '');
export function find(q, all = L.live()) { const s = plain(q), hit = all.filter((h) => plain(h.title) === s); if (hit.length || !s) return hit; return all.filter((h) => plain(h.title).includes(s) || s.includes(plain(h.title))); }
function one(q) { const byId = store.peek(q); if (byId?.kind === 'habit' && !byId.deletedAt) return byId; const l = find(q); if (l.length === 1) return l[0]; const have = L.live().map((h) => `「${h.title}」`); if (!l.length) throw new Error(have.length ? `沒有「${q}」這個習慣。現在有：${have.slice(0, 8).join('、')}。` : '還沒有任何習慣，要先新增一個。'); throw new Error(`有 ${l.length} 個很像：${l.map((h) => `「${h.title}」`).join('、')}，說完整一點。`); }
const shapeOf = (a, base = {}) => { const s = base.schedule || { type: 'daily' }, type = a.frequency || (a.days?.length ? 'weekdays' : a.interval ? 'every' : a.times ? (s.type === 'monthly' ? 'monthly' : 'weekly') : s.type); return type === 'weekdays' ? { type, days: a.days?.length ? a.days : s.days || [1, 2, 3, 4, 5] } : type === 'weekly' || type === 'monthly' ? { type, times: a.times || s.times || 1 } : type === 'every' ? { type, interval: a.interval || s.interval || 2, from: s.from || today() } : { type: 'daily' }; };
const time = (t) => { if (!t) return null; if (!isTime(t)) throw new Error('提醒時間要寫成 HH:mm，例如 21:30。'); return [{ time: t }]; };
const howOf = (a) => (a.avoid ? 'avoid' : /分鐘|小時/.test(a.unit || '') ? 'time' : a.target > 1 ? 'count' : 'check');
const text = (h) => `${titleOf(h)}：${L.describe(h)}`;
export const run = {
  create_habit(a) {
    const title = String(a.title || '').trim(); if (!title) throw new Error('這個習慣叫什麼？'); if (L.live().some((h) => plain(h.title) === plain(title))) throw new Error(`已經有「${title}」了。要改的話可以說「把${title}改成每週三次」。`);
    const hour = /小時/.test(a.unit || ''), h = createHabit({ ...dataOf({ ...draftOf(null, { title, how: howOf(a), target: (a.target || 1) * (hour ? 60 : 1), unit: a.unit, schedule: shapeOf(a) }), cue: a.cue || '' }), ...(a.remind && { reminders: time(a.remind) }) }); return { message: `「${title}」放到島上了，${L.describe(h)}${a.remind ? `，${a.remind} 提醒` : ''}。`, ids: [h.id], open: '#/habits' };
  },
  log_habit({ habit, amount, date, skip, clear }) {
    const h = one(habit), d = date || today(), day = fmtRelDay(d); if (!isDate(d)) throw new Error('日期要寫成 YYYY-MM-DD。'); if (d > today()) throw new Error('還沒到的日子不能先記。'); if (skip) { L.setSkip(h.id, d); return { message: `${day}的「${h.title}」跳過。`, ids: [h.id], open: '#/habits' }; } if (clear) { L.setValue(h.id, d, 0); return { message: `${day}的「${h.title}」清掉了。`, ids: [h.id] }; }
    const m = L.measureOf(h), was = L.valueOn(h, d), n = L.setValue(h.id, d, m === 'check' && !h.avoid ? 1 : was + (amount || (h.avoid ? 1 : m === 'time' ? L.targetOf(h) : L.stepOf(h)))); if (h.paused) L.setPaused(h.id, false); const v = L.valueOn(n, d);
    return { message: m === 'check' && !h.avoid ? `「${h.title}」${day}${was ? '本來就記過了' : '記下了'}，總共做過 ${L.grown(n)} 天。` : `「${h.title}」${day}${h.avoid ? L.progressText(n, d).replace(/^\S+ /, '第 ').replace('／', '，上限 ') : `${v}／${L.targetOf(h)} ${L.unitOf(h)}`}。`, ids: [h.id], open: '#/habits/' + h.id };
  },
  habit_report({ habit, days = 7 }) {
    const T = today(), l = habit ? [one(habit)] : L.live(); if (!l.length) return { message: '還沒有任何習慣。', data: { habits: [] } }; const range = daysOf(addDays(T, 1 - days), T), rows = l.map((h) => ({ id: h.id, title: h.title, schedule: L.describe(h), today: L.progressText(h), done: h.avoid ? L.countIn(h, range[0], T) : range.filter((d) => L.doneOn(h, d)).length, total: L.grown(h), usually: L.weekdayText(L.byWeekday(h)), paused: !!h.paused })), todo = L.dueOn().filter((h) => L.stateOf(h) === 'todo'), t = L.todayCount();
    return { message: habit ? `「${rows[0].title}」最近 ${days} 天${l[0].avoid ? `記了 ${rows[0].done} ${L.unitOf(l[0])}` : `做到 ${rows[0].done} 天`}，總共 ${rows[0].total} 天${rows[0].usually ? `，${rows[0].usually}` : ''}。` : `今天做了 ${t.done}／${t.all}${todo.length ? `，還有：${todo.slice(0, 6).map((h) => h.title).join('、')}` : ''}。\n${rows.filter((r) => !r.paused).slice(0, 12).map((r) => `${r.title}：最近 ${days} 天 ${r.done} ${l.find((h) => h.id === r.id).avoid ? '次' : '天'}`).join('\n')}`, data: { days, habits: rows, todo: todo.map((h) => h.title) }, open: habit ? '#/habits/' + l[0].id : '#/habits' };
  },
  update_habit(a) {
    const h = one(a.habit), p = {}; if (a.title?.trim()) p.title = a.title.trim(); if (a.frequency || a.days || a.times || a.interval) p.schedule = shapeOf(a, h); if (a.target) p.target = a.target; if (a.unit) p.unit = a.unit; if (a.avoid != null) p.avoid = a.avoid; if (a.target || a.unit) p.measure = howOf({ target: L.targetOf(h), unit: h.unit, ...p }) === 'time' ? 'time' : (p.target || L.targetOf(h)) > 1 ? 'count' : L.measureOf(h); if (a.cue != null) p.cue = a.cue; if (a.remind != null) p.reminders = a.remind ? time(a.remind) : [];
    store.tx(a.pause == null ? '修改習慣' : a.pause ? '暫停習慣' : '繼續習慣', () => { if (Object.keys(p).length) store.update(h.id, p); if (a.pause != null) L.setPaused(h.id, a.pause); }); const n = store.peek(h.id); return { message: a.pause === true ? `「${n.title}」先暫停，之前長的都留著。` : `改好了。${text(n)}。`, ids: [h.id], open: '#/habits/' + h.id };
  },
  delete_habit({ habit }) { const h = one(habit); store.remove(h.id, { label: '刪除習慣' }); return { message: `「${h.title}」刪掉了。`, ids: [h.id] }; }
};
export const preview = { update_habit: (a) => { const h = one(a.habit); return `現在是「${text(h)}」。`; }, delete_habit: (a) => { const h = one(a.habit); return `「${h.title}」做過 ${L.grown(h)} 天，會一起刪掉。`; } };

const HAN = { 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10, 日: 7, 天: 7 }, num = (s) => (/^\d+(\.\d+)?$/.test(s) ? +s : s.length === 1 ? HAN[s] : /^十.$/.test(s) ? 10 + HAN[s[1]] : /^.十$/.test(s) ? HAN[s[0]] * 10 : NaN), NUM = '(\\d+(?:\\.\\d+)?|[一二兩三四五六七八九十]+)';
// own：這個習慣自己的單位（使用者可能寫「個」「題」「圈」）
const amountIn = (t, own = '') => { const m = new RegExp(NUM + `\\s*(${own ? own.replace(/[^\p{L}\p{N}]/gu, '\\$&') + '|' : ''}杯|次|頁|分鐘|分|小時|公里|下|顆|本|組|回|毫升|ml)`).exec(t); return m ? { n: num(m[1]) * (m[2] === '小時' ? 60 : 1), unit: m[2] === '分' || m[2] === '小時' ? '分鐘' : m[2] } : null; };
const dayIn = (t) => (/前天/.test(t) ? addDays(today(), -2) : /昨/.test(t) ? addDays(today(), -1) : undefined);
export const match = {
  log_habit(t) {
    if (/(提醒|新增|建立|養成|刪除|改成|暫停|紀錄|記錄|報告|幾天|怎樣|明天|後天|下週|[?？嗎])/.test(t) && !/(補記|打卡|記一次)/.test(t)) return null; const s = loose(t), l = L.live().filter((h) => { const n = loose(h.title); return n.length > 1 && s.includes(n); }).sort((a, b) => b.title.length - a.title.length); if (!l.length) return null;
    const said = /(打卡|記一次|補記|做了|做完|完成|[喝讀看背寫跑走練做吃運動伸展]了|[喝讀看背寫跑走練吃]完)/.test(t), skip = /(跳過|略過|不做)/.test(t); if (!said && !skip) return null; const a = amountIn(t, l[0].unit), date = dayIn(t); return { args: { habit: l[0].title, ...(a && { amount: a.n }), ...(date && { date }), ...(skip && { skip: true }) }, score: /打卡|補記|跳過/.test(t) ? 0.92 : 0.8 };
  },
  create_habit(t) {
    const want = /(養成|習慣|戒掉?|少喝|少吃|少買)/.test(t), make = /(新增|建立|加一個|想|要|開始|幫我|養成)/.test(t); if (!want || !make || /(刪|暫停|紀錄|記錄|報告|怎樣|如何|首頁|主頁|小工具|版面)/.test(t)) return null; const a = amountIn(t), every = new RegExp('每(?:隔)?\\s*' + NUM + '\\s*天').exec(t), week = new RegExp('(?:每|一)(?:週|周|星期|禮拜)(?:最多)?\\s*' + NUM + '\\s*(次|杯)').exec(t), month = new RegExp('(?:每|一)個?月(?:最多)?\\s*' + NUM + '\\s*次').exec(t), days = /每?(?:週|周|星期|禮拜)([一二三四五六日天、和跟,，\s]+)(?!次|杯)/.exec(t), avoid = /(戒|少喝|少吃|少買|最多)/.test(t), at = /(\d{1,2}):(\d{2})/.exec(t);
    const title = t.replace(/[，,。].*(提醒).*$/, '').replace(/(幫我|請|我想要?|我要|想要|^想|想(?=養成|建立|新增|開始|戒|每)|開始|(?:新增|建立|加)一個|新增|建立|養成|的?習慣|叫做|：|:)/g, '').replace(/每天|每日|天天|每個?月|每隔?\s*[\d一二兩三四五六七八九十]+\s*天|(每|一)(週|周|星期|禮拜)([一二三四五六日天、和跟,，\s]+(?!次|杯))?/g, '').replace(new RegExp(`(最多)?${NUM}\\s*(杯|次|頁|分鐘|分|小時|公里|下|顆|本|組|回)`, 'g'), '').replace(/[，,。\s]+/g, '').trim(); if (!title) return { args: {}, score: 0.6, ask: [{ field: 'title', text: '想養成什麼習慣？' }] };
    const list = days ? [...new Set([...days[1]].map((c) => HAN[c]).filter(Boolean))] : []; return { args: { title, ...(every ? { frequency: 'every', interval: num(every[1]) } : week ? (avoid ? { frequency: 'weekly' } : { frequency: 'weekly', times: num(week[1]) }) : month ? { frequency: 'monthly', times: num(month[1]) } : list.length ? { frequency: 'weekdays', days: list } : { frequency: 'daily' }), ...(avoid ? { avoid: true, target: a ? a.n : 1, ...(a && { unit: a.unit }) } : a && a.unit !== '次' ? { target: a.n, unit: a.unit } : {}), ...(at && /提醒/.test(t) && { remind: `${at[1].padStart(2, '0')}:${at[2]}` }) }, score: avoid ? 0.97 : 0.86 };
  },
  habit_report(t) { if (!/(習慣|打卡)/.test(t) || /(新增|建立|養成|刪|改|暫停)/.test(t)) return null; return /(紀錄|記錄|怎樣|如何|幾天|還沒|哪些|報告|多少|狀況|統計)/.test(t) ? { args: { ...(/(這個?月|三十天|30天)/.test(t) ? { days: 30 } : {}) }, score: 0.85 } : null; },
  update_habit(t) { const m = /(暫停|停掉|繼續|恢復)/.exec(t), l = m && find(t.replace(m[0], '').replace(/習慣|的|這個|先|把/g, '')); return l?.length === 1 && t.length < 24 ? { args: { habit: l[0].title, pause: /暫停|停掉/.test(m[0]) }, score: 0.8 } : null; }
};
