// 每天都會說的，還有稽核時發現選錯過的
export default [
  ['買牛奶', 'create_task|add_to_shopping'], ['繳電話費', 'create_task'], ['整理房間', 'create_task'], ['寫信給房東', 'create_task'], ['看牙醫', 'create_task'], ['複習日文筆記', 'create_task'],
  ['每天早上八點提醒我吃藥', 'create_task', { title: '吃藥', repeat: { freq: 'daily' } }], ['每週三晚上七點提醒我倒垃圾', 'create_task', { title: '倒垃圾', repeat: { freq: 'weekly', byWeekday: [3] } }], ['每週五下午三點提醒我交週報', 'create_task', { title: '交週報' }], ['每天早上七點叫我起床', 'set_alarm|create_task|create_event', { title: '起床' }],
  ['明天下午三點和小安開會', 'create_event'], ['後天前交報告', 'create_task', { title: '交報告' }], ['每週三晚上八點複習日文', 'create_event'],
  ['記一下：主城的鐘每天只準兩次', 'create_note|add_inbox|jot'], ['整理畫布', 'organize_canvas'], ['把這兩份 PDF 合併', 'merge_pdf|use_feature:合併 PDF'], ['合併 PDF', 'merge_pdf|use_feature:合併 PDF'],
  ['開始錄音', 'start_recording|use_feature:開始錄音'], ['管理外掛', 'use_feature:管理外掛'], ['找重複的檔案', 'find_duplicates|use_feature:找重複的檔案'], ['單位換算', 'use_feature:單位換算'],
  ['幫我做一份喝水習慣的問卷', 'create_form'], ['貼一張便利貼：設計起司 App', 'create_sticky'],
  // 說的就是某個功能的名字
  ['打開聚光燈', 'use_feature:搜尋與指令'], ['看看有什麼外掛', 'list_extensions|use_feature:管理外掛'], ['換背景', 'use_feature:換背景與桌布'], ['幫我做年度報告', 'use_feature:年度報告|year_report'],
  // 復原：最近一次的變更，不管是哪一種
  ['復原剛剛的動作', 'undo_last'], ['還原剛剛刪掉的筆記', 'undo_last'], ['撤銷剛剛的刪除', 'undo_last'], ['復原剛剛的日程修改', 'undo_event_change'],
  // 先記著就是收件箱
  ['先記著：週末想去看海', 'add_inbox', { text: '週末想去看海' }], ['先記著：買牛奶、繳電話費、預約牙醫', 'add_inbox', { text: '買牛奶、繳電話費、預約牙醫' }],
  // 要有模型才做得到的，不能變成待辦或日程
  ['幫我潤色這段文字：我今天去了學校然後我就很累', '?write'], ['把這段零碎的文字整理成完整的報告', '?write'], ['幫我寫一份新品發表會的企劃文件', '?write'], ['叫老師出 5 題日文助詞的題目', '?ask'],
  // 匯出日程：先問給誰用；說了就不問，說了哪幾天就只有那幾天
  ['匯出日曆', 'export_calendar', {}], ['匯出行事曆給同事看', 'export_calendar', { full: false }], ['匯出日程放進我的手機', 'export_calendar', { full: true }], ['匯出這個月的日程', 'export_calendar', { from: /-01$/ }], ['匯出行事曆備份', 'export_data', { format: 'ics' }], ['匯出 12/25 到 12/31 的日程給同事', 'export_calendar', { full: false, to: /-12-31$/ }],
  // 有一樣的字，但就是平常要做的事
  ['整理照片', 'create_task'], ['做簡報', 'create_task'], ['做一份畢業專題的簡報', 'create_slides', { title: '畢業專題' }], ['找去年在台南的照片', 'find_photos'], ['整理專案需求', 'create_task'], ['整理創作素材', 'create_task'], ['複習日文單字', 'create_task'], ['換床單', 'create_task'], ['找房東談續約', 'create_task'], ['我想要一個記帳 App', 'create_app'], ['喝了一杯水', 'log_water', { cups: 1 }]
];
