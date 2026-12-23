// 知識卡的設定
import { html } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { Field, Stepper, Slider, Toggle, TimeField, loadCSS } from '../../core/ui.mjs';
import { base } from './data.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export default function CardSettings() {
  const b = base(), set = (k) => (v) => settings.set('cards.' + k, v);
  return html`<div class="ke"><${Field} row label="每天新的"><${Stepper} value=${b.perDay} min=${0} max=${500} step=${5} unit="張" label="每天新的" onChange=${set('perDay')} /></${Field}><${Field} row label="每天最多複習"><${Stepper} value=${b.perDayReview} min=${10} max=${2000} step=${10} unit="張" label="每天最多複習" onChange=${set('perDayReview')} /></${Field}>
    <${Field} label=${`想記得幾成　${Math.round(b.retention * 100)}%`} hint="越高記得越牢，也要複習越多次"><${Slider} label="想記得幾成" min=${80} max=${97} value=${Math.round(b.retention * 100)} onChange=${(v) => settings.set('cards.retention', v / 100)} /></${Field}>
    <${Field} row label="忘幾次就提醒改寫"><${Stepper} value=${b.leech} min=${3} max=${20} unit="次" label="忘幾次就提醒改寫" onChange=${set('leech')} /></${Field}><${Field} row label="有聲音的卡片自動播放"><${Toggle} on=${settings.get('cards.autoplay', true)} label="有聲音的卡片自動播放" onChange=${set('autoplay')} /></${Field}><${Field} row label="每天提醒一次" hint="沒有要複習的那天不會吵你"><${TimeField} value=${settings.get('cards.remind', null)} placeholder="不提醒" label="每天提醒的時間" onChange=${(v) => settings.set('cards.remind', v || null)} /></${Field}></div>`;
}
