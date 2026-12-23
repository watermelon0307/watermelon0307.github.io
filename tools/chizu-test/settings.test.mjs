// 設定：每一節打得開、搜尋跳過去、用說的改設定（只有白名單）、改快捷鍵與撞鍵、側欄、刪除全部資料、診斷資訊不帶個人內容。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

const goTo = (page, hash) => page.evaluate((h) => import('/chizu/core/router.mjs').then((m) => { m.go(h); }), hash), titleOf = (page, id) => page.evaluate((i) => import('/chizu/modules/settings/sections.mjs').then((m) => m.sectionOf(i).title), id);
const tool = (page, name, args) => page.evaluate(async ([n, a]) => { const { runTool } = await import('/chizu/core/registry.mjs'); try { const r = await runTool(n, a, { source: 'user' }); return { message: r.message, open: r.open, undoId: r.undoId }; } catch (e) { return { error: e.message }; } }, [name, args]);
const setting = (page, k) => page.evaluate((key) => import('/chizu/core/settings.mjs').then((m) => m.settings.peek(key)), k);

await withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/settings' }); await page.waitForSelector('.st-nav', { timeout: 30000 });

  await test('自己的每一節都打得開，手機也不會左右超出', async () => {
    const small = await open({ size: 'small', path: '/chizu/#/settings' }); await small.waitForSelector('.st-nav', { timeout: 30000 }); const ids = await page.evaluate(() => import('/chizu/modules/settings/sections.mjs').then((m) => m.OWN.map((s) => s.id)));
    for (const p of [page, small]) for (const id of ids) {
      p.errors.length = 0; await goTo(p, '#/settings/' + id); await p.waitForFunction((t) => document.querySelector('.st-page h1')?.textContent === t && document.querySelector('.st-body')?.innerText.length > 20, await titleOf(p, id));
      assert.deepEqual(await overflow(p), [], id); assert.deepEqual(p.errors, [], id);
    }
    await small.context().close();
  });

  await test('搜尋：用別的說法也找得到，點了跳到那一行並閃一下', async () => {
    await goTo(page, '#/settings'); const box = page.locator('.st-side input'); await box.fill('勿擾'); await page.locator('.st-side .cz-row-main', { hasText: '安靜時段' }).click(); await page.waitForSelector('[data-set=quiet].st-hit'); assert.match(page.url(), /settings\/remind\?at=quiet/);
    await box.fill('深色'); await page.locator('.st-side .cz-row-main', { hasText: '日夜' }).click(); await page.waitForFunction(() => document.querySelector('.st-page h1')?.textContent === '外觀');
    await box.fill('沒有這種東西'); await page.waitForSelector('.st-side .cz-empty'); await box.fill('');
  });

  await test('用說的改設定：先給預覽、可以復原、不在白名單的不能改', async () => {
    const plan = await page.evaluate(async () => { const { tools } = await import('/chizu/core/registry.mjs'), t = tools.get('set_setting'), say = (s) => t.match(s, {})?.args, pre = (a) => { try { return t.preview(a); } catch (e) { return e.message; } }; return { said: ['安靜時段改成 22:30 到 7:00', '一週從週日開始', '行程之間留 15 分鐘', '關掉農曆', '以後叫我小瓜', '把垃圾桶改成 90 天', '今天天氣好嗎'].map(say), pre: pre({ key: 'cal.hours', value: '9:00-18:00' }), bad: [pre({ key: 'cal.hours', value: '18:00-9:00' }), pre({ key: 'remind.quiet', value: '25:00-7:00' }), pre({ key: 'cal.tz', value: 'Mars/One' }), pre({ key: 'ai.localOnly', value: false })] }; });
    assert.deepEqual(plan.said, [{ key: 'remind.quiet', value: '22:30-7:00' }, { key: 'week.first', value: 7 }, { key: 'cal.buffer', value: 15 }, { key: 'cal.lunar', value: false }, { key: 'me.name', value: '小瓜' }, { key: 'trash.days', value: 90 }, undefined]);
    assert.deepEqual(plan.pre, [{ title: '可以排事情的時間', before: '08:00 到 21:00', after: '09:00 到 18:00' }]); assert.match(plan.bad[0], /結束要比開始晚/); assert.match(plan.bad[1], /不是時間/); assert.match(plan.bad[2], /不認得/); assert.match(plan.bad[3], /不能用說的改/);
    const r = await tool(page, 'set_setting', { key: 'remind.quiet', value: '22:30-7:00' }); assert.match(r.message, /22:30 到 07:00/); assert.deepEqual(await setting(page, 'remind.quiet'), { on: true, from: '22:30', to: '07:00' });
    await page.evaluate(async (id) => { const m = await import('/chizu/core/store.mjs'); await (m.store.undoStep ? m.store.undoStep(id) : m.store.undo()); }, r.undoId); assert.equal(await setting(page, 'remind.quiet'), undefined);
    for (const key of ['ai.localOnly', 'chizu.lock', 'perm.class', 'push.on']) assert.ok((await tool(page, 'set_setting', { key, value: false })).error, key);
    assert.match((await tool(page, 'open_settings', { query: '時區' })).open, /settings\/time\?at=tz/); assert.ok((await tool(page, 'open_settings', { query: '不存在的設定' })).error);
  });

  await test('改快捷鍵：按得動、撞到會說是誰、可以搶過來、瀏覽器要用的不給存、能全部還原', async () => {
    await goTo(page, '#/settings/keys'); const row = (t) => page.locator('.st-keys button.st-line', { has: page.locator('b', { hasText: new RegExp('^' + t + '$') }) }).first(), note = page.locator('.st-rec p'), save = page.locator('.st-rec .is-primary');
    await row('快速待辦').click(); await page.waitForSelector('.st-rec'); await page.keyboard.press('Control+n'); assert.match(await note.textContent(), /瀏覽器自己用掉/); assert.equal(await save.isDisabled(), true); await page.keyboard.press('Control+k'); assert.match(await note.textContent(), /已經是「搜尋與指令」/);
    await page.keyboard.press('Alt+Shift+KeyQ'); assert.match(await note.textContent(), /可以用/); await save.click(); const own = await setting(page, 'keys.custom'); assert.deepEqual(Object.values(own), ['alt+shift+q']);
    await page.keyboard.press('Alt+Shift+KeyQ'); await page.waitForSelector('.cz-sheet, .cz-dlg, .qk, [role=dialog]'); await page.keyboard.press('Escape'); await page.waitForTimeout(350); await page.keyboard.press('Escape');
    await goTo(page, '#/settings/keys'); await page.waitForSelector('.cz-over > *', { state: 'detached' }); await row('切換外觀').click(); await page.waitForSelector('.st-rec'); await page.keyboard.press('Alt+Shift+KeyQ'); await page.locator('.st-rec .is-primary', { hasText: '換給這個用' }).click(); assert.ok(Object.values(await setting(page, 'keys.custom')).includes(''));
    await page.locator('[data-set=keyreset] button', { hasText: '全部換回預設' }).click(); await page.locator('[role=dialog] button, [role=alertdialog] button', { hasText: '換回預設' }).last().click(); await page.waitForFunction(() => import('/chizu/core/settings.mjs').then((m) => m.settings.peek('keys.custom') === undefined));
  });

  await test('側欄：拿掉、加回來，左邊的側欄馬上跟著變', async () => {
    await goTo(page, '#/settings/nav'); await page.waitForSelector('.st-it'); const n = await page.locator('.st-it').count(), first = await page.locator('.st-it b').first().textContent(); await page.locator('.st-it').first().locator('button').last().click(); await page.waitForFunction((k) => document.querySelectorAll('.st-it').length === k - 1, n);
    assert.equal((await page.locator('.st-it b').allTextContents()).includes(first), false); await page.locator('.st-grp button', { hasText: '加一個' }).click(); await page.locator('[role=menu] button, [role=dialog] button, .cz-menu button', { hasText: first }).first().click(); await page.waitForFunction((k) => document.querySelectorAll('.st-it').length === k, n);
  });

  await test('診斷資訊沒有個人內容', async () => {
    const text = await page.evaluate(async () => { const { store } = await import('/chizu/core/store.mjs'), { settings } = await import('/chizu/core/settings.mjs'); store.create('note', { title: '祕密計畫甲', blocks: [{ id: 'b', type: 'paragraph', content: '不能外流的內容' }] }); settings.set('me.name', '王小明'); settings.set('ai.about', '住在某某路'); return (await import('/chizu/modules/settings/about.mjs')).diagnostics(); });
    for (const w of ['祕密計畫甲', '不能外流', '王小明', '某某路', '@']) assert.equal(text.includes(w), false, w); assert.match(text, /^芝芝 \w+/); assert.match(text, /瀏覽器：/);
  });

  await test('刪除全部資料：要打對字才按得下去；清得乾淨，餘溫的東西不動', async () => {
    await page.evaluate(async () => { localStorage.setItem('warmth.keep', '1'); await new Promise((ok) => { const r = indexedDB.open('chizu-sync', 1); r.onupgradeneeded = () => ['kv', 'rows', 'files', 'gone', 'peer'].forEach((t) => { if (!r.result.objectStoreNames.contains(t)) r.result.createObjectStore(t); }); r.onsuccess = () => { const t = r.result.transaction('kv', 'readwrite'); t.objectStore('kv').put('記錄', 'x'); t.oncomplete = () => { r.result.close(); ok(); }; }; }); });
    await goTo(page, '#/settings/data'); await page.locator('[data-set=wipe]').click(); const dlg = page.locator('[role=dialog]').last(), go = dlg.locator('button', { hasText: /刪除全部|全部刪除/ }).last(); await dlg.locator('input').fill('刪除'); assert.equal(await go.isDisabled(), true); const word = (await dlg.innerText()).match(/「([^」]*刪除[^」]*)」/)[1]; await dlg.locator('input').fill(word);
    await Promise.all([page.waitForNavigation(), go.click()]); await page.waitForSelector('.sh', { timeout: 30000 });
    const left = await page.evaluate(async () => { const { store } = await import('/chizu/core/store.mjs'), { settings } = await import('/chizu/core/settings.mjs'), kv = await new Promise((ok) => { const r = indexedDB.open('chizu-sync', 1); r.onsuccess = () => { const q = r.result.transaction('kv').objectStore('kv').count(); q.onsuccess = () => { r.result.close(); ok(q.result); }; }; }); return { notes: store.all('note').length, name: settings.peek('me.name'), sync: kv, warmth: localStorage.getItem('warmth.keep') }; });
    assert.deepEqual(left, { notes: 0, name: undefined, sync: 0, warmth: '1' });
  });
});
