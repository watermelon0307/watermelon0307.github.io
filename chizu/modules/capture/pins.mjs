// 釘在上面的圖：在芝芝裡是可以拖、可以縮放的小窗；瀏覽器做得到時，可以跳成浮在所有視窗上面的小窗。
import { html, render, useRef, useState } from '../../core/lib.mjs';
import { IconBtn, Img, menu, toast, cx, loadCSS } from '../../core/ui.mjs';
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { go } from '../../core/router.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const KEY = 'capture.pins',
  all = () => settings.get(KEY, []),
  save = (fn) => settings.set(KEY, fn(settings.peek(KEY, [])));
export const canFloat = () => 'documentPictureInPicture' in globalThis;
export const unpin = (id) => save((l) => l.filter((p) => p.id !== id));
const patch = (id, p) => save((l) => l.map((x) => (x.id === id ? { ...x, ...p } : x)));
/** 釘一張圖。o：檔案櫃的圖片物件 */
export function pinShot(o) {
  const list = settings.peek(KEY, []),
    n = list.length % 5,
    small = innerWidth < 700,
    ratio = (o.height || 3) / (o.width || 4),
    w = Math.round(Math.min(o.width / 2 || 320, innerWidth * (small ? 0.5 : 0.26), 420, (innerHeight * 0.5) / ratio)); // 放右下角：上面有標題和按鈕，不要擋到
  if (!list.some((p) => p.id === o.id))
    save((l) => [
      ...l,
      {
        id: o.id,
        blob: o.blobId,
        ratio,
        w,
        x: Math.round(innerWidth - w - 16 - n * 18),
        y: Math.round(innerHeight - w * ratio - (small ? 92 : 24) - n * 26),
        o: 1,
      },
    ]);
  else patch(o.id, { blob: o.blobId, ratio });
  dispatchEvent(new Event('chizu:pin'));
  toast('釘在上面了，可以拖著走', canFloat() ? { action: { label: '浮在所有視窗上', run: popOut } } : {});
}
/** 跳成浮在最上面的小窗：一次只能有一個，所以把釘著的圖都放進去 */
export async function popOut() {
  const list = settings.peek(KEY, []);
  if (!list.length) return toast('還沒有釘著的圖');
  if (!canFloat()) return toast('這個瀏覽器還不能浮在其他視窗上面，先釘在芝芝裡。');
  let w;
  try {
    const p = list.at(-1),
      W = Math.min(560, Math.max(260, p.w));
    w = await documentPictureInPicture.requestWindow({
      width: W,
      height: Math.min(720, Math.max(160, Math.round(W * p.ratio * Math.min(list.length, 2)))),
    });
  } catch {
    return toast('小窗開不起來。先點一下頁面，再試一次。', { tone: 'bad' });
  }
  const d = w.document,
    from = document.documentElement;
  for (const a of from.attributes) d.documentElement.setAttribute(a.name, a.value);
  d.title = '釘著的圖';
  for (const l of document.querySelectorAll('link[rel="stylesheet"], style')) {
    const c = l.cloneNode(true);
    if (l.href) c.href = l.href;
    d.head.append(c);
  }
  const host = d.createElement('div');
  host.className = 'cp-float';
  d.body.append(host);
  render(html`<${Board} />`, host);
  w.addEventListener('pagehide', () => render(null, host), { once: true });
}
const Board = () => html`${all().map((p) => html`<${Img} key=${p.id} id=${p.blob} alt="" />`)}`;

function Pin({ p }) {
  const [live, setLive] = useState(null),
    g = useRef(null),
    now = { ...p, ...live },
    clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
    x = clamp(now.x, 8 - now.w * 0.6, innerWidth - 60),
    y = clamp(now.y, 6, innerHeight - 60);
  const down = (kind) => (e) => {
      if (e.target.closest('button')) return;
      e.preventDefault();
      e.stopPropagation();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      g.current = { kind, X: e.clientX, Y: e.clientY, x, y, w: now.w };
    },
    move = (e) => {
      const s = g.current;
      if (!s) return;
      const dx = e.clientX - s.X,
        dy = e.clientY - s.Y;
      setLive(
        s.kind === 'move'
          ? { x: s.x + dx, y: s.y + dy }
          : { w: clamp(s.w + Math.max(dx, dy / p.ratio), 90, innerWidth - 24) },
      );
    },
    up = () => {
      if (g.current && live) patch(p.id, live);
      g.current = null;
      setLive(null);
    };
  const more = (e) =>
    menu(e, [
      { label: '標註這張', icon: 'pencil', run: () => go('#/capture/edit/' + p.id) },
      ...[1, 0.75, 0.5].map((o) => ({ label: `${o * 100}% 清楚`, checked: p.o === o, run: () => patch(p.id, { o }) })),
      canFloat() && { label: '浮在所有視窗上', icon: 'picture-in-picture-2', run: popOut },
      '-',
      { label: '全部拿掉', icon: 'x', run: () => save(() => []) },
    ]);
  const key = (e) => {
    const d = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[e.key];
    if (d) {
      e.preventDefault();
      patch(p.id, { x: x + d[0], y: y + d[1] });
    }
    if (e.key === 'Delete' || e.key === 'Escape') unpin(p.id);
  };
  return html`<figure class=${cx('cp-pin', live && 'is-held')} tabindex="0" aria-label="釘著的圖" style=${{ transform: `translate(${x}px, ${y}px)`, width: now.w + 'px', opacity: live ? 1 : p.o, aspectRatio: `1 / ${p.ratio}` }} onPointerDown=${down('move')} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up} onKeyDown=${key} onDblClick=${() => go('#/capture/edit/' + p.id)}><${Img} id=${p.blob} alt="" draggable=${false} /><span><${IconBtn} n="dots-three" size="s" label="更多" onClick=${more} /><${IconBtn} n="x" size="s" label="拿掉" onClick=${() => unpin(p.id)} /></span><i onPointerDown=${down('size')} /></figure>`;
}
export default function Pins() {
  const list = all().filter((p) => {
    const o = store.get(p.id);
    return o && !o.deletedAt;
  });
  return list.length ? html`<div class="cp-pins">${list.map((p) => html`<${Pin} key=${p.id} p=${p} />`)}</div>` : null;
}
