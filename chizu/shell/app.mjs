// 整個外殼的版面。寬度決定樣子：手機一欄＋底欄＋抽屜；平板側欄只有圖示；桌面側欄、分頁、並排、芝芝面板；小視窗只留內容。
import { html, useEffect, useRef, useState } from '../core/lib.mjs';
import { route, split, openSplit, closeSplit, go, tabs, bare } from '../core/router.mjs';
import { settings } from '../core/settings.mjs';
import { tr } from '../core/lang.mjs';
import { modules, commandList } from '../core/registry.mjs';
import { Overlays, hasLayer } from '../core/ui/overlay.mjs';
import { DragLayer } from '../core/ui/sort.mjs';
import { Btn, IconBtn } from '../core/ui/base.mjs';
import { headEnd } from '../core/ui/layout.mjs';
import { matchKey, inField, cx, isTouch } from '../core/ui/hooks.mjs';
import { Face } from '../core/ui/face.mjs';
import { store } from '../core/store.mjs';
import { toast } from '../core/ui/overlay.mjs';
import { wide, mid, tiny, solo, aiHere, kitHere, showAI, showKit, callAI, askOn, navOver, navMode, helper, update } from './state.mjs';
import { noteHub } from '../core/entries.mjs';
import { Sidebar, BottomBar, TopBar, NavFoot } from './nav.mjs';
import { studio, StudioNav, StudioBar, noteBefore } from './studio.mjs';
import { Pane } from './pane.mjs';
import { AIPanel } from './ai.mjs';
import { Helper, fabOn } from './helper.mjs';
import { Slot } from './slot.mjs';
import { AskLine } from './ask.mjs';
import { Alerts } from './alerts.mjs';
import { keysOf } from './palette.mjs';

// 收起懸浮按鈕、或畫面放不下它的時候（小視窗、自動化畫布），標題列右上角還有一顆
export const AskBtn = () => (solo || aiHere.value || askOn.value || (fabOn.value && !studio.value?.rail) || route.value.id === 'chat' ? null : html`<button type="button" class="cz-ib sh-cat" aria-label="問芝芝" title="問芝芝" onClick=${() => callAI()}><${Face} size=${26} /></button>`);
headEnd.value = () => {
  // 小視窗的側邊欄預設收起。只在影像工具首頁提供更新，不佔用拼接編輯器。
  const r = route.value;
  if (r.id === 'scan' && !r.query.tool && update.value && navMode.value !== 'full')
    return html`<${Btn} size="s" icon="arrow-clockwise" onClick=${() => update.value?.()}>更新</${Btn}>`;
  return html`<${AskBtn} />`;
};
// 沉浸時滑鼠靠到最左邊，側邊欄浮出來；移開就收回去（還開著選單時先不收）
function Edge() { const t = useRef(), stop = () => clearTimeout(t.current); useEffect(() => stop, []); return html`<div class="sh-edge" onPointerEnter=${(e) => { if (e.pointerType === 'mouse') t.current = setTimeout(() => { navOver.value = 'peek'; }, 140); }} onPointerLeave=${stop} onPointerDown=${stop} />`; }
function Drawer({ how }) {
  const t = useRef(), d = useRef(null), nav = (e) => e.currentTarget.firstElementChild, out = () => { clearTimeout(t.current); t.current = setTimeout(() => (hasLayer() ? out() : (navOver.value = '')), 260); }; useEffect(() => () => clearTimeout(t.current), []);
  // 手指往左推就收起來
  const touch = how === 'drawer' && { onTouchStart: (e) => { const p = e.touches[0]; d.current = { x: p.clientX, y: p.clientY, dx: 0 }; }, onTouchMove: (e) => { const o = d.current, p = e.touches[0]; if (!o || o.off) return; const dx = p.clientX - o.x; if (!o.on) { if (Math.abs(p.clientY - o.y) > 9) { o.off = true; return; } if (dx > -9) return; o.on = true; } o.dx = Math.min(0, dx); nav(e).style.cssText = `transform:translateX(${o.dx}px);transition:none`; }, onTouchEnd: (e) => { const o = d.current; d.current = null; if (!o?.on) return; if (o.dx < -64) navOver.value = ''; else nav(e).style.cssText = ''; } };
  return html`<div class=${cx('sh-over', 'is-' + how)} onPointerDown=${(e) => { if (e.target === e.currentTarget) navOver.value = ''; }} ...${touch} ...${how === 'peek' && { onPointerEnter: () => clearTimeout(t.current), onPointerLeave: out }}><${Sidebar} over=${how} /></div>`;
}
let KitView = null;
function Kit(props) { const [V, set] = useState(() => KitView); useEffect(() => { if (!V) import('../modules/today/side.mjs').then((m) => { KitView = m.default; set(() => KitView); }, (e) => { console.error(e); showKit(false); toast('小工具面板沒有載入成功', { tone: 'bad' }); }); }, []); return V ? html`<${V} ...${props} />` : null; }
export function App() {
  const w = wide.value, m = mid.value, r = route.value, sp = m && !solo ? split.value : null, ai = aiHere.value && w, kit = kitHere.value, ratio = settings.get('split.r', 0.5), aw = settings.get('ai.w', 372), box = useRef(), [drag, setDrag] = useState(null), bar = w && !solo && !tiny.value && (tabs.value.length > 1 || !!sp), wallet = r.id === 'ledger', asking = !wallet && askOn.value && !solo && !tiny.value, quiet = bare.value > 0, small = tiny.value, own = studio.value, side = !solo && (own ? m && !small : navMode.value !== 'hide'), over = !solo && !own && navOver.value, foot = !wallet && !solo && (own ? !m || small : !m && !small);
  useEffect(() => { noteBefore(r.hash); noteHub(r); navOver.value = ''; }, [r.hash]);
  useEffect(() => { document.title = solo==='ledger'&&r.id==='ledger'?'起司錢包 · CHEESE MONEY':[modules.get(r.id)?.name, '芝芝'].filter(Boolean).map(tr).join('・'); }, [r.id]);
  useEffect(() => {
    const h = (e) => {
      if (e.isComposing || e.defaultPrevented) return; const field = inField(e.target), z = matchKey(e, 'mod+z'), y = matchKey(e, 'mod+shift+z') || matchKey(e, 'mod+y');
      if ((z || y) && !field && !e.target.closest?.('[data-own-undo]')) { e.preventDefault(); const l = z ? store.undo() : store.redo(); toast(l ? (z ? '已復原：' : '已重做：') + l : z ? '沒有可以復原的步驟' : '沒有可以重做的步驟'); return; }
      for (const c of commandList()) for (const k of keysOf(c)) if (matchKey(e, k) && (!field || k.includes('mod') || k.includes('alt') || /^f\d/.test(k))) { if (hasLayer() && !c.anywhere) return; e.preventDefault(); c.run(e); return; }
    };
    document.addEventListener('keydown', h); return () => document.removeEventListener('keydown', h);
  }, []);
  const size = (kind) => ({ onPointerDown: (e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); setDrag(kind); }, onPointerMove: (e) => { if (drag !== kind) return; const b = box.current.getBoundingClientRect(); if (kind === 'split') settings.set('split.r', Math.max(0.25, Math.min(0.75, (e.clientX - b.left) / b.width))); else settings.set('ai.w', Math.max(300, Math.min(560, innerWidth - e.clientX))); }, onPointerUp: () => setDrag(null), onPointerCancel: () => setDrag(null), onDblClick: () => settings.set(kind === 'split' ? 'split.r' : 'ai.w', undefined), role: 'separator', 'aria-orientation': 'vertical', tabindex: 0, onKeyDown: (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!d) return; if (kind === 'split') settings.set('split.r', Math.max(0.25, Math.min(0.75, ratio + d * 0.03))); else settings.set('ai.w', Math.max(300, Math.min(560, aw - d * 16))); } });
  return html`<div class=${cx('sh', w ? 'is-wide' : m ? 'is-mid' : 'is-phone', solo && 'is-solo', drag && 'is-sizing', asking && 'has-ask', quiet && 'is-bare', small && 'is-tiny', foot && 'has-bar', wallet && 'is-wallet', !wallet && fabOn.value && 'has-fab', helper.value === 'mini' && 'has-mini')}>${side && (own ? html`<${StudioNav} foot=${(full) => html`<${NavFoot} full=${full} />`} />` : html`<${Sidebar} />`)}${over && html`<${Drawer} key=${over} how=${over} />`}${!solo && !own && m && !side && !isTouch.value && html`<${Edge} />`}<main class="sh-main">${bar ? html`<${TopBar} />` : html`<${Slot} at="status" class="sh-slot-status is-float" />`}<div class=${cx('sh-panes', sp && 'is-split')} ref=${box} style=${sp ? { '--sr': ratio } : undefined}><${Pane} id="main" hash=${r.hash} />${sp && html`<div class="sh-sz" aria-label="調整左右寬度" ...${size('split')} /><div class="sh-second"><${Pane} id="split" hash=${sp} onHash=${openSplit} /><div class="sh-second-a"><${IconBtn} n="arrows-out-simple" size="s" label="放到主畫面" onClick=${() => { const h = split.peek(); closeSplit(); go(h); }} /><${IconBtn} n="x" size="s" label="關閉並排" onClick=${closeSplit} /></div></div>`}</div><${Slot} at="dock" />${m && asking && html`<${AskLine} float />`}${!solo && (!wallet || helper.value) && html`<${Helper} />`}</main>
    ${ai && html`<div class="sh-sz is-ai" aria-label="調整芝芝面板寬度" ...${size('ai')} /><aside class="sh-ai" style=${{ width: aw + 'px' }}><${AIPanel} dock onClose=${() => showAI(false)} /></aside>`}${kit && html`<div class="sh-sz is-ai" aria-label="調整小工具面板寬度" ...${size('ai')} /><aside class="sh-ai" style=${{ width: aw + 'px' }}><${Kit} onClose=${() => showKit(false)} /></aside>`}
    ${foot && (own ? html`<${StudioBar} />` : html`<${BottomBar} asking=${asking} />`)}
    <${Slot} at="overlay" /><${Overlays} /><${DragLayer} /><${Alerts} /></div>`;
}
