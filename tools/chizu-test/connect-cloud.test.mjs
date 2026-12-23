// 第三方連接：雲端備份。S3 用假伺服器重新算一次簽章來核對；GitHub 一次 commit 很多檔；Google 雲端硬碟一層一層找資料夾
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import { fake, reroute } from './connect-fake.mjs';
import { sign, presign, sha256 } from '../../chizu/connect/sigv4.mjs';
import { addConnection, filesOf, runAction, dropConnection, testConnection } from '../../chizu/connect/index.mjs';

const md5 = (b) => createHash('md5').update(b).digest('hex'), sha = (b, a = 'sha256') => createHash(a).update(b).digest('hex'), mac = (k, v) => createHmac('sha256', k).update(v).digest();
test('S3 簽章和 AWS 公布的範例一樣', async () => {
  const c = { key: 'AKIAIOSFODNN7EXAMPLE', secret: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY', region: 'us-east-1', date: new Date('2013-05-24T00:00:00Z') }, empty = await sha256('');
  const of = async (o) => (await sign({ ...c, ...o })).Authorization.split('Signature=')[1];
  assert.equal(await of({ method: 'GET', url: 'https://examplebucket.s3.amazonaws.com/test.txt', headers: { Range: 'bytes=0-9' }, hash: empty }), 'f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41');
  assert.equal(await of({ method: 'GET', url: 'https://examplebucket.s3.amazonaws.com/?max-keys=2&prefix=J', hash: empty }), '34b48302e7b5fa45bde8084f4b7868a86f0a534bc59db6670ed5711ef69dc6f7');
  assert.ok((await presign({ ...c, url: 'https://examplebucket.s3.amazonaws.com/test.txt', expires: 86400 })).endsWith('aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404'));
});

// ── S3 ──
const store = new Map(), parts = new Map(), SECRET = 'very-secret-key', rfc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
const s3 = await fake(({ method, raw, path, query, headers, body, text }) => {
  const m = /Credential=([^/]+)\/(\d+)\/([^/]+)\/s3\/aws4_request, ?SignedHeaders=([^,]+), ?Signature=(\w+)/.exec(headers.authorization || ''); if (!m) return { status: 403, body: '<Error><Code>AccessDenied</Code></Error>' };
  const [, , day, region, names, signature] = m, canon = [method, raw, Object.entries(query).map(([k, v]) => [rfc(k), rfc(v)]).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map((p) => p.join('=')).join('&'), names.split(';').map((n) => `${n}:${headers[n].trim()}\n`).join(''), names, headers['x-amz-content-sha256']].join('\n');
  const want = createHmac('sha256', mac(mac(mac(mac('AWS4' + SECRET, day), region), 's3'), 'aws4_request')).update(['AWS4-HMAC-SHA256', headers['x-amz-date'], `${day}/${region}/s3/aws4_request`, sha(canon)].join('\n')).digest('hex');
  if (want !== signature) return { status: 403, body: '<Error><Code>SignatureDoesNotMatch</Code><Message>The request signature we calculated does not match</Message></Error>' };
  const key = path.replace(/^\/bucket\/?/, '');
  if (method === 'GET' && 'list-type' in query) { const all = [...store.keys()].filter((k) => k.startsWith(query.prefix || '')), rest = all.map((k) => k.slice((query.prefix || '').length)); return { body: `<?xml version="1.0"?><ListBucketResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/">${rest.filter((k) => !k.includes('/')).map((k) => `<Contents><Key>${(query.prefix || '') + k}</Key><LastModified>2026-05-01T08:00:00.000Z</LastModified><ETag>"${md5(store.get((query.prefix || '') + k))}"</ETag><Size>${store.get((query.prefix || '') + k).length}</Size></Contents>`).join('')}${[...new Set(rest.filter((k) => k.includes('/')).map((k) => k.split('/')[0]))].map((d) => `<CommonPrefixes><Prefix>${(query.prefix || '') + d}/</Prefix></CommonPrefixes>`).join('')}</ListBucketResult>` }; }
  if (method === 'POST' && 'uploads' in query) { parts.set('u1', []); return { body: '<InitiateMultipartUploadResult><UploadId>u1</UploadId></InitiateMultipartUploadResult>' }; }
  if (method === 'PUT' && query.partNumber) { parts.get('u1')[query.partNumber - 1] = body; return { headers: { ETag: `"${md5(body)}"` } }; }
  if (method === 'POST' && query.uploadId) { assert.match(text, /<PartNumber>1<\/PartNumber>/); store.set(key, Buffer.concat(parts.get('u1'))); return { body: '<CompleteMultipartUploadResult/>' }; }
  if (method === 'PUT') { store.set(key, body); return { headers: { ETag: `"${md5(body)}"` } }; }
  if (method === 'GET') return store.has(key) ? { body: store.get(key) } : { status: 404, body: '<Error><Code>NoSuchKey</Code></Error>' };
  store.delete(key); return { status: 204 };
});
const S3 = { kind: 'minio', url: s3.url, bucket: 'bucket', prefix: 'chizu' };
test('S3：中文路徑的簽章對得起來、列出、大檔分段上傳、密鑰錯會說是密鑰錯', async () => {
  const c = await addConnection('s3', { config: S3, secrets: { key: 'AKID', secret: SECRET }, allow: ['read', 'update', 'delete', 'share'] }), f = filesOf(c.id);
  await f.put('筆記/讀書 計畫 (1)+&.md', '內容'); assert.equal(await f.get('筆記/讀書 計畫 (1)+&.md', { as: 'text' }), '內容'); assert.ok(store.has('chizu/筆記/讀書 計畫 (1)+&.md'));
  assert.deepEqual((await f.list('')).map((x) => [x.name, x.dir]), [['筆記', true]]); assert.equal((await f.list('筆記'))[0].size, 6);
  const big = new Uint8Array(34 * 1024 * 1024).fill(65), steps = []; const r = await f.put('影片.mp4', new Blob([big]), { onProgress: (n) => steps.push(n) }); assert.equal(r.size, big.length); assert.equal(md5(store.get('chizu/影片.mp4')), md5(big)); assert.ok(steps.length >= 4 && steps.at(-1) === 1);
  assert.match((await runAction(c.id, 'share_link', { path: '影片.mp4', hours: 2 })).url, /X-Amz-Expires=7200/); await f.remove('影片.mp4'); assert.equal((await f.get('影片.mp4').catch((e) => e)).code, 'notfound');
  const e = await addConnection('s3', { config: S3, secrets: { key: 'AKID', secret: '打錯' } }).catch((x) => x); assert.match(e.message, /密鑰不對/); await dropConnection(c.id);
});

// ── GitHub ──
const gh = { files: new Map(), commits: [], blobs: new Map(), head: null };
const web = await fake(({ method, path, query, headers, json }) => {
  if (path.startsWith('/www.googleapis.com')) return drive({ method, path: path.replace('/www.googleapis.com', ''), query, headers, json });
  const p = path.replace('/api.github.com', ''); if (headers.authorization !== 'Bearer ghp_test_0123456789') return { status: 401, body: { message: 'Bad credentials' } };
  if (p === '/user') return { body: { login: 'xiaoming' } }; if (p === '/repos/me/notes') return { body: { full_name: 'me/notes', private: true, default_branch: 'main', permissions: { push: true } } };
  if (p === '/repos/me/notes/git/ref/heads/main') return gh.head ? { body: { object: { sha: gh.head } } } : { status: 409, body: { message: 'Git Repository is empty.' } };
  if (p.startsWith('/repos/me/notes/contents/')) { const f = p.slice(25); if (method === 'PUT') { gh.files.set(f, Buffer.from(json.content, 'base64')); gh.head = 'c' + gh.commits.push(json.message); return { status: 201, body: { content: { sha: sha(gh.files.get(f), 'sha1') } } }; } return gh.files.has(f) ? /raw/.test(headers.accept) ? { body: gh.files.get(f) } : { body: { sha: sha(gh.files.get(f), 'sha1') } } : { status: 404, body: { message: 'Not Found' } }; }
  if (p.startsWith('/repos/me/notes/git/commits/')) return { body: { tree: { sha: 't0' } } };
  if (p === '/repos/me/notes/git/blobs') { const b = Buffer.from(json.content, 'base64'), id = sha(b, 'sha1'); gh.blobs.set(id, b); return { status: 201, body: { sha: id } }; }
  if (p.startsWith('/repos/me/notes/git/trees/')) return { body: { tree: [...gh.files.keys()].map((x) => ({ path: x })) } };
  if (p === '/repos/me/notes/git/trees') { for (const t of json.tree) if (t.sha) gh.files.set(t.path, gh.blobs.get(t.sha)); else gh.files.delete(t.path); return { status: 201, body: { sha: 't1' } }; }
  if (p === '/repos/me/notes/git/commits') { gh.commits.push(json.message); return { status: 201, body: { sha: 'c' + gh.commits.length } }; }
  if (p === '/repos/me/notes/git/refs/heads/main') { gh.head = json.sha; return { body: {} }; }
  if (p === '/repos/me/notes/issues') return method === 'POST' ? { status: 201, body: { number: 7, html_url: 'https://github.com/me/notes/issues/7', title: json.title } } : { body: [{ number: 3, title: '修圖示', state: 'open', html_url: 'https://github.com/me/notes/issues/3', user: { login: 'a' }, labels: [{ name: 'bug' }], updated_at: '2026-05-01T00:00:00Z' }, { number: 4, title: '這是 PR', pull_request: {}, updated_at: '2026-05-01T00:00:00Z' }] };
  if (p === '/repos/me/busy/issues') return { status: 403, headers: { 'Retry-After': '30' }, body: { message: 'You have exceeded a secondary rate limit' } };
  return { status: 404, body: { message: 'Not Found' } };
});
const undo = reroute(web.url, ['api.github.com', 'googleapis.com', 'oauth2.googleapis.com']);
after(async () => { undo(); await Promise.all([s3.close(), web.close()]); });

test('GitHub：備份很多檔只留一個 commit；全新的儲存庫也行；要刪的一起刪', async () => {
  const c = await addConnection('github', { config: { repo: 'https://github.com/me/notes.git' }, secrets: { token: 'ghp_test_0123456789' }, allow: ['read', 'create', 'update', 'delete'] }), f = filesOf(c.id); assert.equal(c.status.who, 'xiaoming'); assert.equal(c.config.repo, 'me/notes');
  await f.putMany([{ path: '筆記/一.md', data: '一' }, { path: '筆記/二.md', data: '二' }, { path: '圖.png', data: new Uint8Array([1, 2, 3]) }], { message: '第一次備份' }); assert.equal(gh.files.get('筆記/二.md').toString(), '二'); assert.equal(gh.commits.length, 2);
  const before = gh.commits.length, r = await f.putMany([{ path: '筆記/一.md', data: '一（改）' }, { path: '三.md', data: '三' }], { remove: ['圖.png', '沒有這個.md'] }); assert.equal(gh.commits.length, before + 1); assert.equal(r.count, 2); assert.ok(!gh.files.has('圖.png')); assert.equal(await f.get('筆記/一.md', { as: 'text' }), '一（改）');
});
test('GitHub：issue 不會混進 PR；建立 issue；次數限制和沒有權限說的不一樣', async () => {
  const { connections } = await import('../../chizu/connect/index.mjs'), [c] = connections.value.filter((x) => x.service === 'github'), l = await runAction(c.id, 'list_issues', {}); assert.equal(l.count, 1); assert.match(l.text, /#3 修圖示/);
  assert.equal((await runAction(c.id, 'create_issue', { title: '新的', body: '內容', labels: ['bug'] })).number, 7); assert.equal((await runAction(c.id, 'list_issues', { repo: 'me/busy' }).catch((e) => e)).code, 'rate');
});

// ── Google 雲端硬碟 ──
const items = []; let n = 0;
function drive({ method, path, query, headers, json }) {
  if (headers.authorization !== 'Bearer ya29.good') return { status: 401, body: { error: { message: 'Invalid Credentials' } } };
  if (path === '/drive/v3/about') return { body: { user: { emailAddress: 'ming@example.com' }, storageQuota: { limit: '16106127360', usage: '1106127360' } } };
  if (path === '/drive/v3/files' && method === 'GET') { const name = /name='((?:[^'\\]|\\.)*)'/.exec(query.q)?.[1]?.replace(/\\(.)/g, '$1'), dir = /'([^']*)' in parents/.exec(query.q)[1], isDir = /mimeType='/.test(query.q), notDir = /mimeType!='/.test(query.q); return { body: { files: items.filter((i) => i.parents[0] === dir && (!name || i.name === name) && (!isDir || /folder/.test(i.mimeType)) && (!notDir || !/folder/.test(i.mimeType))) } }; }
  if (path === '/drive/v3/files') { const i = { id: 'f' + ++n, ...json }; items.push(i); return { body: { id: i.id } }; }
  const up = web.last(); if (path.startsWith('/upload/')) { const edge = /boundary=(.+)$/.exec(headers['content-type'])[1], [, meta, body] = up.text.split('--' + edge), i = { id: 'f' + ++n, mimeType: 'text/markdown', ...JSON.parse(meta.split('\r\n\r\n')[1]), data: body.split('\r\n\r\n').slice(1).join('\r\n\r\n').replace(/\r\n$/, '') }; items.push(i); return { body: { id: i.id, md5Checksum: md5(i.data) } }; }
  const i = items.find((x) => path.endsWith('/' + x.id)); if (!i) return { status: 404, body: {} }; if (method === 'DELETE') { items.splice(items.indexOf(i), 1); return { status: 204 }; } return { body: i.data };
}
test('Google 雲端硬碟：自動建立資料夾、同一個資料夾不會重複建、名稱有引號也行、權杖過期說得清楚', async () => {
  const c = await addConnection('gdrive', { config: { clientId: 'x.apps.googleusercontent.com', expiresAt: new Date(Date.now() + 3600000).toISOString() }, secrets: { access: 'ya29.good', refresh: '' }, allow: ['read', 'update', 'delete'] }), f = filesOf(c.id);
  await f.put("日記/It's 五月.md", '你好'); await f.put('日記/六月.md', '哈囉'); assert.equal(await f.get("日記/It's 五月.md", { as: 'text' }), '你好'); assert.equal(items.filter((i) => i.name === '日記').length, 1); assert.deepEqual((await f.list('日記')).map((x) => x.name).sort(), ["It's 五月.md", '六月.md'].sort());
  const { updateConnection } = await import('../../chizu/connect/index.mjs'); await updateConnection(c.id, { secrets: { access: 'ya29.old' } }); const r = await testConnection(c.id); assert.equal(r.error.code, 'expired'); assert.match(r.error.steps[0], /重新授權/);
});
