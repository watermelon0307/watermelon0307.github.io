// 手機、平板選了字：下面出現一顆「收進收件箱」。電腦按 Alt+S，走同一個 grab。
// 系統的複製選單會貼著選到的字，所以按鈕固定停在最下面；選到的字就在最下面時，改停到最上面。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { isOn, runTool } from '../../core/registry.mjs';
import { Icon, isTouch, toast, loadCSS, cx } from '../../core/ui.mjs';
import { go } from '../../core/router.mjs';

// 這些地方有自己的選字工具列，或選到的不是內容；密碼箱的東西不能複製到沒有上鎖的收件箱
const SKIP = 'input, textarea, [contenteditable], .cz-pop, .cz-menu, .sh-nav, .vt-d, .vt-ed, .rd-stage, .pf-stage, .lp-stage, .tr-book, .tr-segs, .tr-gloss';
// 停在最下面的輸入列、按鈕列：讓到它們上面
const FEET = '.ch-f, .cz-page.has-foot > footer, .cz-sheet > footer';

export async function grab(text) {
  try { const r = await runTool('add_inbox', { text, from: 'capture' }, { source: 'user' }); toast('收進收件箱了', { undo: r.undoId, icon: 'tray', action: { label: '打開', run: () => go(r.open) } }); }
  catch (e) { toast(e.message, { tone: 'bad' }); }
}
const wanted = () => { const s = getSelection(), text = String(s || '').trim(), n = s?.anchorNode, el = n?.nodeType === 1 ? n : n?.parentElement; return s?.rangeCount && !s.isCollapsed && text.length > 1 && el && !el.closest(SKIP) ? { text, box: s.getRangeAt(0).getBoundingClientRect() } : null; };
/** 停在哪裡：預設在最下面（底部有輸入列就在它上面）；選到的字也在那裡就停到最上面 */
function spot(box) {
  const dock = parseFloat(getComputedStyle(document.querySelector('.sh') || document.body).getPropertyValue('--dock-h')) || 0, floor = innerHeight - dock, feet = [...document.querySelectorAll(FEET)].map((f) => f.getBoundingClientRect()).filter((r) => r.height && r.bottom > floor - 8 && r.top < floor), line = Math.min(floor, ...feet.map((r) => r.top));
  return box.bottom > line - 76 && box.top > 150 ? { top: true } : { bottom: innerHeight - line + 14 };
}
// 選的是外文，就把翻譯也放在同一條，不要兩顆按鈕疊在一起
async function foreignTo(text) { if (!isOn('translate') || !settings.peek('translate.pill', true)) return false; const { foreign } = await import('../translate/pill.mjs'); return foreign(text, settings.peek('translate.to', 'zh-Hant')); }

export default function Grab() {
  const on = isTouch.value && settings.get('inbox.pill', true), [at, setAt] = useState(null);
  useEffect(() => {
    if (!on) return setAt(null); let t = 0, gone = false;
    const look = async () => { const w = wanted(); if (!w) return setAt(null); await Promise.resolve(loadCSS(new URL('./style.css', import.meta.url).href)).catch(() => {}); const foreign = await foreignTo(w.text).catch(() => false); if (!gone) setAt(wanted() && { text: w.text, foreign, ...spot(w.box) }); };
    const later = () => { clearTimeout(t); t = setTimeout(look, 320); };   // 等手停下來；點按鈕時系統會先取消選取，也靠這一下還按得到
    document.addEventListener('selectionchange', later); later(); return () => { gone = true; clearTimeout(t); document.removeEventListener('selectionchange', later); };
  }, [on]);
  if (!at) return null; const act = (run) => () => { getSelection()?.removeAllRanges(); setAt(null); run(); }, toTranslate = async () => { const { openTranslate } = await import('../translate/quick.mjs'); openTranslate({ text: at.text, anchor: { x: innerWidth / 2, y: innerHeight / 2 } }); };
  return html`<div class=${cx('ib-grab', at.top && 'is-top')} style=${at.top ? null : { bottom: `calc(${at.bottom}px + var(--safe-b))` }} role="toolbar" aria-label="選取的文字" onPointerDown=${(e) => e.preventDefault()}><button type="button" onClick=${act(() => grab(at.text))}><${Icon} n="tray" />收進收件箱</button>${at.foreign && html`<button type="button" onClick=${act(toTranslate)}><${Icon} n="translate" />翻譯</button>`}</div>`;
}
