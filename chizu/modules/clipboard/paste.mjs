// 記住剛剛在哪裡打字，選好之後貼回那個地方。只有芝芝自己的畫面做得到，別的 App 瀏覽器碰不到。
import { blobs } from '../../core/blobs.mjs';

const typing = (el) => !!el && !el.disabled && !el.readOnly && ((el.tagName === 'INPUT' && /^(text|search|url|email|tel|)$/.test(el.type)) || el.tagName === 'TEXTAREA' || el.isContentEditable);
const mineUI = (el) => !!el?.closest?.('.cb-pop, .cz-over');
let last = null;
function snap(el) { if (!typing(el)) return null; if (el.isContentEditable) { const s = getSelection(), host = el.closest('[contenteditable=true], [contenteditable=""], [contenteditable=plaintext-only]') || el; return { el: host, range: s?.rangeCount && host.contains(s.anchorNode) ? s.getRangeAt(0).cloneRange() : null, at: Date.now() }; } return { el, from: el.selectionStart, to: el.selectionEnd, at: Date.now() }; }
/** 離開輸入框時記一下（打開指令面板時焦點會先跑掉） */
export const watch = (e) => { if (!mineUI(e.target)) { const s = snap(e.target); if (s) last = s; } };
/** 現在或剛剛在哪裡打字 → { el, … } | null */
export function whereTyping() { const now = snap(document.activeElement); if (now && !mineUI(now.el)) return now; return last && last.el.isConnected && Date.now() - last.at < 20000 ? last : null; }
export function caretRect(t) { if (!t) return null; const r = t.range?.getBoundingClientRect?.(); if (r && (r.width || r.height)) return r; const b = t.el.getBoundingClientRect(); return { left: b.left + 8, right: b.left + 8, top: b.top, bottom: Math.min(b.bottom, b.top + 48) }; }
export function back(t) { if (!t?.el.isConnected) return false; t.el.focus({ preventScroll: true }); if (t.range) { const s = getSelection(); s.removeAllRanges(); s.addRange(t.range); } else if (t.from != null) try { t.el.setSelectionRange(t.from, t.to); } catch { /* 有些輸入框不給設 */ } return true; }

/** 貼進去 → 成功與否。編輯器自己會處理貼上，所以先當成一次真的貼上，沒人接再直接打字進去 */
export async function putInto(t, { text = '', html = '', blobId = null, cursor = -1 } = {}) {
  if (!back(t)) return false; const el = t.el; let file = null; if (blobId) { const r = await blobs.get(blobId); if (!r) return false; file = new File([r.blob], r.name || '圖片.png', { type: r.blob.type }); back(t); }
  if (el.isContentEditable || file) { try { const d = new DataTransfer(); if (file) d.items.add(file); else { d.setData('text/plain', text); if (html) d.setData('text/html', html); } const e = new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }); if (!e.clipboardData) throw new Error('做不出貼上'); if (!el.dispatchEvent(e)) return true; } catch { /* 改用打字的方式 */ } if (file) return false; }
  const start = el.selectionStart; if (!document.execCommand('insertText', false, text) && start != null) { el.setRangeText(text, el.selectionStart, el.selectionEnd, 'end'); el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertFromPaste', data: text })); }
  if (cursor >= 0) { if (start != null) { try { el.setSelectionRange(start + cursor, start + cursor); } catch { /* 停在最後也行 */ } } else { const s = getSelection(); for (let i = text.length - cursor; i > 0 && i < 400; i--) s.modify?.('move', 'backward', 'character'); } } return true;
}
