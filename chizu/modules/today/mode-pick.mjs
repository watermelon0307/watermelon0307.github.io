// 挑介面模式的一排：個人化、首頁選單、第一次打開時共用。
import { html } from '../../core/lib.mjs';
import { Section, Icon, Btn, dialog, toast, cx } from '../../core/ui.mjs';
import { MODES, modeNow, modeOf, pickMode, resetMode } from './modes.mjs';

export function useMode(id) { const undo = pickMode(id); if (undo) toast(id === 'free' ? '回到自己排的版面' : `已換成${modeOf(id).name}模式`, { icon: modeOf(id).icon, action: { label: '復原', run: undo } }); }
export const ModePick = ({ onPick }) => html`<div class="lk-modes" role="radiogroup" aria-label="介面模式">${MODES.map((m) => { const on = modeNow() === m.id; return html`<button type="button" role="radio" key=${m.id} aria-checked=${on} class=${cx(on && 'is-on')} onClick=${() => { useMode(m.id); onPick?.(); }}><${Icon} n=${m.icon} /><b>${m.name}</b><span>${m.desc}</span></button>`; })}</div>`;
export const ModeReset = () => html`<${Btn} kind="plain" size="s" onClick=${() => toast(`${modeOf(modeNow()).name}模式已恢復預設`, { action: { label: '復原', run: resetMode() } })}>恢復這個模式的預設</${Btn}>`;
// 設定裡的那一段
export default function ModeSection() { return html`<${Section} title="介面模式"><div class="lk-md"><${ModePick} /><p>只改首頁、導航和快捷工具，資料不受影響。</p>${modeNow() !== 'free' && html`<${ModeReset} />`}</div></${Section}>`; }
export const openModes = () => dialog(({ close }) => html`<div class="lk-md"><${ModePick} onPick=${close} /><p>只改首頁、導航和快捷工具，資料不受影響。</p></div>`, { title: '介面模式', size: 'm' });
