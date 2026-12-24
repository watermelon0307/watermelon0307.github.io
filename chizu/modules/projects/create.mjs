// 開新專案、幫專案排步驟。範本的步驟會照期限排好日期，加進去之前看得到、也能拿掉。
import { html, useState, useRef, useEffect, useMemo } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today, fmtRelDay, fmtDuration } from '../../core/time.mjs';
import { sheet, Icon, Btn, Input, DateField, Check, Spinner, cx, toast, isPhone, pickIcon, pickColor } from '../../core/ui.mjs';
import { TEMPLATES, guessTemplate, schedule, createProject, tasksOf, addTask } from './data.mjs';
import { planFor } from './tools.mjs';
import { aiReady } from '../../ai/agent.mjs';
import { tint } from './parts.mjs';

export const openCreate = (first = {}) => sheet(({ close }) => html`<${Create} close=${close} first=${first} />`, { title: '開新專案', size: 'm', center: true }).done;
function Create({ close, first }) {
  const [title, setTitle] = useState(first.title || ''), [due, setDue] = useState(first.due || null), [tp, setTp] = useState(undefined), [look, setLook] = useState({ icon: first.icon || null, color: first.color || null }), [off, setOff] = useState(() => new Set()), [more, setMore] = useState(false), r = useRef(), guess = guessTemplate(title), id = tp === undefined ? guess?.id : tp, t = TEMPLATES.find((x) => x.id === id);
  useEffect(() => { const k = setTimeout(() => r.current?.focus(), isPhone.peek() ? 260 : 60); return () => clearTimeout(k); }, []); useEffect(() => setOff(new Set()), [id]);
  const steps = useMemo(() => (t ? schedule(t.steps, { due }) : []), [t, due]), icon = look.icon || t?.icon || 'kanban', keep = steps.filter((s, i) => !off.has(i));
  const save = () => { const name = title.trim(); if (!name) { r.current?.focus(); return; } const p = createProject({ title: name, due, template: t?.id, tasks: keep, ...look }); close(p); };
  return html`<div class="pr-new" style=${tint(look)}>
    <div class="pr-new-t"><button type="button" class="pr-ic" style="--sz:48px" aria-label="換圖示" title="換圖示" onClick=${async (e) => { const i = await pickIcon(e.currentTarget, look.icon); if (i !== undefined) setLook((l) => ({ ...l, icon: i })); }}><${Icon} n=${icon} /></button><${Input} inputRef=${r} value=${title} onInput=${setTitle} placeholder="專案名稱，例如：畢業專題" aria-label="專案名稱" onEnter=${save} /><button type="button" class="pr-new-c" aria-label="換顏色" title="換顏色" onClick=${async (e) => { const c = await pickColor(e.currentTarget, look.color); if (c !== undefined) setLook((l) => ({ ...l, color: c })); }}><i /></button></div>
    <div class="pr-new-d"><span>什麼時候要做完</span><${DateField} value=${due} onChange=${setDue} placeholder="還不知道" label="期限" /></div>
    <div class="pr-tps" role="radiogroup" aria-label="從哪裡開始"><button type="button" role="radio" aria-checked=${!t} class=${!t ? 'is-on' : ''} onClick=${() => setTp(null)}><${Icon} n="file" /><span><b>空白</b><small>自己慢慢加</small></span></button>${TEMPLATES.map((x) => html`<button type="button" role="radio" key=${x.id} aria-checked=${x.id === id} class=${x.id === id ? 'is-on' : ''} onClick=${() => setTp(x.id)}><${Icon} n=${x.icon} /><span><b>${x.name}</b><small>${x.desc}</small></span></button>`)}</div>
    ${t && html`<section class="pr-plan"><header><h4>會先放這 ${keep.length} 件事</h4><small>${due ? `排到 ${fmtRelDay(due)}` : '填了期限就會排好日期'}</small></header><${Steps} list=${steps} off=${off} setOff=${setOff} max=${more ? 99 : 5} />${steps.length > 5 && !more && html`<button type="button" class="pr-more" onClick=${() => setMore(true)}>再看 ${steps.length - 5} 件</button>`}</section>`}
    <footer class="pr-foot"><${Btn} kind="primary" disabled=${!title.trim()} onClick=${save}>開這個專案</${Btn}></footer></div>`;
}
const Steps = ({ list, off, setOff, max = 99 }) => html`<ul class="pr-steps">${list.slice(0, max).map((s, i) => html`<li key=${i} class=${off.has(i) ? 'is-off' : ''}><${Check} on=${!off.has(i)} label=${`${off.has(i) ? '加上' : '不要'}「${s.title}」`} onChange=${(v) => setOff((x) => { const n = new Set(x); if (v) n.delete(i); else n.add(i); return n; })} /><span>${s.title}</span><small>${[s.due && fmtRelDay(s.due), s.estimate && fmtDuration(s.estimate)].filter(Boolean).join('　')}</small></li>`)}</ul>`;

/** 幫已經有的專案排步驟：先列出來，勾掉不要的再加 */
export const openPlan = (id) => sheet(({ close }) => html`<${Plan} id=${id} close=${close} />`, { title: '幫我排步驟', sub: titleOf(store.peek(id)), size: 'm', center: true }).done;
function Plan({ id, close }) {
  const p = store.peek(id), [r, setR] = useState(null), [err, setErr] = useState(null), [off, setOff] = useState(() => new Set()), [due, setDue] = useState(p.due), [say, setSay] = useState(''), ai = aiReady('write', 'plan'), [tp, setTp] = useState(p.template || guessTemplate(titleOf(p))?.id || 'any');
  const ask = async () => { setErr(null); setR(null); setOff(new Set()); try { setR(await planFor({ title: titleOf(p), desc: p.desc, start: p.start, due, template: ai ? null : tp, have: tasksOf(id).map(titleOf), context: say && '使用者補充：' + say })); } catch (e) { setErr(e.message); } };
  useEffect(() => { ask(); }, [due, ai ? 0 : tp]); const keep = r?.list.filter((x, i) => !off.has(i)) || [];
  const add = () => { store.tx(`幫「${titleOf(p)}」加 ${keep.length} 件事`, () => { if (due !== p.due) store.update(id, { due }); if (!p.start && due) store.update(id, { start: today() }); keep.forEach((t) => addTask(store.peek(id), t)); }); toast(`加了 ${keep.length} 件事`, { undo: true }); close(keep.length); };
  return html`<div class="pr-new">
    <div class="pr-new-d"><span>什麼時候要做完</span><${DateField} value=${due} onChange=${setDue} placeholder="還不知道" label="期限" /></div>
    ${ai ? html`<div class="pr-say"><${Input} value=${say} onInput=${setSay} placeholder="想補充什麼？例如：週末才有空" aria-label="補充說明" onEnter=${ask} /><${Btn} icon="refresh-cw" disabled=${!r && !err} onClick=${ask}>重想</${Btn}></div>` : html`<div class="cz-chips" role="radiogroup" aria-label="照哪一種來排">${TEMPLATES.map((t) => html`<button type="button" key=${t.id} role="radio" aria-checked=${t.id === tp} class=${cx('cz-chip', t.id === tp && 'is-on')} onClick=${() => setTp(t.id)}>${t.name}</button>`)}</div>`}
    ${err ? html`<p class="cz-note t-bad">${err}</p>` : !r ? html`<p class="pr-wait"><${Spinner} />正在想要怎麼排</p>` : html`<section class=${cx('pr-plan', r.by === 'ai' && 't-ai')}>${r.list.length ? html`<${Steps} list=${r.list} off=${off} setOff=${setOff} />` : html`<p class="cz-dim">想得到的都已經在裡面了。</p>`}</section>`}
    <footer class="pr-foot"><${Btn} kind="primary" disabled=${!keep.length} onClick=${add}>加這 ${keep.length} 件</${Btn}></footer></div>`;
}
