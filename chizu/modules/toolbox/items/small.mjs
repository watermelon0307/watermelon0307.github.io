// 大寫金額與羅馬數字、假文。
import { html, useState, useMemo } from '../../../core/lib.mjs';
import { Btn, Seg, Input, Stepper, Field, Icon } from '../../../core/ui.mjs';
import { chineseNumeral, readChinese } from '../../../calc/chinese.mjs';
import { capitalMoney } from '../../calc/money.mjs';
import { toNumber } from '../../calc/parts.mjs';
import { Values, CopyBtn, Bad, Code, useKept } from '../parts.mjs';
import { toRoman, fromRoman, lorem } from '../logic/small.mjs';
import { below } from '../logic/chance.mjs';

/** 阿拉伯數字、中文數字、羅馬數字都讀得懂 */
const readAny = (text) => { const s = text.trim(); if (!s) return null; return toNumber(s) ?? fromRoman(s) ?? readChinese(s.replace(/[元圓整正]/g, '')); };
export function Numerals() {
  const [text, setText] = useKept('numerals.text', ''), n = readAny(text), whole = Number.isInteger(n) && n >= 0;
  return html`<div class="tb-one"><${Input} auto class="tb-hero" inputmode="text" value=${text} onInput=${setText} clear placeholder="12345、三百二十、MMXXVI" aria-label="數字" />
    ${n !== null && Number.isFinite(n) && Math.abs(n) < 1e16 ? html`<${Values} rows=${[{ name: '大寫金額', value: capitalMoney(n) }, { name: '支票寫法', value: '新台幣' + capitalMoney(n) }, { name: '國字大寫', value: chineseNumeral(n, 2) }, { name: '中文數字', value: chineseNumeral(n, 1) }, { name: '逐字念', value: whole ? chineseNumeral(n, 3) : null }, { name: '羅馬數字', value: whole ? toRoman(n) : null }, { name: '數字', value: n.toLocaleString('en-US', { maximumFractionDigits: 8 }) }]} />${whole && n > 3999 && html`<p class="tb-hint">羅馬數字只寫到 3999。</p>`}` : text.trim() ? html`<${Bad}>看不懂這個數字。</${Bad}>` : html`<p class="tb-hint">打一個數字，馬上看到支票和收據上的寫法。</p>`}</div>`;
}
export function Lorem() {
  const [lang, setLang] = useKept('lorem.lang', 'zh'), [unit, setUnit] = useKept('lorem.unit', 'p'), [count, setCount] = useKept('lorem.count', 3), [seed, again] = useState(0), text = useMemo(() => lorem({ count, unit, lang }, below), [lang, unit, count, seed]);
  const step = unit === 'c' ? 50 : 1;
  return html`<div class="tb-one"><div class="tb-line is-wrap"><${Seg} label="語言" value=${lang} onChange=${setLang} options=${[{ v: 'zh', label: '中文' }, { v: 'en', label: 'English' }]} /><${Seg} label="單位" value=${unit} onChange=${(u) => { setUnit(u); setCount(u === 'c' ? 200 : 3); }} options=${[{ v: 'p', label: '段' }, { v: 's', label: '句' }, { v: 'c', label: '字' }]} /><${Stepper} label="多少" value=${count} min=${1} max=${unit === 'c' ? 5000 : 50} step=${step} onChange=${setCount} /><span class="sp" /><${Btn} icon="rotate-cw" onClick=${() => again((n) => n + 1)}>換一篇</${Btn}><${CopyBtn} text=${text} /></div><div class="tb-paper">${text.split('\n\n').map((p, i) => html`<p key=${i}>${p}</p>`)}</div></div>`;
}
