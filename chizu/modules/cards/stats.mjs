// 複習狀況：接下來幾天要看幾張、記得住嗎、這一年。只講事實，不排名、不催天數。
import { html, useState } from '../../core/lib.mjs';
import { nowISO, today, addDays, fmtDuration } from '../../core/time.mjs';
import { Page, Section, Seg, IconBtn, Empty } from '../../core/ui.mjs';
import { LineChart } from '../../charts/line.mjs';
import { Heatmap } from '../../charts/heatmap.mjs';
import { store } from '../../core/store.mjs';
import { base, tree } from './data.mjs';
import { reviewDays, keepRate, keepWeeks } from './plan.mjs';
import { DeckSelect } from './edit.mjs';
import { Week } from './view.mjs';
export default function Stats({ query = {} }) {
  const [deck, setDeck] = useState(query.deck || null), [span, setSpan] = useState(7), [year, setYear] = useState(+today().slice(0, 4)), t = tree(), scope = deck ? new Set(t.under(deck)) : null, now = nowISO();
  const every = [...store.all('card'), ...store.all('card', { trash: true })].filter((c) => !scope || scope.has(c.deckId)), days = reviewDays(every, now), month = keepRate(days, addDays(today(), -29), today()), before = keepRate(days, addDays(today(), -59), addDays(today(), -30)), weeks = keepWeeks(days, now), goal = base().retention, inYear = [...days.values()].filter((d) => +d.date.slice(0, 4) === year), n = inYear.reduce((a, d) => a + d.n, 0), ms = inYear.reduce((a, d) => a + d.ms, 0), first = Math.min(...[...days.keys()].map((d) => +d.slice(0, 4)), year), diff = month.rate != null && before.asked >= 20 ? Math.round((month.rate - before.rate) * 100) : null;
  const word = month.rate == null ? '' : month.rate >= goal - 0.02 ? '和你想要的差不多。' : month.rate >= goal - 0.1 ? '比想要的低一點，可以少學幾張新的。' : '忘得比較多。先不學新的，或把老是忘的改寫一下。';
  return html`<${Page} title="複習狀況" back class="kc kst" actions=${html`<div class="kst-deck"><${DeckSelect} value=${deck} onChange=${setDeck} none="全部牌組" /></div>`}>
    <div class="kst-week"><${Week} key=${span + (deck || '')} deckId=${deck} days=${span} height=${220} title=${span === 7 ? '接下來一週' : '接下來一個月'} /><${Seg} size="s" label="看多久" value=${span} onChange=${setSpan} options=${[{ v: 7, label: '一週' }, { v: 30, label: '一個月' }]} /></div>
    <${Section} title="記得住嗎">${month.asked >= 5 ? html`<p class="kc-keep"><b>${Math.round(month.rate * 100)}<small>%</small></b><span>最近一個月，隔天以後再看到的 ${month.asked} 次裡記得 ${month.kept} 次。${word}${diff ? `比再前一個月${diff > 0 ? '高' : '低'} ${Math.abs(diff)}%。` : ''}</span></p>${weeks.filter((w) => w.value != null).length > 1 && html`<${LineChart} data=${weeks} height=${190} format="percent" smooth=${false} area=${false} min=${0} max=${1} target=${{ value: goal, label: '想要的' }} label="每週記得的比例" />`}` : html`<p class="kc-quiet">再複習幾天，這裡就會告訴你記得幾成。</p>`}</${Section}>
    <${Section} title=${`${year} 年`} action=${html`<span class="kst-year"><${IconBtn} n="chevron-left" size="s" label="前一年" disabled=${year <= first} onClick=${() => setYear(year - 1)} /><${IconBtn} n="chevron-right" size="s" label="後一年" disabled=${year >= +today().slice(0, 4)} onClick=${() => setYear(year + 1)} /></span>`}>${n ? html`<${Heatmap} data=${inYear.map((d) => ({ date: d.date, value: d.n }))} year=${year} unit="次" stats=${false} label="每天看了幾次" /><p class="kc-quiet">看了 ${n.toLocaleString()} 次，在 ${inYear.length} 天裡${ms > 60000 ? `，一共 ${fmtDuration(ms / 60000)}` : ''}。</p>` : html`<p class="kc-quiet">這一年還沒有紀錄。</p>`}</${Section}>
  </${Page}>`;
}
export { Empty };
