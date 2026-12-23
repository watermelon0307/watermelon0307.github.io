// 樹狀：大事拆成小事，一層一層展開。拖上下換順序、拖左右換層級；鍵盤也做得到。
import { html, useState, useRef, useMemo, useEffect } from '../core/lib.mjs';
import { cx, Btn, Input, toast } from '../core/ui.mjs';
import { shownFields } from './source.mjs';
import { layoutRows, useRows } from './virtual.mjs';
import { viewState, toggleIn } from './parts.mjs';
import { tickOf } from './list.mjs';
import { Meta } from './cell.mjs';
import { parentField, buildTree, rowsOf, under, dropSpot } from './more-tree.mjs';
import { NONE, nameOf, Pick, asOptions, setPanel, tapItem, itemMenu, removeItems, useGrab } from './more-parts.mjs';

setPanel('tree', ({ source, view, opt }) => { const own = source.fields.filter((f) => f.type === 'relation' && f.relation?.many === false && (f.relation.collectionId === source.id || f.relation.kind === source.kind)); return own.length > 1 && html`<${Pick} label="上一層看" value=${parentField(source, view)?.id} options=${asOptions(own)} onChange=${(id) => opt({ parent: id })} />`; });

const STEP = 22, CARET = 'M9 6l6 6-6 6', TICK = 'M5 12.5l4.5 4.5L19 7.5', PLUS = 'M12 5v14M5 12h14';
const Path = ({ d }) => html`<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${d} /></svg>`;

export default function TreeView(p) {
  const { source, view, items, patch, open, selection, readonly, narrow, auto, empty } = p, box = useRef(), body = useRef(), opts = view.opts || {}, folded = useMemo(() => new Set(opts.folded || NONE), [opts.folded]), field = useMemo(() => parentField(source, view), [source.fields, opts.parent]);
  const tree = useMemo(() => buildTree(source, items, field), [items, source, field]), nodes = useMemo(() => rowsOf(tree.roots, folded), [tree, folded]), fields = shownFields(source, view).filter((f) => f.id !== field?.id && f.id !== source.stateField?.id).slice(0, 3), tick = useMemo(() => tickOf(source), [source]);
  const [aim, setAim] = useState(null), [draft, setDraft] = useState(null), rowH = narrow && fields.length ? 56 : 42;
  const lay = useMemo(() => layoutRows({ items: nodes, h: rowH, add: false }), [nodes, rowH]), seen = useRows(auto ? { current: null } : box, lay), rows = auto ? lay.rows.slice(0, 200) : seen;

  /** 換位置：放到 spot 說的那裡 */
  const move = (ids, spot, label) => { if (!field && spot.parent) return; const near = spot.after ? { after: spot.after } : spot.before ? { before: spot.before } : {}; try { source.move(ids, { ...near, label, values: field ? { [field.id]: spot.parent ? [spot.parent] : NONE } : undefined }); } catch (e) { toast(e.message, { tone: 'warn' }); } };
  useGrab(body, {
    disabled: readonly || !!view.sort?.length && !field,
    pick(el, { x }) { const id = el.closest('[data-grab]')?.dataset.grab, node = id && tree.by.get(id); if (!node) return null; const skip = new Set([id, ...under(node)]); return { node, x, rest: nodes.filter((n) => !skip.has(n.id)), all: nodes, ids: [id], label: nameOf(source, node.item) }; },
    move(g, x, y) { const next = spotAt(g, x, y); setAim((o) => (o && o.index === next.index && o.depth === next.depth ? o : next)); },
    cancel: () => setAim(null),
    drop(g, x, y) { setAim(null); const s = spotAt(g, x, y); if (s.parent && folded.has(s.parent)) fold(s.parent); move([g.node.id], s, `移動「${nameOf(source, g.node.item)}」`); }
  });
  /** 指標在哪兩列中間、想放在第幾層 */
  function spotAt(g, x, y) {
    const top = body.current.getBoundingClientRect().top, row = Math.max(0, Math.min(g.all.length, Math.round((y - top) / rowH))), before = g.all.slice(0, row).filter((n) => g.rest.includes(n)).length, want = field ? g.node.depth + Math.round((x - g.x) / STEP) : 0;
    return { ...dropSpot(g.rest, before, want), index: row };
  }
  const fold = (id) => patch({ opts: { ...opts, folded: toggleIn([...folded], id) } }, viewState), sib = (n) => (n.up ? n.up.kids : tree.roots);
  /** 鍵盤和選單用的四種移動 */
  const can = { in: (n) => field && sib(n)[sib(n).indexOf(n) - 1], out: (n) => n.up, up: (n) => sib(n)[sib(n).indexOf(n) - 1], down: (n) => sib(n)[sib(n).indexOf(n) + 1] };
  const go = { in: (n) => { const to = can.in(n); if (to) { if (folded.has(to.id)) fold(to.id); move([n.id], { parent: to.id, after: to.kids.at(-1)?.id }, '往內一層'); } }, out: (n) => n.up && move([n.id], { parent: n.up.up?.id || null, after: n.up.id }, '往外一層'), up: (n) => can.up(n) && move([n.id], { parent: n.up?.id || null, before: can.up(n).id }, '往上移'), down: (n) => can.down(n) && move([n.id], { parent: n.up?.id || null, after: can.down(n).id }, '往下移') };
  const focus = (id) => requestAnimationFrame(() => body.current?.querySelector(`[data-row="${id}"]`)?.focus());
  const keys = (n, i) => (e) => {
    const k = e.key; if (e.altKey && !readonly) { const act = { ArrowRight: 'in', ArrowLeft: 'out', ArrowUp: 'up', ArrowDown: 'down' }[k]; if (act) { e.preventDefault(); go[act](n); focus(n.id); } return; }
    const to = k === 'ArrowDown' ? nodes[i + 1] : k === 'ArrowUp' ? nodes[i - 1] : k === 'ArrowLeft' && (folded.has(n.id) || !n.kids.length) ? n.up : k === 'ArrowRight' && n.kids.length && !folded.has(n.id) ? n.kids[0] : null;
    if (to) { e.preventDefault(); focus(to.id); } else if ((k === 'ArrowLeft' || k === 'ArrowRight') && n.kids.length) { e.preventDefault(); fold(n.id); } else if ((k === 'Delete' || k === 'Backspace') && !readonly) { e.preventDefault(); removeItems(source, [n.id]); }
  };
  const menuOf = (e, n) => itemMenu(e, p, n.item, readonly ? NONE : [field && { label: '加一個小項', icon: 'corner-down-right', run: () => startUnder(n) }, can.in(n) && { label: '往內一層', icon: 'indent-increase', run: () => go.in(n) }, can.out(n) && { label: '往外一層', icon: 'indent-decrease', run: () => go.out(n) }, can.up(n) && { label: '往上移', icon: 'arrow-up', run: () => go.up(n) }, can.down(n) && { label: '往下移', icon: 'arrow-down', run: () => go.down(n) }]);
  const startUnder = (n) => { if (folded.has(n.id)) fold(n.id); setDraft({ parent: n.id, depth: n.depth + 1, after: [...under(n)].at(-1) || n.id }); };
  const save = (title) => { const t = title.trim(); if (!t) { setDraft(null); return; } const o = p.create({ title: t, ...(draft.parent && field ? { [field.id]: [draft.parent] } : null) }); if (o) setDraft({ ...draft, after: draft.parent ? o.id : null, key: o.id }); else setDraft(null); };

  if (!items.length && !draft) return empty;
  const ed = draft && html`<${Draft} key=${draft.key || 'new'} depth=${draft.depth} onSave=${save} onClose=${() => setDraft(null)} />`, shift = draft?.after ? nodes.findIndex((n) => n.id === draft.after) + 1 : -1, gap = shift > 0 ? 44 : 0;
  return html`<div class=${cx('mv-tr', auto && 'is-auto')} ref=${box}>${!field && source.addField && !readonly && html`<div class="mv-note"><span>要分層的話，需要一個記「屬於哪一筆」的欄位。</span><${Btn} size="s" icon="plus" onClick=${() => source.addField({ type: 'relation', name: '上一層', relation: { collectionId: source.id, many: false } })}>加上</${Btn}></div>`}
    <div class="mv-tr-b" ref=${body} role="tree" aria-label=${source.name} style=${{ height: lay.total + gap + 'px' }}>${rows.map((r) => { const n = r.item, i = r.i, y = r.y + (shift > 0 && i >= shift ? gap : 0); return html`<${Row} key=${n.id} n=${n} y=${y} h=${rowH} p=${p} tick=${tick} fields=${fields} shut=${folded.has(n.id)} fold=${fold} onKeyDown=${keys(n, i)} onMenu=${(e) => menuOf(e, n)} onPlus=${field && !readonly ? () => startUnder(n) : null} on=${selection.has(n.id)} narrow=${narrow} />`; })}
      ${aim && html`<i class="mv-tr-d" style=${{ top: aim.index * rowH - 1 + 'px', left: 10 + aim.depth * STEP + 'px' }} />`}${shift > 0 && html`<div class="mv-tr-n" style=${{ top: shift * rowH + 'px' }}>${ed}</div>`}</div>
    ${draft && shift <= 0 ? ed : !readonly && source.create && html`<button type="button" class="vw-li is-add mv-tr-a" onClick=${() => setDraft({ parent: null, depth: 0 })}><${Path} d=${PLUS} /><span>新增一筆</span></button>`}</div>`;
}

function Row({ n, y, h, p, tick, fields, shut, fold, onKeyDown, onMenu, onPlus, on, narrow }) {
  const { source } = p, done = tick?.on(n.item), leaves = n.kids.length ? count(n, source.done) : null;
  return html`<div class=${cx('mv-tr-r', on && 'is-on', done && 'is-done')} role="treeitem" aria-level=${n.depth + 1} aria-expanded=${n.kids.length ? !shut : undefined} data-grab=${n.id} style=${{ top: y + 'px', height: h + 'px', paddingLeft: 4 + n.depth * STEP + 'px' }}>${Array.from({ length: n.depth }, (_, i) => html`<i class="mv-tr-l" key=${i} style=${{ left: 19 + i * STEP + 'px' }} />`)}
    <button type="button" class=${cx('mv-ca-b', !n.kids.length && 'is-leaf')} tabindex="-1" aria-label=${shut ? '展開' : '收起來'} onClick=${() => n.kids.length && fold(n.id)}>${n.kids.length ? html`<span class=${cx('mv-ca', !shut && 'is-open')}><${Path} d=${CARET} /></span>` : html`<i />`}</button>${tick && html`<button type="button" role="checkbox" tabindex="-1" aria-checked=${done} aria-label=${done ? '取消完成' : '完成'} class=${cx('mv-tk', done && 'is-on')} disabled=${p.readonly} onClick=${() => tick.set(n.item, !done)}>${done && html`<${Path} d=${TICK} />`}</button>`}
    <button type="button" class="mv-tr-t" data-row=${n.id} onClick=${tapItem(p, n.item)} onContextMenu=${onMenu} onKeyDown=${onKeyDown}><b>${nameOf(source, n.item)}</b>${leaves && leaves.all > 0 && html`<small>${source.stateField ? `${leaves.done}/${leaves.all}` : leaves.all}</small>`}${fields.length > 0 && html`<span class="mv-ir-m"><${Meta} source=${source} item=${n.item} fields=${fields} /></span>`}</button>${onPlus && !narrow && html`<button type="button" class="mv-tr-p" tabindex="-1" aria-label="加一個小項" onClick=${onPlus}><${Path} d=${PLUS} /></button>`}</div>`;
}
function count(n, done) { let all = 0, ok = 0; (function go(x) { for (const k of x.kids) if (k.kids.length) go(k); else { all++; if (done(k.item)) ok++; } })(n); return { all, done: ok }; }
/** 打完按 Enter 接著打下一個，空的時候按 Enter 或 Esc 就結束 */
function Draft({ depth, onSave, onClose }) {
  const [v, set] = useState(''), ref = useRef(), sent = useRef(false); useEffect(() => { ref.current?.focus(); ref.current?.scrollIntoView({ block: 'nearest' }); }, []);
  const end = (save) => { if (sent.current) return; sent.current = true; if (save && v.trim()) onSave(v); else onClose(); };             // 收掉輸入框時瀏覽器還會送一次離開，不能存兩次
  return html`<div class="mv-tr-i" style=${{ paddingLeft: 30 + depth * STEP + 'px' }}><${Input} inputRef=${ref} value=${v} onInput=${set} placeholder="輸入名稱，按 Enter 接著打" aria-label="名稱" onKeyDown=${(e) => { if (e.isComposing) return; if (e.key === 'Enter') { e.preventDefault(); end(true); } else if (e.key === 'Escape') { e.stopPropagation(); end(false); } }} onBlur=${() => end(true)} /></div>`;
}
