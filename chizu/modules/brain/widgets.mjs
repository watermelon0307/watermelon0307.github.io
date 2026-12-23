// 首頁的小工具：好久沒看的筆記、最近在想什麼、存起來的搜尋。
import { html, useEffect, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { iconOf, routeOf, titleOf } from '../../core/registry.mjs';
import { find } from '../../core/search.mjs';
import { savedSearches } from '../../core/search/saved.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { Icon, Select, loadCSS } from '../../core/ui.mjs';
import { Box } from '../today/widgets.mjs';
import { useTopics } from './data.mjs';
import { todayRecall } from './recall.mjs';
loadCSS(new URL('./style.css', import.meta.url).href);

export function Again({ size }) {
  const list = todayRecall().slice(0, size === 's' ? 1 : 3); if (!list.length) return html`<${Box} title="再看一眼" to="#/brain/recall"><p class="td-quiet">今天沒有要重溫的。</p></${Box}>`;
  return html`<${Box} title="再看一眼" to="#/brain/recall"><ul class="br-wl">${list.map(({ o }) => html`<li key=${o.id}><a href=${routeOf(o)}><b>${titleOf(o)}</b><small>${size === 's' ? fmtAgo(o.updatedAt) : o.excerpt || fmtAgo(o.updatedAt)}</small></a></li>`)}</ul></${Box}>`;
}
export function Lately({ size }) {
  const t = useTopics(), list = (t.themes || []).slice(0, size === 's' ? 3 : 5);
  return html`<${Box} title="最近在想" to="#/brain">${list.length ? html`<ul class="br-wl is-words">${list.map((x) => html`<li key=${x.word}><a href="#/brain"><b>${x.word}</b><small>${x.now.length} 則</small></a></li>`)}</ul>` : html`<p class="td-quiet">${t.ready ? '還看不出重複的主題。' : '正在看…'}</p>`}</${Box}>`;
}
export function Saved({ size, cfg = {}, setCfg, edit }) {
  const all = savedSearches(), it = all.find((x) => x.id === cfg.id) || all[0], [list, setList] = useState(null), n = store.all('note').length + store.all('task').length;
  useEffect(() => { let on = true; if (it) find(it.text, { off: it.off, limit: 8 }).then((r) => { if (on) setList([...r.best, ...r.near].map((x) => x.id)); }).catch(() => on && setList([])); return () => { on = false; }; }, [it?.id, n]);
  if (!it) return html`<${Box} title="存起來的搜尋"><p class="td-quiet">在搜尋列找東西時按書籤，就能放在這裡。</p></${Box}>`;
  const shown = (list || []).map((id) => store.peek(id)).filter(Boolean).slice(0, size === 'l' ? 8 : 4);
  return html`<${Box} title=${it.text}>${edit && all.length > 1 && html`<${Select} label="哪一個搜尋" size="s" value=${it.id} options=${all.map((x) => ({ v: x.id, label: x.text }))} onChange=${(id) => setCfg({ ...cfg, id })} />`}${shown.length ? html`<ul class="br-wl">${shown.map((o) => html`<li key=${o.id}><a href=${routeOf(o)}><b><${Icon} n=${iconOf(o)} size=${16} />${titleOf(o)}</b><small>${fmtAgo(o.updatedAt)}</small></a></li>`)}</ul>` : html`<p class="td-quiet">${list ? '現在沒有符合的。' : '正在找…'}</p>`}</${Box}>`;
}
