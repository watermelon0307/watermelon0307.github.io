// 「告訴芝芝」這一行，真的打字送出：該新增的新增，要改要刪要找要問的不會變成一筆奇怪的待辦或日程。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

test('告訴芝芝', { timeout: 200000 }, async (t) => {
  await withBrowser(async ({ open }) => {
    const p = await open({ size: 'desktop', path: '/chizu/#/today' }); await p.waitForSelector('html[data-ready]');
    const box = p.getByLabel('告訴芝芝你想記下什麼').first(), count = () => p.evaluate(() => import('/chizu/core/store.mjs').then(({ store }) => Object.fromEntries(['task', 'event', 'note', 'inbox', 'countdown', 'session'].map((k) => [k, store.all(k).length]))));
    const last = (kind) => p.evaluate((k) => import('/chizu/core/store.mjs').then(({ store }) => { const l = store.all(k); return l.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))[0]; }), kind);
    const say = async (s) => { await box.fill(s); await box.press('Enter'); await p.waitForFunction(() => document.querySelector('[aria-label="告訴芝芝你想記下什麼"]')?.value === ''); };
    const panel = p.locator('.ch-a').last(), fresh = async () => { await p.evaluate(() => import('/chizu/shell/ai.mjs').then((m) => m.newChat?.())); };
    const diff = (a, b) => Object.fromEntries(Object.keys(a).filter((k) => a[k] !== b[k]).map((k) => [k, b[k] - a[k]]));

    await t.test('要記的、要做的：直接加好', async () => {
      let a = await count(); await say('買牛奶'); await p.waitForFunction(() => import('/chizu/core/store.mjs').then(({ store }) => store.all('task').some((x) => x.title === '買牛奶'))).catch(() => {}); let b = await count(); assert.deepEqual(diff(a, b), { task: 1 }, '買牛奶');
      a = b; await say('後天下午三點和小安開會'); await p.waitForTimeout(500); b = await count(); assert.deepEqual(diff(a, b), { event: 1 }, '開會'); assert.match((await last('event')).title, /開會/);
      a = b; await say('記一下：主城的鐘每天只準兩次'); await p.waitForTimeout(500); b = await count(); assert.deepEqual(diff(a, b), { note: 1 }, '記一下');
    });
    await t.test('要改的東西不存在：說找不到，什麼都沒多', async () => {
      const a = await count(); await say('把明天的讀書會改到後天'); await panel.getByText('沒有找到「明天的讀書會」').waitFor(); assert.deepEqual(diff(a, await count()), {}); await panel.getByRole('button', { name: '不用', exact: true }).click(); await p.waitForTimeout(300); assert.deepEqual(diff(a, await count()), {});
    });
    await t.test('按「加成待辦」就照原話加一筆', async () => { const a = await count(); await say('取消明天的聚餐'); await panel.getByText('沒有找到「明天的聚餐」').waitFor(); await panel.getByRole('button', { name: '加成待辦' }).click(); await p.waitForTimeout(500); assert.deepEqual(diff(a, await count()), { task: 1 }); assert.equal((await last('task')).title, '取消明天的聚餐'); });
    await t.test('找不到時換一句話說，也接得上', async () => { const a = await count(); await say('把後天的演講改到週五'); await panel.getByText('沒有找到「後天的演講」').waitFor(); const free = panel.getByPlaceholder('或自己說'); await free.fill('提醒我明天問演講時間'); await free.press('Enter'); await p.waitForTimeout(700); assert.deepEqual(diff(a, await count()), { task: 1 }); assert.match((await last('task')).title, /問演講時間/); });
    await t.test('要改的東西存在：改到，不是多一筆', async () => {
      const a = await count(), before = (await last('event')).startAt; await say('把開會延後三十分鐘'); const ok = panel.getByRole('button', { name: /^(?:好|確定|套用|同意|執行|改)/ }).first(); if (await ok.isVisible({ timeout: 2500 }).catch(() => false) || (await ok.waitFor({ timeout: 2500 }).then(() => true, () => false))) await ok.click();
      await p.waitForFunction((x) => import('/chizu/core/store.mjs').then(({ store }) => store.all('event').some((e) => /開會/.test(e.title) && Date.parse(e.startAt) - Date.parse(x) === 30 * 60000)), before, { timeout: 200000 }); assert.deepEqual(diff(a, await count()), {});
    });
    await t.test('要找的：列出找到的，不加待辦', async () => { const a = await count(); await say('找之前那個主城的鐘'); await panel.getByText(/找到|沒有/).first().waitFor(); assert.deepEqual(diff(a, await count()), {}); });
    await t.test('「今天的筆記」照日子列出來；沒有的就說沒有', async () => { const a = await count(); await say('今天的筆記'); await panel.getByText(/今天的筆記有 \d+ 筆/).waitFor(); await say('上個月的筆記'); await panel.getByText('上個月的筆記：一筆都沒有').waitFor(); assert.deepEqual(diff(a, await count()), {}); });
    await t.test('要寫內容但沒有模型：照實說，可以先開一則空白筆記', async () => { const a = await count(); await say('寫一篇關於遊戲開發的筆記'); await panel.getByText('要我寫內容，得先接上一個模型').waitFor(); await panel.getByRole('button', { name: '開一則空白筆記' }).click(); await p.waitForTimeout(500); assert.deepEqual(diff(a, await count()), { note: 1 }); assert.equal((await last('note')).title, '遊戲開發'); });
    await t.test('打簡體也一樣', async () => { const a = await count(); await say('把明天的读书会改到后天'); await panel.getByText('沒有找到「明天的读书会」').waitFor(); await panel.getByRole('button', { name: '不用', exact: true }).click(); assert.deepEqual(diff(a, await count()), {}); });
    await t.test('少了日期：在小視窗裡選一天就好', async () => {
      const a = await count(); await say('倒數生日'); const cap = p.locator('.sh-cap'); await cap.getByText('是哪一天？').waitFor(); assert.equal(await cap.getByRole('button', { name: '先選日期' }).isDisabled(), true); await cap.getByRole('button', { name: '是哪一天？' }).click(); await p.locator('.cz-pick').getByRole('button', { name: '這週末' }).click(); await cap.getByRole('button', { name: '存下' }).click(); await cap.waitFor({ state: 'detached' }); assert.deepEqual(diff(a, await count()), { countdown: 1 }); assert.equal((await last('countdown')).title, '生日');
    });
    await t.test('約人沒說時間：選了日期就加得進去，不會自己編一個時刻', async () => {
      const a = await count(); await say('約小安吃飯'); const cap = p.locator('.sh-cap'); await cap.getByText('哪一天？').waitFor(); await cap.getByRole('button', { name: '明天', exact: true }).click(); assert.equal(await cap.getByRole('button', { name: '先選時間' }).isDisabled(), true); await cap.getByRole('button', { name: '整天' }).click(); await cap.getByRole('button', { name: '存下' }).click(); await cap.waitFor({ state: 'detached' }); assert.deepEqual(diff(a, await count()), { event: 1 }); const e = await last('event'); assert.match(e.title, /小安/); assert.equal(e.allDay, true);
    });
    await t.test('倒數 100 天', async () => { const a = await count(); await say('倒數 100 天考試'); await p.waitForTimeout(700); assert.deepEqual(diff(a, await count()), { countdown: 1 }); assert.equal((await last('countdown')).title, '考試'); });
    await t.test('已經買了、寫完了：清單和待辦真的有就打勾；沒說花多少就問一聲', async () => {
      const made = await p.evaluate(async () => { const { store } = await import('/chizu/core/store.mjs'), K = await import('/chizu/modules/kitchen/data.mjs'); K.wantMore([{ name: '衛生紙' }]); return store.create('task', { title: '寫週報', status: 'todo' }).id; });
      let a = await count(); await say('寫完週報了'); await p.waitForFunction((id) => import('/chizu/core/store.mjs').then(({ store }) => store.peek(id).status === 'done'), made); assert.deepEqual(diff(a, await count()), {});
      a = await count(); await say('買了衛生紙'); await p.waitForFunction(() => import('/chizu/modules/kitchen/data.mjs').then((K) => !K.wantList().open.length && K.buys.all().length === 1)); assert.deepEqual(diff(a, await count()), {});
      a = await count(); await say('買了雨傘'); await p.getByText('「雨傘」花了多少？').last().waitFor(); const n = p.getByLabel('「雨傘」花了多少？').last(); await n.press('Enter'); assert.deepEqual(diff(a, await count()), {}, '還沒回答不會存'); await n.fill('390'); await n.press('Enter'); await p.waitForFunction(() => import('/chizu/core/store.mjs').then(({ store }) => store.all('expense').some((e) => e.title === '雨傘' && e.amount === 390)), null, { timeout: 6000 }); assert.deepEqual(diff(a, await count()), {});
    });
    await t.test('已經做過的事：記進時間帳本，不是多一個日程', async () => { const a = await count(); await say('昨天下午兩點到三點開了週會'); await p.waitForFunction((n) => import('/chizu/core/store.mjs').then(({ store }) => store.all('session').length > n), a.session); assert.deepEqual(diff(a, await count()), { session: 1 }); const s = await last('session'); assert.equal(s.title, '開週會'); assert.equal(s.minutes, 60); });
    assert.deepEqual(p.errors.filter((e) => !/404/.test(e)), []); void fresh;
  });
});
