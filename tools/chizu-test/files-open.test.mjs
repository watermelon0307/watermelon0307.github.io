// 外面進來的檔案：交給對的地方；電腦上的資料夾、雲端硬碟。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withFiles } from './files-kit.mjs';

const ICS = 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//t//t//\r\nBEGIN:VEVENT\r\nUID:a@t\r\nDTSTAMP:20260501T000000Z\r\nDTSTART:20260520T060000Z\r\nDTEND:20260520T070000Z\r\nSUMMARY:社團開會\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n';
const give = (page, make) => page.evaluate(async (make) => { const f = await new Function('K', 'return (async () => ' + make + ')()')(K); await (await K.load('shell/intake.mjs')).takeFiles([].concat(f)); return location.hash; }, make);
test('外面進來的檔案', { timeout: 58000 }, async (t) => withFiles(async (page) => {
  const count = (k) => page.evaluate((k) => K.store.all(k).length, k), shut = async () => { await page.keyboard.press('Escape'); await page.waitForTimeout(350); };
  await t.test('.md 變成筆記，.csv 用試算表打開', async () => {
    assert.match(await give(page, `K.text('讀書心得.md', '# 百年孤寂\\n\\n馬康多下雨了。', 'text/markdown')`), /#\/notes\/note_/); assert.equal(await page.evaluate(() => K.store.all('note')[0].title), '百年孤寂');
    assert.match(await give(page, `K.text('通訊錄.csv', '姓名,電話\\n小雨,0912345678\\n', 'text/csv')`), /#\/sheet\/sheet_/); assert.equal(await count('sheet'), 1); assert.equal(await count('media'), 0);
  });
  await t.test('.ics 先列出日程，挑好才放進日曆；讀不懂的收進檔案櫃並說原因', async () => {
    await give(page, `K.text('社團.ics', ${JSON.stringify(ICS)}, 'text/calendar')`); await page.waitForSelector('.cz-sheet >> text=社團開會'); assert.equal(await count('event'), 0); await page.click('.cz-sheet .is-primary'); await page.waitForFunction(() => K.store.all('event').length === 1); await shut();
    await give(page, `K.text('壞掉.ics', '這不是行事曆', 'text/calendar')`); await page.waitForSelector('.cz-toast >> text=先收進檔案櫃了'); await page.waitForFunction(() => K.D.allRows().some((r) => r.name === '壞掉.ics'));
  });
  await t.test('沒有試算表就問要不要變成資料庫；同時來好幾個只問一個，其他先收好', async () => {
    await page.evaluate(async () => { const { modules } = await K.load('core/registry.mjs'); window.SHEET = modules.get('sheet'); modules.delete('sheet'); }); await give(page, `[K.text('書單.csv', '書名,作者\\n百年孤寂,馬奎斯\\n', 'text/csv'), K.text('片單.csv', '片名,導演\\n一一,楊德昌\\n', 'text/csv')]`);
    await page.waitForSelector('.cz-sheet >> text=匯入成新的資料庫'); await page.waitForFunction(() => K.D.allRows().some((r) => r.name === '片單.csv')); assert.ok(!(await page.evaluate(() => K.D.allRows().some((r) => r.name === '書單.csv')))); await page.evaluate(async () => { (await K.load('core/registry.mjs')).modules.set('sheet', window.SHEET); }); await shut();
  });
  await t.test('Anki 牌組帶到卡片的匯入頁，不用再選一次', async () => {
    await give(page, `K.zipped('單字.apkg', [['collection.anki2', 'x']])`); await page.waitForFunction(() => location.hash.startsWith('#/cards/import')); await page.waitForFunction(() => !document.querySelector('.ke-drop')?.textContent.includes('選一個檔案') || document.querySelector('.cz-note'), null, { timeout: 6000 });
  });
  await t.test('EPUB、PDF 收進檔案櫃並打開；聊天附檔（keep）不會跳去別的地方', async () => {
    assert.match(await give(page, `K.pdf('說明書.pdf', [['Hi']])`), /#\/files\/all\?f=blob_/); const r = await page.evaluate(async (ics) => { const h = location.hash, x = await K.tool('import_file', { file: K.text('附件.ics', ics, 'text/calendar'), keep: true }); return { same: location.hash === h, id: K.store.peek(x.ids[0])?.kind, sheet: !!document.querySelector('.cz-sheet') }; }, ICS.replace('社團開會', '附件')); assert.deepEqual(r, { same: true, id: 'media', sheet: false });
  });
  await t.test('別的功能說它打得開（opens），就直接交給它', async () => {
    const h = await page.evaluate(async () => { const { modules } = await K.load('core/registry.mjs'); modules.get('reader').opens = [{ title: '用閱讀器打開', icon: 'book-open', exts: ['epub'], run: ({ id }) => '#/reader/' + id }]; const r = await K.tool('import_file', { file: K.epub('書.epub', '書', [['一', ['字']]]) }); delete modules.get('reader').opens; return r.open; }); assert.match(h, /^#\/reader\/blob_/);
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
