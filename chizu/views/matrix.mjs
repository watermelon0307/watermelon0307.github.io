// 四象限：重要在上、緊急在左，一眼看出先做哪件。拖到別格就改掉那兩件事。手機放不下四格清單，改成上面四格切換、下面看那一格。
import { html, useState, useRef, useMemo } from '../core/lib.mjs';
import { cx, IconBtn, Btn, Empty, Select, Field, Chip, Stepper, toast, useMore } from '../core/ui.mjs';
import { store } from '../core/store.mjs';
import { shownFields } from './source.mjs';
import { tickOf } from './list.mjs';
import { toggleIn } from './parts.mjs';
import { QUADS, AXIS_TYPES, axisOf, taskAxes, taskPatch, quadOf, guessAxes, yesOptions } from './more-quad.mjs';
import { ItemRow, Pick, asOptions, setPanel, useGrab, nameOf } from './more-parts.mjs';

const usable = (source) => source.fields.filter((f) => AXIS_TYPES.includes(f.type) && !f.hidden);
/** 兩條軸現在怎麼算；待辦不用設定就能用，其他資料要有兩個欄位 */
function axesOf(source, view, today) {
  const { y, x } = view.opts || {}, guess = guessAxes(source); if (source.kind === 'task' && !y && !x) return taskAxes(today);
  const task = source.kind === 'task' && taskAxes(today), get = (conf, id, side) => axisOf(source, conf || (id && { field: id }), today) || (task ? { ...task[side], own: true } : null), ay = get(y, guess.y, 'y'), ax = get(x, guess.x, 'x');
  return ay && ax ? { x: ax, y: ay } : null;
}
const labels = (axes) => (axes.task ? QUADS : QUADS.map((q) => ({ ...q, name: `${side(axes.y, q.id[0], '重要')}・${side(axes.x, q.id[1], '緊急')}`, sub: '', none: '' })));
const side = (a, on, word) => (a.own ? (on === '1' ? word : `不${word}`) : on === '1' ? a.hi : a.lo);

setPanel('matrix', ({ source, view, opt }) => {
  const one = (key, label, none) => { const conf = view.opts?.[key], f = conf?.field && source.field(conf.field); return html`<${Pick} label=${label} value=${conf?.field} none=${none} options=${asOptions(usable(source))} onChange=${(id) => opt({ [key]: id ? { field: id } : null })} />${f?.options && html`<div class="mv-yes"><small>這些算${key === 'y' ? '重要' : '緊急'}</small><div>${f.options.map((o) => { const yes = yesOptions(f, conf.yes); return html`<${Chip} key=${o.id} on=${yes.includes(o.id)} onClick=${() => { const next = toggleIn(yes, o.id); if (next.length && next.length < f.options.length) opt({ [key]: { ...conf, yes: next } }); }}>${o.name}</${Chip}>`; })}</div></div>`}${f && f.type === 'date' && html`<${Field} label="幾天內算緊急" row><${Stepper} value=${conf.days ?? 2} min=${0} max=${60} unit="天" onChange=${(days) => opt({ [key]: { ...conf, days } })} /></${Field}>`}`; }, auto = source.kind === 'task' ? '自動判斷' : '選欄位';
  return html`${one('y', '重要看', auto)}${one('x', '緊急看', auto)}`;
});

export default function MatrixView(p) {
  const { source, view, items, patch, create, open, selection, readonly, narrow, auto, today } = p, root = useRef(), [over, setOver] = useState(null), [at, setAt] = useState('11');
  const axes = useMemo(() => axesOf(source, view, today), [source, view.opts?.x, view.opts?.y, today]), quads = axes && labels(axes), by = useMemo(() => axes && Object.fromEntries(QUADS.map((q) => [q.id, items.filter((o) => quadOf(axes, o) === q.id)])), [items, axes]);
  const tick = useMemo(() => tickOf(source), [source]), fields = shownFields(source, view).slice(0, 3);
  const put = (ids, quad) => place(source, axes, ids.map((id) => source.item(id)).filter((o) => o && quadOf(axes, o) !== quad), quad, quads.find((q) => q.id === quad).name);
  useGrab(root, {
    disabled: readonly || !axes,
    pick(el) { const id = el.closest('[data-grab]')?.dataset.grab, item = id && source.item(id); return item && { item, ids: selection.has(id) ? [...selection] : [id], label: nameOf(source, item) }; },
    move: (g, x, y) => setOver(quadUnder(x, y)), cancel: () => setOver(null), drop(g, x, y) { setOver(null); const to = quadUnder(x, y); if (to) put(g.ids, to); }
  });
  if (!axes) return html`<${NeedAxes} source=${source} view=${view} patch=${patch} />`;
  const add = readonly || !source.create ? null : (quad) => { const made = store.tx('新增', () => { const o = create(startValues(axes, quad)); if (o && axes.task) store.update(o.id, taskPatch(o, quad)); return o; }); if (made) open(source.item(made.id) || made); };
  const step = (id, e) => { const d = { ArrowLeft: [1, '1'], ArrowRight: [1, '0'], ArrowUp: [0, '1'], ArrowDown: [0, '0'] }[e.key]; if (!d || !e.altKey || readonly) return; const o = source.item(id), now = quadOf(axes, o), next = d[0] ? now[0] + d[1] : d[1] + now[1]; e.preventDefault(); if (next !== now) put([id], next); };
  const cell = (q) => html`<${Cell} key=${q.id} q=${q} list=${by[q.id]} p=${p} tick=${tick} fields=${fields} over=${over === q.id} add=${add} move=${(id, to) => put([id], to)} quads=${quads} step=${step} />`;
  if (!narrow) return html`<div class=${cx('mv-mx', auto && 'is-auto')} ref=${root}>${quads.map(cell)}</div>`;
  return html`<div class=${cx('mv-mx-n', auto && 'is-auto')} ref=${root}><div class="mv-mx-p" role="tablist" aria-label="四象限">${quads.map((q) => html`<button type="button" role="tab" key=${q.id} data-quad=${q.id} aria-selected=${at === q.id} class=${cx(at === q.id && 'is-on', over === q.id && 'is-over')} onClick=${() => setAt(q.id)}><span><b>${q.name}</b><em>${by[q.id].length}</em></span><small>${q.sub}</small></button>`)}</div>${cell(quads.find((q) => q.id === at))}</div>`;
}
const quadUnder = (x, y) => document.elementsFromPoint(x, y).find((el) => el.dataset?.quad)?.dataset.quad || null;
const startValues = (axes, quad) => { const out = {}; if (!axes.task) for (const [a, on] of [[axes.y, quad[0] === '1'], [axes.x, quad[1] === '1']]) { const v = a.value?.(on); if (a.field && v !== undefined) out[a.field.id] = v; } return out; };

function Cell({ q, list, p, tick, fields, over, add, move, quads, step }) {
  const [n, more] = useMore(list.length, 40);
  return html`<section class=${cx('mv-q', over && 'is-over')} data-quad=${q.id}><header><i class=${'mv-dot t-' + q.color} /><h3>${q.name}</h3>${q.sub && html`<small>${q.sub}</small>`}<span class="sp" />${list.length > 0 && html`<em>${list.length}</em>`}${add && html`<${IconBtn} n="plus" size="s" label=${`在「${q.name}」新增`} onClick=${() => add(q.id)} />`}</header>
    <div class="mv-irs">${list.slice(0, n).map((o) => html`<div key=${o.id} onKeyDown=${(e) => step(o.id, e)}><${ItemRow} p=${p} item=${o} tick=${tick} fields=${fields} extra=${() => (p.readonly ? [] : quads.filter((x) => x.id !== q.id).map((x) => ({ label: `移到「${x.name}」`, icon: 'arrow-right', run: () => move(o.id, x.id) })))} /></div>`)}${n < list.length && html`<i ref=${more} />`}${!list.length && q.none && html`<p class="vw-hint">${q.none}</p>`}</div></section>`;
}

/** 改成那一格的樣子。日期、算出來的數字不能用拖的改，直說原因 */
function place(source, axes, items, quad, name) {
  if (!items.length) return; const label = `放到「${name}」`;
  if (axes.task) { store.tx(label, () => items.forEach((o) => store.update(o.id, taskPatch(o, quad)))); toast(label, { undo: true }); return; }
  const list = [], stuck = [], mine = []; for (const o of items) for (const [a, on, key] of [[axes.y, quad[0] === '1', 'important'], [axes.x, quad[1] === '1', 'urgent']]) { if (a.yes(o) === on) continue; if (a.own) { mine.push([o, key, on]); continue; } const v = a.value(on, o); if (v === undefined) stuck.push(a.why); else list.push({ id: o.id, field: a.field.id, value: v }); }
  if (list.length || mine.length) try { store.tx(label, () => { if (list.length) source.setMany(list); for (const [o, key, on] of mine) store.update(o.id, (x) => ({ matrix: { ...x.matrix, [key]: on } })); }); } catch (e) { toast(e.message, { tone: 'warn' }); return; }
  if (stuck.length) toast(stuck[0], { tone: 'warn' }); else toast(label, { undo: true });
}
/** 資料庫還沒有能分的欄位：選兩個，或一次加兩個勾選欄 */
function NeedAxes({ source, view, patch }) {
  const list = usable(source), conf = view.opts || {}, set = (key, id) => patch({ opts: { ...conf, [key]: { field: id } } }), make = () => store.tx('加上重要與緊急', () => { const y = source.addField({ type: 'check', name: '重要' }), x = source.addField({ type: 'check', name: '緊急' }); patch({ opts: { ...conf, y: { field: y.id }, x: { field: x.id } } }); });
  const guess = guessAxes(source), pick = (key, label) => html`<${Select} label=${label} placeholder=${label} value=${conf[key]?.field || guess[key] || ''} options=${asOptions(list)} onChange=${(id) => set(key, id)} />`;
  return html`<${Empty} icon="grid-2x2" title="四象限要靠兩個欄位" text=${list.length ? '一個看重不重要，一個看急不急。' : '一個看重不重要，一個看急不急，這裡還沒有。'} action=${html`<div class="vw-need">${list.length > 1 && html`${pick('y', '重要看哪一欄')}${pick('x', '緊急看哪一欄')}`}${source.addField && html`<${Btn} icon="plus" onClick=${make}>加上「重要」和「緊急」</${Btn}>`}</div>`} />`;
}
