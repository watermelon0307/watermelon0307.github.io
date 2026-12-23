// 模板工坊：存成模板時不帶走個人資料、填好就能用、匯出再匯入一樣、別人的模板先看再收
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';
let page, stop, done;
before(async () => { await new Promise((ok, no) => { done = withBrowser(async ({ open }) => {
  page = await open({ size: 'phone', path: '/chizu/#/templates' }); await page.evaluate(async () => { const at = (p) => import('/chizu/' + p); window.T = { store: (await at('core/store.mjs')).store, reg: await at('core/registry.mjs'), all: await at('modules/templates/all.mjs'), kinds: (await at('modules/templates/kinds.mjs')).KINDS, per: await at('modules/templates/personal.mjs'), share: await at('modules/templates/share.mjs'), fmt: await at('modules/templates/format.mjs'), notes: await at('modules/notes/data.mjs'), go: (await at('core/router.mjs')).go }; await T.reg.moreReady(); });
  await new Promise((r) => { stop = r; ok(); });
}).catch(no); }); });
after(async () => { stop?.(); await done; });

test('現成的模板都看得到，每一種各拿一個真的用得起來', async () => {
  const r = await page.evaluate(async () => { const list = await T.all.builtins(), keys = new Set(list.map((t) => t.key)), out = {}; for (const type of new Set(list.map((t) => t.type))) { const t = list.find((x) => x.type === type); if (t.href && !t.use) { out[type] = 'href'; continue; } out[type] = await Promise.resolve(t.use({}, '')).then((x) => (x?.id && T.store.peek(x.id)) || x?.open || x?.stay ? 'ok' : JSON.stringify(x), (e) => '錯：' + e.message); } return { n: list.length, same: keys.size === list.length, blank: list.filter((t) => !t.title || !t.icon).map((t) => t.key), out }; });
  assert.ok(r.n > 60, `${r.n}`); assert.ok(r.same, '沒有重複'); assert.deepEqual(r.blank, []); assert.deepEqual(Object.entries(r.out).filter(([, v]) => !['ok', 'href'].includes(v)), []);
});
test('筆記存成模板：信箱、電話、人名變成要填的欄位；填好開一則新的，自己取的名字優先', async () => {
  const r = await page.evaluate(async () => {
    const n = await T.notes.createNote({ title: '林小華的會議', markdown: '聯絡 hua@example.org，電話 0987-654-321。\n\n- 林小華 帶資料' }), page = T.kinds.page, got = await page.read(n.id), body = await got.body(new Set(got.parts.filter((p) => p.on).map((p) => p.id))), found = T.per.findPersonal(body, ['林小華']), res = T.per.applyPersonal(body, found, {}, []);
    const o = T.store.create('template', { type: 'page', title: T.per.cleanName('林小華的會議', found), body: res.body, vars: res.vars, icon: 'notebook', tags: [] }), item = T.all.mineItem(o), values = Object.fromEntries(res.vars.map((v) => [v.id, `填${v.label}`])), a = await item.use(values, '週會'), made = T.store.peek(a.id); return { sorts: found.map((f) => f.sort), raw: JSON.stringify(o), made: JSON.stringify(made), title: made.title, name: o.title, id: o.id };
  });
  assert.deepEqual([...new Set(r.sorts)].sort(), ['mail', 'name', 'phone']); assert.doesNotMatch(r.raw, /hua@example|0987-654|林小華/); assert.equal(r.title, '週會'); assert.match(r.made, /填信箱/); assert.match(r.made, /填電話/); assert.equal(r.name, '會議');
});
test('匯出再匯入：內容一樣；不是模板的檔案有白話訊息', async () => {
  const r = await page.evaluate(async () => {
    const o = T.store.all('template')[0], real = URL.createObjectURL; let blob = null; URL.createObjectURL = (b) => { blob = b; return real.call(URL, b); }; HTMLAnchorElement.prototype.click = function () {}; const it = T.all.mineItem(o); await T.share.exportItems([{ ...it, ...(await it.get()) }]); URL.createObjectURL = real; const bytes = new Uint8Array(await blob.arrayBuffer()), text = new TextDecoder().decode(bytes);
    const read = async (name, b) => new Promise((ok) => { T.share.bring(new File([b], name)).catch((e) => ok({ bad: e.message })); setTimeout(() => ok({ dialog: [...document.querySelectorAll('[role=dialog]')].map((d) => d.innerText).join('|') }), 900); }), good = await read('a.chizu-template.json', bytes), bad = await read('b.json', '{"x":1}'), none = await read('c.json', 'not json'); return { hasOwn: text.includes(o.id), good: JSON.stringify(good).slice(0, 4000), bad, none, title: o.title };
  });
  assert.equal(r.hasOwn, false, '不帶自己的編號'); assert.match(r.good, /會議/); for (const k of ['bad', 'none']) assert.match(JSON.stringify(r[k]), /[\u4e00-\u9fff]/, k);
});
test('工具：找模板、用模板（筆記的參數也收）、把一則存成模板', async () => {
  const r = await page.evaluate(async () => { const run = (n, a) => T.reg.runTool(n, a, { source: 'user', confirm: async () => true }).then((x) => x, (e) => ({ bad: e.message })), found = await run('search_templates', { q: '會議' }), used = await run('use_template', { template: '會議紀錄', title: '十二月例會' }), n = await T.notes.createNote({ title: '每週採買', markdown: '- 牛奶\n- 蛋' }), saved = await run('save_template', { id: n.id }); return { found: JSON.stringify(found.data || found).slice(0, 600), used, made: used.ids?.[0] && T.store.peek(used.ids[0])?.title, saved }; });
  assert.match(r.found, /會議/); assert.equal(r.used.bad, undefined, r.used.bad); assert.equal(r.made, '十二月例會'); assert.equal(r.saved.bad, undefined, r.saved.bad);
});
test('逛模板：搜尋得到、沒有的會說、頁面沒有錯誤', async () => { await page.evaluate(() => T.go('#/templates')); const box = page.getByPlaceholder(/想做什麼/).first(); await box.waitFor(); await box.fill('讀書'); await page.waitForTimeout(500); assert.match(await page.locator('body').innerText(), /讀書/); await box.fill('嗚啦啦不存在'); await page.waitForTimeout(500); assert.match(await page.locator('body').innerText(), /沒有|找不到/); assert.deepEqual(page.errors.filter((e) => !/serviceWorker/.test(e)), []); });
