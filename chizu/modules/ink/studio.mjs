// 一本手寫本：筆盒、紙、頁面。紙面的事交給 engine/sheet.mjs，這裡管存檔、換紙、錄音、回放和各種「變成…」。
import { html, useEffect, useLayoutEffect, useRef, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { snapshot } from '../../core/versions.mjs';
import { usePane, useBare, go } from '../../core/router.mjs';
import { fmtClock } from '../../core/time.mjs';
import { IconBtn, Btn, EditText, menu, toast, prompt, confirm, download, sheet as openSheet, inField, pickFiles, removeObject, useNow, useFileDrop, cx } from '../../core/ui.mjs';
import { usePlace } from '../../ai/context.mjs';
import { Sheet } from './engine/sheet.mjs';
import { boxOfAll } from './engine/strokes.mjs';
import { clamp } from '../../canvas/geom.mjs';
import { PAGE_H, hOf } from './engine/paper.mjs';
import { Palette, boxNow, toolOf, useTool, askClear } from './box.mjs';
import { SelectBar } from './selbar.mjs';
import { pagesOf, savePages, newPage, inkTitle, saveTemplate, pagesFromFiles, wordsOf } from './data.mjs';
import { rec, consent, startRec, stopRec, pauseRec, resumeRec, secondsNow } from './rec.mjs';
import { heardAt, written } from './replay.mjs';
import { PlayBar } from './playbar.mjs';
import { PageList, paperSheet, readSheet, mindSheet, habitSheet } from './sheets.mjs';

const WIDE = ['pen0', 'pen1', 'pen2', 'light', '-', 'rubber', 'lasso', 'text'], SLIM = ['pen0', 'pen1', 'pen2', 'light', 'rubber', 'lasso'], KEYS = { 1: 'pen0', 2: 'pen1', 3: 'pen2', h: 'light', e: 'rubber', l: 'lasso', t: 'text' };
const rid = ({ endless, ...p }) => ({ ...newPage(p), ...(endless && { endless }) });

function RecBar() {
  const r = rec.value; useNow(250); const level = Math.round((r?.paused ? 0 : r?.ctl.level?.() || 0) * 100);
  return html`<div class="ik-rec" role="status"><i class=${cx('ik-dot', r.paused && 'is-off')}></i><b>${r.paused ? '暫停中' : '正在錄音'}</b><span class="num">${fmtClock(Math.floor(secondsNow()))}</span><span class="ik-level" aria-hidden="true"><i style=${{ width: level + '%' }}></i></span><${IconBtn} n=${r.paused ? 'mic' : 'pause'} label=${r.paused ? '繼續錄' : '暫停'} onClick=${r.paused ? resumeRec : pauseRec} /><${Btn} size="s" kind="danger" icon="square" busy=${r.stopping} onClick=${() => stopRec()}>停</${Btn}></div>`;
}

export function Studio({ note, query }) {
  const pane = usePane(), narrow = pane.size === 'narrow', id = note.id, scroller = useRef(), host = useRef(), sheet = useRef(null), dirty = useRef(false), timer = useRef(0), saved = useRef(note.blocks), tap = useRef(null), kept = useRef(false), label = useRef('手寫'), root = useRef();
  const [, tick] = useState(0), [cur, setCur] = useState(0), [zoom, setZoom] = useState(1), [sel, setSel] = useState(null), [play, setPlay] = useState(null), [list, setList] = useState(false), [tool, setTool] = useTool(WIDE), r = rec.value, side = settings.get('ink.side', 'left');
  useBare(true); usePlace({ title: inkTitle(note), ids: [id], text: () => wordsOf(pagesOf(note)) || '這是手寫的筆記，還沒有變成文字。' });
  const pages = sheet.current?.pages || pagesOf(note), page = pages[Math.min(cur, pages.length - 1)], recordings = note.recordings || [];

  // ---------- 存檔 ----------
  const flush = () => { clearTimeout(timer.current); const s = sheet.current; if (!s || !dirty.current) return; dirty.current = false; savePages(id, s.pages, label.current); saved.current = store.peek(id)?.blocks; };
  const soon = (_, info) => {
    label.current = info?.label || '手寫'; if (!kept.current) { kept.current = true; if (wordless(pagesOf(note))) snapshot(id, '開始寫之前').catch(() => {}); }
    dirty.current = true; clearTimeout(timer.current); timer.current = setTimeout(() => (sheet.current?.hand.active ? soon(_, info) : flush()), 900);
  };
  const frame = () => (narrow ? { margin: { x: 0, top: 0, bottom: 90 }, gap: 10 } : { margin: { x: 12, top: 14, bottom: 90 }, gap: 18 });
  useLayoutEffect(() => {
    const el = scroller.current, s = sheet.current = new Sheet(host.current, {
      scroller: el, zoomable: true, ...frame(), width: () => (el.clientWidth < 600 ? el.clientWidth : Math.min(el.clientWidth - 24, 940)), newPage: (p) => ({ ...newPage({ paper: p.paper, tone: p.tone }), endless: true }),
      onChange: soon, onState: () => tick((n) => n + 1), onSelect: (x) => setSel(x ? { x, at: x.rect } : null), onTap: (x) => tap.current?.(x), onFinger: () => toast('用過觸控筆之後，手指只負責捲動。', { icon: 'pen-line', action: { label: '手指也要寫', run: () => { settings.set('ink.finger', 'draw'); sheet.current?.hand.mode(); } } }),
      onView: () => { const n = s.current(); setCur(n); setZoom(s.zoom); const p = s.pages[n]; if (p) lastSeen(id, p.id); }, paintBg: async (p, w) => (await import('./backdrop.mjs')).paintBackdrop(p, w)
    });
    s.setPages(pagesOf(note)); s.need(); const from = query?.page ? s.pages[+query.page - 1]?.id : settings.peek('ink.at', {})[id]; if (from && s.page(from)) s.goPage(from, false); setCur(s.current());
    const hide = () => document.hidden && flush(); addEventListener('pagehide', flush); document.addEventListener('visibilitychange', hide);
    return () => { flush(); removeEventListener('pagehide', flush); document.removeEventListener('visibilitychange', hide); s.destroy(); sheet.current = null; };
  }, []);
  useEffect(() => { const s = sheet.current; Object.assign(s.opt, frame()); s.resized(); }, [narrow, list]);
  useLayoutEffect(() => { sheet.current?.setTool(toolOf(boxNow(), tool)); });
  // 別的地方（時光機、同步、另一格畫面）改了內容：正在寫就先存自己的，不然換成新的
  useEffect(() => { if (note.blocks === saved.current || dirty.current) return; saved.current = note.blocks; sheet.current.setPages(pagesOf(note)); }, [note.blocks]);

  // ---------- 頁面 ----------
  const s = sheet.current, commit = (next, name) => sheet.current.commit(next, name), swap = (p, patch, name) => commit(sheet.current.pages.map((x) => (x.id === p.id ? { ...x, ...patch } : x)), name);
  const like = (p) => ({ ...newPage({ paper: p?.bg ? 'line' : p?.paper || '', tone: p?.tone, h: p?.bg || p?.endless ? PAGE_H : p?.h }), ...(note.endless && { endless: true }) });
  const addAfter = (i, made) => { const l = sheet.current.pages, put = made || [like(l[i])]; commit([...l.slice(0, i + 1), ...put, ...l.slice(i + 1)], put.length > 1 ? '加進頁面' : '加一頁'); requestAnimationFrame(() => sheet.current?.goPage(put[0].id)); };
  const dropPage = (p) => { const l = sheet.current.pages; commit(l.length > 1 ? l.filter((x) => x.id !== p.id) : [like(p)], '刪掉一頁'); toast('刪掉一頁了', { action: { label: '復原', run: () => sheet.current?.undo() } }); };
  const bring = async (files) => { files ||= await pickFiles({ accept: 'application/pdf,image/*', multiple: true }); if (!files?.length) return; try { addAfter(cur, (await pagesFromFiles(files)).map((p) => ({ ...p, ...(note.endless && { endless: true }) }))); } catch (e) { toast(e.message, { tone: 'bad' }); } };
  const keepTpl = async (l) => { const t = await prompt({ title: '存成模板', label: '名稱', value: note.title || '', placeholder: '例如：上課筆記', ok: '存起來' }); if (t?.trim()) { saveTemplate(t.trim(), l, note.endless); toast('存好了，在「手寫」第一頁的紙堆裡'); } };
  const file = async (type, p) => { const name = `${inkTitle(note)}${type === 'pdf' ? '' : sheet.current.pages.length > 1 ? ' ' + (sheet.current.pages.indexOf(p) + 1) : ''}`, stop = toast('正在做檔案…', { ms: 60000 }); try { const m = await import('./export.mjs'); if (type === 'pdf') download(await m.toPDF(sheet.current.pages, { title: inkTitle(note) }), name + '.pdf'); else if (type === 'svg') download(await m.toSVG(p), name + '.svg', 'image/svg+xml'); else download(await m.toImage(p, { width: 2000 }), name + '.png'); stop?.(); } catch (e) { stop?.(); toast(e.message, { tone: 'bad' }); } };
  const pageMenu = (e, p, i) => menu(e.currentTarget || e, [{ label: '在後面加一頁', icon: 'file-plus', run: () => addAfter(i) }, { label: '複製這一頁', icon: 'copy', run: () => addAfter(i, [rid(p)]) }, { label: '往前移', icon: 'arrow-up', disabled: !i, run: () => shift(i, -1) }, { label: '往後移', icon: 'arrow-down', disabled: i === pages.length - 1, run: () => shift(i, 1) }, '-', { label: '這一頁存成圖片', icon: 'image-down', run: () => file('png', p) }, { label: '這一頁存成模板', icon: 'stamp', run: () => keepTpl([p]) }, '-', { label: '擦掉這一頁', icon: 'eraser', disabled: !p.strokes?.length, run: async () => (await askClear(p.strokes.length)) && swap(p, { strokes: [], content: undefined }, '擦掉整頁') }, { label: '刪除這一頁', icon: 'trash-2', danger: true, run: () => dropPage(p) }], { title: `第 ${i + 1} 頁` });
  const shift = (i, d) => { const l = sheet.current.pages.slice(), [x] = l.splice(i, 1); l.splice(i + d, 0, x); commit(l, '換順序'); };
  const showPages = () => { if (!narrow) return setList(!list); openSheet(({ close }) => html`<${Sheeted} ...${{ sheet, tick: list, cur }} go=${(x) => { close(); sheet.current.goPage(x); }} change=${commit} open=${pageMenu} add=${() => { close(); addAfter(sheet.current.pages.length - 1); }} />`, { title: '頁面', size: 'm' }); };
  const papers = () => paperSheet(page, { many: pages.length > 1, endless: note.endless, onPick: (patch, scope) => commit(sheet.current.pages.map((x) => ((scope === 'all' || x.id === page.id) && !x.bg ? { ...x, ...patch } : x)), '換紙'), onEndless: (v) => { store.update(id, { endless: v || undefined }, { label: v ? '改成無限長' : '改成一頁一頁', undo: false }); sheet.current.show(sheet.current.pages.map(({ endless, ...x }) => (v ? { ...x, endless: true } : { ...x, h: Math.max(x.h, hOf(200)) }))); } });

  // ---------- 錄音與回放 ----------
  const mine = r?.owner === id, record = async () => { const c = await consent(); if (!c) return; try { await startRec({ owner: id, title: inkTitle(note), back: '#/ink/' + id, others: c.others }); } catch (e) { toast(e.message, { tone: 'bad' }); } };
  const replay = (start) => { if (!written(sheet.current.pages).length) return toast('還沒有寫字，沒有東西可以回放。'); setSel(null); setPlay(start || { rec: recordings.at(-1) || null, sec: 0 }); };
  const dropRec = async (x, close) => { if (!(await confirm({ title: '刪除這段錄音？', text: '字會留著，只刪掉聲音。', ok: '刪除', danger: true }))) return; close(); store.update(id, (n) => ({ recordings: (n.recordings || []).filter((y) => y.id !== x.id) }), { label: '刪除錄音' }); toast('錄音刪掉了', { undo: true }); };

  // ---------- 變成… ----------
  const place = (items, on, text) => { const b = boxOfAll(items), size = Math.round(clamp((b.h / text.split('\n').length) * 0.55, 22, 64)), gone = new Set(items), x = Math.round(clamp(b.x, 10, 760)), t = { b: 'text', c: 'ink', s: size, x, y: Math.round(b.y), w: Math.round(Math.min(Math.max(b.w * 1.15, 260), 990 - x)), p: [], t: Date.now(), text }; sheet.current.selection?.close(); swap({ id: on }, { strokes: [...sheet.current.page(on).strokes.filter((q) => !gone.has(q)), t] }, '換成打字'); };
  const words = (items, on) => readSheet(items, { note, onPlace: (t) => place(items, on, t) }), whole = () => { const l = page.strokes || []; if (!l.length) return toast('這一頁還是空的。'); readSheet(l, { note, onKeep: (content) => { swap(page, { content }, '記下認出來的字'); toast('這一頁現在搜得到了'); } }); };
  const extras = sel && [{ icon: 'type', label: '變成文字', run: (x) => words(x.items, x.id) }, { icon: 'ellipsis', label: narrow ? '更多' : '其他', run: (x) => { const heard = x.items.map((q) => heardAt(recordings, q)).find(Boolean); menu(document.querySelector('.ik-selbar'), [heard && { label: '聽寫這裡的時候', icon: 'volume-2', run: () => replay({ rec: heard.rec, sec: heard.sec }) }, { label: '變成算式', icon: 'sigma', run: () => readSheet(x.items, { math: true, note }) }, { label: '變成心智圖', icon: 'network', run: () => mindSheet(x.items, note) }, { label: '存成圖片', icon: 'image-down', run: async () => download(await (await import('./export.mjs')).cropImage(x.items), inkTitle(note) + '.png') }, { label: '搬到新的一頁', icon: 'file-plus', run: () => { const items = x.items, gone = new Set(items), from = x.id; x.close(); const l = sheet.current.pages, i = l.findIndex((p) => p.id === from), made = { ...like(l[i]), strokes: items }; commit([...l.slice(0, i).concat({ ...l[i], strokes: l[i].strokes.filter((q) => !gone.has(q)) }), made, ...l.slice(i + 1)], '搬到新的一頁'); requestAnimationFrame(() => sheet.current?.goPage(made.id)); } }]); } }];
  const more = (e) => menu(e.currentTarget, [
    narrow && { label: '頁面', icon: 'files', run: showPages }, narrow && !r && { label: '邊寫邊錄音', icon: 'mic', run: record }, narrow && { label: '直尺', icon: 'ruler', checked: !!s?.ruler, run: () => s.toggleRuler() }, narrow && { label: '在紙上打字', icon: 'type', run: () => setTool('text') }, narrow && '-',
    { label: '紙張', icon: 'notebook-text', run: papers }, { label: '加進 PDF 或圖片', icon: 'file-up', run: () => bring() }, { label: recordings.length ? '聽錄音、回放' : '回放書寫過程', icon: 'play', run: () => replay() }, '-',
    { label: '這一頁變成…', icon: 'scan-text', sub: [{ label: '文字', icon: 'type', run: whole }, { label: '心智圖', icon: 'network', run: () => mindSheet(page.strokes || [], note) }, { label: '算式', icon: 'sigma', run: () => ((page.strokes || []).length ? readSheet(page.strokes, { math: true, note }) : toast('這一頁還是空的。')) }] },
    { label: '存成檔案', icon: 'download', sub: [{ label: 'PDF（全部頁面）', icon: 'file-text', run: () => file('pdf') }, { label: '圖片（這一頁）', icon: 'image', run: () => file('png', page) }, { label: 'SVG（這一頁）', icon: 'pen-tool', run: () => file('svg', page) }] }, { label: '整本存成模板', icon: 'stamp', run: () => keepTpl(sheet.current.pages) }, '-',
    { label: '寫字的習慣', icon: 'sliders-horizontal', run: () => habitSheet(() => { sheet.current?.hand.mode(); tick((n) => n + 1); }) }, { label: '在筆記裡打開', icon: 'square-arrow-out-up-right', run: () => { flush(); pane.go('#/notes/' + id); } }, { label: '刪除這一本', icon: 'trash-2', danger: true, run: () => { flush(); removeObject(store.peek(id)); go('#/ink', { replace: true }); } }
  ].filter(Boolean));
  useEffect(() => {
    const key = (e) => {
      if (!root.current?.offsetParent || inField(e.target) || e.target.closest?.('.cz-sheet, .cz-pop, [role=dialog], [role=menu]')) return; const q = sheet.current, k = e.key.toLowerCase(), cmd = e.ctrlKey || e.metaKey, did = (fn) => { e.preventDefault(); e.stopPropagation(); fn(); };
      if (cmd && (k === 'z' || k === 'y')) return did(() => (k === 'y' || e.shiftKey ? q.redo() : q.undo())); if (cmd && ['=', '+', '-', '0'].includes(k)) return did(() => q.zoomTo(k === '0' ? 1 : q.zoom * (k === '-' ? 0.8 : 1.25)));
      if (e.altKey || cmd) return; if (q.selection && (k === 'delete' || k === 'backspace')) return did(() => q.selection.remove()); if (k === 'escape') return q.selection?.close(); if (k === 'r') return did(() => q.toggleRuler()); if (KEYS[k]) did(() => setTool(KEYS[k]));
    };
    const paste = (e) => { const f = [...(e.clipboardData?.files || [])].filter((x) => /^image\/|pdf$/.test(x.type)); if (f.length && root.current?.offsetParent && !inField(e.target)) { e.preventDefault(); bring(f); } };
    // 先攔下來：不然整個 App 的「復原上一步」會跟著跑一次，把整本退回去
    addEventListener('keydown', key, true); addEventListener('paste', paste); return () => { removeEventListener('keydown', key, true); removeEventListener('paste', paste); };
  }, [cur]);
  useFileDrop(root, { onDrop: (d) => d.files?.length && bring([...d.files]) });
  const pal = !play && html`<${Palette} dir=${narrow ? 'row' : 'col'} class="is-dock" tool=${tool} onTool=${setTool} items=${narrow ? SLIM : WIDE} onClear=${page?.strokes?.length ? async () => (await askClear(page.strokes.length)) && swap(page, { strokes: [], content: undefined }, '擦掉整頁') : null}>${!narrow && html`<${IconBtn} n="ruler" label="直尺" on=${!!s?.ruler} onClick=${() => s.toggleRuler()} />`}</${Palette}>`;
  return html`<div ref=${root} class=${cx('ik-studio', narrow ? 'is-narrow' : 'is-' + side, note.endless && 'is-endless', play && 'is-playing')}>
    <header class="ik-top"><${IconBtn} n="chevron-left" label="返回" onClick=${() => { flush(); pane.back(); }} /><${EditText} tag="h1" class="ik-name" value=${note.title || ''} placeholder=${inkTitle(note)} onSave=${(title) => store.update(id, { title: title.trim() }, { label: '改標題' })} /><span class="ik-grow"></span><${IconBtn} n="undo-2" label="復原" disabled=${!s?.past.length} onClick=${() => s.undo()} /><${IconBtn} n="redo-2" label="重做" disabled=${!s?.next.length} onClick=${() => s.redo()} />${!narrow && html`<${IconBtn} n="mic" label="邊寫邊錄音" disabled=${mine} onClick=${record} /><${IconBtn} n="files" label="頁面" on=${list} onClick=${showPages} />`}<${IconBtn} n="ellipsis" label="更多" onClick=${more} /></header>
    ${mine && html`<${RecBar} />`}
    <div class="ik-desk">${!narrow && pal}<div class="ik-view" ref=${scroller}><div class="ik-stage"><div ref=${host} tabindex="0" role="application" aria-label=${`手寫本，${pages.length} 頁`}></div>${sel && html`<${SelectBar} sel=${sel.x} at=${sel.at} extra=${extras} />`}</div>${!note.endless && html`<${Btn} kind="plain" class="ik-add" icon="plus" onClick=${() => addAfter(sheet.current.pages.length - 1)}>加一頁</${Btn}>`}</div>
      ${!narrow && list && html`<aside class="ik-side" aria-label="頁面"><${PageList} pages=${pages} current=${cur} onGo=${(x) => s.goPage(x)} onChange=${commit} onMenu=${pageMenu} /></aside>`}
      <div class="ik-pills">${Math.abs(zoom - 1) > 0.01 && html`<button type="button" class="ik-pill num cz-glass" onClick=${() => s.zoomTo(1)} aria-label="縮放回原本的大小">${Math.round(zoom * 100)}%</button>`}${pages.length > 1 && !play && html`<button type="button" class="ik-pill num cz-glass" onClick=${showPages} aria-label=${`第 ${cur + 1} 頁，共 ${pages.length} 頁`}>${cur + 1} / ${pages.length}</button>`}</div>
      ${play && html`<${PlayBar} sheet=${s} recordings=${recordings} start=${play} tapRef=${tap} close=${() => { tap.current = null; setPlay(null); }} onDelete=${dropRec} />`}</div>
    ${narrow && pal}</div>`;
}
const wordless = (pages) => pages.some((p) => p.strokes?.length);
// 記得每一本上次看到哪一頁
const lastSeen = (id, page) => { const m = settings.peek('ink.at', {}); if (m[id] === page) return; const { [id]: _, ...rest } = m; settings.set('ink.at', Object.fromEntries([...Object.entries(rest).slice(-30), [id, page]])); };
function Sheeted({ sheet, cur, go: to, change, open, add }) { const [, again] = useState(0), s = sheet.current; return html`<div class="ik-sheeted"><${PageList} w=${104} pages=${s.pages} current=${cur} onGo=${to} onChange=${(l, n) => { change(l, n); again((x) => x + 1); }} onMenu=${open} /><${Btn} block icon="plus" onClick=${add}>加一頁</${Btn}></div>`; }
