// 外面進來的檔案：交給對的地方；電腦上的資料夾、雲端硬碟。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withFiles } from './files-kit.mjs';

const ICS = 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//t//t//\r\nBEGIN:VEVENT\r\nUID:a@t\r\nDTSTAMP:20260501T000000Z\r\nDTSTART:20260520T060000Z\r\nDTEND:20260520T070000Z\r\nSUMMARY:社團開會\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n';
const give = (page, make) => page.evaluate(async (make) => { const f = await new Function('K', 'return (async () => ' + make + ')()')(K); await (await K.load('shell/intake.mjs')).takeFiles([].concat(f)); return location.hash; }, make);
test('外面進來的檔案', { timeout: 200000 }, async (t) => withFiles(async (page, make) => {
  const count = (k) => page.evaluate((k) => K.store.all(k).length, k), shut = async () => { await page.keyboard.press('Escape'); await page.waitForTimeout(350); };
  await t.test('.md 變成筆記，.csv 用試算表打開', async () => {
    assert.match(await give(page, `K.text('讀書心得.md', '# 百年孤寂\\n\\n馬康多下雨了。', 'text/markdown')`), /#\/notes\/note_/); assert.equal(await page.evaluate(() => K.store.all('note')[0].title), '百年孤寂');
    assert.match(await give(page, `K.text('通訊錄.csv', '姓名,電話\\n小雨,0912345678\\n', 'text/csv')`), /#\/sheet\/sheet_/); assert.equal(await count('sheet'), 1); assert.equal(await count('media'), 0);
  });
  await t.test('.ics 先列出日程，挑好才放進日曆；讀不懂的收進檔案櫃並說原因', async () => {
    await give(page, `K.text('社團.ics', ${JSON.stringify(ICS)}, 'text/calendar')`); await page.waitForSelector('.cz-sheet >> text=社團開會'); assert.equal(await count('event'), 0); await page.click('.cz-sheet .is-primary'); await page.waitForFunction(() => K.store.all('event').length === 1); await shut();
    await give(page, `K.text('壞掉.ics', '這不是行事曆', 'text/calendar')`); await page.waitForSelector('.cz-toast >> text=先收進檔案櫃了'); await page.waitForFunction(() => K.D.allRows().some((r) => r.name === '壞掉.ics'));
  });
  await t.test('沒有試算表就問要不要變成資料庫', async () => {
    await page.evaluate(async () => { const { modules } = await K.load('core/registry.mjs'); window.SHEET = modules.get('sheet'); modules.delete('sheet'); }); await give(page, `K.text('書單.csv', '書名,作者\\n百年孤寂,馬奎斯\\n', 'text/csv')`);
    await page.waitForSelector('.cz-sheet >> text=匯入成新的資料庫'); assert.ok(!(await page.evaluate(() => K.D.allRows().some((r) => r.name === '書單.csv')))); await page.evaluate(async () => { (await K.load('core/registry.mjs')).modules.set('sheet', window.SHEET); }); await shut();
  });
  await t.test('一次來好幾個：筆記變筆記，其他一起收好，不會跳出一堆視窗', async () => {
    const n = await count('note'), h = await give(page, `[K.text('甲.md', '# 甲', 'text/markdown'), K.text('片單.csv', 'a,b\\n1,2\\n', 'text/csv'), K.text('課表.csv', 'a,b\\n1,3\\n', 'text/csv'), K.text('丙.txt', '丙')]`); assert.equal(h, '#/files/recent'); assert.equal(await count('note'), n + 1); assert.deepEqual(await page.evaluate(() => K.D.allRows().map((r) => r.name).filter((x) => /片單|課表|丙/.test(x)).sort()), ['丙.txt', '片單.csv', '課表.csv']); assert.equal(await page.$('.cz-sheet'), null);
  });
  await t.test('檔案拖到沒有人接的頁面，也會收進來而不是離開芝芝', async () => {
    await page.evaluate(() => K.go('#/habits')); await page.waitForTimeout(400); const stopped = await page.evaluate(() => { const d = new DataTransfer(); d.items.add(K.text('拖進來的.txt', '拖進來的')); const o = new DragEvent('dragover', { dataTransfer: d, bubbles: true, cancelable: true }); document.body.dispatchEvent(o); document.body.dispatchEvent(new DragEvent('drop', { dataTransfer: d, bubbles: true, cancelable: true })); return o.defaultPrevented; }); assert.equal(stopped, true); await page.waitForFunction(() => K.D.allRows().some((r) => r.name === '拖進來的.txt') && location.hash.startsWith('#/files'));
  });
  await t.test('剛打開芝芝就帶著檔案（用芝芝開啟），等工具載好再收，不會跑去收件箱', async () => {
    const p = await make({ path: '/chizu/#/habits' }); await p.addInitScript(() => Object.defineProperty(window, 'launchQueue', { configurable: true, value: { setConsumer: (fn) => fn({ files: [{ getFile: async () => new File(['一開機就來的'], '冷開機.txt', { type: 'text/plain' }) }] }) } })); await p.route('**/modules/files/tools.mjs*', async (r) => { await new Promise((ok) => setTimeout(ok, 800)); await r.continue(); }); await p.reload();
    await p.waitForFunction(() => /^#\/(files|inbox)/.test(location.hash)); assert.match(await p.evaluate(() => location.hash), /^#\/files\//); assert.ok(await p.evaluate(async () => { const { store } = await import('/chizu/core/store.mjs'); return store.all('media').some((o) => o.title.includes('冷開機')) && !store.all('inbox').length; })); await p.close();
  });
  await t.test('拖動芝芝自己畫面上的圖片，不會被當成新檔案', async () => {
    await page.evaluate(() => K.go('#/habits')); await page.waitForTimeout(400); const n = await page.evaluate(() => K.D.allRows().length), send = (name, start) => page.evaluate(([name, start]) => { const d = new DataTransfer(), ev = (t) => document.body.dispatchEvent(new DragEvent(t, { dataTransfer: d, bubbles: true, cancelable: true })); d.items.add(K.text(name, name)); if (start) ev('dragstart'); ev('dragover'); ev('drop'); if (start) ev('dragend'); }, [name, start]);
    await send('自己的圖.txt', true); await page.waitForTimeout(500); assert.equal(await page.evaluate(() => K.D.allRows().length), n); assert.equal(await page.evaluate(() => location.hash), '#/habits'); await send('外面的.txt', false); await page.waitForFunction((n) => K.D.allRows().length === n + 1 && location.hash.startsWith('#/files'), n);
  });
  await t.test('Anki 牌組帶到卡片的匯入頁，不用再選一次', async () => {
    await give(page, `K.zipped('單字.apkg', [['collection.anki2', 'x']])`); await page.waitForFunction(() => location.hash.startsWith('#/cards/import')); await page.waitForFunction(() => !document.querySelector('.ke-drop')?.textContent.includes('選一個檔案') || document.querySelector('.cz-note'), null, { timeout: 6000 });
  });
  await t.test('PDF 用 PDF 工作室打開、EPUB 用閱讀器打開；聊天附檔（keep）不會跳去別的地方', async () => {
    assert.match(await give(page, `K.pdf('說明書.pdf', [['Hi']])`), /^#\/pdf\/book_/); assert.match(await give(page, `K.epub('書.epub', '書', [['一', ['字']]])`), /^#\/reader\/book_/); const r = await page.evaluate(async (ics) => { const h = location.hash, x = await K.tool('import_file', { file: K.text('附件.ics', ics, 'text/calendar'), keep: true }); return { same: location.hash === h, id: K.store.peek(x.ids[0])?.kind, sheet: !!document.querySelector('.cz-sheet') }; }, ICS.replace('社團開會', '附件')); assert.deepEqual(r, { same: true, id: 'media', sheet: false });
  });
  await t.test('PowerPoint：先收好再問要怎麼排，選了就變成能改的簡報；沒有人在看時只收進檔案櫃', async () => {
    const make = `(async () => { const { newSlide } = await K.load('modules/slides/model.mjs'), { deckToPptx } = await K.load('modules/slides/pptx-write.mjs'), b = await deckToPptx({ title: '期末報告', ratio: '16:9', look: { theme: 'cream' }, slides: [newSlide('cover', { title: '期末報告' })] }, { asset: async () => null, fontName: () => 'Noto Sans TC', now: new Date(2026, 0, 2) }); return new File([b], '期末報告.pptx'); })()`;
    const quiet = await page.evaluate(async (make) => { const f = await new Function('K', 'return ' + make)(K), r = await K.tool('import_file', { file: f }); return { open: r.open, sheet: !!document.querySelector('.cz-sheet') }; }, make); assert.match(quiet.open, /^#\/files\/all\?f=blob_/); assert.equal(quiet.sheet, false);
    await page.evaluate(async (make) => { const f = await new Function('K', 'return ' + make)(K); K.load('shell/intake.mjs').then((m) => m.takeFiles([f])); }, make); await page.locator('.cz-sheet', { hasText: '匯入簡報' }).waitFor(); await page.locator('.cz-sheet').getByRole('button', { name: /匯入/ }).last().click(); await page.waitForFunction(() => location.hash.startsWith('#/slides/')); assert.equal(await page.evaluate(() => K.D.allRows().filter((r) => r.name === '期末報告.pptx').length), 1, '原本的檔案還在檔案櫃，只有一份');
  });
  await t.test('別的功能說它打得開（opens），就直接交給它', async () => {
    const h = await page.evaluate(async () => { const { modules } = await K.load('core/registry.mjs'); modules.get('habits').opens = [{ title: '試著打開', icon: 'star', exts: ['tst'], run: ({ id }) => '#/habits?from=' + id }]; const r = await K.tool('import_file', { file: K.text('東西.tst', '內容') }); delete modules.get('habits').opens; return r.open; }); assert.match(h, /^#\/habits\?from=blob_/);
  });
  await t.test('電腦上的資料夾：看得到檔案、改真的檔名前會再問、可以改回去、收得進來', async () => {
    const id = await page.evaluate(async () => { const root = await navigator.storage.getDirectory(), dir = await root.getDirectoryHandle('相機匯出', { create: true }); for (const n of ['DSC_1.jpg', 'DSC_2.jpg', '清單.txt']) { const w = await (await dir.getFileHandle(n, { create: true })).createWritable(); await w.write('內容 ' + n); await w.close(); } const c = await K.load('connect/index.mjs'); return (await c.addConnection('folder', { name: '相機匯出', folder: dir, allow: ['read', 'create', 'update'] })).id; });
    const real = () => page.evaluate(async () => { const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('相機匯出'), l = []; for await (const [n] of dir.entries()) l.push(n); return l.sort(); }); await page.evaluate((id) => K.go('#/files/at/' + id), id); await page.waitForSelector('.fx-row >> text=DSC_1.jpg'); await page.click('text=清單.txt'); await page.waitForSelector('.fx-tmp >> text=內容 清單.txt'); await shut();
    await page.click('.cz-ph-a [aria-label="更多"] >> visible=true'); await page.click('text=批次改名'); await page.click('text=把某幾個字換掉'); await page.fill('.fx-rn-f input', 'DSC_'); await page.fill('.fx-rn-f:nth-child(2) input', '花蓮 '); await page.click('.fx-rn footer .is-primary'); await page.waitForSelector('text=真的改這 2 個檔案的名字'); assert.deepEqual(await real(), ['DSC_1.jpg', 'DSC_2.jpg', '清單.txt']); await page.click('text=改真的檔名'); await page.waitForSelector('.cz-toast >> text=改好 2 個檔名'); assert.deepEqual(await real(), ['清單.txt', '花蓮 1.jpg', '花蓮 2.jpg']);
    await page.click('.cz-toast >> text=改回去'); await page.waitForSelector('.cz-toast >> text=改回原本的名字了'); assert.deepEqual(await real(), ['DSC_1.jpg', 'DSC_2.jpg', '清單.txt']);
  });
  await t.test('雲端硬碟：看得到裡面、收得進來、連不上時說得清楚', async () => {
    const head = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' }, one = (p, size) => `<D:response><D:href>${encodeURI(p)}</D:href><D:propstat><D:prop>${size == null ? '<D:resourcetype><D:collection/></D:resourcetype>' : `<D:resourcetype/><D:getcontentlength>${size}</D:getcontentlength>`}<D:getlastmodified>Fri, 01 May 2026 08:00:00 GMT</D:getlastmodified></D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response>`; let down = false;
    await page.route('https://dav.example.com/**', (r) => { const q = r.request(), p = decodeURIComponent(new URL(q.url()).pathname); if (down) return r.abort(); if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: head }); if (q.method() === 'PROPFIND') return r.fulfill({ status: 207, headers: { ...head, 'content-type': 'application/xml' }, body: `<?xml version="1.0"?><D:multistatus xmlns:D="DAV:">${one(p.replace(/\/?$/, '/'))}${/講義\/?$/.test(p) ? one('/dav/講義/第一週.txt', 9) : one('/dav/講義/') + one('/dav/雲端筆記.txt', 12)}</D:multistatus>` }); if (q.method() === 'GET') return r.fulfill({ status: 200, headers: { ...head, 'content-type': 'text/plain' }, body: '雲上的字' }); return r.fulfill({ status: 201, headers: head }); });
    const id = await page.evaluate(async () => { const { settings } = await K.load('core/settings.mjs'), c = await K.load('connect/index.mjs'); return c.addConnection('webdav', { name: '我的雲端', config: { kind: 'other', url: 'https://dav.example.com/dav', user: 'a' }, secrets: { password: 'b' }, allow: ['read'] }).then((x) => x.id, (e) => { throw new Error(e.message + '｜' + (e.steps || []).join('｜')); }); });
    await page.evaluate((id) => K.go('#/files/at/' + id), id); await page.waitForSelector('.fx-row >> text=講義'); await page.click('.fx-row >> text=講義'); await page.waitForSelector('.fx-row >> text=第一週.txt'); await page.click('text=選取'); await page.click('.fx-row >> text=第一週.txt'); await page.click('text=收進檔案櫃'); await page.waitForFunction(() => K.D.allRows().some((r) => r.name === '第一週.txt')); down = true; await page.click('.cz-ph-a [aria-label="更多"] >> visible=true'); await page.click('text=重新整理'); await page.waitForSelector('text=再試一次');
  });
  assert.deepEqual(page.errors.filter((e) => !/ERR_FAILED|dav\.example|不是行事曆檔/.test(e)), []);
}));
