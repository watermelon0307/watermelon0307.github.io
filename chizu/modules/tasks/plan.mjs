// 1-3-5：一天只挑一件大事、三件中等的、五件小事。像一張小卡片，填滿了就不再加。
import { html, useRef, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf, runTool } from '../../core/registry.mjs';
import { today, addDays, fmtDate, fmtDuration } from '../../core/time.mjs';
import { isTaskOpen, byUrgency, wasDoneOn } from '../../core/agenda.mjs';
import { Page, Icon, IconBtn, Btn, Check, Seg, cx, menu, usePress, useSort, toast, Empty } from '../../core/ui.mjs';
import { finish, taskMenu, AddLine } from './parts.mjs';

const SLOTS = [['big', 1, '一件大事', '做完它就算數'], ['mid', 3, '三件中等的', '一件約一小時'], ['small', 5, '五件小事', '十五分鐘內']];
export function Plan135({ open, id, tabs, end }) {
  const [day, setDay] = useState(today()), root = useRef(), all = store.all('task', { archived: false }), inDay = (t) => t.slot?.date === day, of = (k) => all.filter((t) => inDay(t) && t.slot.size === k).sort((a, b) => (a.slot.at || 0) - (b.slot.at || 0));
  const placed = SLOTS.map(([k]) => of(k)), n = placed.flat(), doneN = n.filter((t) => !isTaskOpen(t) || wasDoneOn(t, day)).length, pool = all.filter((t) => isTaskOpen(t) && !t.parentId && !inDay(t)).sort(byUrgency), [more, setMore] = useState(false), shown = more ? pool : pool.slice(0, 8);
  const put = (x, size, at) => { const max = SLOTS.find((s) => s[0] === size)?.[1], list = size ? of(size).filter((t) => t.id !== x) : []; if (size && list.length >= max) { toast(size === 'big' ? '大事一天一件就好，先把原本那件拿下來' : `這一格最多 ${max} 件，先拿掉一件`); return; } store.tx(size ? '排進 1-3-5' : '從 1-3-5 拿掉', () => { if (!size) { store.update(x, { slot: null }); return; } const l = list.map((t) => t.id); l.splice(at ?? l.length, 0, x); l.forEach((i, k) => store.update(i, { slot: { date: day, size, at: k } })); }); };
  useSort(root, { onSort: ({ id: x, to, index }) => put(x, to === 'pool' ? null : to, index) });
  const auto = async () => { if (day !== today()) return; try { await runTool('plan_day', {}, { source: 'user' }); toast('照期限和重要度排好了，想換就拖一拖', { undo: true }); } catch (e) { toast(e.message); } }, choose = (e, size) => menu(e.currentTarget, pool.slice(0, 14).map((t) => ({ label: titleOf(t), hint: t.estimate ? fmtDuration(t.estimate) : undefined, run: () => put(t.id, size) })), { title: '放哪一件' });
  const [big, mid, small] = placed;
  return html`<${Page} class="ts ts-135" title="1-3-5" note=${fmtDate(day)} end=${end} tabs=${tabs} actions=${html`<${Seg} size="s" label="哪一天" value=${day} onChange=${setDay} options=${[{ v: today(), label: '今天' }, { v: addDays(today(), 1), label: '明天' }]} />`}>
    <div ref=${root} class="ts-body">
      <div class="ts-card">${SLOTS.map(([k, max, name, tip], i) => { const l = [big, mid, small][i]; return html`<section key=${k} class=${'is-' + k}><header><b>${max}</b><span>${name}<small>${tip}</small></span></header><div data-list=${k}>${l.map((t) => html`<${Slot} key=${t.id} t=${t} day=${day} on=${id === t.id} open=${open} out=${() => put(t.id, null)} />`)}${l.length < max && html`<button type="button" class="ts-slot is-free" disabled=${!pool.length} onClick=${(e) => choose(e, k)}><${Icon} n="plus" />${l.length ? '再放一件' : k === 'big' ? '今天最重要的是哪一件' : '放一件'}</button>`}</div></section>`; })}
        <footer>${n.length ? html`<span>做完 <b>${doneN}</b>／${n.length}</span><i style=${{ '--p': n.length ? doneN / n.length : 0 }} />` : html`<span>還沒有挑</span>`}<span class="sp" />${day === today() && html`<${Btn} size="s" kind=${n.length ? 'soft' : 'primary'} icon="magic-wand" disabled=${!pool.length && !n.length} onClick=${auto}>${n.length ? '重新幫我挑' : '幫我挑'}</${Btn}>`}</footer>
      </div>
      <section class="ts-g ts-pool"><header><h2>還沒排進來的</h2><small>${pool.length}</small></header><${AddLine} small placeholder="想到別的就加在這裡" /><div data-list="pool" class="ts-pool-l">${shown.map((t) => html`<${Loose} key=${t.id} t=${t} open=${open} put=${put} />`)}</div>${pool.length > 8 && !more && html`<${Btn} kind="plain" size="s" onClick=${() => setMore(true)}>看全部 ${pool.length} 件</${Btn}>`}${!pool.length && html`<${Empty} small title="都排進來了" />`}</section>
    </div>
  </${Page}>`;
}
function Slot({ t, day, on, open, out }) { const done = !isTaskOpen(t) || wasDoneOn(t, day), p = usePress((at) => menu(at, taskMenu(t, { extra: [{ label: '從卡片拿下來', icon: 'x', run: out }] }), { title: titleOf(t) }), (e) => { if (!e.target.closest('button')) open(t); }); return html`<div class=${cx('ts-slot', done && 'is-done', on && 'is-on')} data-id=${t.id} tabindex="0" ...${p} onKeyDown=${(e) => { if (e.target !== e.currentTarget) return; if (e.key === 'Enter') open(t); else if (e.key === ' ') { e.preventDefault(); finish(t, !done); } }}><${Check} on=${done} label=${titleOf(t)} onChange=${(v) => finish(t, v)} /><span>${titleOf(t)}</span>${t.estimate && html`<small>${fmtDuration(t.estimate)}</small>`}<${IconBtn} n="x" size="s" label="從卡片拿下來" onClick=${out} /></div>`; }
function Loose({ t, open, put }) { const p = usePress((at) => menu(at, taskMenu(t), { title: titleOf(t) }), (e) => { if (!e.target.closest('button')) open(t); }); return html`<div class="ts-loose" data-id=${t.id} tabindex="0" ...${p}><span>${titleOf(t)}</span>${t.estimate && html`<small>${fmtDuration(t.estimate)}</small>`}<span class="ts-135-b" role="group" aria-label="放進哪一格">${[['big', '1', '一件大事'], ['mid', '3', '三件中等的'], ['small', '5', '五件小事']].map(([k, l, name]) => html`<button type="button" key=${k} aria-label=${`放進「${name}」`} title=${`放進「${name}」`} onClick=${() => put(t.id, k)}>${l}</button>`)}</span></div>`; }
