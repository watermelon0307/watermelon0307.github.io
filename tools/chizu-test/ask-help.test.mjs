// 沒有接模型時的「告訴芝芝」：答不了的照實說、只說功能名稱就打開它、卡住了直接帶過去、聽不懂時給得到相近的功能。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

const LINE = '告訴芝芝你想記下什麼';
test('告訴芝芝（沒有模型）', { timeout: 200000 }, async (t) => withBrowser(async ({ open }) => {
  const p = await open({ size: 'desktop', path: '/chizu/#/today' }); await p.waitForSelector('html[data-ready]', { state: 'attached' }); p.setDefaultTimeout(9000);
  const home = async () => { await p.evaluate(() => import('/chizu/core/router.mjs').then((r) => r.go('#/today'))); await p.getByLabel(LINE).first().waitFor(); }, last = p.locator('.ch-a').last();
  const say = async (s) => { const n = await p.locator('.ch-a').count(), box = p.getByLabel(LINE).first(); await box.fill(s); await box.press('Enter'); return n; }, more = (n) => p.waitForFunction((k) => document.querySelectorAll('.ch-a').length > k, n);
  const all = () => p.evaluate(() => import('/chizu/core/store.mjs').then(({ store }) => ['task', 'event', 'note', 'inbox'].map((k) => store.all(k).length)));
  const at = (h) => p.waitForFunction((x) => location.hash.startsWith(x), h);

  await t.test('要解釋的問題：說明要接上模型，什麼都沒多', async () => { const a = await all(); await more(await say('為什麼天空是藍的')); await last.getByText('這題要接上模型才能回答。').waitFor(); await last.getByRole('button', { name: '接上 AI 模型' }).waitFor(); assert.deepEqual(await all(), a); });
  await t.test('只說名稱就打開：行事曆、AI 中心', async () => { await say('行事曆'); await at('#/calendar'); await home(); await say('AI 中心'); await at('#/agents'); await home(); });
  await t.test('「寫不下去了」：用那一件待辦，直接到「是哪一種卡住」', async () => {
    const id = await p.evaluate(() => import('/chizu/core/store.mjs').then(({ store }) => { store.create('task', { title: '整理房間', status: 'todo' }); return store.create('task', { title: '期末報告', status: 'todo' }).id; }));
    await say('期末報告寫不下去了'); await at('#/tasks/go/' + id); await p.getByText('是哪一種卡住？').waitFor(); await p.keyboard.press('Escape'); await home();
  });
  await t.test('不會做的事：列出相近的功能，按一下就用', async () => {
    const list = await p.evaluate(async () => { const { near } = await import('/chizu/ai/feature.mjs'); return near('幫我把合約的 PDF 合併起來').map((f) => f.title); }); assert.ok(list.some((x) => /合併/.test(x)), list.join('、'));
  });
  await t.test('搜尋面板打功能的別名也找得到', async () => { await p.evaluate(() => import('/chizu/shell/palette.mjs').then((m) => m.openPalette('投影片'))); await p.locator('[role=dialog]').getByText('簡報', { exact: true }).first().waitFor(); await p.keyboard.press('Escape'); });
  await t.test('存筆記時內文第一個大標題和名稱不一樣：兩個都留著', async () => {
    const got = await p.evaluate(async () => { const { runTool } = await import('/chizu/core/registry.mjs'), { readNote } = await import('/chizu/modules/notes/data.mjs'), r = await runTool('create_note', { title: '讀書會紀錄', markdown: '# 第一章 相遇\n\n下雨天。' }, { source: 'user' }), n = await readNote(r.ids[0]); return [n.title, n.blocks.map((b) => b.content)]; });
    assert.equal(got[0], '讀書會紀錄'); assert.deepEqual(got[1].slice(0, 2), ['第一章 相遇', '下雨天。']);
  });
  assert.deepEqual(p.errors.filter((e) => !/404/.test(e)), []);
}));
