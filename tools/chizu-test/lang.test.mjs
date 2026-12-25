// 介面語言：對照表寫得對不對、畫面有沒有跟著換、存的內容有沒有被動到。ONLY=關鍵字 只跑其中幾個
import { test } from 'node:test';
import assert from 'node:assert/strict';
import process from 'node:process';
import { withBrowser, overflow } from './browser.mjs';

const only = process.env.ONLY, T = (name, fn) => (only && !only.split(',').some((k) => name.includes(k)) ? null : test(name, fn));
T('對照表：每行四欄、佔位符一致、英韓沒有漏翻的字', async () => {
  const { default: all } = await import('../../chizu/lang/index.mjs'), bad = [], holes = (s) => [...new Set(s.match(/\{\w\}/g) || [])].sort().join();
  for (const t of all) for (const line of t.split('\n').filter((l) => l.trim())) {
    const c = line.split('|'); if (c.length !== 4 || c.some((x) => !x)) { bad.push('欄數 ' + line); continue; }
    for (const i of [1, 2, 3]) if (holes(c[i]) !== holes(c[0])) bad.push('佔位符 ' + line);
    if (/[\u4e00-\u9fff]/.test((c[1] + c[3]).replace(/\{\{.*?\}\}/g, '')) && !/繁體|简体|日本語/.test(line)) bad.push('還有漢字 ' + line);
  }
  assert.deepEqual(bad.slice(0, 20), []);
});
await withBrowser(async ({ open }) => {
  const start = async (l, size, hash) => {
    const p = await open({ size, path: '/chizu/#/today', clock: '10:00' }); p.setDefaultTimeout(6000); await p.waitForSelector('.cz-page');
    await p.evaluate(async (l) => { const { store } = await import('/chizu/core/store.mjs'), { today } = await import('/chizu/core/time.mjs'); store.create('task', { title: '今天的設定', status: 'todo', start: today() }); store.create('note', { title: '首頁' }); await store.flush(); localStorage.setItem('warmth.lang', l); }, l);
    await p.reload(); await p.waitForSelector('.cz-page'); await p.waitForTimeout(700); await p.evaluate((h) => { location.hash = h; }, hash); await p.waitForTimeout(700); return p;
  };
  await Promise.all([
    ...[['en', "Today's tasks", 'Language'], ['ja', '今日のタスク', '言語'], ['ko', '오늘 할 일', '언어']].map(([l, tasks, word]) => T(`${l}：畫面換語言，標題照使用者寫的，手機不超出`, async () => {
      const p = await start(l, 'phone', '#/tasks'); const text = await p.evaluate(() => document.body.innerText); assert.ok(text.includes('今天的設定'), '使用者的標題不能被換掉'); assert.equal(await p.evaluate(() => document.documentElement.lang), l);
      for (const h of ['#/settings/lang', '#/flow/settings', '#/today']) { await p.evaluate((h) => { location.hash = h; }, h); await p.waitForTimeout(700); assert.deepEqual(await overflow(p), [], h); if (h.includes('lang')) assert.ok((await p.evaluate(() => document.body.innerText)).includes(word)); if (h === '#/today') assert.ok((await p.evaluate(() => document.body.innerText)).includes(tasks)); }
      assert.equal(await p.evaluate(async () => (await import('/chizu/core/store.mjs')).store.all('task')[0].title), '今天的設定');
    })),
    T('簡體：由餘溫的字表轉；設定裡換語言會重新打開', async () => {
      const p = await start('zh-Hans', 'phone', '#/settings/lang'); assert.ok((await p.evaluate(() => document.body.innerText)).includes('语言'));
      await p.evaluate(async () => { const { setLang } = await import('/chizu/core/lang.mjs'); setTimeout(() => setLang('zh-Hant'), 50); }); await p.waitForTimeout(1800); assert.ok((await p.evaluate(() => document.body.innerText)).includes('語言')); assert.equal(await p.evaluate(() => localStorage.getItem('warmth.lang')), 'zh-Hant');
    })
  ]);
});
