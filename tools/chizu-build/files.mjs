// 產生 chizu/files.js：離線用的檔案清單（路徑 → 內容雜湊）。改過 chizu/ 裡的檔案後要重跑；--check 只檢查有沒有過期。
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { makePacks } from './offline-packs.mjs';
import { startIcons } from './start-icons.mjs';
import { join, relative } from 'node:path';
const dir = new URL('../../chizu/', import.meta.url).pathname, out = join(dir, 'files.js'), list = {};
const skip = (p) => /^(_proto\/|files\.js$|sw\.js$|vendor\/licenses\/|fonts\/.*\.woff2$)|\.(md|ts|map)$/.test(p);
const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) { const f = join(d, e.name), p = relative(dir, f); if (e.isDirectory()) walk(f); else if (!skip(p) && !e.name.startsWith('.')) list[p] = createHash('sha256').update(readFileSync(f)).digest('hex').slice(0, 10); } };
startIcons(dir, process.argv.includes('--check'));
walk(dir);
// 這幾個檔案和餘溫共用。第一次進入離線模式也需要相同帳號分區、讀寫試算表和顯示 3D。
// 有些帳單使用預先定義的 CID 字型。斷網後也要能將字碼對回中文。
const cmap='../vendor/pdfjs/cmaps/';
const maps=readdirSync(join(dir,cmap)).filter(f=>f.endsWith('.bcmap')).sort().map(f=>cmap+f);
// 首次載入的字體早於 service worker 啟用。收進小金庫首頁和帳戶用到的
// Inter 與 Noto Sans TC 分片，其他字體繼續按需快取。
const walletFonts=['fonts/ui/inter.woff2', ...[94,110,111,112,113,114,115,116,117,118,119,120,121,122,123]
  .map(i=>'fonts/noto/'+i+'.woff2')];
for(const p of [...walletFonts,...maps,'../yw-idn.js','../yw-hans.js','../vendor/fflate/fflate.umd.js','../vendor/three/three.min.js',
  '../vendor/qrcode-generator/qrcode.js','../vendor/pdfjs/pdf.min.mjs','../vendor/pdfjs/pdf.worker.min.mjs']){
  list[p]=createHash('sha256').update(readFileSync(join(dir,p))).digest('hex').slice(0,10);
}
const packs = makePacks(dir, list, process.argv.includes('--check'));
const v = createHash('sha256').update(JSON.stringify(list) + readFileSync(join(dir, 'sw.js'))).digest('hex').slice(0, 12), text = `// 自動產生（tools/chizu-build/files.mjs），不要手改\nself.FILES = ${JSON.stringify({ v, list, packs }, null, 0).replace(/","/g, '",\n"')};\n`;
if (process.argv.includes('--check')) { if (!existsSync(out) || readFileSync(out, 'utf8') !== text) { console.error('chizu/files.js 過期了：跑 node tools/chizu-build/files.mjs'); process.exit(1); } console.log('chizu/files.js 是最新的'); }
else { writeFileSync(out, text); console.log(`離線清單 ${Object.keys(list).length} 個檔案，版本 ${v}`); }
