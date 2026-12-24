// 寫作室、分享筆記、用模板：這六個工具有規則，以前沒有句子守著。作品要真的有才接（範例裡有小說「星期三的燈」、劇本「末班車」、短影片「半熟蛋只要一個數字」）
export default [
  // 分享筆記：只說功能的名字會問是哪一則；說了做成什麼就帶過去。照片、影片做成圖是別的功能
  ['分享筆記', 'share_note', null, 'note'], ['把會議記錄做成圖片分享', 'share_note', { note: '會議記錄', as: 'image' }], ['分享會議記錄成 QR', 'share_note', { note: '會議記錄', as: 'qr' }], ['把會議記錄變成一張圖', 'share_note', { note: '會議記錄', as: 'image' }],
  ['把這張照片做成圖片分享', 'create_task|null|?do'], ['把影片做成 GIF', 'make_gif'], ['分享螢幕', 'null|?do'], ['把這則筆記存成模板', 'save_template'],
  // 用模板：開頭要是「用／套用」，後面要有模板、範本
  ['用模板', 'use_template', null, 'template'], ['用會議記錄模板', 'use_template', { template: '會議記錄' }], ['套用讀書筆記的範本', 'use_template', { template: '讀書筆記' }], ['用「週回顧」模板建立', 'use_template', { template: '週回顧' }],
  ['用模板怎麼用', '?ask|null'], ['這個模板不好用', 'null|add_inbox|?feel|?note'], ['用手機拍照', 'null|create_task|open_page|use_feature|?do'],
  // 整句就是「用＋名稱＋模板（開一則）」：問句、後面還有別的話、「用過…了」、「這個模板」都不是要開新的（接了會直接多一則筆記）
  ['用會議記錄模板開一則筆記', 'use_template', { template: '會議記錄' }], ['用會議記錄模板開一則，叫週會', 'use_template', { template: '會議記錄', title: '週會' }],
  ['用會議記錄模板嗎', '?ask|null'], ['用會議記錄模板的時候要注意什麼', '?ask|null|create_event|add_inbox'], ['用這個模板的人很多', 'null|add_inbox|?note'], ['用過會議記錄模板了', 'add_inbox|null|?did|?note'], ['用什麼模板比較好', '?ask|null'], ['用讀書筆記模板的人多嗎', '?ask|null'],
  // 否定句不是要分享；筆記名稱裡本來就有「不要」的照常
  ['不要把會議記錄做成圖片', 'null|create_event|?change|?do'], ['會議記錄不要做成圖片', 'null|create_event|?change|?do'], ['別把讀書筆記做成圖片分享', 'null|?change|?do'], ['不要把讀書筆記做成圖片', 'null|?change|?do'], ['把不要忘記的事做成圖片', 'share_note', { note: '不要忘記的事', as: 'image' }],
  // 加一章：標題要隔開（叫、冒號、逗號、空白、引號）才算，後面黏著的字不是標題
  ['加一章', 'add_chapter', { type: 'chapter' }], ['在星期三的燈加一章叫暗房', 'add_chapter', { book: '星期三的燈', type: 'chapter', title: '暗房' }], ['在《末班車》加一個場景', 'add_chapter', { book: '末班車', type: 'scene' }], ['加一章：暗房', 'add_chapter', { title: '暗房' }], ['加一章「暗房」', 'add_chapter', { title: '暗房' }],
  ['加一章的時間', 'create_task|null|?ask'], ['再加一卷衛生紙', 'create_task|add_shopping|add_to_list|null'], ['這一章太長了', 'null|add_inbox|?feel|?note'], ['第三章寫完了', 'add_inbox|null|?did|complete_task'], ['這一章加一段對話', 'null|?change|?write'],
  // 先說了哪個作品、真的有那個作品，標題可以直接接在後面；逗號也算隔開。「加章魚」「開集會」「的時間」「好嗎」「，明天再寫」不是標題，沒有的作品不接
  ['在星期三的燈加一章暗房', 'add_chapter', { book: '星期三的燈', type: 'chapter', title: '暗房' }], ['在末班車加一個場景月台', 'add_chapter', { book: '末班車', type: 'scene', title: '月台' }], ['加一章，暗房', 'add_chapter', { type: 'chapter', title: '暗房' }],
  ['在星期三的燈加章魚', 'create_task|null'], ['在星期三的燈開集會', 'create_task|create_event|null'], ['在星期三的燈加一章的時間', 'create_task|null|?ask'], ['在星期三的燈加一章好嗎', '?ask|null'], ['加一章，明天再寫', 'create_task|null'], ['在咖啡店加一章暗房', 'create_task|null'], ['加一章暗房', 'create_task|null'],
  // 接著寫：只接作品；作業、報告不是
  ['接著往下寫', 'continue_writing'], ['接著寫', 'continue_writing'], ['續寫星期三的燈', 'continue_writing', { book: '星期三的燈' }], ['接著寫星期三的燈', 'continue_writing', { book: '星期三的燈' }],
  ['接著寫作業', 'create_task|null'], ['繼續寫報告', 'null|create_task|?write'], ['接著要做什麼', 'list_tasks|next_task|?ask|null'],
  // 匯出作品：要說得出是哪一個作品和格式；日曆、表格、全部資料各有各的匯出
  ['匯出作品', 'export_manuscript', null, 'format'], ['把星期三的燈匯出成 Word', 'export_manuscript', { book: '星期三的燈', format: 'docx' }], ['把末班車存成 pdf', 'export_manuscript', { book: '末班車', format: 'pdf' }], ['把星期三的燈轉成電子書', 'export_manuscript', { book: '星期三的燈', format: 'epub' }], ['把半熟蛋只要一個數字存成純文字', 'export_manuscript', { format: 'txt' }],
  ['把日曆匯出成 pdf', 'export_calendar'], ['把這張表存成 pdf', '?do|null|export_sheet|print_page'], ['匯出資料', 'export_data'],
  // 寫作進度：問的是寫了多少字、寫到哪；花了多少錢、寫了作業不是
  ['看寫作進度', 'writing_today'], ['今天寫了幾個字', 'writing_today'], ['今天寫了多少字', 'writing_today'], ['寫作進度', 'writing_today'], ['小說寫到哪了', 'writing_today'], ['稿子寫到哪了', 'writing_today'],
  ['今天寫了作業', 'add_inbox|null|?did|complete_task'], ['今天花了多少錢', 'expense_report'], ['我今天寫了三頁日記', 'add_inbox|null|?did|?note'], ['專案進度', 'project_status'], ['寫作進度條怎麼關', 'create_task|?ask|null']
];
