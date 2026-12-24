// 工作回放（那天做了什麼）、「看我…」不是要找的名稱、用說的排分割畫面
export default [
  // 問做過的事
  ['看我上週三做了什麼', 'replay_day'], ['上週三我做了什麼', 'replay_day'], ['看看我上週三都在忙什麼', 'replay_day'], ['昨天我完成了哪些事', 'replay_day'], ['12 月 20 日我在忙什麼', 'replay_day'], ['這個月我都在做什麼', 'replay_day'], ['我上週做了哪些事', 'replay_day'],
  ['看昨天的工作紀錄', 'replay_day'], ['昨天早上我做了什麼', 'replay_day', { timeFrom: '06:00', timeTo: '12:00' }], ['前天幹嘛了', 'replay_day'], ['回放昨天', 'replay_day'], ['去年我都在做什麼', 'replay_day'],
  // 有同樣的字，但問的是別的
  ['昨天有什麼行程', 'search_events'], ['這週時間花在哪', 'time_report'], ['去年今天我在做什麼', 'find_memories'], ['今天完成了哪些待辦', 'list_tasks'], ['今天要做什麼', 'list_tasks'], ['回顧上週', 'review_schedule'], ['每天寫工作紀錄', 'create_task'],
  // 「看我」「給我看」不是名稱
  ['看我下週有什麼行程', 'search_events', { query: undefined }], ['看我明天的行程', 'search_events', { query: undefined }], ['給我看下週有什麼行程', 'search_events', { query: undefined }], ['找上週三的會議', 'search_events', { query: '會議' }], ['找昨天的日程', 'search_events', { query: undefined }], ['幫我找明天的行程', 'search_events', { query: undefined }], ['找有趣的活動', 'create_task'], ['找昨天的照片', 'find_photos'], ['看牙醫是什麼時候', 'search_events|get_event'],
  // 排畫面
  ['把筆記開在右邊', 'split_view', { side: 'right' }], ['在下面打開待辦', 'split_view', { side: 'bottom' }], ['日曆和待辦並排', 'split_view'], ['左邊日曆右邊筆記', 'split_view', { way: 'row' }], ['同時看日曆和待辦', 'split_view'], ['上下分割', 'split_view', { way: 'col' }], ['關掉分割畫面', 'split_view', { close: true }],
  ['分割畫面', 'use_feature:分割畫面|split_view'], ['把杯子放在右邊', 'put_thing'], ['打開日曆', 'open_page'], ['把週會放在明天下午三點', 'create_event|move_event|update_event']
];
