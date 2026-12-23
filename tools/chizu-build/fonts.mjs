// 產生 chizu/fonts/ui.css（Inter、JetBrains Mono）與 chizu/fonts/noto.css（Noto Sans TC，依字元分片，用到才下載）。
// 用法：在暫存資料夾 npm i @fontsource-variable/{inter,jetbrains-mono,noto-sans-tc}，再跑 node tools/chizu-build/fonts.mjs <node_modules 路徑>
import { readFileSync, writeFileSync, copyFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const src = join(process.argv[2] || 'node_modules', '@fontsource-variable'), out = new URL('../../chizu/fonts/', import.meta.url).pathname;
const faces = (pkg, css) => [...readFileSync(join(src, pkg, css), 'utf8').matchAll(/src: url\(\.\/files\/([^)]+)\)[^;]*;\s*unicode-range: ([^;]+);/g)].map(([, file, range]) => ({ file, range }));
const face = (name, weight, url, range) => `@font-face{font-family:'${name}';font-style:normal;font-display:swap;font-weight:${weight};src:url(${url}) format('woff2');unicode-range:${range}}`;

mkdirSync(join(out, 'ui'), { recursive: true });
const list = [];
// 刪節號、破折號、間隔號留給中文字體畫，才會置中、佔滿兩格
const LATIN = 'U+0000-00B6,U+00B8-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2002-2012,U+2018-201F,U+2022,U+2030-203A,U+2044,U+20AC,U+2122,U+2190-2193,U+2212,U+2215';
for (const [pkg, name, short] of [['inter', 'Inter', 'inter'], ['jetbrains-mono', 'JetBrains Mono', 'mono']]) for (const { file, range } of faces(pkg, 'index.css')) {
  const ext = file.includes('-latin-ext-'); if (!ext && !file.includes('-latin-wght')) continue;
  const to = `ui/${short}${ext ? '-ext' : ''}.woff2`; copyFileSync(join(src, pkg, 'files', file), join(out, to));
  list.push(face(name, pkg === 'inter' ? '100 900' : '100 800', to, ext ? range : LATIN));
}
writeFileSync(join(out, 'ui.css'), `/* 介面英文 Inter、數字與程式碼 JetBrains Mono（皆為 SIL OFL 1.1）。由 tools/chizu-build/fonts.mjs 產生 */\n${list.join('\n')}\n`);

const dir = join(out, 'noto'); mkdirSync(dir, { recursive: true }); for (const f of readdirSync(dir)) rmSync(join(dir, f));
// 拉丁字母交給 Inter，這裡只留中文、日文假名與符號
const cjk = faces('noto-sans-tc', 'index.css').filter((f) => !/-(latin|latin-ext|cyrillic|vietnamese)-wght/.test(f.file));
const rows = cjk.map(({ file, range }) => { const id = file.match(/noto-sans-tc-(.+)-wght/)[1].replace(/[^\w]/g, ''); copyFileSync(join(src, 'noto-sans-tc/files', file), join(dir, id + '.woff2')); return face('Noto Sans TC', '100 900', `noto/${id}.woff2`, range); });
writeFileSync(join(out, 'noto.css'), `/* 介面中文 Noto Sans TC（SIL OFL 1.1），瀏覽器只會下載畫面上用到的分片。由 tools/chizu-build/fonts.mjs 產生 */\n${rows.join('\n')}\n`);
console.log(`Inter／JetBrains Mono ${list.length} 個檔、Noto Sans TC ${rows.length} 個分片`);
