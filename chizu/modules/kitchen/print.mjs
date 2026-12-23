// 食譜與購物清單印成紙本
import { printHTML } from '../../fmt/print.mjs';
import { amount } from './recipe-text.mjs';
import { byAisle, wantList } from './data.mjs';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const printRecipe = (r, serves) => printHTML(`<h1>${esc(r.title)}</h1><p>${serves} 人份${r.minutes ? `・約 ${r.minutes} 分鐘` : ''}</p><h2>材料</h2><ul>${(r.items || []).map((i) => `<li>${esc(i.name)} ${esc(amount(i, serves / (r.serves || 1)))}</li>`).join('')}</ul><h2>作法</h2><ol>${(r.steps || []).map((s) => `<li>${esc(s)}</li>`).join('')}</ol>${r.note ? `<p>${esc(r.note)}</p>` : ''}`, r.title, { footer: false });
export const printWants = () => printHTML(`<h1>要買的</h1>${byAisle(wantList().open).map((g) => `<h2>${g.name}</h2><ul style="list-style:none;padding:0">${g.items.map((w) => `<li>□ ${esc(w.title)} ${esc(w.amount)}</li>`).join('')}</ul>`).join('')}`, '要買的', { footer: false });
