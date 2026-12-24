// 垃圾桶：照刪掉的日子排，放回去或永久刪除。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf, iconOf, kindInfo, routeOf } from '../../core/registry.mjs';
import { fmtRelDay, dateOf, timeOf } from '../../core/time.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Btn, IconBtn, Icon, Chip, Search, Empty, cx, toast, confirm, sheet, useMore } from '../../core/ui.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { dead, batches, daysLeft, days, purge } from './data.mjs';

export default function Trash() {
  const pane = usePane(), all = dead(), [q, setQ] = useState(''), [kind, setKind] = useState(null), [open, setOpen] = useState({}), ks = [...new Set(all.map((o) => o.kind))], s = q.trim().toLowerCase(), hit = all.filter((o) => (!kind || o.kind === kind) && (!s || (o.secret ? titleOf(o) : `${titleOf(o)} ${kindInfo(o.kind).text(o)}`).toLowerCase().includes(s))), gs = batches(hit), [n, more] = useMore(gs.length, 60), d = days(); let day = '';
  const back = (l) => { store.restore(l.map((o) => o.id), { label: '從垃圾桶放回' }); toast(l.length > 1 ? `${l.length} 樣放回去了` : `「${titleOf(l[0])}」放回去了`, { icon: 'undo-2', ...(l.length === 1 && routeOf(l[0]) && { action: { label: '去看看', run: () => pane.go(routeOf(l[0])) } }) }); };
  const kill = async (l) => { if (await confirm({ title: l.length > 1 ? `永久刪除 ${l.length} 樣？` : `永久刪除「${titleOf(l[0])}」？`, text: '之前的版本也會一起刪掉，救不回來。', ok: '永久刪除', danger: true })) { const c = await purge(l.map((o) => o.id)); toast(`永久刪除了 ${c} 樣`, { icon: 'trash' }); } };
  const row = (o, sub) => html`<div class=${cx('tr-row', sub && 'is-sub')} key=${o.id}><button type="button" class="tr-m" onClick=${() => look(o, () => back([o]))}><${Icon} n=${iconOf(o)} /><span><b>${titleOf(o)}</b><small>${kindInfo(o.kind).name}${d && daysLeft(o) <= 7 ? `・再 ${daysLeft(o)} 天就清掉` : ''}</small></span></button><${Btn} size="s" onClick=${() => back([o])}>放回去</${Btn}><${IconBtn} n="x" size="s" label=${`永久刪除「${titleOf(o)}」`} onClick=${() => kill([o])} /></div>`;
  return html`<${Page} title="垃圾桶" sub=${all.length ? (d ? `放 ${d} 天，之後自動清掉` : '不會自動清掉') : ''} actions=${all.length > 0 && html`<${Btn} icon="trash" onClick=${() => kill(hit)}>${hit.length < all.length ? '清掉這些' : '清空'}</${Btn}>`} more=${() => [{ label: '多久後自動清掉', icon: 'timer', sub: [[7, '7 天'], [30, '30 天'], [90, '90 天'], [0, '不要自動清']].map(([v, label]) => ({ label, checked: d === v, run: () => settings.set('trash.days', v) })) }]} tabs=${all.length > 6 && html`<${Search} placeholder="在垃圾桶裡找" value=${q} onInput=${setQ} />`}>
    ${ks.length > 1 && html`<div class="cz-chips tr-k">${[null, ...ks].map((k) => html`<${Chip} key=${k || 'all'} on=${kind === k} onClick=${() => setKind(k)}>${k ? kindInfo(k).name : '全部'}</${Chip}>`)}</div>`}
    ${!all.length ? html`<${Empty} art=${html`<${Chizu} pose="sleep" mood="sleep" size=${130} />`} title="垃圾桶是空的" text=${d ? `刪掉的東西會先放在這裡 ${d} 天。` : '刪掉的東西會先放在這裡。'} />` : !hit.length ? html`<p class="cz-dim">沒有找到。</p>` : gs.slice(0, n).map((g) => { const dd = fmtRelDay(dateOf(g.at)), h = dd !== day && html`<h2 class="tr-d">${dd}</h2>`; day = dd; const on = open[g.key]; return html`${h}${g.list.length < 3 ? g.list.map((o) => row(o)) : html`<div class="tr-row" key=${g.key}><button type="button" class="tr-m" aria-expanded=${!!on} onClick=${() => setOpen((x) => ({ ...x, [g.key]: !on }))}><${Icon} n=${on ? 'caret-down' : 'caret-right'} /><span><b>${titleOf(g.list[0])}，還有 ${g.list.length - 1} 樣</b><small>${timeOf(g.at)} 一起刪的</small></span></button><${Btn} size="s" onClick=${() => back(g.list)}>全部放回去</${Btn}><${IconBtn} n="x" size="s" label=${`永久刪除這 ${g.list.length} 樣`} onClick=${() => kill(g.list)} /></div>${on && g.list.map((o) => row(o, true))}`}`; })}${more}
  </${Page}>`;
}
// 先看一眼是不是要找的那個
const look = (o, back) => sheet(({ close }) => { const t = o.secret ? '這一篇上了密碼，放回去之後輸入密碼才看得到。' : kindInfo(o.kind).text(o).replace(titleOf(o), '').trim(); return html`<div class="tr-look"><small>${kindInfo(o.kind).name}・${fmtRelDay(dateOf(o.deletedAt))} ${timeOf(o.deletedAt)}刪的</small><p>${t ? t.slice(0, 1200) + (t.length > 1200 ? '…' : '') : '沒有其他內容。'}</p><${Btn} kind="primary" block icon="undo-2" onClick=${() => { close(); back(); }}>放回去</${Btn}></div>`; }, { title: titleOf(o), size: 's', center: true });
