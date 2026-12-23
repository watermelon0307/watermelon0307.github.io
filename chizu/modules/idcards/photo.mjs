// 證件的照片：拍或選一張 → 對準卡片的框裁好 → 只留裁好的那一塊（拍攝地點之類的資訊也一起拿掉）。
import { html, useState, useEffect, useRef, useLayoutEffect } from '../../core/lib.mjs';
import { Btn, IconBtn, Icon, Slider, menu, pickFiles, toast, isTouch } from '../../core/ui.mjs';
import { during } from '../vault/safe.mjs';
import { openSheet } from '../vault/parts.mjs';
import { usePhoto } from './face.mjs';

const OUT = 1500, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
async function decode(file) { const img = new Image(); img.src = URL.createObjectURL(file); try { await img.decode(); return img; } catch { URL.revokeObjectURL(img.src); throw new Error('這張圖打不開，換一張 JPG 或 PNG'); } }
// 圖要蓋滿整個框，不能拖到露出空白
const fit = (img, box, v) => { const flat = v.r % 2, w = flat ? img.naturalHeight : img.naturalWidth, h = flat ? img.naturalWidth : img.naturalHeight, k = Math.max(box.w / w, box.h / h) * v.s, mx = (w * k - box.w) / 2, my = (h * k - box.h) / 2; return { ...v, k, x: clamp(v.x, -mx, mx), y: clamp(v.y, -my, my) }; };
function cut(img, box, v) {
  const width = Math.round(clamp(box.w / v.k, 700, OUT)), up = width / box.w, c = document.createElement('canvas'); c.width = width; c.height = Math.round(box.h * up);
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.translate(c.width / 2 + v.x * up, c.height / 2 + v.y * up); g.rotate(v.r * Math.PI / 2); g.scale(v.k * up, v.k * up); g.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('照片沒有處理成功，換一張試試'))), 'image/jpeg', 0.86));
}
function Cropper({ img, ratio, close }) {
  const ref = useRef(), [box, setBox] = useState(null), [v, set] = useState({ x: 0, y: 0, s: 1, r: 0 }), hands = useRef(new Map());
  useLayoutEffect(() => { const w = ref.current.clientWidth; setBox({ w, h: w / ratio }); }, []); const now = box ? fit(img, box, v) : null, move = (p) => set((o) => fit(img, box, { ...o, ...p(o) }));
  const down = (e) => { e.currentTarget.setPointerCapture(e.pointerId); hands.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); }, up = (e) => hands.current.delete(e.pointerId);
  const drag = (e) => {
    const h = hands.current, was = h.get(e.pointerId); if (!was) return; const to = { x: e.clientX, y: e.clientY }, other = [...h].find(([id]) => id !== e.pointerId)?.[1]; h.set(e.pointerId, to);
    if (!other) move((o) => ({ x: o.x + to.x - was.x, y: o.y + to.y - was.y })); else { const far = (a) => Math.hypot(a.x - other.x, a.y - other.y); move((o) => ({ s: clamp(o.s * (far(to) / (far(was) || 1)), 1, 5) })); }
  };
  return html`<div class="cz-form"><div class="vt-crop" ref=${ref} style=${{ '--ratio': ratio }} onPointerDown=${down} onPointerMove=${drag} onPointerUp=${up} onPointerCancel=${up} onWheel=${(e) => { e.preventDefault(); move((o) => ({ s: clamp(o.s * (e.deltaY < 0 ? 1.08 : 0.93), 1, 5) })); }}>${now && html`<img src=${img.src} alt="" draggable=${false} style=${{ transform: `translate(-50%, -50%) translate(${now.x}px, ${now.y}px) rotate(${now.r * 90}deg) scale(${now.k})` }} />`}</div>
    <div class="vt-crop-t"><${Slider} label="放大" value=${v.s} min=${1} max=${5} step=${0.02} onChange=${(s) => move(() => ({ s }))} /><${IconBtn} n="rotate-cw" label="轉 90 度" onClick=${() => move((o) => ({ r: (o.r + 1) % 4, x: 0, y: 0 }))} /></div>
    <${Btn} kind="primary" size="l" block onClick=${async () => { try { close(await cut(img, box, now)); } catch (e) { toast(e.message, { tone: 'bad' }); } }}>用這張</${Btn}></div>`;
}
export async function takePhoto({ ratio, camera }) {
  return during(async () => { const [file] = await pickFiles({ accept: 'image/*', capture: camera ? 'environment' : undefined }); if (!file) return null; const img = await decode(file); try { return (await openSheet(({ close }) => html`<${Cropper} img=${img} ratio=${ratio} close=${close} />`, { title: '對準卡片', sub: '拖動、放大，讓卡片剛好填滿', size: 'm' }).done) || null; } finally { URL.revokeObjectURL(img.src); } });
}
// 編輯表單裡的一格。blob：剛選的（null＝拿掉）；saved：已經存在密碼箱裡的
export function PhotoSlot({ label, ratio, blob, saved, onChange }) {
  const [old] = usePhoto(blob === undefined ? saved : null), [url, set] = useState(''); useEffect(() => { if (!blob) return set(''); const u = URL.createObjectURL(blob); set(u); return () => URL.revokeObjectURL(u); }, [blob]);
  const src = blob ? url : old, take = async (camera) => { try { const b = await takePhoto({ ratio, camera }); if (b) onChange(b); } catch (e) { toast(e.message, { tone: 'bad' }); } };
  const open = (e) => { const list = [isTouch.value && { label: '拍一張', icon: 'camera', run: () => take(true) }, { label: src ? '換一張' : '選照片', icon: 'image', run: () => take(false) }, src && { label: '拿掉照片', icon: 'trash-2', danger: true, run: () => onChange(null) }].filter(Boolean); if (list.length === 1) take(false); else menu(e.currentTarget, list); };
  return html`<button type="button" class=${src ? 'vt-shot has-img' : 'vt-shot'} style=${{ '--ratio': ratio }} aria-label=${src ? `${label}的照片，按一下更換` : `加上${label}的照片`} onClick=${open}>${src ? html`<img src=${src} alt="" />` : html`<${Icon} n="camera" /><span>${label}</span>`}</button>`;
}
