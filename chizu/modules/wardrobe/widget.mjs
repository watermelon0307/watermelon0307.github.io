// 今日頁的小工具「今天穿這套」
import { html, useMemo } from '../../core/lib.mjs';
import { today } from '../../core/time.mjs';
import { loadCSS } from '../../core/ui.mjs';
import { Box } from '../today/widgets.mjs';
import { homeSpot, isWet, useWeather } from '../home/life/weather.mjs';
import { Board, arrange } from './board.mjs';
import { inCloset, piecesOf, situation, wearOn } from './data.mjs';
import { FEELS, outfits } from './pick.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export function LookBox({ size }) {
  const day = today(), all = inCloset(), worn = wearOn(day)[0], spot = homeSpot(), air = useWeather(worn ? null : spot, { from: day, to: day }).days[0], sit = situation(day);
  const look = useMemo(() => (worn ? null : outfits(all, { ...sit, low: air?.low ?? FEELS[1].low, high: air?.high ?? FEELS[1].high, wet: isWet(air), guess: !air }, 1)[0]), [all, worn, air?.low, sit.occasion]), pieces = worn ? piecesOf(worn) : look ? arrange(look.items) : [];
  return html`<${Box} title=${worn ? '今天穿這套' : '今天可以穿'} to="#/wardrobe">${pieces.length ? html`<a class=${'wd-wg is-' + size} href="#/wardrobe"><${Board} small=${size === 's' ? 104 : 124} pieces=${pieces} />${size !== 's' && html`<span>${pieces.slice(0, 3).map((p) => html`<b key=${p.id}>${p.g.title}</b>`)}<small>${worn ? '已經記下來了' : air ? `${air.low}–${air.high}° ${air.text}` : look?.why[0]}</small></span>`}</a>` : html`<p class="td-quiet">${all.length ? '現在能穿的湊不出一套' : '衣櫃裡還沒有衣服'}</p>`}</${Box}>`;
}
