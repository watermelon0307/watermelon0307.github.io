// 把事情拆進行程：列出要做的事和各要多久，看三種排法並排比較，選一種才建立。待辦排進去後會連著原本的待辦。
import { html, useState, useMemo } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { titleOf } from '../../../core/registry.mjs';
import { scheduleOpts, openTasks, calTz } from '../../../core/agenda.mjs';
import { today, addDays, nowISO, fmtDuration, dateOf } from '../../../core/time.mjs';
import { nlContext } from '../../../ai/rules.mjs';
import { parseSchedule } from '../../../nl/index.mjs';
import { suggest } from '../../../cal/index.mjs';
import { sheet, Btn, Icon, IconBtn, Input, Select, Field, DateField, Chip, Seg, toast, pickObject, cx, loadCSS } from '../../../core/ui.mjs';
import { createForms, blankForm } from '../create/draft.mjs';
import { busyList } from './check.mjs';
import { sayDay, localTime, md, weekName } from '../create/words.mjs';

loadCSS(new URL('../make.css', import.meta.url).href);
const LONG = [15, 30, 45, 60, 90, 120, 180, 240, 300, 360, 480, 600, 900, 1200], taskItem = (t) => ({ title: titleOf(t), minutes: Math.max(15, (t.estimate || 60) - (t.spentMinutes || 0)), due: t.due ? dateOf(t.due) : null, taskId: t.id, priority: t.priority });
export function split(args = {}) { const items = args.items || (args.task ? [taskItem(args.task)] : args.text ? readItems(args.text) : []); return sheet(({ close }) => html`<${Split} first=${items} date=${args.date} close=${close} />`, { title: '把事情拆進行程', cls: 'cm-sheet', size: 'm' }).done; }
// 「企劃書 6 小時，週五前；剪影片 3 小時」→ 一件一件
export function readItems(text) {
  const out = []; for (const line of String(text).split(/[；;\n]+|、(?=[^、]*(?:小時|分鐘|鐘頭))/)) { if (!line.trim()) continue; const r = parseSchedule(line, { ...nlContext(), tz: calTz() }).items; for (const d of r) { const due = d.due || d.date || null; if (d.title) out.push({ title: d.title, minutes: d.durationMin || 60, due }); else if (due && out.length) out.at(-1).due ||= due; } } return out;
}
export const planOf = (items, { from, to, maxBlock }) => suggest(items.map((x, i) => ({ id: x.taskId || `new${i}`, title: x.title, durationMin: x.minutes, deadline: x.due || undefined, maxBlock, priority: x.priority })), busyList(from, to, items.map((x) => x.taskId).filter(Boolean)), scheduleOpts({ now: nowISO(), from, to, maxBlock }));

// 建立時間塊：整件一次做完的待辦直接排上去；拆成幾次的變成彈性日程，連回待辦
export async function usePlan(plan, items, opts) {
  const single = plan.items.filter((p) => p.parts === 1 && store.peek(p.draft.id)?.kind === 'task'), rest = plan.items.filter((p) => !single.includes(p));
  const form = (p) => ({ ...blankForm({ date: p.date, start: localTime(p.startAt), end: localTime(p.endAt), title: p.parts > 1 ? `${p.draft.title}（${p.part}/${p.parts}）` : p.draft.title }), flexibility: 'flexible', conflict: 'keep', links: store.peek(p.draft.id)?.kind === 'task' ? [{ to: p.draft.id, rel: '來源' }] : [] });
  let ids = []; await store.tx(`排進 ${plan.items.length} 個時間塊`, () => { single.forEach((p) => store.update(p.draft.id, { plannedAt: p.startAt, estimate: p.minutes })); }); const tx = single.length ? store.lastTx : null;
  if (rest.length) ids = await createForms(rest.map(form), { quiet: true, label: `排進 ${rest.length} 個時間塊`, ...opts }); const last = rest.length ? store.lastTx : null;
  return { ids: [...single.map((p) => p.draft.id), ...ids], undo: () => { if (last) store.undoStep(last); if (tx) store.undoStep(tx); } };
}

function Split({ first, date, close }) {
  const [items, set] = useState(first), [v, setV] = useState(''), [span, setSpan] = useState(6), [block, setBlock] = useState(120), [plans, setPlans] = useState(null), [pick, setPick] = useState('spread'), from = date && date > today() ? date : today();
  const wait = useMemo(() => openTasks().filter((t) => !t.plannedAt && !first.some((x) => x.taskId === t.id)).sort((a, b) => (a.due || '9').localeCompare(b.due || '9')).slice(0, 6), []), add = (l) => { set([...items, ...l]); setPlans(null); }, change = (i, p) => { set(items.map((x, k) => (k === i ? { ...x, ...p } : x))); setPlans(null); };
  const enter = () => { const l = readItems(v); if (l.length) { add(l); setV(''); } else if (v.trim()) { add([{ title: v.trim(), minutes: 60, due: null }]); setV(''); } };
  const see = () => { let l = items; if (v.trim()) { l = [...items, ...readItems(v)]; set(l); setV(''); } if (l.length) setPlans(planOf(l, { from, to: addDays(from, span), maxBlock: block })); }, left = wait.filter((t) => !items.some((x) => x.taskId === t.id));
  if (plans) return html`<${Plans} plans=${plans} pick=${pick} setPick=${setPick} back=${() => setPlans(null)} use=${async (p) => { const r = await usePlan(p, items); toast(`排進 ${r.ids.length} 個時間塊`, { undo: store.addUndo('排進行程', r.undo), icon: 'calendar-check' }); close(r.ids); }} />`;
  return html`<div class="cm-panel"><${Field} label="要做什麼"><${Input} auto value=${v} placeholder="例如：企劃書 6 小時，週五前" aria-label="要做什麼、要多久" enterkeyhint="done" onInput=${setV} onEnter=${enter} end=${v.trim() && html`<${Btn} size="s" kind="plain" onClick=${enter}>加入</${Btn}>`} />
      ${(left.length > 0 || items.length === 0) && html`<div class="cz-chips cm-gap">${left.map((t) => html`<${Chip} key=${t.id} class="is-ghost" icon="plus" onClick=${() => add([taskItem(t)])}>${titleOf(t)}</${Chip}>`)}<${Chip} class="is-ghost" icon="list-checks" onClick=${async (e) => { const t = await pickObject(e.currentTarget, { kinds: ['task'], not: items.map((x) => x.taskId), title: '選一個待辦' }); if (t) add([taskItem(t)]); }}>從待辦選</${Chip}></div>`}</${Field}>
    ${items.length > 0 && html`<div class="cm-items">${items.map((x, i) => html`<div key=${i}><input value=${x.title} aria-label="名稱" onInput=${(e) => change(i, { title: e.target.value })} /><${Select} size="s" label="一共要多久" value=${x.minutes} options=${[...new Set([...LONG, x.minutes])].sort((a, b) => a - b).map((m) => ({ v: m, label: fmtDuration(m) }))} onChange=${(minutes) => change(i, { minutes })} /><${DateField} size="s" value=${x.due} placeholder="沒有期限" label="最晚哪天" onChange=${(due) => change(i, { due })} /><${IconBtn} n="x" size="s" label=${`拿掉「${x.title}」`} onClick=${() => { set(items.filter((_, k) => k !== i)); setPlans(null); }} /></div>`)}</div>`}
    <div class="cm-three is-2"><${Field} label="排在"><${Select} label="排在哪幾天" value=${span} options=${[[2, '3 天內'], [6, '7 天內'], [13, '兩週內'], [29, '一個月內']].map(([v2, label]) => ({ v: v2, label }))} onChange=${setSpan} /></${Field}><${Field} label="一次最多做"><${Select} label="一次最多做多久" value=${block} options=${[30, 45, 60, 90, 120, 180, 240].map((m) => ({ v: m, label: fmtDuration(m) }))} onChange=${setBlock} /></${Field}></div>
    <footer class="cm-foot"><${Btn} kind="primary" size="l" block disabled=${!items.length && !v.trim()} onClick=${see}>看三種排法</${Btn}></footer></div>`;
}
function Plans({ plans, pick, setPick, back, use }) {
  const [busy, setBusy] = useState(false), now = plans.find((p) => p.id === pick) || plans[0], max = Math.max(...plans.flatMap((p) => p.days.map((d) => d.minutes)), 1), one = (p) => html`<${PlanCol} key=${p.id} p=${p} max=${max} on=${p.id === now.id} onPick=${() => setPick(p.id)} />`;
  return html`<div class="cm-panel"><button type="button" class="cm-back" onClick=${back}><${Icon} n="chevron-left" />改要做的事</button><div class="cm-plans">${plans.map(one)}</div><div class="cm-plan-1"><${Seg} block label="排法" value=${now.id} options=${plans.map((p) => ({ v: p.id, label: p.name }))} onChange=${setPick} />${one(now)}</div>
    <footer class="cm-foot"><${Btn} kind="primary" size="l" block busy=${busy} disabled=${!now.items.length} onClick=${async () => { setBusy(true); await use(now); setBusy(false); }}>${now.items.length ? `用「${now.name}」排 ${now.items.length} 個時間塊` : '這幾天沒有空檔'}</${Btn}></footer></div>`;
}
function PlanCol({ p, max, on, onPick }) {
  const days = [...new Set(p.items.map((x) => x.date))];
  return html`<section class=${cx('cm-plan', on && 'is-on')}><button type="button" aria-pressed=${on} onClick=${onPick}><b>${p.name}</b><small>${p.sameAs ? `和「${p.sameAs}」排出來一樣` : p.desc}</small></button>
    <div class="cm-bars" aria-hidden="true">${p.days.slice(0, 14).map((d) => html`<span key=${d.date} title=${`${sayDay(d.date)} ${fmtDuration(d.minutes)}`}><i style=${{ height: Math.max(6, (d.minutes / max) * 100) + '%' }} /><small>${md(d.date).split('/')[1]}</small></span>`)}</div>
    ${days.map((d) => html`<div key=${d} class="cm-plan-d"><h5>${weekName(d)} ${md(d)}</h5>${p.items.filter((x) => x.date === d).map((x) => html`<p key=${x.startAt}><span>${localTime(x.startAt)}</span>${x.draft.title}${x.parts > 1 ? html`<small>${x.part}/${x.parts}</small>` : ''}</p>`)}</div>`)}
    ${p.failed.length > 0 && html`<p class="cm-plan-f"><${Icon} n="triangle-alert" />${p.failed.map((f) => `「${f.draft.title}」${f.why || '排不進去'}`).join('；')}</p>`}</section>`;
}
