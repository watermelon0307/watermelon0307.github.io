// 生活與系統這一組補的句子：家人的量測（不混進自己的健康）、物件的種類與關係、靈感瓶、名片、備份與同步
export default [
  // 家人的量測：自己的還是記在健康；寵物有自己的工具；要去做的事、在問的事都不是紀錄
  ['幫爸爸記血壓 140/90', 'log_family_health', { who: '爸爸', type: 'bp', value: 140, value2: 90 }], ['媽媽體溫 37.8', 'log_family_health', { who: '媽媽', type: 'temp', value: 37.8 }], ['阿公血壓 150/95', 'log_family_health', { who: '阿公', type: 'bp' }], ['爸爸今天體重 72 公斤', 'log_family_health', { who: '爸爸', type: 'weight', value: 72 }], ['女兒體溫 38.5', 'log_family_health', { who: '女兒', type: 'temp', value: 38.5 }],
  ['我血壓 120/80', 'log_health', { type: 'bp', value: 120, value2: 80 }], ['我體溫 36.8', 'log_health', { type: 'temp', value: 36.8 }], ['幫咪咪記體重 4.2 公斤', 'add_pet_record', { pet: '咪咪' }], ['提醒爸爸量血壓', 'create_task'], ['明天帶媽媽去量血壓', 'create_task'],
  // 物件：開一個種類、看一個東西的關係、說兩個人是什麼關係
  ['新增一個叫香水的種類', 'create_object_type', { name: '香水' }], ['新增種類 餐廳', 'create_object_type', { name: '餐廳' }], ['查小安的所有關係', 'object_overview'], ['看小安的所有關係', 'object_overview'], ['阿哲是小安的導師', 'link_objects', { relation: '導師', back: '學生' }],
  // 靈感瓶：丟進去、搖一個、在紙條上附東西（「…照片」結尾不是要找照片）
  ['丟進靈感瓶：下雨天的咖啡店', 'drop_idea', { content: '下雨天的咖啡店' }], ['把貓咪日曆的點子丟進靈感瓶', 'drop_idea', { content: /貓咪日曆/ }], ['搖一個點子', 'draw_idea', { count: 1 }], ['把這個點子附上照片', 'add_to_idea', { kind: 'photo' }], ['幫剛剛的點子加一段錄音', 'add_to_idea', { kind: 'sound' }], ['這個點子的來源是 https://example.com/a', 'add_to_idea', { kind: 'source', source: 'https://example.com/a' }], ['找去年夏天的照片', 'find_photos'],
  // 名片：改資料、記下聯絡過
  ['小安的電話是 0912-345-678', 'update_contact', { name: '小安' }], ['小安喜歡喝手沖咖啡', 'update_contact', { name: '小安', likes: /手沖咖啡/ }], ['下次跟小安聊畢業旅行', 'update_contact', { name: '小安', next: /畢業旅行/ }], ['昨天跟小安吃飯', 'log_contact', { name: '小安', how: '見面' }],
  // 備份與同步
  ['幫我備份一下', 'backup_now'], ['現在備份', 'backup_now'], ['同步一下', 'sync_now'], ['跟手機同步', 'sync_now'], ['把筆記同步到 Obsidian', 'sync_obsidian']
];
