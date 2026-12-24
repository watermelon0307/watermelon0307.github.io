// 頁面快照：凍結的副本、只還原挑的那幾樣、附件不會被清掉、上了鎖就看不到；畫面與選單走得通。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

// 一則連著待辦、日程、圖片、附件、兩則引用（其中一則是私人的）的筆記
const seed = (page) => page.evaluate(async () => {
  const [{ store }, { blobs }] = await Promise.all([import('/chizu/core/store.mjs'), import('/chizu/core/blobs.mjs')]), at = new Date(Date.now() + 864e5).toISOString(), png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
  const pic = await blobs.put(new File([png], '小圖.png', { type: 'image/png' })), doc = await blobs.put(new File(['清單內容'], '清單.txt', { type: 'text/plain' }), { name: '清單.txt' });
  const ref = store.create('note', { title: '沖煮參數', blocks: [{ id: 'b_ref00001', type: 'paragraph', content: '水溫九十二度', indent: 0 }] }), priv = store.create('note', { title: '悄悄話標題', secret: true, blocks: [{ id: 'b_priv0001', type: 'paragraph', content: '不能外流的字', indent: 0 }] });
  const task = store.create('task', { title: '買濾紙', status: 'todo' }), event = store.create('event', { title: '試喝會', start: at, end: at }), B = (id, type, content, more) => ({ id, type, content, indent: 0, ...more });
  const note = store.create('note', { title: '手沖計畫', blocks: [B('b_head0001', 'heading', '先準備', { level: 2 }), B('b_para0001', 'paragraph', '照著 [[沖煮參數]] 做，也看 [[悄悄話標題]]'), B('b_todo0001', 'checkbox', '買濾紙', { checked: false, taskId: task.id }), B('b_even0001', 'bullet', '試喝會', { eventId: event.id }), B('b_quot0001', 'synced', '', { to: ref.id, blockId: 'b_ref00001' }), B('b_pict0001', 'image', '', { blobId: pic, caption: '小圖' }), B('b_file0001', 'file', '', { blobId: doc, name: '清單.txt', size: 12, mime: 'text/plain' })] });
  return { note: note.id, ref: ref.id, priv: priv.id, task: task.id, event: event.id, pic, doc };
});

test('留、比、只還原幾樣、附件還在、上鎖就清掉', { timeout: 120000 }, () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/today' }); await page.waitForSelector('html[data-ready]'); const id = await seed(page);
  const r = await page.evaluate(async (id) => {
    const [{ store }, S, { db }, { filesInUse }] = await Promise.all([import('/chizu/core/store.mjs'), import('/chizu/modules/brain/page-snaps.mjs'), import('/chizu/core/db.mjs'), import('/chizu/modules/trash/used.mjs')]), out = {};
    const s = await S.takePage(id.note); Object.assign(out, { snap: s.id, sum: S.sumOf(s), roles: s.items.map((i) => i.role + (i.shut ? '-shut' : '')).sort().join(), leak: JSON.stringify(s).includes('不能外流') || JSON.stringify(s).includes('悄悄話標題"') && s.items.some((i) => i.id === id.priv && i.data) });
    // 之後改了內容、待辦改名、日程刪掉，也多連了一個待辦
    store.update(id.note, (d) => { d.blocks[1].content = '改成別的寫法'; }); store.update(id.task, { title: '買金屬濾網' }); store.remove(id.event); const more = store.create('task', { title: '後來才有的' }); store.link(id.note, more.id);
    const now = store.peek(s.id), d = S.diffOf(now); out.kept = JSON.stringify(now.items) === JSON.stringify(s.items); out.states = Object.fromEntries(d.list.map((x) => [x.item.role + (x.item.shut ? '-shut' : ''), x.state])); out.later = d.later.map((o) => o.title);
    out.text = S.shownBlocks(now).map((b) => `${b.type}:${b.content || ''}${b.taskId || b.eventId ? '還連著' : ''}`);
    // 只還原待辦與日程：筆記不動；一次復原全部回來；還原前留了一版
    await S.restoreItems(now, [id.task, id.event]); out.after = [store.peek(id.task).title, !!store.peek(id.event).deletedAt, store.peek(id.note).blocks[1].content]; out.version = (await db.versionsOf(id.task)).some((v) => v.data?.title === '買金屬濾網'); store.undo(); out.undone = [store.peek(id.task).title, !!store.peek(id.event).deletedAt];
    // 匯出：有內容、有待辦、圖片包在裡面；看不到的不會跑出去
    const f = await S.snapHtml(now), html = await f.text(); out.html = { name: f.name, page: html.includes('先準備'), task: html.includes('買濾紙'), ref: html.includes('水溫九十二度'), pic: html.includes('data:image/png'), leak: html.includes('不能外流') };
    // 原本的筆記永久刪掉，附件還有快照在用
    const copy = store.create('note', { ...structuredClone(store.peek(id.note)), id: undefined, title: '另一則' }), s2 = await S.takePage(copy.id); store.remove([id.note, copy.id]); await store.destroy([copy.id]); store.restore(id.note); store.update(id.note, (d) => { d.blocks = d.blocks.filter((b) => !b.blobId); }); await store.destroy([s.id]); for (const v of await db.versionsOf(id.note)) await db.delVersions([v.key]); const { used } = await filesInUse(); out.files = [used.has(id.pic), used.has(id.doc)]; out.gone = S.diffOf(store.peek(s2.id)).list[0].state;
    const back = await S.restoreItems(store.peek(s2.id), [copy.id]); out.back = back && store.peek(copy.id)?.title; out.snap2 = s2.id; return out;
  }, id);
  assert.equal(r.sum, '1 個待辦、1 個日程、2 個附件、1 則引用的筆記'); assert.equal(r.roles, 'event,note,note-shut,page,task'); assert.equal(r.leak, false); assert.equal(r.kept, true);
  assert.deepEqual(r.states, { page: 'changed', task: 'changed', event: 'trash', note: 'same', 'note-shut': 'shut' }); assert.deepEqual(r.later, ['後來才有的']); assert.ok(r.text.includes('quote:水溫九十二度') && !r.text.join().includes('還連著'), r.text.join('\n'));
  assert.deepEqual(r.after, ['買濾紙', false, '改成別的寫法']); assert.equal(r.version, true); assert.deepEqual(r.undone, ['買金屬濾網', true]); assert.deepEqual(r.html, { name: '手沖計畫.html', page: true, task: true, ref: true, pic: true, leak: false }); assert.deepEqual(r.files, [true, true]); assert.equal(r.gone, 'gone'); assert.equal(r.back, '另一則');
  // 後來才上鎖的：快照裡那一份明文也要不見；主角自己上鎖，整份丟掉；鎖上的空間看不到
  const lock = await page.evaluate(async ({ id, snap }) => {
    const [{ store }, S, L, { belongs }, V] = await Promise.all([import('/chizu/core/store.mjs'), import('/chizu/modules/brain/page-snaps.mjs'), import('/chizu/modules/notes/lock.mjs'), import('/chizu/modules/spaces/guard.mjs'), import('/chizu/core/versions.mjs')]), all = () => JSON.stringify([...store.everything(), ...store.everything({ trash: true })]), out = {};
    const s = await S.takePage(id.note), had = all().includes('水溫九十二度'), old = async () => JSON.stringify(await V.versionsOf(s.id)).includes('水溫九十二度'); await V.snapshot(s.id, '測試', { force: true }); out.old = [await old()]; await L.lockNote(id.ref, 'a-long-' + 'pass'); out.ref = [had, all().includes('水溫九十二度')]; out.old.push(await old()); out.shown = S.shownBlocks(store.peek(s.id)).map((b) => b.content).join();
    store.update(id.note, { spaceId: 'space_x' }); store.veil(belongs({ id: 'space_x' })); out.veiled = [S.snapsOf().some((x) => x.id === s.id), store.veiled(store.peek(s.id)), S.pageOf(store.peek(s.id))]; store.veil(null); await L.lockNote(id.note, 'a-long-' + 'pass'); out.main = !!store.peek(s.id); out.err = await S.takePage(id.note).catch((e) => e.message); return out;
  }, { id, snap: r.snap2 });
  assert.deepEqual(lock.ref, [true, false]); assert.deepEqual(lock.old, [true, false], '快照自己的舊版本也要清'); assert.doesNotMatch(lock.shown, /九十二/); assert.deepEqual(lock.veiled, [false, true, null]); assert.equal(lock.main, false); assert.match(lock.err, /上鎖/); assert.deepEqual(page.errors, []);
}));

test('從筆記的更多選單留一份，看當時的樣子，勾一樣換回來', { timeout: 90000 }, () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'phone', path: '/chizu/#/today' }); await page.waitForSelector('html[data-ready]'); const id = await seed(page);
  await page.evaluate((n) => { location.hash = '#/notes/' + n; }, id.note); await page.getByRole('button', { name: '更多' }).first().click(); await page.getByRole('menuitem', { name: /留一份快照/ }).click(); await page.getByRole('button', { name: '看', exact: true }).click(); await page.waitForSelector('.br-then .ed-body');
  const text = await page.locator('.br-snap').innerText(); for (const w of ['手沖計畫', '先準備', '買濾紙', '試喝會', '沖煮參數', '清單.txt', '有 1 樣上了鎖']) assert.ok(text.includes(w), `少了「${w}」`); assert.ok(!text.includes('不能外流'));
  await page.evaluate(async (id) => { const { store } = await import('/chizu/core/store.mjs'); store.update(id.task, { title: '買金屬濾網' }); store.update(id.note, { title: '改名了' }); }, id); await page.getByRole('tab', { name: '和現在比' }).click(); assert.equal(await page.getByRole('button', { name: '還原勾起來的' }).isDisabled(), true);
  await page.getByRole('checkbox', { name: '還原「買濾紙」' }).click(); await page.getByRole('button', { name: '看差別' }).first().click(); await page.waitForSelector('.br-what .hs-diff'); await page.getByRole('button', { name: /還原勾起來的 1 樣/ }).click(); await page.waitForFunction(async (id) => { const { store } = await import('/chizu/core/store.mjs'); return store.peek(id.task).title === '買濾紙' && store.peek(id.note).title === '改名了'; }, id);
  await page.evaluate((n) => { location.hash = '#/notes/' + n; }, id.note); await page.waitForTimeout(400); await page.getByRole('button', { name: '更多' }).first().click(); await page.getByRole('menuitem', { name: '看之前的快照' }).click(); await page.waitForSelector('.br-page .br-rows li'); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true); assert.deepEqual(page.errors, []);
}));
