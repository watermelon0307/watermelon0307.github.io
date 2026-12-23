// 讀一篇剪藏：畫線、批註、對照翻譯、問這一頁。寬的時候批註寫在文章旁邊的空白，像真的在紙上寫字。
import { html, useState, useRef, useEffect, useLayoutEffect, useMemo } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { blobs } from '../../core/blobs.mjs';
import { usePlace } from '../../ai/context.mjs';
import { Page, Btn, IconBtn, Icon, Seg, Area, Empty, Note, Spinner, Progress, menu, sheet, popover, toast, confirm, copyText, lightbox, useSize, useHotkey, isTouch, reduced, cx, Relations } from '../../core/ui.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { blocksToHtml } from '../../fmt/html.mjs';
import { useSelection, SelectBar, Colors, toCard, oops } from '../reader/select.mjs';
import { rectsOf } from '../reader/textmap.mjs';
import { STATE, textOf, hasText, minutesOf, dayText, setState, keepPlace, addMark, setMark, dropMark, lookClip } from './data.mjs';
import { paint, clear, readSelection, mapArticle, anchor, findQuote } from './marks.mjs';
import { swapped, doneOf, partsOf } from './trans.mjs';
import { letterOf, hostOf } from './url.mjs';
import { STATES, isBroken } from './check.mjs';

const byAttr = (root, id) => root.querySelector(`[id="${id}"]`);
const tidyHtml = (blocks) => {                                                       // 先在樣板裡整理好再放進頁面，圖片才不會用錯的設定先抓一次
  const t = document.createElement('template'); t.innerHTML = blocksToHtml({ title: '', blocks }, { asset: (id) => 'chizu:blob/' + id });
  for (const img of t.content.querySelectorAll('img')) { img.loading = 'lazy'; img.decoding = 'async'; img.referrerPolicy = 'no-referrer'; const own = /^chizu:blob\/(.+)$/.exec(img.getAttribute('src') || ''); if (own) { img.dataset.own = own[1]; img.removeAttribute('src'); } }
  for (const a of t.content.querySelectorAll('a[href]')) { if (/^#/.test(a.getAttribute('href')) && !a.getAttribute('href').startsWith('#/')) a.removeAttribute('href'); else { a.target = '_blank'; a.rel = 'noopener noreferrer'; } }
  for (const tb of t.content.querySelectorAll('table')) { const w = document.createElement('div'); w.className = 'cw-tb'; tb.replaceWith(w); w.append(tb); } return t.content;
};

/** 文章本體。內容只在換文章時重畫；畫線、翻譯直接加在上面，圖片不會重新載入 */
function Body({ clip, mode, box, onReady }) {
  const items = clip.trans?.items || {}, only = mode === 'to', shown = useMemo(() => (only ? swapped(clip.blocks, items) : clip.blocks), [clip.blocks, only, only && clip.trans]);
  useLayoutEffect(() => {
    const el = box.current; el.replaceChildren(tidyHtml(shown)); let live = true;
    for (const img of el.querySelectorAll('img')) { const gone = () => { const f = img.closest('figure') || img; f.classList?.add('is-gone'); }; img.addEventListener('error', gone); if (img.dataset.own) blobs.url(img.dataset.own).then((u) => { if (!live) return; if (u) img.src = u; else gone(); }); }
    return () => { live = false; };
  }, [shown]);
  useLayoutEffect(() => { const el = box.current; if (only) clear(el); else paint(el, clip.marks || []); onReady?.(); }, [shown, clip.marks, only]);
  useLayoutEffect(() => {
    const el = box.current; for (const x of el.querySelectorAll('[data-tr]')) x.remove(); if (mode !== 'both') { onReady?.(); return; }
    for (const p of partsOf(clip.blocks)) { const t = items[p.id], at = t && byAttr(el, p.id); if (!at) continue; const li = /^(LI|FIGURE|DETAILS)$/.test(at.nodeName), n = document.createElement(li ? 'span' : 'p'); n.dataset.tr = ''; n.className = 'cw-tr'; n.textContent = t; if (li) at.append(n); else at.after(n); } onReady?.();
  }, [shown, mode, clip.trans]);
  return html`<div class="cw-body" ref=${box} lang=${only ? clip.trans?.to : clip.lang || undefined} data-no-hans="" />`;
}

/** 點到一處畫線：換顏色、寫批註、刪掉 */
function MarkCard({ id, mid, close, focus }) {
  const m = lookClip(id)?.marks?.find((x) => x.id === mid), [note, setNote] = useState(m?.note || ''), ref = useRef(note); ref.current = note;
  const keep = () => { const now = store.peek(id)?.marks?.find((x) => x.id === mid); if (now && ref.current.trim() !== (now.note || '')) setMark(id, mid, { note: ref.current.trim() }, '寫批註'); }; useEffect(() => keep, []);
  if (!m) return null; const drop = () => { dropMark(id, mid); close(); toast('畫線刪掉了', { undo: true }); };
  return html`<div class=${cx('mk-pop', 't-' + m.color)}><blockquote>${m.text}</blockquote><div class="mk-r"><${Colors} value=${m.color} onPick=${(color) => setMark(id, mid, { color }, '換顏色')} /><span class="is-end" /><${Seg} size="s" label="樣式" value=${m.type} onChange=${(type) => setMark(id, mid, { type }, '換樣式')} options=${[{ v: 'highlight', icon: 'highlighter', title: '螢光筆' }, { v: 'underline', icon: 'underline', title: '底線' }]} /></div>
    <${Area} rows=${3} auto=${focus} value=${note} onInput=${setNote} placeholder="寫一句想法" aria-label="批註" />
    <div class="mk-r"><${Btn} size="s" icon="copy" onClick=${() => { copyText(m.text); toast('複製好了', { icon: 'check' }); }}>複製</${Btn}><${Btn} size="s" icon="cards" onClick=${() => { close(); toCard(m.text, note.trim()).catch(oops); }}>做成卡片</${Btn}><${IconBtn} n="trash-2" label="刪掉" class="is-end" onClick=${drop} /><${Btn} size="s" onClick=${close}>好</${Btn}></div></div>`;
}
const openMark = (id, mid, anchorAt, focus) => popover(anchorAt, ({ close }) => html`<${MarkCard} id=${id} mid=${mid} close=${close} focus=${focus} />`, { width: 340 });

/** 旁邊空白處的批註：對齊畫線那一行，靠太近就往下讓 */
function Margin({ clip, box, tick, onOpen }) {
  const ref = useRef(), [tops, set] = useState({}), notes = (clip.marks || []).filter((m) => m.note);
  useLayoutEffect(() => { const host = ref.current, el = box.current; if (!host || !el) return; const base = host.getBoundingClientRect().top, out = {}; const list = notes.map((m) => ({ id: m.id, y: (el.querySelector(`mark[data-m="${m.id}"]`)?.getBoundingClientRect().top ?? NaN) - base })).filter((x) => !Number.isNaN(x.y)).sort((a, b) => a.y - b.y); let floor = -Infinity; for (const x of list) { const h = host.querySelector(`[data-n="${x.id}"]`)?.offsetHeight || 60, y = Math.max(x.y - 4, floor); out[x.id] = y; floor = y + h + 10; } if (JSON.stringify(out) !== JSON.stringify(tops)) set(out); });
  return html`<aside class="cw-margin" ref=${ref} aria-label="批註">${notes.map((m) => html`<button type="button" key=${m.id} data-n=${m.id} class=${cx('cw-mn', 't-' + m.color)} style=${tops[m.id] === undefined ? { visibility: 'hidden' } : { transform: `translateY(${tops[m.id]}px)` }} onClick=${(e) => onOpen(m.id, e.currentTarget)}>${m.note}</button>`)}</aside>`;
}

function Head({ clip }) {
  const l = letterOf(clip.url || clip.title, clip.site), day = dayText(clip.published);
  return html`<header class="cw-head"><p class="cw-site">${clip.url ? html`<a href=${clip.url} target="_blank" rel="noopener noreferrer"><span class=${'cw-ico t-' + l.tone} aria-hidden="true">${l.letter}</span>${clip.site || hostOf(clip.url)}<${Icon} n="arrow-up-right" /></a>` : html`<span>${clip.site || '貼上的內容'}</span>`}${day && html`<time>${day}</time>`}</p><h1 data-no-hans="">${clip.title}</h1><p class="cw-by">${[clip.byline, hasText(clip) && `${minutesOf(clip)} 分鐘`, clip.part && '只剪了選取的部分', `${fmtAgo(clip.createdAt)}剪下`].filter(Boolean).join('・')}</p>${clip.tags?.length > 0 && html`<div class="cz-chips">${clip.tags.map((t) => html`<a key=${t} class="cz-chip" href=${'#/clipper?tag=' + encodeURIComponent(t)}><span>#${t}</span></a>`)}</div>`}</header>`;
}

/** 還沒有內容：把真的做得到的路都放上來 */
function Bare({ clip }) {
  const [busy, set] = useState(false), pane = usePane(), take = async () => { set(true); try { const { fetchPage } = await import('./take.mjs'), { refreshClip } = await import('./data.mjs'); refreshClip(clip.id, await fetchPage(clip.url)); toast('內容補好了', { icon: 'check-circle' }); } catch (e) { toast(e.message, { tone: 'warn', ms: 5000 }); } set(false); };
  const paste = async () => { const { openPaste } = await import('./add.mjs'); openPaste({ clip }); };
  return html`<div class="cw-bare"><${Empty} icon="file-text" title="現在只有網址" text="網站通常不讓別的網頁直接讀它的內容。打開那一頁，全選複製後貼回來，就能在這裡讀、畫線。" />
    <div class="cw-bare-a"><a class="cz-btn is-soft" href=${clip.url} target="_blank" rel="noopener noreferrer"><${Icon} n="arrow-up-right" /><span>打開那一頁</span></a><${Btn} kind="primary" icon="clipboard-paste" onClick=${paste}>貼上內容</${Btn}></div>
    <p class="cw-bare-m"><button type="button" class="cz-link" disabled=${busy} onClick=${take}>${busy ? '正在抓…' : '試著直接抓'}</button><button type="button" class="cz-link" onClick=${() => pane.go('#/clipper/ways')}>裝一顆按鈕，以後一按就剪</button></p></div>`;
}

export function Reader({ id, query = {}, back }) {
  const clip = lookClip(id), pane = usePane(), box = useRef(), scroll = useRef(), wrap = useRef(), size = useSize(wrap), [tick, setTick] = useState(0), [mode, setMode] = useState(query.show === 'to' ? 'to' : 'from'), [tr, setTr] = useState(null), ac = useRef(), live = !!clip && !clip.deletedAt, body = live && hasText(clip);
  const fs = settings.get('clipper.fs', 1), serif = settings.get('clipper.serif', false), wide = (size?.w || 0) >= 740, hasNotes = clip?.marks?.some((m) => m.note);
  const [at, drop] = useSelection((s) => (box.current && mode !== 'to' ? readSelection(box.current, s) : null), body);
  usePlace(live ? { title: `剪藏「${clip.title}」`, ids: [id], text: () => at?.text || textOf(clip).slice(0, 8000) } : null);
  const mark = (type, color, note) => { if (!at) return; const mid = addMark(id, { from: at.from, to: at.to, text: at.text, type, color }), rect = at.rect; drop(); if (note) setTimeout(() => openMark(id, mid, { x: (rect.left + rect.right) / 2, y: rect.bottom + 6 }, true), 30); };
  const flash = (from, to) => { const el = box.current, map = mapArticle(el), spots = rectsOf(map, from, to); if (!spots.length) return; const s = scroll.current, top = s.getBoundingClientRect().top; s.scrollTo({ top: s.scrollTop + spots[0].top - top - s.clientHeight * 0.3, behavior: reduced.value ? 'auto' : 'smooth' }); const base = wrap.current.getBoundingClientRect(); for (const r of spots.slice(0, 40)) { const i = document.createElement('i'); i.className = 'cw-flash'; Object.assign(i.style, { left: r.left - base.left + 'px', top: r.top - base.top + 'px', width: r.right - r.left + 'px', height: r.bottom - r.top + 'px' }); wrap.current.append(i); setTimeout(() => i.remove(), 2400); } };
  const jump = (q) => { const f = () => { const text = mapArticle(box.current).text, m = q.mark && clip.marks.find((x) => x.id === q.mark), spot = m ? anchor(text, m) : findQuote(text, q.text, q.from || 0); if (spot) flash(spot.from, spot.to); else toast('在這一篇裡找不到那一句，內容可能更新過了。', { tone: 'warn' }); }; if (mode === 'to') { setMode('from'); setTimeout(f, 60); } else f(); };
  useEffect(() => { if (!body) return; const s = scroll.current; const t = setTimeout(() => { if (query.mark || query.q) jump({ mark: query.mark, text: query.q }); else if (clip.progress > 0.02 && clip.progress < 0.97 && clip.state !== 'read') s.scrollTop = clip.progress * (s.scrollHeight - s.clientHeight); }, 60); return () => clearTimeout(t); }, [id, body, query.mark, query.q]);
  useEffect(() => { setMode('from'); setTr(null); return () => ac.current?.abort(); }, [id]);
  const later = useRef(0), onScroll = (e) => { const s = e.currentTarget, p = s.scrollTop / Math.max(1, s.scrollHeight - s.clientHeight); clearTimeout(later.current); later.current = setTimeout(() => keepPlace(id, Math.min(1, p)), 500); };
  const read = () => { const on = clip.state !== 'read'; setState(id, on ? 'read' : 'new'); toast(on ? '讀過了' : '放回還沒讀', { undo: true, icon: on ? 'check-circle' : 'book-open' }); };
  const translate = async () => {
    if (tr) { ac.current?.abort(); return; } if (doneOf(clip)) { setMode(mode === 'from' ? 'both' : 'from'); return; } setMode('both'); ac.current = new AbortController(); setTr([0, partsOf(clip.blocks).length]);
    try { const { translateClip } = await import('./trans.mjs'), left = await translateClip(id, { signal: ac.current.signal, onStep: (a, b) => setTr([a, b]) }); if (left) toast(`有 ${left} 段沒有翻好，再按一次翻譯會接著翻`, { tone: 'warn' }); }
    catch (e) { if (e.name !== 'AbortError') { if (e.code === 'none') { setMode('from'); needModel(); } else { toast(e.message, { tone: 'warn', ms: 5000 }); if (!store.peek(id)?.trans) setMode('from'); } } } setTr(null);
  };
  const needModel = async () => { if (await confirm({ title: '現在還沒有可以翻譯的方式', text: '需要先連接一個模型，或用有內建翻譯的瀏覽器（新版的 Chrome、Edge 電腦版）。', ok: '去連接模型' })) pane.go('#/agents/models'); };
  const ask = async (first) => { const { openAsk } = await import('./ask.mjs'); openAsk(clip, { first, onQuote: (s, close) => { if (pane.size === 'narrow') close(); jump({ text: s.text, from: s.from }); } }); };
  useHotkey('t', () => body && translate()); useHotkey('m', () => live && read());
  if (!live) return html`<${Page} title="剪藏" back=${back}><${Empty} icon="scissors" title="這份剪藏已經不在了" text="可能刪掉了。垃圾桶裡 30 天內還找得回來。" action=${html`<${Btn} onClick=${() => pane.go('#/clipper')}>回剪藏</${Btn}>`} /></${Page}>`;
  const acts = async (name, ...a) => { try { (await import('./more.mjs'))[name](clip, ...a); } catch (e) { oops(e); } };
  const more = () => [
    { label: clip.state === 'read' ? '放回還沒讀' : '標成讀過了', icon: 'check-circle', run: read }, body && { label: '閱讀的樣子', icon: 'a-large-small', sub: [{ label: '字大一點', icon: 'a-arrow-up', disabled: fs >= 1.4, run: () => settings.set('clipper.fs', +(fs + 0.1).toFixed(1)) }, { label: '字小一點', icon: 'a-arrow-down', disabled: fs <= 0.8, run: () => settings.set('clipper.fs', +(fs - 0.1).toFixed(1)) }, { label: '明體', icon: 'type', checked: serif, run: () => settings.set('clipper.serif', !serif) }, { label: '用書的方式一頁一頁讀', icon: 'book-open', run: () => pane.go('#/reader/' + id) }] }, '-',
    body && clip.marks?.length > 0 && { label: '把畫線整理成筆記', icon: 'highlighter', run: () => acts('marksToNote') }, body && { label: '整篇變成筆記', icon: 'notebook-text', run: () => acts('toNote') }, { label: '加到研究室當來源', icon: 'flask', run: () => acts('toSource') }, { label: '改標題、作者、標籤…', icon: 'pencil', run: () => acts('editInfo') }, '-',
    clip.url && { label: '檢查原文與連結', icon: 'link', run: () => acts('openHealth') }, body && { label: '把圖片存進這台裝置', icon: 'image-down', run: () => acts('saveImages') }, { label: '下載成檔案', icon: 'download', run: () => acts('exportClip') }, clip.url && { label: '複製網址', icon: 'copy', run: () => { copyText(clip.url); toast('網址複製好了', { icon: 'check' }); } }, '-',
    { label: '刪除', icon: 'trash', danger: true, run: () => { store.remove(id, { label: '刪除剪藏' }); toast('已移到垃圾桶', { undo: true, icon: 'trash' }); pane.go('#/clipper', { replace: true }); } }];
  const marks = clip.marks?.length || 0, list = (e) => acts('openMarks', { jump: (mid) => jump({ mark: mid }), open: (mid, a) => openMark(id, mid, a) });
  return html`<${Page} class="cw-page" title="" back=${back} scrollRef=${scroll} onScroll=${onScroll} more=${more} actions=${html`${body && html`<${Btn} size="s" kind="plain" icon="languages" class=${cx(mode !== 'from' && 'is-lit')} aria-pressed=${mode !== 'from'} onClick=${translate}>${tr ? '停止' : '翻譯'}</${Btn}><${Btn} size="s" kind="plain" icon="message-circle-question" onClick=${() => ask()}>提問</${Btn}>`}${marks > 0 && html`<${Btn} size="s" kind="plain" icon="highlighter" aria-label=${`${marks} 處畫線`} onClick=${list}>${marks}</${Btn}>`}`}>
    <div class=${cx('cw-wrap', wide && hasNotes && mode !== 'to' && 'has-margin', serif && 'is-serif')} ref=${wrap} style=${{ '--cw-fs': fs }}>
      <article class="cw-art"><${Head} clip=${clip} />
        ${clip.check && isBroken(clip.check) && html`<${Note} tone="warn" action=${html`<${Btn} size="s" onClick=${() => acts('openHealth')}>找找看</${Btn}>`}>原文${STATES[clip.check.state].name}。這裡留的這一份還在。</${Note}>`}
        ${body && (clip.trans || tr) && html`<div class="cw-tbar"><${Seg} size="s" label="看哪一種" value=${mode} onChange=${setMode} options=${[{ v: 'from', label: '原文' }, { v: 'both', label: '對照' }, { v: 'to', label: '譯文' }]} />${tr && html`<span class="cw-tbar-p"><${Spinner} size=${14} />${tr[0]}／${tr[1]} 段</span>`}</div>`}
        ${body ? html`<div onClick=${(e) => { const m = e.target.closest?.('mark[data-m]'); if (m && !String(getSelection())) { e.preventDefault(); openMark(id, m.dataset.m, m); return; } const img = e.target.closest?.('img'); if (img && !e.target.closest('a')) lightbox([{ url: img.currentSrc || img.src, caption: img.alt }]); }} onKeyDown=${(e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('mark[data-m]')) { e.preventDefault(); openMark(id, e.target.dataset.m, e.target); } }}><${Body} clip=${clip} mode=${mode} box=${box} onReady=${() => setTick((n) => n + 1)} /></div>
          <footer class="cw-end"><${Btn} icon=${clip.state === 'read' ? 'rotate-ccw' : 'check'} onClick=${read}>${clip.state === 'read' ? '放回還沒讀' : '讀完了'}</${Btn}>${clip.state !== 'read' && html`<small>M</small>`}</footer>` : html`<${Bare} clip=${clip} />`}
        <${Relations} id=${id} /></article>
      ${body && wide && hasNotes && mode !== 'to' && html`<${Margin} clip=${clip} box=${box} tick=${tick} onOpen=${(mid, a) => openMark(id, mid, a, true)} />`}
    </div>
    ${at && html`<${SelectBar} at=${{ ...at, source: clip.title }} onMark=${(type, color) => mark(type, color)} onNote=${() => mark('highlight', settings.peek('reader.color', 'cheese'), true)} more=${[{ label: '問問看這一段', icon: 'message-circle-question', run: () => { const t = at.text; drop(); ask(`「${t.slice(0, 200)}」這一段是什麼意思？`); } }]} />`}
  </${Page}>`;
}
