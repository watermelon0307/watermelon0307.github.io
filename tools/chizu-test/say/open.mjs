// 打開東西：功能的別名、自己的內容照名字開；平常也會說的「看、去、開」不能亂搶
export default [
  ['打開行事曆', 'open_page', { page: 'calendar' }], ['打開記帳本', 'open_page', { page: 'ledger' }], ['切到知識庫', 'open_page', { page: 'brain' }], ['打開回收桶', 'open_page', { page: 'trash' }], ['開啟相簿', 'open_page', { page: 'album' }],
  ['打開遊戲開發計畫', 'open_page'], ['打開小安', 'open_page'], ['開啟角色模型', 'open_page'], ['打開世界觀設定', 'open_page'], ['打開遊戲開發資料庫', 'open_page'], ['看遊戲開發資料庫', 'open_page'],
  ['開發票', 'create_task'], ['去超市', 'create_task'], ['看醫生', 'create_task'], ['開冷氣', 'create_task'], ['打開窗戶通風', 'create_task'],
  // 問資料庫裡的東西，不是要再建一個
  ['遊戲開發資料庫有哪些進行中', 'query_database'], ['查遊戲開發資料庫 進行中', 'query_database'], ['遊戲開發資料庫有幾筆進行中', 'query_database'],
  ['建立一個資料庫叫讀書清單', 'create_database'], ['幫我做一個書籍資料庫，記錄書名、作者和評分', 'create_database']
];
