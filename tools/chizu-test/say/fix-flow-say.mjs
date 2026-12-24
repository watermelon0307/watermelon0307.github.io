// 排版與存版本（沒有打開的那一份可以接時，照實說做不到，不能變成待辦）、收食譜（量詞不是菜名）。
// 每一種說法連同「有同樣的字、但不是要做這件事」的一起放。這裡是在今日頁問的：沒有打開筆記、沒有打開作品。
export default [
  // 排版：說的是頁面上的字、段落、表格。沒有工具接時用意是 change，畫面會說做不到
  ['把標題置中', '?change'], ['把這段靠右對齊', '?change'], ['把第二段置中', '?change'], ['把標題加粗', '?change'], ['幫我把這行加上底線', '?change'], ['把全文兩端對齊', '?change'],
  // 一樣有「置中、靠右、調小、對齊」，但是自己要去做的事
  ['把書桌靠右', 'create_task'], ['把冷氣調小', 'create_task'], ['把花瓶置中', 'create_task'], ['把進度跟設計師對齊', 'create_task|null'],
  // 說的是字、段落的大小與間距，一樣是排版
  ['把字體大小調大', '?change'], ['把段落間距調大', '?change'], ['把行距調大', '?change'], ['把字的大小調大一點', '?change'], ['把頁面邊界調小', '?change'],
  // 一樣有「大小、間距、調大」，但不是頁面上的東西
  ['把音量大小調大', 'create_task|null'], ['把座位間距調大', 'create_task|null'], ['把株距調大', 'create_task|null'], ['把冷氣溫度調高', 'create_task|null'], ['把椅子間距拉開', 'create_task|null'],
  // 存一個版本：沒有打開的作品可以存時，用意是 do
  ['存一版', '?do'], ['存一個版本', '?do'], ['幫我存一版', '?do'], ['先存一版', '?do'], ['再存個新版本', '?do'],
  // 一樣有「存、留、一個、版」，但不是要存版本
  ['存一筆錢', 'create_task|null'], ['訂一個位子', 'create_task'], ['週五前存一版給老闆', 'create_task'], ['郵票留一版', 'create_task|null'],
  // 收食譜：有菜名才直接收；只說「加一道食譜」要回頭問菜名，不是收一道叫「一道」的
  ['收藏一道食譜：番茄炒蛋', 'add_recipe', { title: '番茄炒蛋' }], ['收藏滷肉飯的食譜', 'add_recipe', { title: '滷肉飯' }], ['新增番茄炒蛋食譜', 'add_recipe', { title: '番茄炒蛋' }], ['把滷肉飯的食譜存起來', 'add_recipe', { title: '滷肉飯' }], ['收藏藏紅花燉飯的食譜', 'add_recipe', { title: '藏紅花燉飯' }], ['記下紅燒肉的做法', 'add_recipe', { title: '紅燒肉' }],
  ['加一道食譜', 'add_recipe', { title: undefined }, 'title'], ['新增食譜', 'add_recipe', { title: undefined }, 'title'], ['把這道菜的食譜存起來', 'add_recipe', { title: undefined }, 'title'],
  // 數量不只「一」：兩道、三道、十道也是還沒說菜名
  ['加兩道食譜', 'add_recipe', { title: undefined }, 'title'], ['新增三道食譜', 'add_recipe', { title: undefined }, 'title'], ['加十道食譜', 'add_recipe', { title: undefined }, 'title'], ['加2道食譜', 'add_recipe', { title: undefined }, 'title'], ['加幾道食譜', 'add_recipe', { title: undefined }, 'title'], ['收藏一道菜的食譜', 'add_recipe', { title: undefined }, 'title'],
  // 「叫、叫做、名稱是」和菜名前面的數量不是菜名的一部分
  ['新增一道食譜叫番茄炒蛋', 'add_recipe', { title: '番茄炒蛋' }], ['加一道食譜，叫做紅燒肉', 'add_recipe', { title: '紅燒肉' }], ['新增食譜：名稱是咖哩飯', 'add_recipe', { title: '咖哩飯' }], ['新增一道叫番茄炒蛋的食譜', 'add_recipe', { title: '番茄炒蛋' }],
  ['收藏一道滷肉飯的食譜', 'add_recipe', { title: '滷肉飯' }], ['記一個蛋糕的做法', 'add_recipe', { title: '蛋糕' }], ['加一份牛排的做法', 'add_recipe', { title: '牛排' }], ['把兩份牛排的做法存起來', 'add_recipe', { title: '牛排' }],
  // 開頭剛好是「叫、道、三」的菜名要留著；「三個蛋」的三個是在說蛋
  ['收藏一道食譜：叫化雞', 'add_recipe', { title: '叫化雞' }], ['收藏道口燒雞的食譜', 'add_recipe', { title: '道口燒雞' }], ['收藏三杯雞的食譜', 'add_recipe', { title: '三杯雞' }], ['收藏三個蛋的蛋糕食譜', 'add_recipe', { title: '三個蛋的蛋糕' }], ['記下媽媽的紅燒肉做法', 'add_recipe', { title: '媽媽的紅燒肉' }],
  // 一樣有「食譜、做法、收藏、加、新增」，但不是要收一道菜
  ['新增一種物件叫食譜', 'create_object_type|create_object'], ['我收藏的食譜', '?find|null'], ['收藏的食譜', 'create_task|?find|null'], ['存過的食譜', 'create_task|?find|null'], ['新增食譜分類', 'create_task|null'], ['收藏食譜網站', 'create_task|null'], ['加入會員的做法', 'create_task|null'], ['加上蔥花的做法', 'create_task|null'], ['記得帶食譜', 'create_task'], ['有幾道食譜', '?ask|null'],
  // 有量詞、有「叫」、有「做法」，但不是在說一道菜
  ['加兩道菜', 'create_task|null'], ['叫一份牛排', 'create_task|null'], ['記一個人的做法', 'create_task|null'], ['記下老闆的做法', 'create_task|add_inbox|null'], ['記一下他們的作法', 'create_task|add_inbox|null'], ['把上次的做法記下來', 'create_task|add_inbox|null'], ['新增兩個食譜分類', 'create_task|null'], ['叫他收藏食譜', 'create_task|null']
];
