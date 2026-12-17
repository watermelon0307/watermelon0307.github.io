#!/usr/bin/env node
// 一次把幾台 stdio 的 MCP Server 用 bridge.mjs 包起來（每台一個埠），讓萬物互聯（MCP 工作台）連得到。
//
//   node tools/mcp-bridge/services.mjs meituan bili --token 自己取一組字
//   node tools/mcp-bridge/services.mjs qq --token 自己取一組字          （要先設 WARMTH_QQ）
//   node tools/mcp-bridge/services.mjs douyin2 xiaohongshu     （先設 WARMTH_BRIDGE_TOKEN）
//   node tools/mcp-bridge/services.mjs fetcher spotify    （先設 WARMTH_BRIDGE_TOKEN 及各服務的環境變數）
//   node tools/mcp-bridge/services.mjs weixin-bridge      （先設 WARMTH_BRIDGE_TOKEN 和 WARMTH_WXBRIDGE_DIR）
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
//   WARMTH_DOUYIN2_DIR      douyin2：pazwusimple-netizen/douyin-mcp 資料夾（連線後在餘溫點「抖音掃碼登入」）
//   ASR_PROVIDER / ASR_API_KEY …  （選填）douyin2 語音轉文字用的服務商與金鑰；原樣傳給它，只放在你自己的環境變數
//   WARMTH_XHS_DIR          xhs：你 clone 的 haoyu-haoyu/xhs-mcp 資料夾
//   WARMTH_GODSEYE_DIR      godseye：你 clone 的 bilawalsidhu/gods-eye-view 資料夾（先 npm install，再 npm run preview 開著）
//   WARMTH_GODSEYE_API      （選填）God's Eye View 開在哪裡，預設 http://localhost:4173（npm run dev 是 :5173）
//   WARMTH_WXBRIDGE_DIR     weixin-bridge：你跑 npm install weixin-bridge-mcp@0.2.9 的資料夾（要 Node.js 22.13 以上）
//   WX_BRIDGE_AUTO_WORKSPACE （選填）weixin-bridge 的「工作台」。沒設的話這裡會設成 0（關掉）：它會用 Cloudflare 免費臨時轉發
//                           把你電腦上的工作台、檔案開成公開網址，餘溫用不到。你自己設了什麼就照你的
//   WX_BRIDGE_HOST_NAME     （選填）weixin-bridge 回覆前面的署名、掃碼頁上寫的名字，預設「餘溫」
//   WX_…                    （選填）weixin-bridge 自己的其他設定（例如 WX_MCP_DATA_DIR）原樣傳給它；別台服務的金鑰、Cookie 不會給它

import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { qqConfig } from './qqbot.mjs';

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
//   keys    有列這一項的服務只繼承基本執行環境和自己用得到的憑證。[] 表示不需要憑證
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
  // ---------- 抖音、小紅書：社群服務，使用自己的登入狀態 ----------
  douyin: {
    name: '抖音（hhy5562877/douyin_mcp，社群／非官方，唯讀）',
    repo: 'https://github.com/hhy5562877/douyin_mcp',
    port: 8797, dirEnv: 'WARMTH_DOUYIN_DIR', entry: 'main.py', venv: true,
    need: ['Python 3.14 以上，在那個資料夾 uv sync', 'cookies.txt：瀏覽器登入 douyin.com 之後，把 Cookie 整串貼進那個資料夾的 cookies.txt（單行）'],
    cmd: (o) => [o.py, join(o.dir, 'main.py')],
    check: (dir) => existsSync(join(dir, 'cookies.txt')) ? '' : '還沒有 cookies.txt：在那個資料夾放一個 cookies.txt，貼上你自己登入 douyin.com 的 Cookie（單行）'
  },
  douyin2: {
    name: '抖音（掃碼版，pazwusimple-netizen/douyin-mcp）',
    repo: 'https://github.com/pazwusimple-netizen/douyin-mcp',
    port: 8798, dirEnv: 'WARMTH_DOUYIN2_DIR', entry: 'main.py', venv: true, timeout: 600,   // 語音轉文字、批量轉寫要好幾分鐘
    need: ['Python 3.12 以上，在那個資料夾 uv sync && uv run playwright install chromium', '在餘溫點「抖音掃碼登入」，用抖音 App 掃描電腦瀏覽器的登入碼', '選填：語音轉文字要 ASR_PROVIDER＋ASR_API_KEY（用你自己的 ASR 帳號，會計費）'],
    cmd: (o) => [o.py, join(o.dir, 'main.py')],
    check: () => {
      const base = process.env.XDG_CONFIG_HOME ? process.env.XDG_CONFIG_HOME : join(homedir(), '.config');
      return existsSync(join(base, 'douyinmcp', 'cookies.txt')) ? '' : '在萬物互聯點「抖音掃碼登入」，用抖音 App 掃電腦上的登入碼。也可在抖音專案執行 uv run login.py';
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
  fetcher: {
    name: 'Fetcher（Playwright 網頁擷取）',
    repo: 'https://github.com/jae-jae/fetcher-mcp',
    port: 8801, dirEnv: 'WARMTH_FETCHER_DIR', entry: join('build', 'index.js'), keys: [],
    need: ['Node.js，npm ci && npm run build', '安裝時會下載 Chromium，缺少時執行 npx playwright install chromium'],
    cmd: (o) => [process.execPath, join(o.dir, 'build', 'index.js')]
  },
  horoscope: {
    paused: true,
    name: '星座運勢（GBcui）',
    repo: 'https://github.com/GBcui/horoscope-serve',
    port: 8802, dirEnv: 'WARMTH_HOROSCOPE_DIR', entry: join('dist', 'index.js'), keys: [],
    need: ['Node.js，npm ci（prepare 會一起編譯）'],
    cmd: (o) => [process.execPath, join(o.dir, 'dist', 'index.js')]
  },
  spotify: {
    name: 'Spotify（varunneal/spotify-mcp，社群）',
    repo: 'https://github.com/varunneal/spotify-mcp',
    port: 8803, dirEnv: 'WARMTH_SPOTIFY_DIR', entry: join('src', 'spotify_mcp', '__init__.py'), venv: true,
    keys: ['SPOTIFY_CLIENT_ID', 'SPOTIFY_CLIENT_SECRET', 'SPOTIFY_REDIRECT_URI'],
    need: ['uv sync --python 3.12', 'Spotify Premium，先開啟播放器', 'Spotify 開發者設定與 SPOTIFY_REDIRECT_URI 都填同一個本機回呼，例如 http://127.0.0.1:8888/callback'],
    cmd: (o) => [o.py, '-c', 'from spotify_mcp import main; main()'],
    env: (o) => {
      // Spotipy 的內建 OAuth 伺服器只聽 IPv4 本機埠，其他網址會改從 stdin 讀授權碼，與 MCP 共用的 stdin 衝突。
      const match = /^http:\/\/127\.0\.0\.1:(\d+)(?:\/[^?#\s]*)?$/.exec(o.env.SPOTIFY_REDIRECT_URI);
      if (!match || Number(match[1]) < 1 || Number(match[1]) > 65535) {
        return 'SPOTIFY_REDIRECT_URI 需要帶埠的本機回呼網址，例如 http://127.0.0.1:8888/callback';
      }
      return {};
    },
    check: (dir) => existsSync(join(dir, '.cache')) ? '' : '第一次使用請在本機瀏覽器授權。Spotify 會把登入憑證存到專案資料夾的 .cache，請勿分享'
  },
  'wechat-moments': {
    name: '微信朋友圈（geminiwen，僅 macOS）',
    repo: 'https://github.com/geminiwen/mcp-wechat-moments',
    port: 8804, dirEnv: 'WARMTH_WECHAT_MOMENTS_DIR', entry: join('src', 'moments', 'server.py'), os: 'darwin', venv: true, keys: [],
    need: ['macOS 電腦版微信、brew install cliclick、輔助使用權限', "uv venv --python 3.12 && uv pip install 'mcp<2'", '僅填入草稿，最後請自己確認發佈'],
    // 上游 pyproject.toml 的 urls 格式使新版 setuptools 無法安裝。從原始碼載入，避開 main() 額外印出的 OK。
    cmd: (o) => [o.py, '-c', 'from src.moments.server import mcp; mcp.run()'],
    env: () => ({ AUTO_PUBLISH: 'false' }),
    check: () => '操作已登入的微信視窗，已停用自動發佈。請在微信核對內容和可見範圍'
  },
  'qq-bot': {
    name: 'QQ Bot（natsume37/qq-bot-mcp）',
    repo: 'https://github.com/natsume37/qq-bot-mcp',
    port: 8805, dirEnv: 'WARMTH_QQ_BOT_DIR', entry: join('qq_bot_mcp', 'cli.py'), venv: true,
    keys: ['qq_bot_id', 'qq_bot_appsecret'], dotenv: true,
    need: ['uv sync --python 3.12 --no-dev', 'QQ 開放平台機器人憑證，或填入該專案的 .env（會優先使用）'],
    cmd: (o) => [o.py, '-m', 'qq_bot_mcp.cli', '--mode', 'all']
  },
  'telppa-qqbot': {
    name: 'QQBot 好友私訊（telppa/QQBot ＋ NapCat，非官方）',
    repo: 'https://github.com/telppa/QQBot',
    port: 8808, keys: ['WARMTH_QQ', 'WARMTH_NAPCAT_TOKEN', 'WARMTH_QQ_FRIENDS'],
    need: ['填入登入帳號和允許的好友 QQ 號，多位好友用逗號分隔', '本機 NapCat 正向 WebSocket（預設 3001）',
      '選填：Windows 設 WARMTH_QQBOT_DIR 直接使用原庫與 AutoHotkey v1.1，未設時用 Node.js 22 以上直連'],
    cmd: () => [process.execPath, join(HERE, 'qqbot.mjs')],
    env: ({ env, platform, token }) => {
      if (token && !token.trim()) return '請填入橋接器 Token';
      if (token.trim() === env.WARMTH_NAPCAT_TOKEN.trim()) return '橋接器和 NapCat 請使用不同的 Token';
      try { qqConfig(env); } catch (e) { return e.message; }
      const extra = {};
      for (const key of ['WARMTH_NAPCAT_PORT', 'WARMTH_QQ_IMAGE_HOSTS']) if (env[key]) extra[key] = env[key];
      if (env.WARMTH_QQBOT_DIR) {
        if (platform !== 'win32') return 'AutoHotkey 版只支援 Windows，其他系統請取消 WARMTH_QQBOT_DIR 改用 Node.js 直連';
        const dir = resolve(env.WARMTH_QQBOT_DIR);
        if (!existsSync(join(dir, 'Lib', 'NapCat.ahk'))) return 'WARMTH_QQBOT_DIR 裡找不到 Lib/NapCat.ahk';
        extra.WARMTH_QQBOT_DIR = dir;
        if (env.WARMTH_AUTOHOTKEY) extra.WARMTH_AUTOHOTKEY = env.WARMTH_AUTOHOTKEY;
      }
      return extra;
    }
  },
  baidu: {
    name: '百度地圖（官方 Python 版）',
    repo: 'https://github.com/baidu-maps/mcp',
    port: 8806, dirEnv: 'WARMTH_BAIDU_DIR', entry: join('src', 'mcp_server_baidu_maps', '__main__.py'), venv: true,
    keys: ['BAIDU_MAPS_API_KEY'],
    need: ['WARMTH_BAIDU_DIR 指向倉庫裡的 src/baidu-map/python', "在那裡執行 uv venv --python 3.12 && uv pip install . 'mcp<2'", '百度地圖開放平台的服務端 AK'],
    // httpx 的 INFO 會把帶有 AK 的整段網址印出來，先把日誌調成 WARNING。
    cmd: (o) => [o.py, '-c', 'import logging; logging.basicConfig(level=logging.WARNING); from mcp_server_baidu_maps import main; main()']
  },
  xiaohongshu: {
    name: '小紅書（xpzouying/xiaohongshu-mcp，社群）',
    repo: 'https://github.com/xpzouying/xiaohongshu-mcp',
    port: 8807, keys: ['WARMTH_XIAOHONGSHU_TOKEN'],
    need: ['先啟動 http://127.0.0.1:18060/mcp 並設定 AUTH_TOKEN', 'WARMTH_XIAOHONGSHU_TOKEN 填同一組上游金鑰，與橋接器金鑰分開'],
    cmd: () => [process.execPath, join(HERE, 'xiaohongshu.mjs')]
  },
  // ---------- 微信桥（2026-12-15 讀過 npm 上 weixin-bridge-mcp 0.2.9 的原始碼，沒有執行）：走微信 iLink（ClawBot），社群寫的、非官方 ----------
  // 角色讀得到的是你傳給「小桥」那個 ClawBot 對話的訊息，不是你跟朋友的聊天。它的工作台、續聊 Codex（weixin-bridge-conversation）是給
  // Codex／Cursor 用的，餘溫用不到：工作台預設關掉（WX_BRIDGE_AUTO_WORKSPACE=0），不然它會把你電腦上的頁面用 trycloudflare.com 開成公開網址。
  'weixin-bridge': {
    name: '微信桥（joinwell52-AI/weixin-bridge，iLink ClawBot，社群／非官方）',
    repo: 'https://github.com/joinwell52-AI/weixin-bridge',
    port: 8809, dirEnv: 'WARMTH_WXBRIDGE_DIR', entry: WXB_ENTRY, install: 'npm install weixin-bridge-mcp@' + WXB_VERSION,
    // 社群寫的套件：只給基本執行環境，加上你自己設的 WX_ 開頭設定（它的設定、token 都叫 WX_…），別台服務的金鑰、Cookie 都不給
    keys: [],
    need: ['Node.js 22.13 以上（它用 node:sqlite）', '找一個資料夾跑 npm install weixin-bridge-mcp@' + WXB_VERSION + '（餘溫讀過的是這一版）', '第一次要掃碼：連上之後在萬物互聯跑 weixin_connect（只有你自己能按），電腦上會開掃碼頁'],
    // 直接用 node 跑它的入口：npx 在 Windows 是 .cmd，橋接器（不經 shell）啟動不了
    cmd: (o) => [process.execPath, join(o.dir, WXB_ENTRY)],
    env: (o) => {
      if (!atLeast(o.node, '22.13')) return '要 Node.js 22.13 以上（它用 node:sqlite），你現在跑的是 ' + o.node;
      const own = {};
      for (const [k, v] of Object.entries(o.env)) if (/^WX_/.test(k) && v != null && v !== '') own[k] = v;
      return { WX_BRIDGE_AUTO_WORKSPACE: '0', WX_BRIDGE_HOST_NAME: '餘溫', ...own };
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

// 同時啟動多台時，各台不能拿到其他服務的金鑰。舊服務保留自訂環境，扣掉這批新憑證。
const serviceKeys = new Set(Object.values(SERVICES).flatMap((s) => s.keys || []).map((k) => k.toUpperCase()));
const runtimeKeys = new Set([
  'PATH', 'PATHEXT', 'HOME', 'USER', 'USERPROFILE', 'HOMEDRIVE', 'HOMEPATH', 'SYSTEMROOT', 'WINDIR', 'COMSPEC',
  'APPDATA', 'LOCALAPPDATA', 'TMPDIR', 'TEMP', 'TMP', 'LANG', 'LANGUAGE', 'LC_ALL', 'LC_CTYPE',
  'DISPLAY', 'WAYLAND_DISPLAY', 'DBUS_SESSION_BUS_ADDRESS', 'XDG_RUNTIME_DIR', 'XDG_CACHE_HOME', 'XDG_CONFIG_HOME',
  'BROWSER', 'PLAYWRIGHT_BROWSERS_PATH', 'HTTP_PROXY', 'HTTPS_PROXY', 'NO_PROXY', 'ALL_PROXY', 'SSL_CERT_FILE',
  'SSL_CERT_DIR', 'REQUESTS_CA_BUNDLE', 'NODE_EXTRA_CA_CERTS', 'NODE_USE_SYSTEM_CA', 'NODE_USE_ENV_PROXY', 'WARMTH_BRIDGE_TOKEN'
]);
export function bridgeEnv(service, env) {
  const keys = SERVICES[service.key].keys;
  const pass = {};
  for (const [k, v] of Object.entries(env)) {
    const upper = k.toUpperCase();
    if (/^DOUYIN_COOKIE(_PATH)?$/.test(upper) && service.key !== 'douyin2') continue;
    if (keys ? runtimeKeys.has(upper) : !serviceKeys.has(upper)) pass[k] = v;
  }
  for (const k of keys || []) if (env[k] != null) pass[k] = env[k];
  return { ...pass, ...service.env };
}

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
    const s = Object.hasOwn(SERVICES, n) && SERVICES[n];
    if (!s) { errors.push('不認得「' + n + '」，可用的有：' + Object.keys(SERVICES).join('、')); continue; }
    if (s.paused) continue;
    if (s.os && s.os !== platform) { errors.push(n + '：只能在 ' + (s.os === 'darwin' ? 'macOS' : 'Windows') + ' 上跑（它操作的是電腦版微信的視窗）'); continue; }
    let abs = '';
    if (s.dirEnv) {
      const dir = env[s.dirEnv];
      if (!dir) { errors.push(n + '：先設定 ' + s.dirEnv + '（' + (s.install ? '你跑 ' + s.install : '你 clone ' + s.repo) + ' 的資料夾）'); continue; }
      abs = resolve(dir);
      if (!existsSync(join(abs, s.entry))) { errors.push(n + '：' + abs + ' 裡找不到 ' + s.entry + (s.install ? '（先在那個資料夾跑 ' + s.install + '）' : '')); continue; }
    }
    const missing = (s.keys || []).filter((k) => !String(env[k] || '').trim());
    if (missing.length && !(s.dotenv && existsSync(join(abs, '.env')))) {
      errors.push(n + '：先設定 ' + missing.join('、') + (s.dotenv ? '（也能填在它的 .env）' : ''));
      continue;
    }
    // Windows 上通常只有 python（python3 會打開 Microsoft Store 的空殼）
    const py = env.WARMTH_PYTHON || (s.venv && abs && venvPy(abs)) || (platform === 'win32' ? 'python' : 'python3');
    const o = { dir: abs, py, env, platform, token, node };
    const extra = s.env ? s.env(o) : {};
    if (typeof extra === 'string') { errors.push(n + '：' + extra); continue; }
    const warn = s.check ? s.check(abs, o) : '';
    const args = [BRIDGE, '--port', String(s.port)];
    if (n === 'douyin2') args.push('--douyin-browser-login');
    if (ti >= 0 && token) args.push('--token', token);  // 用環境變數提供的 token 不寫進程序命令列
    if (s.timeout) args.push('--timeout', String(s.timeout));
    args.push('--', ...s.cmd(o));
    out.push({ key: n, name: s.name, port: s.port, cwd: abs || process.cwd(), args, env: extra, warn, url: 'http://localhost:' + s.port + '/mcp' });
  }
  if (!out.length && !errors.length) errors.push('指定的服務已暫停接入');
  if (!token) errors.push('沒有 token：用 --token 或 WARMTH_BRIDGE_TOKEN 設一組（萬物互聯裡那台 Server 的 Bearer Token 填同一組）');
  return { list: out, errors, token: !!token };
}

function main() {
  const argv = process.argv.slice(2);
  if (argv.includes('--list')) {
    for (const [k, s] of Object.entries(SERVICES)) if (!s.paused) console.log(`${k.padEnd(13)} ${s.name}\n              埠 ${s.port}${s.dirEnv ? ' · ' + s.dirEnv : ''} · ${s.repo}\n              需要：${[...(s.keys || []), ...s.need].join('、')}`);
    return;
  }
  const p = plan(argv, process.env);
  if (p.errors.length) { p.errors.forEach((e) => console.error('✗ ' + e)); process.exit(2); }
  for (const s of p.list) {
    if (s.warn) console.error('! ' + s.key + '：' + s.warn);
    const child = spawn(process.execPath, s.args, { cwd: s.cwd, stdio: ['ignore', 'inherit', 'inherit'], env: bridgeEnv(s, process.env) });
    child.on('exit', (code) => console.error(`${s.key} 結束了（${code}）`));
    console.log(`✓ ${s.name}\n  萬物互聯 → MCP Server → 新增：Streamable HTTP · 瀏覽器直連 · ${s.url} · Bearer Token 填你的 token`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
