// 手上的試算表或資料庫 → 一份表格檔。都是抄一份現在的內容，不會動到原本的。
import { titleOf } from '../../core/registry.mjs';
import { mainBlock } from './engine/frame.mjs';

export async function fileOf(o) {
  const { toDelimited } = await import('../../calc/csv.mjs'), rows = await (o.kind === 'sheet' ? fromSheet(o) : fromCollection(o)), name = titleOf(o); if (!rows.length) throw new Error(`「${name}」裡面還沒有資料。`);
  return new File([toDelimited(rows)], `${name}.csv`, { type: 'text/csv' });
}
/** 內容最多的那張工作表，裡面最大的那一塊 */
async function fromSheet(o) { const { openBook } = await import('../sheet/model.mjs'), book = openBook(o); book.recalc(); const blocks = book.sheets.filter((s) => !s.hidden && s.bounds()).map((s) => mainBlock(s.texts(s.bounds())).rows); return blocks.sort((a, b) => b.length * (b[0]?.length || 0) - a.length * (a[0]?.length || 0))[0] || []; }
async function fromCollection(o) { const [{ collectionSource }, { tableOf }] = await Promise.all([import('../../views/source.mjs'), import('../../views/io.mjs')]), { fields, rows } = tableOf(collectionSource(o.id), { type: 'table' }, { all: true }); return rows.length ? [fields.map((f) => f.name), ...rows] : []; }
