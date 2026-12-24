// 創作工坊、分鏡與動畫：抽靈感的四種牌、世界設定、做到哪個階段、定稿與存一版。範例裡有作品「晚潮郵局」、分鏡「開場動畫」、動畫「海浪與信」、劇情「第一章　退潮」
export default [
  // 抽靈感：故事、角色、畫圖的主題、構圖各一副牌；只說「抽個靈感」是靈感瓶（拿以前自己丟進去的）
  ['抽一個故事靈感', 'spark_idea', { type: 'story' }], ['給我一個故事點子', 'spark_idea', { type: 'story' }], ['抽個科幻的故事開頭', 'spark_idea', { type: 'story', taste: 's' }], ['給我三個角色靈感', 'spark_idea', { type: 'who', count: 3 }], ['隨機抽一個奇幻角色', 'spark_idea', { type: 'who', taste: 'f' }],
  ['想一個奇幻世界的主題', 'spark_idea', { type: 'theme', taste: 'f' }], ['今天要畫什麼', 'spark_idea', { type: 'theme' }], ['不知道要畫什麼', 'spark_idea', { type: 'theme' }], ['給我一個構圖建議', 'spark_idea', { type: 'frame' }], ['給我兩個海報的構圖', 'spark_idea', { type: 'frame', use: 'p', count: 2 }],
  ['抽個靈感', 'draw_idea'], ['換一個深色主題', 'change_look'], ['幫我想報告的主題', 'add_inbox|null|?ask|?write'], ['這張的構圖要改一下', 'null|?change'],
  // 世界設定：說了種類和名字才接；連作品都說了，不會變成專案裡的待辦
  ['在晚潮郵局加一個國家叫潮汐聯邦', 'add_lore', { title: '潮汐聯邦', type: 'nation', work: '晚潮郵局' }], ['新增種族：燈塔人', 'add_lore', { title: '燈塔人', type: 'race' }], ['新增組織：郵務公會', 'add_lore', { title: '郵務公會', type: 'group' }], ['新增待辦：買郵票', 'create_task'],
  // 做到哪個階段：分鏡可以叫「開場動畫」，照名字找得到；沒說是哪一份的不接
  ['把開場動畫的第 3 格標成上色', 'set_drawing_stage', { title: /^shots_/, stage: 'color', shots: [3] }], ['開場動畫前兩格標成完成', 'set_drawing_stage', { title: /^shots_/, stage: 'done', shots: [1, 2] }], ['開場動畫第三到五格進到關鍵格', 'set_drawing_stage', { stage: 'key', shots: [3, 4, 5] }],
  ['海浪與信畫完了', 'set_drawing_stage', { title: /^motion_/, stage: 'done' }], ['把海浪與信標成中間格', 'set_drawing_stage', { title: /^motion_/, stage: 'tween' }], ['作業畫完了', 'null|complete_task|?did'], ['第 3 格標成上色', 'null|?change'],
  ['開場動畫做到哪了', 'drawing_progress', { title: /^shots_/ }], ['晚潮郵局的動畫進度', 'drawing_progress', { work: '晚潮郵局' }], ['海浪與信的進度', 'drawing_progress', { title: /^motion_/ }], ['專案進度', 'project_status'], ['我看動畫看到第幾集了', 'null|?ask'],
  // 定稿與存一版：劇情、分鏡、動畫、整份企劃書、企劃書的一章
  ['把開場動畫標成定稿', 'set_creation_state', { title: /^shots_/, state: 'final' }], ['晚潮郵局的企劃書定稿了', 'set_creation_state', { title: /^project_/, state: 'final' }], ['第一章退潮改回草稿', 'set_creation_state', { title: /^story_/, state: 'draft' }], ['把核心玩法標成定稿', 'set_creation_state', { title: /^record_/, state: 'final' }], ['把報告標成定稿', '?change|null'], ['標成定稿', 'null|?change'],
  ['把開場動畫存一版', 'save_creation_version', { title: /^shots_/ }], ['晚潮郵局的企劃書存一版，叫送審版', 'save_creation_version', { title: /^project_/, label: '送審版' }], ['把第一章退潮存一版叫改之前', 'save_creation_version', { title: /^story_/, label: '改之前' }], ['晚潮郵局的分鏡存一版', 'save_creation_version', { title: /^shots_/ }]
];
