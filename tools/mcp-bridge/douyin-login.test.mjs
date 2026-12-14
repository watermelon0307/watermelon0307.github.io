// 使用假本機登入程式確認只接受固定指令，無瀏覽器、無對外網路。
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const cwd = mkdtempSync(join(tmpdir(), 'douyin-login-'));
const script = fileURLToPath(new URL('./bridge.mjs', import.meta.url));
const server = fileURLToPath(new URL('./fixtures/fake-stdio-server.mjs', import.meta.url));
const port = 20000 + Math.floor(Math.random() * 5000);
const token = randomUUID();
// 這個測試以 Node 代替 python，假 login.py 的輸出不得出現在 MCP 結果和橋接器日誌中。
writeFileSync(join(cwd, 'login.py'), [
  "if (process.argv.slice(2).join(' ') !== '--browser' || process.env.WARMTH_BRIDGE_TOKEN || process.env.ASR_API_KEY) process.exit(1);",
  "console.log('dummy-session'); console.error('dummy-session');",
  "setTimeout(() => process.exit(0), 350);"
].join('\n'));
const child = spawn(process.execPath, [script, '--port', String(port), '--douyin-browser-login', '--', process.execPath, server], {
  cwd, stdio: ['ignore','ignore','pipe'], env: { PATH: process.env.PATH, WARMTH_BRIDGE_TOKEN: token, ASR_API_KEY: 'dummy-key' }
});
let log = '';
child.stderr.on('data', data => { log += data; });
async function login(id, args = {}) {
  const res = await fetch('http://127.0.0.1:' + port + '/mcp', {
    method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, jsonrpc: '2.0', method: 'tools/call', params: {name: 'douyin_browser_login', arguments: args} })
  });
  return res.json();
}
try {
  for (let i = 0; i < 100 && !log.includes('已啟動'); i++) await delay(50);
  assert.equal((await login(1,{path:'other'})).error.code, -32602);
  const calls = await Promise.all([login(2), login(3)]);
  assert.equal(calls.filter(x => x.result.isError).length, 1);
  assert.match(JSON.stringify(calls), /已開啟登入流程/);
  assert.match(JSON.stringify(calls), /掃碼登入完成/);
  assert.doesNotMatch(log + JSON.stringify(calls), /dummy-session|dummy-key/);
  console.log('抖音掃碼啟動、阻擋重複開啟、參數限制和登入資料隔離通過');
} finally {
  if (child.exitCode === null) { const exit = once(child,'exit'); child.kill(); await exit; }
}
