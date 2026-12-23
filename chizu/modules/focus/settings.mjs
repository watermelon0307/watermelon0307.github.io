// 設定頁的「專注」一節。
import { html } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { Field, Toggle, Stepper, Select, Btn } from '../../core/ui.mjs';
import { prefs } from './engine.mjs';
import { bell } from './bell.mjs';
export default function FocusSettings() {
  const p = prefs(), set = (k) => (v) => settings.set('focus.' + k, v), Num = (k, label, unit, more) => html`<${Field} row label=${label}><${Stepper} label=${label} unit=${unit} value=${p[k]} onChange=${set(k)} ...${more} /></${Field}>`, On = (k, label, hint) => html`<${Field} row label=${label} hint=${hint}><${Toggle} label=${label} on=${p[k]} onChange=${set(k)} /></${Field}>`;
  return html`<div>${Num('minutes', '番茄鐘一段', '分', { min: 5, max: 240, step: 5 })}${Num('break', '休息', '分', { min: 1, max: 30 })}${Num('rounds', '一組幾輪', '輪', { min: 1, max: 8 })}${Num('long', '一組之後休息', '分', { min: 5, max: 60, step: 5 })}${On('auto', '自動接著下一段', '時間到不用按，直接開始休息或下一輪')}${On('bell', '時間到響一聲')}${On('awake', '專注時螢幕不要暗掉')}${On('hush', '專注時先收著提醒', '急的還是會響，其他的等這一段結束再告訴你')}<${Field} row label="計時很久時問一聲" hint="只有正計時和手動計時，一次最多問三次"><${Select} size="s" label="計時很久時問一聲" value=${p.ask} options=${[{ v: 0, label: '不用問' }, { v: 30, label: '每 30 分鐘' }, { v: 60, label: '每小時' }, { v: 120, label: '每兩小時' }]} onChange=${set('ask')} /></${Field}><${Btn} size="s" icon="bell" onClick=${() => bell.ring()}>聽聽看</${Btn}></div>`;
}
