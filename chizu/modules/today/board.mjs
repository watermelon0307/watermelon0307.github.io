// 首頁的小工具格子：每一列一定排滿、同一列一樣高。版面（平日、晨間、工作…）各自記住放了哪些、多大。
import { html, useRef } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { widgets, widgetList, modules, moduleList, regSig, GROUPS } from '../../core/registry.mjs';
import { Btn, IconBtn, Icon, Guard, Skeleton, Row, List, Search, Seg, Empty, sheet, useSort, moveIn, useAsync, cx, toast, loadCSS } from '../../core/ui.mjs';
import { shortId } from '../../core/id.mjs';
import { useState } from '../../core/lib.mjs';

const D = (o) => o.map(([id, size]) => ({ id: 'today.' + id, size }));
export const PRESETS = [
  { id: 'day', name: '平日', icon: 'sun', items: D([['tasks', 'm'], ['schedule', 'm'], ['week', 'l'], ['notes', 'm'], ['habits', 'm'], ['inbox', 's'], ['focus', 's'], ['projects', 's']]) },
  { id: 'morning', name: '晨間', icon: 'sun-horizon', items: D([['schedule', 'm'], ['tasks', 'm'], ['habits', 'm'], ['focus', 'm']]) },
  { id: 'work', name: '工作', icon: 'briefcase', items: D([['tasks', 'm'], ['projects', 'm'], ['schedule', 'm'], ['inbox', 'm'], ['notes', 'm'], ['focus', 'm']]) },
  { id: 'study', name: '學習', icon: 'student', items: D([['focus', 'm'], ['tasks', 'm'], ['notes', 'm'], ['schedule', 'm'], ['habits', 'l']]) },
  { id: 'night', name: '睡前', icon: 'moon', items: D([['done', 'm'], ['tomorrow', 'm'], ['habits', 'm'], ['inbox', 'm']]) }
];
export const layouts = () => settings.get('today.layouts', PRESETS);
// 依時間自動換（要自己打開）
const byClock = (d = new Date()) => { const h = d.getHours() + d.getMinutes() / 60, wk = d.getDay() % 6 !== 0; return h >= 21.5 || h < 4 ? 'night' : h < 9 ? 'morning' : wk && h < 18 ? 'work' : 'day'; };
export const currentLayout = () => { const L = layouts(), auto = settings.get('today.auto', false) && byClock(), id = auto || settings.get('today.layout', 'day'); return L.find((x) => x.id === id) || L[0]; };
export const saveLayout = (id, patch) => settings.set('today.layouts', layouts().map((l) => (l.id === id ? { ...l, ...(typeof patch === 'function' ? patch(l) : patch) } : l)));
export const newLayout = (name) => { const id = shortId(6), cur = currentLayout(); settings.set('today.layouts', [...layouts(), { id, name, icon: 'squares-four', items: cur.items.map((i) => ({ ...i })) }]); settings.set('today.layout', id); return id; };

const UNIT = { narrow: { cols: 2, s: 1, m: 2, l: 2 }, mid: { cols: 4, s: 2, m: 2, l: 4 }, wide: { cols: 6, s: 2, m: 3, l: 6 } };
export function arrange(items, size) {
  const u = UNIT[size], out = []; let row = [], sum = 0;
  const close = () => { for (let i = 0, left = u.cols - sum; left > 0 && row.length; i = (i + 1) % row.length, left--) row[i].span++; out.push(...row); row = []; sum = 0; };
  for (const it of items) { const w = u[it.size] || u.m; if (sum + w > u.cols) close(); row.push({ ...it, span: w }); sum += w; if (sum === u.cols) close(); }
  close(); return out;
}

const loaded = new Map();
function Widget({ it, edit, layout }) {
  const w = widgets.get(it.id), [V, err, again] = useAsync(async () => { if (!w) return null; if (!loaded.has(it.id)) { const mod = modules.get(w.module), [m] = await Promise.all([w.load(), mod?.base && !mod.noStyle && mod.id !== 'today' && loadCSS(new URL('./style.css', mod.base).href)]); loaded.set(it.id, m.default || m); } return { V: loaded.get(it.id) }; }, [it.id, !!w]);
  const C = loaded.get(it.id) || V?.V, up = (patch) => saveLayout(layout.id, (l) => ({ items: l.items.map((x) => (x.id === it.id ? { ...x, ...patch } : x)) }));
  if (!w) return edit ? html`<div class="td-w is-gone"><p class="cz-dim">這個小工具目前關著。</p>${edit && html`<${Tools} it=${it} layout=${layout} up=${up} />`}</div>` : null;
  return html`<div class="td-w" data-id=${it.id} style=${{ '--span': it.span }}><div class="td-c" inert=${edit ? true : undefined}>${err ? html`<${Empty} small icon="warning-circle" title="這一塊沒有載入成功" action=${html`<${Btn} size="s" onClick=${again}>再試一次</${Btn}>`} />` : C ? html`<${Guard} name=${w.title}><${C} size=${it.size} cfg=${it.cfg || {}} setCfg=${(cfg) => up({ cfg: { ...it.cfg, ...cfg } })} edit=${edit} title=${w.title} /></${Guard}>` : html`<div class="td-b"><${Skeleton} lines=${3} /></div>`}</div>${edit && html`<${Tools} it=${it} w=${w} layout=${layout} up=${up} />`}</div>`;
}
const NAMES = { s: '小', m: '中', l: '大' };
function Tools({ it, w, layout, up }) {
  return html`<div class="td-tools" data-nodrag><span class="td-tools-n"><${Icon} n="dots-six-vertical" />${w?.title || '小工具'}</span>${w?.sizes?.length > 1 && html`<${Seg} size="s" label="大小" value=${it.size} onChange=${(size) => up({ size })} options=${w.sizes.map((v) => ({ v, label: NAMES[v] }))} />`}<${IconBtn} n="x" size="s" label=${`拿掉「${w?.title || '小工具'}」`} onClick=${() => { const before = layout.items; saveLayout(layout.id, (l) => ({ items: l.items.filter((x) => x.id !== it.id) })); toast(`已拿掉「${w?.title || '小工具'}」`, { action: { label: '放回去', run: () => saveLayout(layout.id, { items: before }) } }); }} /></div>`;
}
export function Board({ layout, size, edit }) {
  regSig.value; const r = useRef(), items = arrange(layout.items.filter((i) => edit || widgetList().some((w) => w.id === i.id)), size);
  useSort(r, { disabled: !edit, onSort: ({ id, index }) => saveLayout(layout.id, (l) => ({ items: moveIn(l.items, id, index) })) });
  return html`<div class=${cx('td-board', edit && 'is-edit')} data-list="board" data-axis="grid" style=${{ '--cols': UNIT[size].cols }} ref=${r}>${items.map((it) => html`<${Widget} key=${it.id} it=${it} edit=${edit} layout=${layout} />`)}${!items.length && html`<div class="td-none"><${Empty} icon="squares-four" title="這個版面還沒有小工具" text="加幾個你每天都會看的。" action=${html`<${Btn} icon="plus" onClick=${() => addWidget(layout.id)}>加小工具</${Btn}>`} /></div>`}</div>`;
}
export const addWidget = (layoutId) => sheet(({ close }) => html`<${Gallery} layoutId=${layoutId} close=${close} />`, { title: '加小工具', sub: '點一下就放到首頁', icon: 'squares-four', size: 'm' });
function Gallery({ layoutId }) {
  const [q, set] = useState(''), l = layouts().find((x) => x.id === layoutId), has = new Set(l.items.map((i) => i.id)), hit = (w) => !q || [w.title, w.desc, modules.get(w.module)?.name].join(' ').toLowerCase().includes(q.trim().toLowerCase());
  const list = widgetList().filter(hit), order = moduleList().map((m) => m.id), by = new Map(); for (const w of list) by.set(w.module, [...(by.get(w.module) || []), w]);
  const toggle = (w) => saveLayout(layoutId, (x) => ({ items: has.has(w.id) ? x.items.filter((i) => i.id !== w.id) : [...x.items, { id: w.id, size: w.sizes.includes('m') ? 'm' : w.sizes[0] }] }));
  return html`<div class="td-gal"><${Search} value=${q} onInput=${set} placeholder="找小工具" />${[...by].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0])).map(([id, ws]) => html`<section key=${id}><h4>${modules.get(id)?.name}</h4><${List}>${ws.map((w) => html`<${Row} key=${w.id} icon=${w.icon} title=${w.title} sub=${w.desc} onClick=${() => toggle(w)} end=${html`<span class="cz-side">${has.has(w.id) ? '已放上' : ''}</span><${IconBtn} n=${has.has(w.id) ? 'minus' : 'plus'} label=${has.has(w.id) ? '拿掉' : '放上'} onClick=${() => toggle(w)} />`} />`)}</${List}></section>`)}${!list.length && html`<${Empty} small title="沒有找到" />`}</div>`;
}
export { GROUPS };
