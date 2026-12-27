// 分析：這個月（花在哪裡、每天、商家、固定與浮動、必要與想要、自訂）、年度回顧、現金流。只整理事實，不說教。
import { html, useState } from '../../core/lib.mjs';
import { today, daysOf, diffDays } from '../../core/time.mjs';
import { usePane } from '../../core/router.mjs';
import { Seg, Empty, Btn } from '../../core/ui.mjs';
import { BarChart } from '../../charts/index.mjs';
import * as L from './data.mjs';
import { Entry } from './parts.mjs';
import { openEntry } from './form.mjs';
import { Card, CatLine, tone, Rank, Two, Views } from './cards.mjs';
import * as I from './insight.mjs';
import { Range } from './range.mjs';
import { Year, Flow } from './year.mjs';

const V = [{ v: 'month', label: '一個月' }, { v: 'year', label: '一年' }, { v:'range', label:'自訂' }, { v: 'flow', label: '現金流' }];
export function Stats({ m, v = 'month', y }) {
  const pane = usePane(), at = V.some((x) => x.v === v) ? v : 'month', now = +today().slice(0, 4), Y = +y >= 1990 && +y <= now ? +y : now;
  if (!L.pick({}).length && !['flow','range'].includes(at)) return html`<${Empty} face="empty" icon="chart-column" title="還沒有東西可以分析" text="記幾筆之後，這裡會告訴你花在哪裡。" action=${html`<${Btn} kind="primary" icon="plus" onClick=${() => openEntry()}>記一筆</${Btn}>`} />`;
  return html`<div class="le-tabs2"><${Seg} size="s" label="看多長" value=${at} options=${V} onChange=${(x) => pane.go('#/ledger/stats' + (x === 'month' ? (m === L.monthKey() ? '' : '?m=' + m) : '?v=' + x), { replace: true })} /></div>${at === 'range' ? html`<${Range} m=${m}/>` : at === 'year' ? html`<${Year} y=${Y} />` : at === 'flow' ? html`<${Flow} />` : html`<${Month} m=${m} />`}`;
}
function Month({ m }) {
  const pane = usePane(), veil = L.veiled(), fm = veil ? () => '••' : 'number', [type, setType] = useState('out'), [open, setOpen] = useState(false), [from, to] = L.monthSpan(m), list = L.pick({ from, to }), t = L.total(list), G = L.byCat(list, type), [pf, pt] = L.monthSpan(L.stepMonth(m, -1)), was = L.pick({ from: pf, to: pt }), T = today(), last = to < T ? to : T, days = daysOf(from, last), go = (cat) => pane.go(`#/ledger?${m === L.monthKey() ? '' : `m=${m}&`}cat=${encodeURIComponent(cat)}`);
  // 月中和上個月的同一段比，才公平
  const upto = (l, a, n) => l.filter((e) => diffDays(a, e.date) < n), n = days.length, before = upto(was, pf, n), old = new Map(L.byCat(before).map((g) => [g.cat.name, g.amount])), now = new Map(L.byCat(list).map((g) => [g.cat.name, g])), diff = [...new Set([...old.keys(), ...now.keys()])].map((k) => ({ cat: L.catOf(k), name: k, d: (now.get(k)?.amount || 0) - (old.get(k) || 0) })).filter((x) => Math.abs(x.d) >= 1).sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, 5), whole = t.out - L.total(before).out;
  // 固定收支是早就知道的，不放進「每天」，不然房租那天會把其他天壓扁
  const loose = list.filter((e) => e.type === 'out' && !e.fixId), day = new Map(L.byDay(loose).map(([d, l]) => [d, L.total(l).out])), avg = L.total(loose).out / n, fixed = list.some((e) => e.type === 'out' && e.fixId), year = Array.from({ length: 12 }, (_, i) => { const k = L.stepMonth(m, i - 11), [a, b] = L.monthSpan(k), s = L.total(L.pick({ from: a, to: b })); return { label: `${+k.slice(5)}月`, out: Math.round(s.out), in: Math.round(s.in) }; }), used = year.findIndex((x) => x.out || x.in), run = year.slice(Math.min(used < 0 ? 0 : used, 6)), many = year.filter((x) => x.out || x.in).length > 1, big = list.filter((e) => e.type === 'out' && L.inBase(e) != null).sort((a, b) => L.inBase(b) - L.inBase(a)).slice(0, 5), show = open ? G : G.slice(0, 7);
  const cats = html`<${Card} key="cats" title=${type === 'out' ? '花在哪裡' : '從哪裡來'} class="is-cats" action=${html`<${Seg} size="s" label="看哪一種" value=${type} options=${[{ v: 'out', label: '支出' }, { v: 'in', label: '收入' }]} onChange=${setType} />`}><p class="le-big">${L.fmt(type === 'out' ? t.out : t.in)}</p>${show.map((g) => html`<${CatLine} key=${g.cat.name} g=${g} top=${G[0].amount} more=${`${g.n} 筆`} onClick=${() => go(g.cat.id || g.cat.name)} />`)}${!G.length && html`<p class="cz-dim">這個月沒有${type === 'out' ? '支出' : '收入'}。</p>`}${G.length > 7 && html`<${Btn} size="s" kind="plain" onClick=${() => setOpen(!open)}>${open ? '收起來' : `還有 ${G.length - 7} 類`}</${Btn}>`}
    ${type==='out'&&html`<${Btn} icon="map" kind="plain" size="s" onClick=${()=>pane.go('#/ledger/map'+(m===L.monthKey()?'':'?m='+m))}>消費地圖</${Btn}>`}
  </${Card}>`;
  const daily = loose.length > 0 && html`<${Card} key="daily" title="每天花多少" say=${`平均一天 ${L.fmt(avg)}${fixed ? '，不含固定收支' : ''}`}><${BarChart} direction="vertical" data=${days.map((d) => ({ date: d, value: Math.round(day.get(d) || 0) }))} x="date" series=${[{ key: 'value', name: '支出', color: tone('cheese') }]} target=${{ value: Math.round(avg), label: '平均' }} height=${190} valueLabels="none" format=${fm} table=${false} bare /></${Card}>`;
  const versus = was.length > 0 && t.out > 0 && html`<${Card} key="diff" title="和上個月比" say=${Math.abs(whole) < 1 ? '和上個月同一段時間一樣' : `比上個月同一段時間${whole > 0 ? '多' : '少'}花 ${L.fmt(Math.abs(whole))}`}><ul class="le-diff">${diff.map((x) => html`<li key=${x.name}><span>${x.name}</span><i class=${x.d > 0 ? 'is-up' : ''}><u style=${{ width: (Math.abs(x.d) / Math.abs(diff[0].d)) * 50 + '%' }} /></i><b>${x.d > 0 ? '+' : '−'}${L.fmt(Math.abs(x.d))}</b></li>`)}</ul></${Card}>`;
  const trend = many && html`<${Card} key="year" title=${run.length > 11 ? '一年走勢' : `${run.length} 個月走勢`}><${BarChart} direction="vertical" data=${run} x="label" series=${[{ key: 'in', name: '收入', color: tone('matcha') }, { key: 'out', name: '支出', color: tone('cheese') }]} height=${210} valueLabels="none" format=${fm} table=${!veil} bare /></${Card}>`;
  const most = big.length > 2 && html`<${Card} key="big" title="最大的幾筆" class="is-list">${big.map((e) => html`<${Entry} key=${e.id} e=${e} day />`)}</${Card}>`;
  const S = I.shops(list), TG = I.tags(list), see = (q) => pane.go('#/ledger?' + new URLSearchParams({ ...(m !== L.monthKey() && { m }), ...q }).toString()), half = html`<${Two} key="half" half=${I.halves(list)} onPick=${see} />`, shop = S.length > 1 && html`<${Rank} key="shop" title="商家" list=${S} onPick=${(shop) => see({ shop })} />`, tag = TG.length > 0 && html`<${Rank} key="tag" title="標籤" list=${TG} onPick=${(tag) => see({ tag })} />`, own = html`<${Views} key="own" m=${m} />`;
  return pane.size === 'wide' ? html`<div class="le-stats is-two"><div>${cats}${shop}${tag}${most}</div><div>${daily}${half}${versus}${trend}${own}</div></div>` : html`<div class="le-stats">${cats}${daily}${half}${shop}${tag}${versus}${trend}${own}${most}</div>`;
}
