// 補記、修改一段時間。分割、合併、刪除也在這裡。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf, iconOf } from '../../core/registry.mjs';
import { today, addDays, atISO, dateOf, timeOf, hm, toDate, fmtDuration, mins, minsToTime, fmtRelDay } from '../../core/time.mjs';
import { sheet, Field, Input, Area, Btn, IconBtn, Icon, DateField, TimeField, menu, toast, pickObject, pickTime, cx } from '../../core/ui.mjs';
import { loadCSS } from '../../core/ui/hooks.mjs';
import * as L from './logic.mjs';
// 也會從指令面板直接打開，那時候這一頁的樣式還沒載入
loadCSS(new URL('./style.css', import.meta.url).href);

const TYPE = { focus: '專注', track: '計時', manual: '補記' };
export const openEntry = (s, seed = {}) => sheet(({ close }) => html`<${Form} s=${s} seed=${seed} close=${close} />`, { title: s ? '修改這段時間' : '補記一段時間', cls: 'tml-sheet' }).done;
// 分類：色點加名稱，再點一次就拿掉
export const Cats = ({ value, onChange }) => html`<div class="cz-chips tml-cats" role="radiogroup" aria-label="分類">${L.CATEGORIES.map((c) => html`<button type="button" role="radio" key=${c.id} aria-checked=${value === c.id} class=${cx('cz-chip', 'c-' + c.id, value === c.id && 'is-on')} onClick=${() => onChange(value === c.id ? null : c.id)}><i class="tml-dot" />${c.name}</button>`)}</div>`;
export const pickWork = (anchor) => pickObject(anchor, { kinds: ['task', 'project'], title: '哪件待辦或哪個專案' });
export const workOf = (o) => (!o ? { taskId: null, projectId: null } : o.kind === 'project' ? { taskId: null, projectId: o.id, ...(o.category && { category: o.category }) } : { taskId: o.id, projectId: o.projectId || null, ...(o.category && { category: o.category }) });
// 屬於哪一件待辦或專案、哪一類：補記和正在計時的都用這兩欄
export function Belongs({ d, up }) {
  const work = store.get(d.taskId || d.projectId), on = work && !work.deletedAt;
  return html`<${Field} label="待辦或專案">${on ? html`<div class="tml-work"><${Icon} n=${iconOf(work)} /><span>${titleOf(work)}</span><${IconBtn} n="x" size="s" label="拿掉" onClick=${() => up({ taskId: null, projectId: null })} /></div>` : html`<button type="button" class="cz-sel is-empty" onClick=${async (e) => { const o = await pickWork(e.currentTarget); if (o) up(workOf(o)); }}><${Icon} n="link" /><span>不屬於哪一件</span></button>`}</${Field}>
    <${Field} label="分類"><${Cats} value=${d.category || (on ? L.catOf({ taskId: d.taskId, projectId: d.projectId }) : null)} onChange=${(category) => up({ category })} /></${Field}>`;
}
const near = (s) => { const l = L.entriesOn(dateOf(s.startAt)), i = l.findIndex((x) => x.id === s.id); return [l[i - 1], l[i + 1]]; };

function Form({ s, seed, close }) {
  const now = hm(), base = s ? { title: s.title || '', date: dateOf(s.startAt), from: timeOf(s.startAt), to: timeOf(new Date(L.endOf(s))), taskId: s.taskId, projectId: s.projectId, category: s.category, note: s.note || '' } : { title: '', date: today(), from: minsToTime(Math.max(0, mins(now) - 30)), to: now, taskId: null, projectId: null, category: null, note: '', ...seed };
  const [d, setD] = useState(base), [err, setErr] = useState(''), up = (p) => { setErr(''); setD((x) => ({ ...x, ...p })); }, work = store.get(d.taskId || d.projectId), over = d.to <= d.from, len = mins(d.to) - mins(d.from) + (over ? 1440 : 0), rest = s ? L.pausedOf(s) : 0, moved = !s || d.date !== base.date || d.from !== base.from || d.to !== base.to;
  const save = () => {
    const startAt = atISO(d.date, d.from), endAt = atISO(over ? addDays(d.date, 1) : d.date, d.to); if (toDate(startAt) > Date.now()) return setErr('這段時間還沒到。先排的事請加到日程。'); if (len > 960 && !s) return setErr('這段有點長，看看開始和結束是不是填反了。');
    const data = { title: d.title.trim(), taskId: d.taskId || null, projectId: d.projectId || null, category: d.category || null, note: d.note.trim(), ...(moved && { startAt, endAt }) }; try { if (s) L.editEntry(s.id, data); else L.addEntry({ ...data, type: 'manual' }); } catch (e) { return setErr(e.message); } toast(s ? '改好了' : `記下 ${fmtDuration(len)}`, { undo: true }); close(true);
  };
  const more = (e) => { const [a, b] = near(s); menu(e.currentTarget, [{ label: '分割成兩段…', icon: 'scissors', run: async () => { const t = await pickTime(document.querySelector('.tml-sheet .tml-when') || document.body, minsToTime((Math.round((mins(base.from) + (L.endOf(s) - L.startOf(s)) / 120000) / 5) * 5) % 1440), { clear: false, step: 5 }); if (!t) return; try { L.splitEntry(s.id, atISO(t < base.from ? addDays(base.date, 1) : base.date, t)); toast('分成兩段了', { undo: true }); close(); } catch (x) { setErr(x.message); } } }, a && { label: '和前一段合併', hint: L.labelOf(a), icon: 'merge', run: () => { L.mergeEntries([a.id, s.id]); toast('合併了', { undo: true }); close(); } }, b && { label: '和後一段合併', hint: L.labelOf(b), icon: 'merge', run: () => { L.mergeEntries([s.id, b.id]); toast('合併了', { undo: true }); close(); } }, '-', { label: '刪除', icon: 'trash', danger: true, run: () => { L.removeEntries(s.id); toast('刪掉了', { undo: true }); close(); } }].filter(Boolean)); };
  return html`<div class="tml-form"><${Field} label="做了什麼"><${Input} auto=${!s} value=${d.title} onInput=${(title) => up({ title })} onEnter=${save} maxlength=${120} placeholder=${work ? titleOf(work) : '例如：整理會議重點'} aria-label="做了什麼" /></${Field}>
    <${Field} label="什麼時候" error=${err} hint=${rest && !moved ? `中間停了 ${fmtDuration(rest)}，沒有算進去` : ''}><div class="tml-when"><${DateField} value=${d.date} clear=${false} max=${today()} onChange=${(date) => up({ date })} /><span><${TimeField} value=${d.from} clear=${false} label="開始" onChange=${(from) => up({ from })} /><i>到</i><${TimeField} value=${d.to} clear=${false} label="結束" onChange=${(to) => up({ to })} /></span><b>${fmtDuration(Math.max(1, len - (moved ? 0 : rest)))}${over ? '（到隔天）' : ''}</b></div></${Field}>
    <${Belongs} d=${d} up=${up} />
    <${Field} label="備註"><${Area} value=${d.note} onInput=${(note) => up({ note })} rows=${2} maxlength=${500} placeholder="想記的都可以寫" aria-label="備註" /></${Field}>
    <div class="tml-save"><${Btn} kind="primary" size="l" block onClick=${save}>${s ? '存好' : '記下'}</${Btn}>${s && html`<div class="tml-save-m"><span>${TYPE[s.type] || '紀錄'}・${fmtRelDay(dateOf(s.startAt))}</span><${Btn} kind="plain" icon="more-horizontal" onClick=${more}>分割、合併、刪除</${Btn}></div>`}</div></div>`;
}
