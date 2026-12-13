// 新霓市・綠帶住宅區（green）場所資料包：安靜的住宅綠帶、人造太陽、公園、寵物、園藝
// 格式：docs/neon-city/entry-venues.md
(window.NEON_PACKS = window.NEON_PACKS || []).push({
  did: 'green',
  items: {
    'gr.seed_sun': { n: '向日葵種子' },
    'gr.seed_herb': { n: '羅勒種子' },
    'gr.sunflower': { n: '自己種的向日葵' },
    'gr.basil': { n: '新鮮羅勒' },
    'gr.tomato': { n: '一盒溫室小番茄', eat: { hunger: 8, mood: 5 } },
    'gr.honey': { n: '龍眼蜂蜜' },
    'gr.lemon': { n: '溫室檸檬' },
    'gr.pot': { n: '陶土花盆' },
    'gr.flower': { n: '當季鮮切花' },
    'gr.bouquet': { n: '手綁花束' },
    'gr.bookmark': { n: '押花書籤' },
    'gr.catfood': { n: '鮪魚貓罐罐（給麻糬）' },
    'gr.cattoy': { n: '羽毛逗貓棒（給麻糬）' },
    'gr.catbed': { n: '毛毯貓窩（給麻糬）' },
    'gr.treat': { n: '狗狗潔牙骨' },
    'gr.latte': { n: '森林拿鐵', eat: { hunger: 5, mood: 9, energy: 8 } },
    'gr.scone': { n: '蜂蜜司康', eat: { hunger: 14, mood: 7 } },
    'gr.cookie': { n: '手作燕麥餅乾', eat: { hunger: 10, mood: 8 } },
    'gr.pesto': { n: '自製青醬義大利麵', eat: { hunger: 30, mood: 10 } },
    'gr.lemonade': { n: '蜂蜜檸檬水', eat: { mood: 6, energy: 6 } }
  },
  venues: [
    {
      id: 'park', n: '綠帶公園', en: 'GREENBELT PARK', sub: '散步、曬人造太陽、野餐',
      desc: '人造太陽把草地曬得暖洋洋，噴水池邊有小孩在追泡泡。', open: [6, 22], w: 1000,
      theme: { floor: 'grass', fc: '#7cb342', trim: '#5d4037', light: 'warm', outdoor: true },
      npc: [
        { n: '林奶奶・晨間太極班', x: 200, lines: ['早啊，一起來動一動？', '人造太陽是人做的，但曬起來還是暖的。', '最近公告欄有張尋貓啟事，你有看到嗎？'] },
        { n: '小禾・國小生', x: 560, lines: ['我可以盪到跟樹一樣高！', '你看你看，那邊有松鼠！'] }
      ],
      objs: [
        { id: 'tree1', n: '入口老楓樹', k: 'tree', x: 10, c: '#558b2f', c2: '#6d4c41', code: 'GR-PK-01', desc: '公園最老的樹，樹蔭下總是很涼。',
          acts: [
            { t: '在樹下做伸展', m: 20, fx: { energy: 6, mood: 5 }, skill: { sport: 1 }, msg: ['伸個懶腰，骨頭喀喀響。', '林奶奶在旁邊示範，你跟著做。'] },
            { t: '撿漂亮的葉子', m: 15, fx: { mood: 4 }, skill: { art: 1 }, msg: ['撿到一片形狀像星星的葉子。', '夾在手機殼裡當書籤。'] }
          ] },
        { id: 'board', n: '社區公告欄', k: 'board', x: 90, c: '#8d6e63', c2: '#fff8e1', code: 'GR-PK-02', desc: '活動海報、二手物品交換，還有一張手寫的尋貓啟事。',
          acts: [
            { t: '細看尋貓啟事', m: 10, need: { noflag: 'gr_cat1' }, flag: { gr_cat1: 1 }, fx: { mood: 2 }, msg: ['「尋找橘貓金柑，戴藍色項圈，很愛吃鮪魚。」下面畫了一隻胖胖的貓，筆跡是小孩子的。你把電話抄了下來。'] },
            { t: '看社區活動海報', m: 10, skill: { read: 1 }, fx: { mood: 3 }, msg: ['週末有社區料理教室，主題是青醬。', '活動中心在招募說故事志工。'] }
          ] },
        { id: 'bench', n: '綠色長椅', k: 'bench', x: 170, c: '#2e7d32', c2: '#795548', code: 'GR-PK-03', desc: '椅背上刻著「謝謝陪伴，2041」。',
          acts: [
            { t: '坐著曬太陽', m: 30, fx: { mood: 8, energy: 6 }, ex: 'smile', msg: ['人造太陽的光暖暖的，曬得人好想睡。', '一隻麻雀停在椅子另一頭。'] },
            { t: '吃一盒小番茄', m: 10, need: { item: { 'gr.tomato': 1 } }, take: { 'gr.tomato': 1 }, fx: { hunger: 8, mood: 6 }, ex: 'x22a', msg: ['酸酸甜甜，一顆一顆停不下來。', '溫室番茄果然比較甜。'] }
          ] },
        { id: 'fountain', n: '噴水池', k: 'fountain', x: 270, c: '#4fc3f7', c2: '#b0bec5', code: 'GR-PK-04', desc: '整點會噴出水舞，池底有人丟的硬幣。',
          acts: [
            { t: '丟硬幣許願', m: 5, cost: 10, fx: { mood: 6 }, flag: { gr_wish: 1 }, msg: ['硬幣「咚」地沉下去，你許了一個秘密的願。', '水花剛好在這時噴起來，好像在回答你。'] },
            { t: '看整點水舞', m: 20, fx: { mood: 7 }, skill: { photo: 1 }, msg: ['水柱跟著音樂跳舞，彩虹一閃而過。', '你拍到一張水花在空中凝住的照片。'] }
          ] },
        { id: 'flowers', n: '季節花圃', k: 'flowers', x: 400, w: 100, c: '#ec407a', c2: '#66bb6a', code: 'GR-PK-05', desc: '這季種的是三色堇和金盞花。',
          acts: [
            { t: '幫忙拔雜草', m: 30, skill: { garden: 2 }, fx: { energy: -5, mood: 5 }, msg: ['拔了一小袋雜草，花圃清爽多了。', '園丁伯伯送你一包種子。'] },
            { t: '拍花朵特寫', m: 15, skill: { photo: 1 }, fx: { mood: 4 }, msg: ['一隻蜜蜂剛好停在三色堇上。', '光線透過花瓣，像彩色玻璃。'] }
          ] },
        { id: 'swing', n: '鞦韆', k: 'swing', x: 520, c: '#ff7043', c2: '#455a64', code: 'GR-PK-06', desc: '大人也可以盪，只要沒有小朋友在排隊。',
          acts: [
            { t: '盪鞦韆', m: 15, fx: { mood: 9 }, ex: 'laugh', game: { id: 'timing', label: '用力蹬', verb: '蹬', rounds: 3, zone: 0.2, speed: 0.8 }, msg: ['越盪越高，風把頭髮吹亂了。', '小禾在旁邊幫你數：「一、二、三——好高！」'] },
            { t: '幫小朋友推鞦韆', m: 15, fx: { mood: 6, energy: -3 }, msg: ['小禾笑得尖叫，叫你再推高一點。', '推了二十下，手有點痠但很開心。'] }
          ] },
        { id: 'slide', n: '溜滑梯', k: 'slide', x: 610, c: '#29b6f6', c2: '#ffca28', code: 'GR-PK-07', desc: '藍色的大象溜滑梯，象鼻就是滑道。',
          acts: [
            { t: '溜一次', m: 10, fx: { mood: 7 }, ex: 'happy', msg: ['滑下來的時候不小心笑出聲。', '褲子沾了一點沙，沒關係。'] },
            { t: '陪小朋友玩鬼抓人', m: 30, need: { st: { energy: 15 } }, fx: { mood: 10, energy: -10 }, skill: { sport: 1 }, msg: ['你當鬼當了三輪，最後大家一起躺在草地上。', '小禾說明天還要再玩。'] }
          ] },
        { id: 'picnic', n: '野餐木桌', k: 'table', x: 730, w: 90, c: '#a1887f', c2: '#ef5350', code: 'GR-PK-08', desc: '鋪著紅白格子桌巾，誰都可以來坐。',
          acts: [
            { t: '帶便當來野餐', m: 40, need: { item: { ingredient: 1 } }, take: { ingredient: 1 }, fx: { hunger: 25, mood: 12 }, ex: 'x22a', msg: ['自己做的飯糰在陽光下吃，特別好吃。', '一隻鴿子在旁邊等你掉飯粒。'] },
            { t: '在桌邊畫風景', m: 40, skill: { art: 2 }, fx: { mood: 6 }, msg: ['你畫下了噴水池和遠方的住宅樓。', '一位路過的阿姨說畫得真好。'] }
          ] },
        { id: 'oak', n: '大樟樹', k: 'tree', x: 870, w: 80, h: 170, c: '#33691e', c2: '#5d4037', code: 'GR-PK-09', desc: '樹幹很粗，樹上常有鳥和……偶爾有貓。',
          acts: [
            { t: '用罐罐引橘貓下樹', m: 30, need: { flag: 'gr_cat2', noflag: 'gr_cat3', item: { 'gr.catfood': 1 } }, take: { 'gr.catfood': 1 }, flag: { gr_cat3: 1 }, fx: { mood: 12 }, ex: 'happy', msg: ['罐罐一打開，樹上傳來「喵」一聲。一隻戴藍色項圈的胖橘貓慢慢爬下來，埋頭就吃——就是金柑！牠讓你抱起來了。'] },
            { t: '靠在樹下讀書', m: 40, skill: { read: 2 }, fx: { mood: 5 }, msg: ['樹蔭剛好遮住整本書。', '樹葉沙沙響，像在幫你翻頁。'] }
          ] }
      ]
    },
    {
      id: 'market', n: '溫室市集', en: 'GREENHOUSE MARKET', sub: '買食材、種子、蜂蜜和盆花',
      desc: '玻璃頂棚下的小市集，攤販都是附近的農友，蔬菜還帶著露水。', open: [8, 18], w: 700,
      theme: { wall: '#e8f5e9', wall2: '#a5d6a7', floor: 'tile', fc: '#d7ccc8', trim: '#388e3c', light: 'cool', deco: 'glass' },
      sign: 'FARM MARKET',
      npc: [{ n: '阿禾嬸・菜攤老闆', x: 60, lines: ['今天早上才採的，你摸摸看，還冰冰的。', '買三樣送一把蔥，不要客氣。', '要種菜就來找我，我教你。'] }],
      objs: [
        { id: 'veg', n: '蔬果推車', k: 'cart', x: 20, c: '#8bc34a', c2: '#795548', code: 'GR-MK-01', desc: '高麗菜、地瓜葉、玉米，堆得像小山。',
          acts: [
            { t: '買食材', m: 15, cost: 140, give: { ingredient: 2 }, msg: ['買了地瓜葉和一顆高麗菜，阿禾嬸送了一把蔥。', '玉米鬚還是綠的，好新鮮。'] },
            { t: '幫忙顧攤（打工）', m: 120, earn: 280, daily: 1, need: { st: { energy: 15 } }, fx: { energy: -10 }, skill: { biz: 2, work: 1 }, game: { id: 'cashier', customers: 3, goods: [['高麗菜', 45], ['地瓜葉', 25], ['玉米', 30], ['小番茄', 80], ['青蔥', 15], ['雞蛋一盒', 75]] }, msg: ['一個上午賣光了兩箱菜，阿禾嬸塞了一顆高麗菜給你。', '找錢一次都沒錯，阿禾嬸說你可以接班了。'] }
          ] },
        { id: 'tomato', n: '小番茄木箱', k: 'crate', x: 90, w: 50, c: '#e53935', c2: '#a1887f', code: 'GR-MK-02', desc: '紅的、黃的、橘的小番茄混在一起。',
          acts: [
            { t: '買一盒小番茄', m: 5, cost: 70, give: { 'gr.tomato': 1 }, msg: ['挑了一盒紅黃混色的。', '阿禾嬸說黃色的最甜。'] },
            { t: '試吃一顆', m: 3, fx: { mood: 2, hunger: 2 }, daily: 3, msg: ['一咬就爆汁，甜到不像番茄。', '試吃完就忍不住想買了。'] }
          ] },
        { id: 'seeds', n: '種子架', k: 'shelf', x: 160, c: '#6d4c41', c2: '#fff9c4', code: 'GR-MK-03', desc: '一包包紙袋種子，手寫標籤。',
          acts: [
            { t: '買向日葵種子', m: 5, cost: 50, give: { 'gr.seed_sun': 1 }, msg: ['紙袋上畫了一朵大大的向日葵。', '老闆說：「種在陽光最好的地方。」'] },
            { t: '買羅勒種子', m: 5, cost: 40, give: { 'gr.seed_herb': 1 }, msg: ['一小包種子，聞起來已經有香氣了。', '「長大後可以做青醬喔。」'] },
            { t: '整理種子分類', m: 20, skill: { garden: 1 }, game: { id: 'sort', bins: ['花卉', '蔬菜', '香草'], n: 9, items: [['向日葵', 0], ['波斯菊', 0], ['金盞花', 0], ['小白菜', 1], ['番茄', 1], ['小黃瓜', 1], ['羅勒', 2], ['薄荷', 2], ['迷迭香', 2], ['百日草', 0], ['空心菜', 1], ['香菜', 2]] }, msg: ['種子按種類排好，一目了然。', '老闆說你分得比他還清楚。'] }
          ] },
        { id: 'honey', n: '蜂蜜攤', k: 'counter', x: 240, c: '#ffb300', c2: '#fff8e1', code: 'GR-MK-04', desc: '一排玻璃罐，顏色從淡金到深琥珀。',
          acts: [
            { t: '買一罐龍眼蜂蜜', m: 5, cost: 180, give: { 'gr.honey': 1 }, msg: ['深琥珀色，香氣很濃。', '老闆說這罐是去年最好的一批。'] },
            { t: '試吃各種蜂蜜', m: 10, fx: { mood: 5, energy: 3 }, skill: { cook: 1 }, msg: ['龍眼蜜最香，百花蜜最清爽。', '試吃到第五種，舌頭已經分不出來了。'] }
          ] },
        { id: 'pots', n: '盆花區', k: 'flowers', x: 350, w: 80, h: 36, c: '#ab47bc', c2: '#8d6e63', code: 'GR-MK-05', desc: '多肉、香草盆栽和剛剪下的鮮切花。',
          acts: [
            { t: '買一把鮮切花', m: 5, cost: 120, give: { 'gr.flower': 1 }, msg: ['挑了一把桔梗，花瓣邊有淡紫色。', '老闆用報紙包好。'] },
            { t: '買一個陶土花盆', m: 5, cost: 90, give: { 'gr.pot': 1 }, msg: ['素燒的陶盆，摸起來粗粗的。', '剛好可以給家裡的龜背芋換盆。'] }
          ] },
        { id: 'parasol', n: '果汁攤陽傘', k: 'umbrella', x: 450, c: '#ffeb3b', c2: '#43a047', code: 'GR-MK-06', desc: '陽傘下賣現榨果汁。',
          acts: [
            { t: '喝一杯現榨柳橙汁', m: 10, cost: 60, fx: { mood: 6, energy: 5 }, msg: ['現榨的，果肉多到要用嚼的。', '酸甜剛好，精神都來了。'] },
            { t: '外帶一瓶果汁', m: 5, cost: 60, give: { drink: 1 }, msg: ['玻璃瓶裝的，要記得拿回來退瓶。', '老闆在瓶身畫了一顆小太陽。'] }
          ] },
        { id: 'taste', n: '試吃桌', k: 'table', x: 540, c: '#bcaaa4', c2: '#81c784', code: 'GR-MK-07', desc: '農友們輪流擺出今天的試吃。',
          acts: [
            { t: '吃一輪試吃', m: 15, fx: { hunger: 8, mood: 6 }, daily: 1, ex: 'x22a', msg: ['醃蘿蔔、地瓜球、芭樂片，吃了一輪就半飽了。', '每個攤販都說「再吃一個」。'] },
            { t: '用溫室檸檬做檸檬水', m: 15, need: { item: { 'gr.lemon': 1, 'gr.honey': 1 } }, take: { 'gr.lemon': 1 }, give: { 'gr.lemonade': 2 }, skill: { cook: 1 }, msg: ['加了一大匙龍眼蜂蜜，酸甜剛好。', '阿禾嬸也來討一杯。'] }
          ] },
        { id: 'monstera', n: '龜背芋大盆', k: 'plant', x: 640, w: 44, h: 80, c: '#2e7d32', c2: '#a1887f', code: 'GR-MK-08', desc: '葉子上的洞像窗戶，市集的招牌植物。',
          acts: [
            { t: '請教換盆方法', m: 15, skill: { garden: 2 }, msg: ['老闆說換盆要選比原本大兩號的盆子。', '根如果從盆底長出來，就是該換了。'] },
            { t: '擦亮大葉子', m: 10, skill: { garden: 1 }, fx: { mood: 3 }, msg: ['每片葉子擦得發亮。', '龜背芋看起來心情很好。'] }
          ] }
      ]
    },
    {
      id: 'greenhouse', n: '玻璃溫室', en: 'GLASS GREENHOUSE', sub: '租一塊地，看種子一天天長大',
      desc: '人造太陽燈從玻璃頂灑下，空氣溼潤，到處都是泥土和葉子的味道。', open: [7, 19], w: 700,
      theme: { wall: '#e0f2f1', wall2: '#80cbc4', floor: 'stone', fc: '#8d6e63', trim: '#00796b', light: 'cool', deco: 'glass' },
      sign: 'GREENHOUSE',
      npc: [{ n: '吳園長・溫室管理員', x: 60, lines: ['植物不會說話，但它都記得你有沒有來。', '向日葵要曬夠了才會開，急不得。', '羅勒摘頂芽，它會長得更茂密。'] }],
      objs: [
        { id: 'desk', n: '租地櫃台', k: 'counter', x: 20, c: '#00796b', c2: '#e0f2f1', code: 'GR-GH-01', desc: '登記簿上寫著每塊地的主人。',
          acts: [
            { t: '租一塊小菜圃', m: 15, cost: 300, need: { noflag: 'gr_plot' }, flag: { gr_plot: 1 }, skill: { garden: 1 }, msg: ['你拿到一塊地的木牌，可以寫上自己的名字。', '園長給你一雙手套：「從今天起，你也是農夫了。」'] },
            { t: '聽園長上園藝課', m: 40, cost: 80, skill: { garden: 3 }, msg: ['學到怎麼判斷土壤的濕度：手指插下去兩個指節。', '園長示範了扦插，你看得目不轉睛。'] }
          ] },
        { id: 'plot_sun', n: '我的向日葵畦', k: 'flowers', x: 130, w: 90, h: 34, c: '#fdd835', c2: '#6d4c41', code: 'GR-GH-02', desc: '一塊向陽的土地。', states: ['空地', '發芽', '含苞', '盛開'],
          acts: [
            { t: '播下向日葵種子', m: 20, need: { flag: 'gr_plot', state: 0, item: { 'gr.seed_sun': 1 } }, take: { 'gr.seed_sun': 1 }, set: 1, skill: { garden: 1 }, msg: ['把種子一顆一顆按進土裡，蓋上薄薄一層土。', '你在木牌上畫了一朵向日葵。'] },
            { t: '澆水照顧', m: 20, need: { state: 1 }, set: 2, daily: 1, skill: { garden: 2 }, fx: { mood: 5 }, game: { id: 'timing', label: '水量', verb: '停', rounds: 3, zone: 0.18, speed: 0.8 }, msg: ['嫩芽長高了，頂端冒出一個小小的花苞。', '葉子上掛著水珠，在燈下閃閃發光。'] },
            { t: '施肥等花開', m: 20, need: { state: 2 }, set: 3, daily: 1, skill: { garden: 2 }, fx: { mood: 8 }, msg: ['今天來看，花苞終於打開了——一整排金黃色的向日葵朝著人造太陽！', '向日葵開了，比你還高。'] },
            { t: '剪下向日葵', m: 15, need: { state: 3 }, set: 0, give: { 'gr.sunflower': 3 }, daily: 1, skill: { garden: 1 }, fx: { mood: 10 }, ex: 'happy', msg: ['抱著三朵向日葵，整個人都亮了。', '留下一朵的種子，下次再種。'] }
          ] },
        { id: 'plot_herb', n: '香草小盆', k: 'flowers', x: 240, w: 70, h: 30, c: '#43a047', c2: '#795548', code: 'GR-GH-03', desc: '適合種香草的小苗床。', states: ['空盆', '小苗', '可採收'],
          acts: [
            { t: '種羅勒', m: 15, need: { flag: 'gr_plot', state: 0, item: { 'gr.seed_herb': 1 } }, take: { 'gr.seed_herb': 1 }, set: 1, skill: { garden: 1 }, msg: ['小小的種子撒進盆裡。', '園長說羅勒很好養，適合新手。'] },
            { t: '澆水摘頂芽', m: 15, need: { state: 1 }, set: 2, daily: 1, skill: { garden: 2 }, msg: ['摘掉頂芽後，羅勒往兩邊長得好茂密。', '手指上都是羅勒香。'] },
            { t: '採收羅勒', m: 10, need: { state: 2 }, set: 0, give: { 'gr.basil': 2 }, daily: 1, skill: { garden: 1 }, fx: { mood: 6 }, msg: ['剪了兩大把羅勒，香氣滿溢。', '可以拿去社區料理教室做青醬。'] }
          ] },
        { id: 'sunlamp', n: '人造太陽燈', k: 'lamp', x: 330, c: '#ffee58', c2: '#546e7a', code: 'GR-GH-04', desc: '模擬日照的大燈，可以調整亮度。', states: ['柔光模式', '正午模式'],
          acts: [
            { t: '切換日照模式', m: 2, set: 'toggle', skill: { garden: 1 }, msg: ['燈光一變，溫室裡好像換了一個季節。', '葉子們慢慢轉向光源。'] },
            { t: '站在燈下曬一曬', m: 15, need: { state: 1 }, fx: { mood: 7, energy: 6 }, msg: ['暖得像真正的夏天。', '閉上眼睛，好像聽得到蟬聲。'] }
          ] },
        { id: 'potting', n: '育苗換盆桌', k: 'table', x: 370, w: 90, c: '#a1887f', c2: '#4e342e', code: 'GR-GH-05', desc: '桌上有鏟子、介質和一排小苗。',
          acts: [
            { t: '幫小苗換盆', m: 30, need: { item: { 'gr.pot': 1 } }, take: { 'gr.pot': 1 }, skill: { garden: 3 }, fx: { mood: 8 }, game: { id: 'puzzle', title: '根系整理' }, msg: ['小苗住進新家，看起來鬆了一口氣。', '園長說你換盆的手法很溫柔。'] },
            { t: '幫忙扦插（打工）', m: 90, earn: 240, daily: 1, need: { st: { energy: 15 } }, fx: { energy: -10, hygiene: -8 }, skill: { garden: 2, work: 1 }, msg: ['插了一百根薄荷枝條，手指都是泥。', '園長說兩週後就會發根了。'] }
          ] },
        { id: 'lemon', n: '溫室老檸檬樹', k: 'tree', x: 480, w: 70, h: 140, c: '#689f38', c2: '#fbc02d', code: 'GR-GH-06', desc: '一年四季都結果的檸檬樹。',
          acts: [
            { t: '摘幾顆檸檬', m: 10, daily: 1, give: { 'gr.lemon': 2 }, skill: { garden: 1 }, msg: ['檸檬沉甸甸的，香氣衝上來。', '園長說可以拿去市集試吃桌做檸檬水。'] },
            { t: '聞檸檬花', m: 5, fx: { mood: 5 }, msg: ['白色的小花，香得像香水。', '一隻蜜蜂和你一起在聞。'] }
          ] },
        { id: 'compost', n: '堆肥箱', k: 'crate', x: 570, w: 60, h: 44, c: '#5d4037', c2: '#827717', code: 'GR-GH-07', desc: '廚餘變成黑金，溫室的寶藏。', dirt: true,
          acts: [
            { t: '分類廚餘堆肥', m: 20, skill: { garden: 1 }, fx: { hygiene: -6 }, game: { id: 'sort', bins: ['可以堆肥', '不能堆肥'], n: 10, items: [['菜葉', 0], ['果皮', 0], ['咖啡渣', 0], ['蛋殼', 0], ['茶葉渣', 0], ['塑膠袋', 1], ['玻璃瓶', 1], ['鋁罐', 1], ['電池', 1], ['落葉', 0], ['保麗龍', 1], ['橡皮筋', 1]] }, msg: ['堆肥箱吃飽了，幾個月後就會變成好土。', '園長說你的分類完全正確。'] },
            { t: '翻堆肥透氣', m: 20, clean: true, skill: { garden: 1 }, fx: { energy: -5 }, msg: ['翻開來熱氣騰騰，微生物正在努力工作。', '味道比想像中好，像森林的泥土。'] }
          ] },
        { id: 'window', n: '霧玻璃頂窗', k: 'window', x: 400, y: 30, w: 120, h: 60, c: '#b2dfdb', c2: '#00796b', code: 'GR-GH-08', desc: '水氣在玻璃上凝成水珠，外面是住宅區的屋頂。',
          acts: [
            { t: '打開頂窗通風', m: 5, skill: { garden: 1 }, fx: { mood: 3 }, msg: ['一陣涼風吹進來，葉子都在點頭。', '溼度計慢慢降到剛好的數字。'] },
            { t: '看水珠滑下來', m: 15, fx: { mood: 5, energy: 3 }, msg: ['兩顆水珠在玻璃上賽跑。', '外面住宅區的窗台上也種滿了花。'] }
          ] }
      ]
    },
    {
      id: 'florist', n: '街角花店', en: 'CORNER FLORIST', sub: '包一束花，送人或寄賣',
      desc: '鐵捲門半開，門口擺滿一桶桶鮮花，空氣是甜的。', open: [9, 20], w: 600,
      theme: { wall: '#fdf6f0', wall2: '#e8b4b8', floor: 'tile', fc: '#efe6dd', trim: '#a26769', light: 'warm', deco: 'plain' },
      sign: 'FLOWERS',
      npc: [{ n: '小蒔・花藝師', x: 230, lines: ['花要配人，不是配價錢。', '這束要送誰？我幫你想卡片要寫什麼。', '你自己種的向日葵？好厲害，可以拿來包喔。'] }],
      objs: [
        { id: 'cooler', n: '冷藏花櫃', k: 'case', x: 20, c: '#cfe8ef', c2: '#e56b6f', code: 'GR-FL-01', desc: '玻璃上起了薄霧，裡面是繡球和鬱金香。',
          acts: [
            { t: '買一把當季鮮花', m: 5, cost: 120, give: { 'gr.flower': 1 }, msg: ['小蒔推薦了今天最新鮮的繡球。', '花莖斜剪了一刀，說這樣比較會喝水。'] },
            { t: '認識花材', m: 20, skill: { garden: 1, art: 1 }, game: { id: 'memory', pairs: 6 }, msg: ['你記住了六種花的名字和花語。', '原來洋甘菊的花語是「逆境中的活力」。'] }
          ] },
        { id: 'buckets', n: '門口花桶', k: 'flowers', x: 110, w: 80, h: 40, c: '#f28482', c2: '#84a59d', code: 'GR-FL-02', desc: '一桶桶向日葵、滿天星、尤加利。',
          acts: [
            { t: '幫花桶換水', m: 20, skill: { garden: 1 }, fx: { mood: 3 }, msg: ['換上乾淨的水，花看起來精神多了。', '小蒔說換水是花店最重要的工作。'] },
            { t: '挑一枝小花送自己', m: 5, cost: 40, fx: { mood: 6 }, msg: ['一枝小雛菊，插在耳邊剛剛好。', '買一枝花給自己，也是一種好好生活。'] }
          ] },
        { id: 'wrap', n: '包花工作台', k: 'counter', x: 210, w: 100, c: '#a26769', c2: '#f6e8ea', code: 'GR-FL-03', desc: '剪刀、緞帶、包裝紙鋪了一桌。',
          acts: [
            { t: '包一束花', m: 40, need: { item: { 'gr.flower': 1 } }, take: { 'gr.flower': 1 }, give: { 'gr.bouquet': 1 }, skill: { art: 2, garden: 1 }, game: { id: 'craft', name: '手綁花束', order: false, steps: [['主花', ['繡球', '向日葵', '鬱金香', '桔梗']], ['配花', ['滿天星', '尤加利', '卡斯比亞', '小雛菊']], ['包裝紙', ['牛皮紙', '霧面白', '淡粉', '墨綠']], ['緞帶', ['絲緞', '麻繩', '雪紗']], ['卡片', ['謝謝你', '生日快樂', '加油', '早日康復']]] }, msg: ['花束綁好，小蒔幫你拍了一張照。', '你包出一束「午後陽光」配色的花。'] },
            { t: '用自己種的向日葵包花', m: 40, need: { item: { 'gr.sunflower': 2 } }, take: { 'gr.sunflower': 2 }, give: { 'gr.bouquet': 2 }, skill: { art: 2, garden: 2 }, fx: { mood: 10 }, game: { id: 'craft', name: '向日葵花束', order: false, steps: [['配花', ['滿天星', '尤加利', '小雛菊']], ['包裝紙', ['牛皮紙', '霧面白', '墨綠']], ['緞帶', ['絲緞', '麻繩', '雪紗']]] }, msg: ['自己種的花包成兩束，特別有成就感。', '小蒔說：「這是我看過最有溫度的花束。」'] },
            { t: '接花束訂單（打工）', m: 90, earn: 420, daily: 1, need: { skill: { art: 2 }, st: { energy: 15 } }, fx: { energy: -10 }, skill: { art: 2, biz: 1 }, game: { id: 'craft', name: '客人的花束', order: true, steps: [['主花', ['繡球', '向日葵', '鬱金香', '桔梗']], ['配花', ['滿天星', '尤加利', '卡斯比亞', '小雛菊']], ['包裝紙', ['牛皮紙', '霧面白', '淡粉', '墨綠']], ['緞帶', ['絲緞', '麻繩', '雪紗']], ['卡片', ['謝謝你', '生日快樂', '加油', '早日康復']]] }, msg: ['客人說要送給畢業的女兒，抱著花笑得好開心。', '今天包了五束，每一束都照單完成。'] }
          ] },
        { id: 'register', n: '收銀檯', k: 'register', x: 330, c: '#6d597a', c2: '#fdf6f0', code: 'GR-FL-04', desc: '旁邊放著一盒手寫卡片。',
          acts: [
            { t: '寄賣手綁花束', m: 10, need: { item: { 'gr.bouquet': 1 } }, take: { 'gr.bouquet': 1 }, earn: 300, daily: 2, skill: { biz: 1 }, msg: ['花束一擺出去，就被下班的上班族買走了。', '小蒔說有人指名要你包的。'] },
            { t: '送花給鄰居奶奶', m: 30, need: { item: { 'gr.bouquet': 1 } }, take: { 'gr.bouquet': 1 }, flag: { gr_gift_flower: 1 }, fx: { mood: 18 }, ex: 'happy', msg: ['奶奶抱著花，說她好久沒收到花了，硬塞給你一袋自己做的蘿蔔糕。', '鄰居收到花愣了一下，然後笑得好燦爛。'] }
          ] },
        { id: 'plant', n: '橄欖樹盆栽', k: 'plant', x: 420, w: 36, h: 80, c: '#6b9080', c2: '#a68a64', code: 'GR-FL-05', desc: '銀綠色的葉子，店裡的吉祥物。',
          acts: [
            { t: '修剪橄欖枝', m: 15, skill: { garden: 2 }, msg: ['剪下來的枝條可以拿去做花圈。', '修完的橄欖樹看起來更有型了。'] },
            { t: '用剪枝做小花圈', m: 30, skill: { craft: 2 }, give: { 'gr.bookmark': 1 }, daily: 1, msg: ['做了一個小小的橄欖花圈，順手壓了一片葉子做成書籤。', '小蒔說可以掛在門上。'] }
          ] },
        { id: 'ribbons', n: '緞帶包裝紙架', k: 'shelf', x: 480, c: '#e8b4b8', c2: '#eed6d3', code: 'GR-FL-06', desc: '一捲捲緞帶，顏色多到選不完。',
          acts: [
            { t: '練習打蝴蝶結', m: 20, skill: { craft: 2 }, game: { id: 'timing', label: '收緊緞帶', verb: '拉', rounds: 4, zone: 0.14, speed: 1.0 }, msg: ['蝴蝶結的兩邊終於一樣大了。', '小蒔說：「打結也是花藝的一半。」'] },
            { t: '整理包裝紙', m: 15, skill: { work: 1 }, fx: { mood: 2 }, msg: ['照顏色排好，像一本色票。', '找到一卷印著小貓的包裝紙。'] }
          ] },
        { id: 'window', n: '花店櫥窗', k: 'window', x: 90, y: 40, w: 120, h: 70, c: '#fde2e4', c2: '#a26769', code: 'GR-FL-07', desc: '櫥窗裡是當週主題的花藝佈置。',
          acts: [
            { t: '幫忙佈置櫥窗', m: 40, skill: { art: 2 }, fx: { mood: 6 }, msg: ['你用乾燥花和小燈串佈置出「秋天的散步」。', '路過的小學生把臉貼在玻璃上看。'] },
            { t: '拍櫥窗照', m: 5, skill: { photo: 1 }, fx: { mood: 3 }, msg: ['光線剛好，照片像明信片。', '上傳霓圈後收到好多愛心。'] }
          ] }
      ]
    },
    {
      id: 'petshop', n: '寵物用品店', en: 'PAW SUPPLY', sub: '給家裡的麻糬買罐罐和玩具',
      desc: '貨架上滿是貓抓板和小玩具，店貓躺在櫃台上打呵欠。', open: [10, 21], w: 600,
      theme: { wall: '#fff8e1', wall2: '#ffcc80', floor: 'wood', fc: '#d7b899', trim: '#ef6c00', light: 'warm', deco: 'stripe' },
      sign: 'PAW SUPPLY',
      npc: [{ n: '阿布・店長', x: 350, lines: ['你家貓叫麻糬？好可愛的名字。', '罐罐不要一次給太多，零食只是點心。', '那隻是店貓「芝麻」，牠不賣喔。'] }],
      objs: [
        { id: 'cans', n: '罐罐貨架', k: 'shelf', x: 20, c: '#ff9800', c2: '#fff3e0', code: 'GR-PS-01', desc: '鮪魚、雞肉、鮭魚口味排成一面牆。',
          acts: [
            { t: '買鮪魚罐罐', m: 5, cost: 45, give: { 'gr.catfood': 1 }, msg: ['麻糬最愛的鮪魚口味，買到了。', '阿布送了一包試吃的肉泥條。'] },
            { t: '研究成分標示', m: 15, skill: { read: 1 }, msg: ['學到看罐罐要看蛋白質和水分。', '原來貓咪需要喝很多水。'] }
          ] },
        { id: 'toys', n: '玩具與貓窩架', k: 'shelf', x: 105, c: '#8d6e63', c2: '#ffe0b2', code: 'GR-PS-02', desc: '逗貓棒、毛球、紙箱屋。',
          acts: [
            { t: '買羽毛逗貓棒', m: 5, cost: 80, give: { 'gr.cattoy': 1 }, msg: ['羽毛一晃，店貓芝麻的眼睛就亮了。', '回家一定能讓麻糬玩瘋。'] },
            { t: '買毛毯貓窩', m: 10, cost: 380, give: { 'gr.catbed': 1 }, fx: { mood: 6 }, msg: ['軟綿綿的甜甜圈造型貓窩。', '想像麻糬窩在裡面的樣子，忍不住笑了。'] }
          ] },
        { id: 'tank', n: '小魚水族箱', k: 'tank', x: 195, c: '#4dd0e1', c2: '#00838f', code: 'GR-PS-03', desc: '孔雀魚和小蝦在水草間游來游去。', dirt: true,
          acts: [
            { t: '看小魚', m: 15, fx: { mood: 6, energy: 3 }, msg: ['一隻孔雀魚的尾巴像一把扇子。', '看久了，心也跟著慢下來。'] },
            { t: '幫忙清水族箱', m: 30, clean: true, skill: { work: 1, garden: 1 }, fx: { hygiene: -4 }, msg: ['刷掉玻璃上的藻，水變得好清澈。', '小蝦們好像在跟你道謝。'] }
          ] },
        { id: 'counter', n: '結帳櫃台', k: 'counter', x: 315, c: '#ef6c00', c2: '#fff8e1', code: 'GR-PS-04', desc: '店貓芝麻躺在櫃台上當招牌。',
          acts: [
            { t: '摸摸店貓芝麻', m: 10, fx: { mood: 10 }, ex: 'happy', msg: ['芝麻翻了個肚子，發出呼嚕聲。', '摸了三下，牠就把頭頂到你手心。'] },
            { t: '幫忙顧店（打工）', m: 120, earn: 260, daily: 1, need: { st: { energy: 15 } }, fx: { energy: -10 }, skill: { work: 1, biz: 1 }, game: { id: 'cashier', customers: 3, goods: [['貓罐罐', 45], ['肉泥條', 30], ['逗貓棒', 80], ['貓砂', 220], ['狗潔牙骨', 60], ['飼料小包', 150]] }, msg: ['一下午幫二十位飼主結帳，每個人都在聊自家寵物。', '芝麻一直坐在旁邊監工。'] }
          ] },
        { id: 'treats', n: '散裝零食桶', k: 'crate', x: 425, c: '#a1887f', c2: '#ffcc80', code: 'GR-PS-05', desc: '狗狗潔牙骨論斤秤。',
          acts: [
            { t: '買狗狗潔牙骨', m: 5, cost: 60, give: { 'gr.treat': 1 }, msg: ['可以帶去寵物公園跟狗狗交朋友。', '阿布說一次給一根就好。'] },
            { t: '整理零食桶', m: 20, skill: { work: 1 }, game: { id: 'sort', bins: ['貓咪用', '狗狗用'], n: 8, items: [['鮪魚罐罐', 0], ['貓草', 0], ['逗貓棒', 0], ['貓抓板', 0], ['潔牙骨', 1], ['牽繩', 1], ['飛盤', 1], ['狗狗毛衣', 1], ['肉泥條', 0], ['拔河繩', 1]] }, msg: ['貓的狗的分得清清楚楚。', '阿布說你可以來當店員了。'] }
          ] },
        { id: 'bed', n: '寵物床展示區', k: 'bed', x: 480, c: '#ffcc80', c2: '#8d6e63', code: 'GR-PS-06', desc: '各種寵物床，店貓偶爾會睡在上面試用。',
          acts: [
            { t: '看芝麻試睡', m: 15, fx: { mood: 8 }, msg: ['芝麻在三張床之間挑了半天，最後睡在紙箱裡。', '牠打呼的聲音好小聲。'] },
            { t: '拍寵物床型錄照', m: 20, skill: { photo: 2 }, fx: { mood: 3 }, msg: ['讓芝麻當模特兒，拍出好幾張可愛照片。', '阿布說要拿去當店裡的海報。'] }
          ] },
        { id: 'poster', n: '領養日海報', k: 'poster', x: 260, y: 46, c: '#ffb74d', c2: '#5d4037', code: 'GR-PS-07', desc: '「每月第一個週日，社區領養日」。',
          acts: [
            { t: '報名當領養日志工', m: 10, need: { noflag: 'gr_adopt_vol' }, flag: { gr_adopt_vol: 1 }, fx: { mood: 6 }, msg: ['你在志工名單上寫下名字。', '阿布說：「謝謝你，牠們會記得的。」'] },
            { t: '看待領養的貓狗照片', m: 10, fx: { mood: 5 }, msg: ['一隻三腳的小黑狗笑得好燦爛。', '每張照片下面都寫著牠們的個性。'] }
          ] }
      ]
    },
    {
      id: 'petpark', n: '寵物公園', en: 'PAW PARK', sub: '跟鄰居的貓狗玩、跑敏捷障礙',
      desc: '圍欄裡的草地上，柴犬、柯基和幾隻貓各自忙著自己的事。', open: [6, 21], w: 800,
      theme: { floor: 'grass', fc: '#8bc34a', trim: '#6d4c41', light: 'warm', outdoor: true },
      npc: [
        { n: '阿汶・柴犬豆花的主人', x: 160, lines: ['豆花！不可以吃草！', '牠只聽零食的話，你懂的。', '最近常看到一隻戴藍色項圈的橘貓在大樟樹那邊晃。'] },
        { n: '貓咪志工・米姐', x: 560, lines: ['這些都是社區貓，都結紮了，很親人。', '慢慢伸手，讓牠先聞你。'] }
      ],
      objs: [
        { id: 'tree', n: '遮蔭大樹', k: 'tree', x: 10, c: '#558b2f', c2: '#5d4037', code: 'GR-PP-01', desc: '狗狗們最愛在樹下躺平。',
          acts: [
            { t: '跟狗狗一起躺', m: 20, fx: { mood: 8, energy: 6 }, msg: ['一隻柯基把頭靠在你腿上睡著了。', '樹蔭下好涼，狗和人都不想動。'] },
            { t: '撿樹枝丟給狗狗', m: 15, fx: { mood: 7, energy: -4 }, skill: { sport: 1 }, msg: ['豆花衝出去又衝回來，尾巴搖到看不見。', '一根樹枝被三隻狗搶來搶去。'] }
          ] },
        { id: 'bench', n: '飼主長椅', k: 'bench', x: 90, c: '#795548', c2: '#a1887f', code: 'GR-PP-02', desc: '飼主們在這裡交換寵物情報。',
          acts: [
            { t: '打聽橘貓的消息', m: 20, need: { flag: 'gr_cat1', noflag: 'gr_cat2' }, flag: { gr_cat2: 1 }, msg: ['阿汶說：「藍色項圈的橘貓？這幾天傍晚都在綠帶公園的大樟樹上，牠好像不敢下來。聽說牠很愛吃鮪魚。」'] },
            { t: '跟飼主聊天', m: 20, fx: { mood: 6 }, msg: ['大家都在比誰家的寵物比較會撒嬌。', '你分享了麻糬的照片，大家都說好圓。'] }
          ] },
        { id: 'hurdle', n: '敏捷跳欄', k: 'gate', x: 190, c: '#ffca28', c2: '#e53935', code: 'GR-PP-03', desc: '可以調高度的小跳欄。',
          acts: [
            { t: '帶豆花跑敏捷賽', m: 20, need: { st: { energy: 15 } }, fx: { mood: 10, energy: -10 }, skill: { sport: 2 }, game: { id: 'timing', label: '起跳口令', verb: '跳！', rounds: 4, zone: 0.13, speed: 1.2 }, msg: ['豆花一口氣跳過四個欄，阿汶在旁邊尖叫。', '最後一欄豆花直接從下面鑽過去，大家都笑翻了。'] },
            { t: '調整跳欄高度', m: 10, skill: { work: 1 }, msg: ['調低一格，小型犬也能玩了。', '一隻臘腸狗馬上跑來試跳。'] }
          ] },
        { id: 'ramp', n: '敏捷斜坡', k: 'slide', x: 270, c: '#42a5f5', c2: '#ffee58', code: 'GR-PP-04', desc: '上坡、平台、下坡，練平衡用。',
          acts: [
            { t: '用潔牙骨教柯基走斜坡', m: 25, need: { item: { 'gr.treat': 1 } }, take: { 'gr.treat': 1 }, fx: { mood: 12 }, skill: { sport: 1 }, flag: { gr_dog_friend: 1 }, msg: ['柯基一步一步走上去，在頂端得意地坐下。', '牠吃完潔牙骨，從此一看到你就搖屁股。'] },
            { t: '自己走一次', m: 10, fx: { mood: 5, energy: -3 }, skill: { sport: 1 }, msg: ['比想像中陡，狗狗們都在看你。', '走到頂端，你也得意地坐下了。'] }
          ] },
        { id: 'water', n: '狗狗飲水台', k: 'fountain', x: 380, w: 70, h: 40, c: '#4fc3f7', c2: '#90a4ae', code: 'GR-PP-05', desc: '低矮的飲水台，一踩踏板就出水。', dirt: true,
          acts: [
            { t: '幫狗狗踩水', m: 10, fx: { mood: 5 }, msg: ['三隻狗排隊喝水，舌頭啪啦啪啦。', '有一隻直接把腳踩進水盆裡。'] },
            { t: '刷洗飲水台', m: 20, clean: true, skill: { work: 1 }, fx: { hygiene: -5 }, msg: ['刷得乾乾淨淨，水也變清了。', '米姐說謝謝你，順手遞了一瓶水給你。'] }
          ] },
        { id: 'toybox', n: '共享玩具箱', k: 'crate', x: 470, c: '#ff7043', c2: '#fff3e0', code: 'GR-PP-06', desc: '球、飛盤、拔河繩，大家共用。',
          acts: [
            { t: '玩飛盤', m: 20, need: { st: { energy: 10 } }, fx: { mood: 9, energy: -8 }, skill: { sport: 1 }, game: { id: 'timing', label: '飛盤出手', verb: '丟', rounds: 3, zone: 0.16, speed: 1.0 }, msg: ['飛盤在空中劃出弧線，邊境牧羊犬一躍接住！', '丟太高了，飛盤掛在樹上，大家一起想辦法。'] },
            { t: '記住狗狗的名字', m: 15, fx: { mood: 4 }, game: { id: 'memory', pairs: 5 }, msg: ['豆花、可樂、湯圓、阿肥、小黑，全都記住了。', '下次叫名字，牠們都會回頭。'] }
          ] },
        { id: 'catshade', n: '社區貓遮陽區', k: 'umbrella', x: 530, c: '#ce93d8', c2: '#6a1b9a', code: 'GR-PP-07', desc: '大陽傘下有幾個紙箱，是社區貓的午睡區。',
          acts: [
            { t: '用逗貓棒陪貓玩', m: 20, need: { item: { 'gr.cattoy': 1 } }, fx: { mood: 12 }, skill: { sport: 1 }, msg: ['三隻貓輪流撲羽毛，玩到喘氣。', '一隻虎斑貓玩累了，直接躺在你腳邊。'] },
            { t: '幫米姐餵社區貓', m: 20, need: { item: { 'gr.catfood': 1 } }, take: { 'gr.catfood': 1 }, fx: { mood: 10 }, flag: { gr_feed_cats: 1 }, msg: ['貓咪們排排坐等開飯，好有禮貌。', '米姐說你很有貓緣。'] }
          ] },
        { id: 'lamp', n: '狗掌路燈', k: 'lamp', x: 620, c: '#fff176', c2: '#5d4037', code: 'GR-PP-08', desc: '燈罩上印著小狗腳印，晚上會投影在地上。',
          acts: [
            { t: '看地上的腳印投影', m: 10, need: { hour: [17, 21] }, fx: { mood: 6 }, msg: ['小狗們追著地上的光腳印跑。', '燈一亮，整片草地都是腳印。'] },
            { t: '在燈下拍寵物照', m: 15, skill: { photo: 2 }, fx: { mood: 4 }, msg: ['柯基坐得端端正正，好像知道在拍照。', '逆光拍出狗狗毛邊的金光。'] }
          ] },
        { id: 'board', n: '寵物公園公約板', k: 'board', x: 680, c: '#a5d6a7', c2: '#33691e', code: 'GR-PP-09', desc: '「牽好繩、撿好便、互相尊重」。',
          acts: [
            { t: '寵物禮儀小測驗', m: 15, skill: { read: 1 }, give: { 'gr.treat': 1 }, daily: 1, game: { id: 'quiz', pick: 4, qs: [
              ['在公共場所遛狗，應該？', ['隨時清理狗狗的排泄物', '讓狗狗隨地便便不用管', '把便便踢到草叢'], 0],
              ['第一次接近陌生的狗，比較好的做法是？', ['直接抱起來', '先問主人，再讓狗狗聞你的手', '從背後拍牠'], 1],
              ['貓咪豎起尾巴慢慢走向你，通常表示？', ['很生氣', '想咬人', '友善、想打招呼'], 2],
              ['夏天帶狗狗出門，要注意？', ['避開最熱的時段並帶水', '中午最熱時去跑步', '讓牠在車裡等'], 0],
              ['狗狗搖尾巴時一定代表開心嗎？', ['一定是開心', '不一定，要看整體身體語言', '代表牠餓了'], 1],
              ['看到社區貓，比較好的做法是？', ['追著牠跑', '保持距離，讓牠自己決定要不要靠近', '大聲叫牠'], 1]
            ] }, msg: ['全部答對，米姐送你一根潔牙骨。', '公約板旁的小獎品箱打開了。'] },
            { t: '撿拾草地垃圾', m: 20, skill: { work: 1 }, fx: { mood: 4, energy: -3 }, msg: ['撿了一小袋垃圾，草地乾淨多了。', '阿汶也跟著一起撿。'] }
          ] }
      ]
    },
    {
      id: 'clinic', n: '社區診所', en: 'COMMUNITY CLINIC', sub: '遊戲裡的休息與健康小檢查',
      desc: '安靜明亮的候診室，牆上寫著：「本處為遊戲設定，身體不適請找真正的醫師。」', open: [8, 21], w: 600,
      theme: { wall: '#f1f8f6', wall2: '#b2dfdb', floor: 'tile', fc: '#eceff1', trim: '#26a69a', light: 'cool', deco: 'panel' },
      npc: [{ n: '溫護理師', x: 60, lines: ['最近睡得好嗎？', '多喝水、多走路、早點睡，這三件事最划算。', '覺得累就休息，不用硬撐。'] }],
      objs: [
        { id: 'desk', n: '掛號櫃台', k: 'counter', x: 20, c: '#26a69a', c2: '#ffffff', code: 'GR-CL-01', desc: '櫃台上放著一盆薄荷和量體溫的感應器。',
          acts: [
            { t: '掛號做健康小檢查', m: 40, cost: 400, fx: { energy: 20, mood: 8, hygiene: 5 }, ex: 'smile', msg: ['醫師說你最近有點累，叮嚀你多休息。', '一切正常，醫師笑著說：「記得多喝水。」'] },
            { t: '量體溫', m: 3, fx: { mood: 1 }, msg: ['36.5 度，很標準。', '感應器「嗶」了一聲，綠燈。'] }
          ] },
        { id: 'wait', n: '候診椅', k: 'chair', x: 130, c: '#80cbc4', c2: '#455a64', code: 'GR-CL-02', desc: '旁邊有一架給小朋友的繪本。',
          acts: [
            { t: '安靜坐著深呼吸', m: 15, fx: { mood: 5, energy: 4 }, msg: ['吸四秒、停四秒、吐四秒，心慢慢靜下來。', '冷氣的聲音很規律。'] },
            { t: '陪小朋友看繪本', m: 20, fx: { mood: 6 }, skill: { read: 1 }, msg: ['小男孩邊看邊問：「為什麼小熊要冬眠？」', '一起看完一本，他不哭了。'] }
          ] },
        { id: 'kiosk', n: '健康量測站', k: 'kiosk', x: 170, c: '#4db6ac', c2: '#e0f2f1', code: 'GR-CL-03', desc: '量身高、體重、血壓的自助機器（遊戲用）。',
          acts: [
            { t: '自助量測', m: 10, skill: { read: 1 }, fx: { mood: 2 }, msg: ['螢幕跳出「今天也辛苦了」的字樣。', '數值都在綠色範圍，機器給你一個笑臉。'] },
            { t: '健康常識問答', m: 15, skill: { read: 2 }, give: { drink: 1 }, daily: 1, game: { id: 'quiz', pick: 4, qs: [
              ['一般建議成人每天睡眠大約幾小時？', ['3 小時', '7～9 小時', '14 小時'], 1],
              ['洗手時，建議搓洗至少多久？', ['約 20 秒', '2 秒', '5 分鐘'], 0],
              ['長時間坐著工作，建議？', ['一整天都不要動', '只喝含糖飲料', '每隔一段時間起來動一動'], 2],
              ['天氣炎熱、流很多汗時應該？', ['適量補充水分', '完全不喝水', '只吃鹹餅乾'], 0],
              ['咳嗽或打噴嚏時應該？', ['對著別人', '用紙巾或手肘遮住口鼻', '什麼都不做'], 1],
              ['看手機或電腦久了，眼睛可以？', ['定時看看遠方休息一下', '把螢幕調到最亮', '一直盯著不眨眼'], 0]
            ] }, msg: ['答得很好，機器吐出一瓶運動飲料兌換券。', '溫護理師說：「你比我還懂。」'] }
          ] },
        { id: 'bed', n: '休息床', k: 'bed', x: 220, c: '#e0f2f1', c2: '#80cbc4', code: 'GR-CL-04', desc: '拉上布簾就是一個安靜的小空間。',
          acts: [
            { t: '躺下休息一下', m: 60, cost: 200, fx: { energy: 30, mood: 6 }, ex: 'sleepy', msg: ['一覺醒來，頭沒那麼重了。', '溫護理師幫你倒了一杯溫水放在旁邊。'] },
            { t: '做放鬆伸展', m: 20, fx: { energy: 8, mood: 4 }, skill: { sport: 1 }, msg: ['照著牆上的圖做了一輪伸展，肩膀鬆了。', '脖子轉一轉，喀喀兩聲。'] }
          ] },
        { id: 'sink', n: '洗手台', k: 'sink', x: 350, c: '#b0bec5', c2: '#ffffff', code: 'GR-CL-05', desc: '鏡子旁邊貼著洗手七步驟。', dirt: true,
          acts: [
            { t: '照步驟好好洗手', m: 5, fx: { hygiene: 12 }, game: { id: 'simon', pads: ['手心', '手背', '指縫', '指尖'], rounds: 4 }, msg: ['照著步驟搓了一遍，手乾乾淨淨。', '泡泡香香的，是綠茶味。'] },
            { t: '擦乾淨洗手台', m: 10, clean: true, skill: { work: 1 }, msg: ['洗手台亮晶晶的。', '溫護理師對你比了個讚。'] }
          ] },
        { id: 'doc', n: '醫師諮詢桌', k: 'desk', x: 430, c: '#ffffff', c2: '#26a69a', code: 'GR-CL-06', desc: '桌上有一本「好好生活手冊」。',
          acts: [
            { t: '聊聊最近的作息', m: 30, cost: 150, fx: { mood: 10 }, skill: { read: 1 }, msg: ['醫師聽你說完，只說了一句：「你做得很好了，記得休息。」', '醫師建議你每天去公園走一走。'] },
            { t: '拿一份生活小手冊', m: 5, daily: 1, give: { snack: 1 }, skill: { read: 1 }, msg: ['手冊裡附了一包無糖燕麥餅乾。', '上面寫著：「好好吃飯，就是照顧自己。」'] }
          ] },
        { id: 'plant', n: '薄荷盆栽', k: 'plant', x: 540, c: '#66bb6a', c2: '#8d6e63', code: 'GR-CL-07', desc: '一碰葉子就有清涼的香味。',
          acts: [
            { t: '聞薄荷提神', m: 3, fx: { energy: 3, mood: 3 }, msg: ['清涼的香氣直衝腦門。', '整個人醒了一半。'] },
            { t: '幫薄荷澆水', m: 5, skill: { garden: 1 }, msg: ['薄荷喝飽水，葉子挺起來了。', '溫護理師說這盆是病人送的。'] }
          ] },
        { id: 'poster', n: '好好生活海報', k: 'poster', x: 300, y: 46, w: 50, h: 60, c: '#a5d6a7', c2: '#004d40', code: 'GR-CL-08', desc: '「睡飽、吃好、動一動、多笑笑」。',
          acts: [
            { t: '照海報做一套體操', m: 15, fx: { energy: 5, mood: 5 }, skill: { sport: 1 }, msg: ['做完一輪，身體暖起來了。', '候診的阿公也跟著做。'] },
            { t: '寫下這週的小目標', m: 10, flag: { gr_health_goal: 1 }, fx: { mood: 5 }, msg: ['你寫下：「每天走路三十分鐘。」', '把目標貼在手機桌布上。'] }
          ] }
      ]
    },
    {
      id: 'community', n: '社區活動中心', en: 'COMMUNITY HALL', sub: '料理教室、手作課、合唱與志工',
      desc: '公告欄貼滿手寫海報，廚房飄來烤餅乾的香味，二樓傳來合唱聲。', open: [8, 21], w: 720,
      theme: { wall: '#fffde7', wall2: '#c5e1a5', floor: 'wood', fc: '#c8a97e', trim: '#689f38', light: 'warm', deco: 'panel' },
      npc: [
        { n: '里長伯・阿昌', x: 140, lines: ['歡迎歡迎！今天有料理教室喔！', '社區就是大家一起顧的。', '聽說有人在找一隻橘貓，你如果找到就帶來這裡。'] },
        { n: '金柑的主人・小芽', x: 300, lines: ['金柑你在哪裡……', '牠最喜歡鮪魚罐罐了。'], hours: [14, 20] }
      ],
      objs: [
        { id: 'board', n: '活動公告欄', k: 'board', x: 20, c: '#8d6e63', c2: '#fffde7', code: 'GR-CM-01', desc: '這週：料理教室、押花課、社區合唱、說故事志工招募。',
          acts: [
            { t: '報名本週活動', m: 10, need: { noflag: 'gr_member' }, flag: { gr_member: 1 }, fx: { mood: 5 }, msg: ['你拿到一張社區活動護照，上面可以蓋章。', '里長伯拍拍你的肩：「歡迎加入！」'] },
            { t: '看大家的手寫留言', m: 10, fx: { mood: 4 }, msg: ['「謝謝幫我搬冰箱的年輕人！」', '「誠徵一起晨跑的夥伴，早上六點公園集合。」'] }
          ] },
        { id: 'volunteer', n: '志工服務台', k: 'desk', x: 100, c: '#aed581', c2: '#33691e', code: 'GR-CM-02', desc: '里長伯常駐的位置，抽屜裡有很多糖果。',
          acts: [
            { t: '把金柑送回小芽身邊', m: 30, need: { flag: 'gr_cat3', noflag: 'gr_cat4' }, flag: { gr_cat4: 1 }, give: { 'gr.cookie': 2 }, daily: 1, fx: { mood: 25 }, ex: 'laugh', msg: ['小芽一看到金柑就哭了，緊緊抱著牠。她把自己烤的餅乾全塞給你：「謝謝你把金柑找回來！」公告欄上的尋貓啟事被換成了一張「已找到，謝謝大家」。'] },
            { t: '當社區志工（打工）', m: 120, earn: 200, daily: 1, need: { st: { energy: 15 } }, fx: { energy: -10, mood: 6 }, skill: { work: 2 }, msg: ['幫獨居長輩送了五份便當，每一戶都拉著你聊天。', '整理了一整箱捐贈的二手書。'] }
          ] },
        { id: 'kitchen', n: '料理教室爐台', k: 'stove', x: 200, c: '#ff8a65', c2: '#eceff1', code: 'GR-CM-03', desc: '一排爐台，老師在前面示範。',
          acts: [
            { t: '上餅乾課', m: 60, cost: 150, give: { 'gr.cookie': 3 }, skill: { cook: 2 }, game: { id: 'craft', name: '手作燕麥餅乾', order: false, steps: [['麵糰', ['燕麥', '可可', '抹茶']], ['加料', ['葡萄乾', '巧克力豆', '堅果', '蔓越莓']], ['形狀', ['圓形', '小貓', '愛心', '星星']]] }, msg: ['烤出一盤小貓形狀的餅乾，有一隻耳朵烤焦了。', '同組的阿姨誇你手很巧。'] },
            { t: '用羅勒做青醬麵', m: 45, need: { item: { 'gr.basil': 2 } }, take: { 'gr.basil': 2 }, give: { 'gr.pesto': 2 }, skill: { cook: 3 }, game: { id: 'timing', label: '煮麵時間', verb: '撈', rounds: 3, zone: 0.15, speed: 1.0 }, msg: ['自己種的羅勒打成青醬，香氣滿屋。', '老師說：「這是我們教室今年最好吃的一盤。」'] }
          ] },
        { id: 'crafttable', n: '手作長桌', k: 'table', x: 280, w: 90, c: '#d7ccc8', c2: '#8d6e63', code: 'GR-CM-04', desc: '押花課、編織課都在這張桌子上。',
          acts: [
            { t: '上押花書籤課', m: 45, cost: 100, give: { 'gr.bookmark': 1 }, skill: { craft: 2, art: 1 }, game: { id: 'craft', name: '押花書籤', order: false, steps: [['花材', ['三色堇', '滿天星', '小雛菊', '銀杏葉']], ['底紙', ['米白', '淡綠', '淺藍']], ['流蘇', ['麻繩', '紅繩', '緞帶']]] }, msg: ['花瓣被壓得薄薄的，透著光。', '老師說這張可以拿去社區小圖書室用。'] },
            { t: '用向日葵做壓花', m: 30, need: { item: { 'gr.sunflower': 1 } }, take: { 'gr.sunflower': 1 }, give: { 'gr.bookmark': 2 }, skill: { craft: 2 }, msg: ['向日葵的花瓣壓成了兩張金黃色書籤。', '把夏天夾進書裡了。'] }
          ] },
        { id: 'piano', n: '活動中心鋼琴', k: 'piano', x: 390, c: '#3e2723', c2: '#fffde7', code: 'GR-CM-05', desc: '合唱團練習用的老鋼琴，有一個鍵會卡。',
          acts: [
            { t: '參加社區合唱', m: 60, fx: { mood: 12 }, skill: { music: 2 }, game: { id: 'rhythm', title: '綠帶之歌', bpm: 92, len: 30, lanes: 3 }, msg: ['二十個人一起唱，聲音好像會發光。', '指揮的退休老師說你音很準。'] },
            { t: '彈一首小曲', m: 20, need: { skill: { music: 2 } }, fx: { mood: 7 }, skill: { music: 1 }, msg: ['那個卡住的鍵剛好不在你的曲子裡。', '路過的小朋友停下來聽，還拍了拍手。'] }
          ] },
        { id: 'chess', n: '棋藝桌', k: 'table', x: 500, c: '#a1887f', c2: '#212121', code: 'GR-CM-06', desc: '阿公們的固定座位，象棋殺得正激烈。',
          acts: [
            { t: '和阿公下一盤', m: 40, skill: { read: 1 }, fx: { mood: 6 }, game: { id: 'puzzle', title: '殘局拼盤' }, msg: ['你輸了，但阿公說你「有潛力」。', '贏了一盤，阿公不服氣，要再來。'] },
            { t: '在旁邊觀棋', m: 20, skill: { read: 1 }, fx: { mood: 3 }, msg: ['觀棋不語真君子，你忍得好辛苦。', '學到了「馬走日、象走田」。'] }
          ] },
        { id: 'chair', n: '摺疊椅', k: 'chair', x: 590, c: '#9ccc65', c2: '#558b2f', code: 'GR-CM-07', desc: '活動結束要記得收起來。',
          acts: [
            { t: '幫忙收椅子', m: 20, skill: { work: 1 }, fx: { mood: 4, energy: -4 }, msg: ['五十張椅子收好，里長伯請你喝一瓶豆漿。', '收完椅子，大家一起拍了團體照。'] },
            { t: '坐下吃手作餅乾', m: 10, need: { item: { 'gr.cookie': 1 } }, take: { 'gr.cookie': 1 }, fx: { hunger: 10, mood: 8 }, ex: 'x22a', msg: ['燕麥香香的，一點都不甜膩。', '分了一半給旁邊的小朋友。'] }
          ] },
        { id: 'plant', n: '社區共養盆栽', k: 'plant', x: 650, w: 40, h: 76, c: '#7cb342', c2: '#795548', code: 'GR-CM-08', desc: '每個人輪流澆水的發財樹。',
          acts: [
            { t: '輪值澆水', m: 5, skill: { garden: 1 }, fx: { mood: 3 }, flag: { gr_plant_duty: 1 }, msg: ['在輪值表上打了一個勾。', '發財樹長出一片新葉子。'] },
            { t: '幫盆栽擦葉子', m: 10, skill: { garden: 1 }, msg: ['葉子亮起來了。', '里長伯說這棵樹跟活動中心一樣老。'] }
          ] },
        { id: 'clock', n: '活動中心掛鐘', k: 'clock', x: 340, y: 30, c: '#689f38', c2: '#fffde7', code: 'GR-CM-09', desc: '底下寫著每個時段的活動。',
          acts: [
            { t: '確認課程時間', m: 2, flag: { gr_check_time: 1 }, skill: { work: 1 }, msg: ['下午三點料理教室，晚上七點合唱。', '記在手機裡了。'] },
            { t: '等下一堂課', m: 30, fx: { energy: 5 }, msg: ['趁空檔閉眼休息一下。', '時鐘走得好慢。'] }
          ] }
      ]
    },
    {
      id: 'cafe2', n: '森林咖啡館', en: 'FOREST CAFE', sub: '室內種著大樹的咖啡館',
      desc: '店中央長著一棵真正的樹，枝葉從天花板的天窗探出去。', open: [8, 20], w: 640,
      theme: { wall: '#e8f0e3', wall2: '#7a9a6b', floor: 'wood', fc: '#a1866f', trim: '#4f6f52', light: 'warm', deco: 'wood' },
      sign: 'FOREST CAFE',
      npc: [{ n: '苔苔・咖啡師', x: 60, lines: ['今天的豆子有一點莓果香。', '拉花最重要的是手要穩、心要靜。', '那棵樹比這間店還早在這裡，我們是搬進來陪它的。'] }],
      objs: [
        { id: 'bar', n: '咖啡吧台', k: 'counter', x: 20, w: 100, c: '#5d4037', c2: '#d7ccc8', code: 'GR-CF-01', desc: '磨豆機嗡嗡響，奶泡壺冒著蒸氣。',
          acts: [
            { t: '點一杯森林拿鐵', m: 20, cost: 160, fx: { mood: 9, energy: 8, hunger: 5 }, msg: ['拉花是一片小葉子。', '奶泡綿密，咖啡帶著淡淡的莓果香。'] },
            { t: '學拉花', m: 30, cost: 80, give: { 'gr.latte': 1 }, skill: { cook: 2, art: 1 }, game: { id: 'timing', label: '拉花收尾', verb: '拉', rounds: 4, zone: 0.12, speed: 1.1, pass: 65 }, msg: ['你拉出了一顆有點歪的愛心，苔苔說很有個性。', '第一次拉出完整的葉子，苔苔幫你拍照留念。'] },
            { t: '當吧台幫手（打工）', m: 120, earn: 300, daily: 1, need: { skill: { cook: 3 }, st: { energy: 15 } }, fx: { energy: -12 }, skill: { cook: 2, work: 1 }, game: { id: 'timing', label: '連續出杯', verb: '出杯', rounds: 5, zone: 0.12, speed: 1.3 }, msg: ['週末早午餐時段一口氣出了四十杯。', '有客人說：「今天的拉花特別漂亮。」'] }
          ] },
        { id: 'oven', n: '司康烤箱', k: 'oven', x: 140, c: '#8d6e63', c2: '#ffcc80', code: 'GR-CF-02', desc: '每天早上烤一次蜂蜜司康。',
          acts: [
            { t: '買一個蜂蜜司康', m: 5, cost: 85, give: { 'gr.scone': 1 }, msg: ['外酥內鬆，還附一小杯果醬。', '剛出爐的，袋子都是熱的。'] },
            { t: '用自己的蜂蜜烤司康', m: 40, need: { item: { 'gr.honey': 1, ingredient: 1 } }, take: { 'gr.honey': 1, ingredient: 1 }, give: { 'gr.scone': 4 }, skill: { cook: 2 }, msg: ['烤出四個金黃的司康，滿屋蜂蜜香。', '苔苔偷吃了一個，說要加進菜單。'] }
          ] },
        { id: 'tree', n: '店中央的大樹', k: 'tree', x: 200, w: 80, h: 180, c: '#4f6f52', c2: '#6d4c41', code: 'GR-CF-03', desc: '是一棵大葉欖仁，秋天葉子會變紅。',
          acts: [
            { t: '抬頭看樹葉', m: 15, fx: { mood: 7, energy: 3 }, msg: ['光從葉縫灑下來，像一片會動的星空。', '一隻綠繡眼從天窗飛進來又飛出去。'] },
            { t: '在樹下的許願卡寫字', m: 10, cost: 20, flag: { gr_tree_wish: 1 }, fx: { mood: 6 }, msg: ['你寫下：「希望大家都過得好。」', '許願卡用麻繩綁在最低的樹枝上。'] }
          ] },
        { id: 'table', n: '原木桌', k: 'table', x: 300, c: '#8d6e63', c2: '#c5e1a5', code: 'GR-CF-04', desc: '桌面保留了樹木原本的邊緣。',
          acts: [
            { t: '喝外帶的拿鐵配司康', m: 30, need: { item: { 'gr.latte': 1, 'gr.scone': 1 } }, take: { 'gr.latte': 1, 'gr.scone': 1 }, fx: { mood: 16, hunger: 18, energy: 8 }, ex: 'x22a', msg: ['完美的早午餐組合。', '一口司康一口拿鐵，週末就該這樣。'] },
            { t: '在這裡工作', m: 120, fx: { energy: -8 }, skill: { work: 2, code: 1 }, msg: ['樹的影子在筆電上晃，效率意外地好。', '完成了一大段工作，奶泡都涼了。'] }
          ] },
        { id: 'chair', n: '樹墩椅', k: 'chair', x: 380, c: '#795548', c2: '#a1887f', code: 'GR-CF-05', desc: '用倒下的老樹做成的椅子。',
          acts: [
            { t: '坐著寫日記', m: 20, fx: { mood: 6 }, skill: { read: 1 }, msg: ['寫下今天在綠帶看到的三件小事。', '日記本上多了一片夾著的葉子。'] },
            { t: '打個小盹', m: 30, fx: { energy: 12 }, ex: 'sleepy', msg: ['靠著樹幹睡著了，夢裡都是樹葉的聲音。', '醒來時，苔苔在你桌上放了一杯水。'] }
          ] },
        { id: 'sofa', n: '苔綠沙發', k: 'sofa', x: 420, c: '#6b8f71', c2: '#3e5641', code: 'GR-CF-06', desc: '軟到會把人吸進去。',
          acts: [
            { t: '陷在沙發裡看書', m: 60, skill: { read: 2 }, fx: { mood: 8 }, msg: ['讀完半本詩集，窗外下起了人造雨。', '翻頁聲和咖啡機聲交錯。'] },
            { t: '跟鄰座的人聊天', m: 20, fx: { mood: 7 }, msg: ['鄰座的老先生是退休的植物學家，跟你聊了半小時的苔蘚。', '一個大學生在準備園藝師考試，你們交換了筆記。'] }
          ] },
        { id: 'books', n: '植物圖鑑書櫃', k: 'bookcase', x: 540, c: '#4f6f52', c2: '#e8f0e3', code: 'GR-CF-07', desc: '可以借閱的植物圖鑑和詩集。',
          acts: [
            { t: '讀植物圖鑑', m: 40, skill: { garden: 2, read: 1 }, msg: ['原來大葉欖仁的葉子可以拿來養魚。', '學會分辨三種蕨類。'] },
            { t: '整理書櫃', m: 20, skill: { work: 1 }, fx: { mood: 2 }, msg: ['把圖鑑照科別排好。', '在書裡發現上一個讀者夾的楓葉。'] }
          ] },
        { id: 'skylight', n: '天窗', k: 'window', x: 300, y: 20, w: 110, h: 50, c: '#c8e6c9', c2: '#4f6f52', code: 'GR-CF-08', desc: '大樹的枝葉從這裡伸出去，可以看到人造太陽。', states: ['關著', '打開'],
          acts: [
            { t: '開關天窗', m: 2, set: 'toggle', fx: { mood: 2 }, msg: ['天窗打開，風吹進來，樹葉沙沙響。', '天窗關上，咖啡香又聚回來了。'] },
            { t: '在天窗光下拍照', m: 10, need: { state: 1 }, skill: { photo: 2 }, fx: { mood: 4 }, msg: ['一道光柱打在拿鐵上，像電影場景。', '拍到光裡飄著的細細塵埃。'] }
          ] }
      ]
    },
    {
      id: 'gym', n: '社區運動場', en: 'GREENBELT FIELD', sub: '投籃、跨欄、晨操，流流汗',
      desc: '紅色跑道繞著草地，籃球框的網子有點舊，但大家都玩得很認真。', open: [5, 22], w: 800,
      theme: { floor: 'concrete', fc: '#b55d4c', trim: '#f5f5f5', light: 'cool', outdoor: true },
      npc: [{ n: '阿勇教練', x: 300, lines: ['先熱身！不熱身不准跑！', '流汗是身體在說謝謝。', '累了就喝水，不要逞強。'] }],
      objs: [
        { id: 'locker', n: '置物櫃', k: 'locker', x: 10, c: '#546e7a', c2: '#cfd8dc', code: 'GR-GY-01', desc: '投十元可以用，鑰匙綁在手腕上。',
          acts: [
            { t: '換上運動服', m: 10, cost: 10, fx: { mood: 3 }, flag: { gr_gym_ready: 1 }, msg: ['換好衣服，綁緊鞋帶，準備好了。', '置物櫃裡有上一個人留下的打氣便利貼。'] },
            { t: '沖澡', m: 15, fx: { hygiene: 30, mood: 5 }, msg: ['熱水沖掉一身汗，整個人輕鬆了。', '淋浴間的水壓意外地強。'] }
          ] },
        { id: 'bench', n: '重訓長椅', k: 'bench', x: 90, c: '#37474f', c2: '#ff7043', code: 'GR-GY-02', desc: '旁邊放著幾組啞鈴。',
          acts: [
            { t: '做一組重訓', m: 30, need: { st: { energy: 20 } }, fx: { energy: -14, mood: 6 }, skill: { sport: 2 }, game: { id: 'timing', label: '呼吸節奏', verb: '推', rounds: 4, zone: 0.15, speed: 0.9 }, msg: ['手臂痠到抖，但很有成就感。', '教練說你的姿勢很標準。'] },
            { t: '坐著補水', m: 10, fx: { energy: 5 }, msg: ['大口喝水，心跳慢慢平穩。', '看著別人跑步，休息一下也好。'] }
          ] },
        { id: 'hoop', n: '籃球架', k: 'board', x: 190, w: 60, h: 140, c: '#ff7043', c2: '#eceff1', code: 'GR-GY-03', desc: '籃網有點舊，進球聲還是很清脆。',
          acts: [
            { t: '練習投籃', m: 30, need: { st: { energy: 15 } }, fx: { energy: -10, mood: 8 }, skill: { sport: 2 }, game: { id: 'timing', label: '出手時機', verb: '投', rounds: 5, zone: 0.12, speed: 1.2 }, msg: ['「唰」一聲空心進球！', '連進三球，旁邊的國中生開始幫你歡呼。'] },
            { t: '跟社區隊打半場', m: 60, need: { st: { energy: 25 } }, fx: { energy: -20, mood: 12, hygiene: -10 }, skill: { sport: 3 }, msg: ['一場打下來全身溼透，但大家笑得好開心。', '你傳了一個漂亮的助攻，隊友跟你擊掌。'] }
          ] },
        { id: 'hurdle', n: '跨欄', k: 'gate', x: 280, c: '#fafafa', c2: '#e53935', code: 'GR-GY-04', desc: '跑道上的練習跨欄。',
          acts: [
            { t: '練習跨欄', m: 30, need: { st: { energy: 20 } }, fx: { energy: -14, mood: 6 }, skill: { sport: 2 }, game: { id: 'timing', label: '起跨', verb: '跨', rounds: 4, zone: 0.13, speed: 1.3 }, msg: ['一欄、兩欄、三欄，全部跨過！', '腳勾到最後一欄，但教練說節奏很好。'] },
            { t: '慢跑三圈', m: 30, need: { st: { energy: 15 } }, fx: { energy: -12, mood: 8 }, skill: { sport: 2 }, msg: ['跑完第三圈，人造太陽剛好轉成黃昏色。', '一位阿伯跑在你旁邊，配速剛好。'] }
          ] },
        { id: 'stage', n: '晨操台', k: 'stage', x: 360, c: '#8d6e63', c2: '#ffcc80', code: 'GR-GY-05', desc: '每天早上教練在這裡帶大家做操。',
          acts: [
            { t: '跟著做晨間韻律操', m: 30, need: { hour: [5, 10] }, fx: { energy: 8, mood: 10 }, skill: { sport: 1, dance: 1 }, game: { id: 'rhythm', title: '綠帶晨操', bpm: 110, len: 25, lanes: 4 }, msg: ['一群人跟著音樂伸展，陽光剛好灑下來。', '林奶奶在你旁邊，動作比你還標準。'] },
            { t: '跳繩挑戰', m: 15, need: { st: { energy: 15 } }, fx: { energy: -10, mood: 6 }, skill: { sport: 2 }, game: { id: 'simon', pads: ['單跳', '雙腳跳', '交叉跳', '二迴旋'], rounds: 5 }, msg: ['連續跳了一百下沒斷！', '二迴旋終於成功了一次。'] }
          ] },
        { id: 'vending', n: '運動飲料販賣機', k: 'vending', x: 540, c: '#29b6f6', c2: '#ffffff', code: 'GR-GY-06', desc: '運動飲料和礦泉水。',
          acts: [
            { t: '買運動飲料', m: 2, cost: 35, give: { drink: 1 }, msg: ['冰得剛剛好。', '販賣機「咚」一聲掉下一瓶。'] },
            { t: '當場喝一瓶水', m: 3, cost: 20, fx: { energy: 5, mood: 2 }, msg: ['一口氣喝掉半瓶，活過來了。', '水好冰，喉嚨好舒服。'] }
          ] },
        { id: 'tree', n: '跑道邊的鳳凰木', k: 'tree', x: 610, c: '#e53935', c2: '#5d4037', code: 'GR-GY-07', desc: '夏天會開滿紅花。',
          acts: [
            { t: '在樹下拉筋', m: 15, fx: { energy: 4, mood: 4 }, skill: { sport: 1 }, msg: ['拉完筋，腿沒那麼緊了。', '一片紅花瓣落在你肩上。'] },
            { t: '撿鳳凰花瓣', m: 10, fx: { mood: 4 }, skill: { art: 1 }, msg: ['花瓣像一隻隻小蝴蝶。', '小時候會用它做成蝴蝶標本。'] }
          ] },
        { id: 'lamp', n: '球場照明燈', k: 'lamp', x: 720, c: '#fff9c4', c2: '#607d8b', code: 'GR-GY-08', desc: '晚上打開，球場亮得像白天。', states: ['關燈', '開燈'],
          acts: [
            { t: '打開球場燈', m: 2, need: { hour: [17, 22] }, set: 'toggle', msg: ['「啪」一聲，整個球場都亮了。', '燈一關，星星（人造的）就出來了。'] },
            { t: '夜間慢跑', m: 30, need: { state: 1, st: { energy: 15 } }, fx: { energy: -10, mood: 10 }, skill: { sport: 2 }, msg: ['晚風涼涼的，燈下的影子跟著你跑。', '跑完抬頭，人造月亮剛好升起。'] }
          ] }
      ]
    },
    {
      id: 'library2', n: '社區小圖書室', en: 'LITTLE LIBRARY', sub: '繪本、園藝書和說故事時間',
      desc: '只有一間教室大小，書架上貼著小朋友畫的書籤。', open: [9, 20], w: 560,
      theme: { wall: '#fff8e1', wall2: '#bcaaa4', floor: 'carpet', fc: '#a5d6a7', trim: '#795548', light: 'warm', deco: 'wood' },
      npc: [{ n: '書書阿姨・管理員', x: 420, lines: ['借書免費，只要記得還。', '說故事時間是下午三點，小朋友都很期待。', '押花書籤？好漂亮，可以放進我們的交換箱嗎？'] }],
      objs: [
        { id: 'picture', n: '繪本書櫃', k: 'bookcase', x: 20, c: '#ffb74d', c2: '#fff3e0', code: 'GR-LB-01', desc: '低矮的書櫃，小朋友伸手就拿得到。',
          acts: [
            { t: '讀一本繪本', m: 20, fx: { mood: 7 }, skill: { read: 1 }, msg: ['讀到一隻想去看海的蝸牛，眼眶熱熱的。', '繪本的畫好美，你翻了兩遍。'] },
            { t: '把書歸位', m: 20, skill: { work: 1 }, game: { id: 'sort', bins: ['繪本', '園藝', '料理'], n: 9, items: [['小熊去旅行', 0], ['月亮的被子', 0], ['蝸牛看海', 0], ['陽台香草園', 1], ['多肉植物入門', 1], ['堆肥小學堂', 1], ['一鍋到底家常菜', 2], ['便當百科', 2], ['烘焙新手', 2], ['小貓找媽媽', 0], ['果樹修剪', 1], ['湯品四季', 2]] }, msg: ['書櫃整整齊齊，書書阿姨笑開了。', '歸位的時候發現好幾本想讀的書。'] }
          ] },
        { id: 'garden', n: '園藝書櫃', k: 'bookcase', x: 100, c: '#7cb342', c2: '#f1f8e9', code: 'GR-LB-02', desc: '社區居民捐的園藝書，有些還有筆記。',
          acts: [
            { t: '園藝知識小測驗', m: 20, skill: { garden: 2, read: 1 }, give: { 'gr.seed_herb': 1 }, daily: 1, game: { id: 'quiz', pick: 4, qs: [
              ['植物進行光合作用主要需要？', ['只要月光', '光、水和二氧化碳', '鹽和糖'], 1],
              ['仙人掌通常比較怕什麼？', ['澆太多水', '陽光', '乾燥'], 0],
              ['蜜蜂採蜜時，同時也幫植物？', ['澆水', '除草', '傳播花粉'], 2],
              ['種子發芽通常需要？', ['適當的水分和溫度', '完全不碰水', '放進冷凍庫'], 0],
              ['葉子看起來是綠色，主要因為含有？', ['鐵鏽', '葉綠素', '墨水'], 1],
              ['向日葵的花苞在生長期常會？', ['只在晚上長', '跟著太陽轉向', '長在水裡'], 1],
              ['盆栽底部有排水孔的主要目的？', ['讓多餘的水流出，避免爛根', '讓螞蟻進去', '讓盆子變輕'], 0]
            ] }, msg: ['書書阿姨送你一包羅勒種子當獎品。', '答得很好，可以去溫室種種看了。'] },
            { t: '借一本園藝書回家', m: 15, skill: { garden: 2 }, msg: ['借了一本《陽台香草園》，裡面有前一位讀者的筆記。', '書裡夾了一張手寫卡：「祝你的植物長得好。」'] }
          ] },
        { id: 'sofa', n: '閱讀懶骨頭區', k: 'sofa', x: 190, c: '#ffcc80', c2: '#a1887f', code: 'GR-LB-03', desc: '幾個懶骨頭擠成一個軟綿綿的角落。',
          acts: [
            { t: '窩著看書', m: 60, skill: { read: 2 }, fx: { mood: 8, energy: 6 }, msg: ['看到一半睡著了，書蓋在臉上。', '一下午就這樣過去，好幸福。'] },
            { t: '陪小朋友讀書', m: 30, fx: { mood: 8 }, skill: { read: 1 }, msg: ['小朋友指著字一個一個唸，唸錯了也很可愛。', '他說長大要當圖書館員。'] }
          ] },
        { id: 'story', n: '說故事小桌', k: 'table', x: 305, c: '#ffe082', c2: '#8d6e63', code: 'GR-LB-04', desc: '下午三點，小朋友圍成一圈。',
          acts: [
            { t: '當說故事志工', m: 45, need: { hour: [14, 17] }, fx: { mood: 14, energy: -6 }, skill: { act: 2, read: 1 }, game: { id: 'simon', pads: ['小熊', '兔子', '狐狸', '貓頭鷹'], rounds: 4 }, msg: ['你學了四種動物的聲音，小朋友笑到滾在地上。', '故事說完，一個小女孩送你一張她畫的圖。'] },
            { t: '畫一張書籤', m: 20, skill: { art: 1 }, fx: { mood: 4 }, msg: ['畫了一隻抱著書的小貓。', '書籤被貼在書架上展示了。'] }
          ] },
        { id: 'desk', n: '借還書櫃台', k: 'desk', x: 395, c: '#8d6e63', c2: '#fff8e1', code: 'GR-LB-05', desc: '一台老舊的借書機和一盒手寫借書卡。',
          acts: [
            { t: '捐出押花書籤', m: 5, need: { item: { 'gr.bookmark': 1 } }, take: { 'gr.bookmark': 1 }, flag: { gr_bookmark_gift: 1 }, fx: { mood: 10 }, msg: ['書籤放進交換箱，第二天就被一個小朋友選走了。', '書書阿姨說：「你讓這裡更香了。」'] },
            { t: '圖書室值班（打工）', m: 120, earn: 180, daily: 1, fx: { energy: -6 }, skill: { work: 1, read: 2 }, msg: ['幫二十個人借還書，還修補了三本破掉的書。', '值班時間安靜得只聽得到翻書聲。'] }
          ] },
        { id: 'plant', n: '窗邊黃金葛', k: 'plant', x: 500, c: '#8bc34a', c2: '#6d4c41', code: 'GR-LB-06', desc: '藤蔓沿著書架爬了半面牆。',
          acts: [
            { t: '幫黃金葛澆水', m: 5, skill: { garden: 1 }, msg: ['藤蔓好像又長長了一點。', '書書阿姨說它是圖書室最資深的成員。'] },
            { t: '剪枝水耕', m: 15, skill: { garden: 2 }, fx: { mood: 4 }, msg: ['剪下一段插在水杯裡，幾天後就會長根。', '你把水杯放在櫃台上，大家都可以看到。'] }
          ] },
        { id: 'window', n: '綠意大窗', k: 'window', x: 220, y: 36, w: 110, h: 70, c: '#c5e1a5', c2: '#795548', code: 'GR-LB-07', desc: '窗外就是綠帶公園的樹梢。',
          acts: [
            { t: '看窗外的樹', m: 15, fx: { mood: 6, energy: 3 }, msg: ['一隻松鼠在樹枝間跳來跳去。', '樹葉被人造太陽照得透亮。'] },
            { t: '開窗透氣', m: 2, fx: { mood: 3 }, skill: { work: 1 }, msg: ['風帶進來青草的味道。', '書頁被吹得翻了幾頁。'] }
          ] }
      ]
    }
  ]
});
