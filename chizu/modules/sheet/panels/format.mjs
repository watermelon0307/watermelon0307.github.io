// 格式：數字怎麼顯示、字、對齊、框線。
import { html } from '../../../core/lib.mjs';
import { Btn, IconBtn, Icon, Stepper, cx } from '../../../core/ui.mjs';
import * as ops from '../ops.mjs';
import { active, numMenu, numName, AlignPick, BorderPick, Swatch } from '../menus.mjs';
import { BASE, PT } from '../text.mjs';

const QUICK = [['', '自動'], ['thousands', '1,234'], ['twd', 'NT$'], ['percent', '%'], ['date', '日期'], ['text', '文字']];
const Mark = ({ s, st, k, n, label }) => html`<${IconBtn} n=${n} label=${label} on=${!!st[k]} kind="soft" onClick=${() => ops.toggle(s, k)} />`;
export default function Format({ s }) {
  const st = active(s), merged = s.sheet.mergedIn(s.box.r1, s.box.c1, s.box.r2, s.box.c2), size = st.size || Math.round(BASE / PT);
  return html`<div class="ss-p"><section><h3>數字</h3><div class="ss-chips">${QUICK.map(([id, label]) => { const code = id ? ops.numCode(id) : '', on = (st.num || '') === (code || ''); return html`<button type="button" key=${id} class=${cx(on && 'is-on')} aria-pressed=${on} onClick=${() => ops.setNum(s, code)}>${label}</button>`; })}<button type="button" onClick=${(e) => numMenu(s, e.currentTarget)}>${QUICK.some(([id]) => (id ? ops.numCode(id) : '') === (st.num || '')) ? '其他' : numName(st.num)}<${Icon} n="chevron-down" size=${14} /></button></div>
      <div class="ss-p-r"><span>小數位數</span><${IconBtn} n="decimals-arrow-left" kind="soft" label="少一位小數" onClick=${() => ops.decimals(s, -1)} /><${IconBtn} n="decimals-arrow-right" kind="soft" label="多一位小數" onClick=${() => ops.decimals(s, 1)} /></div></section>
    <section><h3>文字</h3><div class="ss-p-r is-l"><${Mark} s=${s} st=${st} k="b" n="bold" label="粗體" /><${Mark} s=${s} st=${st} k="i" n="italic" label="斜體" /><${Mark} s=${s} st=${st} k="u" n="underline" label="底線" /><${Mark} s=${s} st=${st} k="s" n="strikethrough" label="刪除線" /><span class="sp" /><${Swatch} label="文字顏色" icon="baseline" value=${st.color} clear onPick=${(v) => ops.format(s, { color: v || null }, '文字顏色')} /><${Swatch} label="底色" icon="paint-bucket" value=${st.bg} clear onPick=${(v) => ops.format(s, { bg: v || null }, '底色')} /></div>
      <div class="ss-p-r"><span>大小</span><${Stepper} label="文字大小" value=${size} min=${6} max=${48} onChange=${(v) => ops.format(s, { size: v === Math.round(BASE / PT) ? null : v }, '文字大小')} /></div></section>
    <section><h3>對齊</h3><${AlignPick} s=${s} /></section><section><h3>框線</h3><${BorderPick} s=${s} /></section>
    <section class="ss-p-f"><${Btn} icon="table-cells-merge" disabled=${!merged && s.single} onClick=${() => ops.merge(s)}>${merged ? '取消合併' : '合併儲存格'}</${Btn}><${Btn} icon="remove-formatting" onClick=${() => ops.clear(s, 'formats')}>清除格式</${Btn}></section></div>`;
}
