// 尺寸：整張對照表攤開，點自己的那一格，整列就標出來。
import { html } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { Seg, cx } from '../../core/ui.mjs';
import { SIZES } from './size-data.mjs';

export default function Sizes() {
  const [id, setId] = settings.use('calc.size', 'women-shoes'), t = SIZES.find((x) => x.id === id) || SIZES[0], [mine, setMine] = settings.use('calc.size.' + t.id, null);
  return html`<div class="calc-size"><${Seg} label="哪一種" size="s" value=${t.id} onChange=${setId} options=${SIZES.map((x) => ({ v: x.id, label: x.name }))} />
    <div class="calc-size-t"><table><thead><tr>${t.cols.map((c) => html`<th key=${c} scope="col">${c}</th>`)}</tr></thead><tbody>${t.rows.map((r) => { const on = mine === r[0] + '|' + r[1]; return html`<tr key=${r[0] + r[1]} class=${cx(on && 'is-on')} aria-selected=${on} onClick=${() => setMine(on ? undefined : r[0] + '|' + r[1])}>${r.map((c, i) => html`<td key=${i}>${c || '—'}</td>`)}</tr>`; })}</tbody></table></div>
    <p class="calc-by">${t.note}</p></div>`;
}
