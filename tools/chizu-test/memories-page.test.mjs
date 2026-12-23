// 回憶館在瀏覽器裡：膠囊真的看不到內容、到了才開、寫下回憶、往年的今天、一年的整理
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

let page, finish; const closed = new Promise((ok) => { finish = ok; });
before(async () => { await new Promise((ready, no) => withBrowser(async (b) => { page = await b.open({ size: 'phone', path: '/chizu/#/memories' }); await page.evaluate(async () => { const { tools } = await import('/chizu/core/registry.mjs'); for (let i = 0; i < 100 && !tools.has('create_capsule'); i++) await new Promise((r) => setTimeout(r, 100)); }); ready(); await closed; }).catch(no)); });
after(() => finish());
const go = async (h) => { await page.evaluate((x) => import('/chizu/core/router.mjs').then((m) => m.go(x)), h); await page.waitForTimeout(700); }, body = () => page.locator('.cz-pb').last().innerText(), run = (n, args) => page.evaluate(([n, a]) => import('/chizu/core/registry.mjs').then((m) => m.runTool(n, a, { source: 'user' })), [n, args]), day = (n) => page.evaluate((n) => import('/chizu/core/time.mjs').then((m) => m.addDays(m.today(), n)), n);
const make = (d) => page.evaluate((d) => import('/chizu/modules/memories/data.mjs').then((m) => m.makeCapsule(d, d.past ? { sample: true } : undefined)).then((c) => c.id), d), open = (id, pass) => page.evaluate(([id, pass]) => Promise.all([import('/chizu/modules/memories/data.mjs'), import('/chizu/core/store.mjs')]).then(([m, s]) => m.openCapsule(s.store.get(id), pass)).then((x) => ({ text: x.text }), (e) => ({ error: e.message })), [id, pass]);
/** 把存在這台裝置裡的東西全部攤開找一句話 */
const leaked = (word) => page.evaluate(async (word) => { const hit = []; for (const { name } of await indexedDB.databases()) { const db = await new Promise((ok, no) => { const r = indexedDB.open(name); r.onsuccess = () => ok(r.result); r.onerror = no; }); for (const s of db.objectStoreNames) { const rows = await new Promise((ok) => { const r = db.transaction(s).objectStore(s).getAll(); r.onsuccess = () => ok(r.result); }); for (const x of rows) { let t = JSON.stringify(x) || ''; for (const v of [x, ...Object.values(x || {})]) if (v instanceof Blob) t += await v.text(); if (t.includes(word)) hit.push(`${name}/${s}`); } } db.close(); } for (let i = 0; i < localStorage.length; i++) if (localStorage.getItem(localStorage.key(i)).includes(word)) hit.push(localStorage.key(i)); return hit; }, word);

test('膠囊封起來之後，內容在這台裝置裡到處都找不到，時間沒到打不開', async () => {
  const r = await run('create_capsule', { title: '給明年的我', text: '祕密句子ＸＹＺ：記得去看海', open_date: await day(400) }), id = r.ids[0]; await page.waitForTimeout(1200); assert.deepEqual(await leaked('祕密句子'), []); assert.match((await open(id)).error, /還沒到/);
  await go('#/memories/capsule/' + id); const t = await body(); assert.ok(!t.includes('祕密句子')); assert.match(t, /400/); assert.deepEqual(await overflow(page), []);
  assert.match((await page.evaluate((d) => import('/chizu/modules/memories/data.mjs').then((m) => m.makeCapsule({ text: 'x', date: d })).then(() => '', (e) => e.message), await day(0))), /明天以後/);
});
test('日子到了就能打開；設了通關密語，密語不對打不開；打開後可以存成回憶', async () => {
  const id = await make({ title: '三年前的信', text: '你好嗎', date: await day(-1), pass: '起司', past: true }); assert.match((await open(id, '牛奶')).error, /密語/); assert.equal((await open(id, '起司')).text, '你好嗎');
  const m = await page.evaluate(async (id) => { const d = await import('/chizu/modules/memories/data.mjs'), { store } = await import('/chizu/core/store.mjs'), c = store.get(id), x = await d.openCapsule(c, '起司'), k = await d.keepOpened(c, x); return { state: store.get(id).state, title: k.title, note: k.note }; }, id); assert.deepEqual(m, { state: 'opened', title: '三年前的信', note: '你好嗎' });
});
test('說一句話就記下回憶；大事放上人生地圖', async () => {
  await run('add_memory', { title: '搬進現在的家', date: '2024-10-02', life: true }); await go('#/memories/map'); assert.match(await body(), /搬進現在的家/); assert.deepEqual(await overflow(page), []);
  const got = await page.evaluate(async () => { const { tools } = await import('/chizu/core/registry.mjs'), m = (n, t) => tools.get(n).match(t, {}); return [await m('look_back', '去年今天'), await m('create_capsule', '封一個時光膠囊一年後打開：要記得現在很開心'), await m('add_memory', '記下回憶：第一次自己開車去花蓮'), await m('add_memory', '明天早上九點開會'), await m('create_capsule', '買膠囊咖啡')]; }); assert.ok(got[0] && got[2]); assert.equal(got[1].args.text, '要記得現在很開心'); assert.match(got[1].args.open_date, /^\d{4}-\d\d-\d\d$/); assert.deepEqual(got.slice(3), [null, null]);
});
test('往年的今天有照片就看得到，點進去是一本翻得動的書', async () => {
  const date = await page.evaluate(async () => { const { bringIn } = await import('/chizu/modules/album/bring.mjs'), { today } = await import('/chizu/core/time.mjs'), d = +today().slice(0, 4) - 1 + today().slice(4), files = []; for (const [i, c] of ['#3a7bd0', '#c02a2a', '#2f8a45', '#e0a030'].entries()) { const v = document.createElement('canvas'); v.width = 300; v.height = 200; const g = v.getContext('2d'); g.fillStyle = c; g.fillRect(0, 0, 300, 200); g.fillStyle = '#fff'; g.fillRect(20 + i * 40, 30, 30, 90); files.push(new File([await new Promise((ok) => v.toBlob(ok, 'image/jpeg'))], `${i}.jpg`, { type: 'image/jpeg' })); } const r = await bringIn(files, { takenAt: `${d}T10:00:00+08:00` }), { store } = await import('/chizu/core/store.mjs'); for (const [i, id] of r.ids.entries()) store.update(id, { takenAt: `${d}T1${i}:00:00+08:00` }); return d; });
  await go('#/memories'); assert.match(await body(), /去年的今天/); await go('#/memories/day/' + date); await page.waitForFunction(() => document.querySelectorAll('.mem-bk img, .mem-book img').length > 0 || document.querySelectorAll('[class*="mem-"] .al-th img').length > 0); assert.deepEqual(await overflow(page), []);
});
test('一年的整理做得出來，也畫得成一張圖', async () => {
  const r = await page.evaluate(async () => { const m = await import('/chizu/modules/memories/report.mjs'), { yearReport } = await import('/chizu/modules/memories/year.mjs'), { today } = await import('/chizu/core/time.mjs'), y = +today().slice(0, 4) - 1, rep = yearReport(await m.rawYear(), y), c = await m.drawYear(rep); return { photos: rep.life.find((x) => x.unit === '張照片')?.raw, w: c.width, h: c.height }; }); assert.equal(r.photos, 4); assert.ok(r.w >= 900 && r.h > r.w, JSON.stringify(r)); await go('#/memories/report'); assert.deepEqual(await overflow(page), []);
});
test('自己動手：寫一封給三年後的信、寫一段回憶', async () => {
  const n = () => page.evaluate(() => import('/chizu/core/store.mjs').then((m) => [m.store.all('capsule').length, m.store.all('memory').length])), [a, b] = await n(); await go('#/memories/capsule/new'); await page.getByLabel('內容').fill('寫給三年後'); await page.getByRole('button', { name: '三年後' }).click(); await page.getByRole('button', { name: '封起來' }).click();
  await page.waitForFunction((a) => import('/chizu/core/store.mjs').then((m) => m.store.all('capsule').length > a), a); await page.waitForTimeout(900); assert.ok(!(await body()).includes('寫給三年後'), '封好之後看不到內容');
  await go('#/memories'); await page.getByRole('button', { name: '寫一段' }).click(); await page.locator('.cz-sheet input').first().fill('第一次自己做蛋糕'); await page.getByRole('button', { name: '記下來' }).click(); await page.waitForFunction((b) => import('/chizu/core/store.mjs').then((m) => m.store.all('memory').length > b), b); await page.waitForTimeout(900); assert.match(await page.locator('body').innerText(), /第一次自己做蛋糕/);
});
test('整段操作沒有丟出錯誤', () => assert.deepEqual(page.errors, []));
