#!/usr/bin/env node
// 一次把幾台 stdio 的 MCP Server 用 bridge.mjs 包起來（每台一個埠），讓萬物互聯（MCP 工作台）連得到。
//
//   node tools/mcp-bridge/services.mjs meituan bili --token 自己取一組字
//   node tools/mcp-bridge/services.mjs qq --token 自己取一組字          （要先設 WARMTH_QQ）
//   node tools/mcp-bridge/services.mjs douyin xhs --token 自己取一組字
//   node tools/mcp-bridge/services.mjs weixin-bridge --token 自己取一組字  （要先設 WARMTH_WXBRIDGE_DIR）
//   node tools/mcp-bridge/services.mjs --list
//
// 對方的程式碼不在餘溫的倉庫裡：你要自己 clone／安裝到電腦上，再用環境變數告訴這支程式在哪裡。
// 憑證（Cookie、登入狀態）也只放在你自己的環境變數或對方程式自己的檔案裡，不寫進 git。
// 微信、QQ 這幾台都是社群寫的、非官方：用你自己的帳號登入，有被平台限制或封號的風險，建議用小號。
// 一步一步的說明：docs/mcp-services.md
//
// 環境變數
//   WARMTH_BRIDGE_TOKEN     橋接器的 token（也可以用 --token）。萬物互聯裡那台 Server 的 Bearer Token 填同一組
//   WARMTH_PYTHON           要用哪個 python（預設 python3，Windows 是 python；那個資料夾裡有 .venv 的會自己用它）
//   WARMTH_MEITUAN_DIR      你 clone 的 LewisChen1219/Meituan-Mcp-Server-WIP 資料夾
//   WARMTH_BILI_DIR         你 clone 的 L-Chris/bilibili-mcp 資料夾
//   sessdata / bili_jct / buvid3   （選填）B 站 Cookie，L-Chris 那台發評論才需要；原樣傳給它
//   WARMTH_WECHAT_CMD       （選填）wechat-ilink 怎麼啟動，預設 bunx mcp-wechat-server（例如改成 bun run /你的路徑/src/index.ts）
//   WARMTH_WECHAT_DIR       wechat-win：你 clone 的 1052666/WeChat-MCP-Server 資料夾（只限 Windows）
//   WARMTH_WECHAT_HISTORY   wechat-pyw：panxingfeng/mcp_server_wechat 把聊天記錄存到哪個資料夾（只限 Windows）
//   WARMTH_QQ_DIR           qq：你 clone 的 mouse114514/Xadeus-QQ-MCP 資料夾（裡面有 .venv 就用它的 python）
//   WARMTH_QQ               qq：你自己登入 NapCat 的那個 QQ 號。一定要設——沒設的話那台 Server 會用作者寫死在程式裡的號碼，
//                           所以這裡不讓它啟動。會以 QQ_OVERRIDE 傳給它（它的 --qq 參數其實沒有作用）
//   WARMTH_DOUYIN_DIR       douyin：你 clone 的 hhy5562877/douyin_mcp 資料夾（Cookie 放在裡面的 cookies.txt）
//   WARMTH_DOUYIN2_DIR      douyin2：你 clone 的 pazwusimple-netizen/douyin-mcp 資料夾（先跑 uv run login.py 掃碼）
//   ASR_PROVIDER / ASR_API_KEY …  （選填）douyin2 語音轉文字用的服務商與金鑰；原樣傳給它，只放在你自己的環境變數
//   WARMTH_XHS_DIR          xhs：你 clone 的 haoyu-haoyu/xhs-mcp 資料夾
//   WARMTH_GODSEYE_DIR      godseye：你 clone 的 bilawalsidhu/gods-eye-view 資料夾（先 npm install，再 npm run preview 開著）
//   WARMTH_GODSEYE_API      （選填）God's Eye View 開在哪裡，預設 http://localhost:4173（npm run dev 是 :5173）
//   WARMTH_WXBRIDGE_DIR     weixin-bridge：你跑 npm install weixin-bridge-mcp@0.2.9 的資料夾（要 Node.js 22.13 以上）
//   WX_BRIDGE_AUTO_WORKSPACE （選填）weixin-bridge 的「工作台」。沒設的話這裡會設成 0（關掉）：它會用 Cloudflare 免費臨時轉發
//                           把你電腦上的工作台、檔案開成公開網址，餘溫用不到。你自己設了什麼就照你的
//   WX_BRIDGE_HOST_NAME     （選填）weixin-bridge 回覆前面的署名、掃碼頁上寫的名字，預設「餘溫」

import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const BRIDGE = join(HERE, 'bridge.mjs');
const words = (s) => String(s || '').trim().split(/\s+/).filter(Boolean);
// 版本號 a.b.c 有沒有到 want
const atLeast = (v, want) => {
  const a = String(v || '').split('.').map(Number), b = String(want).split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
  return true;
};
// 微信桥：餘溫讀過原始碼、照著分權限的是這一版
const WXB_VERSION = '0.2.9';
const WXB_ENTRY = join('node_modules', 'weixin-bridge-mcp', 'core', 'server.mjs');

// 每一台：
//   port    橋接器聽哪個埠（http://localhost:<port>/mcp）
//   dirEnv  要你 clone 的資料夾放在哪個環境變數（沒有＝不用 clone，例如 bunx、pip 裝的套件）
//   install 不是 clone、是在那個資料夾用 npm 裝的：寫要跑的那一行（錯誤訊息會照著寫）
//   entry   那個資料夾裡一定要有的檔案（用來確認資料夾沒設錯）
//   os      只能在哪個作業系統跑
//   cmd(o)  啟動指令；o = { dir, py, env, node }（node＝跑這支程式的 Node.js 版本）
//   env(o)  另外要給那台 Server 的環境變數；回字串＝錯誤，不啟動
//   check(dir, o)  啟動前看一下（還沒登入之類），回字串＝提醒，照樣啟動
//   timeout 橋接器等一則請求最多幾秒（預設 120）；要跟工具市集那張卡的「連線逾時」一起改
export const SERVICES = {
  meituan: {
    name: '美團外賣（H5 自動化，社群／非官方）',
    repo: 'https://github.com/LewisChen1219/Meituan-Mcp-Server-WIP',
    port: 8791, dirEnv: 'WARMTH_MEITUAN_DIR', entry: 'server.py', venv: true,
    need: ['auth_meituan.json（先跑 save_auth_meituan.py 手動登入）'],
    cmd: (o) => [o.py, join(o.dir, 'server.py')],
    check: (dir) => existsSync(join(dir, 'auth_meituan.json')) ? '' : '還沒有 auth_meituan.json：先在那個資料夾跑 python save_auth_meituan.py 登入一次'
  },
  bili: {
    name: 'bilibili（L-Chris，社群／非官方）',
    repo: 'https://github.com/L-Chris/bilibili-mcp',
    port: 8792, dirEnv: 'WARMTH_BILI_DIR', entry: 'server.py', venv: true,
    need: ['選填：sessdata、bili_jct、buvid3（發評論才需要）'],
    cmd: (o) => [o.py, join(o.dir, 'server.py')],
    check: () => ''
  },
  'wechat-ilink': {
    name: '微信（iLink Bot，Howardzhangdqs/mcp-wechat-server，社群／非官方）',
    repo: 'https://github.com/Howardzhangdqs/mcp-wechat-server',
    port: 8793,
    need: ['Bun 1.0 以上（bunx 會自己從 npm 抓）', '第一次要掃碼登入：在萬物互聯跑 login_qrcode，打開 ~/.mcp-wechat-server/qrcode.png 用微信掃，再跑 check_qrcode_status'],
    cmd: (o) => (o.env.WARMTH_WECHAT_CMD ? words(o.env.WARMTH_WECHAT_CMD) : ['bunx', 'mcp-wechat-server']),
    check: () => existsSync(join(homedir(), '.mcp-wechat-server', 'account.json')) ? '' : '還沒登入過：連上之後先在萬物互聯跑 login_qrcode（只有你自己能用），掃碼後再跑 check_qrcode_status'
  },
  'wechat-win': {
    name: '微信電腦版（1052666/WeChat-MCP-Server，社群／非官方，只限 Windows）',
    repo: 'https://github.com/1052666/WeChat-MCP-Server',
    port: 8794, dirEnv: 'WARMTH_WECHAT_DIR', entry: join('src', 'mcp_server.py'), os: 'win32', venv: true,
    need: ['Windows 10／11、已登入的電腦版微信', 'pip install -r requirements.txt'],
    cmd: (o) => [o.py, join(o.dir, 'src', 'mcp_server.py')],
    check: () => '它是操作微信視窗的自動化（不是官方介面）；作者自己寫明中文訊息可能變亂碼'
  },
  'wechat-pyw': {
    name: '微信電腦版（panxingfeng/mcp_server_wechat，社群／非官方，只限 Windows）',
    repo: 'https://github.com/panxingfeng/mcp_server_wechat',
    port: 8795, os: 'win32',
    need: ['Windows、已登入的電腦版微信', 'pip install mcp_server_wechat（會一起裝 pywechat127、pywinauto）', 'WARMTH_WECHAT_HISTORY：聊天記錄存哪個資料夾'],
    cmd: (o) => [o.py, '-m', 'mcp_server_wechat', '--folder-path=' + resolve(o.env.WARMTH_WECHAT_HISTORY)],
    env: (o) => (o.env.WARMTH_WECHAT_HISTORY ? {} : '先設定 WARMTH_WECHAT_HISTORY（它讀到的聊天記錄要存在哪個資料夾，你自己選）'),
    check: () => '用 stdio 版就好：它的 SSE／HTTP 版聽 0.0.0.0 而且沒有任何驗證'
  },
  qq: {
    name: 'QQ（mouse114514/Xadeus-QQ-MCP ＋ NapCat，社群／非官方）',
    repo: 'https://github.com/mouse114514/Xadeus-QQ-MCP',
    port: 8796, dirEnv: 'WARMTH_QQ_DIR', entry: join('src', 'qq_agent_mcp', '__main__.py'), venv: true,
    need: ['NapCat（OneBot v11，HTTP :3000、WebSocket :3001）用你自己的 QQ 掃碼登入', 'Python 3.11 以上，在那個資料夾 uv venv && uv sync', 'WARMTH_QQ：你自己的 QQ 號'],
    cmd: (o) => [o.py, '-m', 'qq_agent_mcp'],
    env: (o) => (/^[1-9]\d{4,11}$/.test(String(o.env.WARMTH_QQ || '').trim())
      ? { QQ_OVERRIDE: String(o.env.WARMTH_QQ).trim() }
      : '先設定 WARMTH_QQ（你自己登入 NapCat 的那個 QQ 號）。沒設的話那台 Server 會用作者寫死在程式裡的號碼，所以不讓它啟動'),
    check: () => ''
  },
  // ---------- 抖音、小紅書（2026-12-11 讀過原始碼，沒有執行）：都是社群寫的、非官方，用你自己的登入狀態 ----------
  douyin: {
    name: '抖音（hhy5562877/douyin_mcp，社群／非官方，唯讀）',
    repo: 'https://github.com/hhy5562877/douyin_mcp',
    port: 8797, dirEnv: 'WARMTH_DOUYIN_DIR', entry: 'main.py', venv: true,
    need: ['Python 3.14 以上，在那個資料夾 uv sync', 'cookies.txt：瀏覽器登入 douyin.com 之後，把 Cookie 整串貼進那個資料夾的 cookies.txt（單行）'],
    cmd: (o) => [o.py, join(o.dir, 'main.py')],
    check: (dir) => existsSync(join(dir, 'cookies.txt')) ? '' : '還沒有 cookies.txt：在那個資料夾放一個 cookies.txt，貼上你自己登入 douyin.com 的 Cookie（單行）'
  },
  douyin2: {
    name: '抖音（pazwusimple-netizen/douyin-mcp，社群／非官方）',
    repo: 'https://github.com/pazwusimple-netizen/douyin-mcp',
    port: 8798, dirEnv: 'WARMTH_DOUYIN2_DIR', entry: 'main.py', venv: true, timeout: 600,   // 語音轉文字、批量轉寫要好幾分鐘
    need: ['Python 3.12 以上，在那個資料夾 uv sync && uv run playwright install chromium', '登入：在那個資料夾跑 uv run login.py，用抖音 App 掃碼（Cookie 存在 ~/.config/douyinmcp/cookies.txt）', '選填：語音轉文字要 ASR_PROVIDER＋ASR_API_KEY（用你自己的 ASR 帳號，會計費）'],
    cmd: (o) => [o.py, join(o.dir, 'main.py')],
    check: () => {
      const base = process.env.XDG_CONFIG_HOME ? process.env.XDG_CONFIG_HOME : join(homedir(), '.config');
      return existsSync(join(base, 'douyinmcp', 'cookies.txt')) ? '' : '還沒登入過：在那個資料夾跑 uv run login.py，用抖音 App 掃碼一次';
    }
  },
  xhs: {
    name: '小紅書（haoyu-haoyu/xhs-mcp，社群／非官方，唯讀）',
    repo: 'https://github.com/haoyu-haoyu/xhs-mcp',
    port: 8799, dirEnv: 'WARMTH_XHS_DIR', entry: 'server.py', venv: true, timeout: 180,   // 好幾個關鍵字時，每個之間它自己會等 5～10 秒
    need: ['Python 3.10 以上：pip install mcp playwright httpx tenacity xhshow browser-cookie3，再 playwright install chromium', '登入：連上之後在萬物互聯跑 xhs_login（action=qrcode，只有你自己能用），電腦上會開一個瀏覽器讓你掃碼'],
    cmd: (o) => [o.py, join(o.dir, 'server.py')],
    check: (dir) => existsSync(join(dir, 'config', 'cookies.json')) ? '' : '還沒登入過：連上之後在萬物互聯跑 xhs_login（action=qrcode），用小紅書 App 掃電腦上跳出來的瀏覽器'
  },
  godseye: {
    name: "God's Eye View（bilawalsidhu/gods-eye-view，公開資料，唯讀）",
    repo: 'https://github.com/bilawalsidhu/gods-eye-view',
    port: 8800, dirEnv: 'WARMTH_GODSEYE_DIR', entry: join('server', 'mcp', 'stdio.js'),
    need: ['Node.js，在那個資料夾 npm install', 'God\'s Eye View 本身要開著：npm run preview（或 npm run dev，再設 WARMTH_GODSEYE_API=http://localhost:5173）'],
    // 它自己的 /mcp（HTTP）只收同一個網址來的請求，餘溫（github.io）連不到；所以用它的 stdio 入口，由橋接器包起來
    cmd: (o) => [process.execPath, join(o.dir, 'server', 'mcp', 'stdio.js'), '--api-base', o.env.WARMTH_GODSEYE_API || 'http://localhost:4173'],
    env: (o) => {
      const api = String(o.env.WARMTH_GODSEYE_API || 'http://localhost:4173');
      let u = null; try { u = new URL(api); } catch (e) { u = null; }
      return u && /^https?:$/.test(u.protocol) ? {} : 'WARMTH_GODSEYE_API 要是 http(s) 網址，例如 http://localhost:4173';
    },
    check: () => '它讀的是你電腦上開著的 God\'s Eye View：先在那個資料夾 npm run preview，不然工具會回「連不到」'
  },
  // ---------- 微信桥（2026-12-15 讀過 npm 上 weixin-bridge-mcp 0.2.9 的原始碼，沒有執行）：走微信 iLink（ClawBot），社群寫的、非官方 ----------
  // 角色讀得到的是你傳給「小桥」那個 ClawBot 對話的訊息，不是你跟朋友的聊天。它的工作台、續聊 Codex（weixin-bridge-conversation）是給
  // Codex／Cursor 用的，餘溫用不到：工作台預設關掉（WX_BRIDGE_AUTO_WORKSPACE=0），不然它會把你電腦上的頁面用 trycloudflare.com 開成公開網址。
  'weixin-bridge': {
    name: '微信桥（joinwell52-AI/weixin-bridge，iLink ClawBot，社群／非官方）',
    repo: 'https://github.com/joinwell52-AI/weixin-bridge',
    port: 8808, dirEnv: 'WARMTH_WXBRIDGE_DIR', entry: WXB_ENTRY, install: 'npm install weixin-bridge-mcp@' + WXB_VERSION,
    need: ['Node.js 22.13 以上（它用 node:sqlite）', '找一個資料夾跑 npm install weixin-bridge-mcp@' + WXB_VERSION + '（餘溫讀過的是這一版）', '第一次要掃碼：連上之後在萬物互聯跑 weixin_connect（只有你自己能按），電腦上會開掃碼頁'],
    // 直接用 node 跑它的入口：npx 在 Windows 是 .cmd，橋接器（不經 shell）啟動不了
    cmd: (o) => [process.execPath, join(o.dir, WXB_ENTRY)],
    env: (o) => {
      if (!atLeast(o.node, '22.13')) return '要 Node.js 22.13 以上（它用 node:sqlite），你現在跑的是 ' + o.node;
      const set = (k) => o.env[k] != null && o.env[k] !== '';
      return {
        ...(set('WX_BRIDGE_AUTO_WORKSPACE') ? {} : { WX_BRIDGE_AUTO_WORKSPACE: '0' }),
        ...(set('WX_BRIDGE_HOST_NAME') ? {} : { WX_BRIDGE_HOST_NAME: '餘溫' })
      };
    },
    check: (dir, o) => {
      const out = [];
      let v = '';
      try { v = String(JSON.parse(readFileSync(join(dir, 'node_modules', 'weixin-bridge-mcp', 'package.json'), 'utf8')).version || ''); } catch (e) { v = ''; }
      if (v && v !== WXB_VERSION) out.push('你裝的是 ' + v + '，餘溫讀過、照著分權限的是 ' + WXB_VERSION + '：工具名字變了的話會照一般規則分，看不懂的一律要你確認');
      // 它的預設設定檔放在 WX_MCP_DATA_DIR，沒設就是 %LOCALAPPDATA%（或家目錄）底下的 Weixin-Bridge-Setup
      const data = o.env.WX_MCP_DATA_DIR || join(o.env.LOCALAPPDATA || homedir(), 'Weixin-Bridge-Setup');
      if (!existsSync(join(data, 'channel.sqlite'))) out.push('還沒配對過：連上之後在萬物互聯跑 weixin_connect（route_type 填 personal、window_id 填 warmth；只有你自己能按），電腦上會開掃碼頁，用微信掃完，再對小桥傳一句「你好」');
      return out.join('；');
    }
  }
};

// 資料夾裡有 uv／venv 建好的虛擬環境就用它的 python
function venvPy(dir) {
  for (const p of [join(dir, '.venv', 'bin', 'python'), join(dir, '.venv', 'Scripts', 'python.exe')]) if (existsSync(p)) return p;
  return '';
}

// 把命令列整理成要啟動的服務（可以單獨測試，不會啟動任何東西）
export function plan(argv, env, platform = process.platform, node = process.versions.node) {
  const names = argv.filter((a, i) => !a.startsWith('--') && argv[i - 1] !== '--token');
  const ti = argv.indexOf('--token');
  const token = ti >= 0 ? argv[ti + 1] || '' : env.WARMTH_BRIDGE_TOKEN || '';
  const out = [], errors = [];
  if (!names.length) errors.push('要指定服務：' + Object.keys(SERVICES).join('、'));
  for (const n of names) {
    const s = SERVICES[n];
    if (!s) { errors.push('不認得「' + n + '」，可用的有：' + Object.keys(SERVICES).join('、')); continue; }
    if (s.os && s.os !== platform) { errors.push(n + '：只能在 Windows 上跑（它操作的是電腦版微信的視窗）'); continue; }
    let abs = '';
    if (s.dirEnv) {
      const dir = env[s.dirEnv];
      if (!dir) { errors.push(n + '：先設定 ' + s.dirEnv + '（' + (s.install ? '你跑 ' + s.install : '你 clone ' + s.repo) + ' 的資料夾）'); continue; }
      abs = resolve(dir);
      if (!existsSync(join(abs, s.entry))) { errors.push(n + '：' + abs + ' 裡找不到 ' + s.entry + (s.install ? '（先在那個資料夾跑 ' + s.install + '）' : '')); continue; }
    }
    // Windows 上通常只有 python（python3 會打開 Microsoft Store 的空殼）
    const py = env.WARMTH_PYTHON || (s.venv && abs && venvPy(abs)) || (platform === 'win32' ? 'python' : 'python3');
    const o = { dir: abs, py, env, node };
    const extra = s.env ? s.env(o) : {};
    if (typeof extra === 'string') { errors.push(n + '：' + extra); continue; }
    const warn = s.check(abs, o);
    const args = [BRIDGE, '--port', String(s.port)];
    if (token) args.push('--token', token);
    if (s.timeout) args.push('--timeout', String(s.timeout));
    args.push('--', ...s.cmd(o));
    out.push({ key: n, name: s.name, port: s.port, cwd: abs || process.cwd(), args, env: extra, warn, url: 'http://localhost:' + s.port + '/mcp' });
  }
  if (!token) errors.push('沒有 token：用 --token 或 WARMTH_BRIDGE_TOKEN 設一組（萬物互聯裡那台 Server 的 Bearer Token 填同一組）');
  return { list: out, errors, token: !!token };
}

function main() {
  const argv = process.argv.slice(2);
  if (argv.includes('--list')) {
    for (const [k, s] of Object.entries(SERVICES)) console.log(`${k.padEnd(13)} ${s.name}\n              埠 ${s.port}${s.dirEnv ? ' · ' + s.dirEnv : ''} · ${s.repo}\n              需要：${s.need.join('、')}`);
    return;
  }
  const p = plan(argv, process.env);
  if (p.errors.length) { p.errors.forEach((e) => console.error('✗ ' + e)); process.exit(2); }
  for (const s of p.list) {
    if (s.warn) console.error('! ' + s.key + '：' + s.warn);
    const child = spawn(process.execPath, s.args, { cwd: s.cwd, stdio: ['ignore', 'inherit', 'inherit'], env: { ...process.env, ...s.env } });
    child.on('exit', (code) => console.error(`${s.key} 結束了（${code}）`));
    console.log(`✓ ${s.name}\n  萬物互聯 → MCP Server → 新增：Streamable HTTP · 瀏覽器直連 · ${s.url} · Bearer Token 填你的 token`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
