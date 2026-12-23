// 報價單的資料：新的一張長什麼樣子、單號怎麼編、照舊的再開一張。金額的算法在 money.mjs。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { today } from '../../core/time.mjs';
export { quoteTotals } from './money.mjs';

export const STATUS = [{ v: 'draft', label: '草稿', tone: 'gray' }, { v: 'sent', label: '已送出', tone: 'sea' }, { v: 'won', label: '成交', tone: 'matcha' }, { v: 'lost', label: '沒成', tone: 'cocoa' }];
export const TAX_MODES = [{ v: 'add', label: '外加' }, { v: 'included', label: '已含稅' }, { v: 'none', label: '不計稅' }];
const rowId = () => 'r' + Math.random().toString(36).slice(2, 8);
export const blankItem = (patch = {}) => ({ id: rowId(), name: '', note: '', qty: 1, unit: '式', price: '', ...patch });
/** 單號：Q 加日期加當天第幾張。改過的單號不會被蓋掉。 */
export function nextNo(date = today()) {
  const head = 'Q' + date.replace(/-/g, ''), used = store.all('quotation', { trash: true }).map((q) => q.no).filter((n) => n?.startsWith(head)).map((n) => Number(n.slice(head.length + 1)) || 0);
  return `${head}-${String(Math.max(0, ...used) + 1).padStart(2, '0')}`;
}
export const companyOf = () => settings.peek('calc.company', { name: '', taxId: '', contact: '', phone: '', email: '', address: '', logo: null });
export function quoteData(seed = {}) {
  const date = seed.date || today(), last = settings.peek('calc.quote.habits', {});
  return { title: '', no: nextNo(date), date, validDays: 14, currency: 'TWD', from: companyOf(), client: { name: '', contact: '', taxId: '', phone: '', email: '', address: '' }, discount: { kind: 'percent', value: 0 }, tax: { mode: 'add', rate: 5 }, terms: last.terms || '', pay: last.pay || '', tint: last.tint || '#d9a441', ...seed, status: 'draft', tpl: false, items: seed.items?.length ? seed.items.map((i) => blankItem(i)) : [blankItem()] };
}
export const newQuote = (seed) => store.create('quotation', quoteData(seed), { label: '新的報價單' });
/** 照這一張再開一張：客戶、品項都帶過去，單號和日期換新的 */
export function copyQuote(q, patch = {}) { const { id, createdAt, updatedAt, deletedAt, no, date, status, tpl, kind, ...rest } = q; return newQuote({ ...rest, items: q.items.map(({ id: old, ...i }) => i), ...patch }); }
export const quoteName = (q) => q.title || q.client?.name || q.items?.find((i) => i.name)?.name || '沒有標題的報價單';
