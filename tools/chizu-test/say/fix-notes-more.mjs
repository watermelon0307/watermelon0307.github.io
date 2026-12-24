// 頁面快照、立體地圖、筆記做成小應用、小應用放進筆記。「有同樣的字但不該被接走」的也一起守著
export default [
  // 留一份頁面快照：打開著一則，或說了名稱
  ['把這一頁連同待辦留一份快照', 'snapshot_note'], ['幫這則筆記留一份快照', 'snapshot_note'], ['這一頁和它的待辦、附件一起存一份', 'snapshot_note'], ['留一份這一頁的快照', 'snapshot_note'], ['把這篇筆記現在的樣子拍一張快照', 'snapshot_note'],
  ['留一份知識庫快照', 'knowledge_snapshot'], ['備份知識庫', 'knowledge_snapshot'], ['看這則筆記的快照', 'find_note_snapshots'], ['打開頁面快照', 'find_note_snapshots'], ['把這一頁還原到上次的快照', 'restore_note_snapshot'],
  // 立體地圖
  ['打開筆記宇宙', 'show_note_map', { view: 'space' }], ['用立體的看我的筆記', 'show_note_map', { view: 'space' }], ['把知識地圖換成平面', 'show_note_map', { view: 'flat' }], ['打開立體地圖', 'show_note_map', { view: 'space' }], ['看這則筆記的周圍', 'show_note_map'],
  // 筆記做成小應用：做成什麼聽得懂就直接帶，沒說就問
  ['把這則筆記做成 App', 'note_to_app'], ['把單字筆記做成練習 App', 'note_to_app', { as: 'quiz' }], ['用這則筆記做一個測驗小應用', 'note_to_app', { as: 'quiz' }], ['把這篇筆記變成計算小工具', 'note_to_app', { as: 'calc' }], ['把這則筆記的內容整理成資料庫 App', 'note_to_app', { as: 'base' }], ['把這則筆記做成買菜 App', 'note_to_app', { as: 'other', say: '買菜' }],
  ['做一個記帳 App', 'create_app'], ['把這則筆記做成簡報', 'slides_from_note'],
  // 小應用放進筆記
  ['把習慣小應用放進這則筆記', 'put_app_in_note', { app: '習慣' }], ['在這則筆記插入記帳 App 的統計', 'put_app_in_note', { app: '記帳', show: 'stat' }], ['把我的小應用放到這則筆記裡', 'put_app_in_note'], ['把鑰匙放進包包裡', 'put_thing'],
  // 有同樣的字，不是在說快照、地圖
  ['拍一張照片', 'create_task|open_page|null|use_feature'], ['截圖', 'open_page'], ['把這一頁的待辦都勾掉', '?change|update_task|complete_task']
];
