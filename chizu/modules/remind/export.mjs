// 存成 .ics：手機的行事曆打開就會加進去，時間到由手機提醒，芝芝關著也沒關係。
import { html, useState } from '../../core/lib.mjs';
import { addMinutes, localTz, toISO } from '../../core/time.mjs';
import { Btn, Field, Toggle, download, toast, useAsync } from '../../core/ui.mjs';
import { toICS } from '../../cal/index.mjs';
import { alarms, nextReminders } from './acts.mjs';
import { nameOf, nextRing } from './logic.mjs';

const event = (id, title, t, more) => { const startAt = toISO(new Date(t)); return { id, kind: 'event', title, startAt, endAt: addMinutes(startAt, 5), allDay: false, timezone: localTz(), status: 'planned', reminders: [{ offsetMinutes: 0, channel: 'notification' }], ...more }; };
/** 開著的鬧鐘（重複的照樣每週響）和這七天的提醒 → 行事曆檔的文字 */
export function icsOf({ alarms: list = [], reminders = [] }, now = Date.now()) {
  const a = list.map((x) => ({ x, n: nextRing(x, now) })).filter((y) => y.n).map(({ x, n }) => event('alarm-' + x.id, nameOf(x), n.t, { updatedAt: x.updatedAt, ...(x.days?.length && { recurrence: { freq: 'weekly', interval: 1, byWeekday: x.days, until: null, count: null } }) }));
  const r = reminders.map((x) => event('remind-' + x.key.replace(/[^\w-]/g, '-'), x.title, x.t, { description: x.body || '' }));
  return { count: a.length + r.length, text: a.length + r.length ? toICS([...a, ...r], { name: '芝芝的提醒', tz: localTz() }) : '' };
}
export async function saveICS({ alarm = true, coming = false } = {}) {
  const r = icsOf({ alarms: alarm ? alarms() : [], reminders: coming ? await nextReminders() : [] }); if (r.count) download(new Blob([r.text], { type: 'text/calendar;charset=utf-8' }), '芝芝的提醒.ics'); return r.count;
}
export function Export({ close }) {
  const n = alarms().filter((a) => nextRing(a)).length, { data: list } = useAsync(nextReminders, []), m = list?.length || 0, [alarm, setAlarm] = useState(n > 0), [coming, setComing] = useState(!n), none = !(alarm && n) && !(coming && m);
  const save = async () => { await saveICS({ alarm, coming }); toast('檔案存好了。用手機打開它，選加進行事曆。', { ms: 6000 }); close(true); };
  return html`<div class="cz-form"><${Field} row label=${`鬧鐘（${n} 個開著的）`} hint="重複的會照樣每週響"><${Toggle} on=${alarm && n > 0} disabled=${!n} label="鬧鐘" onChange=${setAlarm} /></${Field}>
    <${Field} row label=${`這七天的提醒（${m} 個）`} hint="之後新增的不會自己跟過去"><${Toggle} on=${coming && m > 0} disabled=${!m} label="這七天的提醒" onChange=${setComing} /></${Field}>
    <p class="rm-say">在芝芝改了時間，要再存一次；手機裡舊的會換成新的。</p>
    <div class="cz-line"><span class="sp" /><${Btn} kind="primary" icon="download" disabled=${none} onClick=${save}>存成檔案</${Btn}></div></div>`;
}
