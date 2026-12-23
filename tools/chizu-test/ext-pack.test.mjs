// 讀外掛檔：zip、json、js 三種，還有壞掉的、想亂跳資料夾的、太大的
import { test } from 'node:test';
import assert from 'node:assert/strict';
const R = new URL('../../chizu/', import.meta.url), { readPack, makeZip, badPath, hashOf, LIMITS } = await import(new URL('ext/pack.mjs', R)), { zip } = await import(new URL('fmt/zip.mjs', R)), { readCatalog, tidyURL } = await import(new URL('ext/catalog.mjs', R));
const M = { id: 'demo-pack', name: '示範', version: '1.0.0', main: 'src/main.js', widgets: [{ id: 'w', name: 'W' }], skills: [{ id: 's', name: '技能', file: 'skills/a.md' }] }, FILES = { 'src/main.js': "chizu.widget('w', () => ui.text('hi'))", 'skills/a.md': '# 內容\n做一件事' }, no = (p, re) => assert.rejects(p, (e) => { assert.equal(e.name, 'PackError'); assert.match(e.message, re); return true; });

test('打包成 zip 再讀回來一樣；技能的內容從旁邊的檔案讀進來', async () => {
  const bytes = await makeZip(M, FILES), p = await readPack(bytes); assert.equal(p.manifest.id, 'demo-pack'); assert.match(p.code, /ui\.text/); assert.match(p.manifest.skills[0].text, /做一件事/); assert.equal(p.hash, await hashOf(bytes)); assert.equal(p.size, bytes.length);
});
test('單一 json、單一 js 也可以', async () => {
  const j = await readPack(JSON.stringify({ ...M, files: FILES })); assert.match(j.code, /ui\.text/); const s = await readPack(`/* chizu ${JSON.stringify({ ...M, main: undefined, skills: undefined })} */\n${FILES['src/main.js']}`); assert.equal(s.manifest.name, '示範'); assert.match(s.code, /chizu\.widget/);
});
test('拒絕跳出資料夾的檔名', async () => {
  for (const n of ['../x.js', '/etc/passwd', 'a/../../b', 'C:\\x', 'a\\b', 'a\u202egpj.exe', '~/x']) assert.ok(badPath(n), n); assert.equal(badPath('src/main.js'), '');
  const evil = await zip({ 'manifest.json': JSON.stringify(M), 'xx/evil.js': '1' }), at = Buffer.from(evil); for (let i = 0; (i = at.indexOf('xx/evil.js', i)) >= 0; i++) at.write('../evil.js'.slice(0, 10), i); await no(readPack(new Uint8Array(at)), /不安全/);
  await no(readPack(JSON.stringify({ ...M, files: { ...FILES, '../a.js': '1' } })), /不安全/);
});
test('壞掉、太大、不是外掛的檔案都有白話訊息', async () => {
  await no(readPack(''), /空的/); await no(readPack('hello'), /不是芝芝的外掛/); await no(readPack('{ "id": '), /JSON 寫法有錯/); await no(readPack('/* 隨便 */ alert(1)'), /開頭沒有外掛的說明/); await no(readPack(new Uint8Array(LIMITS.pack + 1).fill(123)), /最多 5 MB/); await no(readPack(new Uint8Array([0x50, 0x4b, 3, 4, 1, 2])), /打不開/); await no(readPack(await zip({ 'a.txt': 'x' })), /沒有 manifest\.json/); await no(readPack(JSON.stringify({ ...M, files: {} })), /沒有這個檔案/);
  await assert.rejects(readPack(JSON.stringify({ chizu: 'template', templates: [] })), (e) => e.other === 'template');
});
test('外掛目錄：只收看得懂的，網址用目錄自己的位置接起來', () => {
  const c = readCatalog({ chizu: 'catalog', name: '小明的外掛', items: [{ id: 'a-b', name: 'A', version: '1.0.0', kinds: ['widget', '亂寫'], url: 'packs/a.zip' }, { id: '../x', name: 'B', url: 'x' }, { id: 'c-d', name: 'C', url: 'http://plain.example/x.zip' }] }, 'https://x.example/dir/catalog.json');
  assert.equal(c.items.length, 1); assert.equal(c.items[0].url, 'https://x.example/dir/packs/a.zip'); assert.deepEqual(c.items[0].kinds, ['widget']); assert.throws(() => readCatalog('<html>', 'https://x.example/'), /不是目錄檔/); assert.equal(tidyURL('https://github.com/a/b/blob/main/x.zip'), 'https://raw.githubusercontent.com/a/b/main/x.zip'); assert.throws(() => tidyURL('http://a.example/x'), /https/);
});
