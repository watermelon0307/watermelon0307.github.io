// 匯入表格、文字比對
import { html, useEffect, useMemo, useState } from '../../../core/lib.mjs';
import { Icon, Btn, Area, Select, Toggle, loadCSS, pickFiles, toast } from '../../../core/ui.mjs';
import { isReadonly } from '../../../views/fields.mjs';
import { toValues } from '../../scope.mjs';
import { useBusy } from '../basic.mjs';
import { Nothing, words } from '../parts.mjs';

export const css = loadCSS(new URL('./sheets.css', import.meta.url).href);
let csv = null, diff = null;
const loadCsv = () => (csv ||= import('../../../calc/csv.mjs').catch((e) => { csv = null; throw e; })), loadDiff = () => (diff ||= import('../../../text/diff.mjs').catch((e) => { diff = null; throw e; }));

// ---------- 匯入表格 ----------
const MOST = 3000, same = (a, b) => { const c = (s) => String(s || '').toLowerCase().replace(/[\s_\-（）()]/g, ''); return !!c(a) && (c(a) === c(b) || c(a).includes(c(b)) || c(b).includes(c(a))); };
/** 猜每個欄位要放哪一欄：名字像的先配 */
export const matchColumns = (fields, titles) => { const used = new Set(), out = {}; for (const f of fields) { const i = titles.findIndex((t, k) => !used.has(k) && same(t, f.name)); if (i >= 0) { used.add(i); out[f.id] = i; } } return out; };
/** 一列一列試著轉成欄位的值 → { ready, bad:[{ line, text }] } */
export function readyRows(source, fields, map, rows) {
  const ready = [], bad = [];
  rows.forEach((r, i) => { const values = {}; for (const f of fields) { const x = map[f.id]; if (x !== undefined && String(r[x] ?? '').trim() !== '') values[f.main ? 'title' : f.id] = String(r[x]).trim(); } if (!Object.keys(values).length) return; try { ready.push(toValues(source, values)); } catch (e) { bad.push({ line: i + 1, text: e.message }); } });
  return { ready, bad };
}
function Importer(v) {
  const { p, rt, fire, design } = v, source = p.table ? rt.table(p.table) : null, [text, setText] = useState(''), [pasting, setPasting] = useState(false), [grid, setGrid] = useState(null), [head, setHead] = useState(true), [map, setMap] = useState({}), [busy, run] = useBusy();
  const fields = source ? source.fields.filter((f) => !isReadonly(f) && !['relation', 'person', 'image', 'file', 'location', 'json'].includes(f.type)) : [], titles = grid ? (head ? grid[0].map((x, i) => String(x).trim() || `第 ${i + 1} 欄`) : grid[0].map((_, i) => `第 ${i + 1} 欄`)) : [], body = grid ? (head ? grid.slice(1) : grid).slice(0, MOST) : [], tried = useMemo(() => (grid ? readyRows(source, fields, map, body) : null), [grid, map, head, source]);
  useEffect(() => { if (grid) setMap(matchColumns(fields, titles)); }, [grid, head]);
  if (!source) return html`<${Nothing} text=${p.table ? '要匯入的表不見了' : '選一張要匯入的表'} icon="file-up" design=${design} />`;
  const read = (input) => run(async () => { try { const { parseDelimited } = await loadCsv(), rows = parseDelimited(input).rows; if (!rows.length || (rows.length === 1 && rows[0].length < 2 && !String(rows[0][0]).trim())) return toast('這裡面沒有表格', { tone: 'warn' }); const wide = Math.max(...rows.map((r) => r.length)); setGrid(rows.map((r) => Array.from({ length: wide }, (_, i) => r[i] ?? ''))); setHead(rows.length > 1); } catch { toast('讀不出來，換成 CSV 或直接貼上試試看', { tone: 'warn' }); } });
  const pick = async () => { if (design) return; const [f] = await pickFiles({ accept: '.csv,.tsv,.txt,text/csv' }); if (!f) return; if (/\.xlsx?$/i.test(f.name)) return toast('Excel 檔先另存成 CSV，或在 Excel 裡複製後貼上', { tone: 'warn' }); read(new Uint8Array(await f.arrayBuffer())); }, reset = () => { setGrid(null); setText(''); setPasting(false); };
  const save = () => run(async () => { const { ready } = tried; try { for (const [i, x] of ready.entries()) { source.create(x, { strict: true }); if (i % 100 === 99) await new Promise((r) => setTimeout(r)); } } catch (e) { return toast(e.message, { tone: 'warn' }); } reset(); toast(`匯入了 ${ready.length} 筆`, { icon: 'check' }); fire('done', { value: ready.length }); });
  if (!grid) return html`<div class="gk-imp"><button type="button" class="gk-up-drop" disabled=${busy} onClick=${pick}><${Icon} n="file-up" size=${24} /><b>${words(p.action) || '選 CSV 檔'}</b><small>匯入到「${source.name}」</small></button>${pasting ? html`<${Area} value=${text} rows=${4} max=${220} placeholder="在試算表裡選一塊複製，貼到這裡" aria-label="貼上表格" auto onInput=${setText} /><${Btn} busy=${busy} disabled=${!text.trim()} onClick=${() => read(text)}>看看內容</${Btn}>` : html`<button type="button" class="gk-quiet" onClick=${() => !design && setPasting(true)}>從 Excel、試算表複製貼上</button>`}</div>`;
  return html`<div class="gk-imp"><section><header><b>每一欄放哪裡</b><label><span>第一列是標題</span><${Toggle} on=${head} size="s" label="第一列是標題" onChange=${setHead} /></label></header>${fields.map((f) => html`<div key=${f.id}><span>${f.name}</span><${Select} value=${map[f.id] === undefined ? '' : String(map[f.id])} options=${[{ v: '', label: '不放' }, ...titles.map((t, i) => ({ v: String(i), label: t }))]} label=${`${f.name}放哪一欄`} onChange=${(x) => setMap({ ...map, [f.id]: x === '' ? undefined : +x })} /></div>`)}</section>
    <div class="gk-imp-t"><table><thead><tr>${titles.map((t, i) => html`<th key=${i} class=${Object.values(map).includes(i) ? 'is-on' : ''}>${t}</th>`)}</tr></thead><tbody>${body.slice(0, 3).map((r, i) => html`<tr key=${i}>${r.map((x, k) => html`<td key=${k}>${x}</td>`)}</tr>`)}</tbody></table></div>
    ${tried.bad.length > 0 && html`<p class="gk-imp-b" role="status"><${Icon} n="circle-alert" /><span>有 ${tried.bad.length} 列看不懂，會先跳過。第 ${tried.bad[0].line} 列：${tried.bad[0].text}</span></p>`}<footer><${Btn} kind="plain" onClick=${reset}>換一份</${Btn}><${Btn} kind="primary" busy=${busy} disabled=${!tried.ready.length} onClick=${save}>匯入 ${tried.ready.length} 筆</${Btn}></footer></div>`;
}

// ---------- 文字比對 ----------
function TextDiff(v) {
  const { p, design } = v, [a, setA] = useState(null), [b, setB] = useState(null), x = a ?? words(p.a), y = b ?? words(p.b), [out, setOut] = useState(null), edit = p.edit !== false;                    // out 是 null＝還沒比過（比對的程式用到才下載），這時候不能先說「一模一樣」 useEffect(() => { setA(null); setB(null); }, [p.a, p.b]);
  useEffect(() => { let here = true; const t = setTimeout(() => loadDiff().then((m) => here && setOut(m.diffWords(x, y)), () => {}), 120); return () => { here = false; clearTimeout(t); }; }, [x, y]);
  const count = (op) => [...(out || []).filter((q) => q.op === op).map((q) => q.text).join('').replace(/\s/g, '')].length, plus = count('add'), minus = count('del');
  return html`<div class="gk-dif">${edit && html`<div class="gk-dif-e"><label><span>原本的</span><${Area} value=${x} rows=${3} max=${260} placeholder="貼上原本的" aria-label="原本的" onInput=${(t) => !design && setA(t)} /></label><label><span>改過的</span><${Area} value=${y} rows=${3} max=${260} placeholder="貼上改過的" aria-label="改過的" onInput=${(t) => !design && setB(t)} /></label></div>`}
    ${x || y ? html`<div class="gk-dif-o" role="group" aria-label="差在哪裡"><p role="status">${out === null ? '' : plus || minus ? html`${plus > 0 && html`<span class="is-add">多了 ${plus} 個字</span>`}${minus > 0 && html`<span class="is-del">少了 ${minus} 個字</span>`}` : '一模一樣'}</p><div>${(out || []).map((q, i) => (q.op === 'same' ? html`<span key=${i}>${q.text}</span>` : q.op === 'add' ? html`<ins key=${i}>${q.text}</ins>` : html`<del key=${i}>${q.text}</del>`))}</div></div>` : html`<${Nothing} text="兩邊都貼上，就會標出差在哪裡" icon="file-diff" design=${design} />`}</div>`;
}
export default { importer: Importer, textdiff: TextDiff };
