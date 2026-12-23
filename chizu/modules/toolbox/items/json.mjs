// JSON：左邊貼，右邊馬上整理好；錯了會說在第幾行，能修就幫忙修。
import { html, useState, useMemo, useRef } from '../../../core/lib.mjs';
import { Btn, IconBtn, Icon, Seg, Input, Select, download, cx } from '../../../core/ui.mjs';
import { readJson, jsonToYaml, jsonToCsv } from '../../../calc/data.mjs';
import { Two, Pane, Code, CopyBtn, Bad, useKept, openText, copy } from '../parts.mjs';
import { queryJson, readLoose, sizeOf, sortKeys, toTypes } from '../logic/json.mjs';

const VIEWS = [{ v: 'text', label: '整理好', ext: 'json' }, { v: 'tree', label: '樹狀' }, { v: 'csv', label: 'CSV', ext: 'csv' }, { v: 'yaml', label: 'YAML', ext: 'yaml' }, { v: 'types', label: '型別', ext: 'ts' }];
const SAMPLE = '{\n  "店名": "起司屋",\n  "營業": true,\n  "菜單": [\n    { "名稱": "起司蛋糕", "價格": 120, "標籤": ["甜點"] },\n    { "名稱": "奶油濃湯", "價格": 95 }\n  ]\n}';

function Leaf({ v }) { return v === null ? html`<i class="is-nil">null</i>` : typeof v === 'string' ? html`<i class="is-str">${JSON.stringify(v.length > 400 ? v.slice(0, 400) + '…' : v)}</i>` : html`<i class="is-num">${String(v)}</i>`; }
function Node({ name, value, path, depth }) {
  const many = value !== null && typeof value === 'object', list = many ? (Array.isArray(value) ? value.map((v, i) => [i, v]) : Object.entries(value)) : [], [open, setOpen] = useState(depth < 2 && list.length < 60), [n, setN] = useState(100), at = (k) => (typeof k === 'number' ? `${path}[${k}]` : /^[\p{L}_$][\p{L}\p{N}_$]*$/u.test(k) ? `${path}.${k}` : `${path}[${JSON.stringify(k)}]`);
  return html`<li><div class="tb-node">${many ? html`<button type="button" class="tb-fold" aria-expanded=${open} aria-label=${open ? '收起來' : '打開'} onClick=${() => setOpen(!open)}><${Icon} n=${open ? 'chevron-down' : 'chevron-right'} /></button>` : html`<span class="tb-fold" />`}<button type="button" class="tb-key" title="複製路徑" onClick=${() => copy(path, '路徑複製好了')}>${name}</button>${many ? html`<small>${Array.isArray(value) ? `${list.length} 項` : `${list.length} 個欄位`}</small>` : html`<${Leaf} v=${value} />`}</div>
    ${many && open && html`<ul>${list.slice(0, n).map(([k, v]) => html`<${Node} key=${k} name=${k} value=${v} path=${at(k)} depth=${depth + 1} />`)}${list.length > n && html`<li><${Btn} size="s" kind="plain" onClick=${() => setN(n + 500)}>還有 ${list.length - n} 項</${Btn}></li>`}</ul>`}</li>`;
}
export function Json() {
  const [text, setText] = useKept('json.text', ''), [view, setView] = useKept('json.view', 'text'), [path, setPath] = useKept('json.path', ''), [indent, setIndent] = useKept('json.indent', 2), [sorted, setSorted] = useKept('json.sorted', false), area = useRef();
  const read = useMemo(() => (text.trim() ? readJson(text) : null), [text]), fixed = useMemo(() => { if (!read || read.ok) return null; try { return readLoose(text); } catch { return null; } }, [read]);
  const found = useMemo(() => { if (!read?.ok) return null; if (!path.trim()) return { value: read.value }; try { const hits = queryJson(read.value, path); return hits.length ? { value: hits.length === 1 ? hits[0].value : hits.map((h) => h.value), count: hits.length } : { none: true }; } catch (e) { return { error: e.message }; } }, [read, path]);
  const value = found && 'value' in found ? (sorted ? sortKeys(found.value) : found.value) : undefined;
  const out = useMemo(() => { if (value === undefined || view === 'tree') return { text: '' }; try { return { text: view === 'csv' ? jsonToCsv(value, { guard: true }) : view === 'yaml' ? jsonToYaml(value) : view === 'types' ? toTypes(value) : JSON.stringify(value, null, indent === 't' ? '\t' : indent) ?? '' }; } catch (e) { return { text: '', error: e.message || '這份資料排不成這種格式。' }; } }, [value, view, indent]);
  const jump = () => { const el = area.current; el.focus(); el.setSelectionRange(read.pos, Math.min(text.length, read.pos + 1)); const line = parseFloat(getComputedStyle(el).lineHeight); el.scrollTop = Math.max(0, (read.line - 4) * line); }, ext = VIEWS.find((x) => x.v === view).ext;
  const save = () => download(view === 'csv' ? '\ufeff' + out.text : out.text, 'data.' + ext, 'text/plain;charset=utf-8');
  return html`<${Two}><${Pane} title="原本的" actions=${html`<${Btn} size="s" kind="plain" icon="folder-open" onClick=${() => openText('.json,.txt,.geojson,.har,application/json', (f) => setText(f.text))}>開檔案</${Btn}>${text ? html`<${IconBtn} n="x" label="清空" onClick=${() => setText('')} />` : html`<${Btn} size="s" kind="plain" onClick=${() => setText(SAMPLE)}>放一份範例</${Btn}>`}`}>
      <${Code} areaRef=${area} rows=${18} value=${text} onInput=${setText} label="JSON" placeholder="貼上 JSON，或把檔案拖進來" />
      ${read && !read.ok ? html`<${Bad} action=${html`${read.line && html`<${Btn} size="s" kind="plain" onClick=${jump}>帶我去</${Btn}>`}${fixed && html`<${Btn} size="s" onClick=${() => setText(JSON.stringify(fixed, null, 2))}>幫我修好</${Btn}>`}`}>${read.error}</${Bad}>` : read && html`<p class="tb-ok"><${Icon} n="check" />格式正確・${sizeOf(read.value)}</p>`}</${Pane}>
    <${Pane} title=${html`<${Seg} size="s" label="看成什麼" value=${view} onChange=${setView} options=${VIEWS} />`} actions=${html`<${CopyBtn} text=${view === 'tree' ? () => JSON.stringify(value, null, 2) : out.text} disabled=${value === undefined} />${ext && html`<${IconBtn} n="download" label="存成檔案" disabled=${!out.text} onClick=${save} />`}`}>
      <div class="tb-line"><${Input} value=${path} onInput=${setPath} icon="search" clear placeholder="只看這裡：items[0].name、..id" aria-label="路徑" class="tb-mono" />${view === 'text' && html`<${Select} label="縮排" value=${indent} onChange=${setIndent} options=${[{ v: 2, label: '空 2 格' }, { v: 4, label: '空 4 格' }, { v: 't', label: 'Tab' }, { v: 0, label: '壓成一行' }]} /><${IconBtn} n="arrow-down-a-z" label="欄位照字母排" on=${sorted} onClick=${() => setSorted(!sorted)} />`}</div>
      ${found?.error || out.error ? html`<${Bad}>${found?.error || out.error}</${Bad}>` : found?.none ? html`<p class="tb-hint">這個路徑沒有東西。</p>` : view === 'tree' && value !== undefined ? html`<ul class="tb-tree"><${Node} key=${path + text.length} name=${path || '$'} value=${value} path=${path.trim() || '$'} depth=${0} /></ul>` : html`<${Code} readonly rows=${18} value=${out.text} label="結果" placeholder="整理好的會在這裡" />`}
      ${found?.count > 1 && html`<p class="tb-hint">找到 ${found.count} 筆</p>`}</${Pane}></${Two}>`;
}
