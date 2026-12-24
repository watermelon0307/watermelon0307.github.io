// 萬能物件（瀏覽器）：建立、連起來、兩邊都看得到、自訂種類、合併、刪掉復原。
import test from 'node:test';
import assert from 'node:assert/strict';
import { overflow, withBrowser } from './browser.mjs';

const go = async (page, h, wait = 400) => { await page.evaluate((x) => import('/chizu/core/router.mjs').then((m) => m.go(x)), h); await page.waitForTimeout(wait); };
const run = (page, fn, arg) => page.evaluate(`(async (arg) => { const { store } = await import('/chizu/core/store.mjs'), { runTool } = await import('/chizu/core/registry.mjs'); return (${fn})(store, runTool, arg); })(${JSON.stringify(arg ?? null)})`);
const field = (page, name) => page.getByRole('group', { name, exact: true }), main = (page) => page.locator('.cz-sheet .is-primary').last(), sheet = (page, name, ...args) => page.evaluate(`import('/chizu/modules/objects/${name.split('.')[0]}.mjs').then((m) => { m.${name.split('.')[1]}(${args.map((a) => JSON.stringify(a)).join(',')}); })`);

const SCENES = {
  '建一本書，連到送書的人：兩邊都看得到，關係各有叫法': async (open) => {
    const page = await open({ size: 'phone', path: '/chizu/#/objects' }); await page.waitForSelector('.cz-page'); const an = await run(page, '(s) => s.create("person", { title: "小安" }).id'); await sheet(page, 'sheets.openNew', 'book'); await field(page, '名稱').locator('input').first().fill('動畫師生存手冊'); await main(page).click(); await page.waitForFunction(() => !document.querySelector('.cz-sheet')); const book = await run(page, '(s) => s.all("record").find((r) => r.title === "動畫師生存手冊")?.id'); assert.ok(book);
    const see = await page.evaluate(async () => { const { tools, moreReady } = await import('/chizu/core/registry.mjs'); await moreReady(); const t = tools.get('link_objects'); return [await t.preview({ a: '動畫師生存手冊', b: '小安', relation: '送的人' }), await t.preview({ a: '動畫師生存手冊', b: '沒有這個人' }).catch((e) => e.message)]; }); assert.match(see[0], /會把「動畫師生存手冊」和「小安」連起來：小安是動畫師生存手冊的送的人/); assert.match(see[1], /找不到「沒有這個人」/); assert.equal(await run(page, '(s, t, id) => (s.peek(id).links || []).length', book), 0, '看預覽時還沒有連');
    await run(page, '(s, t) => t("link_objects", { a: "動畫師生存手冊", b: "小安", relation: "送的人" })'); await go(page, '#/objects/' + book); assert.match(await page.locator('.ob-r').innerText(), /小安/); await go(page, '#/contacts/' + an); assert.match(await page.locator('.ct-main').innerText(), /動畫師生存手冊/); assert.match(await page.locator('.ct-main').innerText(), /送的東西|送的/); assert.deepEqual(await overflow(page), []); assert.deepEqual(page.errors, []);
  },
  '書放在收藏館的書架，電子書和舊資料也列得到；作品含創作工坊的；物品放進收納盒': async (open) => {
    const page = await open({ size: 'phone', path: '/chizu/#/objects' }); await page.waitForSelector('html[data-ready]', { state: 'attached' });
    const got = await page.evaluate(async () => {
      const { store } = await import('/chizu/core/store.mjs'), { setOn } = await import('/chizu/core/registry.mjs'), T = await import('/chizu/modules/objects/types.mjs'), out = {}, sys = (o) => { const c = store.peek(o.collectionId); return c && [c.system, c.part || c.otype]; };
      const old = T.createObject({ type: 'book', title: '以前加的書', props: { author: '老朋友' } }); out.old = sys(old);            // 沒先等 ready：放在萬物自己的
      await T.ready('book'); const b = T.createObject({ type: 'book', title: '小王子', props: { 作者: '安東尼', stars: 4 }, note: '朋友推薦', cover: 'blob_x' }); out.book = [sys(b), b.props.creator, b.props.state, b.props.score, b.props.review, b.props.photo[0].blobId, T.openOf(b)];
      const e = store.create('book', { title: '電子書', format: 'epub' }), w = store.create('project', { title: '晚潮郵局', work: { type: 'game' } }), p = store.create('project', { title: '普通專案' });
      const mine = T.createObject({ type: 'work', title: '水彩習作', props: { medium: '繪畫' } }); out.work = [T.typeKey(w), T.openOf(w), T.typeKey(p), sys(mine), mine.props.medium];
      await T.ready('item'); const t = T.createObject({ type: 'item', title: '捲尺', props: { 收在哪: '書房的抽屜', warranty: '2028-01-01' } }); out.item = [sys(t), t.props.where, t.props.until, !!t.props.placeId, T.openOf(t)];
      const names = (k) => T.itemsOf(T.typeInfo(k)).map((o) => o.title).sort(); out.list = [names('book'), names('work'), names('item')]; out.from = T.originsOf(T.typeInfo('book')).map((s) => s.name); out.key = [b, e, old, t].map(T.typeKey);
      setOn('collection', false); setOn('things', false); await T.ready('item'); const z = T.createObject({ type: 'item', title: '雨傘' }); out.off = [sys(z), names('book'), T.typeKey(z)]; setOn('collection', true); setOn('things', true);
      const n = store.all('record').length; store.undo(); out.undo = store.all('record').length < n; return out;
    });
    assert.deepEqual(got.old, ['objects', 'book']); assert.deepEqual(got.book.slice(0, 6), [['collection', 'book'], '安東尼', 'want', 80, '朋友推薦', 'blob_x']); assert.match(got.book[6], /^#\/collection\/book\//);
    assert.deepEqual([got.work[0], got.work[2], got.work[3], got.work[4]], ['work', 'project', ['objects', 'work'], 'art']); assert.match(got.work[1], /^#\/creator\/w\//); assert.deepEqual(got.item.slice(0, 4), [['things', 'thing'], '書房 › 抽屜', '2028-01-01', true]); assert.match(got.item[4], /^#\/things\//);
    assert.deepEqual(got.list, [['以前加的書', '小王子', '電子書'], ['晚潮郵局', '水彩習作'], ['捲尺']]); assert.deepEqual(got.from, ['收藏館', '閱讀', '加在這裡的']); assert.deepEqual(got.key, ['book', 'book', 'book', 'item']); assert.deepEqual(got.off, [['objects', 'item'], ['以前加的書', '電子書'], 'item']); assert.equal(got.undo, true);
    await go(page, '#/objects/type/book', 700); await page.locator('.ob-from').getByRole('tab', { name: '閱讀 1' }).click(); await page.locator('.cz-page').getByText('電子書').first().waitFor(); await go(page, '#/objects/type/work', 500); await page.locator('.cz-page').getByText('晚潮郵局').first().waitFor(); assert.deepEqual(await overflow(page), []); assert.deepEqual(page.errors, []);
  },
  '自訂「遊戲角色」：建種類、加一個、有自己的頁面；丟掉可以復原': async (open) => {
    const page = await open({ size: 'desktop', path: '/chizu/#/objects' }); await page.waitForSelector('.cz-page'); await sheet(page, 'sheets.openType'); await field(page, '名稱').locator('input').first().fill('遊戲角色'); await main(page).click(); await page.waitForFunction(() => !document.querySelector('.cz-sheet')); const type = await run(page, '(s) => s.all("collection").find((c) => c.title === "遊戲角色")?.id'); assert.ok(type); const id = await page.evaluate(async (t) => (await import('/chizu/modules/objects/types.mjs')).createObject({ type: t, title: '芝士騎士' }).id, type);
    await go(page, '#/objects/type/' + type); await page.locator('.cz-page').getByText('芝士騎士').first().waitFor(); await go(page, '#/objects/' + id); await page.locator('.ob-one').getByText('芝士騎士').first().waitFor(); await page.getByRole('button', { name: '更多', exact: true }).first().click(); await page.locator('.cz-over').getByText(/垃圾桶|刪除/).first().click(); await page.waitForTimeout(400); assert.ok(await run(page, '(s, t, id) => s.peek(id).deletedAt', id)); await page.getByRole('button', { name: '復原', exact: true }).last().click(); await page.waitForTimeout(300); assert.equal(await run(page, '(s, t, id) => !!s.peek(id).deletedAt', id), false); assert.deepEqual(page.errors, []);
  },
  '合併同一個人：資料合在一起，連結改指過去，一次復原全部回來': async (open) => {
    const page = await open({ size: 'phone', path: '/chizu/#/today' }); await page.waitForSelector('.sh-pane'); const ids = await run(page, '(s) => { const a = s.create("person", { title: "林小安", phones: [{ label: "手機", value: "0912345678" }] }), b = s.create("person", { title: "小安", emails: [{ label: "公司", value: "an@cheese.example" }] }), n = s.create("note", { title: "會議", links: [{ to: b.id, rel: "相關" }] }); return { a: a.id, b: b.id, n: n.id }; }');
    await sheet(page, 'merge-page.openMerge', ids.a, ids.b); await main(page).click(); await page.waitForFunction(() => !document.querySelector('.cz-sheet')); const now = await run(page, '(s, t, i) => ({ n: s.all("person").length, mail: s.all("person")[0].emails?.[0]?.value, to: s.peek(i.n).links[0].to === s.all("person")[0].id })', ids); assert.deepEqual(now, { n: 1, mail: 'an@cheese.example', to: true }); await run(page, '(s) => s.undo()'); assert.equal(await run(page, '(s) => s.all("person").length'), 2); assert.equal(await run(page, '(s, t, i) => s.peek(i.n).links[0].to === i.b', ids), true); assert.deepEqual(page.errors, []);
  }
};
test('萬能物件頁', { timeout: 240000, concurrency: 3 }, (t) => withBrowser(({ open }) => Promise.all(Object.entries(SCENES).map(([name, fn]) => t.test(name, () => fn(open))))));
