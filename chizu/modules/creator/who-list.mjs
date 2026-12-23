// 角色的清單：一格一張立繪。作品裡的角色和全部角色用同一個。
import { html, useMemo, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { foldReady, has } from '../../core/find.mjs';
import { Btn, Empty, Icon, Page, Search, Select } from '../../core/ui.mjs';
import { inWork, people, roleName, works } from './data.mjs';
import { Portrait } from './portrait.mjs';

export function CastGrid({ list, onAdd }) {
  return html`<div class="cr-grid">${list.map((p) => html`<a key=${p.id} href=${'#/creator/who/' + p.id}><${Portrait} p=${p} crop="bust" /><b>${p.title}</b><small>${[roleName(p.role), p.job].filter(Boolean).join('・') || p.line || ' '}</small></a>`)}${onAdd && html`<button type="button" class="cr-plus" onClick=${onAdd}><span><${Icon} n="plus" size=${26} /></span><b>加角色</b></button>`}</div>`;
}
export function Everyone() {
  const pane = usePane(), [q, setQ] = useState(''), [w, setW] = useState(''), all = people.all(), ready = foldReady(), books = works();
  const list = useMemo(() => inWork(all, w).filter((p) => has([p.title, p.reading, p.line, p.job, ...(p.aliases || []), ...(p.traits || [])], q)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [all, q, w, ready]);
  const add = async () => { const p = await (await import('./who-edit.mjs')).addWho({ workId: w || books[0]?.id }); if (p) pane.go('#/creator/who/' + p.id); };
  return html`<${Page} title="角色" note=${all.length || ''} back=${() => pane.go('#/creator', { replace: true })} actions=${html`<${Btn} icon="plus" onClick=${add}>加角色</${Btn}>`} more=${[{ label: '用表格看', icon: 'table', run: () => pane.go(people.table()) }]} class="cr cr-home">
    ${all.length > 5 && html`<div class="cr-find"><${Search} value=${q} onInput=${setQ} placeholder="名字、身分、性格" />${books.length > 1 && html`<${Select} label="作品" value=${w} onChange=${setW} options=${[{ v: '', label: '全部作品' }, ...books.map((x) => ({ v: x.id, label: x.title }))]} />`}</div>`}
    ${list.length ? html`<${CastGrid} list=${list} />` : html`<${Empty} icon="user-round" title=${all.length ? '沒有符合的角色' : '還沒有角色'} text=${all.length ? '換個字找找看。' : '先取一個名字，其他想到再補。'} action=${!all.length && html`<${Btn} kind="primary" icon="plus" onClick=${add}>加角色</${Btn}>`} />`}</${Page}>`;
}
