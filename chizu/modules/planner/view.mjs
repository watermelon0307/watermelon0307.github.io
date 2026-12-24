// 計畫。看一段時間：這一段想做到什麼，下面拆到更小的每一段。年拆到季、季拆到月、月拆到週、週拆到每一天的待辦。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf, runTool } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { today, weekday, fmtRelDay, fmtDate, WEEK, toDate } from '../../core/time.mjs';
import { tasksOn, isTaskOpen } from '../../core/agenda.mjs';
import { Page, Btn, Icon, IconBtn, Seg, Check, cx, menu, toast, useSort, moveIn, usePress } from '../../core/ui.mjs';
import { usePlace } from '../../ai/context.mjs';
import { finish, taskMenu } from '../tasks/parts.mjs';
import { goalsIn, leftBehind, moveGoal, reviewOf, all } from './data.mjs';
import { LEVELS, periodOf, levelOf, shift, partsOf, aboveOf, isNow, gone, isPeriod, nameOf, shortOf, sayOf, rangeText, leftText } from './period.mjs';
import { Goal, Mini, AddGoal, tint } from './parts.mjs';
import { openNew, openWrap } from './edit.mjs';
import One from './goal.mjs';
import Goals from './goals.mjs';

export default function Planner({ path, query }) { return path[0] === 'goals' ? html`<${Goals} />` : path[0] === 'goal' && path[1] ? html`<${One} key=${path[1]} id=${path[1]} />` : html`<${Plan} at=${path.find(isPeriod)} query=${query} />`; }

function Plan({ at, query }) {
  const pane = usePane(), narrow = pane.size === 'narrow', level = at ? levelOf(at) : settings.get('planner.level', 'quarter'), period = at || periodOf(level), here = isNow(period), root = useRef(), go = (p) => { settings.set('planner.level', levelOf(p)); pane.go(p === periodOf(levelOf(p)) ? '#/planner' : '#/planner/' + p); };
  const list = goalsIn(period), parts = partsOf(period), days = level === 'week', left = here ? leftBehind(period) : [], ups = (aboveOf(period).map((p) => goalsIn(p).filter((g) => g.status === 'active')).find((l) => l.length) || []).slice(0, 6), create = (first) => openNew({ period, ...first });
  useEffect(() => { if (query.new != null) { pane.go('#/planner', { replace: true }); create(query.new ? { title: query.new } : {}); } }, [query.new]); usePlace({ title: `計畫・${nameOf(period)}`, ids: list.map((g) => g.id) });
  useSort(root, { onSort: ({ id, from, to, index }) => { const o = store.peek(id); if (o?.kind === 'task') { if (to !== from && to.length === 10) store.update(id, o.start === from || !o.due ? { start: to } : { due: to }, { label: `改到${fmtRelDay(to)}` }); return; } if (!o || to.length === 10) return; store.tx('排目標', () => { if (to !== from) moveGoal(o, to); moveIn([...goalsIn(to).filter((g) => g.id !== id), store.peek(id)], id, index).forEach((g, order) => { if (g.order !== order) store.update(g.id, { order }); }); }); } });
  const jump = (e) => menu(e.currentTarget, [-2, -1, 0, 1, 2, 3].map((n) => shift(periodOf(level), n)).map((p) => ({ label: sayOf(p), hint: sayOf(p) !== nameOf(p) ? nameOf(p) : rangeText(p), checked: p === period, run: () => go(p) })));
  const review = async () => { const r = await reviewOf(period), x = await runTool('create_note', { title: r.title, markdown: r.markdown }, { source: 'user' }); pane.go(x.open || '#/notes/' + x.ids[0]); };
  const seg = html`<${Seg} size="s" value=${level} options=${LEVELS} label="看多長" onChange=${(l) => go(levelInto(period, l, here))} />`;
  return html`<${Page} class="pl" wide=${days} title="計畫" actions=${html`${!narrow && seg}${narrow ? html`<${IconBtn} n="plus" label="訂目標" onClick=${() => create()} />` : html`<${Btn} kind="primary" icon="plus" onClick=${() => create()}>訂目標</${Btn}>`}`} more=${() => [{ label: `寫${sayOf(period)}的回顧`, icon: 'note-pencil', run: review }]} tabs=${narrow && seg}>
    <div ref=${root}><header class="pl-top"><${IconBtn} n="caret-left" label=${`上一${unit(level)}`} onClick=${() => go(shift(period, -1))} /><button type="button" onClick=${jump}><h2>${nameOf(period)}</h2></button><${IconBtn} n="caret-right" label=${`下一${unit(level)}`} onClick=${() => go(shift(period, 1))} /><small>${rangeText(period)}　${leftText(period)}</small>${!here && html`<${Btn} size="s" kind="plain" onClick=${() => go(periodOf(level))}>回到${sayOf(periodOf(level))}</${Btn}>`}</header>
      ${ups.length > 0 && html`<p class="pl-ups"><span>為了</span>${ups.map((g) => html`<a key=${g.id} href=${'#/planner/goal/' + g.id} style=${tint(g)} onClick=${(e) => { e.preventDefault(); pane.go('#/planner/goal/' + g.id); }}><i />${titleOf(g)}</a>`)}</p>`}
      ${left.length > 0 && html`<div class="pl-left"><span>${sayOf(shift(period, -1))}有 ${left.length} 個目標還沒收尾</span><${Btn} size="s" onClick=${() => openWrap(period)}>收一收</${Btn}></div>`}
      <section class="pl-goals" data-list=${period} aria-label=${`${sayOf(period)}的目標`}>${list.map((g) => html`<${Goal} key=${g.id} g=${g} />`)}<${AddGoal} key=${period} period=${period} placeholder=${list.length ? '再加一個目標' : `${sayOf(period)}想做到什麼？例如：${EX[level]}`} /></section>
      <section class=${cx('pl-cols', days && 'is-days')} style=${{ '--n': parts.length }} aria-label="拆到每一段">${parts.map((p) => (days ? html`<${Day} key=${p} d=${p} />` : html`<${Part} key=${p} p=${p} go=${go} />`))}</section></div>
    ${!all().length && html`<p class="pl-tip">上面寫想做到的，下面寫每一段先做哪些。寫了數字，進度會自己算。</p>`}
  </${Page}>`;
}
const EX = { year: '看 24 本書', quarter: '把作品集做完', month: '跑 60 公里', week: '交出第一章' }, unit = (l) => ({ week: '週', month: '個月', quarter: '季', year: '年' })[l];
// 換一層：正在看現在就看現在的那一層，看別的時間就看它裡面的第一段或包著它的那段
const levelInto = (p, l, here) => { if (here) return periodOf(l); const up = aboveOf(p).find((x) => levelOf(x) === l); if (up) return up; let c = p; while (levelOf(c) !== l) c = partsOf(c)[0]; return c; };

function Part({ p, go }) {
  const [adding, setAdding] = useState(false), l = goalsIn(p), now = isNow(p), g = gone(p);
  return html`<div class=${cx('pl-col', now && 'is-now', g >= 1 && 'is-past')} data-zone><i class="pl-rule"><i style=${{ width: g * 100 + '%' }} /></i><header><button type="button" onClick=${() => go(p)} aria-label=${`看${nameOf(p)}`}>${shortOf(p)}${now && html`<em>現在</em>`}</button><${IconBtn} n="plus" size="s" label=${`加到${shortOf(p)}`} onClick=${() => setAdding(true)} /></header><div class="pl-l" data-list=${p} role="list">${l.map((x) => html`<${Mini} key=${x.id} g=${x} />`)}</div>${adding && html`<${AddGoal} auto period=${p} placeholder="想先做到什麼" onDone=${() => setAdding(false)} />`}</div>`;
}
function Day({ d }) {
  const [adding, setAdding] = useState(false), T = today(), t = tasksOn(d), seen = new Set(), l = [...t.due, ...t.plan, ...t.doing, ...t.done].filter((x) => !seen.has(x.id) && seen.add(x.id));
  const add = async (r) => { await runTool('create_task', { title: r.title, start: d }, { source: 'user' }); return null; };
  return html`<div class=${cx('pl-col is-day', d === T && 'is-now', d < T && 'is-past')} data-zone><i class="pl-rule"><i style=${{ width: d <= T ? '100%' : 0 }} /></i><header><span title=${fmtDate(d)}><b>${WEEK[weekday(d) % 7]}</b>${toDate(d).getDate()}</span><${IconBtn} n="plus" size="s" label=${`加到${fmtDate(d)}`} onClick=${() => setAdding(true)} /></header><div class="pl-l" data-list=${d} role="list">${l.map((x) => html`<${Todo} key=${x.id} t=${x} />`)}</div>${adding && html`<${AddTask} add=${add} onDone=${() => setAdding(false)} />`}</div>`;
}
function Todo({ t }) { const pane = usePane(), press = usePress((a) => menu(a, taskMenu(t), { title: titleOf(t) }), (e) => { if (!e.target.closest('button')) pane.go('#/tasks/' + t.id); }), open = isTaskOpen(t); return html`<div class=${cx('pl-m', !open && 'is-done')} data-id=${t.id} role="listitem" tabindex="0" ...${press} onKeyDown=${(e) => { if (e.target === e.currentTarget && e.key === 'Enter') pane.go('#/tasks/' + t.id); }}><${Check} size="s" on=${!open} label=${`${open ? '完成' : '改回還沒做'}「${titleOf(t)}」`} onChange=${(v) => finish(t, v)} /><span>${titleOf(t)}</span></div>`; }
function AddTask({ add, onDone }) {
  const [v, set] = useState(''), r = useRef(), save = async () => { const title = v.trim(); if (!title) return; set(''); try { await add({ title }); } catch (e) { toast(e.message, { tone: 'bad' }); } }; useEffect(() => { r.current?.focus(); }, []);
  return html`<div class="pl-add"><label><${Icon} n="plus" /><input ref=${r} value=${v} placeholder="那天要做什麼" aria-label="那天要做什麼" enterkeyhint="done" onInput=${(e) => set(e.target.value)} onBlur=${() => { if (!v.trim()) onDone(); }} onKeyDown=${(e) => { if (e.isComposing || e.keyCode === 229) return; if (e.key === 'Enter') { e.preventDefault(); save(); } else if (e.key === 'Escape') { e.stopPropagation(); onDone(); } }} /></label></div>`;
}
