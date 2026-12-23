// 現成的骨架：找得到、看得出各是什麼，點了就到「做之前先看一下」。
import { html, useMemo, useState } from '../../../core/lib.mjs';
import { usePane } from '../../../core/router.mjs';
import { Page, Search, Chip, Empty, Btn } from '../../../core/ui.mjs';
import { has } from '../../../core/find.mjs';
import { GROUPS, TEMPLATES } from '../templates/index.mjs';
import { AppIcon } from './parts.mjs';

export default function Gallery() {
  const pane = usePane(), [q, setQ] = useState(''), [group, setGroup] = useState(''), t = q.trim(), list = useMemo(() => TEMPLATES.filter((x) => (!group || x.group === group || t) && (!t || has([x.name, x.desc, x.words].join(' '), t))), [t, group]), open = (id) => pane.go('#/genesis/make?pick=' + id);
  const groups = GROUPS.map((g) => (Array.isArray(g) ? { id: g[0], name: g[1] } : g)).filter((g) => TEMPLATES.some((x) => x.group === g.id)), shown = group || t ? [{ id: 'all', name: '', list }] : groups.map((g) => ({ ...g, list: list.filter((x) => x.group === g.id) }));
  return html`<${Page} class="ge-gal" title="現成的骨架" note=${`${TEMPLATES.length} 個`} back=${() => pane.go('#/genesis')}>
    <div class="ge-find"><${Search} value=${q} onInput=${setQ} placeholder="想記什麼、管什麼" /><div class="ge-tags" role="group" aria-label="分類"><${Chip} on=${!group && !t} onClick=${() => { setGroup(''); setQ(''); }}>全部</${Chip}>${groups.map((g) => html`<${Chip} key=${g.id} on=${group === g.id && !t} onClick=${() => { setQ(''); setGroup(group === g.id ? '' : g.id); }}>${g.name}</${Chip}>`)}</div></div>
    ${list.length ? shown.filter((g) => g.list.length).map((g) => html`<section key=${g.id}>${g.name && html`<h2>${g.name}</h2>`}<div class="ge-grid">${g.list.map((x) => html`<button type="button" key=${x.id} onClick=${() => open(x.id)}><${AppIcon} icon=${x.icon} color=${x.color} size=${48} /><span><b>${x.name}</b><small>${x.desc}</small></span></button>`)}</div></section>`) : html`<${Empty} icon="search-x" title=${`沒有「${t}」`} text="直接說你想做的，芝芝照你的欄位做一個新的。" action=${html`<${Btn} onClick=${() => pane.go('#/genesis/make?say=' + encodeURIComponent(t))}>做一個「${t}」</${Btn}>`} />`}</${Page}>`;
}
