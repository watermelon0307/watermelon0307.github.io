// 每一種雲端都真的同步得起來：S3、GitHub、Google 雲端硬碟、Dropbox、OneDrive 各一個最小的假伺服器（照官方文件的行為，存真的位元組）。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { fake, reroute } from './connect-fake.mjs';
import { newRepo, Device, pic } from './sync-kit.mjs';
import { addConnection, filesOf } from '../../chizu/connect/index.mjs';

const md5 = (b) => createHash('md5').update(b).digest('hex'), later = () => new Date(Date.now() + 3600000).toISOString(), DAY = 86400000, FOLDER = 'application/vnd.google-apps.folder';
/** 路徑 → 位元組 的假檔案系統裡，某一層有什麼：[名稱, 位元組或 null（資料夾）] */
const inside = (map, dir) => { const pre = dir ? dir + '/' : '', out = new Map(); for (const [p, b] of map) if (p.startsWith(pre)) { const [name, more] = p.slice(pre.length).split('/'); out.set(name, more === undefined ? b : null); } return [...out]; };
const wipe = (map, path) => { let n = 0; for (const k of [...map.keys()]) if (k === path || k.startsWith(path + '/')) { map.delete(k); n++; } return n; };
const s3 = new Map(), gh = { files: new Map(), blobs: new Map(), n: 0, head: null, tree: [] }, gd = [], db = new Map(), od = new Map(); let gid = 0;

function onS3({ method, path, query, body }) {
  const key = path.replace(/^\/bucket\/?/, '');
  if (method === 'GET' && 'list-type' in query) { const pre = query.prefix || ''; return { body: `<?xml version="1.0"?><ListBucketResult>${inside(s3, pre.replace(/\/$/, '')).map(([n, b]) => (b ? `<Contents><Key>${pre}${n}</Key><ETag>"${md5(b)}"</ETag><Size>${b.length}</Size></Contents>` : `<CommonPrefixes><Prefix>${pre}${n}/</Prefix></CommonPrefixes>`)).join('')}</ListBucketResult>` }; }
  if (method === 'PUT') { s3.set(key, body); return { headers: { ETag: `"${md5(body)}"` } }; } if (method === 'GET') return s3.has(key) ? { body: s3.get(key) } : { status: 404, body: '<Error><Code>NoSuchKey</Code></Error>' };
  s3.delete(key); return { status: 204 };                                                       // 只刪剛好同名的，不會連「資料夾」裡的一起
}
function onGitHub(p, { method, headers, json }) {
  const R = '/repos/me/notes'; if (p === '/user') return { body: { login: 'me' } }; if (p === R) return { body: { full_name: 'me/notes', private: true, default_branch: 'main', permissions: { push: true } } };
  if (p === R + '/git/ref/heads/main') return gh.head ? { body: { object: { sha: gh.head } } } : { status: 409, body: { message: 'Git Repository is empty.' } };
  if (p.startsWith(R + '/contents/')) {
    const f = p.slice(R.length + 10), b = gh.files.get(f); if (method === 'PUT') { gh.files.set(f, Buffer.from(json.content, 'base64')); gh.head = 'c' + ++gh.n; return { status: 201, body: { content: { sha: md5(gh.files.get(f)) } } }; }
    if (b) return /raw/.test(headers.accept) ? { body: b } : { body: { type: 'file', sha: md5(b) } }; const l = inside(gh.files, f); return l.length ? { body: l.map(([name, x]) => ({ name, type: x ? 'file' : 'dir', size: x?.length || 0, sha: x ? md5(x) : 'dir' })) } : { status: 404, body: { message: gh.head ? 'Not Found' : 'This repository is empty.' } };
  }
  if (p === R + '/git/blobs') { const b = Buffer.from(json.content, 'base64'); gh.blobs.set(md5(b), b); return { status: 201, body: { sha: md5(b) } }; } if (p.startsWith(R + '/git/commits/')) return { body: { tree: { sha: 'old' } } };
  if (p.startsWith(R + '/git/trees/')) return { body: { tree: [...gh.files.keys()].map((path) => ({ path })) } }; if (p === R + '/git/trees') { gh.tree = json.tree; return { status: 201, body: { sha: 't' + ++gh.n } }; }
  if (p === R + '/git/commits') return { status: 201, body: { sha: 'c' + ++gh.n } }; if (p === R + '/git/refs/heads/main') { for (const t of gh.tree) if (t.sha) gh.files.set(t.path, gh.blobs.get(t.sha)); else gh.files.delete(t.path); gh.head = json.sha; return { body: {} }; }
  return { status: 404, body: { message: 'Not Found' } };
}
// 和真的一樣：認編號不認名稱（可以同名）、剛放的檔案要過一下才查得到、刪資料夾要用編號
async function onDrive(p, { method, query, headers, body, json }) {
  if (p === '/drive/v3/about') return { body: { user: { emailAddress: 'm@example.com' } } };
  if (p === '/drive/v3/files' && method === 'GET') { const { q } = query, name = /name='((?:[^'\\]|\\.)*)'/.exec(q)?.[1]?.replace(/\\(.)/g, '$1'), dir = /'([^']*)' in parents/.exec(q)[1], only = /mimeType='/.test(q), not = /mimeType!='/.test(q); return { body: { files: gd.filter((i) => i.parents[0] === dir && i.from <= Date.now() && (name === undefined || i.name === name) && (!only || i.mimeType === FOLDER) && (!not || i.mimeType !== FOLDER)).map(({ data, from, ...i }) => ({ ...i, ...(data ? { size: String(data.length), md5Checksum: md5(data) } : {}) })) } }; }
  if (p === '/drive/v3/files') { await new Promise((ok) => { setTimeout(ok, 10); }); const i = { id: 'g' + ++gid, from: 0, ...json }; gd.push(i); return { body: { id: i.id } }; }
  if (p.startsWith('/upload/')) {
    const edge = /boundary=(.+)$/.exec(headers['content-type'])[1], a = body.indexOf('\r\n\r\n') + 4, b = body.indexOf('\r\n--' + edge, a), meta = JSON.parse(body.subarray(a, b)), c = body.indexOf('\r\n\r\n', b) + 4, data = body.subarray(c, body.length - edge.length - 6), id = p.split('/files/')[1];
    let i = gd.find((x) => x.id === id); if (id && !i) return { status: 404, body: {} }; if (i) Object.assign(i, { data }); else { i = { id: 'g' + ++gid, from: gid % 40 === 7 ? Date.now() + 200 : 0, mimeType: 'application/octet-stream', ...meta, data }; gd.push(i); } return { body: { id: i.id, md5Checksum: md5(data) } };
  }
  const i = gd.find((x) => p === '/drive/v3/files/' + x.id); if (!i) return { status: 404, body: {} }; if (method === 'DELETE') { gd.splice(gd.indexOf(i), 1); return { status: 204 }; } return { body: i.data };
}
function onDropbox(p, { headers, body, json }) {
  const no = { status: 409, body: { error_summary: 'path/not_found/..' } }, name = p.replace(/^\/2\//, ''), at = (x) => String(x.path || '').replace(/^\//, '');
  if (name === 'users/get_current_account') return { body: { email: 'm@example.com' } }; if (name === 'users/get_space_usage') return { body: {} };
  if (name === 'files/list_folder') { const l = inside(db, at(json)); return l.length || !json.path ? { body: { has_more: false, entries: l.map(([n, b]) => ({ '.tag': b ? 'file' : 'folder', name: n, ...(b ? { size: b.length, rev: md5(b) } : {}) })) } } : no; }
  if (name === 'files/delete_v2') return wipe(db, at(json)) ? { body: {} } : { status: 409, body: { error_summary: 'path_lookup/not_found/..' } }; if (name === 'files/create_folder_v2') return { body: {} };
  const arg = JSON.parse(headers['dropbox-api-arg']); if (name === 'files/upload') { db.set(at(arg), body); return { body: { rev: md5(body) } }; } return db.has(at(arg)) ? { body: db.get(at(arg)) } : no;
}
function onOneDrive(p, { method, body }, url) {
  const ROOT = '/v1.0/me/drive/special/approot', no = { status: 404, body: { error: { code: 'itemNotFound', message: 'Item does not exist' } } }; if (p === '/v1.0/me') return { body: { mail: 'm@example.com' } }; if (!p.startsWith(ROOT)) return { body: {} };
  const act = /:?\/(content|children)$/.exec(p)?.[1], name = p.slice(ROOT.length).replace(/^:\//, '').replace(/:?\/?(content|children)$/, (x) => (act ? '' : x));
  if (act === 'children') { if (method === 'POST') return { status: 201, body: {} }; const l = inside(od, name); return l.length || !name ? { body: { value: l.map(([n, b]) => ({ name: n, ...(b ? { size: b.length, eTag: md5(b) } : { folder: {} }) })) } } : no; }
  if (method === 'PUT') { od.set(name, body); return { status: 201, body: { eTag: md5(body) } }; } if (method === 'DELETE') return { status: wipe(od, name) ? 204 : 404 }; return od.has(name) ? { body: { name, '@microsoft.graph.downloadUrl': `${url}/dl/${name}` } } : no;
}
const web = await fake((q) => { const [, host, ...rest] = q.path.split('/'), p = '/' + rest.join('/'); return host === 'bucket' ? onS3(q) : host === 'dl' ? { body: od.get(p.slice(1)) } : host === 'api.github.com' ? onGitHub(p, q) : host === 'www.googleapis.com' ? onDrive(p, q) : /dropboxapi/.test(host) ? onDropbox(p, q) : onOneDrive(p, q, web.url); });
const undo = reroute(web.url, ['api.github.com', 'googleapis.com', 'dropboxapi.com', 'graph.microsoft.com']); after(() => { undo(); return web.close(); });
const allow = ['read', 'create', 'update', 'delete'], signed = { clientId: 'x.apps.googleusercontent.com' };
const PLACES = {
  's3': { config: { kind: 'minio', url: web.url, bucket: 'bucket', prefix: 'chizu' }, secrets: { key: 'AKID', secret: 'very-secret-key' }, allow }, github: { config: { repo: 'me/notes' }, secrets: { token: 'ghp_test_0123456789' }, allow },
  gdrive: { config: signed, secrets: { access: 'ya29.good', refresh: '' }, allow }, dropbox: { config: { clientId: 'k' }, secrets: { access: 'a', refresh: 'r' }, allow }, onedrive: { config: { clientId: 'app' }, secrets: { access: 'eyJ.good', refresh: 'r' }, allow }
};
const wrote = (h) => (/dropboxapi/.test(h.path) ? /files\/(upload|delete|create)/.test(h.path) : h.method !== 'GET');

for (const [service, o] of Object.entries(PLACES)) test(`${service}：兩台輪流改、附件一次好幾個、沒變就不送、舊的真的清得掉`, async () => {
  const conn = await addConnection(service, { ...o, config: { ...o.config, ...(['gdrive', 'dropbox', 'onedrive'].includes(service) ? { expiresAt: later() } : {}) } }), files = filesOf(conn.id), batch = service === 'github'; await newRepo(files, { batch });
  const clock = { t: Date.UTC(2026, 4, 1) }, dev = (name) => new Device(name, { files, clock, batch, canDelete: true }), a = dev('手機'), b = dev('平板'), alike = (x, y) => assert.equal(x.look(), y.look(), '內容要一樣');
  for (let i = 0; i < 8; i++) { a.file(pic(i), '圖 ' + i); a.add('note', 'n' + i, { title: '第 ' + i, cover: pic(i) }); } await a.sync(); await b.sync(); alike(a, b); assert.equal(b.blobs.size, 8, '附件都拿得到');
  a.edit('n1', { title: '手機改' }); b.edit('n2', { title: '平板改' }); await a.sync(); await b.sync(); await a.sync(); alike(a, b); await b.sync(); web.hits.length = 0; await a.sync(); await b.sync(); assert.equal(web.hits.filter(wrote).length, 0, '沒變就不送');
  for (let d = 0; d < 24; d++) { clock.t += DAY; a.edit('n0', { title: `第 ${d} 天` }); await a.sync({ point: true }); if (d % 8 === 0) await b.sync(); } await b.sync(); alike(a, b);
  const points = (await files.list('芝芝同步/還原點')).map((f) => f.name), kept = []; assert.ok(points.length >= 7 && points.length <= 13, `留了 ${points.length} 份`); for (const f of await files.list('芝芝同步/底稿')) if ((await files.list('芝芝同步/底稿/' + f.name).catch(() => [])).length) kept.push(f.name); assert.deepEqual(kept.sort(), points.sort(), '清掉的還原點，內容也要一起清掉');
  if (service === 'gdrive') { const dirs = gd.filter((i) => i.mimeType === FOLDER).map((i) => i.parents[0] + '/' + i.name), names = gd.filter((i) => i.data).map((i) => i.parents[0] + '/' + i.name); assert.equal(new Set(dirs).size, dirs.length, '沒有同名的兩個資料夾'); assert.equal(new Set(names).size, names.length, '沒有同名的兩個檔案'); }
  const c = dev('新的'); await c.sync(); alike(a, c); assert.equal(c.blobs.size, 8);
});
test('GitHub 放看得懂的檔案：備份一次就是一個版本，沒變就不多一筆，上鎖的不會放進去', async () => {
  const { store, ready } = await import('../../chizu/core/store.mjs'), { defineCoreKinds } = await import('../../chizu/core/kinds.mjs'), K = await import('../../chizu/sync/index.mjs'); await ready; defineCoreKinds();
  const conn = await addConnection('github', { ...PLACES.github, config: { repo: 'me/notes', folder: '給人看的' } }), at = '給人看的/芝芝備份/筆記/讀書計畫.md', body = (content) => [{ id: 'b_aaaaaaaaaa', type: 'paragraph', content }], commits = () => web.hits.filter((h) => h.method === 'POST' && h.path.endsWith('/git/commits')).length, run = async (id) => { web.hits.length = 0; const r = await K.syncPlace(id); assert.ok(r.ok, JSON.stringify(r.error)); };
  const n = store.create('note', { title: '讀書計畫', blocks: body('第一章') }); store.create('note', { title: '上鎖的', secret: true, blocks: [] }); store.create('task', { title: '買書' }); const { place: p } = await K.addPlace({ connId: conn.id, how: 'files' });
  await run(p.id); assert.equal(commits(), 1); assert.match(gh.files.get(at).toString(), /第一章/); assert.ok(![...gh.files].some(([k, b]) => (k + b).includes('上鎖的'))); await run(p.id); assert.equal(web.hits.filter(wrote).length, 0);
  store.update(n.id, { blocks: body('第二章') }); await run(p.id); assert.equal(commits(), 1); assert.match(gh.files.get(at).toString(), /第二章/);
});
