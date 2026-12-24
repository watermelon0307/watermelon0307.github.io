// 我的表情包：資料和動作。裝扮的「表情包」分頁、聊天室的表情面板共用。
import { cache, rpc, uuid } from '../../social/net.mjs';
import { dropMedia, mediaURL, putMedia, readData } from '../../social/media.mjs';

export const PACKS = 20, EACH = 40, BYTES = 74000;   // 傳出去是一段 data URL，上限約 100 KB
const store = cache('packs', 160000), seen = cache('packs-from', 40000), subs = new Set();
/** 手上有的；null＝還沒讀過 */
export const packs = () => store.get()?.packs || null;
export const on = (fn) => { subs.add(fn); return () => subs.delete(fn); };
const take = (r) => { store.set(r); for (const fn of [...subs]) fn(r.packs); return r.packs; };
const ask = async (name, args) => take(await rpc(name, args));
export const load = () => rpc('sticker_packs').then(take);
export const savePack = (id, name) => rpc('sticker_pack_save', { p_id: id, p_name: name }).then(take);
export const dropPack = (id, back = false) => rpc('sticker_pack_drop', { p_id: id, p_back: back }).then(take);
export const setSticker = (id, name, pack = null) => rpc('sticker_set', { p_id: id, p_name: name, p_pack: pack }).then(take);
export const dropStickers = (ids, back = false) => rpc('sticker_drop', { p_ids: ids, p_back: back }).then(take);
export const order = (ids, pack = null) => rpc('sticker_order', { p_ids: ids, p_pack: pack }).then(take);
/** 一張圖放進一包 */
export async function add(pack, blob, { name = '', w, h } = {}) {
  const id = uuid(), m = await putMedia(blob, { name: name || '表情', w, h });
  try { return { id, packs: await ask('sticker_add', { p_id: id, p_pack: pack, p_media: m, p_name: name }) }; } catch (e) { dropMedia([m]).catch(() => {}); throw e; }
}
export const url = mediaURL;
/** 傳到聊天室要的 data URL */
export const dataOf = async (m) => readData(await (await fetch(await mediaURL(m))).blob());

const hash = async (blob) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()))].slice(0, 12).map((x) => x.toString(16).padStart(2, '0')).join('');
/** 聊天裡收到的一張 → 放進「收到的」那一包；放過了就說在哪一包。回傳一句話 */
export async function keep(img, name = '') {
  const blob = await (await fetch(img)).blob(), key = await hash(blob); let list = packs() || await load(); const had = seen.get() || {}, old = had[key] && list.find((p) => p.items.some((s) => s.id === had[key])); if (old) return '已經在「' + old.name + '」裡了';
  let to = list.find((p) => p.name === '收到的' && p.items.length < EACH) || (list.length >= PACKS ? list.find((p) => p.items.length < EACH) : null); if (!to) { const id = uuid(), n = list.filter((p) => p.name.startsWith('收到的')).length; list = await savePack(id, '收到的' + (n ? ' ' + (n + 1) : '')); to = list.find((p) => p.id === id); }
  const size = await createImageBitmap(blob).then((b) => ({ w: b.width, h: b.height }), () => ({})), r = await add(to.id, blob, { name: String(name).slice(0, 20), ...size }); seen.set(Object.fromEntries([...Object.entries(had).slice(-300), [key, r.id]])); return '放進「' + to.name + '」了';
}
