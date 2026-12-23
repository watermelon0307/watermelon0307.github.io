// 看資料：可以摺疊的樹、清單變表格、原始 JSON。輸入與輸出、變數的值都用它。
import { html, useState, useMemo } from '../../../core/lib.mjs';
import { Icon, IconBtn, Seg, copyText, toast, cx } from '../../../core/ui.mjs';

const isObj = (v) => v !== null && typeof v === 'object', MAX = 100;
const leaf = (v) => (v === null || v === undefined ? ['空的', 'is-null'] : typeof v === 'string' ? [v, 'is-text'] : typeof v === 'boolean' ? [v ? '是' : '否', 'is-bool'] : [String(v), 'is-num']);
// 一筆資料看標題就認得出來，不用一個一個點開
const nameOf = (v) => { const t = !Array.isArray(v) && (v.title || v.name || v.subject || v.text); return typeof t === 'string' ? t.replace(/\s+/g, ' ').slice(0, 40) : ''; };
const count = (v) => (Array.isArray(v) ? `${v.length} 筆` : `${Object.keys(v).length} 項`);
function Branch({ k, v, depth, path, names, onPick, nth }) {
  const [open, set] = useState(depth < 1), [all, setAll] = useState(false), obj = isObj(v), kids = obj ? Object.entries(v) : [], shown = all ? kids : kids.slice(0, MAX), title = names?.[k];
  const [text, cls] = obj ? [] : leaf(v), long = typeof v === 'string' && (v.length > 160 || v.includes('\n'));
  return html`<li class=${cx(obj && 'is-obj')}><div class="fe-j-r" style=${{ '--d': depth }}>${obj && kids.length ? html`<button type="button" class="fe-j-t" aria-expanded=${open} aria-label=${open ? '收起' : '展開'} onClick=${() => set(!open)}><${Icon} n=${open ? 'chevron-down' : 'chevron-right'} /></button>` : html`<span class="fe-j-t" />`}
    ${k !== undefined && html`<button type="button" class="fe-j-k" title=${onPick ? '放進選到的欄位' : `複製 ${path}`} onClick=${() => (onPick ? onPick(path) : copyText(`{{${path}}}`).then(() => toast('已複製變數')))}>${nth ? `第 ${nth} 筆` : title || k}${title && html`<small>${k}</small>`}</button>`}
    ${obj ? html`<em class=${nameOf(v) ? 'is-name' : ''}>${kids.length ? nameOf(v) || count(v) : '空的'}</em>` : html`<span class=${cx('fe-j-v', cls, long && !open && 'is-cut')} onClick=${long ? () => set(!open) : undefined}>${text}</span>`}</div>
    ${obj && open && kids.length > 0 && html`<ul>${shown.map(([a, b]) => html`<${Branch} key=${a} k=${a} v=${b} nth=${Array.isArray(v) && +a + 1} depth=${depth + 1} path=${Array.isArray(v) ? `${path}[${a}]` : path ? `${path}.${a}` : a} onPick=${onPick} />`)}${kids.length > shown.length && html`<li><button type="button" class="fe-more" onClick=${() => setAll(true)}>再顯示 ${kids.length - shown.length} 項</button></li>`}</ul>`}</li>`;
}
// 有沒有哪一份是「一排物件」：可以變成表格
function tableOf(v) { const list = Array.isArray(v) ? v : isObj(v) ? Object.values(v).find((x) => Array.isArray(x) && x.length && isObj(x[0]) && !Array.isArray(x[0])) : null; return Array.isArray(list) && list.length && isObj(list[0]) && !Array.isArray(list[0]) ? list : null; }
function Table({ rows }) {
  const cols = useMemo(() => { const s = new Set(); for (const r of rows.slice(0, 50)) if (isObj(r)) for (const k of Object.keys(r)) s.add(k); return [...s].slice(0, 16); }, [rows]), cell = (x) => (x === undefined ? '' : isObj(x) ? (Array.isArray(x) ? x.map((y) => (isObj(y) ? y.title || y.name || '…' : y)).join('、') : x.title || x.name || JSON.stringify(x)) : leaf(x)[0]);
  return html`<div class="fe-j-tb"><table><thead><tr>${cols.map((c) => html`<th key=${c}>${c}</th>`)}</tr></thead><tbody>${rows.slice(0, 200).map((r, i) => html`<tr key=${i}>${cols.map((c) => html`<td key=${c} title=${String(cell(r?.[c])).slice(0, 400)}>${cell(r?.[c])}</td>`)}</tr>`)}</tbody></table>${rows.length > 200 && html`<p class="fe-hint">只列前 200 筆，全部有 ${rows.length} 筆。</p>`}</div>`;
}
/** path：這份資料對應的變數開頭（例如 calendar），點欄位就能複製變數。names：欄位代號 → 名稱 */
export function Json({ value, path = '', names, onPick, title }) {
  const rows = tableOf(value), [mode, setMode] = useState('tree'), at = mode === 'table' && !rows ? 'tree' : mode, raw = () => JSON.stringify(value, null, 2);
  if (value === undefined || value === null || (isObj(value) && !Object.keys(value).length)) return html`<div class="fe-j"><p class="fe-none">${title ? `${title}是空的` : '沒有資料'}</p></div>`;
  return html`<div class="fe-j"><header>${title && html`<b>${title}</b>`}<${Seg} size="s" value=${at} options=${[{ v: 'tree', label: '樹狀' }, ...(rows ? [{ v: 'table', label: '表格' }] : []), { v: 'raw', label: 'JSON' }]} onChange=${setMode} label="怎麼看" /><${IconBtn} n="copy" size="s" label="複製 JSON" onClick=${() => copyText(raw()).then(() => toast('已複製'))} /></header>
    ${at === 'raw' ? html`<pre class="fe-j-raw">${raw().slice(0, 60000)}</pre>` : at === 'table' ? html`<${Table} rows=${rows} />` : html`<ul class="fe-j-l">${isObj(value) ? Object.entries(value).slice(0, MAX).map(([k, v]) => html`<${Branch} key=${k} k=${k} v=${v} nth=${Array.isArray(value) && +k + 1} depth=${0} names=${names} path=${path ? (Array.isArray(value) ? `${path}[${k}]` : `${path}.${k}`) : k} onPick=${onPick} />`) : html`<${Branch} v=${value} depth=${0} path=${path} />`}</ul>`}</div>`;
}
