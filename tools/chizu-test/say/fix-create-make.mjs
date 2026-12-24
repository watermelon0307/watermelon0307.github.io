// 創作工坊、分鏡與動畫：抽靈感的四種牌、世界設定、做到哪個階段、定稿與存一版。範例裡有作品「晚潮郵局」、分鏡「開場動畫」、動畫「海浪與信」、劇情「第一章　退潮」
export default [
  // 抽靈感：故事、角色、畫圖的主題、構圖各一副牌；只說「抽個靈感」是靈感瓶（拿以前自己丟進去的）
  ['抽一個故事靈感', 'spark_idea', { type: 'story' }], ['給我一個故事點子', 'spark_idea', { type: 'story' }], ['抽個科幻的故事開頭', 'spark_idea', { type: 'story', taste: 's' }], ['給我三個角色靈感', 'spark_idea', { type: 'who', count: 3 }], ['隨機抽一個奇幻角色', 'spark_idea', { type: 'who', taste: 'f' }],
  ['想一個奇幻世界的主題', 'spark_idea', { type: 'theme', taste: 'f' }], ['今天要畫什麼', 'spark_idea', { type: 'theme' }], ['不知道要畫什麼', 'spark_idea', { type: 'theme' }], ['給我一個構圖建議', 'spark_idea', { type: 'frame' }], ['給我兩個海報的構圖', 'spark_idea', { type: 'frame', use: 'p', count: 2 }],
  ['抽個靈感', 'draw_idea'], ['換一個深色主題', 'change_look'], ['幫我想報告的主題', 'add_inbox|null|?ask|?write'], ['這張的構圖要改一下', 'null|?change'],
  // 抽故事的句子整句就只有這件事：有靈感瓶、提醒、想到了、要看以前的、加標籤，都不是現在要抽一組新的（明說靈感瓶的歸靈感瓶，它不接也不能被抽卡搶走）
  ['給我三個故事點子', 'spark_idea', { type: 'story', count: 3 }], ['幫我想一個故事開頭', 'spark_idea', { type: 'story' }], ['抽個寫作題目', 'spark_idea', { type: 'story' }],
  ['從靈感瓶抽一個故事靈感', 'draw_idea|null'], ['靈感瓶裡抽一個故事點子', 'draw_idea|null'], ['明天提醒我抽一個故事靈感', 'create_task'], ['晚上八點提醒我想故事開頭', 'create_task'], ['我想到一個故事點子', 'null|add_inbox|drop_idea|?note'], ['想到故事靈感：會說話的貓', 'add_inbox|drop_idea|null|?note'], ['給我看上次的故事點子', '?find|null'], ['給我的故事點子加標籤', 'null|?change'],
  ['明天提醒我想角色靈感', 'create_task'], ['我想到一個角色點子：會飛的郵差', 'null|add_inbox|drop_idea|?note'], ['把上次的構圖建議記下來', 'create_task|add_inbox|null|?note|?keep'],
  // 數字旁邊有空白、「我想抽…」「想要…」「給我來…」「可以…嗎」「…好嗎」都是現在要抽；「以前沒畫過的」是要新的。沒有「可以」的「…嗎」是在問，「我要想…」是自己要做的事
  ['給我 3 個故事點子', 'spark_idea', { type: 'story', count: 3 }], ['抽 2 個故事靈感', 'spark_idea', { type: 'story', count: 2 }], ['我想抽一個故事靈感', 'spark_idea', { type: 'story' }], ['給我來一個故事點子', 'spark_idea', { type: 'story' }], ['想要一個故事靈感', 'spark_idea', { type: 'story' }],
  ['可以給我一個故事靈感嗎', 'spark_idea', { type: 'story' }], ['給我一個故事靈感好嗎', 'spark_idea', { type: 'story' }], ['抽一個以前沒畫過的插畫主題', 'spark_idea', { type: 'theme' }],
  ['抽一個故事靈感嗎', '?ask|null'], ['我要想一個故事開頭', 'null|create_task|add_inbox|?note'], ['給我一個故事靈感的例子', '?ask|null'], ['想要故事靈感的人很多', 'add_inbox|null|?note'], ['給我之前的故事點子', 'null|?find'], ['抽一個之前畫過的插畫主題', 'create_task|null|?find'],
  // 世界設定：說了種類和名字才接；連作品都說了，不會變成專案裡的待辦
  ['在晚潮郵局加一個國家叫潮汐聯邦', 'add_lore', { title: '潮汐聯邦', type: 'nation', work: '晚潮郵局' }], ['新增種族：燈塔人', 'add_lore', { title: '燈塔人', type: 'race' }], ['新增組織：郵務公會', 'add_lore', { title: '郵務公會', type: 'group' }], ['新增待辦：買郵票', 'create_task'],
  // 做到哪個階段：分鏡可以叫「開場動畫」，照名字找得到；沒說是哪一份的不接
  ['把開場動畫的第 3 格標成上色', 'set_drawing_stage', { title: /^shots_/, stage: 'color', shots: [3] }], ['開場動畫前兩格標成完成', 'set_drawing_stage', { title: /^shots_/, stage: 'done', shots: [1, 2] }], ['開場動畫第三到五格進到關鍵格', 'set_drawing_stage', { stage: 'key', shots: [3, 4, 5] }],
  ['海浪與信畫完了', 'set_drawing_stage', { title: /^motion_/, stage: 'done' }], ['把海浪與信標成中間格', 'set_drawing_stage', { title: /^motion_/, stage: 'tween' }], ['作業畫完了', 'null|complete_task|?did'], ['第 3 格標成上色', 'null|?change'],
  // 階段只看句尾：台詞、場景裡的「做好、上色」是要寫進去的字；動畫整支算一個、沒有第幾格；問句和「還沒」不是做完；「做一個新版」不是存一版
  ['開場動畫都畫完了', 'set_drawing_stage', { title: /^shots_/, stage: 'done' }], ['海浪與信上色完成了', 'set_drawing_stage', { title: /^motion_/, stage: 'color' }], ['開場動畫標成草稿', 'set_drawing_stage', { title: /^shots_/, stage: 'draft' }],
  ['把開場動畫第 2 格的台詞改成我做好了', '?change|null'], ['開場動畫第 3 格的場景換成上色工作室', 'null|?change'], ['海浪與信第 3 格標成上色', 'null|?change'], ['開場動畫還沒畫完', 'null|add_inbox|?note'], ['開場動畫第 3 格畫完了嗎', '?ask|null'], ['把開場動畫做一個新版', 'create_task|null|?do|?change'],
  // 連作品名一起說、說「上色做完了／線稿畫完了」、「我把…畫完了」都算；作品名只扣它自己所屬的那個，別的名字、還沒、原稿這種不是階段的字有剩就不接
  ['把晚潮郵局的開場動畫標成上色', 'set_drawing_stage', { title: /^shots_/, stage: 'color' }], ['把晚潮郵局的開場動畫第 3 格標成完成', 'set_drawing_stage', { title: /^shots_/, stage: 'done', shots: [3] }], ['晚潮郵局的海浪與信畫完了', 'set_drawing_stage', { title: /^motion_/, stage: 'done' }],
  ['海浪與信的上色做完了', 'set_drawing_stage', { title: /^motion_/, stage: 'color' }], ['海浪與信線稿畫完了', 'set_drawing_stage', { title: /^motion_/, stage: 'key' }], ['我把海浪與信畫完了', 'set_drawing_stage', { title: /^motion_/, stage: 'done' }], ['開場動畫第 1 格到第 3 格標成完成', 'set_drawing_stage', { title: /^shots_/, stage: 'done', shots: [1, 2, 3] }],
  ['海浪與信的上色還沒做完', 'null|add_inbox|?note'], ['我把海浪與信的原稿畫完了', 'null|add_inbox|?did|?note'], ['晚潮郵局的作業畫完了', 'null|complete_task|?did'], ['晚潮郵局畫完了', 'null|?did'], ['開場動畫第 1 格到第 3 格的台詞改成完成', '?change|null'],
  ['開場動畫做到哪了', 'drawing_progress', { title: /^shots_/ }], ['晚潮郵局的動畫進度', 'drawing_progress', { work: '晚潮郵局' }], ['海浪與信的進度', 'drawing_progress', { title: /^motion_/ }], ['專案進度', 'project_status'], ['我看動畫看到第幾集了', 'null|?ask'],
  // 定稿與存一版：劇情、分鏡、動畫、整份企劃書、企劃書的一章
  ['把開場動畫標成定稿', 'set_creation_state', { title: /^shots_/, state: 'final' }], ['晚潮郵局的企劃書定稿了', 'set_creation_state', { title: /^project_/, state: 'final' }], ['第一章退潮改回草稿', 'set_creation_state', { title: /^story_/, state: 'draft' }], ['把核心玩法標成定稿', 'set_creation_state', { title: /^record_/, state: 'final' }], ['把報告標成定稿', '?change|null'], ['標成定稿', 'null|?change'],
  // 否定句和問句不是要定稿、不是要存一版
  ['開場動畫還沒定稿', 'null|add_inbox|?note'], ['開場動畫不要標成定稿', 'null|?change'], ['開場動畫什麼時候定稿', 'null|?ask'], ['不要把開場動畫存一版', 'null|?do|?change'], ['開場動畫要不要存一版', 'null|?ask'], ['把開場動畫儲存一版', 'save_creation_version', { title: /^shots_/ }],
  ['把開場動畫存一版', 'save_creation_version', { title: /^shots_/ }], ['晚潮郵局的企劃書存一版，叫送審版', 'save_creation_version', { title: /^project_/, label: '送審版' }], ['把第一章退潮存一版叫改之前', 'save_creation_version', { title: /^story_/, label: '改之前' }], ['晚潮郵局的分鏡存一版', 'save_creation_version', { title: /^shots_/ }]
];
