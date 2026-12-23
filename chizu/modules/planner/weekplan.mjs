// 排這一週：上週沒做完的 → 這週有多少時間 → 三件重要的 → 三種排法挑一種。一步一個畫面，選了才寫進日曆。
import { html, useState, useMemo } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { today, daysOf, fmtDuration, timeOf, WEEK, weekday, nowISO } from '../../core/time.mjs';
import { Page, Btn, Icon, Check, Seg, Empty, toast, cx } from '../../core/ui.mjs';
import { minutesFor } from '../tasks/plan.mjs';
import { samples } from '../tasks/estimate.mjs';
import { periodOf, rangeOf, spanText, weekdayName } from './periods.mjs';
import { leftovers, pool, pickThree, weekPlans, applyPlan, weekRoom, setWeek, focusOf, whenText, nextWeek } from './week.mjs';
import { axisOf, allDayOf } from './day.mjs';
import { KindChip, RoomBar, roomWord, roughly } from './parts.mjs';
import { pickTask } from './picks.mjs';

const FATE = [{ v: 'do', label: '這週做' }, { v: 'later', label: '以後再說' }, { v: 'drop', label: '不做了' }];
export default function WeekPlan({ id }) {
  const pane = usePane(), now = periodOf('week', today()), week = id ? periodOf('week', rangeOf('week', id).from) : weekday(today()) >= 6 ? nextWeek(now) : now, left = useMemo(() => leftovers(week), [week]);
  const [step, setStep] = useState(left.length ? 'left' : 'room'), [fate, setFate] = useState({}), [three, setThree] = useState(null), [style, setStyle] = useState('spread'), [busy, setBusy] = useState(false), steps = [...(left.length ? ['left'] : []), 'room', 'three', 'plans'], i = steps.indexOf(step);
  const fateOf = (t) => fate[t.id] || 'do', back = i ? () => setStep(steps[i - 1]) : pane.back;
  const settle = () => {
    const later = left.filter((t) => fateOf(t) === 'later'), drop = left.filter((t) => fateOf(t) === 'drop'); if (!later.length && !drop.length) return;
    store.tx('整理上週沒做完的', () => { later.forEach((t) => store.update(t.id, { someday: true, start: null, plannedAt: null })); drop.forEach((t) => store.update(t.id, { status: 'cancelled' })); }); setFate({}); toast(`整理了 ${later.length + drop.length} 件`, { undo: true });
  };
  const next = () => { if (step === 'left') settle(); if (step === 'room' && !three) setThree(focusOf(week).length ? focusOf(week).filter((t) => t.status !== 'done').map((t) => t.id) : pickThree(week)); setStep(steps[i + 1]); };
  const carry = left.filter((t) => fateOf(t) === 'do' && store.get(t.id) && !store.get(t.id).someday && store.get(t.id).status !== 'cancelled').map((t) => t.id), ids = [...new Set([...(three || []), ...carry])];
  const plans = useMemo(() => (step === 'plans' ? weekPlans(ids, week) : []), [step, week]), plan = plans.find((p) => p.id === style) || plans[0];
  const use = async () => {
    setBusy(true); const before = focusOf(week).map((t) => t.id); setWeek(week, { focus: three || [], plannedAt: nowISO() });
    try { const r = plan?.items.length ? await applyPlan(plan) : { ids: [], undo: () => {} }; toast(r.ids.length ? `排進 ${r.ids.length} 個時間塊` : '這週的三件記下來了', { icon: 'calendar-check', undo: store.addUndo('排這一週', () => { r.undo(); setWeek(week, { focus: before }); }) }); pane.go('#/planner/week/' + week, { replace: true }); } catch (e) { toast(e.message, { tone: 'bad' }); setBusy(false); }
  };
  const last = step === 'plans', foot = html`<${Btn} kind="primary" size="l" block busy=${busy} disabled=${step === 'three' && !ids.length} onClick=${last ? use : next}>${last ? (plan?.items.length ? `用「${plan.name}」寫進日曆` : '就先記下這三件') : '下一步'}</${Btn}>`;
  return html`<${Page} class="pl is-flow" back=${back} foot=${foot} title=${week === now ? '排這一週' : week === nextWeek(now) ? '排下一週' : '排一週'} sub=${spanText(rangeOf('week', week))}>
    <ol class="pl-step" aria-label=${`第 ${i + 1} 步，共 ${steps.length} 步`}>${steps.map((s, k) => html`<li key=${s} class=${cx(k < i && 'is-done', k === i && 'is-on')} />`)}</ol>
    <div class="pl-flow">${step === 'left' ? html`<${Left} list=${left} fateOf=${fateOf} set=${(t, v) => setFate({ ...fate, [t.id]: v })} />` : step === 'room' ? html`<${Room} week=${week} />` : step === 'three' ? html`<${Three} week=${week} picks=${three || []} set=${setThree} carry=${carry} />` : html`<${Plans} week=${week} plans=${plans} plan=${plan} pick=${setStyle} narrow=${pane.size === 'narrow'} />`}</div></${Page}>`;
}
const Left = ({ list, fateOf, set }) => html`<h2>這 ${list.length} 件還沒做完，要怎麼辦？</h2><div class="pl-fate">${list.map((t) => html`<div key=${t.id} class=${'is-' + fateOf(t)}><span><b>${titleOf(t)}</b><small>${whenText(t)}</small></span><${Seg} size="s" label=${`「${titleOf(t)}」怎麼辦`} value=${fateOf(t)} options=${FATE} onChange=${(v) => set(t, v)} /></div>`)}</div>`;
const brief = (t) => (t.length > 13 ? t.slice(0, 12) + '…' : t);
/** 那天已經有的，寫得出名字才知道忙的是什麼 */
const already = (date) => { const l = [...allDayOf(date), ...axisOf(date)].map((o) => (o.allDay ? '' : timeOf(o.startAt) + ' ') + brief(titleOf(o.event))); return l.slice(0, 3).join('・') + (l.length > 3 ? `・還有 ${l.length - 3} 件` : ''); };
function Room({ week }) {
  const days = weekRoom(week), total = days.reduce((n, d) => n + d.room, 0), top = Math.max(300, ...days.map((d) => d.busy + d.planned + d.room));
  if (!days.length) return html`<${Empty} icon="calendar-x" title="這一週已經過完了" text="換到下一週再排。" />`;
  return html`<h2>${total ? `這週還能排 ${roughly(total)}` : '這週已經排滿了'}</h2><div class="pl-room">${days.map((d) => html`<div key=${d.date}><b class=${cx(d.date === today() && 'is-today')}>${d.date === today() ? '今天' : '週' + WEEK[weekday(d.date) % 7]}<small class="num">${+d.date.slice(5, 7)}/${+d.date.slice(8)}</small></b><span><${RoomBar} d=${d} max=${top} /><small>${roomWord(d)}</small>${already(d.date) && html`<small class="pl-has">${already(d.date)}</small>`}</span><${KindChip} date=${d.date} /></div>`)}</div><p class="pl-key"><i class="is-full" />已經有的<i class="is-room" />還能排的</p>`;
}
function Three({ week, picks, set, carry }) {
  const list = pool(week, [...picks, ...carry]), hist = useMemo(() => samples(), []), by = new Map(list.map((x) => [x.t.id, x])), chosen = picks.map((id) => by.get(id) || (store.peek(id) && { t: store.peek(id), why: '' })).filter(Boolean), rest = list.filter((x) => !picks.includes(x.t.id)).slice(0, 8), toggle = (id) => { if (picks.includes(id)) return set(picks.filter((x) => x !== id && !store.peek(x)?.blockedBy?.includes(id))); if (picks.length >= 3) return toast('最多三件，先拿掉一件再放', { icon: 'star' }); set([...picks, id]); };
  const add = async (e) => { const id = await pickTask(e.currentTarget, { list: () => rest, seed: { start: rangeOf('week', week).from > today() ? rangeOf('week', week).from : today() } }); if (id && !picks.includes(id)) toggle(id); }, row = (x, on) => html`<label key=${x.t.id} class=${cx(on && 'is-on')}><${Check} on=${on} label=${`挑「${titleOf(x.t)}」`} onChange=${() => toggle(x.t.id)} /><span><b>${titleOf(x.t)}</b><small>${[x.why, fmtDuration(minutesFor(x.t, hist))].filter(Boolean).join('・')}</small></span></label>`;
  return html`<header class="pl-r-h"><h2>最重要的三件</h2><span class="cz-side num">${picks.length} / 3</span></header><div class="pl-three">${chosen.map((x) => row(x, true))}${picks.length < 3 && html`<button type="button" class="pl-hole" onClick=${add}><i />寫一件，或從下面挑</button>`}</div>
    ${rest.length > 0 && html`<h3>也可以挑這些</h3><div class="pl-three is-rest">${rest.map((x) => row(x, false))}</div>`}${carry.length > 0 && html`<p class="pl-tip">剛剛留下來的 ${carry.length} 件也會一起排。</p>`}`;
}
function Plans({ week, plans, plan, pick, narrow }) {
  if (!plans.length) return html`<${Empty} icon="calendar-check" title="沒有要排時間的事" text="三件重要的會記在這一週上面。" />`;
  const top = Math.max(60, ...plans.flatMap((p) => p.days.map((d) => d.minutes))), { from, to } = rangeOf('week', week), span = daysOf(from > today() ? from : today(), to);
  return html`<h2>哪一種比較像你？</h2>${narrow && html`<${Seg} block label="排法" value=${plan.id} options=${plans.map((p) => ({ v: p.id, label: p.name }))} onChange=${pick} />`}<div class="pl-plans">${(narrow ? [plan] : plans).map((p) => html`<${PlanCard} key=${p.id} p=${p} span=${span} on=${p.id === plan.id} top=${top} onPick=${() => pick(p.id)} />`)}</div>`;
}
function PlanCard({ p, span, on, top, onPick }) {
  const days = [...new Set(p.items.map((x) => x.date))], much = new Map(p.days.map((d) => [d.date, d.minutes]));
  return html`<section class=${cx('pl-plan', on && 'is-on')} onClick=${onPick}><button type="button" aria-pressed=${on}><b>${p.name}</b><small>${p.sameAs ? '和「' + p.sameAs + '」排出來一樣' : p.desc}</small></button><div class="pl-plan-b" aria-hidden="true">${span.map((d) => html`<span key=${d}><i style=${{ height: Math.max(4, ((much.get(d) || 0) / top) * 100) + '%' }} class=${much.get(d) ? '' : 'is-0'} /><small>${WEEK[weekday(d) % 7]}</small></span>`)}</div>
    ${days.map((d) => html`<div key=${d} class="pl-plan-d"><h4>${weekdayName(d)}<small class="num">${+d.slice(5, 7)}/${+d.slice(8)}</small></h4>${p.items.filter((x) => x.date === d).map((x) => html`<p key=${x.startAt}><time class="num">${timeOf(x.startAt)}</time><span>${x.draft.title}</span><small class="num">${fmtDuration(x.minutes)}</small></p>`)}</div>`)}
    ${p.failed.length > 0 && html`<p class="pl-tip"><${Icon} n="triangle-alert" />${[...new Set(p.failed.map((f) => f.draft.title))].map((x) => `「${x}」`).join('')}這週排不下。可以少挑一件，或把時間改短。</p>`}</section>`;
}

