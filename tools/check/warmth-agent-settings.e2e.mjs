import assert from 'node:assert/strict';
import { withAngel } from './angel-fixture.mjs';

const width = Number(process.env.AGENT_WIDTH || 390);
const height = Number(process.env.AGENT_HEIGHT || 844);
await withAngel(
  async (page) => {
    page.setDefaultTimeout(9000);
    const main = page.frameLocator('iframe[src*="Main.dc.html"]').last();
    const sheet = main.locator('.xm-sheet.in');
    const editor = sheet.locator('.xm-agent');
    const entry = sheet.locator('[data-xm=agent]');
    const nickname = sheet.locator('[data-nickname] input');
    const btn = (k) => editor.locator('[data-xa="' + k + '"]');
    const field = (k) => editor.locator('[name="' + k + '"]');
    const grant = (k) => editor.locator('[name=grants][value="' + k + '"]');
    const patrol = (k) => editor.locator('[name=patrol][value="' + k + '"]');
    const save = editor.locator('[type=submit]');
    const example = sheet.locator('[data-xm=agent-example]');
    const once = btn('once');
    const completed = editor.locator('[data-result] h3').filter({ hasText: '查詢完成' });
    const search = editor.getByRole('searchbox');
    const filter = (k) => editor.locator('[data-filter="' + k + '"]');
    const draft = main.locator('#draft');
    const snap = async (label) => {
      if (process.env.AGENT_SHOTS)
        await page.screenshot({
          path: process.env.AGENT_SHOTS + '/' + label + '-' + width + '.png',
          animations: 'disabled',
        });
    };
    const prefs = (actor) => page.evaluate((id) => WarmthAgent.preferences(id), actor);
    // A visible iframe can still be moving or partly underneath the old page.
    // Target stationary buttons here. return-input.e2e.mjs verifies in-flight taps.
    const settled = (name) => page.waitForFunction((name) =>
      WarmthOS.current === name && document.querySelector('.wos-win.top.ready')?.dataset.page === name &&
      !document.querySelector('.wos-moving'), name);
    const visitSource = async (path, selector, back) => {
      await btn('source').click();
      const source = page.frameLocator('iframe[src*="' + path + '"]').last();
      await source.locator(selector).first().waitFor();
      await settled(path.split('.')[0]);
      if (back) await source.locator(back).first().click();
      else await source.locator('body').evaluate(() => WOS.back());
      await page.locator('.wos-win.top.ready iframe[src*="Main.dc.html"]').waitFor();
      await settled('Main');
      await btn('source').waitFor();
    };
    const open = async () => {
      await entry.click();
      await editor.waitFor();
    };
    const settings = async () => {
      if (!(await main.locator('button[aria-label^="聊天設定："]:visible').count()))
        await main.locator('button[aria-label$="的資料卡"]:visible').first().click();
      await main.locator('button[aria-label^="聊天設定："]:visible').first().click();
      await entry.waitFor();
    };
    const fits = async () => {
      const result = await editor.evaluate((e) => {
        const scroll = e.querySelector('.xa-body');
        const box = e.getBoundingClientRect(),
          save = e.querySelector('[type=submit]').getBoundingClientRect();
        return [
          box.top >= 0 && box.bottom <= innerHeight + 1 && box.width <= 560,
          save.bottom <= box.bottom + 1,
          scroll.scrollWidth <= scroll.clientWidth + 1,
          scroll.clientHeight > 0,
        ];
      });
      assert.deepEqual(result, [true, true, true, true]);
    };
    try {
      const { id, chat, other } = await page.evaluate(async () => {
        const add = async (name) => api('characters', { name, data: { age: 25, persona: '老師' } });
        const added = await add('晴川');
        const other = (await add('秋禾')).character.id;
        WarmthAgent.configure(other, { mode: 'guide', grants: ['device.status'], until: 0 });
        localStorage.setItem('warmth.mem.hint', '1');
        WarmthOS.nav('Main.dc.html', {});
        return { id: added.character.id, chat: added.conversationId, other };
      });
      const unrelated = await prefs(other);
      await main.locator('.wx-ibody [data-k]').filter({ hasText: '晴川' }).first().click();
      await settings();
      assert.match(await entry.innerText(), /尚未授權/);
      await snap('chat-settings');
      await nickname.fill('稱呼草稿');
      await sheet.locator('[data-xm=set][data-k=mode][data-v=long]').click();
      await open();
      assert.equal(await sheet.getAttribute('aria-label'), '智能代理設定');
      assert.match(await editor.innerText(), /晴川/);
      await fits();
      await snap('chat-trial');
      const unset = await prefs(id);
      assert.equal(unset.version, '');
      assert.equal(await example.isVisible(), false);
      assert.equal(await page.evaluate((id) => WarmthAgent.snapshot(id).jobs.length, id), 0);
      assert.equal(await once.innerText(), '只查這一次');
      assert.equal(await save.isVisible(), false);
      // Hold only the local to-do response. Cancelling must also discard
      // results that arrive after the panel has returned to the picker.
      await page.evaluate(() => {
        const fetch = window.fetch;
        window.fetch = function (path, init) {
          if (path !== '/api/todos/query') return fetch.apply(this, arguments);
          window.fetch = fetch;
          window.held = init.signal;
          return new Promise((resolve) => {
            window.releaseTodo = () =>
              resolve(Response.json({ todos: [{ title: '過期結果' }], total: 1, due: 1 }));
          });
        };
      });
      await once.click();
      await page.waitForFunction(() => !!window.releaseTodo);
      assert.equal(await once.innerText(), '取消查詢');
      await once.click();
      assert(
        await page.evaluate(() => {
          releaseTodo();
          return held.aborted;
        }),
      );
      assert.equal(await editor.locator('[data-output]').textContent(), '');
      assert.deepEqual(await prefs(id), unset);
      await once.click();
      await completed.waitFor();
      await snap('first-result');
      assert.match(await editor.locator('[data-output]').innerText(), /今日行程[\s\S]+未完成待辦/);
      assert.doesNotMatch(await editor.locator('[data-output]').innerText(), /過期結果/);
      await visitSource('Settings.dc.html', '[data-life=share]', width < 740 ? '#stsub > div:first-child > button' : '');
      assert(await completed.isVisible());
      assert.deepEqual(await prefs(id), unset);
      assert.equal(await page.evaluate(() => sim.calls), 0);
      await btn('again').click();
      await editor.locator('[name=trial][value=study]').check();
      await once.click();
      await editor.getByText('尚無學習紀錄', { exact: true }).waitFor();
      assert.match(await editor.locator('[data-output]').innerText(), /日文進度/);
      assert.equal(await btn('prepare').isVisible(), false);
      await snap('chat-empty-study');
      await visitSource('Academy.html', '#acview > *');
      await btn('again').click();
      await page.evaluate(() =>
        localStorage.setItem(
          'warmth.academy.v1',
          JSON.stringify({ L: { en: { v: { term: { b: 3, due: 1 } } } } }),
        ),
      );
      await field('trialLanguage').selectOption('en');
      await once.click();
      await completed.waitFor();
      assert.match(await editor.locator('[data-output]').innerText(), /英文.*已掌握 1 \/ 1/);
      await btn('prepare').click();
      assert.equal(await btn('basic').getAttribute('aria-pressed'), 'true');
      assert.equal(await field('chat').isChecked(), true);
      assert.equal(await field('duration').inputValue(), '15');
      assert.equal(await field('language').inputValue(), 'en');
      assert.equal(await save.innerText(), '允許查詢 15 分鐘');
      assert.equal(await editor.locator('[name=grants]:checked').count(), 1);
      assert(await grant('academy.progress').isChecked());
      assert.deepEqual(await prefs(id), unset);
      await btn('back').click();
      await entry.waitFor();
      assert.equal(await nickname.inputValue(), '稱呼草稿');
      assert.deepEqual(await prefs(id), unset);
      await open();
      await btn('basic').click();
      await snap('chat-basic');
      assert.equal(await save.innerText(), '選擇工具');
      await save.click();
      assert(await save.isDisabled());
      await grant('todo.create').check();
      assert.equal(await save.innerText(), '選擇操作模式');
      await save.click();
      assert.equal(await btn('basic').getAttribute('aria-pressed'), 'true');
      assert.match(await editor.innerText(), /已選的操作暫時無法執行/);
      assert.deepEqual(await prefs(id), unset);
      await btn('tools').click();
      await grant('todo.create').uncheck();
      await btn('basic').click();
      await field('mode').selectOption('guide');
      assert(await field('chat').isDisabled());
      await field('mode').selectOption('observe');
      await field('chat').check();
      await btn('choose').click();
      await grant('todo.list').check();
      await search.fill('日曆');
      await search.press('Enter');
      assert.equal(await grant('todo.list').isVisible(), false);
      await grant('calendar.query').check();
      await search.fill('找不到這個工具');
      await editor.locator('[data-reset]').click();
      await filter('picked').click();
      assert.equal(await editor.locator('input[name=grants]:visible').count(), 2);
      assert.equal(await editor.locator('[data-count]').textContent(), '2');
      await snap('chat-picked');
      await filter('write').click();
      assert.equal(await grant('calendar.query').isVisible(), false);
      assert(await grant('calendar.create').isVisible());
      await filter('all').click();
      await search.fill('line');
      assert(await grant('app.open:line').isVisible());
      await grant('app.open:line').check();
      assert.equal(await editor.locator('[data-count]').textContent(), '3');
      await page.keyboard.press('Escape');
      await entry.waitFor();
      assert.equal((await prefs(id)).version, '');
      assert.equal(await nickname.inputValue(), '稱呼草稿');
      assert.equal(
        await sheet.locator('[data-xm=set][data-k=mode][data-v=long]').getAttribute('aria-pressed'),
        'true',
      );
      await open();
      await btn('basic').click();
      assert.equal(await field('chat').isChecked(), false);
      await field('mode').selectOption('task');
      await editor.locator('.link-advanced summary').click();
      await field('limit').selectOption('6');
      await field('duration').selectOption('60');
      await field('chat').check();
      await btn('patrol').click();
      assert(await patrol('todo.list').isDisabled());
      await btn('tools').click();
      await search.fill('待辦');
      await grant('todo.list').check();
      await search.fill('行程');
      await grant('calendar.query').check();
      await search.fill('');
      await fits();
      await snap('chat-tools');
      await editor.locator('[data-tools=app] summary').click();
      await grant('app.open:line').check();
      assert.equal(await editor.locator('[data-app-count]').textContent(), '1');
      await filter('read').click();
      assert.equal(await grant('app.open:line').isVisible(), false);
      await btn('patrol').click();
      await patrol('todo.list').check();
      assert(await patrol('device.battery').isDisabled());
      await btn('tools').click();
      await grant('todo.list').uncheck();
      await btn('patrol').click();
      assert.equal(await patrol('todo.list').isChecked(), false);
      await btn('tools').click();
      await grant('todo.list').check();
      await btn('patrol').click();
      await patrol('todo.list').check();
      await fits();
      await snap('chat-patrol');
      await field('interval').selectOption('0');
      await save.click();
      assert.match(await editor.innerText(), /需要定時巡檢/);
      assert.equal((await prefs(id)).version, '');
      await field('interval').selectOption('60');
      await field('to').fill('07:30');
      await btn('manage').click();
      await field('budget').selectOption('600');
      await fits();
      await snap('chat-manage');
      await btn('basic').click();
      await snap('chat-ready');
      await save.click();
      await entry.waitFor();
      const initial = await prefs(id),
        c = initial.config;
      assert.equal(c.mode, 'task');
      assert.deepEqual(new Set(c.grants), new Set(['todo.list', 'calendar.query', 'app.open:line']));
      assert.deepEqual(c.patrol, ['todo.list']);
      assert.equal(c.limit, 6);
      assert.equal(c.chat, true);
      assert.equal(c.to, '07:30');
      assert.equal(c.interval, 60);
      assert.equal(c.budget, 600);
      assert(Math.abs(c.until - Date.now() - 3600000) < 60000);
      assert.match(await entry.innerText(), /任務模式.*3 項工具.*巡檢 1 項/);
      await page.evaluate(() => YWVecMemApp.db.setSetting('yw:pauseAll', { at: Date.now(), prev: {} }));
      await open();
      await btn('patrol').click();
      assert.match(await editor.innerText(), /自主活動已暫停/);
      await page.evaluate(() => YWVecMemApp.db.setSetting('yw:pauseAll', null));
      await btn('back').click();
      assert.deepEqual(await prefs(other), unrelated);
      assert.equal(await nickname.inputValue(), '稱呼草稿');
      assert.notEqual(
        await page.evaluate(async (id) => (await api('characters/' + id)).data.speech?.callUser, id),
        '稱呼草稿',
      );
      await snap('chat-enabled');
      await sheet.locator('[data-xm=save]').click();
      await sheet.waitFor({ state: 'hidden' });
      const info = await page.evaluate(
        async ({ id, chat }) => {
          const role = await api('characters/' + id);
          const conversation = await api('conversations/' + chat);
          return [role.data.speech.callUser, JSON.stringify([role.data, conversation.settings])];
        },
        { id, chat },
      );
      assert.equal(info[0], '稱呼草稿');
      assert.doesNotMatch(info[1], /app\.open:line|todo\.list|calendar\.query/);
      await settings();
      await open();
      assert.equal(await field('duration').inputValue(), 'keep');
      assert.equal(await field('chat').isChecked(), true);
      await save.click();
      await entry.waitFor();
      assert.equal((await prefs(id)).config.until, c.until);
      assert.equal((await prefs(id)).version, initial.version);
      const message = await page.evaluate(
        (chat) => api('conversations/' + chat + '/messages', { text: '幫我查今天的行程和待辦' }),
        chat,
      );
      assert(message.meta.flowCommand);
      await page.waitForFunction((id) => WarmthAgent.snapshot(id).jobs[0]?.state === '已完成', id);
      assert.equal(await page.evaluate(() => sim.calls), 0);
      await open();
      await btn('tools').click();
      await grant('device.status').check();
      // Another editor revoking access wins over this unsaved draft.
      await page.evaluate((id) => WarmthAgent.configure(id, {}), id);
      assert.equal(await save.innerText(), '重新讀取設定');
      await save.click();
      assert.deepEqual((await prefs(id)).config.grants, []);
      assert.equal(await grant('device.status').isChecked(), false);
      await grant('calendar.query').check();
      await save.click();
      await entry.waitFor();
      await open();
      await btn('stop').click();
      assert((await prefs(id)).stopped);
      assert(await save.isDisabled());
      await btn('stop').click();
      await btn('confirm').click();
      assert.equal((await prefs(id)).stopped, false);
      await btn('manage').click();
      await btn('revoke').click();
      await btn('cancel').click();
      assert.deepEqual((await prefs(id)).config.grants, ['calendar.query']);
      await btn('revoke').click();
      await btn('confirm').click();
      await entry.waitFor();
      assert.equal((await prefs(id)).config.until, -1);
      assert.deepEqual(await prefs(other), unrelated);
      assert.match(await entry.innerText(), /尚未授權/);
      // End to end from an inactive role to local chat. The example button
      // inserts a command, never submits, and must honor existing drafts.
      const before = await prefs(id);
      await page.evaluate(() => api('todos', { title: '借書 <b>明天</b>' }));
      await open();
      await once.click();
      await completed.waitFor();
      assert.match(await editor.locator('[data-output]').innerText(), /借書 <b>明天<\/b>/);
      await snap('chat-result');
      await btn('prepare').click();
      assert.deepEqual(await prefs(id), before);
      await snap('chat-review');
      await save.click();
      await example.waitFor();
      const granted = (await prefs(id)).config;
      assert.deepEqual(granted.grants, ['calendar.query', 'todo.list']);
      assert.equal(granted.mode, 'observe');
      assert.equal(granted.chat, true);
      assert.equal(granted.budget, 0);
      assert.equal(granted.push, false);
      assert.deepEqual(granted.patrol, []);
      assert(Math.abs(granted.until - Date.now() - 900000) < 60000);
      const jobs = () => page.evaluate((id) => WarmthAgent.snapshot(id).jobs.length, id);
      const count = await jobs();
      await example.click();
      await sheet.waitFor({ state: 'hidden' });
      await draft.evaluate(el => new Promise(resolve=>requestAnimationFrame(()=>resolve())));
      assert.equal(await draft.evaluate(el=>el.ownerDocument.activeElement===el),true);
      assert.equal(await main.locator('button[aria-label^="聊天設定："]:visible').count(),0);
      assert(await main.locator('.xm-sheet.out .xm-card').evaluateAll((cards) => cards.every((card) => card.inert)));
      // Return to the composer immediately. Hidden profile controls stay mounted and inert.
      const profileSettings = main.locator('button[aria-label^="聊天設定："]').first();
      await profileSettings.waitFor({ state: 'hidden' });
      assert(await profileSettings.evaluate((el) => el.closest('[role=dialog]').inert));
      const command = await draft.inputValue();
      assert.equal(command, '/代理 今天的行程和待辦');
      assert.equal(await jobs(), count);
      assert.equal(await page.evaluate(() => sim.calls), 0);
      await snap('chat-draft');
      await draft.fill('原本就有的草稿');
      await settings();
      await example.click();
      assert.equal(await draft.inputValue(), '原本就有的草稿');
      assert(await entry.isVisible());
      await open();
      assert.equal(await btn('basic').getAttribute('aria-pressed'), 'true');
      await btn('trial').click();
      await editor.locator('[name=trial][value=focus]').check();
      await once.click();
      await completed.waitFor();
      await visitSource('Agent.html', '#countdown', '#back');
      assert.equal(await btn('prepare').isVisible(), false);
      assert.deepEqual((await prefs(id)).config, granted);
      await btn('stop').click();
      assert.equal(await editor.locator('[data-output]').innerText(), '');
      assert(await once.isDisabled());
      await btn('stop').click();
      await btn('confirm').click();
      await btn('manage').click();
      await btn('revoke').click();
      await btn('confirm').click();
      await entry.waitFor();
      assert.equal(await example.isVisible(), false);
      assert.equal(await draft.inputValue(), '原本就有的草稿');
      await open();
      await btn('manage').click();
      const center = page.frameLocator('iframe[src*="Agent.html"]').last();
      for (const [key, heading] of [
        ['log', 'Link 操作紀錄'],
        ['bell', '主動通知'],
        ['screen', '螢幕助手'],
        ['tasks', '本次任務'],
      ]) {
        await btn(key).click();
        await settled('Agent');
        await center.locator('main').getByText(heading, { exact: true }).first().waitFor();
        assert.equal(await center.locator('#actor').inputValue(), id);
        if (key === 'screen') {
          assert.equal(await page.evaluate(() => window.YWScreen?.status.mode || 'idle'), 'idle');
          assert.equal(await page.locator('.yw-scr-sheet:visible').count(), 0);
        }
        await center.locator('#back').click();
        await settled('Main');
        await btn(key).waitFor();
      }
      // The same ID with a new creation date represents a different role.
      // An already open editor may not transfer a grant to that replacement.
      await btn('tools').click();
      await grant('todo.list').check();
      await page.evaluate(
        (id) => YWVecMemApp.db.run('UPDATE characters SET created_at=created_at+1 WHERE id=?', id),
        id,
      );
      await save.click();
      await editor.waitFor({ state: 'hidden' });
      assert.equal(await entry.isVisible(), false);
      assert.deepEqual((await prefs(id)).config.grants, []);
      assert.deepEqual(await prefs(other), unrelated);
      console.log('Chat settings verified at ' + width + 'x' + height);
    } catch (error) {
      await snap('chat-failure');
      console.error((await sheet.innerText({ timeout: 500 }).catch(() => '')).slice(0, 230));
      throw error;
    }
  },
  { width, height },
  process.env.AGENT_TONE
    ? (page) => page.addInitScript((tone) => localStorage.setItem('warmth.ui.tone', tone), process.env.AGENT_TONE)
    : undefined,
  { mobileTouch: process.env.AGENT_TOUCH === '1' },
);
