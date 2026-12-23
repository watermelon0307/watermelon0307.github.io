// 整個外殼的版面。寬度決定樣子：手機一欄＋底欄；平板窄側欄；桌面側欄、分頁、並排、芝芝面板。
import { html, useEffect, useRef, useState } from '../core/lib.mjs';
import { route, split, openSplit, closeSplit, go, tabs, bare } from '../core/router.mjs';
import { settings } from '../core/settings.mjs';
import { modules, commandList } from '../core/registry.mjs';
import { Overlays, hasLayer } from '../core/ui/overlay.mjs';
import { DragLayer } from '../core/ui/sort.mjs';
import { IconBtn } from '../core/ui/base.mjs';
import { headEnd, headStart } from '../core/ui/layout.mjs';
import { inShell, leave } from '../core/account.mjs';
import { matchKey, inField, cx } from '../core/ui/hooks.mjs';
import { Face } from '../core/ui/face.mjs';
import { store } from '../core/store.mjs';
import { toast } from '../core/ui/overlay.mjs';
import { wide, mid, aiHere, showAI, askOn } from './state.mjs';
import { Sidebar, BottomBar, TopBar, NavFoot } from './nav.mjs';
import { studio, StudioNav, StudioBar, noteBefore } from './studio.mjs';
import { Pane } from './pane.mjs';
import { AIPanel } from './ai.mjs';
import { Slot } from './slot.mjs';
import { AskLine } from './ask.mjs';
import { Alerts } from './alerts.mjs';
import { keysOf } from './palette.mjs';

export const solo = document.documentElement.dataset.solo || '';                   // 單獨加到主畫面的小 App（日曆、健康）只留自己的畫面
// 問芝芝：每一頁標題列的右上角；芝芝已經開著、或那一頁本來就有輸入列時不重複放
export const AskBtn = () => (solo || aiHere.value || askOn.value || route.value.id === 'chat' ? null : html`<button type="button" class="cz-ib sh-cat" aria-label="問芝芝" title="問芝芝" onClick=${() => showAI(true)}><${Face} size=${26} /></button>`);
headEnd.value = AskBtn;
// 從餘溫的桌面打開時，沒有上一頁的畫面左上角是「回餘溫」；有側欄的寬畫面放在側欄（nav.mjs）
if (inShell()) headStart.value = () => (mid.value && !solo ? null : html`<${IconBtn} n="caret-left" label="回餘溫" class="cz-ph-back" onClick=${leave} />`);
// 只用鍵盤的人：第一個 Tab 就能跳過側欄
const toMain = () => { const el = document.querySelector('.sh-main .sh-pane'); el?.setAttribute('tabindex', '-1'); el?.focus({ preventScroll: true }); };
export function App() {
  const w = wide.value, m = mid.value, r = route.value, sp = m && !solo ? split.value : null, ai = aiHere.value && w, ratio = settings.get('split.r', 0.5), aw = settings.get('ai.w', 372), box = useRef(), [drag, setDrag] = useState(null), bar = w && !solo && (tabs.value.length > 1 || !!sp), asking = askOn.value && !solo, quiet = bare.value > 0;
  useEffect(() => { noteBefore(r.hash); }, [r.hash]);
  useEffect(() => { if (!solo) document.title = (modules.get(r.id)?.name ? modules.get(r.id).name + '・' : '') + '芝芝'; }, [r.id]);
  useEffect(() => {
    const h = (e) => {
      if (e.isComposing || e.defaultPrevented) return; const field = inField(e.target), z = matchKey(e, 'mod+z'), y = matchKey(e, 'mod+shift+z') || matchKey(e, 'mod+y');
      if ((z || y) && !field && !e.target.closest?.('[data-own-undo]')) { e.preventDefault(); const l = z ? store.undo() : store.redo(); toast(l ? (z ? '已復原：' : '已重做：') + l : z ? '沒有可以復原的步驟' : '沒有可以重做的步驟'); return; }
      for (const c of commandList()) for (const k of keysOf(c)) if (matchKey(e, k) && (!field || k.includes('mod') || k.includes('alt') || /^f\d/.test(k))) { if (hasLayer() && !c.anywhere) return; e.preventDefault(); c.run(e); return; }
    };
    document.addEventListener('keydown', h); return () => document.removeEventListener('keydown', h);
  }, []);
  const size = (kind) => ({ onPointerDown: (e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); setDrag(kind); }, onPointerMove: (e) => { if (drag !== kind) return; const b = box.current.getBoundingClientRect(); if (kind === 'split') settings.set('split.r', Math.max(0.25, Math.min(0.75, (e.clientX - b.left) / b.width))); else settings.set('ai.w', Math.max(300, Math.min(560, innerWidth - e.clientX))); }, onPointerUp: () => setDrag(null), onPointerCancel: () => setDrag(null), onDblClick: () => settings.set(kind === 'split' ? 'split.r' : 'ai.w', undefined), role: 'separator', 'aria-orientation': 'vertical', tabindex: 0, onKeyDown: (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!d) return; if (kind === 'split') settings.set('split.r', Math.max(0.25, Math.min(0.75, ratio + d * 0.03))); else settings.set('ai.w', Math.max(300, Math.min(560, aw - d * 16))); } });
  return html`<div class=${cx('sh', w ? 'is-wide' : m ? 'is-mid' : 'is-phone', solo && 'is-solo', drag && 'is-sizing', asking && 'has-ask', quiet && 'is-bare')}>${m && !solo && html`<button type="button" class="sh-skip" onClick=${toMain}>跳到內容</button>`}${m && !solo && (studio.value ? html`<${StudioNav} foot=${(full) => html`<${NavFoot} full=${full} />`} />` : html`<${Sidebar} />`)}<main class="sh-main">${bar ? html`<${TopBar} />` : html`<${Slot} at="status" class="sh-slot-status is-float" />`}<div class=${cx('sh-panes', sp && 'is-split')} ref=${box} style=${sp ? { '--sr': ratio } : undefined}><${Pane} id="main" hash=${r.hash} />${sp && html`<div class="sh-sz" aria-label="調整左右寬度" ...${size('split')} /><div class="sh-second"><${Pane} id="split" hash=${sp} onHash=${openSplit} /><div class="sh-second-a"><${IconBtn} n="arrows-out-simple" size="s" label="放到主畫面" onClick=${() => { const h = split.peek(); closeSplit(); go(h); }} /><${IconBtn} n="x" size="s" label="關閉並排" onClick=${closeSplit} /></div></div>`}</div><${Slot} at="dock" />${m && asking && html`<${AskLine} float />`}</main>
    ${ai && html`<div class="sh-sz is-ai" aria-label="調整芝芝面板寬度" ...${size('ai')} /><aside class="sh-ai" style=${{ width: aw + 'px' }}><${AIPanel} dock onClose=${() => showAI(false)} /></aside>`}
    ${!m && !solo && (studio.value ? html`<${StudioBar} />` : html`<${BottomBar} asking=${asking} />`)}${!ai && !asking && settings.get('ai.fab', false) && r.id !== 'chat' && html`<button type="button" class="sh-fab cz-glass" aria-label="叫芝芝" title="芝芝" onClick=${() => showAI(true)}><${Face} size=${38} /></button>`}
    <${Slot} at="overlay" /><${Overlays} /><${DragLayer} /><${Alerts} /></div>`;
}
