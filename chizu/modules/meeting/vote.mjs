// 投票：同一台裝置輪流投也行。投的人看不到前面的人投了什麼，結束才一起開票。
import { html, useState } from '../../core/lib.mjs';
import { Btn, IconBtn, Icon, Field, Input, Toggle, Empty, menu, sheet, toast, cx, takeOut } from './kit.mjs';
import { store } from '../../core/store.mjs';
import { shortId } from '../../core/id.mjs';
import { addEntry, change, edit } from './data.mjs';
import { castVote, pollLine, pollsOf, tally } from './logic.mjs';

export function Polls({ m }) {
  const list = [...pollsOf(m)].reverse();
  return html`<div class="mt-polls">${list.length ? html`<${Btn} icon="plus" onClick=${() => newPoll(m.id)}>新的投票</${Btn}>${list.map((p) => html`<${Poll} key=${p.id} m=${m} p=${p} />`)}` : html`<${Empty} icon="vote" title="投票決定" text="傳給大家輪流投，投完才開票。" action=${html`<${Btn} icon="plus" onClick=${() => newPoll(m.id)}>新的投票</${Btn}>`} />`}</div>`;
}
function Poll({ m, p }) {
  const t = tally(p), open = p.open, set = (x, label) => change(m.id, 'polls', p.id, x, label);
  const more = (e) => menu(e.currentTarget, [open ? { label: '現在開票', icon: 'check', run: () => set({ open: false }, '開票') } : { label: '再開放投票', icon: 'rotate-ccw', run: () => set({ open: true }, '再開放投票') }, '-', { label: '刪掉', icon: 'trash', danger: true, run: () => { takeOut(m.id, 'polls', p.id, '刪掉投票'); toast('刪掉了', { undo: true }); } }]);
  return html`<section class="mt-poll"><header><h3>${p.q}</h3><${IconBtn} n="dots-three" size="s" label="更多" onClick=${more} /></header>
    ${open ? html`<p class="mt-poll-n">${t.total ? `${t.total} 人投了` : '還沒有人投'}</p><div class="mt-keys"><${Btn} icon="hand" onClick=${() => ballot(m.id, p.id)}>輪流投</${Btn}><${Btn} kind="plain" disabled=${!t.total} onClick=${() => set({ open: false }, '開票')}>開票</${Btn}></div>` : html`<${Bars} t=${t} />${t.total > 0 && html`<div class="mt-keys"><${Btn} size="s" icon="gavel" onClick=${() => { addEntry(m.id, { type: 'decision', text: pollLine(p) }); toast('記成決定了', { undo: true }); }}>記成決定</${Btn}></div>`}`}</section>`;
}
export const Bars = ({ t }) => html`<ul class="mt-bars">${t.rows.map((r) => html`<li key=${r.id} class=${cx(r.n === t.top && t.top && 'is-top')}><span>${r.text}</span><b class="num">${r.n}</b><i style=${{ width: `${t.total ? (r.n / Math.max(1, t.top)) * 100 : 0}%` }} /></li>`)}</ul>`;

export const newPoll = (id) => sheet(({ close }) => html`<${Make} id=${id} close=${close} />`, { title: '新的投票', size: 's' });
function Make({ id, close }) {
  const [q, setQ] = useState(''), [opts, setOpts] = useState(['贊成', '反對']), [multi, setMulti] = useState(false), good = [...new Set(opts.map((o) => o.trim()).filter(Boolean))], ok = q.trim() && good.length > 1;
  const start = () => { if (!ok) return; const p = { id: shortId(), q: q.trim(), options: good.map((text) => ({ id: shortId(), text })), votes: [], open: true, multi }; edit(id, (m) => ({ polls: [...pollsOf(m), p] }), '新的投票'); close(); ballot(id, p.id); };
  return html`<div class="cz-form"><${Field} label="要投什麼"><${Input} auto value=${q} onInput=${setQ} placeholder="活動辦在哪一天" aria-label="要投什麼" maxlength="80" /></${Field}>
    <${Field} label="選項"><div class="mt-opts">${opts.map((o, i) => html`<${Input} key=${i} value=${o} onInput=${(v) => setOpts(opts.map((x, k) => (k === i ? v : x)))} aria-label=${`選項 ${i + 1}`} maxlength="60" end=${opts.length > 2 && html`<${IconBtn} n="x" size="s" label="拿掉這個選項" onClick=${() => setOpts(opts.filter((_, k) => k !== i))} />`} />`)}${opts.length < 8 && html`<${Btn} kind="plain" icon="plus" onClick=${() => setOpts([...opts, ''])}>加選項</${Btn}>`}</div></${Field}>
    <${Field} row label="可以選好幾個"><${Toggle} label="可以選好幾個" on=${multi} onChange=${setMulti} /></${Field}><${Btn} kind="primary" size="l" block disabled=${!ok} onClick=${start}>開始投票</${Btn}></div>`;
}
/** 一人一票，傳給下一位。畫面上不會出現目前的票數分布 */
export const ballot = (id, pid) => sheet(({ close }) => html`<${Ballot} id=${id} pid=${pid} close=${close} />`, { size: 'full', title: '投票' });
function Ballot({ id, pid, close }) {
  const p = pollsOf(store.get(id)).find((x) => x.id === pid), [picks, setPicks] = useState([]), [done, setDone] = useState(false); if (!p) return null; const n = tally(p).total;
  const tap = (o) => setPicks(p.multi ? (picks.includes(o) ? picks.filter((x) => x !== o) : [...picks, o]) : [o]), send = () => { change(id, 'polls', pid, (x) => castVote(x, picks, shortId(8)), '投票'); setPicks([]); setDone(true); }, end = () => { change(id, 'polls', pid, { open: false }, '開票'); close(); };
  if (done || !p.open) return html`<div class="mt-pass"><span class="mt-pass-i"><${Icon} n="check" /></span><h2>投好了</h2><p>${n} 人投了</p><${Btn} kind="primary" size="l" block onClick=${() => setDone(false)}>交給下一位</${Btn}><${Btn} block onClick=${end}>大家都投了，開票</${Btn}></div>`;
  return html`<div class="mt-pass"><small>第 ${n + 1} 位</small><h2>${p.q}</h2><div class="mt-picks" role=${p.multi ? 'group' : 'radiogroup'} aria-label=${p.q}>${p.options.map((o) => html`<button type="button" key=${o.id} role=${p.multi ? 'checkbox' : 'radio'} aria-checked=${picks.includes(o.id)} class=${picks.includes(o.id) ? 'is-on' : ''} onClick=${() => tap(o.id)}>${o.text}</button>`)}</div>
    <${Btn} kind="primary" size="l" block disabled=${!picks.length} onClick=${send}>投這個</${Btn}><p class="mt-fine">不記名字。開票前沒有人看得到結果。</p></div>`;
}
