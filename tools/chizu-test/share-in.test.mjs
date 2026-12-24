// 從別的 App「分享」進來：東西在這台只有暫存那一份，要等真的存進資料庫才清掉。
// 以前是先清暫存才開始存：附件放不進去（空間不夠）、或存到一半分頁被系統收掉，整份就不見了，畫面也沒有說。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

// service worker 收到分享時就是這樣放的（sw.js 的 share()）：share/meta 一份說明，share/0、share/1… 是檔案
const give = (page, meta, files = []) => page.evaluate(async ([meta, files]) => {
  const c = await caches.open('chizu-share'), at = (p) => new URL('/chizu/share/' + p, location.href).href;
  for (const [i, f] of files.entries()) await c.put(at(i), new Response(new Blob([f.body], { type: f.type }), { headers: { 'content-type': f.type } }));
  await c.put(at('meta'), new Response(JSON.stringify({ title: '', text: '', url: '', ...meta, files: files.map((f) => ({ name: f.name, type: f.type })) })));
}, [meta, files]);
const left = (page) => page.evaluate(async () => ((await caches.has('chizu-share')) ? (await (await caches.open('chizu-share')).keys()).map((r) => new URL(r.url).pathname.split('/').pop()).sort() : []));
const inbox = (page) => page.evaluate(async () => { const { store } = await import('/chizu/core/store.mjs'); return store.all('inbox').map((o) => ({ text: o.content || o.title || '', files: (o.files || []).map((f) => f.name) })); });
// 重新整理之後資料庫裡真的有（不是只在記憶體裡）
const saved = (page) => page.evaluate(async () => { const { db } = await import('/chizu/core/db.mjs'); return { inbox: (await db.all('objects')).filter((o) => o.kind === 'inbox' && !o.deletedAt).length, blobs: (await db.keys('blobs')).length }; });
const toasts = (page) => page.evaluate(() => [...document.querySelectorAll('.cz-toast')].map((t) => t.innerText.replace(/\s+/g, ' ')).join('｜'));
const FILE = { name: '收據.txt', type: 'text/plain', body: '豆漿 25 元' };

await withBrowser(async ({ open }) => {
  const page = await open({ size: 'phone', path: '/chizu/DEV.md' });

  await test('平常：分享的文字與檔案進收件箱，存進資料庫之後才清暫存、才說放好了', async () => {
    await give(page, { title: '永和豆漿', url: 'https://example.com/a' }, [FILE]); await page.goto(new URL('/chizu/?share=1#/inbox', page.url()).href); await page.waitForSelector('.cz-toast >> text=已放進收件箱', { timeout: 30000 });
    const got = await inbox(page); assert.equal(got.length, 1); assert.match(got[0].text, /永和豆漿/); assert.deepEqual(got[0].files, ['收據.txt']); assert.deepEqual(await left(page), []); assert.deepEqual(await saved(page), { inbox: 1, blobs: 1 });
    assert.equal(await page.evaluate(() => location.search), '', '網址上的 ?share 拿掉了，重新整理不會再收一次');
    await page.reload(); await page.waitForSelector('html[data-ready]', { state: 'attached', timeout: 30000 }); await page.waitForTimeout(600); assert.equal((await inbox(page)).length, 1, '重新整理不會多一份');
  });

  await test('附件放不進去（空間不夠）：暫存留著、畫面說原因、不留半套；下次打開芝芝自己再收一次', async () => {
    const before = await saved(page); await give(page, { text: '旅行的照片' }, [FILE, { name: '第二張.txt', type: 'text/plain', body: '二' }]);
    const out = await page.evaluate(async () => {
      const { blobs } = await import('/chizu/core/blobs.mjs'), m = await import('/chizu/shell/intake.mjs'), real = blobs.put; let n = 0;
      blobs.put = async (...a) => { if (n++) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError'); return real.apply(blobs, a); };   // 第一個放得進去，第二個就滿了
      try { return await m.takeShare(); } finally { blobs.put = real; }
    }); assert.equal(out, false);
    assert.deepEqual(await left(page), ['0', '1', 'meta'], '暫存還在'); assert.match(await toasts(page), /分享的東西還沒收進來：這台裝置的空間不夠/); assert.deepEqual(await saved(page), before, '已經放進去的那一個附件也收回來，收件箱沒有多東西');
    await page.reload(); await page.waitForFunction(async () => !(await (await caches.open('chizu-share')).keys()).length, null, { timeout: 30000 });   // 這次網址上沒有 ?share：是開機時看到暫存還有東西才收的
    const got = await inbox(page); assert.equal(got.length, 2); assert.ok(got.some((o) => /旅行的照片/.test(o.text) && o.files.length === 2), JSON.stringify(got)); assert.deepEqual(await saved(page), { inbox: 2, blobs: before.blobs + 2 });
  });

  await test('收件還沒寫進資料庫：暫存先不清；寫進去了才清、才說放好了', async () => {
    await page.waitForFunction(() => !/已放進收件箱/.test(document.querySelector('.cz-toasts')?.innerText || ''), null, { timeout: 12000 });   // 上一項最後那次的提示先讓它消失
    await give(page, { text: '寫到一半' }); await page.evaluate(async () => {
      const { db } = await import('/chizu/core/db.mjs'), m = await import('/chizu/shell/intake.mjs'), real = db.write; window.full = true;
      db.write = (t, ...a) => (t === 'objects' && window.full ? Promise.reject(new DOMException('The quota has been exceeded.', 'QuotaExceededError')) : real.call(db, t, ...a)); window.taken = m.takeShare();
    });
    // 中間有哪一項不對也要把「寫不進去」關掉：不然那一次分享會一直等下去，後面的項目跟著卡住
    try {
      await page.waitForFunction(async () => (await import('/chizu/core/store.mjs')).saveState.peek() === 'error'); await page.waitForTimeout(300);
      assert.deepEqual(await left(page), ['meta'], '還沒存好，暫存留著'); assert.doesNotMatch(await toasts(page), /已放進收件箱/); assert.equal((await inbox(page)).filter((o) => /寫到一半/.test(o.text)).length, 1, '畫面上已經看得到');
    } finally { await page.evaluate(() => { window.full = false; }); }
    assert.equal(await page.evaluate(() => window.taken), true); assert.deepEqual(await left(page), []); assert.match(await toasts(page), /已放進收件箱/); assert.equal((await saved(page)).inbox, 3);
  });

  await test('存到一半分頁被收掉：下次打開再收一次，剛好一份', async () => {
    await give(page, { text: '被打斷的分享' }, [FILE]); await page.evaluate(async () => {
      const { db } = await import('/chizu/core/db.mjs'), m = await import('/chizu/shell/intake.mjs'), real = db.write;
      db.write = (t, ...a) => (t === 'objects' ? new Promise(() => {}) : real.call(db, t, ...a)); m.takeShare();                       // 寫到一半就停在那裡
    });
    await page.waitForFunction(async () => (await import('/chizu/core/store.mjs')).store.all('inbox').some((o) => /被打斷/.test(o.content || o.title || ''))); assert.deepEqual(await left(page), ['0', 'meta']);
    await page.reload(); await page.waitForFunction(async () => !(await (await caches.open('chizu-share')).keys()).length, null, { timeout: 30000 });
    assert.equal((await inbox(page)).filter((o) => /被打斷/.test(o.text)).length, 1); assert.equal((await saved(page)).inbox, 4);
  });

  await test('收件箱關著收不進來：說清楚，暫存留著；按「不收了」才丟掉', async () => {
    await give(page, { text: '沒地方放' }); const out = await page.evaluate(async () => {
      const { tools } = await import('/chizu/core/registry.mjs'), m = await import('/chizu/shell/intake.mjs'), t = tools.get('add_inbox'); tools.delete('add_inbox');
      try { return await m.takeShare(); } finally { tools.set('add_inbox', t); }
    }); assert.equal(out, false); assert.deepEqual(await left(page), ['meta']); const bad = page.locator('.cz-toast', { hasText: '分享的東西還沒收進來' }).last(); assert.match(await bad.innerText(), /下次打開芝芝會再收一次/);
    await bad.locator('button', { hasText: '不收了' }).click(); await page.waitForFunction(async () => !(await caches.has('chizu-share'))); assert.equal((await inbox(page)).some((o) => /沒地方放/.test(o.text)), false);
  });

  await test('出錯的原因是瀏覽器丟的英文原文：畫面上說中文，原文只留在主控台', async () => {
    await give(page, { text: '英文的錯' }, [FILE]); const out = await page.evaluate(async () => {
      const { blobs } = await import('/chizu/core/blobs.mjs'), m = await import('/chizu/shell/intake.mjs'), real = blobs.put;
      blobs.put = async () => { throw new DOMException('Internal error opening backing store for indexedDB.open.', 'UnknownError'); };
      try { return await m.takeShare(); } finally { blobs.put = real; }
    }); assert.equal(out, false); assert.deepEqual(await left(page), ['0', 'meta'], '暫存還在');
    const bad = page.locator('.cz-toast', { hasText: '分享的東西還沒收進來' }).last(), said = await bad.innerText(); assert.match(said, /出了一點問題.*下次打開芝芝會再收一次/s); assert.doesNotMatch(said, /[A-Za-z]{3,}/, said);
    await bad.locator('button', { hasText: '不收了' }).click(); await page.waitForFunction(async () => !(await caches.has('chizu-share')));
  });

  // 以前：說明（share/meta）壞掉時，提示是英文的「Expected property name or '}' in JSON at position 1…。它還留著，下次打開芝芝會再收一次」，而且每次開機都再跳一次（再讀幾次都一樣壞）
  await test('說明壞掉、也沒有檔案：說一次讀不出來就清掉，不說「下次再收」，下次開機不再提', async () => {
    const before = await saved(page); await page.evaluate(async () => { const c = await caches.open('chizu-share'); await c.put(new URL('/chizu/share/meta', location.href).href, new Response('{壞的')); });
    await page.reload(); await page.waitForSelector('.cz-toast >> text=分享的東西讀不出來', { timeout: 30000 });
    const said = await toasts(page); assert.doesNotMatch(said, /下次打開芝芝會再收一次|JSON|position/, said); assert.deepEqual(await left(page), [], '清掉了'); assert.deepEqual(await saved(page), before, '收件箱沒有多東西');
    await page.reload(); await page.waitForSelector('html[data-ready]', { state: 'attached', timeout: 30000 }); assert.equal(await page.evaluate(async () => (await import('/chizu/shell/intake.mjs')).takeShare()), false); assert.doesNotMatch(await toasts(page), /分享的東西/, '已經沒有東西，不會再跳');
  });

  await test('說明壞掉但檔案還讀得到：檔案照收進收件箱（只是沒有名字），不跟著丟掉', async () => {
    const before = await saved(page); await page.evaluate(async () => {
      const c = await caches.open('chizu-share'), at = (p) => new URL('/chizu/share/' + p, location.href).href;
      await c.put(at(0), new Response(new Blob(['豆漿 25 元'], { type: 'text/plain' }), { headers: { 'content-type': 'text/plain' } })); await c.put(at('meta'), new Response('null'));
    });
    assert.equal(await page.evaluate(async () => (await import('/chizu/shell/intake.mjs')).takeShare()), true); assert.deepEqual(await left(page), []); assert.match(await toasts(page), /已放進收件箱/);
    const got = await page.evaluate(async () => { const { store } = await import('/chizu/core/store.mjs'), { blobs } = await import('/chizu/core/blobs.mjs'), f = store.all('inbox').flatMap((o) => o.files || []).filter((f) => f.name === '分享的檔案'), b = f[0] && await blobs.get(f[0].id); return { n: f.length, mime: f[0]?.mime, body: b ? await (b.blob || b).text() : null }; });
    assert.deepEqual(got, { n: 1, mime: 'text/plain', body: '豆漿 25 元' }); assert.deepEqual(await saved(page), { inbox: before.inbox + 1, blobs: before.blobs + 1 });
  });
  assert.deepEqual(page.errors, []);
});
