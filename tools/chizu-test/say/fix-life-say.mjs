// 生活、記帳、健康、收藏：每一種說法都放「做過了」「還沒做」「在問問題」，還有同樣的字、但不該被接走的
const day = /^\d{4}-\d\d-\d\d$/;
export default [
  // 寵物的名字：體重記在牠身上，不是我（3B02）
  ['幫咪咪記體重 4.2 公斤', 'add_pet_record', { pet: '咪咪', weight: 4.2 }], ['豆豆 12.5 公斤', 'add_pet_record', { pet: '豆豆', weight: 12.5 }], ['體重 52.3 公斤', 'log_health'], ['我今天體重 52 公斤', 'log_health'],
  ['豆豆今天打了狂犬疫苗', 'add_pet_record', { pet: '豆豆' }], ['豆豆明天要打狂犬疫苗', 'create_task', { title: /狂犬疫苗/, start: day }], ['咪咪喝了 200 ml 水', 'add_pet_record', { pet: '咪咪' }],
  // 保固：到哪一天、多久，不合理的用問的（3B03）
  ['筆電保固到 2028 年 3 月 5 日', 'add_warranty', { name: '筆電', until: '2028-03-05' }], ['冷氣保固到 2027/5/1', 'add_warranty', { name: '冷氣', until: '2027-05-01' }], ['洗衣機保固兩年', 'add_warranty', { name: '洗衣機', months: 24 }], ['耳機保固 18 個月', 'add_warranty', { name: '耳機', months: 18 }],
  ['洗衣機保固明年三月到期', 'add_warranty', { name: '洗衣機', until: /-03-31$/ }], ['洗衣機明年三月到期', 'add_warranty', { name: '洗衣機', until: /-03-31$/ }], ['手機合約 3/5 到期', 'create_task|add_countdown'], ['冰箱裡的牛奶明天到期', 'create_task|add_food|update_food|add_inbox'], ['客廳的冷氣明年三月到期', 'add_warranty', { name: /冷氣/, until: /-03-31$/ }], ['電視保固 99 年', 'add_warranty', { name: '電視' }],
  ['電視的保固到什麼時候', 'warranty_left', { name: '電視' }], ['筆電保固還剩多久', 'warranty_left'], ['哪些東西還在保固', 'warranty_left'],
  // 還沒付的是帳單，付過的才是支出（3B04）
  ['電費 1,250 元，1/5 前要繳', 'add_bill', { title: '電費', amount: 1250, next: /-01-05$/ }], ['水費 380 元還沒繳', 'add_bill', { title: '水費', amount: 380 }], ['瓦斯帳單來了 620 元', 'add_bill', { amount: 620 }], ['電費 1250 元', 'log_expense', { items: { 0: { amount: 1250 } } }], ['午餐 120', 'log_expense', { items: { 0: { amount: 120 } } }], ['繳了電費 1250 元', 'confirm_bill|log_expense'], ['記得繳電費', 'create_task'],
  // 訂閱：哪天扣、什麼幣別、名稱乾淨；取消要找得到（3B05、3B26）
  ['新增訂閱 Disney+ 每月 270 元，每月 5 號扣款', 'add_subscription', { title: 'Disney+', amount: 270, next: /-05$/ }], ['新增訂閱 Netflix 每月 390 元，每月 5 號扣款', 'add_subscription|update_subscription', { title: 'Netflix', next: /-05$/ }], ['訂閱 Notion 一年 3000 元，每年 3/1 續訂', 'add_subscription', { title: 'Notion', next: /-03-01$/ }], ['新增訂閱 Dropbox 美金 11.99，下次 12/28 扣款', 'add_subscription', { title: 'Dropbox', amount: 11.99, currency: 'USD', next: /-12-28$/ }],
  ['取消 Netflix 訂閱', 'update_subscription', { title: /Netflix/ }], ['退訂 Netflix', 'update_subscription', { title: /Netflix/ }], ['我訂閱了哪些服務', 'list_subscriptions'], ['取消明天的會議', '?change|cancel_event|delete_event|update_event|null'],
  // 喝水提醒是健康的設定；其他的照原本的（3B06、2B02、2G02、2B03）
  ['每兩小時提醒我喝水', 'set_water_reminder', { every: 120 }], ['提醒我每兩小時喝水', 'set_water_reminder', { every: 120 }], ['早上九點到晚上九點每小時提醒我喝水', 'set_water_reminder', { from: '09:00', to: '21:00', every: 60 }], ['不要再提醒我喝水', 'set_water_reminder', { on: false }], ['晚上八點提醒我喝水', 'create_task', { dueTime: '20:00' }], ['喝了 300 ml 水', 'log_water|log_health'], ['每四小時提醒我滴眼藥水', 'add_med'], ['幫我做一份喝水習慣的問卷', 'create_form'],
  // 廚房：放哪裡、哪天到期不進名稱；食譜不進書架（3B13、3B16）
  ['買了牛奶放冰箱，12/28 到期', 'add_food', { text: /牛奶/ }], ['牛奶放進冰箱，12/28 到期', 'add_food', { text: /牛奶/ }], ['買牛奶', 'create_task|add_to_shopping'], ['收藏一道食譜：番茄炒蛋', 'add_recipe', { title: '番茄炒蛋' }], ['冰箱裡有什麼', 'look_in_fridge'],
  // 收藏：名稱、種類、狀態、分數（3B16、3B20）
  ['收藏電影《沙丘》，8 分', 'add_to_collection', { title: '沙丘', kind: 'movie', state: 'done', score: 8 }], ['昨天看完電影《沙丘》，四顆半星', 'add_to_collection', { title: '沙丘', kind: 'movie', state: 'done', score: 9, date: day }], ['收藏專輯《葉惠美》', 'add_to_collection', { title: '葉惠美', kind: 'music' }],
  ['追《葬送的芙莉蓮》看到第 12 集', 'add_to_collection|update_progress', { title: /葬送的芙莉蓮/, at: 12 }], ['《海角七號》4.5/5', 'rate_item', { title: '海角七號', score: 9 }], ['還沒看完《海角七號》', 'add_to_collection|update_progress', { state: 'doing' }], ['最近看了什麼', 'list_collection'], ['小王子幾分', 'list_collection'],
  ['刪除《小王子》', 'remove_from_collection', { title: '小王子' }], ['數學考了 90 分', null], ['看電影花了 300 元', 'log_expense', { items: { 0: { title: '看電影', amount: 300 } } }], ['明天看《沙丘》', 'create_event|create_task'], ['看完牙醫了', 'add_inbox|null'], ['買《小王子》', 'create_task|add_to_shopping'],
  // 歌單（3G12）
  ['建立歌單「讀書用」：晴天、稻香', 'make_playlist', { title: '讀書用' }], ['把《你和我》加到下雨天歌單', 'make_playlist', { title: '下雨天', songs: /你和我/ }], ['從下雨天歌單拿掉四點半', 'edit_playlist', { playlist: /下雨天/ }], ['隨機播放下雨天歌單', 'play_playlist', { playlist: /下雨天/, shuffle: true }], ['打開下雨天歌單', 'list_collection', { kind: 'playlist' }], ['把下雨天歌單刪掉', 'remove_from_collection', { title: '下雨天', kind: 'playlist' }], ['推薦適合讀書的歌單', '?ask|?write|?chat|null'],
  // 旅行：天數和日期不是地點；去過的、不是旅行的不開（3B22）
  ['幫我規劃三天的京都旅行，1/15 出發', 'plan_trip', { place: '京都', start: /-01-15$/, end: /-01-17$/ }], ['沖繩四天三夜', 'plan_trip', { place: '沖繩', days: 4 }], ['規劃沖繩四天三夜', 'plan_trip', { place: '沖繩', days: 4 }], ['下週三到週五去高雄出差', 'plan_trip', { place: '高雄', start: day, end: day }], ['去年去京都玩了五天', 'null|add_inbox|create_note|jot'], ['三天的讀書計畫', '?plan|make_plan|make_study_plan|create_task|null|?write'], ['明天去台中玩', 'create_event'],
  // 穿搭：記錄今天穿的，和問今天穿什麼（3B23）
  ['記錄今天的穿搭', 'log_outfit'], ['今天穿了白襯衫和牛仔褲', 'log_outfit'], ['昨天穿了黑色大衣', 'log_outfit', { date: day }], ['今天穿什麼', 'suggest_outfit'], ['推薦今天的穿搭', 'suggest_outfit'], ['今天穿的鞋子壞了', 'create_task|add_inbox|null'],
  // 我們家（1G06）
  ['我們家這週有什麼事', 'family_week'], ['這週輪到誰做家事', 'family_week'], ['打開家庭日曆', 'family_week'], ['家庭日曆加週六中午全家聚餐', 'add_family_event', { text: '週六中午全家聚餐' }], ['家裡的行事曆：下週一繳學費', 'add_family_event', { text: '下週一繳學費' }], ['把這週的安排傳給家人', 'share_family_week'],
  ['幫我在家裡的日曆記一下週日大掃除', 'add_family_event', { text: '週日大掃除' }], ['家庭日曆有什麼', 'family_week'], ['家庭日曆加聚餐', 'add_family_event', { text: '聚餐' }], ['今天的家事', 'chores_today'], ['這週有什麼事', 'search_events'], ['家裡這週花了多少', 'expense_report'], ['去全家買咖啡', 'create_task'], ['把照片傳給家人', 'create_task|find_photos|null'], ['切到家庭空間', 'switch_space', { name: '家庭' }]
];
