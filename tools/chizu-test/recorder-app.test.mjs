// 錄音筆在瀏覽器裡：錄、標記、暫停、停、放、剪、切、合併、轉檔、變成筆記。麥克風用瀏覽器內建的假裝置。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

const args = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'];
await withBrowser(async ({ open }) => {
  const page = await open({ size: 'phone', path: '/chizu/#/recorder', permissions: ['microphone'] }); await page.waitForSelector('html[data-ready]', { timeout: 30000 }); await page.waitForSelector('.rec-key');
  const last = () => page.evaluate(async () => { const { recordings } = await import('/chizu/modules/recorder/data.mjs'); return structuredClone(recordings()[0]); }), all = () => page.evaluate(async () => (await import('/chizu/modules/recorder/data.mjs')).recordings().map((o) => o.title)), left = () => page.evaluate(async () => (await (await import('/chizu/core/db.mjs')).db.keys('kv')).filter((k) => String(k).startsWith('rec:'))), secs = (id) => page.evaluate(async (i) => { const { store } = await import('/chizu/core/store.mjs'), { blobs } = await import('/chizu/core/blobs.mjs'), { decode } = await import('/chizu/modules/media/engine/audio.mjs'); return (await decode({ blob: await blobs.blob(store.get(i).blobId) }, 16000)).duration; }, id);

  await test('按一下就錄：邊錄邊寫進資料庫，標記可以補字，暫停時時間不動', async () => {
    await page.click('.rec-key'); await page.waitForSelector('.rec-tape.is-on'); await page.waitForFunction(() => document.querySelector('.rec-time').textContent >= '0:02'); await page.click('.rec-side:last-child'); await page.fill('.rec-marks input', '這裡是重點');
    await page.waitForFunction(() => document.querySelector('.rec-time').textContent >= '0:05'); assert.ok((await left()).filter((k) => /:\d+$/.test(k)).length >= 1, '已經有聲音寫進去了');
    await page.click('.rec-side:first-child'); await page.waitForSelector('.is-held'); const a = await page.textContent('.rec-time'); await page.waitForTimeout(1300); assert.equal(await page.textContent('.rec-time'), a); await page.click('.rec-side:first-child'); await page.waitForSelector('.is-on'); await page.waitForTimeout(1200);
  });
  await test('錄音中到別的頁面，頂端還看得到；按回去接著錄；鎖定後要按住才解開', async () => {
    await page.evaluate(() => import('/chizu/core/router.mjs').then((m) => m.go('#/today'))); await page.waitForSelector('.rec-st'); assert.match(await page.textContent('.rec-st'), /錄音中/); await page.click('.rec-st'); await page.waitForSelector('.rec-tape');
    await page.click('button[aria-label=鎖定畫面]'); await page.waitForSelector('.rec-lock'); const b = await page.locator('.rec-unlock').boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2; await page.mouse.move(x, y); await page.mouse.down(); await page.waitForTimeout(200); await page.mouse.up(); assert.equal(await page.locator('.rec-lock').count(), 1, '點一下解不開'); await page.mouse.down(); await page.waitForSelector('.rec-lock', { state: 'detached' }); await page.mouse.up();
  });
  await test('停下來就存好一筆：長度對、標記在、暫存的小塊清掉了', async () => {
    await page.click('.rec-key'); await page.waitForSelector('.rec-one'); const o = await last(); assert.equal(o.from, 'recorder'); assert.equal(o.marks[0].text, '這裡是重點'); assert.ok(o.duration > 5 && o.duration < 14, String(o.duration)); assert.ok(o.peaks); assert.ok(Math.abs((await secs(o.id)) - o.duration) < 0.4, `檔案 ${await secs(o.id)} 秒，寫的是 ${o.duration} 秒`); assert.deepEqual(await left(), []); assert.match(o.title, /的錄音$/);
  });
  await test('播放、調速度、點波形跳過去', async () => {
    await page.click('.rec-play'); await page.waitForFunction(() => document.querySelector('.rec-times span').textContent >= '0:01'); assert.equal(await page.getAttribute('.rec-play', 'aria-label'), '暫停'); await page.click('.rec-play'); const b = await page.locator('.rec-peaks').boundingBox(); await page.mouse.click(b.x + b.width * 0.5, b.y + 40); const t = await page.textContent('.rec-times span'); assert.ok(t >= '0:02', t);
  });
  await test('剪頭尾：變短，原本的還在，還原得回來', async () => {
    const o = await last(); await page.click('button[aria-label=剪輯]'); await page.waitForSelector('.rec-knob'); const k = await page.locator('.rec-knob').nth(0).boundingBox(), w = await page.locator('.rec-peaks').boundingBox(); await page.mouse.move(k.x + 22, k.y + 60); await page.mouse.down(); await page.mouse.move(w.x + w.width * 0.4, k.y + 60, { steps: 4 }); await page.mouse.up();
    await page.click('.rec-foot .is-primary'); await page.waitForSelector('.rec-one'); const n = await last(); assert.ok(n.duration < o.duration * 0.72 && n.duration > o.duration * 0.5, `${o.duration} → ${n.duration}`); assert.equal(n.original.blobId, o.blobId); assert.ok(Math.abs((await secs(n.id)) - n.duration) < 0.4);
    await page.evaluate(async (id) => { const { store } = await import('/chizu/core/store.mjs'); (await import('/chizu/modules/recorder/edit.mjs')).restore(store.get(id)); }, n.id); assert.equal((await last()).blobId, o.blobId); assert.equal((await last()).marks.length, 1);
  });
  await test('變清楚、轉成 WAV 和壓縮格式：長度不變，讀得回來', async () => {
    const r = await page.evaluate(async () => { const E = await import('/chizu/modules/recorder/edit.mjs'), { recordings } = await import('/chizu/modules/recorder/data.mjs'), { formats } = await import('/chizu/modules/recorder/encode.mjs'), { decode } = await import('/chizu/modules/media/engine/audio.mjs'), o = recordings()[0], out = {}; const s = await E.sample(o, { noise: 0.75, level: true, seconds: 3 }); out.sample = [(await decode({ blob: s.before }, 16000)).duration, (await decode({ blob: s.after }, 16000)).duration]; for (const f of await formats()) { const file = await E.exportAs(o, f.id); out[f.id] = [(await decode({ blob: file }, 16000)).duration, file.name, file.size]; } await E.clean(o, { noise: 0.75, level: true }); out.after = recordings()[0].duration; out.was = o.duration; return out; });
    assert.ok(Math.abs(r.sample[0] - 3) < 0.1 && Math.abs(r.sample[1] - 3) < 0.1, String(r.sample)); for (const k of ['wav', 'opus', 'aac']) if (r[k]) { assert.ok(Math.abs(r[k][0] - r.was) < 0.4, `${k} ${r[k]} 原本 ${r.was}`); assert.ok(!/[/\\]/.test(r[k][1])); } assert.ok(Math.abs(r.after - r.was) < 0.4);
  });
  await test('切成兩段、再合併：長度加起來一樣，復原會一起回來', async () => {
    const r = await page.evaluate(async () => { const E = await import('/chizu/modules/recorder/edit.mjs'), { recordings } = await import('/chizu/modules/recorder/data.mjs'), { store } = await import('/chizu/core/store.mjs'), o = recordings()[0], [a, b] = await E.split(o, 3), tx = store.lastTx, n = recordings().length, j = await E.join([a, b], { title: '合起來' }); store.undoStep(tx); return { a: a.duration, b: b.duration, j: j.duration, was: o.duration, n, marks: j.marks.map((m) => m.text), back: recordings().some((x) => x.id === o.id) }; });
    assert.ok(Math.abs(r.a - 3) < 0.2, String(r.a)); assert.ok(Math.abs(r.a + r.b - r.was) < 0.5); assert.ok(Math.abs(r.j - r.was) < 0.6, `${r.j} ${r.was}`); assert.equal(r.n, 2); assert.ok(r.marks.includes('這裡是重點')); assert.ok(r.back);
  });
  await test('變成筆記：聲音、標記、逐字稿都在，時間點得到', async () => {
    const r = await page.evaluate(async () => { const { recordings, toNote } = await import('/chizu/modules/recorder/data.mjs'), { store } = await import('/chizu/core/store.mjs'), o = recordings()[0]; store.update(o.id, { transcript: [{ t: 1, end: 2, text: '先看進度。', who: '小安' }, { t: 3, end: 5, text: '週五再開會。' }] }); const n = await toNote(store.get(o.id)); return { type: n.type, blocks: n.blocks.map((b) => [b.type, b.content || b.text || '', b.blobId || '']), linked: store.get(o.id).noteId === n.id }; });
    assert.equal(r.type, 'voice'); assert.equal(r.blocks[0][0], 'audio'); assert.ok(r.blocks[0][2]); assert.ok(r.blocks.some((b) => /#t=1&b=/.test(b[1]) && /小安/.test(b[1])), JSON.stringify(r.blocks)); assert.ok(r.linked);
  });
  await test('分頁突然關掉：下次打開自動把沒存完的接回來', async () => {
    await page.evaluate(() => import('/chizu/core/router.mjs').then((m) => m.go('#/recorder'))); const n = (await all()).length; await page.waitForSelector('.rec-desk .rec-key'); await page.click('.rec-desk .rec-key'); await page.waitForSelector('.rec-tape.is-on'); await page.waitForFunction(() => document.querySelector('.rec-time').textContent >= '0:05'); const ctx = page.context(); await page.close({ runBeforeUnload: false });
    const two = await ctx.newPage(); two.setDefaultTimeout(20000); await two.goto(page.url().replace(/#.*/, '#/recorder')); await two.waitForSelector('html[data-ready]'); await two.waitForSelector('text=找回一段沒存完的錄音'); const got = await two.evaluate(async () => { const { recordings } = await import('/chizu/modules/recorder/data.mjs'), { db } = await import('/chizu/core/db.mjs'); return { n: recordings().length, d: recordings()[0].duration, left: (await db.keys('kv')).filter((k) => String(k).startsWith('rec:')).length }; }); assert.equal(got.n, n + 1); assert.ok(got.d >= 1.8 && got.d < 9, String(got.d)); assert.equal(got.left, 0); await two.close();
  });
  await test('沒有畫面錯誤，手機上不會左右捲動', async () => { const p = await open({ size: 'small', path: '/chizu/#/recorder' }); await p.waitForSelector('.rec-key'); assert.deepEqual(await overflow(p), []); assert.deepEqual(page.errors, []); assert.deepEqual(p.errors, []); });
}, { args });
