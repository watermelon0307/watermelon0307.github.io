// 一場會議一頁。開始之前只有準備的內容；開始之後上方多一排「開會前、開會中、開會後」，會自己換到現在該看的那一頁。
import { html, useEffect, useState } from '../../core/lib.mjs';
import { Page, Seg, Btn, IconBtn, Empty, EditText, Note, objectMenu, toast } from '../../core/ui.mjs';
import { usePane } from '../../core/router.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { timeOf, fmtRelDay } from '../../core/time.mjs';
import { usePlace } from '../../ai/context.mjs';
import { openEvent } from '../calendar/open.mjs';
import { canPeer } from '../../sync/peer.mjs';
import { warm } from './bell.mjs';
import { Before } from './before.mjs';
import { During } from './during.mjs';
import { After } from './after.mjs';
import { RecBar, askTalk, finishNow, recOf, useLost } from './talk.mjs';
import { actionsOf, edit, endMeeting, isMeeting, startMeeting, toCalendar, whenOf } from './data.mjs';
import { forgotten, lastSign, recap, sayWhen, stateOf } from './logic.mjs';

const TABS = [['plan', '開會前'], ['live', '開會中'], ['done', '開會後']];
export function One({ id, go: then }) {
  const pane = usePane(), m = store.get(id), ok = isMeeting(m), state = stateOf(m), [tab, setTab] = useState(state); useLost(m);
  useEffect(() => { setTab(state); }, [state]);
  useEffect(() => { if (then === 'recap') import('./recap.mjs').then((x) => x.openRecap(id)); }, []);
  usePlace(ok ? { title: titleOf(m), ids: [id], text: () => { const x = store.peek(id); return isMeeting(x) ? `會議「${titleOf(x)}」\n${recap(x, { when: whenOf(x), actions: actionsOf(x), notes: true })}`.slice(0, 6000) : ''; } } : null);
  if (!ok) return html`<${Page} title="會議" class="mt" back=${() => pane.go('#/meeting')}><${Empty} icon="search-x" title=${m?.deletedAt ? '這場會議在垃圾桶裡' : '找不到這場會議'} action=${html`<${Btn} onClick=${() => pane.go('#/meeting')}>看所有會議</${Btn}>`} /></${Page}>`;
  const w = whenOf(m), rec = recOf(m), start = () => { warm(); startMeeting(id); };
  return html`<${Page} class=${`mt mt-one at-${tab}`} wide=${tab === 'live'} back=${() => pane.go('#/meeting')} title=${html`<h1><${EditText} value=${m.title} placeholder="這場要談什麼" onSave=${(title) => edit(id, { title }, '改名字')} /></h1>`} sub=${[state === 'live' ? `${timeOf(m.startedAt)} 開始` : sayWhen(w), w.place].filter(Boolean).join('・') || undefined}
    actions=${state === 'live' && !rec && html`<${IconBtn} n="mic" label="錄下這場會議" onClick=${() => askTalk(id)} />`} more=${() => moreItems(m, w, pane)}
    tabs=${state !== 'plan' && html`<${Seg} block=${pane.size === 'narrow'} label="看哪一段" value=${tab} options=${TABS.map(([v, label]) => ({ v, label }))} onChange=${setTab} />`}
    foot=${state === 'plan' && html`<${Btn} kind="primary" size="l" block icon="play" onClick=${start}>開始開會</${Btn}>`}>
    ${rec && html`<${RecBar} m=${m} />`}${forgotten(m, Date.now()) && html`<${Forgot} m=${m} />`}
    ${tab === 'plan' ? html`<${Before} m=${m} />` : tab === 'live' ? html`<${During} m=${m} state=${state} onStart=${start} />` : html`<${After} m=${m} state=${state} />`}
  </${Page}>`;
}
/** 忘了按結束：問一句就好，用最後有動靜的時間收尾，時數才不會變成一整晚 */
function Forgot({ m }) {
  const t = lastSign(m); const close = () => { endMeeting(m.id, Math.max(t, Date.parse(m.startedAt) || t)); toast('會議結束了'); };
  return html`<${Note} tone="warn" icon="alarm-clock" action=${html`<${Btn} size="s" onClick=${close}>結束</${Btn}>`}>這場會還沒結束。最後一次有動靜是${fmtRelDay(new Date(t))} ${timeOf(new Date(t))}。</${Note}>`;
}
function moreItems(m, w, pane) {
  const live = stateOf(m) === 'live', ding = settings.peek('meeting.ding', true);
  return [live && canPeer() && { label: '讓手機加入', icon: 'smartphone', run: () => import('./invite.mjs').then((x) => x.invite(m.id)) }, live && { label: '時間到響一聲', icon: 'bell', checked: ding, run: () => settings.set('meeting.ding', !ding) },
    w.occ ? { label: '看日曆上的行程', icon: 'calendar', run: () => openEvent(w.occ) } : stateOf(m) === 'plan' && w.startAt && { label: '放進日曆', icon: 'calendar-plus', run: () => { if (toCalendar(m)) toast('放進日曆了', { undo: true }); } },
    stateOf(m) === 'done' && { label: '繼續開', icon: 'rotate-ccw', run: () => { warm(); startMeeting(m.id); } }, live && { label: '結束會議', icon: 'square', run: () => finishNow(m.id) }, '-', ...objectMenu(m, { hide: ['open', 'rename'] })].filter(Boolean);
}
