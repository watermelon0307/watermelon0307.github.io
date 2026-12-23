// 今日頁的小工具：還等你處理的信，最急的在最上面。
import { html } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { Btn, Empty, loadCSS } from '../../core/ui.mjs';
import { mailboxes, mineFirst, threads } from './data.mjs';
import { MailRow } from './view.mjs';

void loadCSS(new URL('./style.css', import.meta.url).href);
export default function MailWidget({ size }) {
  const pane = usePane(), all = threads(), list = mineFirst(all), n = { s: 2, m: 3, l: 6 }[size] || 3;
  if (!all.length && !mailboxes().length) return html`<${Empty} small icon="envelope-simple" title="還沒有信件" action=${html`<${Btn} size="s" onClick=${() => pane.go('#/mail')}>接信箱</${Btn}>`} />`;
  return list.length ? html`<div class="ml-w">${list.slice(0, n).map((t) => html`<${MailRow} key=${t.id} t=${t} full=${size === 'l'} />`)}</div>` : html`<${Empty} small icon="check" title="信都處理完了" />`;
}
