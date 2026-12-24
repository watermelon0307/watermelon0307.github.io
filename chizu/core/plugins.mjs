// 外掛：一份說明檔＋幾段程式。程式一律在隔離環境（core/sandbox.mjs）裡跑，碰不到網頁、金鑰和其他資料；
// 它只看得到 api 給的功能，而 api 給什麼由使用者答應的權限決定。答應是記在「這份內容」上的：內容一變（更新、別人換過檔案）就要重新答應。
//
//   { id, name, desc, icon, tint, version, author, perms:['read','write','net'], hosts:['api.example.com'], opts:{JSON Schema}, lib:'共用程式',
//     actions:[{ id, title, desc, icon, say:['擲{n}顆骰子'], params:{JSON Schema}, code }],
//     widgets:[{ id, title, desc, icon, sizes:['s','m'], every:分鐘, code }] }
// 動作同時是指令、是芝芝叫得到的工具；小工具放在首頁。回傳：文字，或 { title, big, unit, text, list:[{title,sub,open}], bar:0–1, open, copy }
import { signal, batch, html, useState, useEffect } from './lib.mjs';
import { store } from './store.mjs';
import { settings } from './settings.mjs';
import { tools, commands, widgets, defineTool, defineCommand, defineWidget, regSig, canShareWithAI, kindInfo, kinds } from './registry.mjs';
import { runSandboxed } from './sandbox.mjs';
import { today } from './time.mjs';

export const PERM = { read: ['看你的內容', '待辦、日程、筆記這些。設了密碼和私密的種類看不到'], write: ['新增和修改內容', '不能刪除；每一次都可以復原'], net: ['連到外面', '只能連到列出來的網站'] };
export const built = signal([]);                                                        // 商店裡附的（由 modules/store 登記）
export const pluginSig = signal(0);
let loadBuilt = null; export const useCatalog = (fn) => { loadBuilt = fn; }; export const needBuilt = async () => { if (loadBuilt && !built.peek().length) built.value = await loadBuilt(); return built.peek(); };
const grants = () => settings.peek('plugin.ok', {}), key = (o) => 'x_' + (o.ref || o.id).replace(/[^\w]/g, '_');
export const specOf = (o) => (o?.ref ? built.peek().find((p) => p.id === o.ref) : o?.spec) || null;
const stable = (v) => (Array.isArray(v) ? v.map(stable) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, stable(v[k])])) : v);
/** 內容的指紋：權限、網站、程式都算進去 */
export async function signOf(p) { const s = JSON.stringify(stable({ perms: p.perms || [], hosts: p.hosts || [], lib: p.lib || '', actions: p.actions || [], widgets: p.widgets || [] })), h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join(''); }
export const installed = () => { pluginSig.value; return store.all('plugin'); };
export const live = signal(new Map());                                                  // 物件 id → 'on' | 'off' | 'ask'（要重新答應） | 'gone'（商店裡沒有了）

// ---------- 說明檔 ----------
const text = (v, n) => String(v ?? '').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').slice(0, n), HOST = /^(?=.{3,253}$)([a-z0-9](-?[a-z0-9])*\.)+[a-z]{2,}$/i, slug = (v, i) => text(v, 40).replace(/[^\w-]/g, '') || 'a' + (i + 1);
const schema = (s) => (s && typeof s === 'object' && s.properties && typeof s.properties === 'object' ? { type: 'object', properties: s.properties, ...(Array.isArray(s.required) && { required: s.required.filter((k) => k in s.properties) }) } : undefined);
const part = (x, i) => ({ id: slug(x.id, i), title: text(x.title, 30) || '未命名', desc: text(x.desc, 120), icon: text(x.icon, 40) || undefined, code: text(x.code, 60000) });
/** 檢查並整理別人給的說明檔；不合格式就丟出看得懂的錯誤 */
export function readSpec(src) {
  let j; try { j = typeof src === 'string' ? JSON.parse(src) : src; } catch { throw new Error('讀不懂這個檔案，內容不是 JSON。'); }
  if (j?.app !== 'chizu' || j.type !== 'plugin' || !j.plugin) throw new Error('這不是芝芝的外掛檔。'); const p = j.plugin, perms = Object.keys(PERM).filter((k) => (p.perms || []).includes(k)), hosts = perms.includes('net') ? [...new Set((p.hosts || []).map((h) => String(h).toLowerCase().trim()))] : [], bad = hosts.find((h) => !HOST.test(h));
  if (bad) throw new Error(`網站「${text(bad, 40)}」的寫法不對，要像 api.example.com`); if (perms.includes('net') && !hosts.length) throw new Error('這個外掛要連外，但沒有寫要連到哪裡。');
  const uniq = (l) => { const seen = new Set(); return l.map((x) => { let id = x.id, n = 2; while (seen.has(id)) id = x.id + n++; seen.add(id); return { ...x, id }; }); };
  const actions = uniq((p.actions || []).slice(0, 20).map((x, i) => ({ ...part(x, i), params: schema(x.params), say: (x.say || []).slice(0, 12).map((s) => text(s, 60)).filter(Boolean) }))), list = uniq((p.widgets || []).slice(0, 10).map((x, i) => ({ ...part(x, i), sizes: ['s', 'm', 'l'].filter((s) => (x.sizes || ['s', 'm']).includes(s)), every: +x.every ? Math.max(5, Math.min(1440, +x.every)) : undefined }))); for (const w of list) if (!w.sizes.length) w.sizes = ['m'];
  if (!actions.length && !list.length) throw new Error('這個外掛裡面沒有動作，也沒有小工具。');
  return { name: text(p.name, 24) || '未命名外掛', desc: text(p.desc, 160), icon: text(p.icon, 40) || 'puzzle-piece', tint: text(p.tint, 20) || 'sea', version: text(p.version, 16) || '1.0', author: text(p.author, 40), perms, hosts, opts: schema(p.opts), lib: text(p.lib, 60000), actions, widgets: list };
}
export const packSpec = (p) => JSON.stringify({ app: 'chizu', type: 'plugin', format: 1, plugin: p }, null, 2);

// ---------- 加入、開關、拿掉 ----------
const allow = async (id, p) => { const s = await signOf(p); settings.set('plugin.ok', { ...grants(), [id]: s }); };
/** 使用者在畫面上看過權限、按了加入才呼叫 */
export async function install({ ref, spec }) {
  await needBuilt(); const p = ref ? built.peek().find((x) => x.id === ref) : spec; if (!p) throw new Error('找不到這個外掛'); const old = ref && store.all('plugin').find((o) => o.ref === ref);
  const o = old || store.create('plugin', { title: p.name, icon: p.icon, ...(ref ? { ref } : { spec }), on: true, opts: {} }, { label: `加入外掛「${p.name}」` }); await allow(o.id, p); if (old && !old.on) store.update(o.id, { on: true }); await refresh(); return o.id;
}
export async function approve(o) { await allow(o.id, specOf(o)); if (!o.on) store.update(o.id, { on: true }); await refresh(); }
/** 自己在開發者中心寫的：存檔就是答應 */
export async function saveSpec(id, spec, { undo = true } = {}) { const p = readSpec({ app: 'chizu', type: 'plugin', plugin: spec }); store.update(id, { title: p.name, icon: p.icon, spec: p }, { label: `改外掛「${p.name}」`, undo }); await allow(id, p); await refresh(); return p; }
export const setPluginOn = (o, on) => { store.update(o.id, { on }, { label: `${on ? '打開' : '關掉'}外掛「${o.title}」` }); return refresh(); };
export const uninstall = (o) => { store.remove([o.id], { label: `拿掉外掛「${o.title}」` }); return refresh(); };

// ---------- 執行 ----------
const bare = (o) => { const { secret: _s, blocks, ...x } = o; return { ...x, kindName: kindInfo(o.kind).name, text: kindInfo(o.kind).text(o) || '', ...(blocks && { blocks }) }; };
const CAN_WRITE = (k) => kinds.has(k) && !kindInfo(k).private && !['plugin', 'template', 'space'].includes(k);
function apiFor(o, p, { ui, signal: stop } = {}) {
  const has = (k) => p.perms.includes(k), live = () => { if (stop?.aborted) throw new Error('已停止'); }, a = {
    toast: async (t) => (await import('./ui/overlay.mjs')).toast(text(t, 200)), load: async () => settings.peek('plugin.data', {})[o.id] ?? null,
    save: async (v) => { const s = JSON.stringify(v ?? null); if (s.length > 64000) throw new Error('外掛最多存 64 KB'); settings.set('plugin.data', { ...settings.peek('plugin.data', {}), [o.id]: JSON.parse(s) }); }
  };
  if (ui) a.ask = async (q, x = {}) => (await import('./ui/overlay.mjs')).prompt({ title: text(q, 80), value: text(x.value, 2000), placeholder: text(x.placeholder, 80) });
  if (has('read')) { a.list = async (kind, { limit = 200 } = {}) => store.everything().filter((x) => (!kind || x.kind === kind) && x.kind !== 'plugin' && canShareWithAI(x)).slice(0, Math.min(2000, limit)).map(bare); a.get = async (id) => { const x = store.peek(id); return x && !x.deletedAt && x.kind !== 'plugin' && canShareWithAI(x) ? bare(x) : null; }; }
  if (has('write')) {
    const clean = (d) => { const { id: _i, kind: _k, createdAt: _c, updatedAt: _u, deletedAt: _d, version: _v, secret: _s, kindName: _n, text: _t, ...x } = JSON.parse(JSON.stringify(d || {})); return x; };
    a.create = async (kind, d) => { live(); if (!CAN_WRITE(kind)) throw new Error(`外掛不能建立「${text(kind, 20)}」`); const x = clean(d); if (kind === 'note' && x.markdown != null) { const { mdToBlocks } = await import('../fmt/md.mjs'); x.blocks = mdToBlocks(String(x.markdown), { tex: true }).blocks; delete x.markdown; } return store.create(kind, x).id; };
    a.update = async (id, d) => { live(); const x = store.peek(id); if (!x || x.deletedAt || !CAN_WRITE(x.kind) || !canShareWithAI(x)) throw new Error('找不到這一筆，或它不能改'); store.update(id, clean(d)); return true; };
  }
  if (has('net')) a.fetch = async (url, { method = 'GET', headers = {}, body, as } = {}) => {
    live(); const u = new URL(url); if (u.protocol !== 'https:' || !p.hosts.includes(u.hostname)) throw new Error(`沒有答應連到 ${u.hostname}`); if (settings.peek('ai.localOnly', false)) throw new Error('純本機模式開著，不會連到外面。');
    let r; try { r = await fetch(u, { method, headers, body: body == null ? undefined : typeof body === 'string' ? body : JSON.stringify(body), credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error', signal: stop }); } catch (e) { throw new Error(navigator.onLine === false ? '現在沒有網路。' : `連不到 ${u.hostname}。${e.name === 'AbortError' ? '' : '可能是對方不讓網頁直接連。'}`); }
    const s = (await r.text()).slice(0, 2e6); if (!r.ok) throw new Error(`${u.hostname} 回應 ${r.status}`); return as === 'text' ? s : (() => { try { return JSON.parse(s); } catch { return s; } })();
  };
  return a;
}
const run1 = (p, x, input, api, timeout) => runSandboxed((p.lib ? p.lib + '\n' : '') + x.code, { input, api, timeout });
/** 跑一段。ui：有人在看，可以問問題。回傳 { ok, value, error, logs, ms, undoId } */
export async function runPart(o, x, args = {}, { ui = false, signal: stop, timeout = 20000 } = {}) {
  const p = specOf(o), input = { args, opts: { ...Object.fromEntries(Object.entries(p.opts?.properties || {}).filter(([, s]) => s.default !== undefined).map(([k, s]) => [k, s.default])), ...o.opts }, today: today(), now: new Date().toISOString() };
  const go = () => run1(p, x, input, apiFor(o, p, { ui, signal: stop }), ui ? 120000 : timeout); if (!p.perms.includes('write')) return go(); const { out, undoId } = await store.gather(`${p.name}：${x.title}`, go); return { ...out, undoId };
}
/** 把回傳的東西整理成畫得出來的樣子。沒有答應連外的外掛，連結也只能開自己的頁面：不然看過內容再放一條連結，按下去就送出去了 */
export function shape(v, p) {
  const LINK = p?.perms?.includes('net') ? /^(#\/|https:\/\/)/ : /^#\//, shapeRow = (x) => (x && typeof x === 'object' ? { title: text(x.title, 120), sub: x.sub != null ? text(x.sub, 160) : undefined, open: LINK.test(x.open || '') ? x.open : undefined } : { title: text(x, 120) });
  if (v == null || typeof v !== 'object') return { text: v == null ? '' : text(v, 20000) }; if (Array.isArray(v)) return { list: v.slice(0, 100).map(shapeRow) }; const open = LINK.test(v.open || '') ? v.open : undefined;
  return { title: v.title != null ? text(v.title, 80) : undefined, big: v.big != null ? text(v.big, 16) : undefined, unit: v.unit != null ? text(v.unit, 12) : undefined, text: v.text != null ? text(v.text, 20000) : undefined, list: Array.isArray(v.list) ? v.list.slice(0, 100).map(shapeRow) : undefined, bar: Number.isFinite(v.bar) ? Math.max(0, Math.min(1, v.bar)) : undefined, copy: v.copy != null ? text(v.copy === true ? v.text : v.copy, 20000) : undefined, open };
}
export const plain = (s) => [s.title, s.big && s.big + (s.unit || ''), s.text, ...(s.list || []).map((x) => `- ${x.title}${x.sub ? `（${x.sub}）` : ''}`)].filter(Boolean).join('\n');

// 「擲{n}顆骰子」→ 對得上就把 {n} 抓出來
export function matcher(say, params) {
  const l = say.map((s) => { const names = [], re = s.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{(\w+)\}/g, (_, n) => { names.push(n); return params?.properties?.[n] && /number|integer/.test(params.properties[n].type) ? '(\\d+(?:\\.\\d+)?)' : '(.+?)'; }); return { names, re: new RegExp('^(?:幫我|請|芝芝[，,]?)?\\s*' + re + '[。.！!？?]?$', 'i') }; });
  return (t) => { for (const { names, re } of l) { const m = re.exec(t.trim()); if (m && names.every((n, i) => { const e = params?.properties?.[n]?.enum; return !e || e.includes(m[i + 1].trim()); })) return { args: Object.fromEntries(names.map((n, i) => [n, m[i + 1].trim()])), score: 0.95 }; } return null; };
}
/** 從畫面按下動作：有參數先問，跑完把結果給人看 */
export async function perform(o, x) { const m = await import('./ui/plugin.mjs'); return m.performPart(o, x); }

// ---------- 登記到工具、指令、小工具 ----------
const mine = new Set(); let turn = 0;
export async function refresh() {
  const at = ++turn; if (store.all('plugin').some((o) => o.ref)) await needBuilt(); const ok = grants(), out = new Map(), on = [];
  for (const o of store.all('plugin')) { const p = specOf(o); if (!p) { out.set(o.id, o.draft ? 'draft' : 'gone'); continue; } if (!o.on) { out.set(o.id, 'off'); continue; } const good = ok[o.id] === await signOf(p); out.set(o.id, good ? 'on' : 'ask'); if (good) on.push([o, p]); }
  if (at !== turn) return;                                                              // 有更新的一輪在跑，這輪不算
  batch(() => {
    for (const n of mine) { tools.delete(n); commands.delete(n); widgets.delete(n); } mine.clear();
    for (const [o, p] of on) {
      const k = key(o), perm = p.perms.includes('net') && p.perms.includes('read') ? 'external' : p.perms.includes('write') ? 'update' : p.perms.includes('net') ? 'external' : 'read', now = () => store.peek(o.id) || o;
      for (const x of p.actions || []) {
        const n = `${k}_${x.id}`.slice(0, 60); mine.add(n);
        defineTool({ name: n, title: x.title, icon: x.icon || p.icon, perm, desc: `${x.desc || x.title}（外掛「${p.name}」）`, keywords: p.name, params: x.params || { type: 'object', properties: {} }, brief: (a) => Object.values(a).filter((v) => typeof v !== 'object').join('、'), match: x.say?.length ? matcher(x.say, x.params) : undefined,
          async run(args, ctx = {}) { const r = await runPart(now(), x, args, { signal: ctx.signal, ui: ctx.source === 'user' && !!ctx.ui }); if (!r.ok) throw new Error(r.error.message); const s = shape(r.value, p); return { message: plain(s) || `「${x.title}」做好了`, data: r.value, open: s.open?.startsWith('#') ? s.open : undefined }; } });
        defineCommand({ id: n, title: x.title, icon: x.icon || p.icon, keywords: `${p.name} ${(x.say || []).join(' ')} 外掛`, run: () => perform(now(), x) });
      }
      for (const x of p.widgets || []) { const n = `${k}.${x.id}`; mine.add(n); defineWidget({ id: n, plugin: o.id, title: x.title, desc: x.desc || p.desc, icon: x.icon || p.icon, sizes: x.sizes || ['s', 'm'], load: async () => { const { PluginWidget } = await import('./ui/plugin.mjs'); return (q) => html`<${PluginWidget} id=${o.id} x=${x} ...${q} />`; } }); }
    }
    live.value = out; regSig.value++; pluginSig.value++;
  });
}
export function bootPlugins() {
  refresh(); let t = 0; store.on((e) => { const l = e.changes ? e.changes.some((c) => (c.after || c.before)?.kind === 'plugin') : true; if (l) { clearTimeout(t); t = setTimeout(refresh, 150); } });
}
/** 小工具的內容：裝好、資料有變、到時間才重跑；上次的結果留著，打開首頁先看得到東西 */
const last = new Map();
export function useWidget(id, x) {
  const o = store.get(id), k = id + '.' + x.id, [r, set] = useState(last.get(k) || null), [n, again] = useState(0);
  useEffect(() => {
    if (!o) return; let on = true, t = 0, busy = false, dirty = false; const c = new AbortController(), p = specOf(o), sleep = () => document.hidden;
    const go = async () => { if (busy) { dirty = true; return; } busy = true; const v = await runPart(store.peek(id), x, {}, { signal: c.signal, timeout: 15000 }); busy = false; if (!on) return; const s = v.ok ? { ok: true, s: shape(v.value, p) } : { ok: false, message: v.error.message, s: last.get(k)?.s }; last.set(k, s); set(s); if (dirty) { dirty = false; later(1500); } }, later = (ms) => { clearTimeout(t); t = setTimeout(go, ms); };
    if (!last.has(k) || n || x.every) go(); const off = p?.perms.includes('read') && !p.perms.includes('write') ? store.on((e) => { if (e.type === 'change' && !sleep()) later(1200); }) : () => {}, tick = x.every ? setInterval(() => { if (!sleep()) go(); }, x.every * 60000) : 0; if (last.has(k) && !x.every && !n) later(400);
    return () => { on = false; c.abort(); clearTimeout(t); clearInterval(tick); off(); };
  }, [id, n, x.code, JSON.stringify(o?.opts || {})]);
  return [r, () => again((v) => v + 1)];
}
