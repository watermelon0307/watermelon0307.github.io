// 回顧：找以前寫的。可以打字找、照心情或標籤看，由新到舊一路往下滑。
import { html, useState, useMemo } from '../../core/lib.mjs';
import { Page, Search, Chip, Empty, Btn, Icon, useMore } from '../../core/ui.mjs';
import { today, toDate, WEEK } from '../../core/time.mjs';
import { usePane } from '../../core/router.mjs';
import { PageView } from './page.mjs';
import { Lazy } from './pick.mjs';
import { allPages, titleOfPage, tagsUsed } from './data.mjs';
import { findPages, around } from './find.mjs';
import { MoodRow, Past, Pic } from './side.mjs';
import { yearsOf } from './shelf.mjs';
import { Tabs } from './view.mjs';
import { Chizu } from '../../mascot/index.mjs';

export default function Look() {
  const pane = usePane(), [q, setQ] = useState(''), [mood, setMood] = useState(null), [tag, setTag] = useState(''), pages = allPages(), list = useMemo(() => findPages({ q, mood, tag }, pages), [pages, q, mood, tag]), tags = tagsUsed(pages).slice(0, 16), [n, more] = useMore(list.length, 24), on = q || mood || tag, years = yearsOf(), T = today(); let last = '';
  return html`<${Page} title="回顧" tabs=${html`<${Tabs} at="look" />`} class="jn-look">
    <${Search} value=${q} onInput=${setQ} placeholder="找一句話、地方、標籤" />
    <div class="jn-filter"><${MoodRow} value=${mood} size=${28} onPick=${(v) => setMood(mood === v ? null : v)} />${tags.length > 0 && html`<div class="cz-chips">${tags.map((t) => html`<${Chip} key=${t} on=${tag === t} onClick=${() => setTag(tag === t ? '' : t)}>${t}</${Chip}>`)}</div>`}</div>
    ${!on && html`<${Past} date=${T} wide />`}${!on && years.length > 0 && html`<button type="button" class="jn-yearbar" onClick=${() => pane.go('#/journal/report/' + years[0][0])}><${Icon} n="book-heart" size=${20} /><span><b>${years[0][0]} 年度小冊</b><small>用這一年寫的 ${years[0][1]} 頁整理成一本</small></span><${Icon} n="caret-right" size=${16} /></button>`}
    ${list.length ? html`<div class="jn-line">${list.slice(0, n).map((p) => { const ym = p.date.slice(0, 7), head = ym !== last; last = ym; return html`${head && html`<h2 key=${ym}>${ym.slice(0, 4) === T.slice(0, 4) ? '' : ym.slice(0, 4) + ' 年 '}${+ym.slice(5)} 月</h2>`}<a key=${p.id} href=${'#/journal/' + p.id}><${Lazy} w=${72} h=${101}>${() => html`<${PageView} page=${p} w=${72} />`}</${Lazy}><span><b>${+p.date.slice(8)} 日<i>週${WEEK[toDate(p.date).getDay()]}</i>${p.mood && html`<${Pic} id=${'mood.m' + p.mood} size=${20} color="currentColor" />`}</b>${titleOfPage(p) && html`<strong>${titleOfPage(p)}</strong>`}<em>${around(p, q)}</em>${(p.place || p.tags?.length > 0) && html`<small>${[p.place, ...(p.tags || [])].filter(Boolean).join('・')}</small>`}</span></a>`; })}</div>${more}`
    : on ? html`<${Empty} small icon="magnifying-glass" title="沒有找到" text="換一個詞，或把心情、標籤取消看看。" action=${html`<${Btn} onClick=${() => { setQ(''); setMood(null); setTag(''); }}>全部顯示</${Btn}>`} />` : html`<${Empty} art=${html`<${Chizu} state="idle" size=${96} />`} title="還沒有寫過" text="寫了第一頁，這裡就會有東西可以翻。" action=${html`<${Btn} onClick=${() => pane.go('#/journal')}>寫今天這一頁</${Btn}>`} />`}</${Page}>`;
}
