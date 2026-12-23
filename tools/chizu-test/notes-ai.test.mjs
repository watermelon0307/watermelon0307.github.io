// 筆記助手的純邏輯：體檢、未完成、離線整理、找出處、靈感碰撞、日程與筆記那一行的對齊。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mdToBlocks } from '../../chizu/fmt/md.mjs';
import { checkNote, halfDone, tidyBlocks, passagesFor, blockOfQuote, pickPair, sparkQuestions, pastDays, outlineOf } from '../../chizu/modules/notes/ai/logic.mjs';
import { reconcile, stampOf, hrefOf } from '../../chizu/modules/notes/ai/sync.mjs';
test.after(() => setTimeout(() => process.exit(process.exitCode || 0), 50));                   // 載入資料層之後 Node 不會自己結束
const B = (md) => mdToBlocks(md, { keepTitle: true }).blocks, words = (l) => l.map((b) => b.content), NOW = '2026-12-23T10:00:00.000Z';

test('筆記體檢：缺標題、壞連結、空的小標題、重複、待補都找得到；好好的筆記什麼都不說', () => {
  const blocks = B('## 背景\n\n## 作法\n\n先做訪談，把八位長者的說法整理成一張表。\n\n先做訪談，把八位長者的說法整理成一張表。\n\n預算（待補）'), ids = checkNote({ title: '' }, blocks, { broken: [{ text: '舊筆記', blockId: blocks[0].id }], alone: true }).map((x) => x.id.split(':')[0]);
  assert.deepEqual([...new Set(ids)].sort(), ['alone', 'empty', 'left', 'link', 'same', 'title']);
  assert.deepEqual(checkNote({ title: '官網改版' }, B('## 決定\n\n流程縮成三步。\n\n## 下一步\n\n- [ ] 交初稿')), []);
});
test('寫到一半的：待補、空標題、做到一半的清單；三天內的、已經說寫完的不吵人', () => {
  const n = (md, x = {}) => ({ title: '草稿', blocks: B(md), updatedAt: '2026-12-10T10:00:00.000Z', ...x });
  assert.match(halfDone(n('第一段寫好了。\n\n結論待補'), NOW).why, /待補/); assert.match(halfDone(n('## 起因\n\n有寫。\n\n## 結果'), NOW).why, /結果/); assert.match(halfDone(n('- [x] 一\n- [x] 二\n- [ ] 三'), NOW).why, /3 件做了 2 件/);
  assert.equal(halfDone(n('結論待補', { updatedAt: '2026-12-22T10:00:00.000Z' }), NOW), null); assert.equal(halfDone(n('結論待補', { finished: true }), NOW), null); assert.equal(halfDone(n('這一則已經把來龍去脈都講清楚了，沒有什麼要再補充的地方。'), NOW), null);
});
test('離線整理：要做的與還沒確定的各自歸在一起，重複的留一份，一個字都沒改', () => {
  const src = B('今天討論首頁。\n\n客人找不到預約按鈕。\n\n小安週五交初稿。\n\n要不要保留英文版？\n\n客人找不到預約按鈕。'), out = tidyBlocks(src, [src[2].id]);
  assert.deepEqual(words(out), ['今天討論首頁。', '客人找不到預約按鈕。', '要做的', '小安週五交初稿。', '還沒確定的', '要不要保留英文版？']); assert.equal(out[3].type, 'checkbox'); assert.equal(out[3].id, src[2].id, '同一塊要留著原本的編號，連結才不會斷');
  const done = B('## 有標題\n\n內容一。\n\n內容二。\n\n內容三。'); assert.deepEqual(tidyBlocks(done, [done[1].id]), done, '已經分好段的不要動它的順序');
});
test('對筆記提問：找得到最接近的那一段，也認得模型引用的句子在哪', () => {
  const blocks = B('## 預約流程\n\n預約流程目前要七個步驟，一半的人在第三步離開。\n\n## 英文版\n\n英文版的維護費一年兩萬。'); assert.match(passagesFor('預約要幾個步驟？', blocks)[0].block.content, /七個步驟/); assert.deepEqual(passagesFor('？', blocks), []);
  const hit = blockOfQuote(blocks, '英文版的維護費 一年兩萬'); assert.equal((hit?.id || hit), blocks[3].id); assert.ok(!blockOfQuote(blocks, '完全沒寫過的一句話在這裡'));
});
test('靈感碰撞：不挑已經連在一起的兩則，問三個不同的問題', () => {
  const n = (id, folderId, x = {}) => ({ id, folderId, type: 'block_document', title: '一則有標題的筆記 ' + id, excerpt: '內容', tags: [], links: [], ...x }), list = [n('a', 'f1', { links: [{ to: 'b' }], tags: ['x'] }), n('b', 'f1', { tags: ['x'] }), n('c', 'f2', { type: 'list' })];
  assert.deepEqual(pickPair(list, () => 0).map((x) => x.id), ['a', 'c']); assert.equal(pickPair(list.slice(0, 1), () => 0), null); const q = sparkQuestions(['咖啡', '搬家'], [['手沖'], ['打包']], () => .3); assert.equal(new Set(q).size, 3); assert.ok(q.every((s) => /？$/.test(s) && !/undefined|「」/.test(s)));
});
test('過去的今天：沒有的日子不亂湊', () => { const d = pastDays('2027-03-31'); assert.ok(!d.some((x) => x.label === '上個月的今天')); assert.equal(d.find((x) => x.label === '一年前的今天').date, '2026-03-31'); assert.ok(!pastDays('2028-02-29').some((x) => x.label === '一年前的今天')); assert.equal(pastDays('2028-02-29').find((x) => x.label === '四年前的今天').date, '2024-02-29'); });
test('日程和筆記那一行：哪邊改了就跟哪邊，刪掉的變回普通的字', () => {
  const ev = { id: 'event_1', startAt: '2026-12-30T06:00:00.000Z', endAt: '2026-12-30T07:00:00.000Z' }, s = stampOf(ev), b = { id: 'b', type: 'paragraph', content: `[${s}](${hrefOf(ev)}) 再開一次會`, eventId: ev.id, stamp: s }, when = (t) => (t === '明年一月五日' ? { date: '2027-01-05' } : null);
  assert.equal(reconcile(b, ev, when), null); const moved = { ...ev, startAt: '2027-01-02T06:00:00.000Z' }; assert.match(reconcile(b, moved, when).block.content, /^\[2027\/1\/2 .*再開一次會$/);
  assert.deepEqual(reconcile({ ...b, content: b.content.replace(s, '明年一月五日') }, ev, when), { when: { date: '2027-01-05' } }); assert.match(reconcile({ ...b, content: b.content.replace(s, '亂寫') }, ev, when).block.content, new RegExp('^\\[' + s.replace('/', '\\/')), '看不懂的時間就寫回原本的');
  const gone = reconcile(b, { ...ev, deletedAt: NOW }, when).block; assert.equal(gone.content, `${s} 再開一次會`); assert.ok(!('eventId' in gone));
});
test('轉成心智圖的大綱：標題在中心，清單照縮排往下', () => { const t = outlineOf('官網', B('## 首頁\n\n- 按鈕\n  - 顏色\n\n## 預約')).split('\n'); assert.equal(t[0].trim(), '官網'); const depth = (w) => /^\s*/.exec(t.find((l) => l.includes(w)))[0].length; assert.ok(depth('首頁') < depth('按鈕') && depth('按鈕') < depth('顏色') && depth('預約') === depth('首頁')); });
