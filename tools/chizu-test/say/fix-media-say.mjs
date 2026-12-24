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
  ['這張圖壓成 jpg', 'compress_image', { format: 'jpg' }], ['把這張照片壓成 300 KB', 'compress_image', { max_kb: 300 }], ['幫我把照片壓成小一點', 'compress_image', { pick: true }], ['可以幫我壓縮照片嗎', 'compress_image', { pick: true }],
  // 有「壓成、壓縮、變小」但不是要把圖壓小：打包和轉 PDF 是別的事；在問的、說不要的、說已經發生的都不動手
  ['把這些照片壓成 zip', 'zip_files|create_task|null'], ['相片壓成壓縮檔', 'zip_files|create_task|null'], ['把這幾張圖壓成一份 PDF', 'scan_document|create_task|null'], ['把這張圖壓成 PDF', 'scan_document|create_task|null'],
  ['為什麼圖片會被壓成那麼小', null], ['照片被壓成這樣太糊了', null], ['照片怎麼壓縮', null], ['圖片可以壓縮嗎', null], ['照片壓縮後畫質會變差嗎', null], ['不要壓縮照片', null], ['照片縮小了', null], ['為什麼照片變小了', null], ['別壓縮照片', null], ['把別的照片壓小', 'compress_image', { pick: true }],
  // 客氣地請芝芝做（能不能把…、可以把…嗎）不是在問：以前被當成問句放掉，「500k」就被記帳接走，記成一筆 50 萬的支出
  ['能不能把這張照片壓到 500k', 'compress_image', { max_kb: 500, pick: undefined }], ['把這張圖壓到 500k 以下，不要壓太糊', 'compress_image', { max_kb: 500, pick: undefined }], ['可不可以把照片壓到 200kb', 'compress_image', { max_kb: 200, pick: true }],
  ['可以把這張圖壓小嗎', 'compress_image'], ['這張照片怎麼這麼大，幫我壓小', 'compress_image'], ['照片太大了怎麼辦，幫我壓到 1MB', 'compress_image', { max_kb: 1024, pick: true }], ['請把照片壓縮一下好嗎', 'compress_image', { pick: true }], ['麻煩把這張照片壓到 2MB 以下', 'compress_image', { max_kb: 2048 }],
  // 「縮小後、壓小了」後面還接著要做的事，是在交代步驟，不是已經發生；「不要壓太糊、不要壓縮太多」是在說要壓成怎樣；「特別」的別不是叫人不要
  ['幫我把這張照片縮小後存起來', 'compress_image'], ['把這張圖壓小了再傳給小明', 'compress_image'], ['幫我把照片壓縮完再寄給老師', 'compress_image', { pick: true }], ['把這張圖壓小，不要壓縮太多', 'compress_image'], ['幫我把照片特別壓小一點', 'compress_image', { pick: true }], ['這張照片不壓縮不行，幫我壓到 1MB', 'compress_image', { max_kb: 1024 }],
  // 真的在問、說不要、說已經做完的，還是不接
  ['照片壓縮好了', null], ['照片不壓縮直接傳', null], ['請問照片可以壓到多小', null], ['把照片壓縮會變糊嗎', null], ['為什麼把照片壓小畫質就變差', null], ['請告訴我照片怎麼壓縮', null], ['你幫我壓縮照片了嗎', null], ['照片壓縮後變得好糊', null], ['我把照片壓縮好了，傳給你', null],
  ['不要把這張照片壓小', null], ['別再壓縮照片了', null], ['照片已經壓縮過了', null], ['要不要壓縮照片', null], ['照片會不會太大', null], ['照片牆的字太大了', 'change_look|null'], ['照片牆縮小一點', 'change_look|create_task|null'], ['把圖示縮小', 'change_look|create_task|null'],
  // 只說太大是在抱怨：就算說了「這張」也只打開選圖的畫面（pick），不替他壓
  ['這張圖太大了', 'compress_image', { pick: true }], ['照片太大了傳不出去', 'compress_image', { pick: true }],
  // 「網址＋的筆記」要的是從那一頁存下來的東西，不是那個網頁
  [`打開 ${PAGE} 的筆記`, 'open_saved_page', { url: PAGE }], ['找我從 https://example.com/a 存的剪藏', 'open_saved_page', { url: 'https://example.com/a' }], ['https://example.com/a 的筆記在哪', 'open_saved_page'], ['看看 example.com', 'open_webpage', { url: 'https://example.com/' }],
  // 開資料夾：沒說放筆記還是檔案櫃就問，不要猜
  ['新增一個資料夾叫合約', 'new_folder', { name: '合約' }, 'where'], ['建立筆記資料夾：旅行', 'new_folder', { name: '旅行', where: 'notes' }], ['建一個叫「畢展」的資料夾', 'new_folder', { name: '畢展' }, 'where'], ['新增資料夾', 'new_folder', {}, 'name|where'], ['在檔案櫃開一個資料夾叫發票', 'new_file_folder|new_folder', { name: '發票' }],
  ['清掉重複的照片', 'find_duplicates', { similar: false }], ['找出很像的圖片', 'find_duplicates', { similar: true }], ['合約.docx 在哪', 'find_files', { query: '合約.docx' }]
];
