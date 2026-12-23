// 圖表：種類用選的，資料用小表格填（可以從試算表整塊貼上）。圖表程式捲到附近才載入。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { Icon } from '../../core/ui/base.mjs';
import { menu, popover, prompt, toast } from '../../core/ui/overlay.mjs';
import { defineBlock } from '../registry.mjs';
import { readData, writeData, hasNumbers, tableToChart } from './chart-data.mjs';
import { readCells } from './table-ops.mjs';
import { Box, Tool, More, Wait, Offline, useHeavy, useNear } from './kit.mjs';

const load = () => import('../../charts/index.mjs');
const ONE = { gauge: '只看第一個數字', ring: '只看第一個數字', stat: '只看第一個數字' }, NEED = { sankey: ['從', '到', '數值'], scatter: ['名稱', '橫軸', '縱軸'], matrix: ['橫', '直', '數值'], calendar: ['日期', '數值'], wheel: ['名稱', '開始', '結束'] };

/** 填資料的小表格：Enter 往下、方向鍵上下移動、貼上整塊儲存格 */
function DataGrid({ data, onChange }) {
  // 打得比畫面更新還快時也不能漏字：內容放在 ref，永遠拿最新的。sent 是送出去還沒繞回來的，繞回來的不用再讀一次（空的列才不會不見）
  const [, redraw] = useState(0), box = useRef(), grid = useRef(null), sent = useRef([]), t = (grid.current ||= readData(data));
  useEffect(() => { const i = sent.current.indexOf(JSON.stringify(data)); if (i >= 0) sent.current.splice(0, i + 1); else if (sent.current.length || JSON.stringify(writeData(grid.current)) !== JSON.stringify(data)) { sent.current = []; grid.current = readData(data); redraw((n) => n + 1); } }, [data]);
  const put = (next) => { const out = writeData(next); grid.current = next; sent.current.push(JSON.stringify(out)); redraw((n) => n + 1); onChange(out); }, w = t.cols.length, h = t.rows.length;
  const cell = (r, c, v) => { const g = grid.current; put(r < 0 ? { ...g, cols: g.cols.map((x, i) => (i === c ? v : x)) } : { ...g, rows: g.rows.map((x, i) => (i === r ? x.map((y, j) => (j === c ? v : y)) : x)) }); };
  const find = (r, c) => box.current?.querySelector(`[data-p="${r}:${c}"]`), go = (r, c) => { const el = find(r, c); if (el) el.focus(); else requestAnimationFrame(() => find(r, c)?.focus()); },      // 格子已經在的話馬上過去，打得快也不會漏字
    addRow = () => { const g = grid.current; put({ ...g, rows: [...g.rows, g.cols.map(() => '')] }); };
  const key = (e, r, c) => { if (e.isComposing) return; const d = e.key === 'Enter' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0; if (!d) return; e.preventDefault(); if (r + d >= h) { if (e.key === 'Enter') { addRow(); go(r + 1, c); } return; } go(Math.max(-1, r + d), c); };
  const paste = (e, r, c) => {
    const got = readCells(e.clipboardData.getData('text/plain'), e.clipboardData.getData('text/html')); if (!got) return;
    e.preventDefault();
    const wide = Math.max(w, c + Math.max(...got.map((x) => x.length))), head = r < 0 ? got.shift() : null, top = Math.max(0, r), cols = Array.from({ length: wide }, (_, i) => (head && i >= c && head[i - c] ? head[i - c] : t.cols[i] || `數值 ${i}`));
    put({ cols, rows: Array.from({ length: Math.max(h, top + got.length) }, (_, i) => cols.map((_, j) => (i >= top && i < top + got.length && j >= c && got[i - top][j - c] !== undefined ? got[i - top][j - c] : t.rows[i]?.[j] ?? ''))) });
  };
  const box1 = (r, c, v, label) => html`<input data-p=${r + ':' + c} value=${v} aria-label=${label} inputmode=${r >= 0 && c ? 'decimal' : undefined} autocomplete="off" onInput=${(e) => cell(r, c, e.currentTarget.value)} onKeyDown=${(e) => key(e, r, c)} onPaste=${(e) => paste(e, r, c)} />`;
  const colMenu = (e, c) => menu(e.currentTarget, [{ label: '刪掉這一欄', icon: 'trash', danger: true, disabled: w < 3, run: () => put({ cols: t.cols.filter((_, i) => i !== c), rows: t.rows.map((r) => r.filter((_, i) => i !== c)) }) }]);
  return html`<div class="eb-dg" ref=${box}><table><thead><tr>${t.cols.map((v, c) => html`<th key=${c}>${box1(-1, c, v, `第 ${c + 1} 欄的名稱`)}${c > 0 && w > 2 && html`<button type="button" class="eb-dg-x" aria-label=${`${v}：欄選單`} onClick=${(e) => colMenu(e, c)}><${Icon} n="chevron-down" /></button>`}</th>`)}<th class="is-end"><button type="button" aria-label="加一欄" title="加一欄" onClick=${() => { put({ cols: [...t.cols, `數值 ${w}`], rows: t.rows.map((r) => [...r, '']) }); go(-1, w); }}><${Icon} n="plus" /></button></th></tr></thead>
    <tbody>${t.rows.map((row, r) => html`<tr key=${r}>${row.map((v, c) => html`<td key=${c}>${box1(r, c, v, `${t.cols[c]}，第 ${r + 1} 列`)}</td>`)}<td class="is-end">${h > 1 && html`<button type="button" aria-label=${`刪掉第 ${r + 1} 列`} title="刪掉這一列" onClick=${() => put({ ...t, rows: t.rows.filter((_, i) => i !== r) })}><${Icon} n="x" /></button>`}</td></tr>`)}</tbody></table>
    <button type="button" class="eb-dg-a" onClick=${() => { addRow(); go(h, 0); }}><${Icon} n="plus" />加一列</button></div>`;
}
const Types = ({ C, value, onPick, close }) => html`<div class="eb-types">${C.CHART_TYPES.map((t) => html`<button type="button" key=${t.type} class=${t.type === value ? 'is-on' : ''} aria-pressed=${t.type === value} title=${t.hint} onClick=${() => { onPick(t.type); close(); }}><${Icon} n=${t.icon} /><span>${t.name}</span></button>`)}</div>`;

function ChartBlock({ block, update, readOnly, selected }) {
  const box = useRef(), pic = useRef(), near = useNear(box), [C, err, again] = useHeavy('charts', load, near), data = block.data, ready = hasNumbers(data), [edit, setEdit] = useState(false), type = block.chartType || 'bar', open = !readOnly && (edit || !ready);
  const info = C?.CHART_TYPES.find((t) => t.type === type), set = (patch, label) => update(patch, { label });
  const pick = (t) => { const now = readData(data), blank = !now.rows.some((r) => r.some(Boolean)); set({ chartType: t, ...(blank && NEED[t] ? { data: [Object.fromEntries(NEED[t].map((k) => [k, '']))] } : {}) }, '換圖表'); };
  const more = () => [
    { label: '標題', icon: 'pencil', run: async () => { const v = await prompt({ title: '圖表標題', value: block.title || '' }); if (v !== null) set({ title: v.trim() || undefined }, '圖表標題'); } },
    { label: '單位', icon: 'ruler', hint: block.unit || '', run: async () => { const v = await prompt({ title: '數字的單位', value: block.unit || '', placeholder: '例如 元、公斤' }); if (v !== null) set({ unit: v.trim() || undefined }, '圖表單位'); } },
    ready && { label: '存成圖片', icon: 'download', run: () => C.downloadChart(pic.current, { name: block.title || '圖表' }).catch(() => toast('圖片沒有存成功，再試一次', { tone: 'bad' })) }
  ];
  return html`<${Box} kind="chart" ...${{ selected, readOnly }} tools=${C && html`<${Tool} n=${info?.icon || 'chart-column'} text=${info?.name || '圖表'} label="換圖表種類" onClick=${(e) => popover(e.currentTarget, ({ close }) => html`<${Types} C=${C} value=${type} onPick=${pick} close=${close} />`, { width: 340 })} />
      ${ready && html`<${Tool} n="pencil" label="改資料" on=${edit} onClick=${() => setEdit(!edit)} />`}<${More} items=${more} />`}>
    <div ref=${box}>${err ? html`<${Offline} what="圖表" again=${again} />` : !C ? html`<${Wait} h=${240} />` : ready ? html`<div ref=${pic} class="eb-pic"><${C.Chart} type=${type} data=${data} title=${block.title || undefined} unit=${block.unit || undefined} label=${block.title || info?.name} /></div>` : readOnly ? null : html`<p class="eb-tip">${ONE[type] || '填上數字，圖就會出現'}</p>`}
      ${open && C && html`<${DataGrid} data=${data} onChange=${(next) => { setEdit(true); update({ data: next }, { label: '圖表資料', merge: 'data' + block.id }); }} />`}</div></${Box}>`;
}
const say = (b) => { const { cols, rows } = readData(b.data); return [b.title, ...(hasNumbers(b.data) ? [cols.join('　'), ...rows.map((r) => r.join('　'))] : [])].filter(Boolean).join('\n'); };
defineBlock({ type: 'chart', name: '圖表', group: 'visual', icon: 'chart-column', keywords: 'chart graph 長條圖 折線圖 圓餅圖 統計 數據', View: ChartBlock, toText: say, turnInto: ['table'], from: (b) => (b.rows ? tableToChart(b) || {} : {}) });
