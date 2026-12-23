// 上鎖的筆記：用使用者自己設的密碼加密後才存。密碼不會留在任何地方，忘了就打不開，這是故意的。
// 存法：{ secret:true, cipher:{ v:1, iter, salt, iv, data } }，blocks 清空。打開後只在記憶體裡，五分鐘沒動就關回去。
import { signal } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { excerptOf } from './data.mjs';

const ITER = 600000, IDLE = 5 * 60000, enc = new TextEncoder(), dec = new TextDecoder(), b64 = (u) => { let s = ''; const a = new Uint8Array(u); for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode(...a.subarray(i, i + 32768)); return btoa(s); }, un = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const boxes = signal(new Map()), set = (id, v) => { const m = new Map(boxes.peek()); if (v) m.set(id, v); else m.delete(id); boxes.value = m; };
const timers = new Map(), touch = (id) => { clearTimeout(timers.get(id)); timers.set(id, setTimeout(() => closeBox(id), IDLE)); };
export const canLock = () => !!globalThis.crypto?.subtle;
async function keyOf(pass, salt, iter = ITER) { const k = await crypto.subtle.importKey('raw', enc.encode(pass.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']); return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); }
const seal = async (key, salt, iter, blocks) => { const iv = crypto.getRandomValues(new Uint8Array(12)); return { v: 1, iter, salt: b64(salt), iv: b64(iv), data: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(blocks)))) }; };

/** 上鎖：內容加密，摘要、復原步驟、以前的版本都清掉 */
export async function lockNote(id, pass) {
  const o = store.peek(id), salt = crypto.getRandomValues(new Uint8Array(16)), key = await keyOf(pass, salt), cipher = await seal(key, salt, ITER, o.blocks);
  store.update(id, { secret: true, cipher, blocks: [], excerpt: '' }, { undo: false }); await store.forget(id);
}
/** 打開 → true；密碼不對 → false */
export async function openNote(id, pass) {
  const c = store.peek(id)?.cipher; if (!c) return false; const salt = un(c.salt), key = await keyOf(pass, salt, c.iter);
  try { const blocks = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un(c.iv) }, key, un(c.data)))); set(id, { blocks, key, salt, iter: c.iter }); touch(id); return true; } catch { return false; }
}
export const boxOf = (id) => boxes.value.get(id) || null;
const waiting = new Map();
export function writeBox(id, blocks) { const x = boxes.peek().get(id); if (!x) return; set(id, { ...x, blocks }); touch(id); clearTimeout(waiting.get(id)); waiting.set(id, setTimeout(() => flushBox(id), 500)); }
async function flushBox(id) { clearTimeout(waiting.get(id)); if (!waiting.delete(id)) return; const x = boxes.peek().get(id); if (!x) return; const cipher = await seal(x.key, x.salt, x.iter, x.blocks); if (store.peek(id)?.secret) store.update(id, { cipher }, { undo: false }); }
export async function closeBox(id) { clearTimeout(timers.get(id)); timers.delete(id); await flushBox(id); set(id, null); }
/** 不用密碼了：變回一般筆記 */
export async function unlockNote(id) { const x = boxes.peek().get(id); if (!x) return; clearTimeout(waiting.get(id)); waiting.delete(id); store.update(id, { secret: false, cipher: null, blocks: x.blocks, excerpt: excerptOf(x.blocks, store.peek(id).title) }, { label: '拿掉密碼' }); set(id, null); }
globalThis.addEventListener?.('pagehide', () => { for (const id of waiting.keys()) flushBox(id); });
