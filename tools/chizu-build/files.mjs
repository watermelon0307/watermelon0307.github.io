// 產生 chizu/files.js：離線用的檔案清單（路徑 → 內容雜湊）。改過 chizu/ 裡的檔案後要重跑；--check 只檢查有沒有過期。
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative } from 'node:path';
const dir = new URL('../../chizu/', import.meta.url).pathname, out = join(dir, 'files.js'), list = {};
// 讀圖的核心與語言資料很大（共 15 MB），用到才下載，另外存（ocr/stock.mjs）
const skip = (p) => /^(_proto\/|files\.js$|sw\.js$|vendor\/licenses\/|vendor\/tesseract\/.*\.(wasm|gz)$|fonts\/.*\.woff2$)|\.(md|ts|map)$/.test(p);
const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) { const f = join(d, e.name), p = relative(dir, f); if (e.isDirectory()) walk(f); else if (!skip(p) && !e.name.startsWith('.')) list[p] = createHash('sha256').update(readFileSync(f)).digest('hex').slice(0, 10); } };
walk(dir);
const v = createHash('sha256').update(JSON.stringify(list) + readFileSync(join(dir, 'sw.js'))).digest('hex').slice(0, 12), text = `// 自動產生（tools/chizu-build/files.mjs），不要手改\nself.FILES = ${JSON.stringify({ v, list }, null, 0).replace(/","/g, '",\n"')};\n`;
if (process.argv.includes('--check')) { if (!existsSync(out) || readFileSync(out, 'utf8') !== text) { console.error('chizu/files.js 過期了：跑 node tools/chizu-build/files.mjs'); process.exit(1); } console.log('chizu/files.js 是最新的'); }
else { writeFileSync(out, text); console.log(`離線清單 ${Object.keys(list).length} 個檔案，版本 ${v}`); }
