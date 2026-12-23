// 密碼箱的加密。只有純函式：不碰畫面、不碰儲存，Node 與瀏覽器都能跑。
//
//   主密碼 ─PBKDF2-SHA256（60 萬次）→ 包裝鑰匙 ─AES-GCM→ 包住「資料金鑰」（隨機、一輩子同一把）─AES-GCM→ 每一筆
//   所以改主密碼只要重包那一把，不用把每一筆重做；復原碼、指紋也是各自包住同一把。
//
//   createVault(password) → { head, key, code }    head 可以直接存起來；code 是復原碼，只有這一次拿得到
//   openVault(head, by) → CryptoKey                 不可匯出。by：{ password }｜{ code }｜{ device: { id, secret } }；不對就丟 CryptError 'wrong'
//   rewrap(head, by, next) → { head, code? }        next：{ password?, code?: true, device?: { id, secret, salt, name } }
//   seal(key, room, id, value) → { iv, box }        unseal(key, room, id, row) → value；被動過就丟 CryptError 'damaged'
//   sealBytes(key, bytes) → { ref: { parts, size }, rows: [[id, row]] }     unsealBytes(key, ref, rows) → Uint8Array
//   sealWith(password, value) → 一包文字            openSealed(password, 文字) → value（只有一份東西要上鎖時用，例如單獨一篇筆記）
const { subtle } = globalThis.crypto, enc = new TextEncoder(), dec = new TextDecoder();
const AES = { name: 'AES-GCM', length: 256 };

export const ITERATIONS = 600000;                                                  // 次數跟著 head 存，以後調高時舊的照樣打得開，下次輸入主密碼就自動換成新的
export const randomBytes = (n) => crypto.getRandomValues(new Uint8Array(n));
export class CryptError extends Error { constructor(code, message) { super(message); this.name = 'CryptError'; this.code = code; } }
const wrong = () => new CryptError('wrong', '打不開');

// ---------- 文字與位元組 ----------
const ABC = '0123456789abcdefghjkmnpqrstvwxyz';                                     // 沒有 i l o u，抄寫時不會看錯
function spell(bytes) {
  let out = '', hold = 0, bits = 0;
  for (const b of bytes) { hold = (hold << 8) | b; bits += 8; while (bits >= 5) { bits -= 5; out += ABC[(hold >> bits) & 31]; } hold &= (1 << bits) - 1; }
  return out;
}
export const newId = () => spell(randomBytes(15));                                 // 完全隨機：看不出先後，也看不出是哪一種
export function toB64(bytes) { let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(s); }
export const fromB64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
// 全形英數打成主密碼也認得：中文輸入法很容易不小心切到全形
const tidy = (password) => String(password).normalize('NFKC');

// ---------- 復原碼：24 個字，120 位元的亂數 ----------
export const newCode = () => spell(randomBytes(15)).toUpperCase().match(/.{4}/g).join('-');
export const cleanCode = (text) => String(text || '').normalize('NFKC').toLowerCase().replace(/o/g, '0').replace(/[il]/g, '1').replace(/u/g, 'v').replace(/[^0-9a-z]/g, '');

// ---------- 包住資料金鑰 ----------
const bind = (...parts) => enc.encode(['chizu-vault', 1, ...parts].join('|'));      // 附加資料：這段密文只在原本的位置才打得開
async function stretch(text, { salt, iterations }) {
  const raw = await subtle.importKey('raw', enc.encode(text), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, raw, AES, false, ['wrapKey', 'unwrapKey']);
}
async function fromDevice(secret, salt) {
  const raw = await subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey']);
  return subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt, info: enc.encode('chizu-vault device') }, raw, AES, false, ['wrapKey', 'unwrapKey']);
}
async function wrap(dataKey, kek, label) {
  const iv = randomBytes(12), box = await subtle.wrapKey('raw', dataKey, kek, { name: 'AES-GCM', iv, additionalData: bind('wrap', label) });
  return { iv, box: new Uint8Array(box) };
}
async function unwrap(slot, kek, label, extractable) {
  try { return await subtle.unwrapKey('raw', slot.box, kek, { name: 'AES-GCM', iv: slot.iv, additionalData: bind('wrap', label) }, AES, extractable, ['encrypt', 'decrypt']); } catch { throw wrong(); }
}
const named = (kind, slot) => `${kind}|${slot.iterations}`;
async function textSlot(dataKey, kind, text, iterations = ITERATIONS) {
  const slot = { salt: randomBytes(16), iterations };
  return { ...slot, ...(await wrap(dataKey, await stretch(text, slot), named(kind, slot))) };
}
async function deviceSlot(dataKey, { id, secret, salt, name = '' }) {
  return { id, salt, name, ...(await wrap(dataKey, await fromDevice(secret, salt), 'device')) };
}
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

async function dataKeyFrom(head, by, extractable) {
  if (by.password != null) return unwrap(head.pass, await stretch(tidy(by.password), head.pass), named('pass', head.pass), extractable);
  if (by.code != null) { if (!head.code) throw wrong(); return unwrap(head.code, await stretch(cleanCode(by.code), head.code), named('code', head.code), extractable); }
  const slot = by.device && (head.devices || []).find((d) => same(d.id, by.device.id)); if (!slot) throw wrong();
  return unwrap(slot, await fromDevice(by.device.secret, slot.salt), 'device', extractable);
}

export async function createVault(password, { iterations = ITERATIONS } = {}) {
  const dataKey = await subtle.generateKey(AES, true, ['encrypt', 'decrypt']), code = newCode();
  const head = { v: 1, id: newId(), pass: await textSlot(dataKey, 'pass', tidy(password), iterations), code: await textSlot(dataKey, 'code', cleanCode(code), iterations), devices: [] };
  return { head, code, key: await openVault(head, { password }) };                 // 重新打開一次：拿到的是不可匯出的那一把，也順便確認真的打得開
}
export const openVault = (head, by) => dataKeyFrom(head, by, false);
// 加上或換掉一種打開的方法。只有這裡會短暫拿到可匯出的金鑰，用完就丟
export async function rewrap(head, by, next, { iterations = ITERATIONS } = {}) {
  const dataKey = await dataKeyFrom(head, by, true), out = { ...head }; let code;
  if (next.password != null) out.pass = await textSlot(dataKey, 'pass', tidy(next.password), iterations);
  if (next.code) { code = newCode(); out.code = await textSlot(dataKey, 'code', cleanCode(code), iterations); }
  if (next.device) out.devices = [...(head.devices || []).filter((d) => !same(d.id, next.device.id)), await deviceSlot(dataKey, next.device)];
  return { head: out, code };
}

// ---------- 每一筆 ----------
// 長短也會洩漏內容，所以先補到 2、4、8 … KB 才加密
function padTo(n) { let size = 2048; while (size < n && size < 65536) size *= 2; return n > size ? Math.ceil(n / 65536) * 65536 : size; }
function pad(bytes) { const out = new Uint8Array(padTo(bytes.length + 4)); new DataView(out.buffer).setUint32(0, bytes.length); out.set(bytes, 4); return out; }
const unpad = (bytes) => bytes.subarray(4, 4 + new DataView(bytes.buffer, bytes.byteOffset).getUint32(0));

async function lockBytes(key, bytes, aad) { const iv = randomBytes(12); return { iv, box: new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad }, key, bytes)) }; }
async function openBytes(key, row, aad) {
  try { return new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: row.iv, additionalData: aad }, key, row.box)); } catch { throw new CryptError('damaged', '這一筆讀不出來，可能壞了，或被別的程式改過'); }
}
export const seal = (key, room, id, value) => lockBytes(key, pad(enc.encode(JSON.stringify(value ?? null))), bind(room, id));
export const unseal = async (key, room, id, row) => JSON.parse(dec.decode(unpad(await openBytes(key, row, bind(room, id)))));

// ---------- 照片與附件：切成一樣大的小塊，看不出有幾張、各多大 ----------
const PART = 65520;                                                                 // 加上 16 bytes 的驗證碼剛好 64 KB
export async function sealBytes(key, bytes) {
  const n = Math.max(1, Math.ceil(bytes.length / PART)), ref = { parts: Array.from({ length: n }, newId), size: bytes.length };
  const rows = await Promise.all(ref.parts.map(async (id, i) => { const piece = new Uint8Array(PART); piece.set(bytes.subarray(i * PART, (i + 1) * PART)); return [id, await lockBytes(key, piece, bind('part', id, i, n))]; }));
  return { ref, rows };
}
export async function unsealBytes(key, ref, rows) {
  const out = new Uint8Array(ref.size), n = ref.parts.length;
  await Promise.all(ref.parts.map(async (id, i) => {
    if (!rows[i]) throw new CryptError('damaged', '這張照片少了一部分，讀不出來');
    out.set((await openBytes(key, rows[i], bind('part', id, i, n))).subarray(0, ref.size - i * PART), i * PART);
  }));
  return out;
}

// ---------- 變成文字：備份檔、單獨上鎖的一包 ----------
export const rowToText = (row) => [toB64(row.iv), toB64(row.box)];
export const rowFromText = ([iv, box]) => ({ iv: fromB64(iv), box: fromB64(box) });
const slotToText = (s) => ({ ...s, salt: toB64(s.salt), iv: toB64(s.iv), box: toB64(s.box) });
const slotFromText = (s) => ({ ...s, salt: fromB64(s.salt), iv: fromB64(s.iv), box: fromB64(s.box) });
export const headToText = (h) => ({ v: h.v, id: h.id, pass: slotToText(h.pass), code: h.code ? slotToText(h.code) : null });   // 指紋只認得原本那台裝置，不帶走
export const headFromText = (h) => ({ v: h.v, id: h.id, pass: slotFromText(h.pass), code: h.code ? slotFromText(h.code) : null, devices: [] });

export async function sealWith(password, value) {
  const dataKey = await subtle.generateKey(AES, true, ['encrypt', 'decrypt']), pass = await textSlot(dataKey, 'pass', tidy(password));
  return JSON.stringify({ format: 'chizu-sealed', v: 1, pass: slotToText(pass), row: rowToText(await seal(dataKey, 'solo', 'solo', value)) });
}
export async function openSealed(password, text) {
  const p = JSON.parse(text), head = { pass: slotFromText(p.pass) };
  return unseal(await openVault(head, { password }), 'solo', 'solo', rowFromText(p.row));
}
