// 日程回顧：這段時間完成了多少、時間花在哪、原本排的和實際做的差多少、哪些沒做。沒做的可以直接找新的時間。
import { html, useState, useMemo } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { titleOf } from '../../../core/registry.mjs';
import { occurrences } from '../../../core/agenda.mjs';
import { today, addDays, diffMinutes, startOfWeek, startOfMonth, fmtDuration, nowISO } from '../../../core/time.mjs';
import { sheet, Seg, Btn, Icon, toast } from '../../../core/ui.mjs';
import { CATS } from '../create/draft.mjs';
import { openEvent, openPlan } from '../open.mjs';
import { sayDay, saySpan, weekName, md, daysBetween, localDay, localTime } from '../create/words.mjs';

// ---------- 原本和實際 ----------
const FAR = 720, SAME = 5, FEW = 6;                                                  // 差超過半天的，多半是隔天才想到來標記，不拿來算平均；五分鐘內當成一樣
const sayGap = (n, verb) => (Math.abs(n) < SAME ? `照時間${verb}` : `${n > 0 ? '晚' : '早'} ${fmtDuration(Math.abs(n))}${verb}`);
/** 一次日程原本排幾點、實際幾點開始和做完；都沒有按過的是 null。延後過的，跟最早排的那個時間比 */
export function actualOf(o) {
  const ev = o.event, was = ev.planned?.startAt && localDay(ev.planned.startAt) === localDay(o.startAt) ? ev.planned : o, start = ev.startedAt || null, end = (ev.status === 'done' && ev.doneAt) || null; if (o.allDay || ev.status === 'cancelled' || (!start && !end)) return null;
  const late = start ? diffMinutes(was.startAt, start) : null, over = end ? diffMinutes(was.endAt, end) : null, near = (n) => n !== null && Math.abs(n) <= FAR;
  return { key: o.key, id: ev.id, title: titleOf(ev), date: localDay(was.startAt), planStart: was.startAt, planEnd: was.endAt, start, end, startDiff: near(late) ? late : null, endDiff: near(over) ? over : null, say: [near(late) && sayGap(late, '開始'), near(over) && sayGap(over, '做完'), end && !near(over) && `${sayDay(localDay(end), { plain: true })}才標記`].filter(Boolean).join('，') };
}
const clock = (r) => { const t = (iso) => (localDay(iso) === r.date ? localTime(iso) : `${md(localDay(iso))} ${localTime(iso)}`); return [r.start ? `${t(r.start)} 開始` : '', r.end ? `${t(r.end)} 做完` : ''].filter(Boolean).join('，'); };
/** 一句平均：「平均晚 40 分開始，晚 2 小時做完」。只有一件就不算平均 */
export function averageOf(rows) {
  const mean = (k) => { const l = rows.map((r) => r[k]).filter((n) => n !== null); return l.length > 1 ? Math.round(l.reduce((a, b) => a + b, 0) / l.length) : null; }, a = mean('startDiff'), b = mean('endDiff');
  const parts = [a !== null && sayGap(a, '開始'), b !== null && sayGap(b, '做完')].filter(Boolean); return parts.length ? `平均${parts.join('，')}` : '';
}
export const sayActual = (r) => `${r.title}（${sayDay(r.date, { plain: true })}）：原本 ${saySpan(r.planStart, r.planEnd)}，實際 ${clock(r)}${r.say ? `，${r.say}` : ''}`;

export function statsOf(from, to) {
  const all = occurrences(from, to, { all: true }), timed = all.filter((o) => !o.allDay), past = all.filter((o) => (o.allDay ? o.endAt < today() : Date.parse(o.endAt) <= Date.now())), len = (o) => Math.max(0, diffMinutes(o.startAt, o.endAt)), is = (s) => all.filter((o) => o.event.status === s);
  const kept = timed.filter((o) => o.event.status !== 'cancelled'), minutes = kept.reduce((n, o) => n + len(o), 0), cats = CATS.map((c) => { const l = kept.filter((o) => (o.event.category || 'other') === c.v); return { id: c.v, label: c.label, count: l.length, minutes: l.reduce((n, o) => n + len(o), 0) }; }).filter((c) => c.minutes).sort((a, b) => b.minutes - a.minutes);
  const open = past.filter((o) => !['done', 'cancelled'].includes(o.event.status || 'scheduled') && !o.allDay && o.event.category !== 'fun' && (o.event.followUp?.enabled || o.event.flexibility === 'flexible' || o.event.status === 'started')), actual = all.map(actualOf).filter(Boolean).reverse(), average = averageOf(actual);
  const days = daysBetween(from, to).map((d) => ({ date: d, minutes: kept.filter((o) => o.date === d).reduce((n, o) => n + len(o), 0) })), done = is('done').length, top = cats[0], busiest = [...days].sort((a, b) => b.minutes - a.minutes)[0];
  const text = !all.length ? '這段時間沒有日程。' : [`${sayDay(from, { plain: true })} 到 ${sayDay(to, { plain: true })} 有 ${kept.length} 個日程，一共 ${fmtDuration(minutes)}，標記完成 ${done} 個。`, top && `時間最多花在${top.label}（${fmtDuration(top.minutes)}）。`, busiest?.minutes && `最忙的是${sayDay(busiest.date)}，排了 ${fmtDuration(busiest.minutes)}。`, actual.length && `有 ${actual.length} 個記下了實際時間${average ? `，${average}` : `：${sayActual(actual[0])}`}。`, open.length && `還有 ${open.length} 個沒標記完成。`].filter(Boolean).join('');
  return { from, to, total: kept.length, minutes, done, cancelled: is('cancelled').length, cats, days, busiest: busiest?.minutes ? busiest : null, open: open.map((o) => ({ key: o.key, id: o.event.id, title: titleOf(o.event), date: o.date, startAt: o.startAt, endAt: o.endAt })), actual, average, text };
}
const SPANS = { week: ['這週', () => [startOfWeek(today()), addDays(startOfWeek(today()), 6)]], last: ['上週', () => [addDays(startOfWeek(today()), -7), addDays(startOfWeek(today()), -1)]], month: ['這個月', () => [startOfMonth(today()), today()]] };
/** 對照清單：最近的在上面，太多就先收起來 */
function Actual({ rows, average, close }) {
  const [all, setAll] = useState(false), list = all ? rows : rows.slice(0, FEW);
  return html`<section class="cm-sec"><h4>原本和實際<small>${rows.length} 個</small></h4>${average && html`<p class="cm-ok is-soft"><${Icon} n="clock" />${average}</p>`}<div class="cm-real">${list.map((r) => html`<button type="button" key=${r.key} onClick=${() => { close(); openEvent(r.key); }}><span><b>${r.title}</b><small>${sayDay(r.date, { plain: true })}</small></span><dl><dt>原本</dt><dd>${saySpan(r.planStart, r.planEnd)}</dd><dt>實際</dt><dd>${clock(r)}</dd></dl>${r.say && html`<i>${r.say.split('，').map((x, i) => [i > 0 && html`<br />`, x])}</i>`}</button>`)}</div>${rows.length > FEW && html`<button type="button" class="cm-mini" onClick=${() => setAll(!all)}>${all ? '收起來' : `看全部 ${rows.length} 個`}</button>`}</section>`;
}
export const review = (args = {}) => sheet(({ close }) => html`<${Review} first=${args.span} close=${close} />`, { title: '日程回顧', size: 'm' }).done;
function Review({ first, close }) {
  const [span, set] = useState(first || 'week'), [from, to] = SPANS[span][1](), rev = store.all('event'), r = useMemo(() => statsOf(from, to), [span, rev]), max = Math.max(60, ...r.days.map((d) => d.minutes)), top = Math.max(1, ...r.cats.map((c) => c.minutes));
  const keep = () => { const n = store.create('note', { title: `日程回顧 ${md(from)}–${md(to)}`, body: [r.text, '', ...r.cats.map((c) => `- ${c.label}：${fmtDuration(c.minutes)}（${c.count} 個）`), ...(r.actual.length ? ['', '原本和實際：', ...r.actual.map((x) => `- ${sayActual(x)}`)] : []), ...(r.open.length ? ['', '還沒完成：', ...r.open.map((o) => `- ${o.title}（${md(o.date)}）`)] : [])].join('\n'), createdAt: nowISO() }, { label: '把回顧存成筆記' }); toast('已存成筆記', { undo: true, icon: 'notebook-pen' }); return n; };
  return html`<div class="cm-panel"><${Seg} block label="哪段時間" value=${span} onChange=${set} options=${Object.entries(SPANS).map(([v, [label]]) => ({ v, label }))} />
    ${!r.total ? html`<p class="cm-none">這段時間沒有日程。</p>` : html`<p class="cm-big"><b>${fmtDuration(r.minutes) || '0 分'}</b><span>${r.total} 個日程，完成 ${r.done} 個${r.cancelled ? `，取消 ${r.cancelled} 個` : ''}</span></p>
    <section class="cm-sec"><h4>時間花在哪</h4><div class="cm-cats">${r.cats.map((c) => html`<div key=${c.id} class=${'c-' + c.id}><b>${c.label}</b><span><i style=${{ width: (c.minutes / top) * 100 + '%' }} /></span><small>${fmtDuration(c.minutes)}</small></div>`)}</div></section>
    ${r.days.length <= 7 && html`<section class="cm-sec"><h4>每天</h4><div class="cm-week">${r.days.map((d) => html`<div key=${d.date} title=${fmtDuration(d.minutes) || '沒有'}><span><i style=${{ height: (d.minutes / max) * 100 + '%' }} /></span><small>${weekName(d.date).slice(1)}</small></div>`)}</div></section>`}
    ${r.actual.length > 0 && html`<${Actual} rows=${r.actual} average=${r.average} close=${close} />`}
    ${r.open.length > 0 && html`<section class="cm-sec"><h4>還沒標記完成<small>${r.open.length} 個</small></h4><div class="cm-stuck">${r.open.slice(0, 8).map((o) => html`<div key=${o.key}><span><b>${o.title}</b><small>${sayDay(o.date)} ${saySpan(o.startAt, o.endAt)}</small></span><${Btn} size="s" onClick=${() => { close(); openEvent(o.key); }}>打開</${Btn}><${Btn} size="s" onClick=${() => { close(); openPlan('free', { event: o.key }); }}>改時間</${Btn}></div>`)}</div></section>`}<button type="button" class="cm-mini" onClick=${keep}><${Icon} n="notebook-pen" />存成筆記</button>`}</div>`;
}
