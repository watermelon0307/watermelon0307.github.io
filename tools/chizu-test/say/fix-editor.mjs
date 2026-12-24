// 做表單、比較文件、頁面設定：每修一種說法，連同「有同樣的字、但不該被接走」的一起放
export default [
  // 要做表單，不是找空檔
  ['聚餐調查，問想吃什麼、哪天有空', 'create_form'], ['幫我做一份問卷調查，問大家哪天有空', 'create_form'], ['做一個報名表：姓名、電話、要不要吃素', 'create_form'], ['讀書會報名：姓名、幾點方便（早上、下午、晚上）、想讀的書', 'create_form'],
  ['幫我問大家哪天有空，做成表單', 'create_form'], ['滿意度調查，問大家對場地滿不滿意', 'create_form'], ['辦一個投票：週五還是週六', 'create_form'], ['調查大家想去哪裡玩', 'create_form'], ['做一份聚餐調查', 'create_form'],
  ['哪天有空', 'find_free_slots'], ['這週誰有空', 'find_free_slots'], ['大家哪天有空', 'find_free_slots'], ['安排聚餐，看大家哪天有空', 'find_free_slots'],
  // 一樣有「調查」「報名表」「投票」，但不是要做表單
  ['調查市場上的筆記軟體', 'create_task'], ['市場調查：哪些對手有做這個', null], ['做一份市場調查報告', 'create_task|?write'], ['報名表週五前要交', 'create_task'], ['投票：要記得帶身分證、印章', 'create_task'], ['聚餐調查幾個人填了', null],
  // 比較文件：沒說哪兩份就打開比較頁；說了名字就帶過去
  ['比較兩份文件', 'use_feature:比較兩份文件|compare_documents'], ['幫我比對這兩份合約的差異', 'compare_documents'], ['看這兩份文件差在哪', 'compare_documents'], ['比較『企劃 v1』和『企劃 v2』', 'compare_documents', { a: '企劃 v1', b: '企劃 v2' }], ['把企劃初稿和企劃定稿比較一下', 'compare_documents', { a: '企劃初稿', b: '企劃定稿' }], ['舊版合約跟新版合約差在哪', 'compare_documents', { a: '舊版合約', b: '新版合約' }],
  ['比較 Notion 和 Obsidian', 'start_comparison'], ['日文和韓文有什麼不一樣', '?ask|null'], ['比較兩個方案', '?ask|?do|create_task|start_comparison|null']
];
