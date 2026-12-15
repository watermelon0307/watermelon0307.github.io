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

p = plan(['wechat-pyw', '--token', 't'], { WARMTH_WECHAT_HISTORY: dir }, 'win32');
assert.equal(p.list[0].args.at(-4), 'python', 'Windows 預設用 python，不是 python3');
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

// ---------- 抖音、小紅書、God's Eye View ----------
const d2 = mkdtempSync(join(tmpdir(), 'wsvc2-'));
writeFileSync(join(d2, 'main.py'), '');
p = plan(['douyin', '--token', 't'], {});
assert.ok(p.errors[0].includes('WARMTH_DOUYIN_DIR'), '抖音沒設資料夾要說');
p = plan(['douyin', '--token', 't'], { WARMTH_DOUYIN_DIR: d2 });
assert.deepEqual(p.errors, []);
assert.equal(p.list[0].url, 'http://localhost:8797/mcp');
assert.deepEqual(p.list[0].args.slice(-2), ['python3', join(d2, 'main.py')]);
assert.ok(p.list[0].warn.includes('cookies.txt'), '還沒放 Cookie 要提醒');
assert.equal(p.list[0].cwd, d2, '在它自己的資料夾裡跑（from src.server import mcp）');
writeFileSync(join(d2, 'cookies.txt'), 'x');
p = plan(['douyin', '--token', 't'], { WARMTH_DOUYIN_DIR: d2 });
assert.equal(p.list[0].warn, '', '有 cookies.txt 就不提醒');
mkdirSync(join(d2, '.venv', 'bin'), { recursive: true });
writeFileSync(join(d2, '.venv', 'bin', 'python'), '');
p = plan(['douyin', 'douyin2', '--token', 't'], { WARMTH_DOUYIN_DIR: d2, WARMTH_DOUYIN2_DIR: d2 });
assert.deepEqual(p.errors, []);
assert.equal(p.list[0].args.at(-2), join(d2, '.venv', 'bin', 'python'), 'uv sync 建的 .venv 就用它的 python');
assert.equal(p.list[1].url, 'http://localhost:8798/mcp');
assert.equal(p.list[1].args[p.list[1].args.indexOf('--timeout') + 1], '600', '轉文字很慢：橋接器等 600 秒');
assert.ok(!p.list[0].args.includes('--timeout'), '沒設就用橋接器的預設');

const dx = mkdtempSync(join(tmpdir(), 'wsvc3-'));
writeFileSync(join(dx, 'server.py'), '');
p = plan(['xhs', '--token', 't'], { WARMTH_XHS_DIR: dx, WARMTH_PYTHON: '/py' });
assert.deepEqual(p.errors, []);
assert.equal(p.list[0].url, 'http://localhost:8799/mcp');
assert.deepEqual(p.list[0].args.slice(-2), ['/py', join(dx, 'server.py')]);
assert.ok(p.list[0].warn.includes('xhs_login'), '還沒登入要說怎麼登');
assert.equal(p.list[0].args[p.list[0].args.indexOf('--timeout') + 1], '180');
mkdirSync(join(dx, 'config'), { recursive: true });
writeFileSync(join(dx, 'config', 'cookies.json'), '{}');
assert.equal(plan(['xhs', '--token', 't'], { WARMTH_XHS_DIR: dx }).list[0].warn, '');

const dg = mkdtempSync(join(tmpdir(), 'wsvc4-'));
p = plan(['godseye', '--token', 't'], { WARMTH_GODSEYE_DIR: dg });
assert.ok(p.errors[0].includes('stdio.js'), '資料夾不對要說');
mkdirSync(join(dg, 'server', 'mcp'), { recursive: true });
writeFileSync(join(dg, 'server', 'mcp', 'stdio.js'), '');
p = plan(['godseye', '--token', 't'], { WARMTH_GODSEYE_DIR: dg });
assert.deepEqual(p.errors, []);
assert.equal(p.list[0].url, 'http://localhost:8800/mcp');
assert.deepEqual(p.list[0].args.slice(-3), [join(dg, 'server', 'mcp', 'stdio.js'), '--api-base', 'http://localhost:4173'], '用它的 stdio 入口，預設讀 :4173');
assert.equal(p.list[0].args.at(-4), process.execPath, '用跑橋接器的同一個 node');
p = plan(['godseye', '--token', 't'], { WARMTH_GODSEYE_DIR: dg, WARMTH_GODSEYE_API: 'http://localhost:5173' });
assert.equal(p.list[0].args.at(-1), 'http://localhost:5173');
p = plan(['godseye', '--token', 't'], { WARMTH_GODSEYE_DIR: dg, WARMTH_GODSEYE_API: 'file:///etc' });
assert.ok(p.errors[0].includes('WARMTH_GODSEYE_API'), '只收 http(s)');

// ---------- 微信桥（weixin-bridge-mcp，npm 裝在你選的資料夾） ----------
const dw = mkdtempSync(join(tmpdir(), 'wsvc5-'));
const nodata = mkdtempSync(join(tmpdir(), 'wsvc5d-'));   // 一個空的資料夾：當成還沒配對過的設定檔
p = plan(['weixin-bridge', '--token', 't'], {});
assert.ok(p.errors[0].includes('WARMTH_WXBRIDGE_DIR') && p.errors[0].includes('npm install weixin-bridge-mcp@0.2.9'), '沒設資料夾要說，而且說是 npm install 的資料夾');
p = plan(['weixin-bridge', '--token', 't'], { WARMTH_WXBRIDGE_DIR: dw });
assert.ok(p.errors[0].includes('server.mjs') && p.errors[0].includes('先在那個資料夾跑 npm install'), '還沒裝要說怎麼裝');
const wpkg = join(dw, 'node_modules', 'weixin-bridge-mcp');
mkdirSync(join(wpkg, 'core'), { recursive: true });
writeFileSync(join(wpkg, 'core', 'server.mjs'), '');
writeFileSync(join(wpkg, 'package.json'), JSON.stringify({ name: 'weixin-bridge-mcp', version: '0.2.9' }));
p = plan(['weixin-bridge', '--token', 't'], { WARMTH_WXBRIDGE_DIR: dw, WX_MCP_DATA_DIR: nodata }, 'linux', '22.13.0');
assert.deepEqual(p.errors, []);
assert.equal(p.list[0].url, 'http://localhost:8808/mcp');
assert.deepEqual(p.list[0].args.slice(-2), [process.execPath, join(wpkg, 'core', 'server.mjs')], '用同一個 node 直接跑它的入口（不經 npx）');
assert.deepEqual(p.list[0].env, { WX_BRIDGE_AUTO_WORKSPACE: '0', WX_BRIDGE_HOST_NAME: '餘溫' }, '工作台預設關掉、署名寫餘溫');
assert.ok(p.list[0].warn.includes('weixin_connect') && !p.list[0].warn.includes('你裝的是'), '還沒配對要說怎麼配；版本對就不提版本');
p = plan(['weixin-bridge', '--token', 't'], { WARMTH_WXBRIDGE_DIR: dw, WX_MCP_DATA_DIR: nodata, WX_BRIDGE_AUTO_WORKSPACE: '1', WX_BRIDGE_HOST_NAME: '我的電腦' }, 'win32', '24.1.0');
assert.deepEqual(p.list[0].env, {}, '你自己設了就照你的（環境變數原樣傳過去）');
for (const v of ['22.12.9', '20.18.0', '18.0.0']) {
  p = plan(['weixin-bridge', '--token', 't'], { WARMTH_WXBRIDGE_DIR: dw }, 'linux', v);
  assert.ok(p.errors[0].includes('22.13') && p.errors[0].includes(v), 'Node ' + v + ' 太舊：不啟動');
}
for (const v of ['22.13.0', '22.23.5', '23.0.0', '26.1.0']) assert.deepEqual(plan(['weixin-bridge', '--token', 't'], { WARMTH_WXBRIDGE_DIR: dw }, 'linux', v).errors, [], 'Node ' + v + ' 可以');
writeFileSync(join(wpkg, 'package.json'), JSON.stringify({ name: 'weixin-bridge-mcp', version: '0.3.0' }));
writeFileSync(join(nodata, 'channel.sqlite'), '');
p = plan(['weixin-bridge', '--token', 't'], { WARMTH_WXBRIDGE_DIR: dw, WX_MCP_DATA_DIR: nodata }, 'linux', '22.13.0');
assert.ok(p.list[0].warn.includes('0.3.0') && !p.list[0].warn.includes('weixin_connect'), '版本不一樣要提醒；配對過就不提配對');

// 每台的埠都不一樣
const ports = Object.values(SERVICES).map((s) => s.port);
assert.equal(new Set(ports).size, ports.length);

console.log('services.mjs：全部通過');
