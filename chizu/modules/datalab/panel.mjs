// 「整理」：上面是看得出來的問題，按一下就修；下面是做過的每一步，可以關掉、換順序、改、刪。原本的檔案永遠不動。
import { html, useRef, useState, useEffect } from '../../core/lib.mjs';
import { Btn, IconBtn, Icon, Toggle, menu, toast, sheet, moveIn, useSort, useAsync, cx, Skeleton } from '../../core/ui.mjs';
import { store, undoSig } from '../../core/store.mjs';
import { STEPS, sayStep } from './engine/steps.mjs';
import { openStep, stepMenu } from './form.mjs';
import { swapFile } from './start.mjs';
import { num } from './parts.mjs';

export function Panel({ lab }) {
  const o = store.get(lab.id), out = lab.out.value, steps = o?.steps || [], [all, setAll] = useState(false), box = useRef(); undoSig.value;
  useEffect(() => { lab.shown = true; return () => { lab.shown = false; }; }, [lab]);                    // 步驟就在眼前時，不用再跳訊息說加好了
  useSort(box, { onSort: ({ id, index }) => lab.change('換整理的順序', (l) => moveIn(l, id, index)) });
  if (!out) return html`<${Skeleton} lines=${5} />`;
  const tips = out.profile.tips, safe = tips.filter((t) => t.safe), shown = all ? tips : tips.slice(0, 4), fixAll = () => { lab.add(...safe.map((t) => t.step)); }, fix = (t) => { if (t.look) return openOdd(lab, t); if (t.ask) return openStep(lab, t.step); lab.add(t.step); };
  const ctx = { partName: (id) => o.parts?.find((p) => p.id === id)?.name }, report = new Map(out.report.map((r) => [r.id, r]));
  return html`<div class="dl-pan">
    ${tips.length > 0 && html`<section><header><h2>可以整理的地方</h2></header>${safe.length > 1 && html`<${Btn} kind="primary" block icon="wand-sparkles" onClick=${fixAll}>一次整理好 ${safe.length} 個</${Btn}>`}<ul class="dl-tips">${shown.map((t) => html`<li key=${t.id}><p>${t.text}</p><${Btn} size="s" onClick=${() => fix(t)}>${t.fix}</${Btn}></li>`)}</ul>${tips.length > 4 && html`<${Btn} kind="plain" size="s" onClick=${() => setAll(!all)}>${all ? '收起來' : `還有 ${tips.length - 4} 個`}</${Btn}>`}</section>`}
    <section><header><h2>整理步驟</h2>${steps.length > 0 && html`<${IconBtn} n="undo-2" size="s" label="復原" onClick=${() => { const t = store.undo(); toast(t ? `已復原：${t}` : '沒有可以復原的了'); }} />`}</header>
      <ol class="dl-steps" ref=${box} data-list="steps"><li class="is-file"><div class="dl-step"><${Icon} n="file-spreadsheet" size=${17} /><div><b>${o.file?.name || '原本的檔案'}</b><small>${num(out.before)} 列，不會被改到</small></div><${IconBtn} n="ellipsis" size="s" label="檔案的更多動作" onClick=${(e) => fileMenu(lab, e.currentTarget)} /></div></li>
      ${steps.map((s) => { const r = report.get(s.id); return html`<li key=${s.id} data-id=${s.id} class=${cx(s.off && 'is-off')}><div class="dl-step"><${Icon} n=${STEPS[s.op]?.icon || 'circle'} size=${17} /><button type="button" class="dl-step-t" onClick=${() => STEPS[s.op] && openStep(lab, s)}><b>${sayStep(s, ctx)}</b>${!s.off && r && (r.warn || r.note) && html`<small class=${cx(r.warn && 'is-warn')}>${r.warn || r.note}</small>`}</button><${Toggle} on=${!s.off} onChange=${() => lab.toggle(s.id)} label=${`${sayStep(s, ctx)}，開或關`} /><${IconBtn} n="ellipsis" size="s" label="這一步的更多動作" onClick=${(e) => stepItems(lab, s, steps, e.currentTarget)} /></div></li>`; })}</ol>
      <${Btn} block icon="plus" onClick=${(e) => stepMenu(lab, e.currentTarget)}>加一步</${Btn}></section></div>`;
}
function stepItems(lab, s, steps, el) {
  const i = steps.findIndex((x) => x.id === s.id), to = (k) => () => lab.change('換整理的順序', (l) => moveIn(l, s.id, k));
  menu(el, [{ label: '改這一步', icon: 'pencil', run: () => openStep(lab, s) }, { label: '往上移', icon: 'arrow-up', disabled: i === 0, run: to(i - 1) }, { label: '往下移', icon: 'arrow-down', disabled: i === steps.length - 1, run: to(i + 1) }, '-', { label: '刪掉這一步', icon: 'trash-2', danger: true, run: () => { lab.remove(s.id); } }]);
}
/** 讀檔的方式：哪一張工作表、第一列是不是欄名、換成新的檔案 */
function fileMenu(lab, el) {
  const m = lab.meta.peek().main || {}, set = (patch, label) => store.update(lab.id, { file: { ...lab.o.file, ...patch } }, { label });
  menu(el, [{ label: '換成新的檔案', icon: 'file-up', hint: '步驟照用', run: () => swapFile(lab) }, { label: '第一列是欄名', icon: 'heading', checked: !!m.header, run: () => set({ header: !m.header }, '第一列是不是欄名') }, m.sheets?.length > 1 && { label: '讀哪一張工作表', icon: 'layers', sub: m.sheets.map((name) => ({ label: name, checked: name === m.sheet, run: () => set({ sheet: name, header: undefined }, '換工作表') })) }]);
}
/** 離群值先給人看是哪幾列，再決定要不要處理 */
function Odd({ lab, t, close }) {
  const [r, error] = useAsync(() => lab.call('odd', { steps: lab.steps, col: t.col }), []), act = (how) => { lab.add({ ...t.step, how }); close(); }; if (error) return html`<p class="dl-hint">沒有讀到，關掉再試一次。</p>`; if (!r) return html`<${Skeleton} lines=${3} />`; const k = r.cols.indexOf(t.col);
  return html`<div class="dl-odd"><div class="dl-mini"><table><thead><tr><th>第幾列</th>${r.cols.map((c, i) => html`<th key=${c} class=${cx(i === k && 'is-it')}>${c}</th>`)}</tr></thead><tbody>${r.rows.slice(0, 20).map((row, i) => html`<tr key=${i}><td>${num(r.at[i] + 1)}</td>${row.map((v, j) => html`<td key=${j} class=${cx(j === k && 'is-it')}>${v}</td>`)}</tr>`)}</tbody></table></div><p class="dl-hint">可能是打錯，也可能是真的。不確定就先留著。</p><footer><${Btn} onClick=${close}>留著</${Btn}><${Btn} onClick=${() => act('blank')}>變成空白</${Btn}><${Btn} onClick=${() => act('drop')}>刪掉這幾列</${Btn}></footer></div>`;
}
const openOdd = (lab, t) => sheet(({ close }) => html`<${Odd} lab=${lab} t=${t} close=${close} />`, { title: t.text.replace(/「(.+)」有/, '$1 有'), size: 'l', center: true });

