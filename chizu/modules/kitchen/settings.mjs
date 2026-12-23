// 廚房的幾個小設定：提醒時間、家裡一定有的調味料、要不要上網查條碼。
import { html, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { Area, Field, TimeField, Toggle, sheet } from '../../core/ui.mjs';
import { STAPLES } from './recipe-text.mjs';

export const openSettings = () => sheet(() => html`<${Prefs} />`, { title: '廚房的提醒與習慣', size: 's' }).done;
function Prefs() {
  const [own, setOwn] = useState(settings.get('kitchen.staples', STAPLES).join('、')), on = settings.get('kitchen.remind', true);
  return html`<div class="lf-form"><div class="lf-full"><${Field} label="快過期時提醒" row><${Toggle} on=${on} label="快過期時提醒" onChange=${(v) => settings.set('kitchen.remind', v)} /></${Field}></div>
    ${on && html`<div class="lf-full"><${Field} label="什麼時候提醒" hint="當天和明天到期的一起說"><${TimeField} value=${settings.get('kitchen.remindAt', '17:30')} label="提醒時間" onChange=${(v) => v && settings.set('kitchen.remindAt', v)} /></${Field}></div>`}
    <div class="lf-full"><${Field} label="家裡一定有的" hint="找食譜、算要買什麼時，這些不會算進缺的"><${Area} rows=${3} value=${own} aria-label="家裡一定有的" onInput=${(v) => { setOwn(v); settings.set('kitchen.staples', v.split(/[、,，\s]+/).filter(Boolean)); }} /></${Field}></div>
    <div class="lf-full"><${Field} label="掃到沒見過的條碼時上網查" hint="把條碼數字送到 Open Food Facts" row><${Toggle} on=${!!settings.get('kitchen.lookup')} label="上網查條碼" onChange=${(v) => settings.set('kitchen.lookup', v)} /></${Field}></div></div>`;
}
