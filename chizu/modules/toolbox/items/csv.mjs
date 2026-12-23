// 表格檔：打開就是一張表，亂碼（Big5）自動認；要什麼格式再轉出去。
import { html, useState, useMemo } from '../../../core/lib.mjs';
import { Btn, IconBtn, Icon, Search, Toggle, Select, menu, toast, download } from '../../../core/ui.mjs';
import { parseDelimited, toDelimited, detectDelimiter } from '../../../calc/csv.mjs';
import { detectTable, csvToJson, jsonToRows, readJson } from '../../../calc/data.mjs';
import { Code, DropZone, useKept, readText, copy } from '../parts.mjs';
import { has } from '../../../core/find.mjs';

const DELIMS = [{ v: ',', label: '逗號' }, { v: '\t', label: 'Tab' }, { v: ';', label: '分號' }, { v: '|', label: '直線 |' }];
/** JSON、CSV、TSV、從網頁或 Excel 複製來的表格，都變成一列一列 */
export function readTable(text) {
  if (/^\s*[[{]/.test(text)) { const r = readJson(text); if (r.ok) { const t = jsonToRows(r.value); const rows = Array.isArray(t) ? t : t?.rows; if (rows?.length) return { rows, header: true, delimiter: ',' }; } }
  if (/<table|^\s*\|.*\|/im.test(text)) { const t = detectTable(text); if (t) return { rows: t.rows, header: !!t.header, delimiter: ',' }; }
  const delimiter = detectDelimiter(text) || ',', { rows } = parseDelimited(text, { delimiter }); return { rows: rows.filter((r) => r.some((c) => c !== '')), header: true, delimiter };
}
const markdown = (rows) => { const cell = (c) => String(c ?? '').replace(/\|/g, '\\|').replace(/\n/g, '<br>'), line = (r) => `| ${r.map(cell).join(' | ')} |`; return [line(rows[0]), `| ${rows[0].map(() => '---').join(' | ')} |`, ...rows.slice(1).map(line)].join('\n'); };
export function Csv() {
  const [table, setTable] = useKept('csv.table', null), [text, setText] = useKept('csv.text', ''), [q, setQ] = useState(''), [sort, setSort] = useState(null), [n, setN] = useState(200);
  const take = (raw, name = '貼上的表格', encoding) => { const t = readTable(raw); if (!t.rows.length) return toast('裡面沒有資料', { tone: 'warn' }); setTable({ ...t, name, raw, encoding }); setText(''); setSort(null); setQ(''); setN(200); };
  const open = async (files) => { const f = files[0]; try { if (/\.xlsx$/i.test(f.name)) { const { fromXLSX, Book } = await import('../../../calc/sheet.mjs'), s = new Book(await fromXLSX(new Uint8Array(await f.arrayBuffer())), { now: new Date() }).sheets[0], b = s.bounds(), rows = Array.from({ length: b.r2 + 1 }, (_, r) => Array.from({ length: b.c2 + 1 }, (_, c) => s.textAt(r, c))); setTable({ rows, header: true, delimiter: ',', name: f.name }); } else { const t = await readText(f); take(t.text, f.name, t.encoding); } } catch (e) { toast(e.message || '這個檔案打不開', { tone: 'bad' }); } };
  const width = useMemo(() => (table ? table.rows.reduce((m, r) => Math.max(m, r.length), 0) : 0), [table]), head = table ? (table.header ? table.rows[0] : Array.from({ length: width }, (_, i) => `第 ${i + 1} 欄`)) : [];
  const body = useMemo(() => {
    if (!table) return []; const w = q.trim().toLowerCase(); let list = (table.header ? table.rows.slice(1) : table.rows).filter((r) => !w || r.some((c) => has(c == null ? '' : String(c), w)));
    if (sort) { const num = (v) => { const x = Number(String(v ?? '').replace(/[,$%\s]/g, '')); return String(v ?? '').trim() && Number.isFinite(x) ? x : null; }, order = new Intl.Collator('zh-Hant-TW', { numeric: true }); list = [...list].sort((a, b) => { const x = num(a[sort.i]), y = num(b[sort.i]); return (x !== null && y !== null ? x - y : order.compare(String(a[sort.i] ?? ''), String(b[sort.i] ?? ''))) * sort.dir; }); }
    return list;
  }, [table, q, sort]);
  if (!table) return html`<div class="tb-start"><${DropZone} icon="table" title="打開表格檔" sub="CSV、TSV、Excel、JSON" accept=".csv,.tsv,.txt,.xlsx,.json" onFiles=${open} /><p class="tb-or">或貼上</p><${Code} rows=${7} plain value=${text} onInput=${setText} onDrop=${open} label="貼上表格" placeholder="從 Excel、網頁或信裡複製過來的表格都可以" />${text.trim() && html`<${Btn} kind="primary" onClick=${() => take(text)}>看成表格</${Btn}>`}</div>`;
  const rows = () => [head.map((h) => String(h ?? '')), ...body.map((r) => Array.from({ length: width }, (_, i) => String(r[i] ?? '')))], name = table.name.replace(/\.[^.]+$/, '') || '表格';
  const excel = async () => { const { Book, toXLSX } = await import('../../../calc/sheet.mjs'), b = new Book(null); b.sheets[0].setMany('A1', rows().map((r, i) => (i ? r.map((c) => (/^-?\d+(\.\d+)?$/.test(c) && !/^0\d/.test(c) && c.length < 16 ? Number(c) : /^[=+\-@]/.test(c) ? "'" + c : c)) : r))); download(await toXLSX(b), name + '.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); };
  const json = () => JSON.stringify(csvToJson(toDelimited(rows(), ','), { header: true, typed: true }), null, 2);
  const out = (e) => menu(e, [{ label: 'CSV（Excel 打開不會亂碼）', icon: 'table', run: () => download('\ufeff' + toDelimited(rows(), ','), name + '.csv', 'text/csv;charset=utf-8') }, { label: 'Excel', icon: 'sheet', run: excel }, { label: 'JSON', icon: 'braces', run: () => download(json(), name + '.json', 'application/json') }, { label: 'TSV', icon: 'table', run: () => download(toDelimited(rows(), '\t'), name + '.tsv', 'text/tab-separated-values;charset=utf-8') }, '-', { label: '複製成 Markdown 表格', icon: 'copy', run: () => copy(markdown(rows())) }, { label: '複製，貼到試算表', icon: 'copy', run: () => copy(toDelimited(rows(), '\t')) }, { label: '複製成 JSON', icon: 'copy', run: () => copy(json()) }], { title: '轉成' });
  const change = (delimiter) => { const parsed = parseDelimited(table.raw, { delimiter }).rows; setTable({ ...table, delimiter, rows: parsed }); };
  return html`<div class="tb-csv"><header><div><b>${table.name}</b><small>${body.length.toLocaleString()} 列、${width} 欄${table.encoding === 'big5' ? '・原本是 Big5，已經轉好了' : ''}</small></div><${Btn} kind="primary" icon="download" onClick=${out}>轉成…</${Btn}><${IconBtn} n="x" label="換一份" onClick=${() => setTable(null)} /></header>
    <div class="tb-line"><${Search} value=${q} onInput=${setQ} placeholder="在表格裡找" />${table.raw && html`<${Select} label="用什麼隔開" value=${table.delimiter} options=${DELIMS} onChange=${change} />`}<label class="tb-tog"><span>第一列是標題</span><${Toggle} on=${table.header} label="第一列是標題" onChange=${(header) => setTable({ ...table, header })} /></label></div>
    <div class="tb-table"><table><thead><tr>${head.map((h, i) => html`<th key=${i} aria-sort=${sort?.i === i ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none'}><button type="button" onClick=${() => setSort(sort?.i !== i ? { i, dir: 1 } : sort.dir > 0 ? { i, dir: -1 } : null)}>${h || `第 ${i + 1} 欄`}${sort?.i === i && html`<${Icon} n=${sort.dir > 0 ? 'chevron-up' : 'chevron-down'} />`}</button></th>`)}</tr></thead><tbody>${body.slice(0, n).map((r, k) => html`<tr key=${k}>${head.map((_, i) => html`<td key=${i} class=${/^-?[\d,.]+%?$/.test(String(r[i] ?? '')) ? 'is-num' : ''}>${r[i]}</td>`)}</tr>`)}</tbody></table>${!body.length && html`<p class="tb-hint">沒有符合「${q}」的列。</p>`}</div>
    ${body.length > n && html`<${Btn} kind="plain" onClick=${() => setN(n + 500)}>再多看 500 列（還有 ${(body.length - n).toLocaleString()}）</${Btn}>`}</div>`;
}
