// 表格：像試算表一樣用。方向鍵走、Enter 編輯、Tab 下一格、Shift 選一塊、複製貼上、右下角往下拖曳填滿。
// 鍵盤、輸入法和剪貼簿都交給一個看不見的 textarea：選格子時它一直有焦點，開始打字就變成那一格的編輯框，中文輸入才不會掉第一個字。
import { html, useState, useRef, useMemo, useEffect } from '../core/lib.mjs';
import { cx, Icon, Check, menu, toast, useSort, isTouch, usePress, copyText, justDragged } from '../core/ui.mjs';
import { store } from '../core/store.mjs';
import { titleOf } from '../core/registry.mjs';
import { typeInfo, toText, isReadonly, statsFor, statOf, STATS, iconFor, fromText, standIn } from './fields.mjs';
import { familyOf } from './filter.mjs';
import { layoutRows, useRows, pure } from './virtual.mjs';
import { Value, Stars, Vote, editValue, usesPicker, keepFiles } from './cell.mjs';
import { saveText, clearCells, copyCells, pasteCells, fillCells, canEdit } from './edit.mjs';
import { GroupHead, foldGroup } from './parts.mjs';
import { editField, headMenu } from './fieldedit.mjs';
import { shownFields } from './source.mjs';
const NONE = [];                                                                    // 每次都給同一個空陣列，不然捲一格就會把整份版面重算一次

const ROW = { s: 36, m: 42, l: 76 }, HEAD = 40, FOOT = 38, GUT = 40, ADD = 48;
const clampN = (n, a, b) => Math.max(a, Math.min(b, n));
const widthOf = (view, f, narrow) => view.opts?.widths?.[f.id] || (f.main ? (narrow ? 158 : 260) : f.width || typeInfo(f.type).width);
const isNum = (f, source) => ['number', 'currency', 'percent', 'autonumber', 'duration'].includes(f.type) || (typeInfo(f.type).computed && familyOf(f, source) === 'number');

export default function TableView({ source, view, items, groups, patch, selection, select, open, create, readonly, narrow, empty, width }) {
  const box = useRef(), head = useRef(), key = useRef(), size = view.opts?.size || 'm', rowH = ROW[size] + (isTouch.value && size !== 'l' ? 4 : 0), folded = view.opts?.folded || NONE, ro = readonly || source.readonly, canAdd = !ro && !!source.create;
  const cols = useMemo(() => [source.fields[0], ...shownFields(source, view)], [source, view.show]), widths = cols.map((f, i) => widthOf(view, f, narrow) + (i || narrow ? 0 : GUT)), xs = widths.reduce((a, w) => [...a, a.at(-1) + w], [0]), W = xs.at(-1) + (!ro && !narrow ? ADD : 0);
  const lay = useMemo(() => layoutRows({ items, groups, folded, h: rowH, gh: 46, ah: rowH, add: canAdd }), [items, groups, folded, rowH, canAdd]), rows = useRows(box, lay, HEAD), flat = lay.flat;
  const foot = !narrow || Object.keys(view.opts?.stats || {}).length > 0;
  const grid = useGrid({ source, view, box, keyBox: key, flat, cols, widths, xs, ro, narrow, foot: foot ? FOOT : 0, open, canAdd, patch });
  const { sel, ed, range } = grid, picking = selection.size > 0, groupValues = (g) => (g && view.group && !g.none && g.value !== null && g.value !== undefined ? { [view.group]: g.value } : {});
  useSort(head, { disabled: ro && !patch, onSort: ({ id, index }) => { const rest = cols.slice(1).map((f) => f.id).filter((x) => x !== id); rest.splice(index, 0, id); patch({ show: rest }, { label: '調整欄位順序' }); } });
  const add = (g) => { const o = create(groupValues(g), { after: g ? g.items.at(-1)?.id : undefined }); if (!o) return; if (narrow) open(o); else setTimeout(() => grid.goTo((g ? g.id + '|' : '') + o.id, cols[0].id, true), 30); };
  const draw = (r) => {
    const top = { top: r.y + 'px', height: r.h + 'px', width: W + 'px' }; if (r.t === 'group') return html`<div class="vw-tr is-g" key=${r.key} style=${top}><${GroupHead} group=${r.group} folded=${r.folded} onFold=${() => foldGroup(view, patch, r.group)} /></div>`;
    if (r.t === 'add') return html`<button type="button" class="vw-tr is-add" key=${r.key} style=${top} onClick=${() => add(r.group)}><span><${Icon} n="plus" />新增一筆</span></button>`;
    const inR = range && r.i >= range.r1 && r.i <= range.r2; return html`<${Row} key=${r.key} r=${r} i=${r.i} item=${r.item} y=${r.y} h=${r.h} W=${W} cols=${cols} source=${source} size=${size} narrow=${narrow} ro=${ro} on=${selection.has(r.item.id)} picking=${picking} c1=${inR ? range.c1 : -1} c2=${inR ? range.c2 : -1} top=${inR && r.i === range.r1} end=${inR && r.i === range.r2} cur=${sel && sel.a.k === r.key ? sel.a.f : null} fill=${grid.fill && r.i >= grid.fill.r1 && r.i <= grid.fill.r2 ? range.c1 + ':' + range.c2 : null} act=${grid.act} select=${select} open=${open} ed=${ed?.k === r.key ? ed.f : null} />`;
  };
  return html`<div class=${cx('vw-tb', 'sz-' + size, narrow && 'is-narrow')} style=${Object.fromEntries(widths.map((w, i) => ['--c' + i, w + 'px']))} role="grid" aria-rowcount=${flat.length} aria-colcount=${cols.length} aria-label=${view.name || source.name}><div class="vw-tb-s" ref=${box} ...${grid.pointer}><div class="vw-tb-in" style=${{ width: W + 'px' }}>
    <div class="vw-tr is-h" ref=${head} data-list="cols" data-axis="x" role="row" style=${{ height: HEAD + 'px' }}>${cols.map((f, i) => html`<${Th} key=${f.id} f=${f} i=${i} source=${source} view=${view} patch=${patch} ro=${ro} narrow=${narrow} box=${box} width=${widths[i]} all=${picking && items.length > 0 && items.every((o) => selection.has(o.id))} picking=${picking} onAll=${() => select(items.every((o) => selection.has(o.id)) ? [] : items.map((o) => o.id), 'set')} />`)}${!ro && !narrow && source.addField && html`<button type="button" class="vw-th is-add" aria-label="加欄位" title="加欄位" onClick=${(e) => editField(source, null, { anchor: e.currentTarget, view, patch })}><${Icon} n="plus" /></button>`}</div>
    <div class="vw-tb-b" style=${{ height: lay.total + 'px' }}>${rows.map(draw)}${!narrow && html`<textarea ref=${key} class=${cx('vw-tb-k', ed?.text && 'is-on')} style=${grid.edStyle} aria-label=${sel ? `${cols.find((f) => f.id === sel.a.f)?.name || ''}，按 Enter 編輯` : '表格'} rows="1" spellcheck=${false} autocapitalize="off" autocomplete="off" ...${grid.keys} />`}${grid.handle && html`<i class="vw-fill" data-fill style=${grid.handle} />`}</div>
    ${!items.length && html`<div class="vw-tb-0" style=${{ width: Math.min(width - (narrow ? 0 : 50), Math.max(W, 280)) + 'px' }}>${empty}</div>`}
    ${foot && html`<div class="vw-tr is-f" role="row" style=${{ height: FOOT + 'px' }}>${cols.map((f, i) => html`<${Stat} key=${f.id} f=${f} i=${i} view=${view} patch=${patch} source=${source} items=${items} />`)}</div>`}
  </div></div></div>`;
}

// ---------- 一列 ----------
const Row = pure(({ r, i, item, y, h, W, cols, source, narrow, on, picking, c1, c2, top, end, cur, fill, act, select, open, ed, size, ro }) => {
  const [f1, f2] = fill ? fill.split(':').map(Number) : [-1, -1];
  return html`<div class=${cx('vw-tr', on && 'is-on')} role="row" aria-selected=${on} style=${{ top: y + 'px', height: h + 'px', width: W + 'px' }} data-k=${r.key} onClick=${narrow ? (e) => { if (e.defaultPrevented || justDragged()) return; if (picking) select([item.id], 'toggle'); else open(item); } : undefined}>${cols.map((f, c) => { const inside = c >= c1 && c <= c2, v = source.get(item, f.id); return html`<div key=${f.id} role="gridcell" data-f=${f.id} class=${cx('vw-td', !c && 'is-1', isNum(f, source) && 'is-num', inside && 'is-in', inside && top && 'e-t', inside && end && 'e-b', inside && c === c1 && 'e-l', inside && c === c2 && 'e-r', cur === f.id && 'is-cur', c >= f1 && c <= f2 && 'is-fill')} style=${{ width: `var(--c${c})` }}>
    ${!c && !narrow && html`<${Gutter} i=${i} on=${on} picking=${picking} item=${item} select=${select} />`}${!c && narrow && picking && html`<${Check} size="s" on=${on} label="選取" onChange=${() => select([item.id], 'toggle')} />`}
    ${f.main ? html`<${TitleCell} item=${item} source=${source} v=${v} narrow=${narrow} open=${open} ed=${ed === f.id} />` : html`<${Body} f=${f} v=${v} item=${item} source=${source} act=${act} ro=${ro} cur=${cur === f.id} wrap=${size === 'l'} />`}</div>`; })}</div>`;
});
const Gutter = ({ i, on, picking, item, select }) => html`<button type="button" class=${cx('vw-gut', (on || picking) && 'is-pick')} role="checkbox" aria-checked=${on} aria-label=${`選取第 ${i + 1} 筆`} data-gut onClick=${(e) => { e.stopPropagation(); select([item.id], e.shiftKey ? 'range' : 'toggle'); }}><small>${i + 1}</small><span class=${cx('cz-ck sz-s', on && 'is-on')}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 12.6l3.6 3.5 7.4-8" /></svg></span></button>`;
// 每一列都有的圖示直接畫，不去引用圖示檔：捲動時一直新增引用，瀏覽器會反覆解析整份圖示檔
const OpenIcon = () => html`<svg class="ic" viewBox="0 0 24 24" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" style="fill:none;stroke-width:var(--sw,1.75)" aria-hidden="true"><rect width="18" height="18" x="3" y="3" rx="2" /><path d="M15 3v18" /><path d="m10 15-3-3 3-3" /></svg>`;
const TitleCell = ({ item, source, v, narrow, open, name = v || standIn(source, item) || '未命名' }) => html`<span class="vw-tt">${item.icon && html`<${Icon} n=${item.icon} />`}<b class=${cx(!v && 'is-none')}>${name}</b></span>${!narrow && html`<button type="button" class="vw-open" data-ctl aria-label=${`打開「${name}」`} title="打開" onClick=${(e) => { e.stopPropagation(); open(item); }}><${OpenIcon} /></button>`}`;
function Body({ f, v, item, source, act, cur, wrap, ro }) {
  const save = (x) => act.set(item.id, f.id, x), can = !ro && !isReadonly(f);
  if (f.type === 'check') return html`<span data-ctl><${Check} size="s" on=${!!v} disabled=${!can} label=${f.name} onChange=${save} /></span>`; if (f.type === 'rating' && cur && can) return html`<span data-ctl><${Stars} field=${f} value=${v} onChange=${save} /></span>`; if (f.type === 'vote' && can) return html`<span data-ctl><${Vote} field=${f} value=${v} onChange=${save} /></span>`;
  return html`<${Value} field=${f} value=${v} source=${source} item=${item} link=${cur} wrap=${wrap} />`;
}

// ---------- 表頭與統計 ----------
function Th({ f, i, source, view, patch, ro, narrow, box, width, all, picking, onAll }) {
  const s = view.sort?.find((x) => x.field === f.id), drag = useRef(null), start = (e) => { if (e.button) return; e.preventDefault(); e.stopPropagation(); drag.current = { x: e.clientX, w: width }; e.currentTarget.setPointerCapture(e.pointerId); }, root = () => box.current.closest('.vw-tb');
  const move = (e) => { const d = drag.current; if (!d) return; d.now = clampN(d.w + e.clientX - d.x, 72 + (i || narrow ? 0 : GUT), 640); root().style.setProperty('--c' + i, d.now + 'px'); }, end = () => { const d = drag.current; drag.current = null; if (d?.now) patch({ opts: { ...view.opts, widths: { ...view.opts?.widths, [f.id]: Math.round(d.now - (i || narrow ? 0 : GUT)) } } }, { label: '調整欄寬', merge: 'w' + f.id }); };
  const fit = () => { let w = 72; root().querySelectorAll(`.vw-td[data-f="${CSS.escape(f.id)}"] > :last-child`).forEach((x) => { w = Math.max(w, x.scrollWidth + 28); }); patch({ opts: { ...view.opts, widths: { ...view.opts?.widths, [f.id]: Math.min(480, Math.round(w)) } } }, { label: '調整欄寬' }); };
  const show = (e) => { if (!justDragged()) menu(e.currentTarget, headMenu({ source, field: f, view, patch, ro, anchor: e.currentTarget }), { title: f.name, width: 220 }); };
  return html`<div class=${cx('vw-th', !i && 'is-1', isNum(f, source) && 'is-num')} role="columnheader" aria-sort=${s ? (s.dir === 'desc' ? 'descending' : 'ascending') : 'none'} data-id=${i ? f.id : undefined} style=${{ width: `var(--c${i})` }}>${!i && !narrow && html`<button type="button" class=${cx('vw-gut', picking && 'is-pick')} role="checkbox" aria-checked=${all} aria-label="全選" onClick=${onAll}><span class=${cx('cz-ck sz-s', all && 'is-on')}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 12.6l3.6 3.5 7.4-8" /></svg></span></button>`}<button type="button" class="vw-th-b" onClick=${show} title=${f.desc || f.name}><${Icon} n=${iconFor(f)} /><span>${f.name}</span>${s && html`<${Icon} n=${s.dir === 'desc' ? 'arrow-down' : 'arrow-up'} class="vw-th-s" />`}</button>${!ro && html`<i class="vw-rz" data-nodrag onPointerDown=${start} onPointerMove=${move} onPointerUp=${end} onPointerCancel=${end} onDblClick=${fit} />`}</div>`;
}
function Stat({ f, i, view, patch, source, items }) {
  const fn = view.opts?.stats?.[f.id] || (i ? 'none' : 'count'), s = useMemo(() => (fn === 'none' ? null : statOf(f, fn, items.map((it) => source.get(it, f.id)), source)), [fn, items, f, source]);
  const pick = (e) => menu(e.currentTarget, statsFor(f, familyOf(f, source)).map((k) => ({ label: STATS[k], checked: k === fn, run: () => patch({ opts: { ...view.opts, stats: { ...view.opts?.stats, [f.id]: k } } }, { label: '修改統計' }) })), { title: `${f.name}的統計`, width: 180 });
  return html`<button type="button" class=${cx('vw-st', !i && 'is-1', isNum(f, source) && 'is-num')} style=${{ width: `var(--c${i})` }} onClick=${pick} aria-label=${`${f.name}：${s ? STATS[fn] + ' ' + s.text : '選統計方式'}`}>${s ? html`${!(fn === 'count' && !i) && html`<small>${STATS[fn]}</small>`}<b>${s.text}${fn === 'count' && !i ? ' 筆' : ''}</b>` : html`<small class="vw-st-0">統計</small>`}</button>`;
}

// ---------- 選格子、鍵盤、剪貼簿 ----------
function useGrid({ source, box, keyBox, flat, cols, widths, xs, ro, narrow, foot, open, canAdd }) {
  const [sel, setSel] = useState(null), [ed, setEd] = useState(null), [fill, setFill] = useState(null), live = useRef({}), at = useMemo(() => new Map(flat.map((r) => [r.key, r.i])), [flat]), colAt = useMemo(() => new Map(cols.map((f, i) => [f.id, i])), [cols]);
  const pos = (p) => (p && at.has(p.k) && colAt.has(p.f) ? { r: at.get(p.k), c: colAt.get(p.f) } : null), a = pos(sel?.a), b = pos(sel?.b) || a, range = a ? { r1: Math.min(a.r, b.r), r2: Math.max(a.r, b.r), c1: Math.min(a.c, b.c), c2: Math.max(a.c, b.c) } : null, cell = (r, c) => ({ k: flat[r].key, f: cols[c].id });
  const el = (p) => box.current?.querySelector(`[data-k="${CSS.escape(p.k)}"] [data-f="${CSS.escape(p.f)}"]`);
  Object.assign(live.current, { sel, ed, a, b, range, flat, cols, source });
  const focus = () => { const k = keyBox.current; if (!k || (isTouch.peek() && !live.current.ed)) return; k.value = ' '; k.focus({ preventScroll: true }); k.select(); };
  const show = (r, c) => { const s = box.current, row = flat[r]; if (!s || !row) return; const y = HEAD + row.y; if (y < s.scrollTop + HEAD) s.scrollTop = y - HEAD; else if (y + row.h > s.scrollTop + s.clientHeight - foot) s.scrollTop = y + row.h - s.clientHeight + foot; if (c > 0) { if (xs[c] - widths[0] < s.scrollLeft) s.scrollLeft = xs[c] - widths[0]; else if (xs[c] + widths[c] > s.scrollLeft + s.clientWidth) s.scrollLeft = xs[c] + widths[c] - s.clientWidth; } };
  const put = (r, c, extend) => { r = clampN(r, 0, flat.length - 1); c = clampN(c, 0, cols.length - 1); if (!flat[r]) return; const p = cell(r, c); setSel(extend && sel ? { ...sel, b: p } : { a: p, b: p }); show(r, c); focus(); };
  const goTo = (k, f, edit) => { const l = live.current, i = l.flat.findIndex((r) => r.key === k); if (i < 0) return; const p = { k, f }; setSel({ a: p, b: p }); show(i, l.cols.findIndex((x) => x.id === f)); if (edit) setTimeout(() => begin({ p }), 20); else focus(); };
  const picked = () => { const r = live.current.range; return { items: flat.slice(r.r1, r.r2 + 1).map((x) => x.item), fields: cols.slice(r.c1, r.c2 + 1) }; };
  // 開始編輯：文字類在格子上直接打；其他的打開選取器
  async function begin({ p = live.current.sel?.a, text } = {}) {
    const l = live.current; if (!p) return; const row = l.flat.find((r) => r.key === p.k), f = l.cols.find((x) => x.id === p.f); if (!row || !f || !canEdit(l.source, f)) { if (f && !ro && isReadonly(f)) toast(f.type === 'formula' || f.type === 'rollup' ? '這一欄是算出來的，到欄位設定改公式' : '這一欄會自動填，不用改'); return; }
    const v = l.source.get(row.item, f.id); if (f.type === 'check') { act.set(row.item.id, f.id, !v); return; } const typed = text !== undefined && ['date', 'duration', 'progress', 'time', 'location', 'longtext'].includes(f.type);
    if (usesPicker(f) && !typed) { const r = await editValue(el(p), { field: f, value: v, source: l.source, item: row.item, text }); if (r !== undefined) act.set(row.item.id, f.id, r); setTimeout(focus, 260); return; }
    const k = keyBox.current; setEd({ ...p, text: true }); live.current.ed = { ...p, text: true }; if (!k) return; const first = text === undefined; k.value = first ? (typeof v === 'number' ? String(v) : f.main ? v || '' : toText(f, v, l.source)) : text; k.focus({ preventScroll: true }); if (first) k.setSelectionRange(k.value.length, k.value.length); grow();
  }
  const grow = () => { const k = keyBox.current; if (!k) return; k.style.height = 'auto'; k.style.height = Math.max(flat[0]?.h || 40, Math.min(240, k.scrollHeight + 2)) + 'px'; };
  function finish(save = true) {
    const l = live.current, e = l.ed; if (!e) return; const k = keyBox.current, row = l.flat.find((r) => r.key === e.k), f = l.cols.find((x) => x.id === e.f); live.current.ed = null; setEd(null); if (save && row && f) { const t = f.type === 'longtext' ? k.value : k.value.replace(/\n/g, ' ').trim(), v = l.source.get(row.item, f.id), was = typeof v === 'number' ? String(v) : f.main ? v || '' : toText(f, v, l.source); if (t !== was) { const why = saveText(l.source, [row.item.id], f, t); if (why) toast(why, { tone: 'warn' }); } } k.style.height = '';
  }
  const act = useMemo(() => ({ set: (id, f, v) => { try { live.current.source.set([id], f, v); } catch (e) { toast(e.message, { tone: 'warn' }); } } }), []);
  const clear = () => { const p = picked(); clearCells(source, p.items, p.fields); };
  const fillTo = (r1, r2, up) => { const p = picked(); if (r2 < r1) return; fillCells(source, { from: p.items, to: flat.slice(r1, r2 + 1).map((x) => x.item), fields: p.fields, up }); const g = live.current.range; setSel({ a: cell(up ? r1 : g.r1, g.c1), b: cell(up ? g.r2 : r2, g.c2) }); focus(); };
  const paste = (text) => { const g = live.current.range; if (!g || ro) return; let r; try { r = pasteCells(source, { items: flat.map((x) => x.item), fields: cols, row: g.r1, col: g.c1, height: g.r2 - g.r1 + 1, width: g.c2 - g.c1 + 1, text }); } catch (e) { toast(e.message, { tone: 'warn' }); return; } if (!r) return; if (r.bad) toast(`貼上 ${r.cells} 格，有 ${r.bad} 格看不懂，沒有改到`, { undo: r.cells > 0, tone: 'warn' }); else if (r.cells > 1) toast(r.added ? `貼上 ${r.cells} 格，多了 ${r.added} 筆` : `貼上 ${r.cells} 格`, { undo: true }); };
  const copy = async () => { const p = picked(); await copyText(copyCells(source, p.items, p.fields).text); toast('已複製'); };
  const undo = (redo) => { const l = redo ? store.redo() : store.undo(); toast(l ? (redo ? '已重做：' : '已復原：') + l : redo ? '沒有可以重做的步驟' : '沒有可以復原的步驟'); };

  function onKeyDown(e) {
    if (e.isComposing) return; const mod = e.metaKey || e.ctrlKey, k = e.key;
    if (live.current.ed) { if (k === 'Enter' && !e.shiftKey && !e.altKey) { e.preventDefault(); finish(); put(a.r + 1, a.c); } else if (k === 'Tab') { e.preventDefault(); finish(); put(a.r, a.c + (e.shiftKey ? -1 : 1)); } else if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(false); focus(); } return; }
    if (!a) return; const page = Math.max(1, Math.floor((box.current.clientHeight - HEAD - foot) / (flat[0]?.h || 42)) - 1), from = e.shiftKey ? b : a, go = (dr, dc) => { e.preventDefault(); put(mod && dr ? (dr > 0 ? flat.length - 1 : 0) : from.r + dr, mod && dc ? (dc > 0 ? cols.length - 1 : 0) : from.c + dc, e.shiftKey); };
    if (k === 'ArrowDown') return go(1, 0); if (k === 'ArrowUp') return go(-1, 0); if (k === 'ArrowRight') return go(0, 1); if (k === 'ArrowLeft') return go(0, -1); if (k === 'PageDown') return go(page, 0); if (k === 'PageUp') return go(-page, 0);
    if (k === 'Home') { e.preventDefault(); return put(mod ? 0 : from.r, 0, e.shiftKey); } if (k === 'End') { e.preventDefault(); return put(mod ? flat.length - 1 : from.r, cols.length - 1, e.shiftKey); }
    if (k === 'Tab') { const n = a.r * cols.length + a.c + (e.shiftKey ? -1 : 1); if (n < 0 || n >= flat.length * cols.length) return undefined; e.preventDefault(); return put(Math.floor(n / cols.length), n % cols.length); }
    if (k === 'Enter' || k === 'F2') { e.preventDefault(); if (e.shiftKey || mod) return open(flat[a.r].item); return begin(); }
    if (k === 'Escape') { e.preventDefault(); if (range.r1 !== range.r2 || range.c1 !== range.c2) return setSel({ a: sel.a, b: sel.a }); setSel(null); keyBox.current.blur(); return undefined; }
    if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); return ro ? undefined : clear(); } if (k === ' ' && cols[a.c].type === 'check') { e.preventDefault(); return begin(); }
    if (mod && !e.altKey) { const q = k.toLowerCase(); if (q === 'a') { e.preventDefault(); setSel({ a: cell(0, 0), b: cell(flat.length - 1, cols.length - 1) }); } else if (q === 'z') { e.preventDefault(); undo(e.shiftKey); } else if (q === 'y') { e.preventDefault(); undo(true); } else if (q === 'd' && !ro) { e.preventDefault(); const g = range; if (g.r2 > g.r1) { fillCells(source, { from: [flat[g.r1].item], to: flat.slice(g.r1 + 1, g.r2 + 1).map((x) => x.item), fields: cols.slice(g.c1, g.c2 + 1) }); } } }
    return undefined;
  }
  // 沒在編輯時收到字：變成編輯那一格；要用選取器的先把字帶過去
  const onInput = (e) => { if (live.current.ed) { grow(); return; } if (e.isComposing) return; const t = keyBox.current.value; if (!t.trim()) { focus(); return; } typed(t); };
  const typed = (t) => { const f = cols[a?.c]; if (!f || ro) { focus(); return; } if (['rating', 'vote'].includes(f.type)) { const r = fromText(f, t.trim()); if (!r.bad) act.set(flat[a.r].item.id, f.id, r.value); focus(); return; } begin({ text: t.trimStart() }); };
  const keys = {
    onKeyDown, onInput, onBlur: () => { if (live.current.ed) finish(); },
    onCompositionStart: () => { const f = cols[a?.c]; if (!live.current.ed && f && canEdit(source, f) && !usesPicker(f)) { const p = live.current.sel.a; live.current.ed = { ...p, text: true }; setEd({ ...p, text: true }); } }, onCompositionEnd: () => { if (!live.current.ed) { const t = keyBox.current.value.trim(); if (t) typed(t); } else grow(); },
    onCopy: (e) => { if (live.current.ed || !range) return; e.preventDefault(); const p = picked(), c = copyCells(source, p.items, p.fields); e.clipboardData.setData('text/plain', c.text); e.clipboardData.setData('text/html', c.html); }, onCut: (e) => { if (live.current.ed || !range) return; keys.onCopy(e); if (!ro) clear(); },
    onPaste: async (e) => { if (live.current.ed || !a) return; e.preventDefault(); const files = [...(e.clipboardData.files || [])], f = cols[a.c]; if (files.length && ['file', 'image'].includes(f.type) && !ro) { const it = flat[a.r].item, v = source.get(it, f.id); act.set(it.id, f.id, [...v, ...(await keepFiles(files))]); return; } paste(e.clipboardData.getData('text/plain')); }
  };

  // ---------- 滑鼠與觸控 ----------
  const hit = (e) => { const t = e.target.closest?.('.vw-td'); return t && !e.target.closest('[data-gut]') ? { p: { k: t.parentNode.dataset.k, f: t.dataset.f }, ctl: !!e.target.closest('[data-ctl],a,.vw-ref:is(button)') } : null; }, cellAt = (x, y) => { const t = document.elementFromPoint(x, y)?.closest?.('.vw-td'); return t ? { k: t.parentNode.dataset.k, f: t.dataset.f } : null; };
  // 按住拖曳：靠近邊緣時自動捲動
  const track = (e, onMove, onEnd) => { let x = e.clientX, y = e.clientY, raf = 0; const loop = () => { const s = box.current, r = s.getBoundingClientRect(); if (y > r.bottom - foot - 24) s.scrollTop += 12; else if (y < r.top + HEAD + 16) s.scrollTop -= 12; if (x > r.right - 30) s.scrollLeft += 12; else if (x < r.left + widths[0] && s.scrollLeft && x > r.left + 20) s.scrollLeft -= 6; onMove(x, y); raf = requestAnimationFrame(loop); }, mv = (ev) => { x = ev.clientX; y = ev.clientY; if (!raf) raf = requestAnimationFrame(loop); }, up = (ev) => { cancelAnimationFrame(raf); removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); onEnd(ev); }; addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up); };
  const press = usePress((e) => { const t = e.target.closest?.('.vw-tr'); if (!narrow || !t) return; const r = live.current.flat.find((x) => x.key === cellAt(e.x, e.y)?.k); if (r) menu(e, source.menu(r.item)); });
  // 滑鼠再點一次：要挑選的（單選、日期…）直接打開，要打字的等連點兩下，免得一碰就改到；手指沒有連點，再點一次就編輯
  const onPointerDown = (e) => {
    if (narrow) { press.onPointerDown(e); return; } if (e.target.closest('[data-fill]')) { e.preventDefault(); const g = range; track(e, (x, y) => { const t = cellAt(x, y), r = t && at.get(t.k); if (r === undefined || r === null) return; live.current.fill = r > g.r2 ? { r1: g.r2 + 1, r2: r } : r < g.r1 ? { r1: r, r2: g.r1 - 1, up: true } : null; setFill(live.current.fill); }, () => { const f = live.current.fill; live.current.fill = null; setFill(null); if (f) fillTo(f.r1, f.r2, f.up); }); return; }
    const h = hit(e); if (!h || e.button === 2) return; if (live.current.ed) { if (e.target === keyBox.current) return; finish(); } const was = sel?.a, same = was && was.k === h.p.k && was.f === h.p.f && !h.ctl; live.current.again = same && (e.pointerType !== 'mouse' || usesPicker(cols[colAt.get(h.p.f)])); if (e.pointerType !== 'mouse') return; if (h.ctl && !same) { setSel({ a: h.p, b: h.p }); return; } if (h.ctl) return;
    e.preventDefault(); if (e.shiftKey && sel) { setSel({ ...sel, b: h.p }); focus(); return; } setSel({ a: h.p, b: h.p }); focus(); let moved = false; track(e, (x, y) => { const p = cellAt(x, y); if (p && (moved || p.k !== h.p.k || p.f !== h.p.f)) { moved = true; live.current.again = false; setSel({ a: h.p, b: p }); } }, () => {});
  };
  const onClick = (e) => { if (narrow) { press.onClick(e); return; } const h = hit(e); if (!h || h.ctl) return; if (live.current.again) { live.current.again = false; begin({ p: h.p }); } else if (e.detail === 2) begin({ p: h.p }); else if (isTouch.peek()) setSel({ a: h.p, b: h.p }); };
  const cellMenu = (e) => {
    const h = hit(e); if (!h || narrow) return; e.preventDefault(); const r = at.get(h.p.k), c = colAt.get(h.p.f); let g = range; if (!g || r < g.r1 || r > g.r2 || c < g.c1 || c > g.c2) { setSel({ a: h.p, b: h.p }); g = { r1: r, r2: r, c1: c, c2: c }; live.current.range = g; }
    const its = flat.slice(g.r1, g.r2 + 1).map((x) => x.item), n = its.length, one = its[0], f = cols[c];
    menu({ x: e.clientX, y: e.clientY }, [n === 1 && { label: '打開', icon: 'panel-right-open', run: () => open(one) }, n === 1 && !ro && canEdit(source, f) && { label: '編輯這一格', icon: 'pencil-simple', keys: 'enter', run: () => begin({ p: h.p }) }, '-', { label: '複製', icon: 'copy', keys: 'mod+c', run: copy }, !ro && { label: '貼上', icon: 'clipboard', keys: 'mod+v', run: async () => { try { paste(await navigator.clipboard.readText()); } catch { toast('瀏覽器不讓網頁讀剪貼簿，改用鍵盤貼上', { tone: 'warn' }); } } }, !ro && { label: '清除內容', icon: 'eraser', run: clear }, !ro && n > 1 && { label: '往下填滿', icon: 'arrow-down', keys: 'mod+d', run: () => fillCells(source, { from: [its[0]], to: its.slice(1), fields: cols.slice(g.c1, g.c2 + 1) }) }, '-',
      canAdd && n === 1 && { label: '在下面新增一筆', icon: 'plus', run: () => { const o = source.create({}, { after: one.id }); setTimeout(() => goTo(o.id, cols[0].id, true), 40); } }, source.duplicate && !ro && { label: n > 1 ? `複製這 ${n} 筆` : '複製這一筆', icon: 'copy-simple', run: () => source.duplicate(its.map((o) => o.id)) }, n === 1 && { label: '更多', icon: 'dots-three', sub: source.menu(one).filter((m, i, l) => !(m === '-' && (!i || i === l.length - 1))) }, !ro && { label: n > 1 ? `刪除這 ${n} 筆` : '刪除這一筆', icon: 'trash', danger: true, run: () => { source.remove(its.map((o) => o.id)); toast(n > 1 ? `已刪除 ${n} 筆` : `「${titleOf(one)}」已移到垃圾桶`, { undo: true }); } }], { width: 230 });
  };
  useEffect(() => { if (sel && !a) setSel(null); }, [flat, cols]);                  // 選到的那一筆不見了
  const cur = a && flat[a.r], edStyle = cur ? { top: cur.y + 'px', left: (a.c ? xs[a.c] : (box.current?.scrollLeft || 0) + (narrow ? 0 : GUT)) + 'px', width: widths[a.c] - (a.c ? 0 : GUT) + 'px', minHeight: cur.h + 'px' } : { top: 0, left: 0 };
  const handle = range && !ro && !ed && !isTouch.value && flat[range.r2] ? { top: flat[range.r2].y + flat[range.r2].h + 'px', left: xs[range.c2 + 1] + 'px' } : null;
  return { sel, ed, range, fill, act, goTo, keys, edStyle, handle: range?.c2 === 0 && (box.current?.scrollLeft || 0) > 0 ? null : handle, pointer: { onPointerDown, onClick, onContextMenu: narrow ? press.onContextMenu : cellMenu, ...(narrow ? { onPointerMove: press.onPointerMove, onPointerUp: press.onPointerUp, onPointerCancel: press.onPointerCancel } : null) } };
}
