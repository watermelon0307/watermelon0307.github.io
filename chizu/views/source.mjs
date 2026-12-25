// 資料來源：把資料庫或共用物件變成視圖看得懂的樣子。所有寫入都從這裡走，一次操作就是一步復原。
//   collectionSource(資料庫id)　　kindSource('task', { filter, create, fields })　　listSource({ items, fields })（不存檔的清單，例如匯入前的預覽）
// 在元件裡直接呼叫就會跟著資料更新；資料沒變的時候每次拿到同一個物件，下游的計算才不會白做。
import { store } from '../core/store.mjs';
import { iconOf, titleOf, kindInfo } from '../core/registry.mjs';
import { objectMenu, openObject } from '../core/ui/object.mjs';
import { today, nowISO } from '../core/time.mjs';
import { computed, resultType } from './compute.mjs';
import { fieldsOf } from './kind-fields.mjs';
import { newOption, optionOf, isEmpty, kindOf, editable, typeInfo } from './fields.mjs';

const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]), cache = new Map();
const keep = (key, deps, make) => { const c = cache.get(key); if (c && same(c.deps, deps)) return c.value; const value = make(); cache.set(key, { deps, value }); if (cache.size > 300) cache.delete(cache.keys().next().value); return value; };
const label = (id) => { const o = typeof id === 'string' ? store.peek(id) : null; return o ? titleOf(o) : typeof id === 'string' && /^[a-z]+_[A-Za-z0-9_-]{8,}$/.test(id) ? '' : String(id ?? ''); };
export const TITLE = 'title';

const READ = { title: (o) => o.title, tags: (o) => o.tags || [], created: (o) => o.createdAt, updated: (o) => o.updatedAt };
// 關聯到的那個來源：只有彙總會用到，用到才去拿
const follow = (f) => (f.relation?.collectionId ? collectionSource(f.relation.collectionId) : f.relation?.kind && f.relation.kind !== 'any' ? kindSource(f.relation.kind) : f.type === 'person' ? kindSource('person') : null);
const related = (fields) => fields.filter((f) => f.type === 'rollup' || f.type === 'formula').length ? [...new Set(fields.filter((f) => f.type === 'relation' || f.type === 'person').map((f) => (f.relation?.collectionId ? 'record' : f.type === 'person' ? 'person' : f.relation?.kind)).filter((k) => k && k !== 'any'))] : [];

// 共用的外殼。write(id, field, value) 在交易裡面呼叫
function build({ id, name, icon, kind, items, fields, read, write, ...more }) {
  const src = { id, name, icon, kind, items, fields, label, item: null, get: null, ...more }; let index;
  src.item = (k) => (index ||= new Map(items.map((o) => [o.id, o]))).get(k) || (more.outside ? null : store.peek(k)); src.get = computed({ fields, read, follow, name: label, now: nowISO() });
  if (fields.some((f) => f.type === 'formula')) { src.fields = fields.map((f) => (f.type === 'formula' ? { ...f, result: resultType(src.get, items, f) } : f)); src.get = computed({ fields: src.fields, read, follow, name: label, now: nowISO() }); }
  src.field = (k) => src.fields.find((f) => f.id === k); src.title = (o) => (o.title || '').trim() || (o.content || o.front || '').trim().split('\n')[0].slice(0, 60) || titleOf(o); src.icon_ = iconOf;
  if (write && !more.readonly) {
    // value 可以是函式 (item) => 值：一次搬好幾筆、每一筆的新值不一樣的時候用
    src.set = (ids, fieldId, value, opts = {}) => { const list = [].concat(ids), f = src.field(fieldId); if (!f || !editable(f) || !list.length) return; store.tx(opts.label || (list.length > 1 ? `改 ${list.length} 筆的「${f.name}」` : `改「${f.name}」`), () => list.forEach((k) => { const o = store.peek(k); if (o) write(k, f, typeof value === 'function' ? value(o) : value); }), opts); };
    src.update = (ids, values, opts = {}) => store.tx(opts.label || '修改', () => { for (const k in values) src.set(ids, k, values[k]); }, opts);
  }
  return src;
}
const orderOf = (o) => o.order || 0, byOrder = (a, b) => orderOf(a) - orderOf(b) || (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0);
// 插進兩筆中間：取中間值；擠到分不開了就整批重新編號
function place(items, id, { before, after } = {}) {
  const list = items.filter((o) => o.id !== id), i = before ? list.findIndex((o) => o.id === before) : after ? list.findIndex((o) => o.id === after) + 1 : list.length, a = list[i - 1], b = list[i], lo = a ? orderOf(a) : b ? orderOf(b) - 2 : 0, hi = b ? orderOf(b) : lo + 2, mid = (lo + hi) / 2;
  if (mid > lo && mid < hi && hi - lo > 1e-6) return store.update(id, { order: mid }, { label: '調整順序', keepTime: true });
  const all = list.slice(); all.splice(i < 0 ? all.length : i, 0, store.peek(id)); store.tx('調整順序', () => all.forEach((o, n) => store.update(o.id, { order: n + 1 }, { keepTime: true })));
}

// ── 資料庫 ──
const rowsCache = new WeakMap(), lastRows = new Map();
function rowsOf(cid, archived) {
  const all = store.all('record', { archived }); let m = rowsCache.get(all); if (!m) { m = new Map(); for (const o of all) { let l = m.get(o.collectionId); if (!l) m.set(o.collectionId, l = []); l.push(o); } for (const l of m.values()) l.sort(byOrder); rowsCache.set(all, m); }
  const now = m.get(cid) || [], key = cid + (archived ? '+' : ''), old = lastRows.get(key); if (old && same(old, now)) return old; lastRows.set(key, now); return now;     // 別的資料庫改了，這個拿到的還是同一份
}
const REL = (f) => f.type === 'relation' || f.type === 'person', idsIn = (v) => [].concat(v ?? []).filter((x) => typeof x === 'string' && store.has(x));
// 關聯欄位同時記進 links：對方的頁面和圖譜就看得到是誰連過來。雙向的只記其中一邊，不然會列兩次
function relink(o, f, v) { if (f.relation?.back && f.id > f.relation.back) return o.links; const rest = (o.links || []).filter((l) => l.by !== f.id), add = idsIn(v).filter((x) => x !== o.id).map((to) => ({ to, rel: f.name, by: f.id })); return add.length || rest.length !== (o.links || []).length ? [...rest, ...add] : o.links; }
export function writeRecord(id, f, v) {
  const o = store.peek(id); if (!o) return; if (f.id === TITLE) { store.update(id, { title: String(v ?? '') }); return; } if (f.type === 'tags') { store.update(id, { tags: v || [] }); return; } const old = o.props?.[f.id]; if (old === v) return;
  const props = { ...o.props, [f.id]: v }; if (v === null || v === undefined) delete props[f.id]; store.update(id, REL(f) ? { props, links: relink(o, f, v) } : { props });
  const back = f.relation?.back && store.peek(f.relation.collectionId)?.fields.find((x) => x.id === f.relation.back); if (!back) return; const was = new Set(idsIn(old)), now = new Set(idsIn(v)), many = back.relation?.many !== false;
  const turn = (to, list) => { const t = store.peek(to); if (t) store.update(to, { props: { ...t.props, [back.id]: many ? list : list[0] || null }, links: relink(t, back, list) }); }, cur = (to) => idsIn(store.peek(to)?.props?.[back.id]);
  for (const x of now) if (!was.has(x)) turn(x, many ? [...new Set([...cur(x), id])] : [id]); for (const x of was) if (!now.has(x)) turn(x, cur(x).filter((y) => y !== id));
}
const START = { date: today, daterange: () => ({ start: today(), end: null }), check: () => false };
export function newRecord(col, values = {}, { title, order, label: text, ...opts } = {}) {
  return store.tx(text || `新增到「${titleOf(col)}」`, () => {
    const rows = rowsOf(col.id, true), props = {}; let t = title ?? values.title ?? '', tags = [];
    for (const f of col.fields) { let v = values[f.id]; if (v === undefined && f.default !== undefined) v = f.default === 'now' ? START[f.type]?.() : f.default; if (v === undefined && f.type === 'status') v = f.options?.[0]?.id; if (f.type === 'autonumber') v = rows.reduce((n, o) => Math.max(n, +o.props?.[f.id] || 0), 0) + 1; if (f.id === TITLE) { t = v ?? t; continue; } if (f.type === 'tags') { tags = v || []; continue; } if (v !== undefined && v !== null && !REL(f)) props[f.id] = v; }
    const o = store.create('record', { collectionId: col.id, home: col.home || undefined, title: t, tags, props, icon: values.icon || null, order: order ?? (rows.length ? orderOf(rows[rows.length - 1]) + 1 : 1), ...(values.blocks ? { blocks: values.blocks } : {}) }, opts);
    for (const f of col.fields) if (REL(f) && !isEmpty(values[f.id])) writeRecord(o.id, f, values[f.id]); return store.peek(o.id);
  }, opts);
}
export function collectionSource(cid, { archived = false } = {}) {
  const col = store.get(cid); if (!col || col.kind !== 'collection' || col.deletedAt) return null; const rows = rowsOf(cid, archived), more = related(col.fields).map((k) => store.all(k));
  return keep('c:' + cid + archived, [col, rows, today(), ...more], () => build({
    id: cid, name: titleOf(col), icon: iconOf(col), kind: 'record', collection: col, items: rows, fields: col.fields.some((f) => f.id === TITLE) ? col.fields : [{ id: TITLE, name: '名稱', type: 'text' }, ...col.fields], readonly: col.locked,
    read: (o, f) => (f.id === TITLE ? o.title : READ[f.type] ? READ[f.type](o) : o.props?.[f.id]), write: writeRecord,
    create: col.locked ? undefined : (values, opts) => newRecord(col, values, opts), remove: col.locked ? undefined : (ids) => store.remove(ids, { label: [].concat(ids).length > 1 ? `刪除 ${[].concat(ids).length} 筆` : '刪除這一筆' }), move: col.locked ? undefined : (id, at) => place(rows, id, at), open: (o, how) => (how || col.home ? openObject(o, how === 'page' ? undefined : how) : import('./peek.mjs').then((m) => m.peek(o.id))), menu: (o, x) => objectMenu(o, x), canAddFields: !col.locked,
    saveFields: (fields, opts = {}) => store.update(cid, { fields }, { label: '改欄位', ...opts }), addOption: (fieldId, name) => { const f = store.peek(cid).fields.find((x) => x.id === fieldId), old = optionOf(f, name); if (old) return old; const o = newOption(name, f.options); store.update(cid, { fields: store.peek(cid).fields.map((x) => (x.id === fieldId ? { ...x, options: [...(x.options || []), o] } : x)) }, { label: `「${f.name}」多一個選項` }); return o; }
  }));
}

/** 浮出來的面板裡用：打開之後資料庫改了，也拿得到新的 */
export const live = (s) => (s?.fresh ? s.fresh() : s?.collection ? collectionSource(s.collection.id) || s : s);

// ── 共用物件 ──
const oneKind = (k) => !Array.isArray(k) && k !== '*';
/** kind 可以是一種、好幾種 ['note','task']、或 '*' 全部。fields(預設欄位) → 欄位　create(values) → 物件 */
export function kindSource(kind, { id, name, filter, fields: shape, create, defaults, key = '', archived = false, readonly } = {}) {
  const all = oneKind(kind) ? store.all(kind, { archived }) : kind === '*' ? store.everything().filter((o) => archived || !o.archived) : kind.flatMap((k) => store.all(k, { archived })), info = oneKind(kind) ? kindInfo(kind) : { name: '全部', icon: 'stack' }, deps = kind === 'project' ? [store.all('task')] : [];
  const make = () => {
    const items = filter ? all.filter(filter) : all, base = fieldsOf(kind), fields = shape ? shape(base) : base;
    return build({ id: id || 'kind:' + kind, name: name || info.name, icon: info.icon, kind, items, fields, readonly, read: (o, f) => (f.read ? f.read(o) : READ[f.id === TITLE ? TITLE : f.type]?.(o) ?? o[f.id]), write: (k, f, v) => { const o = store.peek(k); if (f.save) return f.save(k, v, o); store.update(k, f.write ? f.write(v, o) : { [f.id]: v ?? (f.type === 'tags' ? [] : f.id === TITLE ? '' : null) }); },
      create: create === false || !oneKind(kind) ? undefined : (values = {}, opts) => { if (create) return create(values, opts); return store.tx(`新增${info.name}`, () => { let o = store.create(kind, { ...defaults }, opts); for (const f of fields) { const v = values[f.id] ?? (f.default === undefined ? undefined : null); if (v == null || !editable(f)) continue; store.update(o.id, f.write ? f.write(v, store.peek(o.id)) : { [f.id]: v }); } return store.peek(o.id); }, opts); },
      remove: (ids) => store.remove(ids, { label: [].concat(ids).length > 1 ? `刪除 ${[].concat(ids).length} 項` : `刪除${info.name}` }), move: oneKind(kind) ? (k, at) => place([...items].sort(byOrder), k, at) : undefined, open: openObject, menu: (o, x) => objectMenu(o, x) });
  };
  if (filter && !key) return make(); return keep('k:' + kind + key + archived + (name || ''), [all, today(), ...deps], make);       // 有自己的篩選時，要給 key 才留得住
}

/** 不存檔的清單：匯入前的預覽、AI 給的結果、統計表。onChange(items) 有給就可以改 */
export function listSource({ id = 'list', name = '', icon = 'table', items, fields, onChange, ...more }) {
  const read = (o, f) => o[f.id] ?? o.props?.[f.id]; const src = build({ id, name, icon, items, fields, read, outside: true, readonly: !onChange, ...more }); if (!onChange) return src;
  src.set = (ids, fid, v) => { const s = new Set([].concat(ids)); onChange(items.map((o) => (s.has(o.id) ? { ...o, [fid]: typeof v === 'function' ? v(o) : v } : o))); }; src.update = (ids, vals) => { const s = new Set([].concat(ids)); onChange(items.map((o) => (s.has(o.id) ? { ...o, ...vals } : o))); }; src.remove = (ids) => { const s = new Set([].concat(ids)); onChange(items.filter((o) => !s.has(o.id))); }; return src;
}

// ── 第一個視圖 ──
let n = 0; export const viewId = () => 'v_' + Date.now().toString(36) + (n++).toString(36);
const pick = (src, ...kinds) => { for (const k of kinds) { const f = src.fields.find((x) => x.type === k || kindOf(x) === k); if (f) return f.id; } return null; };
export function defaultView(source, type = 'table', more = {}) {
  const f = source?.fields || [], v = { id: viewId(), type, name: '', sort: [], filter: { op: 'and', rules: [] }, show: f.filter((x) => x.id !== TITLE && !x.hidden && !/^(created|updated|json)$/.test(x.type)).slice(0, type === 'table' ? 7 : 3).map((x) => x.id), opts: {}, ...more };
  if (/board|matrix/.test(type)) v.group ??= pick(source, 'status', 'select', 'person') ; if (/calendar|timeline|gantt/.test(type)) v.date ??= pick(source, 'daterange', 'date'); if (/gallery|masonry/.test(type)) v.cover ??= pick(source, 'image', 'file'); if (type === 'map') v.at ??= pick(source, 'location'); return v;
}
export const kindName = (f) => typeInfo(f.type).name;
