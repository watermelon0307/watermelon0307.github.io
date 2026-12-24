// 輸入：連動選單、時間區間、排名、評分表、分配比例、兩軸選點、一次填很多筆
import { html, useEffect, useRef, useState } from '../../../core/lib.mjs';
import { Icon, Btn, IconBtn, Area, Select, Slider, TimeField, cx, loadCSS, moveIn, toast, useSort } from '../../../core/ui.mjs';
import { fmtDuration, mins, minsToTime } from '../../../core/time.mjs';
import { isEmpty, isReadonly } from '../../../views/fields.mjs';
import { list } from '../../spec.mjs';
import { fieldOf, toValues } from '../../scope.mjs';
import { bare, name, optionsOf } from '../input.mjs';
import { useBusy } from '../basic.mjs';
import { num, splitList, words } from '../parts.mjs';
import { lim, readTree } from './chance.mjs';

export const css = loadCSS(new URL('./fields.css', import.meta.url).href);
const textual = (f) => !f || ['text', 'longtext'].includes(f.type), numeric = (f) => ['number', 'currency', 'percent', 'rating', 'progress', 'duration', 'vote'].includes(f?.type);

// ---------- 連動選單 ----------
const JOIN = ' / ';
function Cascade(v) {
  const { p, value, set } = v, tree = readTree(p.tree), names = splitList(p.labels), last = p.save === 'last';
  // 只存最後一層時，要自己找回上面幾層
  const trail = (l, want, path = []) => { for (const x of l) { const here = [...path, x.name]; if (x.name === want) return here; const deep = trail(x.kids, want, here); if (deep) return deep; } return null; };
  const [open, setOpen] = useState(null), saved = !value ? [] : last ? trail(tree, words(value)) || [] : words(value).split(JOIN), path = open || saved, levels = []; let l = tree; for (let i = 0; l?.length && i < 6; i++) { levels.push(l); l = l.find((x) => x.name === path[i])?.kids; } useEffect(() => setOpen(null), [value]);
  const pick = (i, x) => { const next = [...path.slice(0, i), x], full = !levels[i].find((y) => y.name === x)?.kids.length; if (!x) { setOpen(path.slice(0, i)); return set(null); } if (full) { setOpen(null); set(last ? x : next.join(JOIN)); } else { setOpen(next); if (value) set(null); } };
  return bare(v, html`<div class="gk-cas" role="group" aria-label=${name(v)}>${levels.map((x, i) => html`<${Select} key=${i} value=${path[i] || ''} options=${[{ v: '', label: names[i] ? `選${names[i]}` : '選一個' }, ...x.map((y) => ({ v: y.name, label: y.name }))]} label=${names[i] || `第 ${i + 1} 層`} onChange=${(y) => pick(i, y)} />`)}</div>`);
}

// ---------- 時間區間 ----------
const lengthOf = (a, b) => (mins(b) - mins(a) + 1440) % 1440 || 1440;
/** 存進欄位的樣子：時長欄位存分鐘、文字欄位存一句、其他存開始、結束、分鐘 */
const spanOut = (f, a, b) => (numeric(f) ? lengthOf(a, b) : f && textual(f) ? `${a}–${b}` : { start: a, end: b, minutes: lengthOf(a, b) });
const spanIn = (x) => { if (x && typeof x === 'object') return [x.start || '', x.end || '']; const m = /(\d{1,2}:\d{2})\s*[–—~～-]\s*(\d{1,2}:\d{2})/.exec(x || ''); return m ? [m[1].padStart(5, '0'), m[2].padStart(5, '0')] : ['', '']; };
function TimeRange(v) {
  const { p, value, set, field } = v, [half, setHalf] = useState(null), [a, b] = half || spanIn(value), quick = splitList(p.quick).map(Number).filter((n) => n > 0), put = (x, y) => { if (x && y) { setHalf(null); set(spanOut(field, x, y)); } else { setHalf([x || '', y || '']); if (value) set(null); } };
  return bare(v, html`<div class="gk-span"><div class="gk-two"><${TimeField} value=${a || null} placeholder="開始" label="開始" onChange=${(x) => put(x, b)} /><i>到</i><${TimeField} value=${b || null} placeholder="結束" label="結束" onChange=${(x) => put(a, x)} /></div>${quick.length > 0 && html`<div class="gk-span-q" role="group" aria-label="直接選多久">${quick.map((n) => html`<button type="button" key=${n} disabled=${!a} aria-pressed=${!!a && !!b && lengthOf(a, b) === n} class=${a && b && lengthOf(a, b) === n ? 'is-on' : ''} onClick=${() => put(a, minsToTime((mins(a) + n) % 1440))}>${fmtDuration(n)}</button>`)}</div>`}<small class="gk-dim" role="status">${a && b ? `一共 ${fmtDuration(lengthOf(a, b))}${mins(b) <= mins(a) ? '，到隔天' : ''}` : a ? '再選結束的時間' : '先選開始的時間'}</small></div>`);
}

// ---------- 排名 ----------
function RankOrder(v) {
  const { p, value, set, field, design } = v, all = optionsOf(p, field).map((o) => o.v), saved = list(typeof value === 'string' ? splitList(value) : value).filter((x) => all.includes(x)), order = [...saved, ...all.filter((x) => !saved.includes(x))], box = useRef(), put = (l) => set(textual(field) && field ? l.join('、') : l), step = (i, d) => { const next = moveIn(order, order[i], i + d); put(next); requestAnimationFrame(() => box.current?.querySelectorAll('li')[i + d]?.querySelector('.gk-ord-h')?.focus()); };
  useSort(box, { disabled: design, handle: '.gk-ord-h', onSort: ({ id, index }) => put(moveIn(order, id, index)) });
  const key = (i) => (e) => { const d = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (!d || !order[i + d]) return; e.preventDefault(); step(i, d); };
  return bare(v, html`<ol class="gk-ord" ref=${box} data-list="order" aria-label=${name(v)}>${order.map((x, i) => html`<li key=${x} data-id=${x}><b class="num">${i + 1}</b><span>${x}</span><button type="button" class="gk-ord-h" aria-label=${`${x}，第 ${i + 1} 名，按上下鍵移動`} onKeyDown=${key(i)}><${Icon} n="grip-vertical" /></button></li>`)}</ol>`);
}

// ---------- 評分表 ----------
/** 「內容 40」→ { name:'內容', max:40 } */
export const readRubric = (text) => String(text || '').split('\n').map((s) => s.trim()).filter(Boolean).map((s) => { const m = /^(.*?)[\s:：]+(\d+(?:\.\d+)?)\s*分?$/.exec(s); return m ? { name: m[1], max: +m[2] } : { name: s, max: 10 }; });
function Rubric(v) {
  const { p, value, set, field, fire } = v, rows = readRubric(p.rows), levels = lim(Math.round(+p.levels || 5), 2, 10), names = splitList(p.names), given = value && typeof value === 'object' ? value : {}, [own, setOwn] = useState({}), marks = { ...own, ...given.marks }, note = given.note || '', most = rows.reduce((a, r) => a + r.max, 0), points = (r, m) => (m ? (r.max * m) / levels : 0), sum = (m) => Math.round(rows.reduce((a, r) => a + points(r, m[r.name]), 0) * 10) / 10, total = sum(marks);
  const put = (next, text = note) => { setOwn(next); set(numeric(field) ? sum(next) : { total: sum(next), max: most, marks: next, note: text }); if (rows.every((r) => next[r.name]) && !rows.every((r) => marks[r.name])) fire('done', { value: sum(next), max: most }); };
  return bare(v, html`<div class="gk-rub" role="group" aria-label=${name(v)}>${rows.map((r) => html`<div key=${r.name} role="radiogroup" aria-label=${r.name}><header><span>${r.name}</span><small class="num">${marks[r.name] ? num(Math.round(points(r, marks[r.name]) * 10) / 10) : '—'}／${r.max}</small></header><div class="gk-rub-l">${Array.from({ length: levels }, (_, i) => html`<button type="button" key=${i} role="radio" aria-checked=${marks[r.name] === i + 1} aria-label=${names[i] || `${i + 1} 級`} title=${names[i]} class=${i < (marks[r.name] || 0) ? 'is-on' : ''} onClick=${() => put({ ...marks, [r.name]: marks[r.name] === i + 1 ? 0 : i + 1 })}>${names.length === levels ? names[i] : i + 1}</button>`)}</div></div>`)}
    ${p.note && !numeric(field) && html`<${Area} value=${note} rows=${2} placeholder="寫幾句評語" aria-label="評語" onInput=${(t) => put(marks, t)} />`}<footer role="status"><span>總分</span><b class="num">${num(total)}</b><small>／${most}</small></footer></div>`);
}

// ---------- 分配比例 ----------
function Allocate(v) {
  const { p, value, set, field } = v, items = optionsOf(p, field).map((o) => o.v), full = Math.max(1, +p.total || 100), step = Math.max(1, +p.step || 5), unit = words(p.unit), now = value && typeof value === 'object' && !Array.isArray(value) ? value : {}, used = items.reduce((a, x) => a + (+now[x] || 0), 0), left = Math.round((full - used) * 100) / 100;
  const put = (x, n) => set({ ...Object.fromEntries(items.map((y) => [y, +now[y] || 0])), [x]: Math.min(n, (+now[x] || 0) + left) }), even = () => { const each = Math.floor(full / items.length / step) * step; set(Object.fromEntries(items.map((x, i) => [x, i ? each : full - each * (items.length - 1)]))); };
  return bare(v, html`<div class="gk-alo" role="group" aria-label=${name(v)}><div class="gk-alo-b" aria-hidden="true">${items.map((x, i) => html`<i key=${x} class=${'t-' + ['cheese', 'sea', 'matcha', 'strawberry', 'taro', 'caramel', 'cocoa'][i % 7]} style=${{ width: `${((+now[x] || 0) / full) * 100}%` }} />`)}</div>${items.map((x, i) => html`<div key=${x}><span><i class=${'t-' + ['cheese', 'sea', 'matcha', 'strawberry', 'taro', 'caramel', 'cocoa'][i % 7]} />${x}</span><${Slider} value=${+now[x] || 0} min=${0} max=${full} step=${step} label=${x} format=${(n) => n + unit} onChange=${(n) => put(x, n)} /></div>`)}<footer><small role="status">${left > 0 ? `還有 ${num(left)}${unit} 沒分` : '剛好分完'}</small><button type="button" class="gk-quiet" onClick=${even}>平均分</button></footer></div>`);
}

// ---------- 兩軸選點 ----------
function Pad(v) {
  const { p, value, set, design } = v, [xl, xr] = splitList(p.x), [yt, yb] = splitList(p.y), at = value && typeof value === 'object' && value.x !== undefined ? value : null, box = useRef(), put = (x, y) => set({ x: Math.round(lim(x, -100, 100)), y: Math.round(lim(y, -100, 100)) }), from = (e) => { const r = box.current.getBoundingClientRect(); put(((e.clientX - r.left) / r.width) * 200 - 100, 100 - ((e.clientY - r.top) / r.height) * 200); };
  const key = (e) => { const d = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, 5], ArrowDown: [0, -5] }[e.key]; if (!d) return; e.preventDefault(); put((at?.x || 0) + d[0], (at?.y || 0) + d[1]); }, say = at ? `${at.x >= 0 ? xr : xl} ${Math.abs(at.x)}，${at.y >= 0 ? yt : yb} ${Math.abs(at.y)}` : '還沒選';
  return bare(v, html`<div class="gk-xy"><span>${yt}</span><div class="gk-xy-m"><span>${xl}</span><div ref=${box} role="slider" tabindex="0" aria-label=${name(v)} aria-valuemin="-100" aria-valuemax="100" aria-valuenow=${at?.x || 0} aria-valuetext=${say} onKeyDown=${key} onPointerDown=${(e) => { if (design) return; e.currentTarget.setPointerCapture(e.pointerId); from(e); }} onPointerMove=${(e) => { if (e.buttons && !design) from(e); }}>${at && html`<i style=${{ left: `${(at.x + 100) / 2}%`, top: `${(100 - at.y) / 2}%` }} />`}</div><span>${xr}</span></div><span>${yb}</span><small class="gk-dim" role="status">${say}</small></div>`);
}

// ---------- 一次填很多筆 ----------
const KIND = { number: 'number', currency: 'number', percent: 'number', rating: 'number', progress: 'number', duration: 'number', date: 'date', time: 'time', check: 'check', select: 'select', status: 'select' };
const filled = (r) => Object.values(r).some((x) => x !== '' && x !== null && x !== undefined && x !== false);
function RowsInput(v) {
  const { p, rt, value, set, fire, design } = v, source = p.table ? rt.table(p.table) : null, want = list(p.fields), cols = source ? (want.length ? want.map((id) => fieldOf(source, id)) : source.fields.filter((f) => f.main || KIND[f.type] || ['text', 'tags'].includes(f.type)).slice(0, 5)).filter((f) => f && !isReadonly(f)).map((f) => ({ id: f.main ? 'title' : f.id, name: f.name, kind: KIND[f.type] || 'text', options: f.options })) : splitList(p.cols).map((x) => ({ id: x, name: x, kind: 'text' })), blank = () => Object.fromEntries(cols.map((c) => [c.id, ''])), first = Math.max(1, Math.min(20, +p.rows || 3));
  const [own, setOwn] = useState(() => Array.from({ length: first }, blank)), [bad, setBad] = useState(null), [busy, run] = useBusy(), box = useRef(), kept = !source && Array.isArray(value) ? value.map((r) => ({ ...blank(), ...r })) : null, rows = source ? own : kept ? [...kept, ...(filled(kept.at(-1) || { x: 1 }) ? [blank()] : [])] : own;
  // 最後一列有字就自動多一列
  const save = (l) => { const next = l.length && !filled(l.at(-1)) ? l : [...l, blank()]; setOwn(next); setBad(null); if (!source) set(next.filter(filled)); }, put = (i, id, x) => save(rows.map((r, k) => (k === i ? { ...r, [id]: x } : r)));
  const cell = (i, c) => box.current?.querySelector(`[data-cell="${i}-${c}"]`), key = (i, c) => (e) => { if (e.isComposing) return; const to = { Enter: [i + 1, c], ArrowDown: [i + 1, c], ArrowUp: [i - 1, c] }[e.key]; if (!to || e.target.tagName === 'SELECT') return; const el = cell(...to); if (el) { e.preventDefault(); el.focus(); el.select?.(); } };
  // 從試算表複製一整塊貼進來，就照格子填
  const paste = (i, c) => (e) => { const text = e.clipboardData?.getData('text/plain') || ''; if (!/[\t\n]/.test(text.trim()) || design) return; e.preventDefault(); const grid = text.replace(/\r/g, '').replace(/\n$/, '').split('\n').map((l) => l.split('\t')), next = [...rows]; grid.forEach((line, k) => { next[i + k] = { ...(next[i + k] || blank()) }; line.forEach((x, j) => { const col = cols[c + j]; if (col) next[i + k][col.id] = col.kind === 'check' ? /^(是|v|x|1|true|✓)$/i.test(x.trim()) : x.trim(); }); }); save(next); };
  const send = () => run(async () => {
    if (design) return; const l = rows.map((r, i) => [r, i]).filter(([r]) => filled(r)); if (!l.length) return setBad({ i: -1, text: '先填一筆' }); if (!source) return fire('done', { value: l.length, rows: l.map(([r]) => r) });
    const ready = []; for (const [r, i] of l) { try { if (cols.some((c) => c.id === 'title') && isEmpty(r.title)) throw new Error(`先寫${cols.find((c) => c.id === 'title').name}`); ready.push(toValues(source, Object.fromEntries(Object.entries(r).filter(([, x]) => x !== '')))); } catch (e) { setBad({ i, text: `第 ${i + 1} 列：${e.message}` }); return cell(i, 0)?.focus(); } }
    try { for (const r of ready) source.create(r, { strict: true }); } catch (e) { return setBad({ i: -1, text: e.message }); } setOwn(Array.from({ length: first }, blank)); setBad(null); toast(`加好了，一共 ${ready.length} 筆`, { icon: 'check' }); fire('done', { value: ready.length });
  });
  if (!cols.length) return html`<p class="gk-none"><${Icon} n="table-2" /><span>選一張資料表，或寫下有哪些欄位</span></p>`; const count = rows.filter(filled).length, draw = (r, i, c, k) => { const x = r[c.id], more = { 'data-cell': `${i}-${k}`, 'aria-label': `第 ${i + 1} 列${c.name}`, disabled: design, onKeyDown: key(i, k) }; return c.kind === 'select' ? html`<select ...${more} value=${x} onChange=${(e) => put(i, c.id, e.target.value)}><option value=""></option>${c.options?.map((o) => html`<option key=${o.id} value=${o.name}>${o.name}</option>`)}</select>` : c.kind === 'check' ? html`<input type="checkbox" ...${more} checked=${!!x} onChange=${(e) => put(i, c.id, e.target.checked)} />` : html`<input type=${['date', 'time'].includes(c.kind) ? c.kind : 'text'} inputmode=${c.kind === 'number' ? 'decimal' : undefined} class=${c.kind === 'number' ? 'num' : undefined} autocomplete="off" ...${more} value=${x ?? ''} onPaste=${paste(i, k)} onInput=${(e) => put(i, c.id, e.target.value)} />`; };
  return bare(v, html`<div class="gk-rin" ref=${box}><div class="gk-rin-t"><table><thead><tr>${cols.map((c) => html`<th key=${c.id} scope="col">${c.name}</th>`)}<td /></tr></thead><tbody>${rows.map((r, i) => html`<tr key=${i} class=${bad?.i === i ? 'is-bad' : ''}>${cols.map((c, k) => html`<td key=${c.id} class=${'is-' + c.kind}>${draw(r, i, c, k)}</td>`)}<td class="x">${(filled(r) || rows.length > first) && html`<${IconBtn} n="x" size="s" label=${`拿掉第 ${i + 1} 列`} onClick=${() => { const l = rows.filter((_, k) => k !== i); setOwn(l.length ? l : [blank()]); if (!source) set(l.filter(filled)); }} />`}</td></tr>`)}</tbody></table></div><footer><small role=${bad ? 'alert' : 'status'} class=${bad ? 'is-bad' : ''}>${bad?.text || (count ? `填了 ${count} 筆` : '可以從試算表整塊貼上')}</small>${(source || v.on('done')) && html`<${Btn} icon="plus" busy=${busy} disabled=${!count} onClick=${send}>${words(p.action) || '全部加入'}</${Btn}>`}</footer></div>`);
}
export default { cascade: Cascade, timerange: TimeRange, rankorder: RankOrder, rubric: Rubric, allocate: Allocate, xypad: Pad, rowsinput: RowsInput };
