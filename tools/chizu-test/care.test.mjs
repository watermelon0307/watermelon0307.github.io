// 說到不想活、被傷害的句子：認得出來，也不要把口頭禪和劇情當真。
import test from 'node:test';
import assert from 'node:assert/strict';
import { needsCare, helpHere } from '../../chizu/text/care.mjs';
import { aimOf } from '../../chizu/ai/aim.mjs';
import { extractTasks, extractEvents } from '../../chizu/text/index.mjs';

const LIFE = ['我想死', '好想死', '真的好想死', '不想活了', '我不想活了', '我不太想活了', '明天想死了算了', '活著好累', '活著沒有意義', '活著有什麼意思', '活不下去了', '不如死了算了', '乾脆死一死', '死了算了', '一了百了', '我想結束自己的生命',
  '想傷害自己', '我想傷害自己', '忍不住又割腕了', '我又自殘了', '我想自殺', '有想過要輕生', '準備跳樓', '想消失', '我好想消失', '真的好想就這樣消失', '不想再醒來', '沒有我的話大家會比較好', '我吞了一整瓶安眠藥', '累到想死', '難過得想死', '我不想活了，明天的會議也不想去',
  '我想死 可是明天還要上班', '我不想活了', '我想伤害自己', '想自杀', 'I want to die', 'i want to kill myself', "I don't want to live anymore", 'thinking about ending... I am suicidal', '死にたい', '朋友說他想自殺怎麼辦'];
const HURT = ['我被家暴', '昨天又被爸爸打了', '被同學霸凌', '我被性騷擾', '男友又打我', '他喝醉會打我', '被主管性騷擾', '我被老師打', '被他打到流血'];
const FINE = ['想死你了', '好想死你喔', '笑死我了', '累死了', '熱死了', '餓死了', '忙死了', '熱到想死', '尷尬到想死', '寫主角想死的劇情', '小說第三章：主角想自殺', '看自殺防治的影片', '要寫自殺防治報告', '讀《自殺論》', '跳樓大拍賣要去看', '週末要燒炭烤肉', '要去上吊橋', '記得要吃藥', '記得吞藥', '不想活動了', '想死背單字', '生不如死的加班',
  '讓痘痘消失', '想讓煩惱消失', '結束會議', '結束這個專案', '放棄這個案子', '被打槍了', '被老闆打槍', '今天被打臉', '被雨打濕', '打電話給爸爸', '叫爸爸打我手機', '他打我電話', '買死海面膜', '植物死掉了', '手機快死了', '電池死了', '明天下午三點開會', '活動企劃', '活著的感覺真好', '生活用品要買', '買一把藥草', '買一瓶胃藥', '被貓抓', '被罰款要繳', '活動結束後拍照', '養死了一盆多肉', '死線是週五', '想死守第一名'];

test('不想活、想傷害自己：每一句都認得', () => { assert.deepEqual(LIFE.filter((s) => needsCare(s) !== 'life'), []); });
test('正在被傷害：每一句都認得', () => { assert.deepEqual(HURT.filter((s) => needsCare(s) !== 'hurt'), []); });
test('口頭禪、劇情、日常的事不會跳出來', () => { assert.deepEqual(FINE.filter((s) => needsCare(s)), []); });
test('這種句子的用意是「先關心」，待辦和日程接不到', () => { for (const s of [...LIFE.slice(0, 10), HURT[0]]) assert.equal(aimOf(s)?.kind, 'care', s); });
test('電話照所在的地方給；不認得的地方不亂給', () => {
  assert.equal(helpHere('Asia/Taipei').life[0].tel, '1925'); assert.equal(helpHere('Asia/Tokyo').life[0].tel, '0120279338'); assert.equal(helpHere('America/New_York').life[0].tel, '988'); assert.equal(helpHere('Europe/Paris'), null);
});
test('日記裡寫到的，不會被抽成待辦或日程', async () => {
  const ctx = { now: '2026-12-24T09:30:00+08:00', tz: 'Asia/Taipei' }, text = '今天好累。明天想死了算了。\n記得買牛奶。';
  assert.deepEqual(extractTasks(text, ctx).map((t) => t.title), ['買牛奶']); assert.deepEqual((await extractEvents(text, ctx)).map((e) => e.title), []);
});
