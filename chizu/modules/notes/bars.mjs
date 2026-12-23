// 標題和內文中間的那一條：每種筆記多給一點剛好用得到的東西，一般筆記什麼都沒有。
import { html, useState, useMemo } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today, addDays, fmtShort, timeOf, weekday, WEEK } from '../../core/time.mjs';
import { occurrencesOn, tasksOn } from '../../core/agenda.mjs';
import { Icon, IconBtn, Btn, cx, toast } from '../../core/ui.mjs';
import { newBlock } from '../../fmt/blocks.mjs';
import { typeInfo, PROMPTS } from './types.mjs';
import { daily, dailies, looseTodos, todosToTasks, isBlank } from './data.mjs';

// 一個問題，不想寫的時候起個頭
const AskBtn = ({ show }) => html`<button type="button" class="nt-q-o" onClick=${() => show(true)}><${Icon} n="lightbulb" />給我一個問題</button>`;
function Ask({ kind, o, editor, start, open: up, show: flip }) {
  const list = PROMPTS[kind], [i, set] = useState(() => (start === 'day' ? Math.floor(Date.parse(o.date || today()) / 864e5) : Math.floor(Math.random() * 97)) % list.length), [own, setOwn] = useState(() => isBlank(o)), open = up ?? own, show = flip || setOwn; if (!open) return flip ? null : html`<${AskBtn} show=${show} />`;
  const use = () => { const q = newBlock('heading', { level: 3, content: list[i] }), a = newBlock('paragraph', { content: '' }), ed = editor(); if (!ed) return; const blank = ed.blocks.length === 1 && !(ed.blocks[0].content || '').trim(); if (blank) ed.commit([q, a], null, { label: '寫一個問題' }); else ed.insertBlocks([q, a], ed.blocks[ed.blocks.length - 1].id); show(false); setTimeout(() => ed.focus(a.id, 'start'), 30); };
  return html`<div class="nt-q"><${Icon} n="lightbulb" /><p>${list[i]}</p><span><${Btn} size="s" onClick=${use}>寫這個</${Btn}><${IconBtn} size="s" n="refresh-cw" label="換一個問題" onClick=${() => set((i + 1) % list.length)} /><${IconBtn} size="s" n="x" label="不用問題" onClick=${() => show(false)} /></span></div>`;
}
// 每日筆記：前一天、後一天，還有那天發生了什麼
function Journal({ o, editor, open }) {
  const d = o.date, T = today(), has = dailies.value, [show, set] = useState(false), [asking, ask] = useState(() => !o.locked && isBlank({ ...o, title: '' })), ev = occurrencesOn(d), { done } = tasksOn(d), done2 = d === T ? done : store.all('task', { archived: false }).filter((t) => t.doneAt?.slice(0, 10) === d), n = ev.length + done2.length, day = (x) => `${fmtShort(x)} 週${WEEK[weekday(x) % 7]}`;
  const write = () => { const ed = editor(); if (!ed) return; const l = [...ev.map((e) => newBlock('bullet', { content: `${e.allDay ? '' : timeOf(e.startAt) + ' '}${titleOf(e.event)}` })), ...done2.map((t) => newBlock('bullet', { content: `完成：${titleOf(t)}` }))]; ed.insertBlocks([newBlock('heading', { level: 3, content: '這天發生的事' }), ...l], ed.blocks[ed.blocks.length - 1].id); set(false); toast('寫進來了，可以再補幾句', { undo: false }); };
  return html`<div class="nt-bar nt-jr"><nav aria-label="換一天"><button type="button" class=${cx(!has.has(addDays(d, -1)) && 'is-none')} onClick=${() => open(daily(addDays(d, -1), { create: true }))}><${Icon} n="caret-left" />${day(addDays(d, -1))}</button>${d !== T && html`<button type="button" onClick=${() => open(daily(T, { create: true }))}>今天</button>`}<button type="button" class=${cx(!has.has(addDays(d, 1)) && 'is-none')} onClick=${() => open(daily(addDays(d, 1), { create: true }))}>${day(addDays(d, 1))}<${Icon} n="caret-right" /></button></nav>
    ${n > 0 && html`<button type="button" class="nt-day" aria-expanded=${show} onClick=${() => set(!show)}><${Icon} n="calendar-check" />${[ev.length && `${ev.length} 個日程`, done2.length && `完成 ${done2.length} 件事`].filter(Boolean).join('，')}<${Icon} n="chevron-down" /></button>`}${!o.locked && !asking && html`<${AskBtn} show=${ask} />`}</div>
    ${show && html`<div class="nt-dayl"><ul>${ev.map((e) => html`<li key=${e.key}><time>${e.allDay ? '整天' : timeOf(e.startAt)}</time><span>${titleOf(e.event)}</span></li>`)}${done2.map((t) => html`<li key=${t.id}><${Icon} n="check" /><span>${titleOf(t)}</span></li>`)}</ul>${!o.locked && html`<${Btn} size="s" icon="pen-line" onClick=${write}>寫進筆記</${Btn}>`}</div>`}${!o.locked && html`<${Ask} key=${o.id} kind="journal" o=${o} editor=${editor} start="day" open=${asking} show=${ask} />`}`;
}
function Reading({ o, editor, save }) {
  const r = o.reading || {}, set = (p) => save({ reading: { ...r, ...p } }, '讀書進度'), pct = r.total > 0 ? Math.min(100, Math.round((r.now / r.total) * 100)) : 0, num = (k, label) => html`<input type="number" inputmode="numeric" min="0" value=${r[k] || ''} aria-label=${label} placeholder="0" onInput=${(e) => set({ [k]: Math.max(0, Math.round(+e.target.value || 0)) })} />`;
  return html`<div class="nt-bar nt-rd"><label><${Icon} n="user" /><input value=${r.author || ''} placeholder="作者" aria-label="作者" onInput=${(e) => set({ author: e.target.value })} /></label><span><${Icon} n="book-open" />讀到第 ${num('now', '讀到第幾頁')} 頁，共 ${num('total', '總共幾頁')} 頁${pct > 0 && html`<b>${pct}%</b>`}</span></div>${pct > 0 && html`<div class="nt-pb" role="progressbar" aria-valuenow=${pct} aria-label="讀書進度"><i style=${{ width: pct + '%' }} /></div>`}<${Ask} key=${o.id} kind="reading" o=${o} editor=${editor} />`;
}
const PAPER = [['#F2B84B', '黃'], ['#E98A93', '粉'], ['#8FB765', '綠'], ['#6FA9CB', '藍'], ['#9C8FD0', '紫'], ['#A7A29B', '灰']];
const Sticky = ({ o, save }) => html`<div class="nt-bar nt-st" role="radiogroup" aria-label="紙的顏色">${PAPER.map(([c, n]) => html`<button type="button" role="radio" key=${c} aria-checked=${o.color === c} aria-label=${n} title=${n} class=${cx(o.color === c && 'is-on')} style=${{ '--k': c }} onClick=${() => save({ color: c }, '換紙的顏色')} />`)}</div>`;
// 還沒放進待辦的勾選框
function Todos({ o }) { const n = useMemo(() => looseTodos(o).length, [o.blocks]); return n > 0 ? html`<div class="nt-bar nt-td"><${Icon} n="list-checks" /><span>有 ${n} 件還沒放進待辦</span><${Btn} size="s" onClick=${() => { const k = todosToTasks(o.id); toast(`${k} 件放進待辦了，兩邊會一起勾`, { undo: true }); }}>放進待辦</${Btn}></div>` : null; }

export function TypeBar(p) {
  const t = typeInfo(p.o).id; if (p.o.locked) return t === 'journal' && p.o.date ? html`<${Journal} ...${p} />` : null;
  return t === 'journal' && p.o.date ? html`<${Journal} ...${p} />` : t === 'reading' ? html`<${Reading} ...${p} />` : t === 'sticky' ? html`<${Sticky} ...${p} />` : t === 'meeting' ? html`<${Todos} ...${p} />` : t === 'creative' || t === 'lesson' ? html`<${Ask} key=${p.o.id} kind=${t} ...${p} />` : null;
}
