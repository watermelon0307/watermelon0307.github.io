// 整個外殼的版面。寬度決定樣子：手機一欄＋底欄；平板窄側欄；桌面側欄、分頁、分割（split.mjs）、芝芝面板。
import { html, useEffect, useState } from '../core/lib.mjs';
import { route, here, split, shown, tabs, bare, usePane, walkedIn } from '../core/router.mjs';
import { leaves } from '../core/tiles.mjs';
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
import { Panes, sizing, onPaneKey } from './split.mjs';
import { AIPanel } from './ai.mjs';
import { Slot } from './slot.mjs';
import { AskLine } from './ask.mjs';
import { Alerts } from './alerts.mjs';
import { keysOf } from './palette.mjs';

export const solo = document.documentElement.dataset.solo || '';                   // 單獨加到主畫面的小 App（日曆、健康）只留自己的畫面
// 問芝芝：每一頁標題列的右上角；芝芝已經開著、或那一頁本來就有輸入列時不重複放
// 分割時一個畫面放一顆就好：電腦的上緣本來就有，平板放在第一格
const askHere = () => { const p = usePane(); return !p.split || (!wide.value && leaves(shown.value)[0] === p.k); };
export const AskBtn = () => (solo || !askHere() || aiHere.value || askOn.value || route.value.id === 'chat' ? null : html`<button type="button" class="cz-ib sh-cat" aria-label="問芝芝" title="問芝芝" onClick=${() => showAI(true)}><${Face} size=${26} /></button>`);
headEnd.value = AskBtn;
// 標題列最左邊：分割時，走過別頁的那一格放「上一頁」。從餘溫的桌面打開時放「回餘溫」，有側欄的寬畫面放在側欄（nav.mjs）
headStart.value = () => { const p = usePane(), back = (label, run) => html`<${IconBtn} n="caret-left" label=${label} class="cz-ph-back" onClick=${run} />`; return p.split && walkedIn(p.k) ? back('上一頁', p.back) : inShell() && (!mid.value || solo) ? back('回餘溫', leave) : null; };
// 只用鍵盤的人：第一個 Tab 就能跳過側欄
const toMain = () => { const el = document.querySelector('.sh-main .sh-pane'); el?.setAttribute('tabindex', '-1'); el?.focus({ preventScroll: true }); };
export function App() {
  const w = wide.value, m = mid.value, r = route.value, ai = aiHere.value && w, aw = settings.get('ai.w', 372), [drag, setDrag] = useState(false), bar = w && !solo && (tabs.value.length > 1 || !!split.value), asking = askOn.value && !solo, quiet = bare.value > 0;
  useEffect(() => { noteBefore(r.hash); }, [r.hash]);
  const at = here.value.id; useEffect(() => { if (!solo) document.title = (modules.get(at)?.name ? modules.get(at).name + '・' : '') + '芝芝'; }, [at]);
  useEffect(() => {
    const h = (e) => {
      if (e.isComposing || e.defaultPrevented) return; const field = inField(e.target), z = matchKey(e, 'mod+z'), y = matchKey(e, 'mod+shift+z') || matchKey(e, 'mod+y');
      if ((z || y) && !field && !e.target.closest?.('[data-own-undo]')) { e.preventDefault(); const l = z ? store.undo() : store.redo(); toast(l ? (z ? '已復原：' : '已重做：') + l : z ? '沒有可以復原的步驟' : '沒有可以重做的步驟'); return; }
      for (const c of commandList()) for (const k of keysOf(c)) if (matchKey(e, k) && (!field || k.includes('mod') || k.includes('alt') || /^f\d/.test(k))) { if (hasLayer() && !c.anywhere) return; e.preventDefault(); c.run(e); return; }
    };
    document.addEventListener('keydown', h); document.addEventListener('keydown', onPaneKey, true); return () => { document.removeEventListener('keydown', h); document.removeEventListener('keydown', onPaneKey, true); };
  }, []);
  const setAI = (v) => settings.set('ai.w', Math.max(300, Math.min(560, v))), size = { onPointerDown: (e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); setDrag(true); }, onPointerMove: (e) => { if (drag) setAI(innerWidth - e.clientX); }, onPointerUp: () => setDrag(false), onPointerCancel: () => setDrag(false), onDblClick: () => settings.set('ai.w', undefined), role: 'separator', 'aria-orientation': 'vertical', tabindex: 0, onKeyDown: (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) setAI(aw - d * 16); } };
  return html`<div class=${cx('sh', w ? 'is-wide' : m ? 'is-mid' : 'is-phone', solo && 'is-solo', (drag || sizing.value) && 'is-sizing', sizing.value === 'col' && 'is-sizing-h', asking && 'has-ask', quiet && 'is-bare')}>${m && !solo && html`<button type="button" class="sh-skip" onClick=${toMain}>跳到內容</button>`}${m && !solo && (studio.value ? html`<${StudioNav} foot=${(full) => html`<${NavFoot} full=${full} />`} />` : html`<${Sidebar} />`)}<main class="sh-main">${bar ? html`<${TopBar} />` : html`<${Slot} at="status" class="sh-slot-status is-float" />`}<${Panes} solo=${solo} /><${Slot} at="dock" />${m && asking && html`<${AskLine} float />`}</main>
    ${ai && html`<div class="sh-sz is-ai" aria-label="調整芝芝面板寬度" ...${size} /><aside class="sh-ai" style=${{ width: aw + 'px' }}><${AIPanel} dock onClose=${() => showAI(false)} /></aside>`}
    ${!m && !solo && (studio.value ? html`<${StudioBar} />` : html`<${BottomBar} asking=${asking} />`)}${!ai && !asking && settings.get('ai.fab', false) && r.id !== 'chat' && html`<button type="button" class="sh-fab cz-glass" aria-label="叫芝芝" title="芝芝" onClick=${() => showAI(true)}><${Face} size=${38} /></button>`}
    <${Slot} at="overlay" /><${Overlays} /><${DragLayer} /><${Alerts} /></div>`;
}
