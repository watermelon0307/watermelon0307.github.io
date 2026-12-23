import { html } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { diffDays, today, dateOf } from '../../core/time.mjs';
import { loadCSS } from '../../core/ui.mjs';
import { Envelope } from './art.mjs';
import { arrivedAt } from './letters.mjs';
loadCSS(new URL('./style.css', import.meta.url).href);

export function Box({ size }) {
  const all = store.all('letter').filter((l) => l.state === 'sent' && l.to === 'self').sort((a, b) => a.openAt.localeCompare(b.openAt)), l = all[0]; if (!l) return html`<div class="po-wd is-none"><p>信箱是空的</p><a class="cz-link" href="#/post/write">寫給以後的自己</a></div>`;
  const here = all.filter((x) => arrivedAt(x)).length;
  return html`<a class=${'po-wd is-' + size} href=${here === 1 ? '#/post/' + l.id : '#/post'}><${Envelope} l=${l} mark size="s" to="給我" /><span>${here ? html`<b>${here > 1 ? here + ' 封信到了' : '有一封信到了'}</b>拆開看看` : html`<b>還有 ${diffDays(today(), dateOf(l.openAt)).toLocaleString('en-US')} 天</b>下一封信到`}</span></a>`;
}
