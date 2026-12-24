// 網頁剪藏、書籤、研究室、萬能物件、靈感瓶：說得出來、以前卻變成待辦或沒有人接的話
const PAGE = 'https://example.com/news/article-1', FEED = 'https://example.com/feed.xml';
export default [
  // 翻譯網頁：沒剪過就先剪再翻；一段話裡剛好有網址的，還是翻那段話
  [`翻譯這個網頁 ${PAGE}`, 'translate_page', { page: PAGE }], [`把 ${PAGE} 翻成中文`, 'translate_page', { page: PAGE, to: 'zh-Hant' }], [`幫我把這篇文章翻成英文 ${PAGE}`, 'translate_page', { to: 'en' }], ['翻譯這個網頁', 'translate_page'], ['把「今天天氣很好」翻成英文', 'translate_text'], ['翻成英文：今天去看了 https://example.com 覺得很棒', 'translate_text'],
  // 追蹤：網址是 RSS 放進研究室；一般網頁、或說了要通知，是有變動時提醒
  [`追蹤這個網站 ${FEED}`, 'follow_feed', { url: FEED }], ['訂閱 https://example.com/rss.xml', 'follow_feed'], ['追蹤這個網站 https://example.com/blog', 'watch_page', { url: 'https://example.com/blog' }], [`${FEED} 有新文章時通知我`, 'watch_page'], ['這個網頁有更新時告訴我', 'watch_page'], [`這個網頁有更新時告訴我 ${PAGE}`, 'watch_page', { url: PAGE }], ['新增訂閱 Netflix 每月 390', 'add_subscription'], ['追蹤我的包裹 https://example.com/track/123', 'create_task|track_parcel|add_parcel'],
  // 存分頁
  ['把分頁存起來', 'save_tabs'], ['把現在的分頁存成一組', 'save_tabs'], ['存下目前開著的分頁', 'save_tabs'], ['把現在的分頁存成一組叫京都旅行', 'save_tabs', { title: '京都旅行' }], ['打開存好的分頁', 'list_tabs|use_feature:打開存好的分頁組'], ['開新分頁', 'use_feature:開新分頁'],
  // 開網頁
  ['打開網頁 https://example.com', 'open_webpage', { url: /example\.com/ }], [`幫我開 ${PAGE}`, 'open_webpage', { url: PAGE }], ['開 https://example.com', 'open_webpage'], ['打開 example.com', 'open_webpage', { url: 'https://example.com/' }], ['開網頁', 'open_webpage|use_feature:開網頁'], ['打開書籤', 'open_page|use_feature:書籤'], ['打開 report.pdf', 'find_files|open_page|create_task'], [`把 ${PAGE} 存起來`, 'save_bookmark|clip_page'],
  // 引用格式
  ['用 MLA 格式排參考書目', 'make_bibliography', { style: 'mla' }], ['用芝加哥格式排參考文獻', 'make_bibliography', { style: 'chicago' }], ['用ＡＰＡ排參考書目', 'make_bibliography', { style: 'apa' }], ['改成 MLA', 'set_citation_style', { style: 'mla' }], ['引用格式換成芝加哥', 'set_citation_style', { style: 'chicago' }], ['把標題改成 MLA', '?change'], ['把研究排成 MLA 格式的報告', 'research_report', { style: 'mla' }], ['把研究變成心智圖', 'research_report', { as: 'mindmap' }],
  // 研究時間軸
  ['把 1979 年國際兒童年加進研究時間軸', 'add_research_event', { when: '1979 年', text: '國際兒童年' }], ['在研究時間軸記一筆：西元前 221 年秦統一六國', 'add_research_event', { when: '西元前 221 年' }], ['打開研究時間軸', 'list_research_events'], ['從來源裡找出有年份的句子', 'list_research_events', { find: true }], ['看照片的時間軸', 'create_task|open_page|find_photos|use_feature:照片|show_photos'],
  // 矛盾與比較
  ['這些來源有沒有互相矛盾', 'check_conflicts'], ['哪些來源說法不一樣', 'check_conflicts'], ['檢查設定有沒有矛盾', 'check_world'], ['比較 Notion 和 Obsidian 的功能和價格', 'start_comparison', { items: ['Notion', 'Obsidian'], fields: ['功能', '價格'] }], ['幫我比較台北、台中和高雄的房價', 'start_comparison'], ['比較這個月和上個月的花費', 'expense_report'],
  // 自訂物件：還沒有的種類先開，再加一個
  ['建立一個「遊戲角色」物件', 'create_object', { type: '遊戲角色', new_type: true }], ['建立一個遊戲角色物件叫澪 Mio', 'create_object', { type: '遊戲角色', title: '澪 Mio' }], ['新增自訂物件 遊戲角色', 'create_object', { type: '遊戲角色' }], ['建立一個地點物件叫老地方', 'create_object', { type: '地點', title: '老地方' }], ['建立一個 3D 物件', null], ['新增一個角色叫阿哲', 'create_character']
];
