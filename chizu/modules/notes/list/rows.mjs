// 清單與卡片。清單只畫看得到的那幾列，一千則也順；一列是一則，選取、拖曳、右鍵都在這裡。
import { html, useEffect, useLayoutEffect, useMemo, useRef, useState } from '../../../core/lib.mjs';
import { Icon, Img, usePress, useDrag, justDragged, menu, useMore, cx, isTouch } from '../../../core/ui.mjs';
import { nameOf, previewOf, thumbOf, openTodos, typeOf, folderName, homeOf, isSealed } from '../data.mjs';
import { noteMenu } from '../acts.mjs';
import { stampOf } from './scope.mjs';

// 一直捲動的列不放 <Icon>（每一個都要去圖示檔裡找），這三個小圖直接畫
const draw = (d) => html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" dangerouslySetInnerHTML=${{ __html: d }} />`;
const PIN = '<path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>';
const LOCK = '<rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>', TICK = '<path d="M20 6 9 17l-5-5"/>';
const PLAIN = new Set(['block_document', 'markdown', 'journal']);

// 搜尋結果的那一段，找到的字標亮
export function Marked({ hit }) {
  const { snippet: s, marks = [] } = hit, out = [], clean = (t) => t.replace(/\[\[|\]\]|\*\*|==|~~/g, ''); let at = 0;
  for (const [a, b] of marks) { if (a < at) continue; out.push(clean(s.slice(at, a)), html`<mark>${s.slice(a, b)}</mark>`); at = b; }
  return html`${out}${clean(s.slice(at))}`;
}
const Meta = ({ n, sort, place, most = 2 }) => {
  const t = openTodos(n), tags = (n.tags || []).slice(0, most);
  return html`<span class="nt-meta">${n.pinned && html`<i class="is-pin" title="釘選">${draw(PIN)}</i>`}${isSealed(n) && html`<i title="上鎖">${draw(LOCK)}</i>`}<time>${stampOf(n, sort)}</time>${place && homeOf(n) && html`<span>${folderName(n.folderId)}</span>`}${!PLAIN.has(n.type) && typeOf(n.type) !== typeOf() && html`<span>${typeOf(n.type).name}</span>`}${t.all > 0 && html`<span>${t.all - t.left}/${t.all}</span>`}${tags.map((x) => html`<span key=${x}>#${x}</span>`)}</span>`;
};
const Title = ({ n }) => html`<b>${n.color && html`<i class="nt-dot" style=${{ background: n.color }} />`}${n.icon && html`<${Icon} n=${n.icon} />`}<span>${nameOf(n)}</span></b>`;

// 點、右鍵、拖曳的共同手感
function useNote(n, { onOpen, picked, onPick, menuExtra, ids }) {
  const ref = useRef(), now = useRef(n); now.current = n;
  const press = usePress((at) => menu(at, noteMenu(now.current, at, menuExtra), { title: nameOf(now.current) }), (e) => {
    e.preventDefault(); if (justDragged()) return;
    if (picked || e.metaKey || e.ctrlKey || e.shiftKey) onPick(now.current.id, e.shiftKey ? 'range' : 'toggle'); else onOpen(now.current, e);
  });
  useDrag(ref, () => { const l = picked?.has(now.current.id) ? [...picked] : [now.current.id]; return { type: 'object', ids: l, title: l.length > 1 ? `${l.length} 則筆記` : nameOf(now.current), icon: 'file-text' }; });
  return { ref, ...press, href: '#/notes/' + n.id, 'data-id': n.id, draggable: false, 'aria-pressed': picked ? picked.has(n.id) : undefined };
}
const Box = ({ on }) => html`<i class=${cx('nt-ck', on && 'is-on')} aria-hidden="true">${on && draw(TICK)}</i>`;

function Row({ n, hit, on, sort, place, top, ...p }) {
  const bind = useNote(n, p), im = thumbOf(n), is = p.picked?.has(n.id);
  return html`<a class=${cx('nt-row', on && 'is-on', is && 'is-pick')} style=${{ top: top + 'px' }} aria-current=${on ? 'true' : undefined} ...${bind}>${p.picked && html`<${Box} on=${is} />`}<span class="nt-row-tx"><${Title} n=${n} /><small>${hit?.snippet && hit.field !== 'title' ? html`<${Marked} hit=${hit} />` : previewOf(n) || ' '}</small><${Meta} n=${n} sort=${sort} place=${place} /></span>${im && html`<${Img} id=${im} alt="" />`}</a>`;
}

const HEAD = 36;
/** items：[{ head } | { note, hit }]。scrollTo 會把打開的那一則捲進畫面 */
export function NoteList({ items, openId, empty, ...p }) {
  const ref = useRef(), H = isTouch.value ? 86 : 80, [r, set] = useState([0, 24]);
  const tops = useMemo(() => { const a = new Float64Array(items.length + 1); items.forEach((x, i) => { a[i + 1] = a[i] + (x.head ? HEAD : H); }); return a; }, [items, H]);
  const find = (y) => { let lo = 0, hi = items.length; while (lo < hi) { const m = (lo + hi) >> 1; if (tops[m + 1] <= y) lo = m + 1; else hi = m; } return lo; };
  const calc = () => { const el = ref.current; if (!el) return; const a = Math.max(0, find(el.scrollTop) - 5), b = Math.min(items.length, find(el.scrollTop + el.clientHeight) + 6); set((o) => (o[0] === a && o[1] === b ? o : [a, b])); };
  useLayoutEffect(calc, [tops]);
  useEffect(() => { const ro = new ResizeObserver(calc); ro.observe(ref.current); return () => ro.disconnect(); }, [tops]);
  useEffect(() => { const i = items.findIndex((x) => x.id === openId), el = ref.current; if (i < 0 || !el) return; if (tops[i] < el.scrollTop) el.scrollTop = tops[i] - HEAD; else if (tops[i + 1] > el.scrollTop + el.clientHeight) el.scrollTop = tops[i + 1] - el.clientHeight + 8; }, [openId]);
  // 方向鍵換一則
  const key = (e) => { const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!d || e.target.closest('input,textarea')) return; const l = items.filter((x) => x.note), i = l.findIndex((x) => x.id === openId), next = l[Math.max(0, Math.min(l.length - 1, i + d))]; if (next) { e.preventDefault(); p.onOpen(next.note, e); } };
  return html`<div class="nt-list" ref=${ref} onScroll=${calc} onKeyDown=${key} tabindex="-1">${items.length ? html`<div class="nt-list-in" style=${{ height: tops[items.length] + 'px', '--rh': H + 'px' }}>${items.slice(r[0], r[1]).map((x, k) => (x.head ? html`<h3 key=${x.id} style=${{ top: tops[r[0] + k] + 'px' }}>${x.head}</h3>` : html`<${Row} key=${x.id} n=${x.note} hit=${x.hit} on=${x.id === openId} top=${tops[r[0] + k]} ...${p} />`))}</div>` : empty}</div>`;
}

function Card({ n, hit, sort, place, ...p }) {
  const bind = useNote(n, p), im = thumbOf(n), is = p.picked?.has(n.id), text = previewOf(n);
  return html`<a class=${cx('nt-card', n.color && 'has-c', im && 'has-im', is && 'is-pick')} style=${n.color ? { '--nc': n.color } : undefined} ...${bind}>${p.picked && html`<${Box} on=${is} />`}${im && html`<${Img} id=${im} alt="" />`}<b>${n.icon && html`<${Icon} n=${n.icon} />`}<span>${nameOf(n)}</span></b>${hit?.snippet && hit.field !== 'title' ? html`<p><${Marked} hit=${hit} /></p>` : text && html`<p>${text}</p>`}<${Meta} n=${n} sort=${sort} place=${place} most=${1} /></a>`;
}
export function NoteCards({ items, empty, openId: _, ...p }) {
  const [n, mark] = useMore(items.length, 60);
  if (!items.length) return html`<div class="nt-cards-w">${empty}</div>`;
  const out = []; let group = null;
  for (const x of items.slice(0, n)) { if (x.head) { group = { head: x.head, list: [] }; out.push(group); } else { if (!group) out.push(group = { list: [] }); group.list.push(x); } }
  return html`<div class="nt-cards-w">${out.map((g, i) => html`<section key=${g.head || i}>${g.head && html`<h3>${g.head}</h3>`}<div class="nt-cards">${g.list.map((x) => html`<${Card} key=${x.id} n=${x.note} hit=${x.hit} ...${p} />`)}</div></section>`)}${mark}</div>`;
}
