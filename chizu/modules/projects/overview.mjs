// 專案的「總覽」：說明、時間線上的里程碑、接下來做什麼；右邊是照現在的速度來不來得及、花了多少時間和錢。
import { html, useRef, useMemo } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today, diffDays, fmtRelDay, fmtShort, fmtDuration, dateOf } from '../../core/time.mjs';
import { Icon, IconBtn, Btn, Area, Progress, cx, menu, prompt, pickDate, useSize, toast } from '../../core/ui.mjs';
import { LineChart } from '../../charts/index.mjs';
import { TaskRow, AddLine } from '../tasks/parts.mjs';
import * as Ledger from '../ledger/data.mjs';
import {assignedBook,projectEntries} from '../ledger/project-book.mjs';
import { nextOf, progressOf, forecast, burn, minutesOf, lately, marksOf, newMark, alive } from './data.mjs';
import { isTaskOpen, isLate } from '../../core/agenda.mjs';
import { openPlan } from './create.mjs';

const num = (n) => Math.round(n).toLocaleString('zh-TW');
export async function addMark(p, at) { const title = await prompt({ title: '加一個里程碑', text: '到這一天要看得到什麼成果', placeholder: '例如：初稿給老師看', ok: '選日期' }); if (!title?.trim()) return; const d = await pickDate(at, null, { quick: false }); if (!d) return; store.update(p.id, { marks: [...(store.peek(p.id).marks || []), newMark(title.trim(), d)] }, { label: `加里程碑「${title.trim()}」` }); }
export async function setBudget(p) { const v = await prompt({ title: '預算', text: '有獨立帳本時，只計算該帳本的支出與退款', value: p.budget || '', placeholder: '例如 20000', type: 'number', ok: '存起來' }); if (v == null) return; const n = Number(v); store.update(p.id, { budget: v === '' || !Number.isFinite(n) || n <= 0 ? null : n }, { label: '改預算' }); }

export function Overview({ p, size, openId, openTask, toList }) {
  const list = nextOf(p), late = alive(p.id).filter((t) => isLate(t)), wait = alive(p.id).filter((t) => isTaskOpen(t) && t.status === 'waiting'), left = alive(p.id).filter(isTaskOpen).length, show = list.slice(0, 6), n = left - show.length - wait.length, save = (desc) => store.update(p.id, { desc }, { label: '改專案說明', merge: 'pd' + p.id });
  return html`<div class="pr-ov" data-size=${size}><div class="pr-ov-m">
    <${Area} class="pr-desc" value=${p.desc || ''} rows=${1} onInput=${save} placeholder="這個專案要做到什麼樣子？寫一兩句，之後迷路的時候看這裡。" aria-label="專案說明" />
    <${Road} p=${p} />
    <section class="pr-sec"><header><h3>接下來</h3>${late.length > 1 && html`<small class="is-late">過期 ${late.length} 件</small>`}<span class="sp" /><${Btn} size="s" kind="plain" icon="magic-wand" onClick=${() => openPlan(p.id)}>幫我排步驟</${Btn}></header>
      <${AddLine} small defaults=${{ projectId: p.id }} placeholder="加一件事" />
      ${show.length > 0 && html`<div class="ts-l" role="list">${show.map((t) => html`<div class="ts-i" key=${t.id}><${TaskRow} t=${t} hide=${['project']} on=${openId === t.id} onOpen=${openTask} /></div>`)}</div>`}
      ${n > 0 && html`<button type="button" class="pr-more" onClick=${toList}>還有 ${n} 件</button>`}
      ${wait.length > 0 && html`<div class="pr-wait-l"><h4>在等別人</h4><div class="ts-l" role="list">${wait.map((t) => html`<div class="ts-i" key=${t.id}><${TaskRow} t=${t} hide=${['project']} onOpen=${openTask} /></div>`)}</div></div>`}
    </section></div>
    <aside class="pr-ov-s"><${Pace} p=${p} /><${Spent} p=${p} /><${Lately} p=${p} openTask=${openTask} /></aside></div>`;
}

// ── 時間線：開始、里程碑、今天、期限。寬的時候橫著放，窄的時候一條直的清單 ──
function Road({ p }) {
  const r = useRef(), { w } = useSize(r), T = today(), marks = marksOf(p); if (!p.due && !marks.length) return null;
  const from = [p.start || dateOf(p.createdAt), marks[0]?.date].filter(Boolean).sort()[0], to = [p.due, marks.at(-1)?.date].filter(Boolean).sort().at(-1), span = Math.max(1, diffDays(from, to)), at = (d) => Math.max(0, Math.min(1, diffDays(from, d) / span)), up = (m, patch, label) => store.update(p.id, { marks: (store.peek(p.id).marks || []).map((x) => (x.id === m.id ? { ...x, ...patch } : x)) }, { label });
  const tools = (m, a) => menu(a, [{ label: m.done ? '改回還沒到' : '達成了', icon: m.done ? 'arrow-counter-clockwise' : 'check', run: () => up(m, { done: !m.done }, m.done ? '里程碑改回還沒到' : `達成「${m.title}」`) }, { label: '改名', icon: 'pencil', run: async () => { const t = await prompt({ title: '里程碑', value: m.title }); if (t?.trim()) up(m, { title: t.trim() }, '里程碑改名'); } }, { label: '改日期', icon: 'calendar', run: async () => { const d = await pickDate(a, m.date); if (d) up(m, { date: d }, '改里程碑日期'); } }, '-', { label: '拿掉', icon: 'trash', danger: true, run: () => { store.update(p.id, { marks: (store.peek(p.id).marks || []).filter((x) => x.id !== m.id) }, { label: `拿掉「${m.title}」` }); toast('拿掉了', { undo: true }); } }], { title: m.title });
  const flat = w >= 460, now = T >= from && T <= to; let ends = [-99, -99];
  let deep = 0; const row = (x, wide) => { const a = x * w - wide / 2, i = ends.findIndex((e) => a > e + 8); deep = Math.max(deep, i < 0 ? 1 : i); if (i < 0) return 1; ends[i] = a + wide; return i; }, size = (s) => Math.min(120, [...s].length * 13 + 12);
  const pins = flat && w ? marks.map((m) => [m, at(m.date), row(at(m.date), size(m.title))]) : [], ending = marks.some((m) => m.date === p.due);
  return html`<div class=${cx('pr-road', !flat && 'is-tall')} ref=${r}>${!w ? null : flat ? html`<div class=${cx('pr-line-t', !marks.length && 'is-bare', deep && 'is-deep')}><i style=${{ width: (T < from ? 0 : at(T)) * 100 + '%' }} />${pins.map(([m, x, k]) => html`<button type="button" key=${m.id} class=${cx('pr-mk', m.done && 'is-done', !m.done && m.date < T && 'is-late', x < 0.08 && 'is-first', x > 0.92 && 'is-last')} style=${{ left: x * 100 + '%', '--k': k }} title=${`${m.title}（${fmtRelDay(m.date)}）`} onClick=${(e) => tools(m, e.currentTarget)}><u /><span><b>${m.title}</b><small>${fmtShort(m.date)}</small></span></button>`)}${now && html`<span class="pr-now" style=${{ left: at(T) * 100 + '%' }}><b>今天</b></span>`}</div><footer><span>${fmtShort(from)} 開始</span><button type="button" onClick=${(e) => addMark(p, e.currentTarget)}><${Icon} n="flag" />加里程碑</button><span>${p.due ? `${fmtShort(p.due)} 截止` : ''}</span></footer>`
    : html`<ol>${[...marks.map((m) => ({ d: m.date, m })), ...(now ? [{ d: T, now: true }] : []), ...(p.due && !ending ? [{ d: p.due, end: true }] : [])].sort((a, b) => a.d.localeCompare(b.d) || (a.now ? -1 : 0)).map((x) => html`<li key=${x.m?.id || (x.now ? 'now' : 'end')} class=${cx(x.now && 'is-now', x.m?.done && 'is-done', x.end && 'is-end', x.m && !x.m.done && x.d < T && 'is-late')}><time>${x.now ? '今天' : fmtShort(x.d)}</time><u />${x.m ? html`<button type="button" onClick=${(e) => tools(x.m, e.currentTarget)}>${x.m.title}${x.d === p.due && html`<small>截止</small>`}</button>` : x.end ? html`<span>截止</span>` : null}</li>`)}</ol><button type="button" class="pr-more" onClick=${(e) => addMark(p, e.currentTarget)}><${Icon} n="flag" />加里程碑</button>`}</div>`;
}

// ── 來不來得及 ──
function Pace({ p }) {
  const r = progressOf(p), f = forecast(p), data = useMemo(() => burn(p), [p, store.all('task')]), open = r.total - r.done, days = p.due ? diffDays(today(), p.due) : null, need = days > 0 && open ? Math.ceil((open / days) * 7 * 10) / 10 : null;
  if (!r.total) return null; if (!open) return html`<section class="pr-box"><h3>進度</h3><p class="pr-big">${r.total} 件都做完了</p></section>`;
  const over = f?.over > 0, tell = !f ? (need ? `要趕上 ${fmtShort(p.due)}，一週大約要做 ${need} 件。` : '') : f.stuck ? `已經 ${f.stuck} 天沒有做完任何一件了。` : html`照最近的速度（一週 ${f.week} 件），大約 ${fmtShort(f.end)} 做完${over ? html`，<b class="is-late">比期限晚 ${f.over} 天</b>` : f.over != null ? '，來得及' : ''}。${over && need ? `一週做 ${need} 件就趕得上。` : ''}`;
  return html`<section class="pr-box"><h3>進度</h3><p class="pr-big"><b>${r.done}</b><span>/ ${r.total} 件做完</span></p>${tell && html`<p class="pr-tell">${tell}</p>`}${data && html`<${LineChart} data=${data} x="date" height=${148} bare legend=${false} table=${false} min=${0} area=${false} valueLabels="none" series=${[{ key: '剩下', name: '還剩幾件', color: 'caramel' }, ...(p.due ? [{ key: '照期限', name: '照期限該剩', dash: true, muted: true }] : [])]} /><p class="pr-key"><span><i />還剩幾件</span>${p.due && html`<span><i class="is-dash" />照期限該剩的</span>`}</p>`}</section>`;
}
function Spent({ p }) {
  const book=assignedBook(p.id), hidden=Ledger.veiled()||book&&!Ledger.readable(book);
  const t = minutesOf(p), m = hidden?0:Ledger.total(projectEntries({id:p.id,personal:!book})).out, row = ({ name, value, max, text, onClick, to }) => html`<div class="pr-sp"><div><span>${to ? html`<a href=${to}>${name}<${Icon} n="caret-right" /></a>` : name}</span><b>${text}</b>${onClick && html`<${IconBtn} n="pencil" size="s" label=${'改' + name} onClick=${onClick} />`}</div>${max > 0 && html`<${Progress} value=${value} max=${max} tone=${value > max ? 'strawberry' : 'caramel'} label=${name} />`}</div>`;
  if (!t.spent && !t.plan && !m && !p.budget) return html`<button type="button" class="pr-more pr-setb" onClick=${() => setBudget(p)}><${Icon} n="wallet" />設預算</button>`;
  return html`<section class="pr-box">${(t.spent > 0 || t.plan > 0) && row({ name: '時間', value: t.spent, max: t.plan, text: t.spent ? `${fmtDuration(t.spent)}${t.plan ? `，原本估 ${fmtDuration(t.plan)}` : ''}` : `估 ${fmtDuration(t.plan)}` })}${hidden?html`<a class="pr-more" href=${'#/ledger/costs?id='+p.id}>專案帳本</a>`:p.budget || m ? row({ name: '預算', value: m, max: p.budget, text: p.budget ? `花了 ${num(m)}，還有 ${num(p.budget - m)}` : `花了 ${num(m)}`, onClick: () => setBudget(p), to: '#/ledger/costs?id=' + p.id + (book?'':'&source=tags') }) : html`<button type="button" class="pr-more" onClick=${() => setBudget(p)}><${Icon} n="wallet" />設預算</button>`}</section>`;
}
function Lately({ p, openTask }) {
  const l = lately(p, 14); if (!l.length) return null;
  return html`<section class="pr-box"><h3>最近做完的</h3><ul class="pr-did">${l.slice(0, 6).map((t) => html`<li key=${t.id}><${Icon} n="check" /><button type="button" onClick=${() => openTask(t)}>${titleOf(t)}</button><small>${fmtRelDay(dateOf(t.doneAt))}</small></li>`)}</ul>${l.length > 6 && html`<p class="cz-dim">兩個星期一共 ${l.length} 件</p>`}</section>`;
}
