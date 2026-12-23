// 收藏的一年：一個大數字、每個月的長條、每一種幾件、最喜歡的幾件。
import { html, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { today } from '../../core/time.mjs';
import { Btn, Empty, IconBtn, Page } from '../../core/ui.mjs';
import { BarChart } from '../../charts/index.mjs';
import { Cover } from './cover.mjs';
import { everything, shelfOf } from './data.mjs';
import { Score, styleOf } from './score.mjs';
import { href } from './shelf.mjs';

/** 純函式：某一年看完的整理 */
export function yearOf(list, year) {
  const y = String(year), done = list.filter((x) => (x.doneAt || '').startsWith(y)), months = Array.from({ length: 12 }, (_, i) => done.filter((x) => +x.doneAt.slice(5, 7) === i + 1).length), by = new Map(); for (const x of done) by.set(x.part, (by.get(x.part) || 0) + 1);
  const pages = list.filter((x) => x.part === 'book').reduce((n, x) => { const log = (x.log || []).filter(([d]) => d.startsWith(y)), before = (x.log || []).filter(([d]) => d < y).at(-1)?.[1] || 0; return n + (log.length ? Math.max(0, log.at(-1)[1] - before) : (x.doneAt || '').startsWith(y) ? x.total || 0 : 0); }, 0);
  return { done, months, by: [...by].sort((a, b) => b[1] - a[1]), best: done.filter((x) => x.score >= 80).sort((a, b) => b.score - a.score || (a.doneAt < b.doneAt ? 1 : -1)).slice(0, 8), pages };
}
export default function Stats() {
  const pane = usePane(), all = everything(), now = +today().slice(0, 4), years = [...new Set([now, ...all.map((x) => +(x.doneAt || '').slice(0, 4)).filter(Boolean)])].sort((a, b) => b - a), [y, set] = useState(years.find((k) => all.some((x) => (x.doneAt || '').startsWith(String(k)))) || now), r = yearOf(all, y), at = years.indexOf(y), top = r.months.indexOf(Math.max(...r.months)) + 1;
  return html`<${Page} back=${() => pane.go('#/collection')} title="收藏的一年">${!r.done.length ? html`<${Empty} icon="library-big" title=${`${y} 年還沒有看完的`} text="把狀態改成看完，這裡就會開始算。" action=${html`<${Btn} href="#/collection">去收藏館</${Btn}>`} />` : html`<div class="cl-stat"><nav class="cl-years"><${IconBtn} n="chevron-left" label="前一年" disabled=${at === years.length - 1} onClick=${() => set(years[at + 1])} /><b class="cl-y">${y}</b><${IconBtn} n="chevron-right" label="後一年" disabled=${at <= 0} onClick=${() => set(years[at - 1])} /></nav><p class="cl-big"><b>${r.done.length}</b><span>件看完${r.pages > 0 ? html`<small>其中讀了 ${r.pages.toLocaleString('en-US')} 頁</small>` : ''}</span></p>
    <ul>${r.by.map(([part, n]) => { const s = shelfOf(part); return s && html`<li key=${part} class=${'t-' + s.color}><a href=${'#/collection/' + part}><span>${s.name}</span><i><b style=${{ width: `${(n / r.by[0][1]) * 100}%` }} /></i><em>${n}</em></a></li>`; })}</ul><${BarChart} title="每個月看完幾件" height=${190} direction="vertical" data=${r.months.map((value, i) => ({ name: pane.size === 'narrow' ? String(i + 1) : `${i + 1} 月`, value }))} /><p class="cl-say">${top} 月看完最多。</p>
    ${r.best.length > 0 && html`<h2>最喜歡的</h2><div class="cl-posters">${r.best.map((x) => html`<a key=${x.id} href=${href(x)}><${Cover} x=${x} shelf=${shelfOf(x.part)} /><span class="cl-u"><b>${x.title}</b><small><${Score} n=${x.score} style=${styleOf(shelfOf(x.part))} /></small></span></a>`)}</div>`}<${Btn} block icon="frame" href=${`#/gallery/new?year=${y}`}>辦一場 ${y} 年度展</${Btn}></div>`}</${Page}>`;
}
