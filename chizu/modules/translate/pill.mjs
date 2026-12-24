// 選到外文時，旁邊出現一顆小小的「翻譯」。只在讀別人寫的東西時出現：輸入框和編輯器有自己的選單，不搶。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { isOn } from '../../core/registry.mjs';
import { Icon, isTouch, loadCSS } from '../../core/ui.mjs';
import { detect } from './langs.mjs';
const SKIP = 'input, textarea, [contenteditable], .cz-pop, .rd-stage, .pf-stage, .lp-stage, .tr-book, .tr-segs, .tr-gloss, pre, code, .sh-nav';
/** 這段字要不要問「翻譯」：是外文，而且不是太短看不準 */
export function foreign(text, mine) { if (text.length < 2 || text.length > 3000 || !/\p{L}{2}/u.test(text)) return false; const d = detect(text); return !!d && d.id !== mine && !(d.sure < .5 && text.length < 12); }
export default function Pill() {
  const joined = isTouch.value && isOn('inbox') && settings.get('inbox.pill', true), on = settings.get('translate.pill', true) && !joined /* 觸控時「收進收件箱」那一條會帶著翻譯 */, mine = settings.get('translate.to', 'zh-Hant'), [at, setAt] = useState(null);
  useEffect(() => {
    if (!on) return; let t = 0; const look = () => { const s = getSelection(), text = String(s || '').trim(); if (!s?.rangeCount || s.isCollapsed) return setAt(null); const node = s.anchorNode?.nodeType === 1 ? s.anchorNode : s.anchorNode?.parentElement; if (!node || node.closest(SKIP) || !foreign(text, mine)) return setAt(null); const list = s.getRangeAt(0).getClientRects(), r = list[list.length - 1]; if (!r || r.bottom < 0 || r.bottom > innerHeight - 20) return setAt(null); setAt({ text, x: Math.max(8, Math.min(innerWidth - 96, r.right - 20)), y: Math.min(innerHeight - 52, r.bottom + 10) }); };
    const later = () => { clearTimeout(t); t = setTimeout(async () => { if (getSelection()?.isCollapsed === false) await Promise.resolve(loadCSS(new URL('./style.css', import.meta.url).href)).catch(() => {}); look(); }, 320); }, away = () => setAt(null); document.addEventListener('selectionchange', later); later(); addEventListener('scroll', away, true); return () => { clearTimeout(t); document.removeEventListener('selectionchange', later); removeEventListener('scroll', away, true); };
  }, [on, mine]);
  if (!at) return null; const open = async (e) => { e.preventDefault(); const { openTranslate } = await import('./quick.mjs'); setAt(null); openTranslate({ text: at.text, anchor: { x: at.x, y: at.y } }); };
  return html`<button type="button" class="tr-pill" style=${{ left: at.x + 'px', top: at.y + 'px' }} onPointerDown=${(e) => e.preventDefault()} onClick=${open}><${Icon} n="translate" />翻譯</button>`;
}
