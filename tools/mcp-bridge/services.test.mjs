// node tools/mcp-bridge/services.test.mjs — 只測 services.mjs 怎麼整理命令列，不啟動任何程式
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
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

// ---------- 微信 ----------
p = plan(['wechat-ilink', '--token', 't'], {});
assert.deepEqual(p.errors, []);
assert.equal(p.list[0].url, 'http://localhost:8793/mcp');
assert.deepEqual(p.list[0].args.slice(p.list[0].args.indexOf('--') + 1), ['bunx', 'mcp-wechat-server']);
p = plan(['wechat-ilink', '--token', 't'], { WARMTH_WECHAT_CMD: 'bun run /x/src/index.ts' });
assert.deepEqual(p.list[0].args.slice(p.list[0].args.indexOf('--') + 1), ['bun', 'run', '/x/src/index.ts'], '啟動指令可以換');

mkdirSync(join(dir, 'src'), { recursive: true });
writeFileSync(join(dir, 'src', 'mcp_server.py'), '');
p = plan(['wechat-win', '--token', 't'], { WARMTH_WECHAT_DIR: dir }, 'linux');
assert.ok(p.errors[0].includes('Windows'), '不是 Windows 要說');
p = plan(['wechat-win', '--token', 't'], { WARMTH_WECHAT_DIR: dir, WARMTH_PYTHON: 'py' }, 'win32');
assert.deepEqual(p.errors, []);
assert.deepEqual(p.list[0].args.slice(-2), ['py', join(dir, 'src', 'mcp_server.py')]);
assert.ok(p.list[0].warn.includes('亂碼'));

p = plan(['wechat-pyw', '--token', 't'], {}, 'win32');
assert.ok(p.errors[0].includes('WARMTH_WECHAT_HISTORY'), '聊天記錄存哪裡要你自己選');
p = plan(['wechat-pyw', '--token', 't'], { WARMTH_WECHAT_HISTORY: dir, WARMTH_PYTHON: 'py' }, 'win32');
assert.deepEqual(p.errors, []);
assert.deepEqual(p.list[0].args.slice(-3), ['-m', 'mcp_server_wechat', '--folder-path=' + dir]);

// ---------- QQ ----------
mkdirSync(join(dir, 'src', 'qq_agent_mcp'), { recursive: true });
writeFileSync(join(dir, 'src', 'qq_agent_mcp', '__main__.py'), '');
p = plan(['qq', '--token', 't'], { WARMTH_QQ_DIR: dir });
assert.ok(p.errors[0].includes('WARMTH_QQ'), '沒設 QQ 號不啟動');
p = plan(['qq', '--token', 't'], { WARMTH_QQ_DIR: dir, QQ_OVERRIDE: '10001' });
assert.ok(p.errors.length && !p.list.length, '只有 QQ_OVERRIDE 也不算：一定要 WARMTH_QQ');
p = plan(['qq', '--token', 't'], { WARMTH_QQ_DIR: dir, WARMTH_QQ: 'abc' });
assert.ok(p.errors[0].includes('WARMTH_QQ'), 'QQ 號要是數字');
p = plan(['qq', '--token', 't'], { WARMTH_QQ_DIR: dir, WARMTH_QQ: ' 10001 ' });
assert.deepEqual(p.errors, []);
assert.equal(p.list[0].url, 'http://localhost:8796/mcp');
assert.deepEqual(p.list[0].env, { QQ_OVERRIDE: '10001' }, '以 QQ_OVERRIDE 傳給它');
assert.deepEqual(p.list[0].args.slice(-3), ['python3', '-m', 'qq_agent_mcp']);
assert.ok(!p.list[0].args.includes('--qq'), '--qq 沒有作用，不帶');
assert.equal(p.list[0].cwd, dir);
mkdirSync(join(dir, '.venv', 'bin'), { recursive: true });
writeFileSync(join(dir, '.venv', 'bin', 'python'), '');
p = plan(['qq', '--token', 't'], { WARMTH_QQ_DIR: dir, WARMTH_QQ: '10001' });
assert.equal(p.list[0].args.at(-3), join(dir, '.venv', 'bin', 'python'), '有 .venv 就用它的 python');
p = plan(['qq', '--token', 't'], { WARMTH_QQ_DIR: dir, WARMTH_QQ: '10001', WARMTH_PYTHON: '/py' });
assert.equal(p.list[0].args.at(-3), '/py', 'WARMTH_PYTHON 優先');

// 每台的埠都不一樣
const ports = Object.values(SERVICES).map((s) => s.port);
assert.equal(new Set(ports).size, ports.length);

console.log('services.mjs：全部通過');
