// 日程投票：列幾個時間請大家選。沒有伺服器，選項放在連結裡傳出去，對方選完再把回覆連結傳回來；也能自己幫別人記。
import { html, useState } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { settings } from '../../../core/settings.mjs';
import { titleOf } from '../../../core/registry.mjs';
import { calTz, scheduleOpts } from '../../../core/agenda.mjs';
import { today, addDays, addMinutes, diffMinutes, nowISO } from '../../../core/time.mjs';
import { freeSlots } from '../../../cal/index.mjs';
import { zonedToISO } from '../../../cal/tz.mjs';
import { isHidden } from '../../../cal/share.mjs';
import { sheet, Btn, IconBtn, Icon, Field, Input, Seg, DateField, TimeField, Stepper, Note, copyText, toast, confirm, cx } from '../../../core/ui.mjs';
import { openCreate, openEvent } from '../open.mjs';
import { busyList } from '../plan/check.mjs';
import { blankForm, fromEvent } from '../create/draft.mjs';
import { sayWhen } from '../create/words.mjs';
import { linkTo, unpack, str, when, eventFrom } from './link.mjs';

const SAY = { y: '可以', m: '勉強', n: '不行' }, optWhen = (x) => sayWhen({ startAt: x.startAt, endAt: x.endAt });
export const countOf = (p, id) => ({ y: p.votes.filter((v) => v.picks[id] === 'y'), m: p.votes.filter((v) => v.picks[id] === 'm'), n: p.votes.filter((v) => v.picks[id] === 'n') });
export const bestOf = (p) => (p.votes.length ? [...p.options].sort((a, b) => { const s = (x) => { const c = countOf(p, x.id); return c.y.length * 2 + c.m.length - c.n.length * 3; }; return s(b) - s(a) || a.startAt.localeCompare(b.startAt); })[0] : null);
const send = async (url, title) => { if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title, url }); return; } catch (e) { if (e.name === 'AbortError') return; } } if (await copyText(url)) toast('連結已複製，貼給對方就好', { icon: 'link' }); };

export const vote = (args = {}) => { const id = args.poll; return sheet(({ close }) => html`<${Polls} event=${args.event} date=${args.date} first=${id} close=${close} />`, { title: '日程投票', sub: '列幾個時間，請大家選', size: 'm' }).done; };
function Polls({ event, date, first, close }) {
  const list = store.all('calpoll').sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [open, setOpen] = useState(first || (event || !list.length ? 'new' : null)), p = open && open !== 'new' && store.get(open), back = () => setOpen(null);
  if (open === 'new') return html`<${NewPoll} event=${event} date=${date} back=${list.length ? back : null} done=${setOpen} />`; if (p) return html`<${Poll} p=${p} back=${back} close=${close} />`;
  return html`<div class="cm-panel"><div class="cm-pick">${list.map((x) => html`<button type="button" key=${x.id} onClick=${() => setOpen(x.id)}><b>${x.title}</b><small>${x.eventId ? '已決定' : `${x.votes.length} 人回覆`}</small></button>`)}</div><footer class="cm-foot"><${Btn} kind="primary" size="l" block icon="plus" onClick=${() => setOpen('new')}>新的投票</${Btn}></footer></div>`;
}
const Back = ({ onClick }) => (onClick ? html`<button type="button" class="cm-back" onClick=${onClick}><${Icon} n="chevron-left" />返回</button>` : null);
function NewPoll({ event: o, date, back, done }) {
  // 投票連結是給別人看的：設成「只有我」的，名稱和地點不先帶進來
  const show = o && !isHidden(o), [title, setTitle] = useState(show ? titleOf(o.event) : ''), [place, setPlace] = useState((show && o.event.location) || ''), [len, setLen] = useState(o && !o.allDay ? diffMinutes(o.startAt, o.endAt) : 60), [opts, setOpts] = useState(o ? [{ startAt: o.startAt, endAt: o.endAt }] : []), [d, setD] = useState(date || addDays(today(), 1)), [t, setT] = useState('19:00');
  const put = (l) => setOpts([...opts, ...l].filter((x, i, a) => a.findIndex((y) => y.startAt === x.startAt) === i).sort((a, b) => a.startAt.localeCompare(b.startAt)).slice(0, 12)), add = () => { const s = zonedToISO(d, t, calTz()); put([{ startAt: s, endAt: addMinutes(s, len) }]); };
  const free = () => { const a = addDays(today(), 1), b = addDays(today(), 10), l = freeSlots(busyList(a, b), scheduleOpts({ now: nowISO(), from: a, to: b, durationMin: len, limit: 5 })); if (l.length) put(l.map(({ startAt, endAt }) => ({ startAt, endAt }))); else toast('接下來十天沒有這麼長的空檔，縮短一點試試。', { tone: 'warn' }); };
  const save = () => done(store.create('calpoll', { title: title.trim(), place: place.trim(), options: opts.map((x, i) => ({ id: String.fromCharCode(97 + i), ...x })) }, { label: '建立投票' }).id);
  return html`<div class="cm-panel"><${Back} onClick=${back} /><${Field} label="什麼事" hint=${o && !show ? '這件設成「只有我」，名稱和地點沒有帶過來。' : ''}><${Input} auto=${!title} value=${title} placeholder="例如：讀書會" onInput=${setTitle} /></${Field}><${Field} label="在哪裡"><${Input} value=${place} placeholder="可以不寫" onInput=${setPlace} /></${Field}><${Field} row label="大概多久"><${Stepper} label="大概多久" value=${len} min=${15} max=${720} step=${15} unit="分" onChange=${setLen} /></${Field}>
    <${Field} label="給大家選的時間">${opts.length > 0 && html`<div class="cm-list">${opts.map((x) => html`<div key=${x.startAt}><${Icon} n="calendar-blank" /><span class="sp">${optWhen(x)}</span><${IconBtn} n="x" size="s" label=${`拿掉 ${optWhen(x)}`} onClick=${() => setOpts(opts.filter((y) => y !== x))} /></div>`)}</div>`}<div class="cm-add"><${DateField} value=${d} clear=${false} min=${today()} onChange=${setD} /><${TimeField} value=${t} clear=${false} onChange=${setT} /><${Btn} icon="plus" onClick=${add}>加入</${Btn}></div><button type="button" class="cm-mini" onClick=${free}><${Icon} n="calendar-search" />放進我有空的時間</button></${Field}>
    <footer class="cm-foot"><${Btn} kind="primary" size="l" block disabled=${!title.trim() || opts.length < 2} onClick=${save}>${opts.length < 2 ? '至少放兩個時間' : '做好投票'}</${Btn}></footer></div>`;
}
const linkOf = (p) => linkTo('vote', { i: p.id, t: p.title, p: p.place || undefined, o: p.options.map((x) => [x.startAt, x.endAt]) });
function Poll({ p, back, close }) {
  const [mine, setMine] = useState(false), best = bestOf(p), max = Math.max(1, p.votes.length), del = async () => { if (await confirm({ title: '刪除這個投票？', text: '收到的回覆也會一起刪掉，可以復原。', ok: '刪除', danger: true })) { store.remove(p.id, { label: '刪除投票' }); toast('已刪除投票', { undo: true }); back(); } };
  const use = async (x) => { const f = fromEvent({ title: p.title, startAt: x.startAt, endAt: x.endAt, allDay: x.startAt.length === 10, location: p.place, participants: p.votes.filter((v) => v.picks[x.id] !== 'n' && v.name !== '我').map((v) => ({ name: v.name, reply: v.picks[x.id] === 'y' ? 'yes' : 'maybe' })), reminders: blankForm().reminders }); close(); const [id] = await openCreate({ forms: [f] }); if (id) store.update(p.id, { eventId: id }); };
  if (mine) return html`<${Answer} poll=${p} back=${() => setMine(false)} onDone=${(v) => { record(p.id, v); setMine(false); }} ok="記下來" who="誰的回覆" />`;
  return html`<div class="cm-panel"><${Back} onClick=${back} /><p class="cm-lead"><b>${p.title}</b>${p.place ? `・${p.place}` : ''}</p><div class="cm-poll">${p.options.map((x) => { const c = countOf(p, x.id), good = best?.id === x.id && c.y.length > 0; return html`<div key=${x.id} class=${cx(good && 'is-best')}><span><b>${optWhen(x)}</b><small>${p.votes.length ? [c.y.length && `可以：${c.y.map((v) => v.name).join('、')}`, c.m.length && `勉強：${c.m.map((v) => v.name).join('、')}`, c.n.length && `不行：${c.n.map((v) => v.name).join('、')}`].filter(Boolean).join('　') : '還沒有人回覆'}</small><i><em style=${{ width: (c.y.length / max) * 100 + '%' }} /><em class="is-m" style=${{ width: (c.m.length / max) * 100 + '%' }} /></i></span><${Btn} size="s" kind=${good && !p.eventId ? 'primary' : undefined} onClick=${() => use(x)}>就這天</${Btn}></div>`; })}</div>
    ${p.eventId && store.peek(p.eventId) && html`<button type="button" class="cm-link-c" onClick=${() => { close(); openEvent(p.eventId); }}><${Icon} n="calendar-check" /><span>已經排好了，打開日程</span><${Icon} n="chevron-right" /></button>`}<p class="cm-tip">把連結傳給大家，對方選完會得到一個回覆連結，傳回來點開就會算進來。</p>
    <footer class="cm-foot"><${IconBtn} n="trash-2" label="刪除這個投票" onClick=${del} /><${Btn} onClick=${() => setMine(true)}>自己記一筆</${Btn}><${Btn} kind=${best && !p.eventId ? undefined : 'primary'} size="l" block icon="share-2" onClick=${() => send(linkOf(p), p.title)}>傳投票連結</${Btn}></footer></div>`;
}
const record = (id, v) => store.update(id, (p) => { p.votes = [...p.votes.filter((x) => x.name !== v.name), { ...v, at: nowISO() }]; }, { label: `記下${v.name}的回覆` });
function Answer({ poll, back, onDone, ok, who = '你的名字' }) {
  const [name, setName] = useState(who === '你的名字' ? settings.peek('me.name', '') : ''), [picks, set] = useState({}), all = poll.options.every((x) => picks[x.id]);
  return html`<div class="cm-panel"><${Back} onClick=${back} /><p class="cm-lead"><b>${poll.title}</b>${poll.place ? `・${poll.place}` : ''}</p><div class="cm-poll is-ask">${poll.options.map((x) => html`<div key=${x.id}><b>${optWhen(x)}</b><${Seg} size="s" label=${optWhen(x)} value=${picks[x.id]} onChange=${(v) => set({ ...picks, [x.id]: v })} options=${Object.entries(SAY).map(([v, label]) => ({ v, label }))} /></div>`)}</div><${Field} label=${who}><${Input} value=${name} maxlength=${30} onInput=${setName} /></${Field}><footer class="cm-foot"><${Btn} kind="primary" size="l" block disabled=${!all || !name.trim()} onClick=${() => onDone({ name: name.trim(), picks })}>${all ? ok : '每個時間都選一下'}</${Btn}></footer></div>`;
}

// ---------- 從連結打開 ----------
export async function arrive(q) {
  history.replaceState(null, '', '#/calendar');
  try {
    if (q.add) { await openCreate({ forms: [fromEvent({ ...eventFrom(unpack(q.add)), reminders: blankForm().reminders })], from: '別人分享的日程' }); return; }
    if (q.reply) { const d = unpack(q.reply), p = store.peek(str(d.i, 60)); if (p?.kind !== 'calpoll' || p.deletedAt) { toast('找不到這個投票。回覆連結要在發起投票的那台裝置打開。', { tone: 'warn' }); return; } const name = str(d.n, 30), picks = Object.fromEntries(p.options.map((x, i) => [x.id, 'ymn'.includes(String(d.p || '')[i]) ? d.p[i] : null]).filter(([, v]) => v)); if (!name || !Object.keys(picks).length) throw new Error('這個回覆不完整，請對方重新傳一次。'); record(p.id, { name, picks }); toast(`${name}回覆了`, { undo: true, icon: 'circle-check' }); vote({ poll: p.id }); return; }
    if (q.vote) { const d = unpack(q.vote), own = store.peek(str(d.i, 60)); if (own?.kind === 'calpoll' && !own.deletedAt) { vote({ poll: own.id }); return; } const options = (Array.isArray(d.o) ? d.o : []).slice(0, 12).map(([a, b], i) => ({ id: String.fromCharCode(97 + i), startAt: when(a), endAt: when(b) || when(a) })).filter((x) => x.startAt); if (!options.length || !str(d.t)) throw new Error('這個投票連結不完整，請對方重新傳一次。'); await sheet(() => html`<${Guest} poll=${{ id: str(d.i, 60), title: str(d.t), place: str(d.p), options }} />`, { title: '哪個時間可以？', size: 's' }).done; }
  } catch (e) { toast(e.message, { tone: 'bad' }); }
}
function Guest({ poll }) { const [url, setUrl] = useState(''); if (!url) return html`<${Answer} poll=${poll} ok="好了，做回覆連結" onDone=${(v) => setUrl(linkTo('reply', { i: poll.id, n: v.name, p: poll.options.map((x) => v.picks[x.id]).join('') }))} />`; return html`<div class="cm-panel"><${Note} tone="ok">選好了。把下面的回覆傳回去，對方點開就會收到。</${Note}><footer class="cm-foot"><${Btn} kind="primary" size="l" block icon="share-2" onClick=${() => send(url, `${poll.title}的回覆`)}>傳回覆</${Btn}></footer></div>`; }
