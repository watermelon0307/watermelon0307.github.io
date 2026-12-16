// Personal, loopback-only WARMTH CONNECT launcher.
import { setupBaidu, setupFetcher, setupMeituan } from './personal/install.mjs';
import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { Writable } from 'node:stream';
import { createHash, randomBytes } from 'node:crypto';
import { chmod, lstat, mkdir, readFile, rename, writeFile, unlink } from 'node:fs/promises';
import { createServer } from 'node:net';
import { request } from 'node:http';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { setTimeout as delay } from 'node:timers/promises';

const here = dirname(fileURLToPath(import.meta.url));
const site = 'https://watermelon0307.github.io';
export const services = {
  fetcher: { label: 'Fetcher 網頁閱讀', port: 8801, tools: ['fetch_url', 'fetch_urls'] },
  baidu: { label: '百度地圖', port: 8806, tools: ['map_geocode', 'map_weather'] },
  meituan: { label: '美團外賣（社群版）', market: 'mt', port: 8791,
    tools: ['fetch_meituan_content', 'smart_scroll', 'click_target', 'add_food_to_cart'] },
  xiaohongshu: { label: '小紅書（xpzouying）', port: 8807, tools: ['get_login_qrcode', 'check_login_status'] }
};
const loopback = '127.0.0.1';
// Pin the uncompressed binary digest inside the kit. The website cannot update it independently.
const {version, targets} = JSON.parse(readFileSync(new URL('./xhs-compat/manifest.json', import.meta.url)));
export function release(key = process.platform + '-' + process.arch) {
  if (!Object.hasOwn(targets, key)) throw Error('目前支援 Windows x64、Apple 晶片 Mac 及 Linux x64。請使用對應架構的 Node.js。');
  const build = targets[key];
  return { ...build, url: site + '/connect-local/xhs/' + version + '/' + build.file + '.gz' };
}

const key = () => randomBytes(32).toString('hex');
async function atomicWrite(path, data, mode) {
  const temp = path + '.' + key() + '.tmp';
  try {
    await writeFile(temp, data, { flag: 'wx', mode });
    await rename(temp, path);
  } finally {
    await unlink(temp).catch(() => {});
  }
}
async function readPrivate(path) {
  try {
    const stat = await lstat(path);
    if (!stat.isFile() || stat.nlink !== 1) throw Error('請使用個人資料夾中的一般檔案，不可使用連結。');
    return await readFile(path);
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
}
export async function profile(home, service, name, rotate = false) {
  if (!Object.hasOwn(services, service)) throw Error('不支援的服務。');
  if (!/^[a-z0-9][a-z0-9_-]{0,31}$/.test(name)) throw Error('設定檔名稱限 1–32 個小寫英數字、底線或短橫，請以英數字開頭。');
  let dir = home;
  for (const part of ['.warmth-connect', service, 'p-' + name]) {
    dir = join(dir, part);
    await mkdir(dir, { recursive: true, mode: 0o700 });
    if (!(await lstat(dir)).isDirectory()) throw Error('個人設定資料夾不可使用連結。');
    if (part !== '.warmth-connect') await chmod(dir, 0o700);
  }
  const tokenFile = join(dir, 'bridge-token.txt');
  const cookies = join(dir, 'cookies.json');
  if (service === 'xiaohongshu' && await readPrivate(cookies)) await chmod(cookies, 0o600);
  if (rotate) await atomicWrite(tokenFile, key(), 0o600);
  else {
    try { await writeFile(tokenFile, key(), { mode: 0o600, flag: 'wx' }); }
    catch (e) { if (e.code !== 'EEXIST') throw e; }
  }
  const token = (await readPrivate(tokenFile))?.toString('utf8');
  if (!/^[0-9a-f]{64}$/.test(token)) throw Error('認證金鑰檔案無效，請加上 --rotate 重新產生。');
  await chmod(tokenFile, 0o600);
  return { dir, cookies, tokenFile, token };
}

export async function install(dir, build, request = fetch) {
  const path = join(dir, version + '-' + build.file);
  const valid = bytes => bytes?.length === build.size && createHash('sha256').update(bytes).digest('hex') === build.sha256;
  const cached = await readPrivate(path);
  if (!valid(cached)) {
    console.log('下載並驗證餘溫小紅書相容版 ' + version + ' …');
    const response = await request(build.url, { signal: AbortSignal.timeout(180000) });
    if (!response.ok || !response.url.startsWith('https://')) throw Error('小紅書相容版下載失敗，HTTP ' + response.status);
    const chunks = [];
    let total = 0;
    for await (const chunk of response.body) {
      total += chunk.length;
      if (total > build.size) throw Error('下載大小不符，已停止。');
      chunks.push(chunk);
    }
    // Some CDNs already decompress .gz responses. Check the same executable hash either way.
    const payload = Buffer.concat(chunks);
    const bytes = payload[0] === 0x1f && payload[1] === 0x8b
      ? gunzipSync(payload, {maxOutputLength: build.size}) : payload;
    if (!valid(bytes)) throw Error('安裝檔 SHA-256 不符，已停止。');
    await atomicWrite(path, bytes, 0o700);
  }
  await chmod(path, 0o700);
  return path;
}

export function checkPort(port) {
  return new Promise((resolve, reject) => {
    const test = createServer();
    test.once('error', () => reject(Error('本機連接埠 ' + port + ' 無法使用，請先關閉舊服務或其他設定檔。')));
    test.listen(port, loopback, () => test.close(resolve));
  });
}

// Limit inherited variables. The local bridge has no need for external proxies or app credentials.
export function runtimeEnv(upstream, env = process.env) {
  return Object.fromEntries(Object.entries(env).filter(([k]) =>
    /^(PATH|HOME|USER|USERNAME|USERPROFILE|SYSTEMROOT|WINDIR|SYSTEMDRIVE|COMSPEC|PATHEXT|APPDATA|LOCALAPPDATA|TEMP|TMP|TMPDIR|LANG|LC_ALL|DISPLAY|XDG_RUNTIME_DIR|XAUTHORITY|WAYLAND_DISPLAY)$/i.test(k) ||
    (upstream && /^(HTTP_PROXY|HTTPS_PROXY|NO_PROXY|ALL_PROXY|SSL_CERT_FILE|SSL_CERT_DIR|NODE_EXTRA_CA_CERTS)$/i.test(k))));
}
// Never send loopback credentials through environment proxies or HTTP redirects.
function localRequest(port, token, signal, body) {
  return new Promise((resolve, reject) => {
    const req = request({
      hostname: loopback, port, path: token ? '/mcp' : '/health', agent: false,
      method: body ? 'POST' : 'GET',
      signal: AbortSignal.any([signal, AbortSignal.timeout(body ? 15000 : 2000)]),
      headers: token ? { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' } : {}
    }, res => {
      let data = '';
      res.setEncoding('utf8');
      res.on('error', reject);
      res.on('data', chunk => {
        data += chunk;
        if (data.length > 4 * 1024 * 1024) res.destroy(Error('工具清單超過限制。'));
      });
      res.on('end', () => {
        if (res.statusCode !== 200) return reject(Error('本機服務 ' + port + ' 回應 HTTP ' + res.statusCode));
        try { resolve(token ? JSON.parse(data) : {}); }
        catch { reject(Error('本機服務回應格式不符。')); }
      });
    });
    req.once('error', reject);
    req.end(body);
  });
}
async function waitFor(port, token, signal) {
  const deadline = Date.now() + (token ? 30000 : 900000);
  while (Date.now() < deadline) {
    await delay(450, undefined, { signal });
    let status;
    try { status = await localRequest(port, token, signal); }
    catch (e) {
      if (['ECONNREFUSED', 'ECONNRESET', 'ABORT_ERR'].includes(e.code)) continue;
      throw e;
    }
    if (status.err) throw Error('MCP 握手失敗，請重新啟動。');
    if (!token || (status.ready && status.bridge === 2)) return;
  }
  throw Error('等待 ' + port + ' 逾時，請檢查網路、可用空間與本機環境。');
}
async function tools(service, token, signal) {
  const rpc = { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} };
  const reply = await localRequest(service.port, token, signal, JSON.stringify(rpc));
  const list = reply.result?.tools;
  if (!Array.isArray(list) || !service.tools.every(name => list.some(t => t.name === name))) {
    throw Error('查不到必要的工具，請確認服務版本。');
  }
  return list.length;
}

async function prompt(label, hidden = false) {
  if (!process.stdin.isTTY) throw Error('請在自己的終端機啟動並選擇服務或設定金鑰。');
  const silent = new Writable({ write(_chunk, _encoding, done) { done(); } });
  const rl = createInterface({ input: process.stdin, output: hidden ? silent : process.stdout, terminal: true, historySize: 0 });
  try {
    console.log(label);
    return await new Promise((resolve, reject) => {
      rl.once('close', () => reject(Error('已取消。')));
      rl.once('SIGINT', () => rl.close());
      rl.question('', resolve);
    });
  } finally { rl.close(); }
}
async function main(args) {
  if (parseInt(process.versions.node, 10) < 22) throw Error('請先安裝 Node.js 22 以上版本。');
  process.umask(0o077);
  if (!args.length) {
    const choice = await prompt('輸入編號，按 Enter 啟動。每個視窗可開一項服務。\n1  Fetcher 網頁閱讀     2  百度地圖     3  小紅書\n4  小紅書視窗登入     5  美團外賣');
    const menu = { '1':['fetcher'], '2':['baidu'], '3':['xiaohongshu'], '4':['xiaohongshu','--login'], '5':['meituan'] };
    args = Object.hasOwn(menu, choice) ? menu[choice] : [];
  }
  const id = args.shift();
  const login = args.includes('--login');
  const rotate = args.includes('--rotate');
  const check = args.includes('--check');
  args = args.filter(a => !['--rotate', '--check', '--login'].includes(a));
  if ((login && (id !== 'xiaohongshu' || rotate || check)) || !Object.hasOwn(services, id) || (args.length && !(args.length === 2 && args[0] === '--profile')) || (rotate && check)) {
    throw Error('用法：node start.mjs fetcher|baidu|xiaohongshu|meituan [--profile 名稱] [--rotate 或 --check 或小紅書專用 --login]');
  }
  const service = services[id];
  const name = args[1] ?? 'default';
  const ports = [service.port];
  if (id === 'xiaohongshu') ports.push(18060);
  await Promise.all(ports.map(checkPort));
  const config = await profile(homedir(), id, name, rotate);
  if (login) {
    const helper = await install(config.dir, release());
    console.log('請在即將開啟的小紅書視窗核對登入資訊並完成驗證。首次啟動會下載瀏覽器。');
    await new Promise((resolve, reject) => {
      const proc = spawn(helper, ['--warmth-login'], {
        cwd: config.dir, stdio: 'ignore', timeout: 900000,
        env: { ...runtimeEnv(true), COOKIES_PATH: config.cookies }
      });
      proc.once('error', reject);
      proc.once('exit', code => code === 0 ? resolve() : reject(Error('登入視窗未完成。請檢查桌面環境和網路，並依平台提示操作。')));
    });
    console.log('視窗已關閉。請重新啟動選項 3，執行 check_login_status 確認登入狀態。');
    return;
  }
  const bridgeToken = check ? key() : config.token;
  const origins = id === 'xiaohongshu' ? [site, 'capacitor://localhost', 'https://localhost'] : [site];
  const env = id === 'xiaohongshu' ? runtimeEnv(false) : runtimeEnv(true);
  let binary, command;
  console.log('WARMTH CONNECT · ' + service.label);
  if (id === 'fetcher') {
    command = await setupFetcher(config.dir, env);
    env.FETCHER_MCP_ALLOW_PRIVATE_IPS = 'false';
  } else if (id === 'baidu') {
    command = await setupBaidu(config.dir, env);
    if (!check) {
      const ak = (process.env.BAIDU_MAPS_API_KEY || await prompt('請在此輸入自己的百度地圖服務端 AK，輸入時不顯示，按 Enter 確認。', true)).trim();
      if (!/^[a-zA-Z0-9_-]{8,128}$/.test(ak)) throw Error('請填入自己的服務端 AK，取得方式見 https://lbsyun.baidu.com/apiconsole/key');
      env.BAIDU_MAPS_API_KEY = ak;
    }
  } else if (id === 'meituan') {
    command = await setupMeituan(config.dir, env, check);
  } else {
    binary = await install(config.dir, release());
    command = [process.execPath, join(here, 'xiaohongshu.mjs')];
    env.WARMTH_XIAOHONGSHU_TOKEN = key();
  }
  const stop = new AbortController();
  const children = new Set();
  let input;
  function launch(label, file, argv, env) {
    stop.signal.throwIfAborted();
    // Ignore raw browser / upstream logs, which may contain private account data.
    const proc = spawn(file, argv, { env, cwd: config.dir, stdio: 'ignore', windowsHide: true });
    children.add(proc);
    proc.once('error', err => stop.abort(Error(label + ' 啟動失敗（' + err.code + '）。')));
    proc.once('exit', code => {
      children.delete(proc);
      const hint = id === 'meituan' && !check
        ? '請確認電腦有圖形桌面、可用的 Chromium 沙盒，且能開啟美團外賣網頁。'
        : '請檢查連接埠、下載網路與執行權限。';
      stop.abort(Error(label + ' 已停止（' + code + '）。' + hint));
    });
  }
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(sig, () => stop.abort('quit'));
  try {
    if (binary) {
      console.log('正在啟動小紅書服務，首次會下載約 140–190 MB 的內建瀏覽器，請保留視窗。');
      launch('小紅書', binary, ['-port', loopback + ':18060'], {
        ...runtimeEnv(true), COOKIES_PATH: config.cookies, AUTH_TOKEN: env.WARMTH_XIAOHONGSHU_TOKEN
      });
      await waitFor(18060, null, stop.signal);
    }
    launch('餘溫橋接器', process.execPath, [
      join(here, 'bridge.mjs'), '--port', String(service.port), '--origin', origins.join(','), '--', ...command
    ], { ...env, WARMTH_BRIDGE_TOKEN: bridgeToken });
    await waitFor(service.port, bridgeToken, stop.signal);
    const count = await tools(service, bridgeToken, stop.signal);
    stop.signal.throwIfAborted();
    if (check) {
      console.log('握手通過，發現 ' + count + ' 個工具。僅檢查工具清單，未測試帳號或 API，正在停止。');
      return;
    }
    console.log('已就緒 · ' + count + ' 個工具 · 設定檔 ' + name + '（僅確認連線，帳號授權需另行確認）');
    console.log('1. 在這台電腦開啟 ' + site + '/os/Connect.html#market/' + (service.market || id));
    console.log('2. 按「一鍵新增」，將以下檔案的內容貼入「認證金鑰」，再按「新增並測連線」。');
    console.log(config.tokenFile);
    if (id === 'meituan') console.log('3. 在這台電腦的美團視窗確認登入和地點。看見商家後，執行 fetch_meituan_content。請勿貼上登入資料或地址。');
    if (binary) console.log('3. 小紅書相容版 ' + version + '。在工具清單選「顯示登入碼」→「取得登入碼」，確認後用自己的小紅書 App 掃碼。');
    console.log('請勿分享金鑰或登入碼。按 Ctrl+C 停止服務。');
    if (process.stdin.isTTY && process.stdout.isTTY) {
      console.log('也可以在這裡輸入 key 並按 Enter 顯示金鑰，請先停止分享螢幕。');
      input = createInterface({ input: process.stdin });
      input.on('line', line => { if (line.trim() === 'key') console.log(config.token); });
      input.on('SIGINT', () => stop.abort('quit'));
      input.on('close', () => stop.abort('quit'));
    }
    await new Promise(resolve => stop.signal.addEventListener('abort', resolve, { once: true }));
  } finally {
    input?.close();
    for (const child of children) child.kill();
    setTimeout(() => { for (const child of children) child.kill('SIGKILL'); }, 6000).unref();
    if (stop.signal.aborted) {
      if (stop.signal.reason === 'quit') return;
      throw stop.signal.reason;
    }
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch(err => {
    console.error('無法啟動：' + err.message + (err.cause?.code ? ' (' + err.cause.code + ')' : ''));
    process.exitCode = 1;
  });
}
