// 用途、狀態那兩排現成的選項，和自己增減改名的地方。
import { html, useState } from '../../core/lib.mjs';
import { Btn, IconBtn, Chip, EditText, Field, Input, confirm, sheet, toast, loadCSS } from '../../core/ui.mjs';
import { LABELS, optionsOf, countOf, addOption, renameOption, dropOption } from './labels.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
/** 各選一個，再點一次拿掉。value 不在選項裡（別台裝置加的）也照樣列出來 */
export function LabelField({ f, value, onPick }) {
  const list = optionsOf(f), all = value && !list.includes(value) ? [...list, value] : list;
  return html`<${Field} label=${LABELS[f].name} end=${html`<${IconBtn} n="pencil-simple" size="s" class="fx-opt-b" label=${`改${LABELS[f].name}的選項`} onClick=${() => editOptions(f)} />`}><div class="cz-chips">${all.map((v) => html`<${Chip} key=${v} on=${v === value} onClick=${() => onPick(v === value ? '' : v)}>${v}</${Chip}>`)}</div></${Field}>`;
}
function Options({ f }) {
  const [v, setV] = useState(''), add = () => { addOption(f, v); setV(''); };
  const drop = async (x) => { const n = countOf(f, x); if (n && !await confirm({ title: `拿掉「${x}」`, text: `有 ${n} 個檔案標成「${x}」，拿掉之後它們就沒有${LABELS[f].name}了。檔案都還在。`, ok: '拿掉' })) return; toast(`拿掉「${x}」了`, { undo: dropOption(f, x) }); };
  return html`<div class="cz-form fx-opts"><ul>${optionsOf(f).map((x) => html`<li key=${x}><${EditText} value=${x} onSave=${(t) => { const undo = renameOption(f, x, t); if (undo) toast(`改成「${t}」了`, { undo }); }} /><small>${countOf(f, x) ? `${countOf(f, x)} 個檔案` : ''}</small><${IconBtn} n="x" size="s" label=${`拿掉「${x}」`} onClick=${() => drop(x)} /></li>`)}</ul>
    <form onSubmit=${(e) => { e.preventDefault(); add(); }}><${Input} value=${v} onInput=${setV} placeholder=${`加一個${LABELS[f].name}`} aria-label=${`加一個${LABELS[f].name}`} /><${Btn} type="submit" disabled=${!v.trim()}>加進去</${Btn}></form></div>`;
}
export const editOptions = (f) => sheet(() => html`<${Options} f=${f} />`, { title: `${LABELS[f].name}的選項`, size: 's', center: true });
