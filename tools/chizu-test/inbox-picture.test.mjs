// 收件箱：圖上有幾件事就拆成幾件，名稱、日期都在；讀不出要做的事才做成筆記。圖是當場畫的，在裝置上讀。
import test from 'node:test'; import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

const init = `window.paper = (w, h, rows) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = '#1c1c1c'; g.textBaseline = 'top'; for (const [text, x, y, size = 32] of rows) { g.font = size + "px 'Noto Sans CJK TC', sans-serif"; g.fillText(text, x, y); } return c; };
window.asFile = async (c, name) => new File([await new Promise((ok) => c.toBlob(ok, 'image/png'))], name, { type: 'image/png' });`;

await withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/inbox', init }); await page.waitForSelector('html[data-ready]', { state: 'attached' });
  const D = await page.evaluate(async () => {
    const [{ store }, { runTool }, sort, dump, T, { blobs }, K] = await Promise.all(['core/store.mjs', 'core/registry.mjs', 'modules/inbox/sort.mjs', 'modules/inbox/dump.mjs', 'core/time.mjs', 'core/blobs.mjs', 'modules/kitchen/data.mjs'].map((f) => import('/chizu/' + f))); Object.assign(window, { store, runTool, sort, dump, T, blobs, K });
    window.clear = () => store.tx('清', () => { for (const k of ['inbox', 'task', 'event', 'note', 'sticky', 'expense', 'want', 'clip', 'bookmark']) store.remove(store.all(k).map((o) => o.id)); });
    window.md = (n) => { const s = T.addDays(T.today(), n); return `${+s.slice(5, 7)}月${+s.slice(8)}日`; };
    window.putPic = async (rows, name, w = 900, h = 520) => { const f = await asFile(paper(w, h, rows), name), id = await blobs.put(f, { name }); const r = await runTool('add_inbox', { files: [{ id, name, mime: 'image/png', size: f.size }], from: 'screenshot' }, { source: 'user' }); location.hash = '#/inbox/' + r.ids[0]; return r.ids[0]; };
    return Object.fromEntries([3, 5, 9].map((n) => [n, T.addDays(T.today(), n)]));
  });
  const NOTICE = `[['二年三班 班級公告', 60, 40, 40], ['1. ' + md(3) + '前繳交校外教學同意書', 60, 130], ['2. ' + md(5) + ' 上午9點 期末考開始', 60, 200], ['3. ' + md(9) + '前繳班費 200 元', 60, 270]]`;
  const read = async (rows) => { await page.evaluate(`(async () => { clear(); await putPic(${rows}, '截圖.png'); })()`); await page.locator('.ib-read').click(); await page.waitForSelector('.ib-ocr', { timeout: 60000 }); }, tile = (t) => page.locator('.ib-to .cz-opts button', { hasText: t }), go = () => page.locator('.ib-bar .is-primary').click(), all = (k) => page.evaluate((x) => store.all(x).map((o) => ({ title: o.title, due: o.due, start: o.startAt, steps: o.checklist?.map((c) => c.title) })), k);

  await test('公告裡有三件事：拆成三件，名稱、日期都在', async () => {
    await read(NOTICE); await page.locator('.ib-bar .is-primary', { hasText: '拆成 3 件' }).waitFor(); await go(); await page.waitForFunction(() => store.all('task').length + store.all('event').length === 3);
    const t = await all('task'), e = await all('event'); assert.equal(e.length, 1); assert.match(e[0].title, /期末考/); assert.ok(e[0].start.startsWith(D[5] + 'T09:00'), e[0].start);
    const by = Object.fromEntries(t.map((x) => [x.due, x.title])); assert.match(by[D[3]] || '', /校外教學同意書/, JSON.stringify(t)); assert.match(by[D[9]] || '', /班費/, JSON.stringify(t));
  });
  await test('同一張公告自己改成「待辦」：一件待辦，三件事都在步驟裡，期限是最早的那天', async () => {
    await read(NOTICE); await page.locator('.ib-bar .is-primary', { hasText: '拆成 3 件' }).waitFor(); await tile('待辦').click(); await page.locator('.ib-bar .is-primary', { hasText: '變成待辦' }).click(); await page.waitForFunction(() => store.all('task').length === 1);
    const [t] = await all('task'); assert.match(t.title, /班級公告/); assert.equal(t.due, D[3]); assert.equal(t.steps.length, 3, JSON.stringify(t)); assert.match(t.steps[0], /同意書/);
  });
  await test('圖裡只有一件事就是一件；沒有要做的事才建議做成筆記', async () => {
    await read(`[['請於' + md(3) + '前繳交國文作業', 60, 60, 40]]`); await page.locator('.ib-bar .is-primary', { hasText: '變成待辦' }).waitFor(); await go(); await page.waitForFunction(() => store.all('task').length === 1); const [t] = await all('task'); assert.equal(t.title, '繳交國文作業'); assert.equal(t.due, D[3]);
    await read(`[['今天的心情很好', 60, 70, 46]]`); await page.locator('.ib-bar .is-primary', { hasText: '存成筆記' }).waitFor(); await go(); await page.waitForFunction(() => store.all('note').length === 1); assert.equal((await all('task')).length, 0);
  });
  await test('貼上整份公告的文字也一樣拆得開；一段想法不會被拆', async () => {
    const r = await page.evaluate(async () => { const see = async (text) => { const s = await sort.suggest({ id: 'x' + text.length, version: 1, tags: [], ...sort.makeItem({ text }) }); return [s.to, s.drafts.map((d) => d.data.title)]; }; return { notice: await see(`親愛的家長您好：\n一、${md(3)}前交同意書\n二、${md(5)}校外教學，早上八點集合\n有問題請寄信到 office@example.edu.tw\n謝謝您`), idea: await see('主城的鐘每天只準兩次\n鐘樓下面都是鴿子\n主角怕冷，喜歡在圖書館睡覺\n不知道結局要不要讓他離開') }; });
    assert.equal(r.notice[0], 'split', JSON.stringify(r)); assert.equal(r.notice[1].length, 2); assert.equal(r.idea[0], 'note');
  });
  await test('沒有錯誤訊息', () => assert.deepEqual(page.errors, []));
});
