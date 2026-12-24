// 專案頁共用的小零件：圖示、階段條、下一步、選單。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf, iconOf } from '../../core/registry.mjs';
import { openSplit } from '../../core/router.mjs';
import { today, addDays, diffDays, fmtRelDay, dateOf, nowISO } from '../../core/time.mjs';
import { isLate } from '../../core/agenda.mjs';
import { Icon, IconBtn, Btn, Check, cx, menu, toast, usePress, pickIcon, pickColor, pickDate, loadCSS, saveTemplate } from '../../core/ui.mjs';
import { finish } from '../tasks/parts.mjs';
import { STATUS, statusOf, progressOf, stagesOf, nextOf, leftText, tasksOf, colsOf, addTask, createProject } from './data.mjs';
import { dropProject } from './tools.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export const tint = (p) => ({ '--c': /^#/.test(p.color || '') ? p.color : `var(--${p.color || 'caramel'})` });
export const Mark = ({ p, size, onClick, label }) => { const s = { ...tint(p), ...(size && { '--sz': size + 'px' }) }; return onClick ? html`<button type="button" class="pr-ic" style=${s} aria-label=${label} title=${label} onClick=${onClick}><${Icon} n=${iconOf(p)} /></button>` : html`<span class="pr-ic" style=${s} aria-hidden="true"><${Icon} n=${iconOf(p)} /></span>`; };

// 每個階段占多少：做完的在最左邊，還沒開始的留底色
export function StageBar({ p, onPick }) {
  const l = stagesOf(p), n = l.reduce((x, c) => x + c.n, 0), order = [...l.filter((c) => c.done), ...l.filter((c) => !c.done).reverse()], first = l.find((c) => !c.done)?.id;
  return html`<div class="pr-bar" role="img" aria-label=${n ? l.map((c) => `${c.name} ${c.n} 件`).join('，') : '還沒有要做的事'}>${order.map((c) => c.n > 0 && c.id !== first && html`<i key=${c.id} title=${`${c.name} ${c.n} 件`} style=${{ flexGrow: c.n, background: `var(--${c.color || 'cheese'})` }} onClick=${onPick && ((e) => { e.stopPropagation(); onPick(c.id); })} />`)}${n > 0 && l.find((c) => c.id === first)?.n > 0 && html`<i key="_" class="is-rest" title=${`${l.find((c) => c.id === first).name} ${l.find((c) => c.id === first).n} 件`} style=${{ flexGrow: l.find((c) => c.id === first).n }} />`}</div>`;
}
/** 下一步：在這裡就能打勾，打了勾換下一件 */
export function NextLine({ p, onOpen, t = nextOf(p)[0] }) {
  if (!t) return null; const day = t.due ? fmtRelDay(t.due) : '';
  return html`<div class="pr-next" key=${t.id}><${Check} on=${false} label=${`完成「${titleOf(t)}」`} onChange=${() => finish(t, true)} /><button type="button" onClick=${(e) => { e.stopPropagation(); onOpen(t); }}>${titleOf(t)}</button>${day && html`<small class=${isLate(t) ? 'is-late' : ''}>${day}</small>`}</div>`;
}
export function setStatus(p, status) {
  if (p.status === status) return; store.update(p.id, { status, doneAt: status === 'done' ? nowISO() : null }, { label: `「${titleOf(p)}」標成${STATUS.find((s) => s.id === status).name}` });
  const n = status === 'done' && p.start ? diffDays(p.start, today()) + 1 : 0; toast(status === 'done' ? `「${titleOf(p)}」完成了${n > 1 ? `，前後 ${n} 天` : ''}` : `「${titleOf(p)}」放到「${STATUS.find((s) => s.id === status).name}」`, { undo: true, icon: status === 'done' ? 'party-popper' : undefined });
}
export const statusItems = (p) => STATUS.map((s) => ({ label: s.name, color: `var(--${s.color})`, checked: s.id === statusOf(p).id, run: () => setStatus(p, s.id) }));
// 再做一次：同樣的步驟、日期照開始日往後推，打過的勾都清掉
export function again(p) {
  const T = today(), from = p.start || tasksOf(p.id).map((t) => t.start || t.due).filter(Boolean).sort()[0], move = (d) => (d && from ? addDays(T, diffDays(from, d)) : null), cols = colsOf(p), first = cols.find((c) => !c.done)?.name;
  return createProject({ title: titleOf(p) + '（再一次）', desc: p.desc, start: T, due: move(p.due), icon: p.icon, color: p.color, columns: structuredClone(cols), tasks: tasksOf(p.id).filter((t) => t.status !== 'cancelled').sort((a, b) => (a.order || 0) - (b.order || 0)).map((t) => ({ title: titleOf(t), due: move(t.due), start: move(t.start), estimate: t.estimate, note: t.note, stage: first })), more: { views: structuredClone(p.views || []), fields: structuredClone(p.fields || []), template: p.template || null } });
}
export function projectMenu(p, { go, here, at = null } = {}) {
  const n = tasksOf(p.id).length, gone = async (all) => { if (here) go('#/projects', { replace: true }); await dropProject(p.id, all); toast(`「${titleOf(p)}」移到垃圾桶${n && !all ? '，待辦還留著' : ''}`, { undo: true, icon: 'trash' }); };
  return [!here && { label: '在旁邊打開', icon: 'columns-2', run: () => openSplit('#/projects/' + p.id) }, { label: '狀態', icon: 'circle-dashed', sub: statusItems(p) }, { label: p.pinned ? '不釘選' : '釘在最前面', icon: 'pin', run: () => store.update(p.id, { pinned: !p.pinned }, { label: p.pinned ? '取消釘選' : '釘選專案', keepTime: true }) }, !here && { label: p.due ? '改期限' : '設期限', icon: 'calendar', run: async () => { const d = await pickDate(at, p.due, { clear: true }); if (d !== undefined) store.update(p.id, { due: d }, { label: '改期限' }); } },
    { label: '換圖示', icon: 'smile', run: async () => { const i = await pickIcon(at, p.icon); if (i !== undefined) store.update(p.id, { icon: i }, { label: '換圖示' }); } }, { label: '換顏色', icon: 'palette', run: async () => { const c = await pickColor(at, p.color); if (c !== undefined) store.update(p.id, { color: c }, { label: '換顏色' }); } },
    { label: '存成模板', icon: 'stamp', run: () => saveTemplate(p) }, { label: '再做一次', icon: 'copy', hint: '同樣的步驟，日期從今天算', run: () => { const x = again(p); toast(`多了「${titleOf(x)}」`, { undo: true, action: { label: '打開', run: () => go('#/projects/' + x.id) } }); } }, '-',
    n ? { label: '刪除', icon: 'trash', danger: true, sub: [{ label: '只刪專案，待辦留著', icon: 'kanban', run: () => gone(false) }, { label: `連同 ${n} 件待辦一起刪`, icon: 'trash', danger: true, run: () => gone(true) }] } : { label: '刪除', icon: 'trash', danger: true, run: () => gone(false) }].filter(Boolean);
}

/** 清單頁的一張卡。整張可以點，下一步直接在上面打勾 */
export function Card({ p, open, go, plan }) {
  const r = progressOf(p), left = leftText(p), [text, set] = useState(''), at = (a) => menu(a, projectMenu(p, { go, at: a }), { title: titleOf(p) }), press = usePress(at, (e) => { if (!e.target.closest('button,input,a,label')) open(p); });
  return html`<article class=${cx('pr-card', p.pinned && 'is-pin')} style=${tint(p)} tabindex="0" aria-label=${titleOf(p)} ...${press} onKeyDown=${(e) => { if (e.target === e.currentTarget && e.key === 'Enter') open(p); }}>
    <header><${Mark} p=${p} /><div><h3>${titleOf(p)}</h3>${left && html`<small class=${p.due < today() ? 'is-late' : ''}>${left}</small>`}</div>${p.pinned && html`<${Icon} n="pin" title="釘選的" />`}<${IconBtn} n="dots-three" size="s" label="更多" onClick=${(e) => at(e.currentTarget)} /></header>
    ${r.total > 0 && html`<div class="pr-prog"><${StageBar} p=${p} /><span><b>${r.done}</b>/${r.total}</span></div>`}
    <footer>${r.total === 0 ? html`<label class="pr-first"><${Icon} n="plus" /><input value=${text} placeholder="第一件要做的事" aria-label=${`在「${titleOf(p)}」加第一件事`} enterkeyhint="done" onInput=${(e) => set(e.target.value)} onKeyDown=${(e) => { if (e.key === 'Enter' && !e.isComposing && text.trim()) { addTask(p, { title: text.trim() }); set(''); } }} /></label><${Btn} size="s" kind="plain" icon="magic-wand" onClick=${() => plan(p)}>幫我排</${Btn}>` : nextOf(p)[0] ? html`<${NextLine} p=${p} onOpen=${(t) => go(`#/projects/${p.id}/${t.id}`)} />` : r.done === r.total ? html`<span class="pr-alldone">都做完了</span><${Btn} size="s" icon="check" onClick=${() => setStatus(p, 'done')}>標成完成</${Btn}>` : html`<span class="pr-alldone">剩下的都在等別人</span>`}${r.late > (isLate(nextOf(p)[0] || {}) ? 1 : 0) && html`<small class="pr-late">過期 ${r.late} 件</small>`}</footer>
  </article>`;
}
/** 沒在進行的：一列就好 */
export function Line({ p, open, go }) {
  const r = progressOf(p), press = usePress((a) => menu(a, projectMenu(p, { go, at: a }), { title: titleOf(p) }), (e) => { if (!e.target.closest('button')) open(p); });
  return html`<div class="pr-line" role="listitem" tabindex="0" ...${press} onKeyDown=${(e) => { if (e.target === e.currentTarget && e.key === 'Enter') open(p); }}><${Mark} p=${p} size=${32} /><b>${titleOf(p)}</b><small>${p.status === 'done' ? (p.doneAt ? `${fmtRelDay(dateOf(p.doneAt))}完成` : `${r.done} 件`) : r.total ? `${r.done}/${r.total}` : ''}</small>${p.status !== 'done' && html`<${Btn} size="s" kind="plain" onClick=${() => setStatus(p, 'active')}>開始做</${Btn}>`}<${IconBtn} n="dots-three" size="s" label="更多" onClick=${(e) => menu(e.currentTarget, projectMenu(p, { go, at: e.currentTarget }), { title: titleOf(p) })} /></div>`;
}
