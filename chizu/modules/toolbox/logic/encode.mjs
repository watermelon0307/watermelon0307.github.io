// 編碼與解碼：Base64、網址、HTML、Unicode、十六進位、JWT。純函式。解不開時丟錯，訊息可以直接給人看。
const utf8 = (s) => new TextEncoder().encode(s), text = (b) => new TextDecoder('utf-8', { fatal: true }).decode(b);
export function bytesToBase64(bytes) { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s); }
export function base64ToBytes(b64) {
  const s = b64.replace(/^data:[^,]*,/, '').replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
  if (!/^[A-Za-z0-9+/]*$/.test(s) || s.length % 4 === 1) throw new Error('這不是完整的 Base64，可能少複製了一段。');
  return Uint8Array.from(atob(s.padEnd(Math.ceil(s.length / 4) * 4, '=')), (c) => c.charCodeAt(0));
}
const decodeText = (bytes) => { try { return text(bytes); } catch { throw new Error('解得開，但裡面不是文字（可能是圖片或檔案）。'); } };
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', copy: '©', reg: '®', trade: '™', hellip: '…', mdash: '—', ndash: '–', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', times: '×', middot: '·', yen: '¥', euro: '€', bull: '•', deg: '°' };
const swap = (t) => t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const jwtPart = (s) => JSON.parse(decodeText(base64ToBytes(s)));

export const CODECS = [
  { id: 'base64', name: 'Base64', enc: (t) => bytesToBase64(utf8(t)), dec: (t) => decodeText(base64ToBytes(t)) },
  { id: 'base64url', name: 'Base64（網址用）', enc: (t) => bytesToBase64(utf8(t)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), dec: (t) => decodeText(base64ToBytes(t)) },
  { id: 'url', name: '網址', enc: (t) => encodeURIComponent(t), dec: (t) => { const s = t.replace(/\+/g, ' '); try { return decodeURIComponent(s); } catch { return s.replace(/(?:%[0-9a-f]{2})+/gi, (m) => { try { return decodeURIComponent(m); } catch { return m; } }); } } },
  { id: 'html', name: 'HTML', enc: swap, dec: (t) => t.replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi, (all, d, h, n) => { const c = d ? +d : h ? parseInt(h, 16) : 0; return c ? (c <= 0x10ffff ? String.fromCodePoint(c) : all) : NAMED[n] ?? all; }) },
  { id: 'unicode', name: 'Unicode', enc: (t) => t.replace(/[^\x20-\x7e\n]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')), dec: (t) => t.replace(/\\u\{([0-9a-f]+)\}/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/\\u([0-9a-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))) },
  { id: 'hex', name: '十六進位', enc: (t) => [...utf8(t)].map((b) => b.toString(16).padStart(2, '0')).join(' '), dec: (t) => { const s = t.replace(/0x|[\s,:]/gi, ''); if (!/^(?:[0-9a-f]{2})*$/i.test(s)) throw new Error('十六進位要兩個一組，只能有 0–9 和 a–f。'); return decodeText(Uint8Array.from(s.match(/../g) || [], (h) => parseInt(h, 16))); } },
  { id: 'jwt', name: 'JWT', only: 'dec', dec: (t) => { const p = t.trim().replace(/^Bearer\s+/i, '').split('.'); if (p.length < 2) throw new Error('JWT 要有三段，用「.」隔開。'); try { return JSON.stringify({ header: jwtPart(p[0]), payload: jwtPart(p[1]) }, null, 2); } catch { throw new Error('這不是看得懂的 JWT。'); } } }
];
/** 猜一段字是哪一種編碼過的，猜不到回 null */
export function guessCodec(t) {
  const s = t.trim(); if (/^(?:Bearer\s+)?eyJ[\w-]+\.[\w-]+\.[\w-]*$/.test(s)) return 'jwt'; if (/%[0-9a-f]{2}/i.test(s) && !/\s/.test(s)) return 'url'; if (/&(?:#\d+|#x[0-9a-f]+|amp|lt|gt|quot|nbsp);/i.test(s)) return 'html'; if (/\\u[0-9a-f]{4}/i.test(s)) return 'unicode';
  if (/^(?:data:[^,]*,)?[A-Za-z0-9+/_-]{12,}={0,2}$/.test(s) && (s.length % 4 === 0 || /[-_]/.test(s))) { try { CODECS[0].dec(s); return 'base64'; } catch { return null; } }
  return null;
}
