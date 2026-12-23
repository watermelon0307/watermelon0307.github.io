// 一種量測一頁：最近一次、變化、每一筆。只跟自己以前比。
import { html, useState } from '../../core/lib.mjs';
import { daysOf, fmtDate, fmtRelDay, timeOf } from '../../core/time.mjs';
import { LineChart } from '../../charts/line.mjs';
import { BarChart } from '../../charts/bar.mjs';
import { Btn, Card, Empty, List, Row, Section, Seg } from '../../core/ui.mjs';
import { usePane } from '../../core/router.mjs';
import { lastOf, listOf, prefs, savePrefs, turnOn } from './data.mjs';
import { FACES, MEASURES, oddMeasure, shown, withUnit } from './measures.mjs';
import { span } from './summary.mjs';
import { Frame } from './parts.mjs';
import { openMeasure } from './measure-form.mjs';

const RANGE = [{ v: 30, label: '一個月' }, { v: 90, label: '三個月' }, { v: 365, label: '一年' }, { v: 0, label: '全部' }], STEP = 40;
export default function MeasurePage({ path }) {
  const type = path[1], m = MEASURES[type], pane = usePane(), [days, setDays] = useState(30), [n, setN] = useState(STEP);
  if (!m) return html`<${Frame} title="沒有這種紀錄"><${Empty} icon="circle-help" title="沒有這種紀錄" action=${html`<${Btn} onClick=${() => pane.go('#/health/setup')}>看可以記哪些</${Btn}>`} /></${Frame}>`;
  const all = listOf(type), last = lastOf(type), [from] = span(days || 1), list = days ? all.filter((o) => o.date >= from) : all, odd = oddMeasure(type, all), off = !prefs().on.includes(type), more = [off ? { label: '放到健康首頁', icon: 'eye', run: () => turnOn(type) } : { label: '從健康首頁收起來', icon: 'eye-off', run: () => savePrefs((p) => ({ on: p.on.filter((x) => x !== type) })) }, { label: '匯入紀錄', icon: 'download', run: () => pane.go('#/health/import') }];
  return html`<${Frame} title=${m.name} more=${more} class="hl-n2" actions=${html`<${Btn} kind="primary" size="s" icon="plus" onClick=${() => openMeasure(type)}>記一次</${Btn}>`}>${!last ? html`<${Card}><${Empty} icon=${m.icon} title=${`還沒有${m.name}紀錄`} text="記過幾次，就看得到自己的變化。" action=${html`<${Btn} onClick=${() => openMeasure(type)}>記第一次</${Btn}>`} /></${Card}>` : html`<${Card}><div class="hl-top"><p class="hl-big"><b>${shown(type, last)}</b> ${m.unit}</p><span class="hl-goal">${fmtRelDay(last.date)}${last.at ? ' ' + timeOf(last.at) : ''}</span></div>${odd && html`<p class="hl-tip">${odd.usual}</p>`}<div class="hl-rng"><${Seg} size="s" label="期間" value=${days} options=${RANGE} onChange=${setDays} /></div><${Chart} type=${type} list=${list} from=${days ? from : null} /></${Card}>
    <${Section} title="每一筆"><${Card} class="hl-books"><${List}>${[...all].reverse().slice(0, n).map((o) => html`<${Row} key=${o.id} icon=${m.scale ? FACES.find((f) => f.v === o.value)?.icon : undefined} title=${withUnit(type, o)} sub=${[fmtDate(o.date), o.at && timeOf(o.at), o.note].filter(Boolean).join('　')} onClick=${() => openMeasure(type, o)} />`)}${all.length > n && html`<${Btn} kind="plain" block onClick=${() => setN(n + STEP * 3)}>再看 ${all.length - n} 筆</${Btn}>`}</${List}></${Card}></${Section}>`}</${Frame}>`;
}
function Chart({ type, list, from }) {
  const m = MEASURES[type], only = (color) => [{ key: 'value', name: m.name, color }]; if (list.length < 2) return html`<p class="hl-tip">${list.length ? '再記一次，就能看變化。' : '這段時間沒有紀錄。'}</p>`;
  if (m.bar) { const sum = new Map(); for (const o of list) sum.set(o.date, (sum.get(o.date) || 0) + o.value); const [a, b] = [from || list[0].date, span(1)[1]]; return html`<${BarChart} bare data=${daysOf(a, b).map((date) => ({ date, value: sum.get(date) ?? null }))} unit=${m.unit} x="date" series=${only('matcha')} avg valueLabels="none" height=${200} />`; }
  if (m.scale) return html`<${LineChart} bare data=${list.map((o) => ({ date: o.at || o.date, value: o.value }))} x="date" series=${only('taro')} min=${1} max=${5} points connect format=${(v) => FACES[Math.round(v) - 1]?.label || ''} height=${200} />`;
  const data = list.map((o) => (m.two ? { date: o.at || o.date, 收縮壓: o.value, 舒張壓: o.value2 } : { date: o.at || o.date, value: o.value }));
  return html`<${LineChart} bare=${!m.two} data=${data} ...${m.two ? { x: 'date', series: [{ key: '收縮壓', name: '收縮壓', color: 'strawberry' }, { key: '舒張壓', name: '舒張壓', color: 'sea' }] } : { x: 'date', series: only(type === 'temp' || type === 'pulse' ? 'strawberry' : 'sea') }} unit=${m.unit} zero=${false} connect points=${list.length < 40} smooth=${false} height=${220} />`;
}
