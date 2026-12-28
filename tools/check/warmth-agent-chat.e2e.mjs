import assert from 'node:assert/strict';
import { withAngel } from './angel-fixture.mjs';
await withAngel(async (page) => {
  page.setDefaultTimeout(7500);
  const main = page.frameLocator('iframe[src*="Main.dc.html"]').last();
  const card = main.locator('.xp-agent').last();
  const snap = async (label) => {
    if (process.env.AGENT_SHOTS)
      await page.screenshot({ path: process.env.AGENT_SHOTS + '/' + label + '-chat.png' });
  };
  try {
    const test = await page.evaluate(async () => {
      const added = await api('characters', { name: '晴川', data: { age: 25, persona: '老師' } });
      const id = added.character.id,
        chat = added.conversationId;
      const A = WarmthAgent;
      A.configure(id, {
        mode: 'observe',
        chat: true,
        grants: ['device.status', 'todo.list', 'calendar.query'],
        until: Date.now() + 900000,
      });
      const text = '幫我看看裝置、今日行程和待辦';
      const msg = await api('conversations/' + chat + '/messages', { text });
      if (!msg.meta?.flowCommand) throw Error('not handled');
      WarmthOS.nav('Main.dc.html', {});
      return { id, chat };
    });
    await page.waitForFunction((id) => WarmthAgent.snapshot(id).jobs[0]?.state === '已完成', test.id);
    await main.locator('.wx-ibody [data-k]').filter({ hasText: '晴川' }).first().click();
    await card.waitFor();
    await snap('collapsed');
    await card.click();
    await main.locator('.xp-expanded').waitFor();
    assert.match(await card.innerText(), /calendar.query/);
    await snap('expanded');
    await card.locator('.xp-ctx').click();
    await main.locator('.xp-expanded').waitFor({ state: 'hidden' });
    await card.click();
    await card.locator('.xp-cft').click();
    const ui = page.frameLocator('iframe[src*="Agent.html"]').last();
    await ui.getByText('已完成 · 3/3 步').waitFor();
    assert.equal(await ui.locator('#actor').inputValue(), test.id);
    await ui.locator('nav [data-tab=tools]').click();
    await ui.locator('main [data-tab=screen]').click();
    assert.deepEqual(
      await page.evaluate((id) => api('characters?view=agent&actor=' + encodeURIComponent(id)), test.id),
      { conversationId: test.chat },
    );
    assert.deepEqual(await page.evaluate(() => api('characters?view=agent&actor=missing')), {
      conversationId: null,
    });
    await ui.locator('[data-act=share]').click();
    await page.locator('.yw-scr-sheet [data-c=no]').click();
    assert.equal(await page.evaluate(() => YWScreen.status.mode), 'idle');
    await ui.locator('nav [data-tab=home]').click();
    await ui.locator('#back').click();
    await main.locator('.cr-inbar button.cr-plus:visible').click();
    await main.getByText('智能輸入', { exact: true }).click();
    await ui.locator('#draft').fill('測試草稿，請勿送出');
    await ui.locator('[data-act=insert]').click();
    await ui.locator('dialog button[value=yes]').click();
    await main.locator('#draft:visible').waitFor();
    assert.equal(await main.locator('#draft:visible').inputValue(), '測試草稿，請勿送出');
    assert.equal(
      await page.evaluate(
        () => YWVecMemApp.db.get('SELECT count(*) n FROM messages WHERE content=?', '測試草稿，請勿送出').n,
      ),
      0,
    );
    const blocked = await page.evaluate(async (chat) => {
      const text = '/代理 新增待辦：驗證碼 123456';
      const response = await fetch('/api/conversations/' + chat + '/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      return [response.status, YWVecMemApp.db.get('SELECT count(*) n FROM messages WHERE content=?', text).n];
    }, test.chat);
    assert.deepEqual(blocked, [400, 0]);
    const stopped = await page.evaluate(async ({ id, chat }) => {
      WarmthAgent.stop();
      const msg = await api('conversations/' + chat + '/messages', { text: '/代理 查待辦' });
      return [msg.meta?.flowCommand, WarmthAgent.snapshot(id).jobs.length];
    }, test);
    assert.deepEqual(stopped, [true, 1]);
    assert.equal(await page.evaluate(() => sim.calls), 0);
  } catch (e) {
    await snap('error');
    console.log(
      await main
        .locator('body')
        .innerText({ timeout: 500 })
        .catch(() => 'no chat'),
    );
    throw e;
  }
});
