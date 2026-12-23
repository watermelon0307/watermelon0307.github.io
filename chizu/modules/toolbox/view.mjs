// 工具箱：一格一個，點了就用。釘選的和最近用的在最前面，打字就能找。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Search, Icon, IconBtn, Empty, Btn, Spinner, menu, toast, copyText, usePress, cx } from '../../core/ui.mjs';
import { ITEMS, GROUPS, itemOf, findItems, toneOf } from './list.mjs';

const pins = () => settings.get('toolbox.pins', []), recents = () => settings.get('toolbox.recent', []);
export function togglePin(id) { const on = settings.peek('toolbox.pins', []).includes(id); settings.set('toolbox.pins', (l = []) => (on ? l.filter((x) => x !== id) : [...l, id])); toast(on ? '不釘了' : `「${itemOf(id).name}」釘在最前面`, { ms: 1600 }); }
const used = (id) => settings.set('toolbox.recent', (l = []) => [id, ...l.filter((x) => x !== id)].slice(0, 12));
const urlOf = (id) => location.href.replace(/#.*$/, '') + '#/toolbox/' + id;

function Tile({ item, open }) {
  const pinned = pins().includes(item.id), actions = (e) => menu(e, [{ label: pinned ? '取消釘選' : '釘在最前面', icon: pinned ? 'pin-off' : 'pin', run: () => togglePin(item.id) }, { label: '複製網址', icon: 'link', run: async () => { if (await copyText(urlOf(item.id))) toast('網址複製好了'); } }], { title: item.name });
  const press = usePress(actions, () => open(item));
  return html`<button type="button" class="tb-tile" ...${press}><span class=${'t-' + toneOf(item)}><${Icon} n=${item.icon} /></span><b>${item.name}</b>${pinned && html`<i aria-label="釘選中"><${Icon} n="pin" /></i>`}</button>`;
}
function Home({ open }) {
  const [q, setQ] = useState(''), found = q.trim() ? findItems(q) : null, first = [...new Set([...pins(), ...recents()])].map(itemOf).filter(Boolean), size = usePane().size, row = size === 'narrow' ? 4 : size === 'mid' ? 6 : 8;
  const grid = (list) => html`<div class="tb-grid">${list.map((t) => html`<${Tile} key=${t.id} item=${t} open=${open} />`)}</div>`;
  return html`<${Page} title="工具箱" class="tb"><div class="tb-find"><${Search} value=${q} onInput=${setQ} onEnter=${() => found?.[0] && open(found[0])} placeholder="要做什麼？例如：壓縮圖片、QR、字數" /></div>
    ${found ? (found.length ? grid(found) : html`<${Empty} small icon="search" title="沒有這個工具" text="換個說法，或直接問芝芝。" />`) : html`${first.length > 0 && html`<section class="tb-group"><h2>常用</h2>${grid(first.slice(0, Math.max(row, pins().length)))}</section>`}${GROUPS.map((g) => html`<section class="tb-group" key=${g.id}><h2>${g.name}</h2>${grid(ITEMS.filter((t) => t.group === g.id))}</section>`)}`}</${Page}>`;
}

const loaded = new Map();
function Tool({ item, query }) {
  const [bad, setBad] = useState(null), [, tick] = useState(0), View = loaded.get(item.id), pinned = pins().includes(item.id);
  const load = () => { setBad(null); item.load().then((v) => { loaded.set(item.id, v); tick((n) => n + 1); }, (e) => { console.warn('工具沒有載入', item.id, e); setBad(e); }); };
  useEffect(() => { used(item.id); if (!View) load(); }, [item.id]);
  return html`<${Page} class=${cx('tb', item.wide && 'tb-w', item.bare && 'tb-bare')} back title=${item.name} actions=${html`<${IconBtn} n=${pinned ? 'pin-off' : 'pin'} label=${pinned ? '取消釘選' : '釘在最前面'} on=${pinned} onClick=${() => togglePin(item.id)} />`}>${View ? html`<${View} query=${query} />` : bad ? html`<${Empty} icon="plug" title="這個工具沒有載入" text="可能是網路斷了。" action=${html`<${Btn} onClick=${load}>再試一次</${Btn}>`} />` : html`<div class="tb-wait"><${Spinner} /></div>`}</${Page}>`;
}
export default function Toolbox({ path, query }) {
  const pane = usePane(), item = itemOf(path[0]), open = (t) => { if (t.go) { used(t.id); pane.go(t.go); } else pane.go('#/toolbox/' + t.id); };
  useEffect(() => { if (item?.go) pane.go(item.go, { replace: true }); }, [path[0]]);
  if (!path[0]) return html`<${Home} open=${open} />`;
  if (!item) return html`<${Page} title="工具箱" back class="tb"><${Empty} icon="search" title="沒有這個工具" text="網址可能打錯了。" action=${html`<${Btn} onClick=${() => pane.go('#/toolbox')}>看全部的工具</${Btn}>`} /></${Page}>`;
  return item.go ? null : html`<${Tool} key=${item.id} item=${item} query=${query} />`;
}
