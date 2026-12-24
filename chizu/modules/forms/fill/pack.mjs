// 代碼：把一份回覆（或一整份題目）變成可以貼在聊天裡、做成 QR、放進網址的一串字；自動送回時再加密。
// 格式：記號＋壓縮方式＋內容＋'.'＋檢查碼。貼上時被插進換行或空白也讀得回來，少一段會發現。
const enc = new TextEncoder(), dec = new TextDecoder('utf-8', { fatal: true });
export const ANSWER = 'CZ1', FORM = 'CF1', SEALED = 'CE1';
export const MAX_OUT = 40 * 1048576;
/** 收下的人回一聲的地方。編號寫在加密的內容裡，解得開的人才知道 */
export const okTopic = (ref) => 'chizu-ok-' + ref;

export function toUrl(bytes) { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
export const fromUrl = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const TABLE = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
export function crc(text) { let c = 0xffffffff; for (const b of enc.encode(text)) c = TABLE[(c ^ b) & 255] ^ (c >>> 8); return ((c ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0'); }

// 壓縮交給瀏覽器；舊一點的瀏覽器沒有，就不壓，只是長一點
async function through(stream, bytes) {
  const w = stream.writable.getWriter(), r = stream.readable.getReader(), out = []; let n = 0; w.write(bytes).catch(() => {}); w.close().catch(() => {});
  for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > MAX_OUT) { r.cancel().catch(() => {}); throw new Error('內容太大'); } out.push(value); }
  const all = new Uint8Array(n); let at = 0; for (const p of out) { all.set(p, at); at += p.length; } return all;
}
const native = (kind) => { try { return new globalThis[kind]('deflate-raw'); } catch { return null; } };
async function squeeze(bytes, zip) { if (zip) return zip.deflateSync(bytes, { level: 9 }); const s = native('CompressionStream'); return s ? through(s, bytes) : null; }
async function expand(bytes, zip) { const s = native('DecompressionStream'); if (s) return through(s, bytes); if (zip) return zip.inflateSync(bytes); throw new Error('這個瀏覽器太舊，解不開壓縮過的內容'); }

const sum = (mark, body) => crc(mark + body);
export async function pack(mark, data, zip) {
  const raw = enc.encode(JSON.stringify(data)), small = await squeeze(raw, zip), body = small && small.length < raw.length ? 'z' + toUrl(small) : 'p' + toUrl(raw);
  return `${mark}${body}.${sum(mark, body)}`;
}
const BROKEN = '代碼不完整，可能貼上時少了一段。請對方再傳一次，或改傳檔案。';
export async function unpack(mark, code, zip) {
  const m = new RegExp(`^${mark}([pz][A-Za-z0-9_-]+)\\.([0-9a-f]{8})$`).exec(String(code).replace(/\s+/g, '')); if (!m || sum(mark, m[1]) !== m[2]) throw new Error(BROKEN);
  const bytes = fromUrl(m[1].slice(1)); try { return JSON.parse(dec.decode(m[1][0] === 'z' ? await expand(bytes, zip) : bytes)); } catch (e) { throw /太/.test(e.message) ? e : new Error(BROKEN); }
}
/** 一大段文字（可能是好幾個人的訊息貼在一起）裡的每一個代碼 */
export const findCodes = (text, mark = ANSWER) => [...new Set((String(text).match(new RegExp(`${mark}[pz][A-Za-z0-9_\\-\\s]+\\.[0-9a-f]{8}`, 'g')) || []).map((c) => c.replace(/\s+/g, '')))];

// ---------- 加密：只有出題的人打得開 ----------
// 表單裡只放公開的那一半鑰匙；每份回覆另外產生一次性的鑰匙，經過的人（推播伺服器、拿到同一份表單的人）都看不到內容。
const EC = { name: 'ECDH', namedCurve: 'P-256' }, subtle = () => { if (!globalThis.crypto?.subtle) throw new Error('這個瀏覽器不能加密'); return crypto.subtle; };
async function secretOf(mine, theirs, salt, use) {
  const bits = await subtle().deriveBits({ name: 'ECDH', public: theirs }, mine, 256), base = await subtle().importKey('raw', bits, 'HKDF', false, ['deriveKey']);
  return subtle().deriveKey({ name: 'HKDF', hash: 'SHA-256', salt, info: enc.encode('chizu-form') }, base, { name: 'AES-GCM', length: 256 }, false, [use]);
}
export async function newKeys() { const k = await subtle().generateKey(EC, true, ['deriveBits']); return { pub: toUrl(new Uint8Array(await subtle().exportKey('raw', k.publicKey))), key: JSON.stringify(await subtle().exportKey('jwk', k.privateKey)) }; }
export async function lock(pub, text) {
  const once = await subtle().generateKey(EC, true, ['deriveBits']), mine = new Uint8Array(await subtle().exportKey('raw', once.publicKey)), iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await secretOf(once.privateKey, await subtle().importKey('raw', fromUrl(pub), EC, false, []), mine, 'encrypt'), box = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv }, key, enc.encode(text)));
  const all = new Uint8Array(77 + box.length); all.set(mine); all.set(iv, 65); all.set(box, 77); return toUrl(all);
}
export async function unlock(key, sealed) {
  const all = fromUrl(sealed), once = all.subarray(0, 65), mine = await subtle().importKey('jwk', JSON.parse(key), EC, false, ['deriveBits']);
  const aes = await secretOf(mine, await subtle().importKey('raw', once, EC, false, []), once, 'decrypt'); return dec.decode(await subtle().decrypt({ name: 'AES-GCM', iv: all.subarray(65, 77) }, aes, all.subarray(77)));
}
// 推播一則最多 4096 個字，長的切成幾段，收的時候再接起來
export function cut(id, box, size = 3600) { const n = Math.ceil(box.length / size); return Array.from({ length: n }, (_, i) => `${SEALED}.${id}.${i + 1}.${n}.${box.slice(i * size, (i + 1) * size)}`); }
export function joinParts(messages) {
  const bags = new Map();
  for (const m of messages) { const p = /^CE1\.([\w-]+)\.(\d+)\.(\d+)\.([\w-]+)$/.exec(String(m).trim()); if (!p) continue; const b = bags.get(p[1]) || { n: +p[3], parts: new Map() }; b.parts.set(+p[2], p[4]); bags.set(p[1], b); }
  return [...bags].map(([id, b]) => ({ id, whole: b.parts.size === b.n, box: b.parts.size === b.n ? Array.from({ length: b.n }, (_, i) => b.parts.get(i + 1)).join('') : null, got: b.parts.size, of: b.n }));
}
