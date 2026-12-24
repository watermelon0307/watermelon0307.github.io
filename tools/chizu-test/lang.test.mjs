// 繁體／簡體顯示：只換畫面上的字，存起來的內容與正在編輯的地方不動。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

test('繁體與簡體切換', { timeout: 200000 }, async (t) => {
  await withBrowser(async ({ open }) => {
    const p = await open({ size: 'phone', path: '/chizu/#/today' }); await p.waitForSelector('html[data-ready]');
    const set = (v) => p.evaluate((v) => import('/chizu/core/lang.mjs').then((m) => m.setLang(v)), v), bar = () => p.evaluate(() => document.querySelector('.sh-bar').innerText.replace(/\s+/g, ' ')), lang = () => p.evaluate(() => document.documentElement.lang);
    await p.evaluate(() => { const d = document.createElement('div'); d.id = 'try'; d.innerHTML = '<p>開會時間</p><div contenteditable="true">開會時間</div><textarea>開會時間</textarea><span data-no-hans>開會時間</span>'; document.body.append(d); });
    await p.evaluate(async () => { const { store } = await import('/chizu/core/store.mjs'); globalThis.__id = (await store.create('note', { title: '開會時間', blocks: [] })).id; });

    await t.test('換成簡體，畫面馬上跟著換', async () => {
      await set('hans'); await p.waitForFunction(() => document.querySelector('#try p').textContent === '开会时间');
      assert.equal(await lang(), 'zh-Hans'); assert.match(await bar(), /笔记/);
    });
    await t.test('正在編輯的地方與標了不要換的地方照原樣', async () => {
      assert.deepEqual(await p.evaluate(() => [document.querySelector('#try [contenteditable]').textContent, document.querySelector('#try textarea').value, document.querySelector('#try [data-no-hans]').textContent]), ['開會時間', '開會時間', '開會時間']);
    });
    await t.test('存起來的內容沒有變', async () => assert.equal(await p.evaluate(() => import('/chizu/core/store.mjs').then((m) => m.store.peek(globalThis.__id).title)), '開會時間'));
    await t.test('換回繁體', async () => {
      await set('hant'); await p.waitForFunction(() => document.querySelector('#try p').textContent === '開會時間');
      assert.match(await bar(), /筆記/); assert.equal(await lang(), 'zh-Hant-TW');
    });
    await t.test('重新打開還是選的那一種；自動時跟著餘溫的語言', async () => {
      await set('hans'); await p.reload(); await p.waitForSelector('html[data-ready]'); await p.waitForFunction(() => /笔记/.test(document.querySelector('.sh-bar').innerText));
      await p.evaluate(() => localStorage.setItem('warmth.lang', 'zh-Hant')); await set('auto'); await p.waitForFunction(() => /筆記/.test(document.querySelector('.sh-bar').innerText));
      await p.evaluate(() => localStorage.setItem('warmth.lang', 'zh-Hans')); await p.reload(); await p.waitForSelector('html[data-ready]'); await p.waitForFunction(() => /笔记/.test(document.querySelector('.sh-bar').innerText));
    });
    assert.deepEqual(p.errors, []);
  });
});
