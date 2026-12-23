// 小應用在真的畫面上用一遍：便簽、心情盒、願望樹、思考室、靈感瓶，一句話也做得到，資料很多時不亂掉
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { overflow, withBrowser } from './browser.mjs';

await withBrowser(async ({ open }) => {
  const page = await open({ size: 'phone', path: '/chizu/#/memo' }); await page.waitForFunction(() => 'ready' in document.documentElement.dataset, null, { timeout: 30000 }); page.setDefaultTimeout(9000);
  await page.evaluate(async () => { const [{ store }, { go }, { search }, R, { plan }] = await Promise.all(['core/store.mjs', 'core/router.mjs', 'core/search.mjs', 'core/registry.mjs', 'ai/rules.mjs'].map((p) => import('/chizu/' + p))); Object.assign(window, { S: store, go, search, R, plan }); });
  const go = async (h) => { await page.evaluate((x) => window.go(x), h); await page.waitForTimeout(250); }, all = (kind) => page.evaluate((k) => S.all(k), kind);

  await test('便簽：寫一句撕下來，往旁邊滑掉會不見，按復原就回來，一行變一件待辦', async () => {
    await page.getByPlaceholder('寫一句').fill('買燈泡\n換門鎖'); await page.getByRole('button', { name: '撕下來' }).click(); const slip = page.locator('.memo-slip').filter({ hasText: '買燈泡' }); await slip.waitFor(); await page.waitForTimeout(400); const b = await slip.boundingBox();
    await page.mouse.move(b.x + 40, b.y + 15); await page.mouse.down(); await page.mouse.move(b.x + 120, b.y + 16, { steps: 4 }); await page.mouse.move(b.x + 260, b.y + 16, { steps: 4 }); await page.mouse.up(); await slip.waitFor({ state: 'detached' }); await page.getByRole('button', { name: '復原' }).click(); await slip.waitFor();
    const made = await page.evaluate(async () => { const m = await import('/chizu/modules/memo/slips.mjs'), s = S.all('memo')[0], t = m.toTasks(s); return { n: t.length, titles: t.map((x) => x.title), link: t[0].links[0].to === s.id, torn: !!S.peek(s.id).tornAt }; }); assert.deepEqual(made, { n: 2, titles: ['買燈泡', '換門鎖'], link: true, torn: true });
  });

  await test('心情盒：一碰就記；搜尋與芝芝都看不到；連續低落只溫和地問，按先不用就收起來', async () => {
    await go('#/mood'); await page.getByRole('button', { name: '不太好' }).first().click(); await page.waitForFunction(() => S.all('health').some((o) => o.type === 'mood' && o.value === 2)); await page.evaluate(async () => { const { addDays, today } = await import('/chizu/core/time.mjs'), m = await import('/chizu/modules/mood/data.mjs'); S.update(S.all('health')[0].id, { note: '祕密的心事' }); m.addMood(1, { date: addDays(today(), -1) }); m.addMood(2, { date: addDays(today(), -2) }); });
    assert.deepEqual(await page.evaluate(async () => (await search('祕密的心事', { limit: 9 })).length), 0); assert.equal(await page.evaluate(() => R.canShareWithAI(S.all('health')[0])), false); await page.getByRole('button', { name: '先不用' }).waitFor(); assert.doesNotMatch(await page.innerText('.cz-page'), /憂鬱|診斷|症|你應該/); await page.getByRole('button', { name: '先不用' }).click(); await page.getByRole('button', { name: '先不用' }).waitFor({ state: 'detached' });
  });

  await test('願望樹：掛上去、存一點、買到了會記一筆支出，葉子變成實現', async () => {
    await go('#/wishes'); await page.getByRole('button', { name: '掛一個願望' }).first().click(); await page.locator('.cz-form input').first().fill('一台好的檯燈'); await page.locator('.cz-form button[type=submit]').click(); await page.waitForFunction(() => S.all('record').some((r) => r.title === '一台好的檯燈'));
    const r = await page.evaluate(async () => { const D = await import('/chizu/modules/wishes/data.mjs'), w = D.wishes()[0]; D.setProps(w.id, { price: 3200 }); D.save(w.id, 1200); const part = D.part(S.peek(w.id)); D.fulfil(w.id, { spend: 3000 }); return { part, state: D.stateOf(S.peek(w.id)), spent: S.all('expense').map((e) => e.amount), id: w.id, book: D.book().id }; }); assert.equal(r.part, 0.375); assert.equal(r.state, 'done'); assert.deepEqual(r.spent, [3000]);
    await go('#/wishes/' + r.id); await page.getByText('一台好的檯燈').first().waitFor(); await go('#/database/' + r.book); await page.getByText('一台好的檯燈').first().waitFor();
  });

  await test('思考室：打一件事、選問法就開始，一次只有一題；靈感瓶搖得出舊點子', async () => {
    await go('#/thinking'); await page.getByPlaceholder('在想什麼事？').fill('要不要搬家'); await page.getByRole('button', { name: /五個為什麼/ }).click(); const box = page.locator('#app textarea'); await page.getByRole('heading', { name: /為什麼「要不要搬家」/ }).waitFor(); assert.equal(await box.count(), 1); assert.match(await page.innerText('#app'), /要不要搬家/);
    await page.evaluate(() => S.create('idea', { content: '一間只在下雨天開門的雜貨店', createdAt: '2026-01-01T00:00:00.000Z' })); await go('#/bottle?shake=1'); await page.locator('.bt-slip').filter({ hasText: '下雨天' }).waitFor();
  });

  await test('一句話就能做，別人的事不搶', async () => {
    const got = await page.evaluate(async (list) => { const out = []; for (const t of list) out.push([t, (await plan(t))[0]?.tool.name || null]); return out; }, ['幫我倒數 12 月 31 日跨年', '距離跨年還有幾天', '寫一封信給一年後的自己', '便簽：買燈泡', '許願想去花蓮看海', '從靈感瓶抽一張', '今天心情不太好', '用五個為什麼想想一直拖稿這件事', '把 #散文 做成網站', '明天下午三點開會', '買牛奶', '寫一篇筆記叫讀書心得', '找上週的信']);
    const mine = ['add_countdown', 'days_until', 'write_letter', 'jot', 'add_wish', 'draw_idea', 'log_mood', 'start_thinking', 'build_site']; assert.deepEqual(got.slice(0, 9).map((x) => x[1]), mine, JSON.stringify(got)); for (const [t, name] of got.slice(9)) assert.ok(!mine.includes(name), `${t} → ${name}`);
  });

  await test('空的、很多筆、很長的標題，手機都不左右超出', async () => {
    await page.evaluate(async () => {
      const long = '這是一個很長很長的標題用來確認版面不會被撐開也不會把別的東西擠掉WithAVeryLongEnglishWordInside', { addDays, today } = await import('/chizu/core/time.mjs'), W = await import('/chizu/modules/wishes/data.mjs'), D = await import('/chizu/modules/site/data.mjs'), { begin } = await import('/chizu/modules/thinking/ways.mjs');
      S.tx('很多', () => { for (let i = 0; i < 120; i++) { const t = i % 7 ? `第 ${i} 個` : long + i; S.create('countdown', { title: t, date: addDays(today(), i * 3 - 60), mode: i % 3 ? 'until' : 'yearly' }); S.create('memo', { content: t }); S.create('idea', { content: t }); if (i < 60) { W.add({ title: t, price: i * 100 }); S.create('letter', { title: t, body: t }); begin(t); } } const s = D.makeSite({ title: long, tagline: long }); D.addWorks(s, Array.from({ length: 60 }, (_, i) => ({ title: i % 9 ? `作品 ${i}` : long }))); window.site = s.id; });
    });
    const site = await page.evaluate(() => window.site); for (const h of ['#/countdown', '#/post', '#/memo', '#/wishes', '#/bottle', '#/mood', '#/thinking', '#/fonts', '#/site', '#/site/' + site, `#/site/${site}?tab=items`]) { await go(h); await page.waitForTimeout(200); assert.deepEqual(await overflow(page), [], h); }
  });
  await test('今日頁的小工具：空的、有資料、每一種大小都畫得出來，心情可以直接按', async () => {
    const put = (size) => page.evaluate(async (size) => { const { settings } = await import('/chizu/core/settings.mjs'); settings.set('today.layouts', [{ id: 'day', name: '平日', icon: 'sun', items: [['countdown.big', 'l'], ['post.box', 'm'], ['memo.pad', 'm'], ['mood.tap', 'm'], ['bottle.one', 'm']].map(([id, big]) => ({ id, size: size || big })) }]); settings.set('today.layout', 'day'); }, size);
    await put('s'); await go('#/today'); for (const x of ['.cd-w', '.memo-wd', '.mo-wd', '.bt-wd', '.po-wd']) await page.locator(x).waitFor(); assert.deepEqual(await overflow(page), []); await put(); await page.waitForTimeout(400); assert.deepEqual(await overflow(page), []);
    const n = await page.evaluate(() => S.all('health').length); await page.locator('.mo-wd').getByRole('button', { name: '很好' }).click(); await page.waitForFunction((n) => S.all('health').some((o) => o.value === 5) && S.all('health').length >= n, n);
  });
  await test('思考室有模型時：追問用它問的話；模型壞掉換成內建的問題；設成不給芝芝看就一個字都不送', async () => {
    const H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, say = '如果三年後會後悔，最可能是因為什麼？', seen = []; let status = 200;
    await page.route('https://mock.test/**', (r) => { if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: H }); seen.push(r.request().postData()); return status === 200 ? r.fulfill({ status, headers: { ...H, 'content-type': 'text/event-stream' }, body: `data: ${JSON.stringify({ choices: [{ delta: { content: say } }] })}\n\ndata: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n` }) : r.fulfill({ status, headers: H, body: '壞了' }); });
    await page.evaluate(async () => { const P = await import('/chizu/ai/providers.mjs'), { secrets } = await import('/chizu/core/secrets.mjs'), { settings } = await import('/chizu/core/settings.mjs'); await secrets.set('假金鑰', 'sk-test-1234567890abcdef', { hosts: ['mock.test'] }); P.saveProvider({ id: 'oa', type: 'openai', name: '假的服務', base: 'https://mock.test/v1', model: 'm1', secret: '假金鑰', tools: true }); settings.set('ai.default', 'oa'); });
    const dig = page.getByRole('button', { name: '追問我' }), more = page.locator('.th-more'); await go('#/thinking'); await page.getByPlaceholder('在想什麼事？').fill('要不要換工作'); await page.getByRole('button', { name: /^五個為什麼/ }).click();
    await page.locator('#app textarea').fill('團隊很好，但是薪水停了兩年'); await dig.click(); await page.getByRole('heading', { name: say }).waitFor(); assert.equal(seen.length, 1); assert.match(seen[0], /薪水停了兩年/);
    status = 500; await more.last().locator('textarea').fill('怕離開以後找不到這樣的團隊'); await dig.click(); await more.nth(1).waitFor({ timeout: 20000 }); assert.notEqual(await more.nth(1).locator('h2').innerText(), say);
    const n = seen.length; status = 200; await page.evaluate(async () => (await import('/chizu/core/settings.mjs')).settings.set('ai.kinds', { thought: false })); await more.last().locator('textarea').fill('先問問看別的組'); await dig.click(); await more.nth(2).waitFor(); assert.equal(seen.length, n);
    await page.evaluate(async () => { const { settings } = await import('/chizu/core/settings.mjs'); for (const k of ['ai.default', 'ai.providers', 'ai.kinds']) settings.set(k, undefined); }); page.errors.length = 0;   // 上面故意讓模型回 500
  });

  await test('過程中沒有程式錯誤', () => assert.deepEqual(page.errors, []));
});
