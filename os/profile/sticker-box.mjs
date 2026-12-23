// 個人表情包的資料：裝扮間、聊天室的貼圖面板、「存成表情」共用。
//   box.get() / box.pull() / box.on(fn)            { mine:[包…], kept:[包…] }；包＝{ id, name, mine, share, owner, got, fans, count, items:[{id,m,name,w,h,anim}] }
//   prepare(File｜Blob｜data URL) → { blob, w, h, anim, url }   保留透明；會動的小檔（GIF／WebP／APNG）原封不動，太大的說清楚
//   add(包的編號｜null, [{blob,w,h,anim,name}…], 進度) → 新的 { mine, kept }   null＝放進「我的表情」（沒有就開一包）
//   art(表情, { size }) → 節點                      圖片跟著個人媒體拿；拿不到顯示名字
import { h, okImg } from '../social/kit.mjs';
import { mediaURL, putMedia } from '../social/media.mjs';
import { cache, pid, rpc, uid, uuid } from '../social/net.mjs';

const store = cache('stickers', 500000), subs = new Set(), MAX = 300 * 1024, bad = (m) => Object.assign(new Error(m), { code: 'LOCAL' });
export const box = {
  v: null, u: '', at: 0,
  get() { if (this.u !== uid()) { this.u = uid(); this.v = store.get(); this.at = 0; } return this.v; },
  keep(v) { this.u = uid(); this.v = v; this.at = Date.now(); store.set(v); for (const f of [...subs]) try { f(v); } catch (e) { console.warn('[outfit]', e); } return v; },
  async pull(force) { if (!force && this.get() && Date.now() - this.at < 60000) return this.v; const u = uid(), v = await rpc('stickers'); return u === uid() ? this.keep(v) : v; },
  on(fn) { subs.add(fn); this.ear ||= window.WarmthLink?.listen?.((t, net) => { if (t === 'stickers' && !net) { this.at = 0; this.pull(true).catch(() => {}); } }); return () => subs.delete(fn); }
};
/** 檔案裡是不是動畫：GIF 兩張以上、WebP 有 ANIM、PNG 有 acTL */
export async function moving(blob) {
  const b = new Uint8Array(await blob.arrayBuffer()), at = (i, s) => [...s].every((c, k) => b[i + k] === c.charCodeAt(0)), find = (s, to) => { for (let i = 0; i < Math.min(b.length, to) - s.length; i++) if (at(i, s)) return true; return false; };
  if (at(0, 'GIF8')) { let n = 0; for (let i = 0; i < b.length - 9 && n < 2; i++) if (b[i] === 0x21 && b[i + 1] === 0xF9 && b[i + 2] === 4) n++; return n > 1; }
  if (at(0, 'RIFF') && at(8, 'WEBP')) return find('ANIM', 200); if (at(1, 'PNG')) return find('acTL', 400); return false;
}
const load = (u) => new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => no(bad('這個檔案不是圖片，或是壞掉了')); im.src = u; });
/** 畫好的 canvas → 不超過 300 KB 的透明圖 */
export async function pack(cv) {
  let c = cv; for (let i = 0; i < 6; i++) { for (const [t, q] of [['image/png'], ['image/webp', .92], ['image/webp', .8]]) { const b = await new Promise((r) => c.toBlob(r, t, q)); if (b && b.type === t && b.size <= MAX * .97) return { blob: b, w: c.width, h: c.height, anim: false }; } const n = document.createElement('canvas'); n.width = Math.round(c.width * .8); n.height = Math.round(c.height * .8); const g = n.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, n.width, n.height); c = n; }
  throw bad('這張圖縮不下來，換一張試試');
}
export async function prepare(input, { side = 480 } = {}) {
  const blob = typeof input === 'string' ? await (await fetch(input)).blob() : input; if (blob.type && !/^image\//.test(blob.type)) throw bad('只能放圖片'); if (blob.type === 'image/svg+xml') throw bad('不支援 SVG，換成 PNG 或 WebP');
  const url = URL.createObjectURL(blob), im = await load(url), w = im.naturalWidth, hh = im.naturalHeight;
  if (/gif|webp|png/.test(blob.type) && await moving(blob)) { if (blob.size > MAX) throw bad('會動的表情最大 300 KB，先縮小再放'); return { blob, w, h: hh, anim: true, url }; }
  if (/webp|png/.test(blob.type) && blob.size <= MAX && Math.max(w, hh) <= side) return { blob, w, h: hh, anim: false, url };
  const k = Math.min(1, side / Math.max(w, hh)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(hh * k)); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height);
  URL.revokeObjectURL(url); const out = await pack(c); return { ...out, url: URL.createObjectURL(out.blob) };
}
export async function add(pack, items, onpart) {
  let to = pack; if (!to) { const v = box.get() || await box.pull(); to = v.mine.find((p) => p.count < 120)?.id; if (!to) { to = uuid(); await rpc('sticker_pack_save', { p_id: to, p_name: '我的表情' }); } }
  const list = []; for (const [i, x] of items.entries()) { list.push({ id: uuid(), m: x.m || await putMedia(x.blob, { w: x.w, h: x.h, name: x.name || '表情' }), name: x.name || '', w: x.w, h: x.h, anim: !!x.anim }); onpart?.(i + 1, items.length); }
  let v = null; for (let i = 0; i < list.length; i += 40) v = await rpc('stickers_put', { p_pack: to, p_items: list.slice(i, i + 40) }); return box.keep(v);
}
export const change = async (what, ids, to) => box.keep(await rpc('stickers_set', { p_do: what, p_ids: ids, ...(to != null ? { p_to: to } : {}) }));
export function art(s, { cls = '', size } = {}) {
  return h('span.sk-a', { key: s.m || s.id, keep: true, class: cls, style: size ? { '--k': size + 'px' } : undefined, ref: (el) => {
    if (el.dataset.m === s.m) return; el.dataset.m = s.m; const im = new Image(); im.alt = s.name || '表情'; im.draggable = false; im.decoding = 'async';
    const go = () => mediaURL(s.m).then((u) => { im.src = u; el.classList.add('ok'); el.replaceChildren(im); }, () => { el.classList.add('lost'); el.textContent = s.name || '看不到這張'; });
    if (size) go(); else { const io = new IntersectionObserver((x) => { if (x.some((y) => y.isIntersecting)) { io.disconnect(); go(); } }, { rootMargin: '200px' }); io.observe(el); }
  } });
}
export const mineId = pid, imgOK = okImg;
