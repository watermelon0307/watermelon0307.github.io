// 應用連接各頁共用的小元件：標誌、狀態、複製框、錯誤說明、一個欄位。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { closeAll, Icon, Btn, IconBtn, Brand, Seg, Select, Input, Area, Toggle, Field, Skeleton, cx, copyText, toast, pickFiles, menu, loadCSS } from '../../core/ui.mjs';
import { mcp, mcpSig } from '../../ai/mcp.mjs';
import { reachOf } from '../registry.mjs';
import { pageOrigin, corsRecipes, bucketCors } from '../cors.mjs';
import { redirectUri } from '../oauth.mjs';
import { asConnectError } from '../connections.mjs';
import { importFrom } from './import.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export const val = (v, ...a) => (typeof v === 'function' ? v(...a) : v);

export const Mark = ({ s, size = 24 }) => html`<span class="cn-mark" aria-hidden="true">${s?.logo ? html`<${Brand} id=${s.logo} name=${s.name} size=${size} />` : html`<${Icon} n=${s?.icon || 'plug'} size=${size - 2} />`}</span>`;
export const Reach = ({ s }) => { const r = reachOf(s); return html`<span class=${`cn-tag t-${r.tone}`}><${Icon} n=${r.icon} />${r.label}</span>`; };

const BAD = { expired: '要重新授權', auth: '金鑰不對', forbidden: '權限不夠', cors: '對方沒開放', unreachable: '連不上', timeout: '沒有回應', offline: '目前離線', missing: '找不到了', url: '網址不對', setup: '還沒設定好' };
export function stateOf(c) {
  const s = c.status; if (!s) return { tone: 'idle', icon: 'circle-dashed', label: '還沒測試' };
  if (!s.ok) return { tone: 'bad', icon: 'warning-circle', label: BAD[s.code] || '要處理' };
  return s.warn ? { tone: 'warn', icon: 'warning', label: '要留意' } : { tone: 'ok', icon: 'check-circle', label: '正常' };
}
export const State = ({ c }) => { const s = stateOf(c); return html`<span class=${`cn-tag t-${s.tone}`}><${Icon} n=${s.icon} />${s.label}</span>`; };

// ── 可以複製的內容 ──
const copy = async (text) => { const ok = await copyText(text); toast(ok ? '已複製' : '複製不了，請自己選取', { tone: ok ? 'ok' : 'bad' }); };
const TEXTS = { origin: pageOrigin, redirect: redirectUri, bucket: bucketCors };
export const textOf = (v) => { const x = val(v); return TEXTS[x] ? TEXTS[x]() : x; };
export function Copy({ text, label }) {
  const many = text.includes('\n');
  return html`<div class="cn-copy">${label && html`<small>${label}</small>`}<div class=${cx(many && 'is-many')}><code tabindex=${many ? 0 : undefined}>${text}</code><${IconBtn} n="copy" label=${`複製${label || ''}`} onClick=${() => copy(text)} /></div></div>`;
}
// 同一件事在不同系統的寫法（Caddy、nginx；macOS、Windows）：用分頁切換，不要一次全攤開
export function Recipes({ list }) {
  const guess = /Win/.test(navigator.platform) ? 'win' : /Mac|iP/.test(navigator.platform) ? 'mac' : /Linux/.test(navigator.platform) ? 'linux' : '';
  const [id, set] = useState(() => (list.find((r) => r.id === guess) || list[0]).id), cur = list.find((r) => r.id === id) || list[0];
  return html`<div class="cn-recipes">${list.length > 1 && html`<${Seg} size="s" label="選你用的" value=${cur.id} options=${list.map((r) => ({ v: r.id, label: r.name }))} onChange=${set} />`}<${Copy} text=${cur.text} label=${list.length > 1 ? '' : cur.name} /></div>`;
}
export const recipesOf = (kind) => corsRecipes(kind);

// ── 帶人去別的地方 ──
// 從「改設定」這類面板裡離開時，面板要先收起來，不然會蓋在新的一頁上面
export const leave = (pane, hash) => { closeAll(); pane.go(hash); };
export function openTo(pane, base, to) {
  if (String(to).startsWith('import:')) return importFrom(to.slice(7));
  const at = { relay: '/connect/relay', folder: '/connect/folder', mcp: '/mcp', models: '/models' }[to]; if (at) leave(pane, base + at);
}
export function Ways({ s, base, skip }) {
  const pane = usePane(), list = (s.other || []).filter((o) => o.open !== skip); if (!list.length) return null;
  return html`<div class="cn-ways"><b>也可以這樣做</b>${list.map((o) => html`<${o.open ? 'button' : 'p'} type=${o.open ? 'button' : undefined} key=${o.title} onClick=${o.open ? () => openTo(pane, base, o.open) : undefined}><span><b>${o.title}</b><small>${o.text}</small></span>${o.open && html`<${Icon} n="caret-right" />`}</${o.open ? 'button' : 'p'}>`)}</div>`;
}
// 出錯時的說明：發生什麼事、接下來怎麼做、可以直接貼的設定。原始訊息收起來，需要的人再看
const GO = { relay: '設定自己的轉接', mcp: '打開 MCP 工具' };
export function Trouble({ error, s, base, children }) {
  const pane = usePane(), e = asConnectError(error), list = e.copy ? [].concat(val(e.copy)) : null;
  return html`<div class="cn-bad" role="alert"><h3><${Icon} n="warning-circle" />${e.message}</h3>
    ${e.steps?.length > 0 && html`<ol>${e.steps.map((t) => html`<li key=${t}>${t}</li>`)}</ol>`}
    ${list?.length > 0 && html`<${Recipes} list=${list} />`}
    ${(children || GO[e.open]) && html`<div class="cn-acts">${GO[e.open] && html`<${Btn} onClick=${() => openTo(pane, base, e.open)}>${GO[e.open]}</${Btn}>`}${children}</div>`}
    ${s && ['cors', 'unreachable', 'unsupported', 'mixed'].includes(e.code) && html`<${Ways} s=${s} base=${base} />`}
    ${e.detail && html`<details><summary>原始訊息</summary><code>${e.detail}</code></details>`}</div>`;
}

// ── 欄位 ──
export function Secret({ value = '', onInput, placeholder, stored, label }) {
  const [show, set] = useState(false);
  return html`<${Input} type=${show ? 'text' : 'password'} autocomplete="new-password" autocapitalize="off" spellcheck=${false} aria-label=${label} value=${value} onInput=${onInput} placeholder=${stored ? '已經存好了，要換才填' : placeholder} end=${html`<${IconBtn} n=${show ? 'eye-slash' : 'eye'} size="s" label=${show ? '藏起來' : '顯示內容'} onClick=${() => set(!show)} />`} />`;
}
// 名稱＝值，一行一組；最後一行永遠是空的，填了就再多一行
function Pairs({ value, onChange }) {
  const [rows, set] = useState(() => [...Object.entries(value || {}), ['', '']]);
  const put = (i, j, v) => { let next = rows.map((r, n) => (n === i ? (j ? [r[0], v] : [v, r[1]]) : r)); if (next.at(-1).some(Boolean)) next = [...next, ['', '']]; set(next); onChange(Object.fromEntries(next.filter(([k]) => k.trim()).map(([k, x]) => [k.trim(), x]))); };
  return html`<div class="cn-pairs">${rows.map((r, i) => html`<div key=${i}><${Input} value=${r[0]} placeholder="名稱" aria-label=${`第 ${i + 1} 組的名稱`} onInput=${(v) => put(i, 0, v)} /><${Input} value=${r[1]} placeholder="值" aria-label=${`第 ${i + 1} 組的值`} onInput=${(v) => put(i, 1, v)} /></div>`)}</div>`;
}
// 選一台已經加好、而且真的有需要那個工具的 MCP 服務
function ServerPick({ f, value, onChange, base }) {
  const pane = usePane(), { servers, state, error } = mcpSig.value; useEffect(() => { mcp().catch(() => {}); }, []);
  if (state === 'idle' || state === 'loading') return html`<${Skeleton} lines=${1} />`;
  const fit = servers.filter((x) => x.tools?.some((t) => t.name === f.match));
  if (fit.length) return html`<${Select} label=${f.label} value=${value} placeholder="選一台" options=${fit.map((x) => ({ v: x.id, label: x.name, sub: x.on ? '' : '目前關著' }))} onChange=${onChange} />`;
  return html`<div class="cn-none"><span>${error ? `MCP 沒有載入：${error}` : '還沒有加好的 MCP 服務'}</span><${Btn} size="s" onClick=${() => leave(pane, base + '/mcp')}>去 MCP 工具新增</${Btn}></div>`;
}
function FilePick({ value, onChange, label }) {
  const pick = async () => { const [x] = await pickFiles(); if (x) onChange(x); };
  return value ? html`<div class="cn-none"><span>${value.name}</span><${IconBtn} n="x" size="s" label=${`拿掉${label}`} onClick=${() => onChange(undefined)} /></div>` : html`<${Btn} icon="paperclip" onClick=${pick}>選檔案</${Btn}>`;
}
const plain = { autocapitalize: 'off', autocorrect: 'off', spellcheck: false };
/** 一個欄位。values 是同一張表單的全部值；conn() 給「自動找」用；stored：機密已經存過 */
export function One({ f, values, set, conn, stored, miss, base }) {
  const v = values[f.id], put = (x) => set(f.id, x), [busy, setBusy] = useState(false), [bad, setBad] = useState(''), place = val(f.placeholder, values), options = val(f.options, values);
  useEffect(() => setBad(''), [v]);
  if (f.type === 'toggle') return html`<${Field} label=${f.label} hint=${val(f.hint, values)} row><${Toggle} on=${!!v} label=${f.label} onChange=${put} /></${Field}>`;
  const find = async (e) => {
    const at = e.currentTarget; setBusy(true); setBad('');
    try { const list = await f.find.run(conn()); if (!list.length) setBad('沒有找到'); else if (list.length === 1) { put(list[0].v); toast(`找到了：${list[0].label}`); } else menu(at, list.map((o) => ({ label: o.label, hint: o.hint, checked: o.v === v, run: () => put(o.v) })), { title: f.label }); } catch (x) { const err = asConnectError(x); setBad([err.message, err.steps?.[0]].filter(Boolean).join('。')); } finally { setBusy(false); }
  };
  const load = async () => { const [x] = await pickFiles({ accept: f.file.accept }); if (!x) return; try { put([v, await f.file.read(x)].filter(Boolean).join('\n')); } catch (e) { setBad(e.message); } };
  const input = {
    select: () => html`<${Select} label=${f.label} value=${v ?? val(f.default)} options=${(options || []).map((o) => (o.hint ? { ...o, sub: o.hint } : o))} onChange=${put} />`,
    secret: () => html`<${Secret} label=${f.label} value=${v} stored=${stored} placeholder=${place} onInput=${put} />`,
    longtext: () => html`<${Area} aria-label=${f.label} value=${v || ''} rows=${3} placeholder=${place} onInput=${put} />`,
    json: () => html`<${Area} class="cn-mono" aria-label=${f.label} value=${v || ''} rows=${3} placeholder=${place} onInput=${put} ...${plain} />`,
    number: () => html`<${Input} type="number" inputmode="decimal" aria-label=${f.label} value=${v ?? ''} placeholder=${place} onInput=${put} />`,
    date: () => html`<${Input} type="date" aria-label=${f.label} value=${v || ''} onInput=${put} />`,
    datetime: () => html`<${Input} type="datetime-local" aria-label=${f.label} value=${v || ''} onInput=${put} />`,
    map: () => html`<${Pairs} value=${v} onChange=${put} />`,
    file: () => html`<${FilePick} value=${v} label=${f.label} onChange=${put} />`,
    mcp: () => html`<${ServerPick} f=${f} value=${v} base=${base} onChange=${put} />`,
    url: () => html`<${Input} type="url" inputmode="url" aria-label=${f.label} value=${v || ''} placeholder=${place} onInput=${put} ...${plain} />`
  }[f.type] || (() => html`<${Input} aria-label=${f.label} value=${Array.isArray(v) ? v.join('、') : v || ''} placeholder=${place} onInput=${put} ...${plain} />`);
  const copy = async () => { const ok = await copyText(v || ''); toast(ok ? '複製好了' : '這個瀏覽器不讓網頁複製，按眼睛看完整內容再抄', { tone: ok ? 'ok' : 'warn' }); };
  const side = f.find ? html`<${Btn} icon="search" busy=${busy} onClick=${find}>${f.find.label}</${Btn}>` : f.make ? html`<span class="cn-two"><${Btn} icon="copy" onClick=${copy}>複製</${Btn}><${Btn} icon="shuffle" onClick=${() => put(f.make.run())}>${f.make.label}</${Btn}></span>` : f.file ? html`<${Btn} icon="upload" onClick=${load}>${f.file.label}</${Btn}>` : null;
  const free = !f.required && !stored && !['select', 'file', 'mcp', 'map'].includes(f.type) && f.default === undefined;
  return html`<${Field} label=${f.label} end=${free && html`<small class="cn-free">可以不填</small>`} hint=${val(f.hint, values)} error=${bad || (miss ? '這一欄要填' : '')}>${side ? html`<div class=${cx('cn-with', f.type === 'longtext' && 'is-tall')}>${input()}${side}</div>` : input()}</${Field}>`;
}
// 送出前把字串整理成動作要的型別
export function paramsOf(a, values) {
  const out = {};
  for (const f of a.fields) {
    const v = values[f.id]; if (v === undefined || v === '' || (f.when && !f.when(values))) continue;
    out[f.id] = f.type === 'number' ? Number(v) : f.type === 'tags' && !Array.isArray(v) ? String(v).split(/[,，、\s]+/).filter(Boolean) : v;
  }
  return out;
}
