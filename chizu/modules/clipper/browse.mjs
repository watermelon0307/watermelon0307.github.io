// 開網頁：在芝芝裡看一個網站。網站放在關起來的框裡，碰不到芝芝的東西；一定是使用者按了才連出去。
// 網站准不准放進別人的框、在框裡走到哪一頁，瀏覽器都不說，所以固定留一句說明和兩條替代的路。
import { html, signal, useState, useRef, useEffect } from '../../core/lib.mjs';
import { usePane, go } from '../../core/router.mjs';
import { embedOf } from '../../editor/blocks/sites.mjs';
import { Page, Btn, IconBtn, Icon, Empty, menu, toast, copyText, loadCSS } from '../../core/ui.mjs';
import { addBookmark, bookmarks, findBookmark } from '../bookmarks/data.mjs';
import { addClip, findClip } from './data.mjs';
import { cleanUrl, hostOf, letterOf, ownHash } from './url.mjs';
import { takeUrl } from './add.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const pressed = new Set();          // 這次開著芝芝的時候，使用者按過「打開」的網址；重新整理就忘，要再按一次才連
const walked = signal([]), opened = signal([]);          // 上一頁要走的路、剛剛開過的網址。只放在記憶體裡
const at = (url) => '#/clipper/open' + (url ? '?url=' + encodeURIComponent(url) : ''), ownSite = (url) => new URL(url).origin === location.origin;
const nameOf = (url) => findBookmark(url)?.title || findClip(url)?.title || '';
/** 使用者按了某個「在芝芝裡打開」：記下他按過，再換到這一頁 */
export function browse(url) { const u = cleanUrl(url); if (!u) return; pressed.add(u); walk(u); go(at(u)); }
const walk = (u) => { if (walked.peek().at(-1) !== u) walked.value = [...walked.peek(), u].slice(-60); opened.value = [u, ...opened.peek().filter((x) => x !== u)].slice(0, 6); };

export function Browse({ query, back }) {
  const pane = usePane(), url = cleanUrl(query.url || ''), narrow = pane.size === 'narrow', [text, setText] = useState(url), [turn, setTurn] = useState(0), [loads, setLoads] = useState(0), box = useRef(); useEffect(() => { setText(url); setLoads(0); }, [url]);
  const show = (raw) => { const u = cleanUrl(raw); if (!u) { toast('這不是一個網址，看看是不是少貼了一段。', { tone: 'warn' }); box.current?.focus(); return; } const own = ownHash(u); if (own) { pane.go(own); return; } pressed.add(u); walk(u); setLoads(0); setTurn((n) => n + 1); box.current?.blur(); if (u !== url) pane.go(at(u), { replace: true }); };
  const list = walked.value, before = url && list.at(-1) === url ? list.at(-2) : list.at(-1), moved = loads > 1, step = () => { if (moved) { setLoads(0); setTurn((n) => n + 1); return; } if (!before) return; walked.value = list.at(-1) === url ? list.slice(0, -1) : list; pane.go(at(before), { replace: true }); };
  const shut = () => { pressed.delete(url); pane.go(at(''), { replace: true }); }, marked = url && findBookmark(url), keep = () => { if (marked) { pane.go('#/bookmarks?at=' + marked.id); return; } const b = addBookmark({ url, title: nameOf(url) || hostOf(url) }); toast('存成書籤了', { undo: true, icon: 'bookmark-simple', action: { label: '看看', run: () => pane.go('#/bookmarks?at=' + b.id) } }); };
  const read = () => takeUrl(url, { title: nameOf(url) }), out = html`<a class="cz-ib" href=${url} target="_blank" rel="noopener noreferrer" aria-label="在新分頁打開" title="在新分頁打開"><${Icon} n="external-link" /></a>`;
  const acts = [{ label: marked ? '看這個書籤' : '存成書籤', icon: 'bookmark-simple', run: keep }, { label: '讀乾淨的版本', icon: 'book-open', run: read }, { label: '收起來', icon: 'x', run: shut }], extra = [!findClip(url) && { label: '放進稍後讀', icon: 'clock', run: () => { addClip({ url, title: nameOf(url), via: 'link' }); toast('放進稍後讀了', { undo: true, icon: 'book-open' }); } }, { label: '複製網址', icon: 'copy', run: async () => { if (await copyText(url)) toast('複製好了', { icon: 'check' }); } }];
  const live = url && pressed.has(url) && url.startsWith('https:') && !ownSite(url), em = live && embedOf(url);
  return html`<${Page} title="開網頁" back=${back} class="cw-web" wide actions=${url && html`${!narrow && acts.map((a) => html`<${IconBtn} key=${a.icon} n=${a.icon} label=${a.label} on=${a.icon === 'bookmark-simple' && marked ? true : undefined} onClick=${a.run} />`)}${out}`} more=${url && (() => (narrow ? [...acts.slice(0, 2), ...extra, '-', acts[2]] : extra))}
    foot=${live && html`<div class="cw-web-f"><p>${moved ? '在裡面點到別頁時，瀏覽器不讓芝芝知道新的網址；存書籤、讀乾淨的版本，都是最上面那一個網址。' : '看不到內容？有些網站不讓別的 App 在裡面打開。'}</p><span><a class="cz-btn is-soft sz-s" href=${url} target="_blank" rel="noopener noreferrer"><${Icon} n="external-link" /><span>在新分頁打開</span></a><${Btn} size="s" icon="book-open" onClick=${read}>讀乾淨的版本</${Btn}></span></div>`}>
    <div class="cw-web-b"><${IconBtn} n="arrow-left" label=${moved ? '回到一開始打開的那一頁' : '上一頁'} disabled=${!moved && !before} onClick=${step} /><form class="cw-take" onSubmit=${(e) => { e.preventDefault(); show(text); }}><${Icon} n="globe" /><input ref=${box} value=${text} inputmode="url" enterkeyhint="go" autocapitalize="off" autocomplete="off" spellcheck=${false} placeholder="貼上網址" aria-label="網址" onInput=${(e) => setText(e.target.value)} onFocus=${(e) => e.target.select()} /><${Btn} kind=${url && cleanUrl(text) === url ? 'soft' : 'primary'} size="s" type="submit" disabled=${!text.trim()}>${live && cleanUrl(text) === url ? '重新整理' : '打開'}</${Btn}></form></div>
    ${live ? html`<div class="cw-web-w"><iframe key=${url + turn} src=${em?.src || url} title=${nameOf(url) || hostOf(url)} onLoad=${() => setLoads((n) => n + 1)} allow="fullscreen; picture-in-picture; encrypted-media" allowfullscreen referrerpolicy=${em ? 'strict-origin-when-cross-origin' : 'no-referrer'} sandbox="allow-scripts allow-same-origin allow-popups allow-forms allow-presentation" /></div>` : url ? html`<${Gate} url=${url} show=${show} read=${read} />` : html`<${Start} show=${show} />`}
  </${Page}>`;
}
const Letter = ({ url }) => { const l = letterOf(url); return html`<span class=${'cw-ico t-' + l.tone} aria-hidden="true">${l.letter}</span>`; };
/** 網址帶進來了，還沒按過：先說會連到哪裡。放不進框裡的也停在這裡，直接講原因 */
function Gate({ url, show, read }) {
  const http = !url.startsWith('https:'), own = !http && ownSite(url), why = http ? '這個網址沒有加密（http 開頭），瀏覽器不讓它在這裡打開。' : own ? '這一頁和芝芝放在同一個網站，為了安全不在框裡打開。' : '按了才會連到這個網站。';
  return html`<div class="cw-gate"><${Letter} url=${url} /><h2>${hostOf(url)}</h2><p class="cw-gate-u">${url}</p><p>${why}</p><div class="cw-bare-a">${http ? html`<${Btn} kind="primary" onClick=${() => show(url.replace(/^http:/, 'https:'))}>改用 https 打開</${Btn}>` : !own && html`<${Btn} kind="primary" icon="globe" onClick=${() => show(url)}>打開</${Btn}>`}<a class="cz-btn is-soft" href=${url} target="_blank" rel="noopener noreferrer"><${Icon} n="external-link" /><span>在新分頁打開</span></a>${!own && html`<${Btn} icon="book-open" onClick=${read}>讀乾淨的版本</${Btn}>`}</div></div>`;
}
function Start({ show }) {
  const seen = opened.value, saved = bookmarks().filter((b) => /^https:/.test(b.url) && !seen.includes(b.url)).sort((a, b) => !!b.pinned - !!a.pinned).slice(0, 8), row = (url, title) => html`<div key=${url} class="cw-tab"><button type="button" onClick=${() => show(url)}><${Letter} url=${url} /><span><b>${title || hostOf(url)}</b><small>${hostOf(url)}</small></span></button></div>`;
  if (!seen.length && !saved.length) return html`<${Empty} icon="globe" title="貼上網址，在這裡看網頁" text="網站放在關起來的框裡，看不到你在芝芝裡的東西。開過的網址也不會記下來。" />`;
  return html`<div class="cw-start">${seen.length > 0 && html`<h2 class="cw-lh">剛剛開過<small>關掉芝芝就忘了</small></h2>${seen.map((u) => row(u, nameOf(u)))}`}${saved.length > 0 && html`<h2 class="cw-lh">書籤</h2>${saved.map((b) => row(b.url, b.title))}`}</div>`;
}
