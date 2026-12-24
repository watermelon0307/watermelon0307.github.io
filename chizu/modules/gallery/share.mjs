// 拿給別人看：先看到對方會看到的樣子，再存成檔案。圖片一張一張重新畫過，拍攝地點和原檔不會跟著出去。
import { html, useMemo, useState } from '../../core/lib.mjs';
import { mix } from '../../core/color.mjs';
import { Btn, Icon, Spinner, Toggle, download, sheet, toast, useAsync } from '../../core/ui.mjs';
import { colorsFor } from '../collection/cover.mjs';
import { canShareFile, shareFile, toBlob } from '../countdown/photo.mjs';
import { photoOf } from '../home/life/photo.mjs';
import { attempt } from '../home/life/kit.mjs';
import { wrap } from '../countdown/share.mjs';
import { imageOf } from '../keepsake/face.mjs';
import { pen } from '../keepsake/paint.mjs';
import { justify } from '../album/rows.mjs';
import { shownOf } from '../album/data.mjs';
import { pageOf, publicOf } from './export.mjs';
import { roomVars } from './halls.mjs';
import { starsOf } from './poster.mjs';

const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.round(w), height: Math.round(h) });
/** 沒有圖的封面照同樣的配色畫一張 */
function drawn(w, W) {
  const c = canvas(W, W / w.ratio), g = c.getContext('2d'), [a, b, k] = colorsFor(w.x), size = W * ([...w.title].length > 8 ? 0.1 : 0.15); g.fillStyle = a; g.fillRect(0, 0, c.width, c.height); g.fillStyle = k; g.fillRect(0, c.height * 0.74, c.width, c.height * 0.06); g.fillStyle = b; g.textBaseline = 'top';
  g.font = `600 ${size}px ${getComputedStyle(document.documentElement).getPropertyValue('--f-title') || 'sans-serif'}`; wrap(g, w.title, W * 0.82, 4).forEach((t, i) => g.fillText(t, W * 0.09, W * 0.1 + i * size * 1.28)); if (w.x.creator) { g.font = `500 ${W * 0.055}px ${getComputedStyle(document.documentElement).getPropertyValue('--f-ui') || 'sans-serif'}`; g.fillText(w.x.creator, W * 0.09, c.height * 0.86); } return c;
}
async function pictureOf(w, side) { if (w.kind === 'words') return null; if (w.art) return (await import('./drawn.mjs')).paintArt(w, side); const id = w.kind === 'cover' ? photoOf(w.x) : shownOf(w.o), im = id && await imageOf(id, side); if (!im) return w.kind === 'cover' ? drawn(w, Math.min(side, 700)) : null; const k = Math.min(1, side / Math.max(im.width, im.height)), c = canvas(im.width * k, im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return c; }
const dataURL = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob); });
async function images(show, onStep) { const out = {}; let n = 0; for (const w of show.works) { const c = await pictureOf(w, w.size === 'xl' || w.size === 'l' ? 1400 : 900); if (c) out[w.id] = await dataURL(await toBlob(c, 'image/jpeg', 0.84)); onStep?.(++n); } return out; }
export async function drawPoster(show) {
  const W = 1200, H = 1600, c = canvas(W, H), g = c.getContext('2d'), v = roomVars(show.ex), works = starsOf(show).slice(0, 9), pics = (await Promise.all(works.map((w) => pictureOf(w, 900)))).filter(Boolean); await document.fonts.ready; const p = pen(g, W, H, { title: show.title, tone: v['--wall'] }), { w, h } = p; p.box(0, 0, w, h, v['--wall']); const ink = v['--on'], size = p.fit(show.title, w - 12, 13, 700, 'title'); p.text(show.title, 6, 11 + size * 0.7, { size, wt: 700, f: 'title', c: ink }); if (show.sub) p.text(show.sub, 6, 18.5 + size * 0.7, { size: 3.6, c: ink, o: 0.8, max: w - 12 });
  const top = 25 + size * 0.7, room = h - top - 13, width = w - 12; let row = 60, rows = []; for (; row > 6; row -= 1) { rows = justify(pics.map((i) => i.width / i.height), width, { row, gap: 2 }); if (rows.reduce((n, r) => n + r.h + 2, 0) <= room) break; } let y = top; for (const r of rows) { let x = 6; for (const i of r.at) { const pw = (pics[i].width / pics[i].height) * r.h; p.pic(x, y, pw, r.h, 0.4, 0, pics[i]); x += pw + 2; } y += r.h + 2; }
  p.line(6, h - 9, w - 6, h - 9, mix(v['--wall'], ink, 0.4), 0.2); p.text(`${show.works.length} 件`, 6, h - 4.4, { size: 3, c: ink, o: 0.8 }); return c;
}
const hand = async (f) => { if (canShareFile(f)) await shareFile(f); else { download(f, f.name, f.type); toast('存好了'); } return true; }, clean = (s) => s.replace(/[\\/:*?"<>|\n]/g, ' ').trim().slice(0, 60) || '展覽', size = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
function Share({ show }) {
  const [o, set] = useState({ text: true, date: false, place: false }), [n, step] = useState(0), [imgs, err] = useAsync(() => images(show, step), [show]), page = useMemo(() => (imgs ? pageOf(publicOf(show, o), roomVars(show.ex), imgs) : ''), [imgs, o]), [busy, go] = useState(''), run = (k, f) => async () => { go(k); await attempt(f, null); go(''); }, photo = show.works.some((w) => w.kind === 'photo' && (w.date || w.place)), pick = (k, label) => html`<label key=${k} class="gy-tg"><span>${label}</span><${Toggle} on=${o[k]} label=${label} onChange=${(v) => set({ ...o, [k]: v })} /></label>`;
  return html`<div class="gy-share"><div class="gy-view">${page ? html`<iframe title="別人會看到的樣子" sandbox="" srcdoc=${page.replace(/<script>[\s\S]*?<\/script>/g, '')} />` : err ? html`<p>圖片沒有讀到，關掉再試一次。</p>` : html`<p><${Spinner} />準備圖片 ${n} / ${show.works.length}</p>`}</div><p class="gy-say"><b>會公開</b>展名、前言、${show.works.length} 件作品的圖和名字</p>${pick('text', '說明和心得')}${photo && [pick('date', '照片的日期'), pick('place', '照片的地點')]}<p class="gy-say is-no"><${Icon} n="shield-check" />照片會重新存過，拍攝資料和座標不會跟著出去。</p><footer><${Btn} kind="primary" size="l" icon="file-code" busy=${busy === 'page'} disabled=${!page} onClick=${run('page', () => hand(new File([page], clean(show.title) + '.html', { type: 'text/html' })))}>存成網頁檔${page ? `（${size(new Blob([page]).size)}）` : ''}</${Btn}><${Btn} size="l" icon="image-down" busy=${busy === 'poster'} onClick=${run('poster', async () => hand(new File([await toBlob(await drawPoster(show), 'image/jpeg', 0.92)], clean(show.title) + '.jpg', { type: 'image/jpeg' })))}>存成海報</${Btn}></footer></div>`;
}
export const shareShow = (show) => { if (!show.works.length) { toast('先掛幾件作品'); return null; } return sheet(() => html`<${Share} show=${show} />`, { title: '拿給別人看', size: 'l' }); };
