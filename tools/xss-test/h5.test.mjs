#!/usr/bin/env node
/* 審計 H5：別人做的內容（劇本檔、角色名字、市集標籤、記帳備份、錯誤訊息）放進 HTML 前都要跳脫
   ・劇本封面：只收整段 base64 的圖；放進 style="…" 的值不能有雙引號（以前的 url("…") 會把屬性提早關掉，封面從來沒顯示）
   ・幾個以前直接接字串的地方，原本的寫法不能回來
   ・有 Playwright 的話，在真的瀏覽器裡確認新的封面寫法會畫出圖、舊的不會
   記帳備份的匯入另外測：tools/ledger-test/import.test.mjs
   用法：node tools/xss-test/h5.test.mjs */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const src = (p) => readFileSync(join(ROOT, p), 'utf8');
let fail = 0, pass = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  ✗ ' + m); } };

// 1. 劇本封面
const ctx = { console }; ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(src('os/script-card.js'), ctx, { filename: 'script-card.js' });
const K = ctx.WarmthScript;
const GOOD = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const EVIL = GOOD + '") center; x:url("x"><img src=x onerror=alert(1)>';
ok(K.norm({ cover: GOOD }).cover === GOOD, '正常的封面留著');
ok(K.norm({ cover: EVIL }).cover === '', '後面接了東西的封面不收');
ok(K.norm({ cover: 'data:image/svg+xml;base64,PHN2Zz4=' }).cover === '', 'svg 封面不收');
ok(K.norm({ cover: GOOD + '\n' }).cover === '', '換行也不收（跟資料庫一樣）');
ok(!K.cover({ cover: GOOD }).bg.includes('"'), '封面的 background 沒有雙引號（放得進 style="…"）');
ok(!/url/.test(K.cover({ cover: EVIL }).bg), '沒整理過的封面直接給 cover() 也不會用');
ok(/^radial-gradient/.test(K.cover({ hue: 10 }).bg), '沒有封面時畫漸層');

// 2. 以前直接接字串的地方
const guards = [
  ['ops/ops-market.js', "return '#' + t;", '市集標籤要跳脫'],
  ['os/dream.js', "(mine ? '你說的' : c.name + '說的')", '夢境的角色名字（aria-label）要跳脫'],
  ['yw-cohab.js', '生活摩擦・${character.name}', '同居摩擦的角色名字要跳脫'],
  ['index.app.js', '啟動失敗：${String(e?.message ?? e)}<br>', '啟動失敗的錯誤訊息要跳脫'],
  ['os/script-card.js', "/^data:image\\/(webp|jpeg|png);base64,/.test(", '劇本封面不能只檢查開頭'],
  ['os/ledger-data.js', "/^data:image\\//.test(p.data)", '記帳照片不能只檢查開頭']
];
for (const [p, bad, m] of guards) ok(!src(p).includes(bad), m + '（' + p + '）');
for (const p of ['ops/ops-forum.js', 'ops/ops-gift.js', 'ops/ops-lib.js', 'ops/ops-market.js', 'ops/ops-monitor.js', 'ops/ops-scr.js', 'ops/ops-pages.js', 'ops/ops-codes.js'])
  ok(!/function esc\(s\) \{ return [A-Z] \? [A-Z]\.esc\(s\) : String\(s\); \}/.test(src(p)), '後台的 esc 備用版也要跳脫（' + p + '）');

// 3. 真的瀏覽器：封面畫得出來
let pw = null;
for (const p of ['playwright', process.env.PLAYWRIGHT_MODULE, '/opt/node-tools/node_modules/playwright/index.mjs']) {
  if (!p) continue;
  try { pw = await import(p.startsWith('/') ? pathToFileURL(p).href : p); break; } catch (e) { /* 換下一個 */ }
}
if (!pw) console.log('  （沒有 Playwright，略過瀏覽器檢查）');
else {
  const chromium = pw.chromium || (pw.default && pw.default.chromium);
  const b = await chromium.launch();
  const page = await b.newPage();
  const oldBg = 'url("' + GOOD + '") center / cover no-repeat', newBg = K.cover({ cover: GOOD }).bg;
  await page.setContent('<span id="o" style="background:' + oldBg + '">a</span><span id="n" style="background:' + newBg + '">b</span>' +
    '<span id="e" style="background:' + K.cover({ cover: EVIL }).bg + '">c</span>');
  const r = await page.evaluate(() => ({ o: getComputedStyle(document.getElementById('o')).backgroundImage, n: getComputedStyle(document.getElementById('n')).backgroundImage, img: document.querySelectorAll('img').length }));
  ok(r.n.startsWith('url("data:image/png'), '新的寫法：封面圖畫得出來（' + r.n.slice(0, 30) + '）');
  ok(!r.o.includes('data:image'), '舊的寫法：封面圖畫不出來（證明以前的問題：' + r.o.slice(0, 30) + '）');
  ok(r.img === 0, '惡意封面沒有變成 <img>');
  await b.close();
}

console.log(fail ? `\nH5 跳脫：${pass} 項通過、${fail} 項失敗` : `H5 跳脫：${pass} 項通過`);
process.exit(fail ? 1 : 0);
