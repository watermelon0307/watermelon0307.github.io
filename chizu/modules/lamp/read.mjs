// 閱讀燈的閱讀畫面。四種讀法共用同一份文字：
//   para 亮一段、line 亮一行、ruler 一把跟著走的尺、phrase 一次一個詞組。
import { html, useState, useEffect, useLayoutEffect, useRef, useMemo } from '../../core/lib.mjs';
import { db } from '../../core/db.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane, useBare, go } from '../../core/router.mjs';
import { usePlace } from '../../ai/context.mjs';
import { Btn, IconBtn, Seg, Empty, Spinner, Slider, popover, toast, useAsync, isTouch, reduced, cx, loadCSS } from '../../core/ui.mjs';
import { loadSource, textSource } from '../reader/source.mjs';
import { mapText, offsetOf, rangeOf } from '../reader/textmap.mjs';
import { textAt, phrasesOf, phraseMs, shareOf, whereOf } from '../reader/logic.mjs';
import { savePlace, lookOf, bookOf } from '../reader/data.mjs';
import { trackReading } from '../reader/session.mjs';
import { useAwake } from '../reader/look.mjs';
import { fontOf, ensureFont } from '../../core/fonts.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const MODES = [{ v: 'para', label: '一段' }, { v: 'line', label: '一行' }, { v: 'ruler', label: '閱讀尺' }, { v: 'phrase', label: '詞組' }], AT = .42;
export default function LampRead({ query }) {
  useBare(true); const id = query.id || query.book || query.note || query.clip || '', key = id || query.text || '', [src, err, again] = useAsync(async () => { if (id) return loadSource(id); const t = await db.kvGet('lamp.text'); if (!t?.text) throw new Error('沒有可以讀的文字，回去貼一段。'); return textSource(t.text, t.title); }, [key]); useEffect(() => () => src?.close(), [src]);
  if (err) return html`<div class="lp-wait"><${Empty} icon="lamp" title="讀不到這一篇" text=${err.message} action=${html`<${Btn} kind="soft" onClick=${() => go('#/lamp')}>換一樣</${Btn}><${Btn} kind="plain" onClick=${again}>再試一次</${Btn}>`} /></div>`;
  if (!src) return html`<div class="lp-wait"><${Spinner} label="打開中" /></div>`; return html`<${Read} key=${key} id=${id} src=${src} query=${query} />`;
}
/** 這一段佔了哪幾行 */
function linesOf(el) { const r = document.createRange(); r.selectNodeContents(el); const rows = []; for (const c of r.getClientRects()) { if (c.width < 1 || c.height < 6) continue; const l = rows.at(-1); if (l && Math.min(l.bottom, c.bottom) - Math.max(l.top, c.top) > Math.min(c.height, l.bottom - l.top) * .4) { l.top = Math.min(l.top, c.top); l.bottom = Math.max(l.bottom, c.bottom); l.left = Math.min(l.left, c.left); l.right = Math.max(l.right, c.right); } else rows.push({ top: c.top, bottom: c.bottom, left: c.left, right: c.right }); } return rows; }

function Read({ id, src, query }) {
  const { pack } = src, pane = usePane(), book = bookOf(id), at0 = query.c !== undefined ? { c: +query.c || 0, o: +query.o || 0 } : { c: book?.place?.c || 0, o: book?.place?.o || 0 }, [c, setC] = useState(Math.min(at0.c, pack.chapters.length - 1)), mode = settings.get('lamp.mode', 'para'), dark = settings.get('lamp.dark', true), size = settings.get('lamp.size', 22), cpm = settings.get('lamp.speed', 260), [run, setRun] = useState(false), [awake, setAwake] = useState(true), [pct, setPct] = useState(0), [ph, setPh] = useState(0);
  const box = useRef(), text = useRef(), band = useRef(), up = useRef(), low = useRef(), live = useRef({ o: at0.o }), time = useRef(), pointer = useRef(null), chapter = pack.chapters[c], body = useMemo(() => chapter.html.replace(/\ssrc="chizu:blob\/([^"]*)"/g, ' data-img="$1"'), [chapter]), look = lookOf(book), phrases = useMemo(() => (mode === 'phrase' ? phrasesOf(textAt(pack, c)) : []), [pack, c, mode]); useAwake(true); useEffect(() => { ensureFont(look.font); }, [look.font]);

  // ── 畫面上有哪些段落 ──
  useLayoutEffect(() => {
    const el = text.current; if (!el) return; const L = live.current; L.map = mapText(el); L.blocks = [...el.querySelectorAll('h1,h2,h3,h4,h5,h6,p,li,blockquote,pre,td,th,figcaption,dt,dd,div')].filter((b) => b.textContent.trim() && !b.querySelector('p,li,h1,h2,h3,h4,h5,h6,blockquote,pre,td,div')); if (!L.blocks.length) L.blocks = [el]; L.on = -1; L.line = null;
    for (const img of el.querySelectorAll('img[data-img]')) src.image(img.dataset.img).then((u) => { img.src = u; }).catch(() => img.remove()); if (mode !== 'phrase') { toOffset(L.o || 0); sync(); }
  }, [chapter, mode, size]);
  const rel = () => box.current.getBoundingClientRect(), focusY = () => rel().top + box.current.clientHeight * AT;
  function toOffset(o) { const L = live.current; if (!o) { box.current.scrollTop = 0; return; } const r = rangeOf(L.map, o, Math.min(L.map.length, o + 1))?.getClientRects?.()[0]; if (r) box.current.scrollTop += r.top - focusY() + r.height / 2; }
  /** 手動捲動時，焦點就是畫面四成高的地方；尺在滑鼠底下 */
  function sync() {
    const L = live.current, el = box.current; if (!el || !L.blocks || mode === 'phrase') return; const y = mode === 'ruler' && pointer.current !== null ? pointer.current : focusY(); let on = 0, min = 1e9; for (let i = 0; i < L.blocks.length; i++) { const r = L.blocks[i].getBoundingClientRect(), d = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0; if (d < min) { min = d; on = i; } if (r.top > y && d > min) break; }
    if (L.on !== on) { L.blocks[L.on]?.classList.remove('is-lit'); L.blocks[on].classList.add('is-lit'); L.on = on; } const b = rel(), rows = mode === 'para' ? [] : linesOf(L.blocks[on]); let row = null; for (const r of rows) if (!row || Math.abs((r.top + r.bottom) / 2 - y) < Math.abs((row.top + row.bottom) / 2 - y)) row = r; L.line = row; L.rows = rows;
    if (row) { const pad = (row.bottom - row.top) * .16, t = row.top - b.top - pad, h = row.bottom - row.top + pad * 2; if (mode === 'line') { up.current.style.height = Math.max(0, t) + 'px'; low.current.style.top = t + h + 'px'; } else Object.assign(band.current.style, { transform: `translateY(${t}px)`, height: h + 'px' }); }
    const spot = row || L.blocks[on].getBoundingClientRect(), hit = L.blocks[on].firstChild ? offsetOf(L.map, L.blocks[on], 0) : 0; let o = hit; if (row && rows.length > 1) o = Math.min(L.map.length, hit + Math.round(((rows.indexOf(row)) / rows.length) * L.blocks[on].textContent.length)); L.o = o; L.spot = spot; const end = el.scrollTop + el.clientHeight >= el.scrollHeight - 6 && c === pack.chapters.length - 1, share = end ? 1 : shareOf(pack, c, o); setPct(share); keep(share);
  }
  const keep = (share) => { const L = live.current; if (!L.used) return; time.current?.touch(); clearTimeout(L.t); L.t = setTimeout(() => { if (book && book.format !== 'pdf') savePlace(id, { c: live.current.c, o: L.o }, share); }, 900); }; live.current.c = c;
  useEffect(() => { const t = time.current = book ? trackReading(id) : null; if (id) settings.set('lamp.last', id); return () => { clearTimeout(live.current.t); if (book && book.format !== 'pdf' && live.current.used) savePlace(id, { c: live.current.c, o: live.current.o }, shareOf(pack, live.current.c, live.current.o)); t?.end(); }; }, []);
  usePlace({ title: src.title, ids: id ? [id] : [], text: () => textAt(pack, c).slice(Math.max(0, live.current.o - 500), live.current.o + 4000) });

  // ── 往下、往上 ──
  const glide = (by) => { const L = live.current; L.used = true; pointer.current = null; box.current.scrollBy({ top: by, behavior: reduced.peek() || run ? 'auto' : 'smooth' }); };
  const chapterBy = (d) => { const n = c + d; if (n < 0 || n >= pack.chapters.length) { if (d > 0) { setRun(false); toast('讀完了', { icon: 'check' }); } return false; } live.current.o = d > 0 ? 0 : Math.max(0, textAt(pack, n).length - 1); live.current.used = true; setPh(d > 0 ? 0 : 1e9); setC(n); return true; };
  function step(d) {
    const L = live.current, H = box.current.clientHeight, y = focusY(); if (mode === 'phrase') { const n = Math.min(ph, phrases.length - 1) + d; if (n < 0 || n >= phrases.length) return chapterBy(d); L.used = true; L.o = phrases[n].from; setPh(n); return true; }
    if (mode === 'para') { const r = L.blocks[L.on].getBoundingClientRect(); if (d > 0 && r.bottom - y > H * .5) { glide(H * .5); return true; } if (d < 0 && y - r.top > H * .5) { glide(-H * .5); return true; } const next = L.blocks[L.on + d]; if (!next) return chapterBy(d); const n = next.getBoundingClientRect(); glide(n.height < H * .5 ? (n.top + n.bottom) / 2 - y : d > 0 ? n.top - y + 40 : n.bottom - y - 40); return true; }
    const i = L.rows.indexOf(L.line) + d; let row = L.rows[i]; if (!row) { const next = L.blocks[L.on + d]; if (!next) return chapterBy(d); const all = linesOf(next); row = d > 0 ? all[0] : all.at(-1); if (!row) return chapterBy(d); } glide((row.top + row.bottom) / 2 - y); return true;
  }
  // 自動往下：照這一段（一行、一個詞組）有幾個字決定停多久
  useEffect(() => {
    if (!run) return; const L = live.current, wait = mode === 'phrase' ? (phrases[Math.min(ph, phrases.length - 1)] ? phraseMs(phrases[Math.min(ph, phrases.length - 1)], cpm) : 300) : mode === 'para' ? Math.max(1200, (L.blocks?.[L.on]?.textContent.trim().length || 20) / cpm * 60000) : Math.max(500, ((L.blocks?.[L.on]?.textContent.trim().length || 20) / Math.max(1, L.rows?.length || 1)) / cpm * 60000);
    const t = setTimeout(() => { if (step(1) === false) setRun(false); else live.current.tick?.(); }, wait); return () => clearTimeout(t);
  }, [run, ph, c, cpm, mode, live.current.beat]); const [, beat] = useState(0); live.current.tick = () => { live.current.beat = (live.current.beat || 0) + 1; beat((n) => n + 1); };
  useEffect(() => { if (mode === 'phrase') { const i = phrases.findIndex((p) => p.to > live.current.o); setPh(Math.max(0, i)); } else setPh(0); }, [mode, phrases]);

  // ── 工具只在動一下的時候出現 ──
  const wake = () => { setAwake(true); clearTimeout(live.current.nap); live.current.nap = setTimeout(() => { if (!document.querySelector('.cz-pop')) setAwake(false); }, 3200); }; useEffect(() => { wake(); return () => clearTimeout(live.current.nap); }, []);
  live.current.key = (e) => { if (e.isComposing || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('input, textarea, select, .cz-pop, .cz-sheet')) return; const act = { ArrowDown: () => step(1), ArrowRight: () => step(1), Enter: () => step(1), PageDown: () => step(1), ArrowUp: () => step(-1), ArrowLeft: () => step(-1), PageUp: () => step(-1), ' ': () => (mode === 'phrase' ? setRun((r) => !r) : step(e.shiftKey ? -1 : 1)), p: () => setRun((r) => !r), Escape: () => (run ? setRun(false) : pane.back()), '+': () => settings.set('lamp.size', Math.min(44, size + 1)), '=': () => settings.set('lamp.size', Math.min(44, size + 1)), '-': () => settings.set('lamp.size', Math.max(15, size - 1)), 1: () => settings.set('lamp.mode', 'para'), 2: () => settings.set('lamp.mode', 'line'), 3: () => settings.set('lamp.mode', 'ruler'), 4: () => settings.set('lamp.mode', 'phrase') }[e.key]; if (!act || (e.key === ' ' && e.target.closest?.('button'))) return; e.preventDefault(); act(); };
  useEffect(() => { const h = (e) => live.current.key(e); document.addEventListener('keydown', h); return () => document.removeEventListener('keydown', h); }, []);
  const raf = useRef(0), later = () => { if (!raf.current) raf.current = requestAnimationFrame(() => { raf.current = 0; sync(); }); }, scrolled = () => later();
  const tap = (e) => { if (e.target.closest('a')) e.preventDefault(); if (getSelection()?.isCollapsed === false) return; const L = live.current, b = e.target.closest('.lp-text') && L.blocks.find((x) => x.contains(e.target)); wake(); if (mode === 'phrase') return setRun((r) => !r); if (!b) return; if (mode === 'para' && b === L.blocks[L.on]) return; const rows = mode === 'para' ? null : linesOf(b), r = rows ? rows.reduce((a, x) => (Math.abs((x.top + x.bottom) / 2 - e.clientY) < Math.abs((a.top + a.bottom) / 2 - e.clientY) ? x : a), rows[0]) : b.getBoundingClientRect(); if (r) glide(r.bottom - r.top > box.current.clientHeight * .5 ? e.clientY - focusY() : (r.top + r.bottom) / 2 - focusY()); };
  const speed = (e) => popover(e.currentTarget, () => html`<${Speed} />`, { width: 300 }), noise = async (e) => { const spot = e.currentTarget; try { (await import('../noise/quick.mjs')).openNoise(spot); } catch { toast('白噪音還沒下載到，連上網路後再試。', { tone: 'bad' }); } }, now = phrases[Math.min(ph, phrases.length - 1)], around = now && textAt(pack, c);
  return html`<div class=${cx('lp', dark && 'is-dark', 'm-' + mode, awake && 'is-awake', run && 'is-run')} style=${{ '--lp-size': size + 'px', '--lp-font': fontOf(look.font).stack }} onPointerMove=${(e) => { if (e.pointerType === 'mouse') { wake(); if (mode === 'ruler') { pointer.current = e.clientY; later(); } } }}>
    <i class="lp-line" style=${{ width: pct * 100 + '%' }} />
    <div class="lp-stage" ref=${box} onScroll=${scrolled} onWheel=${() => { live.current.used = true; pointer.current = mode === 'ruler' ? pointer.current : null; }} onTouchMove=${() => { live.current.used = true; }} onClick=${tap} tabindex="-1">
      ${mode === 'phrase' ? html`<div class="lp-one" aria-live="off">${now ? html`<p class="lp-now-t">${around.slice(Math.max(0, now.from - 60), now.from)}<mark>${now.text}</mark>${around.slice(now.to, now.to + 60)}</p><b key=${ph}>${now.text}</b><small>${ph + 1} / ${phrases.length}</small>` : html`<${Empty} small icon="lamp" title="這一章沒有文字" />`}</div>`
        : html`<article class="lp-text" ref=${text} lang=${src.lang || undefined} dangerouslySetInnerHTML=${{ __html: body }} />${c < pack.chapters.length - 1 ? html`<button type="button" class="lp-next" onClick=${(e) => { e.stopPropagation(); box.current.scrollTop = 0; chapterBy(1); }}>下一章${pack.chapters[c + 1].title ? `：${pack.chapters[c + 1].title}` : ''}</button>` : html`<p class="lp-next">讀完了</p>`}`}</div>
    ${mode === 'line' && html`<div class="lp-veil is-up" ref=${up} /><div class="lp-veil is-low" ref=${low} />`}${mode === 'ruler' && html`<div class="lp-ruler" ref=${band} />`}
    <header class="lp-top"><${IconBtn} n="chevron-left" label="離開閱讀燈" onClick=${pane.back} /><b>${whereOf(pack, c, live.current.o) === '內文' ? src.title : whereOf(pack, c, live.current.o)}</b><span>${Math.round(pct * 100)}%</span></header>
    <footer class="lp-bar" onPointerDown=${wake}><${Seg} block label="怎麼讀" value=${mode} onChange=${(v) => { setRun(false); settings.set('lamp.mode', v); }} options=${MODES} /><div><${IconBtn} n="a-large-small" label="字級" onClick=${(e) => popover(e.currentTarget, () => html`<${Size} />`, { width: 280 })} /><${IconBtn} n=${dark ? 'sun' : 'moon'} label=${dark ? '改成亮的' : '改成暗的'} onClick=${() => settings.set('lamp.dark', !dark)} /><${IconBtn} n="arrow-up" label="往上" onClick=${() => step(-1)} /><${IconBtn} n=${run ? 'pause' : 'play'} class="is-main" label=${run ? '停' : '自動往下'} onClick=${() => { live.current.used = true; setRun(!run); }} /><${IconBtn} n="arrow-down" label="往下" onClick=${() => step(1)} /><${IconBtn} n="gauge" label="速度" onClick=${speed} /><${IconBtn} n="audio-lines" label="白噪音" onClick=${noise} /></div></footer></div>`;
}
function Speed() { const v = settings.get('lamp.speed', 260); return html`<div class="lp-pop"><b>一分鐘 ${v} 個字</b><${Slider} value=${v} min=${80} max=${900} step=${10} onChange=${(x) => settings.set('lamp.speed', x)} label="速度" /><p><span>慢慢來</span><span>快一點</span></p></div>`; }
function Size() { const v = settings.get('lamp.size', 22); return html`<div class="lp-pop"><b style=${{ fontSize: Math.min(30, v) + 'px' }}>芝芝</b><${Slider} value=${v} min=${15} max=${44} step=${1} onChange=${(x) => settings.set('lamp.size', x)} label="字級" /></div>`; }
