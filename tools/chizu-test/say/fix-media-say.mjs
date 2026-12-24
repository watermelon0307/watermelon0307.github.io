// 朗讀、壓縮圖片、找從網頁存下來的：上一輪加的說法，一句一句問過
const PAGE = 'https://example.com/news/article-1';
export default [
  // 調正在唸的：說到「唸」才算，平常說的「太快了」「暫停」不是在說朗讀
  ['唸慢一點', 'adjust_reading', { speed: 'slower' }], ['唸快一點', 'adjust_reading', { speed: 'faster' }], ['唸太快了', 'adjust_reading', { speed: 'slower' }], ['用 1.5 倍唸', 'adjust_reading', { speed: '1.5' }],
  ['從頭唸', 'adjust_reading', { from_start: true }], ['從頭再唸一次', 'adjust_reading', { from_start: true }], ['繼續唸', 'adjust_reading', { state: 'resume' }], ['暫停朗讀', 'adjust_reading', { state: 'pause' }], ['唸下一句', 'adjust_reading', { skip: 1 }], ['上一句再唸一次', 'adjust_reading', { skip: -1 }],
  ['太快了', null], ['慢一點', null], ['暫停', null], ['停止朗讀', 'stop_reading'], ['不要唸了', 'stop_reading'],
  // 這裡沒有新聞來源：從存好的文章和追蹤的來源裡挑
  ['唸新聞給我聽', 'read_aloud', { news: true }], ['唸一則新聞', 'read_aloud', { news: true }], ['唸我存的文章', 'read_aloud', { news: true }], ['唸今天的頭條給我聽', 'read_aloud', { news: true }], ['我想唸研究所', null],
  // 壓縮圖片：沒說哪一張，就打開轉檔讓他自己選；說了大小就帶過去
  ['壓縮照片', 'compress_image', { pick: true }], ['把照片壓到 500 KB', 'compress_image', { pick: true, max_kb: 500 }], ['照片太大了幫我變小', 'compress_image', { pick: true }], ['壓縮這張截圖', 'compress_image'], ['把這張圖壓成 webp', 'compress_image', { format: 'webp' }], ['縮小地圖', null],
  // 「網址＋的筆記」要的是從那一頁存下來的東西，不是那個網頁
  [`打開 ${PAGE} 的筆記`, 'open_saved_page', { url: PAGE }], ['找我從 https://example.com/a 存的剪藏', 'open_saved_page', { url: 'https://example.com/a' }], ['https://example.com/a 的筆記在哪', 'open_saved_page'], ['看看 example.com', 'open_webpage', { url: 'https://example.com/' }],
  // 開資料夾：沒說放筆記還是檔案櫃就問，不要猜
  ['新增一個資料夾叫合約', 'new_folder', { name: '合約' }, 'where'], ['建立筆記資料夾：旅行', 'new_folder', { name: '旅行', where: 'notes' }], ['建一個叫「畢展」的資料夾', 'new_folder', { name: '畢展' }, 'where'], ['新增資料夾', 'new_folder', {}, 'name|where'], ['在檔案櫃開一個資料夾叫發票', 'new_file_folder|new_folder', { name: '發票' }],
  ['清掉重複的照片', 'find_duplicates', { similar: false }], ['找出很像的圖片', 'find_duplicates', { similar: true }], ['合約.docx 在哪', 'find_files', { query: '合約.docx' }]
];
