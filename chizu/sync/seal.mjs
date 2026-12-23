// 端對端加密：通關密語只在你的裝置上用，存放的地方看到的都是亂碼。
//   通關密語 ──PBKDF2（60 萬次）──▶ 打開「資料金鑰」的鑰匙；復原碼是另一把。資料金鑰是隨機的，所以換密語不用整份重新上傳。
//   每個檔案用不同的 nonce，並綁住自己的路徑：把兩個檔案互換，會直接打不開。
import { utf8, b64, unb64, join, hex, base32 } from './bytes.mjs';

export const ROUNDS = 600000;
const MARK = utf8('CZE1'), random = (n) => crypto.getRandomValues(new Uint8Array(n));
export class SealError extends Error { constructor(message, code = 'wrong') { super(message); this.name = 'SealError'; this.code = code; } }

const tidyPass = (s) => String(s || '').normalize('NFKC').trim();
const tidyCode = (s) => String(s || '').toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
const looksLikeCode = (s) => /^[0-9A-HJKMNP-TV-Z]{32}$/.test(tidyCode(s));
async function keyFrom(words, salt, rounds) {
  const raw = await crypto.subtle.importKey('raw', utf8(words), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds }, raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function wrap(words, dek, rounds) { const salt = random(16), iv = random(12), box = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyFrom(words, salt, rounds), dek); return { salt: b64(salt), iv: b64(iv), rounds, box: b64(new Uint8Array(box)) }; }
async function unwrap(words, w) { try { return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(w.iv) }, await keyFrom(words, unb64(w.salt), w.rounds), unb64(w.box))); } catch { return null; } }

/** 太短的密語擋不住人猜；回傳要改的話，沒有問題回空字串 */
export function passProblem(pass) { const p = tidyPass(pass); if (p.length < 8) return '至少 8 個字。一句只有你知道的話最好記，也最難猜。'; if (new Set(p).size < 4) return '重複的字太多，很容易被猜到。'; return ''; }
/** 建立一把新的鎖 → { lock（可以公開放在存放處）, dek（只能留在這台裝置）, code（復原碼，只給使用者看一次） } */
export async function newLock(pass, { rounds = ROUNDS } = {}) {
  const dek = random(32), code = base32(random(20)), lock = { alg: 'AES-GCM', kdf: 'PBKDF2-SHA256', pass: await wrap(tidyPass(pass), dek, rounds), code: await wrap(code, dek, rounds) };
  return { lock, dek, code: code.match(/.{4}/g).join('-') };
}
/** 用通關密語或復原碼打開 → 資料金鑰。打不開丟 SealError */
export async function openLock(lock, words) {
  const tries = looksLikeCode(words) ? [[tidyCode(words), lock.code], [tidyPass(words), lock.pass]] : [[tidyPass(words), lock.pass]];
  for (const [w, box] of tries) { const dek = box && w && (await unwrap(w, box)); if (dek) return dek; }
  throw new SealError('通關密語不對。大小寫、空格都要一樣；忘記的話，可以改填當初存下來的復原碼。');
}
export async function changePass(lock, dek, pass) { return { ...lock, pass: await wrap(tidyPass(pass), dek, lock.pass.rounds) }; }

/** 用資料金鑰做出封口機：seal／open 檔案，nameOf 把檔名變成看不出內容的代號 */
export async function makeBox(dek) {
  const base = await crypto.subtle.importKey('raw', dek, 'HKDF', false, ['deriveKey', 'deriveBits']), part = (info) => ({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: utf8(info) });
  const key = await crypto.subtle.deriveKey(part('chizu.data'), base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const names = await crypto.subtle.deriveKey(part('chizu.names'), base, { name: 'HMAC', hash: 'SHA-256', length: 256 }, false, ['sign']);
  return {
    seal: async (bytes, place) => { const iv = random(12); return join(MARK, iv, new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: utf8(place) }, key, bytes))); },
    open: async (bytes, place) => {
      if (bytes.length < 32 || MARK.some((x, i) => bytes[i] !== x)) throw new SealError('這個檔案不是芝芝加密的，或已經壞掉了。', 'broken');
      try { return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.subarray(4, 16), additionalData: utf8(place) }, key, bytes.subarray(16))); } catch { throw new SealError('這個檔案打不開：內容被改過、壞掉，或不是用這把金鑰加密的。', 'broken'); }
    },
    nameOf: async (s) => hex(new Uint8Array(await crypto.subtle.sign('HMAC', names, utf8(s)))).slice(0, 40)
  };
}
