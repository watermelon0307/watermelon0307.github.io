// 改內容之前先看差異：每一處都可以採用或保留原本。芝芝改寫、整理、合併版本都走這裡。
//   reviewEdit({ title, before, after }) → Promise<區塊|null>　　reviewText({ title, before, after }) → Promise<文字|null>
import { html, useState, useMemo } from '../core/lib.mjs';
import { cx } from '../core/ui/hooks.mjs';
import { Btn } from '../core/ui/base.mjs';
import { Check } from '../core/ui/form.mjs';
import { sheet } from '../core/ui/overlay.mjs';
import { diffBlocks, summarizeDiff } from '../text/diff.mjs';
import { toBlocks, newBlock } from '../fmt/blocks.mjs';
import { typeOf } from './types.mjs';
import { BlockView } from './view.mjs';

// no：不採用的那幾處（用順序當代號）→ 最後的內容
export function applyDiff(list, no) {
  const out = []; list.forEach((x, i) => { const skip = no.has(i); if (x.op === 'add') { if (!skip) out.push(x.b); } else if (x.op === 'del') { if (skip) out.push(x.a); } else out.push(skip && x.op === 'edit' ? x.a : { ...x.b, id: x.a.id }); }); return out;
}
// 逐字差異。粗體、連結的符號不給人看，只看字
const bare = (s) => s.replace(/\*\*|\[\[|\]\]|~~|==|`/g, '');
export const Words = ({ list }) => html`<p>${list.map((w, i) => { const t = bare(w.text); return !t ? null : w.op === 'del' ? html`<del key=${i}>${t}</del>` : w.op === 'add' ? html`<ins key=${i}>${t}</ins>` : html`<span key=${i}>${t}</span>`; })}</p>`;
const NAME = { edit: '改寫', add: '新增', del: '刪掉', move: '移動' };
function Change({ x, on, set }) {
  const kind = x.a && x.b && x.a.type !== x.b.type ? `${typeOf(x.a).name} → ${typeOf(x.b).name}` : NAME[x.op];
  return html`<li class=${cx('ed-rv-i is-' + x.op, !on && 'is-off')}><${Check} on=${on} label=${`${NAME[x.op]}：${on ? '採用' : '保留原本'}`} onChange=${set} /><div><small>${kind}${!on && '・保留原本'}</small>${x.words ? html`<${Words} list=${x.words} />` : html`<${BlockView} blocks=${[{ ...(x.op === 'del' ? x.a : x.b), indent: 0 }]} compact />`}</div></li>`;
}
function Review({ list, close }) {
  const [no, set] = useState(new Set()), hits = list.map((x, i) => i).filter((i) => !['same', 'move'].includes(list[i].op)), flip = (i) => { const n = new Set(no); if (n.has(i)) n.delete(i); else n.add(i); set(n); }, all = !no.size;
  const rows = []; let same = 0; const rest = (k) => { if (same) rows.push(html`<li class="ed-rv-s" key=${'s' + k}>${same} 段沒有動</li>`); same = 0; };
  list.forEach((x, i) => { if (!hits.includes(i)) { same++; return; } rest(i); rows.push(html`<${Change} key=${i} x=${x} on=${!no.has(i)} set=${() => flip(i)} />`); }); rest('z');
  return html`<div class="ed-rv"><header><span>${summarizeDiff(list).text}</span>${hits.length > 1 && html`<${Btn} size="s" kind="plain" onClick=${() => set(all ? new Set(hits) : new Set())}>${all ? '全部保留原本' : '全部採用'}</${Btn}>`}</header><ul>${rows}</ul>
    <footer><${Btn} onClick=${() => close(null)}>取消</${Btn}><${Btn} kind="primary" disabled=${no.size === hits.length} onClick=${() => close(applyDiff(list, no))}>${no.size ? `套用 ${hits.length - no.size} 處` : '套用'}</${Btn}></footer></div>`;
}
export async function reviewEdit({ title = '看看改了什麼', before, after }) {
  const a = toBlocks(before), b = toBlocks(after), list = diffBlocks(a, b); if (list.every((x) => x.op === 'same')) return null;
  const v = await sheet(({ close }) => html`<${Review} list=${list} close=${close} />`, { title, size: 'm' }).done; return v || null;
}
export async function reviewText({ title, before, after }) {
  const nl = /\n/.test(before + after), { sentences } = nl ? {} : await import('../text/seg.mjs'), cut = (t) => (nl ? t.split('\n') : sentences(t)).map((content) => newBlock('paragraph', { content })), v = await reviewEdit({ title, before: cut(before), after: cut(after) });
  return v ? v.map((b) => b.content).join(nl ? '\n' : '') : null;
}
export const useDiff = (a, b) => useMemo(() => diffBlocks(a, b), [a, b]);
