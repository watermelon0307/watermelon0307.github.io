#!/usr/bin/env node
/* GitHub 倉庫（os/github-api.js、os/github-files.mjs）：node tools/work-test/github.test.mjs。全部用假的 GitHub，不連外。 */
import assert from 'node:assert/strict';
import { createHash, webcrypto } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { fakeGitHub, SAMPLE, FULL, READ } from './fake-github.mjs';
globalThis.crypto ??= webcrypto;
const ROOT = resolve(fileURLToPath(new URL('../../', import.meta.url))), src = (p) => readFileSync(join(ROOT, p), 'utf8');
const tmp = mkdtempSync(join(tmpdir(), 'gh-')); for (const f of ['github-api.js', 'github-files.mjs']) writeFileSync(join(tmp, f), src('os/' + f)); writeFileSync(join(tmp, 'package.json'), '{"type":"module"}');
const A = await import(pathToFileURL(join(tmp, 'github-api.js'))), F = await import(pathToFileURL(join(tmp, 'github-files.mjs')));
process.on('exit', () => rmSync(tmp, { recursive: true, force: true }));
const ok = (t) => console.log('✓ ' + t), code = (c) => (e) => { assert.equal(e.code || e.message, c, String(e.stack)); assert.ok(!String(e.message + JSON.stringify(e)).includes(FULL)); return true; };

// ---------- 名稱、內容、金鑰 ----------
assert.equal(A.parseRepo('https://github.com/demo-user/walk-map.git'), 'demo-user/walk-map');
assert.equal(A.parseRepo('github.com/demo-user/walk-map/tree/main/src?x=1'), 'demo-user/walk-map');
assert.equal(A.parseRepo(' demo-user/walk-map '), 'demo-user/walk-map');
for (const bad of ['', 'x', 'a/b/c', '../..', 'a/..', '-a/b', 'a b/c', 'https://evil.example/a/b', 'a/b?x', 'a@evil.example/b']) assert.equal(A.parseRepo(bad), '', bad);
for (const good of ['main', 'fix/one', 'v1.2', 'warmth-20261223-1530']) assert.ok(A.goodBranch(good), good);
for (const bad of ['', '-x', 'a..b', 'a//b', 'a/', 'a.lock', 'a b', 'a~1', 'a/.b', '中文', 'x'.repeat(200)]) assert.ok(!A.goodBranch(bad), bad);
assert.equal(await A.blobSha('你好\n'), createHash('sha1').update('blob 7\0你好\n').digest('hex'));
assert.equal(A.toText(Uint8Array.of(0xff, 0xfe, 0)), null); assert.equal(A.toText(new TextEncoder().encode('\ufeffa')), '\ufeffa');
assert.ok(A.isCrlf('a\r\nb\r\n')); assert.ok(!A.isCrlf('a\r\nb\n')); assert.equal(A.withEol('a\nb\r\n', true), 'a\r\nb\r\n');
const hit = (t, b) => A.leaks(t, b).map((l) => l.line).join();
assert.equal(hit('a\nkey = ' + FULL), '2'); assert.equal(hit('-----BEGIN RSA PRIVATE KEY-----'), '1'); assert.equal(hit('x\n\nurl=postgres://me:Secret123@db.example/x'), '3');
assert.equal(hit('const api_key = "Zk39fjQ02nfLa81x"'), '1'); assert.equal(hit('"password": "hunter2hunter2"'), '1'); assert.equal(hit('AKIAABCDEFGHIJKLMNOP'), '1');
for (const fine of ['const api_key = process.env.KEY', 'password: "your-password-1234"', 'api_key="${KEY1234567890}"', 'token count = 1234567890123', 'Authorization: Bearer <token>', 'task-runner-for-everything-in-the-repo']) assert.equal(hit(fine), '', fine);
assert.equal(hit('old ' + FULL + '\nnew', 'old ' + FULL), '', '原本就在 GitHub 上的不算這次外洩');
assert.deepEqual(['.env', '.env.local', 'a/id_rsa', 'x.pem', '.npmrc', '.env.example', 'keys.js'].map(A.secretFile), [true, true, true, true, true, false, false]);
ok('倉庫名、分支名、檔案編號、換行與金鑰檢查');

// ---------- 連線 ----------
const g = fakeGitHub(); g.add('demo-user/walk-map', SAMPLE, { about: '散步地圖' }); g.add('demo-user/open', { 'a.txt': '一\n' }, { priv: false });
const c = A.connect({ token: FULL, fetch: g.fetch }), guest = A.connect({ fetch: g.fetch });
assert.equal((await c.me()).login, 'demo-user'); assert.equal((await c.repos()).repos.length, 2);
assert.equal((await guest.repo('demo-user/open')).private, false); await assert.rejects(guest.repo('demo-user/walk-map'), code('missing'));
assert.ok(g.log.filter((l) => l.path.includes('/open')).every((l) => !l.token));
assert.throws(() => A.connect({ token: 'bad token\n' + FULL }), code('bad_token'));
await assert.rejects(A.connect({ token: 'github_pat_' + 'x'.repeat(40), fetch: g.fetch }).me(), code('token'));
await assert.rejects(c.repo('../user'), code('bad_repo')); await assert.rejects(c.head('demo-user/open', '../../x'), code('bad_branch')); await assert.rejects(c.blob('demo-user/open', '../x'), code('bad_reply'));
g.limited = true; await assert.rejects(guest.repo('demo-user/open'), (e) => code('rate')(e) && e.guest && e.reset > Date.now()); g.limited = false;
await assert.rejects(A.connect({ fetch: async () => { throw new TypeError('x'); } }).repo('demo-user/open'), code('network'));
const stop = new AbortController(); stop.abort(); await assert.rejects(A.connect({ fetch: g.fetch, signal: stop.signal }).repo('demo-user/open'), code('stopped'));
ok('只連 api.github.com；沒 Token 能看公開倉庫；過期、限流、連不上各有說法，錯誤不含 Token');

// ---------- 假的虛擬檔案（和 yw-files.js 同樣的錯誤代碼） ----------
function drive() {
  const rows = new Map(); let now = 1;
  const bad = (error, status = 400) => { throw Object.assign(new Error(error), { status, data: { error } }); };
  const alive = (id) => { for (let r = rows.get(id), n = 0; id; id = r.parent, r = rows.get(id)) if (!r || r.gone || n++ > 20) return false; return true; };
  const api = async (path, { body } = {}) => {
    const u = new URL(path, 'http://x'), id = u.pathname.split('/')[4];
    if (body) {
      if (body.op === 'create') {
        if (body.title.length > 100) bad('bad_filename'); if (body.text.length > 131072) bad('too_large');
        if ([...rows.values()].some((r) => !r.gone && r.parent === body.parent && r.title.toLowerCase() === body.title.toLowerCase())) bad('name_conflict', 409);
        if (api.full) bad('out_of_space', 409);
        const row = { id: body.id, parent: body.parent, kind: body.kind, title: body.title, body: body.text, rev: 1, updated: now++, edits: {}, old: [] }; rows.set(row.id, row); return { ...row };
      }
      const row = rows.get(body.id); if (row.rev !== body.rev) bad('file_changed', 409); row.old.push(row.body); row.body = body.text; row.rev++; return { ...row };
    }
    if (id) return alive(id) ? { ...rows.get(id) } : bad('missing_file', 404);
    const all = [...rows.values()].filter((r) => alive(r.id)), at = +u.searchParams.get('cursor') || 0;
    if (u.searchParams.has('folders')) return { items: all.filter((r) => r.kind === 'folder'), next: null };
    const mine = all.filter((r) => r.parent === u.searchParams.get('parent')); return { items: mine.slice(at, at + 3), next: mine.length > at + 3 ? at + 3 : null };
  };
  const find = (p) => { let parent = '', row; for (const t of p.split('/')) { row = [...rows.values()].find((r) => !r.gone && r.parent === parent && r.title === t); if (!row) return null; parent = row.id; } return row; };
  return { api, rows, find, type(p, body, by) { const r = find(p); r.old.push(r.body); r.body = body; r.rev++; if (by) r.edits[r.rev] = by; } };
}
const mem = new Map(), store = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)) };
const rowsGone = (r) => { r.gone = true; };
let who = 'me'; const d = drive(), S = F.createSync({ api: d.api, store, owner: () => who, uuid: () => webcrypto.randomUUID() });
const R = 'demo-user/walk-map';

// ---------- 帶進來 ----------
let snap = await c.snapshot(R, 'main'), o = await S.bring({ client: c, snap, entries: snap.entries });
assert.equal(o.added, 6); assert.equal(o.stopped, '');
assert.deepEqual(Object.fromEntries(o.skipped.map((s) => [s.path, s.why])), { 'logo.png': 'binary', 'big.txt': 'large' });
assert.equal(d.find('GH·walk-map/src/lib/route.js').body, SAMPLE['src/lib/route.js']); assert.equal(d.find('GH·walk-map/win.txt').body, SAMPLE['win.txt']);
const linkText = mem.get(F.LINKS); assert.ok(!linkText.includes(FULL) && !linkText.includes('散步地圖') && !linkText.includes('console.log'));
o = await S.bring({ client: c, snap, entries: snap.entries }); assert.deepEqual([o.added, o.updated, o.same], [0, 0, 6]);
let link = S.links()[0]; assert.equal((await S.changes(link)).items.length, 0);
ok('勾選的檔案帶進「GH·倉庫名」，照原本的資料夾；圖片和太大的列在跳過；重按不會重複');

// ---------- 改動 ----------
d.type('GH·walk-map/win.txt', '第一行\n第二行\n第三行\n'); assert.equal((await S.changes(link)).items.length, 0, '編輯框只換了換行符號，不算改動');
d.type('GH·walk-map/win.txt', '第一行\n第二行改了\n第三行\n'); d.type('GH·walk-map/src/app.js', SAMPLE['src/app.js'].replace('出門', '回家'), 'ta');
await d.api('/api/core/files', { body: { op: 'create', kind: 'text', id: webcrypto.randomUUID(), parent: d.find('GH·walk-map/src').id, title: 'new.js', text: 'export {};\n' } });
let v = await S.review({ client: c, link });
assert.deepEqual(v.ready.map((i) => [i.path, i.fresh, i.ai]), [['src/app.js', false, true], ['src/new.js', true, false], ['win.txt', false, false]]);
assert.equal(v.ready[2].text, '第一行\r\n第二行改了\r\n第三行\r\n'); assert.equal(v.ready[2].before, SAMPLE['win.txt']); assert.equal(v.clash.length, 0); assert.equal(v.moved, false);
ok('本機算得出改動與新檔案，TA 改的有標；原本的換行保留');

// 改名：內容照樣推回原本的路徑，並說出來；搬出資料夾的不再推，重新帶入會另外帶一份
{
  const app = d.find('GH·walk-map/src/app.js'), route = d.find('GH·walk-map/src/lib/route.js'), home = route.parent;
  app.title = 'main.js'; route.parent = ''; d.type('route.js', '搬走之後寫的私事\n');
  const x = await S.changes(link); assert.deepEqual([x.renamed, x.gone], [1, 1]); assert.deepEqual(x.items.map((i) => i.path), ['src/app.js', 'src/new.js', 'win.txt']);
  assert.ok(!JSON.stringify(x.items).includes('私事'), '搬出資料夾的內容不會被推');
  o = await S.bring({ client: c, snap, entries: snap.entries.filter((e) => e.path === 'src/lib/route.js') }); assert.equal(o.added, 1);
  assert.equal(route.body, '搬走之後寫的私事\n'); assert.equal(d.find('GH·walk-map/src/lib/route.js').body, SAMPLE['src/lib/route.js']);
  app.title = 'app.js'; rowsGone(route); link = S.links()[0]; assert.ok(home); v = await S.review({ client: c, link }); assert.deepEqual([v.renamed, v.gone, v.ready.length], [0, 0, 3]);
}
ok('改名的照推回原路徑；搬走的不推，也不會被蓋掉');

// ---------- 推送 ----------
const send = (x = {}) => c.push({ repo: R, branch: 'main', review: v.snap, target: 'warmth-1', files: v.ready, message: '改文字', confirmed: true, ...x });
const writes = () => g.log.filter((l) => l.method !== 'GET').length; let n = writes(), main = g.refs(R).main;
await assert.rejects(send({ confirmed: undefined }), code('confirm')); await assert.rejects(send({ message: ' ' }), code('bad_push')); await assert.rejects(send({ files: [] }), code('bad_push')); await assert.rejects(send({ target: 'a b' }), code('bad_branch'));
await assert.rejects(send({ files: [{ ...v.ready[0], text: 'k="' + FULL + '"' }] }), code('leak')); await assert.rejects(send({ message: '用 ' + FULL }), code('leak'));
await assert.rejects(send({ files: [{ ...v.ready[1], path: '.env' }] }), code('leak'));
await assert.rejects(A.connect({ fetch: g.fetch }).push({ repo: R, branch: 'main', review: v.snap, target: 'x', files: v.ready, message: 'x', confirmed: true }), code('token'));
assert.equal(writes(), n, '擋下來的都沒有送出任何寫入');
await assert.rejects(A.connect({ token: READ, fetch: g.fetch }).push({ repo: R, branch: 'main', review: v.snap, target: 'warmth-1', files: v.ready, message: 'x', confirmed: true }), code('forbidden'));
let r = await send(); assert.equal(g.refs(R).main, main, '原本的分支沒動'); assert.equal(g.refs(R)['warmth-1'], r.commit);
assert.equal(g.text(R, 'warmth-1', 'win.txt'), '第一行\r\n第二行改了\r\n第三行\r\n'); assert.equal(g.text(R, 'warmth-1', 'src/new.js'), 'export {};\n'); assert.equal(g.files(R, 'warmth-1')['run.sh'].mode, '100755'); assert.ok(g.files(R, 'warmth-1')['logo.png'], '沒帶進來的檔案都還在');
assert.deepEqual(g.commit(r.commit).parents, [main]); assert.equal(r.compare, 'https://github.com/demo-user/walk-map/compare/main...warmth-1');
S.pushed(link, v.ready, r); link = S.links()[0]; assert.equal(link.branch, 'warmth-1'); assert.equal((await S.review({ client: c, link })).ready.length, 0);
await assert.rejects(send(), code('taken'));
ok('沒確認、沒說明、有金鑰、沒權限都不送；推到新分支，原本的分支、沒帶進來的檔案、執行權限都不變');

// 推到同一個分支；遠端動過就停；回覆掉了也不會誤判
d.type('GH·walk-map/run.sh', '#!/bin/sh\necho hello\n'); v = await S.review({ client: c, link });
const same = (x) => c.push({ repo: R, branch: 'warmth-1', review: v.snap, target: 'warmth-1', files: v.ready, message: '再改', confirmed: true, ...x });
g.edit(R, 'warmth-1', { 'README.md': '別人改的\n' }); n = writes(); await assert.rejects(same(), code('moved')); assert.equal(writes(), n);
v = await S.review({ client: c, link }); assert.equal(v.moved, true); assert.equal(v.ready.length, 1); assert.equal(v.clash.length, 0);
g.before = (m) => { if (m === 'PATCH') { g.before = null; g.edit(R, 'warmth-1', { 'README.md': '又改了\n' }); } }; await assert.rejects(same(), code('moved')); assert.equal(g.text(R, 'warmth-1', 'README.md'), '又改了\n');
v = await S.review({ client: c, link }); r = await same(); assert.equal(g.files(R, 'warmth-1')['run.sh'].mode, '100755'); assert.equal(g.text(R, 'warmth-1', 'README.md'), '又改了\n'); S.pushed(link, v.ready, r);
assert.ok(g.log.filter((l) => l.method === 'PATCH').every((l) => l.body.force === false)); assert.ok(!g.log.some((l) => ['DELETE', 'PUT'].includes(l.method)));
d.type('GH·walk-map/run.sh', '#!/bin/sh\necho 3\n'); v = await S.review({ client: c, link }); g.drop = 'ref'; r = await same({ target: 'warmth-2' }); assert.equal(g.refs(R)['warmth-2'], r.commit);
ok('遠端變了就停、什麼都不送；最後一刻被搶先也不強推；沒收到回覆會回頭核對');

// ---------- 衝突 ----------
d.type('GH·walk-map/README.md', '我改的\n'); link = S.links()[0]; g.edit(R, link.branch, { 'src/lib/route.js': null, 'src/other.js': '別人\n' }); d.type('GH·walk-map/src/lib/route.js', 'mine\n');
await d.api('/api/core/files', { body: { op: 'create', kind: 'text', id: webcrypto.randomUUID(), parent: d.find('GH·walk-map/src').id, title: 'other.js', text: '我也有\n' } });
v = await S.review({ client: c, link }); assert.deepEqual(v.clash.map((i) => [i.path, i.fresh, !!i.there]), [['README.md', false, true], ['src/lib/route.js', false, false], ['src/other.js', true, true]]);
assert.ok(!v.ready.some((i) => v.clash.some((x) => x.path === i.path)));
await S.takeRemote({ client: c, link, item: v.clash[0] }); assert.equal(d.find('GH·walk-map/README.md').body, '又改了\n'); assert.equal(d.find('GH·walk-map/README.md').old.at(-1), '我改的\n');
assert.equal(await S.fresh([{ doc: d.find('GH·walk-map/README.md').id, rev: 1 }]), false);
ok('兩邊都改過、遠端刪掉、同名新檔都不推；改用 GitHub 版本時，自己的內容留在版本紀錄');

// 大倉庫：清單不完整時不能把沒列出來的當成不存在
g.partial = true; snap = await c.snapshot(R, 'main'); assert.equal(snap.partial, true); assert.ok(!snap.entries.some((e) => e.path === 'src/lib/route.js'));
assert.ok((await c.lookup(snap, 'src/lib/route.js')).sha); assert.equal(await c.lookup(snap, 'src/lib/none.js'), null); g.partial = false;
// 再帶一次：改過的不蓋，沒改的更新
g.edit(R, 'main', { 'README.md': '新版\n', 'src/app.js': '新版 app\n' }); d.type('GH·walk-map/src/app.js', '我又改了\n'); snap = await c.snapshot(R, 'main');
o = await S.bring({ client: c, snap, entries: snap.entries.filter((e) => ['README.md', 'src/app.js'].includes(e.path)) }); assert.equal(o.updated, 1); assert.deepEqual(o.skipped, [{ path: 'src/app.js', why: 'edited' }]);
// 空間滿：停下來並說還剩幾個；同名資料夾不去碰
d.api.full = true; assert.equal((await S.bring({ client: c, snap: await c.snapshot('demo-user/open', 'main'), entries: (await c.snapshot('demo-user/open', 'main')).entries }).catch((e) => ({ stopped: e.message }))).stopped, 'out_of_space'); d.api.full = false;
await d.api('/api/core/files', { body: { op: 'create', kind: 'folder', id: webcrypto.randomUUID(), parent: '', title: 'GH·open', text: '' } });
snap = await c.snapshot('demo-user/open', 'main'); o = await S.bring({ client: c, snap, entries: snap.entries }); assert.equal(o.link.title, 'GH·open (demo-user)'); assert.equal(d.find('GH·open (demo-user)/a.txt').body, '一\n');
// 換帳號看不到別人的紀錄，也不會把它刪掉
who = 'other'; assert.equal(S.links().length, 0); S.forget(link.id); assert.throws(() => S.save(link), /profile_changed/); who = 'me'; assert.equal(S.links().length, 2);
ok('大倉庫逐層核對；重新帶入不蓋掉改過的；空間滿會停；帳號之間分開');

// ---------- 邊界：TA 與其他模組碰不到 ----------
const all = readdirSync(join(ROOT, 'os'), { recursive: true }).map(String).filter((f) => /\.(m?js|html)$/.test(f)).map((f) => f.replaceAll('\\', '/'));
assert.deepEqual(all.filter((f) => /github-(api\.js|files\.mjs)/.test(src('os/' + f)) && !/^github/.test(f)), [], '只有 GitHub 頁能載入連線模組');
assert.ok(!/github-api|warmth\.github|getSecret/.test(src('index.app.js') + src('warmth-os.js')));
assert.deepEqual(all.filter((f) => /getSecret|putSecret/.test(src('os/' + f))).sort(), ['github.mjs', 'mcp-vault.js']);
const page = src('os/github.mjs'), api = src('os/github-api.js');
assert.ok(!/window\.\w+\s*=/.test(api + page + src('os/github-files.mjs')), '不掛全域'); assert.match(page, /\['ask','ship'\]\.includes\(op\)&&!e\.isTrusted/);
assert.deepEqual([...new Set((api + page).match(/https?:\/\/[^\s'"`)]+/g).filter((u) => !/github\.com/.test(u)))], []); assert.ok(!/console\.|localStorage/.test(api)); assert.ok(!/force:\s*true|DELETE/.test(api));
for (const w of [src('warmth-os.js'), src('os/bridge.js')]) assert.match(w, /"Gifts","GitHub","Group"/);
ok('TA 的工具、工作流、主程式都載不到連線模組；沒有強推與刪除');
