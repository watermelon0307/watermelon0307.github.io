#!/usr/bin/env node
/*
 * 把倉庫根目錄的網站複製到 native/www，給 Capacitor 打包進 App。
 *
 * 為什麼用「排除清單」而不是「白名單」：
 *   網站的頁面會在執行時才去載入很多檔案（os/ 底下的畫面、assets/ 的 3D 模型、os/abyss-*.mp3 的開場音樂…），
 *   白名單漏一個 App 裡就壞一個畫面；排除清單只拿掉「確定不是網站執行時會用到」的東西，比較不會漏。
 *
 * 排除的東西與理由：
 *   preview/        以前的第二份副本，現在只剩轉址頁，App 用不到
 *   native/         App 專案自己，只另外複製原生 App 的入口 native/launch.html
 *   docs/           說明文件，App 執行用不到
 *   tools/          Blender 建模腳本、測試腳本、本機伺服器原始碼——只在開發時用
 *   supabase/       雲端函式的原始碼，部署在 Supabase，不在手機上跑
 *   music-server/   網易雲雲端播放器的伺服器（Docker），不在手機上跑
 *   connect-local/xhs/ 下的桌面平台執行檔由桌面部署包直接從網站下載，手機只保留說明、部署包及授權。
 *   ops/            營運後台（管理員用的網頁），App 用不到；放進 App 只會多一個不必要的管理介面
 *   deploy/         自架伺服器的部署腳本與設定（Docker Compose、Caddy、信件範本），不在手機上跑
 *   .github/ .git/ .claude/ .preview/ node_modules/   版本控制、CI、開發工具的資料
 *   根目錄的 HANDOVER.md、ROADMAP.md、README.md、render.yaml   開發文件與部署設定
 *   任何位置的 *.py、*.sh、Dockerfile、Caddyfile、README.md、report.json（Blender 建模報告）、.gitignore
 *   保留 THIRD_PARTY_NOTICES.md 與字型授權（os/fonts/OFL-*.txt）——第三方授權要跟著 App 走。
 *
 * 只複製 git 有在追蹤的檔案（git ls-files），所以本機測試時留下的暫存檔不會被包進 App；
 * 沒有 git（例如下載 zip）時改成直接走訪資料夾，套用同一份排除清單。
 *
 * 另外只放進 App 的（不在倉庫、不在網站上）：
 *   vendor/tesseract/   螢幕感知在裝置上辨識文字用的 tesseract.js（約 12 MB，來自 native/node_modules，版本鎖在 package-lock.json）。
 *                       網站版從 jsDelivr 載（加 SRI）；App 版一律用這份，WebView 裡不從網路載任何會碰到螢幕畫面的程式碼。
 *
 * 用法：node scripts/copy-web.mjs        （在 native/ 底下）
 *       node scripts/copy-web.mjs --dry  只列出會複製多少，不寫檔
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const NATIVE = path.resolve(HERE, '..');
const ROOT = path.resolve(NATIVE, '..');
const OUT = path.join(NATIVE, 'www');
const DRY = process.argv.includes('--dry');

const SKIP_TOP_DIRS = new Set([
  '.git', '.github', '.claude', '.preview', 'node_modules',
  'native', 'preview', 'docs', 'tools', 'supabase', 'music-server', 'ops', 'deploy', 'phone_mcp',
]);
const SKIP_TOP_FILES = new Set([
  'HANDOVER.md', 'ROADMAP.md', 'README.md', 'CLAUDE.md', 'render.yaml', '.gitignore', '.nojekyll',
]);
const SKIP_ANY_NAME = new Set(['Dockerfile', 'Caddyfile', 'README.md', 'report.json', '.gitignore', '.dockerignore', '.DS_Store', 'Thumbs.db']);
const SKIP_ANY_EXT = new Set([
  '.py', '.sh', '.pyc', '.blend', '.blend1', '.psd', '.map', '.bat', '.cmd', '.ps1',
  '.pem', '.p8', '.p12', '.pfx', '.key', '.jks', '.keystore', '.cer', '.mobileprovision',
  '.provisionprofile', '.xcuserstate', '.ipa', '.apk', '.aab',
]);
// Only the two public desktop companion downloads are used by the web client.
// Never nest a local TestFlight export or backup in a subsequent build.
const PUBLIC_PACKAGES = new Set(['connect-local/warmth-connect.zip', 'oc-studio/oc-bridge.zip']);

// 網站一定要有的檔案：少了就是排除清單寫錯，直接失敗，不要做出一個打不開的 App
// 延後載入的頁面不會出現在首頁。複製前和成品驗收共用同一份必要檔案清單。
const offlineAssets = JSON.parse(fs.readFileSync(path.join(HERE, 'offline-assets.json'), 'utf8'));
const LAUNCH = 'native/launch.html';
const MUST_HAVE = [
  LAUNCH,
  ...Object.values(offlineAssets).flat(),
  'index.html', 'index.app.js', 'index.app.css', 'yw-sqlite.wasm', 'manifest.webmanifest', 'warmth-os.js', 'warmth-os.css',
  'yw-native-runtime.js', 'yw-native.css', 'yw-screen.js', 'yw-screen.css',
  // 帳號隔離、同步和離線還原要一起進入手機副本。
  'intro/index.html', 'intro/auth-more.js',
  'sw.js', 'yw-idn.js', 'yw-lock.js', 'yw-cloud-save.js',
  'yowen-supabase.js', 'yowen-auth-config.js', 'vendor/supabase-js.2.119.2.js',
  'os/adapters.js', 'os/Main.dc.html', 'os/screen-chat.js', 'icons/icon-512.png',
  // 角色休息與解鎖申請由擴充工具授權，手機版和網頁版共用同一套介面。
  'os/chat-tools.js', 'os/chat-tools-ui.js', 'os/chat-tools.css', 'os/settings-hub.js',
  // Mobile MCP discovery, account-specific credentials, forms and tool validation.
  'os/Connect.html', 'os/connect.js', 'os/connect-mobile.js', 'os/connect-rest.js', 'os/rest-tools.mjs', 'os/connect.css', 'os/didi.js',
  'os/mcp.js', 'os/mcp-vault.js', 'os/mcp-cards.js', 'os/mcp-agent.js', 'os/flow/schema.mjs', 'os/flow/graph.mjs',
  // 「這台手機」（YWDevice）：核心＋各平台轉接檔；App 版的分享進來、收件匣在 yw-device-iphone.js
  'yw-device.js', 'yw-device-android.js', 'yw-device-ios.js', 'yw-device-iphone.js', 'yw-device-web.js',
  // 感知（她的生活有動靜才叫醒 TA）：核心、採集端（原生外掛 WarmthPercept 的網頁那一側）、感知頁
  'yw-percept.js', 'yw-percept-collect.js', 'os/Percept.html', 'os/liquid-glass.js', 'os/liquid-glass.css',
  // WARMTH Remote：工具登記表＋閘門＋執行迴圈（原生做法在 WarmthDevice 外掛的 controlStatus／controlRun）
  'yw-phone-tools.js', 'os/remote-link.js', 'os/phone-agent.js', 'os/PhoneAgent.html', 'os/phone-agent-page.js', 'os/remote-page.js',
];

function keep(rel) {
  const parts = rel.split('/');
  if (parts.some(p => p.startsWith('.') || p.endsWith('.xcarchive') || p === 'xcuserdata')) return false;
  if (rel.toLowerCase().endsWith('.zip') && !PUBLIC_PACKAGES.has(rel)) return false;
  if (rel === 'ncm_web/docker-compose.yml') return false;
  if (parts.length > 1 && SKIP_TOP_DIRS.has(parts[0])) return false;
  if (parts.length === 1 && (SKIP_TOP_FILES.has(parts[0]) || SKIP_TOP_DIRS.has(parts[0]))) return false;
  if (rel.startsWith('connect-local/xhs/') && rel.endsWith('.gz')) return false;
  const name = parts[parts.length - 1];
  if (SKIP_ANY_NAME.has(name)) return false;
  if (SKIP_ANY_EXT.has(path.extname(name).toLowerCase())) return false;
  return true;
}

function listTracked() {
  try {
    const out = execFileSync('git', ['-C', ROOT, 'ls-files', '-z', '--cached'], { encoding: 'buffer', maxBuffer: 64 * 1024 * 1024 });
    const files = out.toString('utf8').split('\0').filter(Boolean);
    // 也收進「新增了、還沒提交」的網站檔案（git add 過的已經在 --cached 裡；這裡補 untracked 但沒被 .gitignore 擋的）
    const extra = execFileSync('git', ['-C', ROOT, 'ls-files', '-z', '--others', '--exclude-standard'], { encoding: 'buffer', maxBuffer: 64 * 1024 * 1024 });
    for (const f of extra.toString('utf8').split('\0').filter(Boolean)) files.push(f);
    return { via: 'git', files: [...new Set(files)] };
  } catch {
    const files = [];
    const walk = (dir) => {
      for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        const abs = path.join(dir, ent.name);
        const rel = path.relative(ROOT, abs).split(path.sep).join('/');
        if (ent.isDirectory()) {
          if (!rel.includes('/') && SKIP_TOP_DIRS.has(ent.name)) continue;
          walk(abs);
        } else if (ent.isFile()) files.push(rel);
      }
    };
    walk(ROOT);
    return { via: 'walk', files };
  }
}

const { via, files } = listTracked();
// Native project folders remain excluded. Include only the tiny entry page,
// also when copying from a source archive without a .git directory.
const picked = files.filter(keep).concat(LAUNCH).filter((rel) => {
  try { return fs.statSync(path.join(ROOT, rel)).isFile(); } catch { return false; }   // git 記得但已經刪掉的檔案
});

const missing = MUST_HAVE.filter((f) => !picked.includes(f));
if (missing.length) {
  console.error('[copy-web] 少了網站必要的檔案：' + missing.join('、'));
  process.exit(1);
}

let bytes = 0;
const byTop = new Map();
for (const rel of picked) {
  const size = fs.statSync(path.join(ROOT, rel)).size;
  bytes += size;
  const top = rel.includes('/') ? rel.split('/')[0] + '/' : '(根目錄檔案)';
  byTop.set(top, (byTop.get(top) || 0) + size);
}

// App 專用：tesseract.js（主程式、worker、只要 LSTM 的 wasm 核心、繁中＋英文的 best_int 辨識資料）＋授權
const NM = path.join(NATIVE, 'node_modules');
const TESS = [
  ['tesseract.js/dist/tesseract.min.js', 'tesseract.min.js'],
  ['tesseract.js/dist/worker.min.js', 'worker.min.js'],
  ['tesseract.js/LICENSE.md', 'LICENSE-tesseract.js.md'],
  ['tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'core/tesseract-core-simd-lstm.wasm.js'],
  ['tesseract.js-core/tesseract-core-lstm.wasm.js', 'core/tesseract-core-lstm.wasm.js'],
  ['tesseract.js-core/LICENSE', 'LICENSE-tesseract.js-core.txt'],
  ['@tesseract.js-data/chi_tra/4.0.0_best_int/chi_tra.traineddata.gz', 'lang/chi_tra.traineddata.gz'],
  ['@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', 'lang/eng.traineddata.gz'],
];
const tessMissing = TESS.filter(([src]) => !fs.existsSync(path.join(NM, src))).map(([src]) => src);
if (tessMissing.length) {
  console.error('[copy-web] 找不到 App 要打包的文字辨識檔案（請先在 native/ 執行 npm ci）：' + tessMissing.join('、'));
  process.exit(1);
}
for (const [src] of TESS) {
  const size = fs.statSync(path.join(NM, src)).size;
  bytes += size;
  byTop.set('vendor/tesseract/（App 專用）', (byTop.get('vendor/tesseract/（App 專用）') || 0) + size);
}

if (!DRY) {
  fs.rmSync(OUT, { recursive: true, force: true });
  for (const rel of picked) {
    const dst = path.join(OUT, rel);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(path.join(ROOT, rel), dst);
  }
  for (const [src, rel] of TESS) {
    const dst = path.join(OUT, 'vendor', 'tesseract', rel);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(path.join(NM, src), dst);
  }
  // 上架商店的版本：App 內不開放實體金錢付款（見 yw-native-runtime.js 的 storeBuild、docs/store/review-notes.md）。
  // 只改 native/www 裡的複本，倉庫與網站上的檔案不變。
  if (process.env.WARMTH_STORE_BUILD === '1') {
    const rt = path.join(OUT, 'yw-native-runtime.js');
    fs.writeFileSync(rt, 'window.__YW_STORE_BUILD__ = true;\n' + fs.readFileSync(rt, 'utf8'));
    console.log('[copy-web] 商店版：App 內關閉實體金錢付款入口');
  }
}

const mb = (n) => (n / 1024 / 1024).toFixed(1) + ' MB';
console.log(`[copy-web] ${DRY ? '（試算）' : ''}從 ${via === 'git' ? 'git 追蹤的檔案' : '資料夾'}複製 ${picked.length} 個檔案＋App 專用的文字辨識 ${TESS.length} 個，共 ${mb(bytes)} → ${path.relative(process.cwd(), OUT) || OUT}`);
for (const [top, size] of [...byTop.entries()].sort((a, b) => b[1] - a[1])) console.log(`  ${top.padEnd(26)} ${mb(size)}`);
