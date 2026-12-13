// 新霓市・成長模組：技能樹（12 種技能的練習、里程碑、專精）、城內衣櫃（換裝、穿搭存檔）、食物保存期限（冰箱與保存）
// 怎麼跟新霓市溝通：見 docs/neon-city/modules.md。數值一律用 H.apply() 改，規則程式會檢查。規則與存檔格式：docs/neon-city/growth.md
(function () {
  'use strict';
  var W = window;
  function UI() { return W.NeonUI; }
  function CAT() { return W.NeonCatalog; }
  function cp(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function each(o, f) { Object.keys(o || {}).forEach(function (k) { f(k, o[k]); }); }
  function int(v) { return typeof v === 'number' && isFinite(v) && Math.round(v) === v; }

  // ======================= 資料 =======================
  var SKILLS = [['cook', '料理', '🍳'], ['paint', '繪畫', '🎨'], ['music', '音樂', '🎵'], ['dance', '舞蹈', '💃'], ['act', '演技', '🎭'], ['code', '程式', '💻'], ['biz', '商業', '📈'], ['photo', '攝影', '📷'], ['lang', '語言', '🗣️'], ['garden', '園藝', '🌱'], ['design', '設計', '📐'], ['craft', '手作', '🧵']];
  var MILE = [5, 10, 20, 35, 50, 70, 100];           // 等級里程碑
  var MILE_COIN = { 5: 0, 10: 100, 20: 200, 35: 400, 50: 800, 70: 1200, 100: 2000 };   // 里程碑的霓幣小獎勵（證書每一級都有）
  var DAILY = 3;          // 同一種技能每天最多練 3 次
  var REST_AFTER = 3;     // 連續練 3 次就提醒休息
  var EN_MIN = 15;        // 精力低於 15 不能練
  var XP_CAP = 60;        // 規則程式的單次經驗上限
  var SPEC_LV = 10, RESPEC_LV = 20, SPEC_BONUS = 0.2;
  var SETS_MAX = 6, DRESS_MIN = 10;
  var BATCH_MAX = 8, FRESH_IDS_MAX = 150;

  // 稱號：對應 MILE 的七個等級
  var TITLES = {
    cook: ['廚房新手', '家常好手', '巷口小廚', '掌杓師傅', '招牌主廚', '味覺職人', '新霓料理傳奇'],
    paint: ['塗鴉愛好者', '速寫常客', '畫室學徒', '街角畫家', '個展畫家', '色彩職人', '新霓畫壇傳奇'],
    music: ['哼歌的人', '練習室常客', '街頭樂手', '錄音室新聲', '舞台樂手', '旋律職人', '新霓樂壇傳奇'],
    dance: ['跟拍子的人', '練舞室常客', '街頭舞者', '編舞助手', '舞台舞者', '律動職人', '新霓舞壇傳奇'],
    act: ['台詞新手', '讀本常客', '小劇場演員', '特約演員', '主要演員', '角色職人', '新霓劇場傳奇'],
    code: ['初學者', '解題常客', '小工具作者', '獨立開發者', '資深工程師', '架構職人', '新霓程式傳奇'],
    biz: ['記帳新手', '攤位觀察家', '小店企劃', '店長人選', '經營好手', '商道職人', '新霓商界傳奇'],
    photo: ['隨手拍', '街拍常客', '光影學徒', '特約攝影', '個展攝影師', '光影職人', '新霓影像傳奇'],
    lang: ['單字新手', '跟讀常客', '會話好手', '口譯助手', '雙語達人', '語感職人', '新霓語言傳奇'],
    garden: ['澆水新手', '陽台園丁', '盆栽好手', '社區園藝師', '花園設計者', '綠手指職人', '新霓園藝傳奇'],
    design: ['剪貼愛好者', '排版學徒', '海報設計者', '特約設計師', '主設計師', '美感職人', '新霓設計傳奇'],
    craft: ['手作新手', '針線常客', '市集攤主', '手作講師', '工坊主理人', '巧手職人', '新霓工藝傳奇']
  };
  // 專精：每種技能兩個方向；選了以後，標了同一個方向的練習多 20% 經驗
  var SPEC = {
    cook: [['a', '家常派', '把每天的三餐做到剛剛好。'], ['b', '烘焙派', '跟烤箱、奶油和時間打交道。']],
    paint: [['a', '速寫派', '用最少的線條抓住眼前的畫面。'], ['b', '色彩派', '慢慢調色，把氣氛畫出來。']],
    music: [['a', '歌唱派', '把聲音當成自己的樂器。'], ['b', '樂器派', '手指記得住的才是真的會。']],
    dance: [['a', '律動派', '身體先跟上節拍，再談別的。'], ['b', '編排派', '把動作、走位和畫面排得好看。']],
    act: [['a', '台詞派', '一句話可以有十種說法。'], ['b', '肢體派', '不說話也讓人看得懂。']],
    code: [['a', '開發派', '把想到的東西真的做出來。'], ['b', '解題派', '喜歡把難題拆到變簡單。']],
    biz: [['a', '經營派', '看得懂客人，也看得懂店。'], ['b', '財務派', '數字整理清楚，心就安定。']],
    photo: [['a', '街拍派', '拍下城市裡一閃而過的瞬間。'], ['b', '光影派', '願意為了一道光等上半小時。']],
    lang: [['a', '會話派', '敢開口，比背一百個字有用。'], ['b', '讀寫派', '慢慢讀、慢慢寫，字會留在心裡。']],
    garden: [['a', '花草派', '喜歡看花一朵一朵開。'], ['b', '香草派', '種了可以聞、可以入菜的植物。']],
    design: [['a', '平面派', '字、圖、留白，排到順眼為止。'], ['b', '立體派', '想法要能拿在手上轉一圈。']],
    craft: [['a', '布作派', '一針一線，把布變成用得到的東西。'], ['b', '飾品派', '小小的東西，做工更要細。']]
  };
  // 練習動作：where = home（在家）｜any（城裡哪裡都可以）｜{ t:[地點類型], out:true（不能在家）, hint:'說明' }
  // min 花幾分鐘、en 花多少精力、coin 材料費（NC）、inv 用掉背包裡的材料、xp 基本經驗、tag 專精方向（''＝不屬於任何方向）
  var PRACTICE = {
    cook: [
      { k: 'knife', n: '照食譜練刀工', where: 'home', min: 45, en: 5, inv: { 'food.veg': 1 }, xp: 18, tag: 'a', d: '切絲、切丁、切滾刀塊，一把青菜練到大小一致。' },
      { k: 'newdish', n: '試做新菜', where: 'home', min: 90, en: 8, inv: { 'top.egg': 1, 'top.tomato': 1 }, xp: 36, tag: 'a', d: '照著筆記試一道沒做過的菜，邊做邊記火候。' },
      { k: 'bake', n: '練習烤小點心', where: 'home', min: 60, en: 6, inv: { 'spread.butter': 1, 'top.egg': 1 }, xp: 26, tag: 'b', d: '量材料、打發、看烤色。失敗的那盤自己吃掉。' },
      { k: 'note', n: '看料理節目做筆記', where: 'any', min: 30, en: 2, xp: 8, tag: 'b', d: '把烘焙師傅的小訣竅抄在手機裡。' }
    ],
    paint: [
      { k: 'sketch', n: '速寫眼前的東西', where: 'any', min: 30, en: 3, xp: 10, tag: 'a', d: '拿出小本子，十分鐘一張，畫三張。' },
      { k: 'plein', n: '戶外寫生', where: { t: ['約會', '隱藏'], out: true, hint: '到風景好的地方（約會或隱藏類的地點，例如沙灘、天台）' }, min: 60, en: 5, xp: 22, tag: 'a', d: '找個角落坐下來，把光線和遠近畫進去。' },
      { k: 'color', n: '調色練習', where: 'home', min: 45, en: 4, coin: 20, xp: 18, tag: 'b', d: '買一點顏料，把同一個顏色調出十種深淺。' },
      { k: 'copy', n: '看展臨摹', where: { t: ['學習', '娛樂'], hint: '到學習或娛樂類的地點（例如檔案館、設計中心）' }, min: 90, en: 7, xp: 32, tag: 'b', d: '站在作品前面，一筆一筆學別人怎麼上色。' }
    ],
    music: [
      { k: 'scale', n: '發聲練習', where: 'home', min: 30, en: 3, xp: 10, tag: 'a', d: '從暖身、音階到長音，小聲一點不吵鄰居。' },
      { k: 'sing', n: '租練唱室練唱', where: { t: ['娛樂'], hint: '到娛樂類的地點（例如劇院、遊戲廳旁的練唱室）' }, min: 60, en: 6, coin: 30, xp: 24, tag: 'a', d: '跟著伴奏把一首歌從頭練到尾，錄下來自己聽。' },
      { k: 'finger', n: '練樂器指法', where: 'home', min: 45, en: 4, xp: 16, tag: 'b', d: '節拍器開慢一點，同一段彈到不卡為止。' },
      { k: 'ear', n: '聽歌抓和弦', where: 'any', min: 30, en: 2, xp: 9, tag: 'b', d: '戴上耳機，把喜歡的歌拆開來聽。' }
    ],
    dance: [
      { k: 'groove', n: '基本律動', where: 'home', min: 30, en: 6, xp: 11, tag: 'a', d: '跟著節拍踩點、彈跳、轉重心，先暖身再開始。' },
      { k: 'open', n: '找空地練舞', where: { t: ['娛樂', '約會'], out: true, hint: '到娛樂或約會類的地點（空間大、地板平）' }, min: 60, en: 10, xp: 25, tag: 'a', d: '放音樂完整跳幾遍，中間記得喝水。' },
      { k: 'mirror', n: '對鏡子摳動作', where: 'home', min: 45, en: 8, xp: 17, tag: 'b', d: '一個八拍一個八拍看，手的角度、視線都對一遍。' },
      { k: 'video', n: '看舞台影片記走位', where: 'any', min: 30, en: 2, xp: 8, tag: 'b', d: '把隊形變化畫成小圖，看懂編舞在想什麼。' }
    ],
    act: [
      { k: 'read', n: '朗讀台詞', where: 'home', min: 30, en: 3, xp: 10, tag: 'a', d: '同一句話用開心、生氣、疲倦三種方式各說一次。' },
      { k: 'scene', n: '獨角戲片段排練', where: { t: ['娛樂'], hint: '到娛樂類的地點（例如劇院、選秀館）' }, min: 60, en: 6, xp: 24, tag: 'a', d: '借一個小排練空間，把一段三分鐘的戲走完。' },
      { k: 'face', n: '對鏡子練表情', where: 'home', min: 30, en: 3, xp: 10, tag: 'b', d: '眉毛、嘴角、眼神，一次只動一個地方。' },
      { k: 'watch', n: '觀察路人寫人物小記', where: { t: ['生活', '約會'], out: true, hint: '到人多的地方（生活或約會類的地點）' }, min: 45, en: 3, xp: 16, tag: 'b', d: '看別人怎麼走路、怎麼等人，記下三個細節。' }
    ],
    code: [
      { k: 'tool', n: '寫一個小工具', where: 'home', min: 90, en: 8, xp: 34, tag: 'a', d: '把每天重複做的一件小事，寫成按一下就好的程式。' },
      { k: 'readcode', n: '讀別人的程式', where: { t: ['學習'], hint: '到學習類的地點（例如大學、書庫）' }, min: 60, en: 5, xp: 23, tag: 'a', d: '找一份寫得好的程式，一行一行看懂它為什麼這樣寫。' },
      { k: 'puzzle', n: '解一題程式謎題', where: 'any', min: 30, en: 4, xp: 10, tag: 'b', d: '手機上就能做的一題，先想清楚再動手。' },
      { k: 'timed', n: '限時解題練習', where: { t: ['學習', '工作'], hint: '到學習或工作類的地點（安靜、有桌子）' }, min: 60, en: 7, xp: 24, tag: 'b', d: '計時一小時做三題，做完對答案。' }
    ],
    biz: [
      { k: 'shopwatch', n: '觀察店家怎麼做生意', where: { t: ['生活', '工作'], out: true, hint: '到有店家的地方（生活或工作類的地點）' }, min: 45, en: 3, xp: 16, tag: 'a', d: '看客人從哪裡進來、在哪裡停下來、最後買了什麼。' },
      { k: 'plan', n: '寫一頁開店企劃', where: 'home', min: 60, en: 5, xp: 22, tag: 'a', d: '賣什麼、賣給誰、一天要賣幾份才打平。' },
      { k: 'ledger', n: '整理收支記帳', where: 'home', min: 30, en: 2, xp: 10, tag: 'b', d: '把這幾天花的錢分類，看看錢都去了哪裡。' },
      { k: 'report', n: '讀財經週報', where: 'any', min: 30, en: 3, coin: 15, xp: 11, tag: 'b', d: '買一份電子週報，挑一篇讀懂它。' }
    ],
    photo: [
      { k: 'street', n: '街拍練習', where: { t: ['生活', '娛樂'], out: true, hint: '到街上（生活或娛樂類的地點）' }, min: 45, en: 4, xp: 16, tag: 'a', d: '只拍招牌、背影和手，不對著別人的臉拍。' },
      { k: 'select', n: '整理照片挑三張', where: 'home', min: 45, en: 3, xp: 15, tag: 'a', d: '把今天拍的全部看過一遍，只留三張最好的。' },
      { k: 'light', n: '等光拍風景', where: { t: ['約會', '隱藏'], out: true, hint: '到風景好的地方（約會或隱藏類的地點）' }, min: 60, en: 5, xp: 23, tag: 'b', d: '選好位置，等雲散開的那幾秒。' },
      { k: 'still', n: '桌上靜物練構圖', where: 'home', min: 30, en: 2, xp: 10, tag: 'b', d: '一個杯子、一盞燈，換五個角度拍。' }
    ],
    lang: [
      { k: 'shadow', n: '跟讀練習', where: 'home', min: 60, en: 5, xp: 22, tag: 'a', d: '放一段對話，慢半拍跟著唸，唸到語調像為止。' },
      { k: 'talk', n: '語言交換練對話', where: { t: ['學習'], hint: '到學習類的地點（例如大學、書庫的語言交換角落）' }, min: 60, en: 5, xp: 23, tag: 'a', d: '找人輪流用兩種語言聊天，講錯也沒關係。' },
      { k: 'words', n: '背單字', where: 'any', min: 30, en: 3, xp: 10, tag: 'b', d: '二十個新單字，每個造一個句子。' },
      { k: 'diary', n: '寫外語日記', where: 'home', min: 45, en: 4, xp: 16, tag: 'b', d: '用今天學到的字，寫五句今天發生的事。' }
    ],
    garden: [
      { k: 'prune', n: '整理盆栽修枝', where: 'home', min: 30, en: 3, xp: 10, tag: 'a', d: '剪掉枯葉、鬆鬆土，順便看看有沒有蟲。' },
      { k: 'sow', n: '育苗', where: 'home', min: 45, en: 4, inv: { 'place.seed': 1 }, xp: 20, tag: 'a', d: '用掉一包花種子，在小盆裡一顆一顆排好、蓋土、噴水。' },
      { k: 'herb', n: '種一盆香草', where: 'home', min: 45, en: 4, coin: 25, xp: 18, tag: 'b', d: '買一株小苗和培養土，換盆、定植。' },
      { k: 'fieldnote', n: '看植物做觀察筆記', where: { t: ['生活', '約會'], out: true, hint: '到有花草的地方（生活或約會類的地點，例如植物園、沙灘邊）' }, min: 60, en: 4, xp: 22, tag: 'b', d: '認五種沒看過的植物，畫下葉子的形狀。' }
    ],
    design: [
      { k: 'poster', n: '排一張海報', where: 'home', min: 60, en: 5, xp: 22, tag: 'a', d: '只用一種字體和兩個顏色，把重點排出來。' },
      { k: 'signs', n: '逛街記招牌配色', where: { t: ['生活', '娛樂'], out: true, hint: '到街上（生活或娛樂類的地點）' }, min: 45, en: 3, xp: 16, tag: 'a', d: '拍下十個招牌，回頭看哪些一眼就看得懂。' },
      { k: 'moodboard', n: '剪貼靈感板', where: 'home', min: 30, en: 2, xp: 10, tag: 'b', d: '把喜歡的材質、形狀和顏色貼在同一張板子上。' },
      { k: 'model', n: '做一個紙模型', where: 'home', min: 90, en: 7, coin: 30, xp: 34, tag: 'b', d: '買卡紙和膠水，把腦中的造型做成拿得起來的樣子。' }
    ],
    craft: [
      { k: 'knot', n: '練編繩結', where: 'home', min: 30, en: 2, xp: 10, tag: 'a', d: '平結、雀頭結、輪結，打到鬆緊一致。' },
      { k: 'sew', n: '縫一個小布包', where: 'home', min: 90, en: 6, coin: 35, xp: 34, tag: 'a', d: '買一塊布和拉鍊，從畫版型到收邊都自己來。' },
      { k: 'paper', n: '摺紙與紙雕', where: 'any', min: 30, en: 2, xp: 9, tag: 'b', d: '一張紙、一把小刀，練手的穩定度。' },
      { k: 'bead', n: '串一條手鍊', where: 'home', min: 60, en: 4, coin: 25, xp: 23, tag: 'b', d: '買一小包珠子，配色、排序、收尾打結。' }
    ]
  };
  // 衣櫃：服裝與配件的說明、色塊（照新霓市本體的名稱對應；本體之後新增的款式沒有說明時只顯示名稱）
  var OUTFIT_INFO = {
    '光纖夾克': ['#1C2238', '#41E8FF', '深藍夾克，領口和袖口有一圈青色的光纖線。'],
    '連帽衫': ['#3A3A56', '#FF9CCB', '寬鬆的灰紫色連帽衫，抽繩是粉紅色的。'],
    '西裝': ['#202634', '#E8ECF4', '合身的深色西裝，配白襯衫。'],
    '學院制服': ['#24365E', '#FFD86B', '藏青色的學院制服，金色領結。'],
    '街頭風': ['#EDE8E0', '#FF5F6D', '米白上衣加兩道紅色斜紋，隨性好活動。'],
    '針織毛衣': ['#C9A88A', '#FFF4E4', '奶茶色的粗針織毛衣，看起來很暖。'],
    '白袍': ['#E6ECF4', '#5E9C8C', '乾淨的白色長袍，胸前有綠色的小口袋。']
  };
  var ACC_INFO = { '無': '什麼都不戴。', '細框眼鏡': '細細的圓框眼鏡。', '全息目鏡': '半透明的全息目鏡。', '耳機': '掛在頭上的大耳機。', '光耳環': '會微微發亮的耳環。', '臉頰光紋': '臉頰上兩道淡淡的光紋。', '鴨舌帽': '壓低一點的鴨舌帽。' };
  var HC_NAME = { '#1E1A22': '墨黑', '#4A2E22': '深棕', '#B98A5E': '淺金棕', '#E6E0EE': '銀白', '#7A4FD8': '紫', '#E8509E': '桃粉', '#2EB8D8': '青藍', '#C8463E': '磚紅' };
  var AV_KEYS = ['hb', 'hf', 'hc', 'outfit', 'acc'];
  var AV_LAB = { hb: '後髮', hf: '前髮', hc: '髮色', outfit: '服裝', acc: '配件' };
  var AV_LIST = { hb: 'hair', hf: 'hair', hc: 'hairColor', outfit: 'outfit', acc: 'acc' };

  // ======================= 純邏輯（不碰畫面） =======================
  var R = {};
  R.lv = function (xp) { return Math.max(1, Math.min(100, 1 + Math.floor(Math.sqrt(Math.max(0, xp || 0) / 12)))); };
  // 到某一級需要的總經驗
  R.xpFor = function (lv) { lv = Math.max(1, Math.min(100, lv)); return 12 * (lv - 1) * (lv - 1); };
  R.progress = function (xp) {
    xp = Math.max(0, xp || 0); var lv = R.lv(xp);
    if (lv >= 100) return { lv: 100, next: 0, pct: 100, cur: 0, span: 0 };
    var a = R.xpFor(lv), b = R.xpFor(lv + 1);
    return { lv: lv, next: b - xp, cur: xp - a, span: b - a, pct: Math.max(0, Math.min(100, (xp - a) / (b - a) * 100)) };
  };
  R.blank = function () { return { v: 1, pr: { d: 0, c: {}, st: 0 }, ms: {}, sp: {}, w: { sets: [] }, f: { b: {}, d: 0, fb: 0, wd: 0 } }; };
  // 把存檔裡的進度整理成一定可以用的樣子（空的舊存檔、壞掉的資料都不會當掉）
  R.norm = function (x) {
    var o = R.blank(); if (!x || typeof x !== 'object' || Array.isArray(x)) return o;
    var pr = x.pr; if (pr && typeof pr === 'object') { o.pr.d = int(pr.d) && pr.d > 0 ? pr.d : 0; o.pr.st = int(pr.st) && pr.st > 0 ? Math.min(99, pr.st) : 0; each(pr.c, function (k, v) { if (PRACTICE[k] && int(v) && v > 0) o.pr.c[k] = Math.min(DAILY, v); }); }
    each(x.ms, function (k, L) { if (PRACTICE[k] && Array.isArray(L)) o.ms[k] = MILE.filter(function (m) { return L.indexOf(m) >= 0; }); });
    each(x.sp, function (k, v) { if (PRACTICE[k] && v && (v.d === 'a' || v.d === 'b')) o.sp[k] = { d: v.d, re: v.re ? 1 : 0 }; });
    var sets = x.w && Array.isArray(x.w.sets) ? x.w.sets : [];
    sets.slice(0, SETS_MAX).forEach(function (s) { if (!s || typeof s !== 'object' || !s.o) return; var q = {}; if (!AV_KEYS.every(function (k) { if (!int(s.o[k]) || s.o[k] < 0) return false; q[k] = s.o[k]; return true; })) return; o.w.sets.push({ n: R.setName(s.n, o.w.sets.length), o: q }); });
    var f = x.f; if (f && typeof f === 'object') {
      o.f.d = int(f.d) && f.d > 0 ? f.d : 0; o.f.fb = f.fb ? 1 : 0; o.f.wd = int(f.wd) && f.wd > 0 ? f.wd : 0;
      each(f.b, function (id, L) { if (!Array.isArray(L)) return; var q = L.filter(function (b) { return Array.isArray(b) && int(b[0]) && int(b[1]) && b[1] > 0; }).map(function (b) { return [b[0], b[1]]; }); if (q.length) o.f.b[id] = q; });
    }
    return o;
  };
  // —— 每天的練習次數 ——
  R.today = function (x, day) { if (x.pr.d !== day) x.pr = { d: day, c: {}, st: 0 }; return x.pr; };
  R.done = function (x, k, day) { return x.pr.d === day ? (x.pr.c[k] || 0) : 0; };
  R.left = function (x, k, day) { return Math.max(0, DAILY - R.done(x, k, day)); };
  R.streak = function (x, day) { return x.pr.d === day ? x.pr.st : 0; };
  R.needRest = function (x, day) { return R.streak(x, day) >= REST_AFTER; };
  // —— 專精 ——
  R.specOf = function (x, k) { return x.sp[k] ? x.sp[k].d : ''; };
  R.boosted = function (x, k, p) { return !!p.tag && R.specOf(x, k) === p.tag; };
  // 這次練習實際拿到的經驗：專精方向多 20%（四捨五入），不超過單次上限 60
  R.gain = function (base, boosted) { return Math.max(0, Math.min(XP_CAP, boosted ? Math.round(base * (1 + SPEC_BONUS)) : base)); };
  // 能不能選專精：LV.10 選第一次；LV.20 以後可以重選一次
  R.canSpec = function (x, k, lv) {
    var s = x.sp[k];
    if (!s) return lv >= SPEC_LV ? { ok: true, mode: 'first' } : { ok: false, why: '到 LV.' + SPEC_LV + ' 才能選專精' };
    if (s.re) return { ok: false, why: '已經重選過一次，不能再換了' };
    return lv >= RESPEC_LV ? { ok: true, mode: 're' } : { ok: false, why: '到 LV.' + RESPEC_LV + ' 可以重選一次' };
  };
  R.pickSpec = function (x, k, lv, d) {
    var c = R.canSpec(x, k, lv); if (!c.ok) return c;
    if (!(SPEC[k] || []).some(function (s) { return s[0] === d; })) return { ok: false, why: '沒有這個方向' };
    if (c.mode === 're' && x.sp[k].d === d) return { ok: false, why: '現在就是這個方向' };
    x.sp[k] = { d: d, re: c.mode === 're' ? 1 : 0 }; return { ok: true, mode: c.mode };
  };
  // —— 里程碑 ——
  R.certId = function (k, m) { return 'growth.cert.' + k + '.' + m; };
  R.titleAt = function (k, m) { var i = MILE.indexOf(m); return i >= 0 && TITLES[k] ? TITLES[k][i] : ''; };
  // 目前的稱號：已經到過的最高里程碑（沒到 LV.5 就還沒有）
  R.title = function (k, lv) { var t = ''; MILE.forEach(function (m) { if (lv >= m) t = R.titleAt(k, m); }); return t; };
  // st：got 領過了、ready 可以領、lock 還沒到；領過＝進度有記，或收藏裡已經有那張證書
  R.miles = function (x, k, lv, items) {
    var got = x.ms[k] || [], has = {}; (items || []).forEach(function (it) { if (it && it.id) has[it.id] = 1; });
    return MILE.map(function (m) { var g = got.indexOf(m) >= 0 || !!has[R.certId(k, m)]; return { lv: m, title: R.titleAt(k, m), coin: MILE_COIN[m] || 0, st: g ? 'got' : lv >= m ? 'ready' : 'lock' }; });
  };
  R.mileFx = function (k, m) {
    var n = (SKILLS.filter(function (s) { return s[0] === k; })[0] || ['', k])[1];
    var fx = { items: [{ id: R.certId(k, m), n: n + '證書・LV.' + m, cat: '證書', from: '技能樹', note: '稱號「' + R.titleAt(k, m) + '」。' + n + '練到 LV.' + m + ' 的紀念。', rare: m >= 50 ? '稀有' : '' }] };
    if (MILE_COIN[m]) fx.coin = MILE_COIN[m];
    return fx;
  };
  // 有幾個里程碑可以領（總覽上顯示用）
  R.readyCount = function (x, skills, items) { var n = 0; (skills || []).forEach(function (s) { R.miles(x, s.k, s.lv, items).forEach(function (m) { if (m.st === 'ready') n++; }); }); return n; };
  // —— 練習 ——
  R.whereText = function (w) { return w === 'home' ? '在家' : w === 'any' ? '城裡哪裡都可以' : w.hint; };
  R.whereOk = function (w, s) {
    if (s.virt) return { ok: false, why: '先離開靈網' };
    if (w === 'any') return { ok: true };
    if (w === 'home') return s.atHome ? { ok: true } : { ok: false, why: '回家才能練' };
    if (w.out && s.atHome) return { ok: false, why: '要出門，' + w.hint };
    if (w.t.indexOf(s.locType) < 0) return { ok: false, why: '要' + w.hint };
    return { ok: true };
  };
  R.practiceFx = function (x, k, p) {
    var xp = R.gain(p.xp, R.boosted(x, k, p)), fx = { min: p.min, en: -p.en, skill: {} }; fx.skill[k] = xp;
    if (p.coin) fx.coin = -p.coin;
    if (p.inv) { fx.inv = {}; each(p.inv, function (id, n) { fx.inv[id] = -n; }); }
    return fx;
  };
  // 這個練習現在能不能做：{ ok, why, fx, xp, boosted }。check 是 H.check（測試可以傳假的）
  R.plan = function (x, k, p, s, check) {
    var boosted = R.boosted(x, k, p), fx = R.practiceFx(x, k, p), out = { ok: false, why: '', fx: fx, xp: fx.skill[k], boosted: boosted };
    var w = R.whereOk(p.where, s); if (!w.ok) { out.why = w.why; return out; }
    if (s.en < EN_MIN) { out.why = '太累了，先休息'; out.tired = true; return out; }
    if (R.left(x, k, s.day) <= 0) { out.why = '今天已經練 ' + DAILY + ' 次了，明天再來'; return out; }
    var c = check ? check(fx) : { ok: true }; if (!c.ok) { out.why = c.err || '現在不能做'; return out; }
    out.ok = true; return out;
  };
  R.record = function (x, k, day) { var pr = R.today(x, day); pr.c[k] = Math.min(DAILY, (pr.c[k] || 0) + 1); pr.st = Math.min(99, pr.st + 1); };
  R.costText = function (p, nameOf) {
    var L = [p.min + ' 分', '精力 −' + p.en];
    if (p.coin) L.push(p.coin + ' NC');
    each(p.inv, function (id, n) { L.push((nameOf ? nameOf(id) : id) + ' ×' + n); });
    return L.join('・');
  };
  // —— 衣櫃 ——
  R.setName = function (n, i) { var t = String(n == null ? '' : n).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 10); return t || '穿搭 ' + ((i || 0) + 1); };
  R.avPick = function (av) { var o = {}; AV_KEYS.forEach(function (k) { o[k] = av && int(av[k]) ? av[k] : 0; }); return o; };
  // 選的東西是不是都在新霓市給的範圍內（先驗證，才不會扣了時間卻換不成）
  R.avValid = function (o, opts) {
    if (!o || !opts) return { ok: false, err: '讀不到可以換的款式' };
    for (var i = 0; i < AV_KEYS.length; i++) { var k = AV_KEYS[i], L = opts[AV_LIST[k]]; if (!Array.isArray(L) || !int(o[k]) || o[k] < 0 || o[k] >= L.length) return { ok: false, err: '「' + AV_LAB[k] + '」這個款式現在沒有了' }; }
    return { ok: true };
  };
  R.avDiff = function (a, b) { return AV_KEYS.filter(function (k) { return a[k] !== b[k]; }); };
  R.avSame = function (a, b) { return !R.avDiff(a, b).length; };
  R.addSet = function (x, name, o) { if (x.w.sets.length >= SETS_MAX) return { ok: false, err: '最多存 ' + SETS_MAX + ' 套，先刪掉一套' }; x.w.sets.push({ n: R.setName(name, x.w.sets.length), o: R.avPick(o) }); return { ok: true }; };
  R.delSet = function (x, i) { if (i < 0 || i >= x.w.sets.length) return false; x.w.sets.splice(i, 1); return true; };
  // —— 食物保存期限 ——
  // f.b[代號] = [[入手那天, 數量], …]（舊的在前面，先進先出）。keepOf(代號) 回傳保存天數（0＝不會壞；null＝目錄裡查不到，先不動它）
  // broken：現在冰箱是不是壞的。上次看的時候壞著、過了幾天現在還壞著，才算「這幾天都沒冰」，每天多老一天。
  R.sync = function (f, inv, day, keepOf, broken) {
    var ch = false, n = f.d && day > f.d ? day - f.d : 0;
    if (n > 0 && f.fb && broken) each(f.b, function (id, L) { L.forEach(function (b) { b[0] -= n; }); ch = true; });
    if (f.d !== day) { f.d = day; ch = true; }
    if ((f.fb ? 1 : 0) !== (broken ? 1 : 0)) { f.fb = broken ? 1 : 0; ch = true; }
    inv = inv || {};
    Object.keys(f.b).forEach(function (id) {
      var have = inv[id] > 0 ? inv[id] : 0, keep = keepOf(id);
      if (keep === null && have > 0) return;                       // 目錄還沒載到這樣東西：先留著
      if (!have || !keep) { delete f.b[id]; ch = true; }
    });
    var count = Object.keys(f.b).length;
    Object.keys(inv).forEach(function (id) {
      var have = inv[id]; if (!(have > 0)) return; var keep = keepOf(id); if (!keep) return;
      var L = f.b[id], sum = 0; if (L) L.forEach(function (b) { sum += b[1]; });
      if (have > sum) {
        if (!L) { if (count >= FRESH_IDS_MAX) return; L = f.b[id] = []; count++; }
        var last = L[L.length - 1];
        if (last && last[0] === day) last[1] += have - sum; else L.push([day, have - sum]);
        while (L.length > BATCH_MAX) { L[1][1] += L[0][1]; L[1][0] = Math.min(L[0][0], L[1][0]); L.shift(); }   // 批次太多：把最舊的兩批併成一批（算比較舊的那天）
        ch = true;
      } else if (have < sum) {
        var cut = sum - have;
        while (cut > 0 && L.length) { if (L[0][1] <= cut) { cut -= L[0][1]; L.shift(); } else { L[0][1] -= cut; cut = 0; } }
        ch = true;
      }
    });
    return ch;
  };
  // 一批還剩幾天：入手那天 + 保存天數 − 今天。0＝今天到期（今天還能吃），負的＝過期了
  R.daysLeft = function (batchDay, keep, day) { return batchDay + keep - day; };
  // 一樣東西的新鮮度：{ total, ok（還新鮮）, soon（剩 1 天內）, bad（過期）, due（最早到期的那一天，0＝不會壞或沒有） }
  R.fresh = function (f, id, have, day, keep) {
    var o = { total: have > 0 ? have : 0, ok: 0, soon: 0, bad: 0, due: 0 };
    if (!keep || !o.total) { o.ok = o.total; return o; }
    var L = (f.b[id] || []), seen = 0;
    L.forEach(function (b) { var left = R.daysLeft(b[0], keep, day); seen += b[1]; if (left < 0) o.bad += b[1]; else if (left <= 1) o.soon += b[1]; else o.ok += b[1]; var due = b[0] + keep; if (!o.due || due < o.due) o.due = due; });
    if (seen < o.total) { o.ok += o.total - seen; if (!o.due) o.due = day + keep; }      // 還沒記到的當作今天才拿到
    return o;
  };
  // 全部背包的整理：{ bad:[{id, n, due, late}], soon:[{id, n, due, left}], okN, today（今天到期或已過期的總數量） }
  R.report = function (f, inv, day, keepOf) {
    var out = { bad: [], soon: [], okN: 0, today: 0 };
    Object.keys(inv || {}).forEach(function (id) {
      var have = inv[id]; if (!(have > 0)) return; var keep = keepOf(id); if (!keep) return;
      var bad = 0, soon = 0, seen = 0, dBad = 0, dSoon = 0;
      (f.b[id] || []).forEach(function (b) {
        var left = R.daysLeft(b[0], keep, day), due = b[0] + keep; seen += b[1];
        if (left < 0) { bad += b[1]; if (!dBad || due < dBad) dBad = due; }
        else if (left <= 1) { soon += b[1]; if (!dSoon || due < dSoon) dSoon = due; }
        if (left <= 0) out.today += b[1];
      });
      out.okN += Math.max(0, have - bad - soon);
      if (bad) out.bad.push({ id: id, n: bad, due: dBad, late: day - dBad });
      if (soon) out.soon.push({ id: id, n: soon, due: dSoon, left: dSoon - day });
    });
    out.bad.sort(function (a, b) { return a.due - b.due; }); out.soon.sort(function (a, b) { return a.due - b.due; });
    return out;
  };
  R.size = function (x) { return JSON.stringify(x).length; };

  // ======================= 模組狀態 =======================
  var M = { id: 'growth', x: null, sources: {} };
  function keepOf(id) { var C = CAT(); if (!C) return null; var it = C.get(id); return it ? (it.keep | 0) : null; }
  function nameOf(id) { var C = CAT(); return (C && C.name(id)) || id; }
  function brokenFridge(s) { return !!(s && s.flags && s.flags['home.broken'] === 'fridge'); }
  function reload() { M.x = R.norm(M.H ? M.H.ext('growth') : null); return M.x; }
  function save() { if (M.H && M.x) M.H.setExt('growth', M.x); }
  // 比對背包、更新新鮮度的批次；有變才存
  function syncFresh(s) {
    if (!M.H) return false; s = s || M.H.snap(); if (!s || s.scr !== 'city') return false;
    if (!M.x) reload();
    var ch = R.sync(M.x.f, s.inv, s.day, keepOf, brokenFridge(s));
    if (ch) save();
    return ch;
  }
  function skillOf(k) { var L = M.H.skills(); for (var i = 0; i < L.length; i++) if (L[i].k === k) return L[i]; return { k: k, n: k, xp: 0, lv: 1, next: 12 }; }
  function meta(k) { return SKILLS.filter(function (s) { return s[0] === k; })[0] || [k, k, '◆']; }
  // 這個練習用到的材料，物品目錄裡都有嗎（例如花種子是場所模組的東西；那個模組沒載入時就不列這個練習）
  function usable(p) { var ok = true; each(p.inv, function (id) { var C = CAT(); if (!C || !C.get(id)) ok = false; }); return ok; }
  function practices(k) { return (PRACTICE[k] || []).filter(usable); }

  // ======================= 畫面 =======================
  var CSS = [
    '.ngr .nui-chip{min-height:44px}',
    '.ngr-sec{font-family:Orbitron,"Noto Sans TC",sans-serif;font-size:11px;letter-spacing:.2em;color:#8FF6FF;margin:16px 2px 4px}',
    '.ngr-sk{display:block;width:100%;min-height:64px;padding:12px 14px;margin:8px 0;border:0;border-radius:18px;font:inherit;color:#F2F4FF;text-align:left;background:rgba(0,0,0,.28);box-shadow:inset 0 0 0 1px rgba(190,200,255,.12);cursor:pointer}',
    '.ngr-sk:active{transform:scale(.985)}',
    '.ngr-sk .l1{display:flex;align-items:center;gap:8px;min-width:0}',
    '.ngr-sk .ic{flex:none;font-size:20px;width:26px;text-align:center}',
    '.ngr-sk .nm{font-size:15.5px;font-weight:800;white-space:nowrap}',
    '.ngr-sk .ti{flex:1;min-width:0;font-size:12px;color:#FFE38A;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.ngr-sk .lv{flex:none;font-family:Orbitron,"Noto Sans TC",sans-serif;font-size:13px;font-weight:700;color:#8FF6FF}',
    '.ngr-sk .l2{display:flex;justify-content:space-between;gap:8px;font-size:12px;line-height:18px;color:#9AA3C6;margin-top:6px}',
    '.ngr-sk .l2 span{min-width:0}',
    '.ngr-sk .nui-bar{margin-top:8px}',
    '.ngr-tag{display:inline-block;font-size:11px;line-height:18px;padding:0 8px;border-radius:9px;margin-left:6px;background:rgba(255,227,138,.16);color:#FFE38A;vertical-align:1px}',
    '.ngr-tag.g{background:rgba(155,227,139,.16);color:#B8F0C0}.ngr-tag.o{background:rgba(255,255,255,.08);color:#A9B3D8}',
    '.ngr-err{margin:8px 0;padding:10px 14px;border-radius:14px;font-size:13.5px;line-height:20px;color:#FFD3CC;background:rgba(255,120,110,.14);box-shadow:inset 0 0 0 1px rgba(255,140,140,.3);white-space:pre-line}',
    '.ngr-ok{margin:8px 0;padding:10px 14px;border-radius:14px;font-size:13.5px;line-height:20px;color:#CFF5D4;background:rgba(120,220,140,.12);box-shadow:inset 0 0 0 1px rgba(155,227,139,.28);white-space:pre-line}',
    '.ngr-pv{display:flex;gap:14px;align-items:center;border-radius:22px;padding:14px;margin:8px 0;background:linear-gradient(120deg,rgba(255,79,216,.12),rgba(65,232,255,.08));box-shadow:inset 0 0 0 1px rgba(190,200,255,.16)}',
    '.ngr-doll{flex:none;width:84px;text-align:center}.ngr-doll svg{display:block;width:84px;height:100px}.ngr-doll small{display:block;font-size:10px;line-height:14px;color:#8F98BE;margin-top:2px}',
    '.ngr-pv dl{flex:1;min-width:0;margin:0;display:grid;grid-template-columns:auto 1fr;gap:4px 10px;font-size:13px;line-height:20px}',
    '.ngr-pv dt{color:#8F98BE}.ngr-pv dd{margin:0;color:#E6E9FF;min-width:0;word-break:break-word}.ngr-pv dd.ch{color:#FFE38A;font-weight:700}.ngr-pv dd s{color:#7F88AE;font-weight:400;margin-right:4px}',
    '.ngr-sw{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:8px 0}',
    '.ngr-sw button{min-height:64px;padding:8px 4px;border:0;border-radius:16px;font:inherit;font-size:12px;color:#C9CFEE;background:rgba(255,255,255,.05);box-shadow:inset 0 0 0 1px rgba(200,210,255,.14);cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:6px}',
    '.ngr-sw button i{width:28px;height:28px;border-radius:14px;box-shadow:inset 0 0 0 2px rgba(255,255,255,.35)}',
    '.ngr-sw button[aria-pressed="true"]{color:#fff;background:linear-gradient(110deg,rgba(255,79,216,.4),rgba(65,232,255,.3));box-shadow:inset 0 0 0 1px rgba(255,255,255,.4)}',
    '.ngr-opt{display:flex;align-items:center;gap:12px;width:100%;min-height:56px;padding:8px 14px;margin:8px 0;border:0;border-radius:16px;font:inherit;color:#F2F4FF;text-align:left;background:rgba(0,0,0,.28);box-shadow:inset 0 0 0 1px rgba(190,200,255,.12);cursor:pointer}',
    '.ngr-opt[aria-pressed="true"]{background:linear-gradient(110deg,rgba(255,79,216,.28),rgba(65,232,255,.2));box-shadow:inset 0 0 0 1px rgba(255,255,255,.38)}',
    '.ngr-opt i{flex:none;width:36px;height:36px;border-radius:12px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.3)}',
    '.ngr-opt .tx{flex:1;min-width:0}.ngr-opt .tx b{display:block;font-size:15px}.ngr-opt .tx span{display:block;font-size:12px;line-height:17px;color:#9AA3C6;margin-top:2px}',
    '.ngr-in{display:block;width:100%;box-sizing:border-box;min-height:46px;padding:0 14px;margin:8px 0;border:0;border-radius:14px;font:inherit;font-size:15px;color:#F2F4FF;background:rgba(0,0,0,.32);box-shadow:inset 0 0 0 1px rgba(190,200,255,.22)}',
    '.ngr-in::placeholder{color:#7F88AE}',
    '.ngr-two{display:flex;gap:8px;margin-top:8px}.ngr-two>*{flex:1;min-width:0}'
  ].join('\n');
  function css() { if (document.getElementById('ngr-css')) return; var s = document.createElement('style'); s.id = 'ngr-css'; s.textContent = CSS; document.head.appendChild(s); }
  function E(t, a, k) { return UI().el(t, a, k); }

  var SC = [];
  function openScreen(o, draw) {
    css();
    var sc = { draw: draw, o: o };
    sc.h = UI().open({ kick: o.kick, title: o.title, sub: o.sub, back: SC.length > 0, onClose: function () { var i = SC.indexOf(sc); if (i >= 0) SC.splice(i, 1); if (!SC.length && M.holdT) { clearTimeout(M.holdT); M.holdT = 0; M.holdUntil = 0; } if (o.onClose) try { o.onClose(); } catch (e) {} redrawAll(); } });
    sc.h.el.classList.add('ngr'); sc.h.el.setAttribute('data-ngr', o.id);
    SC.push(sc); redraw(sc); return sc;
  }
  // 重要動作後短暫鎖住畫面內容，避免連點打到重畫後同位置的新按鈕
  function hold(ms) {
    M.holdUntil = Date.now() + (ms || 450); clearTimeout(M.holdT);
    M.holdT = setTimeout(function () { M.holdT = 0; M.holdUntil = 0; SC.forEach(function (sc) { if (!sc.h.closed) { sc.h.body.style.pointerEvents = ''; var f = sc.h.el.querySelector('.nui-foot'); if (f) f.style.pointerEvents = ''; } }); }, ms || 450);
  }
  function redraw(sc) {
    if (sc.h.closed) return; var top = sc.h.body.scrollTop; sc.h.clear();
    var held = M.holdUntil && Date.now() < M.holdUntil;
    sc.h.body.style.pointerEvents = held ? 'none' : '';
    try { sc.draw(sc.h, sc); } catch (e) { console.warn('[新霓市・成長]', e); sc.h.body.appendChild(UI().note('畫面出了點問題：' + (e && e.message))); }
    var f = sc.h.el.querySelector('.nui-foot'); if (f && held) f.style.pointerEvents = 'none';
    sc.h.body.scrollTop = top;
  }
  function redrawAll() { SC.slice().forEach(redraw); }
  function sec(h, t) { h.body.appendChild(E('div', { class: 'ngr-sec', text: t })); }
  function flash(t, bad) { M.msg = { t: t, bad: !!bad }; }
  function showFlash(h) { if (!M.msg) return; h.body.appendChild(E('div', { class: M.msg.bad ? 'ngr-err' : 'ngr-ok', role: M.msg.bad ? 'alert' : 'status', text: M.msg.t })); M.msg = null; }
  function head(s) { return s.hhmm + ' · 精力 ' + Math.round(s.en) + ' · ' + s.coin + ' NC'; }
  function ready() { return !!(M.H && UI() && M.H.snap().scr === 'city'); }

  // ---------- 技能樹：總覽 ----------
  function openSkills() {
    if (!ready()) return null; reload();
    return openScreen({ id: 'skills', kick: 'SKILL TREE', title: '技能樹' }, function (h) {
      var s = M.H.snap(), x = reload(), L = M.H.skills();
      h.setTitle('技能樹', head(s));
      var rc = R.readyCount(x, L, s.items);
      h.body.appendChild(UI().note('12 種技能，LV.1–100。點一種技能看怎麼練；同一種技能每天最多練 ' + DAILY + ' 次。' + (rc ? '有 ' + rc + ' 個里程碑獎勵可以領。' : '')));
      restBox(h, s, x);
      L.forEach(function (sk) {
        var m = meta(sk.k), p = R.progress(sk.xp), ti = R.title(sk.k, sk.lv), left = R.left(x, sk.k, s.day);
        var canGet = R.miles(x, sk.k, sk.lv, s.items).some(function (q) { return q.st === 'ready'; });
        var b = E('button', { class: 'ngr-sk', type: 'button', 'data-skill': sk.k, 'aria-label': sk.n + ' 等級 ' + sk.lv }, [
          E('div', { class: 'l1' }, [E('span', { class: 'ic', text: m[2], 'aria-hidden': 'true' }), E('span', { class: 'nm', text: sk.n }), E('span', { class: 'ti', text: ti ? '「' + ti + '」' : '' }), E('span', { class: 'lv', text: 'LV.' + sk.lv })]),
          UI().bar(p.pct),
          E('div', { class: 'l2' }, [E('span', { text: sk.lv >= 100 ? '已經滿級' : '離下一級還差 ' + p.next + ' 經驗' }), E('span', { text: canGet ? '有獎勵可以領' : left ? '今天還能練 ' + left + ' 次' : '今天練滿了' })])
        ]);
        b.addEventListener('click', function () { openSkill(sk.k); });
        h.body.appendChild(b);
      });
    });
  }
  // 休息提醒：連續練 3 次、或精力太低
  function restBox(h, s, x) {
    if (s.en < EN_MIN) {
      h.body.appendChild(UI().card({ title: '你累了，先休息', art: '🌙', state: '精力 ' + Math.round(s.en) + '，低於 ' + EN_MIN + ' 不能練習', tone: 'warn', desc: '累的時候練不進去。睡一覺，明天精神好再來。', actions: [
        { n: '去睡覺', sub: '直接回家睡到明天早上', icon: '🛏️', once: true, run: function () { UI().closeAll(); if (!M.H.sleep()) M.H.toast('現在沒辦法睡，等手邊的事結束再試一次'); } }
      ] }));
      return;
    }
    if (R.needRest(x, s.day)) {
      var fx = { min: 15, mood: 2 }, ck = M.H.check(fx);
      h.body.appendChild(UI().card({ title: '休息一下再繼續', art: '🍵', state: '你已經連續練了 ' + R.streak(x, s.day) + ' 次', tone: 'warn', desc: '站起來走走、喝口水、看看遠的地方。休息不會扣任何東西，想繼續練也可以。', actions: [
        { n: '休息 15 分鐘', sub: ck.ok ? '心情 +2' : '', icon: '☕', once: true, dis: !ck.ok, why: ck.err, run: function () { var r = M.H.apply(fx, 'growth:rest'); if (!r.ok) { flash(r.err, true); redrawAll(); return; } var xx = reload(); R.today(xx, M.H.snap().day).st = 0; save(); M.H.log('你放下手邊的練習，休息了十五分鐘。', 'act'); hold(); redrawAll(); } }
      ] }));
    }
  }
  // ---------- 技能樹：單一技能 ----------
  function openSkill(k) {
    if (!ready() || !PRACTICE[k]) return null;
    return openScreen({ id: 'skill', kick: 'SKILL · ' + k.toUpperCase(), title: meta(k)[1] }, function (h) {
      var s = M.H.snap(), x = reload(), sk = skillOf(k), p = R.progress(sk.xp), ti = R.title(k, sk.lv), left = R.left(x, k, s.day);
      h.el.setAttribute('data-skill', k);
      h.setTitle(meta(k)[2] + ' ' + sk.n + '　LV.' + sk.lv + (ti ? '「' + ti + '」' : ''), head(s));
      showFlash(h);
      h.body.appendChild(UI().bar(p.pct));
      h.body.appendChild(UI().kv([['經驗', sk.xp + (sk.lv >= 100 ? '（滿級）' : '　離 LV.' + (sk.lv + 1) + ' 還差 ' + p.next)], ['稱號', ti ? '「' + ti + '」' : '到 LV.5 會有第一個稱號'], ['今天', left ? '還能練 ' + left + ' 次（每天最多 ' + DAILY + ' 次）' : '已經練 ' + DAILY + ' 次了，明天再來'], ['專精', specText(x, k)]]));
      restBox(h, s, x);

      sec(h, '練習');
      practices(k).forEach(function (pr) {
        var pl = R.plan(x, k, pr, s, M.H.check);
        var c = UI().card({ title: pr.n, art: meta(k)[2], state: pl.ok ? '可以練' : pl.why, tone: pl.ok ? 'ok' : 'warn', desc: pr.d, actions: [
          { n: '開始練習', sub: R.costText(pr, nameOf) + '　→ 經驗 +' + pl.xp + (pl.boosted ? '（專精 +20%）' : ''), once: true, dis: !pl.ok, why: pl.why, run: function () { doPractice(k, pr); } }
        ] });
        c.setAttribute('data-pr', pr.k); c.setAttribute('data-ok', pl.ok ? '1' : '0');
        c.insertBefore(UI().note('地點：' + R.whereText(pr.where) + (pr.tag ? '　方向：' + specName(k, pr.tag) : '')), c.querySelector('.nui-acts'));
        h.body.appendChild(c);
      });

      sec(h, '專精');
      specBox(h, x, k, sk.lv);

      sec(h, '等級里程碑');
      R.miles(x, k, sk.lv, s.items).forEach(function (m) {
        var fx = R.mileFx(k, m.lv), reward = '證書' + (m.coin ? '＋' + m.coin + ' NC' : '');
        var ck = m.st === 'ready' ? M.H.check(fx) : { ok: false };
        var r = UI().row({ icon: m.st === 'got' ? '🏅' : m.st === 'ready' ? '🎁' : '🔒', title: 'LV.' + m.lv + '「' + m.title + '」', sub: m.st === 'got' ? '已經領過 ' + reward : m.st === 'ready' ? '領取 ' + reward : '到 LV.' + m.lv + ' 可以領 ' + reward, right: m.st === 'got' ? '已領' : m.st === 'ready' ? '領取' : '未達成', once: true, dis: m.st !== 'ready' || !ck.ok, why: m.st === 'ready' && !ck.ok ? ck.err : m.st === 'got' ? '已經領過 ' + reward : '到 LV.' + m.lv + ' 可以領 ' + reward, run: function () { claim(k, m.lv); } });
        r.setAttribute('data-mile', String(m.lv)); r.setAttribute('data-st', m.st);
        h.body.appendChild(r);
      });

      sec(h, '在城裡怎麼練');
      var how = practices(k).map(function (pr) { return '・' + pr.n + '（' + R.whereText(pr.where) + '，' + pr.min + ' 分）'; });
      (M.sources[k] || []).forEach(function (t) { how.push('・' + t); });
      h.body.appendChild(E('p', { class: 'nui-p', style: { whiteSpace: 'pre-line' }, text: how.join('\n') }));
      h.body.appendChild(UI().note('這裡只列出現在真的能拿到「' + sk.n + '」經驗的方式。之後城裡的打工或小遊戲開放新的來源時，會自動出現在這裡。'));
    });
  }
  function specName(k, d) { var s = (SPEC[k] || []).filter(function (z) { return z[0] === d; })[0]; return s ? s[1] : ''; }
  function specText(x, k) { var d = R.specOf(x, k); return d ? specName(k, d) + '（同方向的練習經驗 +20%）' : '還沒選（LV.' + SPEC_LV + ' 開放）'; }
  function boostedNames(k, d) { return practices(k).filter(function (p) { return p.tag === d; }).map(function (p) { return '「' + p.n + '」'; }).join(''); }
  function specBox(h, x, k, lv) {
    var cur = R.specOf(x, k), can = R.canSpec(x, k, lv);
    h.body.appendChild(UI().note('LV.' + SPEC_LV + ' 可以選一個方向：同方向的練習多拿 20% 經驗（四捨五入，單次最多 ' + XP_CAP + '）。到 LV.' + RESPEC_LV + ' 可以重選一次，之後就固定了。'));
    (SPEC[k] || []).forEach(function (sp) {
      var on = cur === sp[0], dis = on || !can.ok;
      var r = UI().row({ icon: on ? '⭐' : '◇', title: sp[1] + (on ? '（目前的專精）' : ''), sub: sp[2] + ' 加成：' + boostedNames(k, sp[0]), right: on ? '使用中' : can.ok ? (can.mode === 're' ? '重選' : '選這個') : '', dis: dis, why: on ? sp[2] + ' 加成：' + boostedNames(k, sp[0]) : sp[2] + '（' + can.why + '）', run: function () { askSpec(k, sp); } });
      if (on) r.style.opacity = '1';
      r.setAttribute('data-spec', sp[0]); r.setAttribute('data-on', on ? '1' : '0');
      h.body.appendChild(r);
    });
  }
  function askSpec(k, sp) {
    var x = reload(), lv = skillOf(k).lv, can = R.canSpec(x, k, lv); if (!can.ok) { flash(can.why, true); redrawAll(); return; }
    UI().choice({ kick: 'SPECIALTY', title: (can.mode === 're' ? '重選專精：' : '選專精：') + sp[1], text: sp[2] + '\n以後' + boostedNames(k, sp[0]) + '每次多拿 20% 經驗。\n' + (can.mode === 're' ? '這是唯一一次重選的機會，選了就固定了。' : '到 LV.' + RESPEC_LV + ' 還可以重選一次。'), choices: [
      { n: '就選「' + sp[1] + '」', run: function () { var xx = reload(), r = R.pickSpec(xx, k, skillOf(k).lv, sp[0]); if (!r.ok) { flash(r.why, true); redrawAll(); return; } save(); M.H.log(meta(k)[1] + '的專精選了「' + sp[1] + '」。', 'sys'); flash('專精選好了：' + sp[1] + '。'); hold(); redrawAll(); } },
      { n: '再想想', hint: '什麼都不會改變', run: function () { redrawAll(); } }
    ] });
  }
  function doPractice(k, pr) {
    if (M.holdUntil && Date.now() < M.holdUntil) { redrawAll(); return; }
    var s = M.H.snap(), x = reload(), pl = R.plan(x, k, pr, s, M.H.check);
    if (!pl.ok) { flash(pl.why, true); redrawAll(); return; }
    var lv0 = skillOf(k).lv, r = M.H.apply(pl.fx, 'growth:practice:' + k + '.' + pr.k);
    if (!r.ok) { flash(r.err || '現在不能做', true); redrawAll(); return; }
    R.record(x, k, s.day); save();
    var lv1 = skillOf(k).lv, left = R.left(x, k, s.day);
    M.H.log('你花了 ' + pr.min + ' 分鐘「' + pr.n + '」，' + meta(k)[1] + '經驗 +' + pl.xp + (lv1 > lv0 ? '，升到 LV.' + lv1 + '！' : '。'), 'act');
    flash('練完了：' + meta(k)[1] + '經驗 +' + pl.xp + (lv1 > lv0 ? '，升到 LV.' + lv1 : '') + '。' + (left ? '今天還能練 ' + left + ' 次。' : '今天練滿 ' + DAILY + ' 次了。') + (R.needRest(x, s.day) ? '\n你已經連續練了 ' + R.streak(x, s.day) + ' 次，休息一下吧。' : ''));
    syncFresh(M.H.snap());
    hold(); redrawAll();
  }
  function claim(k, m) {
    if (M.holdUntil && Date.now() < M.holdUntil) { redrawAll(); return; }
    var s = M.H.snap(), x = reload(), st = R.miles(x, k, skillOf(k).lv, s.items).filter(function (q) { return q.lv === m; })[0];
    if (!st || st.st !== 'ready') { flash(st && st.st === 'got' ? '這個獎勵已經領過了' : '還沒到這個等級', true); redrawAll(); return; }
    var r = M.H.apply(R.mileFx(k, m), 'growth:mile:' + k + '.' + m);
    if (!r.ok) { flash(r.err || '現在領不了', true); redrawAll(); return; }
    x.ms[k] = MILE.filter(function (q) { return q === m || (x.ms[k] || []).indexOf(q) >= 0; }); save();
    M.H.log(meta(k)[1] + '到了 LV.' + m + '，拿到稱號「' + st.title + '」和一張證書。', 'sys');
    flash('領到了：' + meta(k)[1] + '證書・LV.' + m + (st.coin ? '、' + st.coin + ' NC' : '') + '。證書收在背包的收藏裡。');
    hold(); redrawAll();
  }

  // ---------- 城內衣櫃 ----------
  var WT = [['hb', '後髮'], ['hf', '前髮'], ['hc', '髮色'], ['outfit', '服裝'], ['acc', '配件'], ['sets', '穿搭存檔']];
  function optName(opts, k, i) { var L = opts[AV_LIST[k]] || [], v = L[i]; if (v == null) return '（沒有這個款式）'; return k === 'hc' ? (HC_NAME[String(v).toUpperCase()] || '髮色 ' + (i + 1)) : String(v); }
  function outfitInfo(n) { return OUTFIT_INFO[n] || ['#3A4060', '#8FF6FF', '']; }
  function doll(opts, o) {
    var hc = String((opts.hairColor || [])[o.hc] || '#555'), oi = outfitInfo((opts.outfit || [])[o.outfit]);
    var ok = /^#[0-9a-f]{3,8}$/i; if (!ok.test(hc)) hc = '#555';
    var svg = '<svg viewBox="0 0 84 100" aria-hidden="true"><path d="M12 100c0-22 12-34 30-34s30 12 30 34z" fill="' + oi[0] + '"/><path d="M30 68l12 14 12-14" fill="none" stroke="' + oi[1] + '" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="42" cy="38" r="20" fill="#E9DCE6"/><path d="M20 40c-2-18 8-30 22-30s24 12 22 30c-3-9-9-14-22-14s-19 5-22 14z" fill="' + hc + '"/></svg>';
    return E('div', { class: 'ngr-doll' }, [E('div', { html: svg }), E('small', { text: '配色示意' })]);
  }
  function previewBox(opts, cur, draft) {
    var dl = E('dl');
    AV_KEYS.forEach(function (k) {
      var ch = cur[k] !== draft[k];
      dl.appendChild(E('dt', { text: AV_LAB[k] }));
      dl.appendChild(E('dd', { class: ch ? 'ch' : '', 'data-pv': k }, ch ? [E('s', { text: optName(opts, k, cur[k]) }), '→ ' + optName(opts, k, draft[k])] : [optName(opts, k, cur[k])]));
    });
    return E('div', { class: 'ngr-pv', 'data-ch': String(R.avDiff(cur, draft).length) }, [doll(opts, draft), dl]);
  }
  function canDress(s) { return !s.virt && (s.atHome || !!M.fitting); }
  // 換上：先驗證款式都在範圍內 → 花 10 分鐘 → 才真的換（任何一步不行都不會白扣時間）
  function wear(target, label) {
    if (M.holdUntil && Date.now() < M.holdUntil) { redrawAll(); return false; }
    var s = M.H.snap(), opts = M.H.avOpts(), cur = R.avPick(s.av);
    if (!canDress(s)) { flash('回家才能換', true); redrawAll(); return false; }
    var v = R.avValid(target, opts); if (!v.ok) { flash(v.err, true); redrawAll(); return false; }
    if (R.avSame(cur, target)) { flash('現在就是這樣穿的', true); redrawAll(); return false; }
    var ck = M.H.check({ min: DRESS_MIN }); if (!ck.ok) { flash(ck.err, true); redrawAll(); return false; }
    var r = M.H.apply({ min: DRESS_MIN }, 'growth:dress'); if (!r.ok) { flash(r.err || '現在不能換', true); redrawAll(); return false; }
    var r2 = M.H.setAvatar(R.avPick(target));
    if (!r2.ok) { flash('沒有換成：' + (r2.err || '原因不明') + '。', true); redrawAll(); return false; }
    M.draft = R.avPick(target);
    M.H.log('你花了 ' + DRESS_MIN + ' 分鐘換了造型' + (label ? '（' + label + '）' : '') + '。', 'act');
    flash('換好了' + (label ? '：' + label : '') + '。');
    hold(); redrawAll(); return true;
  }
  function openWardrobe(o) {
    if (!ready()) return null; reload();
    M.fitting = !!(o && o.fitting); M.draft = null; M.wt = 'outfit'; M.setName = '';
    return openScreen({ id: 'wardrobe', kick: M.fitting ? 'FITTING ROOM' : 'WARDROBE', title: M.fitting ? '試衣間' : '衣櫃', onClose: function () { M.fitting = false; M.draft = null; } }, function (h) {
      var s = M.H.snap(), x = reload(), opts = M.H.avOpts(), cur = R.avPick(s.av), ok = canDress(s);
      if (!M.draft) M.draft = cp(cur);
      var draft = M.draft, nd = R.avDiff(cur, draft).length;
      h.setTitle(M.fitting ? '試衣間' : '衣櫃', s.hhmm + ' · ' + (ok ? '換一次造型花 ' + DRESS_MIN + ' 分鐘' : '回家才能換，現在只能看'));
      showFlash(h);
      h.body.appendChild(previewBox(opts, cur, draft));
      h.body.appendChild(UI().note(nd ? '黃色的是你想換的部分。按下面的「換上」才會真的換。' : '點下面的款式先看看，按「換上」才會真的換。圖是配色示意，實際樣子看城裡的角色頭像。'));
      h.body.appendChild(UI().chips(WT, M.wt, function (k) { M.wt = k; redrawAll(); }));
      if (M.wt === 'sets') setsTab(h, s, x, opts, cur, draft, ok);
      else if (M.wt === 'hc') {
        var g = E('div', { class: 'ngr-sw', role: 'group', 'aria-label': '髮色' });
        (opts.hairColor || []).forEach(function (c, i) {
          var b = E('button', { type: 'button', 'aria-pressed': String(draft.hc === i), 'data-opt': String(i) }, [E('i', { style: { background: /^#[0-9a-f]{3,8}$/i.test(c) ? c : '#555' }, 'aria-hidden': 'true' }), optName(opts, 'hc', i) + (cur.hc === i ? '・目前' : '')]);
          b.addEventListener('click', function () { M.draft.hc = i; redrawAll(); }); g.appendChild(b);
        });
        h.body.appendChild(g);
      } else if (M.wt === 'outfit' || M.wt === 'acc') {
        var key = M.wt;
        (opts[key] || []).forEach(function (n, i) {
          var oi = key === 'outfit' ? outfitInfo(n) : null, d = key === 'outfit' ? oi[2] : (ACC_INFO[n] || '');
          var b = E('button', { class: 'ngr-opt', type: 'button', 'aria-pressed': String(draft[key] === i), 'data-opt': String(i) }, [
            oi ? E('i', { style: { background: 'linear-gradient(135deg,' + oi[0] + ' 62%,' + oi[1] + ' 62%)' }, 'aria-hidden': 'true' }) : E('span', { text: i ? '✦' : '○', style: { flex: 'none', width: '36px', textAlign: 'center', fontSize: '18px', color: '#8FF6FF' }, 'aria-hidden': 'true' }),
            E('span', { class: 'tx' }, [E('b', { text: n + (cur[key] === i ? '（目前穿的）' : '') }), d ? E('span', { text: d }) : null])
          ]);
          b.addEventListener('click', function () { M.draft[key] = i; redrawAll(); }); h.body.appendChild(b);
        });
      } else {
        var hk = M.wt;
        h.body.appendChild(UI().note((hk === 'hb' ? '後髮：後腦勺到肩膀的頭髮。' : '前髮：瀏海和臉旁邊的頭髮。') + '目前是「' + optName(opts, hk, cur[hk]) + '」。'));
        h.body.appendChild(UI().chips((opts.hair || []).map(function (n, i) { return [i, n + (cur[hk] === i ? '・目前' : '')]; }), draft[hk], function (i) { M.draft[hk] = i; redrawAll(); }));
      }
      var ck = M.H.check({ min: DRESS_MIN }), why = !ok ? '回家才能換' : !nd ? '還沒選要換什麼' : !ck.ok ? ck.err : '';
      var wb = UI().btn(nd && ok && ck.ok ? '換上（花 ' + DRESS_MIN + ' 分）' : '換上', function () { wear(M.draft, ''); }, { primary: true, dis: !!why, why: why });
      wb.setAttribute('data-act', 'wear');
      var rb = UI().btn('還原', function () { M.draft = null; redrawAll(); }, { dis: !nd, once: false }); rb.setAttribute('data-act', 'reset'); rb.style.flex = '0 0 96px';
      h.foot([rb, wb]);
    });
  }
  function setText(opts, o) { return AV_KEYS.map(function (k) { return optName(opts, k, o[k]); }).join('・'); }
  function setsTab(h, s, x, opts, cur, draft, ok) {
    var sets = x.w.sets;
    h.body.appendChild(UI().note('把搭好的造型存起來，之後一鍵換回。最多 ' + SETS_MAX + ' 套（現在 ' + sets.length + ' 套）。'));
    sets.forEach(function (st, i) {
      var v = R.avValid(st.o, opts), same = v.ok && R.avSame(cur, st.o), ck = M.H.check({ min: DRESS_MIN });
      var why = !v.ok ? v.err : same ? '現在就是這樣穿的' : !ok ? '回家才能換' : !ck.ok ? ck.err : '';
      var c = UI().card({ title: st.n, art: '👗', state: same ? '現在穿的就是這套' : v.ok ? '存好了' : '有款式已經沒有了', tone: same ? 'ok' : v.ok ? 'off' : 'warn', desc: setText(opts, st.o), actions: [
        { n: '換上這套', sub: '花 ' + DRESS_MIN + ' 分', icon: '✨', once: true, dis: !!why, why: why, run: function () { wear(st.o, st.n); } },
        { n: '先看看這套', sub: '放到上面的預覽，不會換', icon: '👀', dis: !v.ok, why: v.err, run: function () { M.draft = R.avPick(st.o); redrawAll(); } },
        { n: '刪掉這套', sub: '只刪存檔，身上的不會變', icon: '🗑️', run: function () { askDelSet(i, st.n); } }
      ] });
      c.setAttribute('data-set', String(i)); h.body.appendChild(c);
    });
    sec(h, '存一套新的');
    var full = sets.length >= SETS_MAX;
    var inp = E('input', { class: 'ngr-in', type: 'text', maxlength: '10', placeholder: '幫這套取個名字（最多 10 個字）', 'aria-label': '穿搭名稱', value: M.setName || '' });
    inp.addEventListener('input', function () { M.setName = inp.value; });
    if (full) inp.disabled = true;
    h.body.appendChild(inp);
    var mk = function (label, o, act) { var b = UI().btn(label, function () { var xx = reload(), r = R.addSet(xx, M.setName, o); if (!r.ok) { flash(r.err, true); redrawAll(); return; } save(); M.setName = ''; flash('存好了：' + xx.w.sets[xx.w.sets.length - 1].n + '。'); hold(); redrawAll(); }, { dis: full, why: '已經存滿 ' + SETS_MAX + ' 套' }); b.setAttribute('data-act', act); return b; };
    var two = E('div', { class: 'ngr-two' }, [mk('存現在穿的', cur, 'save-cur')]);
    if (R.avDiff(cur, draft).length) two.appendChild(mk('存預覽的這套', draft, 'save-draft'));
    h.body.appendChild(two);
  }
  function askDelSet(i, name) {
    UI().choice({ kick: 'WARDROBE', title: '刪掉「' + name + '」？', text: '只會刪掉這個穿搭存檔，你身上穿的不會變。刪了就找不回來。', choices: [
      { n: '刪掉', run: function () { var x = reload(); if (x.w.sets[i] && x.w.sets[i].n === name && R.delSet(x, i)) { save(); flash('刪掉了：' + name + '。'); } hold(); redrawAll(); } },
      { n: '留著', hint: '什麼都不會改變', run: function () { redrawAll(); } }
    ] });
  }

  // ---------- 冰箱與保存 ----------
  function dueText(due, day) { var d = due - day; return d < 0 ? '過期 ' + (-d) + ' 天了' : d === 0 ? '今天到期' : d === 1 ? '明天到期' : '還有 ' + d + ' 天'; }
  function openFresh() {
    if (!ready()) return null; reload();
    return openScreen({ id: 'fresh', kick: 'FRIDGE · FRESHNESS', title: '冰箱與保存' }, function (h) {
      var s = M.H.snap(); syncFresh(s); var x = M.x, rp = R.report(x.f, s.inv, s.day, keepOf), broken = brokenFridge(s);
      h.setTitle('冰箱與保存', '第 ' + s.day + ' 天 · 過期 ' + rp.bad.length + ' 樣 · 快過期 ' + rp.soon.length + ' 樣');
      showFlash(h);
      h.body.appendChild(UI().card({ title: broken ? '冰箱壞了' : '冰箱運作正常', art: '🧊', state: broken ? '食物壞得比平常快一倍' : '保存天數照物品說明', tone: broken ? 'bad' : 'ok', desc: broken ? '冰箱壞掉的期間，放著的食物每過一天會多老一天。回家在廚房的冰箱旁邊可以叫維修。' : '背包裡會壞的東西，從拿到那天開始算保存天數；同一種東西先用掉比較舊的。' }));
      sec(h, '已經過期');
      h.body.appendChild(UI().note(rp.bad.length ? '放太久了。過期的東西不會自己消失，也不會被自動丟掉，要不要丟由你決定。' : '沒有過期的東西。'));
      rp.bad.forEach(function (b) {
        var n = Math.min(30, b.n), fx = { inv: {} }; fx.inv[b.id] = -n; var ck = M.H.check(fx);
        var c = UI().card({ title: nameOf(b.id) + ' ×' + b.n, art: '🗑️', state: dueText(b.due, s.day), tone: 'bad', actions: [
          { n: '丟掉 ×' + n, sub: '只丟過期的這幾個，新鮮的會留著', icon: '🚮', dis: !ck.ok, why: ck.err, run: function () { askToss(b.id, n); } }
        ] });
        c.setAttribute('data-bad', b.id); h.body.appendChild(c);
      });
      sec(h, '快過期（剩 1 天內）');
      if (!rp.soon.length) h.body.appendChild(UI().note('沒有快過期的東西。'));
      rp.soon.forEach(function (b) { h.body.appendChild(E('div', { class: 'nui-row', style: { cursor: 'default', boxSizing: 'border-box', margin: '8px 0' }, 'data-soon': b.id }, [E('span', { text: '⏳', style: { fontSize: '22px' }, 'aria-hidden': 'true' }), E('span', { class: 'rt' }, [E('b', { text: nameOf(b.id) + ' ×' + b.n }), E('span', { text: dueText(b.due, s.day) + '，早點吃掉或用掉' })]), E('span', { class: 'rr', text: b.left <= 0 ? '今天' : '明天' })])); });
      sec(h, '還新鮮');
      var okL = []; Object.keys(s.inv || {}).forEach(function (id) { var keep = keepOf(id); if (!keep || !(s.inv[id] > 0)) return; var r = R.fresh(x.f, id, s.inv[id], s.day, keep); if (r.ok) okL.push([id, r.ok, r.due]); });
      if (!okL.length) h.body.appendChild(UI().note('背包裡沒有其他會壞的東西。'));
      else h.body.appendChild(E('p', { class: 'nui-p', 'data-okn': String(rp.okN), text: okL.map(function (q) { return nameOf(q[0]) + ' ×' + q[1]; }).join('、') }));
      h.body.appendChild(UI().note('吃東西、用材料在「背包」或家裡的冰箱。這裡記的是拿到的日子；模組加進來以前就在背包裡的東西，從第一次看到那天開始算。'));
    });
  }
  function askToss(id, n) {
    UI().choice({ kick: 'FRESHNESS', title: '丟掉 ' + nameOf(id) + ' ×' + n + '？', text: '過期的這 ' + n + ' 個會從背包拿掉，丟了就沒有了，也不會退錢。', choices: [
      { n: '丟掉', run: function () { var s = M.H.snap(); syncFresh(s); var r0 = R.fresh(M.x.f, id, (s.inv || {})[id] || 0, s.day, keepOf(id) || 0), m = Math.min(n, r0.bad); if (m <= 0) { flash('已經沒有過期的' + nameOf(id) + '了。', true); redrawAll(); return; } var fx = { inv: {} }; fx.inv[id] = -m; var r = M.H.apply(fx, 'growth:toss'); if (!r.ok) { flash(r.err || '現在丟不了', true); redrawAll(); return; } syncFresh(M.H.snap()); M.H.log('你把過期的' + nameOf(id) + ' ×' + m + ' 丟掉了。', 'act'); flash('丟掉了：' + nameOf(id) + ' ×' + m + '。'); hold(); redrawAll(); } },
      { n: '先留著', hint: '什麼都不會改變', run: function () { redrawAll(); } }
    ] });
  }

  // ======================= 模組接口 =======================
  M.init = function (H) { M.H = H; M.x = null; };
  M.on = function (type, snap) {
    if (!snap || snap.scr !== 'city') return false;
    if (type === 'life') { M.x = R.blank(); save(); syncFresh(snap); return false; }
    if (type === 'tick') { if (!M.x) reload(); syncFresh(snap); return false; }
    if (type === 'apply') return false;   // 結算通知：不重讀進度（自己正在結算時重讀，會把還沒存的練習次數蓋掉）
    reload();
    if (type === 'day' && M.x.pr.d !== snap.day) { R.today(M.x, snap.day); save(); }                       // 新的一天：次數重算
    if (type === 'arrive' || type === 'act') { var pr = M.x.pr; if (pr.st) { pr.st = 0; save(); } }   // 做了別的事、換了地方、睡了一覺：不算連續練習
    syncFresh(snap);
    if (type === 'day') {
      var rp = R.report(M.x.f, snap.inv, snap.day, keepOf);
      if (rp.today > 0 && M.x.f.wd !== snap.day) {
        M.x.f.wd = snap.day; save();
        var names = rp.bad.concat(rp.soon.filter(function (b) { return b.left <= 0; })).slice(0, 2).map(function (b) { return nameOf(b.id); }).join('、');
        M.H.toast((rp.bad.length ? '有東西過期了：' : '今天到期：') + names + (rp.bad.length + rp.soon.length > 2 ? '…' : '') + '（城市選單 → 冰箱與保存）');
      }
    }
    return false;
  };
  M.menu = function (snap) {
    if (!snap || snap.scr !== 'city') return [];
    var x = M.x || reload(), L = M.H.skills(), top = L.slice().sort(function (a, b) { return b.lv - a.lv || b.xp - a.xp; })[0];
    var rc = R.readyCount(x, L, snap.items), rp = R.report(x.f, snap.inv, snap.day, keepOf);
    return [
      { icon: '🌟', n: '技能樹', sub: rc ? '有 ' + rc + ' 個里程碑獎勵可以領' : '最高：' + top.n + ' LV.' + top.lv + '・練習、專精', run: function () { openSkills(); } },
      { icon: '🧥', n: '衣櫃', sub: snap.atHome ? '換髮型、服裝、配件，存穿搭' : '現在只能看，回家才能換', run: function () { openWardrobe(); } },
      { icon: '🧊', n: '冰箱與保存', sub: rp.bad.length ? rp.bad.length + ' 樣過期了' + (rp.soon.length ? '、' + rp.soon.length + ' 樣快過期' : '') : rp.soon.length ? rp.soon.length + ' 樣快過期' : '沒有快過期的東西', run: function () { openFresh(); } }
    ];
  };
  M.acts = function (snap) {
    if (!snap || snap.virt || snap.scr !== 'city' || !snap.atHome) return [];
    return [{ k: 'wardrobe', n: '衣櫃', sub: '換造型、穿搭存檔', run: function () { openWardrobe(); } }];
  };

  W.NeonGrowth = {
    v: 1,
    D: { SKILLS: SKILLS, MILE: MILE, MILE_COIN: MILE_COIN, TITLES: TITLES, SPEC: SPEC, PRACTICE: PRACTICE, OUTFIT_INFO: OUTFIT_INFO, ACC_INFO: ACC_INFO, DAILY: DAILY, REST_AFTER: REST_AFTER, EN_MIN: EN_MIN, XP_CAP: XP_CAP, SPEC_LV: SPEC_LV, RESPEC_LV: RESPEC_LV, SETS_MAX: SETS_MAX, DRESS_MIN: DRESS_MIN, BATCH_MAX: BATCH_MAX },
    R: R, M: M,
    ext: function () { return cp(M.H ? R.norm(M.H.ext('growth')) : R.blank()); },
    // 一樣東西的新鮮度：{ total, ok（還新鮮）, soon（剩 1 天內）, bad（過期）, due（最早到期的那一天；0＝不會壞或背包裡沒有） }
    fresh: function (id) {
      if (!M.H) return { total: 0, ok: 0, soon: 0, bad: 0, due: 0 };
      var s = M.H.snap(); if (s.scr === 'city') syncFresh(s); else if (!M.x) reload();
      return R.fresh(M.x.f, id, (s.inv || {})[id] || 0, s.day, keepOf(id) || 0);
    },
    // 目前的稱號（沒有就是空字串）
    title: function (k) { return M.H && PRACTICE[k] ? R.title(k, skillOf(k).lv) : ''; },
    // 別的模組登記「我這裡也能拿到這個技能的經驗」（顯示在技能卡的「在城裡怎麼練」）；真的會給經驗才登記
    addSource: function (k, text) { if (!PRACTICE[k] || !text) return false; var t = String(text).slice(0, 40), L = M.sources[k] = M.sources[k] || []; if (L.indexOf(t) < 0 && L.length < 8) L.push(t); return true; },
    open: {
      skills: function () { return openSkills(); },
      skill: function (k) { return openSkill(k); },
      // 衣櫃。場所模組的試衣間可以傳 { fitting: true }：不在家也能換
      wardrobe: function (o) { return openWardrobe(o); },
      fresh: function () { return openFresh(); }
    }
  };
  (W.NeonMods = W.NeonMods || []).push(M);
  if (W.NeonHost) W.NeonHost.register(M);
})();
