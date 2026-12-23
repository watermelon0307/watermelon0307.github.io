// 寵物、農場、房間都會用到的小零件：像素圖示、三個小程式之間互相拿資料。
import { h } from '../social/kit.mjs';
import { rpc } from '../social/net.mjs';
import { MiniStore } from './store.mjs';
import { bake } from './pix.mjs';
import { thing } from './things.mjs';

/** 把一塊 Pix 放進固定大小的格子，用整數倍放大、置中；比格子還大的（只有一倍螢幕會遇到）縮進格子裡。同一張圖重畫時沿用舊的 canvas。排在一起的圖給一樣的 fit（最大那張的格數），倍數就會一樣 */
export function pixel(pix, size = 40, { key, dim, class: cls, max, fit = 0 } = {}) {
  const dpr = globalThis.devicePixelRatio || 1, r = pix ? size * dpr / Math.max(pix.w, pix.h, fit) : 1, k = (r < 1 ? r : Math.min(max ? max * dpr : 99, Math.floor(r))) / dpr;
  return h('span.mpx', { key: key && 'px-' + key + '-' + size, class: [dim && 'dim', cls], style: { width: size + 'px', height: size + 'px' }, 'aria-hidden': 'true' }, pix && h('canvas', { width: pix.w, height: pix.h, style: { width: pix.w * k + 'px', height: pix.h * k + 'px', ...(r < 1 && { imageRendering: 'auto' }) }, ref: (c) => { if (c.__pix === pix) return; c.__pix = pix; c.width = pix.w; c.height = pix.h; c.getContext('2d').drawImage(bake(pix), 0, 0); } }));
}
export const thingPix = (k, size, o) => pixel(thing(k), size, { key: k, ...o });

/** 同一個聊天室裡另一個小程式的資料（寵物看倉庫、房間看寵物）。拿不到就當作沒有，不擋住自己的畫面 */
export function beside(app, key, onchange) {
  const s = new MiniStore(app.room.id, key); let dead = false; s.on(() => !dead && onchange?.());
  const ready = s.open().then(() => { if (dead) s.close(); return s; }, () => s);
  app.on(() => { dead = true; s.close(); }); return { store: s, ready };
}
export const farmOf = (s) => s.list('farm')[0] || null;
/** 伺服器函式：回傳的 items 直接收進資料裡 */
export async function act(name, args, ...stores) { const r = await rpc(name, args); for (const s of stores) s.absorb(r.items.filter((x) => x.app === s.app)); return r; }
export const zone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || null; } catch { return null; } };
export const seasonNow = (now) => { const m = new Date(now).getMonth() + 1; return m >= 3 && m <= 5 ? 0 : m >= 6 && m <= 8 ? 1 : m >= 9 && m <= 11 ? 2 : 3; };
