// 開機會用到的程式檔先一起下載：把開機要載入的模組（外殼、每個模組的 module.mjs、今日頁）連同它們 import 的檔案列進 index.html，
// 瀏覽器就不必一層一層等。改過 import 之後重跑；接著跑 solo.mjs（小 App 的入口照 index.html 產生）和 files.mjs。
// 用法：node tools/chizu-build/preload.mjs　加 --check 只檢查有沒有跟上
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, normalize, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../../chizu/', import.meta.url)), page = root + 'index.html', check = process.argv.includes('--check');
const list = /LIST = \[([\s\S]*?)\];/.exec(readFileSync(root + 'modules/index.mjs', 'utf8'))[1].match(/[a-z]+/g);
const FROM = /(?:^|[;\n}])\s*(?:import|export)\s+(?:[^'"();]*?\sfrom\s*)?['"](\.[^'"]+)['"]/g;
const seen = new Set(), queue = ['shell/main.mjs', 'modules/today/view.mjs', ...list.map((id) => `modules/${id}/module.mjs`)];
while (queue.length) {
  const f = queue.shift(); if (seen.has(f) || !existsSync(root + f)) continue; seen.add(f);
  for (const m of readFileSync(root + f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(FROM)) queue.push(relative(root, normalize(join(dirname(root + f), m[1]))).replaceAll('\\', '/'));
}
seen.delete('shell/main.mjs');
const tags = [...seen].map((f) => `<link rel="modulepreload" href="${f}">`).join(''), html = readFileSync(page, 'utf8'), mark = '<script type="module" src="shell/main.mjs"></script>';
const next = html.replace(/^<link rel="modulepreload"[^\n]*\n/m, '').replace(mark, () => tags + '\n' + mark);
if (next === html) console.log(`先下載的清單是最新的（${seen.size} 個檔案）`);
else if (check) { console.log('先下載的清單過期了，請重跑 node tools/chizu-build/preload.mjs'); process.exit(1); }
else { writeFileSync(page, next); console.log(`先下載的清單更新了：${seen.size} 個檔案，${Math.round(tags.length / 1024)} KB`); }
