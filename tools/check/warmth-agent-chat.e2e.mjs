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
      const other = (await api('characters', { name: '山田', data: { age: 27, persona: '店主' } })).conversationId;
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
      return { id, chat, other };
    });
    await page.waitForFunction((id) => WarmthAgent.snapshot(id).jobs[0]?.state === '已完成', test.id);
    await main.locator('.wx-ibody [data-k]').filter({ hasText: '晴川' }).first().click();
    await card.waitFor();
    const plus = main.locator('.cr-inbar button.cr-plus:visible');
    const viewport = page.viewportSize();
    await page.setViewportSize({ width: 320, height: 568 });
    await plus.click();
    const shortcut = main.locator('.cr-tools .cr-tool').filter({ hasText: '智能代理' });
    const close = main.locator('.cr-tools-close');
    await main.locator('.cr-tools-close:focus').waitFor();
    // On short screens the first row used to be above the viewport, with
    // a floating chat banner intercepting the next one. Check before scrolling.
    // Playwright's trial click can itself scroll the grid during slide-in.
    // Inspect the final geometry without first moving the target.
    const shown = await shortcut.evaluate(async (el) => {
      const panel = el.closest('.cr-sheet');
      await Promise.allSettled(panel.getAnimations().filter((a) => a.transitionProperty === 'transform').map((a) => a.finished));
      const grid = el.closest('.cr-tools');
      const inside = (item) => {
        const r = item.getBoundingClientRect();
        return r.top >= 0 && r.bottom <= innerHeight &&
          item.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
      };
      return [grid.scrollTop, inside(grid.querySelector('.cr-tool')), inside(el)];
    });
    assert.deepEqual(shown, [0, true, true]);
    assert.doesNotMatch(await main.locator('body').innerText(), /小提示：在聊天室往右滑/);
    await page.keyboard.press('Shift+Tab');
    await main.locator('.cr-tools .cr-tool:last-child:focus').waitFor();
    await close.click({ trial: true });
    await page.keyboard.press('Escape');
    await main.locator('.cr-inbar button.cr-plus:focus').waitFor();
    await plus.click();
    await close.click();
    await shortcut.waitFor({ state: 'hidden' });
    await page.setViewportSize(viewport);
    await plus.click();
    await main.locator('.cr-tools-close:focus').waitFor();
    await snap('shortcut');
    await shortcut.click();
    const panel = main.locator('.xm-sheet.in .xm-agent');
    await panel.waitFor();
    assert.match(await panel.innerText(), /晴川/);
    assert.equal(await page.evaluate((id) => WarmthAgent.snapshot(id).jobs.length, test.id), 1);
    await panel.locator('[data-xa=back]').click();
    await main.locator('.xm-sheet.in [data-xm=agent]').waitFor();
    await page.keyboard.press('Escape');
    await main.locator('.xm-sheet.in').waitFor({ state: 'hidden' });
    await snap('collapsed');
    await card.click();
    await main.locator('.xp-expanded').waitFor();
    assert.match(await card.innerText(), /calendar.query/);
    assert.match(await card.innerText(), /今日行程/);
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
    // Check right at navigation, before React can commit a later frame.
    // A keystroke here must append to the inserted text, never replace it.
    await main.locator('#draft').evaluate((field) => {
      top.readComposer = () => [field.value, WOS.instance().state.draft];
    });
    await ui.locator('#draft').evaluate(() => {
      const back = WOS.back;
      WOS.back = function () {
        top.handoff = top.readComposer();
        WOS.back = back;
        return back.apply(this, arguments);
      };
    });
    await ui.locator('[data-act=insert]').click();
    await ui.locator('dialog button[value=yes]').click();
    await main.locator('#draft:visible').waitFor();
    await page.waitForFunction(() => !!window.handoff);
    assert.deepEqual(await page.evaluate(() => window.handoff), ['測試草稿，請勿送出', '測試草稿，請勿送出']);
    assert.equal(await main.locator('#draft:visible').inputValue(), '測試草稿，請勿送出');
    assert.equal(
      await page.evaluate(
        () => YWVecMemApp.db.get('SELECT count(*) n FROM messages WHERE content=?', '測試草稿，請勿送出').n,
      ),
      0,
    );
    const composer = main.locator('#draft:visible');
    await composer.press('End');
    await page.keyboard.insertText('。');
    assert.deepEqual(
      await composer.evaluate((field) => [field.value, WOS.instance().state.draft]),
      ['測試草稿，請勿送出。', '測試草稿，請勿送出。'],
    );
    await composer.fill('');
    await composer.blur();
    // Keep a pending handoff open while the source changes. The original
    // draft stays editable on rejection, with no send or room crossover.
    for (const kind of ['quote', 'typed', 'switch']) {
      await main.locator('.cr-inbar button.cr-plus:visible').click();
      await main.getByText('智能輸入', { exact: true }).click();
      await ui.locator('#draft').fill('先留在這裡');
      const pending = main.locator('#draft');
      await pending.evaluate((_, { kind, other }) => {
        const inst = WOS.instance();
        if (kind === 'quote') inst.setState({ replyTo: { who:'自己', text:'還有引用' } });
        if (kind === 'typed') inst.setState({ draft:'已經有新文字' });
        if (kind === 'switch' && !inst.__openConv(other)) throw Error('second conversation unavailable');
      }, { kind, other:test.other });
      await ui.locator('[data-act=insert]').click();
      await ui.locator('dialog button[value=yes]').click();
      await ui.locator('aside').filter({ hasText: '請重新開啟智能輸入' }).waitFor();
      assert.equal(await ui.locator('#draft').inputValue(), '先留在這裡');
      await ui.locator('#back').click();
      await composer.waitFor();
      assert.deepEqual(await composer.evaluate((field) => {
        const inst = WOS.instance();
        return [inst.__viewingConv(),field.value,inst.state.draft,inst.state.replyTo?.text || ''];
      }), [kind === 'switch' ? test.other : test.chat,
          kind === 'typed' ? '已經有新文字' : '',kind === 'typed' ? '已經有新文字' : '',
          kind === 'quote' ? '還有引用' : '']);
      await composer.evaluate(() => WOS.instance().setState({ draft:'', replyTo:null }));
    }
    assert.equal(await page.evaluate(() =>
      YWVecMemApp.db.get('SELECT count(*) n FROM messages WHERE content=?', '先留在這裡').n),0);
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
