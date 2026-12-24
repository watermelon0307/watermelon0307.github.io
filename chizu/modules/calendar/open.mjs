// 日程的入口：畫面、今日、指令、芝芝都從這裡打開新增、詳細、改時間、排程。這個檔要小，面板用到才載入。
//
//   openCreate({ date, start:'HH:mm', end, allDay, title, text, calendarId, mode:'quick'|'full', template, links:[id], files:[File] }, anchor?)
//                                              → Promise<建立的日程 id[]>；沒有建立就是空陣列。有 title 或 text 會先填好
//   openEdit(某一次或 id)                       用完整表單改一筆
//   openEvent(某一次、'id@日期' 或 id, anchor?)  詳細小卡：桌面在 anchor 旁邊彈出，手機從底部升起
//   askScope(某一次, '修改'|'刪除')             → 'one'|'following'|'all'|null（不重複的直接回 'one'）
//   moveEvent(某一次, { startAt, endAt, allDay }, { scope, quiet }) → 改好的日程｜null（使用者放回去了）。待辦的時間塊也能丟進來
//   removeEvent(某一次)                         問範圍、移到垃圾桶、可復原 → true｜false
//   <QuickBar date />                           一句話新增的輸入列，放在頁面上
//   openPlan(kind, args)                        'free' 找空檔｜'split' 拆進行程｜'rearrange' 臨時有事｜'backward' 截止倒推｜'batch' 批量改期｜'capacity' 每天多滿
//   openExtra(kind, args)                       'copy' 'stack' 'vote' 'history' 'card' 'snapshot' 'qr' 'scan' 'review' 'formula' 'workshop' 'travel' 'deadline' 'pack' 'sync' 'import' 'export'
//   calendarMenu({ date })                      放在頁面「更多」裡的選單項目　eventMenu(某一次)　右鍵、長按一個日程的選單
import { html, useState, useMemo, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { snapshot } from '../../core/versions.mjs';
import { titleOf } from '../../core/registry.mjs';
import { occurrenceByKey, nextOf, editEvent, dropEvent, setEventStatus, calTz } from '../../core/agenda.mjs';
import { today, diffMinutes, addMinutes, addDays, diffDays, dateOf } from '../../core/time.mjs';
import { parseHash, HOME } from '../../core/router.mjs';
import { Icon, IconBtn, Btn, dialog, toast, loadCSS, useDebounced, useTalk, cx } from '../../core/ui.mjs';
import { sayDay, sayWhen, sayStart, saySpan, sayRepeat, localDay } from './create/words.mjs';

loadCSS(new URL('./make.css', import.meta.url).href);

// ---------- 找到「哪一次」 ----------
export const isSeries = (ev) => !!(ev?.recurrence || ev?.extraDates?.length);
export const keyOf = (o) => o.key || (o.event ? `${o.event.id}@${o.originalDate}` : o.id);
export function occOf(x) {
  if (!x) return null;
  if (typeof x === 'string') { if (x.includes('@')) return occurrenceByKey(x); x = store.peek(x); }
  if (!x || x.event) return x || null;
  if (x.kind === 'task') return x.plannedAt ? { event: x, task: true, key: `${x.id}@${dateOf(x.plannedAt)}`, date: dateOf(x.plannedAt), startAt: x.plannedAt, endAt: addMinutes(x.plannedAt, x.estimate || 30), allDay: false } : null;
  return (isSeries(x) && nextOf(x, today())) || occurrenceByKey(`${x.id}@${dateOf(x.startAt)}`) || nextOf(x, x.startAt);
}

// ---------- 打開面板 ----------
export const openCreate = (init = {}, anchor) => import('./create/panel.mjs').then((m) => m.openPanel(init, anchor));
export const openEdit = (o, opts) => import('./create/panel.mjs').then((m) => m.openEditor(occOf(o), opts));
// 詳細第一次打開要載入一下，這段時間裡已經換到別的頁面，就不要在那裡跳出來
const pageNow = () => parseHash(location.hash || HOME).id;
export const openEvent = (o, anchor) => { const from = pageNow(); return import('./detail.mjs').then((m) => (pageNow() === from ? m.openDetail(typeof o === 'string' ? occOf(o) || o : occOf(o), anchor) : undefined)); };
export const openPlan = (kind = 'free', args = {}) => import('./plan/index.mjs').then((m) => m.openPlan(kind, args));
export const openExtra = (kind, args = {}) => import('./extras/index.mjs').then((m) => m.openExtra(kind, args));

// ---------- 重複的日程要改哪幾次 ----------
export async function askScope(o, verb = '修改') {
  const occ = occOf(o); if (!occ) return null; if (occ.task || !isSeries(occ.event)) return 'one';
  const rows = [['one', '只有這一次', sayDay(occ.originalDate)], ['following', '這次和之後的', `${sayDay(occ.originalDate)} 起`], ['all', '全部', '包括已經過去的']];
  return (await dialog(({ close }) => html`<div class="cm-ask"><h3>${verb}哪幾次？</h3><p>「${titleOf(occ.event)}」是${sayRepeat(occ.event.recurrence) || '重複的'}日程。</p>
    <div class="cm-pick">${rows.map(([v, l, s], i) => html`<button type="button" key=${v} data-auto=${i ? undefined : ''} onClick=${() => close(v)}><b>${l}</b><small>${s}</small></button>`)}</div>
    <footer><${Btn} kind="plain" onClick=${() => close(null)}>取消</${Btn}></footer></div>`, { bare: true, title: `${verb}哪幾次` }).done) || null;
}

// ---------- 改時間（拖曳、選單「移到」都走這裡） ----------
// 只給開始時間時長度照舊；整天和有時刻互換時補一個合理的結束
function fullTimes(occ, { startAt, endAt, allDay = String(startAt || occ.startAt).length === 10 }) {
  startAt ||= occ.startAt; if (allDay) { startAt = localDay(startAt); return { startAt, endAt: endAt ? localDay(endAt) : occ.allDay ? addDays(startAt, diffDays(occ.startAt, occ.endAt)) : startAt, allDay: true }; }
  return { startAt, endAt: endAt || addMinutes(startAt, occ.allDay ? settings.peek('nl.prefs', {}).defaultDuration || 60 : diffMinutes(occ.startAt, occ.endAt)), allDay: false };
}
export async function moveEvent(o, to, { scope, quiet = false, label } = {}) {
  const occ = occOf(o); if (!occ) return null; let next = fullTimes(occ, to);
  if (next.startAt === occ.startAt && next.endAt === occ.endAt && !!next.allDay === !!occ.allDay) return occ.event;
  if (occ.task) { const t = store.update(occ.event.id, { plannedAt: next.startAt, estimate: diffMinutes(next.startAt, next.endAt) }, { label: '改待辦的時間' }); toast(`「${titleOf(t)}」排到 ${sayStart(next.startAt)}`, { undo: true, icon: 'clock' }); return t; }
  if (occ.event.locked) { toast('這個日程鎖住了。要移動的話，先在詳細裡解鎖。', { tone: 'warn' }); return null; }
  scope ||= await askScope(occ, '修改'); if (!scope) return null;
  if (!quiet && !next.allDay && settings.peek('cal.onConflict', 'ask') === 'ask') {
    const { askConflict } = await import('./plan/clash.mjs'), pick = await askConflict({ ...occ.event, ...next, recurrence: scope === 'one' ? null : occ.event.recurrence }, { exclude: occ.key });
    if (!pick) return null; if (pick.startAt) next = { startAt: pick.startAt, endAt: pick.endAt, allDay: false };
  }
  // 前後那件在別的地方、路上來不及：照樣放，只是說一聲
  const late = next.allDay || !occ.event.location ? [] : (await import('./plan/check.mjs')).roadsAt(occ.event, next, occ.key);
  await snapshot(occ.event.id, '改時間之前');
  const done = editEvent(occ, next, { scope, label: label || `移動「${titleOf(occ.event)}」` }); if (!done) { toast('這一次已經不在了，重新打開看看。', { tone: 'bad' }); return null; }
  toast([`「${titleOf(occ.event)}」移到 ${sayStart(next.startAt)}`, ...late].join('。'), { undo: true, icon: late.length ? 'route' : 'calendar-check' });
  if (occ.event.dependsOn || store.where('event', (e) => e.dependsOn?.some((d) => (d.id || d) === occ.event.id)).length) import('./extras/chain.mjs').then((m) => m.followMove(occ, next));
  return done;
}
export async function removeEvent(o) {
  const occ = occOf(o); if (!occ) return false; const scope = await askScope(occ, '刪除'); if (!scope) return false;
  await snapshot(occ.event.id, '刪除之前'); dropEvent(occ, { scope, label: `刪除「${titleOf(occ.event)}」` });
  toast(scope === 'one' && isSeries(occ.event) ? `已刪除 ${sayDay(occ.originalDate)} 這一次` : `「${titleOf(occ.event)}」已移到垃圾桶`, { undo: true, icon: 'trash' }); return true;
}

// ---------- 選單 ----------
export function eventMenu(o) {
  const occ = occOf(o); if (!occ || occ.task) return []; const ev = occ.event, set = (s, m) => { setEventStatus(occ, s); toast(m, { undo: true }); };
  return [
    { label: '打開', icon: 'calendar-search', run: () => openEvent(occ) }, { label: '編輯', icon: 'pencil', run: () => openEdit(occ) }, '-',
    ev.status !== 'done' && { label: '已經完成', icon: 'circle-check', run: () => import('./extras/act.mjs').then((m) => m.finish(occ)) }, ev.status === 'done' && { label: '還沒完成', icon: 'undo-2', run: () => set('scheduled', '改回還沒開始') },
    { label: '移到別天', icon: 'calendar-arrow-down', run: () => import('./detail.mjs').then((m) => m.moveDay(occ)) }, { label: '找其他時間', icon: 'calendar-search', run: () => openPlan('free', { event: occ }) },
    { label: '複製', icon: 'copy', run: () => openExtra('copy', { event: occ }) }, '-',
    { label: isSeries(ev) ? '刪除…' : '刪除', icon: 'trash-2', danger: true, run: () => removeEvent(occ) }
  ].filter(Boolean);
}
export const calendarMenu = ({ date = today() } = {}) => [
  { label: '安排', icon: 'calendar-search', sub: [
    { label: '找空檔', icon: 'radar', run: () => openPlan('free', { date }) }, { label: '把事情拆進行程', icon: 'split', run: () => openPlan('split', { date }) }, { label: '從截止日往回排', icon: 'calendar-arrow-up', run: () => openPlan('backward', { date }) },
    { label: '臨時有事，重新安排', icon: 'calendar-sync', run: () => openPlan('rearrange', { date }) }, { label: '一次改很多筆', icon: 'list-checks', run: () => openPlan('batch', { date }) }, { label: '看每天多滿', icon: 'gauge', run: () => openPlan('capacity', { date }) },
    { label: '用公式算日期', icon: 'function-square', hint: '例如中秋節前 7 天', run: () => openExtra('formula', { date }) }, { label: '算算哪天做得完', icon: 'hourglass', hint: '照專案剩下的事和速度', run: () => openExtra('deadline', { date }) }] },
  { label: '複製與模板', icon: 'copy', sub: [
    { label: '複製一天或一週', icon: 'copy', run: () => openExtra('copy', { date }) }, { label: '套用模板', icon: 'layout-template', run: () => openExtra('workshop', { date }) }, { label: '幫這週拍快照', icon: 'camera', run: () => openExtra('snapshot', { date }) }] },
  { label: '分享與掃描', icon: 'share-2', sub: [
    { label: '做成分享卡', icon: 'image', run: () => openExtra('card', { date }) }, { label: '分享我的空檔', icon: 'calendar-clock', run: () => openPlan('free', { date, share: true }) }, { label: '掃 QR 加日程', icon: 'qr-code', run: () => openExtra('scan', { date }) }] },
  { label: '匯入、匯出與同步', icon: 'refresh-cw', run: () => openExtra('sync', { date }) },
  { label: '這週回顧', icon: 'chart-column', run: () => openExtra('review', { date }) }, { label: '旅行模式', icon: 'plane', run: () => openExtra('travel', { date }) }
];

// ---------- 頁面上的一句話新增 ----------
export function QuickBar({ date, placeholder = '一句話加日程，例如：明天三點開會', onDone, class: c }) {
  const [text, set] = useState(''), [items, setItems] = useState([]), [busy, setBusy] = useState(false), box = useRef();
  const think = useDebounced(async (t) => { if (!t.trim()) return setItems([]); const m = await import('./create/draft.mjs'); setItems(m.readText(t, { date }).forms); }, 120);
  const type = (t) => { set(t); think(t); }, talk = useTalk({ value: text, set: type, who: 'calendar', sep: ' ' });
  const more = async () => { const t = await talk.done(), ids = await openCreate({ text: t, date }, null); if (ids?.length) { type(''); onDone?.(ids); } };
  // 時間說清楚、又沒撞到別的事就直接建立；其他情況打開面板讓使用者決定
  const save = async () => {
    const said = await talk.done(); if (!said.trim() || busy) return; setBusy(true);
    try {
      const m = await import('./create/draft.mjs'), r = m.readText(said, { date }), ready = r.forms.length > 0 && r.forms.every((f) => !m.problems(f).length), clash = ready && (await import('./plan/check.mjs')).anyClash(r.forms);
      if (!ready || clash) return await more();
      const ids = await m.createForms(r.forms); type(''); onDone?.(ids);
    } catch (e) { toast(e.message, { tone: 'bad' }); } finally { setBusy(false); }
  };
  const one = items[0], say = useMemo(() => (one ? (one.date ? `${sayDay(one.date)} ${one.allDay ? '整天' : one.start ? one.start + (one.end ? ` – ${one.end}` : '') : '還沒選時間'}` : '還沒選日期') : ''), [items]);
  return html`<form class=${cx('cm-bar', c)} ref=${box} onSubmit=${(e) => { e.preventDefault(); save(); }}>
    <${Icon} n="calendar-plus" /><input value=${text} placeholder=${placeholder} aria-label="一句話加日程" enterkeyhint="done" autocomplete="off" onInput=${(e) => type(e.target.value)} />
    ${talk.can && (talk.on || !text.trim()) && html`<${IconBtn} n="mic" label=${talk.on ? '停止聽寫' : '用說的'} size="s" on=${talk.on} onClick=${talk.toggle} />`}
    ${text.trim() && html`<${IconBtn} n="sliders-horizontal" label="打開完整設定" size="s" onClick=${more} /><${Btn} type="submit" size="s" kind="primary" busy=${busy}>加入</${Btn}>`}
    ${one && html`<p class="cm-bar-p" aria-live="polite"><b>${one.title || '還沒有名稱'}</b><span>${say}</span>${one.recurrence && html`<span>${sayRepeat(one.recurrence)}</span>`}${items.length > 1 && html`<span>另外 ${items.length - 1} 件</span>`}</p>`}
  </form>`;
}
export { sayWhen, saySpan, calTz };
