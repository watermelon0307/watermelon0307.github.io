// 芝芝與收件箱用的收據工具。
import { store } from '../../core/store.mjs';
import { money } from '../ledger/money.mjs';
import { addInvoice, addReceipt, fill, fresh, receipts, toExpense } from './data.mjs';
import { fromText, readReceipt } from './read.mjs';
import { readInvoice } from './einvoice.mjs';

const HOW = { qr: '從電子發票的 QR 讀到', text: '從圖上的字讀到', ai: '看圖讀到' };
export async function scan({ inbox, file, text, log }, ctx = {}) {
  const item = inbox && store.peek(inbox),
    pics = file ? [{ id: file, name: '收據.jpg', mime: 'image/jpeg', size: 0 }] : (item?.files || []).filter((f) => /^image\//.test(f.mime || '')),
    words = text || item?.content || '';
  let r, x;
  if (!pics.length && !words) {
    r = fresh()[0];
    if (!r) throw new Error('要讀哪一張？先把收據拍下來放進收據箱或收件箱');
  }
  if (!r && !pics.length) {
    x = readInvoice(words.split('\n')) || (await fromText(words));
    if (!x) throw new Error('這段文字裡看不出總額');
    r = addInvoice({ ...x, invoice: x.invoice || '' });
    fill(r.id, x);
  } else {
    r ||= await addReceipt(pics);
    x = item?.ocr ? await fromText(item.ocr) : null;
    if (!x?.total) x = await readReceipt(r.files[0].id, ctx);
    else x = { ...x, by: 'text', text: item.ocr };
    if (x.by !== 'none') fill(r.id, x);
  }
  r = store.peek(r.id);
  if (log && r.total > 0) {
    const e = toExpense(r.id);
    return {
      message: `${r.shop || '收據'} ${money(r.total, r.currency)}，記成支出了`,
      ids: [r.id, e.id],
      open: '#/receipts/' + r.id,
      data: { shop: r.shop, date: r.date, total: r.total, items: r.items }
    };
  }
  return {
    message:
      r.total > 0
        ? `${HOW[x.by] || '讀到'}：${r.shop || '店名看不出來'} ${money(r.total, r.currency)}${r.items?.length ? `，${r.items.length} 項` : ''}。核對一下再記成支出`
        : '收進收據箱了，但是金額讀不出來，打開填一下',
    ids: [r.id],
    open: '#/receipts/' + r.id,
    data: { shop: r.shop, date: r.date, total: r.total, items: r.items }
  };
}
export function list({ state }) {
  const l = receipts().filter((r) => !state || r.state === state);
  return {
    message: l.length ? `${l.length} 張收據${fresh(l).length ? `，${fresh(l).length} 張還沒核對` : ''}` : '收據箱是空的',
    data: l
      .slice(0, 50)
      .map((r) => ({
        id: r.id,
        shop: r.shop,
        date: r.date,
        total: r.total,
        currency: r.currency,
        state: r.state,
        warranty: r.warrantyUntil || null,
        return_by: r.returnUntil || null
      })),
    open: '#/receipts'
  };
}
