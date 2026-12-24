// 「做一個 X 管理器」是做應用，「建立一個 X 資料庫」是資料庫；沒有做過應用時，一樣的字不能被接走
export default [
  ['我要做一個 OC 管理器，能記錄角色姓名、生日、性格、立繪、世界觀及人物關係。', 'create_app', { idea: /^做一個 OC 管理器，能記錄角色姓名/ }], ['做一個動漫收藏館', 'create_app'], ['幫我做一個客戶管理系統', 'create_app'], ['我想做一個植物圖鑑', 'create_app'], ['做一個猜數字的小遊戲', 'create_app'], ['做一個記帳本', 'create_app'], ['我要做一个 OC 管理器，能记录角色姓名、生日', 'create_app'], ['做一個可以記錄喝水的應用', 'create_app'], ['幫我寫一個抽籤的小工具', 'create_app'],
  // 說的是別的東西
  ['建立一個客戶資料庫', 'create_database'], ['建立一個讀書清單的資料表', 'create_database'], ['幫我做一個書籍資料庫，記錄書名、作者和評分', 'create_database'], ['做一份畢業專題的簡報', 'create_slides'], ['建立一個待辦：做一個小遊戲', 'create_task'], ['開發新遊戲的企劃書', 'create_task'], ['記一筆午餐 120', 'log_expense'],
  // 換整個芝芝的外觀，沒有說到應用
  ['換成抹茶風格', 'change_look', { theme: '抹茶' }], ['把介面改成抹茶風格', 'change_look'], ['切換成深色模式', 'change_look', { mode: 'dark' }],
  // 檔案櫃的資料夾
  ['在檔案櫃開一個叫合約的資料夾', 'new_file_folder', { name: '合約' }], ['在檔案櫃新增資料夾「旅行照片」', 'new_file_folder', { name: '旅行照片' }]
];
