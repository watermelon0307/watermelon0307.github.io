// 外掛的匯入、匯出、資料來源、畫布：外掛只負責「讀懂」和「轉換」，選檔案、預覽、真的寫進芝芝都由這裡做，所以一次匯入就是一步復原。
import { html, useEffect, useMemo, useState } from '../core/lib.mjs';
import { store } from '../core/store.mjs';
import { kindInfo } from '../core/registry.mjs';
import { Btn, Select, Input, Toggle, Field, Note, Skeleton, sheet, toast, pickFiles, pickObject, download, loadCSS } from '../core/ui.mjs';
import { runExt, extOf } from './run.mjs';
import { stateOf } from './perms.mjs';
import { note } from './log.mjs';
import { makeApi } from './api.mjs';
loadCSS(new URL('./ui.css', import.meta.url).href);

const MAX_FILE = 20 << 20, MAX_ROWS = 5000, cut = (v, n) => { const s = typeof v === 'object' && v ? JSON.stringify(v) : String(v ?? ''); return s.length > n ? s.slice(0, n) + '…' : s; };
const SAY = { title: '標題', due: '期限', date: '日期', url: '網址', note: '備註', tags: '標籤', amount: '金額', priority: '重要', email: 'Email', phone: '電話', birthday: '生日', start: '開始', startAt: '開始', endAt: '結束', markdown: '內容', category: '分類', nick: '暱稱', company: '公司', shop: '店家' };
/** 先看內容再放進來。read(選項) 會重新整理一次，改選項馬上看得到結果 */
// 每一筆都一樣的欄位不用給人看
const SAME = new Set(['kind', 'status', 'type', 'currency']);
function ImportLook({ read, rec, part, file, close }) {
  const [opts, setOpts] = useState({}), [got, setGot] = useState(null), [bad, setBad] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { let live = true; setBad(''); read(opts).then((r) => live && setGot({ options: Array.isArray(r?.options) ? r.options : [], kind: r?.kind || part.makes, items: (Array.isArray(r?.items) ? r.items : []).slice(0, MAX_ROWS).filter((x) => x && typeof x === 'object'), note: cut(r?.note, 300) }), (e) => live && setBad(e.message)); return () => { live = false; }; }, [JSON.stringify(opts)]);
  const items = got?.items || [], kindOf = (x) => x.kind || got.kind, cols = useMemo(() => [...new Set(items.slice(0, 50).flatMap((x) => Object.keys(x).filter((k) => !SAME.has(k) && x[k] !== '' && x[k] != null)))].slice(0, 6), [got]), what = items.length ? kindInfo(kindOf(items[0])).name : '';
  const save = async () => { setBusy(true); try { await putAll(rec, items.map((x) => ({ kind: kindOf(x), data: x }))); toast(`匯入 ${items.length} 筆${what}`, { undo: true, tone: 'ok' }); close(true); } catch (e) { setBad(e.message); setBusy(false); } };
  return html`<div class="xv-asks"><p>${file.name}</p>${got?.options.length > 0 && html`<div class="xv-grid" style=${{ '--min': '160px' }}>${got.options.map((o) => { const v = opts[o.id] ?? o.value, set = (x) => setOpts({ ...opts, [o.id]: x }); return html`<${Field} key=${o.id} label=${o.label} hint=${o.hint}>${o.options ? html`<${Select} label=${o.label} value=${v} options=${o.options.map((x) => (typeof x === 'object' ? { v: x.v, label: String(x.label) } : { v: x, label: String(x) }))} onChange=${set} />` : typeof o.value === 'boolean' ? html`<${Toggle} on=${v} label=${o.label} onChange=${set} />` : html`<${Input} value=${v ?? ''} onInput=${set} />`}</${Field}>`; })}</div>`}
    ${bad ? html`<${Note} tone="bad">${bad}</${Note}>` : !got ? html`<${Skeleton} lines=${4} />` : !items.length ? html`<${Note} tone="warn">${got.note || '這個檔案裡沒有找到可以匯入的內容。'}</${Note}>` : html`<div class="xv-tb" tabindex="0"><table><thead><tr>${cols.map((c) => html`<th key=${c}>${SAY[c] || c}</th>`)}</tr></thead><tbody>${items.slice(0, 8).map((x, i) => html`<tr key=${i}>${cols.map((c) => html`<td key=${c}>${cut(Array.isArray(x[c]) ? x[c].join('、') : x[c], 60)}</td>`)}</tr>`)}</tbody></table></div><p>${items.length > 8 ? `先看前 8 筆，全部有 ${items.length} 筆。` : `共 ${items.length} 筆。`}${got.note}</p>`}
    <${Btn} kind="primary" block busy=${busy} disabled=${!items.length || !!bad} onClick=${save}>${items.length ? `匯入 ${items.length} 筆${what}` : '沒有可以匯入的'}</${Btn}></div>`;
}
// 檢查和寫入都走外掛的 API，權限、日期格式、私密內容的規則才會一樣；包成一筆，按一次復原就全部收回
async function putAll(rec, list) {
  for (const k of new Set(list.map((x) => x.kind))) { const s = stateOf(rec.manifest, rec.grants, 'create:' + k); if (s === 'none') throw new Error(`這個外掛的說明書沒有寫可以新增${kindInfo(k).name}`); if (s === 'off') throw new Error(`你把「新增${kindInfo(k).name}」關掉了，到外掛的頁面打開就能匯入`); }
  const ready = [], box = { data: {}, say: () => {} }, api = makeApi({ id: rec.extId, name: rec.title, manifest: rec.manifest, grants: () => rec.grants, config: () => ({}), own: {}, preview: box });
  for (const x of list) { const { id, kind, ...d } = await api('data.create', [x.kind, x.data]); ready.push({ kind, d }); }
  const { mdToBlocks } = ready.some((x) => x.d.markdown) ? await import('../fmt/md.mjs') : {}; for (const x of ready) if (x.kind === 'note' && x.d.markdown) { x.d.blocks = mdToBlocks(x.d.markdown, { keepTitle: true }).blocks; x.d.excerpt = cut(x.d.markdown.replace(/[#>*`\-[\]\s]+/g, ' ').trim(), 80); delete x.d.markdown; }
  store.tx(`用「${rec.title}」匯入 ${list.length} 筆`, () => ready.forEach((x) => store.create(x.kind, { ...x.d, source: 'ext:' + rec.extId })), { source: 'plugin' }); note({ ext: rec.extId, name: rec.title, op: 'data.create', what: `匯入 ${list.length} 筆${kindInfo(list[0].kind).name}`, ok: true });
}
export async function openImporter(extId, part) {
  const rec = extOf(extId); if (!rec) return; const [file] = await pickFiles({ accept: Array.isArray(part.accept) ? part.accept.join(',') : '' }); if (!file) return;
  if (file.size > MAX_FILE) return toast('這個檔案太大了，最多 20 MB', { tone: 'bad' }); const { toText } = await import('../fmt/zip.mjs'), bytes = new Uint8Array(await file.arrayBuffer()), text = part.binary ? undefined : toText(bytes);
  const read = async (options) => (await runExt(extId)).call('importer', part.id, [{ name: file.name, text, bytes: part.binary ? bytes : undefined, options }]);
  return sheet(({ close }) => html`<${ImportLook} read=${read} rec=${rec} part=${part} file=${file} close=${close} />`, { title: part.name, size: 'm', center: true }).done;
}
/** 匯出一份內容；沒有給就先讓人挑 */
export async function runExporter(extId, part, o) {
  const rec = extOf(extId), kind = part.for || 'note'; if (!rec) return; const src = o || (await pickObject(null, { kinds: [kind], title: `要匯出哪一份${kindInfo(kind).name}` })); if (!src) return;
  try {
    const s = await runExt(extId), api = makeApi({ id: rec.extId, name: rec.title, manifest: rec.manifest, grants: () => extOf(extId)?.grants || {}, config: () => ({}), own: {} }), object = await api('data.get', [src.id]), out = await s.call('exporter', part.id, [{ object }]);
    if (!out || !(typeof out.data === 'string' || out.data instanceof Uint8Array)) throw new Error('外掛沒有交出檔案'); const name = String(out.name || `${object.title || '匯出'}${part.ext ? '.' + part.ext : ''}`).replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').slice(0, 120); download(out.data, name, out.type || 'text/plain'); toast(`存成 ${name}`);
  } catch (e) { toast(e.message, { tone: 'bad' }); }
}
// ---------- 資料來源 ----------
const TYPES = new Set(['text', 'number', 'date', 'url', 'checkbox', 'select']);
/** 讀一次資料來源 → { columns:[{ id, name, type }], rows:[{…}] }；數量和型別都整理過 */
export async function readSource(extId, part) {
  const v = await (await runExt(extId)).call('source', part.id, []), rows = (Array.isArray(v?.rows) ? v.rows : Array.isArray(v) ? v : []).slice(0, MAX_ROWS).filter((r) => r && typeof r === 'object'); if (!rows.length) return { columns: [], rows: [] };
  const given = Array.isArray(v.columns) ? v.columns.map((c) => (typeof c === 'string' ? { id: c, name: c } : c)).filter((c) => c?.id) : [...new Set(rows.slice(0, 100).flatMap((r) => Object.keys(r)))].map((id) => ({ id, name: id }));
  const guess = (id) => { const l = rows.slice(0, 200).map((r) => r[id]).filter((x) => x !== null && x !== undefined && x !== ''); return !l.length ? 'text' : l.every((x) => typeof x === 'boolean') ? 'checkbox' : l.every((x) => typeof x === 'number' || (typeof x === 'string' && x.trim() !== '' && !/^0\d/.test(x.trim()) && Number.isFinite(+x))) ? 'number' : l.every((x) => /^\d{4}-\d{2}-\d{2}/.test(x)) ? 'date' : l.every((x) => /^https?:\/\//.test(x)) ? 'url' : 'text'; };
  const columns = given.slice(0, 40).map((c) => ({ id: String(c.id).slice(0, 60), name: String(c.name || c.id).slice(0, 40), type: TYPES.has(c.type) ? c.type : guess(c.id) }));
  const fix = (x, t) => (x === null || x === undefined ? null : t === 'number' ? (Number.isFinite(+x) && x !== '' ? +x : null) : t === 'checkbox' ? x === true || x === 'true' : t === 'date' ? String(x).slice(0, 10) : cut(x, 5000)); return { columns, rows: rows.map((r) => Object.fromEntries(columns.map((c) => [c.id, fix(r[c.id], c.type)]))) };
}
// ---------- 畫布 ----------
const NODE = new Set(['shape', 'sticky', 'text', 'frame', 'icon', 'table']), num = (v, d = 0) => (Number.isFinite(+v) ? Math.max(-50000, Math.min(50000, +v)) : d), str = (v, n) => String(v ?? '').slice(0, n);
const styleOf = (s) => Object.fromEntries(Object.entries(s && typeof s === 'object' ? s : {}).filter(([k, v]) => /^[a-zA-Z]{1,20}$/.test(k) && ['string', 'number', 'boolean'].includes(typeof v) && !/url\(|[;{}<]/.test(String(v))).slice(0, 20));
/** 外掛交出來的畫布內容：只留認得的節點和欄位 */
export function cleanDoc(d) {
  const nodes = (Array.isArray(d?.nodes) ? d.nodes : []).slice(0, 1500).filter((n) => NODE.has(n?.type)).map((n, i) => ({ id: str(n.id || 'n' + i, 40), type: n.type, x: num(n.x), y: num(n.y), w: Math.max(8, num(n.w, 120)), h: Math.max(8, num(n.h, 60)), z: i + 1, parentId: null, data: { ...(n.data?.shape && { shape: str(n.data.shape, 20) }), ...(n.data?.text !== undefined && { text: str(n.data.text, 2000) }), ...(n.data?.title !== undefined && { title: str(n.data.title, 200) }), ...(n.data?.icon && { icon: str(n.data.icon, 40) }), ...(Array.isArray(n.data?.rows) && { header: !!n.data.header, rows: n.data.rows.slice(0, 100).map((r) => (Array.isArray(r) ? r.slice(0, 30).map((c) => str(c, 300)) : [])) }) }, style: styleOf(n.style) })), ids = new Set(nodes.map((n) => n.id));
  if (!nodes.length) throw new Error('外掛沒有交出畫布內容'); const edges = (Array.isArray(d.edges) ? d.edges : []).slice(0, 3000).filter((e) => ids.has(e?.from?.node) && ids.has(e?.to?.node)).map((e, i) => ({ id: str(e.id || 'e' + i, 40), from: { node: e.from.node }, to: { node: e.to.node }, kind: ['curve', 'straight', 'elbow'].includes(e.kind) ? e.kind : 'curve', arrow: ['none', 'end', 'both'].includes(e.arrow) ? e.arrow : 'end', color: /^[a-z0-9-]{1,20}$/.test(e.color || '') ? e.color : 'ink-3', label: str(e.label, 200) })); return { nodes, edges };
}
