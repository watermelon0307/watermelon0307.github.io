// 主畫面的排版（warmth.home.layout）會跟著雲端存檔走。規則有兩條，必須對得起來：
//   第一次打開（還沒存過）：用 os/Home.dc.html 的預設排版 DEF；
//   之後每次打開：存著的排版裡沒有的 App，補到最後一頁（新 App 這樣出現在老用戶的主畫面）。
// 新 App 只加進 App 清單、忘了加進 DEF 時，兩條規則的結果不一樣：新安裝第一次看不到那個 App，第二次打開才自己冒出來，
// 而且排版在使用者什麼都沒做的情況下被改寫。雲端存檔因此把每一台取回存檔的裝置都當成「這台有新的變更」，
// 之後別台傳上去的新存檔不再自動取回，改成跳出來要使用者選（tools/cloud-save-test/memory.e2e.mjs 的 'wait' !== 'restored'）。
// 這裡核對：第一次存下來的排版再讀一次，一個 App 都不會多、不會少；新加的「工作空間」第一次就在主畫面上。
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const made = await localBrowser({width: 390, height: 844});
const {page, base} = made;
const errors = [];
page.on('pageerror', error => errors.push(String(error)));
const boot = async () => {
  await page.goto(base + '/index.html?from=intro', {waitUntil: 'domcontentloaded'});
  await page.waitForFunction(() => window.__yuwenLocal && window.WarmthOS?.homeReady && WarmthOS.visible, null, {timeout: 60000});
  const frame = page.frames().find(f => /\/os\/Home\.dc\.html/.test(f.url()));
  await frame.waitForFunction(() => typeof window.WOS?.instance()?.loadLay === 'function', null, {timeout: 20000});
  return frame;
};
// 存著的排版，和主畫面照「之後每次打開」的規則重新讀出來的排版
// 主畫面不一定在第一次打開就把排版存下來（沒動過就不存）。還沒存的時候，把第一次用的預設排版照原樣存一份，
// 等於「使用者動了一下排版又放回去」或「這份排版被雲端存檔帶到另一台」，再照同一條規則讀回來。
const both = frame => frame.evaluate(() => {
  const flat = L => ({pages: L.pages.map(p => p.slice()), dock: L.dock.slice()});
  if (!localStorage.getItem('warmth.home.layout')) {
    const first = WOS.instance().loadLay();
    localStorage.setItem('warmth.home.layout', JSON.stringify({v: 1, L: flat(first.L), F: {}, lib: [], fseq: 0}));
  }
  const saved = JSON.parse(localStorage.getItem('warmth.home.layout')), again = WOS.instance().loadLay();
  return {saved: flat(saved.L), again: flat(again.L), lib: [saved.lib || [], again.lib || []]};
});
try {
  await page.addInitScript(() => {
    if (window !== top) return;
    Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', {get: () => ({}), set() {}});
    sessionStorage.setItem('warmth.intro.session', '1');
    for (const [key, value] of Object.entries({'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.beta.welcome.v1': '1',
      'warmth.guide.offer.v1': '1', 'warmth.create.auto': 'off', yowen_session: JSON.stringify({id: 'u_test', login: 'tester', nick: '測試'})})) {
      if (localStorage.getItem(key) == null) localStorage.setItem(key, value);
    }
  });

  let frame = await boot();
  const first = await both(frame);
  assert.ok(first.saved.pages.flat().includes('workspace'), '新安裝第一次打開，「工作空間」就在主畫面上');
  assert.deepEqual(first.again, first.saved, '第一次存下來的排版再讀一次，不會自己多出或少掉 App');
  assert.deepEqual(first.lib[1], first.lib[0]);
  console.log('✓ 第一次打開：預設排版和「補齊新 App」的規則結果一樣，工作空間在主畫面上');

  // 真的重新載入一次：存著的那一份原封不動
  const before = await page.evaluate(() => localStorage.getItem('warmth.home.layout'));
  await page.reload({waitUntil: 'domcontentloaded'});
  frame = await boot();
  await page.waitForTimeout(1200);
  const second = await both(frame);
  assert.equal(await page.evaluate(() => localStorage.getItem('warmth.home.layout')), before, '第二次打開，使用者什麼都沒做，排版沒有被改寫');
  assert.deepEqual(second.again, second.saved);
  console.log('✓ 第二次打開：存著的排版原封不動');

  assert.deepEqual(errors, []);
} finally { await made.browser.close(); made.srv.close(); }
