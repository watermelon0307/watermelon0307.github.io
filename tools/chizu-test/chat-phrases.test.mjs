import test from 'node:test';
import assert from 'node:assert/strict';
import { mathQuestion, solveLocal } from '../../chizu/ai/calculation.mjs';
import { chatCalendar, questionBody, localGreeting, offlineReply, chatSchedule, noteQuestion, lookupText, clockQuestion } from '../../chizu/ai/chat-phrases.mjs';

const ctx = { now:'2026-12-31T17:01:00Z', tz:'Asia/Taipei', weekStart:1 };
const read = (s, context = ctx) => {
  const q = noteQuestion(s, context);
  assert.equal(q?.name, 'list_notes', s);
  return q.args;
};

test('本地日期與跨年週界，依週首設定區分這週與最近七日', () => {
  assert.deepEqual(read('今天我寫了哪些筆記？'), { from:'2027-01-01', to:'2027-01-01' });
  assert.deepEqual(read('昨天写过的笔记'), { from:'2026-12-31', to:'2026-12-31' });
  assert.deepEqual(read('這週的筆記'), { from:'2026-12-28', to:'2027-01-03' });
  assert.deepEqual(read('請幫我列出這星期的筆記',{...ctx,weekStart:0}), { from:'2026-12-27', to:'2027-01-02' });
  assert.deepEqual(read('上個月我寫過的筆記'), { from:'2026-12-01', to:'2026-12-31' });
  assert.deepEqual(read('這個月有哪些筆記',{...ctx,tz:'Pacific/Honolulu'}), { from:'2026-12-01', to:'2026-12-31' });
  assert.deepEqual(read('本月的筆記',{...ctx,now:'2028-02-13T00:00:00Z'}), { from:'2028-02-01', to:'2028-02-29' });
  for (const s of ['最近有哪些筆記','近七天的筆記','Show my recent notes','最近のノート','최근 노트'])
    assert.deepEqual(read(s), {days:7});
  assert.deepEqual(read('我的筆記有哪些'), {});
});

test('只取明確的關鍵詞，保留引號、大小寫和原文，不蓋過指定標題與寫入指令', () => {
  for (const [s,query] of [
    ['請幫我找一下「風鈴手札」的筆記？','「風鈴手札」'],
    ['查关于 AI API 的笔记', 'AI API'],
    ['搜尋筆記：關於畫畫的筆記','關於畫畫的筆記'],
    ['找筆記 #設計/程序','#設計/程序'],
    ['找有關《光與影》的筆記','《光與影》']
  ]) assert.deepEqual(read(s), {query}, s);
  for (const s of ['日記：最近有哪些筆記','筆記：最近的筆記','日程 這週的筆記','待辦：找一下我的筆記','找筆記：\n午餐 300','更新這篇筆記','找不到資料的時候','打開今天的筆記','今天的筆記：課程心得','最近有哪些筆記\n今天有哪些待辦','筆記'])
    assert.equal(noteQuestion(s,ctx),undefined,s);
  assert.equal(lookupText('幫我找一下「藍本試做」？'),'「藍本試做」');
  assert.equal(lookupText('幫我找一下查詢計畫'),'查詢計畫');
  assert.equal(lookupText('風鈴手札在哪裡？'),'風鈴手札');
  assert.equal(lookupText('请帮我搜索“Query 1.0”'),'“Query 1.0”');
});

test('問裝置時間或日期只讀時鐘，保留其他時段的日曆查詢', () => {
  for (const [locale, time, date] of [
    ['zh-TW','請問現在是幾點？','今天星期幾'],
    ['en','What time is it?',"What's today's date?"],
    ['ja','今何時ですか','今日は何曜日ですか？'],
    ['ko','지금 몇 시예요?','오늘은 무슨 요일이에요?']
  ]) {
    assert.deepEqual(clockQuestion(time),{name:'device_time',args:{locale,part:'time'}},time);
    assert.deepEqual(clockQuestion(date),{name:'device_time',args:{locale,part:'date'}},date);
  }
  for (const s of ['明天的聚會幾點','現在幾點有空','今天幾點開會','現在幾點\n明天的待辦','待辦：現在幾點','What time is it in Tokyo?'])
    assert.equal(clockQuestion(s),undefined,s);
});

test('聊天中的簡短描述與問句不新增日程，保留明確的指令', () => {
  for (const [s,score] of [['風鈴手札',.5],['搜尋風鈴手札',.78],['今天好開心',.5],['昨天下午去了一場展覽',.9],['昨天吃了蘋果',.8],['明天的聚會幾點',.95],['明天的聚會在哪裡',.95],['請問現在幾點',.93],['明天下午三點有空嗎？',.98],['明天會下雨嗎',.95],['測試',.78]])
    assert.equal(chatSchedule(s,score),false,s);
  for (const [s,score] of [['幫我買牛奶',.5],['新增待辦 交報告',.5],['提醒我交作業',.95],['下週三開會',.8],['買牛奶',.78]])
    assert.equal(chatSchedule(s,score),true,s);
});

test('稱呼與問候不會影響筆記關鍵字或指定寫入內容', () => {
  assert.deepEqual(read('芝芝，最近有哪些筆記？'), {days:7});
  assert.deepEqual(read('芝芝請問這週更新了哪些筆記？'), {from:'2026-12-28', to:'2027-01-03'});
  assert.deepEqual(read('芝芝，幫我找一下「芝芝，最近的筆記」的筆記'), {query:'「芝芝，最近的筆記」'});
  assert.equal(lookupText('芝芝，幫我搜尋「Tea」'),'「Tea」');
  assert.equal(clockQuestion('嗨，芝芝！現在幾點？').args.part, 'time');
  for (const t of ['芝芝','嗨，芝芝！','你好芝芝','芝芝你會做什麼','Hello!','你是誰？','早安']) {
    assert.ok(localGreeting(t)?.help,t);
    assert.equal(chatSchedule(t,.91),false,t);
  }
  assert.equal(localGreeting('謝謝你，芝芝！').text,'不客氣！');
  for (const t of ['芝芝的筆記','筆記：芝芝，明天見','待辦：謝謝芝芝','早安\n晚安','嗨，芝芝的點心']) {
    assert.equal(questionBody(t), t);
    assert.equal(localGreeting(t),undefined,t);
  }
});

test('回顧與提問不觸發待辦，問天氣、筆記或餘額不會去查日程', () => {
  for (const t of ['昨晚 9 點看了一部電影','上週整理了房間','昨天晚餐很好吃','剛才八點到家','昨天 8 點到家','今天上完課了',
    '前天打了籃球','我早上 7 點起床了','早上看完一本書','我喜歡 6 點起床','幫我找明天的行程','今天心情很好','測試123'])
    assert.equal(chatSchedule(t,.97),false,t);
  for (const t of ['你會做什麼？','今天有什麼新聞','2 + 2 等於幾','芝芝，請問我的小金庫還剩多少？','明天會下雨嗎','昨天筆記清單'])
    assert.equal(chatCalendar(t),false,t);
  for (const t of ['下週的預約有哪些？','明天的聚會幾點','下週三有會議嗎？','When is my next meeting?'])
    assert.equal(chatCalendar(t),true,t);
  assert.deepEqual(read('我想看這週的筆記'),{from:'2026-12-28',to:'2027-01-03'});
  assert.deepEqual(read('昨天筆記清單'),{from:'2026-12-31',to:'2026-12-31'});
  assert.deepEqual(read('有哪些最近的筆記？'),{days:7});
});

test('本機四則、全形、百分比和單位換算只接受明確的算式', async () => {
  for (const [text, result] of [
    ['2 + 2 等於幾？','4'], ['請幫我算一下（１２８＋６４）×２','384'], ['7.6 × 2','15.2'], ['0.1 + 0.2','0.3'],
    ['3 公里換算成公尺','3,000 公尺'], ['1 小時換成分鐘','60 分鐘'], ['84÷7','12'], ['1200 的 5%','60'],
    ['3 * 120 元等於多少錢？','360 元'], ['Which is not a calculation',''], ['1 + 2 × 3','7'], ['算一下 6 減 4','2']
  ]) {
    const req=mathQuestion(text);
    if (!result){ assert.equal(req,undefined); continue; }
    assert.equal(req?.name,'local_math',text);
    assert.equal((await solveLocal(req.args.expression)).data.result,result,text);
  }
  for (const t of ['午餐 120 元','120 元 × 3','日程：12/3','12/3','2026-12-29','0912-123-456',
      '1+2\n3+4','5+4=13','我有 20+50 元','1 + 2 元','待辦：6×7','6:00-7:00','07:00','1.2.3','5+console.log(1)'])
    assert.equal(mathQuestion(t),undefined,t);
  await assert.rejects(solveLocal('6÷0'),/除數/);
  await assert.rejects(solveLocal('2 公斤換公尺'),/沒辦法/);
  await assert.rejects(solveLocal('1 + 2\n3 + 4'));
});

test('分享近況、問天氣或聊天不會拿「今天」「看」去翻個人資料，明確搜尋及標題仍然可以查', () => {
  for (const text of ['昨晚 9 點看了一部電影','我剛看了一場電影','昨天晚餐很好吃','昨天七點到家','我喜歡 6 點起床','今天很開心，終於做完了','今天心情很好']) {
    assert.match(offlineReply(text,true)?.text || '', /筆記圖示/, text);
    assert.doesNotMatch(offlineReply(text,false)?.text || '', /筆記圖示/, text);
  }
  for (const text of ['明天天氣預報','明天會下雨嗎？','請問明天有雨嗎？','今天有什麼新聞','請問台北今天的天氣如何？','今天需要帶傘嗎','芝芝，外面氣溫幾度','今天天气怎么样？'])
    assert.match(offlineReply(text)?.text || '', /即時天氣/, text);
  for (const text of ['今天花多少時間','明天要不要去散步','你能回答問題嗎？','芝芝，月亮是什麼顏色？','今天會收到多少薪水','How are you?'])
    assert.match(offlineReply(text)?.text || '', /自由問答/, text);
  for (const text of ['芝芝，幫我找昨天的電影','我想搜尋天氣預報','明天的會議','今天的心情','風鈴手札在哪裡？','昨天的電影在哪？','風鈴手札','陶藝','剛寫的筆記','「今天心情很好」','天氣觀察日記','「明天天氣預報」','搜尋我喜歡的歌','請幫我查今天的新聞'])
    assert.equal(offlineReply(text),undefined,text);
});
