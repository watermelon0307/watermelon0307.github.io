// 資料來源：把資料庫（collection＋record）或共用物件（待辦、日程、筆記…）包成同一種樣子，視圖不用知道資料存在哪裡。
//
//   const s = collectionSource(資料庫id)      在元件裡直接呼叫，資料變了會自己更新；資料庫不見了回 null
//   const s = kindSource('task', { filter:(t)=>t.projectId===id, create:{ projectId:id }, fields:[多加或蓋掉的欄位]或回傳它的函式, key })
//   s.items　s.fields（第一欄 main:true 是標題）　s.get(item, 欄位id)　s.set(ids, 欄位id, 值)　s.setMany([{ id, field, value }])　s.create({ title, [欄位id]: 值 }, { strict:true 沒給的必填欄也擋 })
//   s.remove(ids)　s.duplicate(ids)　s.move(ids, { before, after, values })　s.open(item, 'page'|'split'|'tab')　s.menu(item)　s.nameOf(id)　s.idOf(名字, 欄位)
//   s.again() 拿最新的一份（面板、選單裡用，因為打開當下的那份會過時）
//   可以改欄位的來源另外有 editable(欄位) addField updateField previewType changeType dropField copyField moveField（schema.mjs）
// 所有寫入都是一步可復原；錯誤（例如不能重複）用 throw new Error('白話') 告訴畫面。
import { store } from '../core/store.mjs';
import { kindInfo, titleOf } from '../core/registry.mjs';
import { openObject, objectMenu } from '../core/ui/object.mjs';
import { shortId, newId } from '../core/id.mjs';
import { today } from '../core/time.mjs';
import { normalize, isEmpty, isComputed, isReadonly, isDone, typeInfo, toText } from './fields.mjs';
import { rollupLook, computeField, isStable } from './compute.mjs';
import { viewInfo, NEEDS } from './registry.mjs';
import { schemaApi } from './schema.mjs';
import { KINDS, genericFields } from './kinds.mjs';
import { sameKey, inRange, canRange, canAsk, problemsOf, say } from './rules.mjs';

const many = (v) => (v === null || v === undefined || v === '' ? [] : Array.isArray(v) ? v : [v]);
const alive = (id) => { const o = store.peek(id); return o && !o.deletedAt ? o : null; };
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const GAP = 1024;

// ---------- 兩種來源共用的部分 ----------
const stableValues = new WeakMap();                                                // 欄位清單 → 每筆算過的公式（只靠自己那一筆的才放這裡）
function reader(source, own) {
  const byId = new Map(source.fields.map((f) => [f.id, f])), fresh = new WeakMap(); let kept = stableValues.get(own); if (!kept) stableValues.set(own, kept = new WeakMap());
  const steady = new Map(), families = new Map();
  source.field = (id) => byId.get(id);
  source.get = (item, id) => {
    const f = byId.get(id); if (!f || !item) return undefined; if (f.read) return f.read(item) ?? normalize(f, null);
    if (f.main) return item.title || null; if (f.type === 'created') return item.createdAt; if (f.type === 'updated') return item.updatedAt;
    if (f.type === 'formula' || f.type === 'rollup') { if (!steady.has(id)) steady.set(id, isStable(f, source.fields)); const bag = steady.get(id) ? kept : fresh; let m = bag.get(item); if (!m) bag.set(item, m = new Map()); if (!m.has(id)) m.set(id, computeField(source, item, f)); return m.get(id); }
    const v = normalize(f, source.valueOf(item, f)); return (f.type === 'relation' || f.type === 'person') && Array.isArray(v) && !v.every(alive) ? v.filter(alive) : v;   // 對方刪掉了就不顯示；救回來會自己接上
  };
  // 公式與彙總的結果是哪一種，看前幾筆算出來的值
  source.familyOf = (f) => { if (!families.has(f.id)) { let fam = 'text'; for (const it of source.items.slice(0, 60)) { const v = source.get(it, f.id); if (isEmpty(v) && v !== false) continue; fam = typeof v === 'number' ? 'number' : typeof v === 'boolean' ? 'check' : typeof v === 'string' && /^\d{4}-\d{2}-\d{2}(T|$)/.test(v) ? 'date' : 'text'; break; } families.set(f.id, fam); } return families.get(f.id); };
  source.text = (item, id) => { const f = byId.get(id); return f ? toText(f, source.get(item, id), source) : ''; };
  source.nameOf = (id) => { const o = alive(id); return o ? titleOf(o) : null; };
  source.related = (f) => { const r = f.relation || {}; return r.collectionId ? (r.collectionId === source.id ? source : collectionSource(r.collectionId)) : r.kind ? kindSource(r.kind) : null; };
  source.people = () => store.all('person').map((p) => ({ id: p.id, name: titleOf(p) }));
  source.idOf = (name, f) => { const s = String(name).trim().toLowerCase(), hit = (o) => titleOf(o).toLowerCase() === s || o.nick?.toLowerCase() === s; if (alive(name)) return name; return (f?.type === 'person' ? store.all('person').find(hit) : source.related(f)?.items.find(hit))?.id || null; };
  source.item = (id) => { const o = alive(id); return o && source.owns(o) ? o : null; };
  source.open = (item, how) => { if (how) return openObject(item, how); return import('./form.mjs').then((m) => m.openRecord(source, item)); };
  const state = source.fields.find((f) => f.type === 'status' && f.options?.some((o) => o.done)); source.stateField = state || null; source.done = (item) => !!state && !!item && isDone(state, source.get(item, state.id));
  source.menu = (item) => objectMenu(item, { hide: source.fields.some((f) => f.type === 'tags') ? ['tags', 'dup'] : ['dup'] });
  return source;
}
/** 放到某一筆的前面或後面。順序用中間值，擠不下或原本都一樣時才整串重編。 */
function orderAt(items, ids, { before, after }) {
  const rest = items.filter((o) => !ids.includes(o.id)), i = before ? rest.findIndex((o) => o.id === before) : after ? rest.findIndex((o) => o.id === after) + 1 : rest.length, at = i < 0 ? rest.length : i, a = rest[at - 1]?.order, b = rest[at]?.order, out = new Map();
  if ((a === undefined || b === undefined || b - a > ids.length * 1e-6) && !(a === undefined && b === undefined)) { const lo = a ?? b - GAP * (ids.length + 1), hi = b ?? a + GAP * (ids.length + 1); ids.forEach((id, k) => out.set(id, lo + ((hi - lo) * (k + 1)) / (ids.length + 1))); return out; }
  const next = [...rest.slice(0, at).map((o) => o.id), ...ids, ...rest.slice(at).map((o) => o.id)]; next.forEach((id, k) => { if (store.peek(id)?.order !== (k + 1) * GAP) out.set(id, (k + 1) * GAP); }); return out;
}
function mover(source, write) {
  return (ids, { before, after, values, label } = {}) => { ids = [].concat(ids); return store.tx(label || '移動', () => { if (values) write(new Map(ids.map((id) => [id, values]))); if (before !== undefined || after !== undefined) for (const [id, order] of orderAt(source.items, ids, { before, after })) store.update(id, { order }, {}); }); };
}
const label = (source, ids, fid) => `修改「${source.field(fid)?.name || '欄位'}」${ids.length > 1 ? `（${ids.length} 筆）` : ''}`;
const grouped = (list) => { const m = new Map(); for (const { id, field, value } of list) m.set(id, { ...m.get(id), [field]: value }); return m; };

// ---------- 資料庫 ----------
const cache = new Map(), looks = new WeakMap();
const byOrder = (a, b) => (a.order || 0) - (b.order || 0) || (a.createdAt < b.createdAt ? -1 : 1);
const depsOf = (fields) => (fields || []).flatMap((f) => (f.type === 'person' ? [store.all('person')] : f.type === 'relation' ? [f.relation?.collectionId ? store.get(f.relation.collectionId) : f.relation?.kind ? store.all(f.relation.kind) : null] : []));

export function collectionSource(id) {
  const col = store.get(id); if (!col || col.kind !== 'collection' || col.deletedAt) return null;
  const all = store.all('record', { archived: false }), deps = [col, all, ...depsOf(col.fields)], hit = cache.get(id); if (hit && same(hit.deps, deps)) return hit.source;
  const source = buildCollection(col, all); cache.set(id, { deps, source }); return source;
}
// 欄位定義沒變時沿用同一份清單，搜尋文字與公式結果才留得住
function fieldList(col) { const own = col.fields || []; let l = looks.get(own); if (!l || l.name !== col.titleName || l.only !== !!col.titleUnique) { const list = [{ id: 'title', name: col.titleName || '名稱', type: 'text', main: true, ...(col.titleUnique ? { unique: true } : null) }, ...own]; looks.set(own, l = { name: col.titleName, only: !!col.titleUnique, list }); } return l.list; }

function buildCollection(col, all) {
  const base = fieldList(col), source = { id: col.id, kind: 'record', name: titleOf(col), icon: col.icon || 'database', collection: col, items: all.filter((r) => r.collectionId === col.id).sort(byOrder), fields: base, readonly: !!col.readonly, valueOf: (o, f) => o.props?.[f.id], owns: (o) => o.collectionId === col.id, show: null };
  const now = () => collectionSource(col.id) || source; source.again = () => collectionSource(col.id);
  if (base.some((f) => f.type === 'rollup')) source.fields = base.map((f) => (f.type === 'rollup' ? { ...f, ...rollupLook(f, f.rollup?.relation && lookTarget(source, base, f)) } : f));
  source.textKey = base.some((f) => ['person', 'relation', 'rollup', 'formula'].includes(f.type)) ? source : base;
  reader(source, base);

  // 不能重複的欄位：值 → 哪一筆。同一批裡彼此重複也要抓到，所以邊寫邊記；整批失敗時清掉重算
  const taken = new Map();
  function unique(f, id, v) {
    let m = taken.get(f.id); if (!m) { taken.set(f.id, m = { by: new Map(), of: new Map() }); for (const o of source.items) { const x = source.get(o, f.id); if (!isEmpty(x)) { const t = sameKey(f, x, source); m.by.set(t, o.id); m.of.set(o.id, t); } } }
    if (m.by.get(m.of.get(id)) === id) m.by.delete(m.of.get(id)); if (isEmpty(v)) return;
    const t = sameKey(f, v, source), hit = m.by.get(t); if (hit && hit !== id && alive(hit)) throw new Error(say.taken(f, v, store.peek(hit), source)); m.by.set(t, id); m.of.set(id, t);
  }
  // 新增一列空白的可以先放著；填過的必填欄不能清掉，超出範圍的不收
  const limit = (f, v, was) => { if (!isEmpty(v)) { if (!inRange(f, v)) throw new Error(say.range(f)); } else if (f.required && f.type !== 'check' && !isEmpty(was)) throw new Error(say.lack(f)); };
  const careful = (fn) => { try { return fn(); } catch (e) { taken.clear(); throw e; } };
  // 關聯的另一邊：有對應欄位就寫進去，沒有就記成一般的關聯，對方那一頁也看得到
  function mirror(f, id, was, now) {
    const added = now.filter((x) => !was.includes(x)), gone = was.filter((x) => !now.includes(x)), r = f.relation || {}, bf = r.back && store.peek(r.collectionId)?.fields?.find((x) => x.id === r.back); if (!added.length && !gone.length) return;
    if (!bf) { const o = store.peek(id), links = (o.links || []).filter((l) => !(gone.includes(l.to) && l.rel === f.name)); for (const to of added) if (!links.some((l) => l.to === to && l.rel === f.name)) links.push({ to, rel: f.name }); store.update(id, { links }); return; }
    const edit = (rid, fid, fn) => { const o = store.peek(rid); if (!o) return; const cur = many(o.props?.[fid]), next = fn(cur); if (next !== cur) store.update(rid, { props: { ...o.props, [fid]: next } }); };
    for (const to of added) { if (bf.relation?.many === false) many(store.peek(to)?.props?.[bf.id]).filter((x) => x !== id).forEach((old) => edit(old, f.id, (c) => c.filter((x) => x !== to))); edit(to, bf.id, (c) => (c.includes(id) ? c : bf.relation?.many === false ? [id] : [...c, id])); }
    for (const to of gone) edit(to, bf.id, (c) => (c.includes(id) ? c.filter((x) => x !== id) : c));
  }
  /** 把要改的值放進 props。回傳 { props, up:其他要改的, links:關聯的另一邊要跟著改的 } */
  function apply(id, before, patch) {
    const props = { ...before }, up = {}, links = [];
    for (const [fid, v] of Object.entries(patch)) {
      const f = source.field(fid); if (!f || isReadonly(f)) continue; if (f.main) { up.title = String(v ?? ''); if (f.unique) unique(f, id, up.title); continue; }
      const next = f.type === 'relation' && f.relation?.many === false ? many(v).slice(-1) : normalize(f, v); limit(f, next, before?.[fid]); if (f.unique) unique(f, id, next);
      if (f.type === 'relation') links.push([f, many(props[fid]), next]); if (isEmpty(next)) delete props[fid]; else props[fid] = next; if (f.type === 'tags') up.tags = [...new Set(source.fields.filter((x) => x.type === 'tags').flatMap((x) => many(props[x.id])))];
    }
    return { props, up, links };
  }
  const write = (changes) => careful(() => { for (const [id, patch] of changes) { const o = store.peek(id); if (!o) continue; const { props, up, links } = apply(id, o.props, patch); store.update(id, { ...up, props }); links.forEach(([f, a, b]) => mirror(f, id, a, b)); } });
  Object.assign(source, {
    set(ids, fid, value, o = {}) { ids = [].concat(ids); return store.tx(o.label || label(source, ids, fid), () => write(new Map(ids.map((id) => [id, { [fid]: value }]))), o); },
    setMany(list, o = {}) { return store.tx(o.label || `修改 ${list.length} 格`, () => write(grouped(list)), o); },
    create(values, o) { return source.createMany([values || {}], o)[0]; },
    createMany(list, { label: text, after, before, more, strict, ...o } = {}) {
      return store.tx(text || (list.length > 1 ? `新增 ${list.length} 筆` : '新增一筆'), () => careful(() => {
        const autos = source.fields.filter((f) => f.type === 'autonumber'), next = new Map(autos.map((f) => [f.id, f.next || source.items.reduce((n, r) => Math.max(n, +r.props?.[f.id] || 0), 0) + 1])); let last = Math.max(0, source.items.at(-1)?.order || 0);
        const out = list.map((values) => {
          const first = {}; for (const f of source.fields) { if (f.type === 'autonumber') { first[f.id] = next.get(f.id); next.set(f.id, first[f.id] + 1); } else if (f.def !== undefined && f.def !== null) first[f.id] = f.def === 'today' ? today() : f.def; else if (f.type === 'status' && f.options?.[0]) first[f.id] = f.options[0].id; }
          const id = newId('record'), { title = '', ...rest } = values, { props, up, links } = apply(id, first, rest), head = source.fields[0]; if (head.unique) unique(head, id, String(title ?? ''));
          if (strict) for (const f of source.fields) if (f.required && !isReadonly(f) && f.type !== 'check' && isEmpty(f.main ? title : props[f.id])) throw new Error(say.lack(f)); const made = store.create('record', { id, title: String(title ?? ''), collectionId: col.id, order: (last += GAP), props, ...up, ...(col.home ? { home: col.home } : null), ...(col.spaceId ? { spaceId: col.spaceId } : null), ...more }); links.forEach(([f, a, b]) => mirror(f, id, a, b)); return links.length ? store.peek(id) : made;
        });
        if (autos.length) store.update(col.id, { fields: store.peek(col.id).fields.map((f) => (next.has(f.id) ? { ...f, next: next.get(f.id) } : f)) });
        if (after || before) for (const [id, order] of orderAt([...source.items, ...out], out.map((x) => x.id), { after, before })) store.update(id, { order }); return out;
      }), o);
    },
    remove(ids) { ids = [].concat(ids); return store.remove(ids, { label: ids.length > 1 ? `刪除 ${ids.length} 筆` : `刪除「${titleOf(store.peek(ids[0]))}」` }); },
    duplicate(ids) { ids = [].concat(ids); return store.tx(ids.length > 1 ? `複製 ${ids.length} 筆` : '複製一筆', () => ids.map((id) => { const o = store.peek(id), values = { title: titleOf(o) + '（副本）' }; for (const f of source.fields) if (!f.main && !isComputed(f) && !f.unique && o.props?.[f.id] !== undefined) values[f.id] = o.props[f.id]; return source.create(values, { after: id, more: { icon: o.icon, cover: o.cover, blocks: o.blocks ? structuredClone(o.blocks) : undefined } }); })); },
    views: col.views || [],
    // 視圖的設定（欄寬、篩選…）不佔復原步驟，免得想復原資料時先復原到版面；刪除視圖才算一步
    setViews: (views, o = {}) => store.tx(o.label || '修改視圖', () => store.update(col.id, { views }, { keepTime: true }), { undo: !!o.undo })
  });
  source.move = mover(source, write);
  if (!col.readonly) Object.assign(source, schemaApi({ id: col.id, own: () => store.peek(col.id).fields || [], save: (fields, text) => store.update(col.id, { fields }, { label: text || '修改欄位' }), rows: () => store.all('record').filter((r) => r.collectionId === col.id), source: now }), { renameTitle: (name) => store.update(col.id, { titleName: name.trim() || null }, { label: '改名' }), titleRule: ({ unique: on }) => store.update(col.id, { titleUnique: on || undefined }, { label: on ? '名稱不能重複' : '名稱可以重複' }) });
  return source;
}
const lookTarget = (source, fields, f) => { const rel = fields.find((x) => x.id === f.rollup.relation), r = rel?.relation || {}; if (r.collectionId === source.id) return { fields }; if (r.collectionId) return { fields: fieldList(store.peek(r.collectionId) || {}) }; return r.kind ? { fields: (KINDS[r.kind]?.fields || genericFields)() } : null; };

// ---------- 內建種類 ----------
const kindCache = new Map();
/**
 * filter：函式或 { 欄位: 值 }；create：新增時一定要帶的值（物件或函式）；fields：多加的欄位，id 和內建的一樣就是蓋掉它。
 * onFields：給了就能在畫面上加自訂欄位（id 是 f_ 開頭，值放在物件的 props）。key：給固定的字串就會記住結果（清單很長時用）。
 */
export function kindSource(kind, opt = {}) {
  const { filter, create, onFields, key, name, open, show, readonly, items: given } = opt, extra = typeof opt.fields === 'function' ? opt.fields() : opt.fields, def = KINDS[kind] || {}, info = kindInfo(kind), all = given || store.all(kind, { archived: false }), people = store.all('person'), cid = key && `${kind}|${key}`, deps = [all, people, extra], hit = cid && kindCache.get(cid); if (hit && same(hit.deps, deps)) return hit.source;
  const test = typeof filter === 'function' ? filter : filter ? (o) => Object.entries(filter).every(([k, v]) => o[k] === v) : null, builtin = (def.fields || genericFields)(), more = extra || [], over = new Map(more.map((f) => [f.id, f]));
  const main = builtin.map((f) => (over.has(f.id) ? { ...f, ...over.get(f.id) } : f)), tail = main.findIndex((f) => f.type === 'created'), added = more.filter((f) => !builtin.some((b) => b.id === f.id)), fields = tail < 0 ? [...main, ...added] : [...main.slice(0, tail), ...added, ...main.slice(tail)];
  const items = (test ? all.filter(test) : all).slice(); if (!given) items.sort(kind === 'event' ? (a, b) => (a.startAt < b.startAt ? -1 : 1) : ['task', 'habit', 'folder', 'sticky'].includes(kind) ? byOrder : (a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  const inProps = (f) => f.prop || f.id.startsWith('f_'), source = { id: cid || kind, kind, name: name || info.name, icon: info.icon, items, fields, readonly: !!readonly, show: show || def.show || null, valueOf: (o, f) => (inProps(f) ? o.props?.[f.id] : o[f.id]), owns: (o) => o.kind === kind };
  reader(source, fields); source.textKey = source;
  function writeOne(id, patch) { for (const [fid, v] of Object.entries(patch)) { const f = source.field(fid), o = store.peek(id); if (!f || !o || isReadonly(f)) continue; const value = f.main ? String(v ?? '') : normalize(f, v), bad = (f.unique || f.required || canRange(f)) && problemsOf(source, { [f.main ? 'title' : f.id]: value }, { id })[0]; if (bad) throw new Error(bad.text); if (f.apply) f.apply(o, value, {}); else store.update(id, f.write ? f.write(o, value) : inProps(f) ? { props: { ...o.props, [fid]: value } } : { [fid]: value }); } }
  const write = (changes) => { for (const [id, patch] of changes) writeOne(id, patch); };
  Object.assign(source, {
    set(ids, fid, value, o = {}) { ids = [].concat(ids); return store.tx(o.label || label(source, ids, fid), () => write(new Map(ids.map((id) => [id, { [fid]: value }]))), o); },
    setMany(list, o = {}) { return store.tx(o.label || `修改 ${list.length} 格`, () => write(grouped(list)), o); },
    create(values = {}, { label: text, after, before, more: rest, ...o } = {}) {
      return store.tx(text || `新增${info.name}`, () => { const { title = '', ...props } = values, own = typeof create === 'function' ? create(values) : create, base = { title: String(title ?? ''), ...own, ...rest }, last = items.reduce((n, x) => Math.max(n, x.order || 0), 0), made = store.create(kind, { order: last + GAP, ...(def.create ? def.create(base) : base) }); writeOne(made.id, props); if (after || before) for (const [id, order] of orderAt([...items, made], [made.id], { after, before })) store.update(id, { order }); return store.peek(made.id); }, o);
    },
    createMany(list, o = {}) { return store.tx(o.label || `新增 ${list.length} 筆`, () => list.map((v) => source.create(v, { more: o.more }))); },
    remove(ids) { ids = [].concat(ids); return store.remove(ids, { label: ids.length > 1 ? `刪除 ${ids.length} 筆` : `刪除「${titleOf(store.peek(ids[0]))}」` }); },
    duplicate(ids) { return store.tx('複製', () => [].concat(ids).map((id) => { const { id: _, createdAt, updatedAt, version, ...rest } = structuredClone(store.peek(id)); return store.create(kind, { ...rest, title: titleOf(rest) + '（副本）', pinned: false }); })); }
  });
  source.again = () => kindSource(kind, opt); source.move = mover(source, write); if (open) source.open = open; else if (!def.sheet) source.open = (item, how) => openObject(item, how === 'page' ? undefined : how);
  if (onFields) Object.assign(source, schemaApi({ id: source.id, own: () => more.filter((f) => f.id.startsWith('f_')), save: (list) => onFields([...more.filter((f) => !f.id.startsWith('f_')), ...list]), rows: () => source.items.map((o) => store.peek(o.id) || o), source: () => source }));
  if (cid) kindCache.set(cid, { deps, source }); return source;
}

// ---------- 新視圖的預設值 ----------
/** 照來源有哪些欄位挑好設定：看板用狀態分欄、圖庫找圖片當封面、日曆找日期。 */
export function defaultView(source, type = 'table', patch = {}) {
  const info = viewInfo(type), pick = (types) => { for (const t of types) { const f = source.fields.find((x) => x.type === t && !x.hidden); if (f) return f.id; } return null; };
  const v = { id: 'v_' + shortId(6), type, name: info.name, icon: null, sort: [], filter: { op: 'and', rules: [] }, group: null, opts: {} }, plain = source.fields.filter((f) => !f.main && !f.hidden && !['image', 'longtext', 'json', 'created', 'updated'].includes(f.type));
  if (type === 'board') v.group = pick(NEEDS.option.types); if (type === 'gallery' || type === 'masonry') v.cover = pick(['image']) || (source.kind === 'record' ? 'cover' : null);
  // 待辦有「打算哪天做」和「期限」：從開始排到期限；「完成時間」不能改，不能拿來當結束
  if (['calendar', 'timeline', 'gantt'].includes(type)) { const free = (id) => { const f = source.field(id); return f?.type === 'date' && !f.readonly; }; v.date = pick(['daterange', 'date', 'created']); if (source.field(v.date)?.type !== 'date') v.end = null; else if (free('start') && free('due')) { v.date = 'start'; v.end = 'due'; } else { const dates = source.fields.filter((f) => f.type === 'date' && !f.readonly), ends = (f) => !!f?.due || /結束|截止|期限|完成|到/.test(f?.name || ''); v.end = dates.find((f) => f.id !== v.date && ends(f))?.id || null; if (!v.end && ends(source.field(v.date))) { const from = dates.find((f) => f.id !== v.date && /開始|起|start/i.test(f.name)); if (from) { v.end = v.date; v.date = from.id; } } } }
  if (type === 'map') v.place = pick(['location']);
  if (type === 'form') v.show = (source.show ? source.show.map((x) => source.field(x)) : source.fields).filter((f) => f && canAsk(f)).map((f) => f.id);
  else if (source.show) v.show = source.show.filter((x) => source.field(x) && x !== v.group); else if (type !== 'table') v.show = plain.filter((f) => f.id !== v.group && f.id !== v.cover).slice(0, type === 'list' ? 4 : 3).map((f) => f.id);
  return { ...v, ...patch };
}
/** 這個視圖要顯示的欄位（照順序，不含標題）。沒有指定就是全部。 */
export const shownFields = (source, view) => { const by = source.field || ((id) => source.fields.find((f) => f.id === id)); return view?.show ? view.show.map(by).filter((f) => f && !f.main) : source.fields.filter((f) => !f.main && !f.hidden); };
export { typeInfo };
