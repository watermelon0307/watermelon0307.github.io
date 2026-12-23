// 特殊區塊共用的零件：外框與工具、空的時候怎麼填、載入中與出錯、說明文字、拖曳調大小。
import { html, useState, useRef, useEffect } from '../../core/lib.mjs';
import { cx, isTouch, pickFiles, download, copyText } from '../../core/ui/hooks.mjs';
import { Icon, Btn, Spinner } from '../../core/ui/base.mjs';
import { Input } from '../../core/ui/form.mjs';
import { toast, menu } from '../../core/ui/overlay.mjs';
import { useFileDrop } from '../../core/ui/sort.mjs';
import { blobs, useBlobUrl } from '../../core/blobs.mjs';
import { fileName } from '../../fmt/media.mjs';
import { Inline } from '../inline-view.mjs';
import { RichText } from '../index.mjs';

// ── 外框與工具 ──
// 平常沒有框；滑過、選到、焦點在裡面時，右上角才出現工具
export function Box({ kind, tools, selected, readOnly, children, class: c, ...p }) {
  return html`<div class=${cx('eb', 'eb-' + kind, selected && 'is-sel', readOnly && 'is-read', c)} onKeyDown=${readOnly ? undefined : boxKeys} onFocusIn=${readOnly ? undefined : boxFocus} ...${p}>${children}${!readOnly && tools ? html`<${Tools}>${tools}</${Tools}>` : null}</div>`;
}
// 焦點在按鈕、畫布上時，復原和 Esc 選整塊也要有用；打字的地方各自處理
function boxKeys(e) {
  if (e.defaultPrevented || e.isComposing || !e.target.closest('input,textarea,select,[contenteditable]')?.matches('.ed-isl')) return;
  const row = e.currentTarget.closest('.ed-b'), api = row?.closest('.ed-body')?._surface?._api, k = e.key.toLowerCase(), undo = (e.metaKey || e.ctrlKey) && (k === 'z' || k === 'y');
  if (!api || !(undo || k === 'escape')) return;
  e.preventDefault(); e.stopPropagation();
  if (!undo) api.selectBlocks([row.dataset.id]); else if (k === 'y' || e.shiftKey) api.redo(); else api.undo();
}
/** 開始在裡面打字或畫圖，就不再是「選取整塊」 */
export function unpick(el) { const s = el?.closest('.ed-body')?._surface; if (s?.picked.peek()) { s.showPicks(null); s.tick.value++; } }
const boxFocus = (e) => { if (e.target.matches('input,textarea,[contenteditable="true"]')) unpick(e.currentTarget); };
export const Tools = ({ children, label = '工具' }) => html`<div class="eb-tl" role="toolbar" aria-label=${label}>${children}</div>`;
export const Tool = ({ n, label, text, on, class: c, ...p }) => html`<button type="button" class=${cx('eb-t', on && 'is-on', c)} title=${label} aria-label=${label} aria-pressed=${on === undefined ? undefined : !!on} ...${p}><${Icon} n=${n} />${text && html`<span>${text}</span>`}</button>`;
export const More = ({ items, n = 'ellipsis', label = '更多', text }) => html`<${Tool} n=${n} label=${label} text=${text} aria-haspopup="menu" onClick=${(e) => menu(e.currentTarget, items(e.currentTarget))} />`;

// ── 空的時候 ──
const spaceText = (e) => (/quota/i.test(e?.name || e?.message) ? '這台裝置的空間不夠，放不進來' : /[\u4e00-\u9fff]/.test(e?.message) ? e.message : '這個檔案放不進來，再試一次');
/** 一條虛線框：左邊說這裡放什麼，右邊是動作。onFiles(檔案們)；url：{ placeholder, onUrl(網址) }，兩個都可以丟出白話錯誤 */
export function Fill({ icon, title, hint, pick = '選檔案', accept = '', multiple, camera, onFiles, url, ask: asking, children }) {
  const box = useRef(), [ask, setAsk] = useState(!!asking), [v, setV] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const run = async (fn) => { setBusy(true); setErr(''); try { await fn(); } catch (e) { setErr(spaceText(e)); } setBusy(false); };
  const take = (list) => { if (list.length) run(() => onFiles(multiple ? list : list.slice(0, 1))); };
  const go = () => run(() => url.onUrl(v.trim()));
  useFileDrop(box, ({ files, url: href, text }) => { if (files.length && onFiles) take(files); else if (url && (href || text)) run(() => url.onUrl((href || text).trim())); });
  const paste = (e) => { const files = [...e.clipboardData.files]; if (files.length && onFiles) { e.preventDefault(); take(files); } };
  return html`<div class=${cx('eb-fill', err && 'is-bad')} ref=${box} onPaste=${paste}>
    <div class="eb-fill-h"><${Icon} n=${icon} /><span><b>${title}</b>${hint && html`<small>${hint}</small>`}</span>
      <div class="eb-fill-a">${busy ? html`<${Spinner} label="放進來中" />` : html`
        ${onFiles && html`<${Btn} size="s" data-enter="" onClick=${async () => take(await pickFiles({ accept, multiple }))}>${pick}</${Btn}>`}
        ${camera && isTouch.value && html`<${Btn} size="s" icon="camera" onClick=${async () => take(await pickFiles({ accept, capture: 'environment' }))}>${camera}</${Btn}>`}
        ${url && !ask && html`<${Btn} size="s" onClick=${() => setAsk(true)}>貼網址</${Btn}>`}${children}`}</div></div>
    ${url && ask && html`<div class="eb-fill-u"><${Input} value=${v} onInput=${(t) => { setV(t); setErr(''); }} onEnter=${go} placeholder=${url.placeholder || 'https://'} aria-label="網址" inputmode="url" autocapitalize="off" autocomplete="off" spellcheck=${false} auto=${!asking} data-enter=${asking ? '' : undefined} /><${Btn} size="s" disabled=${!v.trim() || busy} onClick=${go}>${url.go || '放進來'}</${Btn}></div>`}
    ${err && html`<small class="cz-err" role="alert">${err}</small>`}</div>`;
}
/** 使用者貼的網址 → https 網址；不行就丟出白話原因 */
export function webUrl(text) {
  const t = String(text || '').trim(), bad = '這看起來不是網址，檢查一下有沒有少貼';
  if (!t) throw new Error('先貼上網址');
  let u;
  try { u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) ? t : 'https://' + t); } catch { throw new Error(bad); }
  if (u.protocol === 'http:') u.protocol = 'https:';                           // 沒加密的網址瀏覽器會擋，幾乎每個網站都有 https
  if (u.protocol !== 'https:') throw new Error('只能放 https 開頭的網址');
  if (!/\./.test(u.hostname) || /\s/.test(t)) throw new Error(bad);
  return u.href;
}
export const hostOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url || ''; } };

// ── 檔案 ──
export const putFile = async (file, name) => ({ blobId: await blobs.put(file, { name: name || file.name || '未命名' }), url: undefined });
/** 附件或網址 → { src, gone }；gone：這台裝置上沒有這個檔案（還沒同步過來，或清掉了） */
export function useFile({ blobId, url } = {}) {
  const src = useBlobUrl(blobId || url || null), [gone, setGone] = useState(false);
  useEffect(() => { setGone(false); if (!blobId) return undefined; let live = true; blobs.url(blobId).then((u) => live && setGone(!u)); return () => { live = false; }; }, [blobId]);
  return { src, gone };
}
export async function saveFile({ blobId, url }, name) {
  if (blobId) { const r = await blobs.get(blobId); return r ? download(r.blob, name || r.name) : toast('這個檔案不在這台裝置上', { tone: 'warn' }); }
  try { const r = await fetch(url); if (!r.ok) throw new Error(r.status); return download(await r.blob(), name || fileName(url) || '下載'); } catch { return void window.open(url, '_blank', 'noopener'); }      // 對方不讓別的網站抓，就開新分頁讓瀏覽器存
}
export const copy = async (text, say = '複製好了') => { if (await copyText(text)) toast(say, { ms: 1400 }); else toast('這個瀏覽器不讓網頁複製，請自己選起來複製', { tone: 'warn' }); };
export const sizeText = (n) => (!n ? '' : n < 1024 ? n + ' B' : n < 1048576 ? Math.round(n / 1024) + ' KB' : (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + ' MB');

// ── 載入與出錯 ──
const shelf = new Map();                                                       // 重的東西載入過一次就放著，下一塊馬上能用
/** const [mod, err, again] = useHeavy('three', () => import(…), 要不要載入) */
export function useHeavy(key, load, on = true) {
  const [, tick] = useState(0), got = shelf.get(key), next = () => tick((n) => n + 1);
  useEffect(() => {
    if (got || !on) return undefined;
    let live = true;
    load().then((mod) => { shelf.set(key, { mod }); live && next(); }, (err) => { console.warn(err); if (live) { shelf.set(key, { err }); next(); } });
    return () => { live = false; };
  }, [key, on, got]);
  return [got?.mod || null, got?.err || null, () => { shelf.delete(key); next(); }];
}
/** 捲到附近才是 true：長文章裡很多張圖表，不必一開始就全部畫 */
export function useNear(ref, margin = 600) {
  const [on, set] = useState(typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (on || !ref.current) return undefined;
    const io = new IntersectionObserver((list) => { if (list.some((e) => e.isIntersecting)) { set(true); io.disconnect(); } }, { rootMargin: margin + 'px' });
    io.observe(ref.current);
    return () => io.disconnect();
  }, []);
  return on;
}
export const Trouble = ({ icon = 'triangle-alert', text, children }) => html`<div class="eb-bad" role="note"><${Icon} n=${icon} /><span>${text}</span>${children && html`<div>${children}</div>`}</div>`;
export const Wait = ({ h = 120, text = '載入中' }) => html`<div class="eb-wait" style=${{ height: h + 'px' }}><${Spinner} label=${text} /></div>`;
/** 重的東西沒載到：多半是離線 */
export const Offline = ({ what, again }) => html`<${Trouble} icon="wifi-off" text=${`${what}還沒下載到，連上網路後再試一次`}><${Btn} size="s" onClick=${again}>再試一次</${Btn}></${Trouble}>`;

// ── 文字 ──
export function Caption({ value = '', onChange, readOnly, placeholder = '加一句說明', onLeave }) {
  if (readOnly) return value ? html`<figcaption class="eb-cap"><${Inline} content=${value} /></figcaption>` : null;
  return html`<figcaption class="eb-cap"><${RichText} value=${value} singleLine placeholder=${placeholder} label="說明" onChange=${(v) => onChange(v)} onEnter=${() => onLeave?.('down')} onLeave=${onLeave} /></figcaption>`;
}

/** 跟著內容長高的輸入框。不量高度：同一格裡放一份看不見的字把它撐開，還沒放進畫面時也不會算錯 */
export const Grow = ({ value = '', onInput, onEnter, class: c, ...p }) => html`<div class=${cx('eb-grow', c)} data-v=${value || p.placeholder || ''}><textarea rows="1" value=${value} onInput=${(e) => onInput(e.currentTarget.value)} onKeyDown=${(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && onEnter && !isTouch.value) { e.preventDefault(); onEnter(); } }} ...${p} /></div>`;

// ── 拖曳調大小 ──
/** 按住之後跟著手指走：dragBy(事件, { move(dx, dy), done(dx, dy) }) */
export function dragBy(e, { move, done }) {
  if (e.button) return;
  e.preventDefault(); e.stopPropagation();
  const el = e.currentTarget, x = e.clientX, y = e.clientY, id = e.pointerId;
  let dx = 0, dy = 0;
  try { el.setPointerCapture(id); } catch { /* 指標已經放開 */ }
  const mv = (m) => { if (m.pointerId !== id) return; dx = m.clientX - x; dy = m.clientY - y; move(dx, dy); };
  const up = (m) => { if (m.pointerId !== id) return; for (const t of ['pointerup', 'pointercancel']) el.removeEventListener(t, up); el.removeEventListener('pointermove', mv); document.body.classList.remove('is-dragging'); done(dx, dy); };
  el.addEventListener('pointermove', mv);
  for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, up);
  document.body.classList.add('is-dragging');
}
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
/** 下緣的把手：往下拉長高。鍵盤用上下鍵 */
export function HeightGrip({ h, min = 120, max = 1600, onLive, onDone }) {
  const down = (e) => dragBy(e, { move: (_, dy) => onLive(clamp(h + dy, min, max)), done: (_, dy) => { onLive(null); if (dy) onDone(Math.round(clamp(h + dy, min, max))); } });
  const key = (e) => { const s = { ArrowUp: -24, ArrowDown: 24 }[e.key]; if (s) { e.preventDefault(); onDone(clamp(h + s, min, max)); } };
  return html`<div class="eb-hg" data-live="" role="separator" aria-orientation="horizontal" aria-label="調整高度" aria-valuenow=${h} aria-valuemin=${min} aria-valuemax=${max} tabindex="0" onPointerDown=${down} onKeyDown=${key}><i /></div>`;
}
export { clamp };
// 離開輸入框的共用按鍵：到最上、最下時把游標交還給文章
export function leaveKeys(e, api, id) {
  if (e.isComposing) return false;
  const t = e.target, mod = e.metaKey || e.ctrlKey, caret = t.selectionStart === t.selectionEnd;
  const go = (dir) => { e.preventDefault(); api.leave(id, dir); return true; };
  if (e.key === 'Enter' && mod) return go('down');
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); api.selectBlocks([id]); return true; }
  if (e.shiftKey || mod || e.altKey || !caret) return false;
  if (e.key === 'ArrowUp' && !t.value.slice(0, t.selectionStart).includes('\n')) return go('up');
  if (e.key === 'ArrowDown' && !t.value.slice(t.selectionStart).includes('\n')) return go('down');
  return false;
}
