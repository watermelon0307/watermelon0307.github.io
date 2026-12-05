// node tools/mcp-bridge/services.test.mjs — 只測 services.mjs 怎麼整理命令列，不啟動任何程式
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { plan, SERVICES } from './services.mjs';

const dir = mkdtempSync(join(tmpdir(), 'wsvc-'));
writeFileSync(join(dir, 'server.py'), '');

let p = plan(['meituan'], {});
assert.ok(p.errors.some((e) => e.includes('WARMTH_MEITUAN_DIR')), '沒設資料夾要說');
assert.ok(p.errors.some((e) => e.includes('token')), '沒 token 要說');

p = plan(['meituan', '--token', 'abc'], { WARMTH_MEITUAN_DIR: dir });
assert.deepEqual(p.errors, []);
assert.equal(p.list[0].port, SERVICES.meituan.port);
assert.ok(p.list[0].args.includes('--token') && p.list[0].args.includes('abc'));
assert.ok(p.list[0].warn.includes('auth_meituan.json'), '還沒登入要提醒');

p = plan(['bili'], { WARMTH_BILI_DIR: dir, WARMTH_BRIDGE_TOKEN: 't', WARMTH_PYTHON: '/venv/bin/python' });
assert.deepEqual(p.errors, []);
assert.equal(p.list[0].url, 'http://localhost:8792/mcp');
assert.ok(p.list[0].args.includes('/venv/bin/python'));

p = plan(['nope', '--token', 'x'], {});
assert.ok(p.errors[0].includes('不認得'));

console.log('services.mjs：全部通過');
