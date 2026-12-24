// 匯出的面板：選格式、少少幾個選項、一顆按鈕。
import { html, useState, useEffect } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { settings } from '../../../core/settings.mjs';
import { sheet, toast, download, copyText, Btn, Field, Options, Seg, Toggle, Input, Stepper, Note, Icon, loadCSS } from '../../../core/ui.mjs';
import { partsOf, partName, unitOf, bookName, chaptersOf } from '../data.mjs';
import { formatsFor, defaultsFor, makeFile, partsFor, loadPictures } from './make.mjs';
import { WAYS, toPlain, cutPosts } from './text.mjs';
import { bookPage } from './page.mjs';
import { printHTML } from '../../../fmt/print.mjs';
import { PageSetup, PAGE, printOptions, wordOptions } from '../../../editor/page-setup.mjs';

loadCSS(new URL('../style.css', import.meta.url).href);
// 書的邊界寬一點、有封面時頁首放書名；直排預設用橫的紙。使用者改過的照他的
const paperOf = (o) => ({ ...PAGE, margin: 'wide', head: o.cover ? 'title' : 'none', ...o.paper, wide: o.paper?.wide ?? !!o.vertical });
function Export({ id, partId, format, close }) {
  const book = store.get(id), many = chaptersOf(id).length > 1, [o, set] = useState(() => ({ format: 'docx', ...defaultsFor(book), ...settings.peek('writer.export', {})[book.form], ...(format && { format }), vertical: book.form === 'novel' && !!book.vertical, author: book.author || '' })), [scope, setScope] = useState('all'), [busy, setBusy] = useState(false), [pics, setPics] = useState(null), [err, setErr] = useState(''), put = (patch) => set((x) => ({ ...x, ...patch })), only = scope === 'one' ? partId : null, f = o.format, page = f === 'docx' || f === 'pdf', [setup, setSetup] = useState(false);
  useEffect(() => { loadPictures(book, partsFor(book, null, o)).then(setPics); }, []);
  const remember = () => { const { author: _a, vertical: _v, ...keep } = o; settings.set('writer.export', { ...settings.peek('writer.export', {}), [book.form]: keep }); if (o.author !== book.author) store.update(id, { author: o.author }, { label: '改作者名', undo: false }); };
  const print = () => { const sections = partsFor(book, only, o), title = bookName(book), html = bookPage({ ...book, title }, sections, { ...o, cover: o.cover && !only, contents: o.contents && !only, asset: (b) => pics?.urls.get(b) || '' }); return printHTML(html, title, printOptions(paperOf(o), { number: '{page}' })); };
  const run = async () => { setErr(''); setBusy(true); try { remember(); if (f === 'pdf') { await print(); return; } const r = await makeFile({ ...book, author: o.author }, f, { ...o, ...(f === 'docx' && { sheet: wordOptions(paperOf(o)) }), partId: only, pics: ['docx', 'epub', 'html'].includes(f) ? pics || undefined : undefined }); download(r.data, r.name, r.mime); toast(`存成「${r.name}」了`); close(); } catch (e) { setErr(/[\u4e00-\u9fff]/.test(e.message) ? e.message : '這次沒有做出來，再試一次。'); console.warn(e); } finally { setBusy(false); } };
  const plain = () => toPlain(partsFor(book, only, o), (WAYS.find((w) => w.id === o.way) || WAYS[0]).opts), way = WAYS.find((w) => w.id === o.way) || WAYS[0], posts = f === 'txt' && way.opts.cut ? cutPosts(plain(), o.chars || way.opts.cut) : null;
  const T = ({ k, label }) => html`<${Field} label=${label} row><${Toggle} label=${label} on=${!!o[k]} onChange=${(v) => put({ [k]: v })} /></${Field}>`;
  return html`<div class="cz-form">${many && partId && html`<${Seg} block label="範圍" value=${scope} onChange=${setScope} options=${[{ v: 'all', label: '整本' }, { v: 'one', label: `只有「${partName(book, partsOf(id).find((p) => p.id === partId)).slice(0, 12)}」` }]} />`}
    <${Options} label="格式" cols=${3} value=${f} onChange=${(format) => put({ format })} options=${formatsFor(book).map((x) => ({ v: x.id, label: x.name, icon: x.icon, sub: x.sub }))} />
    ${f === 'txt' && html`<${Field} label="要貼到哪裡"><${Options} row cols=${1} label="要貼到哪裡" value=${o.way} onChange=${(w) => put({ way: w })} options=${WAYS.map((w) => ({ v: w.id, label: w.name, sub: w.sub }))} /></${Field}>${posts && html`<${Field} label="一則最多幾字" row hint=${`會分成 ${posts.length} 則`}><${Stepper} label="一則最多幾字" min=${100} max=${5000} step=${50} value=${o.size} onChange=${(chars) => put({ chars })} /></${Field}>`}`}
    ${(page || f === 'epub') && html`<${Field} label="作者名"><${Input} value=${o.author} onInput=${(author) => put({ author })} placeholder="可以不填" /></${Field}><div class="wr-tgs">${page && !only && html`<${T} k="cover" label="封面頁" />`}${page && !only && html`<${T} k="contents" label="目錄" />`}${page && many && html`<${T} k="breaks" label=${`每${unitOf(book)}換一頁`} />`}${page && book.form !== 'script' && html`<${T} k="indent" label="段首空兩格" />`}${book.form === 'novel' && html`<${T} k="vertical" label="直排" />`}</div>`}
    ${book.form === 'script' && page && book.style !== 'short' && html`<${Field} label="劇本排法"><${Options} row cols=${2} label="劇本排法" value=${o.layout} onChange=${(layout) => put({ layout })} options=${[{ v: 'tw', label: '台式', sub: '△ 動作、角色：對白' }, { v: 'us', label: '美式', sub: '角色置中、對白內縮' }]} /></${Field}>`}
    ${page && html`<button type="button" class="wr-more" aria-expanded=${setup} onClick=${() => setSetup(!setup)}><span>紙張、邊界、頁首頁尾</span><small>${paperSays(paperOf(o))}</small><${Icon} n=${setup ? 'chevron-up' : 'chevron-down'} /></button>${setup && html`<${PageSetup} value=${paperOf(o)} title=${bookName(book)} print=${f === 'pdf'} onChange=${(paper) => put({ paper })} />`}`}
    ${err && html`<${Note} tone="bad">${err}</${Note}>`}
    <div class="wr-go"><${Btn} kind="primary" size="l" block busy=${busy} onClick=${run}>${f === 'pdf' ? '打開列印視窗' : '匯出'}</${Btn}>${f === 'txt' && html`<${Btn} size="l" icon="copy" onClick=${async () => { try { await copyText(posts ? posts.join('\n\n──────\n\n') : plain()); toast('複製好了'); } catch { toast('沒有複製成功，改用匯出', { tone: 'bad' }); } }}>複製</${Btn}>`}</div>${f === 'pdf' && html`<p class="wr-quiet">在列印視窗把目的地選成「另存為 PDF」。</p>`}</div>`;
}
const paperSays = (p) => [p.paper === 'own' ? `${p.w} × ${p.h}` : p.paper, p.wide ? '橫的' : '直的', p.num && '有頁碼'].filter(Boolean).join('・');
export const openExport = (id, partId, format) => sheet(({ close }) => html`<${Export} id=${id} partId=${partId} format=${format} close=${close} />`, { title: '匯出', sub: bookName(store.peek(id)), size: 'm' }).done;
