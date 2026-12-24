// 學習、知識、影音、聲音、筆記與回憶：原本會選錯的說法，換句話說，還有字一樣但不該被接走的
const NOTE = /^note_/, MEDIA = /^media_/;
export default [
  // 找重複的筆記
  ['找出重複的筆記', 'find_duplicates_notes'], ['有沒有重複的筆記', 'find_duplicates_notes'], ['哪些筆記很像', 'find_duplicates_notes'], ['有哪些筆記是一樣的', 'find_duplicates_notes'], ['有重複的筆記嗎', 'find_duplicates_notes'], ['清掉重複的筆記', 'find_duplicates_notes'], ['整理重複的照片', 'create_task'],
  ['找重複的檔案', 'find_duplicates|use_feature:找重複的檔案'],

  // 筆記變成閃卡、拆成卡片：照名稱找，沒說名稱才看眼前這一頁
  ['把番茄鐘的做法這則筆記變成閃卡', 'cards_from_note', { noteId: NOTE }], ['幫番茄鐘的做法出幾張閃卡', 'cards_from_note', { noteId: NOTE }], ['用遺忘曲線這則筆記出 5 張卡', 'cards_from_note', { noteId: NOTE, count: 5 }], ['把這則筆記做成單字卡', 'cards_from_note'], ['拿遺忘曲線出五題考我', 'make_quiz', { from: NOTE, count: 5 }], ['用這則筆記出題考我', 'make_quiz'],
  ['把錄音做成單字卡', 'create_task'], ['做一張卡片', 'create_task'], ['做一張閃卡：海是うみ', 'create_cards', { cards: [{ front: '海', back: 'うみ' }] }],
  ['把番茄鐘的做法拆成卡片', 'split_to_cards', { note: NOTE }], ['把遺忘曲線拆開成知識卡片', 'split_to_cards', { note: NOTE }], ['把番茄鐘的做法這則筆記拆成小卡片', 'split_to_cards', { note: NOTE }], ['把報告拆成小任務', 'break_down_goal', { goal: '報告', into: 'tasks' }, 'due'],
  ['複習單字卡', 'review_due'], ['複習日文單字', 'create_task'],

  // 專注：真的要開始才接
  ['開始專注', 'start_focus'], ['專注 25 分鐘寫報告', 'start_focus', { minutes: 25, task: '寫報告' }], ['幫我開番茄鐘', 'start_focus'], ['我想專心唸書一小時', 'start_focus', { minutes: 60 }], ['倒數計時 10 分鐘', 'start_focus', { minutes: 10 }], ['暫停專注', 'pause_focus'],
  ['幫我做一張關於專注的主題地圖', 'build_moc', { topic: '專注' }], ['專注的方法有哪些', '?ask'], ['寫一篇關於專注的筆記', '?write'], ['每天專注兩小時', 'create_task'], ['今天專注了多久', 'focus_status'], ['倒數 10 天', 'add_countdown'],

  // 角色關係：問的不改
  ['沈渡和白鷺是什麼關係', 'find_characters', { name: '沈渡', other: '白鷺' }], ['沈渡和白鷺認識嗎', 'find_characters'], ['沈渡是誰', 'find_characters'], ['把沈渡和白鷺設成朋友', 'link_characters'], ['沈渡和白鷺是朋友', 'link_characters'], ['白鷺和誰有關係', 'find_characters', { name: '白鷺', other: '所有人' }], ['白鷺是沈渡的妹妹', 'link_characters', { from: '沈渡', to: '白鷺', rel: '妹妹' }], ['咖啡是我的最愛', null],

  // 科目：時間、節次、教室一起讀
  ['新增一門課：線性代數，每週二第 3-4 節，教室 A101', 'add_course', { title: '線性代數', room: 'A101', classes: [{ day: 2, from: '10:20', to: '12:10' }] }], ['新增科目：普通心理學，每週四下午兩點到四點，教室 C305，王老師', 'add_course', { title: '普通心理學', room: 'C305', teacher: '王', classes: [{ day: 4, from: '14:00', to: '16:00' }] }],
  ['我這學期有修經濟學，每週一三第二節', 'add_course', { title: '經濟學', classes: [{ day: 1 }, { day: 3 }] }], ['週二第三到四節線性代數在 A101', 'add_course', { title: '線性代數', room: 'A101' }], ['加一門日文課，每週五第 7、8 節', 'add_course', { title: '日文', classes: [{ day: 5, from: '15:30', to: '17:20' }] }], ['明天有什麼課', 'today_study'],
  ['統計學下週二停課', 'change_class', { course: '統計學', cancel: true }],

  // 題數、標題
  ['幫我出十題 N3 文法', 'make_quiz', { lang: 'ja', level: 'N3', skill: 'grammar', count: 10 }], ['考我五題韓文', 'make_quiz', { lang: 'ko', count: 5 }], ['練二十題多益單字', 'make_quiz', { lang: 'en', skill: 'vocab', count: 20 }], ['幫我出五道英文文法題', 'make_quiz', { lang: 'en', count: 5 }], ['做一份十題的問卷', 'create_form'], ['第三題的答案是什麼', '?ask'],
  ['新增作業：統計學第五章習題，下週五交', 'add_assignment', { title: '統計學第五章習題', course: '統計學', due: /^\d{4}-/ }], ['記下作業 讀第五章 週五前', 'add_assignment', { title: '讀第五章' }], ['新增作業', 'add_assignment'], ['紀錄作業：英文作文，下週一交', 'add_assignment', { title: '英文作文' }], ['下個月 15 號考多益', 'add_exam', { title: '多益' }], ['期末考 1/8 早上九點', 'add_exam', { title: '期末考', time: '09:00' }], ['明天下午準備期末考', 'create_task|create_event'], ['考完期末考去吃飯', 'create_task'], ['作業寫完了', 'complete_task'],
  // 讀書計畫：沒說哪一科、哪一場就先問，不自己挑一場；說得出考試或科目才直接排
  ['幫我排讀書計畫', 'study_plan', null, 'exam'], ['幫我排 N3 模擬考的讀書計畫', 'study_plan', { exam: 'N3 模擬考' }], ['排統計學的讀書計畫', 'study_plan', { exam: '統計學' }], ['排兩週的讀書計畫，每天 30 分鐘', 'study_plan', { span: 14, minutesPerDay: 30 }, 'exam'], ['幫我排期末考的複習計畫，晚上讀', 'study_plan', { part: 'eve' }, 'exam'],

  // 翻譯字幕、打成文字
  ['把字幕翻譯成日文', 'translate_subtitles', { to: 'ja' }], ['把這支影片的字幕翻譯成日文', 'translate_subtitles', { to: 'ja' }], ['幫這支影片做雙語字幕', 'translate_subtitles'], ['字幕的日文怎麼說', 'translate_text'], ['幫影片加字幕', 'create_subtitles'], ['打開即時字幕', 'live_captions'], ['開會時幫我開即時翻譯字幕', 'live_captions'],
  ['幫我把錄音轉成逐字稿', 'transcribe_media', { media: MEDIA }], ['把影片轉成逐字稿', 'transcribe_media'], ['幫我把這段錄音打成文字', 'transcribe_media'], ['幫我聽打這段錄音', 'transcribe_media'], ['我想要這段演講的文字稿', 'transcribe_media'], ['把逐字稿寄給老闆', 'create_task'], ['把照片轉成文字', '?do'], ['影片分段', 'make_chapters'],

  // 冒號後面一個字都不能少
  ['寫一張卡片：睡前不看手機比較容易睡著', 'write_zettel', { text: '睡前不看手機比較容易睡著' }], ['記一張卡片：早起的關鍵是早睡', 'write_zettel', { text: '早起的關鍵是早睡' }], ['新增一張知識卡片：遺忘是正常的', 'write_zettel', { text: '遺忘是正常的' }], ['寫張卡片記下：費曼學習法', 'write_zettel', { text: '費曼學習法' }], ['寫卡片給媽媽', 'create_task'],
  ['存一個提示詞：海邊小鎮，黃昏，水彩', 'save_prompt', { body: '海邊小鎮，黃昏，水彩' }], ['收藏這個提示詞：你是一位嚴格的編輯', 'save_prompt', { body: '你是一位嚴格的編輯' }], ['新增提示詞 請用條列回答', 'save_prompt', { body: '請用條列回答' }], ['提示詞怎麼寫', '?ask'],
  ['加單字 りんご 蘋果', 'add_word', { words: [{ word: 'りんご', meaning: '蘋果' }] }], ['把這個字加進單字本：serendipity', 'add_word', { words: [{ word: 'serendipity' }] }],

  // 影音：一次一個檔，做成新的
  ['把這段影片的聲音取出來', 'extract_audio', { media: '影片' }], ['把影片的聲音存成 mp3', 'extract_audio'], ['只要這支影片的聲音', 'extract_audio'], ['幫這段錄音降噪', 'clean_audio', { media: MEDIA, how: 'noise' }], ['這段錄音雜音好多，幫我去掉', 'clean_audio', { how: 'noise' }], ['錄音太小聲了，幫我調大聲', 'clean_audio', { how: 'loud' }], ['去掉錄音前後的空白', 'clean_audio', { how: 'trim' }], ['把音樂調大聲', 'create_task'],
  ['把影片壓小一點', 'compress_video', { media: '影片' }], ['影片太大了傳不出去，幫我壓縮', 'compress_video'], ['把檔案壓縮成 zip', '?do'],
  ['剪掉前 10 秒', 'cut_media', { skip_start: 10 }], ['剪掉影片最後五秒', 'cut_media', { skip_end: 5 }], ['把這段錄音從 0:03 剪到 0:10', 'cut_media', { media: MEDIA, from: '3', to: '10' }], ['擷取這段錄音的前十秒', 'cut_media', { from: '0', to: '10' }], ['把錄音剪短', 'cut_media'], ['把影片剪成 30 秒', 'cut_media'], ['把會議縮短成 30 分鐘', 'create_task'], ['剪頭髮 10 分鐘', 'create_task'], ['剪一段影片', 'create_task'], ['下午 1:20 到 2:30 剪頭髮', 'create_event'],
  ['把想到的旋律從 0:08 切開', 'split_media', { media: MEDIA, at: '0:08' }], ['把影片對半切', 'split_media', { at: '中間' }], ['把這段錄音切成兩段', 'split_media'], ['把蛋糕從中間切開', 'create_task'], ['把照片切成兩半', 'create_task'], ['把這兩段錄音接起來', 'join_recordings'], ['合併這兩份 PDF', 'merge_pdf|use_feature:合併 PDF'],
  ['把影片前三秒做成動圖', 'make_gif', { from: '0', to: '3' }], ['把影片每五秒抽一張圖', 'export_frames', { as: 'zip', every: 5 }], ['把影片排成一張參考頁', 'export_frames', { as: 'sheet' }], ['每五分鐘抽一根菸', 'create_task'], ['錄音轉檔成 wav', 'convert_audio', { to: 'wav' }], ['把這段錄音轉成 mp3', 'convert_audio'],
  ['把影片 3 分 20 秒的畫面存下來', 'grab_frame', { at: '3:20' }], ['影片截圖', 'grab_frame'],

  // 錄音
  ['把錄音變成心智圖', 'recording_to_note', { id: MEDIA, as: 'mindmap' }], ['把剛剛錄的變成心智圖', 'recording_to_note', { as: 'mindmap' }], ['把這段錄音整理成筆記', 'recording_to_note', { id: MEDIA }], ['把番茄鐘的做法變成心智圖', 'convert_note'], ['找上週的錄音', 'list_recordings', { from: /^\d{4}-/, to: /^\d{4}-/ }], ['開始錄音', 'start_recording|use_feature:開始錄音'],

  // 唸出來
  ['唸今天的簡報給我聽', 'read_aloud', { daily: true }], ['播報今天的簡報', 'read_aloud', { daily: true }], ['今天的簡報唸給我聽', 'read_aloud', { daily: true }], ['唸番茄鐘的做法給我聽', 'read_aloud', { noteId: NOTE }], ['唸這則筆記', 'read_aloud'], ['唸給我聽', 'read_aloud'], ['唸番茄鐘的做法給我聽，十分鐘後停', 'read_aloud', { noteId: NOTE, minutes: 10 }], ['幫我唸這段文字：你好嗎', 'read_aloud', { text: '你好嗎' }], ['停止朗讀', 'stop_reading'],
  ['唸書兩小時', 'create_task'], ['唸給小孩聽故事', 'create_task'], ['唸英文單字 10 分鐘', 'create_task'], ['我要用說的寫筆記', 'dictate_note'],

  // 筆記：匯出、模板、上一版、相關、改名、整理
  ['把今天的筆記匯出成 PDF', 'export_note', { format: 'pdf' }], ['把番茄鐘的做法匯出成 Word', 'export_note', { id: NOTE, format: 'docx' }], ['列印番茄鐘的做法', 'export_note'], ['把簡報匯出成 PDF', 'export_slides'],
  ['把這篇筆記變成模板', 'save_template'], ['把這則存成模板，叫讀書心得', 'save_template', { title: '讀書心得' }], ['把這份簡報存成模板', '?do'], ['恢復上一版', 'restore_version'], ['回到上一版', 'restore_version'], ['把番茄鐘的做法還原到上一版', 'restore_object_version|restore_version'],
  ['推薦跟這則有關的舊筆記', 'find_related'], ['跟番茄鐘有關的筆記', 'find_related'],
  ['把番茄鐘的做法改名成專注工作法', 'update_note', { id: NOTE, title: '專注工作法' }], ['幫番茄鐘的做法加上標籤 效率', 'update_note', { add_tags: ['效率'] }], ['取消釘選番茄鐘的做法', 'update_note', { pinned: false }], ['把番茄鐘的做法移到工作資料夾', 'update_note', { folder: '工作' }], ['把客廳改名成書房', 'create_task'], ['幫小安加上標籤 同事', 'create_task'],
  ['把遺忘曲線和間隔複習合併成一則筆記', 'merge_notes'], ['合併這兩則筆記', 'merge_notes'], ['把番茄鐘的做法這則筆記拆成好幾則', 'split_note', { id: NOTE }], ['把番茄鐘的做法封存', 'archive_note', { id: NOTE }], ['在番茄鐘的做法後面加上：先喝水', 'append_block', { id: NOTE, markdown: '先喝水' }], ['把牛肉切開', 'create_task'],
  ['幫我整理番茄鐘的做法的重點', 'summarize_note', { note: NOTE }], ['這則筆記在講什麼', 'summarize_note'], ['從番茄鐘的做法裡找待辦', 'extract_tasks', { note: NOTE }], ['幫番茄鐘的做法分類', 'classify_note', { note: NOTE, apply: true }], ['把番茄鐘的做法排進下週五', 'schedule_note', { note: NOTE, due: '下週五' }], ['整理房間的重點', 'create_task'], ['把房間分類', 'create_task'],

  // 回憶
  ['封一個時光膠囊到明年生日', 'create_capsule'], ['埋一個時光膠囊，三年後打開', 'create_capsule'], ['時光膠囊是什麼', '?ask'], ['幫我做年度報告', 'year_report'], ['去年的年度報告', 'year_report', { year: 2025 }], ['幫我做 2025 的年度回顧', 'year_report', { year: 2025 }], ['做公司的年度報告', 'create_task'], ['年度報告下週五要交', 'create_task']
];
