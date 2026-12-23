// 同步測試共用：一台假的 WebDAV（真的存檔案，可以隨時斷線），和「一台裝置」——自己的資料庫、自己的記錄，彼此完全不相干。
import { createHash } from 'node:crypto';
import { fake } from './connect-fake.mjs';
import { Engine } from '../../chizu/sync/engine.mjs';
import { Repo } from '../../chizu/sync/repo.mjs';
import { blobsIn } from '../../chizu/sync/bytes.mjs';

const tag = (b) => createHash('md5').update(b).digest('hex'), parent = (p) => p.slice(0, p.lastIndexOf('/'));
/** cut(hit) 回 true 就把那個請求的連線切斷 */
export async function davServer({ cors = false } = {}) {
  const nodes = new Map([['/dav', null]]), dav = { nodes, cut: null, count: { put: 0, get: 0, list: 0 }, reset() { dav.count = { put: 0, get: 0, list: 0 }; } };
  const prop = (p) => { const b = nodes.get(p), href = p.split('/').map(encodeURIComponent).join('/'); return `<D:response><D:href>${href}${b ? '' : '/'}</D:href><D:propstat><D:prop>${b ? `<D:resourcetype/><D:getcontentlength>${b.length}</D:getcontentlength><D:getetag>"${tag(b)}"</D:getetag><D:getlastmodified>Fri, 01 May 2026 08:00:00 GMT</D:getlastmodified>` : '<D:resourcetype><D:collection/></D:resourcetype>'}</D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response>`; };
  const s = await fake((hit) => {
    const { method, path, headers, body } = hit, p = path.replace(/\/$/, ''), has = nodes.has(p), b = nodes.get(p);
    if (dav.cut?.(hit)) return 'drop';
    if (method === 'PROPFIND') { dav.count.list++; if (!has) return { status: 404 }; const list = [p, ...(headers.depth === '1' && !b ? [...nodes.keys()].filter((k) => parent(k) === p) : [])]; return { status: 207, headers: { 'Content-Type': 'application/xml; charset=utf-8' }, body: `<?xml version="1.0"?><D:multistatus xmlns:D="DAV:">${list.map(prop).join('')}</D:multistatus>` }; }
    if (method === 'MKCOL') { if (has) return { status: 405 }; if (!nodes.has(parent(p))) return { status: 409 }; nodes.set(p, null); return { status: 201 }; }
    if (method === 'PUT') { dav.count.put++; if (!nodes.has(parent(p))) return { status: 409 }; if (headers['if-none-match'] === '*' && has) return { status: 412 }; nodes.set(p, body); return { status: has ? 204 : 201, headers: { ETag: `"${tag(body)}"` } }; }
    if (method === 'GET') { dav.count.get++; return has && b ? { headers: { ETag: `"${tag(b)}"`, 'Content-Type': 'application/octet-stream' }, body: b } : { status: 404 }; }
    if (method === 'DELETE') { if (!has) return { status: 404 }; for (const k of [...nodes.keys()]) if (k === p || k.startsWith(p + '/')) nodes.delete(k); return { status: 204 }; }
    return { status: 405 };
  }, { cors });
  return Object.assign(dav, { url: s.url, hits: s.hits, close: s.close, paths: () => [...nodes].filter(([, b]) => b).map(([p]) => p) });
}
/** 放在記憶體裡的「地點」：不經過網路，測很多次改動時用 */
export function memoryFiles(map = new Map()) {
  const lost = (p) => Object.assign(new Error('找不到 ' + p), { code: 'notfound' }), buf = async (d) => Buffer.from(typeof d === 'string' ? d : d instanceof Uint8Array ? d : await d.arrayBuffer());
  return {
    map, async list(dir) { const pre = dir ? dir + '/' : '', out = new Map(); for (const [p, b] of map) if (p.startsWith(pre)) { const [name, more] = p.slice(pre.length).split('/'); out.set(name, more === undefined ? { name, path: p, dir: false, size: b.length, etag: tag(b) } : { name, path: pre + name, dir: true }); } if (!out.size && dir) throw lost(dir); return [...out.values()]; },
    async get(p, { as = 'blob' } = {}) { const b = map.get(p); if (!b) throw lost(p); return as === 'text' ? b.toString('utf8') : as === 'bytes' ? new Uint8Array(b) : new Blob([b]); },
    async put(p, data) { const b = await buf(data); map.set(p, b); return { path: p, etag: tag(b), size: b.length }; }, async remove(p) { for (const k of [...map.keys()]) if (k === p || k.startsWith(p + '/')) map.delete(k); }, async mkdir() {}
  };
}

/** 一台裝置。時間自己走（clock），才測得出先後 */
export class Device {
  constructor(name, { files, clock = { t: Date.UTC(2026, 4, 1) }, rules, dek = null, canDelete = false, batch = false } = {}) { Object.assign(this, { name, files, clock, rules, dek, canDelete, batch, db: new Map(), blobs: new Map(), gone: new Set(), kept: { meta: null, rows: new Map(), files: new Map() }, big: [] }); }
  stamp() { this.clock.t += 1000; return new Date(this.clock.t + 8 * 3600000).toISOString().slice(0, 19) + '+08:00'; }
  add(kind, id, data = {}) { const t = this.stamp(), o = { id, kind, title: '', tags: [], links: [], props: {}, spaceId: null, archived: false, createdAt: t, updatedAt: t, deletedAt: null, version: 1, syncStatus: 'local', source: 'chizu', ...data }; this.db.set(id, o); return o; }
  edit(id, patch) { const o = this.db.get(id); this.db.set(id, { ...o, ...(typeof patch === 'function' ? patch(structuredClone(o)) : patch), updatedAt: this.stamp(), version: o.version + 1 }); }
  trash(id) { this.edit(id, { deletedAt: this.stamp() }); }
  destroy(id) { this.db.delete(id); this.gone.add(id); }
  get(id) { return this.db.get(id); }
  file(id, data, name = id + '.png') { this.blobs.set(id, { id, blob: new Blob([data], { type: 'image/png' }), name, mime: 'image/png', size: new Blob([data]).size, at: this.stamp() }); }
  conflicts() { return [...this.db.values()].filter((o) => o.kind === 'conflict' && !o.deletedAt); }
  // 除了記錄用的欄位，內容有沒有一模一樣
  look() { return JSON.stringify([...this.db.values()].map(({ updatedAt, version, syncStatus, ...o }) => sortKeys(o)).sort((a, b) => (a.id < b.id ? -1 : 1))); }
  local() {
    const me = this;
    return { list: () => [...me.db.values()], get: (id) => me.db.get(id) || null, put: (l) => l.forEach((o) => { me.db.set(o.id, structuredClone(o)); }), destroy: async (ids) => ids.forEach((i) => me.db.delete(i)), flush: async () => {}, removed: async () => me.gone, beforeBig: async (n) => { me.big.push(n); }, blobIdsIn: blobsIn, blob: { get: async (id) => me.blobs.get(id) || null, has: async (id) => me.blobs.has(id), put: async (blob, f) => { me.blobs.set(f.id, { ...f, blob }); } } };
  }
  // 記錄存進「磁碟」要拷貝一份：當掉重開時，只看得到真的存過的
  state() {
    const me = this;
    return { load: async () => structuredClone(me.kept), clear: async () => { me.kept = { meta: null, rows: new Map(), files: new Map() }; }, save: async ({ meta, rows, files, drop }) => { const c = structuredClone({ meta, rows, files }); me.kept.meta = c.meta; c.rows.forEach((r) => me.kept.rows.set(r.id, r)); c.files.forEach((f) => f && me.kept.files.set(f.id, f)); drop.forEach((i) => me.kept.rows.delete(i)); } };
  }
  async sync(opts = {}) {
    const repo = new Repo({ files: this.files, batch: this.batch }); await repo.unlock(this.dek);
    return new Engine({ repo, local: this.local(), state: this.state(), rules: this.rules, name: this.name, now: () => (this.clock.t += 10), canDelete: this.canDelete }).run(opts);
  }
}
const sortKeys = (v) => (Array.isArray(v) ? v.map(sortKeys) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])])) : v);
export async function newRepo(files, { lock = null, batch = false } = {}) { const repo = new Repo({ files, batch }); return repo.create({ id: 'repo_' + Math.random().toString(36).slice(2), lock, at: '2026-05-01T08:00:00+08:00' }); }
export const para = (id, content) => ({ id, type: 'paragraph', content });

/** 附件的編號要是真的樣子：blob_ 加 26 個字 */
export const pic = (s) => 'blob_' + String(s).toUpperCase().padStart(26, '0');

// ── 瀏覽器測試共用 ──
export const see = (page, words, ms = 20000) => page.waitForFunction((w) => document.body.innerText.includes(w), words, { timeout: ms }).catch(async () => { throw new Error(`沒有看到「${words}」：${(await page.evaluate(() => document.querySelector('.sy')?.innerText || document.body.innerText)).slice(0, 700)}`); });
export const go = (page, hash) => page.evaluate((h) => import('/chizu/core/router.mjs').then((m) => m.go(h)), hash);
export const press = (page, words) => page.locator('button, a').filter({ hasText: words }).filter({ visible: true }).first().click();
export const run = (page, fn, arg) => page.evaluate(`import('/chizu/core/store.mjs').then(({ store }) => (${fn})(store, ${JSON.stringify(arg ?? null)}))`);
export const device = async (open, dav, size, name) => {
  const page = await open({ size, path: '/chizu/#/sync', permissions: ['clipboard-read', 'clipboard-write'] }); await page.waitForSelector('.sy-now'); page.name = name;
  page.conn = await page.evaluate(([url, n]) => Promise.all([import('/chizu/connect/index.mjs'), import('/chizu/sync/index.mjs')]).then(async ([c, s]) => { s.setDeviceName(n); return (await c.addConnection('webdav', { name: 'NAS', config: { kind: 'other', url: url + '/dav', user: 'a', folder: '芝芝' }, secrets: { password: 'b' } })).id; }), [dav.url, name]); return page;
};
// WebDAV 問「有沒有這個檔」本來就會回 404；讀碼器在別的模組，還沒有的時候會退回用貼的
export const mine = (page) => page.errors.filter((e) => !/status of (?:404|405|409|412)|ERR_INTERNET_DISCONNECTED|net::ERR_FAILED|ocr\/codes\.mjs/.test(e));
