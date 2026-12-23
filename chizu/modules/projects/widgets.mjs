// 今日頁的小工具：盯著一個專案，做到哪裡、接下來三件。
import { html } from '../../core/lib.mjs';
import { Check, Btn, Select, loadCSS } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { setTaskDone, isTaskOpen, byUrgency } from '../../core/agenda.mjs';
import { fmtRelDay } from '../../core/time.mjs';
import { tasksOf, statsOf, healthOf, needsLook, leftText } from './data.mjs';
import { Track, Health } from './parts.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export function One({ size, cfg = {}, setCfg, edit }) {
  const pane = usePane(), all = store.all('project', { archived: false }).filter((p) => p.status !== 'done'), p = all.find((x) => x.id === cfg.project) || all[0]; if (!p) return html`<div class="pj-w"><p class="pj-quiet">還沒有專案。</p><${Btn} size="s" onClick=${() => pane.go('#/projects/new')}>建立專案</${Btn}></div>`;
  const list = tasksOf(p.id), s = statsOf(p, list), h = healthOf(p, s), next = list.filter((t) => isTaskOpen(t) && !t.milestone).sort(byUrgency).slice(0, size === 's' ? 1 : 3);
  return html`<div class="pj-w">${edit ? html`<${Select} label="哪個專案" value=${p.id} options=${all.map((x) => ({ v: x.id, label: titleOf(x) }))} onChange=${(project) => setCfg({ ...cfg, project })} />` : html`<a class="pj-w-h" href=${'#/projects/' + p.id} onClick=${(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); pane.go('#/projects/' + p.id); }}><b>${titleOf(p)}</b><small>${s.done}/${s.total}</small></a>`}<${Track} s=${s} />${needsLook(h) ? html`<${Health} h=${h} />` : s.left !== null && html`<small class="pj-w-l">${leftText(s.left)}</small>`}${next.map((t) => html`<div class="pj-w-t" key=${t.id}><${Check} on=${false} label=${`完成「${titleOf(t)}」`} onChange=${() => setTaskDone(t.id)} /><span>${titleOf(t)}</span>${t.due && html`<small>${fmtRelDay(t.due)}</small>`}</div>`)}</div>`;
}
