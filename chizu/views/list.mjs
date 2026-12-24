// 清單：一行一筆。欄位對齊成直排，掃得快；窄的時候資訊放第二行。200 筆以內可以拖曳排序，再多只畫看得到的。
import { html, useRef, useMemo } from '../core/lib.mjs';
import { cx, Icon, IconBtn, Check, menu, useSort, usePress, justDragged } from '../core/ui.mjs';
import { isEmpty, isErr, typeInfo, standIn } from './fields.mjs';
import { regroupValue } from './filter.mjs';
import { shownFields } from './source.mjs';
import { Value, Meta } from './cell.mjs';
import { layoutRows, useRows } from './virtual.mjs';
import { GroupHead, foldGroup } from './parts.mjs';
const NONE = [];                                                                    // 每次都給同一個空陣列，不然捲一格就會把整份版面重算一次

const COL = { select: 104, status: 104, multi: 170, tags: 170, date: 112, daterange: 170, person: 120, relation: 150, progress: 120, rating: 100, number: 84, currency: 100, percent: 72, check: 40, url: 150, email: 170, longtext: 200, image: 72, file: 120 };
/** 這種資料能不能直接打勾：待辦和有「完成」狀態或核取方塊的資料庫 */
export function tickOf(source) {
  if (!['task', 'record'].includes(source.kind)) return null; const s = source.stateField; if (s) { const done = s.options.find((o) => o.done), open = s.options.find((o) => !o.done); return { on: source.done, set: (it, v) => source.set([it.id], s.id, v ? done.id : open?.id ?? null, { label: v ? '完成' : '取消完成' }) }; }
  const f = source.fields.find((x) => x.type === 'check' && !x.hidden); return f ? { field: f.id, on: (it) => source.get(it, f.id) === true, set: (it, v) => source.set([it.id], f.id, v) } : null;
}
export default function ListView({ source, view, items, groups, patch, selection, select, open, create, readonly, narrow, auto, empty }) {
  const box = useRef(), tick = useMemo(() => tickOf(source), [source]), fields = shownFields(source, view).filter((f) => !(tick && (f.id === tick.field || (f.id === source.stateField?.id && narrow)))), folded = view.opts?.folded || NONE, small = items.length <= 200, canAdd = !readonly && !!source.create, picking = selection.size > 0, h = narrow && fields.length ? 58 : view.opts?.size === 's' ? 38 : 46;
  const lay = useMemo(() => layoutRows({ items, groups, folded, h, gh: 48, ah: 46, add: canAdd, gap: 8 }), [items, groups, folded, h, canAdd]), rows = useRows(box, lay), sorted = view.sort?.length > 0;
  const values = (g) => (g && !g.none && g.value !== null && g.value !== undefined ? { [view.group]: g.value } : {}), add = (g) => { const o = create(values(g), { after: g?.items.at(-1)?.id }); if (o) open(o); };
  useSort(box, { disabled: readonly || !small || picking, onSort: ({ id, from, to, index }) => { const real = id.split('|').at(-1), dest = groups.find((g) => 'l' + g.id === to), src = groups.find((g) => 'l' + g.id === from), list = (dest?.items || items).filter((o) => o.id !== real), item = source.item(real), change = dest && src && dest !== src && !dest.fixed ? { [view.group]: regroupValue(source, item, view.group, src, dest) } : null; if (dest?.fixed) return; const o = sorted ? {} : list[index] ? { before: list[index].id } : list.length ? { after: list.at(-1).id } : {}; if (change || !sorted) source.move([real], { ...o, values: change }); } });
  const row = (r, style) => html`<${ListRow} key=${r.key} k=${r.key} style=${style} h=${h} item=${r.item} source=${source} fields=${fields} tick=${tick} on=${selection.has(r.item.id)} picking=${picking} select=${select} open=${open} narrow=${narrow} ro=${readonly} />`;
  const head = (g, shut) => html`<${GroupHead} group=${g} folded=${shut} onFold=${() => foldGroup(view, patch, g)}>${canAdd && !g.fixed && html`<${IconBtn} n="plus" size="s" label=${`在「${g.name}」新增`} onClick=${() => add(g)} />`}</${GroupHead}>`, plus = (g, style) => html`<button type="button" class="vw-li is-add" style=${style} onClick=${() => add(g)}><${Icon} n="plus" /><span>新增一筆</span></button>`;
  if (!items.length && !groups.length) return html`<div class="vw-ls" ref=${box}>${empty}</div>`;
  if (!small) return html`<div class="vw-ls is-v" ref=${box}><div style=${{ height: lay.total + 'px' }}>${rows.map((r) => { const s = { top: r.y + 'px', height: r.h + 'px' }; return r.t === 'group' ? html`<div class="vw-abs" key=${r.key} style=${s}>${head(r.group, r.folded)}</div>` : r.t === 'add' ? plus(r.group, s) : row(r, s); })}</div></div>`;
  const flat = (list, g) => list.map((item) => row({ key: (g ? g.id + '|' : '') + item.id, item }));
  return html`<div class=${cx('vw-ls', auto && 'is-auto')} ref=${box} role="list">${groups.length ? groups.map((g) => { const shut = folded.includes(g.id || '-'); return html`<section key=${g.id} class="vw-lg">${head(g, shut)}${!shut && html`<div data-list=${'l' + g.id} class="vw-ll">${flat(g.items, g)}</div>`}</section>`; }) : html`<div data-list="l" class="vw-ll">${flat(items)}</div>`}${!groups.length && canAdd && plus()}</div>`;
}
function ListRow({ k, item, source, fields, tick, on, picking, select, open, narrow, ro, style, h }) {
  const done = tick?.on(item), title = source.get(item, 'title'), more = (e) => menu(e, [{ label: on ? '取消選取' : '選取', icon: 'square-check', run: () => select([item.id], 'toggle') }, ...source.menu(item)]);
  const press = usePress(more, (e) => { if (justDragged() || e.defaultPrevented) return; if (picking || e.metaKey || e.ctrlKey) select([item.id], 'toggle'); else if (e.shiftKey) select([item.id], 'range'); else open(item); });
  const lead = picking ? html`<${Check} size="s" on=${on} label="選取" onChange=${() => select([item.id], 'toggle')} />` : tick ? html`<${Check} on=${done} disabled=${ro} label=${done ? '取消完成' : '完成'} onChange=${(v) => tick.set(item, v)} />` : item.icon ? html`<span class="vw-li-i"><${Icon} n=${item.icon} /></span>` : null, some = narrow && fields.some((f) => { const v = source.get(item, f.id); return !isEmpty(v) && !isErr(v); });
  return html`<div class=${cx('vw-li', on && 'is-on', done && 'is-done', !lead && 'is-bare')} role="listitem" data-id=${k} style=${style || { minHeight: h + 'px' }} ...${press}>${lead}<button type="button" class="vw-li-t"><b class=${cx(!title && 'is-none')}>${title || standIn(source, item) || '未命名'}</b>${some && html`<span class="vw-li-m"><${Meta} source=${source} item=${item} fields=${fields.slice(0, 4)} /></span>`}</button>${!narrow && fields.map((f) => html`<span key=${f.id} class=${cx('vw-li-c', typeInfo(f.type).family === 'number' && f.type !== 'progress' && f.type !== 'rating' && 'is-num')} style=${{ width: (COL[f.type] || 130) + 'px' }}><${Value} field=${f} value=${source.get(item, f.id)} source=${source} item=${item} bare /></span>`)}</div>`;
}
