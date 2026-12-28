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
    const snap = async (label) => {
      if (process.env.AGENT_SHOTS)
        await page.screenshot({
          path: process.env.AGENT_SHOTS + '/' + label + '-' + width + '.png',
          animations: 'disabled',
        });
    };
    const prefs = (actor) => page.evaluate((id) => WarmthAgent.preferences(id), actor);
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
          box.top >= 0 && box.bottom <= innerHeight + 1,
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
      await snap('chat-basic');
      await field('mode').selectOption('guide');
      assert(await field('chat').isDisabled());
      await field('mode').selectOption('observe');
      await field('chat').check();
      await btn('choose').click();
      await grant('todo.list').check();
      await page.keyboard.press('Escape');
      await entry.waitFor();
      assert.equal((await prefs(id)).version, '');
      assert.equal(await nickname.inputValue(), '稱呼草稿');
      assert.equal(
        await sheet.locator('[data-xm=set][data-k=mode][data-v=long]').getAttribute('aria-pressed'),
        'true',
      );
      await open();
      assert.equal(await field('chat').isChecked(), false);
      await field('mode').selectOption('task');
      await field('limit').selectOption('6');
      await field('duration').selectOption('60');
      await field('chat').check();
      await btn('patrol').click();
      assert(await patrol('todo.list').isDisabled());
      await btn('tools').click();
      await grant('todo.list').check();
      await grant('calendar.query').check();
      await fits();
      await snap('chat-tools');
      await editor.locator('summary').click();
      await grant('app.open:line').check();
      assert.equal(await editor.locator('[data-app-count]').textContent(), '1');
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
        await center.locator('main').getByText(heading, { exact: true }).first().waitFor();
        assert.equal(await center.locator('#actor').inputValue(), id);
        if (key === 'screen') {
          assert.equal(await page.evaluate(() => window.YWScreen?.status.mode || 'idle'), 'idle');
          assert.equal(await page.locator('.yw-scr-sheet:visible').count(), 0);
        }
        await center.locator('#back').click();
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
);
