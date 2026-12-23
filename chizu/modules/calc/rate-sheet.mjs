// 填匯率：一種貨幣一列，「1 美金 = 32.1 元」。
import { html, useState } from '../../core/lib.mjs';
import { Btn, sheet, confirm, toast } from '../../core/ui.mjs';
import { CURRENCIES } from '../../calc/units.mjs';
import { settings } from '../../core/settings.mjs';
import { rateBook, rateNote, setRate, updateRates } from './rates.mjs';
import { Num } from './parts.mjs';

function RateForm() {
  const book = rateBook(), [busy, setBusy] = useState(false);
  const update = async () => { setBusy(true); try { await updateRates({ confirm, toast }); } finally { setBusy(false); } };
  const put = (code, v) => { if (v === '') settings.set('calc.rates', (b) => { const values = { ...b?.values }; delete values[code]; return { ...b, values }; }); else if (v > 0) setRate(code, v); };
  return html`<div class="calc-rates"><div class="calc-rates-h"><span>${rateNote(book)}</span><${Btn} size="s" icon="rotate-cw" busy=${busy} onClick=${update}>從網路抓</${Btn}></div>
    <ul>${CURRENCIES.filter((c) => c.code !== 'TWD').map((c) => html`<li key=${c.code}><span>1 ${c.name}<small>${c.code}</small></span><${Num} label=${`1 ${c.name}是多少元`} value=${book.values?.[c.code] ?? ''} placeholder="沒填" onChange=${(v) => put(c.code, v)} end="元" /></li>`)}</ul></div>`;
}
export const editRates = () => sheet(() => html`<${RateForm} />`, { title: '匯率', size: 's' });
