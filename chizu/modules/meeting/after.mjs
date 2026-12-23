// 開會後：紀要、決定、要做的事。這三樣確認過，剩下的（寄出去、約下次、回顧）才有意義，所以排在旁邊或下面。
import { html, useState } from '../../core/lib.mjs';
import { Btn, Icon, Input, Row, List, Section, Seg, EditText, toast, usePane, useAsync } from './kit.mjs';
import { store } from '../../core/store.mjs';
import { titleOf, routeOf } from '../../core/registry.mjs';
import { dateOf, timeOf, fmtDuration, fmtClock, fmtRelDay, diffMinutes, addDays } from '../../core/time.mjs';
import { nextOf } from '../../core/agenda.mjs';
import { openCreate, keyOf } from '../calendar/open.mjs';
import { createNote } from '../notes/data.mjs';
import { actionsOf, change, edit, meetings, nextFrom, quiet, toTasks, whenOf } from './data.mjs';
import { MIN, agendaOf, asksOf, entriesOf, lengthOf, ofType, pollsOf, peopleOf, recap, recsOf, sayWhen, tally, totalOf } from './logic.mjs';
import { Entries } from './capture.mjs';
import { Bars } from './vote.mjs';
import { openRecap } from './recap.mjs';
import { openDraft } from './draft.mjs';

export function After({ m, state }) {
  const pane = usePane(), wait = actionsOf(m).filter((a) => !a.task && !a.done), main = !m.minutes?.text ? 'recap' : wait.length ? 'tasks' : m.sentAt ? '' : 'send', has = (t) => ofType(m, t).length > 0;
  const all = () => { const n = toTasks(m.id).length; toast(`${n} 件加進待辦了`, { undo: true, action: { label: '去看', run: () => pane.go('#/tasks') } }); };
  return html`<div class=${pane.size === 'wide' ? 'mt-two' : 'mt-col'}><div><${Minutes} m=${m} main=${main === 'recap'} />
      <${Section} title="決定">${has('decision') ? html`<${Entries} m=${m} only=${['decision']} />` : html`<p class="mt-quiet">沒有記下決定。</p>`}</${Section}>
      <${Section} title="要做的事" action=${wait.length > 0 && html`<${Btn} size="s" kind=${main === 'tasks' ? 'primary' : 'soft'} icon="list-plus" onClick=${all}>${wait.length > 1 ? `${wait.length} 件都加進待辦` : '加進待辦'}</${Btn}>`}>${has('action') ? html`<${Entries} m=${m} only=${['action']} />` : html`<p class="mt-quiet">沒有要做的事。</p>`}</${Section}>
      <${Rest} m=${m} /></div>
    <div>${state === 'done' && html`<${NextUp} m=${m} main=${main === 'send'} />`}<${Votes} m=${m} /><${Open} m=${m} /><${Took} m=${m} />${state === 'done' && html`<${Review} m=${m} />`}</div></div>`;
}

const BY = { ai: ['is-ai', '芝芝整理的'], rules: ['', '照記下的排的，沒有用 AI'] };
function Minutes({ m, main }) {
  const x = m.minutes, by = BY[x?.by], any = entriesOf(m).length || recsOf(m).length;
  return html`<${Section} title="重點" action=${x?.text && html`<${Btn} size="s" kind="plain" icon="rotate-ccw" onClick=${() => openRecap(m.id)}>重新整理</${Btn}>`}>${x?.text ? html`<div class="mt-minutes"><${EditText} tag="p" multiline value=${x.text} onSave=${(text) => edit(m.id, { minutes: text ? { ...x, text, by: 'me' } : null }, '改重點')} />${by && html`<small class=${by[0]}>${by[1]}</small>`}</div>` : html`<div class="mt-todo"><p>${any ? '把記下的整理成幾句話，看過再存。' : '這場沒有記下什麼，可以自己寫幾句。'}</p><${Btn} kind=${main ? 'primary' : 'soft'} icon="list-checks" onClick=${() => openRecap(m.id)}>${any ? '整理紀要' : '寫重點'}</${Btn}></div>`}</${Section}>`;
}
/** 過程、白板、錄音：查的時候才會看，收在下面 */
function Rest({ m }) {
  const notes = ofType(m, 'note').length, [open, set] = useState(false), board = m.boardId && store.get(m.boardId), recs = recsOf(m).map((r) => ({ r, o: store.get(r.id) })).filter((x) => x.o && !x.o.deletedAt), alive = board && !board.deletedAt; if (!notes && !alive && !recs.length) return null;
  return html`<${Section} title="當時的紀錄"><${List}>${notes > 0 && html`<${Row} icon="notebook-pen" title="過程" sub=${`${notes} 則筆記`} onClick=${() => set(!open)} meta=${html`<${Icon} n=${open ? 'chevron-up' : 'chevron-down'} />`} />`}
      ${open && html`<div class="mt-in"><${Entries} m=${m} only=${['note']} /></div>`}${recs.map(({ r, o }) => html`<${Row} key=${o.id} icon="audio-lines" title=${titleOf(o)} sub=${[fmtClock(o.duration || 0), o.transcript?.length ? '有逐字稿' : '', r.who?.length ? `${r.who.join('、')} 同意` : '在場的人都同意'].filter(Boolean).join('・')} href=${routeOf(o)} />`)}</${List}>${alive && html`<${Sketch} id=${m.boardId} />`}</${Section}>`;
}
function Sketch({ id }) { const [mod] = useAsync(() => import('../canvas/embed.mjs'), []); return mod ? html`<${mod.CanvasPreview} id=${id} height=${180} />` : null; }

/** 接下來：寄出去、約下次、留一份在筆記 */
function NextUp({ m, main }) {
  const pane = usePane(), after = m.nextId && store.get(m.nextId), next = after && !after.deletedAt ? after : null, note = m.noteId && store.get(m.noteId), kept = note && !note.deletedAt ? note : null;
  return html`<${Section} title="接下來"><div class="mt-next"><${Btn} block kind=${main ? 'primary' : 'soft'} icon="mail" onClick=${() => openDraft(m.id)}>寄給大家</${Btn}>${next ? html`<${Btn} block icon="calendar-check" onClick=${() => pane.go('#/meeting/' + next.id)}>下一場 ${sayWhen(whenOf(next))}</${Btn}>` : html`<${Btn} block icon="calendar-plus" onClick=${() => planNext(m, pane)}>約下一次</${Btn}>`}<${Btn} block icon="notebook-text" onClick=${() => (kept ? pane.go(routeOf(kept)) : keepNote(m, pane))}>${kept ? '看筆記' : '放進筆記'}</${Btn}></div></${Section}>`;
}
async function planNext(m, pane) {
  // 本來就是固定開的會，直接準備下一次，不用再排
  const w = whenOf(m), series = m.eventKey?.includes('@') && store.peek(m.eventKey.split('@')[0]), occ = series && !series.deletedAt ? nextOf(series, w.endAt || m.endedAt) : null, key = occ && keyOf(occ);
  if (occ && !meetings().some((x) => x.eventKey === key)) { const n = nextFrom(m, { startAt: occ.startAt, endAt: occ.endAt, eventKey: key }); toast(`下一次是${sayWhen(n)}`, { action: { label: '去準備', run: () => pane.go('#/meeting/' + n.id) } }); return; }
  const base = w.startAt || m.startedAt, min = w.endAt ? diffMinutes(w.startAt, w.endAt) : 60, date = addDays(dateOf(base), 7), start = timeOf(base) || '10:00', [h, k] = start.split(':').map(Number), end = h * 60 + k + min < 1440 ? `${String(Math.floor((h * 60 + k + min) / 60)).padStart(2, '0')}:${String((k + min) % 60).padStart(2, '0')}` : undefined;
  const ids = await openCreate({ title: titleOf(m), date, start, end, links: [m.id], mode: 'full' }), ev = ids?.[0] && store.peek(ids[0]); if (!ev) return;
  const n = nextFrom(m, { startAt: ev.startAt, endAt: ev.endAt, eventKey: ev.recurrence ? `${ev.id}@${dateOf(ev.startAt)}` : ev.id }); toast('約好了', { action: { label: '去準備', run: () => pane.go('#/meeting/' + n.id) } });
}
async function keepNote(m, pane) {
  const w = whenOf(m), at = w.startAt || m.startedAt; try { const n = await createNote({ title: `${titleOf(m)}的紀錄`, type: 'meeting', markdown: recap(m, { when: w, actions: actionsOf(m), md: true, notes: true }), links: [{ to: m.id, rel: '會議' }] }, { label: '放進筆記' });
    store.update(n.id, { info: { date: dateOf(at), start: timeOf(at) || '', end: timeOf(w.endAt) || '', place: w.place, people: peopleOf(m).map((p) => p.name).join('、') } }, { undo: false }); quiet(m.id, { noteId: n.id }, '放進筆記'); toast('放進筆記了', { action: { label: '打開', run: () => pane.go(routeOf(store.peek(n.id))) } }); } catch (e) { toast(e.message, { tone: 'bad' }); }
}

function Votes({ m }) { const l = pollsOf(m).filter((p) => tally(p).total); return l.length > 0 && html`<${Section} title="投票">${l.map((p) => html`<div class="mt-poll" key=${p.id}><h3>${p.q}</h3><${Bars} t=${tally(p)} /></div>`)}</${Section}>`; }
function Open({ m }) { const l = asksOf(m).filter((a) => !a.done); return l.length > 0 && html`<${Section} title="還沒回答的"><ul class="mt-open">${l.map((a) => html`<li key=${a.id}><span>${a.text}</span><${Btn} size="s" kind="plain" onClick=${() => change(m.id, 'asks', a.id, { done: true }, '回答了')}>回答了</${Btn}></li>`)}</ul></${Section}>`; }
/** 排的和實際花的。差很多的那一項，下次就知道要多排 */
function Took({ m }) {
  const list = agendaOf(m).filter((a) => a.spent > 0); if (!m.startedAt || !m.endedAt) return null; const real = Math.max(1, Math.round((Date.parse(m.endedAt) - Date.parse(m.startedAt)) / MIN)), plan = totalOf(m);
  return html`<${Section} title="花了多久" note=${list.length ? `排 ${fmtDuration(plan)}` : ''}><p class="mt-took"><b class="num">${fmtDuration(real)}</b>${fmtRelDay(m.startedAt)} ${timeOf(m.startedAt)} 開始</p>${list.length > 0 && html`<ul class="mt-took-l">${list.map((a) => { const n = Math.max(1, Math.round(a.spent / MIN)), more = n - lengthOf(a); return html`<li key=${a.id}><span>${a.title}</span><b class="num">${n} 分</b><small class=${more > 2 ? 'is-past' : ''}>${more > 2 ? `多 ${more}` : more < -2 ? `少 ${-more}` : '剛好'}</small></li>`; })}</ul>`}</${Section}>`;
}
function Review({ m }) {
  const r = m.review || {}, [t, set] = useState(null), put = (p) => edit(m.id, (x) => ({ review: { ...(x.review || {}), ...p } }), '回顧');
  return html`<${Section} title="回顧"><div class="mt-form cz-form"><${Seg} block label="這場會值得開嗎" value=${r.worth || ''} options=${[{ v: 'yes', label: '值得' }, { v: 'half', label: '普通' }, { v: 'no', label: '可以不開' }]} onChange=${(worth) => put({ worth })} /><${Input} value=${t ?? (r.text || '')} onInput=${set} onBlur=${() => { if (t !== null && t.trim() !== (r.text || '')) put({ text: t.trim() }); set(null); }} placeholder="下次要改什麼" aria-label="下次要改什麼" /></div></${Section}>`;
}
