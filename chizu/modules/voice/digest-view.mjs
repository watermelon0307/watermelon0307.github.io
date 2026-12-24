// 重點、決定、待辦、約好的時間。聽寫頁和錄音筆共用；待辦先勾好，按一下一起加進去。
// 同一句裡說的準備事項（「…開會，記得帶設計稿」）寫在那件日程後面、跟著它一起加，不另外列成一件沒有日期的待辦。
import { html, useState } from '../../core/lib.mjs';
import { fmtShort } from '../../core/time.mjs';
import { Btn, Check, EditText, IconBtn, cx, loadCSS, toast } from '../../core/ui.mjs';
import { clock } from '../media/logic.mjs';
import { empty, savePlans } from './digest.mjs';
loadCSS(new URL('./digest.css', import.meta.url).href);

const whenOf = (e) => `${fmtShort(e.date)}${e.start ? ' ' + e.start : ''}`;
export function Digest({ value: d, onChange, onTime, from, busy, again, onPlans }) {
  const [off, setOff] = useState([]), at = (x) => onTime && x.t !== undefined && html`<button type="button" class="dg-t num" onClick=${() => onTime(x.t)}>${clock(x.t)}</button>`;
  if (empty(d)) return html`<section class="dg"><p class="dg-none">內容裡沒有找到重點或要做的事。</p></section>`;
  const text = (k, i, label) => html`<${EditText} value=${d[k][i].text} multiline onSave=${(v) => onChange({ ...d, [k]: v.trim() ? d[k].map((x, j) => (j === i ? { ...x, text: v.trim() } : x)) : d[k].filter((_, j) => j !== i) })} placeholder=${label} />`;
  const plans = [...d.tasks.map((x, i) => ({ k: 't' + i, x, kind: 'tasks', i, when: x.due ? fmtShort(x.due) : '', who: x.who })), ...d.events.map((x, i) => ({ k: 'e' + i, x, kind: 'events', i, when: whenOf(x), event: true }))].filter((p) => !p.x.added && !p.x.step), on = plans.filter((p) => !off.includes(p.k)), done = [...d.tasks, ...d.events].filter((x) => x.added).length, prep = (x) => (x.checklist || []).map((c) => c.title).filter(Boolean).join('、');
  const add = async () => { const pick = (kind) => on.filter((p) => p.kind === kind).map((p) => p.x), n = await savePlans({ tasks: pick('tasks'), events: pick('events') }, { from }), mark = (kind) => d[kind].map((x, i) => (on.some((p) => p.kind === kind && p.i === i) ? { ...x, added: true } : x)); toast(`加進去 ${n} 件`, { undo: true }); setOff([]); onChange({ ...d, tasks: mark('tasks'), events: mark('events') }); onPlans?.(); };
  return html`<section class="dg"><header><h2>重點</h2><small class=${d.by === 'ai' ? 'is-ai' : ''}>${d.by === 'ai' ? '由模型整理' : '離線整理'}</small><span class="sp" />${again && html`<${IconBtn} n="rotate-cw" size="s" label="重新整理一次" disabled=${busy} onClick=${again} />`}</header>
    ${d.summary && html`<p class="dg-sum">${d.summary}</p>`}${d.points.length > 0 && html`<ul class="dg-l">${d.points.map((p, i) => html`<li key=${i}>${at(p)}${text('points', i, '重點')}</li>`)}</ul>`}
    ${d.decisions.length > 0 && html`<h3>決定</h3><ul class="dg-l is-done">${d.decisions.map((p, i) => html`<li key=${i}>${at(p)}${text('decisions', i, '決定')}</li>`)}</ul>`}
    ${(plans.length > 0 || done > 0) && html`<h3>要做的事</h3><ul class="dg-p">${plans.map((p) => html`<li key=${p.k} class=${cx(off.includes(p.k) && 'is-off')}><${Check} on=${!off.includes(p.k)} label=${`加入「${p.x.title}」`} onChange=${() => setOff(off.includes(p.k) ? off.filter((k) => k !== p.k) : [...off, p.k])} /><span><${EditText} value=${p.x.title} onSave=${(title) => title && onChange({ ...d, [p.kind]: d[p.kind].map((x, j) => (j === p.i ? { ...x, title } : x)) })} />${(p.when || p.who) && html`<small>${[p.event && '日程', p.when, p.who, prep(p.x) && `準備：${prep(p.x)}`].filter(Boolean).join('，')}</small>`}</span></li>`)}</ul>${plans.length > 0 ? html`<${Btn} icon="plus" disabled=${!on.length} onClick=${add}>加入 ${on.length} 件</${Btn}>` : html`<p class="dg-none">${done} 件都加進去了。</p>`}`}</section>`;
}
