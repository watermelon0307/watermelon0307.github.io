// 回憶錄的每一種頁面：封面、滿版、一張、兩張、三張、那天寫的字、行程、地圖、音樂、最後一頁。
import { html, useState } from '../../core/lib.mjs';
import { fmtDate } from '../../core/time.mjs';
import { Btn, Icon, cx } from '../../core/ui.mjs';
import { Thumb } from '../album/thumb.mjs';
import { shownOf } from '../album/data.mjs';
import { useBlobUrl } from '../../core/blobs.mjs';
import { Cover } from '../collection/cover.mjs';
import { shelfOf } from '../collection/data.mjs';
import { nameOf } from './gather.mjs';
import { MiniMap } from './map.mjs';

/** 書裡的照片用原圖（清楚），還沒載好先看縮圖 */
export function Pic({ p, big, class: c }) { const url = useBlobUrl(big ? shownOf(p.o) : null), [ok, set] = useState(false); return html`<span class=${cx('mem-pic', c)}><${Thumb} o=${p.o} alt=${p.note || p.place || p.date} />${url && html`<img class=${ok ? 'is-ok' : ''} src=${url} alt="" decoding="async" onLoad=${() => set(true)} />`}</span>`; }
const Cap = ({ p, date }) => { const who = (p.o.people || []).map(nameOf).join('、'), line = [date && fmtDate(p.date, { week: false, year: false }), p.place, who].filter(Boolean).join('・'); return (p.note || line) && html`<figcaption>${p.note && html`<b>${p.note}</b>`}${line && html`<small>${line}</small>`}</figcaption>`; };
const Head = ({ x }) => (x.head || x.event ? html`<header class="mem-hd">${x.head && html`<b>${x.head}</b>`}<span>${fmtDate(x.date, { year: false })}</span>${x.event && html`<small><${Icon} n="map-pin" />${[x.event.time, x.event.title].filter(Boolean).join(' ')}</small>`}</header>` : null);
const VIEW = {
  cover: ({ x }) => html`${x.photos[0] ? html`<${Pic} p=${x.photos[0]} big />` : html`<span class="mem-noc" />`}<div class="mem-ct"><h1>${x.title}</h1><p>${x.sub}</p></div>`,
  full: ({ x }) => html`<${Pic} p=${x.photos[0]} big /><div class="mem-over"><${Head} x=${x} /><${Cap} p=${x.photos[0]} date=${!x.head} /></div>`,
  one: ({ x }) => html`<${Head} x=${x} /><figure class=${cx('mem-f1', x.photos[0].ratio < 0.9 && 'is-tall')} style=${{ '--k': x.photos[0].ratio }}><${Pic} p=${x.photos[0]} big /><${Cap} p=${x.photos[0]} date=${!x.head} /></figure>`,
  two: ({ x }) => html`<${Head} x=${x} /><div class=${cx('mem-f2', x.stack && 'is-stack')}>${x.photos.map((p, i) => html`<figure key=${p.id} style=${{ '--k': p.ratio }}><${Pic} p=${p} big /><${Cap} p=${p} date=${!x.head && !i} /></figure>`)}</div>`,
  three: ({ x }) => html`<${Head} x=${x} /><div class="mem-f3">${x.photos.map((p) => html`<${Pic} key=${p.id} p=${p} big />`)}</div><p class="mem-f3-t">${x.photos.map((p) => p.note).filter(Boolean).slice(0, 2).join('　')}</p>`,
  words: ({ x }) => html`<${Head} x=${x} />${!x.head && html`<span class="mem-dt">${fmtDate(x.date, { week: true })}</span>`}<div class="mem-w">${x.page.title && html`<h2>${x.page.title}</h2>`}<p>${x.page.text}</p></div>${x.page.id && html`<a class="mem-src" href=${'#/journal/' + x.page.id}>看那一頁手帳</a>`}`,
  plan: ({ x }) => html`<${Head} x=${{ ...x, event: null, head: x.head || '那一天' }} /><ol class="mem-plan">${x.events.slice(0, 9).map((e) => html`<li key=${e.id}><b>${e.time}</b><span>${e.title}${e.place && html`<small>${e.place}</small>`}</span></li>`)}</ol>`,
  map: ({ x }) => html`<${MiniMap} spots=${x.spots} /><div class="mem-mt">${x.away > 40 && html`<b>離家 ${x.away.toLocaleString('en-US')} 公里</b>`}<small>${[...new Set(x.spots.map((s) => s.name).filter(Boolean))].slice(0, 8).join(' → ')}</small></div>`,
  song: ({ x, onSong }) => html`<div class="mem-song"><span class="mem-sl"><i />${x.song.x ? html`<${Cover} x=${x.song.x} shelf=${shelfOf('music')} />` : html`<span class="mem-lab"><${Icon} n="music" size=${40} /></span>`}</span><b>${x.song.title}</b><small>${x.song.by || '那時候在聽'}</small>${x.song.file && html`<${Btn} icon="play" onClick=${() => onSong(x.song.file)}>放來聽</${Btn}>`}</div>`,
  end: ({ x, onEnd }) => html`<div class="mem-end"><div class=${x.photos.length === 4 || x.photos.length === 2 ? 'is-2' : x.photos.length === 1 ? 'is-1' : ''}>${x.photos.slice(0, 6).map((p) => html`<${Pic} key=${p.id} p=${p} />`)}</div><p>${[x.count && `${x.count} 張照片`, x.days > 1 && `${x.days} 天`, x.places.length > 1 && `${x.places.length} 個地方`, x.words && `${x.words} 篇日記`].filter(Boolean).join('、')}</p>${onEnd}</div>`
};
export const Leaf = ({ x, on, ...p }) => { const V = VIEW[x.k]; return html`<article class=${cx('mem-p is-' + x.k, on && 'is-on')}><${V} x=${x} ...${p} /></article>`; };
