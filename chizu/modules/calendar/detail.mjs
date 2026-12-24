// 日程的詳細小卡：什麼時候、在哪、要帶什麼，加上現在最可能要按的那幾顆按鈕。桌面在點的地方彈出，手機從底部升起。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { isOn, titleOf, iconOf } from '../../core/registry.mjs';
import { calTz, occurrenceByKey, editEvent, setTaskDone, isTaskOpen } from '../../core/agenda.mjs';
import { today, diffDays, addDays, addMinutes, diffMinutes, startOfWeek, fmtDuration } from '../../core/time.mjs';
import { Icon, IconBtn, Btn, Chip, Cat, Check, Note, Clamp, MonthCal, Relations, addLink, openObject, popover, dialog, menu, toast, lightbox, download, useNow, useAsync, isPhone, cx } from '../../core/ui.mjs';
import { blobs } from '../../core/blobs.mjs';
import { zonedToISO } from '../../cal/tz.mjs';
import { openEdit, openPlan, openExtra, moveEvent, removeEvent, occOf, keyOf, isSeries } from './open.mjs';
import { start, finish, cancel, reopen, snooze, nextInChain } from './extras/act.mjs';
import { CATS } from './create/draft.mjs';
import { factsOf, templateOf } from './create/templates.mjs';
import { zoneName } from './create/zones.mjs';
import { sayDay, sayRepeat, sayRemind, sayStart, saySpan, localDay, localTime, STATUS } from './create/words.mjs';
import { roadWord } from './plan/road.mjs';
import { sayRange } from './plan/range.mjs';
import { sayFlows } from './create/flows.mjs';

export function openDetail(o, anchor) {
  if (!o || typeof o === 'string') { toast('這個日程已經不在了。', { tone: 'warn' }); return Promise.resolve(); }
  const render = ({ close }) => (o.task ? html`<${TaskCard} o=${o} close=${close} />` : html`<${Card} k=${keyOf(o)} close=${close} />`), title = titleOf(o.event);
  return anchor && !isPhone.peek() ? popover(anchor, render, { width: 376, cls: 'cm-in-pop' }).done : dialog(render, { bare: true, title, cls: 'cm-in-sheet' }).done;
}

// ---------- 現在該按哪一顆 ----------
const soon = (o, now) => Date.parse(o.startAt) - now < 30 * 60000 && Date.parse(o.endAt) > now;
export function actionsOf(o, now = Date.now()) {
  const ev = o.event, s = ev.status || 'scheduled', far = localDay(o.startAt) > today(), past = !o.allDay && Date.parse(o.endAt) <= now;
  const A = { start: { id: 'start', label: '開始執行', icon: 'play', run: () => start(o) }, done: { id: 'done', label: '已經完成', icon: 'circle-check', run: () => finish(o) }, d10: { id: 'd10', label: '延後10分', icon: 'clock', run: () => snooze(o, 10) }, d30: { id: 'd30', label: '延後30分', icon: 'clock-3', run: () => snooze(o, 30) }, plan: { id: 'plan', label: '重新安排', icon: 'calendar-sync', run: () => openPlan('free', { event: o }) }, cancel: { id: 'cancel', label: '取消本次', icon: 'calendar-x', run: () => cancel(o) } };
  if (['birthday', 'countdown'].includes(ev.template) || (o.allDay && ev.busy === 'free')) return []; if (o.allDay) return [A.done, A.plan, A.cancel].map((a) => ({ ...a, main: a.id === 'done' && !far }));
  if (far) return [A.start, A.plan, A.cancel]; const main = s === 'started' || past ? 'done' : soon(o, now) ? 'start' : null;
  return [s !== 'started' && A.start, A.done, A.d10, A.d30, A.plan, A.cancel].filter(Boolean).map((a) => ({ ...a, main: a.id === main }));
}
const mapURL = (q) => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q);
const Fact = ({ icon, children, end, sub }) => html`<div class="cm-fact"><${Icon} n=${icon} /><div>${children}${sub && html`<small>${sub}</small>`}</div>${end}</div>`;

// ---------- 小卡 ----------
function Card({ k, close }) {
  const [key, setKey] = useState(k), live = store.get(key.split('@')[0]), o = live && !live.deletedAt ? occurrenceByKey(key) : null; useNow(30000);
  if (!o) return html`<div class="cm-card"><p class="cm-none">這一次已經移走或刪掉了。</p><footer class="cm-two"><${Btn} onClick=${() => close()}>好</${Btn}></footer></div>`;
  const ev = o.event, tz = calTz(), cal = store.get(ev.calendarId || 'main'), locked = !!(ev.readonly || cal?.readonly), s = ev.status || 'scheduled', acts = s === 'done' || s === 'cancelled' || locked ? [] : actionsOf(o), facts = factsOf(ev), out = (fn) => (...a) => { close(); fn(...a); };
  const away = !o.allDay && ev.timezone && ev.timezone !== tz && localTime(o.startAt, ev.timezone) !== localTime(o.startAt, tz), min = o.allDay ? 0 : diffMinutes(o.startAt, o.endAt), left = diffDays(today(), localDay(o.startAt)), more = [ev.recurrence && sayRepeat(ev.recurrence), !o.allDay && left > 2 && `還有 ${left} 天`, ev.flexibility === 'tentative' && '暫定'].filter(Boolean);
  const moved = (r) => { if (r?.id && r.id !== ev.id) setKey(keyOf(occOf(r))); };
  return html`<article class=${cx('cm-card', 'c-' + (ev.category || 'other'), 'is-' + s)}>
    <header><div class="cm-card-t"><${Cat} id=${ev.category}>${CATS.find((c) => c.v === ev.category)?.label || '其他'}${cal && ev.calendarId !== 'main' ? `・${cal.title}` : ''}</${Cat}>${s !== 'scheduled' && html`<${Chip} tone=${{ started: 'info', done: 'ok', cancelled: undefined }[s]}>${STATUS[s]}</${Chip}>`}<span class="sp" />${!locked && html`<${IconBtn} n="pencil" label="編輯" onClick=${out(() => openEdit(o))} />`}<${IconBtn} n="ellipsis" label="更多" onClick=${(e) => menu(e.currentTarget, moreMenu(o, { close, locked, moved }))} /><${IconBtn} n="x" label="關閉" onClick=${() => close()} /></div>
      <h3>${ev.icon && html`<${Icon} n=${ev.icon} style=${ev.color ? { color: ev.color } : undefined} />`}${titleOf(ev)}</h3>
      <p class="cm-at"><b>${sayDay(localDay(o.startAt))}</b><span>${saySpan(o.startAt, o.endAt)}</span>${min > 0 && html`<small>${fmtDuration(min)}</small>`}</p>
      ${(more.length > 0 || away) && html`<p class="cm-sub">${more.join('・')}${away ? `${more.length ? '・' : ''}${zoneName(ev.timezone)}時間 ${localTime(o.startAt, ev.timezone)}` : ''}</p>`}</header>
    ${acts.length > 0 && html`<div class="cm-acts">${acts.map((a) => html`<button type="button" key=${a.id} class=${cx(a.main && 'is-main')} onClick=${() => { if (a.id === 'plan') close(); a.run(); }}><${Icon} n=${a.icon} />${a.label}</button>`)}</div>`}
    ${(s === 'done' || s === 'cancelled') && !locked && html`<div class="cm-over"><${Icon} n=${s === 'done' ? 'circle-check' : 'calendar-x'} /><span>${s === 'done' ? '這件做完了' : '這一次取消了'}</span><${Btn} size="s" onClick=${() => reopen(o)}>${s === 'done' ? '還沒完成' : '恢復'}</${Btn}></div>`}
    ${locked && html`<${Note}>這是訂閱來的日程，不能直接改。要改的話，先用「更多」複製一份。</${Note}>`}
    <div class="cm-facts">
      ${ev.location && html`<${Fact} icon="map-pin" end=${html`<a class="cm-go" href=${mapURL(ev.location)} target="_blank" rel="noopener noreferrer">地圖</a>`} sub=${ev.travelMinutes ? roadWord(ev.travelMinutes) : ''}>${ev.location}</${Fact}>`}
      ${ev.url && html`<${Fact} icon="video" end=${html`<a class="cm-go" href=${ev.url} target="_blank" rel="noopener noreferrer">加入</a>`}><span class="cm-cut">${ev.url.replace(/^https?:\/\//, '')}</span></${Fact}>`}
      ${ev.participants?.length > 0 && html`<${Fact} icon="users">${ev.participants.map((p) => p.name + ({ yes: '（會來）', no: '（不能來）', maybe: '（不一定）' }[p.reply] || '')).join('、')}</${Fact}>`}
      ${facts.length > 0 && html`<${Fact} icon=${templateOf(ev.template)?.icon || 'list'}><dl class="cm-dl">${facts.map((f) => html`<div key=${f.id}><dt>${f.label}</dt><dd>${f.value}</dd></div>`)}</dl></${Fact}>`}
      ${ev.flexibility !== 'fixed' && sayRange(ev.constraints) && s !== 'done' && html`<${Fact} icon="move">可以挪到 ${sayRange(ev.constraints)}</${Fact}>`}
      ${ev.reminders?.length > 0 && s !== 'done' && html`<${Fact} icon="bell">${ev.reminders.map((r) => sayRemind(r.offsetMinutes) + (r.text ? `「${r.text}」` : '')).join('、')}</${Fact}>`}
      ${ev.flows?.length > 0 && s !== 'done' && html`<${Fact} icon="workflow">${sayFlows(ev.flows)}</${Fact}>`}
      ${ev.description && html`<${Fact} icon="notepad-text"><${Clamp} lines=${5}>${ev.description}</${Clamp}></${Fact}>`}
      ${ev.dependsOn?.length > 0 && html`<${Waiting} ev=${ev} />`}
      ${ev.attachments?.length > 0 && html`<${Fact} icon="paperclip"><div class="cz-chips">${ev.attachments.map((a) => html`<${Chip} key=${a.blobId} onClick=${() => openFile(a, ev.attachments)}>${a.name || '附件'}</${Chip}>`)}</div></${Fact}>`}
    </div>
    ${ev.checklist?.length > 0 && html`<${Prep} o=${o} locked=${locked} />`}
    ${store.linksOf(ev.id).length > 0 && html`<${Relations} id=${ev.id} />`}
    ${!locked && html`<footer class="cm-end">${store.linksOf(ev.id).length === 0 && html`<${Chip} class="is-ghost" icon="link" onClick=${() => addLink(ev.id)}>連到筆記、待辦</${Chip}>`}<${Maybe} ev=${ev} close=${close} />${templateOf(ev.template)?.after && s === 'scheduled' && html`<${Chip} class="is-ghost" icon=${templateOf(ev.template).after.icon} onClick=${out(() => openPlan(templateOf(ev.template).after.plan, { event: o }))}>${templateOf(ev.template).after.label}</${Chip}>`}</footer>`}
  </article>`;
}
// 準備事項：重複的日程每一次各勾各的
function Prep({ o, locked }) {
  const list = o.event.checklist, n = list.filter((c) => c.completed).length, flip = (i) => editEvent(o, { checklist: list.map((c, k) => (k === i ? { ...c, completed: !c.completed } : c)) }, { scope: 'one', label: '勾準備事項', merge: 'prep' + o.key });
  return html`<section class="cm-prep"><h4>準備事項<small>${n} / ${list.length}</small></h4>${list.map((c, i) => html`<label key=${i} class=${cx(c.completed && 'is-done')}><${Check} on=${c.completed} label=${c.title} disabled=${locked} onChange=${() => flip(i)} /><span>${c.title}</span></label>`)}</section>`;
}
function Waiting({ ev }) { const list = ev.dependsOn.map((d) => store.get(d.id || d)).filter((x) => x && !x.deletedAt); return list.length ? html`<${Fact} icon="git-branch">${list.map((x) => html`<span key=${x.id} class="cm-wait-one">${x.status === 'done' ? '已完成' : '要先做完'}：${titleOf(x)}</span>`)}</${Fact}>` : null; }
// 知識庫、筆記裡可能用得到的，最多三個
function Maybe({ ev, close }) {
  const [list] = useAsync(() => import('./extras/pack.mjs').then((m) => m.related(ev, 3)), [ev.id, ev.title]); if (!list) return null;
  return list.map((x) => html`<button type="button" key=${x.id} class="cz-chip is-ghost" title="可能用得到" onClick=${() => { close(); openObject(x); }}><${Icon} n=${iconOf(x)} /><span>${titleOf(x)}</span></button>`);
}
async function openFile(a, all) {
  if (a.mime?.startsWith('image/')) { const pics = all.filter((x) => x.mime?.startsWith('image/')); lightbox(pics.map((x) => ({ blobId: x.blobId, caption: x.name })), pics.indexOf(a)); return; }
  const b = await blobs.blob(a.blobId); if (b) download(b, a.name || '附件'); else toast('這個附件不在這台裝置上。', { tone: 'warn' });
}

function moreMenu(o, { close, locked, moved }) {
  const ev = o.event, out = (fn) => () => { close(); fn(); }, x = (kind, args) => out(() => openExtra(kind, { event: o, ...args })), next = nextInChain(ev);
  return [
    !locked && { label: '移到別天', icon: 'calendar-arrow-down', run: async () => moved(await moveDay(o)) }, { label: '複製', icon: 'copy', run: x('copy') },
    { label: '加進手機行事曆', icon: 'smartphone', hint: '芝芝關著也會響', run: x('export', { full: true }) }, { label: '分享', icon: 'share-2', sub: [{ label: '分享卡', icon: 'image', run: x('card') }, { label: 'QR 圖', icon: 'qr-code', run: x('qr') }, { label: '複製文字', icon: 'clipboard', run: async () => (await import('./extras/who.mjs')).copyShare(o) }, { label: '投票選時間', icon: 'vote', run: x('vote') }] },
    !locked && { label: '準備與安排', icon: 'package', sub: [{ label: '準備包', icon: 'package', hint: '把用得到的收在一起', run: x('pack') }, { label: '疊在一起', icon: 'layers', hint: '順路或同時做的事收成一疊', run: x('stack') }, ev.flexibility === 'tentative' && { label: '確定下來', icon: 'calendar-check', run: () => { editEvent(o, { flexibility: 'fixed', busy: 'busy' }, { scope: 'all', label: '確定日程' }); toast('已確定，會擋住這段時間', { undo: true }); } }, { label: '轉成待辦', icon: 'list-checks', run: () => { const t = store.create('task', { title: titleOf(ev), plannedAt: o.allDay ? null : o.startAt, due: localDay(o.startAt), estimate: o.allDay ? null : diffMinutes(o.startAt, o.endAt), links: [{ to: ev.id, rel: '來源' }] }, { label: '轉成待辦' }); toast(`已加到待辦「${titleOf(t)}」`, { undo: true }); } }].filter(Boolean) },
    isOn('notes') && { label: '做成筆記', icon: 'file-pen-line', hint: '時間、地點和準備事項帶過去', run: async () => { const { note, had } = await (await import('./to-note.mjs')).noteFromEvent(o); close(); if (!had) toast('做成筆記了', { undo: true }); openObject(note); } },
    next && { label: `接著：${titleOf(next.event)}`, icon: 'git-branch', run: out(() => openDetail(next)) }, !locked && { label: '歷史', icon: 'history', hint: '看改過什麼、回到以前', run: x('history') }, '-',
    !locked && { label: isSeries(ev) ? '刪除…' : '刪除', icon: 'trash-2', danger: true, run: async () => { if (await removeEvent(o)) close(); } }
  ].filter(Boolean);
}

// ---------- 移到別天：時刻不變 ----------
export async function moveDay(x) {
  const o = occOf(x); if (!o) return null; const from = localDay(o.startAt), sat = addDays(startOfWeek(from), 5), quick = [['前一天', addDays(from, -1)], ['隔天', addDays(from, 1)], [from < sat ? '那個週末' : '下個週末', from < sat ? sat : addDays(sat, 7)], ['下週同一天', addDays(from, 7)]].filter(([, d]) => d >= today());
  const d = await dialog(({ close }) => html`<div class="cm-ask"><h3>移到哪一天？</h3><p>「${titleOf(o.event)}」現在在 ${sayStart(o.startAt)}。</p><div class="cz-chips">${quick.map(([l, v]) => html`<${Chip} key=${l} onClick=${() => close(v)}>${l}</${Chip}>`)}</div><${MonthCal} value=${from} onPick=${close} /></div>`, { bare: true, title: '移到哪一天' }).done;
  if (!d || d === from) return null; if (o.allDay) return moveEvent(o, { startAt: d, endAt: addDays(d, diffDays(o.startAt, o.endAt)), allDay: true });
  const startAt = zonedToISO(d, localTime(o.startAt), calTz()); return moveEvent(o, { startAt, endAt: addMinutes(startAt, diffMinutes(o.startAt, o.endAt)) });
}

// ---------- 排進日曆的待辦 ----------
function TaskCard({ o, close }) {
  const t = store.get(o.event.id); if (!t || t.deletedAt) return html`<div class="cm-card"><p class="cm-none">這個待辦已經不在了。</p></div>`; const open = isTaskOpen(t);
  return html`<article class="cm-card c-other"><header><div class="cm-card-t"><${Icon} n="list-checks" /><span class="cm-kind">待辦</span><span class="sp" /><${IconBtn} n="x" label="關閉" onClick=${() => close()} /></div><h3>${titleOf(t)}</h3><p class="cm-at"><b>${sayDay(localDay(o.startAt))}</b><span>${saySpan(o.startAt, o.endAt)}</span></p></header>
    <div class="cm-acts"><button type="button" class=${cx(open && 'is-main')} onClick=${() => { setTaskDone(t.id, open); toast(open ? '完成了' : '改回還沒完成', { undo: true }); close(); }}><${Icon} n="circle-check" />${open ? '做完了' : '還沒完成'}</button><button type="button" onClick=${() => { close(); openObject(t); }}><${Icon} n="arrow-up-right" />打開待辦</button><button type="button" onClick=${() => { store.update(t.id, { plannedAt: null }, { label: '從日曆拿掉' }); toast('已從日曆拿掉，待辦還在', { undo: true }); close(); }}><${Icon} n="calendar-x" />不排了</button></div></article>`;
}
