// 拍下房間：一張 4:5 的圖，像從雜誌撕下來的一頁。可以存起來或傳到聊天。
import { time } from '../../social/kit.mjs';
import { blobURL } from '../../social/media.mjs';
import { picture, things } from './scene.mjs';
import { GOODS } from './goods.mjs';
import { partOf } from './shell.mjs';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const dataURL = async (url) => { const b = await (await fetch(url)).blob(); return new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); }); };
/** 圖片裡的圖片一定要先變成資料網址，不然畫不出來 */
async function inline(room, live) { const ids = new Set(things(room).flatMap((o) => (GOODS.get(o.k).photos ? o.p || [] : []))); for (const id of live?.album?.p || []) ids.add(id); const urls = new Map(); await Promise.all([...ids].map(async (id) => { try { urls.set(id, await dataURL(await blobURL(id))); } catch { /* 這張讀不到就畫空的相框 */ } })); return urls; }
/** → { blob, url, w, h }。o：{ hour, live, title, who, words 要不要字, root 拿字體用 } */
export async function shoot(room, o) {
  const W = 1600, H = o.words ? 2000 : 1600, urls = await inline(room, o.live), night = o.hour < 5.5 || o.hour > 19.5, paper = night ? '#232838' : '#F2EDE4', ink = night ? '#ECE6DA' : '#2B2A30', soft = night ? '#A9AEC0' : '#77727A';   // 內容美術：紙和墨
  const at = new Date(), d = new Date(at); if (o.hour != null) d.setHours(Math.floor(o.hour), Math.round((o.hour % 1) * 60)); const svg = picture(room, { hour: o.hour, urls, live: o.live, clock: d.getHours() * 60 + d.getMinutes(), width: W - 120 });
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })), img = new Image(); img.src = url; await img.decode(); if (urls.size) await wait(160);   // iOS 第一次畫時，圖裡的照片可能還沒解開
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), k = Math.min((W - 120) / img.naturalWidth, (o.words ? 1420 : 1500) / img.naturalHeight), w = img.naturalWidth * k, h = img.naturalHeight * k, y = o.words ? 90 + (1420 - h) / 2 : (H - h) / 2 + 10;
  g.fillStyle = paper; g.fillRect(0, 0, W, H); g.drawImage(img, (W - w) / 2, y, w, h); URL.revokeObjectURL(url);
  if (o.words) {
    const css = getComputedStyle(o.root), serif = css.getPropertyValue('--serif') || 'serif', sans = css.getPropertyValue('--sans') || 'sans-serif', x = 110, fit = (t, size, most, make) => { do g.font = make(size); while (g.measureText(t).width > most && (size -= 3) > 30); };
    g.textBaseline = 'alphabetic'; g.fillStyle = ink; fit(o.title, 92, W - 220, (s) => `700 ${s}px ${serif}`); g.fillText(o.title, x, 1698); g.fillRect(x, 1748, W - 220, 2);
    g.fillStyle = soft; g.font = `400 34px ${sans}`; g.fillText(time.fullDate(at) + ' ' + partOf(o.hour), x, 1812); g.textAlign = 'right'; fit(o.who, 34, 760, (s) => `400 ${s}px ${sans}`); g.fillText(o.who, W - x, 1812); g.textAlign = 'left';
  }
  const blob = await new Promise((r) => c.toBlob(r, 'image/png')); if (!blob) throw new Error('這張圖沒有做出來，關掉其他分頁再試一次。'); return { blob, url: URL.createObjectURL(blob), w: W, h: H };
}
