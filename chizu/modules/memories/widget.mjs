import { html } from '../../core/lib.mjs';
import { loadCSS } from '../../core/ui.mjs';
import { link } from '../../core/router.mjs';
import { Thumb } from '../album/thumb.mjs';
import { agoText, best, thisDay, travels } from './gather.mjs';

loadCSS(new URL('./style.css', import.meta.url).href); loadCSS(new URL('../album/style.css', import.meta.url).href);
export function Then() { const x = thisDay().find((d) => d.photos.length), t = !x && travels()[0], p = x ? best(x.photos) : t && best(t.list); return p ? html`<a class="mem-wd" href=${x ? link('memories', ['day', x.date]) : link('memories', ['trip', t.id])}><${Thumb} o=${p.o} /><div><b>${x ? agoText(x) : t.title}</b><small>${[p.place, `${(x ? x.photos : t.list).length} 張`].filter(Boolean).join('・')}</small></div></a>` : html`<a class="mem-wn" href="#/album?add=1"><b>往年的今天還沒有照片</b><small>放舊照片進相冊，明年就看得到今天。</small></a>`; }
