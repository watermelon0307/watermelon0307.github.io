// Only the provider is synthetic. Exercise the actual local Flow endpoints,
// target binding, task planner and UI without contacting a model service.
import { withAngel } from './angel-fixture.mjs';
import assert from 'node:assert/strict';

await withAngel(
  async (page) => {
    page.setDefaultTimeout(8000);
    const ui = page.frameLocator('iframe[src*="Agent.html"]').last();
    const act = (k) =>
      ui
        .locator('[data-act="' + k + '"]')
        .first()
        .click();
    const tab = (k) => ui.locator('nav [data-tab="' + k + '"]').click();
    const yes = () => ui.locator('dialog button[value=yes]').click();
    try {
      await page.evaluate(() => {
        angelAdd('晴');
        const llm = YWVecMemApp.llm;
        window.sent = [];
        llm.configs = () => [
          { id: 'test-link', name: 'Link QA', kind: 'openai', baseUrl: 'https://fixture.invalid/v1' },
        ];
        llm.get = () => ({
          name: 'openai',
          model: 'link-fixture',
          ywSrc: { providerId: 'test-link', official: false },
          async stream(req, unused, callbacks) {
            sent.push(req);
            callbacks.onUsage({ input: 50, output: 13 });
            return req.maxTokens === 160 ? '["未完成待辦"]' : '資料已備妥。';
          },
        });
        WarmthOS.nav('Agent.html');
      });
      await ui.locator('#command').waitFor();
      await ui.locator('#actor').selectOption('晴');
      await tab('safety');
      await ui.locator('[name=grants][value="todo.list"]').check();
      await ui.locator('[name=budget]').selectOption('1200');
      await act('save');
      await ui.locator('#command').fill('有沒有什麼事要處理');
      await act('plan');
      await ui.getByText(/fixture.invalid/).waitFor();
      assert.equal(await page.evaluate(() => sent.length), 0);
      await yes();
      await ui.getByText('執行這些查詢？').waitFor();
      assert.equal(await page.evaluate(() => WarmthAgent.snapshot('晴').jobs.length), 0);
      await yes();
      await ui.getByText(/尚有 0 件待辦/).waitFor();
      await tab('tools');
      await act('transcript');
      assert.equal(await ui.locator('[name=edit]').inputValue(), 'notes');
      const chooser = page.waitForEvent('filechooser');
      await act('pickFile');
      await (
        await chooser
      ).setFiles({
        name: 'private-name.srt',
        mimeType: 'text/plain',
        buffer: Buffer.from(
          '1\n00:00:01,000 --> 00:00:30,000\n' +
            'SECRET '.repeat(498) +
            '\n\n2\n00:01:03,030 --> 00:01:25,730\n<i>明天需要的資料，我已經整理好了。</i>\n',
        ),
      });
      await ui.locator('[name=part]').selectOption('1');
      assert.equal(await ui.locator('#source').inputValue(), '[00:01:03] 明天需要的資料，我已經整理好了。');
      assert.equal(await page.evaluate(() => sent.length), 1);
      if (process.env.AGENT_SHOTS) await page.screenshot({ path: process.env.AGENT_SHOTS + '/keyboard.png' });
      await ui.locator('[name=edit]').selectOption('short');
      await act('generate');
      await yes();
      await ui.getByText(/13 輸出 tokens/).waitFor();
      assert.equal(await ui.locator('#draft').inputValue(), '資料已備妥。');
      assert.equal(await page.evaluate(() => /SECRET|private-name/.test(JSON.stringify(sent))), false);
      assert.equal(await page.evaluate(() => JSON.stringify(sent).includes('明天需要的資料')), true);
      await act('erase');
      assert.equal(await ui.locator('#source').inputValue(), '');
      assert.equal(await ui.locator('[name=part]').count(), 0);
      await tab('safety');
      await ui.getByText(/已預留 760 tokens/).waitFor();
      assert.equal(await page.evaluate(() => sent.length), 2);
      assert.ok(
        await page.evaluate(
          () =>
            !JSON.stringify([
              ...Object.keys(localStorage)
                .filter((k) => k.includes('.agent.'))
                .map((k) => localStorage[k]),
            ]).includes('資料已備妥'),
        ),
      );
    } catch (e) {
      if (process.env.AGENT_SHOTS) await page.screenshot({ path: process.env.AGENT_SHOTS + '/model-error.png' });
      console.log(
        await ui
          .locator('aside')
          .textContent({ timeout: 500 })
          .catch(() => 'no Agent'),
      );
      throw e;
    }
  },
  { width: 360, height: 810 },
);
