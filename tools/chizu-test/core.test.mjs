// 核心資料層：物件、復原、檔案、版本、金鑰、工具權限、網址。全部在真的瀏覽器裡跑（要用到 IndexedDB 與 WebCrypto）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, waitForModuleState } from './browser.mjs';

await withBrowser(async ({ open }) => {
  const blank = '/chizu/DEV.md';                                                    // 隨便一個同源頁面，不載入芝芝的畫面
  const page = await open({ size: 'desktop', path: blank });
  const mod = (p) => `/chizu/core/${p}.mjs`;
  const run = (fn, arg) => page.evaluate(fn, arg);

  await test('建立、修改、刪除、放回', async () => {
    const r = await run(async (m) => {
      const { store, ready } = await import(m.store); await ready;
      const a = store.create('task', { title: '買牛奶' }), id = a.id;
      store.update(id, { title: '買燕麥奶', tags: ['採買'] });
      const v2 = store.peek(id); store.remove(id);
      const live = store.all('task').length, dead = store.all('task', { trash: true }).length; store.restore(id);
      return { id, kind: a.kind, v: v2.version, title: v2.title, frozen: a.title, live, dead, back: store.all('task').length };
    }, { store: mod('store') });
    assert.match(r.id, /^task_[0-9A-Z]{26}$/); assert.equal(r.title, '買燕麥奶'); assert.equal(r.v, 2);
    assert.equal(r.frozen, '買牛奶', '拿到的舊物件不該被改掉'); assert.equal(r.live, 0); assert.equal(r.dead, 1); assert.equal(r.back, 1);
  });

  await test('一筆交易就是一步復原；中途出錯整筆退回', async () => {
    const r = await run(async (m) => {
      const { store } = await import(m.store); const n0 = store.count('note');
      store.tx('一次建三篇', () => { for (let i = 0; i < 3; i++) store.create('note', { title: 'n' + i }); });
      const n1 = store.count('note'); const label = store.undo(); const n2 = store.count('note'); store.redo(); const n3 = store.count('note');
      let err = ''; try { store.tx('壞掉', () => { store.create('note', { title: 'x' }); throw new Error('故意'); }); } catch (e) { err = e.message; }
      return { n0, n1, n2, n3, n4: store.count('note'), label, err };
    }, { store: mod('store') });
    assert.deepEqual([r.n1 - r.n0, r.n2 - r.n0, r.n3 - r.n0, r.n4 - r.n0], [3, 0, 3, 3]); assert.equal(r.label, '一次建三篇'); assert.equal(r.err, '故意');
  });

  await test('復原只還原那一步動過的欄位，後來改的留著', async () => {
    const r = await run(async (m) => {
      const { store } = await import(m.store); const id = store.create('note', { title: '甲', color: '#111111' }).id;
      store.update(id, { title: '乙' }); const step = store.lastTx; store.update(id, { color: '#222222' });
      store.undoStep(step); return store.peek(id);
    }, { store: mod('store') });
    assert.equal(r.title, '甲'); assert.equal(r.color, '#222222');
  });

  await test('連續打字併成一步', async () => {
    const r = await run(async (m) => {
      const { store } = await import(m.store); const id = store.create('note', { title: '' }).id, before = store.history().length;
      for (const t of ['今', '今天', '今天很', '今天很好']) store.update(id, { title: t }, { merge: 'title:' + id });
      const added = store.history().length - before; store.undo(); return { added, title: store.peek(id).title };
    }, { store: mod('store') });
    assert.equal(r.added, 1); assert.equal(r.title, '');
  });

  await test('關聯會雙向看得到，刪掉的對象不出現', async () => {
    const r = await run(async (m) => {
      const { store } = await import(m.store); const a = store.create('note', { title: 'A' }).id, b = store.create('task', { title: 'B' }).id;
      store.link(a, b, '拆成待辦'); store.link(a, b, '拆成待辦'); const out = store.linksOf(a), inn = store.linksOf(b);
      store.remove(b); const gone = store.linksOf(a).length; store.restore(b); store.unlink(b, a); return { out, inn, gone, after: store.linksOf(a).length };
    }, { store: mod('store') });
    assert.equal(r.out.length, 1); assert.equal(r.out[0].rel, '拆成待辦'); assert.equal(r.inn[0].dir, 'in'); assert.equal(r.gone, 0); assert.equal(r.after, 0);
  });

  await test('重新整理後資料還在；另一個分頁會同步', async () => {
    const id = await run(async (m) => { const { store } = await import(m.store); const o = store.create('note', { title: '要留下來的' }); await store.flush(); return o.id; }, { store: mod('store') });
    const other = await page.context().newPage(); await other.goto(page.url());
    const seen = await other.evaluate(async ([m, i]) => { const { store, ready } = await import(m); await ready; return store.peek(i)?.title; }, [mod('store'), id]);
    assert.equal(seen, '要留下來的');
    await other.evaluate(async ([m, i]) => { const { store } = await import(m); store.update(i, { title: '在別的分頁改的' }); await store.flush(); }, [mod('store'), id]);
    await waitForModuleState(page, mod('store'), ({mod, arg}) => mod.store.peek(arg)?.title === '在別的分頁改的', id);
    const undone = await run(async ([m, i]) => { const { store } = await import(m); return store.history().some((h) => h.label.includes('別的')) || store.peek(i).title; }, [mod('store'), id]);
    assert.equal(undone, '在別的分頁改的'); await other.close();
  });

  await test('檔案另外存，物件只記編號', async () => {
    const r = await run(async (m) => {
      const { blobs, blobIdsIn } = await import(m); const id = await blobs.put(new Blob(['起司'], { type: 'text/plain' }), { name: 'a.txt' });
      const rec = await blobs.get(id), url = await blobs.url(id), text = await (await fetch(url)).text(); const ids = [...blobIdsIn({ a: [{ b: id }], c: 'blob_nope' })];
      await blobs.remove(id); return { id, name: rec.name, size: rec.size, text, ids, gone: await blobs.get(id) };
    }, mod('blobs'));
    assert.equal(r.text, '起司'); assert.equal(r.size, 6); assert.deepEqual(r.ids, [r.id]); assert.equal(r.gone, undefined);
  });

  await test('時光機：留快照、回到之前、可以再復原', async () => {
    const r = await run(async (m) => {
      const { store } = await import(m.store), v = await import(m.versions); const id = store.create('note', { title: '第一版', blocks: [{ id: 'b_1', type: 'paragraph', content: '舊' }] }).id;
      const k = await v.snapshot(id, '測試'), again = await v.snapshot(id, '測試'); store.update(id, { title: '第二版', blocks: [] });
      await v.restoreVersion(id, k); const back = store.peek(id); const list = await v.versionsOf(id); store.undo(); return { k, again, title: back.title, blocks: back.blocks.length, n: list.length, undone: store.peek(id).title };
    }, { store: mod('store'), versions: mod('versions') });
    assert.ok(r.k); assert.equal(r.again, null, '十分鐘內不重複留'); assert.equal(r.title, '第一版'); assert.equal(r.blocks, 1); assert.equal(r.n, 2); assert.equal(r.undone, '第二版');
  });

  await test('金鑰：加密存放、限制主機、日誌遮蔽', async () => {
    const r = await run(async (m) => {
      const { secrets } = await import(m.secrets), { db } = await import(m.db); await secrets.set('github', 'ghp_abcdefghijklmnop1234', { hosts: ['api.github.com'] });
      const raw = JSON.stringify(await db.kvGet('secrets.v1'), (k, v) => (v instanceof ArrayBuffer ? [...new Uint8Array(v)].map((c) => String.fromCharCode(c)).join('') : v));
      const list = await secrets.list(), use = await secrets.use('github', 'api.github.com'); let denied = ''; try { await secrets.use('github', 'evil.example'); } catch (e) { denied = e.message; }
      let evil2 = ''; try { await secrets.use('github', 'xapi.github.com.evil.example'); } catch (e) { evil2 = e.message; }
      const filled = await secrets.fill('Bearer {{secret:github}}', 'api.github.com'), red = secrets.redact({ url: 'https://x/?k=ghp_abcdefghijklmnop1234', headers: { Authorization: 'Bearer abcdefghijklmnopqrst' }, note: '一般文字' });
      return { leak: raw.includes('abcdefghijklmnop'), list, use, denied, evil2, filled, red };
    }, { secrets: mod('secrets'), db: mod('db') });
    assert.equal(r.leak, false); assert.equal(r.use, 'ghp_abcdefghijklmnop1234'); assert.match(r.denied, /沒有允許送到/); assert.match(r.evil2, /沒有允許/); assert.equal(r.filled, 'Bearer ghp_abcdefghijklmnop1234');
    assert.ok(!JSON.stringify(r.list).includes('abcdefgh')); assert.ok(!JSON.stringify(r.red).includes('abcdefgh')); assert.equal(r.red.note, '一般文字');
  });

  await test('先開啟的頁面會收到後到模組的啟用狀態，保留停用設定', async () => {
    const states = await run(async ({ lib, registry }) => {
      const { computed } = await import(lib), { defineModule, isOn, setOn } = await import(registry);
      const id = 'delayed', hidden = 'delayed-hidden', off = 'delayed-disabled';
      setOn(off, false);
      const links = computed(() => [isOn(id), isOn(hidden), isOn(off)]);
      const before = links.value;
      defineModule({ id });
      defineModule({ id: hidden, hidden: true });
      defineModule({ id: off });
      const loaded = links.value;
      setOn(id, false);
      setOn(off, true);
      const changed = links.value;
      setOn(id, true);
      return [before, loaded, changed];
    }, { lib: mod('lib'), registry: mod('registry') });
    assert.deepEqual(states, [[false, false, false], [true, false, false], [false, false, true]]);
  });

  await test('工具：參數檢查、權限分級、大量操作一定先問、可復原', async () => {
    const r = await run(async (m) => {
      const { store } = await import(m.store), R = await import(m.registry), out = {};
      R.defineModule({ id: 'demo', name: '示範', group: 'core', tools: [
        { name: 'demo_add', title: '新增示範', perm: 'create', params: { type: 'object', required: ['title'], properties: { title: { type: 'string', title: '名稱' }, n: { type: 'integer', default: 1 } } }, run: ({ title, n }) => { const o = store.create('demo', { title, n }); return { message: '好了', ids: [o.id] }; } },
        { name: 'demo_many', title: '新增很多', perm: 'create', bulk: (a) => a.n, params: { type: 'object', properties: { n: { type: 'integer' } } }, run: () => ({ message: 'ok' }) },
        { name: 'demo_del', title: '刪除示範', perm: 'delete', params: { type: 'object', properties: { id: { type: 'string' } } }, preview: () => '會刪掉一筆', run: ({ id }) => { store.remove(id); } }
      ] });
      const add = await R.runTool('demo_add', { title: '起司', n: '3' }, { source: 'ai' }); out.n = store.peek(add.ids[0]).n; out.undo = !!add.undoId;
      try { await R.runTool('demo_add', {}, { source: 'ai' }); } catch (e) { out.missing = e.message; }
      try { await R.runTool('demo_del', { id: add.ids[0] }, { source: 'ai' }); } catch (e) { out.needAsk = e.message; }
      let asked = null; try { await R.runTool('demo_del', { id: add.ids[0] }, { source: 'ai', confirm: async (i) => { asked = i.preview; return false; } }); } catch (e) { out.refused = e.message; } out.asked = asked; out.alive = !store.peek(add.ids[0]).deletedAt;
      let many = 0; await R.runTool('demo_many', { n: 6 }, { source: 'ai', confirm: async () => { many++; return true; } }); await R.runTool('demo_many', { n: 2 }, { source: 'ai', confirm: async () => { many++; return true; } }); out.many = many;
      await R.runTool('demo_del', { id: add.ids[0] }, { source: 'user' }); out.byUser = !!store.peek(add.ids[0]).deletedAt;
      R.setOn('demo', false); try { await R.runTool('demo_add', { title: 'x' }); } catch (e) { out.off = e.message; } out.hidden = !R.toolList().some((t) => t.name === 'demo_add'); R.setOn('demo', true);
      out.log = R.toolLog.value.map((l) => [l.tool, l.ok]); return out;
    }, { store: mod('store'), registry: mod('registry') });
    assert.equal(r.n, 3, '字串數字要轉好'); assert.ok(r.undo); assert.match(r.missing, /少了「名稱」/); assert.match(r.needAsk, /需要你確認/); assert.equal(r.asked, '會刪掉一筆'); assert.match(r.refused, /不執行/); assert.ok(r.alive);
    assert.equal(r.many, 1); assert.ok(r.byUser); assert.match(r.off, /關閉/); assert.ok(r.hidden); assert.ok(r.log.length >= 5);
  });

  await test('網址：解析、組合、分頁', async () => {
    const r = await run(async (m) => {
      const x = await import(m); const a = x.parseHash('#/notes/note_1/%E8%B5%B7%E5%8F%B8?view=card&q=a%26b'), l = x.link('notes', ['note 1'], { q: 'a&b', empty: '' });
      x.go('#/calendar/week'); await new Promise((r) => setTimeout(r, 50)); const one = x.route.value.id; x.go('#/tasks', { tab: true }); await new Promise((r) => setTimeout(r, 50));
      const n = x.tabs.value.length, first = x.tabs.value[0].id; x.switchTab(first); await new Promise((r) => setTimeout(r, 50)); const back = x.route.value.id; x.closeTab(x.tabs.value[1].id); return { a, l, one, n, back, left: x.tabs.value.length };
    }, mod('router'));
    assert.deepEqual(r.a.path, ['note_1', '起司']); assert.deepEqual(r.a.query, { view: 'card', q: 'a&b' }); assert.equal(r.l, '#/notes/note%201?q=a%26b'); assert.equal(r.one, 'calendar'); assert.equal(r.n, 2); assert.equal(r.back, 'calendar'); assert.equal(r.left, 1);
  });

  await test('沒有資料庫時改用暫存，並說得出來', async () => {
    const p = await open({ size: 'desktop', path: blank, init: () => { Object.defineProperty(window, 'indexedDB', { get() { throw new Error('blocked'); } }); } });
    const r = await p.evaluate(async (m) => { const { store, ready } = await import(m); await ready; const o = store.create('note', { title: '暫時的' }); await store.flush(); return { t: store.isTemporary(), n: store.peek(o.id).title }; }, mod('store'));
    assert.equal(r.t, true); assert.equal(r.n, '暫時的');
  });

  await test('兩千筆資料：建立、列出、存檔都夠快', async () => {
    const r = await run(async (m) => {
      const { store } = await import(m); const t0 = performance.now(); const ids = store.tx('大量', () => Array.from({ length: 2000 }, (_, i) => store.create('perf', { title: 'p' + i }).id)); const t1 = performance.now(); store.all('perf').filter((o) => o.title.endsWith('9')); const t2 = performance.now(); await store.flush(); const t3 = performance.now(); store.undo(); await store.flush();
      return { create: t1 - t0, list: t2 - t1, save: t3 - t2, n: ids.length, left: store.count('perf') };
    }, mod('store'));
    console.log('  2,000 筆：建立', Math.round(r.create), 'ms／列出', Math.round(r.list), 'ms／存檔', Math.round(r.save), 'ms'); assert.equal(r.left, 0); assert.ok(r.create < 1500 && r.list < 120 && r.save < 4000);
  });

  await test('全程沒有錯誤訊息', () => assert.deepEqual(page.errors, []));
});
