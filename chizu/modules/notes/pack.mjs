// 深度封存：把內容壓縮成一小段文字放在 packed，平常不載入、不進搜尋；打開時再拿出來。
// 沒有壓縮功能的瀏覽器照樣可以用，只是不會變小。
import { store } from '../../core/store.mjs';
import { excerptOf } from './data.mjs';

const toB64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(s); };
const fromB64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

export async function pack(blocks) {
  const text = JSON.stringify(blocks || []);
  if (typeof CompressionStream === 'undefined') return 'raw:' + text;
  return 'gz:' + toB64(await through(new TextEncoder().encode(text), new CompressionStream('gzip')));
}
export async function unpack(packed) {
  if (packed.startsWith('raw:')) return JSON.parse(packed.slice(4));
  if (typeof DecompressionStream === 'undefined') throw new Error('這個瀏覽器打不開深度封存的內容，請更新瀏覽器後再試。');
  return JSON.parse(new TextDecoder().decode(await through(fromB64(packed.slice(3)), new DecompressionStream('gzip'))));
}

/** 收得最深：封存並壓縮。上鎖的筆記本來就讀不到內容，只封存 */
export async function deepArchive(ids) {
  const notes = [].concat(ids).map((id) => store.peek(id)).filter((n) => n && !n.packed), done = [];
  for (const n of notes) done.push([n.id, n.sealed ? { archived: true, pinned: false } : { archived: true, pinned: false, packed: await pack(n.blocks), blocks: [], excerpt: excerptOf(n.blocks, 90) }]);
  store.tx(done.length > 1 ? `深度封存 ${done.length} 則` : '深度封存', () => { for (const [id, patch] of done) store.update(id, patch, { keepTime: true }); });
  return done.length;
}
/** 從深度封存拿出來，變回一般的筆記 */
export async function wakeUp(id) {
  const n = store.peek(id);
  if (!n?.packed) return n;
  const blocks = await unpack(n.packed);
  return store.update(id, { blocks, packed: null, archived: false, excerpt: excerptOf(blocks) }, { label: '取出封存的筆記', keepTime: true });
}
