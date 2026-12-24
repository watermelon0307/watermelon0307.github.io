// 照片、影片、語音：選了就在背景先傳，按發布的時候多半已經好了。每一樣東西是一個物件：
//   { key, src 這台裝置上的預覽, w, h, secs, up 傳到哪裡 0–1, bad 沒傳成功, id 傳好之後的編號, … }
import { h } from '../social/kit.mjs';
import { uuid } from '../social/net.mjs';
import { shrink, putMedia, dropMedia } from '../social/media.mjs';

const lanes = [Promise.resolve(), Promise.resolve()]; let turn = 0;   // 同時傳兩個：再多手機網路反而更慢
const line = (fn) => { const i = turn++ % 2, p = lanes[i].then(fn); lanes[i] = p.catch(() => {}); return p; };

/** 一張照片：看大圖用長邊 1600 的，動態流另外存一張 720 的，捲起來才快 */
export async function photo(file) {
  const big = await shrink(file, { side: 1600, bytes: 720000 }), small = Math.max(big.w, big.h) > 760 ? await shrink(big.data, { side: 720, bytes: 170000 }) : null;
  return { key: uuid(), src: (small || big).data, w: big.w, h: big.h, alt: '', up: 0, put: async (go) => { const id = await putMedia(big.data, { w: big.w, h: big.h }, (p) => go(p * .85)); return { id, t: small ? await putMedia(small.data, { w: small.w, h: small.h }) : null }; } };
}
const until = (el, type, ms) => new Promise((ok, no) => { const t = setTimeout(() => no(new Error('等太久')), ms); el.addEventListener(type, () => { clearTimeout(t); ok(); }, { once: true }); el.addEventListener('error', () => { clearTimeout(t); no(new Error('讀不出來')); }, { once: true }); });
/** 一段影片：最多 20 MB。讀得出畫面就截一張當封面，讀不出來也照傳 */
export async function film(file) {
  const type = file.type.split(';')[0]; if (!/^video\/(mp4|webm|quicktime)$/.test(type)) throw new Error('這種影片放不上去，換成 MP4 再試。');
  if (file.size > 20 * 1024 * 1024) throw new Error('影片要在 20 MB 以內，剪短一點再選。');
  const src = URL.createObjectURL(file), v = h('video', { muted: true, playsinline: true, preload: 'auto' }); let still = null, w = 0, hh = 0, secs = 0;
  try {
    const seen = until(v, 'loadeddata', 8000); v.src = src; v.load(); await seen; w = v.videoWidth; hh = v.videoHeight; secs = Number.isFinite(v.duration) ? Math.max(1, Math.round(v.duration)) : 0;
    const there = until(v, 'seeked', 4000); v.currentTime = Math.min(1, (v.duration || 0) / 3); await there;
    const c = h('canvas', { width: w, height: hh }); c.getContext('2d').drawImage(v, 0, 0); still = await shrink(c.toDataURL('image/jpeg', .9), { side: 960, bytes: 240000 });
  } catch { /* 這台裝置讀不出這種影片的畫面：沒有封面，還是傳得上去 */ }
  v.removeAttribute('src'); v.load();
  return { key: uuid(), src, still: still?.data || '', w, h: hh, secs, up: 0, put: async (go) => { const poster = still ? await putMedia(still.data, { w: still.w, h: still.h }) : null, id = await putMedia(file, { w, h: hh, secs, name: file.name }, go); return { id, poster }; } };
}
export const sound = (r) => ({ key: uuid(), src: r.data, secs: Math.min(60, r.secs), wave: r.wave, up: 0, put: async (go) => ({ id: await putMedia(r.data, { secs: r.secs }, go) }) });

/** 開始傳。tick(x) 有進度、傳好、失敗的時候叫；傳到一半被拿掉的，傳完馬上刪 */
export function send(x, tick) {
  x.bad = null; x.up = 0;
  return (x.wait = line(async () => {
    if (x.gone) return; const got = await x.put((p) => { x.up = Math.min(.99, p); tick(x); });
    Object.assign(x, got, { up: 1, put: null, fresh: true }); if (x.gone) toss(x);
  }).catch((e) => { x.bad = e; }).then(() => tick(x)));
}
/** 不要了。只刪這一次傳上去的：從草稿、別的畫面帶進來的可能還有別的地方在用，沒人用的伺服器兩天後會清 */
export function toss(x) { x.gone = true; if (x.src?.startsWith('blob:')) URL.revokeObjectURL(x.src); const ids = [x.id, x.t, x.poster].filter(Boolean); if (x.fresh && ids.length) dropMedia(ids).catch(() => { /* 沒刪到也沒關係，同上 */ }); }
/** 相簿裡可以選的 */
export const ACCEPT = 'image/*,video/mp4,video/webm,video/quicktime';
