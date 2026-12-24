// 筆記裡的試算表區塊離開芝芝時（匯出、分享、列印、快照）：書名，接著那一張工作表當下的內容。
import { store } from '../../core/store.mjs';
import { openBook } from './model.mjs';

const card = (content) => [{ type: 'callout', tone: 'note', content }];
/** 第 from 到 to 之間沒有藏起來的，最多 max 個 */
const span = (from, to, hidden, max) => { const l = []; for (let i = from; i <= to && l.length < max; i++) if (!hidden(i)) l.push(i); return l; };

export function stillSheet(b, most = 200) {
  const o = b.to && store.peek(b.to); if (!b.to) return []; if (!o || o.deletedAt) return card('這本試算表已經刪掉了。'); if (store.veiled(o)) return card('（看不到的內容）');
  const book = openBook(o), s = book.sheets.find((x) => x.name === b.tab) || book.sheets.find((x) => !x.hidden) || book.sheets[0], box = s.bounds(), head = card(`試算表「${o.title || '未命名'}」${book.sheets.length > 1 ? `・${s.name}` : ''}`); if (!box) return head;
  const cols = span(box.c1, box.c2, (c) => s.hiddenCols.has(c), 12), rows = span(box.r1, box.r2, (r) => s.isHidden(r), most);
  return [...head, { type: 'table', header: true, align: [], widths: [], rows: rows.map((r) => cols.map((c) => String(s.textAt(r, c) ?? ''))) }, ...(box.r2 - box.r1 + 1 > most ? [{ type: 'paragraph', content: '後面還有，在試算表裡看。' }] : [])];
}
