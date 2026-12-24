// 檔案櫃的整批工作：改名、合併重複、壓縮、整理、封存。每一件都要先看得到、做完能復原、引用不能斷。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withFiles, fill } from './files-kit.mjs';

// 復原完也會有一則「已復原」的提示，所以要指名是哪一則
const undoToast = (page, said) => page.click(`.cz-toast:has-text("${said}") button:has-text("復原")`);
test('整批工作', { timeout: 200000 }, async (t) => withFiles(async (page) => {
  await fill(page); const names = (re) => page.evaluate((re) => K.D.allRows().map((r) => r.name).filter((n) => new RegExp(re).test(n)).sort(), re.source);
  await t.test('批次改名：先看到改完的樣子，按了才改，可以復原', async () => {
    await page.evaluate(async () => { const m = await K.load('modules/files/acts.mjs'); m.openRename(K.D.allRows().filter((r) => r.ext === 'jpg').sort((a, b) => a.name.localeCompare(b.name))); }); await page.click('text=統一名字，後面編號'); await page.fill('.fx-rn-f input', '旅行'); await page.waitForSelector('.fx-rn-l >> text=旅行 02'); assert.equal((await names(/^旅行/)).length, 0);
    await page.click('.fx-rn footer .is-primary'); await page.waitForFunction(() => K.D.allRows().filter((r) => r.name.startsWith('旅行')).length === 4); assert.deepEqual(await names(/^旅行/), ['旅行 01.jpg', '旅行 02.jpg', '旅行 03.jpg', '旅行 04.jpg']); await undoToast(page, '個檔名'); await page.waitForFunction(() => !K.D.allRows().some((r) => r.name.startsWith('旅行'))); assert.ok((await names(/鴨川/)).length === 2);
  });
  await t.test('內容一樣的合併成一個：別的地方改指到留下的，復原會全部還回去', async () => {
    const a = await page.evaluate(async () => { const f = () => K.photo('重複.jpg', { seed: 41, w: 500, h: 400 }), x = await K.blobs.put(await f(), { name: '重複 A.jpg' }), y = await K.blobs.put(await f(), { name: '重複 B.jpg' }), n = (title, id) => K.store.create('note', { title, blocks: [{ id: 'b_' + title, type: 'image', blobId: id }], cover: id }).id; return { x, y, one: n('甲', x), two: n('乙', y) }; });
    await page.evaluate(() => K.go('#/files/same')); await page.waitForSelector('.fx-grp', { timeout: 200000 }); const G = '.fx-grp:has-text("重複 A.jpg")'; assert.equal(await page.$$eval('.fx-grp', (l) => l.length), 2); await page.click(G + ' .fx-one:nth-child(1) .fx-one-t'); const kept = await page.$eval(G + ' .fx-one.is-on b', (x) => x.textContent), keep = /A/.test(kept) ? a.x : a.y;
    await page.click(G + ' >> text=合併成一個'); await page.waitForSelector('.cz-toast'); const now = () => page.evaluate((a) => [a.one, a.two].map((i) => { const n = K.store.peek(i); return [n.blocks[0].blobId, n.cover]; }), a); await page.waitForFunction(({ a, keep }) => [a.one, a.two].every((i) => K.store.peek(i).blocks[0].blobId === keep), { a, keep }); assert.deepEqual(await now(), [[keep, keep], [keep, keep]]); await undoToast(page, '改用它'); await page.waitForFunction((a) => K.store.peek(a.one).cover === a.x && K.store.peek(a.two).cover === a.y, a); assert.deepEqual(await now(), [[a.x, a.x], [a.y, a.y]]);
  });
  await t.test('找得到只是大小和畫質不同的圖，不會把不相干的湊在一起', async () => {
    const g = await page.evaluate(async () => { const { scanLike } = await K.load('modules/files/scan.mjs'), l = await scanLike(K.D.allRows().filter((r) => r.type === 'image')); return l.map((x) => (x.rows || x).map((r) => r.name).sort()); }); assert.ok(g.some((x) => x.join() === ['京都 鴨川傍晚 小.jpg', '京都 鴨川傍晚.jpg'].sort().join()), JSON.stringify(g)); assert.ok(!g.some((x) => x.includes('海報草稿 第三版.png') && x.length > 1), JSON.stringify(g));
  });
  await t.test('壓縮：看得到前後大小，換掉之後筆記還看得到圖，復原換得回來', async () => {
    const id = await page.evaluate(() => K.D.allRows().find((r) => r.name === '京都 鴨川傍晚.jpg').id), size = await page.evaluate((id) => K.D.rowOf(id).size, id), inNote = () => page.evaluate(() => K.store.all('note').find((n) => n.title === '京都三天兩夜').blocks[0].blobId);
    await page.evaluate(async (id) => { const m = await K.load('modules/files/acts.mjs'); m.openShrink([K.D.rowOf(id)]); }, id); await page.waitForSelector('.fx-sk-n em'); await page.click('.fx-sk-o [aria-label="尺寸"]'); await page.click('text=最長邊 1280'); await page.waitForFunction(() => /960 × 1280/.test(document.querySelector('.fx-sk-n').textContent)); await page.click('.fx-sk-o .is-primary'); await page.waitForSelector('.cz-toast >> text=處理好'); const b = await inNote(); assert.notEqual(b, id);
    const now = await page.evaluate((b) => { const r = K.D.rowOf(b); return { size: r.size, boxes: r.boxes.length }; }, b); assert.ok(now.size < size); assert.equal(now.boxes, 1); await undoToast(page, '處理好'); await page.waitForFunction((id) => K.store.all('note').find((n) => n.title === '京都三天兩夜').blocks[0].blobId === id, id);
  });
  await t.test('整理：列出放哪裡和為什麼，可以一個一個改，按了才放，放完能復原', async () => {
    await page.evaluate(() => K.go('#/files/tidy')); await page.waitForSelector('.fx-td-r', { timeout: 12000 }); const before = await page.evaluate(() => K.D.allRows().filter((r) => r.boxes.length).length), why = await page.$$eval('.fx-td:not(.is-lost) .fx-td-r small', (l) => l.map((x) => x.textContent.trim())); assert.ok(why.length > 2 && why.every(Boolean), JSON.stringify(why));
    const first = await page.$eval('.fx-td-r b', (x) => x.textContent), n = why.length; await page.click('.fx-td-r >> text=換'); await page.click('.cz-pop >> text=先不要動'); await page.waitForFunction((n) => new RegExp(`放好 ${n - 1} 個`).test(document.querySelector('.fx-foot').textContent), n); assert.equal(await page.evaluate(() => K.D.allRows().filter((r) => r.boxes.length).length), before);
    await page.click('.fx-foot .is-primary'); await page.waitForFunction((k) => K.D.allRows().filter((r) => r.boxes.length).length === k, before + n - 1); assert.equal(await page.evaluate((f) => K.D.allRows().find((r) => r.name === f).boxes.length, first), 0); await undoToast(page, '個檔案放進'); await page.waitForFunction((k) => K.D.allRows().filter((r) => r.boxes.length).length === k, before);
  });
  await t.test('芝芝用的工具：先給預覽；只有私人內容在用的檔案不說', async () => {
    const r = await page.evaluate(async () => {
      const secret = await K.blobs.put(K.text('抽血報告.txt', '膽固醇'), { name: '抽血報告.txt' }); K.store.create('health', { title: '抽血', blobId: secret, metric: 'note' }); await K.wait(100); const { tools } = await K.load('core/registry.mjs'), ai = { source: 'ai', confirm: false }, show = (x) => JSON.stringify(x); const seen = show(await K.tool('find_files', { query: '抽血' }, ai).catch((e) => e.message)), me = show(await K.tool('find_files', { query: '抽血' }));
      const look = show(await tools.get('rename_files').preview({ files: ['租屋合約 2026.pdf'], names: ['合約.pdf'] }, ai)), plan = show(await tools.get('organize_files').preview({}, ai)), zip = await K.tool('zip_files', { files: ['租屋合約 2026.pdf', '通訊錄.csv'], name: '要給房東' }), made = K.D.allRows().find((x) => x.name === '要給房東.zip'); const { zipList } = await K.load('modules/files/zipread.mjs').then((m) => ({ zipList: m })); return { seen, me, look, plan, zip: zip.message, size: made?.size, keys: Object.keys(zipList) };
    });
    assert.ok(!r.seen.includes('抽血報告'), r.seen); assert.ok(r.me.includes('抽血報告')); assert.match(r.look, /合約/); assert.ok(r.plan.length > 60, r.plan); assert.ok(r.size > 200, JSON.stringify(r));
  });
  assert.deepEqual(page.errors, []);
}));
