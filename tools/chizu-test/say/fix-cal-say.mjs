// 日程、排程、生日的說法：原本接錯的那句、換個說法，還有「有同樣的字、但不該被接走」的句子
export default [
  // 請誰做事是自己要去找人；請幫我才是客氣話
  ['請老師簽名', 'create_task', { title: '請老師簽名' }], ['請媽媽幫忙拿包裹', 'create_task', { title: '請媽媽幫忙拿包裹' }], ['麻煩房東修水管', 'create_task', { title: '麻煩房東修水管' }], ['請幫我買牛奶', 'create_task|add_to_shopping', { title: '買牛奶' }], ['幫我媽買藥', 'create_task', { title: '幫我媽買藥' }], ['下午三點請老師演講', 'create_event'],
  // 每日、每週、每月在動詞和名詞中間：說的是哪一種筆記，不是每天都要做
  ['完成每日筆記', 'create_task|complete_task'], ['整理每週報告', 'create_task', { title: '整理每週報告' }], ['寫每月總結', 'create_task', { title: '寫每月總結' }], ['更新每週進度表', 'create_task', { title: '更新每週進度表' }],
  ['每日練習日文', 'create_event'], ['提醒我每天吃藥', 'create_task', { title: '吃藥', repeat: { freq: 'daily' } }],
  // 排程：帶出每件事、時數、次數、期限
  ['幫我排寫企劃書六小時、整理資料兩小時，週五前', 'suggest_schedule', { items: [{ title: '寫企劃書', minutes: 360 }, { title: '整理資料', minutes: 120 }] }], ['幫我排這週的行程，讀書三次每次兩小時', 'suggest_schedule', { items: [{ title: '讀書', minutes: 120 }, { title: '讀書', minutes: 120 }, { title: '讀書', minutes: 120 }] }],
  ['幫我排練習簡報兩小時', 'suggest_schedule', { items: [{ title: '練習簡報', minutes: 120 }] }], ['週末幫我排一下讀書三小時', 'suggest_schedule'], ['幫我排今天', 'plan_today'], ['明天下午三點排練', 'create_event'],
  ['報告 12/31 要交，幫我往回排', 'plan_backward', { title: '報告' }],
  // 整批往後、複製、旅行、最忙
  ['明天的會議全部延後一小時', 'shift_events', { query: '會議', minutes: 60 }], ['下週的課都提前半小時', 'shift_events', { query: '課', minutes: -30 }], ['把今天的行程全部移到明天', 'shift_events'], ['把這週的行程複製到下週', 'copy_events'], ['把這段文字複製到剪貼簿', 'list_clips|copy_clip|add_clip|null'],
  ['旅行模式 東京', 'travel_mode', { timezone: 'Asia/Tokyo' }], ['接下來三天我在東京，用當地時間', 'travel_mode', { timezone: 'Asia/Tokyo' }], ['結束旅行模式', 'travel_mode'], ['東京現在幾點', 'convert_unit'],
  ['這週哪天最忙', 'schedule_capacity'], ['下週哪一天比較空', 'schedule_capacity|find_free_slots'],
  ['突然要開會，幫我重新安排今天', 'rearrange_schedule'], ['臨時有事，下午兩點到四點不在，幫我重新安排', 'rearrange_schedule'], ['重新安排書架', 'create_task|null'],
  // 換算時間、拆成卡片，都不是新的日程
  ['把下週三下午三點的會議換算成紐約時間', 'convert_unit', { city: 'America/New_York', time: '15:00' }], ['下週三下午三點和紐約同事開會', 'create_event'], ['把會議筆記拆成卡片', 'split_to_cards'], ['幫我把這些資料畫成長條圖：一月 120、二月 90、三月 150', 'create_sheet'],
  // 生日：聯絡人有的記在聯絡人，沒有的記在倒數，每年都過
  ['爸爸生日是 9 月 15 日', 'add_countdown', { title: '爸爸生日', mode: 'yearly' }], ['外婆農曆八月初三生日', 'add_countdown', { title: '外婆生日', mode: 'yearly', lunar: { month: 8, day: 3 } }], ['每年 9 月 15 日是爸爸生日', 'add_countdown', { title: '爸爸生日' }], ['小安的生日是 3 月 5 日', 'update_contact', { birthday: '--03-05' }], ['小安媽媽的生日是 3/5', 'add_countdown', { title: '小安媽媽生日' }],
  ['9/15 晚上七點爸爸生日派對', 'create_event'], ['每個月 5 號繳房租 12000', 'add_bill', { title: '房租', amount: 12000 }], ['我們在一起是 2020/5/20', 'add_anniversary', { title: '在一起', date: '2020-05-20' }],
  // 問日曆的句子至少要提到時間、行程或約好的事：「多少」「有哪些」不是每一句都在問行程
  ['有幾個會', 'search_events'], ['明天有幾個會', 'search_events'], ['這週有哪些行程', 'search_events'], ['接下來有什麼', 'search_events'], ['等一下有什麼', 'search_events'],
  ['爸爸血壓多少', '?ask|null'], ['媽媽體重多少', '?ask|null'], ['爸爸今天血壓多少', '?ask|null'], ['還剩多少', '?ask|null'], ['有哪些', '?ask|null'],
  // 沒說要找什麼字、但讀得出是哪一天的（數字日期、明早、明年、幾天後、英文）都是在問那天的行程；不能因為句子裡沒有「行程」兩個字就漏接，更不能變成一件叫「沒有事」「幹嘛」的待辦
  ['12/28 有什麼', 'search_events', { from: /-12-28$/, to: /-12-28$/ }], ['1/5 有什麼', 'search_events', { from: /-01-05$/ }], ['2027/1/5 有什麼', 'search_events', { from: '2027-01-05', to: '2027-01-05' }], ['12/28 有幾個', 'search_events', { from: /-12-28$/ }], ['12/28 那天有什麼', 'search_events', { from: /-12-28$/ }],
  ['明早有什麼', 'search_events'], ['明晚有什麼', 'search_events'], ['今早有什麼', 'search_events'], ['明年有什麼', 'search_events', { from: /-01-01$/, to: /-12-31$/ }], ['今年有什麼', 'search_events'], ['三天後有什麼', 'search_events'], ['現在有什麼', 'search_events'],
  ['12/28 有沒有事', 'search_events', { from: /-12-28$/ }], ['1/5 要幹嘛', 'search_events', { from: /-01-05$/ }], ['等等要幹嘛', 'search_events'], ['等下要忙什麼', 'search_events'], ['what do i have tomorrow', 'search_events'], ['do i have anything today', 'search_events'], ['有什麼計畫', 'search_events'], ['有什麼要忙的', 'search_events'],
  // 有那些字、但不是在問行程
  ['幹嘛不早說', 'null|?ask|?feel|?note'], ['計畫書寫完了嗎', '?ask|null'], ['明年是什麼年', '?ask|null'], ['有什麼好看的電影', 'null|?ask|?find'], ['海報這週五以前要送印嗎', '?ask|null'],
  // 「記得問誰…」「記得跟誰說…」接在一件待辦後面：兩件待辦。話裡的「有沒有空」不是在找自己的空檔
  ['海報這週五以前要送印，記得問阿哲星期六有沒有空', 'create_tasks', { items: [{ title: '海報要送印' }, { title: '問阿哲星期六有沒有空' }] }], ['海報這週五以前要送印，記得問阿哲要不要來', 'create_tasks', { items: [{ title: '海報要送印' }, { title: '問阿哲要不要來' }] }],
  ['海報這週五以前要送印，記得跟阿哲說檔案在雲端', 'create_tasks', { items: [{ title: '海報要送印' }, { title: '跟阿哲說檔案在雲端' }] }], ['海報這週五以前要送印，別忘了問阿哲星期六有沒有空', 'create_tasks', { items: [{ title: '海報要送印' }, { title: '問阿哲星期六有沒有空' }] }], ['報告這週五以前要交，記得問老師格式', 'create_tasks', { items: [{ title: '交報告' }, { title: '問老師格式' }] }],
  // 後面只是備註、要帶的東西：還是一件
  ['海報這週五以前要送印，記得帶隨身碟', 'create_task', { title: '海報要送印', checklist: ['隨身碟'] }], ['海報這週五以前要送印，天氣真好', 'create_task', { title: '海報要送印' }], ['海報這週五以前要送印', 'create_task', { title: '海報要送印' }],
  // 接在日程後面的：日曆只會新增日程，那句話掛在日程的小步驟（名稱還在，代表只有一個日程，沒有多出一個沒時間的）
  ['明天下午三點開會，記得跟老闆說會晚到', 'create_event', { title: '開會' }], ['明天下午三點開會，記得問阿哲要不要來', 'create_event', { title: '開會' }], ['明天下午三點開會別忘了跟小安說改地點', 'create_event', { title: '開會' }],
  // 要去問別人、跟別人說的是一件待辦；問自己有沒有空才是找空檔
  ['問阿哲星期六有沒有空', 'create_task', { title: '問阿哲星期六有沒有空' }], ['跟阿哲說我星期六有空', 'create_task', { title: '跟阿哲說我星期六有空' }], ['問媽媽明天有沒有事', 'create_task', { title: '問媽媽明天有沒有事' }], ['記得問阿哲星期六有沒有空', 'create_task', { title: '問阿哲星期六有沒有空' }],
  ['星期六有沒有空', 'find_free_slots'], ['明天下午有空檔嗎', 'find_free_slots'], ['今晚有空嗎', 'find_free_slots'], ['問一下明天有什麼行程', 'search_events'], ['請問明天幾點開會', 'search_events'],
  // 班親會、班會、班機、班上的「班」不是早班晚班：前面是明晚、明早，名稱不帶早晚
  ['明晚班親會', 'create_event', { title: '班親會' }], ['明早班會', 'create_event', { title: '班會' }], ['今晚班機延誤', 'create_event', { title: '班機延誤' }], ['明晚班上聚餐', 'create_event', { title: '班上聚餐' }], ['明天早班會議', 'create_event', { title: '早班會議' }],
  // 連到日程：說的要是日程的名字。只是剛好有日程的標題裡有這個名字（和小安吃晚餐），兩邊又都是別的東西時，讓連東西的工具接
  ['把和小安吃晚餐連到筆記讀書心得', 'link_event_object', { objectQuery: '讀書心得' }], ['把小安連到阿哲', 'link_objects'], ['小安連到阿哲', 'link_objects'], ['把阿哲連到小安', 'link_objects'], ['手機連到電視', 'null|?do|?ask'],
  // 找空檔的條件是附加的，主要還是新增
  ['每週三安排一小時複習日文，如果有其他行程就幫我找另一個空閒時段，週末不要安排。', 'create_event', { title: '複習日文' }], ['隔週週四晚上八點瑜伽 三個月', 'create_event', { title: '瑜伽' }], ['每週三晚上七點讀書會，12/30 不用', 'create_event', { title: '讀書會' }]
];
