// 把設計變成真正的資料庫；還有整個資料庫的備份、還原點、複製。
import { store } from '../../core/store.mjs';
import { db } from '../../core/db.mjs';
import { newId } from '../../core/id.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today, addDays, nowISO } from '../../core/time.mjs';
import { newField, newOption, uniqueName, TONES } from '../../views/fields.mjs';
import { collectionSource, defaultView } from '../../views/source.mjs';
import { viewInfo } from '../../views/registry.mjs';
import { resolveText } from '../../views/edit.mjs';
import { fromText } from '../../views/fields.mjs';
import { templateById } from './templates.mjs';

export const databases = () => store.all('collection').filter((c) => !c.system);
const STATUS_TONES = ['gray', 'cheese', 'sea', 'taro', 'strawberry'];
/** 選項名稱 → 選項。結尾的 * 是「算完成」。 */
export function optionsOf(names, type) { let i = 0; return (names || []).reduce((l, raw) => { const o = typeof raw === 'object' ? raw : { name: String(raw).replace(/\*$/, ''), done: /\*$/.test(raw) }; return [...l, o.id ? o : { ...newOption(o.name, l, o.color || (type === 'status' ? (o.done ? 'matcha' : STATUS_TONES[i++ % STATUS_TONES.length]) : TONES[(l.length * 1) % 7])), ...(o.done ? { done: true } : null) }]; }, []); }
const freshName = (name) => uniqueName(name.trim() || '新的資料庫', databases().map(titleOf));

/** 建立資料庫。rows：放範本的範例；extra：另外要放的資料 [{ 名稱, 欄位名: 文字 }]。回傳 collection。 */
export function buildDatabase(design, { rows = false, extra = [], sample = false } = {}) {
  return store.tx(`建立資料庫「${design.name}」`, () => {
    const col = store.create('collection', { title: freshName(design.name), icon: design.icon || 'database', desc: design.desc || '', titleName: design.title && design.title !== '名稱' ? design.title : null, fields: [], views: [], template: design.template || null, ...(sample ? { sample: true } : null) });
    const relations = [], fields = []; for (const f of design.fields) { const { to, options, name, type, ...rest } = f; if (type === 'relation') { relations.push([f, fields.length]); fields.push(null); continue; } fields.push(newField(type, { ...rest, name, ...(options?.length || type !== 'status' ? (options ? { options: optionsOf(options, type) } : null) : null) })); }
    store.update(col.id, { fields: fields.filter(Boolean) });
    for (const [f, at] of relations) { const made = collectionSource(col.id).addField({ type: 'relation', name: f.name, relation: targetOf(f, col) }, { after: fields[at - 1]?.id ?? (at ? undefined : null) }); fields[at] = made; }
    const src = collectionSource(col.id); store.update(col.id, { views: (design.views?.length ? design.views : [{ type: 'table' }]).map((v) => makeView(src, v)) });
    const t = rows && templateById(design.template), list = [...(t?.rows ? t.rows((k) => addDays(today(), k)).map(([title, v]) => ({ title, ...v })) : []), ...extra]; if (list.length) addTexts(collectionSource(col.id), list, { sample }); return store.peek(col.id);
  });
}
function targetOf(f, col) {
  const to = f.to || 'new:' + f.name; if (to === 'self') return { collectionId: col.id, many: true, two: true }; if (to.startsWith('kind:')) return { kind: to.slice(5), many: true }; if (store.peek(to)?.kind === 'collection') return { collectionId: to, many: true, two: true };
  const name = to.replace(/^new:/, ''), had = databases().find((c) => titleOf(c) === name && c.id !== col.id), made = had || store.create('collection', { title: freshName(name), icon: 'book-open', fields: [newField('image', { name: '圖片' }), newField('longtext', { name: '說明' })], views: [] }); if (!had) store.update(made.id, { views: [defaultView(collectionSource(made.id), 'table', { name: '全部' })] }); return { collectionId: made.id, many: true, two: true };
}
function makeView(source, v) {
  const id = (name) => source.fields.find((f) => f.name === name)?.id, d = defaultView(source, v.type), out = { ...d, name: v.name || viewInfo(v.type).name }; for (const k of ['group', 'cover', 'date', 'end', 'place']) if (v[k] && id(v[k])) out[k] = id(v[k]); if (v.show) out.show = v.show.map(id).filter(Boolean); if (v.sort) out.sort = v.sort.map(([f, dir]) => ({ field: id(f), dir })).filter((s) => s.field);
  out.opts = { ...v.opts, ...(v.by ? { by: v.by } : null), ...(v.stats ? { stats: Object.fromEntries(Object.entries(v.stats).map(([f, k]) => [id(f), k])) } : null) }; return out;
}
/** 用欄位名稱和文字新增：[{ title 或標題欄名, 欄位名: 值 }]。認不得的欄位回報在 unknown。 */
export function addTexts(source, list, { sample, label } = {}) {
  const unknown = new Set(), bad = []; let made = [];
  store.tx(label || `新增 ${list.length} 筆`, () => {
    const rows = list.map((r) => { const out = {}; for (const [k, v] of Object.entries(r)) { if (v === null || v === undefined || v === '') continue; const f = fieldBy(source.again(), k); if (!f) { unknown.add(k); continue; } if (f.main) { out.title = String(v); continue; } const x = valueOf(source.again(), f, v); if (x.bad) bad.push(`${f.name}：${v}`); else out[f.id] = x.value; } return out; });
    made = source.again().createMany(rows, { label, more: sample ? { sample: true } : undefined });
  });
  return { ids: made.map((o) => o.id), unknown: [...unknown], bad };
}
export const fieldBy = (source, name) => { const k = String(name).trim().toLowerCase(); if (['title', '名稱', '標題', 'name'].includes(k) && !source.fields.some((f) => !f.main && f.name.toLowerCase() === k)) return source.fields[0]; return source.fields.find((f) => f.id === name || f.name.toLowerCase() === k); };
/** 模型或人給的值 → 欄位值：文字照打字的規則讀，已經是對的型別就直接用。 */
export function valueOf(source, f, v) { if (typeof v === 'string') return resolveText(source, f, v); if (Array.isArray(v) && ['multi', 'tags', 'person', 'relation'].includes(f.type)) return resolveText(source, f, v.join('、')); if (typeof v === 'boolean') return { value: f.type === 'check' ? v : v ? '是' : '否' }; if (typeof v === 'number') return fromText(f, String(v)).bad ? { bad: true } : fromText(f, String(v)); return { value: v }; }

// ---------- 備份、還原點、複製 ----------
const KEEP = ['title', 'icon', 'cover', 'color', 'props', 'blocks', 'tags', 'order', 'pinned', 'createdAt'];
export const rowsOf = (id) => store.all('record').filter((r) => r.collectionId === id).sort((a, b) => (a.order || 0) - (b.order || 0));
/** 整個資料庫 → 可以存成檔案的樣子。附件存在這台裝置，檔案裡只留名稱。 */
export function dumpDatabase(id) { const c = store.peek(id); return { chizu: 'database', v: 1, at: nowISO(), name: titleOf(c), icon: c.icon, desc: c.desc, titleName: c.titleName, fields: c.fields, views: c.views, self: id, records: rowsOf(id).map((r) => ({ id: r.id, ...Object.fromEntries(KEEP.filter((k) => r[k] !== undefined && r[k] !== null).map((k) => [k, r[k]])) })) }; }
const remap = (dump, colId, ids) => { const rel = new Set((dump.fields || []).filter((f) => f.type === 'relation' && f.relation?.collectionId === dump.self).map((f) => f.id)), fields = (dump.fields || []).map((f) => (f.type !== 'relation' ? f : rel.has(f.id) ? { ...f, relation: { ...f.relation, collectionId: colId } } : { ...f, relation: { ...f.relation, back: null } })); return { fields, props: (p = {}) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, rel.has(k) && Array.isArray(v) ? v.map((x) => ids.get(x)).filter(Boolean) : v])) }; };
/** 從備份檔建一個新的資料庫 */
export function restoreDatabase(dump, { name } = {}) {
  if (dump?.chizu !== 'database' || !Array.isArray(dump.fields) || !Array.isArray(dump.records)) throw new Error('這不是資料庫的備份檔。');
  return store.tx(`放回資料庫「${dump.name}」`, () => { const id = newId('collection'), ids = new Map(dump.records.map((r) => [r.id, newId('record')])), m = remap(dump, id, ids); store.create('collection', { id, title: freshName(name || dump.name || '資料庫'), icon: dump.icon || 'database', desc: dump.desc || '', titleName: dump.titleName || null, fields: m.fields, views: dump.views || [] }); dump.records.forEach((r, i) => { const { id: old, ...rest } = r; store.create('record', { ...rest, id: ids.get(old), collectionId: id, order: r.order ?? (i + 1) * 1024, props: m.props(r.props) }); }); return store.peek(id); });
}
export const copyDatabase = (id, withRows) => { const d = dumpDatabase(id); return restoreDatabase({ ...d, records: withRows ? d.records : [] }, { name: d.name + '（副本）' }); };
const pointKey = (id) => id + ':full';
export async function savePoint(id, label = '') { const d = dumpDatabase(id); await db.addVersion({ obj: pointKey(id), at: nowISO(), reason: 'manual', label, version: d.records.length, data: d }); return d.records.length; }
export const pointsOf = async (id) => (await db.versionsOf(pointKey(id))).sort((a, b) => (a.at < b.at ? 1 : -1));
/** 回到還原點：欄位、視圖、每一筆都換回當時的樣子（一步可復原）。 */
export function backToPoint(id, point) {
  const d = point.data; return store.tx(`回到 ${point.label || '還原點'}`, () => { store.update(id, { title: d.name, icon: d.icon, titleName: d.titleName || null, fields: d.fields, views: d.views }); const then = new Map(d.records.map((r) => [r.id, r])), now = rowsOf(id), gone = now.filter((r) => !then.has(r.id)); if (gone.length) store.remove(gone.map((r) => r.id)); for (const r of d.records) { const cur = store.peek(r.id), { id: rid, createdAt, ...data } = r; if (cur?.deletedAt) store.restore(rid); if (store.peek(rid)) store.update(rid, { cover: null, blocks: null, tags: [], ...data, collectionId: id }); else store.create('record', { ...r, collectionId: id }); } });
}
