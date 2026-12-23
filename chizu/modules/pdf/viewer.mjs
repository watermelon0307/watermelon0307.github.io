// 看 PDF。平常只有紙，拿起筆才出現工具；讀到哪、畫了什麼、填了什麼都會自己記著。
import { html, useState, useEffect, useLayoutEffect, useMemo, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { usePane, useBare, go } from '../../core/router.mjs';
import { usePlace } from '../../ai/context.mjs';
import { IconBtn, Btn, Icon, Empty, Spinner, Input, menu, prompt, toast, useAsync, isTouch, cx } from '../../core/ui.mjs';
import { simplify, toPoints } from '../../canvas/ink.mjs';
import { packPoints } from '../../canvas/inkpack.mjs';
import { openPdf } from '../files/pdf.mjs';
import { bookOf, marksOf, addMark, savePlace, finishBook } from '../reader/data.mjs';
import { SelectBar, useSelection, openMark, oops } from '../reader/select.mjs';
import { createAloud, AloudBar } from '../reader/aloud.mjs';
import { trackReading } from '../reader/session.mjs';
import { createStage, selectedOn } from './stage.mjs';
import { createDraw, DRAG } from './draw.mjs';
import { hitMark, boundsOf, canMove, moved } from './marks.mjs';
import { pageText, quadsOf, joinLines, joinQuads, topOf } from './find.mjs';
import { fillLinks } from './forms.mjs';
import { fileOf, passOf, keepPass, replaceFile } from './save.mjs';
import { ToolBar, toolOf, prefs } from './bar.mjs';
import { pickStamp } from './sign.mjs';
import { Side } from './side.mjs';
import { Missing } from '../reader/missing.mjs';

const LIB = new URL('../../../vendor/pdfjs/pdf.min.mjs', import.meta.url).href, view = () => ({ night: false, two: false, zoom: 'auto', ...settings.get('pdf.view', {}) }), setView = (p) => settings.set('pdf.view', (v = {}) => ({ ...v, ...p }));
async function load(id) { const b = store.peek(id), got = await openPdf(await fileOf(b), { password: passOf(id) }); try { const lib = await import(LIB), first = (await got.doc.getPage(1)).getViewport({ scale: 1 }); return { id, blobId: b.blobId, lib, first, ...got }; } catch (e) { got.close(); throw e; } }

export default function Viewer({ id, query }) {
  useBare(true); const book = bookOf(id), [got, err, again] = useAsync(() => load(id), [id, book?.blobId]); useEffect(() => () => got?.close(), [got]);
  if (err?.code === 'password' || err?.code === 'wrong') return html`<${Locked} title=${titleOf(book)} wrong=${err.code === 'wrong'} onTry=${(p) => { keepPass(id, p); again(); }} />`;
  if (err?.code === 'nofile') return html`<div class="pf-wait"><${Missing} id=${id} home="#/pdf" onBack=${again} /></div>`;
  if (err) return html`<div class="pf-wait"><${Empty} icon="file-pdf" title="打不開這份 PDF" text=${err.message} action=${html`<${Btn} kind="soft" onClick=${() => go('#/pdf')}>回到 PDF</${Btn}><${Btn} kind="plain" onClick=${again}>再試一次</${Btn}>`} /></div>`;
  if (!got || got.id !== id || got.blobId !== book?.blobId) return html`<div class="pf-wait"><${Spinner} label="打開中" /></div>`; return html`<${Pdf} key=${got.blobId} id=${id} got=${got} query=${query || {}} />`;
}
function Locked({ title, wrong, onTry }) {
  const [p, set] = useState(''), pane = usePane(); return html`<form class="pf-wait pf-lock" onSubmit=${(e) => { e.preventDefault(); if (p) onTry(p); }}><div><${Icon} n="lock" /><h2>這份 PDF 有密碼</h2><p>${title}</p><${Input} type="password" value=${p} onInput=${set} placeholder="密碼" aria-label="密碼" auto aria-invalid=${wrong || undefined} />${wrong && html`<p class="is-bad" role="alert">密碼不對，再試一次。</p>`}<${Btn} kind="primary" block type="submit" disabled=${!p}>打開</${Btn}><${Btn} kind="plain" block onClick=${pane.back}>返回</${Btn}></div></form>`;
}

function Pdf({ id, got, query }) {
  const { doc, lib, first } = got, count = doc.numPages, pane = usePane(), book = bookOf(id), marks = marksOf(id), look = view(), box = useRef(), stage = useRef(), live = useRef({}), time = useRef(), saver = useRef({}), steps = useRef([]), ink = useRef({}), text = useRef('');
  const [pos, setPos] = useState(null), [bar, setBar] = useState(true), [side, setSide] = useState(null), [edit, setEdit] = useState(false), [which, setWhich] = useState(null), [stamp, setStamp] = useState(null), [placed, setPlaced] = useState(false), [find, setFind] = useState({ q: '', hits: [], at: -1 }), [scan, setScan] = useState(null), [asking, setAsking] = useState(''), [, bump] = useState(0), phone = pane.size === 'narrow', docked = pane.size === 'wide', tool = edit && which ? { ...toolOf(which, prefs()), ...(which === 'stamp' && stamp) } : null;
  live.current.tool = tool; live.current.marks = marks;

  // ── 位置 ──
  const flush = () => { clearTimeout(saver.current.t); const m = saver.current.m; saver.current.m = null; if (m) savePlace(id, m.place, m.pct); };
  live.current.moved = (m) => { setPos((p) => (p && p.page === m.page && p.scale === m.scale && p.mode === m.mode && p.end === m.end ? p : m)); if (!live.current.ready) return; time.current?.touch(); saver.current.m = m; clearTimeout(saver.current.t); saver.current.t = setTimeout(flush, 900); };
  const jump = (page, at) => { stage.current.go(page, { at }); if (!docked) setSide(null); };
  const showMark = (m) => { const b = boundsOf(m); if (!docked) setSide(null); stage.current.go(m.page, m.type === 'bookmark' ? { v: m.v || 0 } : { at: [b[0], b[3]], center: true }); if (m.type !== 'bookmark') stage.current.flash(m.page, m.quads || [b]); };
  live.current.tapped = (t) => {
    if (t.early) { if (tool && DRAG.includes(tool.kind)) return true; if (tool && t.page) { drop(t); return true; } const m = t.page && hitMark(marks, t.page, t.x, t.y, (t.touch ? 9 : 4) / t.scale); if (m) { stage.current.select(canMove(m) ? m : null); openMark(m.id, { anchor: { x: t.cx, y: t.cy }, onGone: () => stage.current?.select(null) }); return true; } if (stage.current.selected) { stage.current.select(null); setPlaced(false); return true; } return false; }
    if (phone && !edit) setBar((b) => !b);
  };
  useLayoutEffect(() => {
    const at = store.peek(id)?.place || {}, qp = +query.page || 0, s = stage.current = createStage(box.current, { lib, doc, first, start: qp ? { page: qp } : at, zoom: look.zoom, two: look.two && !phone && count > 1, onMove: (m) => live.current.moved(m), onTap: (t) => live.current.tapped(t), onZoom: (zoom) => { if (typeof zoom === 'string') setView({ zoom }); }, onPage: (n) => fillLinks(n, { doc, touch: isTouch.peek() && phone, value: (f) => store.peek(id)?.form?.[f], save: (f, v) => store.update(id, (b) => ({ form: { ...(b.form || {}), [f]: v } }), { label: '填表單', merge: 'form-' + f }), go: (p) => live.current.jump(p.page, p.at), ask: ({ name, value, long, max }) => prompt({ title: name, value, multiline: long, ok: '填好了', validate: (v) => (max > 0 && v.length > max ? `最多 ${max} 個字` : '') }) }) });
    const d = createDraw(s, { doc, tool: () => live.current.tool, marks: () => live.current.marks, onLine: (...a) => live.current.onLine(...a), onStroke: (...a) => live.current.onStroke(...a), onShape: (...a) => live.current.onShape(...a), onErase: (g) => live.current.onErase(g), onEdit: (m, p) => { store.update(m.id, p, { label: '移動批註' }); keep(); }, penSeen: { peek: () => settings.peek('pdf.pen', false), set: (v) => settings.set('pdf.pen', v) } });
    s.setMarks(marksOf(id)); const track = trackReading(id); time.current = track; const hide = () => flush(); addEventListener('pagehide', hide); const t = setTimeout(() => { live.current.ready = true; }, 400);
    import('./ocr.mjs').then((m) => m.looksScanned(doc)).then((v) => setScan(v)).catch(() => {}); return () => { clearTimeout(t); flush(); track.end(); removeEventListener('pagehide', hide); d.destroy(); s.destroy(); stage.current = null; };
  }, [doc]);
  live.current.jump = jump; useEffect(() => { stage.current?.setMarks(marks); }, [marks]);
  useEffect(() => { const m = query.mark && store.peek(query.mark); if (m?.bookId === id && m.page && !m.deletedAt) showMark(m); else if (query.page && live.current.ready) stage.current.go(+query.page); }, [query.mark, query.page, doc]);
  useEffect(() => { const h = find.hits[find.at]; stage.current?.setFinds(side === 'find' || find.at >= 0 ? find.hits : [], find.at); if (h) stage.current?.go(h.page, { at: [h.quads[0]?.[0] || 0, h.top], center: true }); }, [find.at, find.tap]); useEffect(() => { stage.current?.setFinds(find.hits, find.at); }, [find.hits]);
  useEffect(() => { stage.current?.setTwo(look.two && !phone && count > 1); }, [look.two, phone]); useEffect(() => { const s = stage.current; if (!s) return; s.root.dataset.top = phone ? 46 : 0; s.root.dataset.bottom = phone ? 72 : edit ? 84 : 24; s.refresh(); }, [phone, edit]);
  useEffect(() => { let off = false; pageText(doc, pos?.page || 1).then((t) => { if (!off) text.current = t.text; }).catch(() => {}); return () => { off = true; }; }, [pos?.page]); usePlace({ title: `《${titleOf(book)}》第 ${pos?.page || 1} 頁`, ids: [id], text: () => asking || text.current.slice(0, 6000) });

  // ── 批註 ──
  const keep = () => { steps.current = [...steps.current, store.lastTx].slice(-60); bump((n) => n + 1); }, undo = () => { const s = steps.current.at(-1); steps.current = steps.current.slice(0, -1); if (s) store.undoStep(s); bump((n) => n + 1); };
  live.current.onLine = (page, type, quads, words, color) => { const same = marks.find((m) => m.page === page && m.type === type && JSON.stringify(m.quads) === JSON.stringify(quads)); const m = same ? (store.update(same.id, { color }, { label: '換顏色' }), same) : addMark({ bookId: id, type, color, page, quads, top: topOf(quads), text: (words || '').trim() }); keep(); return m; };
  live.current.onStroke = (page, pts, t) => {
    if (!pts.length) return; const s = { size: t.width, pts: packPoints(simplify(pts, .12)) }, ys = pts.map((p) => p.y), xs = pts.map((p) => p.x), last = ink.current, old = last.page === page && last.color === t.color && Date.now() - last.at < 9000 && store.peek(last.id); const near = old && !old.deletedAt && (() => { const b = boundsOf(old); return Math.min(...xs) < b[2] + 60 && Math.max(...xs) > b[0] - 60 && Math.min(...ys) < b[3] + 30 && Math.max(...ys) > b[1] - 30; })();
    if (near) store.update(old.id, (m) => ({ strokes: [...m.strokes, s], top: Math.max(m.top, ...ys) }), { label: '手寫' }); else ink.current.id = addMark({ bookId: id, type: 'ink', color: t.color, width: t.width, page, strokes: [s], top: Math.max(...ys), text: '' }, '手寫').id; Object.assign(ink.current, { page, color: t.color, at: Date.now() }); keep();
  };
  live.current.onShape = (page, type, b, t) => { addMark({ bookId: id, type, color: t.color, width: t.width, page, box: b, top: Math.max(b[1], b[3]), text: '' }, type === 'box' ? '畫方框' : '畫箭頭'); keep(); };
  live.current.onErase = (gone) => { store.tx('擦掉', () => { for (const [mid, g] of gone) { const m = store.peek(mid); if (!m) continue; const left = g === true ? [] : m.strokes.filter((_, i) => !g.has(i)); if (left.length) store.update(mid, { strokes: left }); else store.remove(mid); } }); keep(); };
  /** 點一下就放好的：便條、圖章、簽名 */
  function drop(t) {
    const v = t.node.v, turn = v.rotation || 0, mid = v.convertToViewportPoint(t.x, t.y), put = (w, h) => { const x = Math.min(Math.max(2, mid[0] - w / 2), Math.max(2, v.width - w - 2)), y = Math.min(Math.max(2, mid[1] - h / 2), Math.max(2, v.height - h - 2)), a = v.convertToPdfPoint(x, y), b = v.convertToPdfPoint(x + w, y + h); return { x, y, box: [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])].map((n) => Math.round(n * 100) / 100) }; };
    if (tool.kind === 'note') { const m = addMark({ bookId: id, type: 'note', color: tool.color, page: t.page, at: [t.x, t.y].map((n) => Math.round(n * 100) / 100), top: t.y, text: '', note: '' }, '貼便條'); keep(); setWhich(null); openMark(m.id, { anchor: { x: t.cx, y: t.cy }, focus: true }).done.then(() => setTimeout(() => { const x = store.peek(m.id); if (x && !x.deletedAt && !String(x.note || '').trim()) store.remove(m.id, { undo: false }); }, 700)); return; }
    let m; if (tool.sign) { const s = tool.sign, w = Math.min(150, v.width * .4), k = w / s.w, p = put(w, s.h * k); m = addMark({ bookId: id, type: 'sign', color: 'ink', page: t.page, box: p.box, top: p.box[3], text: '', strokes: signOn(s, v, p, k) }, '簽名'); } else { const h = 34, g = document.createElement('canvas').getContext('2d'); g.font = `700 ${h * .54}px sans-serif`; const p = put(Math.max(h * 1.6, g.measureText(tool.text).width + h * .7), h); m = addMark({ bookId: id, type: 'stamp', color: tool.color, page: t.page, box: p.box, top: p.box[3], turn, text: '', stamp: { text: tool.text } }, '蓋章'); }
    keep(); setWhich(null); setStamp(null); setTimeout(() => stage.current?.select(store.peek(m.id)), 30); setPlaced(true);
  }
  const [sel, clear] = useSelection((s) => { const st = stage.current; if (!st || !st.root.contains(s.anchorNode)) return null; const parts = selectedOn(st, s, { joinLines, joinQuads }); if (!parts.length) return null; const rects = parts.flatMap((p) => p.quads.map((q) => st.rectOf(p.page, q))).filter(Boolean), v = st.root.getBoundingClientRect(), seen = rects.filter((r) => r.bottom > v.top && r.top < v.bottom), use = seen.length ? seen : rects; return { parts, text: parts.map((p) => p.text).join('\n'), rect: { left: Math.min(...use.map((r) => r.left)), top: Math.min(...use.map((r) => r.top)), right: Math.max(...use.map((r) => r.right)), bottom: Math.max(...use.map((r) => r.bottom)) }, sentence: '', source: `《${titleOf(book)}》第 ${parts[0].page} 頁` }; }, !(tool && DRAG.includes(tool.kind)));
  const lineOn = (type, color) => { const all = store.tx('畫線', () => sel.parts.map((p) => live.current.onLine(p.page, type, p.quads, p.text, color))); clear(); return all?.[0]; }, annotate = () => { const spot = { x: sel.rect.left, y: sel.rect.bottom }, p = sel.parts[0], m = lineOn('highlight', settings.peek('reader.color', 'cheese')) || marksOf(id).find((x) => x.page === p.page && x.text === p.text); if (m) openMark(m.id, { anchor: spot, focus: true }); };
  const more = [{ label: '從這裡念', icon: 'volume-2', run: () => { const p = sel.parts[0], word = p.text.slice(0, 12); clear(); read(p.page, word); } }, { label: '在這份裡找', icon: 'search', run: () => { const q = sel.text.slice(0, 40); clear(); setFind({ q, hits: [], at: -1 }); setSide('find'); } }, { label: '問芝芝', icon: 'sparkles', run: async () => { setAsking(`使用者選了這一段：\n${sel.text}\n\n這一頁的內容：\n${text.current.slice(0, 4000)}`); (await import('../../shell/state.mjs')).showAI(true); } }];

  // ── 書籤 ──
  const pins = marks.filter((m) => m.type === 'bookmark' && m.page === (pos?.page || 1)), pin = () => { if (pins.length) { store.remove(pins.map((m) => m.id), { label: '拿掉書籤' }); return; } store.create('mark', { bookId: id, type: 'bookmark', color: 'strawberry', page: pos?.page || 1, top: 1e5, v: 0, text: text.current.slice(0, 60) }, { label: '放書籤' }); toast(`第 ${pos?.page || 1} 頁放好書籤`, { undo: true, icon: 'bookmark' }); };

  // ── 朗讀：一頁當一章，邊念邊往後準備 ──
  const talk = useMemo(() => { const pages = Array.from({ length: count }, (_, i) => ({ id: 'p' + (i + 1), title: '', html: '', len: 0 })), pack = { chapters: pages, toc: [], meta: {} }, texts = []; const a = createAloud({ pack, show: (c, from, to) => { const t = texts[c], s = stage.current; if (!t || !s) return; const quads = quadsOf(t, from, to); s.setFinds([{ page: c + 1, quads }], -1); const r = quads[0] && s.rectOf(c + 1, quads[0]), v = s.root.getBoundingClientRect(); if (!r || r.top < v.top + 60 || r.bottom > v.bottom - 110) s.go(c + 1, { at: [quads[0]?.[0] || 0, topOf(quads)], center: true }); }, clear: () => stage.current?.setFinds([], -1) }); const ready = async (i) => { if (i >= count || texts[i]) return; const t = await pageText(doc, i + 1); texts[i] = t; pages[i].html = t.text.replace(/&/g, '&amp;').replace(/</g, '&lt;'); }; return { ...a, texts, ready }; }, [doc]);
  async function read(page, word) { try { setSide(null); for (let i = page - 1; i < Math.min(count, page + 2); i++) await talk.ready(i); if (!talk.texts.some((t) => t?.text.trim())) return toast('這幾頁沒有文字可以念。掃描檔要先辨識文字。', { tone: 'bad' }); const o = word ? Math.max(0, talk.texts[page - 1].text.indexOf(word)) : 0; talk.start(page - 1, o); for (let i = page + 2; i < count && talk.state.peek().on; i++) await talk.ready(i); } catch (e) { oops(e); } }

  // ── 其他動作 ──
  const work = (f) => async () => { try { await f(await import('./ops.mjs')); } catch (e) { oops(e); } }, ocr = work((m) => m.openOcr(id));
  const file = [{ label: '加頁碼', icon: 'hash', run: work((m) => m.openNumbers(id)) }, { label: '加浮水印', icon: 'droplet', run: work((m) => m.openWater(id)) }, { label: '壓縮圖片', icon: 'file-down', run: work((m) => m.openShrink(id)) }, ...(scan ? [{ label: '辨識文字', icon: 'scan-text', run: ocr }] : []), book?.locked ? { label: '拿掉密碼', icon: 'lock-open', run: work((m) => m.dropLock(id)) } : { label: '加上密碼', icon: 'lock', run: work((m) => m.openLock(id)) }, ...(book?.history?.length ? [{ label: '以前的版本', icon: 'history', run: work((m) => m.openVersions(id)) }] : [])];
  const menuOf = (e) => menu(e, [{ label: '整理頁面', icon: 'layout-grid', run: () => go(`#/pdf/${id}/pages`) }, { label: '修改檔案', icon: 'file-pen', sub: file }, { label: '匯出', icon: 'share', run: work((m) => m.openExport(id)) }, '-', ...(!phone && count > 1 ? [{ label: '雙頁並排', icon: 'columns-2', checked: look.two, run: () => setView({ two: !look.two }) }] : []), { label: '夜間反色', icon: 'moon', checked: look.night, run: () => setView({ night: !look.night }) }, { label: '整頁剛好', icon: 'maximize', checked: pos?.mode === 'page', run: () => stage.current.zoom(pos?.mode === 'page' ? 'auto' : 'page') }, '-', { label: '朗讀', icon: 'volume-2', run: () => read(pos?.page || 1) }, { label: '閱讀燈', icon: 'lamp', run: () => go(`#/lamp/read?book=${id}`) }, { label: '閱讀實驗室', icon: 'flask-conical', run: () => go('#/reader/lab/' + id) }, '-', { label: book?.onShelf === false ? '放到書架' : '從書架拿下來', icon: 'library', run: () => { store.update(id, { onShelf: book.onShelf === false }, { label: '書架' }); toast(book.onShelf === false ? '放到書架了' : '從書架拿下來了', { undo: true }); } }, { label: book?.status === 'done' ? '標成沒讀完' : '標成讀完', icon: 'circle-check', run: () => { if (book.status === 'done') store.update(id, { status: 'reading' }, { label: '標成沒讀完' }); else finishBook(id); } }, { label: 'PDF 的資料', icon: 'info', run: () => import('../reader/shelf.mjs').then((m) => m.openBook(id)) }]);
  const goPage = async () => { const v = await prompt({ title: '到第幾頁', text: `1～${count}`, value: String(pos?.page || 1), type: 'number', ok: '過去', validate: (x) => (+x >= 1 && +x <= count && Number.isInteger(+x) ? '' : `寫 1 到 ${count} 之間的數字`) }); if (v) stage.current.go(+v); };
  live.current.key = (e) => {
    if (e.defaultPrevented || e.isComposing || e.target.closest?.('input, textarea, select, [contenteditable], .cz-pop, .cz-sheet')) return; const k = e.key, mod = e.metaKey || e.ctrlKey, s = stage.current; if (!s) return; if (mod && k.toLowerCase() === 'f') { e.preventDefault(); return setSide('find'); } if (mod && (k === '=' || k === '+' || k === '-' || k === '0')) { e.preventDefault(); return k === '0' ? s.zoom('auto') : s.step(k === '-' ? -1 : 1); } if (mod || e.altKey) return;
    const m = s.selected, nudge = m && /^Arrow/.test(k); if (nudge) { e.preventDefault(); const d = e.shiftKey ? 10 : 2, t = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, d], ArrowDown: [0, -d] }[k]; store.update(m.id, moved(store.peek(m.id), ...t), { label: '移動批註', merge: 'nudge' }); return; } if (m && (k === 'Delete' || k === 'Backspace')) { e.preventDefault(); store.remove(m.id, { label: '刪掉批註' }); s.select(null); toast('刪掉了', { undo: true }); return; }
    const page = pos?.page || 1, act = { ArrowRight: () => s.go(Math.min(count, page + 1)), ArrowLeft: () => s.go(Math.max(1, page - 1)), PageDown: () => s.root.scrollBy(0, s.root.clientHeight * .9), PageUp: () => s.root.scrollBy(0, -s.root.clientHeight * .9), ' ': () => s.root.scrollBy(0, s.root.clientHeight * (e.shiftKey ? -.9 : .9)), ArrowDown: () => s.root.scrollBy(0, 60), ArrowUp: () => s.root.scrollBy(0, -60), Home: () => s.go(1), End: () => s.go(count, { v: 1 }), '+': () => s.step(1), '=': () => s.step(1), '-': () => s.step(-1), b: pin, t: () => setSide((v) => (v ? null : 'pages')), Escape: () => (m ? s.select(null) : sel ? clear() : which ? setWhich(null) : edit ? setEdit(false) : side ? setSide(null) : null) }[k]; if (!act || (k === ' ' && e.target.closest?.('button, a'))) return; e.preventDefault(); act();
  };
  useEffect(() => { const h = (e) => live.current.key(e); document.addEventListener('keydown', h); return () => document.removeEventListener('keydown', h); }, []);

  const closeSide = () => { setSide(null); setFind((f) => ({ ...f, hits: [], q: '', at: -1 })); }, panel = side && html`<${Side} tab=${side} setTab=${setSide} onClose=${closeSide} doc=${doc} book=${book} marks=${marks} page=${pos?.page || 1} ratio=${first.height / first.width} find=${find} setFind=${setFind} scanned=${scan} onGo=${jump} onMark=${showMark} />`, showBar = bar || edit || !phone;
  return html`<div class=${cx('pf', look.night && 'is-night', side && docked && 'has-side', tool && DRAG.includes(tool.kind) && 'is-drawing', phone && 'is-phone')}>
    <main class="pf-main" aria-label=${titleOf(book)}>
      ${showBar && html`<div class="pf-top"><${IconBtn} n="chevron-left" label="回上一頁" onClick=${pane.back} /><b title=${titleOf(book)}>${titleOf(book)}</b>
        ${!phone && html`<button type="button" class="pf-no" onClick=${goPage} title="到第幾頁">${pos?.page || 1} / ${count}</button><span class="pf-zoom"><${IconBtn} n="minus" label="縮小" onClick=${() => stage.current.step(-1)} /><button type="button" class="pf-no" title="回到剛好的大小" onClick=${() => stage.current.zoom('auto')}>${Math.round((pos?.scale || 1) * 75)}%</button><${IconBtn} n="plus" label="放大" onClick=${() => stage.current.step(1)} /></span>`}
        <${IconBtn} n="search" label="搜尋" on=${side === 'find'} onClick=${() => setSide(side === 'find' ? null : 'find')} />${!phone && html`<${IconBtn} n="bookmark" label=${pins.length ? '拿掉書籤' : '放書籤'} class=${pins.length ? 'is-pinned' : ''} onClick=${pin} />`}<${IconBtn} n="panel-right" label="目錄與批註" on=${!!side && side !== 'find'} onClick=${() => setSide(side && side !== 'find' ? null : marks.length ? 'marks' : 'pages')} /><${IconBtn} n="pen-line" label="批註" on=${edit} onClick=${() => { setEdit(!edit); setWhich(edit ? null : 'line'); }} /><${IconBtn} n="ellipsis" label="更多" onClick=${menuOf} /></div>`}
      <div class="pf-stage" ref=${box} tabindex="-1" />
      ${phone && bar && !edit && !talk.state.value.on && html`<div class="pf-foot"><button type="button" class="pf-no" onClick=${goPage}>${pos?.page || 1} / ${count}</button><${IconBtn} n="bookmark" label=${pins.length ? '拿掉書籤' : '放書籤'} class=${pins.length ? 'is-pinned' : ''} onClick=${pin} /></div>`}
      ${scan && !book?.scanAsked && !edit && !side && html`<div class="pf-tip"><${Icon} n="scan-text" /><span>這是掃描檔，還不能選字</span><${Btn} size="s" kind="soft" onClick=${ocr}>辨識文字</${Btn}><${IconBtn} n="x" label="不用" onClick=${() => store.update(id, { scanAsked: true }, { undo: false })} /></div>`}
      ${edit && html`<${ToolBar} which=${which} onPick=${(w) => { stage.current.select(null); setPlaced(false); setWhich(w); }} onStamp=${(e) => pickStamp(e, (s) => { setStamp(s.sign ? { kind: 'sign', sign: s.sign } : { kind: 'stamp', text: s.text }); setWhich('stamp'); })} hint=${which === 'stamp' && stamp ? (stamp.sign ? '點一下要簽的地方' : `點一下要蓋「${stamp.text}」的地方`) : placed && !which ? '拖著移動，拉右下角改大小' : ''} onUndo=${undo} canUndo=${steps.current.length > 0} onClose=${() => { setEdit(false); setWhich(null); stage.current.select(null); }} />`}
      ${talk.state.value.on && html`<${AloudBar} aloud=${talk} />`}
      ${sel && html`<${SelectBar} at=${sel} strike onMark=${lineOn} onNote=${annotate} more=${more} />`}
      ${side && !docked && html`<div class="pf-veil" onClick=${() => (side === 'find' ? setSide(null) : closeSide())} /><div class="pf-drawer" role="dialog" aria-label="側欄">${panel}</div>`}
    </main>${side && docked && html`<aside class="pf-side">${panel}</aside>`}</div>`;
}
/** 簽名的筆畫 → 頁面座標 */
function signOn(s, v, p, k) { return s.strokes.map((x) => ({ size: x.size * k, pts: packPoints(toPoints(x.pts).map((q) => { const [a, b] = v.convertToPdfPoint(p.x + q.x * k, p.y + q.y * k); return { x: a, y: b, p: q.p }; })) })); }
