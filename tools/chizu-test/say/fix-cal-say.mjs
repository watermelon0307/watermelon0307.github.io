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
  // 找空檔的條件是附加的，主要還是新增
  ['每週三安排一小時複習日文，如果有其他行程就幫我找另一個空閒時段，週末不要安排。', 'create_event', { title: '複習日文' }], ['隔週週四晚上八點瑜伽 三個月', 'create_event', { title: '瑜伽' }], ['每週三晚上七點讀書會，12/30 不用', 'create_event', { title: '讀書會' }]
];
