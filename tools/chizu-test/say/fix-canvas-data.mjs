// 資料庫、手寫、相冊、表單：話裡有那個字、但不是要做那件事的句子。每一組先放該接的，再放不該接的
export default [
  // 要建的是資料庫：名稱裡有「問卷、表單、簡報」不代表要做問卷或簡報
  ['做一個問卷回覆資料庫', 'create_database'], ['做一個表單資料庫', 'create_database'], ['做一個問卷的資料庫', 'create_database'], ['做一個表單管理系統', 'create_database'], ['建立一個問卷結果的資料庫', 'create_database'], ['做一個簡報素材資料庫', 'create_database'], ['做一個問卷回覆資料庫，記錄姓名、日期和分數', 'create_database'],
  // 要做的是問卷或簡報，資料庫只是話裡提到的東西
  ['做一份問卷給用過資料庫的人填', 'create_form'], ['做一份問卷調查大家對資料庫課的想法', 'create_form'], ['做一份問卷了解大家用的資料庫', 'create_form'], ['做一份簡報介紹我們的資料庫', '?do|create_slides'], ['做一份簡報比較三種資料庫', '?do|create_slides'],
  // 中間夾的是動作不是名稱：動詞列不完，所以規則是「中間只能是像名稱的詞」。這幾句的動詞以前不在排除的清單裡，會直接建一個資料庫
  ['做一個表單回覆紀錄表', 'create_database'], ['做一份簡報分析資料庫', '?do|create_slides'], ['做一份簡報帶同學認識資料庫', '?do|create_slides'], ['做一份簡報列出三種資料庫', '?do|create_slides'], ['做一份問卷調查資料庫', 'create_form'], ['建一份問卷探討資料庫', 'create_form'], ['做一份問卷統計誰用資料庫', 'create_form'],
  // 表格是附在簡報、問卷、筆記裡的東西；「關於資料庫的簡報」要做的是簡報
  ['做一份簡報附表格', '?do|create_slides|create_task|null'], ['做一份簡報要有表格', '?do|create_slides|create_task|null'], ['做一份問卷裡面放表格', 'create_form'], ['做一份筆記附上表格', 'create_task|create_note|null'], ['做一份關於資料庫的簡報', 'create_slides|?do'], ['做一份資料庫課的筆記', 'create_task|create_note|null'],
  ['做一個問卷統計表格', 'create_sheet', { title: '問卷統計' }], ['建立一個資料庫管理我的書', 'create_database'],

  // 手寫：開一本新的。要說得出「開、拿、我要」，而且整句就是這件事
  ['我要手寫', 'create_ink_note'], ['開一本手寫，標題叫練琴', 'create_ink_note', { title: '練琴' }], ['拿一張方格紙', 'create_ink_note', { paper: 'grid' }], ['新增一張五線譜', 'create_ink_note', { paper: 'staff' }], ['幫我開一本橫式的方格手寫筆記', 'create_ink_note', { paper: 'grid', shape: 'wide' }],
  ['我要一張方格紙', 'create_ink_note', { paper: 'grid' }], ['給我五線譜紙', 'create_ink_note', { paper: 'staff' }], ['開一本手寫筆記吧', 'create_ink_note'], ['再開一本手寫', 'create_ink_note'], ['開數學手寫本', 'create_ink_note', { title: '數學' }], ['開一本手寫 數學', 'create_ink_note', { title: '數學' }], ['開一本叫物理的手寫', 'create_ink_note', { title: '物理' }], ['建立手寫筆記「物理」', 'create_ink_note', { title: '物理' }], ['用方格紙開一本手寫', 'create_ink_note', { paper: 'grid' }],
  // 只是話裡有「手寫」「方格紙」
  ['手寫的筆記在哪', 'where_is|null'], ['我的手寫很醜', null], ['練習手寫', 'create_task|null'], ['手寫卡片給媽媽', 'create_task|null'], ['明天要交手寫作業', 'add_assignment|create_task'], ['我要手寫一封信給媽媽', 'create_task|null'], ['明天要買一張方格紙', 'create_task|add_to_shopping'], ['拿一張方格紙給小明', 'create_task|null'],
  ['我要買方格紙', 'create_task|add_to_shopping|null'], ['今天要買一張方格紙', 'create_task|add_to_shopping'], ['拿方格紙去影印', 'create_task|null'], ['今天想手寫卡片給媽媽', 'create_task|null'], ['開啟手寫筆記', 'open_page'], ['開一本手寫叫做什麼好', 'create_task|null'],
  // 手寫本加頁、變成文字或心智圖
  ['手寫本加一頁', 'add_ink_page'], ['在手寫本後面再加兩頁方格紙', 'add_ink_page', { count: 2, paper: 'grid' }], ['手寫本要加幾頁', null], ['簡報加一頁', 'add_slide'], ['加一頁', 'null|create_task'],
  ['把手寫轉成文字', 'ink_to_text'], ['辨識手寫', 'ink_to_text'], ['把這頁手寫變成心智圖', 'ink_to_mindmap', { scope: 'page' }], ['把這一頁手寫轉成文字', 'ink_to_text', { scope: 'page' }], ['把整本手寫轉成文字', 'ink_to_text', { scope: 'book' }], ['把手寫轉成心智圖', 'ink_to_mindmap'], ['把這頁轉成文字', '?do|null'], ['手寫怎麼轉成文字', null], ['手寫辨識準不準', null], ['手寫能轉成文字嗎', null],

  // 相冊：找照片。沒說「找」的，要是在形容照片（去年在京都的、今天拍的）或在問（在哪）才算
  ['去年在京都的照片', 'find_photos', { text: '去年在京都' }], ['貓的照片', 'find_photos', { text: '貓' }], ['台南照片', 'find_photos', { text: '台南' }], ['小安的照片在哪', 'find_photos', { text: '小安' }], ['我要交的照片在哪', 'find_photos'], ['今天拍的照片', 'find_photos'], ['找去年夏天在台南的照片', 'find_photos'],
  // 開頭那個字像動詞或否定，其實是在形容照片：不能只看第一個字
  ['找人像照片', 'find_photos', { text: '人像' }], ['找空拍照片', 'find_photos', { text: '空拍' }], ['找店裡拍的照片', 'find_photos'], ['不丹的照片', 'find_photos', { text: '不丹' }], ['得獎的照片', 'find_photos', { text: '得獎' }], ['幫小安拍的照片', 'find_photos'], ['別人傳的照片', 'find_photos'], ['沒戴眼鏡的照片', 'find_photos'], ['要洗的照片', 'find_photos'], ['加拿大的照片', 'find_photos', { text: '加拿大' }], ['印度的照片', 'find_photos', { text: '印度' }],
  // 要做別的事，照片只是那件事裡的東西
  ['幫這篇筆記加照片', 'create_task|null'], ['替這則筆記附上照片', 'create_task|null'], ['明天交兩吋照片', 'create_task'], ['準備證件照片', 'create_task'], ['履歷要放照片', 'create_task|null'], ['把相簿封面換成貓的照片', '?change|null'], ['給這張卡片配一張照片', 'create_task|null'], ['記得帶媽媽的照片', 'create_task'], ['下週一要帶兩張大頭照片', 'create_task'], ['明天交小明的照片', 'create_task|null'], ['我喜歡這張照片', null], ['加照片到旅行相簿', 'add_photos', { album: '旅行' }],
  // 問怎麼做、說自己不會、問這是誰的、在設定封面，都不是要找照片
  ['怎麼備份照片', null], ['別拍照片', 'create_task|null'], ['要不要洗照片', 'create_task|null'], ['我不會修照片', null], ['這是誰的照片', null], ['封面用貓的照片', '?change|create_task|null'], ['要帶媽媽的照片', 'create_task|null'], ['找個時間把照片整理一下', 'create_task|null'],

  // 表單：加一題、拿連結。表單要對得上現有的（範例裡有一份「週末聚餐，想吃什麼」）
  ['聚餐調查加一題：會不會喝酒', 'add_form_question', { form: /^form_/, title: '會不會喝酒' }], ['在聚餐問卷裡再加一題 幾點到', 'add_form_question', { form: /^form_/, title: '幾點到' }], ['這份問卷加一題：你吃素嗎？', 'add_form_question', { title: '你吃素嗎？' }], ['表單加一題', 'add_form_question', {}, 'title'],
  ['表單加一題要怎麼做', null], ['表單加一題就夠了', null], ['考卷加一題：光合作用', 'create_task|null'], ['活動報名表加一題：飲食習慣', 'create_task|null'],
  ['給我聚餐調查的連結', 'share_form', { form: /^form_/ }], ['分享聚餐問卷', 'share_form', { form: /^form_/ }], ['表單的連結', 'share_form'], ['問卷的網址', 'share_form'],
  ['分享筆記', 'share_note'], ['給我活動報名表的連結', null], ['複製連結', null], ['分享相簿', 'null|share_album']
];
