// 存成 .ics：手機的行事曆打開就會加進去，時間到由手機提醒，芝芝關著也沒關係。
import { html, useState } from '../../core/lib.mjs';
import { Btn, Field, Toggle, download, loadCSS, toast, useAsync } from '../../core/ui.mjs';
import { alarms, nextReminders } from './acts.mjs';
import { nextRing } from './logic.mjs';
import { icsOf } from './export.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);   // 從指令、工具、今日頁都打得開，那時提醒中心的樣式還沒載入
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
