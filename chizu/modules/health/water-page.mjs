// 喝水的每一天：換日期補記、最近喝多少。
import { html, useState } from '../../core/lib.mjs';
import { today } from '../../core/time.mjs';
import { BarChart } from '../../charts/bar.mjs';
import { Btn, Card, Chip, Field, List, Row, Section, Seg } from '../../core/ui.mjs';
import { usePane } from '../../core/router.mjs';
import { drank, onDay, prefs, savePrefs } from './data.mjs';
import { waterDays } from './summary.mjs';
import { DayNav, Frame } from './parts.mjs';
import { Glasses, openGoal, openWater } from './water.mjs';

const num = (n) => n.toLocaleString('en-US');
export default function WaterPage() {
  const [date, setDate] = useState(today()), [days, setDays] = useState(7), p = prefs(), pane = usePane(), total = drank(date), data = waterDays(days), got = data.filter((d) => d.value), avg = got.length ? Math.round(got.reduce((s, d) => s + d.value, 0) / got.length) : 0, drop = (v) => savePrefs((q) => { const cups = q.cups.filter((x) => x !== v); return { cups, cup: q.cup === v ? cups[0] : q.cup }; });
  return html`<${Frame} title="喝水" class="hl-n2"><${Card}><${DayNav} date=${date} onChange=${setDate} /><div class="hl-mid"><p class="hl-big"><b>${num(total)}</b> ml</p><small>${onDay('water', date).length ? `${onDay('water', date).length} 次` : '這天沒有記'}</small></div><${Glasses} date=${date} /><div class="hl-act"><${Btn} icon="plus" block onClick=${() => openWater({ date })}>${date === today() ? '記一次' : '補記一次'}</${Btn}></div></${Card}>
    <${Section} title="最近喝多少" action=${html`<${Seg} size="s" label="期間" value=${days} options=${[{ v: 7, label: '一週' }, { v: 30, label: '一個月' }, { v: 90, label: '三個月' }]} onChange=${setDays} />`}>${got.length ? html`<${Card}><${BarChart} bare data=${data} unit="ml" x="date" series=${[{ key: 'value', name: '喝水', color: 'sea' }]} target=${p.goal || undefined} valueLabels=${days === 7 ? 'all' : 'none'} height=${200} /><p class="hl-say">記了 ${got.length} 天，平均一天 <b>${num(avg)} ml</b></p></${Card}>` : html`<p class="hl-tip">這段時間還沒有紀錄。</p>`}</${Section}>
    <${Section} title="杯子與提醒"><${Card}><${List}><${Row} icon="target" title="一天的目標" meta=${p.goal ? num(p.goal) + ' ml' : '沒有訂'} onClick=${openGoal} /><${Row} icon="bell" title="提醒" meta=${p.remind.water.on ? `${p.remind.water.from}–${p.remind.water.to}` : '關'} onClick=${() => pane.go('#/health/setup/remind')} /></${List}><${Field} label="常用的杯子"><div class="hl-chips">${p.cups.map((v) => html`<${Chip} key=${v} on=${v === p.cup} onClick=${() => savePrefs({ cup: v })} onRemove=${p.cups.length > 1 ? () => drop(v) : undefined}>${num(v)} ml</${Chip}>`)}</div></${Field}></${Card}></${Section}></${Frame}>`;
}
