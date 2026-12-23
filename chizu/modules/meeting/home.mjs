// 會議首頁：接下來要開的（日曆上的一按就帶進來）、開過的；另一頁是所有會議做過的決定。
import { html, useState } from '../../core/lib.mjs';
import { Page, Section, Seg, Btn, Icon, Empty, Search, Row, List, menu, objectMenu, toast, usePress, useNow, useMore, cx } from '../../core/ui.mjs';
import { usePane } from '../../core/router.mjs';
import { titleOf } from '../../core/registry.mjs';
import { dateOf, timeOf, fmtRelDay, fmtDate, fmtDuration, fmtShort, diffMinutes } from '../../core/time.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { canPeer } from '../../sync/peer.mjs';
import { actionsOf, fromEvent, keyFor, meetings, onCalendar, whenOf } from './data.mjs';
import { agendaOf, currentOf, ofType, peopleOf, stateOf, totalOf, wordsOf } from './logic.mjs';

const at = (v) => Date.parse(v || '') || 0, has = (text, q) => q.toLowerCase().split(/\s+/).every((w) => text.toLowerCase().includes(w));
const names = (l) => (l.length > 3 ? `${l.slice(0, 2).map((p) => p.name).join('、')} 等 ${l.length} 人` : l.map((p) => p.name).join('、'));

export function Home({ tab }) {
  const pane = usePane(), all = meetings(), [q, setQ] = useState(''); useNow(60000);
  const more = () => [canPeer() && { label: '用這台加入別人的會議', icon: 'qr-code', run: () => pane.go('#/meeting/join') }];
  const none = !all.length && !onCalendar().length;
  return html`<${Page} title="會議" class="mt" more=${canPeer() ? more : undefined} actions=${!none && html`<${Btn} kind="primary" icon="plus" onClick=${() => pane.go('#/meeting/new')}>新會議</${Btn}>`}
    tabs=${!none && html`<${Seg} label="看什麼" value=${tab} options=${[{ v: 'list', label: '會議' }, { v: 'decisions', label: '決定' }]} onChange=${(v) => pane.go(v === 'list' ? '#/meeting' : '#/meeting/decisions')} />`}>
    ${none ? html`<${Empty} art=${html`<${Chizu} state="idea" size=${96} />`} title="還沒有會議" text="先寫好要談什麼、各談多久，會就短了。" action=${html`<${Btn} kind="primary" icon="plus" onClick=${() => pane.go('#/meeting/new')}>新會議</${Btn}>`} />` : tab === 'decisions' ? html`<${Decisions} all=${all} q=${q} setQ=${setQ} />` : html`<${Lists} all=${all} q=${q} setQ=${setQ} />`}
  </${Page}>`;
}

function Lists({ all, q, setQ }) {
  const live = all.filter((m) => stateOf(m) === 'live'), past = all.filter((m) => stateOf(m) === 'done').sort((a, b) => at(b.startedAt || b.startAt) - at(a.startedAt || a.startAt)), found = q.trim() ? past.filter((m) => has(wordsOf(m), q.trim())) : past, [n, mark] = useMore(found.length, 40);
  const soon = [...all.filter((m) => stateOf(m) === 'plan').map((m) => ({ id: m.id, m, ...whenOf(m) })), ...onCalendar().map((o) => ({ id: o.key, o, startAt: o.startAt, endAt: o.endAt }))].sort((a, b) => (at(a.startAt) || 9e15) - (at(b.startAt) || 9e15));
  return html`${live.map((m) => html`<${Live} key=${m.id} m=${m} />`)}
    ${soon.length > 0 && html`<${Section} title="接下來"><div class="mt-ups">${soon.map((x) => (x.m ? html`<${Soon} key=${x.id} ...${x} />` : html`<${FromCal} key=${x.id} o=${x.o} />`))}</div></${Section}>`}
    ${past.length > 0 && html`<${Section} title="開過的">${past.length > 5 && html`<div class="mt-find"><${Search} value=${q} onInput=${setQ} placeholder="找談過的事、決定、人" /></div>`}
      ${found.length ? html`<${List}>${found.slice(0, n).map((m) => html`<${Past} key=${m.id} m=${m} />`)}</${List}>${mark}` : html`<${Empty} small icon="search-x" title="沒有找到" />`}</${Section}>`}
    ${!soon.length && !live.length && html`<p class="mt-quiet">接下來兩週沒有要開的會。</p>`}`;
}
/** 正在開的：一塊就好，按了回去 */
function Live({ m }) { const cur = currentOf(m); return html`<a class="mt-on" href=${'#/meeting/' + m.id}><i class="mt-dot is-go" /><span><b>${titleOf(m)}</b><small>${cur ? `正在談：${cur.title}` : '正在開'}</small></span><${Icon} n="chevron-right" /></a>`; }

const Clock = ({ v }) => html`<time>${v ? html`<b>${timeOf(v) || '整天'}</b><small>${fmtRelDay(v)}</small>` : html`<b class="is-none">未定</b>`}</time>`;
function Soon({ m, startAt }) {
  const press = usePress((e) => menu(e, objectMenu(m))), n = agendaOf(m).length, who = peopleOf(m), late = startAt && at(startAt) < Date.now() - 3600000;
  return html`<a class=${cx('mt-up', late && 'is-late')} href=${'#/meeting/' + m.id} ...${press}><${Clock} v=${startAt} /><span><b>${titleOf(m)}</b><small>${[n ? `${n} 項議程，${fmtDuration(totalOf(m))}` : '還沒有議程', who.length && names(who)].filter(Boolean).join('・')}</small></span><${Icon} n="chevron-right" /></a>`;
}
function FromCal({ o }) {
  const pane = usePane(), take = () => { try { const m = fromEvent(keyFor(o)); pane.go('#/meeting/' + m.id); toast('從日曆帶進來了', { undo: true }); } catch (e) { toast(e.message, { tone: 'bad' }); } }, who = (o.event.participants || []).filter((p) => p?.name);
  return html`<div class="mt-up is-cal"><${Clock} v=${o.startAt} /><span><b>${titleOf(o.event)}</b><small>${['在日曆上', fmtDuration(diffMinutes(o.startAt, o.endAt)), who.length && names(who)].filter(Boolean).join('・')}</small></span><${Btn} size="s" onClick=${take}>準備</${Btn}></div>`;
}
function Past({ m }) {
  const press = usePress((e) => menu(e, objectMenu(m))), day = m.startedAt || m.startAt, acts = actionsOf(m), open = acts.filter((a) => !a.done).length, d = ofType(m, 'decision').length;
  return html`<${Row} ...${press} href=${'#/meeting/' + m.id} lead=${html`<span class="mt-day">${day ? fmtShort(day) : ''}</span>`} title=${titleOf(m)} sub=${[d && `${d} 個決定`, acts.length && (open ? `${open} 件還沒做` : `${acts.length} 件都做完了`), agendaOf(m).length && `${agendaOf(m).length} 項議程`].filter(Boolean).join('・') || '沒有留下紀錄'} />`;
}

/** 決定：半年後最想查的是「當時為什麼這樣選」，所以原因和決定放在一起 */
function Decisions({ all, q, setQ }) {
  const rows = all.flatMap((m) => ofType(m, 'decision').map((d) => ({ d, m }))).sort((a, b) => at(b.d.at) - at(a.d.at)), found = q.trim() ? rows.filter(({ d, m }) => has([d.text, d.why, titleOf(m)].join(' '), q.trim())) : rows, [n, mark] = useMore(found.length, 60);
  if (!rows.length) return html`<${Empty} icon="gavel" title="還沒有決定" text="開會時記下的決定和原因，都會排在這裡。" />`;
  return html`${rows.length > 5 && html`<div class="mt-find"><${Search} value=${q} onInput=${setQ} placeholder="找決定或原因" /></div>`}
    ${found.length ? html`<div class="mt-decs">${found.slice(0, n).map(({ d, m }) => html`<a key=${d.id} href=${'#/meeting/' + m.id}><b>${d.text}</b>${d.why && html`<p>${d.why}</p>`}<small>${titleOf(m)}・${fmtDate(dateOf(d.at) || m.startAt)}</small></a>`)}</div>${mark}` : html`<${Empty} small icon="search-x" title="沒有找到" />`}`;
}
