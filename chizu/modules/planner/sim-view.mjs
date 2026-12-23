// 試算完成日：每天多做一點、少做一件，完成的日子會怎麼變。拉一拉就看得到，不會動到真的資料。
import { html, useState, useMemo } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today, addDays, diffDays, fmtDate, fmtShort, fmtDuration, WEEK } from '../../core/time.mjs';
import { Page, IconBtn, Btn, Check, Slider, Empty, Icon, cx } from '../../core/ui.mjs';
import { gather, simulate } from './sim.mjs';
import { dayText } from './periods.mjs';
import { goalOf } from './goals.mjs';

const say = (m) => (m === 0 ? '和現在一樣' : `每天${m > 0 ? '多' : '少'} ${fmtDuration(Math.abs(m))}`);
export default function Simulator({ query = {} }) {
  const pane = usePane(), goal = goalOf(query.goal), { items, days } = useMemo(() => gather({ goalId: goal?.id }), [goal?.id, today()]), [extra, setExtra] = useState(0), [skip, setSkip] = useState([]), [rest, setRest] = useState([]), [all, setAll] = useState(false);
  const base = useMemo(() => simulate(items, days), [items, days]), now = useMemo(() => simulate(items, days, { extra, skip, restDays: rest }), [items, days, extra, skip, rest]), moved = base.finish && now.finish ? diffDays(now.finish, base.finish) : 0, same = !extra && !skip.length && !rest.length, reset = () => { setExtra(0); setSkip([]); setRest([]); };
  if (!items.length) return html`<${Page} title="試算完成日" back=${pane.back}><${Empty} icon="chart-line" title="沒有可以試算的事" text=${goal ? '這個目標底下還沒有待辦，先拆成幾步。' : '還沒做完的待辦會出現在這裡。'} action=${html`<${Btn} onClick=${() => (goal ? pane.go(`#/planner/goal/${goal.id}?split=1`) : pane.go('#/tasks'))}>${goal ? '去拆成幾步' : '去寫待辦'}</${Btn}>`} /></${Page}>`;
  const end = [base.finish, now.finish].filter(Boolean).sort().at(-1) || addDays(today(), 60), span = Math.max(7, diffDays(today(), end)), at = (d) => (d ? Math.max(2, Math.min(100, (diffDays(today(), d) / span) * 100)) + '%' : '100%'), show = all ? items : items.slice(0, 12);
  return html`<${Page} class="pl is-sim" title="試算完成日" sub=${goal ? titleOf(goal) : `還沒做完的 ${items.length} 件`} back=${pane.back} actions=${!same && html`<${IconBtn} n="rotate-ccw" label="回到現在的樣子" onClick=${reset} />`}>
    <div class="pl-two"><section class="pl-out"><div class="pl-sim"><p>${now.finish ? (now.finish === today() ? '今天就會做完' : `${fmtDate(now.finish)} 做完`) : '照這樣做不完，每天要多留一點時間'}</p><small class=${cx(moved > 0 && 'is-good')}>${same ? '照現在每天的空檔算' : !now.finish ? '' : moved > 0 ? `比現在早 ${moved} 天` : moved < 0 ? `比現在晚 ${-moved} 天` : '和現在同一天'}</small></div>
        <div class="pl-track" aria-hidden="true"><div><span>現在</span><i><em style=${{ width: at(base.finish) }} /></i><small class="num">${base.finish ? dayText(base.finish) : '—'}</small></div><div class="is-new"><span>假設</span><i><em style=${{ width: at(now.finish) }} /></i><small class="num">${now.finish ? dayText(now.finish) : '—'}</small></div></div>
        <div class="pl-knob"><header><b>每天的時間</b><span>${say(extra)}</span></header><${Slider} label="每天多或少多久" min=${-120} max=${240} step=${30} value=${extra} onChange=${setExtra} /></div>
        <div class="pl-knob"><header><b>哪幾天休息</b></header><div class="pl-wd">${[1, 2, 3, 4, 5, 6, 7].map((d) => html`<button type="button" key=${d} aria-pressed=${rest.includes(d)} class=${cx(rest.includes(d) && 'is-on')} onClick=${() => setRest(rest.includes(d) ? rest.filter((x) => x !== d) : [...rest, d])}>${WEEK[d % 7]}</button>`)}</div></div></section>
      <section class="pl-items"><header class="pl-r-h"><h2>要做的事</h2><span class="cz-side">拿掉勾就是先不做</span></header>${show.map((x) => { const off = skip.includes(x.id), day = now.at.get(x.id), late = now.late.includes(x.id); return html`<label key=${x.id} class=${cx(off && 'is-off')}><${Check} on=${!off} label=${`做「${x.title}」`} onChange=${(v) => setSkip(v ? skip.filter((y) => y !== x.id) : [...skip, x.id])} /><span><b>${x.title}</b><small>${fmtDuration(x.minutes)}${x.guessed ? '（抓的）' : ''}${x.due ? `・${fmtShort(x.due)} 前` : ''}</small></span><time class=${cx('num', late && 'is-late')}>${off ? '' : day ? fmtShort(day) : '—'}${late && html`<${Icon} n="triangle-alert" title="會比期限晚" />`}</time></label>`; })}${items.length > 12 && html`<button type="button" class="pl-fold" onClick=${() => setAll(!all)}>${all ? '收起來' : `還有 ${items.length - 12} 件`}</button>`}</section></div></${Page}>`;
}
