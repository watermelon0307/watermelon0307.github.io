// 檔案櫃：放進來、找得到、看得出誰在用，每一種檔案都打得開。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withFiles, fill } from './files-kit.mjs';

const ids = (page) => page.evaluate(() => Object.fromEntries(K.D.allRows().map((r) => [r.name, r.id])));
test('檔案櫃', { timeout: 200000 }, async (t) => withFiles(async (page) => {
  await fill(page); const id = await ids(page), names = () => page.$$eval('.fx-list [data-f] b', (l) => l.map((x) => x.textContent)), open = async (name) => { await page.evaluate((h) => K.go(h), '#/files/open/' + id[name]); };
  await t.test('拖進來就放進去；同樣的內容不會多存一份；可以復原', async () => {
    const drop = (list) => page.evaluate(async (list) => { const d = new DataTransfer(); for (const [n, t] of list) d.items.add(K.text(n, t)); const el = document.querySelector('.fx-list'); for (const k of ['dragenter', 'dragover', 'drop']) el.dispatchEvent(new DragEvent(k, { dataTransfer: d, bubbles: true, cancelable: true })); }, list);
    const n = await page.evaluate(() => K.D.allRows().length); await drop([['購物清單.txt', '牛奶、雞蛋'], ['借書單.txt', '百年孤寂']]); await page.waitForSelector('text=放好 2 個檔案'); await drop([['購物清單 副本.txt', '牛奶、雞蛋']]); await page.waitForSelector('text=1 個本來就有'); assert.equal(await page.evaluate(() => K.D.allRows().length), n + 2);
    await page.evaluate(() => K.store.undo()); await page.waitForFunction((n) => K.D.allRows().length === n, n);
  });
  await t.test('貼上一張圖會自己取名字；放很多個時看得到進度、可以停', async () => {
    await page.evaluate(async () => { const f = await K.photo('image.png', { seed: 77, w: 60, h: 60, type: 'image/png' }), d = new DataTransfer(); d.items.add(f); document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }); await page.waitForFunction(() => K.D.allRows().some((r) => r.name === '貼上的圖片.png'));
    const r = await page.evaluate(async () => { const { addAndTell } = await K.load('modules/files/acts.mjs'), l = Array.from({ length: 400 }, (_, i) => K.text(`批次 ${i}.txt`, '第 ' + i)), all = addAndTell(l); await K.until(() => document.querySelector('.fx-job')); const said = document.querySelector('.fx-job').textContent; document.querySelector('.fx-job button').click(); return { said, n: (await all).length }; }); assert.match(r.said, /放進檔案/); assert.ok(r.n < 400, String(r.n));
    await page.evaluate(() => K.store.undo()); await page.waitForFunction(() => !K.D.allRows().some((r) => r.name.startsWith('批次')));
  });
  await t.test('筆記裡的附件也在這裡，看得出是誰在用；在用的刪不掉', async () => {
    await page.evaluate(async () => { const b = await K.blobs.put(K.text('訪談逐字稿.txt', '四點就開門'), { name: '訪談逐字稿.txt' }); K.store.create('note', { title: '豆漿店田野', blocks: [{ id: 'b_f', type: 'file', blobId: b, name: '訪談逐字稿.txt' }] }); }); await page.waitForFunction(() => K.D.allRows().some((r) => r.name === '訪談逐字稿.txt')); const f = await page.evaluate(() => K.D.allRows().find((r) => r.name === '訪談逐字稿.txt').id);
    await page.evaluate((f) => K.go('#/files/all?f=' + f), f); await page.waitForSelector('.fx-own >> text=豆漿店田野'); const r = await page.evaluate(async (f) => { const x = K.D.removeFiles([f]); return [x.removed.length, x.blocked.length]; }, f); assert.deepEqual(r, [0, 1]);
  });
  await t.test('程式自己存的內部檔案不列出來：封起來的膠囊、信件排版、掃描前的原圖', async () => {
    const got = await page.evaluate(async () => {
      const { store } = await K.load('core/store.mjs'), { blobs } = await K.load('core/blobs.mjs'), put = (name) => blobs.put(new Blob([name], { type: 'text/plain' }), { name }), id = await Promise.all(['內部一.json', '內部二.html', '內部三.jpg', '掃好的.jpg'].map(put));
      store.create('capsule', { title: '給以後的我', sealedId: id[0] }); store.create('mail', { title: '一封信', htmlId: id[1] }); store.create('scan', { title: '一份掃描', pages: [{ id: 'p1', raw: id[2], out: id[3] }] }); await new Promise((ok) => setTimeout(ok, 300)); return K.D.allRows().map((r) => r.name).filter((n) => /內部|掃好/.test(n));
    }); assert.deepEqual(got, ['掃好的.jpg']);
  });
  await t.test('找得到文件裡面的字，簡體和全形也行', async () => {
    await page.evaluate(() => K.go('#/files')); await page.fill('.fx-find input', '六家'); await page.waitForFunction(() => [...document.querySelectorAll('.fx-list [data-f] b')].some((x) => x.textContent === '專題報告 初稿.docx'), null, { timeout: 9000 }); await page.fill('.fx-find input', '专题报告'); await page.waitForFunction(() => document.querySelectorAll('.fx-list [data-f]').length === 1); assert.deepEqual(await names(), ['專題報告 初稿.docx']); await page.fill('.fx-find input', '');
  });
  await t.test('自動資料夾照條件收集，新的符合也會自己進來', async () => {
    const n = await page.evaluate(async () => { const b = K.D.newBox('PDF 都在這', { rule: { any: false, items: [{ f: 'name', op: 'has', v: '合約' }] } }), a = K.D.inBox(b).length; await K.D.addFiles([K.pdf('保險合約.pdf', [['x']])]); return [a, K.D.inBox(b).length]; }); assert.deepEqual(n, [1, 2]);
  });
  await t.test('每一種都打得開', { timeout: 200000 }, async () => {
    const look = async (name, sel, want) => { await open(name); await page.waitForSelector(sel, { timeout: 12000 }).catch(() => { throw new Error(`${name} 沒有出現 ${sel}`); }); if (want) await page.waitForFunction(({ sel, want }) => [...document.querySelectorAll(sel)].some((x) => x.textContent.includes(want)), { sel, want }, { timeout: 8000 }).catch(() => { throw new Error(`${name} 沒有「${want}」`); }); };
    await look('租屋合約 2026.pdf', '.fx-pdf canvas'); await look('專題報告 初稿.docx', '.fx-paper, .fx-d-v', '豆漿店為什麼開整夜'); await look('課堂講義.zip', '.fx-zip', '講義.md'); await look('夜行豆漿店.epub', '.fx-ep', '第二章 五點'); await page.click('.fx-ep >> text=第一章 四點'); await page.waitForSelector('.fx-paper >> text=燈亮了'); await look('封面設計.psd', '.fx-psd'); await look('IMG_2031.jpg', '.fx-img img');
    const list = Object.keys(id), of = (re) => list.find((n) => re.test(n)); for (const [re, sel] of [[/\.glb$/, '.fx-3d canvas'], [/\.obj$/, '.fx-3d canvas'], [/\.xlsx$/, '.fx-tb'], [/\.csv$/, '.fx-tb'], [/\.wav$/, '.fx-au'], [/\.(js|py|css|html|json)$/, '.fx-pre'], [/\.fbx$|\.blend$/, '.fx-no']]) { const n = of(re); if (n) await look(n, sel); else if (!/fbx/.test(re)) assert.fail('測試檔裡少了 ' + re); }
    const f = await page.evaluate(async () => (await K.D.addFiles([K.text('椅子.fbx', 'Kaydara FBX Binary  \0', '')])).ids[0]); await page.evaluate((f) => K.go('#/files/open/' + f), f); await page.waitForSelector('.fx-no');
  });
  await t.test('ZIP 只取出一個檔', async () => {
    await open('課堂講義.zip'); await page.waitForSelector('.fx-zip'); await page.click('.fx-zip >> text=說明.txt'); await page.waitForSelector('.fx-tmp >> text=先看說明'); await page.click('.fx-tmp >> text=收進檔案櫃'); await page.waitForFunction(() => K.D.allRows().some((r) => r.name === '說明.txt')); await page.keyboard.press('Escape');
  });
  await t.test('備註、標籤、星號留得住，名字改了引用的地方一起改', async () => {
    const r = await page.evaluate(async () => { const f = K.D.allRows().find((x) => x.name === '訪談逐字稿.txt'); K.D.addTags([f.id], ['田野']); K.D.setStar([f.id], true); K.D.rename([{ id: f.id, to: '訪談 0512.txt' }]); await K.until(() => K.D.rowOf(f.id).name === '訪談 0512.txt'); const x = K.D.rowOf(f.id), n = K.store.all('note').find((o) => o.title === '豆漿店田野'); return { tags: x.tags, star: x.star, inNote: n.blocks[0].name }; }); assert.deepEqual(r, { tags: ['田野'], star: true, inNote: '訪談 0512.txt' });
  });
  await t.test('整包解開會放進同名的資料夾，可以整批復原', async () => {
    await open('課堂講義.zip'); await page.click('.fx-zip >> text=全部解開'); await page.waitForFunction(() => K.D.boxes().some((b) => b.title === '課堂講義' && K.D.inBox(b).length === 3)); await page.click('.cz-toast:has-text("放進「課堂講義」") button:has-text("復原")'); await page.waitForFunction(() => !K.D.boxes().some((b) => b.title === '課堂講義') && !K.D.allRows().some((r) => r.name === '葉子.txt'));
  });
  await t.test('標顏色找得回來；放進專案，專案和檔案兩邊都看得到', async () => {
    const r = await page.evaluate(async () => { const f = K.D.allRows().find((x) => x.name === '租屋合約 2026.pdf'), p = K.store.create('project', { title: '搬家' }); K.D.setMark([f.id], 'sea'); await K.wait(80); return { id: f.id, p: p.id, marked: K.D.placeRows('mark', 'sea').length }; }); assert.equal(r.marked, 1); await page.evaluate((id) => K.go('#/files/all?f=' + id), r.id); await page.waitForSelector('.fx-d .cz-cp [aria-checked=true]'); await page.waitForSelector('.fx-side >> text=藍色');
    await page.click('.fx-d [aria-label="更多"]'); await page.click('text=放進專案…'); await page.click('.cz-pop >> text=搬家'); await page.waitForSelector('.fx-own >> text=搬家'); assert.equal(await page.evaluate((r) => K.store.peek(r.p).attachments[0].id === r.id, r), true); await page.evaluate((r) => K.go('#/projects/' + r.p + '/notes'), r); await page.waitForSelector('.pj-files >> text=租屋合約 2026.pdf');
  });
  await t.test('復原掉的檔案不會還留在清單裡，只在「沒人在用的」找得到', async () => {
    const r = await page.evaluate(async () => { const { ids: [a] } = await K.D.addFiles([K.text('放錯的.txt', '放錯了')]); K.store.undo(); await K.wait(80); const gone = !K.D.allRows().some((r) => r.id === a), x = await K.D.leftovers(Date.now() + 72e5); return [gone, x.rows.some((r) => r.id === a)]; }); assert.deepEqual(r, [true, true]);
  });
  await t.test('沒人在用的列得出來，整理過的和有人用的不會', async () => {
    const r = await page.evaluate(async () => { const x = await K.D.leftovers(Date.now() + 72e5), n = new Set(x.rows.map((r) => r.name)); return { loose: n.has('IMG_2031.jpg') || n.has('租屋合約 2026.pdf'), used: n.has('訪談 0512.txt'), inBox: n.has('京都 鴨川傍晚.jpg') }; }); assert.deepEqual(r, { loose: true, used: false, inBox: false });
  });
  assert.deepEqual(page.errors, []);
}));
