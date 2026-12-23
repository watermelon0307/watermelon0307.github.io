// 外掛的說明書、權限、第一方目錄：純資料，不開瀏覽器
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
const R = new URL('../../chizu/', import.meta.url), at = (p) => new URL(p, R);
const { readManifest, cmpVersion, fits } = await import(at('ext/manifest.mjs')), P = await import(at('ext/perms.mjs')), { kindsIn } = await import(at('ext/kinds.mjs')), { readPack } = await import(at('ext/pack.mjs')), { PACKS } = await import(at('ext/packs/index.mjs'));
const base = { id: 'a-b', name: '測試', version: '1.0.0', widgets: [{ id: 'w', name: 'W' }] };

test('說明書：寫錯的地方用白話說是哪一欄', () => {
  assert.equal(readManifest(base).ok, true);
  const { ok, errors } = readManifest({ id: '壞 id', version: '1', permissions: ['root', 'net:localhost', 'read:health'], widgets: [{ id: 'X', name: '' }] }); assert.equal(ok, false); const all = errors.join('\n');
  for (const s of ['id 要用小寫英文', '缺少 name', 'version 要像 1.0.0', '沒有「root」', '沒有「net:localhost」', '沒有「read:health」']) assert.ok(all.includes(s), s);
  assert.equal(readManifest({ ...base, permissions: ['net:@url'] }).ok, false, '沒有對應的設定欄位'); assert.equal(readManifest('x').ok, false); assert.equal(readManifest({ ...base, widgets: undefined }).ok, false, '什麼都沒提供');
});
test('版本：比大小、相容範圍、看不懂的寫法', () => {
  assert.ok(cmpVersion('1.10.0', '1.9.9') > 0); assert.ok(cmpVersion('1.0.0-beta', '1.0.0') < 0); assert.equal(fits('>=1.0.0', '1.2.0'), true); assert.equal(fits('^1.2.0', '2.0.0'), false); assert.equal(fits('1.0.0 - 1.9.9', '1.5.0'), true); assert.equal(fits('隨便', '1.0.0'), null);
});
test('權限：沒寫的不行、刪除不能一直允許、更新時多要的用預設', () => {
  const m = readManifest({ ...base, permissions: ['read:note', 'delete:note', 'update:task', 'tool:create_task', 'net:a.example.com'] }).manifest;
  assert.equal(P.stateOf(m, {}, 'read:note'), 'on'); assert.equal(P.stateOf(m, {}, 'read:task'), 'none'); assert.equal(P.stateOf(m, { 'delete:note': 'on' }, 'delete:note'), 'ask', '檔案或同步寫成 on 也只會先問'); assert.equal(P.stateOf(m, { 'update:task': 'on' }, 'update:task'), 'on'); assert.equal(P.stateOf(m, { 'read:note': 'off' }, 'read:note'), 'off');
  const next = readManifest({ ...base, permissions: ['read:note', 'net:a.example.com', 'net:b.example.com'] }).manifest; assert.deepEqual(P.addedPerms(m, next).map((p) => p.id), ['net:b.example.com']); assert.deepEqual(P.carryGrants({ 'read:note': 'off', 'delete:note': 'ask' }, next), { 'read:note': 'off', 'net:a.example.com': 'on', 'net:b.example.com': 'on' });
});
test('第一方目錄和每個外掛自己的說明書一樣，權限都有寫為什麼', async () => {
  const files = readdirSync(at('ext/packs/')).filter((f) => f !== 'index.mjs'); assert.deepEqual([...files].sort(), PACKS.map((p) => p.file).sort());
  for (const p of PACKS) { const { manifest: m, code } = await readPack(readFileSync(at('ext/packs/' + p.file))); assert.deepEqual({ id: m.id, name: m.name, version: m.version, icon: m.icon, desc: m.desc, kinds: kindsIn(m) }, { id: p.id, name: p.name, version: p.version, icon: p.icon, desc: p.desc, kinds: p.kinds }, p.id); for (const x of m.permissions) assert.ok(x.why, `${p.id} 的 ${x.id} 沒有寫為什麼`); if (code) new (Object.getPrototypeOf(async () => {}).constructor)('chizu', 'ui', 'console', code); }
  assert.ok(PACKS.filter((p) => p.file.endsWith('.js')).length >= 12, '至少 12 個有程式的');
});
