// chizu-mcp：只收對的人（來源、Token、數字），配對後真的從 MCP 用到開著的芝芝
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { request } from 'node:http';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { withBrowser } from './browser.mjs';
const CLI = new URL('../chizu-mcp/index.mjs', import.meta.url).pathname, dir = mkdtempSync(join(tmpdir(), 'chizu-mcp-')), conf = join(dir, 'c.json'), port = 20000 + (process.pid % 30000); let kid, wait = new Map(), n = 0;
const rpc = (method, params) => new Promise((ok, no) => { const id = ++n, t = setTimeout(() => no(new Error(method + ' 沒有回來')), 25000); wait.set(id, (m) => { clearTimeout(t); ok(m); }); kid.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); }), use = async (name, args = {}) => { const r = (await rpc('tools/call', { name, arguments: args })).result; return { text: r.content[0].text, bad: !!r.isError }; };
const http = (path, { method = 'GET', headers = {}, body } = {}) => new Promise((ok, no) => { const r = request({ host: '127.0.0.1', port, path, method, headers }, (res) => { let s = ''; res.on('data', (d) => { s += d; }); res.on('end', () => ok({ status: res.statusCode, body: s })); }); r.on('upgrade', (res, s) => { s.destroy(); ok({ status: 101 }); }); r.on('error', no); r.end(body); });
const cli = (...a) => new Promise((ok) => { const p = spawn(process.execPath, [CLI, '--config', conf, ...a]); let s = ''; p.stdout.on('data', (d) => { s += d; }); p.stderr.on('data', (d) => { s += d; }); p.on('close', (code) => ok({ code, out: s })); });
before(async () => { kid = spawn(process.execPath, [CLI, 'mcp', '--config', conf, '--port', String(port)]); createInterface({ input: kid.stdout }).on('line', (l) => { const m = JSON.parse(l); wait.get(m.id)?.(m); wait.delete(m.id); }); await new Promise((r) => kid.stderr.on('data', (d) => /中間站/.test(d) && r())); });
after(() => { kid?.kill(); rmSync(dir, { recursive: true, force: true }); });

test('沒有 Token、從網頁來、換了 Host、別的網站開的 WebSocket 都不收；設定檔只有自己能讀', async () => {
  const token = JSON.parse(readFileSync(conf, 'utf8')).token, auth = { authorization: 'Bearer ' + token }, ws = (h) => http('/chizu', { headers: { connection: 'Upgrade', upgrade: 'websocket', 'sec-websocket-version': '13', 'sec-websocket-key': 'dGhlIHNhbXBsZSBub25jZQ==', ...h } });
  assert.equal((await http('/v1/status')).status, 401); assert.equal((await http('/v1/status', { headers: { ...auth, origin: 'https://evil.example' } })).status, 403); assert.equal((await http('/v1/status', { headers: { ...auth, host: 'evil.example' } })).status, 403); assert.equal((await http('/v1/status', { headers: auth })).status, 200);
  assert.equal((await ws({ origin: 'https://evil.example' })).status, 403); assert.equal((await ws({})).status, 403); assert.equal((await ws({ origin: 'https://watermelon0307.github.io' })).status, 101); if (process.platform !== 'win32') assert.equal(statSync(conf).mode & 0o77, 0);
});
test('MCP：握手、工具清單；還沒配對會說怎麼做', async () => {
  const hi = (await rpc('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 't', version: '1' } })).result; assert.equal(hi.protocolVersion, '2025-03-26'); assert.equal(hi.serverInfo.name, 'chizu'); const list = (await rpc('tools/list')).result.tools; assert.ok(list.length >= 6 && list.every((t) => t.name && t.description && t.inputSchema.type === 'object')); assert.ok((await use('chizu_list', { kind: 'task' })).bad); assert.match((await use('chizu_status')).text, /\d{8}/); assert.equal((await rpc('nope')).error.code, -32601); assert.equal((await cli('status')).out.trim(), '還沒有配對，執行 pair 看數字。');
});
test('在芝芝輸入數字 → 連上 → 從 MCP 和終端機讀寫；沒開放的不行；移除就斷', async () => {
  await withBrowser(async ({ open }) => {
    const page = await open({ size: 'desktop', path: '/chizu/#/dev/link' }), code = /(\d{8})/.exec((await use('chizu_status')).text)[1]; await page.locator('.dv-pair input').first().fill('00000000'); await page.locator('.dv-pair input').nth(1).fill(String(port)); const box = page.getByRole('dialog'), pair = async () => { await page.getByRole('button', { name: '配對', exact: true }).click(); await box.waitFor(); await box.locator('.cz-btn.is-primary').click(); };
    if (code !== '00000000') { await pair(); await page.getByText(/數字不對/).waitFor(); await box.waitFor({ state: 'hidden' }); } await page.locator('.dv-pair input').first().fill(code); await page.getByRole('button', { name: '配對', exact: true }).click(); await box.waitFor(); await page.waitForTimeout(300); await box.locator('.cz-btn.is-primary').last().click(); await page.getByText('連上了').first().waitFor(); await page.evaluate(async () => { const b = await import('/chizu/ext/bridge.mjs'), c = b.clients()[0]; b.setClient(c.id, { grants: { create: 'on', delete: 'off' } }); });
    assert.match((await use('chizu_status')).text, /連上了/); const made = JSON.parse((await use('chizu_create', { kind: 'task', data: { title: '從電腦加的' } })).text); assert.equal(await page.evaluate(async () => (await import('/chizu/core/store.mjs')).store.all('task')[0]?.title), '從電腦加的'); assert.match((await use('chizu_find_tools', { query: '新增待辦' })).text, /create_task/); assert.match((await use('chizu_list', { kind: 'task' })).text, /從電腦加的/); const del = await use('chizu_use_tool', { name: 'delete_task', args: { task: made.id, id: made.id } }); assert.ok(del.bad && /沒有開放|沒有/.test(del.text), del.text); assert.match((await cli('call', 'create_task', '{"title":"終端機加的"}')).out, /終端機加的|加好了/); assert.match((await cli('list', 'task')).out, /終端機加的/);
    await page.reload(); await page.waitForTimeout(5000); for (let i = 0; i < 20 && !/連上了，/.test((await use('chizu_status')).text); i++) await new Promise((r) => setTimeout(r, 500)); assert.match((await use('chizu_status')).text, /連上了，/, '重新整理會自己接回來'); assert.deepEqual(page.errors.filter((e) => !/serviceWorker|WebSocket/.test(e)), []);
  });
  await new Promise((r) => setTimeout(r, 300)); const gone = await use('chizu_list', { kind: 'task' }); assert.ok(gone.bad); assert.match(gone.text, /沒有連上/);
});
