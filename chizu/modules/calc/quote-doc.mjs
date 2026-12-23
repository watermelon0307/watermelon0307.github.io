// 報價單的成品：A4 一頁（列印、PDF、畫面上的預覽都是同一份）與 Excel。
import { escapeHtml as esc } from '../../fmt/chars.mjs';
import { capitalMoney, money, plainMoney, digitsOf, quoteTotals } from './money.mjs';
import { mix, readable } from '../../core/color.mjs';

const dateText = (d) => (d ? d.replace(/-/g, '/') : '');
const lines = (t) => esc(t || '').replace(/\n/g, '<br>');
const contact = (p) => [p.contact, p.taxId && `統一編號 ${p.taxId}`, p.phone, p.email, p.address].filter(Boolean).map((x) => `<div>${esc(x)}</div>`).join('');
const CSS = (tint) => `
.q { font: 10.5pt/1.65 'PingFang TC','Noto Sans TC','Noto Sans CJK TC','Microsoft JhengHei',system-ui,sans-serif; color: #2f2a25; }
.q * { box-sizing: border-box; } .q h1, .q p, .q table { margin: 0; }
.q-top { display: flex; justify-content: space-between; gap: 24pt; align-items: flex-start; padding-bottom: 14pt; border-bottom: 2pt solid ${tint}; }
.q-top h1 { font-size: 24pt; line-height: 1.25; letter-spacing: 4pt; font-weight: 700; } .q-top small { display: block; margin-top: 2pt; font-size: 8.5pt; letter-spacing: 2pt; color: #8a8076; }
.q-from { text-align: right; font-size: 9pt; color: #5e554c; max-width: 62%; } .q-from b { display: block; font-size: 12.5pt; color: #2f2a25; } .q-from img { max-height: 40pt; max-width: 150pt; margin-bottom: 4pt; }
.q-info { display: flex; justify-content: space-between; gap: 24pt; margin: 16pt 0 18pt; font-size: 9.5pt; } .q-to { color: #5e554c; min-width: 0; } .q-to b { display: block; font-size: 13pt; color: #2f2a25; } .q-label { font-size: 8.5pt; color: ${readable(tint, '#ffffff')}; font-weight: 600; }
.q-meta { flex: none; border-collapse: collapse; } .q-meta th { font-weight: 400; color: #8a8076; text-align: left; padding: 1pt 14pt 1pt 0; } .q-meta td { text-align: right; font-variant-numeric: tabular-nums; padding: 1pt 0; } .q-meta tr, .q-meta td, .q-meta th { background: none; border: 0; }
.q-items { width: 100%; border-collapse: collapse; } .q-items th { font-size: 8.5pt; font-weight: 600; text-align: right; color: #5e554c; background: ${mix(tint, '#ffffff', .84)}; padding: 5pt 8pt; border: 0; white-space: nowrap; } .q-items th:first-child, .q-items td:first-child { text-align: left; }
.q-items td { padding: 8pt; text-align: right; vertical-align: top; border: 0; border-bottom: .6pt solid #e6e0d8; font-variant-numeric: tabular-nums; white-space: nowrap; background: none; } .q-items td:first-child { white-space: normal; overflow-wrap: anywhere; } .q-items td small { display: block; font-size: 8.5pt; color: #8a8076; line-height: 1.55; } .q-items tr { break-inside: avoid; }
.q .q-sum { margin: 10pt 0 0 auto; width: 52%; min-width: 220pt; border-collapse: collapse; break-inside: avoid; } .q-sum td { padding: 3pt 8pt; border: 0; background: none; } .q-sum td + td { text-align: right; font-variant-numeric: tabular-nums; } .q-sum .is-total td { padding-top: 8pt; border-top: 1.2pt solid ${tint}; font-size: 14pt; font-weight: 700; } .q-cap { text-align: right; font-size: 9pt; color: #5e554c; padding: 3pt 8pt 0; }
.q-more { display: flex; gap: 24pt; margin-top: 22pt; font-size: 9.5pt; break-inside: avoid; } .q-more > div { flex: 1; min-width: 0; overflow-wrap: anywhere; } .q-sign { display: flex; justify-content: flex-end; gap: 28pt; margin-top: 40pt; font-size: 9pt; color: #5e554c; break-inside: avoid; } .q-sign div { width: 150pt; padding-top: 5pt; border-top: .8pt solid #a59c92; }`;

export function quoteHTML(q, { logo = null } = {}) {
  const t = quoteTotals(q), tint = q.tint || '#d9a441', cash = (n) => plainMoney(n, q.currency), items = (q.items || []).map((i, k) => ({ ...i, total: t.lines[k] })).filter((i) => i.name || i.total);
  const row = (name, value, cls = '') => `<tr class="${cls}"><td>${name}</td><td>${value}</td></tr>`, percent = q.discount?.kind !== 'amount' && Number(q.discount?.value);
  return `<style>${CSS(tint)}</style><div class="q">
<div class="q-top"><div><h1>報價單</h1><small>QUOTATION</small></div><div class="q-from">${logo ? `<img src="${esc(logo)}" alt="">` : ''}<b>${esc(q.from?.name || '')}</b>${contact(q.from || {})}</div></div>
<div class="q-info"><div class="q-to"><span class="q-label">客戶</span><b>${esc(q.client?.name || '—')}</b>${contact(q.client || {})}</div>
<table class="q-meta">${q.title ? row('名稱', esc(q.title)).replace(/<td>/, '<th>').replace('</td>', '</th>') : ''}${[['單號', esc(q.no || '')], ['日期', dateText(q.date)], ['有效期限', t.until ? dateText(t.until) : '—'], ['幣別', q.currency === 'TWD' ? '新台幣' : esc(q.currency)]].map(([a, b]) => `<tr><th>${a}</th><td>${b}</td></tr>`).join('')}</table></div>
<table class="q-items"><thead><tr><th>項目</th><th>數量</th><th>單價</th><th>金額</th></tr></thead><tbody>${items.map((i) => `<tr><td>${esc(i.name || '—')}${i.note ? `<small>${lines(i.note)}</small>` : ''}</td><td>${esc(String(i.qty ?? ''))} ${esc(i.unit || '')}</td><td>${cash(i.price)}</td><td>${cash(i.total)}</td></tr>`).join('') || '<tr><td colspan="4" style="text-align:center;color:#8a8076">還沒有品項</td></tr>'}</tbody></table>
<table class="q-sum">${t.discount || q.tax?.mode === 'add' ? row('小計', cash(t.subtotal)) : ''}${t.discount ? row(`折扣${percent ? `（${percent}%）` : ''}`, '−' + cash(t.discount)) : ''}${q.tax?.mode === 'add' ? row(`稅（${Number(q.tax.rate) || 0}%）`, cash(t.tax)) : ''}${row('總計', money(t.total, q.currency), 'is-total')}</table>
${q.currency === 'TWD' && t.total > 0 ? `<p class="q-cap">新台幣 ${capitalMoney(t.total)}</p>` : ''}${q.tax?.mode === 'included' && t.tax ? `<p class="q-cap">含稅 ${cash(t.tax)}（${Number(q.tax.rate)}%）</p>` : ''}
${q.terms || q.pay ? `<div class="q-more">${q.terms ? `<div><span class="q-label">說明</span><p>${lines(q.terms)}</p></div>` : ''}${q.pay ? `<div><span class="q-label">付款方式</span><p>${lines(q.pay)}</p></div>` : ''}</div>` : ''}
<div class="q-sign"><div>客戶簽章</div><div>日期</div></div></div>`;
}
/** 列印用的整份網頁；不套筆記的樣式，印出來才會跟預覽一樣 */
export const quotePage = (q, opts) => `<!doctype html><html lang="zh-Hant-TW"><head><meta charset="utf-8"></head><body>${quoteHTML(q, opts)}</body></html>`;
export const PAGE = { paper: 'A4', margin: [18, 17, 16, 17] };
export const fileName = (q) => ['報價單', q.client?.name, q.no].filter(Boolean).join('_').replace(/[\\/:*?"<>|]/g, ' ');

/** Excel：金額用公式，拿到的人改數量就會跟著算。 */
export async function quoteBook(q) {
  const { Book } = await import('../../calc/sheet.mjs'), book = new Book(null), s = book.sheets[0], t = quoteTotals(q), put = (ref, v) => s.set(ref, v === '' || v === undefined || v === null ? '' : typeof v === 'string' && /^[=+\-@]/.test(v) ? "'" + v : v), num = digitsOf(q.currency) ? '#,##0.00' : '#,##0';
  book.renameSheet(0, '報價單');
  put('A1', '報價單'); s.format('A1', { b: true, size: 18 });
  [['公司', q.from?.name], ['客戶', q.client?.name], ['名稱', q.title], ['單號', q.no], ['日期', q.date], ['有效期限', t.until || '']].filter(([, v]) => v).forEach(([a, b], i) => { put(`A${i + 2}`, a); put(`B${i + 2}`, b); });
  const head = 9, items = (q.items || []).filter((i) => i.name || Number(i.price)), first = head + 1, end = head + Math.max(1, items.length);
  ['項目', '說明', '數量', '單位', '單價', '金額'].forEach((h, i) => put('ABCDEF'[i] + head, h)); s.format(`A${head}:F${head}`, { b: true, bg: '#FFF1C9' }); s.format(`C${head}:F${head}`, { align: 'right' });
  items.forEach((i, k) => { const r = first + k; put('A' + r, i.name); put('B' + r, i.note); put('C' + r, Number(i.qty) || 0); put('D' + r, i.unit); put('E' + r, Number(i.price) || 0); s.set('F' + r, `=C${r}*E${r}`); });
  let r = end + 1; const cell = {}, line = (key, name, formula) => { put('E' + r, name); s.set('F' + r, formula); cell[key] = 'F' + r; r++; };
  line('sub', '小計', `=SUM(F${first}:F${end})`);
  const digits = digitsOf(q.currency), rate = (Number(q.tax?.rate) || 0) / 100, off = Number(q.discount?.value) || 0;
  if (t.discount) line('off', '折扣', q.discount.kind === 'amount' ? `=-${off}` : `=-ROUND(${cell.sub}*${off / 100},${digits})`);
  const net = cell.off ? `(${cell.sub}+${cell.off})` : cell.sub;
  if (q.tax?.mode === 'add') line('tax', `稅 ${q.tax.rate}%`, `=ROUND(${net}*${rate},${digits})`);
  line('total', '總計', `=${net}${cell.tax ? '+' + cell.tax : ''}`); s.format(`E${r - 1}:F${r - 1}`, { b: true }); s.format(`E${first}:F${r - 1}`, { num });
  [q.terms && ['說明', q.terms], q.pay && ['付款方式', q.pay]].filter(Boolean).forEach(([a, b], i) => { put(`A${r + 1 + i}`, a); put(`B${r + 1 + i}`, b); });
  s.setWidth('A', 190); s.setWidth('B', 220); s.setWidth('C:D', 64); s.setWidth('E:F', 110);
  return book;
}
export async function quoteExcel(q) { const { toXLSX } = await import('../../calc/sheet.mjs'); return toXLSX(await quoteBook(q)); }
