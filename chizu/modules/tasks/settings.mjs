import { html } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { Field, Toggle, Select } from '../../core/ui.mjs';
import { careOf } from './state.mjs';
import { SORTS } from './logic.mjs';
export default function TaskSettings() {
  const c = careOf(), set = (p) => settings.set('tasks.care', { ...c, ...p });
  return html`<div class="cz-form"><${Field} row label="清單的順序"><${Select} value=${settings.get('tasks.sort', 'smart')} options=${SORTS} onChange=${(v) => settings.set('tasks.sort', v)} /></${Field}>
    <${Field} row label="停下來時問我一聲" hint="只在行動模式做到一半停住時問一次，不會一直提醒。"><${Toggle} on=${c.on} label="停下來時問我一聲" onChange=${(on) => set({ on })} /></${Field}>
    ${c.on && html`<${Field} row label="停多久再問"><${Select} value=${c.minutes} options=${[15, 30, 45, 60, 90].map((v) => ({ v, label: `${v} 分鐘` }))} onChange=${(minutes) => set({ minutes })} /></${Field}>`}</div>`;
}
