// 畫布、便利貼牆、參考板、試算表、圖表、簡報、專案、圖譜。每一種說法都有換個講法的，和「字很像、但不該接走」的
export default [
  // 畫布：整理、匯出、開一張、放東西上去
  ['整理畫布', 'organize_canvas'], ['把這張畫布排整齊', 'organize_canvas'], ['幫我把「上線計畫」這張畫布排整齊', 'organize_canvas'], ['把畫布上的東西照種類分堆', 'organize_canvas', { how: 'type' }], ['把畫布排成格子', 'organize_canvas', { how: 'grid' }], ['整理白板', 'create_task'], ['整理畫布的素材', 'create_task'],
  ['把這張畫布匯出成圖片', 'export_canvas', { format: 'png' }], ['把畫布存成 PDF', 'export_canvas', { format: 'pdf' }], ['匯出畫布', 'export_canvas', {}], ['買一塊畫布', 'create_task'],
  ['畫一張系統架構圖', 'create_canvas', { start: 'arch' }], ['幫我畫一張 UML 類別圖', 'create_canvas', { start: 'class' }], ['做一個情緒板', 'create_canvas', { start: 'mood' }], ['做一張分鏡表', 'create_canvas', { start: 'storyboard' }], ['開一張畫布叫旅行', 'create_canvas', { title: '旅行' }], ['畫一張請假流程圖', 'create_canvas', { start: 'flow' }], ['畫流程圖：收到訂單→備貨→出貨', 'draw_flowchart', { text: /備貨/ }], ['畫畫', 'create_task'], ['幫小孩畫像', 'create_task'], ['做一張問卷', 'create_form'],
  ['在畫布上貼：先訪談、再畫草圖', 'add_to_canvas', { notes: ['先訪談', '再畫草圖'] }], ['把這則筆記放到畫布上', 'add_to_canvas', {}],
  // 便利貼牆
  ['在靈感牆貼：新增語音速記、整理本週計畫、建立 WebDAV 備份', 'create_sticky', { texts: ['新增語音速記', '整理本週計畫', '建立 WebDAV 備份'] }], ['貼一張粉紅色的便利貼：打給阿姨', 'create_sticky', { color: '粉', text: /打給阿姨/ }], ['貼便利貼', 'create_sticky'], ['在牆上貼壁紙', null], ['把海報貼到牆上', 'create_task'],
  ['把便利貼分組', 'organize_stickies'], ['照顏色分組', 'organize_stickies', { by: 'color' }], ['把牆上的便利貼排好', 'organize_stickies'], ['把便利貼照顏色排好', 'organize_stickies', { by: 'color' }], ['把牆上的便利貼依負責人分', 'organize_stickies', { by: 'person' }], ['明天整理便利貼', 'create_task'], ['買便利貼', 'create_task|add_to_shopping'],
  // 參考板
  ['開一塊參考板：角色', 'create_board', { title: '角色' }], ['做一塊角色設計的參考板', 'create_board', { title: /角色設計/ }], ['抓出這張圖的顏色', 'extract_palette'],
  // 自己的紀錄畫成圖
  ['把上個月的支出畫成圓餅圖', 'draw_my_data', { metric: 'money.where', chart: 'donut' }], ['畫一張這個月每天支出的折線圖', 'draw_my_data', { metric: 'money.day', chart: 'line' }], ['用長條圖看這週的專注時間', 'draw_my_data', { chart: 'bar', range: 'week' }], ['上個月花了多少錢', 'expense_report|ask_expenses|money_report'], ['畫一張圖', 'create_task'],
  // 話裡就有數字：開一本新的試算表，圖跟著畫好
  ['幫我把這些資料畫成長條圖：一月 120、二月 90、三月 150', 'create_sheet', { chart: 'bar', rows: [['月份', '數字'], ['一月', 120], ['二月', 90], ['三月', 150]] }], ['圓餅圖：吃飯 40%、交通 30%、娛樂 30%', 'create_sheet', { chart: 'donut' }], ['畫一張各月銷售的折線圖：一月 1,200、二月 900、三月 1,500', 'create_sheet', { title: '各月銷售', chart: 'line' }], ['把這些資料畫成長條圖：以後再說', '?do'],
  // 試算表（範例資料裡有一本「這個月的花費」：日期、項目、分類、金額、怎麼付）
  ['把這張表照金額由大到小排序', 'sort_sheet', { by: [{ column: '金額', desc: true }] }], ['照金額排序', 'sort_sheet', { by: [{ column: '金額' }] }], ['把這張表先照分類再照金額由高到低排', 'sort_sheet', { by: [{ column: '分類' }, { column: '金額', desc: true }] }], ['把成績由高到低排', 'sort_sheet', { by: [{ column: '成績', desc: true }] }], ['把書由高到低排', null], ['把書架上的書由高到低排好', 'create_task'],
  ['只看吃飯的', 'filter_sheet', { column: '分類', values: ['吃飯'] }], ['把這張表只留下交通和娛樂', 'filter_sheet', { values: ['交通', '娛樂'] }], ['篩選出金額 100 到 500 的', 'filter_sheet', { column: '金額', op: 'between', value: 100, value2: 500 }], ['只看台北的', null], ['只看重要的', null], ['只看這個月的', null],
  ['這一欄只能填日期', 'set_validation', { type: 'date' }], ['金額這一欄只能填大於 0 的數字', 'set_validation', { column: '金額', type: 'number', op: '>', value: 0 }], ['分類只能從吃飯、交通、娛樂裡選', 'set_validation', { type: 'list', options: ['吃飯', '交通', '娛樂'] }], ['怎麼付這一欄不能重複', 'set_validation', { type: 'unique' }], ['小孩只能喝水', null], ['必須買牛奶', 'create_task'],
  ['把這張表畫成長條圖', 'make_chart', { type: 'bar' }], ['把金額畫成圓餅圖', 'make_chart', { columns: ['金額'], type: 'donut' }], ['做一張記帳表', 'create_sheet', { start: 'ledger' }], ['開一本試算表叫讀書紀錄', 'create_sheet', { title: '讀書紀錄' }],
  // 資料庫的表單：資料庫已經在了，要的是填資料的那一頁；話裡只是提到資料庫的不算
  ['幫遊戲開發資料庫做一張表單', 'database_form', { database: /^collection_/ }], ['打開遊戲開發資料庫的表單', 'database_form', { database: /^collection_/ }], ['替「遊戲開發資料庫」開一個填寫頁', 'database_form', { database: /^collection_/ }], ['把遊戲開發資料庫開成表單給大家填', 'database_form', { database: /^collection_/, share: true }],
  ['做一份表單問大家遊戲開發資料庫好不好用', 'create_form'], ['做一張報名表單', 'create_form'], ['遊戲開發資料庫裡有幾筆', 'query_database'],
  // 素材箱照格式找、展覽館用自己的東西策展、便利貼變待辦
  ['找 psd 的素材', 'find_assets', { format: 'psd' }], ['素材箱裡有哪些 GLB', 'find_assets', { format: 'glb' }], ['列出 svg 素材', 'find_assets', { format: 'svg' }],
  ['策一場我的美術展', 'create_exhibition', { from: 'art' }], ['用我的角色辦一場展', 'create_exhibition', { from: 'cast' }], ['把遊戲收藏策成一場展覽', 'create_exhibition', { from: 'game' }], ['辦一場生活博物館的展覽', 'create_exhibition', { from: 'life' }], ['把重要的日子做成展覽', 'create_exhibition', { from: 'days' }], ['週六去看美術展', 'create_event'], ['買展覽門票', 'create_task'],
  ['把「打給阿姨」這張便利貼變成待辦', 'sticky_to_task', { find: '打給阿姨', as: 'task' }], ['把便利貼變成待辦', 'sticky_to_task', { as: 'task' }],
  // 簡報
  ['做一份畢業專題的簡報', 'create_slides', { title: '畢業專題', start: 'class' }], ['開一份空白簡報', 'create_slides', { start: 'blank' }], ['新增簡報：新品提案', 'create_slides', { title: '新品提案', start: 'pitch' }], ['做簡報', 'create_task'], ['修改簡報', 'create_task'], ['準備明天的簡報', 'create_task'], ['明天下午三點簡報', 'create_event'],
  ['把這份簡報匯出成 PDF', 'export_slides', { format: 'pdf' }], ['匯出簡報', 'export_slides', {}], ['把這份簡報存成模板', '?do'], ['在簡報最後加一張：謝謝大家', 'add_slide', { title: '謝謝大家' }], ['用「番茄鐘的做法」這則筆記做一份簡報', 'slides_from_note', { note: /^note_/ }], ['把這則筆記做成簡報', 'slides_from_note', {}],
  // 專案、待辦清單的順序、甘特圖
  ['把專案的任務依優先順序排好', 'sort_project_tasks', { by: 'priority' }], ['把起司開發工作區的任務照期限排序', 'sort_project_tasks', { project: /^project_/, by: 'due' }], ['把待辦照期限排序', 'sort_tasks', { by: 'smart' }], ['把任務依優先順序排好', 'sort_tasks', { by: 'priority' }], ['把書照重要性排好', 'create_task'], ['把行程照時間排好', 'create_task'], ['整理專案需求', 'create_task'],
  ['把三個專案的任務畫成甘特圖', 'project_gantt', { count: 3 }], ['把起司開發工作區畫成甘特圖', 'project_gantt', { projects: [/^project_/] }], ['看甘特圖', 'project_gantt', {}], ['學會看甘特圖', 'create_task'],
  // 知識圖譜、沒連結的筆記
  ['回放我這一年的知識圖譜', 'knowledge_graph', { play: true }], ['看知識圖譜怎麼長大的', 'knowledge_graph', { play: true }], ['看知識圖譜', 'knowledge_graph', {}], ['回放昨天', 'replay_day'],
  ['看孤兒筆記', 'orphan_notes'], ['哪些筆記沒有連結', 'orphan_notes'], ['有哪些可以連起來的筆記', 'suggest_links'], ['孤兒院志工報名', null]
];
