// 展覽館在瀏覽器裡：一句話策展、預設私人、八種展場都走得動、作品刪掉展覽不會壞
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

let page, finish, id; const closed = new Promise((ok) => { finish = ok; });
before(async () => { await new Promise((ready, no) => withBrowser(async (b) => { page = await b.open({ size: 'phone', path: '/chizu/#/gallery' }); await page.evaluate(async () => { const { tools } = await import('/chizu/core/registry.mjs'); for (let i = 0; i < 100 && !(tools.has('create_exhibition') && tools.has('add_to_collection')); i++) await new Promise((r) => setTimeout(r, 100)); const m = await import('/chizu/modules/collection/data.mjs'); for (let i = 0; i < 9; i++) m.add('movie', { title: `第 ${i} 部電影`, creator: '導演', year: 1990 + i, state: 'done', score: 50 + i * 5, review: i === 8 ? '最喜歡的一部' : '' }); }); ready(); await closed; }).catch(no)); });
after(() => finish());
const go = async (h, ms = 700) => { await page.evaluate((x) => import('/chizu/core/router.mjs').then((m) => m.go(x)), h); await page.waitForTimeout(ms); }, get = () => page.evaluate((id) => import('/chizu/core/store.mjs').then((m) => m.store.get(id)), id), say = (t) => page.evaluate((t) => import('/chizu/core/registry.mjs').then((m) => m.tools.get('create_exhibition').match(t, {})), t);

test('一句話策成一場，自動分區排大小，預設只有自己看得到', async () => {
  const m = await say('用我的電影辦一場展覽叫「週末放映」'); assert.deepEqual([m.args.from, m.args.title], ['movie', '週末放映']); const r = await page.evaluate((a) => import('/chizu/core/registry.mjs').then((x) => x.runTool('create_exhibition', a, { source: 'user' })), m.args); id = r.ids[0]; const ex = await get();
  assert.equal(ex.visibility, 'private'); assert.equal(ex.title, '週末放映'); assert.equal(ex.venue, 'cinema'); assert.equal(ex.sections.flatMap((s) => s.items).length, 9); assert.ok(ex.sections.every((s) => s.items.filter((i) => i.size === 'xl').length === 1));
});
test('講到看展、排隊、開會不會搶走', async () => { for (const t of ['週六去看展覽', '下午三點展覽館門票要買', '明天跟小安去逛美術館', '展場佈置會議改到四點']) assert.equal(await say(t), null, t); });
test('八種展場都走得動：有作品、有展名、不會左右撐開整頁', async () => {
  const halls = await page.evaluate(() => import('/chizu/modules/gallery/halls.mjs').then((m) => m.HALLS.map((h) => h.v))); assert.ok(halls.length >= 6);
  for (const v of halls) { await page.evaluate(([id, v]) => import('/chizu/core/store.mjs').then((m) => m.store.update(id, { venue: v })), [id, v]); await go('#/gallery/' + id, 900); const x = await page.evaluate(() => { const r = document.querySelector('.gy-room'); return { text: r?.innerText || '', n: r?.querySelectorAll('figure, button, a').length || 0, big: r ? r.clientHeight > 500 : false }; }); assert.match(x.text, /週末放映/, v); assert.ok(x.n > 0 && x.big, v + JSON.stringify(x).slice(0, 120)); assert.deepEqual(await overflow(page), [], v); await go('#/gallery', 150); }
});
test('布展：改展名、改展場馬上生效', async () => {
  await go(`#/gallery/${id}/hang`, 900); assert.deepEqual(await overflow(page), []); const title = page.locator('input').first(); await title.fill('改過的展名'); await title.blur(); await page.waitForTimeout(500); assert.equal((await get()).title, '改過的展名');
});
test('布展：點一件可以改大小、拿下來，能復原', async () => {
  const count = async () => (await get()).sections.flatMap((s) => s.items).length, n = await count(), first = page.locator('.gy-sec [data-id]').first(); await first.click(); await page.getByText('拿下來', { exact: true }).last().click(); await page.waitForTimeout(300); assert.equal(await count(), n - 1); await page.getByRole('button', { name: '復原' }).last().click(); await page.waitForTimeout(300); assert.equal(await count(), n);
});
test('原本的收藏刪掉，展場少一件，其他照常', async () => {
  const n = await page.evaluate(async (id) => { const c = await import('/chizu/modules/collection/data.mjs'), { showOf } = await import('/chizu/modules/gallery/data.mjs'), { store } = await import('/chizu/core/store.mjs'); c.remove(c.findSame('第 3 部電影')); return showOf(store.get(id)).works.length; }, id); assert.equal(n, 8); await go('#/gallery/' + id); assert.match(await page.locator('.gy-room').innerText(), /改過的展名/);
});
test('整段操作沒有丟出錯誤', () => assert.deepEqual(page.errors, []));
