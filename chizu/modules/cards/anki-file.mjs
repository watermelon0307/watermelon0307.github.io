// 打開 Anki 的檔案：找出牌組資料庫與媒體清單，三種版本都讀得了。只碰檔案本身，不管卡片長什麼樣。
//   const pack = await openPack(File、Blob 或 bytes)
//   pack.db → SQLite 的位元組　pack.names → Map(媒體檔名 → 位置)　await pack.media(檔名) → 位元組（壞掉或沒有的回 null）
// 新版（Anki 2.1.50 起的預設）：collection.anki21b、媒體清單、每一個媒體檔都各自用 Zstandard 壓過，清單改成 protobuf，meta 寫著版本。
// 舊版：collection.anki21 或 collection.anki2，媒體清單是 JSON。新版檔案裡也放了一個 collection.anki2，但那只有一張「請更新 Anki」的提示卡。
import { crc32 } from '../../fmt/zip.mjs';
import { openZip, takeOut } from '../files/zipread.mjs';
import { isSqlite } from './sqlite.mjs';

export class AnkiError extends Error { constructor(m) { super(m); this.name = 'AnkiError'; } }
export const LIMITS = { db: 300e6, media: 200e6 };                                 // 解開後的大小。資料庫要整個放進記憶體，再大手機和平板會直接把分頁關掉
const SAY = {
  open: '這個檔案打不開：不是 Anki 匯出的 .apkg 或 .colpkg，或是下載到一半。',
  none: '檔案裡找不到 Anki 的牌組資料。',
  bad: '這個檔案有一部分壞了，可能沒有下載完。請重新下載，或在 Anki 裡重新匯出一次。',
  newer: '這是更新版的 Anki 存的檔案，這裡還讀不懂。請在 Anki 匯出時勾選「支援舊版 Anki（較慢／檔案較大）」，再把新的檔案拿來。',
  lib: '讀新版 Anki 檔案的程式還沒下載到，連上網路後再試一次。'
};
const tooBig = (max) => new AnkiError(`這份牌組解開後超過 ${Math.round(max / 1e6)} MB，瀏覽器放不下。請在 Anki 裡一次匯出一個牌組，分幾次拿來。`);
export const rest = () => new Promise((ok) => setTimeout(ok));
const utf8 = new TextDecoder(), bytesOf = async (blob) => new Uint8Array(await blob.arrayBuffer());

export async function openPack(source, limits = LIMITS) {
  const blob = source instanceof Blob ? source : new Blob([source]), head = await bytesOf(blob.slice(0, 101)), alone = isSqlite(head) || isZstd(head);
  if (alone) { if (blob.size > limits.db) throw tooBig(limits.db); const b = await bytesOf(blob); return { db: isZstd(head) ? await unzstd(b, limits.db, sqliteSize) : b, names: new Map(), media: async () => null }; }
  let list; try { list = await openZip(blob); } catch { throw new AnkiError(SAY.open); }
  const files = new Map(list.map((e) => [e.name, e])), read = (name) => readEntry(blob, files.get(name), limits.db);
  if (files.has('meta') && (proto(await read('meta'))[1]?.[0] || 0) > 3) throw new AnkiError(SAY.newer);
  const main = ['collection.anki21b', 'collection.anki21', 'collection.anki2'].find((n) => files.has(n)); if (!main) throw new AnkiError(SAY.none);
  const packed = main === 'collection.anki21b', raw = await read(main); if (packed && !isZstd(raw)) throw new AnkiError(SAY.bad);
  const db = packed ? await unzstd(raw, limits.db, sqliteSize) : raw, names = files.has('media') ? await read('media').then((b) => mediaNames(b, packed)).catch((e) => { if (e.message === SAY.lib) throw e; return new Map(); }) : new Map();
  for (const [name, m] of names) if (!files.has(m.at)) names.delete(name);
  return { db, names, async media(name) { const m = names.get(key(name)); if (!m) return null; try { const b = await readEntry(blob, files.get(m.at), limits.media); return packed && isZstd(b) ? await unzstd(b, limits.media, () => m.size) : b; } catch (e) { if (e.message === SAY.lib) throw e; return null; } } };
}
/** 同一個檔名，Mac 和 Windows 存的寫法不一樣，比對前先統一 */
export const key = (name) => String(name).normalize('NFC');

async function readEntry(blob, e, max) {
  if (e.size > max) throw tooBig(max); let b; try { b = await bytesOf(await takeOut(blob, e)); } catch (x) { throw new AnkiError(/密碼/.test(x.message) ? '這個檔案有密碼，這裡解不開。' : SAY.bad); }
  if (b.length !== e.size || (e.crc && crc32(b) !== e.crc)) throw new AnkiError(SAY.bad); return b;
}
async function mediaNames(b, packed) {
  const out = new Map(); if (!packed) { for (const [at, name] of Object.entries(JSON.parse(utf8.decode(b)))) out.set(key(name), { at, size: 0 }); return out; }
  // 新版清單沒有寫檔案叫幾號：第幾個就是幾號
  (proto(await unzstd(b, 64e6))[1] || []).forEach((x, i) => { const m = proto(x); if (m[1]) out.set(key(utf8.decode(m[1][0])), { at: String(i), size: m[2]?.[0] || 0 }); }); return out;
}

// ---------- Zstandard ----------
let lib = null; const zstd = () => (lib ||= import('../../vendor/fzstd.mjs').catch(() => { lib = null; throw new AnkiError(SAY.lib); }));
export const isZstd = (b) => b?.length > 5 && b[0] === 0x28 && b[1] === 0xb5 && b[2] === 0x2f && b[3] === 0xfd;
// 檔頭寫著要多大的工作區。先看過：壞掉或有心人做的檔會一次要走好幾 GB
function workspace(b) {
  if (!(b[4] & 32)) return 2 ** (10 + (b[5] >> 3)) * (1 + (b[5] & 7) / 8); const kind = b[4] >> 6, at = 5 + [0, 1, 2, 4][b[4] & 3];
  return kind < 2 ? 65792 : kind === 2 ? b[at] + b[at + 1] * 256 + b[at + 2] * 65536 + b[at + 3] * 16777216 : Infinity;
}
/** 一塊一塊解，超過上限馬上停。sizeOf(第一塊) 說得出總共多大就一次配好，省掉一半的記憶體 */
export async function unzstd(bytes, max, sizeOf = () => 0) {
  const { Decompress } = await zstd(); let out = new Uint8Array(0), n = 0; if (workspace(bytes) > max) throw tooBig(max);
  const room = (need) => { if (need > max) throw tooBig(max); let next; try { next = new Uint8Array(need); } catch { throw tooBig(max); } next.set(out.subarray(0, n)); out = next; };
  const take = (part) => { const need = n + part.length; if (!n) room(Math.max(need, sizeOf(part))); else if (need > out.length) room(Math.max(need, Math.min(max, out.length * 2))); out.set(part, n); n = need; };
  const z = new Decompress(take), STEP = 1 << 21; try { for (let i = 0; i < bytes.length; i += STEP) { if (i) await rest(); z.push(bytes.subarray(i, i + STEP), i + STEP >= bytes.length); } } catch (e) { throw e instanceof AnkiError ? e : new AnkiError(SAY.bad); }
  return out.subarray(0, n);
}
// SQLite 的開頭就寫著一頁多大、一共幾頁
const sqliteSize = (b) => { if (!isSqlite(b)) return 0; const v = new DataView(b.buffer, b.byteOffset, b.byteLength), page = v.getUint16(16); return (page === 1 ? 65536 : page) * v.getUint32(28); };

// ---------- protobuf ----------
/** 只需要拿出第幾格是什麼：{ 格號: [值, …] }，文字與子結構是位元組 */
export function proto(b) {
  const out = {}; if (!(b instanceof Uint8Array)) return out; let i = 0;
  const num = () => { let v = 0, k = 1; for (;;) { const x = b[i++]; if (x === undefined) return v; v += (x & 127) * k; if (x < 128) return v; k *= 128; } }, cut = (n) => b.subarray(i, i += n);
  while (i < b.length) { const tag = num(), kind = tag % 8; if (![0, 1, 2, 5].includes(kind)) return out; (out[Math.floor(tag / 8)] ||= []).push(kind === 0 ? num() : cut(kind === 2 ? num() : kind === 1 ? 8 : 4)); }
  return out;
}
