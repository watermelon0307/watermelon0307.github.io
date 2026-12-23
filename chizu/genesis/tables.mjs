// 記憶體裡的資料表：測試、預覽、還沒安裝的應用用這個，完全不碰使用者的資料。
// 長得跟 views/ 的 collectionSource 一樣（items fields get set create remove…），元件不用知道資料在哪裡。
import { signal } from '../core/lib.mjs';
import { store } from '../core/store.mjs';
import { titleOf } from '../core/registry.mjs';
import { shortId } from '../core/id.mjs';
import { nowISO, today, addDays } from '../core/time.mjs';
import { normalize, isEmpty, isReadonly, isDone, toText } from '../views/fields.mjs';
const head = (d) => ({ id: 'title', name: d.titleName || '名稱', type: 'text', main: true, ...(d.titleUnique ? { unique: true } : null) });
import { computeField } from '../views/compute.mjs';
import { problemsOf } from '../views/rules.mjs';
import { list } from './spec.mjs';
import { toField } from './scope.mjs';

const RELATED = (id) => { const o = store.peek(id); return o && !o.deletedAt ? o : null; };
export class MemoryDB {
  /** rows：{ 資料表代號: [一筆…] }；沒給就用規格裡的 rows */
  constructor(spec, { rows = {}, kindSource, onChange } = {}) {
    this.t = new Map(); this.kindSource = kindSource; this.onChange = onChange;
    for (const t of spec.tables) if (!t.kind) this.t.set(t.id, { def: t, fields: [head(t), ...t.fields], rows: signal([]), cache: null });
    for (const [id, t] of this.t) t.rows.value = list(rows[id] || t.def.rows).map((r, i) => this.#row(t, r, i)); for (const [id, t] of this.t) this.#link(id, t);
  }
  has(id) { return this.t.has(id); }
  /** 規格改了：欄位換新的，資料留著 */
  update(spec) { for (const d of spec.tables) { if (d.kind) continue; const t = this.t.get(d.id); if (!t) this.t.set(d.id, { def: d, fields: [head(d), ...d.fields], rows: signal(list(d.rows).map((r, i) => this.#row({ def: d, fields: [{ id: 'title', main: true }, ...d.fields] }, r, i))), cache: null }); else if (t.def !== d) { t.def = d; t.fields = [head(d), ...d.fields]; t.cache = null; } } }
  #row(t, r, i) {
    const now = nowISO(), props = {}; for (const f of t.fields) { if (f.main) continue; const raw = r[f.id] ?? r[f.name]; if (raw === undefined || raw === null) { if (f.def !== undefined && f.def !== null) props[f.id] = f.def === 'today' ? today() : f.def; else if (f.type === 'status' && f.options?.[0]) props[f.id] = f.options[0].id; else if (f.type === 'autonumber') props[f.id] = i + 1; continue; } props[f.id] = f.type === 'relation' ? list(raw) : safe(() => toField({ name: '', idOf: () => null }, f, raw), null); }
    return { id: r.id || `mem_${t.def.id}_${shortId(5)}`, kind: 'record', title: String(r.title ?? r.name ?? r[t.fields[0]?.name] ?? ''), props, order: (i + 1) * 1024, createdAt: r.createdAt || now, updatedAt: now, links: [], tags: [] };
  }
  // 範例資料的關聯寫的是標題，換成那一筆的代號
  #link(id, t) { const rel = t.fields.filter((f) => f.type === 'relation' && f.relation?.table); if (!rel.length) return; t.rows.value = t.rows.value.map((r) => { const props = { ...r.props }; for (const f of rel) { const other = this.t.get(f.relation.table)?.rows.peek() || []; props[f.id] = list(props[f.id]).map((x) => other.find((o) => o.id === x || o.title === x)?.id).filter(Boolean); } return { ...r, props }; }); }
  find(id) { for (const t of this.t.values()) { const o = t.rows.value.find((r) => r.id === id); if (o) return o; } return null; }
  source(id) { const t = this.t.get(id); if (!t) return null; const rows = t.rows.value; if (t.cache && t.cache.items === rows && t.cache.fields === t.fields) return t.cache; return (t.cache = build(this, id, t, rows)); }
  write(id, rows, change) { this.t.get(id).rows.value = rows; if (change) this.onChange?.({ table: id, ...change }); }
}
const safe = (fn, or) => { try { return fn(); } catch { return or; } };

function build(db, id, t, rows) {
  const byId = new Map(t.fields.map((f) => [f.id, f])), now = () => db.source(id), cur = () => t.rows.peek();
  const s = { id, kind: 'record', name: t.def.name, icon: t.def.icon || 'database', items: rows, fields: t.fields, readonly: false, memory: true, collection: { id, kind: 'collection', title: t.def.name, fields: t.fields.slice(1), views: [] }, views: [], show: null, textKey: {}, again: now, editable: () => false, setViews() {} };
  s.field = (fid) => byId.get(fid); s.valueOf = (o, f) => o.props?.[f.id]; s.item = (rid) => rows.find((r) => r.id === rid) || null; s.owns = (o) => rows.includes(o);
  s.get = (item, fid) => { const f = byId.get(fid); if (!f || !item) return undefined; if (f.main) return item.title || null; if (f.type === 'created') return item.createdAt; if (f.type === 'updated') return item.updatedAt; if (f.type === 'formula' || f.type === 'rollup') return computeField(s, item, f); return normalize(f, item.props?.[fid]); };
  s.familyOf = (f) => { for (const it of rows.slice(0, 30)) { const v = s.get(it, f.id); if (isEmpty(v)) continue; return typeof v === 'number' ? 'number' : typeof v === 'boolean' ? 'check' : /^\d{4}-\d{2}-\d{2}/.test(v) ? 'date' : 'text'; } return 'text'; };
  s.text = (item, fid) => { const f = byId.get(fid); return f ? toText(f, s.get(item, fid), s) : ''; }; s.nameOf = (rid) => { const o = db.find(rid) || RELATED(rid); return o ? titleOf(o) : null; };
  s.related = (f) => (f.relation?.table ? db.source(f.relation.table) : f.relation?.kind ? db.kindSource?.(f.relation.kind) || null : null); s.people = () => store.all('person').map((p) => ({ id: p.id, name: titleOf(p) }));
  s.idOf = (name, f) => { const n = String(name).trim().toLowerCase(), hit = (o) => o.id === name || titleOf(o).toLowerCase() === n; return (f?.type === 'person' ? store.all('person').find(hit) : s.related(f)?.items.find(hit))?.id || null; };
  const state = t.fields.find((f) => f.type === 'status' && f.options?.some((o) => o.done)); s.stateField = state || null; s.done = (item) => !!state && !!item && isDone(state, s.get(item, state.id));
  s.open = (item) => import('../views/form.mjs').then((m) => m.openRecord(s, item)); s.menu = (item) => [{ label: '刪除', icon: 'trash-2', danger: true, run: () => now().remove(item.id) }];
  // 同一批裡彼此重複也要抓到，所以邊寫邊放進 fresh
  let fresh = []; const check = (o, values, whole) => { const bad = problemsOf({ fields: t.fields, items: [...cur().filter((x) => !fresh.some((y) => y.id === x.id)), ...fresh], get: s.get }, values, { id: o.id, whole })[0]; if (bad) throw new Error(bad.text); };
  const put = (o, patch, whole) => { const props = { ...o.props }, next = { ...o, updatedAt: nowISO() }, given = {}; for (const [fid, v] of Object.entries(patch)) { const f = byId.get(fid); if (!f || isReadonly(f)) continue; if (f.main) { next.title = given.title = String(v ?? ''); continue; } const x = f.type === 'relation' && f.relation?.many === false ? list(v).slice(-1) : normalize(f, v); if (!isEmpty(x) || !isEmpty(props[fid])) given[fid] = x; if (isEmpty(x)) delete props[fid]; else props[fid] = x; } check(o, whole ? { title: next.title, ...props } : given, whole); const done = { ...next, props }; fresh.push(done); return done; };
  const change = (map) => { fresh = []; const before = [], after = []; const next = cur().map((o) => { if (!map.has(o.id)) return o; const n = put(o, map.get(o.id)); before.push(o); after.push(n); return n; }); db.write(id, next); after.forEach((item, i) => db.onChange?.({ table: id, on: 'updated', item, before: before[i] })); };
  s.set = (ids, fid, value) => change(new Map(list(ids).map((x) => [x, { [fid]: value }]))); s.setMany = (l) => { const m = new Map(); for (const { id: rid, field, value } of l) m.set(rid, { ...m.get(rid), [field]: value }); change(m); };
  s.create = (values, o) => s.createMany([values || {}], o)[0]; s.createMany = (l, { strict } = {}) => { fresh = []; const made = l.map((v, i) => { const auto = {}; for (const f of t.fields) if (f.type === 'autonumber') auto[f.id] = cur().reduce((n, r) => Math.max(n, +r.props?.[f.id] || 0), 0) + 1 + i; const o = db_row(db, t, i, auto); return put(o, v, strict); }); db.write(id, [...cur(), ...made]); made.forEach((item) => db.onChange?.({ table: id, on: 'created', item })); return made; };
  s.remove = (ids) => { const gone = new Set(list(ids)), hit = cur().filter((o) => gone.has(o.id)); db.write(id, cur().filter((o) => !gone.has(o.id))); hit.forEach((item) => db.onChange?.({ table: id, on: 'deleted', item })); };
  s.duplicate = (ids) => s.createMany(cur().filter((o) => list(ids).includes(o.id)).map((o) => ({ title: o.title + '（副本）', ...o.props }))); s.move = (ids, { before, after, values } = {}) => { ids = list(ids); if (values) change(new Map(ids.map((x) => [x, values]))); const all = cur(), picked = all.filter((o) => ids.includes(o.id)), rest = all.filter((o) => !ids.includes(o.id)), at = before ? rest.findIndex((o) => o.id === before) : after ? rest.findIndex((o) => o.id === after) + 1 : rest.length; db.write(id, [...rest.slice(0, at), ...picked, ...rest.slice(at)]); };
  return s;
}
const db_row = (db, t, i, auto) => { const now = nowISO(), props = { ...auto }; for (const f of t.fields) if (f.def !== undefined && f.def !== null) props[f.id] = f.def === 'today' ? today() : f.def; else if (f.type === 'status' && f.options?.[0]) props[f.id] = f.options[0].id; return { id: `mem_${t.def.id}_${shortId(6)}`, kind: 'record', title: '', props, order: 0, createdAt: now, updatedAt: now, links: [], tags: [] }; };

// ---------- 假資料 ----------
const WORDS = ['星空故事', '海邊的早晨', '慢慢來', '第十二封信', '森林木屋', '起司與麵包', '很長的名字用來看看畫面會不會被擠壞掉的那一種標題', '回家的路', '小島', '下雨天', '晚安', '舊相機'], PEOPLE = ['林小滿', '陳安', '王以寧', '張棠'], LINES = ['還不錯，值得再看一次。', '等有空的時候慢慢看。', '朋友推薦的，先記下來。'];
/** 照欄位型別做出看起來合理的一筆；第 i 筆永遠一樣，測試才重現得了 */
export function fakeRow(table, i, db) {
  const pick = (l) => l[(i * 7 + 3) % l.length], row = { title: WORDS[i % WORDS.length] + (i >= WORDS.length ? ` ${Math.floor(i / WORDS.length) + 1}` : '') };
  for (const f of table.fields || []) { const n = (i * 13 + f.id.length * 5) % 97; row[f.id] = { text: /作者|作家|導演|人|誰/.test(f.name) ? pick(PEOPLE) : pick(WORDS.slice(0, 6)), longtext: pick(LINES), number: n, currency: (n + 1) * 30, percent: n, rating: (n % (f.max || 5)) + 1, progress: n, vote: n % 20, duration: 25 + n, check: n % 2 === 0, select: f.options?.[n % f.options.length]?.name, status: f.options?.[n % (f.options?.length || 1)]?.name, multi: f.options?.slice(0, 1 + (n % 2)).map((o) => o.name), tags: [pick(['日常', '收藏', '慢慢看'])], date: addDays(today(), (n % 40) - 20), daterange: { start: addDays(today(), (n % 20) - 10), end: addDays(today(), (n % 20) - 7) }, time: `${String(8 + (n % 12)).padStart(2, '0')}:30`, url: 'https://example.com', email: 'hi@example.com', phone: '0912 345 678', color: ['#FFD66B', '#B8B0DF', '#B5CC95'][n % 3], location: [{ name: '台北', lat: 25.03, lng: 121.56 }, { name: '東京', lat: 35.68, lng: 139.69 }, { name: '巴黎', lat: 48.86, lng: 2.35 }][n % 3], relation: db && f.relation?.table ? db[f.relation.table]?.slice(n % 3, (n % 3) + 1).map((r) => r.title) : undefined }[f.type]; if (row[f.id] === undefined) delete row[f.id]; }
  return row;
}
export function fakeRows(spec, n = 8) { const out = {}; for (const t of spec.tables) if (!t.kind) out[t.id] = Array.from({ length: n }, (_, i) => fakeRow(t, i)); for (const t of spec.tables) if (!t.kind) out[t.id] = out[t.id].map((r, i) => ({ ...r, ...Object.fromEntries((t.fields || []).filter((f) => f.type === 'relation' && f.relation?.table && out[f.relation.table]?.length).map((f) => [f.id, [out[f.relation.table][i % out[f.relation.table].length].title]])) })); return out; }
