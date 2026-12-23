// 閱讀畫面。平常只有文字，點中間才出現工具；看到的位置、時間、畫線都會自己記著。
import { html, useState, useEffect, useLayoutEffect, useMemo, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { usePane, useBare, go } from '../../core/router.mjs';
import { usePlace } from '../../ai/context.mjs';
import { IconBtn, Btn, Icon, Empty, Spinner, menu, sheet, toast, useAsync, reduced, cx } from '../../core/ui.mjs';
import { settings } from '../../core/settings.mjs';
import { bookOf, lookOf, marksOf, addMark, anchorOf, savePlace, learnSpeed, minutesFor, finishBook, setLook } from './data.mjs';
import { layoutOf, openLook, useAwake, awake } from './look.mjs';
import { loadSource } from './source.mjs';
import { createPager } from './pager.mjs';
import { offsetOf, rectsOf } from './textmap.mjs';
import { textAt, placeAt, shareOf, whereOf, sentenceOf, spanText } from './logic.mjs';
import { SelectBar, useSelection, openMark } from './select.mjs';
import { SidePanel, toNote } from './panels.mjs';
import { createAloud, AloudBar } from './aloud.mjs';
import { trackReading } from './session.mjs';
import { Missing } from './missing.mjs';

export default function Read({ id, query }) {
  useBare(true); const [src, err, again] = useAsync(() => loadSource(id), [id]); useEffect(() => () => src?.close(), [src]);
  if (err) return html`<div class="rd-wait">${err.code === 'nofile' ? html`<${Missing} id=${id} home="#/reader" onBack=${again} />` : html`<${Empty} icon="book-open" title="打不開這本書" text=${err.message} action=${html`<${Btn} kind="soft" onClick=${() => go('#/reader')}>回書架</${Btn}><${Btn} kind="plain" onClick=${again}>再試一次</${Btn}>`} />`}</div>`;
  if (!src || src.id !== id) return html`<div class="rd-wait"><${Spinner} label="打開中" /></div>`;
  return html`<${Reader} key=${id} id=${id} src=${src} query=${query || {}} />`;
}
/** 從連結來的先到那一處；沒有就回到上次讀到的地方 */
function startAt(id, pack, query) {
  const m = query.mark && store.peek(query.mark), a = m?.bookId === id && anchorOf(m, pack, (c) => textAt(pack, c)); if (a) return { c: a.c, o: a.from, flash: a };
  if (query.c !== undefined) return { c: +query.c || 0, o: +query.o || 0 }; const p = store.peek(id)?.place; return { c: Math.min(p?.c || 0, pack.chapters.length - 1), o: p?.o || 0 };
}

function Reader({ id, src, query }) {
  const { pack } = src, pane = usePane(), book = bookOf(id), look = lookOf(book), all = marksOf(id), stage = useRef(), pager = useRef(), live = useRef({}), time = useRef(), step = useRef({}), saver = useRef({});
  const [pos, setPos] = useState(null), [bar, setBar] = useState(true), [side, setSide] = useState(null), [find, setFind] = useState({ q: '', hits: [] }), [back, setBack] = useState(null), [auto, setAuto] = useState(false), [asking, setAsking] = useState('');
  const marks = useMemo(() => all.map((m) => ({ ...m, at: m.type === 'bookmark' ? { c: m.c || 0, from: m.from || 0, to: m.to || 0 } : anchorOf(m, pack, (c) => textAt(pack, c)) })), [all, pack]), layout = JSON.stringify(layoutOf(look)), docked = pane.size === 'wide';
  const aloud = useMemo(() => createAloud({ pack, lang: /-|^zh/.test(src.lang) ? undefined : src.lang, show: (c, from, to) => { pager.current?.show(c, from); pager.current?.paint('say', [{ c, from, to }]); }, clear: () => pager.current?.paint('say', []) }), [pack]);

  // ── 位置 ──
  const flush = () => { clearTimeout(saver.current.t); const m = saver.current.m; saver.current.m = null; if (m) savePlace(id, { c: m.c, o: m.o }, m.pct); };
  live.current.moved = (m) => {
    setPos(m); if (!m.user) return; time.current?.touch(); const p = step.current, t = Date.now(); if (p.c === m.c && p.left > m.left) learnSpeed(book, p.left - m.left, (t - p.t) / 1000); step.current = { c: m.c, left: m.left, t };
    saver.current.m = m; clearTimeout(saver.current.t); saver.current.t = setTimeout(flush, 900);
  };
  const quietFind = () => { if (!side && find.hits.length) setFind({ q: find.q, hits: [] }); };
  const turn = (d) => { setBar(false); quietFind(); if (!pager.current.turn(d) && d > 0 && book?.status !== 'done') finish(); }, flip = pos?.vertical ? -1 : 1;
  const jump = (c, o = 0, anchor, markId) => { const from = pager.current.here(); if (anchor) { const map = pack.chapters[c] && document.createElement('div'); map.innerHTML = pack.chapters[c].html; const to = map.querySelector(`[id="${CSS.escape(anchor)}"]`); if (to) { const r = document.createRange(); r.setStart(map, 0); r.setEndBefore(to); const box = document.createElement('div'); box.append(r.cloneContents()); box.querySelectorAll('rt, rp').forEach((x) => x.remove()); o = box.textContent.length; } } pager.current.go(c, o); setBack((b) => b || from); if (!docked) setSide(null); setBar(false); if (markId) flash(marks.find((m) => m.id === markId)?.at); };
  const flash = (a) => { if (!a) return; pager.current?.paint('flash', [a]); setTimeout(() => pager.current?.paint('flash', []), reduced.peek() ? 1200 : 1800); };
  live.current.tapped = (t) => {
    if (t.link) { const [ch, anchor] = t.link.split('#'), c = pack.chapters.findIndex((x) => x.id === decodeURIComponent(ch)); if (c >= 0) jump(c, 0, anchor && decodeURIComponent(anchor)); return; }
    if (t.mark) return openMark(t.mark.id, { anchor: { x: t.cx, y: t.cy } }); const edge = t.touch ? .3 : .1; if (pos?.paged && t.x < edge) return turn(-flip); if (pos?.paged && t.x > 1 - edge) return turn(flip);
    if (t.touch) { quietFind(); return setBar((b) => !b); } clearTimeout(live.current.wait); live.current.wait = setTimeout(() => { if (getSelection()?.isCollapsed !== false) setBar((b) => !b); }, 230);
  };
  useLayoutEffect(() => {
    const at = startAt(id, pack, query), p = pager.current = createPager(stage.current, { pack, image: src.image, at, onMove: (m) => live.current.moved(m), onTap: (t) => live.current.tapped(t), onDrag: (d) => { const v = Math.min(.75, Math.max(0, (lookOf(store.peek(id)).dim || 0) - d / 260)); setLook({ dim: Math.round(v * 100) / 100 }); } });
    p.setLook(JSON.parse(layout)); if (at.flash) setTimeout(() => flash(at.flash), 60); const again = () => { clearTimeout(live.current.font); live.current.font = setTimeout(() => pager.current === p && p.setLook(JSON.parse(live.current.layout)), 200); }; document.fonts?.addEventListener?.('loadingdone', again);
    const track = trackReading(id); time.current = track; const hide = () => flush(); addEventListener('pagehide', hide);
    return () => { flush(); track.end(); removeEventListener('pagehide', hide); document.fonts?.removeEventListener?.('loadingdone', again); clearTimeout(live.current.font); p.destroy(); pager.current = null; };
  }, [pack]);
  live.current.layout = layout; const first = useRef(true); useEffect(() => { if (first.current) { first.current = false; return; } pager.current?.setLook(JSON.parse(layout)); }, [layout]);
  useEffect(() => { pager.current?.paint('marks', marks.filter((m) => m.at && m.type !== 'bookmark').map((m) => ({ ...m.at, id: m.id, note: !!m.note, cls: `t-${m.color || 'cheese'} is-${m.type}` }))); }, [marks]);
  useEffect(() => { pager.current?.paint('find', find.hits); }, [find]);
  useEffect(() => { if (!back) return; const t = setTimeout(() => setBack(null), 9000); return () => clearTimeout(t); }, [back]);
  useAwake(awake()); usePlace({ title: `《${titleOf(book)}》${pos ? whereOf(pack, pos.c, pos.o) : ''}`, ids: [id], text: () => asking || textAt(pack, pos?.c || 0).slice(Math.max(0, (pos?.o || 0) - 400), (pos?.o || 0) + 5000) });

  // ── 畫線 ──
  const [sel, clear] = useSelection((s) => {
    const p = pager.current, r = s.getRangeAt(0), el = (r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement)?.closest?.('.rd-ch'); if (!p || !el || !stage.current.contains(el)) return null; const part = p.part(+el.dataset.c); if (!part) return null;
    let from = offsetOf(part.map, r.startContainer, r.startOffset), to = el.contains(r.endContainer) ? offsetOf(part.map, r.endContainer, r.endOffset) : part.map.length; const raw = part.map.text.slice(from, to); from += raw.length - raw.trimStart().length; to -= raw.length - raw.trimEnd().length; if (to <= from) return null;
    const box = stage.current.getBoundingClientRect(), seen = rectsOf(part.map, from, to).filter((x) => x.right > box.left && x.left < box.right && x.bottom > box.top && x.top < box.bottom), rect = seen.reduce((a, x) => ({ left: Math.min(a.left, x.left), top: Math.min(a.top, x.top), right: Math.max(a.right, x.right), bottom: Math.max(a.bottom, x.bottom) }), { left: 1e9, top: 1e9, right: 0, bottom: 0 });
    return seen.length ? { c: part.c, from, to, text: part.map.text.slice(from, to), rect, sentence: sentenceOf(part.map.text, from), source: `《${titleOf(book)}》` } : null;
  });
  // 和舊的重疊就接成一段，不會同一句疊好幾層
  const highlight = (type, color, at = sel) => {
    const old = marks.filter((m) => m.type === type && m.at?.c === at.c && m.at.from < at.to && m.at.to > at.from), from = Math.min(at.from, ...old.map((m) => m.at.from)), to = Math.max(at.to, ...old.map((m) => m.at.to)), data = { type, color, c: at.c, from, to, text: textAt(pack, at.c).slice(from, to), where: whereOf(pack, at.c) };
    const m = store.tx('畫線', () => { if (old.length > 1) store.remove(old.slice(1).map((x) => x.id)); return old.length ? store.update(old[0].id, data) && store.peek(old[0].id) : addMark({ bookId: id, ...data }); }); clear(); return m;
  };
  const annotate = () => { const spot = { x: sel.rect.left, y: sel.rect.bottom }, m = highlight('highlight', lookColor(), sel); openMark(m.id, { anchor: spot, focus: true }); };
  const more = [{ label: '從這裡念', icon: 'volume-2', run: () => { const s = sel; clear(); aloud.start(s.c, s.from); } }, { label: '在書裡找', icon: 'search', run: () => { setFind({ q: sel?.text.trim().slice(0, 40) || '', hits: [] }); clear(); setSide('find'); } }, { label: '問芝芝', icon: 'sparkles', run: async () => { setAsking(`使用者選了這一段：\n${sel.text}\n\n前後文：\n${textAt(pack, sel.c).slice(Math.max(0, sel.from - 1500), sel.to + 1500)}`); (await import('../../shell/state.mjs')).showAI(true); } }];

  // ── 書籤 ──
  const until = pos && pager.current ? pager.current.until() : 0, pins = pos ? marks.filter((m) => m.type === 'bookmark' && m.at.c === pos.c && m.at.from >= pos.o && m.at.from < Math.max(until, pos.o + 1)) : [];
  const pin = () => { if (pins.length) { store.remove(pins.map((m) => m.id), { label: '拿掉書籤' }); return; } const h = pager.current.here(), t = textAt(pack, h.c); store.create('mark', { bookId: id, type: 'bookmark', color: 'strawberry', c: h.c, from: h.o, to: h.o, text: t.slice(h.o, h.o + 60).replace(/\s+/g, ' ').trim(), where: whereOf(pack, h.c, h.o) }, { label: '放書籤' }); toast('放好書籤', { undo: true, icon: 'bookmark' }); };

  // ── 自動往下 ──
  useEffect(() => {
    if (!auto || !pos) return; const cpm = (auto.speed || 1) * (60 / minutesFor(book, 60)) || 380; if (pos.paged) { const n = Math.max(20, until - pos.o), t = setTimeout(() => { if (!pager.current?.turn(1)) setAuto(false); }, (n / cpm) * 60000); return () => clearTimeout(t); }
    let raf = 0, was = 0, sum = 0; const per = (cpm / 60) * look.size * look.line * look.size / Math.max(200, stage.current.clientWidth * .84); const tickFn = (t) => { if (was) { sum += ((t - was) / 1000) * per; const whole = Math.floor(sum); if (whole) { pager.current?.creep(whole); sum -= whole; } } was = t; if (pager.current?.atEnd()) return setAuto(false); raf = requestAnimationFrame(tickFn); }; raf = requestAnimationFrame(tickFn); return () => cancelAnimationFrame(raf);
  }, [auto, auto && pos?.paged && pos.page, auto && pos?.c]);

  // ── 讀完 ──
  const finish = () => { if (live.current.done) return; live.current.done = true; sheet(({ close }) => html`<${Finish} id=${id} count=${all.length} close=${close} />`, { title: '讀完了', size: 's' }).done.then(() => { live.current.done = false; }); };

  // ── 鍵盤 ──
  live.current.key = (e) => {
    if (e.defaultPrevented || e.isComposing || e.target.closest?.('input, textarea, select, [contenteditable], .cz-pop, .cz-sheet')) return; const k = e.key, mod = e.metaKey || e.ctrlKey; if (mod && k.toLowerCase() === 'f') { e.preventDefault(); return setSide('find'); } if (mod || e.altKey) return;
    const act = { ArrowRight: () => turn(flip), ArrowLeft: () => turn(-flip), ArrowDown: () => (pos?.paged ? turn(1) : null), ArrowUp: () => (pos?.paged ? turn(-1) : null), PageDown: () => turn(1), PageUp: () => turn(-1), ' ': () => turn(e.shiftKey ? -1 : 1), Home: () => jump(0, 0), Escape: () => (sel ? clear() : side ? setSide(null) : auto ? setAuto(false) : setBar((b) => !b)), t: () => setSide((s) => (s === 'toc' ? null : 'toc')), b: pin, '+': () => setLook({ size: Math.min(40, look.size + 1) }), '=': () => setLook({ size: Math.min(40, look.size + 1) }), '-': () => setLook({ size: Math.max(13, look.size - 1) }) }[k];
    if (!act || (k === ' ' && e.target.closest?.('button, a, [role=button]')) || (!pos?.paged && /^Arrow(?:Up|Down)$/.test(k))) return; e.preventDefault(); act();
  };
  useEffect(() => { const h = (e) => live.current.key(e); document.addEventListener('keydown', h); return () => document.removeEventListener('keydown', h); }, []);

  const speakingNow = aloud.state.value.on, menuOf = (e) => menu(e, [{ label: '閱讀燈', icon: 'lamp', run: () => go(`#/lamp/read?book=${id}&c=${pos?.c || 0}&o=${pos?.o || 0}`) }, { label: '自動往下', icon: 'chevrons-down', run: () => { setBar(false); setAuto({ speed: 1 }); } }, { label: '閱讀實驗室', icon: 'flask-conical', run: () => go('#/reader/lab/' + id) }, { label: '匯出畫線', icon: 'notebook-pen', disabled: !all.length, run: () => toNote(id) }, '-', { label: '書的資料', icon: 'info', run: () => import('./shelf.mjs').then((m) => m.openBook(id)) }, { label: book?.status === 'done' ? '再讀一次' : '標成讀完', icon: 'circle-check', run: () => (book?.status === 'done' ? store.update(id, { status: 'reading', pct: 0, place: null }, { label: '再讀一次' }) && jump(0, 0) : finish()) }]);
  const panel = (extra) => html`<${SidePanel} tab=${side} setTab=${setSide} pack=${pack} pos=${pos} marks=${marks} book=${book} find=${find} setFind=${setFind} onGo=${jump} ...${extra} />`, left = pos ? minutesFor(book, pos.left) : 0;
  return html`<div class=${cx('rd', 'p-' + (look.paper || 'auto'), look.paper !== 'auto' && 'is-own', bar && 'has-bar', side && docked && 'has-side')}>
    <main class="rd-main" aria-label=${titleOf(book)}>
      <div class="rd-h" aria-hidden=${bar}>${pos ? whereOf(pack, pos.c, pos.o) : ''}</div>
      <div class="rd-stage" ref=${stage} tabindex="-1" />
      <div class="rd-f"><span>${pos && (pos.end ? '最後一頁' : `這一章還有${spanText(left)}`)}</span><span>${pos && html`${pos.paged && html`<i>${pos.page + 1} / ${pos.pages}</i>`}${Math.round(pos.pct * 100)}%`}</span></div>
      ${bar && html`<div class="rd-top"><${IconBtn} n="chevron-left" label="回上一頁" onClick=${pane.back} /><b>${titleOf(book)}</b><${IconBtn} n="search" label="搜尋" onClick=${() => setSide('find')} /><${IconBtn} n="bookmark" label=${pins.length ? '拿掉書籤' : '放書籤'} class=${pins.length ? 'is-pinned' : ''} on=${pins.length > 0} onClick=${pin} /><${IconBtn} n="ellipsis" label="更多" onClick=${menuOf} /></div>
      <div class="rd-bot"><${Progress} pack=${pack} pos=${pos} onGo=${(c, o) => { const from = pager.current.here(); pager.current.go(c, o); setBack((b) => b || from); }} /><div class="rd-acts">${[['list', '目錄', () => setSide('toc')], ['highlighter', '畫線', () => setSide('marks')], ['volume-2', '朗讀', () => { setBar(false); const h = pager.current.here(); aloud.start(h.c, h.o); }], ['a-large-small', '外觀', (e) => openLook(id, e)]].map(([n, l, f]) => html`<button type="button" key=${l} onClick=${f}><${Icon} n=${n} /><span>${l}</span></button>`)}</div></div>`}
      ${back && !bar && html`<button type="button" class="rd-back" onClick=${() => { pager.current.go(back.c, back.o); setBack(null); }}><${Icon} n="corner-up-left" />回到剛才的 ${Math.round(shareOf(pack, back.c, back.o) * 100)}%</button>`}
      ${pos?.end && !pos.paged && book?.status !== 'done' && !bar && html`<button type="button" class="rd-back" onClick=${finish}><${Icon} n="circle-check" />讀完了，寫一句心得</button>`}
      ${speakingNow && html`<${AloudBar} aloud=${aloud} />`}
      ${auto && html`<div class="rd-mini" role="group" aria-label="自動往下"><${IconBtn} n="minus" label="慢一點" onClick=${() => setAuto({ speed: Math.max(.3, +(auto.speed - .15).toFixed(2)) })} /><span class="rd-mini-t">${Math.round(auto.speed * 100)}%</span><${IconBtn} n="plus" label="快一點" onClick=${() => setAuto({ speed: Math.min(3, +(auto.speed + .15).toFixed(2)) })} /><${IconBtn} n="x" label="停下來" onClick=${() => setAuto(false)} /></div>`}
      ${sel && html`<${SelectBar} at=${sel} onMark=${(t, c) => highlight(t, c)} onNote=${annotate} more=${more} />`}
      ${look.dim > 0 && html`<div class="rd-dim" style=${{ opacity: look.dim }} />`}
      ${side && !docked && html`<div class="rd-veil" onClick=${() => setSide(null)} /><div class="rd-drawer" role="dialog" aria-label="側欄">${panel({ onClose: () => setSide(null) })}</div>`}
    </main>${side && docked && html`<aside class="rd-side">${panel({ onClose: () => { setSide(null); setFind({ q: find.q, hits: [] }); } })}</aside>`}</div>`;
}
const lookColor = () => settings.peek('reader.color', 'cheese');

function Progress({ pack, pos, onGo }) {
  const [v, set] = useState(null), now = v ?? Math.round((pos ? shareOf(pack, pos.c, pos.o) : 0) * 1000), at = placeAt(pack, now / 1000);
  return html`<div class="rd-seek"><input type="range" min="0" max="1000" value=${now} aria-label="讀到哪裡" aria-valuetext=${`${Math.round(now / 10)}%，${whereOf(pack, at.c)}`} style=${{ '--p': now / 10 + '%' }} onInput=${(e) => set(+e.target.value)} onChange=${(e) => { const p = placeAt(pack, +e.target.value / 1000); set(null); onGo(p.c, p.o); }} /><p>${whereOf(pack, at.c, at.o)}<span>${Math.round(now / 10)}%</span></p></div>`;
}
function Finish({ id, count, close }) {
  const b = bookOf(id), [text, setText] = useState(b?.review || ''); if (!b) return null;
  return html`<div class="rd-fin"><p>${[b.seconds >= 60 && `一共讀了${spanText(b.seconds / 60).replace('約 ', ' ')}`, count > 0 && `畫了 ${count} 處`].filter(Boolean).join('，') || '翻到最後一頁了'}</p><textarea rows="3" value=${text} onInput=${(e) => setText(e.target.value)} placeholder="一句話，寫下最想記得的" aria-label="一句心得" /><${Btn} kind="primary" block onClick=${() => { finishBook(id, text.trim()); close(true); toast('記下來了', { undo: true, icon: 'check' }); }}>記下來</${Btn}><${Btn} kind="plain" block onClick=${() => close()}>還沒讀完</${Btn}></div>`;
}
