// 電子發票：證明聯上的兩個 QR Code，和財政部平台下載的消費明細。都在這台裝置上讀，不連網。
import { validDate } from './checks.mjs';
import { readable } from './data.mjs';
import { store } from '../../core/store.mjs';
export {readInvoiceReport,readInvoiceFile,invoiceMaxBytes} from './invoice-file.mjs';

const roc = (s) => { const m = /^(\d{3})(\d\d)(\d\d)$/.exec(s); if (!m) return null; const d = `${+m[1] + 1911}-${m[2]}-${m[3]}`; return validDate(d)?d:null; };
const num = (s) => { const n = Number(String(s ?? '').replace(/[,\s$＄元]/g, '')); return Number.isFinite(n) ? n : null; };
const un64 = (s) => { try { return new TextDecoder().decode(Uint8Array.from(atob(s), (c) => c.charCodeAt(0))); } catch { return null; } };

// 左邊：字軌10 日期7 隨機碼4 銷售額8 總計8 買方8 賣方8 驗證24，再來是品項；右邊以 ** 開頭，接著左邊沒寫完的品項
export function isLeft(t) { return /^[A-Z]{2}\d{8}\d{7}\d{4}[0-9a-fA-F]{16}\d{16}/.test(t); }
export function readInvoiceQR(texts) {
  const left = texts.find(isLeft); if (!left) return null; const right = texts.find((t) => t.startsWith('**')), date = roc(left.slice(10, 17)), amount = parseInt(left.slice(29, 37), 16) || parseInt(left.slice(21, 29), 16); if (!date) return null;
  const rest = left.slice(77).replace(/^:/, '').split(':'), enc = rest[3], word = (s) => (enc === '2' ? un64(s) || s : s), cells = rest.slice(4); if(right){
    // 左碼以分隔符結束時，右碼的第一個欄位從空格接續，避免整組品項錯位。
    if(cells.at(-1)==='')cells.pop();
    cells.push(...right.slice(2).replace(/^:/, '').split(':'));
  }
  const items = [];
  for (let i = 0; i + 2 < cells.length && items.length < 80; i += 3) { const name = word(cells[i] || '').trim(), n = num(cells[i + 1]), price = num(cells[i + 2]); if (!name || n == null || price == null) continue; items.push({ name: name.slice(0, 40), n, amount: Math.round(n * price * 100) / 100 }); }
  return { invoice: left.slice(0, 10), date, amount, vat: left.slice(45, 53), buyer: left.slice(37, 45) === '00000000' ? null : left.slice(37, 45), items, more: Math.max(0, (+rest[2] || 0) - items.length) };
}

/** 統編對過的店名會記得，下次同一家直接帶出來 */
export const shopOfVat = (vat) => (vat && store.where('expense', (e) => e.vat === vat && e.shop && readable(e)).at(-1)?.shop) || '';
/** 發票 → 記帳用的一列。名稱用最貴的那一樣，不自己編 */
export function toRow(v, { guess, cur, shopFor=shopOfVat }) {
  const top = [...v.items].sort((a, b) => b.amount - a.amount)[0], shop = v.shop || shopFor(v.vat), title = top ? (v.items.length > 1 ? `${top.name} 等 ${v.items.length} 樣` : top.name) : shop || '發票';
  return { type: 'out', date: v.date, title: title.slice(0, 40), amount: v.amount, currency: cur, category: guess([shop, ...v.items.map((x) => x.name)].join(' ')) || guess(title), shop, vat: v.vat, invoice: v.invoice, ...(v.more && { more:v.more }), items: v.items };
}
