// 編輯首頁：換一套佈局、勾選要放的小工具、依時段切換。卡片本身的拖曳和大小在 board.mjs。
import { drawers } from './drawers.mjs';
import { html, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { widgets, widgetList, modules, moduleList } from '../../core/registry.mjs';
import { Btn, IconBtn, Icon, Row, List, Search, Seg, Empty, Field, Toggle, Select, TimeField, sheet, menu, prompt, toast, usePress, cx } from '../../core/ui.mjs';
import { keysAble, keysOn, flipKey } from './ask.mjs';
import { layouts, currentLayout, saveLayout, useLayout, newLayout, dropLayout, PRESETS, arrange, clockPlan, byClock } from './layout.mjs';

const first = (w) => ({ id: w.id, size: w.sizes?.includes('m') ? 'm' : w.sizes?.[0] || 'm' });
export const flip = (id, w) => saveLayout(id, (l) => ({ items: l.items.some((i) => i.id === w.id) ? l.items.filter((i) => i.id !== w.id) : [...l.items, first(w)] }));

// 一套佈局的縮圖：照真的排法畫
export function Mini({ items }) { return html`<span class="td-mini" aria-hidden="true">${arrange(items.filter((i) => widgets.has(i.id)).slice(0, 9), 6).map((i) => html`<i key=${i.id} class=${'z-' + i.size} style=${{ '--span': i.span }} />`)}</span>`; }

const rename = async (l) => { const n = await prompt({ title: '改名', value: l.name }); if (n?.trim()) saveLayout(l.id, { name: n.trim() }); };
export async function addLayout() { const n = await prompt({ title: '新佈局', placeholder: '例如：週末', text: '先複製現在這一套，再慢慢改。', ok: '建立' }); if (n?.trim()) newLayout(n.trim()); }
export function layoutMenu(at, l) {
  const base = PRESETS.find((p) => p.id === l.id), same = base && JSON.stringify(base.items) === JSON.stringify(l.items);
  return menu(at, [{ label: '改名', icon: 'pencil-simple', run: () => rename(l) }, { label: '複製一份', icon: 'copy', run: () => { newLayout(l.name + ' 2', l); } }, base && { label: '恢復預設', icon: 'arrow-counter-clockwise', disabled: same, run: () => { const items = l.items; saveLayout(l.id, { items: base.items }); toast('恢復預設了', { action: { label: '復原', run: () => saveLayout(l.id, { items }) } }); } },
    layouts().length > 1 && '-', layouts().length > 1 && { label: '刪除', icon: 'trash', danger: true, run: () => { const back = dropLayout(l.id); toast(`刪除「${l.name}」`, { icon: 'trash', action: { label: '復原', run: back } }); } }].filter(Boolean), { title: l.name });
}
function Thumb({ l, on, clock }) {
  const press = usePress((at) => layoutMenu(at, l), () => useLayout(l.id));
  return html`<button type="button" class=${cx('td-th', on && 'is-on')} aria-pressed=${on} ...${press}><${Mini} items=${l.items} /><span>${clock && html`<${Icon} n="clock" />`}${l.name}</span></button>`;
}
const TABS = [{ v: 'items', label: '小工具' }, { v: 'layouts', label: '佈局' }, { v: 'more', label: '設定' }];
export function EditPanel({ layout }) {
  const [tab, set] = useState('items'), all = widgetList(), has = new Set(layout.items.map((i) => i.id)), auto = settings.get('today.auto', false), order = moduleList().map((m) => m.id), rank = (w) => order.indexOf(w.module), brief = [...all].sort((a, b) => has.has(b.id) - has.has(a.id) || rank(a) - rank(b)).slice(0, Math.max(14, has.size + 4)), more = PRESETS.filter((p) => !layouts().some((l) => l.id === p.id)), keys = keysOn().map((q) => q.id);
  const chip = (id, label, on, run, tip) => html`<button type="button" key=${id} class=${cx('cz-chip', on && 'is-on')} aria-pressed=${on} title=${tip} onClick=${run}><${Icon} n=${on ? 'check' : 'plus'} />${label}</button>`;
  return html`<section class="td-panel"><header><${Seg} size="s" label="編輯什麼" value=${tab} options=${TABS} onChange=${set} /><span class="sp" />${tab === 'items' ? html`<${Btn} size="s" kind="plain" onClick=${() => openGallery(layout.id)}>全部 ${all.length} 個</${Btn}>` : tab === 'layouts' && html`<${IconBtn} n="dots-three" size="s" label=${`「${layout.name}」的更多`} onClick=${(e) => layoutMenu(e.currentTarget, layout)} />`}</header>
    ${tab === 'items' && html`<div class="cz-chips td-pick">${brief.map((w) => chip(w.id, w.title, has.has(w.id), () => flip(layout.id, w), w.desc))}</div>`}
    ${tab === 'layouts' && html`<div class="td-ths" role="group" aria-label="佈局">${layouts().map((l) => html`<${Thumb} key=${l.id} l=${l} on=${l.id === layout.id} clock=${auto && l.id === layout.id} />`)}<button type="button" class="td-th is-new" onClick=${(e) => (more.length ? menu(e.currentTarget, [{ label: '複製現在這一套', icon: 'copy', run: addLayout }, { head: '範本' }, ...more.map((p) => ({ label: p.name, icon: p.icon, run: () => { settings.set('today.layouts', [...layouts(), p]); useLayout(p.id); } }))]) : addLayout())}><span class="td-mini"><${Icon} n="plus" /></span><span>新增</span></button></div>
      <${Field} row label="依時段切換">${auto && html`<${Btn} size="s" kind="plain" onClick=${openClock}>時段</${Btn}>`}<${Toggle} on=${auto} label="依時段切換" onChange=${(v) => { settings.set('today.auto', v || undefined); if (v && !settings.peek('today.clock')) openClock(); }} /></${Field}>`}
    ${tab === 'more' && html`<${Field} label="輸入卡下面的按鈕"><div class="cz-chips td-pick">${keysAble().map((q) => chip(q.id, q.act, keys.includes(q.id), () => flipKey(q.id)))}</div></${Field}><${Field} row label="還沒有內容的小工具"><${Select} size="s" label="還沒有內容的小工具" value=${settings.get('today.blank', 'line')} options=${[{ v: 'line', label: '收成一行' }, { v: 'hide', label: '不顯示' }, { v: 'show', label: '照樣放一張卡' }]} onChange=${(v) => settings.set('today.blank', v === 'line' ? undefined : v)} /></${Field}>`}</section>`;
}

export const openClock = () => sheet(() => html`<${Clock} />`, { title: '依時段切換', sub: '到了時間就換成那一套', icon: 'clock', size: 'm' });
function Clock() {
  const plan = clockPlan(), put = (n) => settings.set('today.clock', n.slice().sort((a, b) => a.at.localeCompare(b.at))), set = (i, p) => put(plan.map((c, k) => (k === i ? { ...c, ...p } : c))), now = layouts().find((l) => l.id === byClock());
  return html`<div class="td-clock">${plan.map((c, i) => html`<div key=${c.at + c.id + i}><${TimeField} size="s" clear=${false} value=${c.at} label="開始時間" onChange=${(at) => set(i, { at })} /><${Select} size="s" label="哪幾天" value=${c.days || 'all'} options=${[{ v: 'all', label: '每天' }, { v: 'wk', label: '平日' }, { v: 'we', label: '週末' }]} onChange=${(v) => set(i, { days: v === 'all' ? undefined : v })} /><${Select} label="換成" value=${c.id} options=${layouts().map((l) => ({ v: l.id, label: l.name, icon: l.icon }))} onChange=${(id) => set(i, { id })} /><${IconBtn} n="x" size="s" label="拿掉這一段" disabled=${plan.length < 2} onClick=${() => put(plan.filter((_, k) => k !== i))} /></div>`)}
    <footer><${Btn} size="s" kind="plain" icon="plus" onClick=${() => put([...plan, { at: '12:00', id: currentLayout().id }])}>加一段</${Btn}><span class="sp" />${now && html`<span class="cz-side">現在是「${now.name}」</span>`}</footer></div>`;
}

export const openGallery = (layoutId) => sheet(() => html`<${Gallery} layoutId=${layoutId} />`, { title: '小工具', sub: '點一下放上或拿掉', icon: 'squares-four', size: 'm' });
function Gallery({ layoutId }) {
  const [q, set] = useState(''), l = layouts().find((x) => x.id === layoutId) || currentLayout(), has = new Set(l.items.map((i) => i.id)), hit = (w) => !q || [w.title, w.desc, modules.get(w.module)?.name].join(' ').toLowerCase().includes(q.trim().toLowerCase());
  const list = widgetList().filter(hit), order = moduleList().map((m) => m.id), by = new Map(); for (const w of list) by.set(w.module, [...(by.get(w.module) || []), w]);
  return html`<div class="td-gal"><${Search} value=${q} onInput=${set} placeholder="找小工具" />${[...by].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0])).map(([id, ws]) => html`<section key=${id}><h4>${modules.get(id)?.name}</h4><${List}>${drawers(ws,has,!!q.trim(),(w) => html`<${Row} key=${w.id} icon=${w.icon} title=${w.title} sub=${w.desc} onClick=${() => flip(l.id, w)} end=${html`<${Toggle} on=${has.has(w.id)} label=${w.title} onChange=${() => flip(l.id, w)} />`} />`)}</${List}></section>`)}${!list.length && html`<${Empty} small title="沒有找到" />`}</div>`;
}
