// 一句話和批次記帳共用欄位與核對條件，兩個入口對轉帳和退款的判斷要一致。
import * as L from './data.mjs';
import {paperFields} from './paper-bill.mjs';

export const put = (r, more) => L.save({ ...paperFields(r), type: r.type, date: r.date, title: r.title, amount: r.amount, currency: r.currency || L.base(), category: r.category || null, ...(r.rate>0&&r.rateTo===L.base()&&{rate:r.rate,rateTo:r.rateTo}), ...(r.bookId&&{bookId:r.bookId}), ...(r.projectId&&{projectId:r.projectId}), account: r.account || (r.type === 'move' ? null : L.useAcc()), to: r.to || null, ...(r.shop && { shop: r.shop }), ...(r.vat && { vat: r.vat }), ...(r.invoice && { invoice: r.invoice }), ...(r.items?.length && { items: r.items }), ...(r.receipt && { receipt: r.receipt }), ...(r.note && { note: r.note }), ...(r.tags?.length && { tags: r.tags }), ...(r.time && { time: r.time }), ...more });
export const different=r=>r.type==='move'&&[r.account,r.to].some(id=>L.accOf(id)?.currency!==(r.currency||L.base()));
export const needsReview=r=>!!r.refundOf||r.transferHint||different(r);
export const foreign=r=>r.type!=='move'&&r.currency&&r.currency!==L.base()&&!L.isPoint(r.currency);
