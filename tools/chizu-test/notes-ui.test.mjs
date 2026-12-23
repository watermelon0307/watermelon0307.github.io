// 筆記的畫面：建立表單、空白頁直接寫、打開就能打字、搜尋與篩選、多選搬家、十二種看法、每日筆記、原始碼、手機一層一層都不超出。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

const VIEWS = ['list', 'cards', 'tree', 'table', 'gallery', 'masonry', 'board', 'calendar', 'timeline', 'tags', 'graph', 'canvas'];
const boot = async (open, size, count = 0) => {
  const page = await open({ size, path: '/chizu/#/settings' }); await page.waitForFunction(() => 'ready' in document.documentElement.dataset, null, { timeout: 30000 }); page.setDefaultTimeout(8000);
  await page.evaluate(async (count) => {
    const [{ store }, D, { go }, { mdToBlocks }, { settings }] = await Promise.all([import('/chizu/core/store.mjs'), import('/chizu/modules/notes/data.mjs'), import('/chizu/core/router.mjs'), import('/chizu/fmt/md.mjs'), import('/chizu/core/settings.mjs')]);
    Object.assign(window, { S: store, D, go, settings }); window.add = (title, md, x = {}) => store.create('note', { type: 'block_document', title, tags: [], folderId: null, ...D.noteFields({ blocks: mdToBlocks(md, { keepTitle: true }).blocks }), ...x }).id;
    store.tx('放資料', () => { for (let i = 0; i < count; i++) add('筆記 ' + (i + 1), `第 ${i + 1} 則的內容\n\n- [${i % 2 ? 'x' : ' '}] 一件事`, { tags: [['工作', '旅行', '讀書'][i % 3]] }); });
  }, count);
  return Object.assign(page, { nav: (h) => page.evaluate((x) => go(x), h), hash: () => page.evaluate(() => location.hash), note: (id) => page.evaluate((i) => { const n = S.peek(i); return n && { ...n, text: (n.blocks || []).map((b) => b.content).join('|') }; }, id) });
};
const idIn = (hash) => hash.match(/note_\w+/)?.[0];

await withBrowser(async ({ open }) => {
  const [desk, phone] = await Promise.all([boot(open, 'desktop', 1000), boot(open, 'small', 12)]);

  await test('建立新筆記：選類型、寫內容、加標籤與顏色，按建立就打開；沒寫標題用第一行', async () => {
    await phone.nav('#/notes/new'); await phone.waitForSelector('.nt-new'); assert.match(await phone.innerText('.nt-new'), /建立新筆記[\s\S]*CHIZU NOTES[\s\S]*選擇筆記類型[\s\S]*空白[\s\S]*Markdown[\s\S]*手寫[\s\S]*便利貼[\s\S]*清單[\s\S]*AI[\s\S]*筆記標題[\s\S]*筆記內容[\s\S]*儲存位置[\s\S]*靈感收件箱[\s\S]*標籤[\s\S]*筆記顏色[\s\S]*建立筆記/);
    assert.equal(await phone.getAttribute('.nt-new textarea', 'placeholder'), '今天有什麼想記下來的？'); await phone.getByText('更多類型').click(); assert.equal(await phone.locator('.nt-new .cz-opts > button').count(), 18); assert.deepEqual(await overflow(phone), []);
    await phone.locator('.nt-new .cz-opts > button', { hasText: '清單' }).click(); await phone.fill('.nt-new textarea', '牛奶\n雞蛋'); await phone.fill('.nt-new .cz-tags input', '採買'); await phone.keyboard.press('Enter'); await phone.locator('.nt-new .cz-field', { hasText: '筆記顏色' }).locator('button').nth(3).click();
    await phone.locator('.nt-new .cz-pf button').click(); await phone.waitForSelector('.nt-title'); const n = await phone.note(idIn(await phone.hash())); assert.equal(n.type, 'list'); assert.deepEqual(n.blocks.filter((b) => b.content).map((b) => b.type + ':' + b.content), ['checkbox:牛奶', 'checkbox:雞蛋']); assert.deepEqual(n.tags, ['採買']); assert.ok(n.color); assert.equal(n.folderId, null);
  });

  await test('按快捷鍵直接開始寫：游標已經在內文，寫了就存；沒寫就離開不留空筆記', async () => {
    await desk.nav('#/today'); await desk.waitForTimeout(200); const had = await desk.evaluate(() => S.count('note')); await desk.keyboard.press('Alt+Shift+KeyN'); await desk.waitForFunction(() => document.activeElement?.closest('.nt-in [contenteditable]')); await desk.keyboard.type('突然想到'); await desk.waitForFunction((n) => S.count('note') === n + 1, had);
    const id = idIn(await desk.hash()); assert.equal((await desk.note(id)).text, '突然想到'); await desk.waitForFunction(() => document.querySelector('.nt-row.is-on')?.textContent.includes('突然想到')); assert.equal(await desk.evaluate(() => S.peek(location.hash.match(/note_\w+/)[0]).folderId), null);
    await desk.nav('#/notes?new=1'); await desk.waitForFunction(() => document.activeElement?.closest('.nt-in [contenteditable]')); await desk.nav('#/today'); await desk.waitForTimeout(200); assert.equal(await desk.evaluate(() => S.count('note')), had + 1);
  });

  await test('一千則：清單只畫看得到的；打開一則 150 毫秒內能打字，改了自動存、換一則再回來還在', async () => {
    await desk.nav('#/notes/smart/all'); await desk.waitForSelector('.nt-row'); assert.ok(await desk.locator('.nt-row').count() < 40); await desk.evaluate(() => { const l = document.querySelector('.nt-list'); l.scrollTop = l.scrollHeight / 2; }); await desk.waitForTimeout(120); assert.ok(await desk.locator('.nt-row').count() < 40);
    await desk.waitForTimeout(400); const ms = await desk.evaluate(async () => { const times = []; for (const i of [3, 5, 7]) { const row = document.querySelectorAll('.nt-row')[i], name = row.dataset.id, t = performance.now(); row.click(); for (;;) { await new Promise((r) => setTimeout(r, 0)); const el = document.querySelector('.nt-in [contenteditable="true"]'); if (location.hash.includes(name) && el && document.querySelector('.nt-title')?.value === S.peek(name).title) break; if (performance.now() - t > 3000) break; } times.push(performance.now() - t); await new Promise((r) => setTimeout(r, 200)); } return times; });
    assert.ok(ms.sort((a, b) => a - b)[1] < 150, '打開花了 ' + ms.map(Math.round)); const id = idIn(await desk.hash()); await desk.locator('.nt-in [data-id]').first().click(); await desk.keyboard.press('End'); await desk.keyboard.type('，多寫一句'); await desk.waitForFunction((i) => S.peek(i).blocks[0].content.endsWith('多寫一句'), id);
    await desk.locator('.nt-row').nth(1).click(); await desk.waitForFunction((i) => !location.hash.includes(i), id); await desk.nav('#/notes/' + id); await desk.waitForFunction(() => document.querySelector('.nt-in')?.innerText.includes('多寫一句'));
  });

  await test('搜尋標出找到的字；篩選與清除；選好幾則一起搬家，按復原回來', async () => {
    await desk.nav('#/notes/smart/all'); await desk.fill('.nt-find input', '突然'); await desk.waitForFunction(() => document.querySelectorAll('.nt-row').length === 1 && document.querySelector('.nt-row mark')); await desk.fill('.nt-find input', '沒有這個字啦'); await desk.getByText('找不到「沒有這個字啦」').waitFor(); await desk.fill('.nt-find input', '');
    await desk.waitForFunction(() => document.querySelectorAll('.nt-row').length > 5); const f = await desk.evaluate(() => D.makeFolder('放這裡').id), rows = desk.locator('.nt-row'); await rows.nth(1).click({ modifiers: ['Control'] }); await rows.nth(3).click({ modifiers: ['Shift'] }); await desk.waitForFunction(() => document.querySelector('.nt-batch b')?.textContent === '3 則');
    await desk.click('.nt-batch [aria-label="移到資料夾"]'); await desk.locator('.nt-fp button', { hasText: '放這裡' }).click(); const inside = () => desk.evaluate((x) => S.all('note').filter((n) => n.folderId === x).length, f); await desk.waitForFunction((x) => S.all('note').filter((n) => n.folderId === x).length === 3, f); await desk.evaluate(() => S.undo()); assert.equal(await inside(), 0);
  });

  await test('十二種看法都打得開，選了記得住', async () => {
    await desk.evaluate(() => { for (const n of S.all('note').slice(40)) S.remove([n.id], { undo: false }); });
    for (const v of VIEWS) { await desk.evaluate((x) => settings.set('notes.view', x), v); await desk.nav('#/notes/smart/all'); await desk.waitForFunction((x) => document.querySelector('.nt-mid.is-' + x)?.querySelector('.nt-row, .nt-card, .nt-tr, .nt-cloud button, canvas, .vw, [data-id], table'), v); await desk.waitForTimeout(120); assert.deepEqual(desk.errors, [], v); }
    assert.equal(await desk.evaluate(() => settings.peek('notes.view')), 'canvas'); await desk.evaluate(() => settings.set('notes.view', 'list'));
  });

  await test('每日筆記：翻到昨天是空白頁，寫了才存，日期列上多一個點；原始碼改完區塊編號不變', async () => {
    await desk.nav('#/notes/daily'); await desk.waitForSelector('.nt-week .is-on'); const day = await desk.evaluate(() => { const d = new Date(Date.now() - 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }); await desk.nav('#/notes/daily/' + day); await desk.waitForFunction(() => document.activeElement?.closest('.nt-in [contenteditable]')); assert.equal(await desk.evaluate(() => S.all('note').filter((n) => n.daily).length), 0);
    await desk.keyboard.type('昨天很累'); await desk.waitForFunction((d) => S.all('note').some((n) => n.daily === d), day); await desk.waitForSelector('.nt-week .is-on.has'); const id = await desk.evaluate((d) => S.all('note').find((n) => n.daily === d).id, day), was = (await desk.note(id)).blocks[0].id;
    await desk.click('.nt-page [aria-label="更多"]'); await desk.locator('.cz-menu button', { hasText: '怎麼看' }).click(); await desk.locator('.cz-menu button', { hasText: 'Markdown 原始碼' }).click(); await desk.fill('.nt-src textarea', '昨天很累\n\n## 但是\n很開心'); await desk.getByText('回到一般編輯').click(); const n = await desk.note(id); assert.equal(n.text, '昨天很累|但是|很開心'); assert.equal(n.blocks[0].id, was);
  });

  await test('拖曳：拖著時畫面不會被擠動；放進資料夾、變成待辦，不會掉進後面看不到的那一項；日曆上拖到別天就改日期', async () => {
    const [id, folder] = await desk.evaluate(() => { settings.set('notes.view', 'list'); return [add('拖我看看', '很短的一則'), D.makeFolder('拖進來').id]; }); await desk.nav('#/notes/smart/all');
    const drag = async (from, to) => {
      const a = await desk.locator(from, { hasText: '拖我看看' }).first().boundingBox(), wide = () => desk.evaluate(() => document.querySelector('.sh-main').getBoundingClientRect().width), before = await wide();
      await desk.mouse.move(a.x + 30, a.y + a.height / 2); await desk.mouse.down(); await desk.mouse.move(a.x + 60, a.y + a.height / 2 + 12, { steps: 6 }); await desk.waitForTimeout(200); assert.equal(await wide(), before, '拖著時頁面寬度不變');
      const b = await desk.locator(to).first().boundingBox(); await desk.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 }); await desk.waitForTimeout(150); await desk.mouse.up(); await desk.waitForTimeout(400);
    };
    await desk.locator('.nt-row', { hasText: '拖我看看' }).first().waitFor();
    await drag('.nt-row', '.nt-side >> text=拖進來'); assert.equal((await desk.note(id)).folderId, folder);
    await drag('.nt-row', '.nt-turn-i >> text=變成待辦'); assert.deepEqual(await desk.evaluate((i) => [S.all('task').map((t) => t.title), !!S.peek(i).archived, !!S.peek(i).deletedAt], id), [['拖我看看'], false, false]);
    await desk.evaluate(() => { settings.set('notes.views', {}); settings.set('notes.view', 'calendar'); S.tx('收掉', () => S.all('note').filter((n) => n.title !== '拖我看看').forEach((n) => S.update(n.id, { archived: true }))); }); await desk.waitForSelector('[data-day]');
    const to = await desk.evaluate(() => [...document.querySelectorAll('[data-day]')][9].dataset.day); await desk.locator('.nt-mid >> text=拖我看看').first().waitFor(); await drag('.nt-mid >> text=拖我看看', `[data-day="${to}"]`); assert.equal((await desk.note(id)).day, to);
    await desk.evaluate(() => settings.set('notes.view', 'list'));
  });

  await test('變成待辦：標題底下看得到什麼時候到期，改了筆記名字待辦跟著改；待辦改了期限筆記也是新的', async () => {
    const id = await desk.evaluate(() => add('寫提案', '三個重點')); await desk.nav('#/notes/' + id); await desk.waitForFunction(() => document.querySelector('.nt-title')?.value === '寫提案'); assert.equal(await desk.locator('.nt-line', { hasText: '待辦' }).count(), 0);
    await desk.evaluate((i) => import('/chizu/modules/notes/ai/plan.mjs').then((m) => { m.openPlan(i); }), id); await desk.locator('.ntai-plan').getByRole('button', { name: '變成待辦' }).click(); await desk.locator('.nt-line button', { hasText: '在待辦裡' }).waitFor();
    const task = () => desk.evaluate((i) => { const t = S.peek(S.peek(i).taskId); return [t.title, t.due || null, t.status]; }, id); assert.deepEqual(await task(), ['寫提案', null, 'todo']);
    await desk.evaluate((i) => import('/chizu/core/time.mjs').then((T) => { S.update(S.peek(i).taskId, { due: T.addDays(T.today(), 1) }); }), id); await desk.locator('.nt-line button', { hasText: '明天到期' }).waitFor();
    await desk.fill('.nt-title', '寫提案第二版'); await desk.locator('.nt-in [data-id]').first().click(); await desk.waitForFunction((i) => S.peek(S.peek(i).taskId).title === '寫提案第二版', id);
    await desk.evaluate((i) => { S.update(S.peek(i).taskId, { title: '自己改過的名字' }); }, id); await desk.fill('.nt-title', '寫提案第三版'); await desk.locator('.nt-in [data-id]').first().click(); await desk.waitForTimeout(150); assert.equal((await task())[0], '自己改過的名字');
    await desk.locator('.nt-line button', { hasText: '明天到期' }).click(); await desk.locator('.ntai-plan').getByRole('button', { name: '拿掉待辦' }).click(); await desk.waitForFunction((i) => !S.peek(i).taskId, id); assert.equal(await desk.locator('.nt-line button', { hasText: '到期' }).count(), 0); assert.deepEqual(desk.errors, []);
  });

  await test('手機：資料夾、清單、筆記、每日、面板一層一層都不超出；打字時底下那一排收起來', async () => {
    const id = await phone.evaluate(() => add('這是一個很長很長很長很長很長很長很長很長的標題，看看會不會把畫面撐開來', '超級長的英文 Supercalifragilisticexpialidocious_Supercalifragilisticexpialidocious_long\n\n| 一 | 二 | 三 | 四 | 五 |\n| --- | --- | --- | --- | --- |\n| 很長的一格文字 | 很長的一格文字 | 很長的一格文字 | 很長的一格文字 | 很長的一格文字 |', { tags: ['很長的標籤名字一號', '很長的標籤名字二號', '很長的標籤名字三號'] }));
    for (const [h, s] of [['#/notes/folders', '.nt-si'], ['#/notes/smart/all', '.nt-row'], ['#/notes/daily', '.nt-week'], ['#/notes/' + id, '.nt-title']]) { await phone.nav(h); await phone.waitForSelector(s); await phone.waitForTimeout(150); assert.deepEqual(await overflow(phone), [], h); }
    await phone.locator('.nt-in [data-id]').first().click(); await phone.waitForFunction(() => document.activeElement?.isContentEditable); await phone.waitForFunction(() => { const t = document.querySelector('.sh-tabbar, .sh-bar, .sh-dock'); return !t || !t.offsetParent || t.getBoundingClientRect().top >= innerHeight - 1 || getComputedStyle(t).visibility === 'hidden'; }); await phone.evaluate(() => document.activeElement.blur());
    await phone.click('[aria-label="大綱、連結與資料"]'); await phone.waitForSelector('.nt-aside'); assert.deepEqual(await overflow(phone), []); assert.deepEqual(phone.errors, []);
  });
});
