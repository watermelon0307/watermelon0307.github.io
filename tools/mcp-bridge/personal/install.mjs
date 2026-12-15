import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { copyFile, lstat, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const locks = dirname(fileURLToPath(import.meta.url));
function run(cwd, env, file, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(file, args, { cwd, env, windowsHide: true, stdio: ['ignore', 'inherit', 'inherit'], timeout: 900000 });
    child.once('error', err => reject(Error(err.code === 'ENOENT' && file === 'uv' ?
      '這項服務需要 uv。請先安裝 https://docs.astral.sh/uv/getting-started/installation/ 再開啟新視窗。' : err.message)));
    child.once('exit', code => code === 0 ? resolve() : reject(Error('套件安裝失敗，請檢查上方訊息與網路後重試。')));
  });
}

// Keep each locked environment in its own directory. An interrupted installation is never marked ready.
async function folder(dir, files) {
  const hash = createHash('sha256');
  for (const file of files) hash.update(await readFile(join(locks, file)));
  const envDir = join(dir, 'runtime-' + hash.digest('hex').slice(0, 16));
  await mkdir(envDir, { recursive: true, mode: 0o700 });
  return envDir;
}
// Fetcher 0.4.1 overrides Chromium's security flags. Install only the audited launch
// change in our private copy. Reject unknown code, including future upstream releases.
export async function protectBrowser(file) {
  const original = '11d597dd16786a5fb57a45f2d5df0198d26cb50c281552af4cb009709a8d0adb';
  const protectedHash = '450eb47c2c3063783e72ed4e2d6df53a00e58d590986703967958b03f234215e';
  const hash = source => createHash('sha256').update(source).digest('hex');
  const source = await readFile(file, 'utf8');
  if (hash(source) === protectedHash) return;
  if (hash(source) !== original) throw Error('Fetcher 瀏覽器程式碼與已核對的版本不同，已停止。');
  const patched = source.replace(/return await chromium\.launch\(\{[\s\S]*?\n            \}\);/,
    'return await chromium.launch({ headless: true, chromiumSandbox: true });');
  if (hash(patched) !== protectedHash) throw Error('無法套用 Chromium 沙盒設定。');
  const temp = file + '.' + process.pid + '.tmp';
  await writeFile(temp, patched, {flag: 'wx', mode: 0o600});
  await rename(temp, file);
}
export async function setupFetcher(dir, env) {
  const files = ['package.json', 'package-lock.json'];
  const cwd = await folder(dir, files);
  const modules = join(cwd, 'node_modules');
  const entry = join(modules, 'fetcher-mcp', 'build', 'index.js');
  const marker = join(cwd, 'installed');
  if (!existsSync(entry) || !existsSync(marker)) {
    console.log('安裝 Fetcher 與 Playwright …');
    for (const file of files) await copyFile(join(locks, file), join(cwd, file));
    const args = ['ci', '--ignore-scripts', '--no-audit', '--no-fund', '--registry=https://registry.npmjs.org/'];
    // Do not invoke cmd.exe or inherit npm tokens. Standard Windows Node installers bundle npm here.
    if (process.platform === 'win32') {
      await run(cwd, env, process.execPath, [join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js'), ...args]);
    } else await run(cwd, env, 'npm', args);
    await writeFile(marker, 'ok');
  }
  await protectBrowser(join(modules, 'fetcher-mcp', 'build', 'services', 'browserService.js'));
  // Playwright checks the cache before downloading. Repair a missing browser on restart.
  await run(cwd, env, process.execPath, [join(modules, 'playwright', 'cli.js'), 'install', '--only-shell', 'chromium']);
  try {
    await run(cwd, env, process.execPath, ['--input-type=module', '-e',
      "import { chromium } from 'playwright'; const browser = await chromium.launch({headless:true, chromiumSandbox:true}); await browser.close()"]);
  } catch {
    throw Error('無法啟動含沙盒的 Chromium。請使用一般使用者帳號，並檢查系統套件與沙盒支援。');
  }
  return [process.execPath, entry];
}

async function setupPython(dir, env, lock, name) {
  const cwd = await folder(dir, [lock]);
  const venv = join(cwd, 'venv');
  const py = process.platform === 'win32' ? join(venv, 'Scripts', 'python.exe') : join(venv, 'bin', 'python');
  const marker = join(cwd, 'installed');
  if (!existsSync(py) || !existsSync(marker)) {
    console.log('安裝' + name + '與獨立 Python 3.12 環境 …');
    if (!existsSync(py)) await run(cwd, env, 'uv', ['venv', '--python', '3.12', venv]);
    await run(cwd, env, 'uv', ['pip', 'sync', '--python', py, '--only-binary', ':all:', '--require-hashes',
      '--index-url', 'https://pypi.org/simple', join(locks, lock)]);
    await writeFile(marker, 'ok');
  }
  return { py, cwd };
}

export async function setupBaidu(dir, env) {
  const { py } = await setupPython(dir, env, 'requirements.txt', '百度地圖官方 Python 服務');
  return [py, '-I', '-c', 'import logging; logging.basicConfig(level=logging.WARNING); from mcp_server_baidu_maps import main; main()'];
}

// The WIP repository has no distribution licence. Retrieve only the reviewed file
// on the user's machine. Do not ship its source or import a moving branch.
export async function meituanSource(dir, request = fetch) {
  const rev = 'b989e7c753d193c1e020f377c014b592d15ed27a';
  const url = 'https://raw.githubusercontent.com/LewisChen1219/Meituan-Mcp-Server-WIP/' + rev + '/server.py';
  const path = join(dir, 'meituan-' + rev + '.py');
  const sha = 'cc635fd3765c1031228f67a0077e42c1ef0fafaa906000a8da254439b38399b6';
  const verify = data => {
    if (createHash('sha256').update(data).digest('hex') !== sha) throw Error('美團 MCP 原始碼 SHA-256 不符，已停止。');
  };
  if (existsSync(path)) {
    const info = await lstat(path);
    if (!info.isFile() || info.nlink !== 1 || info.size > 16384) throw Error('美團 MCP 來源檔案無效。');
    verify(await readFile(path));
  } else {
    console.log('下載並驗證 LewisChen1219 美團 MCP ' + rev.slice(0, 8) + ' …');
    const res = await request(url, { redirect: 'error', signal: AbortSignal.timeout(45000) });
    if (!res.ok || res.url !== url) throw Error('無法從 GitHub 下載美團 MCP。');
    const chunks = [];
    let size = 0;
    for await (const chunk of res.body) {
      size += chunk.length;
      if (size > 16384) throw Error('美團 MCP 來源檔案超過大小限制。');
      chunks.push(chunk);
    }
    const data = Buffer.concat(chunks);
    verify(data);
    await writeFile(path, data, {flag:'wx', mode:0o600});
  }
  return { path, sha };
}

export async function setupMeituan(dir, env, check) {
  const { py, cwd } = await setupPython(dir, env, 'meituan-requirements.txt', '美團 MCP 依賴');
  const source = await meituanSource(cwd);
  if (!check) {
    console.log('安裝 Playwright Chromium，請保留視窗。若需登入和選擇配送地點，請在開啟的美團網頁自行完成。');
    await run(cwd, env, py, ['-I', '-m', 'playwright', 'install', '--no-shell', 'chromium']);
  }
  return [py, '-I', join(locks, 'meituan.py'), source.path, source.sha, ...(check ? ['--check'] : [])];
}
