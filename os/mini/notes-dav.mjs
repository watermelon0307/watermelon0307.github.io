// WebDAV：瀏覽器直接連使用者自己的伺服器，不經過我們的伺服器。
//   網址、帳號、密碼與上次同步的紀錄只放在這台裝置的 IndexedDB「warmth-dav」（照帳號＋聊天室分開），不進雲端存檔、不上傳。
import { pid } from '../social/net.mjs';
import { readDav, PICS } from './notes-files.mjs';

let opening = null;
const db = () => (opening ||= new Promise((ok, no) => { const r = indexedDB.open('warmth-dav', 1); r.onupgradeneeded = () => r.result.createObjectStore('d'); r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); opening = null; }; ok(r.result); }; r.onerror = () => { opening = null; no(r.error); }; }));
const tx = async (mode, fn) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction('d', mode), q = fn(t.objectStore('d')); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error || new Error('這台裝置存不下設定，看看是不是無痕模式')); }); };
const key = (room) => pid() + ':' + room;
/** { url, user, pass, was:{ 頁:{…} }, pics:{ 路徑:圖片編號 }, at } */
export const setting = { get: (room) => tx('readonly', (o) => o.get(key(room))).catch(() => null), set: (room, v) => tx('readwrite', (o) => o.put(v, key(room))), del: (room) => tx('readwrite', (o) => o.delete(key(room))) };

/** 只收 https；自己電腦上的 localhost 可以用 http（瀏覽器也允許） */
export function davURL(text) {
  let t = String(text || '').trim(); if (!t) return ''; if (!/^[a-z]+:\/\//i.test(t)) t = 'https://' + t;
  try { const u = new URL(t); if (u.protocol !== 'https:' && !(u.protocol === 'http:' && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(u.hostname))) return ''; u.username = u.password = u.search = u.hash = ''; if (!u.pathname.endsWith('/')) u.pathname += '/'; return u.href; } catch { return ''; }
}
const bad = (msg, code) => Object.assign(new Error(msg), { code });
export class Dav {
  constructor({ url, user, pass }) { this.url = url; this.auth = user || pass ? 'Basic ' + btoa(String.fromCharCode(...new TextEncoder().encode(user + ':' + pass))) : ''; }
  async #ask(method, path, { headers, body, ok = [] } = {}) {
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), 45000); let r;
    try { r = await fetch(this.url + path.split('/').filter(Boolean).map(encodeURIComponent).join('/') + (path.endsWith('/') && path !== '/' ? '/' : ''), { method, headers: { ...(this.auth && { Authorization: this.auth }), ...headers }, body, signal: stop.signal, credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' }); }
    catch (e) { throw navigator.onLine === false ? bad('現在沒有網路，連上再試', 'NET') : e?.name === 'AbortError' ? bad('伺服器太久沒有回應，等一下再試', 'DAV_SLOW') : bad('連不上。網址沒錯的話，是伺服器還沒允許餘溫連線。', 'DAV_CORS'); }
    finally { clearTimeout(t); }
    if (r.ok || ok.includes(r.status)) return r;
    throw r.status === 401 || r.status === 403 ? bad('帳號或密碼不對，或沒有寫入的權限', 'DAV_AUTH') : r.status === 404 ? bad('伺服器上找不到「' + (path || '這個資料夾') + '」', 'DAV_GONE') : r.status === 507 || r.status === 413 ? bad('伺服器的空間不夠', 'DAV_FULL') : r.status === 423 ? bad('檔案正被別的程式鎖住，等一下再試', 'DAV_LOCK') : bad('伺服器回了 ' + r.status + '，等一下再試', 'DAV');
  }
  async #ls(path) {
    const r = await this.#ask('PROPFIND', path && path + '/', { headers: { Depth: '1', 'Content-Type': 'application/xml; charset=utf-8' }, body: '<?xml version="1.0"?><d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/><d:getetag/><d:getlastmodified/><d:getcontentlength/></d:prop></d:propfind>', ok: [404] });
    if (r.status === 404) return null; const doc = new DOMParser().parseFromString(await r.text(), 'application/xml'); if (r.status !== 207 || doc.querySelector('parsererror')) throw bad('這個網址不是 WebDAV', 'DAV');
    return readDav(doc, this.url).filter((x) => x.path !== path);
  }
  /** 整棵資料夾：Map(路徑 → etag)。資料夾還沒有就回 null。略過 .obsidian 這類隱藏的 */
  async tree() {
    const top = await this.#ls(''); if (!top) return null; const files = new Map(), dirs = new Set(), todo = [top];
    while (todo.length) for (const x of todo.shift()) { if (x.path.split('/').some((s) => s.startsWith('.'))) continue; if (!x.dir) files.set(x.path, x.etag); else if (!dirs.has(x.path) && dirs.size < 200 && x.path.split('/').length < 7) { dirs.add(x.path); todo.push((await this.#ls(x.path)) || []); } }
    this.dirs = dirs; return files;
  }
  async read(path) { return this.#ask('GET', path); }
  /** 路徑上缺的資料夾先建好 */
  async #room(path) { const seg = path.split('/').slice(0, -1); this.dirs ||= new Set(); for (let i = 1; i <= seg.length; i++) { const d = seg.slice(0, i).join('/'); if (!this.dirs.has(d)) { await this.#ask('MKCOL', d + '/', { ok: [405, 301] }); this.dirs.add(d); } } }
  async begin() { await this.#ask('MKCOL', '', { ok: [405, 301] }); this.dirs = new Set(); }
  async write(path, body, type) { await this.#room(path); await this.#ask('PUT', path, { body, headers: { 'Content-Type': type } }); }
  async drop(path) { await this.#ask('DELETE', path, { ok: [404] }); }
}
export const isNote = (p) => /\.(md|markdown)$/i.test(p) && !p.startsWith(PICS + '/');
