// 排首頁、收件箱、腦袋清空、把對話存成筆記
export default [
  // ---- 首頁：加、拿掉、改大小、換位置、換版面 ----
  ['在首頁加一個習慣小工具', 'add_home_widget', { widgets: ['習慣'] }], ['首頁幫我加月曆跟喝水', 'add_home_widget', { widgets: ['月曆', '喝水'] }], ['把番茄鐘放到首頁最上面', 'add_home_widget|change_home'], ['首頁加上喝水', 'add_home_widget'],
  ['把天氣從首頁拿掉', 'change_home', { do: 'remove', widgets: ['天氣'] }], ['首頁不要顯示習慣', 'change_home', { do: 'remove', widgets: ['習慣'] }], ['首頁的日曆放大一點', 'change_home', { do: 'resize', widgets: ['日曆'], size: 'bigger' }], ['把首頁的待辦移到最後面', 'change_home', { do: 'move', to: '最後面' }],
  ['把首頁換成工作模式', 'switch_home', { layout: '工作' }], ['把首頁換回平日', 'switch_home', { layout: '平日' }], ['首頁切到睡前那套', 'switch_home', { layout: '睡前' }], ['首頁依時間自動切換', 'switch_home', { auto: true }], ['首頁不要自動切換', 'switch_home', { auto: false }],
  ['有哪些小工具可以放', 'home_widgets'], ['首頁有哪些版面', 'home_widgets', { what: 'layouts' }], ['新增一個首頁版面叫考試週', 'add_home_layout', { name: '考試週' }], ['新增一個首頁版面', 'add_home_layout', {}], ['把首頁恢復原本的排法', 'change_home', { do: 'reset' }],
  ['打開首頁', 'open_page', { page: 'today' }], ['回到首頁', 'open_page', { page: 'today' }],
  // 有「首頁」「習慣」，但不是在排首頁
  ['首頁設計稿週三前交', 'create_task'], ['首頁的文案下週五交', 'create_task'], ['新增一個每天運動的習慣', 'create_habit', { title: '運動' }], ['我要每天冥想十分鐘的習慣', 'create_habit', { title: '冥想', target: 10 }], ['喝了兩杯水', 'log_water', { cups: 2 }], ['回信給房東', 'create_task'],

  // ---- 先記著：冒號後面照原話進收件箱 ----
  ['先記著：明天三點開會', 'add_inbox', { text: '明天三點開會' }], ['放進收件箱：主角怕冷的原因', 'add_inbox', { text: '主角怕冷的原因' }], ['明天三點開會', 'create_event'], ['記一下：午餐 120', 'log_expense'],
  // ---- 腦袋清空：拆開來，各自猜去處 ----
  ['幫我把腦袋裡的事情清空：買牛奶、繳電話費、週六去看展', 'brain_dump', { text: '買牛奶、繳電話費、週六去看展' }], ['腦袋好亂：要回信給小安、買貓砂、週三看牙醫', 'brain_dump'], ['把這些事情拆開：買牛奶、繳電話費、訂車票', 'brain_dump'], ['腦袋清空', 'use_feature:腦袋清空'], ['清空收件箱', 'sort_inbox'], ['整理房間、洗衣服', 'create_task|create_tasks'],
  // ---- 找重複 ----
  ['找出收件箱裡重複的內容', 'inbox_duplicates', {}], ['收件箱有沒有重複的', 'inbox_duplicates', {}], ['合併收件箱重複的', 'inbox_duplicates', { merge: true }], ['找出重複的檔案', 'find_duplicates|use_feature:找重複的檔案'], ['整理收件箱', 'sort_inbox'],

  // ---- 對話存成筆記 ----
  ['把剛剛的聊天整理成筆記', 'chat_to_note', {}], ['把這段對話存成筆記', 'chat_to_note', {}], ['把最近三則對話存成筆記', 'chat_to_note', { count: 3 }], ['把上一則回答存成筆記', 'chat_to_note', { count: 1 }], ['把剛才的對話重點整理成筆記', 'chat_to_note', { summary: true }],
  ['存成筆記', 'chat_to_note', { count: 1 }], ['把你剛剛說的存成筆記', 'chat_to_note', { count: 1 }], ['把這個對話存起來', 'chat_to_note', {}], ['把這段文字整理成筆記', '?write'], ['把照片存起來', 'create_task'],
  ['把會議記錄整理成筆記', 'meeting_summary|?write'], ['把和小安的聊天整理成筆記', null], ['新增筆記：聊天技巧', 'create_note']
];
