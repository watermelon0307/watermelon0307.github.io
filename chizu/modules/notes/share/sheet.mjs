// 分享的面板：先看有沒有不該外流的，再選要變成什麼。
import { html, useEffect, useMemo, useRef, useState } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { settings } from '../../../core/settings.mjs';
import { go } from '../../../core/router.mjs';
import { Btn, Empty, Icon, Note, Toggle, Seg, Area, Field, Spinner, toast, download, copyText, cx } from '../../../core/ui.mjs';
import { fmtDate } from '../../../core/time.mjs';
import { summarize, sentences } from '../../../text/index.mjs';
import { blobs } from '../../../core/blobs.mjs';
import { blocksToText } from '../../../fmt/blocks.mjs';
import { inlineText } from '../../../fmt/inline.mjs';
import { wordsOf, dayOf, nameOf } from '../data.mjs';
import { PageSetup, savedPage, savePage, printOptions } from '../../../editor/page-setup.mjs';
import { checkShare } from './check.mjs';
import { ready, htmlFile, drawer, fileName, filesOf, wordsFor } from './pack.mjs';

const canSend = (file) => { try { return !!navigator.canShare?.({ files: [file] }); } catch { return false; } };
/** 傳給別人：手機會跳出系統的分享（LINE、AirDrop…）；電腦沒有的話就存下來 */
async function send(files, title) { if (files.every(canSend) && navigator.canShare?.({ files })) { try { await navigator.share({ files, title }); } catch (e) { if (e.name !== 'AbortError') files.forEach((f) => download(f, f.name)); } } else files.forEach((f) => download(f, f.name)); }
const phoneShare = () => canSend(new File(['x'], 'x.txt', { type: 'text/plain' }));

export function Share({ ids, start, close }) {
  const notes = ids.map((id) => store.get(id)).filter(Boolean), open = notes.filter((n) => !n.sealed), seen = useMemo(() => checkShare(notes, wordsOf), [ids.join()]), [mask, setMask] = useState(seen.found.length > 0), [way, setWay] = useState(start), [busy, setBusy] = useState(''), one = open.length === 1 ? open[0] : null, print = useRef(null);
  // 手機瀏覽器只准在按下去的當下開列印，所以內容要先準備好
  useEffect(() => { print.current = open.length && open.length <= 20 ? pages(open, mask).catch(() => null) : null; }, [mask, ids.join()]);
  if (!open.length) return html`<${Empty} small icon="lock" title="上鎖的筆記不能分享" text="先打開並拿掉鎖，再回來分享。" />`;
  const all = () => Promise.all(open.map((n) => ready(n.id, { mask }))), run = (id, fn) => async () => { setBusy(id); try { await fn(); } catch (e) { console.error(e); toast(e.message || '沒有做成功，再試一次', { tone: 'bad' }); } setBusy(''); };
  const WAYS = [
    one && { id: 'image', name: '圖片', icon: 'image', run: () => setWay('image') },
    { id: 'text', name: '複製文字', icon: 'copy', run: run('text', async () => { const t = (await all()).map(wordsFor).join('\n\n---\n\n'); if (await copyText(t)) { toast('複製好了，貼到哪裡都可以'); close(); } else toast('這個瀏覽器不讓網頁複製', { tone: 'warn' }); }) },
    { id: 'pdf', name: 'PDF、列印', icon: 'file-type', run: () => setWay('pdf') },
    { id: 'html', name: '網頁檔', icon: 'globe', run: run('html', async () => { const l = await all(), made = []; for (const n of l) made.push(new File([await htmlFile(n)], fileName(n.title) + '.html', { type: 'text/html' })); if (made.length > 1) { const { zip } = await import('../../../fmt/zip.mjs'), out = {}; for (const [i, f] of made.entries()) out[`${String(i + 1).padStart(2, '0')} ${f.name}`] = new Uint8Array(await f.arrayBuffer()); download(zip(out), '筆記網頁.zip', 'application/zip'); } else await send(made, nameOf(one)); }) },
    one && { id: 'qr', name: 'QR Code', icon: 'qr-code', run: () => setWay('qr') }, { id: 'site', name: '做成網站', icon: 'panels-top-left', run: () => { close(); go('#/notes/share/site' + (one?.folderId ? '?folder=' + one.folderId : '')); } }
  ].filter(Boolean);
  const back = html`<button type="button" class="ntsh-back" onClick=${() => setWay(null)}><${Icon} n="arrow-left" />換一種</button>`, title = one ? nameOf(one) : `${open.length} 則筆記`;
  if (way === 'pdf') return html`<div class="ntsh">${back}<${Warn} ...${{ seen, mask, setMask }} /><${Pdf} title=${title} busy=${busy === 'pdf'} print=${(o) => run('pdf', async () => { const { printHTML } = await import('../../../fmt/print.mjs'); await printHTML((await print.current) || (await pages(open, mask)), title, o); })()} /></div>`;
  if (way && one) { const Part = way === 'qr' ? QrCode : Picture; return html`<div class="ntsh">${back}<${Part} key=${mask} id=${one.id} mask=${mask} /></div>`; }
  return html`<div class="ntsh"><${Warn} ...${{ seen, mask, setMask }} />
    <div class="ntsh-ways">${WAYS.map((w) => html`<button type="button" key=${w.id} disabled=${!!busy} onClick=${w.run}>${busy === w.id ? html`<${Spinner} />` : html`<${Icon} n=${w.icon} />`}<span>${w.name}</span></button>`)}</div>
    <p class="ntsh-say">芝芝沒有自己的雲端，所以沒有能隨時收回的網址。做好的檔案只在你手上；想要網址，用「做成網站」放到自己的 GitHub。</p></div>`;
}
// ---------- PDF、列印 ----------
function Pdf({ title, busy, print }) {
  const [page, set] = useState(savedPage), put = (p) => { set(p); savePage(p); };
  return html`<${PageSetup} value=${page} onChange=${put} title=${title} /><${Btn} kind="primary" size="l" block icon="printer" busy=${busy} onClick=${() => print(printOptions(page))}>打開列印視窗</${Btn}><p class="ntsh-say">在列印視窗把目的地選成「另存為 PDF」，就會存成檔案。</p>`;
}
/** 上鎖、私人、看起來像密碼或證件號碼的，先說清楚 */
export function Warn({ seen, mask, setMask }) {
  const { locked, secret, found } = seen, [open, set] = useState(false), kinds = [...new Set(found.map((f) => f.kind))]; if (!locked.length && !secret.length && !found.length) return null;
  return html`<${Note} tone="warn"><div class="ntsh-warn">${secret.length > 0 && html`<p>${secret.length > 1 ? `有 ${secret.length} 則` : '這則'}標成私人。</p>`}${locked.length > 0 && html`<p>上鎖的 ${locked.length} 則不會放進去。</p>`}
    ${found.length > 0 && html`<p>裡面有${kinds.join('、')}，共 ${found.length} 處。<button type="button" class="ntsh-link" aria-expanded=${open} onClick=${() => set(!open)}>${open ? '收起來' : '看是哪些'}</button></p>${open && html`<ul>${found.slice(0, 12).map((f, i) => html`<li key=${i}><span>${f.kind}</span><code>${f.text}</code>${found.some((x) => x.note !== found[0].note) && html`<small>${nameOf(f.note)}</small>`}</li>`)}</ul>`}<div class="ntsh-row"><span>遮起來再分享</span><${Toggle} on=${mask} onChange=${setMask} label="遮起來再分享" /></div>`}</div></${Note}>`;
}
async function pages(list, mask) { const { blocksToHtml } = await import('../../../fmt/html.mjs'), { dataUrl } = await import('./pack.mjs'), out = []; for (const n of list) { const full = await ready(n.id, { mask }), urls = new Map(); for (const [id, f] of await filesOf(full)) urls.set(id, await dataUrl(f.blob)); out.push(blocksToHtml(full, { standalone: list.length === 1, theme: 'light', print: true, meta: [fmtDate(dayOf(n), { year: true })], asset: (id) => urls.get(id) || '', render: await drawer(full.blocks, { print: true }) })); } return out.join('<div style="break-before:page"></div>'); }

// ---------- 圖片 ----------
// 一句話先找使用者自己引用或畫了重點的，沒有才用摘要
const lineOf = (blocks) => { const q = blocks.find((b) => b.type === 'quote' && b.content?.trim() && b.content.length < 120); if (q) return inlineText(q.content); for (const b of blocks) { const m = /==([^=]{6,80})==/.exec(b.content || ''); if (m) return inlineText(m[1]); } return ''; };
// 圖片是一直排下來的，分欄先攤平，裡面的圖才畫得到
const opened = (blocks) => blocks.flatMap((b) => (b.type === 'columns' ? (b.cols || []).flatMap((c) => opened(c.blocks || [])) : [b]));
const loadImages = async (blocks) => { const out = new Map(); for (const b of blocks) if (b.type === 'image' && b.blobId) { try { const f = await blobs.get(b.blobId); if (!f) continue; const i = new Image(); i.src = URL.createObjectURL(f.blob); await i.decode(); out.set(b.id, i); } catch { /* 這張讀不到就略過 */ } } return out; };
/** 圖表、心智圖、手寫、公式先變成圖，才畫得進去。畫得窄一點，縮在手機上看字才夠大 */
async function drawnImages(blocks, into) { const { drawAll } = await import('../pictures.mjs'); for (const [id, { bytes, mime }] of await drawAll(blocks, { as: 'png', wide: 420, math: true })) { const i = new Image(), url = URL.createObjectURL(new Blob([bytes], { type: mime })); i.src = url; try { await i.decode(); into.set(id, i); } catch { /* 畫不出來就留文字 */ } } return into; }
function Picture({ id, mask }) {
  const [m, setM] = useState(null), [bad, setBad] = useState(''), kept = settings.peek('notes.share.card', {}), [o, set] = useState({ layout: 'long', look: 'milk', date: true, sign: false, ...kept }), [points, setPoints] = useState(''), [quote, setQuote] = useState(''), [src, setSrc] = useState([]), card = useRef(null), name = settings.peek('user.name', '');
  const put = (p) => { const next = { ...o, ...p }; set(next); settings.set('notes.share.card', { layout: next.layout, look: next.look, date: next.date, sign: next.sign }); };
  useEffect(() => { let on = true; (async () => { const [whole, C] = await Promise.all([ready(id, { mask }), import('./card.mjs')]), note = { ...whole, blocks: opened(whole.blocks) }, text = blocksToText(note.blocks.filter((b) => !['code', 'table', 'math'].includes(b.type))), images = await drawnImages(note.blocks, await loadImages(note.blocks)); await document.fonts?.ready; if (!on) return; const best = summarize(text, { mode: 'points', max: 5 }), list = best.points?.length ? best.points : sentences(text).map((s) => s.text || s).filter((s) => s.trim()).slice(0, 5); setPoints(list.join('\n')); setQuote(lineOf(note.blocks) || (summarize(text, { mode: 'one' }).points?.[0] || list[0] || '').replace(/^[-•\s]+/, '')); setM({ note: { ...note, blocks: note.blocks.map((b) => (images.has(b.id) ? { ...b, type: 'image' } : b)) }, C, images }); })().catch((e) => { console.error(e); if (on) setBad('圖片做不出來，再試一次。'); }); return () => { on = false; }; }, []);
  useEffect(() => { if (!m) return undefined; const t = setTimeout(() => { try { const day = fmtDate(dayOf(store.peek(id)), { year: true }); card.current = m.C.drawCard({ title: m.note.title, blocks: m.note.blocks, date: o.date ? day : '', sign: o.sign ? name : '' }, { layout: o.layout, look: o.look, images: m.images, part: { points: points.split('\n').map((s) => s.trim()).filter(Boolean), quote } }); setSrc(card.current.map((c) => c.toDataURL('image/jpeg', .7))); setBad(''); } catch (e) { console.error(e); setBad('圖片畫不出來，換一種版型試試。'); } }, 160); return () => clearTimeout(t); }, [m, o, points, quote]);
  const files = async () => Promise.all((card.current || []).map((c, i, l) => new Promise((ok, no) => c.toBlob((b) => (b ? ok(new File([b], `${fileName(m.note.title)}${l.length > 1 ? ' ' + (i + 1) : ''}.png`, { type: 'image/png' })) : no(new Error('圖太大，這台裝置存不下來。改用「重點」試試。'))), 'image/png')))), act = (share) => async () => { try { const l = await files(); if (share) await send(l, m.note.title); else { l.forEach((f) => download(f, f.name)); toast(l.length > 1 ? `存了 ${l.length} 張` : '存好了'); } } catch (e) { toast(e.message, { tone: 'bad' }); } };
  if (bad && !m) return html`<${Note} tone="bad">${bad}</${Note}>`; if (!m) return html`<div class="ntsh-wait"><${Spinner} label="正在排版" /></div>`;
  return html`<div class="ntsh-pic"><div class="ntsh-view" tabindex="0" aria-label="預覽">${src.map((s, i) => html`<img key=${i} src=${s} alt=${`分享圖片預覽${src.length > 1 ? ' ' + (i + 1) : ''}`} />`)}</div>
    <div class="ntsh-set"><${Seg} block value=${o.layout} onChange=${(layout) => put({ layout })} label="版型" options=${m.C.LAYOUTS.map(({ v, label }) => ({ v, label }))} />
      <div class="ntsh-looks" role="radiogroup" aria-label="顏色">${m.C.LOOKS.map((k) => html`<button type="button" key=${k.v} role="radio" aria-checked=${o.look === k.v} class=${cx(o.look === k.v && 'is-on')} onClick=${() => put({ look: k.v })}><i style=${{ background: k.bg }}><b style=${{ background: k.card, borderColor: k.line }} /></i><span>${k.label}</span></button>`)}</div>
      ${o.layout === 'points' && html`<${Field} label="一行一個重點"><${Area} value=${points} onInput=${setPoints} rows=${4} aria-label="重點" /></${Field}>`}${o.layout === 'quote' && html`<${Field} label="要放的那句話"><${Area} value=${quote} onInput=${setQuote} rows=${3} aria-label="那句話" /></${Field}>`}
      <div class="ntsh-row"><span>放上日期</span><${Toggle} on=${o.date} onChange=${(date) => put({ date })} label="放上日期" /></div>${name && html`<div class="ntsh-row"><span>署名「${name}」</span><${Toggle} on=${o.sign} onChange=${(sign) => put({ sign })} label="署名" /></div>`}
      ${bad && html`<${Note} tone="bad">${bad}</${Note}>`}${src.length > 1 && html`<p class="ntsh-say">內容很長，分成 ${src.length} 張。</p>`}
      <div class="ntsh-go">${phoneShare() ? html`<${Btn} onClick=${act(false)} icon="download">存下來</${Btn}><${Btn} kind="primary" onClick=${act(true)} icon="share-2">傳給別人</${Btn}>` : html`<${Btn} kind="primary" block onClick=${act(false)} icon="download">存成圖片</${Btn}>`}</div></div></div>`;
}

// ---------- QR ----------
const ROOM = 1200, bytes = (s) => new TextEncoder().encode(s).length;                // 再多格子會密到手機掃不起來
function QrCode({ id, mask }) {
  const [text, set] = useState(null), [svg, setSvg] = useState(''), cells = useRef(null), used = bytes(text || ''), over = used > ROOM, [cut, setCut] = useState(false);
  useEffect(() => { ready(id, { mask }).then((n) => { const full = `${n.title}\n${blocksToText(n.blocks)}`.trim(); if (bytes(full) <= ROOM) set(full); else { setCut(true); set([n.title, ...(summarize(blocksToText(n.blocks), { mode: 'points', max: 4 }).points || [])].join('\n').slice(0, 380)); } }); }, []);
  useEffect(() => { if (!text?.trim() || over) { setSvg(''); return undefined; } let on = true; import('../../toolbox/logic/qr.mjs').then(async (Q) => { const c = await Q.qrCells(text, used > 700 ? 'L' : 'M'); if (!on) return; cells.current = [Q, c]; setSvg(Q.qrSVG(Q.qrPath(c))); }).catch((e) => on && toast(e.message, { tone: 'bad' })); return () => { on = false; }; }, [text]);
  const save = async () => { const [Q, c] = cells.current, png = await Q.qrPNG(c); download(png, fileName(store.peek(id)?.title) + ' QR.png', 'image/png'); toast('存好了'); };
  if (text === null) return html`<div class="ntsh-wait"><${Spinner} /></div>`;
  return html`<div class="ntsh-qr"><div class=${cx('ntsh-code', !svg && 'is-off')} role="img" aria-label="QR Code" dangerouslySetInnerHTML=${{ __html: svg || '' }} /><p class="ntsh-say">內容就在圖裡，掃了直接看到文字，不用網路。</p>
    <${Field} label=${cut ? '這則太長，先放重點，可以改' : '放進去的字'} error=${over ? `太多了，刪掉大約 ${Math.ceil((used - ROOM) / 3)} 個字才掃得起來` : ''}><${Area} value=${text} onInput=${set} rows=${5} aria-label="放進 QR 的字" /></${Field}><${Btn} kind="primary" block icon="download" disabled=${!svg} onClick=${save}>存成圖片</${Btn}></div>`;
}
