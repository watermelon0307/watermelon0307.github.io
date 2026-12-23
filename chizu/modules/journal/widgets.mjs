// 兩個小工具：今天的一頁、去年的今天。
import { html, useRef } from '../../core/lib.mjs';
import { loadCSS, useSize, Btn } from '../../core/ui.mjs';
import { today, addDays, WEEK, toDate } from '../../core/time.mjs';
import { settings } from '../../core/settings.mjs';
import { go } from '../../core/router.mjs';
import { PageView } from './page.mjs';
import { pagesOn, draftOf, onThisDay, allPages, isBlank, titleOfPage, pageText, setMood } from './data.mjs';
import { promptFor } from './prompts.mjs';
import { MoodRow } from './side.mjs';
loadCSS(new URL('./style.css', import.meta.url).href); loadCSS(new URL('./paper.css', import.meta.url).href);

/** 左邊一張紙、右邊幾句話；格子小的時候只放紙 */
function Card({ page, href, size, label, children }) {
  const box = useRef(), { w, h } = useSize(box), only = size === 's', pw = Math.max(0, Math.floor(only ? Math.min(w, (h || 220) / 1.4) : Math.min(w * 0.4, 150)));
  return html`<div class=${'jn-wd' + (only ? ' is-s' : '')} ref=${box}>${w > 0 && html`<a href=${href} aria-label=${label} class="jn-wd-p"><${PageView} page=${page} w=${pw || 120} /></a>`}${!only && html`<div class="jn-wd-t">${children}</div>`}</div>`;
}
export function TodayPage({ size }) {
  const d = today(), page = pagesOn(d).find((p) => !isBlank(p)) || pagesOn(d)[0] || draftOf(d), wrote = pageText(page), mood = (v) => setMood(page, v);
  return html`<${Card} page=${page} href="#/journal" size=${size} label="打開今天的手帳"><p>${wrote ? titleOfPage(page) || wrote.slice(0, 60) : settings.get('journal.ask', true) ? promptFor(d) : '今天想留下什麼'}</p><${MoodRow} value=${page.mood} size=${26} onPick=${mood} /><${Btn} size="s" onClick=${() => go('#/journal')}>${wrote ? '繼續寫' : '寫幾句'}</${Btn}></${Card}>`;
}
export function LastYear({ size }) {
  const T = today(), same = onThisDay(T).find((p) => !isBlank(p)), old = allPages().filter((p) => !isBlank(p) && p.date < addDays(T, -30)), page = same || old[+T.replaceAll('-', '') % (old.length || 1)];   // 往年今天沒寫，就翻到以前的某一頁，一天換一頁
  if (!page) return html`<div class="jn-wd is-none"><p>以前寫的，到時候會出現在這裡。</p><${Btn} size="s" kind="plain" onClick=${() => go('#/journal')}>寫今天這一頁</${Btn}></div>`;
  const y = +T.slice(0, 4) - +page.date.slice(0, 4), when = same ? (y === 1 ? '去年的今天' : `${y} 年前的今天`) : `${page.date.replaceAll('-', '.')} 週${WEEK[toDate(page.date).getDay()]}`;
  return html`<${Card} page=${page} href=${'#/journal/' + page.id} size=${size} label=${when}><small>${when}</small><p>${titleOfPage(page) || pageText(page).slice(0, 90)}</p></${Card}>`;
}
