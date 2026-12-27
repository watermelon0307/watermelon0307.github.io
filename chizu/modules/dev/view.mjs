// 開發者中心：工具（能叫什麼、試跑）、外掛（自己寫）、Webhook、資料（原始內容）、紀錄。
import { html, useState, useMemo } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { toolList, modules, PERMS, permFor, runTool, toolLog, kindInfo, titleOf, iconOf, routeOf, regSig } from '../../core/registry.mjs';
import { settings } from '../../core/settings.mjs';
import { secrets } from '../../core/secrets.mjs';
import { snapshot } from '../../core/versions.mjs';
import { usePane } from '../../core/router.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { Page, Btn, IconBtn, Icon, Seg, Chip, Search, Select, Toggle, Input, Field, Section, Note, Empty, cx, sheet, toast, confirm, copyText, useMore } from '../../core/ui.mjs';
import { SchemaForm, labelOf } from '../../core/ui/toolform.mjs';
import { hooks, hookLog, saveHook, dropHook, send, bodyOf, sendable, EVENTS, FORMATS } from './hooks.mjs';
import { Plugins } from './plugins.mjs';
import { Code } from './code.mjs';

const TABS = [['tools', '工具'], ['plugins', '外掛'], ['hooks', 'Webhook'], ['data', '資料'], ['log', '紀錄']];
export const J = (v) => { try { return JSON.stringify(v, null, 2) ?? String(v); } catch { return String(v); } };
export const copy = (t) => copyText(t).then(() => toast('已複製'));
export default function Dev({ path }) {
  const pane = usePane(), tab = TABS.some(([v]) => v === path[0]) ? path[0] : 'tools', id = path[1] ? decodeURIComponent(path[1]) : null, deep = id && pane.size === 'narrow', V = { tools: Tools, plugins: Plugins, hooks: Hooks, data: Data, log: Log }[tab];
  if (tab === 'plugins' && id) return html`<${Plugins} id=${id} />`;
  return html`<${Page} title="開發者中心" class=${cx('dv', 'is-' + tab)} back=${deep ? () => pane.go('#/dev/' + tab) : undefined} more=${[{ label: '在主控台裡用', icon: 'terminal', run: openConsole }, { label: '接外部工具（MCP）', icon: 'plug-2', run: () => pane.go('#/ai/connect') }, { label: '芝芝的技能', icon: 'sparkle', run: () => pane.go('#/ai/skills') }]} tabs=${!deep && html`<${Seg} label="看哪一種" value=${tab} block=${pane.size === 'narrow'} onChange=${(v) => pane.go('#/dev/' + v, { replace: true })} options=${TABS.map(([v, label]) => ({ v, label }))} />`}><${V} id=${id} /></${Page}>`;
}
const openConsole = () => sheet(() => html`<div class="dv-con"><p>在電腦的瀏覽器打開主控台，輸入 <code>chizu.help()</code> 看用法。做的事都能按復原。</p>${[['加一件待辦', "await chizu.run('create_task', { title: '買牛奶', due: '2026-12-31' })"], ['列出所有筆記的標題', "chizu.list('note').map((n) => n.title)"], ['內容有變就印出來', 'const stop = chizu.on((e) => console.log(e))']].map(([t, c]) => html`<${Snip} key=${t} title=${t} code=${c} />`)}</div>`, { title: '在主控台裡用', size: 'm' });
const Snip = ({ title, code }) => html`<figure class="dv-snip"><figcaption>${title}<${IconBtn} n="copy" size="s" label="複製" onClick=${() => copy(code)} /></figcaption><pre>${code}</pre></figure>`;

// ---------- 工具 ----------
const sayArgs = (a) => { const e = Object.entries(a); return e.length ? '{ ' + e.map(([k, v]) => `${/^[a-z_]\w*$/i.test(k) ? k : JSON.stringify(k)}: ${JSON.stringify(v)}`).join(', ') + ' }' : '{}'; };
function Tools({ id }) {
  regSig.value; const pane = usePane(), narrow = pane.size === 'narrow', [q, setQ] = useState(''), all = toolList(), s = q.trim().toLowerCase(), hit = all.filter((t) => !s || `${t.name} ${t.title} ${t.desc || ''} ${t.keywords || ''}`.toLowerCase().includes(s)), cur = all.find((t) => t.name === id) || (narrow ? null : hit[0] || null);
  const by = new Map(); for (const t of hit) { const k = t.module || (t.name.startsWith('x_') ? '外掛' : '共用'); by.set(k, [...(by.get(k) || []), t]); }
  const list = html`<div class="dv-l"><${Search} value=${q} onInput=${setQ} placeholder=${`找工具（${all.length} 個）`} /><nav aria-label="工具">${[...by].map(([k, l]) => html`<section key=${k}><h3>${modules.get(k)?.name || k}</h3>${l.map((t) => html`<a key=${t.name} href=${'#/dev/tools/' + t.name} class=${cx(cur === t && 'is-on')} aria-current=${cur === t ? 'page' : undefined} onClick=${(e) => { e.preventDefault(); pane.go('#/dev/tools/' + t.name, { replace: !narrow }); }}><b>${t.title}</b><code>${t.name}</code></a>`)}</section>`)}${!hit.length && html`<p class="cz-dim">沒有「${q}」</p>`}</nav></div>`;
  return narrow ? (cur ? html`<${Tool} key=${cur.name} t=${cur} />` : list) : html`<div class="dv-two">${list}${cur && html`<${Tool} key=${cur.name} t=${cur} />`}</div>`;
}
const PERM_SAY = { allow: '芝芝可以直接做', ask: '芝芝會先問你', deny: '芝芝不能做' };
function Tool({ t }) {
  const [a, setA] = useState({}), [r, setR] = useState(null), [busy, setBusy] = useState(false), p = Object.entries(t.params?.properties || {}), req = new Set(t.params?.required || []), code = `await chizu.run('${t.name}', ${sayArgs(a)})`;
  const run = async () => { if (t.perm === 'delete' && !(await confirm({ title: `真的執行「${t.title}」？`, text: '這是試跑，但會動到真的內容。做完可以復原。', ok: '執行', danger: true }))) return; setBusy(true); const x = performance.now(); try { const v = await runTool(t.name, a, { source: 'user' }); setR({ ok: true, v, ms: performance.now() - x }); } catch (e) { setR({ ok: false, e: e.message, ms: performance.now() - x }); } setBusy(false); };
  return html`<article class="dv-d"><header><h2>${t.title}</h2><p>${t.desc}</p><p class="dv-meta"><code>${t.name}</code><span>${PERMS[t.perm]}</span><span>${PERM_SAY[permFor(t, { source: 'ai' })]}</span></p></header>
    ${p.length > 0 && html`<section><h3>參數</h3><dl class="dv-args">${p.map(([k, s]) => html`<div key=${k}><dt><code>${k}</code>${req.has(k) && html`<em>必填</em>`}</dt><dd>${labelOf(k, s)}${s.description && s.description !== labelOf(k, s) ? `：${s.description}` : ''}<small>${s.enum ? s.enum.slice(0, 12).join('、') + (s.enum.length > 12 ? '…' : '') : [].concat(s.type || 'any').join('、')}</small></dd></div>`)}</dl></section>`}
    <section><h3>試跑</h3>${p.length > 0 && html`<${SchemaForm} schema=${t.params} value=${a} onChange=${setA} />`}<div class="dv-run"><${Btn} icon="play" busy=${busy} onClick=${run}>執行</${Btn}><button type="button" class="dv-copy" aria-label="複製程式" onClick=${() => copy(code)}><code>${code}</code><${Icon} n="copy" /></button></div>${t.perm !== 'read' && html`<p class="cz-dim dv-tip">會動到真的內容，做完可以復原。</p>`}
      ${r && html`<div class=${cx('dv-out', !r.ok && 'is-bad')} role="status"><header><b>${r.ok ? r.v.message?.split('\n')[0] || '完成' : r.e}</b><span>${Math.round(r.ms)} 毫秒</span>${r.v?.undoId && html`<${Btn} size="s" onClick=${() => { store.undoStep(r.v.undoId); toast('已復原'); setR(null); }}>復原</${Btn}>`}</header>${r.ok && html`<pre>${J({ ...r.v, undoId: undefined }).slice(0, 20000)}</pre>`}</div>`}</section></article>`;
}

// ---------- Webhook ----------
function Hooks() {
  const l = hooks(), log = hookLog.value;
  return html`<p class="dv-lead">內容有變時通知別的服務，例如 Slack、Discord 或自己的伺服器。只有這台裝置開著的時候會送；私密的種類和設了密碼的不會送。</p>
    ${l.length ? html`<ul class="dv-hooks">${l.map((h) => html`<li key=${h.id}><button type="button" onClick=${() => editHook(h)}><b>${h.name || h.host}</b><small>${h.host}・${(h.events?.length ? h.events.map((e) => EVENTS[e]) : ['全部']).join('、')}・${(h.kinds?.length ? h.kinds.map((k) => kindInfo(k).name) : ['所有種類']).join('、')}</small></button><${Toggle} on=${h.on !== false} label=${`打開「${h.name || h.host}」`} onChange=${(on) => saveHook({ ...h, on })} /></li>`)}</ul><${Btn} icon="plus" onClick=${() => editHook()}>再加一個</${Btn}>` : html`<${Empty} icon="webhook" title="還沒有要通知的地方" action=${html`<${Btn} icon="plus" onClick=${() => editHook()}>加一個網址</${Btn}>`} />`}
    ${log.length > 0 && html`<${Section} title="送過的"><ul class="dv-log">${log.slice(0, 30).map((e) => html`<li key=${e.id} class=${cx(!e.ok && 'is-bad')}><div class="dv-line"><i /><span><b>${EVENTS[e.event]}「${e.title}」</b><small>${e.note || `送到 ${e.name}`}</small></span><time>${fmtAgo(e.at)}</time></div></li>`)}</ul></${Section}>`}`;
}
const editHook = (h) => sheet(({ close }) => html`<${HookForm} h0=${h} close=${close} />`, { title: h ? '改這個通知' : '通知另一個服務', size: 'm' });
function HookForm({ h0, close }) {
  const [h, set] = useState(h0 || { name: '', events: ['create', 'done'], kinds: [], format: 'json', on: true }), [url, setUrl] = useState(''), [busy, setBusy] = useState(false), up = (p) => set((x) => ({ ...x, ...p })), flip = (k, v) => up({ [k]: (h[k] || []).includes(v) ? h[k].filter((x) => x !== v) : [...(h[k] || []), v] }), sample = store.all('task')[0] || { id: 'task_x', kind: 'task', title: '範例待辦' };
  const see = (v) => { setUrl(v); if (/hooks\.slack\.com/.test(v)) up({ format: 'slack' }); else if (/discord(app)?\.com\/api\/webhooks/.test(v)) up({ format: 'discord' }); }, save = async (test) => { setBusy(true); try { const n = await saveHook(h, url); if (test) { set(n); setUrl(''); const r = await send(n, 'create', sample); toast(r.ok ? r.note || '對方收到了' : r.note, { tone: r.ok ? 'ok' : 'bad' }); } else { toast('存好了'); close(); } } catch (e) { toast(e.message, { tone: 'bad' }); } setBusy(false); };
  return html`<div class="cz-form dv-form"><${Field} label="網址" hint=${h.host ? `已經存了 ${h.host} 的網址，要換才填` : '會加密放在這台裝置，不會進備份檔和紀錄'}><${Input} type="password" autocomplete="off" value=${url} onInput=${see} placeholder="https://" aria-label="網址" /></${Field}><${Field} label="名字"><${Input} value=${h.name} onInput=${(name) => up({ name })} placeholder="例如：小組頻道" aria-label="名字" /></${Field}>
    <${Field} label="什麼時候送"><div class="dv-chips">${Object.entries(EVENTS).map(([k, n]) => html`<${Chip} key=${k} on=${h.events.includes(k)} onClick=${() => flip('events', k)}>${n}</${Chip}>`)}</div></${Field}><${Field} label="哪些內容" hint="都不選就是全部"><div class="dv-chips">${sendable().map((k) => html`<${Chip} key=${k.kind} on=${h.kinds.includes(k.kind)} onClick=${() => flip('kinds', k.kind)}>${k.name}</${Chip}>`)}</div></${Field}>
    <${Field} label="格式"><${Seg} label="格式" value=${h.format} onChange=${(format) => up({ format })} options=${Object.entries(FORMATS).map(([v, label]) => ({ v, label }))} /></${Field}><details class="dv-more"><summary>會送出去的內容長這樣</summary><pre>${J(bodyOf(h, 'create', sample))}</pre></details>
    <footer class="cz-out-f">${h0 && html`<${IconBtn} n="trash" label="刪掉這個通知" onClick=${async () => { if (await confirm({ title: `刪掉「${h.name || h.host}」？`, text: '網址也會一起清掉，不能復原。', ok: '刪掉', danger: true })) { await dropHook(h0); close(); } }} />`}<span class="sp" /><${Btn} busy=${busy} onClick=${() => save(true)} disabled=${!h.host && !url}>存起來並試送</${Btn}><${Btn} kind="primary" busy=${busy} disabled=${!h.host && !url} onClick=${() => save()}>存起來</${Btn}></footer></div>`;
}

// ---------- 資料 ----------
function Data({ id }) {
  const pane = usePane(), narrow = pane.size === 'narrow', [q, setQ] = useState(''), [kind, setKind] = useState(''), s = q.trim().toLowerCase(), all = store.everything().filter((o) => (!kind || o.kind === kind) && (!s || o.id === q.trim() || titleOf(o).toLowerCase().includes(s))).sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)), counts = useMemo(() => { const m = new Map(); for (const o of store.everything()) m.set(o.kind, (m.get(o.kind) || 0) + 1); return m; }, [all.length, kind]), [n, more] = useMore(all.length, 60), o = id ? store.get(id) : null;
  const list = html`<div class="dv-l"><${Search} value=${q} onInput=${setQ} placeholder="標題或編號" /><${Select} label="種類" value=${kind} onChange=${setKind} options=${[{ v: '', label: `全部（${store.everything().length}）` }, ...[...counts].map(([k, c]) => ({ v: k, label: `${kindInfo(k).name}（${c}）` }))]} /><nav aria-label="內容">${all.slice(0, n).map((x) => html`<a key=${x.id} href=${'#/dev/data/' + x.id} class=${cx(x.id === id && 'is-on')} onClick=${(e) => { e.preventDefault(); pane.go('#/dev/data/' + x.id, { replace: !narrow }); }}><b><${Icon} n=${iconOf(x)} />${titleOf(x)}</b><code>${x.id}</code></a>`)}${more}${!all.length && html`<p class="cz-dim">沒有東西</p>`}</nav></div>`;
  const view = o ? html`<${Raw} key=${o.id} o=${o} />` : id ? html`<${Empty} small title="這一筆已經不在了" />` : html`<div class="dv-pick"><${Empty} small icon="braces" title="選一筆看原始內容" /></div>`; return narrow ? (id ? view : list) : html`<div class="dv-two">${list}${view}</div>`;
}
const FIXED = ['id', 'kind', 'version', 'createdAt', 'updatedAt'];
function Raw({ o }) {
  const pane = usePane(), src = useMemo(() => J(Object.fromEntries(Object.entries(o).filter(([k]) => !FIXED.includes(k)))), [o]), [t, set] = useState(null), v = t ?? src; let bad = ''; try { const j = JSON.parse(v); if (!j || typeof j !== 'object' || Array.isArray(j)) bad = '要是一組 { } 資料'; } catch (e) { bad = 'JSON 還沒寫對：' + e.message; }
  const save = async () => { const n = JSON.parse(v); for (const k of FIXED) delete n[k]; await snapshot(o.id, '改原始內容前'); const gone = Object.fromEntries(Object.keys(o).filter((k) => !FIXED.includes(k) && !(k in n)).map((k) => [k, undefined])); store.update(o.id, { ...gone, ...n }, { label: `改「${titleOf(o)}」的原始內容` }); set(null); toast('存好了', { undo: true }); };
  return html`<article class="dv-d"><header><h2>${titleOf(o)}</h2><p class="dv-meta"><code>${o.id}</code><span>${kindInfo(o.kind).name}（${o.kind}）</span><span>第 ${o.version} 版</span></p></header>${o.secret ? html`<${Note}>這一筆設了密碼，先到它的頁面解鎖，這裡不顯示內容。</${Note}>` : html`<${Code} value=${v} onChange=${set} lang="json" label="原始內容" min=${320} />`}${t != null && bad && html`<p class="dv-bad" role="alert">${bad}</p>`}
    ${!o.secret && html`<footer class="cz-out-f"><${Btn} kind=${t != null && t !== src ? 'primary' : undefined} disabled=${t == null || t === src || !!bad} onClick=${save}>存起來</${Btn}>${t != null && t !== src && html`<${Btn} kind="plain" onClick=${() => set(null)}>不改了</${Btn}>`}<span class="sp" /><${Btn} icon="copy" onClick=${() => copy(J(o))}>複製</${Btn}>${routeOf(o) && html`<${IconBtn} n="arrow-up-right" label="打開它的頁面" onClick=${() => pane.go(routeOf(o))} />`}</footer>`}</article>`;
}

// ---------- 紀錄 ----------
const WHO = { user: '你', ai: '芝芝', flow: '自動化', plugin: '外掛', app: '小應用', voice: '語音' };
function Log() {
  const [f, setF] = useState(''), all = toolLog.value, l = all.filter((e) => !f || (f === 'bad' ? !e.ok : f === 'write' ? e.perm !== 'read' : e.source === f)), [open, setOpen] = useState(null), [n, more] = useMore(l.length, 50), who = [...new Set(all.map((e) => e.source))].filter((s) => s !== 'user' && WHO[s]);
  if (!all.length) return html`<${Empty} icon="list" title="還沒有紀錄" text="芝芝、自動化和你執行過的動作會列在這裡，只存在這台裝置。" />`;
  return html`<div class="dv-chips dv-f">${[['', '全部'], ['write', '有改東西'], ['bad', '失敗'], ...who.map((s) => [s, WHO[s]])].map(([v, t]) => html`<${Chip} key=${v} on=${f === v} onClick=${() => setF(v)}>${t}</${Chip}>`)}<span class="sp" /><${Btn} size="s" kind="plain" onClick=${async () => { if (await confirm({ title: '清掉紀錄？', text: '只清掉這份清單，做過的事不會變。', ok: '清掉', danger: true })) { toolLog.value = []; settings.set('log.tools', []); } }}>清掉</${Btn}></div>
    <ul class="dv-log">${l.slice(0, n).map((e) => html`<li key=${e.id} class=${cx(!e.ok && 'is-bad', open === e.id && 'is-open')}><button type="button" class="dv-line" aria-expanded=${open === e.id} onClick=${() => setOpen(open === e.id ? null : e.id)}><i /><span><b>${e.title}</b><small>${e.ok ? e.message?.split('\n')[0] || '完成' : e.error}</small></span><time>${WHO[e.source] || e.source}・${fmtAgo(e.at)}</time></button>${open === e.id && html`<div class="dv-e"><p class="dv-meta"><code>${e.tool}</code><span>${PERMS[e.perm]}</span>${e.ms != null && html`<span>${e.ms} 毫秒</span>`}</p>${e.private ? html`<small>此操作只保留執行狀態。</small>` : html`<pre>${J(secrets.redact(e.args))}</pre>`}${e.undoId && html`<${Btn} size="s" icon="arrow-counter-clockwise" onClick=${() => { const x = store.undoStep(e.undoId); toast(x ? '已復原：' + x : '這一步太久了，沒辦法從這裡復原'); }}>復原這一步</${Btn}>`}</div>`}</li>`)}</ul>${more}${!l.length && html`<p class="cz-dim">沒有這種紀錄</p>`}`;
}
