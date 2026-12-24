// 兩種看法：那時候的樣子（Look）、和現在差在哪（Compare）。垃圾桶、時光機、版本紀錄共用。
import { html, useMemo } from '../../core/lib.mjs';
import { kindInfo } from '../../core/registry.mjs';
import { useAsync, Icon, Btn, Skeleton, loadCSS, cx } from '../../core/ui.mjs';
import { compare, labelOf, valueText, blockText } from './words.mjs';
import { inside } from './parts.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const FIRST = ['desc', 'description', 'status', 'priority', 'startAt', 'endAt', 'due', 'dueTime', 'start', 'plannedAt', 'date', 'amount', 'category', 'location', 'projectId', 'folderId', 'tags', 'front', 'back', 'content', 'text', 'body', 'note', 'checklist', 'participants', 'url', 'phone', 'email', 'why', 'nodes', 'elements', 'trigger'];
const Words = ({ list }) => html`<p class="hs-words">${list.map((w, i) => (w.op === 'same' ? (w.text.length > 90 && list.length > 1 ? (i === 0 ? '…' + w.text.slice(-40) : i === list.length - 1 ? w.text.slice(0, 40) + '…' : w.text.slice(0, 38) + ' … ' + w.text.slice(-38)) : w.text) : w.op === 'add' ? html`<ins key=${i}>${w.text}</ins>` : html`<del key=${i}>${w.text}</del>`))}</p>`;
const Full = ({ blocks }) => { const [E] = useAsync(() => import('../../editor/index.mjs'), []); return E ? html`<${E.BlockView} blocks=${blocks} compact />` : html`<${Skeleton} lines=${4} />`; };
export function Look({ o }) {
  const blocks = o.blocks?.filter((b) => blockText(b).trim() || !['p', 'paragraph', 'text'].includes(b.type)), rows = FIRST.filter((k) => { const v = o[k]; return v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length) && !(k === 'priority' && v === 'normal') && !(k === 'endAt' && o.allDay) && !(blocks?.length && ['content', 'text', 'body'].includes(k)); }).map((k) => [k, labelOf(k), valueText(k, o[k])]).concat(inside(o));
  const long = (v) => v.length > 60 || v.includes('\n');
  return html`<div class="hs-look">${rows.length > 0 && html`<dl class="hs-facts">${rows.map(([k, name, v]) => html`<div key=${k} class=${cx(long(v) && 'is-long')}><dt>${name}</dt><dd>${v}</dd></div>`)}</dl>`}${blocks?.length ? html`<${Full} blocks=${blocks} />` : o.markdown ? html`<p class="hs-plain">${o.markdown.slice(0, 6000)}</p>` : !rows.length && html`<p class="cz-dim">這個${kindInfo(o.kind).name || '項目'}裡沒有寫別的東西。</p>`}</div>`;
}
const OP = { add: ['plus', '新增'], del: ['minus', '刪掉'], edit: ['pencil', '改過'], move: ['arrow-up-down', '移動'] };
// take：這一段可以單獨放回來（改過的、刪掉的）
function Blocks({ list, take }) {
  const out = []; let same = 0; const rest = () => { if (same) out.push(html`<li key=${'s' + out.length} class="is-same">${same} 段沒變</li>`); same = 0; };
  for (const r of list) { if (r.op === 'same') { same++; continue; } rest(); const [icon, name] = OP[r.op], t = blockText(r.b || r.a).trim(); out.push(html`<li key=${r.id + r.op} class=${'is-' + r.op}><${Icon} n=${icon} title=${name} size=${15} />${r.words ? html`<${Words} list=${r.words} />` : html`<p class="hs-words">${t ? (r.op === 'del' ? html`<del>${t}</del>` : r.op === 'add' ? html`<ins>${t}</ins>` : t) : r.op === 'edit' ? '樣式或附件改了' : `一段沒有文字的內容${name === '新增' ? '（例如圖片）' : ''}`}</p>`}${take && r.a && r.op !== 'move' && html`<${Btn} size="s" class="hs-take" onClick=${() => take(r)}>放回</${Btn}>`}</li>`); }
  rest(); return html`<ul class="hs-blocks">${out}</ul>`;
}
// a 舊、b 新。紅色刪除線是後來拿掉的，綠底是後來加的
export function Compare({ a, b, take }) {
  const d = useMemo(() => compare(a, b), [a, b]); if (d.same) return html`<p class="hs-same"><${Icon} n="check" />和現在一模一樣</p>`;
  return html`<div class="hs-diff">${d.rows.length > 0 && html`<dl class="hs-facts">${d.rows.map((r) => html`<div key=${r.k} class=${cx((r.words || (r.before + r.after).length > 34) && 'is-long')}><dt>${r.label}</dt><dd>${r.words ? html`<${Words} list=${r.words} />` : r.before ? html`<del>${r.before}</del><${Icon} n="arrow-right" size=${14} /><ins>${r.after}</ins>` : r.after}</dd></div>`)}</dl>`}${d.blocks && html`<${Blocks} list=${d.blocks} take=${take} />`}${d.rest > 0 && html`<p class="cz-dim">還有 ${d.rest} 個細部設定不一樣。</p>`}</div>`;
}
