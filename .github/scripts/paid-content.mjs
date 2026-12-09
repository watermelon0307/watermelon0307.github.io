// 付費劇本「買了才看得到」的部分（幕後設定、說書規則、開場、建議行動、結局條件）→ JSON
// 給 .github/workflows/backend-deploy.yml 的 paid_content: seed 用：從某個 commit 的 os/script-card.js 讀出來，交給 psql 寫進 warmth_paid_content。
//
// 用法：node .github/scripts/paid-content.mjs <script-card.js 的路徑> <範例 id>
// 內容只寫到標準輸出（workflow 直接存成暫存檔交給 psql）；標準錯誤只印字數。
// GitHub Actions 的執行紀錄是公開的，所以這支程式絕對不能把內容印到紀錄裡。
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const [file, id] = process.argv.slice(2);
if (!file || !id) { console.error('用法：node paid-content.mjs <script-card.js> <範例 id>'); process.exit(2); }

const sandbox = {};
vm.runInNewContext(readFileSync(file, 'utf8'), { window: sandbox }, { filename: 'script-card.js', timeout: 5000 });
const K = sandbox.WarmthScript;
const s = K && Array.isArray(K.SAMPLES) ? K.SAMPLES.find((x) => x && x.id === id) : null;
if (!s) { console.error('這個 commit 的 script-card.js 裡沒有範例：' + id); process.exit(1); }

const c = s.card || {};
const pack = {
  secret: String(s.secret || ''),
  rules: String(c.rules || ''),
  opening: String(c.opening || ''),
  first: Array.from(c.first || [], String),
  endings: Array.from(c.endings || [], (e) => ({ name: String(e.name || ''), cond: String(e.cond || '') })),
};
const len = (t) => Array.from(t).length;
if (!pack.secret || !pack.rules || !pack.opening || !pack.endings.length || pack.endings.some((e) => !e.name || !e.cond)) {
  console.error('內容不完整（幕後設定、說書規則、開場或結局條件有缺），不寫入。這個 commit 的 ' + id + ' 可能已經是拿掉內容之後的版本。');
  process.exit(1);
}
console.error('讀到 ' + id + '：幕後設定 ' + len(pack.secret) + ' 字、說書規則 ' + len(pack.rules) + ' 字、開場 ' + len(pack.opening) + ' 字、建議行動 ' + pack.first.length + ' 個、結局 ' + pack.endings.length + ' 個（都有條件）');
process.stdout.write(JSON.stringify(pack));
