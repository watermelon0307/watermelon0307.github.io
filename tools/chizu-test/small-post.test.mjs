// 郵局：封起來就真的看不到，到了那天才拆得開；寄給朋友的檔案自己就能開；時間膠囊會把圖一起帶回來
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

await withBrowser(async ({ open }) => {
  const page = await open({ size: 'phone', path: '/chizu/#/post' }); await page.waitForFunction(() => 'ready' in document.documentElement.dataset, null, { timeout: 30000 }); page.setDefaultTimeout(9000);
  const run = (fn, arg) => page.evaluate(`(async () => { const [L, G, S, T, { store }, { blobs }, { newBlock }] = await Promise.all(['modules/post/letters.mjs', 'modules/post/gift.mjs', 'modules/post/seal.mjs', 'core/time.mjs', 'core/store.mjs', 'core/blobs.mjs', 'fmt/blocks.mjs'].map((p) => import('/chizu/' + p))); const photo = async () => { const c = Object.assign(document.createElement('canvas'), { width: 40, height: 30 }); c.getContext('2d').fillRect(0, 0, 20, 20); return blobs.put(await new Promise((r) => c.toBlob(r)), { name: 'a.png' }); }; try { return await (${fn})({ L, G, S, T, store, blobs, newBlock, photo }, ${JSON.stringify(arg ?? null)}); } catch (e) { return { error: e.message, code: e.code }; } })()`), go = (h) => page.evaluate((x) => import('/chizu/core/router.mjs').then((m) => m.go(x)), h);

  await test('寄出去以後，裝置裡找不到信的內容；日子還沒到，用程式也打不開', async () => {
    const id = await run(async ({ L, T, store }) => { const l = store.create('letter', { body: '記得吃早餐，祕密是藍色的' }); await L.send(l.id, { date: T.addDays(T.today(), 30) }); return l.id; });
    assert.ok(!(await run(({ store }, id) => JSON.stringify(store.peek(id)), id)).includes('藍色')); assert.deepEqual(await run(({ L, store }, id) => L.peekInside(store.peek(id)), id), { error: '還沒到打開的日子', code: 'early' });
    assert.match((await run(({ L, store }, id) => { const l = store.peek(id); return L.peekInside({ ...l, openAt: '2020-01-01T00:00:00.000+08:00' }); }, id)).error, /改過/); await go('#/post/' + id); await page.getByText(/30/).first().waitFor(); assert.equal(await page.getByRole('button', { name: '拆開', exact: true }).count(), 0);
  });

  await test('到了那天，按拆開就看得到；拆開後可以存成筆記', async () => {
    const id = await run(async ({ S, T, store }) => { const openAt = T.toISO(T.at(T.addDays(T.today(), -1))), l = store.create('letter', { state: 'sent', sentAt: '2026-01-02T09:00:00.000+08:00', openAt }); store.update(l.id, { sealed: await S.seal({ body: '一年後的我，你好\n\n窗邊的薄荷還在嗎', photos: [], note: null }, { id: l.id, openAt, pass: '' }) }); return l.id; });
    await go('#/post/' + id); await page.getByRole('button', { name: '拆開', exact: true }).click(); await page.getByText('窗邊的薄荷還在嗎').waitFor(); const n = await run(({ L, store }, id) => { const n = L.toNote(store.peek(id)); return { t: n.title, b: n.blocks.map((x) => x.content), link: n.links[0].to === id }; }, id); assert.deepEqual(n, { t: '2026年1月2日寫的信', b: ['一年後的我，你好', '窗邊的薄荷還在嗎'], link: true });
  });

  const gift = await run(async ({ L, G, T, store, photo }) => { const l = store.create('letter', { to: 'friend', toName: '小安<b>', fromName: '阿起', body: '生日快樂，禮物在書架後面', photos: [await photo()] }), { letter } = await L.send(l.id, { date: T.addDays(T.today(), 10), pass: '珍珠' }); return { html: G.letterFile(letter), openAt: letter.openAt }; });
  await test('寄給朋友的檔案：打開只看得到倒數，到期後要說對密語', async () => {
    assert.ok(!gift.html.includes('書架')); assert.ok(!gift.html.includes('珍珠')); assert.ok(!gift.html.includes('小安<b>')); const web = await page.context().newPage(), bad = []; web.on('pageerror', (e) => bad.push(e.message)); await web.route('https://gift.example/**', (r) => r.fulfill({ contentType: 'text/html', body: gift.html }));
    await web.clock.setFixedTime(new Date(Date.parse(gift.openAt) - 3 * 864e5)); await web.goto('https://gift.example/a.html'); assert.equal(await web.locator('#o').isVisible(), false); assert.match(await web.innerText('#n'), /3/);
    await web.clock.setFixedTime(new Date(Date.parse(gift.openAt) + 60000)); await web.reload(); await web.locator('#p').fill('奶茶'); await web.locator('#o button').click(); await web.getByText('通關密語不對').waitFor(); await web.locator('#p').fill('珍珠'); await web.locator('#o button').click(); await web.getByText('禮物在書架後面').waitFor(); await web.waitForFunction(() => document.querySelector('article img')?.naturalWidth === 40); assert.deepEqual(bad, []); await web.close();
  });
  await test('朋友寄來的檔案可以放進信箱；重複的、看不懂的會說清楚', async () => {
    const id = await run(({ L, store }, html) => L.receive(html).id, gift.html), l = await run(({ store }, id) => { const l = store.peek(id); return { state: l.state, from: l.from, to: l.to }; }, id); assert.deepEqual(l, { state: 'sent', from: '阿起', to: 'self' }); assert.match((await run(({ L }, html) => L.receive(html), gift.html)).error, /已經在信箱/); assert.match((await run(({ L }) => L.receive('<p>hi</p>'))).error, /不是芝芝的信檔/); assert.match((await run(({ L }) => L.receive('<script type="application/json" id="chizu-letter">{"id":"x"}</script>'))).error, /不完整/);
    assert.match((await run(({ L, S, store }, id) => { const l = store.peek(id); return S.unseal(l.sealed, { id: l.sealId, openAt: l.openAt, pass: '珍珠' }, Date.parse(l.openAt) + 1); }, id)).body, /書架/);
  });
  await test('時間膠囊：筆記封進去、原本的收進垃圾桶，拆開時文字和圖都回來', async () => {
    const r = await run(async ({ L, S, T, store, blobs, newBlock, photo }) => {
      const pic = await photo(), n = store.create('note', { title: '十年後再看', tags: ['夢'], blocks: [{ ...newBlock('paragraph'), content: '想去看極光' }, { ...newBlock('image'), blobId: pic }] }), c = L.capsuleFrom(n); await L.send(c.id, { date: T.addDays(T.today(), 5), hideNote: true }); const gone = !!store.peek(n.id)?.deletedAt, l = store.peek(c.id), hidden = !JSON.stringify(l).includes('極光'); await blobs.remove([pic]);
      const inside = await S.unseal(l.sealed, { id: l.id, openAt: l.openAt, pass: '' }, Date.parse(l.openAt) + 1); await L.open(c.id, '', inside); const back = L.toNote(store.peek(c.id)), img = back.blocks.find((b) => b.type === 'image').blobId; return { gone, hidden, title: back.title, text: back.blocks[0].content, fresh: img !== pic, there: !!(await blobs.get(img)) };
    }); assert.deepEqual(r, { gone: true, hidden: true, title: '十年後再看', text: '想去看極光', fresh: true, there: true });
  });
  await test('信裡用了相冊的照片：寄出後相冊那張還在，只有這封信自己的原始檔會清掉；還能反悔時一張都不清', async () => {
    const r = await run(async ({ L, T, store, blobs, photo }) => {
      const shared = await photo(), own = await photo(), m = store.create('media', { mediaType: 'image', title: '海邊', blobId: shared }), l = store.create('letter', { body: '這張照片給以後的我', photos: [shared, own] }), has = async (id) => !!(await blobs.get(id));
      const { settle } = await L.send(l.id, { date: T.addDays(T.today(), 30) }); await L.tidy(); const held = [await has(shared), await has(own)]; settle(); await L.tidy();
      return { held, album: await has(shared), points: store.peek(m.id).blobId === shared, own: await has(own), rest: store.peek(l.id).rest };
    }); assert.deepEqual(r, { held: [true, true], album: true, points: true, own: false, rest: [] });
  });
  await test('寄出 → 拿回來改 → 很快再寄一次：第一次留下的計時器到了，不會把第二次的照片清掉', async () => {
    const r = await run(async ({ L, T, store, blobs, photo }) => {
      const own = await photo(), l = store.create('letter', { state: 'draft', to: 'self', body: '改一下日期再寄', photos: [own] }), has = async () => !!(await blobs.get(own));
      const first = await L.send(l.id, { date: T.addDays(T.today(), 30) }); first.back(); const second = await L.send(l.id, { date: T.addDays(T.today(), 31) });
      // 畫面上第一次寄出排的計時器（write.mjs）這時候才到：第二次的「拿回來改」還在，照片要留著
      first.settle(); await L.tidy(); const kept = await has(), rest = store.peek(l.id).rest.length; second.back(); const again = { state: store.peek(l.id).state, photos: store.peek(l.id).photos.length, file: await has() };
      // 第三次寄出、真的不反悔了：這時才清
      const third = await L.send(l.id, { date: T.addDays(T.today(), 32) }); second.settle(); await L.tidy(); const still = await has(); third.settle(); await L.tidy();
      return { kept, rest, again, still, gone: !(await has()) };
    }); assert.deepEqual(r, { kept: true, rest: 1, again: { state: 'draft', photos: 1, file: true }, still: true, gone: true });
  });
  await test('寄出後回到信箱，按「拿回來改」：信變回草稿，照片都還打得開', async () => {
    const made = await run(async ({ store, photo }) => { const shared = await photo(), own = await photo(); store.create('media', { mediaType: 'image', title: '山上', blobId: shared }); return { id: store.create('letter', { state: 'draft', to: 'self', body: '寄錯了要拿回來', paper: 'line', face: 'hand', stamp: 'moon', photos: [shared, own] }).id, photos: [shared, own] }; });
    await go('#/post/write/' + made.id); await page.getByRole('button', { name: '裝進信封' }).click(); await page.getByRole('button', { name: '蓋郵戳，寄出' }).click(); const back = page.getByRole('button', { name: '拿回來改' }); await back.waitFor(); await page.getByRole('heading', { name: '在路上' }).waitFor();
    // 信箱一打開就會清一次寄出的信；這裡再清一次並等它做完，確定不是剛好還沒清到
    assert.equal(await run(async ({ L, store }, id) => { await L.tidy(); return store.peek(id).state; }, made.id), 'sent'); await back.click(); await page.locator('.po-pics img').nth(1).waitFor();
    const r = await run(async ({ store, blobs }, m) => { const l = store.peek(m.id); return { state: l.state, photos: l.photos, files: await Promise.all(m.photos.map(async (id) => !!(await blobs.get(id)))) }; }, made); assert.deepEqual(r, { state: 'draft', photos: made.photos, files: [true, true] });
    await page.waitForFunction(() => [...document.querySelectorAll('.po-pics img')].length === 2 && [...document.querySelectorAll('.po-pics img')].every((i) => i.naturalWidth === 40));
  });
  await test('過程中沒有程式錯誤', () => assert.deepEqual(page.errors, []));
});
