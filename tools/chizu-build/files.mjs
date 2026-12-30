// 產生 chizu/files.js：離線用的檔案清單（路徑 → 內容雜湊）。改過 chizu/ 裡的檔案後要重跑；--check 只檢查有沒有過期。
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { printPack } from './print-pack.mjs';
import { makePacks } from './offline-packs.mjs';
import { tcFaces } from './offline-fonts.mjs';
import { startIcons } from './start-icons.mjs';
import { tools } from '../../chizu/modules/ledger/tool-list.mjs';
import { fold } from '../../chizu/text/hans.mjs';
import { join, relative } from 'node:path';
const dir = new URL('../../chizu/', import.meta.url).pathname, out = join(dir, 'files.js'), list = {};
const skip = (p) => /^(_proto\/|files\.js$|sw\.js$|vendor\/licenses\/|fonts\/.*\.woff2$)|\.(md|ts|map)$/.test(p);
const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) { const f = join(d, e.name), p = relative(dir, f); if (e.isDirectory()) walk(f); else if (!skip(p) && !e.name.startsWith('.')) list[p] = createHash('sha256').update(readFileSync(f)).digest('hex').slice(0, 10); } };
startIcons(dir, process.argv.includes('--check'));
walk(dir);
// 影像工具直達頁不受芝芝的離線版控制。剛用過舊版時，瀏覽器還會沿用
// 舊的選單、搜尋和媒體介面。用同一張對照表，讓間接引用也使用相同版本。
function imageEntry() {
  const path = join(dir, '../image-tools/index.html'), source = readFileSync(path, 'utf8');
  const imports = {};
  for (const key of ['shell/main', 'shell/app', 'shell/offline', 'core/entries', 'core/router', 'core/account',
    'core/ui/overlay', 'core/workspace', 'modules/scan/module', 'modules/apps/view', 'modules/chat/media', 'modules/voice/transcript']) {
    const file = key + '.mjs', href = '../chizu/' + file;
    if (!list[file]) throw Error('影像工具缺少 ' + file);
    // start.mjs 在不支援 importmap 的瀏覽器也能以 ?images=1 取得這兩個入口。
    const entry = key === 'shell/main' || key === 'modules/scan/module';
    imports[entry ? href + '?images=1' : href] = href + '?images=' + list[file];
  }
  const map = '\n' + JSON.stringify({ imports }, null, 2) + '\n';
  // CSP 只允許這一段對照表，不開放其他行內程式。
  const policy = "'wasm-unsafe-eval' 'sha256-" + createHash('sha256').update(map).digest('base64') + "'";
  const next = source.replace(/<script type="importmap">[^<]*<\/script>/, '<script type="importmap">' + map + '</script>')
    .replace(/'wasm-unsafe-eval'(?: 'sha256-[\w+/=]+')?/, policy);
  if (!next.includes(map) || !next.includes(policy)) throw Error('影像工具缺少 importmap 或 CSP');
  if (next === source) return;
  if (process.argv.includes('--check')) throw Error('影像工具入口過期，請執行 node tools/chizu-build/files.mjs');
  writeFileSync(path, next);
}
imageEntry();
// 這幾個檔案和餘溫共用。第一次進入離線模式也需要相同帳號分區、讀寫試算表和顯示 3D。
// 有些帳單使用預先定義的 CID 字型。斷網後也要能將字碼對回中文。
const cmap='../vendor/pdfjs/cmaps/';
const maps=readdirSync(join(dir,cmap)).filter(f=>f.endsWith('.bcmap')).sort().map(f=>cmap+f);
// 首頁字型通常早於 worker 啟用，可逐檔沿用瀏覽器的 HTTP 快取。
const homeFonts=['fonts/ui/inter.woff2', ...[94,110,111,112,113,114,115,116,117,118,119,120,121,122,123]
  .map(i=>'fonts/noto/'+i+'.woff2')];
// 卡面、帳戶與帳單欄名在第一次離線編輯時也要能讀，依文案挑出首頁缺少的分片。
const labels=Object.keys(list)
  .filter(p=>/^modules\/ledger\/(?:card[\w-]*|account[\w-]*|book-cover|receipt-photo|home|safe|columns|statements|layouts)\.mjs$/.test(p))
  .map(p=>readFileSync(join(dir,p),'utf8')).join('\n');
// 搜尋可直接輸入簡體字。只取工具箱實際顯示的文字與搜尋對應字，不把關鍵字庫或註解整包收進來。
const toolText=tools.map(({group,name,short,hint})=>group+name+short+hint).join('');
// 第一次斷網開語音頁時，也需要校時、權限與錯誤提示的繁簡字型。保留現有字型分包，避免逐檔請求。
const voiceLabels=Object.keys(list)
  .filter(p=>/^(?:modules\/voice\/[\w-]+|modules\/chat\/voice|core\/speech|ai\/audio)\.mjs$/.test(p))
  .map(p=>readFileSync(join(dir,p),'utf8').replace(/^\s*\/\/.*$/gm,'')).join('\n');
const extraFonts=new Set(tcFaces(labels+toolText+fold(toolText)+voiceLabels+fold(voiceLabels)).map(face=>'fonts/'+face.name).filter(f=>!homeFonts.includes(f)));
// 卡號、外幣符號與匯入欄位也會取用等寬字型和擴展拉丁字集。
for(const file of ['mono','mono-ext','inter-ext'])extraFonts.add('fonts/ui/'+file+'.woff2');
for(const p of [...homeFonts,...extraFonts,...maps,'../yw-idn.js','../yw-hans.js','../vendor/fflate/fflate.umd.js','../vendor/three/three.min.js',
  '../vendor/qrcode-generator/qrcode.js','../vendor/pdfjs/pdf.min.mjs','../vendor/pdfjs/pdf.worker.min.mjs']){
  list[p]=createHash('sha256').update(readFileSync(join(dir,p))).digest('hex').slice(0,10);
}
const packs = makePacks(dir, list, process.argv.includes('--check'), extraFonts);
const {descriptor:reader} = printPack();
// 兩個入口的圖示和啟動畫面相同。只帶各自的開頭，讓離線時能補回其中一頁。
const entryHeads = {};
let body;
for (const page of ['index.html', 'money.html']) {
  const html = readFileSync(join(dir, page), 'utf8'), at = html.indexOf('<body>');
  if (at < 0 || (body && html.slice(at) !== body)) throw Error('芝芝和小金庫的共用 body 不一致，請同步更新入口修復方式。');
  entryHeads[page] = html.slice(0, at);
  body = html.slice(at);
}
const v = createHash('sha256').update(JSON.stringify({list,reader,entryHeads}) + readFileSync(join(dir, 'sw.js'))).digest('hex').slice(0, 12);
const data = JSON.stringify({ v, list, packs, reader, entryHeads }).replace(/","/g, '",\n"').replaceAll('<', '\\u003c');
const text = `// 自動產生（tools/chizu-build/files.mjs），不要手改\nself.FILES = ${data};\n`;
if (process.argv.includes('--check')) { if (!existsSync(out) || readFileSync(out, 'utf8') !== text) { console.error('chizu/files.js 過期了：跑 node tools/chizu-build/files.mjs'); process.exit(1); } console.log('chizu/files.js 是最新的'); }
else { writeFileSync(out, text); console.log(`離線清單 ${Object.keys(list).length} 個檔案，版本 ${v}`); }
