// 測試用的伺服器自己：說的長度要等於送出去的內容；別人同時在改檔案、檔案一下子不見，也不能送出壞掉的回應或整個結束。
// 它壞掉時不會有哪一項明確變紅，只會讓別的測試「偶爾」載不到檔案，所以另外看著。純 Node。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve } from './serve.mjs';

const site = await serve(), dev = readFileSync(new URL('../../chizu/DEV.md', import.meta.url));
const dir = mkdtempSync(join(tmpdir(), 'chizu-serve-')), tmp = await serve(0, dir);
after(async () => { await site.close(); await tmp.close(); rmSync(dir, { recursive: true, force: true }); });
// 不經過 fetch：網址要原樣送出去（fetch 會先把 .. 和壞掉的 % 整理掉）
// 伺服器壞掉時常常是「不回」而不是回錯的：等 5 秒沒有回完就算失敗，不要整個檔案卡住
const raw = (base, path, headers = {}) => new Promise((ok, no) => { const q = http.get(base + path, { headers, agent: false }, (r) => { const got = []; r.on('data', (d) => got.push(d)); r.on('end', () => ok({ status: r.statusCode, head: r.headers, body: Buffer.concat(got) })); r.on('error', no); }); q.on('error', no); q.setTimeout(5000, () => q.destroy(new Error('5 秒沒有回完：' + path))); });

test('整份：長度、內容、種類都對', { timeout: 20000 }, async () => {
  const r = await fetch(site.url + '/chizu/DEV.md'), body = Buffer.from(await r.arrayBuffer());
  assert.equal(r.status, 200); assert.equal(+r.headers.get('content-length'), dev.length); assert.equal(body.equals(dev), true); assert.match(r.headers.get('content-type'), /^text\/markdown/); assert.equal(r.headers.get('cache-control'), 'no-store');
  const page = await fetch(site.url + '/chizu/'); assert.equal(page.status, 200); assert.match(page.headers.get('content-type'), /^text\/html/); assert.equal(+page.headers.get('content-length'), Buffer.from(await page.arrayBuffer()).length);
});

test('只要一段（影音、PDF 會這樣要）：開頭、中間到底、最後幾個、超過結尾', { timeout: 20000 }, async () => {
  const part = async (range) => { const r = await raw(site.url, '/chizu/DEV.md', { range }); return [r.status, r.head['content-range'], +r.head['content-length'], r.body]; };
  let [status, says, n, body] = await part('bytes=0-99'); assert.deepEqual([status, says, n], [206, `bytes 0-99/${dev.length}`, 100]); assert.equal(body.equals(dev.subarray(0, 100)), true);
  [status, says, n, body] = await part('bytes=100-'); assert.deepEqual([status, says, n], [206, `bytes 100-${dev.length - 1}/${dev.length}`, dev.length - 100]); assert.equal(body.equals(dev.subarray(100)), true);
  [status, says, n, body] = await part('bytes=-50'); assert.deepEqual([status, says, n], [206, `bytes ${dev.length - 50}-${dev.length - 1}/${dev.length}`, 50]); assert.equal(body.equals(dev.subarray(dev.length - 50)), true);
  [status, says, n, body] = await part(`bytes=10-${dev.length + 999}`); assert.deepEqual([status, n], [206, dev.length - 10], '結尾超過就給到最後'); assert.equal(body.length, n);
  [status, says, n, body] = await part(`bytes=${dev.length + 5}-`); assert.deepEqual([status, says, n, body.length], [416, `bytes */${dev.length}`, 0, 0], '從結尾之後開始：沒有這一段');
});

test('找不到、資料夾、壞掉的網址、想跑到外面：各自回該回的，伺服器都還在', { timeout: 20000 }, async () => {
  assert.equal((await raw(site.url, '/chizu/no-such-file.mjs')).status, 404);
  const d = await raw(site.url, '/chizu'); assert.deepEqual([d.status, d.head.location], [301, '/chizu/']);
  assert.equal((await raw(site.url, '/chizu/%E0%A4%A')).status, 400, '解不開的 % 不能讓伺服器當掉');
  mkdirSync(join(dir, '中文 資料夾')); assert.deepEqual([(await raw(tmp.url, '/' + encodeURIComponent('中文 資料夾'))).status, (await raw(tmp.url, '/' + encodeURIComponent('中文 資料夾'))).head.location], [301, encodeURI('/中文 資料夾') + '/']);
  writeFileSync(join(dir, 'in.txt'), '裡面'); writeFileSync(join(dir, '..', 'chizu-serve-outside.txt'), '外面');
  try { assert.equal((await raw(tmp.url, '/in.txt')).body.toString(), '裡面'); for (const p of ['/../chizu-serve-outside.txt', '/..%2fchizu-serve-outside.txt', '/%2e%2e/chizu-serve-outside.txt']) assert.equal((await raw(tmp.url, p)).status, 404, p); } finally { rmSync(join(dir, '..', 'chizu-serve-outside.txt'), { force: true }); }
  writeFileSync(join(dir, 'empty.txt'), ''); const e = await raw(tmp.url, '/empty.txt'); assert.deepEqual([e.status, +e.head['content-length'], e.body.length], [200, 0, 0], '真的是空的檔案照樣給');
  assert.equal((await fetch(site.url + '/chizu/DEV.md')).status, 200);
});

test('別的程式一直在改同一個檔案（變長、變短、刪掉再寫）：每個回應說的長度都等於收到的，伺服器沒有結束', { timeout: 30000 }, async () => {
  const file = join(dir, 'busy.txt'); writeFileSync(file, 'a'.repeat(300));
  const writer = spawn(process.execPath, ['-e', 'const fs = require("fs"), f = process.argv[1], end = Date.now() + 1500; for (let i = 1; Date.now() < end; i++) { if (i % 5 === 0) { try { fs.unlinkSync(f); } catch {} } fs.writeFileSync(f, (i % 2 ? "a" : "b").repeat(i % 2 ? 200000 : 300)); }', file], { stdio: 'ignore' });
  const over = new Promise((ok) => writer.on('close', ok)); let busy = true; over.then(() => { busy = false; });
  const seen = { 200: 0, 404: 0 }, wrong = [];
  while (busy) {
    try { const r = await raw(tmp.url, '/busy.txt'); seen[r.status] = (seen[r.status] || 0) + 1; if (r.status === 200 && +r.head['content-length'] !== r.body.length) wrong.push(`說 ${r.head['content-length']}，收到 ${r.body.length}`); if (![200, 404].includes(r.status)) wrong.push('狀態 ' + r.status); }
    catch (e) { wrong.push(e.code || e.message); }
  }
  await over; assert.deepEqual(wrong.slice(0, 5), [], `${wrong.length} 個回應不對`); assert.ok(seen[200] > 20, `要到 ${seen[200]} 次`);
  const last = await raw(tmp.url, '/busy.txt'); assert.equal(last.status, 200); assert.equal(last.body.equals(readFileSync(file)), true, '改完之後拿到的是最後那一份');
});
