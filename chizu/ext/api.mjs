// 外掛能請芝芝做的事。每一次呼叫都在這裡看權限：說明書有沒有寫、使用者有沒有關掉、要不要先問；做了什麼都記進 log.mjs。
// 傳進來的東西都是外來的，一律當資料檢查過才用。
//
//   const api = makeApi({ id, name, manifest, grants:()=>({}), config:()=>({}), allowAlways(permId), own:{ read, write }, preview });
//   await api('data.list', ['task', { where:{ status:'todo' } }])
//   preview（還沒安裝時的預覽）：{ data:{ task:[…] }, say(文字), net:true|false }，讀的是範例資料，寫入只會說「會做什麼」
import { store } from '../core/store.mjs';
import { settings } from '../core/settings.mjs';
import { secrets } from '../core/secrets.mjs';
import { kindInfo, kinds, titleOf, tools, runTool, permFor } from '../core/registry.mjs';
import { snapshot } from '../core/versions.mjs';
import { isDate, dateOf } from '../core/time.mjs';
import { go } from '../core/router.mjs';
import { toast, copyText, download, confirm } from '../core/ui.mjs';
import { parsePerm, stateOf, sayPerm, NEVER } from './perms.mjs';
import { safeLink } from './ui-check.mjs';
import { note } from './log.mjs';
import { askUse } from './ask.mjs';

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v), short = (v, n = 40) => { const s = String(v ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n) + '…' : s; };
const PER_MINUTE = { write: 300, net: 120, ai: 20, file: 10, notify: 12, tool: 60 }, SPEED = { write: '改資料', net: '連網路', ai: '問 AI', file: '存檔', notify: '傳通知', tool: '用工具' };
const NO_TOOLS = new Set(['install_extension']), NET_MAX = 8 << 20, OWN_MAX = 256 << 10;

// ---------- 權限 ----------
export const siteOf = (ext, host) => { const v = ext.config()?.[host.slice(1)]; try { return new URL(v).hostname; } catch { return ''; } };
const names = (ext) => ({ kind: (k) => kindInfo(k).name, tool: (t) => tools.get(t)?.title, host: (h) => siteOf(ext, h) });
async function allow(ext, id, detail = {}) {
  const p = parsePerm(id), state = p ? stateOf(ext.manifest, ext.grants(), p.id) : 'none', what = p ? sayPerm(p, names(ext)).title : id;
  if (state === 'none') throw new Error(`說明書沒有寫 ${id} 這個權限，所以不能${p ? what : '做這件事'}`); if (state === 'off') throw new Error(`你把「${what}」關掉了`);
  if (state === 'on' || ext.preview) return; const r = await askUse(ext, p, { title: what, ...detail }); if (!r) throw new Error(`你沒有同意${what}`); if (r === 'always') ext.allowAlways?.(p.id);
}

// ---------- 資料 ----------
const HIDE = new Set(['syncStatus', 'rev', 'visibility', 'locked', 'secret', 'source', 'deletedAt', 'lock']), FIXED = new Set([...HIDE, 'id', 'kind', 'version', 'createdAt', 'updatedAt', 'private', 'links', 'spaceId']);
const DAYS = ['due', 'start', 'date', 'birthday'], TIMES = ['startAt', 'endAt', 'doneAt', 'remindAt', 'plannedAt'];
function checkKind(kind) { if (typeof kind !== 'string' || !kinds.has(kind)) throw new Error(`沒有「${short(kind)}」這種內容`); if (NEVER.has(kind) || kindInfo(kind).private) throw new Error(`${kindInfo(kind).name}不給外掛用`); return kind; }
const visible = (o) => o && !o.deletedAt && !o.secret && !o.private && !store.veiled(o) && !NEVER.has(o.kind) && !kindInfo(o.kind).private;
function viewOf(o) { const out = {}; for (const k in o) if (!HIDE.has(k)) out[k] = o[k]; if (o.kind === 'note' && out.text === undefined) out.text = kindInfo('note').text?.(o) || ''; return out; }
function cleanData(kind, data, isNew) {
  if (!isObj(data)) throw new Error('要給一組資料'); const s = JSON.stringify(data); if (s.length > 500000) throw new Error('一次寫太多內容了，最多 500 KB'); const out = JSON.parse(s); for (const k of FIXED) delete out[k];
  for (const k of DAYS) if (out[k] && !isDate(String(out[k]))) throw new Error(`${k} 要像 2026-12-24 這樣（現在是「${short(out[k])}」）`); for (const k of TIMES) if (out[k] && Number.isNaN(Date.parse(out[k]))) throw new Error(`${k} 要是時間，例如 2026-12-24T09:30:00（現在是「${short(out[k])}」）`);
  if (out.title !== undefined) out.title = String(out.title).slice(0, 500); if (out.tags && !Array.isArray(out.tags)) delete out.tags; if (isNew && kind === 'event' && (!out.startAt || !out.endAt)) throw new Error('日程要有 startAt 和 endAt'); return out;
}
async function noteFields(d) { if (typeof d.markdown !== 'string' || d.blocks) { if (d.blocks) d.blocks = (await import('../fmt/blocks.mjs')).toBlocks(d.blocks); return d; } const { mdToBlocks } = await import('../fmt/md.mjs'), r = mdToBlocks(d.markdown, { title: d.title }), { markdown, ...rest } = d; return { ...rest, ...(!d.title && r.title && { title: r.title }), blocks: r.blocks, excerpt: short(markdown.replace(/[#>*`\-[\]]/g, ''), 80) }; }
const dayOf = (v) => (typeof v !== 'string' ? '' : v.length > 10 ? dateOf(v) : v), whenOf = (o, by) => dayOf(by ? o[by] : o.startAt || o.date || o.doneAt || o.due || o.createdAt);
function pick(list, q) {
  let l = list; if (isObj(q.where)) l = l.filter((o) => Object.entries(q.where).every(([k, v]) => (Array.isArray(v) ? v.includes(o[k]) : (o[k] ?? null) === v)));
  if (q.since) l = l.filter((o) => { const d = whenOf(o, q.by); return d && d >= q.since; }); if (q.until) l = l.filter((o) => { const d = whenOf(o, q.by); return d && d <= q.until; });
  const [, desc, key] = /^(-?)([\w]+)$/.exec(q.sort || '-updatedAt') || [0, '-', 'updatedAt']; l = [...l].sort((a, b) => { const x = a[key] ?? '', y = b[key] ?? ''; return (x < y ? -1 : x > y ? 1 : 0) * (desc ? -1 : 1); });
  return l.slice(0, Math.min(5000, Math.max(1, +q.limit || 200)));
}
const changesOf = (o, patch) => ({ changes: Object.entries(patch).slice(0, 12).map(([k, v]) => ({ title: titleOf(o), field: k, from: short(isObj(o[k]) || Array.isArray(o[k]) ? JSON.stringify(o[k]) : o[k], 80), to: short(isObj(v) || Array.isArray(v) ? JSON.stringify(v) : v, 80) })) });
const target = (ext, id) => { const o = ext.preview ? Object.values(ext.preview.data).flat().find((x) => x.id === id) : store.peek(String(id)); if (!(ext.preview ? o : visible(o))) throw new Error('找不到這一筆，可能已經刪掉了'); return o; };
const say = (ext, text) => { ext.preview.say?.(`預覽：${text}`); return null; };

// ---------- 連網 ----------
function hostAllowed(ext, u) { return ext.manifest.permissions.find((p) => p.type === 'net' && (p.host === u.hostname || (p.host[0] === '@' && siteOf(ext, p.host) === u.hostname))); }
async function fillSecrets(ext, o, host) {
  const fields = new Set(ext.manifest.config.filter((c) => c.type === 'secret').map((c) => c.id)), swap = async (v) => { if (typeof v !== 'string' || !v.includes('{{secret:')) return v; let out = v; for (const m of v.matchAll(/\{\{secret:(\w+)\}\}/g)) { if (!fields.has(m[1])) throw new Error(`設定裡沒有「${m[1]}」這把金鑰`); if (!secrets.has(secretName(ext.id, m[1]))) throw new Error(`還沒有填「${ext.manifest.config.find((c) => c.id === m[1]).label}」`); out = out.replace(m[0], await secrets.use(secretName(ext.id, m[1]), host)); } return out; };
  const each = async (x) => (isObj(x) ? Object.fromEntries(await Promise.all(Object.entries(x).slice(0, 40).map(async ([k, v]) => [k, await swap(typeof v === 'number' ? String(v) : v)]))) : undefined); return { headers: await each(o.headers), query: await each(o.query) };
}
export const secretName = (extId, field) => `ext.${extId}.${field}`;
const BAD_HEADERS = /^(cookie|host|origin|referer|proxy-|sec-)/i;

const OPS = {
  'data.list': async (ext, [kind, q]) => { checkKind(kind); await allow(ext, 'read:' + kind); const l = pick(ext.preview ? ext.preview.data[kind] || [] : store.all(kind, { archived: !!q?.archived }).filter(visible), isObj(q) ? q : {}); return [l.map(viewOf), `讀了${kindInfo(kind).name}`]; },
  'data.get': async (ext, [id]) => { const o = target(ext, id); await allow(ext, 'read:' + checkKind(o.kind)); return [viewOf(o), `讀了${kindInfo(o.kind).name}`]; },
  'data.create': async (ext, [kind, data], meter) => {
    checkKind(kind); const d = cleanData(kind, data, true), what = `新增${kindInfo(kind).name}「${short(d.title || d.content || '沒有名稱', 24)}」`; await allow(ext, 'create:' + kind, { preview: what }); if (ext.preview) return [{ id: 'preview', kind, ...d }, say(ext, '會' + what)]; meter('write');
    const o = store.create(kind, { ...(kind === 'note' ? await noteFields(d) : d), source: 'ext:' + ext.id }, { label: `${ext.name}：${what}`, source: 'plugin' }); return [viewOf(o), what];
  },
  'data.update': async (ext, [id, patch], meter) => {
    const o = target(ext, id), d = cleanData(o.kind, patch, false), what = `修改${kindInfo(checkKind(o.kind)).name}「${short(titleOf(o), 24)}」`; await allow(ext, 'update:' + o.kind, { preview: changesOf(o, d) }); if (ext.preview) return [{ ...o, ...d }, say(ext, '會' + what)]; meter('write');
    await snapshot(o.id, `${ext.name} 修改前`); return [viewOf(store.update(o.id, o.kind === 'note' ? await noteFields(d) : d, { label: `${ext.name}：${what}`, source: 'plugin' })), what];
  },
  'data.remove': async (ext, [id], meter) => { const o = target(ext, id), what = `刪除${kindInfo(checkKind(o.kind)).name}「${short(titleOf(o), 24)}」`; await allow(ext, 'delete:' + o.kind, { text: '會放進垃圾桶，30 天內救得回來。', preview: what }); if (ext.preview) return [true, say(ext, '會' + what)]; meter('write'); store.remove(o.id, { label: `${ext.name}：${what}`, source: 'plugin' }); return [true, what]; },
  async net(ext, [url, o], meter) {
    let u; try { u = new URL(String(url)); } catch { throw new Error(`這不是網址：${short(url)}`); } if (u.protocol !== 'https:') throw new Error('外掛只能連 https 的網址'); const p = hostAllowed(ext, u); if (!p) throw new Error(`說明書沒有寫要連 ${u.hostname}，所以不能連`);
    await allow(ext, p.id); const what = `連到 ${u.hostname}`; if (ext.preview && !ext.preview.net) throw new Error('預覽時不連網路，安裝後才會連'); if (settings.peek('ai.localOnly', false)) throw new Error('純本機模式開著，不會連到外面'); meter('net');
    const q = isObj(o) ? o : {}, method = /^(GET|POST|PUT|PATCH|DELETE)$/i.test(q.method || 'GET') ? (q.method || 'GET').toUpperCase() : 'GET', { headers = {}, query } = await fillSecrets(ext, q, u.hostname); for (const k of Object.keys(headers)) if (BAD_HEADERS.test(k)) delete headers[k];
    const { request } = await import('../connect/index.mjs'), as = q.as === 'bytes' ? 'bytes' : q.as === 'text' ? 'text' : 'json', r = await request(u.href, { method, headers, query, as, timeout: 20, name: u.hostname, ...(q.json !== undefined ? { json: q.json } : typeof q.body === 'string' ? { body: q.body } : {}) });
    if (r.url && new URL(r.url).hostname !== u.hostname && !hostAllowed(ext, new URL(r.url))) throw new Error(`${u.hostname} 轉到了別的網站，沒有收下內容`);
    if ((r.data?.byteLength ?? r.data?.length ?? 0) > NET_MAX) throw new Error('對方回來的內容太大了，最多 8 MB'); return [{ status: r.status, data: r.data, type: r.type }, what];
  },
  async tool(ext, [name, args], meter) {
    const t = tools.get(String(name)); if (!t || NO_TOOLS.has(name)) throw new Error(`沒有「${short(name)}」這個工具可以用`); const what = `使用「${t.title}」`; if (ext.preview) { await allow(ext, 'tool:' + name); return [null, say(ext, '會' + what)]; } meter('tool');
    // 工具自己會問的就交給它問；工具平常直接放行的，也要先問過這一次
    const p = parsePerm('tool:' + name), state = stateOf(ext.manifest, ext.grants(), p.id), ctx = { source: 'plugin', who: ext.name, confirm: async (x) => ((await askUse(ext, p, { title: `使用「${t.title}」`, text: t.desc?.split('\n')[0]?.slice(0, 120), preview: x.preview, tool: t, args: x.args })) ? true : false) };
    if (state === 'none' || state === 'off') await allow(ext, 'tool:' + name); if (permFor(t, ctx) === 'allow' && !(await ctx.confirm({ args, preview: null }))) throw new Error(`你沒有同意${what}`);
    const r = await runTool(t.name, isObj(args) ? args : {}, ctx); return [{ message: r.message || '', data: r.data ?? null, ids: r.ids || [] }, what];
  },
  async ai(ext, [prompt, o], meter) {
    const q = isObj(o) ? o : {}; if (typeof prompt !== 'string' || !prompt.trim()) throw new Error('要問什麼？'); if (prompt.length > 60000) throw new Error('給 AI 的內容太長了'); await allow(ext, 'ai', { text: '會把下面這段話交給你設定的模型：', preview: short(prompt, 400) }); if (ext.preview) { say(ext, '會請 AI 幫忙'); return ['（安裝後會由 AI 寫在這裡）']; } meter('ai');
    const { complete } = await import('../ai/agent.mjs'); try { return [await complete({ prompt, system: short(q.system, 2000), json: !!q.json, use: 'write', maxTokens: Math.min(4000, +q.max || 1200) }), '請 AI 幫忙']; } catch (e) { throw new Error(e.code === 'none' ? '還沒有設定 AI 模型。到 AI 中心加一個就能用' : e.message); }
  },
  async notify(ext, [title, body], meter) { await allow(ext, 'notify'); const t = short(title, 60), b = short(body, 160); if (ext.preview) return [true, say(ext, `會通知「${t}」`)]; meter('notify'); const { show, permission } = await import('../core/notify.mjs'); if (permission.peek() === 'granted') await show({ title: `${ext.name}：${t}`, body: b, tag: `ext-${ext.id}` }); else toast(`${ext.name}：${t}${b ? '，' + b : ''}`); return [true, '傳了一則通知']; },
  async copy(ext, [text]) { await allow(ext, 'clipboard'); const ok = await copyText(String(text ?? '').slice(0, 1e6)); toast(ok ? '已複製' : '沒有複製成功，瀏覽器不讓寫入剪貼簿', { tone: ok ? undefined : 'bad' }); return [ok, '把文字放進剪貼簿']; },
  async save(ext, [name, data, type], meter) { await allow(ext, 'save'); const file = short(String(name ?? 'file.txt').replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' '), 100) || 'file.txt'; if (!(typeof data === 'string' || data instanceof Uint8Array || data instanceof ArrayBuffer)) throw new Error('要存的內容要是文字或位元組'); if (ext.preview) return [true, say(ext, `會存成 ${file}`)]; meter('file'); download(data, file, typeof type === 'string' ? type.slice(0, 100) : 'text/plain'); return [true, `存了檔案 ${file}`]; },
  async open(ext, [to]) { await allow(ext, 'open'); const l = safeLink(to); if (!l) throw new Error('只能打開芝芝的頁面（#/…）或一般網址'); if (ext.preview) return [true, say(ext, `會打開 ${short(l, 60)}`)]; if (l[0] === '#') go(l); else if (await confirm({ title: '打開外面的網站？', text: l.slice(0, 200), ok: '打開' })) window.open(l, '_blank', 'noopener'); return [true, `打開 ${short(l, 60)}`]; },
  toast: async (ext, [t, o]) => { toast(short(t, 120), { tone: ['ok', 'warn', 'bad'].includes(o?.tone) ? o.tone : undefined }); return [true]; },
  'store.all': async (ext) => [ext.own.read()], 'store.get': async (ext, [k]) => [ext.own.read()[String(k)] ?? null], 'store.remove': async (ext, [k]) => { const { [String(k)]: gone, ...rest } = ext.own.read(); ext.own.write(rest); return [true]; },
  'store.set': async (ext, [k, v]) => { if (!/^[\w.:-]{1,80}$/.test(String(k))) throw new Error('chizu.store 的名稱只能用英文、數字和 . : - _'); const next = { ...ext.own.read(), [k]: JSON.parse(JSON.stringify(v ?? null)) }; if (JSON.stringify(next).length > OWN_MAX) throw new Error('這個外掛存的東西超過 256 KB 了，要先刪掉一些'); ext.own.write(next); return [true]; },
  lunar: async (ext, [date]) => { if (!isDate(String(date))) throw new Error('日期要像 2026-12-24'); const L = await import('../cal/lunar.mjs'), l = L.toLunar(date); return [l && { ...l, text: L.lunarText(date), term: L.solarTerm(date), festivals: L.festivals(date), pillars: L.pillars(date) }]; },
  terms: async (ext, [year]) => { const L = await import('../cal/lunar.mjs'); return [L.solarTerms(+year)]; },
  markdown: async (ext, [n]) => { const { blocksToMd } = await import('../fmt/md.mjs'); return [blocksToMd(isObj(n) ? { title: String(n.title || ''), blocks: (await import('../fmt/blocks.mjs')).toBlocks(n.blocks || []) } : { blocks: [] })]; }
};
const SAID = { 'data.list': (a) => `讀取${kinds.has(a[0]) ? kindInfo(a[0]).name : short(a[0])}`, 'data.get': () => '讀取一筆內容', 'data.create': (a) => `新增${kinds.has(a[0]) ? kindInfo(a[0]).name : short(a[0])}`, 'data.update': () => '修改一筆內容', 'data.remove': () => '刪除一筆內容', net: (a) => `連到 ${short(a[0], 60)}`, tool: (a) => `使用 ${short(a[0])}`, ai: () => '請 AI 幫忙', notify: () => '傳通知', copy: () => '複製文字', save: (a) => `存檔 ${short(a[0])}`, open: (a) => `打開 ${short(a[0], 60)}` };

export function makeApi(ext) {
  const hits = new Map(), meter = (what) => { const now = Date.now(), l = (hits.get(what) || []).filter((t) => now - t < 60000); if (l.length >= PER_MINUTE[what]) throw new Error(`一分鐘內${SPEED[what]}太多次了，先停一下`); l.push(now); hits.set(what, l); };
  const log = (e) => { if (!ext.preview) note({ ext: ext.id, name: ext.name, ...e }); else ext.preview.log?.(e); };
  return async (op, args) => {
    if (!Object.prototype.hasOwnProperty.call(OPS, op)) throw new Error(`沒有 ${short(op)} 這個功能`);
    try { const [value, what] = await OPS[op](ext, args, meter); if (what) log({ op, what, ok: true }); return value; } catch (e) { if (SAID[op]) log({ op, what: SAID[op](args), ok: false, error: String(e?.message || e).slice(0, 200) }); throw e; }
  };
}
