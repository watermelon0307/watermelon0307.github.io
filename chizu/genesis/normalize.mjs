// 把別人（模型、匯入的檔案、手寫）給的 JSON 整理成標準的規格：補上省略的、修好常見的小錯。改了什麼都記在 warnings。
// 這裡只整理寫法，不判斷對不對；判斷在 validate.mjs。
import { FORMAT, RESERVED, blankApp, isId, list, nodeId, uniqueId } from './spec.mjs';
import { compOf, ALIAS } from './catalog.mjs';
import { stepOf, STEP_ALIAS } from './steps.mjs';
import { TYPES, TONES, newField } from '../views/fields.mjs';

const plain = (v) => v && typeof v === 'object' && !Array.isArray(v);
const key = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const FIELD_ALIAS = { string: 'text', richtext: 'longtext', textarea: 'longtext', markdown: 'longtext', int: 'number', integer: 'number', float: 'number', decimal: 'number', money: 'currency', price: 'currency', stars: 'rating', score: 'rating', bool: 'check', boolean: 'check', checkbox: 'check', enum: 'select', choice: 'select', option: 'select', singleselect: 'select', multiselect: 'multi', multichoice: 'multi', tag: 'tags', datetime: 'date', timestamp: 'date', photo: 'image', picture: 'image', images: 'image', cover: 'image', attachment: 'file', files: 'file', link: 'url', website: 'url', tel: 'phone', place: 'location', geo: 'location', ref: 'relation', reference: 'relation', foreignkey: 'relation', computed: 'formula', user: 'person', uuid: 'autonumber', id: 'autonumber', createdat: 'created', updatedat: 'updated' };
const NODE_KEYS = new Set(['id', 'type', 'name', 'props', 'data', 'bind', 'show', 'on', 'style', 'at', 'motion', 'aria', 'children', 'hidden', 'lock', 'set']);
const DONE = /完成|看完|讀完|做完|讀過|看過|結束|已還|已付|^done$/i;

/** → { spec, warnings:[文字] } */
export function normalizeApp(input) {
  const warnings = [], note = (t) => { if (!warnings.includes(t)) warnings.push(t); };
  let src = input; if (typeof src === 'string') { try { src = JSON.parse(src); } catch (e) { throw new Error(`這份檔案不是正確的 JSON：${e.message}`); } }
  if (!plain(src)) throw new Error('應用的規格要是一個 JSON 物件。'); if (plain(src.app) && !src.pages) src = src.app; if (plain(src.spec) && !src.pages) src = src.spec;
  const base = blankApp(), spec = { ...base, ...src, format: FORMAT, name: String(src.name || src.title || base.name), desc: String(src.desc ?? src.description ?? '') }; delete spec.title; delete spec.description;
  spec.theme = { ...base.theme, ...(typeof src.theme === 'string' ? { id: src.theme } : plain(src.theme) ? src.theme : null) };
  spec.vars = readVars(src.vars ?? src.variables ?? src.state, note); delete spec.variables; delete spec.state;
  spec.tables = readTables(src.tables ?? src.collections ?? src.database, note); delete spec.collections; delete spec.database;
  // 頁與對話框；寫在 pages 裡的對話框搬過去
  const rawPages = [...asList(src.pages ?? src.screens)], rawDialogs = [...asList(src.dialogs ?? src.modals)]; delete spec.screens; delete spec.modals;
  for (const p of rawPages.slice()) if (['dialog', 'drawer', 'modal', 'sheet'].includes(p?.type)) { rawPages.splice(rawPages.indexOf(p), 1); rawDialogs.push(p); }
  const seen = new Set(), taken = [], rename = {}; const ctx = { note, seen, rename };
  const screen = (o, dialog, i) => {
    const want = String(o.id ?? o.name ?? o.title ?? ''), id = uniqueId(isId(want) ? want : isId(key(want)) ? key(want) : dialog ? 'dialog' : i ? 'page' : 'home', taken); taken.push(id); if (want && want !== id) rename[want] = id; if (o.path) rename[o.path] = id;
    const title = String(o.title ?? o.name ?? (dialog ? '' : id)), out = { ...o, id, title, children: nodes(o.children ?? o.components ?? o.elements ?? o.content, ctx) }; for (const k of ['components', 'elements', 'content', 'name', 'path']) delete out[k];
    if (dialog) out.type = ['drawer', 'sheet'].includes(o.type) ? 'drawer' : 'dialog'; else { out.icon = o.icon || 'square'; if (['dialog', 'drawer'].includes(out.type)) delete out.type; } out.on = events(o.on ?? o.events, ctx); if (o.onLoad) out.on.open = steps(o.onLoad, ctx); delete out.onLoad; if (!Object.keys(out.on).length) delete out.on; if (o.every) out.every = { seconds: Math.max(5, +o.every.seconds || 30), do: steps(o.every.do ?? o.every.steps, ctx) };
    return out;
  };
  spec.pages = rawPages.filter(plain).map((p, i) => screen(p, false, i)); spec.dialogs = rawDialogs.filter(plain).map((p, i) => screen(p, true, i)); if (!spec.pages.length && !rawPages.length) { spec.pages = structuredClone(base.pages); note('沒有任何一頁，先放了一個空白的首頁。'); }
  spec.actions = asList(src.actions ?? src.logic).filter(plain).map((a, i) => { const id = uniqueId(isId(a.id) ? a.id : 'action' + (i + 1), []); if (a.id && a.id !== id) rename['action:' + a.id] = id; const out = { ...a, id, name: String(a.name || a.title || id), args: list(a.args ?? a.params).map((x) => (plain(x) ? x.id || x.name : String(x))), steps: steps(a.steps ?? a.do, ctx) }; delete out.do; delete out.params; return out; }); delete spec.logic;
  spec.automations = asList(src.automations ?? src.workflows).filter(plain).map((a, i) => ({ ...a, id: isId(a.id) ? a.id : 'auto' + (i + 1), name: String(a.name || a.title || '自動化') })); delete spec.workflows;
  spec.on = events(src.on, ctx); for (const t of spec.tables) if (t.on) t.on = events(t.on, ctx);
  spec.nav = readNav(src.nav ?? src.navigation, spec, rename); delete spec.navigation; spec.assistant = plain(src.assistant) ? { name: '小幫手', greeting: '', prompt: '', ...src.assistant, can: readCan(src.assistant.can ?? src.assistant.permissions) } : null; if (spec.assistant) delete spec.assistant.permissions;
  if (Object.keys(rename).length) fixRefs(spec, rename);
  return { spec, warnings };
}
const asList = (v) => (Array.isArray(v) ? v : plain(v) ? Object.entries(v).map(([id, o]) => (plain(o) ? { id, ...o } : { id, value: o })) : []);
const readCan = (c) => { const has = (k) => (Array.isArray(c) ? c.includes(k) : !!c?.[k]); return Object.fromEntries(['read', 'create', 'update', 'delete', 'external'].map((k) => [k, has(k)])); };
function readVars(v, note) {
  return asList(v).filter((x) => plain(x)).map((x) => { const value = x.value ?? x.default ?? x.initial ?? null, type = { string: 'text', boolean: 'bool', array: 'list', object: 'json' }[x.type] || x.type || (typeof value === 'number' ? 'number' : typeof value === 'boolean' ? 'bool' : Array.isArray(value) ? 'list' : 'text'), id = isId(x.id ?? x.name) ? x.id ?? x.name : key(x.id ?? x.name) || 'v'; if (RESERVED.has(id)) note(`變數不能叫「${id}」。`); return { id, name: x.id && x.name ? String(x.name) : '', type, value: value ?? { text: '', number: 0, bool: false, list: [], date: null, json: null }[type] ?? '', keep: !!x.keep }; });
}

// ---------- 資料表 ----------
export const readOption = (o, before = []) => { const raw = plain(o) ? o : { name: String(o) }, name = String(raw.name ?? raw.label ?? raw.title ?? raw.id ?? raw.value ?? ''), used = before.map((x) => x.color); return { id: String(raw.id ?? raw.value ?? name), name, color: TONES.includes(raw.color) ? raw.color : TONES.slice(0, 7).find((t) => !used.includes(t)) || 'gray', ...(raw.done ? { done: true } : null) }; };
export const readOptions = (l) => asOptions(l).reduce((a, o) => { const x = readOption(o, a); return x.name && !a.some((y) => y.id === x.id) ? [...a, x] : a; }, []);
const asOptions = (l) => (typeof l === 'string' ? l.split(/[、,，\n]+/).map((s) => s.trim()).filter(Boolean) : Array.isArray(l) ? l : []);
export function readField(raw, taken = []) {
  const f = typeof raw === 'string' ? { name: raw } : { ...raw }, name = String(f.name ?? f.label ?? f.title ?? f.id ?? '欄位').trim(), ok = (s) => /^[\p{L}_][\p{L}\p{N}_-]*$/u.test(s || '') && !['id', 'title', 'createdAt', 'updatedAt'].includes(s);
  let id = ok(f.id) ? f.id : ok(f.key) ? f.key : ok(name) ? name : 'field', n = 2; const first = id; while (taken.includes(id)) id = first + '_' + n++;
  const t = String(f.type || 'text'), type = TYPES[t] ? t : FIELD_ALIAS[key(t)] || t; for (const k of ['label', 'title', 'key', 'default', 'choices', 'values', 'table', 'collection']) delete f[k];
  const out = { ...f, id, name, type }, options = raw.options ?? raw.choices ?? raw.values; if (options !== undefined && ['select', 'status', 'multi'].includes(type)) { out.options = readOptions(options); if (type === 'status' && out.options.length && !out.options.some((o) => o.done)) out.options = out.options.map((o) => (DONE.test(o.name) && !/未|還沒|沒/.test(o.name) ? { ...o, done: true } : o)); } else if (options !== undefined) delete out.options;
  const def = raw.def ?? raw.default; if (def !== undefined && def !== null && def !== '') { const o = out.options?.find((x) => x.id === def || x.name === def); out.def = out.options ? (type === 'multi' ? list(def).map((d) => out.options.find((x) => x.id === d || x.name === d)?.id).filter(Boolean) : o?.id) : def; if (out.def === undefined) delete out.def; }
  if (type === 'relation') { const r = plain(raw.relation) ? raw.relation : {}, table = r.table ?? raw.table ?? (typeof raw.relation === 'string' ? raw.relation : raw.collection); out.relation = { ...r, ...(table ? { table } : null), many: r.many ?? raw.many ?? false }; }
  return TYPES[type] ? newField(type, out) : out;
}
function readTables(v, note) {
  const taken = []; return asList(v).filter(plain).map((t) => {
    const want = String(t.id ?? t.name ?? ''), id = uniqueId(isId(want) ? want : isId(key(want)) ? key(want) : 'table' + (taken.length + 1), taken); taken.push(id); if (t.kind) return { id, name: String(t.name || id), kind: t.kind, ...(t.on ? { on: t.on } : null) };
    let titleName = t.titleName || t.titleField, raw = asList(t.fields ?? t.columns); const main = raw.find((f) => plain(f) && (f.id === 'title' || f.main)); if (main) { titleName ||= main.name || main.label; if (main.unique) t = { ...t, titleUnique: true }; raw = raw.filter((f) => f !== main); }
    const fields = []; for (const f of raw) fields.push(readField(f, fields.map((x) => x.id)));
    const out = { ...t, id, name: String(t.name || t.title || id), icon: t.icon || 'database', titleName: String(titleName || '名稱'), fields, rows: asList(t.rows ?? t.data ?? t.records ?? t.sample).filter(plain) }; for (const k of ['columns', 'data', 'records', 'sample', 'title', 'titleField']) delete out[k]; if (!fields.length && !out.rows.length) note(`「${out.name}」還沒有欄位。`); return out;
  });
}

// ---------- 節點 ----------
function nodes(v, ctx) { return (typeof v === 'string' ? [{ type: 'text', props: { text: v } }] : asChildren(v)).map((n) => node(n, ctx)).filter(Boolean); }
const asChildren = (v) => (Array.isArray(v) ? v : plain(v) ? [v] : []);
function node(raw, ctx) {
  if (typeof raw === 'string') raw = { type: 'text', props: { text: raw } }; if (!plain(raw)) return null;
  // 只有標題和內容、沒有一項一項的手風琴，其實是一個摺疊
  const want = String(raw.type ?? raw.component ?? ''), shut = key(want) === 'accordion' && !raw.items && !raw.props?.items && !raw.data && !!(raw.title || raw.props?.title || raw.children?.length), type = shut ? 'fold' : compOf(want) ? want : compOf(key(want)) ? key(want) : ALIAS[key(want)] || want, d = compOf(type), out = { id: typeof raw.id === 'string' && raw.id && !ctx.seen.has(raw.id) ? raw.id : nodeId(), type };
  if (type !== want) ctx.note(`元件「${want}」改成「${type}」。`); ctx.seen.add(out.id);
  const props = { ...(plain(raw.props) ? raw.props : null) }, known = new Set((d?.props || []).map((p) => p.id));
  // 屬性直接寫在節點上：認得的搬進 props
  for (const [k, v] of Object.entries(raw)) if (!NODE_KEYS.has(k) && known.has(k) && props[k] === undefined) props[k] = v;
  if (known.has('text') && props.text === undefined) props.text = raw.label ?? props.label ?? raw.content ?? props.content ?? raw.value ?? undefined; if (known.has('text') && props.label !== undefined && !known.has('label')) delete props.label; if (known.has('src') && props.src === undefined && (raw.url ?? props.url ?? raw.image) !== undefined) props.src = raw.url ?? props.url ?? raw.image;
  if (['heading'].includes(type) && /^h[1-4]$/i.test(want)) props.level = +want[1]; if (type === 'input' && ['email', 'password'].includes(key(want))) props.kind = key(want);
  for (const p of d?.props || []) if (props[p.id] !== undefined) props[p.id] = propValue(p, props[p.id]);
  for (const k of Object.keys(props)) if (props[k] === undefined) delete props[k]; if (Object.keys(props).length) out.props = props;
  if (raw.name && raw.name !== type) out.name = String(raw.name); const data = readData(raw.data ?? raw.dataSource ?? raw.source, d); if (data) out.data = data; const bind = raw.bind ?? raw.model ?? raw.binding; if (typeof bind === 'string' && bind) out.bind = bind.replace(/^\{\{\s*|\s*\}\}$/g, '').trim();
  const show = raw.show ?? raw.visible ?? raw.if ?? raw.condition; if (show !== undefined && show !== true && show !== '') out.show = show; const on = events({ ...(raw.on || raw.events), ...(raw.onClick || raw.action ? { click: raw.onClick ?? raw.action } : null), ...(raw.onChange ? { change: raw.onChange } : null) }, ctx); if (Object.keys(on).length) out.on = on;
  for (const k of ['style', 'at', 'motion']) if (plain(raw[k]) && Object.keys(raw[k]).length) out[k] = raw[k]; if (raw.aria) out.aria = String(raw.aria); if (raw.hidden) out.hidden = true; if (raw.set) out.set = raw.set;
  const kids = raw.children ?? raw.items_children; if (d ? d.kids : kids) out.children = nodes(kids, ctx); return out;
}
function propValue(p, v) {
  if (p.type === 'options') return Array.isArray(v) || typeof v === 'string' ? (typeof v === 'string' && v.includes('{{') ? v : readOptions(v)) : v;
  if (p.type === 'items' && Array.isArray(v)) return v.map((x) => (plain(x) ? { ...x, ...(x.label === undefined && (x.title ?? x.name ?? x.text) !== undefined ? { label: x.title ?? x.name ?? x.text } : null) } : { [p.of?.[0]?.id || 'label']: String(x) }));
  if (p.type === 'fields') return list(v).map((x) => (plain(x) ? x.id || x.field || x.name : String(x))); if (p.type === 'number' && typeof v === 'string' && v.trim() && !Number.isNaN(+v)) return +v; if (p.type === 'toggle' && typeof v === 'string' && !v.includes('{{')) return v === 'true'; return v;
}
function readData(v, d) {
  if (!v) return null; if (typeof v === 'string') return v.includes('{{') ? { list: v } : { table: v }; if (Array.isArray(v)) return { list: v }; if (!plain(v)) return null;
  const { collection, from, where, orderBy, order, top, max, aggregate, groupBy, ...rest } = v, out = { ...rest }; if (out.table === undefined && (collection ?? from)) out.table = collection ?? from; if (out.filter === undefined && where) out.filter = where; const sort = out.sort ?? orderBy ?? order; if (sort) out.sort = readSort(sort); if (out.limit === undefined && (top ?? max)) out.limit = top ?? max; if (out.calc === undefined && aggregate) out.calc = aggregate; if (out.group === undefined && groupBy) out.group = groupBy; return out;
}
export const readSort = (s) => (Array.isArray(s) ? s : [s]).filter(Boolean).map((x) => (typeof x === 'string' ? (x.startsWith('-') ? { field: x.slice(1), dir: 'desc' } : /\s+desc$/i.test(x) ? { field: x.replace(/\s+desc$/i, ''), dir: 'desc' } : { field: x.replace(/\s+asc$/i, ''), dir: 'asc' }) : { field: x.field ?? x.by ?? x.id, dir: x.dir ?? x.direction ?? x.order ?? (x.desc ? 'desc' : 'asc') }));

// ---------- 步驟 ----------
const EVENT_ALIAS = { onclick: 'click', tap: 'click', press: 'click', onchange: 'change', input: 'change', oninput: 'change', onsubmit: 'submit', load: 'open', onload: 'open', mount: 'open', onopen: 'open', complete: 'done', finish: 'done', insert: 'created', create: 'created', update: 'updated', delete: 'deleted', remove: 'deleted' };
const events = (on, ctx) => Object.fromEntries(Object.entries(plain(on) ? on : {}).map(([k, v]) => [EVENT_ALIAS[key(k)] || k, steps(v, ctx)]).filter(([, v]) => v.length));
function steps(v, ctx) { return (Array.isArray(v) ? v : v ? [v] : []).map((s) => step(s, ctx)).filter(Boolean); }
function step(raw, ctx) {
  if (typeof raw === 'string') return { do: 'run', action: raw }; if (!plain(raw)) return null; const { do: doing, type, step: named, ...rest } = raw, want = String(doing ?? type ?? named ?? ''); let id = stepOf(want) ? want : stepOf(key(want)) ? key(want) : STEP_ALIAS[key(want)] || want;
  const out = { do: id, ...rest }; if (out.dialog === undefined && id === 'open') out.dialog = rest.id ?? rest.name ?? rest.page; if (id === 'open' && rest.page && !rest.dialog) delete out.page; if (id === 'go' && !out.page) out.page = rest.to ?? rest.id ?? rest.target; if (id === 'notify' && !out.text) out.text = rest.message ?? rest.title ?? ''; if (id === 'set' && !out.var) out.var = rest.name ?? rest.id ?? rest.variable; if (['create', 'update', 'delete', 'query'].includes(id) && !out.table) out.table = rest.collection; if (['create', 'update'].includes(id) && !out.values) out.values = rest.data ?? rest.record ?? rest.fields ?? {};
  if (id === 'set' && typeof out.var === 'string') out.var = out.var.replace(/^\{\{\s*|\s*\}\}$/g, '').replace(/^vars\./, ''); if (id === 'if') { out.if = rest.if ?? rest.condition ?? rest.when ?? rest.cond; for (const k of ['condition', 'when', 'cond']) delete out[k]; } if (id === 'query' && out.sort) out.sort = readSort(out.sort); if (['each', 'repeat', 'try'].includes(id) && !out.steps) out.steps = rest.do_steps ?? rest.body ?? rest.children;
  for (const k of ['then', 'else', 'steps', 'catch']) if (out[k] !== undefined) out[k] = steps(out[k], ctx); if (Array.isArray(out.cases)) out.cases = out.cases.map((c) => ({ is: c.is ?? c.value ?? c.when, do: steps(c.do ?? c.steps ?? c.then, ctx) })); return out;
}
function readNav(v, spec, rename) {
  const n = typeof v === 'string' ? { type: v } : plain(v) ? { ...v } : Array.isArray(v) ? { items: v } : {}, type = { tabs: 'bottom', tabbar: 'bottom', bottomnav: 'bottom', sidebar: 'side', drawer: 'side', left: 'side', navbar: 'top', header: 'top' }[key(n.type)] || n.type || 'bottom', out = { type: ['bottom', 'side', 'top', 'none'].includes(type) ? type : 'bottom' }, items = n.items ?? n.tabs ?? n.pages;
  if (Array.isArray(items)) out.items = items.map((x) => (typeof x === 'string' ? { page: x } : { page: x.page ?? x.to ?? x.id, ...(x.label ?? x.title ? { label: x.label ?? x.title } : null), ...(x.icon ? { icon: x.icon } : null) })).map((x) => ({ ...x, page: rename[x.page] || x.page })).filter((x) => spec.pages.some((p) => p.id === x.page)); return out;
}
// 頁的代號被改過，步驟和連結也要跟著改
function fixRefs(o, rename) { if (Array.isArray(o)) return o.forEach((x) => fixRefs(x, rename)); if (!plain(o)) return; for (const [k, v] of Object.entries(o)) { if ((k === 'page' || k === 'dialog') && typeof v === 'string' && rename[v]) o[k] = rename[v]; else if (k === 'action' && typeof v === 'string' && rename['action:' + v]) o[k] = rename['action:' + v]; else fixRefs(v, rename); } }
