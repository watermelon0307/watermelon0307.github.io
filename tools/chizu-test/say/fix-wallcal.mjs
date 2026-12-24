// 日曆牆的工具：換檢視、開關圖層、排班（班別是預設的早班、晚班、大夜班、休假）
const DAY = /^\d{4}-\d\d-\d\d$/;
export default [
  // 換檢視：要說到「檢視」，或點名是日曆裡的哪一種
  ['切到週檢視', 'show_calendar', { view: 'week' }], ['看月檢視', 'show_calendar', { view: 'month' }], ['日曆換成週檢視', 'show_calendar', { view: 'week' }], ['用清單檢視看', 'show_calendar', { view: 'list' }], ['打開日曆的課程表', 'show_calendar', { view: 'classes' }],
  // 別人接的不搶：專案的甘特圖、日曆牆那一頁、輪班表的指令
  ['打開甘特圖', 'project_gantt'], ['打開日曆牆', 'open_page|use_feature:打開日曆牆'], ['打開輪班表', 'use_feature:輪班表|show_calendar'],
  // 圖層
  ['日曆不要顯示習慣', 'set_calendar_layer', { layer: 'habits', on: false }], ['把作品交稿的日期顯示在日曆上', 'set_calendar_layer', { layer: 'works', on: true }], ['日曆顯示農曆', 'set_calendar_layer', { layer: 'lunar', on: true }], ['日曆上顯示小安的待辦', 'null|?find|?ask|?do|?change'],
  // 排班：哪一天（或哪一段）排哪一班；一串班別就是照順序輪
  ['明天排早班', 'set_shift', { from: DAY, shift: '早班' }], ['下週一到週五排晚班', 'set_shift', { from: DAY, to: DAY, shift: '晚班' }], ['2027/1/5 到 1/9 排大夜班', 'set_shift', { from: '2027-01-05', to: '2027-01-09', shift: '大夜班' }], ['把後天的班改成休假', 'set_shift', { shift: '休假' }], ['12/28 排休', 'set_shift', { shift: '休假' }],
  ['這個月照早早晚晚休休輪', 'set_shift', { pattern: ['早', '早', '晚', '晚', '休', '休'] }], ['下個月排早早晚晚休休', 'set_shift', { pattern: ['早', '早', '晚', '晚', '休', '休'] }], ['清掉下週的班', 'set_shift', { shift: '清除' }],
  // 點名原本那一班的也是改班
  ['把明天的早班改成晚班', 'set_shift', { from: DAY, shift: '晚班' }], ['明天早班改成晚班', 'set_shift', { from: DAY, shift: '晚班' }], ['明天的早班換成休假', 'set_shift', { shift: '休假' }], ['明天早班改休假', 'set_shift', { shift: '休假' }],
  // 問句不是要開關圖層：問的是現在怎樣、做不做得到
  ['日曆顯示習慣嗎', 'null|?ask|?find'], ['日曆上有顯示農曆嗎', 'null|?ask|?find'], ['日曆有沒有顯示節日', 'null|?ask|?find'], ['可以把農曆顯示在日曆上嗎', 'null|?ask|?find'],
  // 班是一整天一格：說了時段的不是在排班（不能把半天排成整天）；問句、一整段裡只改某一種班的也不接
  ['下午排休', 'create_event|create_task'], ['今天早上排休', 'create_event|create_task'], ['明天晚上排早班', 'create_event|create_task'], ['明天早班改成晚班可以嗎', 'null|?change|?ask'], ['下週的早班改成晚班', 'null|?change'], ['把明天早班的鬧鐘改成六點', 'change_alarm'],
  // 有同樣的字，但不是在排班
  ['明天上早班前買咖啡', 'create_task'], ['明天早班幾點', 'search_events|list_events|query_schedule|find_events|?ask'], ['明天休假', 'create_event|create_task'], ['下週一三五排早班', 'create_event|create_task']
];
