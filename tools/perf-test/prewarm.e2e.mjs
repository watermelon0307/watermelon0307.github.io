// 閒置預載聊天（warmth-os.js「閒置預載」）的行為：
// 1. 性能設定關掉預載、裝置記憶體太小：都不預載。
// 2. 還在操作就一直等；停手之後才載。載好放進 warm，看不到、點不到，主畫面照常能點。
// 3. 之後點開聊天，直接用那份（算重開），聊天真的能用。
// 4. 載到一半就點開：同一份文件接手，不會再建第二份。
// 5. warm 滿了：還沒打開過的預載先讓位，使用者自己關掉的 App 留著。
// 量測（快多少、花多少記憶體）在 tools/perf-test/prewarm.mjs。
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

async function boot({memory = 8, preload = true, slowChat = 0} = {}) {
  const made = await localBrowser({width: 390, height: 844});
  const {page, base} = made;
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  await page.addInitScript(({memory, preload}) => {
    if (window !== top) return;
    Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', {get: () => ({}), set() {}});
    Object.defineProperty(navigator, 'deviceMemory', {value: memory});
    Object.defineProperty(navigator, 'connection', {value: null});
    sessionStorage.setItem('warmth.intro.session', '1');
    localStorage.setItem('warmth.fluid.v1', JSON.stringify({mode: 'fast', preload}));
    for (const [key, value] of Object.entries({'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.beta.welcome.v1': '1',
      'warmth.guide.offer.v1': '1', 'warmth.create.auto': 'off', yowen_session: JSON.stringify({id: 'u_test', login: 'tester', nick: '測試'})})) localStorage.setItem(key, value);
  }, {memory, preload});
  if (slowChat) {
    await page.route('**/Main.dc.html*', async route => { await new Promise(resolve => setTimeout(resolve, slowChat)); await route.continue(); });
  }
  await page.goto(base + '/index.html?from=intro', {waitUntil: 'domcontentloaded'});
  await page.waitForFunction(() => window.__yuwenLocal && window.WarmthOS?.homeReady && WarmthOS.visible, null, {timeout: 60000});
  return {...made, errors, close: async () => { await made.browser.close(); made.srv.close(); }};
}
const state = page => page.evaluate(() => {
  const chat = [...document.querySelectorAll('.wos-win[data-page="Main"]')];
  const home = document.querySelector('.wos-win.top'), box = home.getBoundingClientRect();
  const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
  return {prewarmed: WarmthOS.prewarmed, depth: WarmthOS.depth, chats: chat.length,
    chat: chat.map(el => ({cls: [...el.classList].filter(c => ['hid', 'pre', 'warm', 'top', 'ready'].includes(c)).sort().join(' '), inert: el.inert,
      shown: getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden'})),
    homeHit: !!hit && home.contains(hit), warm: [...document.querySelectorAll('.wos-win.warm')].map(el => el.dataset.page).sort()};
});
const hist = page => page.evaluate(() => { const h = WarmthMonitor.snapshot('session').hist; return {warm: h['open-warm']?.n || 0, fresh: h['open-new']?.n || 0}; });
const settle = page => page.waitForFunction(() => !document.querySelector('.wos-moving'), null, {timeout: 15000});
async function openClose(page, file, name) {
  await page.evaluate(file => WarmthOS.nav(file), file);
  await page.waitForFunction(name => document.querySelector(`.wos-win.top.ready[data-page="${name}"]`), name, {timeout: 20000});
  await settle(page);
  await page.evaluate(() => WarmthOS.home());
  await page.waitForFunction(name => WarmthOS.depth === 0 && document.querySelector(`.wos-win.warm[data-page="${name}"]`), name, {timeout: 20000});
  await settle(page);
}

// 1a. 設定關掉預載
{
  const t = await boot({preload: false});
  try {
    assert.equal(await t.page.evaluate(() => WarmthFluid.policy.preload), false);
    await t.page.waitForTimeout(4500);
    const s = await state(t.page);
    assert.equal(s.prewarmed, 0);
    assert.equal(s.chats, 0, '關掉預載時不能偷偷建聊天文件');
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
  console.log('✓ 性能設定關掉預載：不建聊天文件');
}
// 1b. 記憶體太小的裝置
{
  const t = await boot({memory: 2});
  try {
    await t.page.waitForTimeout(4500);
    const s = await state(t.page);
    assert.equal(s.prewarmed, 0);
    assert.equal(s.chats, 0, '2 GB 裝置不預載');
  } finally { await t.close(); }
  console.log('✓ 記憶體不到 4 GB：不預載');
}
// 2、3. 停手才載；載好之後看不到、點不到；點開直接用
{
  const t = await boot();
  try {
    const {page} = t;
    assert.equal(await page.evaluate(() => WarmthFluid.policy.preload), true);
    // 一直有操作：每 400 毫秒一次，持續 4 秒，這段時間不能開始載。
    for (let i = 0; i < 10; i++) {
      await page.evaluate(() => window.dispatchEvent(new Event('pointerdown')));
      await page.waitForTimeout(400);
    }
    let s = await state(page);
    assert.equal(s.chats, 0, '還在操作時不能開始預載');
    assert.equal(s.prewarmed, 0);
    await page.waitForFunction(() => WarmthOS.prewarmed === 1, null, {timeout: 30000});
    s = await state(page);
    assert.equal(s.chats, 1);
    assert.equal(s.chat[0].cls, 'hid ready warm', '預載好的聊天放在 warm');
    assert.equal(s.chat[0].inert, true);
    assert.equal(s.chat[0].shown, false);
    assert.equal(s.depth, 0, '預載不算開著的視窗');
    assert.equal(s.homeHit, true, '主畫面照常能點');
    assert.deepEqual(await hist(page), {warm: 0, fresh: 0}, '預載不算一次開啟');
    // 不會重複載：再等一輪也只有一份。
    await page.waitForTimeout(3500);
    s = await state(page);
    assert.equal(s.prewarmed, 1);
    assert.equal(s.chats, 1);
    // 點開：用的是預載那份。
    await page.evaluate(() => WarmthOS.nav('Main.dc.html'));
    await page.waitForFunction(() => document.querySelector('.wos-win.top.ready[data-page="Main"]') && WarmthMonitor.snapshot('session').hist['open-warm']?.n === 1, null, {timeout: 20000});
    s = await state(page);
    assert.equal(s.chats, 1, '沒有另外再建一份');
    assert.equal(s.chat[0].inert, false);
    assert.equal(s.chat[0].shown, true);
    assert.deepEqual(await hist(page), {warm: 1, fresh: 0});
    const frame = page.frames().find(f => f.url().includes('/Main.dc.html'));
    await frame.waitForFunction(() => !!window.WOS?.instance?.(), null, {timeout: 20000});
    await settle(page);
    // 回主畫面再開：仍然是同一份（跟平常關掉再開一樣）。
    await page.evaluate(() => WarmthOS.home());
    await page.waitForFunction(() => WarmthOS.depth === 0, null, {timeout: 20000});
    await settle(page);
    await page.evaluate(() => WarmthOS.nav('Main.dc.html'));
    await page.waitForFunction(() => WarmthMonitor.snapshot('session').hist['open-warm']?.n === 2, null, {timeout: 20000});
    assert.equal((await state(page)).chats, 1);
    assert.equal(await page.evaluate(() => WarmthOS.prewarmed), 1);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
  console.log('✓ 停手之後才預載；放在背景看不到也點不到；點開直接用同一份');
}
// 4. 載到一半就點開
{
  const t = await boot({slowChat: 1500});
  try {
    const {page} = t;
    await page.waitForFunction(() => document.querySelector('.wos-win.pre[data-page="Main"]'), null, {timeout: 30000});
    let s = await state(page);
    assert.equal(s.chat[0].cls, 'hid pre');
    assert.equal(s.prewarmed, 0);
    await page.evaluate(() => WarmthOS.nav('Main.dc.html'));
    await page.waitForFunction(() => document.querySelector('.wos-win.top.ready[data-page="Main"]') && WarmthMonitor.snapshot('session').hist['open-new']?.n === 1, null, {timeout: 30000});
    await settle(page);
    s = await state(page);
    assert.equal(s.chats, 1, '載到一半被點開：同一份文件接手');
    assert.equal(s.chat[0].inert, false);
    assert.equal(s.chat[0].shown, true);
    assert.equal(s.depth, 1);
    assert.equal(s.prewarmed, 0, '被接手的不算預載完成');
    const frames = page.frames().filter(f => f.url().includes('/Main.dc.html'));
    assert.equal(frames.length, 1);
    await frames[0].waitForFunction(() => !!window.WOS?.instance?.(), null, {timeout: 20000});
    // 回主畫面：這份照平常的路留在 warm，不會又預載一份。
    await page.evaluate(() => WarmthOS.home());
    await page.waitForFunction(() => WarmthOS.depth === 0 && document.querySelector('.wos-win.warm[data-page="Main"]'), null, {timeout: 20000});
    await page.waitForTimeout(3500);
    s = await state(page);
    assert.equal(s.chats, 1);
    assert.equal(s.prewarmed, 0);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
  console.log('✓ 預載到一半就點開：同一份文件接手，沒有第二份');
}
// 5. warm 滿了：預載先讓位
{
  const t = await boot({memory: 4});   // 4 GB：warm 最多 3 個
  try {
    const {page} = t;
    await openClose(page, 'Notes.dc.html', 'Notes');
    await openClose(page, 'Clock.dc.html', 'Clock');
    await page.waitForFunction(() => WarmthOS.prewarmed === 1, null, {timeout: 30000});
    assert.deepEqual((await state(page)).warm, ['Clock', 'Main', 'Notes']);
    await openClose(page, 'Album.html', 'Album');
    let s = await state(page);
    assert.deepEqual(s.warm, ['Album', 'Clock', 'Notes'], '預載的聊天先讓位，使用者關掉的 App 都留著');
    // warm 滿著的時候不再預載。
    await page.waitForTimeout(4500);
    s = await state(page);
    assert.equal(s.prewarmed, 1);
    assert.equal(s.chats, 0);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
  console.log('✓ warm 滿了：還沒打開過的預載先讓位，滿著時不再預載');
}
