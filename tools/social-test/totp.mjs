// 6 位數驗證碼（RFC 6238：SHA1、30 秒、6 位）。假的登入服務和測試共用：一邊出題，一邊假裝是手機上的驗證 App。
import { createHmac, randomBytes } from 'node:crypto';
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const newSecret = () => Array.from(randomBytes(32), (x) => ABC[x & 31]).join('');
/** step＝往前或往後幾個 30 秒 */
export function totp(secret, step = 0, now = Date.now()) {
  const bits = [...String(secret).toUpperCase().replace(/[\s=]/g, '')].map((c) => ABC.indexOf(c).toString(2).padStart(5, '0')).join('');
  const key = Buffer.from((bits.match(/.{8}/g) || []).map((x) => parseInt(x, 2))), at = Buffer.alloc(8);
  at.writeBigUInt64BE(BigInt(Math.floor(now / 30000) + step));
  const h = createHmac('sha1', key).update(at).digest();
  return String((h.readUInt32BE(h[19] & 15) & 0x7fffffff) % 1000000).padStart(6, '0');
}
