// 圖庫與瀑布流：看圖找東西。沒有圖的卡片改放內容，不留空白方塊。
import { html, useState, useRef, useEffect, useMemo } from '../core/lib.mjs';
import { cx, Icon, IconBtn, Check, Img, menu, usePress, useMore, useSort, justDragged } from '../core/ui.mjs';
import { shownFields } from './source.mjs';
import { regroupValue } from './filter.mjs';
import { toneProps, Meta, picsOf } from './cell.mjs';
import { optionOf, isEmpty, standIn } from './fields.mjs';
import { GroupHead, foldGroup } from './parts.mjs';

const WIDTH = { s: 150, m: 210, l: 300 }, GAP = 14, ratios = new Map();             // 圖片真正的比例，看過就記著
const textOf = (blocks) => (blocks || []).map((b) => b.text || (b.runs || []).map((r) => r.text || r.t || '').join('')).filter(Boolean).join('\n').slice(0, 260);
/** 這一筆的代表圖：視圖指定的欄位 → 封面 → 第一個有圖的圖片欄位 */
export function coverOf(source, view, item) {
  const from = (id) => picsOf(source.get(item, id))[0]; if (view.cover && view.cover !== 'cover') { const p = source.field(view.cover) && from(view.cover); if (p) return p; } if (item.cover) return { blobId: item.cover }; if (view.cover === null) return null; for (const f of source.fields) if (f.type === 'image' && f.id !== view.cover) { const p = from(f.id); if (p) return p; } return null;
}
const wordsOf = (source, item) => { for (const f of source.fields) if (f.type === 'longtext') { const v = source.get(item, f.id); if (!isEmpty(v)) return v; } return textOf(item.blocks); };
export default function GalleryView({ source, view, items, groups, patch, selection, select, open, create, readonly, narrow, auto, empty, width }) {
  const box = useRef(), wall = view.type === 'masonry', size = view.opts?.size || 'm', fields = shownFields(source, view).filter((f) => f.id !== view.cover && !['image', 'longtext'].includes(f.type)), tone = source.fields.find((f) => ['select', 'status'].includes(f.type)), plain = useMemo(() => !wall && !items.slice(0, 300).some((o) => coverOf(source, view, o) || wordsOf(source, o)), [items, view.cover, wall]), folded = view.opts?.folded || [], canAdd = !readonly && !!source.create, sorted = view.sort?.length > 0, inner = width - (narrow ? 32 : 48), n = Math.max(narrow && size !== 'l' ? 2 : 1, Math.floor((inner + GAP) / (WIDTH[size] + GAP)));
  const values = (g) => (g && !g.none && g.value !== null && g.value !== undefined ? { [view.group]: g.value } : {}), add = (g) => { const o = create(values(g), { after: g?.items.at(-1)?.id }); if (o) open(o); };
  useSort(box, { disabled: readonly || wall || selection.size > 0, onSort: ({ id, from, to, index }) => { const real = id.split('|').at(-1), dest = groups.find((g) => 'g' + g.id === to), src = groups.find((g) => 'g' + g.id === from), item = source.item(real), list = (dest?.items || items).filter((o) => o.id !== real), change = dest && src && dest !== src && !dest.fixed ? { [view.group]: regroupValue(source, item, view.group, src, dest) } : undefined; if (dest?.fixed) return; const o = sorted ? {} : list[index] ? { before: list[index].id } : list.length ? { after: list.at(-1).id } : {}; if (change || !sorted) source.move([real], { ...o, values: change }); } });
  const p = { source, view, fields, tone, selection, select, open, wall, plain }, body = (list, g) => (wall ? html`<${Wall} ...${p} list=${list} n=${n} w=${(inner - GAP * (n - 1)) / n} />` : html`<${Grid} ...${p} list=${list} g=${g} n=${n} />`);
  return html`<div class=${cx('vw-gl', auto && 'is-auto')} ref=${box}>${!items.length ? empty : groups.length ? groups.map((g) => { const shut = folded.includes(g.id || '-'); return html`<section key=${g.id}><${GroupHead} group=${g} folded=${shut} onFold=${() => foldGroup(view, patch, g)}>${canAdd && !g.fixed && html`<${IconBtn} n="plus" size="s" label=${`在「${g.name}」新增`} onClick=${() => add(g)} />`}</${GroupHead}>${!shut && body(g.items, g)}</section>`; }) : body(items)}${canAdd && !groups.length && items.length > 0 && html`<button type="button" class="vw-gl-add" onClick=${() => add()}><${Icon} n="plus" /><span>新增一筆</span></button>`}</div>`;
}
function Grid({ list, g, n, ...p }) { const [k, mark] = useMore(list.length, 48); return html`<div class="vw-gg" data-list=${'g' + (g?.id ?? '')} data-axis="grid" style=${{ '--n': n }}>${list.slice(0, k).map((o) => html`<${Tile} key=${o.id} id=${(g ? g.id + '|' : '') + o.id} item=${o} ...${p} on=${p.selection.has(o.id)} />`)}${k < list.length && mark}</div>`; }
/** 每次把下一張放進目前最短的一欄；圖片載入知道比例後再重排一次 */
function Wall({ list, n, w, ...p }) {
  const [k, mark] = useMore(list.length, 60), [, tick] = useState(0), wait = useRef(0), learn = (id, r) => { if (ratios.get(id) === r) return; ratios.set(id, r); clearTimeout(wait.current); wait.current = setTimeout(() => tick((x) => x + 1), 90); }; useEffect(() => () => clearTimeout(wait.current), []);
  const cols = Array.from({ length: n }, () => ({ h: 0, items: [] })); for (const o of list.slice(0, k)) { const pic = coverOf(p.source, p.view, o), key = pic?.blobId || pic?.url, r = pic ? ratios.get(key) || (pic.w && pic.h ? pic.w / pic.h : 1) : 0, h = pic ? w / r + 70 : 96 + Math.min(150, wordsOf(p.source, o).length * 0.9), c = cols.reduce((a, b) => (b.h < a.h - 2 ? b : a)); c.h += h + GAP; c.items.push(o); }
  return html`<div class="vw-gw">${cols.map((c, i) => html`<div key=${i}>${c.items.map((o) => html`<${Tile} key=${o.id} id=${o.id} item=${o} ...${p} on=${p.selection.has(o.id)} learn=${learn} />`)}</div>`)}</div>${k < list.length && mark}`;
}
// 整份都沒有圖也沒有內文時，不放一格一格的空白封面，只留名稱和欄位
function Tile({ id, item, source, view, fields, tone, selection, select, open, wall, plain, on, learn }) {
  const pic = coverOf(source, view, item), key = pic?.blobId || pic?.url, title = source.get(item, 'title'), picking = selection.size > 0, words = pic ? '' : wordsOf(source, item), o = tone && optionOf(tone, source.get(item, tone.id)), t = toneProps(o?.color), ratio = wall ? (pic ? ratios.get(key) || (pic.w && pic.h ? pic.w / pic.h : undefined) : undefined) : view.opts?.ratio || '4/3', more = (e) => menu(e, [{ label: on ? '取消選取' : '選取', icon: 'square-check', run: () => select([item.id], 'toggle') }, ...source.menu(item)]);
  const press = usePress(wall ? more : null, (e) => { if (justDragged() || e.defaultPrevented) return; if (picking || e.metaKey || e.ctrlKey) select([item.id], 'toggle'); else if (e.shiftKey) select([item.id], 'range'); else open(item); });
  return html`<article class=${cx('vw-tile', on && 'is-on', !pic && 'is-text', plain && 'is-plain')} data-id=${id} tabindex="0" ...${press} onContextMenu=${more} onKeyDown=${(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) open(item); }}>
    ${!plain && (pic || !wall || words) && html`<div class=${cx('vw-tile-c', !pic && t.class, view.opts?.fit === 'contain' && 'is-fit')} style=${{ ...(ratio ? { aspectRatio: String(ratio) } : null), ...(pic ? null : t.style) }}>${pic ? html`<${Img} id=${key} alt="" onLoad=${learn ? (e) => learn(key, e.target.naturalWidth / Math.max(1, e.target.naturalHeight)) : undefined} />` : words ? html`<p>${words}</p>` : html`<${Icon} n=${item.icon || source.icon || 'file-text'} />`}</div>`}
    ${picking && html`<span class="vw-tile-k"><${Check} size="s" on=${on} label="選取" onChange=${() => select([item.id], 'toggle')} /></span>`}<div class="vw-tile-b"><b class=${cx(!title && 'is-none')}>${title || standIn(source, item) || '未命名'}</b><div class="vw-card-m"><${Meta} source=${source} item=${item} fields=${fields} /></div></div></article>`;
}
