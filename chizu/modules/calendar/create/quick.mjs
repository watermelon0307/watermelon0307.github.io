// 一句話模式：打字、即時看到解析出來的膠囊，每個都能點了改；缺的才問，不擅自決定時刻。
import { html, useState } from '../../../core/lib.mjs';
import { Icon, IconBtn, Area, Cat, menu, popover, prompt, pickDate, pickTime, presetRule, presetOf, toast, cx, isPhone } from '../../../core/ui.mjs';
import { fmtDuration, today } from '../../../core/time.mjs';
import { CATS, ON_CLASH, asksOf, lengthOf, remindAt } from './draft.mjs';
import { sayDay, sayRepeat, sayExcept, skippedDays, sayRemind, md, FLEX } from './words.mjs';
import { ClashLine } from '../plan/clash.mjs';
import { timeChoices } from '../plan/choices.mjs';

const REPEATS = [['', '不重複'], ['daily', '每天'], ['workday', '每個平日'], ['weekly', '每週'], ['biweekly', '隔週'], ['monthly', '每月'], ['yearly', '每年']];
const catOf = (id) => CATS.find((c) => c.v === id) || CATS.at(-1);
const names = (l) => l.slice(0, 2).map((p) => p.name || p.title).join('、') + (l.length > 2 ? ` 等 ${l.length} ${l[0].name ? '人' : '樣'}` : '');

// ---------- 小面板 ----------
function RemindPick({ value, onChange }) {
  const [v, set] = useState(value), has = (m) => v.some((r) => r.offsetMinutes === m), flip = (m) => { const n = has(m) ? v.filter((r) => r.offsetMinutes !== m) : [...v, remindAt(m)].sort((a, b) => b.offsetMinutes - a.offsetMinutes); if (n.length > 5) return toast('一個日程最多 5 個提醒，太多反而容易忽略'); set(n); onChange(n); };
  return html`<div class="cm-pop"><h4>什麼時候提醒</h4><div class="cm-grid">${[0, 5, 10, 15, 30, 60, 120, 1440, 10080].map((m) => html`<button type="button" key=${m} aria-pressed=${has(m)} class=${cx(has(m) && 'is-on')} onClick=${() => flip(m)}>${sayRemind(m)}</button>`)}</div></div>`;
}
function LinesPick({ title, value, placeholder, onChange }) {
  const [v, set] = useState(value.join('\n')); return html`<div class="cm-pop"><h4>${title}</h4><${Area} auto rows=${4} value=${v} placeholder=${placeholder} aria-label=${title} onInput=${(t) => { set(t); onChange(t.split('\n').map((x) => x.trim()).filter(Boolean)); }} /></div>`;
}
const linesPop = (a, p) => popover(a, () => html`<${LinesPick} ...${p} />`, { width: 300 });

// 每一種膠囊：怎麼說、點了改什麼。show 是「就算沒有值也要露出來」的
export const CHIPS = {
  date: { icon: 'calendar', show: true, need: (f) => !f.date, say: (f) => (f.date ? sayDay(f.date) + (f.endDate > f.date && f.allDay ? ` – ${md(f.endDate)}` : f.recurrence ? ' 起' : '') : '選日期'), edit: async (a, f, set) => { const d = await pickDate(a, f.date, { clear: false }); if (d) set({ date: d }); } },
  time: { icon: 'clock', show: true, need: (f) => !f.allDay && !f.start, say: (f) => (f.allDay ? '整天' : f.start ? `${f.start} – ${f.end}` : '選時間'), edit: async (a, f, set) => { const t = await pickTime(a, f.start); if (t === null) set({ allDay: true }); else if (t) set({ start: t }); } },
  length: { icon: 'hourglass', show: true, hide: (f) => f.allDay || !f.start, say: (f) => fmtDuration(lengthOf(f)), edit: (a, f, set) => menu(a, [15, 30, 45, 60, 90, 120, 180, 240].map((n) => ({ label: fmtDuration(n), checked: lengthOf(f) === n, run: () => set({ length: n }) })), { title: '多久' }) },
  repeat: { icon: 'repeat', name: '重複', has: (f) => f.recurrence, say: (f) => sayRepeat(f.recurrence), edit: (a, f, set) => menu(a, REPEATS.map(([k, l]) => ({ label: l, checked: presetOf(f.recurrence) === k, run: () => set({ recurrence: presetRule(k, f.date || today()) }) })), { title: '重複' }) },
  except: { icon: 'calendar-off', name: '哪幾次不用', hide: (f) => !f.recurrence, has: (f) => sayExcept(f), say: (f) => sayExcept(f), edit: (a, f, set) => menu(a, [{ label: '國定假日跳過', checked: f.skipHolidays, run: () => set({ skipHolidays: !f.skipHolidays }) }, ...skippedDays(f).map((d) => ({ label: `${sayDay(d)} 不用`, checked: true, run: () => set({ exceptionDates: f.exceptionDates.filter((x) => x !== d) }) })), { label: '再選一天不用', icon: 'calendar-x', run: async () => { const d = await pickDate(a, null, { quick: false, min: f.date }); if (d) set({ exceptionDates: [...new Set([...f.exceptionDates, d])].sort() }); } }], { title: '哪幾次不用' }) },
  remind: { icon: 'bell', show: true, say: (f) => (f.reminders.length ? f.reminders.slice(0, 2).map((r) => sayRemind(r.offsetMinutes)).join('、') + (f.reminders.length > 2 ? ` 等 ${f.reminders.length} 個` : '') : '不提醒'), edit: (a, f, set) => popover(a, () => html`<${RemindPick} value=${f.reminders} onChange=${(reminders) => set({ reminders })} />`, { width: 320 }) },
  category: { show: true, node: (f) => html`<${Cat} id=${f.category}>${catOf(f.category).label}</${Cat}>`, edit: (a, f, set) => menu(a, CATS.map((c) => ({ label: c.label, icon: c.icon, checked: c.v === f.category, run: () => set({ category: c.v }) })), { title: '分類' }) },
  place: { icon: 'map-pin', name: '地點', has: (f) => f.location, say: (f) => f.location, edit: async (a, f, set) => { const v = await prompt({ title: '在哪裡', value: f.location, placeholder: '地址或店名' }); if (v !== null) set({ location: v.trim() }); } },
  url: { icon: 'video', name: '會議連結', has: (f) => f.url, say: (f) => f.url.replace(/^https?:\/\//, ''), edit: async (a, f, set) => { const v = await prompt({ title: '會議連結', value: f.url, placeholder: 'https://…', type: 'url' }); if (v !== null) set({ url: v.trim() }); } },
  people: { icon: 'users', name: '一起的人', has: (f) => f.participants.length, say: (f) => names(f.participants), edit: (a, f, set) => linesPop(a, { title: '一起的人', value: f.participants.map((p) => p.name), placeholder: '一行一個名字', onChange: (l) => set({ participants: l.map((name) => f.participants.find((p) => p.name === name) || { name }) }) }) },
  prep: { icon: 'list-checks', name: '準備事項', has: (f) => f.checklist.length, say: (f) => names(f.checklist), edit: (a, f, set) => linesPop(a, { title: '要準備的', value: f.checklist.map((c) => c.title), placeholder: '一行一樣', onChange: (l) => set({ checklist: l.map((title) => f.checklist.find((c) => c.title === title) || { title, completed: false }) }) }) },
  note: { icon: 'notepad-text', name: '備註', has: (f) => f.description, say: (f) => f.description, edit: async (a, f, set) => { const v = await prompt({ title: '備註', value: f.description, multiline: true }); if (v !== null) set({ description: v.trim() }); } },
  clash: { icon: 'shuffle', name: '撞到時怎麼辦', has: (f) => f.conflict !== 'ask', say: (f) => ON_CLASH[f.conflict], edit: (a, f, set) => menu(a, Object.entries(ON_CLASH).map(([k, l]) => ({ label: l, checked: f.conflict === k, run: () => set({ conflict: k }) })), { title: '撞到其他日程時' }) },
  flex: { icon: 'move', name: '固定或彈性', has: (f) => f.flexibility !== 'fixed', say: (f) => FLEX[f.flexibility], edit: (a, f, set) => menu(a, [['fixed', '固定', '不會被自動移動'], ['flexible', '彈性', '重新安排時可以挪'], ['tentative', '暫定', '還沒確定，不擋其他安排']].map(([k, l, hint]) => ({ label: l, hint, checked: f.flexibility === k, run: () => set({ flexibility: k, ...(k === 'tentative' ? { busy: 'free' } : f.flexibility === 'tentative' ? { busy: 'busy' } : null) }) }))) }
};
export function Chips({ form: f, set }) {
  const on = Object.entries(CHIPS).filter(([, c]) => (c.show || c.has?.(f)) && !c.hide?.(f)), rest = Object.entries(CHIPS).filter(([, c]) => !c.show && !c.has?.(f) && !c.hide?.(f));
  return html`<div class="cm-chips">${on.map(([k, c]) => html`<button type="button" key=${k} class=${cx('cm-chip', c.need?.(f) && 'is-need')} onClick=${(e) => c.edit(e.currentTarget, f, set)}>${c.node ? c.node(f) : html`<${Icon} n=${c.icon} /><span>${c.say(f)}</span>`}</button>`)}<button type="button" class="cm-chip is-add" aria-label="再加一項" onClick=${(e) => { const a = e.currentTarget; menu(a, rest.map(([, c]) => ({ label: c.name, icon: c.icon, run: () => c.edit(a, f, set) })), { title: '再加一項' }); }}><${Icon} n="plus" /></button></div>`;
}

// 還缺的：給選項，不替使用者決定
export function Asks({ form: f, set, answer }) {
  const list = asksOf(f); if (!list.length) return null; const q = list[0], opts = q.options || timeChoices(f);
  const other = async (e) => { const a = e.currentTarget; if (q.field === 'date') { const d = await pickDate(a, f.date, { clear: false }); if (d) set({ date: d }); } else { const t = await pickTime(a, f.start); if (t === null) set({ allDay: true }); else if (t) set({ start: t }); } };
  const pick = (v) => (v === 'allDay' ? set({ allDay: true }) : q.field === 'start' ? set({ start: v, choices: [] }) : q.field === 'date' ? set({ date: v, choices: [] }) : answer?.(q.field, v));
  return html`<section class="cm-q"><p>${q.text}</p><div class="cm-times">${opts.map((o) => html`<button type="button" key=${o.value} onClick=${() => pick(o.value)}><b>${o.label}</b>${o.note && html`<small>${o.note}</small>`}</button>`)}<button type="button" onClick=${other}><b>自己選</b>${q.field === 'start' && html`<small>或整天</small>`}</button></div></section>`;
}

// talk 由外面給：按下建立時，要先等最後一句聽完
export function Sentence({ text, type, talk, onEnter, auto = true }) {
  return html`<div class=${cx('cm-say', talk.on && 'is-live')}><${Area} auto=${auto && !isPhone.peek()} rows=${2} max=${180} value=${text} placeholder="例如：每週三下午四點日文複習一小時，提前半小時提醒我" aria-label="用一句話說要安排什麼" enterkeyhint="done" onInput=${type} onEnter=${onEnter} />${talk.can && html`<${IconBtn} n="mic" label=${talk.on ? '停止聽寫' : '用說的'} on=${talk.on} onClick=${talk.toggle} />`}${talk.on && html`<small role="status">正在聽，說完再按一次麥克風</small>`}</div>`;
}

// 名稱讀不出來時，把原文放在旁邊讓人自己對
export const Said = ({ form: f }) => (f.unnamed && f.said ? html`<small class="cm-said">原文：${f.said}</small>` : null);
export function Result({ form: f, set, exclude }) {
  return html`<div class="cm-res"><input class="cm-title" value=${f.title} placeholder="日程名稱" aria-label="日程名稱" onInput=${(e) => set({ title: e.target.value, unnamed: false })} /><${Said} form=${f} /><${Chips} form=${f} set=${set} /><${Asks} form=${f} set=${set} /><${ClashLine} form=${f} set=${set} exclude=${exclude} /></div>`;
}
