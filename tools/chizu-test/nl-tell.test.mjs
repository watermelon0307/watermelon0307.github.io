// 句子裡的時間是在講別的事：要轉告別人的話、哪一份東西、已經做完的事。這些字要留在標題裡，也不要變成錯的日期。
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSchedule, parseQuery } from '../../chizu/nl/index.mjs';

// 2026-12-23 是週三
const CTX = { now: '2026-12-23T10:00:00', tz: 'Asia/Taipei' };
const read = (text) => parseSchedule(text, CTX).items;
const row = (d) => [d.kind, d.title, d.kind === 'task' ? d.due : d.date, d.start || d.dueTime || null];
const check = (table) => { for (const [text, ...want] of table) { const l = read(text); assert.equal(l.length, 1, `「${text}」變成 ${l.length} 件：${l.map((x) => x.title).join('／')}`); assert.deepEqual(row(l[0]), want, text); } };

test('要跟別人說的話：時間是話裡的，不是這件事的', () => check([
  ['跟媽媽說我晚上不回家', 'task', '跟媽媽說我晚上不回家', null, null],
  ['問老師下週考試範圍', 'task', '問老師下週考試範圍', null, null],
  ['通知大家會議改到下午三點', 'task', '通知大家會議改到下午三點', null, null],
  ['回信給客戶說下週二可以開會', 'task', '回信給客戶說下週二可以開會', null, null],
  ['提醒我明天早上九點繳電話費', 'reminder', '繳電話費', '2026-12-24', '09:00']
]));

test('先說時間、再說要轉告什麼：前面的時間照算', () => {
  const [d] = read('晚上八點提醒我跟媽媽說明天要早起'); assert.equal(d.title, '跟媽媽說明天要早起'); assert.equal(d.start || d.dueTime, '20:00'); assert.equal(d.date || d.due, '2026-12-23');
});

test('時間在說是哪一樣東西：字留著；說了「要交」「要用」才當期限', () => check([
  ['寫下週要交的報告', 'task', '寫下週要交的報告', read('寫下週要交的報告')[0].due, null],
  ['準備明天要用的投影片', 'task', '準備明天要用的投影片', '2026-12-24', null],
  ['整理昨天拍的照片', 'task', '整理昨天拍的照片', null, null],
  ['回覆早上收到的信', 'task', '回覆早上收到的信', null, null],
  ['老師說明天要交作業', 'task', '交作業', '2026-12-24', null]
]));

test('停課、停班是那一天的事；每週的課說哪天停課，是那一次不上', () => {
  check([['明天停課', 'event', '停課', '2026-12-24', null], ['下週一停班停課', 'event', '停班停課', '2026-12-28', null], ['老師說明天不用上課', 'event', '不用上課', '2026-12-24', null]]);
  const [d] = read('每週三下午四點日文課，12/30 停課'); assert.equal(d.title, '日文課'); assert.ok(d.recurrence); assert.ok(d.exceptionDates?.some((x) => String(x).startsWith('2026-12-30')), JSON.stringify(d.exceptionDates));
});

test('六月以前是六月開始以前；三個月後才是往後數', () => check([
  ['六月以前交報告', 'task', '交報告', '2027-05-31', null],
  ['三月前完成履歷', 'task', '完成履歷', '2027-02-28', null],
  ['一月前交作業', 'task', '交作業', '2026-12-31', null],
  ['下週前交企劃', 'task', '交企劃', '2026-12-27', null],
  ['一月內付清', 'task', '付清', '2027-01-31', null],
  ['六月底前交報告', 'task', '交報告', '2027-06-30', null],
  ['三個月後回診', 'event', '回診', '2027-03-23', null]
]));

test('讀完 1/2 本是一半，不是一月二號', () => check([
  ['讀完 1/2 本課本', 'task', '讀完 1/2 本課本', null, null],
  ['讀完 1/2 的課本', 'task', '讀完 1/2 的課本', null, null],
  ['還剩 1/3 沒做', 'task', '還剩 1/3 沒做', null, null],
  ['1/2 吃飯', 'event', '吃飯', '2027-01-02', null],
  ['寫完 12/26 的報告', 'task', read('寫完 12/26 的報告')[0].title, read('寫完 12/26 的報告')[0].due, null]
]));

test('說好、確定的是時間，名稱不留這幾個字', () => check([
  ['會議確定改在週五三點', 'event', '會議', '2026-12-25', '15:00'],
  ['聚餐確定在週六晚上七點', 'event', '聚餐', '2026-12-26', '19:00'],
  ['跟小明說好明天下午三點打球', 'event', '跟小明打球', '2026-12-24', '15:00'],
  ['我跟小美說好週六去看電影', 'event', '跟小美去看電影', '2026-12-26', null],
  ['講好明天八點出發', 'event', '出發', '2026-12-24', '08:00'],
  ['跟客戶確定明天三點的會議', 'event', '跟客戶確定會議', '2026-12-24', '15:00']
]));

test('做完一件事再做下一件：是一件，不拆成兩半', () => check([
  ['明天上完兩小時的課再去買菜', 'event', '上完兩小時的課再去買菜', '2026-12-24', null],
  ['明天晚上在餐廳吃飯後集合', 'event', '吃飯後集合', '2026-12-24', null],
  ['明天吃完飯後散步', 'event', '散步', '2026-12-24', null]
]));

test('加入夜曲的「入夜」不是時間', () => { const [d] = read('加入夜曲'); assert.match(d.title, /夜曲/); assert.equal(d.start, null); });

// 「記得」後面是去問人、跟人說：那是另一個動作，自己成一件待辦（掛成前一件的小步驟，待辦清單上就看不到）
test('前面已經有一件事，後面「記得問誰…」「記得跟誰說…」自己成一件；要帶、要準備的才是小步驟', () => {
  const say = (text) => read(text).map((d) => `${d.kind}:${d.title}${d.checklist?.length ? '｜' + d.checklist.map((c) => c.title).join('、') : ''}`);
  for (const [text, ...want] of [
    ['海報這週五以前要送印，記得問阿哲星期六有沒有空', 'task:海報要送印', 'task:問阿哲星期六有沒有空'],
    ['明天下午三點開會，記得跟老闆說會晚到', 'event:開會', 'task:跟老闆說會晚到'],
    ['明天下午三點開會，記得問阿哲要不要來', 'event:開會', 'task:問阿哲要不要來'],
    ['明天下午三點開會別忘了跟小安說改地點', 'event:開會', 'task:跟小安說改地點'],
    ['海報這週五以前要送印。記得問阿哲星期六有沒有空', 'task:海報要送印', 'task:問阿哲星期六有沒有空'],
    // 後面再說要帶什麼，還是原本那件事的
    ['週五看牙，記得問醫生能不能吃冰，帶健保卡', 'event:看牙｜健保卡', 'task:問醫生能不能吃冰'],
    ['明天下午三點開會，記得帶筆電，記得跟老闆說會晚到', 'event:開會｜筆電', 'task:跟老闆說會晚到'],
    // 要帶、要準備、要先辦的照舊是小步驟
    ['明天下午三點開會，記得帶設計稿', 'event:開會｜設計稿'], ['週五看醫生，記得帶健保卡', 'event:看醫生｜健保卡'], ['週六聚餐別忘了訂位', 'event:聚餐｜訂位'], ['海報週五送印，記得打給印刷廠', 'event:海報送印｜打給印刷廠'], ['明天開會，記得通知大家', 'event:開會｜通知大家'], ['明天開會，記得帶給老闆說明用的資料', 'event:開會｜給老闆說明用的資料']
  ]) assert.deepEqual(say(text), want, text);
  // 話裡的星期六不是這兩件事的時間；同一句用逗號接著的，日期照舊跟前一件
  const [a, b] = read('海報這週五以前要送印，記得問阿哲星期六有沒有空'); assert.equal(a.due, '2026-12-25'); assert.equal(b.due, '2026-12-25'); assert.equal(b.dueTime || null, null);
  // 另起一行的不跟
  assert.deepEqual(read('海報這週五以前要送印\n記得問阿哲星期六有沒有空').map((d) => [d.title, d.due || null]), [['海報要送印', '2026-12-25'], ['問阿哲星期六有沒有空', null]]);
});

test('早班、晚班是班別，不是「明天早上」的班：字留在名稱裡', () => {
  for (const [text, title] of [['明天早班', '早班'], ['明天晚班開會', '晚班開會'], ['明天早班和晚班對調', '早班和晚班對調'], ['後天夜班', '夜班']]) { const [d] = read(text); assert.equal(d.title, title, text); assert.equal(d.date || d.due, text.startsWith('後天') ? '2026-12-25' : '2026-12-24', text); assert.equal(d.start || null, null, text); }
  // 真的在說早上、晚上的照舊
  assert.equal(read('明早八點開會')[0].start, '08:00'); assert.deepEqual(read('明天晚上吃飯')[0].fuzzy?.map((f) => f.field), ['start']);
});

// 下面幾組用同一種寫法比：種類:名稱｜小步驟
const brief = (text) => read(text).map((d) => `${d.kind}:${d.title}${d.checklist?.length ? '｜' + d.checklist.map((c) => c.title).join('、') : ''}`);

test('拆出「跟誰說」那一件之後，後面補的地點、提醒、要帶的東西還是原本那件事的，不是那件待辦的', () => {
  const [a, b] = read('明天下午三點開會，記得跟老闆說會晚到，在三樓會議室'); assert.deepEqual([a.kind, a.title, a.start, a.location], ['event', '開會', '15:00', '三樓會議室']); assert.deepEqual([b.kind, b.title, b.location || null], ['task', '跟老闆說會晚到', null]);
  // 提前十分鐘是開會的提醒；那件待辦沒有時刻，沒有東西可以提前
  const [c, d] = read('明天下午三點開會，記得跟老闆說會晚到，提前十分鐘提醒我'); assert.deepEqual(c.reminders.map((r) => r.offsetMinutes), [10]); assert.deepEqual([d.title, d.reminders.length], ['跟老闆說會晚到', 0]);
  // 中間沒有停頓就拆開的也一樣
  const [e, f] = read('明天下午三點開會別忘了跟小安說改地點，在三樓'); assert.deepEqual([e.title, e.location, f.title, f.location || null], ['開會', '三樓', '跟小安說改地點', null]);
  for (const [text, ...want] of [
    ['明天開會，記得跟老闆說會晚到，穿正式一點', 'event:開會｜正式一點', 'task:跟老闆說會晚到'],
    ['買牛奶，記得問媽媽要不要雞蛋，還有麵包', 'task:買牛奶｜麵包', 'task:問媽媽要不要雞蛋'],
    ['明天開會，記得跟老闆說會晚到，記得問阿哲要不要來', 'event:開會', 'task:跟老闆說會晚到', 'task:問阿哲要不要來']
  ]) assert.deepEqual(brief(text), want, text);
  for (const text of ['明天開會，記得跟老闆說會晚到，穿正式一點', '買牛奶，記得問媽媽要不要雞蛋，還有麵包']) { const told = read(text)[1]; assert.equal(told.note, '', text); assert.equal(told.checklist.length, 0, text); }
  // 開會那一行是另起一行的，「跟小安說」和它寫在同一段：日期跟著開會，不因為換過行就掉了
  assert.deepEqual(read('買牛奶\n明天下午三點開會別忘了跟小安說改地點').map((x) => [x.title, x.date || x.due || null]), [['買牛奶', null], ['開會', '2026-12-24'], ['跟小安說改地點', '2026-12-24']]);
  // 換行之後才補的地點、要帶的東西，也還是原本那件事的
  assert.deepEqual(read('週五看牙\n記得問醫生能不能吃冰\n記得帶健保卡').map((x) => [x.title, x.checklist.map((c) => c.title)]), [['看牙', ['健保卡']], ['問醫生能不能吃冰', []]]);
  // 後面是另一件有自己時間的事：照樣是新的一件，日期跟著前面
  assert.deepEqual(read('明天下午三點開會，記得跟老闆說會晚到，四點去接小孩').map((x) => [x.title, x.date || x.due, x.start || null]), [['開會', '2026-12-24', '15:00'], ['跟老闆說會晚到', '2026-12-24', null], ['去接小孩', '2026-12-24', '16:00']]);
});

test('「別忘了問…」「別忘記問…」「不要忘記跟…說」和「記得」一樣：那段話自己成一件，話裡的星期六不會變成一件假日程', () => {
  for (const [text, ...want] of [
    ['海報這週五以前要送印，別忘了問阿哲星期六有沒有空', 'task:海報要送印', 'task:問阿哲星期六有沒有空'],
    ['海報這週五以前要送印，別忘記問阿哲星期六有沒有空', 'task:海報要送印', 'task:問阿哲星期六有沒有空'],
    ['海報這週五以前要送印，不要忘了問阿哲星期六有沒有空', 'task:海報要送印', 'task:問阿哲星期六有沒有空'],
    ['明天開會，不要忘記跟老闆說下週請假', 'event:開會', 'task:跟老闆說下週請假'],
    ['週五看牙，別忘了問醫生能不能吃冰', 'event:看牙', 'task:問醫生能不能吃冰'],
    ['千萬別忘記問房東週日能不能看房', 'task:問房東週日能不能看房'],
    // 要帶、要先辦的照舊是小步驟
    ['週六聚餐別忘記訂位', 'event:聚餐｜訂位'], ['明天開會，千萬別忘了帶合約', 'event:開會｜合約'], ['明天開會，不要忘記帶筆電', 'event:開會｜筆電']
  ]) { assert.deepEqual(brief(text), want, text); assert.ok(read(text).every((d) => !/沒有空|能不能/.test(d.title) || d.kind === 'task'), text); }
  for (const text of ['海報這週五以前要送印，別忘了問阿哲星期六有沒有空', '海報這週五以前要送印，別忘記問阿哲星期六有沒有空']) assert.deepEqual(read(text).map((d) => d.date || d.due), ['2026-12-25', '2026-12-25'], text);
  // 話裡的週日不是這件事的日期
  assert.equal(read('千萬別忘記問房東週日能不能看房')[0].due || null, null);
});

test('「明晚班親會」「明早班會」「今晚班機延誤」：班是後面那個詞的，前面照樣是時段，名稱不帶早、晚', () => {
  for (const [text, title, day] of [['明晚班親會', '班親會', '2026-12-24'], ['明早班會', '班會', '2026-12-24'], ['今晚班機延誤', '班機延誤', '2026-12-23'], ['明晚班上聚餐', '班上聚餐', '2026-12-24'], ['明晚班上同學聚餐', '班上同學聚餐', '2026-12-24'], ['週六晚班級聚會', '班級聚會', '2026-12-26'], ['明晚班遊說明會', '班遊說明會', '2026-12-24']]) {
    const [d] = read(text); assert.deepEqual([d.kind, d.title, d.date], ['event', title, day], text); assert.deepEqual(d.fuzzy.map((f) => f.field), ['start'], `${text}：還是要問幾點`);
  }
  // 真的是班別的照舊留在名稱裡，沒有時段
  for (const [text, title] of [['明天早班會議', '早班會議'], ['明天晚班上班', '晚班上班'], ['明天早班的同事聚餐', '早班的同事聚餐'], ['明天早班改晚班', '早班改晚班']]) { const [d] = read(text); assert.equal(d.title, title, text); assert.deepEqual(d.fuzzy, [], text); }
});

test('要講給別人聽的話，句尾的「了」是話的一部分，不當成語氣詞拿掉', () => {
  for (const [text, ...want] of [
    ['明天開會，記得跟老闆說我不去了', 'event:開會', 'task:跟老闆說我不去了'], ['明天聚餐記得跟大家說地點改了', 'event:聚餐', 'task:跟大家說地點改了'],
    ['跟老闆說我不去了', 'task:跟老闆說我不去了'], ['記得跟媽媽說我吃過了', 'task:跟媽媽說我吃過了'],
    // 不是在轉告的，句尾的「了」照舊拿掉
    ['明天交報告了', 'task:交報告'], ['明天下午三點開會了', 'event:開會']
  ]) assert.deepEqual(brief(text), want, text);
});

test('「問阿哲星期六有沒有空」是要去問阿哲，不是在問自己的日曆；「問一下明天有什麼行程」才是', () => {
  for (const text of ['問阿哲星期六有沒有空', '問媽媽明天有沒有事', '問一下阿哲星期六有沒有空', '問老師下週有沒有課', '問他明天幾點開會']) assert.equal(parseQuery(text, CTX), null, text);
  for (const [text, type] of [['問一下明天有什麼行程', 'list'], ['請問明天幾點開會', 'next'], ['星期六有沒有空', 'free'], ['想問這週哪天有空', 'free'], ['問你明天有什麼行程', 'list']]) assert.equal(parseQuery(text, CTX)?.type, type, text);
});
