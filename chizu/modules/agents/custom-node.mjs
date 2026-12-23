// 自訂節點工坊：寫一個自己的步驟，馬上在右邊看到它長什麼樣子、試跑結果如何；存起來就出現在自動化的元件庫。
// 改到一半的內容先留在這台裝置的記憶裡，按「儲存」才會換掉正在用的版本，免得打到一半就影響跑著的自動化。
import { html, useState, useRef, useMemo } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { snapshot, versionsOf } from '../../core/versions.mjs';
import { Icon, Btn, Input, Area, Seg, Empty, Section, List, Row, sheet, menu, confirm, pickIcon, pickFiles, download, toast } from '../../core/ui.mjs';
import { complete } from '../../ai/agent.mjs';
import { aiReady } from '../../ai/providers.mjs';
import { blankNode, checkCustom, customType } from '../../flow/nodes/index.mjs';
import { Frame, NeedModel, Lazy, fail } from './kit.mjs';
import { CodeArea, focusLine, insertAt } from './code-area.mjs';
import { Parts, Powers, TryRun, FIELD_TYPES, OUT_TYPES } from './custom-parts.mjs';
import { EXAMPLES, HELP } from './custom-examples.mjs';

const KEYS = ['title', 'desc', 'icon', 'group', 'keywords', 'timeoutSeconds', 'fields', 'outputs', 'code', 'perm'], pack = (o) => Object.fromEntries(KEYS.map((k) => [k, structuredClone(o[k] ?? blankNode()[k])]));
const loadCard = () => import('../flow/node-card.mjs').then((m) => m.NodeCard);                // 節點卡跟著整個流程引擎，用到才載入
const drafts = new Map(), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const flowsUsing = (id) => store.all('flow').filter((f) => (f.nodes || []).some((n) => n.type === customType(id)));
const make = (pane, base, data, label = '新增自訂節點') => { const o = store.create('flownode', { ...blankNode(), title: '新的節點', ...data }, { label }); pane.go(`${base}/nodes/${o.id}`); return o; };

// ---------- 匯入匯出、請芝芝寫 ----------
const DRAFT = `你幫使用者寫一個自動化用的自訂節點。程式在隔離的環境裡執行，是一個 async 函式的內容，看得到 input、api、console。
- input 是使用者填的欄位：input.欄位代號。
- return 一個物件，鍵是輸出代號。
- 不能用 window、document、fetch、import。要連網站用 await api.fetch(網址, { method, headers, json })，回傳 { status, data, text }；要用模型用 await api.ai('提示詞', { json: true })。用不到就不要用。
- 資料可能是空的，要處理；錯誤用 throw new Error('白話說明')。
輸出 JSON：{"title":"十個字以內","desc":"一句話","icon":"puzzle","fields":[{"id":"英文代號","label":"中文名稱","type":"${FIELD_TYPES.map((t) => t.v).join('|')}","required":true,"default":"","hint":"","options":[{"v":"","label":""}]}],"outputs":[{"id":"英文代號","name":"中文名稱","type":"${OUT_TYPES.map((t) => t.v).join('|')}"}],"code":"JavaScript，註解用繁體中文","perm":["network.request:主機" 或 "ai.generate"，沒用到就空陣列]}`;
const OK_PERM = /^(network\.request:[a-z0-9.-]+|ai\.generate|tool\.[a-z0-9_]+)$/;
/** 外面來的資料（檔案、模型寫的）只收認得的欄位 */
export function clean(d) {
  const s = (v, n) => String(v ?? '').slice(0, n), part = (x, isOut) => ({ id: s(x.id, 40), [isOut ? 'name' : 'label']: s(x.label || x.name || x.id, 60), type: (isOut ? OUT_TYPES : FIELD_TYPES).some((t) => t.v === x.type) ? x.type : 'text', ...(isOut ? {} : { required: !!x.required, hint: s(x.hint, 200), ...(x.when?.field ? { when: { field: s(x.when.field, 40), is: typeof x.when.is === 'boolean' ? x.when.is : s(x.when.is, 80) } } : {}), ...(x.default !== undefined ? { default: x.default } : {}), ...(Array.isArray(x.options) ? { options: x.options.slice(0, 50).map((o) => (typeof o === 'string' ? { v: o, label: o } : { v: s(o.v ?? o.label, 80), label: s(o.label ?? o.v, 80) })) } : {}) }) });
  if (!d || typeof d.code !== 'string') throw new Error('裡面沒有程式，不是自訂節點');
  return { title: s(d.title || '匯入的節點', 40), desc: s(d.desc, 200), icon: /^[a-z0-9-]+$/.test(d.icon || '') ? d.icon : 'puzzle', group: ['data', 'action', 'code'].includes(d.group) ? d.group : 'code', keywords: s(d.keywords, 200), timeoutSeconds: Math.min(60, Math.max(1, +d.timeoutSeconds || 10)), fields: [].concat(d.fields || []).slice(0, 30).filter(Boolean).map((x) => part(x)), outputs: [].concat(d.outputs || []).slice(0, 30).filter(Boolean).map((x) => part(x, true)), code: d.code.slice(0, 100000), perm: [].concat(d.perm || []).map(String).filter((p) => OK_PERM.test(p)) };
}
const importNode = async (pane, base) => { try { const [f] = await pickFiles({ accept: '.json' }) || []; if (!f) return; let d; try { d = JSON.parse(await f.text()); } catch { throw new Error('這個檔案不是 JSON'); } make(pane, base, clean(d), '匯入自訂節點'); toast('匯入了。別人寫的程式，先看過、試跑過再放進自動化', { undo: true }); } catch (e) { fail(e); } };
function Ask({ now, close, done, base }) {
  const [t, set] = useState(''), [busy, setBusy] = useState(false);
  const go = async () => { setBusy(true); try { const j = await complete({ system: DRAFT, prompt: now ? `這是現在的節點：\n${JSON.stringify(now)}\n\n請照這個要求修改，輸出改好的完整 JSON：${t}` : t, json: true, use: 'code', maxTokens: 6000 }); const d = clean(j); close(); done(d); } catch (e) { fail(e); setBusy(false); } };
  return html`<div class="ag-gap"><${NeedModel} base=${base} what="請芝芝寫程式" /><${Area} rows=${4} value=${t} onInput=${set} placeholder=${now ? '想改什麼？例如：多一格可以選語言' : '這個節點要做什麼？例如：把一段文字裡的電話號碼都挑出來，去掉重複的'} aria-label="說明" /><footer class="ag-foot"><${Btn} onClick=${() => close()}>取消</${Btn}><${Btn} kind="primary" icon="sparkles" busy=${busy} disabled=${!t.trim() || !aiReady('code')} onClick=${go}>${now ? '請芝芝改' : '請芝芝寫'}</${Btn}></footer></div>`;
}
const askAI = (now, done, base) => sheet(({ close }) => html`<${Ask} now=${now} close=${close} done=${done} base=${base} />`, { title: now ? '請芝芝改這個節點' : '請芝芝寫一個節點', sub: '寫好先給你看，試跑過再儲存', size: 'm' });

// ---------- 全部的節點 ----------
function Shelf({ base }) {
  const pane = usePane(), list = store.all('flownode').slice().sort((a, b) => (b.updatedAt > a.updatedAt ? 1 : -1)), start = (e) => menu(e, [{ label: '從空白開始', icon: 'pencil-line', run: () => make(pane, base, {}) }, { label: '請芝芝寫', icon: 'sparkles', run: () => askAI(null, (d) => { make(pane, base, d); toast('寫好了，先試跑看看'); }, base) }, { label: '匯入檔案', icon: 'upload', run: () => importNode(pane, base) }], { title: '新的節點' });
  return html`<${Frame} base=${base} title="自訂節點" class="ag-nodes" actions=${html`<${Btn} kind="primary" icon="plus" onClick=${start}>做一個</${Btn}>`}><div class="ag-stack">
    ${list.length > 0 && html`<ul class="ag-shelf">${list.map((o) => { const used = flowsUsing(o.id).length, bad = checkCustom(o).length; return html`<li key=${o.id}><button type="button" onClick=${() => pane.go(`${base}/nodes/${o.id}`)}><${Icon} n=${o.icon || 'puzzle'} /><span><b>${titleOf(o)}</b><small>${o.desc || '還沒寫說明'}</small></span><em class=${bad ? 't-warn' : ''}>${bad ? '還沒寫完' : used ? `${used} 條自動化在用` : fmtAgo(o.updatedAt)}</em><${Icon} n="caret-right" class="ag-go" /></button></li>`; })}</ul>`}
    <${Section} title=${list.length ? '從範例開始' : '先拿一個來改'} >${!list.length && html`<p class="ag-quiet">會一點 JavaScript 就能做自己的步驟，做好會出現在自動化的元件庫。</p>`}<div class="ag-ex">${EXAMPLES.map((x) => html`<button type="button" key=${x.title} onClick=${() => make(pane, base, x)}><${Icon} n=${x.icon} /><b>${x.title}</b><small>${x.desc}</small></button>`)}</div></${Section}></div></${Frame}>`;
}

// ---------- 說明 ----------
const openHelp = (put) => sheet(({ close }) => html`<div class="ag-help">${HELP.map((g) => html`<section key=${g.title}><h4>${g.title}</h4><ul>${g.items.map(([code, say]) => html`<li key=${code}><button type="button" title="放進程式" onClick=${() => { close(); put(code); }}><code>${code}</code></button><span>${say}</span></li>`)}</ul></section>`)}<p class="cz-dim">按一下就放進程式。程式跑在隔離的環境：看不到網頁、讀不到芝芝的資料，只有「能用什麼」打開的才能用。</p></div>`, { title: '程式裡能用的', size: 'm' });

// ---------- 編輯 ----------
function Editor({ o, base }) {
  const pane = usePane(), wide = pane.size === 'wide', saved = useMemo(() => pack(o), [o]), [d, setD] = useState(() => drafts.get(o.id) || saved), [tab, setTab] = useState('make'), [line, setLine] = useState(null), ta = useRef(), dirty = !same(d, saved), bad = checkCustom(d), why = (f) => bad.find((b) => b.field === f)?.message, used = flowsUsing(o.id);
  const put = (p) => { const n = { ...d, ...p }; setD(n); if (same(n, saved)) drafts.delete(o.id); else drafts.set(o.id, n); }, reset = () => { drafts.delete(o.id); setD(saved); setLine(null); };
  const save = () => { if (bad.length) return toast(bad[0].message, { tone: 'warn', icon: 'info' }); snapshot(o.id, '儲存前', { force: true }).catch(() => {}); store.update(o.id, pack(d), { label: `修改節點「${d.title}」` }); drafts.delete(o.id); toast(used.length ? `存好了，${used.length} 條自動化下次會用新的` : '存好了，自動化的元件庫裡找得到', { icon: 'check', undo: true }); };
  const jump = (n, go) => { setLine(n); if (go) { setTab('make'); setTimeout(() => focusLine(ta.current, n), 60); } }, insert = (t) => { setTab('make'); setTimeout(() => ta.current && insertAt(ta.current, t), 80); };
  const history = async () => { const l = await versionsOf(o.id).catch(() => []); sheet(({ close }) => (l.length ? html`<${List}>${l.map((v) => html`<${Row} key=${v.key} icon="history" title=${fmtAgo(v.at)} sub=${`${v.data.title || ''}・${(v.data.code || '').split('\n').length} 行`} onClick=${() => { put(pack(v.data)); close(); toast('放回編輯區了，按「儲存」才會換掉'); }} />`)}</${List}>` : html`<p class="ag-quiet">還沒有以前的版本。每次儲存前都會留一份。</p>`), { title: '以前的版本', size: 's' }); };
  const drop = async () => { if (used.length && !(await confirm({ title: `刪除「${titleOf(o)}」？`, text: `${used.slice(0, 5).map((f) => `「${titleOf(f)}」`).join('、')}${used.length > 5 ? ` 等 ${used.length} 條` : ''}用到它，跑到那一步會停下來。`, ok: '刪除', danger: true }))) return; drafts.delete(o.id); store.remove(o.id, { label: `刪除節點「${titleOf(o)}」` }); pane.go(base + '/nodes'); toast('已移到垃圾桶', { undo: true }); };
  const more = () => [{ label: '請芝芝改', icon: 'sparkles', run: () => askAI(pack(d), (n) => { put(n); toast('改好了，還沒儲存。先看過、試跑過'); }, base) }, { label: '以前的版本', icon: 'history', run: history }, { label: '複製一份', icon: 'copy', run: () => { make(pane, base, { ...pack(d), title: d.title + ' 2' }, '複製自訂節點'); toast('已複製', { undo: true }); } }, { label: '匯出', icon: 'download', hint: '只有名稱與程式，沒有金鑰', run: () => { download(JSON.stringify({ chizu: 'flownode', version: 1, ...pack(d) }, null, 2), `${d.title || '節點'}.chizu-node.json`, 'application/json'); toast('已匯出'); } }, dirty && { label: '丟掉這次的修改', icon: 'undo-2', run: reset }, '-', { label: '刪除', icon: 'trash', danger: true, run: drop }];
  const made = html`<div class="ag-make"><section class="ag-id"><button type="button" class="ag-id-i" aria-label="換圖示" onClick=${async (e) => { const v = await pickIcon(e.currentTarget, d.icon); if (v) put({ icon: v }); }}><${Icon} n=${d.icon || 'puzzle'} /></button><div><${Input} value=${d.title} onInput=${(title) => put({ title: title.slice(0, 40) })} placeholder="節點名稱" aria-label="節點名稱" /><${Input} value=${d.desc} onInput=${(desc) => put({ desc: desc.slice(0, 200) })} placeholder="一句話說它做什麼" aria-label="說明" /></div></section>${why('title') && html`<p class="ag-need"><${Icon} n="info" />${why('title')}</p>`}
    <${Parts} list=${d.fields} onChange=${(fields) => put({ fields })} bad=${why('fields')} />
    <section class="ag-sec"><h2>怎麼做<span class="ag-adds"><${Btn} size="s" kind="plain" icon="book-open" onClick=${() => openHelp(insert)}>能用的寫法</${Btn}></span></h2><${CodeArea} value=${d.code} areaRef=${ta} error=${line} onInput=${(code) => { put({ code }); if (line) setLine(null); }} />${why('code') && html`<p class="ag-need"><${Icon} n="info" />${why('code')}</p>`}</section>
    <${Parts} isOut list=${d.outputs} onChange=${(outputs) => put({ outputs })} bad=${why('outputs')} /><${Powers} perm=${d.perm} onChange=${(perm) => put({ perm })} timeout=${d.timeoutSeconds} onTimeout=${(timeoutSeconds) => put({ timeoutSeconds })} bad=${why('perm')} /></div>`;
  const info = { tone: { data: 'sea', action: 'matcha' }[d.group] || 'gray', icon: d.icon || 'puzzle', name: d.title || '未命名的節點', sum: d.desc || '還沒寫說明', def: {} };
  const seen = html`<aside class="ag-view"><section><h2>在自動化裡的樣子</h2><div class="ag-stage"><${Lazy} h=${56} load=${loadCard} node=${{ id: 'x', type: customType(o.id) }} info=${info} /></div><div class="ag-seg"><small>放在元件庫的</small><${Seg} size="s" label="分類" value=${d.group} options=${[{ v: 'data', label: '資料' }, { v: 'action', label: '動作' }, { v: 'code', label: '自訂程式' }]} onChange=${(group) => put({ group })} /></div></section>
    <section><h2>填資料試跑</h2><${TryRun} id=${o.id} key=${JSON.stringify(d.fields.map((f) => [f.id, f.type, f.default]))} node=${d} base=${base} onLine=${jump} /></section></aside>`;
  return html`<${Frame} base=${base} up=${base + '/nodes'} title="自訂節點" wide class="ag-node" more=${more} actions=${html`<${Btn} kind="primary" disabled=${!dirty} onClick=${save}>${dirty ? '儲存' : '已儲存'}</${Btn}>`} tabs=${!wide && html`<${Seg} block label="節點" value=${tab} onChange=${setTab} options=${[{ v: 'make', label: '寫' }, { v: 'view', label: '看與試跑' }]} />`}>
    ${wide ? html`<div class="ag-node-g">${made}${seen}</div>` : tab === 'make' ? made : seen}</${Frame}>`;
}
export default function CustomNode({ route, base = '#/agents' }) {
  const pane = usePane(), id = route?.path[1], o = id && store.get(id); if (!id) return html`<${Shelf} base=${base} />`;
  if (!o || o.deletedAt || o.kind !== 'flownode') return html`<${Frame} base=${base} up=${base + '/nodes'} title="自訂節點"><${Empty} icon="puzzle" title="找不到這個節點" text="可能已經刪掉了，垃圾桶裡 30 天內找得到。" action=${html`<${Btn} onClick=${() => pane.go(base + '/nodes')}>看所有節點</${Btn}>`} /></${Frame}>`;
  return html`<${Editor} key=${id} o=${o} base=${base} />`;
}
