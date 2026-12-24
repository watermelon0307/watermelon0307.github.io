// 日程與日曆牆共用的頁首：月份（點了跳月）、前後、今天。
import { html, useRef, useState, useLayoutEffect } from '../../core/lib.mjs';
import { today } from '../../core/time.mjs';
import { Btn, IconBtn, Icon, loadCSS, cx } from '../../core/ui.mjs';
import { titleFor, stepName } from './views/index.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const AIR = 12;                                                                    // 前後按鈕和右邊那排至少要空這麼多，才不會看起來黏在一起
function spills(head) {
  const boxes = [...head.querySelectorAll('.cv-h1, .cv-step, .cz-ph-a')].map((e) => e.getBoundingClientRect()), last = boxes.at(-1), left = boxes.at(-2), middle = (r) => (r.top + r.bottom) / 2;
  return boxes.some((r) => Math.abs(middle(r) - middle(boxes[0])) > 14) || left.right + AIR > last.left || last.right > head.getBoundingClientRect().right;
}
/** 頁首一行放得下幾樣：放不下就從 top 往下減（最少 1），變寬再放回來。
 *  用量的而不用固定的寬度，因為字的大小、觸控的按鈕、分割畫面右上角的按鈕都會影響。同樣的寬度只減不加，換檢視時按鈕才不會跳來跳去 */
export function useFit(top, shown = true) {
  const box = useRef(), [w, setW] = useState(0), key = `${w}|${top}`, [low, setLow] = useState({ key, n: top }), n = low.key === key ? low.n : top, head = () => box.current?.closest('.cz-ph');
  useLayoutEffect(() => { const el = head(); if (!el) return; const ro = new ResizeObserver(() => setW(el.clientWidth)); ro.observe(el); return () => ro.disconnect(); }, [shown]);
  useLayoutEffect(() => { const el = head(); if (el && n > 1 && spills(el)) setLow({ key, n: n - 1 }); });
  return [box, n];
}

/** 頁首左邊。narrow 只留月份，前後用滑的、「今天」放在右邊那排；still＝已經在今天，不用再按 */
export function Heading({ v, date, narrow, tight, still, pick, step, home, box }) {
  const other = date.slice(0, 4) !== today().slice(0, 4), brief = narrow && !v.title, title = titleFor(v, date), long = narrow && (v.id === 'classes' || (brief && other));
  return html`<h1 ref=${box} class=${cx('cv-h1', tight && 'is-tight', long && 'is-long')}><button type="button" onClick=${pick} aria-label=${`${title}，跳到別的月份`}>${brief ? html`${+date.slice(5, 7)}月${other && html`<small>${date.slice(0, 4)}</small>`}` : title}<${Icon} n="chevron-down" /></button></h1>
    ${!narrow && html`<div class="cv-step"><${IconBtn} n="chevron-left" label=${stepName(v, -1)} onClick=${() => step(-1)} /><${Btn} size="s" disabled=${still} onClick=${home}>今天</${Btn}><${IconBtn} n="chevron-right" label=${stepName(v, 1)} onClick=${() => step(1)} /></div>`}`;
}
