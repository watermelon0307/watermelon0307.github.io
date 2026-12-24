// 做成一張圖：直式、方形、手機桌布。畫在 canvas 上，不經過網路。
import { html, useEffect, useState, useRef } from '../../core/lib.mjs';
import { blobs } from '../../core/blobs.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today } from '../../core/time.mjs';
import { mix, inkOn } from '../../core/color.mjs';
import { sheet, Seg, Btn, Spinner, Note, download, loadCSS } from '../../core/ui.mjs';
import { decode, canvasOf, toBlob, canShareFile, shareFile } from './photo.mjs';
import { look, sayOf, turnText } from './days.mjs';
import { dateText } from './view.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const SHAPES = { tall: ['直式', 1080, 1350], square: ['方形', 1080, 1080], wall: ['桌布', 1170, 2532] };
// 依寬度斷行，最多幾行，放不下的最後一行加刪節號
export function wrap(ctx, text, max, lines = 2) {
  const out = []; let cur = '';
  for (const ch of String(text)) { if (ctx.measureText(cur + ch).width > max && cur) { out.push(cur); cur = ch.trim() ? ch : ''; } else cur += ch; }
  if (cur) out.push(cur); if (out.length <= lines) return out;
  let last = out[lines - 1]; while (last && ctx.measureText(last + '…').width > max) last = last.slice(0, -1); return [...out.slice(0, lines - 1), last + '…'];
}
export const cover = (ctx, bmp, x, y, w, h) => { const k = Math.max(w / bmp.width, h / bmp.height), sw = w / k, sh = h / k; ctx.drawImage(bmp, (bmp.width - sw) / 2, (bmp.height - sh) / 2, sw, sh, x, y, w, h); };

async function draw(c, shape) {
  const [, w, h] = SHAPES[shape], cv = canvasOf(w, h), ctx = cv.getContext('2d'), l = look(c, today()), fam = getComputedStyle(document.body).fontFamily, pad = w * 0.09, file = c.cover && (await blobs.blob(c.cover));
  const bg = mix(c.color || '#F2B5BC', '#ffffff', 0.55), ink = file ? '#ffffff' : mix(inkOn(bg), c.color || '#F2B5BC', 0.08), font = (size, weight) => { ctx.font = `${weight} ${Math.round(size)}px ${fam}`; };
  await Promise.all([document.fonts.load(`600 100px ${fam}`, '0123456789'), document.fonts.load(`600 60px ${fam}`, titleOf(c) + '還有天過了已經今天')]).catch(() => {});
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  if (file) { const bmp = await decode(file); cover(ctx, bmp, 0, 0, w, h); const g = ctx.createLinearGradient(0, h * 0.35, 0, h); g.addColorStop(0, 'rgba(20,16,12,0)'); g.addColorStop(1, 'rgba(20,16,12,.74)'); ctx.fillStyle = g; ctx.fillRect(0, h * 0.35, w, h * 0.65); }
  ctx.fillStyle = ink; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  let y = h - pad - (shape === 'wall' ? h * 0.13 : 0); font(w * 0.034, 400); ctx.globalAlpha = 0.86; ctx.fillText(dateText(l.target) + (l.years ? `・${turnText(c, l.years)}` : ''), pad, y); ctx.globalAlpha = 1; y -= w * 0.075;
  const n = l.dir === 'today' ? '今天' : l.days.toLocaleString('en-US'); let size = w * 0.34; font(size, 600); while (ctx.measureText(n).width > w - pad * 2 - (l.dir === 'today' ? 0 : w * 0.1)) font(size *= 0.92, 600);
  ctx.fillText(n, pad - size * 0.04, y); if (l.dir !== 'today') { const nw = ctx.measureText(n).width; font(w * 0.05, 500); ctx.fillText('天', pad + nw + w * 0.012, y); }
  y -= size * 0.86; if (l.dir !== 'today') { font(w * 0.044, 500); ctx.fillText(sayOf(c, l), pad, y); y -= w * 0.09; }
  font(w * 0.064, 600); for (const line of wrap(ctx, titleOf(c), w - pad * 2, 3).reverse()) { ctx.fillText(line, pad, y); y -= w * 0.088; }
  return cv;
}
export function openShare(c) { sheet(() => html`<${Share} c=${c} />`, { title: '做成圖片', icon: 'image-down', size: 's' }); }
function Share({ c }) {
  const [shape, setShape] = useState('tall'), [out, setOut] = useState(null), [err, setErr] = useState(''), url = useRef(null);
  useEffect(() => { let live = true; setOut(null); setErr(''); draw(c, shape).then((cv) => toBlob(cv, 'image/png')).then((b) => { if (!live) return; if (url.current) URL.revokeObjectURL(url.current); url.current = URL.createObjectURL(b); setOut({ src: url.current, file: new File([b], `${titleOf(c)}.png`, { type: 'image/png' }) }); }, (e) => live && setErr(e.message)); return () => { live = false; }; }, [shape, c.id]);
  useEffect(() => () => url.current && URL.revokeObjectURL(url.current), []);
  return html`<div class="cd-sh"><${Seg} block label="形狀" value=${shape} onChange=${setShape} options=${Object.entries(SHAPES).map(([v, [label]]) => ({ v, label }))} /><div class="cd-sh-p" data-shape=${shape}>${err ? html`<${Note} tone="bad">${err}</${Note}>` : out ? html`<img src=${out.src} alt=${`${titleOf(c)}的倒數圖片`} />` : html`<${Spinner} />`}</div><footer>${out && canShareFile(out.file) && html`<${Btn} block icon="share-2" onClick=${() => shareFile(out.file)}>分享</${Btn}>`}<${Btn} kind="primary" block icon="download" disabled=${!out} onClick=${() => download(out.file, out.file.name)}>存成圖片</${Btn}></footer></div>`;
}
