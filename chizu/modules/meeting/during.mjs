// 開會中：最大的是「現在談什麼、還剩多久」。其他四件事（紀錄、白板、投票、提問）在同一塊地方輪流出現。
import { html, useState } from '../../core/lib.mjs';
import { Btn, IconBtn, Icon, Seg, Empty, Spinner, useNow, useAsync, usePane, cx } from './kit.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { fmtClock, hm } from '../../core/time.mjs';
import { titleOf } from '../../core/registry.mjs';
import { edit, quiet, whenOf } from './data.mjs';
import { MIN, agendaOf, asksOf, currentOf, endsAt, entriesOf, goTo, holdClock, leftOf, lengthOf, moreTime, pollsOf, runClock, upNext } from './logic.mjs';
import { AgendaRun, agendaSheet } from './agenda.mjs';
import { Capture } from './capture.mjs';
import { Polls } from './vote.mjs';
import { Asks } from './ask.mjs';
import { finishNow } from './talk.mjs';
import { warm } from './bell.mjs';

export function During({ m, state, onStart }) {
  const pane = usePane(), [tab, setTab] = useState(() => settings.peek('meeting.tab', 'log')), wide = pane.size === 'wide', board = tab === 'board', open = pollsOf(m).filter((p) => p.open).length, asks = asksOf(m).filter((a) => !a.done).length;
  const pick = (v) => { setTab(v); settings.set('meeting.tab', v === 'board' ? 'log' : v); };
  return html`<div class=${cx('mt-live', board && 'is-board')}><div class="mt-side"><${Now} m=${m} state=${state} onStart=${onStart} mini=${board && !wide} wide=${wide} /></div>
    <div class="mt-work"><${Seg} block=${pane.size === 'narrow'} label="記什麼" value=${tab} options=${[{ v: 'log', label: '紀錄', count: entriesOf(m).length || undefined }, { v: 'board', label: '白板' }, { v: 'polls', label: '投票', count: open || undefined }, { v: 'asks', label: '提問', count: asks || undefined }]} onChange=${pick} />
      ${tab === 'board' ? html`<${Board} m=${m} />` : tab === 'polls' ? html`<${Polls} m=${m} />` : tab === 'asks' ? html`<${Asks} m=${m} />` : html`<${Capture} m=${m} />`}</div></div>`;
}

const clockText = (left) => fmtClock(Math.abs(left) / 1000);
function Now({ m, state, onStart, mini, wide }) {
  useNow(1000); const now = Date.now(), cur = currentOf(m), next = upNext(m), list = agendaOf(m), on = !!m.clock?.since, set = (f, label) => quiet(m.id, (x) => f(x, Date.now()), label);
  if (state !== 'live') return html`<section class="mt-now is-off"><p class="mt-topic">${state === 'done' ? '會議結束了' : '還沒開始'}</p>${state === 'plan' && html`<${Btn} kind="primary" size="l" icon="play" onClick=${onStart}>開始開會</${Btn}>`}<${AgendaRun} m=${m} now=${now} /></section>`;
  const left = cur ? leftOf(m, cur, now) : null, over = left !== null && left < 0, i = list.findIndex((a) => a.id === cur?.id), end = whenOf(m).endAt, total = Math.max(0, now - Date.parse(m.startedAt)) / 1000;
  const flip = () => { warm(); set(on ? holdClock : runClock, on ? '暫停' : '繼續'); }, forward = () => { warm(); next ? set((x, t) => goTo(x, next.id, t), '下一項') : finishNow(m.id); };
  if (mini) return html`<section class=${cx('mt-mini', over && 'is-past')}><b>${cur ? cur.title : titleOf(m)}</b><span class="num">${left === null ? fmtClock(total) : (over ? '超過 ' : '') + clockText(left)}</span><${IconBtn} n=${next ? 'skip-forward' : 'square'} label=${next ? `下一項：${next.title}` : '結束會議'} onClick=${forward} /></section>`;
  const late = end && list.length ? Math.round((endsAt(m, now) - Date.parse(end)) / MIN) : 0;
  return html`<section class=${cx('mt-now', over && 'is-past', !on && 'is-held')}>
    ${list.length > 0 && html`<button type="button" class="mt-step" onClick=${() => agendaSheet(m.id)} aria-label="看整份議程">${cur ? `第 ${i + 1} 項，共 ${list.length} 項` : '都談完了'}<${Icon} n="chevron-down" /></button>`}
    <p class="mt-topic">${cur ? cur.title : list.length ? '還有要補充的嗎' : titleOf(m)}</p>
    <div class="mt-clock" role="timer" aria-label=${left === null ? '開了多久' : over ? '超過的時間' : '剩下的時間'}><b class="num">${left === null ? fmtClock(total) : clockText(left)}</b><small>${!on ? '暫停中' : left === null ? '開了這麼久' : over ? '超過了' : '還剩'}</small></div>
    ${cur && html`<span class="mt-bar" aria-hidden="true"><i style=${{ width: `${Math.max(0, Math.min(100, (left / (lengthOf(cur) * MIN)) * 100))}%` }} /></span>`}
    <div class="mt-keys"><${IconBtn} n=${on ? 'pause' : 'play'} kind="soft" label=${on ? '暫停計時' : '繼續計時'} onClick=${flip} />${cur && html`<${Btn} class="mt-more5" onClick=${() => edit(m.id, (x) => moreTime(x, cur.id, 5), '多談 5 分')}>＋5 分</${Btn}>`}<${Btn} kind="primary" icon=${next ? undefined : 'square'} iconEnd=${next ? 'arrow-right' : undefined} onClick=${forward}>${next ? (cur ? '談完了，下一項' : '開始第一項') : '結束會議'}</${Btn}></div>
    <p class="mt-then">${next && html`<span>接著談「${next.title}」</span>`}${list.length > 0 && html`<span class=${late > 4 ? 'is-late' : ''}>照這樣 ${hm(new Date(endsAt(m, now)))} 結束${late > 4 ? `，晚 ${late} 分` : ''}</span>`}</p>
    ${wide && list.length > 0 && html`<${AgendaRun} m=${m} now=${now} />`}${!list.length && html`<${Btn} kind="plain" icon="list-plus" onClick=${() => agendaSheet(m.id)}>加議程</${Btn}>`}
  </section>`;
}

/** 白板是一張只屬於這場會議的畫布。按了才開，不然每場會都會留一張空的 */
function Board({ m }) {
  const [mod, bad, again] = useAsync(() => import('../canvas/embed.mjs'), []), alive = m.boardId && store.get(m.boardId) && !store.get(m.boardId).deletedAt;
  if (bad) return html`<${Empty} small icon="wifi-off" title="白板沒有載入" action=${html`<${Btn} onClick=${again}>再試一次</${Btn}>`} />`; if (!mod) return html`<div class="mt-wait"><${Spinner} /></div>`;
  if (!alive) return html`<${Empty} icon="presentation" title="畫給大家看" text="大家看同一個螢幕畫，或接上另一台一起畫。" action=${html`<${Btn} icon="plus" onClick=${() => { const c = mod.newEmbed({ title: `${titleOf(m)}的白板` }); quiet(m.id, { boardId: c.id }, '開白板'); store.link(m.id, c.id, '白板', { undo: false }); }}>開白板</${Btn}>`} />`;
  return html`<div class="mt-board"><${mod.CanvasBoard} id=${m.boardId}><button type="button" class="mt-share" onClick=${async () => (await import('../canvas/together.mjs')).shareLive(m.boardId)}><${Icon} n="monitor-smartphone" /><span>接上另一台一起畫</span></button></${mod.CanvasBoard}></div>`;
}
