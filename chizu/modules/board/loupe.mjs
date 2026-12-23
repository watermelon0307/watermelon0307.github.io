// 取色放大鏡：看得到一格一格的像素，點一下就取到正中間那一格的顏色。取的是原圖的顏色，不受調整影響。
import { html, useRef, useState, useEffect, useLayoutEffect } from '../../core/lib.mjs';
import { copyText, isTouch } from '../../core/ui.mjs';
import { blobs } from '../../core/blobs.mjs';
import { toLocal } from '../../canvas/geom.mjs';
import { Glass } from './glass.mjs';

const SIZE = 148, CELL = 10, REACH = Math.ceil(SIZE / CELL / 2) + 1;
const originals = new Map();
/** 原圖只留最近幾張在手上：解開的大圖很佔記憶體 */
function original(blobId, ready) {
  const got = originals.get(blobId);
  if (got) return got.img || null;
  const entry = {};
  originals.set(blobId, entry);
  if (originals.size > 4) originals.delete(originals.keys().next().value);
  blobs.url(blobId).then(async (url) => { const img = new Image(); img.src = url; await img.decode(); entry.img = img; ready(); }).catch(() => originals.delete(blobId));
  return null;
}
/** 板子上的一點 → 原圖的哪一個像素 */
function pixelAt(n, p, img) {
  const l = toLocal(n, p), c = n.data.crop || { x: 0, y: 0, w: 1, h: 1 };
  const u = n.data.flipX ? 1 - l.x / n.w : l.x / n.w, v = n.data.flipY ? 1 - l.y / n.h : l.y / n.h, limit = (a, max) => Math.max(0, Math.min(max - 1, Math.floor(a)));
  return { x: limit((c.x + u * c.w) * img.naturalWidth, img.naturalWidth), y: limit((c.y + v * c.h) * img.naturalHeight, img.naturalHeight) };
}
let dot = null;
function hexAt(img, x, y) {
  dot ||= Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
  dot.clearRect(0, 0, 1, 1); dot.drawImage(img, x, y, 1, 1, 0, 0, 1, 1);
  return '#' + [...dot.getImageData(0, 0, 1, 1).data.slice(0, 3)].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
}
function enlarge(canvas, img, n, px) {
  const g = canvas.getContext('2d'), k = canvas.width / SIZE;
  g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, SIZE, SIZE); g.imageSmoothingEnabled = false;
  g.translate(SIZE / 2, SIZE / 2); g.rotate(((n.rot || 0) * Math.PI) / 180); g.scale(n.data.flipX ? -1 : 1, n.data.flipY ? -1 : 1);
  const side = REACH * 2 + 1, x = px.x - REACH, y = px.y - REACH, sx = Math.max(0, x), sy = Math.max(0, y), w = Math.min(img.naturalWidth, x + side) - sx, h = Math.min(img.naturalHeight, y + side) - sy;
  g.drawImage(img, sx, sy, w, h, (sx - px.x - 0.5) * CELL, (sy - px.y - 0.5) * CELL, w * CELL, h * CELL);
}

export function Loupe({ s }) {
  const canvas = useRef(), last = useRef(null), [at, set] = useState(null), dpr = Math.min(2, window.devicePixelRatio || 1);
  const look = (e) => {
    last.current = { clientX: e.clientX, clientY: e.clientY };
    const f = s.surface, p = f.clientToWorld(e.clientX, e.clientY), n = s.pictureAt(p), r = f.el.getBoundingClientRect();
    if (!n) { set(null); return null; }
    const img = original(n.data.blobId, () => last.current && look(last.current));
    const now = { n, img, x: e.clientX - r.left, y: e.clientY - r.top };
    if (img) { now.px = pixelAt(n, p, img); now.hex = hexAt(img, now.px.x, now.px.y); }
    set(now);
    return now;
  };
  const take = (e) => {
    const got = look(e);
    if (isTouch.peek()) { last.current = null; set(null); }
    if (!got?.hex) return;
    copyText(got.hex);
    s.tray.value = [...s.tray.peek().filter((c) => c !== got.hex), got.hex].slice(-8);
  };
  const leave = () => { last.current = null; set(null); };
  useLayoutEffect(() => { if (at?.img && canvas.current) enlarge(canvas.current, at.img, at.n, at.px); }, [at]);
  useEffect(() => { const esc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); s.panel.value = null; } }; addEventListener('keydown', esc, true); s.surface.clear(); return () => removeEventListener('keydown', esc, true); }, []);
  // 手指會擋住：放大鏡往上移；快到邊上時換到另一邊
  const lift = isTouch.value ? SIZE / 2 + 56 : 0, y = at && lift && at.y - lift - SIZE / 2 < 8 ? at.y + lift : at ? at.y - lift : 0;
  return html`<${Glass} s=${s} class="is-loupe" label="取色：點一下圖上的顏色" onHover=${look} onDown=${look} onMove=${look} onUp=${take} onCancel=${leave} onLeave=${() => !isTouch.peek() && leave()}>
    ${at && html`<div class="rb-loupe" style=${{ transform: `translate(${at.x - SIZE / 2}px, ${y - SIZE / 2}px)`, '--hex': at.hex || 'transparent' }}>
      <canvas ref=${canvas} width=${SIZE * dpr} height=${SIZE * dpr} />${at.hex ? html`<i /><b>${at.hex}</b>` : html`<b>讀原圖中</b>`}
    </div>`}
  </${Glass}>`;
}
