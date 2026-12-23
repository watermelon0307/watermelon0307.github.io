// 今日頁的小工具：今天的時間去了哪裡，順便開始、停止計時。
import { html } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { today, fmtDuration, fmtClock } from '../../core/time.mjs';
import { Icon, Btn, IconBtn, toast, useNow } from '../../core/ui.mjs';
import { loadCSS } from '../../core/ui/hooks.mjs';
import { run, elapsed, finish, start, nameOf } from '../focus/engine.mjs';
import * as L from './logic.mjs';
loadCSS(new URL('./style.css', import.meta.url).href);
const Tick = ({ r }) => { useNow(1000); return html`<b class="num">${fmtClock(Math.floor(elapsed(r)))}</b>`; };
export function Today({ size }) {
  store.all('session'); useNow(60000); const pane = usePane(), r = run.value, d = L.dayLedger(today()), by = Object.entries(d.rows.reduce((m, x) => { if (x.type !== 'gap' && x.minutes) m[x.cat] = (m[x.cat] || 0) + x.minutes; return m; }, {})).sort((a, b) => b[1] - a[1]), last = L.recents(size === 's' ? 1 : 2);
  return html`<section class="td-b tml-w"><header><h3><a href="#/time" onClick=${(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); pane.go('#/time'); }}>今天的時間<${Icon} n="caret-right" /></a></h3><span class="sp" /></header>
    ${d.minutes ? html`<p class="tml-w-n"><b>${fmtDuration(d.minutes)}</b></p><div class="tml-w-b" role="img" aria-label=${by.map(([c, m]) => `${L.catName(c)} ${fmtDuration(m)}`).join('、')}>${by.map(([c, m]) => html`<i key=${c} class=${'c-' + c} style=${{ flexGrow: m }} />`)}</div>${size !== 's' && html`<div class="tml-key">${by.slice(0, 4).map(([c, m]) => html`<span key=${c} class=${'c-' + c}><i class="tml-dot" />${L.catName(c)} ${fmtDuration(m)}</span>`)}</div>`}` : html`<p class="tml-w-0">今天還沒有紀錄</p>`}
    ${r && r.mode === 'track' ? html`<div class="tml-w-r"><span>${nameOf(r)}</span><${Tick} r=${r} /><${Btn} size="s" onClick=${() => { const f = finish(); toast(f.minutes ? `記下 ${fmtDuration(f.minutes)}` : '不到一分鐘，沒有記下來'); }}>停止</${Btn}></div>` : !r && last.map((x) => html`<button type="button" class="tml-w-a" key=${x.title} onClick=${() => { start({ mode: 'track', ...x, title: x.taskId ? '' : x.title }); toast(`開始計時：${x.title}`); }}><${Icon} n="play" /><span>接著做「${x.title}」</span></button>`)}</section>`;
}
