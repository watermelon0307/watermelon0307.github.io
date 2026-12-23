// 搬進來、帶走：每一種匯入都先預覽、重複匯入不會變兩份、可以整批收回；匯出的檔案讀得回來。
import test from 'node:test';
import assert from 'node:assert/strict';
import './connect-fake.mjs';
import { store, ready } from '../../chizu/core/store.mjs';
import { blobs } from '../../chizu/core/blobs.mjs';
import { defineCoreKinds } from '../../chizu/core/kinds.mjs';
import { defineKind } from '../../chizu/core/registry.mjs';
import { zip } from '../../chizu/fmt/zip.mjs';
import { readFrom, plan, commit, undoImport, imports, guessSource } from '../../chizu/sync/intake/index.mjs';
import { packAll, packMarkdown, packICS, packCSV } from '../../chizu/sync/pack.mjs';
import { openFile, compare, restore } from '../../chizu/sync/restore.mjs';
await ready; defineCoreKinds(); defineKind({ kind: 'conflict', name: '衝突', linkable: false });

const file = (data, name) => new File([data], name, { lastModified: Date.UTC(2026, 4, 1) }), zipFile = (files, name = '匯出.zip') => file(zip(files), name), PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0, 0, 13, 1, 2, 3]);
const all = (kind) => store.all(kind), titles = (kind) => all(kind).map((o) => o.title).sort(), text = (n) => JSON.stringify(n.blocks);
/** 匯入 → 再匯入一次不會多 → 整批收回 */
const wipe = async () => { for (const e of await imports()) await undoImport(e.id); await store.destroy(store.everything().concat(store.everything({ trash: true })).map((o) => o.id)); };
async function round(id, files, check, opts) { try { await once(id, files, check, opts); } finally { await wipe(); } }
async function once(id, files, check, opts) {
  const b = await readFrom(id, files, opts), p = await plan(b); assert.ok(p.total > 0); assert.ok(p.samples.length); const r = await commit(b, p); assert.equal(r.n, p.total); const n = store.everything().length; await check(b, p);
  const p2 = await plan(await readFrom(id, files, opts)); assert.deepEqual([p2.fresh.length, p2.update.length, p2.lift.length], [0, 0, 0], id + ' 再匯入一次'); assert.equal(p2.same, p.total); assert.equal(store.everything().length, n);
  const u = await undoImport(r.id); assert.ok(u.removed > 0); assert.equal(all('note').length + all('event').length + all('record').length, 0, id + ' 收回'); assert.ok(!(await imports()).some((x) => x.id === r.id));
}
const A = 'a'.repeat(32), B = 'b'.repeat(32), C = 'c'.repeat(32), D = 'd'.repeat(32), E = 'e'.repeat(32);
test('Notion：頁面、同名的兩頁、連結、圖片；資料庫變成真的資料庫', () => round('notion', [zipFile({ 'Export.zip': zip({
  [`首頁 ${A}.md`]: `# 首頁\n\n去看 [會議](%E9%A6%96%E9%A0%81%20${A}/%E6%9C%83%E8%AD%B0%20${C}.md)\n\n![圖](%E9%A6%96%E9%A0%81%20${A}/pic.png)\n`, [`首頁 ${A}/會議 ${B}.md`]: '# 會議\n\n第一場\n', [`首頁 ${A}/會議 ${C}.md`]: '# 會議\n\n第二場\n', [`首頁 ${A}/pic.png`]: PNG,
  [`書單 ${D}.csv`]: '名稱,狀態\n小王子,讀完', [`書單 ${D}_all.csv`]: '名稱,狀態,分數\n小王子,讀完,5\n海邊的卡夫卡,在讀,4\n', [`書單 ${D}/小王子 ${E}.md`]: '# 小王子\n\n狀態: 讀完\n分數: 5\n\n狐狸說的那段話\n', [`書單 ${D}/海邊的卡夫卡 ${'f'.repeat(32)}.md`]: '# 海邊的卡夫卡\n\n狀態: 在讀\n' }) })], async () => {
  assert.deepEqual(titles('note'), ['小王子', '會議', '會議 2', '首頁']); const home = all('note').find((n) => n.title === '首頁'), second = all('note').find((n) => text(n).includes('第二場')); assert.ok(text(home).includes(second.title), '連結要指到對的那一頁'); assert.ok(!/[0-9a-f]{32}/.test(text(home)));
  const img = home.blocks.find((x) => x.type === 'image'); assert.equal((await blobs.get(img.blobId)).size, PNG.length); const col = all('collection')[0]; assert.equal(col.title, '書單'); assert.deepEqual(col.fields.map((f) => f.name), ['狀態', '分數']); assert.equal(all('record').length, 2); const r = all('record').find((x) => x.title === '小王子'); assert.equal(r.props[col.fields[1].id], 5); assert.equal(store.get(r.links[0].to).title, '小王子'); assert.ok(!text(store.get(r.links[0].to)).includes('分數'));
}));
test('Obsidian 資料夾：Frontmatter、連結、附件、層級；原文留著，匯出一字不差', async () => {
  const files = { '日記/五月.md': '---\ntags: [生活, 咖啡]\nmood: 好\n---\n去找 [[小安|安]]\n\n![[附件/a.png]]\n\n%%只有自己看得到%%\n', '小安.md': '朋友   \n', '附件/a.png': PNG }, list = Object.entries(files).map(([p, d]) => Object.defineProperty(file(d, p.split('/').pop()), 'webkitRelativePath', { value: '我的庫/' + p }));
  await round('obsidian', list, async () => { const n = all('note').find((x) => x.title === '五月'); assert.deepEqual(n.tags, ['生活', '咖啡']); assert.equal(n.customProperties.mood, '好'); assert.equal(store.get(n.folderId).title, '日記'); assert.ok(n.links.some((l) => store.get(l.to)?.title === '小安')); const { unzip } = await import('../../chizu/fmt/zip.mjs'), out = unzip(new Uint8Array(await (await packMarkdown()).blob.arrayBuffer())), of = (s) => new TextDecoder().decode(out[Object.keys(out).find((k) => k.endsWith(s))]); assert.equal(of('五月.md'), files['日記/五月.md']); assert.equal(of('小安.md'), files['小安.md']); assert.ok(Object.keys(out).some((k) => k.endsWith('a.png'))); });
});
test('Logseq：待辦、屬性、引用的段落、日誌、命名空間', () => round('logseq', [zipFile({ 'g/pages/讀書.md': 'tags:: 學習\n\n- TODO 看第三章\n  id:: 11111111-1111-1111-1111-111111111111\n- DONE 看第二章\n\t- 重點 [[小安]]\n', 'g/pages/專案___主城.md': '- 參考 ((11111111-1111-1111-1111-111111111111))\n', 'g/journals/2026_05_01.md': '- 今天 ![圖](../assets/a.png)\n', 'g/assets/a.png': PNG, 'g/logseq/config.edn': '{}' })], () => {
  const n = all('note').find((x) => x.title === '讀書'); assert.deepEqual(n.tags, ['學習']); assert.deepEqual(n.blocks.slice(0, 2).map((x) => [x.type, x.checked]), [['checkbox', false], ['checkbox', true]]); assert.ok(!text(n).includes('id::')); assert.ok(text(all('note').find((x) => x.title === '主城')).includes('看第三章')); const j = all('note').find((x) => x.title === '2026-05-01'); assert.ok(j.blocks.some((x) => x.blobId) || text(j).includes('blob_'));
}));
test('幕布 OPML、Google Keep、行事曆、CSV', async () => {
  await round('mubu', [file('<?xml version="1.0"?><opml version="2.0"><head><title>旅行</title></head><body><outline text="行李" _note="別忘了"><outline text="護照 &amp; 簽證"/></outline></body></opml>', '旅行.opml')], () => { const n = all('note')[0]; assert.equal(n.title, '旅行'); assert.ok(/行李.*別忘了.*護照/.test(text(n))); });
  await round('keep', [zipFile({ 'Takeout/Keep/a.json': JSON.stringify({ title: '買菜', listContent: [{ text: '牛奶', isChecked: true }, { text: '蛋', isChecked: false }], labels: [{ name: '生活' }], isPinned: true, createdTimestampUsec: 1777593600000000, userEditedTimestampUsec: 1777593700000000, attachments: [{ filePath: 'x.jpeg', mimetype: 'image/jpeg' }] }), 'Takeout/Keep/x.jpg': PNG, 'Takeout/Keep/b.json': JSON.stringify({ title: '', textContent: '丟掉的', isTrashed: true, userEditedTimestampUsec: 1 }) })], (b) => { const n = all('note')[0]; assert.equal(all('note').length, 1); assert.deepEqual([n.title, n.pinned, n.tags[0], n.createdAt.slice(0, 10)], ['買菜', true, '生活', '2026-05-01']); assert.deepEqual(n.blocks.map((x) => x.type), ['checkbox', 'checkbox', 'image']); assert.equal(b.warnings.length, 1); });
  await round('ics', [file('BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:x1@a\r\nDTSTART:20260501T010000Z\r\nDTEND:20260501T020000Z\r\nSUMMARY:開會\r\nRRULE:FREQ=WEEKLY;COUNT=3\r\nEXDATE:20260508T010000Z\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n', 'a.ics')], () => { const e = all('event')[0]; assert.equal(e.title, '開會'); assert.equal(e.recurrence.freq, 'weekly'); assert.ok(e.exceptionDates.length); });
  await round('csv', [file('名稱,金額,日期\n咖啡,120,2026-05-01\n咖啡,120,2026-05-01\n書,350,2026-05-02\n', '花費.csv')], () => { assert.equal(all('record').length, 3, '一樣的兩列都要在'); assert.equal(all('collection')[0].title, '花費'); });
});
test('flomo、Memos、餘溫', async () => {
  await round('flomo', [file('<html><body><div class="memo"><div class="time">2026-05-01 09:00:00</div><div class="content"><p>#靈感 早上的光很好看</p></div><div class="files"></div></div></body></html>', 'flomo.html')], () => { assert.deepEqual(all('note')[0].tags, ['靈感']); });
  await round('memos', [file(JSON.stringify([{ name: 'memos/1', content: '買牛奶 #生活', createTime: '2026-05-01T08:00:00Z' }]), 'memos.json')], () => { assert.deepEqual(all('note')[0].tags, ['生活']); });
  localStorage.setItem('warmth.notes', JSON.stringify({ v: 2, folders: [{ id: 'f1', name: '工作' }], notes: [{ id: 'n1', title: '週會', folder: 'f1', lock: false, del: 0, arch: false, tags: [], made: 1777593600000, at: 1777593600000, blocks: [{ id: 'a', t: 'h2', v: '結論' }, { id: 'b', t: 'todo', v: '寄信', d: true }, { id: 'c', t: 'draw', strokes: [] }] }, { id: 'n2', title: '上鎖的', lock: true, del: 0, blocks: [{ t: 'p', v: '不能讀' }] }] })); localStorage.setItem('warmth.diary', JSON.stringify({ v: 1, books: [{ id: 'k1', title: '日常', created: 1777593600000, pages: [{ id: 'p1', items: [{ k: 'text', t: '雨停了', y: 1 }] }] }, { id: 'k2', title: '祕密', vault: {}, pages: [] }] }));
  const kept = localStorage.getItem('warmth.notes'); await round('warmth', [], (b) => { assert.deepEqual(titles('note'), ['日常', '週會']); assert.ok(!JSON.stringify(b.objects).includes('不能讀')); assert.ok(b.warnings.some((w) => w.includes('2 個上鎖'))); assert.equal(store.get(all('note').find((n) => n.title === '週會').folderId).title, '工作'); }); assert.equal(localStorage.getItem('warmth.notes'), kept, '餘溫的資料不能動');
});
test('來源更新過再匯入：沒動過的跟著更新，自己改過的不蓋掉', async () => {
  const v = (a, b) => [file(a, 'a.md'), file(b, 'b.md')]; const b1 = await readFrom('markdown', v('一\n', '二\n')); await commit(b1, await plan(b1)); const mine = all('note').find((n) => n.title === 'b'); store.update(mine.id, { title: 'b', tags: ['我加的'] });
  const b2 = await readFrom('markdown', v('一改\n', '二改\n')), p = await plan(b2); assert.deepEqual(p.update.map((o) => o.title), ['a']); await commit(b2, p); assert.ok(text(all('note').find((n) => n.title === 'a')).includes('一改')); assert.ok(!text(store.get(mine.id)).includes('二改')); await store.destroy(store.everything().map((o) => o.id));
});
test('一個檔：加密、打開、比對、還原；私密的要有密語才會放進去；格式和自動化的備份互通', async () => {
  const id = await blobs.put(new Blob([PNG], { type: 'image/png' }), { name: '貓.png' }), n = store.create('note', { title: '日記', blocks: [{ id: 'b_1', type: 'image', blobId: id }] }), t = store.create('task', { title: '洗碗' }), h = store.create('health', { title: '體重', value: 50 }), c = store.create('note', { title: '會被改' });
  const open = await packAll(); assert.match(open.name, /\.zip$/); assert.equal(open.hidden, 1); await assert.rejects(packAll({ secret: true }), /通關密語/); const shut = await packAll({ secret: true, password: '冰箱裡有起司喔' }); assert.match(shut.name, /\.chizu$/); assert.ok(!(await shut.blob.text()).includes('日記')); await assert.rejects(openFile(shut.blob), (e) => e.code === 'locked'); await assert.rejects(openFile(shut.blob, { password: '錯的密語喔喔' }), /不對/);
  await store.destroy([n.id, h.id]); await blobs.remove(id); store.remove(t.id); store.update(c.id, { title: '改過了' }); const pack = await openFile(shut.blob, { password: '冰箱裡有起司喔' }), d = compare(pack); assert.deepEqual([d.missing.length, d.trashed.length, d.changed.length, d.changed[0].newer], [2, 1, 1, true]);
  const r = await restore(pack); assert.deepEqual([r.back, r.changed, r.files], [3, 0, 1]); assert.equal(store.get(c.id).title, '改過了', '沒選就不動'); assert.equal((await blobs.get(id)).size, PNG.length); await restore(pack, { ids: [c.id] }); assert.equal(store.get(c.id).title, '會被改'); store.undoStep(store.lastTx); assert.equal(store.get(c.id).title, '改過了');
  const { restoreBackup } = await import('../../chizu/flow/nodes/backup.mjs'); await store.destroy([n.id]); assert.equal((await restoreBackup(open.blob)).objects, 1); assert.equal(await guessSource(new File([open.blob], 'x.zip')), 'chizu'); await assert.rejects(openFile(new File(['abc'], 'x.txt')), /不是芝芝/);
  store.create('event', { title: '開會', startAt: '2026-05-01T09:00:00+08:00', endAt: '2026-05-01T10:00:00+08:00' }); assert.match(await (await packICS()).blob.text(), /SUMMARY:開會/); assert.equal((await packCSV()).files, 2); await store.destroy(store.everything().concat(store.everything({ trash: true })).map((o) => o.id)); await assert.rejects(packAll(), /還沒有內容/);
});
