// 待辦、計畫、專案分析、情境、提醒：每修一種說法，放原本壞的那句、換個說法，和不該被接走的
const REST = 'pause_reminders';
export default [
  // 先安靜、恢復
  ['今天想休息，暫停提醒', REST, { until: '今天' }], ['這兩天先不要提醒我', REST, { until: '這兩天' }], ['提醒少一點', REST, {}], ['先不要吵我', REST, {}], ['只留重要的通知', REST], ['安靜到下午三點', REST, { until: '到下午三點' }], ['到明天中午之前不要吵我', REST], ['兩個小時內不要吵我', REST], ['週末不要提醒我', REST, { until: '週末' }],
  ['恢復提醒', REST, { off: true }], ['可以提醒我了', REST, { off: true }],
  ['不要提醒我喝水', 'set_water_reminder'], ['這兩天想休息，不要提醒我', REST, { until: '這兩天' }], ['提醒我明天七點開會', 'create_task|create_event'], ['記一下：今天想休息', 'create_note|add_inbox|jot'], ['不要提醒我繳電話費', '?do'],
  // 鬧鐘
  ['設一個明天早上七點的鬧鐘', 'set_alarm', { time: '07:00' }], ['平日早上六點半叫我起床', 'set_alarm', { time: '06:30', days: [1, 2, 3, 4, 5], title: '起床' }], ['平日六點半叫我起床', 'set_alarm', { time: '06:30' }], ['設鬧鐘 6:30', 'set_alarm', { time: '06:30' }], ['每週一三五早上六點叫我起床', 'set_alarm', { days: [1, 3, 5] }], ['週末早上九點的鬧鐘', 'set_alarm', { time: '09:00', days: [6, 7] }], ['明天五點半趕飛機的鬧鐘', 'set_alarm', { time: '05:30', title: '趕飛機' }], ['明天早上叫我起床', 'set_alarm', { title: '起床' }, 'time'], ['設一個下午三點吃藥的鬧鐘', 'set_alarm', { time: '15:00', title: '吃藥' }],
  ['關掉七點的鬧鐘', 'toggle_alarm', { on: false, which: '07:00' }], ['打開七點的鬧鐘', 'toggle_alarm', { on: true }], ['明天的鬧鐘不用響', 'toggle_alarm', { on: false, once: true }], ['把七點的鬧鐘改成七點半', 'change_alarm', { which: '07:00', time: '07:30' }], ['刪掉七點的鬧鐘', 'delete_alarm', { which: '07:00' }], ['我有哪些鬧鐘', 'list_alarms'], ['下一個鬧鐘幾點', 'list_alarms'],
  ['昨天七點起床', 'create_event|log_sleep'], ['今天的鬧鐘好吵', 'null|create_task|create_note|add_inbox|log_mood|?feel'], ['寫一篇關於鬧鐘的故事', '?write|write_story'], ['明天早上七點起床跑步', 'create_event|create_task'],
  // 接下來的提醒
  ['我有哪些提醒', 'list_reminders'], ['接下來有什麼提醒', 'list_reminders'], ['明天會提醒我什麼', 'list_reminders', { day: 'tomorrow' }], ['今天還有哪些提醒', 'list_reminders', { day: 'today' }], ['把下一個提醒延後半小時', 'delay_reminder', { minutes: 30 }], ['跳過下一個提醒', 'skip_reminder'], ['提醒我有哪些東西要帶', '?ask|create_task'], ['明天有什麼行程', 'search_events|list_events|day_brief'],
  // 今天想休息：留最少的，其他往後挪
  ['今天想休息', 'low_energy_day'], ['今天不想做事', 'low_energy_day'], ['今天只想躺平', 'low_energy_day'], ['今天想休息一下', 'low_energy_day'], ['休息時間要排多久比較好', '?ask|create_event|null'], ['今天下午三點休息', 'create_event|create_task'],
  // 從截止日倒推：說得出幾小時就算每天要做多少；沒說的交給日曆分階段排
  ['從 1 月 20 日倒推準備日文檢定，總共 20 小時', 'backward_plan', { title: '準備日文檢定', deadline: '2027-01-20', hours: 20 }], ['倒推 期末報告 12/31 要 10 小時', 'backward_plan', { title: '期末報告', hours: 10 }], ['1/15 要交的報告，往回推，大概 12 小時', 'backward_plan', { title: '報告', deadline: '2027-01-15', hours: 12 }], ['倒推準備多益，一共二十小時，每天兩小時', 'backward_plan', { hours: 20, per_day: 2 }, 'deadline'], ['日檢從 1/20 往回推', 'plan_backward', { deadline: '2027-01-20' }], ['1/20 日文檢定', 'add_exam|create_event'], ['1/20 考日文檢定', 'add_exam|create_event'],
  // 試算
  ['模擬如果每天做兩小時多久能完成', 'simulate_plan', { per_day: 2 }], ['如果每天多做半小時，什麼時候會做完', 'simulate_plan', { extra: 30 }], ['試算每天做一小時，週末休息，多久可以完成', 'simulate_plan', { per_day: 1, rest: [6, 7] }], ['一共 20 小時，每天做兩小時，多久會完成', 'simulate_plan', { hours: 20, per_day: 2 }], ['每天跑步半小時多久會瘦', 'create_event|create_task|?ask|null'], ['模擬面試', 'null|use_feature:模擬面試|start_interview'], ['每天做兩小時的運動', 'create_task|create_event|create_habit|add_habit'],
  // 目標：OKR、拆開
  ['建立 OKR：提升日文能力', 'create_goal', { title: '提升日文能力', okr: true }], ['用 OKR 訂一個提升日文能力的目標', 'create_goal', { title: '提升日文能力', okr: true }], ['建立這一季的 OKR：開一家小店', 'create_goal', { title: '開一家小店', level: 'quarter' }], ['建立 OKR', 'create_goal', { okr: true }, 'title'], ['OKR 是什麼', '?ask'], ['建立目標：三個月內考過日檢 N3', 'create_goal', { title: '三個月內考過日檢 N3' }],
  ['幫我把搬家這件事拆成待辦', 'break_down_goal', { goal: '搬家', into: 'tasks' }, 'due'], ['把考日檢拆成幾步', 'break_down_goal', { goal: '考日檢' }, 'due'], ['幫我拆解搬家', 'break_down_goal', { goal: '搬家' }, 'due'], ['一月底前搬家，幫我把它拆成待辦', 'break_down_goal|create_task|create_tasks|null|?change'], ['把這則筆記拆成待辦', '?change|null|extract_todos'],
  // 專案的風險
  ['分析專案的風險', 'project_risks'], ['專案現在有什麼阻塞', 'project_risks', { about: 'blocked' }], ['哪些專案可能來不及', 'project_risks', { about: 'late' }], ['專案會不會延期', 'project_risks', { about: 'late' }], ['這個專案的風險是什麼', 'project_risks'], ['專案風險管理怎麼做', '?ask'], ['哪些專案進度落後', 'project_status|project_risks'], ['新增任務風險評估', 'create_task|null|add_project_tasks'],
  // 點名一個專案問做不做得完：算哪天做完（日曆的 estimate_finish）；問會不會延期、已經來不及了，才是看風險
  ['遊戲開發計畫趕得上嗎', 'estimate_finish', { project: '遊戲開發計畫' }], ['遊戲開發計畫會不會延期', 'project_risks', { about: 'late' }], ['遊戲開發計畫來不及了嗎', 'project_risks', { about: 'late' }],
  ['把整理房間放到重要不緊急', 'put_in_quadrant', { title: '整理房間', important: true, urgent: false }]
];
