// 抽待辦、日程、名詞解釋。每條規則都有「該抓」和「長得像但不該抓」兩種句子。
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { extractTasks, extractEvents, extractFacts } from '../../chizu/text/extract.mjs';
import { CORPUS, CTX } from './text-corpus.test.mjs';

const now = '2026-12-23T10:00:00+08:00'; // 星期三
const noParser = !existsSync(new URL('../../chizu/nl/index.mjs', import.meta.url)) && '日程解析（chizu/nl/index.mjs）還沒有';

// [原文, [[標題要含, 期限?, 對象?], …]]；空陣列＝不是待辦
const TASKS = [
  ['記得明天帶健保卡', [['帶健保卡', '2026-12-24']]],
  ['別忘了星期五交報告', [['交報告', '2026-12-25']]],
  ['TODO: 修好登入頁的錯誤訊息', [['修好登入頁的錯誤訊息']]],
  ['待辦：買牛奶、繳電費、回信給老師', [['買牛奶'], ['繳電費'], ['回信給老師']]],
  ['請阿哲在週五前把合約寄出去', [['把合約寄出去', '2026-12-25', '阿哲']]],
  ['麻煩小美訂餐廳，六個人，週六晚上七點', [['訂餐廳', null, '小美']]],
  ['請行政部處理這個月的報帳', [['處理這個月的報帳', null, '行政部']]],
  ['@大衛 幫我確認場地', [['確認場地', null, '大衛']]],
  ['下週一要交期末報告', [['交期末報告', '2026-12-28']]],
  ['期末報告下週一交', [['交期末報告', '2026-12-28']]],
  ['報名 12/30 截止', [['報名', '2026-12-30']]],
  ['我要在月底前把房租匯給房東', [['把房租匯給房東', '2026-12-31']]],
  ['護照快過期了，要去換新的', [['換新的']]],
  ['冰箱的濾心還沒換，週末處理一下', [['換冰箱的濾心']]],
  ['今天晚上八點前回覆 Kevin 的信', [['回覆 Kevin 的信', '2026-12-23']]],
  ['下午五點前把簡報寄給客戶', [['把簡報寄給客戶', '2026-12-23']]],
  ['- [ ] 12/28 15:00 前上傳作品集', [['上傳作品集', '2026-12-28']]],
  ['☐ 洗車\n☑ 倒垃圾\n☐ 剪頭髮', [['洗車'], ['剪頭髮']]],
  ['## 下一步\n1. 小安整理訪談逐字稿（12/26）\n2. 阿哲：畫新版流程圖\n3. 跟客戶約時間', [['整理訪談逐字稿', '2026-12-26', '小安'], ['畫新版流程圖', null, '阿哲'], ['跟客戶約時間']]],
  ['Please send me the signed form by Friday.', [['send me the signed form', '2026-12-25']]],
  ['I need to renew my passport before March 3.', [['renew my passport', '2027-03-03']]],
  ["Don't forget to water the plants.", [['water the plants']]],
  ['Remember to call the dentist tomorrow', [['call the dentist', '2026-12-24']]],
  ['Next steps:\n- Ana to draft the survey\n- Tom: book the room for Jan 5', [['draft the survey', null, 'Ana'], ['book the room', '2027-01-05', 'Tom']]],
  ['明天までにレポートを提出してください。', [['レポート', '2026-12-24']]],
  ['| 事項 | 負責人 | 期限 | 狀態 |\n| --- | --- | --- | --- |\n| 寫新聞稿 | 小芸 | 12/28 | 進行中 |\n| 訂場地 | 阿凱 | 12/20 | 完成 |\n| 印傳單 | | 1/5 | 未開始 |', [['寫新聞稿', '2026-12-28', '小芸'], ['印傳單', '2027-01-05']]],
  ['出發前要做的事：\n- 換日幣\n- 買旅平險\n- 印訂房確認單', [['換日幣'], ['買旅平險'], ['印訂房確認單']]],
  ['週五前要完成：\n- 報告初稿\n- 簡報十頁', [['報告初稿', '2026-12-25'], ['簡報十頁', '2026-12-25']]],
  ['會議結束。小安負責更新網站，阿哲負責測試，我負責寫公告。', [['更新網站', null, '小安'], ['測試', null, '阿哲'], ['寫公告']]],
  ['這份合約交給佩君處理', [['合約', null, '佩君']]],
  ['該繳停車費了', [['繳停車費']]],
  ['急：回覆國稅局的公文', [['回覆國稅局的公文']]],
  ['提醒我週日打電話給奶奶', [['打電話給奶奶', '2026-12-27']]],
  ['作業：寫完習題 3-1 到 3-5，下週三交', [['寫完習題', '2026-12-30']]],
  ['还没交水费，记得这周去便利店缴', [['水费'], ['缴']]],
  ['记得把会议纪录发给所有人。', [['把会议纪录发给所有人']]],
  ['能不能請你週四前幫我看一下履歷？', [['看一下履歷', '2026-12-24']]],
  ['三天內回覆房東要不要續約', [['回覆房東', '2026-12-26']]],
  ['我會在下週二前把草稿寄給你', [['把草稿寄給你', '2026-12-29']]],
  // 一句話裡好幾件：每一段自己就是一件事才拆開
  ['最近想開發新的功能，還要整理角色資料、設計新介面，另外記得複習日文。', [['開發新的功能'], ['整理角色資料'], ['設計新介面'], ['複習日文']]],
  ['明天要整理房間、洗衣服', [['整理房間', '2026-12-24'], ['洗衣服', '2026-12-24']]], ['記得買牛奶、雞蛋', [['買牛奶、雞蛋']]], ['記得帶健保卡、雨傘', [['帶健保卡、雨傘']]], ['記得檢查、更新文件', [['檢查、更新文件']]],
  ['週末想把陽台整理一下，順便把枯掉的盆栽丟掉', [['把陽台整理一下'], ['把枯掉的盆栽丟掉']]],
  // ---- 不是待辦 ----
  ['我記得小時候常常去阿嬤家', []], ['不要忘記自己是誰', []], ['昨天把報告交出去了', []], ['這部片要兩個半小時', []], ['請問這附近有便利商店嗎？', []],
  ['他說週五前會把錢還我', []], ['今天要下雨了', []], ['如果明天下雨，就要改到下週', []], ['人要懂得休息', []], ['要是早點出門就好了', []],
  ['我需要一點時間', []], ['重要的是要保持微笑', []], ['需要的材料有三種', []], ['做麵包要有耐心', []], ['公司宣布明年要搬到台中', []],
  ['每天要喝兩千 cc 的水', []], ['請假單已經交了', []], ['我要一杯熱拿鐵', []], ['這題要用公式解', []], ['新版預計一月十五日上線', []],
  ['Please let me know if you have any questions.', []], ['We had to wait for two hours.', []], ['You need to understand the difference between let and var.', []], ['The meeting is on Friday.', []],
  ['這週好累，只想躺著', []], ['面試官問我為什麼要換工作', []], ['跑完步記得拉筋是很重要的習慣', []], ['電影還沒開始就睡著了', []], ['天還沒亮就出門了', []],
  ['作業好多，寫到半夜', []], ['把水煮滾，再放麵條', []], ['鹽要最後放', []], ['她要我陪她去看醫生', []], ['媽媽叫我早點回家', []], ['週末去了一趟宜蘭', []],
  ['最近想換工作，壓力好大', []], ['最近想學畫畫，不過一直沒時間', []], ['下週要開三個會', []], ['明天是媽媽生日', []], ['等一下要睡了', []], ['我們必須承認自己會犯錯', []], ['現在是下午三點，陽光很好。', []]
];

for (const [name, list] of [['該做的事都抽得到，期限與對象也對', TASKS.filter((x) => x[1].length)], ['日記、敘述、條件句、別人的事、過去的事都不算', TASKS.filter((x) => !x[1].length)]]) {
  test(`待辦：${name}（${list.length} 句）`, () => {
    const wrong = [];
    for (const [text, want] of list) {
      const got = extractTasks(text, { now }), left = [...got], bad = [];
      for (const [has, due, who] of want) {
        const i = left.findIndex((x) => x.title.includes(has));
        if (i < 0) { bad.push('漏 ' + has); continue; }
        const [g] = left.splice(i, 1);
        if (due && g.due !== due) bad.push(`${has} 的期限 ${g.due}，應該是 ${due}`);
        if ((g.assignee || undefined) !== (who || undefined)) bad.push(`${has} 的對象 ${g.assignee}，應該是 ${who}`);
      }
      if (left.length) bad.push('多抓 ' + left.map((g) => g.title).join('、'));
      if (bad.length) wrong.push(`${JSON.stringify(text)}：${bad.join('；')}`);
    }
    assert.deepEqual(wrong, []);
  });
}

test('待辦：@某人黏著內文、收件人不是負責人、@所有人不算對象', () => {
  const one = (t) => extractTasks(t, { now }).map((x) => [x.title, x.due || '', x.assignee || '']);
  assert.deepEqual(one('@阿哲週五前把圖壓縮完'), [['把圖壓縮完', '2026-12-25', '阿哲']]);
  assert.deepEqual(one('首頁圖太大，@阿哲週五前把圖壓縮完，@小芸寫公告'), [['把圖壓縮完', '2026-12-25', '阿哲'], ['寫公告', '', '小芸']]);
  assert.deepEqual(one('@kevin please send the deck by Friday'), [['send the deck', '2026-12-25', 'kevin']]);
  assert.equal(one('寄給 @小安 看一下')[0]?.[2] || '', '');
  assert.deepEqual(one('@所有人 記得交報告'), [['交報告', '', '']]);
});

test('待辦：位置對得回原文、依原文順序、同一件事不重複、有把握程度', () => {
  const text = '# 週會\n\n- [ ] 寄合約給客戶（12/28）\n- [x] 訂會議室\n\n記得寄合約給客戶。請小美在 12/30 前訂便當，急！\n【急】回覆國稅局', list = extractTasks(text, { now });
  assert.deepEqual(list.map((t) => t.title), ['寄合約給客戶', '訂便當', '回覆國稅局']);
  for (const t of list) { assert.ok(text.slice(...t.span).includes(t.title.slice(0, 2)), t.title); assert.ok(t.confidence > 0 && t.confidence <= 1); }
  assert.ok(list.every((t, i) => !i || t.span[0] > list[i - 1].span[0]));
  assert.equal(list[2].priority, 'high');
});

test('待辦：沒有現在時間就不猜日期；空的、怪的輸入回空陣列', () => {
  const [t] = extractTasks('記得明天帶健保卡');
  assert.ok(t.title.includes('帶健保卡') && t.due === undefined);
  for (const x of ['', null, undefined, '   ', '。。。', 42]) assert.deepEqual(extractTasks(x, { now }), []);
});

// ---------- 名詞解釋 ----------
const FACTS = [
  ['粒線體是細胞的能量工廠，負責產生 ATP。', [['粒線體', '能量工廠']]], ['光合作用：植物利用光能製造葡萄糖的過程。', [['光合作用', '葡萄糖']]],
  ['通貨膨脹（物價持續上漲、錢變薄）會影響存款。', [['通貨膨脹', '物價持續上漲']]], ['API（Application Programming Interface）是程式之間溝通的方式。', [['API', '程式之間溝通']]],
  ['| 單字 | 意思 |\n| --- | --- |\n| 勉強 | 學習 |\n| 会議 | 開會 |', [['勉強', '學習'], ['会議', '開會']]],
  ['所謂「沉沒成本」，是指已經付出、無論怎麼選都拿不回來的成本。', [['沉沒成本', '拿不回來']]], ['地點：三樓會議室', []], ['時間：12/24', []], ['我是台北人。', []], ['今天是星期三。', []], ['這是我的書。', []],
  ['HTTP is a protocol for transferring hypertext.', [['HTTP', 'protocol']]], ['巴夫洛夫提出古典制約理論。', []], ['赤壁賦是蘇軾寫的文章', [['赤壁賦', '蘇軾']]], ['電話：0912-345-678', []], ['電影是很好看的', []],
  ['機會成本是指為了得到某樣東西而必須放棄的最高價值選項', [['機會成本', '放棄']]], ['DNA 又稱去氧核醣核酸', [['DNA', '去氧核醣核酸']]], ['複利的意思是利息再生利息。', [['複利', '利息']]],
  ['台北 101 位於信義區，是台灣最高的建築。', [['台北 101', '最高的建築']]], ['鯨魚不是魚', []], ['Python 是一種直譯式的程式語言。', [['Python', '直譯式']]], ['結論：下週再討論。', []], ['阿哲：我來處理', []],
  ['牛頓第一定律，又叫慣性定律，說的是不受外力的物體會維持原本的運動狀態。', [['牛頓第一定律', '不受外力']]], ['速度＝距離÷時間', [['速度', '距離']]], ['const total = price * 3;', []], ['- ephemeral - 短暫的\n- resilient → 有韌性的', [['ephemeral', '短暫'], ['resilient', '韌性']]],
  ['台北 → 高雄 → 墾丁', []], ['手機（螢幕破了）送修', []], ['會議（改到下午）', []], ['小美（剛回國）也會來', []], ['重點是三點開始', []], ['我最喜歡的季節是秋天', []], ['問題是錢不夠', []], ['A stock is a share of ownership in a company.', [['stock', 'share']]],
  ['The meeting is on Friday.', []], ['It is a good idea.', []], ['季風：隨季節改變風向的風。', [['季風', '風向']]], ['物體不受外力時會維持原本的狀態，這個性質稱為慣性。', [['慣性', '維持']]], ['閏年是指二月有 29 天的年份。', [['閏年', '29']]],
  ['「ありがとう」とは感謝を表す言葉です。', [['ありがとう', '感謝']]], ['早餐：蛋餅、豆漿', []], ['火車 → 09:12 出發', []], ['咖啡是我每天的動力', []], ['水是由氫和氧組成的化合物。', [['水', '氫']]]
];

test(`名詞解釋：定義抽得到，欄位、對話、行程不算（${FACTS.length} 句）`, () => {
  const wrong = [];
  for (const [text, want] of FACTS) {
    const got = extractFacts(text), missed = want.filter(([term, has]) => !got.some((g) => g.term === term && g.definition.includes(has)));
    if (missed.length || got.length > want.length) wrong.push(`${JSON.stringify(text)} → ${JSON.stringify(got.map((g) => [g.term, g.definition]))}`);
    for (const g of got) assert.ok(text.slice(...g.span).includes(g.term), g.term);
  }
  assert.deepEqual(wrong, []);
});

test('名詞解釋：同一個名詞只留最完整的那條，種類分得開', () => {
  const list = extractFacts('粒線體：很重要。\n粒線體是一種負責產生能量的胞器。\n\n| 單字 | 意思 |\n| --- | --- |\n| 勉強 | 學習 |\n\n| 項目 | 名稱 |\n| --- | --- |\n| 最高峰 | 玉山 |');
  assert.equal(list.filter((f) => f.term === '粒線體').length, 1);
  assert.equal(list.find((f) => f.term === '粒線體').kind, 'is');
  assert.equal(list.find((f) => f.term === '勉強').kind, 'vocab');
  assert.equal(list.find((f) => f.term === '最高峰').kind, 'table');
});

// ---------- 日程 ----------
// [原文, [[標題要含, 日期（*＝重複）, 開始?, 地點?, 結束的日期或時刻?], …]]
const EVENTS = [
  ['下週二下午三點在三樓會議室跟設計部開會，討論首頁改版。', [['開會', '2026-12-29', '15:00', '三樓會議室']]],
  ['醫生說一月十二日上午九點半再回診一次，要空腹。', [['回診', '2027-01-12', '09:30']]],
  ['12/28（一）\n- 08:50 桃園起飛\n- 12:20 抵達關西機場\n- 15:00 飯店入住', [['起飛', '2026-12-28', '08:50'], ['關西', '2026-12-28', '12:20'], ['入住', '2026-12-28', '15:00']]],
  ['原本週四的會議改到下週二下午三點。', [['會議', '2026-12-29', '15:00']]],
  ['週五不用開會，大家提早下班。', []],
  ['如果週六早上十點雨停了就去爬山。', []],
  ['昨天下午三點開了一個很長的會。', []],
  ['和小美約好週六晚上七點在信義區吃飯，記得先訂位。', [['吃飯', '2026-12-26', '19:00', '信義區']]],
  ['1/16–1/18 去台中出差，住在火車站附近。', [['出差', '2027-01-16', null, null, '2027-01-18']]],
  ['這部電影十二點才演完，看完好累。', []],
  ['我有三點建議：第一，早點開始。', []],
  ['Team dinner on Friday at 7pm at Din Tai Fung.', [['dinner', '2026-12-25', '19:00']]],
  ['The interview is scheduled for January 5 at 10:30am, on Zoom.', [['interview', '2027-01-05', '10:30']]],
  ['期中考：一月十四日、十五日', [['期中考', '2027-01-14']]],
  ['活動名稱：讀書會\n時間：12/27（日）14:00–16:00\n地點：信義區某咖啡店', [['讀書會', '2026-12-27', '14:00', '信義區某咖啡店', '16:00']]],
  ['| 時間 | 活動 | 地點 |\n| --- | --- | --- |\n| 12/26 10:00 | 報到 | 一樓大廳 |\n| 12/26 10:30 | 開場演講 | 國際廳 |', [['報到', '2026-12-26', '10:00', '一樓大廳'], ['開場演講', '2026-12-26', '10:30', '國際廳']]],
  ['今天早上八點起床，九點開始寫報告。', []],
  ['晚上七點半看牙醫，在民生東路那家。', []],
  ['週會固定每週一早上十點。', [['週會', '*', '10:00']]],
  ['每週三晚上七點在社區中心上瑜珈課。', [['瑜珈課', '*', '19:00', '社區中心']]],
  ['小明的婚禮是 2/14 中午，在圓山飯店。', [['婚禮', '2027-02-14', null, '圓山飯店']]],
  ['航班資訊：BR108，12/28 08:50 起飛，桃園第二航廈。', [['起飛', '2026-12-28', '08:50']]],
  ['合約 1/31 到期，要在那之前談好續約。', []],
  ['電費 12/31 前要繳。', []],
  ['展覽到 3/15 為止，有空想去看。', []],
  ['記者表示，捷運新線將於 1/15 上午十點通車。', []],
  ['週六下午要不要一起去看展？', []],
  ['下午兩點到四點和客戶開視訊會議', []],
  ['明天下午兩點到四點和客戶開視訊會議。', [['視訊會議', '2026-12-24', '14:00', null, '16:00']]],
  ['考試日期是 1/20 和 1/21，地點在原教室。', [['考試', '2027-01-20']]],
  ['飯店 12/28 入住、1/1 退房。', [['入住', '2026-12-28'], ['退房', '2027-01-01']]],
  ['下次門診：1/19 14:15，王醫師，三診。', [['門診', '2027-01-19', '14:15']]],
  ['# 台南兩天一夜\n\n1/9（六）\n09:12 高鐵台北出發\n11:00 到台南\n12:00 吃牛肉湯\n\n1/10（日）\n10:30 看美術館', [['出發', '2027-01-09', '09:12'], ['台南', '2027-01-09', '11:00'], ['牛肉湯', '2027-01-09', '12:00'], ['美術館', '2027-01-10', '10:30']]],
  ['這份報告週五下午五點前要交。', []],
  ['# 社區讀書會通知\n\n各位鄰居好，下個月第一次聚會訂在一月八日（五）晚上七點，地點在活動中心二樓。請自備書本。', [['讀書會', '2027-01-08', '19:00', '活動中心二樓']]]
];

test(`日程：約好的時間抽得到，取消、假設、過去、新聞、期限不算（${EVENTS.length} 句）`, { skip: noParser }, async () => {
  const wrong = [];
  for (const [text, want] of EVENTS) {
    const got = await extractEvents(text, { now, tz: 'Asia/Taipei', prefs: {} }), left = [...got], bad = [];
    for (const [has, date, start, place, end] of want) {
      const i = left.findIndex((x) => x.title.includes(has) && (date === '*' ? x.recurrence : x.date === date));
      if (i < 0) { bad.push(`漏 ${has} ${date}`); continue; }
      const [g] = left.splice(i, 1);
      if (start && g.start !== start) bad.push(`${has} 開始 ${g.start}`);
      if (place && g.location !== place) bad.push(`${has} 地點 ${g.location}`);
      if (end && g.end !== end && g.endDate !== end) bad.push(`${has} 結束 ${g.endDate} ${g.end}`);
    }
    if (left.length) bad.push('多抓 ' + left.map((g) => g.title).join('、'));
    if (bad.length) wrong.push(`${JSON.stringify(text)}：${bad.join('；')}`);
  }
  assert.deepEqual(wrong, []);
});

test('日程：語料 40 篇裡標註的 8 個日程都抽到，其他篇一個都沒有', { skip: noParser }, async () => {
  for (const d of CORPUS) {
    const got = await extractEvents(d.text, CTX);
    if (!d.events) assert.deepEqual(got.map((g) => g.title), [], d.id); else assert.ok(got.length >= d.events && got.length <= d.events + 1, `${d.id} ${got.length}`);
    for (const g of got) {
      assert.equal(g.kind, 'event');
      assert.ok(g.title && (g.date >= '2026-12-23'), d.id);
      for (const s of g.spans) assert.equal(d.text.slice(s.from, s.to), s.text);
    }
  }
});

test('日程：交給解析器的是一句乾淨的話，解析器壞掉也不影響其他句', async () => {
  const seen = [], fake = (t) => { seen.push(t); if (t.includes('壞')) throw new Error('壞了'); return { items: [{ kind: 'event', title: t, date: '2026-12-29', start: '15:00', spans: [{ field: 'date', from: 0, to: 3, text: t.slice(0, 3) }] }] }; };
  const text = '下週二下午三點開會，如果下雨就改線上。\n下週三下午三點開壞掉的會議。\n12/28 桃園 08:50 起飛，記得帶護照。', got = await extractEvents(text, { now, parseSchedule: fake });
  assert.deepEqual(seen.map((x) => x.replace(/\s+/g, '')), ['下週二下午三點開會', '下週三下午三點開壞掉的會議', '12/2808:50桃園起飛']);
  assert.equal(got.length, 2);
  assert.equal(text.slice(got[0].spans[0].from, got[0].spans[0].to), '下週二');
  assert.deepEqual(await extractEvents(text, { now, parseSchedule: () => null }), []);
  assert.deepEqual(await extractEvents(text, {}), []); // 沒有現在時間就不猜
  assert.deepEqual(await extractEvents('', { now }), []);
});
