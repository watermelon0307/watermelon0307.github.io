// 一個目標：做到多少、為什麼、數字、拆成的小段、連著的專案和待辦、最後的回顧。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { fmtDate, dateOf } from '../../core/time.mjs';
import { Page, Btn, Icon, IconBtn, EditText, Empty, Area, Chip, toast, pickObject } from '../../core/ui.mjs';
import { usePlace } from '../../ai/context.mjs';
import { TaskRow } from '../tasks/parts.mjs';
import { progressOf, paceOf, kidsOf, linkedTo, moveGoal, setStatus, createGoal, pct } from './data.mjs';
import { levelOf, partsOf, spanOf, nameOf, sayOf, shortOf, leftText, periodOf } from './period.mjs';
import { Bar, Kr, Mini, AddGoal, goalMenu, reach, tint } from './parts.mjs';
import { PeriodField, openEdit, openSplit } from './edit.mjs';

const word = (g, v) => { const p = paceOf(g); if (p == null || p < 0.08) return ''; const d = v - p; return d >= 0.1 ? '比時間走得快' : d > -0.1 ? '跟著時間走' : '落後時間一些'; };
export default function One({ id }) {
  const pane = usePane(), g = store.get(id); usePlace(g ? { title: `目標「${titleOf(g)}」`, ids: [id] } : { title: '計畫', ids: [] });
  if (!g || g.deletedAt) return html`<${Page} class="pl" title="" back=${() => pane.go('#/planner')}><${Empty} icon="target" title="這個目標已經不在了" text="可能刪掉了，到垃圾桶找得回來。" action=${html`<${Btn} onClick=${() => pane.go('#/planner', { replace: true })}>回到計畫</${Btn}>`} /></${Page}>`;
  const r = progressOf(g), kids = kidsOf(id), tasks = linkedTo(g, 'task'), projects = linkedTo(g, 'project'), up = g.parentId && store.get(g.parentId), done = g.status === 'done', low = levelOf(g.period) === 'week', back = () => pane.go(g.period === periodOf(levelOf(g.period)) ? '#/planner' : '#/planner/' + g.period), nextPart = partsOf(g.period).find((p) => p.length !== 10 && leftText(p) !== '已經過去') || g.period;
  const addTask = async (e) => { const o = await pickObject(e.currentTarget, { kinds: ['task', 'project'], not: [...tasks, ...projects].map((x) => x.id), title: '連到待辦或專案', create: true }); if (!o) return; if (o.kind === 'project') store.update(o.id, { goalId: id }, { label: '連到目標' }); else store.link(o.id, id, '屬於'); };
  const off = (o) => { if (o.kind === 'project') store.update(o.id, { goalId: null }, { label: '拿掉關聯' }); else store.unlink(o.id, id); toast('不連著了', { undo: true }); };
  return html`<${Page} class="pl pl-one" style=${tint(g)} back=${back} title=${html`<h1><${EditText} value=${g.title} label="目標" onSave=${(title) => { if (title.trim()) store.update(id, { title: title.trim() }); }} /></h1>`} actions=${!done && pane.size !== 'narrow' && html`<${Btn} icon="check" onClick=${() => reach(g)}>達成了</${Btn}>`} more=${() => goalMenu(g, { go: pane.go, here: true })}>
    <div class="pl-head"><div class="pl-meta"><${PeriodField} value=${g.period} onChange=${(p) => moveGoal(g, p)} />${up && !up.deletedAt && html`<${Chip} icon="target" onClick=${() => pane.go('#/planner/goal/' + up.id)}>為了「${titleOf(up)}」</${Chip}>`}</div>
      ${done ? html`<p class="pl-ok"><${Icon} n="flag" />${g.doneAt ? `${fmtDate(dateOf(g.doneAt))}達成` : '達成了'}<${Btn} size="s" kind="plain" onClick=${() => reach(g, false)}>還沒</${Btn}></p>` : g.status === 'paused' ? html`<p class="pl-ok"><${Icon} n="pause" />先放著<${Btn} size="s" onClick=${() => setStatus(g, 'active')}>繼續做</${Btn}></p>` : html`<div class="pl-big"><b>${pct(r.v)}</b><span>${[leftText(g.period), word(g, r.v)].filter(Boolean).join('，')}</span></div><${Bar} g=${g} v=${r.v} />`}
      ${g.why && html`<blockquote>${g.why}</blockquote>`}</div>
    ${g.keyResults?.length > 0 && html`<section class="pl-sec"><header><h3>${g.method === 'okr' ? '成果' : '數字'}</h3><${Btn} size="s" kind="plain" onClick=${() => openEdit(id)}>調整</${Btn}></header><div class="pl-krs is-big">${g.keyResults.map((k) => html`<${Kr} key=${k.id} g=${g} k=${k} title=${k.title || (g.keyResults.length > 1 ? '成果' : '做到')} />`)}</div></section>`}
    ${!low && html`<section class="pl-sec"><header><h3>拆成的小目標</h3>${!done && html`<${Btn} size="s" kind="plain" icon="split" onClick=${() => openSplit(id)}>${kids.length ? '再拆' : '幫我拆'}</${Btn}>`}</header>${groups(kids).map(([p, l]) => html`<div class="pl-row" key=${p}><small>${levelOf(p) === 'week' ? shortOf(p) : sayOf(p) !== nameOf(p) ? sayOf(p) : shortOf(p)}</small><div role="list">${l.map((k) => html`<${Mini} key=${k.id} g=${k} />`)}</div></div>`)}${!done && html`<${AddGoal} period=${nextPart} parentId=${id} placeholder=${`${sayOf(nextPart) === nameOf(nextPart) ? shortOf(nextPart) : sayOf(nextPart)}先做到什麼`} onAdd=${(x, p) => createGoal({ title: x.title, period: spanOf(p).to > spanOf(g.period).to ? nextPart : p, parentId: id, keyResults: x.measure ? [x.measure] : [] })} />`}</section>`}
    <section class="pl-sec"><header><h3>在做的事</h3><${Btn} size="s" kind="plain" icon="plus" onClick=${addTask}>連待辦或專案</${Btn}></header>${projects.map((p) => html`<div class="pl-link" key=${p.id}><a href=${'#/projects/' + p.id} onClick=${(e) => { e.preventDefault(); pane.go('#/projects/' + p.id); }}><${Icon} n=${p.icon || 'kanban'} />${titleOf(p)}</a><${IconBtn} n="x" size="s" label=${`不連「${titleOf(p)}」`} onClick=${() => off(p)} /></div>`)}<div role="list">${tasks.map((t) => html`<${TaskRow} key=${t.id} t=${t} drag=${false} onOpen=${(x) => pane.go('#/tasks/' + x.id)} extra=${(x) => [{ label: '不連到這個目標', icon: 'link-break', run: () => off(x) }]} />`)}</div>${!tasks.length && !projects.length && html`<p class="cz-dim">連上待辦或專案，做完一件，這裡就往前一點。</p>`}</section>
    ${(done || g.review || leftText(g.period) === '已經過去') && html`<${Look} g=${g} />`}
  </${Page}>`;
}
const groups = (l) => { const m = new Map(); for (const g of l) m.set(g.period, [...(m.get(g.period) || []), g]); return [...m]; };
function Look({ g }) { const [v, set] = useState(g.review || ''); return html`<section class="pl-sec"><header><h3>回頭看</h3></header><${Area} value=${v} onInput=${(x) => { set(x); store.update(g.id, { review: x }, { merge: 'goal-review' }); }} rows=${3} placeholder="哪裡做得好？卡在哪裡？下次想怎麼做？" aria-label="回頭看" /></section>`; }
