// 垃圾桶：放回去、原本放它的地方也在垃圾桶時一起放回來、篩選與多選、永久刪除只清沒有別人在用的附件、到期自動清、芝芝的工具。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

const DAY = 86400000, ago = (n) => new Date(Date.now() - n * DAY).toISOString();
const raw = (id, kind, title, days, more = {}) => ({ id, kind, title, tags: [], links: [], props: {}, version: 1, createdAt: ago(40), updatedAt: ago(days ?? 1), deletedAt: days === null ? null : ago(days), pinned: false, archived: false, ...more });
await withBrowser(async ({ open }) => {
  const page = await open({ size: 'phone', path: '/chizu/#/trash' }); await page.waitForSelector('.tr-rule', { timeout: 30000 });
  const seed = (list, days) => page.evaluate(async ([l, d]) => { const { store } = await import('/chizu/core/store.mjs'), { settings } = await import('/chizu/core/settings.mjs'); settings.set('trash.days', d); const old = [...store.everything(), ...store.everything({ trash: true })].map((o) => o.id); await store.destroy(old); store.importRaw(l, { overwrite: true }); }, [list, days]);
  const live = () => page.evaluate(() => import('/chizu/core/store.mjs').then(({ store }) => store.everything().map((o) => o.id).sort())), dead = () => page.evaluate(() => import('/chizu/core/store.mjs').then(({ store }) => store.everything({ trash: true }).map((o) => o.id).sort()));
  const tool = (name, args = {}) => page.evaluate(async ([n, a]) => { const { runTool } = await import('/chizu/core/registry.mjs'); try { const r = await runTool(n, a, { source: 'user' }); return r.message; } catch (e) { return '錯誤：' + e.message; } }, [name, args]);
  const toast = (t) => page.locator('.cz-toast', { hasText: t }).last();

  await test('一筆一筆：剩幾天、按一下放回去、可以復原；資料夾也在垃圾桶就一起回來', async () => {
    await seed([raw('n1', 'note', '昨天刪的筆記', 1), raw('n2', 'note', '在資料夾裡的筆記', 28, { folderId: 'f1' }), raw('f1', 'folder', '舊專案資料夾', 28), raw('t1', 'task', '不要的待辦', 1)], 30); await page.waitForFunction(() => document.querySelectorAll('.tr-row').length === 4);
    assert.match(await page.locator('.tr-row[data-id=n1]').innerText(), /剩 29 天/); assert.match(await page.locator('.tr-row[data-id=n2]').innerText(), /剩 2 天/); assert.deepEqual(await overflow(page), []);
    await page.locator('.tr-row[data-id=n1] [aria-label^="放回"]').click(); await page.waitForSelector('.tr-row[data-id=n1]', { state: 'detached' }); assert.deepEqual(await live(), ['n1']); await toast('放回來了').locator('button', { hasText: '復原' }).click(); await page.waitForSelector('.tr-row[data-id=n1]');
    await page.locator('.tr-row[data-id=n2] .cz-row-main').click(); await page.waitForSelector('.tr-peek'); assert.match(await page.locator('.tr-peek').innerText(), /舊專案資料夾/); await page.locator('.tr-peek .is-primary').click(); await page.waitForSelector('.tr-peek', { state: 'detached' }); assert.deepEqual(await live(), ['f1', 'n2']);
  });

  await test('篩選種類、選取好幾筆一起處理、永久刪除要先問', async () => {
    await seed([...Array.from({ length: 12 }, (_, i) => raw('n' + i, 'note', `筆記 ${i}`, 2)), raw('t1', 'task', '待辦甲', 2), raw('t2', 'task', '待辦乙', 3)], 30); await page.waitForFunction(() => document.querySelectorAll('.tr-row').length === 14); await page.locator('.tr-find .cz-chip', { hasText: '待辦' }).click(); await page.waitForFunction(() => document.querySelectorAll('.tr-row').length === 2);
    await page.locator('.cz-ph-a button', { hasText: '選取' }).click(); await page.locator('.tr-row[data-id=t1] .cz-row-main').click(); await page.locator('.tr-foot button', { hasText: '永久刪除' }).click(); const dlg = page.locator('[role=dialog], [role=alertdialog]').last(); await dlg.locator('button', { hasText: '取消' }).click(); assert.equal((await dead()).length, 14);
    await page.locator('.tr-foot button', { hasText: '永久刪除' }).click(); await page.locator('[role=dialog] button, [role=alertdialog] button', { hasText: '永久刪除' }).last().click(); await page.waitForFunction(() => document.querySelectorAll('.tr-row').length === 1); assert.equal((await dead()).includes('t1'), false);
    await page.locator('.tr-find .cz-chip', { hasText: '全部' }).click(); await page.locator('.tr-find input').fill('筆記 11'); await page.waitForFunction(() => document.querySelectorAll('.tr-row').length === 1);
  });

  await test('永久刪除：沒有別人在用的附件一起清；別的筆記、舊版本、設定還在用的留著', async () => {
    const ids = await page.evaluate(async () => { const { blobs } = await import('/chizu/core/blobs.mjs'); const out = []; for (let i = 0; i < 5; i++) out.push(await blobs.put(new Blob(['檔案' + i], { type: 'text/plain' }), { name: i + '.txt' })); return out; }), [only, shared, inVersion, inSetting, inTrashOne] = ids, img = (id) => ({ id: 'b' + id, type: 'image', blobId: id, props: { blobId: id } });
    await seed([raw('gone', 'note', '要刪的', 2, { blocks: ids.map(img) }), raw('keep', 'note', '還在用的', null, { blocks: [img(shared)] }), raw('edited', 'note', '以前用過', null, { blocks: [] }), raw('also', 'note', '也在垃圾桶', 2, { blocks: [img(inTrashOne)] })], 30);
    const left = await page.evaluate(async ([v, s, list]) => { const { db } = await import('/chizu/core/db.mjs'), { settings } = await import('/chizu/core/settings.mjs'), { blobs } = await import('/chizu/core/blobs.mjs'); await db.addVersion({ obj: 'edited', at: new Date().toISOString(), reason: '自動', label: '', version: 1, data: { id: 'edited', kind: 'note', blocks: [{ id: 'b', type: 'image', blobId: v, props: { blobId: v } }] } }); await db.addVersion({ obj: 'gone', at: new Date().toISOString(), reason: '自動', label: '', version: 1, data: { id: 'gone', kind: 'note', blocks: [] } }); settings.set('me.avatar', s);
      const r = await (await import('/chizu/modules/trash/purge.mjs')).purge(['gone']), have = []; for (const id of list) if (await blobs.get(id)) have.push(id); settings.set('me.avatar', undefined); return { r, have, versions: (await db.versionsOf('gone')).length }; }, [inVersion, inSetting, ids]);
    assert.deepEqual(left, { r: { n: 1, files: 1 }, have: [shared, inVersion, inSetting, inTrashOne], versions: 0 }); assert.equal(left.have.includes(only), false);
  });

  await test('清掉沒有用到的附件：夾在卡片內文、執行紀錄、沒跑完的流程、草稿、還原點裡的都算有人用', async () => {
    const r = await page.evaluate(async () => {
      const { db } = await import('/chizu/core/db.mjs'), { store } = await import('/chizu/core/store.mjs'), { newId } = await import('/chizu/core/id.mjs'), at = new Date(Date.now() - 3 * 86400000).toISOString(), name = {}, file = async (n, when = at) => { const id = newId('blob'); name[id] = n; await db.write('blobs', [{ id, blob: new Blob([n]), name: n, mime: 'text/plain', size: n.length, at: when }]); return id; };
      const pic = await file('卡片裡的圖'), voice = await file('卡片裡的聲音'), run = await file('執行紀錄'), step = await file('沒跑完的步驟'), draft = await file('草稿'), point = await file('還原點'); await file('沒人用'); await file('剛放進來', new Date().toISOString());
      store.create('card', { front: `這是哪裡？![](${pic})`, back: `[sound:${voice}]` }); await db.write('runs', [{ id: 'run_t', flowId: 'f', at, steps: [{ out: { files: [{ id: run }] } }] }]); await db.kvSet('flow.out.test', { out: [{ id: step }] }); localStorage.setItem('chizu-draft-test', JSON.stringify({ files: [draft] }));
      const n = store.create('note', { title: '有圖的', blocks: [{ id: 'b', type: 'image', props: { blobId: point } }] }); await (await import('/chizu/modules/history/points.mjs')).makePoint('留著'); store.update(n.id, { blocks: [] });
      const left = await (await import('/chizu/modules/settings/space.mjs')).unusedFiles(); await db.write('runs', [], ['run_t']); await db.kvDel('flow.out.test'); localStorage.removeItem('chizu-draft-test'); return left.map((f) => name[f.id] || f.name);
    }); assert.deepEqual(r.filter((n) => !/^\d\.txt$/.test(n)), ['沒人用']);
  });

  await test('到期自動清；設成一直放著就不清', async () => {
    const list = [raw('old', 'note', '很久以前', 31), raw('new', 'note', '昨天', 1)], sweep = () => page.evaluate(() => import('/chizu/modules/trash/purge.mjs').then((m) => m.sweep())); await seed(list, 0); await sweep(); assert.deepEqual(await dead(), ['new', 'old']); await page.waitForFunction(() => /不會自動清掉/.test(document.querySelector('.tr-rule').innerText));
    await seed(list, 30); assert.deepEqual(await sweep(), { n: 1, files: 0 }); assert.deepEqual(await dead(), ['new']);
  });

  await test('用說的：放回剛刪的、指名放回、清空前列出內容', async () => {
    await seed([raw('a', 'note', '旅行計畫', 3), raw('b', 'note', '旅行計畫的照片', 2), raw('c', 'task', '買牛奶', 1)], 30);
    const said = await page.evaluate(async () => { const { tools } = await import('/chizu/core/registry.mjs'), r = tools.get('restore_from_trash'), e = tools.get('empty_trash'); return { r: ['把旅行計畫從垃圾桶救回來', '救回剛剛刪掉的那個', '旅行計畫'].map((s) => r.match(s, {})?.args), e: [!!e.match('清空垃圾桶', {}), !!e.match('把垃圾桶清掉', {}), !!e.match('清掉桌面', {})], pre: e.preview({}) }; });
    assert.deepEqual(said.r, [{ query: '旅行計畫' }, { latest: true }, undefined]); assert.deepEqual(said.e, [true, true, false]); assert.match(said.pre, /3 筆[\s\S]*買牛奶/);
    assert.match(await tool('restore_from_trash', { query: '旅行計畫' }), /「旅行計畫」放回來了/); assert.match(await tool('restore_from_trash', { latest: true }), /買牛奶/); assert.match(await tool('restore_from_trash', { query: '沒有這個' }), /錯誤：垃圾桶裡找不到/); assert.match(await tool('empty_trash'), /永久刪除了 1 筆/); assert.deepEqual(await dead(), []); await page.waitForSelector('.cz-empty');
  });
  assert.deepEqual(page.errors.filter((e) => !/404|modules\/(?!settings|trash|history)/.test(e)), []);
});
