// node tools/mcp-bridge/services.test.mjs — 只測 services.mjs 怎麼整理命令列，不啟動任何程式
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bridgeEnv, plan, SERVICES } from './services.mjs';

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
assert.equal(p.list[0].args.includes('--douyin-browser-login'), false);
assert.equal(p.list[1].args.includes('--douyin-browser-login'), true);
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

// ---------- 獨立的工具資料夾、憑證與啟動參數 ----------
const keys = ['fetcher', 'spotify', 'wechat-moments', 'qq-bot', 'baidu', 'xiaohongshu', 'telppa-qqbot'];
const setup = {
  PATH: '/usr/bin', WARMTH_BRIDGE_TOKEN: 'bridge-test', AUTO_PUBLISH: 'true',
  SPOTIFY_CLIENT_ID: 'spotify-id', SPOTIFY_CLIENT_SECRET: 'spotify-test', SPOTIFY_REDIRECT_URI: 'http://127.0.0.1:8888/callback',
  qq_bot_id: 'qq-id', qq_bot_appsecret: 'qq-test', BAIDU_MAPS_API_KEY: 'baidu-test', WARMTH_XIAOHONGSHU_TOKEN: 'xhs-test',
  WARMTH_NAPCAT_TOKEN: 'napcat-test', WARMTH_QQ: '123456', WARMTH_QQ_FRIENDS: '54321, 98765',
  ASR_API_KEY: 'other-test', sessdata: 'bili-test', WARMTH_BILI_DIR: dir
};
const tools = mkdtempSync(join(tmpdir(), 'wmcp-'));
const entries = {
  WARMTH_FETCHER_DIR: 'build/index.js', WARMTH_HOROSCOPE_DIR: 'dist/index.js',
  WARMTH_SPOTIFY_DIR: 'src/spotify_mcp/__init__.py', WARMTH_WECHAT_MOMENTS_DIR: 'src/moments/server.py',
  WARMTH_QQ_BOT_DIR: 'qq_bot_mcp/cli.py', WARMTH_BAIDU_DIR: 'src/mcp_server_baidu_maps/__main__.py'
};
for (const [k, file] of Object.entries(entries)) {
  const folder = setup[k] = join(tools, k);
  mkdirSync(join(folder, file, '..'), { recursive: true });
  writeFileSync(join(folder, file), '');
  mkdirSync(join(folder, '.venv', 'bin'), { recursive: true });
  writeFileSync(join(folder, '.venv', 'bin', 'python'), '');
}
p = plan([...keys, 'bili'], setup, 'darwin');
assert.deepEqual(p.errors, []);
const [fetcher, spotify, moments, qqBot, baidu, xiaohongshu, telppa, bili] = p.list;
const cmd = (s) => s.args.slice(s.args.indexOf('--') + 1);
const py = (k) => join(setup[k], '.venv', 'bin', 'python');
assert.deepEqual(cmd(fetcher), [process.execPath, join(setup.WARMTH_FETCHER_DIR, 'build', 'index.js')]);
assert.match(plan(['horoscope'], setup).errors[0], /暫停/);
assert.deepEqual(plan(['horoscope', 'fetcher'], setup).list.map(s => s.key), ['fetcher']);
assert.deepEqual(cmd(spotify), [py('WARMTH_SPOTIFY_DIR'), '-c', 'from spotify_mcp import main; main()']);
assert.equal(spotify.cwd, setup.WARMTH_SPOTIFY_DIR, 'Spotify 的 .cache 留在它自己的資料夾');
assert.deepEqual(cmd(moments), [py('WARMTH_WECHAT_MOMENTS_DIR'), '-c', 'from src.moments.server import mcp; mcp.run()']);
assert.equal(bridgeEnv(moments, setup).AUTO_PUBLISH, 'false', '忽略外面設的自動發佈');
assert.deepEqual(cmd(qqBot), [py('WARMTH_QQ_BOT_DIR'), '-m', 'qq_bot_mcp.cli', '--mode', 'all']);
assert.deepEqual(cmd(baidu).slice(0, 2), [py('WARMTH_BAIDU_DIR'), '-c']);
assert.match(cmd(baidu)[2], /logging\.WARNING.*from mcp_server_baidu_maps import main; main\(\)/);
assert.equal(cmd(xiaohongshu)[0], process.execPath);
assert.ok(cmd(xiaohongshu)[1].endsWith(join('mcp-bridge', 'xiaohongshu.mjs')));
assert.ok(cmd(telppa)[1].endsWith(join('mcp-bridge', 'qqbot.mjs')));
assert.equal(bridgeEnv(telppa, setup).WARMTH_QQ, setup.WARMTH_QQ);
const qqPlan = (extra, platform = 'win32') => plan(['telppa-qqbot'], { ...setup, ...extra }, platform);
assert.match(qqPlan({ WARMTH_QQ: '' }).errors[0], /WARMTH_QQ/);
assert.match(qqPlan({ WARMTH_QQ_FRIENDS: '54321,123456' }).errors[0], /WARMTH_QQ_FRIENDS/);
assert.match(qqPlan({ WARMTH_NAPCAT_TOKEN: setup.WARMTH_BRIDGE_TOKEN }).errors[0], /不同/);
assert.match(qqPlan({ WARMTH_NAPCAT_PORT: '3001@example.org' }).errors[0], /WARMTH_NAPCAT_PORT/);
const ahk = { WARMTH_QQBOT_DIR: dir, WARMTH_AUTOHOTKEY: 'AutoHotkeyU64.exe' };
assert.match(qqPlan(ahk, 'linux').errors[0], /Windows/);
assert.match(qqPlan(ahk).errors[0], /NapCat.ahk/);
mkdirSync(join(dir, 'Lib'));
writeFileSync(join(dir, 'Lib', 'NapCat.ahk'), '');
assert.deepEqual(qqPlan(ahk).list[0].env, ahk);
for (const [i, k] of keys.entries()) {
  const s = p.list[i];
  assert.equal(s.url, 'http://localhost:' + [8801, 8803, 8804, 8805, 8806, 8807, 8808][i] + '/mcp', k);
  const env = bridgeEnv(s, setup);
  assert.equal(env.PATH, setup.PATH);
  assert.equal(env.WARMTH_BRIDGE_TOKEN, setup.WARMTH_BRIDGE_TOKEN);
  assert.ok(!s.args.includes(setup.WARMTH_BRIDGE_TOKEN), '環境變數中的橋接器金鑰不放進命令列');
  assert.ok(!env.ASR_API_KEY && !env.sessdata, k + ' 不繼承其他服務的憑證');
  for (const other of keys) {
    for (const credential of SERVICES[other].keys) {
      assert.equal(env[credential], k === other ? setup[credential] : undefined, k + ' 只取得自己需要的金鑰');
      assert.ok(!s.args.includes(setup[credential]), '憑證不放進命令列');
      assert.ok(!bridgeEnv(bili, setup)[credential], '舊服務也拿不到 ' + credential);
    }
  }
  for (const key of SERVICES[k].keys) {
    const missing = plan([k], { ...setup, [key]: ' ' }, 'darwin');
    assert.equal(missing.list.length, 0);
    assert.ok(missing.errors[0].includes(key), '缺少 ' + key + ' 要說');
  }
}
assert.equal(bridgeEnv(bili, setup).sessdata, setup.sessdata, '舊服務仍能使用自己的憑證');
assert.match(plan(['wechat-moments'], setup, 'linux').errors[0], /macOS/);
for (const uri of ['https://example.org/callback', 'http://127.0.0.1/callback', 'http://127.0.0.1:99999/callback']) {
  assert.match(plan(['spotify'], { ...setup, SPOTIFY_REDIRECT_URI: uri }).errors[0], /SPOTIFY_REDIRECT_URI/);
}
writeFileSync(join(setup.WARMTH_QQ_BOT_DIR, '.env'), 'qq_bot_id=local-id\nqq_bot_appsecret=local-test\n');
assert.deepEqual(plan(['qq-bot'], { WARMTH_QQ_BOT_DIR: setup.WARMTH_QQ_BOT_DIR, WARMTH_BRIDGE_TOKEN: 't' }).errors, []);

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
assert.equal(p.list[0].url, 'http://localhost:8809/mcp');
assert.deepEqual(p.list[0].args.slice(-2), [process.execPath, join(wpkg, 'core', 'server.mjs')], '用同一個 node 直接跑它的入口（不經 npx）');
assert.deepEqual(p.list[0].env, { WX_BRIDGE_AUTO_WORKSPACE: '0', WX_BRIDGE_HOST_NAME: '餘溫', WX_MCP_DATA_DIR: nodata }, '工作台預設關掉、署名寫餘溫；你的 WX_ 設定照傳');
assert.ok(p.list[0].warn.includes('weixin_connect') && !p.list[0].warn.includes('你裝的是'), '還沒配對要說怎麼配；版本對就不提版本');
p = plan(['weixin-bridge', '--token', 't'], { WARMTH_WXBRIDGE_DIR: dw, WX_MCP_DATA_DIR: nodata, WX_BRIDGE_AUTO_WORKSPACE: '1', WX_BRIDGE_HOST_NAME: '我的電腦' }, 'win32', '24.1.0');
assert.deepEqual(p.list[0].env, { WX_BRIDGE_AUTO_WORKSPACE: '1', WX_BRIDGE_HOST_NAME: '我的電腦', WX_MCP_DATA_DIR: nodata }, '你自己設了就照你的');
// 社群套件只拿基本執行環境和自己的 WX_ 設定：別台的金鑰、Cookie 都不給；空字串當沒設
const wenv = bridgeEnv(p.list[0], {
  PATH: '/usr/bin', LOCALAPPDATA: 'C:\\Users\\me\\AppData\\Local', WARMTH_BRIDGE_TOKEN: 'bridge-test',
  SPOTIFY_CLIENT_SECRET: 'spotify-test', BAIDU_MAPS_API_KEY: 'baidu-test', qq_bot_appsecret: 'qq-test', WARMTH_XIAOHONGSHU_TOKEN: 'xhs-test',
  sessdata: 'bili-test', ASR_API_KEY: 'other-test', DOUYIN_COOKIE: 'dy-test', WARMTH_QQ: '10001', GITHUB_TOKEN: 'gh-test'
});
assert.equal(wenv.PATH, '/usr/bin');
assert.equal(wenv.LOCALAPPDATA, 'C:\\Users\\me\\AppData\\Local', '它的設定檔放在 LOCALAPPDATA 底下');
assert.equal(wenv.WARMTH_BRIDGE_TOKEN, 'bridge-test', '橋接器自己要用（bridge.mjs 啟動它之前會刪掉）');
for (const k of ['SPOTIFY_CLIENT_SECRET', 'BAIDU_MAPS_API_KEY', 'qq_bot_appsecret', 'WARMTH_XIAOHONGSHU_TOKEN', 'sessdata', 'ASR_API_KEY', 'DOUYIN_COOKIE', 'WARMTH_QQ', 'GITHUB_TOKEN']) {
  assert.equal(wenv[k], undefined, '微信桥拿不到 ' + k);
}
assert.equal(wenv.WX_BRIDGE_AUTO_WORKSPACE, '1');
p = plan(['weixin-bridge', '--token', 't'], { WARMTH_WXBRIDGE_DIR: dw, WX_MCP_DATA_DIR: nodata, WX_BRIDGE_AUTO_WORKSPACE: '', WX_MCP_TOKEN: 'own-test' }, 'linux', '22.13.0');
assert.equal(p.list[0].env.WX_BRIDGE_AUTO_WORKSPACE, '0', '設成空的＝沒設：照樣關掉工作台');
assert.equal(p.list[0].env.WX_MCP_TOKEN, 'own-test', '它自己的 token 照傳');
assert.ok(!p.list[0].args.includes('own-test'), '不放進命令列');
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
