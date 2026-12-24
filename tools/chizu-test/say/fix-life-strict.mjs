// 生活這一組：會直接寫資料的規則寫緊之後補的句子。
// 每一條規則都有正例，和至少三句「有那個字、但不是要做這件事」的反例；反例的第二格列的是「接走也說得通」的去處，重點是不能再被原本那個工具接走。
const day = /^\d{4}-\d\d-\d\d$/, OTHER = 'create_task|create_event|add_inbox|null|?ask|?feel|?did|?note|?find|?change|?drop|?do|?keep';
export default [
  // 喝水（會直接記）：只有「喝了（多少）水」才是。沒喝、想喝、該喝、醫生叫我喝、在講喝水這件事、說不出喝了多少，都不是剛喝了一杯
  ['喝水了', 'log_water', { cups: 1 }], ['我今天喝了八杯水', 'log_water', { cups: 8 }], ['剛喝完 500cc', 'log_water', { ml: 500 }], ['喝水 300cc', 'log_water', { ml: 300 }], ['昨天喝了 1.5 公升水', 'log_water', { ml: 1500, date: day }],
  ['今天都沒喝水', OTHER], ['忘記喝水', OTHER], ['不想喝水', OTHER], ['想喝水', OTHER], ['要多喝水', OTHER], ['多喝水', OTHER], ['該喝水了', OTHER], ['喝水很重要', OTHER], ['醫生說要多喝水', OTHER], ['喝了很多水', OTHER], ['還沒喝水', OTHER],
  // 「我想、我要」開頭的是想喝、要去喝，還沒喝；「我要記錄…」的要是要芝芝記
  ['我要記錄喝水 300cc', 'log_water', { ml: 300 }], ['我想記一下剛剛喝了兩杯水', 'log_water', { cups: 2 }],
  ['我想喝水了', OTHER], ['我要喝水了', OTHER], ['我想喝 500cc 的水', OTHER], ['我要喝 300cc', OTHER], ['我好想喝水了', OTHER], ['我該喝水了', OTHER],
  // 量測（會直接記）：數值前面多了稱謂、名字或別的話，就不是自己剛量到的。家人的走 log_family_health（會先問記在哪），不認識的人不接
  ['我今天體重 52 公斤', 'log_health', { type: 'weight', value: 52 }], ['剛量了體溫 36.8', 'log_health', { type: 'temp', value: 36.8 }], ['運動完體重 60.2', 'log_health', { type: 'weight', value: 60.2 }], ['幫我記血壓 120/80', 'log_health', { type: 'bp', value: 120, value2: 80 }],
  ['阿姨血壓 150/95', 'log_family_health', { who: '阿姨', type: 'bp', value: 150, value2: 95 }], ['舅舅體重 80 公斤', 'log_family_health', { who: '舅舅', type: 'weight', value: 80 }], ['孫子體溫 38.5', 'log_family_health', { who: '孫子', type: 'temp' }], ['叔叔血壓 160/100', 'log_family_health', { who: '叔叔' }], ['老爸血壓 140/90', 'log_family_health', { who: '老爸' }], ['老闆體重 80 公斤', 'log_family_health', { who: '老闆' }],
  ['幫阿姨記血壓 150/95', 'log_family_health', { who: '阿姨', value: 150 }], ['幫孫女記體溫 38.5', 'log_family_health', { who: '孫女', value: 38.5 }], ['幫王太太記血壓 150/95', 'log_family_health', { who: '王太太' }],
  ['王太太血壓 150/95', OTHER], ['目標體重 50 公斤', OTHER + '|set_goal|create_goal'], ['血壓多少算高', OTHER + '|health_summary'],
  // 關鍵字和數值中間、數值後面也不能有別的話：目標、想減到、藥、沒有、秤壞了，都不是剛量到的。「降到…了」「偏高」「今天早上量的」照常
  ['體重降到 58 了', 'log_health', { type: 'weight', value: 58 }], ['血壓 150/95 偏高', 'log_health', { type: 'bp', value: 150, value2: 95 }], ['體重 52 公斤，今天早上量的', 'log_health', { type: 'weight', value: 52 }], ['發燒到 38.5 度', 'log_health', { type: 'temp', value: 38.5 }], ['心跳每分鐘 72 下', 'log_health', { type: 'pulse', value: 72 }],
  ['體重目標 50 公斤', OTHER + '|set_goal|create_goal'], ['體重要減到 50', OTHER + '|set_goal|create_goal'], ['體重想降到 48', OTHER + '|set_goal|create_goal'], ['體重降到 50', OTHER + '|set_goal|create_goal'], ['血壓藥 120/80', OTHER], ['血壓沒有 120/80', OTHER], ['量體重 55 的秤壞了', OTHER + '|something_broke'], ['步數目標 8000', OTHER + '|set_goal|create_goal'],
  // 「幫我媽…」的我不是名字：和「我媽血壓…」要是同一個人
  ['幫我媽記血壓 150/95', 'log_family_health', { who: '媽', value: 150 }], ['我媽血壓 150/95', 'log_family_health', { who: '媽' }], ['幫我爸量血壓 140/90', 'log_family_health', { who: '爸' }], ['幫我家老爸量血壓 140/90', 'log_family_health', { who: '老爸' }],
  // 看診結果：要說是結果，或說看完了、醫生說了什麼。問句、提醒、還沒去的都不是
  ['記下看診結果', 'finish_visit'], ['回診結果：血壓正常，三個月後回診', 'finish_visit', { said: /血壓正常/, next_date: day }], ['看完醫生了，醫生說多喝水', 'finish_visit', { said: '多喝水' }], ['看完牙醫了，醫生說下週三下午三點回診拔智齒', 'finish_visit', { next_date: day, next_time: '15:00' }],
  ['看診結果怎麼樣', 'health_summary|null|?ask'], ['看完醫生了嗎', OTHER], ['提醒我記下看診結果', 'create_task'], ['看完醫生要去拿藥', OTHER], ['準備明天的回診', 'prepare_visit'],
  // 結果出來了沒，不是醫生說的話
  ['看診結果：還好，多休息', 'finish_visit', { said: /多休息/ }], ['看診結果出來了', OTHER], ['回診結果還沒出來', OTHER], ['看診結果下週才知道', OTHER], ['回診結果還要等一週', OTHER],
  // 靈感瓶：丟進去會直接多一張紙條，所以要從頭到尾都是那件事；問句、不要、在找以前那張，都不是。沒說內容就問
  ['把這個點子丟進靈感瓶：會唱歌的雨傘', 'drop_idea', { content: '會唱歌的雨傘' }], ['下雨天的咖啡店，丟進靈感瓶', 'drop_idea', { content: '下雨天的咖啡店' }], ['幫我丟進靈感瓶 貓咪咖啡廳', 'drop_idea', { content: '貓咪咖啡廳' }], ['把這個丟進靈感瓶', 'drop_idea', undefined, 'content'],
  ['我昨天把東西放在靈感瓶了嗎', OTHER], ['不要把這個丟進靈感瓶', 'drop_idea|' + OTHER, { content: undefined }], ['丟進靈感瓶的那張在哪', OTHER + '|where_is|draw_idea|open_page'], ['我想丟進靈感瓶的東西好多', OTHER],
  // 「剛剛那個點子」「剛剛說的」是在指東西，不是點子的內容：回頭問，不存成紙條
  ['把剛剛那個點子丟進靈感瓶', 'drop_idea', { content: undefined }, 'content'], ['幫我把剛剛說的記到靈感瓶', 'drop_idea', { content: undefined }, 'content'], ['把昨天的想法丟進靈感瓶', 'drop_idea', { content: undefined }, 'content'], ['剛才講的那個，丟進靈感瓶', 'drop_idea', { content: undefined }, 'content'], ['把剛剛好的咖啡溫度丟進靈感瓶', 'drop_idea', { content: '剛剛好的咖啡溫度' }],
  ['從靈感瓶抽兩張', 'draw_idea', { count: 2 }], ['靈感瓶搖一下', 'draw_idea'], ['來一個點子', 'draw_idea'], ['來點靈感', 'draw_idea'],
  ['下週來討論新點子', OTHER], ['我來整理一下點子', OTHER], ['倒垃圾的點子不錯', OTHER], ['怎麼搖出點子', OTHER],
  // 名片：沒聯絡到的不記成聯絡過；「聊天」不是要聊的事，問句不是要記
  ['昨天跟小安吃飯，聊了他不想換工作', 'log_contact', { name: '小安', how: '見面', note: /不想換工作/ }], ['跟小安聊了畢業旅行', 'log_contact', { name: '小安', note: '畢業旅行' }], ['下次見到小安要問他幾點下班', 'update_contact', { name: '小安', next: /幾點下班/ }], ['下次跟小安聊天氣', 'update_contact', { name: '小安', next: '天氣' }],
  ['昨天沒跟小安吃飯', OTHER], ['忘了打給小安', OTHER], ['還沒跟小安聯絡', OTHER], ['下次跟小安聊天要約哪裡', OTHER], ['下次跟小安吃飯要約哪裡', OTHER], ['下次跟小安聊天', OTHER],
  // 物件：「一種」「一個」是量詞，不是種類的名字；「新增一種物件叫…」是多一個種類
  ['新增一種物件叫客戶', 'create_object_type', { name: '客戶' }], ['新增一種新的物件：樂器', 'create_object_type', { name: '樂器' }], ['建立一個遊戲角色物件叫澪 Mio', 'create_object', { type: '遊戲角色', title: '澪 Mio' }],
  ['新增一個物件', 'create_object|use_feature:新增物件|null', { type: undefined }], ['新增三個物件', 'create_object|use_feature:新增物件|null', { type: undefined }], ['新增一個物件叫客戶', 'create_object|' + OTHER, { type: undefined }], ['有哪幾種物件', OTHER + '|open_page'],
  // 合併：兩個都要照名稱找得到、又是同一種；合併 PDF、儲存格是別人的事
  ['把小安和阿哲合併', 'merge_objects'], ['合併小安和阿哲', 'merge_objects'],
  ['把小安和阿哲的筆記合併', OTHER + '|merge_notes'], ['把這兩份 PDF 合併', 'use_feature:合併 PDF|merge_pdf|' + OTHER], ['小安和阿哲是同一個社團', OTHER + '|link_objects'], ['小安跟阿哲是同學', OTHER + '|link_objects'],
  // 訂閱：有「訂閱」兩個字不等於要新增。刪掉走 remove_subscription（訂閱簿裡要有），看是 list，改是 update
  ['新增 Hulu 的訂閱', 'add_subscription', { title: 'Hulu' }], ['我訂閱了 Disney+', 'add_subscription', { title: 'Disney+' }], ['Disney+ 訂閱每月 270', 'add_subscription', { title: 'Disney+', amount: 270 }],
  ['刪掉 Netflix 訂閱', 'remove_subscription', { title: /Netflix/ }], ['把 Spotify 的訂閱刪掉', 'remove_subscription', { title: 'Spotify' }], ['刪掉訂閱', 'remove_subscription', undefined, 'title'], ['看訂閱', 'list_subscriptions'], ['我的訂閱', 'list_subscriptions'], ['改訂閱', 'update_subscription|use_feature:改訂閱', undefined, 'title'],
  ['訂閱花太多了', OTHER], ['這個訂閱好貴', OTHER], ['怎麼刪掉訂閱', OTHER + '|list_subscriptions'], ['刪掉訂閱的提醒', OTHER], ['加州健身的訂閱', OTHER + '|list_subscriptions'],
  // 單一個「加」「記一筆」也是要新增；「訂閱」後面是形容或要對訂閱做什麼的，不是服務的名字
  ['加 Hulu 訂閱', 'add_subscription', { title: 'Hulu' }], ['記一筆 Hulu 訂閱', 'add_subscription', { title: 'Hulu' }], ['幫我加 Hulu 的訂閱', 'add_subscription', { title: 'Hulu' }], ['我訂閱 Hulu 了', 'add_subscription', { title: 'Hulu' }], ['訂閱 Netflix', 'add_subscription|update_subscription', { title: 'Netflix' }], ['新增全聯的訂閱', 'add_subscription', { title: '全聯' }],
  ['訂閱好貴', OTHER], ['訂閱都停掉', OTHER + '|cancel_subscription|update_subscription|list_subscriptions'], ['訂閱太多', OTHER], ['我訂閱太多了', OTHER], ['訂閱要整理一下', OTHER + '|list_subscriptions'], ['訂閱被盜刷了', OTHER], ['訂閱制的軟體好討厭', OTHER], ['記得 Hulu 的訂閱', OTHER],
  // 帳戶餘額：要改的是 set_balance（先給看前後）；在問的是 list_accounts；「現金剩 3000」不是一筆支出
  ['更新帳戶餘額', 'set_balance', undefined, 'account|amount'], ['更新現金餘額', 'set_balance', { account: '現金' }, 'amount'], ['把現金餘額改成 3000', 'set_balance', { account: '現金', amount: 3000 }], ['現金剩 3000', 'set_balance', { account: '現金', amount: 3000 }], ['悠遊卡還有 250', 'set_balance', { account: '悠遊卡', amount: 250 }], ['玉山餘額是五萬二', 'set_balance', { account: '玉山', amount: 52000 }],
  ['台銀帳戶餘額改成 52000', 'set_balance', { account: '台銀', amount: 52000 }], ['把郵局餘額設成 12000', 'set_balance', { account: '郵局', amount: 12000 }],
  ['存款多少', 'list_accounts'], ['現金餘額多少', 'list_accounts'], ['現金剩多少', 'list_accounts|expense_report|' + OTHER], ['郵局剩 3000', OTHER], ['把預算餘額改成 3000', 'set_budget|' + OTHER], ['晚餐是 300', 'log_expense'],
  // 帳戶對不上的「…還有／剩 N」也不是一筆支出或收入（set_balance 可以接，log_expense 不行）；身體的數字不是錢
  ['午餐還有飲料 150', 'log_expense', { items: { 0: { amount: 150 } } }], ['體重計 890', 'log_expense', { items: { 0: { title: '體重計', amount: 890 } } }],
  ['戶頭還有兩萬', OTHER + '|set_balance'], ['錢包剩 500', OTHER + '|set_balance'], ['錢包還有 500', OTHER + '|set_balance'], ['戶頭剩 3000', OTHER + '|set_balance'], ['身上只剩 200', OTHER + '|set_balance'], ['皮夾剩 500 元', OTHER + '|set_balance'], ['薪水還剩一萬', OTHER + '|set_balance'], ['戶頭有兩萬', OTHER + '|set_balance'],
  // 分帳結清（會直接記一筆還款）：要和這個人真的有還沒結清的錢；在問的、還沒還的、還的是東西，都不是
  ['跟小安結清了', 'settle_up', { person: '小安' }], ['小安把錢還我了', 'settle_up', { person: '小安' }], ['小安還我 300', 'log_expense', { items: { 0: { type: 'settle', amount: 300 } } }],
  ['小安還我了嗎', OTHER + '|who_owes'], ['小安還沒還我', OTHER + '|who_owes'], ['阿哲還我了', OTHER], ['小安把書還我了', OTHER + '|lend_item'], ['提醒小安還我錢', 'create_task'],
  // 旅行加一站（會直接加）：那一趟要對得上；人、行李、天數、問句都不是景點
  ['京都行加一站清水寺', 'add_trip_stop', { trip: /京都/, title: '清水寺' }], ['把伏見稻荷加進京都的行程', 'add_trip_stop', { trip: /京都/, title: '伏見稻荷' }], ['台南行程加一個景點：安平古堡', 'add_trip_stop', { trip: /台南/, title: '安平古堡' }], ['京都行加一站清水寺，1/16 下午兩點', 'add_trip_stop', { title: '清水寺', date: day, time: '14:00' }],
  ['把清水寺加進東京的行程', OTHER], ['把小安加進京都旅行', OTHER], ['京都行程加了什麼', 'trip_info|' + OTHER], ['京都行程加一天', 'trip_info|update_trip|' + OTHER], ['把這個加進京都的行程', 'trip_info|' + OTHER],
  // 沒說「一站、景點」也沒說加進「行程」的，要看得出是個地方；衣服、錢、網卡、護照、同行的人都不是
  ['京都行加清水寺', 'add_trip_stop', { trip: /京都/, title: '清水寺' }], ['把二條城加進京都旅行', 'add_trip_stop', { trip: /京都/, title: '二條城' }],
  ['京都旅行加一件外套', 'packing_list|' + OTHER], ['京都行加錢', 'set_trip_budget|update_trip|' + OTHER], ['京都旅行加購網卡', OTHER], ['京都旅行新增同行的人阿哲', 'update_trip|' + OTHER], ['把護照影本加進京都旅行', 'packing_list|' + OTHER], ['把護照影本加進京都的行程', 'packing_list|trip_info|' + OTHER], ['京都旅行加保險', OTHER],
  // 行李：在問要帶什麼不是要加一樣叫「什麼」的東西；「加進行程」不是加進行李
  ['行李加上雨傘', 'packing_list', { add: /雨傘/ }], ['行李要帶什麼', 'packing_list', { add: undefined }], ['京都的行李要帶什麼', 'packing_list', { add: undefined }], ['把行李加進京都的行程', 'packing_list|trip_info|' + OTHER, { add: undefined }]
];
