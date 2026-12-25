// 趨勢：看這段日子的樣子。沒有紀錄的項目不佔位置。
import { html } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { today, addDays, daysOf, mins, fmtDuration, fmtShort, weekday, WEEK } from '../../core/time.mjs';
import { Select, Icon, Empty, cx } from '../../core/ui.mjs';
import { BarChart, LineChart } from '../../charts/index.mjs';
import * as H from './data.mjs';

export const SPAN = [{ v: 14, label: '最近兩週' }, { v: 91, label: '最近三個月' }, { v: 364, label: '最近一年' }];
// 一張圖只有一種東西，不用拿來分辨身分，顏色就用設計裡的柔和色調深一點
const one = (t) => [{ key: 'value', name: '一天', color: `color-mix(in oklab, var(--${t}) 58%, var(--${t}-ink))` }];
const short = (d) => `${+d.slice(5, 7)}/${+d.slice(8)}`;
// 天數多的時候一週併成一點（用平均，沒記的日子不算）
function points(type, from, to) {
  const days = H.range(type, from, to); if (days.length <= 31) return days.map((x) => ({ label: short(x.date), value: x.value }));
  const out = []; for (let i = 0; i < days.length; i += 7) { const w = days.slice(i, i + 7), v = w.map((x) => x.value).filter((x) => x != null); out.push({ label: short(w[0].date), value: v.length ? v.reduce((a, b) => a + b, 0) / v.length : null }); } return out;
}
const diffText = (now, old, f, up = '多', down = '少') => { if (now == null || old == null) return ''; const d = now - old; return Math.abs(d) < 0.5 && f !== H.ITEM.weight ? '和之前差不多' : d ? `比之前${d > 0 ? up : down} ${f(Math.abs(d))}` : '和之前差不多'; };
const Chart = ({ id, title, say, children }) => html`<section class=${cx('he-card he-chart', 't-' + H.ITEM[id].tint)}><header><h2>${title || H.ITEM[id].name}</h2></header>${say && html`<p class="he-say">${say}</p>`}${children}</section>`;

// 睡覺的時段：一天一條，看得出作息齊不齊
function Nights({ from, to }) {
  const days = daysOf(from, to), rows = days.map((d) => ({ d, o: H.one('sleep', d) })), S = rows.filter((r) => r.o?.start), at = (t) => (mins(t) - 1200 + 1440) % 1440, lo = Math.min(...S.map((r) => at(r.o.start))), hi = Math.max(...S.map((r) => at(r.o.start) + r.o.value)), a = Math.floor(lo / 60 - 0.2) * 60, b = Math.ceil(hi / 60 + 0.2) * 60, y = (m) => ((m - a) / (b - a)) * 100, step = b - a > 720 ? 180 : 120, ticks = []; for (let t = Math.ceil(a / step) * step; t <= b; t += step) ticks.push(t);
  return html`<div class="he-nights" role="img" aria-label=${`${short(from)} 到 ${short(to)} 每天睡覺的時段`}><div class="he-nt-y">${ticks.map((t) => html`<span key=${t} style=${{ top: y(t) + '%' }}>${String(Math.floor(((t + 1200) % 1440) / 60)).padStart(2, '0')}:00</span>`)}</div><div class="he-nt-b">${ticks.map((t) => html`<hr key=${t} style=${{ top: y(t) + '%' }} />`)}${rows.map(({ d, o }) => html`<div key=${d} title=${o?.start ? `${short(d)}　${o.start} – ${o.end}　${fmtDuration(o.value)}` : `${short(d)}　沒記`}>${o?.start && html`<i class=${o.q === 1 ? 'is-low' : ''} style=${{ top: y(at(o.start)) + '%', height: y(at(o.start) + o.value) - y(at(o.start)) + '%' }} />`}<span>${WEEK[weekday(d) % 7]}</span></div>`)}</div></div>`;
}
// 心情：兩週內一天一個天氣，更長的看各種天氣各幾天
function Moods({ from, to, n }) {
  const days = daysOf(from, to).map((d) => ({ d, m: H.moodOf(H.lastMood(d)?.value) })), all = days.filter((x) => x.m);
  if (n <= 14) return html`<ol class="he-sky">${days.map(({ d, m }) => html`<li key=${d} title=${`${fmtShort(d)}　${m?.say || '沒記'}`} class=${m ? 't-' + m.tint : ''}>${m ? html`<${Icon} n=${m.icon} title=${m.say} />` : html`<i />`}<span>${+d.slice(8)}</span></li>`)}</ol>`;
  return html`<ul class="he-count">${H.MOODS.map((m) => { const c = all.filter((x) => x.m === m).length; return html`<li key=${m.v} class=${'t-' + m.tint}><${Icon} n=${m.icon} /><span>${m.say}</span><i><u style=${{ width: (all.length ? (c / all.length) * 100 : 0) + '%' }} /></i><b>${c}<small>天</small></b></li>`; })}</ul>`;
}

// 看多久：放在分頁列右邊
export const Span = () => html`<${Select} size="s" label="看多久" value=${settings.get('health.span', 14)} options=${SPAN} onChange=${(v) => settings.set('health.span', v)} />`;
export function Trend() {
  const n = settings.get('health.span', 14), T = today(), from = addDays(T, 1 - n), was = addDays(from, -n), on = H.tracked(), has = (id) => on.includes(id) && H.stat(id, from).n > 0, S = (id) => [H.stat(id, from), H.stat(id, was, addDays(from, -1))], days = n > 31 ? '每週平均' : '', cards = [];
  const ml = (v) => Math.round(v).toLocaleString('en-US') + ' ml';
  if (has('water')) { const [a, b] = S('water'), hit = H.range('water', from, T).filter((x) => x.value >= H.goalOf('water')).length; cards.push(html`<${Chart} key="water" id="water" say=${[`一天平均 ${ml(a.avg)}`, hit && `${hit} 天喝夠`, diffText(a.avg, b.avg, ml)].filter(Boolean).join('，')}><${BarChart} direction="vertical" data=${points('water', from, T)} x="label" series=${one('sea')} unit="ml" target=${{ value: H.goalOf('water'), label: '目標' }} subtitle=${days} height=${190} valueLabels="none" table=${false} bare /></${Chart}>`); }
  if (has('sleep')) { const [a, b] = S('sleep'), full = n <= 14 && daysOf(from, T).some((d) => H.one('sleep', d)?.start); cards.push(html`<${Chart} key="sleep" id="sleep" say=${[`一晚平均 ${fmtDuration(a.avg)}`, diffText(a.avg, b.avg, fmtDuration)].filter(Boolean).join('，')}>${full ? html`<${Nights} from=${from} to=${T} />` : html`<${BarChart} direction="vertical" data=${points('sleep', from, T).map((x) => ({ ...x, value: x.value == null ? null : +(x.value / 60).toFixed(1) }))} x="label" series=${one('taro')} unit="小時" target=${{ value: H.goalOf('sleep') / 60, label: '目標' }} height=${190} valueLabels="none" bare />`}</${Chart}>`); }
  if (has('mood')) { const l = daysOf(from, T).map((d) => H.lastMood(d)).filter(Boolean), good = l.filter((o) => o.value >= 4).length; cards.push(html`<${Chart} key="mood" id="mood" say=${`記了 ${l.length} 天，${good} 天是好天氣`}><${Moods} from=${from} to=${T} n=${n} /></${Chart}>`); }
  if (on.includes('med') && H.meds().length) { const l = H.meds().map((m) => ({ m, ...H.medRate(m, from) })).filter((x) => x.want); if (l.length) cards.push(html`<${Chart} key="med" id="med" say="有確認的次數"><ul class="he-count">${l.map(({ m, want, did }) => html`<li key=${m.id}><span>${m.title}</span><i><u style=${{ width: (did / want) * 100 + '%' }} /></i><b>${did}<small>/${want} 次</small></b></li>`)}</ul></${Chart}>`); }
  for (const id of ['move', 'steps']) if (has(id)) { const [a, b] = S(id), f = (v) => (id === 'move' ? fmtDuration(v) : Math.round(v).toLocaleString('en-US') + ' 步'); cards.push(html`<${Chart} key=${id} id=${id} say=${[`有記的日子平均 ${f(a.avg)}`, diffText(a.avg, b.avg, f)].filter(Boolean).join('，')}><${BarChart} direction="vertical" data=${points(id, from, T)} x="label" series=${one('matcha')} unit=${H.ITEM[id].unit} target=${{ value: H.goalOf(id), label: '目標' }} height=${170} valueLabels="none" bare /></${Chart}>`); }
  for (const id of ['weight', 'temp', 'heart', 'sugar']) if (has(id)) { const x = H.ITEM[id], a = H.stat(id, from), l = H.history(id).filter((o) => o.date >= from), f = l[0].value, z = l[l.length - 1].value, d = z - f, g = (v) => (+v).toFixed(x.digits || 0) + ' ' + x.unit; cards.push(html`<${Chart} key=${id} id=${id} say=${l.length > 1 ? `${g(a.min)} 到 ${g(a.max)}，這段日子${Math.abs(d) < 10 ** -(x.digits || 0) ? '差不多' : `${d > 0 ? '多' : '少'}了 ${g(Math.abs(d))}`}` : `只記過一次：${g(z)}`}>${l.length > 1 && html`<${LineChart} data=${points(id, from, T)} x="label" series=${one(id === 'weight' ? 'caramel' : 'strawberry')} unit=${x.unit} connect zero=${false} height=${170} bare />`}</${Chart}>`); }
  if (has('bp')) { const l = H.history('bp').filter((o) => o.date >= from), avg = (k) => Math.round(l.reduce((s, o) => s + o[k], 0) / l.length); cards.push(html`<${Chart} key="bp" id="bp" say=${`平均 ${avg('value')}/${avg('low')} mmHg，量了 ${l.length} 次`}>${l.length > 1 && html`<${LineChart} data=${l.map((o) => ({ label: short(o.date), 收縮: o.value, 舒張: o.low }))} x="label" series=${['收縮', '舒張']} unit="mmHg" zero=${false} height=${190} bare />`}</${Chart}>`); }
  return cards.length ? html`<div class="he-day">${cards}</div>` : html`<${Empty} icon="chart-column" title="這段日子還沒有紀錄" text="記幾天之後，這裡會看得出變化。" />`;
}
