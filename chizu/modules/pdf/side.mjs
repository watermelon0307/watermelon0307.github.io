// PDF 旁邊的那一欄：批註、目錄、頁面、搜尋。
import { html, useState, useEffect, useRef, useMemo } from '../../core/lib.mjs';
import { Seg, Search, Empty, Btn, IconBtn, Spinner, useAsync, useMore, cx } from '../../core/ui.mjs';
import { go } from '../../core/router.mjs';
import { foldText, foldReady } from '../../core/find.mjs';
import { MarkList } from '../reader/select.mjs';
import { marksMenu } from '../reader/panels.mjs';
import { outlineOf } from './convert.mjs';
import { searchDoc } from './find.mjs';
import { Thumb } from './thumbs.mjs';

const TABS = [{ v: 'marks', label: '批註' }, { v: 'toc', label: '目錄' }, { v: 'pages', label: '頁面' }, { v: 'find', label: '搜尋' }];
export function Side({ tab, setTab, onClose, ...p }) {
  const Body = { marks: Marks, toc: Toc, pages: Pages, find: Find }[tab] || Marks;
  return html`<div class="pf-panel"><header><${Seg} block label="側欄" value=${tab} onChange=${setTab} options=${TABS} /><${IconBtn} n="x" label="關掉側欄" onClick=${onClose} /></header><${Body} ...${p} /></div>`;
}
function Marks({ marks, book, onMark, now }) {
  const [only, setOnly] = useState('all'), all = marks.filter((m) => m.page), notes = all.filter((m) => m.note), pins = all.filter((m) => m.type === 'bookmark'), list = only === 'note' ? notes : only === 'pin' ? pins : all, [n, more] = useMore(list.length, 60);
  if (!all.length) return html`<${Empty} small icon="highlighter" title="還沒有批註" text="選一段字就能畫線、寫眉批；要手寫就按上面的筆。" />`;
  return html`<div class="pf-pb cz-scroll"><div class="pf-pb-a">${notes.length > 0 || pins.length > 0 ? html`<${Seg} size="s" label="看哪些" value=${only} onChange=${setOnly} options=${[{ v: 'all', label: `全部 ${all.length}` }, ...(notes.length ? [{ v: 'note', label: `有寫字 ${notes.length}` }] : []), ...(pins.length ? [{ v: 'pin', label: `書籤 ${pins.length}` }] : [])]} />` : html`<span>${all.length} 處</span>`}<${Btn} size="s" icon="share" onClick=${(e) => marksMenu(e, all.filter((m) => m.type !== 'bookmark' && (m.text || m.note)), book)}>匯出</${Btn}></div><${MarkList} marks=${list.slice(0, n)} now=${now} groupOf=${(m) => `第 ${m.page} 頁`} onOpen=${onMark} />${more}</div>`;
}
function Toc({ doc, page, onGo }) {
  const [list] = useAsync(() => outlineOf(doc), [doc]), ref = useRef(); let on = -1; list?.forEach((o, i) => { if (o.page <= page) on = i; }); useEffect(() => { ref.current?.querySelector('.is-on')?.scrollIntoView({ block: 'center' }); }, [!!list]);
  if (!list) return html`<div class="pf-wait"><${Spinner} /></div>`; if (!list.length) return html`<${Empty} small icon="list" title="這份 PDF 沒有目錄" text="可以改用「頁面」看縮圖。" />`;
  return html`<nav class="pf-toc cz-scroll" ref=${ref} aria-label="目錄">${list.map((o, i) => html`<button type="button" key=${i} class=${i === on ? 'is-on' : ''} aria-current=${i === on || undefined} style=${{ '--d': Math.min(4, o.depth) }} onClick=${() => onGo(o.page, o.at)}><span>${o.title}</span><small>${o.page}</small></button>`)}</nav>`;
}
function Pages({ doc, page, book, marks, onGo, ratio }) {
  const ref = useRef(), pins = useMemo(() => new Set(marks.filter((m) => m.type === 'bookmark').map((m) => m.page)), [marks]); useEffect(() => { ref.current?.querySelector('.is-on')?.scrollIntoView({ block: 'center' }); }, []);
  return html`<div class="pf-pb cz-scroll" ref=${ref}><div class="pf-pb-a"><span>${doc.numPages} 頁</span><${Btn} size="s" icon="layout-grid" onClick=${() => go(`#/pdf/${book.id}/pages`)}>整理頁面</${Btn}></div><div class="pf-ths">${Array.from({ length: doc.numPages }, (_, i) => i + 1).map((n) => html`<button type="button" key=${n} class=${cx(n === page && 'is-on')} aria-label=${`第 ${n} 頁`} aria-current=${n === page || undefined} onClick=${() => onGo(n)}><${Thumb} doc=${doc} n=${n} w=${130} ratio=${ratio}>${pins.has(n) && html`<i class="pf-pin" />`}</${Thumb}><small>${n}</small></button>`)}</div></div>`;
}
function Find({ doc, find, setFind, scanned }) {
  const [q, setQ] = useState(find.q || ''), [state, setState] = useState({ busy: false, page: 0, total: find.total || 0 }), box = useRef(), ready = foldReady(), stop = useRef(); useEffect(() => { box.current?.querySelector('input')?.focus(); return () => stop.current?.abort(); }, []);
  useEffect(() => {
    if (q === find.q && find.hits.length) return; stop.current?.abort(); if (!q.trim()) { setFind({ q: '', hits: [], at: -1 }); setState({ busy: false, page: 0, total: 0 }); return; } const c = stop.current = new AbortController();
    const t = setTimeout(async () => { setState({ busy: true, page: 0, total: 0 }); let shown = 0; const put = (hits, total) => { if (c.signal.aborted) return; if (hits.length !== shown) { shown = hits.length; setFind((f) => ({ q, hits: [...hits], total, at: f.q === q ? f.at : -1 })); } }; const r = await searchDoc(doc, q, { fold: ready ? foldText : null, signal: c.signal, onPage: (n, hits, total) => { put(hits, total); if (!c.signal.aborted) setState({ busy: true, page: n, total }); } }); if (c.signal.aborted) return; shown = -1; put(r.hits, r.total); setState({ busy: false, page: doc.numPages, total: r.total }); }, 220);
    return () => { clearTimeout(t); c.abort(); };
  }, [q, ready, doc]);
  const [n, more] = useMore(find.hits.length, 60), hop = (d) => { if (find.hits.length) setFind((f) => ({ ...f, at: (f.at + d + f.hits.length) % f.hits.length })); }; let last = 0;
  useEffect(() => { box.current?.querySelector('.is-on')?.scrollIntoView({ block: 'nearest' }); }, [find.at]);
  return html`<div class="pf-pb cz-scroll" ref=${box}><div class="pf-find" onKeyDown=${(e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); hop(e.shiftKey ? -1 : 1); } }}><${Search} value=${q} onInput=${setQ} placeholder="在這份 PDF 裡找" />
      ${q.trim() && html`<div class="pf-count"><span role="status">${state.busy && !find.hits.length ? `找到第 ${state.page} 頁了…` : find.hits.length ? `${find.at >= 0 ? `${find.at + 1} / ` : ''}${state.total || find.hits.length} 處${(state.total || 0) > find.hits.length ? `，先列前 ${find.hits.length} 處` : ''}` : state.busy ? '' : `沒有找到「${q.trim()}」`}</span>${find.hits.length > 0 && html`<${IconBtn} n="chevron-up" label="上一處" onClick=${() => hop(-1)} /><${IconBtn} n="chevron-down" label="下一處" onClick=${() => hop(1)} />`}</div>`}</div>
    ${q.trim() && !state.busy && !find.hits.length && scanned && html`<p class="pf-hint">這是掃描檔，先辨識文字才找得到。</p>`}
    ${find.hits.slice(0, Math.max(n, find.at + 5)).map((h, i) => { const head = h.page !== last; last = h.page; return html`${head && html`<div class="mk-group" key=${'g' + h.page}>第 ${h.page} 頁</div>`}<button type="button" key=${i} class=${cx('pf-hit', i === find.at && 'is-on')} onClick=${() => setFind((f) => ({ ...f, at: i, tap: (f.tap || 0) + 1 }))}>${h.before}<b>${h.hit}</b>${h.after}</button>`; })}${more}</div>`;
}
