// 「告訴芝芝」接了模型以後：看得出是自己要做的事就直接記，其他的交給模型；卡片還在等的時候再說一句，那句話不能不見；畫面上看不到內部編號。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';
import { fakeModel } from './notes-ai-kit.mjs';

const LINE = '告訴芝芝你想記下什麼';
const count = (p) => p.evaluate(() => import('/chizu/core/store.mjs').then(({ store }) => Object.fromEntries(['task', 'event', 'note', 'inbox'].map((k) => [k, store.all(k).length]))));
const say = async (p, s) => { const box = p.getByLabel(LINE).first(); await box.fill(s); await box.press('Enter'); await p.waitForFunction((l) => document.querySelector(`[aria-label="${l}"]`)?.value === '', LINE); };
const start = async (open, path = '/chizu/#/today') => { const p = await open({ size: 'desktop', path }); await p.waitForSelector('html[data-ready]', { state: 'attached' }); p.setDefaultTimeout(9000); return p; };

test('告訴芝芝（接了模型、卡片在等）', { timeout: 200000 }, async (t) => withBrowser(async ({ open }) => {
  const p = await start(open), model = await fakeModel(p); model.reply = '好，題目來了。';
  await t.test('要老師出題：交給模型，不會變成待辦', async () => { const a = await count(p); await say(p, '叫老師出 5 題日文助詞的題目'); await p.locator('.ch-a').getByText('好，題目來了。').waitFor(); assert.equal(model.seen.length, 1); assert.deepEqual(await count(p), a); });
  await t.test('買牛奶：自己記下來，不用問模型', async () => { const n = model.seen.length, a = await count(p); await say(p, '買牛奶'); await p.waitForFunction(() => import('/chizu/core/store.mjs').then(({ store }) => store.all('task').some((x) => x.title === '買牛奶'))); assert.equal(model.seen.length, n); assert.equal((await count(p)).task, a.task + 1); });
  await t.test('看不太出來的句子交給模型', async () => { const n = model.seen.length, a = await count(p); await say(p, '最近好像都睡不好'); await p.waitForFunction((k) => document.querySelectorAll('.ch-a').length > k, n); await p.waitForTimeout(400); assert.equal(model.seen.length, n + 1); assert.deepEqual(await count(p), a); });

  const q = await start(open), panel = q.locator('.ch-a').last(), waits = q.locator('.ch-step.is-ask');
  await t.test('確認卡還在等，又說了一句：後面那句有回答，前面那件沒有做', async () => {
    const at = await q.evaluate(async () => { const { runTool } = await import('/chizu/core/registry.mjs'), { store } = await import('/chizu/core/store.mjs'); await runTool('create_event', { text: '明天下午三點開會一小時' }, { source: 'user' }); return store.all('event')[0].startAt; });
    await say(q, '把開會延後三十分鐘'); await waits.waitFor(); await say(q, '今天的筆記'); await panel.getByText(/今天的筆記/).first().waitFor(); assert.equal(await waits.count(), 0, '沒有卡片還掛著');
    assert.equal(await q.evaluate(() => import('/chizu/core/store.mjs').then(({ store }) => store.all('event')[0].startAt)), at);
  });
  await t.test('確認卡上寫的是名稱，不是編號', async () => { await say(q, '把開會延後三十分鐘'); await waits.waitFor(); const text = await waits.innerText(); assert.match(text, /開會/); assert.doesNotMatch(text, /[a-z]+_[0-9A-Z]{20,}/); await waits.getByRole('button', { name: '先不要' }).click(); });
  await t.test('芝芝問的問題，打在下面的大框也算回答', async () => {
    const a = await count(q), big = q.getByLabel('訊息').last(); await big.fill('把後天的演講改到週五'); await big.press('Enter'); await panel.getByText('沒有找到「後天的演講」').waitFor(); await big.fill('加成待辦'); await big.press('Enter');
    await q.waitForFunction((n) => import('/chizu/core/store.mjs').then(({ store }) => store.all('task').length === n + 1), a.task); assert.equal((await count(q)).event, a.event);
  });
  await t.test('快速記錄：每天早上八點提醒我吃藥，存進去是每天、八點', async () => {
    await q.evaluate(() => import('/chizu/shell/capture.mjs').then((m) => m.openCapture({ text: '每天早上八點提醒我吃藥' }))); const cap = q.locator('.sh-cap'); await cap.getByText(/每天/).first().waitFor(); await cap.getByRole('button', { name: '存下' }).click();
    const o = await (await q.waitForFunction(() => import('/chizu/core/store.mjs').then(({ store }) => { const x = store.all('task').find((y) => y.title === '吃藥'); return x && { freq: x.repeat?.freq, time: x.dueTime || (x.plannedAt || '').slice(11, 16) || (x.start || '').slice(11, 16) }; }))).jsonValue(); assert.deepEqual(o, { freq: 'daily', time: '08:00' });
  });
  assert.deepEqual([...p.errors, ...q.errors].filter((e) => !/404/.test(e)), []);
}));
