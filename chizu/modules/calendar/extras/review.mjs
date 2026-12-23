// 日程回顧：這段時間完成了多少、時間花在哪、哪些沒做。沒做的可以直接找新的時間。
import { html, useState, useMemo } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { titleOf } from '../../../core/registry.mjs';
import { occurrences } from '../../../core/agenda.mjs';
import { today, addDays, diffMinutes, startOfWeek, startOfMonth, fmtDuration, nowISO } from '../../../core/time.mjs';
import { sheet, Seg, Btn, Icon, toast } from '../../../core/ui.mjs';
import { CATS } from '../create/draft.mjs';
import { openEvent, openPlan } from '../open.mjs';
import { sayDay, saySpan, weekName, md, daysBetween } from '../create/words.mjs';

export function statsOf(from, to) {
  const all = occurrences(from, to, { all: true }), timed = all.filter((o) => !o.allDay), past = all.filter((o) => (o.allDay ? o.endAt < today() : Date.parse(o.endAt) <= Date.now())), len = (o) => Math.max(0, diffMinutes(o.startAt, o.endAt)), is = (s) => all.filter((o) => o.event.status === s);
  const kept = timed.filter((o) => o.event.status !== 'cancelled'), minutes = kept.reduce((n, o) => n + len(o), 0), cats = CATS.map((c) => { const l = kept.filter((o) => (o.event.category || 'other') === c.v); return { id: c.v, label: c.label, count: l.length, minutes: l.reduce((n, o) => n + len(o), 0) }; }).filter((c) => c.minutes).sort((a, b) => b.minutes - a.minutes);
  const open = past.filter((o) => !['done', 'cancelled'].includes(o.event.status || 'scheduled') && !o.allDay && o.event.category !== 'fun' && (o.event.followUp?.enabled || o.event.flexibility === 'flexible' || o.event.status === 'started')), started = kept.filter((o) => o.event.startedAt && o.event.startedAt.slice(0, 10) === o.date), ontime = started.filter((o) => diffMinutes(o.startAt, o.event.startedAt) <= 10).length;
  const days = daysBetween(from, to).map((d) => ({ date: d, minutes: kept.filter((o) => o.date === d).reduce((n, o) => n + len(o), 0) })), done = is('done').length, top = cats[0], busiest = [...days].sort((a, b) => b.minutes - a.minutes)[0];
  const text = !all.length ? '這段時間沒有日程。' : [`${sayDay(from, { plain: true })} 到 ${sayDay(to, { plain: true })} 有 ${kept.length} 個日程，一共 ${fmtDuration(minutes)}，標記完成 ${done} 個。`, top && `時間最多花在${top.label}（${fmtDuration(top.minutes)}）。`, busiest?.minutes && `最忙的是${sayDay(busiest.date)}，排了 ${fmtDuration(busiest.minutes)}。`, open.length && `還有 ${open.length} 個沒標記完成。`].filter(Boolean).join('');
  return { from, to, total: kept.length, minutes, done, cancelled: is('cancelled').length, cats, days, busiest: busiest?.minutes ? busiest : null, open: open.map((o) => ({ key: o.key, id: o.event.id, title: titleOf(o.event), date: o.date, startAt: o.startAt, endAt: o.endAt })), ontime: started.length > 2 ? Math.round((ontime / started.length) * 100) : null, text };
}
const SPANS = { week: ['這週', () => [startOfWeek(today()), addDays(startOfWeek(today()), 6)]], last: ['上週', () => [addDays(startOfWeek(today()), -7), addDays(startOfWeek(today()), -1)]], month: ['這個月', () => [startOfMonth(today()), today()]] };
export const review = (args = {}) => sheet(({ close }) => html`<${Review} first=${args.span} close=${close} />`, { title: '日程回顧', size: 'm' }).done;
function Review({ first, close }) {
  const [span, set] = useState(first || 'week'), [from, to] = SPANS[span][1](), rev = store.all('event'), r = useMemo(() => statsOf(from, to), [span, rev]), max = Math.max(60, ...r.days.map((d) => d.minutes)), top = Math.max(1, ...r.cats.map((c) => c.minutes));
  const keep = () => { const n = store.create('note', { title: `日程回顧 ${md(from)}–${md(to)}`, body: [r.text, '', ...r.cats.map((c) => `- ${c.label}：${fmtDuration(c.minutes)}（${c.count} 個）`), ...(r.open.length ? ['', '還沒完成：', ...r.open.map((o) => `- ${o.title}（${md(o.date)}）`)] : [])].join('\n'), createdAt: nowISO() }, { label: '把回顧存成筆記' }); toast('已存成筆記', { undo: true, icon: 'notebook-pen' }); return n; };
  return html`<div class="cm-panel"><${Seg} block label="哪段時間" value=${span} onChange=${set} options=${Object.entries(SPANS).map(([v, [label]]) => ({ v, label }))} />
    ${!r.total ? html`<p class="cm-none">這段時間沒有日程。</p>` : html`<p class="cm-big"><b>${fmtDuration(r.minutes) || '0 分'}</b><span>${r.total} 個日程，完成 ${r.done} 個${r.cancelled ? `，取消 ${r.cancelled} 個` : ''}${r.ontime !== null ? `，準時開始 ${r.ontime}%` : ''}</span></p>
    <section class="cm-sec"><h4>時間花在哪</h4><div class="cm-cats">${r.cats.map((c) => html`<div key=${c.id} class=${'c-' + c.id}><b>${c.label}</b><span><i style=${{ width: (c.minutes / top) * 100 + '%' }} /></span><small>${fmtDuration(c.minutes)}</small></div>`)}</div></section>
    ${r.days.length <= 7 && html`<section class="cm-sec"><h4>每天</h4><div class="cm-week">${r.days.map((d) => html`<div key=${d.date} title=${fmtDuration(d.minutes) || '沒有'}><span><i style=${{ height: (d.minutes / max) * 100 + '%' }} /></span><small>${weekName(d.date).slice(1)}</small></div>`)}</div></section>`}
    ${r.open.length > 0 && html`<section class="cm-sec"><h4>還沒標記完成<small>${r.open.length} 個</small></h4><div class="cm-stuck">${r.open.slice(0, 8).map((o) => html`<div key=${o.key}><span><b>${o.title}</b><small>${sayDay(o.date)} ${saySpan(o.startAt, o.endAt)}</small></span><${Btn} size="s" onClick=${() => { close(); openEvent(o.key); }}>打開</${Btn}><${Btn} size="s" onClick=${() => { close(); openPlan('free', { event: o.key }); }}>改時間</${Btn}></div>`)}</div></section>`}<button type="button" class="cm-mini" onClick=${keep}><${Icon} n="notebook-pen" />存成筆記</button>`}</div>`;
}
