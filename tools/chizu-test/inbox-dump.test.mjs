// 收件箱：預覽寫會去哪裡，收好就真的在哪裡；腦袋裡的事用說的也拆得開；重複的找得到也合得起來。
import test from 'node:test'; import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

await withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/inbox' }); await page.waitForSelector('html[data-ready]', { state: 'attached' });
  await page.evaluate(async () => {
    const [{ store }, { runTool }, sort, dump, K] = await Promise.all(['core/store.mjs', 'core/registry.mjs', 'modules/inbox/sort.mjs', 'modules/inbox/dump.mjs', 'modules/kitchen/data.mjs'].map((f) => import('/chizu/' + f))); Object.assign(window, { store, runTool, sort, dump, K });
    window.clear = () => store.tx('清', () => { for (const k of ['inbox', 'task', 'event', 'note', 'sticky', 'expense', 'want', 'webclip', 'bookmark']) store.remove(store.all(k).map((o) => o.id)); });
  });

  await test('腦袋清空：畫面上寫會去哪裡，收好以後就真的在哪裡；一次復原全部退回去', async () => {
    const r = await page.evaluate(async () => {
      clear(); K.wantMore([{ name: '洗碗精' }]); const before = store.all('want').length, rows = await dump.dumpRows('買牛奶\n午餐 120\n繳電話費\n週六去看展\nhttps://example.com/blog/how-to-draw-a-cat\n鐘樓要有鴿子\n主角怕冷'); rows[6].plan.to = 'note';
      const said = rows.map((x) => [x.item.content || x.item.url, x.plan.to === 'keep' ? '收件箱' : sort.briefOf(x.plan)]), r = await dump.saveDump(rows), at = { want: K.wantList().open.map((w) => w.title), expense: store.all('expense').map((x) => [x.title, x.amount]), task: store.all('task').map((x) => x.title), event: store.all('event').map((x) => x.title), note: store.all('note').map((x) => x.title), inbox: store.all('inbox').filter((o) => o.state === 'new').map((o) => o.content || o.url), done: store.all('inbox').filter((o) => o.state === 'done').length, saved: [...store.all('webclip'), ...store.all('bookmark')].map((o) => o.url) };
      store.undoStep(r.undo); return { said, at, message: r.message, left: ['expense', 'task', 'event', 'note', 'inbox', 'webclip', 'bookmark'].flatMap((k) => store.all(k)).length, wants: store.all('want').length - before };
    });
    const to = Object.fromEntries(r.said); assert.equal(to['買牛奶'], '加到購物清單'); assert.equal(to['午餐 120'], '記帳'); assert.match(to['繳電話費'], /^待辦/); assert.match(to['週六去看展'], /^日程/); assert.equal(to['鐘樓要有鴿子'], '收件箱'); assert.equal(to['主角怕冷'], '筆記');
    assert.ok(r.at.want.includes('牛奶'), JSON.stringify(r.at)); assert.deepEqual(r.at.expense, [['午餐', 120]]); assert.deepEqual(r.at.task, ['繳電話費']); assert.deepEqual(r.at.event, ['去看展']); assert.deepEqual(r.at.note, ['主角怕冷']); assert.deepEqual(r.at.inbox, ['鐘樓要有鴿子']); assert.equal(r.at.saved.length, 1, JSON.stringify(r.at));
    assert.match(r.message, /1 件待辦、1 個日程、1 篇筆記/); assert.match(r.message, /購物清單/); assert.match(r.message, /記帳/); assert.equal(r.left, 0, '復原要全部退回去'); assert.equal(r.wants, 0);
  });
  await test('腦袋清空的頁面：改成別的去處也會照做；改過還改得回一開始的建議', async () => {
    await page.evaluate(() => { clear(); K.wantMore([{ name: '洗碗精' }]); location.hash = '#/inbox/dump'; }); await page.fill('.ib-paper', '買牛奶\n週六去看展'); await page.locator('.cz-pf .is-primary').click(); const as = (i) => page.locator('.ib-as').nth(i), turned = (i, t) => page.locator('.ib-as').nth(i).filter({ hasText: t }).waitFor(), pick = async (i, t, then) => { await as(i).click(); await page.locator('.cz-menu button', { hasText: t }).click(); await turned(i, then); };
    await turned(0, '購物清單'); await pick(0, '待辦', '待辦'); await pick(0, '加到購物清單', '購物清單'); await pick(1, '待辦', '待辦・');
    await page.locator('.cz-pf .is-primary', { hasText: '收好 2 件' }).click(); await page.waitForFunction(() => store.all('task').length === 1);
    const r = await page.evaluate(() => ({ want: K.wantList().open.map((w) => w.title), task: store.all('task').map((t) => [t.title, !!(t.due || t.start)]) })); assert.ok(r.want.includes('牛奶')); assert.deepEqual(r.task, [['去看展', true]]);
  });
  await test('整批都變成待辦：日期留著；做完的那句話說得出每一種去處', async () => {
    const r = await page.evaluate(async () => { clear(); K.wantMore([{ name: '洗碗精' }]); for (const text of ['買牛奶', '午餐 120', '週六去看展']) await runTool('add_inbox', { text }, { source: 'user' }); const { rows } = await sort.propose(sort.waiting()), out = await sort.applyAll(rows); return { message: out.message, want: K.wantList().open.map((w) => w.title), exp: store.all('expense').length, ev: store.all('event').length }; });
    assert.ok(r.want.includes('牛奶')); assert.equal(r.exp, 1); assert.equal(r.ev, 1); assert.match(r.message, /1 個日程/); assert.match(r.message, /購物清單/); assert.match(r.message, /記帳/);
  });
  await test('「幫我把腦袋裡的事情清空：…」：先列出每一件會去哪裡，按了才收', async () => {
    await page.evaluate(() => { clear(); location.hash = '#/today'; }); const box = page.getByLabel('告訴芝芝你想記下什麼').first(); await box.fill('幫我把腦袋裡的事情清空：寄信給小安、繳電話費、週六去看展'); await box.press('Enter'); const card = page.locator('.ch-step.is-ask').last(); await card.waitFor();
    const words = await card.innerText(); for (const w of ['寄信給小安', '繳電話費', '去看展', '待辦', '日程']) assert.ok(words.includes(w), w + '：' + words); assert.equal(await page.evaluate(() => store.all('task').length), 0); await card.locator('footer button').last().click(); await page.waitForFunction(() => store.all('task').length === 2 && store.all('event').length === 1);
  });
  await test('今日輸入「先記著：…」：照原話放進收件箱，不會變成待辦或日程', async () => {
    await page.evaluate(() => { clear(); location.hash = '#/today'; }); const box = page.getByLabel('告訴芝芝你想記下什麼').first(); for (const t of ['買牛奶、繳電話費、預約牙醫', '週末想去看海', '明天三點開會']) { await box.fill('先記著：' + t); await box.press('Enter'); await page.waitForFunction((x) => store.all('inbox').some((o) => o.content === x), t); }
    assert.deepEqual(await page.evaluate(() => ['task', 'event', 'note'].map((k) => store.all(k).length)), [0, 0, 0]);
  });
  await test('找出收件箱裡重複的：先列給人看；說「合併」才動手，復原得回來', async () => {
    const r = await page.evaluate(async () => { clear(); for (const text of ['主角的名字可以叫阿澄，喜歡在圖書館睡覺', '主角的名字可以叫阿澄，喜歡在圖書館睡覺', '鐘樓要有鴿子']) await runTool('add_inbox', { text }, { source: 'user' }); const n = () => store.all('inbox').length, see = await runTool('inbox_duplicates', {}, { source: 'ai' }), a = n(), m = await runTool('inbox_duplicates', { merge: true }, { source: 'user' }), b = n(); store.undoStep(m.undoId); return { see: see.message, a, b, c: n() }; });
    assert.match(r.see, /1 組重複/); assert.match(r.see, /阿澄/); assert.deepEqual([r.a, r.b, r.c], [3, 2, 3]); assert.deepEqual(page.errors.filter((e) => !/ERR_TUNNEL_CONNECTION_FAILED|ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED/.test(e)), [], '剪藏網址時連不上外面是正常的');
  });
});
