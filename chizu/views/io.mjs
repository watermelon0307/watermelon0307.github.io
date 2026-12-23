// 匯出與匯入：CSV、Excel、JSON、Markdown。匯入會先猜每一欄的型別，讓人看過、改過再放進來。
import { html, useState, useMemo } from '../core/lib.mjs';
import { cx, Icon, Btn, Check, Field, Select, Seg, Toggle, Empty, Note, sheet, toast, download, pickFiles, copyText, useFileDrop } from '../core/ui.mjs';
import { store } from '../core/store.mjs';
import { decodeText, toDelimited } from '../calc/csv.mjs';
import { detectTable, jsonToRows, readJson } from '../calc/data.mjs';
import { today } from '../core/time.mjs';
import { inferType, TYPES, TYPE_GROUPS, typeInfo, newField, convertColumn, isComputed, isReadonly, isEmpty, toExport, toText, iconFor, uniqueName } from './fields.mjs';
import { applyView } from './filter.mjs';
import { problemsOf, hasRange, sameKey, say } from './rules.mjs';
import { shownFields } from './source.mjs';

// ---------- 匯出 ----------
export const EXPORTS = [{ id: 'csv', name: 'CSV', hint: '每個試算表都能開' }, { id: 'xlsx', name: 'Excel', hint: '保留數字和日期' }, { id: 'json', name: 'JSON', hint: '給程式用' }, { id: 'md', name: 'Markdown 表格', hint: '貼進筆記' }, { id: 'copy', name: '複製成表格', hint: '直接貼到別的地方' }];
const fileName = (s) => (s || '資料').replace(/[\\/:*?"<>|]/g, ' ').trim().slice(0, 60);
const mdCell = (s) => String(s).replace(/\|/g, '\\|').replace(/\n/g, '<br>');
export function tableOf(source, view, { query = '', all = false } = {}) { const items = applyView(source, view, { query }).items, fields = [source.fields[0], ...(all ? source.fields.slice(1) : shownFields(source, view))]; return { items, fields, rows: items.map((it) => fields.map((f) => toExport(f, source.get(it, f.id), source))) }; }
/** JSON 用的值：數字是數字、清單是清單，看得到名稱而不是代號 */
export function plainValue(source, f, v) { if (isEmpty(v) && v !== false) return null; if (['number', 'currency', 'percent', 'progress', 'rating', 'vote', 'duration', 'check', 'json', 'daterange', 'date', 'location'].includes(f.type)) return v; if (['formula', 'rollup'].includes(f.type)) return typeof v === 'object' && !Array.isArray(v) ? null : v; const s = toExport(f, v, source); return ['multi', 'tags', 'person', 'relation'].includes(f.type) ? s.split('、') : s; }
export function toMarkdown(source, view, o) { const { fields, rows } = tableOf(source, view, o), num = fields.map((f) => ['number', 'currency', 'percent'].includes(f.type)); return [`| ${fields.map((f) => mdCell(f.name)).join(' | ')} |`, `| ${num.map((n) => (n ? '---:' : '---')).join(' | ')} |`, ...rows.map((r) => `| ${r.map(mdCell).join(' | ')} |`)].join('\n'); }
async function toXlsx(source, view, o) {
  const [{ toXLSX }, { textRaw }, { colName }] = await Promise.all([import('../calc/sheet.mjs'), import('../calc/input.mjs'), import('../calc/refs.mjs')]), { items, fields } = tableOf(source, view, o);
  const cell = (f, v) => (isEmpty(v) && v !== false ? null : typeof v === 'number' ? (f.type === 'percent' || f.type === 'progress' ? v + '%' : f.as === 'percent' ? +(v * (f.type === 'rollup' ? 1 : 100)).toFixed(2) + '%' : v) : f.type === 'date' ? toExport(f, v, source) : textRaw(toExport(f, v, source)));
  return toXLSX({ sheets: [{ name: fileName(view.name || source.name).slice(0, 31), cells: [fields.map((f) => textRaw(f.name)), ...items.map((it) => fields.map((f) => cell(f, source.get(it, f.id))))], widths: Object.fromEntries(fields.map((f, i) => [colName(i), f.main ? 260 : typeInfo(f.type).width])), freeze: { rows: 1, cols: 1 } }] });
}
export async function exportView(source, view, format, o = {}) {
  const name = fileName(`${source.name}${view.name && view.name !== typeInfo(view.type).name ? ` ${view.name}` : ''} ${today()}`);
  try {
    if (format === 'copy' || format === 'md') { const md = toMarkdown(source, view, o); if (format === 'md') download(md, name + '.md', 'text/markdown'); else { const { fields, rows } = tableOf(source, view, o); await copyText(toDelimited([fields.map((f) => f.name), ...rows], '\t', { newline: '\n' })); toast(`已複製 ${rows.length} 筆`); return; } }
    if (format === 'csv') { const { fields, rows } = tableOf(source, view, o); download('\uFEFF' + toDelimited([fields.map((f) => f.name), ...rows], ',', { guard: true }), name + '.csv', 'text/csv'); }
    if (format === 'json') { const { items, fields } = tableOf(source, view, { ...o, all: true }); download(JSON.stringify(items.map((it) => Object.fromEntries(fields.map((f) => [f.name, plainValue(source, f, source.get(it, f.id))]))), null, 2), name + '.json', 'application/json'); }
    if (format === 'xlsx') download(await toXlsx(source, view, o), name + '.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    toast('已匯出');
  } catch (e) { console.warn(e); toast('匯出沒有成功：' + (e.message || '再試一次'), { tone: 'bad' }); }
}

// ---------- 讀檔 ----------
export const ACCEPT = '.csv,.tsv,.txt,.md,.markdown,.json,.xlsx,text/csv,application/json';
const trimTable = (rows) => { const has = (r) => r.some((c) => String(c ?? '').trim()), body = rows.filter(has), w = Math.max(0, ...body.map((r) => r.reduce((n, c, i) => (String(c ?? '').trim() ? i + 1 : n), 0))); return body.map((r) => Array.from({ length: w }, (_, i) => (r[i] === null || r[i] === undefined ? '' : String(r[i])))); };
// 第一列像不像欄名：都有字、不重複、沒有數字，而且底下看起來不太一樣
const looksHead = (rows) => { const h = rows[0] || []; return rows.length > 1 && h.every((c) => c.trim() && c.length < 40 && !/^[\d.,%$/-]+$/.test(c.trim())) && new Set(h).size === h.length; };
const make = (name, rows, header, sheets) => ({ name, rows, header, sheets });
/** 檔案或貼上的文字 → { name, rows:[[字]], header, sheets? }；看不出表格就丟出白話錯誤。 */
export async function readTable(input, name = '') {
  if (typeof input !== 'string') {
    const file = input, base = file.name.replace(/\.[^.]+$/, ''), bytes = new Uint8Array(await file.arrayBuffer()); if (!bytes.length) throw new Error('這個檔案是空的。');
    if (/\.xlsx$/i.test(file.name) || (bytes[0] === 0x50 && bytes[1] === 0x4b)) {
      const [{ fromXLSX, Book }, { colName }] = await Promise.all([import('../calc/sheet.mjs'), import('../calc/refs.mjs')]), data = fromXLSX(bytes), book = new Book(data, { now: new Date() }), sheets = book.sheets.map((s) => ({ name: s.name, rows: s.used.rows && s.used.cols ? trimTable(s.texts(`A1:${colName(s.used.cols - 1)}${s.used.rows}`)) : [] })).filter((s) => s.rows.length); if (!sheets.length) throw new Error('這個 Excel 檔裡沒有資料。'); return make(sheets[0].name && !/^(sheet|工作表)\s*\d*$/i.test(sheets[0].name) ? sheets[0].name : base, sheets[0].rows, looksHead(sheets[0].rows), sheets);
    }
    if (/\.(xls|numbers|ods)$/i.test(file.name)) throw new Error('這種格式讀不了，先另存成 .xlsx 或 .csv 再試。'); return readTable(decodeText(bytes).text, base);
  }
  const text = input.trim(); if (!text) throw new Error('沒有內容可以匯入。');
  if (/^[[{]/.test(text)) { const j = readJson(text); if (j.ok) { const v = j.value, list = Array.isArray(v) ? v : Object.values(v).find((x) => Array.isArray(x) && x.length && typeof x[0] === 'object') || v; if (v?.chizu === 'database') return { own: v, name: v.name, rows: [], header: true }; const { columns, rows } = jsonToRows(list); if (rows.length) return make(name, trimTable([...(columns ? [columns.map((c) => c.title || c.key || c)] : []), ...rows]), !!columns); } }
  const t = detectTable(text); if (t?.rows?.length && (t.rows[0].length > 1 || t.rows.length > 1)) { const rows = trimTable(t.rows); return make(name, rows, t.header ?? looksHead(rows)); }
  const lines = text.split(/\n/).map((s) => s.replace(/^\s*(?:[-*•]|\d+[.、)])\s*/, '').trim()).filter(Boolean); if (lines.length > 1) return make(name, lines.map((l) => [l]), false); throw new Error('看不出表格。每一列放一筆，欄位用逗號或 Tab 分開。');
}

// ---------- 對欄位 ----------
const TITLE_RE = /^(名稱|標題|姓名|品名|項目|書名|片名|題目|主題|任務|名字|商品|歌名|店名|name|title)$/i;
/** 每一欄放到哪裡：{ i, name, to:'title'|'new'|'skip'|欄位id, def } */
export function planImport(table, source) {
  const head = table.header ? table.rows[0] : table.rows[0].map((_, i) => (i ? `欄 ${i + 1}` : '名稱')), body = table.header ? table.rows.slice(1) : table.rows, seen = [], plan = head.map((h, i) => { const name = uniqueName(h.trim() || `欄 ${i + 1}`, seen); seen.push(name); const values = body.map((r) => r[i] ?? ''), hit = source?.fields.find((f) => f.name.trim().toLowerCase() === name.toLowerCase() && (f.main || !isComputed(f))); return { i, name, to: hit ? (hit.main ? 'title' : hit.id) : 'new', def: newField('text', { ...inferType(values, name), name }) }; });
  if (!plan.some((p) => p.to === 'title')) { const t = plan.find((p) => p.to === 'new' && TITLE_RE.test(p.name)) || plan.find((p) => p.to === 'new' && ['text', 'longtext'].includes(p.def.type)) || plan.find((p) => p.to === 'new'); if (t) t.to = 'title'; }
  return { plan, body };
}
/** 放進去之前先看哪幾列不行：重複、必填沒填、超出範圍 → [{ row 第幾列（0 起算）, title, text }]。只看現有欄位的規定，不會改到資料 */
export function importProblems(source, body, plan, { match = false } = {}) {
  const now = source.again?.() || source, cols = plan.filter((p) => p.to !== 'skip' && p.to !== 'new').map((p) => { const raw = body.map((r) => r[p.i] ?? ''); return p.to === 'title' ? ['title', raw.map((s) => s.trim())] : [p.to, convertColumn({ type: 'text' }, now.field(p.to), raw, now).values]; });
  const rules = now.fields.filter((f) => f.unique || f.required || hasRange(f)); if (!rules.length) return []; const names = new Map(match ? now.items.map((o) => [String(o.title || '').trim().toLowerCase(), o.id]) : []), mine = new Map(), uniq = rules.filter((f) => f.unique), had = new Map(uniq.map((f) => [f.id, new Map(now.items.map((o) => [sameKey(f, now.get(o, f.id), now), o]))])), out = [], bare = { fields: rules.map((f) => ({ ...f, unique: false })), items: [], get: () => null };
  body.forEach((_, i) => {
    const v = Object.fromEntries(cols.map(([id, l]) => [id, l[i]])), old = v.title && names.get(v.title.toLowerCase()); let bad = problemsOf(bare, old ? Object.fromEntries(Object.entries(v).filter(([k, x]) => k !== 'title' && !isEmpty(x))) : v, { whole: !old })[0]?.text;
    if (!bad) for (const f of uniq) { const x = v[f.main ? 'title' : f.id]; if (isEmpty(x) || (old && f.main)) continue; const k = sameKey(f, x, now), hit = had.get(f.id).get(k), twin = mine.get(f.id + '|' + k); if (hit && hit.id !== old) bad = say.taken(f, x, hit, now); else if (twin !== undefined) bad = `「${f.name}」和第 ${twin + 1} 列一樣，都是 ${toText(f, x, now)}。`; if (bad) break; mine.set(f.id + '|' + k, i); }
    if (bad) out.push({ row: i, title: v.title || '', text: bad });
  }); return out;
}
/** 照計畫把資料放進來源，整批一步可復原。match：同名的就更新，不另外新增。skip：這幾列不要放。放不進去的（重複、必填沒填、超出範圍）會丟出白話的錯，整批都不會進去 */
export function applyImport(source, body, plan, { match = false, label = '匯入資料', skip = [] } = {}) {
  let out = { added: 0, updated: 0, lost: 0 }; if (skip.length) { const no = new Set(skip); body = body.filter((_, i) => !no.has(i)); }
  store.tx(label, () => {
    const cols = []; for (const p of plan) { if (p.to === 'skip') continue; const raw = body.map((r) => r[p.i] ?? ''); if (p.to === 'title') { cols.push(['title', raw.map((s) => s.trim())]); continue; } const cur = p.to === 'new' ? { ...p.def, name: p.name } : source.field(p.to), r = convertColumn({ type: 'text' }, cur, raw, source.again()); out.lost += r.lost; if (p.to === 'new') { const f = source.addField(r.field); cols.push([f.id, r.values]); } else { if ((r.field.options?.length || 0) > (cur.options?.length || 0)) source.updateField(cur.id, { options: r.field.options }); cols.push([cur.id, r.values]); } }
    const now = source.again(), names = new Map(match ? now.items.map((o) => [String(o.title || '').trim().toLowerCase(), o.id]) : []), rows = body.map((_, i) => Object.fromEntries(cols.map(([id, v]) => [id, v[i]]))), fresh = [], old = [];
    for (const r of rows) { const id = r.title && names.get(r.title.toLowerCase()); if (id) for (const [f, v] of Object.entries(r)) { if (f !== 'title' && !isEmpty(v)) old.push({ id, field: f, value: v }); } else fresh.push(r); if (id) out.updated++; } if (old.length) now.setMany(old); if (fresh.length) out.added = now.createMany(fresh, { label, strict: true }).length;
  });
  return out;
}

const TYPE_CHOICES = TYPE_GROUPS.flatMap(([, l]) => l).filter((t) => !['relation', 'rollup', 'formula', 'autonumber', 'created', 'updated', 'file', 'vote'].includes(t)).map((t) => ({ v: 'new:' + t, label: TYPES[t].name, icon: TYPES[t].icon }));
/** 匯入前的對照表：每一欄放哪裡、是什麼型別。onDone({ plan, body, match }) */
export function ImportTable({ table, source, onDone, ok = '匯入', busy, children }) {
  const [t, setT] = useState(table), [header, setHeader] = useState(table.header), base = useMemo(() => planImport({ ...t, header }, source), [t, header]), [over, setOver] = useState({}), [match, setMatch] = useState(false), plan = base.plan.map((p) => ({ ...p, ...over[p.i] })), body = base.body, put = (i, p) => setOver((o) => { const next = { ...o, [i]: { ...o[i], ...p } }; if (p.to === 'title') for (const x of plan) if (x.i !== i && x.to === 'title') next[x.i] = { ...next[x.i], to: 'new' }; return next; });
  const targets = [{ v: 'title', label: source ? source.fields[0].name : '當作名稱', icon: 'type' }, ...(source ? source.fields.filter((f) => !f.main && !isReadonly(f)).map((f) => ({ v: f.id, label: f.name, icon: iconFor(f) })) : []), ...TYPE_CHOICES.map((c) => (source ? { ...c, label: `新欄位：${c.label}` } : c))], choose = (p, v) => (v.startsWith('new:') ? put(p.i, { to: 'new', def: newField(v.slice(4), { name: p.name }) }) : put(p.i, { to: v })), sample = (p) => [...new Set(body.map((r) => r[p.i]).filter((s) => String(s || '').trim()))].slice(0, 4).join('、');
  return html`<div class="vw-imp">${children}${t.sheets?.length > 1 && html`<${Field} label="工作表"><${Select} label="工作表" value=${t.rows === t.sheets[0].rows ? 0 : t.sheets.findIndex((s) => s.rows === t.rows)} options=${t.sheets.map((s, i) => ({ v: i, label: s.name, sub: `${s.rows.length} 列` }))} onChange=${(i) => { setT({ ...t, rows: t.sheets[i].rows }); setHeader(looksHead(t.sheets[i].rows)); setOver({}); }} /></${Field}>`}
    <${Field} label="第一列是欄名" row><${Toggle} on=${header} label="第一列是欄名" onChange=${(v) => { setHeader(v); setOver({}); }} /></${Field}>
    <div class="vw-cols">${plan.map((p) => { const off = p.to === 'skip'; return html`<div class=${cx('vw-col', off && 'is-off')} key=${p.i}><${Check} size="s" on=${!off} label=${`匯入「${p.name}」`} onChange=${(v) => put(p.i, { to: v ? 'new' : 'skip' })} /><span><b>${p.name}</b><small>${sample(p) || '這一欄是空的'}</small></span>${!off && html`<${Select} size="s" label="放到" value=${p.to === 'new' ? 'new:' + p.def.type : p.to} options=${targets} onChange=${(v) => choose(p, v)} />`}</div>`; })}</div>
    ${source?.items.length > 0 && html`<${Field} label="遇到同名的"><${Seg} block value=${match ? 'update' : 'add'} onChange=${(v) => setMatch(v === 'update')} options=${[{ v: 'add', label: '照樣新增' }, { v: 'update', label: '更新原本的' }]} /></${Field}>`}${body.length > 20000 && html`<${Note} tone="warn">有 ${body.length} 筆，放進來要一點時間。</${Note}>`}
    <footer class="vw-foot"><${Btn} kind="primary" block busy=${busy} disabled=${!body.length} onClick=${() => onDone({ plan, body, match })}>${ok} ${body.length} 筆</${Btn}></footer></div>`;
}
/** 選檔案或貼上 → 讀成表格。onTable(table)、onError(白話) 由呼叫的人處理。 */
export function PickTable({ onTable }) {
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false), [text, setText] = useState(''), read = async (x) => { setBusy(true); setErr(''); try { onTable(await readTable(x)); } catch (e) { setErr(e.message); } setBusy(false); };
  return html`<div class="vw-pickt"><${FileBox} onFile=${read} busy=${busy} /><textarea class="cz-area" rows="4" placeholder="或把表格貼在這裡" aria-label="貼上表格" value=${text} onInput=${(e) => setText(e.target.value)} onPaste=${(e) => { const t = e.clipboardData.getData('text/html').includes('<table') ? e.clipboardData.getData('text/html') : e.clipboardData.getData('text/plain'); if (t.trim()) { e.preventDefault(); read(t); } }} />${err && html`<${Note} tone="bad">${err}</${Note}>`}${text.trim() && html`<footer class="vw-foot"><${Btn} kind="primary" block busy=${busy} onClick=${() => read(text)}>讀取表格</${Btn}></footer>`}</div>`;
}
function FileBox({ onFile, busy }) { const ref = useMemo(() => ({ current: null }), []); useFileDrop(ref, ({ files, text, html: h }) => { if (files?.[0]) onFile(files[0]); else if (h || text) onFile(h || text); }); return html`<button type="button" class="vw-filebox" disabled=${busy} ref=${ref} onClick=${async () => { const [f] = await pickFiles({ accept: ACCEPT }); if (f) onFile(f); }}><${Icon} n="upload" size=${24} /><b>${busy ? '讀取中…' : '選檔案'}</b><small>CSV、Excel、JSON、Markdown</small></button>`; }

/** 匯入到現有的資料庫 */
export function importInto(source) { return sheet(({ close }) => html`<${IntoSheet} source=${source} close=${close} />`, { title: `匯入到「${source.name}」`, size: 'm', center: true }).done; }
function IntoSheet({ source, close }) {
  const [table, setTable] = useState(null), [stuck, setStuck] = useState(null), done = ({ plan, body, match, skip }) => { const bad = skip ? [] : importProblems(source, body, plan, { match }); if (bad.length) return setStuck({ plan, body, match, bad }); try { const r = applyImport(source, body, plan, { match, skip }); close(r); toast(`${[r.added && `新增 ${r.added} 筆`, r.updated && `更新 ${r.updated} 筆`].filter(Boolean).join('、') || '沒有新的資料'}${r.lost ? `，有 ${r.lost} 格看不懂留空` : ''}`, { undo: true }); } catch (e) { toast(e.message, { tone: 'warn' }); } };
  if (stuck) return html`<${Stuck} ...${stuck} onBack=${() => setStuck(null)} onGo=${() => done({ ...stuck, skip: stuck.bad.map((b) => b.row) })} />`;
  if (!table) return html`<${PickTable} onTable=${setTable} />`; if (table.own) return html`<${Empty} icon="database" title="這是一整個資料庫的備份" text="到資料庫首頁的「匯入」把它放回來。" action=${html`<${Btn} onClick=${() => setTable(null)}>換一個檔案</${Btn}>`} />`; return html`<${ImportTable} table=${table} source=${source} onDone=${done} />`;
}
/** 有幾列放不進去：說清楚是哪幾列、跟誰重複，再選要不要跳過 */
function Stuck({ body, bad, onBack, onGo }) {
  const ok = body.length - bad.length;
  return html`<div class="vw-imp"><${Note} tone="warn">有 ${bad.length} 筆放不進去${ok ? `，其他 ${ok} 筆沒問題` : ''}。</${Note}><ul class="vw-dupes">${bad.slice(0, 60).map((b) => html`<li key=${b.row}><b>${b.title || `第 ${b.row + 1} 列`}</b><span>${b.text}</span></li>`)}</ul>${bad.length > 60 && html`<p class="cz-dim">還有 ${bad.length - 60} 筆。</p>`}
    <footer class="vw-foot">${ok > 0 && html`<${Btn} kind="primary" block onClick=${onGo}>跳過這 ${bad.length} 筆，放進其他 ${ok} 筆</${Btn}>`}<${Btn} block onClick=${onBack}>回去改</${Btn}></footer></div>`;
}
