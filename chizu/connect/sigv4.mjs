// AWS 第四版簽章（SigV4），用瀏覽器內建的加密自己算。S3、R2、MinIO、B2 都認得。
// 金鑰只在這裡用來簽名，不會送出去。
import { utf8 } from './http.mjs';

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
export const sha256 = async (data) => hex(await crypto.subtle.digest('SHA-256', typeof data === 'string' ? utf8(data) : data));
async function hmac(key, text) {
  const k = await crypto.subtle.importKey('raw', typeof key === 'string' ? utf8(key) : key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, utf8(text)));
}
// encodeURIComponent 沒有轉的 !'()* 也要轉，不然簽章對不起來
export const encode = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
export const encodeKey = (key) => key.split('/').map(encode).join('/');
const canonicalPath = (u) => u.pathname.split('/').map((p) => { try { return encode(decodeURIComponent(p)); } catch { return encode(p); } }).join('/') || '/';
const canonicalQuery = (u) => [...u.searchParams].map(([k, v]) => [encode(k), encode(v)]).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0)).map((p) => p.join('=')).join('&');
const stampOf = (date) => date.toISOString().replace(/[-:]|\.\d{3}/g, '');

async function signature({ secret, region, service, stamp, scope }, canonical) {
  const day = stamp.slice(0, 8), text = ['AWS4-HMAC-SHA256', stamp, scope, await sha256(canonical)].join('\n');
  let k = 'AWS4' + secret; for (const part of [day, region, service, 'aws4_request']) k = await hmac(k, part);
  return hex(await hmac(k, text));
}
export const UNSIGNED = 'UNSIGNED-PAYLOAD';
/** 回傳要加在請求上的標頭。hash 是內容的 SHA-256；大檔用 UNSIGNED，省下先讀一遍的時間 */
export async function sign({ method, url, headers = {}, hash = UNSIGNED, key, secret, region, service = 's3', date = new Date() }) {
  const u = new URL(url), stamp = stampOf(date), scope = `${stamp.slice(0, 8)}/${region}/${service}/aws4_request`;
  const all = { ...headers, 'x-amz-content-sha256': hash, 'x-amz-date': stamp }, signed = Object.entries({ ...all, host: u.host }).map(([k, v]) => [k.toLowerCase(), String(v).trim().replace(/\s+/g, ' ')]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const names = signed.map(([k]) => k).join(';'), canonical = [method, canonicalPath(u), canonicalQuery(u), ...signed.map(([k, v]) => `${k}:${v}`), '', names, hash].join('\n');
  const sig = await signature({ secret, region, service, stamp, scope }, canonical);
  return { ...all, Authorization: `AWS4-HMAC-SHA256 Credential=${key}/${scope}, SignedHeaders=${names}, Signature=${sig}` };
}
/** 有期限的下載網址（最多 7 天） */
export async function presign({ method = 'GET', url, key, secret, region, service = 's3', expires = 3600, date = new Date() }) {
  const u = new URL(url), stamp = stampOf(date), scope = `${stamp.slice(0, 8)}/${region}/${service}/aws4_request`;
  for (const [k, v] of Object.entries({ 'X-Amz-Algorithm': 'AWS4-HMAC-SHA256', 'X-Amz-Credential': `${key}/${scope}`, 'X-Amz-Date': stamp, 'X-Amz-Expires': Math.min(expires, 604800), 'X-Amz-SignedHeaders': 'host' })) u.searchParams.set(k, v);
  const query = canonicalQuery(u), canonical = [method, canonicalPath(u), query, `host:${u.host}`, '', 'host', UNSIGNED].join('\n');
  return `${u.origin}${canonicalPath(u)}?${query}&X-Amz-Signature=${await signature({ secret, region, service, stamp, scope }, canonical)}`;
}
