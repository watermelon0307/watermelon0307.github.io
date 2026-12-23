// 比較兩個版本：左右選哪兩個，下面只列有變的地方；舊的那一段可以單獨換回來。
import { html, useState, useMemo } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { versionsOf } from '../../../core/versions.mjs';
import { fmtAgo, fmtDate, timeOf } from '../../../core/time.mjs';
import { diffBlocks, summarizeDiff } from '../../../text/index.mjs';
import { sheet, Select, Btn, Empty, Icon, Spinner, toast, useAsync, cx } from '../../../core/ui.mjs';
import { plain, wordsIn, nameOf } from '../data.mjs';
import { applyBlocks } from './extract.mjs';

const saidOf = (b) => (b ? wordsIn(b).map(plain).join(' ') || { divider: '分隔線', image: '圖片', audio: '錄音', video: '影片' }[b.type] || '（空的）' : '');
const Words = ({ d }) => html`<p>${(d.words || []).map((w, i) => (w.op === 'same' ? w.text : html`<${w.op === 'add' ? 'ins' : 'del'} key=${i}>${w.text}</${w.op === 'add' ? 'ins' : 'del'}>`))}</p>`;
export function DiffList({ list, onBack }) {
  const rows = []; let quiet = 0; const flush = (k) => { if (quiet) rows.push(html`<p key=${'q' + k} class="ntai-quiet">${quiet} 段沒有變</p>`); quiet = 0; };
  list.forEach((d, i) => { if (d.op === 'same') { quiet++; return; } flush(i); rows.push(html`<div key=${i} class=${cx('ntai-diff', 'is-' + d.op)}>${d.words?.length ? html`<${Words} d=${d} />` : html`<p>${d.op === 'del' ? html`<del>${saidOf(d.a)}</del>` : d.op === 'add' ? html`<ins>${saidOf(d.b)}</ins>` : html`${saidOf(d.b)}<small>${d.op === 'move' ? '換了位置' : '改了樣式'}</small>`}</p>`}${onBack && d.a && d.op !== 'move' && html`<${Btn} size="s" kind="plain" icon="undo-2" onClick=${() => onBack(d)}>換回舊的</${Btn}>`}</div>`); });
  flush('end'); return html`<div class="ntai-difflist">${rows}</div>`;
}
function Compare({ id, first, close }) {
  const note = store.get(id), [vers, bad, reload] = useAsync(() => versionsOf(id), [id]), [a, setA] = useState(first || null), [b, setB] = useState('now');
  const list = (vers || []).filter((v) => v.data?.blocks), at = (k) => (k === 'now' ? note : list.find((v) => v.key === k)?.data), left = a || list[0]?.key;
  const d = useMemo(() => (at(left) && at(b) ? diffBlocks(at(left).blocks || [], at(b).blocks || []) : null), [left, b, vers, note]);
  if (!vers && !bad) return html`<p class="ntai-busy"><${Spinner} /></p>`;
  if (!list.length) return html`<${Empty} small icon="history" title="還沒有舊的版本" text="寫了一陣子之後會自動留版本，也可以在「更多」裡自己存一個快照。" action=${html`<${Btn} onClick=${close}>知道了</${Btn}>`} />`;
  const opts = [{ v: 'now', label: '現在' }, ...list.map((v) => ({ v: v.key, label: `${fmtAgo(v.at)}${v.label || v.reason ? '・' + (v.label || v.reason) : ''}`, sub: `${fmtDate(v.at)} ${timeOf(v.at)}` }))], same = d && d.every((x) => x.op === 'same');
  const back = async (x) => { const now = store.peek(id).blocks, i = x.b ? now.findIndex((y) => y.id === x.b.id) : -1, order = at(left).blocks, before = order.slice(0, order.findIndex((y) => y.id === x.a.id)).map((y) => y.id), p = i < 0 ? Math.max(0, now.findLastIndex ? now.findLastIndex((y) => before.includes(y.id)) + 1 : now.length) : i; await applyBlocks(id, i < 0 ? [...now.slice(0, p), x.a, ...now.slice(p)] : now.map((y, k) => (k === i ? x.a : y)), '換回舊的一段'); toast('換回來了', { undo: true }); reload(); };
  return html`<div class="ntai-cmp"><div class="ntai-2"><${Select} label="舊的" value=${left} onChange=${setA} options=${opts.slice(1)} /><${Select} label="新的" value=${b} onChange=${setB} options=${opts} /></div>
    ${same ? html`<p class="ntai-same"><${Icon} n="equal" />這兩個版本內容一樣</p>` : d && html`<p class="ntai-sum">${summarizeDiff(d).text}</p><${DiffList} list=${d} onBack=${b === 'now' && !note.locked ? back : null} />`}</div>`;
}
export const openCompare = (id, first) => sheet(({ close }) => html`<${Compare} id=${id} first=${first} close=${close} />`, { title: '比較版本', sub: nameOf(store.peek(id)), size: 'm' }).done;
