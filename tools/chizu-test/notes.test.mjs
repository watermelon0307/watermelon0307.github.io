// 筆記的資料與工具：第一行當名字、草稿不留空殼、改名連結跟著改、合併拆分、上鎖真的加密、深度封存、匯出再匯入、修改前先給差異、壞掉的修得回來。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

await withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/settings' }); await page.waitForFunction(() => 'ready' in document.documentElement.dataset, null, { timeout: 30000 });
  await page.evaluate(async () => {
    const at = (p) => import('/chizu/' + p), N = '/modules/notes/'.slice(1);
    const [st, D, L, O, K, P, F, R, md, se, V] = await Promise.all([at('core/store.mjs'), at(N + 'data.mjs'), at(N + 'links.mjs'), at(N + 'ops.mjs'), at(N + 'lock.mjs'), at(N + 'pack.mjs'), at(N + 'files.mjs'), at('core/registry.mjs'), at('fmt/md.mjs'), at('core/search.mjs'), at('core/versions.mjs')]);
    Object.assign(window, { S: st.store, D, L, O, K, P, F, md, V, find: (q) => se.search(q, { kinds: ['note'] }), tool: (n, a, o) => R.runTool(n, a, { source: 'user', ...o }), previewOf: (n, a) => R.tools.get(n).preview(a), wait: (ms) => new Promise((r) => setTimeout(r, ms)) });
    window.add = (title, text, x = {}) => S.create('note', { type: 'block_document', title, tags: [], folderId: null, ...D.noteFields({ blocks: md.mdToBlocks(text, { keepTitle: true }).blocks }), ...x });
    window.text = (id) => (S.peek(id).blocks || []).map((b) => b.content).join('|');
  });
  const run = (fn, arg) => page.evaluate(fn, arg);

  await test('先寫再說：沒標題用第一行、沒位置進收件箱、附件變成圖片區塊；要的是哪一則會回網址', async () => {
    const r = await run(async () => { const a = await tool('create_note', { title: '', markdown: '想到一個點子\n\n- [ ] 查資料\n- [x] 問小安' }), b = await tool('create_note', { title: '帶附件', markdown: '說明', files: [{ id: 'blob_x', name: '照片.png', mime: 'image/png', size: 9 }] }), n = S.peek(a.ids[0]); return { name: D.nameOf(n), home: D.homeOf(n), todo: D.openTodos(n), open: a.open, id: n.id, kinds: S.peek(b.ids[0]).blocks.map((x) => x.type), excerpt: n.excerpt }; });
    assert.equal(r.name, '想到一個點子'); assert.equal(r.home, null); assert.deepEqual(r.todo, { left: 1, all: 2 }); assert.equal(r.open, '#/notes/' + r.id); assert.ok(r.kinds.includes('image')); assert.match(r.excerpt, /想到一個點子/);
    const e = await run(() => tool('create_note', {}).then(() => null, (x) => x.message)); assert.match(e, /要記什麼/);
  });

  await test('空白頁：還沒寫就離開不會留下空筆記，寫了一個字才存；寫了又清空也收掉', async () => {
    const r = await run(() => { const n = S.count('note'), id = D.startDraft({ tags: ['旅行'] }); D.writeNote(id, { blocks: [D.paragraph('')] }, {}); const blank = S.has(id); D.writeNote(id, { blocks: [D.paragraph('看海')] }, {}); const kept = S.has(id), name = D.nameOf(S.peek(id)), tags = S.peek(id).tags; D.writeNote(id, { blocks: [D.paragraph('')] }, {}); D.tidyUp(id); return { blank, kept, name, tags, left: S.count('note') - n }; });
    assert.deepEqual(r, { blank: false, kept: true, name: '看海', tags: ['旅行'], left: 0 });
  });

  await test('連結：反向連結與提到但沒連的；改名時別則的 [[ ]] 跟著改，一次復原全部回來', async () => {
    const r = await run(() => {
      const a = add('主城的光線', '先決定主光'), b = add('動線', '開場要配合 [[主城的光線]]。'), c = add('讀書', '這和主城的光線很像'), out = {};
      out.back = L.backlinksOf(a.id).map((x) => x.note.id === b.id); out.say = L.mentionsOf(a.id).map((x) => x.note.id === c.id);
      L.linkMention(c.id, L.mentionsOf(a.id)[0].at, '主城的光線'); out.linked = L.backlinksOf(a.id).length;
      O.rename(a.id, '主城的氣氛', '主城的光線'); out.after = [text(b.id), text(c.id), S.peek(a.id).title]; S.undo(); out.undone = [text(b.id), S.peek(a.id).title]; return out;
    });
    assert.deepEqual(r.back, [true]); assert.deepEqual(r.say, [true]); assert.equal(r.linked, 2);
    assert.match(r.after[0], /\[\[主城的氣氛\]\]/); assert.match(r.after[1], /\[\[主城的氣氛(\|主城的光線)?\]\]/); assert.equal(r.after[2], '主城的氣氛'); assert.match(r.undone[0], /\[\[主城的光線\]\]/); assert.equal(r.undone[1], '主城的光線');
  });

  await test('合併標出來源、原本的進垃圾桶；照標題拆開、原處留連結；都能一次復原', async () => {
    const r = await run(async () => {
      const a = add('甲', '甲的內容', { tags: ['一'] }), b = add('乙', '乙的內容', { tags: ['二'] }), m = await O.mergeNotes([a.id, b.id], { title: '甲乙' }), out = { body: text(m.id), tags: m.tags, from: S.peek(m.id).sources.map((x) => x.title), gone: [a, b].map((x) => !!S.peek(x.id).deletedAt) }; S.undo(); out.back = [a, b].map((x) => !S.peek(x.id).deletedAt); out.merged = S.has(m.id);
      const c = add('長的', '## 開場\n一\n\n## 結尾\n二'), made = await O.splitNote(c.id, { level: 2 }); out.parts = made.map((n) => [n.title, text(n.id)]); out.left = text(c.id); S.undo(); out.whole = text(c.id); return out;
    });
    assert.match(r.body, /甲的內容/); assert.match(r.body, /乙的內容/); assert.deepEqual(r.tags.sort(), ['一', '二']); assert.deepEqual(r.from, ['甲', '乙']); assert.deepEqual(r.gone, [true, true]); assert.deepEqual(r.back, [true, true]); assert.equal(r.merged, false);
    assert.deepEqual(r.parts, [['開場', '一'], ['結尾', '二']]); assert.match(r.left, /\[\[開場\]\]/); assert.match(r.whole, /開場\|一\|結尾\|二/);
  });

  await test('上鎖：存起來的沒有內容、搜尋與工具都看不到、舊版本清掉、密碼錯會說；打開改完重新加密，拿掉鎖變回來', async () => {
    const r = await run(async () => {
      const n = add('給自己的信', '祕密是藍色鯨魚'), out = {}, raw = () => JSON.stringify(S.peek(n.id)); await V.snapshot(n.id, '測試', { force: true }); await wait(400); out.before = (await find('藍色鯨魚')).length;
      await K.lockNote(n.id, 'pass1234'); await wait(500); out.raw = raw().includes('藍色鯨魚'); out.hits = (await find('藍色鯨魚')).length; out.versions = (await V.versionsOf(n.id)).length; out.title = D.nameOf(S.peek(n.id)); out.ai = await tool('get_note', { id: n.id }, { source: 'ai' }).then(() => 'read', (e) => e.message);
      out.wrong = await K.unlock(n.id, 'nope').then(() => null, (e) => e.message); out.open = (await K.unlock(n.id, 'pass1234')).blocks.map((b) => b.content).join();
      K.writeOpen(n.id, { blocks: [D.paragraph('改成紅色鯨魚')], title: '給未來的信' }); await K.closeNote(n.id); out.raw2 = raw().includes('紅色鯨魚'); out.title2 = S.peek(n.id).title; out.again = (await K.unlock(n.id, 'pass1234')).blocks[0].content; await K.removeLock(n.id); out.end = [text(n.id), S.peek(n.id).sealed, S.peek(n.id).title]; return out;
    });
    assert.equal(r.before, 1); assert.equal(r.raw, false); assert.equal(r.hits, 0); assert.equal(r.versions, 0); assert.equal(r.title, '給自己的信'); assert.notEqual(r.ai, 'read'); assert.match(r.wrong, /密碼不對/); assert.equal(r.open, '祕密是藍色鯨魚');
    assert.equal(r.raw2, false); assert.equal(r.title2, '給未來的信'); assert.equal(r.again, '改成紅色鯨魚'); assert.deepEqual(r.end, ['改成紅色鯨魚', null, '給未來的信']);
  });

  await test('深度封存收起來再打開，一個字都沒少；存成 Markdown 再讀回來，內容一樣', async () => {
    const r = await run(async () => {
      const src = '# 標題\n\n**粗體**與 [[別則]]\n\n- 一\n  - 二\n- [x] 做完\n\n| a | b |\n| --- | --- |\n| 1 | 2 |', n = add('很久以前', src), was = JSON.stringify(S.peek(n.id).blocks); await P.deepArchive([n.id]); const small = !S.peek(n.id).blocks?.length && S.peek(n.id).archived; await P.wakeUp(n.id); const same = JSON.stringify(S.peek(n.id).blocks) === was;
      const out = await F.markdownOf(n.id), { notes } = await F.importFiles([new File([out], '很久以前.md', { type: 'text/markdown' })], {}), again = await F.markdownOf(notes[0].id ?? notes[0]); return { small, same, out, again };
    });
    assert.ok(r.small); assert.ok(r.same); assert.match(r.out, /\*\*粗體\*\*/); assert.equal(r.again.replace(/^---[\s\S]*?---\n/, '').trim(), r.out.replace(/^---[\s\S]*?---\n/, '').trim());
  });

  await test('工具改筆記前先給差異、不會先動到；改完別的區塊編號不變；一段一段的增、改、搬', async () => {
    const r = await run(async () => {
      const n = add('週會', '第一段\n\n第二段\n\n- [ ] 訂場地'), ids = () => S.peek(n.id).blocks.map((b) => b.id), was = ids(), p = await previewOf('update_note', { id: n.id, markdown: '第一段\n\n第二段改過\n\n- [ ] 訂場地', add_tags: ['會議'] }), still = text(n.id);
      await tool('update_note', { id: n.id, markdown: '第一段\n\n第二段改過\n\n- [ ] 訂場地', add_tags: ['會議'] }); const now = ids(), out = { p, still, text: text(n.id), keep: [was[0] === now[0], was[2] === now[2]], tags: S.peek(n.id).tags };
      await tool('append_block', { id: '週會', markdown: '- [ ] 發信' }); await tool('update_block', { id: n.id, block: was[2], checked: true }); out.done = S.peek(n.id).blocks.find((b) => b.id === was[2]).checked; const last = ids().at(-1); await tool('move_block', { id: n.id, block: last, before: was[0] }); out.first = ids()[0] === last; out.bad = await tool('update_block', { id: n.id, block: 'nope', markdown: 'x' }).then(() => null, (e) => e.message); return out;
    });
    assert.equal(r.still, '第一段|第二段|訂場地'); assert.ok(r.p.changes.some((c) => c.field === '改寫')); assert.ok(r.p.changes.some((c) => c.field === '標籤')); assert.equal(r.text, '第一段|第二段改過|訂場地'); assert.deepEqual(r.keep, [true, true]); assert.deepEqual(r.tags, ['會議']); assert.equal(r.done, true); assert.equal(r.first, true); assert.match(r.bad, /找不到那一塊/);
  });

  await test('找重複、修壞掉的、資料夾：同樣的抓得到，讀得懂的留下來，刪掉資料夾筆記回收件箱', async () => {
    const r = await run(async () => {
      const long = '這一段內容夠長，兩則都一樣，用來看會不會被當成重複的筆記，真的一模一樣。', a = add('讀書心得', long), b = add('讀書心得 副本', long), g = await O.findDupes(), out = { dupe: g.some((x) => [a.id, b.id].every((id) => JSON.stringify(x).includes(id))) };
      const bad = S.create('note', { title: '壞掉', blocks: [{ id: 'ok1', type: 'paragraph', content: '還讀得到' }, null, { type: 'paragraph' }, '亂掉的'] }); out.broken = O.isBroken(S.peek(bad.id)); await O.repair(bad.id); out.fixed = !O.isBroken(S.peek(bad.id)) && text(bad.id).includes('還讀得到');
      const odd = S.create('note', { title: '別的格式', blocks: [{ id: 'o1', type: 'paragraph', content: { text: '撈得出來' } }, { id: 'o2', type: 'paragraph', content: [{ insert: '一半' }, { insert: '一半' }] }, { id: 'o3', type: 'paragraph', content: { a: {} } }] }); out.odd = O.isBroken(S.peek(odd.id)); await O.repair(odd.id); out.words = S.peek(odd.id).blocks.map((b) => b.content);
      const f = D.makeFolder('工作'), c = D.makeFolder('會議', f.id), n = add('在裡面', 'x', { folderId: c.id }); out.path = D.folderPath(c.id); S.remove([f.id, c.id]); out.home = D.homeOf(S.peek(n.id)); return out;
    });
    assert.deepEqual(r, { dupe: true, broken: true, fixed: true, odd: true, words: ['撈得出來', '一半一半', ''], path: '工作 / 會議', home: null });
  });

  await test('整段沒有跑出錯誤', () => { assert.deepEqual(page.errors, []); });
});
