// 存成圖片：直式、方形、手機桌布。照片重新畫過，拍攝地點不會跟著出去。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { Btn, Seg, download, sheet, toast } from '../../core/ui.mjs';
import { canShareFile, shareFile, toBlob } from '../countdown/photo.mjs';
import { photoOf } from '../home/life/photo.mjs';
import { faceOf } from './data.mjs';
import { imageOf } from './face.mjs';
import { paint, ready } from './paint.mjs';

const SIZES = { tall: ['直式', 1080, 1350], square: ['方形', 1080, 1080], wall: ['手機桌布', 1170, 2532] };
export async function draw(a, shape = 'tall') { const [, w, h] = SIZES[shape], c = Object.assign(document.createElement('canvas'), { width: w, height: h }), d = faceOf(a), [img] = await Promise.all([imageOf(photoOf(a), 2200), ready(d)]); paint(c.getContext('2d'), w, h, d, a.style, img); return c; }
function Share({ a, close }) {
  const [shape, set] = useState('tall'), box = useRef(), [busy, setBusy] = useState(false); useEffect(() => { let on = true; draw(a, shape).then((c) => { if (!on || !box.current) return; box.current.replaceChildren(c); }); return () => { on = false; }; }, [shape]);
  const out = async (send) => { setBusy(true); try { const b = await toBlob(await draw(a, shape), 'image/jpeg', 0.92), f = new File([b], `${a.title.replace(/[\\/:*?"<>|]/g, '')}.jpg`, { type: 'image/jpeg' }); if (send) { if (await shareFile(f)) close(); } else { download(b, f.name, 'image/jpeg'); toast('存好了'); } } catch (e) { toast(e.message, { tone: 'bad' }); } finally { setBusy(false); } }, can = canShareFile(new File([''], 'a.jpg', { type: 'image/jpeg' }));
  return html`<div class="ks-share"><${Seg} block label="尺寸" value=${shape} options=${Object.entries(SIZES).map(([v, [label]]) => ({ v, label }))} onChange=${set} /><div class="ks-prev" ref=${box} /><div class="ks-two"><${Btn} size="l" icon="download" busy=${busy} onClick=${() => out(false)}>存到裝置</${Btn}>${can && html`<${Btn} size="l" kind="primary" icon="share" busy=${busy} onClick=${() => out(true)}>分享</${Btn}>`}</div></div>`;
}
export const shareDay = (a) => sheet(({ close }) => html`<${Share} a=${a} close=${close} />`, { title: '做成圖片', size: 's' });
