// Local-only tests for the downloadable personal kit.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkPort, install, profile, release, runtimeEnv, services } from './start.mjs';
import { meituanSource, protectBrowser } from './personal/install.mjs';
import { SERVICES } from './services.mjs';

execFileSync('python3', [fileURLToPath(new URL('./personal/build.py', import.meta.url)), '--check']);
for (const [id, service] of Object.entries(services)) {
  assert.equal(service.port, SERVICES[id].port);
}
const env = { PATH: '/usr/bin', HOME: '/tmp', HTTPS_PROXY:'https://example.com',
  FETCHER_MCP_ALLOW_PRIVATE_IPS:'true', BAIDU_MAPS_API_KEY:'private', WARMTH_BRIDGE_TOKEN:'token', NODE_OPTIONS:'injected' };
assert.deepEqual(Object.keys(runtimeEnv(true, env)), ['PATH','HOME','HTTPS_PROXY']);
assert.deepEqual(Object.keys(runtimeEnv(false, env)), ['PATH','HOME']);
const tmp = await mkdtemp(join(tmpdir(), 'warmth personal '));
try {
  const mt = await profile(tmp, 'meituan', 'alice');
  const mt2 = await profile(tmp, 'meituan', 'bob');
  assert.notEqual(mt.dir, mt2.dir);
  assert.notEqual(mt.token, mt2.token);
  const source = join(mt.dir, 'meituan-b989e7c753d193c1e020f377c014b592d15ed27a.py');
  await assert.rejects(meituanSource(mt.dir, async url => {
    assert.equal(url, 'https://raw.githubusercontent.com/LewisChen1219/Meituan-Mcp-Server-WIP/b989e7c753d193c1e020f377c014b592d15ed27a/server.py');
    return {ok:true, url, body:[Buffer.from('untrusted')]};
  }), /SHA-256/);
  await assert.rejects(stat(source), {code:'ENOENT'});
  await writeFile(source, 'modified');
  await assert.rejects(meituanSource(mt.dir), /SHA-256/);
  const a = await profile(tmp, 'xiaohongshu', 'alice');
  const b = await profile(tmp, 'xiaohongshu', 'bob');
  const c = await profile(tmp, 'fetcher', 'alice');
  assert.notEqual(a.cookies, b.cookies);
  assert.equal(new Set([a.token, b.token, c.token]).size, 3);
  assert.match(a.token, /^[0-9a-f]{64}$/);
  await writeFile(a.cookies, '[]');
  assert.equal((await profile(tmp, 'xiaohongshu', 'alice')).token, a.token);
  assert.notEqual((await profile(tmp, 'xiaohongshu', 'alice', true)).token, a.token);
  assert.equal(await readFile(a.cookies, 'utf8'), '[]');
  assert.equal((await profile(tmp, 'xiaohongshu', 'bob')).token, b.token);
  for (const name of ['', '../alice', '/tmp', 'A', 'alice.test', 'a'.repeat(33)]) {
    await assert.rejects(profile(tmp, 'baidu', name), /設定檔/);
  }
  await assert.rejects(profile(tmp, '../oops', 'alice'), /服務/);
  if (process.platform !== 'win32') {
    assert.equal((await stat(a.dir)).mode & 0o777, 0o700);
    for (const file of [a.cookies, a.tokenFile]) assert.equal((await stat(file)).mode & 0o777, 0o600);
    await symlink(a.cookies, b.cookies);
    await assert.rejects(profile(tmp, 'xiaohongshu', 'bob'), /連結/);
  }
  for (const key of ['linux-x64', 'win32-x64', 'darwin-arm64']) {
    const build = release(key);
    const asset = new URL(build.url);
    assert.equal(asset.origin, 'https://watermelon0307.github.io');
    assert.match(asset.pathname, /^\/connect-local\/xhs\/v2\.8\.0-warmth\.1\/xiaohongshu-mcp-[\w.-]+\.gz$/);
    const payload = await readFile(new URL('../..' + asset.pathname, import.meta.url));
    const binary = await install(tmp, build, async url => ({ok: true, url, body: [payload]}));
    assert.equal((await stat(binary)).size, build.size);
    assert.match(build.sha256, /^[0-9a-f]{64}$/);
  }
  assert.throws(() => release('darwin-x64'), /支援/);
  const fixture = { ...release('linux-x64'), file:'fixture', size: 3, sha256: createHash('sha256').update('abc').digest('hex') };
  const response = text => async url => ({url, ok: true, body: [Buffer.from(text)]});
  await assert.rejects(install(tmp, fixture, response('bad')), /SHA-256/);
  await assert.rejects(install(tmp, fixture, response('abcd')), /大小/);
  const file = await install(tmp, fixture, response('abc'));
  assert.equal(await install(tmp, fixture, () => assert.fail('不應重複下載')), file);
  await writeFile(file, 'bad');
  await assert.rejects(protectBrowser(file), /已核對/);
  assert.equal(await readFile(file, 'utf8'), 'bad');
  await assert.rejects(install(tmp, fixture, response('bad')), /SHA-256/);
  assert.equal(await install(tmp, fixture, response('abc')), file);
  const server = createServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  try { await assert.rejects(checkPort(port), /連接埠/); }
  finally { await new Promise(resolve => server.close(resolve)); }
  await checkPort(port);
} finally {
  await rm(tmp, {recursive:true, force:true});
}
console.log('個人部署包、金鑰隔離、設定檔、下載校驗與連接埠測試通過');
