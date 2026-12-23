// 幾個設定頁共用的小零件
import { html } from '../../core/lib.mjs';
import { Toggle } from '../../core/ui.mjs';
/** 一行：左邊說明，右邊開關 */
export const Switch = ({ label, hint, on, onChange }) => html`<div class="sl-switch"><span>${label}${hint && html`<small>${hint}</small>`}</span><${Toggle} on=${on} onChange=${onChange} label=${label} /></div>`;
