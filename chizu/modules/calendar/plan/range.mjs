// 彈性的日程可以挪到哪裡：哪天到哪天、幾點到幾點、避開星期幾。存在日程的 constraints，重新安排、找空檔都照著走（見 cal/busy.mjs 的 moveRange）。
import { html } from '../../../core/lib.mjs';
import { today } from '../../../core/time.mjs';
import { moveRange } from '../../../cal/busy.mjs';
import { Field, DateField, TimeField, Chip } from '../../../core/ui.mjs';
import { md } from '../create/words.mjs';

const DAYS = ['一', '二', '三', '四', '五', '六', '日'], pair = (a, b, from, to) => (a && b ? `${a}–${b}` : a ? `${a}${from}` : `${b}${to}`);
/** 12/24–12/30・09:00 以後・避開週六、日；沒有限制是空字串 */
export function sayRange(c) {
  const r = moveRange(c); if (!r) return '';
  return [(r.from || r.to) && pair(r.from && md(r.from), r.to && md(r.to), ' 以後', ' 以前'), (r.notBefore || r.notAfter) && pair(r.notBefore, r.notAfter, ' 以後', ' 以前'), r.avoidWeekdays && `避開週${r.avoidWeekdays.map((n) => DAYS[n - 1]).join('、')}`].filter(Boolean).join('・');
}
export function RangeFields({ value, onChange }) {
  const c = value || {}, off = c.avoidWeekdays || [], put = (p) => onChange(moveRange({ ...c, ...p })), wrong = c.notBefore && c.notAfter && c.notBefore >= c.notAfter;
  return html`<${Field} label="可以挪動的範圍" hint="芝芝重新安排時只會放在這裡面。不填就是都可以。" error=${wrong ? '結束的時刻要比開始晚' : ''}><div class="cm-range">
    <div><${DateField} value=${c.from || null} label="從哪天" placeholder="從哪天" min=${today()} onChange=${(from) => put({ from })} /><i>到</i><${DateField} value=${c.to || null} label="到哪天" placeholder="到哪天" min=${c.from || today()} onChange=${(to) => put({ to })} /></div>
    <div><${TimeField} value=${c.notBefore || null} label="幾點以後" placeholder="幾點以後" onChange=${(notBefore) => put({ notBefore })} /><i>到</i><${TimeField} value=${c.notAfter || null} label="幾點以前" placeholder="幾點以前" onChange=${(notAfter) => put({ notAfter })} /></div>
    <div class="cm-days" role="group" aria-label="避開星期幾"><span>避開</span>${DAYS.map((d, i) => html`<${Chip} key=${d} on=${off.includes(i + 1)} aria-label=${`避開週${d}`} onClick=${() => put({ avoidWeekdays: off.includes(i + 1) ? off.filter((x) => x !== i + 1) : [...off, i + 1] })}>${d}</${Chip}>`)}</div></div></${Field}>`;
}
