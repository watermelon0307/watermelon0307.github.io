// 收據的資料：圖片留著原圖，讀出來的店名、日期、品項、總額給使用者核對，核對完變成一筆支出。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { blobs } from '../../core/blobs.mjs';
import { addDays, addMonths, dateOf, today } from '../../core/time.mjs';
import { change, record } from '../ledger/data.mjs';
import { guessCategory } from '../ledger/cats.mjs';

const when = (r) => r.date || dateOf(r.createdAt);
export const receipts = () => [...store.all('receipt', { archived: false })].sort((a, b) => when(b).localeCompare(when(a)) || b.createdAt.localeCompare(a.createdAt));
export const receiptOf = (id) => {
  const r = id && store.get(id);
  return r?.kind === 'receipt' && !r.deletedAt ? r : null;
};
export const fresh = (l = receipts()) => l.filter((r) => r.state === 'new');
/** 還在保固或還能退的，快到期的在前面 */
export const covered = (l = receipts(), t = today()) =>
  l
    .flatMap((r) =>
      [
        ['warranty', r.warrantyUntil],
        ['return', r.returnUntil]
      ]
        .filter(([, d]) => d && d >= t)
        .map(([what, date]) => ({ r, what, date }))
    )
    .sort((a, b) => a.date.localeCompare(b.date));
export const imageOf = (r) => r.files?.[0]?.id || null;

const looks = (f) => /^image\//.test(f.type || f.mime || '') || /\.(?:jpe?g|png|webp|heic|heif|gif|bmp)$/i.test(f.name || '');
export async function addReceipt(files, { source } = {}) {
  const kept = [];
  for (const f of files) {
    if (!looks(f)) throw new Error(`「${f.name || '這個檔案'}」不是圖片。拍一張照片，或選收據的截圖。`);
    kept.push(f.id ? f : { id: await blobs.put(f, { name: f.name || '收據.jpg' }), name: f.name || '收據.jpg', mime: f.type || 'image/jpeg', size: f.size || 0 });
  }
  return store.create(
    'receipt',
    { title: '還沒核對的收據', files: kept, state: 'new', date: null, total: null, currency: settings.peek('ledger.base', 'TWD'), items: [], shop: '' },
    { label: '放進收據箱', source }
  );
}
/** 沒有圖片、只有電子發票的 QR 文字 */
export const addInvoice = (inv, { source } = {}) =>
  store.create('receipt', { title: shopOf(inv) || `發票 ${inv.invoice}`, files: [], state: 'new', ...fields(inv) }, { label: '放進收據箱', source });
const shopOf = (x) => x.shop || (x.seller && settings.peek('receipts.sellers', {})?.[x.seller]) || '';
function fields(x) {
  const shop = shopOf(x),
    date = x.date && x.date <= addDays(today(), 1) ? x.date : null;
  return {
    shop,
    date,
    total: x.total ?? null,
    currency: x.currency || 'TWD',
    items: (x.items || []).slice(0, 200),
    invoice: x.invoice || '',
    seller: x.seller || '',
    category: guessCategory([shop, ...(x.items || []).slice(0, 5).map((i) => i.name)].join(' ')) || null,
    readBy: x.by || (x.invoice ? 'qr' : ''),
    text: String(x.text || '').slice(0, 4000), // 圖上的字留著，之後用任何一個字都找得到這張
    missing: x.missing || 0
  };
}
/** 把讀到的填進去。使用者已經填過的不蓋掉 */
export function fill(id, x) {
  const r = store.peek(id);
  if (!r) return null;
  const f = fields(x),
    p = {};
  for (const k of Object.keys(f)) if (r[k] == null || r[k] === '' || (Array.isArray(r[k]) && !r[k].length) || (k === 'currency' && r.total == null)) p[k] = f[k];
  const shop = p.shop || r.shop;
  if (shop) p.title = shop;
  return store.update(id, { ...p, readAt: today() }, { label: '讀出收據' });
}
export function edit(id, p, label = '改收據') {
  const r = store.peek(id),
    x = { ...p };
  if (p.shop !== undefined && (p.shop || r.shop)) {
    x.title = p.shop.trim() || '收據';
    if (r.seller && p.shop.trim()) settings.set('receipts.sellers', (o) => ({ ...o, [r.seller]: p.shop.trim().slice(0, 40) }));
    if (!r.category && p.shop) x.category = guessCategory(p.shop);
  }
  return store.tx(label, () => {
    const o = store.update(id, x, { label, merge: 'receipt:' + id }),
      e = r.expenseId && store.peek(r.expenseId);
    if (e && !e.deletedAt) {
      const m = {};
      if (p.total > 0 && !e.split) m.amount = p.total;
      if (p.date) m.date = p.date;
      if (p.shop) {
        m.shop = p.shop;
        if (e.title === r.shop) m.title = p.shop;
      }
      if (p.category) m.category = p.category;
      if (Object.keys(m).length) change(e.id, m);
    }
    return o;
  });
}
export const sumOf = (r) => Math.round((r.items || []).reduce((s, i) => s + (+i.price || 0), 0) * 100) / 100;
/** 核對好了：變成一筆支出，兩邊互相找得到 */
export function toExpense(id, { account } = {}) {
  const r = store.peek(id),
    old = r.expenseId && store.peek(r.expenseId);
  if (old && !old.deletedAt) return old;
  if (!(r.total > 0)) throw new Error('總額還沒填，填了才能記成支出');
  return store.tx(`記下「${r.shop || '收據'}」`, () => {
    const e = record({
      title: r.shop || r.items?.[0]?.name || '收據',
      shop: r.shop,
      type: 'out',
      amount: r.total,
      currency: r.currency,
      category: r.category || guessCategory(r.shop || '') || '其他',
      date: r.date || today(),
      account: account ?? r.account ?? null,
      receipt: id
    });
    store.update(id, { state: 'done', expenseId: e.id, date: r.date || today() });
    return e;
  });
}
export const keep = (id) => store.update(id, { state: 'done' }, { label: '收好了' });
export const TERMS = {
  warranty: [
    ['6 個月', (d) => addMonths(d, 6)],
    ['1 年', (d) => addMonths(d, 12)],
    ['2 年', (d) => addMonths(d, 24)],
    ['3 年', (d) => addMonths(d, 36)]
  ],
  return: [
    ['7 天', (d) => addDays(d, 7)],
    ['14 天', (d) => addDays(d, 14)],
    ['30 天', (d) => addDays(d, 30)]
  ]
};
