// 新霓市・舊巷市集（alley）場所資料包：濕熱、熱鬧、燈籠、夜市、便宜又溫暖
// 格式：docs/neon-city/entry-venues.md
(window.NEON_PACKS = window.NEON_PACKS || []).push({
  did: 'alley',
  items: {
    'al.braised': { n: '外帶滷肉飯', eat: { hunger: 30, mood: 5 } },
    'al.eggcake': { n: '一袋雞蛋糕', eat: { hunger: 10, mood: 7 } },
    'al.aiyu': { n: '檸檬愛玉', eat: { hunger: 4, mood: 6, energy: 3 } },
    'al.corn': { n: '炭烤玉米', eat: { hunger: 14, mood: 5 } },
    'al.prize': { n: '招財貓存錢筒' },
    'al.catplush': { n: '夾到的三花貓玩偶' },
    'al.vintage': { n: '古著花襯衫' },
    'al.oden': { n: '一杯關東煮', eat: { hunger: 16, mood: 4 } },
    'al.toast': { n: '暖光厚片吐司', eat: { hunger: 18, mood: 9 } },
    'al.milktea': { n: '手搖奶茶', eat: { hunger: 6, mood: 10, energy: 5 } },
    'al.bun': { n: '菠蘿麵包', eat: { hunger: 14, mood: 6 } },
    'al.flour': { n: '一袋高筋麵粉' },
    'al.sock': { n: '一隻條紋襪（不是你的）' },
    'al.polish': { n: '霧面指甲油' },
    'al.oldbook': { n: '泛黃的二手小說' },
    'al.lanternbook': { n: '《燈籠街小誌》' },
    'al.oldphoto': { n: '燈籠街的老照片' },
    'al.record': { n: '城市流行黑膠' },
    'al.oldsong': { n: '黑膠《巷口燈火》' },
    'al.bracelet': { n: '串珠手鍊' },
    'al.dollcoat': { n: '玩偶小外套' },
    'al.lantern': { n: '手糊小紙燈籠' }
  },
  venues: [
    {
      id: 'night', n: '夜市小吃街', en: 'OLD LANE NIGHT MARKET', sub: '便宜又飽的晚餐，燈籠一路亮到半夜',
      desc: '油煙、醬香和叫賣聲混在潮濕的夜風裡，紅燈籠一串串掛在頭頂。', open: [17, 26], w: 900,
      theme: { floor: 'stone', fc: '#4a3a36', trim: '#c0392b', light: 'neon', outdoor: true },
      npc: [
        { n: '滷肉飯阿嬤・攤主', x: 70, lines: ['肥瘦各半，醬汁淋到碗邊才夠味。', '吃不夠再來，阿嬤這裡不怕你吃。', '這鍋滷汁從我年輕顧到現在，沒換過喔。'] },
        { n: '阿凱・套圈圈攤老闆', x: 270, lines: ['手腕放鬆，圈子是用「送」的，不是用丟的。', '今天招財貓還剩三隻，要拚嗎？'] }
      ],
      objs: [
        { id: 'braise', n: '阿嬤滷肉飯攤', k: 'counter', x: 20, c: '#8e3b2a', c2: '#f3c36b', code: 'AL-NT-01', desc: '一口大滷鍋咕嘟咕嘟，整條街都聞得到。',
          acts: [
            { t: '吃一碗滷肉飯', m: 25, cost: 70, fx: { hunger: 30, mood: 5 }, ex: 'x22a', msg: ['阿嬤多舀了一匙滷汁，飯粒油亮亮的。', '配上一碗貢丸湯，整個人都暖起來了。'] },
            { t: '加點滷蛋和燙青菜', m: 15, cost: 50, fx: { hunger: 12, mood: 4 }, ex: 'x22a', msg: ['滷蛋滷到透心，青菜淋了肉燥。', '阿嬤說：「青菜也要吃，不然會上火。」'] },
            { t: '外帶一碗', m: 5, cost: 70, give: { 'al.braised': 1 }, daily: 3, msg: ['紙碗裝得滿滿的，橡皮筋綁兩圈。', '阿嬤偷偷多塞了一片黃蘿蔔。'] }
          ] },
        { id: 'eggcake', n: '雞蛋糕推車', k: 'cart', x: 130, c: '#d98e32', c2: '#fff1c1', code: 'AL-NT-02', desc: '小鐵模壓出一顆顆星星和小魚形狀的雞蛋糕。',
          acts: [
            { t: '買一袋雞蛋糕', m: 5, cost: 50, give: { 'al.eggcake': 1 }, msg: ['剛出爐的雞蛋糕燙手又香甜。', '老闆挑了一顆小魚形狀的放在最上面。'] },
            { t: '站在攤前吃熱的', m: 10, cost: 45, fx: { hunger: 10, mood: 7 }, ex: 'x22a', msg: ['外皮酥、裡面軟，一口一顆停不下來。', '邊吃邊看老闆翻鐵模，像在看表演。'] }
          ] },
        { id: 'lamp', n: '燈籠路燈', k: 'lamp', x: 196, c: '#c0392b', c2: '#ffd27a', code: 'AL-NT-03', desc: '老路燈上綁著三顆紅燈籠，是夜市的集合點。',
          acts: [
            { t: '在燈籠下拍照', m: 10, fx: { mood: 4 }, skill: { photo: 1 }, msg: ['紅光把整張照片染得很有味道。', '拍到燈籠和炊煙疊在一起的一瞬間。'] },
            { t: '靠著路燈發呆', m: 20, fx: { mood: 5, energy: 3 }, msg: ['人潮從身邊流過，像一條溫熱的河。', '聽著攤販叫賣聲，覺得今天也算過得不錯。'] }
          ] },
        { id: 'ring', n: '套圈圈攤', k: 'table', x: 230, c: '#2e7d5b', c2: '#ffe08a', code: 'AL-NT-04', desc: '竹圈一籃 60 元，套中招財貓就帶回家。',
          acts: [
            { t: '玩一籃套圈圈', m: 15, cost: 60, fx: { mood: 8 }, give: { 'al.prize': 1 }, daily: 2, game: { id: 'timing', label: '出手時機', verb: '丟', rounds: 4, zone: 0.12, speed: 1.2, pass: 70 }, ex: 'happy', msg: ['竹圈「喀」一聲套進招財貓的脖子！', '阿凱拍手大喊：「這位客人手很穩喔！」'] },
            { t: '看別人套圈圈', m: 10, fx: { mood: 3 }, msg: ['一個小朋友連丟十圈都沒中，最後阿凱送他一顆彈珠。', '旁邊的大叔一出手就套中，全攤鼓掌。'] }
          ] },
        { id: 'pinball', n: '古早彈珠台', k: 'arcade', x: 320, c: '#5b3a8e', c2: '#f7c948', code: 'AL-NT-05', desc: '木框玻璃面的彈珠台，拉桿要用對力道。',
          acts: [
            { t: '打一盤彈珠台', m: 15, cost: 40, fx: { mood: 7 }, give: { 'al.eggcake': 1 }, daily: 2, game: { id: 'timing', label: '拉桿力道', verb: '放手', rounds: 3, zone: 0.15, speed: 0.9, pass: 65 }, msg: ['彈珠叮叮咚咚掉進「大獎」格，換到一袋雞蛋糕。', '最後一顆差一點點，不過老闆還是給了安慰獎。'] },
            { t: '擦亮玻璃面', m: 10, skill: { work: 1 }, fx: { mood: 2 }, msg: ['玻璃擦乾淨後，裡面的釘子一根根閃亮。', '老闆說謝謝，送你一顆彈珠當紀念。'] }
          ] },
        { id: 'claw', n: '路邊娃娃機', k: 'claw', x: 386, c: '#e0567a', c2: '#ffe3ec', code: 'AL-NT-06', desc: '裡面塞滿三花貓、橘貓和饅頭狗玩偶。',
          acts: [
            { t: '夾一次娃娃', m: 10, cost: 50, fx: { mood: 6 }, give: { 'al.catplush': 1 }, daily: 3, game: { id: 'claw', prizes: ['三花貓', '橘貓', '饅頭狗', '小燈籠吊飾'], tries: 3 }, msg: ['爪子抓得剛剛好，三花貓掉進出口！', '晃了兩下、還是掉進洞了，好險。'] },
            { t: '研究爪子力道', m: 10, skill: { craft: 1 }, msg: ['觀察了五個人夾娃娃，發現左邊的爪子比較緊。', '你在心裡默默畫了一張夾娃娃攻略。'] }
          ] },
        { id: 'seat', n: '折疊桌與塑膠椅', k: 'table', x: 470, w: 80, c: '#e8e2d0', c2: '#d64545', code: 'AL-NT-07', desc: '紅色塑膠椅隨便坐，誰的攤位都能端過來吃。',
          acts: [
            { t: '坐下吃外帶的滷肉飯', m: 20, need: { item: { 'al.braised': 1 } }, take: { 'al.braised': 1 }, fx: { hunger: 30, mood: 6 }, ex: 'x22a', msg: ['坐在塑膠椅上吃，就是夜市的正確姿勢。', '鄰桌的大學生在討論期末考，你聽得津津有味。'] },
            { t: '跟鄰桌分享雞蛋糕', m: 15, need: { item: { 'al.eggcake': 1 } }, take: { 'al.eggcake': 1 }, fx: { mood: 12 }, flag: { al_share: 1 }, msg: ['鄰桌阿伯回請你一杯青草茶。', '大家聊起這條街以前的樣子，越聊越起勁。'] },
            { t: '休息一下', m: 20, fx: { energy: 6 }, msg: ['腳痠的時候，塑膠椅就是全世界最舒服的椅子。', '風扇呼呼吹，汗慢慢收了。'] }
          ] },
        { id: 'grill', n: '炭烤串燒攤', k: 'stove', x: 580, c: '#3a3a3a', c2: '#ff7a2f', code: 'AL-NT-08', desc: '炭火正旺，玉米刷上醬油膏烤得焦香。',
          acts: [
            { t: '買一支烤玉米', m: 10, cost: 70, give: { 'al.corn': 1 }, msg: ['醬汁刷了三層，邊緣微焦剛剛好。', '老闆問要不要辣，你說「小辣就好」。'] },
            { t: '幫忙顧烤爐（打工）', m: 90, earn: 260, daily: 1, need: { st: { energy: 20 } }, fx: { energy: -14, hygiene: -10 }, skill: { cook: 2, work: 1 }, game: { id: 'timing', label: '翻面時機', verb: '翻', rounds: 5, zone: 0.14, speed: 1.1 }, msg: ['一個晚上翻了兩百支串燒，手臂都是炭香。', '老闆說你翻得比他兒子還準。'] }
          ] },
        { id: 'aiyu', n: '愛玉冰攤', k: 'crate', x: 690, w: 60, c: '#6aa84f', c2: '#fff59d', code: 'AL-NT-09', desc: '木箱上放著一大盆晶瑩的愛玉，旁邊插著檸檬片。',
          acts: [
            { t: '買一杯檸檬愛玉', m: 5, cost: 45, give: { 'al.aiyu': 1 }, msg: ['冰冰涼涼，酸甜剛好。', '老闆娘多加了兩塊碎冰。'] },
            { t: '現場喝完', m: 10, cost: 40, fx: { mood: 6, energy: 4 }, msg: ['一口喝下去，整條街的熱氣都退了。', '透明的愛玉在嘴裡滑溜溜的。'] }
          ] }
      ]
    },
    {
      id: 'thrift', n: '二手衣攤', en: 'VINTAGE STALL', sub: '翻找古著、寄賣舊衣（連到衣櫃）',
      desc: '一整排衣架擠在騎樓下，花襯衫、舊夾克和刷色牛仔褲等著新主人。', open: [12, 22], w: 640,
      theme: { wall: '#6b4f3a', wall2: '#3d2b20', floor: 'concrete', fc: '#6e6259', trim: '#d9a441', light: 'warm', deco: 'brick' },
      npc: [{ n: '小芋・古著攤主', x: 340, lines: ['每件衣服都有上一個主人的故事，你要幫它寫下一段。', '這件襯衫的花色是三十年前的印花，現在找不到了。', '舊衣拿來寄賣，我幫你抓個好價錢。'] }],
      objs: [
        { id: 'rack1', n: '花襯衫衣架', k: 'rack', x: 20, c: '#e07a5f', c2: '#3d405b', code: 'AL-TH-01', desc: '熱帶花、幾何圖、復古條紋，一件比一件大膽。',
          acts: [
            { t: '翻找古著', m: 30, cost: 120, give: { 'al.vintage': 1 }, game: { id: 'memory', pairs: 5 }, skill: { style: 1 }, msg: ['在一堆襯衫底下挖到一件椰子樹花紋的寶物。', '袖口有一點點褪色，反而更有味道。'] },
            { t: '整理衣架', m: 20, skill: { work: 1 }, fx: { mood: 3 }, msg: ['照顏色重新排過，整排衣架變成一道彩虹。', '小芋說：「哇，你很有櫥窗的天分。」'] }
          ] },
        { id: 'rack2', n: '舊夾克衣架', k: 'rack', x: 105, c: '#5c4033', c2: '#a3b18a', code: 'AL-TH-02', desc: '工裝外套、牛仔夾克，口袋裡偶爾還有舊車票。',
          acts: [
            { t: '摸摸口袋找驚喜', m: 15, daily: 1, give: { ticket: 1 }, fx: { mood: 5 }, msg: ['口袋裡有一張沒用過的咖啡館招待券！小芋說送你。', '翻到一張舊招待券，背面還寫著「謝謝光臨」。'] },
            { t: '試套一件夾克', m: 15, fx: { mood: 4 }, skill: { style: 1 }, msg: ['肩線剛剛好，像是為你留的。', '有點太大，但捲起袖子意外好看。'] }
          ] },
        { id: 'manq', n: '櫥窗人台', k: 'mannequin', x: 195, c: '#d8c3a5', c2: '#8e8d8a', code: 'AL-TH-03', desc: '攤位的門面，每週換一次造型。',
          acts: [
            { t: '幫人台換季搭配', m: 30, skill: { style: 2 }, fx: { mood: 6 }, game: { id: 'craft', name: '櫥窗造型', order: false, steps: [['上衣', ['花襯衫', '條紋針織', '白T']], ['外套', ['牛仔夾克', '工裝背心', '不穿外套']], ['下身', ['寬褲', '百褶裙', '短褲']], ['配件', ['草帽', '絲巾', '圓框眼鏡']]] }, msg: ['路過的人停下來拍照，小芋笑得合不攏嘴。', '你搭出一套「九〇年代的夏天」。'] },
            { t: '幫人台撫平皺褶', m: 10, skill: { craft: 1 }, msg: ['用小蒸汽熨斗燙了一遍，衣服挺多了。', '人台看起來精神了不少。'] }
          ] },
        { id: 'mirror', n: '斑駁立鏡', k: 'mirror', x: 245, c: '#b08968', c2: '#cfe8ef', code: 'AL-TH-04', desc: '鏡框掉了漆，照出來的人卻特別好看。',
          acts: [
            { t: '試穿搭配', m: 10, go: 'wear', msg: ['拉上布簾，開始試衣服。', '來，看看今天想變成什麼樣子。'] },
            { t: '對鏡子練習笑容', m: 5, fx: { mood: 3 }, ex: 'laugh', msg: ['你對自己笑了一下，鏡子裡的人也笑了。', '練習完覺得自己今天狀態不錯。'] }
          ] },
        { id: 'counter', n: '結帳木桌', k: 'counter', x: 300, c: '#8b5e34', c2: '#f2e8cf', code: 'AL-TH-05', desc: '桌上一個鐵盒收零錢，旁邊是縫紉小工具。',
          acts: [
            { t: '寄賣古著花襯衫', m: 15, need: { item: { 'al.vintage': 1 } }, take: { 'al.vintage': 1 }, earn: 180, daily: 2, skill: { biz: 1 }, msg: ['小芋幫你標了一個好價錢，馬上就被買走了。', '一位大學生一眼看中，說要穿去音樂祭。'] },
            { t: '請小芋補鈕扣', m: 15, cost: 30, skill: { craft: 1 }, fx: { mood: 3 }, msg: ['看她三兩下縫好，你也學到了打結的方法。', '換上一顆貝殼鈕扣，整件衣服都不一樣了。'] }
          ] },
        { id: 'box', n: '十元特價木箱', k: 'crate', x: 410, c: '#a47148', c2: '#e9c46a', code: 'AL-TH-06', desc: '襪子、手帕、髮夾，全部一件十元起。',
          acts: [
            { t: '挖寶小配件', m: 15, cost: 40, fx: { mood: 6 }, skill: { style: 1 }, msg: ['挖到一條印著小櫻桃的手帕。', '一對古董髮夾，閃著淡淡的珍珠光。'] },
            { t: '幫忙分類配件', m: 20, skill: { work: 1 }, fx: { mood: 2 }, game: { id: 'sort', bins: ['頭飾', '手帕絲巾', '襪子'], n: 8, items: [['珍珠髮夾', 0], ['小碎花手帕', 1], ['毛線襪', 2], ['蝴蝶髮圈', 0], ['格紋絲巾', 1], ['條紋短襪', 2], ['鯊魚夾', 0], ['方巾', 1], ['蕾絲襪', 2], ['髮箍', 0]] }, msg: ['箱子一下子變得好找多了。', '小芋說下次分類都交給你。'] }
          ] },
        { id: 'shelf', n: '舊包包貨架', k: 'shelf', x: 470, c: '#7f5539', c2: '#ddb892', code: 'AL-TH-07', desc: '皮革包、帆布袋和一只舊相機包。',
          acts: [
            { t: '買一只帆布袋', m: 10, cost: 90, fx: { mood: 5 }, skill: { style: 1 }, msg: ['帆布袋上印著淡淡的「舊巷」兩個字。', '可以裝下好多夜市戰利品。'] },
            { t: '幫皮包上油', m: 20, skill: { craft: 1 }, fx: { mood: 3 }, msg: ['皮革吸了油之後，顏色變得溫潤。', '小芋說這個包至少四十歲了。'] }
          ] },
        { id: 'poster', n: '古著活動海報', k: 'poster', x: 570, y: 50, c: '#f4a261', c2: '#264653', code: 'AL-TH-08', desc: '「週末舊衣交換日」，手繪字跡歪歪的。',
          acts: [
            { t: '報名舊衣交換', m: 10, need: { item: { 'al.vintage': 1 } }, take: { 'al.vintage': 1 }, give: { 'al.dollcoat': 1 }, msg: ['你用花襯衫換到一件手縫的玩偶小外套。', '交換來的東西，比買的更讓人開心。'] },
            { t: '幫忙重畫海報', m: 25, skill: { art: 1 }, fx: { mood: 4 }, msg: ['你加了一隻穿花襯衫的小貓，海報變可愛了。', '字終於不歪了。'] }
          ] }
      ]
    },
    {
      id: 'tea', n: '老茶館', en: 'OLD TEAHOUSE', sub: '喝茶、聽阿樹伯聊舊巷往事',
      desc: '木窗半開，炭爐上的鐵壺冒著白煙，牆上掛滿褪色的老照片。', open: [9, 21], w: 640,
      theme: { wall: '#7a5c3e', wall2: '#4a3424', floor: 'wood', fc: '#6b4a2f', trim: '#c9a227', light: 'warm', deco: 'wood' },
      npc: [{ n: '阿樹伯・茶館老闆', x: 360, lines: ['坐，先喝一口，有什麼事等茶涼了再說。', '舊巷以前是整座城最亮的地方，你信不信？', '茶要慢慢喝，人也要慢慢認識。'] }],
      objs: [
        { id: 'tins', n: '茶葉罐櫃', k: 'shelf', x: 20, c: '#5a3e2b', c2: '#c9a227', code: 'AL-TE-01', desc: '一排錫罐，寫著凍頂、東方美人、鐵觀音。',
          acts: [
            { t: '茶葉知識小考', m: 20, skill: { read: 2 }, fx: { mood: 4 }, give: { ticket: 1 }, daily: 1, game: { id: 'quiz', pick: 4, qs: [
              ['烏龍茶屬於哪一類茶？', ['部分發酵茶', '不發酵茶', '全發酵茶'], 0],
              ['紅茶的發酵程度是？', ['不發酵', '全發酵', '輕發酵'], 1],
              ['綠茶通常屬於哪一類？', ['後發酵茶', '全發酵茶', '不發酵茶'], 2],
              ['東方美人茶又被稱為？', ['碧螺春', '白毫烏龍', '龍井'], 1],
              ['泡綠茶的水溫通常建議大約幾度？', ['約 80 度', '一定要 100 度滾水', '約 40 度溫水'], 0],
              ['普洱熟茶屬於哪一類？', ['不發酵茶', '後發酵茶', '輕發酵茶'], 1],
              ['「溫杯」這個步驟主要是為了？', ['讓茶具先熱起來', '把茶葉洗掉', '讓茶變冷'], 0]
            ] }, msg: ['阿樹伯點點頭：「不錯，送你一張隔壁咖啡館的招待券。」', '答對大半，阿樹伯說你有喝茶的慧根。'] },
            { t: '聞聞各種茶香', m: 15, fx: { mood: 5 }, skill: { cook: 1 }, msg: ['東方美人有一股蜂蜜香。', '鐵觀音聞起來像烤過的堅果。'] }
          ] },
        { id: 'stove', n: '炭爐與鐵壺', k: 'stove', x: 110, c: '#2f2f2f', c2: '#e76f51', code: 'AL-TE-02', desc: '老炭爐只用來煮水，阿樹伯說這樣泡茶才甜。', states: ['爐火熄著', '水滾了'],
          acts: [
            { t: '生火煮水', m: 15, need: { state: 0 }, set: 1, skill: { cook: 1 }, msg: ['炭塊慢慢轉紅，鐵壺開始低低地唱歌。', '十分鐘後，壺嘴冒出一縷白煙。'] },
            { t: '自己泡一壺凍頂', m: 30, need: { state: 1 }, cost: 60, set: 0, fx: { mood: 9, energy: 5 }, skill: { cook: 1 }, game: { id: 'timing', label: '出湯時機', verb: '倒茶', rounds: 3, zone: 0.16, speed: 0.8 }, msg: ['茶湯金黃透亮，入口回甘。', '阿樹伯喝了一口：「嗯，這泡有你的味道。」'] }
          ] },
        { id: 'table', n: '老榆木茶桌', k: 'table', x: 200, w: 80, c: '#8b5a2b', c2: '#e9d8a6', code: 'AL-TE-03', desc: '桌面被茶水泡出一圈圈年輪般的痕跡。',
          acts: [
            { t: '點一壺凍頂烏龍', m: 60, cost: 120, fx: { mood: 10, energy: 6 }, ex: 'smile', msg: ['熱茶下肚，下午的時間好像變慢了。', '配一碟南瓜子，邊嗑邊看窗外的人。'] },
            { t: '聽阿樹伯講古（一）', m: 45, cost: 80, need: { noflag: 'al_tea1' }, flag: { al_tea1: 1 }, fx: { mood: 8 }, skill: { read: 1 }, msg: ['「這條巷子以前叫燈籠街，家家戶戶門口都掛燈籠。電還沒那麼便宜的時候，整座城最亮的就是這裡。」'] }
          ] },
        { id: 'chair', n: '竹編靠背椅', k: 'chair', x: 290, c: '#c9a66b', c2: '#7a5c3e', code: 'AL-TE-04', desc: '坐下去會「吱」一聲，很有安全感。',
          acts: [
            { t: '打個小盹', m: 40, fx: { energy: 14 }, ex: 'sleepy', msg: ['茶香和炭火聲，讓人不知不覺閉上眼睛。', '醒來時，阿樹伯幫你蓋了一件外套。'] },
            { t: '看窗外的雨', m: 20, fx: { mood: 6 }, msg: ['雨打在鐵皮屋簷上，咚咚咚的。', '巷口有人撐著油紙傘走過。'] }
          ] },
        { id: 'counter', n: '老櫃台', k: 'counter', x: 330, c: '#6f4518', c2: '#f4e1c1', code: 'AL-TE-05', desc: '櫃台抽屜裡收著阿樹伯不輕易拿出來的東西。',
          acts: [
            { t: '把《燈籠街小誌》交給阿樹伯', m: 30, need: { item: { 'al.lanternbook': 1 }, flag: 'al_tea3' }, take: { 'al.lanternbook': 1 }, give: { 'al.oldphoto': 1 }, flag: { al_tea4: 1 }, fx: { mood: 20 }, ex: 'happy', msg: ['阿樹伯翻到其中一頁，手停住了。那是他年輕時站在燈籠下的照片。他把照片抽出來交給你：「你幫我找回來的，留著吧。」'] },
            { t: '放《巷口燈火》給阿樹伯聽', m: 30, need: { item: { 'al.oldsong': 1 } }, take: { 'al.oldsong': 1 }, flag: { al_song: 1 }, fx: { mood: 18 }, msg: ['老唱機轉起來，阿樹伯跟著哼，哼到一半笑了：「這首歌，那時候整條街都會唱。」'] },
            { t: '買一包高山茶葉', m: 5, cost: 90, give: { drink: 1 }, msg: ['阿樹伯用牛皮紙包好，綁了一條紅繩。', '「回家用熱水沖，比外面的手搖還好喝。」'] }
          ] },
        { id: 'photos', n: '老照片牆', k: 'painting', x: 420, y: 46, w: 90, h: 56, c: '#5c4033', c2: '#d6c6a8', code: 'AL-TE-06', desc: '黑白照片裡是燈籠滿街的夜晚。',
          acts: [
            { t: '聽阿樹伯講古（二）', m: 45, cost: 80, need: { flag: 'al_tea1', noflag: 'al_tea2' }, flag: { al_tea2: 1 }, fx: { mood: 8 }, skill: { read: 1 }, msg: ['「那時候巷尾有間唱片行，天天放一首《巷口燈火》。我跟你說，那旋律我到現在還記得，可是唱片早就找不到了。」'] },
            { t: '聽阿樹伯講古（三）', m: 45, cost: 80, need: { flag: 'al_tea2', noflag: 'al_tea3' }, flag: { al_tea3: 1 }, fx: { mood: 8 }, skill: { read: 1 }, msg: ['「以前有人把燈籠街的事寫成一本小書，叫《燈籠街小誌》，裡面還夾著照片。聽說後來流到舊書店去了……」'] },
            { t: '細看老照片', m: 15, fx: { mood: 4 }, skill: { photo: 1 }, msg: ['照片裡的燈籠和今天的一模一樣。', '你認出其中一間店，就是現在的雞蛋糕推車位置。'] }
          ] },
        { id: 'plant', n: '老榕盆景', k: 'plant', x: 560, c: '#4f772d', c2: '#7f5539', code: 'AL-TE-07', desc: '阿樹伯養了二十年的榕樹盆景。',
          acts: [
            { t: '幫盆景澆水', m: 10, skill: { garden: 1 }, fx: { mood: 3 }, msg: ['水慢慢滲進土裡，葉子好像抬頭了。', '阿樹伯說：「澆一點就好，它不喜歡太濕。」'] },
            { t: '修剪枯葉', m: 15, skill: { garden: 1 }, fx: { mood: 4 }, msg: ['剪掉幾片黃葉，盆景看起來清爽多了。', '阿樹伯在旁邊盯著，緊張得像在看手術。'] }
          ] },
        { id: 'clock', n: '老掛鐘', k: 'clock', x: 590, y: 30, c: '#6b4226', c2: '#f5ebe0', code: 'AL-TE-08', desc: '每到整點會「噹」一聲，比手機還準。',
          acts: [
            { t: '幫掛鐘上發條', m: 5, skill: { craft: 1 }, msg: ['發條轉了十二圈，滴答聲更有力了。', '阿樹伯說這個鐘比他還老。'] },
            { t: '等整點報時', m: 30, fx: { mood: 5 }, msg: ['「噹——」一聲，茶館裡的人都抬起頭笑了。', '鐘聲響完，雨也剛好停了。'] }
          ] }
      ]
    },
    {
      id: 'mart', n: '舊巷便利商店', en: 'LANE MART 24H', sub: '巷口的小超商，也在徵夜班工讀',
      desc: '自動門「叮咚」一聲，冷氣和關東煮的香味一起撲過來。', open: [0, 24], w: 640,
      theme: { wall: '#e9f2ef', wall2: '#2a9d8f', floor: 'tile', fc: '#dfe6e3', trim: '#2a9d8f', light: 'cool', deco: 'panel' },
      sign: 'LANE MART',
      npc: [{ n: '阿哲・店長', x: 60, lines: ['歡迎光臨～集點卡要嗎？', '工讀生要記得：找錢先數兩次。', '晚上十點以後關東煮最好吃，因為湯最濃。'] }],
      objs: [
        { id: 'register', n: '收銀台', k: 'register', x: 20, c: '#264653', c2: '#e9f5f2', code: 'AL-MT-01', desc: '條碼機嗶嗶響，旁邊擺著一排口香糖。',
          acts: [
            { t: '值收銀班（打工）', m: 120, need: { flag: 'al_mart_job', st: { energy: 20 } }, earn: 320, daily: 1, fx: { energy: -15 }, skill: { work: 2, biz: 1 }, game: { id: 'cashier', customers: 3, goods: [['飯糰', 35], ['茶葉蛋', 15], ['鮮奶', 45], ['御飯糰組合', 79], ['泡麵', 32], ['礦泉水', 20], ['雞蛋布丁', 25]] }, msg: ['一個班下來零錢盒對得剛剛好，阿哲比了個讚。', '有位阿伯多給了十塊，你追出去還他，他笑著說你是好孩子。'] },
            { t: '集點換小獎品', m: 5, cost: 20, give: { snack: 1 }, daily: 1, msg: ['集滿點數，換了一包海苔洋芋片。', '店長說這個月的點數加倍。'] }
          ] },
        { id: 'oden', n: '關東煮與茶葉蛋', k: 'counter', x: 110, c: '#f4a261', c2: '#6d4c41', code: 'AL-MT-02', desc: '白蘿蔔、米血、黑輪在湯裡慢慢入味。',
          acts: [
            { t: '夾一杯關東煮', m: 5, cost: 65, give: { 'al.oden': 1 }, msg: ['白蘿蔔、米血、魚板，再淋一大匙甜辣醬。', '湯多舀一點，暖手又暖胃。'] },
            { t: '站在窗邊吃', m: 15, cost: 60, fx: { hunger: 16, mood: 5 }, ex: 'x22a', msg: ['看著窗外的雨，一口一口吃關東煮。', '茶葉蛋剝開，香氣衝上來。'] }
          ] },
        { id: 'snacks', n: '零食貨架', k: 'shelf', x: 220, c: '#e76f51', c2: '#f4f1de', code: 'AL-MT-03', desc: '乖乖、海苔、魷魚絲，夜裡的嘴饞救星。',
          acts: [
            { t: '買一包零食', m: 5, cost: 45, give: { snack: 1 }, msg: ['買了一包奶油玉米口味的餅乾。', '今天的新口味是梅子海苔。'] },
            { t: '補貨上架', m: 60, need: { flag: 'al_mart_job' }, earn: 160, daily: 1, fx: { energy: -8 }, skill: { work: 1 }, game: { id: 'sort', bins: ['冷藏櫃', '零食架', '日用品'], n: 10, items: [['鮮奶', 0], ['優酪乳', 0], ['三明治', 0], ['洋芋片', 1], ['巧克力', 1], ['牛奶糖', 1], ['衛生紙', 2], ['牙刷', 2], ['洗髮乳', 2], ['冰咖啡', 0], ['餅乾', 1], ['電池', 2]] }, msg: ['貨架整整齊齊，標籤全部朝外。', '阿哲說你補貨的速度可以去參加比賽。'] }
          ] },
        { id: 'fridge', n: '飲料冷藏櫃', k: 'fridge', x: 310, c: '#90e0ef', c2: '#023e8a', code: 'AL-MT-04', desc: '門一打開就有冷氣湧出來。',
          acts: [
            { t: '買一瓶飲料', m: 3, cost: 35, give: { drink: 1 }, msg: ['挑了一瓶冰綠茶。', '今天想喝蜜桃口味的。'] },
            { t: '在冷藏櫃前吹冷氣', m: 5, fx: { mood: 3 }, msg: ['巷子太熱，這裡是全世界最涼的地方。', '店長假裝沒看到你。'] }
          ] },
        { id: 'goods', n: '日用品貨架', k: 'shelf', x: 380, c: '#8ecae6', c2: '#fefae0', code: 'AL-MT-05', desc: '牙膏、雨傘、襪子，什麼都有一點。',
          acts: [
            { t: '買食材', m: 10, cost: 120, give: { ingredient: 2 }, msg: ['買了一盒雞蛋和一把青菜。', '冷藏區剛好有特價豆腐。'] },
            { t: '買一把便利傘', m: 5, cost: 90, fx: { mood: 3, hygiene: 3 }, msg: ['巷子一下雨就像倒水，這把傘救了你。', '透明傘上的雨滴像小燈泡。'] }
          ] },
        { id: 'kiosk', n: '多媒體事務機', k: 'kiosk', x: 470, c: '#3a86ff', c2: '#e0fbfc', code: 'AL-MT-06', desc: '可以列印照片、繳費和買車票。',
          acts: [
            { t: '列印照片', m: 5, cost: 20, skill: { photo: 1 }, fx: { mood: 3 }, msg: ['印出一張夜市燈籠的照片，貼在冰箱上剛好。', '照片顏色比手機上還暖。'] },
            { t: '查車次、買車票', m: 3, go: 'transit', msg: ['事務機跳出了交通路線圖。', '來看看要去哪一區。'] }
          ] },
        { id: 'job', n: '徵人啟事', k: 'poster', x: 540, y: 50, c: '#ffbe0b', c2: '#3a3a3a', code: 'AL-MT-07', desc: '「誠徵工讀生，時間彈性，供員工餐」。',
          acts: [
            { t: '應徵工讀生', m: 30, need: { noflag: 'al_mart_job' }, flag: { al_mart_job: 1 }, skill: { work: 1 }, msg: ['阿哲看了你一眼：「明天就可以來上班嗎？」', '你拿到一件綠色背心，正式成為舊巷便利商店的一員。'] },
            { t: '撕一張電話號碼條', m: 2, fx: { mood: 1 }, skill: { biz: 1 }, msg: ['你把號碼條收進口袋，說不定以後用得到。', '下面的號碼條已經被撕走一半了。'] }
          ] }
      ]
    },
    {
      id: 'toast', n: '暖光吐司研究所', en: 'WARM TOAST LAB', sub: '自己挑麵包、烤色和抹醬的厚片吐司店',
      desc: '一進門就是奶油和焦糖的香氣，牆上的手寫板記著每天的「研究成果」。', open: [7, 21], w: 640,
      theme: { wall: '#fbe7c6', wall2: '#d4a373', floor: 'wood', fc: '#b08968', trim: '#8c5a2b', light: 'warm', deco: 'stripe' },
      sign: 'TOAST LAB',
      npc: [{ n: '麥麥・所長', x: 70, lines: ['本研究所的使命：讓每片吐司都烤到剛剛好。', '烤色是一門學問，淺金和焦糖色差的是十五秒。', '今天的實驗是「煉乳＋草莓」，要當白老鼠嗎？'] }],
      objs: [
        { id: 'counter', n: '點餐櫃台', k: 'counter', x: 20, c: '#e9c46a', c2: '#6f4518', code: 'AL-TS-01', desc: '玻璃罐裡裝著今日抹醬。',
          acts: [
            { t: '點招牌奶油厚片', m: 20, cost: 75, fx: { hunger: 16, mood: 8 }, ex: 'x22a', msg: ['外脆內軟，奶油流到盤子上。', '咬下去「喀滋」一聲，好療癒。'] },
            { t: '外帶一份吐司', m: 10, cost: 80, give: { 'al.toast': 1 }, msg: ['紙袋上蓋了一個小麵包印章。', '所長附了一張「實驗報告」小卡。'] }
          ] },
        { id: 'oven', n: '研究用烤箱', k: 'oven', x: 130, c: '#c1121f', c2: '#fdf0d5', code: 'AL-TS-02', desc: '三層烤盤，所長說這台有脾氣。', dirt: true,
          acts: [
            { t: '自己做一片吐司', m: 30, cost: 60, give: { 'al.toast': 1 }, skill: { cook: 2 }, game: { id: 'craft', name: '研究所厚片', order: false, steps: [['麵包', ['白吐司厚片', '全麥', '黑糖', '鮮奶']], ['烤色', ['淺金', '焦糖色', '微焦脆邊']], ['抹醬', ['奶油', '花生醬', '煉乳', '巧克力']], ['配料', ['草莓', '香蕉片', '肉鬆', '起司']]] }, msg: ['你的吐司被拍照貼上了研究所的牆。', '所長嚐了一口：「這組合可以申請專利。」'] },
            { t: '接單幫忙做吐司（打工）', m: 90, earn: 220, daily: 1, need: { st: { energy: 15 } }, fx: { energy: -10 }, skill: { cook: 2, work: 1 }, game: { id: 'craft', name: '客人的厚片', order: true, steps: [['麵包', ['白吐司厚片', '全麥', '黑糖']], ['烤色', ['淺金', '焦糖色', '微焦脆邊']], ['抹醬', ['奶油', '花生醬', '煉乳', '巧克力']], ['配料', ['草莓', '香蕉片', '肉鬆', '起司']]] }, msg: ['一個下午出了三十幾片，客人都說好吃。', '所長說你已經是「助理研究員」了。'] },
            { t: '清理烤箱', m: 20, clean: true, skill: { work: 1 }, msg: ['刮掉烤盤上的焦糖，烤箱閃閃發亮。', '所長說乾淨的烤箱才烤得出誠實的吐司。'] }
          ] },
        { id: 'toaster', n: '老式彈跳烤麵包機', k: 'oven', x: 200, w: 40, h: 40, c: '#adb5bd', c2: '#ffb703', code: 'AL-TS-03', desc: '所長的第一台烤麵包機，退休了但還能用。', states: ['冷著', '預熱完成'],
          acts: [
            { t: '按下預熱', m: 5, set: 'toggle', msg: ['「喀」一聲，裡面的電熱絲慢慢變紅。', '烤麵包機發出細細的嗡嗡聲。'] },
            { t: '烤一片抹醬吐司', m: 10, need: { state: 1 }, cost: 40, set: 0, fx: { hunger: 10, mood: 6 }, skill: { cook: 1 }, game: { id: 'timing', label: '抹醬均勻', verb: '抹', rounds: 3, zone: 0.18, speed: 1.0 }, msg: ['吐司「砰」地彈起來，把你嚇一跳。', '花生醬抹得剛好到邊。'] }
          ] },
        { id: 'table', n: '實驗長桌', k: 'table', x: 270, w: 90, c: '#ddb892', c2: '#7f5539', code: 'AL-TS-04', desc: '桌上放著試吃紀錄本。',
          acts: [
            { t: '坐下吃外帶的吐司', m: 15, need: { item: { 'al.toast': 1 } }, take: { 'al.toast': 1 }, fx: { hunger: 18, mood: 9 }, ex: 'x22a', msg: ['配一杯熱紅茶，完美的早晨。', '吐司還溫溫的，起司牽了好長的絲。'] },
            { t: '寫試吃紀錄', m: 15, skill: { read: 1, cook: 1 }, fx: { mood: 3 }, msg: ['你寫下：「煉乳＋肉鬆，意外好吃。」', '本子裡有一頁畫滿了吐司的表情。'] }
          ] },
        { id: 'stool', n: '窗邊高腳椅', k: 'stool', x: 380, c: '#bc6c25', c2: '#fefae0', code: 'AL-TS-05', desc: '坐在這裡可以看到巷子的早晨。',
          acts: [
            { t: '看巷子早晨', m: 20, need: { hour: [7, 11] }, fx: { mood: 7, energy: 4 }, msg: ['送報的阿伯騎腳踏車經過，鈴聲叮叮。', '陽光斜斜照進來，空氣裡都是麵包屑的光。'] },
            { t: '滑手機休息', m: 15, fx: { energy: 4 }, msg: ['看了一會兒新聞，又看了一會兒貓咪影片。', '休息一下再出發。'] }
          ] },
        { id: 'case', n: '今日麵包櫃', k: 'case', x: 420, c: '#f2cc8f', c2: '#3d405b', code: 'AL-TS-06', desc: '黑糖、鮮奶、全麥吐司一條條排好。',
          acts: [
            { t: '買一條鮮奶吐司', m: 5, cost: 70, give: { ingredient: 1 }, msg: ['軟綿綿的，回家可以做早餐。', '所長說這條是今天烤色最漂亮的。'] },
            { t: '記下麵包特徵', m: 15, skill: { cook: 1 }, game: { id: 'memory', pairs: 4 }, msg: ['你記住了每種吐司的切面紋路。', '黑糖吐司的氣孔比較大，原來如此。'] }
          ] },
        { id: 'plant', n: '迷迭香盆栽', k: 'plant', x: 560, c: '#52796f', c2: '#a68a64', code: 'AL-TS-07', desc: '所長說這是研究所的「香氣顧問」。',
          acts: [
            { t: '摘一點迷迭香', m: 5, daily: 1, give: { ingredient: 1 }, skill: { garden: 1 }, msg: ['手指沾上一股清香。', '所長說可以拿回家烤馬鈴薯。'] },
            { t: '幫它澆水', m: 5, skill: { garden: 1 }, fx: { mood: 2 }, msg: ['澆了一點水，葉子亮晶晶的。', '香氣好像更濃了。'] }
          ] },
        { id: 'board', n: '研究成果手寫板', k: 'menu', x: 440, y: 30, w: 100, h: 50, txt: 'TODAY LAB', c: '#2d3436', c2: '#ffeaa7', code: 'AL-TS-08', desc: '粉筆寫著今日推薦和「失敗實驗」。',
          acts: [
            { t: '投票選下週新口味', m: 5, flag: { al_toast_vote: 1 }, fx: { mood: 3 }, msg: ['你投給了「芋泥＋肉鬆」。', '目前領先的是「花生醬＋香蕉」。'] },
            { t: '幫忙寫手寫板', m: 20, skill: { art: 1 }, fx: { mood: 4 }, msg: ['你畫了一片戴眼鏡的吐司，所長很喜歡。', '粉筆字寫得端端正正。'] }
          ] }
      ]
    },
    {
      id: 'teashop', n: '奶茶店', en: 'SHAKE TEA STAND', sub: '手搖飲，甜度冰塊都能調',
      desc: '小小的店面擠滿排隊的人，搖杯聲喀啦喀啦響個不停。', open: [10, 23], w: 560,
      theme: { wall: '#fff3e6', wall2: '#a0522d', floor: 'tile', fc: '#e8d5c4', trim: '#8b4513', light: 'warm', deco: 'tile' },
      sign: 'SHAKE TEA',
      npc: [{ n: '小桃・店員', x: 60, lines: ['甜度冰塊怎麼調？', '我們家珍珠每兩小時煮一次，絕對 Q。', '常客點微糖少冰，我已經背起來了。'] }],
      objs: [
        { id: 'menu', n: '飲料菜單板', k: 'menu', x: 30, y: 36, w: 110, h: 50, txt: 'MENU', c: '#6f4e37', c2: '#fff8e7', code: 'AL-MS-01', desc: '紅茶、綠茶、烏龍、鐵觀音，配料寫滿一整面。',
          acts: [
            { t: '研究菜單', m: 5, skill: { biz: 1 }, msg: ['你發現隱藏版「鐵觀音拿鐵」。', '第二杯半價只到今天。'] },
            { t: '背飲料配方', m: 15, skill: { cook: 1 }, game: { id: 'simon', pads: ['紅茶', '綠茶', '烏龍', '鐵觀音'], rounds: 5 }, msg: ['你把熱門飲料的配方背得滾瓜爛熟。', '小桃說你可以來上班了。'] }
          ] },
        { id: 'counter', n: '點單櫃台', k: 'counter', x: 20, c: '#a0522d', c2: '#ffe8d6', code: 'AL-MS-02', desc: '櫃台上貼著「自備杯折五元」。',
          acts: [
            { t: '點一杯珍珠奶茶', m: 10, cost: 55, give: { 'al.milktea': 1 }, msg: ['半糖少冰，珍珠在杯底排好隊。', '吸管戳下去「啵」一聲，好滿足。'] },
            { t: '現場喝一杯', m: 15, cost: 50, fx: { mood: 10, energy: 5, hunger: 5 }, msg: ['奶香和茶香剛好平衡。', '珍珠 Q 到會彈牙。'] }
          ] },
        { id: 'pot', n: '煮珍珠爐', k: 'stove', x: 130, c: '#5c4033', c2: '#ffb4a2', code: 'AL-MS-03', desc: '大鍋裡黑糖珍珠翻滾著。', states: ['冷鍋', '煮珍珠中', '珍珠Q彈'],
          acts: [
            { t: '下珍珠開煮', m: 20, need: { state: 0 }, set: 1, skill: { cook: 1 }, msg: ['一包珍珠倒進滾水，開始咕嘟咕嘟。', '要一直攪，不然會黏鍋。'] },
            { t: '燜好撈起拌黑糖', m: 30, need: { state: 1 }, set: 2, skill: { cook: 1 }, game: { id: 'timing', label: '起鍋時機', verb: '撈', rounds: 3, zone: 0.14, speed: 1.1 }, msg: ['珍珠裹上黑糖漿，亮得像寶石。', '小桃試吃一顆：「完美，Q 而不硬。」'] },
            { t: '舀一碗黑糖珍珠吃', m: 10, need: { state: 2 }, set: 0, fx: { hunger: 8, mood: 8 }, ex: 'x22a', msg: ['溫熱的珍珠單吃也好好吃。', '最後一碗被你吃掉了，得重新煮一鍋。'] }
          ] },
        { id: 'sink', n: '洗杯水槽', k: 'sink', x: 205, c: '#adb5bd', c2: '#e9ecef', code: 'AL-MS-04', desc: '雪克杯和量杯堆成一座小山。', dirt: true,
          acts: [
            { t: '幫忙洗雪克杯', m: 30, clean: true, skill: { work: 1 }, fx: { hygiene: -5, mood: 2 }, msg: ['洗了三十個雪克杯，手都皺了。', '水槽亮晶晶的，小桃請你喝一杯。'] },
            { t: '洗手', m: 3, fx: { hygiene: 6 }, msg: ['洗掉手上黏黏的糖漿。', '香皂是檸檬味的。'] }
          ] },
        { id: 'fridge', n: '茶湯冷藏櫃', k: 'fridge', x: 275, c: '#bde0fe', c2: '#6d4c41', code: 'AL-MS-05', desc: '一桶桶茶湯標著沖泡時間。',
          acts: [
            { t: '試喝今日茶湯', m: 10, fx: { mood: 4 }, skill: { cook: 1 }, daily: 2, give: { drink: 1 }, msg: ['今天的鐵觀音特別香。', '小桃倒了一小杯烏龍給你帶走。'] },
            { t: '整理冷藏櫃', m: 15, skill: { work: 1 }, msg: ['把快過期的茶湯排到前面。', '溫度計顯示 4 度，剛剛好。'] }
          ] },
        { id: 'bar', n: '手搖吧台', k: 'counter', x: 340, c: '#d4a373', c2: '#fefae0', code: 'AL-MS-06', desc: '封口機、量杯、雪克杯，一應俱全。',
          acts: [
            { t: '自己搖一杯', m: 20, cost: 40, give: { 'al.milktea': 1 }, skill: { cook: 1 }, game: { id: 'craft', name: '自調手搖飲', order: false, steps: [['杯型', ['中杯', '大杯']], ['冰量', ['去冰', '微冰', '少冰', '正常冰', '熱飲']], ['茶底', ['紅茶', '綠茶', '烏龍', '鐵觀音']], ['甜度', ['無糖', '微糖', '半糖', '全糖']], ['配料', ['珍珠', '椰果', '仙草', '布丁']]] }, msg: ['封口機「喀嚓」一聲，屬於你的特調完成了。', '顏色漸層漂亮得想拍照。'] },
            { t: '接單搖飲料（打工）', m: 90, earn: 250, daily: 1, need: { st: { energy: 15 } }, fx: { energy: -12 }, skill: { cook: 1, work: 2 }, game: { id: 'craft', name: '客人的手搖飲', order: true, steps: [['杯型', ['中杯', '大杯']], ['冰量', ['去冰', '微冰', '少冰', '正常冰', '熱飲']], ['茶底', ['紅茶', '綠茶', '烏龍', '鐵觀音']], ['甜度', ['無糖', '微糖', '半糖', '全糖']], ['配料', ['珍珠', '椰果', '仙草', '布丁']]] }, msg: ['尖峰時段一口氣做了二十杯，沒有一杯做錯。', '有位客人說：「這杯甜度剛好！」'] }
          ] },
        { id: 'stool', n: '等候高腳椅', k: 'stool', x: 460, c: '#e76f51', c2: '#264653', code: 'AL-MS-07', desc: '等飲料時坐一下。',
          acts: [
            { t: '坐著喝外帶奶茶', m: 15, need: { item: { 'al.milktea': 1 } }, take: { 'al.milktea': 1 }, fx: { mood: 10, energy: 5, hunger: 6 }, msg: ['一邊喝一邊看排隊的人。', '最後一顆珍珠怎麼吸都吸不到。'] },
            { t: '跟小桃聊天', m: 15, fx: { mood: 6 }, msg: ['小桃說她的夢想是開一間會發光的飲料店。', '聊到隔壁吐司研究所，你們都笑了。'] }
          ] },
        { id: 'poster', n: '集點卡海報', k: 'poster', x: 500, y: 50, c: '#ff8fab', c2: '#fff0f3', code: 'AL-MS-08', desc: '「集十點送一杯」。',
          acts: [
            { t: '蓋集點章', m: 2, cost: 50, give: { 'al.milktea': 1 }, flag: { al_tea_card: 1 }, msg: ['又蓋了一格，下一杯就免費了。', '小桃畫了一顆愛心在格子裡。'] },
            { t: '幫忙貼新海報', m: 10, skill: { art: 1 }, fx: { mood: 2 }, msg: ['海報貼得正正的。', '新海報是「夏日冬瓜檸檬」。'] }
          ] }
      ]
    },
    {
      id: 'bakery', n: '麵包房', en: 'CORNER BAKERY', sub: '剛出爐的菠蘿麵包和古早味吐司',
      desc: '玻璃窗上起了霧，烤盤一出爐，整條巷子都是奶油香。', open: [7, 20], w: 600,
      theme: { wall: '#ffe5b4', wall2: '#c68642', floor: 'tile', fc: '#efd3b5', trim: '#8b5a2b', light: 'warm', deco: 'tile' },
      npc: [{ n: '老林・麵包師傅', x: 120, lines: ['麵糰是活的，要等它長大。', '早上七點那一爐最好吃，你下次早點來。', '揉麵不要急，手掌根往前推。'] }],
      objs: [
        { id: 'oven', n: '大烤爐', k: 'oven', x: 20, w: 60, h: 80, c: '#6c584c', c2: '#f4a261', code: 'AL-BK-01', desc: '三十年的老烤爐，溫度全靠師傅的手感。', states: ['休息中', '烘烤中'],
          acts: [
            { t: '放麵糰進烤爐', m: 30, need: { state: 0, item: { 'al.flour': 1 } }, take: { 'al.flour': 1 }, set: 1, skill: { cook: 1 }, msg: ['麵糰排排站進了烤爐。', '師傅在旁邊點頭：「火候我幫你顧。」'] },
            { t: '出爐！', m: 20, need: { state: 1 }, set: 0, give: { 'al.bun': 3 }, daily: 2, skill: { cook: 2 }, fx: { mood: 10 }, game: { id: 'timing', label: '出爐時機', verb: '開爐', rounds: 3, zone: 0.15, speed: 1.0 }, msg: ['三顆菠蘿麵包金黃酥脆，表皮裂得剛剛好。', '師傅說：「這爐你可以掛名了。」'] }
          ] },
        { id: 'knead', n: '揉麵台', k: 'table', x: 100, w: 80, c: '#d6ccc2', c2: '#a68a64', code: 'AL-BK-02', desc: '木頭檯面撒著一層麵粉。',
          acts: [
            { t: '跟師傅學揉麵', m: 40, need: { st: { energy: 10 } }, fx: { energy: -6, mood: 6 }, skill: { cook: 2 }, give: { 'al.flour': 1 }, daily: 1, game: { id: 'rhythm', title: '揉麵節奏', bpm: 96, len: 20, lanes: 3 }, msg: ['推、折、轉，麵糰慢慢變得光滑。', '師傅送你一團麵糰，讓你自己烤。'] },
            { t: '幫忙整形麵包（打工）', m: 120, earn: 280, daily: 1, need: { st: { energy: 20 } }, fx: { energy: -14 }, skill: { cook: 1, work: 2 }, msg: ['捏了一百顆小餐包，每顆都圓滾滾。', '手上全是麵粉，心裡很踏實。'] }
          ] },
        { id: 'case', n: '麵包玻璃櫃', k: 'case', x: 200, c: '#f6bd60', c2: '#fff7e6', code: 'AL-BK-03', desc: '菠蘿、紅豆、蔥麵包，價格寫在小卡上。',
          acts: [
            { t: '買一個菠蘿麵包', m: 5, cost: 40, give: { 'al.bun': 1 }, msg: ['還溫溫的，菠蘿皮一碰就掉渣。', '師傅多送了一顆小餐包的邊。'] },
            { t: '買麵粉', m: 5, cost: 60, give: { 'al.flour': 1 }, msg: ['師傅分了一袋自己用的高筋麵粉給你。', '紙袋上寫著「好好揉」。'] }
          ] },
        { id: 'shelf', n: '吐司架', k: 'shelf', x: 290, c: '#bc8a5f', c2: '#ffe8d6', code: 'AL-BK-04', desc: '古早味吐司一條條立著，還冒著熱氣。',
          acts: [
            { t: '買一條古早味吐司', m: 5, cost: 65, give: { ingredient: 1 }, msg: ['用紙袋包著，抱在懷裡暖暖的。', '這條吐司夠你吃三天早餐。'] },
            { t: '聞吐司香', m: 3, fx: { mood: 4 }, msg: ['深吸一口，感覺今天會很順利。', '奶油香裡還有一點點蜂蜜味。'] }
          ] },
        { id: 'counter', n: '結帳櫃台', k: 'counter', x: 380, c: '#99582a', c2: '#ffe6a7', code: 'AL-BK-05', desc: '一台老收銀機叮叮作響。',
          acts: [
            { t: '買整袋麵包邊', m: 5, cost: 20, give: { snack: 1 }, msg: ['一大袋麵包邊只要二十元。', '可以炸成麵包脆片當點心。'] },
            { t: '聽師傅講麵包經', m: 20, skill: { cook: 1 }, fx: { mood: 4 }, msg: ['師傅說菠蘿麵包沒有鳳梨，是因為表皮裂紋像鳳梨。', '他年輕時在港口的麵包店學了五年。'] }
          ] },
        { id: 'chair', n: '內用木椅', k: 'chair', x: 490, c: '#7f5539', c2: '#e6ccb2', code: 'AL-BK-06', desc: '只有一張桌子的小小內用區。',
          acts: [
            { t: '坐下吃菠蘿麵包', m: 15, need: { item: { 'al.bun': 1 } }, take: { 'al.bun': 1 }, fx: { hunger: 14, mood: 7 }, ex: 'x22a', msg: ['菠蘿皮掉了滿桌，你一顆一顆撿起來吃。', '配一杯師傅泡的熱豆漿，剛剛好。'] },
            { t: '歇一下腳', m: 15, fx: { energy: 5 }, msg: ['烤爐的熱氣讓人昏昏欲睡。', '看著師傅忙進忙出，也是一種享受。'] }
          ] },
        { id: 'tablet', n: '小圓桌', k: 'table', x: 520, w: 60, c: '#ddb892', c2: '#7f5539', code: 'AL-BK-07', desc: '桌上一個玻璃瓶插著乾燥麥穗。',
          acts: [
            { t: '寫一張感謝卡給師傅', m: 10, need: { noflag: 'al_bakery_thanks' }, flag: { al_bakery_thanks: 1 }, fx: { mood: 8 }, msg: ['師傅把卡片貼在收銀機旁邊，笑得很害羞。'] },
            { t: '畫麵包速寫', m: 20, skill: { art: 1 }, fx: { mood: 4 }, msg: ['你畫了一顆裂得很漂亮的菠蘿麵包。', '速寫本上又多了一頁。'] }
          ] },
        { id: 'window', n: '起霧的玻璃窗', k: 'window', x: 280, y: 40, c: '#cbd5e1', c2: '#8b5a2b', code: 'AL-BK-08', desc: '窗上可以畫畫，外面是飄著細雨的巷子。',
          acts: [
            { t: '在霧氣上畫畫', m: 5, fx: { mood: 4 }, skill: { art: 1 }, msg: ['你畫了一顆笑臉麵包，外面的小朋友對你揮手。', '畫完沒多久，霧氣又慢慢蓋過去了。'] },
            { t: '看雨中的巷子', m: 15, fx: { mood: 5 }, msg: ['騎樓下有隻貓在避雨。', '雨聲加烤爐聲，像一首很慢的歌。'] }
          ] }
      ]
    },
    {
      id: 'laundry', n: '自助洗衣店', en: 'COIN LAUNDRY', sub: '投幣洗衣、烘衣，順便發呆',
      desc: '滾筒轉呀轉，空氣裡是洗衣精和熱棉布的味道。', open: [0, 24], w: 600,
      theme: { wall: '#e0f2fe', wall2: '#7dd3fc', floor: 'tile', fc: '#e2e8f0', trim: '#0369a1', light: 'cool', deco: 'tile' },
      sign: 'COIN WASH',
      objs: [
        { id: 'washer1', n: '一號洗衣機', k: 'washer', x: 20, c: '#f8fafc', c2: '#38bdf8', code: 'AL-LD-01', desc: '最多人用的一台，玻璃門有點霧。', states: ['空著', '洗衣中', '洗好了'], dirt: true,
          acts: [
            { t: '投幣洗衣', m: 5, cost: 40, need: { state: 0 }, set: 1, msg: ['投了四個十元，滾筒開始轉動。', '洗衣精的泡泡在玻璃門後打轉。'] },
            { t: '等洗衣', m: 40, need: { state: 1 }, set: 2, fx: { energy: 3 }, msg: ['看滾筒轉呀轉，竟然有點催眠。', '「嗶嗶嗶」洗好了。'] },
            { t: '取出摺好', m: 15, need: { state: 2 }, set: 0, fx: { hygiene: 30, mood: 6 }, skill: { work: 1 }, game: { id: 'timing', label: '摺衣服', verb: '摺', rounds: 3, zone: 0.2, speed: 0.8 }, msg: ['衣服摺得方方正正，像店裡賣的一樣。', '乾淨衣服的香味讓人想深呼吸。'] },
            { t: '清潔洗衣槽', m: 15, clean: true, skill: { work: 1 }, msg: ['跑了一次空槽清潔，玻璃門變透明了。', '下一個用的人一定會很開心。'] }
          ] },
        { id: 'washer2', n: '二號大容量洗衣機', k: 'washer', x: 85, w: 56, h: 64, c: '#f1f5f9', c2: '#0ea5e9', code: 'AL-LD-02', desc: '可以洗棉被的大台。', states: ['空著', '洗棉被中'],
          acts: [
            { t: '洗一床棉被', m: 10, cost: 90, need: { state: 0 }, set: 1, msg: ['棉被塞進去剛剛好。', '機器轟隆隆地轉起來。'] },
            { t: '收回香香的棉被', m: 50, need: { state: 1 }, set: 0, fx: { hygiene: 20, mood: 10, energy: 5 }, msg: ['抱著棉被，好想直接睡在這裡。', '棉被鬆鬆軟軟，有太陽的味道。'] }
          ] },
        { id: 'dryer', n: '投幣烘衣機', k: 'washer', x: 160, c: '#fde68a', c2: '#f97316', code: 'AL-LD-03', desc: '熱風呼呼吹，門一開就是暖烘烘的一團。', states: ['空著', '烘乾中'],
          acts: [
            { t: '投幣烘衣', m: 5, cost: 30, need: { state: 0 }, set: 1, msg: ['衣服在裡面翻滾，像在跳舞。', '計時器開始倒數三十分鐘。'] },
            { t: '取出熱衣服', m: 30, need: { state: 1 }, set: 0, fx: { hygiene: 12, mood: 6 }, give: { 'al.sock': 1 }, daily: 1, msg: ['衣服暖得像剛出爐的麵包……咦，裡面混了一隻不是你的條紋襪。'] }
          ] },
        { id: 'fold', n: '摺衣長桌', k: 'table', x: 230, w: 90, c: '#cbd5e1', c2: '#475569', code: 'AL-LD-04', desc: '大家輪流在這裡摺衣服、聊天。',
          acts: [
            { t: '幫阿嬤摺衣服', m: 20, fx: { mood: 8 }, skill: { work: 1 }, msg: ['阿嬤塞了一顆橘子給你。', '你們邊摺邊聊她孫子的事。'] },
            { t: '整理換季衣物', m: 30, fx: { mood: 4, hygiene: 4 }, skill: { style: 1 }, msg: ['把夏天的衣服收好，冬天的拿出來。', '找到一件忘記很久的毛衣。'] }
          ] },
        { id: 'vend', n: '洗衣精販賣機', k: 'vending', x: 340, c: '#a7f3d0', c2: '#065f46', code: 'AL-LD-05', desc: '洗衣精、柔軟精、小包烘衣紙。',
          acts: [
            { t: '買一包薰衣草柔軟精', m: 2, cost: 25, fx: { hygiene: 6, mood: 3 }, msg: ['衣服聞起來像一片紫色的花田。', '「喀咚」一聲掉下來一小包。'] },
            { t: '買一罐冰麥茶', m: 2, cost: 25, give: { drink: 1 }, msg: ['冰涼的麥茶，洗衣店的標配。', '販賣機多掉了一顆糖，賺到。'] }
          ] },
        { id: 'bench', n: '等候長椅', k: 'bench', x: 400, c: '#94a3b8', c2: '#334155', code: 'AL-LD-06', desc: '長椅上放著幾本翻爛的雜誌。',
          acts: [
            { t: '翻雜誌等衣服', m: 30, skill: { read: 1 }, fx: { mood: 4 }, msg: ['雜誌在介紹十年前的流行，好懷念。', '讀到一篇舊巷的報導，裡面提到老茶館。'] },
            { t: '小睡一下', m: 30, fx: { energy: 12 }, ex: 'sleepy', msg: ['滾筒的白噪音太好睡了。', '醒來時剛好洗好。'] }
          ] },
        { id: 'board', n: '失物留言板', k: 'board', x: 510, c: '#fcd34d', c2: '#78350f', code: 'AL-LD-07', desc: '貼滿便利貼：「誰拿錯我的毛巾？」「謝謝幫我收衣服的人」。',
          acts: [
            { t: '把條紋襪釘上失物招領', m: 5, need: { item: { 'al.sock': 1 } }, take: { 'al.sock': 1 }, flag: { al_sock: 1 }, fx: { mood: 8 }, msg: ['隔天便利貼上多了一行字：「找到了！謝謝你～」旁邊還畫了一隻小貓。'] },
            { t: '寫一張鼓勵便利貼', m: 5, fx: { mood: 5 }, skill: { art: 1 }, msg: ['你寫下：「衣服會乾，日子也會晴。」', '旁邊有人回了一個笑臉。'] }
          ] },
        { id: 'clock', n: '洗衣計時鐘', k: 'clock', x: 300, y: 28, c: '#0369a1', c2: '#f0f9ff', code: 'AL-LD-08', desc: '大大的數字，方便看還要等多久。',
          acts: [
            { t: '設定提醒', m: 2, flag: { al_laundry_alarm: 1 }, fx: { mood: 1 }, msg: ['手機設好提醒，不怕忘記收衣服。', '提醒音選了一首輕快的歌。'] },
            { t: '對著鐘發呆', m: 20, fx: { energy: 4, mood: 2 }, msg: ['秒針轉了一圈又一圈。', '洗衣店的時間好像過得特別慢。'] }
          ] }
      ]
    },
    {
      id: 'barber', n: '理髮店', en: 'OLD BARBER', sub: '老師傅剪髮、洗頭按摩',
      desc: '紅白藍的旋轉燈在門口轉，老收音機播著老歌。', open: [9, 20], w: 560,
      theme: { wall: '#f1faee', wall2: '#457b9d', floor: 'tile', fc: '#e9ecef', trim: '#e63946', light: 'warm', deco: 'stripe' },
      npc: [{ n: '阿德師・理髮師', x: 220, lines: ['坐好，頭不要動。', '我剪了四十年頭髮，整條巷子的頭我都摸過。', '想換造型就說，不想說話也沒關係。'] }],
      objs: [
        { id: 'mirror', n: '大面理髮鏡', k: 'mirror', x: 20, w: 50, c: '#adb5bd', c2: '#e0fbfc', code: 'AL-BB-01', desc: '鏡子邊插著幾張老客人的照片。',
          acts: [
            { t: '換個造型', m: 20, cost: 250, go: 'wear', msg: ['阿德師拿起剪刀：「好，今天想怎麼剪？」', '鏡子裡的你準備好改變了。'] },
            { t: '對鏡整理頭髮', m: 5, fx: { mood: 3, hygiene: 3 }, skill: { style: 1 }, msg: ['用了一點髮蠟，精神多了。', '阿德師說你的髮旋很漂亮。'] }
          ] },
        { id: 'chair', n: '老式理髮椅', k: 'chair', x: 90, w: 34, h: 56, c: '#9d0208', c2: '#dee2e6', code: 'AL-BB-02', desc: '紅色皮椅可以升降，坐上去「嘶」一聲。',
          acts: [
            { t: '剪個清爽短髮', m: 40, cost: 300, fx: { mood: 10, hygiene: 10 }, skill: { style: 1 }, ex: 'smile', msg: ['頭變輕了，脖子涼涼的。', '阿德師用熱毛巾幫你擦了擦後頸。'] },
            { t: '修鬢角與瀏海', m: 15, cost: 120, fx: { mood: 5, hygiene: 4 }, msg: ['瀏海修短了一公分，眼睛亮起來。', '五分鐘搞定，乾淨俐落。'] }
          ] },
        { id: 'sink', n: '洗頭槽', k: 'sink', x: 150, c: '#ced4da', c2: '#495057', code: 'AL-BB-03', desc: '躺下去會有熱水沖頭皮，舒服到想睡。', dirt: true,
          acts: [
            { t: '洗頭按摩', m: 30, cost: 200, fx: { hygiene: 30, mood: 8, energy: 6 }, ex: 'sleepy', msg: ['指腹按在頭皮上，整個人放空了。', '洗髮精是淡淡的薄荷香。'] },
            { t: '幫忙刷洗頭槽', m: 15, clean: true, skill: { work: 1 }, msg: ['刷乾淨後，阿德師送你一小瓶髮油。', '陶瓷亮到可以反光。'] }
          ] },
        { id: 'counter', n: '工具櫃台', k: 'counter', x: 230, c: '#6c757d', c2: '#f8f9fa', code: 'AL-BB-04', desc: '剪刀、推剪、梳子排列得整整齊齊。',
          acts: [
            { t: '跟阿德師學剪髮', m: 60, need: { skill: { style: 3 } }, skill: { style: 2, craft: 1 }, fx: { mood: 6 }, game: { id: 'timing', label: '剪刀角度', verb: '剪', rounds: 4, zone: 0.12, speed: 1.0 }, msg: ['你在假人頭上剪出了第一個漂亮的層次。', '阿德師：「手很穩，有天分。」'] },
            { t: '幫忙掃頭髮（打工）', m: 60, earn: 200, daily: 1, fx: { energy: -6 }, skill: { work: 1 }, msg: ['掃了一整個下午，地上乾乾淨淨。', '阿德師請你吃了一碗巷口的麵。'] }
          ] },
        { id: 'sofa', n: '等候沙發', k: 'sofa', x: 340, c: '#2a9d8f', c2: '#264653', code: 'AL-BB-05', desc: '沙發旁邊的收音機一直放著老歌。',
          acts: [
            { t: '聽老收音機', m: 20, fx: { mood: 6 }, skill: { music: 1 }, msg: ['電台在放一首很老的情歌，阿德師跟著哼。', '主持人的聲音像熟悉的鄰居。'] },
            { t: '和等候的阿伯聊天', m: 20, fx: { mood: 7 }, msg: ['阿伯說他每兩週來一次，三十年沒換過。', '聊到最後，他把報紙的副刊送給你。'] }
          ] },
        { id: 'plant', n: '門口萬年青', k: 'plant', x: 470, c: '#2d6a4f', c2: '#9c6644', code: 'AL-BB-06', desc: '跟這家店一樣老的萬年青。',
          acts: [
            { t: '澆水', m: 5, skill: { garden: 1 }, fx: { mood: 2 }, msg: ['萬年青喝飽了水。', '葉子上的灰塵也順便擦乾淨了。'] },
            { t: '擦亮葉子', m: 10, skill: { garden: 1 }, fx: { mood: 3 }, msg: ['每片葉子都亮了起來。', '阿德師說它今天特別帥。'] }
          ] },
        { id: 'photos', n: '髮型老照片', k: 'painting', x: 360, y: 50, c: '#495057', c2: '#e9ecef', code: 'AL-BB-07', desc: '幾十年來的流行髮型，有些現在又流行回來了。',
          acts: [
            { t: '研究復古髮型', m: 15, skill: { style: 2 }, msg: ['原來油頭在三十年前就很紅了。', '你記下了兩款想試試的髮型。'] },
            { t: '猜照片是哪一年', m: 10, fx: { mood: 4 }, skill: { read: 1 }, msg: ['你猜對了一張，阿德師給你比讚。', '其中一張是阿德師年輕時的自己。'] }
          ] }
      ]
    },
    {
      id: 'nail', n: '美甲工作室', en: 'NAIL ATELIER', sub: '挑甲型、顏色、圖案，也能接單',
      desc: '小小工作室燈光很柔，牆上排滿亮晶晶的指甲油。', open: [11, 21], w: 600,
      theme: { wall: '#ffe5ec', wall2: '#ffc2d1', floor: 'wood', fc: '#e8c4b8', trim: '#fb6f92', light: 'warm', deco: 'stripe' },
      sign: 'NAIL ART',
      npc: [{ n: '小珊・美甲師', x: 150, lines: ['手放輕鬆，交給我。', '今天的流行色是霧藍和奶茶色。', '想學的話，先從畫小點點開始。'] }],
      objs: [
        { id: 'wall', n: '指甲油牆', k: 'shelf', x: 20, c: '#ffb3c6', c2: '#ff006e', code: 'AL-NL-01', desc: '上百瓶指甲油按色系排列。',
          acts: [
            { t: '買一瓶霧面指甲油', m: 10, cost: 120, give: { 'al.polish': 1 }, msg: ['選了一瓶霧藍色，像下過雨的天空。', '小珊多送你一小瓶亮油。'] },
            { t: '按色系重新排列', m: 20, skill: { art: 1 }, fx: { mood: 3 }, game: { id: 'sort', bins: ['暖色系', '冷色系', '大地色'], n: 8, items: [['櫻花粉', 0], ['珊瑚橘', 0], ['酒紅', 0], ['霧藍', 1], ['薄荷綠', 1], ['薰衣草紫', 1], ['奶茶色', 2], ['焦糖棕', 2], ['可可', 2], ['蜜桃', 0], ['湖水藍', 1]] }, msg: ['整面牆變成一道漸層彩虹。', '小珊說這樣客人選色快多了。'] }
          ] },
        { id: 'desk', n: '美甲桌', k: 'desk', x: 110, c: '#fff0f3', c2: '#ff8fab', code: 'AL-NL-02', desc: '小檯燈、手枕和一排細筆刷。',
          acts: [
            { t: '幫自己做指甲', m: 60, cost: 250, fx: { mood: 12 }, skill: { style: 1, craft: 1 }, game: { id: 'craft', name: '我的指甲', order: false, steps: [['甲型', ['圓形', '方圓', '杏仁形', '方形']], ['底色', ['櫻花粉', '奶茶色', '霧藍', '薄荷綠', '酒紅']], ['圖案', ['素色', '法式', '漸層', '格紋', '小花']], ['裝飾', ['不加', '細亮片', '小珍珠', '小星星']]] }, msg: ['十根指甲閃閃發亮，一直忍不住看。', '杏仁形配霧藍，有種安靜的氣質。'] },
            { t: '接客人訂單（打工）', m: 90, earn: 380, daily: 2, need: { skill: { craft: 2 }, st: { energy: 15 } }, fx: { energy: -10 }, skill: { craft: 2, biz: 1 }, game: { id: 'craft', name: '客人的指甲', order: true, steps: [['甲型', ['圓形', '方圓', '杏仁形', '方形']], ['底色', ['櫻花粉', '奶茶色', '霧藍', '薄荷綠', '酒紅']], ['圖案', ['素色', '法式', '漸層', '格紋', '小花']], ['裝飾', ['不加', '細亮片', '小珍珠', '小星星']]] }, msg: ['客人看著指甲說：「跟我想的一模一樣！」', '小珊在旁邊偷偷給你比了一個讚。'] }
          ] },
        { id: 'chair', n: '客人座椅', k: 'chair', x: 200, c: '#ffafcc', c2: '#cdb4db', code: 'AL-NL-03', desc: '軟墊椅子，坐上去會陷下去一點。',
          acts: [
            { t: '請小珊做基礎保養', m: 40, cost: 200, fx: { mood: 8, hygiene: 8 }, msg: ['修剪甘皮、推指緣，手變得好乾淨。', '最後塗了一層護甲油。'] },
            { t: '用自己的指甲油塗', m: 30, need: { item: { 'al.polish': 1 } }, take: { 'al.polish': 1 }, fx: { mood: 9 }, skill: { craft: 1 }, msg: ['你自己塗得有點歪，但很有成就感。', '霧面質感比想像中高級。'] }
          ] },
        { id: 'uvdesk', n: '光療燈桌', k: 'desk', x: 245, c: '#e0aaff', c2: '#7b2cbf', code: 'AL-NL-04', desc: '紫色小燈一照，凝膠就硬了。', states: ['關著', '照燈中'],
          acts: [
            { t: '打開光療燈', m: 2, set: 'toggle', msg: ['小燈發出淡淡的紫光。', '「嗡」的一聲，燈亮了又關了。'] },
            { t: '練習畫小花', m: 30, need: { state: 1 }, skill: { art: 1, craft: 1 }, fx: { mood: 5 }, game: { id: 'timing', label: '點花瓣', verb: '點', rounds: 4, zone: 0.12, speed: 0.9 }, msg: ['五片花瓣，終於畫得一樣大了。', '練習板上開滿了小雛菊。'] }
          ] },
        { id: 'sofa', n: '等候沙發', k: 'sofa', x: 350, c: '#ffc8dd', c2: '#bde0fe', code: 'AL-NL-05', desc: '旁邊放著美甲作品集。',
          acts: [
            { t: '翻作品集找靈感', m: 15, skill: { style: 1 }, fx: { mood: 4 }, msg: ['看到一款「夜市燈籠」主題的指甲，好可愛。', '你拍下了三張想做的款式。'] },
            { t: '等指甲乾', m: 20, fx: { energy: 5, mood: 3 }, msg: ['不能碰手機，只好看窗外。', '手指張開晾著，像在曬太陽。'] }
          ] },
        { id: 'mirror', n: '化妝鏡', k: 'mirror', x: 470, c: '#f8edeb', c2: '#ffd6a5', code: 'AL-NL-06', desc: '鏡框一圈小燈泡。',
          acts: [
            { t: '拍美甲照', m: 10, skill: { photo: 1 }, fx: { mood: 5 }, msg: ['手比愛心，指甲剛好入鏡。', '光線好到不用修圖。'] },
            { t: '整理儀容', m: 10, fx: { hygiene: 5, mood: 2 }, msg: ['補了一下護唇膏。', '頭髮順一順，精神多了。'] }
          ] },
        { id: 'plant', n: '尤加利乾燥花', k: 'plant', x: 540, c: '#84a98c', c2: '#cad2c5', code: 'AL-NL-07', desc: '插在陶瓶裡，帶點淡淡香氣。',
          acts: [
            { t: '換一束新的', m: 10, cost: 60, skill: { garden: 1 }, fx: { mood: 4 }, msg: ['換上新的尤加利，香氣更清爽了。', '小珊說你很會搭配。'] },
            { t: '聞聞香氣', m: 3, fx: { mood: 3 }, msg: ['一股涼涼的森林味。', '指甲油的味道被蓋過去了。'] }
          ] },
        { id: 'display', n: '作品展示架', k: 'wshelf', x: 370, y: 60, c: '#ffffff', c2: '#ff8fab', code: 'AL-NL-08', desc: '假指甲片上的作品，一片片釘在牆上。',
          acts: [
            { t: '投稿自己的作品', m: 15, need: { skill: { craft: 3 } }, flag: { al_nail_show: 1 }, fx: { mood: 10 }, msg: ['你的作品被釘在最中間。', '小珊在旁邊寫上你的名字。'] },
            { t: '欣賞展示作品', m: 10, fx: { mood: 4 }, skill: { art: 1 }, msg: ['有一片畫著整條燈籠街，細到不可思議。', '你在心裡默默給每一片打分數。'] }
          ] }
      ]
    },
    {
      id: 'books', n: '舊書店', en: 'SECONDHAND BOOKS', sub: '泛黃書頁和店長的小考題',
      desc: '書堆到天花板，紙張的味道混著雨天的濕氣。', open: [10, 22], w: 640,
      theme: { wall: '#ede0d4', wall2: '#7f5539', floor: 'wood', fc: '#9c6644', trim: '#582f0e', light: 'dim', deco: 'wood' },
      npc: [{ n: '書蟲姐・店長', x: 310, lines: ['找書嗎？說書名，我十秒內告訴你在哪。', '舊書比新書多一個故事：上一個讀者的。', '答對我的題目，我就打折。'] }],
      objs: [
        { id: 'novels', n: '小說書櫃', k: 'bookcase', x: 20, c: '#6f4518', c2: '#bc6c25', code: 'AL-BO-01', desc: '武俠、推理、愛情小說，一本三十起。',
          acts: [
            { t: '買一本舊小說', m: 15, cost: 60, give: { 'al.oldbook': 1 }, msg: ['扉頁寫著「送給阿明，生日快樂」。', '書頁裡夾著一片銀杏葉。'] },
            { t: '站著讀一章', m: 40, skill: { read: 2 }, fx: { mood: 5 }, msg: ['讀到主角終於回到故鄉，眼眶熱熱的。', '一章讀完，又忍不住翻下一章。'] }
          ] },
        { id: 'local', n: '地方誌書櫃', k: 'bookcase', x: 100, c: '#5e3c1b', c2: '#dda15e', code: 'AL-BO-02', desc: '新霓市各區的老地圖、舊報紙和小冊子。',
          acts: [
            { t: '尋找《燈籠街小誌》', m: 40, cost: 150, need: { flag: 'al_tea3', noflag: 'al_book' }, give: { 'al.lanternbook': 1 }, flag: { al_book: 1 }, skill: { read: 1 }, msg: ['在最底層，一本手縫線裝的小冊子露出一角。書蟲姐吹掉上面的灰：「這本放了二十年，終於等到人了。」'] },
            { t: '翻舊城市地圖', m: 30, skill: { read: 2 }, fx: { mood: 4 }, msg: ['舊地圖上，舊巷被畫成一條發光的線。', '原來綠帶以前是一片稻田。'] }
          ] },
        { id: 'misc', n: '雜書櫃', k: 'bookcase', x: 180, c: '#7f4f24', c2: '#a68a64', code: 'AL-BO-03', desc: '食譜、園藝、手工藝書，什麼都有。',
          acts: [
            { t: '讀一本老食譜', m: 30, skill: { cook: 2 }, msg: ['學到一道古早味菜脯蛋。', '書上有前主人的筆記：「鹽少一點」。'] },
            { t: '讀一本手工書', m: 30, skill: { craft: 2 }, msg: ['學會了一種新的編織手法。', '裡面教怎麼做紙燈籠。'] }
          ] },
        { id: 'desk', n: '店長櫃台', k: 'desk', x: 280, c: '#6f4518', c2: '#2b2d42', code: 'AL-BO-04', desc: '櫃台堆滿待整理的書，中間只留一小塊空位。',
          acts: [
            { t: '挑戰店長小考', m: 20, skill: { read: 2 }, give: { ticket: 1 }, daily: 1, game: { id: 'quiz', pick: 4, qs: [
              ['「床前明月光」出自哪位詩人？', ['杜甫', '李白', '王維'], 1],
              ['《西遊記》裡，唐三藏的大徒弟是？', ['豬八戒', '沙悟淨', '孫悟空'], 2],
              ['「三顧茅廬」是哪部小說裡的故事？', ['三國演義', '水滸傳', '紅樓夢'], 0],
              ['成語「畫蛇添足」的意思是？', ['做事細心周到', '多此一舉', '畫技高超'], 1],
              ['《論語》主要記錄誰的言行？', ['孔子與弟子', '孟子', '老子'], 0],
              ['《紅樓夢》的男主角是？', ['宋江', '賈寶玉', '諸葛亮'], 1],
              ['「一寸光陰一寸金」是在提醒我們？', ['黃金很貴', '珍惜時間', '多曬太陽'], 1]
            ] }, msg: ['書蟲姐把一張招待券夾進你買的書裡。', '「不錯嘛，常來。」'] },
            { t: '賣回舊書', m: 10, need: { item: { 'al.oldbook': 1 } }, take: { 'al.oldbook': 1 }, earn: 40, daily: 2, skill: { biz: 1 }, msg: ['書蟲姐翻了翻：「保存得不錯，給你四十。」', '這本書要去找下一個讀者了。'] }
          ] },
        { id: 'chair', n: '老藤椅', k: 'chair', x: 370, c: '#b08968', c2: '#7f5539', code: 'AL-BO-05', desc: '店裡唯一的椅子，誰先坐誰贏。',
          acts: [
            { t: '坐著讀完一本', m: 90, need: { item: { 'al.oldbook': 1 } }, skill: { read: 3 }, fx: { mood: 8, energy: -4 }, msg: ['抬起頭時，外面已經黑了。', '讀完最後一頁，你靜靜坐了好一會兒。'] },
            { t: '打個盹', m: 20, fx: { energy: 8 }, ex: 'sleepy', msg: ['被書香包圍著睡著了。', '書蟲姐沒有叫醒你。'] }
          ] },
        { id: 'ladder', n: '小踏梯', k: 'stool', x: 410, c: '#9c6644', c2: '#ede0d4', code: 'AL-BO-06', desc: '爬上去才拿得到最上層的書。',
          acts: [
            { t: '幫忙整理上層書', m: 40, skill: { work: 1, read: 1 }, fx: { energy: -5 }, game: { id: 'sort', bins: ['小說', '歷史地理', '生活實用'], n: 10, items: [['推理小說', 0], ['武俠小說', 0], ['城市老地圖', 1], ['港口百年史', 1], ['家常菜食譜', 2], ['園藝入門', 2], ['愛情小說', 0], ['老街誌', 1], ['手作編織', 2], ['科幻小說', 0], ['寵物照顧', 2]] }, msg: ['上層的書終於分類好了。', '書蟲姐說你比她請的工讀生還認真。'] },
            { t: '撢灰塵', m: 15, skill: { work: 1 }, fx: { hygiene: -4 }, msg: ['灰塵飛起來，在光線裡跳舞。', '撢完打了三個噴嚏。'] }
          ] },
        { id: 'table', n: '閱讀長桌', k: 'table', x: 460, w: 90, c: '#7f5539', c2: '#e6ccb2', code: 'AL-BO-07', desc: '一盞綠罩檯燈，幾個人安靜地看書。',
          acts: [
            { t: '安靜自習', m: 90, skill: { read: 3 }, fx: { energy: -8 }, msg: ['翻書聲和雨聲，是最好的背景音。', '筆記寫滿了兩頁。'] },
            { t: '寫讀書筆記', m: 30, skill: { read: 1, art: 1 }, fx: { mood: 4 }, msg: ['你畫了一張書中場景的小插圖。', '抄下一句喜歡的話。'] }
          ] },
        { id: 'window', n: '雨痕窗', k: 'window', x: 200, y: 36, c: '#b7c4cf', c2: '#582f0e', code: 'AL-BO-08', desc: '窗外是潮濕的巷子和霓虹倒影。',
          acts: [
            { t: '看雨發呆', m: 15, fx: { mood: 5 }, msg: ['雨水沿著玻璃畫出一條條小河。', '霓虹倒影在水窪裡晃動。'] },
            { t: '在窗邊拍書', m: 10, skill: { photo: 1 }, fx: { mood: 3 }, msg: ['書和雨，拍起來特別有氣氛。', '這張照片可以當桌布。'] }
          ] }
      ]
    },
    {
      id: 'records', n: '復古唱片店', en: 'RETRO RECORDS', sub: '試聽黑膠、挖寶老唱片',
      desc: '唱針落下的那一刻，整間店都安靜了。', open: [13, 23], w: 600,
      theme: { wall: '#2b2d42', wall2: '#8d99ae', floor: 'wood', fc: '#5c4033', trim: '#ef233c', light: 'dim', deco: 'panel' },
      sign: 'RECORDS',
      npc: [{ n: '老諾・店主', x: 320, lines: ['黑膠的聲音是圓的，你聽得出來嗎？', '特價箱每天都會補，挖到寶是你的運氣。', '有人在找一張叫《巷口燈火》的老唱片……好像是茶館那位？'] }],
      objs: [
        { id: 'case', n: '珍藏黑膠櫃', k: 'case', x: 20, c: '#3d405b', c2: '#f2cc8f', code: 'AL-RC-01', desc: '鎖在玻璃後面的絕版唱片。',
          acts: [
            { t: '買一張城市流行黑膠', m: 15, cost: 280, give: { 'al.record': 1 }, fx: { mood: 6 }, msg: ['封面是霓虹燈下的雨夜，好美。', '老諾幫你套上了新的內袋。'] },
            { t: '聽老諾介紹唱片', m: 20, skill: { music: 1 }, fx: { mood: 4 }, msg: ['原來這張是當年一個地下樂團唯一的專輯。', '老諾講到興奮處，手比得比唱片還大。'] }
          ] },
        { id: 'shelf', n: '唱片架', k: 'shelf', x: 105, c: '#8d99ae', c2: '#edf2f4', code: 'AL-RC-02', desc: '按年代分類的唱片。',
          acts: [
            { t: '幫忙按年代歸位', m: 30, skill: { music: 1, work: 1 }, game: { id: 'memory', pairs: 6 }, msg: ['唱片按年代排好，一眼就找得到。', '老諾說：「你記性真好。」'] },
            { t: '賣掉手上的黑膠', m: 10, need: { item: { 'al.record': 1 } }, take: { 'al.record': 1 }, earn: 200, daily: 1, skill: { biz: 1 }, msg: ['老諾檢查了一下溝紋：「保存得好，收了。」', '希望它能遇到下一個愛它的人。'] }
          ] },
        { id: 'bargain', n: '特價木箱', k: 'crate', x: 195, w: 50, c: '#9c6644', c2: '#ffd166', code: 'AL-RC-03', desc: '一張五十元，什麼都可能挖到。',
          acts: [
            { t: '挖特價唱片', m: 20, cost: 50, fx: { mood: 6 }, skill: { music: 1 }, msg: ['挖到一張封面很醜但很好聽的唱片。', '一張早期電子音樂，封套上有人簽名。'] },
            { t: '尋找《巷口燈火》', m: 40, cost: 120, need: { flag: 'al_tea2', noflag: 'al_found_song' }, give: { 'al.oldsong': 1 }, flag: { al_found_song: 1 }, msg: ['翻到箱底，一張封面畫著燈籠的唱片——《巷口燈火》。老諾愣了一下：「我還以為這張早就沒了。」'] }
          ] },
        { id: 'booth', n: '試聽間', k: 'booth', x: 265, c: '#ef233c', c2: '#2b2d42', code: 'AL-RC-04', desc: '隔音小房間，戴上耳機就像到了另一個世界。',
          acts: [
            { t: '試聽一張黑膠', m: 30, cost: 30, fx: { mood: 10 }, skill: { music: 1 }, msg: ['薩克斯風一響，整個人都融化了。', '有一段吉他獨奏讓你起雞皮疙瘩。'] },
            { t: '跟著節拍打拍子', m: 20, skill: { music: 2 }, fx: { mood: 6 }, game: { id: 'simon', pads: ['大鼓', '小鼓', '鈸', '拍手'], rounds: 5 }, msg: ['你完全跟上了鼓手的節奏。', '老諾在外面跟著點頭。'] }
          ] },
        { id: 'speaker', n: '老音箱', k: 'speaker', x: 345, w: 40, h: 76, c: '#5c4033', c2: '#2b2d42', code: 'AL-RC-05', desc: '木頭音箱，低音渾厚。',
          acts: [
            { t: '跟著音樂跳一段', m: 20, need: { st: { energy: 10 } }, fx: { mood: 10, energy: -6 }, skill: { dance: 2 }, game: { id: 'rhythm', title: '舊巷搖擺', bpm: 118, len: 25, lanes: 4 }, msg: ['老諾也忍不住跟著扭起來。', '一首歌跳完，汗流浹背但很開心。'] },
            { t: '調音箱位置', m: 15, skill: { music: 1 }, msg: ['移了十公分，聲音立刻變清楚。', '老諾說你的耳朵很靈。'] }
          ] },
        { id: 'sofa', n: '破皮沙發', k: 'sofa', x: 410, c: '#6d597a', c2: '#b56576', code: 'AL-RC-06', desc: '皮都裂了，坐起來卻舒服得要命。',
          acts: [
            { t: '躺著聽整張專輯', m: 50, fx: { mood: 12, energy: 8 }, skill: { music: 1 }, msg: ['A 面聽完翻 B 面，時間不見了。', '最後一首歌結束，你才發現自己睡著過。'] },
            { t: '和老諾聊音樂', m: 20, fx: { mood: 6 }, msg: ['老諾說，好的音樂會記得聽它的人。', '你們爭論了半天哪個年代最好。'] }
          ] },
        { id: 'neon', n: '霓虹招牌', k: 'neon', x: 240, y: 22, txt: 'SPIN IT', c: '#ff4d6d', c2: '#2b2d42', code: 'AL-RC-07', desc: '閃爍的粉紅霓虹，偶爾會少一個字母。', states: ['熄著', '亮著'],
          acts: [
            { t: '打開霓虹燈', m: 2, set: 'toggle', fx: { mood: 2 }, msg: ['粉紅色的光灑滿了整間店。', '「SPIN IT」閃了兩下，乖乖亮著。'] },
            { t: '在霓虹下自拍', m: 5, need: { state: 1 }, skill: { photo: 1 }, fx: { mood: 4 }, msg: ['粉紅色的光讓照片像電影劇照。', '老諾也擠進來比了個耶。'] }
          ] },
        { id: 'poster', n: '演出海報', k: 'poster', x: 540, y: 46, c: '#ffd166', c2: '#073b4c', code: 'AL-RC-08', desc: '巷口地下室的小型演出，每週五。',
          acts: [
            { t: '撕一張入場券', m: 5, cost: 150, fx: { mood: 8 }, skill: { music: 1 }, msg: ['週五晚上的演出，聽說是很厲害的爵士三重奏。', '海報上的樂手你好像在夜市看過。'] },
            { t: '研究樂團名單', m: 10, skill: { music: 1 }, msg: ['你記下了三個想聽的樂團。', '其中一團叫「燈籠街回聲」。'] }
          ] }
      ]
    },
    {
      id: 'dolls', n: '手作與玩偶店', en: 'HANDMADE & DOLLS', sub: '串手鍊、做玩偶小衣服',
      desc: '架上坐滿手縫玩偶，桌上一盒盒珠子閃著光。', open: [11, 21], w: 600,
      theme: { wall: '#fff1e6', wall2: '#cdb4db', floor: 'wood', fc: '#d5bdaf', trim: '#b5838d', light: 'warm', deco: 'stripe' },
      npc: [{ n: '針針・店主', x: 150, lines: ['每一隻玩偶都有名字，你要不要幫這隻取？', '珠子不要急，一顆一顆來。', '做壞也沒關係，做壞的最可愛。'] }],
      objs: [
        { id: 'wall', n: '玩偶牆', k: 'shelf', x: 20, c: '#e5989b', c2: '#ffcdb2', code: 'AL-DL-01', desc: '兔子、熊、貓，每隻都是手縫的。',
          acts: [
            { t: '幫玩偶取名字', m: 10, fx: { mood: 6 }, flag: { al_doll_name: 1 }, msg: ['你幫一隻歪嘴熊取名叫「麻辣燙」。', '針針把名字寫在小吊牌上。'] },
            { t: '買一隻小兔玩偶', m: 10, cost: 220, give: { 'al.catplush': 1 }, fx: { mood: 8 }, msg: ['小兔的耳朵一長一短，越看越可愛。', '針針用紙袋裝好，還綁了蝴蝶結。'] }
          ] },
        { id: 'beads', n: '串珠桌', k: 'table', x: 110, w: 80, c: '#ffd6a5', c2: '#9bf6ff', code: 'AL-DL-02', desc: '一格格小盒子，裝著玻璃珠、木珠和小鈴鐺。',
          acts: [
            { t: '串一條手鍊', m: 40, cost: 90, give: { 'al.bracelet': 1 }, skill: { craft: 2 }, game: { id: 'craft', name: '串珠手鍊', order: false, steps: [['線材', ['彈力線', '蠟繩', '細鍊']], ['主珠', ['玻璃珠', '木珠', '琉璃珠', '珍珠']], ['配色', ['海洋藍', '櫻花粉', '森林綠', '夕陽橘']], ['吊飾', ['小鈴鐺', '小燈籠', '小星星', '不加']]] }, msg: ['手鍊在燈下閃閃發亮。', '針針說：「這條可以放到店裡賣了。」'] },
            { t: '幫忙串訂單手鍊（打工）', m: 90, earn: 240, daily: 1, need: { skill: { craft: 2 } }, fx: { energy: -8 }, skill: { craft: 2, work: 1 }, game: { id: 'craft', name: '訂單手鍊', order: true, steps: [['線材', ['彈力線', '蠟繩', '細鍊']], ['主珠', ['玻璃珠', '木珠', '琉璃珠', '珍珠']], ['配色', ['海洋藍', '櫻花粉', '森林綠', '夕陽橘']], ['吊飾', ['小鈴鐺', '小燈籠', '小星星', '不加']]] }, msg: ['串完五條訂單，每條都照客人的要求。', '針針把工錢放在小信封裡給你。'] }
          ] },
        { id: 'chair', n: '手作小椅', k: 'chair', x: 200, c: '#b5838d', c2: '#ffcdb2', code: 'AL-DL-03', desc: '椅背上掛著一個針插。',
          acts: [
            { t: '糊一個小紙燈籠', m: 40, cost: 40, give: { 'al.lantern': 1 }, skill: { craft: 2 }, game: { id: 'timing', label: '糊紙', verb: '壓', rounds: 3, zone: 0.16, speed: 0.9 }, msg: ['紅紙糊在竹骨上，像一顆小太陽。', '針針幫你在燈籠上寫了一個「福」。'] },
            { t: '休息喝杯茶', m: 15, fx: { energy: 5, mood: 3 }, msg: ['針針泡了一杯菊花茶。', '手作累了就要停一下。'] }
          ] },
        { id: 'rack', n: '玩偶小衣架', k: 'rack', x: 240, c: '#cdb4db', c2: '#ffafcc', code: 'AL-DL-04', desc: '迷你的毛衣、斗篷和吊帶褲。',
          acts: [
            { t: '縫一件玩偶小外套', m: 50, cost: 80, give: { 'al.dollcoat': 1 }, skill: { craft: 2, style: 1 }, game: { id: 'craft', name: '玩偶小外套', order: false, steps: [['布料', ['燈芯絨', '毛氈', '格子棉布']], ['顏色', ['芥末黃', '酒紅', '湖水綠', '奶油白']], ['釦子', ['木釦', '貝殼釦', '小熊釦']]] }, msg: ['小外套剛好給兔子穿上。', '袖子縫得有點長，像在撒嬌。'] },
            { t: '幫玩偶換衣服', m: 10, fx: { mood: 5 }, skill: { style: 1 }, msg: ['熊穿上斗篷，變成了冒險家。', '你幫三隻貓換上一樣的毛衣。'] }
          ] },
        { id: 'case', n: '作品寄賣櫃', k: 'case', x: 330, c: '#e5989b', c2: '#ffffff', code: 'AL-DL-05', desc: '街坊們的手作寄賣在這裡。',
          acts: [
            { t: '寄賣手鍊', m: 10, need: { item: { 'al.bracelet': 1 } }, take: { 'al.bracelet': 1 }, earn: 160, daily: 2, skill: { biz: 1 }, msg: ['手鍊被一個高中生買走了。', '針針說有人問還有沒有同款。'] },
            { t: '寄賣小紙燈籠', m: 10, need: { item: { 'al.lantern': 1 } }, take: { 'al.lantern': 1 }, earn: 120, daily: 2, skill: { biz: 1 }, msg: ['觀光客說要帶回家掛在窗邊。', '燈籠一掛上去，馬上就賣掉了。'] }
          ] },
        { id: 'claw', n: '鈕扣扭扭機', k: 'claw', x: 420, c: '#ffafcc', c2: '#a2d2ff', code: 'AL-DL-06', desc: '把迷你爪子改裝成撈鈕扣機，撈到的可以換小禮物。',
          acts: [
            { t: '撈一次鈕扣', m: 10, cost: 30, fx: { mood: 6 }, give: { snack: 1 }, daily: 2, game: { id: 'claw', prizes: ['小熊釦', '貝殼釦', '木頭釦', '星星釦', '愛心釦'], tries: 3 }, msg: ['撈到一顆小熊釦，換了一包手工餅乾。', '爪子抖了一下，剛好夾住。'] },
            { t: '鈕扣配對遊戲', m: 15, fx: { mood: 4 }, skill: { craft: 1 }, game: { id: 'memory', pairs: 6 }, msg: ['把成對的鈕扣都找出來了。', '針針說你眼力很好。'] }
          ] },
        { id: 'plant', n: '毛線球盆栽', k: 'plant', x: 500, c: '#90be6d', c2: '#f9c74f', code: 'AL-DL-07', desc: '花盆裡插的不是植物，是毛線織的仙人掌。',
          acts: [
            { t: '幫毛線仙人掌換造型', m: 15, skill: { craft: 1 }, fx: { mood: 4 }, msg: ['你加了一朵毛線小花在頂端。', '仙人掌看起來更開心了。'] },
            { t: '學織一根小刺', m: 20, skill: { craft: 1 }, msg: ['小刺織得歪歪的，針針說這樣才有個性。', '學會了一個新的針法。'] }
          ] },
        { id: 'display', n: '燈籠吊飾牆架', k: 'wshelf', x: 400, y: 56, c: '#d62828', c2: '#fcbf49', code: 'AL-DL-08', desc: '一排迷你紙燈籠掛在牆架下。',
          acts: [
            { t: '把燈籠掛上牆架', m: 5, need: { item: { 'al.lantern': 1 } }, take: { 'al.lantern': 1 }, flag: { al_lantern_hung: 1 }, fx: { mood: 10 }, msg: ['你的燈籠和其他燈籠排在一起，亮成一條小街。', '針針說：「這樣舊巷又多一盞燈了。」'] },
            { t: '數燈籠的花紋', m: 10, fx: { mood: 3 }, skill: { art: 1 }, msg: ['每一盞的花紋都不一樣。', '有一盞畫著老茶館的木窗。'] }
          ] }
      ]
    }
  ]
});
