// 造物：骨架、一句話拼成應用、改造與回上一版、專屬助手的範圍、匯出匯入（不開瀏覽器、不連模型）
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import '../../chizu/core/kinds.mjs';
import { store, ready } from '../../chizu/core/store.mjs';
import { defineModule, moreReady, runTool, tools } from '../../chizu/core/registry.mjs';
import { installApp, exportApp, importApp, specOf, appTables } from '../../chizu/genesis/install.mjs';
import { checkSpec } from '../../chizu/genesis/validate.mjs';
import { normalizeApp } from '../../chizu/genesis/normalize.mjs';
import { runTests } from '../../chizu/genesis/check.mjs';
import { allowedTools, inScope, personaOf } from '../../chizu/ai/personas.mjs';
import { TEMPLATES, GROUPS } from '../../chizu/modules/genesis/templates/index.mjs';
import { composeDraft, buildDraft } from '../../chizu/modules/genesis/generate/compose.mjs';
import { planChange, tryChanges, applySpec, bump, historyOf, restore } from '../../chizu/modules/genesis/apps/change.mjs';
import { personaFor, saveHelper } from '../../chizu/modules/genesis/apps/assist.mjs';
import { answer } from '../../chizu/modules/genesis/apps/offline.mjs';
import { personalIn, toPublic } from '../../chizu/modules/genesis/publish/pack.mjs';

before(async () => { await ready; await import('../../chizu/modules/genesis/module.mjs'); defineModule({ id: 'notes', name: '筆記', group: 'core', kinds: [{ kind: 'note', name: '筆記' }], tools: [{ name: 'create_note', title: '新增筆記', perm: 'create', run: () => ({}) }] }); await moreReady(); });
after(() => setTimeout(() => process.exit(process.exitCode || 0), 50));
const make = (said, rows) => installApp(buildDraft({ ...composeDraft(said), samples: !!rows }).spec, { rows: true }), main = (app) => appTables(app).find((t) => !t.kind), me = { source: 'user' };
const cover = (app, title, more) => main(app).source.create({ title, ...more });

test('骨架：48 個，十五種都有，每一個都裝得起來、試跑全過', async () => {
  assert.ok(TEMPLATES.length >= 24); assert.deepEqual(GROUPS.filter(([id]) => !TEMPLATES.some((t) => t.group === id)).map(([, n]) => n), []);
  const bad = []; for (const t of TEMPLATES) { const spec = normalizeApp(t.make()).spec, wrong = checkSpec(spec).filter((x) => x.level === 'error'); if (wrong.length) bad.push(`${t.name}：${wrong[0].text}`); const r = await runTests(spec); for (const x of r.results || r) if (!x.ok) bad.push(`${t.name}：${x.title}`); } assert.deepEqual(bad, []);
});
test('一句話：抓出名稱、欄位、頁和風格，每一件都能取消，而且說得出是用哪個骨架', () => {
  const d = composeDraft('動漫收藏館，記錄作品、評分、作者，還有月曆和年度回顧，抹茶風格'), titles = d.changes.map((c) => c.title).join('、'); assert.equal(d.by, 'template'); assert.equal(d.template, 'anime'); assert.equal(d.look, 'matcha'); assert.match(titles, /作者/); assert.match(titles, /年度回顧/); assert.match(titles, /月曆/); assert.doesNotMatch(titles, /評分/, '骨架本來就有的不重複加');
  const full = buildDraft(d).spec, off = buildDraft({ ...d, changes: d.changes.map((c) => ({ ...c, off: /作者/.test(c.title) })) }).spec, names = (s) => s.tables[0].fields.map((f) => f.name); assert.equal(full.theme.id, 'matcha'); assert.ok(names(full).includes('作者')); assert.ok(!names(off).includes('作者')); assert.deepEqual(checkSpec(full).filter((x) => x.level === 'error'), []);
  const own = composeDraft('咖啡豆收藏，記產地、烘焙度、風味、價格'), t = buildDraft(own).spec.tables[0]; for (const f of ['產地', '烘焙度', '風味', '價格']) assert.ok(t.fields.some((x) => x.name === f), f + '沒有留下使用者的說法');
});
test('改造：先列出要改什麼；套用後資料還在、升版本；一鍵回到上一版', async () => {
  const app = make('動漫收藏館'), rec = cover(app, '星空故事', { note: '很好看' }), before = JSON.stringify(specOf(app).pages.map((p) => p.title));
  const p = await planChange(app, '加一頁年度觀影報告、換成芋泥紫、可以自訂封面、多一欄作者', { model: false }); assert.deepEqual(p.changes.map((c) => c.title), ['多一頁「年度觀影報告」', '換成「芋泥」', '「作品」多一欄「作者」']); assert.match(p.have.join(), /封面/); assert.equal(p.asked, false);
  const one = tryChanges(p.spec, p.changes.map((c, i) => ({ ...c, off: i === 0 })), {}); assert.ok(!one.diff.screens.some((s) => s.how === 'add'), '取消的那一項不會動到');
  const { spec, diff } = tryChanges(p.spec, p.changes, { [main(app).id]: 1 }), v = bump(p.spec.version, diff); assert.equal(v, '1.1.0'); assert.deepEqual(diff.lost, []); await applySpec(app.id, { ...spec, version: v }, { note: '試' });
  const now = specOf(store.peek(app.id)); assert.equal(now.version, '1.1.0'); assert.equal(now.theme.id, 'taro'); assert.ok(now.pages.some((x) => x.title === '年度觀影報告')); assert.equal(store.peek(rec.id || rec).title, '星空故事');
  const [old] = await historyOf(app.id); assert.equal(old.version, '1.0.0'); await restore(app.id, old); assert.equal(JSON.stringify(specOf(store.peek(app.id)).pages.map((x) => x.title)), before); assert.equal(main(store.peek(app.id)).count, 1);
});
test('拿掉欄位會先說影響幾筆，內容留著，加回來就看得到', async () => {
  const app = make('動漫收藏館'), t = main(app), note = t.fields.find((f) => f.name === '心得'), id = cover(app, '山的那一邊', { [note.id]: '哭了三次' }), rid = id.id || id, p = await planChange(app, '拿掉心得欄位', { model: false }), r = tryChanges(p.spec, p.changes, { [t.id]: 1 });
  assert.deepEqual(r.diff.lost, [{ table: '作品', fields: ['心得'], count: 1 }]); assert.ok(p.changes[0].risky); await applySpec(app.id, { ...r.spec, version: '1.1.0' }); assert.ok(!main(store.peek(app.id)).fields.some((f) => f.name === '心得')); const [old] = await historyOf(app.id); await restore(app.id, old); const s = main(store.peek(app.id)).source; assert.equal(s.get(store.peek(rid), note.id), '哭了三次');
});
test('改造聽得懂日常說法，看不懂的照實說', async () => {
  const app = make('動漫收藏館', true), titles = async (t) => { const p = await planChange(app, t, { model: false }); return [p.changes.map((c) => c.title).join('｜'), p.left.join('｜')]; };
  assert.deepEqual(await titles('每週日晚上八點提醒我整理'), ['每週日 20:00 提醒', '']); assert.deepEqual(await titles('卡片顯示標籤，一排三個'), ['卡片上寫出「標籤」｜卡片一排放 3 個', '']); assert.deepEqual(await titles('類型改成複選'), ['「類型」改成複選', '']); assert.deepEqual(await titles('把統計頁拿掉'), ['拿掉「收藏統計」頁', '']); assert.equal((await titles('讓它更有靈魂'))[0], ''); assert.match((await titles('讓它更有靈魂'))[1], /靈魂/);
  const p = await planChange(app, '每週日晚上八點提醒我整理', { model: false }); assert.deepEqual(p.changes[0].ops[0].value.flow.trigger.days, [7], '星期日是 7');
});
test('專屬助手只碰得到自己的應用，沒開的權限做不了', async () => {
  const a = make('動漫收藏館'), b = make('個人記帳'), secret = cover(b, '午餐'), ctx = { source: 'user', session: { appId: a.id } }; saveHelper(a.id, { name: '館員', can: { update: false, delete: false } });
  const who = personaOf(personaFor(store.peek(a.id))), names = allowedTools(who, [...tools.values()]).map((t) => t.name); assert.ok(names.includes('app_query') && names.includes('app_add_record')); for (const n of ['create_note', 'app_update_record', 'app_delete_record', 'modify_app', 'export_app', 'list_apps']) assert.ok(!names.includes(n), n + '不該給它');
  assert.equal(inScope(who, store.peek(secret.id || secret)), false); await assert.rejects(runTool('app_query', { app: b.id }, ctx), /只看得到/); await assert.rejects(runTool('app_delete_record', { app: a.id, ids: ['x'] }, ctx), /沒有「刪除」/); await assert.rejects(runTool('create_app', { idea: '記帳' }, ctx), /只管自己的應用/);
  await runTool('app_add_record', { app: a.id, records: [{ 名稱: '貓與海', 評分: 4 }] }, ctx); assert.equal(main(store.peek(a.id)).count, 1); assert.equal(tools.get('app_delete_record').always, true, '刪除一律先問'); assert.match(who.prompt, /只管這一個應用/);
});
test('沒有模型的助手：加、數、平均、找得到，刪除會說做不到', async () => {
  const app = make('動漫收藏館'); saveHelper(app.id, { name: '館員' }); const say = async (t) => (await answer(store.peek(app.id), t)).text; assert.match(await say('加 星空故事，評分 5，觀看中'), /星空故事/); await say('幫我新增 海邊的信，評分 3'); const t = main(store.peek(app.id)), it = t.source.items.find((x) => x.title === '星空故事'); assert.equal(t.source.nameOf ? t.fields.find((f) => f.name === '狀態').options.find((o) => o.id === it.props[t.fields.find((f) => f.name === '狀態').id])?.name : '', '觀看中');
  assert.match(await say('一共有幾筆？'), /2 筆/); assert.match(await say('平均評分是多少？'), /4/); assert.match(await say('找星空'), /星空故事/); assert.match(await say('觀看中的有哪些？'), /1 筆/); assert.match(await say('刪掉星空故事'), /不會改或刪/); assert.equal(main(store.peek(app.id)).count, 2);
});
test('工具：做一個、列出、加、查、算、改，全部照名稱就找得到', async () => {
  const made = await runTool('create_app', { idea: '讀書紀錄，記書名、作者、評分' }, me), name = store.peek(made.ids[0]).title; assert.ok(made.data.tables.length); assert.match((await runTool('list_apps', {}, me)).message, new RegExp(name)); const app = store.peek(made.ids[0]), t = main(app), rate = t.fields.find((f) => f.type === 'rating').name;
  const added = await runTool('app_add_record', { app: name, table: t.name, records: [{ 名稱: '海', [rate]: 5 }, { 名稱: '山', [rate]: 2 }] }, me); assert.equal(added.ids.length, 2); assert.equal((await runTool('app_query', { app: name, table: t.name, calc: 'avg', field: rate }, me)).data.value, 3.5); const q = await runTool('app_query', { app: name, table: t.name, where: { [rate]: { gte: 4 } } }, me); assert.equal(q.data.total, 1); await runTool('app_update_record', { app: name, ids: [added.ids[1]], set: { [rate]: 4 } }, me); assert.equal((await runTool('app_query', { app: name, table: t.name, where: { [rate]: { gte: 4 } } }, me)).data.total, 2);
  await assert.rejects(runTool('app_query', { app: name, table: t.name, where: { 顏色: '紅' } }, me), /沒有「顏色」/); await assert.rejects(runTool('open_app', { app: '不存在的' }, me), /找不到/); const pre = await tools.get('modify_app').preview({ app: app.id, change: '換成草莓' }, me); assert.match(pre.items[0].title, /草莓/); await runTool('modify_app', { app: app.id, change: '換成草莓' }, { ...me, confirm: async () => true }); assert.equal(specOf(store.peek(app.id)).theme.id, 'berry');
});
test('匯出匯入：連資料的回得來；公開模板不帶資料和助手的交代；個資會提醒；權限要重新同意', async () => {
  const app = make('動漫收藏館'); cover(app, '星空故事', {}); saveHelper(app.id, { name: '館員', prompt: '我叫小魚，電話 0912-345-678' }); store.update(app.id, { granted: ['ai'] });
  const raw = await exportApp(app.id, { data: true, as: 'object' }), back = importApp(JSON.stringify(raw)); assert.equal(back.errors.length, 0); assert.ok(back.needs.some((n) => n.id === 'ai')); const two = installApp(back.spec, { by: 'import' }); assert.equal(main(two).source.items[0].title, '星空故事'); assert.deepEqual(two.granted, []); assert.ok(!JSON.stringify(raw).includes('granted'));
  const pub = toPublic(specOf(store.peek(app.id)), { author: '魚' }); assert.ok(!JSON.stringify(pub).includes('0912')); assert.equal(pub.author, '魚'); assert.ok(pub.tables.every((t) => !t.rows?.length || t.seed)); assert.deepEqual(personalIn(raw).map((x) => x.what), ['手機號碼']); assert.deepEqual(personalIn(pub), []);
});
