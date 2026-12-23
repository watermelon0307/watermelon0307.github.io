// 逐條整理：一次一件，問五個小問題就知道要拿它怎麼辦。首頁只說還有幾件、哪裡該看一眼。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { inboxNow } from '../../core/agenda.mjs';
import { today, addDays, weekday, nowISO, fmtRelDay, fmtAgo, fmtClock, diffDays, dateOf } from '../../core/time.mjs';
import { Btn, IconBtn, Icon, Input, Options, Progress, Chip, Empty, toast, pickDate } from '../../core/ui.mjs';
import * as L from './logic.mjs';
import { splitLocal, makeSteps, saveSteps, thingOf } from './steps.mjs';
import { check, short } from './list.mjs';
import { toNote } from './detail.mjs';

const stuckProjects = () => { const open = L.live().filter((t) => L.isOpen(t) && !L.isWaiting(t)); return L.projects().filter((p) => !open.some((t) => t.projectId === p.id)); };
const reviewed = () => settings.get('tasks.reviewedAt', null);
export default function Gtd({ onOpen, pane }) {
  const [at, setAt] = useState('home'), loose = L.tasksIn('loose').length, home = () => setAt('home');
  if (at === 'clarify') return html`<${Clarify} home=${home} onOpen=${onOpen} />`; if (at === 'review') return html`<${Review} home=${home} onOpen=${onOpen} />`;
  const inbox = inboxNow().length, last = reviewed(), days = last ? diffDays(dateOf(last), today()) : null, go = (h) => (e) => { e.preventDefault(); pane.go(h); };
  const rows = [inbox > 0 && { icon: 'tray', label: '收件箱', sub: '還沒決定是待辦還是別的', n: inbox, href: '#/inbox' }, { icon: 'hourglass', label: '等別人', sub: '問一聲，或收到了就打勾', n: L.countOf('waiting'), href: '#/tasks?list=waiting' }, { icon: 'cloud', label: '將來也許', sub: '想做的時候再拿出來', n: L.countOf('someday'), href: '#/tasks?list=someday' }].filter((r) => r && (r.n || r.icon !== 'cloud'));
  return html`<div class="tk-gtd"><div class="tk-gt-top"><h2>${loose ? `${loose} 件還沒想清楚` : '都想清楚了'}</h2><p>${loose ? '一次看一件，問幾個小問題就好。' : '沒有日期、也沒有專案的會先放在這裡。'}</p>${loose > 0 && html`<${Btn} kind="primary" size="l" onClick=${() => setAt('clarify')}>開始整理</${Btn}>`}</div>
    <div class="tk-gt-l">${rows.map((r) => html`<a key=${r.label} href=${r.href} onClick=${go(r.href)}><${Icon} n=${r.icon} /><span><b>${r.label}</b><small>${r.sub}</small></span><em>${r.n || ''}</em><${Icon} n="caret-right" /></a>`)}
      <button type="button" onClick=${() => setAt('review')}><${Icon} n="arrows-clockwise" /><span><b>每週回顧</b><small>${last ? (days >= 7 ? `上次是 ${fmtAgo(last)}，可以再看一次` : `${fmtAgo(last)}看過了`) : '把過期的、在等的、沒動的看一遍'}</small></span><em /><${Icon} n="caret-right" /></button></div></div>`;
}

// ---------- 一件一件問 ----------
function Clarify({ home, onOpen }) {
  const [later, setLater] = useState([]), [n, setN] = useState(0), list = L.tasksIn('loose').sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1)).filter((t) => !later.includes(t.id)), t = list[0], total = n + list.length;
  if (!t) return html`<${Empty} icon="check-circle" title=${n ? `整理好 ${n} 件` : '這輪看完了'} text=${later.length ? `跳過的 ${later.length} 件還在「還沒整理」。` : '每一件都有去處了。'} action=${html`<${Btn} onClick=${home}>好</${Btn}>`} />`;
  return html`<div class="tk-wz"><div class="tk-wz-h"><${IconBtn} n="x" size="s" label="先整理到這裡" onClick=${home} /><${Progress} value=${n / Math.max(1, total)} label="整理進度" /><span>${n + 1}／${total}</span></div><${One} key=${t.id} t=${t} onOpen=${onOpen} done=${() => setN((x) => x + 1)} later=${() => setLater((l) => [...l, t.id])} /></div>`;
}
const BACK = { next: 'do', two: 'next', now: 'two', who: 'two', whom: 'who', when: 'who' };
function One({ t, done, later, onOpen }) {
  const [q, setQ] = useState('do'), [first, setFirst] = useState(t.firstStep || ''), [who, setWho] = useState(''), [busy, setBusy] = useState(false), [pid, setPid] = useState(null), T = today(), hint = splitLocal(t)[0]?.title;
  const end = (say, patch) => { store.update(t.id, { clarifiedAt: nowISO(), ...patch }, { label: say }); toast(`「${short(t.title, 12)}」${say}`, { undo: true }); done(); }, projects = L.projects(), people = store.all('person').slice(0, 6), sat = addDays(T, (6 - weekday(T) + 7) % 7 || 7);
  const when = (d) => end(d ? `排到${fmtRelDay(d)}` : '有空就做', { start: d, ...(pid && { projectId: pid, columnId: store.peek(pid)?.columns?.[0]?.id || null }) }), saveFirst = () => { if (first.trim() !== (t.firstStep || '')) store.update(t.id, { firstStep: first.trim() || null }, { label: '寫下第一步' }); setQ('two'); };
  const split = async () => { setBusy(true); const r = await makeSteps(store.peek(t.id)); saveSteps(t.id, r.steps, r.by); if (!first.trim()) { setFirst(r.steps[0].title); store.update(t.id, { firstStep: r.steps[0].title }, { undo: false }); } setBusy(false); toast(`拆成 ${r.steps.length} 小步了`, { undo: true }); setQ('two'); };
  const ask = { do: '這件事要做嗎？', next: '第一個動作是什麼？', two: '兩分鐘內做得完嗎？', now: '現在就做', who: '誰來做？', whom: '交給誰？', when: '什麼時候做？' }[q], opt = (options, onChange, cols = 2) => html`<${Options} options=${options} cols=${cols} row onChange=${onChange} label=${ask} />`;
  return html`<div class="tk-wz-t">${t.title}</div>${t.note && html`<p class="tk-wz-n">${t.note.slice(0, 240)}</p>`}<h2 class="tk-wz-q">${ask}</h2>
    ${q === 'do' && opt([{ v: 'y', label: '要', icon: 'check' }, { v: 'some', label: '將來也許', icon: 'cloud' }, { v: 'note', label: '只是資料，存成筆記', icon: 'note' }, { v: 'no', label: '不用了，丟掉', icon: 'trash' }], (v) => { if (v === 'y') setQ('next'); else if (v === 'some') end('放到將來也許', { someday: true }); else if (v === 'note') { toNote(t, { stay: true }); done(); } else { L.dropTasks([t.id]); toast('移到垃圾桶了', { undo: true, icon: 'trash' }); done(); } })}
    ${q === 'next' && html`<div class="tk-wz-in"><${Input} auto value=${first} onInput=${setFirst} onEnter=${saveFirst} placeholder=${hint || '例如：打開檔案'} aria-label=${ask} enterkeyhint="next" /><${Btn} kind="primary" size="l" block onClick=${saveFirst}>${first.trim() ? '下一題' : '標題就夠清楚了'}</${Btn}><${Btn} kind="plain" busy=${busy} onClick=${split}>要好幾步，幫我拆開</${Btn}></div>`}
    ${q === 'two' && opt([{ v: 'y', label: '可以，現在就做', icon: 'timer' }, { v: 'n', label: '要更久', icon: 'clock' }], (v) => setQ(v === 'y' ? 'now' : 'who'))}
    ${q === 'now' && html`<${Two} what=${first.trim() || thingOf(t.title)} ok=${() => { check(t.id); done(); }} no=${() => setQ('who')} />`}
    ${q === 'who' && opt([{ v: 'me', label: '我自己', icon: 'user' }, { v: 'x', label: '交給別人', icon: 'user-plus' }], (v) => setQ(v === 'me' ? 'when' : 'whom'))}
    ${q === 'whom' && html`<div class="tk-wz-in">${people.length > 0 && html`<div class="cz-chips">${people.map((p) => html`<${Chip} key=${p.id} on=${who === p.id} onClick=${() => setWho(who === p.id ? '' : p.id)}>${titleOf(p)}</${Chip}>`)}</div>`}<${Input} auto=${!people.length} value=${people.some((p) => p.id === who) ? '' : who} onInput=${setWho} placeholder="或打名字" aria-label="交給誰" /><${Btn} kind="primary" size="l" block onClick=${() => end(who ? `交給${L.personName(who)}了` : '在等別人', { status: 'waiting', waitingSince: nowISO(), assignee: who || null })}>放到等別人</${Btn}></div>`}
    ${q === 'when' && html`${opt([{ v: T, label: '今天', icon: 'sun' }, { v: addDays(T, 1), label: '明天', icon: 'sunrise' }, { v: sat, label: '這個星期六', icon: 'calendar-blank' }, { v: null, label: '有空就做', icon: 'coffee' }], when)}<${Btn} icon="calendar-dots" onClick=${async (e) => { const d = await pickDate(e.currentTarget, null, { clear: false }); if (d) when(d); }}>挑一天</${Btn}>${projects.length > 0 && html`<div class="tk-wz-in"><small class="cz-lb">順便放進專案</small><div class="cz-chips">${projects.slice(0, 8).map((p) => html`<${Chip} key=${p.id} on=${pid === p.id} onClick=${() => setPid(pid === p.id ? null : p.id)}>${titleOf(p)}</${Chip}>`)}</div></div>`}`}
    <div class="tk-wz-f">${q === 'do' ? html`<${Btn} kind="plain" onClick=${() => onOpen(t.id)}>看詳細</${Btn}>` : html`<${Btn} kind="plain" icon="arrow-left" onClick=${() => setQ(BACK[q])}>上一題</${Btn}>`}<${Btn} kind="plain" onClick=${later}>先跳過這件</${Btn}></div>`;
}
function Two({ what, ok, no }) {
  const [end] = useState(() => Date.now() + 120000), [, draw] = useState(0), left = Math.max(0, Math.ceil((end - Date.now()) / 1000)); useEffect(() => { const i = setInterval(() => draw((x) => x + 1), 500); return () => clearInterval(i); }, []);
  return html`<div class="tk-wz-in"><p class="tk-go-k">${what}</p><div class="tk-clock" role="timer">${fmtClock(left)}</div><${Btn} kind="primary" size="l" block icon="check" onClick=${ok}>做完了</${Btn}><${Btn} kind="plain" onClick=${no}>${left ? '比想的久，改排時間' : '兩分鐘到了，改排時間'}</${Btn}></div>`;
}

// ---------- 每週回顧：只列真的該看的 ----------
function Review({ home, onOpen }) {
  const late = L.live().filter((t) => L.isLate(t)), wait = L.tasksIn('waiting'), some = L.tasksIn('someday'), stuck = stuckProjects(), [add, setAdd] = useState({}), done = L.doneEntries({ from: addDays(today(), -6) }).length;
  const row = (t, sub, act) => html`<div key=${t.id}><button type="button" onClick=${() => onOpen(t.id)}><b>${titleOf(t)}</b>${sub && html`<small>${sub}</small>`}</button>${act}</div>`, next = (p) => { const v = (add[p.id] || '').trim(); if (!v) return; store.create('task', { title: v, projectId: p.id, columnId: p.columns?.[0]?.id || null, order: L.nextOrder() }, { label: '加下一步' }); setAdd({ ...add, [p.id]: '' }); toast('加好了', { undo: true }); };
  const Part = ({ title, n, action, children }) => (n ? html`<section class="tk-g"><header><h2>${title}</h2><small>${n}</small><span class="cz-sp" />${action}</header><div class="tk-rv">${children}</div></section>` : null), empty = !late.length && !wait.length && !some.length && !stuck.length;
  return html`<div class="tk-gtd"><div class="tk-gt-top"><h2>${done ? `這七天做完 ${done} 件` : '每週回顧'}</h2><p>${empty ? '沒有需要處理的，繼續保持就好。' : '把這幾樣看一眼，該動的動一下。'}</p></div>
    <${Part} title="過期的" n=${late.length} action=${html`<${Btn} size="s" kind="plain" onClick=${() => import('./light.mjs').then((m) => m.openOverdue())}>重新排</${Btn}>`}>${late.slice(0, 8).map((t) => row(t, L.dueText(t)?.text, html`<${Btn} size="s" onClick=${() => { L.moveTo([t.id], today()); toast('改到今天', { undo: true }); }}>改今天</${Btn}>`))}</${Part}>
    <${Part} title="在等別人的" n=${wait.length}>${wait.slice(0, 8).map((t) => row(t, [t.assignee && `等${L.personName(t.assignee)}`, t.waitingSince && `${fmtAgo(t.waitingSince)}開始等`].filter(Boolean).join('・'), html`<${Btn} size="s" onClick=${() => { store.update(t.id, { status: 'todo', waitingSince: null, start: today() }, { label: '輪到我了' }); toast('輪到你了，放到今天', { undo: true }); }}>收到了</${Btn}>`))}</${Part}>
    <${Part} title="沒有下一步的專案" n=${stuck.length}>${stuck.slice(0, 8).map((p) => html`<div key=${p.id} class="is-in"><b>${titleOf(p)}</b><${Input} value=${add[p.id] || ''} onInput=${(v) => setAdd({ ...add, [p.id]: v })} onEnter=${() => next(p)} placeholder="下一步是什麼" aria-label=${`「${titleOf(p)}」的下一步`} enterkeyhint="done" end=${(add[p.id] || '').trim() && html`<${IconBtn} n="check" size="s" label="加上" onClick=${() => next(p)} />`} /></div>`)}</${Part}>
    <${Part} title="將來也許" n=${some.length}>${some.slice(0, 8).map((t) => row(t, '', html`<${Btn} size="s" onClick=${() => { store.update(t.id, { someday: false, start: today() }, { label: '拿出來做' }); toast('拿出來了，放到今天', { undo: true }); }}>現在做</${Btn}>`))}</${Part}>
    <div class="tk-wz-f"><${Btn} onClick=${home}>回去</${Btn}><${Btn} kind="primary" onClick=${() => { settings.set('tasks.reviewedAt', nowISO()); toast('這週看過了'); home(); }}>看完了</${Btn}></div></div>`;
}
