import { html } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { Field, Toggle, TimeField } from '../../core/ui.mjs';
export default function InboxSettings() {
  const r = settings.get('inbox.remind') || { on: false, at: '21:00' }, set = (p) => settings.set('inbox.remind', { ...r, ...p });
  return html`<div class="cz-form"><${Field} row label="每天提醒我整理" hint="收件箱是空的那天不會提醒。"><${Toggle} on=${r.on} label="每天提醒我整理" onChange=${(on) => set({ on })} /></${Field}>${r.on && html`<${Field} row label="時間"><${TimeField} value=${r.at || '21:00'} clear=${false} onChange=${(at) => set({ at })} /></${Field}>`}</div>`;
}
