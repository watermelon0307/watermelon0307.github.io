/* 時光研究所共用核心（yw-timelab.js，window.YWTimeLab）
 * App 頁 os/TimeLab.html 和主畫面的「時光研究所」組件讀寫同一份資料（localStorage warmth.timelab.v1），
 * 所以在桌面按開始、進 App 看到的是同一個計時器。
 *
 * 計時只記時間戳（acc＝暫停前已經跑了幾毫秒、from＝這一段從什麼時候開始跑），不靠 setInterval 累加：
 * 關掉頁面、切到別的 App 也照算，回來時用 settle() 補結算。
 * 自動接下一段只在「剛好看著」的時候（結束後 90 秒內有頁面開著）；例外是使用者自己選的循環計時、分段計時、考試模擬，會照設定跑完。
 *
 * 十種計時模式（MODES）：快速／輕量／經典／深度／自訂（倒數）、正向計時、循環計時、分段計時、考試模擬、自由自習。
 * 獎勵（EXP、時光露珠、時光花園、每月活動、每日／每週挑戰）都在這裡。時光露珠是遊戲內的東西，不能換成現金或虹幣，
 * 專注和待辦拿到的露珠每天有上限（cfg.dewCap，可以調）；欄位沿用 me.gem（從「專注寶石」改名時沒改欄位，舊存檔不用轉）。
 * 休息、漏打卡、暫停都不會扣分，花不會枯萎，寵物不會離開，拿到的獎勵不會消失。
 * 2026-12：拿掉像素 RPG（改成手繪的時光花園）；改名「時光研究所」：六個分頁、手帳、挑戰、音境工作室。
 * 雲端存檔（yw-cloud-save.js）會把這個 key 一起帶走，不用另外接。
 * 另外寫一個很小的 warmth.timelab.guard（專注中是否要擋 WARMTH OS 裡的其他 App），os/bridge.js 每一頁都會看一眼。 */
(function () {
  'use strict';
  var KEY = 'warmth.timelab.v1', GKEY = 'warmth.timelab.guard';
  var MIN = 60000, DAY = 86400000;

  // 計時模式：[id, 名稱, 預設分鐘, 說明, 種類（cd 倒數／up 正計時／loop 循環／seg 分段／exam 考試）, 最少, 最多]
  var MODES = [
    ['quick', '快速專注', 5, '先開始再說，5～10 分鐘', 'cd', 5, 10],
    ['light', '輕量專注', 15, '背單字、整理資料，15～20 分鐘', 'cd', 15, 20],
    ['classic', '經典番茄', 25, '專注 25 分鐘、休息 5 分鐘', 'cd', 25, 25],
    ['deep', '深度專注', 45, '閱讀、創作，40～50 分鐘', 'cd', 40, 50],
    ['custom', '自訂時間', 30, '1～180 分鐘，自己決定', 'cd', 1, 180],
    ['up', '正向計時', 0, '從 00:00 往上數，按「完成」就記下來', 'up', 0, 0],
    ['loop', '循環計時', 25, '專注和休息自動接下去，跑完設定的輪數', 'loop', 5, 90],
    ['seg', '分段計時', 0, '每一段的長度和內容分開設定', 'seg', 0, 0],
    ['exam', '考試模擬', 0, '照考試科目的時間跑一遍', 'exam', 0, 0],
    ['study', '自由自習', 0, '不設結束時間，久了提醒你起來動一動', 'up', 0, 0]
  ];
  // 考試模擬範本：[id, 名稱, [[科目, 分鐘, 1＝休息]]]（時間是參考值，以當次考試公告為準）
  var EXAMS = [
    ['jlpt-n1', 'JLPT N1', [['言語知識（文字・語彙・文法）・読解', 110], ['休息', 20, 1], ['聴解', 55]]],
    ['jlpt-n2', 'JLPT N2', [['言語知識（文字・語彙・文法）・読解', 105], ['休息', 20, 1], ['聴解', 50]]],
    ['jlpt-n3', 'JLPT N3', [['言語知識（文字・語彙）', 30], ['休息', 5, 1], ['言語知識（文法）・読解', 70], ['休息', 20, 1], ['聴解', 40]]],
    ['jlpt-n4', 'JLPT N4', [['言語知識（文字・語彙）', 25], ['休息', 5, 1], ['言語知識（文法）・読解', 55], ['休息', 20, 1], ['聴解', 35]]],
    ['jlpt-n5', 'JLPT N5', [['言語知識（文字・語彙）', 20], ['休息', 5, 1], ['言語知識（文法）・読解', 40], ['休息', 20, 1], ['聴解', 30]]],
    ['topik-1', 'TOPIK I', [['듣기 聽力', 40], ['읽기 閱讀', 60]]],
    ['topik-2', 'TOPIK II', [['듣기 聽力', 60], ['쓰기 寫作', 50], ['休息', 30, 1], ['읽기 閱讀', 70]]],
    ['toeic', '多益 TOEIC', [['Listening 聽力', 45], ['Reading 閱讀', 75]]],
    ['ielts', '雅思 IELTS', [['Listening 聽力', 30], ['Reading 閱讀', 60], ['Writing 寫作', 60]]],
    ['custom', '自訂考試', null]
  ];
  // 分段計時的範本：[名稱, [[這一段做什麼, 分鐘, 1＝休息]]]
  var SEGS = [['讀書三段式', [['閱讀', 20], ['休息', 5, 1], ['做筆記', 15], ['休息', 5, 1], ['複習', 10]]],
    ['語言學習', [['背單字', 15], ['休息', 3, 1], ['文法', 20], ['休息', 5, 1], ['聽力', 15]]],
    ['創作衝刺', [['構思', 10], ['草稿', 30], ['休息', 5, 1], ['修改', 20]]]];
  // [id, 名稱, 顏色]
  var CATS = [['study', '學習', '#7FA37A'], ['lang', '語言', '#E39AAC'], ['read', '閱讀', '#9C8BD6'], ['art', '創作', '#E3A35F'],
    ['write', '寫作', '#6FA6CF'], ['dev', '開發', '#5E8C9E'], ['life', '生活', '#D98D74'], ['hobby', '興趣', '#B58ACB']];
  // [id, 研究方向, 對應的現實任務, 加成分類]
  var JOBS = [['scholar', '星夜學者', '閱讀、複習、考試', ['study', 'read']], ['lingo', '語言魔法師', '背單字、外語學習', ['lang']],
    ['artist', '幻想畫師', '繪畫、立繪設計', ['art']], ['engineer', '機械工程師', '程式設計、開發', ['dev']],
    ['writer', '夢境作家', '寫作、劇本創作', ['write']], ['gardener', '森林園丁', '生活整理、植物照顧', ['life']],
    ['traveler', '時光旅人', '綜合任務，每種都有一點加成', []], ['alchemist', '星辰鍊金師', '自訂技能與興趣', ['hobby']]];
  var TIERS = ['見習', '初階', '熟練', '資深', '精英', '大師', '傳說', '神話', '星辰', '永恆'];
  // 每月活動（不戰鬥，沒有怪物）：[生物, 主題, 主色, 故事, [五個可選的主題任務], 限定主獎, 主獎種類, 主獎 id, 稱號, 貼紙, 寵物飾品, 進度的說法]
  var MONTHS = [
    ['沉睡的冰雪精靈', '新年目標與學習計畫', '#8FBEE0', '初雪蓋住了庭院，冰雪精靈在冰晶裡睡得好沉。每一段專注都是一點溫度，慢慢融化她的夢。',
      ['寫下今年想完成的三件小事', '整理一個抽屜或資料夾', '複習一個學過的單元', '早上九點前完成一次專注', '幫自己泡一杯熱飲'], '冰晶沙漏', 'face', 'ice', '初雪的旅人', '雪花', '雪花髮夾', '冰雪融化進度'],
    ['巧克力白兔女王', '知識與語言學習', '#B4826A', '白兔女王的巧克力茶室打烊好久了，可可的香氣也淡了。用專注慢慢熬煮，把茶室重新點亮。',
      ['背一組新的單字', '讀完一篇外語短文', '寫一張感謝的小卡', '準備一份甜點犒賞自己', '跟朋友分享今天學到的一件事'], '巧克力茶室', 'scene', 'choco', '可可品鑑師', '巧克力', '巧克力蝴蝶結', '茶室重開進度'],
    ['沉睡的花園魔女', '生活習慣與創作', '#94BE86', '傳說玻璃溫室裡的花朵已經沉睡了很久。收集時光露珠，讓花園重新綻放。',
      ['完成一次日文學習', '閱讀喜歡的書籍', '整理自己的房間', '完成一幅插畫', '記錄今天的心情'], '薔薇溫室', 'scene', 'rosehouse', '花園的喚醒者', '薔薇', '薔薇花冠', '花園復甦進度'],
    ['櫻花守護者', '時間管理與專注', '#EFA3B8', '櫻花守護者的懷錶停在花開的那一刻。陪她把時間一格一格轉回來，櫻花就會再落一次。',
      ['排好下週的讀書計畫', '完成一次 45 分鐘的深度專注', '把手機放遠一點專注一次', '散步十分鐘看看花', '整理今天的待辦清單'], '櫻花懷錶', 'face', 'sakurawatch', '花見的守時人', '櫻花', '櫻花髮飾', '懷錶修復進度'],
    ['森林小鹿', '閱讀', '#C49A68', '森林小鹿在找一本遺失的故事書。每讀一頁，小徑上就會多開一朵花。',
      ['讀一章喜歡的書', '寫下一段讀後感', '去一趟圖書館或書店', '推薦一本書給朋友', '睡前讀十分鐘'], '森林花園', 'scene', 'forestg', '林間讀書人', '小鹿', '小鹿角', '故事書尋回進度'],
    ['星空管理員', '考試複習', '#8790D2', '星空圖書館的書一本本散落在夜空裡。完成複習，就能把星星放回書架。',
      ['做一份模擬試題', '整理一頁錯題筆記', '用考試模擬跑一次', '把不會的地方問清楚', '早點睡，讓大腦整理記憶'], '星辰書架', 'decor', 'starshelf', '星空的館員', '星星', '星星帽', '星空整理進度'],
    ['深海水母精靈', '興趣探索', '#76C2D4', '深海的水母精靈想看看海面上的世界。帶她探索一件新的興趣，水母就會發出光。',
      ['嘗試一個沒做過的興趣', '看一部紀錄片', '學一首新的歌', '做一件手作小物', '列一張想去的地方清單'], '水母玻璃鐘', 'face', 'jellybell', '深海探索家', '水母', '水母髮夾', '海面探索進度'],
    ['夏夜煙火精靈', '技能學習', '#EE957A', '夏夜祭典快開始了，煙火精靈還缺最後幾朵火花。每練熟一項技能，就多一朵煙火。',
      ['學一個新技能的入門', '完成一個小作品', '練習一項技能 30 分鐘', '把作品分享出去', '幫明天的自己準備好工具'], '夏日祭典', 'scene', 'matsuri', '祭典的點火人', '煙火', '夏日團扇', '煙火準備進度'],
    ['魔法學院院長', '開學計畫', '#A487CE', '新學期的魔法學院正在招生，院長想看看你的開學計畫。把計畫寫好，魔法書房的門就會打開。',
      ['寫下這學期的目標', '整理書桌和文具', '排好一週固定的讀書時間', '完成第一份作業或報告', '試一個新的學習方法'], '魔法書房', 'scene', 'magic', '學院新生', '魔法杖', '魔法帽', '學院開學進度'],
    ['午夜黑貓魔女', '創意挑戰', '#6C5A80', '萬聖夜前，黑貓魔女的魔藥還差一點靈感。完成一個創意挑戰，坩堝就會冒出星光。',
      ['畫一張塗鴉', '寫一篇短短的故事', '換一個方式整理筆記', '幫房間做一點小布置', '拍一張有氛圍的照片'], '哥德房間', 'scene', 'gothroom', '午夜的魔女學徒', '黑貓', '貓耳髮箍', '魔法練習進度'],
    ['紅茶精靈', '專注管理', '#D4845A', '楓葉落下的午後，紅茶精靈在等一壺剛好的茶。照顧好專注的節奏，茶就會泡得剛剛好。',
      ['連續三天都有專注', '每段專注後好好休息', '早上排好今天的三件事', '少滑一次手機', '泡一壺茶，專注一次'], '楓葉茶具', 'decor', 'mapletea', '午後的茶會主人', '楓葉', '楓葉圍巾', '茶會準備進度'],
    ['聖誕雪兔', '年度回顧', '#E39AA6', '雪夜的玻璃屋裡，聖誕雪兔在整理一整年的禮物。回顧這一年，每個回憶都是一份禮物。',
      ['寫下今年最開心的三件事', '看看這一年的專注紀錄', '給明年的自己寫一封信', '送一份小禮物給重要的人', '整理一年的照片'], '聖誕玻璃屋', 'scene', 'xmas', '雪夜的回憶收藏家', '雪兔', '聖誕帽', '回憶收集進度']
  ];
  // 每月活動的六個里程碑（進度滿 600，每個月說法不同，例如三月是「花園復甦進度」）：[進度, 獎勵種類, 露珠]
  var MILE = [[100, 'stk'], [200, 'dew', 30], [300, 'ttl'], [400, 'acc'], [500, 'dew', 50], [600, 'main']];
  var MON_MAX = 600;
  // 每日挑戰（每天從這裡挑三個）：[id, 名稱, 露珠]；判斷寫在 dailyOk()
  var DAILY = [['f25', '今天專注滿 25 分鐘', 5], ['f2', '完成 2 顆番茄', 5], ['t2', '完成 2 個待辦', 5], ['h1', '打卡 1 個習慣', 3], ['n1', '寫一則專注記錄', 3],
    ['md', '記錄今天的心情', 3], ['am', '中午 12 點前專注一次', 5], ['snd', '開著音境專注 15 分鐘', 3], ['lng', '語言類專注 15 分鐘', 5], ['f60', '今天專注滿 60 分鐘', 8]];
  // 每週挑戰：[id, 名稱, 露珠]（主挑戰 w5 是 50 滴）
  var WEEKLY = [['w5', '這週有 5 天專注', 50], ['w300', '這週累計專注 300 分鐘', 20], ['wt10', '這週完成 10 個待辦', 20]];
  // 時光露珠：專注 5→2、15→5、25→10，之後每 5 分鐘多 2 滴；待辦 5；每日目標 15；每週挑戰 50；每月活動 150
  var DEWS = { task: 5, goal: 15, week: 50, month: 150 };
  function dewFor(min) { min = Math.floor(+min || 0); return min < 5 ? 0 : min < 15 ? 2 : min < 25 ? 5 : 10 + Math.floor((min - 25) * 0.4); }

  // 專注場景：[id, 名稱, 時光露珠, 需要等級, 專屬環境音配方, 限定（第幾月的活動；0＝一般）]
  var SCENES = [['rain', '雨夜書房', 0, 1, { rain: 60, page: 25, clock: 20 }, 0], ['cafe', '草莓奶油咖啡廳', 0, 1, { cafe: 55, keys: 20 }, 0],
    ['class', '放學後的教室', 60, 2, { clock: 35, birds: 25, page: 20 }, 0], ['jelly', '深海水母館', 90, 3, { waves: 50, bubbles: 30 }, 0],
    ['goth', '黑粉薔薇房間', 120, 5, { fire: 40, rain: 35, cat: 20 }, 0], ['neon', '新霓市公寓', 120, 5, { cityrain: 45, keys: 35, thunder: 20 }, 0],
    ['rabbit', '白兔森林小屋', 160, 8, { wind: 45, birds: 45, fire: 20 }, 0], ['star', '星空魔法圖書館', 220, 12, { magiclib: 45, page: 30, clock: 25 }, 0],
    ['washitsu', '京都和風茶室', 150, 6, { bamboo: 40, teapour: 25, windchime: 20 }, 0], ['snowcabin', '北歐雪夜木屋', 170, 7, { snowwind: 40, fire: 45, clock: 15 }, 0],
    ['seaglass', '海邊玻璃別墅', 190, 9, { waves: 55, gulls: 15, wind: 20 }, 0], ['konbini', '午夜便利商店', 140, 6, { konbini: 45, cityrain: 30 }, 0],
    ['perfumery', '魔女香水工坊', 210, 11, { cauldron: 35, fire: 25, crystal: 20 }, 0], ['sakuragarden', '春日櫻花庭院', 180, 8, { birds: 40, stream: 30, wind: 20 }, 0],
    ['custom', '自訂專注房間', 80, 4, { rain: 40, page: 20 }, 0],
    ['choco', '巧克力茶室', -1, 1, { cafe: 40, teapour: 30, fire: 20 }, 2], ['rosehouse', '薔薇溫室', -1, 1, { rainglass: 45, birds: 25 }, 3],
    ['forestg', '森林花園', -1, 1, { stream: 40, birds: 40, leaves: 25 }, 5], ['matsuri', '夏日祭典', -1, 1, { cicada: 30, festival: 40 }, 8],
    ['magic', '魔法書房', -1, 1, { magiclib: 50, fire: 25 }, 9], ['gothroom', '哥德房間', -1, 1, { candle: 40, rain: 40 }, 10], ['xmas', '聖誕玻璃屋', -1, 1, { fire: 45, sleigh: 25, snowwind: 25 }, 12]];
  // 寵物：11 種動物 × 5 種毛色＝55 隻（手繪 Q 版，畫法在 os/timelab-art.js 的 pet()）。第四欄：[第一隻的價格, 等級]（沒寫就照舊公式）
  var SPECIES = [['cat', '貓咪', [['cream', '奶油貓'], ['calico', '三花貓'], ['black', '午夜黑貓'], ['gray', '灰藍貓'], ['ginger', '橘貓']]],
    ['bunny', '兔兔', [['white', '奶油白兔'], ['milk', '奶茶兔'], ['gray', '灰兔'], ['dutch', '黑白兔'], ['sakura', '櫻花兔']]],
    ['puppy', '小狗', [['shiba', '柴犬'], ['samoyed', '薩摩耶'], ['choco', '巧克力狗'], ['beagle', '米格魯'], ['poodle', '杏色貴賓']]],
    ['hamster', '倉鼠', [['gold', '金倉鼠'], ['pearl', '珍珠倉鼠'], ['gray', '灰倉鼠'], ['pudding', '布丁倉鼠'], ['choco', '可可倉鼠']]],
    ['chick', '小雞', [['yellow', '小黃雞'], ['white', '小白雞'], ['brown', '栗子雞'], ['pink', '草莓雞'], ['mint', '薄荷雞']]],
    ['fox', '狐狸', [['red', '赤狐'], ['snow', '雪原小狐狸'], ['silver', '銀狐'], ['fennec', '耳廓狐'], ['star', '星光狐']]],
    ['owl', '貓頭鷹', [['brown', '褐林鴞'], ['snowy', '雪鴞'], ['barn', '倉鴞'], ['gray', '灰林鴞'], ['night', '藍夜鴞']]],
    ['hedgehog', '刺蝟', [['chestnut', '栗子刺蝟'], ['cream', '奶油刺蝟'], ['choco', '巧克力刺蝟'], ['white', '白刺蝟'], ['berry', '莓果刺蝟']]],
    ['jelly', '水母', [['berry', '草莓水母'], ['soda', '汽水水母'], ['moon', '月光水母'], ['lilac', '薰衣草水母'], ['star', '星砂水母']], [40, 3]],
    ['bear', '小熊', [['mint', '薄荷小熊'], ['honey', '蜂蜜小熊'], ['choco', '可可小熊'], ['milk', '牛奶小熊'], ['sakura', '櫻花小熊']], [60, 5]],
    ['dragon', '小龍', [['star', '星空小龍'], ['mint', '薄荷小龍'], ['peach', '蜜桃小龍'], ['snow', '雪白小龍'], ['ember', '燭火小龍']], [120, 10]]];
  var PETS = [];   // [id, 名稱, 時光露珠, 需要等級, 種類]
  SPECIES.forEach(function (sp, i) { sp[2].forEach(function (c, j) { var b = sp[3]; PETS.push([sp[0] + '-' + c[0], c[1], b ? b[0] + j * 15 : i || j ? 20 + i * 12 + j * 15 : 0, b ? b[1] + j : 1 + i * 2 + j, sp[0]]); }); });
  // 寵物飾品：[id, 名稱, 時光露珠, 需要等級, 限定月份]（每月活動的飾品是 acc-1～acc-12）
  var ACCS = [['a-bow', '蝴蝶結', 0, 1, 0], ['a-flower', '小花', 15, 2, 0], ['a-scarf', '毛線圍巾', 25, 3, 0], ['a-glasses', '圓眼鏡', 25, 4, 0], ['a-beret', '貝雷帽', 35, 5, 0],
    ['a-straw', '小草帽', 35, 6, 0], ['a-crown', '花冠', 45, 8, 0], ['a-star', '星星髮夾', 30, 5, 0]];
  MONTHS.forEach(function (m, i) { ACCS.push(['acc-' + (i + 1), m[10], -1, 1, i + 1]); });
  // 手帳貼紙：[id, 名稱, 限定月份]（每月活動的貼紙是 stk-1～stk-12）
  var STICKERS = [['heart', '愛心', 0], ['star', '星星', 0], ['flower', '小花', 0], ['cat', '貓咪', 0], ['cup', '熱可可', 0], ['book', '書本', 0], ['moon', '月亮', 0], ['cloud', '雲朵', 0],
    ['leaf', '葉子', 0], ['ribbon', '緞帶', 0], ['note', '音符', 0], ['sun', '太陽', 0]];
  MONTHS.forEach(function (m, i) { STICKERS.push(['stk-' + (i + 1), m[9], i + 1]); });
  // 花卉：20 種花 × 4 種顏色＝80 種。越後面的花越晚解鎖；第三、四種顏色比較稀有，長得比較久
  var FLW = [['daisy', '雛菊', [['white', '白雛菊'], ['pink', '粉紅雛菊'], ['yellow', '鵝黃雛菊'], ['blue', '水藍雛菊']]],
    ['sakura', '櫻花', [['pink', '染井吉野'], ['white', '白櫻'], ['peach', '河津櫻'], ['red', '八重紅櫻']]],
    ['tulip', '鬱金香', [['red', '紅鬱金香'], ['yellow', '黃鬱金香'], ['pink', '粉鬱金香'], ['violet', '夜皇后鬱金香']]],
    ['forget', '勿忘我', [['blue', '勿忘我'], ['pink', '粉色勿忘我'], ['white', '白色勿忘我'], ['lilac', '薰紫勿忘我']]],
    ['mint', '薄荷', [['mint', '薄荷'], ['white', '白花薄荷'], ['lilac', '紫花薄荷'], ['blue', '冰藍薄荷']]],
    ['lily', '鈴蘭', [['white', '鈴蘭'], ['pink', '粉鈴蘭'], ['cream', '奶油鈴蘭'], ['blue', '月光鈴蘭']]],
    ['lavender', '薰衣草', [['lilac', '薰衣草'], ['violet', '深紫薰衣草'], ['pink', '粉薰衣草'], ['white', '白薰衣草']]],
    ['sun', '向日葵', [['yellow', '向日葵'], ['cream', '檸檬向日葵'], ['wine', '酒紅向日葵'], ['peach', '蜜桃向日葵']]],
    ['bell', '桔梗', [['violet', '紫桔梗'], ['white', '白桔梗'], ['pink', '粉桔梗'], ['blue', '藍桔梗']]],
    ['lilium', '百合', [['white', '卡薩布蘭卡'], ['pink', '粉色香水百合'], ['peach', '香檳百合'], ['wine', '酒紅百合']]],
    ['camellia', '山茶花', [['red', '紅山茶'], ['pink', '粉山茶'], ['white', '白山茶'], ['coral', '珊瑚山茶']]],
    ['cosmos', '波斯菊', [['pink', '粉波斯菊'], ['white', '白波斯菊'], ['coral', '珊瑚波斯菊'], ['wine', '巧克力波斯菊']]],
    ['hydra', '繡球花', [['blue', '藍繡球'], ['pink', '粉繡球'], ['lilac', '紫繡球'], ['white', '白繡球']]],
    ['jasmine', '茉莉', [['white', '茉莉'], ['cream', '奶油茉莉'], ['yellow', '黃素馨'], ['pink', '粉茉莉']]],
    ['dandelion', '蒲公英', [['yellow', '蒲公英'], ['white', '蒲公英絨球'], ['peach', '橘色蒲公英'], ['lilac', '夢幻蒲公英']]],
    ['carnation', '康乃馨', [['pink', '粉康乃馨'], ['red', '紅康乃馨'], ['white', '白康乃馨'], ['peach', '蜜桃康乃馨']]],
    ['iris', '鳶尾', [['violet', '紫鳶尾'], ['blue', '藍鳶尾'], ['yellow', '黃菖蒲'], ['white', '白鳶尾']]],
    ['dahlia', '大理花', [['coral', '珊瑚大理花'], ['pink', '粉大理花'], ['red', '緋紅大理花'], ['cream', '奶油大理花']]],
    ['gardenia', '梔子花', [['white', '梔子花'], ['cream', '奶油梔子'], ['pink', '粉梔子'], ['mint', '薄荷梔子']]],
    ['rose', '薔薇', [['red', '紅薔薇'], ['pink', '粉薔薇'], ['white', '白薔薇'], ['navy', '星夜藍薔薇']]]];
  var FLOWERS = [];   // [id, 名稱, 花種, 顏色, 稀有度 0 常見／1 稀有／2 夢幻, 長成要的專注分鐘, 種子價格（時光露珠）, 需要等級]
  FLW.forEach(function (f, t) { f[2].forEach(function (c, j) { FLOWERS.push([f[0] + '-' + c[0], c[1], f[0], c[0], j < 2 ? 0 : j - 1, [25, 40, 60, 90][j], 5 + t + [0, 0, 5, 15][j], 1 + Math.floor(t * 2.4) + [0, 0, 2, 4][j]]); }); });
  var RARITY = ['常見', '稀有', '夢幻'];
  // 植物六個階段（第六個「成熟」才能收成）
  var STAGES = ['種子', '發芽', '幼苗', '花苞', '綻放', '成熟'];
  // 手繪家具：[id, 名稱, 時光露珠, 需要等級, 位置（desk 桌上／wall 牆上）, 限定月份]
  var DECOR = [['mug', '熱可可馬克杯', 0, 1, 'desk', 0], ['books', '書堆', 15, 1, 'desk', 0], ['succulent', '多肉盆栽', 20, 2, 'desk', 0], ['lamp', '小檯燈', 25, 2, 'desk', 0],
    ['vase', '花瓶', 30, 3, 'desk', 0], ['cake', '草莓蛋糕', 25, 3, 'desk', 0], ['candle', '香氛蠟燭', 30, 4, 'desk', 0], ['teapot', '花茶壺', 35, 5, 'desk', 0],
    ['clock', '小座鐘', 35, 6, 'desk', 0], ['fishbowl', '金魚缸', 45, 8, 'desk', 0], ['globe', '地球儀', 45, 9, 'desk', 0], ['radio', '木頭收音機', 55, 11, 'desk', 0],
    ['garland', '星星燈串', 0, 1, 'wall', 0], ['frame', '小幅水彩畫', 25, 2, 'wall', 0], ['wreath', '乾燥花圈', 30, 4, 'wall', 0], ['calendar', '手繪月曆', 30, 5, 'wall', 0],
    ['bow', '蝴蝶結吊飾', 35, 6, 'wall', 0], ['moon', '月亮夜燈', 40, 7, 'wall', 0], ['wclock', '木質掛鐘', 45, 9, 'wall', 0], ['ivy', '吊掛綠蘿', 40, 10, 'wall', 0],
    ['starshelf', '星辰書架', -1, 1, 'wall', 6], ['mapletea', '楓葉茶具', -1, 1, 'desk', 11]];
  // 番茄鐘造型：[id, 名稱, 時光露珠, 需要等級, 限定月份]（畫法與動畫在 os/timelab-art.js 的 face()）
  // （2026-12 以前的 id：jelly、cake、moon 和場景／家具撞名，改成 jellyglobe、shortcake、starmoon，norm() 會幫舊存檔換過去）
  var FACES = [['flower', '花朵時鐘', 0, 1, 0], ['shortcake', '草莓蛋糕', 0, 1, 0], ['hourglass', '玻璃沙漏', 0, 1, 0], ['ring', '經典圓環', 0, 1, 0],
    ['soda', '薄荷汽水', 30, 2, 0], ['starmoon', '星月時鐘', 40, 3, 0], ['cat', '貓咪時鐘', 50, 4, 0], ['bunny', '白兔懷錶', 60, 5, 0],
    ['jellyglobe', '水母玻璃球', 80, 6, 0], ['perfume', '魔法香水瓶', 90, 8, 0], ['heart', '哥德愛心鐘', 100, 9, 0], ['ribbon', '黑色蝴蝶結', 100, 10, 0], ['crystal', '水晶球', 120, 12, 0], ['vinyl', '黑膠唱片鐘', 140, 15, 0],
    ['ice', '冰晶沙漏', -1, 1, 1], ['sakurawatch', '櫻花懷錶', -1, 1, 4], ['jellybell', '水母玻璃鐘', -1, 1, 7]];
  var STARTER = { rain: 1, cafe: 1, 'cat-cream': 1, flower: 1, shortcake: 1, hourglass: 1, ring: 1, mug: 1, garland: 1, 'a-bow': 1 };
  // 徽章：[id, 名稱, 說明]
  var BADGES = [['first', '第一顆番茄', '完成第一次專注'], ['s10', '十顆番茄', '完成 10 次專注'], ['s100', '番茄農場主', '完成 100 次專注'],
    ['deep', '心流潛水員', '一次專注 45 分鐘以上'], ['early', '晨光研究員', '早上 8 點前完成專注'], ['night', '星夜守望者', '晚上 11 點後完成專注'],
    ['streak7', '七日連續', '連續 7 天都有專注（休息日不會中斷）'], ['streak30', '三十日連續', '連續 30 天都有專注'], ['goal10', '說到做到', '有 10 天達成每日專注目標'],
    ['task50', '任務達人', '完成 50 個待辦'], ['h10', '十小時', '累計專注 10 小時'], ['h100', '百小時', '累計專注 100 小時'],
    ['mixer', '調音師', '存一組自己的音效配方'], ['f1', '第一朵花', '在時光花園收成第一朵花'], ['f10', '小小花圃', '收集 10 種花'],
    ['f40', '花之研究員', '收集 40 種花'], ['f80', '時光花園主人', '收集全部 80 種花'], ['p5', '動物朋友', '和 5 隻寵物成為朋友'],
    ['p20', '毛茸茸樂園', '和 20 隻寵物成為朋友'], ['p40', '動物園長', '和 40 隻寵物成為朋友'], ['d5', '布置達人', '擁有 5 件家具'],
    ['d20', '夢想小屋', '擁有全部 20 件一般家具'], ['face6', '造型收藏家', '擁有 6 種番茄鐘造型'], ['face13', '時間的形狀', '擁有全部一般番茄鐘造型'],
    ['sc8', '旅行者', '解鎖 8 個專注場景'], ['boss', '月之約定', '完成一次每月活動'], ['m3', '季節之友', '完成 3 個月的活動'],
    ['m12', '一年四季', '完成 12 個月的活動'], ['lv10', '小有所成', '升到 Lv.10'], ['lv30', '時光研究家', '升到 Lv.30'], ['lv50', '時光大師', '升到 Lv.50'],
    ['exam1', '模擬考生', '跑完一次考試模擬'], ['seg1', '分段達人', '跑完一次分段計時'], ['note10', '專注日記', '寫下 10 則專注記錄'], ['pet3', '最好的朋友', '和一隻寵物的親密度到 5 顆心'], ['rest1', '好好休息', '安排一天休息日']];

  var listeners = [];
  function now() { return Date.now(); }
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function dayKey(d) { d = d instanceof Date ? d : new Date(d == null ? now() : d); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function monKey(d) { d = d instanceof Date ? d : new Date(d == null ? now() : d); return d.getFullYear() + '-' + p2(d.getMonth() + 1); }
  // 週一開始的那一天當這週的代號
  function weekKey(d) { d = new Date(d instanceof Date ? d.getTime() : d == null ? now() : d); var w = (d.getDay() + 6) % 7; d.setDate(d.getDate() - w); return dayKey(d); }
  function addDays(k, n) { var p = k.split('-'), d = new Date(+p[0], +p[1] - 1, +p[2]); d.setDate(d.getDate() + n); return dayKey(d); }
  function keyTime(k) { var p = String(k).split('-'); return new Date(+p[0], +p[1] - 1, +p[2] || 1).getTime(); }
  function uid() { return Math.random().toString(36).slice(2, 8) + now().toString(36).slice(-4); }
  function find(L, id) { for (var i = 0; i < L.length; i++) if (L[i][0] === id) return L[i]; return null; }
  function clamp(v, a, b) { v = +v; if (!isFinite(v)) v = a; return Math.max(a, Math.min(b, v)); }
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function obj(v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
  function arr(v) { return Array.isArray(v) ? v : []; }
  function cleanSegs(L, def) {
    var out = arr(L).filter(function (x) { return Array.isArray(x) && x[0] != null; }).slice(0, 12).map(function (x) { return [String(x[0]).slice(0, 24) || '這一段', clamp(Math.round(x[1]), 1, 240), x[2] ? 1 : 0]; });
    while (out.length && out[0][2]) out.shift();   // 第一段一定是專注
    return out.length ? out : def.map(function (x) { return x.slice(); });
  }

  function blank() {
    var t = now();
    var task = function (n, cat, min, rep) { return { id: uid(), t: n, cat: cat, min: min, rep: rep, pri: 1, sub: [], done: {}, doneAt: 0, at: t, arch: false, due: '' }; };
    var hab = function (n, cyc) { return { id: uid(), n: n, m: {}, rest: {}, cyc: cyc || 'daily', n7: 3, days: [] }; };
    return {
      v: 1, fv: 2, born: t,
      me: { name: '研究員', job: 'scholar', exp: 0, gem: 0, badges: {}, tasks: 0, pet: 'cat-cream', scene: 'rain', owned: Object.assign({}, STARTER),
        garden: { plots: [], col: {} }, decor: { wall: 'garland', d1: 'mug', d2: '' }, pets: {}, title: '', room: { wall: '#EADFCB', desk: '#A47A55', win: 'rain', img: 0 } },
      cfg: { mode: 'classic', dur: {}, segs: cleanSegs(null, SEGS[0][1]), exam: 'jlpt-n2', examC: [['科目一', 60, 0], ['休息', 10, 1], ['科目二', 60, 0]], cycles: 4, studyRemind: 50,
        sb: 5, lb: 15, every: 4, auto: true, autoFocus: false, goal: 50, cat: 'study',
        guard: 'light', gopt: { leave: true, imm: false, hold: false, list: 'none' }, glist: { black: ['Main', 'Moments', 'Forum', 'World', 'Music'], white: ['Academy', 'Notes', 'Diary', 'Read'] },
        sup: 'cat', supLines: ['', ''], supVoice: false, supAnim: 'pop',
        theme: 'forest', accent: '', bg: 'theme', bgc: '#F3EEE4', tabsOff: {}, fmods: ['scene', 'timer', 'quick', 'today', 'tasks', 'mix'], fmodsOff: {},
        face: 'flower', fopt: { bg: 'soft', font: 'theme', size: 'm', mat: 'none', anim: 'petal', start: 'ripple', hands: true },
        sfx: true, chime: true, vib: true, notify: false, stamp: 'stamp',
        comp: 'cat', cmode: 'quiet', cfreq: 'mid', cvoice: 'low', csnd: true, csync: true,
        wake: false, lowpow: false, dewCap: 150, noteAsk: true },
      t: null,
      tasks: [task('背日文單字', 'lang', 15, 'daily'), task('JLPT 閱讀練習', 'study', 25, 'daily'), task('完成角色立繪草稿', 'art', 25, 'once'),
        task('開發餘溫新功能', 'dev', 25, 'once'), task('寫一篇日記', 'write', 0, 'daily'), task('補充水分', 'life', 0, 'daily'), task('準備休息', 'life', 0, 'daily')],
      habits: [hab('背單字'), hab('閱讀'), hab('整理桌面', 'week'), hab('休息放鬆')],
      log: [], days: {}, goals: {}, wq: {}, dq: {}, tdone: {}, dew: { k: '', n: 0 },
      mon: {}, monDone: {}, rest: {},
      mood: {}, events: [], exams: [], plans: [], sched: [], stickers: [], pages: [],
      mix: { tr: {}, pan: {}, opt: {}, master: 80, rev: 'room', wet: 30, bal: true, sp3d: false, stop: { k: 'off', min: 30 }, presets: [], fav: [], mine: [], cat: 'fav' },
      grace: 0, seen: 0
    };
  }

  // 舊花種（2026-12 改成「時光研究所」時換掉的）：罌粟花 → 百合、牽牛花 → 薄荷，同一個位置的顏色對過去
  var OLDFLW = { poppy: ['lilium', ['red', 'coral', 'white', 'yellow'], ['white', 'pink', 'peach', 'wine']], morning: ['mint', ['blue', 'violet', 'pink', 'white'], ['mint', 'white', 'lilac', 'blue']] };
  function newFlower(id) {
    var a = String(id || '').split('-'), o = OLDFLW[a[0]]; if (!o) return id;
    var j = o[1].indexOf(a[1]); return o[0] + '-' + o[2][j < 0 ? 0 : j];
  }
  function norm(s) {
    var b = blank();
    if (!s || typeof s !== 'object' || s.v !== 1) return b;
    var c0 = obj(s.cfg), pix = !obj(s.me).garden;
    ['me', 'cfg', 'mix'].forEach(function (k) { s[k] = Object.assign({}, b[k], obj(s[k])); });
    var c = s.cfg;
    // 舊存檔（像素版）：像素風格 → 雨夜書房主題；像素印章 → 櫻花；像素寵物 → 手繪寵物
    if (!c0.theme && c0.style === 'pixel') c.theme = 'rainy';
    delete c.style;
    if (c.stamp === 'pixel') c.stamp = 'sakura';
    if (c.cmode === 'sync') c.cmode = 'cheer';
    // 舊的計時模式（時光番茄鐘）：微型 → 快速、長時間 → 自訂 60、自由計時 → 正計時或自訂
    c.dur = obj(c.dur);
    if (c.mode === 'micro') c.mode = 'quick';
    if (c.mode === 'long') { c.mode = 'custom'; c.dur.custom = 60; }
    if (c.mode === 'free') { if (c0.freeUp === false) { c.mode = 'custom'; c.dur.custom = clamp(c0.free || 30, 1, 180); } else c.mode = 'up'; }
    if (!find(MODES, c.mode)) c.mode = 'classic';
    delete c.free; delete c.freeUp; delete c.bossMode;
    c.segs = cleanSegs(c.segs, SEGS[0][1]); c.examC = cleanSegs(c.examC, b.cfg.examC);
    c.cycles = clamp(Math.round(c.cycles || 4), 1, 12); c.dewCap = clamp(c.dewCap == null ? 150 : c.dewCap, 0, 1000); c.studyRemind = clamp(c.studyRemind == null ? 50 : c.studyRemind, 0, 180);
    c.sb = clamp(c.sb || 5, 1, 30); c.lb = clamp(c.lb || 15, 5, 60); c.every = clamp(c.every || 4, 2, 8); c.goal = clamp(c.goal || 50, 10, 600);
    if (!find(EXAMS, c.exam)) c.exam = 'jlpt-n2';
    if (c.guard === 'exam') { c.guard = 'custom'; c.gopt = { leave: true, imm: true, hold: true, list: 'none' }; }
    if (['free', 'light', 'black', 'white', 'deep', 'custom'].indexOf(c.guard) < 0) c.guard = 'light';
    c.gopt = Object.assign({}, b.cfg.gopt, obj(c.gopt)); c.glist = Object.assign({}, b.cfg.glist, obj(c.glist));
    ['black', 'white'].forEach(function (k) { c.glist[k] = arr(c.glist[k]).filter(function (x) { return typeof x === 'string'; }).slice(0, 40); });
    c.supLines = arr(c.supLines).slice(0, 2); while (c.supLines.length < 2) c.supLines.push('');
    c.fopt = Object.assign({}, b.cfg.fopt, obj(c.fopt)); c.tabsOff = obj(c.tabsOff); c.fmodsOff = obj(c.fmodsOff);
    c.fmods = arr(c.fmods).filter(function (x) { return b.cfg.fmods.indexOf(x) >= 0; });
    b.cfg.fmods.forEach(function (x) { if (c.fmods.indexOf(x) < 0) c.fmods.push(x); });
    var me = s.me, OLDPET = { cat: 'cat-cream', bunny: 'bunny-white', owl: 'owl-brown', fox: 'fox-red', slime: 'hamster-pudding', dragon: 'hedgehog-chestnut' };
    me.badges = obj(me.badges); me.owned = Object.assign({}, STARTER, obj(me.owned)); me.pets = obj(me.pets);
    // 像素版的寵物 id（cat、bunny…）只有「從來沒被手繪版打開過」的存檔要轉：cat、bunny 現在是番茄鐘造型的 id，不能每次都刪
    if (pix) Object.keys(OLDPET).forEach(function (k) { if (me.owned[k]) { delete me.owned[k]; me.owned[OLDPET[k]] = 1; } });
    if (OLDPET[me.pet]) me.pet = OLDPET[me.pet];
    // 改名「時光研究所」以前的存檔：撞名的造型 id 換掉（有的話兩邊都留著，不收回）
    if (!s.fv) { [['jelly', 'jellyglobe'], ['cake', 'shortcake'], ['moon', 'starmoon']].forEach(function (x) { if (me.owned[x[0]]) me.owned[x[1]] = 1; if (c.face === x[0]) c.face = x[1]; }); s.fv = 2; }
    if (!find(PETS, me.pet)) me.pet = 'cat-cream';
    if (me.name === '冒險者') me.name = '研究員';
    var g = obj(me.garden);
    me.garden = { plots: arr(g.plots).filter(function (p) { return p && typeof p === 'object'; }).slice(0, 12), col: obj(g.col) };
    me.garden.plots.forEach(function (p) { if (p.f) p.f = newFlower(p.f); });
    Object.keys(me.garden.col).forEach(function (k) { var nk = newFlower(k); if (nk !== k) { me.garden.col[nk] = (me.garden.col[nk] || 0) + me.garden.col[k]; delete me.garden.col[k]; } });
    me.decor = Object.assign({ wall: '', d1: '', d2: '' }, obj(me.decor));
    me.room = Object.assign({}, b.me.room, obj(me.room));
    if (!find(FACES, c.face) || !me.owned[c.face]) c.face = 'flower';
    if (!find(SCENES, me.scene) || !me.owned[me.scene]) me.scene = 'rain';
    ['tasks', 'habits', 'log', 'events', 'exams', 'plans', 'sched', 'stickers', 'pages'].forEach(function (k) { if (!Array.isArray(s[k])) s[k] = []; });
    ['days', 'goals', 'wq', 'dq', 'tdone', 'mon', 'monDone', 'rest', 'mood'].forEach(function (k) { s[k] = obj(s[k]); });
    s.tasks.forEach(function (x) { if (x.due == null) x.due = ''; x.sub = arr(x.sub); x.done = obj(x.done); });
    s.habits.forEach(function (h) { h.m = obj(h.m); h.rest = obj(h.rest); if (!h.cyc) h.cyc = 'daily'; if (!h.n7) h.n7 = 3; h.days = arr(h.days); });
    // 舊的每週挑戰、每月挑戰（打怪版）
    if (s.weeks && typeof s.weeks === 'object') { Object.keys(s.weeks).forEach(function (k) { s.wq[k] = Object.assign({ w5: 1 }, obj(s.wq[k])); }); }
    delete s.weeks;
    if (s.bossWon && typeof s.bossWon === 'object') { Object.keys(s.bossWon).forEach(function (k) { s.monDone[k] = s.monDone[k] || String(s.bossWon[k]); }); }
    delete s.bossWon; delete s.boss;
    if (!s.dew || typeof s.dew !== 'object') s.dew = { k: '', n: 0 };
    var m = s.mix;
    if (!Array.isArray(m.presets)) m.presets = [];
    m.tr = obj(m.tr); m.pan = obj(m.pan); m.opt = obj(m.opt); m.fav = arr(m.fav); m.mine = arr(m.mine); m.stop = Object.assign({ k: 'off', min: 30 }, obj(m.stop));
    if (s.t && typeof s.t === 'object') {
      var t = s.t;
      if (t.mode === 'micro') t.mode = 'quick'; if (t.mode === 'long') t.mode = 'custom'; if (t.mode === 'free') t.mode = t.up ? 'up' : 'custom';
      if (!find(MODES, t.mode)) t.mode = 'classic';
      if (t.segs) { t.segs = Array.isArray(t.segs) && t.segs.length ? cleanSegs(t.segs, [['專注', 25, 0]]) : null; if (t.segs && !(t.si >= 0 && t.si < t.segs.length)) t.si = 0; }
      if (!isFinite(+t.dur) || (+t.dur <= 0 && !t.up)) s.t = null;
    } else s.t = null;
    return s;
  }
  var lastG = null;
  function load() { var s = null; try { s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { s = null; } return norm(s); }
  function save(s) {
    if (s.log.length > 1500) s.log = s.log.slice(-1500);
    var okk = true;
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { okk = false; }
    // 給 os/bridge.js 看的專注限制摘要（很小，每一頁打開都會讀）
    try { var g = JSON.stringify(guardSum(s)); if (g !== lastG) { localStorage.setItem(GKEY, g); lastG = g; } } catch (e) { /* 略過 */ }
    return okk;
  }
  // 專注中、而且選了黑名單／白名單，才在別的 App 擋一下
  function guardList(s) { var g = s.cfg.guard; return g === 'black' || g === 'white' ? g : g === 'custom' && (s.cfg.gopt.list === 'black' || s.cfg.gopt.list === 'white') ? s.cfg.gopt.list : ''; }
  function guardSum(s) {
    var t = s.t, L = guardList(s), on = !!(L && t && running(t) && t.ph === 'focus');
    if (!on) return { on: 0 };
    return { on: 1, mode: L, apps: s.cfg.glist[L] || [], end: t.up ? 0 : t.from + (t.dur - (t.acc || 0)), sup: s.cfg.sup, lines: s.cfg.supLines, grace: s.grace || 0, voice: !!s.cfg.supVoice };
  }

  // ---------- 等級 ----------
  function need(lv) { return Math.round((50 + 37.5 * lv) / 10) * 10; }
  function level(exp) {
    var lv = 1, left = Math.max(0, Math.floor(+exp || 0));
    while (lv < 100 && left >= need(lv)) { left -= need(lv); lv++; }
    return { lv: lv, cur: lv >= 100 ? need(99) : left, need: lv >= 100 ? need(99) : need(lv), tier: TIERS[Math.min(9, Math.floor((lv - 1) / 10))], max: lv >= 100 };
  }
  function title(s) { var j = find(JOBS, s.me.job) || JOBS[0], L = level(s.me.exp); return { lv: L.lv, name: j[1], tier: L.tier, text: 'Lv.' + L.lv + ' ' + j[1] }; }

  // ---------- 計時 ----------
  function modeOf(id) { return find(MODES, id) || MODES[2]; }
  function examOf(s) { var e = find(EXAMS, s.cfg.exam) || EXAMS[1]; return { id: e[0], n: e[1], segs: e[2] ? e[2].map(function (x) { return [x[0], x[1], x[2] ? 1 : 0]; }) : cleanSegs(s.cfg.examC, [['科目一', 60, 0]]) }; }
  function segsFor(s, mode) { var k = modeOf(mode)[4]; return k === 'exam' ? examOf(s).segs : k === 'seg' ? cleanSegs(s.cfg.segs, SEGS[0][1]) : null; }
  function modeMin(s, mode) {
    var M = modeOf(mode || s.cfg.mode);
    if (M[4] === 'up') return 0;
    if (M[4] === 'seg' || M[4] === 'exam') return segsFor(s, M[0])[0][1];
    var d = s.cfg.dur && s.cfg.dur[M[0]];
    return clamp(d || M[2], M[5] || 1, M[6] || 180);
  }
  function phaseMin(s, ph, mode) {
    if (ph === 'short') return s.cfg.sb;
    if (ph === 'long') return s.cfg.lb;
    return modeMin(s, mode || s.cfg.mode);
  }
  function elapsed(t, at) { if (!t) return 0; return (t.acc || 0) + (t.from ? Math.max(0, (at || now()) - t.from) : 0); }
  function remain(t, at) { if (!t) return 0; return t.up ? 0 : Math.max(0, t.dur - elapsed(t, at)); }
  function running(t) { return !!(t && t.from); }
  function base(s) { var o = s.t; return { task: o ? o.task : '', cat: o ? o.cat : s.cfg.cat, cyc: o ? o.cyc || 0 : 0, last: o ? o.last : null, lp: o ? o.lp || 0 : 0 }; }
  function fresh(s, ph, mode) {
    mode = mode || s.cfg.mode;
    var M = modeOf(mode), up = ph === 'focus' && M[4] === 'up', b = base(s);
    var t = { ph: ph, mode: mode, up: up, dur: up ? 0 : phaseMin(s, ph, mode) * MIN, acc: 0, from: 0, s: 0, task: b.task, cat: b.cat, cyc: b.cyc, away: 0, awayMs: 0, last: b.last, ext: 0, lp: b.lp, segs: null, si: 0, sn: '', ex: '', snd: 0 };
    if (ph === 'focus' && (M[4] === 'seg' || M[4] === 'exam')) {
      t.segs = segsFor(s, mode); t.si = 0; t.sn = t.segs[0][0]; t.dur = t.segs[0][1] * MIN;
      if (M[4] === 'exam') t.ex = examOf(s).n;
    }
    return t;
  }
  // 分段計時／考試模擬：跳到第 i 段
  function segAt(t, i) {
    var x = t.segs[i];
    return { ph: x[2] ? 'short' : 'focus', mode: t.mode, up: false, dur: x[1] * MIN, acc: 0, from: 0, s: 0, task: t.task, cat: t.cat, cyc: t.cyc || 0, away: 0, awayMs: 0, last: t.last, ext: 0, lp: 0, segs: t.segs, si: i, sn: x[0], ex: t.ex || '', snd: t.snd || 0 };
  }

  function jobMatch(s, cat) { var j = find(JOBS, s.me.job); if (!j) return 1; if (j[0] === 'traveler') return 1.1; return j[3].indexOf(cat) >= 0 ? 1.2 : 1; }
  // 專注、待辦拿到的露珠有每日上限；目標、挑戰、活動的獎勵不算在上限裡
  function capDew(s, n, at) {
    var k = dayKey(at); if (!s.dew || s.dew.k !== k) s.dew = { k: k, n: 0 };
    if (n <= 0) { s.dew.n = Math.max(0, s.dew.n + n); return n; }
    var cap = +s.cfg.dewCap || 0, g = cap > 0 ? Math.min(n, Math.max(0, cap - s.dew.n)) : n;
    s.dew.n += g; return g;
  }
  function dewLeft(s, at) { var cap = +s.cfg.dewCap || 0; if (cap <= 0) return Infinity; var d = s.dew && s.dew.k === dayKey(at) ? s.dew.n : 0; return Math.max(0, cap - d); }
  function gain(s, exp, gem, ev, why, capped) {
    exp = Math.round(exp); gem = Math.round(gem);
    var want = gem; if (capped) gem = capDew(s, gem);
    var before = level(s.me.exp).lv;
    s.me.exp = Math.max(0, s.me.exp + exp); s.me.gem = Math.max(0, s.me.gem + gem);
    var after = level(s.me.exp).lv;
    if (ev && (exp || gem || want)) ev.push({ k: 'gain', exp: exp, gem: gem, why: why, cap: capped && want > 0 && gem < want });
    if (after > before) {
      var seeds = FLOWERS.filter(function (f) { return f[7] > before && f[7] <= after; }).length;
      if (ev) ev.push({ k: 'lv', lv: after, seeds: seeds });
      if (after >= 10) badge(s, 'lv10', ev); if (after >= 30) badge(s, 'lv30', ev); if (after >= 50) badge(s, 'lv50', ev);
      garden(s);
    }
  }
  function badge(s, id, ev) { if (s.me.badges[id]) return; s.me.badges[id] = now(); var b = find(BADGES, id); if (ev && b) ev.push({ k: 'badge', id: id, n: b[1] }); }
  // 連續天數：休息日不算一天、也不會中斷
  function streak(s, k) {
    var n = 0, guard = 0; k = k || dayKey();
    if (!(s.days[k] && s.days[k].m) && !s.rest[k]) k = addDays(k, -1);
    while (guard++ < 4000 && ((s.days[k] && s.days[k].m > 0) || s.rest[k])) { if (s.days[k] && s.days[k].m > 0) n++; k = addDays(k, -1); }
    return n;
  }
  function totalMin(s) { var t = 0; for (var k in s.days) t += s.days[k].m || 0; return t; }
  function sessions(s) { var t = 0; for (var k in s.days) t += s.days[k].n || 0; return t; }

  // 記一筆專注；min 用實際跑了幾分鐘（可以有小數，存一位）。回傳那一筆紀錄（不到 1 分鐘回 null）
  function record(s, t, endAt, ok, ev, early) {
    var ms = t.up ? elapsed(t, endAt) : Math.min(t.dur, elapsed(t, endAt)), min = Math.round(ms / MIN * 10) / 10;
    if (min < 1) return null;
    var cat = t.cat || s.cfg.cat, task = t.task ? s.tasks.filter(function (x) { return x.id === t.task; })[0] : null;
    if (task) cat = task.cat;
    var k = dayKey(endAt), d = s.days[k] || (s.days[k] = { m: 0, n: 0, c: {} });
    d.m = Math.round((d.m + min) * 10) / 10; d.n++; d.c[cat] = Math.round(((d.c[cat] || 0) + min) * 10) / 10;
    var e = { id: uid(), s: endAt - ms, e: endAt, m: min, mode: t.mode, cat: cat, task: task ? task.t : (t.tlabel || ''), ok: !!ok, away: t.away || 0, sn: t.sn || '', ex: t.ex || '', snd: t.snd ? 1 : 0, early: early ? 1 : 0, note: '', fl: '' };
    s.log.push(e);
    var fm = Math.floor(min);
    gain(s, fm * jobMatch(s, cat), dewFor(fm), ev, '專注 ' + fm + ' 分鐘', true);
    monAdd(s, fm, ev, endAt);
    grow(s, fm, ev);
    var pet = s.me.pets[s.me.pet] || (s.me.pets[s.me.pet] = {}); pet.love = Math.round(((pet.love || 0) + fm / 50) * 100) / 100;
    if ((pet.love || 0) >= 5) badge(s, 'pet3', ev);
    // 徽章
    var h = new Date(endAt).getHours(), n = sessions(s), tm = totalMin(s);
    badge(s, 'first', ev); if (n >= 10) badge(s, 's10', ev); if (n >= 100) badge(s, 's100', ev);
    if (min >= 45) badge(s, 'deep', ev); if (h < 8 && h >= 4) badge(s, 'early', ev); if (h >= 23 || h < 4) badge(s, 'night', ev);
    var sk = streak(s, k); if (sk >= 7) badge(s, 'streak7', ev); if (sk >= 30) badge(s, 'streak30', ev); if (tm >= 600) badge(s, 'h10', ev); if (tm >= 6000) badge(s, 'h100', ev);
    // 每日目標（一天只給一次）
    if (d.m >= s.cfg.goal && !s.goals[k]) { s.goals[k] = 1; gain(s, 30, DEWS.goal, ev, '達成今天的專注目標'); if (ev) ev.push({ k: 'goal' }); if (Object.keys(s.goals).length >= 10) badge(s, 'goal10', ev); }
    return e;
  }
  function finishInfo(s, t, endAt, rec, extra) {
    var info = { ph: t.ph, at: endAt, min: rec ? Math.floor(rec.m) : Math.round(t.dur / MIN), id: rec ? rec.id : '', sn: t.sn || '', ex: t.ex || '' };
    return Object.assign(info, extra || {});
  }
  // 專注段結束之後接什麼：休息（每 every 輪一次長休息）
  function afterFocus(s, t, at, auto) {
    var cyc = (t.cyc || 0) + 1, loop = t.mode === 'loop', lp = loop ? (t.lp || 0) + 1 : 0;
    s.t = fresh(s, cyc % Math.max(1, s.cfg.every) === 0 ? 'long' : 'short', t.mode); s.t.cyc = cyc; s.t.lp = lp; s.t.task = t.task; s.t.cat = t.cat;
    if (auto || loop) { s.t.from = at; s.t.s = at; }
  }
  function afterBreak(s, t, at, auto) {
    var loopOn = t.mode === 'loop' && (t.lp || 0) < s.cfg.cycles;
    s.t = fresh(s, 'focus', t.mode); s.t.cyc = t.ph === 'long' ? 0 : t.cyc || 0; s.t.lp = loopOn ? t.lp || 0 : 0; s.t.task = t.task; s.t.cat = t.cat;
    if (auto || loopOn) { s.t.from = at; s.t.s = at; }
  }
  // 分段：這一段結束，跳下一段（分段計時、考試模擬會自己接下去，休息段也是）
  function afterSeg(s, t, at, ev, skipped) {
    var ni = (t.si || 0) + 1;
    if (ni < t.segs.length) { s.t = segAt(t, ni); s.t.from = at; s.t.s = at; return false; }
    var mode = t.mode; s.t = fresh(s, 'focus', mode); s.t.task = t.task; s.t.cat = t.cat; s.t.cyc = t.cyc || 0;
    if (!skipped) badge(s, modeOf(mode)[4] === 'exam' ? 'exam1' : 'seg1', ev);
    return true;
  }

  // 把已經到點的段落結算掉（可能一次結算好幾段：例如開著頁面，休息自動接專注）
  function settle(s, at, ev) {
    at = at || now(); var guard = 0;
    while (s.t && !s.t.up && s.t.from && elapsed(s.t, at) >= s.t.dur && guard++ < 16) {
      var t = s.t, endAt = t.from + (t.dur - (t.acc || 0)), min = Math.round(t.dur / MIN);
      var watching = at - endAt < 90000, exp0 = s.me.exp, gem0 = s.me.gem, rec = null, all = false;
      if (t.ph === 'focus') rec = record(s, t, endAt, true, ev);
      if (t.segs) all = afterSeg(s, t, endAt, ev);
      else if (t.ph === 'focus') afterFocus(s, t, endAt, s.cfg.auto && watching);
      else afterBreak(s, t, endAt, s.cfg.auto && s.cfg.autoFocus && watching);
      var info = finishInfo(s, t, endAt, rec, { exp: s.me.exp - exp0, gem: s.me.gem - gem0, all: all });
      s.t.last = info;
      if (ev) ev.push({ k: 'done', ph: t.ph, min: min, next: s.t.ph, auto: !!s.t.from, late: !watching, id: rec ? rec.id : '', sn: t.sn || '', ex: t.ex || '', seg: !!t.segs, all: all, loopEnd: t.mode === 'loop' && t.ph !== 'focus' && !s.t.from });
    }
    return s;
  }

  // ---------- 任務 ----------
  function occKey(task, at) { return task.rep === 'weekly' ? weekKey(at) : dayKey(at); }
  function taskDone(task, at) { return task.rep === 'once' ? !!task.doneAt : !!(task.done && task.done[occKey(task, at)]); }
  function todayTasks(s, at) {
    var k = dayKey(at);
    return s.tasks.filter(function (x) { return !x.arch && (x.rep !== 'once' || !x.doneAt || dayKey(x.doneAt) === k); });
  }
  function toggleTask(s, id, ev) {
    var x = s.tasks.filter(function (y) { return y.id === id; })[0]; if (!x) return;
    var at = now(), on = !taskDone(x, at), k = dayKey(at), ok2 = occKey(x, at), g0 = s.me.gem, back = 0;
    // 取消完成時，只收回當初真的給的露珠（到了每日上限那次給 0，就收回 0）
    if (!on) { var v = x.rep === 'once' ? x.dg : x.done && x.done[ok2]; back = x.rep === 'once' ? (v == null ? 0 : +v || 0) : (+v > 1 ? +v - 1 : 0); }
    gain(s, on ? 10 : -10, on ? DEWS.task : -back, ev, on ? '完成待辦「' + x.t + '」' : '', true);
    var given = on ? s.me.gem - g0 : 0;
    if (x.rep === 'once') { x.doneAt = on ? at : 0; x.dg = given; } else { x.done = x.done || {}; if (on) x.done[ok2] = 1 + given; else delete x.done[ok2]; trimDone(x); }
    s.me.tasks = Math.max(0, (s.me.tasks || 0) + (on ? 1 : -1));
    s.tdone[k] = Math.max(0, (s.tdone[k] || 0) + (on ? 1 : -1));
    monAdd(s, on ? 10 : -10, ev, at);
    if (on) { if (s.me.tasks >= 50) badge(s, 'task50', ev); if (ev) ev.push({ k: 'task', t: x.t }); }
  }
  function trimDone(x) { var ks = Object.keys(x.done).sort(); while (ks.length > 120) delete x.done[ks.shift()]; }
  // 習慣這一天要不要打卡：每天／一週幾次（任一天都可以）／指定星期幾
  function habitDue(h, k) { if (h.cyc === 'days') { var w = (new Date(keyTime(k)).getDay() + 6) % 7 + 1; return arr(h.days).indexOf(w) >= 0; } return true; }
  function habitWeek(h, wk) { var n = 0; for (var i = 0; i < 7; i++) if (h.m[addDays(wk, i)]) n++; return n; }

  // ---------- 每月活動、每日／每週挑戰 ----------
  function monthOf(at) { return MONTHS[new Date(at || now()).getMonth()]; }
  function monState(s, at) { var k = monKey(at); return s.mon[k] || (s.mon[k] = { p: 0, opt: {}, got: {}, n: 0 }); }
  function monAdd(s, pts, ev, at) {
    if (!pts) return;
    var M = monState(s, at), mi = new Date(at || now()).getMonth(), before = M.p;
    M.p = Math.max(0, Math.min(MON_MAX, M.p + pts));
    if (pts > 0) MILE.forEach(function (x, i) { if (before < x[0] && M.p >= x[0] && !M.got[i]) grantMile(s, M, mi, i, ev, at); });
  }
  function grantMile(s, M, mi, i, ev, at) {
    var x = MILE[i], Mo = MONTHS[mi], o = s.me.owned, n = mi + 1, what = '';
    M.got[i] = now();
    if (x[1] === 'stk') { o['stk-' + n] = 1; what = '限定貼紙「' + Mo[9] + '」'; }
    if (x[1] === 'dew') { gain(s, 0, x[2], ev, '每月活動里程碑'); what = x[2] + ' 滴時光露珠'; }
    if (x[1] === 'ttl') { o['ttl-' + n] = 1; what = '稱號「' + Mo[8] + '」'; }
    if (x[1] === 'acc') { o['acc-' + n] = 1; what = '寵物飾品「' + Mo[10] + '」'; }
    if (x[1] === 'main') {
      o[Mo[7]] = 1; what = '限定收藏「' + Mo[5] + '」';
      var mk = monKey(at); s.monDone[mk] = Mo[0];
      gain(s, 500, DEWS.month, ev, '完成「' + Mo[0] + '」的每月活動');
      badge(s, 'boss', ev); var nw = Object.keys(s.monDone).length; if (nw >= 3) badge(s, 'm3', ev); if (nw >= 12) badge(s, 'm12', ev);
      if (ev) ev.push({ k: 'boss', n: Mo[0], r: Mo[5] });
      colCheck(s, ev);
    }
    if (ev) ev.push({ k: 'mile', i: i, what: what, p: x[0] });
  }
  function dailyPicks(k) { var h = hash('tl' + k), L = DAILY.map(function (x, i) { return [x, (hash(k + x[0]) ^ h) >>> 0]; }); L.sort(function (a, b) { return a[1] - b[1]; }); return L.slice(0, 3).map(function (x) { return x[0]; }); }
  function dayLog(s, k) { var a = keyTime(k), b = a + DAY; return s.log.filter(function (x) { return x.e >= a && x.e < b; }); }
  function dailyOk(s, id, k) {
    var d = s.days[k] || { m: 0, n: 0, c: {} }, L;
    switch (id) {
      case 'f25': return d.m >= 25;
      case 'f60': return d.m >= 60;
      case 'f2': return d.n >= 2;
      case 't2': return (s.tdone[k] || 0) >= 2;
      case 'h1': return s.habits.some(function (h) { return h.m[k]; });
      case 'n1': return dayLog(s, k).some(function (x) { return x.note; });
      case 'md': return !!s.mood[k];
      case 'am': return dayLog(s, k).some(function (x) { return new Date(x.e).getHours() < 12; });
      case 'snd': L = dayLog(s, k).filter(function (x) { return x.snd; }); return L.reduce(function (a, x) { return a + x.m; }, 0) >= 15;
      case 'lng': return ((d.c || {}).lang || 0) >= 15;
      default: return false;
    }
  }
  function weeklyVal(s, id, wk) {
    var v = 0, i, k;
    for (i = 0; i < 7; i++) {
      k = addDays(wk, i); var d = s.days[k];
      if (id === 'w5' && d && d.m > 0) v++;
      if (id === 'w300' && d) v += d.m || 0;
      if (id === 'wt10') v += s.tdone[k] || 0;
    }
    return v;
  }
  function weeklyGoal(id) { return id === 'w5' ? 5 : id === 'w300' ? 300 : 10; }
  // 挑戰：完成就自動領（每天三個每日挑戰、每週三個每週挑戰）
  function chal(s, ev, at) {
    at = at || now(); var k = dayKey(at), wk = weekKey(at), dq = s.dq[k] || (s.dq[k] = {}), wq = s.wq[wk] || (s.wq[wk] = {}), M = null;
    dailyPicks(k).forEach(function (x) {
      if (dq[x[0]] || !dailyOk(s, x[0], k)) return;
      dq[x[0]] = now(); gain(s, 10, x[2], ev, '每日挑戰：' + x[1]); M = monState(s, at); M.n++; monAdd(s, 20, ev, at);
      if (ev) ev.push({ k: 'chal', t: x[1], d: 1 });
    });
    WEEKLY.forEach(function (x) {
      if (wq[x[0]] || weeklyVal(s, x[0], wk) < weeklyGoal(x[0])) return;
      wq[x[0]] = now(); gain(s, x[0] === 'w5' ? 100 : 40, x[2], ev, '每週挑戰：' + x[1]); M = monState(s, at); M.n++; monAdd(s, 30, ev, at);
      if (ev) ev.push({ k: 'chal', t: x[1], w: 1 });
    });
    // 舊的 dq 只留最近 60 天
    var ks = Object.keys(s.dq).sort(); while (ks.length > 60) delete s.dq[ks.shift()];
  }

  // ---------- 時光花園 ----------
  // 地塊：Lv.1 有 3 塊，每 5 級多 1 塊，最多 12 塊。種下去之後，每一次專注的分鐘都會讓所有的花一起長（像澆水）
  function plotsFor(lv) { return Math.min(12, 3 + Math.floor(lv / 5)); }
  function garden(s) { var g = s.me.garden, n = plotsFor(level(s.me.exp).lv); while (g.plots.length < n) g.plots.push({ f: '', at: 0, m: 0 }); return g; }
  // 0 種子、1 發芽、2 幼苗、3 花苞、4 綻放、5 成熟（成熟才能收成）
  function stage(p) { if (!p || !p.f) return -1; var F = find(FLOWERS, p.f); if (!F) return -1; var r = p.m / F[5]; return r >= 1 ? 5 : r >= 0.8 ? 4 : r >= 0.5 ? 3 : r >= 0.25 ? 2 : r > 0 ? 1 : 0; }
  function grow(s, min, ev) {
    garden(s).plots.forEach(function (p) {
      var F = p.f && find(FLOWERS, p.f); if (!F || p.m >= F[5]) return;
      p.m = Math.round((p.m + min) * 10) / 10;
      if (p.m >= F[5] && ev) ev.push({ k: 'bloom', f: F[0], n: F[1] });
    });
  }
  function owns(s, id) { return !!s.me.owned[id]; }
  function colCheck(s, ev) {
    var o = s.me.owned, cnt = function (L) { return L.filter(function (x) { return o[x[0]]; }).length; }, reg = function (L) { return L.filter(function (x) { return !(x[2] < 0); }); }, nf = Object.keys(s.me.garden.col).length;
    if (nf >= 1) badge(s, 'f1', ev); if (nf >= 10) badge(s, 'f10', ev); if (nf >= 40) badge(s, 'f40', ev); if (nf >= 80) badge(s, 'f80', ev);
    var np = cnt(PETS); if (np >= 5) badge(s, 'p5', ev); if (np >= 20) badge(s, 'p20', ev); if (np >= 40) badge(s, 'p40', ev);
    var nd = cnt(DECOR); if (nd >= 5) badge(s, 'd5', ev); if (cnt(reg(DECOR)) >= reg(DECOR).length) badge(s, 'd20', ev);
    var nc = cnt(FACES); if (nc >= 6) badge(s, 'face6', ev); if (cnt(reg(FACES)) >= reg(FACES).length) badge(s, 'face13', ev);
    if (cnt(SCENES) >= 8) badge(s, 'sc8', ev);
  }
  function err(ev, m) { if (ev) ev.push({ k: 'err', m: m }); }
  function plant(s, i, fid, ev) {
    var g = garden(s), p = g.plots[i], F = find(FLOWERS, fid), lv = level(s.me.exp).lv;
    if (!p) return err(ev, '這塊地還沒開墾');
    if (p.f) return err(ev, '這塊地已經種了花');
    if (!F) return;
    if (lv < F[7]) return err(ev, '要 Lv.' + F[7] + ' 才能種「' + F[1] + '」');
    if (s.me.gem < F[6]) return err(ev, '時光露珠還差 ' + (F[6] - s.me.gem) + ' 滴');
    s.me.gem -= F[6]; g.plots[i] = { f: F[0], at: now(), m: 0 };
    if (ev) ev.push({ k: 'plant', f: F[0], n: F[1] });
  }
  function harvest(s, i, ev) {
    var g = garden(s), p = g.plots[i]; if (stage(p) !== 5) return;
    var F = find(FLOWERS, p.f), first = !g.col[F[0]];
    g.col[F[0]] = (g.col[F[0]] || 0) + 1; g.plots[i] = { f: '', at: 0, m: 0 };
    if (ev) ev.push({ k: 'harvest', f: F[0], n: F[1], first: first });
    colCheck(s, ev);
  }
  var SHOP = { pet: PETS, decor: DECOR, face: FACES, scene: SCENES, acc: ACCS };
  function buy(s, kind, id, ev) {
    var L = SHOP[kind], x = L && find(L, id), lv = level(s.me.exp).lv; if (!x) return;
    if (!owns(s, id)) {
      if (x[2] < 0) return err(ev, '這是每月活動的限定收藏，完成那個月的活動就會得到');
      if (lv < x[3]) return err(ev, '要 Lv.' + x[3] + ' 才能解鎖');
      if (s.me.gem < x[2]) return err(ev, '時光露珠還差 ' + (x[2] - s.me.gem) + ' 滴，再專注一下吧');
      s.me.gem -= x[2]; s.me.owned[id] = 1;
      if (ev) ev.push({ k: 'unlock', kind: kind, id: id, n: x[1] });
      colCheck(s, ev);
    }
    if (kind === 'acc') { var P = s.me.pets[s.me.pet] || (s.me.pets[s.me.pet] = {}); P.acc = P.acc === id ? '' : id; return; }
    if (kind === 'pet') s.me.pet = id; else if (kind === 'scene') s.me.scene = id; else if (kind === 'face') s.cfg.face = id;
    else if (kind === 'decor') { var D = s.me.decor; if (x[4] === 'wall') D.wall = D.wall === id ? '' : id; else if (D.d1 === id) D.d1 = ''; else if (D.d2 === id) D.d2 = ''; else if (!D.d1) D.d1 = id; else if (!D.d2) D.d2 = id; else { D.d1 = D.d2; D.d2 = id; } }
  }
  // 摸摸寵物：每天前 5 次加一點親密度
  function petLove(s, ev) {
    var p = s.me.pets[s.me.pet] || (s.me.pets[s.me.pet] = {}), k = dayKey();
    if (p.pk !== k) { p.pk = k; p.pn = 0; }
    if (p.pn >= 5) return false;
    p.pn++; p.love = Math.round(((p.love || 0) + 0.1) * 100) / 100;
    if (p.love >= 5) badge(s, 'pet3', ev);
    return true;
  }

  // ---------- 動作（頁面和組件都走這裡） ----------
  function act(name, arg) {
    var s = load(), ev = [], at = now();
    settle(s, at, ev);
    var t = s.t;
    switch (name) {
      case 'start': {   // arg: {mode, min（倒數模式的分鐘）, task, cat, label}
        arg = arg || {};
        if (running(t) && (t.ph === 'focus' || !arg.mode)) break;   // 休息中直接選一個模式開始：結束休息、開始專注
        if (t && (t.acc || 0) > 0 && !arg.mode) { t.from = at; break; }   // 暫停中：繼續
        if (arg.mode && find(MODES, arg.mode)) s.cfg.mode = arg.mode;
        var K0 = modeOf(s.cfg.mode); if (arg.min && (K0[4] === 'cd' || K0[4] === 'loop')) s.cfg.dur[K0[0]] = clamp(arg.min, K0[5], K0[6]);
        var mode = arg.mode || (t && t.ph === 'focus' ? t.mode : null) || s.cfg.mode;
        var ph = arg.mode || !t ? 'focus' : t.ph;
        if (t && t.segs && !arg.mode && (t.si || 0) > 0) { s.t = segAt(t, t.si); }   // 分段計時：從停下來的那一段開始
        else { s.t = fresh(s, ph, mode); if (t) { s.t.cyc = t.cyc || 0; s.t.last = t.last; s.t.lp = t.lp || 0; } if (arg.mode === 'loop') { s.t.cyc = 0; s.t.lp = 0; } }   // 重新開始循環：從第一輪算
        if (arg.task !== undefined) s.t.task = arg.task; if (arg.cat) s.t.cat = arg.cat;
        s.t.tlabel = arg.label ? String(arg.label).slice(0, 40) : '';
        s.t.from = at; s.t.s = at;
        break;
      }
      case 'pause': if (running(t)) { t.acc = elapsed(t, at); t.from = 0; } break;
      case 'resume': if (t && !running(t)) t.from = at; break;
      case 'toggle': return act(running(t) ? 'pause' : 'start', arg);
      case 'extend': {  // 延長：這一段多 arg 分鐘（預設 5），一段最多 240 分鐘
        if (!t || t.up) break;
        var add = clamp(arg || 5, 1, 60) * MIN; if (t.dur + add > 240 * MIN) { err(ev, '一段最長 240 分鐘'); break; }
        t.dur += add; t.ext = (t.ext || 0) + Math.round(add / MIN);
        if (t.segs && t.segs[t.si]) { t.segs = t.segs.map(function (x) { return x.slice(); }); t.segs[t.si][1] = Math.round(t.dur / MIN); }
        ev.push({ k: 'extend', min: Math.round(add / MIN) });
        break;
      }
      case 'finish': {  // 提前完成：專注照「完成」記，直接進下一段（正計時就是按完成）
        if (!t || t.ph !== 'focus' || !(running(t) || t.acc > 0)) break;
        var exp0 = s.me.exp, gem0 = s.me.gem, rec = record(s, t, at, true, ev, !t.up), all = false;
        if (t.segs) all = afterSeg(s, t, at, ev);
        else if (t.up) { s.t = fresh(s, 'focus', t.mode); s.t.task = t.task; s.t.cat = t.cat; s.t.cyc = t.cyc || 0; }
        else afterFocus(s, t, at, s.cfg.auto);
        s.t.last = finishInfo(s, t, at, rec, { exp: s.me.exp - exp0, gem: s.me.gem - gem0, all: all, early: !t.up });
        ev.push({ k: 'done', ph: 'focus', min: rec ? Math.floor(rec.m) : 0, next: s.t.ph, auto: !!s.t.from, early: !t.up, up: !!t.up, id: rec ? rec.id : '', sn: t.sn || '', ex: t.ex || '', seg: !!t.segs, all: all });
        break;
      }
      case 'skip': {    // 跳過這一段：專注跑過的時間照樣記（滿 1 分鐘），直接進下一段
        if (!t) break;
        var r2 = t.ph === 'focus' ? record(s, t, at, t.up, ev) : null;
        if (t.segs) afterSeg(s, t, at, ev, !r2);
        else if (t.ph === 'focus') afterFocus(s, t, at, s.cfg.auto);
        else afterBreak(s, t, at, s.cfg.auto && s.cfg.autoFocus);
        s.t.last = r2 ? finishInfo(s, t, at, r2, { skip: 1 }) : t.last;
        break;
      }
      case 'stop': {    // 結束：專注跑過的時間照樣記，回到待機
        if (!t) break;
        if (t.ph === 'focus') { var e2 = record(s, t, at, t.up, ev); if (e2) ev.push({ k: 'done', ph: 'focus', min: Math.floor(e2.m), next: 'focus', stop: true, id: e2.id }); }
        var keep = t; s.t = fresh(s, 'focus', t.mode); s.t.cyc = keep.cyc || 0; s.t.last = keep.last; s.t.task = keep.task; s.t.cat = keep.cat; s.t.lp = 0;
        break;
      }
      case 'mode': {  // 換模式：計時中、暫停中不換（先結束這一段）
        if (!find(MODES, arg)) break;
        if (running(t) || (t && t.acc > 0)) { err(ev, '先結束目前這一段，再換模式'); break; }
        s.cfg.mode = arg; s.t = fresh(s, 'focus', arg); s.t.lp = 0; if (t) { s.t.cyc = t.cyc || 0; s.t.last = t.last; }
        break;
      }
      case 'refresh': if (t && !running(t) && !(t.acc > 0) && t.ph === 'focus') { s.t = fresh(s, 'focus', t.mode); s.t.cyc = t.cyc || 0; s.t.last = t.last; } break;   // 改了分段／考試設定之後
      case 'setMin': {  // arg: {mode, min}
        var M2 = arg && find(MODES, arg.mode); if (!M2 || (M2[4] !== 'cd' && M2[4] !== 'loop')) break;
        s.cfg.dur[M2[0]] = clamp(arg.min, M2[5], M2[6]);
        if (t && !running(t) && !(t.acc > 0) && t.ph === 'focus' && t.mode === M2[0]) { s.t = fresh(s, 'focus', M2[0]); s.t.cyc = t.cyc || 0; s.t.last = t.last; s.t.task = t.task; s.t.cat = t.cat; }
        break;
      }
      case 'bind': if (s.t) { s.t.task = arg || ''; } else { s.t = fresh(s, 'focus'); s.t.task = arg || ''; } break;
      case 'cat': s.cfg.cat = arg; if (s.t) s.t.cat = arg; break;
      case 'away': if (running(t) && t.ph === 'focus') { t.away = (t.away || 0) + 1; t.awayMs = (t.awayMs || 0) + (+arg || 0); } break;
      case 'grace': s.grace = at + clamp(arg || 5, 1, 30) * MIN; break;          // 暫時解鎖：幾分鐘內離開不提醒、不擋
      case 'snd': if (t && t.ph === 'focus' && running(t)) t.snd = 1; break;     // 這一輪有開音境
      case 'note': {    // arg: {id, note, fl}
        var L0 = s.log.filter(function (x) { return x.id === (arg && arg.id); })[0]; if (!L0) break;
        if (arg.note != null) L0.note = String(arg.note).slice(0, 200); if (arg.fl != null) L0.fl = String(arg.fl).slice(0, 12);
        if (s.log.filter(function (x) { return x.note; }).length >= 10) badge(s, 'note10', ev);
        if (s.t && s.t.last && s.t.last.id === arg.id) s.t.last.noted = 1;
        break;
      }
      case 'task': toggleTask(s, arg, ev); break;
      case 'monOpt': {  // 每月活動的可選主題任務：arg＝第幾個（0～4），再按一次取消（進度不退）
        var Ms = monState(s, at), i2 = clamp(arg, 0, 4);
        Ms.og = Ms.og || {};
        if (Ms.opt[i2]) delete Ms.opt[i2]; else { Ms.opt[i2] = at; if (!Ms.og[i2]) { Ms.og[i2] = at; Ms.n++; monAdd(s, 30, ev, at); ev.push({ k: 'chal', t: monthOf(at)[4][i2], o: 1 }); } }
        break;
      }
      case 'rest': {    // 休息日（每月最多 8 天）：arg＝日期（預設今天）
        var rk = arg || dayKey(at), mk = rk.slice(0, 7), used = Object.keys(s.rest).filter(function (x) { return x.indexOf(mk) === 0; }).length;
        if (s.rest[rk]) delete s.rest[rk]; else if (used >= 8) err(ev, '這個月已經排了 8 天休息日'); else { s.rest[rk] = 1; badge(s, 'rest1', ev); }
        break;
      }
      case 'mood': {    // arg: {k, f, t}
        var mk2 = (arg && arg.k) || dayKey(at);
        if (!arg || (!arg.f && !arg.t)) delete s.mood[mk2]; else s.mood[mk2] = Object.assign({}, s.mood[mk2] || {}, { f: String(arg.f || '').slice(0, 12), t: String(arg.t || '').slice(0, 300), at: at });
        break;
      }
      case 'pet': if (petLove(s, ev)) ev.push({ k: 'love' }); break;
      case 'petName': { var pn = s.me.pets[(arg && arg.id) || s.me.pet] || (s.me.pets[(arg && arg.id) || s.me.pet] = {}); pn.n = String((arg && arg.n) || '').trim().slice(0, 12); break; }
      case 'title': if (!arg || s.me.owned[arg]) s.me.title = arg || ''; break;
      case 'plant': plant(s, arg && arg.i, arg && arg.f, ev); break;   // arg: {i: 第幾塊地, f: 花}
      case 'harvest': harvest(s, +arg, ev); break;
      case 'buy': buy(s, arg && arg.k, arg && arg.id, ev); break;     // arg: {k: pet／decor／face／scene／acc, id}
      case 'seen': if (s.t && s.t.last) s.t.last.seen = 1; break;
      case 'preset': {  // 存一組自己的環境音配方：arg {n, tr: {音軌: 音量}, opt: {音軌: 設定}, rev, wet}（最多 30 組，新的在前面）
        var pm = s.mix, ptr = {}, pop = {}, a0 = obj(arg);
        Object.keys(obj(a0.tr)).forEach(function (k) { var v = clamp(Math.round(+a0.tr[k] || 0), 0, 100); if (v > 0 && k.length <= 40) { ptr[k] = v; if (a0.opt && a0.opt[k]) pop[k] = obj(a0.opt[k]); } });
        if (!Object.keys(ptr).length) { err(ev, '先打開至少一個聲音再存'); break; }
        var pnm = String(a0.n || '').trim().slice(0, 20) || '我的配方';
        pm.presets.unshift({ id: uid(), n: pnm, tr: ptr, opt: pop, rev: typeof a0.rev === 'string' ? a0.rev : '', wet: a0.wet == null ? null : clamp(+a0.wet || 0, 0, 100), at: at });
        pm.presets = pm.presets.slice(0, 30); pm.cur = pnm;
        badge(s, 'mixer', ev);
        break;
      }
      default: break;
    }
    chal(s, ev, at);
    save(s); emit(s, ev);
    return { s: s, ev: ev };
  }
  // 自由改資料（設定、任務清單、習慣、混音……）：fn(s, ev)
  function update(fn) { var s = load(), ev = [], at = now(); settle(s, at, ev); fn(s, ev); chal(s, ev, at); save(s); emit(s, ev); return { s: s, ev: ev }; }
  function get() { var s = load(), ev = []; settle(s, now(), ev); if (ev.length) { chal(s, ev); save(s); emit(s, ev); } return s; }
  function emit(s, ev) { listeners.slice().forEach(function (f) { try { f(s, ev || []); } catch (e) { console.warn('[timelab]', e); } }); }
  function on(fn) {
    listeners.push(fn);
    return function () { var i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); };
  }
  // 別的畫面（桌面組件／App）改了：重新讀
  window.addEventListener('storage', function (e) { if (e.key === null || /(^|:)warmth\.timelab\.v1$/.test(String(e.key))) emit(load(), []); });

  window.YWTimeLab = {
    KEY: KEY, GKEY: GKEY, MODES: MODES, EXAMS: EXAMS, SEGS: SEGS, CATS: CATS, JOBS: JOBS, TIERS: TIERS, MONTHS: MONTHS, MILE: MILE, MON_MAX: MON_MAX, DAILY: DAILY, WEEKLY: WEEKLY, DEWS: DEWS,
    SCENES: SCENES, PETS: PETS, SPECIES: SPECIES, ACCS: ACCS, STICKERS: STICKERS, BADGES: BADGES,
    FLOWERS: FLOWERS, FTYPES: FLW, RARITY: RARITY, STAGES: STAGES, DECOR: DECOR, FACES: FACES, plotsFor: plotsFor, garden: garden, stage: stage, owns: owns,
    load: load, save: save, get: get, act: act, update: update, on: on, norm: norm, blank: blank,
    elapsed: elapsed, remain: remain, running: running, phaseMin: phaseMin, modeMin: modeMin, modeOf: modeOf, examOf: examOf, segsFor: segsFor, cleanSegs: cleanSegs,
    level: level, need: need, title: title, dewFor: dewFor, dewLeft: dewLeft, streak: streak, totalMin: totalMin, sessions: sessions,
    dayKey: dayKey, weekKey: weekKey, monKey: monKey, addDays: addDays, keyTime: keyTime, uid: uid, find: find, clamp: clamp, hash: hash,
    taskDone: taskDone, todayTasks: todayTasks, habitDue: habitDue, habitWeek: habitWeek,
    monthOf: monthOf, monState: monState, dailyPicks: dailyPicks, dailyOk: dailyOk, weeklyVal: weeklyVal, weeklyGoal: weeklyGoal, dayLog: dayLog, guardSum: guardSum,
    installed: function () { try { var a = JSON.parse(localStorage.getItem('warmth.market.builtin') || '[]'); return Array.isArray(a) && a.indexOf('timelab') >= 0; } catch (e) { return false; } }
  };
})();
