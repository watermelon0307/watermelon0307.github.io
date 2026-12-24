// 今日頁的小工具：盯著一個專案，下一步直接打勾。
import { html } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { today } from '../../core/time.mjs';
import { Btn, Select } from '../../core/ui.mjs';
import { Box } from '../today/widgets.mjs';
import { nextOf, progressOf, leftText } from './data.mjs';
import { StageBar, NextLine } from './parts.mjs';

export function one({ size, cfg, setCfg, edit }) {
  const pane = usePane(), all = store.all('project', { archived: false }).filter((p) => (p.status || 'active') === 'active'), p = all.find((x) => x.id === cfg?.id) || all.slice().sort((a, b) => (a.due || '9').localeCompare(b.due || '9'))[0];
  if (!p) return html`<${Box} title="下一步" to="#/projects"><p class="td-quiet">還沒有進行中的專案。</p><${Btn} size="s" onClick=${() => pane.go('#/projects?new=')}>開新專案</${Btn}></${Box}>`;
  const r = progressOf(p), l = nextOf(p).slice(0, { s: 1, m: 3, l: 5 }[size]), left = leftText(p);
  return html`<${Box} title=${titleOf(p)} to=${'#/projects/' + p.id}>${edit && all.length > 1 && html`<${Select} size="s" value=${p.id} label="看哪個專案" options=${all.map((x) => ({ v: x.id, label: titleOf(x) }))} onChange=${(id) => setCfg({ id })} />`}<div class="pr-w">${r.total > 0 && html`<div class="pr-prog"><${StageBar} p=${p} /><span><b>${r.done}</b>/${r.total}</span></div>`}${l.map((t) => html`<${NextLine} key=${t.id} p=${p} t=${t} onOpen=${(x) => pane.go(`#/projects/${p.id}/${x.id}`)} />`)}${!l.length && html`<p class="td-quiet">${r.total ? '都做完了。' : '還沒有要做的事。'}</p>`}${left && size !== 's' && html`<small class=${p.due < today() ? 'is-late' : ''}>${left}</small>`}</div></${Box}>`;
}
