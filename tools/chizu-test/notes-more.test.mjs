// 照實說清楚的兩句（同步、分享）、看某一則的周圍、筆記裡的試算表與簡報匯出後不是空白。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

test('同步頁說登入不會上傳筆記，分享面板說沒有能收回的網址；工具打開立體地圖並停在那一則', { timeout: 90000 }, () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'phone', path: '/chizu/#/sync' }); await page.waitForSelector('html[data-ready]'); await page.getByText('登入帳號只會用到官方 AI 和虹幣，筆記、日程不會自動上傳。').waitFor(); assert.ok(await page.getByRole('button', { name: /選一個地方放/ }).count());
  const id = await page.evaluate(async () => { const { store } = await import('/chizu/core/store.mjs'), B = (id, content) => ({ id, type: 'paragraph', content, indent: 0 }), b = store.create('note', { title: '沖煮參數', blocks: [B('b_more0001', '水溫')] }), a = store.create('note', { title: '手沖計畫', blocks: [B('b_more0002', '看 [[沖煮參數]]')] }); store.create('note', { title: '不相干的', blocks: [B('b_more0003', '別的事')] }); location.hash = '#/notes/' + a.id; return { a: a.id, b: b.id }; });
  await page.getByRole('button', { name: '更多' }).first().click(); await page.getByRole('menuitem', { name: '分享', exact: true }).click(); await page.getByText(/芝芝沒有自己的雲端，所以沒有能隨時收回的網址/).waitFor(); await page.keyboard.press('Escape');
  const r = await page.evaluate(async (id) => { const { moreReady, tools } = await import('/chizu/core/registry.mjs'); await moreReady(); const got = await tools.get('show_note_map').run({ view: 'space', note: id.a }, {}); location.hash = got.open; return got; }, id); assert.match(r.message, /手沖計畫/);
  await page.waitForSelector('.br-space canvas', { timeout: 40000 }); assert.equal(await page.getByRole('tab', { name: '立體' }).getAttribute('aria-selected'), 'true'); await page.getByText('「手沖計畫」附近').waitFor(); assert.deepEqual(page.errors, []);
}));
test('筆記裡的試算表、簡報：匯出時換成當下的內容，刪掉的說一聲', { timeout: 60000 }, () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/today' }); await page.waitForSelector('html[data-ready]');
  const r = await page.evaluate(async () => {
    const [{ store }, { moreReady, tools }, { markdownOf }] = await Promise.all([import('/chizu/core/store.mjs'), import('/chizu/core/registry.mjs'), import('/chizu/modules/notes/files.mjs')]); await moreReady();
    await tools.get('create_sheet').run({ title: '旅費', rows: [['項目', '金額'], ['車票', 520], ['住宿', 1800]] }, {}); await tools.get('create_slides').run({ title: '提案', outline: '# 提案\n\n## 為什麼\n\n- 省時間\n\n## 怎麼做\n\n- 先試一週' }, {});
    const sheet = store.all('sheet')[0], deck = store.all('slides')[0], B = (n, type, to) => ({ id: 'b_still000' + n, type, to, indent: 0 }), note = store.create('note', { title: '行前', blocks: [B(1, 'sheet', sheet.id), B(2, 'slides', deck.id)] }), now = await markdownOf(note.id); store.remove([sheet.id, deck.id]); return { now, gone: await markdownOf(note.id) };
  });
  for (const w of ['旅費', '車票', '1800', '提案', '為什麼', '怎麼做']) assert.ok(r.now.replace(/,/g, '').includes(w), `少了「${w}」：${r.now}`); assert.match(r.gone, /這本試算表已經刪掉了/); assert.match(r.gone, /這份簡報已經刪掉了/); assert.deepEqual(page.errors, []);
}));
