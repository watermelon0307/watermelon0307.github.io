// 讓別的程式用芝芝。三條路共用同一套檢查：同一個網站的其他分頁（BroadcastChannel）、打開或嵌著芝芝的頁面（postMessage）、電腦上的小程式（socket.mjs）。
// 預設關著。每一個對象都要先配對，再照五種權限檢查；刪除和對外的動作每一次都問，不能改成一律可以。
//   apiOn setApi(on)｜clients() setClient(id, patch) dropClient(id)｜serve(client, method, params, send)｜startBridge()
import { signal, html, useState } from '../core/lib.mjs';
import { store } from '../core/store.mjs';
import { settings } from '../core/settings.mjs';
import { kinds, kindInfo, toolList, tools, runTool, permFor, moreReady } from '../core/registry.mjs';
import { shortId } from '../core/id.mjs';
import { nowISO } from '../core/time.mjs';
import { has } from '../core/find.mjs';
import { dialog, toast, Btn, Icon, Select } from '../core/ui.mjs';
import { NEVER, STATES } from './perms.mjs';
import { API } from './kinds.mjs';
import { hashOf as hashBytes } from './pack.mjs';
import { makeApi } from './api.mjs';
import { askUse } from './ask.mjs';
import { note } from './log.mjs';

const hashOf = (text) => hashBytes(new TextEncoder().encode(text));
export const SCOPES = [
  { id: 'read', name: '看內容和搜尋', icon: 'eye', start: 'on', choices: ['on', 'ask', 'off'] }, { id: 'create', name: '新增', icon: 'plus', start: 'ask', choices: ['on', 'ask', 'off'] }, { id: 'update', name: '修改', icon: 'pencil', start: 'ask', choices: ['on', 'ask', 'off'] },
  { id: 'delete', name: '刪除', icon: 'trash-2', start: 'ask', choices: ['ask', 'off'] }, { id: 'external', name: '對外的動作（寄信、連線、分享）', icon: 'send', start: 'ask', choices: ['ask', 'off'] }
];
const KEY = 'api.clients', oneOf = (s, v) => { const S = SCOPES.find((x) => x.id === s); return S.choices.includes(v) ? v : S.start; };
export const apiOn = () => !!settings.get('api.on', false), clients = () => settings.get(KEY, []), clientOf = (id) => settings.peek(KEY, []).find((c) => c.id === id);
export const setClient = (id, patch) => settings.set(KEY, (l = []) => l.map((c) => (c.id === id ? { ...c, ...patch, grants: { ...c.grants, ...patch.grants } } : c)));
export const dropClient = (id) => settings.set(KEY, (l = []) => l.filter((c) => c.id !== id));
export const addClient = (c) => { const rec = { id: shortId(10), at: nowISO(), last: null, ...c, grants: Object.fromEntries(SCOPES.map((s) => [s.id, c.grants?.[s.id] ? oneOf(s.id, c.grants[s.id]) : 'off'])) }; settings.set(KEY, (l = []) => [rec, ...l.filter((x) => x.id !== rec.id)].slice(0, 40)); return rec; };

// ---------- 能做的事 ----------
const scopeOf = (perm) => (perm === 'share' ? 'external' : perm), kindsOpen = () => [...kinds.keys()].filter((k) => !NEVER.has(k) && !kindInfo(k).private);
/** 對方看成一個什麼都宣告過的外掛，實際能不能做看五種權限 */
function apiFor(c) {
  const list = kindsOpen().flatMap((k) => ['read', 'create', 'update', 'delete'].map((act) => ({ id: `${act}:${k}`, type: 'data', act, kind: k }))); return makeApi({ id: 'api:' + c.id, name: c.name, manifest: { permissions: list, config: [] }, grants: () => { const g = clientOf(c.id)?.grants || {}; return Object.fromEntries(list.map((p) => [p.id, g[p.act] || 'off'])); }, config: () => ({}), allowAlways: (id) => { const s = id.split(':')[0]; setClient(c.id, { grants: { [s]: oneOf(s, 'on') } }); }, own: { read: () => ({}), write() {} } });
}
async function callTool(c, name, args = {}) {
  await moreReady(); const t = tools.get(String(name)), scope = t && scopeOf(t.perm), state = clientOf(c.id)?.grants?.[scope] || 'off'; if (!t) throw new Error(`沒有「${name}」這個工具，先用 tools.list 找`); if (state === 'off') throw new Error(`使用者沒有開放「${SCOPES.find((s) => s.id === scope).name}」`);
  const ask = async (x) => !!(await askUse({ name: c.name }, { id: 'tool:' + t.name }, { title: `使用「${t.title}」`, text: t.desc?.split('\n')[0]?.slice(0, 120), preview: x.preview, tool: t, args: x.args })), ctx = { source: 'plugin', who: c.name, confirm: ask };
  if (state === 'ask' && permFor(t, ctx) === 'allow') { let preview = null; try { preview = await t.preview?.(args, ctx); } catch { /* 沒有預覽就列參數 */ } if (!(await ask({ args, preview }))) throw new Error('使用者沒有同意'); }
  const r = await runTool(t.name, args, ctx); note({ ext: 'api:' + c.id, name: c.name, op: 'tool', what: `使用「${t.title}」`, ok: true }); return { message: r.message || '', data: r.data ?? null, ids: r.ids || [] };
}
const METHODS = {
  hello: async (c) => ({ app: '芝芝', api: API, you: c.name, grants: c.grants }),
  'kinds.list': async () => kindsOpen().map((k) => ({ kind: k, name: kindInfo(k).name, count: store.all(k).length })),
  'tools.list': async (c, { q = '', limit = 400 } = {}) => { await moreReady(); const g = clientOf(c.id)?.grants || {}; return toolList().filter((t) => g[scopeOf(t.perm)] && g[scopeOf(t.perm)] !== 'off' && t.name !== 'install_extension' && (!q || has(`${t.name} ${t.title} ${t.desc || ''} ${t.keywords || ''}`, q))).slice(0, limit).map((t) => ({ name: t.name, title: t.title, description: t.desc || t.title, perm: t.perm, inputSchema: t.params || { type: 'object', properties: {} } })); },
  'tools.call': (c, { name, args }) => (name === 'install_extension' ? Promise.reject(new Error('安裝外掛要在芝芝裡面做')) : callTool(c, name, args)),
  'data.list': (c, { kind, ...q }) => apiFor(c)('data.list', [kind, q]), 'data.get': (c, { id }) => apiFor(c)('data.get', [id]), 'data.create': (c, { kind, data }) => apiFor(c)('data.create', [kind, data]), 'data.update': (c, { id, patch }) => apiFor(c)('data.update', [id, patch]), 'data.remove': (c, { id }) => apiFor(c)('data.remove', [id]),
  search: async (c, { q, limit = 20 }) => { const r = await callTool(c, 'search_all', { q, query: q, limit }); return r.data ?? r; }
};
const listeners = new Map();
/** 對象的一次呼叫。send 用來送之後的變動通知 */
export async function serve(c, method, params, send) {
  const now = clientOf(c.id); if (!now) throw Object.assign(new Error('還沒有配對，或使用者已經移除'), { code: 'unknown' }); if (Date.now() - new Date(now.last || 0) > 60000) setClient(c.id, { last: nowISO() });
  if (method === 'events.on') { if (now.grants.read === 'off') throw new Error('使用者沒有開放看內容'); listeners.set(c.id, send); return true; } if (!Object.prototype.hasOwnProperty.call(METHODS, method)) throw new Error(`沒有 ${String(method).slice(0, 40)} 這個功能`); try { return await METHODS[method](now, params && typeof params === 'object' ? params : {}); } catch (e) { const off = /^你把「(.+)」關掉了/.exec(e.message); throw off ? new Error(`使用者沒有開放「${off[1]}」`) : e; }
}
store.on((e) => { if (!listeners.size) return; const was = new Map((e.changes || []).map((c) => [c.id, c.after || c.before])), ids = (e.ids || [...was.keys()]).filter((id) => { const o = store.peek(id) || was.get(id), kind = o?.kind || id.split('_')[0]; return !NEVER.has(kind) && !kindInfo(kind).private && !o?.secret && !o?.private; }); if (!ids.length) return; const by = [...new Set(ids.map((id) => id.split('_')[0]))]; listeners.forEach((send, id) => { if (clientOf(id)) send({ type: e.type, ids: ids.slice(0, 200), kind: by.length === 1 ? by[0] : null, kinds: by }); else listeners.delete(id); }); });

// ---------- 配對 ----------
function PairBox({ name, from, code, want, close }) {
  const [g, set] = useState(() => Object.fromEntries(SCOPES.map((s) => [s.id, want.includes(s.id) ? s.start : 'off']))); return html`<div class="xv-pair"><p>${from}</p>${code && html`<div class="xv-pair-n"><span>對方畫面上的數字應該是</span><b class="num">${code}</b></div>`}<ul>${SCOPES.map((s) => html`<li key=${s.id}><${Icon} n=${s.icon} size=${18} /><span>${s.name}</span><${Select} size="s" label=${s.name} value=${g[s.id]} options=${s.choices.map((v) => ({ v, label: STATES[v] }))} onChange=${(v) => set((o) => ({ ...o, [s.id]: v }))} /></li>`)}</ul><p>健康、密碼、證件一律看不到。之後可以在開發者中心改或移除。</p><div class="cz-btns"><${Btn} onClick=${() => close(null)}>不要</${Btn}><${Btn} kind="primary" onClick=${() => close(g)}>${code ? '數字一樣，同意' : '同意'}</${Btn}></div></div>`;
}
export const askPair = ({ name, from, code, want }) => dialog(({ close }) => html`<${PairBox} name=${name} from=${from} code=${code} want=${want} close=${close} />`, { title: `「${name}」想使用芝芝` }).done;
let asking = false, no = []; const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u202a-\u202e]/g, '').trim().slice(0, n);
async function pair({ name, want, code }, { via, origin }) {
  const who = clean(name, 40); if (!who || !/^\d{6}$/.test(String(code))) throw new Error('配對要有名稱和六位數字'); no = no.filter((t) => Date.now() - t < 600000); if (no.length >= 3) throw new Error('剛才拒絕太多次了，十分鐘後再試'); if (asking) throw new Error('芝芝正在問另一個配對，等一下再試'); asking = true;
  try { const grants = await askPair({ name: who, from: via === 'tab' ? '來自同一個網站的另一個分頁' : `來自 ${origin}`, code, want: SCOPES.map((s) => s.id).filter((s) => [].concat(want || ['read']).includes(s)) }); if (!grants) { no.push(Date.now()); throw new Error('使用者沒有同意配對'); } const token = [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, '0')).join(''), c = addClient({ name: who, via, origin, hash: await hashOf(token), grants }); toast(`「${who}」配對好了`, { tone: 'ok' }); return { token, id: c.id, grants: c.grants }; } finally { asking = false; }
}

// ---------- 接其他頁面的訊息 ----------
export const leads = signal(false); let stop = null;
async function take(m, reply, where) {
  if (!m || m.chizuApi !== 1 || !m.from || !m.method) return; const back = (x) => reply({ chizuApi: 1, to: m.from, id: m.id, ...x });
  try { if (m.method === 'pair') { back({ hold: true }); return back({ value: await pair(m.params || {}, where) }); } const hash = m.token && (await hashOf(String(m.token))), c = hash && settings.peek(KEY, []).find((x) => x.hash === hash && x.via === where.via && x.origin === where.origin); if (!c) return back({ error: '還沒有配對，或使用者已經移除', code: 'unknown' }); back({ hold: true }); back({ value: await serve(c, m.method, m.params, (event) => reply({ chizuApi: 1, to: m.from, event })) }); } catch (e) { back({ error: String(e?.message || e), code: e?.code }); }
}
/** 開了好幾個芝芝分頁時只由一個回答，才不會問兩次 */
export function startBridge() {
  if (stop || !apiOn()) return; const ctl = new AbortController(), open = () => new Promise((end) => {
    leads.value = true; const ch = new BroadcastChannel('chizu.api'), here = (e) => { if (e.source === window || !e.source || e.origin === 'null' || e.data?.chizuApi !== 1) return; take(e.data, (x) => e.source.postMessage(x, e.origin), { via: 'window', origin: e.origin }); }; ch.onmessage = (e) => take(e.data, (x) => ch.postMessage(x), { via: 'tab', origin: location.origin }); addEventListener('message', here);
    ctl.signal.addEventListener('abort', () => { ch.close(); removeEventListener('message', here); leads.value = false; end(); });
  });
  stop = () => { ctl.abort(); stop = null; listeners.clear(); }; if (navigator.locks) navigator.locks.request('chizu.api', { signal: ctl.signal }, open).catch(() => {}); else open();
}
export function setApi(on) { settings.set('api.on', !!on); if (on) startBridge(); else stop?.(); }
