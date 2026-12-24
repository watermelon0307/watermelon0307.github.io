// #/projects/gantt　好幾個專案的任務放在同一張甘特圖上，看誰和誰撞在一起。挑了哪幾個、怎麼看都會記住。
import { html, useMemo } from '../../core/lib.mjs';
import { Page, Chip, Btn, Empty } from '../../core/ui.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf, iconOf } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { DataView, kindSource, defaultView } from '../../views/index.mjs';
import { activeProjects } from './data.mjs';
import { openTask } from './detail.mjs';
import { openCreate } from './create.mjs';

const KEY = 'projects.gantt', save = (patch) => settings.set(KEY, { ...settings.peek(KEY, {}), ...patch });
/** 記下要看哪幾個；全部都看就不記，之後新開的專案也會出現 */
export const chooseGantt = (ids, all = activeProjects()) => save({ ids: ids.length && ids.length < all.length ? ids : [] });

export default function AllGantt() {
  const all = activeProjects(), { ids = [], view } = settings.get(KEY, {}), kept = all.filter((p) => ids.includes(p.id)), shown = kept.length ? kept : all, on = new Set(shown.map((p) => p.id));
  const source = kindSource('task', { key: 'projects-gantt:' + [...on].join(), filter: (t) => on.has(t.projectId) && t.status !== 'cancelled', create: { projectId: shown[0]?.id }, open: (t, how) => openTask(t.projectId, t.id, how) }), base = useMemo(() => defaultView(source, 'gantt', { id: 'projects-gantt', group: 'project' }), []);
  // 全部都亮著時按一個，是「只看這個」；最後一個關掉就回到全部
  const flip = (id) => chooseGantt(on.size === all.length ? [id] : on.has(id) ? shown.filter((p) => p.id !== id).map((p) => p.id) : [...on, id], all);
  return html`<${Page} class="pj-gantt" wide flush title="甘特圖" sub=${all.length ? (on.size === all.length ? '所有進行中的專案' : `${on.size} 個專案`) : ''} back=${() => go('#/projects')}
    tabs=${all.length > 1 && html`<div class="pj-picks" role="group" aria-label="看哪幾個專案"><${Chip} on=${on.size === all.length} onClick=${() => chooseGantt([], all)}>全部</${Chip}>${all.map((p) => html`<${Chip} key=${p.id} icon=${iconOf(p)} on=${on.size < all.length && on.has(p.id)} onClick=${() => flip(p.id)}>${titleOf(p)}</${Chip}>`)}</div>`}>
    ${all.length ? html`<${DataView} source=${source} view=${{ ...base, ...view }} onView=${(patch) => save({ view: { ...settings.peek(KEY, {}).view, ...patch } })} />` : html`<${Empty} icon="chart-gantt" title="沒有進行中的專案" action=${html`<${Btn} onClick=${() => openCreate()}>建立專案</${Btn}>`} />`}</${Page}>`;
}
