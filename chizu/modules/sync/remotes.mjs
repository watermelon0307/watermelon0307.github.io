// 三種可以放同步檔案的地方，都給一樣的介面：
//   list(資料夾) → Map(檔名 → { tag, size })　get(路徑) → Uint8Array|null　put(路徑, bytes)　del(路徑)
import { secrets } from '../../core/secrets.mjs';

export class SyncError extends Error { constructor(m, more) { super(m); Object.assign(this, more); } }
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join(''), U = (s) => new TextEncoder().encode(s);
async function ask(url, init, what) {
  let r; try { r = await fetch(url, { cache: 'no-store', credentials: 'omit', redirect: 'follow', ...init }); } catch { throw new SyncError(navigator.onLine ? `連不上 ${new URL(url).host}。可能是網址打錯，或這個服務沒有允許網頁直接連線（CORS）。` : '現在沒有網路，連上之後會再試。', { offline: !navigator.onLine, cors: navigator.onLine }); }
  if (r.status === 401 || r.status === 403) throw new SyncError(r.status === 401 ? '帳號或密碼不對。' : '這個帳號沒有權限讀寫這裡。', { auth: true });
  if (r.status === 507) throw new SyncError('那邊的空間滿了。'); if (!r.ok && r.status !== 404 && !init.ok?.includes(r.status)) throw new SyncError(`${what}沒有成功（${r.status}）。`); return r;
}

/** 這台電腦的資料夾：放在 iCloud、Google 雲端硬碟、Dropbox 的資料夾裡，就會跟著它們同步 */
export function folderRemote(root) {
  const dir = async (path, create) => { let d = root; for (const p of path.split('/').filter(Boolean)) d = await d.getDirectoryHandle(p, { create }); return d; }, cut = (p) => { const i = p.lastIndexOf('/'); return [p.slice(0, Math.max(0, i)), p.slice(i + 1)]; }, none = (e) => { if (e.name === 'NotFoundError') return null; throw e.name === 'NotAllowedError' ? new SyncError('要再按一次，允許芝芝讀寫這個資料夾。', { again: true }) : e; };
  return {
    async list(path) { const out = new Map(); try { const d = await dir(path); for await (const [n, h] of d.entries()) if (h.kind === 'file' && !n.startsWith('.')) { const f = await h.getFile(); out.set(n, { tag: `${f.lastModified}-${f.size}`, size: f.size }); } } catch (e) { none(e); } return out; },
    async get(path) { const [d, n] = cut(path); try { return new Uint8Array(await (await (await (await dir(d)).getFileHandle(n)).getFile()).arrayBuffer()); } catch (e) { return none(e); } },
    async put(path, bytes) { const [d, n] = cut(path); try { const h = await (await dir(d, true)).getFileHandle(n, { create: true }), w = await h.createWritable(); await w.write(bytes); await w.close(); } catch (e) { none(e); throw e; } },
    async del(path) { const [d, n] = cut(path); try { await (await dir(d)).removeEntry(n); } catch (e) { none(e); } }
  };
}

/** WebDAV：Nextcloud、群暉、ownCloud、堅果雲… */
// 試連線的密碼只留在這次呼叫的閉包。寫入成功後才交給機密管理。
const credential=(secret,host)=>typeof secret==='function'?secret(host):secrets.use(secret,host);
export function davRemote({ url, user, secret }) {
  const base = url.replace(/\/*$/, '/'), host = new URL(base).hostname, made = new Set(), head = async () => ({ authorization: 'Basic ' + btoa(String.fromCharCode(...U(`${user}:${await credential(secret,host)}`))) }), at = (p) => base + p.split('/').filter(Boolean).map(encodeURIComponent).join('/');
  const mk = async (path) => { let p = ''; for (const s of path.split('/').filter(Boolean)) { p += s + '/'; if (made.has(p)) continue; await ask(at(p) + '/', { method: 'MKCOL', headers: await head(), ok: [405, 409, 301] }, '建立資料夾'); made.add(p); } };
  return {
    async list(path) {
      const out = new Map(), r = await ask(at(path) + '/', { method: 'PROPFIND', headers: { ...(await head()), depth: '1', 'content-type': 'application/xml' }, body: '<?xml version="1.0"?><d:propfind xmlns:d="DAV:"><d:prop><d:getetag/><d:getlastmodified/><d:getcontentlength/><d:resourcetype/></d:prop></d:propfind>' }, '讀取清單'); if (r.status === 404) return out;
      const x = new DOMParser().parseFromString(await r.text(), 'application/xml'), D = 'DAV:', t = (n, k) => n.getElementsByTagNameNS(D, k)[0]?.textContent || ''; for (const n of x.getElementsByTagNameNS(D, 'response')) { if (n.getElementsByTagNameNS(D, 'collection').length) continue; const name = decodeURIComponent(t(n, 'href').replace(/\/$/, '').split('/').pop() || ''); if (name) out.set(name, { tag: t(n, 'getetag') || `${t(n, 'getlastmodified')}-${t(n, 'getcontentlength')}`, size: +t(n, 'getcontentlength') || 0 }); } return out;
    },
    async get(path) { const r = await ask(at(path), { headers: await head() }, '下載'); return r.status === 404 ? null : new Uint8Array(await r.arrayBuffer()); },
    async put(path, bytes) { await mk(path.slice(0, path.lastIndexOf('/') + 1)); const r = await ask(at(path), { method: 'PUT', headers: { ...(await head()), 'content-type': 'application/octet-stream' }, body: bytes }, '上傳'); if (r.status === 404) throw new SyncError('找不到這個資料夾，檢查一下網址。'); },
    async del(path) { await ask(at(path), { method: 'DELETE', headers: await head() }, '刪除'); }
  };
}

const enc3986 = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase()), hmac = async (key, s) => new Uint8Array(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), U(s)));
/** AWS Signature V4。機密只用來算簽章，不會送出去 */
export async function sign({ method, url, headers = {}, hash, region, id, key, now = new Date() }) {
  const u = new URL(url), stampT = now.toISOString().replace(/[-:]|\.\d{3}/g, ''), day = stampT.slice(0, 8), h = { ...headers, host: u.host, 'x-amz-content-sha256': hash, 'x-amz-date': stampT }, names = Object.keys(h).map((k) => k.toLowerCase()).sort(), low = Object.fromEntries(Object.entries(h).map(([k, v]) => [k.toLowerCase(), String(v).trim()]));
  const q = [...u.searchParams].map(([k, v]) => [enc3986(k), enc3986(v)]).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : 1)).map((p) => p.join('=')).join('&'), canon = [method, u.pathname.split('/').map((p) => enc3986(decodeURIComponent(p))).join('/') || '/', q, ...names.map((n) => `${n}:${low[n]}`), '', names.join(';'), hash].join('\n'), scope = `${day}/${region}/s3/aws4_request`;
  const text = ['AWS4-HMAC-SHA256', stampT, scope, hex(await crypto.subtle.digest('SHA-256', U(canon)))].join('\n'); let k = U('AWS4' + key); for (const p of [day, region, 's3', 'aws4_request']) k = await hmac(k, p);
  const { host: _h, ...send } = h; return { ...send, authorization: `AWS4-HMAC-SHA256 Credential=${id}/${scope},SignedHeaders=${names.join(';')},Signature=${hex(await hmac(k, text))}` };
}
/** S3 相容的空間：AWS、Cloudflare R2、Backblaze B2、MinIO… */
export function s3Remote({ endpoint, bucket, region = 'auto', prefix = 'chizu', id, secret }) {
  const base = endpoint.replace(/\/*$/, '') + '/' + bucket, host = new URL(base).hostname, root = prefix.replace(/^\/+|\/+$/g, ''), key = (p) => (root ? root + '/' : '') + p, at = (p) => base + '/' + key(p).split('/').map(enc3986).join('/');
  const go = async (method, url, what, bytes, ok) => { const hash = hex(await crypto.subtle.digest('SHA-256', bytes || new Uint8Array())); return ask(url, { method, headers: await sign({ method, url, hash, region, id, key: await credential(secret,host) }), body: bytes, ok }, what); };
  return {
    async list(path) { const out = new Map(), pre = key(path.replace(/\/*$/, '/')); let next = ''; do { const q = new URLSearchParams({ 'list-type': '2', prefix: pre, ...(next && { 'continuation-token': next }) }), r = await go('GET', `${base}?${q}`, '讀取清單'); if (r.status === 404) throw new SyncError(`找不到「${bucket}」這個儲存桶。`); const x = new DOMParser().parseFromString(await r.text(), 'application/xml'), t = (n, k) => n.getElementsByTagName(k)[0]?.textContent || ''; for (const n of x.getElementsByTagName('Contents')) { const name = t(n, 'Key').slice(pre.length); if (name && !name.includes('/')) out.set(name, { tag: t(n, 'ETag') || t(n, 'LastModified'), size: +t(n, 'Size') || 0 }); } next = t(x, 'IsTruncated') === 'true' ? t(x, 'NextContinuationToken') : ''; } while (next); return out; },
    async get(path) { const r = await go('GET', at(path), '下載'); return r.status === 404 ? null : new Uint8Array(await r.arrayBuffer()); },
    async put(path, bytes) { const r = await go('PUT', at(path), '上傳', bytes); if (r.status === 404) throw new SyncError(`找不到「${bucket}」這個儲存桶。`); },
    async del(path) { await go('DELETE', at(path), '刪除'); }
  };
}
