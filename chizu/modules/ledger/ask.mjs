// 小視窗：問一個金額（可以打算式），或改帳戶、固定收支。
import { html, useState } from '../../core/lib.mjs';
import { Btn, Field, Input, dialog } from '../../core/ui.mjs';
import { nameOf, num, work } from './money.mjs';

function Ask({ title, currency, value, text, ok, close, zero }) {
  const [v, setV] = useState(value == null ? '' : String(value)),
    n = work(v.replace(/,/g, '').replace(/-/g, '−').replace(/^−/, '')),
    neg = /^\s*[-−]/.test(v),
    good = n !== null && (zero || n > 0),
    done = () => {
      if (good) close(neg ? -n : n);
    };
  return html`<form class="cz-form" onSubmit=${(e) => { e.preventDefault(); done(); }}><${Field} label=${title} hint=${/[+*x×÷/]|\d[-−]/.test(v) && n !== null ? `= ${num(n)}` : text}><${Input} auto inputmode="decimal" value=${v} placeholder="0" end=${currency === 'TWD' || !currency ? '元' : nameOf(currency)} onInput=${setV} onEnter=${done} /></${Field}><${Btn} type="submit" kind="primary" size="l" block disabled=${!good}>${ok || '好了'}</${Btn}></form>`;
}
/** → 數字；取消是 undefined。zero：可以是 0 或負的（餘額） */
export const askAmount = (title, currency = 'TWD', value = null, opt = {}) => dialog(({ close }) => html`<${Ask} title=${title} currency=${currency} value=${value} close=${close} ...${opt} />`, { title: opt.head || '金額' }).done;
