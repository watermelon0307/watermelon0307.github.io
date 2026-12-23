// 改欄位：新增、改名、換型別、複製、刪除、排順序。資料庫的欄位和專案替待辦加的自訂欄位都走這裡。
// own()＝目前的自訂欄位、save(欄位清單)＝存回去、rows()＝所有的筆（值在 props[欄位id]）、source()＝目前的來源。
import { store } from '../core/store.mjs';
import { newField, uniqueName, convertColumn, isComputed, typeInfo } from './fields.mjs';
import { renameInFormula } from './compute.mjs';

const many = (v) => (v === null || v === undefined || v === '' ? [] : [].concat(v));
const put = (list, item, at) => { const l = list.slice(); l.splice(at < 0 ? l.length : at, 0, item); return l; };

export function schemaApi({ id, own, save, rows, source }) {
  const all = () => source().fields, find = (fid) => own().find((f) => f.id === fid), names = (skip) => all().filter((f) => f.id !== skip).map((f) => f.name);
  const swap = (fid, next) => save(own().map((f) => (f.id === fid ? next : f)));
  const setProp = (o, fid, v) => { const props = { ...o.props }; if (v === null || v === undefined || v === false || v === '' || (Array.isArray(v) && !v.length)) delete props[fid]; else props[fid] = v; return store.update(o.id, { props }); };
  // 雙向關聯：對面的資料庫也長出一欄，兩邊互相知道是哪一欄
  function pair(f) {
    const { two, backName, ...relation } = f.relation || {}; if (!two || relation.back || !relation.collectionId) return { ...f, relation };
    if (relation.collectionId === id && !backName) return { ...f, relation: { ...relation, back: f.id } };                    // 同一個資料庫、同一欄：朋友、相關這種互相的關係
    const target = store.peek(relation.collectionId), me = store.peek(id), back = newField('relation', { name: uniqueName(backName || me?.title || '關聯', [...(target.fields || []).map((x) => x.name), relation.collectionId === id ? f.name : '']), relation: { collectionId: id, many: true, back: f.id } });
    if (relation.collectionId === id) return [{ ...f, relation: { ...relation, back: back.id } }, back];
    store.update(target.id, { fields: [...(target.fields || []), back] }); return { ...f, relation: { ...relation, back: back.id } };
  }
  function unpair(f) { const r = f.relation; if (!r?.back || !r.collectionId || r.collectionId === id) return; const t = store.peek(r.collectionId); if (t) store.update(t.id, { fields: t.fields.map((x) => (x.id === r.back ? { ...x, relation: { ...x.relation, back: null } } : x)) }); }
  return {
    editable: (f) => !!f && !!find(f.id),
    addField(def, { after, label } = {}) {
      return store.tx(label || '新增欄位', () => { const f = newField(def.type || 'text', { ...def, name: uniqueName((def.name || typeInfo(def.type).name).trim(), names()) }), made = [].concat(f.type === 'relation' ? pair(f) : f); const at = after ? own().findIndex((x) => x.id === after) + 1 : after === null ? 0 : -1; let list = own(); made.forEach((x, i) => { list = put(list, x, at < 0 ? -1 : at + i); }); save(list); if (f.type === 'autonumber') number(f); return made[0]; });
    },
    // 只改設定，不換型別。改名會一起改公式；拿掉的選項從資料裡清掉
    updateField(fid, patch, { label, merge } = {}) {
      const f = find(fid); if (!f) return null;
      return store.tx(label || '修改欄位', () => {
        let next = { ...f, ...patch }; if (patch.name !== undefined) next.name = uniqueName(patch.name.trim() || f.name, names(fid)); if (patch.relation && next.relation?.two) next = [].concat(pair(next))[0];
        let list = own().map((x) => (x.id === fid ? next : x)); if (next.name !== f.name) list = list.map((x) => (x.type === 'formula' && x.id !== fid ? { ...x, formula: renameInFormula(x.formula, f.name, next.name) } : x)); save(list);
        if (patch.options && f.options) { const left = new Set(patch.options.map((o) => o.id)), gone = f.options.map((o) => o.id).filter((x) => !left.has(x)); if (gone.length) for (const r of rows()) { const v = r.props?.[fid]; if (many(v).some((x) => gone.includes(x))) setProp(r, fid, Array.isArray(v) ? v.filter((x) => !gone.includes(x)) : null); } }
        return next;
      }, { merge });
    },
    /** 換型別之前先看會變成什麼：{ field, lost, total, samples:[{ before, after }] }。 */
    previewType(fid, def) { const s = source(), f = s.fields.find((x) => x.id === fid), list = rows(), values = list.map((r) => s.get(r, fid)), r = convertColumn(f, newField(def.type, { ...def, id: fid, name: def.name || f.name }), values, s); return { ...r, from: f, total: values.length }; },
    changeType(fid, def) {
      const s = source(), f = s.fields.find((x) => x.id === fid), list = rows();
      return store.tx(`「${f.name}」改成${typeInfo(def.type).name}`, () => {
        const blank = { id: fid, name: def.name || f.name, desc: f.desc, required: f.required }; let next = newField(def.type, { ...blank, ...def }); if (next.type === 'relation') { const p = [].concat(pair(next)); next = p[0]; if (p[1]) save([...own(), p[1]]); } unpair(f);
        if (isComputed(next)) { swap(fid, next); if (next.type === 'autonumber') number(next); return next; }
        const r = convertColumn(f, next, list.map((x) => s.get(x, fid)), s); swap(fid, r.field); list.forEach((x, i) => setProp(store.peek(x.id), fid, r.values[i])); return r.field;
      });
    },
    dropField(fid) { const f = find(fid); if (!f) return null; return store.tx(`刪除欄位「${f.name}」`, () => { unpair(f); save(own().filter((x) => x.id !== fid)); return f; }); },
    copyField(fid) {
      const s = source(), f = find(fid); if (!f) return null;
      return store.tx('複製欄位', () => { const { id: _, ...rest } = structuredClone(f); if (rest.relation) delete rest.relation.back; const c = newField(f.type, { ...rest, name: uniqueName(f.name, names()) }); save(put(own(), c, own().findIndex((x) => x.id === fid) + 1)); if (f.type === 'autonumber') number(c); else if (!isComputed(c)) for (const r of rows()) { const v = s.get(r, fid); if (r.props?.[fid] !== undefined) setProp(store.peek(r.id), c.id, v); } return c; });
    },
    moveField(fid, { before, after } = {}) { const f = find(fid); if (!f) return; const rest = own().filter((x) => x.id !== fid), at = before ? rest.findIndex((x) => x.id === before) : after ? rest.findIndex((x) => x.id === after) + 1 : after === null ? 0 : -1; save(put(rest, f, at), '調整欄位順序'); }
  };
  // 編號照建立的先後給；之後新增的接著往下
  function number(f) { const list = [...rows()].sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1)); list.forEach((r, i) => setProp(store.peek(r.id), f.id, i + 1)); save(own().map((x) => (x.id === f.id ? { ...x, next: list.length + 1 } : x))); }
}
