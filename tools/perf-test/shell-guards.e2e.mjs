// 外殼的幾個保護（warmth-os.js）：
// 1. Home 條往上推到一半時又來一個返回：放手後兩個轉場不能同時把視窗拿掉（以前主畫面會被一起拿掉，整個桌面失效）。
// 2. 疊太深要卸載中間的視窗時，說自己還有事的畫面（window.__wosKeep，例如正在放歌、草稿還沒存好）先不收。
// 3. 收在背景的寬視窗（萬物互聯）重開時，用現在的視窗大小，不是收起來那時候的。
// 4. 桌面整層收起來（通話等舊畫面在前面）時，動態桌布跟著停；回來再接著畫。
// 5. 自己上傳的桌布（整張圖存在同一個值）：開關 App 不再每次重新解析。
// 用 SHELL_ONLY=lift,keep,wide,scene,wall 可以只跑其中幾項。
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const only = new Set((process.env.SHELL_ONLY || 'lift,keep,wide,scene,wall').split(','));

async function boot({width = 390, height = 844, args = [], store = {}, big = 0} = {}) {
  const made = await localBrowser({width, height}, args);
  const {page, base} = made;
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  await page.addInitScript(({store, big}) => {
    if (window !== top) return;
    Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', {get: () => ({}), set() {}});
    Object.defineProperty(navigator, 'deviceMemory', {value: 8});
    Object.defineProperty(navigator, 'connection', {value: null});
    sessionStorage.setItem('warmth.intro.session', '1');
    for (const [key, value] of Object.entries({'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.beta.welcome.v1': '1',
      'warmth.guide.offer.v1': '1', 'warmth.create.auto': 'off', yowen_session: JSON.stringify({id: 'u_test', login: 'tester', nick: '測試'}), ...store})) localStorage.setItem(key, value);
    if (big) {
      // 模擬從相簿選的桌布：圖檔以 data URL 存在同一個值裡。
      localStorage.setItem('warmth.wallpaper', JSON.stringify({id: 'photo:test', src: 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==', pad: 'x'.repeat(big)}));
      const parse = JSON.parse;
      window.bigParses = 0;
      JSON.parse = function (text, ...rest) { if (typeof text === 'string' && text.length > big / 2) window.bigParses++; return parse.call(this, text, ...rest); };
    }
  }, {store, big});
  await page.goto(base + '/index.html?from=intro', {waitUntil: 'domcontentloaded'});
  await page.waitForFunction(() => window.__yuwenLocal && window.WarmthOS?.homeReady && WarmthOS.visible, null, {timeout: 60000});
  return {...made, errors, close: async () => { await made.browser.close(); made.srv.close(); }};
}
const settle = page => page.waitForFunction(() => !document.querySelector('.wos-moving'), null, {timeout: 15000});
async function open(page, file, name) {
  assert.equal(await page.evaluate(file => WarmthOS.nav(file), file), true);
  await page.waitForFunction(name => document.querySelector(`.wos-win.top.ready[data-page="${name}"]`), name, {timeout: 20000});
  await settle(page);
}
const stack = page => page.evaluate(() => ({depth: WarmthOS.depth,
  tops: [...document.querySelectorAll('.wos-win.top')].map(el => el.dataset.page),
  shown: [...document.querySelectorAll('.wos-win')].filter(el => !el.classList.contains('warm') && !el.classList.contains('hid')).map(el => el.dataset.page)}));

if (only.has('lift')) {
  const t = await boot();
  try {
    const {page} = t;
    await open(page, 'Notes.dc.html', 'Notes');
    const bar = await page.locator('.wos-win.top .wos-homebar').boundingBox();
    const x = bar.x + bar.width / 2, y = bar.y + bar.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y - 30);
    await page.mouse.move(x, y - 260, {steps: 6});
    // 手還沒放開，這時來了一個返回（實際上是畫面自己排的計時器，或 Android 的返回鍵）。
    await page.evaluate(() => WarmthOS.back());
    await page.mouse.up();
    await page.waitForFunction(() => WarmthOS.depth === 0 && !document.querySelector('.wos-moving'), null, {timeout: 15000});
    await page.waitForTimeout(600);
    const s = await stack(page);
    assert.deepEqual(s.tops, ['Home'], '主畫面還在最上面');
    assert.equal(s.depth, 0);
    // 桌面還活著：能再開別的 App，也能回來。
    await open(page, 'Clock.dc.html', 'Clock');
    assert.equal((await stack(page)).depth, 1);
    await page.evaluate(() => WarmthOS.home());
    await page.waitForFunction(() => WarmthOS.depth === 0 && !document.querySelector('.wos-moving'), null, {timeout: 15000});
    assert.deepEqual((await stack(page)).tops, ['Home']);
    // 手勢期間排的是「開別的畫面」：放手回主畫面之後，那個畫面照樣打開。
    await open(page, 'Notes.dc.html', 'Notes');
    const bar2 = await page.locator('.wos-win.top .wos-homebar').boundingBox();
    const x2 = bar2.x + bar2.width / 2, y2 = bar2.y + bar2.height / 2;
    await page.mouse.move(x2, y2);
    await page.mouse.down();
    await page.mouse.move(x2, y2 - 30);
    await page.mouse.move(x2, y2 - 260, {steps: 6});
    await page.evaluate(() => WarmthOS.nav('Clock.dc.html'));
    await page.mouse.up();
    await page.waitForFunction(() => document.querySelector('.wos-win.top.ready[data-page="Clock"]') && !document.querySelector('.wos-moving'), null, {timeout: 20000});
    assert.equal((await stack(page)).depth, 1, '排隊的導航在回主畫面之後才執行');
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
  console.log('✓ Home 條手勢中途來了返回或導航：放手後主畫面還在，桌面照常能用');
}

if (only.has('keep')) {
  const t = await boot();
  try {
    const {page} = t;
    const alive = name => page.evaluate(name => {
      const frame = document.querySelector(`.wos-win[data-page="${name}"] iframe`);
      try { return !!frame && frame.contentWindow.location.href !== 'about:blank' && frame.contentDocument.body.childElementCount > 0; } catch { return false; }
    }, name);
    await open(page, 'Notes.dc.html', 'Notes');
    await page.evaluate(() => { document.querySelector('.wos-win[data-page="Notes"] iframe').contentWindow.__wosKeep = () => !window.letGo; });
    await open(page, 'Clock.dc.html', 'Clock');
    await open(page, 'Album.html', 'Album');   // 手機寬度：最上面兩個以外的都會被卸載
    assert.equal((await stack(page)).depth, 3);
    assert.equal(await alive('Notes'), true, '說自己還有事的畫面不能被卸載');
    // 不再要求保留之後，下一次開新畫面時照常卸載。
    await page.evaluate(() => { window.letGo = true; });
    await open(page, 'Settings.dc.html', 'Settings');
    assert.equal(await alive('Notes'), false);
    assert.equal(await alive('Clock'), false);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
  console.log('✓ 疊太深時不卸載還有事的畫面；不再要求之後照常卸載');
}

if (only.has('wide')) {
  const t = await boot({width: 1180, height: 820});
  try {
    const {page} = t;
    const size = () => page.evaluate(() => {
      const el = document.querySelector('.wos-win[data-page="Connect"]');
      return {ww: parseFloat(el.style.getPropertyValue('--ww')) || 0, wh: parseFloat(el.style.getPropertyValue('--wh')) || 0, box: el.getBoundingClientRect().width, inner: innerWidth};
    });
    await open(page, 'Connect.html', 'Connect');
    const before = await size();
    assert.ok(before.ww > 820, '橫向時是寬視窗：' + JSON.stringify(before));
    await page.evaluate(() => WarmthOS.home());
    await page.waitForFunction(() => WarmthOS.depth === 0 && document.querySelector('.wos-win.warm[data-page="Connect"]'), null, {timeout: 20000});
    await settle(page);
    await page.setViewportSize({width: 820, height: 1180});
    await page.waitForFunction(() => innerWidth === 820);
    await page.waitForTimeout(300);
    await open(page, 'Connect.html', 'Connect');
    const after = await size();
    assert.ok(after.ww <= 820 && after.box <= 820.5, '重開時用現在的大小：' + JSON.stringify(after));
    assert.ok(after.wh > before.wh);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
  console.log('✓ 收在背景的寬視窗重開時跟著現在的視窗大小');
}

if (only.has('scene')) {
  const t = await boot({args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
    // 夜色調：系統桌布是開場主題那張（applySkin），開了動態桌布就會載場景。
    store: {'warmth.livewall': 'on', 'warmth.ui.tone': 'night',
      'warmth.intro.settings': JSON.stringify({intro: 'off', theme: 'abyss', sound: false, quality: 'auto', v: 3})}});
  try {
    const {page} = t;
    await page.waitForSelector('.wos-opening.wall', {state: 'attached', timeout: 45000});
    const scene = () => page.evaluate(() => { const el = document.querySelector('.wos-opening'); return el ? {covered: el.classList.contains('covered'), wall: el.classList.contains('wall')} : null; });
    assert.deepEqual(await scene(), {covered: false, wall: true});
    assert.equal(await page.evaluate(() => WarmthOS.openApp('#/me/diagnostics')), true);
    await page.waitForFunction(() => !WarmthOS.visible);
    assert.equal((await scene())?.covered, true, '桌面收起來時動態桌布要停');
    await page.evaluate(() => WarmthOS.show());
    await page.waitForFunction(() => WarmthOS.visible);
    assert.equal((await scene())?.covered, false, '回到桌面接著畫');
  } finally { await t.close(); }
  console.log('✓ 桌面收起來時動態桌布暫停，回來接著畫');
}

if (only.has('wall')) {
  const t = await boot({big: 700000, store: {'warmth.livewall': 'on'}});
  try {
    const {page} = t;
    await open(page, 'Notes.dc.html', 'Notes');
    await page.evaluate(() => WarmthOS.home());
    await page.waitForFunction(() => WarmthOS.depth === 0 && !document.querySelector('.wos-moving'), null, {timeout: 15000});
    const start = await page.evaluate(() => window.bigParses);
    for (const [file, name] of [['Clock.dc.html', 'Clock'], ['Notes.dc.html', 'Notes'], ['Clock.dc.html', 'Clock']]) {
      await open(page, file, name);
      await page.evaluate(() => WarmthOS.home());
      await page.waitForFunction(() => WarmthOS.depth === 0 && !document.querySelector('.wos-moving'), null, {timeout: 15000});
    }
    const parses = await page.evaluate(() => window.bigParses) - start;
    console.log('  三次開關 App 期間，外殼解析整張桌布的次數：' + parses);
    assert.equal(parses, 0, '桌布沒變就不重新解析');
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
  console.log('✓ 上傳的桌布：開關 App 不重新解析');
}
