// 主畫面「核心應用＋自訂捷徑」：舊排版升級、從「＋」一次加好幾個、點捷徑直接到那一頁、長按選單、復原、恢復預設、別頁改了排版會跟著變。
import assert from 'node:assert/strict';
import { localBrowser } from './browser-fixture.mjs';

const OLD = { v: 1, L: { pages: [['forum', 'closet', 'mood', 'me'], ['settings', 'space', 'f1', 'music', 'dream', 'notes', 'persona', 'neon', 'shadow', 'weather', 'farm']], dock: ['chat', 'moments', 'phone', 'mail'] }, F: { f1: { n: '生活', apps: ['photos', 'camera'] } }, lib: ['cycle'], fseq: 2 };
const { browser, page, base, srv } = await localBrowser({ width: 390, height: 844 }, [], { mobileTouch: true });
try {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((old) => {
    if (window !== top) return;
    Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get: () => ({}), set() {} });
    for (const key of ['warmth.intro.v3', 'warmth.intro.seen', 'warmth.beta.welcome.v1', 'warmth.guide.offer.v1']) localStorage.setItem(key, '1');
    sessionStorage.setItem('warmth.intro.session', '1');
    localStorage.setItem('warmth.create.auto', 'off');
    localStorage.setItem('yowen_session', JSON.stringify({ id: 'desk_test', login: 'fixture', nick: '桌面測試' }));
    if (!localStorage.getItem('desk.once')) { localStorage.setItem('desk.once', '1'); localStorage.setItem('warmth.home.layout', JSON.stringify(old)); }
  }, OLD);
  const boot = async () => {
    await page.goto(base + '/index.html?from=intro', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.WarmthOS?.homeReady);
    const frame = await (await page.locator('.wos-win[data-page="Home"] iframe').elementHandle()).contentFrame();
    await frame.waitForFunction(() => window.WOS?.instance()?.openDesk && document.querySelector('#dc-root')?.dataset !== undefined);
    return frame;
  };
  let home = await boot();
  const lay = () => home.evaluate(() => { const s = WOS.instance().state; return { pages: s.L.pages, dock: s.L.dock, F: s.F, lib: s.lib, page: s.page }; });
  const saved = () => home.evaluate(() => JSON.parse(localStorage.getItem('warmth.home.layout')));

  // 1 舊排版：設定、夢境、人格調配、病嬌模式收起來，其他位置與資料夾照舊；沒記到的舊 App 照樣看得到
  let s = await lay();
  assert.deepEqual(s.pages[0], ['forum', 'closet', 'mood', 'me']);
  assert.deepEqual(s.pages[1].slice(0, 7), ['space', 'f1', 'music', 'notes', 'neon', 'weather', 'farm']);
  assert.deepEqual(s.F.f1.apps, ['photos', 'camera']);
  for (const id of ['dream', 'persona', 'shadow', 'settings', 'wallet', 'identity']) assert.ok(!s.pages.flat().includes(id), id);
  for (const id of ['clock', 'games', 'angel', 'chizu', 'market', 'travel', 'memory']) assert.ok(s.pages.flat().includes(id), id);
  assert.ok(!s.pages.flat().includes('cycle'), '自己移除過的不會跑回來');

  // 2 「＋」：搜尋、勾選、一次套用
  await home.evaluate(() => WOS.instance().setState({ page: 1 }));
  await home.locator('.addt').first().tap();
  const panel = home.getByRole('dialog', { name: '新增到主畫面' });
  await panel.waitFor();
  assert.equal(await panel.locator('.dk-n').textContent(), '已選擇 0 個');
  const apply = panel.getByRole('button', { name: '套用桌面捷徑' });
  assert.equal(await apply.isDisabled(), true);
  assert.deepEqual(await panel.locator('.dk-app b').allTextContents(), ['夢境', '人格調配', '病嬌模式', '專注番茄鐘', '收支管理', '習慣島', '小廚房', 'Mofutopia', '小小田園', '手帳']);
  for (const id of ['dream', 'sc_focus']) await panel.locator(`.dk-app[data-id="${id}"]`).tap();
  await panel.locator('.dk-q input').fill('記帳');
  assert.deepEqual(await panel.locator('.dk-app').evaluateAll((a) => a.map((b) => b.dataset.id)), ['sc_ledger']);
  await panel.locator('.dk-app').tap();
  await panel.locator('.dk-q input').fill('天氣瓶');
  await panel.locator('.dk-app[data-id="weather"]').tap();
  assert.equal(await panel.locator('.dk-n').textContent(), '已選擇 3 個，移除 1 個');
  await apply.tap();
  await panel.waitFor({ state: 'detached' });
  s = await lay();
  const flat = s.pages.flat();
  for (const id of ['dream', 'sc_focus', 'sc_ledger']) assert.equal(flat.filter((x) => x === id).length, 1, id);
  assert.ok(!flat.includes('weather')); assert.ok(s.lib.includes('weather'));
  assert.equal((await saved()).sc, 1);

  // 3 復原再重做一次
  await home.locator('.dk-snack button').tap();
  assert.ok((await lay()).pages.flat().includes('weather')); assert.ok(!(await lay()).pages.flat().includes('sc_focus'));
  await home.evaluate(() => WOS.instance().deskApply(['sc_focus', 'dream', 'sc_ledger'], ['weather']));

  // 4 點捷徑直接到那一頁；已經開著芝芝時，換一個捷徑也會到對的地方
  const go = async (id, hash) => {
    const at = await home.evaluate((id) => { const i = WOS.instance(), w = i.where(i.state.L, id); i.setState({ page: w.p }); return w; }, id);
    assert.equal(at.z, 'grid');
    await home.waitForTimeout(500);
    await home.locator(`[data-app="${id}"] .app`).first().tap();
    await page.waitForFunction((hash) => { const w = document.querySelector('.wos-win.top[data-page="Chizu"] iframe'); try { return w && w.contentWindow.location.hash.startsWith(hash); } catch { return false; } }, hash);
    await page.evaluate(() => WarmthOS.home());
    await page.waitForFunction(() => WarmthOS.depth === 0 && !document.querySelector('.wos-moving,.wos-slash'));
  };
  await go('sc_focus', '#/focus');
  await go('sc_ledger', '#/ledger');

  // 5 移到下一頁／上一頁、改名與還原名字、移除（功能還在目錄裡）
  const n = (await lay()).pages.length;
  await home.evaluate(() => { const i = WOS.instance(), w = i.where(i.state.L, 'music'); i.toPage('music', w.p + 1); });
  s = await lay(); assert.ok(s.pages[2].includes('music')); assert.equal(s.page, 2); assert.ok(s.pages.length >= n);
  await home.evaluate(() => WOS.instance().toPage('music', 0));
  s = await lay(); assert.ok(s.pages.flat().filter((x) => x === 'music').length === 1);
  await home.evaluate(() => WOS.instance().removeApp('sc_ledger'));
  await home.locator('.dk-snack button').click();   // 移除一個也能復原
  s = await lay(); assert.ok(s.pages.flat().includes('sc_ledger'), '復原後圖示回來');
  await home.evaluate(() => WOS.instance().removeApp('sc_ledger'));
  s = await lay(); assert.ok(!s.pages.flat().includes('sc_ledger')); assert.ok(!s.lib.includes('sc_ledger'), '捷徑不用另外記在已移除');

  // 6 恢復預設排列：小組件與名字不動，可以復原
  const before = await home.evaluate(() => { localStorage.setItem('warmth.home.labels.v1', '{"notes":"我的備忘"}'); return JSON.stringify(WOS.instance().state.wl); });
  await home.evaluate(() => WOS.instance().openDesk('sc'));
  await panel.locator('.dk-link').tap();
  await panel.getByRole('button', { name: '恢復', exact: true }).tap();
  await panel.waitFor({ state: 'detached' });
  s = await lay();
  assert.deepEqual(s.pages.flat(), ['forum', 'closet', 'mood', 'me', 'photos', 'camera', 'music', 'clock', 'notes', 'angel', 'neon', 'travel', 'games', 'chizu', 'bluu', 'market']);
  assert.equal(await home.evaluate(() => WOS.instance().A.bluu.href), 'Bluu.html');
  assert.deepEqual(s.F, {});
  assert.equal(await home.evaluate(() => JSON.stringify(WOS.instance().state.wl)), before);
  assert.equal(await home.evaluate(() => localStorage.getItem('warmth.home.labels.v1')), '{"notes":"我的備忘"}');

  // 7 重新打開：排版還在，不會自己多出圖示；別的分頁改了排版，主畫面跟著變
  home = await boot();
  assert.deepEqual((await lay()).pages.flat().length, 15);
  await page.evaluate(() => { const o = JSON.parse(localStorage.getItem('warmth.home.layout')); o.L.pages[1].push('sc_habits'); const v = JSON.stringify(o); localStorage.setItem('warmth.home.layout', v); });
  await home.waitForFunction(() => WOS.instance().state.L.pages.flat().includes('sc_habits'));
  assert.ok(await home.locator('[data-app="sc_habits"]').count());

  // 8 小組件分頁還能加
  await home.evaluate(() => WOS.instance().openDesk('w'));
  const again = home.getByRole('dialog', { name: '新增到主畫面' });
  await again.waitFor();
  assert.ok(await again.locator('.dk-w').count() > 10);
  await again.getByRole('button', { name: '關閉', exact: true }).tap();
  await home.waitForFunction(() => !WOS.instance().state.libOn);
  assert.deepEqual(errors, []);
  console.log('✓ 主畫面核心應用＋捷徑');
} finally { await browser.close(); srv.close(); }
