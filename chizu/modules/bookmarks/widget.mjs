// 首頁的小工具：釘選的網站，按了就開。
import { html } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { Empty, Btn, loadCSS } from '../../core/ui.mjs';
import { letterOf } from '../clipper/url.mjs';
import { bookmarks } from './data.mjs';
loadCSS(new URL('./style.css', import.meta.url).href);

export function Pins({ size }) {
  const pane = usePane(), pins = bookmarks().filter((b) => b.pinned).slice(0, size === 's' ? 4 : size === 'm' ? 8 : 16); if (!pins.length) return html`<${Empty} small icon="bookmark-simple" title="還沒有釘選的網站" action=${html`<${Btn} size="s" onClick=${() => pane.go('#/bookmarks')}>去釘一個</${Btn}>`} />`;
  return html`<div class="bm-pins is-w">${pins.map((b) => { const l = letterOf(b.url, b.title.length < 14 ? b.title : ''); return html`<a class="bm-pin" key=${b.id} href=${b.url} target="_blank" rel="noopener noreferrer" title=${b.title}><span class=${'bm-ic is-big t-' + l.tone} aria-hidden="true">${l.letter}</span><span>${b.title}</span></a>`; })}</div>`;
}
