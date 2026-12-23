// 浮在內容上面的東西：放到 body 底下（才不會被裁掉），並且知道手機鍵盤的上緣在哪裡。
// 不用 core/ui 的 popover：那一種會把焦點拿走，打字會被打斷。
import { html, render, signal, useRef, useLayoutEffect } from '../core/lib.mjs';
import { cx } from '../core/ui/hooks.mjs';

const vv = typeof window === 'undefined' ? null : window.visualViewport;
const read = () => {
  const all = typeof innerHeight === 'undefined' ? 0 : innerHeight;
  if (!vv || vv.scale > 1.05) return { top: 0, height: all, gap: 0 };               // 兩指放大時不要跟著算
  return { top: vv.offsetTop, height: vv.height, gap: Math.max(0, Math.round(all - vv.height - vv.offsetTop)) };
};
export const view = signal(read());                    // 看得到的範圍：{ top, height, gap：被鍵盤蓋住多高 }
export const steady = signal(true);                    // 鍵盤正在升降時是 false；這段時間先不要顯示工具列，才不會跳
let timer = 0;
function track() {
  const next = read(), now = view.peek();
  if (next.gap !== now.gap || next.top !== now.top || next.height !== now.height) view.value = next;
  if (next.gap !== now.gap) settleSoon(90);
}
export function settleSoon(ms) { steady.value = false; clearTimeout(timer); timer = setTimeout(() => { steady.value = true; }, ms); }
if (vv) { vv.addEventListener('resize', track); vv.addEventListener('scroll', track); }
if (typeof window !== 'undefined') window.addEventListener('resize', track);

export function Float({ children }) {
  const box = useRef(null);
  box.current ||= document.createElement('div');
  useLayoutEffect(() => { document.body.append(box.current); return () => { render(null, box.current); box.current.remove(); }; }, []);
  useLayoutEffect(() => { render(children, box.current); });
  return null;
}
// 貼著某個位置的小面板。side：'below'｜'above'，放不下會自己翻面；within：放得下的話，左右不要超出這個元素
export function Pop({ rect, side = 'below', cls, align = 'start', within, children, ...rest }) {
  const el = useRef(), seen = view.value;
  useLayoutEffect(() => { if (el.current && rect) place(el.current, rect, side, align, seen, within?.getBoundingClientRect()); });
  return html`<${Float}><div ref=${el} class=${cx('ed-pop', cls)} onMouseDown=${hold} ...${rest}>${children}</div></${Float}>`;
}
// 按工具列時游標與選取要留在原地；輸入框例外，不然點不進去
export const hold = (e) => { if (!e.target.closest('input,textarea')) e.preventDefault(); };
function place(el, r, side, align, v, box) {
  const w = el.offsetWidth, h = el.offsetHeight, gap = 6, top = v.top + 8, bottom = v.top + v.height - 8;
  const below = r.bottom + gap, above = r.top - gap - h, fitsBelow = below + h <= bottom, fitsAbove = above >= top;
  const y = side === 'above' ? (fitsAbove ? above : fitsBelow ? below : top) : fitsBelow ? below : fitsAbove ? above : Math.max(top, bottom - h);
  const x = align === 'center' ? (r.left + r.right - w) / 2 : r.left, fits = box && box.width + 12 >= w;
  const min = fits ? Math.max(8, box.left - 6) : 8, max = Math.min(innerWidth - 8, fits ? box.right + 6 : Infinity) - w;
  el.style.transform = `translate(${Math.round(Math.max(min, Math.min(x, max)))}px, ${Math.round(y)}px)`;
}
