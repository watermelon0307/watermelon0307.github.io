// 資料來源 → 資料庫。第一次建一個新的；之後照第一欄的名稱對，換新值、補新的，不刪使用者的東西。
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { buildDatabase, rowsOf, addTexts, fieldBy, valueOf } from '../database/build.mjs';
import { collectionSource } from '../../views/index.mjs';

const asText = (v) => (v === null || v === undefined ? '' : v === true ? '是' : v === false ? '否' : String(v)), TYPE = { text: 'text', number: 'number', date: 'date', url: 'url', checkbox: 'check', select: 'select' };
export async function toDatabase(rec, part, { columns, rows }) {
  const [main, ...rest] = columns, list = rows.map((r, i) => ({ title: asText(r[main.id]) || `第 ${i + 1} 列`, ...Object.fromEntries(rest.map((c) => [c.name, asText(r[c.id])])) })), old = rec.links?.[part.id], had = old && store.peek(old);
  if (!had || had.deletedAt) { const col = buildDatabase({ name: rec.title === part.name ? rec.title : `${rec.title}・${part.name}`, icon: 'table-properties', title: main.name, desc: `從「${rec.title}」讀進來的`, fields: rest.map((c) => ({ name: c.name, type: TYPE[c.type] || 'text' })), views: [] }, { extra: list }); store.update(rec.id, { links: { ...rec.links, [part.id]: col.id } }, { undo: false }); return { id: col.id, text: `讀進 ${list.length} 筆` }; }
  const by = new Map(rowsOf(old).map((r) => [titleOf(r), r])), src = collectionSource(old), fresh = [], fields = rest.map((c) => [c.name, fieldBy(src, c.name)]).filter(([, f]) => f && !f.main); let changed = 0;
  store.tx(`更新「${titleOf(had)}」`, () => { for (const x of list) { const r = by.get(x.title); if (!r) { fresh.push(x); continue; } const props = { ...r.props }; let diff = false; for (const [name, f] of fields) { const v = valueOf(src, f, x[name]); if (!v.bad && JSON.stringify(v.value ?? null) !== JSON.stringify(r.props?.[f.id] ?? null) && x[name] !== '') { props[f.id] = v.value; diff = true; } } if (diff) { store.update(r.id, { props }); changed++; } } if (fresh.length) addTexts(src, fresh); });
  return { id: old, text: `更新 ${changed} 筆，新增 ${fresh.length} 筆` };
}
