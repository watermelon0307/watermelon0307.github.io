// 在芝芝裡複製、剪下的東西自動留一份；Ctrl+Shift+V 打開小面板。開機就在，所以只放最少的東西。
import { settings } from '../../core/settings.mjs';
import { modules } from '../../core/registry.mjs';
import { store } from '../../core/store.mjs';
import { matchKey } from '../../core/ui/hooks.mjs';
import { watch } from './paste.mjs';

const ID = 'clipboard.panel', where = () => modules.get(location.hash.split(/[/?]/)[1])?.name || '', inVault = () => /^#\/vault/.test(location.hash);
/** 使用者可以在設定換快捷鍵；清掉就是不要快捷鍵 */
const combo = () => { const own = settings.peek('space.keys', {})[ID] ?? settings.peek('keys.custom', {})[ID]; return own === '' ? '' : own || 'mod+shift+v'; };
async function note(text, html, by) {
  if (!text?.trim() || settings.peek('clip.on', true) === false || inVault()) return; const from = by || where(), { isSecret } = await import('../vault/clip.mjs').catch(() => ({ isSecret: () => false })); if (isSecret(text)) return;
  const d = await import('./data.mjs'), safe = html ? (await import('../../fmt/html.mjs')).sanitize(html) : ''; d.keep(text, { from, html: safe });
}
// 選到的字帶著格式（粗體、連結、清單、表格）時一起記著，再貼出去才會一樣
const FORMAT = 'b,strong,i,em,u,s,a[href],h1,h2,h3,h4,ul,ol,table,pre,code';
function richOf(sel) { if (!sel?.rangeCount) return ''; const d = document.createElement('div'); d.append(sel.getRangeAt(0).cloneContents()); return d.querySelector(FORMAT) ? d.innerHTML : ''; }
function picked(e) {
  const el = e.target; if (el?.type === 'password' || el?.closest?.('[data-secret]')) return {};
  if (el?.selectionStart != null && /^(INPUT|TEXTAREA)$/.test(el.tagName)) return { text: el.value.slice(el.selectionStart, el.selectionEnd) };
  const sel = getSelection(); return { text: String(sel || ''), html: richOf(sel) };
}
// 先看頁面自己放了什麼（編輯器、試算表會放整理過的內容），沒有才用選到的字
function onCopy(e) { const d = e.defaultPrevented && e.clipboardData, { text, html } = d ? { text: d.getData('text/plain'), html: d.getData('text/html') } : picked(e); note(text, html).catch(() => {}); }
// 用捕捉階段搶在編輯器前面：它也認得這組快捷鍵，兩邊一起動會貼兩次
function onKey(e) { const k = combo(); if (!k || e.isComposing || !matchKey(e, k)) return; e.preventDefault(); e.stopImmediatePropagation(); if (document.querySelector('.cb-pop')) dispatchEvent(new Event('chizu:clip-next')); else open(); }
// 從手機「分享」進來的文字會進收件箱，這裡也留一份，貼得出去
const onShare = (e) => { if (e.type !== 'change') return; for (const c of e.changes || []) if (!c.before && c.after?.kind === 'inbox' && c.after.from === 'share') note([c.after.content, c.after.url].filter((t, i, l) => t && l.indexOf(t) === i).join('\n'), '', '分享進來').catch(() => {}); };
export const open = () => import('./panel.mjs').then((m) => m.openPanel());
export function start() {
  addEventListener('copy', onCopy); addEventListener('cut', onCopy); addEventListener('chizu:copied', (e) => note(e.detail?.text).catch(() => {})); addEventListener('focusout', watch, true); addEventListener('keydown', onKey, true); store.on(onShare);
  const tidy = () => import('./data.mjs').then((d) => d.trim()).catch(() => {}); setTimeout(tidy, 15000); setInterval(tidy, 6 * 36e5);
}
export { combo as panelKey };
