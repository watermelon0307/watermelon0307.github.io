// 第三方連接：OneDrive、CalDAV、Google 雲端硬碟的大檔分段、Dropbox 的錯誤分辨
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { fake, reroute } from './connect-fake.mjs';
import { addConnection, filesOf, runAction } from '../../chizu/connect/index.mjs';

const md5 = (b) => createHash('md5').update(b).digest('hex'), later = () => new Date(Date.now() + 3600000).toISOString(), one = new Map(), drive = [], days = new Map(), seen = { auth: [], ranges: [] }; let up = null, n = 0;
const ROOT = '/v1.0/me/drive/special/approot';
const s = await fake((q) => {
  const { method, path, headers, body } = q, [, host, ...r] = path.split('/'), p = '/' + r.join('/');
  if (path.startsWith('/dl/')) { seen.auth.push(headers.authorization || ''); return { body: one.get(path.slice(4)) }; }
  if (path === '/up') { seen.auth.push(headers.authorization || ''); seen.ranges.push(headers['content-range']); up.parts.push(body); const [, end, all] = /-(\d+)\/(\d+)/.exec(headers['content-range']); if (+end + 1 < +all) return { status: 202, body: { nextExpectedRanges: [`${+end + 1}-`] } }; one.set(up.name, Buffer.concat(up.parts)); return { status: 201, body: { eTag: 'big' } }; }
  if (host === 'graph.microsoft.com') return onedrive(method, p, q);
  if (host === 'www.googleapis.com') return gdrive(method, p, q);
  if (host === 'api.dropboxapi.com' || host === 'content.dropboxapi.com') return /get_current_account/.test(p) ? { body: { name: { display_name: '小明' }, email: 'm@example.com' } } : /download/.test(p) ? { status: 409, body: { error_summary: 'path/not_found/..' } } : /upload/.test(p) ? { status: 409, body: { error_summary: 'path/insufficient_space/..' } } : { status: 401, body: { error_summary: 'missing_scope/..', error: { '.tag': 'missing_scope', required_scope: 'files.metadata.read' } } };
  return caldav(method, path, q);
});
function onedrive(method, p, { headers, body, json }) {
  if (headers.authorization !== 'Bearer eyJ.good') return { status: 401, body: { error: { code: 'InvalidAuthenticationToken', message: 'Access token has expired.' } } };
  if (p === '/v1.0/me') return { body: { mail: 'ming@outlook.com' } }; if (p === '/v1.0/me/drive') return { body: { quota: { remaining: 4e9 } } }; if (p === ROOT) return { body: { name: '芝芝' } };
  const name = p.slice(ROOT.length).replace(/^:\//, '').replace(/:\/(content|children|createUploadSession)$/, ''), act = /:\/(\w+)$/.exec(p)?.[1] || (p.endsWith('/children') ? 'children' : '');
  if (act === 'children') { const at = p === ROOT + '/children' ? '' : name + '/'; const kids = [...one.keys()].filter((k) => k.startsWith(at)).map((k) => k.slice(at.length)); return { body: { value: [...new Set(kids.map((k) => k.split('/')[0]))].map((k) => ({ name: k, ...(kids.includes(k) ? { size: one.get(at + k).length, eTag: 'e' } : { folder: {} }) })) } }; }
  if (act === 'createUploadSession') { up = { name, parts: [] }; assert.ok(json.item); return { body: { uploadUrl: s.url + '/up' } }; }
  if (method === 'PUT') { if (headers['if-match'] && headers['if-match'] !== 'e') return { status: 412, body: { error: { message: 'ETag does not match' } } }; one.set(name, body); return { status: 201, body: { eTag: 'e' } }; } if (method === 'DELETE') return { status: one.delete(name) ? 204 : 404 };
  return one.has(name) ? { body: { name, '@microsoft.graph.downloadUrl': s.url + '/dl/' + name } } : { status: 404, body: { error: { code: 'itemNotFound', message: 'Item does not exist' } } };
}
function gdrive(method, p, { query, headers, body, json }) {
  if (p === '/drive/v3/about') return { body: { user: { emailAddress: 'm@example.com' } } };
  if (query.uploadType === 'multipart') return { body: { id: 'tiny', md5Checksum: 'x' } }; if (query.uploadType === 'resumable') { up = { parts: [], meta: json }; return { headers: { Location: 'https://www.googleapis.com/upload/session/1' } }; }
  if (p === '/upload/session/1') { const [, from, end, all] = /(\d+)-(\d+)\/(\d+)/.exec(headers['content-range']); seen.ranges.push(headers['content-range']); if (up.parts.length === 0) { up.parts.push(body.subarray(0, 1048576)); return { status: 308, headers: { Range: 'bytes=0-1048575' } }; } assert.equal(+from, up.parts.reduce((a, b) => a + b.length, 0)); up.parts.push(body); return +end + 1 < +all ? { status: 308, headers: { Range: `bytes=0-${end}` } } : { body: { id: 'big', md5Checksum: md5(Buffer.concat(up.parts)) } }; }
  if (method === 'GET') return { body: { files: drive.filter((f) => query.q.includes(`name='${f.name}'`)) } }; if (method === 'DELETE') return { status: 204 }; const f = { id: 'd' + ++n, ...json }; drive.push(f); return { body: f };
}
function caldav(method, path, { headers, text, body }) {
  if (headers.authorization !== 'Basic ' + Buffer.from('ming:app-pass').toString('base64')) return { status: 401 }; const multi = (x) => ({ status: 207, headers: { 'Content-Type': 'application/xml' }, body: `<?xml version="1.0"?><d:multistatus xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">${x}</d:multistatus>` }), row = (href, props) => `<d:response><d:href>${href}</d:href><d:propstat><d:prop>${props}</d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`, HOME = '/remote.php/dav/calendars/ming/';
  if (method === 'PROPFIND' && path === HOME) return multi(row(HOME, '<d:resourcetype><d:collection/></d:resourcetype>') + row(HOME + 'personal/', '<d:resourcetype><d:collection/><c:calendar/></d:resourcetype><d:displayname>個人</d:displayname><c:supported-calendar-component-set><c:comp name="VEVENT"/></c:supported-calendar-component-set>') + row(HOME + 'tasks/', '<d:resourcetype><d:collection/><c:calendar/></d:resourcetype><d:displayname>待辦</d:displayname><c:supported-calendar-component-set><c:comp name="VTODO"/></c:supported-calendar-component-set>'));
  if (method === 'REPORT') { assert.match(text, /time-range start="\d{8}T\d{6}Z"/); return multi([...days].map(([k, v]) => row(k, `<d:getetag>"1"</d:getetag><c:calendar-data>${v.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</c:calendar-data>`)).join('')); }
  if (method === 'PUT') { days.set(path, body.toString()); return { status: 201 }; } return { status: 404 };
}
const undo = reroute(s.url, ['graph.microsoft.com', 'googleapis.com', 'dropboxapi.com']); after(() => { undo(); return s.close(); });

test('OneDrive：中文路徑、下載不帶授權、大檔分段上傳、別人改過會說', async () => {
  const c = await addConnection('onedrive', { config: { clientId: 'app', expiresAt: later() }, secrets: { access: 'eyJ.good', refresh: 'r' }, allow: ['read', 'update', 'delete'] }), f = filesOf(c.id); assert.equal(c.status.who, 'ming@outlook.com'); assert.match(c.status.note, /4\.0 GB/);
  await f.put('筆記/五月 1.md', '內容'); assert.equal(await f.get('筆記/五月 1.md', { as: 'text' }), '內容'); assert.deepEqual((await f.list('')).map((x) => [x.name, x.dir]), [['筆記', true]]); assert.equal((await f.put('筆記/五月 1.md', 'x', { ifMatch: 'old' }).catch((e) => e)).code, 'conflict');
  const big = new Uint8Array(10 * 1024 * 1024).map((_, i) => i * 3), r = await f.put('影片.mp4', new Blob([big])); assert.equal(r.size, big.length); assert.equal(md5(one.get('影片.mp4')), md5(big)); assert.equal(seen.ranges.length, 2); assert.ok(seen.auth.every((a) => a === ''), '上傳和下載的一次性網址不能帶授權'); await f.remove('影片.mp4'); assert.equal((await f.get('影片.mp4').catch((e) => e)).code, 'notfound');
});
test('Google 雲端硬碟：大檔分段，中途只收到一部分時從那裡接著傳', async () => {
  seen.ranges.length = 0; const c = await addConnection('gdrive', { config: { clientId: 'x', expiresAt: later() }, secrets: { access: 'ya29' }, allow: ['update'] }), big = new Uint8Array(12 * 1024 * 1024).map((_, i) => i * 11), r = await filesOf(c.id).put('錄音.wav', new Blob([big])); assert.equal(r.etag, md5(big)); assert.match(seen.ranges[1], /^bytes 1048576-/); assert.equal(up.meta.name, '錄音.wav');
});
test('Dropbox：找不到、空間滿了、App 沒開權限，三種都是不同的說法', async () => {
  const e = await addConnection('dropbox', { config: { clientId: 'k', expiresAt: later() }, secrets: { access: 'a', refresh: 'r' }, allow: ['read'] }).then((c) => c, (x) => x), c = e.id ? e : await addConnection('dropbox', { config: { clientId: 'k', expiresAt: later() }, secrets: { access: 'a', refresh: 'r' }, allow: ['read', 'update'], test: false }); const { updateConnection } = await import('../../chizu/connect/index.mjs'); await updateConnection(c.id, { allow: ['read', 'update'] }); const f = filesOf(c.id);
  assert.equal((await f.get('a.md').catch((x) => x)).code, 'notfound'); assert.equal((await f.put('a.md', '1').catch((x) => x)).code, 'quota'); const p = await f.list('').catch((x) => x); assert.equal(p.code, 'forbidden'); assert.match(p.steps.join(), /files\.content/);
});
test('CalDAV：只列得出行程的日曆、重複的行程會展開、中文標題寫進去讀得回來', async () => {
  const c = await addConnection('caldav', { config: { kind: 'nextcloud', url: s.url, user: 'ming' }, secrets: { password: 'app-pass' }, allow: ['read', 'create'] }); assert.equal(c.status.note, '個人');
  days.set('/x.ics', 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:w1\r\nSUMMARY:微積分 & 習題課\r\nDTSTART:20260504T010000Z\r\nDTEND:20260504T030000Z\r\nRRULE:FREQ=WEEKLY;COUNT=10\r\nEND:VEVENT\r\nEND:VCALENDAR'); const l = await runAction(c.id, 'list_events', { range: 'custom', from: '2026-05-01', to: '2026-05-31' }); assert.equal(l.count, 4, JSON.stringify(l.events.map((e) => e.start))); assert.equal(l.events[0].title, '微積分 & 習題課'); assert.equal(l.events[0].calendar, '個人');
  await runAction(c.id, 'create_event', { title: '看牙醫，記得帶健保卡', start: '2026-05-20T15:00' }); assert.match([...days.values()].at(-1), /SUMMARY:看牙醫，記得帶健保卡/); const again = await runAction(c.id, 'list_events', { range: 'custom', from: '2026-05-20', to: '2026-05-20' }); assert.ok(again.events.some((e) => e.title === '看牙醫，記得帶健保卡' && new Date(e.end) - new Date(e.start) === 3600000));
  assert.equal((await addConnection('caldav', { config: { kind: 'nextcloud', url: s.url, user: 'ming' }, secrets: { password: 'bad' } }).catch((e) => e)).code, 'auth');
});
