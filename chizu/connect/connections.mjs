// 使用者連好的服務。清單存在設定（只有名稱、服務、非機密設定、機密的名字）；金鑰、密碼、權杖一律在 Secret Manager，而且鎖定只能送到那個主機。
import { computed } from '../core/lib.mjs';
import { settings } from '../core/settings.mjs';
import { secrets } from '../core/secrets.mjs';
import { db } from '../core/db.mjs';
import { store } from '../core/store.mjs';
import { shortId } from '../core/id.mjs';
import { nowISO } from '../core/time.mjs';
import { ConnectError, fail } from './errors.mjs';
import { request, cleanPath } from './http.mjs';
import { relayHost } from './relay.mjs';
import { serviceOf, actionOf, setRunner, defaultAllow, fieldsOf, LEVEL_NAMES } from './registry.mjs';

const KEY = 'connect.list', FOLDER = 'connect.folder.';
export const connections = computed(() => settings.get(KEY, []));
export const connection = (id) => settings.get(KEY, []).find((c) => c.id === id) || null;
const peek = (id) => settings.peek(KEY, []).find((c) => c.id === id) || null;
// 某個服務、或「能做某件事」的連線（can：files 備份與同步、mail 寄信、calendar、message、feed）
// service 也可以寫能力的名稱（例如 'mail'、'feed'）：流程的欄位只在乎「能寄信的都可以」
export const connectionsFor = ({ service, can } = {}) => connections.value.filter((c) => { const does = serviceOf(c.service)?.can || []; return (!service || c.service === service || does.includes(service)) && (!can || does.includes(can)); });
const patch = (id, change) => settings.set(KEY, (l = []) => l.map((c) => (c.id === id ? { ...c, ...(typeof change === 'function' ? change(c) : change) } : c)));

// ── 給服務用的連線物件 ──
// 服務只從這裡拿設定與機密，不必知道它們放在哪；機密每次取用都要說要送去哪個網址
function handleOf(c, { secretOf, keep }) {
  const s = serviceOf(c.service);
  const conn = {
    id: c.id, name: c.name || s.name, service: s, config: c.config, allow: c.allow || [],
    has: (field) => !!secretOf.has(field),
    secret: (field, url) => secretOf.get(field, url),
    keep, // (field, value)：服務自己換到新的權杖時存回去
    set: (config) => { Object.assign(conn.config, config); if (c.saved) patch(c.id, (x) => ({ config: { ...x.config, ...config } })); },
    folder: () => (c.handle ? c.handle : db.kvGet(FOLDER + c.id)),
    fetch: (url, opts = {}) => request(url, { name: s.name, relay: !!c.config.relay, hints: s.errors, cors: s.corsHelp, ...opts })
  };
  return conn;
}
const hostOf = (url) => { try { return new URL(url).hostname; } catch { return ''; } };
// 沒有說要送去哪裡就不給：主機鎖定才有意義
const needHost = (url) => { const h = hostOf(url); if (!h) throw fail('setup', '網址不對，金鑰沒有送出去'); return h; };
// 主機鎖定擋下來的，說清楚是芝芝不肯送，不是對方拒絕
const useSecret = (name, host) => secrets.use(name, host).catch((e) => { throw /沒有允許/.test(e.message) ? fail('denied', `「${name}」不能送到 ${host}`, { steps: ['這組金鑰只給當初設定的那個主機用', '真的換了主機的話，到這個連線的設定重新貼一次金鑰'] }) : fail('setup', e.message, { steps: ['到這個連線的設定重新貼一次'] }); });
export function hostsFor(s, config) {
  const own = s.hostsOf ? s.hostsOf(config) : [...s.hosts, ...s.auth.fields.filter((f) => f.type === 'url').map((f) => hostOf(config[f.id]))];
  return [...new Set([...own, config.relay && relayHost()].filter(Boolean))];
}
export function handle(c) {
  if (!c) throw fail('missing', '這個連線已經不在了', { steps: ['到應用連接重新連一次，再回來選它'] });
  const s = serviceOf(c.service);
  return handleOf({ ...c, config: { ...c.config }, saved: true }, {
    secretOf: { has: (f) => c.secrets?.[f], get: async (f, url) => { const name = peek(c.id)?.secrets?.[f]; if (!name) throw fail('setup', `還沒填${s.auth.fields.find((x) => x.id === f)?.label || '金鑰'}`, { steps: ['到這個連線的設定補上'] }); return useSecret(name, needHost(url)); } },
    keep: async (field, value) => { const now = peek(c.id); if (now) await saveSecrets(now, s, { [field]: value }); }
  });
}
// 還沒存的（設定頁按「測試並連接」）：機密只在記憶體裡，一樣檢查主機
function draft(s, { name, config, secret, allow, folder }) {
  return handleOf({ id: 'draft', service: s.id, name, config: { ...config }, allow, handle: folder }, {
    secretOf: { has: (f) => secret[f], get: async (f, url) => { onlyTo(s, config, url); return secret[f] || ''; } },
    keep: async (field, value) => { secret[field] = value; }
  });
}
function onlyTo(s, config, url) { const hosts = hostsFor(s, config), h = needHost(url); if (hosts.length && !hosts.some((x) => h === x || h.endsWith('.' + x))) throw fail('denied', `這組金鑰只能送到 ${hosts[0]}，不能送到 ${h}`); }
// 改設定時先試新的：這次重填的用新的，沒重填的照舊從保險箱拿
function rehearsal(c, s, { config, secret = {}, allow, folder }) {
  const kept = handle(c);
  return handleOf({ ...c, config: { ...config }, allow, handle: folder }, {
    secretOf: { has: (f) => secret[f] || c.secrets?.[f], get: async (f, url) => { if (!secret[f]) return kept.secret(f, url); onlyTo(s, config, url); return secret[f]; } },
    keep: async (field, value) => { if (secret[field]) secret[field] = value; else await kept.keep(field, value); }
  });
}
// 名稱是給人看的：Secret Manager 頁面會列出來
async function saveSecrets(c, s, values) {
  const names = { ...c.secrets }, hosts = hostsFor(s, c.config);
  for (const [field, value] of Object.entries(values)) {
    if (!value) continue;
    const label = s.auth.fields.find((f) => f.id === field)?.label || { access: '短期權杖', refresh: '更新權杖' }[field] || field;
    names[field] ||= `${s.name} ${label} ${c.id.slice(-4)}`;
    await secrets.set(names[field], value, { hosts, note: `應用連接「${c.name}」在用，中斷連線時會一起刪掉` });
  }
  patch(c.id, { secrets: names });
  return names;
}

// ── 新增、修改、測試、刪除 ──
function checkFields(s, config, secret) {
  const miss = fieldsOf(s, config).filter((f) => f.required && !(f.secret ? secret[f.id] : String(config[f.id] ?? '').trim()));
  if (miss.length) throw fail('setup', `還沒填${miss.map((f) => `「${f.label}」`).join('')}`, { steps: [], detail: miss.map((f) => f.id).join(',') });
}
const tidy = (s, config) => (s.tidy ? s.tidy({ ...config }) : config);
/** 先測通才存。test:false 是「先存起來，之後再測」。folder 是資料夾代碼（FileSystemDirectoryHandle） */
export async function addConnection(serviceId, { name, config = {}, secrets: secret = {}, allow, folder, test = true } = {}) {
  const s = serviceOf(serviceId); if (!s) throw fail('missing', `沒有「${serviceId}」這個服務`);
  checkFields(s, config, secret);
  const box = { name: (name || '').trim() || s.name, config: tidy(s, config), secret: { ...secret }, allow: allow || defaultAllow(s), folder };
  const conn = draft(s, box), result = test ? await check(conn) : null;
  const c = { id: 'conn_' + shortId(8), service: s.id, name: nameFor((name || '').trim() || result?.name || s.name, result), config: conn.config, secrets: {}, allow: box.allow, createdAt: nowISO(), usedAt: null, status: statusOf(result) };
  if (folder) await db.kvSet(FOLDER + c.id, folder);
  settings.set(KEY, (l = []) => [...l, c]);
  try { await saveSecrets(c, s, box.secret); } catch (e) { await dropConnection(c.id); throw fail('quota', '金鑰沒有存成功，這次的連線沒有建立', { steps: ['瀏覽器的空間可能滿了，清出一些再試', '無痕視窗不能存金鑰，改用一般視窗'], detail: e.message }); }   // 不留下少了金鑰的半套連線
  return peek(c.id);
}
/** 還沒存的連線，給設定頁「自動找」這類按鈕用（例如列出聊天室、模型） */
export function draftConnection(serviceId, { name = '', config = {}, secrets: secret = {}, allow, folder } = {}) { const s = serviceOf(serviceId); return draft(s, { name, config: tidy(s, config), secret: { ...secret }, allow: allow || defaultAllow(s), folder }); }
// 同一個服務連第二個帳號時，用帳號名稱區分
function nameFor(name, result) { const used = settings.peek(KEY, []).map((c) => c.name); if (!used.includes(name)) return name; if (result?.who && !used.includes(`${name}（${result.who}）`)) return `${name}（${result.who}）`; let n = 2; while (used.includes(`${name} ${n}`)) n++; return `${name} ${n}`; }

/** 改設定。test:true 先用新的設定連連看，通了才存，打錯字不會弄壞原本能用的 */
export async function updateConnection(id, { name, allow, config, secrets: given, folder, test = false } = {}) {
  const c = peek(id); if (!c) throw fail('missing', '這個連線已經不在了');
  const s = serviceOf(c.service), secret = given && { ...given }; let next = config ? tidy(s, { ...c.config, ...config }) : c.config, result = null;
  if (config) {
    const before = hostsFor(s, c.config).join(), after = hostsFor(s, next).join(), kept = Object.keys(c.secrets || {}).filter((f) => !secret?.[f]);
    if (before !== after && kept.length) throw fail('setup', '換了主機，金鑰和密碼要重新貼一次', { steps: ['這樣原本的密碼才不會被送到別的地方'] });
  }
  if (test) { const conn = rehearsal(c, s, { config: next, secret, allow: allow || c.allow, folder }); result = await check(conn); next = conn.config; }
  patch(id, { ...(name !== undefined ? { name: name.trim() || s.name } : {}), ...(allow ? { allow } : {}), ...(config || result ? { config: next } : {}), ...(result ? { status: statusOf(result) } : {}) });
  if (folder) await db.kvSet(FOLDER + id, folder);
  if (secret && Object.keys(secret).length) await saveSecrets(peek(id), s, secret);
  return peek(id);
}

const statusOf = (r) => (r ? { ok: true, at: nowISO(), who: r.who || '', note: r.note || '', warn: r.warn || '', ask: r.ask || '' } : null);
const badStatus = (e) => ({ ok: false, at: nowISO(), code: e.code || 'server', message: e.message, steps: e.steps || [], ...(e.open ? { open: e.open } : {}) });
async function check(conn) {
  const s = conn.service, r = (await s.test(conn)) || {};
  if (s.files?.tryWrite && conn.allow.includes('update') && !r.warn) { try { await tryWrite(conn, s.files); r.note = [r.note, '可以讀寫'].filter(Boolean).join('・'); } catch (e) { r.warn = `可以讀，但不能寫：${e.message}`; } }
  return { ok: true, ...r };
}
// 備份要真的寫得進去才算通：寫一個小檔再刪掉
async function tryWrite(conn, files) { const f = '.chizu-check.txt'; await files.put(conn, f, '芝芝的連線測試，可以刪除', {}); await files.remove(conn, f, {}); }
/** 對方看不到回覆、要人自己去確認的（flomo）：確認過就不再問 */
export const confirmConnection = (id) => patch(id, (x) => ({ status: { ...x.status, ask: '' } }));
/** 不丟錯：{ ok, who, note, warn } 或 { ok:false, error } */
export async function testConnection(id) {
  const c = peek(id);
  try { const r = await check(handle(c)); patch(id, (x) => ({ status: { ...statusOf(r), who: r.who || x.status?.who || '' } })); return r; }
  catch (e) { const error = asConnectError(e); if (c) patch(id, (x) => ({ status: { ...badStatus(error), who: x.status?.who || '' } })); return { ok: false, error }; }
}
export const asConnectError = (e) => (e instanceof ConnectError ? e : fail('server', e?.message || '出了一點問題'));

/** 中斷連線：連同機密、資料夾授權一起刪；服務有提供撤銷介面的，也通知對方作廢。回 { flows, revoked } */
export async function dropConnection(id) {
  const c = peek(id); if (!c) return { flows: [], revoked: null };
  const s = serviceOf(c.service), flows = usesOf(id); let revoked = null;
  if (s?.revoke) revoked = await Promise.race([Promise.resolve(s.revoke(handle(c))).then((v) => v !== false, () => false), new Promise((r) => setTimeout(r, 4000, false))]);
  settings.set(KEY, (l = []) => l.filter((x) => x.id !== id));
  for (const n of Object.values(c.secrets || {})) await secrets.remove(n);
  await db.kvDel(FOLDER + id);
  return { flows, revoked };
}

// ── 誰在用 ──
const extra = new Set();
// 流程以外的地方（備份、同步）也會用到連線：登記 (connId) => [{ id, title, route }]
export const onUses = (fn) => { extra.add(fn); return () => extra.delete(fn); };
const mentions = (v, id) => (typeof v === 'string' ? v === id : Array.isArray(v) ? v.some((x) => mentions(x, id)) : v && typeof v === 'object' ? Object.values(v).some((x) => mentions(x, id)) : false);
/** 哪些流程、備份在用這個連線 → [{ id, title, enabled, steps:[步驟名稱], route }] */
export function usesOf(id) {
  const c = connection(id), only = c && connectionsFor({ service: c.service }).length === 1;
  const hit = (n) => mentions(n.params, id) || (only && !n.params?.connection && String(n.type).startsWith(`service.${c.service}.`));
  const flows = store.all('flow').map((f) => ({ id: f.id, title: f.title, enabled: !!f.enabled, route: '#/flow/edit/' + f.id, steps: [...(mentions(f.trigger, id) ? ['觸發器'] : []), ...(f.nodes || []).filter(hit).map((n) => n.name || n.id)] })).filter((f) => f.steps.length);
  return [...flows, ...[...extra].flatMap((fn) => fn(id) || [])];
}

// ── 執行 ──
function allowed(c, s, level) {
  if (c.allow?.includes(level)) return;
  throw fail('denied', `你沒有允許「${c.name}」${LEVEL_NAMES[level]}`, { steps: [`到應用連接的「${c.name}」打開「${LEVEL_NAMES[level]}」`] });
}
// 每分鐘最多記一次，避免迴圈裡一直寫設定
const used = (id) => { const c = peek(id); if (!c.usedAt || Date.now() - Date.parse(c.usedAt) > 60000 || c.status?.ok === false) patch(id, (x) => ({ usedAt: nowISO(), status: x.status?.ok === false ? { ok: true, who: x.status.who || '', at: nowISO() } : x.status })); };
const broken = (id, e) => { if (['auth', 'expired', 'cors', 'missing'].includes(e.code)) patch(id, (x) => ({ status: { ...badStatus(e), who: x.status?.who || '' } })); };
async function guarded(id, level, fn) {
  const c = peek(id); const conn = handle(c); allowed(c, conn.service, level);
  try { const out = await fn(conn); used(id); return out; } catch (e) { const err = asConnectError(e); broken(id, err); throw err; }
}
const fill = (a, params = {}) => Object.fromEntries([...a.fields.map((f) => [f.id, params[f.id] ?? f.default]), ...Object.entries(params).filter(([, v]) => v !== undefined)]);
export async function runAction(connId, actionId, params = {}, { signal, log = () => {}, progress = () => {} } = {}) {
  const c = peek(connId); if (!c) handle(null);
  const a = actionOf(c.service, actionId); if (!a) throw fail('missing', `${serviceOf(c.service)?.name || c.service} 沒有「${actionId}」這個動作`);
  const p = fill(a, params), miss = a.fields.filter((f) => f.required && (!f.when || f.when(p)) && (p[f.id] == null || String(p[f.id]).trim() === ''));
  if (miss.length) throw fail('bad', `還沒填${miss.map((f) => `「${f.label}」`).join('')}`, { steps: ['補上再執行一次'] });
  return guarded(connId, a.level, (conn) => a.run(conn, p, { signal, log, progress }));
}
// 流程的步驟：沒有指定連線、而這個服務只連了一個時，就用那一個
setRunner(async (s, a, ctx) => {
  const { connection: id, ...params } = ctx.params, all = settings.peek(KEY, []).filter((c) => c.service === s.id);
  const c = id ? peek(id) : all.length === 1 ? all[0] : null;
  if (!c) throw id ? fail('missing', `這一步用的 ${s.name} 連線已經中斷`, { steps: ['重新連接，再到這一步選新的連線'] }) : fail('setup', all.length ? `有 ${all.length} 個 ${s.name}，這一步還沒選要用哪一個` : `還沒連接 ${s.name}`, { steps: all.length ? ['點這一步，選一個連線'] : [`到應用連接連好 ${s.name}`] });
  return runAction(c.id, a.id, params, { signal: ctx.signal, log: ctx.log, progress: ctx.progress });
});

/** 檔案存取（備份、同步、匯入共用）。路徑都相對於連線設定的資料夾。
 *  list(path)→[{ name, path, dir, size, at, etag }]　get(path, { as:'blob'|'text'|'bytes' })→內容　put(path, data, { type, ifMatch, overwrite })→{ path, etag, size }
 *  putMany([{ path, data }], { message, remove, onProgress })→{ count, bytes }　remove(path)　mkdir(path) */
export function filesOf(connId) {
  const c = peek(connId), f = serviceOf(c?.service)?.files;
  if (!c) handle(null);
  if (!f) throw fail('unsupported', `${serviceOf(c.service)?.name || c.service} 不能用來存檔案`);
  const go = (level, fn) => guarded(connId, level, fn);
  return {
    list: (path = '', o = {}) => go('read', (x) => f.list(x, cleanPath(path), o)),
    get: (path, o = {}) => go('read', (x) => f.get(x, cleanPath(path), { as: 'blob', ...o })),
    put: (path, data, o = {}) => go('update', (x) => f.put(x, cleanPath(path), data, o)),
    putMany: (list, o = {}) => go('update', (x) => (f.putMany || eachPut(f))(x, list.map((i) => ({ ...i, path: cleanPath(i.path) })), o)),
    remove: (path, o = {}) => go('delete', (x) => f.remove(x, cleanPath(path), o)),
    mkdir: (path, o = {}) => go('update', (x) => f.mkdir(x, cleanPath(path), o))
  };
}
const eachPut = (f) => async (conn, list, o) => {
  let bytes = 0;
  for (const [i, x] of list.entries()) { if (o.signal?.aborted) throw fail('stopped', '已經停止'); const r = await f.put(conn, x.path, x.data, { signal: o.signal, type: x.type }); bytes += r?.size || 0; o.onProgress?.((i + 1) / list.length, x.path); }
  for (const p of o.remove || []) await f.remove(conn, cleanPath(p), { signal: o.signal });
  return { count: list.length, bytes };
};
/** 用某個連線的身分送一個自訂請求（Flow 的 http.request 節點） */
export function requestWith(connId, { url = '', method = 'GET', headers = {}, ...o } = {}) {
  const level = ['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase()) ? 'read' : { DELETE: 'delete', PUT: 'update', PATCH: 'update' }[method.toUpperCase()] || 'create';
  const c = peek(connId), s = serviceOf(c?.service);
  if (!c) handle(null);
  if (!s.sign) throw fail('unsupported', `「${c.name}」不能用在自訂請求`, { steps: ['改用「HTTP API」這種連線'] });
  const lv = c.allow.includes(level) ? level : level !== 'read' && c.allow.includes('external') ? 'external' : level;
  return guarded(connId, lv, async (conn) => { const t = await s.sign(conn, { url, headers }); return conn.fetch(t.url, { method, ...o, query: { ...t.query, ...o.query }, headers: t.headers }); });
}
