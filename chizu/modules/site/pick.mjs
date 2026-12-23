// 挑筆記：搜尋、按標籤篩、一次勾好幾則
import { html, useState } from '../../core/lib.mjs';
import { titleOf } from '../../core/registry.mjs';
import { fmtDate } from '../../core/time.mjs';
import { has as found } from '../../core/find.mjs';
import { Btn, Chip, Empty, Icon, Search, sheet, useMore, cx } from '../../core/ui.mjs';
import { publicNotes } from './data.mjs';

export const pickNotes = (site) => sheet(({ close }) => html`<${Pick} site=${site} close=${close} />`, { title: '挑筆記', icon: 'file-text' }).done;
function Pick({ site, close }) {
  const [q, setQ] = useState(''), [tag, setTag] = useState(null), [on, setOn] = useState([]), all = publicNotes().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), has = new Set(site.items.map((x) => x.ref)), count = new Map();
  for (const n of all) for (const t of n.tags || []) count.set(t, (count.get(t) || 0) + 1);
  const tags = [...count].sort((a, b) => b[1] - a[1]).slice(0, 12).map((x) => x[0]), list = all.filter((n) => (!tag || (n.tags || []).includes(tag)) && found([titleOf(n), n.excerpt, ...(n.tags || [])], q)), can = list.filter((n) => !has.has(n.id)), full = can.length > 0 && can.every((n) => on.includes(n.id)), [show, more] = useMore(list.length, 60);
  const flip = (id) => setOn((o) => (o.includes(id) ? o.filter((x) => x !== id) : [...o, id]));
  if (!all.length) return html`<${Empty} icon="file-text" title="還沒有能公開的筆記" text="上了鎖的筆記不會出現在這裡" small />`;
  return html`<div class="si-pick"><${Search} value=${q} onInput=${setQ} placeholder="找筆記" />
    ${tags.length ? html`<div class="si-tags">${tags.map((t) => html`<${Chip} key=${t} on=${tag === t} onClick=${() => setTag(tag === t ? null : t)}>${t}</${Chip}>`)}</div>` : null}
    <div class="si-pl" role="group" aria-label="筆記">${list.slice(0, show).map((n) => { const inside = has.has(n.id), yes = inside || on.includes(n.id); return html`<button type="button" key=${n.id} role="checkbox" aria-checked=${yes} disabled=${inside} class=${cx(yes && 'is-on')} onClick=${() => flip(n.id)}><i><${Icon} n="check" /></i><span><b>${titleOf(n)}</b><small>${inside ? '已經在裡面' : [fmtDate((n.date || n.createdAt).slice(0, 10)), (n.tags || []).slice(0, 3).join('、')].filter(Boolean).join('・')}</small></span></button>`; })}${more}${!list.length && html`<p class="cz-dim">沒有找到</p>`}</div>
    <div class="si-pf">${can.length > 1 ? html`<${Btn} kind="ghost" onClick=${() => setOn(full ? on.filter((id) => !can.some((n) => n.id === id)) : [...new Set([...on, ...can.map((n) => n.id)])])}>${full ? '都不選' : `全選 ${can.length} 則`}</${Btn}>` : html`<span></span>`}<${Btn} kind="primary" disabled=${!on.length} onClick=${() => close(on)}>${on.length ? `放進 ${on.length} 則` : '放進去'}</${Btn}></div></div>`;
}
