// 分析：照現在的速度什麼時候做完、哪裡塞住、花了多少時間、估得準不準。沒有資料的部分就不畫。
import { html, useMemo } from '../../core/lib.mjs';
import { Btn, Section, Empty, Icon } from '../../core/ui.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today, fmtShort, fmtDuration, addDays, startOfWeek, ymd, toDate, diffDays } from '../../core/time.mjs';
import { LineChart, BarChart, StatTile, StatRow } from '../../charts/index.mjs';
import { burnUp, paceOf, flowOf, hoursOf } from './data.mjs';
import { risksOf } from './risk.mjs';
import { openTask } from './detail.mjs';
import { openReport } from './report.mjs';

const hours = (m) => Math.round((m / 60) * 10) / 10;
export function Analysis({ p, list, s }) {
  const T = today(), key = list.map((t) => t.id + (t.version || t.updatedAt)).join(), d = useMemo(() => ({ line: burnUp(p, list, T), pace: paceOf(p, list, T), flow: flowOf(p, list, T), time: hoursOf(p, list), risks: risksOf(p, list, T).filter((r) => r.id !== 'stuck') }), [p, key, T]); if (!list.length) return html`<${Empty} icon="chart-line" title="還沒有東西可以分析" text="放進任務、做完幾件之後，這裡就會有內容。" />`;
  const { pace, flow, time, risks } = d, weeks = weekly(time.sessions, T);
  return html`<div class="pj-an"><${StatRow} min=${150}><${StatTile} label="完成" value=${s.done} unit=${`/ ${s.total} 件`} hint=${`${Math.round(s.percent * 100)}%${s.elapsed !== null ? `，時間過了 ${Math.round(s.elapsed * 100)}%` : ''}`} /><${StatTile} label="照這個速度做完" value=${!s.open ? 0 : pace.date ? diffDays(T, pace.date) : null} unit=${s.open ? '天後' : '天'} hint=${!s.open ? '都做完了' : pace.date ? `${fmtShort(pace.date)}，${pace.late === null ? `一週大約 ${Math.round(pace.perWeek * 10) / 10} 件` : pace.late > 0 ? `比期限晚 ${pace.late} 天` : pace.late === 0 ? '剛好在期限那天' : `比期限早 ${-pace.late} 天`}` : '四週內做完兩件才算得出來'} /><${StatTile} label="過期和卡住" value=${s.late.length + s.stuck.length} unit="件" hint=${s.late.length || s.stuck.length ? `過期 ${s.late.length}，卡住 ${s.stuck.length}` : '都沒有'} /><${StatTile} label="花的時間" value=${hours(time.minutes)} unit="小時" hint=${time.left ? `剩下的估 ${fmtDuration(time.left)}` : ''} /></${StatRow}>
    ${risks.length > 0 && html`<${Section} title="可能的風險">${risks.map((r) => html`<${Risk} key=${r.id} p=${p} r=${r} />`)}</${Section}>`}
    ${d.line.length > 2 && html`<${LineChart} title="做完的件數追上全部了嗎" unit="件" data=${d.line} x="date" y=${['做完', '全部']} height=${220} />`}
    <div class="pj-an-2"><${BarChart} title="每一欄有幾件" unit="件" data=${flow.rows.map((r) => ({ 欄: r.name, 件數: r.count }))} x="欄" y="件數" direction="horizontal" />${weeks.some((w) => w.小時) ? html`<${BarChart} title="每週花的時間" unit="小時" data=${weeks} x="週" y="小時" direction="vertical" />` : html`<div class="pj-an-n"><h3>每週花的時間</h3><p class="pj-quiet">在任務裡按「時間」，或用專注計時，這裡就會有。</p></div>`}</div>
    ${s.stuck.length > 0 && html`<${Section} title="卡住的">${s.stuck.map(({ task, why }) => html`<${Line} key=${task.id} p=${p} t=${task} end=${why} />`)}</${Section}>`}
    ${flow.longest.length > 0 && html`<${Section} title="停最久的">${flow.longest.map(({ task, column, days }) => html`<${Line} key=${task.id} p=${p} t=${task} end=${`在「${column.name}」${days} 天`} />`)}</${Section}>`}
    ${time.both.length > 0 && html`<${Section} title="預估和實際"><${Compare} p=${p} rows=${time.both} /></${Section}>`}
    <${Btn} icon="file-text" class="pj-an-r" onClick=${() => openReport(p)}>整理成進度報告</${Btn}></div>`;
}
// 牽涉到哪件任務就點得進去；好幾件時打開最前面那件
const Risk = ({ p, r }) => { const body = html`<${Icon} n=${r.level === 'bad' ? 'triangle-alert' : 'info'} class=${r.level === 'bad' ? 'is-bad' : ''} /><span>${r.text}</span>`; return r.tasks.length ? html`<button type="button" class="pj-al is-risk" onClick=${() => openTask(p.id, r.tasks[0].id)}>${body}</button>` : html`<p class="pj-al is-risk">${body}</p>`; };
const Line = ({ p, t, end }) => html`<button type="button" class="pj-al" onClick=${() => openTask(p.id, t.id)}><span>${titleOf(t)}</span><small>${end}</small></button>`;
function weekly(sessions, T) { const first = startOfWeek(T), out = []; for (let i = 5; i >= 0; i--) { const a = addDays(first, -7 * i), b = addDays(a, 7); out.push({ 週: i ? fmtShort(a) : '這週', 小時: hours(sessions.filter((x) => { const d = ymd(toDate(x.startAt)); return d >= a && d < b; }).reduce((n, x) => n + (x.minutes || 0), 0)) }); } return out; }
function Compare({ p, rows }) {
  const est = rows.reduce((n, r) => n + r.estimate, 0), real = rows.reduce((n, r) => n + r.spent, 0), k = real / est, max = Math.max(...rows.flatMap((r) => [r.estimate, r.spent]));
  return html`<p class="pj-quiet">${Math.abs(k - 1) < 0.1 ? '估得很準。' : k > 1 ? `平均要花預估的 ${Math.round(k * 10) / 10} 倍，下次可以多留一點。` : `平均只花預估的 ${Math.round(k * 100)}%。`}</p><div class="pj-cmp" role="table" aria-label="預估和實際"><div role="row"><span role="columnheader">任務</span><span role="columnheader">預估</span><span role="columnheader">實際</span></div>${rows.slice().sort((a, b) => b.spent / b.estimate - a.spent / a.estimate).slice(0, 12).map((r) => html`<button type="button" role="row" key=${r.id} onClick=${() => openTask(p.id, r.id)}><span role="cell">${r.title}<i aria-hidden="true"><u style=${{ width: `${(r.estimate / max) * 100}%` }} /><b class=${r.spent > r.estimate * 1.1 ? 'is-over' : ''} style=${{ width: `${(r.spent / max) * 100}%` }} /></i></span><small role="cell">${fmtDuration(r.estimate)}</small><small role="cell">${fmtDuration(r.spent)}</small></button>`)}</div>`;
}
