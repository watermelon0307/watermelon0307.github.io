// Disposable local account only. Real chat, role feed, SQLite and interest editor.
// The test guest has no Supabase connection. No messages leave the browser.
import { strict as assert } from 'node:assert';
import { withAngel } from './angel-fixture.mjs';
import { join } from 'node:path';
import { mkdir } from 'node:fs/promises';

await withAngel(
  async (page) => {
    page.setDefaultTimeout(16000);
    const shot = async (name) => {
      if (!process.env.ANGEL_INBOX_SHOTS) return;
      await mkdir(process.env.ANGEL_INBOX_SHOTS, { recursive: true });
      await page.screenshot({
        path: join(process.env.ANGEL_INBOX_SHOTS, name + '.png'),
        animations: 'disabled',
      });
    };
    const created = await page.evaluate(async () => {
      const db = YWVecMemApp.db;
      angelAdd('s1', { emotion: { showMood: false } });
      db.run("UPDATE characters SET name='風鈴' WHERE id='s1'");
      db.run(
        "INSERT INTO conversations(id,type,title,members,settings,created_at) VALUES('wind-chat','direct','',?,?,?)",
        JSON.stringify(['s1']),
        '{}',
        sim.now,
      );
      db.run(
        "INSERT INTO footprints(id,character_id,kind,title,detail,src,created_at) VALUES('fp_art_s1_a','s1','artifact','PRIVATE_TITLE','PRIVATE_DETAIL','ai',?)",
        sim.now,
      );
      db.run(
        "INSERT INTO footprints(id,character_id,kind,title,detail,src,created_at) VALUES('fp_life_s1_a','s1','life','攝影 PRIVATE_TITLE','PRIVATE_DETAIL','ai',?)",
        sim.now,
      );
      await api('characters/s1/state');
      await api('an/tick', { sync: true, syncOnly: true });
      await api('an/cfg', { freq: 'normal', ai: false, soul: true });
      for (let i = 0; i < 4; i++) await api('an/tick', {});
      const rows = db.all("SELECT id,kind,text FROM an_posts WHERE author='s1'");
      const original = rows.find((row) => row.kind === 'post');
      if (original)
        db.run(
          "INSERT INTO an_comments(id, post, author, text, gen, created_at) VALUES('sunset',?,'s1','剛好拍到了粉橘色的夕陽。','ai',?)",
          original.id,
          sim.now,
        );
      return rows;
    });
    const post = created.find((x) => x.kind === 'post');
    assert.ok(post && created.some((x) => x.kind === 'story'), JSON.stringify(created));
    assert.doesNotMatch(JSON.stringify(created), /PRIVATE_/);
    const apps = () =>
      page.evaluate(() => Array.from(document.querySelectorAll('.wos-win'), (w) => w.dataset.page));
    const button = (scope, name) => scope.getByRole('button', { name, exact: true }).first();
    const back = () => page.evaluate(() => WarmthOS.back());
    const home = page.frameLocator('.wos-win.top[data-page="Home"] iframe');
    await home.locator('a[href="Main.dc.html"]:visible').first().click();
    const chat = page.frameLocator('.wos-win.top.ready[data-page="Main"] iframe');
    const choices = chat.locator('[data-pane="wx-inbox"] .chat-angel:visible');
    const openRoles = () => button(choices, 'ANGEL.NET').click();
    const openStars = () => button(choices, '興趣星球').click();
    const angel = chat.frameLocator('.wos-nest.on iframe[src*="Angel.html"]');
    const stars = chat.frameLocator('.wos-nest.on iframe[src*="Social.html"]');
    const inbox = async () => {
      await choices.waitFor();
      assert.deepEqual(await apps(), ['Home', 'Main']);
      assert.equal(await chat.locator('.wos-nest.on').count(), 0);
    };
    await choices.waitFor();
    assert.equal(await chat.locator('iframe[src*="Angel.html"],iframe[src*="Social.html"]').count(), 0);
    assert.equal(await choices.count(), 1);
    const tabs = chat.locator('[data-pane="wx-inbox"].on');
    for (const filter of ['all', 'unread']) {
      assert.equal(
        await tabs.locator('button[data-wx="filter"][data-f="' + filter + '"]:visible').count(),
        1,
      );
    }
    await tabs.locator('button[data-wx="filter"][data-f="unread"]').first().click();
    await tabs.locator('button[data-f="unread"][aria-pressed="true"]').first().waitFor();
    await tabs.locator('button[data-wx="filter"][data-f="all"]').first().click();
    await tabs.locator('button[data-f="all"][aria-pressed="true"]').first().waitFor();
    await shot('chat');
    const quick = tabs.locator('[data-wx="quick"]:visible').first();
    const shortcut = chat.locator('[data-wx="angel-compose"]:visible').first();
    const editor = angel.locator('#an-c-t');
    const mine = () =>
      page.evaluate(() => YWVecMemApp.db.all("SELECT text,vis FROM an_posts WHERE author='me'"));
    const draft = '想起一首歌，明天再把它寫完。';
    await quick.click();
    await shortcut.waitFor();
    const shortcuts = chat.locator('.wx-sheet.on .wx-grid button');
    const isFocused = (element) => element.evaluate((el) => document.activeElement === el);
    await shortcuts.first().press('Shift+Tab');
    assert.ok(await isFocused(shortcuts.last()));
    await shortcuts.last().press('Tab');
    assert.ok(await isFocused(shortcuts.first()));
    await shortcuts.first().press('Escape');
    await chat.locator('.wx-sheet.on').waitFor({ state: 'detached' });
    assert.ok(await isFocused(quick));
    await quick.click();
    await shortcut.waitFor();
    await shot('quick');
    await shortcut.click();
    await editor.waitFor();
    assert.equal(await editor.inputValue(), '');
    assert.equal(await angel.locator('[data-resume]').isVisible(), false);
    // A code point counts once, even when it occupies two UTF-16 units.
    await editor.fill('🌙'.repeat(500));
    assert.equal(await angel.locator('#an-c-count').innerText(), '500 / 500');
    assert.ok(await angel.locator('[data-send]').isEnabled());
    await editor.fill('藍'.repeat(501));
    assert.ok(await angel.locator('[data-send]').isDisabled());
    assert.equal(await editor.getAttribute('aria-invalid'), 'true');
    await editor.fill(draft);
    await angel.locator('button[data-vis="private"]').click();
    await back();
    await editor.waitFor({ state: 'hidden' });
    await button(angel, '繼續寫動態').waitFor();
    assert.ok(!(await angel.locator('#anmain').innerText()).includes(draft));
    await angel.locator('#an-tab-people').click();
    await angel.locator('#an-tab-people[aria-selected="true"]').waitFor();
    await back();
    await inbox();
    assert.ok(!(await tabs.innerText()).includes(draft));
    await chat.locator('.wos-nest').waitFor({ state: 'detached' });
    assert.ok(await isFocused(quick));
    await quick.click();
    await shortcut.click();
    await editor.waitFor();
    assert.equal(await editor.inputValue(), draft);
    assert.ok(await angel.locator('[data-resume]').isVisible());
    assert.equal(await angel.locator('button[data-vis="private"]').getAttribute('aria-pressed'), 'true');
    await shot('resume');
    await editor.fill('');
    assert.equal(await angel.locator('[data-resume]').isVisible(), false);
    await angel.locator('#ansheet [data-a="close"]').first().click();
    await editor.waitFor({ state: 'hidden' });
    await button(angel, '發布動態').waitFor();
    await back();
    await inbox();
    assert.deepEqual(await mine(), []);
    console.log(
      'PASS + opens an unsent draft, 500 code points, restores privacy after closing, clears on edit.',
    );
    await openRoles();
    await angel.locator('#an-tab-feed[aria-selected="true"]').waitFor();
    const card = angel.locator('#anmain article[data-post="' + post.id + '"]');
    await card.waitFor();
    assert.match(await card.innerText(), /AI/);
    assert.doesNotMatch(await card.innerText(), /PRIVATE_/);
    assert.ok((await card.innerText()).includes(post.text));
    assert.deepEqual(await apps(), ['Home', 'Main']);
    assert.equal(await angel.locator('body').evaluate(() => WOS.nested && WOS.live), true);
    const roleChat = button(card, '和風鈴聊天');
    await roleChat.waitFor();
    await shot('feed');
    const recent = angel.locator('#anrecent');
    assert.equal(await recent.locator('button').count(), 0);
    await page.setViewportSize({ width: 1300, height: 850 });
    const author = recent.locator('button[data-id="s1"]');
    await author.waitFor();
    assert.match(await author.innerText(), /風鈴[\s\S]*AI/);
    assert.doesNotMatch(await recent.innerText(), /PRIVATE_/);
    const column = () => card.evaluate((node) => [node.offsetLeft, node.offsetWidth]);
    const originalColumn = await column();
    await shot('desktop');
    await author.click();
    const detail = angel.locator('#anaside');
    await detail.locator('button[data-go="chat"]').first().waitFor();
    assert.ok(!(await recent.isVisible()));
    assert.deepEqual(await column(), originalColumn);
    assert.ok(await detail.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
    await detail.locator('[data-a="close"]').first().click();
    await author.waitFor();
    await page.setViewportSize({ width: 390, height: 844 });
    await author.waitFor({ state: 'detached' });
    await roleChat.waitFor();
    console.log('PASS desktop shortcuts use existing public AI posts and leave the timeline in place.');
    const basis = card.locator('.an-source');
    await basis.locator('summary').click();
    assert.ok(await basis.locator('p').isVisible());
    await basis.locator('summary').click();
    const targets = await card
      .locator('button')
      .evaluateAll((nodes) => nodes.map((x) => x.getBoundingClientRect().height));
    assert.ok(targets.length >= 7 && targets.every((height) => height >= 43.9), JSON.stringify(targets));
    await card.locator('button[data-a="like"]').click();
    await card.locator('button[data-a="like"][aria-pressed="true"]').waitFor();
    await card.locator('button[data-a="open"]').click();
    const reply = '我也喜歡拍夕陽。';
    const message = angel.locator('.an-reply textarea');
    const send = angel.locator('.an-reply button[type="submit"]');
    await angel.locator('[data-reply="sunset"]').click();
    await message.fill('🌙'.repeat(300));
    assert.equal(await angel.locator('.an-reply-meta small').innerText(), '300 / 300');
    assert.ok(await send.isEnabled());
    await message.fill('文'.repeat(301));
    assert.ok(await send.isDisabled());
    await message.fill(reply);
    await back();
    await message.waitFor({ state: 'hidden' });
    await card.locator('button[data-a="open"]').click();
    await message.waitFor();
    assert.equal(await message.inputValue(), reply);
    const cancelTarget = button(angel, '取消回覆 風鈴');
    await cancelTarget.waitFor();
    await shot('reply-target');
    await cancelTarget.click();
    assert.equal(await message.inputValue(), reply);
    assert.equal(await message.getAttribute('placeholder'), '寫留言…');
    await send.click();
    await angel.getByText(reply, { exact: true }).first().waitFor();
    assert.deepEqual(
      await page.evaluate(() =>
        YWVecMemApp.db.all("SELECT text,reply_to FROM an_comments WHERE author='me'"),
      ),
      [{ text: reply, reply_to: null }],
    );
    await shot('comment');
    console.log(
      'PASS comment draft with target restored, cancel keeps text, 300 character limit, exactly one comment.',
    );
    await back();
    await angel.locator('.an-reply').waitFor({ state: 'hidden' });
    const note = '今天在車站畫了一朵雲。';
    await button(angel, '發布動態').click();
    await angel.locator('#an-c-t').fill(note);
    await angel.locator('button[data-vis="private"]').click();
    await shot('private-post');
    await angel.locator('[data-send]').click();
    const posted = angel.getByText(note, { exact: true }).first();
    await posted.waitFor();
    assert.equal(
      await angel.locator('article').filter({ hasText: note }).locator('[data-a="role-chat"]').count(),
      0,
    );
    assert.deepEqual(await mine(), [{ text: note, vis: 'private' }]);
    await angel.locator('.an-stars-link').click();
    const child = angel.frameLocator('.wos-nest.on iframe[src*="Social.html"]');
    await child.locator('.st-hero').waitFor();
    assert.equal(await angel.locator('html.wos-covered').count(), 1);
    assert.equal(await child.locator('html.wos-covered').count(), 0);
    await button(child, '返回角色動態').click();
    await angel.locator('html.wos-covered').waitFor({ state: 'detached' });
    await posted.waitFor();
    await button(angel, '返回').click();
    await inbox();
    console.log(
      'PASS chat → role feed, existing character posts and stories, like, comment, private post, stars and back. No Market or additional OS window.',
    );

    await openStars();
    await stars.locator('.st-hero').waitFor();
    assert.deepEqual(await apps(), ['Home', 'Main']);
    await shot('stars');
    await button(stars, '你的興趣').click();
    const progress = stars.locator('[role="progressbar"]');
    await progress.waitFor({ state: 'attached' });
    await stars.getByText('6/50', { exact: true }).first().waitFor();
    assert.equal(await progress.getAttribute('aria-valuemax'), '50');
    await stars.getByRole('heading', { name: '興趣標籤', exact: true }).waitFor();
    await stars.getByText('趣味タグ', { exact: true }).first().waitFor();
    await shot('tags');
    const count = await progress.getAttribute('aria-valuenow');
    await stars.locator('.st-tags-pool button[aria-pressed="false"]').first().click();
    await back();
    await stars.getByText('捨棄未儲存的變更？', { exact: true }).waitFor();
    await button(stars, '捨棄變更').click();
    await stars.locator('.st-hero').waitFor();
    await button(stars, '你的興趣').click();
    assert.equal(await progress.getAttribute('aria-valuenow'), count);
    await button(stars, '完成').click();
    await stars.locator('.st-profile-look').waitFor();
    await button(stars, '首頁').click();
    await button(stars, '返回聊天').click();
    await inbox();
    await openRoles();
    await posted.waitFor();
    assert.deepEqual(await mine(), [{ text: note, vis: 'private' }]);
    await card.locator('.an-txt[role=link]').press('Enter');
    await angel.getByText(reply, { exact: true }).first().waitFor();
    await back();
    await angel.locator('.an-reply').waitFor({ state: 'hidden' });
    await back();
    await inbox();
    await openStars();
    await button(stars, 'AI 星友').click();
    await button(stars, 'AI 角色社群').click();
    const profileFeed = stars.frameLocator('.wos-nest.on > iframe[src*="Angel.html"]');
    const source = profileFeed.locator('#anmain article[data-post="' + post.id + '"]');
    await source.waitFor();
    assert.equal(await stars.locator('html.wos-covered').count(), 1);
    assert.equal(await profileFeed.locator('html.wos-covered').count(), 0);
    await source.locator('button[data-a="profile"]').first().click();
    await profileFeed.locator('button[data-go="chat"]').first().click();
    const openedWindChat = () =>
      page.waitForFunction(() => {
        const main = document.querySelector('.wos-win.top[data-page="Main"] iframe')?.contentWindow;
        return (
          main?.WOS?.instance()?.__viewingConv?.() === 'wind-chat' &&
          !main.document.querySelector('.wos-nest.on')
        );
      });
    await openedWindChat();
    assert.deepEqual(await apps(), ['Home', 'Main']);
    console.log('PASS covered panel paused, active panel visible, profile → existing direct conversation.');
    await chat.locator('.cr-back:visible').first().click();
    await inbox();
    await openRoles();
    await roleChat.click();
    await openedWindChat();
    assert.deepEqual(await apps(), ['Home', 'Main']);
    assert.deepEqual(await mine(), [{ text: note, vis: 'private' }]);
    console.log('PASS one tap from an eligible AI post returns to its original chat.');
    assert.equal(await page.evaluate(() => sim.calls), 0);
    assert.equal(
      await page.evaluate(() => localStorage.getItem('warmth.market.builtin')?.includes('talkpack') || false),
      false,
    );
    console.log(
      'PASS 50-interest max, unsaved changes guard, return to chat, persisted role posts and comments, no external model.',
    );
  },
  { width: 390, height: 844 },
  null,
  { mobileTouch: true },
);
