// 鎖定畫面：放口袋、放桌上時不會誤按。黑底省電，按住一秒才解開；鍵盤按 Enter 直接解開。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { Icon, cx, loadCSS } from '../../core/ui.mjs';
import { clock } from '../media/logic.mjs';
import { live, locked, tick } from './engine.mjs';
loadCSS(new URL('./style.css', import.meta.url).href);
const HOLD = 900;
function Cover() {
  const [on, setOn] = useState(false), timer = useRef(0), key = useRef(), open = () => { locked.value = false; }; useEffect(() => { key.current?.focus(); return () => clearTimeout(timer.current); }, []);
  const down = (e) => { e.preventDefault(); setOn(true); timer.current = setTimeout(open, HOLD); }, up = () => { setOn(false); clearTimeout(timer.current); };
  return html`<div class="rec-lock" role="dialog" aria-modal="true" aria-label="畫面鎖定中" onContextMenu=${(e) => e.preventDefault()}><p class="num">${clock(tick.value)}</p><small><i class="rec-dot" />${live.value.state === 'on' ? '錄音中' : '暫停了'}${live.value.others ? '，在場的人都知道' : ''}</small><button type="button" ref=${key} class=${cx('rec-unlock', on && 'is-on')} style=${{ '--hold': HOLD + 'ms' }} onPointerDown=${down} onPointerUp=${up} onPointerLeave=${up} onPointerCancel=${up} onKeyDown=${(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } }}><${Icon} n="lock-open" /><span>按住解鎖</span></button></div>`;
}
export default function Lock() { return locked.value && live.value ? html`<${Cover} />` : null; }
