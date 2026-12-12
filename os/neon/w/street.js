// 新霓市・街道與公園資料包（street）——也是其他資料包的參考範例
// 規格書「14 全城公共設施及街道物件」「15.1 普通街道物件」「15.2 公園及戶外休閒物件」列出的每一樣東西都在這裡，
// 而且每一樣至少有一個真的會改變存檔的動作。五個場所都是 dist '*'、near ['*']：每個地點走出去都看得到。
//   城市街道 street.road（ST-RD）· 商店街 street.shops（ST-SH）· 街角服務站 street.service（ST-SV）
//   城市廣場 street.plaza（ST-PZ）· 社區公園 street.park（ST-PK，三個區域、清晨 5 點到晚上 11 點）
// 欄位的意思見 docs/neon-city/world.md 第 3 節；引擎是 os/neon/venue.js。
// 這一包刻意把每一種行為都用過至少一次（role、needs.coin／inv／skill／st／item／adult、set、toggle、pick、shop、box、read、
// mini＋tiers、ui、talk、photo、coll、memo、go、room、sit、emit、when、cool、cap、hours、always、處理函式 CAN／DYN／POST／VIS／LAB／OST），
// 寫新資料包時可以直接照抄。
//   - 物件狀態（st）是全城共用一份（同一個代號只有一份）：路燈、置物櫃在每個地點看到的是同一個；
//     冷卻、每日次數、拍照則是每個地點各算各的（引擎自動在鍵後面加上地點）。
//   - aka：規格書上同一樣東西的其他叫法（對照用，引擎不讀）。
(function () {
  'use strict';
  var G = typeof window !== 'undefined' ? window : globalThis;
  var W = G.NeonWorld; if (!W) return;

  // —— 物品（進 NeonCatalog；代號用資料包名稱開頭）——
  var ITEMS = {
    'street.soda': { n: '彈珠汽水', cat: '飲料', p: 25, keep: 0, use: { en: 3, mood: 3, min: 3 }, desc: '自動販賣機最上排的玻璃瓶汽水，打開時彈珠會叮一聲掉下去。' },
    'street.postcard': { n: '城市明信片', cat: '文具', p: 15, keep: 0, desc: '印著新霓市夜景的明信片，背面留了一大塊可以寫字的地方。' },
    'street.stamp': { n: '郵票', cat: '文具', p: 8, keep: 0, desc: '一張小小的郵票，貼在明信片右上角就能寄出去。' },
    'street.birdseed': { n: '小米穀子', cat: '日用品', p: 12, keep: 0, desc: '公園管理處賣的一小包穀子，只能倒進鳥屋的餵食盤。' }
  };

  // —— 閱讀內容 ——（{distName} {loc} 會換成玩家現在所在的區和地點）
  var TXT = {
    'street.sign': '藍底白字的路牌寫著「{distName}・{loc}」，底下一行小字是往城市廣場和社區公園的方向。\n路牌的柱子上貼著一張褪色的貼紙：「迷路的時候抬頭看一下，城市一直都在告訴你你在哪裡。」',
    'street.bus': '站牌上的班次表：\n・環城線　每 12 分鐘一班，06:00 到 24:00\n・夜貓線　24:00 以後每 30 分鐘一班，只停大站\n・跨區快線　每小時整點發車\n表的最下面用麥克筆加了一行：「下雨天會慢一點，請大家多等一下。」',
    'street.works': '施工告示：\n「{distName}人行道拓寬工程」\n預計完工：市民二年春天\n完工之後這一段會多出一排樹、兩張長椅和一條自行車道。施工期間夜間 22:00 以後不施工，造成不便請多包涵。\n告示的角落有人畫了一隻戴安全帽的貓。',
    'street.pole': '電線桿上貼了好幾層傳單，最上面那張寫著：\n「尋找會畫圖的人——舊時光遊戲廳想重畫招牌，酬勞面議。」\n底下露出半張更舊的：「……每週四晚上，灰線電台的頻率會多出一段沒人認領的音樂……」\n後面那半張被撕掉了。',
    'street.ticker': '跑馬燈一行一行滑過去：\n今日天氣請看天氣預報・輕軌環城線正常營運・海堤植物園的繡球花開了・新霓科技大學公開講座本週六・請市民出門記得帶水',
    'street.hiring': '「我們在徵人！」\n海報上列著這一帶的店家在找的人手：店員、咖啡師、倉庫理貨、活動工作人員。\n最下面一行：「詳細的工作內容、時薪和班表，請到人才招聘中心或用手機的求職 App 查詢。」',
    'street.concert': '演唱會海報的燈箱亮著，主視覺是一片霓虹色的海。\n「星港演唱會場・本季公演」\n票價、場次和座位圖都印在右下角，旁邊寫著：「請透過正規售票管道購票，不轉售、不加價。」',
    'street.recycle': '回收箱上的分類說明：\n藍色口：紙類，壓平再放\n綠色口：寶特瓶和鋁罐，倒乾淨再放\n黃色口：玻璃瓶\n灰色口：一般垃圾\n「分類好的東西會被送去做成新的東西。謝謝你多花的這幾秒。」',
    'street.locker': '城市快遞櫃使用說明：\n1. 網購下單時選擇「城市快遞櫃取貨」\n2. 包裹到了會收到手機通知\n3. 在螢幕輸入取件碼，櫃門會自己打開\n包裹放在櫃子裡最多三天，逾期會退回發貨的店家。',
    'street.lost': '失物招領處的白板上寫著這週收到的東西：一把透明雨傘、一隻藍色手套、一本寫滿筆記的課本、一個掛著小鈴鐺的鑰匙圈。\n服務員說：「東西放在這裡的時間是兩個禮拜，弄丟東西的人通常都很著急，所以我們會盡量保管好。」',
    'street.sculpture': '雕塑的名字叫《等車的人》。\n一個用回收鐵片焊成的人，雙手插在口袋裡、抬頭看著前方。作者說，他每天在這個路口等車，看著來來去去的人，覺得等待的樣子其實很溫柔，就把它做了出來。\n下雨的時候，鐵片人的帽簷會接住一點點雨水。',
    'street.monument': '紀念碑上刻著：\n「新霓市建城紀念」\n很久以前這裡只有一條海堤、一座舊車站和幾條巷子。第一批市民在舊巷擺起夜市，在港邊點起第一盞霓虹燈，在空地上蓋了學校。\n城市是一點一點長出來的。碑文最後一行寫著：「願每一個來到這裡的人，都能找到自己的位置。」',
    'street.board': '社區公告欄：\n・週六早上公園有志工打掃，歡迎一起來，提供手套和熱茶\n・二樓的奶奶在找走失的橘貓，脖子上有紅色項圈\n・社區圖書角新到了一批繪本\n・夜間請降低音量，謝謝大家\n最下面有一張手寫的：「謝謝那位幫我把腳踏車扶起來的人。」',
    'street.yearend': '年末市集公告：\n「十二月最後兩週，城市廣場有年末市集！」\n熱紅茶、烤地瓜、手作小物和舊書攤，晚上會點起一整排小燈泡。\n「把今年想說的謝謝，寫在市集門口的卡片牆上吧。」',
    'street.butterfly': '蝴蝶花園解說牌：\n這裡種的是馬纓丹、繁星花和紫花藿香薊，都是蝴蝶喜歡的蜜源植物。\n春天到秋天，晴朗的上午最容易看到蝴蝶。\n請不要捕捉或觸摸，蝴蝶翅膀上的鱗粉一碰就會掉。安靜地看，牠們會飛得離你很近。',
    'street.movie': '今晚的露天電影手寫在小黑板上：\n「19:30《星星掉進海裡的那一年》」\n一部講兩個鄰居一起修好一台舊天文望遠鏡的電影，片長 90 分鐘。\n草坪上可以自己帶墊子，請不要留下垃圾。下雨就停映，改到下週同一天。',
    'street.parkmap': '社區公園導覽圖：\n入口進來是兒童遊戲區（鞦韆、滑梯、旋轉遊樂台、攀爬架、健身器材、寵物遊戲區）。\n往裡走是草坪與池塘（噴泉、池塘、觀景橋、花壇、蝴蝶花園、露天音樂舞台）。\n過了觀景橋是涼亭與林蔭（涼亭、野餐桌、長椅、鳥屋、畫架、棋桌、露營區、觀星望遠鏡、戶外投影幕）。\n開放時間 05:00–23:00。',
    'street.birdhouse': '鳥屋旁的小牌子：\n「這裡住著一對白頭翁。早上六點到九點最熱鬧。」\n「請只用管理處賣的穀子，倒在餵食盤裡就好，不要餵麵包。」\n牌子底下有小朋友用蠟筆畫的兩隻鳥，旁邊寫著「早安」。'
  };

  // 這一站的區：到處都有的場所用玩家現在所在的區
  function here(c) { return (c && c.s && c.s.dist) || ''; }
  function hasItem(s, id) { return !!(s && Array.isArray(s.items) && s.items.some(function (it) { return it && it.id === id; })); }

  // —— 處理函式（真的需要程式時才寫；名稱用資料包名稱開頭）——
  var HANDLERS = {
    // 能不能做：回傳 '' 可以；字串＝不能做的原因
    CAN: {
      'street.green': function () { return W.st('ST-RD-004').wait ? '' : '紅燈，先到交通號誌按一下行人按鈕'; }
    },
    // 結算前調整：P.fx 是這次要結算的變化、P.log 是記在故事裡的那句話
    DYN: {
      'street.rep': function (c, o, a, P) { var d = here(c); if (d && /^(core|alley|port|academy|green|sea)$/.test(d)) { P.fx.rep = {}; P.fx.rep[d] = 1; } },
      'street.clock': function (c, o, a, P) { P.log = '時鐘塔的長針剛好走到一格，現在是 ' + W.hm(c.s.min + 1) + '。'; }
    },
    // 結算成功之後：改別的物件的狀態
    POST: {
      'street.reset': function () { var st = W.st('ST-RD-004'); st.wait = false; W.stSave('ST-RD-004'); }
    },
    // 看不看得到這個動作
    VIS: {
      'street.nobook': function (c) { return !hasItem(c.s, 'street.stampbook'); }
    },
    // 按鈕上的字
    LAB: {
      'street.sign': function () { return W.st('ST-SH-006').open ? '看營業牌（營業中）' : '看營業牌（休息中）'; }
    },
    // 物件的狀態：{ k: 九種狀態之一, why }，回傳 null 照一般規則
    OST: {
      'street.shutter': function () { return W.st('ST-SH-007').up ? null : { k: 'closed', why: '鐵捲門拉下來了' }; }
    }
  };

  // ================= 城市街道 =================
  var ROAD = [
    { code: 'ST-RD-001', name: '街道路牌', aka: ['路牌'], art: '🪧', type: 'env', sprite: 'sign', desc: '藍底白字的路牌，寫著這一帶的街名。',
      actions: [{ id: 'read', label: '看路牌', sub: '查看街道名稱', read: 'street.sign', min: 1 },
        { id: 'photo', label: '跟路牌合照', sub: '每天每個地點一張', photo: { n: '{loc}的路牌' } }] },
    { code: 'ST-RD-002', name: '公共電子地圖', aka: ['電子地圖'], art: '🗺️', type: 'device', sprite: 'screen', power: true, desc: '路邊的觸控地圖，一個紅點標著「你在這裡」。',
      actions: [{ id: 'park', label: '導航到社區公園', sub: '照著地圖走過去', go: 'street.park' },
        { id: 'plaza', label: '導航到城市廣場', sub: '照著地圖走過去', go: 'street.plaza' },
        { id: 'service', label: '找附近的公共設施', sub: '廁所、置物櫃、郵筒都在服務站', go: 'street.service' },
        { id: 'wiki', label: '查城市百科', sub: '每個地方是做什麼的', ui: 'wiki.open' }] },
    { code: 'ST-RD-003', name: '公車站牌', art: '🚏', type: 'env', sprite: 'sign', desc: '站牌上貼著班次表，底下有一排可以靠的欄杆。',
      actions: [{ id: 'read', label: '看班次表', sub: '查看班次', read: 'street.bus', min: 1 },
        { id: 'wait', label: '靠著欄杆等一下', sub: '10 分鐘，看路上的車', min: 10, fx: { mood: 1 }, cool: 60, log: '你靠著欄杆等了一下，一班公車開過去，車窗上映著整條街的霓虹。' }] },
    { code: 'ST-RD-004', name: '交通號誌', aka: ['交通燈'], art: '🚦', type: 'device', sprite: 'streetlamp', power: true, desc: '路口的紅綠燈，柱子上有一顆行人按鈕。', st: { wait: false },
      stText: { wait: ['紅燈', '行人按鈕亮著，等一下就綠燈'] },
      actions: [{ id: 'press', label: '按行人按鈕', sub: '控制行人通行的時序', min: 1, set: { wait: true }, needs: { st: { wait: false } }, lockWhy: '已經按過了，綠燈馬上就來', emit: 'street.press', log: '你按下行人按鈕，按鈕上的小燈亮了起來。' }] },
    { code: 'ST-RD-005', name: '行人號誌', art: '🚶', type: 'device', sprite: 'sign', power: true, desc: '綠色小人亮起來的時候會一邊走一邊倒數。',
      actions: [{ id: 'cross', label: '等綠燈過馬路', sub: '綠色小人亮了才能走', can: 'street.green', post: 'street.reset', min: 2, fx: { mood: 1 }, cool: 30, emit: 'street.cross', log: '綠色小人開始走路，你跟著人群穿過馬路。' }] },
    { code: 'ST-RD-006', name: '斑馬線', art: '🦓', type: 'move', sprite: 'rug', size: [3, 1], desc: '白色的斑馬線，從這一邊通到對面的商店街。',
      actions: [{ id: 'walk', label: '走斑馬線到對面', sub: '到商店街', go: 'street.shops', emit: 'street.cross' }] },
    { code: 'ST-RD-007', name: '街道路燈', aka: ['路燈'], art: '💡', type: 'env', sprite: 'streetlamp', power: true, desc: '暖黃色的路燈，天一黑就一盞一盞亮起來。', st: { on: true },
      actions: [{ id: 'look', label: '看路燈的光', sub: '查看夜間光效', hours: [18, 6], min: 3, fx: { mood: 2 }, cool: 'day', log: '路燈的光暈裡有細細的小飛蟲在轉圈，地上的影子被拉得好長。' },
        { id: 'photo', label: '拍路燈下的街景', sub: '晚上才拍得出光暈', hours: [18, 6], photo: { n: '{loc}的路燈', tone: 'night' } }] },
    { code: 'ST-RD-008', name: '城市時鐘塔', art: '🕰️', type: 'env', sprite: 'statue', size: [1, 1], desc: '四面都有鐘面的老時鐘塔，整點會響一聲。',
      actions: [{ id: 'time', label: '抬頭看時間', sub: '查看遊戲時間', dyn: 'street.clock', min: 1 },
        { id: 'cal', label: '打開行事曆', sub: '今天和接下來的安排', ui: 'cal.open' }] },
    { code: 'ST-RD-009', name: '施工公告牌', aka: ['施工告示板'], art: '🚧', type: 'env', sprite: 'board', desc: '圍籬上掛著一塊黃色的公告牌。',
      actions: [{ id: 'read', label: '看施工公告', sub: '查看城市建設計畫', read: 'street.works', min: 2 }] },
    { code: 'ST-RD-010', name: '公共遮雨棚', art: '⛱️', type: 'env', sprite: 'stall', size: [2, 1], seats: 3, desc: '透明的遮雨棚，底下有一條可以坐的長木條。',
      actions: [{ id: 'shelter', label: '躲進棚子裡避雨', sub: '下雨天才需要', when: { wx: ['rain', 'storm'] }, sit: true, min: 10, fx: { mood: 2, en: 1 }, cool: 60, log: '雨點打在棚頂上啪啪響，你坐在底下，看著路上的人撐開一朵一朵的傘。' },
        { id: 'rest', label: '在棚下等一會兒', sub: '10 分鐘，回一點精力', sit: true, min: 10, fx: { en: 2 }, cool: 60, log: '你在棚子下坐了一會兒，腳不那麼酸了。' },
        { id: 'wx', label: '看天氣預報', sub: '今天和明天的天氣', ui: 'wx.open' }] },
    { code: 'ST-RD-011', name: '電線桿海報', art: '📄', type: 'puzzle', sprite: 'sign', desc: '電線桿上一層疊一層的傳單，有的已經被雨淋得看不清楚。', st: { torn: false },
      stText: { torn: ['', '最上面那張傳單已經被你拿走了'] },
      actions: [{ id: 'read', label: '看看貼了什麼', sub: '查看活動線索', read: 'street.pole', min: 2 },
        { id: 'clue', label: '撕下那半張舊傳單', sub: '只有一張，拿了就沒了', needs: { st: { torn: false } }, lockWhy: '已經拿過了，剩下的都被雨泡爛了', set: { torn: true }, min: 2, fx: { clues: 1 }, memo: ['street.pole.clue', '在電線桿上撕下半張關於灰線電台的舊傳單', '城市'], log: '你小心地把那半張傳單撕下來夾進手帳裡。' }] }
  ];

  // ================= 商店街 =================
  var SHOPS = [
    { code: 'ST-SH-001', name: '霓虹招牌', art: '🌈', type: 'env', sprite: 'sign', size: [2, 1], power: true, desc: '一整排霓虹燈管彎成的字，可以從旁邊的小控制盒換燈效。', st: { on: true },
      vars: { fx: [['flow', '流光跑字'], ['blink', '呼吸閃爍'], ['drip', '雨滴落下'], ['wave', '波浪彩虹']], color: [['pink', '霓虹粉'], ['cyan', '電光藍'], ['gold', '暖金'], ['violet', '夜紫']] },
      actions: [{ id: 'fx', label: '換燈效', sub: '動態文字及燈效', pick: 'fx', min: 1 },
        { id: 'color', label: '換顏色', sub: '霓虹粉、電光藍、暖金、夜紫', pick: 'color', min: 1 },
        { id: 'look', label: '站在招牌下看一會兒', sub: '晚上最好看', hours: [17, 5], min: 3, fx: { mood: 2 }, cool: 'day', log: '燈管嗡嗡地響，顏色一格一格流過你的臉。' }] },
    { code: 'ST-SH-002', name: '全息廣告牌', art: '📽️', type: 'device', sprite: 'screen', size: [2, 1], power: true, desc: '半空中浮著的立體廣告，換頻道就換一種內容。',
      vars: { ch: [['city', '城市活動'], ['art', '展覽'], ['food', '美食'], ['music', '音樂']] },
      actions: [{ id: 'ch', label: '換頻道', sub: '城市活動、展覽、美食、音樂', pick: 'ch' },
        { id: 'watch', label: '看完一輪廣告', sub: '查看商品及活動', min: 3, fx: { mood: 1 }, cool: 'day', log: '立體的鯨魚從廣告牌裡游出來，繞了你一圈又游回去。' },
        { id: 'fest', label: '看最近的城市活動', sub: '節慶和活動資訊', ui: 'fest.info' }] },
    { code: 'ST-SH-003', name: '電子新聞屏', art: '📰', type: 'device', sprite: 'screen', power: true, desc: '店門口上方的長條螢幕，跑著今天的新聞。',
      actions: [{ id: 'news', label: '閱讀今天的新聞', sub: '新霓日報', ui: 'news.open' },
        { id: 'ticker', label: '看跑馬燈', sub: '城市快訊', read: 'street.ticker', min: 1 }] },
    { code: 'ST-SH-004', name: '商店玻璃窗', art: '🪟', type: 'goods', sprite: 'window', size: [2, 1], desc: '擦得很亮的櫥窗，裡面擺著手寫卡片、餅乾禮盒和一罐一罐的水果糖。', goods: ['gift.card', 'gift.cookie', 'cvs.candy'],
      actions: [{ id: 'look', label: '看櫥窗', sub: '查看商品展示', min: 3, fx: { mood: 1 }, cool: 'day', log: '櫥窗裡的小卡片寫著「謝謝你今天也很努力」。' },
        { id: 'buy', label: '走進去買櫥窗裡的東西', shop: { title: '櫥窗裡的小東西', goods: ['gift.card', 'gift.cookie', 'cvs.candy'] } },
        { id: 'photo', label: '拍櫥窗', sub: '每天每個地點一張', photo: { n: '{loc}的櫥窗', tone: 'warm' } }] },
    { code: 'ST-SH-005', name: '商店門鈴', art: '🔔', type: 'env', sprite: 'door', desc: '門框上掛著一串銅鈴，推門就會響。',
      actions: [{ id: 'ring', label: '推門讓門鈴響一下', sub: '進店音效', min: 1, fx: { mood: 1 }, cool: 30, emit: 'street.bell', log: '叮鈴——店員從櫃台後面抬頭說了聲「歡迎光臨」。' }] },
    { code: 'ST-SH-006', name: '店鋪營業牌', art: '🔖', type: 'env', sprite: 'sign', desc: '掛在門把上的木牌，一面寫「營業中」，翻過來是「休息中」。', st: { open: true },
      stText: { open: ['休息中', '營業中'] },
      actions: [{ id: 'look', label: '看營業牌', lab: 'street.sign', sub: '查看營業狀態', min: 1 },
        { id: 'flip', label: '翻營業牌', sub: '店員才能翻', role: 'staff', toggle: 'open', min: 1, log: '你把木牌翻了一面。' }] },
    { code: 'ST-SH-007', name: '店鋪鐵捲門', art: '🏪', type: 'env', sprite: 'gate', size: [2, 1], ost: 'street.shutter', desc: '銀灰色的鐵捲門，上面畫著一整面的街頭塗鴉。', st: { up: true },
      stText: { up: ['鐵捲門拉下來了', '鐵捲門拉起來了'] },
      actions: [{ id: 'up', label: '拉起鐵捲門', sub: '開店', role: 'staff', needs: { st: { up: false } }, set: { up: true }, min: 2, aux: true, log: '鐵捲門嘩啦啦地捲上去，早晨的光一下子照進店裡。' },
        { id: 'down', label: '拉下鐵捲門', sub: '閉店', role: 'staff', needs: { st: { up: true } }, set: { up: false }, min: 2, aux: true, log: '你把鐵捲門拉到底、鎖好，今天辛苦了。' },
        { id: 'photo', label: '拍鐵捲門上的塗鴉', sub: '拉下來的時候才看得到整面', aux: true, photo: { n: '鐵捲門塗鴉', tone: 'neon' } }] },
    { code: 'ST-SH-008', name: '招聘海報', art: '📋', type: 'env', sprite: 'board', desc: '貼在店門邊的海報，寫著「我們在徵人！」。',
      actions: [{ id: 'jobs', label: '查看工作', sub: '求職、投履歷', ui: 'job.board' },
        { id: 'read', label: '看海報上寫了什麼', read: 'street.hiring', min: 1 }] },
    { code: 'ST-SH-009', name: '演唱會海報', art: '🎤', type: 'env', sprite: 'board', desc: '亮著燈的海報燈箱，印著這一季的公演。',
      actions: [{ id: 'info', label: '看演出資訊', read: 'street.concert', min: 1 },
        { id: 'ticket', label: '買票', sub: '正規售票管道', ui: 'concert.ticket' },
        { id: 'photo', label: '跟海報合照', photo: { n: '演唱會海報', tone: 'neon' } }] },
    { code: 'ST-SH-010', name: '自動販賣機', art: '🥤', type: 'goods', sprite: 'vending', power: true, desc: '一台亮著燈的販賣機，最上排是玻璃瓶的彈珠汽水。',
      goods: ['street.soda', 'cvs.water', 'cvs.tea', 'cvs.coffee', 'cvs.milktea', 'cvs.juice', 'cvs.chips', 'cvs.candy'],
      actions: [{ id: 'buy', label: '買飲料、零食', shop: { title: '自動販賣機' } }] }
  ];

  // ================= 街角服務站 =================
  var SERVICE = [
    { code: 'ST-SV-001', name: '郵筒', art: '📮', type: 'device', sprite: 'mailbox', desc: '綠色的郵筒，旁邊掛著一個明信片和郵票的小架子。', goods: ['street.postcard', 'street.stamp'],
      actions: [{ id: 'buy', label: '買明信片和郵票', shop: { title: '郵筒旁的小架子', goods: ['street.postcard', 'street.stamp'] } },
        { id: 'post', label: '寄一張明信片', sub: '要有明信片和郵票', needs: { inv: { 'street.postcard': 1, 'street.stamp': 1 } }, min: 5, fx: { mood: 3 }, cool: 'day', memo: ['street.first.post', '第一次從街角的郵筒寄出一張明信片', '城市'], log: '你在明信片背面寫了幾句話，貼好郵票，投進郵筒。咚的一聲。' },
        { id: 'send', label: '寄信、寄包裹', sub: '郵局寄件', ui: 'post.send' }] },
    { code: 'ST-SV-002', name: '公共電話亭', aka: ['公共電話'], art: '☎️', type: 'device', sprite: 'booth', seats: 1, power: true, desc: '紅色的電話亭，話筒旁邊貼著城市服務專線的號碼。',
      actions: [{ id: 'call', label: '打電話', sub: '虛構城市通訊', ui: 'call.open' },
        { id: 'line', label: '打城市服務專線', sub: '聽今天的交通與天氣語音', needs: { coin: 5 }, min: 3, fx: { mood: 1 }, cool: 60, log: '話筒裡傳來溫和的語音：「今天的輕軌一切正常，祝你有美好的一天。」' }] },
    { code: 'ST-SV-003', name: '飲水台', aka: ['自助飲水機'], art: '🚰', type: 'device', sprite: 'sink', desc: '不鏽鋼的飲水台，按下按鈕會冒出一道小水柱。',
      actions: [{ id: 'drink', label: '喝幾口水', sub: '補充水分（每天 3 次）', min: 2, fx: { en: 2, food: 1 }, cap: 3, log: '水很冰，喝下去整個人清醒了一點。' }] },
    { code: 'ST-SV-004', name: '公共充電站', art: '🔌', type: 'device', sprite: 'machine', seats: 2, power: true, desc: '有 USB 孔和無線充電板的充電柱，旁邊有兩張小凳子。',
      actions: [{ id: 'charge', label: '坐著幫手機充電', sub: '20 分鐘，每天一次', sit: true, min: 20, fx: { en: 2, mood: 2 }, cool: 'day', log: '手機的電量從紅色變成綠色，你也順便發了一會兒呆。' }] },
    { code: 'ST-SV-005', name: '垃圾分類箱', aka: ['公共垃圾桶'], art: '🗑️', type: 'env', sprite: 'bin', desc: '分成紙類、瓶罐、一般垃圾三個口的分類箱。',
      actions: [{ id: 'sort', label: '把路邊的垃圾撿起來分類', sub: '每天一次，這一區的人會記得你', dyn: 'street.rep', min: 5, fx: { mood: 1 }, cap: 1, log: '你把地上的紙杯和瓶子撿起來，分別丟進對的口。' }] },
    { code: 'ST-SV-006', name: '回收箱', art: '♻️', type: 'env', sprite: 'bin', desc: '四種顏色投入口的資源回收箱。',
      actions: [{ id: 'read', label: '看回收分類說明', read: 'street.recycle', min: 1 },
        { id: 'help', label: '幫忙整理回收箱', sub: '15 分鐘，有點累但很踏實', dyn: 'street.rep', min: 15, fx: { en: -2, mood: 2 }, cap: 1, log: '你把亂放的瓶罐重新分好，壓扁的紙箱疊整齊。' }] },
    { code: 'ST-SV-007', name: '城市快遞櫃', art: '📦', type: 'device', sprite: 'cabinet', size: [2, 1], power: true, desc: '一整面牆的小櫃子，螢幕上寫著「請輸入取件碼」。',
      actions: [{ id: 'pick', label: '領取訂單', sub: '網購的包裹', ui: 'mall.open', arg: { tab: 'parcel' } },
        { id: 'read', label: '看使用說明', read: 'street.locker', min: 1 }] },
    { code: 'ST-SV-008', name: '公共置物櫃', art: '🔐', type: 'device', sprite: 'cabinet', desc: '全城連線的置物櫃：在哪一站放的，到任何一站都拿得出來。',
      actions: [{ id: 'box', label: '寄存物品', sub: '放東西、拿東西', box: { cap: 12 } }] },
    { code: 'ST-SV-009', name: '自助拍照機', art: '📸', type: 'device', sprite: 'booth', seats: 1, power: true, desc: '拉上布簾就能拍的小拍照機，可以拍證件照，也可以拍紀念照。',
      actions: [{ id: 'id', label: '拍一組證件照', sub: '端正坐好，三秒倒數', needs: { coin: 60 }, sit: true, min: 5, photo: { n: '證件照', tone: 'indoor' }, log: '閃光燈亮了三次，出來的證件照比你想像的好看。' },
        { id: 'booth', label: '拍紀念照（拍貼）', sub: '選背景、加框、印出來', mini: 'photo', arg: { mode: 'booth' }, tiers: [[80, { mood: 4, skill: { photo: 4 } }], [50, { mood: 3, skill: { photo: 2 } }], [0, { mood: 2 }]] }] },
    { code: 'ST-SV-010', name: '失物招領處', art: '🧤', type: 'npc', sprite: 'counter', size: [2, 1], desc: '小小的服務窗口，後面的架子上放著別人遺失的東西。',
      actions: [{ id: 'lost', label: '尋找或歸還物品', sub: '登記遺失、領回東西', ui: 'lost.found' },
        { id: 'board', label: '看這週收到的東西', read: 'street.lost', min: 2 },
        { id: 'talk', label: '跟服務員聊聊', talk: '服務員' }] },
    { code: 'ST-SV-011', name: '公共廁所', art: '🚻', type: 'env', sprite: 'toilet', desc: '乾淨的公共廁所，門口有一盆小盆栽。',
      actions: [{ id: 'use', label: '上個廁所', sub: '5 分鐘', min: 5, fx: { mood: 1 }, cool: 90, log: '洗手的時候，你對著鏡子把頭髮理了一下。' }] },
    { code: 'ST-SV-012', name: '公共洗手台', art: '🧼', type: 'env', sprite: 'sink', desc: '有洗手乳和烘手機的洗手台。',
      actions: [{ id: 'wash', label: '洗手', sub: '清潔', min: 2, fx: { mood: 1 }, cool: 60, log: '洗手乳是淡淡的柚子味。' },
        { id: 'face', label: '洗把臉', sub: '精神好一點（每天 2 次）', min: 3, fx: { en: 3 }, cap: 2, log: '冷水拍在臉上，睏意一下子散了。' }] }
  ];

  // ================= 城市廣場 =================
  var PLAZA = [
    { code: 'ST-PZ-001', name: '公共噴泉', art: '⛲', type: 'scene', sprite: 'fountain', seats: 4, desc: '廣場中央的圓形噴泉，水池底下躺著很多人許願的硬幣。',
      actions: [{ id: 'photo', label: '拍噴泉', sub: '觀景、攝影', photo: { n: '{loc}的廣場噴泉' } },
        { id: 'wish', label: '投一枚硬幣許願', sub: '每天一次', needs: { coin: 1 }, min: 1, fx: { mood: 3 }, cool: 'day', log: '硬幣在水裡翻了兩圈才沉下去。你在心裡說了一個願望。' },
        { id: 'sit', label: '坐在噴泉邊', sub: '15 分鐘，聽水聲', sit: true, min: 15, fx: { en: 2, mood: 1 }, cool: 60, log: '水聲把街上的吵雜蓋掉了，你坐著發了一會兒呆。' }] },
    { code: 'ST-PZ-002', name: '公共藝術雕塑', art: '🗿', type: 'collect', sprite: 'statue', desc: '用回收鐵片焊成的人像，名字叫《等車的人》。',
      actions: [{ id: 'read', label: '讀作品介紹', sub: '每天第一次看完，心情好一點', read: 'street.sculpture', min: 3, fx: { mood: 1 }, cool: 'day' },
        { id: 'photo', label: '跟雕塑合照', sub: '欣賞、拍照', photo: { n: '等車的人' } }] },
    { code: 'ST-PZ-003', name: '城市紀念碑', art: '🏛️', type: 'collect', sprite: 'statue', desc: '一塊黑色的石碑，刻著建城的故事。',
      actions: [{ id: 'read', label: '讀碑文', sub: '城市的歷史故事', read: 'street.monument', min: 5, fx: { mood: 1, skill: { lang: 2 } }, cool: 'day', memo: ['street.monument', '讀完了城市紀念碑上的建城故事', '城市'] }] },
    { code: 'ST-PZ-004', name: '觀光印章機', art: '🔖', type: 'collect', sprite: 'machine', desc: '每個地點都有一台，蓋出來的印章圖案都不一樣。',
      actions: [{ id: 'book', label: '領一本城市印章本', sub: '免費，一人一本', vis: 'street.nobook', min: 1, fx: { items: [{ id: 'street.stampbook', n: '城市印章本', cat: '票券' }] }, log: '印章本的封面是新霓市的地圖，四十幾格等著你蓋滿。' },
        { id: 'stamp', label: '蓋這一站的印章', sub: '收集城市印章', needs: { item: ['street.stampbook', '城市印章本'] }, lockWhy: '要先領一本城市印章本', coll: { id: 'stamp.{dist}.{li}', n: '{distName}・{loc}', cat: '印章', rare: '普通', story: '在{loc}的觀光印章機蓋下的印章。' } }] },
    { code: 'ST-PZ-005', name: '音樂表演台', aka: ['街頭表演區'], art: '🎸', type: 'event', sprite: 'stage', desc: '廣場角落的小舞台，常常有街頭藝人在這裡表演。',
      actions: [{ id: 'watch', label: '欣賞街頭演出', sub: '20 分鐘', hours: [10, 22], min: 20, fx: { mood: 4 }, cool: 120, log: '一個背著吉他的人唱了一首你沒聽過的歌，副歌唱到第二遍時，你已經會跟著哼了。' },
        { id: 'tip', label: '放一點霓幣到琴盒裡', sub: '每天一次', hours: [10, 22], needs: { coin: 20 }, min: 1, fx: { mood: 2 }, cap: 1, log: '藝人對你點點頭，下一首歌唱得更用力了。' },
        { id: 'talk', label: '跟街頭藝人聊兩句', talk: '街頭藝人' }] },
    { code: 'ST-PZ-006', name: '公共鋼琴', art: '🎹', type: 'create', sprite: 'piano', seats: 1, desc: '漆成彩色的直立鋼琴，琴蓋上寫著「請彈我」。',
      actions: [{ id: 'play', label: '隨手彈一段', sub: '10 分鐘', sit: true, min: 10, fx: { mood: 2, skill: { music: 3 } }, cool: 60, log: '你彈了一小段，路過的小朋友停下來聽。' },
        { id: 'song', label: '彈一首完整的曲子', sub: '每天一次', needs: { skill: { music: 3 } }, sit: true, min: 20, fx: { mood: 4, skill: { music: 6 } }, cap: 1, log: '最後一個和弦停下來的時候，旁邊有人輕輕鼓掌。' },
        { id: 'game', label: '跟著節拍彈', sub: '琴鍵節奏遊戲', mini: 'rhythm', arg: { mode: 'piano' }, tiers: [[80, { mood: 3, skill: { music: 6 } }], [50, { mood: 2, skill: { music: 4 } }], [0, { skill: { music: 2 } }]] }] },
    { code: 'ST-PZ-007', name: '社區公告欄', aka: ['公告欄'], art: '📌', type: 'env', sprite: 'board', size: [2, 1], desc: '軟木板上釘滿了社區的公告和手寫小紙條。',
      actions: [{ id: 'read', label: '看公告', sub: '公共活動', read: 'street.board', min: 2 },
        { id: 'quest', label: '看社區委託', sub: '查看社區任務', ui: 'quest.npc' },
        { id: 'yearend', label: '看年末市集的公告', sub: '十二月才有', when: { m: [12] }, read: 'street.yearend', min: 2, fx: { mood: 1 }, cool: 'day' }] },
    { code: 'ST-PZ-008', name: '公共長椅', aka: ['街頭座椅'], art: '🪑', type: 'furn', sprite: 'bench', seats: 2, desc: '木條長椅，椅背上有一塊小銘牌：「送給喜歡坐在這裡的人」。',
      actions: [{ id: 'sit', label: '坐下休息', sub: '15 分鐘，回一點精力', sit: true, min: 15, fx: { en: 3, mood: 1 }, cool: 60, log: '你坐在長椅上伸了個懶腰。' },
        { id: 'watch', label: '看來來往往的人', sub: '每天一次', sit: true, min: 10, fx: { mood: 2 }, cool: 'day', log: '一個牽著狗的人、兩個邊走邊笑的學生、一個抱著花的人。城市好熱鬧。' }] },
    { code: 'ST-PZ-009', name: '街角花壇', art: '🌷', type: 'env', sprite: 'flowerbed', desc: '廣場邊的小花壇，每個季節換一種花。',
      actions: [{ id: 'look', label: '看看今天開了什麼花', sub: '觀賞植物', min: 2, fx: { mood: 1 }, cool: 'day', log: '花瓣上還留著早上澆的水。' },
        { id: 'photo', label: '拍花壇', photo: { n: '{loc}的街角花壇', tone: 'green' } }] }
  ];

  // ================= 社區公園 =================
  var KITE = [[80, { mood: 5, en: -2 }], [50, { mood: 3, en: -2 }], [0, { mood: 1, en: -1 }]];
  var PARK = [
    // —— 兒童遊戲區 ——
    { code: 'ST-PK-001', room: 'play', name: '公園導覽圖', art: '🗺️', type: 'env', sprite: 'board', desc: '入口的大看板，畫著整座公園的地圖和開放時間。',
      actions: [{ id: 'read', label: '看導覽圖', sub: '公園裡有什麼', read: 'street.parkmap', min: 1, always: true },
        { id: 'plaza', label: '回城市廣場', go: 'street.plaza', always: true }] },
    { code: 'ST-PK-002', room: 'play', name: '鞦韆', art: '🌀', type: 'furn', sprite: 'ride', size: [2, 1], seats: 2, desc: '兩個座位的鞦韆，鐵鍊被很多雙手握得亮亮的。',
      actions: [{ id: 'swing', label: '盪鞦韆', sub: '5 分鐘', sit: true, min: 5, fx: { mood: 3 }, cool: 60, log: '你越盪越高，風從耳邊呼呼地過去。' }] },
    { code: 'ST-PK-003', room: 'play', name: '滑梯', art: '🛝', type: 'furn', sprite: 'toy', size: [1, 2], desc: '彎彎的黃色溜滑梯，最上面有一個小小的瞭望台。',
      actions: [{ id: 'slide', label: '溜一次滑梯', sub: '每天 3 次', min: 2, fx: { mood: 2 }, cap: 3, log: '咻——你一下子就滑到底了，忍不住笑出來。' }] },
    { code: 'ST-PK-004', room: 'play', name: '旋轉遊樂台', art: '🎠', type: 'furn', sprite: 'ride', size: [2, 2], seats: 4, desc: '圓圓的旋轉盤，推著跑幾步再跳上去。',
      actions: [{ id: 'spin', label: '轉幾圈', sub: '有點暈但很好玩', sit: true, min: 3, fx: { mood: 2, en: -1 }, cool: 30, log: '天空和樹一起轉起來，停下來的時候你還在笑。' }] },
    { code: 'ST-PK-005', room: 'play', name: '蹺蹺板', art: '⚖️', type: 'furn', sprite: 'toy', size: [2, 1], seats: 2, desc: '紅藍兩色的蹺蹺板。',
      actions: [{ id: 'seesaw', label: '坐上蹺蹺板晃一晃', sub: '3 分鐘', sit: true, min: 3, fx: { mood: 1 }, cool: 60, log: '一個人坐在蹺蹺板上，用腳一下一下地蹬地。' }] },
    { code: 'ST-PK-006', room: 'play', name: '攀爬遊樂架', art: '🧗', type: 'furn', sprite: 'rack', size: [2, 1], desc: '繩網和小岩點組成的攀爬架，爬到頂端可以看到整座公園。',
      actions: [{ id: 'climb', label: '爬到最上面', sub: '每天一次，練一點體能', min: 5, fx: { en: -2, mood: 2, attr: { phy: 1 } }, cap: 1, log: '你抓著繩網爬到最上面，整座公園都在腳下。' }] },
    { code: 'ST-PK-007', room: 'play', name: '健身休閒設備', art: '🏋️', type: 'device', sprite: 'machine', desc: '踏步機、扭腰盤和拉筋架排成一排。',
      actions: [{ id: 'stretch', label: '做一組伸展', sub: '15 分鐘，每天一次', min: 15, fx: { en: -4, mood: 2, attr: { phy: 1 } }, cap: 1, log: '你照著看板上的圖做完一整組，背後熱熱的。' },
        { id: 'step', label: '踩一下踏步機', sub: '10 分鐘', min: 10, fx: { en: -3, mood: 1 }, cool: 60, log: '踏步機嘎吱嘎吱地響，旁邊的阿伯對你比了個讚。' }] },
    { code: 'ST-PK-008', room: 'play', name: '寵物遊戲設施', art: '🐕', type: 'env', sprite: 'toy', size: [2, 1], desc: '圍起來的寵物遊戲區，有跳台、隧道和小水池。',
      actions: [{ id: 'park', label: '帶寵物來玩', sub: '寵物公園', ui: 'pet.park' },
        { id: 'watch', label: '看別人的狗狗玩', sub: '每天一次', min: 5, fx: { mood: 2 }, cool: 'day', log: '一隻柴犬鑽過隧道，回頭看主人有沒有在看。' }] },
    // —— 草坪與池塘 ——
    { code: 'ST-PK-009', room: 'lawn', name: '草坪', aka: ['公園草坪'], art: '🌱', type: 'env', sprite: 'rug', size: [3, 3], seats: 4, desc: '一大片草地，週末會有很多人來野餐。',
      actions: [{ id: 'lie', label: '躺在草地上', sub: '野餐、休閒', sit: true, min: 15, fx: { en: 3, mood: 2 }, cool: 120, log: '你躺下來看雲，一朵像鯨魚，一朵像吐司。' },
        { id: 'picnic', label: '在草地上野餐', sub: '吃一個飯糰', needs: { inv: { 'cvs.onigiri': 1 } }, sit: true, min: 15, fx: { food: 18, mood: 3 }, cool: 'day', log: '你在草地上把飯糰吃完，風裡有青草的味道。' },
        { id: 'kite', label: '放風箏', sub: '風夠大的時候最好玩', mini: 'garden', arg: { mode: 'kite' }, tiers: KITE }] },
    { code: 'ST-PK-010', room: 'lawn', name: '噴泉', art: '⛲', type: 'scene', sprite: 'fountain', desc: '每到整點會跳一次水舞的噴泉。',
      actions: [{ id: 'look', label: '看水舞', sub: '每天一次', min: 5, fx: { mood: 2 }, cool: 'day', log: '水柱跟著音樂一下高一下低，最後一下噴得好高。' },
        { id: 'photo', label: '拍噴泉', photo: { n: '公園的噴泉', tone: 'green' } }] },
    { code: 'ST-PK-011', room: 'lawn', name: '池塘', art: '🐟', type: 'scene', sprite: 'tank', size: [2, 2], desc: '有錦鯉和睡蓮的池塘，水面映著天空。',
      actions: [{ id: 'fish', label: '看錦鯉游來游去', sub: '每天一次', min: 5, fx: { mood: 2 }, cool: 'day', log: '一條紅白的錦鯉游到你腳邊，張嘴吐了一個泡泡。' },
        { id: 'clover', label: '在池塘邊找四葉草', sub: '只有春天找得到', when: { season: ['spring'] }, min: 15, fx: { mood: 2 }, cool: 'day', coll: { id: 'street.clover', n: '四葉幸運草', cat: '植物', rare: '季節限定', story: '春天在社區公園的池塘邊找到的四葉草，夾在書裡壓得平平的。' } }] },
    { code: 'ST-PK-012', room: 'lawn', name: '觀景橋', art: '🌉', type: 'move', sprite: 'misc', size: [2, 1], desc: '跨過池塘的木頭小橋，橋的另一頭是涼亭。',
      actions: [{ id: 'cross', label: '走過觀景橋', sub: '到涼亭與林蔭', room: 'grove' },
        { id: 'photo', label: '站在橋上拍風景', photo: { n: '觀景橋上的風景', tone: 'green' } }] },
    { code: 'ST-PK-013', room: 'lawn', name: '公園花壇', aka: ['花壇'], art: '🌼', type: 'env', sprite: 'flowerbed', size: [2, 1], desc: '整理得很漂亮的大花壇，管理員每一季會換一批花。',
      vars: { flower: [['tulip', '鬱金香'], ['daisy', '小雛菊'], ['hydra', '繡球花'], ['cosmos', '波斯菊']] },
      actions: [{ id: 'look', label: '聞聞花香', sub: '觀賞、攝影', min: 2, fx: { mood: 1 }, cool: 'day', log: '你彎下腰聞了一下，香味比想像中淡，但很舒服。' },
        { id: 'photo', label: '拍花壇', photo: { n: '公園花壇', tone: 'green' } },
        { id: 'plant', label: '換一批花', sub: '公園管理員的工作', role: 'staff', pick: 'flower', min: 30, fx: { en: -3, skill: { garden: 4 } } }] },
    { code: 'ST-PK-014', room: 'lawn', name: '蝴蝶花園', art: '🦋', type: 'env', sprite: 'flowerbed', size: [2, 2], desc: '種滿蜜源植物的小花園，用低低的竹籬圍起來。',
      actions: [{ id: 'read', label: '看解說牌', read: 'street.butterfly', min: 2 },
        { id: 'watch', label: '安靜地看蝴蝶', sub: '春天到秋天的上午', when: { season: ['spring', 'summer', 'autumn'] }, hours: [8, 12], min: 10, fx: { mood: 3 }, cool: 'day',
          coll: { id: 'street.butterfly', n: '琉璃紋蝴蝶', cat: '其他', rare: '精緻', story: '在社區公園的蝴蝶花園，一隻翅膀帶藍色光澤的蝴蝶停在你旁邊的花上。' }, log: '一隻翅膀帶藍光的蝴蝶停在花上，翅膀一開一合。' }] },
    { code: 'ST-PK-015', room: 'lawn', name: '露天音樂舞台', art: '🎶', type: 'event', sprite: 'stage', desc: '草坪盡頭的半圓形舞台，傍晚常有社區樂團排練。',
      actions: [{ id: 'listen', label: '聽社區樂團排練', sub: '傍晚才有', hours: [17, 21], min: 30, fx: { mood: 4 }, cool: 'day', log: '小號吹錯了一個音，大家都笑了，然後從頭再來一次。' },
        { id: 'fest', label: '夏夜音樂會', sub: '夏天晚上才有', when: { season: ['summer'], hrs: [18, 23] }, min: 60, fx: { mood: 6 }, cool: 'day', memo: ['street.summer.concert', '在社區公園聽了一場夏夜音樂會', '節慶'], log: '草坪上坐滿了人，最後一首歌大家一起唱。' },
        { id: 'stand', label: '站上舞台看看', sub: '從舞台上看草坪', min: 2, fx: { mood: 1 }, cool: 'day', emit: 'street.stage', log: '從舞台上看出去，草坪比想像中大很多。' }] },
    // —— 涼亭與林蔭 ——
    { code: 'ST-PK-016', room: 'grove', name: '涼亭', art: '🛖', type: 'furn', sprite: 'booth', size: [2, 2], seats: 4, desc: '紅色柱子的八角涼亭，夏天特別涼。',
      actions: [{ id: 'rest', label: '在涼亭裡乘涼', sub: '20 分鐘', sit: true, min: 20, fx: { en: 3, mood: 2 }, cool: 120, log: '風從四面吹進來，你差點在涼亭裡睡著。' },
        { id: 'diary', label: '寫一頁手帳', sub: '記下今天', ui: 'diary.open' },
        { id: 'back', label: '走回草坪', room: 'lawn' }] },
    { code: 'ST-PK-017', room: 'grove', name: '野餐桌', art: '🧺', type: 'furn', sprite: 'table', size: [2, 1], seats: 4, desc: '樹蔭下的木頭野餐桌，桌面刻著好幾個名字。',
      actions: [{ id: 'eat', label: '在野餐桌吃便當', sub: '要有一個便當', needs: { inv: { 'cvs.bento': 1 } }, sit: true, min: 15, fx: { food: 38, mood: 3 }, cool: 'day', log: '在樹蔭下吃便當，連番茄蛋包飯都變好吃了。' },
        { id: 'sit', label: '坐一下', sub: '10 分鐘', sit: true, min: 10, fx: { en: 2 }, cool: 60, log: '你在野餐桌邊坐了一會兒，看樹葉的影子在桌上晃。' }] },
    { code: 'ST-PK-018', room: 'grove', name: '長椅', art: '🪵', type: 'furn', sprite: 'bench', seats: 2, desc: '林蔭步道旁的長椅，旁邊是一盞小路燈。',
      actions: [{ id: 'sit', label: '坐下來', sub: '15 分鐘', sit: true, min: 15, fx: { en: 3 }, cool: 60, log: '樹上有鳥在叫，你數到第七聲就忘記數了。' },
        { id: 'nap', label: '打個盹', sub: '中午到下午，每天一次', hours: [11, 16], sit: true, min: 30, fx: { en: 6, mood: 1 }, cap: 1, log: '你在長椅上睡了一下，醒來的時候身上有一片葉子。' }] },
    { code: 'ST-PK-019', room: 'grove', name: '鳥屋', art: '🐦', type: 'env', sprite: 'misc', desc: '掛在樹上的小木屋，屋簷下有一個餵食盤。', goods: ['street.birdseed'],
      actions: [{ id: 'look', label: '看鳥屋裡的小鳥', sub: '早上最熱鬧', hours: [6, 18], min: 5, fx: { mood: 2 }, cool: 'day', log: '兩隻白頭翁從鳥屋裡探出頭，又縮回去。' },
        { id: 'read', label: '看鳥屋旁的小牌子', read: 'street.birdhouse', min: 1 },
        { id: 'buy', label: '跟管理處買穀子', shop: { title: '公園管理處', goods: ['street.birdseed'] } },
        { id: 'feed', label: '倒一點穀子到餵食盤', sub: '要有一包穀子', hours: [6, 18], needs: { inv: { 'street.birdseed': 1 } }, min: 5, fx: { mood: 3 }, cool: 'day', log: '你一退開，兩隻小鳥就跳到餵食盤上，一顆一顆地啄。' }] },
    { code: 'ST-PK-020', room: 'grove', name: '公共畫架', art: '🎨', type: 'create', sprite: 'easel', desc: '固定在步道旁的畫架，旁邊有一盒公用的蠟筆和水彩。',
      vars: { paper: [['white', '白畫紙'], ['kraft', '牛皮紙'], ['black', '黑卡紙']] },
      actions: [{ id: 'paper', label: '換畫紙', sub: '白畫紙、牛皮紙、黑卡紙', pick: 'paper', min: 1 },
        { id: 'sketch', label: '畫一張風景速寫', sub: '每天一次', needs: { skill: { paint: 2 } }, min: 20, fx: { mood: 2, skill: { paint: 4 } }, cap: 1, log: '你畫了眼前的觀景橋，橋上剛好有人走過。' },
        { id: 'paint', label: '自由畫畫', sub: '畫一張自己的作品', mini: 'paint', arg: { mode: 'free' }, tiers: [[80, { mood: 4, skill: { paint: 6 } }], [50, { mood: 3, skill: { paint: 4 } }], [0, { mood: 1, skill: { paint: 2 } }]] }] },
    { code: 'ST-PK-021', room: 'grove', name: '棋桌', art: '♟️', type: 'furn', sprite: 'table', seats: 2, desc: '石頭棋桌，桌面刻著棋盤，旁邊常有人在等人下棋。',
      actions: [{ id: 'play', label: '下一盤五子棋', sub: '跟棋友對奕', mini: 'board', arg: { mode: 'gomoku' }, tiers: [[80, { mood: 3, attr: { int: 1 } }], [50, { mood: 2 }], [0, { mood: 1 }]] },
        { id: 'talk', label: '跟棋友聊天', talk: '棋友' },
        { id: 'watch', label: '在旁邊看別人下棋', sub: '每天一次', sit: true, min: 15, fx: { mood: 2 }, cool: 'day', log: '兩個人下得很慢，下一步之前都要先喝一口茶。' }] },
    { code: 'ST-PK-022', room: 'grove', name: '露營帳篷', art: '⛺', type: 'scene', sprite: 'misc', size: [2, 2], seats: 2, desc: '管理處架好的露營帳篷，晚上可以登記在這裡看星星。',
      actions: [{ id: 'in', label: '鑽進帳篷躺一下', sub: '10 分鐘', sit: true, min: 10, fx: { en: 2 }, cool: 60, log: '帳篷裡有一股太陽曬過的帆布味。' },
        { id: 'camp', label: '登記夜間露營', sub: '成年市民，晚上才能登記', needs: { adult: true, coin: 80 }, hours: [18, 23], min: 60, fx: { mood: 5 }, cap: 1, memo: ['street.camp', '第一次在社區公園露營，躺在帳篷外看夜空', '城市'], log: '你在帳篷外鋪好墊子，躺下來的時候，第一顆星剛好亮起來。' }] },
    { code: 'ST-PK-023', room: 'grove', name: '觀星望遠鏡', art: '🔭', type: 'device', sprite: 'misc', desc: '公園裡的公用天文望遠鏡，晚上才看得到東西。', st: { cap: true },
      stText: { cap: ['鏡頭蓋打開了', '蓋著鏡頭蓋'] },
      actions: [{ id: 'open', label: '打開鏡頭蓋', needs: { st: { cap: true } }, set: { cap: false }, min: 1, aux: true },
        { id: 'star', label: '看星星', sub: '晚上才看得到', needs: { st: { cap: false } }, lockWhy: '要先打開鏡頭蓋', hours: [19, 4], min: 15, fx: { mood: 3 }, cool: 'day',
          coll: { id: 'street.moon', n: '望遠鏡裡的月亮', cat: '其他', rare: '普通', story: '在社區公園的觀星望遠鏡裡，第一次看清楚月亮上的環形山。' }, log: '月亮在鏡頭裡大得嚇人，你看見了環形山的影子。' },
        { id: 'close', label: '蓋回鏡頭蓋', sub: '留給下一個人', needs: { st: { cap: false } }, set: { cap: true }, min: 1, fx: { mood: 1 }, aux: true, cool: 'day' }] },
    { code: 'ST-PK-024', room: 'grove', name: '戶外投影幕', art: '🎬', type: 'event', sprite: 'screen', size: [2, 1], power: true, desc: '林蔭盡頭的大白幕，晚上會放露天電影。',
      actions: [{ id: 'read', label: '看今晚放什麼', read: 'street.movie', min: 1 },
        { id: 'movie', label: '看露天電影', sub: '19:00 以後，片長 90 分鐘', hours: [19, 23], min: 90, fx: { mood: 5 }, cool: 'day', log: '片尾字幕跑完，草坪上的人慢慢站起來，有人說：「下週見。」' }] }
  ];

  W.pack('street', {
    items: ITEMS,
    txt: TXT,
    handlers: HANDLERS,
    venues: [
      { id: 'street.road', dist: '*', near: ['*'], name: '城市街道', en: 'CITY STREET', cat: '街道', icon: '🚦', floor: 'stone', outdoor: true,
        blurb: '一出門就是這條街：路牌、紅綠燈、路燈和公車站牌，走斑馬線過去是商店街。', hours: null, objs: ROAD,
        npcs: [{ role: '路人', n: 4 }] },
      { id: 'street.shops', dist: '*', near: ['*'], name: '商店街', en: 'SHOP STREET', cat: '街道', icon: '🏪', floor: 'stone', outdoor: true,
        blurb: '一排小店的門面：霓虹招牌、櫥窗、門鈴和一台總是亮著的自動販賣機。', hours: null, objs: SHOPS,
        npcs: [{ role: '店員', n: 1 }, { role: '路人', n: 3 }] },
      { id: 'street.service', dist: '*', near: ['*'], name: '街角服務站', en: 'PUBLIC SERVICE', cat: '公共', icon: '🏙️', floor: 'tile', outdoor: true,
        blurb: '郵筒、電話亭、飲水台、置物櫃、廁所和失物招領處都集中在這個轉角。', hours: null, objs: SERVICE,
        npcs: [{ role: '服務員', n: 1 }, { role: '路人', n: 2 }] },
      { id: 'street.plaza', dist: '*', near: ['*'], name: '城市廣場', en: 'CITY PLAZA', cat: '公共', icon: '⛲', floor: 'stone', outdoor: true,
        blurb: '有噴泉、雕塑、紀念碑和公共鋼琴的小廣場，傍晚常有街頭表演。', hours: null, objs: PLAZA,
        npcs: [{ role: '街頭藝人', n: 1 }, { role: '路人', n: 5 }] },
      { id: 'street.park', dist: '*', near: ['*'], name: '社區公園', en: 'COMMUNITY PARK', cat: '公園', icon: '🌳', floor: 'grass', outdoor: true,
        blurb: '遊戲區、草坪和池塘、涼亭與林蔭三個區域，清晨到深夜都有人來散步。', hours: [5, 23],
        rooms: [['play', '兒童遊戲區'], ['lawn', '草坪與池塘'], ['grove', '涼亭與林蔭']],
        objs: PARK,
        jobs: [{ id: 'street.park.keeper', n: '公園管理員', field: '公共服務', pay: 80, shifts: [[6, 10], [10, 14], [14, 18]], need: {}, tasks: [['work', 'clean'], ['work', 'shelf']] }],
        biz: null,
        npcs: [{ role: '散步的人', n: 4 }, { role: '棋友', n: 2 }, { role: '管理員', n: 1 }] }
    ]
  });
})();
