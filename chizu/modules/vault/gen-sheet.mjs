// 產生密碼的面板。編輯時按「用這一組」填回去；單獨打開時按「複製」。
import { html, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { Btn, IconBtn, Field, Seg, Slider, Toggle, Options, sheet, loadCSS } from '../../core/ui.mjs';
import { GEN, generate } from './gen.mjs';
import { copyOut } from './clip.mjs';
import { Letters, Strength } from './parts.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const SETS = [{ v: 'upper', label: 'ABC' }, { v: 'lower', label: 'abc' }, { v: 'digit', label: '123' }, { v: 'sign', label: '#$&' }];
const SEPS = [{ v: '-', label: 'a-b' }, { v: '.', label: 'a.b' }, { v: ' ', label: 'a b' }, { v: '', label: 'ab' }];
function Generator({ onUse, close, first }) {
  const [o, setO] = useState(() => ({ ...GEN, ...settings.peek('vault.gen', {}) })), [v, setV] = useState(() => first || generate(o));
  const change = (part) => { const next = { ...o, ...part }; setO(next); settings.set('vault.gen', next); setV(generate(next)); };
  const on = SETS.filter((s) => o[s.v]).map((s) => s.v), use = () => { if (onUse) onUse(v); else copyOut(v, '新的密碼', { secret: true }); close(); };
  return html`<div class="vt-gen"><div class="vt-gen-v" aria-live="polite"><span class=${v.length > 28 ? 'is-long' : ''}><${Letters} text=${v} /></span><${IconBtn} n="refresh-cw" label="換一組" onClick=${() => setV(generate(o))} /></div><${Strength} password=${v} />
    <${Seg} block label="哪一種密碼" value=${o.mode} onChange=${(mode) => change({ mode })} options=${[{ v: 'chars', label: '隨機字元' }, { v: 'words', label: '好記的詞組' }, { v: 'pin', label: '數字' }]} />
    ${o.mode === 'chars' && html`<${Slider} label="長度" value=${o.length} min=${8} max=${48} step=${1} format=${(n) => `${n} 個字`} onChange=${(length) => change({ length })} /><${Options} multi cols=${4} label="要有哪些字元" value=${on} options=${SETS} onChange=${(list) => list.length && change(Object.fromEntries(SETS.map((s) => [s.v, list.includes(s.v)])))} /><${Field} row label="避開容易看錯的字" hint="像 l、1、O、0"><${Toggle} on=${o.clear} label="避開容易看錯的字" onChange=${(clear) => change({ clear })} /></${Field}>`}
    ${o.mode === 'words' && html`<${Slider} label="幾個字" value=${o.words} min=${3} max=${8} step=${1} format=${(n) => `${n} 個字`} onChange=${(words) => change({ words })} /><${Field} row label="中間用什麼隔開"><${Seg} size="s" label="分隔" value=${o.sep} options=${SEPS} onChange=${(sep) => change({ sep })} /></${Field}><${Field} row label="加一個數字"><${Toggle} on=${o.number} label="加一個數字" onChange=${(number) => change({ number })} /></${Field}><${Field} row label="每個字開頭大寫"><${Toggle} on=${o.capital} label="每個字開頭大寫" onChange=${(capital) => change({ capital })} /></${Field}>`}
    ${o.mode === 'pin' && html`<${Slider} label="長度" value=${o.pin} min=${4} max=${12} step=${1} format=${(n) => `${n} 位數`} onChange=${(pin) => change({ pin })} />`}
    <${Btn} kind="primary" size="l" block icon=${onUse ? undefined : 'copy'} onClick=${use}>${onUse ? '用這一組' : '複製'}</${Btn}></div>`;
}
// 產生器不需要打開密碼箱就能用
export const openGenerator = ({ onUse, first } = {}) => sheet(({ close }) => html`<${Generator} onUse=${onUse} first=${first} close=${close} />`, { title: '產生密碼', size: 's', cls: 'vt-sheet' });
