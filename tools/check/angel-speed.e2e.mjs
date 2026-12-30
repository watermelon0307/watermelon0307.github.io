// Exercise the actual chat launch path without relying on wall-clock limits.
// All requests are local and each run owns a disposable SQLite profile.
import assert from 'node:assert/strict';
import { withAngel } from './angel-fixture.mjs';

const screen = { width: 390, height: 844 };
const touch = { mobileTouch: true };
const chatFrame = '.wos-win.top.ready[data-page="Main"] iframe';
const count = 128;
function seed(count) {
  const db = YWVecMemApp.db;
  angelAdd('bench', { emotion: { showMood: false } });
  const start = Date.now() - 30000;
  db.tx(() => {
    for (let i = 0; i < count; i++) {
      const id = 'pers_' + i,
        ts = start - i * 60000;
      db.run(
        'INSERT INTO characters(id,name,data,avatar,created_at,updated_at) SELECT ?,?,data,?,?,? FROM characters WHERE id=?',
        id,
        '樣本' + i,
        '',
        ts,
        ts,
        'bench',
      );
      db.run(
        "INSERT INTO conversations(id,type,title,members,settings,last_message_at,last_read_at,created_at) VALUES(?,'direct','',?,'{}',?,?,?)",
        'thread_' + i,
        JSON.stringify([id]),
        ts,
        ts - 1,
        ts - 6000,
      );
      db.run(
        "INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES(?,?,?,'text',?,?)",
        'message_' + i,
        'thread_' + i,
        id,
        '訊息' + i,
        ts,
      );
    }
  });
  WarmthOS.show('Main');
}

await withAngel(
  async (page) => {
    page.setDefaultTimeout(18000);
    await page.evaluate(seed, count);
    const chat = await (await page.waitForSelector(chatFrame)).contentFrame();
    const list = chat.locator('[data-pane=wx-inbox]');
    const rows = list.locator('.wf-window .cs-row');
    await rows.first().waitFor();
    await chat.waitForFunction(() => WOS.instance()?.__live?.keyOfConv.thread_1 && WOS.instance().__xm);
    const stats = await chat.evaluate(() => {
      const i = WOS.instance();
      const v = i.renderVals();
      return {
        available: i.ORDER.length,
        rows: v.rows.length,
        stories: v.stories.length,
        invites: v.newOpts.length,
        hidden: document.querySelectorAll('.gc > button[aria-label]').length,
      };
    });
    assert.deepEqual(stats, { available: count, rows: 0, stories: 0, invites: 0, hidden: 0 });
    assert.ok((await rows.count()) < 32);
    const assets = (f) =>
      f.evaluate(() =>
        performance.getEntriesByType('resource').map((e) => new URL(e.name).pathname.split('/').at(-1)),
      );
    const threadTools = ['chat-files.js', 'chat-forms.js', 'chat-sing.js', 'chat-call.js',
      'chat-pics.js', 'chat-pics.css', 'pinch-view.js', 'chat-travel.js'];
    const special = ['chat-taisho.js', 'chat-taisho.css'];
    const optional = [...threadTools, ...special, 'ime.js', 'chat-cover.js', 'chat-glass.js'];
    // The calendar needs to observe incoming role replies even if a thread
    // has never been opened. Only the per-thread tools may wait for intent.
    await chat.waitForFunction(() => window.WarmthState?.watch?.on && !!window.YWMoodStore);
    assert.equal((await assets(chat)).filter((name) => name === 'state-engine.js').length, 1);
    assert.deepEqual(
      (await assets(chat)).filter((url) => optional.includes(url)),
      [],
    );
    const open = async (name) => {
      await list.locator('[data-chat-angel="' + name + '"]').tap();
      return (
        await chat.waitForSelector('.wos-nest.on.ready iframe[src*="' + name + '.html"]')
      ).contentFrame();
    };
    const back = async () => {
      await page.evaluate(() => WarmthOS.back());
      await chat.locator('.wos-nest.on').waitFor({ state: 'detached' });
    };
    const angel = await open('Angel');
    const feed = angel.locator('#an-tab-feed');
    const live = angel.locator('#an-tab-live');
    await feed.waitFor();
    const media = ['an-room.js', 'an-library.js', 'an-fm.js', 'ncm-client.js', 'dial.css'];
    assert.deepEqual(
      (await assets(angel)).filter((url) => media.includes(url)),
      [],
    );
    // Fail one stylesheet, then change tabs while its retry is pending.
    await page.route('**/air/dial.css*', (route) => route.abort(), { times: 1 });
    await live.click();
    const retry = angel.locator('#anmain [data-a="reload"]');
    await retry.waitFor();
    let release;
    const hold = new Promise((resolve) => {
      release = resolve;
    });
    const request = page.waitForRequest('**/air/dial.css*');
    await page.route(
      '**/air/dial.css*',
      async (route) => {
        await hold;
        await route.continue();
      },
      { times: 1 },
    );
    try {
      await retry.click();
      await request;
      await feed.click();
    } finally {
      release();
    }
    await angel.waitForFunction(
      () => AN.room && AN.fm && document.querySelector('link[href*="air/dial.css"]')?.sheet,
    );
    assert.equal(await feed.getAttribute('aria-selected'), 'true');
    assert.equal(await angel.locator('#anmain .an-subs').count(), 0);
    await live.click();
    await angel.locator('#anmain [data-sub="fm"]').waitFor();
    for (const file of media) {
      assert.equal(
        await angel.locator('head script[src*="' + file + '"],head link[href*="' + file + '"]').count(),
        1,
        file,
      );
    }
    await back();
    console.log('✓ 角色動態延後載入直播，資源失敗可重試，快速換頁不會被舊結果蓋掉');

    const stars = await open('Social');
    await stars.locator('.st-hero').waitFor();
    const secondary = ['boards.mjs', 'people.mjs', 'picker.mjs', 'tag-words.mjs', 'echo-voice.mjs'];
    const home = await assets(stars);
    assert.deepEqual(
      home.filter((url) => secondary.includes(url)),
      [],
    );
    for (const asset of ['planets.mjs', 'service.mjs', 'interests-data.mjs', 'universe.css']) {
      assert.equal(home.filter((url) => url === asset).length, 1, asset);
    }
    // The JS module graph can remember a failed fetch after reconnecting
    // (WebKit). Only the star panel may reload, not the chat underneath.
    await chat.evaluate(() => {
      window.retainedChat = WOS.instance();
    });
    const dictionary = '**/social/stars/tag-words.mjs*';
    const interrupt = (route) => route.abort();
    await page.route(dictionary, interrupt);
    await stars.locator('[aria-label="你的興趣"]').first().click();
    const failure = stars.locator('main .st-empty');
    await failure.getByText('暫時無法開啟').waitFor();
    assert.doesNotMatch(await failure.innerText(), /https?:|\.mjs|import/i);
    await page.unroute(dictionary, interrupt);
    await failure.getByRole('button', { name: '重試' }).click();
    await stars.locator('.st-tags-pool button').first().waitFor();
    assert.equal(await stars.evaluate(() => history.state?.starRetry), undefined);
    assert.equal(
      await chat.evaluate(() => !!window.retainedChat && window.retainedChat === WOS.instance()),
      true,
    );
    assert.ok((await assets(stars)).includes('picker.mjs'));
    await page.evaluate(() => WarmthOS.back());
    await stars.locator('.st-hero').waitFor();
    // Sheet teardown removes its children. The next toast must reuse the
    // original live region, and a late dismiss must not clear the new alert.
    assert.ok(
      await stars.evaluate(async () => {
        const { toast } = await import('./social/ui.mjs');
        const dialog = document.querySelector('dialog');
        const region = document.getElementById('toast');
        dialog.showModal();
        const dismiss = toast('已複製');
        const inside = dialog.contains(region);
        const closed = new Promise((done) => dialog.addEventListener('close', done, { once: true }));
        dialog.close();
        await closed;
        const clear = toast('已儲存');
        dismiss();
        const visible =
          region.isConnected && region.classList.contains('show') && region.textContent === '已儲存';
        clear();
        return inside && visible && !region.classList.contains('show');
      }),
    );
    await back();
    console.log('✓ 興趣星球按需載入編輯器，字典中斷後可重試，關閉面板後仍能顯示通知');

    await list.locator('.wx-scroll').evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await rows.filter({ hasText: '樣本127' }).first().waitFor();
    assert.ok((await rows.count()) < 32);
    const search = list.locator('#wx-q');
    await search.fill('樣本116');
    const match = list.locator('.wx-sres [data-wx=open]').filter({ hasText: '樣本116' }).first();
    await match.waitFor();
    assert.ok(await search.evaluate((input) => document.activeElement === input));
    await match.click();
    await chat.waitForFunction(
      () =>
        WOS.instance().__viewingConv() === 'thread_116' &&
        document.querySelector('#msglist')?.textContent.includes('訊息116'),
    );
    await chat.waitForFunction(() =>
      performance.getEntriesByType('resource').some((e) => e.name.includes('chat-sing.js')),
    );
    const files = await assets(chat);
    for (const file of threadTools) assert.ok(files.includes(file), file);
    assert.deepEqual(files.filter(name => special.includes(name)), []);
    assert.equal(files.filter((name) => name === 'state-engine.js').length, 1);
    assert.ok(!files.includes('ime.js'));
    assert.ok(!files.includes('ja-reading.js'));
    await chat.waitForFunction(()=>typeof window.WarmthReading==='function');
    let reads=0;
    await page.route('**/os/ja-reading.js',route=>++reads===1 ?
      route.fulfill({status:503,headers:{'cache-control':'no-store'}}) : route.continue());
    await chat.evaluate(() => {
      const box = document.createElement('div');
      document.body.append(box);
      window.readingTest=WarmthReading(box, '今日はいい天気です。');
    });
    assert.equal(reads,0);
    await chat.evaluate(()=>{ readingTest.open=true; });
    await chat.waitForFunction(()=>readingTest.textContent.includes('收合後可重試'));
    assert.ok(!(await assets(chat)).includes('ime.js'));
    await chat.evaluate(()=>{ readingTest.open=false; });
    await chat.evaluate(()=>{ readingTest.open=true; });
    await chat.waitForFunction(() => document.querySelector('body > details [lang=ja]'));
    assert.equal(reads,2);
    assert.ok(await chat.evaluate(()=>readingTest.isConnected && !!readingTest.querySelector('[lang=ja]')));
    assert.ok((await assets(chat)).includes('ime.js'));
    // A room's metadata can arrive after the first render. Every skin
    // in the catalog must still be reachable through the lazy entry.
    await chat.evaluate(() => {
      const i = WOS.instance();
      i.__live.charOf[i.state.who].id = 'official_tanjiro';
      i.setState({});
    });
    await chat.waitForFunction(() => !!window.YWTaisho && !!document.querySelector('.cr-room.ts-on') &&
      !!document.querySelector('link[href="chat-taisho.css"]')?.sheet);
    await chat.evaluate(() => WOS.instance().__openConv('thread_1'));
    await chat.waitForFunction(() => document.querySelector('.cr-room:not(.ts-on)'));
    for (const file of special) assert.equal((await assets(chat)).filter(f => f === file).length, 1, file);
    const selector = await chat.evaluate(async () => {
      const adapter = await (await fetch('adapt/chat.js')).text();
      return [adapter.match(/const specialRooms = \/(.*)\//)?.[1], Object.keys(YWTaisho.chars)];
    });
    const pattern = new RegExp(selector[0]);
    for (const key of selector[1]) assert.ok(pattern.test('official_' + key), key);
    assert.ok(!pattern.test('official_other'));
    assert.equal(await page.evaluate(() => sim.calls), 0);
    console.log('✓ 128 段對話只掛載可見區附近的列，捲動搜尋、開啟指定對話與延遲載入讀音工具');
  },
  screen,
  undefined,
  touch,
);

for (const mode of ['panel', 'switch', 'shortcut', 'retry', 'kit-retry', 'kit-switch']) {
  await withAngel(
    async (page) => {
      let release;
      const gate = new Promise((resolve) => (release = resolve));
      const loadingPanel = mode === 'panel' || mode === 'shortcut' || mode.startsWith('kit-');
      const switched = mode.endsWith('switch');
      const failed = mode === 'retry' || mode.startsWith('kit-');
      let requests = 0;
      await page.route(loadingPanel ? '**/chat-plus.js*' : '**/chat-pics.js*', async (route) => {
        await gate;
        if (++requests === 1 && failed) return route.abort();
        await route.continue();
      });
      try {
        page.setDefaultTimeout(15000);
        await page.evaluate(seed, 3);
        const chat = await (await page.waitForSelector(chatFrame)).contentFrame();
        await chat.waitForFunction(() => WOS.instance()?.__live?.keyOfConv.thread_1);
        await chat.evaluate(() => WOS.instance().__openConv('thread_1'));
        const photo = chat.locator('.cr-inbar [data-xpq="photo"]');
        if (mode === 'shortcut') {
          await chat.evaluate(() => WCS.set('lime'));
          await photo.tap();
          await photo.tap();
        } else {
          if (!loadingPanel) await chat.waitForFunction(() => !!WOS.instance().__xpKit);
          await chat.locator('.cr-inbar button.cr-plus').first().tap();
          await chat.locator('.cr-tool:visible').filter({ hasText: '照片' }).first().tap();
        }
        assert.deepEqual(
          await chat.evaluate(() => {
            const i = WOS.instance();
            return [!!i.__pics, i.state.threads[i.state.who].length, i.state.sheet];
          }),
          [false, 1, ''],
        );
        if (switched) {
          await chat.evaluate(() => {
            const i = WOS.instance();
            i.__openConv('thread_2');
            i.__openConv('thread_1');
          });
        }
        if (mode === 'retry') await chat.waitForFunction(() => !!WOS.instance().__xm);
        release();
        await chat.waitForFunction(() => !!WOS.instance()?.__pics);
        if (!switched) {
          await chat.waitForSelector('.pk-sheet.xp-in');
          assert.match(await chat.locator('.pk-sheet h3').innerText(), /樣本1/);
        }
        assert.equal(await chat.locator('.pk-sheet').count(), switched ? 0 : 1);
        assert.equal(requests, failed ? 2 : 1);
        assert.equal(await chat.evaluate(() => [!!WOS.instance().__attachPicker,
          document.querySelectorAll('[data-wos-src="chat-plus.js"]').length,
          document.querySelectorAll('[data-wos-src="chat-pics.js"]').length].join(',')), 'false,1,1');
        assert.equal(await page.evaluate(() => sim.calls), 0);
        await chat.waitForFunction(() => !!WOS.instance().__xm);
        const labels = await chat.evaluate(() => {
          const i = WOS.instance(), key = i.state.who, original = i.state.threads[key];
          // Render a group, including reactions from the collapsed image.
          // Only the disposable in-memory view changes, not the database.
          const image = { ...original.at(-1), from:'me', text:'', pic:'./icon.png',
            alb:{ctx:['已選的原文']}, grp:{id:'one-group'} };
          try {
            i.state.threads[key] = [
              { ...image, id:'picture1',sid:'picture1',reacts:{one:'☀'} },
              { ...image, id:'picture2',sid:'picture2',edited:true }
            ];
            const m = i.renderVals().msgs.at(-1);
            return [m.pkOn,m.xMetaOn,m.xMeta];
          } finally { i.state.threads[key] = original; }
        });
        assert.deepEqual(labels,[true,true,'已編輯 · ☀ · 附上時間和 2 句當時的對話']);
        console.log('✓ 延遲載入照片工具期間保留第一次操作，切換對話時取消', mode);
      } finally {
        release();
      }
    },
    screen,
    undefined,
    touch,
  );
}

await withAngel(
  async (page) => {
    await page.route('**/wx.css*', (route) => route.abort());
    await page.evaluate(seed, 3);
    const chat = await (await page.waitForSelector(chatFrame)).contentFrame();
    const first = chat.locator('.gc > button[aria-label]').filter({ hasText: '樣本0' }).first();
    await first.waitFor();
    assert.equal(await chat.evaluate(() => WOS.instance().renderVals().rows.length), 3);
    await first.click();
    await chat.waitForFunction(() => WOS.instance().__viewingConv() === 'thread_0');
    console.log('✓ 主要樣式載入失敗時仍能從基本列表開啟聊天');
  },
  screen,
  undefined,
  touch,
);

await withAngel(
  async (page) => {
    const root = '**/social/stars/app.mjs*';
    const interrupt = (route) => route.abort();
    await page.route(root, interrupt);
    await page.evaluate(() => WarmthOS.nav('Main.dc.html#angel'));
    const chat = await (await page.waitForSelector(chatFrame)).contentFrame();
    const stars = await (
      await chat.waitForSelector('.wos-nest.on.ready iframe[src*="Social.html"]')
    ).contentFrame();
    const retry = stars.locator('main').getByRole('button', { name: '重試' });
    await retry.waitFor();
    await page.unroute(root, interrupt);
    await retry.click();
    await stars.locator('.st-hero').waitFor();
    assert.equal(await stars.evaluate(() => history.state?.starRetry), undefined);
    // A hidden inbox must not compete with the user's selected destination.
    assert.deepEqual(
      await chat.evaluate(() => [
        document.documentElement.classList.contains('wos-covered'),
        !!document.querySelector('#xp-css'),
        !!document.querySelector('script[data-wos-src="chat-files.js"]'),
      ]),
      [true, false, false],
    );
    await page.evaluate(() => WarmthOS.back());
    await chat.waitForFunction(
      () => !!WOS.instance()?.__xm && !document.documentElement.classList.contains('wos-covered'),
    );
    console.log('✓ 直達星球下載中斷後可重試，暫緩的聊天工具會在返回時恢復');
  },
  screen,
  undefined,
  touch,
);
