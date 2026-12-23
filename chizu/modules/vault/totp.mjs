// 兩步驟驗證碼（TOTP，RFC 6238）。時間從參數進來，不自己看時鐘。
//   readOtp(文字) → { secret, algo, digits, period, issuer, account }　文字可以是 otpauth:// 網址，或網站給的設定金鑰
//   codeAt(otp, 毫秒) → '482913'　leftOf(otp, 毫秒) → 這一組還剩幾秒　otpUri(otp) → otpauth:// 網址
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const BAD = '這不像兩步驟驗證的設定金鑰。它是一串英文字母和 2 到 7 的數字，或是 otpauth:// 開頭的網址。';

export function fromBase32(text) {
  const clean = String(text).toUpperCase().replace(/[\s=-]/g, ''), out = []; let hold = 0, bits = 0;
  for (const c of clean) {
    const v = B32.indexOf(c); if (v < 0) throw new Error(BAD);
    hold = (hold << 5) | v; bits += 5; if (bits >= 8) { bits -= 8; out.push((hold >> bits) & 255); hold &= (1 << bits) - 1; }
  }
  if (out.length < 5) throw new Error(BAD);
  return Uint8Array.from(out);
}
export function toBase32(bytes) {
  let out = '', hold = 0, bits = 0;
  for (const b of bytes) { hold = (hold << 8) | b; bits += 8; while (bits >= 5) { bits -= 5; out += B32[(hold >> bits) & 31]; } hold &= (1 << bits) - 1; }
  return bits ? out + B32[(hold << (5 - bits)) & 31] : out;
}

const HASHES = { SHA1: 'SHA-1', SHA256: 'SHA-256', SHA512: 'SHA-512' };
const whole = (v, fallback, min, max) => { const n = Math.round(+v); return n >= min && n <= max ? n : fallback; };
export function readOtp(text) {
  const t = String(text || '').trim(); if (!t) throw new Error(BAD);
  if (!/^otpauth:/i.test(t)) { const secret = t.toUpperCase().replace(/[\s=-]/g, ''); fromBase32(secret); return { secret, algo: 'SHA1', digits: 6, period: 30, issuer: '', account: '' }; }
  let url; try { url = new URL(t); } catch { throw new Error(BAD); }
  if (!/^\/*totp(\/|$)/i.test(url.host + url.pathname) && url.host.toLowerCase() !== 'totp') throw new Error('這是用次數計算的驗證碼，密碼箱只支援會隨時間更新的那一種。');
  const q = url.searchParams, secret = (q.get('secret') || '').toUpperCase().replace(/[\s=-]/g, ''); fromBase32(secret);
  let label = url.pathname.replace(/^\/+(totp\/)?/i, ''); try { label = decodeURIComponent(label); } catch { /* 名字裡有奇怪的字元就原樣用 */ }
  const cut = label.indexOf(':'), algo = (q.get('algorithm') || 'SHA1').toUpperCase().replace('-', '');
  return { secret, algo: HASHES[algo] ? algo : 'SHA1', digits: whole(q.get('digits'), 6, 6, 8), period: whole(q.get('period'), 30, 5, 300), issuer: (q.get('issuer') || (cut > 0 ? label.slice(0, cut) : '')).trim(), account: label.slice(cut + 1).trim() };
}
export function otpUri(o) {
  const name = [o.issuer, o.account].filter(Boolean).map(encodeURIComponent).join(':') || 'chizu', q = new URLSearchParams({ secret: o.secret });
  if (o.issuer) q.set('issuer', o.issuer); if (o.algo !== 'SHA1') q.set('algorithm', o.algo); if (o.digits !== 6) q.set('digits', o.digits); if (o.period !== 30) q.set('period', o.period);
  return `otpauth://totp/${name}?${q.toString().replace(/\+/g, '%20')}`;
}

export async function codeAt({ secret, algo = 'SHA1', digits = 6, period = 30 }, ms) {
  const step = Math.floor(ms / 1000 / period), msg = new DataView(new ArrayBuffer(8)); msg.setUint32(0, Math.floor(step / 2 ** 32)); msg.setUint32(4, step >>> 0);
  const key = await crypto.subtle.importKey('raw', fromBase32(secret), { name: 'HMAC', hash: HASHES[algo] || 'SHA-1' }, false, ['sign']);
  const mac = new DataView(await crypto.subtle.sign('HMAC', key, msg.buffer)), at = mac.getUint8(mac.byteLength - 1) & 15;
  return String((mac.getUint32(at) & 0x7fffffff) % 10 ** digits).padStart(digits, '0');
}
export const leftOf = ({ period = 30 }, ms) => period - (Math.floor(ms / 1000) % period);
