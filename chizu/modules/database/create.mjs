// 建立資料庫的三條路：一句話描述、範本、匯入檔案。都先給一份可以改的設計，按下建立才會真的寫資料。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { Icon, IconBtn, Btn, Input, Field, Select, Toggle, Note, Spinner, sheet, toast, pickIcon, loadCSS } from '../../core/ui.mjs';
import { go } from '../../core/router.mjs';
import { titleOf } from '../../core/registry.mjs';
import { TYPES, TYPE_GROUPS } from '../../views/fields.mjs';
import { viewInfo } from '../../views/registry.mjs';
import { ImportTable, PickTable, applyImport } from '../../views/io.mjs';
import { store } from '../../core/store.mjs';
import { collectionSource, defaultView } from '../../views/source.mjs';
import { TEMPLATES, designOf, templateById } from './templates.mjs';
import { designPrompt, designFrom, cleanDesign, viewsFor } from './design.mjs';
import { buildDatabase, databases, restoreDatabase } from './build.mjs';
import { relationTargets } from '../../views/fieldedit.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const dbList = () => databases().map((c) => ({ id: c.id, name: titleOf(c) }));
/** 一句話 → 設計。先試模型，不能用就用規則；signal 可以中途取消。 */
export async function designOfText(text, { signal } = {}) {
  const list = dbList(), quick = designFrom(text, { databases: list });
  try { const { complete, aiReady } = await import('../../ai/agent.mjs'); if (!aiReady()) return quick; const raw = await complete({ use: 'extract', json: true, signal, ...designPrompt(text, list) }), d = cleanDesign(raw, { databases: list, text }); return { ...d, suggest: (quick.suggest || []).filter((f) => !d.fields.some((x) => x.name === f.name)) }; } catch (e) { if (e.name === 'AbortError') throw e; return e.code === 'none' ? quick : { ...quick, note: '模型沒有回應，先用內建的規則排好了。' }; }
}
export const newFromText = (text) => openDesign({ text }), newFromTemplate = (id) => openDesign({ design: designOf(templateById(id)) }), newBlank = () => openDesign({ design: { name: '', icon: 'database', title: '名稱', fields: [{ name: '狀態', type: 'status' }, { name: '日期', type: 'date' }], views: null } });
/** 打開設計畫面，建立好回傳 collection。 */
// 已經有同名的資料庫，就連過去，不另外建一個
const linkExisting = (d) => ({ ...d, fields: d.fields.map((f) => { const hit = f.to?.startsWith('new:') && databases().find((c) => titleOf(c) === f.to.slice(4)); return hit ? { ...f, to: hit.id } : f; }) });
export function openDesign(opt) { return sheet(({ close }) => html`<${DesignSheet} ...${opt} close=${close} />`, { title: '新的資料庫', size: 'm', center: true, sticky: false }).done.then((c) => { if (c && opt.stay !== true) go('#/database/' + c.id); return c; }); }

function DesignSheet({ text, design: given, close }) {
  const [d, set] = useState(given ? linkExisting(given) : null), [err, setErr] = useState('');
  useEffect(() => { if (given) return undefined; const stop = new AbortController(); designOfText(text, { signal: stop.signal }).then(set).catch((e) => { if (e.name !== 'AbortError') setErr(e.message); }); return () => stop.abort(); }, []);
  if (err) return html`<${Note} tone="bad">${err}</${Note}>`; if (!d) return html`<div class="db-wait"><${Spinner} /><p>正在想要哪些欄位…</p><${Btn} kind="plain" size="s" onClick=${() => set(designFrom(text, { databases: dbList() }))}>不等了，先用內建的</${Btn}></div>`;
  return html`<${DesignForm} d=${d} set=${set} close=${close} />`;
}
const TYPE_LIST = TYPE_GROUPS.flatMap(([, l]) => l).filter((t) => !['formula', 'rollup'].includes(t)).map((t) => ({ v: t, label: TYPES[t].name, icon: TYPES[t].icon }));
function DesignForm({ d, set, close }) {
  const [rows, setRows] = useState(true), [err, setErr] = useState(''), put = (p) => { set({ ...d, ...p }); setErr(''); }, tpl = templateById(d.template), views = d.views || viewsFor(d.fields), field = (i, p) => put({ fields: d.fields.map((f, k) => (k === i ? { ...f, ...p } : f)) });
  // 使用者自己加減欄位之後，指到不存在欄位的視圖要拿掉
  const good = views.filter((v) => (!v.group || d.fields.some((f) => f.name === v.group)) && (!v.date || d.fields.some((f) => f.name === v.date))), save = () => { const names = d.fields.map((f) => f.name.trim()); if (!d.name.trim()) return setErr('先取個名字。'); if (names.some((n) => !n)) return setErr('有欄位還沒取名字。'); if (new Set(names).size < names.length) return setErr('有兩個欄位同名，改一個就好。'); try { close(buildDatabase({ ...d, name: d.name.trim(), views: good }, { rows: !!tpl?.rows && rows })); } catch (e) { setErr(e.message); } return undefined; };
  const companions = [...new Set(d.fields.filter((f) => f.type === 'relation' && f.to?.startsWith('new:')).map((f) => f.to.slice(4)))].filter((n) => !databases().some((c) => titleOf(c) === n));
  return html`<div class="cz-form db-new">${d.note && html`<${Note}>${d.note}</${Note}>`}<${Field} label="名稱"><div class="db-name"><button type="button" class="db-ic" aria-label="換圖示" onClick=${async (e) => { const v = await pickIcon(e.currentTarget, d.icon); if (v) put({ icon: v }); }}><${Icon} n=${d.icon} /></button><${Input} value=${d.name} onInput=${(name) => put({ name })} placeholder="例如 書單" maxlength="60" /></div></${Field}>
    <${Field} label="欄位"><div class="db-fields"><div class="db-f is-title"><span class="db-f-i"><${Icon} n="type" /></span><input value=${d.title} aria-label="標題欄叫什麼" onInput=${(e) => put({ title: e.target.value })} /><small>標題</small></div>${d.fields.map((f, i) => html`<div class="db-f" key=${i}><span class="db-f-i"><${Icon} n=${TYPES[f.type].icon} /></span><input value=${f.name} aria-label="欄位名稱" placeholder="欄位名稱" onInput=${(e) => field(i, { name: e.target.value })} />${['formula', 'rollup'].includes(f.type) ? html`<small>自動算</small>` : html`<${Select} size="s" label="型別" value=${f.type} options=${TYPE_LIST} onChange=${(type) => field(i, { type, options: ['select', 'status', 'multi'].includes(type) ? f.options : undefined, to: type === 'relation' ? f.to || 'self' : undefined })} />`}<${IconBtn} n="x" size="s" label=${`拿掉「${f.name}」`} onClick=${() => put({ fields: d.fields.filter((_, k) => k !== i) })} />${f.options?.length > 0 && html`<p>${f.options.map((o) => String(o.name ?? o).replace(/\*$/, '')).join('、')}</p>`}${f.type === 'relation' && html`<p class="db-f-to"><span>連到</span><${Select} size="s" label="連到哪裡" value=${f.to} options=${[{ v: 'self', label: `${d.name || '這個資料庫'}（自己）`, icon: d.icon }, { v: f.to?.startsWith('new:') ? f.to : 'new:' + (f.name || '新的'), label: `新的「${f.to?.startsWith('new:') ? f.to.slice(4) : f.name || '新的'}」`, icon: 'plus' }, ...relationTargets()]} onChange=${(to) => field(i, { to })} /></p>`}</div>`)}</div>
      <div class="db-sug"><button type="button" class="cz-chip is-ghost" onClick=${() => put({ fields: [...d.fields, { name: '', type: 'text' }] })}><${Icon} n="plus" /><span>加欄位</span></button>${(d.suggest || []).filter((s) => !d.fields.some((f) => f.name === s.name)).map((s) => html`<button type="button" class="cz-chip" key=${s.name} onClick=${() => put({ fields: [...d.fields, s] })}><${Icon} n="plus" /><span>${s.name}</span></button>`)}</div></${Field}>
    <${Field} label="一開始的視圖"><div class="db-views">${good.map((v, i) => html`<span class="cz-chip" key=${i}><${Icon} n=${viewInfo(v.type).icon} /><span>${v.name || viewInfo(v.type).name}</span>${good.length > 1 && html`<button type="button" class="cz-chip-x" aria-label="不要這個視圖" onClick=${() => put({ views: good.filter((x) => x !== v) })}><${Icon} n="x" /></button>`}</span>`)}</div></${Field}>
    ${companions.length > 0 && html`<p class="vw-hint">會一起建立「${companions.join('」「')}」。</p>`}${tpl?.rows && html`<${Field} label="放幾筆範例進去" row><${Toggle} on=${rows} label="放幾筆範例進去" onChange=${setRows} /></${Field}>`}${err && html`<${Note} tone="bad">${err}</${Note}>`}<footer class="vw-foot"><${Btn} kind="primary" block onClick=${save}>建立</${Btn}></footer></div>`;
}

/** 範本清單 */
export function openTemplates() {
  return sheet(({ close }) => html`<div class="db-tpls">${TEMPLATES.map((t) => html`<button type="button" key=${t.id} onClick=${() => { close(); setTimeout(() => newFromTemplate(t.id), 260); }}><${Icon} n=${t.icon} /><span><b>${t.name}</b><small>${t.desc}</small></span></button>`)}</div>`, { title: '從範本開始', size: 'l', center: true }).done;
}

/** 從檔案或貼上的表格建立 */
export function openImport({ table } = {}) { return sheet(({ close }) => html`<${ImportSheet} table=${table} close=${close} />`, { title: '匯入成新的資料庫', size: 'm', center: true }).done.then((c) => { if (c) go('#/database/' + c.id); return c; }); }
function ImportSheet({ table: given, close }) {
  const [table, setTable] = useState(given || null), [name, setName] = useState(given?.name || ''), take = (t) => { if (t.own) { try { const c = restoreDatabase(t.own); toast(`已放回「${titleOf(c)}」，共 ${t.own.records.length} 筆`, { undo: true }); close(c); } catch (e) { toast(e.message, { tone: 'bad' }); } return; } setTable(t); setName(t.name || ''); };
  if (!table) return html`<${PickTable} onTable=${take} />`;
  const done = ({ plan, body }) => { try { const r = importAsDatabase(name, plan, body); close(r.col); toast(`已匯入 ${r.added} 筆${r.lost ? `，有 ${r.lost} 格看不懂留空` : ''}`, { undo: true }); } catch (e) { toast(e.message, { tone: 'warn' }); } };
  return html`<${ImportTable} table=${table} onDone=${done} ok="匯入"><${Field} label="名稱"><${Input} value=${name} onInput=${setName} placeholder="這份資料叫什麼" /></${Field}></${ImportTable}>`;
}
export function importAsDatabase(name, plan, body) {
  const title = plan.find((p) => p.to === 'title')?.name || '名稱'; let r; const col = buildAnd(name, title, (c) => { r = applyImport(collectionSource(c.id), body, plan, { label: '匯入資料' }); }); return { col, ...r };
}
function buildAnd(name, title, fill) { return store.tx(`匯入「${name || '新的資料庫'}」`, () => { const c = buildDatabase({ name: name?.trim() || '匯入的資料', icon: 'table', title, fields: [], views: [{ type: 'table', name: '全部' }] }); fill(c); const s = collectionSource(c.id), st = s.stateField || s.fields.find((f) => f.type === 'status' || f.type === 'select'); if (st) store.update(c.id, { views: [...store.peek(c.id).views, defaultView(s, 'board', { group: st.id })] }); return store.peek(c.id); }); }
