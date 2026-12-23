import { html } from '../../core/lib.mjs';
import { Row, Empty } from '../../core/ui.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { allForms } from './tools.mjs';
import { rowsOf, formTitle } from './model.mjs';
import { isInput } from './fill/logic.mjs';
import { statOf, sayOf } from './stats.mjs';
/** 每份表單一列：收到幾份、第一個有結論的選擇題怎麼說 */
export function Latest({ size }) {
  const list = allForms().filter((f) => f.lastAnswerAt).slice(0, size === 's' ? 2 : 4); if (!list.length) return html`<${Empty} small text="收到回覆後會出現在這裡" />`;
  return html`<div class="cz-list">${list.map((f) => { const rows = rowsOf(f), q = f.questions.find((x) => isInput(x) && ['single', 'multi', 'rating', 'scale'].includes(x.type)); return html`<${Row} key=${f.id} icon="clipboard-list" title=${formTitle(f)} sub=${q && rows.length ? sayOf(statOf(q, rows)) : rows.length ? fmtAgo(rows[0].at) : '還沒有人填'} meta=${`${rows.length} 份`} href=${`#/forms/${f.id}/answers`} />`; })}</div>`;
}
