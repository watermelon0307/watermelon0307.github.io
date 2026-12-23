// WebDAV 與 CalDAV 共用的協定：PROPFIND／REPORT 的往返、207 多狀態回應的解析、路徑換算。
import { parseXml, xmlText } from '../fmt/xml.mjs';
import { basicAuth, cleanPath, encodePath, parentOf, toBlob, checkUrl } from './http.mjs';
import { fail } from './errors.mjs';

// 名稱空間的前綴每台伺服器都不一樣（D:、d:、沒有），只看冒號後面
const local = (n) => (n.tag || '').split(':').pop().toLowerCase();
export const kids = (node, name) => (node?.children || []).filter((c) => c.tag && local(c) === name);
export const kid = (node, name) => kids(node, name)[0] || null;
export const textIn = (node, name) => xmlText(name ? kid(node, name) : node).trim();
export function deep(node, name, out = []) { for (const c of node?.children || []) if (c.tag) { if (local(c) === name) out.push(c); deep(c, name, out); } return out; }
const decode = (s) => { try { return decodeURIComponent(s); } catch { return s; } };            // 檔名裡本來就有 % 的時候
export const partsOf = (href) => { let p = href; try { p = new URL(href, 'http://x').pathname; } catch { /* 用原字串 */ } return p.split('/').filter(Boolean).map(decode); };

// 207 → [{ href, parts, props: 成功那一組 prop 節點 }]
export function parseMulti(text) {
  const root = parseXml(text), multi = deep(root, 'multistatus')[0];
  if (!multi) throw fail('url', '這個網址不是 WebDAV 的位置', { steps: ['網址通常會有 /dav、/remote.php/dav 或 /webdav 這一段', '照上面的服務種類選一次，網址會自動補上'] });
  return kids(multi, 'response').map((r) => {
    const stats = kids(r, 'propstat'), good = stats.find((s) => /\s2\d\d(\s|$)/.test(textIn(s, 'status'))) || (stats.length === 1 ? stats[0] : null), href = textIn(r, 'href');
    return { href, parts: partsOf(href), props: kid(good, 'prop') };
  });
}
export function entryOf(r) {
  const p = r.props, at = Date.parse(textIn(p, 'getlastmodified')), size = textIn(p, 'getcontentlength');
  return { name: r.parts[r.parts.length - 1] || '', dir: !!kid(kid(p, 'resourcetype'), 'collection'), size: size ? +size : 0, at: Number.isNaN(at) ? null : new Date(at).toISOString(), etag: textIn(p, 'getetag') || null, type: textIn(p, 'getcontenttype') };
}

export const davAuth = async (conn, url) => (conn.has('password') ? { Authorization: basicAuth(conn.config.user || '', await conn.secret('password', url)) } : {});
export async function dav(conn, method, url, { depth, body, headers = {}, as = 'text', ...o } = {}) {
  return conn.fetch(url, { method, body, as, headers: { ...(await davAuth(conn, url)), ...(depth !== undefined ? { Depth: String(depth) } : {}), ...(typeof body === 'string' ? { 'Content-Type': 'application/xml; charset=utf-8' } : {}), ...headers }, ...o });
}
const FILE_PROPS = '<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/><d:getcontentlength/><d:getlastmodified/><d:getetag/><d:getcontenttype/></d:prop></d:propfind>';
export const propfind = async (conn, url, { depth = 1, body = FILE_PROPS, ...o } = {}) => parseMulti((await dav(conn, 'PROPFIND', url, { depth, body, ...o })).data || '');

// ── 檔案 ──
const root = (conn) => conn.config.url.replace(/\/+$/, '') + '/' + (conn.config.folder ? encodePath(conn.config.folder) + '/' : '');
const fileUrl = (conn, path) => root(conn) + encodePath(path);
const dirUrl = (conn, path) => root(conn) + (path ? encodePath(path) + '/' : '');

export const davFiles = {
  tryWrite: true,
  async list(conn, path, o) {
    let found; try { found = await propfind(conn, dirUrl(conn, path), { signal: o.signal }); } catch (e) { if (e.code === 'notfound' && !path) return []; throw e; }   // 自己的資料夾還沒建立：當成空的
    const least = Math.min(...found.map((r) => r.parts.length));                    // 第一層那個就是資料夾自己
    return found.filter((r) => r.parts.length > least && r.props).map((r) => { const e = entryOf(r); return { ...e, path: path ? `${path}/${e.name}` : e.name }; });
  },
  async get(conn, path, { as, signal, onProgress }) { const url = fileUrl(conn, path); return (await dav(conn, 'GET', url, { as, signal, onProgress, timeout: 60 })).data; },
  async put(conn, path, data, { type, ifMatch, overwrite = true, signal } = {}) {
    const body = toBlob(data, type), url = fileUrl(conn, path), headers = { 'Content-Type': body.type, ...(ifMatch ? { 'If-Match': ifMatch } : {}), ...(overwrite ? {} : { 'If-None-Match': '*' }) };
    const send = () => dav(conn, 'PUT', url, { body, headers, as: 'none', signal, timeout: 60, hints: { ...conn.service.errors, 409: null, 404: null } });
    let r; try { r = await send(); } catch (e) { if (![404, 409].includes(e.status) || ifMatch) throw e; await makeDirs(conn, parentOf(path), signal); r = await send(); }   // 上層資料夾還不存在
    return { path, etag: r.headers.get('etag'), size: body.size };
  },
  async remove(conn, path, { signal } = {}) { await dav(conn, 'DELETE', fileUrl(conn, path), { as: 'none', signal, accept: [404] }); },
  mkdir: (conn, path, { signal } = {}) => makeDirs(conn, path, signal)
};
async function makeDirs(conn, path, signal) {
  const make = (url) => dav(conn, 'MKCOL', url, { as: 'none', signal, accept: [405] });       // 405＝已經有了
  const base = conn.config.url.replace(/\/+$/, '') + '/', all = [...cleanPath(conn.config.folder).split('/'), ...cleanPath(path).split('/')].filter(Boolean);
  for (let i = 1; i <= all.length; i++) await make(base + all.slice(0, i).map(encodeURIComponent).join('/') + '/');
}

// 網址少了開頭、少了最後的斜線都很常見，直接補好
export function tidyUrl(raw) {
  const t = String(raw || '').trim(); if (!t) return t;
  const u = checkUrl(/^[a-z][\w+.-]*:\/\//i.test(t) ? t : 'https://' + t); u.hash = ''; u.search = '';
  return u.href.replace(/\/*$/, '/');
}
