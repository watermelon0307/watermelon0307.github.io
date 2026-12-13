// 新霓市・綠帶住宅區（green）加開房間：每個場所往裡面走的空間（湖畔、露營草坪、育苗室、修理工坊……）
// 格式：docs/neon-city/entry-venues.md「加開房間（延伸資料包）」；主資料包：p-green.js
// 小故事線（旗標）：
//   蜂蜜　gr_market_helper → 屋頂蜂箱 → 蜜脾 → 後場搖蜜
//   草莓　gr_plot → 育苗室草莓箱 → 共享廚房果醬 → 市集寄賣
//   同樂會 gr_member → gr_rehearsed → gr_party_food → gr_party_done → gr_proposal
//   腳踏車 內胎 → 修車三步 → gr_bike → 環湖、送花、繞錐
//   領養日 gr_adopt_vol → gr_groomed → 領養照 → gr_adopt_done
//   賞鳥　gr_bird1 → gr_bird2 → 賞鳥小冊 → gr_bird_done
//   訓犬　gr_dog_class → gr_dog_stay → gr_dog_grad
//   運動會 gr_gym_ready → gr_sports_entry → gr_trained → gr_sports_done → gr_medal_show
//   巢箱　gr_birdhouse（修理工坊）→ gr_birdhouse_up（林間小徑老松樹）
//   物品線：生豆→烘豆→掛耳包、蘋果→蘋果派→露營分享、鮮花→乾燥花→花圈、洋甘菊→花草茶、魚餌→魚→炭烤
// 上鎖的房間：屋頂蜂園 gr_market_helper、後院果園 gr_plot、二樓禮堂 gr_member、器材室 gr_gym_ready、文史修書室 學識 Lv6

/* ===== 一、綠帶公園、溫室市集 ===== */
(window.NEON_PACKS = window.NEON_PACKS || []).push({
  did: 'green',
  items: {
    'gr.honeycomb': { n: '剛割下的蜜脾' },
    'gr.pickle': { n: '自己醃的脆蘿蔔', eat: { hunger: 8, mood: 4 } },
    'gr.seedling_berry': { n: '草莓苗' },
    'gr.strawberry': { n: '溫室草莓', eat: { hunger: 6, mood: 8 } },
    'gr.jam': { n: '手熬草莓果醬' },
    'gr.apple': { n: '果園蘋果', eat: { hunger: 9, mood: 5 } },
    'gr.pie': { n: '肉桂蘋果派', eat: { hunger: 24, mood: 12 } },
    'gr.firewood': { n: '乾柴' },
    'gr.bait': { n: '一小盒魚餌' },
    'gr.fish': { n: '湖裡釣到的魚' },
    'gr.grilledfish': { n: '炭烤鮮魚', eat: { hunger: 28, mood: 10 } },
    'gr.mint': { n: '薄荷葉' },
    'gr.rose': { n: '後院玫瑰' },
    'gr.dried': { n: '乾燥花' },
    'gr.wreath': { n: '乾燥花圈' },
    'gr.vase': { n: '手捏陶花器' },
    'gr.bandana': { n: '手作寵物領巾' },
    'gr.adopt_photo': { n: '小狗的領養照' },
    'gr.catgrass': { n: '一盆貓草' },
    'gr.chamomile': { n: '洋甘菊' },
    'gr.herbtea': { n: '洋甘菊蜂蜜茶', eat: { mood: 10, energy: 8 } },
    'gr.tube': { n: '腳踏車內胎' },
    'gr.greenbean': { n: '咖啡生豆' },
    'gr.roasted': { n: '自烘咖啡豆' },
    'gr.dripbag': { n: '掛耳咖啡包', eat: { energy: 12, mood: 5 } },
    'gr.medal': { n: '社區運動會獎牌' },
    'gr.birdbook': { n: '手繪賞鳥小冊' }
  },
  rooms: {
    park: [
      { id: 'lake', n: '湖畔木棧道', desc: '木棧道沿著小湖繞一圈，水面映著人造太陽，鴨子排成一列游過去。', w: 900,
        theme: { floor: 'wood', fc: '#b08968', trim: '#5d4037', light: 'cool', outdoor: true },
        npc: [
          { n: '阿潮・租船亭管理員', x: 300, lines: ['救生衣穿好再上船，這是我唯一的堅持。', '湖不深，但鴨子很兇，不要搶牠們的麵包。', '釣到的魚可以拿去露營草坪烤，烤爐是公用的。'] },
          { n: '鷺姨・賞鳥會會長', x: 640, lines: ['看鳥要先學會安靜，鳥比你更早看到你。', '湖邊看完水鳥，林間小徑的老松樹上還有五色鳥喔。', '望遠鏡不要對著太陽，人造的也一樣。'] }
        ],
        objs: [
          { id: 'lk_sign', n: '湖畔導覽立牌', k: 'sign', x: 20, txt: 'LAKE', c: '#00838f', c2: '#e0f7fa', code: 'GR-PK-101', desc: '畫著環湖路線，一圈一點二公里。',
            acts: [
              { t: '看環湖導覽圖', m: 5, skill: { read: 1 }, fx: { mood: 2 }, msg: ['原來湖的形狀像一顆腰果。', '地圖角落有人用原子筆畫了一隻鴨子。'] },
              { t: '蓋步道紀念章', m: 3, need: { noflag: 'gr_lake_stamp' }, flag: { gr_lake_stamp: 1 }, fx: { mood: 4 }, msg: ['印章是一隻戴帽子的鴨子，你蓋在手背上。'] }
            ] },
          { id: 'lk_bike', n: '環湖腳踏車', k: 'bike', x: 80, c: '#26a69a', c2: '#37474f', code: 'GR-PK-102', desc: '租船亭旁的出租車，座墊有點硬。',
            acts: [
              { t: '租車環湖一圈', m: 30, cost: 60, need: { st: { energy: 10 } }, fx: { energy: -8, mood: 10 }, skill: { sport: 2 }, msg: ['風從湖面吹過來，一圈一下就騎完了。', '下坡的時候不小心「呀呼」了一聲。'] },
              { t: '騎自己修好的車環湖', m: 30, need: { flag: 'gr_bike', hint: '先到活動中心的修理工坊，把那台舊腳踏車修好', st: { energy: 10 } }, fx: { energy: -8, mood: 14 }, skill: { sport: 2 }, ex: 'happy', msg: ['自己修的車騎起來特別順，鏈條一點聲音都沒有。', '阿潮吹了聲口哨：「這台不是工坊那台老爺車嗎？」'] },
              { t: '幫出租車打氣', m: 10, skill: { work: 1 }, fx: { mood: 2 }, msg: ['一台一台捏過去，三台胎壓不夠。', '打氣筒「咻咻」響，手臂有點痠。'] }
            ] },
          { id: 'lk_kiosk', n: '湖畔小賣亭', k: 'stall', x: 160, c: '#ffb74d', c2: '#00695c', code: 'GR-PK-103', desc: '賣熱狗堡、魚餌和鴨飼料，招牌寫著「不賣麵包給鴨子」。',
            acts: [
              { t: '買一盒魚餌', m: 3, cost: 30, give: { 'gr.bait': 2 }, msg: ['小紙盒裡是揉好的麵糰餌，聞起來居然有點香。'] },
              { t: '吃熱狗堡', m: 10, cost: 70, fx: { hunger: 18, mood: 5 }, ex: 'x22a', msg: ['麵包烤得脆脆的，酸黃瓜給得很大方。', '邊吃邊看鴨子，鴨子也在看你。'] },
              { t: '幫忙顧小賣亭（打工）', m: 90, earn: 220, daily: 1, need: { st: { energy: 10 } }, fx: { energy: -8 }, skill: { biz: 2, work: 1 }, game: { id: 'cashier', customers: 3, goods: [['熱狗堡', 70], ['魚餌', 30], ['鴨飼料', 20], ['彈珠汽水', 45], ['冰棒', 25], ['租救生衣', 50]] }, msg: ['假日的湖邊人真多，冰棒一下就賣完。', '有個小朋友用一整把零錢買鴨飼料，你陪他慢慢數。'] }
            ] },
          { id: 'lk_dock', n: '釣魚平台', k: 'net', x: 290, c: '#8d6e63', c2: '#b0bec5', code: 'GR-PK-104', desc: '伸進湖裡的小平台，旁邊晾著撈網。',
            acts: [
              { t: '甩竿垂釣', m: 40, need: { item: { 'gr.bait': 1 } }, take: { 'gr.bait': 1 }, give: { 'gr.fish': 1 }, fx: { mood: 6 }, skill: { sport: 1 }, game: { id: 'timing', pass: 40, label: '拉竿', verb: '拉', rounds: 3, zone: 0.16, speed: 0.9 }, msg: ['浮標一沉，你手一抬——是一條巴掌大的魚！', '魚沒上鉤的時候，光看水面也挺好的。'] },
              { t: '把魚放回湖裡', m: 5, need: { item: { 'gr.fish': 1 } }, take: { 'gr.fish': 1 }, fx: { mood: 8 }, msg: ['魚尾巴一甩，濺了你一臉水就不見了。'] },
              { t: '幫忙補撈網', m: 15, skill: { craft: 1, work: 1 }, msg: ['網眼一格一格打結，阿潮說你手很巧。', '補好的地方比原本的還密。'] }
            ] },
          { id: 'lk_boat', n: '天鵝腳踏船', k: 'boat', x: 380, c: '#fafafa', c2: '#ff8a65', code: 'GR-PK-105', desc: '白色天鵝造型，脖子上掛著編號七號。',
            acts: [
              { t: '踩船遊湖', m: 40, cost: 120, need: { st: { energy: 10 } }, fx: { mood: 14, energy: -8 }, skill: { sport: 1 }, ex: 'happy', msg: ['踩到湖中央，整個公園都安靜下來。', '七號天鵝有點往右偏，你一路都在修正方向。'] },
              { t: '停在湖心漂一會兒', m: 30, cost: 80, fx: { mood: 10, energy: 8 }, ex: 'sleepy', msg: ['船輕輕晃，像躺在一張會動的床上。', '一隻蜻蜓停在天鵝的頭上，陪你漂了很久。'] }
            ] },
          { id: 'lk_buoy', n: '水質監測浮標', k: 'buoy', x: 540, c: '#ffca28', c2: '#ef5350', code: 'GR-PK-106', desc: '拉上岸保養中的小浮標，螢幕顯示湖水的溫度和酸鹼值。',
            acts: [
              { t: '讀水質數據', m: 10, skill: { read: 1, code: 1 }, msg: ['水溫二十二度，酸鹼值七點一，鴨子過得不錯。', '你發現數字每十秒跳一次。'] },
              { t: '幫忙抄水位紀錄', m: 15, skill: { work: 1 }, fx: { mood: 3 }, msg: ['把今天的水位填進表格，連續三十天都差不多。', '阿潮說這本紀錄簿比他還資深。'] }
            ] },
          { id: 'lk_scope', n: '賞鳥望遠鏡', k: 'telescope', x: 595, c: '#455a64', c2: '#80cbc4', code: 'GR-PK-107', desc: '對著湖心的小沙洲，鏡頭旁貼著水鳥圖卡。',
            acts: [
              { t: '觀察沙洲上的水鳥', m: 20, flag: { gr_bird1: 1 }, skill: { photo: 1, read: 1 }, fx: { mood: 6 }, msg: ['一隻小白鷺單腳站著，動也不動，像在等公車。', '你學會先找動靜、再對焦——鷺姨點了點頭。'] },
              { t: '幫望遠鏡擦鏡頭', m: 5, skill: { work: 1 }, fx: { mood: 2 }, msg: ['擦完之後，沙洲上的鳥突然多了三隻。'] }
            ] },
          { id: 'lk_chair', n: '湖畔躺椅', k: 'deckchair', x: 660, c: '#4db6ac', c2: '#a1887f', code: 'GR-PK-108', desc: '帆布躺椅，躺下去剛好看得到整片水面。',
            acts: [
              { t: '躺著聽水聲', m: 30, fx: { energy: 10, mood: 8 }, ex: 'sleepy', msg: ['水拍著木樁，一下，又一下。', '醒來的時候帽子蓋在臉上，不知道是誰幫的忙。'] },
              { t: '配一瓶飲料看傍晚的湖', m: 20, need: { item: { drink: 1 }, hour: [16, 20] }, take: { drink: 1 }, fx: { mood: 14, energy: 5 }, ex: 'smile', msg: ['人造太陽慢慢轉成橘色，湖面像一大片果凍。'] }
            ] },
          { id: 'lk_willow', n: '湖邊垂柳', k: 'tree', x: 760, w: 80, h: 170, c: '#7cb342', c2: '#6d4c41', code: 'GR-PK-109', desc: '柳條垂到水面，鴨子最愛躲在下面。',
            acts: [
              { t: '在柳樹下寫生', m: 40, skill: { art: 2 }, fx: { mood: 6 }, msg: ['柳條很難畫，你畫了一堆綠色的線，意外地像。', '一位爺爺站在後面看了很久，最後說：「有風。」'] },
              { t: '用零食餵鴨子', m: 15, need: { item: { snack: 1 } }, take: { snack: 1 }, fx: { mood: 10 }, ex: 'happy', msg: ['鴨子們排隊排得比人還整齊。', '最小的那隻一直搶不到，你偷偷多丟給牠一塊。'] }
            ] }
        ] },
      { id: 'camp', n: '露營草坪', desc: '公園深處的平坦草地，幾頂帳篷圍著營火圈，空氣裡有木頭燒過的味道。', w: 860,
        theme: { floor: 'grass', fc: '#5f9e45', trim: '#4e342e', light: 'dim', outdoor: true },
        npc: [{ n: '阿烽・露營社社長', x: 330, lines: ['生火三要素：乾柴、空氣、耐心。', '營火熄了要澆到摸起來是涼的，才算熄。', '林間小徑撿得到枯枝，這裡的棧板也可以劈柴。'] }],
        objs: [
          { id: 'cp_wood', n: '柴火棧板', k: 'pallet', x: 20, c: '#8d6e63', c2: '#5d4037', code: 'GR-PK-110', desc: '堆著一綑綑待劈的木頭，旁邊插著一把斧頭。',
            acts: [
              { t: '劈柴', m: 20, daily: 2, need: { st: { energy: 10 } }, give: { 'gr.firewood': 2 }, fx: { energy: -6 }, skill: { sport: 1 }, msg: ['「喀」一聲，木頭漂亮地裂成兩半。', '劈到第三根才抓到訣竅：看準、放鬆、讓斧頭自己掉下去。'] },
              { t: '把柴堆疊整齊', m: 15, skill: { work: 1 }, fx: { mood: 3 }, msg: ['一層橫、一層直，疊得像積木。', '阿烽說通風的柴堆才乾得快。'] }
            ] },
          { id: 'cp_tent', n: '出借帳篷', k: 'tent', x: 110, c: '#ff8f00', c2: '#37474f', code: 'GR-PK-111', desc: '露營社的雙人帳，營釘有點彎但還能用。', states: ['收在袋子裡', '搭好了'],
            acts: [
              { t: '搭帳篷', m: 30, need: { state: 0 }, set: 1, skill: { craft: 2 }, fx: { mood: 5, energy: -4 }, msg: ['營柱穿錯了一次，第二次就站起來了。', '最後一根營釘敲下去，帳篷挺得直直的。'] },
              { t: '鑽進帳篷午睡', m: 60, need: { state: 1 }, fx: { energy: 28, mood: 6 }, ex: 'sleepy', msg: ['帳篷裡是橘色的光，睡得像一顆被包起來的橘子。', '外面的蟲鳴變得好遠。'] },
              { t: '收帳篷', m: 15, need: { state: 1 }, set: 0, skill: { work: 1 }, msg: ['捲了兩次才塞回袋子，帳篷袋永遠比帳篷小。'] }
            ] },
          { id: 'cp_fire', n: '營火圈', k: 'campfire', x: 250, w: 50, h: 36, c: '#ff7043', c2: '#616161', code: 'GR-PK-112', desc: '石頭圍成的一圈，中間的灰還留著昨晚的形狀。', states: ['冷冷的柴堆', '燒得正旺'],
            acts: [
              { t: '堆柴生火', m: 15, need: { state: 0, item: { 'gr.firewood': 2 } }, take: { 'gr.firewood': 2 }, set: 1, skill: { craft: 1 }, fx: { mood: 4 }, msg: ['細枝搭成小塔，火苗「呼」地竄上來。', '第一根火柴就點著了，阿烽說這叫天分。'] },
              { t: '烤零食當棉花糖', m: 15, need: { state: 1, item: { snack: 1 } }, take: { snack: 1 }, fx: { hunger: 8, mood: 12 }, ex: 'x22a', msg: ['外面焦脆、裡面軟軟的，燙到嘴也要吃。', '烤太久掉進火裡一塊，大家一起默哀三秒。'] },
              { t: '圍著營火唱歌', m: 30, need: { state: 1 }, fx: { mood: 12 }, skill: { music: 2 }, game: { id: 'rhythm', title: '營火晚歌', bpm: 96, len: 20, lanes: 3 }, msg: ['大家拍著膝蓋打節拍，走音也沒人在意。', '火光把每個人的臉都照成暖色。'] },
              { t: '澆水把火熄好', m: 5, need: { state: 1 }, set: 0, skill: { work: 1 }, msg: ['「嘶——」白煙冒上來，你用手背確認灰是涼的。'] }
            ] },
          { id: 'cp_grill', n: '公用烤爐', k: 'grill', x: 330, c: '#455a64', c2: '#ff8a65', code: 'GR-PK-113', desc: '誰都能用，用完要刷乾淨。', dirt: true,
            acts: [
              { t: '烤湖裡釣到的魚', m: 30, need: { item: { 'gr.fish': 1 } }, take: { 'gr.fish': 1 }, give: { 'gr.grilledfish': 1 }, skill: { cook: 2 }, msg: ['魚皮烤得金黃，撒一點鹽就夠了。', '香味把隔壁帳篷的人都引過來。'] },
              { t: '烤一盤蔬菜拼盤', m: 40, need: { item: { ingredient: 1 } }, take: { ingredient: 1 }, fx: { hunger: 28, mood: 10 }, skill: { cook: 1 }, ex: 'x22a', msg: ['玉米刷上醬油，烤到有一點焦最好吃。', '高麗菜包在鋁箔裡悶，甜得不像話。'] },
              { t: '刷洗烤網', m: 15, clean: true, skill: { work: 1 }, fx: { hygiene: -4 }, msg: ['烤網刷到看得見原本的銀色。', '手上都是炭灰，但下一個用的人會很開心。'] }
            ] },
          { id: 'cp_table', n: '露營長桌', k: 'table', x: 420, w: 90, c: '#a1887f', c2: '#fff8e1', code: 'GR-PK-114', desc: '桌上有一盞露營燈和誰忘了帶走的撲克牌。',
            acts: [
              { t: '切蘋果派請大家吃', m: 20, need: { item: { 'gr.pie': 1 } }, take: { 'gr.pie': 1 }, flag: { gr_camp_share: 1 }, fx: { mood: 18, hunger: 12 }, ex: 'laugh', msg: ['一個派切成八塊，三十秒就不見了。阿烽說你以後露營都免費。'] },
              { t: '跟營友玩撲克牌', m: 30, fx: { mood: 8 }, skill: { read: 1 }, msg: ['你連輸三把，第四把靠一張紅心七翻盤。', '輸的人要去提水，今天不是你。'] }
            ] },
          { id: 'cp_chair', n: '月亮椅', k: 'deckchair', x: 540, c: '#5c6bc0', c2: '#8d6e63', code: 'GR-PK-115', desc: '坐下去會整個人陷進去，站起來需要決心。',
            acts: [
              { t: '窩著發呆', m: 20, fx: { mood: 6, energy: 6 }, msg: ['看雲、看樹、看別人搭帳篷搭不起來。', '什麼都沒做，但覺得今天很充實。'] },
              { t: '聽阿烽講露營故事', m: 20, fx: { mood: 7 }, skill: { read: 1 }, msg: ['他說有一次帳篷被風吹走，追了半個公園。', '「最好的裝備是會看天氣的腦袋。」他這樣總結。'] }
            ] },
          { id: 'cp_scope', n: '觀星望遠鏡', k: 'telescope', x: 620, c: '#283593', c2: '#b0bec5', code: 'GR-PK-116', desc: '露營社的寶貝，鏡筒上貼著「請溫柔」。',
            acts: [
              { t: '夜裡觀星', m: 30, need: { hour: [18, 22] }, fx: { mood: 12 }, skill: { photo: 1, read: 1 }, ex: 'smile', msg: ['穹頂的夜空模式打開了，你找到了三顆排成一線的星。', '月亮上的坑洞清楚得像可以摸到。'] },
              { t: '星空小測驗', m: 15, skill: { read: 2 }, give: { drink: 1 }, daily: 1, game: { id: 'quiz', pick: 4, qs: [
                ['離地球最近的恆星是哪一顆？', ['北極星', '太陽', '天狼星'], 1],
                ['月亮自己會發光嗎？', ['不會，它反射太陽光', '會，像燈泡一樣', '只有滿月時會'], 0],
                ['北極星可以幫我們找到哪個方向？', ['東方', '南方', '北方'], 2],
                ['太陽系裡最大的行星是？', ['木星', '地球', '火星'], 0],
                ['流星其實是什麼？', ['掉下來的星星', '太空小碎屑衝進大氣層燒起來的光', '飛機的燈'], 1],
                ['夜空中看起來最亮的恆星（不算太陽）是？', ['織女星', '北極星', '天狼星'], 2]
              ] }, msg: ['阿烽請你喝一瓶飲料：「答對的人有資格摸望遠鏡。」', '原來北極星不是最亮的那顆，你今天才知道。'] }
            ] },
          { id: 'cp_guitar', n: '露營社的木吉他', k: 'guitar', x: 680, c: '#d7a86e', c2: '#4e342e', code: 'GR-PK-117', desc: '琴身貼滿各地營區的貼紙。',
            acts: [
              { t: '彈唱一首', m: 20, need: { skill: { music: 2 } }, fx: { mood: 8 }, skill: { music: 1 }, msg: ['才彈兩個小節，隔壁帳篷就有人跟著哼。', '彈錯一個和弦，你假裝那是爵士。'] },
              { t: '學三個基本和弦', m: 30, skill: { music: 2 }, fx: { mood: 4 }, msg: ['C、G、Am——阿烽說這三個就能唱半本歌本。', '指尖壓得紅紅的，但聲音出來了。'] }
            ] },
          { id: 'cp_bins', n: '營地回收站', k: 'bins', x: 730, c: '#43a047', c2: '#1e88e5', code: 'GR-PK-118', desc: '「帶來的東西，都要帶走。」牌子上這樣寫。',
            acts: [
              { t: '把自己的垃圾分好類', m: 10, skill: { work: 1 }, fx: { mood: 3 }, msg: ['鋁箔、竹籤、瓶子，各回各家。', '分完之後手很髒，心很乾淨。'] },
              { t: '巡一圈草坪撿垃圾', m: 20, skill: { work: 1 }, fx: { mood: 5, energy: -3 }, msg: ['撿到三根營釘、一隻襪子和半包衛生紙。', '草坪恢復成沒人來過的樣子。'] }
            ] }
        ] },
      { id: 'trail', n: '林間小徑', desc: '碎石小路鑽進樹林，陽光被葉子切成一片一片，鳥叫聲比人聲多。', w: 800,
        theme: { floor: 'stone', fc: '#8a7f6a', trim: '#3e5b34', light: 'dim', outdoor: true },
        npc: [{ n: '松伯・步道志工', x: 440, lines: ['走慢一點，樹林不趕時間。', '五色鳥的叫聲像在敲木魚，「嘓嘓嘓」的就是。', '枯枝可以撿，活的樹枝不要折。'] }],
        objs: [
          { id: 'tr_gate', n: '步道口木柵', k: 'fence', x: 20, c: '#8d6e63', c2: '#5d4037', code: 'GR-PK-119', desc: '柵欄上掛著一本巡守簿和一枝綁著線的筆。',
            acts: [
              { t: '在步道口暖身', m: 10, fx: { energy: 3, mood: 3 }, skill: { sport: 1 }, msg: ['轉轉腳踝、拉拉小腿，準備好了。'] },
              { t: '在巡守簿簽名', m: 5, need: { noflag: 'gr_trail_sign' }, flag: { gr_trail_sign: 1 }, fx: { mood: 4 }, msg: ['你在今天的格子寫下名字，上一位寫的是「松伯，一切平安」。'] }
            ] },
          { id: 'tr_board', n: '生態解說牌', k: 'board', x: 125, c: '#6d4c41', c2: '#f1f8e9', code: 'GR-PK-120', desc: '介紹步道的樹和鳥，鳥的那一欄還空著一大塊。',
            acts: [
              { t: '讀解說牌', m: 10, skill: { read: 1 }, fx: { mood: 2 }, msg: ['原來這片林子的樟樹，是建城那年種的。', '上面寫：松鼠會把橡實埋起來，然後忘記埋在哪。'] },
              { t: '把賞鳥小冊貼上解說牌', m: 10, need: { item: { 'gr.birdbook': 1 } }, take: { 'gr.birdbook': 1 }, flag: { gr_bird_done: 1 }, fx: { mood: 15 }, skill: { read: 2 }, ex: 'happy', msg: ['空白的那一欄貼上了你和小朋友畫的水鳥和五色鳥。松伯戴起老花眼鏡看了很久：「這比印的好看。」'] },
              { t: '鳥類知識問答', m: 15, skill: { read: 2 }, game: { id: 'quiz', pick: 4, qs: [
                ['哪一種鳥可以倒退著飛？', ['麻雀', '蜂鳥', '鴿子'], 1],
                ['貓頭鷹大多在什麼時候活動？', ['夜晚', '正午', '只在下雨天'], 0],
                ['啄木鳥啄樹幹，主要是為了什麼？', ['幫樹按摩', '磨尖嘴巴', '找蟲吃和挖巢洞'], 2],
                ['鳥的羽毛和人體哪個部分的主要成分相同？', ['骨頭', '頭髮和指甲', '牙齒'], 1],
                ['企鵝是鳥類嗎？', ['是，只是不會飛', '不是，是魚類', '不是，是哺乳類'], 0],
                ['候鳥每年長途遷徙，主要是為了什麼？', ['躲避其他鳥的歌聲', '單純喜歡旅行', '尋找食物和適合繁殖的地方'], 2]
              ] }, msg: ['答完之後，你聽鳥叫聲的方式都不一樣了。', '松伯說下次換你出題。'] }
            ] },
          { id: 'tr_pine', n: '老松樹', k: 'tree', x: 205, w: 70, h: 170, c: '#2e7d32', c2: '#4e342e', code: 'GR-PK-121', desc: '樹幹上有幾個圓圓的洞，是五色鳥的家。',
            acts: [
              { t: '找樹上的五色鳥', m: 25, need: { flag: 'gr_bird1', hint: '先到湖畔用望遠鏡觀察水鳥，學會怎麼找鳥' }, flag: { gr_bird2: 1 }, skill: { photo: 2 }, fx: { mood: 8 }, msg: ['順著「嘓嘓嘓」的聲音往上找——樹洞口探出一顆翠綠色的頭，臉上紅黃藍都有。', '你屏住呼吸拍了一張，牠歪頭看了你一眼。'] },
              { t: '掛上自己做的巢箱', m: 20, need: { flag: 'gr_birdhouse', hint: '先到活動中心的修理工坊做一個小鳥巢箱', noflag: 'gr_birdhouse_up' }, flag: { gr_birdhouse_up: 1 }, fx: { mood: 14 }, skill: { craft: 1 }, ex: 'happy', msg: ['松伯扶著梯子，你把巢箱綁在背風的那一面。還沒下來，就有一隻山雀停在旁邊的枝頭看房子了。'] },
              { t: '抱一下樹幹', m: 5, fx: { mood: 5 }, msg: ['樹皮粗粗的，有松脂的味道。', '兩隻手還抱不滿一圈。'] },
              { t: '撿松果', m: 10, fx: { mood: 3 }, skill: { art: 1 }, msg: ['撿到一顆完整張開的，像一朵木頭做的花。', '松果放在口袋裡，走路會沙沙響。'] }
            ] },
          { id: 'tr_twigs', n: '枯枝收集箱', k: 'crate', x: 300, c: '#795548', c2: '#a1887f', code: 'GR-PK-122', desc: '步道志工把掉落的枯枝集中在這裡，露營的人可以拿。',
            acts: [
              { t: '撿枯枝當柴火', m: 20, daily: 1, give: { 'gr.firewood': 2 }, fx: { energy: -4 }, skill: { work: 1 }, msg: ['挑乾的、折起來會「啪」一聲的。', '抱了一小綑，夠生一次營火。'] },
              { t: '把路上的落枝清開', m: 20, skill: { work: 1 }, fx: { mood: 4, energy: -4 }, msg: ['昨晚的風吹下不少樹枝，清完路又好走了。', '松伯在後面喊：「謝啦！」'] }
            ] },
          { id: 'tr_wild', n: '原生野花復育箱', k: 'planter', x: 360, c: '#ab47bc', c2: '#6d4c41', code: 'GR-PK-123', desc: '志工們試著把以前這裡的野花種回來。', states: ['剛翻好土', '冒出嫩芽', '野花盛開'],
            acts: [
              { t: '撒野花種子', m: 15, cost: 20, need: { state: 0 }, set: 1, skill: { garden: 1 }, msg: ['種子細得像沙，混一點土再撒才均勻。'] },
              { t: '澆水拔雜草', m: 15, need: { state: 1 }, set: 2, daily: 1, skill: { garden: 2 }, msg: ['今天再來看，紫的、黃的小花開了一整箱。'] },
              { t: '記錄來訪的蝴蝶', m: 15, need: { state: 2 }, fx: { mood: 8 }, skill: { photo: 1, read: 1 }, msg: ['十五分鐘來了四種蝴蝶，你一隻一隻畫在紀錄表上。', '一隻小灰蝶停在你的筆上。'] },
              { t: '採種子、重新整土', m: 15, need: { state: 2 }, set: 0, daily: 1, skill: { garden: 2 }, fx: { mood: 4 }, msg: ['把種子收進紙袋，下一輪再種。'] }
            ] },
          { id: 'tr_ladder', n: '樹屋瞭望梯', k: 'ladder', x: 465, c: '#a1887f', c2: '#5d4037', code: 'GR-PK-124', desc: '通往一座小小的樹屋平台，限重兩個大人。',
            acts: [
              { t: '爬上樹屋眺望', m: 15, need: { st: { energy: 10 } }, fx: { mood: 9, energy: -5 }, skill: { sport: 1 }, msg: ['從樹頂看出去，湖像一面小鏡子。', '風一吹，整座樹屋輕輕搖，心臟也跟著搖。'] },
              { t: '在樹屋上畫速寫', m: 30, skill: { art: 2 }, fx: { mood: 5 }, msg: ['由上往下看的樹冠，像一顆顆花椰菜。', '畫到一半，一隻松鼠跑過你的腳邊。'] }
            ] },
          { id: 'tr_owl', n: '石雕貓頭鷹', k: 'statue', x: 520, c: '#90a4ae', c2: '#607d8b', code: 'GR-PK-125', desc: '頭頂被摸得發亮，據說摸了會記性變好。',
            acts: [
              { t: '摸摸牠的頭', m: 3, fx: { mood: 3 }, msg: ['涼涼的、滑滑的。你突然想起鑰匙放在哪了。'] },
              { t: '幫石雕刷青苔', m: 20, skill: { work: 1 }, fx: { mood: 4, hygiene: -3 }, msg: ['刷掉青苔，貓頭鷹的羽毛紋路都跑出來了。', '只留下背後那一小塊，松伯說那是牠的披風。'] }
            ] },
          { id: 'tr_bench', n: '樹墩長椅', k: 'bench', x: 585, c: '#8d6e63', c2: '#4e342e', code: 'GR-PK-126', desc: '用倒下的老樹鋸成的，年輪清清楚楚。',
            acts: [
              { t: '坐著聽鳥叫', m: 20, fx: { mood: 7, energy: 5 }, msg: ['閉上眼睛，至少有五種不同的聲音。', '一片葉子慢慢轉著圈掉在你膝蓋上。'] },
              { t: '數年輪', m: 10, skill: { read: 1 }, fx: { mood: 3 }, msg: ['數到六十七圈，這棵樹比這座城市還老。', '有幾圈特別窄，那幾年大概很乾。'] }
            ] },
          { id: 'tr_lamp', n: '步道太陽能燈', k: 'lamp', x: 700, c: '#fff176', c2: '#546e7a', code: 'GR-PK-127', desc: '白天存電，晚上只亮一點點，免得吵到動物。',
            acts: [
              { t: '檢查燈有沒有亮', m: 5, skill: { work: 1 }, fx: { mood: 1 }, msg: ['用手遮住感應器，燈乖乖亮了。'] },
              { t: '夜間自然觀察', m: 30, need: { hour: [18, 22] }, fx: { mood: 9 }, skill: { read: 1, photo: 1 }, msg: ['燈下聚了幾隻飛蛾，樹上有兩顆會反光的眼睛。', '你聽見貓頭鷹叫了一聲，石雕那隻沒有回答。'] }
            ] }
        ] }
    ],
    market: [
      { id: 'storage', n: '後場倉庫', desc: '捲門後面是市集的肚子：棧板、冷藏櫃、醃菜桶，還有一台手搖的搖蜜機。', w: 690,
        theme: { wall: '#eceff1', wall2: '#b0bec5', floor: 'concrete', fc: '#9e9e9e', trim: '#546e7a', light: 'cool', deco: 'brick' },
        sign: 'BACKROOM',
        npc: [{ n: '阿土・理貨小哥', x: 310, lines: ['先進先出，這四個字是倉庫的憲法。', '幫忙卸過貨的人，阿禾嬸會給頂樓的鑰匙，上面有蜂箱喔。', '蜜脾拿來這裡搖，一片可以裝兩罐。'] }],
        objs: [
          { id: 'st_pallet', n: '今早到貨的棧板', k: 'pallet', x: 25, c: '#a1887f', c2: '#8bc34a', code: 'GR-MK-101', desc: '一箱箱蔬菜還帶著產地的泥土。',
            acts: [
              { t: '幫忙卸貨分區', m: 40, need: { st: { energy: 15 } }, fx: { energy: -10 }, skill: { work: 2 }, flag: { gr_market_helper: 1 }, game: { id: 'sort', pass: 40, bins: ['冷藏', '常溫', '根莖架'], n: 9, items: [['鮮奶', 0], ['豆腐', 0], ['雞蛋', 0], ['萵苣', 0], ['白米', 1], ['麵條', 1], ['蜂蜜罐', 1], ['乾香菇', 1], ['地瓜', 2], ['馬鈴薯', 2], ['洋蔥', 2], ['南瓜', 2]] }, msg: ['整個棧板清空了。阿禾嬸從前場探頭：「以後頂樓你可以自己上去。」', '阿土拍拍你的肩：「你分得比我第一天還好。」'] },
              { t: '清點到貨數量', m: 20, skill: { biz: 1, work: 1 }, msg: ['高麗菜少了一箱，你在單子上圈起來。', '數到第四十二箱，剛好對上。'] }
            ] },
          { id: 'st_fridge', n: '走入式冷藏櫃', k: 'fridge', x: 115, w: 56, h: 120, c: '#cfd8dc', c2: '#4fc3f7', code: 'GR-MK-102', desc: '門一開就冒白煙，裡面永遠是四度。',
            acts: [
              { t: '整理冷藏貨', m: 20, skill: { work: 1 }, fx: { energy: -3 }, msg: ['把快到期的移到最前面。', '出來的時候眼鏡整個起霧。'] },
              { t: '領一份員工點心', m: 5, need: { flag: 'gr_market_helper', hint: '先幫忙卸一次貨，才算自己人' }, daily: 1, give: { snack: 1 }, msg: ['阿土從冷藏櫃角落拿出一包：「幫忙的人都有。」'] }
            ] },
          { id: 'st_barrel', n: '醃蘿蔔桶', k: 'barrel', x: 190, w: 40, h: 52, c: '#6d4c41', c2: '#fff59d', code: 'GR-MK-103', desc: '阿禾嬸的獨門配方：鹽、糖、一點辣椒，還有壓在上面的大石頭。', states: ['空桶', '醃漬中', '入味了'],
            acts: [
              { t: '切蘿蔔下桶', m: 30, need: { state: 0, item: { ingredient: 1 } }, take: { ingredient: 1 }, set: 1, skill: { cook: 2 }, msg: ['蘿蔔切成條，抓鹽、殺青，一層一層鋪進桶裡。'] },
              { t: '翻桶、壓石頭', m: 10, need: { state: 1 }, set: 2, daily: 1, skill: { cook: 1 }, msg: ['桶裡出了好多水，蘿蔔變成透亮的淡黃色，聞起來對了。'] },
              { t: '裝瓶', m: 15, need: { state: 2 }, set: 0, daily: 1, give: { 'gr.pickle': 2 }, skill: { cook: 1 }, msg: ['脆、甜、微辣。你偷吃了一條才蓋上蓋子。'] }
            ] },
          { id: 'st_spin', n: '搖蜜分裝檯', k: 'workbench', x: 250, c: '#ffb300', c2: '#8d6e63', code: 'GR-MK-104', desc: '不鏽鋼搖蜜桶配一支手搖把，桌面黏黏的。',
            acts: [
              { t: '用蜜脾搖出蜂蜜', m: 30, need: { item: { 'gr.honeycomb': 1 } }, take: { 'gr.honeycomb': 1 }, give: { 'gr.honey': 2 }, skill: { cook: 1, craft: 1 }, fx: { mood: 6 }, msg: ['搖把越轉越輕，金色的蜜順著桶壁流下來，裝了滿滿兩罐。', '舔了一下手指——這是你自己的蜂蜜。'] },
              { t: '幫蜂蜜罐貼標籤', m: 20, skill: { work: 1 }, fx: { mood: 2 }, msg: ['貼得又正又平，強迫症得到滿足。', '標籤上要手寫採收日，你的字被稱讚了。'] }
            ] },
          { id: 'st_cart', n: '寄賣補貨推車', k: 'cart', x: 360, c: '#78909c', c2: '#ef5350', code: 'GR-MK-105', desc: '要推到前場的貨都先放這裡，農友的手作品也可以寄賣。',
            acts: [
              { t: '寄賣醃蘿蔔', m: 10, need: { item: { 'gr.pickle': 1 } }, take: { 'gr.pickle': 1 }, earn: 90, daily: 2, skill: { biz: 1 }, msg: ['還沒推到前場就被熟客攔下來買走了。'] },
              { t: '寄賣草莓果醬', m: 10, need: { item: { 'gr.jam': 1 } }, take: { 'gr.jam': 1 }, earn: 160, daily: 2, skill: { biz: 1 }, msg: ['阿禾嬸幫你寫了小牌子：「社區廚房手熬，沒有加別的。」'] },
              { t: '推車到前場補貨', m: 20, fx: { energy: -4 }, skill: { work: 1 }, msg: ['輪子有一顆會歪，要用腰的力量修正。', '番茄箱空了，你剛好補上。'] }
            ] },
          { id: 'st_scale', n: '秤重包裝檯', k: 'counter', x: 430, w: 80, c: '#90a4ae', c2: '#eceff1', code: 'GR-MK-106', desc: '一台老磅秤，指針會先晃三下才停。',
            acts: [
              { t: '秤重包裝（打工）', m: 90, earn: 240, daily: 1, need: { st: { energy: 10 } }, fx: { energy: -8 }, skill: { work: 2 }, msg: ['抓一把就是六百公克，上下不差十克，你被封為「人體磅秤」。', '包了八十袋地瓜葉，手上都是菜的味道。'] },
              { t: '練習一把抓一斤', m: 15, skill: { biz: 1 }, fx: { mood: 3 }, msg: ['第一把多了，第二把少了，第三把剛剛好。'] }
            ] },
          { id: 'st_bins', n: '紙箱回收區', k: 'bins', x: 530, c: '#8d6e63', c2: '#66bb6a', code: 'GR-MK-107', desc: '壓平的紙箱疊得比人高，旁邊一籃是賣相不好的蔬果。',
            acts: [
              { t: '拆紙箱壓平', m: 15, skill: { work: 1 }, fx: { energy: -3, mood: 2 }, msg: ['踩扁紙箱的聲音意外地紓壓。', '美工刀一劃，膠帶整條撕起來。'] },
              { t: '挑醜蔬果做惜食包', m: 20, daily: 1, give: { ingredient: 1 }, skill: { cook: 1 }, msg: ['歪的紅蘿蔔、裂的番茄，煮起來一樣好吃。阿土說這包你帶回去。'] }
            ] },
          { id: 'st_ladder', n: '鋁梯', k: 'ladder', x: 615, c: '#b0bec5', c2: '#78909c', code: 'GR-MK-108', desc: '靠在貨架旁，最上面那階貼著「不要站」。',
            acts: [
              { t: '爬上去換燈管', m: 15, skill: { craft: 1 }, fx: { mood: 2 }, msg: ['新燈管一亮，倉庫角落的蜘蛛網無所遁形。'] },
              { t: '拿高處的備用紙袋', m: 10, skill: { work: 1 }, fx: { energy: -2 }, msg: ['一箱紙袋比想像中輕，下梯子要更小心。'] }
            ] },
          { id: 'st_wb', n: '進貨白板', k: 'whiteboard', x: 270, y: 36, c: '#fafafa', c2: '#546e7a', code: 'GR-MK-109', desc: '寫著今天到貨的品項，還有一行「蜂伯說蜜可以收了」。',
            acts: [
              { t: '抄今日到貨清單', m: 5, skill: { biz: 1 }, msg: ['你發現每週三一定有玉米。'] },
              { t: '更新缺貨品項', m: 10, skill: { work: 1 }, fx: { mood: 2 }, msg: ['擦掉「雞蛋：滿」，改成「雞蛋：剩兩箱」。', '順手在角落畫了一顆高麗菜。'] }
            ] }
        ] },
      { id: 'roof', n: '屋頂蜂園', desc: '爬上鐵梯就是市集的屋頂：三個蜂箱、幾箱香草和番茄，蜜蜂在頭頂畫著金色的線。', w: 740,
        theme: { floor: 'wood', fc: '#bfa07a', trim: '#6d4c41', light: 'warm', outdoor: true },
        need: { flag: 'gr_market_helper', hint: '先到後場倉庫幫忙卸一次貨，阿禾嬸才會把頂樓的鑰匙交給你' },
        npc: [{ n: '蜂伯・養蜂人', x: 240, lines: ['動作慢，蜜蜂就當你是一棵樹。', '一箱蜂一天只能取一片蜜脾，留點給牠們過日子。', '蜜脾拿去樓下後場搖，那台機器比我還老。'] }],
        objs: [
          { id: 'rf_stairs', n: '頂樓鐵梯', k: 'stairs', x: 10, c: '#78909c', c2: '#455a64', code: 'GR-MK-110', desc: '踩上去會「鏗鏗」響的鐵梯，扶手被太陽曬得溫溫的。',
            acts: [
              { t: '上下爬梯當運動', m: 10, fx: { energy: -4, mood: 3 }, skill: { sport: 1 }, msg: ['來回五趟，小腿有感覺了。'] },
              { t: '拍市集的玻璃屋頂', m: 10, fx: { mood: 5 }, skill: { photo: 1 }, msg: ['從上面看，玻璃頂像一大片魚鱗在發光。', '拍到阿禾嬸在下面對你揮手。'] }
            ] },
          { id: 'rf_suit', n: '防蜂衣置物櫃', k: 'locker', x: 105, c: '#fff8e1', c2: '#ffb300', code: 'GR-MK-111', desc: '掛著三套白色防蜂衣和帶面網的帽子。', states: ['穿著便服', '穿好防蜂衣'],
            acts: [
              { t: '穿脫防蜂衣', m: 5, set: 'toggle', fx: { mood: 2 }, msg: ['拉鍊拉到底、面網扣好，你看起來像要登陸月球。', '脫下來的時候全身是汗，但一針都沒被叮。'] },
              { t: '檢查面網有沒有破洞', m: 10, skill: { craft: 1 }, msg: ['找到一個小洞，用針線補了兩針。', '蜂伯說：「蜜蜂找洞的本事比你好，要仔細。」'] }
            ] },
          { id: 'rf_hive', n: '蜂箱', k: 'crate', x: 185, w: 60, h: 54, c: '#ffca28', c2: '#8d6e63', code: 'GR-MK-112', desc: '漆成黃色的木箱，洞口有蜜蜂排隊進出，像小小的機場。', states: ['蜜蜂忙碌中', '蜜脾飽滿'],
            acts: [
              { t: '噴煙開箱檢查', m: 20, need: { state: 0 }, set: 1, skill: { garden: 2 }, fx: { mood: 4 }, msg: ['輕輕噴兩下煙，提起巢框——封蓋的蜜脾沉甸甸的，可以收了。'] },
              { t: '取一片蜜脾', m: 20, need: { state: 1 }, set: 0, daily: 1, give: { 'gr.honeycomb': 1 }, skill: { garden: 1 }, fx: { mood: 6 }, msg: ['用蜂刷把蜜蜂輕輕掃回去，蜜脾在陽光下是透明的琥珀色。'] },
              { t: '蜜蜂知識問答', m: 15, skill: { read: 2 }, game: { id: 'quiz', pick: 4, qs: [
                ['蜂群裡負責產卵的是誰？', ['工蜂', '蜂后', '雄蜂'], 1],
                ['蜜蜂怎麼告訴同伴花在哪裡？', ['跳搖擺舞', '大聲唱歌', '留下紙條'], 0],
                ['蜂巢的巢房是什麼形狀？', ['正方形', '圓形', '六角形'], 2],
                ['蜂蜜主要是蜜蜂用什麼釀成的？', ['樹葉', '花蜜', '泥土'], 1],
                ['外出採蜜的工蜂是？', ['雌蜂', '雄蜂', '雌雄各半'], 0],
                ['蜜蜂幫花朵傳遞花粉，這件事叫什麼？', ['發酵', '光合作用', '授粉'], 2]
              ] }, msg: ['蜂伯聽你全答對，笑得皺紋都擠在一起。', '原來工蜂全是女生，你今天才知道。'] }
            ] },
          { id: 'rf_lav', n: '蜜源香草箱', k: 'planter', x: 275, c: '#9575cd', c2: '#8d6e63', code: 'GR-MK-113', desc: '種給蜜蜂吃的，人只能聞。', states: ['空箱', '薰衣草苗', '紫花盛開'],
            acts: [
              { t: '種蜜源香草', m: 15, cost: 40, need: { state: 0 }, set: 1, skill: { garden: 1 }, msg: ['薰衣草苗一株一株排好，間隔一個手掌。'] },
              { t: '澆水摘心', m: 15, need: { state: 1 }, set: 2, daily: 1, skill: { garden: 2 }, msg: ['今天來看，整箱開成一片紫色，蜜蜂已經先到了。'] },
              { t: '看蜜蜂採蜜', m: 15, need: { state: 2 }, fx: { mood: 9 }, skill: { photo: 1 }, msg: ['一隻蜜蜂的後腳掛著兩顆黃色的花粉球，像提著購物袋。'] },
              { t: '剪花穗、重新整箱', m: 10, need: { state: 2 }, set: 0, daily: 1, give: { 'gr.flower': 1 }, skill: { garden: 1 }, msg: ['剪下一把薰衣草，剩下的翻進土裡當肥。'] }
            ] },
          { id: 'rf_barrel', n: '雨水回收桶', k: 'barrel', x: 375, c: '#1976d2', c2: '#90a4ae', code: 'GR-MK-114', desc: '接屋頂排水管的大藍桶，裡面養了兩隻吃孑孓的小魚。',
            acts: [
              { t: '舀水澆屋頂菜箱', m: 10, skill: { garden: 1 }, fx: { energy: -2 }, msg: ['一瓢一瓢澆，土喝水的聲音很小但聽得到。'] },
              { t: '清濾網', m: 10, skill: { work: 1 }, fx: { hygiene: -3 }, msg: ['濾網上卡了一堆葉子和一顆彈珠。'] }
            ] },
          { id: 'rf_tomato', n: '屋頂番茄箱', k: 'planter', x: 425, c: '#e53935', c2: '#6d4c41', code: 'GR-MK-115', desc: '曬得到最多人造太陽的位置，留給番茄。', states: ['支架剛搭好', '開黃花', '紅通通'],
            acts: [
              { t: '定植番茄苗', m: 20, cost: 30, need: { state: 0 }, set: 1, skill: { garden: 1 }, msg: ['苗斜斜地種下去，蜂伯說這樣根會長得多。'] },
              { t: '綁蔓、搖花授粉', m: 15, need: { state: 1 }, set: 2, daily: 1, skill: { garden: 2 }, msg: ['今天再來，一串一串都紅了，有幾顆還被鳥啄過。'] },
              { t: '採番茄', m: 15, need: { state: 2 }, set: 0, daily: 1, give: { 'gr.tomato': 2 }, fx: { mood: 6 }, msg: ['裝了兩盒，曬過太陽的番茄有一股香氣。'] }
            ] },
          { id: 'rf_stall', n: '頂樓蜂蜜小攤', k: 'stall', x: 520, c: '#ffe082', c2: '#6d4c41', code: 'GR-MK-116', desc: '週末才開的小攤，賣屋頂的蜂蜜和蜂蠟小物。',
            acts: [
              { t: '顧蜂蜜攤（打工）', m: 90, earn: 300, daily: 1, need: { st: { energy: 10 } }, fx: { energy: -8 }, skill: { biz: 2, work: 1 }, game: { id: 'cashier', customers: 3, goods: [['百花蜜小罐', 150], ['龍眼蜜', 180], ['蜂巢蜜一盒', 260], ['蜂蠟護手膏', 120], ['蜂蠟蠟燭', 90], ['蜂蜜棒', 20]] }, msg: ['有位客人一口氣買了六罐說要寄給孫子。', '蜂蜜棒被小朋友掃光，你找零找到手軟。'] },
              { t: '拿自己的蜂蜜請客人試吃', m: 15, need: { item: { 'gr.honey': 1 } }, fx: { mood: 6 }, skill: { biz: 1 }, msg: ['「這是我自己搖的。」你說這句話的時候有點驕傲。', '客人試完眼睛一亮，問你哪一箱蜂產的。'] }
            ] },
          { id: 'rf_chair', n: '屋頂躺椅', k: 'deckchair', x: 645, c: '#ff8a65', c2: '#8d6e63', code: 'GR-MK-117', desc: '蜂伯午休的位置，他不在的時候可以借躺。',
            acts: [
              { t: '曬人造太陽', m: 30, fx: { mood: 8, energy: 8 }, ex: 'sleepy', msg: ['蜜蜂的嗡嗡聲是最好的白噪音。', '曬到一半翻面，像在煎自己。'] },
              { t: '喝一杯蜂蜜檸檬水', m: 10, need: { item: { 'gr.lemonade': 1 } }, take: { 'gr.lemonade': 1 }, fx: { mood: 10, energy: 8 }, msg: ['在產地喝，蜂蜜的味道好像更明顯。'] }
            ] }
        ] }
    ]
  }
});

/* ===== 二、玻璃溫室、街角花店 ===== */
(window.NEON_PACKS = window.NEON_PACKS || []).push({
  did: 'green',
  rooms: {
    greenhouse: [
      { id: 'nursery', n: '育苗室', desc: '一格一格的穴盤排到牆邊，每一格都住著一株剛醒來的小苗，空氣暖暖濕濕的。', w: 640,
        theme: { wall: '#f1f8e9', wall2: '#aed581', floor: 'tile', fc: '#c5b9a5', trim: '#558b2f', light: 'warm', deco: 'tile' },
        sign: 'NURSERY',
        npc: [{ n: '小穗・育苗助理', x: 350, lines: ['小苗最怕兩件事：太乾，還有太愛它。', '草莓要用毛筆幫它授粉，溫室裡沒有蜜蜂嘛。', '草莓採了可以拿去活動中心的共享廚房熬果醬喔。'] }],
        objs: [
          { id: 'nu_cab', n: '種苗櫃', k: 'cabinet', x: 20, c: '#8d6e63', c2: '#dcedc8', code: 'GR-GH-101', desc: '抽屜上貼著手寫標籤：草莓、萵苣、九層塔、「不知道是什麼」。',
            acts: [
              { t: '買一株草莓苗', m: 5, cost: 90, give: { 'gr.seedling_berry': 1 }, msg: ['小穗挑了一株最壯的給你：「這株有三片真葉了。」'] },
              { t: '整理種子標籤', m: 15, skill: { garden: 1, work: 1 }, msg: ['把「不知道是什麼」那格打開——是秋葵，你幫它正名了。', '標籤重寫一輪，字終於看得懂。'] }
            ] },
          { id: 'nu_berry', n: '草莓栽培箱', k: 'planter', x: 100, c: '#e53935', c2: '#6d4c41', code: 'GR-GH-102', desc: '架高的栽培箱，草莓垂下來才不會碰到土。', states: ['空箱', '草莓苗', '開白花', '結紅果'],
            acts: [
              { t: '定植草莓苗', m: 20, need: { flag: 'gr_plot', hint: '先在溫室櫃台租一塊小菜圃，才有栽培箱可以用', state: 0, item: { 'gr.seedling_berry': 1 } }, take: { 'gr.seedling_berry': 1 }, set: 1, skill: { garden: 1 }, msg: ['苗心要露在土外面，小穗說那是草莓的鼻子，不能埋。'] },
              { t: '用毛筆授粉', m: 15, need: { state: 1 }, set: 2, daily: 1, skill: { garden: 2 }, msg: ['今天來看，開了一排小白花。你拿毛筆一朵一朵輕輕掃過去。'] },
              { t: '疏果、鋪稻草', m: 15, need: { state: 2 }, set: 3, daily: 1, skill: { garden: 2 }, fx: { mood: 5 }, msg: ['花謝了，果子從綠變白再變紅——今天全紅了。'] },
              { t: '採草莓', m: 15, need: { state: 3 }, set: 0, daily: 1, give: { 'gr.strawberry': 3 }, fx: { mood: 10 }, ex: 'happy', msg: ['連蒂頭一起摘，裝了一小籃。忍不住先吃了籃子外面的那顆。'] }
            ] },
          { id: 'nu_tray', n: '穴盤育苗箱', k: 'planter', x: 200, w: 70, h: 32, c: '#7cb342', c2: '#455a64', code: 'GR-GH-103', desc: '七十二格的黑色穴盤，蓋著保濕的透明蓋。', states: ['空穴盤', '冒出子葉', '可以移植'],
            acts: [
              { t: '播羅勒種子', m: 15, need: { state: 0, item: { 'gr.seed_herb': 1 } }, take: { 'gr.seed_herb': 1 }, set: 1, skill: { garden: 1 }, msg: ['一格兩顆，用牙籤點進去，眼睛都快鬥雞了。'] },
              { t: '噴霧保濕', m: 10, need: { state: 1 }, set: 2, daily: 1, skill: { garden: 2 }, msg: ['子葉旁邊長出了真葉，可以搬家了。'] },
              { t: '移植、順便採一輪', m: 20, need: { state: 2 }, set: 0, daily: 1, give: { 'gr.basil': 3 }, skill: { garden: 2 }, msg: ['穴盤育的苗又多又齊，摘下來的嫩葉夠做一次青醬。'] }
            ] },
          { id: 'nu_bench', n: '嫁接工作檯', k: 'workbench', x: 290, c: '#a1887f', c2: '#c5e1a5', code: 'GR-GH-104', desc: '桌上有刀片、嫁接夾，和一排等著「換頭」的小苗。',
            acts: [
              { t: '練習嫁接', m: 30, skill: { garden: 3 }, fx: { mood: 4 }, game: { id: 'craft', name: '嫁接苗', order: true, steps: [['砧木', ['南瓜砧', '番茄砧', '茄子砧']], ['切法', ['劈接', '靠接', '插接']], ['固定', ['嫁接夾', '嫁接膠帶', '麻繩']]] }, msg: ['切口對得剛剛好，小穗說三天後就知道有沒有活。', '兩株不同的植物從今天起要一起生活了。'] },
              { t: '調配培養土', m: 20, skill: { garden: 2 }, fx: { hygiene: -4 }, msg: ['泥炭、珍珠石、蛭石，三比一比一。', '手伸進土裡拌，涼涼鬆鬆的很舒服。'] }
            ] },
          { id: 'nu_sink', n: '洗盆水槽', k: 'sink', x: 400, c: '#b0bec5', c2: '#80cbc4', code: 'GR-GH-105', desc: '堆著一疊沾滿乾土的舊花盆。', dirt: true,
            acts: [
              { t: '刷洗舊花盆', m: 20, daily: 1, give: { 'gr.pot': 1 }, skill: { work: 1 }, fx: { hygiene: -3 }, msg: ['刷乾淨的陶盆跟新的一樣，小穗說這個你拿去用。'] },
              { t: '把水槽刷乾淨', m: 10, clean: true, skill: { work: 1 }, msg: ['排水口的泥沙清掉，水流終於順了。'] }
            ] },
          { id: 'nu_feed', n: '液肥桶', k: 'barrel', x: 470, c: '#00897b', c2: '#b2dfdb', code: 'GR-GH-106', desc: '海藻液肥，味道像退潮的海邊。',
            acts: [
              { t: '稀釋液肥', m: 10, skill: { garden: 1 }, msg: ['一千倍稀釋：一瓶蓋對一大桶水。', '小穗說「薄肥勤施」，濃了反而燒根。'] },
              { t: '幫整排小苗追肥', m: 20, skill: { garden: 2 }, fx: { energy: -3 }, msg: ['提著澆水壺走完三排，小苗看起來精神多了。'] }
            ] },
          { id: 'nu_cart', n: '出苗推車', k: 'cart', x: 525, c: '#66bb6a', c2: '#455a64', code: 'GR-GH-107', desc: '三層的推車，今天要出的苗都在上面。',
            acts: [
              { t: '幫忙出苗（打工）', m: 90, earn: 260, daily: 1, need: { st: { energy: 15 } }, fx: { energy: -10 }, skill: { garden: 2, work: 1 }, msg: ['一百二十盆苗貼好標籤、裝箱上車，一盆都沒折到。', '農友來載苗的時候，誇這批長得真齊。'] },
              { t: '推車送苗到溫室', m: 15, fx: { energy: -3 }, skill: { work: 1 }, msg: ['過門檻的時候要抬一下，不然整車苗會跳起來。'] }
            ] },
          { id: 'nu_tools', n: '園藝工具牆', k: 'toolwall', x: 185, y: 40, c: '#8d6e63', c2: '#cfd8dc', code: 'GR-GH-108', desc: '每把工具後面都畫了輪廓線，少了哪把一眼就知道。',
            acts: [
              { t: '磨剪刀', m: 15, skill: { craft: 1 }, msg: ['磨完試剪一張紙，「唰」一聲俐落。'] },
              { t: '把工具掛回原位', m: 10, skill: { work: 1 }, fx: { mood: 2 }, msg: ['最後一把移植鏝掛上去，整面牆完整了。'] }
            ] },
          { id: 'nu_shelf', n: '多肉牆架', k: 'wshelf', x: 430, y: 60, c: '#a5d6a7', c2: '#8d6e63', code: 'GR-GH-109', desc: '一排胖嘟嘟的多肉，每盆都有名字。',
            acts: [
              { t: '幫多肉拍照', m: 10, skill: { photo: 1 }, fx: { mood: 4 }, msg: ['「熊童子」的葉子真的像小熊的手掌。'] },
              { t: '葉插繁殖', m: 20, skill: { garden: 2 }, msg: ['掰下一片葉子平放在土上，剩下的交給時間。'] }
            ] }
        ] },
      { id: 'orchid', n: '熱帶蘭花房', desc: '推開霧濛濛的玻璃門，溫度一下高了五度。蘭花掛在半空，水池裡浮著睡蓮。', w: 660,
        theme: { wall: '#d7ecd9', wall2: '#2e7d6b', floor: 'stone', fc: '#6d7b6a', trim: '#1b5e20', light: 'dim', deco: 'glass' },
        sign: 'TROPICS',
        npc: [{ n: '蘭姨・蘭花志工', x: 290, lines: ['蘭花不是難養，是不能用養別的花的方法養。', '它的根要透氣，所以才種在樹皮上。', '文鳥叫「湯圓」，牠會唱歌，就是有點走音。'] }],
        objs: [
          { id: 'or_vase', n: '得獎蝴蝶蘭', k: 'vase', x: 25, w: 30, h: 80, c: '#f8bbd0', c2: '#6d4c41', code: 'GR-GH-110', desc: '去年社區花展的首獎，花梗彎成一道完美的弧。',
            acts: [
              { t: '靜靜欣賞', m: 10, fx: { mood: 6 }, msg: ['十一朵花排成一列，像一群停著的白蝴蝶。'] },
              { t: '素描花形', m: 30, skill: { art: 2 }, fx: { mood: 4 }, msg: ['唇瓣的形狀比想像中複雜，畫了三次才像。', '蘭姨說你把它畫得比本人還有精神。'] }
            ] },
          { id: 'or_fern', n: '鹿角蕨', k: 'plant', x: 75, w: 44, h: 84, c: '#558b2f', c2: '#795548', code: 'GR-GH-111', desc: '釘在木板上的大蕨類，葉子真的像鹿角。',
            acts: [
              { t: '幫鹿角蕨噴水', m: 10, skill: { garden: 1 }, msg: ['噴在葉背和水苔上，它喝水的方式跟別人不一樣。'] },
              { t: '學鹿角蕨上板', m: 30, cost: 60, skill: { garden: 2, craft: 1 }, msg: ['水苔包根、釣魚線纏緊，一塊木板就是它的家。', '你的第一塊板有點歪，但蕨不介意。'] }
            ] },
          { id: 'or_pond', n: '睡蓮小水池', k: 'fountain', x: 140, c: '#4db6ac', c2: '#78909c', code: 'GR-GH-112', desc: '石砌的淺池，幾條孔雀魚在睡蓮葉下躲貓貓。', dirt: true,
            acts: [
              { t: '看睡蓮和小魚', m: 15, fx: { mood: 7, energy: 3 }, msg: ['一朵睡蓮正在慢慢打開，慢到你以為是錯覺。', '孔雀魚的尾巴像一小塊彩色的布。'] },
              { t: '撈落葉、清水面', m: 15, clean: true, skill: { work: 1 }, msg: ['撈起一網子落葉，水面又照得出人影了。'] }
            ] },
          { id: 'or_carni', n: '食蟲植物箱', k: 'planter', x: 275, c: '#c62828', c2: '#37474f', code: 'GR-GH-113', desc: '捕蠅草、豬籠草、毛氈苔，牌子寫著「請勿餵食手指」。',
            acts: [
              { t: '看捕蠅草闔起來', m: 10, fx: { mood: 5 }, skill: { garden: 1 }, msg: ['一隻小飛蟲走進去，「啪」。你和蘭姨同時倒抽一口氣。'] },
              { t: '植物知識問答', m: 15, skill: { garden: 2, read: 1 }, give: { 'gr.seed_sun': 1 }, daily: 1, game: { id: 'quiz', pick: 4, qs: [
                ['植物行光合作用時，會吸收哪一種氣體？', ['氧氣', '二氧化碳', '氦氣'], 1],
                ['捕蠅草靠什麼補充養分？', ['捕捉小昆蟲', '吃土裡的石頭', '吸別的植物的汁'], 0],
                ['仙人掌的刺，是由植物的哪個部位演化來的？', ['根', '花', '葉子'], 2],
                ['草莓表面一粒一粒的小點是什麼？', ['糖的結晶', '它真正的果實', '蟲卵'], 1],
                ['從樹幹橫切面的年輪可以看出什麼？', ['樹的年齡', '樹的名字', '樹的高度'], 0],
                ['野外的蘭花，很多是怎麼生長的？', ['泡在海水裡', '埋在沙漠沙子裡', '附著在樹幹上'], 2]
              ] }, msg: ['蘭姨送你一包向日葵種子當獎品：「答對的人適合種東西。」', '原來草莓的「籽」才是果實，你被騙了這麼多年。'] }
            ] },
          { id: 'or_cage', n: '文鳥鳥籠', k: 'birdcage', x: 375, c: '#ffd54f', c2: '#5d4037', code: 'GR-GH-114', desc: '白文鳥「湯圓」住在這裡，臉頰圓得像大福。',
            acts: [
              { t: '跟湯圓打招呼', m: 5, fx: { mood: 5 }, msg: ['牠歪頭看你，然後「啾」了一聲算是回禮。'] },
              { t: '換水添飼料', m: 10, skill: { work: 1 }, fx: { mood: 3 }, msg: ['牠在你手邊跳來跳去，監督你有沒有偷工減料。'] }
            ] },
          { id: 'or_tank', n: '水草造景缸', k: 'tank', x: 425, c: '#26a69a', c2: '#263238', code: 'GR-GH-115', desc: '一座水裡的小森林，燈一開，水草會冒出一顆顆氧氣泡。',
            acts: [
              { t: '修剪水草', m: 20, skill: { garden: 2, art: 1 }, msg: ['長鑷子伸進水裡，像在幫森林剪頭髮。'] },
              { t: '重排造景石', m: 25, skill: { art: 2 }, fx: { mood: 5 }, game: { id: 'puzzle', title: '水草造景' }, msg: ['主石偏左、副石呼應，整個缸突然有了遠近。', '小蝦馬上爬上新的石頭，表示驗收通過。'] }
            ] },
          { id: 'or_bench', n: '霧氣長椅', k: 'bench', x: 545, c: '#00695c', c2: '#4e342e', code: 'GR-GH-116', desc: '椅面永遠有一點潮，坐之前先擦一下。',
            acts: [
              { t: '坐在霧裡放空', m: 20, fx: { mood: 8, energy: 5 }, msg: ['噴霧一陣一陣飄過來，像坐在一朵雲的邊邊。'] },
              { t: '聽蘭姨講蘭花故事', m: 20, skill: { garden: 1, read: 1 }, fx: { mood: 4 }, msg: ['她說以前的人為了找一株蘭花可以走三天山路。', '「現在它自己搭電梯來了。」她指著牆上的蘭花笑。'] }
            ] },
          { id: 'or_pipes', n: '噴霧管線', k: 'pipes', x: 150, y: 12, c: '#90a4ae', c2: '#4db6ac', code: 'GR-GH-117', desc: '天花板上一排細細的噴頭，負責讓這裡像雨林。', states: ['關閉', '噴霧中'],
            acts: [
              { t: '開關噴霧', m: 2, set: 'toggle', skill: { garden: 1 }, msg: ['「嘶——」細霧從頭頂落下來，眼鏡瞬間白了。', '霧停了，葉尖還掛著一排水珠。'] },
              { t: '通一通堵住的噴頭', m: 10, skill: { craft: 1 }, msg: ['用細針戳一下，水垢掉出來，噴頭又會呼吸了。'] }
            ] },
          { id: 'or_lantern', n: '植物補光燈', k: 'lantern', x: 340, y: 14, c: '#f48fb1', c2: '#7e57c2', code: 'GR-GH-118', desc: '粉紫色的燈光，植物愛，人看起來氣色也特別好。',
            acts: [
              { t: '調整補光角度', m: 5, skill: { garden: 1 }, msg: ['往左轉一點，角落那株蘭花終於曬得到了。'] },
              { t: '在紫光下拍蘭花', m: 10, skill: { photo: 2 }, fx: { mood: 3 }, msg: ['拍出來像一張科幻電影的劇照。'] }
            ] }
        ] },
      { id: 'orchard', n: '後院果園', desc: '溫室後門外是一小片果園，蘋果樹下鋪著稻草，稻草人戴著園長的舊帽子。', w: 820,
        theme: { floor: 'grass', fc: '#9ccc65', trim: '#795548', light: 'warm', outdoor: true },
        need: { flag: 'gr_plot', hint: '先在溫室櫃台租一塊小菜圃，園長才會幫你打開後院的門' },
        npc: [{ n: '阿果伯・果園老農', x: 400, lines: ['果樹跟人一樣，修一修才有精神。', '蘋果摘兩顆、加一份食材，去活動中心的大烤箱就能烤派。', '稻草人叫阿順，他上班從不遲到。'] }],
        objs: [
          { id: 'oc_gate', n: '果園木柵門', k: 'fence', x: 20, c: '#a1887f', c2: '#5d4037', code: 'GR-GH-119', desc: '門栓是一根削過的樹枝，掛著「隨手關門，有雞」。',
            acts: [
              { t: '修門栓', m: 15, skill: { craft: 1 }, msg: ['換了一根新樹枝，削得比舊的還合。'] },
              { t: '靠著柵欄吹風', m: 10, fx: { mood: 5 }, msg: ['果園的風有一點甜，是熟蘋果的味道。', '一隻母雞從你腳邊走過去，沒有要理你的意思。'] }
            ] },
          { id: 'oc_apple', n: '蘋果樹', k: 'tree', x: 125, w: 70, h: 160, c: '#689f38', c2: '#6d4c41', code: 'GR-GH-120', desc: '枝條被果子壓得低低的，伸手就摘得到。',
            acts: [
              { t: '用採果桿摘蘋果', m: 15, daily: 1, give: { 'gr.apple': 2 }, skill: { garden: 1 }, fx: { mood: 5 }, game: { id: 'claw', pass: 40, tries: 3, prizes: ['大紅蘋果', '帶葉的蘋果', '小青蘋果', '迷你蘋果'] }, msg: ['採果桿的爪子一夾一轉，蘋果就掉進網袋。', '阿果伯說太陽那面的比較甜，下次記得。'] },
              { t: '幫果樹修枝', m: 30, skill: { garden: 2 }, fx: { energy: -5 }, msg: ['剪掉往內長的枝條，陽光照得進樹心了。', '阿果伯在下面指揮：「那根！不是，旁邊那根！」'] },
              { t: '幫小果子套袋', m: 20, skill: { garden: 2, craft: 1 }, msg: ['一顆一個紙袋，像幫蘋果穿雨衣。'] }
            ] },
          { id: 'oc_ladder', n: '採果梯', k: 'ladder', x: 210, c: '#bcaaa4', c2: '#6d4c41', code: 'GR-GH-121', desc: '三隻腳的果園梯，站在斜坡上也不會晃。',
            acts: [
              { t: '爬上去看高處的果子', m: 10, skill: { garden: 1 }, fx: { energy: -3 }, msg: ['最頂端那顆最紅，但鳥已經先訂位了。'] },
              { t: '幫阿果伯扶梯子', m: 15, skill: { work: 1 }, fx: { mood: 5 }, msg: ['他一邊剪一邊跟你講每棵樹的脾氣。'] }
            ] },
          { id: 'oc_crate', n: '選果木箱', k: 'crate', x: 260, w: 50, h: 40, txt: 'APPLE', c: '#8d6e63', c2: '#ef5350', code: 'GR-GH-122', desc: '剛摘下的蘋果先放這裡，再照大小和賣相分級。',
            acts: [
              { t: '選果分級', m: 20, skill: { biz: 1, garden: 1 }, msg: ['大的、圓的放一邊，碰傷的留下來做果醬。', '你發現歪的那幾顆其實最香。'] },
              { t: '當場吃一顆蘋果', m: 5, need: { item: { 'gr.apple': 1 } }, take: { 'gr.apple': 1 }, fx: { hunger: 9, mood: 7 }, ex: 'x22a', msg: ['在衣服上擦兩下就咬，「喀」一聲汁都噴出來。'] }
            ] },
          { id: 'oc_pumpkin', n: '南瓜畦', k: 'planter', x: 335, w: 100, h: 44, c: '#fb8c00', c2: '#5d4037', code: 'GR-GH-123', desc: '藤蔓長得比人走路還快的一塊地。', states: ['剛整好地', '藤蔓爬滿', '結了大南瓜'],
            acts: [
              { t: '種南瓜', m: 15, cost: 30, need: { state: 0 }, set: 1, skill: { garden: 1 }, msg: ['挖一個淺坑放三顆種子，阿果伯說最後只留最壯的一株。'] },
              { t: '清晨人工授粉', m: 15, need: { state: 1 }, set: 2, daily: 1, skill: { garden: 2 }, msg: ['把雄花摘下來對著雌花點一點——過了一天，南瓜已經像籃球那麼大。'] },
              { t: '採收南瓜', m: 20, need: { state: 2 }, set: 0, daily: 1, give: { ingredient: 2 }, fx: { mood: 6, energy: -4 }, msg: ['抱起來沉甸甸的，夠煮一大鍋湯。'] }
            ] },
          { id: 'oc_cart', n: '運果推車', k: 'cart', x: 460, c: '#8bc34a', c2: '#5d4037', code: 'GR-GH-124', desc: '木輪推車，把手磨得發亮。',
            acts: [
              { t: '送蘋果到市集（打工）', m: 60, earn: 200, daily: 1, need: { st: { energy: 10 } }, fx: { energy: -8 }, skill: { work: 1, biz: 1 }, msg: ['一車蘋果推到市集，阿禾嬸當場開箱擺上架。', '路上被三個人問「怎麼賣」，你都說「到市集買」。'] },
              { t: '幫推車輪軸上油', m: 10, skill: { craft: 1 }, msg: ['「嘰嘎」聲不見了，推起來輕了一半。'] }
            ] },
          { id: 'oc_scare', n: '稻草人阿順', k: 'mannequin', x: 540, c: '#ffcc80', c2: '#8d6e63', code: 'GR-GH-125', desc: '穿著格子襯衫，頭上的草帽是園長以前戴的。',
            acts: [
              { t: '幫阿順換造型', m: 10, skill: { style: 1 }, fx: { mood: 5 }, msg: ['圍巾換個打法，阿順今天走文青路線。', '你把他的帽子轉了四十五度，鳥好像真的比較怕。'] },
              { t: '揮手趕偷吃的鳥', m: 10, fx: { mood: 4, energy: -3 }, msg: ['你一喊，鳥飛了；你一轉身，鳥又回來了。'] }
            ] },
          { id: 'oc_bench', n: '樹下野餐椅', k: 'bench', x: 600, c: '#8d6e63', c2: '#4e342e', code: 'GR-GH-126', desc: '放在兩棵樹中間，整天都有樹蔭。',
            acts: [
              { t: '在果樹下吃蘋果派', m: 15, need: { item: { 'gr.pie': 1 } }, take: { 'gr.pie': 1 }, fx: { hunger: 24, mood: 14 }, ex: 'x22a', msg: ['在蘋果樹下吃蘋果派，樹應該不會介意吧。'] },
              { t: '躺著午睡', m: 30, fx: { energy: 14, mood: 4 }, ex: 'sleepy', msg: ['醒來時肚子上多了一片葉子。'] }
            ] },
          { id: 'oc_citrus', n: '老柑橘樹', k: 'tree', x: 720, c: '#33691e', c2: '#5d4037', code: 'GR-GH-127', desc: '果子還是綠的，但花已經香得不得了。',
            acts: [
              { t: '聞橘子花', m: 5, fx: { mood: 5 }, msg: ['白色的小花，香味比果子還早到。'] },
              { t: '幫忙疏果', m: 20, skill: { garden: 2 }, msg: ['一枝只留兩顆，剩下的才會長得大。捨不得也要剪。'] },
              { t: '撿落果去堆肥', m: 15, skill: { garden: 1 }, fx: { hygiene: -3 }, msg: ['撿了半桶，溫室的堆肥箱今天有口福了。'] }
            ] }
        ] }
    ],
    florist: [
      { id: 'studio', n: '花藝工作室', desc: '花店後面的小房間，天花板倒掛著一束束乾燥花，桌上散著花剪和鐵絲。', w: 580,
        theme: { wall: '#f7efe7', wall2: '#c9ada7', floor: 'wood', fc: '#b7937a', trim: '#6d597a', light: 'warm', deco: 'brick' },
        sign: 'ATELIER',
        npc: [{ n: '阿蘿・乾燥花職人', x: 320, lines: ['乾燥花不是死掉的花，是慢下來的花。', '鮮花掛上去，隔天就能收，做成花圈可以放一整年。', '活動中心的工坊可以捏花器，捏好拿來，我幫你擺上展示台。'] }],
        objs: [
          { id: 'sd_rack', n: '倒掛乾燥花架', k: 'rack', x: 20, c: '#a1887f', c2: '#ce93d8', code: 'GR-FL-101', desc: '一根橫桿、幾個夾子，通風的角落就是最好的乾燥機。', states: ['空架', '風乾中', '乾燥完成'],
            acts: [
              { t: '把鮮花倒掛風乾', m: 15, need: { state: 0, item: { 'gr.flower': 1 } }, take: { 'gr.flower': 1 }, set: 1, skill: { craft: 1 }, msg: ['去掉下面的葉子，綁成小束倒掛起來。'] },
              { t: '檢查乾燥程度', m: 5, need: { state: 1 }, set: 2, daily: 1, skill: { craft: 1 }, msg: ['花瓣摸起來像紙一樣沙沙的，顏色沉成了霧霧的粉紫。'] },
              { t: '收下乾燥花', m: 10, need: { state: 2 }, set: 0, daily: 1, give: { 'gr.dried': 2 }, fx: { mood: 4 }, msg: ['輕輕拿下來，有幾片花瓣還是掉了，阿蘿說那叫自然。'] }
            ] },
          { id: 'sd_bench', n: '花圈工作檯', k: 'workbench', x: 105, c: '#8d6e63', c2: '#f8bbd0', code: 'GR-FL-102', desc: '桌面被熱熔膠燙出好幾個小圓點。',
            acts: [
              { t: '做乾燥花圈', m: 40, need: { item: { 'gr.dried': 2 } }, take: { 'gr.dried': 2 }, give: { 'gr.wreath': 1 }, skill: { craft: 3, art: 1 }, game: { id: 'craft', pass: 40, name: '乾燥花圈', order: false, steps: [['底圈', ['藤圈', '麥稈圈', '鐵絲圈']], ['主花', ['玫瑰', '繡球', '千日紅', '麥穗']], ['點綴', ['尤加利葉', '棉花', '松果', '滿天星']], ['緞帶', ['亞麻', '墨綠絲絨', '不綁']]] }, msg: ['順著同一個方向一束一束疊上去，花圈慢慢長滿了。', '掛起來退後兩步看——阿蘿說可以賣了。'] },
              { t: '用後院玫瑰包花束', m: 30, need: { item: { 'gr.rose': 2 } }, take: { 'gr.rose': 2 }, give: { 'gr.bouquet': 1 }, skill: { art: 2 }, fx: { mood: 6 }, msg: ['自己種的玫瑰刺特別多，但香味也特別濃。'] },
              { t: '清掃桌上的花屑', m: 10, skill: { work: 1 }, fx: { mood: 2 }, msg: ['掃起來的碎花瓣捨不得丟，裝進小玻璃瓶。'] }
            ] },
          { id: 'sd_vase', n: '花器展示台', k: 'vase', x: 215, c: '#bcaaa4', c2: '#6d597a', code: 'GR-FL-103', desc: '一個空的台座，等一個對的花器。',
            acts: [
              { t: '把手捏花器擺上展示台', m: 10, need: { item: { 'gr.vase': 1 } }, take: { 'gr.vase': 1 }, flag: { gr_vase_show: 1 }, fx: { mood: 12 }, skill: { art: 1 }, ex: 'happy', msg: ['歪歪的瓶口反而剛好托住一枝桔梗。阿蘿在底下貼了小卡：「社區工坊・手捏」。'] },
              { t: '練習「一枝花」插法', m: 20, skill: { art: 2 }, fx: { mood: 4 }, msg: ['只有一枝花的時候，角度就是全部。', '轉了十幾次，終於找到它最好看的那一面。'] }
            ] },
          { id: 'sd_easel', n: '設計草圖架', k: 'easel', x: 260, c: '#d7ccc8', c2: '#6d4c41', code: 'GR-FL-104', desc: '夾著下個月婚禮的花拱門草圖。',
            acts: [
              { t: '畫花禮設計圖', m: 30, skill: { art: 2 }, msg: ['先畫輪廓，再填顏色，最後才決定是哪些花。'] },
              { t: '練習配色', m: 20, skill: { art: 1, style: 1 }, fx: { mood: 3 }, msg: ['粉配灰綠很溫柔，橘配深紫很大膽。', '阿蘿說配色沒有對錯，只有「這是誰的花」。'] }
            ] },
          { id: 'sd_fridge', n: '花材冰箱', k: 'fridge', x: 320, c: '#e1bee7', c2: '#90a4ae', code: 'GR-FL-105', desc: '放進口花材的小冰箱，門上貼著「不是飲料」。',
            acts: [
              { t: '整理花材', m: 15, skill: { work: 1 }, msg: ['把花腳斜剪一刀再放回水桶，它們又能多撐三天。'] },
              { t: '買一把零碼花材', m: 5, cost: 60, give: { 'gr.flower': 1 }, msg: ['訂單剩下的幾枝湊成一把，半價，很划算。'] }
            ] },
          { id: 'sd_form', n: '花禮服人台', k: 'mannequin', x: 385, c: '#f8bbd0', c2: '#6d597a', code: 'GR-FL-106', desc: '身上別滿練習用的胸花和花冠。',
            acts: [
              { t: '幫人台別胸花', m: 20, skill: { style: 2, art: 1 }, msg: ['別在左邊、靠近心臟的位置，這是規矩。'] },
              { t: '用鮮花編花冠', m: 30, need: { item: { 'gr.flower': 1 } }, take: { 'gr.flower': 1 }, skill: { style: 2, craft: 1 }, fx: { mood: 8 }, ex: 'smile', msg: ['編完先戴在自己頭上照鏡子，再戴回人台。'] }
            ] },
          { id: 'sd_sewing', n: '緞帶車縫機', k: 'sewing', x: 435, c: '#b39ddb', c2: '#5d4037', code: 'GR-FL-107', desc: '專門車緞帶邊和花束布套的老機器。',
            acts: [
              { t: '車緞帶邊', m: 20, skill: { craft: 2 }, msg: ['緞帶很滑，要一邊拉一邊送。', '車出來的邊直得像用尺畫的。'] },
              { t: '趕婚禮佈置訂單（打工）', m: 120, earn: 480, daily: 1, need: { skill: { art: 3 }, st: { energy: 15 } }, fx: { energy: -12 }, skill: { art: 2, biz: 1 }, msg: ['八十個桌花緞帶套，一口氣車完，手指都在抖。', '阿蘿說新人指定「要像森林」，你做到了。'] }
            ] },
          { id: 'sd_tools', n: '花剪工具牆', k: 'toolwall', x: 115, y: 40, c: '#8d6e63', c2: '#b0bec5', code: 'GR-FL-108', desc: '花剪、鐵絲剪、除刺器，各有各的位置。',
            acts: [
              { t: '保養花剪', m: 10, skill: { craft: 1 }, msg: ['擦掉樹液、點一滴油，剪刀開合又順了。'] },
              { t: '分類鐵絲和花藝膠帶', m: 10, skill: { work: 1 }, fx: { mood: 2 }, msg: ['二十二號、二十四號、二十六號，粗細分好。'] }
            ] },
          { id: 'sd_cork', n: '訂單軟木板', k: 'cork', x: 490, y: 44, c: '#d7a86e', c2: '#6d597a', code: 'GR-FL-109', desc: '釘滿訂單，最上面一張寫著「徵：乾燥花圈，價錢好談」。',
            acts: [
              { t: '交付花圈訂單', m: 10, need: { item: { 'gr.wreath': 1 } }, take: { 'gr.wreath': 1 }, earn: 350, daily: 1, skill: { biz: 1 }, msg: ['客人是新開的民宿，說要掛在大門上當招牌。'] },
              { t: '幫訂單寫祝福小卡', m: 15, skill: { read: 1, art: 1 }, fx: { mood: 4 }, msg: ['「願你的每一天都有花。」寫完自己也被療癒了。'] }
            ] }
        ] },
      { id: 'yard', n: '後院花圃', desc: '花店的後門通到一個小院子，白柵欄圍著玫瑰和薰衣草，隔壁的金絲雀在唱歌。', w: 720,
        theme: { floor: 'grass', fc: '#a5c882', trim: '#8d6e63', light: 'warm', outdoor: true },
        npc: [{ n: '花婆婆・隔壁鄰居', x: 530, lines: ['這片玫瑰是我年輕的時候幫忙種的，現在換你們顧了。', '上次收到的那束花，我插了整整兩個禮拜。', '騎車送花要慢慢騎，花比雞蛋還怕震。'] }],
        objs: [
          { id: 'yd_fence', n: '白色矮柵欄', k: 'fence', x: 15, c: '#fafafa', c2: '#bdbdbd', code: 'GR-FL-110', desc: '油漆有點剝落，爬藤從縫裡鑽過來。',
            acts: [
              { t: '重新刷白漆', m: 30, skill: { craft: 2 }, fx: { hygiene: -4, mood: 4 }, msg: ['刷完一整排，手上、鼻子上也都白了。'] },
              { t: '隔著柵欄打招呼', m: 10, fx: { mood: 5 }, msg: ['花婆婆從隔壁探出頭：「吃飽沒？」'] }
            ] },
          { id: 'yd_rose', n: '玫瑰花床', k: 'planter', x: 115, c: '#d81b60', c2: '#6d4c41', code: 'GR-FL-111', desc: '老欉的庭園玫瑰，一季可以開好幾輪。', states: ['剛修剪完', '冒出紅芽', '含苞', '盛開'],
            acts: [
              { t: '鬆土施肥', m: 15, cost: 20, need: { state: 0 }, set: 1, skill: { garden: 1 }, msg: ['沿著根的外圈挖一道淺溝，把肥埋進去。'] },
              { t: '抓蟲、澆水', m: 15, need: { state: 1 }, set: 2, daily: 1, skill: { garden: 2 }, msg: ['紅色的新芽長成了枝條，頂端鼓出一顆顆花苞。'] },
              { t: '摘側芽、等花開', m: 10, need: { state: 2 }, set: 3, daily: 1, skill: { garden: 1 }, fx: { mood: 6 }, msg: ['今天一進院子就聞到了——全開了。'] },
              { t: '剪玫瑰', m: 15, need: { state: 3 }, set: 0, daily: 1, give: { 'gr.rose': 3 }, fx: { mood: 8 }, msg: ['留五片葉子的位置下刀，這樣下一輪才會再開。'] }
            ] },
          { id: 'yd_bike', n: '送花腳踏車', k: 'bike', x: 215, c: '#80cbc4', c2: '#5d4037', code: 'GR-FL-112', desc: '前面有個大藤籃，後座綁著木箱，鈴鐺的聲音很清脆。',
            acts: [
              { t: '騎車送花（打工）', m: 60, earn: 260, daily: 1, need: { flag: 'gr_bike', hint: '先到活動中心的修理工坊修好一台腳踏車，證明你會騎也會顧車', st: { energy: 15 } }, fx: { energy: -10, mood: 6 }, skill: { work: 1, sport: 1 }, msg: ['送了五束花，每個開門的人都先「哇」一聲。', '最後一站是診所，溫護理師把花插在掛號櫃台上。'] },
              { t: '擦車、鏈條上油', m: 15, skill: { craft: 1 }, msg: ['藤籃也刷了一遍，裡面掉出兩片乾掉的花瓣。'] },
              { t: '把花束放進車籃拍照', m: 10, need: { item: { 'gr.bouquet': 1 } }, skill: { photo: 2 }, fx: { mood: 5 }, msg: ['花束、藤籃、白柵欄——這張可以當花店的明信片。'] }
            ] },
          { id: 'yd_barrel', n: '接雨水的木桶', k: 'barrel', x: 290, c: '#795548', c2: '#4fc3f7', code: 'GR-FL-113', desc: '屋簷的雨鏈直接接進來，水面漂著一片花瓣。',
            acts: [
              { t: '舀水澆花', m: 10, skill: { garden: 1 }, msg: ['澆在根部，不要淋到花，小蒔交代過的。'] },
              { t: '刷掉桶邊的青苔', m: 10, skill: { work: 1 }, fx: { hygiene: -3 }, msg: ['木桶露出原本的顏色，鐵箍也擦亮了。'] }
            ] },
          { id: 'yd_lav', n: '薰衣草叢', k: 'flowers', x: 335, w: 90, c: '#9575cd', c2: '#7cb342', code: 'GR-FL-114', desc: '走過去褲管蹭到，會香一整天。',
            acts: [
              { t: '剪幾枝薰衣草', m: 10, daily: 1, give: { 'gr.flower': 1 }, skill: { garden: 1 }, msg: ['綁成一小把，可以拿進工作室倒掛風乾。'] },
              { t: '蹲下來聞一聞', m: 5, fx: { mood: 5, energy: 2 }, msg: ['深吸一口，肩膀自己就放下來了。'] }
            ] },
          { id: 'yd_cage', n: '花婆婆的金絲雀', k: 'birdcage', x: 440, c: '#fff176', c2: '#8d6e63', code: 'GR-FL-115', desc: '掛在柵欄邊曬太陽，一高興就唱個不停。',
            acts: [
              { t: '聽金絲雀唱歌', m: 10, fx: { mood: 6 }, msg: ['一長串顫音，像有人在很遠的地方搖鈴。'] },
              { t: '跟著牠的調子哼', m: 15, fx: { mood: 5 }, skill: { music: 1 }, game: { id: 'rhythm', title: '金絲雀之歌', bpm: 96, len: 18, lanes: 3 }, msg: ['你哼一句，牠接一句，花婆婆在旁邊拍手。', '牠唱得比你準，但你比較大聲。'] }
            ] },
          { id: 'yd_bench', n: '鑄鐵花園椅', k: 'bench', x: 485, c: '#546e7a', c2: '#cfd8dc', code: 'GR-FL-116', desc: '捲捲的鐵花椅背，坐墊是花婆婆縫的。',
            acts: [
              { t: '坐下來喝口茶', m: 20, fx: { mood: 6, energy: 6 }, msg: ['院子裡只有剪刀聲和鳥叫。'] },
              { t: '陪花婆婆聊天', m: 20, need: { flag: 'gr_gift_flower', hint: '先在花店收銀檯把一束花送給鄰居奶奶，她才認得你' }, daily: 1, give: { 'gr.cookie': 1 }, fx: { mood: 12 }, ex: 'happy', msg: ['她一看到你就說：「送花的那個孩子！」然後硬塞給你一包餅乾。'] }
            ] },
          { id: 'yd_ladder', n: '修剪梯', k: 'ladder', x: 580, c: '#bcaaa4', c2: '#795548', code: 'GR-FL-117', desc: '靠著牆，旁邊是爬到二樓的爬藤玫瑰。',
            acts: [
              { t: '修剪爬藤玫瑰', m: 25, skill: { garden: 2 }, fx: { energy: -4 }, msg: ['把往外衝的枝條綁回牆上，它才會乖乖往上爬。'] },
              { t: '掛上小燈串', m: 15, skill: { craft: 1 }, fx: { mood: 4 }, msg: ['傍晚插上電，院子變成一個小小的星空。'] }
            ] },
          { id: 'yd_sign', n: '手寫花名立牌', k: 'sign', x: 635, txt: 'GARDEN', c: '#fff8e1', c2: '#a26769', code: 'GR-FL-118', desc: '每種花一塊小木牌，有幾塊字已經被雨洗淡了。',
            acts: [
              { t: '重寫褪色的花名牌', m: 10, skill: { art: 1 }, fx: { mood: 2 }, msg: ['「大馬士革玫瑰」七個字，寫到牌子差點不夠長。'] },
              { t: '對著牌子認花', m: 10, skill: { read: 1, garden: 1 }, msg: ['原來那叢一直以為是雜草的，叫做「貓薄荷」。'] }
            ] }
        ] }
    ]
  }
});

/* ===== 三、寵物用品店、寵物公園、社區診所 ===== */
(window.NEON_PACKS = window.NEON_PACKS || []).push({
  did: 'green',
  rooms: {
    petshop: [
      { id: 'groom', n: '寵物美容室', desc: '門一開就是香波和吹風機的味道，美容桌上一隻貴賓正被吹成一朵雲。', w: 600,
        theme: { wall: '#e3f2fd', wall2: '#90caf9', floor: 'tile', fc: '#e0f7fa', trim: '#0288d1', light: 'cool', deco: 'tile' },
        sign: 'GROOMING',
        npc: [{ n: '泡泡・寵物美容師', x: 270, lines: ['洗澡三步驟：沖濕、搓泡、沖到沒有滑滑的。', '領養日要到了，店裡收容的小狗「饅頭」還沒洗澡呢。', '吹風機要一直動，停在同一個地方狗狗會燙。'] }],
        objs: [
          { id: 'gm_tub', n: '寵物洗澡槽', k: 'sink', x: 25, w: 80, h: 56, c: '#b3e5fc', c2: '#0277bd', code: 'GR-PS-101', desc: '有防滑墊和小蓮蓬頭的深水槽，邊緣掛著一隻橡皮鴨。', dirt: true,
            acts: [
              { t: '幫待領養的饅頭洗澡', m: 30, need: { flag: 'gr_adopt_vol', hint: '先在店裡的領養日海報報名當志工', noflag: 'gr_groomed' }, flag: { gr_groomed: 1 }, fx: { mood: 10, hygiene: -8 }, skill: { work: 1 }, ex: 'happy', msg: ['灰撲撲的小狗洗完變成奶油色。饅頭甩了你一身水，然後舔了你的手。泡泡說：「帥了，可以去旅館那邊拍領養照了。」'] },
              { t: '幫客人的狗洗澡（打工）', m: 90, earn: 280, daily: 1, need: { st: { energy: 15 } }, fx: { energy: -10, hygiene: -10 }, skill: { work: 2 }, msg: ['一隻黃金獵犬的毛量，等於三隻柴犬加一條毯子。', '洗了四隻，最後一隻全程在唱歌。'] },
              { t: '刷洗澡槽', m: 15, clean: true, skill: { work: 1 }, msg: ['排水孔撈出一團毛，夠再做一隻小狗。'] }
            ] },
          { id: 'gm_table', n: '美容桌', k: 'table', x: 130, w: 80, c: '#eceff1', c2: '#0288d1', code: 'GR-PS-102', desc: '可以升降的不鏽鋼桌，上面有一隻練習用的毛絨假狗。',
            acts: [
              { t: '練習修毛造型', m: 30, cost: 50, skill: { style: 2, craft: 1 }, fx: { mood: 5 }, game: { id: 'craft', name: '寵物造型', order: true, steps: [['頭型', ['泰迪熊頭', '蘑菇頭', '獅子頭']], ['耳朵', ['圓圓耳', '長垂耳', '綁蝴蝶結']], ['尾巴', ['球球尾', '自然尾', '旗子尾']]] }, msg: ['假狗被你修成一顆完美的蘑菇。', '泡泡拿梳子檢查：「左右一樣高，及格！」'] },
              { t: '幫等待的狗狗梳毛', m: 15, fx: { mood: 6 }, skill: { work: 1 }, msg: ['梳到下巴的時候，牠舒服得後腳一直踢。'] }
            ] },
          { id: 'gm_washer', n: '毛巾洗烘機', k: 'washer', x: 235, c: '#fafafa', c2: '#4fc3f7', code: 'GR-PS-103', desc: '一天要轉八次，裡面永遠有毛巾。',
            acts: [
              { t: '洗一批毛巾', m: 20, skill: { work: 1 }, msg: ['丟進去之前先抖一抖，不然濾網會哭。'] },
              { t: '摺烘好的毛巾', m: 10, skill: { work: 1 }, fx: { mood: 3 }, msg: ['剛烘好的毛巾熱熱的，抱著捨不得放下。'] }
            ] },
          { id: 'gm_cab', n: '香波保養櫃', k: 'cabinet', x: 300, c: '#b2ebf2', c2: '#00838f', code: 'GR-PS-104', desc: '燕麥、蘆薈、低敏，一瓶一瓶排得像圖書館。',
            acts: [
              { t: '研究香波成分', m: 10, skill: { read: 1 }, msg: ['原來狗的皮膚比人薄，不能用人的洗髮精。'] },
              { t: '買一條寵物領巾', m: 5, cost: 120, give: { 'gr.bandana': 1 }, msg: ['選了黃底白點的，泡泡說拍領養照戴這個最加分。'] }
            ] },
          { id: 'gm_tree', n: '等待區貓跳台', k: 'cattree', x: 375, c: '#bcaaa4', c2: '#81d4fa', code: 'GR-PS-105', desc: '等剪指甲的貓都窩在最高那一層，假裝自己不在。',
            acts: [
              { t: '陪等美容的貓玩', m: 15, fx: { mood: 8 }, msg: ['一隻虎斑從上層伸手拍你的頭，拍完裝沒事。'] },
              { t: '幫忙安撫要剪指甲的貓', m: 15, skill: { work: 1 }, fx: { mood: 4 }, msg: ['你負責摸下巴，泡泡負責剪，合作無間。', '剪完牠瞪了你一眼，但還是吃了你手上的零食。'] }
            ] },
          { id: 'gm_rack', n: '寵物雨衣小衣架', k: 'rack', x: 435, c: '#ffcc80', c2: '#0288d1', code: 'GR-PS-106', desc: '黃色小雨衣、條紋背心，尺寸從吉娃娃到哈士奇。',
            acts: [
              { t: '幫店貓芝麻試穿雨衣', m: 10, fx: { mood: 8 }, skill: { style: 1 }, ex: 'laugh', msg: ['芝麻穿上雨衣後整隻僵住，然後慢動作倒下。'] },
              { t: '依尺寸整理衣架', m: 10, skill: { work: 1 }, msg: ['從小排到大，最大那件你自己都穿得下。'] }
            ] },
          { id: 'gm_stool', n: '美容師圓凳', k: 'stool', x: 530, c: '#0288d1', c2: '#eceff1', code: 'GR-PS-107', desc: '有輪子的小圓凳，泡泡坐著它滑來滑去。',
            acts: [
              { t: '坐著看泡泡修毛', m: 20, skill: { style: 1 }, fx: { mood: 4 }, msg: ['剪刀在她手上像在跳舞，毛一片一片飄下來。'] },
              { t: '掃地上的毛', m: 10, skill: { work: 1 }, fx: { mood: 2 }, msg: ['掃起來一大團，白的、棕的、黑的，像一球冰淇淋。'] }
            ] },
          { id: 'gm_mirror', n: '美容鏡', k: 'wmirror', x: 135, y: 44, c: '#e1f5fe', c2: '#0277bd', code: 'GR-PS-108', desc: '狗狗修完毛會在這面鏡子前確認自己的帥度。',
            acts: [
              { t: '順便整理自己', m: 5, fx: { hygiene: 4, mood: 2 }, msg: ['頭髮上黏了一撮狗毛，難怪剛剛有人在笑。'] },
              { t: '幫狗狗拍完成照', m: 10, skill: { photo: 2 }, fx: { mood: 4 }, msg: ['牠對著鏡頭歪頭，耳朵上的蝴蝶結剛好入鏡。'] }
            ] },
          { id: 'gm_fan', n: '吊扇', k: 'fan', x: 330, y: 10, c: '#cfd8dc', c2: '#78909c', code: 'GR-PS-109', desc: '把吹風機的熱氣和滿天的毛一起帶走。', states: ['停著', '轉動中'],
            acts: [
              { t: '開關吊扇', m: 2, set: 'toggle', fx: { mood: 1 }, msg: ['扇葉慢慢轉起來，空氣裡的毛開始旅行。', '風停了，一撮毛緩緩降落在你肩上。'] },
              { t: '站在風扇下吹涼', m: 10, need: { state: 1 }, fx: { hygiene: 4, mood: 3 }, msg: ['洗狗洗出一身汗，吹一下就乾了。'] }
            ] }
        ] },
      { id: 'hotel', n: '寵物旅館', desc: '鋪著地毯的安靜房間，每間小套房門口都掛著房客的名牌和今天的心情貼紙。', w: 690,
        theme: { wall: '#fff3e0', wall2: '#bcaaa4', floor: 'carpet', fc: '#d7ccc8', trim: '#6d4c41', light: 'warm', deco: 'wood' },
        sign: 'PET HOTEL',
        npc: [{ n: '阿眠・寵物保母', x: 440, lines: ['每個房客的飯量都寫在抽屜的卡片上，不能憑感覺。', '饅頭洗香香之後，來這裡幫牠拍張照吧，領養日要用。', '鸚鵡「阿嘴」會學人講話，在牠面前不要亂說。'] }],
        objs: [
          { id: 'ht_desk', n: '入住登記檯', k: 'counter', x: 20, c: '#8d6e63', c2: '#ffe0b2', code: 'GR-PS-110', desc: '登記簿上寫著：房客姓名、愛吃的、怕的、睡前儀式。',
            acts: [
              { t: '幫忙辦理入住（打工）', m: 90, earn: 240, daily: 1, need: { st: { energy: 10 } }, fx: { energy: -8 }, skill: { work: 2, biz: 1 }, game: { id: 'memory', pairs: 6 }, msg: ['六位房客的名字和臉你都對上了，連誰怕打雷都記得。', '一隻臘腸的睡前儀式是「聽主人錄的晚安」，你幫牠按了播放。'] },
              { t: '讀寄宿須知', m: 10, skill: { read: 1 }, msg: ['第一條：不可以因為太可愛就多給零食。'] }
            ] },
          { id: 'ht_dog', n: '小狗套房', k: 'doghouse', x: 125, c: '#ffb74d', c2: '#6d4c41', code: 'GR-PS-111', desc: '店裡收容的小狗「饅頭」暫時住在這間，門牌是手畫的。',
            acts: [
              { t: '幫饅頭拍領養照', m: 20, need: { flag: 'gr_groomed', hint: '先到美容室幫饅頭洗香香，再來拍照', noflag: 'gr_adopt_photo' }, flag: { gr_adopt_photo: 1 }, give: { 'gr.adopt_photo': 1 }, daily: 1, skill: { photo: 2 }, fx: { mood: 8 }, msg: ['你喊「饅頭！」牠一抬頭、耳朵一豎——就是這張。阿眠說拿去寵物公園的貓咪花園，領養日攤位在那裡。'] },
              { t: '陪小狗玩拔河', m: 15, fx: { mood: 9, energy: -4 }, msg: ['牠咬著繩子往後退，屁股翹得老高。', '你假裝輸了，牠叼著繩子繞場一周。'] },
              { t: '給牠一根潔牙骨', m: 10, need: { item: { 'gr.treat': 1 } }, take: { 'gr.treat': 1 }, fx: { mood: 10 }, msg: ['牠叼回窩裡啃，啃得很認真，像在處理公事。'] }
            ] },
          { id: 'ht_cat', n: '貓咪樓中樓', k: 'cattree', x: 205, c: '#a1887f', c2: '#ffcc80', code: 'GR-PS-112', desc: '三層樓的貓套房，最上面那層有窗可以看街景。',
            acts: [
              { t: '用逗貓棒陪房客玩', m: 15, need: { item: { 'gr.cattoy': 1 } }, fx: { mood: 10 }, skill: { sport: 1 }, msg: ['三隻貓同時撲過來，你成了今天最受歡迎的人。'] },
              { t: '幫貓房客梳毛', m: 15, fx: { mood: 6 }, skill: { work: 1 }, msg: ['梳下來的毛搓成一顆球，牠自己拿去玩了。'] }
            ] },
          { id: 'ht_bird', n: '鸚鵡寄宿籠', k: 'birdcage', x: 270, c: '#66bb6a', c2: '#5d4037', code: 'GR-PS-113', desc: '住著一隻玄鳳鸚鵡「阿嘴」，腮紅像畫上去的。',
            acts: [
              { t: '教阿嘴說話', m: 20, fx: { mood: 7 }, skill: { act: 1 }, msg: ['你說十次「你好」，牠回了一句「吃飽沒」。', '牠學會了，但是是學你清喉嚨的聲音。'] },
              { t: '換飼料盒和水', m: 10, skill: { work: 1 }, msg: ['牠站在你手指上監工，還啄了一下你的戒指。'] }
            ] },
          { id: 'ht_claw', n: '寵物玩具夾夾機', k: 'claw', x: 320, txt: 'PET TOY', c: '#ff8a65', c2: '#fff3e0', code: 'GR-PS-114', desc: '放在走廊的小機台，獎品全是寵物玩具，飼主比寵物還愛玩。',
            acts: [
              { t: '夾一次', m: 10, cost: 30, give: { 'gr.cattoy': 1 }, fx: { mood: 6 }, game: { id: 'claw', tries: 3, prizes: ['毛線球', '橡皮小鴨', '貓草小魚', '會叫的骨頭', '彈力球'] }, msg: ['洞口掉出獎品，阿眠另外送你一枝逗貓棒當加碼。', '爪子鬆得很有個性，但你抓到訣竅了。'] },
              { t: '看別人夾', m: 5, fx: { mood: 3 }, msg: ['一位大叔為了橡皮小鴨投了第八次，他的柴犬在旁邊嘆氣。'] }
            ] },
          { id: 'ht_bed', n: '保母陪睡床', k: 'bed', x: 395, w: 90, c: '#ffe0b2', c2: '#8d6e63', code: 'GR-PS-115', desc: '給第一次離家、會想主人的房客用的陪伴床。',
            acts: [
              { t: '躺著陪怕寂寞的小狗', m: 40, fx: { energy: 12, mood: 8 }, ex: 'sleepy', msg: ['牠把下巴放在你手臂上，沒多久就打呼了。'] },
              { t: '換洗床單', m: 15, skill: { work: 1 }, msg: ['新床單鋪好，馬上有貓跳上來驗收。'] }
            ] },
          { id: 'ht_tv', n: '寵物電視', k: 'tv', x: 505, w: 70, h: 54, c: '#5d4037', c2: '#81d4fa', code: 'GR-PS-116', desc: '專門放給房客看的頻道：松鼠、小鳥和魚。', states: ['關著', '播放中'],
            acts: [
              { t: '開關電視', m: 2, set: 'toggle', fx: { mood: 1 }, msg: ['螢幕上出現一隻松鼠，三隻貓的頭同時轉過去。', '關掉之後，貓們用「你幹嘛」的眼神看你。'] },
              { t: '陪房客看松鼠頻道', m: 15, need: { state: 1 }, fx: { mood: 7 }, msg: ['松鼠一跑，貓的尾巴就跟著抖，比節目本身好看。'] }
            ] },
          { id: 'ht_drawer', n: '寄宿用品抽屜', k: 'drawer', x: 595, c: '#a1887f', c2: '#fff8e1', code: 'GR-PS-117', desc: '每位房客一格，放著自備的飼料和小被被。',
            acts: [
              { t: '照卡片分裝晚餐', m: 20, skill: { work: 1 }, fx: { mood: 3 }, msg: ['貓的、狗的、鳥的，一碗都不能放錯。', '臘腸的碗裡要放三顆藍莓，卡片上有畫。'] },
              { t: '幫忙寫寄宿日誌', m: 15, skill: { read: 1 }, fx: { mood: 3 }, msg: ['「今天吃光光，下午玩了球，想家的次數：零。」'] }
            ] },
          { id: 'ht_cork', n: '房客照片牆', k: 'cork', x: 140, y: 44, c: '#d7a86e', c2: '#6d4c41', code: 'GR-PS-118', desc: '歷任房客的拍立得，有幾位已經是常客。',
            acts: [
              { t: '看房客照片', m: 5, fx: { mood: 4 }, msg: ['有一張是一隻烏龜，備註寫「最安靜的客人」。'] },
              { t: '貼上今天的新照片', m: 10, skill: { art: 1, photo: 1 }, msg: ['你用紙膠帶貼成一個愛心的形狀。'] }
            ] }
        ] }
    ],
    petpark: [
      { id: 'agility', n: '訓練草場', desc: '用矮圍欄隔出來的訓練區，三角錐排成一條蛇，結業頒獎台只有一個紙箱高。', w: 800,
        theme: { floor: 'grass', fc: '#7fb956', trim: '#ef6c00', light: 'cool', outdoor: true },
        npc: [{ n: '阿訓・訓犬師', x: 345, lines: ['不是狗學不會，是我們還沒講到牠聽得懂。', '報名服從課的話，豆花可以借你當搭檔，牠主人同意了。', '零食是薪水，不是賄賂，差別在時機。'] }],
        objs: [
          { id: 'ag_sign', n: '訓練場立牌', k: 'sign', x: 20, txt: 'TRAINING', c: '#ef6c00', c2: '#fff3e0', code: 'GR-PP-101', desc: '寫著本週課表：週三服從、週六敏捷、週日結業考。',
            acts: [
              { t: '報名基礎服從課', m: 10, cost: 100, need: { noflag: 'gr_dog_class' }, flag: { gr_dog_class: 1 }, fx: { mood: 4 }, msg: ['阿訓在名單上寫下你和「搭檔：豆花」。豆花打了個呵欠表示知道了。'] },
              { t: '看本週課表', m: 5, skill: { read: 1 }, msg: ['週日那格畫了一顆星星：結業考。'] }
            ] },
          { id: 'ag_cone', n: '繞錐路線', k: 'cone', x: 85, w: 26, h: 38, c: '#ff7043', c2: '#fafafa', code: 'GR-PP-102', desc: '六個三角錐排成 S 形，草被踩出一條小路。',
            acts: [
              { t: '帶豆花繞錐', m: 20, need: { st: { energy: 10 } }, fx: { energy: -8, mood: 8 }, skill: { sport: 2 }, game: { id: 'rhythm', title: '左右繞錐', bpm: 110, len: 20, lanes: 3 }, msg: ['左、右、左、右——豆花的尾巴跟節拍器一樣準。', '最後一個錐牠直接跳過去，阿訓說那叫創意。'] },
              { t: '重新排三角錐', m: 10, skill: { work: 1 }, msg: ['間隔三步，排完退後看，是一條漂亮的蛇。'] }
            ] },
          { id: 'ag_tunnel', n: '鑽桶隧道', k: 'barrel', x: 140, w: 56, h: 50, c: '#29b6f6', c2: '#01579b', code: 'GR-PP-103', desc: '去掉兩底的大藍桶，橫放就是隧道。',
            acts: [
              { t: '用潔牙骨引柯基鑽隧道', m: 15, need: { item: { 'gr.treat': 1 } }, take: { 'gr.treat': 1 }, fx: { mood: 10 }, skill: { sport: 1 }, msg: ['牠的短腿在桶裡「噠噠噠」，出來時一臉得意。'] },
              { t: '自己蹲著鑽一次', m: 5, fx: { mood: 5, hygiene: -3 }, ex: 'laugh', msg: ['卡在中間三秒，外面傳來飼主們的笑聲。'] }
            ] },
          { id: 'ag_mat', n: '定點墊', k: 'mat', x: 225, c: '#7e57c2', c2: '#ede7f6', code: 'GR-PP-104', desc: '一塊紫色的墊子，狗狗坐上去就代表「上課中」。',
            acts: [
              { t: '練「等一下」口令', m: 20, need: { flag: 'gr_dog_class', hint: '先在訓練場立牌報名基礎服從課' }, flag: { gr_dog_stay: 1 }, skill: { act: 1, work: 1 }, fx: { mood: 6 }, game: { id: 'timing', pass: 40, label: '等一下', verb: '給零食', rounds: 3, zone: 0.2, speed: 0.7 }, msg: ['你退後五步，豆花屁股黏在墊子上，眼睛黏在你手上。成功！', '牠忍到全身發抖，但沒有動。阿訓比了個讚。'] },
              { t: '練握手', m: 10, fx: { mood: 6 }, msg: ['豆花伸出右手，然後又附贈了左手。'] }
            ] },
          { id: 'ag_fence', n: '小型犬區圍欄', k: 'fence', x: 320, c: '#fff59d', c2: '#8d6e63', code: 'GR-PP-105', desc: '圍欄另一邊是吉娃娃和博美的天下，聲音比體型大很多。',
            acts: [
              { t: '看小型犬賽跑', m: 10, fx: { mood: 6 }, msg: ['一群毛球滾過草地，分不出誰是第一名。'] },
              { t: '檢查圍欄有沒有鬆', m: 15, skill: { work: 1, craft: 1 }, msg: ['找到一根鬆掉的木條，用束帶先固定住。'] }
            ] },
          { id: 'ag_podium', n: '結業頒獎台', k: 'podium', x: 435, c: '#ffca28', c2: '#6d4c41', code: 'GR-PP-106', desc: '漆成金色的木箱，上面有很多爪痕。',
            acts: [
              { t: '帶豆花考結業考', m: 30, need: { flag: 'gr_dog_stay', hint: '先在定點墊練會「等一下」', noflag: 'gr_dog_grad' }, flag: { gr_dog_grad: 1 }, give: { 'gr.bandana': 1 }, daily: 1, fx: { mood: 16 }, skill: { sport: 2 }, ex: 'happy', msg: ['坐下、等一下、過來——三關全過！阿訓幫豆花繫上結業領巾，又多給你一條：「這條是給教練的。」'] },
              { t: '幫結業的同學拍照', m: 10, skill: { photo: 1 }, fx: { mood: 4 }, msg: ['一隻法鬥在台上打了個大噴嚏，你剛好按下快門。'] }
            ] },
          { id: 'ag_hydrant', n: '紅色消防栓', k: 'hydrant', x: 500, c: '#e53935', c2: '#ffca28', code: 'GR-PP-107', desc: '全公園的狗都要來這裡「簽到」。',
            acts: [
              { t: '等豆花聞完', m: 5, fx: { mood: 3 }, msg: ['牠聞了整整兩分鐘，像在讀今天的報紙。'] },
              { t: '提水沖洗周圍', m: 10, skill: { work: 1 }, fx: { hygiene: -2 }, msg: ['沖乾淨了，雖然十分鐘後又會有新的留言。'] }
            ] },
          { id: 'ag_house', n: '阿黃的小屋', k: 'doghouse', x: 550, c: '#8d6e63', c2: '#ef6c00', code: 'GR-PP-108', desc: '公園的老住戶阿黃住在這，飼主們輪流照顧牠。',
            acts: [
              { t: '請阿黃吃潔牙骨', m: 10, need: { item: { 'gr.treat': 1 } }, take: { 'gr.treat': 1 }, fx: { mood: 10 }, msg: ['牠先聞聞你，才慢慢叼走。老狗有老狗的禮貌。'] },
              { t: '打掃小屋、換墊子', m: 15, skill: { work: 1 }, fx: { mood: 4 }, msg: ['舊墊子拿去曬，新墊子鋪上去，阿黃馬上躺好。'] }
            ] },
          { id: 'ag_stall', n: '週末寵物市集攤', k: 'stall', x: 645, c: '#ffab91', c2: '#5d4037', code: 'GR-PP-109', desc: '飼主們擺的小攤：手作零食、領巾、寵物肖像畫。',
            acts: [
              { t: '擺攤賣手作領巾', m: 60, need: { item: { 'gr.bandana': 1 } }, take: { 'gr.bandana': 1 }, earn: 220, daily: 1, skill: { biz: 2 }, msg: ['一位飼主買給她家的哈士奇，當場繫上，帥到路人都在拍。'] },
              { t: '買手作潔牙骨', m: 5, cost: 50, give: { 'gr.treat': 1 }, msg: ['老闆說是地瓜和雞肉做的，人也可以吃，但不建議。'] },
              { t: '逛一圈市集', m: 15, fx: { mood: 5 }, msg: ['有人在畫寵物肖像，模特兒是一隻不肯看鏡頭的貓。'] }
            ] }
        ] },
      { id: 'catgarden', n: '貓咪花園', desc: '矮籬圍起來的安靜角落，社區貓在花叢和小屋之間巡邏，領養日的攤位就擺在這裡。', w: 740,
        theme: { floor: 'grass', fc: '#9ccc65', trim: '#8d6e63', light: 'warm', outdoor: true },
        npc: [{ n: '阿杏・社區貓志工', x: 300, lines: ['耳朵剪一小角的，就是已經結紮、有人照顧的社區貓。', '領養不是買東西，是多一個家人。', '有饅頭的領養照嗎？貼在攤位上，看到的人才會心動。'] }],
        objs: [
          { id: 'cg_house', n: '社區貓小屋', k: 'doghouse', x: 20, c: '#a1887f', c2: '#66bb6a', code: 'GR-PP-110', desc: '架高、防雨，門口剛好一隻貓的寬度。',
            acts: [
              { t: '補一罐罐頭', m: 10, need: { item: { 'gr.catfood': 1 } }, take: { 'gr.catfood': 1 }, fx: { mood: 9 }, msg: ['開罐的聲音一響，花叢裡冒出四顆頭。'] },
              { t: '換乾淨的毛毯', m: 15, skill: { work: 1 }, fx: { mood: 4 }, msg: ['舊毯子上全是毛，新毯子不到一分鐘也是了。'] }
            ] },
          { id: 'cg_tree', n: '戶外貓跳台', k: 'cattree', x: 100, c: '#8d6e63', c2: '#aed581', code: 'GR-PP-111', desc: '用麻繩和舊木板做的，最頂層是三花貓的固定座位。',
            acts: [
              { t: '看貓跳上跳下', m: 10, fx: { mood: 6 }, msg: ['一隻小黑貓估錯距離，掛在半空中假裝是故意的。'] },
              { t: '用逗貓棒引貓爬高', m: 15, need: { item: { 'gr.cattoy': 1 } }, fx: { mood: 10 }, skill: { sport: 1 }, msg: ['羽毛一晃，三花貓從王座上一躍而下。'] }
            ] },
          { id: 'cg_grass', n: '貓草箱', k: 'planter', x: 165, c: '#7cb342', c2: '#8d6e63', code: 'GR-PP-112', desc: '種的是小麥草，貓吃了可以幫忙吐毛球。', states: ['空箱', '小麥芽', '一片翠綠'],
            acts: [
              { t: '撒小麥種子', m: 10, cost: 20, need: { state: 0 }, set: 1, skill: { garden: 1 }, msg: ['撒得密一點，蓋一層薄土，噴濕。'] },
              { t: '噴水、擋住偷吃的貓', m: 10, need: { state: 1 }, set: 2, daily: 1, skill: { garden: 1 }, msg: ['才一天就長到一個指節高，綠得發亮。'] },
              { t: '割一盆貓草', m: 10, need: { state: 2 }, set: 0, daily: 1, give: { 'gr.catgrass': 1 }, fx: { mood: 4 }, msg: ['移進小盆裡，旁邊已經有貓在排隊試吃。'] }
            ] },
          { id: 'cg_bench', n: '曬貓長椅', k: 'bench', x: 265, c: '#bcaaa4', c2: '#6d4c41', code: 'GR-PP-113', desc: '椅子是給人坐的，但通常已經被貓坐滿了。',
            acts: [
              { t: '坐下讓貓趴腿', m: 30, fx: { mood: 12, energy: 4 }, ex: 'happy', msg: ['一隻橘白貓跳上來踩了三圈才趴下。你腿麻了也不敢動。'] },
              { t: '幫社區貓拍照', m: 15, skill: { photo: 2 }, msg: ['逆光的貓毛有一圈金邊，這張要洗出來。'] }
            ] },
          { id: 'cg_stall', n: '領養日攤位', k: 'stall', x: 365, c: '#f48fb1', c2: '#6d4c41', code: 'GR-PP-114', desc: '粉紅色的棚子，桌上放著待領養毛孩的資料夾。',
            acts: [
              { t: '貼出饅頭的領養照', m: 20, need: { item: { 'gr.adopt_photo': 1 } }, take: { 'gr.adopt_photo': 1 }, flag: { gr_adopt_done: 1 }, fx: { mood: 18 }, skill: { biz: 1 }, ex: 'happy', msg: ['照片才貼上去，一對老夫妻就停下腳步：「這隻……眼睛好像我們以前那隻。」阿杏偷偷對你比了個讚。'] },
              { t: '當領養日解說志工', m: 60, need: { flag: 'gr_adopt_vol', hint: '先在寵物用品店的領養日海報報名當志工' }, fx: { mood: 10, energy: -6 }, skill: { act: 1, work: 1 }, game: { id: 'quiz', pick: 4, qs: [
                ['下面哪一樣食物，狗狗絕對不能吃？', ['水煮雞胸肉', '巧克力', '狗飼料'], 1],
                ['貓咪看著你慢慢眨眼，通常代表什麼？', ['信任、放鬆', '想打架', '肚子餓到生氣'], 0],
                ['貓的鬍鬚主要用來做什麼？', ['裝飾', '儲存食物', '感覺空間和周圍的動靜'], 2],
                ['帶狗散步時為什麼要繫牽繩？', ['為了好看', '保護狗狗和其他人的安全', '讓狗狗走不動'], 1],
                ['家裡有貓，哪一種花最好不要擺？', ['百合', '小麥草', '貓薄荷'], 0],
                ['天氣熱的時候，狗狗主要靠什麼散熱？', ['搖尾巴', '豎起耳朵', '張嘴喘氣'], 2]
              ] }, msg: ['你回答了一下午的問題，最常被問的是「牠會不會咬沙發」。', '有個小朋友聽完解說，認真地說要回家跟爸媽開會。'] },
              { t: '送一盆貓草給新飼主', m: 10, need: { flag: 'gr_adopt_done', hint: '先把領養照貼上攤位', item: { 'gr.catgrass': 1 } }, take: { 'gr.catgrass': 1 }, fx: { mood: 10 }, msg: ['「狗狗也可以吃一點。」你把貓草放進他們的提袋，饅頭已經在聞了。'] }
            ] },
          { id: 'cg_fence', n: '花園矮籬', k: 'fence', x: 490, c: '#8bc34a', c2: '#5d4037', code: 'GR-PP-115', desc: '對貓來說這不是圍籬，是伸展台。',
            acts: [
              { t: '修補鬆掉的籬笆', m: 20, skill: { craft: 2 }, msg: ['釘了三根新木條，一隻貓全程坐在旁邊監工。'] },
              { t: '看貓走籬笆', m: 5, fx: { mood: 5 }, msg: ['四隻腳踩在一條線上，尾巴負責平衡，一步都沒歪。'] }
            ] },
          { id: 'cg_cage', n: '空鳥籠', k: 'birdcage', x: 595, c: '#b0bec5', c2: '#5d4037', code: 'GR-PP-116', desc: '門早就拆掉了，現在是貓的午睡包廂，一次限一隻。',
            acts: [
              { t: '看貓擠進鳥籠', m: 5, fx: { mood: 6 }, ex: 'laugh', msg: ['一隻明顯太胖的虎斑硬是把自己倒了進去，像一碗滿出來的布丁。'] },
              { t: '清點今天來了幾隻貓', m: 15, skill: { read: 1, work: 1 }, fx: { mood: 4 }, msg: ['數到十一隻，其中一隻是混進來的別區的貓。'] }
            ] },
          { id: 'cg_chair', n: '志工躺椅', k: 'deckchair', x: 640, c: '#ffcc80', c2: '#8d6e63', code: 'GR-PP-117', desc: '躺上去不到三分鐘，肚子上就會多一隻貓。',
            acts: [
              { t: '躺著午休', m: 30, fx: { energy: 12, mood: 5 }, ex: 'sleepy', msg: ['肚子上那隻的呼嚕聲，比任何助眠音樂都有效。'] },
              { t: '寫社區貓觀察紀錄', m: 20, skill: { read: 1, work: 1 }, msg: ['「三花：食慾好。小黑：新傷口已結痂。虎斑：又胖了。」'] }
            ] }
        ] }
    ],
    clinic: [
      { id: 'rehab', n: '活力運動室', desc: '診所後面明亮的小房間，幾台器材、一面大鏡子。牆上寫著：「這裡的課表是遊戲設定，照自己的步調就好。」', w: 600,
        theme: { wall: '#fafafa', wall2: '#c8e6c9', floor: 'wood', fc: '#d9c7a8', trim: '#00897b', light: 'cool', deco: 'panel' },
        sign: 'ACTIVE ROOM',
        npc: [{ n: '阿健・運動指導員', x: 320, lines: ['不用跟別人比，跟昨天的自己打聲招呼就好。', '今天想動多少就動多少，這裡不打分數。', '寫了小目標的人，可以來白板勾一格，有飲料喔。'] }],
        objs: [
          { id: 'rh_tread', n: '慢走機', k: 'treadmill', x: 20, c: '#455a64', c2: '#80cbc4', code: 'GR-CL-101', desc: '最高速度被鎖在「快走」，想跑也跑不起來。',
            acts: [
              { t: '慢走二十分鐘', m: 20, fx: { energy: -6, mood: 7 }, skill: { sport: 1 }, msg: ['走著走著，腦袋裡打結的事鬆開了一點。'] },
              { t: '間歇快走', m: 25, need: { st: { energy: 20 } }, fx: { energy: -12, mood: 8 }, skill: { sport: 2 }, msg: ['快一分鐘、慢兩分鐘，重複六輪，背都濕了。', '阿健在旁邊幫你數拍子：「最後一輪！」'] }
            ] },
          { id: 'rh_mat', n: '伸展墊', k: 'mat', x: 110, c: '#4db6ac', c2: '#e0f2f1', code: 'GR-CL-102', desc: '厚厚的軟墊，躺上去不想起來。',
            acts: [
              { t: '跟著做伸展', m: 20, fx: { energy: 6, mood: 6 }, skill: { sport: 1 }, msg: ['大腿後側拉開的時候，你發出了不像自己的聲音。'] },
              { t: '核心小挑戰', m: 15, need: { st: { energy: 15 } }, fx: { energy: -8, mood: 4 }, skill: { sport: 2 }, msg: ['棒式撐了四十秒，最後十秒全身在發抖。'] }
            ] },
          { id: 'rh_weights', n: '輕啞鈴架', k: 'weights', x: 200, c: '#ef9a9a', c2: '#546e7a', code: 'GR-CL-103', desc: '一公斤到五公斤，顏色像一排馬卡龍。',
            acts: [
              { t: '輕量訓練', m: 20, need: { st: { energy: 15 } }, fx: { energy: -8, mood: 5 }, skill: { sport: 2 }, msg: ['兩公斤舉二十下，比想像中有感覺。'] },
              { t: '把啞鈴照重量排好', m: 10, skill: { work: 1 }, fx: { mood: 2 }, msg: ['由輕到重、顏色由淺到深，看了就舒服。'] }
            ] },
          { id: 'rh_stairs', n: '階梯訓練台', k: 'stairs', x: 280, c: '#a1887f', c2: '#00897b', code: 'GR-CL-104', desc: '三階的小樓梯，兩邊都有扶手。',
            acts: [
              { t: '上下階梯', m: 15, fx: { energy: -6, mood: 4 }, skill: { sport: 1 }, msg: ['上上下下三十趟，大腿開始有意見。'] },
              { t: '平衡動作練習', m: 15, skill: { sport: 1 }, fx: { mood: 4 }, game: { id: 'simon', pads: ['抬左腳', '抬右腳', '舉雙手', '轉一圈'], rounds: 4 }, msg: ['阿健做一串、你跟一串，最後一個轉圈差點轉過頭。', '單腳站的時候盯著一個點看，就穩了。'] }
            ] },
          { id: 'rh_bike', n: '室內健身車', k: 'bike', x: 385, c: '#26a69a', c2: '#37474f', code: 'GR-CL-105', desc: '面對著窗戶，踩的時候可以看中庭的香草。',
            acts: [
              { t: '輕鬆踩十五分鐘', m: 15, fx: { energy: -5, mood: 6 }, skill: { sport: 1 }, msg: ['阻力調到二，腿在動，腦袋在放假。'] },
              { t: '邊踩邊看窗外', m: 20, fx: { mood: 8, energy: -4 }, msg: ['一隻綠繡眼在中庭的餵食架吃東西，你踩得更慢了。'] }
            ] },
          { id: 'rh_cooler', n: '飲水機', k: 'cooler', x: 465, c: '#e0f7fa', c2: '#0097a7', code: 'GR-CL-106', desc: '旁邊貼著一張手寫的紙條：「喝水不需要理由。」',
            acts: [
              { t: '喝一杯水', m: 2, fx: { energy: 3, mood: 1 }, msg: ['咕嚕咕嚕，水桶冒了一個大泡泡。'] },
              { t: '喝自己煮的洋甘菊蜂蜜茶', m: 10, need: { item: { 'gr.herbtea': 1 } }, take: { 'gr.herbtea': 1 }, fx: { mood: 12, energy: 8 }, ex: 'smile', msg: ['運動完喝一口，甜甜香香的。就只是好喝，這樣就夠了。'] }
            ] },
          { id: 'rh_chair', n: '休息椅', k: 'chair', x: 515, c: '#80cbc4', c2: '#5d4037', code: 'GR-CL-107', desc: '椅子旁掛著一本大家共用的運動日記。',
            acts: [
              { t: '坐著緩一緩', m: 10, fx: { energy: 6 }, msg: ['心跳慢慢回到平常的速度。'] },
              { t: '寫運動日記', m: 10, need: { flag: 'gr_health_goal', hint: '先在候診室的「好好生活海報」寫下這週的小目標' }, flag: { gr_goal_done: 1 }, fx: { mood: 8 }, skill: { read: 1 }, msg: ['「今天有動。」你在小目標旁邊畫了一個勾，比想像中有成就感。'] }
            ] },
          { id: 'rh_mirror', n: '姿勢鏡', k: 'wmirror', x: 115, y: 44, c: '#e0f2f1', c2: '#00897b', code: 'GR-CL-108', desc: '鏡子上貼了一條垂直的膠帶，用來看自己有沒有站歪。',
            acts: [
              { t: '檢查站姿', m: 5, skill: { sport: 1 }, msg: ['原來你的右肩一直比左肩高，大概是背包害的。'] },
              { t: '對鏡子笑一個', m: 5, fx: { mood: 4 }, msg: ['一開始很尷尬，第三秒就真的笑出來了。'] }
            ] },
          { id: 'rh_board', n: '本週活力課表', k: 'whiteboard', x: 300, y: 36, c: '#fafafa', c2: '#00897b', code: 'GR-CL-109', desc: '每個人一排格子，有動就打勾，不比誰多。',
            acts: [
              { t: '在自己那排勾一格', m: 3, need: { flag: 'gr_goal_done', hint: '先在休息椅寫完運動日記' }, daily: 1, give: { drink: 1 }, fx: { mood: 5 }, msg: ['阿健遞來一瓶飲料：「勾一格，換一瓶，這是本室唯一的規定。」'] },
              { t: '看大家的進度', m: 5, skill: { read: 1 }, fx: { mood: 2 }, msg: ['林奶奶那排是滿的，她還在最後畫了一朵花。'] }
            ] }
        ] },
      { id: 'herb', n: '香草中庭', desc: '診所後面曬得到太陽的小中庭，種滿香草。立牌寫著：「花草茶只是好喝，不是藥——本處一切皆為遊戲設定。」', w: 690,
        theme: { floor: 'stone', fc: '#bdb5a4', trim: '#26a69a', light: 'warm', outdoor: true },
        npc: [{ n: '艾婆婆・中庭園藝志工', x: 330, lines: ['我種這些不是為了治什麼，是為了有事情可以期待。', '洋甘菊開了記得來採，配一點蜂蜜煮茶，香得很。', '薄荷要關在箱子裡種，不然整個院子都是它的。'] }],
        objs: [
          { id: 'hb_cham', n: '洋甘菊箱', k: 'planter', x: 20, c: '#fff59d', c2: '#8d6e63', code: 'GR-CL-110', desc: '葉子細得像羽毛，花像縮小的荷包蛋。', states: ['空箱', '綠苗', '小白花盛開'],
            acts: [
              { t: '播洋甘菊種子', m: 10, cost: 20, need: { state: 0 }, set: 1, skill: { garden: 1 }, msg: ['種子不用蓋土，它要看得到光才肯發芽。'] },
              { t: '澆水、拔雜草', m: 10, need: { state: 1 }, set: 2, daily: 1, skill: { garden: 2 }, msg: ['今天來看，整箱都是白花黃心，聞起來像青蘋果。'] },
              { t: '採洋甘菊', m: 15, need: { state: 2 }, set: 0, daily: 1, give: { 'gr.chamomile': 2 }, fx: { mood: 5 }, msg: ['只摘花，用指縫一梳就下來了。'] }
            ] },
          { id: 'hb_mint', n: '薄荷箱', k: 'planter', x: 115, c: '#66bb6a', c2: '#6d4c41', code: 'GR-CL-111', desc: '長得太好，每天都在試圖越獄。',
            acts: [
              { t: '摘薄荷葉', m: 5, daily: 1, give: { 'gr.mint': 2 }, skill: { garden: 1 }, msg: ['摘頂端最嫩的那幾片，手指香了半天。'] },
              { t: '幫薄荷分株', m: 20, skill: { garden: 2 }, fx: { mood: 3 }, msg: ['挖起來一看，根已經繞了箱子三圈。'] }
            ] },
          { id: 'hb_pot', n: '花草茶大壺', k: 'pot', x: 215, c: '#b0bec5', c2: '#26a69a', code: 'GR-CL-112', desc: '放在小爐上的大茶壺，誰煮了茶都會倒一杯給旁邊的人。',
            acts: [
              { t: '煮洋甘菊蜂蜜茶', m: 25, need: { item: { 'gr.chamomile': 2, 'gr.honey': 1 } }, take: { 'gr.chamomile': 2 }, give: { 'gr.herbtea': 2 }, skill: { cook: 2 }, fx: { mood: 4 }, msg: ['水滾了關火、悶五分鐘，最後才加蜂蜜。裝了兩瓶，一瓶現在喝，一瓶留著。'] },
              { t: '煮薄荷水請大家喝', m: 15, need: { item: { 'gr.mint': 1 } }, take: { 'gr.mint': 1 }, flag: { gr_tea_share: 1 }, fx: { mood: 8 }, skill: { cook: 1 }, msg: ['候診的人一人一杯，溫護理師說今天的候診室特別安靜。'] }
            ] },
          { id: 'hb_fount', n: '石缽水景', k: 'fountain', x: 280, w: 90, h: 50, c: '#80deea', c2: '#90a4ae', code: 'GR-CL-113', desc: '水從竹管滴進石缽，一滴一滴，不急。',
            acts: [
              { t: '聽滴水聲', m: 10, fx: { mood: 6, energy: 2 }, msg: ['數到第一百滴的時候，你忘了自己在數。'] },
              { t: '撈掉石缽裡的落葉', m: 10, skill: { work: 1 }, fx: { mood: 2 }, msg: ['水面清了，映出一小塊天空。'] }
            ] },
          { id: 'hb_bench', n: '曬太陽長椅', k: 'bench', x: 395, c: '#a1887f', c2: '#00897b', code: 'GR-CL-114', desc: '椅背上刻著：「坐一下，沒關係的。」',
            acts: [
              { t: '喝茶曬太陽', m: 20, need: { item: { 'gr.herbtea': 1 } }, take: { 'gr.herbtea': 1 }, fx: { mood: 14, energy: 10 }, ex: 'smile', msg: ['茶是溫的，太陽也是溫的。'] },
              { t: '閉眼深呼吸', m: 10, fx: { mood: 5, energy: 3 }, msg: ['吸氣四秒、吐氣六秒，薄荷的味道跟著進來。'] }
            ] },
          { id: 'hb_feeder', n: '綠繡眼餵食架', k: 'birdcage', x: 495, c: '#c5e1a5', c2: '#6d4c41', code: 'GR-CL-115', desc: '一個沒有門的籠架，插著切半的橘子，鳥可以自由進出。',
            acts: [
              { t: '換上新的水果', m: 5, skill: { work: 1 }, fx: { mood: 3 }, msg: ['橘子一插上去，樹上就傳來催促的叫聲。'] },
              { t: '觀察來訪的鳥', m: 15, fx: { mood: 6 }, skill: { photo: 1 }, msg: ['綠繡眼的白眼圈像戴了一副小眼鏡。'] }
            ] },
          { id: 'hb_sign', n: '香草名牌', k: 'sign', x: 545, txt: 'HERBS', c: '#e0f2f1', c2: '#26a69a', code: 'GR-CL-116', desc: '每塊牌子寫著名字和味道，沒有寫任何功效。',
            acts: [
              { t: '香草與味道配對', m: 15, skill: { garden: 1, read: 1 }, fx: { mood: 3 }, game: { id: 'memory', pairs: 6 }, msg: ['迷迭香像松樹，檸檬香蜂草真的有檸檬味，你全對上了。', '聞到後來鼻子罷工，艾婆婆叫你去聞咖啡豆重開機。'] },
              { t: '重寫褪色的名牌', m: 15, skill: { art: 1 }, msg: ['你在「薄荷」旁邊加畫了一個小小的鐵窗。'] }
            ] },
          { id: 'hb_chair', n: '午休躺椅', k: 'deckchair', x: 595, c: '#80cbc4', c2: '#8d6e63', code: 'GR-CL-117', desc: '放在半日照的角落，下午兩點剛好有樹蔭。',
            acts: [
              { t: '小睡一下', m: 40, fx: { energy: 18, mood: 4 }, ex: 'sleepy', msg: ['醒來時身上蓋了一條薄毯，不知道是誰拿來的。'] },
              { t: '讀生活小手冊', m: 15, skill: { read: 1 }, fx: { mood: 2 }, msg: ['第三頁：「今天有沒有抬頭看天空？」你抬頭看了。'] }
            ] }
        ] }
    ]
  }
});

/* ===== 四、社區活動中心、森林咖啡館、社區運動場、社區小圖書室 ===== */
(window.NEON_PACKS = window.NEON_PACKS || []).push({
  did: 'green',
  rooms: {
    community: [
      { id: 'bigkitchen', n: '共享大廚房', desc: '六口爐、一台大烤箱和一張坐得下十二個人的長桌，冰箱門上貼滿「這是誰的？」的便條。', w: 710,
        theme: { wall: '#fff8e1', wall2: '#ffcc80', floor: 'tile', fc: '#f5f5f5', trim: '#e65100', light: 'warm', deco: 'tile' },
        sign: 'KITCHEN',
        npc: [{ n: '阿滿姨・料理教室老師', x: 400, lines: ['鹽少少地下，可以再加，不能再拿出來。', '溫室的草莓拿三顆來，我教你熬果醬。', '同樂會那鍋湯還沒人認領，排練完的人來煮吧。'] }],
        objs: [
          { id: 'kt_fridge', n: '共享冰箱', k: 'fridge', x: 20, c: '#ffe0b2', c2: '#e65100', code: 'GR-CM-101', desc: '多的放進來、需要的拿走，規則只有一條：有來有往。',
            acts: [
              { t: '放一份食材進共享格', m: 5, need: { item: { ingredient: 1 } }, take: { ingredient: 1 }, flag: { gr_share_food: 1 }, fx: { mood: 8 }, msg: ['你在便條上寫「今天的高麗菜，請自取」，貼在門上。'] },
              { t: '拿一份惜食點心', m: 5, need: { flag: 'gr_share_food', hint: '先放一份食材進共享格，有來有往' }, daily: 1, give: { snack: 1 }, msg: ['有人留了一袋自己烤的地瓜片，便條寫「不甜不要錢」。'] }
            ] },
          { id: 'kt_sink', n: '大水槽', k: 'sink', x: 85, c: '#b0bec5', c2: '#ff8a65', code: 'GR-CM-102', desc: '雙槽的不鏽鋼水槽，一邊洗菜、一邊洗碗。', dirt: true,
            acts: [
              { t: '洗菜備料', m: 15, skill: { cook: 1 }, msg: ['葉菜要一片一片掰開洗，沙都藏在最裡面。'] },
              { t: '洗碗、刷水槽', m: 15, clean: true, skill: { work: 1 }, fx: { hygiene: -2 }, msg: ['十二個人的碗盤疊成一座塔，你一個一個攻下來。'] }
            ] },
          { id: 'kt_stove', n: '六口爐', k: 'stove', x: 155, w: 70, c: '#616161', c2: '#ff7043', code: 'GR-CM-103', desc: '火力很大的營業爐，轉開的時候會「轟」一聲。',
            acts: [
              { t: '熬草莓果醬', m: 40, need: { item: { 'gr.strawberry': 3 } }, take: { 'gr.strawberry': 3 }, give: { 'gr.jam': 2 }, skill: { cook: 3 }, fx: { mood: 6 }, msg: ['小火一直攪，泡泡從大變小、顏色從紅變深。整個廚房都是草莓味，裝了兩罐。'] },
              { t: '煮一道家常菜', m: 40, need: { item: { ingredient: 1 } }, take: { ingredient: 1 }, fx: { hunger: 30, mood: 8 }, skill: { cook: 2 }, ex: 'x22a', msg: ['番茄炒蛋，阿滿姨說蛋要先炒到七分熟再盛起來。', '炒了一盤高麗菜，鍋氣十足。'] },
              { t: '練習甩鍋', m: 15, skill: { cook: 2 }, fx: { energy: -4 }, msg: ['用一把生米練，前推、後拉，米在鍋裡翻了一圈沒掉出來。'] }
            ] },
          { id: 'kt_pot', n: '社區大湯鍋', k: 'pot', x: 245, w: 50, h: 56, c: '#bdbdbd', c2: '#e65100', code: 'GR-CM-104', desc: '辦活動才會出動的大鍋，一次可以煮五十碗。',
            acts: [
              { t: '煮同樂會的南瓜濃湯', m: 45, need: { flag: 'gr_rehearsed', hint: '先到二樓禮堂參加一次同樂會排練，才知道要煮幾人份', item: { ingredient: 2 } }, take: { ingredient: 2 }, flag: { gr_party_food: 1 }, skill: { cook: 3 }, fx: { mood: 10 }, msg: ['南瓜、洋蔥、一點鮮奶油，攪到手痠。阿滿姨試了一口：「可以端上二樓了，你也準備上台吧。」'] },
              { t: '喝一碗今日例湯', m: 10, cost: 30, fx: { hunger: 14, mood: 4 }, ex: 'x22a', msg: ['今天是蘿蔔排骨，湯很清，蘿蔔很甜。'] }
            ] },
          { id: 'kt_oven', n: '大烤箱', k: 'oven', x: 315, w: 56, h: 72, c: '#8d6e63', c2: '#ffb74d', code: 'GR-CM-105', desc: '一次可以烤四盤，門上的玻璃被擦得很亮。',
            acts: [
              { t: '烤肉桂蘋果派', m: 50, need: { item: { 'gr.apple': 2, ingredient: 1 } }, take: { 'gr.apple': 2, ingredient: 1 }, give: { 'gr.pie': 2 }, skill: { cook: 3 }, game: { id: 'craft', pass: 40, name: '蘋果派', order: false, steps: [['派皮', ['千層酥皮', '餅乾底', '全麥派皮']], ['蘋果切法', ['薄片排花', '大丁塊', '刨成絲']], ['香料', ['肉桂', '香草', '什麼都不加']], ['表面', ['格子編織', '整片蓋頂', '奶酥粒']]] }, msg: ['出爐的時候派皮還在滋滋響，整層樓的人都探頭進來。', '切開來蘋果是透明的金色，阿滿姨要了第一塊。'] },
              { t: '烤一盤吐司邊餅乾', m: 20, cost: 20, fx: { hunger: 10, mood: 5 }, ex: 'x22a', msg: ['刷奶油、撒糖，烤到金黃。這是不浪費的味道。'] }
            ] },
          { id: 'kt_island', n: '備料中島', k: 'counter', x: 395, c: '#d7ccc8', c2: '#e65100', code: 'GR-CM-106', desc: '大理石檯面，砧板和刀一字排開。',
            acts: [
              { t: '切菜練刀工', m: 20, skill: { cook: 2 }, msg: ['洋蔥切絲，切到流眼淚，但粗細很平均。', '阿滿姨說手指要像貓爪一樣彎起來。'] },
              { t: '當料理教室助教（打工）', m: 120, earn: 320, daily: 1, need: { skill: { cook: 4 }, st: { energy: 15 } }, fx: { energy: -12 }, skill: { cook: 2, work: 1 }, game: { id: 'simon', pads: ['洗', '切', '炒', '盛盤'], rounds: 5 }, msg: ['你示範一次，十二位學員跟著做，沒有人切到手。', '下課後有位阿伯說，這是他第一次自己炒出一盤菜。'] }
            ] },
          { id: 'kt_table', n: '共食長桌', k: 'table', x: 505, w: 90, c: '#a1887f', c2: '#fff3e0', code: 'GR-CM-107', desc: '週三中午大家一起吃飯，一人出一道菜或六十元。',
            acts: [
              { t: '跟大家一起吃共食午餐', m: 30, cost: 60, fx: { hunger: 28, mood: 12 }, ex: 'x22a', msg: ['八道菜來自八個廚房，最快被掃光的是那盤滷豆干。', '隔壁的阿公一直幫你夾菜，碗永遠是滿的。'] },
              { t: '塗果醬吃吐司', m: 10, need: { item: { 'gr.jam': 1 } }, take: { 'gr.jam': 1 }, fx: { hunger: 14, mood: 10 }, ex: 'happy', msg: ['自己種的草莓、自己熬的果醬，連吐司都變得了不起。'] }
            ] },
          { id: 'kt_bins', n: '廚餘回收桶', k: 'bins', x: 605, c: '#8bc34a', c2: '#795548', code: 'GR-CM-108', desc: '生廚餘送去溫室堆肥，熟的另外放。',
            acts: [
              { t: '把生廚餘送去堆肥', m: 10, skill: { work: 1, garden: 1 }, fx: { hygiene: -3 }, msg: ['菜梗、果皮、蛋殼，明年會變成誰家的番茄。'] },
              { t: '刷洗桶子', m: 10, skill: { work: 1 }, fx: { mood: 2 }, msg: ['沖乾淨、倒扣晾乾，廚房的味道清爽了。'] }
            ] },
          { id: 'kt_menu', n: '今日共食菜單', k: 'menu', x: 250, y: 40, txt: 'TODAY', c: '#4e342e', c2: '#ffcc80', code: 'GR-CM-109', desc: '用粉筆寫的，每道菜後面有煮的人的名字。',
            acts: [
              { t: '看今天誰煮什麼', m: 3, skill: { cook: 1 }, fx: { mood: 2 }, msg: ['「滷豆干——里長伯」。原來他會煮菜。'] },
              { t: '寫明天的菜單', m: 10, skill: { cook: 1, art: 1 }, msg: ['你在角落畫了一顆冒煙的南瓜。'] }
            ] }
        ] },
      { id: 'workshop', n: '修理工坊', desc: '「壞了先別丟」是這裡的招牌。木屑、機油和陶土的味道混在一起，角落停著一台等了很久的舊腳踏車。', w: 680,
        theme: { wall: '#efebe9', wall2: '#a1887f', floor: 'concrete', fc: '#bcaaa4', trim: '#4e342e', light: 'warm', deco: 'brick' },
        sign: 'FIX-IT LAB',
        npc: [{ n: '阿鎚師・退休木工', x: 270, lines: ['東西會壞，是因為它有在用，這是好事。', '那台腳踏車誰修好就借誰騎，內胎在抽屜，自己買。', '量兩次、鋸一次，不要反過來。'] }],
        objs: [
          { id: 'ws_bike', n: '待修的舊腳踏車', k: 'bike', x: 20, w: 70, h: 46, c: '#90a4ae', c2: '#6d4c41', code: 'GR-CM-110', desc: '前輪扁了、鏈條鏽了，但車架還很結實。', states: ['爆胎生鏽', '換好內胎', '鏈條上好油', '煥然一新'],
            acts: [
              { t: '拆輪子換內胎', m: 30, need: { state: 0, item: { 'gr.tube': 1 } }, take: { 'gr.tube': 1 }, set: 1, skill: { craft: 2 }, msg: ['挖胎棒撬開外胎，舊內胎上有三個補丁。新的塞進去、打飽，輪子又圓了。'] },
              { t: '除鏽、上油、調煞車', m: 25, need: { state: 1 }, set: 2, skill: { craft: 2 }, fx: { hygiene: -5 }, msg: ['鏈條一節一節刷，黑油滴了一地。煞車線收緊兩圈，捏起來有力了。'] },
              { t: '試騎驗收', m: 15, need: { state: 2 }, set: 3, flag: { gr_bike: 1 }, fx: { mood: 14 }, skill: { sport: 1 }, ex: 'happy', msg: ['在活動中心門口繞了三圈，安靜、順、煞得住。阿鎚師把鑰匙丟給你：「以後它跟你。湖邊、花店、球場，都騎得到。」'] },
              { t: '擦亮車鈴', m: 5, need: { state: 3 }, fx: { mood: 4 }, msg: ['「叮鈴——」聲音亮得像新的。'] }
            ] },
          { id: 'ws_drawer', n: '零件抽屜', k: 'drawer', x: 110, c: '#8d6e63', c2: '#ffca28', code: 'GR-CM-111', desc: '幾十個小抽屜，螺絲、墊片、內胎，照理說有分類。',
            acts: [
              { t: '買一條腳踏車內胎', m: 5, cost: 120, give: { 'gr.tube': 1 }, msg: ['投錢進誠實箱，拿走一條二十六吋的內胎。'] },
              { t: '把混在一起的零件分好', m: 15, skill: { craft: 1, work: 1 }, game: { id: 'sort', bins: ['螺絲', '螺帽', '墊片'], n: 9, items: [['十字螺絲', 0], ['一字螺絲', 0], ['木螺絲', 0], ['內六角螺絲', 0], ['六角螺帽', 1], ['蝶形螺帽', 1], ['防鬆螺帽', 1], ['平墊片', 2], ['彈簧墊片', 2], ['橡膠墊片', 2], ['自攻螺絲', 0], ['蓋形螺帽', 1]] }, msg: ['一抽屜的大雜燴回到各自的格子，阿鎚師說他找了三年的墊片出現了。', '分到最後，指尖都是鐵的味道。'] }
            ] },
          { id: 'ws_bench', n: '木工工作檯', k: 'workbench', x: 175, c: '#a1887f', c2: '#5d4037', code: 'GR-CM-112', desc: '桌面滿是鋸痕和鉛筆記號，夾具咬著一塊還沒完成的木板。',
            acts: [
              { t: '做小鳥巢箱', m: 60, cost: 80, flag: { gr_birdhouse: 1 }, skill: { craft: 3 }, fx: { mood: 6 }, game: { id: 'puzzle', pass: 40, title: '組裝巢箱' }, msg: ['六片木板對上了，洞口開在正面偏上。阿鎚師說拿去公園林間小徑，掛在老松樹上，明年春天就有房客。', '釘歪了一根釘子，拔起來重來，這次直了。'] },
              { t: '磨砂上蠟', m: 20, skill: { craft: 2 }, fx: { hygiene: -3 }, msg: ['從粗砂紙磨到細砂紙，木頭摸起來像絲。'] },
              { t: '修鄰居送來的椅子（打工）', m: 90, earn: 300, daily: 1, need: { skill: { craft: 3 }, st: { energy: 15 } }, fx: { energy: -10 }, skill: { craft: 2, work: 1 }, msg: ['搖晃的椅腳重新上膠、夾緊，坐上去一點聲音都沒有。', '椅子的主人說這是她結婚時買的，你修得特別小心。'] }
            ] },
          { id: 'ws_wheel', n: '拉坏機', k: 'wheel', x: 285, c: '#bcaaa4', c2: '#6d4c41', code: 'GR-CM-113', desc: '陶藝班留下的，轉盤邊還黏著乾掉的土。',
            acts: [
              { t: '捏一個花器', m: 45, cost: 60, give: { 'gr.vase': 1 }, skill: { craft: 2, art: 1 }, fx: { hygiene: -5 }, msg: ['瓶口有點歪，但歪得很有個性。素燒好了，可以拿去花店的工作室。'] },
              { t: '練習定中心', m: 20, skill: { craft: 1 }, fx: { hygiene: -4 }, msg: ['土一直甩來甩去，直到你整個人靜下來，它才跟著靜。'] }
            ] },
          { id: 'ws_sewing', n: '共用縫紉機', k: 'sewing', x: 345, c: '#90caf9', c2: '#5d4037', code: 'GR-CM-114', desc: '腳踏式的老機器，旁邊一籃是大家捐的零碼布。',
            acts: [
              { t: '用零碼布縫寵物領巾', m: 30, cost: 40, give: { 'gr.bandana': 1 }, skill: { craft: 2 }, msg: ['三角形對摺、車一圈、翻面，一條領巾十分鐘。', '你選了西瓜圖案的布，哪隻狗戴都會很夏天。'] },
              { t: '幫鄰居改褲長', m: 30, skill: { craft: 2, work: 1 }, fx: { mood: 4 }, msg: ['量好、畫線、摺兩摺再車，阿姨穿上說剛剛好。'] }
            ] },
          { id: 'ws_ladder', n: '木梯', k: 'ladder', x: 425, c: '#d7ccc8', c2: '#6d4c41', code: 'GR-CM-115', desc: '阿鎚師自己做的，每一階都有防滑的刻痕。',
            acts: [
              { t: '幫活動中心換燈泡', m: 15, skill: { craft: 1, work: 1 }, fx: { mood: 3 }, msg: ['走廊那盞閃了兩個月的燈，終於不閃了。'] },
              { t: '擦高處的窗戶', m: 15, skill: { work: 1 }, fx: { energy: -3 }, msg: ['擦完之後，工坊亮了一個色階。'] }
            ] },
          { id: 'ws_pallet', n: '回收木料棧板', k: 'pallet', x: 475, c: '#a1887f', c2: '#795548', code: 'GR-CM-116', desc: '市集用完的舊棧板，拆開就是免費的木料。',
            acts: [
              { t: '挑可以用的木料', m: 10, skill: { craft: 1 }, msg: ['敲一敲、聽聲音，悶悶的是受潮，清脆的才好。'] },
              { t: '拆棧板取木條', m: 25, need: { st: { energy: 10 } }, skill: { craft: 2 }, fx: { energy: -6 }, msg: ['拔了二十幾根釘子，得到八根還不錯的木條。'] }
            ] },
          { id: 'ws_cab', n: '修好待領櫃', k: 'cabinet', x: 565, c: '#8d6e63', c2: '#c5e1a5', code: 'GR-CM-117', desc: '電風扇、檯燈、音樂盒，每樣都綁著一張寫了故事的小卡。',
            acts: [
              { t: '通知鄰居來領', m: 10, skill: { work: 1 }, fx: { mood: 4 }, msg: ['「您的音樂盒會唱了。」電話那頭安靜了一下，然後說謝謝。'] },
              { t: '幫修好的東西寫修理卡', m: 10, skill: { work: 1, read: 1 }, msg: ['「症狀：不轉。原因：一顆螺絲鬆了。處方：鎖緊。」'] }
            ] },
          { id: 'ws_tools', n: '工具牆', k: 'toolwall', x: 180, y: 40, c: '#6d4c41', c2: '#cfd8dc', code: 'GR-CM-118', desc: '鋸子、鑿刀、鉗子，把手都被磨得發亮。',
            acts: [
              { t: '跟阿鎚師認工具', m: 15, skill: { craft: 1 }, fx: { mood: 2 }, msg: ['原來鋸子有分拉的和推的，你以前都用錯。'] },
              { t: '把工具掛回原位', m: 10, skill: { work: 1 }, fx: { mood: 2 }, msg: ['每把工具都回到自己的影子裡。'] }
            ] }
        ] },
      { id: 'hall', n: '二樓禮堂', desc: '木地板的小禮堂，舞台只有兩階高，三角旗從這頭拉到那頭。同樂會的海報貼在門口。', w: 760,
        theme: { wall: '#ede7f6', wall2: '#9575cd', floor: 'wood', fc: '#b98b5e', trim: '#4527a0', light: 'warm', deco: 'stripe' },
        sign: 'HALL 2F',
        need: { flag: 'gr_member', hint: '先在一樓的活動公告欄報名本週活動，才會拿到二樓的活動證' },
        npc: [{ n: '阿聲・合唱團指揮', x: 440, lines: ['唱錯沒關係，唱小聲才有關係。', '同樂會三步驟：排練、樓下廚房煮湯、然後上台。', '你的聲音放中間那排，剛剛好。'] }],
        objs: [
          { id: 'hl_stairs', n: '禮堂樓梯口', k: 'stairs', x: 10, c: '#8d6e63', c2: '#4527a0', code: 'GR-CM-119', desc: '樓梯轉角堆著幾十張摺疊椅。',
            acts: [
              { t: '幫忙搬椅子上樓', m: 15, fx: { energy: -5, mood: 3 }, skill: { work: 1 }, msg: ['一次四張，來回五趟，手臂有在長肌肉的感覺。'] },
              { t: '坐在樓梯口聽排練', m: 15, fx: { mood: 6 }, msg: ['合唱聲從門縫傳出來，有人走音，但很好聽。'] }
            ] },
          { id: 'hl_stage', n: '禮堂舞台', k: 'stage', x: 110, c: '#6d4c41', c2: '#b39ddb', code: 'GR-CM-120', desc: '兩階高的木舞台，中間貼著一個「站這裡」的十字膠帶。',
            acts: [
              { t: '參加同樂會排練', m: 40, flag: { gr_rehearsed: 1 }, skill: { music: 1, dance: 1 }, fx: { mood: 8 }, game: { id: 'rhythm', pass: 40, title: '同樂會主題曲', bpm: 104, len: 25, lanes: 4 }, msg: ['唱到副歌大家一起左右搖，你被排在第二排中間。阿聲說：「可以了，去樓下廚房認領那鍋湯吧。」', '搶拍搶了兩次，但站位記住了。'] },
              { t: '同樂會正式登台', m: 60, need: { flag: 'gr_party_food', hint: '排練完，先去共享大廚房把同樂會的南瓜濃湯煮好' }, flag: { gr_party_done: 1 }, fx: { mood: 25, energy: -10 }, skill: { act: 2, music: 2 }, ex: 'laugh', msg: ['燈一亮，台下是整個社區的臉。唱完最後一句，掌聲和湯的香味一起湧上來——大家都說今年的同樂會最好。'] },
              { t: '掃舞台', m: 10, skill: { work: 1 }, fx: { mood: 2 }, msg: ['掃出一堆彩帶和一顆不知道誰掉的鈕扣。'] }
            ] },
          { id: 'hl_mic', n: '主持麥克風', k: 'mic', x: 290, c: '#424242', c2: '#b39ddb', code: 'GR-CM-121', desc: '一開就會「嗡——」一聲的老麥克風。',
            acts: [
              { t: '練習主持開場', m: 20, skill: { act: 2 }, fx: { mood: 3 }, msg: ['「各位鄰居大家好——」第一句最難，後面就順了。'] },
              { t: '試音', m: 5, skill: { music: 1 }, msg: ['「麥克風測試，一、二、三。」回音繞了禮堂一圈才回來。'] }
            ] },
          { id: 'hl_synth', n: '電子琴', k: 'synth', x: 325, c: '#37474f', c2: '#ce93d8', code: 'GR-CM-122', desc: '有一百種音色，但大家只用鋼琴和「弦樂」。',
            acts: [
              { t: '幫合唱團伴奏', m: 30, need: { skill: { music: 3 } }, skill: { music: 2 }, fx: { mood: 8 }, msg: ['你彈錯一個和弦，全團跟著你轉調，居然很好聽。'] },
              { t: '練音階', m: 20, skill: { music: 1 }, msg: ['上行、下行，再換一個調，手指慢慢記住了路。'] }
            ] },
          { id: 'hl_mat', n: '瑜珈墊區', k: 'mat', x: 420, c: '#81c784', c2: '#4527a0', code: 'GR-CM-123', desc: '早上是銀髮瑜珈，晚上是土風舞。',
            acts: [
              { t: '上銀髮瑜珈課', m: 40, cost: 50, fx: { energy: 8, mood: 8 }, skill: { sport: 2 }, msg: ['樹式站最穩的是八十歲的林奶奶，你晃得像風中的草。'] },
              { t: '上土風舞課', m: 40, fx: { mood: 8, energy: -6 }, skill: { dance: 2 }, msg: ['踏、併、踏、點，轉圈的時候跟旁邊的阿姨撞在一起，兩個人笑到停不下來。'] }
            ] },
          { id: 'hl_podium', n: '里民大會講台', k: 'podium', x: 520, c: '#5d4037', c2: '#ffd54f', code: 'GR-CM-124', desc: '正面刻著社區的徽章：一棵樹和一隻貓。',
            acts: [
              { t: '上台發表社區提案', m: 20, need: { flag: 'gr_party_done', hint: '先在同樂會登台，讓大家認識你' }, flag: { gr_proposal: 1 }, skill: { act: 2, biz: 1 }, fx: { mood: 8 }, msg: ['你提議在公園多放一張長椅。里長伯當場說：「同樂會唱歌那位講的，我看可以。」'] },
              { t: '練習三分鐘演講', m: 20, skill: { act: 1 }, msg: ['講到第二分鐘就沒詞了，剩下一分鐘你介紹了天氣。'] }
            ] },
          { id: 'hl_chair', n: '觀眾席摺疊椅', k: 'chair', x: 600, c: '#9575cd', c2: '#616161', code: 'GR-CM-125', desc: '排成弧形，第一排永遠留給最早來的阿公阿嬤。',
            acts: [
              { t: '排好觀眾席', m: 20, skill: { work: 1 }, fx: { energy: -4 }, msg: ['六排、每排十張，走道留一張椅子寬。'] },
              { t: '當觀眾看彩排', m: 30, fx: { mood: 9 }, msg: ['小朋友的直笛合奏吹得亂七八糟，全場鼓掌鼓得最大聲。'] }
            ] },
          { id: 'hl_curtain', n: '舞台布幕', k: 'curtain', x: 150, y: 24, c: '#7e57c2', c2: '#ffd54f', code: 'GR-CM-126', desc: '紫色絨布，拉繩要用點力氣。', states: ['拉上', '拉開'],
            acts: [
              { t: '拉布幕', m: 2, set: 'toggle', skill: { work: 1 }, msg: ['布幕「唰」地打開，灰塵在燈光裡跳舞。', '布幕合上，舞台後面的世界又藏起來了。'] },
              { t: '躲在幕後偷看', m: 5, need: { state: 0 }, fx: { mood: 4 }, msg: ['從縫裡看出去，觀眾席一張一張坐滿了，心跳快了一點。'] }
            ] },
          { id: 'hl_bunting', n: '手作三角旗', k: 'bunting', x: 440, y: 14, c: '#ffd54f', c2: '#ef5350', code: 'GR-CM-127', desc: '每一面都是不同的人畫的，有貓、有花，還有一面只寫了「餓」。',
            acts: [
              { t: '把旗子掛正', m: 15, skill: { craft: 1 }, fx: { mood: 4 }, msg: ['踩著椅子重新拉緊，整串旗子精神起來了。'] },
              { t: '畫一面新的旗子', m: 20, skill: { art: 2 }, msg: ['你畫了一台腳踏車，輪子畫得不太圓，但看得出來在前進。'] }
            ] }
        ] }
    ],
    cafe2: [
      { id: 'roast', n: '烘豆室', desc: '吧台後面的小門裡，烘豆機轟轟地轉，空氣裡是焦糖和堅果的味道。', w: 600,
        theme: { wall: '#efebe9', wall2: '#6d4c41', floor: 'concrete', fc: '#8d6e63', trim: '#3e2723', light: 'dim', deco: 'brick' },
        sign: 'ROASTERY',
        npc: [{ n: '阿焙・烘豆師', x: 310, lines: ['聽，「啪」的那一聲叫一爆，豆子在跟你說它醒了。', '生豆買一份、預熱、下豆，烘好再去磨成掛耳包。', '剛烘好的豆子不要急著喝，讓它睡一晚。'] }],
        objs: [
          { id: 'ro_sack', n: '生豆麻袋桶', k: 'barrel', x: 20, w: 40, h: 52, c: '#a1887f', c2: '#c5e1a5', code: 'GR-CF-101', desc: '麻袋上印著產地，生豆是淡淡的青綠色。',
            acts: [
              { t: '買一份生豆', m: 5, cost: 120, give: { 'gr.greenbean': 1 }, msg: ['阿焙舀了一大勺：「這批有柑橘的尾韻，好好烘。」'] },
              { t: '挑掉瑕疵豆', m: 20, skill: { cook: 1, work: 1 }, fx: { mood: 2 }, msg: ['蟲蛀的、發黑的、破掉的，一顆壞豆會毀掉一整杯。', '挑到眼睛花，但托盤上的豆子整齊得像閱兵。'] }
            ] },
          { id: 'ro_roaster', n: '小型烘豆機', k: 'oven', x: 85, w: 60, h: 76, c: '#4e342e', c2: '#ff8a65', code: 'GR-CF-102', desc: '滾筒式的小機器，有一個可以偷看豆子的小窗。', states: ['冷機', '預熱完成'],
            acts: [
              { t: '預熱烘豆機', m: 10, need: { state: 0 }, set: 1, skill: { cook: 1 }, msg: ['溫度一格一格爬到兩百度，滾筒發出低低的轟轟聲。'] },
              { t: '烘一鍋豆子', m: 30, need: { state: 1, item: { 'gr.greenbean': 1 } }, take: { 'gr.greenbean': 1 }, give: { 'gr.roasted': 1 }, set: 0, skill: { cook: 3 }, game: { id: 'timing', pass: 40, label: '一爆後下豆', verb: '下豆', rounds: 4, zone: 0.14, speed: 1 }, msg: ['一爆聲劈哩啪啦響完，你數了九十秒拉開閘門——豆子是漂亮的栗子色。', '下豆、攪拌、吹涼，整間屋子都是你的味道。'] },
              { t: '清銀皮集塵盒', m: 10, skill: { work: 1 }, fx: { hygiene: -3 }, msg: ['銀皮輕得像雪，一倒就飛得到處都是。'] }
            ] },
          { id: 'ro_grind', n: '研磨包裝檯', k: 'workbench', x: 165, c: '#8d6e63', c2: '#d7ccc8', code: 'GR-CF-103', desc: '磨豆機、電子秤、封口機，和一疊空白的掛耳濾袋。',
            acts: [
              { t: '磨豆做掛耳包', m: 25, need: { item: { 'gr.roasted': 1 } }, take: { 'gr.roasted': 1 }, give: { 'gr.dripbag': 3 }, skill: { cook: 1, craft: 1 }, msg: ['每包十二克，秤到小數點後一位。封口機「喀」一聲，三包完成。'] },
              { t: '設計包裝貼紙', m: 30, skill: { art: 2 }, fx: { mood: 4 }, msg: ['你畫了店中央那棵樹，樹下寫上烘焙日。'] }
            ] },
          { id: 'ro_brew', n: '手沖練習吧', k: 'coffee', x: 275, c: '#5d4037', c2: '#ffcc80', code: 'GR-CF-104', desc: '一個濾杯、一支細嘴壺，還有一排杯測用的小碗。',
            acts: [
              { t: '沖一包自己烘的掛耳', m: 15, need: { item: { 'gr.dripbag': 1 } }, take: { 'gr.dripbag': 1 }, fx: { energy: 14, mood: 10 }, skill: { cook: 1 }, ex: 'smile', msg: ['繞圈注水，粉層鼓起來又落下去。第一口——真的有柑橘味。'] },
              { t: '咖啡知識問答', m: 15, skill: { read: 1, cook: 1 }, give: { 'gr.dripbag': 1 }, daily: 1, game: { id: 'quiz', pick: 4, qs: [
                ['咖啡豆其實是咖啡樹的哪個部位？', ['根', '果實裡的種子', '葉子'], 1],
                ['烘焙程度越深，咖啡豆的顏色通常會？', ['越深', '越淺', '不變'], 0],
                ['義式濃縮咖啡是怎麼萃取的？', ['冷水泡一整晚', '把豆子直接煮爛', '用高壓熱水快速通過咖啡粉'], 2],
                ['拿鐵主要是濃縮咖啡加上什麼？', ['檸檬汁', '牛奶', '氣泡水'], 1],
                ['咖啡裡讓人提神的主要成分是？', ['咖啡因', '維生素 C', '鈣'], 0],
                ['冷萃咖啡的做法是？', ['用滾水沖三秒', '熱咖啡加冰塊', '用冷水長時間浸泡'], 2]
              ] }, msg: ['阿焙送你一包他烘的掛耳：「答對的人喝得出差別。」', '原來咖啡豆是種子，你一直以為是豆子。'] },
              { t: '杯測練習', m: 20, cost: 40, skill: { cook: 2 }, fx: { mood: 4 }, msg: ['用湯匙大聲啜吸，阿焙說越大聲越專業。', '三碗裡你喝出了莓果、可可和「說不上來但很好」。'] }
            ] },
          { id: 'ro_shelf', n: '熟豆寄賣架', k: 'shelf', x: 345, c: '#6d4c41', c2: '#ffe0b2', code: 'GR-CF-105', desc: '店裡的豆子和客人自己烘的掛耳包，都可以放在這裡賣。',
            acts: [
              { t: '寄賣兩包掛耳', m: 10, need: { item: { 'gr.dripbag': 2 } }, take: { 'gr.dripbag': 2 }, earn: 180, daily: 2, skill: { biz: 1 }, msg: ['才擺上架，苔苔就幫你寫了小卡：「本店常客親手烘」。'] },
              { t: '貼烘焙日期標', m: 10, skill: { work: 1 }, msg: ['今天的日期、你的名字縮寫，貼得端端正正。'] }
            ] },
          { id: 'ro_sink', n: '洗杯水槽', k: 'sink', x: 435, c: '#b0bec5', c2: '#6d4c41', code: 'GR-CF-106', desc: '杯測碗、手沖壺、奶鋼杯，一天要洗上百個。', dirt: true,
            acts: [
              { t: '洗杯子（打工）', m: 60, earn: 150, daily: 1, fx: { energy: -6, hygiene: -4 }, skill: { work: 1 }, msg: ['洗到後來，你閉著眼睛都分得出哪個是拿鐵杯。'] },
              { t: '刷水槽、通排水孔', m: 10, clean: true, skill: { work: 1 }, msg: ['咖啡渣清掉，水「咕嚕」一聲順利流走。'] }
            ] },
          { id: 'ro_crate', n: '出貨木箱', k: 'crate', x: 510, txt: 'BEANS', c: '#8d6e63', c2: '#3e2723', code: 'GR-CF-107', desc: '要寄給外地客人的豆子，一箱一箱等著封。',
            acts: [
              { t: '幫忙裝箱', m: 20, skill: { work: 1 }, fx: { energy: -3 }, msg: ['每包豆子之間塞一點麻布，免得路上吵架。'] },
              { t: '把咖啡渣送去溫室堆肥', m: 10, skill: { garden: 1 }, fx: { mood: 3 }, msg: ['吳園長說咖啡渣要先曬乾再拌，蚯蚓很愛。'] }
            ] },
          { id: 'ro_pipes', n: '排煙管', k: 'pipes', x: 60, y: 12, c: '#78909c', c2: '#455a64', code: 'GR-CF-108', desc: '把烘豆的煙送到屋頂，整條街因此都是香的。',
            acts: [
              { t: '檢查排煙順不順', m: 5, skill: { craft: 1 }, msg: ['拿一張衛生紙靠近風口，被吸得緊緊的，沒問題。'] },
              { t: '擦掉管子上的油煙', m: 15, skill: { work: 1 }, fx: { hygiene: -4 }, msg: ['擦完抹布是咖啡色的，聞起來居然不討厭。'] }
            ] },
          { id: 'ro_board', n: '烘焙曲線黑板', k: 'chalkboard', x: 240, y: 36, c: '#263238', c2: '#ffcc80', code: 'GR-CF-109', desc: '畫著溫度和時間的曲線，像一座緩緩上升的山。',
            acts: [
              { t: '抄今天的烘焙曲線', m: 15, skill: { cook: 1, read: 1 }, msg: ['回溫點、一爆、下豆，三個點連起來就是一鍋豆子的一生。'] },
              { t: '畫今日豆單', m: 15, skill: { art: 1 }, fx: { mood: 2 }, msg: ['你用粉筆畫了一顆有笑臉的咖啡豆，阿焙說可以留著。'] }
            ] }
        ] },
      { id: 'deck', n: '樹頂露台', desc: '沿著樹幹的木梯爬上來，是一座圍著樹冠搭的露台。葉子就在手邊，整個綠帶都在腳下。', w: 690,
        theme: { floor: 'wood', fc: '#9c7b5c', trim: '#4f6f52', light: 'warm', outdoor: true },
        npc: [{ n: '葉子・常客插畫家', x: 360, lines: ['我每天畫同一棵樹，每天都不一樣。', '露台的薄荷可以摘，配蜂蜜泡茶很搭。', '你畫一張、我畫一張，交換好不好？'] }],
        objs: [
          { id: 'dk_stairs', n: '繞樹的木梯', k: 'stairs', x: 10, c: '#8d6e63', c2: '#4f6f52', code: 'GR-CF-110', desc: '一階一階繞著樹幹往上，扶手是一根彎彎的樹枝。',
            acts: [
              { t: '慢慢爬上露台', m: 5, fx: { mood: 3, energy: -2 }, skill: { sport: 1 }, msg: ['每爬一階，樓下的咖啡香就淡一點，葉子的味道多一點。'] },
              { t: '數樹幹上的刻度', m: 10, skill: { read: 1 }, fx: { mood: 3 }, msg: ['店裡每年在樹幹旁的柱子上畫一條線，這棵樹十年長高了兩公尺。'] }
            ] },
          { id: 'dk_mint', n: '露台薄荷箱', k: 'planter', x: 110, c: '#66bb6a', c2: '#6d4c41', code: 'GR-CF-111', desc: '苔苔種來做薄荷拿鐵的，客人幫忙照顧就可以摘。', states: ['剛剪過', '長出新葉', '一片茂盛'],
            acts: [
              { t: '澆水', m: 5, need: { state: 0 }, set: 1, skill: { garden: 1 }, msg: ['水一澆下去，薄荷味就飄上來了。'] },
              { t: '摘掉花苞', m: 10, need: { state: 1 }, set: 2, daily: 1, skill: { garden: 1 }, msg: ['把快開的花苞摘掉，葉子才會繼續長。今天已經滿滿一箱了。'] },
              { t: '剪一把薄荷', m: 10, need: { state: 2 }, set: 0, daily: 1, give: { 'gr.mint': 2 }, fx: { mood: 4 }, msg: ['留下面兩對葉子，其他的都可以帶走。'] }
            ] },
          { id: 'dk_table', n: '露台小圓桌', k: 'table', x: 210, c: '#a1887f', c2: '#4f6f52', code: 'GR-CF-112', desc: '桌面是一片樹的橫切面，杯墊也是。',
            acts: [
              { t: '調一杯蜂蜜薄荷茶', m: 15, need: { item: { 'gr.mint': 1, 'gr.honey': 1 } }, take: { 'gr.mint': 1 }, fx: { mood: 12, energy: 6 }, skill: { cook: 1 }, ex: 'smile', msg: ['薄荷拍兩下再丟進杯子，淋一匙自己的蜂蜜。風吹過來，這杯值一百分。'] },
              { t: '吃塗草莓果醬的司康', m: 15, need: { item: { 'gr.scone': 1, 'gr.jam': 1 } }, take: { 'gr.scone': 1, 'gr.jam': 1 }, fx: { hunger: 20, mood: 14 }, ex: 'x22a', msg: ['司康掰開、果醬抹厚厚一層。樹上的鳥一直看你。'] },
              { t: '畫露台速寫', m: 30, skill: { art: 2 }, fx: { mood: 4 }, msg: ['你畫了葉子的影子落在桌上的樣子。'] }
            ] },
          { id: 'dk_chair', n: '樹蔭躺椅', k: 'deckchair', x: 300, c: '#7a9a6b', c2: '#8d6e63', code: 'GR-CF-113', desc: '躺下去，視野裡只有葉子和一點點天空。',
            acts: [
              { t: '在樹冠下午睡', m: 40, fx: { energy: 18, mood: 5 }, ex: 'sleepy', msg: ['光斑在眼皮上晃，像有人拿著小鏡子逗你。'] },
              { t: '躺著讀一本書', m: 40, skill: { read: 2 }, fx: { mood: 5 }, msg: ['讀到一半書蓋在臉上，醒來還記得讀到哪一頁。'] }
            ] },
          { id: 'dk_feeder', n: '野鳥餵食台', k: 'birdcage', x: 385, c: '#c5e1a5', c2: '#5d4037', code: 'GR-CF-114', desc: '掛在枝頭的小籠架，沒有門，誰都可以來吃。',
            acts: [
              { t: '放一點零食碎屑', m: 5, need: { item: { snack: 1 } }, take: { snack: 1 }, fx: { mood: 8 }, msg: ['你才退後兩步，第一隻麻雀就到了。'] },
              { t: '等綠繡眼來', m: 15, fx: { mood: 6 }, skill: { photo: 1 }, msg: ['等了十分鐘，來了一小群，嘰嘰喳喳像在開會。'] }
            ] },
          { id: 'dk_scope', n: '樹頂望遠鏡', k: 'telescope', x: 435, c: '#4f6f52', c2: '#d7ccc8', code: 'GR-CF-115', desc: '投幣式的外型，但其實免費。',
            acts: [
              { t: '看綠帶全景', m: 10, fx: { mood: 6 }, msg: ['公園的湖、溫室的玻璃頂、運動場的紅跑道，全在一個圓圈裡。'] },
              { t: '找公園的大樟樹', m: 10, skill: { photo: 1 }, fx: { mood: 3 }, msg: ['找到了——樹上好像有一團橘色的東西，是貓嗎？'] }
            ] },
          { id: 'dk_guitar', n: '露台吉他', k: 'guitar', x: 490, c: '#c49a6c', c2: '#3e2723', code: 'GR-CF-116', desc: '誰都可以彈，琴頭夾著一張和弦小抄。',
            acts: [
              { t: '彈一首給樹聽', m: 20, need: { skill: { music: 2 } }, fx: { mood: 8 }, skill: { music: 1 }, msg: ['樹沒有鼓掌，但掉了一片葉子在你的琴上。'] },
              { t: '傍晚露台小演出（打工）', m: 60, earn: 260, daily: 1, need: { skill: { music: 4 }, hour: [16, 20] }, fx: { energy: -8, mood: 8 }, skill: { music: 2 }, game: { id: 'rhythm', title: '樹頂民謠', bpm: 92, len: 25, lanes: 4 }, msg: ['唱到第三首，樓下的客人都端著杯子上來了。', '苔苔在打賞罐旁邊放了一塊牌子：「樹也有出力」。'] }
            ] },
          { id: 'dk_umb', n: '大遮陽傘座位', k: 'umbrella', x: 530, c: '#e8f0e3', c2: '#4f6f52', code: 'GR-CF-117', desc: '葉子遮不到的那一角，補了一把大傘。',
            acts: [
              { t: '喝外帶的森林拿鐵', m: 15, need: { item: { 'gr.latte': 1 } }, take: { 'gr.latte': 1 }, fx: { mood: 10, energy: 8 }, msg: ['在樹頂喝的拿鐵，奶泡上落了一小片葉子。'] },
              { t: '跟葉子交換一張畫', m: 20, skill: { art: 1 }, fx: { mood: 6 }, msg: ['你畫她、她畫你，兩張都不太像，但都很喜歡。'] }
            ] },
          { id: 'dk_vase', n: '露台花瓶', k: 'vase', x: 620, c: '#b2dfdb', c2: '#8d6e63', code: 'GR-CF-118', desc: '放在欄杆邊的小台座上，花是客人輪流帶來的。',
            acts: [
              { t: '插上一枝鮮花', m: 5, need: { item: { 'gr.flower': 1 } }, take: { 'gr.flower': 1 }, fx: { mood: 8 }, skill: { art: 1 }, msg: ['今天輪到你。桔梗配著背後的樹葉，剛剛好。'] },
              { t: '幫花瓶換水', m: 5, skill: { work: 1 }, fx: { mood: 1 }, msg: ['舊水倒給薄荷喝，一點都不浪費。'] }
            ] }
        ] }
    ],
    gym: [
      { id: 'court', n: '綜合球場', desc: '跑道旁邊的綠色球場，一邊是籃球架、一邊是羽球網。計分牌上還留著昨天的比數。', w: 860,
        theme: { floor: 'concrete', fc: '#3f8f6b', trim: '#ffffff', light: 'cool', outdoor: true },
        npc: [{ n: '阿躍・社區籃球隊長', x: 150, lines: ['缺一！你來得正好！', '社區運動會快到了，計分牌那邊可以報名。', '輸贏不重要——這句話是輸的人發明的，但我還是要說。'] }],
        objs: [
          { id: 'ct_hoop', n: '全場籃球架', k: 'hoop', x: 25, c: '#ff7043', c2: '#eceff1', code: 'GR-GY-101', desc: '新換的籃網，進球會有很好聽的「唰」。',
            acts: [
              { t: '練罰球一百顆', m: 30, need: { st: { energy: 15 } }, fx: { energy: -10, mood: 6 }, skill: { sport: 2 }, msg: ['進了六十三顆，比上次多五顆。', '投到第八十顆手開始抖，阿躍說那才是真正的練習。'] },
              { t: '三對三鬥牛', m: 40, need: { st: { energy: 25 } }, fx: { energy: -18, mood: 12, hygiene: -8 }, skill: { sport: 3 }, ex: 'happy', msg: ['最後一球你傳給空檔的隊友，他投進了，然後整隊撲上來。'] },
              { t: '幫忙補籃網', m: 20, skill: { craft: 1 }, fx: { mood: 3 }, msg: ['踩在阿躍的肩膀上把網子勾回去，他說你很重。'] }
            ] },
          { id: 'ct_bench', n: '板凳席', k: 'bench', x: 190, c: '#1565c0', c2: '#cfd8dc', code: 'GR-GY-102', desc: '板凳底下塞滿了水壺和毛巾。',
            acts: [
              { t: '坐著休息喝水', m: 10, fx: { energy: 6, mood: 2 }, msg: ['喘到說不出話，但嘴角是往上的。'] },
              { t: '幫忙翻計分板', m: 30, skill: { work: 1 }, fx: { mood: 4 }, msg: ['二十一比十九，你翻牌的手比球員還緊張。'] }
            ] },
          { id: 'ct_cone', n: '敏捷訓練錐', k: 'cone', x: 290, w: 26, h: 38, c: '#ffca28', c2: '#fafafa', code: 'GR-GY-103', desc: '排成一個十字，練折返和變向。',
            acts: [
              { t: '折返跑', m: 15, need: { st: { energy: 15 } }, fx: { energy: -10, mood: 4 }, skill: { sport: 2 }, msg: ['左、右、前、後，鞋底在地上吱吱叫。'] },
              { t: '騎自己修的車繞錐', m: 20, need: { flag: 'gr_bike', hint: '先到活動中心的修理工坊把舊腳踏車修好' }, fx: { mood: 10, energy: -6 }, skill: { sport: 2 }, msg: ['龍頭一擺、身體一壓，老車繞錐繞得比你想的靈活。'] }
            ] },
          { id: 'ct_bike', n: '公共腳踏車架', k: 'bike', x: 345, c: '#43a047', c2: '#37474f', code: 'GR-GY-104', desc: '停著幾台大家騎來運動的車，旁邊有共用的打氣筒。',
            acts: [
              { t: '幫大家的車打氣', m: 10, skill: { work: 1 }, fx: { mood: 3 }, msg: ['一台一台捏過去，有一台的主人會很感謝你。'] },
              { t: '學基本保養', m: 20, skill: { craft: 2 }, msg: ['鏈條、煞車、胎壓，出門前看這三樣就夠了。'] }
            ] },
          { id: 'ct_net', n: '羽球場圍網', k: 'fence', x: 430, c: '#fafafa', c2: '#2e7d32', code: 'GR-GY-105', desc: '擋風用的矮圍網，裡面是兩面羽球場。',
            acts: [
              { t: '打一場羽球', m: 30, need: { st: { energy: 15 } }, fx: { energy: -12, mood: 10 }, skill: { sport: 2 }, msg: ['對面的阿姨每一球都吊你後場，你跑得像在抓蝴蝶。', '最後一分殺球得分，球落地的聲音很爽。'] },
              { t: '撿球', m: 10, skill: { work: 1 }, fx: { energy: -2 }, msg: ['撿了一整筒，其中三顆羽毛已經禿了。'] }
            ] },
          { id: 'ct_sign', n: '計分立牌', k: 'sign', x: 545, txt: 'SCORE', c: '#263238', c2: '#ffeb3b', code: 'GR-GY-106', desc: '下面貼著社區運動會的報名表，還剩幾格。',
            acts: [
              { t: '報名社區運動會', m: 10, need: { flag: 'gr_gym_ready', hint: '先在運動場的置物櫃換上運動服', noflag: 'gr_sports_entry' }, flag: { gr_sports_entry: 1 }, fx: { mood: 5 }, msg: ['你在「四百公尺」那欄寫下名字。阿勇教練遠遠地喊：「報了就要練！器材室見！」'] },
              { t: '參加社區運動會', m: 90, earn: 400, daily: 1, need: { flag: 'gr_trained', hint: '先報名，再到器材室完成一次賽前特訓', st: { energy: 30 } }, give: { 'gr.medal': 1 }, flag: { gr_sports_done: 1 }, fx: { energy: -25, mood: 20 }, skill: { sport: 4 }, ex: 'laugh', game: { id: 'timing', pass: 40, label: '最後衝線', verb: '衝', rounds: 5, zone: 0.12, speed: 1.2 }, msg: ['最後一個彎道你聽見全場在喊你的名字，壓線的時候胸口往前一挺——獎牌掛上脖子，還有一個紅包。', '衝過終點就躺在草地上，天空好藍。'] }
            ] },
          { id: 'ct_mat', n: '拉筋墊', k: 'mat', x: 610, c: '#4fc3f7', c2: '#01579b', code: 'GR-GY-107', desc: '鋪在場邊樹蔭下，打完球的人都在這裡躺成一排。',
            acts: [
              { t: '賽後收操', m: 15, fx: { energy: 6, mood: 4 }, skill: { sport: 1 }, msg: ['小腿、大腿、髖，每個地方停三十秒。'] },
              { t: '教小朋友翻跟斗', m: 20, fx: { mood: 8, energy: -5 }, msg: ['你示範了一次，站起來的時候天還在轉。'] }
            ] },
          { id: 'ct_cooler', n: '場邊飲水機', k: 'cooler', x: 705, c: '#e1f5fe', c2: '#0288d1', code: 'GR-GY-108', desc: '大家排隊裝水的地方，也是交換八卦的地方。',
            acts: [
              { t: '裝水喝', m: 2, fx: { energy: 3, mood: 1 }, msg: ['冰的。全身的毛孔都說謝謝。'] },
              { t: '幫忙換水桶', m: 10, skill: { work: 1 }, fx: { energy: -3 }, msg: ['二十公升扛上去、對準、放下，「咕咚」。'] }
            ] },
          { id: 'ct_bins', n: '球場回收桶', k: 'bins', x: 760, c: '#1e88e5', c2: '#43a047', code: 'GR-GY-109', desc: '運動飲料的瓶子佔了九成。',
            acts: [
              { t: '把空瓶踩扁回收', m: 10, skill: { work: 1 }, fx: { mood: 2 }, msg: ['瓶蓋和瓶身分開丟，你今天救了三十個瓶子。'] },
              { t: '巡場撿垃圾', m: 20, skill: { work: 1 }, fx: { mood: 5, energy: -3 }, msg: ['撿到一隻護腕，掛在計分牌上等主人。'] }
            ] }
        ] },
      { id: 'clubhouse', n: '器材室健身房', desc: '跑道底下的半地下室，一半堆球具、一半擺器材，獎盃櫃的玻璃擦得最亮。', w: 680,
        theme: { wall: '#f5f5f5', wall2: '#e57373', floor: 'carpet', fc: '#546e7a', trim: '#c62828', light: 'cool', deco: 'stripe' },
        sign: 'CLUBHOUSE',
        need: { flag: 'gr_gym_ready', hint: '先在運動場的置物櫃換上運動服，穿便服不能進器材室' },
        npc: [{ n: '鐵姐・重訓教練', x: 340, lines: ['重量不重要，姿勢對才重要。', '報了運動會的人，來跑步機做一次間歇，我幫你計時。', '得了獎牌可以放進獎盃櫃，那是全社區的。'] }],
        objs: [
          { id: 'ch_tread', n: '跑步機', k: 'treadmill', x: 20, c: '#37474f', c2: '#ef5350', code: 'GR-GY-110', desc: '面板上有人用奇異筆寫了「你可以」。',
            acts: [
              { t: '跑五公里', m: 30, need: { st: { energy: 20 } }, fx: { energy: -15, mood: 8 }, skill: { sport: 3 }, msg: ['三公里的時候想放棄，四公里的時候忘了這件事。'] },
              { t: '賽前間歇特訓', m: 45, need: { flag: 'gr_sports_entry', hint: '先到球場的計分立牌報名社區運動會', st: { energy: 25 } }, flag: { gr_trained: 1 }, fx: { energy: -20, mood: 6 }, skill: { sport: 3 }, game: { id: 'rhythm', pass: 40, title: '間歇衝刺', bpm: 132, len: 25, lanes: 4 }, msg: ['衝四百、走兩百，重複六趟。鐵姐按下碼錶：「可以，你準備好了。」', '最後一趟腿是軟的，但你沒有停。'] }
            ] },
          { id: 'ch_weights', n: '啞鈴架', k: 'weights', x: 110, c: '#424242', c2: '#c62828', code: 'GR-GY-111', desc: '從兩公斤到二十公斤，握把的止滑紋都被磨平了。',
            acts: [
              { t: '練手臂和肩膀', m: 25, need: { st: { energy: 15 } }, fx: { energy: -12, mood: 5 }, skill: { sport: 2 }, msg: ['最後兩下是用意志力舉起來的。', '鐵姐把你的手肘往內推了兩公分：「這樣才對。」'] },
              { t: '把啞鈴歸位', m: 10, skill: { work: 1 }, fx: { mood: 2 }, msg: ['「用完歸位」四個字，是健身房的最高道德。'] }
            ] },
          { id: 'ch_mat', n: '核心墊', k: 'mat', x: 195, c: '#ef5350', c2: '#263238', code: 'GR-GY-112', desc: '墊子上印著一圈一圈的汗漬地圖。',
            acts: [
              { t: '仰臥起坐三十下', m: 15, need: { st: { energy: 10 } }, fx: { energy: -8, mood: 4 }, skill: { sport: 2 }, msg: ['第二十五下開始，每一下都在跟天花板對看。'] },
              { t: '躺著冥想收操', m: 15, fx: { energy: 5, mood: 6 }, msg: ['聽著別人跑步機的聲音，居然很好睡。'] }
            ] },
          { id: 'ch_case', n: '社區獎盃櫃', k: 'case', x: 285, c: '#ffd54f', c2: '#5d4037', code: 'GR-GY-113', desc: '歷年運動會的獎盃和合照，最舊的一張已經泛黃。',
            acts: [
              { t: '把獎牌放進獎盃櫃', m: 5, need: { item: { 'gr.medal': 1 } }, take: { 'gr.medal': 1 }, flag: { gr_medal_show: 1 }, fx: { mood: 15 }, ex: 'happy', msg: ['鐵姐幫你把獎牌掛在今年那一格，旁邊貼上你的名字。「以後的小朋友會看到。」'] },
              { t: '看歷年的合照', m: 10, skill: { read: 1 }, fx: { mood: 4 }, msg: ['二十年前的阿勇教練頭髮好多，而且已經在喊「先熱身」。'] }
            ] },
          { id: 'ch_pool', n: '休息區撞球桌', k: 'pooltable', x: 375, c: '#2e7d32', c2: '#5d4037', code: 'GR-GY-114', desc: '絨布有幾處補丁，球會在那裡小小轉彎。',
            acts: [
              { t: '打一局九號球', m: 30, fx: { mood: 8 }, skill: { sport: 1 }, msg: ['你瞄了很久，球進了，是另一顆。', '最後一顆九號球慢慢滾進底袋，全場安靜了一秒。'] },
              { t: '幫球桿上巧克', m: 5, skill: { work: 1 }, fx: { mood: 1 }, msg: ['藍色的粉沾了滿手，看起來很專業。'] }
            ] },
          { id: 'ch_cooler', n: '飲水機', k: 'cooler', x: 505, c: '#eceff1', c2: '#c62828', code: 'GR-GY-115', desc: '旁邊放著一罐大家共用的運動飲料粉。',
            acts: [
              { t: '喝水', m: 2, fx: { energy: 4 }, msg: ['一口氣喝掉一整杯。'] },
              { t: '泡一瓶運動飲料帶走', m: 5, cost: 15, give: { drink: 1 }, msg: ['投十五元進零錢罐，舀兩匙粉，搖一搖。'] }
            ] },
          { id: 'ch_cab', n: '球具器材櫃', k: 'cabinet', x: 550, c: '#78909c', c2: '#ffca28', code: 'GR-GY-116', desc: '籃球、羽球拍、跳繩、角錐，借了要登記。',
            acts: [
              { t: '清點器材（打工）', m: 60, earn: 160, daily: 1, skill: { work: 2 }, fx: { energy: -5 }, msg: ['籃球十二顆、羽球拍九支半——有一支斷了，你另外放。', '借出登記簿對了三次，終於找到那條失蹤的跳繩。'] },
              { t: '幫球打氣', m: 10, skill: { work: 1 }, fx: { mood: 2 }, msg: ['打到拍下去會彈回腰的高度，剛好。'] }
            ] },
          { id: 'ch_board', n: '訓練課表白板', k: 'whiteboard', x: 125, y: 36, c: '#fafafa', c2: '#c62828', code: 'GR-GY-117', desc: '鐵姐的字很大：「今天：腿。明天：也是腿。」',
            acts: [
              { t: '運動常識問答', m: 15, skill: { read: 1, sport: 1 }, game: { id: 'quiz', pick: 4, qs: [
                ['標準田徑場的跑道，最內圈一圈是幾公尺？', ['200', '400', '800'], 1],
                ['籃球比賽中，在三分線外投進算幾分？', ['3 分', '2 分', '4 分'], 0],
                ['馬拉松全程大約是幾公里？', ['21', '100', '42'], 2],
                ['排球比賽每一隊同時上場幾個人？', ['5', '6', '11'], 1],
                ['足球比賽每隊上場幾人（含守門員）？', ['11', '9', '15'], 0],
                ['運動前先做什麼，可以幫助身體準備好？', ['憋氣', '大吃一頓', '熱身'], 2]
              ] }, msg: ['鐵姐說腦袋也是肌肉，要練。', '你把「馬拉松四十二公里」記起來了，雖然不打算跑。'] },
              { t: '寫今天的訓練紀錄', m: 5, skill: { sport: 1 }, fx: { mood: 2 }, msg: ['寫下組數和次數，下次才知道自己進步了多少。'] }
            ] },
          { id: 'ch_dart', n: '飛鏢靶', k: 'dartboard', x: 430, y: 50, c: '#c62828', c2: '#263238', code: 'GR-GY-118', desc: '靶的周圍牆上有很多小洞，都是歷史。',
            acts: [
              { t: '射一輪飛鏢', m: 15, fx: { mood: 7 }, skill: { sport: 1 }, msg: ['三支鏢，一支紅心、一支外圈、一支在牆上。'] },
              { t: '比輸的請飲料', m: 20, cost: 35, fx: { mood: 8 }, msg: ['你輸了，但請飲料的時候大家都很開心。'] }
            ] }
        ] }
    ],
    library2: [
      { id: 'kids', n: '故事小屋', desc: '脫鞋才能進來的小房間，地上鋪著軟墊，角落有一頂閱讀帳篷，牆上掛著這個月壽星的三角旗。', w: 630,
        theme: { wall: '#fffde7', wall2: '#f8bbd0', floor: 'carpet', fc: '#ffcc80', trim: '#f57c00', light: 'warm', deco: 'stripe' },
        sign: 'STORY ROOM',
        npc: [{ n: '豆豆・幼兒園大班', x: 300, lines: ['你會畫鳥嗎？我只會畫雞。', '帳篷裡面是秘密基地，你可以進來，但是要說通關密語。', '書書阿姨說，看過鳥的人才可以做賞鳥小冊。'] }],
        objs: [
          { id: 'kd_tent', n: '閱讀小帳篷', k: 'tent', x: 20, c: '#ffb74d', c2: '#7e57c2', code: 'GR-LB-101', desc: '裡面有三個抱枕和一支手電筒，通關密語是「請多指教」。',
            acts: [
              { t: '鑽進去讀繪本', m: 20, fx: { mood: 8 }, skill: { read: 1 }, msg: ['帳篷裡只坐得下一個大人，你的腳露在外面。'] },
              { t: '用手電筒講故事', m: 20, skill: { act: 2 }, fx: { mood: 6 }, msg: ['手電筒從下巴往上照，豆豆又怕又要你再講一次。'] }
            ] },
          { id: 'kd_stage', n: '紙偶劇小舞台', k: 'stage', x: 145, w: 90, h: 24, c: '#ef5350', c2: '#ffd54f', code: 'GR-LB-102', desc: '紙箱做的舞台，布幕是一條舊圍巾。',
            acts: [
              { t: '演一齣紙偶劇', m: 30, skill: { act: 2 }, fx: { mood: 10 }, game: { id: 'simon', pads: ['小兔子', '大野狼', '老奶奶', '獵人'], rounds: 5 }, msg: ['你一個人演四個角色，大野狼的聲音不小心變成老奶奶，小朋友笑倒一片。', '謝幕的時候，紙偶們一起鞠躬。'] },
              { t: '做新的紙偶', m: 30, skill: { craft: 2, art: 1 }, msg: ['用冰棒棍和色紙做了一隻五色鳥，豆豆說牠看起來很餓。'] }
            ] },
          { id: 'kd_table', n: '手作小桌', k: 'table', x: 255, c: '#a5d6a7', c2: '#f57c00', code: 'GR-LB-103', desc: '矮矮的桌子，大人要跪著才用得到。',
            acts: [
              { t: '和小朋友做賞鳥小冊', m: 40, need: { flag: 'gr_bird2', hint: '先到公園湖畔看水鳥，再到林間小徑找到五色鳥' }, give: { 'gr.birdbook': 1 }, daily: 1, skill: { art: 2, read: 1 }, fx: { mood: 8 }, ex: 'smile', msg: ['你畫小白鷺和五色鳥，豆豆負責上色（五色鳥變成了七色）。書書阿姨說：「拿去貼在公園步道的解說牌吧，那裡剛好缺一塊。」'] },
              { t: '教摺紙鶴', m: 15, skill: { craft: 1 }, fx: { mood: 4 }, msg: ['摺到翅膀那一步，全桌的小朋友同時卡住。'] }
            ] },
          { id: 'kd_easel', n: '塗鴉畫架', k: 'easel', x: 340, c: '#fff59d', c2: '#8d6e63', code: 'GR-LB-104', desc: '夾著一大張白報紙，蠟筆只剩短短的。',
            acts: [
              { t: '跟小朋友一起畫圖', m: 20, skill: { art: 2 }, fx: { mood: 5 }, msg: ['你畫樹，豆豆在樹上加了十二隻雞。'] },
              { t: '玩你畫我猜', m: 20, fx: { mood: 8 }, skill: { art: 1 }, msg: ['你畫了一台腳踏車，大家猜是「眼鏡」。'] }
            ] },
          { id: 'kd_crate', n: '積木玩具箱', k: 'crate', x: 395, w: 50, h: 40, txt: 'TOYS', c: '#4fc3f7', c2: '#f57c00', code: 'GR-LB-105', desc: '木頭積木、布偶，和一隻少了一顆眼睛的熊。',
            acts: [
              { t: '蓋積木城堡', m: 20, fx: { mood: 7 }, skill: { craft: 1 }, msg: ['蓋到第七層，豆豆一個噴嚏，全倒。你們又蓋了一次。'] },
              { t: '把玩具收回箱子', m: 10, skill: { work: 1 }, fx: { mood: 2 }, msg: ['你幫獨眼熊找了個靠枕的位置，讓牠坐著。'] }
            ] },
          { id: 'kd_mat', n: '午睡軟墊', k: 'mat', x: 460, c: '#ce93d8', c2: '#fff59d', code: 'GR-LB-106', desc: '拼圖造型的巧拼墊，躺上去有一點點塑膠味。',
            acts: [
              { t: '陪小朋友午睡', m: 30, fx: { energy: 12, mood: 4 }, ex: 'sleepy', msg: ['本來只是陪，結果你比他們先睡著。'] },
              { t: '帶唱手指謠', m: 15, fx: { mood: 8 }, skill: { music: 1 }, msg: ['「一根手指頭變變變——」十幾根小手指一起變成毛毛蟲。'] }
            ] },
          { id: 'kd_cab', n: '立體書矮櫃', k: 'cabinet', x: 540, w: 50, h: 60, c: '#ffcc80', c2: '#8d6e63', code: 'GR-LB-107', desc: '一翻開就會跳出城堡和恐龍的書，所以也最容易壞。',
            acts: [
              { t: '修補破掉的立體書', m: 25, skill: { craft: 2 }, fx: { mood: 4 }, msg: ['恐龍的脖子用紙膠帶接回去了，翻開又站得起來。'] },
              { t: '整理立體書', m: 15, skill: { work: 1, read: 1 }, msg: ['每本都翻開檢查一次，被跳出來的鯊魚嚇到兩次。'] }
            ] },
          { id: 'kd_chalk', n: '注音黑板', k: 'chalkboard', x: 150, y: 36, c: '#2e7d32', c2: '#fffde7', code: 'GR-LB-108', desc: '下半部全是小朋友的塗鴉，上半部才是書書阿姨的字。',
            acts: [
              { t: '教小朋友寫名字', m: 20, skill: { read: 1, act: 1 }, fx: { mood: 5 }, msg: ['豆豆把自己的名字寫成兩顆圓圓的豆子，其實也沒錯。'] },
              { t: '畫今天的天氣', m: 5, skill: { art: 1 }, fx: { mood: 2 }, msg: ['你畫了一顆戴墨鏡的人造太陽。'] }
            ] },
          { id: 'kd_bunting', n: '壽星三角旗', k: 'bunting', x: 380, y: 14, c: '#f06292', c2: '#4fc3f7', code: 'GR-LB-109', desc: '每面旗子寫著一個這個月生日的小朋友的名字。',
            acts: [
              { t: '掛上本月壽星的名字', m: 10, skill: { craft: 1 }, fx: { mood: 4 }, msg: ['這個月有五位壽星，其中一位是書書阿姨，她叫你不要寫年紀。'] },
              { t: '剪新的旗子', m: 15, skill: { craft: 1, art: 1 }, msg: ['色紙對摺再剪，一次可以做出兩面。'] }
            ] }
        ] },
      { id: 'archive', n: '文史修書室', desc: '書庫最裡面的小房間，檯燈下攤著待修的舊書，牆上是一張手繪的綠帶老地圖。', w: 600,
        theme: { wall: '#efe6d5', wall2: '#8d6e63', floor: 'wood', fc: '#7b5e45', trim: '#3e2723', light: 'dim', deco: 'wood' },
        sign: 'ARCHIVE',
        need: { skill: { read: 6 }, hint: '學識 Lv6 以上才能進文史修書室——多讀幾本書再來吧' },
        npc: [{ n: '墨伯・文史工作者', x: 320, lines: ['每本舊書都被人翻過，那些手的溫度還在。', '綠帶以前是一片苗圃，後來人搬進來，樹沒有搬走。', '乾燥花圈？放在這裡的花瓶上剛好，老房間需要一點花。'] }],
        objs: [
          { id: 'ar_drawer', n: '卡片目錄櫃', k: 'drawer', x: 20, c: '#8d6e63', c2: '#d7ccc8', code: 'GR-LB-110', desc: '電腦化以前的索引卡，一張卡片一本書。',
            acts: [
              { t: '查卡片找書', m: 10, skill: { read: 1 }, msg: ['抽出一張卡片，背面有人用鉛筆寫：「這本好看」。'] },
              { t: '把弄亂的卡片重新歸類', m: 20, skill: { work: 1, read: 1 }, game: { id: 'sort', bins: ['文學', '自然', '歷史', '藝術'], n: 10, items: [['新詩選集', 0], ['短篇小說集', 0], ['散文集', 0], ['鳥類圖鑑', 1], ['植物的一生', 1], ['星空觀察手冊', 1], ['綠帶開發史', 2], ['老地圖集', 2], ['社區口述歷史', 2], ['水彩技法', 3], ['陶藝入門', 3], ['花藝設計', 3]] }, msg: ['四大類各歸各位，墨伯說這個櫃子十年沒這麼整齊了。', '你發現「花藝設計」的借閱紀錄最多，大概是小蒔。'] }
            ] },
          { id: 'ar_shelf', n: '地方誌書櫃', k: 'bookcase', x: 90, c: '#5d4037', c2: '#bcaaa4', code: 'GR-LB-111', desc: '只能在室內閱讀的地方文獻，書背都褪成同一種棕色。',
            acts: [
              { t: '讀綠帶開發史', m: 45, skill: { read: 3 }, fx: { mood: 4 }, msg: ['原來公園的大樟樹，是當年苗圃留下來的最後一棵。', '讀到第一任里長是個種花的，難怪這一區到處是花。'] },
              { t: '抄一段老故事', m: 20, skill: { read: 1, art: 1 }, msg: ['你用鋼筆抄下溫室第一次開出向日葵的那一天。'] }
            ] },
          { id: 'ar_bench', n: '修書工作檯', k: 'workbench', x: 185, c: '#a1887f', c2: '#efe6d5', code: 'GR-LB-112', desc: '骨刀、漿糊、和紙，還有壓書用的兩塊磚頭。',
            acts: [
              { t: '修補一本舊書', m: 40, skill: { craft: 3, read: 1 }, fx: { mood: 6 }, game: { id: 'craft', name: '修好的舊書', order: true, steps: [['破損狀況', ['書背脫落', '書頁撕裂', '封面褪色']], ['材料', ['和紙', '書背布', '修補漿糊']], ['工法', ['補頁', '重新裝訂', '加書套']]] }, msg: ['和紙順著纖維撕成毛邊，貼上去幾乎看不出來。這本書又可以被翻一百次。', '壓上磚頭，明天才能打開。修書是一件不能急的事。'] },
              { t: '做一本線裝筆記本', m: 40, cost: 50, skill: { craft: 2 }, fx: { mood: 5 }, msg: ['四個孔、一條線，繞完剛好回到起點。'] }
            ] },
          { id: 'ar_copier', n: '老影印機', k: 'copier', x: 295, c: '#cfd8dc', c2: '#546e7a', code: 'GR-LB-113', desc: '暖機要三分鐘，印出來的紙是溫的。',
            acts: [
              { t: '影印資料', m: 5, cost: 10, skill: { read: 1 }, msg: ['印了兩頁老地圖，墨伯提醒你：「原件要輕輕放。」'] },
              { t: '幫忙數位化老照片（打工）', m: 90, earn: 220, daily: 1, fx: { energy: -6 }, skill: { code: 1, work: 2 }, msg: ['掃了六十張，每一張都要寫上年份和地點。', '有一張是公園噴水池落成那天，池邊站滿了人。'] }
            ] },
          { id: 'ar_safe', n: '珍本保險櫃', k: 'safe', x: 365, c: '#455a64', c2: '#ffd54f', code: 'GR-LB-114', desc: '裡面只有三本書，但每本都比這棟樓老。', states: ['鎖著', '打開'],
            acts: [
              { t: '開關珍本櫃', m: 5, set: 'toggle', skill: { work: 1 }, msg: ['轉盤左三、右一、左二，「喀」。', '關上櫃門，把轉盤打亂。'] },
              { t: '戴手套翻閱珍本', m: 30, need: { state: 1 }, skill: { read: 3 }, fx: { mood: 6 }, msg: ['一頁一頁用骨刀輕輕翻，紙薄得像蟬的翅膀。'] }
            ] },
          { id: 'ar_desk', n: '口述歷史錄音桌', k: 'desk', x: 425, c: '#6d4c41', c2: '#90a4ae', code: 'GR-LB-115', desc: '一台錄音機、兩張椅子，還有一盒面紙。',
            acts: [
              { t: '訪問社區長輩', m: 40, flag: { gr_oral: 1 }, skill: { read: 2, act: 1 }, fx: { mood: 8 }, msg: ['林奶奶講她年輕時在苗圃打工，一天要搬三百盆樹苗。', '里長伯講到第一次辦同樂會，只來了七個人，他還是唱完了。'] },
              { t: '整理逐字稿', m: 30, need: { flag: 'gr_oral', hint: '先訪問一位長輩，才有錄音可以整理' }, skill: { read: 2, code: 1 }, msg: ['聽一句、打一句，連笑聲都要記下來：「（笑）」。'] }
            ] },
          { id: 'ar_vase', n: '窗邊的空花瓶', k: 'vase', x: 530, c: '#bcaaa4', c2: '#3e2723', code: 'GR-LB-116', desc: '鮮花的水氣對書不好，所以一直空著。',
            acts: [
              { t: '掛上乾燥花圈', m: 5, need: { item: { 'gr.wreath': 1 } }, take: { 'gr.wreath': 1 }, flag: { gr_wreath_gift: 1 }, fx: { mood: 12 }, ex: 'smile', msg: ['乾燥花不用水，剛好。墨伯摘下眼鏡看了看：「這個房間第一次有花。」'] },
              { t: '撢花瓶和窗台的灰', m: 5, skill: { work: 1 }, fx: { mood: 1 }, msg: ['灰塵在檯燈的光裡慢慢落下。'] }
            ] },
          { id: 'ar_map', n: '綠帶老地圖', k: 'map', x: 8, y: 40, c: '#d7c4a1', c2: '#5d4037', code: 'GR-LB-117', desc: '手繪的，那時候還沒有湖，公園的位置寫著「苗圃」。',
            acts: [
              { t: '對照今昔', m: 15, skill: { read: 2 }, msg: ['溫室的位置五十年沒變，連門的方向都一樣。'] },
              { t: '拼回破損的地圖摹本', m: 25, skill: { read: 1, craft: 1 }, fx: { mood: 4 }, game: { id: 'puzzle', title: '綠帶老地圖' }, msg: ['最後一塊放回去，是那棵大樟樹的位置。', '拼好之後，墨伯用鎮紙小心壓住四個角。'] }
            ] },
          { id: 'ar_photo', n: '老照片牆', k: 'painting', x: 300, y: 50, c: '#5d4037', c2: '#d7ccc8', code: 'GR-LB-118', desc: '黑白照片裡的人，有幾位現在還住在這裡。',
            acts: [
              { t: '看老照片', m: 10, fx: { mood: 4 }, skill: { read: 1 }, msg: ['一個綁辮子的小女孩站在樹苗旁邊——墨伯說那是林奶奶。'] },
              { t: '幫照片重寫說明卡', m: 15, skill: { read: 1, art: 1 }, msg: ['「建城第三年，第一屆社區運動會，冠軍得到一隻雞。」'] }
            ] }
        ] }
    ]
  }
});
