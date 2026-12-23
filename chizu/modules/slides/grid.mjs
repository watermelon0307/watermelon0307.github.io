// 填表格與圖表的數字。可以從試算表貼上；Enter 往下、Tab 往右，和試算表一樣。
import { html, useRef, useState } from '../../core/lib.mjs';
import { Btn, IconBtn, Seg, Field, Input, Options, sheet, cx } from '../../core/ui.mjs';
import { deckOf, editSlide } from './deck.mjs';
import { norm, slim, CHARTS } from './model.mjs';

const EMPTY = { rows: [['', ''], ['', ''], ['', '']], head: true };
export const parsePaste = (t) => { const src = t.replace(/\r\n?/g, '\n').replace(/\n$/, ''); return src.includes('\t') || src.includes('\n') ? src.split('\n').map((l) => (l.includes('\t') ? l.split('\t') : src.includes('\t') ? [l] : l.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map((v) => v.replace(/^"|"$/g, '')))) : null; };
export function TableGrid({ table, onChange, chart }) {
  const t = table?.rows?.length ? table : EMPTY, w = Math.max(1, ...t.rows.map((r) => r.length)), rows = t.rows.map((r) => Array.from({ length: w }, (_, j) => r[j] ?? '')), ref = useRef(), put = (next, label) => onChange({ ...t, rows: next }, label);
  const focus = (r, c) => setTimeout(() => { const el = ref.current?.querySelector(`[data-at="${r}:${c}"]`); el?.focus(); el?.select?.(); }, 0), set = (r, c, v) => put(rows.map((x, i) => (i === r ? x.map((q, j) => (j === c ? v : q)) : x)));
  const key = (e, r, c) => { if (e.isComposing) return; if (e.key === 'Enter') { e.preventDefault(); if (r === rows.length - 1 && !e.shiftKey) put([...rows, Array(w).fill('')], '加一列'); focus(r + (e.shiftKey ? -1 : 1), c); } else if (e.key === 'ArrowDown' && r < rows.length - 1) focus(r + 1, c); else if (e.key === 'ArrowUp' && r) focus(r - 1, c); };
  const paste = (e, r, c) => { const got = parsePaste(e.clipboardData.getData('text/plain')); if (!got) return; e.preventDefault(); const W = Math.max(w, c + Math.max(...got.map((x) => x.length))), H = Math.max(rows.length, r + got.length); put(Array.from({ length: H }, (_, i) => Array.from({ length: W }, (_, j) => got[i - r]?.[j - c] ?? rows[i]?.[j] ?? '')), '貼上表格'); };
  return html`<div class="sl-tb"><div class="sl-tb-s" ref=${ref}><table><tbody>${rows.map((r, i) => html`<tr key=${i}>${r.map((v, j) => html`<td key=${j} class=${cx((i === 0 && t.head !== false) || (chart && !j) ? 'is-h' : '')}><input data-at=${i + ':' + j} value=${v} inputmode=${chart && i && j ? 'decimal' : undefined} aria-label=${`第 ${i + 1} 列第 ${j + 1} 欄`} placeholder=${i === 0 ? (chart ? (j ? '數值' : '名稱') : '欄名') : ''} onInput=${(e) => set(i, j, e.target.value)} onKeyDown=${(e) => key(e, i, j)} onPaste=${(e) => paste(e, i, j)} /></td>`)}<td class="is-x">${rows.length > 1 && html`<${IconBtn} n="x" size="s" label=${`刪除第 ${i + 1} 列`} onClick=${() => put(rows.filter((_, x) => x !== i), '刪一列')} />`}</td></tr>`)}${w > 1 && html`<tr class="sl-tb-x">${rows[0].map((_, j) => html`<td key=${j}><${IconBtn} n="x" size="s" label=${`刪除第 ${j + 1} 欄`} onClick=${() => put(rows.map((r) => r.filter((_, x) => x !== j)), '刪一欄')} /></td>`)}<td /></tr>`}</tbody></table></div>
    <div class="sl-row"><${Btn} size="s" icon="plus" onClick=${() => { put([...rows, Array(w).fill('')], '加一列'); focus(rows.length, 0); }}>加一列</${Btn}><${Btn} size="s" icon="plus" onClick=${() => { put(rows.map((r) => [...r, '']), '加一欄'); focus(0, w); }}>加一欄</${Btn}></div></div>`;
}
/** 表格或圖表的全部設定 */
export function TableForm({ slide, change, cols = 4 }) {
  const s = norm(slide), chart = s.lay === 'chart' ? s.chart || { type: 'bar' } : null, setTable = (table, label = '改表格') => change((q) => slim({ ...q, table }), { label, merge: `slides:${slide.id}:table` }), setChart = (p) => change((q) => slim({ ...q, chart: { ...(q.chart || { type: 'bar' }), ...p } }), { label: '改圖表', merge: `slides:${slide.id}:chart` });
  return html`${chart && html`<${Field} label="圖的樣子"><${Options} cols=${cols} value=${chart.type} onChange=${(type) => setChart({ type })} options=${CHARTS} /></${Field}>`}<${Field} label=${chart ? '數字' : '內容'} hint="可以從試算表複製，直接貼進格子裡。"><${TableGrid} table=${s.table} chart=${!!chart} onChange=${setTable} /></${Field}>${chart ? html`<${Field} label="單位"><${Input} value=${chart.unit || ''} placeholder="例如：元、人、%" onInput=${(unit) => setChart({ unit })} /></${Field}>` : html`<${Field} label="第一列"><${Seg} block value=${s.table?.head !== false} onChange=${(head) => setTable({ ...(s.table || EMPTY), head })} options=${[{ v: true, label: '是欄名' }, { v: false, label: '是內容' }]} /></${Field}>`}`;
}
function Live({ id, sid }) { const deck = deckOf(id), slide = deck?.slides.find((s) => s.id === sid); return slide ? html`<div class="sl-form"><${TableForm} slide=${slide} change=${(fn, o) => editSlide(id, sid, fn, o)} /></div>` : null; }
export const editTable = (ed) => sheet(() => html`<${Live} id=${ed.id} sid=${ed.slide.id} />`, { title: ed.slide.lay === 'chart' ? '圖表' : '表格', size: 'm', side: true });
/** 自由排列裡的表格與圖表 */
export function editObjectTable(ed, el) {
  const Body = () => { const [t, set] = useState(el.table || EMPTY), [c, setC] = useState(el.chart), put = (p) => ed.change((s) => slim({ ...s, els: s.els.map((e) => (e.id === el.id ? { ...e, ...p } : e)) }), { label: '改表格', merge: 'slides:el:' + el.id }); return html`<div class="sl-form">${c && html`<${Field} label="圖的樣子"><${Options} cols=${4} value=${c.type} onChange=${(type) => { setC({ ...c, type }); put({ chart: { ...c, type } }); }} options=${CHARTS} /></${Field}>`}<${TableGrid} table=${t} chart=${!!c} onChange=${(x) => { set(x); put({ table: x }); }} /></div>`; };
  return sheet(() => html`<${Body} />`, { title: el.k === 'chart' ? '圖表' : '表格', size: 'm' });
}
