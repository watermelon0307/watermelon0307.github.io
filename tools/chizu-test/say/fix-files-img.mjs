// 檔案：加標籤、標用途與狀態、改名、看圖。原本不是變成同名的待辦，就是沒有人接。
export default [
  // 標籤
  ['把圖片都加上素材標籤', 'tag_files', { type: 'image', every: true, add: ['素材'] }], ['幫所有照片加上標籤：畢展、海報', 'tag_files', { type: 'image', every: true, add: ['畢展', '海報'] }], ['把「合約.pdf」加上重要合約標籤', 'tag_files', { files: ['合約.pdf'], add: ['重要合約'] }], ['把所有圖片的草稿標籤拿掉', 'tag_files', { type: 'image', remove: ['草稿'] }],
  // 用途、狀態
  ['把這週的截圖標成待處理', 'tag_files', { type: 'image', shots: true, state: '待處理' }], ['把 PDF 都標成已完成', 'tag_files', { type: 'pdf', every: true, state: '已完成' }], ['把昨天的照片標成參考', 'tag_files', { type: 'image', use: '參考' }], ['把「合約.pdf」的狀態改成已過期', 'tag_files', { files: ['合約.pdf'], state: '已過期' }],
  ['待處理的檔案', 'find_files', { state: '待處理' }], ['找出待處理的檔案', 'find_files', { state: '待處理' }], ['還沒處理的檔案有哪些', 'find_files', { state: '待處理' }], ['找已過期的 PDF', 'find_files', { state: '已過期', type: 'pdf' }], ['找參考的圖片', 'find_files', { use: '參考', type: 'image' }],
  // 改名
  ['幫檔案改名', 'rename_files'], ['你能幫檔案改名嗎', 'rename_files'], ['幫我改檔名', 'rename_files'], ['幫照片改名', 'rename_files', { type: 'image' }], ['把剛匯入的照片改名成 海邊 1、2、3', 'rename_files', { type: 'image', newest: true, pattern: '海邊 {編號}', digits: 1 }], ['把所有照片改名成旅行 01', 'rename_files', { type: 'image', every: true, pattern: '旅行 {編號}', digits: 2 }],
  ['把檔名裡的 IMG 換成 海邊', 'rename_files', { find: 'IMG', replace: '海邊' }], ['把「掃描.pdf」改名成「租約」', 'rename_files', { files: ['掃描.pdf'], pattern: '租約' }], ['批次改名', 'use_feature:批次改名'],
  // 看圖
  ['看看這張圖裡有什麼並記下來', 'describe_image'], ['看懂這張圖', 'describe_image'], ['可以幫我看看這張圖裡有什麼並記下來嗎', 'describe_image'], ['這張照片裡有什麼？', 'describe_image'], ['描述這張照片', 'describe_image'], ['請芝芝看圖', 'describe_image'], ['幫「海邊.jpg」寫描述', 'describe_image', { files: ['海邊.jpg'] }], ['看懂所有圖片', 'describe_image', { every: true }],
  // 有同樣的字，但不是在說檔案
  ['看看這張地圖', 'create_task'], ['看心智圖', 'create_task'], ['幫貓改名', 'create_task'], ['把這張照片改成黑白', '?change'], ['把照片洗出來', 'create_task'], ['整理照片', 'create_task'], ['找去年在台南的照片', 'find_photos'], ['找照片', 'find_files|find_photos'], ['把要交的照片洗好', 'create_task'], ['把買牛奶標成已完成', 'complete_task']
];
