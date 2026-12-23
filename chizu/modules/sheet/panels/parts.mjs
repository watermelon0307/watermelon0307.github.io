// 面板共用的小東西：範圍欄位、欄位名稱、樣式色塊。
import { html, useState, useEffect } from '../../../core/lib.mjs';
import { IconBtn, Input, Field, loadCSS } from '../../../core/ui.mjs';
import { colName } from '../../../calc/sheet.mjs';
import { readPlace, boxText } from '../fx.mjs';
import { nameOf, wholeCols, wholeRows } from '../session.mjs';

loadCSS(new URL('../style.css', import.meta.url).href);
/** 選到的範圍。整欄、整列照原樣，其他夾在表裡面。 */
export const picked = (s) => nameOf(s.box);
export const placeOf = (s, text) => { const p = readPlace(s.book, s.sheet, text); return p && !p.sheet.hidden ? p : null; };
export const placeName = (s, sheet, box, abs) => boxText(box, { sheet: sheet === s.sheet ? null : sheet.name, abs });
/** 可以打字，也可以在表上拉一塊、再按右邊的按鈕帶進來。 */
export function RangeField({ s, value, onChange, label = '範圍', other = false }) {
  const [t, set] = useState(value), [bad, setBad] = useState(''); useEffect(() => { set(value); setBad(''); }, [value]);
  const put = (x) => { const p = placeOf(s, x); if (!p || (!other && p.sheet !== s.sheet)) return setBad('看不懂這個範圍。寫成 A1:C9 這樣。'); setBad(''); set(x.trim().toUpperCase()); onChange(x.trim(), p); };
  return html`<${Field} label=${label} error=${bad}><div class="ss-rf"><${Input} value=${t} onInput=${set} onChange=${put} onEnter=${put} aria-label=${label} spellcheck="false" autocapitalize="characters" placeholder="A1:C9" /><${IconBtn} n="scan" kind="soft" label="用現在選到的範圍" onClick=${() => put(placeName(s, s.sheet, s.box))} /></div></${Field}>`;
}
/** 這塊範圍每一欄叫什麼。 */
export const headsOf = (sheet, box, header) => Array.from({ length: Math.min(box.c2, sheet.cols - 1) - box.c1 + 1 }, (_, i) => ({ col: box.c1 + i, name: (header && sheet.textAt(box.r1, box.c1 + i)) || `${colName(box.c1 + i)} 欄` }));
export const LOOKS = [{ bg: '#FFF1C9', color: '#6B5200' }, { bg: '#E6F0D8', color: '#3F5E24' }, { bg: '#FBE4E0', color: '#A3271F' }, { bg: '#DCE9F2', color: '#234B66' }, { b: true }, { color: '#9A9A9A', s: true }];
const same = (a, b) => JSON.stringify([a?.bg || '', a?.color || '', !!a?.b, !!a?.s].map(String)) === JSON.stringify([b?.bg || '', b?.color || '', !!b?.b, !!b?.s].map(String));
export const lookStyle = (k) => ({ background: k?.bg || 'var(--surface)', color: k?.color || 'var(--ink)', fontWeight: k?.b ? 700 : 500, textDecoration: k?.s ? 'line-through' : undefined });
export const LookPick = ({ value, onChange }) => html`<div class="ss-looks" role="radiogroup" aria-label="變成什麼樣子">${LOOKS.map((k, i) => html`<button type="button" role="radio" key=${i} aria-checked=${same(k, value)} class=${same(k, value) ? 'is-on' : ''} style=${lookStyle(k)} onClick=${() => onChange(k)}>123</button>`)}</div>`;
export const lineBox = (b) => wholeCols(b) || wholeRows(b);
