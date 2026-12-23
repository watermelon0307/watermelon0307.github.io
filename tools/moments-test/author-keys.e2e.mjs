/* 朋友圈重新打開時，作者還沒載到也不能整頁只剩紅字
   使用者自己建立的角色（c…）、小號（alt_…）、真人好友（u_…）都是「畫完第一次」之後才登記進 WHO 的。
   以前只要存著的動態有照片，或是被按過讚，下一次打開朋友圈（或從聊天裡面打開）就整頁出錯，而且之後每次都一樣。
   用法：node tools/moments-test/author-keys.e2e.mjs（需要 Playwright；只連本機） */
import { strict as assert } from 'node:assert';
import { localBrowser } from '../check/browser-fixture.mjs';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const look = (f) => f.evaluate(() => ({
  posts: document.querySelectorAll('#mfeed article').length,
  error: document.querySelector('.sc-logic-error')?.textContent || '',
  names: [...document.querySelectorAll('#mfeed article .cn')].map((n) => n.textContent),
}));
const { browser, page, base, srv } = await localBrowser(undefined, []);
try {
  await page.addInitScript(() => {
    if (window !== top) return;
    Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get: () => ({}), set() {} });
    Object.defineProperty(navigator, 'deviceMemory', { value: 8 });
    sessionStorage.setItem('warmth.intro.session', '1');
    for (const [k, v] of Object.entries({ 'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.beta.welcome.v1': '1', 'warmth.guide.offer.v1': '1', 'warmth.create.auto': 'off', yowen_session: JSON.stringify({ id: 'u_test', login: 'tester', nick: '測試' }) })) localStorage.setItem(k, v);
  });
  await page.goto(base + '/index.html?from=intro', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__yuwenLocal && window.WarmthOS?.homeReady && WarmthOS.visible, null, { timeout: 60000 });
  await page.evaluate(async () => {
    const db = YWVecMemApp.db; db.setSetting('angel:sim', false); db.setSetting('yw:initMode', 'none');
    const r = await fetch('/api/characters', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: '第一位編輯', data: { age: 24, occupation: '校刊編輯' } }) });
    const id = (await r.json()).character.id;
    db.run("INSERT INTO posts(id,author_type,author_id,content,likes,created_at,images) VALUES('p_e2e_1','character',?,'今天校刊終於送印了。','[]',?,'[]')", id, Date.now() - 60000);
  });
  await page.evaluate(() => WarmthOS.nav('Moments.dc.html'));
  const own = () => page.frames().filter((f) => f.url().includes('Moments.dc.html')).pop();
  for (let i = 0; i < 80 && !own(); i++) await wait(100);
  await own().waitForSelector('article button.act[aria-label="按讚"]', { timeout: 20000 });
  await own().click('article button.act[aria-label="按讚"]');
  // 三種「還沒登記」的作者各放一則有照片的；真人好友的編號裡有減號
  await own().evaluate(() => {
    const I = WOS.instance(), d = I.state.data, at = Date.now();
    const post = (id, by) => ({ id, by, at: at - id, t: 'img', text: '窗外 ' + by.slice(0, 2), imgs: [{ k: 'sky' }], likes: ['me'], comments: [], hide: [], seen: [], srv: 'x' + id });
    const c = Object.keys(I.WHO).find((k) => /^c/.test(k));
    I.storeMoments({ ...d, posts: [post(101, c), ...d.posts], foot: [{ t: 'like', post: 101, at }], seq: 200 });
  });
  await wait(600);
  assert.equal((await look(own())).error, '');

  // 同一個工作階段：從聊天裡面再打開一次（新的文件，第一次畫的時候還不認識這位角色）
  await page.evaluate(() => WarmthOS.nav('Main.dc.html'));
  await page.waitForFunction(() => document.querySelector('.wos-win.top.ready[data-page=Main]') && !document.querySelector('.wos-moving,.wos-slash'));
  const main = page.frames().find((f) => f.url().includes('Main.dc.html'));
  await main.evaluate(() => WOS.openNested('Moments'));
  const nested = () => page.frames().filter((x) => x.parentFrame() === main && x.url().includes('Moments.dc.html')).pop();
  for (let i = 0; i < 80 && !nested(); i++) await wait(100);
  await nested().waitForFunction(() => document.querySelector('.sc-logic-error') || document.querySelectorAll('#mfeed article').length > 0, null, { timeout: 20000 });
  await wait(2500);
  const again = await look(nested());
  assert.equal(again.error, '', '重新打開後整頁出錯：' + again.error);
  assert.ok(again.posts >= 2, '動態還在：' + JSON.stringify(again));
  assert.ok(again.names.every((n) => n === '第一位編輯'), '角色的名字正確：' + again.names.join('、'));

  // 找不到人的鍵：角色、小號、真人好友都有替身，不會變成「我」，也不會出錯
  const ghost = await nested().evaluate(() => {
    const I = WOS.instance(), k = 'u_0b8f3a52-1c7e-4a1f-9a55-6c1f0e6f2d11';
    return { friend: I.WHO[k]?.who, alt: I.WHO.alt_zz9 && I.WHO.alt_zz9.who, none: I.WHO.nothing === undefined, inNpc: I.NPCS.includes(k) };
  });
  assert.ok(ghost.friend && ghost.friend !== '我'); assert.ok(ghost.alt && ghost.alt !== '我'); assert.equal(ghost.none, true); assert.equal(ghost.inNpc, false);
  console.log('✓ 自訂角色、小號、真人好友的動態有照片或被按讚，重新打開朋友圈照樣正常');
} finally { await browser.close(); srv.close(); }
