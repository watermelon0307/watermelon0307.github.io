// 首頁小工具：一格輸入，馬上有答案。算式、單位都可以。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { Input, loadCSS } from '../../core/ui.mjs';
import { findAnswers } from './finder.mjs';
loadCSS(new URL('./style.css', import.meta.url).href);                                       // 小工具出現在別的頁面，樣式要自己帶

export default function QuickSum() {
  const [text, setText] = useState(''), [answers, setAnswers] = useState([]);
  useEffect(() => { let on = true; findAnswers(text).then((list) => { if (on) setAnswers(list.filter((x) => ['sum', 'unit', 'rate'].includes(x.id))); }); return () => { on = false; }; }, [text]);
  const top = answers[0];
  return html`<div class="calc-widget"><${Input} value=${text} onInput=${setText} onEnter=${() => top?.run()} clear placeholder="123*4、3 公斤 換 磅" aria-label="隨手算" /><button type="button" disabled=${!top} onClick=${() => top?.run()} title="複製">${top ? top.title : '答案在這裡'}</button></div>`;
}
