// 日程的公式、哪天做得完、路上的時間、來不及的行程、回顧（專案的名稱用範例資料裡的）
export default [
  // 照別的日期算：專案、日程的日期會變，日程跟著變
  ['遊戲開發計畫截止前三個工作天寄給老師', 'create_formula_event', { title: '寄給老師', n: -3, unit: 'workday' }], ['起司開發工作區截止後一週辦慶功宴', 'create_formula_event', { title: '辦慶功宴', n: 1, unit: 'week' }], ['遊戲開發計畫到期前兩天要試玩一次', 'create_formula_event', { title: '試玩一次', n: -2 }],
  // 有同樣的字，但不是照別的日期算
  ['中秋節前七天提醒我訂月餅', 'create_task', { title: '訂月餅' }], ['三天前的行程有哪些', 'search_events|list_events|query_schedule|find_events'], ['後天前交報告', 'create_task', { title: '交報告' }],
  // 哪天做得完
  ['算算遊戲開發計畫哪天做得完', 'estimate_finish', { project: '遊戲開發計畫' }], ['照這個速度，起司開發工作區什麼時候做得完', 'estimate_finish', { project: '起司開發工作區' }], ['遊戲開發計畫來得及做完嗎', 'estimate_finish'],
  // 路上的時間：寫在日程裡；只是提到路上的不算
  ['明天三點在台中看場地，路上 40 分', 'create_event', { title: '看場地' }], ['明天下午三點到台中看場地，車程要一小時', 'create_event'], ['後天早上十點面試，通勤半小時', 'create_event', { title: '面試' }], ['明天早上在路上買早餐', 'create_task', { title: '在路上買早餐' }],
  // 來不及、太趕的行程
  ['這兩週有沒有來不及的行程', 'detect_conflicts'], ['下禮拜的行程會不會太趕', 'detect_conflicts'], ['檢查一下行程有沒有撞到', 'detect_conflicts'], ['趕不上末班車怎麼辦', '?ask'],
  ['日程回顧', 'review_schedule'], ['看看這週的日程回顧', 'review_schedule']
];
