// 收件箱：判斷像不像一件事、丟進來、一則一則整理、一次整理、腦袋清空、復原、合併重複、晚點再看。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

const M = { sort: '/chizu/modules/inbox/sort.mjs', store: '/chizu/core/store.mjs', reg: '/chizu/core/registry.mjs', time: '/chizu/core/time.mjs' };
await withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/inbox' }); await page.waitForSelector('.ib-comp', { timeout: 30000 });
  const run = (fn, arg = M) => page.evaluate(fn, arg), add = (...list) => page.evaluate(async ([m, l]) => { const { runTool } = await import(m.reg), out = []; for (const a of l) out.push((await runTool('add_inbox', typeof a === 'string' ? { text: a } : a, { source: 'user' })).ids[0]); return out; }, [M, list]);
  const clear = () => run(async (m) => { const { store } = await import(m.store); store.tx('清', () => { for (const k of ['inbox', 'task', 'event', 'note', 'sticky', 'folder']) store.remove(store.all(k).map((o) => o.id)); }); location.hash = '#/inbox'; }), count = (k) => page.evaluate(async ([m, k]) => (await import(m.store)).store.all(k, { archived: false }).length, [M, k]), toast = () => page.locator('.cz-toast').last();

  await test('像不像一件事：想法留成想法，要做的事才變成待辦或日程', async () => {
    await clear(); const L = [['如果主城的鐘每天只準兩次，大家會怎麼約見面？', 'note'], ['紫色光從腳底往上亮，像水面的反光。可以用在主城晚上的傳送點。', 'note'], ['昨天夢到在海邊開書店', 'note'], ['主城的配色，晚上版本', 'note'], ['早上的光線很美', 'note'], ['晚上看電影', 'event'], ['晚上十點倒垃圾', 'event'], ['「你終於來了」他站在晚上的月台上說', 'note'], ['主角的名字可以叫阿澄', 'note'], ['冰箱沒蛋了', 'note'], ['角色設定：阿澄，17 歲，怕冷，喜歡在圖書館睡覺', 'note'], ['WiFi 密碼 abcd1234', 'note'], ['今天天氣很好，去河邊走了一小時', 'note'], ['買牛奶和雞蛋', 'task'], ['回信給房東', 'task'], ['有空可以研究一下拍立得濾鏡', 'task'], ['昨天的會議紀錄要整理', 'task'], ['買牛奶\n繳電話費\n預約牙醫', 'split'], ['12/30 尾牙 18:30 晶華', 'event'], ['週六想去看展', 'event']];
    const got = await page.evaluate(async ([m, l]) => { const { suggest, makeItem } = await import(m.sort); return Promise.all(l.map(async ([t], i) => (await suggest({ id: 'x' + i, version: 1, tags: [], ...makeItem({ text: t }) })).to)); }, [M, L]);
    assert.deepEqual(L.map(([t], i) => [t, got[i]]), L);
  });

  await test('丟進來：打字按 Enter、網址自己變成連結、貼上圖片', async () => {
    await clear(); const ta = page.locator('.ib-comp textarea'); await ta.fill('想畫一隻戴圍巾的貓'); await ta.press('Enter'); await page.waitForSelector('.ib-i'); assert.equal(await ta.inputValue(), '');
    await ta.fill('第一行'); await ta.press('Shift+Enter'); assert.match(await ta.inputValue(), /第一行\n/); await ta.fill('https://example.com/a?b=1'); await ta.press('Enter'); await page.waitForFunction(() => document.querySelectorAll('.ib-i').length === 2);
    const link = await run(async (m) => { const o = (await import(m.store)).store.all('inbox')[1] || {}, l = (await import(m.store)).store.all('inbox').find((x) => x.type === 'link'); return { url: l?.url, content: l?.content, o: !!o }; }); assert.equal(link.url, 'https://example.com/a?b=1'); assert.equal(link.content, '');
    await page.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 40; c.getContext('2d').fillRect(0, 0, 40, 40); return new Promise((done) => c.toBlob((b) => { const d = new DataTransfer(); d.items.add(new File([b], 'a.png', { type: 'image/png' })); document.querySelector('.ib-comp textarea').dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); done(); })); });
    await page.waitForSelector('.ib-fs img'); await page.locator('.ib-comp button[type=submit]').click(); await page.waitForSelector('.ib-i .ib-th'); assert.equal(await count('inbox'), 3);
  });

  await test('整理一則：日期先填好，變成待辦後換下一則；按復原，兩邊都回來', async () => {
    await clear(); await add('主城的顏色可以再暖一點', '週五前把素材整理好寄給小安'); await page.waitForFunction(() => document.querySelectorAll('.ib-i').length === 2); await page.waitForSelector('.ib-f .cz-in');
    assert.equal(await page.locator('.ib-f .cz-in input').first().inputValue(), '把素材整理好寄給小安'); assert.equal(await page.locator('.ib-due [aria-checked=true], .ib-due .is-on').count() > 0, true);
    await page.locator('.ib-bar .is-primary', { hasText: '變成待辦' }).click(); await page.waitForFunction(() => document.querySelectorAll('.ib-i').length === 1);
    const t = await run(async (m) => { const { store } = await import(m.store), x = store.all('task')[0]; return [x.title, x.due, store.all('inbox').find((o) => o.state === 'done').doneTo[0] === x.id]; }); assert.equal(t[0], '把素材整理好寄給小安'); assert.match(t[1], /^\d{4}-\d\d-\d\d$/); assert.equal(t[2], true);
    await page.waitForFunction(() => document.querySelector('.ib-text')?.value === '主城的顏色可以再暖一點'); await toast().locator('button', { hasText: '復原' }).click(); await page.waitForFunction(() => document.querySelectorAll('.ib-i').length === 2); assert.equal(await count('task'), 0);
  });

  await test('換成別的：日程帶著日期、便利貼選顏色、併入筆記接在後面、晚點再看先收起來', async () => {
    await clear(); await add('週六想去看展'); await page.waitForSelector('.ib-bar .is-primary'); const tile = (t) => page.locator('.ib-to .cz-opts button', { hasText: t }), go = () => page.locator('.ib-bar .is-primary').click();
    await tile('待辦').click(); await page.waitForSelector('.ib-due'); await tile('日程').click(); await go(); await page.waitForFunction(() => !document.querySelector('.ib-i')); const e = await run(async (m) => { const x = (await import(m.store)).store.all('event')[0]; return [x.title, x.allDay, x.startAt.length]; }); assert.deepEqual(e, ['去看展', true, 10]);
    await add('貼在牆上的一句話'); await tile('便利貼').click(); await page.locator('.ib-f .cz-dots button, .ib-f [role=radio]').nth(2).click(); await go(); await page.waitForFunction(() => !document.querySelector('.ib-i')); assert.equal(await count('sticky'), 1);
    const note = await run(async (m) => (await import(m.store)).store.create('note', { title: '主城設定', blocks: [{ id: 'b1', type: 'paragraph', content: '原本的內容' }] }).id); await add('鐘樓要有鴿子'); await tile('併入筆記').click(); assert.equal(await page.locator('.ib-bar .is-primary').isDisabled(), true); await page.locator('.ib-pickn').click(); await page.getByText('主城設定').last().click(); await go(); await page.waitForFunction(() => !document.querySelector('.ib-i'));
    const n = await page.evaluate(async ([m, id]) => (await import(m.store)).store.get(id).blocks.map((b) => b.content), [M, note]); assert.deepEqual(n, ['原本的內容', '鐘樓要有鴿子']);
    await add('下禮拜再想'); await tile('晚點再看').click(); await page.locator('.ib-f .cz-chip', { hasText: '明天早上' }).click(); await go(); await page.waitForFunction(() => !document.querySelector('.ib-i')); await page.locator('.cz-seg button', { hasText: '晚點再看' }).click(); await page.waitForSelector('.ib-i'); assert.match(await page.locator('.ib-i').innerText(), /明天/);
  });

  await test('一次整理：先看建議、可以改、可以跳過，套用後一步復原', async () => {
    await clear(); await add('買牛奶\n繳電話費', '主角怕冷', '週五晚上七點看電影', '隨便寫的'); await run(() => { location.hash = '#/inbox/all'; }); await page.waitForSelector('.ib-r'); assert.equal(await page.locator('.ib-r').count(), 4); assert.equal(await count('task'), 0, '套用前不能動資料');
    const row = (t) => page.locator('.ib-r', { hasText: t }); await row('隨便寫的').locator('.ib-as').click(); await page.locator('.cz-menu').getByText('丟掉', { exact: true }).click(); await row('主角怕冷').locator('.cz-ck').click(); assert.match(await page.locator('.cz-pf .is-primary').innerText(), /3 則/); await page.locator('.cz-pf .is-primary').click();
    await page.waitForSelector('.ib-comp'); await page.waitForFunction(() => document.querySelectorAll('.ib-i').length === 1); assert.deepEqual([await count('task'), await count('event')], [2, 1]); await toast().locator('button', { hasText: '復原' }).click(); await page.waitForFunction(() => document.querySelectorAll('.ib-i').length === 4); assert.deepEqual([await count('task'), await count('event')], [0, 0]);
  });

  await test('腦袋清空：一行一件，認得的直接收好，其他進收件箱；離開再回來字還在', async () => {
    await clear(); await run(() => { location.hash = '#/inbox/dump'; }); const p = page.locator('.ib-paper'); await p.fill('明天要記得還書\n週五晚上七點看電影\n為什麼起司會有洞'); await page.waitForTimeout(400); await run(() => { location.hash = '#/today'; }); await page.waitForTimeout(300); await run(() => { location.hash = '#/inbox/dump'; }); await p.waitFor(); assert.match(await p.inputValue(), /起司會有洞/);
    await page.locator('.cz-pf .is-primary').click(); await page.waitForSelector('.ib-r'); await page.locator('.cz-pf .is-primary').click(); await page.waitForSelector('.ib-comp'); assert.deepEqual([await count('task'), await count('event'), await count('inbox')], [1, 1, 1]); await toast().locator('button', { hasText: '復原' }).click(); await page.waitForFunction(() => !document.querySelector('.ib-i')); assert.deepEqual([await count('task'), await count('event')], [0, 0]);
  });

  await test('重複的會標出來，合併後留最早的一則', async () => {
    await clear(); const ids = await add('記得把主城的背景音樂改成雨聲版本', '記得把主城的背景音樂改成雨聲的版本'); await page.waitForSelector('.ib-i .is-dup'); await page.locator('.ib-same button', { hasText: '合併' }).click(); await page.waitForFunction(() => document.querySelectorAll('.ib-i').length === 1);
    assert.equal(await page.evaluate(async ([m, id]) => (await import(m.store)).store.all('inbox')[0].id === id, [M, ids[0]]), true);
  });

  await test('芝芝的工具：先給看會變成什麼，做完可以復原；說「先記著」會放進來', async () => {
    await clear(); await add('買牛奶', '主角怕冷'); const r = await run(async (m) => { const { runTool, tools } = await import(m.reg), { store } = await import(m.store), pv = await tools.get('sort_inbox').preview({}), x = await runTool('sort_inbox', {}, { source: 'ai', confirm: async () => ({ ok: true }) }), mid = [store.all('task').length, store.all('note').length]; store.undoStep(x.undoId); const l = await runTool('list_inbox', {}, { source: 'user' }); return { pv: pv.map((p) => [p.title, p.after]), mid, back: [store.all('task').length, store.all('note').length], n: l.data.length, s: [(await tools.get('add_inbox').match('先記著：明天問房東漏水的事'))?.args.text, await tools.get('add_inbox').match('明天三點開會')] }; });
    assert.deepEqual(r.pv.sort(), [['買牛奶', '待辦'], ['主角怕冷', '筆記']].sort()); assert.deepEqual(r.mid, [1, 1]); assert.deepEqual(r.back, [0, 0]); assert.equal(r.n, 2); assert.deepEqual(r.s, ['明天問房東漏水的事', null]);
  });

  await test('別的網頁帶內容過來時只先填好，不會自己存進去', async () => {
    await clear(); await run(() => { location.hash = '#/inbox?url=' + encodeURIComponent('https://example.com/x') + '&title=' + encodeURIComponent('一篇文章') + '&add=' + encodeURIComponent('選取的一段'); }); await page.waitForFunction(() => /選取的一段/.test(document.querySelector('.ib-comp textarea')?.value || '')); assert.equal(await count('inbox'), 0); await page.locator('.ib-comp button[type=submit]').click(); await page.waitForSelector('.ib-i'); assert.equal(await run(async (m) => (await import(m.store)).store.all('inbox')[0].url), 'https://example.com/x');
  });

  await test('手機：點一則進去整理，整理完接下一則；每一頁都沒有超出畫面', async () => {
    const ph = await open({ size: 'phone', path: '/chizu/#/inbox' }); await ph.waitForSelector('.ib-comp', { timeout: 30000 }); await ph.evaluate(async (m) => { const { runTool } = await import(m.reg); for (const t of ['買牛奶\n繳電話費\n預約牙醫', '明天下午三點跟小安討論主城的配色，記得帶平板，然後把上次的色票也一起帶過去給大家看', '主角怕冷']) await runTool('add_inbox', { text: t }, { source: 'user' }); }, M);
    await ph.waitForFunction(() => document.querySelectorAll('.ib-i').length === 3); assert.deepEqual(await overflow(ph), []); await ph.locator('.ib-i').first().click(); await ph.waitForSelector('.ib-one .is-primary'); await ph.waitForTimeout(400); assert.deepEqual(await overflow(ph), []); await ph.locator('.ib-one .cz-pf .is-primary').click(); await ph.waitForFunction(() => /1 \/ 2/.test(document.querySelector('.ib-pos')?.textContent || '')); await ph.waitForTimeout(300); assert.deepEqual(await overflow(ph), []);
    for (const h of ['#/inbox/all', '#/inbox/dump']) { await ph.evaluate((x) => { location.hash = x; }, h); await ph.waitForTimeout(700); assert.deepEqual(await overflow(ph), [], h); }
  });
});
