// 開新的資料庫：空白、挑範本、匯入表格。匯入先看每一欄會變成什麼，改好再放進去。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { Btn, Icon, IconBtn, Input, Select, Field, Toggle, Area, Spinner, sheet, pickFiles, toast, cx } from '../../core/ui.mjs';
import { collectionSource, FIELD_TYPES, typeInfo, fieldIcon, addField, editField } from '../../views/index.mjs';
import { DESIGNS, createDB } from './design.mjs';
import * as D from './data.mjs';

const safe = async (fn) => { try { return await fn(); } catch (e) { toast(e.message, { tone: 'bad' }); return null; } };
export const openNew = (go) => sheet(({ close }) => html`<${New} go=${(id) => { close(); go('#/database/' + id); }} close=${close} />`, { title: '新增資料庫', size: 'l' });
function New({ go }) {
  const [plan, setPlan] = useState(null), take = (rows, title) => safe(async () => setPlan({ ...D.planRows(rows), title })), file = async () => { const [f] = await pickFiles({ accept: '.csv,.tsv,.txt,.xlsx,.json,text/csv' }); if (f) await safe(async () => take(await D.readRows(f), f.name.replace(/\.[a-z0-9]+$/i, ''))); };
  if (plan) return html`<${Check} plan=${plan} back=${() => setPlan(null)} done=${go} />`;
  return html`<div class="db-new"><div class="db-n1"><button type="button" onClick=${() => go(createDB({ title: '', icon: 'database', tint: 'sea', fields: [['狀態', 'status'], ['日期', 'date']], views: [['table', '全部']] }).id)}><${Icon} n="plus" /><b>空白</b></button><button type="button" onClick=${file}><${Icon} n="upload" /><b>匯入檔案</b><small>CSV、Excel、JSON</small></button><button type="button" onClick=${() => paste(take)}><${Icon} n="clipboard-paste" /><b>貼上表格</b></button></div>
    <h3>範本</h3><div class="db-ds">${DESIGNS.map((d) => html`<button type="button" key=${d.id} class=${'t-' + d.tint} onClick=${() => { const c = createDB(d); go(c.id); toast(`「${d.title}」開好了`, { undo: true }); }}><i><${Icon} n=${d.icon} /></i><span><b>${d.title}</b><small>${d.desc}</small></span></button>`)}</div></div>`;
}
const paste = (take) => sheet(({ close }) => html`<${Paste} close=${close} take=${take} />`, { title: '貼上表格', size: 'm' });
function Paste({ close, take }) { const [t, set] = useState(''); return html`<div class="cz-form"><${Area} value=${t} onInput=${set} rows=${8} placeholder="從 Excel、Google 試算表或網頁複製整塊表格，貼在這裡" aria-label="表格內容" /><footer class="db-ft"><span class="sp" /><${Btn} kind="primary" disabled=${!t.trim()} onClick=${async () => { const r = await safe(() => D.readRows(t)); if (r) { close(); take(r, '匯入的表格'); } }}>下一步</${Btn}></footer></div>`; }

const PICK = ['text', 'longtext', 'number', 'currency', 'percent', 'rating', 'select', 'multi', 'status', 'date', 'check', 'tags', 'url', 'email', 'phone', 'location', 'duration'];
function Check({ plan, back, done, into }) {
  const [p, set] = useState(plan), [busy, setBusy] = useState(false), up = (i, x) => set({ ...p, cols: p.cols.map((c) => (c.i === i ? { ...c, ...x } : x.main ? { ...c, main: false } : c)) }), run = async () => { setBusy(true); await new Promise((r) => setTimeout(r, 30)); const id = await safe(() => D.importRows(p.title.trim() || '匯入的表格', p)); setBusy(false); if (id) { toast(`匯入 ${p.body.length} 筆`, { undo: true }); done(id); } };
  return html`<div class="db-chk"><${Field} label="名稱"><${Input} value=${p.title} onInput=${(title) => set({ ...p, title })} /></${Field}><p class="cz-side">${p.body.length} 筆，${p.cols.length} 個欄位</p>
    <div class="db-cols">${p.cols.map((c) => html`<div key=${c.i} class=${cx(!c.use && !c.main && 'is-off')}><${Input} size="s" value=${c.name} aria-label=${`第 ${c.i + 1} 欄的名稱`} onInput=${(name) => up(c.i, { name })} />${c.main ? html`<span class="db-main">標題</span>` : html`<${Select} size="s" label="種類" value=${c.type} options=${PICK.map((v) => ({ v, label: typeInfo(v).name, icon: typeInfo(v).icon }))} onChange=${(type) => up(c.i, { type, options: undefined })} />`}<small>${p.body.slice(0, 3).map((r) => r[c.i]).filter(Boolean).join('、') || '（空的）'}</small>${c.main ? html`<span />` : html`<${Toggle} on=${c.use} label=${`匯入「${c.name}」`} onChange=${(use) => up(c.i, { use })} />`}</div>`)}</div>
    <footer class="db-ft"><${Btn} onClick=${back}>上一步</${Btn}><span class="sp" />${busy && html`<${Spinner} />`}<${Btn} kind="primary" disabled=${busy} onClick=${run}>匯入</${Btn}></footer></div>`;
}
/** 匯入到現有的資料庫：同名的欄位對起來，沒有的先問要不要加 */
export async function importInto(id) {
  const [f] = await pickFiles({ accept: '.csv,.tsv,.txt,.xlsx,.json,text/csv' }); if (!f) return; const p = await safe(async () => D.planRows(await D.readRows(f))); if (!p) return;
  sheet(({ close }) => html`<${Into} id=${id} p=${p} close=${close} />`, { title: '匯入到「' + titleOf(store.peek(id)) + '」', size: 'm' });
}
function Into({ id, p, close }) {
  const have = new Set(collectionSource(id).fields.map((f) => f.name)), miss = p.cols.filter((c) => !c.main && !have.has(c.name)), hit = p.cols.filter((c) => c.main || have.has(c.name)), [add, setAdd] = useState(true);
  const go = async () => { const r = await safe(() => store.tx(`匯入 ${p.body.length} 筆`, () => { if (add && miss.length) { const s = D.shape({ fields: miss.map((c) => [c.name, c.type, c.options]) }), c = store.peek(id); store.update(id, { fields: [...c.fields, ...s.fields.slice(1)] }); } const use = [...hit, ...(add ? miss : [])]; return D.addMany(id, p.body.map((r) => Object.fromEntries(use.map((c) => [c.main ? '名稱' : c.name, r[c.i]])))); })); if (r) { close(); toast(`匯入 ${r.ids.length} 筆`, { undo: true }); } };
  return html`<div class="cz-form"><p>${p.body.length} 筆。對得上的欄位：${hit.map((c) => c.name).join('、')}。</p>${miss.length > 0 && html`<${Field} label=${`多出來的欄位：${miss.map((c) => c.name).join('、')}`} row><${Toggle} on=${add} onChange=${setAdd} label="一起加進來" /></${Field}>`}<footer class="db-ft"><span class="sp" /><${Btn} onClick=${() => close()}>取消</${Btn}><${Btn} kind="primary" onClick=${go}>匯入</${Btn}></footer></div>`;
}
/** 欄位清單：改名、換種類、刪除都從這裡進 */
export const openFields = (id) => sheet(() => html`<${Fields} id=${id} />`, { title: '欄位', side: true, size: 's' });
function Fields({ id }) { store.get(id); const s = collectionSource(id); return html`<div class="db-fl">${s.fields.map((f) => html`<button type="button" key=${f.id} disabled=${s.readonly} onClick=${(e) => editField(e.currentTarget, s, f)}><${Icon} n=${fieldIcon(f)} /><b>${f.name}</b><small>${typeInfo(f.type).name}</small></button>`)}${!s.readonly && html`<button type="button" class="is-add" onClick=${(e) => addField(e.currentTarget, s)}><${Icon} n="plus" /><b>加欄位</b></button>`}</div>`; }
