// 新霓市・市民（NeonNPC）：名冊、日程與位置、座位、關係、聊天、送禮、邀約、共同回憶、合租、主動聯絡
// 接口：docs/neon-city/world.md 第 6 節最後那一段（NeonNPC）、world-systems.md 第 3 節（npc.msg／npc.rel）。
// 做法（全部是規則，沒有任何模型、沒有隨機重骰）：
//   - 市民約 120 位：24 位核心居民（手寫的簡介、個性、喜好、工作地點）＋ 80 位用種子產生的居民 ＋ 16 位高中生（15–17 歲）。
//     另外每個場所依 npcs／jobs 產生自己的員工（代號 v:場所:角色序號:班別），只有那個場所的資料包載入後才存在。
//   - 位置不存檔：誰在哪裡、在做什麼，是（市民、第幾天、幾點、天氣、季節）算出來的；同一個人同一時間只會在一個地方。
//     每個（天、小時、天氣）建一次索引，NeonNPC.at(場所) 直接查。
//   - 關係只有朋友這一類（認識、熟人、朋友、好友、摯友，外加同事、同學、鄰居、室友、師徒的標記）。四個維度各有每日上限；
//     很久沒聯絡才慢慢退、而且退不過已經到達的階段。
//   - 高中生只會在學校、圖書館和白天的公共場所出現，只聊日常和校園；送禮、邀約、交換聯絡方式、請教、合租都沒有他們的份。
//   - 改數值只走 NeonWorld.apply／pay（一次結算一次呼叫）；自己的資料放 W.store('npc')（關係）和 W.store('npc.mem')（共同回憶）。
(function () {
  'use strict';
  var G = typeof window !== 'undefined' ? window : globalThis;
  var W = G.NeonWorld;
  if (!W || G.NeonNPC) return;
  var HAS_DOC = typeof document !== 'undefined';
  var SOON = W.SOON || '開發中';

  var MAXKNOWN = 150;            // 最多記得幾位認識的人
  var MEMMAX = 8, MEMLEN = 60;   // 每個人的共同回憶：最多幾則、每則幾個字
  var MEMBUDGET = 33000;         // npc.mem 的 JSON 長度上限（超過就修剪比較不熟的人的舊回憶）
  var INBOX = 20;                // 來訊留最近幾則
  var CAP = [6, 4, 5, 4];        // 每個人每天最多增加：熟悉、信任、默契、親近
  var DIMS = ['fam', 'trust', 'sync', 'close'], DIMN = ['熟悉', '信任', '默契', '親近'];
  var LV = ['陌生人', '認識', '熟人', '朋友', '好友', '摯友'];
  var LVMIN = [0, 0, 12, 30, 55, 80];
  var NEGLECT = 14, DECAY_EVERY = 3;
  var TEACH_XP = 8, TEACH_DAY = 3, MENTOR = 5;
  var HOME = '我的家';

  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function cl(v, a, b) { v = Number(v); if (!isFinite(v)) v = a; return v < a ? a : v > b ? b : v; }
  function str(v, n) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n); }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function UI() { return G.NeonUI; }
  function warn() { try { console.warn.apply(console, ['[新霓市市民]'].concat([].slice.call(arguments))); } catch (e) {} }
  function hsh(s) { return W.hash(s); }
  function pk(arr, seed) { return arr && arr.length ? arr[hsh(seed) % arr.length] : ''; }
  function city() { var s = W.snap(); return s && s.scr === 'city' ? s : null; }
  function hourOf(s) { return cl(Math.floor((s.min || 0) / 60), 0, 23); }
  function adultMe(s) { return !!s && !!s.me && typeof s.me.age === 'number' && s.me.age >= 18; }
  function lib() { return G.NeonLib || null; }

  // ================= 城市的地點（本體的 6 區 × 7 個地點）與它們適合做什麼 =================
  var DIST = ['core', 'alley', 'port', 'academy', 'green', 'sea'];
  var DN = { core: '霓虹中心', alley: '舊巷', port: '星港', academy: '瀾核', green: '灰線', sea: '海堤' };
  // 標記：eat 吃飯 cafe 喝東西 shop 逛街 walk 散步 exhibit 看展 show 看演出 game 遊戲 study 讀書 sport 運動 garden 花草 pet 小動物
  //       office 主要是上班的地方 · out 戶外（下雨就不去）· kid 高中生白天可以去的公共場所
  var SPOT = {
    'core|霓虹企業集團': 'office', 'core|霓虹國際百貨': 'shop eat kid', 'core|雲端餐廳': 'eat', 'core|Sky Garden': 'walk garden out kid',
    'core|霓光設計館': 'exhibit kid', 'core|空橋咖啡': 'cafe eat', 'core|頂樓天台': 'walk out',
    'alley|舊巷夜市': 'eat shop out', 'alley|二手服裝店': 'shop', 'alley|薄荷咖啡館': 'cafe study', 'alley|轉角冰室': 'eat cafe kid',
    'alley|毛茸茸寵物屋': 'pet shop kid', 'alley|外送站': 'office', 'alley|生活診所': 'office',
    'academy|新霓科技大學': 'study sport kid', 'academy|記憶檔案館': 'study exhibit kid', 'academy|瀾核科技總部': 'office', 'academy|ZERO 仿生實驗室': 'office',
    'academy|全息設計中心': 'exhibit', 'academy|虛擬現實體驗館': 'game', 'academy|天穹觀測站': 'exhibit walk kid',
    'port|星港劇院': 'show', 'port|霓虹之星選秀館': 'show', 'port|星港演唱會場': 'show', 'port|Aurora 錄音室': 'office',
    'port|時尚秀場': 'show shop', 'port|STARLIGHT 經紀公司': 'office', 'port|藝人休息室': 'office',
    'green|灰線舊車站': 'walk out', 'green|午夜古董店': 'shop', 'green|無名書庫': 'study kid', 'green|舊時光遊戲廳': 'game',
    'green|灰線電台': 'office', 'green|謎語咖啡館': 'cafe game', 'green|鏡像迷宮': 'game',
    'sea|海月沙灘': 'walk sport out', 'sea|新霓水族館': 'exhibit kid', 'sea|星海天文台': 'exhibit', 'sea|浪花文創市集': 'shop out',
    'sea|海堤度假酒店': 'eat', 'sea|月光摩天輪': 'walk out', 'sea|海堤植物園': 'walk garden out kid'
  };
  var SCHOOL = ['academy', '新霓科技大學'];
  var SPOTS = Object.keys(SPOT).map(function (k) { var a = k.split('|'), t = SPOT[k].split(' '); return { k: k, d: a[0], s: a[1], t: t, out: t.indexOf('out') >= 0, kid: t.indexOf('kid') >= 0 }; });
  var SPOTK = {}; SPOTS.forEach(function (x) { SPOTK[x.k] = x; });
  function tagsAt(dist, spot) { var x = SPOTK[dist + '|' + spot]; return x ? x.t : []; }
  // 標記 → 在做的事
  var KIND = { eat: 'eat', cafe: 'cafe', shop: 'shop', walk: 'walk', exhibit: 'exhibit', show: 'show', game: 'game', study: 'study', sport: 'sport', garden: 'garden', pet: 'pet' };
  var ALT = { walk: 'cafe', sport: 'game', garden: 'exhibit', pet: 'shop', eat: 'cafe', shop: 'cafe', show: 'cafe', game: 'cafe', study: 'cafe', exhibit: 'cafe', cafe: 'eat' };
  var DOING = {
    sleep: '睡覺中', home: '在家', work: '上班中', school: '上課中', club: '社團活動', lunch: '吃午餐', eat: '吃飯', cafe: '喝飲料休息', shop: '逛街買東西',
    walk: '散步', exhibit: '看展覽', show: '看演出', game: '玩遊戲', study: '看書', sport: '運動', garden: '看花草', pet: '看小動物', meet: '和朋友聊天', off: '下班休息'
  };
  // 場所適不適合某件事：看場所的分類、名稱和簡介裡的字
  var SUIT = {
    eat: /餐|食|飯|麵|吃|料理|小吃|夜市|烘焙|麵包|甜點|冰|火鍋|便當|廚/, cafe: /咖啡|茶|飲|甜點|冰|吧檯/, shop: /購物|商|店|市集|百貨|超市|攤/,
    walk: /公園|廣場|花園|步道|沙灘|海|天台|街|景|車站/, exhibit: /展|館|藝術|美術|文化|檔案|觀測|天文|水族/, show: /劇|演|秀|舞台|音樂|表演|電影/,
    game: /遊戲|娛樂|電玩|街機|桌遊|體驗|迷宮|樂園/, study: /書|學|閱讀|自習|教室|檔案/, sport: /運動|健身|球|泳|體育|操場|沙灘/,
    garden: /花|植物|園|綠/, pet: /寵物|貓|狗|動物/
  };
  var KIDNO = /酒|bar|pub|夜店|菸|煙|賭|成人|飯店|旅館|hotel|按摩|刺青/i;       // 高中生不會進去的場所
  var CUST = /顧客|客人|遊客|訪客|路人|觀眾|學生|居民|乘客|讀者|民眾|旅客|粉絲|會員|玩家|鄰居|住戶|市民|散步|家長|聽眾|香客|信眾/;   // 這些角色是「來的人」，其他的算員工
  var NOSIT = { bed: 1, bath: 1, toilet: 1, washer: 1, wardrobe: 1 };      // 來的人不會去占用的東西
  var SITK = { eat: 1, lunch: 1, cafe: 1, study: 1, show: 1, meet: 1, game: 1 };

  // ================= 個性、興趣、工作領域 =================
  var TRAITS = { sunny: '開朗', quiet: '文靜', blunt: '直率', careful: '細心', funny: '幽默', earnest: '認真', easy: '隨和', curious: '好奇', dreamy: '愛幻想', practical: '務實', helpful: '熱心', shy: '害羞' };
  var TRAITK = Object.keys(TRAITS);
  var TGROUP = { sunny: 0, funny: 0, blunt: 0, helpful: 0, quiet: 1, careful: 1, shy: 1, dreamy: 1, earnest: 2, practical: 2, easy: 2, curious: 2 };
  // 興趣：名稱、會去的地方、送什麼會中意（看物品的分類和名稱）
  var INT = {
    music: ['音樂', ['show', 'cafe'], /唱片|耳機|樂|吉他|琴|歌/], anime: ['動漫', ['shop', 'game'], /玩偶|公仔|徽章|立牌|漫畫|周邊|貼紙/], film: ['電影', ['show'], /電影|票|爆米花|海報/],
    game: ['電玩', ['game'], /遊戲|卡帶|搖桿|代幣|電池/], board: ['桌遊', ['game', 'cafe'], /桌遊|骰|牌|棋/], collect: ['收藏', ['shop'], /古董|郵票|印章|收藏|紀念|明信片/],
    travel: ['旅行', ['walk', 'exhibit'], /明信片|地圖|紀念|旅/], photo: ['攝影', ['walk', 'exhibit'], /相機|底片|相框|相簿|照片/], paint: ['繪畫', ['exhibit'], /畫|顏料|筆|素描|色紙/],
    cook: ['料理', ['eat'], /食材|醬料|配料|麵包|食譜|鍋|廚/], fashion: ['時尚', ['shop', 'show'], /服飾|首飾|包袋|鞋|香氛|飾品|帽|衣/], tech: ['科技', ['exhibit', 'game'], /電池|晶片|零件|裝置|耳機|電子/],
    read: ['閱讀', ['study'], /書|雜誌|筆記|卡片|文具/], sport: ['運動', ['sport', 'walk'], /水|毛巾|運動|球|飲料/], garden: ['園藝', ['garden', 'walk'], /花|植物|盆|種子|土/],
    pet: ['寵物', ['pet', 'walk'], /寵物|玩偶|飼料|罐頭/], craft: ['手作', ['shop'], /手作|手工|編織|木|線|珠|布/]
  };
  var INTK = Object.keys(INT);
  var GCATS = ['食材', '麵包', '醬料', '配料', '飲料', '茶飲材料', '便當熟食', '零食', '日用品', '禮物'];   // 物品目錄的分類（送禮時會對到）
  var KIDGIFT = /酒|菸|煙/;
  var SKN = { cook: '料理', paint: '繪畫', music: '音樂', dance: '舞蹈', act: '演技', code: '程式', biz: '商業', photo: '攝影', lang: '語言', garden: '園藝', design: '設計', craft: '手作' };
  var FIELD = { food: '餐飲', retail: '零售', office: '辦公', creative: '設計創作', stage: '舞台', tech: '科技', edu: '教育', care: '醫護', service: '服務', craft: '手藝', media: '媒體', nature: '自然', free: '自由', univ: '大學', student: '高中' };
  var MOODS = [['happy', '心情很好'], ['calm', '很平靜'], ['tired', '有點累'], ['worry', '有點心事'], ['excited', '很期待什麼的樣子']];

  // ================= 名字（常見的姓與名，隨機組合；跟任何真人無關） =================
  var SUR = '陳林黃張李王吳劉蔡楊許鄭謝洪郭邱曾廖賴徐周葉蘇莊呂江何蕭羅高潘簡朱鍾彭游詹胡施沈余盧梁趙顏柯翁魏孫戴范方宋杜傅侯曹薛丁卓馬董唐藍石蔣古紀姚連馮歐程湯田康姜白汪鄒尤巫黎龔嚴韓袁金童陸夏柳邵'.split('');
  var GIVEN = {
    f: ['怡君', '雅婷', '佳穎', '詩涵', '欣怡', '宜蓁', '思妤', '郁婷', '筱涵', '品妍', '語彤', '芷晴', '子晴', '宥心', '禹彤', '苡晴', '采潔', '佩珊', '惠雯', '淑芬', '美玲', '秀英', '雅雯', '靜宜', '佳蓉', '琬婷', '鈺婷', '曉薇', '嘉玲', '婉君', '慧君', '玉珍', '素貞', '凱琳', '家瑜', '可晴', '安琪', '沛蓁', '映彤', '湘婷'],
    m: ['承恩', '宥廷', '品睿', '柏翰', '冠宇', '家豪', '志明', '俊傑', '建宏', '宗翰', '冠廷', '承翰', '柏宇', '彥廷', '宇翔', '子軒', '睿恩', '哲瑋', '信宏', '文雄', '志偉', '國華', '明哲', '正雄', '嘉宏', '育誠', '政憲', '仁傑', '昱辰', '奕辰', '博文', '俊宏', '家瑋', '世昌', '進財', '添福', '崇翰', '禹安', '浩然', '士豪']
  };

  // ================= 核心居民（手寫） =================
  // [id, 名字, 性別, 年齡, 職稱, 領域, 住哪一區, 上班的區, 上班的地點, 對到場所名稱用的字, [上班, 下班], 休假, [個性], [興趣], [中意的分類], [不感興趣], 專長, [生日月, 日], 簡介, [自己的話], 場所 id]
  var CORE = [
    ['c.mei', '林美雲', 'f', 58, '滷味攤老闆', 'food', 'alley', 'alley', '舊巷夜市', '滷味|夜市|小吃|攤', [16, 23], 'mt', ['helpful', 'blunt'], ['cook', 'garden'], ['食材', '茶飲材料'], ['game'], 'cook', [9, 14],
      '在舊巷夜市顧了三十年的滷味攤，熟客愛吃什麼她都記得。', ['我這鍋滷汁跟了我三十年，比很多客人年紀還大。', '年輕人要記得吃飯，別老是用飲料打發一餐。'], 'alley.market'],
    ['c.jun', '陳柏鈞', 'm', 27, '咖啡師', 'food', 'alley', 'alley', '薄荷咖啡館', '咖啡', [8, 16], 'wt', ['quiet', 'careful'], ['music', 'read'], ['茶飲材料', '麵包'], ['sport'], 'cook', [11, 3],
      '薄荷咖啡館的咖啡師，話不多，拉花很穩。', ['一杯咖啡好不好，前三十秒的悶蒸就決定了。', '店裡的歌單是我排的，下雨天會換成鋼琴。'], 'alley.cafe'],
    ['c.wan', '吳婉如', 'f', 41, '護理師', 'care', 'alley', 'alley', '生活診所', '診所|醫|藥', [8, 16], 'rot', ['careful', 'earnest'], ['garden', 'cook'], ['日用品', '茶飲材料'], ['game'], 'garden', [2, 20],
      '生活診所的護理師，講話輕，但叮嚀的事一件都不會漏。', ['換季的時候診所最忙，你自己也要多穿一件。', '我家陽台種了薄荷跟九層塔，煮菜隨手摘。'], 'alley.clinic'],
    ['c.kai', '張凱文', 'm', 33, '外送站站長', 'service', 'alley', 'alley', '外送站', '外送|物流|配送', [10, 19], 'rot', ['sunny', 'easy'], ['sport', 'game'], ['飲料', '便當熟食'], ['read'], '', [7, 8],
      '外送站的站長，整個舊巷哪條路好走他最清楚。', ['這一區的巷子我閉著眼睛都能騎，哪裡有狗會追人我都知道。', '下雨天單最多，雨衣一穿就是一整天。'], 'alley.rider'],
    ['c.yun', '許芸蓁', 'f', 30, '策展人', 'creative', 'core', 'core', '霓光設計館', '設計|展', [10, 19], 'mt', ['curious', 'earnest'], ['paint', 'photo', 'fashion'], ['禮物'], ['sport'], 'design', [4, 22],
      '霓光設計館的策展人，一個展從零到開幕，她都在現場。', ['佈展最後一晚通常沒得睡，但燈一打上去就值得了。', '我看展會先看地板，磨得最亮的地方，前面就是大家最愛的作品。'], 'core.design'],
    ['c.hao', '黃志豪', 'm', 45, '專案經理', 'office', 'sea', 'core', '霓虹企業集團', '企業|辦公|集團|公司', [9, 18], 'we', ['practical', 'earnest'], ['tech', 'travel'], ['飲料'], ['anime'], 'biz', [10, 30],
      '霓虹企業集團的專案經理，行事曆排到下個月。', ['會議能三十分鐘開完的，我絕不開一小時。', '我每年一定排一次長假，不然人會壞掉。'], 'core.corp'],
    ['c.pei', '蔡佩珊', 'f', 24, '服飾櫃員', 'retail', 'alley', 'core', '霓虹國際百貨', '百貨|服飾|服裝', [11, 20], 'rot', ['sunny', 'funny'], ['fashion', 'anime'], ['零食', '禮物'], ['garden'], 'design', [6, 15],
      '百貨服飾櫃的櫃員，看一眼就知道客人穿幾號。', ['我看人第一眼先看鞋子，這是職業病。', '週年慶那幾天，我的腳都不是我的。'], 'core.mall'],
    ['c.lun', '劉奕倫', 'm', 36, '主廚', 'food', 'alley', 'core', '雲端餐廳', '餐廳|廚|料理', [11, 21], 'mt', ['earnest', 'blunt'], ['cook', 'travel'], ['食材', '醬料'], ['便當熟食'], 'cook', [1, 17],
      '雲端餐廳的主廚，對火候很固執。', ['我的廚房只有一條規矩：嚐過再出菜。', '休假我最常去的是市場，不是餐廳。'], 'core.restaurant'],
    ['c.shu', '鄭書妤', 'f', 38, '大學講師', 'edu', 'academy', 'academy', '新霓科技大學', '大學|學院|教室|講堂', [9, 17], 'we', ['careful', 'helpful'], ['read', 'travel'], ['茶飲材料', '禮物'], ['game'], 'lang', [3, 9],
      '在新霓科技大學教語言，學生說她改作業改得比誰都仔細。', ['學語言沒有捷徑，但有比較不無聊的路。', '我改作業喜歡用綠色的筆，看起來比較不兇。'], 'academy.univ'],
    ['c.ting', '楊廷宇', 'm', 29, '軟體工程師', 'tech', 'green', 'academy', '瀾核科技總部', '科技|總部|軟體|研發', [10, 19], 'we', ['quiet', 'curious'], ['tech', 'game', 'board'], ['飲料', '零食'], ['fashion'], 'code', [8, 25],
      '瀾核科技的工程師，白板上永遠有沒擦掉的流程圖。', ['我寫程式的時候會戴耳機，但其實沒有放音樂。', '找程式的錯就像找鑰匙，通常在你覺得最不可能的口袋裡。'], 'academy.hq'],
    ['c.qing', '江晴', 'f', 52, '檔案館館員', 'edu', 'academy', 'academy', '記憶檔案館', '檔案|圖書|館', [9, 17], 'mt', ['quiet', 'dreamy'], ['read', 'collect'], ['茶飲材料'], ['tech'], 'lang', [12, 5],
      '記憶檔案館的館員，哪一份舊報紙放在哪一櫃，她不用查。', ['舊報紙的味道我聞了二十年，還是覺得好聞。', '每一份檔案，都是有人不想被忘記的事。'], 'academy.archive'],
    ['c.wei', '謝瑋倫', 'm', 22, '體驗館工讀生', 'univ', 'academy', 'academy', '虛擬現實體驗館', '虛擬|體驗', [13, 21], 'mt', ['funny', 'curious'], ['game', 'anime', 'photo'], ['零食', '飲料'], ['garden'], 'photo', [5, 2],
      '白天上課、晚上在虛擬現實體驗館打工的大學生。', ['我的工作就是幫客人戴好頭盔，然後看他們對著空氣揮手。', '期末的時候我白天寫報告、晚上上班，回家倒頭就睡。'], 'academy.vr'],
    ['c.lan', '洪嵐', 'f', 34, '錄音師', 'media', 'port', 'port', 'Aurora 錄音室', '錄音|音樂', [12, 21], 'rot', ['earnest', 'quiet'], ['music', 'film'], ['茶飲材料'], ['sport'], 'music', [9, 28],
      'Aurora 錄音室的錄音師，耳朵很挑，人很溫和。', ['好的錄音不是沒有雜音，是留下對的呼吸聲。', '我聽歌會先聽鼓，再聽人聲。'], 'port.studio'],
    ['c.zhe', '郭哲安', 'm', 40, '舞台監督', 'stage', 'port', 'port', '星港劇院', '劇院|劇場|舞台', [13, 22], 'mt', ['practical', 'helpful'], ['film', 'craft'], ['便當熟食', '飲料'], ['fashion'], 'act', [2, 11],
      '星港劇院的舞台監督，開演前最後一個離開側台的人。', ['我口袋裡永遠有一捲黑膠帶，舞台上什麼都能靠它救。', '觀眾鼓掌的時候，我在側台已經在想明天的場次。'], 'port.theater'],
    ['c.yao', '邱瑤', 'f', 26, '舞蹈老師', 'stage', 'sea', 'port', '霓虹之星選秀館', '選秀|舞蹈|練習', [12, 20], 'rot', ['sunny', 'earnest'], ['sport', 'music'], ['飲料'], ['board'], 'dance', [7, 19],
      '在霓虹之星選秀館教舞，口頭禪是「再一次，慢慢來」。', ['跳錯沒關係，停下來才可惜。', '我上課最常說的一句話是：先休息，喝口水。'], 'port.audition'],
    ['c.fan', '曾凡', 'm', 31, '造型師', 'creative', 'port', 'port', '時尚秀場', '秀場|時尚|造型', [10, 19], 'rot', ['funny', 'careful'], ['fashion', 'photo'], ['禮物'], ['cook'], 'design', [11, 21],
      '時尚秀場的造型師，別針和雙面膠是他的護身符。', ['後台最重要的不是衣服，是別針。', '開秀前我會跟每個模特兒說同一句話：鞋帶綁好。'], 'port.runway'],
    ['c.gu', '廖正雄', 'm', 67, '古董店老闆', 'craft', 'green', 'green', '午夜古董店', '古董|舊貨', [13, 21], 'mt', ['easy', 'dreamy'], ['collect', 'read'], ['茶飲材料'], ['tech'], 'craft', [1, 3],
      '午夜古董店的老闆，每件老東西的來歷他都說得出一段。', ['東西舊了不是壞了，是有人用過。', '我這間店不趕時間，你慢慢看。'], 'green.antique'],
    ['c.ning', '賴寧', 'f', 28, '電台主持人', 'media', 'green', 'green', '灰線電台', '電台|廣播', [15, 23], 'rot', ['quiet', 'funny'], ['music', 'film'], ['茶飲材料', '零食'], ['sport'], 'music', [4, 1],
      '灰線電台的夜間主持人，聲音比本人有名。', ['我在節目裡話很多，下了節目就沒電了。', '深夜打進來的電話，常常只是想找個人說聲晚安。'], 'green.radio'],
    ['c.tuo', '徐拓', 'm', 35, '遊戲廳店長', 'retail', 'green', 'green', '舊時光遊戲廳', '遊戲|街機|電玩', [13, 22], 'wt', ['sunny', 'easy'], ['game', 'collect'], ['零食', '飲料'], ['fashion'], '', [8, 8],
      '舊時光遊戲廳的店長，店裡每一台機器他都修過。', ['這些老機台很嬌貴，天氣一潮就鬧脾氣。', '最高分榜上有一個名字十年沒人破，就是我。'], 'green.arcade'],
    ['c.xin', '周心怡', 'f', 44, '咖啡館老闆', 'food', 'green', 'green', '謎語咖啡館', '謎|咖啡|桌遊', [11, 20], 'mt', ['curious', 'helpful'], ['board', 'cook'], ['茶飲材料', '麵包'], [], 'cook', [6, 6],
      '謎語咖啡館的老闆，每張桌墊下都藏了一道謎題。', ['我店裡的謎題每個月換一次，還沒有人全部解開過。', '煮咖啡跟出謎題很像，太簡單沒意思，太難沒人點。'], 'green.cafe'],
    ['c.hai', '葉海生', 'm', 55, '救生員', 'nature', 'sea', 'sea', '海月沙灘', '沙灘|救生|海', [8, 16], 'rot', ['blunt', 'helpful'], ['sport', 'travel'], ['便當熟食', '飲料'], [], '', [7, 1],
      '海月沙灘的救生員隊長，看一眼浪就知道今天能不能下水。', ['海沒有脾氣，只是有規矩，照規矩來就沒事。', '我每天早上先繞沙灘走一圈，撿垃圾順便看浪。'], 'sea.beach'],
    ['c.zhi', '蘇芷晴', 'f', 25, '水族館解說員', 'service', 'sea', 'sea', '新霓水族館', '水族', [9, 17], 'mt', ['sunny', 'curious'], ['pet', 'photo'], ['零食', '禮物'], [], 'photo', [3, 27],
      '新霓水族館的解說員，講到水母會停不下來。', ['水母沒有大腦也活了幾億年，我常拿這個安慰自己。', '餵食秀的時候，魚認得的其實是那個桶子。'], 'sea.aquarium'],
    ['c.he', '莊禾', 'f', 32, '園藝師', 'nature', 'sea', 'sea', '海堤植物園', '植物|花園|園藝', [8, 16], 'wt', ['quiet', 'careful'], ['garden', 'paint'], ['茶飲材料'], ['game'], 'garden', [5, 18],
      '海堤植物園的園藝師，手上常常有土。', ['植物不會趕進度，所以我也學會不趕。', '海邊的風鹹，能在這裡長好的都很有個性。'], 'sea.garden'],
    ['c.ming', '呂明哲', 'm', 48, '木工攤主', 'craft', 'sea', 'sea', '浪花文創市集', '市集|文創|木|手作', [10, 18], 'mt', ['easy', 'practical'], ['craft', 'music'], ['飲料', '便當熟食'], [], 'craft', [10, 10],
      '在浪花文創市集擺木工攤，湯匙和小凳子都是自己刨的。', ['木頭有自己的紋路，順著它刨就不會裂。', '我做的湯匙每一支都不一樣長，買的人說這樣才好認。'], 'sea.market']
  ];
  // 一般居民可能的工作：[職稱, 領域, 區, 地點, 對到場所名稱用的字, [上班, 下班], 休假, 專長]
  var JOBS = [
    ['上班族', 'office', 'core', '霓虹企業集團', '企業|辦公|集團|公司', [9, 18], 'we', 'biz'], ['行銷企劃', 'office', 'core', '霓虹企業集團', '企業|辦公|集團|公司', [9, 18], 'we', 'biz'],
    ['會計', 'office', 'core', '霓虹企業集團', '企業|辦公|集團|公司', [9, 18], 'we', 'biz'], ['百貨櫃員', 'retail', 'core', '霓虹國際百貨', '百貨', [11, 20], 'rot', 'design'],
    ['餐廳服務生', 'food', 'core', '雲端餐廳', '餐廳', [11, 20], 'rot', ''], ['平面設計師', 'creative', 'core', '霓光設計館', '設計', [10, 19], 'we', 'design'],
    ['咖啡店店員', 'food', 'core', '空橋咖啡', '咖啡', [8, 16], 'rot', 'cook'], ['夜市攤販', 'food', 'alley', '舊巷夜市', '夜市|攤', [16, 23], 'mt', 'cook'],
    ['二手店店員', 'retail', 'alley', '二手服裝店', '二手|服裝', [11, 19], 'rot', 'design'], ['外送員', 'service', 'alley', '外送站', '外送', [10, 19], 'rot', ''],
    ['診所櫃檯', 'care', 'alley', '生活診所', '診所', [8, 16], 'rot', ''], ['寵物美容師', 'nature', 'alley', '毛茸茸寵物屋', '寵物', [10, 18], 'rot', 'craft'],
    ['冰店店員', 'food', 'alley', '轉角冰室', '冰', [11, 19], 'rot', 'cook'], ['大學助教', 'edu', 'academy', '新霓科技大學', '大學', [9, 17], 'we', 'lang'],
    ['大學生', 'univ', 'academy', '新霓科技大學', '大學', [9, 16], 'we', ''], ['研究助理', 'tech', 'academy', 'ZERO 仿生實驗室', '實驗|研究', [9, 18], 'we', 'code'],
    ['軟體工程師', 'tech', 'academy', '瀾核科技總部', '科技|總部', [10, 19], 'we', 'code'], ['全息設計師', 'creative', 'academy', '全息設計中心', '全息|設計', [10, 19], 'we', 'design'],
    ['體驗館服務員', 'service', 'academy', '虛擬現實體驗館', '虛擬|體驗', [12, 21], 'rot', ''], ['觀測站導覽員', 'service', 'academy', '天穹觀測站', '觀測', [13, 21], 'mt', 'photo'],
    ['劇場技術人員', 'stage', 'port', '星港劇院', '劇院|劇場', [13, 22], 'mt', 'act'], ['舞蹈助教', 'stage', 'port', '霓虹之星選秀館', '選秀|舞蹈', [12, 20], 'rot', 'dance'],
    ['演唱會場務', 'stage', 'port', '星港演唱會場', '演唱會', [14, 22], 'rot', ''], ['錄音助理', 'media', 'port', 'Aurora 錄音室', '錄音', [12, 21], 'rot', 'music'],
    ['經紀助理', 'office', 'port', 'STARLIGHT 經紀公司', '經紀', [10, 19], 'we', 'biz'], ['書庫管理員', 'edu', 'green', '無名書庫', '書', [10, 18], 'mt', 'lang'],
    ['遊戲廳店員', 'retail', 'green', '舊時光遊戲廳', '遊戲', [13, 22], 'rot', ''], ['電台企劃', 'media', 'green', '灰線電台', '電台', [12, 21], 'rot', 'music'],
    ['迷宮服務員', 'service', 'green', '鏡像迷宮', '迷宮', [11, 19], 'rot', ''], ['水族館飼育員', 'nature', 'sea', '新霓水族館', '水族', [8, 16], 'rot', ''],
    ['天文台導覽員', 'service', 'sea', '星海天文台', '天文', [14, 22], 'mt', 'photo'], ['市集攤主', 'craft', 'sea', '浪花文創市集', '市集|文創', [10, 18], 'mt', 'craft'],
    ['飯店櫃檯', 'service', 'sea', '海堤度假酒店', '酒店|飯店', [8, 16], 'rot', 'lang'], ['園丁', 'nature', 'sea', '海堤植物園', '植物', [8, 16], 'wt', 'garden'],
    ['接案攝影師', 'free', '', '', '', null, '', 'photo'], ['插畫家', 'free', '', '', '', null, '', 'paint'], ['家管', 'free', '', '', '', null, '', 'cook'], ['退休', 'free', '', '', '', null, '', 'garden']
  ];
  var N_RES = 80, N_STU = 16;

  // ================= 外觀（給場景和頭像用；固定不變） =================
  var SKINS = ['#FCE6D6', '#F6D4BC', '#EBC2A0', '#D8A680', '#B8825C'];
  var HAIRS = ['#2a2430', '#33283a', '#3d2c26', '#5a3a2a', '#6b4a36', '#7a5a44', '#c0935f'];
  var HAIR_OLD = ['#b9b4c4', '#d8d3e0', '#8f8a99'];
  var TOPS = ['#e58a9c', '#6f9fd8', '#6dbb7a', '#f0c75e', '#a487e0', '#ee9a4d', '#58b8b0', '#f4efe6', '#d9584f', '#7c8296', '#4d5fa8', '#b98152'];
  var STYLE_F = ['mid', 'long', 'pony', 'bun', 'long', 'mid'], STYLE_M = ['short', 'short', 'buzz', 'mid', 'short'];
  function mkLook(id, gk, age, student) {
    var h = hsh(id + '|look');
    var hair = age >= 62 ? HAIR_OLD[h % HAIR_OLD.length] : HAIRS[(h >>> 3) % HAIRS.length], st = gk === 'f' ? STYLE_F[(h >>> 7) % STYLE_F.length] : STYLE_M[(h >>> 7) % STYLE_M.length];
    var top = student ? '#f4efe6' : TOPS[(h >>> 11) % TOPS.length], tone = student ? '#4d5fa8' : TOPS[(h >>> 15) % TOPS.length];
    return { skin: h % SKINS.length, hair: hair, top: top, tone: tone, style: st, skirt: gk === 'f' && ((h >>> 19) % 3 === 0 || !!student) };
  }

  // ================= 名冊 =================
  var POP = [], BYID = {}, RING_A = [], RING_S = [], NAMES = {};
  function offDays(code, id) {
    if (code === 'we') return [0, 6]; if (code === 'mt') return [1, 2]; if (code === 'wt') return [3, 4];
    if (code === 'rot') { var o = hsh(id + '|off') % 7; return [o, (o + 1) % 7]; }
    return null;
  }
  function addPerson(p) {
    var h = hsh(p.id + '|life');
    p.adult = p.age >= 18; p.student = !p.adult;
    if (p.student) { p.wake = 6; p.bed = 22; }
    else if (p.age >= 65) { p.wake = 5 + (h % 2); p.bed = 21 + ((h >>> 3) % 2); }
    else if (p.sh && p.sh[0] >= 12) { p.wake = 8 + (h % 2); p.bed = 24; }
    else { p.wake = 6 + (h % 3); p.bed = 22 + ((h >>> 3) % 3); }
    if (p.sh) { if (p.wake > p.sh[0] - 1) p.wake = p.sh[0] - 1; if (p.bed < p.sh[1]) p.bed = Math.min(24, p.sh[1] + 1); }
    p.look = mkLook(p.id, p.gk, p.age, p.student);
    p.pub = null;
    POP.push(p); BYID[p.id] = p; NAMES[p.n] = 1;
    return p;
  }
  function pick2(list, rnd, n, skip) {
    var pool = list.filter(function (x) { return !skip || skip.indexOf(x) < 0; }), out = [];
    while (out.length < n && pool.length) out.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
    return out;
  }
  function freshName(rnd, gk) {
    var n = '', g = 0;
    do { n = SUR[Math.floor(rnd() * SUR.length)] + GIVEN[gk][Math.floor(rnd() * GIVEN[gk].length)]; g++; } while (NAMES[n] && g < 60);
    return n;
  }
  (function build() {
    CORE.forEach(function (c) {
      addPerson({ id: c[0], n: c[1], gk: c[2], age: c[3], job: c[4], field: c[5], home: c[6], wd: c[7], ws: c[8], want: c[9], sh: c[10], off: offDays(c[11], c[0]), tr: c[12], li: c[13], lc: c[14], dl: c[15], skill: c[16], bday: c[17], bio: c[18], own: c[19], wv: c[20], tier: 'core' });
    });
    var i, rnd, gk, age, job, li, id, j;
    for (i = 1; i <= N_RES; i++) {
      id = 'r' + (i < 10 ? '0' : '') + i; rnd = W.rng('npc|res|' + i);
      gk = rnd() < 0.5 ? 'f' : 'm';
      age = 18 + Math.floor(rnd() * rnd() * 58);
      if (rnd() < 0.3) age = 18 + Math.floor(rnd() * 20);
      j = age >= 66 ? JOBS.length - 1 : (age <= 21 && rnd() < 0.45) ? 14 : Math.floor(rnd() * (JOBS.length - 1));
      job = JOBS[j];
      li = pick2(INTK, rnd, 3);
      addPerson({
        id: id, n: freshName(rnd, gk), gk: gk, age: age, job: job[0], field: job[1], home: job[2] && rnd() < 0.55 ? job[2] : DIST[Math.floor(rnd() * 6)],
        wd: job[2], ws: job[3], want: job[4], sh: job[5], off: offDays(job[6], id), tr: pick2(TRAITK, rnd, 2), li: li, lc: pick2(GCATS, rnd, 2), dl: pick2(INTK, rnd, 1, li),
        skill: job[7] || (rnd() < 0.4 ? (INT[li[0]] && has(SKN, li[0]) ? li[0] : '') : ''), bday: [1 + Math.floor(rnd() * 12), 1 + Math.floor(rnd() * 28)], bio: '', own: [], wv: '', tier: job[5] ? 'job' : 'res'
      });
    }
    for (i = 1; i <= N_STU; i++) {
      id = 's' + (i < 10 ? '0' : '') + i; rnd = W.rng('npc|stu|' + i);
      gk = rnd() < 0.5 ? 'f' : 'm';
      li = pick2(['read', 'music', 'paint', 'sport', 'game', 'anime', 'pet', 'craft', 'photo'], rnd, 2);
      addPerson({
        id: id, n: freshName(rnd, gk), gk: gk, age: 15 + Math.floor(rnd() * 3), job: '高中生', field: 'student', home: DIST[Math.floor(rnd() * 6)],
        wd: SCHOOL[0], ws: SCHOOL[1], want: '高中|學校|教室', sh: null, off: null, tr: pick2(TRAITK, rnd, 2), li: li, lc: [], dl: [],
        skill: '', bday: [1 + Math.floor(rnd() * 12), 1 + Math.floor(rnd() * 28)], bio: '', own: [], wv: '', tier: 'res'
      });
    }
    // 朋友圈：大人排成一圈、高中生自己排一圈，左右兩位就是常碰面的朋友（高中生的朋友只會是高中生）
    function ring(list, tag) { return list.slice().sort(function (a, b) { var x = hsh(a.id + tag), y = hsh(b.id + tag); return x - y || (a.id < b.id ? -1 : 1); }); }
    RING_A = ring(POP.filter(function (p) { return p.adult; }), '|ring');
    RING_S = ring(POP.filter(function (p) { return p.student; }), '|ring');
    [RING_A, RING_S].forEach(function (R) { R.forEach(function (p, k) { p.ri = k; p.fr = [R[(k + R.length - 1) % R.length].id, R[(k + 1) % R.length].id]; }); });
  })();

  function likesOf(p) { return p.li.map(function (k) { return INT[k][0]; }).concat(p.lc); }
  function dislikesOf(p) { return p.dl.map(function (k) { return INT[k] ? INT[k][0] : k; }); }
  function pub(p) {
    if (p.pub) return p.pub;
    p.pub = {
      id: p.id, n: p.n, age: p.age, adult: p.adult, gk: p.gk, job: p.job, field: FIELD[p.field] || '', home: p.home, homeName: DN[p.home] || '', work: workId(p), workAt: p.student ? '附屬高中' : (p.ws || ''),
      traits: p.tr.map(function (k) { return TRAITS[k]; }), likes: likesOf(p), dislikes: dislikesOf(p), look: p.look, tier: p.tier, student: p.student, bday: p.bday.slice(), skill: p.skill || '', bio: p.bio || '', friends: (p.fr || []).slice()
    };
    return p.pub;
  }
  function withPos(p, pos, role) { var o = {}, b = pub(p), k; for (k in b) if (has(b, k)) o[k] = b[k]; o.doing = pos.doing; o.kind = pos.kind; o.role = role || ''; o.venue = pos.venue || null; o.dist = pos.dist; o.spot = pos.spot; if (pos.seat) o.seat = pos.seat; return o; }

  // ================= 場所（只讀已經載入的資料包；每登記一包就重算） =================
  var REG = 0, VC = {};
  function vcache(k, fn) { if (VC._r !== REG) { VC = { _r: REG }; } if (!has(VC, k)) VC[k] = fn(); return VC[k]; }
  function venuesNear(dist, spot) { return vcache('n|' + dist + '|' + spot, function () { var a = []; try { a = W.venues({ dist: dist, near: spot }) || []; } catch (e) { a = []; } return a.slice().sort(function (x, y) { return x.id < y.id ? -1 : x.id > y.id ? 1 : 0; }); }); }
  function vtext(v) { return String(v.cat || '') + ' ' + String(v.name || '') + ' ' + String(v.blurb || ''); }
  function multi(v) { return v.dist === '*'; }                       // 每個地點各有一間的場所（街道、車站設施、家）
  function siteOf(v, dist, spot) { return multi(v) ? v.id + '@' + dist + '|' + spot : v.id; }
  function hoursOf(v) { var h = v && v.hours; if (!Array.isArray(h) || h.length !== 2 || !isFinite(h[0]) || !isFinite(h[1])) return [0, 24]; var o = cl(Math.floor(h[0]), 0, 23), c = cl(Math.floor(h[1]), 0, 48); if (c <= o) c += 24; if (c - o > 24) c = o + 24; return [o, c]; }
  function openAt(v, hour) { var h = hoursOf(v); return (hour >= h[0] && hour < h[1]) || (hour + 24 >= h[0] && hour + 24 < h[1]); }
  function kidOk(v) { return !KIDNO.test(vtext(v)) && !(v.needs && v.needs.adult); }
  function custCap(v) {
    if (!Array.isArray(v.npcs)) return 3;
    var n = 0; v.npcs.forEach(function (x) { if (x && CUST.test(String(x.role || ''))) n += Math.max(0, Math.floor(Number(x.n) || 0)); });
    return Math.min(12, n);
  }
  function custRole(v) { var r = '顧客'; (Array.isArray(v.npcs) ? v.npcs : []).some(function (x) { if (x && CUST.test(String(x.role || ''))) { r = String(x.role); return true; } return false; }); return r; }
  // 有名字的居民上班的場所：先看寫好的 id，沒有就在上班地點附近找名稱對得上的
  function workVenue(p) {
    if (!p.ws) return null;
    return vcache('w|' + p.id, function () {
      var v = p.wv ? W.venue(p.wv) : null, re, list;
      if (v && !multi(v)) return v;
      if (!p.want) return null;
      re = new RegExp(p.want); list = venuesNear(p.wd, p.ws).filter(function (x) { return !multi(x) && re.test(vtext(x)) && (!p.student || kidOk(x)); });
      return list[0] || null;
    });
  }
  function workId(p) { var v = null; try { v = workVenue(p); } catch (e) { v = null; } return v ? v.id : (p.wv || null); }

  // ================= 日程（純函式：市民 × 第幾天 × 天氣） =================
  var PLANS = {}, PLANN = 0;
  function isOff(p, wd) { return !p.off || p.off.indexOf(wd) >= 0; }
  function shiftOf(p, c) { return p.sh && !isOff(p, c.wd) ? p.sh : null; }
  function freeAt(p, c, h0, h1) { var s = shiftOf(p, c); if (p.student && c.wd >= 1 && c.wd <= 5 && h0 < 16) return false; if (s && h0 < s[1] && h1 > s[0]) return false; return h0 >= p.wake && h1 <= p.bed; }
  function spotsWith(tag, dist, bad, kid) { return SPOTS.filter(function (x) { return x.t.indexOf(tag) >= 0 && (!dist || x.d === dist) && !(bad && x.out) && (!kid || x.kid); }); }
  function pickSpot(tag, dist, rnd, bad, kid) {
    var r = rnd(), a = spotsWith(tag, dist, bad, kid), t = tag;
    if (!a.length && ALT[tag]) { t = ALT[tag]; a = spotsWith(t, dist, bad, kid); }
    if (!a.length) { t = tag; a = spotsWith(tag, '', bad, kid); }
    if (!a.length && kid) { a = SPOTS.filter(function (x) { return x.kid && !(bad && x.out); }); t = a.length ? a[0].t[0] : tag; }
    if (!a.length) return null;
    var x = a[Math.min(a.length - 1, Math.floor(r * a.length))];
    if (x.t.indexOf(t) < 0) t = x.t[0];
    return [x.d, x.s, t];
  }
  function lunchSpot(d, s) { var t = tagsAt(d, s); if (t.indexOf('eat') >= 0 || t.indexOf('cafe') >= 0) return [d, s]; var a = spotsWith('eat', d, false, false); return a.length ? [a[0].d, a[0].s] : [d, s]; }
  // 朋友碰面：一圈裡相鄰的兩個人是一對；單數對和雙數對排在不同的日子，所以一個人一天最多赴一個約
  function meetOf(p, day, c, wx) {
    var R = p.student ? RING_S : RING_A, n = R.length, cand = [p.ri, (p.ri + n - 1) % n], k, j, a, b, on, h0, list, bad = wx === 'rain' || wx === 'storm', x;
    if (n < 2 || n % 2) return null;
    for (k = 0; k < 2; k++) {
      j = cand[k];
      if (p.student) on = (j % 2 === 0 ? c.wd === 6 : c.wd === 0) && hsh('meet|s' + j + '|' + day) % 2 === 0;
      else on = day % 5 === (j % 2 === 0 ? 1 : 3) && hsh('meet|a' + j + '|' + day) % 2 === 0;
      if (!on) continue;
      a = R[j]; b = R[(j + 1) % n]; h0 = p.student ? 14 : 19;
      if (!freeAt(a, c, h0, h0 + 2) || !freeAt(b, c, h0, h0 + 2)) continue;
      list = p.student ? SPOTS.filter(function (s) { return s.kid && !(bad && s.out) && (s.t.indexOf('study') >= 0 || s.t.indexOf('exhibit') >= 0); })
        : spotsWith('cafe', a.home, bad, false).concat(spotsWith('eat', a.home, bad, false));
      if (!list.length) list = p.student ? SPOTS.filter(function (s) { return s.kid && !s.out; }) : spotsWith('cafe', '', bad, false);
      if (!list.length) continue;
      x = list[hsh('meet|at|' + (p.student ? 's' : 'a') + j + '|' + day) % list.length];
      return { h: h0, d: x.d, s: x.s, who: a === p ? b : a };
    }
    return null;
  }
  function hobbyTag(p, rnd) { var k = p.li[Math.floor(rnd() * p.li.length)], t = INT[k] ? INT[k][1] : ['walk']; return t[Math.floor(rnd() * t.length)]; }
  function planOf(p, day, wx) {
    var key = p.id + '|' + day + '|' + wx, pl = PLANS[key];
    if (pl) return pl;
    var c = W.cal(day), rnd = W.rng('npc|plan|' + p.id + '|' + day), bad = wx === 'rain' || wx === 'storm', h, s = shiftOf(p, c), m = meetOf(p, day, c, wx), r, e;
    pl = [];
    for (h = 0; h < 24; h++) pl.push(h < p.wake || h >= p.bed ? ['sleep', p.home, '', ''] : ['home', p.home, '', '']);
    function put(a, b, k, d, sp, t) { for (var x = Math.max(a, p.wake); x < b && x < p.bed && x < 24; x++) pl[x] = [k, d, sp, t || '']; }
    function go(a, b, tag, d) {
      if ((tag === 'walk' || tag === 'sport') && c.season === 'summer' && rnd() < 0.4) d = 'sea';
      if ((tag === 'walk' || tag === 'sport' || tag === 'garden') && c.season === 'winter' && rnd() < 0.5) tag = ALT[tag];
      var sp = pickSpot(tag, d, rnd, bad, p.student);
      if (sp) put(a, b, KIND[sp[2]] || 'walk', sp[0], sp[1], sp[2]);
    }
    if (p.student) {
      if (c.wd >= 1 && c.wd <= 5) {
        put(8, 16, 'school', SCHOOL[0], SCHOOL[1], 'study'); pl[12] = ['lunch', SCHOOL[0], SCHOOL[1], 'eat'];
        r = rnd();
        if (r < 0.35) go(16, 18, 'study', SCHOOL[0]);
        else if (r < 0.6) put(16, 18, 'club', SCHOOL[0], SCHOOL[1], 'study');
        else if (r < 0.8) go(16, 18, rnd() < 0.5 ? 'exhibit' : 'eat', rnd() < 0.5 ? SCHOOL[0] : p.home);
      } else {
        if (rnd() < 0.7) { e = 10 + Math.floor(rnd() * 3); go(e, Math.min(18, e + 2 + Math.floor(rnd() * 3)), hobbyTag(p, rnd), rnd() < 0.5 ? p.home : SCHOOL[0]); }
        if (m) put(m.h, m.h + 2, 'meet', m.d, m.s, 'study');
      }
      // 高中生：早上七點前、晚上七點後一定在家
      for (h = 0; h < 24; h++) if ((h < 7 || h >= 19) && pl[h][2]) pl[h] = [h < p.wake || h >= p.bed ? 'sleep' : 'home', p.home, '', ''];
    } else if (s) {
      put(s[0], s[1], 'work', p.wd, p.ws, 'work');
      if (s[1] - s[0] >= 8) { h = s[0] <= 9 ? 12 : s[0] + 4; e = lunchSpot(p.wd, p.ws); pl[h] = ['lunch', e[0], e[1], 'eat']; }
      r = rnd(); e = s[1];
      if (e < 22) {
        if (r < 0.28) go(e, e + 1 + (rnd() < 0.5 ? 1 : 0), 'eat', rnd() < 0.5 ? p.wd : p.home);
        else if (r < 0.50) go(e, e + 2, hobbyTag(p, rnd), rnd() < 0.6 ? p.home : p.wd);
        else if (r < 0.62) go(e, e + 1, 'shop', p.wd);
        else if (r < 0.72) go(e, e + 1, rnd() < 0.5 ? 'walk' : 'cafe', p.home);
      }
      if (e <= 17 && rnd() < 0.4) go(18, 19, rnd() < 0.7 ? 'eat' : 'shop', rnd() < 0.6 ? p.home : p.wd);
      if (e < 20 && rnd() < 0.25) go(20, 21 + (rnd() < 0.4 ? 1 : 0), rnd() < 0.5 ? 'walk' : hobbyTag(p, rnd), p.home);
      if (m) put(m.h, m.h + 2, 'meet', m.d, m.s, 'cafe');
    } else {
      var r1 = rnd(), r2 = rnd(), r3 = rnd(), r4 = rnd(), r5 = rnd(), r6 = rnd(), far = rnd() < 0.45 ? DIST[Math.floor(rnd() * 6)] : p.home, st, len;
      if (p.age >= 60 || r1 < 0.35) go(p.wake + 1, p.wake + 2 + (p.age >= 60 ? 1 : 0), p.age >= 60 ? 'walk' : (rnd() < 0.5 ? 'sport' : 'walk'), p.home);
      if (r5 < 0.45) go(10, 12, rnd() < 0.5 ? hobbyTag(p, rnd) : (rnd() < 0.5 ? 'shop' : 'cafe'), far);
      if (r2 < 0.55) go(12, 13, 'eat', far);
      if (r3 < 0.75) { len = 2 + Math.floor(rnd() * 3); st = 13 + Math.floor(rnd() * 2); go(st, st + len, hobbyTag(p, rnd), far); }
      if (r4 < 0.45) go(18, 19 + (rnd() < 0.5 ? 1 : 0), 'eat', rnd() < 0.7 ? p.home : far);
      if (r6 < 0.3) go(19, 21, rnd() < 0.5 ? 'walk' : hobbyTag(p, rnd), p.home);
      if (m) put(m.h, m.h + 2, 'meet', m.d, m.s, 'cafe');
    }
    if (PLANN > 4000) { PLANS = {}; PLANN = 0; }
    PLANS[key] = pl; PLANN++;
    return pl;
  }
  function moodOf(p, day, wx) {
    var r = hsh(p.id + '|mood|' + day) % 100, c = W.cal(day), k = r < 25 ? 0 : r < 60 ? 1 : r < 75 ? 2 : r < 85 ? 3 : 4;
    if ((wx === 'rain' || wx === 'storm') && k === 0 && r % 2) k = 1;
    if (!shiftOf(p, c) && k === 2 && !p.student) k = 0;
    if (p.bday[0] === c.m && p.bday[1] === c.d) k = 4;
    return MOODS[k];
  }

  // ================= 場所的員工（由場所 id 產生；不存檔） =================
  var SID = /^v:([a-z0-9._-]+?)(?:@(\d)(\d))?:(\d+):(\d)([abcx])$/i, SCACHE = {};
  function staffDefs(v) {
    return vcache('d|' + v.id, function () {
      var out = [], hrs = hoursOf(v), len = hrs[1] - hrs[0], ns = len <= 9 ? 1 : len <= 16 ? 2 : 3, base = [], i;
      for (i = 0; i < ns; i++) base.push([hrs[0] + Math.floor(len * i / ns), hrs[0] + Math.floor(len * (i + 1) / ns)]);
      (Array.isArray(v.npcs) ? v.npcs : []).forEach(function (x, idx) {
        if (!x || !x.role || CUST.test(String(x.role)) || idx > 9) return;
        out.push({ r: idx, role: str(x.role, 12), n: cl(Math.floor(Number(x.n) || 1), 1, 4), sh: base });
      });
      if (!out.length) (Array.isArray(v.jobs) ? v.jobs : []).slice(0, 3).forEach(function (j, idx) {
        if (!j || !j.n) return;
        var sh = Array.isArray(j.shifts) ? j.shifts.filter(function (t) { return Array.isArray(t) && isFinite(t[0]) && isFinite(t[1]) && t[1] > t[0] && t[0] >= 0 && t[1] <= 30; }).slice(0, 3).map(function (t) { return [Math.floor(t[0]), Math.floor(t[1])]; }) : [];
        out.push({ r: idx, role: str(j.n, 12), n: 1, sh: sh.length ? sh : base, job: j.id || '' });
      });
      return out;
    });
  }
  function sitePrefix(v, dist, spot) {
    if (!multi(v)) return 'v:' + v.id;
    var di = DIST.indexOf(dist), si = di >= 0 ? (spot === HOME ? 7 : W.LOCS[dist].indexOf(spot)) : -1;
    return di >= 0 && si >= 0 ? 'v:' + v.id + '@' + di + si : '';
  }
  function parseStaff(id) {
    var m = SID.exec(String(id || '')); if (!m) return null;
    var o = { vid: m[1], r: +m[4], i: +m[5], k: m[6].toLowerCase(), dist: '', spot: '' };
    if (m[2] != null) { o.dist = DIST[+m[2]] || ''; o.spot = +m[3] === 7 ? HOME : ((W.LOCS[o.dist] || [])[+m[3]] || ''); if (!o.dist || !o.spot) return null; }
    return o;
  }
  // 這個班別的人今天有沒有上班；seat 0 的人休假時由代班的人（x）頂上
  function shiftDayOff(prefix, r, i, s, wd) { var b = hsh(prefix + '|off|' + r + '|' + i) % 7, d0 = (b + 2 * s) % 7; return wd === d0 || wd === (d0 + 1) % 7; }
  function staffPerson(id) {
    if (has(SCACHE, id)) return SCACHE[id];
    var q = parseStaff(id); if (!q) return null;
    var v = W.venue(q.vid), def = null, hint = null, rnd = W.rng('npc|staff|' + id), gk, p, li;
    if (v) staffDefs(v).forEach(function (d) { if (d.r === q.r) def = d; });
    if (!def) { try { hint = RS().get().st[id]; } catch (e) { hint = null; } if (!Array.isArray(hint)) return null; }
    gk = rnd() < 0.5 ? 'f' : 'm'; li = pick2(INTK, rnd, 2);
    p = {
      id: id, n: SUR[Math.floor(rnd() * SUR.length)] + GIVEN[gk][Math.floor(rnd() * GIVEN[gk].length)], gk: gk, age: 19 + Math.floor(rnd() * 40), job: def ? def.role : String(hint[0] || '店員'), field: 'service',
      home: DIST[Math.floor(rnd() * 6)], wd: q.dist || (v ? v.dist : String((hint && hint[2]) || '')), ws: q.spot || (v && v.near ? String(v.near[0] || '') : ''), want: '', sh: null, off: null,
      tr: pick2(TRAITK, rnd, 2), li: li, lc: pick2(GCATS, rnd, 2), dl: pick2(INTK, rnd, 1, li), skill: '', bday: [1 + Math.floor(rnd() * 12), 1 + Math.floor(rnd() * 28)], bio: '', own: [], wv: q.vid, tier: 'job',
      staff: q, vname: v ? String(v.name || '') : String((hint && hint[1]) || ''), fr: []
    };
    p.field = fieldOfVenue(v, p.job);
    p.skill = { food: 'cook', creative: 'design', stage: 'act', tech: 'code', edu: 'lang', media: 'music', craft: 'craft', nature: 'garden' }[p.field] || '';
    p.adult = true; p.student = false; p.wake = 7; p.bed = 23; p.look = mkLook(id, gk, p.age, false); p.pub = null;
    if (def) SCACHE[id] = p;
    return p;
  }
  function fieldOfVenue(v, role) {
    var t = (v ? vtext(v) : '') + ' ' + role;
    if (/餐|食|咖啡|茶|冰|廚|烘焙|麵|吧/.test(t)) return 'food';
    if (/診|醫|藥|護/.test(t)) return 'care';
    if (/學|教|圖書|檔案|書/.test(t)) return 'edu';
    if (/劇|演|舞|秀|選秀/.test(t)) return 'stage';
    if (/錄音|電台|廣播|媒體/.test(t)) return 'media';
    if (/科技|研究|實驗|工程/.test(t)) return 'tech';
    if (/設計|藝術|展/.test(t)) return 'creative';
    if (/植物|花|水族|寵物|動物|沙灘/.test(t)) return 'nature';
    if (/古董|手作|木工|修/.test(t)) return 'craft';
    if (/店|購物|百貨|市集|商|攤|櫃/.test(t)) return 'retail';
    return 'service';
  }
  // 現在這個場所（這個地點那一間）值班的員工：[{ p, role, sh }]
  function staffOn(v, dist, spot, day, hour) {
    var prefix = sitePrefix(v, dist, spot), out = [];
    if (!prefix) return out;
    staffDefs(v).forEach(function (d) {
      var s, hh = -1, dd = day, i, k, id, p;
      for (s = 0; s < d.sh.length; s++) {
        if (hour >= d.sh[s][0] && hour < d.sh[s][1]) { hh = s; dd = day; break; }
        if (hour + 24 >= d.sh[s][0] && hour + 24 < d.sh[s][1]) { hh = s; dd = day - 1; break; }
      }
      if (hh < 0 || dd < 1) return;
      var wd = W.cal(dd).wd;
      for (i = 0; i < d.n; i++) {
        k = 'abc'.charAt(hh);
        if (shiftDayOff(prefix, d.r, i, hh, wd)) { if (i > 0) continue; k = 'x'; }
        id = prefix + ':' + d.r + ':' + i + k; p = staffPerson(id);
        if (p) out.push({ p: p, role: d.role, sh: d.sh[hh] });
      }
    });
    return out;
  }
  function staffRoster(v, dist, spot) {
    var prefix = sitePrefix(v, dist, spot), out = {};
    if (!prefix) return out;
    staffDefs(v).forEach(function (d) {
      var a = out[d.role] = out[d.role] || [], s, i, p;
      for (i = 0; i < d.n; i++) for (s = 0; s < d.sh.length; s++) { p = staffPerson(prefix + ':' + d.r + ':' + i + 'abc'.charAt(s)); if (p) a.push({ p: p, sh: d.sh[s] }); }
      p = staffPerson(prefix + ':' + d.r + ':0x'); if (p) a.push({ p: p, sh: null });
    });
    return out;
  }
  function staffPos(p, day, hour) {
    var q = p.staff, v = W.venue(q.vid), dist = q.dist || (v ? v.dist : p.wd), spot = q.spot || (v && v.near && v.near[0] !== '*' ? String(v.near[0]) : p.ws), on = false;
    if (v) staffOn(v, dist, spot, day, hour).forEach(function (x) { if (x.p.id === p.id) on = true; });
    if (on) return { kind: 'work', dist: dist, spot: spot, venue: v.id, site: siteOf(v, dist, spot), doing: DOING.work, role: p.job };
    return { kind: hour < 6 ? 'sleep' : 'off', dist: p.home, spot: '', venue: null, site: '', doing: hour < 6 ? DOING.sleep : DOING.off };
  }

  // ================= 索引：某一天某個小時，誰在哪裡 =================
  var IDX = [], roomKey = '';
  function roomInfo(s) { var rm = null; try { rm = RS().get().room; } catch (e) { rm = null; } return isObj(rm) && rm.id && s ? { id: String(rm.id), dist: s.homeDist || '' } : null; }
  function idxOf(s) {
    var day = Math.max(1, Math.floor(s.day || 1)), hour = hourOf(s), wx = String(s.wx || 'clear'), rm = roomInfo(s), key = day + '|' + hour + '|' + wx + '|' + REG + '|' + (rm ? rm.id + '@' + rm.dist : ''), i;
    for (i = 0; i < IDX.length; i++) if (IDX[i].key === key) return IDX[i];
    var idx = { key: key, day: day, hour: hour, wx: wx, pos: {}, by: {}, at: {}, seats: {} }, load = {};
    POP.forEach(function (p) {
      var e = planOf(p, day, wx)[hour], pos = { kind: e[0], dist: e[1], spot: e[2], venue: null, site: '', doing: DOING[e[0]] || '外出中', tag: e[3] }, v = null, list, best = null, bs = -1;
      if (rm && rm.id === p.id && !e[2] && rm.dist) { pos.dist = rm.dist; pos.spot = HOME; v = W.venue('home.rooms'); if (v) { pos.venue = v.id; pos.site = siteOf(v, pos.dist, HOME); } }
      else if (e[2]) {
        if (e[0] === 'work') v = workVenue(p);
        else if (e[0] === 'school' || e[0] === 'club') v = workVenue(p);
        else {
          list = venuesNear(e[1], e[2]);
          list.forEach(function (x) {
            if (x.id === 'home.rooms' || x.near.indexOf(HOME) >= 0 && x.near.length === 1) return;
            if (!openAt(x, hour) || x.when || (p.student && !kidOk(x))) return;
            var site = siteOf(x, e[1], e[2]), cap = custCap(x), sc;
            if ((load[site] || 0) >= cap || !(SUIT[e[3]] && SUIT[e[3]].test(vtext(x)))) return;   // 只去適合做這件事的場所；都不適合就待在這個地點
            sc = (multi(x) ? 0 : 1000000) + (hsh(p.id + '|' + x.id + '|' + day) % 1000000);
            if (sc > bs) { bs = sc; best = x; }
          });
          v = best;
          if (v) { var st = siteOf(v, e[1], e[2]); load[st] = (load[st] || 0) + 1; }
        }
        if (v) { pos.venue = v.id; pos.site = siteOf(v, e[1], e[2]); }
      }
      idx.pos[p.id] = pos;
      if (pos.site) (idx.by[pos.site] = idx.by[pos.site] || []).push(p.id);
      if (pos.spot) { var sk = pos.dist + '|' + pos.spot; (idx.at[sk] = idx.at[sk] || []).push(p.id); }
    });
    IDX.unshift(idx); if (IDX.length > 4) IDX.pop();
    return idx;
  }
  function person(id) { id = String(id || ''); return BYID[id] || (id.charAt(0) === 'v' ? staffPerson(id) : null); }
  function posOf(p, s) { return p.staff ? staffPos(p, Math.max(1, Math.floor(s.day || 1)), hourOf(s)) : idxOf(s).pos[p.id]; }
  function placeText(pos) {
    if (!pos) return '';
    if (pos.kind === 'sleep') return '已經休息了';
    if (!pos.spot) return '在' + (DN[pos.dist] || '') + '的住處';
    var v = pos.venue ? W.venue(pos.venue) : null;
    return '在' + (DN[pos.dist] || '') + '・' + (v && pos.venue !== 'home.rooms' ? v.name : pos.spot) + ' ' + pos.doing;
  }
  // 座位：來的人裡面會坐下的，照固定順序分到場所裡有座位的東西上；每個場所至少留一個位子
  function seatsOf(v, dist, spot, idx) {
    var site = siteOf(v, dist, spot);
    if (idx.seats[site]) return idx.seats[site];
    var map = {}, objs = (v.objs || []).filter(function (o) { return o && o.code && Number(o.seats) > 0 && !NOSIT[o.sprite]; }).slice().sort(function (a, b) { return a.code < b.code ? -1 : 1; });
    var total = 0, used = 0;
    objs.forEach(function (o) { total += Math.floor(Number(o.seats)); });
    (idx.by[site] || []).forEach(function (id) {
      var pos = idx.pos[id];
      if (!SITK[pos.kind] || used >= total - 1) return;
      var order = objs.slice().sort(function (a, b) { return hsh(id + '|' + a.code) - hsh(id + '|' + b.code); }), i, o;
      for (i = 0; i < order.length; i++) { o = order[i]; if ((map[o.code] || []).length < Math.floor(Number(o.seats))) { (map[o.code] = map[o.code] || []).push(id); pos.seat = o.code; used++; break; } }
    });
    idx.seats[site] = map;
    return map;
  }

  // ================= 關係（只存認識的人） =================
  // npc：{ v, r: { id: [認識程度(1 認識、2 有聯絡方式), 熟悉, 信任, 默契, 親近, 最後互動日, 保底×4, 退到哪一天, 請教次數, 上次來訊日] },
  //        cap: [第幾天, { id: [今天已加的四個維度] }], tp: [第幾天, { id: '今天聊過的話題與做過的事' }], inbox: [[日, id, 種類, 文字, 已讀]],
  //        pg: [[id, 日, 禮物名稱]]（等著道謝的禮物）, st: { 員工 id: [職稱, 場所名稱, 區] }, room: 室友 或 null, cd: 幾天後才能再提合租, n: 每日處理到哪一天 }
  // npc.mem：{ v, m: { id: [[日, 文字], …] } }
  function RS() { return W.store('npc', function () { return { v: 1, r: {}, cap: [0, {}], tp: [0, {}], tc: [0, 0], inbox: [], pg: [], st: {}, room: null, cd: 0, n: 0 }; }); }
  function MS() { return W.store('npc.mem', function () { return { v: 1, m: {} }; }); }
  function fixRec(r) { var out = [], i; r = Array.isArray(r) ? r : []; for (i = 0; i < 13; i++) out.push(typeof r[i] === 'number' && isFinite(r[i]) ? r[i] : 0); for (i = 1; i <= 4; i++) out[i] = cl(Math.round(out[i]), 0, 100); return out; }
  function data(day) {
    var x = RS().get();
    if (!isObj(x.r)) x.r = {}; if (!isObj(x.st)) x.st = {}; if (!Array.isArray(x.inbox)) x.inbox = []; if (!Array.isArray(x.pg)) x.pg = [];
    if (!Array.isArray(x.cap) || !isObj(x.cap[1])) x.cap = [0, {}]; if (!Array.isArray(x.tp) || !isObj(x.tp[1])) x.tp = [0, {}];
    if (x.room != null && !(isObj(x.room) && typeof x.room.id === 'string' && BYID[x.room.id])) x.room = null;
    if (day != null) { if (x.cap[0] !== day) x.cap = [day, {}]; if (x.tp[0] !== day) x.tp = [day, {}]; }
    return x;
  }
  function recOf(x, id) { var r = x.r[id]; if (r == null) return null; if (!Array.isArray(r) || r.length !== 13) r = x.r[id] = fixRec(r); return r; }
  function scoreOf(r) { return r ? Math.round(r[1] * 0.4 + r[2] * 0.25 + r[3] * 0.15 + r[4] * 0.2) : 0; }
  function levelOf(r) { if (!r || !r[0]) return 0; var sc = scoreOf(r), i; for (i = 5; i >= 2; i--) if (sc >= LVMIN[i]) return i; return 1; }
  function memOf(id) { var m = MS().get().m; if (!isObj(m)) m = MS().get().m = {}; var a = m[id]; return Array.isArray(a) ? a.filter(function (e) { return Array.isArray(e) && typeof e[1] === 'string'; }) : []; }
  // 回憶太多時修剪：從「超出該留的量」最多、關係最淺的人開始丟最舊的一則（每個人至少留一則）
  function trimMem() {
    var st = MS(), m = st.get().m, size = st.size(), x = data(), guard = 0;
    if (size <= MEMBUDGET || !isObj(m)) return;
    while (size > MEMBUDGET && guard++ < 4000) {
      var best = '', bv = -1e9;
      Object.keys(m).forEach(function (id) {
        var a = m[id]; if (!Array.isArray(a) || a.length <= 1) return;
        var r = recOf(x, id), v = (a.length - 1 - levelOf(r)) * 1000 - scoreOf(r);
        if (v > bv) { bv = v; best = id; }
      });
      if (!best) break;
      size -= JSON.stringify(m[best].shift()).length + 1;
      if (size <= MEMBUDGET) size = st.size();
    }
  }
  function saveAll(mem) { var ok = RS().save(); if (mem) { trimMem(); ok = MS().save() && ok; } return ok; }
  function evict(x, keep) {
    var ids = Object.keys(x.r), worst = '', wv = 1e9;
    if (ids.length <= MAXKNOWN) return;
    ids.forEach(function (id) { if (id === keep || (x.room && x.room.id === id)) return; var r = recOf(x, id), v = scoreOf(r) * 100000 + r[0] * 10000 + r[5]; if (v < wv) { wv = v; worst = id; } });
    if (!worst) return;
    delete x.r[worst]; delete x.st[worst]; delete x.cap[1][worst]; delete x.tp[1][worst];
    var m = MS().get().m; if (isObj(m) && m[worst]) { delete m[worst]; MS().save(); }
  }
  // 第一次認識：記下來、發事件（'meet' { npc }）
  function meet(p, s, x) {
    var r = recOf(x, p.id);
    if (r && r[0]) return r;
    r = x.r[p.id] = fixRec(r); r[0] = 1; r[5] = s.day; r[10] = s.day;
    if (p.staff) x.st[p.id] = [str(p.job, 12), str(p.vname, 16), p.wd || ''];
    evict(x, p.id);
    var L = lib();
    try { if (L) { L.stat.inc('npc.met'); L.life.add('朋友', '在新霓市認識了第一個人：' + p.n + '。', 'npc.first.meet'); } } catch (e) {}
    W.emit('meet', { npc: p.id });
    return r;
  }
  function afterChange(p, r, lv0, s) {
    var lv = levelOf(r), i;
    // 升到新的階段：當下的四個數值就是保底（之後很久沒聯絡也不會退到這以下，所以階段不會掉）
    if (lv > lv0 && lv >= 2) for (i = 0; i < 4; i++) r[6 + i] = Math.max(r[6 + i], r[1 + i]);
    if (lv !== lv0) {
      W.emit('npc.rel', { npc: p.id, level: lv, name: LV[lv] });
      if (lv > lv0 && lv >= 3) { var L = lib(); try { if (L) L.life.add('朋友', lv >= 5 ? '和' + p.n + '成了無話不談的摯友。' : lv === 4 ? '和' + p.n + '成了好友。' : '和' + p.n + '成了朋友。', 'npc.lv' + lv + '.' + p.id); } catch (e) {} }
    }
    return lv;
  }
  // 加減關係：d = { fam, trust, sync, close }；增加的部分受每日上限限制，減少的部分不會低於保底。回傳實際變動，或 false
  function bump(id, d, why) {
    var s = city(), p = person(id); if (!s || !p || !isObj(d)) return false;
    var x = data(s.day), r = meet(p, s, x), lv0 = levelOf(r), cap = x.cap[1][p.id], out = {}, capped = [], i, v, g;
    if (!Array.isArray(cap) || cap.length !== 4) cap = x.cap[1][p.id] = [0, 0, 0, 0];
    for (i = 0; i < 4; i++) {
      v = Math.round(Number(d[DIMS[i]]) || 0); g = 0;
      if (v > 0) { g = Math.max(0, Math.min(v, CAP[i] - cap[i], 100 - r[1 + i])); cap[i] += g; r[1 + i] += g; }
      else if (v < 0) { g = -Math.min(-v, Math.max(0, r[1 + i] - r[6 + i])); r[1 + i] += g; }
      out[DIMS[i]] = g;
      if (v > 0 && g === 0) capped.push(DIMN[i]);
    }
    out.capped = capped;
    r[5] = s.day; r[10] = s.day;
    out.level = afterChange(p, r, lv0, s);
    out.why = str(why, 24);
    saveAll(false);
    return out;
  }
  // 記一則共同回憶（60 字以內；同一句不重複記）。回傳有沒有記下來
  function remember(id, text) {
    var s = city(), p = person(id), t = str(text, MEMLEN); if (!s || !p || !t) return false;
    var x = data(s.day), m; meet(p, s, x);
    m = MS().get().m; if (!isObj(m)) m = MS().get().m = {};
    if (!Array.isArray(m[p.id])) m[p.id] = [];
    if (m[p.id].some(function (e) { return Array.isArray(e) && e[1] === t; })) return false;
    m[p.id].push([s.day, t]);
    while (m[p.id].length > MEMMAX) m[p.id].shift();
    saveAll(true);
    return true;
  }
  function tagsOf(p, r, s) {
    var out = [], x = data(), C = G.NeonCareer, Sc = G.NeonSchool, wv = workId(p);
    if (x.room && x.room.id === p.id) out.push('室友');
    try { if (C && typeof C.jobs === 'function' && wv && (C.jobs() || []).some(function (j) { return j && j.venue === wv; })) out.push('同事'); } catch (e) {}
    try { if (wv && W.role(wv, s) !== 'visitor' && out.indexOf('同事') < 0 && (p.staff || p.sh)) out.push('同事'); } catch (e2) {}
    try { if (Sc && typeof Sc.status === 'function') { var st = Sc.status(); if (st && st.school && (p.field === 'univ' || p.student) && !(p.student && adultMe(s))) out.push('同學'); } } catch (e3) {}
    if (s && s.homeDist && p.home === s.homeDist && !(x.room && x.room.id === p.id)) out.push('鄰居');
    if (r && r[11] >= MENTOR) out.push('師徒');
    return out;
  }
  function rel(id) {
    var p = person(id), x = data(), r = p ? recOf(x, p.id) : null, mem = p ? memOf(p.id) : [], lv = levelOf(r), s = city();
    return {
      met: r ? r[0] : 0, fam: r ? r[1] : 0, trust: r ? r[2] : 0, sync: r ? r[3] : 0, close: r ? r[4] : 0,
      mem: mem.map(function (e) { return e[1]; }), mems: mem.map(function (e) { return { day: e[0], text: e[1] }; }),
      level: lv, levelName: LV[lv], score: scoreOf(r), last: r ? r[5] : 0, contact: !!r && r[0] >= 2, taught: r ? r[11] : 0, tags: p && r && r[0] ? tagsOf(p, r, s) : []
    };
  }
  function known() { var x = data(); return Object.keys(x.r).filter(function (id) { var r = recOf(x, id); return r && r[0] > 0; }); }

  // ================= 對話的材料 =================
  var D = {};
  // 問候：照時段（清晨、上午、中午、下午、晚上、深夜）
  D.gTime = [
    ['早安，這麼早就出門啦。', '早啊，空氣還涼涼的。', '早，今天起得真早。'],
    ['早安，吃過早餐了嗎？', '早啊，今天看起來精神不錯。', '嗨，早上好。'],
    ['午安，吃飯了沒？', '中午好，肚子餓了吧。', '嗨，正好是吃飯時間。'],
    ['午安，下午容易想睡呢。', '嗨，下午好。', '下午好，今天過得順利嗎？'],
    ['晚上好，今天辛苦了。', '嗨，吃過晚餐了嗎？', '晚上好，忙了一天吧。'],
    ['這麼晚還沒休息啊。', '夜深了，等一下路上要小心。', '你也是夜貓子嗎？']
  ];
  // 問候：照關係
  D.gLv = [
    ['你好，我們好像沒見過？我是{n}，{intro}。', '嗨，初次見面，我叫{n}，{intro}。', '你好，我是{n}，{intro}。有什麼事嗎？'],
    ['啊，又見面了。', '嗨，你是上次那位吧。', '你好，我記得你。'],
    ['{me}，又遇到你了。', '嗨，{me}，最近常碰面呢。', '是{me}啊，今天也來這邊？'],
    ['{me}！正想著會不會遇到你。', '嗨，{me}，來得正好。', '{me}，看到你真好。'],
    ['{me}，快過來，這邊。', '唷，{me}，今天怎麼樣？', '{me}！我有事想跟你說。'],
    ['{me}，你來啦，我就知道。', '老朋友來了，坐吧。', '{me}，有你在就安心多了。']
  ];
  D.gWx = {
    rain: ['外面雨不小，你有帶傘嗎？', '下雨天路滑，走慢一點。', '這種雨天最適合待在室內了。'],
    storm: ['雷打得好響，先別急著走。', '外面風雨很大，等小一點再出門吧。'],
    fog: ['今天霧好濃，遠一點就看不清楚。', '起霧了，城市像蓋了一層紗。'],
    neon: ['今晚的霓虹特別亮，你看到了嗎？', '這種霓虹夜，街上的人都變多了。'],
    clear: ['今天天氣真好。', '太陽出來了，心情也跟著好。']
  };
  D.gSeason = {
    spring: ['櫻花開了，路上都是粉紅色的。', '春天的風吹起來很舒服。'], summer: ['今天熱得不得了，記得多喝水。', '夏天就是要吃冰，對吧。'],
    autumn: ['天氣轉涼了，早晚要加件外套。', '秋天的空氣聞起來不一樣。'], winter: ['今天好冷，手都凍僵了。', '冬天的晚上，熱的飲料最棒了。']
  };
  D.gWork = ['歡迎光臨，需要什麼跟我說。', '你好，今天想找點什麼？', '歡迎，慢慢看沒關係。', '我現在在上班，不過可以聊兩句。'];
  D.gVisit = ['我也是來這裡走走的。', '真巧，你也來這裡。', '這裡我常來，你呢？'];
  D.rainAns = ['有，我出門前看了天氣，帶了一把折傘。', '沒帶，等一下雨小一點再走。', '我包包裡永遠放一把傘，以防萬一。', '帶了，不過風一大，傘也沒什麼用。'];
  D.gMem = ['上次{mem}，我還記得。', '對了，{mem}那天真開心。', '我常想起{mem}的事。'];
  D.gMoodLow = ['今天有點累，不過看到你精神好一點了。', '唉，今天不太順。沒事，聊聊天就好。'];
  D.gMoodHigh = ['我今天心情特別好！', '今天有好事發生，等等跟你說。'];
  D.gBday = ['{me}，生日快樂！今天有什麼安排嗎？', '聽說今天是你生日，生日快樂。'];
  D.gMyBday = ['其實今天是我生日，能遇到你真開心。', '今天我生日，所以看什麼都順眼。'];
  D.gThanks = ['上次的{gift}我收得好好的，謝謝你。', '還沒好好謝謝你，上次的{gift}我很珍惜。'];
  D.gRoom = ['回來啦，今天過得怎麼樣？', '你回來了，冰箱裡有我買的水果。'];
  D.gStu = ['你好。', '啊，你好，我是{n}。', '你好，我在等同學。', '你好，我放學經過這裡。'];
  // 個性決定怎麼開口、怎麼收尾
  D.voice = {
    sunny: { o: ['哈哈，', '欸，'], c: ['總之開心最重要啦！', '下次再跟你說更多！'] },
    quiet: { o: ['嗯……', '這個嘛，'], c: ['……大概就是這樣。', '謝謝你聽我說。'] },
    blunt: { o: ['老實說，', '直說的話，'], c: ['我講話比較直，別介意。', '就是這樣，不拐彎。'] },
    careful: { o: ['我想想喔，', '嗯，'], c: ['細節我都記在本子上了。', '你也要多注意身體。'] },
    funny: { o: ['哈，', '跟你說，'], c: ['好啦，笑一個嘛。', '這種事我可以講一整天。'] },
    earnest: { o: ['說真的，', '認真講，'], c: ['我會繼續努力的。', '事情就是要一步一步來。'] },
    easy: { o: ['嗯哼，', '都好啦，'], c: ['反正慢慢來就好。', '船到橋頭自然直嘛。'] },
    curious: { o: ['欸你知道嗎，', '跟你說喔，'], c: ['你覺得呢？我很想聽聽你的看法。', '改天我查清楚再告訴你。'] },
    dreamy: { o: ['嗯……', '說起來，'], c: ['想著想著就出神了，哈。', '也許哪天會成真呢。'] },
    practical: { o: ['簡單講，', '老實說，'], c: ['有計畫比較安心。', '先把眼前的事做好。'] },
    helpful: { o: ['跟你說，', '嗯，'], c: ['有需要隨時來找我。', '別客氣，大家互相嘛。'] },
    shy: { o: ['那個……', '嗯……'], c: ['說了這麼多，有點不好意思。', '……謝謝你願意聽。'] }
  };
  // 話題：日常（照時段、照正在做的事）
  D.daily = [
    ['我習慣早一點起來，街上安靜，腦袋也清楚。', '剛才看到清潔隊在掃街，這座城市醒得比我們早。', '早上的第一杯熱飲，是一天裡最重要的事。'],
    ['早餐我吃了蛋餅配豆漿，簡單但很滿足。', '今天要做的事列了一張清單，先從最難的開始。', '早上出門前差點忘了帶鑰匙，還好想起來。'],
    ['中午不知道吃什麼，是每天最大的難題。', '午餐我通常吃得簡單，下午才不會想睡。', '剛吃飽，現在只想找個地方坐一下。'],
    ['下午這個時間，來杯飲料剛剛好。', '今天下午的陽光很好，照進來暖暖的。', '事情做到一半，出來透透氣。'],
    ['晚餐想吃點熱的，暖暖胃。', '忙了一天，現在終於可以慢下來。', '晚上的街道比白天好看，燈都亮了。'],
    ['這個時間還醒著，多半是捨不得今天結束。', '夜裡很安靜，適合想事情。', '再晚一點我就要回去睡了。']
  ];
  D.doing = {
    work: ['現在還在忙，不過聊幾句沒問題。', '今天客人不少，手沒停過。', '上班的時候時間過得特別快。'],
    lunch: ['我正要吃午餐，這附近的味道一直很穩定。', '吃飯的時候不想工作的事，是我的原則。'],
    eat: ['我正要吃飯，這裡的味道一直很穩定。', '吃飯的時候不想別的事，是我的原則。'],
    cafe: ['來這裡坐一下，喝點東西再走。', '這個位子的光線最好，我每次都坐這。'],
    shop: ['我來補點家裡的東西，順便逛逛。', '本來只想買一樣，結果越看越多。'],
    walk: ['出來走一走，坐太久腰會痠。', '散步的時候，腦袋會自己把事情整理好。'],
    exhibit: ['我來看看有什麼新的展出。', '慢慢看展的時候，時間過得特別快。'],
    show: ['等一下有演出，我先來找個好位置。', '現場的聲音跟在家裡聽完全不一樣。'],
    game: ['偶爾來玩兩局，放鬆一下。', '剛才差一點就破紀錄了。'],
    study: ['我在看書，這裡安靜。', '讀到一半，讓眼睛休息一下。'],
    sport: ['動一動流點汗，整個人都輕了。', '運動完的水特別好喝。'],
    garden: ['我來看看花，這個季節開得正好。', '看著綠色的東西，眼睛會很舒服。'],
    pet: ['我來看看小動物，牠們今天很有精神。', '看牠們打呵欠，我也跟著想睡了。'],
    meet: ['我在等朋友，應該快到了。', '跟朋友說好在這裡碰面。'],
    home: ['今天在家裡待著，哪裡都不想去。', '家裡的事做一做，一天就過了。'],
    school: ['下一堂課快開始了。', '我在等上課鐘響。'],
    club: ['社團活動剛告一段落。', '我們社團最近在準備成果發表。']
  };
  // 話題：工作（照領域）
  D.work = {
    food: ['開店前的備料最花時間，客人看到的只是最後十分鐘。', '最開心的是客人把盤子吃得乾乾淨淨。', '尖峰時間一到，整間店像在打仗。'],
    retail: ['陳列換個位置，東西就賣得不一樣，很神奇。', '記住熟客的習慣，是這份工作的樂趣。', '月底盤點最累，數到眼睛都花了。'],
    office: ['今天開了三個會，真正做事的時間只剩一點點。', '報告改到第五版，希望這次能過。', '同事之間互相幫忙，事情才推得動。'],
    creative: ['靈感這種東西，越急越不來。', '一個作品改到最後，常常回到第一版。', '看到自己做的東西被人用上，會偷偷高興很久。'],
    stage: ['台上三分鐘，台下真的要準備很久。', '彩排的時候出錯沒關係，正式來就要穩。', '燈一亮，後台每個人都屏住呼吸。'],
    tech: ['程式跑不動的時候，通常是很小的地方寫錯。', '新技術每天都在出，學不完，但很有趣。', '測試全部通過的那一刻，比領薪水還開心。'],
    edu: ['學生突然聽懂的那個表情，是我做這行的理由。', '準備的時間比上場的時間多很多。', '每一屆學生都不一樣，我也跟著學到東西。'],
    care: ['這份工作要很細心，一點都不能馬虎。', '看到來的人安心地回去，就覺得值得。', '忙起來連喝水都會忘記，這個要改。'],
    service: ['每天遇到的人都不一樣，這點我很喜歡。', '把一件小事做好，對方其實都感覺得到。', '站一整天腳會痠，但習慣就好。'],
    craft: ['老東西修好的時候，像幫它把故事接下去。', '手上的功夫急不得，慢慢磨才會好。', '每一件都不太一樣，所以不會膩。'],
    media: ['對著麥克風說話，其實是在跟一個一個的人聊天。', '選歌要看當天的天氣跟心情。', '收到聽眾的留言，會開心一整晚。'],
    nature: ['植物跟動物不會說話，要靠每天看才懂。', '天氣一變，工作內容就跟著變。', '在戶外工作，曬黑是一定的。'],
    free: ['時間自己安排，很自由，但也要很自律。', '不用打卡以後，反而更清楚自己想做什麼。', '家裡的事看起來小，做起來一整天就過了。'],
    univ: ['這學期的報告一個接一個，圖書館都快變成我家。', '選課的時候很興奮，期中就開始後悔。', '打工跟課業都要顧好，時間真的不夠用。']
  };
  D.workFact = ['我在{work}當{job}，做了好一陣子了。', '我是{job}，平常都在{work}那邊。', '我通常{a}點上班、{b}點下班，{off}休息。', '{work}那邊的事，問我就對了。'];
  D.workFree = ['我現在沒有固定上下班，時間都自己排。', '我的工作不用進辦公室，在哪裡都能做。'];
  // 話題：興趣
  D.hobby = {
    music: ['我最近一直重複聽同一張專輯，越聽越有味道。', '現場演出的鼓聲打在胸口的感覺，錄音沒辦法取代。', '心情不好的時候，我會戴上耳機走一段路。'],
    anime: ['這一季的新番我追了三部，每週都在等更新。', '愛看的角色出了新周邊，我忍了三天還是買了。', '好的動畫看完，會覺得自己也被鼓勵到。'],
    film: ['我習慣等片尾名單跑完才離開座位。', '有些電影在不同年紀看，感覺完全不一樣。', '最近看了一部很安靜的片，看完走路都變慢了。'],
    game: ['我最近卡在同一關三天了，不過快摸出規律了。', '跟朋友連線玩，輸了也好笑。', '老遊戲的音樂一響起來，整個人就回到小時候。'],
    board: ['桌遊最好玩的是看每個人露出本性。', '我家櫃子有一整排桌遊，就缺人來玩。', '規則越簡單的遊戲，越容易玩到停不下來。'],
    collect: ['收藏這件事，找的過程比擁有還有趣。', '我有一個小盒子，專門放路上撿到的特別東西。', '每樣收藏背後都有一個當時的故事。'],
    travel: ['我愛在陌生的地方迷路一下，會遇到沒想過的風景。', '旅行回來最想念的，通常是某一頓飯。', '光是把想去的地方排進行事曆，就開心了。'],
    photo: ['拍照讓我走路會抬頭看，會注意光從哪裡來。', '同一個街角，早上跟傍晚拍起來像兩個地方。', '我最愛拍大家沒在看鏡頭的時候。'],
    paint: ['畫畫的時候時間會不見，一抬頭天都黑了。', '顏色調不出來的時候，我就先去洗筆。', '我隨身帶一本小本子，看到什麼就畫兩筆。'],
    cook: ['做菜最療癒的是切菜的聲音。', '我最近在練一道湯，火候一直抓不準。', '同樣的食譜，每個人煮出來味道都不同，很有趣。'],
    fashion: ['衣服不用多，穿起來舒服、像自己最重要。', '我愛逛二手店，每一件都只有一件。', '配色想不出來的時候，就看看路上的人怎麼穿。'],
    tech: ['新出的裝置我都想拆開看看裡面長什麼樣子。', '科技最好的時候，是你根本沒發現它在幫你。', '我家裡有一半的東西可以用手機控制，另一半還在研究。'],
    read: ['我看書很慢，遇到好句子會停下來抄。', '睡前讀十頁，是我一天的收尾。', '書店的味道很好聞，我常進去站很久。'],
    sport: ['每天動一下，身體跟心情都會告訴你差別。', '跑步跑到後面，腦袋會變得很空，很舒服。', '我不求快，只求每次都有出門。'],
    garden: ['看植物冒新芽，比看什麼都有成就感。', '澆水不能照日子澆，要摸土才準。', '陽台上那幾盆，是我每天早上第一件事。'],
    pet: ['路上遇到貓，我都會蹲下來打招呼。', '動物很誠實，開不開心都寫在尾巴上。', '說是我在照顧牠們，其實是牠們在照顧我。'],
    craft: ['手作的東西有點歪也沒關係，那就是它的樣子。', '我做東西的時候不看時間，做完才發現餓了。', '把一條線慢慢變成一個形狀，很神奇。']
  };
  D.hobbyEnd = ['說到{like}，我可以講很久。', '你也對{like}有興趣嗎？改天可以一起研究。', '除了{like}，我還迷{like2}，不過那是另一個故事了。'];
  // 話題：城市消息（照所在的區、季節、天氣、平日假日）
  D.cityDist = {
    core: ['霓虹中心的樓越蓋越高，抬頭看脖子都痠。', '這一帶東西比較貴，但逛起來是真的過癮。', '下班時間空橋上都是人，像一條會發光的河。'],
    alley: ['舊巷的店都開很多年了，老闆記得每個人。', '夜市一開，整條巷子都是香味。', '這裡的房子舊歸舊，住起來很有人情味。'],
    academy: ['瀾核這邊走路的人，手上都拿著書或平板。', '大學附近的餐廳又便宜又大碗。', '天穹觀測站晚上開放的時候，隊伍會排很長。'],
    port: ['星港一到晚上就熱鬧起來，到處都有人在排演出。', '在這裡走路，常常聽到有人在練唱。', '劇院門口的海報一換，就知道新一季開始了。'],
    green: ['灰線這邊的時間，好像走得比較慢。', '舊車站那棟房子，每次經過都覺得它有話要說。', '這一區的店很怪，但怪得很有意思。'],
    sea: ['海堤的風一吹，煩惱會小一點。', '摩天輪晚上亮燈的時候，整個海面都是顏色。', '假日沙灘人很多，平日來才是內行。']
  };
  D.citySeason = {
    spring: ['春天各區的花都開了，市集也多了起來。', '最近早晚溫差大，很多人感冒。', '這個季節最適合走路，不冷也不熱。'],
    summer: ['夏天海堤那邊人擠人，要去得趁早。', '冰店門口最近都在排隊。', '晚上比較涼，夜市的人就多了。'],
    autumn: ['秋天各區開始掛起節慶的布置了。', '天氣涼了，熱食的攤子生意變好。', '傍晚的天空這陣子特別好看。'],
    winter: ['冬天街上的燈飾都亮起來了。', '這麼冷，大家都往室內跑。', '年底到了，路上的人看起來都在趕路。']
  };
  D.cityWx = {
    rain: ['下雨天輕軌特別擠，要早點出門。', '雨天外送的單會變多，過馬路要小心他們的車。'], storm: ['雷雨的日子，海堤那邊會先封起來。', '這種天氣很多店會提早打烊。'],
    fog: ['起霧的時候，灰線那邊特別有氣氛。', '霧大的日子，天台什麼都看不到。'], neon: ['霓虹夜的時候，街上拍照的人特別多。', '今晚各區的招牌都開到最亮，很值得走一圈。'],
    clear: ['天氣好的日子，Sky Garden 的長椅很搶手。', '這種晴天，沙灘那邊一定很多人。']
  };
  D.cityWeek = { day: ['平日的白天，街上比較好走。', '大家都在上班上課，店裡清閒一點。'], end: ['假日到處都是人，吃飯都要等。', '難得放假，很多人往海邊跑。'] };
  D.cityTip = ['{tipSpot}那邊很適合{tipDo}，有空可以去看看。', '想{tipDo}的話，我會去{tipSpot}。'];
  // 話題：近況
  D.recentMood = {
    happy: ['最近過得不錯，事情都還算順。', '這幾天睡得好，整個人都有精神。'], calm: ['最近沒什麼大事，平平順順的。', '日子照常過，這樣就很好。'],
    tired: ['最近比較累，想找一天什麼都不做。', '這陣子事情多，肩膀都硬了。'], worry: ['最近有件事讓我有點煩，不過會過去的。', '有些事還沒想清楚，先放著。'],
    excited: ['最近在期待一件事，想到就開心。', '我有個小計畫正在進行，成了再告訴你。']
  };
  D.recentNext = ['等一下{hm}左右，我要去{place}{doing}。', '我{hm}還要去{place}一趟。'];
  D.recentNone = ['今天接下來沒有別的安排，打算早點回家。', '等一下就直接回家了，今天想早點睡。'];
  D.recentOff = ['今天我休假，難得可以睡晚一點。', '今天不用上班，整個人都鬆下來了。'];
  D.recentOn = ['今天要上班到{b}點，下班才有自己的時間。', '今天是上班日，{b}點才收工。'];
  D.recentFriend = ['前幾天跟{friend}碰面，聽了不少{friendJob}的事。', '{friend}最近也很忙，我們說好過陣子再聚。', '我跟{friend}是老朋友了，改天介紹你們認識。'];
  D.recentBday = ['再過幾天就是我生日了，又老了一歲。', '我的生日快到了，今年想簡單過。'];
  // 話題：深談（好友以上）；每一題照個性分三種回答
  D.deepQ = ['你對未來有什麼期待？', '你覺得什麼才是幸福？', '你最重視什麼？', '你覺得人可以改變嗎？', '你有沒有後悔過什麼事？', '你最想完成的夢想是什麼？', '你怎麼看待孤單？', '你覺得友情最重要的是什麼？'];
  D.deepA = [
    ['我希望以後身邊還是這群人，吵吵鬧鬧的就好。', '我希望以後的自己，比現在更不容易慌。', '我想把現在手上的事做到自己滿意，再想下一步。'],
    ['我覺得幸福就是有人可以一起吃飯、一起笑。', '對我來說，幸福是安靜的晚上，沒有什麼事需要擔心。', '把日子過穩，偶爾有點小驚喜，就是幸福了。'],
    ['我最重視講義氣，答應的事就要做到。', '我最重視讓人安心，自己也安心。', '我最重視說到做到，還有把時間留給重要的人。'],
    ['當然會，我以前比現在衝動多了。', '我想會的，只是很慢，慢到自己都沒發現。', '習慣可以改，但要有理由，也要有人陪。'],
    ['有啊，有些話當時沒說出口，現在想起來還是可惜。', '我後悔過沒有早點開始做想做的事。', '後悔過，但那些事也讓我學會現在怎麼選。'],
    ['我想開一間大家都可以來坐的小店。', '我想有一天，能做出一件留得下來的東西。', '我的夢想不大，把一件事做到很熟、很好。'],
    ['一個人的時候我會打電話給朋友，哈，我不太耐得住。', '獨處其實不壞，像是把自己放回原位。', '孤單的時候我就去走路，走一走就好了。'],
    ['朋友就是不用常見面，但一叫就到。', '我覺得是可以安心沉默，不用找話講。', '友情最重要的是誠實，還有記得對方說過的話。']
  ];
  D.deepEnd = ['這些話我不常跟人說。', '跟你聊這個，心裡踏實多了。', '謝謝你問我，很少有人問這個。'];
  // 話題：回憶（只會提真的有的共同回憶）
  D.memory = ['還記得{mem}嗎？那天我到現在都記得。', '{mem}那次，回家以後我還在笑。', '我把{mem}的事寫在本子裡了。', '下次再像{mem}那樣聚一次吧。', '想到{mem}，就覺得認識你真好。', '{mem}那天的天氣，我都還記得。'];
  // 話題：校園（高中生）
  D.school = ['今天小考考得還可以，至少會寫的都寫了。', '下課十分鐘永遠不夠用。', '社團最近在準備成果發表，放學都留下來練習。', '我最愛的課是美術，最怕的是數學。', '今天便當有炸雞，是幸運的一天。', '老師說下週要交報告，我還沒開始。', '體育課跑操場，跑完大家都癱在地上。', '圖書館靠窗的位子很搶手，要早點去。', '同學借我的筆記，字寫得比課本還整齊。', '校慶快到了，班上在討論要擺什麼攤。', '段考前大家都說沒讀，結果分數都很高。', '放學跟同學走去車站的路上，是一天最輕鬆的時候。'];
  D.stuDaily = ['今天作業不多，寫完可以看一下書。', '等一下還要回家幫忙做晚餐。', '我跟同學來這裡找資料。', '假日我通常會來圖書館，比較安靜。', '零用錢要省著用，月底才不會沒錢買文具。', '家裡說天黑前要到家，我差不多要走了。'];
  // 話題：這個地方（照所在地點的性質）
  D.place = {
    eat: ['這家店的料理你覺得怎麼樣？我每次都點一樣的。', '這裡的招牌你一定要試試。'], cafe: ['這裡的咖啡香很讓人放鬆。', '我愛這裡的音樂，不吵。'],
    shop: ['你今天想找什麼？我可以幫你看看。', '最近有買到什麼不錯的東西嗎？'], walk: ['在這裡走一圈，心情會好很多。', '你看那邊的風景，今天特別清楚。'],
    exhibit: ['這次的展你最欣賞哪一件？', '我每次來，都會在同一件作品前面站很久。'], show: ['剛才那段演出你覺得怎麼樣？', '等一下的節目聽說很精彩。'],
    game: ['下一個想玩什麼？我可以陪你比一局。', '這台機器我小時候就在玩了。'], study: ['你最近在看什麼書？', '這裡很安靜，我們小聲一點。'],
    sport: ['你平常有在運動嗎？這裡的場地不錯。', '動完之後吹吹風，最舒服了。'], garden: ['這邊的花最近開得正好。', '聞到了嗎？是土跟葉子的味道。'],
    pet: ['你看那隻，是不是在看我們？', '這裡的小傢伙們，每隻個性都不一樣。'], office: ['這棟樓裡每個人走路都很快。', '這附近中午吃飯的選擇不多，我都自己帶。'],
    sea: ['你愛看海嗎？我每次看都看不膩。', '浪的聲音聽久了會想睡。'], home: ['今天的家事輪到誰了？', '冰箱裡的東西要記得寫名字喔。'],
    any: ['這附近我還算熟，想找什麼可以問我。', '每次經過這裡，都會發現一點新東西。']
  };
  // 送禮的反應
  D.giftLike = ['哇，是{gift}！你怎麼知道我想要這個，謝謝。', '{gift}！我會好好珍惜的，謝謝你。', '這個正合我意，謝謝，你真細心。', '太好了，{gift}我剛好用得到。', '收到{gift}，今天一整天都會很開心。', '你還記得我提過這個啊，謝謝。'];
  D.giftOk = ['謝謝你的{gift}，讓你破費了。', '{gift}啊，謝謝，我收下了。', '謝謝，你有這份心我就很高興。', '這個我會找機會用的，謝謝。', '謝謝你想到我。'];
  D.giftNo = ['呃……謝謝，不過{gift}我其實不太會用到。', '心意我收到了，只是這個我不太習慣。', '謝謝你，不過下次不用特地準備啦。', '這個……我先收著，謝謝。', '謝謝，只是老實說，我對這類東西比較沒興趣。'];
  // 邀約
  D.invYes = ['好啊，走吧。', '聽起來不錯，我正好有空。', '可以啊，我也正想找人一起。', '好，等我一下，馬上好。', '你開口我當然去。', '太好了，我今天剛好沒事。', '走，這個我有興趣。', '好啊，難得你開口。'];
  D.invNo = {
    work: ['我還在上班，走不開。{free}', '現在不行，工作還沒做完。{free}'], late: ['太晚了，我想早點休息，改天好嗎？', '今天有點累了，下次吧。'],
    wx: ['外面天氣不太好，改成室內的活動怎麼樣？', '這種天氣出去會淋濕，換個地方吧。'], lv: ['我們再多聊聊，熟一點再一起去吧。', '謝謝你找我，不過這個我想跟熟一點的朋友去。'],
    mood: ['今天心情有點悶，想自己待著，抱歉。', '今天沒什麼力氣出門，改天我再找你。'], busy: ['我等一下已經有安排了。{free}', '不巧，我待會有事。{free}'],
    sleep: ['對方已經休息了，明天再問吧。', '這個時間對方已經睡了。'], today: ['今天已經一起出去過了，留一點下次吧。', '今天夠盡興了，改天再約一次。']
  };
  D.invFree = ['大概{hm}以後就有空。', '{hm}之後可以。'];
  // 一起做的事：過程的描述
  D.actTell = {
    eat: ['你和{n}找了位子坐下，點了幾樣菜，邊吃邊聊。', '{n}把最後一塊推給你，說自己吃飽了。', '吃到一半，{n}講起最近遇到的趣事，你們笑到停不下來。'],
    cafe: ['你們各點了一杯，坐在靠窗的位子聊了很久。', '{n}攪著杯子，說起最近在想的事。'],
    walk: ['你和{n}沿著路慢慢走，沒有特別要去哪裡。', '走到一半，{n}停下來指給你看遠處的燈。', '風吹過來，{n}說這樣走一走舒服多了。'],
    shop: ['你們一家一家逛過去，{n}幫你看了好幾樣東西。', '{n}拿起一件商品研究了半天，最後還是放回去。'],
    exhibit: ['你和{n}一件一件慢慢看，偶爾交換一下想法。', '{n}在一件作品前站了很久，說它讓人想起以前的事。'],
    show: ['燈暗下來，你和{n}安靜地看完整場演出。', '散場的時候，{n}還在哼剛才的旋律。'],
    study: ['你們各自攤開書，安靜地讀了一陣子。', '{n}遇到不懂的地方問你，你們一起查了資料。'],
    sport: ['你和{n}一起動了一陣子，流了不少汗。', '{n}的體力比你想的還好，你差點跟不上。'],
    game: ['你們比了幾局，有輸有贏。', '{n}輸了不服氣，說下次一定要贏回來。'],
    board: ['你們攤開桌遊，{n}認真讀規則的樣子很好笑。', '最後一回合翻盤，{n}拍著桌子大笑。'],
    photo: ['你和{n}找了幾個角度，拍了不少照片。', '{n}看著螢幕裡的照片，說這張要洗出來。'],
    music: ['你們一人一邊耳機，把歌單輪了一遍。', '{n}說，以後聽到這首歌都會想起今天。'],
    cook: ['你和{n}分工，一個切菜一個顧火，廚房很熱鬧。', '菜端上桌，{n}嚐了一口，點點頭說不錯。', '{n}負責洗碗，你負責擦桌子，一下子就收拾好了。'],
    tidy: ['你和{n}把客廳整理了一遍，連沙發底下都掃了。', '{n}把雜物分成三堆：留著、送人、回收。']
  };
  // 主動聯絡
  D.msg = {
    bday: ['{me}，生日快樂！希望你今天過得開心。', '生日快樂，{me}。新的一歲也請多指教。', '今天是你的生日吧？生日快樂，記得吃點好吃的。'],
    mybday: ['今天是我生日，晚點如果有空，來{place}找我聊聊吧。', '偷偷跟你說，今天我生日。遇到的話請我喝杯飲料就好，哈。'],
    thanks: ['謝謝你昨天送的{gift}，我已經用上了。', '昨天的{gift}我放在最顯眼的地方，謝謝你。', '還在想昨天的{gift}，真的謝謝你。'],
    invite: ['我今天休假，{hm}左右會在{place}，有空的話過來找我吧。', '今天{hm}左右我會去{place}，要不要一起？', '難得有空，我{hm}打算去{place}走走，你要來嗎？', '今天{hm}我會在{place}，來的話跟我說一聲。'],
    miss: ['好一陣子沒看到你了，最近還好嗎？', '最近都沒遇到你，有空來{home}這邊坐坐。', '突然想到你，最近過得怎麼樣？'],
    hi: ['早安，今天也加油。', '今天天氣不錯，出門走走吧。', '今天記得早點休息。', '路過你常去的地方，想到你，打個招呼。'],
    room: ['我補了一些日用品，放在櫃子裡。', '家事記得喔，今天輪到你了。']
  };
  D.news = {
    food: ['店裡今天有新菜色，有空來試試。', '今天進了一批很新鮮的食材。'], retail: ['店裡今天到了新貨，先跟你說一聲。', '今天整理了櫥窗，路過可以看看。'],
    office: ['公司今天有個大案子過了，大家都鬆了一口氣。', '今天的會議提早結束，難得準時下班。'], creative: ['新作品剛完成，下次給你看。', '今天的提案過了，開心。'],
    stage: ['新的節目開始排練了，之後請你來看。', '今天彩排很順，大家都很有默契。'], tech: ['專案今天上線了，沒出什麼問題，謝天謝地。', '找了三天的錯，今天終於找到了。'],
    edu: ['今天有學生來謝謝我，開心了一整天。', '新學期的教材準備好了。'], care: ['今天診間很忙，提醒你最近也要注意保暖。', '最近感冒的人多，記得多喝水。'],
    service: ['今天遇到一位很有禮貌的客人，整天心情都好。', '今天的班很順，腳也沒那麼痠。'], craft: ['今天修好了一件老東西，很有成就感。', '新做的幾件東西上架了，有空來看。'],
    media: ['今晚的節目我選了幾首新歌，有空聽聽。', '今天錄音很順，一次就過。'], nature: ['今天園區有新的花開了。', '今天海的顏色特別漂亮，拍了照。'],
    free: ['今天把拖很久的事做完了，很輕鬆。', '今天接到一個有趣的案子。'], univ: ['期中報告終於交出去了！', '今天的課很有趣，下次說給你聽。']
  };
  // 請教
  D.teach = {
    cook: ['火候是關鍵，寧可小火慢慢來。', '調味要分次加，嚐過再決定。'], paint: ['先看大的明暗，細節最後再畫。', '顏色不要一次調太濃，疊上去比較有層次。'],
    music: ['節拍先穩，旋律才站得住。', '多聽不同的曲子，耳朵會自己進步。'], dance: ['動作先慢慢做對，再跟上音樂。', '重心放低一點，身體才穩。'],
    act: ['台詞不是背出來的，是聽對手說完才回的。', '先想清楚角色想要什麼，動作自然會出來。'], code: ['先把問題拆小，一次只解一個。', '看不懂的錯誤訊息，就一行一行讀。'],
    biz: ['先算成本，再談夢想。', '帳要每天記，月底才不會嚇一跳。'], photo: ['先看光，再決定站哪裡。', '多走兩步換個角度，畫面就不一樣了。'],
    lang: ['每天念一小段，比週末念三小時有用。', '不要怕說錯，說出口才會記得。'], garden: ['澆水前先摸土，乾了再澆。', '修剪要捨得，植物才長得好。'],
    design: ['留白也是設計的一部分。', '先問這個東西是給誰用的，再開始畫。'], craft: ['工具要順手，先把刀磨利。', '量兩次、剪一次，材料才不會浪費。']
  };
  D.teachLead = ['這個我可以教你一點。', '來，我做一次給你看。', '我當初也是這樣學的。'];
  // 交換聯絡方式
  D.swapYes = ['好啊，這是我的聯絡方式，有事隨時找我。', '當然可以，我也正想問你。', '好，我加你。之後有活動再跟你說。', '可以啊，不過我回訊息比較慢，別介意。'];
  D.swapNo = ['我們才剛認識，再多聊幾次吧。', '嗯……我不太習慣一下子就交換，下次好嗎？', '等熟一點再說吧，不好意思。'];
  // 同一個話題今天聊第二次
  D.again = ['這個剛剛聊過了，你還想聽啊？', '哈，今天這個話題我們講第二次了。', '再說下去我就要重複了。', '剛才說的差不多就是全部了。', '這件事今天先聊到這裡吧。', '你很捧場耶，不過我真的沒有新的可以說了。'];
  // 合租
  D.roomYes = ['一起住啊……好，房租跟家事我們講清楚就行。', '可以，我的租約正好快到期。先說好，各自的房間各自整理。', '好啊，有個室友互相照應也不錯。'];
  D.roomNo = ['我現在住得還算習慣，暫時不想搬。', '合租是大事，我們再熟一點再談吧。', '謝謝你問我，不過我比較習慣自己住。'];
  D.roomChore = ['{n}把客廳掃過了，垃圾也倒了。', '{n}洗了碗，流理台擦得很乾淨。', '{n}把陽台的衣服收進來摺好了。'];
  D.roomMine = ['你把今天輪到的家事做完了，{n}說了聲謝謝。', '你把地拖了一遍，{n}幫忙把椅子搬開。'];
  D.roomMiss = ['{n}在冰箱上貼了張便條：「家事要記得喔。」'];
  D.roomBuy = ['{n}補了一些日用品，放在櫃子裡。'];
  D.roomEnd = ['{n}把東西收好，搬回原本的住處。你們說好以後還是常聯絡。'];
  CORE.forEach(function (c) { D['own.' + c[0]] = c[19]; D['bio.' + c[0]] = [c[18]]; });
  // 全部的句子（測試用：數量、有沒有不該出現的字）
  function allTexts() {
    var out = [];
    (function walk(v) { if (typeof v === 'string') out.push(v); else if (Array.isArray(v)) v.forEach(walk); else if (isObj(v)) Object.keys(v).forEach(function (k) { walk(v[k]); }); })(D);
    return out;
  }

  D.invNo.pick = ['這個我不太拿手，換一個好不好？', '老實說我對這個沒什麼興趣，換別的吧。'];
  D.invNo.room = ['這個要住在一起才做得了吧。'];
  D.teachDone = ['今天教到這裡就好，一次學太多會亂掉。', '先把今天的練熟，下次再教你新的。'];
  D.roomAsk = ['要不要一起合租？房租和家事都分清楚。'];

  // ================= 組句子 =================
  function fill(t, v) { return String(t).replace(/\{(\w+)\}/g, function (m, k) { return v[k] != null ? String(v[k]) : ''; }); }
  function slotOf(h) { return h < 7 ? 0 : h < 11 ? 1 : h < 13 ? 2 : h < 17 ? 3 : h < 22 ? 4 : 5; }
  var WDN = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];
  function offText(p) { if (!p.off) return '不固定的日子'; return p.off.map(function (d) { return WDN[d]; }).join('和'); }
  function placeName(pos) { if (!pos || !pos.spot) return pos ? (DN[pos.dist] || '') + '的住處' : ''; var v = pos.venue ? W.venue(pos.venue) : null; return v && pos.venue !== 'home.rooms' ? String(v.name) : pos.spot; }
  function spotName(s) { if (!s || s.virt) return '靈網'; return s.atHome ? '你家' : (s.locName || ''); }
  function moodKey(p, s) { return moodOf(p, s.day, s.wx)[0]; }
  function isRoommate(p) { var x = data(); return !!(x.room && x.room.id === p.id); }
  function nextPlan(p, s) {
    var pl = planOf(p, s.day, String(s.wx || 'clear')), h = hourOf(s), cur = pl[h], i;
    for (i = h + 1; i < 24; i++) if (pl[i][2] && (pl[i][2] !== cur[2] || pl[i][0] !== cur[0])) return { h: i, spot: pl[i][2], doing: DOING[pl[i][0]] || '', kind: pl[i][0] };
    return null;
  }
  function freeFrom(p, s) {
    var c = W.cal(s.day), sh = shiftOf(p, c), h = hourOf(s);
    if (p.student) return 16;
    if (sh && h < sh[1]) return Math.min(24, sh[1]);
    return h + 1;
  }
  // 這次對話可以用的字（名字、工作、地點、喜好、回憶……）
  function varsOf(p, s, pos) {
    var c = W.cal(s.day), sh = p.sh || [0, 0], li = likesOf(p), mem = memOf(p.id), x = data(), pg = null, fr = p.fr && p.fr.length ? person(p.fr[0]) : null, wv = workVenue(p), nx = nextPlan(p, s);
    (x.pg || []).forEach(function (g) { if (g[0] === p.id) pg = g; });
    var tipSpot = '', tipDo = '';
    (function () {
      var k = p.li[hsh(p.id + '|tip|' + s.day) % p.li.length], t = INT[k] ? INT[k][1][0] : 'walk', a = SPOTS.filter(function (z) { return z.t.indexOf(t) >= 0; });
      if (a.length) { var z = a[hsh(p.id + '|tips|' + s.day) % a.length]; tipSpot = DN[z.d] + '的' + z.s; tipDo = DOING[t] || '走走'; }
    })();
    return {
      n: p.n, me: (s.me && s.me.name) || '你', job: p.job, work: wv ? String(wv.name) : (p.ws || (p.vname || '附近')), a: sh[0], b: sh[1], off: offText(p),
      intro: p.student ? '在附屬高中念書' : (p.sh || p.staff ? '在' + (wv ? String(wv.name) : (p.vname || p.ws || '這附近')) + '當' + p.job : '是' + p.job),
      like: li[0] || '散步', like2: li[1] || li[0] || '看書', mem: mem.length ? mem[mem.length - 1][1] : '', gift: pg ? pg[2] : '',
      place: placeName(pos), hm: nx ? W.hm(nx.h * 60) : '', doing: nx ? nx.doing : '', friend: fr ? fr.n : '', friendJob: fr ? fr.job : '',
      home: DN[p.home] || '', tipSpot: tipSpot, tipDo: tipDo, free: '', next: nx
    };
  }
  // 個性的口氣：開頭和收尾
  function voiced(p, s, k, line) {
    var v = D.voice[p.tr[0]] || D.voice.easy, h = hsh(p.id + '|v|' + s.day + '|' + k);
    if (h % 3 === 0) line = v.o[h % v.o.length] + line;
    return line;
  }
  function closer(p, s, k) { var v = D.voice[p.tr[1] || p.tr[0]] || D.voice.easy, h = hsh(p.id + '|c|' + s.day + '|' + k); return h % 2 ? v.c[h % v.c.length] : ''; }
  function pick(arr, seed) { return pk(arr, seed); }

  // 打招呼：時段、關係、天氣季節、記得的事、心情、生日、送過的禮物
  function greet(p, s, lv0) {
    var pos = posOf(p, s), V = varsOf(p, s, pos), c = W.cal(s.day), h = hourOf(s), seed = p.id + '|g|' + s.day + '|' + h, out = [], mk = moodKey(p, s);
    if (p.student) {
      out.push(fill(pick(D.gStu, seed), V));
      if (lv0 >= 2) out.push(pick(D.gTime[slotOf(h)], seed + 't'));
      return out;
    }
    var first = isRoommate(p) && s.atHome ? pick(D.gRoom, seed) : fill(pick(D.gLv[Math.min(5, lv0)], seed), V);
    out.push(lv0 === 0 ? first : pick(D.gTime[slotOf(h)], seed + 't') + first);
    var bday = s.me && Array.isArray(s.me.bday) && s.me.bday[0] === c.m && s.me.bday[1] === c.d;
    if (bday && lv0 >= 2) out.push(fill(pick(D.gBday, seed), V));
    else if (p.bday[0] === c.m && p.bday[1] === c.d && lv0 >= 1) out.push(pick(D.gMyBday, seed));
    else if (V.gift && lv0 >= 1) out.push(fill(pick(D.gThanks, seed), V));
    else if (V.mem && lv0 >= 2 && hsh(seed + 'm') % 2 === 0) out.push(fill(pick(D.gMem, seed), V));
    else if (pos.kind === 'work' && lv0 <= 1) out.push(pick(D.gWork, seed));
    else if (mk === 'tired' || mk === 'worry') out.push(pick(D.gMoodLow, seed));
    else if (mk === 'happy' || mk === 'excited') out.push(hsh(seed + 'h') % 2 ? pick(D.gMoodHigh, seed) : pick(D.gWx[s.wx] || D.gWx.clear, seed));
    else out.push(hsh(seed + 'w') % 2 ? pick(D.gWx[s.wx] || D.gWx.clear, seed) : pick(D.gSeason[c.season] || D.gSeason.spring, seed));
    return out;
  }

  // ================= 話題 =================
  // [鍵, 名稱, 要到哪個階段, 高中生能不能聊, 花幾分鐘, 關係增加 { fam, trust, sync, close }]
  var TOPICS = [
    ['daily', '日常', 1, 1, 5, { fam: 2 }], ['here', '這裡', 1, 1, 5, { fam: 2 }], ['work', '工作', 1, 0, 10, { fam: 2, trust: 1 }],
    ['school', '校園', 1, 2, 10, { fam: 2, trust: 1 }], ['hobby', '興趣', 1, 1, 10, { fam: 2, close: 1 }], ['city', '城市消息', 1, 0, 10, { fam: 1, trust: 1 }],
    ['recent', '近況', 2, 0, 10, { fam: 1, trust: 1, close: 1 }], ['memory', '回憶', 2, 0, 10, { close: 2, sync: 1 }], ['deep', '深談', 4, 0, 15, { trust: 2, close: 2 }]
  ];
  var TOPK = {}; TOPICS.forEach(function (t) { TOPK[t[0]] = t; });
  var ASK = {
    daily: ['今天過得如何？', '在忙什麼呢？', '今天還好嗎？'], work: ['工作還順利嗎？', '你平常都在做什麼？'], school: ['學校最近怎麼樣？', '最近功課多嗎？'],
    hobby: ['平常喜歡做什麼？', '最近迷上什麼？'], city: ['最近城裡有什麼消息？', '有沒有推薦的地方？'], recent: ['最近在忙什麼？', '週末有什麼安排？'],
    memory: ['還記得那次嗎？'], here: ['這裡怎麼樣？']
  };
  var HERE_ASK = { rain: '你有帶傘嗎？', eat: '這家店的料理如何？', show: '剛剛的演出好看嗎？', game: '下一個想玩什麼？', sea: '你喜歡海嗎？', study: '最近在看什麼書？', shop: '今天想買什麼？', exhibit: '這次的展怎麼樣？' };
  function hereTag(s) {
    var t = tagsAt(s.dist, s.locName);
    if (s.atHome) return 'home';
    var pref = ['eat', 'cafe', 'show', 'game', 'study', 'exhibit', 'shop', 'garden', 'pet', 'sport', 'walk', 'office'], i;
    for (i = 0; i < pref.length; i++) if (t.indexOf(pref[i]) >= 0) return s.dist === 'sea' && (pref[i] === 'walk' || pref[i] === 'sport') ? 'sea' : pref[i];
    return s.dist === 'sea' ? 'sea' : 'any';
  }
  // 話題能不能聊：'' 或原因
  function topicWhy(p, k, lv) {
    var t = TOPK[k]; if (!t) return '沒有這個話題';
    if (p.student ? t[3] === 0 : t[3] === 2) return '這個話題不適合';
    if (lv < t[2]) return LV[t[2]] + '以後';
    if (k === 'memory' && !memOf(p.id).length) return '還沒有共同回憶';
    return '';
  }
  function topicList(p, lv) { return TOPICS.filter(function (t) { return p.student ? t[3] !== 0 : t[3] !== 2; }).map(function (t) { return { k: t[0], n: t[1], why: topicWhy(p, t[0], lv) }; }); }
  // 某個話題的內容：[{ who: 'me' | 'npc', t }]
  function topicLines(p, k, s, lv) {
    var pos = posOf(p, s), V = varsOf(p, s, pos), seed = p.id + '|' + k + '|' + s.day, h = hourOf(s), c = W.cal(s.day), out = [], ask = pick(ASK[k] || ['嗯？'], seed + 'a'), a, b, q;
    function say(t) { if (t) out.push({ who: 'npc', t: t }); }
    if (k === 'here') { var ht = hereTag(s); ask = (s.wx === 'rain' || s.wx === 'storm') && !s.atHome ? HERE_ASK.rain : (HERE_ASK[ht] || ASK.here[0]); }
    if (k === 'deep') { q = (hsh(p.id + '|deep') + Math.floor(s.day / 3)) % D.deepQ.length; ask = D.deepQ[q]; }
    out.push({ who: 'me', t: ask });
    if (k === 'daily') {
      if (p.student) { say(pick(D.stuDaily, seed)); say(pick(D.daily[slotOf(h)], seed + 'd')); }
      else { say(voiced(p, s, k, pick(D.doing[pos.kind] || D.daily[slotOf(h)], seed))); say(pick(D.daily[slotOf(h)], seed + 'd')); }
    } else if (k === 'here') {
      var tg = hereTag(s);
      if ((s.wx === 'rain' || s.wx === 'storm') && !s.atHome) say(pick(D.rainAns, seed));
      say(voiced(p, s, k, pick(D.place[isRoommate(p) && s.atHome ? 'home' : tg] || D.place.any, seed + 'p')));
      if (!p.student && out.length < 3) say(pick(D.place.any, seed + 'q'));
    } else if (k === 'work') {
      if (p.sh || p.staff) { say(fill(pick(p.staff ? [D.workFact[0], D.workFact[1], D.workFact[3]] : D.workFact, seed), V)); }
      else say(pick(D.workFree, seed));
      a = p.own && p.own.length && hsh(seed + 'o') % 2 === 0 ? pick(p.own, seed + 'w') : pick(D.work[p.field] || D.work.service, seed + 'w');
      say(voiced(p, s, k, a));
    } else if (k === 'school') {
      say(pick(D.school, seed)); say(pick(D.school, seed + 'x') === out[out.length - 1].t ? pick(D.stuDaily, seed + 'y') : pick(D.school, seed + 'x'));
    } else if (k === 'hobby') {
      var hk = p.li[hsh(seed) % p.li.length];
      say(voiced(p, s, k, pick(D.hobby[hk] || D.hobby.read, seed + 'h')));
      if (!p.student) say(fill(pick(D.hobbyEnd, seed + 'e'), { like: INT[hk] ? INT[hk][0] : V.like, like2: INT[p.li[(p.li.indexOf(hk) + 1) % p.li.length]][0] }));
    } else if (k === 'city') {
      say(voiced(p, s, k, pick(D.cityDist[s.dist] || D.cityDist.core, seed)));
      b = hsh(seed + 'c') % 3;
      say(b === 0 ? pick(D.citySeason[c.season] || D.citySeason.spring, seed) : b === 1 ? pick(D.cityWx[s.wx] || D.cityWx.clear, seed) : pick(c.wd === 0 || c.wd === 6 ? D.cityWeek.end : D.cityWeek.day, seed));
      if (V.tipSpot) say(fill(pick(D.cityTip, seed + 't'), V));
    } else if (k === 'recent') {
      say(voiced(p, s, k, pick(D.recentMood[moodKey(p, s)] || D.recentMood.calm, seed)));
      var sh = shiftOf(p, c);
      if (p.sh) say(sh ? fill(pick(D.recentOn, seed), { b: sh[1] }) : pick(D.recentOff, seed));
      if (V.next) say(fill(pick(D.recentNext, seed + 'n'), { hm: W.hm(V.next.h * 60), place: V.next.spot, doing: V.next.doing }));
      else say(pick(D.recentNone, seed + 'n'));
      if (V.friend && hsh(seed + 'f') % 2 === 0) say(fill(pick(D.recentFriend, seed + 'f'), V));
      else {
        var soon = false, i; for (i = 1; i <= 7; i++) { var cc = W.cal(s.day + i); if (cc.m === p.bday[0] && cc.d === p.bday[1]) soon = true; }
        if (soon) say(pick(D.recentBday, seed + 'b'));
      }
    } else if (k === 'memory') {
      var mem = memOf(p.id);
      if (mem.length) { var mm = mem[hsh(seed + 'm') % mem.length][1]; say(fill(pick(D.memory, seed), { mem: mm })); }
    } else if (k === 'deep') {
      say(voiced(p, s, k, D.deepA[q][TGROUP[p.tr[0]] || 0]));
      say(pick(D.deepEnd, seed + 'e'));
    }
    var cl0 = k !== 'deep' && !p.student ? closer(p, s, k) : '';
    if (cl0 && out.length < 4) say(cl0);
    return out;
  }

  // ================= 跟市民互動（每一個都是一次結算） =================
  function bad(err) { return { ok: false, err: err || '沒有成功' }; }
  function near(p, s, venueId) {
    if (!p || !s || s.scr !== 'city') return false;
    var pos = posOf(p, s);
    if (!pos || pos.kind === 'sleep') return false;
    if (isRoommate(p) && s.atHome && (pos.spot === HOME || !pos.spot)) return true;
    if (s.virt) return false;
    if (venueId && pos.venue === venueId) return true;
    return !!pos.spot && pos.dist === s.dist && pos.spot === s.locName;
  }
  function todayHas(x, id, flag) { return String(x.tp[1][id] || '').indexOf(flag) >= 0; }
  function todayMark(x, id, flag) { var t = String(x.tp[1][id] || ''); if (t.indexOf(flag) < 0) x.tp[1][id] = (t + flag).slice(-40); }
  // 開口說話：第一次就是認識了（存起來、發 meet）；回傳 { lines, lv0 }
  function hello(p, s) {
    var x = data(s.day), r0 = recOf(x, p.id), lv0 = levelOf(r0), lines = greet(p, s, lv0);
    meet(p, s, x);
    if (!todayHas(x, p.id, 'h')) { todayMark(x, p.id, 'h'); bump(p.id, { fam: 1 }, '打招呼'); }
    else saveAll(false);
    return { lines: lines, lv0: lv0 };
  }
  var TCODE = { daily: 'a', here: 'b', work: 'w', school: 's', hobby: 'y', city: 'k', recent: 'r', memory: 'm', deep: 'd' };
  // 聊一個話題：今天第一次聊才有效果（花時間、心情、關係），同一個話題再聊只會換來一句「剛剛聊過了」
  function topic(id, k, opt) {
    var s = city(), p = person(id); opt = opt || {};
    if (!s) return bad('還沒進城');
    if (!p) return bad('找不到這個人');
    if (!opt.any && !near(p, s, opt.venue)) return bad(p.n + '不在你身邊');
    var x = data(s.day), r = recOf(x, p.id);
    if (!r || !r[0]) { hello(p, s); x = data(s.day); r = recOf(x, p.id); }
    var lv = levelOf(r), why = topicWhy(p, k, lv); if (why) return bad(why);
    if (todayHas(x, p.id, TCODE[k])) return { ok: true, again: true, lines: [{ who: 'npc', t: pick(D.again, p.id + '|again|' + s.day + '|' + k) }], gain: null };
    var t = TOPK[k], lines = topicLines(p, k, s, lv), fx = { min: t[4], mood: k === 'deep' ? 3 : moodKey(p, s) === 'happy' ? 2 : 1 };
    var res = W.apply(fx, '和' + p.n + '聊天', 'npc');
    if (!res.ok) return bad(res.err);
    x = data(s.day); todayMark(x, p.id, TCODE[k]);
    var g = bump(p.id, t[5], '聊' + t[1]);
    try { var L = lib(); if (L) L.stat.inc('npc.talk'); } catch (e) {}
    return { ok: true, again: false, lines: lines, gain: g, fx: fx };
  }

  // —— 送禮 ——
  function itemOf(id) { var C = G.NeonCatalog, it = C && C.get(id); return it ? { id: id, n: String(it.n), cat: String(it.cat || '') } : { id: id, n: (C && C.name(id)) || id, cat: '' }; }
  function giftReact(p, itemId) {
    var it = itemOf(itemId), t = it.n + ' ' + it.cat, i;
    for (i = 0; i < p.dl.length; i++) if (INT[p.dl[i]] && INT[p.dl[i]][2].test(t)) return 'no';
    if (p.lc.indexOf(it.cat) >= 0) return 'like';
    for (i = 0; i < p.li.length; i++) if (INT[p.li[i]] && INT[p.li[i]][2].test(t)) return 'like';
    return 'ok';
  }
  function giftWhy(p, s, itemId) {
    if (!s) return '還沒進城';
    if (p.student) return '對方還是學生，不收禮物';
    var x = data(s.day), r = recOf(x, p.id);
    if (!r || !r[0]) return '先打個招呼吧';
    if (!near(p, s)) return p.n + '不在你身邊';
    if (todayHas(x, p.id, 'g')) return '今天已經送過禮物了';
    if (itemId != null && !(((s.inv || {})[itemId]) > 0)) return '背包裡沒有這樣東西';
    return '';
  }
  function gift(id, itemId, opt) {
    var s = city(), p = person(id); opt = opt || {};
    if (!p) return bad('找不到這個人');
    var why = giftWhy(p, s, itemId); if (why && !(opt.any && why === p.n + '不在你身邊')) return bad(why);
    var it = itemOf(itemId), react = giftReact(p, itemId), inv = {}; inv[itemId] = -1;
    var res = W.apply({ inv: inv, min: 5, mood: react === 'like' ? 3 : react === 'ok' ? 1 : 0 }, '送' + it.n + '給' + p.n, 'npc');
    if (!res.ok) return bad(res.err);
    var x = data(s.day); todayMark(x, p.id, 'g');
    if (react !== 'no') { x.pg = x.pg.filter(function (g) { return g[0] !== p.id; }); x.pg.push([p.id, s.day, str(it.n, 12)]); if (x.pg.length > 12) x.pg.shift(); }
    var g = bump(p.id, react === 'like' ? { fam: 3, trust: 2, close: 3 } : react === 'ok' ? { fam: 2, trust: 1, close: 1 } : { fam: 1 }, '送禮');
    if (react === 'like') remember(p.id, '你送的' + it.n);
    try { var L = lib(); if (L) { L.stat.inc('npc.gift'); L.life.add('朋友', '第一次送禮物給新霓市的朋友：送' + p.n + it.n + '。', 'npc.first.gift'); } } catch (e) {}
    W.emit('npc.gift', { npc: p.id, item: itemId, react: react });
    var line = fill(pick(react === 'like' ? D.giftLike : react === 'ok' ? D.giftOk : D.giftNo, p.id + '|gift|' + s.day), { gift: it.n });
    return { ok: true, react: react, lines: [{ who: 'me', t: '送給你，' + it.n + '。' }, { who: 'npc', t: line }], gain: g };
  }

  // —— 邀約：一起做的事 ——
  // [名稱, 圖示, 分鐘, 基本花費（乘上當區物價）, 適合的地點標記, 戶外, 要到哪個階段, 動詞, 能開的時段, { 其他數值 }]
  var ACTS = {
    eat: ['一起吃飯', '🍜', 60, 90, ['eat'], 0, 2, '吃飯', [[11, 14], [17, 21]], { mood: 6, food: 30 }],
    cafe: ['一起喝杯飲料', '☕', 40, 45, ['cafe', 'eat'], 0, 2, '喝飲料', [[8, 21]], { mood: 5 }],
    walk: ['一起散步', '🚶', 40, 0, ['walk', 'garden', 'out'], 1, 2, '散步', [[6, 21]], { mood: 5, en: -3 }],
    shop: ['一起逛街', '🛍️', 60, 0, ['shop'], 0, 2, '逛街', [[10, 22]], { mood: 5, en: -3 }],
    study: ['一起讀書', '📚', 90, 0, ['study'], 0, 2, '讀書', [[8, 22]], { mood: 2, en: -4, skill: { lang: 6 } }],
    game: ['一起玩遊戲', '🎮', 60, 60, ['game'], 0, 2, '玩遊戲', [[10, 23]], { mood: 6 }],
    exhibit: ['一起看展', '🖼️', 75, 80, ['exhibit'], 0, 3, '看展', [[10, 19]], { mood: 6 }],
    show: ['一起看演出', '🎭', 120, 180, ['show'], 0, 3, '看演出', [[14, 23]], { mood: 8 }],
    sport: ['一起運動', '🏃', 60, 0, ['sport'], 1, 3, '運動', [[6, 20]], { mood: 5, en: -10 }],
    board: ['一起玩桌遊', '🎲', 90, 40, ['game', 'cafe', 'home'], 0, 3, '玩桌遊', [[10, 23]], { mood: 6 }],
    photo: ['一起拍照', '📷', 40, 0, ['walk', 'exhibit', 'garden', 'out'], 0, 3, '拍照', [[7, 19]], { mood: 5 }],
    music: ['一起聽音樂', '🎧', 45, 0, ['cafe', 'show', 'home'], 0, 3, '聽音樂', [[8, 23]], { mood: 5 }],
    cook: ['一起做飯', '🍳', 90, 120, ['home'], 0, 3, '做飯', [[10, 21]], { mood: 7, food: 35, skill: { cook: 6 } }],
    tidy: ['一起整理房間', '🧹', 45, 0, ['home'], 0, 3, '整理房間', [[8, 22]], { mood: 4, en: -5 }]
  };
  var ACTK = Object.keys(ACTS);
  var ACT_DISLIKE = { sport: 'sport', game: 'game', board: 'board', show: 'film', music: 'music', cook: 'cook', shop: 'fashion', exhibit: 'paint', photo: 'photo', study: 'read' };
  function placeTags(s, venueId) {
    var t = s.atHome ? ['home'] : tagsAt(s.dist, s.locName).slice(), v = venueId ? W.venue(venueId) : null;
    if (v) Object.keys(SUIT).forEach(function (k) { if (SUIT[k].test(vtext(v)) && t.indexOf(k) < 0) t.push(k); });
    if (!s.atHome && s.dist === 'sea' && t.indexOf('walk') < 0) t.push('walk');
    return t;
  }
  function actCost(k, s) { var a = ACTS[k], C = G.NeonCatalog, m = (C && C.MULT && C.MULT[s.dist]) || 1; return a[3] ? Math.max(1, Math.round(a[3] * m)) : 0; }
  // 這個地方、這個時間能不能一起做這件事（不看對方）：'' 或原因
  function actPlaceWhy(k, s, venueId) {
    var a = ACTS[k]; if (!a) return '沒有這種活動';
    var h = s.min / 60, okH = a[8].some(function (w) { return h >= w[0] && h < w[1]; }), t = placeTags(s, venueId);
    if (k === 'tidy' && !s.atHome) return '要在家裡';
    if (!a[4].some(function (g) { return t.indexOf(g) >= 0; })) return '這裡不適合';
    if (a[5] && (s.wx === 'rain' || s.wx === 'storm')) return '下雨天不適合';
    if (!okH) return '現在這個時間不適合';
    if (s.min + a[2] > 1440) return '今天來不及了';
    return '';
  }
  // 對方的狀況：'' 或拒絕的理由代號（sleep work busy today lv mood pick room student）
  function actNpcWhy(p, s, k) {
    var x = data(s.day), r = recOf(x, p.id), lv = levelOf(r), pos = posOf(p, s), a = ACTS[k];
    if (p.student) return 'student';
    if (!r || !r[0]) return 'lv';
    if (lv < a[6]) return 'lv';
    if (k === 'tidy' && !isRoommate(p)) return 'room';
    if (todayHas(x, p.id, 'i')) return 'today';
    if (pos.kind === 'sleep') return 'sleep';
    if (pos.kind === 'work' || pos.kind === 'school') return 'work';
    if (pos.kind === 'meet') return 'busy';
    if (ACT_DISLIKE[k] && p.dl.indexOf(ACT_DISLIKE[k]) >= 0) return 'pick';
    if (moodKey(p, s) === 'worry' && hsh(p.id + '|inv|' + s.day) % 3 === 0) return 'mood';
    if (hourOf(s) + 2 > p.bed) return 'late';
    return '';
  }
  // 可以邀約的活動清單：[{ k, n, icon, min, cost, why（地點、時間）, no（對方會怎麼回）, lvNeed }]
  function actList(id, s, venueId) {
    var p = person(id); s = s || city(); if (!p || !s) return [];
    return ACTK.filter(function (k) { return k !== 'tidy' || isRoommate(p); }).map(function (k) {
      var a = ACTS[k]; return { k: k, n: a[0], icon: a[1], min: a[2], cost: actCost(k, s), why: actPlaceWhy(k, s, venueId), lv: LV[a[6]], need: a[6] };
    });
  }
  function canReach(p, s, venueId) { var x = data(), r = recOf(x, p.id); return near(p, s, venueId) || (!!r && r[0] >= 2); }
  // 邀請一起做某件事：地點時間合適、對方答應，才結算（一次 W.pay：花費＋時間＋心情）；記一則共同回憶
  function invite(id, k, opt) {
    var s = city(), p = person(id); opt = opt || {};
    if (!s) return bad('還沒進城');
    if (!p) return bad('找不到這個人');
    if (p.student) return bad('對方還是學生，不能邀約');
    if (!ACTS[k]) return bad('沒有這種活動');
    if (!canReach(p, s, opt.venue)) return bad(p.n + '不在你身邊，也還沒有聯絡方式');
    var why = actPlaceWhy(k, s, opt.venue); if (why) return bad(why);
    var no = actNpcWhy(p, s, k), seed = p.id + '|inv|' + s.day + '|' + k, a = ACTS[k];
    if (no) {
      var line = fill(pick(D.invNo[no] || D.invNo.busy, seed), { free: fill(pick(D.invFree, seed), { hm: W.hm(freeFrom(p, s) * 60) }) });
      var alt = '';
      if (no === 'wx' || no === 'pick') ACTK.some(function (k2) { if (k2 !== k && !actPlaceWhy(k2, s, opt.venue) && !actNpcWhy(p, s, k2)) { alt = ACTS[k2][0]; return true; } return false; });
      if (no === 'lv') line = pick(D.invNo.lv, seed);
      return { ok: false, refused: no, err: line, alt: alt, lines: [{ who: 'npc', t: line + (alt ? '要不要改成' + alt + '？' : '') }] };
    }
    var cost = actCost(k, s), ex = {}, key; for (key in a[9]) if (has(a[9], key)) ex[key] = a[9][key];
    ex.min = a[2];
    var res = W.pay(cost, a[0] + '（和' + p.n + '）', ex, 'npc');
    if (!res.ok) return bad(res.err);
    var x = data(s.day); todayMark(x, p.id, 'i');
    var g = bump(p.id, { fam: 3, trust: 2, sync: 4, close: 3 }, a[0]);
    var where = s.atHome ? '家裡' : (opt.venue && W.venue(opt.venue) ? String(W.venue(opt.venue).name) : s.locName), memo = '一起在' + where + a[7];
    remember(p.id, memo);
    var tell = (D.actTell[k] || D.actTell.walk).map(function (t) { return fill(t, { n: p.n }); }), tl = [];
    var i1 = hsh(seed) % tell.length, i2 = (i1 + 1) % tell.length;   // 兩段照原本的先後順序
    tl.push(tell[Math.min(i1, i2)]); if (tell.length > 1) tl.push(tell[Math.max(i1, i2)]);
    try {
      var L = lib();
      if (L) {
        L.stat.inc('npc.outing');
        L.life.add('朋友', '第一次和' + p.n + a[0].slice(2) + '。', 'npc.out.' + p.id);
        if (k === 'photo') L.album.add({ n: str('和' + p.n + '的合照', 20), where: str(where, 16), who: p.n });
      }
    } catch (e) {}
    W.emit('npc.outing', { npc: p.id, act: k, venue: opt.venue || null, cost: cost });
    return { ok: true, act: k, cost: cost, memo: memo, story: tl, lines: [{ who: 'npc', t: pick(D.invYes, seed) }], gain: g };
  }

  // —— 交換聯絡方式（熟悉度夠了才會答應） ——
  var SWAP_FAM = 18;
  function swapWhy(p, s) {
    if (!s) return '還沒進城';
    if (p.student) return '對方還是學生';
    var x = data(s.day), r = recOf(x, p.id);
    if (!r || !r[0]) return '先打個招呼吧';
    if (r[0] >= 2) return '已經有聯絡方式了';
    if (!near(p, s)) return p.n + '不在你身邊';
    if (todayHas(x, p.id, 'c')) return '今天問過了';
    return '';
  }
  function swap(id) {
    var s = city(), p = person(id); if (!p) return bad('找不到這個人');
    var why = swapWhy(p, s); if (why) return bad(why);
    var x = data(s.day), r = recOf(x, p.id), seed = p.id + '|swap|' + s.day;
    todayMark(x, p.id, 'c');
    if (r[1] < SWAP_FAM) { saveAll(false); return { ok: false, refused: 'lv', err: pick(D.swapNo, seed), lines: [{ who: 'npc', t: pick(D.swapNo, seed) }] }; }
    var res = W.apply({ min: 2 }, '和' + p.n + '交換聯絡方式', 'npc');
    if (!res.ok) return bad(res.err);
    x = data(s.day); r = recOf(x, p.id); r[0] = 2; saveAll(false);
    try { var L = lib(); if (L) L.life.add('朋友', '和' + p.n + '交換了聯絡方式。', 'npc.first.contact'); } catch (e) {}
    W.emit('npc.contact', { npc: p.id });
    return { ok: true, lines: [{ who: 'npc', t: pick(D.swapYes, seed) }] };
  }

  // —— 請教（有專長的人一天教一次；全部加起來一天最多 3 次） ——
  function teachWhy(p, s) {
    if (!s) return '還沒進城';
    if (p.student) return '對方還是學生';
    if (!p.skill || !SKN[p.skill]) return '沒有可以教的專長';
    var x = data(s.day), r = recOf(x, p.id);
    if (!r || !r[0] || levelOf(r) < 2) return '熟人以後';
    if (!near(p, s)) return p.n + '不在你身邊';
    if (todayHas(x, p.id, 't')) return '今天已經請教過了';
    if (Array.isArray(x.tc) && x.tc[0] === s.day && x.tc[1] >= TEACH_DAY) return '今天學夠多了';
    if (s.min + 30 > 1440) return '今天來不及了';
    return '';
  }
  function teach(id) {
    var s = city(), p = person(id); if (!p) return bad('找不到這個人');
    var why = teachWhy(p, s); if (why) return bad(why);
    var x = data(s.day), r = recOf(x, p.id), sk = {}, xp = TEACH_XP + Math.min(6, Math.floor(r[3] / 15)); sk[p.skill] = xp;
    var res = W.apply({ min: 30, en: -3, skill: sk }, '向' + p.n + '請教' + SKN[p.skill], 'npc');
    if (!res.ok) return bad(res.err);
    x = data(s.day); r = recOf(x, p.id); todayMark(x, p.id, 't');
    if (!Array.isArray(x.tc) || x.tc[0] !== s.day) x.tc = [s.day, 0];
    x.tc[1]++; r[11] = (r[11] || 0) + 1;
    var g = bump(p.id, { trust: 2, sync: 2 }, '請教');
    if (r[11] === MENTOR) { try { var L = lib(); if (L) L.life.add('朋友', '跟著' + p.n + '學' + SKN[p.skill] + '，學了好一陣子。', 'npc.mentor.' + p.id); } catch (e) {} }
    var seed = p.id + '|teach|' + s.day;
    return { ok: true, skill: p.skill, xp: xp, lines: [{ who: 'me', t: '可以教我一點' + SKN[p.skill] + '嗎？' }, { who: 'npc', t: pick(D.teachLead, seed) + pick(D.teach[p.skill], seed + 's') }], gain: g };
  }

  // —— 合租（成年的好友才可以；各自的房間、家事輪流、生活用品每週分攤） ——
  var ROOM_TRUST = 50, SHARE_BASE = 160;
  function roomWhy(p, s) {
    if (!s) return '還沒進城';
    if (!adultMe(s)) return '成年以後才能合租';
    if (!p.adult || p.student) return '對方還沒成年';
    if (p.staff) return '對方的住處不方便';
    var x = data(s.day), r = recOf(x, p.id);
    if (x.room) return x.room.id === p.id ? '你們已經是室友了' : '你已經有室友了';
    if (!r || levelOf(r) < 4) return '好友以後';
    if (r[2] < ROOM_TRUST) return '信任還不夠';
    if (x.cd > s.day) return '剛談過，過幾天再說';
    if (!near(p, s)) return p.n + '不在你身邊';
    return '';
  }
  function roomPropose(id) {
    var s = city(), p = person(id); if (!p) return bad('找不到這個人');
    var why = roomWhy(p, s); if (why) return bad(why);
    var x = data(s.day), seed = p.id + '|room|' + s.day;
    if (p.age >= 65 || hsh(p.id + '|room') % 4 === 0) { x.cd = s.day + 7; saveAll(false); return { ok: false, refused: 'no', err: pick(D.roomNo, seed), lines: [{ who: 'npc', t: pick(D.roomNo, seed) }] }; }
    var res = W.apply({ min: 30 }, '和' + p.n + '談合租', 'npc');
    if (!res.ok) return bad(res.err);
    x = data(s.day); x.room = { id: p.id, since: s.day, ch: 0, buy: 0 };
    saveAll(false);
    remember(p.id, '說好一起合租');
    try { var L = lib(); if (L) L.life.add('住所', '和' + p.n + '開始合租，房間各自一間，家事輪流做。', 'npc.room.' + p.id); } catch (e) {}
    W.emit('npc.room', { npc: p.id, on: true });
    return { ok: true, lines: [{ who: 'me', t: pick(D.roomAsk, seed) }, { who: 'npc', t: pick(D.roomYes, seed) }] };
  }
  function roomStatus() {
    var s = city(), x = data(), rm = x.room, p = rm ? person(rm.id) : null; if (!rm || !p) return null;
    var day = s ? s.day : 0, dist = (s && s.homeDist) || p.home, C = G.NeonCatalog, m = (C && C.MULT && C.MULT[dist]) || 1;
    return { id: p.id, n: p.n, since: rm.since, choreToday: rm.ch === day, shareDue: !rm.buy || day - rm.buy >= 7, nextShare: rm.buy ? rm.buy + 7 : day, share: Math.max(1, Math.round(SHARE_BASE * m / 2)) };
  }
  function roomChore() {
    var s = city(), st = roomStatus(); if (!s || !st) return bad('你現在沒有室友');
    if (st.choreToday) return bad('今天的家事做完了');
    if (!s.atHome) return bad('要在家裡才能做家事');
    if (s.min + 30 > 1440) return bad('今天來不及了');
    var p = person(st.id), res = W.apply({ min: 30, en: -4, mood: 2 }, '和室友分擔家事', 'npc'); if (!res.ok) return bad(res.err);
    var x = data(s.day); x.room.ch = s.day; saveAll(false);
    var g = bump(p.id, { sync: 2, trust: 1 }, '家事');
    return { ok: true, lines: [{ who: 'npc', t: fill(pick(D.roomMine, p.id + '|ch|' + s.day), { n: p.n }) }], gain: g };
  }
  // 每週一次：一起買生活用品，各付一半（拿到真的日用品）
  var SHARE_INV = { 'daily.tissue': 1, 'daily.trashbag': 1, 'cvs.water': 2 };
  function roomShare() {
    var s = city(), st = roomStatus(); if (!s || !st) return bad('你現在沒有室友');
    if (!st.shareDue) return bad('這週已經分攤過了');
    var p = person(st.id), inv = {}, k; for (k in SHARE_INV) if (has(SHARE_INV, k)) inv[k] = SHARE_INV[k];
    var res = W.pay(st.share, '和室友分攤生活用品', { inv: inv, min: 15 }, 'npc'); if (!res.ok) return bad(res.err);
    var x = data(s.day); x.room.buy = s.day; saveAll(false);
    bump(p.id, { trust: 1 }, '分攤');
    return { ok: true, cost: st.share, lines: [{ who: 'npc', t: fill(pick(D.roomBuy, p.id + '|buy|' + s.day), { n: p.n }) }] };
  }
  function roomEnd() {
    var s = city(), st = roomStatus(); if (!s || !st) return bad('你現在沒有室友');
    var p = person(st.id), x = data(s.day); x.room = null; x.cd = s.day + 7; saveAll(false);
    try { var L = lib(); if (L) L.life.add('住所', '和' + p.n + '結束合租，說好以後還是常聯絡。', 'npc.roomend.' + p.id + '.' + s.day); } catch (e) {}
    W.emit('npc.room', { npc: p.id, on: false });
    return { ok: true, lines: [{ who: 'npc', t: fill(pick(D.roomEnd, p.id), { n: p.n }) }] };
  }

  // ================= 每天早上：很久沒聯絡的慢慢淡掉、市民主動傳訊息 =================
  function deliver(x, p, s, kind, text) {
    x.inbox.push([s.day, p.id, kind, str(text, 80), 0]);
    while (x.inbox.length > INBOX) x.inbox.shift();
    var r = recOf(x, p.id); if (r) r[12] = s.day;
    try { var P = G.NeonPhone; if (P && typeof P.notify === 'function') P.notify({ app: 'message', text: p.n + '：' + text, key: 'npc.' + p.id + '.' + s.day }); } catch (e) {}
    W.emit('npc.msg', { npc: p.id, text: text, kind: kind });
  }
  function onDay(s) {
    if (!s || s.scr !== 'city') return;
    var x = data(s.day); if (x.n >= s.day) return;
    x.n = s.day;
    var c = W.cal(s.day), cand = [];
    Object.keys(x.r).forEach(function (id) {
      var r = recOf(x, id), p = person(id); if (!r || !r[0] || !p) return;
      // 很久沒互動（14 天以上）：每 3 天熟悉、親近各退 1，不會退過已經到達的階段
      if (s.day - r[5] >= NEGLECT && s.day - r[10] >= DECAY_EVERY) { r[1] = Math.max(r[6], r[1] - 1); r[4] = Math.max(r[9], r[4] - 1); r[10] = s.day; }
      if (r[0] < 2 && !(x.room && x.room.id === id)) return;
      if (p.student || r[12] === s.day - 1) return;
      var lv = levelOf(r), V = null, seed = id + '|msg|' + s.day, myb = s.me && Array.isArray(s.me.bday) && s.me.bday[0] === c.m && s.me.bday[1] === c.d;
      function vv() { if (!V) V = varsOf(p, s, posOf(p, s)); return V; }
      if (myb && lv >= 3) cand.push([9, p, 'bday', function () { return fill(pick(D.msg.bday, seed), vv()); }]);
      else if (p.bday[0] === c.m && p.bday[1] === c.d && lv >= 3) cand.push([8, p, 'mybday', function () { var pl = planOf(p, s.day, String(s.wx || 'clear')), h, sp = ''; for (h = 12; h < 22 && !sp; h++) if (pl[h][2]) sp = pl[h][2]; return fill(pick(D.msg.mybday, seed), { place: sp || DN[p.home] }); }]);
      else if (x.pg.some(function (g) { return g[0] === id && g[1] === s.day - 1; })) cand.push([7, p, 'thanks', function () { var gg = ''; x.pg.forEach(function (g) { if (g[0] === id) gg = g[2]; }); return fill(pick(D.msg.thanks, seed), { gift: gg }); }]);
      else if (x.room && x.room.id === id && x.room.ch && s.day - x.room.ch >= 3) cand.push([6, p, 'room', function () { return fill(pick(D.roomMiss, seed), { n: p.n }); }]);
      else if (lv >= 3 && !shiftOf(p, c) && hsh(seed) % 3 === 0) {
        var pl = planOf(p, s.day, String(s.wx || 'clear')), h, hit = null;
        for (h = 10; h < 21 && !hit; h++) if (pl[h][2] && pl[h][0] !== 'meet' && pl[h][0] !== 'work') hit = [h, pl[h][1], pl[h][2]];
        if (hit) cand.push([5, p, 'invite', function () { return fill(pick(D.msg.invite, seed), { hm: W.hm(hit[0] * 60), place: DN[hit[1]] + '的' + hit[2] }); }]);
      } else if (memOf(id).length && s.day - r[5] >= 10 && hsh(seed) % 2 === 0) cand.push([4, p, 'miss', function () { return fill(pick(D.msg.miss, seed), vv()); }]);
      else if (lv >= 2 && hsh(seed) % 5 === 0) cand.push([3, p, 'news', function () { return pick(D.news[p.field] || D.news.service, seed); }]);
      else if (lv >= 4 && hsh(seed) % 4 === 1) cand.push([2, p, 'hi', function () { return pick(D.msg.hi, seed); }]);
    });
    cand.sort(function (a, b) { return b[0] - a[0] || scoreOf(recOf(x, b[1].id)) - scoreOf(recOf(x, a[1].id)) || (a[1].id < b[1].id ? -1 : 1); });
    cand.slice(0, 2).forEach(function (cd) { deliver(x, cd[1], s, cd[2], cd[3]()); });
    x.pg = x.pg.filter(function (g) { return s.day - g[1] <= 3; });
    saveAll(false);
  }
  function inbox() { var x = data(); return x.inbox.map(function (m) { var p = person(m[1]); return { day: m[0], npc: m[1], n: p ? p.n : '', kind: m[2], text: m[3], read: !!m[4] }; }).reverse(); }
  function unread() { var s = city(); if (!s) return 0; var n = 0; data().inbox.forEach(function (m) { if (!m[4]) n++; }); return n; }
  function markRead() { var x = data(), ch = false; x.inbox.forEach(function (m) { if (!m[4]) { m[4] = 1; ch = true; } }); if (ch) saveAll(false); }

  // ================= 對外：位置、員工、座位 =================
  function artOf(p) { if (p.student) return '🎒'; if (p.age >= 62) return p.gk === 'f' ? '👵' : '👴'; return p.gk === 'f' ? '👩' : '👨'; }
  function locFor(v, s) { return multi(v) ? { dist: s.dist, spot: s.locName || '' } : { dist: v.dist, spot: String((v.near || [])[0] || '') }; }
  function out1(p, pos, role) { var o = withPos(p, pos || { kind: 'home', dist: p.home, spot: '', venue: null, doing: '' }, role); o.art = artOf(p); return o; }
  function at(venueId, snap) {
    var s = snap || city(); if (!s || s.scr !== 'city') return [];
    var v = W.venue(venueId); if (!v) return [];
    var loc = locFor(v, s), idx = idxOf(s), site = siteOf(v, loc.dist, loc.spot), out = [], seen = {};
    seatsOf(v, loc.dist, loc.spot, idx);
    staffOn(v, loc.dist, loc.spot, idx.day, idx.hour).forEach(function (x) {
      if (seen[x.p.id]) return; seen[x.p.id] = 1;
      out.push(out1(x.p, { kind: 'work', dist: loc.dist, spot: loc.spot, venue: v.id, doing: DOING.work }, x.role));
    });
    (idx.by[site] || []).forEach(function (id) {
      var p = BYID[id], pos = idx.pos[id]; if (!p || seen[id]) return; seen[id] = 1;
      out.push(out1(p, pos, pos.kind === 'work' ? p.job : p.student && pos.kind === 'school' ? '學生' : custRole(v)));
    });
    return out;
  }
  function where(id, snap) {
    var s = snap || city(), p = person(id); if (!s || !p) return null;
    var pos = posOf(p, s); if (!pos) return null;
    return { dist: pos.dist, spot: pos.spot || '', venue: pos.venue || null, doing: pos.doing || '', kind: pos.kind, seat: pos.seat || null, text: placeText(pos) };
  }
  function staff(venueId, role, snap) {
    var s = snap || city(), v = W.venue(venueId); if (!s || !v) return null;
    var loc = locFor(v, s), h = hourOf(s), list = staffOn(v, loc.dist, loc.spot, s.day, h), hit = null, defs = staffDefs(v);
    role = role == null ? '' : String(role);
    list.forEach(function (x) { if (!hit && (!role || x.role === role)) hit = x; });
    if (!hit && role && !defs.some(function (d) { return d.role === role; }) && !CUST.test(role)) hit = list[0] || null;
    if (hit) return out1(hit.p, { kind: 'work', dist: loc.dist, spot: loc.spot, venue: v.id, doing: DOING.work }, hit.role);
    if (role && CUST.test(role)) return null;
    var idx = idxOf(s), site = siteOf(v, loc.dist, loc.spot), w = null;
    (idx.by[site] || []).forEach(function (id) { if (!w && idx.pos[id].kind === 'work') w = id; });
    return w ? out1(BYID[w], idx.pos[w], BYID[w].job) : null;
  }
  function seatTaken(code, snap, seats) {
    var s = snap || city(), o = W.obj(code); if (!s || !o) return null;
    var v = W.venue(o.v); if (!v) return null;
    var loc = locFor(v, s), idx = idxOf(s), map = seatsOf(v, loc.dist, loc.spot, idx), who = map[code] || [], n = Math.floor(Number(seats != null ? seats : o.seats) || 0);
    if (n > 0 && who.length >= n) return out1(BYID[who[0]], idx.pos[who[0]]);
    return null;
  }
  function byRole(venueId, snap) {
    var s = snap || city(), v = W.venue(venueId), out = {}; if (!v) return out;
    var loc = s ? locFor(v, s) : { dist: v.dist === '*' ? '' : v.dist, spot: String((v.near || [])[0] || '') }, ro = staffRoster(v, loc.dist, loc.spot);
    Object.keys(ro).forEach(function (k) { out[k] = ro[k].map(function (e) { var o = out1(e.p, null, k); o.shift = e.sh ? e.sh.slice() : null; o.cover = !e.sh; return o; }); });
    POP.forEach(function (p) { var wv = p.ws ? workVenue(p) : null; if (wv && wv.id === v.id) { (out[p.job] = out[p.job] || []).push((function () { var o = out1(p, null, p.job); o.shift = p.sh ? p.sh.slice() : null; return o; })()); } });
    return out;
  }
  function all() { return POP.map(function (p) { return out1(p, null, ''); }); }
  function getOne(id) { var p = person(id); return p ? out1(p, null, '') : null; }
  function nameOf(id) { var p = person(id); if (p) return p.n; var x = null; try { x = RS().get().st[id]; } catch (e) { x = null; } return ''; }
  function lookOf(id) { var p = person(id); if (!p) return null; var l = p.look; return { skin: l.skin, hair: l.hair, top: l.top, tone: l.tone, style: l.style, skirt: l.skirt }; }

  // ================= 畫面 =================
  var CSS = [
    '.nnp-top{display:flex;gap:12px;align-items:center;margin:2px 2px 8px}',
    '.nnp-av{flex:none;width:64px;height:64px;border-radius:20px;overflow:hidden;box-shadow:inset 0 0 0 1px rgba(255,255,255,.16)}',
    '.nnp-av svg{display:block;width:100%;height:100%}',
    '.nnp-meta{min-width:0;flex:1;font-size:12.5px;line-height:19px;color:#A9B3D8}',
    '.nnp-meta b{display:block;color:#F2F4FF;font-size:14px;line-height:21px;font-weight:700}',
    '.nnp-log{display:flex;flex-direction:column;gap:7px;margin:6px 0 8px}',
    '.nnp-b{max-width:86%;padding:9px 13px;border-radius:18px;font-size:14px;line-height:22px;color:#E9ECFF;word-break:break-word}',
    '.nnp-b.npc{align-self:flex-start;background:rgba(255,255,255,.075);box-shadow:inset 0 0 0 1px rgba(190,200,255,.14);border-top-left-radius:6px}',
    '.nnp-b.me{align-self:flex-end;background:linear-gradient(110deg,rgba(255,79,216,.34),rgba(65,232,255,.26));border-top-right-radius:6px}',
    '.nnp-b.sys{align-self:center;max-width:100%;background:none;color:#8F98BE;font-size:12px;line-height:18px;padding:0 8px;text-align:center}',
    '.nnp-b.tell{align-self:stretch;max-width:100%;background:rgba(143,246,255,.06);color:#CFE9F2;font-size:13.5px;border-radius:14px}',
    '.nnp-sec{font-size:11px;letter-spacing:.2em;color:#8FF6FF;margin:14px 2px 6px;font-weight:700}',
    '.nnp-chips{display:flex;flex-wrap:wrap;gap:8px;margin:4px 0 6px}',
    '.nnp-chip{min-height:44px;padding:0 15px;border-radius:22px;border:0;font:inherit;font-size:14px;color:#E6E9FF;background:rgba(255,255,255,.07);box-shadow:inset 0 0 0 1px rgba(200,210,255,.2);cursor:pointer}',
    '.nnp-chip.on{color:#fff;background:linear-gradient(110deg,rgba(255,79,216,.5),rgba(65,232,255,.38));box-shadow:inset 0 0 0 1px rgba(255,255,255,.34)}',
    '.nnp-chip.done{color:#8F98BE}',
    '.nnp-chip[disabled]{opacity:.42;cursor:default}',
    '.nnp-chip small{font-size:11px;color:#9AA3C6;margin-left:4px}',
    '.nnp-rel{display:grid;grid-template-columns:40px 1fr 28px;gap:7px 8px;align-items:center;font-size:12px;color:#A9B3D8;margin:4px 2px 2px}',
    '.nnp-rel span:nth-child(3n){text-align:right;color:#DDE2FF}',
    '.nnp-tags{margin:4px 0 2px}',
    '.nnp-tag{display:inline-block;padding:2px 9px;border-radius:10px;font-size:11.5px;line-height:18px;background:rgba(143,246,255,.12);color:#8FF6FF;margin:2px 4px 2px 0}',
    '.nnp-mem{font-size:13px;line-height:20px;color:#DDE2FF;margin:6px 2px;padding-left:10px;border-left:2px solid rgba(255,79,216,.55)}',
    '.nnp-mem i{display:block;font-style:normal;font-size:11px;color:#8F98BE}',
    '.nnp-msg{font-size:13px;line-height:20px;color:#DDE2FF;margin:6px 0;padding:9px 12px;border-radius:14px;background:rgba(255,255,255,.05)}',
    '.nnp-msg b{color:#8FF6FF;font-weight:700;margin-right:6px}',
    '.nnp-msg.new{box-shadow:inset 0 0 0 1px rgba(255,79,216,.5)}',
    '.nnp-rows{display:flex;flex-direction:column;gap:8px}'
  ].join('\n');
  function css() { if (!HAS_DOC || document.getElementById('nnp-css')) return; var st = document.createElement('style'); st.id = 'nnp-css'; st.textContent = CSS; (document.head || document.documentElement).appendChild(st); }
  // 頭像：照外觀參數畫的小 SVG（每個人固定）
  function avatar(p) {
    var l = p.look, sk = SKINS[l.skin] || SKINS[1], hr = l.hair, tp = l.top, tn = l.tone, st = l.style, hair = '';
    if (st === 'long') hair = '<path d="M17 30c0-11 7-18 15-18s15 7 15 18v16h-6V32H23v14h-6z" fill="' + hr + '"/>';
    else if (st === 'mid') hair = '<path d="M18 31c0-11 6-17 14-17s14 6 14 17v6h-5v-7H23v7h-5z" fill="' + hr + '"/>';
    else if (st === 'bun') hair = '<circle cx="32" cy="11" r="6" fill="' + hr + '"/><path d="M19 29c0-9 6-15 13-15s13 6 13 15c-4-4-9-6-13-6s-9 2-13 6z" fill="' + hr + '"/>';
    else if (st === 'pony') hair = '<path d="M44 22c6 4 7 12 4 18-1-6-3-10-6-12z" fill="' + hr + '"/><path d="M19 29c0-9 6-15 13-15s13 6 13 15c-4-4-9-6-13-6s-9 2-13 6z" fill="' + hr + '"/>';
    else if (st === 'buzz') hair = '<path d="M20 27c0-8 5-13 12-13s12 5 12 13c-3-3-8-5-12-5s-9 2-12 5z" fill="' + hr + '" opacity=".85"/>';
    else hair = '<path d="M19 28c0-9 6-15 13-15s13 6 13 15c-3-2-6-4-9-4l-4-3-3 3c-4 0-7 2-10 4z" fill="' + hr + '"/>';
    return '<svg viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="g' + hsh(p.id) % 99991 + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + tn + '" stop-opacity=".55"/><stop offset="1" stop-color="#1a1240"/></linearGradient></defs>' +
      '<rect width="64" height="64" fill="url(#g' + hsh(p.id) % 99991 + ')"/>' + (st === 'long' || st === 'mid' ? hair : '') +
      '<path d="M12 64c1-11 9-17 20-17s19 6 20 17z" fill="' + tp + '"/><rect x="28" y="40" width="8" height="8" rx="3" fill="' + sk + '"/>' +
      '<circle cx="32" cy="30" r="12" fill="' + sk + '"/>' + (st === 'long' || st === 'mid' ? '<path d="M19 28c0-9 6-15 13-15s13 6 13 15c-4-4-9-6-13-6s-9 2-13 6z" fill="' + hr + '"/>' : hair) +
      '<circle cx="27.5" cy="31" r="1.6" fill="#2b2238"/><circle cx="36.5" cy="31" r="1.6" fill="#2b2238"/><path d="M29 36.5q3 2.4 6 0" stroke="#7a3d3d" stroke-width="1.4" fill="none" stroke-linecap="round"/></svg>';
  }
  function el(tag, a, kids) { return UI().el(tag, a, kids); }
  function avBox(p) { return el('div', { class: 'nnp-av', html: avatar(p) }); }
  function bubble(line) { return el('div', { class: 'nnp-b ' + (line.who === 'me' ? 'me' : line.who === 'sys' ? 'sys' : line.who === 'tell' ? 'tell' : 'npc'), text: line.t }); }
  function gainText(g) {
    if (!g) return '';
    var a = []; DIMS.forEach(function (k, i) { if (g[k]) a.push(DIMN[i] + (g[k] > 0 ? ' +' : ' ') + g[k]); });
    var c = g.capped && g.capped.length ? g.capped.join('、') + '今天已經加到上限了' : '';
    return a.length ? a.join('、') + (c ? '（' + c + '）' : '') : (c || '關係沒有變化');
  }
  function ctxId(ctx) { var a = ctx && ctx.arg; if (a && typeof a === 'object') return String(a.id || a.npc || ''); return a != null ? String(a) : ''; }
  function relBars(p) {
    var R = rel(p.id), g = el('div', { class: 'nnp-rel' });
    DIMS.forEach(function (k, i) { g.appendChild(el('span', { text: DIMN[i] })); g.appendChild(UI().bar(R[k])); g.appendChild(el('span', { text: String(R[k]) })); });
    return g;
  }
  function headBox(p, s, extra) {
    var R = rel(p.id), pos = posOf(p, s), mood = moodOf(p, s.day, s.wx)[1];
    var meta = el('div', { class: 'nnp-meta' }, [el('b', { text: p.n + '・' + p.age + ' 歲' }), el('div', { text: (p.student ? '附屬高中的學生' : p.job) + ' · ' + R.levelName }), el('div', { text: placeText(pos) + ' · ' + mood })]);
    if (extra) meta.appendChild(el('div', { text: extra }));
    return el('div', { class: 'nnp-top' }, [avBox(p), meta]);
  }
  var OPEN = { talk: null };
  // —— 聊天 ——
  function openTalk(p, opt) {
    var N = UI(), s = city(); if (!N || !s) return null;
    opt = opt || {};
    if (!near(p, s, opt.venue)) return openCard(p.id, opt);
    css();
    if (OPEN.talk && !OPEN.talk.closed) OPEN.talk.close();
    var hi = hello(p, s), log = hi.lines.map(function (t) { return { who: 'npc', t: t }; }), changed = true;
    if (hi.lv0 === 0) log.push({ who: 'sys', t: '你認識了' + p.n + '。' });
    var h = N.open({ kick: 'NEON CITIZEN · TALK', title: p.n, sub: spotName(s) + ' · ' + s.hhmm, onClose: function () { OPEN.talk = null; if (opt.done) try { opt.done(changed); } catch (e) {} } });
    h.el.setAttribute('data-npc', p.id); h.el.setAttribute('data-nnp', 'talk');
    OPEN.talk = h;
    function add(lines) { (lines || []).forEach(function (l) { log.push(l); }); while (log.length > 40) log.shift(); }
    function after(r) {
      if (!r) return;
      if (r.lines) add(r.lines);
      if (r.story) r.story.forEach(function (t) { add([{ who: 'tell', t: t }]); });
      if (r.ok && r.memo) add([{ who: 'sys', t: '記下了一則共同回憶：' + r.memo }]);
      if (r.ok && r.skill) add([{ who: 'sys', t: SKN[r.skill] + '經驗 +' + r.xp }]);
      if (!r.ok && r.err && !r.lines) add([{ who: 'sys', t: r.err }]);
      if (r.gain) add([{ who: 'sys', t: gainText(r.gain) }]);
      changed = true; render(true);
    }
    function render(scroll) {
      var s2 = city(); if (!s2) { h.close(); return; }
      h.clear();
      var R = rel(p.id);
      h.setTitle(p.n, spotName(s2) + ' · ' + s2.hhmm);
      h.body.appendChild(headBox(p, s2));
      var lg = el('div', { class: 'nnp-log', 'data-k': 'log' }); log.forEach(function (l) { lg.appendChild(bubble(l)); }); h.body.appendChild(lg);
      h.body.appendChild(el('div', { class: 'nnp-sec', text: '聊什麼' }));
      var ch = el('div', { class: 'nnp-chips', 'data-k': 'topics' }), x = data(s2.day);
      topicList(p, R.level).forEach(function (t) {
        var done = todayHas(x, p.id, TCODE[t.k]);
        var b = el('button', { class: 'nnp-chip' + (done ? ' done' : ''), type: 'button', 'data-topic': t.k }, [t.n + (done ? ' ✓' : ''), t.why ? el('small', { text: t.why }) : null]);
        if (t.why) b.disabled = true;
        b.addEventListener('click', function () { if (b.disabled) return; b.disabled = true; after(topic(p.id, t.k, { venue: opt.venue })); });
        ch.appendChild(b);
      });
      h.body.appendChild(ch);
      h.body.appendChild(el('div', { class: 'nnp-sec', text: '其他' }));
      var box = el('div', { class: 'nnp-rows' }); h.body.appendChild(box);
      actionRows(p, s2, opt, box, after, 'talk');
      h.foot([N.btn('結束對話', function () { h.close(); }, { once: true })]);
      if (scroll) { try { h.body.scrollTop = 0; var last = lg.lastChild; if (last && last.scrollIntoView) last.scrollIntoView({ block: 'center' }); } catch (e) {} }
    }
    render(false);
    return h;
  }
  // 互動選項（聊天畫面和檔案卡共用）
  function actionRows(p, s, opt, box, after, from) {
    var N = UI(), x = data(s.day), r = recOf(x, p.id), lv = levelOf(r), here = near(p, s, opt.venue), rm = roomStatus();
    function row(o) { box.appendChild(N.row(o)); }
    if (from !== 'talk') row({ icon: '💬', title: '聊天', sub: here ? '打招呼、選話題聊' : '', dis: !here, why: here ? '' : '不在你身邊（' + placeText(posOf(p, s)) + '）', run: function () { openTalk(p, opt); } });
    if (p.student) { box.appendChild(N.note('對方還是高中生：只聊日常和校園的事，不送禮、不邀約、不交換聯絡方式。')); return; }
    var gw = giftWhy(p, s);
    row({ icon: '🎁', title: '送禮', sub: '從背包挑一樣送給' + p.n, dis: !!gw, why: gw, run: function () { openGift(p, opt, after); } });
    var reach = canReach(p, s, opt.venue), iw = !r || !r[0] ? '先打個招呼吧' : todayHas(x, p.id, 'i') ? '今天已經一起出去過了' : lv < 2 ? '熟人以後' : !reach ? '不在你身邊，也還沒有聯絡方式' : '';
    row({ icon: '🎈', title: '邀請一起…', sub: here ? '吃飯、散步、看展、讀書…' : '傳訊息約對方過來', dis: !!iw, why: iw, run: function () { openInvite(p, opt, after); } });
    var sw = swapWhy(p, s);
    if (!(r && r[0] >= 2)) row({ icon: '📇', title: '交換聯絡方式', sub: '對方願意的話，之後可以傳訊息', dis: !!sw, why: sw, once: true, run: function () { after(swap(p.id)); } });
    if (p.skill && SKN[p.skill]) { var tw = teachWhy(p, s); row({ icon: '🎓', title: '請教' + SKN[p.skill], sub: '30 分鐘，學一點' + SKN[p.skill], dis: !!tw, why: tw, once: true, run: function () { after(teach(p.id)); } }); }
    if (rm && rm.id === p.id) {
      row({ icon: '🧹', title: '做今天的家事', sub: '30 分鐘，家事輪流做', dis: rm.choreToday || !s.atHome, why: rm.choreToday ? '今天的家事做完了' : '要在家裡', once: true, run: function () { after(roomChore()); } });
      row({ icon: '🧻', title: '分攤這週的生活用品', sub: '各付一半：' + W.nc(rm.share) + '，拿到面紙、垃圾袋、礦泉水', dis: !rm.shareDue, why: '下一次：第 ' + rm.nextShare + ' 天', once: true, run: function () { after(roomShare()); } });
      row({ icon: '📦', title: '結束合租', sub: '對方搬回原本的住處，你們還是朋友', once: true, run: function () { after(roomEnd()); } });
    } else if (adultMe(s) && p.adult && lv >= 3) {
      var rw = roomWhy(p, s);
      row({ icon: '🏠', title: '提議一起合租', sub: '各自的房間、家事輪流、生活用品分攤', dis: !!rw, why: rw, once: true, run: function () { after(roomPropose(p.id)); } });
    }
    var msg = W.ui.has('msg.open');
    if (r && r[0] >= 2) row({ icon: '✉️', title: '傳訊息', sub: msg ? 'NEON MESSAGE' : '', dis: !msg, why: SOON, right: msg ? null : SOON, run: function () { W.ui.open('msg.open', { arg: { npc: p.id } }); } });
    if (from === 'talk') row({ icon: '🪪', title: '查看檔案', sub: '公開資料、關係、共同回憶', run: function () { openCard(p.id, opt); } });
  }
  // —— 送禮 ——
  function openGift(p, opt, after) {
    var N = UI(), s = city(); if (!N || !s) return null;
    css();
    var h = N.open({ kick: 'GIFT · 送禮', title: '送禮給' + p.n, sub: '從背包挑一樣；送出就會從背包拿掉' });
    h.el.setAttribute('data-nnp', 'gift');
    var why = giftWhy(p, s); if (why) { h.body.appendChild(N.note(why)); return h; }
    var R = rel(p.id), ids = Object.keys(s.inv || {}).filter(function (k) { return s.inv[k] > 0; }).sort(function (a, b) { return itemOf(a).n < itemOf(b).n ? -1 : 1; });
    if (R.level >= 2) h.body.appendChild(N.note(p.n + '喜歡：' + likesOf(p).join('、')));
    if (!ids.length) { h.body.appendChild(N.p('背包是空的。先去買點東西，或做一樣自己的作品吧。')); return h; }
    var box = el('div', { class: 'nnp-rows' }); h.body.appendChild(box);
    ids.slice(0, 40).forEach(function (k) {
      var it = itemOf(k);
      box.appendChild(N.row({ icon: '🎁', title: it.n + ' ×' + s.inv[k], sub: it.cat || '其他', right: '送出', once: true, run: function () { var r = gift(p.id, k); h.close(); if (after) after(r); } }));
    });
    return h;
  }
  // —— 邀約 ——
  function openInvite(p, opt, after) {
    var N = UI(), s = city(); if (!N || !s || !p) return null;
    css(); opt = opt || {};
    var h = N.open({ kick: 'INVITE · 邀約', title: '邀請' + p.n + '一起…', sub: spotName(s) + ' · ' + s.hhmm, onClose: function () { if (opt.done) try { opt.done(true); } catch (e) {} } });
    h.el.setAttribute('data-nnp', 'invite');
    if (p.student) { h.body.appendChild(N.note('對方還是高中生，不能邀約。')); return h; }
    if (!canReach(p, s, opt.venue)) { h.body.appendChild(N.note(p.n + '不在你身邊，也還沒有聯絡方式。')); return h; }
    var x = data(s.day), lv = levelOf(recOf(x, p.id));
    h.body.appendChild(N.p(near(p, s, opt.venue) ? p.n + '就在旁邊。想一起做什麼？' : '你傳了訊息給' + p.n + '。對方有空的話會過來' + spotName(s) + '。'));
    var box = el('div', { class: 'nnp-rows' }); h.body.appendChild(box);
    actList(p.id, s, opt.venue).forEach(function (a) {
      var why = a.why || (lv < a.need ? a.lv + '以後' : '');
      box.appendChild(N.row({ icon: a.icon, title: a.n, sub: a.min + ' 分鐘' + (a.cost ? ' · ' + W.nc(a.cost) : ' · 不用花錢'), dis: !!why, why: why, right: a.cost ? W.nc(a.cost) : '免費', once: true, run: function () { result(invite(p.id, a.k, { venue: opt.venue })); } }));
    });
    h.body.appendChild(N.note('對方會照自己的行程、心情和喜好決定要不要去；答應了才會扣時間和霓幣。'));
    function result(r) {
      h.clear();
      var lg = el('div', { class: 'nnp-log' }); h.body.appendChild(lg);
      (r.lines || [{ who: 'sys', t: r.err }]).forEach(function (l) { lg.appendChild(bubble(l)); });
      if (r.ok) {
        (r.story || []).forEach(function (t) { lg.appendChild(bubble({ who: 'tell', t: t })); });
        lg.appendChild(bubble({ who: 'sys', t: '記下了一則共同回憶：' + r.memo }));
        if (r.gain) lg.appendChild(bubble({ who: 'sys', t: gainText(r.gain) }));
      } else if (r.err && r.lines) h.body.appendChild(N.note(r.alt ? '可以換成「' + r.alt + '」試試。' : '這次沒有成行，什麼都沒有扣。'));
      h.foot([N.btn('好', function () { h.close(); if (after) after({ ok: r.ok, lines: [], memo: '' }); }, { primary: true })]);
    }
    return h;
  }
  // —— 檔案卡 ——
  function openCard(id, opt) {
    var N = UI(), s = city(), p = person(id); if (!N) return null;
    opt = opt || {}; css();
    if (!p || !s) { var h0 = N.open({ kick: 'NEON CITIZEN', title: '市民', sub: '找不到這位市民' }); h0.body.appendChild(N.note('這個人現在不在名冊上。')); return h0; }
    var changed = false;
    var h = N.open({ kick: 'NEON CITIZEN · 市民檔案', title: p.n, sub: '', onClose: function () { if (opt.done) try { opt.done(changed); } catch (e) {} } });
    h.el.setAttribute('data-npc', p.id); h.el.setAttribute('data-nnp', 'card');
    var note = '';
    function after(r) { changed = true; note = r ? ((r.lines && r.lines.length ? r.lines[r.lines.length - 1].t : '') || r.err || '') : ''; if (r && r.gain) note += '（' + gainText(r.gain) + '）'; render(); }
    function render() {
      var s2 = city(); if (!s2) { h.close(); return; }
      h.clear();
      var R = rel(p.id), lv = R.level, wv = workVenue(p);
      h.setTitle(p.n, (p.student ? '高中生' : p.job) + ' · ' + R.levelName);
      h.body.appendChild(headBox(p, s2));
      if (note) h.body.appendChild(el('div', { class: 'nnp-log' }, [bubble({ who: 'npc', t: note })]));
      if (p.bio && lv >= 1) h.body.appendChild(N.p(p.bio));
      var kv = [['年齡', p.age + ' 歲'], ['身分', p.student ? '附屬高中學生' : p.job], ['工作地點', p.student ? '新霓科技大學附屬高中' : wv ? String(wv.name) : (p.vname || p.ws || '不固定')], ['住在', DN[p.home] || '新霓市'], ['個性', p.tr.map(function (k) { return TRAITS[k]; }).join('、')]];
      if (lv >= 2) kv.push(['喜歡', likesOf(p).join('、')]);
      if (lv >= 3 && dislikesOf(p).length) kv.push(['不太感興趣', dislikesOf(p).join('、')]);
      if (lv >= 3) kv.push(['生日', p.bday[0] + ' 月 ' + p.bday[1] + ' 日']);
      if (p.skill && SKN[p.skill] && lv >= 1) kv.push(['專長', SKN[p.skill]]);
      if (p.sh && lv >= 2) kv.push(['上班時間', p.sh[0] + ':00–' + p.sh[1] + ':00，' + offText(p) + '休息']);
      h.body.appendChild(N.kv(kv));
      h.body.appendChild(el('div', { class: 'nnp-sec', text: '關係' }));
      if (!R.met) h.body.appendChild(N.note('你們還沒說過話。'));
      else {
        h.body.appendChild(relBars(p));
        var tags = [R.levelName].concat(R.tags), tg = el('div', { class: 'nnp-tags' }); tags.forEach(function (t) { tg.appendChild(el('span', { class: 'nnp-tag', text: t })); });
        if (R.contact) tg.appendChild(el('span', { class: 'nnp-tag', text: '有聯絡方式' }));
        h.body.appendChild(tg);
        h.body.appendChild(N.note('每天每個人能增加的關係有上限；很久沒聯絡會慢慢變淡，但不會掉到已經到達的階段以下。'));
      }
      if (lv >= 2 && p.fr && p.fr.length) h.body.appendChild(N.note('常碰面的朋友：' + p.fr.map(function (f) { var q = person(f); return q ? q.n + '（' + q.job + '）' : ''; }).filter(Boolean).join('、')));
      h.body.appendChild(el('div', { class: 'nnp-sec', text: '共同回憶' }));
      if (!R.mems.length) h.body.appendChild(N.note('還沒有共同回憶。一起出去走走吧。'));
      R.mems.slice().reverse().forEach(function (m) { var c = W.cal(m.day); h.body.appendChild(el('div', { class: 'nnp-mem' }, [el('i', { text: c.m + '月' + c.d + '日' }), m.text])); });
      h.body.appendChild(el('div', { class: 'nnp-sec', text: '互動' }));
      var box = el('div', { class: 'nnp-rows' }); h.body.appendChild(box);
      actionRows(p, s2, opt, box, after, 'card');
    }
    render();
    return h;
  }
  // —— 認識的人（通訊錄） ——
  function openList(opt) {
    var N = UI(), s = city(); if (!N) return null;
    opt = opt || {}; css();
    var f = opt.f || (opt.arg && opt.arg.f) || (typeof opt.arg === 'string' ? opt.arg : 'known');
    if (['known', 'near', 'contact'].indexOf(f) < 0) f = 'known';
    var h = N.open({ kick: 'CONTACTS · 通訊錄', title: '認識的人', sub: '', onClose: function () { if (opt.done) try { opt.done(false); } catch (e) {} } });
    h.el.setAttribute('data-nnp', 'list');
    function render() {
      var s2 = city(); h.clear();
      if (!s2) { h.body.appendChild(N.note('進城以後才看得到。')); return; }
      var ids = known();
      h.setTitle('認識的人', ids.length + ' 位 · ' + s2.hhmm);
      var ch = el('div', { class: 'nnp-chips', 'data-k': 'filter' });
      [['known', '認識的人'], ['near', '這附近'], ['contact', '有聯絡方式']].forEach(function (o) {
        var b = el('button', { class: 'nnp-chip' + (o[0] === f ? ' on' : ''), type: 'button', 'aria-pressed': String(o[0] === f), text: o[1] });
        b.addEventListener('click', function () { f = o[0]; render(); });
        ch.appendChild(b);
      });
      h.body.appendChild(ch);
      var ib = inbox().slice(0, 5);
      if (ib.length && f !== 'near') {
        h.body.appendChild(el('div', { class: 'nnp-sec', text: '最近的訊息' }));
        ib.forEach(function (m) { var c = W.cal(m.day); h.body.appendChild(el('div', { class: 'nnp-msg' + (m.read ? '' : ' new') }, [el('b', { text: m.n }), m.text, el('div', { class: 'nui-note', style: { margin: '2px 0 0' }, text: c.m + '月' + c.d + '日' })])); });
        markRead();
      }
      var list = [], box = el('div', { class: 'nnp-rows', 'data-k': 'people' });
      if (f === 'near') {
        var idx = idxOf(s2), here = (idx.at[s2.dist + '|' + s2.locName] || []).slice(), rm = roomStatus();
        if (rm && s2.atHome && here.indexOf(rm.id) < 0 && near(person(rm.id), s2)) here.unshift(rm.id);
        list = here.filter(function (id) { var p = BYID[id]; return p && idx.pos[id].kind !== 'sleep'; });
        h.body.appendChild(N.note(s2.virt ? '你在靈網裡，附近沒有人。' : '現在在' + spotName(s2) + '附近的人（不含店員）。'));
      } else {
        list = ids.filter(function (id) { return f === 'known' || rel(id).contact; });
        list.sort(function (a, b) { var ra = rel(a), rb = rel(b); return rb.level - ra.level || rb.score - ra.score || (a < b ? -1 : 1); });
      }
      if (!list.length) h.body.appendChild(N.p(f === 'near' ? '這附近現在沒有其他人。' : f === 'contact' ? '還沒有交換過聯絡方式。熟一點之後，在聊天時可以問問看。' : '還沒有認識任何人。到各個地方走走，跟遇到的人打聲招呼吧。'));
      h.body.appendChild(box);
      list.slice(0, 160).forEach(function (id) {
        var p = person(id); if (!p) return;
        var R = rel(id), pos = posOf(p, s2);
        box.appendChild(N.row({ icon: artOf(p), title: p.n + (R.met ? '' : '（還沒說過話）'), sub: (p.student ? '高中生' : p.job) + ' · ' + placeText(pos), right: R.met ? R.levelName : '', run: function () { if (f === 'near' && near(p, s2)) openTalk(p, {}); else openCard(id, { done: function () { render(); } }); } }));
      });
    }
    render();
    return h;
  }

  // ================= 登記 =================
  W.on('pack', function () { REG++; IDX = []; SCACHE = {}; POP.forEach(function (p) { p.pub = null; }); });
  W.sys({
    id: 'npc',
    init: function () {},
    on: function (type, snap) {
      if (type === 'day') onDay(snap);
      else if (type === 'life' || type === 'load') { IDX = []; }
    },
    ui: {
      'npc.card': function (ctx) { return openCard(ctxId(ctx), { venue: ctx.venue, done: ctx.done }); },
      'npc.list': function (ctx) { return openList({ arg: ctx.arg, done: ctx.done }); },
      'npc.invite': function (ctx) { var p = person(ctxId(ctx)); if (!p) return null; return openInvite(p, { venue: ctx.venue, done: ctx.done }); }
    }
  });
  W.ready(function () {
    var P = G.NeonPhone;
    if (P && typeof P.app === 'function') {
      try { P.app({ id: 'contacts', n: '通訊錄', icon: '👥', sub: '認識的人、訊息', order: 30, open: function () { return openList({ f: 'contact' }); }, badge: function () { try { return unread(); } catch (e) { return 0; } } }); } catch (e) { warn('通訊錄登記失敗', e); }
    }
  });

  function talk(id, opt) {
    opt = opt || {};
    var s = city(); if (!s) return false;
    var p = person(id);
    if (!p && opt.venue) { var st = staff(opt.venue, opt.role || id, s); p = st ? person(st.id) : null; }
    if (!p) { try { if (W.H) W.H.toast('現在沒有人可以說話'); } catch (e) {} return false; }
    if (!UI()) return false;
    return !!openTalk(p, opt);
  }

  G.NeonNPC = {
    v: 1, LV: LV.slice(),
    get: getOne, all: all, name: nameOf, look: lookOf,
    at: at, where: where, staff: staff, seatTaken: seatTaken, byRole: byRole,
    rel: rel, known: known,
    bump: function (id, d, why) { return bump(id, d, why); },
    remember: function (id, text) { return remember(id, text); },
    card: function (id, opt) { return openCard(id, opt); },
    talk: talk,
    list: function (opt) { return openList(opt); },
    invite: function (id, k, opt) { if (k == null || typeof k === 'object') { var p = person(id); return p ? openInvite(p, k || {}) : null; } return invite(id, k, opt); },
    acts: function (id, snap, venueId) { return actList(id, snap, venueId); },
    topics: function (id) { var p = person(id); return p ? topicList(p, rel(id).level) : []; },
    topic: topic, gift: gift, swap: swap, teach: teach, hello: function (id) { var s = city(), p = person(id); return s && p ? hello(p, s) : null; },
    room: { status: roomStatus, propose: roomPropose, chore: roomChore, share: roomShare, end: roomEnd },
    inbox: inbox, unread: unread,
    // 測試與除錯用（不要拿來改資料）
    R: { plan: function (id, day, wx) { var p = person(id); return p && !p.staff ? planOf(p, day, wx || 'clear') : null; }, near: function (id, s) { return near(person(id), s || city()); }, texts: allTexts, CAP: CAP.slice(), MAXKNOWN: MAXKNOWN, MEMMAX: MEMMAX, MEMLEN: MEMLEN, TOPICS: TOPICS, ACTS: ACTS, SPOTS: SPOTS, onDay: onDay, busy: function (id, k) { var s = city(), p = person(id); return s && p ? actNpcWhy(p, s, k) : 'none'; }, react: function (id, item) { var p = person(id); return p ? giftReact(p, item) : ''; }, stores: function () { return { npc: RS().size(), mem: MS().size() }; } }
  };
})();
