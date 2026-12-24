// 造物：沒有模型也聽得懂怎麼改。每一類十種說法，沒把握的不硬塞，改了之後舊資料對得上
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import '../../chizu/core/kinds.mjs';
import { store, ready } from '../../chizu/core/store.mjs';
import { moreReady } from '../../chizu/core/registry.mjs';
import { installApp, specOf, appTables } from '../../chizu/genesis/install.mjs';
import { normalizeApp } from '../../chizu/genesis/normalize.mjs';
import { validateApp } from '../../chizu/genesis/validate.mjs';
import { TEMPLATES } from '../../chizu/modules/genesis/templates/index.mjs';
import { editByRules } from '../../chizu/modules/genesis/generate/edit.mjs';
import { applyOps } from '../../chizu/modules/genesis/generate/ops.mjs';
import { planChange, tryChanges, applySpec, historyOf, restore, touchLine } from '../../chizu/modules/genesis/apps/change.mjs';
import { previewModify, modifyApp } from '../../chizu/modules/genesis/apps/act.mjs';

before(async () => { await ready; await import('../../chizu/modules/genesis/module.mjs'); await moreReady(); });
after(() => setTimeout(() => process.exit(process.exitCode || 0), 50));
const specs = new Map(), of = (id) => { if (!specs.has(id)) specs.set(id, normalizeApp(TEMPLATES.find((t) => t.id === id).make()).spec); return specs.get(id); };
const titles = (r) => r.changes.map((c) => c.title).join('｜');
/** 每一句都要剛好得到這個結果，而且套上去之後規格沒有錯 */
function hears(table, id = 'anime') {
  const bad = []; for (const [want, ...said] of table) for (const s of said) {
    const r = editByRules(of(id), s), got = titles(r); if (got !== want) { bad.push(`${s} → ${got || `（${r.have.join('、') || '看不懂'}）`}，要「${want}」`); continue; }
    const done = applyOps(of(id), r.changes.flatMap((c) => c.ops)), wrong = [...done.skipped.map((x) => x.why), ...validateApp(normalizeApp(done.spec).spec).filter((x) => x.level === 'error').map((x) => x.text)]; if (wrong.length) bad.push(`${s} 套上去壞了：${wrong[0]}`);
  } assert.deepEqual(bad, []);
}
const field = (n) => `「作品」多一欄「${n}」`;

test('加欄位：怎麼說都是加那一欄，名字不會多字少字', () => {
  hears([[field('導演'), '加一個欄位叫導演', '加一個叫導演的欄位', '新增導演欄', '新增「導演」欄位', '多一欄導演', '多一個導演欄位', '欄位加一個導演', '每部作品要能記導演', '作品要有導演', '記錄導演', '幫我加上導演這個欄位', '可以幫我加一欄導演嗎', '再加一格放導演', '加入導演'],
    [`${field('導演')}｜${field('片長')}`, '增加欄位 導演、片長', '新增兩欄：導演、片長', '每部要記錄導演和片長'], [field('重看次數'), '加一個數字欄位叫重看次數', '可以記錄重看次數'], [field('有沒有買'), '多一個欄位可以打勾有沒有買'], [field('平台'), '記一下在哪個平台看的'], [field('提醒日期'), '加一個欄位叫提醒日期'], [field('劇照'), '每部作品可以放好幾張劇照'], [field('票根'), '可以拍票根'],
    [`${field('分級')}｜「分級」多一個選項「普」「輔」`, '加一個下拉選單欄位叫分級，選項有普、輔', '下拉選單欄位分級，選項有 普、輔']]);
  const type = (s) => editByRules(of('anime'), s).changes[0].ops[0].field.type; assert.equal(type('加一個日期欄位叫首播日'), 'date'); assert.equal(type('加一個數字欄位叫重看次數'), 'number'); assert.equal(type('多一個欄位可以打勾有沒有買'), 'check'); assert.equal(type('可以拍票根'), 'image');
});
test('改欄位：幾分制、改名、換種類、必填、預設、單位、順序', () => {
  hears([['「評分」改成十分制', '把評分改成十分制', '評分改成 10 分滿分', '把評分改成滿分十分', '分數改成十顆星', '評分用十分制', '評分改十分制'], ['「評分」改成百分制', '評分改百分制', '把評分改成滿分 100 分'], ['「心得」改成「感想」', '把心得改名成感想', '把心得改叫感想', '把心得改成感想', '心得的名字改成感想', '把「心得」改成「感想」'],
    ['「總集數」改成文字', '把總集數改成文字', '總集數這一欄改成文字'], ['「標籤」改成複選', '標籤改成複選', '標籤改成可以選很多個'], ['「類型」一定要填', '類型改成必填', '類型一定要填', '類型不能空白'], ['「類型」預設「電影」', '類型預設電影', '類型的預設值改成電影'], ['「看到第幾集」的單位用「集」', '看到第幾集的單位改成集'], ['「名稱」不能重複', '名稱不能重複'], ['「標籤」移到最前面', '把標籤放到第一欄', '標籤欄位移到最前面']]);
  for (const s of ['評分用五分制', '類型改成下拉選單', '看到第幾集不用填', '加一個欄位叫狀態']) { const r = editByRules(of('anime'), s); assert.equal(titles(r), '', s); assert.equal(r.have.length, 1, s + '：本來就這樣，要說出來'); }
});
test('選項：多一個、拿掉、改名，說的是選項就不會變成欄位', () => {
  hears([['「狀態」多一個選項「棄追」', '把狀態多一個選項叫棄追', '狀態多一個棄追', '狀態加棄追', '狀態多一個選項叫棄追', '多一個狀態叫棄追', '新增「棄追」狀態', '狀態可以選棄追', '狀態的選項加棄追', '在狀態裡加一個棄追', '狀態新增一個選項：棄追'], ['「類型」多一個選項「小說」「遊戲」', '類型的選項加小說、遊戲', '類型加上小說、遊戲'],
    ['「狀態」拿掉選項「觀看中」', '拿掉「觀看中」', '把觀看中這個選項刪掉', '狀態不要觀看中'], ['選項「想看」改成「待看」', '把「想看」改成「待看」', '把想看改成待看', '想看改名叫待看', '狀態的想看改成待看']]);
  hears([['「進度」多一個選項「測試中」', '狀態多一個「測試中」', '進度加測試中']], 'project');
});
test('選項改名，寫在畫面、篩選、算式、範例裡的一起換', () => {
  const next = applyOps(of('anime'), editByRules(of('anime'), '把已看完改成看完了').changes[0].ops).spec, text = JSON.stringify({ ...next, tables: next.tables.map((t) => ({ ...t, fields: t.fields.map(({ options, ...f }) => f) })) }); assert.ok(text.includes('by.status.看完')); assert.ok(!text.includes('by.status.已看完')); assert.ok(!text.includes('\\"已看完\\"'), '算式裡的名字也要換');
  const more = applyOps(of('anime'), editByRules(of('anime'), '狀態加棄追').changes[0].ops).spec, chips = JSON.stringify(more.pages[0]); assert.match(chips, /"name":"棄追"/, '首頁那排篩選也要多一個');
});
test('圖表與數字：放在有圖表的那一頁，說了首頁就放首頁', () => {
  const r = (s) => { const { changes, have } = editByRules(of('anime'), s); return [changes[0]?.title || have[0] || '', changes[0]?.sub || '']; };
  for (const s of ['新增一個圓餅圖', '加一個圓餅圖', '類型的圓餅圖', '各類型的占比圖', '想要一個圓餅圖', '統計頁加一個圓餅圖']) { assert.match(r(s)[0], /圓餅圖「類型」/, s); assert.match(r(s)[1], /收藏統計/, s); }
  for (const s of ['每月看完幾部的長條圖', '每個月看完幾部', '加一張每個月看完幾部的圖', '長條圖看每個月看完幾部']) assert.match(r(s)[0], /每個月看完幾部/, s);
  for (const s of ['首頁放平均評分', '首頁顯示平均評分', '平均評分放在首頁']) { assert.equal(r(s)[0], '放一個數字「平均評分」', s); assert.match(r(s)[1], /「收藏」/, s); }
  assert.equal(r('今年看完幾部放在首頁')[0], '放一個數字「今年看完」'); assert.equal(r('首頁放這個月看完幾部')[0], '放一個數字「這個月看完」'); assert.match(r('加一個雷達圖')[0], /雷達圖/); assert.match(r('評分排行榜')[0], /已經有排行/);
  const month = editByRules(of('anime'), '每月看完幾部的長條圖').changes[0].ops.at(-1).nodes[0].data; assert.deepEqual([month.group, month.bucket, month.filter], ['finished', 'month', { status: ['已看完'] }], '算的是看完的，照看完那天');
  hears([['放一個數字「這個月花了」', '首頁放這個月花多少', '這個月花多少']], 'ledger'); assert.equal(titles(editByRules(of('reading'), '首頁放今年花多少時間')), '', '沒有記時間就不要拿別的數字充數');
});
test('按鈕：隨機抽一個、一鍵標成、去某一頁、回到最上面', () => {
  hears([['多一顆按鈕「隨機抽一部」', '加一個按鈕可以隨機抽一部', '新增隨機抽一部的按鈕', '隨機抽一部', '幫我選一部', '不知道看什麼的時候幫我選一部', '加一個抽一部的按鈕'], ['多一顆按鈕標成「已看完」', '一鍵標成已看完', '加一個按鈕標成已看完', '按一下就變成已看完', '加一個已看完的按鈕'], ['多一顆按鈕「收藏統計」', '加一個按鈕到統計頁', '首頁放一個按鈕去收藏統計'], ['多一顆按鈕「回到最上面」', '加一個回到最上面的按鈕']]);
  const luck = editByRules(of('anime'), '隨機抽一部').changes[0].ops.find((o) => o.op === 'dialog').value.children[0]; assert.deepEqual(luck.data.filter, { status: ['想看', '觀看中'] }, '看完的不用再抽'); assert.match(editByRules(of('anime'), '加一個新增作品的按鈕').have[0], /本來就有/);
});
test('頁：加、移、對調、刪，名字裡有「接著」也不會被拆開', () => {
  hears([['多一頁「心得」', '加一頁叫心得', '新增一個頁面叫心得', '多一頁心得', '加一個心得頁', '再加一頁，叫做心得'], ['多一頁「月曆」', '多一頁月曆', '加一個月曆'], ['多一頁「年度觀影報告」', '新增年度觀影報告', '加一頁年度觀影報告'], ['「收藏統計」移到最前面', '把統計頁移到最前面', '收藏統計放到第一個', '統計頁排最前面', '打開先看到統計'], ['「收藏統計」移到第 2 個', '把統計頁移到接著看前面', '收藏統計移到第二個'], ['「接著看」和「收藏統計」對調', '把接著看和收藏統計對調'], ['拿掉「接著看」頁', '把接著看頁拿掉', '刪掉接著看', '不要接著看那一頁']]);
  const s = applyOps(of('anime'), editByRules(of('anime'), '把統計頁移到最前面').changes[0].ops).spec; assert.equal(s.pages[0].title, '收藏統計'); assert.equal(s.nav.items[0].page, 'stats', '選單也要照這個順序');
});
test('外觀：風格、字的大小、卡片和清單、怎麼排', () => {
  hears([['換成「抹茶牛奶」', '改成抹茶風格', '換成抹茶', '抹茶風格'], ['換成「芋泥」', '改成芋泥紫', '首頁改成芋泥紫風格'], ['字大一點', '字大一點', '字太小了看不清楚', '文字放大', '字再大一點'], ['字小一點', '字小一點'], ['「作品」改成清單', '改成清單', '作品改成清單', '改用清單顯示'], ['固定用深色', '換成深色'], ['卡片一排放 3 個', '卡片一排三個'], ['卡片上寫出「標籤」', '卡片顯示標籤'], ['照「評分」排', '照評分排', '評分高的排前面'], ['「收藏」的標題改成「抹茶日記」', '把標題改成抹茶日記']]);
});
test('自動化：資料變了通知、到期前幾天、每週幾', () => {
  hears([['新增作品時通知我', '新增作品時通知我', '新增作品就通知我', '加了新作品要提醒我', '有新作品時跟我說'], ['刪掉作品時通知我', '刪掉作品時通知我'], ['改了作品時通知我', '作品有變動時告訴我'], ['每週日 21:00 提醒', '每週日晚上整理', '每週日晚上提醒我整理'], ['每週日 20:00 提醒', '每週日晚上八點提醒我整理'], ['每天 09:00 提醒', '每天早上九點提醒我看一集'], ['每月 1 日 21:00 提醒', '每月一號提醒我回顧'], ['每個月底 21:00 提醒', '每月底提醒我整理'], ['拿掉「每週收藏整理」', '不要提醒我了', '把每週收藏整理拿掉']]);
  hears([['「期限」前 3 天提醒我', '快到期前三天提醒我', '到期前 3 天提醒我', '期限前三天通知我'], ['「期限」前 7 天提醒我', '到期前一週提醒我'], ['「期限」當天提醒我', '期限當天提醒我']], 'project');
  const flow = (s, id = 'anime') => editByRules(of(id), s).changes[0].ops.at(-1).value.flow; assert.deepEqual(flow('新增作品時通知我').trigger, { type: 'record.changed', collectionId: 'table:works', on: 'create' }); assert.deepEqual(flow('每週日晚上整理').trigger, { type: 'repeat', every: 'week', days: [7], time: '21:00' }); assert.equal(flow('每月底提醒我整理').trigger.monthDay, -1);
  const due = flow('快到期前三天提醒我', 'project'); assert.equal(due.nodes[0].params.collectionId, 'table:tasks'); assert.ok(JSON.stringify(due.nodes[0].params.conditions).includes('完成'), '做完的不用再提醒');
});
test('沒把握的不硬塞：說出聽不懂哪一段，給兩三個做得到的', () => {
  for (const s of ['加一個倒數', '讓它更有靈魂', '弄得漂亮一點', '加一個棄追狀態', '提醒我', '把評分改得更好看', '拿掉導演那個東西']) { const r = editByRules(of('anime'), s); assert.equal(titles(r), '', s + ' 不該直接改'); assert.deepEqual(r.left.length, 1, s); assert.ok(!r.near.length || r.near[0].changes.length <= 3); }
  const near = (s) => editByRules(of('anime'), s).near[0].changes.map((c) => c.title); assert.deepEqual(near('加一個棄追狀態'), ['「狀態」多一個選項「棄追」', '「作品」多一欄「棄追狀態」', '多一頁「棄追狀態」']); assert.ok(near('加一個倒數').includes('「作品」多一欄「倒數」')); assert.equal(near('弄得漂亮一點').length, 3);
  const mixed = editByRules(of('anime'), '多一欄導演，讓它更有靈魂，換成草莓'); assert.equal(titles(mixed), '「作品」多一欄「導演」｜換成「草莓優格」'); assert.deepEqual(mixed.left, ['讓它更有靈魂']); assert.match(editByRules(of('anime'), '可以分享給朋友').have[0], /應用資訊/);
});

// 範例資料先拿掉，才數得清楚
const make = (id = 'anime') => { const app = installApp(of(id)); store.remove(store.all('record').filter((r) => r.appId === app.id || Object.values(app.tables).includes(r.collectionId)).map((r) => r.id)); return store.peek(app.id); }, main = (app) => appTables(store.peek(app.id)).find((t) => !t.kind), get = (app, id, f) => main(app).source.get(store.peek(id), f), add = (app, v) => { const r = main(app).source.create(v); return r.id || r; };
const change = async (app, said) => { const p = await planChange(store.peek(app.id), said, { model: false }), r = tryChanges(p.spec, p.changes, { works: main(app).count }, store.peek(app.id)); await applySpec(app.id, { ...r.spec, version: '1.1.0' }, { note: '試' }); return { p, ...r }; };
test('十分制：舊的五分制乘二，計畫先說清楚；回到上一版會換回來', async () => {
  const app = make(), a = add(app, { title: '海', score: 4 }), b = add(app, { title: '山', score: 5 }), c = add(app, { title: '還沒看' }); const { p, diff, impact } = await change(app, '把評分改成十分制');
  assert.match(p.changes[0].sub, /乘 2/); assert.ok(p.changes[0].risky); assert.deepEqual(impact.map((x) => [x.field, x.count, x.text]), [['評分', 2, '2 筆分數跟著換算，4 分變 8 分']]); assert.match(touchLine(diff, impact), /1 個欄位.*2 筆資料/);
  assert.deepEqual([get(app, a, 'score'), get(app, b, 'score'), get(app, c, 'score') ?? null], [8, 10, null]); assert.equal(main(app).fields.find((f) => f.id === 'score').max, 10);
  const [old] = await historyOf(app.id); await restore(app.id, old); assert.deepEqual([get(app, a, 'score'), get(app, b, 'score')], [4, 5]); assert.equal(specOf(store.peek(app.id)).tables[0].fields.find((f) => f.id === 'score').max, 5);
  await change(app, '評分改成百分制'); assert.deepEqual([get(app, a, 'score'), main(app).fields.find((f) => f.id === 'score').type], [80, 'number']); await change(app, '評分改成五分制'); assert.deepEqual([get(app, a, 'score'), get(app, b, 'score'), main(app).fields.find((f) => f.id === 'score').type], [4, 5, 'rating'], '一百分換回五顆星，不能全部變滿分');
});
test('改選項、換種類：計畫列得出幾筆會動；改名之後舊資料跟著走', async () => {
  const app = make(), a = add(app, { title: '海', status: 'want', total: 12 }); add(app, { title: '山', status: 'want' }); const r = await change(app, '把想看改成待看'); assert.match(r.impact[0].text, /2 筆從「想看」換成「待看」/); const f = main(app).fields.find((x) => x.id === 'status'); assert.equal(f.options.find((o) => o.id === get(app, a, 'status')).name, '待看');
  const p = await planChange(store.peek(app.id), '拿掉待看，總集數改成日期', { model: false }), t = tryChanges(p.spec, p.changes, {}, store.peek(app.id)); assert.match(t.impact.find((x) => x.field === '狀態').text, /2 筆選著「待看」，會變成沒選/); assert.equal(t.impact.find((x) => x.field === '總集數').lost, 1);
});
test('工具和畫面同一套：先說動到哪裡、幾筆；聽不懂時說最接近的做法', async () => {
  const app = make(); add(app, { title: '海', score: 3 }); const ctx = { source: 'user' }, pre = await previewModify({ app: app.id, change: '把評分改成十分制' }, ctx); assert.match(pre.text, /1 個地方：1 個畫面、1 個欄位。/); assert.match(pre.text, /「評分」1 筆分數跟著換算，3 分變 6 分/); assert.match((await previewModify({ app: app.id, change: '加一個棄追狀態' }, ctx)).text, /看不懂.*最接近的是：「狀態」多一個選項「棄追」/); await assert.rejects(modifyApp({ app: app.id, change: '加一個棄追狀態' }, ctx), /最接近的是/);
  await modifyApp({ app: app.id, change: '加一個欄位叫導演' }, ctx); assert.ok(main(app).fields.some((f) => f.name === '導演'));
});
