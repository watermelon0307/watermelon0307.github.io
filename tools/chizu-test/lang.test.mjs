// 介面語言：對照表寫得對不對、畫面有沒有跟著換、存的內容有沒有被動到。ONLY=關鍵字 只跑其中幾個
import { test } from 'node:test';
import assert from 'node:assert/strict';
import process from 'node:process';
import { withTestCases, overflow } from './browser.mjs';

const only = process.env.ONLY, T = (name, fn) => (only && !only.split(',').some((k) => name.includes(k)) ? null : test(name, fn));
T('對照表：每行四欄、佔位符一致、英韓沒有漏翻的字', async () => {
  const { default: all } = await import('../../chizu/lang/index.mjs'), bad = [], holes = (s) => [...new Set(s.match(/\{\w\}/g) || [])].sort().join();
  for (const t of all) for (const line of t.split('\n').filter((l) => l.trim())) {
    const c = line.split('|'); if (c.length !== 4 || c.some((x) => !x)) { bad.push('欄數 ' + line); continue; }
    // fill 依名稱取值。同一個佔位符重用兩次，第二個數字會蓋掉第一個。
    if (/(\{\w\}).*\1/.test(c[0])) bad.push('原文佔位符重名 ' + line);
    for (const i of [1, 2, 3]) if (holes(c[i]) !== holes(c[0])) bad.push('佔位符 ' + line);
    if (/[\u4e00-\u9fff]/.test((c[1] + c[3]).replace(/\{\{.*?\}\}/g, '')) && !/繁體|简体|日本語/.test(line)) bad.push('還有漢字 ' + line);
  }
  assert.deepEqual(bad.slice(0, 20), []);
});
await withTestCases(async ({ open }) => {
  const start = async (l, size, hash) => {
    const p = await open({ size, path: '/chizu/#/today', clock: '10:00' }); p.setDefaultTimeout(6000); await p.waitForSelector('.cz-page');
    await p.evaluate(async (l) => { const { store } = await import('/chizu/core/store.mjs'), { today } = await import('/chizu/core/time.mjs'); store.create('task', { title: '今天的設定', status: 'todo', start: today() }); store.create('note', { title: '首頁' }); await store.flush(); localStorage.setItem('warmth.lang', l); }, l);
    // 冷啟動載入字表和模組時會先出現骨架頁，等目標文字真的出現再核對。
    await p.reload(); await p.waitForSelector('.cz-page');
    await p.evaluate((h) => { location.hash = h; }, hash);
    await p.getByText(hash==='#/tasks'?'今天的設定':'语言').first().waitFor();
    return p;
  };
  await Promise.all([
    ...[['en', "Today's tasks", 'Language'], ['ja', '今日のタスク', '言語'], ['ko', '오늘 할 일', '언어']].map(([l, tasks, word]) => T(`${l}：畫面換語言，標題照使用者寫的，手機不超出`, async () => {
      const p = await start(l, 'phone', '#/tasks'); const text = await p.evaluate(() => document.body.innerText); assert.ok(text.includes('今天的設定'), '使用者的標題不能被換掉'); assert.equal(await p.evaluate(() => document.documentElement.lang), l);
      const counts = await p.evaluate(async () => {
        const { tr } = await import('/chizu/core/lang.mjs');
        return ['1 張 · 366 px', '10 張 · 732 px', '比對順序 2 / 9', '準備分段 3 / 7',
          '比對圖案 5 / 6', '查找中 4 / 8', '共 10 段', '10 段', '切點'].map(tr);
      });
      assert.deepEqual(counts.slice(0, 6).map(x => x.match(/\d+/g).map(Number)),
        [[1, 366], [10, 732], [2, 9], [3, 7], [5, 6], [4, 8]]);
      assert.deepEqual(counts.slice(6), {
        en: ['10 parts', '10 sessions', 'Position'], ja: ['全10枚', '10回', '位置'], ko: ['총 10개', '10회', '위치']
      }[l]);
      if (l === 'en') assert.deepEqual(counts.slice(0, 2), ['1 image · 366 px', '10 images · 732 px']);
      for (const h of ['#/settings/lang', '#/flow/settings', '#/today']) { await p.evaluate((h) => { location.hash = h; }, h); if(h.includes('flow'))await p.waitForSelector('.fs-set');
        else await p.getByText(h.includes('lang')?word:tasks).first().waitFor();
        assert.deepEqual(await overflow(p), [], h); if (h.includes('lang')) assert.ok((await p.evaluate(() => document.body.innerText)).includes(word)); if (h === '#/today') assert.ok((await p.evaluate(() => document.body.innerText)).includes(tasks)); }
      assert.equal(await p.evaluate(async () => (await import('/chizu/core/store.mjs')).store.all('task')[0].title), '今天的設定');
    })),
    T('簡體：由餘溫的字表轉；設定裡換語言會重新打開', async () => {
      const p = await start('zh-Hans', 'phone', '#/settings/lang'); assert.ok((await p.evaluate(() => document.body.innerText)).includes('语言'));
      await p.evaluate(async () => { const { setLang } = await import('/chizu/core/lang.mjs'); setTimeout(() => setLang('zh-Hant'), 50); }); await p.getByText('語言').first().waitFor(); assert.ok((await p.evaluate(() => document.body.innerText)).includes('語言')); assert.equal(await p.evaluate(() => localStorage.getItem('warmth.lang')), 'zh-Hant');
    })
  ]);
});
