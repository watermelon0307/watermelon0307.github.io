// 套索選到東西時，浮在旁邊的一小條：改色、複製、刪除；手寫本另外加「轉成文字」「轉成心智圖」。
import { html, useRef, useState, useLayoutEffect } from '../../core/lib.mjs';
import { IconBtn, Icon, popover, cx } from '../../core/ui.mjs';
import { INKS, LIGHTS, colorVar } from './engine/pens.mjs';

export function SelectBar({ sel, at, extra = [] }) {
  const ref = useRef(), [pos, setPos] = useState(null), light = sel.items.every((s) => s.b === 'highlighter'), list = light ? LIGHTS : INKS;
  // 放在選取框上面；上面沒有位置就放下面，左右不要超出紙
  useLayoutEffect(() => { const n = ref.current, v = sel.sheet.visible(); if (!n) return; const w = n.offsetWidth, h = n.offsetHeight, x = Math.min(Math.max(at.x + at.w / 2 - w / 2, v.x + 8), v.x + v.w - w - 8), up = at.y - h - 14, down = at.y + at.h + 14, y = up > v.y + 60 ? up : down < v.y + v.h - h - 80 ? down : Math.max(v.y + 64, Math.min(at.y + 12, v.y + v.h - h - 90)); setPos({ left: Math.max(4, x) + 'px', top: y + 'px' }); }, [at.x, at.y, at.w, at.h, extra.length]);
  const colors = (e) => popover(e.currentTarget, ({ close }) => html`<div class="ik-opt"><div class="ik-colors">${list.map(([c, name]) => html`<button type="button" key=${c} aria-label=${name} title=${name} onClick=${() => { close(); sel.recolor(c); }}><i style=${{ background: light ? `var(--${c})` : colorVar('pen', c) }}></i></button>`)}</div></div>`, { width: 292 });
  return html`<div ref=${ref} class=${cx('ik-selbar cz-glass', !pos && 'is-wait')} style=${pos} role="toolbar" aria-label="選到的筆跡"><${IconBtn} n="palette" label="改顏色" onClick=${colors} /><${IconBtn} n="copy" label="複製一份" onClick=${() => sel.duplicate()} />${extra.map((x) => html`<button type="button" key=${x.label} class="ik-selx" disabled=${x.busy} onClick=${() => x.run(sel)}><${Icon} n=${x.icon} /><span>${x.label}</span></button>`)}<${IconBtn} n="trash-2" label="刪除" onClick=${() => sel.remove()} /></div>`;
}
