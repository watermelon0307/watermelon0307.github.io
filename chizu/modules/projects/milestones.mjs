// 里程碑：一條往下走的路線，看得到今天在哪裡、下一個還差幾件。
import { html, useState } from '../../core/lib.mjs';
import { Icon, Btn, Input, DateField, Empty, Check, cx } from '../../core/ui.mjs';
import { titleOf } from '../../core/registry.mjs';
import { setTaskDone, isTaskOpen } from '../../core/agenda.mjs';
import { today, fmtDate, diffDays } from '../../core/time.mjs';
import { milestonesOf, leftText } from './data.mjs';
import { addTasks } from './templates.mjs';
import { openTask } from './detail.mjs';

export function Milestones({ p, list }) {
  const T = today(), miles = milestonesOf(list), open = list.filter((t) => isTaskOpen(t) && !t.milestone), next = miles.find(isTaskOpen); let from = '', put = false;
  const rows = miles.flatMap((m) => { const left = open.filter((t) => t.due && t.due > from && t.due <= (m.due || '')).length, line = !put && m.due >= T ? ((put = true), [html`<li class="pj-now" key="now"><span>今天</span></li>`]) : []; if (m.due) from = m.due; return [...line, html`<${Mile} key=${m.id} p=${p} m=${m} left=${left} on=${m === next} T=${T} />`]; });
  return html`${miles.length ? html`<ol class="pj-road">${rows}</ol>` : html`<${Empty} small icon="flag" title="還沒有里程碑" text="標出幾個重要的日子，進度會清楚很多。" />`}<${AddMile} p=${p} />`;
}
function Mile({ p, m, left, on, T }) {
  const done = !isTaskOpen(m), late = !done && m.due && m.due < T;
  return html`<li class=${cx('pj-mile', done && 'is-done', on && 'is-next', late && 'is-late')}><${Check} on=${done} label=${`到達「${titleOf(m)}」`} onChange=${(v) => setTaskDone(m.id, v)} /><button type="button" onClick=${() => openTask(p.id, m.id)}><b>${titleOf(m)}</b><span>${m.due ? html`<em>${fmtDate(m.due)}</em>${!done && html`<em class=${late ? 'is-bad' : ''}>${leftText(diffDays(T, m.due))}</em>`}` : html`<em>還沒排日期</em>`}${!done && left > 0 && html`<em>前面還有 ${left} 件</em>`}</span></button></li>`;
}
function AddMile({ p }) {
  const [title, set] = useState(''), [due, setDue] = useState(null), add = () => { if (!title.trim()) return; addTasks(p.id, [{ title, due, milestone: true }]); set(''); setDue(null); };
  return html`<form class="pj-addm" onSubmit=${(e) => { e.preventDefault(); add(); }}><${Icon} n="flag" /><${Input} value=${title} onInput=${set} placeholder="新的里程碑" aria-label="新的里程碑" /><${DateField} value=${due} onChange=${setDue} placeholder="哪一天" /><${Btn} type="submit" disabled=${!title.trim()} onClick=${add}>加上</${Btn}></form>`;
}
