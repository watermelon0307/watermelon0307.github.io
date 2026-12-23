// 第三方連接：WebDAV（備份與同步最常用）。假伺服器真的存檔案，照協定回 207、ETag、409、412
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { fake } from './connect-fake.mjs';
import { addConnection, filesOf, runAction, testConnection, updateConnection, dropConnection } from '../../chizu/connect/index.mjs';

const nodes = new Map([['/dav', null]]), tag = (b) => createHash('md5').update(b).digest('hex'), esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const parent = (p) => p.slice(0, p.lastIndexOf('/')), BASIC = 'Basic ' + Buffer.from('小明:app-密碼').toString('base64');
const prop = (p) => { const b = nodes.get(p), href = p.split('/').map(encodeURIComponent).join('/'); return `<D:response><D:href>${href}${b ? '' : '/'}</D:href><D:propstat><D:prop>${b ? `<D:resourcetype/><D:getcontentlength>${b.length}</D:getcontentlength><D:getetag>"${tag(b)}"</D:getetag><D:getlastmodified>Fri, 01 May 2026 08:00:00 GMT</D:getlastmodified>` : '<D:resourcetype><D:collection/></D:resourcetype><D:quota-available-bytes>5000000000</D:quota-available-bytes>'}<D:displayname>${esc(p.split('/').pop())}</D:displayname></D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response>`; };
const s = await fake(({ method, path, headers, body }) => {
  if (headers.authorization !== BASIC) return { status: 401, headers: { 'WWW-Authenticate': 'Basic realm="dav"' } };
  const p = path.replace(/\/$/, ''), has = nodes.has(p), b = nodes.get(p);
  if (!p.startsWith('/dav')) return { status: 404 };
  if (method === 'PROPFIND') { if (!has) return { status: 404 }; const list = [p, ...(headers.depth === '1' && !b ? [...nodes.keys()].filter((k) => parent(k) === p) : [])]; return { status: 207, headers: { 'Content-Type': 'application/xml; charset=utf-8' }, body: `<?xml version="1.0"?><D:multistatus xmlns:D="DAV:">${list.map(prop).join('')}</D:multistatus>` }; }
  if (method === 'MKCOL') { if (has) return { status: 405 }; if (!nodes.has(parent(p))) return { status: 409 }; nodes.set(p, null); return { status: 201 }; }
  if (method === 'PUT') { if (!nodes.has(parent(p))) return { status: 409 }; const m = headers['if-match']; if (m && (!has || m.replace(/"/g, '') !== tag(b))) return { status: 412 }; if (headers['if-none-match'] === '*' && has) return { status: 412 }; nodes.set(p, body); return { status: has ? 204 : 201, headers: { ETag: `"${tag(body)}"` } }; }
  if (method === 'GET') return has && b ? { headers: { ETag: `"${tag(b)}"`, 'Content-Type': 'application/octet-stream' }, body: b } : { status: 404 };
  if (method === 'DELETE') { if (!has) return { status: 404 }; for (const k of [...nodes.keys()]) if (k === p || k.startsWith(p + '/')) nodes.delete(k); return { status: 204 }; }
  return { status: 405 };
});
after(() => s.close());
const config = { kind: 'other', url: s.url + '/dav', user: '小明', folder: '芝芝/備份' };
const c = await addConnection('webdav', { config, secrets: { password: 'app-密碼' }, allow: ['read', 'update', 'delete'] }), files = filesOf(c.id);

test('連接時先測過：知道是誰、還有多少空間；也真的寫得進去', () => { assert.equal(c.status.ok, true); assert.equal(c.status.who, '小明'); assert.match(c.status.note, /5\.0 GB/); assert.match(c.status.note, /可以讀寫/); assert.ok(![...nodes.keys()].some((k) => /check/.test(k)), '測試用的檔案要刪掉'); });
test('中文檔名與多層資料夾：缺的資料夾自動建立，讀回來一模一樣', async () => {
  const text = '# 讀書計畫 😀\n\n- [ ] 第三章 100% #1 & <重點>'; const r = await files.put('日記/2026 年/五月 #1 100%.md', text);
  assert.equal(r.path, '日記/2026 年/五月 #1 100%.md'); assert.ok(r.etag); assert.equal(await files.get(r.path, { as: 'text' }), text);
  assert.ok(nodes.has('/dav/芝芝/備份/日記/2026 年/五月 #1 100%.md'));
  const [dir] = await files.list(''); assert.deepEqual([dir.name, dir.dir, dir.path], ['日記', true, '日記']);
  const [f] = await files.list('日記/2026 年'); assert.equal(f.name, '五月 #1 100%.md'); assert.equal(f.size, Buffer.byteLength(text)); assert.equal(f.etag, r.etag); assert.match(f.at, /^2026-05-01T08:00:00/);
});
test('別的裝置改過：帶著舊的 ETag 不會蓋掉，不覆寫也不會蓋掉', async () => {
  const one = await files.put('同步.json', '{"v":1}'), two = await files.put('同步.json', '{"v":2}', { ifMatch: one.etag });
  const e = await files.put('同步.json', '{"v":3}', { ifMatch: one.etag }).catch((x) => x); assert.equal(e.code, 'conflict'); assert.ok(e.message);
  assert.equal((await files.put('同步.json', 'x', { overwrite: false }).catch((x) => x)).code, 'conflict'); assert.equal(await files.get('同步.json', { as: 'text' }), '{"v":2}'); assert.ok(two.etag);
});
test('大檔 20 MB、一次很多檔、刪除、找不到', async () => {
  const big = new Uint8Array(20 * 1024 * 1024).map((_, i) => i * 7), r = await files.put('大檔.bin', new Blob([big])), back = await files.get('大檔.bin', { as: 'bytes' });
  assert.equal(r.size, big.length); assert.equal(tag(back), tag(big));
  const seen = [], many = await files.putMany([{ path: 'a/1.md', data: '一' }, { path: 'a/2.md', data: '二' }], { remove: ['大檔.bin'], onProgress: (n) => seen.push(n) }); assert.equal(many.count, 2); assert.equal(seen.at(-1), 1);
  const e = await files.get('大檔.bin').catch((x) => x); assert.equal(e.code, 'notfound'); await files.remove('沒有這個.md');
});
test('流程裡的動作：列出、寫入、讀取', async () => {
  await runAction(c.id, 'write_file', { path: '流程/摘要.md', content: '今天三件事' }); assert.equal((await runAction(c.id, 'read_file', { path: '流程/摘要.md' })).text, '今天三件事');
  const l = await runAction(c.id, 'list_files', { path: '流程' }); assert.equal(l.count, 1); assert.match(l.text, /摘要\.md/);
});
test('密碼錯、位置錯、伺服器關著，說的不一樣', async () => {
  const wrong = (o, password = 'app-密碼') => addConnection('webdav', { config: { ...config, ...o }, secrets: { password } }).then(() => null, (e) => e);
  assert.equal((await wrong({}, '打錯了')).code, 'auth'); assert.ok(['notfound', 'url'].includes((await wrong({ url: s.url + '/沒有' })).code)); assert.equal((await wrong({ url: 'http://127.0.0.1:9/dav' })).code, 'unreachable');
});
test('密碼後來被撤銷：狀態變成要處理；換主機要重貼密碼；重貼同一台就恢復', async () => {
  await updateConnection(c.id, { secrets: { password: '舊的' } }); const r = await testConnection(c.id); assert.equal(r.ok, false); assert.equal(r.error.code, 'auth');
  const e = await updateConnection(c.id, { config: { url: 'http://localhost:1/dav' } }).catch((x) => x); assert.equal(e.code, 'setup'); assert.match(e.message, /換了主機/);
  await updateConnection(c.id, { secrets: { password: 'app-密碼' } }); assert.equal((await testConnection(c.id)).ok, true); await dropConnection(c.id);
});
