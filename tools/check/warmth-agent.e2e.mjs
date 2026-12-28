import assert from 'node:assert/strict';
import { withAngel } from './angel-fixture.mjs';

const width = Number(process.env.AGENT_WIDTH || 390);
await withAngel(
  async (page) => {
    page.setDefaultTimeout(7500);
    const snap = async (label) => {
      if (process.env.AGENT_SHOTS)
        await page.screenshot({ path: process.env.AGENT_SHOTS + '/' + label + '-' + width + '.png' });
    };
    await page.evaluate(() => {
      angelAdd('雲朵');
      angelAdd('小雨');
      angelAdd('已暫停', { rel: { pause: { autoResume: false } } });
      for (const [actor, amount] of [
        ['雲朵', 20],
        ['小雨', 80],
      ]) {
        YWVecMemApp.db.run(
          "INSERT INTO wallet_tx(id,character_id,direction,kind,amount,note,created_at) VALUES(?,?,'to_char','transfer',?,'NEVER_EXPOSE',1)",
          actor,
          actor,
          amount,
        );
      }
    });
    const home = page.frameLocator('iframe[src*="Home.dc.html"]').last();
    const ui = page.frameLocator('iframe[src*="Agent.html"]').last();
    const click = (sel) => ui.locator(sel).first().click();
    const tab = (id) => click('nav [data-tab="' + id + '"]');
    const act = (id) => click('[data-act="' + id + '"]');
    try {
      await home.locator('.hl-btn[aria-label*="App"]').click();
      await home.locator('.hl-app[data-id=sc_warmth]').click();
      await ui.locator('#command').waitFor();
      await ui.locator('#actor').selectOption('雲朵');
      await snap('home');
      await act('trial:day');
      assert.match(await ui.locator('dialog p').innerText(), /今日行程、未完成待辦/);
      await ui.locator('dialog button[value=no]').click();
      assert.equal(await page.evaluate(() => WarmthAgent.snapshot('雲朵').jobs.length), 0);
      await act('trial:day');
      await ui.locator('dialog button[value=yes]').click();
      await ui.getByText('已完成 · 2/2 步').waitFor();
      assert.equal(await page.evaluate(() => WarmthAgent.preferences('雲朵').version), '');
      assert.equal(await page.evaluate(() => sim.calls), 0);
      await tab('home');
      await page.evaluate(() =>
        localStorage.setItem(
          'warmth.academy.v1',
          JSON.stringify({ L: { ja: { v: { term: { b: 3, due: 1 } } } } }),
        ),
      );
      await ui.locator('#command').fill('學習進度');
      await act('submit');
      await ui.locator('dialog button[value=yes]').click();
      await ui.getByText('已完成 · 1/1 步').waitFor();
      await ui.getByText(/已掌握 1 \/ 1/).waitFor();
      assert.deepEqual(await page.evaluate(() => WarmthAgent.snapshot('雲朵').config.grants), []);
      await tab('safety');
      await snap('safety');
      await ui.locator('[name=mode]').selectOption('task');
      await ui.getByRole('searchbox').fill('日曆');
      assert(await ui.locator('[name=grants][value="calendar.query"]').isVisible());
      assert(!(await ui.locator('[name=grants][value="device.status"]').isVisible()));
      await ui.getByRole('searchbox').fill('');
      for (const value of [
        'todo.list',
        'device.status',
        'calendar.query',
        'todo.create',
        'calendar.create',
        'mcp.discover',
      ])
        await ui.locator('[name=grants][value="' + value + '"]').check();
      await ui.locator('[name=chat]').check();
      await act('save');
      await ui.locator('#command').fill('新增待辦：整理筆記');
      await act('submit');
      await click('[data-act^="pause:"]');
      await click('[data-act^="resume:"]');
      await click('[data-act^="approve:"]');
      await ui.getByText('已加入待辦').waitFor();
      await tab('home');
      await ui.locator('#command').fill('今天待辦、行程和裝置');
      await act('submit');
      await ui.getByText('已完成 · 3/3 步').waitFor();
      await snap('tasks');
      await click('[data-act^="remember:"]');
      await click('[data-act^="run:"]');
      await page.waitForFunction(
        () =>
          WarmthAgent.snapshot('雲朵').jobs.filter((j) => j.state === '已完成' && j.steps.length === 3).length ===
          2,
      );
      assert.match(await ui.locator('main').innerText(), /尚有 1 件待辦/);
      const minimal = await page.evaluate(async () => ({
        todo: await api('todos/query', { view: 'agent', preview: false }),
        cal: await api('life/calendar?view=agent&preview=0'),
        roles: await api('characters?view=agent'),
        wallet: await api('life/wallet?view=agent&actor=' + encodeURIComponent('雲朵')),
      }));
      assert.deepEqual(minimal.todo, { total: 1, due: 0, todos: [] });
      assert.deepEqual(minimal.cal.items, []);
      assert.ok(minimal.roles.roles.every((role) => Object.keys(role).length === 2));
      assert.equal(
        minimal.roles.roles.some((r) => r.id === '已暫停'),
        false,
      );
      assert.deepEqual(minimal.wallet.tx, [{ direction: 'to_char', amount: 20, createdAt: 1 }]);
      assert.deepEqual(Object.keys(minimal.wallet).sort(), ['tx', 'wallet']);
      await tab('patrol');
      await ui.locator('[name=patrol][value="todo.list"]').check();
      await act('savePatrol');
      await act('check');
      await ui.getByText(/日常巡檢 ·/).waitFor();
      await page.evaluate(() => api('autonomy/pause', { paused: true }, 'PUT'));
      await tab('patrol');
      await ui.getByText('全域自主活動已暫停').waitFor();
      await page.evaluate(() => api('autonomy/pause', { paused: false }, 'PUT'));
      await ui.getByText('全域自主活動已暫停').waitFor({ state: 'hidden' });
      await tab('tools');
      await snap('tools');
      for (const key of ['link', 'keyboard', 'wallet', 'clock', 'screen']) {
        await click('main [data-tab=' + key + ']');
        if (key === 'wallet') {
          await ui.locator('.money').waitFor();
          await ui.locator('#wish').fill('新筆記本');
          await ui.locator('#goal').fill('150');
          await act('wish');
          await ui.getByText('新筆記本').waitFor();
        }
        assert(await ui.locator('main').evaluate((el) => el.scrollWidth <= el.clientWidth + 1), key);
        await tab('tools');
      }
      await tab('home');
      await ui.locator('#command').fill('提醒我明天下午2點半整理日文筆記');
      await act('submit');
      await ui.getByText(/14:30 · 整理日文筆記/).waitFor();
      await snap('confirm');
      const planned = () =>
        page.evaluate(() =>
          YWVecMemApp.db.all("SELECT title,time,repeat,character_id,kind FROM plans WHERE title='整理日文筆記'"),
        );
      assert.deepEqual(await planned(), []);
      await click('[data-act^="approve:"]');
      await ui.getByText(/已加入餘溫日曆/).waitFor();
      assert.deepEqual(await planned(), [
        { title: '整理日文筆記', time: '14:30', repeat: 'once', character_id: '雲朵', kind: 'message' },
      ]);
      assert.equal(
        await page.evaluate(
          () =>
            YWVecMemApp.db.get(
              "SELECT COUNT(*) AS n FROM jobs WHERE type='plan' AND status='pending' AND json_extract(payload,'$.planId') IN (SELECT id FROM plans WHERE title='整理日文筆記')",
            ).n,
        ),
        1,
      );
      await tab('home');
      await ui.locator('#command').fill('可用的 MCP 工具');
      await act('submit');
      await ui.getByText(/目前沒有已授權的聊天工具|此角色可用/).waitFor();
      await click('main [data-tab=plans]');
      await ui.getByText('整理日文筆記', { exact: true }).waitFor();
      await click('[data-act^="disableReminder:"]');
      await ui.locator('dialog button[value=no]').click();
      const taken = await page.evaluate(async () => {
        const plans = await api('life/link-plans?actor=' + encodeURIComponent('雲朵'));
        const other = await api('life/link-plans?actor=' + encodeURIComponent('小雨'));
        let denied = false;
        try {
          await WarmthAgent.cancelReminder('雲朵', { ...plans[0], title: '修改過的標題' });
        } catch {
          denied = true;
        }
        return [plans.length, other.length, denied];
      });
      assert.deepEqual(taken, [1, 0, true]);
      await act('stop');
      await ui.getByText('代理已停止', { exact: true }).waitFor();
      await click('[data-act^="disableReminder:"]');
      await ui.locator('dialog button[value=yes]').click();
      await ui.getByText('沒有待提醒的 Link 行程').waitFor();
      assert.equal(
        await page.evaluate(
          () =>
            YWVecMemApp.db.get(
              "SELECT COUNT(*) AS n FROM jobs WHERE type='plan' AND status='pending' AND json_extract(payload,'$.planId') IN (SELECT id FROM plans WHERE title='整理日文筆記')",
            ).n,
        ),
        0,
      );
      await act('restart');
      await ui.locator('dialog button[value=yes]').click();
      await ui.getByText('代理已停止', { exact: true }).waitFor({ state: 'hidden' });
      await tab('tasks');
      await ui.locator('#actor').selectOption('小雨');
      await tab('tasks');
      assert.doesNotMatch(await ui.locator('main').innerText(), /整理筆記/);
      await tab('safety');
      await act('revoke');
      await ui.locator('dialog button[value=yes]').click();
      await ui.getByText('代理已停止', { exact: true }).waitFor();
      assert.deepEqual(await page.evaluate(() => WarmthAgent.snapshot('雲朵').config.grants), []);
      assert(await page.evaluate(() => YWPhoneTools.stopped));
      await page.evaluate(() => WarmthOS.nav('Settings.dc.html#service'));
      const settings = page.frameLocator('iframe[src*="Settings.dc.html"]').last();
      await settings.locator('[data-wos=agent]').click();
      await ui.getByText('代理已停止', { exact: true }).waitFor();
      await act('restart');
      await ui.locator('dialog button[value=yes]').click();
      await ui.getByText('代理已停止', { exact: true }).waitFor({ state: 'hidden' });
      assert.equal(await page.evaluate(() => YWPhoneTools.stopped), false);
    } catch (e) {
      await snap('error');
      console.log(
        page
          .frames()
          .map((f) => f.url().split('/').pop())
          .slice(-8),
      );
      console.log(
        await ui
          .locator('main')
          .innerText({ timeout: 1000 })
          .catch(() => 'no Agent'),
      );
      throw e;
    }
  },
  { width, height: 844 },
);
