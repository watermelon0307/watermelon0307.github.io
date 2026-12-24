// 看到別人的作品，放進自己的坑單：資料抄過來，封面自己留一份（朋友換掉或刪掉也不影響）。
import { uuid } from '../../social/net.mjs';
import { mediaURL, putMedia, shrink } from '../../social/media.mjs';
import * as store from './store.mjs';

const KEEP = ['title', 'alt', 'kind', 'year', 'creator', 'total', 'unit', 'unit_name', 'art'], some = (w) => Object.fromEntries(KEEP.filter((k) => w[k]).map((k) => [k, w[k]]));
async function photo(id, cover) {
  try { const b = await (await fetch(await mediaURL(cover))).blob(), p = await shrink(b, { side: 900, bytes: 400000 }); await store.change(id, { cover: await putMedia(p.data, { name: 'cover.jpg' }) }, 0); } catch { /* 照片拿不到：就用排字的封面 */ }
}
/** 收一部；回傳我這邊的那一部 */
export function adopt(w, state = 'want') { const got = store.add({ ...some(w), state }); if (w.cover) photo(got.id, w.cover); return got; }
/** 一次收很多 → { n, same, batch }。照片在背後慢慢抄，最多四十張 */
export async function adoptMany(list, source) {
  const rows = list.map((w) => ({ id: uuid(), ...some(w), state: 'want' })), r = await store.addMany(rows, { source });
  (async () => { let n = 0; for (const [i, x] of rows.entries()) if (list[i].cover && store.get(x.id) && n++ < 40) await photo(x.id, list[i].cover); })();
  return r;
}
