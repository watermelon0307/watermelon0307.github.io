// 測試自己的地基：Node 載到資料層的程序跑完會自己結束；等條件（waitForFunction）沒寫期限也會逾時，不會一直等；開過瀏覽器不留東西。
// 這幾件壞掉時不會有哪一項變紅，只會整個檔案卡到被停掉，所以另外看著。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { withBrowser } from './browser.mjs';

const at = (p) => new URL('../../chizu/' + p, import.meta.url).href;
// 另開一個 Node 載入這些檔案：{ code 結束碼（被停掉是 null）, out, ms }
const load = (files, limit = 20000) => new Promise((done) => {
  const t = Date.now(), p = spawn(process.execPath, ['--input-type=module', '-e', `${files.map((f) => `await import(${JSON.stringify(at(f))});`).join('')} console.log('載好了');`], { stdio: ['ignore', 'pipe', 'pipe'] }); let out = '';
  p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; }); const stop = setTimeout(() => p.kill('SIGKILL'), limit);
  p.on('close', (code) => { clearTimeout(stop); done({ code, out, ms: Date.now() - t }); });
});

test('Node 載到資料層、外殼的分割、同步：載得進來，而且不用人停就自己結束', { timeout: 60000 }, async () => {
  // store 開的 BroadcastChannel 在 Node 會讓程序一直活著：三個「項目都過了、檔案卻不結束」的測試就是這樣卡住的
  const r = await load(['core/store.mjs', 'core/agenda.mjs', 'core/search.mjs', 'core/lang.mjs', 'core/ui.mjs', 'shell/split.mjs', 'shell/capture.mjs', 'sync/index.mjs', 'sync/peer.mjs']);
  assert.match(r.out, /載好了/, r.out.slice(-600)); assert.equal(r.code, 0, `載好之後沒有自己結束（${r.ms} 毫秒後被停掉）`);
});

test('等條件：沒寫期限照這一頁的預設逾時；回 Promise 的條件要真的成立才算', { timeout: 60000 }, () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'phone', path: '/chizu/DEV.md' }); page.setDefaultTimeout(1200);
  const took = async (fn) => { const t = Date.now(); try { await fn(); return ['成立', Date.now() - t]; } catch (e) { return [e.name, Date.now() - t]; } };
  const [a, ms] = await took(() => page.waitForFunction(() => document.querySelectorAll('.nope').length >= 2)); assert.equal(a, 'TimeoutError'); assert.ok(ms >= 1000 && ms < 8000, `沒寫期限的等了 ${ms} 毫秒`);
  assert.equal((await took(() => page.waitForFunction(async () => false)))[0], 'TimeoutError', '一直回「不是」的 Promise 不能算成立');
  // 寫壞的期限當成沒寫：照這一頁的預設（1.2 秒），不是退到 30 秒
  const [b, ms2] = await took(() => page.waitForFunction(() => false, null, { timeout: NaN })); assert.equal(b, 'TimeoutError', '期限寫壞了也不會變成一直等'); assert.ok(ms2 >= 1000 && ms2 < 8000, `期限寫壞的等了 ${ms2} 毫秒`);
  const [c, ms3] = await took(() => page.waitForFunction(() => false, null, { timeout: -5 })); assert.equal(c, 'TimeoutError'); assert.ok(ms3 >= 1000 && ms3 < 8000, `期限是負數的等了 ${ms3} 毫秒`);
  const [d, ms4] = await took(() => page.waitForFunction(() => false, null, { timeout: 2600 })); assert.equal(d, 'TimeoutError'); assert.ok(ms4 >= 2500, `自己寫 2.6 秒的只等了 ${ms4} 毫秒：寫了期限就照寫的，不是照頁面預設`);
  assert.equal((await took(() => page.waitForFunction(async () => { await new Promise((r) => setTimeout(r, 60)); return (window.asked = (window.asked || 0) + 1) >= 3; }, null, { timeout: 6000 })))[0], '成立'); assert.ok((await page.evaluate(() => window.asked)) >= 3);
  assert.equal((await took(() => page.waitForFunction(() => document.body)))[0], '成立');
}));

test('開過瀏覽器之後不留聽訊號的；位子也還回去', { timeout: 60000 }, async () => {
  const n = () => ['SIGINT', 'SIGTERM', 'exit'].map((s) => process.listenerCount(s)), before = n();
  for (let i = 0; i < 3; i++) await withBrowser(async ({ open }) => { await open({ path: '/chizu/DEV.md' }); });
  assert.deepEqual(n(), before);
});
