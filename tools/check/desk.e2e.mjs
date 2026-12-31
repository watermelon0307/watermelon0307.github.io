// 主畫面「核心應用＋自訂捷徑」：舊排版升級、從「＋」一次加好幾個、點捷徑直接到那一頁、長按選單、復原、恢復預設、別頁改了排版會跟著變。
import assert from 'node:assert/strict';
import { localBrowser } from './browser-fixture.mjs';

const OLD = { v: 1, L: { pages: [['forum', 'closet', 'mood', 'me'], ['settings', 'space', 'f1', 'music', 'dream', 'notes', 'persona', 'neon', 'shadow', 'weather', 'farm']], dock: ['chat', 'moments', 'phone', 'mail'] }, F: { f1: { n: '生活', apps: ['photos', 'camera'] } }, lib: ['cycle'], fseq: 2 };
const { browser, page, base, srv } = await localBrowser({ width: 390, height: 844 }, [], { mobileTouch: true });
try {
  page.setDefaultTimeout(60000);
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
  const boot = async (slow = false) => {
    const reload = page.locator('#wos-reload');
    const url = base + '/index.html?from=intro';
    if (slow) {
      // 真實等待第一次下載逾時，讓使用者看見可用的重試入口。回應到達後不得擋住桌面。
      let resume;
      const paused = new Promise(resolve => { resume = resolve; });
      await page.route('**/warmth-os.js', async r => { await paused; await r.continue(); }, {times: 1});
      try {
        await page.goto(url, {waitUntil:'commit'});
        await reload.waitFor();
        assert.ok(await reload.isEnabled());
      } finally { resume(); }
      await page.waitForLoadState('domcontentloaded');
    } else await page.goto(url, {waitUntil:'domcontentloaded'});
    await page.waitForFunction(() => window.WarmthOS?.homeReady);
    await reload.waitFor({state:'detached'});
    const frame = await (await page.locator('.wos-win[data-page="Home"] iframe').elementHandle()).contentFrame();
    await frame.waitForFunction(() => window.WOS?.instance()?.openDesk && document.querySelector('#dc-root')?.dataset !== undefined);
    return frame;
  };
  let home = await boot(process.env.CHECK_SLOW_HOME === '1');
  const lay = () => home.evaluate(() => { const s = WOS.instance().state; return { pages: s.L.pages, dock: s.L.dock, F: s.F, lib: s.lib, page: s.page }; });
  const saved = () => home.evaluate(() => JSON.parse(localStorage.getItem('warmth.home.layout')));

  // 1 舊排版：設定、夢境、備忘錄、時鐘等收起來，電話和信箱離開桌面，其他位置照舊；沒記到的舊 App 照樣看得到
  let s = await lay();
  assert.deepEqual(s.pages[0], ['forum', 'closet', 'mood', 'me']);
  assert.deepEqual(s.pages[1].slice(0, 4), ['space', 'photos', 'neon', 'farm']);
  assert.deepEqual(s.F, {}, '資料夾剩一個就解散');
  assert.deepEqual(s.dock, ['chat', 'moments', 'music']);
  for (const id of ['dream', 'persona', 'shadow', 'settings', 'wallet', 'identity', 'notes', 'clock', 'camera', 'memory', 'weather', 'phone', 'mail', 'angel', 'couple', 'sms']) assert.ok(!s.pages.flat().includes(id), id);
  for (const id of ['games', 'chizu', 'market', 'travel']) assert.ok(s.pages.flat().includes(id), id);
  assert.ok(!s.pages.flat().includes('cycle'), '自己移除過的不會跑回來');

  // 2 第一次使用還沒關掉聊天提示時，也要能點圓點換頁、打開「＋」。
  const hint = () => home.locator('.ywhc.on');
  await hint().waitFor();
  const second = home.getByRole('button', { name: '第 2 頁', exact: true });
  assert.ok(await hint().evaluate(el => el.getBoundingClientRect().bottom <
    document.querySelector('.pgd').getBoundingClientRect().top - 10), '保留換頁圓點的上緣觸控區');
  await second.tap();
  await home.waitForFunction(() => WOS.instance().state.page === 1);
  await hint().waitFor({ state: 'hidden' });
  await home.locator('.addt').first().tap();
  const panel = home.getByRole('dialog', { name: '新增到主畫面' });
  await panel.waitFor();
  assert.equal(await home.evaluate(() => localStorage.getItem('warmth.hint.chat.v1')), null, '換頁和新增捷徑不算關閉聊天提示');
  assert.equal(await panel.locator('.dk-n').textContent(), '已選擇 0 個');
  const apply = panel.getByRole('button', { name: '套用桌面捷徑' });
  assert.equal(await apply.isDisabled(), true);
  assert.deepEqual(await panel.locator('.dk-app b').allTextContents(), ['時鐘', '相機', '記憶館', '天氣瓶', '夢境', '人格調配', '病嬌模式', '專注番茄鐘', '起司錢包', '習慣島', 'Mofutopia', '小小田園', '手帳']);
  for (const id of ['dream', 'sc_focus']) await panel.locator(`.dk-app[data-id="${id}"]`).tap();
  const results = async term => {
    await panel.locator('.dk-q input').fill(term);
    return panel.locator('.dk-app').evaluateAll(a => a.map(b => b.dataset.id));
  };
  const wallet = ['sc_ledger', 'sc_cash'];
  for (const term of ['起司錢包', '小金庫', '芝芝記帳', 'cheese money', '小金库', '起司钱包', '记账'])
    assert.deepEqual(await results(term), wallet, term);
  // 部分版本的 Bluu. 也登記了「記帳」。兩個直達捷徑優先，仍須列出符合的 App。
  const hasBluu = s.pages.flat().includes('bluu');
  const positions = s.pages.map(page => page.filter(id => id !== 'travel'));
  const bluu = panel.locator('.dk-app[data-id="bluu"]');
  const shared = await home.evaluate(() => WarmthDesk.item('bluu').k.includes('記帳'));
  await results('Bluu.');
  assert.equal(await bluu.getAttribute('aria-pressed'), String(hasBluu));
  assert.deepEqual(await results('記帳'), shared ? [...wallet, 'bluu'] : wallet);
  await panel.locator('.dk-app[data-id="sc_ledger"]').tap();
  await panel.locator('.dk-app[data-id="sc_cash"]').tap();
  if (!shared) await results('Bluu.');
  assert.equal(await bluu.getAttribute('aria-pressed'), String(hasBluu), '勾選兩個記帳捷徑不改變布嚕');
  await panel.locator('.dk-q input').fill('備忘錄');
  await panel.locator('.dk-app[data-id="notes"]').tap();
  await panel.locator('.dk-q input').fill('旅行');
  await panel.locator('.dk-app[data-id="travel"]').tap();
  assert.equal(await panel.locator('.dk-n').textContent(), '已選擇 5 個，移除 1 個');
  await apply.tap();
  await panel.waitFor({ state: 'detached' });
  s = await lay();
  const flat = s.pages.flat();
  assert.equal(flat.filter(id => id === 'bluu').length, Number(hasBluu));
  positions.forEach((page, i) => assert.deepEqual(s.pages[i].slice(0, page.length), page, '不改變原有圖示的頁次與相對位置'));
  for (const id of ['dream', 'sc_focus', 'sc_ledger', 'sc_cash', 'notes']) assert.equal(flat.filter((x) => x === id).length, 1, id);
  assert.ok(!flat.includes('travel')); assert.ok(s.lib.includes('travel'));
  assert.equal((await saved()).sc, 2);

  // 3 復原再重做一次
  await home.locator('.dk-snack button').tap();
  assert.ok((await lay()).pages.flat().includes('travel')); assert.ok(!(await lay()).pages.flat().includes('sc_focus'));
  await home.evaluate(() => WOS.instance().deskApply(['sc_focus', 'dream', 'sc_ledger', 'sc_cash', 'notes'], ['travel']));

  // 4 點捷徑直接到那一頁；已經開著芝芝時，換一個捷徑也會到對的地方
  const go = async (id, hash) => {
    const at = await home.evaluate((id) => { const i = WOS.instance(), w = i.where(i.state.L, id); i.setState({ page: w.p }); return w; }, id);
    assert.equal(at.z, 'grid');
    await home.waitForTimeout(500);
    await home.locator(`[data-app="${id}"] .app`).first().tap();
    const host = page.frameLocator('.wos-win.top[data-page="Chizu"] iframe');
    const child = host.frameLocator('#ch-app:not([hidden]) iframe');
    await child.locator('body').waitFor({timeout:75000});
    await page.waitForFunction((hash) => {
      const ch=document.querySelector('.wos-win.top[data-page="Chizu"] iframe')?.contentDocument;
      const w=ch?.querySelector('#ch-app iframe')?.contentWindow;
      return w?.WOS?.open && w.location.hash.startsWith(hash);
    }, hash, { timeout: 75000 });
    if (id==='sc_ledger') await child.locator('.le-wallet').waitFor({timeout:75000});
    if(id==='sc_cash'){
      const total=()=>child.locator('body').evaluate(async ()=>(await import('/chizu/core/store.mjs')).store.all('expense').length);
      await child.locator('.is-le .le-amt').first().waitFor({timeout:75000});
      const before=await total();
      await child.locator('.is-le').getByRole('button',{name:'關閉',exact:true}).first().tap();
      await child.locator('.is-le').first().waitFor({state:'detached'});
      assert.equal(await total(),before);
    }
    if (id==='notes') {
      await child.locator('.nt-memo').waitFor({timeout:75000});
      await child.getByLabel('記一則備忘',{exact:true}).fill('週六拎雨傘');
      await child.getByLabel('記一則備忘',{exact:true}).press('Enter');
      await child.getByText('週六拎雨傘',{exact:true}).tap();
      await child.locator('.nt-draft textarea').fill('下午三點去圖書館');
      await child.getByRole('button',{name:'置頂',exact:true}).tap();
      await child.getByRole('button',{name:'儲存備忘'}).tap();
      await child.locator('.nt-draft').waitFor({state:'detached'});
      const n=await host.locator('#ch-app').evaluate(el=>JSON.parse(el.ownerDocument.defaultView.localStorage.getItem('warmth.notes')).notes[0]);
      assert.equal(n.blocks[0].v,'下午三點去圖書館');
      assert.equal(n.pin,true);
    }
    await page.evaluate(() => WarmthOS.home());
    await page.waitForFunction(() => WarmthOS.depth === 0 && !document.querySelector('.wos-moving,.wos-slash'));
  };
  await go('sc_focus', '#/focus');
  await go('sc_ledger', '#/ledger');
  await go('sc_cash', '#/ledger');
  await go('notes', '#/notes?view=memo');

  // 5 移到下一頁／上一頁、改名與還原名字、移除（功能還在目錄裡）
  const n = (await lay()).pages.length;
  await home.evaluate(() => { const i = WOS.instance(), w = i.where(i.state.L, 'photos'); i.toPage('photos', w.p + 1); });
  s = await lay(); assert.ok(s.pages[2].includes('photos')); assert.equal(s.page, 2); assert.ok(s.pages.length >= n);
  await home.evaluate(() => WOS.instance().toPage('photos', 0));
  s = await lay(); assert.ok(s.pages.flat().filter((x) => x === 'photos').length === 1);
  await home.evaluate(() => WOS.instance().removeApp('sc_ledger'));
  await home.locator('.dk-snack button').click();   // 移除一個也能復原
  s = await lay(); assert.ok(s.pages.flat().includes('sc_ledger'), '復原後圖示回來');
  await home.evaluate(() => WOS.instance().removeApp('sc_ledger'));
  s = await lay(); assert.ok(!s.pages.flat().includes('sc_ledger')); assert.ok(!s.lib.includes('sc_ledger'), '捷徑不用另外記在已移除');

  // 6 恢復預設排列：小組件與名字不動，可以復原
  const before = await home.evaluate(() => { localStorage.setItem('warmth.home.labels.v1', '{"notes":"我的備忘"}'); return JSON.stringify(WOS.instance().state.wl); });
  await home.evaluate(() => WOS.instance().openDesk('sc'));
  await panel.getByRole('button', { name: '恢復預設排列' }).tap();
  await panel.getByRole('button', { name: '恢復', exact: true }).tap();
  await panel.waitFor({ state: 'detached' });
  s = await lay();
  assert.deepEqual(s.pages.flat(), ['forum', 'closet', 'mood', 'me', 'neon', 'travel', 'games', 'chizu', 'bluu', 'market']);
  assert.deepEqual(s.dock, ['chat', 'moments', 'photos', 'music']);
  assert.equal(await home.evaluate(() => WOS.instance().A.bluu.href), 'Bluu.html');
  assert.deepEqual(s.F, {});
  assert.equal(await home.evaluate(() => JSON.stringify(WOS.instance().state.wl)), before);
  assert.equal(await home.evaluate(() => localStorage.getItem('warmth.home.labels.v1')), '{"notes":"我的備忘"}');

  // 7 重新打開：排版還在，不會自己多出圖示；別的分頁改了排版，主畫面跟著變
  home = await boot();
  assert.deepEqual((await lay()).pages, s.pages);
  await page.evaluate(() => { const o = JSON.parse(localStorage.getItem('warmth.home.layout')); o.L.pages[1].push('sc_habits'); const v = JSON.stringify(o); localStorage.setItem('warmth.home.layout', v); });
  await home.waitForFunction(() => WOS.instance().state.L.pages.flat().includes('sc_habits'));
  assert.ok(await home.locator('[data-app="sc_habits"]').count());

  // 8 聊天組合包：取得前「＋」裡沒有，只說在哪裡拿；取得後收成一個資料夾，只留三個入口；移除就整包離開
  await home.evaluate(() => WOS.instance().openDesk('sc'));
  const plus = home.getByRole('dialog', { name: '新增到主畫面' });
  await plus.locator('.dk-q input').fill('信箱');
  assert.equal(await plus.locator('.dk-app[data-id="mail"]').count(), 0);
  await plus.locator('.dk-q input').fill('');
  await plus.locator('.dk-pack button').tap();
  const market = await (await page.waitForSelector('.wos-win.top[data-page="Market"] iframe')).contentFrame();
  const chip = market.locator('#mk-talkpack .mk-pack-a button');
  await chip.first().waitFor();
  assert.deepEqual(await market.evaluate(() => YWBuiltin.LIST.filter(x => ['hop','drawparty','festival'].includes(x.id))), []);
  assert.deepEqual(await chip.allTextContents(), ['情侶空間', '信箱', '通信']);
  assert.ok(await chip.first().isDisabled());
  await market.locator('#mk-talkpack [data-bi="get"]').tap();
  await market.locator('#mk-talkpack [data-bi="del"]').waitFor();
  assert.ok(await chip.first().isEnabled());
  await page.evaluate(() => WarmthOS.home());
  await home.waitForFunction(() => Object.keys(WOS.instance().state.F).length === 1);
  s = await lay();
  const pack = Object.keys(s.F)[0];
  assert.deepEqual([...s.F[pack].apps].sort(), ['couple', 'mail', 'phone']); assert.equal(s.F[pack].n, '聊天組合包');
  assert.equal(s.pages.at(-1).at(-1), pack);
  assert.equal(await home.evaluate(() => WOS.instance().A.angel), undefined);
  assert.match(await home.evaluate(() => WOS.instance().A.chat.k), /ANGEL\.NET/);
  assert.equal(await home.evaluate(() => WOS.instance().A.phone.n), '通信');
  assert.equal(await home.evaluate(() => WOS.instance().A.notes.href), 'Chizu.html#/notes?view=memo');
  assert.deepEqual(await home.evaluate(() => WOS.instance().state.wl.filter(w => ['bottle','mail'].includes(w.k))), []);
  assert.equal(await home.locator('.wbt[data-wb]').count(),0);
  // 通信：電話的三頁和短信是同一組分頁，來回都到對的那一頁
  await home.evaluate(() => WOS.instance().setState({ page: 0 }));
  assert.ok(await home.evaluate(()=>localStorage.getItem('warmth.hint.chat.offered.v1')));
  assert.equal(await hint().count(),0,'重開桌面不重播聊天提示');
  await home.evaluate(()=>YWHomeChat.reset());
  await hint().waitFor();
  await home.evaluate(() => WOS.instance().setState({ phone: true, tab: 'recent', rec: [] }));
  await hint().waitFor({ state: 'hidden' });
  assert.equal(await home.evaluate(() => localStorage.getItem('warmth.hint.chat.v1')), null, '開啟通信只暫停提示');
  const recentStatus = home.getByRole('status');
  await recentStatus.filter({ hasText: '還沒有通話紀錄' }).waitFor();
  await home.locator('.phrf').getByRole('button', { name: '未接來電' }).tap();
  await recentStatus.filter({ hasText: '沒有未接來電' }).waitFor();
  await home.locator('.phrf').getByRole('button', { name: '全部' }).tap();
  await recentStatus.filter({ hasText: '還沒有通話紀錄' }).waitFor();
  await home.getByRole('button', { name: '短信', exact: true }).tap();
  const sms = await (await page.waitForSelector('.wos-win.top[data-page="Messages"] iframe')).contentFrame();
  await sms.locator('.mtabs').waitFor();
  assert.deepEqual((await sms.locator('.mtabs > *').allTextContents()).map((t) => t.trim()), ['最近通話', '聯絡人', '撥號', '短信']);
  await page.waitForFunction(() => !document.querySelector('.wos-moving,.wos-slash'));
  await sms.locator('.mtabs a').nth(2).tap();
  await home.waitForFunction(() => { const i = WOS.instance().state; return i.phone && i.tab === 'keypad' && !location.hash; });
  await home.evaluate(() => WOS.instance().setState({ phone: false }));
  await page.evaluate(() => localStorage.setItem('warmth.market.builtin', '[]'));
  await home.waitForFunction(() => !Object.keys(WOS.instance().state.F).length && !WOS.instance().state.L.pages.flat().includes('phone'));

  // 9 小組件分頁還能加
  await home.evaluate(() => WOS.instance().openDesk('w'));
  const again = home.getByRole('dialog', { name: '新增到主畫面' });
  await again.waitFor();
  assert.ok(await again.locator('.dk-w').count() > 10);
  await again.getByRole('button', { name: '關閉', exact: true }).tap();
  await home.waitForFunction(() => !WOS.instance().state.libOn);
  await home.evaluate(()=>WOS.instance().wAdd('bottle','s'));
  await home.waitForFunction(()=>WOS.instance().state.wl.filter(w=>w.k==='bottle').length===1);
  await home.waitForFunction(()=>WarmthDesk.visibleWidgets(WOS.instance().state.wl).some(w=>w.k==='bottle'));
  // 從舊通知的入口返回，不能在移除組合包後繼續啟動短信
  await home.evaluate(()=>WOS.go('Messages.dc.html'));
  await page.waitForSelector('.wos-win.top[data-page="Market"] iframe');
  await market.locator('#mk-talkpack [data-bi="get"]').waitFor();
  assert.deepEqual(errors, []);
  console.log('✓ 主畫面核心應用＋捷徑');
} finally { await browser.close(); srv.close(); }
