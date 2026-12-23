// 「表格」：十萬列也只畫看得到的幾十列，捲到哪裡才跟背景拿哪裡。
import { html, useRef, useState, useEffect, useLayoutEffect, useMemo } from '../../core/lib.mjs';
import { Seg, cx } from '../../core/ui.mjs';
import { show } from './engine/frame.mjs';
import { TypeIcon, num } from './parts.mjs';
import { openColumn } from './columns.mjs';
import { PAGE } from './client.mjs';

const ROW = 36, MAXH = 8e6;                                                       // 瀏覽器的捲動高度有上限，太多列時按比例換算
const wide = (s) => [...String(s)].reduce((a, ch) => a + (ch.charCodeAt(0) > 0x2e7f ? 14.5 : 8.8), 0);
const widthOf = (c, facts) => Math.round(Math.min(280, Math.max(76, 52 + wide(c.name), 30 + Math.max(0, ...(facts?.top || []).slice(0, 5).map((x) => wide(show(x.v, c))), ...(c.type === 'number' ? [wide(show(facts?.max ?? 0, c))] : [])))));

export function RowsView({ lab }) {
  const [raw, setRaw] = useState(false), out = lab.out.value, ver = lab.ver.value, changed = lab.steps.length > 0, meta = lab.meta.value.main, cols = raw ? meta?.cols || [] : out.cols, n = raw ? out.before : out.n;
  return html`<div class="dl-tab"><div class="dl-tab-h"><span>${num(n)} 列</span>${changed && html`<${Seg} size="s" value=${raw ? 'raw' : 'now'} options=${[{ v: 'now', label: '整理後' }, { v: 'raw', label: '原本的' }]} onChange=${(v) => setRaw(v === 'raw')} label="看哪一份" />`}</div>
    <${Grid} key=${(raw ? 'r' : 'n') + ver} lab=${lab} raw=${raw} cols=${cols} n=${n} facts=${raw ? [] : out.profile.cols} /></div>`;
}
function Grid({ lab, raw, cols, n, facts }) {
  const box = useRef(), [top, setTop] = useState(0), [h, setH] = useState(600), [, tick] = useState(0), got = useRef(new Map());
  const real = n * ROW, tall = Math.min(real, MAXH), rate = tall < real ? (real - h) / Math.max(1, tall - h) : 1, first = Math.max(0, Math.floor((top * rate) / ROW) - 6), last = Math.min(n, first + Math.ceil(h / ROW) + 14);
  useLayoutEffect(() => { const el = box.current, ro = new ResizeObserver(() => setH(el.clientHeight)); ro.observe(el); return () => ro.disconnect(); }, []);
  useEffect(() => { let on = true; for (let p = Math.floor(first / PAGE); p <= Math.floor(Math.max(first, last - 1) / PAGE); p++) if (!got.current.has(p)) { got.current.set(p, null); lab.page(p, raw).then((r) => { if (on || got.current) { got.current.set(p, r.rows); tick((k) => k + 1); } }, () => got.current.delete(p)); } return () => { on = false; }; }, [first, last]);
  const sizes = useMemo(() => cols.map((c) => widthOf(c, facts.find((f) => f.name === c.name))), [cols]), no = 20 + wide(num(n)), style = { gridTemplateColumns: `${no}px ${sizes.map((w, i) => (i === sizes.length - 1 ? `minmax(${w}px, 1fr)` : `${w}px`)).join(' ')}`, minWidth: `${no + sizes.reduce((a, b) => a + b, 0)}px` }, rows = [];
  for (let i = first; i < last; i++) { const r = got.current.get(Math.floor(i / PAGE))?.[i % PAGE]; rows.push(html`<div class="dl-r" role="row" aria-rowindex=${i + 2} key=${i} style=${{ ...style, transform: `translateY(${i * ROW - top * rate + top}px)` }}><span class="dl-no">${num(i + 1)}</span>${cols.map((c, k) => { const t = r ? show(r[k], c) : ''; return html`<span key=${k} role="cell" class=${cx(c.type === 'number' && 'is-num', r && r[k] === null && 'is-none')} title=${t.length > 18 ? t : undefined}>${r ? t : ''}</span>`; })}</div>`); }
  return html`<div class="dl-grid" ref=${box} tabindex="0" role="table" aria-rowcount=${n + 1} aria-colcount=${cols.length} aria-label="資料內容" onScroll=${(e) => setTop(e.currentTarget.scrollTop)}><div class="dl-r is-h" role="row" style=${style}><span class="dl-no" />${cols.map((c) => (raw ? html`<span key=${c.name} role="columnheader"><${TypeIcon} type=${c.type} size=${14} /><b>${c.name}</b></span>` : html`<button type="button" key=${c.name} role="columnheader" onClick=${(e) => openColumn(lab, c.name, e.currentTarget)}><${TypeIcon} type=${c.type} size=${14} /><b title=${c.name}>${c.name}</b></button>`))}</div><div class="dl-grid-b" style=${{ height: tall + 'px' }}>${rows}</div>${!n && html`<p class="dl-hint">整理之後一列都沒有了，看看是哪一步篩掉的。</p>`}</div>`;
}
