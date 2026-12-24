// 提醒中心：上面是鬧鐘，下面是接下來每一件會提醒你的事。
import { html, useEffect, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { canShareWithAI, modules } from '../../core/registry.mjs';
import { go, usePane } from '../../core/router.mjs';
import { addDays, at, hm, today, ymd } from '../../core/time.mjs';
import { permission } from '../../core/notify.mjs';
import { isSilent, isSkipped, pauseOf } from '../../core/remind.mjs';
import { usePlace } from '../../ai/context.mjs';
import { Btn, Chip, Empty, Icon, IconBtn, List, Page, Row, Section, Toggle, cx, loadCSS, menu, pickDate, pickTime, toast, useNow } from '../../core/ui.mjs';
import { ONLY_OPEN, alarms, askQuiet, delayReminder, nextReminders, openAlarm, openExport, say, saveAlarm, setSaid, skipNext, skipReminder, turn, wake } from './acts.mjs';
import { clockOf, dayOf, groupsOf, isLive, keyOf, nameOf, nextRing, soonText, sourceOf, tillText, whenText } from './logic.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export const sourceName = (r) => modules.get(sourceOf(r))?.name || '提醒';
/** 接下來七天的提醒；資料、延後、這次不要改了就重看 */
export function useComing(days = 7) {
  const [list, set] = useState(null), now = +useNow(30000), later = settings.get('remind.later'), skipped = settings.get('remind.skip');
  useEffect(() => { let live = true, t = 0; const load = () => nextReminders(days).then((l) => live && set(l)); load(); const off = store.on(() => { clearTimeout(t); t = setTimeout(load, 400); }); return () => { live = false; clearTimeout(t); off(); }; }, [now, later, skipped]);
  return list;
}

// ---------- 最上面一行：現在收不收得到 ----------
function Now() {
  const p = pauseOf(), wait = p && p.from > Date.now(), off = permission.value !== 'granted';
  if (p) return html`<div class="rm-top is-off"><${Icon} n="bell-off" /><div><b>${wait ? `${dayOf(p.from)}起` : ''}安靜${tillText(p.until)}</b><small>急的、標成重要的和鬧鐘還是會響</small></div><${Btn} size="s" onClick=${() => say(wake())}>恢復</${Btn}></div>`;
  return html`<div class="rm-top"><${Icon} n=${off ? 'bell' : 'bell-ring'} /><div><b>時間到了會提醒你</b><small>${off ? html`系統通知還沒開，<a href="#/settings/remind">去打開</a>` : '沒在看芝芝的時候，會跳系統通知'}</small></div><${Btn} size="s" icon="bell-off" onClick=${askQuiet}>先安靜</${Btn}></div>`;
}

// ---------- 鬧鐘 ----------
function Alarm({ a, now }) {
  const live = isLive(a, now), next = nextRing(a, now), off = next && isSkipped(keyOf(a, next.date)), after = off && nextRing(a, next.t);
  const flip = (on) => { const n = turn(a.id, on); toast(on ? `${setSaid(n)}。${ONLY_OPEN}` : `${a.time} 的鬧鐘關掉了`, { undo: true }); };
  const more = (e) => menu(e.currentTarget, [
    { label: '修改', icon: 'pencil', run: () => openAlarm(a.id) }, live && !off && a.days.length && { label: `${dayOf(next.t)}這次不要響`, icon: 'skip-forward', run: () => { skipNext(a); toast(`${dayOf(next.t)}這次不響，之後照舊`, { icon: 'alarm-clock' }); } },
    off && { label: `${dayOf(next.t)}還是要響`, icon: 'bell', run: () => turn(a.id, true) }, { label: '再做一個一樣的', icon: 'copy', run: () => { saveAlarm({ title: a.title, time: a.time, days: a.days, sound: a.sound, snooze: a.snooze, on: false }); } },
    '-', { label: '刪除', icon: 'trash-2', danger: true, run: () => { store.remove(a.id, { label: '刪除鬧鐘' }); toast('移到垃圾桶了', { undo: true }); } }]);
  const sub = off ? `${dayOf(next.t)}這次不響${after ? `，${dayOf(after.t)}再響` : ''}` : live ? `${whenText(a, now)}・${soonText(next.t, now)}響` : whenText(a, now);
  return html`<${Row} class=${cx('rm-a', !live && 'is-off')} lead=${html`<time class="num">${a.time}</time>`} title=${nameOf(a)} sub=${sub} onClick=${() => openAlarm(a.id)} end=${html`<${Toggle} on=${live} label=${`${a.time} ${nameOf(a)}`} onChange=${flip} /><${IconBtn} n="ellipsis" size="s" label=${`${a.time} 的鬧鐘，更多`} onClick=${more} />`} />`;
}

// ---------- 接下來的提醒 ----------
const DELAY = [['晚 10 分鐘', 10], ['晚半小時', 30], ['晚一小時', 60]];
async function pickMoment(el, r) { const day = await pickDate(el, ymd(new Date(r.t)), { clear: false, min: today() }); if (!day) return; const time = await pickTime(el, hm(new Date(r.t)), { clear: false }); if (!time) return; const t = +at(day, time); if (t <= Date.now()) return toast('這個時間已經過了', { tone: 'warn' }); say(delayReminder(r, t)); }
function Item({ r, now, week }) {
  const [open, setOpen] = useState(false), many = r.rest?.length, d = new Date(r.t), who = [sourceName(r), r.again && '延後過', r.channel === 'alarm' && '全螢幕鬧鐘', isSilent(r) && '到時候先收著'].filter(Boolean).join('・');
  const more = (e) => { const el = e.currentTarget; menu(el, [{ label: '這次不要', icon: 'bell-off', run: () => say(skipReminder(r)) }, many && { label: `這 ${many + 1} 次都不要`, icon: 'bell-off', run: () => say(skipReminder(r, true)) }, '-', ...DELAY.map(([label, m]) => ({ label, icon: 'clock', run: () => say(delayReminder(r, r.t + m * 60000)) })), { label: '明天同一個時間', icon: 'calendar-days', run: () => say(delayReminder(r, +at(addDays(ymd(d), 1), hm(d)))) }, { label: '自己選時間', icon: 'pencil', run: () => pickMoment(el, r) }]); };
  return html`<${Row} class=${cx('rm-it', isSilent(r) && 'is-quiet')} lead=${html`<time class="num">${hm(d)}${week && html`<small>${dayOf(r.t)}</small>`}</time>`} title=${r.title} sub=${who} onClick=${() => go(r.open || '#/today')}
      end=${html`${many && html`<${Btn} size="s" kind="plain" onClick=${() => setOpen(!open)} aria-expanded=${open}>${open ? '收起來' : `還有 ${many} 次`}</${Btn}>`}<${IconBtn} n="ellipsis" size="s" label=${`${r.title}，更多`} onClick=${more} />`} />
    ${open && r.rest.map((x) => html`<${Item} key=${x.key} r=${x} now=${now} week=${week} />`)}`;
}
function Coming({ list, now }) {
  const [only, setOnly] = useState(''), names = [...new Map((list || []).map((r) => [sourceOf(r), sourceName(r)]))], at = names.some(([id]) => id === only) ? only : '', shown = at ? list.filter((r) => sourceOf(r) === at) : list || [];
  if (!list) return null;
  if (!list.length) return html`<${Empty} small icon="bell" title="這七天沒有要提醒的事" text="日程、待辦、習慣設了提醒，都會排在這裡。" />`;
  return html`${names.length > 1 && html`<div class="cz-chips rm-from" role="group" aria-label="只看哪裡來的"><${Chip} on=${!at} onClick=${() => setOnly('')}>全部</${Chip}>${names.map(([id, name]) => html`<${Chip} key=${id} on=${at === id} onClick=${() => setOnly(at === id ? '' : id)}>${name}</${Chip}>`)}</div>`}
    ${groupsOf(shown, now).map((g) => html`<div class="rm-g" key=${g.id}><h3>${g.title}<small>${g.rows.length}</small></h3><${List}>${g.rows.map((r) => html`<${Item} key=${r.key} r=${r} now=${now} week=${g.id === 'week'} />`)}</${List}></div>`)}`;
}

export default function RemindView({ path = [], query = {} }) {
  const pane = usePane(), now = +useNow(30000), list = useComing(), mine = alarms(), id = path[0] || '', ask = id || query.new;
  // 網址帶著一個鬧鐘（從提醒卡、搜尋過來）：直接打開它，關掉就回到清單
  useEffect(() => { if (!ask || (id && !store.peek(id))) return; openAlarm(id || undefined).then(() => pane.go('#/remind', { replace: true })); }, [ask]);
  const open = (r) => { const o = store.peek(String(r.open || '').split('?')[0].split('/').pop()); return !o || canShareWithAI(o); };
  usePlace({ title: '提醒中心', ids: mine.map((a) => a.id), text: () => [...mine.map((a) => `鬧鐘 ${a.time} ${nameOf(a)}（${isLive(a) ? whenText(a) : '關著'}）`), ...(list || []).filter(open).slice(0, 40).map((r) => `${clockOf(r.t)} ${r.title}（${sourceName(r)}）`)].join('\n') });
  const add = html`<${Btn} kind="primary" icon="plus" onClick=${() => openAlarm()}>新增鬧鐘</${Btn}>`;
  return html`<${Page} title="提醒中心" class="rm" actions=${add} more=${[{ label: '加進手機行事曆', icon: 'calendar-plus', run: openExport }, { label: '聲音、通知和安靜時段', icon: 'settings-2', run: () => pane.go('#/settings/remind') }]}>
    <${Now} />
    <${Section} title="鬧鐘">${mine.length ? html`<${List} class="rm-as">${mine.map((a) => html`<${Alarm} key=${a.id} a=${a} now=${now} />`)}</${List}>` : html`<${Empty} small icon="alarm-clock" title="還沒有鬧鐘" text="跟芝芝說「平日早上六點半叫我起床」也可以。" />`}
      <p class="rm-say">網頁關掉就不會響。重要的鬧鐘用手機內建的，或 <button type="button" class="cz-link" onClick=${openExport}>加進手機行事曆</button>，由手機來提醒。</p></${Section}>
    <${Section} title="接下來的提醒"><${Coming} list=${list} now=${now} /></${Section}>
  </${Page}>`;
}
