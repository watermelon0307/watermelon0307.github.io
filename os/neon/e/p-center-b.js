/* 新霓市・霓虹中心區（center）加開房間｜延伸資料包，格式見 docs/neon-city/entry-venues.md「加開房間」
   每個場所往裡面多走 2～3 間：後場、倉庫、辦公樓層、月台、頂樓……主廳買到的東西、拿到的旗標，會在後面的房間接著用。
   銀行、交易所、酒店等內容都是遊戲裡的虛構玩法，不是真實的理財或專業建議。 */

/* ===== 一、便利商店・全息廣場・星環商業塔 ===== */
(window.NEON_PACKS = window.NEON_PACKS || []).push({
  did: 'center',
  items: {
    'ce.rice_tub': { n: '一桶剛煮好的白飯' },
    'ce.sweet_potato': { n: '烤地瓜', eat: { hunger: 16, mood: 6 } },
    'ce.stock_slip': { n: '進貨點收單' },
    'ce.corn': { n: '炭烤醬油玉米', eat: { hunger: 16, mood: 6 } },
    'ce.vinyl': { n: '二手黑膠唱片' },
    'ce.plushie': { n: '廣場吉祥物「霓霓」娃娃' },
    'ce.latte_art': { n: '員工特調拿鐵', eat: { energy: 12, mood: 6 } },
    'ce.project_file': { n: '專案資料夾' },
    'ce.proposal': { n: '數據分析提案' },
    'ce.gold_pin': { n: '星環金質徽章' }
  },
  rooms: {
    store: [
      {
        id: 'kitchen', n: '鮮食廚房', w: 640, sign: 'FRESH LAB',
        desc: '推開「員工專用」的門，大電鍋噗噗冒著蒸氣，不鏽鋼檯面上排著一整排等著捏的飯糰模具。',
        theme: { wall: '#EEF3F6', wall2: '#C9D6DE', floor: 'tile', fc: '#D9DEE2', trim: '#2FA36B', light: 'cool', deco: 'tile' },
        npc: [{ n: '阿蓮姨・鮮食師傅', x: 300, hours: [5, 14], lines: ['飯要趁熱捏，手沾一點鹽水就不黏。', '海苔最後再包，才會脆。', '你捏的三角越來越挺了，有前途。'] }],
        objs: [
          { id: 'kt_sink', n: '洗手消毒槽', k: 'sink', x: 60, code: 'ST-101', c: '#C8D4DC', desc: '進廚房第一件事：洗手二十秒。牆上貼著七步驟圖解。',
            dirt: true,
            acts: [
              { t: '洗手消毒', m: 3, fx: { hygiene: 3 }, msg: ['搓到泡泡蓋住手背，沖乾淨。', '指縫、指尖、手腕，一步都沒漏。'] },
              { t: '刷洗水槽', m: 10, clean: true, skill: { work: 1 }, msg: ['水槽刷到看得見自己的臉。'] }
            ] },
          { id: 'kt_ricepot', n: '十人份大電鍋', k: 'pot', x: 124, code: 'ST-102', c: '#D8DCE0', c2: '#2FA36B', desc: '開關跳起來的那一聲「喀」，是整間廚房最療癒的聲音。',
            states: ['空鍋', '煮飯中', '飯熟了'],
            acts: [
              { t: '洗米下鍋', m: 10, need: { state: 0, item: { ingredient: 1 } }, take: { ingredient: 1 }, set: 1, skill: { cook: 1 }, msg: ['洗到水變清，水位剛好淹過第一個指節。'] },
              { t: '等開關跳起來', m: 30, need: { state: 1 }, set: 2, fx: { mood: 2 }, msg: ['喀！蒸氣從鍋蓋邊緣竄出來，滿屋都是飯香。'] },
              { t: '盛出一桶熱飯', m: 5, need: { state: 2 }, set: 0, give: { 'ce.rice_tub': 1 }, daily: 1, msg: ['飯粒亮晶晶的，用飯匙切拌幾下鬆開。'] }
            ] },
          { id: 'kt_prep', n: '飯糰捏製檯', k: 'workbench', x: 176, code: 'ST-103', c: '#B8C4CC', c2: '#F2C14E', desc: '三角模具、鹽水碗和一疊海苔，旁邊是店長寫的口味單。',
            acts: [
              { t: '照單捏飯糰', m: 25, need: { item: { 'ce.rice_tub': 1 } }, take: { 'ce.rice_tub': 1 }, give: { 'ce.onigiri': 2 }, skill: { cook: 2 }, flag: { ce_store_fresh: 1 }, ex: 'serious',
                game: { id: 'craft', name: '店長指定飯糰', order: true, pass: 50, steps: [['米飯', ['白飯', '紫米', '五穀飯']], ['內餡', ['鮭魚', '鮪魚美乃滋', '梅子']], ['海苔', ['整片包', '腰帶式', '不包']]] },
                msg: ['兩顆飯糰包好貼上標籤，阿蓮姨說可以上架了。', '三角挺、內餡在正中間，合格！'] },
              { t: '練習三角捏法', m: 15, skill: { cook: 1, craft: 1 }, msg: ['轉三下、壓三下，三角就出來了。'] },
              { t: '包裝貼標', m: 10, need: { flag: 'ce_store_fresh', hint: '先親手捏過一批飯糰' }, skill: { work: 1 }, fx: { mood: 3 }, msg: ['效期標籤貼得又正又平，看了就舒服。'] }
            ] },
          { id: 'kt_oven', n: '地瓜保溫烤箱', k: 'oven', x: 280, code: 'ST-104', c: '#5A4A3A', c2: '#FF9A3A', desc: '石頭上躺著一排烤到流蜜的地瓜。',
            acts: [
              { t: '買一條烤地瓜', m: 3, cost: 45, give: { 'ce.sweet_potato': 1 }, msg: ['挑了一條皮皺皺的，那種最甜。'] },
              { t: '幫地瓜翻面', m: 10, skill: { cook: 1, work: 1 }, msg: ['每一條都轉四分之一圈，受熱才均勻。'] }
            ] },
          { id: 'kt_fridge', n: '鮮食冷藏庫', k: 'fridge', x: 340, code: 'ST-105', c: '#DDF0FF', desc: '便當、三明治、沙拉，每一盒都有自己的效期。',
            acts: [
              { t: '檢查效期', m: 15, skill: { work: 1, read: 1 },
                game: { id: 'sort', bins: ['還能賣', '今晚報廢'], n: 8, items: [['今早到貨的三明治', 0], ['明天到期的鮮奶', 0], ['剛捏好的飯糰', 0], ['後天到期的布丁', 0], ['下週到期的優格', 0], ['今晚午夜到期的便當', 1], ['標籤寫今天的沙拉', 1], ['昨天的涼麵', 1], ['今晚到期的手捲', 1]] },
                msg: ['該下架的一盒都沒漏掉。'] },
              { t: '領一顆員工飯糰', m: 2, need: { flag: 'ce_store_fresh', hint: '親手捏過飯糰的人才有員工鮮食' }, give: { 'ce.onigiri': 1 }, daily: 1, msg: ['阿蓮姨塞給你一顆：「自己捏的，吃起來不一樣吧？」'] }
            ] },
          { id: 'kt_bins', n: '廚餘回收桶', k: 'bins', x: 400, code: 'ST-106', c: '#6A8A6A', desc: '藍色放回收、綠色放廚餘，蓋子要蓋好。',
            acts: [
              { t: '倒廚餘', m: 5, skill: { work: 1 }, fx: { hygiene: -2, mood: 2 }, msg: ['瀝乾再倒，袋子才不會破。'] },
              { t: '沖洗回收桶', m: 10, skill: { work: 1 }, fx: { hygiene: -3 }, msg: ['桶子沖得乾乾淨淨，一點味道都沒有。'] }
            ] },
          { id: 'kt_cart', n: '鮮食配送台車', k: 'cart', x: 490, code: 'ST-107', c: '#C0C8D0', c2: '#2FA36B', desc: '做好的鮮食從這裡推去賣場。',
            acts: [
              { t: '推鮮食去賣場上架', m: 15, need: { flag: 'ce_store_fresh', hint: '先捏好一批飯糰才有東西可以上架' }, skill: { work: 1 }, fx: { energy: -3, mood: 4 }, msg: ['飯糰正面朝外排好，馬上就有客人拿走一顆。'] },
              { t: '整理空籃', m: 10, skill: { work: 1 }, msg: ['空籃一個疊一個，疊成一座小塔。'] }
            ] },
          { id: 'kt_board', n: '鮮食排程白板', k: 'whiteboard', x: 150, y: 36, code: 'ST-108', desc: '幾點煮飯、幾點出貨，寫得密密麻麻。',
            acts: [
              { t: '看今日鮮食排程', m: 3, skill: { work: 1 }, msg: ['十一點前要出六十顆飯糰。'] },
              { t: '寫交接事項', m: 5, skill: { work: 1 }, fx: { mood: 2 }, msg: ['你寫下：「鹽水碗記得換，海苔剩兩包。」'] }
            ] },
          { id: 'kt_vent', n: '抽風口', k: 'vent', x: 500, y: 20, code: 'ST-109', desc: '嗡嗡地把蒸氣抽走。',
            states: ['關閉', '運轉中'],
            acts: [
              { t: '開關抽風', m: 1, set: 'toggle', msg: ['抽風機嗡地轉起來。', '廚房安靜下來。'] },
              { t: '清濾網', m: 10, skill: { work: 1 }, fx: { hygiene: -2 }, msg: ['濾網泡過熱水，油垢一刷就掉。'] }
            ] }
        ]
      },
      {
        id: 'stock', n: '後倉庫與店長室', w: 680, sign: 'STAFF ONLY',
        desc: '紙箱堆到天花板，中間只留一條一人寬的走道，盡頭是店長那張永遠堆著報表的小桌。',
        theme: { wall: '#D9D2C4', wall2: '#B8AE9A', floor: 'concrete', fc: '#9A9A96', trim: '#2FA36B', light: 'dim', deco: 'plain' },
        npc: [{ n: '小胖・物流司機', x: 110, hours: [4, 10], lines: ['今天的貨有四十二箱，飲料最重。', '簽收之前一定要對數量喔。', '我跑這條線五年了，哪家店的貓叫什麼我都知道。'] }],
        objs: [
          { id: 'sk_pallet', n: '到貨棧板', k: 'pallet', x: 60, code: 'ST-111', c: '#B8905A', desc: '剛卸下來的貨，箱子上還帶著清晨的涼氣。',
            acts: [
              { t: '點收進貨', m: 20, give: { 'ce.stock_slip': 1 }, daily: 1, skill: { work: 1 }, game: { id: 'memory', pairs: 5, pass: 50 }, msg: ['箱數和出貨單對得起來，你在點收單上簽了名。'] },
              { t: '搬箱子進倉', m: 15, fx: { energy: -5 }, skill: { sport: 1, work: 1 }, msg: ['蹲下、抱緊、用腿站起來，腰就不會痠。'] }
            ] },
          { id: 'sk_ladder', n: '倉庫鋁梯', k: 'ladder', x: 140, code: 'ST-112', c: '#B0B8C0', desc: '最上層的貨只有它搆得到。',
            acts: [
              { t: '爬上去拿高處的貨', m: 5, fx: { energy: -2 }, skill: { sport: 1 }, msg: ['原來泡麵的備貨都藏在最上面。'] },
              { t: '換倉庫燈管', m: 10, skill: { craft: 1, work: 1 }, msg: ['新燈管一亮，才發現角落有一箱被遺忘的聖誕裝飾。'] }
            ] },
          { id: 'sk_shelf', n: '倉儲層架', k: 'shelf', x: 180, code: 'ST-113', c: '#8A8A90', c2: '#F2C14E', desc: '照品類分區，先到的放外面。',
            acts: [
              { t: '先進先出整理', m: 20, skill: { work: 2 },
                msg: ['快到期的都在最外面了，報廢會少很多。'] },
              { t: '先買一包還沒上架的新口味', m: 5, cost: 55, give: { snack: 1 }, msg: ['柚子胡椒洋芋片，你是全城第一個吃到的人。'] }
            ] },
          { id: 'sk_desk', n: '店長辦公桌', k: 'desk', x: 270, code: 'ST-114', c: '#A08A6A', c2: '#7CFFB2', desc: '螢幕上是銷售報表，鍵盤旁邊壓著下週的班表。',
            acts: [
              { t: '交點收單', m: 5, need: { item: { 'ce.stock_slip': 1 } }, take: { 'ce.stock_slip': 1 }, earn: 240, daily: 1, skill: { biz: 1 }, flag: { ce_store_trusted: 1 }, msg: ['店長看了一眼：「數量全對，以後進貨就交給你點。」順手發了點收津貼。'] },
              { t: '學排班表', m: 20, skill: { biz: 1, work: 1 }, msg: ['每個人都排到想要的休假日，奇蹟。'] },
              { t: '看銷售報表', m: 10, skill: { biz: 1 }, msg: ['下雨天關東煮會多賣三成，原來如此。'] }
            ] },
          { id: 'sk_safe', n: '店內保險箱', k: 'safe', x: 366, code: 'ST-115', c: '#5A6068', c2: '#D8B040', desc: '放零用金和備用鑰匙，密碼只有店長信任的人知道。',
            states: ['上鎖', '打開'],
            acts: [
              { t: '輸入密碼', m: 3, need: { state: 0, flag: 'ce_store_trusted', hint: '先把點收單交給店長，她才會把密碼告訴你' }, set: 1, game: { id: 'simon', pads: ['紅鍵', '黃鍵', '綠鍵', '藍鍵'], rounds: 4 }, msg: ['喀噠，門彈開了。'] },
              { t: '清點零用金並鎖好', m: 15, need: { state: 1 }, set: 0, skill: { biz: 2, work: 1 }, fx: { mood: 3 }, msg: ['一塊錢都沒少，轉上密碼盤。'] }
            ] },
          { id: 'sk_locker', n: '員工置物櫃', k: 'locker', x: 420, code: 'ST-116', c: '#4A8A6A', desc: '每個櫃門上都貼著名字和一張小貼紙。',
            acts: [
              { t: '換上制服', m: 3, fx: { mood: 2, hygiene: 2 }, skill: { style: 1 }, msg: ['綠色圍裙一綁，就有店員的樣子了。'] },
              { t: '靠著櫃子休息', m: 10, fx: { energy: 5 }, msg: ['閉眼五分鐘，耳邊是冷藏庫的嗡嗡聲。'] }
            ] },
          { id: 'sk_cooler', n: '倉庫飲水機', k: 'cooler', x: 494, code: 'ST-117', desc: '水桶咕嚕咕嚕地冒泡。',
            acts: [
              { t: '裝一杯水喝', m: 3, fx: { energy: 2, mood: 1 }, msg: ['冰水下肚，醒了一半。'] },
              { t: '換水桶', m: 5, fx: { energy: -2 }, skill: { work: 1 }, msg: ['十九公升，一口氣舉上去。'] }
            ] },
          { id: 'sk_crate', n: '待退貨箱', k: 'crate', x: 530, txt: 'RETURN', code: 'ST-118', c: '#A07A4A', desc: '壓到的、印錯的，都先放這裡等廠商收。',
            acts: [
              { t: '整理退貨', m: 15, skill: { work: 1 }, msg: ['每一件都填好退貨原因。'] },
              { t: '壓扁紙箱回收', m: 10, fx: { energy: -2, mood: 3 }, skill: { work: 1 }, msg: ['一腳踩下去「啪」的一聲，意外地紓壓。'] }
            ] },
          { id: 'sk_cork', n: '員工佈告欄', k: 'cork', x: 290, y: 40, code: 'ST-119', desc: '班表、宣導單，還有同事留的便條。',
            acts: [
              { t: '看排班', m: 2, skill: { work: 1 }, msg: ['阿傑連上三天大夜，辛苦了。'] },
              { t: '貼一張鼓勵便條', m: 3, fx: { mood: 3 }, msg: ['你寫：「大夜班的各位，早餐我放冰箱了。」'] }
            ] }
        ]
      }
    ],
    plaza: [
      {
        id: 'market', n: '廣場後街市集', w: 860, sign: 'NIGHT MARKET',
        desc: '繞到全息牆的背面，一整排掛著燈籠的攤位飄著烤玉米的醬香，唱片攤的喇叭小小聲地轉著老歌。',
        theme: { floor: 'stone', fc: '#7E7A8C', trim: '#FF8A3D', light: 'neon', outdoor: true },
        npc: [
          { n: '春嬌姨・烤玉米攤', x: 180, hours: [16, 24], lines: ['玉米要刷三次醬才入味。', '今天的炭很旺，你聞聞看。', '幫我顧一下攤？我教你翻面。'] },
          { n: '阿默・二手唱片攤', x: 600, hours: [15, 23], lines: ['黑膠的沙沙聲才是音樂的呼吸。', '這箱一張一百八，慢慢挑。', '封面漂亮的通常也好聽，真的。'] }
        ],
        objs: [
          { id: 'mk_corn', n: '烤玉米攤', k: 'stall', x: 60, code: 'PZ-101', c: '#FF8A3D', c2: '#FFE08A', desc: '遮雨棚下掛著「三十年老醬」的手寫招牌。',
            acts: [
              { t: '買炭烤玉米', m: 5, cost: 70, give: { 'ce.corn': 1 }, msg: ['醬油焦香，上面還撒了芝麻。', '春嬌姨多刷了一層醬：「送你的。」'] },
              { t: '幫忙顧攤刷醬', m: 60, earn: 320, daily: 1, need: { st: { energy: 15 } }, skill: { cook: 1, work: 1 }, fx: { energy: -8 }, game: { id: 'timing', label: '刷醬翻面', verb: '翻', rounds: 4, zone: 0.14, speed: 1.1 }, msg: ['一小時烤了四十支，沒有一支焦掉。', '排隊的客人說你翻玉米的手勢很專業。'] }
            ] },
          { id: 'mk_grill', n: '自助炭火烤爐', k: 'grill', x: 180, code: 'PZ-102', c: '#4A4A50', c2: '#FF5A2A', desc: '市集借給大家用的烤爐，自己帶食材來。',
            dirt: true,
            acts: [
              { t: '自己烤一支玉米', m: 15, need: { item: { ingredient: 1 } }, take: { ingredient: 1 }, give: { 'ce.corn': 1 }, skill: { cook: 1 }, msg: ['邊烤邊轉，烤到每一粒都金黃。'] },
              { t: '刷洗烤網', m: 10, clean: true, skill: { work: 1 }, fx: { hygiene: -3 }, msg: ['烤網刷回銀色，下一位用起來才安心。'] }
            ] },
          { id: 'mk_record', n: '二手唱片攤', k: 'stall', x: 260, code: 'PZ-103', c: '#7A5AC8', c2: '#FFD86B', desc: '木箱裡塞滿黑膠，封面都有點泛黃。',
            acts: [
              { t: '翻唱片箱', m: 15, skill: { music: 1 }, fx: { mood: 4 }, msg: ['翻到一張封面畫著鯨魚的專輯，沒聽過，但好想聽。'] },
              { t: '買一張黑膠', m: 5, cost: 180, give: { 'ce.vinyl': 1 }, msg: ['阿默用牛皮紙幫你包好：「回去記得先擦一擦。」'] },
              { t: '幫忙把唱片分類歸位', m: 15, skill: { music: 1 }, fx: { mood: 5 }, msg: ['你把同一位歌手的專輯都排在一起，阿默說下次算你便宜一點。'] }
            ] },
          { id: 'mk_claw', n: '市集夾娃娃機', k: 'claw', x: 390, txt: 'LUCKY', code: 'PZ-104', c: '#FF6EC7', desc: '裡面躺著廣場吉祥物「霓霓」，頭上有一顆小星星。',
            acts: [
              { t: '夾霓霓娃娃', m: 5, cost: 30, give: { 'ce.plushie': 1 }, fx: { mood: 6 }, game: { id: 'claw', prizes: ['霓霓娃娃', '星星吊飾', '小燈籠', '彩虹糖'], tries: 3 }, msg: ['爪子晃了兩下，穩穩地把霓霓抓出來！'] },
              { t: '看別人夾', m: 5, fx: { mood: 2 }, msg: ['前面的小朋友差一點點，全場一起「啊——」。'] }
            ] },
          { id: 'mk_bench', n: '市集長椅', k: 'bench', x: 460, code: 'PZ-105', c: '#8A5A3A', desc: '椅背上釘著一塊小銅牌，寫著提案市民的名字。',
            acts: [
              { t: '坐下吃烤玉米', m: 10, need: { item: { 'ce.corn': 1 } }, take: { 'ce.corn': 1 }, fx: { hunger: 16, mood: 8 }, ex: 'x22a', msg: ['一排一排啃得乾乾淨淨。'] },
              { t: '找刻著你名字的小銅牌', m: 5, need: { flag: 'ce_bench_plan', hint: '在市政府規劃科畫過廣場長椅配置圖之後，這裡才會有你的名字' }, daily: 1, fx: { mood: 14 }, ex: 'happy', msg: ['「本長椅由市民提案設置」——下面那行小字，是你的名字。'] },
              { t: '歇歇腳', m: 10, fx: { energy: 5 }, msg: ['燈籠的光在地上晃呀晃。'] }
            ] },
          { id: 'mk_sign', n: '市集立牌', k: 'sign', x: 560, txt: 'MARKET', code: 'PZ-106', c: '#FF8A3D', desc: '寫著今天有哪些攤位，下面畫了一張小地圖。',
            acts: [
              { t: '看今日攤位表', m: 3, skill: { read: 1 }, msg: ['今天多了一攤手工果醬。'] },
              { t: '把被風吹歪的立牌扶正', m: 3, fx: { mood: 2 }, skill: { work: 1 }, msg: ['順手把底座的沙包也壓好了。'] }
            ] },
          { id: 'mk_bins', n: '市集分類回收站', k: 'bins', x: 620, code: 'PZ-107', c: '#3E8A6A', desc: '竹籤、紙碗、飲料杯，各有各的家。',
            acts: [
              { t: '幫忙垃圾分類', m: 15, skill: { work: 1 }, fx: { mood: 4 },
                game: { id: 'sort', bins: ['一般垃圾', '資源回收', '廚餘'], n: 9, items: [['用過的竹籤', 0], ['沾醬的餐巾紙', 0], ['破掉的塑膠袋', 0], ['寶特瓶', 1], ['鋁罐', 1], ['乾淨的紙杯', 1], ['玻璃瓶', 1], ['玉米梗', 2], ['吃剩的炒麵', 2], ['果皮', 2]] },
                msg: ['攤商們說今晚的回收站是歷來最整齊的一次。'] },
              { t: '丟掉手上的垃圾', m: 2, fx: { hygiene: 2 }, msg: ['手終於空出來了。'] }
            ] },
          { id: 'mk_bike', n: '市集外送腳踏車', k: 'bike', x: 710, code: 'PZ-108', c: '#2A9AC8', desc: '後座綁著保溫箱，車鈴很響。',
            acts: [
              { t: '幫攤位跑一趟外送', m: 30, earn: 180, daily: 1, need: { st: { energy: 15 } }, fx: { energy: -8 }, skill: { sport: 1 }, msg: ['把六支玉米送到商業塔大廳，還是熱的。'] },
              { t: '幫輪胎打氣', m: 5, skill: { craft: 1 }, msg: ['胎壓剛好，騎起來輕快多了。'] }
            ] },
          { id: 'mk_lantern', n: '許願紅燈籠', k: 'lantern', x: 420, y: 60, w: 24, h: 36, code: 'PZ-109', c: '#FF4A3A', desc: '掛在攤位之間的鐵線上，下面垂著一張張許願籤。',
            states: ['熄著', '亮著'],
            acts: [
              { t: '拉一下燈繩', m: 1, set: 'toggle', msg: ['燈籠亮起暖紅色的光。', '燈籠暗了下來。'] },
              { t: '掛一張許願籤', m: 3, need: { state: 1 }, fx: { mood: 4 }, msg: ['你寫下：「希望明天也有好吃的。」'] }
            ] }
        ]
      },
      {
        id: 'backstage', n: '地下後台練團室', w: 720, sign: 'BACKSTAGE',
        desc: '表演區旁一道小樓梯往下，隔音棉貼滿整面牆，音箱上還留著上一團用膠帶貼的歌單。',
        theme: { wall: '#241B3A', wall2: '#3A2A55', floor: 'concrete', fc: '#4A4660', trim: '#FF6EC7', light: 'neon', deco: 'brick' },
        npc: [{ n: '阿鼓・練團室管理員', x: 130, hours: [14, 24], lines: ['器材借了要登記，用完線要捲好。', '上台前喝溫水，不要喝冰的。', '彈錯沒關係，笑著彈下去觀眾就不會發現。'] }],
        objs: [
          { id: 'bs_stairs', n: '通往廣場的樓梯', k: 'stairs', x: 60, code: 'PZ-111', c: '#5A5470', desc: '樓梯口透進廣場的霓虹光。',
            acts: [
              { t: '把器材搬上廣場', m: 10, need: { flag: 'ce_busk_tuned', hint: '先在調音台把音箱調好' }, fx: { energy: -5 }, skill: { sport: 1 }, flag: { ce_busk_ready: 1 }, msg: ['音箱、線材、麥克風架，三趟搬完，可以開唱了。'] },
              { t: '坐在樓梯上聽別團排練', m: 15, fx: { mood: 6 }, skill: { music: 1 }, msg: ['副歌卡了三次，第四次全團一起笑出來。'] }
            ] },
          { id: 'bs_amp', n: '出借音箱', k: 'amp', x: 154, code: 'PZ-112', c: '#2A2A34', c2: '#FF6EC7', desc: '貼著「登記後可借・摔壞照價賠償」。',
            acts: [
              { t: '登記借音箱', m: 5, need: { flag: 'ce_busker', hint: '先到廣場的街頭藝人登記機完成登記' }, flag: { ce_busk_gear: 1 }, skill: { biz: 1 }, msg: ['阿鼓在借用表上寫下你的名字：「這顆聲音很暖，好好用。」'] },
              { t: '檢查線材', m: 5, skill: { craft: 1 }, msg: ['有一條導線接觸不良，換掉了。'] }
            ] },
          { id: 'bs_mixer', n: '調音台', k: 'dj', x: 200, code: 'PZ-113', c: '#3A3050', c2: '#7CFFB2', desc: '一排推桿和旋鈕，每一顆都貼著手寫標籤。',
            acts: [
              { t: '調音試音', m: 20, need: { flag: 'ce_busk_gear', hint: '先登記借一顆音箱' }, skill: { music: 2 }, flag: { ce_busk_tuned: 1 }, game: { id: 'timing', label: '音量平衡', verb: '定位', rounds: 4, zone: 0.13, speed: 1.1, pass: 50 }, msg: ['人聲和吉他終於不打架了。', '阿鼓豎起大拇指：「這個平衡可以上台。」'] },
              { t: '玩混音', m: 20, skill: { music: 1 }, fx: { mood: 6 }, msg: ['你疊出了一段會讓人點頭的節奏。'] }
            ] },
          { id: 'bs_synth', n: '電子琴', k: 'synth', x: 294, code: 'PZ-114', c: '#2A2A34', desc: '白鍵有一顆有點黃，但音很準。',
            acts: [
              { t: '練和弦', m: 20, skill: { music: 1 }, msg: ['四個和弦輪一圈，手指記住位置了。'] },
              { t: '寫一段旋律', m: 30, skill: { music: 2 }, fx: { mood: 4, energy: -3 }, msg: ['你把剛才市集的叫賣聲寫成了前奏。'] }
            ] },
          { id: 'bs_drum', n: '爵士鼓', k: 'drum', x: 378, code: 'PZ-115', c: '#C83A5A', desc: '鼓皮上有無數鼓棒留下的小白點。',
            acts: [
              { t: '打鼓發洩', m: 15, fx: { mood: 8, energy: -5 }, skill: { music: 1 }, msg: ['亂打一通之後，心情好得不得了。'] },
              { t: '鼓點練習', m: 20, skill: { music: 2 }, game: { id: 'rhythm', title: '地下節拍', bpm: 128, len: 25, lanes: 4 }, msg: ['過門打得乾淨俐落。'] }
            ] },
          { id: 'bs_mic', n: '後台麥克風', k: 'mic', x: 452, code: 'PZ-116', desc: '收音頭上套著一顆粉紅色的防噴罩。',
            acts: [
              { t: '開嗓暖聲', m: 10, skill: { music: 1 }, fx: { mood: 3 }, msg: ['從低音一路哼到高音，喉嚨打開了。'] },
              { t: '廣場夜間小場演出', m: 45, need: { st: { energy: 20 }, flag: 'ce_busk_ready', hint: '器材要先調好音、搬上廣場' }, earn: 380, daily: 1, skill: { music: 2, act: 1 }, fx: { energy: -10, mood: 10 }, ex: 'happy', game: { id: 'rhythm', title: '後台安可', bpm: 118, len: 30, lanes: 4 }, msg: ['有了音箱，連噴水池那頭的人都走過來聽。', '最後一首大家一起打拍子，喊了安可。'] }
            ] },
          { id: 'bs_sofa', n: '後台舊沙發', k: 'sofa', x: 484, code: 'PZ-117', c: '#6A3A5A', desc: '彈簧有點塌，但每個樂手都在上面睡著過。',
            acts: [
              { t: '癱著休息', m: 20, fx: { energy: 8, mood: 3 }, msg: ['一坐下去就陷進去，起不來了。'] },
              { t: '跟樂手交換歌單', m: 15, skill: { music: 1 }, fx: { mood: 5 }, msg: ['你多了三首沒聽過的歌可以練。'] },
              { t: '用唱盤放你的黑膠', m: 20, need: { item: { 'ce.vinyl': 1 } }, fx: { mood: 10 }, skill: { music: 1 }, msg: ['唱針落下，沙沙聲之後是一段溫柔的薩克斯風。'] }
            ] },
          { id: 'bs_tools', n: '器材工具牆', k: 'toolwall', x: 190, y: 40, code: 'PZ-118', desc: '起子、斜口鉗、備用弦，還有一捲萬用膠帶。',
            acts: [
              { t: '幫吉他換弦', m: 15, skill: { craft: 1, music: 1 }, msg: ['新弦亮亮的，聲音也亮亮的。'] },
              { t: '練習八字捲線', m: 10, skill: { work: 1, craft: 1 }, msg: ['一正一反，線就不會打結。阿鼓說這是後台的基本功。'] }
            ] },
          { id: 'bs_cork', n: '樂團徵人板', k: 'cork', x: 400, y: 44, code: 'PZ-119', desc: '「徵貝斯手，會煮咖哩更好」。',
            acts: [
              { t: '看徵團員小卡', m: 5, fx: { mood: 2 }, skill: { read: 1 }, msg: ['有一團在找會吹口哨的主唱。'] },
              { t: '貼出自己的小卡', m: 5, need: { flag: 'ce_busker', hint: '登記成街頭藝人後才能貼卡' }, fx: { mood: 5 }, flag: { ce_band_card: 1 }, msg: ['你寫下：「什麼都會一點，最會的是不怯場。」'] }
            ] }
        ]
      }
    ],
    tower: [
      {
        id: 'lounge', n: '37 樓員工休息層', w: 760, sign: 'CREW LOUNGE',
        desc: '辦公區後面的玻璃門一推，咖啡香和撞球聲把鍵盤聲擋在門外。',
        theme: { wall: '#F2EEE6', wall2: '#D8CFC0', floor: 'wood', fc: '#B9946A', trim: '#2A6FDB', light: 'warm', deco: 'panel' },
        npc: [
          { n: '梅姐・茶水間管理員', x: 130, hours: [8, 16], lines: ['咖啡機的蒸氣管用完要擦，不然會結奶垢。', '午休二十分鐘，下午會差很多。', '你的杯子我幫你洗好放架上了。'] },
          { n: '小芳・行政助理', x: 470, hours: [10, 19], lines: ['讀書會每週三，歡迎新人。', '撞球桌輸的人要請飲料喔。', '高層樓層要有識別證，電梯才會停。'] }
        ],
        objs: [
          { id: 'lg_coffee', n: '義式咖啡機', k: 'coffee', x: 60, code: 'TW-101', c: '#3A3A40', c2: '#C8A070', desc: '全公司最常排隊的地方，比會議室還熱門。',
            dirt: true,
            acts: [
              { t: '照同事的單做咖啡', m: 10, give: { 'ce.latte_art': 1 }, daily: 2, skill: { cook: 1 },
                game: { id: 'craft', name: '同事點的咖啡', order: true, steps: [['濃縮', ['單份', '雙份']], ['奶', ['鮮奶', '燕麥奶', '不加奶']], ['溫度', ['熱的', '冰的']]] },
                msg: ['做對了，同事讓你也給自己打一杯。', '奶泡綿密，杯面還拉出一片葉子。'] },
              { t: '清洗蒸氣管', m: 10, clean: true, skill: { work: 1 }, msg: ['噴一下蒸氣、擦乾淨，梅姐點點頭。'] }
            ] },
          { id: 'lg_cooler', n: '飲水機', k: 'cooler', x: 124, code: 'TW-102', desc: '公司裡一半的消息都是在這裡交換的。',
            acts: [
              { t: '裝水喝', m: 3, fx: { energy: 2 }, msg: ['喝水是今天完成的第一個待辦事項。'] },
              { t: '在飲水機旁閒聊', m: 10, fx: { mood: 5 }, skill: { biz: 1 }, msg: ['聽說下個月要辦員工旅遊，地點在海堤。'] }
            ] },
          { id: 'lg_pool', n: '撞球桌', k: 'pooltable', x: 164, code: 'TW-103', c: '#2E7A5A', c2: '#7A4A2A', desc: '綠色絨布上有一個不明顯的咖啡漬。',
            acts: [
              { t: '打一局', m: 20, fx: { mood: 8 }, skill: { sport: 1 }, msg: ['黑八進袋，漂亮。'] },
              { t: '把球擺回三角框', m: 3, fx: { mood: 1 }, skill: { work: 1 }, msg: ['下一位可以直接開球了。'] }
            ] },
          { id: 'lg_tv', n: '休息區電視', k: 'tv', x: 290, code: 'TW-104', c: '#3A3A40', desc: '遙控器永遠在沙發縫裡。',
            states: ['財經台', '體育台'],
            acts: [
              { t: '轉台', m: 1, set: 'toggle', msg: ['轉到體育台，正在播籃球精華。', '轉回財經台。'] },
              { t: '看財經新聞', m: 15, need: { state: 0 }, skill: { biz: 1 }, msg: ['主播說星環指數今天「穩中帶穩」。'] },
              { t: '看球賽精華', m: 15, need: { state: 1 }, fx: { mood: 6 }, msg: ['壓哨三分球！整個休息區一起叫出來。'] }
            ] },
          { id: 'lg_sofa', n: '午睡沙發', k: 'sofa', x: 386, code: 'TW-105', c: '#6A8AB0', desc: '旁邊疊著幾條公司發的小毯子。',
            acts: [
              { t: '午休二十分鐘', m: 20, need: { hour: [12, 14] }, daily: 1, fx: { energy: 18, mood: 4 }, ex: 'sleepy', msg: ['鬧鐘響的時候，你正夢到報表自己對齊了。'] },
              { t: '吃午餐便當', m: 20, need: { item: { 'ce.lunchbox': 1 } }, take: { 'ce.lunchbox': 1 }, fx: { hunger: 28, mood: 5 }, ex: 'x22a', msg: ['三杯雞配白飯，連九層塔都吃光了。'] }
            ] },
          { id: 'lg_vend', n: '零食販賣機', k: 'vending', x: 496, code: 'TW-106', c: '#2A6FDB', desc: '下午三點的救星。',
            acts: [
              { t: '買零食', m: 2, cost: 50, give: { snack: 1 }, msg: ['一包堅果，假裝很健康。'] },
              { t: '買氣泡水', m: 2, cost: 35, give: { drink: 1 }, msg: ['咚。冰的。'] }
            ] },
          { id: 'lg_mat', n: '伸展瑜珈墊', k: 'mat', x: 556, code: 'TW-107', c: '#8AC8A0', desc: '人資鼓勵大家每天離開座位動一動。',
            acts: [
              { t: '午間伸展操', m: 15, fx: { energy: 6, mood: 4 }, skill: { sport: 1 }, msg: ['脖子轉一圈，喀喀兩聲，舒服。'] },
              { t: '閉眼冥想', m: 10, fx: { mood: 6 }, msg: ['把腦袋裡開著的分頁一個一個關掉。'] }
            ] },
          { id: 'lg_dart', n: '飛鏢靶', k: 'dartboard', x: 250, y: 50, code: 'TW-108', desc: '靶旁邊的牆上有幾個可疑的小洞。',
            acts: [
              { t: '射飛鏢', m: 10, fx: { mood: 5 }, skill: { sport: 1 }, game: { id: 'timing', label: '瞄準紅心', verb: '射', rounds: 3, zone: 0.1, speed: 1.3 }, msg: ['正中紅心！可惜沒有人看到。', '至少都在靶上。'] },
              { t: '把飛鏢拔下來收好', m: 2, fx: { mood: 1 }, skill: { work: 1 }, msg: ['三支都插回鏢筒了。'] }
            ] },
          { id: 'lg_cork', n: '社團佈告欄', k: 'cork', x: 400, y: 40, code: 'TW-109', desc: '羽球社、桌遊社、程式讀書會。',
            acts: [
              { t: '看社團公告', m: 5, fx: { mood: 2 }, skill: { read: 1 }, msg: ['桌遊社這週玩合作遊戲，輸贏都一起。'] },
              { t: '報名程式讀書會', m: 5, need: { flag: 'ce_hired', hint: '員工才能報名公司社團' }, flag: { ce_code_club: 1 }, skill: { code: 1 }, msg: ['你的名字寫在報名表第七格。'] }
            ] }
        ]
      },
      {
        id: 'datalab', n: '資料機房與檔案室', w: 640, sign: 'DATA LAB',
        desc: '門一關上，只剩機櫃風扇的嗡嗡聲；一排排小綠燈像深夜還醒著的眼睛。',
        theme: { wall: '#101826', wall2: '#1C2A3E', floor: 'metal', fc: '#34445A', trim: '#3FF6FF', light: 'cool', deco: 'stripe' },
        npc: [{ n: '阿寬・機房工程師', x: 330, hours: [9, 19], lines: ['機房很冷，下次帶件外套。', '備份做三份，才睡得著。', '有問題先重開機，不行再來找我。'] }],
        objs: [
          { id: 'dl_cabinet', n: '專案檔案櫃', k: 'cabinet', x: 60, code: 'TW-111', c: '#5A6A80', desc: '每個抽屜都有編號，鑰匙掛在阿寬的腰上。',
            acts: [
              { t: '調閱專案資料', m: 10, need: { flag: 'ce_hired', hint: '通過人資櫃檯的面試、成為員工才能調閱' }, give: { 'ce.project_file': 1 }, daily: 1, skill: { work: 1 }, msg: ['你領到一份上季的營運數據，封面蓋著「內部使用」。'] },
              { t: '幫忙歸檔', m: 15, skill: { work: 1 },
                msg: ['每一份都回到正確的抽屜。'] }
            ] },
          { id: 'dl_copier', n: '高速影印機', k: 'copier', x: 134, code: 'TW-112', desc: '一分鐘六十張，前提是碳粉還有。',
            states: ['待機', '缺碳粉'],
            acts: [
              { t: '印一疊會議資料', m: 5, need: { state: 0 }, set: 1, skill: { work: 1 }, msg: ['印到最後一份，螢幕跳出「請更換碳粉匣」。'] },
              { t: '換碳粉匣', m: 8, need: { state: 1 }, set: 0, skill: { craft: 1 }, fx: { hygiene: -2 }, msg: ['搖一搖、推到底，手指黑了一點點。'] }
            ] },
          { id: 'dl_server', n: '主機機櫃', k: 'server', x: 200, code: 'TW-113', c: '#1C2A3E', c2: '#7CFFB2', desc: '公司所有的報表都住在這裡面。',
            states: ['運轉正常', '過熱警示'],
            acts: [
              { t: '巡檢指示燈', m: 10, skill: { code: 1 }, msg: ['每一顆燈的位置你都記住了。'] },
              { t: '跑壓力測試', m: 15, need: { state: 0 }, set: 1, skill: { code: 2 }, fx: { energy: -3 }, msg: ['風扇聲越來越大，溫度警示亮了。'] },
              { t: '重啟過熱節點', m: 10, need: { state: 1 }, set: 0, skill: { code: 1 }, msg: ['重新開機之後，綠燈一顆一顆亮回來。'] }
            ] },
          { id: 'dl_desk', n: '分析工作站', k: 'desk', x: 262, w: 90, code: 'TW-114', c: '#2A3A50', c2: '#3FF6FF', desc: '三個螢幕，一個放程式、一個放圖表、一個放貓的桌布。',
            acts: [
              { t: '做數據分析', m: 45, need: { item: { 'ce.project_file': 1 } }, take: { 'ce.project_file': 1 }, give: { 'ce.proposal': 1 }, skill: { code: 2, biz: 1 }, fx: { energy: -6 }, ex: 'think', game: { id: 'puzzle', title: '營收拼圖', pass: 40 }, msg: ['圖表一拼起來，問題出在哪裡一目瞭然。你把結論整理成一份提案。'] },
              { t: '寫小程式自動化', m: 40, need: { flag: 'ce_code_club', hint: '先在 37 樓休息層的社團佈告欄報名程式讀書會，學長才會借你帳號' }, skill: { code: 2 }, fx: { energy: -5 }, msg: ['本來要按兩百次的事，現在按一次。'] }
            ] },
          { id: 'dl_robot', n: '巡檢機器人「小環」', k: 'robot', x: 368, code: 'TW-115', c: '#8FE3FF', desc: '沿著地上的黃線慢慢巡邏，遇到人會讓路。',
            acts: [
              { t: '跟小環打招呼', m: 2, fx: { mood: 4 }, msg: ['它的螢幕臉眨了眨眼：「今日機房溫度，舒適。」'] },
              { t: '回答它的邏輯題', m: 15, skill: { code: 2 },
                game: { id: 'quiz', pick: 4, qs: [
                  ['二進位的「10」等於十進位的多少？', ['2', '10', '3'], 0],
                  ['程式裡的「迴圈」是用來？', ['重複做同一件事', '把程式刪掉', '讓螢幕變亮'], 0],
                  ['「如果下雨就帶傘，否則不帶」是哪一種程式結構？', ['迴圈', '條件判斷', '註解'], 1],
                  ['程式出錯時，找出並修正錯誤的過程叫做？', ['除錯', '備份', '壓縮'], 0],
                  ['把資料多存一份到別的地方，叫做？', ['格式化', '備份', '重新命名'], 1],
                  ['1 個位元組（byte）等於幾個位元（bit）？', ['4', '10', '8'], 2]
                ] }, msg: ['小環放了一段電子煙火：「回答正確。」'] }
            ] },
          { id: 'dl_drawer', n: '線材抽屜', k: 'drawer', x: 420, code: 'TW-116', c: '#5A6A80', desc: '打開是一團黑色的義大利麵。',
            acts: [
              { t: '整理線材', m: 10, skill: { work: 1 }, fx: { mood: 2 }, msg: ['用束帶一條一條綁好，抽屜終於關得起來。'] },
              { t: '貼標籤', m: 8, skill: { work: 1, craft: 1 }, msg: ['每條線的兩頭都貼上同一個編號。'] }
            ] },
          { id: 'dl_trash', n: '碎紙回收桶', k: 'trash', x: 486, code: 'TW-117', c: '#6A7A90', desc: '機密文件的終點站。',
            acts: [
              { t: '碎掉過期文件', m: 5, skill: { work: 1 }, fx: { mood: 2 }, msg: ['嘎嘎嘎——變成一條一條的紙麵條。'] },
              { t: '倒碎紙', m: 3, fx: { hygiene: -1, mood: 1 }, msg: ['碎紙輕飄飄的，整袋一點重量都沒有。'] }
            ] },
          { id: 'dl_white', n: '系統架構白板', k: 'whiteboard', x: 250, y: 40, code: 'TW-118', desc: '箭頭連來連去，角落寫著「請勿擦！！」。',
            acts: [
              { t: '讀系統架構圖', m: 10, skill: { code: 1, read: 1 }, msg: ['原來報表系統背後連著五個資料庫。'] },
              { t: '在空白處畫流程圖', m: 15, skill: { code: 1, art: 1 }, msg: ['你把今天學到的流程畫成一張圖，阿寬看了說「可以」。'] }
            ] },
          { id: 'dl_aircon', n: '機房冷氣', k: 'aircon', x: 110, y: 18, code: 'TW-119', desc: '全年無休，比誰都認真上班。',
            states: ['24 度', '18 度'],
            acts: [
              { t: '調整溫度', m: 1, set: 'toggle', msg: ['調到 18 度，機器開心，人發抖。', '調回 24 度。'] },
              { t: '清洗濾網', m: 10, skill: { work: 1 }, fx: { hygiene: -2 }, msg: ['濾網上的灰可以織一條圍巾了。'] }
            ] }
        ]
      },
      {
        id: 'exec', n: '頂層董事樓層', w: 720, sign: 'EXECUTIVE',
        desc: '電梯門打開是厚厚的地毯，腳步聲全被吸走，走廊盡頭的會議室亮著燈。',
        need: { flag: 'ce_hired', hint: '通過人資櫃檯的面試、成為員工之後，電梯才會停這一層' },
        theme: { wall: '#2B2622', wall2: '#4A3E32', floor: 'carpet', fc: '#3E2E2A', trim: '#E6C36A', light: 'warm', deco: 'wood' },
        npc: [
          { n: '許秘書・董事會秘書', x: 110, hours: [9, 18], lines: ['簡報請控制在十五分鐘內。', '總監喜歡先聽結論。', '茶點在桌上，別客氣。'] },
          { n: '蘇總監・策略長', x: 460, hours: [10, 18], lines: ['數字會說話，但你要幫它翻譯。', '好的提案只講一件事，而且講清楚。', '新人敢上來簡報，我就先給五十分。'] }
        ],
        objs: [
          { id: 'ex_elevator', n: '高層專用電梯', k: 'elevator', x: 60, code: 'TW-121', c: '#B8A070', desc: '按鈕是黃銅的，摸起來涼涼的。',
            acts: [
              { t: '刷證上頂樓停機坪吹風', m: 15, need: { item: { 'ce.staff_card': 1 } }, fx: { mood: 8, energy: 4 }, msg: ['風很大，整個中心區在腳下轉了一圈。'] },
              { t: '幫訪客按樓層', m: 3, fx: { mood: 2 }, skill: { work: 1 }, msg: ['訪客說謝謝，還誇這棟樓的人都很親切。'] }
            ] },
          { id: 'ex_podium', n: '董事會簡報講台', k: 'podium', x: 140, code: 'TW-122', c: '#6A4A2A', c2: '#E6C36A', desc: '台面上有一支雷射筆和一杯已經放涼的水。',
            acts: [
              { t: '向董事簡報提案', m: 45, need: { item: { 'ce.proposal': 1 } }, take: { 'ce.proposal': 1 }, earn: 800, daily: 1, skill: { biz: 3 }, fx: { energy: -8 }, flag: { ce_proposal_ok: 1 }, ex: 'serious',
                game: { id: 'simon', pads: ['市場', '成本', '時程', '風險'], rounds: 5, pass: 50 },
                msg: ['你照著順序把四個重點講完，總監第一個鼓掌。', '董事問的問題你都接住了，提案通過，還發了提案獎金。'] },
              { t: '練習開場白', m: 15, skill: { act: 1, biz: 1 }, msg: ['「各位好，今天我只想講一件事。」嗯，有氣勢。'] }
            ] },
          { id: 'ex_table', n: '橢圓會議長桌', k: 'table', x: 200, w: 130, code: 'TW-123', c: '#4A2E1E', desc: '整塊胡桃木，光是桌面就擦得能當鏡子。',
            acts: [
              { t: '旁聽策略會議', m: 45, skill: { biz: 2 }, fx: { energy: -4 }, msg: ['你聽懂了七成，筆記寫了三頁。'] },
              { t: '幫忙準備茶點', m: 10, skill: { work: 1 }, fx: { mood: 2 }, msg: ['餅乾擺成扇形，許秘書說很有巧思。'] }
            ] },
          { id: 'ex_safe', n: '合約保險櫃', k: 'safe', x: 350, code: 'TW-124', c: '#3A3A40', c2: '#E6C36A', desc: '裡面放著和合作夥伴簽的重要合約。',
            states: ['上鎖', '已開啟'],
            acts: [
              { t: '輸入總監給的密碼', m: 3, need: { state: 0, flag: 'ce_proposal_ok', hint: '提案通過之後，總監才會把密碼交給你' }, set: 1, msg: ['沉沉的一聲，櫃門開了。'] },
              { t: '核對合約條款', m: 20, need: { state: 1 }, skill: { biz: 2, read: 1 }, flag: { ce_contract_ok: 1 },
                game: { id: 'quiz', pick: 4, qs: [
                  ['簽合約之前最重要的一件事是？', ['先簽再說', '把內容完整讀過', '只看金額'], 1],
                  ['合約上寫「甲方」「乙方」，指的是？', ['兩種紙張', '簽約的雙方', '兩個樓層'], 1],
                  ['合約裡的「交付日期」是指？', ['約好要完成並交出成果的日子', '簽名的日子', '開會的日子'], 0],
                  ['發現合約金額的數字和國字大寫不一致，應該？', ['自己用筆改掉', '當作沒看到', '先提出來釐清再簽'], 2],
                  ['「保密條款」主要是約定？', ['不能把約定的資訊隨意告訴別人', '合約要鎖在保險櫃', '簽約時不能說話'], 0],
                  ['合約一式兩份的目的是？', ['比較好看', '怕印表機壞掉', '雙方各留一份當依據'], 2]
                ] }, msg: ['每一條都對過了，你在核對表上簽名。'] },
              { t: '把保險櫃鎖回去', m: 1, need: { state: 1 }, set: 0, msg: ['轉兩圈，拉一拉，確定鎖好了。'] }
            ] },
          { id: 'ex_desk', n: '總監辦公桌', k: 'desk', x: 410, w: 90, code: 'TW-125', c: '#4A2E1E', c2: '#FFD86B', desc: '桌上只有一台筆電、一盆苔球和一張全家福。',
            acts: [
              { t: '領專案獎金', m: 5, need: { flag: 'ce_contract_ok', noflag: 'ce_bonus_got', hint: '提案通過、合約也核對完，總監才會發獎金' }, earn: 1500, daily: 1, give: { 'ce.gold_pin': 1 }, flag: { ce_bonus_got: 1 }, fx: { mood: 15 }, ex: 'happy', msg: ['總監把一枚金色徽章別在你的識別證上：「這是你應得的。」'] },
              { t: '請教職涯問題', m: 20, skill: { biz: 2 }, fx: { mood: 4 }, msg: ['「不會的就問，問過的就記下來。」總監說她也是這樣過來的。'] }
            ] },
          { id: 'ex_sofa', n: '會客皮沙發', k: 'sofa', x: 516, code: 'TW-126', c: '#5A3A2A', desc: '坐下去會發出很有分量的聲音。',
            acts: [
              { t: '坐著等秘書通報', m: 10, fx: { energy: 5 }, msg: ['你在心裡把簡報又順了一遍。'] },
              { t: '讀年度報告', m: 20, skill: { biz: 1, read: 1 }, msg: ['原來公司去年種了三千棵樹。'] }
            ] },
          { id: 'ex_vase', n: '青瓷花瓶', k: 'vase', x: 626, code: 'TW-127', c: '#8AB8A8', desc: '每週一換一次花，這週是白色桔梗。',
            acts: [
              { t: '幫花換水', m: 5, skill: { garden: 1 }, fx: { mood: 3 }, msg: ['斜剪一刀，花又挺起來了。'] },
              { t: '欣賞插花', m: 2, fx: { mood: 2 }, msg: ['三枝高、兩枝低，很有呼吸感。'] }
            ] },
          { id: 'ex_painting', n: '城市天際線油畫', k: 'painting', x: 230, y: 44, code: 'TW-128', c: '#2A3A6A', desc: '畫的是商業塔落成那一年的夜景。',
            acts: [
              { t: '欣賞油畫', m: 5, fx: { mood: 4 }, skill: { art: 1 }, msg: ['那時候還沒有觀景塔，天空空了一塊。'] },
              { t: '把畫框扶正', m: 2, fx: { mood: 1 }, skill: { work: 1 }, msg: ['歪了兩度，強迫症得到滿足。'] }
            ] },
          { id: 'ex_window', n: '全景落地窗', k: 'window', x: 420, y: 30, w: 140, h: 90, code: 'TW-129', c: '#8FC8FF', desc: '比 38 樓又高了一截，雲更近了。',
            acts: [
              { t: '俯瞰全城', m: 10, fx: { mood: 8 }, msg: ['車站的屋頂、百貨的招牌、郵局的綠牆，都找到了。'] },
              { t: '拍黃昏的天際線', m: 5, need: { hour: [16, 20] }, skill: { photo: 1 }, fx: { mood: 5 }, msg: ['玻璃帷幕把夕陽切成一格一格的金色。'] }
            ] }
        ]
      }
    ]
  }
});

/* ===== 二、中央銀行・星環證券交易所・虹光百貨（銀行與交易所的內容全是虛構的遊戲玩法） ===== */
(window.NEON_PACKS = window.NEON_PACKS || []).push({
  did: 'center',
  items: {
    'ce.safe_key': { n: '保管箱鑰匙' },
    'ce.piggy': { n: '小金豬存錢筒' },
    'ce.research_note': { n: '週報研究筆記' },
    'ce.invest_cert': { n: '模擬投資結業證書' },
    'ce.beef_noodle': { n: '紅燒牛肉麵', eat: { hunger: 34, mood: 8 } },
    'ce.juice': { n: '現打綜合果汁', eat: { mood: 8, energy: 6 } },
    'ce.teppan': { n: '黑胡椒鐵板麵', eat: { hunger: 26, mood: 6 } },
    'ce.gift_box': { n: '禮盒包材組' },
    'ce.gift_set': { n: '手作香氛禮盒' },
    'ce.clay_cup': { n: '手拉坏小杯' },
    'ce.lavender': { n: '薰衣草花束' }
  },
  rooms: {
    bank: [
      {
        id: 'wealth', n: '理財貴賓室', w: 640, sign: 'PREMIER',
        desc: '大廳旁一扇霧面玻璃門，裡面鋪著酒紅色地毯，茶几上的迎賓茶還冒著熱氣。',
        theme: { wall: '#F3EBDD', wall2: '#D9C7A6', floor: 'carpet', fc: '#7A3B3B', trim: '#B8923A', light: 'warm', deco: 'panel' },
        npc: [{ n: '溫襄理・理財顧問', x: 250, hours: [9, 16], lines: ['存錢像種樹，早一點開始就好。', '聽不懂的商品，再漂亮也先放著。', '接到要你匯款的陌生電話，先掛掉再查證。'] }],
        objs: [
          { id: 'wl_sofa', n: '貴賓沙發', k: 'sofa', x: 60, code: 'BK-101', c: '#8A2E3A', desc: '扶手上放著今天的財經雜誌。',
            acts: [
              { t: '喝迎賓茶', m: 10, fx: { mood: 5, energy: 3 }, msg: ['是桂花烏龍，杯墊上印著銀行的徽章。'] },
              { t: '翻財經雜誌', m: 15, skill: { biz: 1, read: 1 }, msg: ['專題是「第一桶金，從記帳開始」。'] }
            ] },
          { id: 'wl_desk', n: '理財顧問桌', k: 'desk', x: 170, w: 90, code: 'BK-102', c: '#8A6A2A', c2: '#FFE8A0', desc: '桌上有一台計算機和三個不同顏色的信封。',
            acts: [
              { t: '做存錢計畫', m: 30, need: { item: { 'ce.bankbook': 1 } }, skill: { biz: 2 }, flag: { ce_save_plan: 1 },
                game: { id: 'craft', name: '三個信封存錢法', order: false, steps: [['生活費信封', ['五成', '六成', '七成']], ['存起來信封', ['一成', '兩成', '三成']], ['夢想基金信封', ['一成', '兩成']]] },
                msg: ['襄理幫你把比例寫在存摺封底：「照這個分，月底就不會慌。」'] },
              { t: '防詐騙小測驗', m: 15, skill: { biz: 1, read: 1 },
                game: { id: 'quiz', pick: 4, qs: [
                  ['接到自稱銀行的電話要你提供密碼，應該？', ['掛掉，自己打官方電話查證', '馬上告訴他', '傳簡訊給他'], 0],
                  ['陌生訊息說「點連結領獎金」，比較安全的做法是？', ['趕快點', '不要點', '轉傳給朋友一起點'], 1],
                  ['提款卡密碼最不適合用什麼？', ['只有自己知道的組合', '不容易被猜到的數字', '自己的生日'], 2],
                  ['有人說「幫你保管存摺和提款卡就給你錢」，應該？', ['拒絕，帳戶不能借人', '交給他', '先收錢再說'], 0],
                  ['在 ATM 輸入密碼時應該？', ['用手遮住鍵盤', '唸出聲音', '請後面的人幫忙按'], 0],
                  ['「保證獲利、穩賺不賠」的投資邀請，通常是？', ['需要提高警覺的話術', '難得的好機會', '銀行的正式公告'], 0]
                ] }, msg: ['全對！襄理送你一張「識詐小尖兵」貼紙。', '錯的那題，襄理又解釋了一遍。'] }
            ] },
          { id: 'wl_counter', n: '新人櫃員訓練台', k: 'counter', x: 276, code: 'BK-103', c: '#C9B99A', c2: '#8A6A2A', desc: '練習用的鈔票上印著大大的「樣張」。',
            acts: [
              { t: '櫃員找零實習', m: 60, need: { flag: 'ce_bank_acct', hint: '先在大廳臨櫃服務台開立帳戶，才能報名實習' }, earn: 300, daily: 1, skill: { biz: 2, work: 1 }, fx: { energy: -6 }, ex: 'serious',
                game: { id: 'cashier', customers: 3, goods: [['匯款手續費', 30], ['存摺換發', 100], ['保管箱月租', 200], ['支票本', 150], ['紀念幣套組', 520]] },
                msg: ['三位客人、零錯誤，實習津貼入帳。'] },
              { t: '練習點鈔', m: 15, skill: { work: 1 }, msg: ['唰唰唰，剛好一百張。'] }
            ] },
          { id: 'wl_coffee', n: '貴賓咖啡機', k: 'coffee', x: 380, code: 'BK-104', c: '#5A3A2A', desc: '豆子是行員自己挑的，據說比利率還穩定。',
            acts: [
              { t: '沖一杯存戶咖啡', m: 5, need: { flag: 'ce_bank_acct', hint: '開戶的客人才有招待咖啡' }, give: { 'ce.coffee': 1 }, daily: 1, msg: ['紙杯上印著：「今天也存一點點。」'] },
              { t: '幫忙補咖啡豆', m: 5, skill: { work: 1 }, msg: ['豆槽補滿，香味衝上來。'] }
            ] },
          { id: 'wl_vase', n: '大廳銀柳花瓶', k: 'vase', x: 444, code: 'BK-105', c: '#D8B040', desc: '行員說銀柳的諧音很吉利。',
            acts: [
              { t: '欣賞銀柳', m: 2, fx: { mood: 2 }, msg: ['一顆顆毛茸茸的花苞。'] },
              { t: '幫花瓶換水', m: 5, skill: { garden: 1 }, msg: ['水換新的，花瓶也擦了一圈。'] }
            ] },
          { id: 'wl_gift', n: '存戶禮品櫃', k: 'cabinet', x: 480, code: 'BK-106', c: '#8A6A2A', c2: '#FFD86B', desc: '櫃子裡排著一隻隻圓滾滾的小金豬。',
            acts: [
              { t: '領安心存戶小禮', m: 5, need: { flag: 'ce_safe_stored', noflag: 'ce_safe_gift', hint: '在保管箱金庫存放過東西的存戶才能領' }, give: { 'ce.piggy': 1 }, flag: { ce_safe_gift: 1 }, daily: 1, fx: { mood: 8 }, ex: 'happy', msg: ['襄理把小金豬放到你手上：「把零錢餵給牠，牠會慢慢變重。」'] },
              { t: '看禮品型錄', m: 5, fx: { mood: 2 }, skill: { biz: 1 }, msg: ['集滿十二個月不中斷存款，可以換一把雨傘。'] },
              { t: '餵小金豬五十元', m: 3, need: { item: { 'ce.piggy': 1 } }, cost: 50, fx: { mood: 5 }, skill: { biz: 1 }, msg: ['噹啷一聲，小金豬又重了一點點。', '襄理說：「每天餵一點，年底牠會嚇你一跳。」'] }
            ] },
          { id: 'wl_screen', n: '虛構匯率看板', k: 'screen', x: 150, y: 28, txt: 'FX RATE', code: 'BK-107', c: '#FFD86B', desc: '新霓幣對「海堤貝殼」「星港點數」的匯率，全是城市裡編的。',
            acts: [
              { t: '看今日匯率', m: 5, skill: { biz: 1 }, msg: ['一新霓幣可以換三點二顆海堤貝殼，聽起來很划算。'] },
              { t: '抄今日匯率', m: 10, skill: { biz: 1 }, msg: ['每一組幣別你都記住了。'] }
            ] },
          { id: 'wl_paint', n: '第一任行長畫像', k: 'painting', x: 330, y: 44, code: 'BK-108', c: '#6A4A2A', desc: '畫裡的老先生手上拿著一本存摺，笑得很慈祥。',
            acts: [
              { t: '讀畫像說明', m: 3, skill: { read: 1 }, msg: ['「一塊錢也是錢。」是他最常說的一句話。'] },
              { t: '臨摹畫像', m: 20, skill: { art: 2 }, msg: ['你把他的鬍子畫得特別像。'] }
            ] }
        ]
      },
      {
        id: 'safebox', n: '保管箱金庫', w: 640, sign: 'VAULT B1',
        desc: '走下一段窄樓梯，鐵柵門後面是整面牆的保管箱，空氣涼涼的，連腳步聲都有回音。',
        need: { flag: 'ce_bank_acct', hint: '先在大廳臨櫃服務台開立帳戶，行員才會帶你進保管箱金庫' },
        theme: { wall: '#3A3F4A', wall2: '#2A2E38', floor: 'metal', fc: '#5A6070', trim: '#D8B040', light: 'dim', deco: 'panel' },
        npc: [{ n: '鐵叔・金庫管理員', x: 300, hours: [9, 16], lines: ['進出都要簽名，這是規矩。', '鑰匙只有一把，丟了很麻煩，收好。', '我在這裡二十年，沒看過一隻蚊子進得來。'] }],
        objs: [
          { id: 'sb_gate', n: '金庫鐵柵門', k: 'gate', x: 60, code: 'BK-111', c: '#6A7080', c2: '#D8B040', desc: '門邊的小桌上放著進出登記簿。',
            acts: [
              { t: '簽名登記進庫', m: 3, skill: { work: 1 }, fx: { mood: 1 }, msg: ['你工工整整寫下名字和時間。'] },
              { t: '申請保管箱', m: 15, need: { item: { 'ce.bankbook': 1 }, noflag: 'ce_safebox' }, cost: 200, give: { 'ce.safe_key': 1 }, flag: { ce_safebox: 1 }, skill: { biz: 1 }, msg: ['鐵叔核對存摺後交給你一把小鑰匙：「三一二號箱，從今天起是你的。」'] }
            ] },
          { id: 'sb_boxes', n: '保管箱牆', k: 'locker', x: 134, w: 80, code: 'BK-112', c: '#8A8A90', c2: '#D8B040', desc: '幾百個小鐵門，三一二號在第三排。',
            states: ['上鎖', '打開'],
            acts: [
              { t: '用鑰匙打開三一二號箱', m: 2, need: { state: 0, item: { 'ce.safe_key': 1 } }, set: 1, msg: ['鑰匙轉了半圈，小鐵門彈開。'] },
              { t: '放進寫給未來的紙條', m: 10, need: { state: 1 }, flag: { ce_safe_stored: 1 }, fx: { mood: 8 }, msg: ['你寫下現在的存款數字和一個小小的目標，摺好放進去。'] },
              { t: '把謝卡收進保管箱', m: 5, need: { state: 1, item: { 'ce.thanks_card': 1 } }, take: { 'ce.thanks_card': 1 }, flag: { ce_card_kept: 1 }, fx: { mood: 10 }, msg: ['失主寄來的謝卡，值得放在最安全的地方。'] },
              { t: '鎖上保管箱', m: 1, need: { state: 1 }, set: 0, msg: ['推回去、轉鑰匙，再拉一下確認。'] }
            ] },
          { id: 'sb_safe', n: '展示用老保險箱', k: 'safe', x: 228, code: 'BK-113', c: '#4A4A50', c2: '#C8A050', desc: '門被拆下來一半，可以看到裡面的齒輪。',
            acts: [
              { t: '把齒輪拼回去', m: 10, fx: { mood: 5 }, skill: { craft: 1 }, game: { id: 'puzzle', title: '保險箱齒輪' }, msg: ['最後一片歸位，齒輪喀啦喀啦地轉了起來。'] },
              { t: '讀構造說明', m: 5, skill: { read: 1 }, msg: ['原來轉盤每轉對一個數字，裡面就有一片缺口對齊。'] }
            ] },
          { id: 'sb_table', n: '檢視桌', k: 'table', x: 284, code: 'BK-114', c: '#5A6070', desc: '鋪著絨布，旁邊有放大鏡和白手套。',
            acts: [
              { t: '清點自己的收藏', m: 10, need: { flag: 'ce_safebox', hint: '要先申請一個保管箱' }, fx: { mood: 4 }, skill: { biz: 1 }, msg: ['東西不多，但每一樣你都記得是怎麼來的。'] },
              { t: '鑑賞紀念幣', m: 15, skill: { read: 1 }, msg: ['用放大鏡一看，幣緣的小字清清楚楚。'] }
            ] },
          { id: 'sb_cart', n: '運鈔推車', k: 'cart', x: 370, code: 'BK-115', c: '#7A8090', desc: '上面的鐵箱貼著封條，輪子意外地安靜。',
            acts: [
              { t: '幫忙推到電梯口', m: 10, fx: { energy: -4 }, skill: { work: 1, sport: 1 }, msg: ['比想像中重很多，鐵叔在旁邊幫你扶著。'] },
              { t: '核對封條編號', m: 3, skill: { work: 1 }, msg: ['編號和清單上的一樣，打勾。'] }
            ] },
          { id: 'sb_coin', n: '硬幣分裝櫃', k: 'cabinet', x: 434, code: 'BK-116', c: '#6A7080', desc: '一格一格的抽屜，放著捲好的硬幣。',
            acts: [
              { t: '幫忙分裝硬幣', m: 30, earn: 200, daily: 1, skill: { work: 1 },
                game: { id: 'sort', bins: ['1 元', '10 元', '50 元'], n: 9, items: [['小小的銀色 1 元', 0], ['掉在地上的 1 元', 0], ['存錢筒倒出的 1 元', 0], ['販賣機找的 10 元', 1], ['亮晶晶的 10 元', 1], ['公車零錢 10 元', 1], ['金色的 50 元', 2], ['紅包袋裡的 50 元', 2], ['邊緣有齒紋的 50 元', 2]] },
                msg: ['一捲一捲包好，鐵叔數了數：「一枚不差。」'] },
              { t: '聽硬幣的聲音', m: 3, fx: { mood: 3 }, msg: ['嘩啦啦——有種莫名的滿足感。'] }
            ] },
          { id: 'sb_hydrant', n: '金庫消防栓', k: 'hydrant', x: 510, code: 'BK-117', desc: '金庫裡不能灑水，旁邊另外放著氣體滅火設備的說明。',
            acts: [
              { t: '檢查壓力表', m: 3, skill: { work: 1 }, msg: ['指針在綠色區域，正常。'] },
              { t: '讀消防守則', m: 5, skill: { read: 1 }, msg: ['「先確認人員安全，物品其次。」'] }
            ] },
          { id: 'sb_screen', n: '監控螢幕牆', k: 'screen', x: 270, y: 40, txt: 'CAM 01-08', code: 'BK-118', c: '#7CFFB2', desc: '八個畫面，每一個角落都看得到。',
            acts: [
              { t: '看監控畫面', m: 5, skill: { work: 1 }, msg: ['三號鏡頭裡，保全大叔正在跟金錢樹說話。'] },
              { t: '練習切換鏡頭', m: 10, skill: { work: 1, code: 1 }, msg: ['一號到八號輪過一圈，每個角落都看過了。'] }
            ] }
        ]
      }
    ],
    exchange: [
      {
        id: 'arena', n: '模擬交易競技廳', w: 720, sign: 'SIM ARENA',
        desc: '講座廳後面的小競技場，參賽者用虛擬帳戶比誰的判斷穩。牆上的標語寫著：「這裡輸的都是遊戲幣。」',
        theme: { wall: '#0B1420', wall2: '#16263A', floor: 'carpet', fc: '#1E3048', trim: '#FFB000', light: 'neon', deco: 'stripe' },
        npc: [{ n: '阿衡・模擬賽主持', x: 290, hours: [9, 15], lines: ['比賽用的都是虛擬帳戶，放心玩。', '有做功課的人，手比較不會抖。', '贏了別太得意，輸了記得檢討。'] }],
        objs: [
          { id: 'ar_podium', n: '競賽報到台', k: 'podium', x: 60, code: 'EX-101', c: '#16263A', c2: '#FFB000', desc: '報名表旁放著一疊比賽規則。',
            acts: [
              { t: '報名模擬投資賽', m: 5, need: { noflag: 'ce_sim_entry' }, cost: 50, flag: { ce_sim_entry: 1 }, msg: ['你拿到選手證，編號是 088 號。'] },
              { t: '聽規則說明', m: 10, skill: { biz: 1 }, msg: ['每人一筆虛擬資金，只比「判斷」，不比誰膽子大。'] }
            ] },
          { id: 'ar_desk', n: '參賽終端', k: 'desk', x: 114, w: 90, code: 'EX-102', c: '#16263A', c2: '#3AD08A', desc: '螢幕上跳著虛構公司的資料卡。',
            acts: [
              { t: '模擬投資競賽', m: 40, need: { flag: 'ce_sim_entry', item: { 'ce.research_note': 1 }, hint: '先在報到台報名；還要帶一份研究室寫的週報研究筆記' }, take: { 'ce.research_note': 1 }, earn: 350, daily: 1, skill: { biz: 3 }, fx: { energy: -5 }, flag: { ce_sim_champ: 1 }, ex: 'think',
                game: { id: 'sort', bins: ['值得研究', '先觀望', '避開'], n: 9, pass: 50, items: [['營收連續成長、財報清楚的公司', 0], ['產品你天天在用、也看得懂的公司', 0], ['負債低、現金充足的公司', 0], ['財報下週才公布的公司', 1], ['剛換經營團隊、方向未明的公司', 1], ['新聞正反兩面都有的公司', 1], ['群組瘋傳「保證翻倍」的明牌', 2], ['你完全看不懂的複雜商品', 2], ['要你先借錢才能加入的投資', 2], ['說不出錢怎麼賺來的公司', 2]] },
                msg: ['你的筆記派上用場，判斷全場最穩，拿到比賽獎金。', '阿衡宣布：「088 號，穩健獎！」'] },
              { t: '練習看資料卡', m: 15, skill: { biz: 1, read: 1 }, msg: ['你學會先看「這家公司靠什麼賺錢」。'] }
            ] },
          { id: 'ar_arcade', n: '行情反應機', k: 'arcade', x: 220, txt: 'BELL', code: 'EX-103', c: '#3AD08A', c2: '#FFB000', desc: '把開盤鐘聲做成節奏遊戲的機台。',
            acts: [
              { t: '玩開盤節奏', m: 10, cost: 10, skill: { biz: 1 }, fx: { mood: 5 }, game: { id: 'rhythm', title: '開盤鐘聲', bpm: 132, len: 20, lanes: 4 }, msg: ['手指跟上了跑馬燈的速度。'] },
              { t: '看排行榜', m: 2, fx: { mood: 1 }, msg: ['第一名的暱稱叫「不追高」。'] }
            ] },
          { id: 'ar_statue', n: '「星環之環」雕塑', k: 'statue', x: 286, code: 'EX-104', c: '#C8D0DC', desc: '一個立起來的金屬圓環，象徵市場有起有落、循環不息。',
            acts: [
              { t: '摸摸圓環求平常心', m: 1, fx: { mood: 2 }, msg: ['金屬涼涼的，心也跟著靜下來。'] },
              { t: '讀銘牌', m: 3, skill: { read: 1 }, msg: ['「慢慢來，比較快。」'] }
            ] },
          { id: 'ar_tv', n: '財經直播電視', k: 'tv', x: 346, code: 'EX-105', c: '#16263A', desc: '播的是城市自製的虛構財經台。',
            acts: [
              { t: '看虛構財經台', m: 15, skill: { biz: 1 }, msg: ['來賓說港口物流的新航線要三年才回本。'] },
              { t: '練習財經播報', m: 15, skill: { act: 1 }, msg: ['「以上是今天的市場摘要。」你唸得有模有樣。'] }
            ] },
          { id: 'ar_cooler', n: '選手飲水機', k: 'cooler', x: 440, code: 'EX-106', desc: '上面貼著：「下單前先喝水。」',
            acts: [
              { t: '喝水冷靜一下', m: 3, fx: { mood: 2, energy: 1 }, msg: ['一杯水的時間，衝動就過去了。'] },
              { t: '深呼吸三次', m: 3, fx: { mood: 3 }, msg: ['吸——吐——螢幕上的數字好像沒那麼刺眼了。'] }
            ] },
          { id: 'ar_sofa', n: '選手休息區', k: 'sofa', x: 480, code: 'EX-107', c: '#1E3048', desc: '賽後大家都在這裡交換心得。',
            acts: [
              { t: '休息一下', m: 15, fx: { energy: 7 }, msg: ['閉上眼，耳邊是鍵盤聲和小聲的討論。'] },
              { t: '賽後檢討', m: 15, need: { flag: 'ce_sim_champ', hint: '先參加過一場模擬投資競賽' }, skill: { biz: 1 }, fx: { mood: 3 }, msg: ['你把這次判斷錯的兩題抄下來，下次不會再錯。'] }
            ] },
          { id: 'ar_rank', n: '即時排名螢幕', k: 'screen', x: 120, y: 22, w: 160, h: 64, txt: 'RANKING', code: 'EX-108', c: '#FFB000', desc: '只顯示暱稱和「穩健分數」，不顯示金額。',
            acts: [
              { t: '看排名', m: 3, skill: { biz: 1 }, msg: ['前三名的共同點：都沒有碰看不懂的東西。'] },
              { t: '找自己的名字', m: 5, need: { flag: 'ce_sim_champ', hint: '參賽之後才會上榜' }, fx: { mood: 6 }, ex: 'smile', msg: ['088 號，在榜上！'] }
            ] },
          { id: 'ar_banner', n: '歷屆穩健獎直幅', k: 'banner', x: 430, y: 20, code: 'EX-109', c: '#FFB000', desc: '上面繡著歷屆得主的一句話。',
            acts: [
              { t: '讀得主感言', m: 5, skill: { read: 1 }, fx: { mood: 2 }, msg: ['第三屆得主寫：「我只是比別人多查了十分鐘。」'] },
              { t: '跟直幅合照', m: 2, skill: { photo: 1 }, msg: ['比了一個「穩」的手勢。'] }
            ] }
        ]
      },
      {
        id: 'research', n: '研究室', w: 640, sign: 'RESEARCH',
        desc: '木頭書架、綠色檯燈，和外面閃爍的行情牆完全是兩個世界。這裡只有翻紙和寫字的聲音。',
        need: { flag: 'ce_investor', hint: '先在講座廳聽過入門講座，才能申請研究室的座位' },
        theme: { wall: '#182230', wall2: '#243246', floor: 'wood', fc: '#4A3A2E', trim: '#3AD08A', light: 'warm', deco: 'wood' },
        npc: [{ n: '柯學姊・研究助理', x: 250, hours: [9, 15], lines: ['週報不是用來猜漲跌的，是用來了解公司的。', '筆記用自己的話寫，才是你的。', '年鑑很厚，但目錄很好用。'] }],
        objs: [
          { id: 'rs_bookcase', n: '產業年鑑書櫃', k: 'bookcase', x: 60, code: 'EX-111', c: '#4A3A2E', desc: '全是城市裡虛構產業的年鑑：港口、霓虹燈、全息影像。',
            acts: [
              { t: '查產業年鑑', m: 20, skill: { biz: 1, read: 1 }, msg: ['原來霓虹燈產業一半的訂單來自招牌維修。'] },
              { t: '借閱入門書', m: 30, skill: { read: 2 }, fx: { energy: -2 }, msg: ['書名叫《看懂一家公司只要三張表》。'] }
            ] },
          { id: 'rs_desk', n: '研究桌', k: 'desk', x: 144, w: 90, code: 'EX-112', c: '#5A4A3A', c2: '#3AD08A', desc: '綠色檯燈下攤著螢光筆和便條紙。',
            acts: [
              { t: '分析市場週報', m: 30, need: { item: { 'ce.report': 1 } }, take: { 'ce.report': 1 }, give: { 'ce.research_note': 1 }, skill: { biz: 2, read: 1 }, ex: 'think', game: { id: 'puzzle', title: '產業鏈圖', pass: 40 }, msg: ['你把上游、中游、下游拼成一張圖，寫成一頁研究筆記。'] },
              { t: '做筆記卡', m: 15, skill: { read: 1 }, msg: ['一張卡只寫一個觀念，今天寫了五張。'] }
            ] },
          { id: 'rs_copier', n: '研究室影印機', k: 'copier', x: 248, code: 'EX-113', desc: '一張一塊錢，投幣箱是一個餅乾鐵盒。',
            acts: [
              { t: '影印講義', m: 3, cost: 10, skill: { work: 1 }, msg: ['熱熱的紙從出口滑出來。'] },
              { t: '掃描筆記存檔', m: 5, skill: { code: 1 }, msg: ['筆記變成一個小小的檔案，不怕弄丟了。'] }
            ] },
          { id: 'rs_podium', n: '結業口試台', k: 'podium', x: 312, code: 'EX-114', c: '#243246', c2: '#3AD08A', desc: '方老師每週在這裡幫學員口試。',
            acts: [
              { t: '模擬投資結業口試', m: 30, need: { flag: 'ce_sim_champ', noflag: 'ce_invest_cert', hint: '先在競技廳完成一場模擬投資競賽，才能報名口試' }, give: { 'ce.invest_cert': 1 }, flag: { ce_invest_cert: 1 }, daily: 1, skill: { biz: 3 }, ex: 'serious',
                game: { id: 'quiz', pick: 5, pass: 60, qs: [
                  ['投資前第一步應該先做什麼？', ['了解自己能承受多少風險', '問朋友買什麼', '看今天哪個漲最多'], 0],
                  ['「不要把雞蛋放在同一個籃子裡」是在說？', ['籃子要買大的', '不要買雞蛋', '分散風險'], 2],
                  ['手續費和交易稅對長期報酬的影響是？', ['完全沒影響', '會慢慢吃掉報酬，要算進去', '會讓報酬變多'], 1],
                  ['看到一檔標的短時間暴漲，比較穩健的反應是？', ['賣掉所有其他東西去追', '借錢全部買進', '先了解原因，不急著追'], 2],
                  ['拿來投資的錢，最好是？', ['跟別人借來的錢', '下個月的房租', '短期內用不到的閒錢'], 2],
                  ['公司的「財務報表」主要告訴我們？', ['明天的股價', '老闆的星座', '公司的收入、支出和財務狀況'], 2],
                  ['模擬交易最大的意義是？', ['代替真正的學習', '證明自己一定會賺', '用不會受傷的方式練習判斷'], 2]
                ] }, msg: ['方老師在證書上簽名：「記得，這只是開始。」'] },
              { t: '對著空教室練口試', m: 15, skill: { act: 1, biz: 1 }, msg: ['把「為什麼」講清楚，比背答案重要。'] }
            ] },
          { id: 'rs_cabinet', n: '舊報告檔案櫃', k: 'cabinet', x: 366, code: 'EX-115', c: '#4A3A2E', desc: '十年份的週報，紙邊都黃了。',
            acts: [
              { t: '翻十年前的週報', m: 15, skill: { read: 1 }, msg: ['當年被看衰的一家公司，現在是城市最大的企業之一。'] },
              { t: '幫忙歸檔', m: 10, skill: { work: 1 }, msg: ['照年份和週數排回去。'] }
            ] },
          { id: 'rs_coffee', n: '手沖咖啡角', k: 'coffee', x: 440, code: 'EX-116', c: '#5A4A3A', desc: '研究員自己湊錢買的豆子，旁邊有投錢的小撲滿。',
            dirt: true,
            acts: [
              { t: '投錢沖一杯', m: 5, cost: 30, give: { 'ce.coffee': 1 }, msg: ['繞圈注水，悶蒸三十秒，香。'] },
              { t: '清洗濾杯和壺', m: 10, clean: true, skill: { work: 1 }, msg: ['咖啡渣倒進盆栽當肥料。'] }
            ] },
          { id: 'rs_plant', n: '窗邊虎尾蘭', k: 'plant', x: 504, code: 'EX-117', c: '#3E8A4F', desc: '號稱最難養死的植物，研究室的吉祥物。',
            acts: [
              { t: '澆一點水', m: 2, skill: { garden: 1 }, daily: 1, msg: ['一週一次就好，它不喜歡太多關心。'] },
              { t: '把盆栽轉向陽光', m: 2, fx: { mood: 1 }, msg: ['讓另一邊的葉子也曬曬太陽。'] }
            ] },
          { id: 'rs_white', n: '今日重點白板', k: 'whiteboard', x: 150, y: 36, code: 'EX-118', desc: '柯學姊每天早上會寫三個重點。',
            acts: [
              { t: '讀今日重點', m: 5, skill: { biz: 1 }, msg: ['第一點：「先看懂，再決定。」'] },
              { t: '畫心智圖', m: 15, skill: { biz: 1, art: 1 }, msg: ['你從「一杯咖啡」畫到農場、船運和咖啡館。'] }
            ] },
          { id: 'rs_cork', n: '讀書會留言板', k: 'cork', x: 380, y: 44, code: 'EX-119', desc: '這個月讀的是《耐心的複利》。',
            acts: [
              { t: '看讀書會公告', m: 3, skill: { read: 1 }, msg: ['週四中午，自備便當。'] },
              { t: '貼上研究心得', m: 5, need: { flag: 'ce_invest_cert', hint: '拿到結業證書的學員才能貼心得' }, fx: { mood: 5 }, skill: { read: 1 }, msg: ['你貼上一句話：「我學到的不是怎麼賺，是怎麼不慌。」'] }
            ] }
        ]
      }
    ],
    mall: [
      {
        id: 'foodcourt', n: 'B1 美食街', w: 860, sign: 'FOOD HALL',
        desc: '手扶梯往下一層，湯頭、鐵板和現打果汁的味道混在一起，托盤碰撞聲此起彼落。',
        theme: { wall: '#FFF3E0', wall2: '#F6D9B0', floor: 'tile', fc: '#F0E2CC', trim: '#E8743B', light: 'warm', deco: 'tile' },
        npc: [
          { n: '阿好姨・牛肉麵攤', x: 180, hours: [11, 21], lines: ['湯頭熬八個小時，不加味精。', '麵要趁熱吃，別只顧著拍照。', '端麵要兩手，眼睛看前面。'] },
          { n: '小毛・果汁吧店員', x: 340, hours: [11, 22], lines: ['今天芒果很甜，不用加糖。', '客人講的甜度冰塊要複誦一次。', '打果汁最重要的是蓋子要蓋緊，別問我怎麼知道的。'] }
        ],
        objs: [
          { id: 'fc_noodle', n: '紅燒牛肉麵攤', k: 'stall', x: 60, code: 'ML-101', c: '#C8102E', c2: '#FFE8C0', desc: '攤頭掛著「每日限量八十碗」。',
            acts: [
              { t: '點一碗紅燒牛肉麵', m: 10, cost: 160, give: { 'ce.beef_noodle': 1 }, msg: ['牛肉燉到筷子一夾就散，酸菜自己加。'] },
              { t: '幫忙端麵打工', m: 90, need: { st: { energy: 20 } }, earn: 420, daily: 1, skill: { work: 2 }, fx: { energy: -10 }, game: { id: 'simon', pads: ['一號桌', '二號桌', '三號桌', '外帶'], rounds: 5 }, msg: ['一碗都沒送錯，阿好姨多給你一顆滷蛋的錢。'] }
            ] },
          { id: 'fc_pot', n: '大骨湯鍋', k: 'pot', x: 184, code: 'ML-102', c: '#B8B8C0', desc: '比水桶還大的鍋，湯面冒著小泡泡。',
            acts: [
              { t: '幫忙撈浮沫', m: 15, skill: { cook: 1 }, msg: ['湯變得清清亮亮的。'] },
              { t: '試喝一口湯', m: 2, fx: { mood: 3, hunger: 2 }, msg: ['先甜後香，最後有一點點辣。'] }
            ] },
          { id: 'fc_juice', n: '現打果汁吧', k: 'counter', x: 240, code: 'ML-103', c: '#FFB03A', c2: '#7AC84A', desc: '水果切好放在透明冰櫃裡，顏色像調色盤。',
            acts: [
              { t: '買綜合果汁', m: 5, cost: 80, give: { 'ce.juice': 1 }, msg: ['芒果、鳳梨加一點檸檬，酸甜剛好。'] },
              { t: '照客人的單打果汁', m: 20, skill: { cook: 1, work: 1 }, fx: { mood: 4 },
                game: { id: 'craft', name: '客人點的果汁', order: true, steps: [['水果', ['芒果', '草莓', '奇異果', '鳳梨']], ['基底', ['牛奶', '優格', '開水']], ['甜度', ['無糖', '半糖', '全糖']], ['冰塊', ['去冰', '少冰', '正常冰']]] },
                msg: ['客人喝了一口：「就是這個味道！」'] }
            ] },
          { id: 'fc_grill', n: '鐵板燒爐', k: 'grill', x: 346, code: 'ML-104', c: '#4A4A50', c2: '#FF6A3A', desc: '醬汁淋下去「滋——」的一聲，整條美食街都聽得到。',
            dirt: true,
            acts: [
              { t: '點黑胡椒鐵板麵', m: 10, cost: 120, give: { 'ce.teppan': 1 }, msg: ['上面蓋著一顆半熟荷包蛋。'] },
              { t: '幫忙刮鐵板', m: 10, clean: true, skill: { work: 1 }, fx: { hygiene: -2 }, msg: ['鏟子推過去，焦渣一次刮乾淨。'] }
            ] },
          { id: 'fc_table', n: '共用餐桌', k: 'table', x: 424, w: 90, code: 'ML-105', c: '#E8D0A8', desc: '桌上有號碼牌架和一罐辣椒醬。',
            acts: [
              { t: '坐下來吃牛肉麵', m: 20, need: { item: { 'ce.beef_noodle': 1 } }, take: { 'ce.beef_noodle': 1 }, fx: { hunger: 34, mood: 10 }, ex: 'x22a', msg: ['湯喝到見底，額頭冒了一點汗。'] },
              { t: '吃鐵板麵', m: 15, need: { item: { 'ce.teppan': 1 } }, take: { 'ce.teppan': 1 }, fx: { hunger: 26, mood: 8 }, ex: 'x22a', msg: ['把蛋黃戳破拌進麵裡，完美。'] },
              { t: '收拾托盤', m: 5, skill: { work: 1 }, fx: { mood: 2 }, msg: ['順手把隔壁桌忘記收的也一起端走。'] }
            ] },
          { id: 'fc_jukebox', n: '懷舊點唱機', k: 'jukebox', x: 532, code: 'ML-106', c: '#C83A6A', c2: '#FFD86B', desc: '裡面的歌都是城市電台的老節目主題曲。',
            acts: [
              { t: '投幣點歌', m: 5, cost: 10, fx: { mood: 6 }, msg: ['喇叭傳出輕快的口哨旋律，隔壁桌的阿伯跟著哼。'] },
              { t: '跟著打拍子', m: 10, skill: { music: 1 }, fx: { mood: 5 }, game: { id: 'rhythm', title: '美食街老歌', bpm: 110, len: 20, lanes: 3 }, msg: ['筷子敲碗邊，節奏全對。'] }
            ] },
          { id: 'fc_cashier', n: '美食街收銀台', k: 'register', x: 596, code: 'ML-107', c: '#E8743B', c2: '#FFFFFF', desc: '尖峰時間排隊會排到手扶梯口。',
            acts: [
              { t: '收銀代班', m: 60, need: { st: { energy: 15 } }, earn: 380, daily: 1, skill: { work: 1, biz: 1 }, fx: { energy: -8 },
                game: { id: 'cashier', customers: 3, goods: [['紅燒牛肉麵', 160], ['鐵板麵', 120], ['綜合果汁', 80], ['滷蛋', 15], ['燙青菜', 40], ['白飯', 20]] },
                msg: ['午餐尖峰撐過去了，一塊錢都沒短少。'] },
              { t: '看集點活動', m: 3, skill: { biz: 1 }, msg: ['集滿十點換一碗麵，你已經有三點了。'] }
            ] },
          { id: 'fc_bins', n: '餐盤回收台', k: 'bins', x: 684, code: 'ML-108', c: '#8A9A6A', desc: '筷子、湯匙、碗、廚餘分開放。',
            acts: [
              { t: '幫忙分類餐具', m: 10, skill: { work: 1 },
                msg: ['回收台整整齊齊，清潔阿姨比了個讚。'] },
              { t: '擦桌子', m: 10, fx: { mood: 3 }, skill: { work: 1 }, msg: ['一排桌子擦下來，抹布換了兩條。'] }
            ] },
          { id: 'fc_menu', n: '今日特餐板', k: 'menu', x: 440, y: 40, txt: 'TODAY', code: 'ML-109', desc: '粉筆寫的，每天早上重寫一次。',
            acts: [
              { t: '看今日特餐', m: 2, fx: { mood: 2 }, msg: ['今天是「牛肉麵加一顆滷蛋不加價」。'] },
              { t: '比一比各攤價錢', m: 5, skill: { biz: 1 }, msg: ['果汁配鐵板麵剛好兩百，划算。'] }
            ] }
        ]
      },
      {
        id: 'stockroom', n: '員工後場倉庫', w: 680, sign: 'BACK STOCK',
        desc: '光鮮亮麗的賣場後面，是一條堆滿紙箱和衣桿的灰色走道，縫紉機噠噠噠地響。',
        theme: { wall: '#E4E0DA', wall2: '#C4BEB4', floor: 'concrete', fc: '#A8A49C', trim: '#C87AA0', light: 'cool', deco: 'plain' },
        npc: [{ n: '阿琴姐・樓管', x: 310, hours: [11, 21], lines: ['賣場是舞台，後場是後台，兩邊都要顧好。', '包材一天可以領一組，拿去手作教室用。', '改衣服先量兩次，再剪一次。'] }],
        objs: [
          { id: 'sr_pallet', n: '新品到貨棧板', k: 'pallet', x: 60, code: 'ML-111', c: '#B8905A', desc: '下一季的新品，箱子上蓋著「禁止提前陳列」。',
            acts: [
              { t: '拆箱驗貨', m: 20, skill: { work: 1 }, msg: ['款式、尺寸、數量，全部對上。'] },
              { t: '領一組禮盒包材', m: 5, give: { 'ce.gift_box': 1 }, daily: 1, msg: ['一個硬盒、一張襯紙、一段緞帶。阿琴姐說拿去頂樓手作教室用。'] }
            ] },
          { id: 'sr_rack', n: '待上架衣桿', k: 'rack', x: 144, code: 'ML-112', c: '#C87AA0', desc: '衣服上還套著防塵袋。',
            acts: [
              { t: '掛燙衣服', m: 15, skill: { style: 1, work: 1 }, msg: ['皺褶在蒸氣裡一條一條消失。'] },
              { t: '夾上防盜扣', m: 10, skill: { work: 1 }, msg: ['喀、喀、喀，一排二十件。'] }
            ] },
          { id: 'sr_sewing', n: '修改室縫紉機', k: 'sewing', x: 228, code: 'ML-113', c: '#E8E0E8', c2: '#C87AA0', desc: '針板旁邊貼著各種褲長的記號。',
            acts: [
              { t: '代客修改褲長', m: 60, earn: 340, daily: 1, skill: { craft: 2 }, fx: { energy: -6 }, game: { id: 'timing', label: '車縫直線', verb: '踩', rounds: 4, zone: 0.13, speed: 1 }, msg: ['車線筆直，客人試穿後說剛剛好。'] },
              { t: '縫回脫落的鈕扣', m: 10, skill: { craft: 1 }, msg: ['繞四圈、打結，再拉一拉，很牢。'] }
            ] },
          { id: 'sr_mannequin', n: '備用人台', k: 'mannequin', x: 302, code: 'ML-114', c: '#E8DCCF', desc: '沒穿衣服，只戴了一頂不知道誰放的毛帽。',
            acts: [
              { t: '幫人台試搭下季新品', m: 15, skill: { style: 1 }, msg: ['風衣配寬褲，再加一條亮色圍巾。'] },
              { t: '擦拭人台', m: 5, skill: { work: 1 }, fx: { mood: 1 }, msg: ['擦到手臂的時候，它的手掉了下來。裝回去了。'] }
            ] },
          { id: 'sr_cart', n: '補貨推車', k: 'cart', x: 346, code: 'ML-115', c: '#B0B0B8', desc: '有一個輪子永遠往左偏。',
            acts: [
              { t: '推貨到樓面', m: 15, fx: { energy: -4 }, skill: { work: 1, sport: 1 }, msg: ['一路往右修正，總算推直了。'] },
              { t: '整理推車', m: 5, skill: { work: 1 }, msg: ['把上一班留下的空衣架都收走。'] }
            ] },
          { id: 'sr_locker', n: '員工置物櫃', k: 'locker', x: 410, code: 'ML-116', c: '#A88AA0', desc: '門內側貼著今天的儀容檢查表。',
            acts: [
              { t: '換上百貨制服', m: 5, fx: { mood: 2 }, skill: { style: 1 }, msg: ['領巾要打成小平結，阿琴姐會檢查。'] },
              { t: '坐下吃零食', m: 10, need: { item: { snack: 1 } }, take: { snack: 1 }, fx: { hunger: 8, mood: 5 }, ex: 'x22a', msg: ['後場的五分鐘休息，餅乾特別好吃。'] }
            ] },
          { id: 'sr_mirror', n: '員工儀容鏡', k: 'wmirror', x: 420, y: 40, code: 'ML-117', c: '#C87AA0', desc: '鏡框上貼著：「領巾、名牌、微笑，三樣都帶了嗎？」',
            acts: [
              { t: '上場前檢查儀容', m: 3, fx: { mood: 3 }, skill: { style: 1 }, msg: ['領巾拉正、名牌扶好，對鏡子練習了一個微笑。'] },
              { t: '把鏡子擦亮', m: 5, skill: { work: 1 }, msg: ['指紋都擦掉了，連後面的衣桿都照得清清楚楚。'] }
            ] },
          { id: 'sr_crate', n: '過季品箱', k: 'crate', x: 528, txt: 'SALE', code: 'ML-118', c: '#C8A070', desc: '等著貼上紅色特價標的衣服。',
            acts: [
              { t: '貼特價標', m: 15, skill: { biz: 1, work: 1 }, msg: ['七折、五折、三折，越貼越想自己買。'] },
              { t: '打包退倉', m: 10, skill: { work: 1 }, msg: ['封箱膠帶「唰」地拉過去。'] }
            ] },
          { id: 'sr_cork', n: '樓管交辦板', k: 'cork', x: 250, y: 40, code: 'ML-119', desc: '每張便條都有一個小方格等人打勾。',
            acts: [
              { t: '看交辦事項', m: 2, skill: { work: 1 }, msg: ['「二樓試衣間鏡子要擦」「人台的手又掉了」。'] },
              { t: '把做完的事打勾', m: 2, fx: { mood: 2 }, msg: ['打勾的那一筆，特別用力。'] }
            ] }
        ]
      },
      {
        id: 'atelier', n: '頂樓手作教室與空中花園', w: 760, sign: 'ATELIER',
        desc: '搭電梯到頂樓，玻璃屋裡擺著工作檯和拉坏機，推門出去是一小片種滿香草的空中花園。',
        theme: { wall: '#F6F1FA', wall2: '#E2D6EE', floor: 'wood', fc: '#C9A77C', trim: '#8A6FC0', light: 'warm', deco: 'stripe' },
        npc: [{ n: '朵朵老師・手作講師', x: 220, hours: [12, 21], lines: ['手作沒有失敗，只有「很有個性」。', '緞帶尾巴斜斜剪一刀才不會脫線。', '薰衣草開了記得來剪，可以拿去調香。'] }],
        objs: [
          { id: 'at_bench', n: '禮盒包裝工作檯', k: 'workbench', x: 60, code: 'ML-121', c: '#C9A77C', c2: '#8A6FC0', desc: '桌上有剪刀、雙面膠和一整捲一整捲的緞帶。',
            acts: [
              { t: '包裝香氛禮盒', m: 25, need: { item: { 'ce.perfume': 1, 'ce.gift_box': 1 } }, take: { 'ce.perfume': 1, 'ce.gift_box': 1 }, give: { 'ce.gift_set': 1 }, skill: { craft: 2 },
                game: { id: 'craft', name: '客人訂的香氛禮盒', order: true, pass: 50, steps: [['襯紙', ['米白', '霧粉', '墨綠']], ['緞帶', ['金色', '酒紅', '薄荷綠']], ['小卡', ['謝謝你', '生日快樂', '辛苦了']]] },
                msg: ['香氛小樣躺在襯紙裡，緞帶打得端端正正，可以拿去寄賣了。'] },
              { t: '練習打蝴蝶結', m: 10, skill: { craft: 1 }, msg: ['兩個圈一樣大，尾巴一樣長，第七次終於成功。'] }
            ] },
          { id: 'at_wheel', n: '陶藝拉坏機', k: 'wheel', x: 164, code: 'ML-122', c: '#8A7A6A', c2: '#C8A080', desc: '轉盤上有一團等著被捏的陶土。',
            dirt: true,
            acts: [
              { t: '拉一個小杯', m: 40, cost: 150, give: { 'ce.clay_cup': 1 }, skill: { craft: 2, art: 1 }, game: { id: 'timing', label: '拉坏定心', verb: '穩住', rounds: 4, zone: 0.12, speed: 1.1 }, msg: ['杯口有一點歪，但握起來剛好合你的手。'] },
              { t: '清理泥水', m: 10, clean: true, skill: { work: 1 }, fx: { hygiene: -2 }, msg: ['泥水倒進沉澱桶，轉盤擦得亮亮的。'] }
            ] },
          { id: 'at_easel', n: '水彩畫架', k: 'easel', x: 222, code: 'ML-123', c: '#A8825A', desc: '畫紙已經用紙膠帶貼好四個邊。',
            acts: [
              { t: '畫中庭的水晶吊燈', m: 30, skill: { art: 2 }, fx: { mood: 5 }, msg: ['留白的地方就是光，朵朵老師說這招叫「不畫之畫」。'] },
              { t: '調色練習', m: 15, skill: { art: 1 }, msg: ['紅加黃是橘，藍加黃是綠，你調出一整排漸層。'] }
            ] },
          { id: 'at_consign', n: '手作寄賣櫃', k: 'case', x: 276, code: 'ML-124', c: '#F0E8F8', c2: '#8A6FC0', desc: '學員的作品放在這裡賣，賣掉的錢歸作者。',
            acts: [
              { t: '寄賣香氛禮盒', m: 10, need: { item: { 'ce.gift_set': 1 } }, take: { 'ce.gift_set': 1 }, earn: 480, daily: 1, skill: { biz: 1 }, flag: { ce_mall_maker: 1 }, ex: 'happy', msg: ['才放上去十分鐘，就被一位趕著買生日禮物的客人帶走了。'] },
              { t: '逛其他人的作品', m: 10, fx: { mood: 4 }, skill: { art: 1 }, msg: ['有人用鈕扣做了一整幅城市夜景。'] }
            ] },
          { id: 'at_planter', n: '空中花園栽培箱', k: 'planter', x: 362, code: 'ML-125', c: '#8A6A4A', c2: '#B28CFF', desc: '木箱裡種薰衣草，要有耐心，一天只長一點點。',
            states: ['空箱', '發芽', '開花'],
            acts: [
              { t: '播薰衣草種子', m: 10, need: { state: 0 }, cost: 30, set: 1, daily: 1, skill: { garden: 1 }, msg: ['種子比芝麻還小，薄薄蓋一層土。'] },
              { t: '澆水除草', m: 5, need: { state: 1 }, set: 2, daily: 1, skill: { garden: 1 }, msg: ['小苗抖了抖，好像在說謝謝。'] },
              { t: '剪下一束薰衣草', m: 10, need: { state: 2 }, set: 0, daily: 1, give: { 'ce.lavender': 1 }, skill: { garden: 1 }, msg: ['紫色的花穗紮成一束，整隻手都是香的。'] }
            ] },
          { id: 'at_vanity', n: '調香台', k: 'vanity', x: 456, code: 'ML-126', c: '#E8D8F0', c2: '#8A6FC0', desc: '鏡子前排著幾十個小玻璃瓶和聞香紙。',
            acts: [
              { t: '用薰衣草調一瓶香氛', m: 20, need: { item: { 'ce.lavender': 1 } }, take: { 'ce.lavender': 1 }, give: { 'ce.perfume': 1 }, skill: { craft: 2 }, msg: ['你把它取名叫「頂樓的午後」。'] },
              { t: '聞香辨識練習', m: 10, skill: { style: 1 }, msg: ['柑橘、木質、花香，鼻子都記住了。'] }
            ] },
          { id: 'at_deck', n: '花園躺椅', k: 'deckchair', x: 540, code: 'ML-127', c: '#F0E0C0', desc: '旁邊的小桌剛好放得下一杯飲料。',
            acts: [
              { t: '曬曬太陽', m: 20, need: { hour: [11, 17] }, fx: { energy: 8, mood: 5 }, msg: ['暖暖的，差點睡著。'] },
              { t: '看頂樓夜景', m: 15, need: { hour: [18, 22] }, fx: { mood: 8 }, msg: ['百貨的招牌在腳下一閃一閃。'] },
              { t: '用自己拉的杯子喝花草茶', m: 10, need: { item: { 'ce.clay_cup': 1 } }, fx: { mood: 8, energy: 3 }, msg: ['杯口有點歪，但茶特別香——因為是自己做的杯子。'] }
            ] },
          { id: 'at_bird', n: '花園文鳥籠', k: 'birdcage', x: 614, code: 'ML-128', c: '#C8B890', desc: '兩隻白文鳥，一隻叫麻糬，一隻叫湯圓。',
            acts: [
              { t: '餵小米', m: 5, cost: 10, fx: { mood: 6 }, msg: ['麻糬搶得比較快，湯圓在旁邊生氣。'] },
              { t: '聽鳥叫', m: 5, fx: { mood: 3 }, msg: ['啾啾啾，像在討論今天的天氣。'] }
            ] },
          { id: 'at_bunting', n: '手作市集旗串', k: 'bunting', x: 440, y: 14, code: 'ML-129', c: '#B28CFF', c2: '#FFD86B', desc: '每一面小旗都是學員自己畫的。',
            acts: [
              { t: '幫忙掛上新旗', m: 5, skill: { craft: 1 }, msg: ['一面一面夾上去，教室更熱鬧了。'] },
              { t: '畫一面自己的旗', m: 15, need: { flag: 'ce_mall_maker', hint: '作品在寄賣櫃賣出去過的學員，才能掛上自己的旗' }, skill: { art: 1 }, fx: { mood: 5 }, msg: ['你畫了一個綁著緞帶的小盒子，簽上名字。'] }
            ] }
        ]
      }
    ]
  }
});

/* ===== 三、星鑽酒店・市政府・房地產中心・中央郵局 ===== */
(window.NEON_PACKS = window.NEON_PACKS || []).push({
  did: 'center',
  items: {
    'ce.fresh_linen': { n: '剛烘好的床單' },
    'ce.linen_set': { n: '摺好的床組' },
    'ce.staff_meal': { n: '酒店員工餐盒', eat: { hunger: 24, mood: 4 } },
    'ce.mocktail': { n: '無酒精氣泡特調', eat: { mood: 12, energy: 4 } },
    'ce.blueprint': { n: '廣場舊圖資' },
    'ce.floor_plan': { n: '樣品屋丈量圖' },
    'ce.layout_sheet': { n: '家具配置圖' },
    'ce.moodboard': { n: '居家風格情緒板' },
    'ce.mailbag': { n: '待分揀郵袋' },
    'ce.sorted_mail': { n: '分好區的郵件' },
    'ce.fdc': { n: '親手蓋戳的首日封' },
    'ce.rare_stamp': { n: '復刻版錯體郵票' }
  },
  rooms: {
    hotel: [
      {
        id: 'laundry', n: '洗衣房與布草間', w: 700, sign: 'HOUSEKEEP',
        desc: '大廳後面的員工通道盡頭，洗衣機轟隆隆地轉，空氣裡全是剛烘好的床單的味道。',
        theme: { wall: '#E9F1F4', wall2: '#C6D6DC', floor: 'tile', fc: '#D4DEE2', trim: '#E6C36A', light: 'cool', deco: 'tile' },
        npc: [{ n: '桂姨・房務領班', x: 250, hours: [6, 20], lines: ['床角要摺成信封的樣子，客人一看就知道用心。', '床單要趁熱摺，才不會皺。', '做過一輪房務的人，中午可以來領員工餐。'] }],
        objs: [
          { id: 'ld_washer', n: '工業洗衣機', k: 'washer', x: 60, w: 56, h: 68, code: 'HT-101', c: '#D0D8E0', c2: '#8FC8FF', desc: '一次可以洗二十條床單，圓窗裡的泡泡轉呀轉。',
            states: ['空的', '洗滌中', '洗好了'],
            acts: [
              { t: '放進換下來的床單', m: 5, need: { state: 0 }, set: 1, skill: { work: 1 }, msg: ['塞到七分滿，倒洗劑，關門，啟動。'] },
              { t: '等洗衣機轉完', m: 30, need: { state: 1 }, set: 2, fx: { mood: 1 }, msg: ['嗶嗶嗶——脫水結束。'] },
              { t: '取出烘乾', m: 10, need: { state: 2 }, set: 0, give: { 'ce.fresh_linen': 1 }, daily: 1, skill: { work: 1 }, msg: ['熱呼呼的床單抱在懷裡，像抱著一團雲。'] }
            ] },
          { id: 'ld_fold', n: '摺疊工作檯', k: 'workbench', x: 130, code: 'HT-102', c: '#C8D4DC', desc: '檯面寬到可以攤開一整條雙人床單。',
            acts: [
              { t: '摺出飯店級方角', m: 15, need: { item: { 'ce.fresh_linen': 1 } }, take: { 'ce.fresh_linen': 1 }, give: { 'ce.linen_set': 1 }, skill: { work: 1, craft: 1 }, game: { id: 'timing', label: '對齊摺線', verb: '摺', rounds: 4, zone: 0.14, speed: 1, pass: 50 }, msg: ['四個角對四個角，疊成一塊方方正正的豆腐。'] },
              { t: '摺毛巾天鵝', m: 15, skill: { craft: 1 }, fx: { mood: 4 }, msg: ['兩條毛巾捲一捲、彎一彎，一隻天鵝。'] }
            ] },
          { id: 'ld_cart', n: '房務推車', k: 'cart', x: 236, code: 'HT-103', c: '#C0C0C8', c2: '#E6C36A', desc: '牙刷、茶包、拖鞋，每一格都有固定位置。',
            acts: [
              { t: '補齊備品', m: 10, skill: { work: 1 }, msg: ['閉著眼睛也知道茶包在第二格了。'] },
              { t: '推車巡一圈走廊', m: 15, fx: { energy: -3 }, skill: { work: 1 }, msg: ['輪子在地毯上沒有聲音，你也跟著放輕腳步。'] }
            ] },
          { id: 'ld_bed', n: '鋪床訓練床', k: 'bed', x: 300, code: 'HT-104', c: '#FFFFFF', c2: '#E6C36A', desc: '新人都在這張床上練到桂姨點頭為止。',
            acts: [
              { t: '用新床組鋪床', m: 30, need: { item: { 'ce.linen_set': 1 } }, take: { 'ce.linen_set': 1 }, earn: 420, daily: 1, skill: { work: 2 }, fx: { energy: -6 }, flag: { ce_housekeep: 1 },
                game: { id: 'simon', pads: ['鋪床單', '套被套', '拍枕頭', '摺床角'], rounds: 5, pass: 50 },
                msg: ['桂姨丟了一枚硬幣在床上，硬幣彈了起來：「合格，領今天的房務津貼。」'] },
              { t: '檢查床角', m: 5, skill: { work: 1 }, msg: ['四十五度的信封角，一個都沒鬆。'] }
            ] },
          { id: 'ld_sewing', n: '布草縫補台', k: 'sewing', x: 424, code: 'HT-105', c: '#E0E4E8', desc: '脫線的毛巾和掉了扣子的浴袍都送來這裡。',
            acts: [
              { t: '縫補毛巾邊', m: 15, skill: { craft: 1 }, msg: ['車一圈，毛巾又可以再服務一年。'] },
              { t: '在浴袍上繡房號', m: 20, skill: { craft: 2, art: 1 }, msg: ['金色的「2108」，繡得端端正正。'] }
            ] },
          { id: 'ld_shelf', n: '布草層架', k: 'shelf', x: 498, code: 'HT-106', c: '#B8C4CC', c2: '#FFFFFF', desc: '一疊一疊雪白的毛巾，邊緣對得像刀切的。',
            acts: [
              { t: '清點毛巾數量', m: 10, skill: { work: 1 }, msg: ['大毛巾一百二，小方巾兩百，數字對了。'] },
              { t: '領員工餐盒', m: 3, need: { flag: 'ce_housekeep', hint: '跟著桂姨完成過一次鋪床，才有員工餐' }, give: { 'ce.staff_meal': 1 }, daily: 1, msg: ['今天是滷雞腿，廚房還多給了一顆滷蛋。'] }
            ] },
          { id: 'ld_barrel', n: '洗劑桶', k: 'barrel', x: 582, code: 'HT-107', c: '#5A9AC8', desc: '藍色的大桶，旁邊掛著量杯。',
            acts: [
              { t: '補充洗劑', m: 5, skill: { work: 1 }, msg: ['量杯三格，不多不少。'] },
              { t: '讀洗滌標示', m: 5, skill: { read: 1 }, msg: ['原來白色床單和彩色浴巾要分開洗。'] }
            ] },
          { id: 'ld_pipes', n: '蒸氣管線', k: 'pipes', x: 90, y: 12, code: 'HT-108', c: '#B0B8C0', desc: '熱水從這裡送到每一間客房。',
            acts: [
              { t: '檢查接頭有沒有漏氣', m: 5, skill: { craft: 1 }, msg: ['用手背靠近感覺一下，沒有熱氣跑出來。'] },
              { t: '擦掉管線上的水珠', m: 3, skill: { work: 1 }, msg: ['順便把閥門的標籤擦乾淨。'] }
            ] },
          { id: 'ld_white', n: '房務排班白板', k: 'whiteboard', x: 310, y: 40, code: 'HT-109', desc: '退房、續住、打掃中，用三種顏色的磁鐵標示。',
            acts: [
              { t: '看今日退房清單', m: 3, skill: { work: 1 }, msg: ['今天有十二間退房，2108 是其中之一。'] },
              { t: '登記完成房數', m: 3, need: { flag: 'ce_housekeep', hint: '先完成一次鋪床' }, fx: { mood: 3 }, msg: ['你把一顆綠色磁鐵移到「完成」那一欄。'] }
            ] }
        ]
      },
      {
        id: 'skypool', n: '頂樓無邊際泳池', w: 900, sign: 'SKY POOL',
        desc: '電梯到最頂層，池水的邊緣像直接接到天空。吧檯只賣無酒精特調，DJ 檯傳來輕輕的節拍。',
        theme: { floor: 'tile', fc: '#CFE6EA', trim: '#E6C36A', light: 'neon', outdoor: true },
        npc: [
          { n: '肯尼・吧檯手', x: 190, hours: [14, 26], lines: ['我們只做無酒精的，好喝又不頭暈。', '搖杯要搖到手心發冰。', '今天的特調叫「霓虹日落」。'] },
          { n: '小海・救生員', x: 640, hours: [8, 20], lines: ['下水前先暖身，吃飽要休息半小時。', '池邊不要奔跑喔。', '住客才能下水，其他人可以泡泡腳。'] }
        ],
        objs: [
          { id: 'sp_bar', n: '無酒精特調吧', k: 'counter', x: 60, w: 110, code: 'HT-111', c: '#2A2232', c2: '#E6C36A', desc: '架上排著各種顏色的糖漿和新鮮香草。',
            acts: [
              { t: '點一杯氣泡特調', m: 5, cost: 180, give: { 'ce.mocktail': 1 }, msg: ['上層橘、下層紫，杯緣夾著一片鳳梨。'] },
              { t: '學搖雪克杯', m: 20, skill: { cook: 1 }, fx: { mood: 5 }, msg: ['喀啦喀啦，節奏對了，冰塊的聲音很清脆。'] }
            ] },
          { id: 'sp_stool', n: '吧檯高腳椅', k: 'stool', x: 180, code: 'HT-112', c: '#E6C36A', desc: '腳剛好踩得到橫桿。',
            acts: [
              { t: '坐著看肯尼調飲', m: 10, fx: { mood: 4 }, msg: ['他把雪克杯拋到背後再接住，行雲流水。'] },
              { t: '慢慢喝特調', m: 15, need: { item: { 'ce.mocktail': 1 } }, take: { 'ce.mocktail': 1 }, fx: { mood: 14, energy: 4 }, ex: 'smile', msg: ['氣泡在舌頭上跳舞。'] }
            ] },
          { id: 'sp_dj', n: '池畔 DJ 檯', k: 'dj', x: 214, code: 'HT-113', c: '#2A2232', c2: '#FF6EC7', desc: '晚上七點之後才開機，音量只到「聊天聽得見」。',
            acts: [
              { t: '聽晚場音樂', m: 30, need: { hour: [19, 26] }, fx: { mood: 10 }, msg: ['節拍輕輕的，像水面的波紋。'] },
              { t: '上台放一段歌', m: 20, need: { skill: { music: 2 } }, skill: { music: 2 }, fx: { mood: 8 }, game: { id: 'rhythm', title: '池畔夜色', bpm: 124, len: 30, lanes: 4 }, msg: ['池邊的客人舉杯朝你晃了晃。'] }
            ] },
          { id: 'sp_deck', n: '池畔躺椅', k: 'deckchair', x: 310, code: 'HT-114', c: '#FFFFFF', c2: '#E6C36A', desc: '每張椅子上都捲著一條厚浴巾。',
            acts: [
              { t: '曬日光浴', m: 30, need: { hour: [9, 17] }, fx: { energy: 12, mood: 6 }, msg: ['翻面三次，像一條幸福的魚。'] },
              { t: '躺著看星星', m: 20, need: { hour: [20, 26] }, fx: { mood: 10 }, msg: ['城市太亮，只看得到幾顆，但夠了。'] }
            ] },
          { id: 'sp_umbrella', n: '白色遮陽傘', k: 'umbrella', x: 380, code: 'HT-115', c: '#FFFFFF', c2: '#E6C36A', desc: '傘下的溫度比外面低兩度。',
            acts: [
              { t: '在傘下小睡', m: 30, fx: { energy: 12 }, ex: 'sleepy', msg: ['風吹著傘緣的流蘇，沙沙沙。'] },
              { t: '幫忙收傘', m: 5, skill: { work: 1 }, msg: ['起風了，把傘收好綁緊。'] }
            ] },
          { id: 'sp_pool', n: '無邊際泳池', k: 'fountain', x: 464, w: 150, h: 40, code: 'HT-116', c: '#5AC8E8', c2: '#E8F4F8', desc: '池水邊緣沒有牆，遠遠看像水直接流進城市裡。',
            acts: [
              { t: '下水游幾趟', m: 30, need: { item: { 'ce.room_key': 1 } }, fx: { energy: -8, mood: 12, hygiene: 6 }, skill: { sport: 2 }, msg: ['游到池邊，下巴靠著水面看整座城市。'] },
              { t: '坐在池邊泡腳', m: 10, fx: { mood: 5, energy: 3 }, msg: ['水涼涼的，腳趾頭都放鬆了。'] },
              { t: '撈池底的玩具', m: 10, fx: { mood: 6 }, skill: { sport: 1 }, game: { id: 'claw', prizes: ['小黃鴨', '海豚浮板', '潛水環', '彩色貝殼'], tries: 3 }, msg: ['你把小朋友掉的玩具撈了上來。'] }
            ] },
          { id: 'sp_buoy', n: '救生浮標', k: 'buoy', x: 630, code: 'HT-117', c: '#FF5A3A', desc: '旁邊立著救生員的值勤牌。',
            acts: [
              { t: '學拋救生圈', m: 10, skill: { sport: 1 }, msg: ['救生圈剛好落在目標旁邊。'] },
              { t: '水上安全小測驗', m: 10, skill: { read: 1 },
                game: { id: 'quiz', pick: 4, qs: [
                  ['下水前應該先做什麼？', ['憋氣一分鐘', '吃大餐', '暖身'], 2],
                  ['看到有人溺水，自己不太會游泳，應該？', ['馬上跳下去', '大聲呼救並拋浮具給他', '假裝沒看到'], 1],
                  ['游泳時腳抽筋了，應該？', ['保持冷靜、仰漂並呼救', '用力亂踢', '潛到水底'], 0],
                  ['泳池邊為什麼不能奔跑？', ['地面濕滑容易跌倒', '會吵到魚', '會把水弄髒'], 0],
                  ['剛吃飽飯最好？', ['馬上跳水', '休息一下再下水', '邊吃邊游'], 1],
                  ['「救生圈」的正確用法是？', ['坐在上面', '掛在脖子上當裝飾', '拋給落水的人讓他抓住'], 2]
                ] }, msg: ['小海說你可以當一日小小救生員了。'] }
            ] },
          { id: 'sp_fence', n: '玻璃圍欄', k: 'fence', x: 680, code: 'HT-118', c: '#BFE8F0', desc: '透明的，站在旁邊像站在空中。',
            acts: [
              { t: '靠著圍欄看城市', m: 10, fx: { mood: 8 }, msg: ['觀景塔的燈和你差不多高。'] },
              { t: '拍無邊際照片', m: 5, skill: { photo: 1 }, fx: { mood: 4 }, msg: ['把池水和天際線拍成一條線。'] }
            ] },
          { id: 'sp_tread', n: '池畔景觀跑步機', k: 'treadmill', x: 786, code: 'HT-119', c: '#3A3A44', c2: '#E6C36A', desc: '面對整片天際線的跑步機，跑起來像在城市上空慢跑。',
            acts: [
              { t: '看著城市慢跑', m: 20, need: { st: { energy: 15 } }, fx: { energy: -8, mood: 6 }, skill: { sport: 2 }, msg: ['跑了三公里，觀景塔一直在正前方陪你。'] },
              { t: '快走暖身', m: 10, fx: { energy: -3 }, skill: { sport: 1 }, msg: ['心跳慢慢上來，身體暖了。'] }
            ] }
        ]
      }
    ],
    cityhall: [
      {
        id: 'planning', n: '都市規劃科', w: 700, sign: 'PLANNING',
        desc: '服務大廳後面的辦公室，長桌上攤著比人還大的地圖，牆上貼滿市民用便利貼寫的建議。',
        theme: { wall: '#F1F4EE', wall2: '#D2DCCB', floor: 'carpet', fc: '#6A8A7A', trim: '#2A6FDB', light: 'cool', deco: 'panel' },
        npc: [{ n: '郭科長・規劃科', x: 340, hours: [9, 17], lines: ['城市是大家一起畫出來的。', '提了建議就來公聽會說說看，三分鐘就好。', '舊圖資在地下檔案室，帶市民卡去換證。'] }],
        objs: [
          { id: 'pl_podium', n: '公聽會發言台', k: 'podium', x: 60, code: 'CH-101', c: '#2A6FDB', c2: '#FFFFFF', desc: '麥克風旁有一個三分鐘的沙漏。',
            acts: [
              { t: '上台說明你的建議', m: 30, need: { flag: 'ce_suggest', hint: '先在一樓綜合服務櫃檯提交一份城市建議' }, skill: { act: 1, biz: 1 }, flag: { ce_hearing: 1 }, ex: 'serious', game: { id: 'timing', label: '發言節奏', verb: '講重點', rounds: 3, zone: 0.16, speed: 0.9, pass: 50 }, msg: ['你在沙漏漏完前把話說完，台下有人點頭。科長說：「去檔案室調廣場的舊圖資，我們來畫畫看。」'] },
              { t: '旁聽公聽會', m: 30, skill: { read: 1 }, fx: { mood: 2 }, msg: ['一位阿公建議公車站加遮雨棚，全場鼓掌。'] }
            ] },
          { id: 'pl_table', n: '都市計畫圖桌', k: 'table', x: 114, w: 120, code: 'CH-102', c: '#8A9AB0', c2: '#FFFFFF', desc: '桌上壓著描圖紙、比例尺和一盒彩色圖釘。',
            acts: [
              { t: '畫廣場長椅配置圖', m: 30, need: { item: { 'ce.blueprint': 1 } }, take: { 'ce.blueprint': 1 }, skill: { art: 2 }, fx: { mood: 8 }, flag: { ce_bench_plan: 1 }, game: { id: 'puzzle', title: '廣場配置圖', pass: 40 }, msg: ['十二張長椅的位置都避開了管線，科長在圖上蓋了「採納」的章。去廣場後街市集看看吧。'] },
              { t: '研究公園提案', m: 15, skill: { read: 1 }, msg: ['明年的新公園會有一座給狗狗玩的沙坑。'] }
            ] },
          { id: 'pl_desk', n: '規劃師工作站', k: 'desk', x: 250, code: 'CH-103', c: '#CCD6E0', c2: '#7CFFB2', desc: '螢幕上是整座城市的立體模型，可以轉來轉去。',
            acts: [
              { t: '跑日照模擬', m: 20, skill: { code: 1, read: 1 }, msg: ['原來下午三點，商業塔的影子會蓋到半個廣場。'] },
              { t: '當製圖小幫手', m: 60, need: { item: { 'ce.citizen_card': 1 } }, earn: 320, daily: 1, skill: { work: 1, art: 1 }, fx: { energy: -6 },
                game: { id: 'sort', bins: ['住宅區', '商業區', '綠地'], n: 9, items: [['公寓大樓', 0], ['透天厝', 0], ['學生宿舍', 0], ['百貨公司', 1], ['辦公大樓', 1], ['便利商店', 1], ['河濱公園', 2], ['社區菜園', 2], ['行道樹綠帶', 2], ['兒童遊戲場', 2]] },
                msg: ['色塊都塗對了，科長發給你製圖津貼。'] }
            ] },
          { id: 'pl_copier', n: '大圖輸出機', k: 'copier', x: 346, code: 'CH-104', c: '#E0E4E8', desc: '可以印出一張桌子那麼大的圖。',
            acts: [
              { t: '輸出你的提案海報', m: 5, need: { flag: 'ce_bench_plan', hint: '先完成廣場長椅配置圖' }, cost: 20, skill: { art: 1 }, fx: { mood: 6 }, msg: ['海報慢慢吐出來，右下角印著「市民提案」和你的名字。'] },
              { t: '幫忙補紙', m: 3, skill: { work: 1 }, msg: ['一捲紙比你的手臂還長。'] }
            ] },
          { id: 'pl_cabinet', n: '圖資櫃', k: 'cabinet', x: 410, code: 'CH-105', c: '#8A9AB0', desc: '一筒一筒的捲圖，標籤寫著年份。',
            acts: [
              { t: '找歷年空拍圖', m: 10, skill: { read: 1 }, msg: ['二十年前，觀景塔那裡還是一片停車場。'] },
              { t: '整理圖筒', m: 10, skill: { work: 1 }, msg: ['照年份排好，最老的放最左邊。'] }
            ] },
          { id: 'pl_sofa', n: '市民討論沙發', k: 'sofa', x: 484, code: 'CH-106', c: '#4A7A9A', desc: '規劃科說，好點子常常是坐著聊出來的。',
            acts: [
              { t: '參加市民咖啡桌', m: 20, skill: { biz: 1 }, fx: { mood: 4 }, msg: ['大家討論到最後，結論是「先多種樹」。'] },
              { t: '坐著休息', m: 10, fx: { energy: 5 }, msg: ['看著牆上的便利貼發呆。'] }
            ] },
          { id: 'pl_map', n: '分區使用地圖', k: 'map', x: 130, y: 40, w: 100, h: 60, code: 'CH-107', desc: '黃色是住宅、紅色是商業、綠色是公園。',
            acts: [
              { t: '看分區地圖', m: 5, skill: { read: 1 }, msg: ['中心區幾乎全是紅色，綠色只有一點點。'] },
              { t: '找自己住的地方', m: 3, fx: { mood: 3 }, msg: ['找到了，旁邊就是一小塊綠色。'] }
            ] },
          { id: 'pl_white', n: '提案票選白板', k: 'whiteboard', x: 300, y: 40, code: 'CH-108', desc: '每人一張圓點貼紙，貼在最想實現的提案旁邊。',
            acts: [
              { t: '貼圓點投票', m: 3, fx: { mood: 3 }, msg: ['你把貼紙貼在「公車站遮雨棚」旁邊。'] },
              { t: '看票選結果', m: 3, need: { flag: 'ce_hearing', hint: '參加過公聽會發言之後，你的提案才會上榜' }, fx: { mood: 5 }, msg: ['「廣場增設長椅」旁邊貼了二十幾個圓點！'] }
            ] }
        ]
      },
      {
        id: 'archive', n: '地下檔案室', w: 640, sign: 'ARCHIVE B1',
        desc: '樓梯往下，空氣變得又乾又涼。一排排書架上，是這座城市從第一張地圖開始的所有紀錄。',
        need: { item: { 'ce.citizen_card': 1 }, hint: '帶著市民卡才能換證進檔案室（一樓的市民服務終端可以申辦）' },
        theme: { wall: '#3A3228', wall2: '#2A241C', floor: 'wood', fc: '#6A543C', trim: '#C8A050', light: 'dim', deco: 'wood' },
        npc: [{ n: '白伯・檔案管理員', x: 320, hours: [8, 17], lines: ['紙最怕潮濕，所以這裡一年四季都開除濕。', '翻老文件要戴手套，手上的油會傷紙。', '你要找的東西，通常在你以為的那一櫃的隔壁。'] }],
        objs: [
          { id: 'av_desk', n: '調閱登記桌', k: 'desk', x: 60, code: 'CH-111', c: '#6A543C', c2: '#FFE8A0', desc: '登記簿是手寫的，最早的一頁已經泛黃。',
            acts: [
              { t: '登記調閱', m: 5, skill: { read: 1 }, fx: { mood: 1 }, msg: ['你寫下名字、日期和「想看老地圖」。'] },
              { t: '申請廣場舊圖資', m: 10, need: { flag: 'ce_hearing', hint: '先到都市規劃科的公聽會說明你的建議，科長才會開調閱單' }, give: { 'ce.blueprint': 1 }, daily: 1, msg: ['白伯從最裡面抽出一筒圖：「廣場地下的管線都畫在上面，小心拿。」'] }
            ] },
          { id: 'av_shelf', n: '城市誌書櫃', k: 'bookcase', x: 154, code: 'CH-112', c: '#5A4630', desc: '每一區都有一本厚厚的地方誌。',
            acts: [
              { t: '查城市老地名', m: 20, skill: { read: 2 }, msg: ['舊巷區以前叫「燈籠街」，因為整條街都在做燈籠。'] },
              { t: '檔案與地圖小問答', m: 15, skill: { read: 2 },
                game: { id: 'quiz', pick: 4, qs: [
                  ['地圖比例尺 1:1000，圖上 1 公分代表實際多長？', ['10 公尺', '1 公尺', '1 公里'], 0],
                  ['等高線畫得越密，代表那裡的地形？', ['越平', '越陡', '有湖'], 1],
                  ['一般地圖的上方通常是哪個方向？', ['南', '北', '東'], 1],
                  ['保存紙本文件最怕的環境是？', ['安靜', '乾燥陰涼', '潮濕又悶熱'], 2],
                  ['翻閱珍貴古文件時戴手套，主要是為了？', ['怕手冷', '看起來比較專業', '避免手上的油脂和汗傷害紙張'], 2],
                  ['地圖上的「圖例」是用來？', ['裝飾邊框', '說明符號和顏色代表什麼', '標示價錢'], 1]
                ] }, msg: ['白伯難得笑了：「現在的年輕人還看得懂等高線，不錯。」'] }
            ] },
          { id: 'av_ladder', n: '書庫梯', k: 'ladder', x: 238, code: 'CH-113', c: '#8A6A40', desc: '木頭做的，踩上去會吱一聲。',
            acts: [
              { t: '爬上去拿頂層卷宗', m: 5, fx: { energy: -2 }, skill: { sport: 1 }, msg: ['頂層的灰塵厚到可以寫字。'] },
              { t: '撢書架的灰', m: 10, skill: { work: 1 }, fx: { hygiene: -3 }, msg: ['打了三個噴嚏，書架乾淨了。'] }
            ] },
          { id: 'av_cabinet', n: '地籍圖櫃', k: 'cabinet', x: 282, code: 'CH-114', c: '#6A543C', c2: '#C8A050', desc: '抽屜又寬又淺，一張圖平放一格。',
            acts: [
              { t: '翻老地圖', m: 15, skill: { read: 1, art: 1 }, msg: ['手繪的海岸線，連浪花都畫出來了。'] },
              { t: '修補破損圖紙', m: 25, skill: { craft: 2 }, msg: ['薄薄一層漿糊，裂縫幾乎看不出來了。'] }
            ] },
          { id: 'av_drawer', n: '微縮膠片抽屜', k: 'drawer', x: 356, code: 'CH-115', c: '#5A4630', desc: '一小卷膠片裡，裝著一整年的舊報紙。',
            acts: [
              { t: '配對膠片編號', m: 15, skill: { work: 1, read: 1 }, msg: ['每一卷都找到了它的盒子。'] },
              { t: '貼新標籤', m: 8, skill: { work: 1 }, msg: ['舊標籤的字都糊了，換上新的。'] }
            ] },
          { id: 'av_safe', n: '珍貴文獻保險櫃', k: 'safe', x: 420, code: 'CH-116', c: '#4A4A50', c2: '#C8A050', desc: '裡面放著建城時的第一份手稿。',
            states: ['上鎖', '開啟'],
            acts: [
              { t: '戴手套請白伯開櫃', m: 5, need: { state: 0 }, set: 1, skill: { work: 1 }, msg: ['白伯轉了三次鑰匙，櫃門慢慢打開。'] },
              { t: '閱讀建城手稿', m: 20, need: { state: 1 }, skill: { read: 2 }, fx: { mood: 5 }, msg: ['第一頁寫著：「願這座城的燈，永遠有人點。」'] },
              { t: '把手稿放回去鎖好', m: 2, need: { state: 1 }, set: 0, msg: ['輕輕放平，關門，上鎖。'] }
            ] },
          { id: 'av_table', n: '閱覽桌', k: 'table', x: 474, code: 'CH-117', c: '#6A543C', desc: '桌上有一盞綠罩檯燈和一塊壓紙的石頭。',
            acts: [
              { t: '抄寫筆記', m: 15, skill: { read: 1 }, msg: ['把老地名一個一個抄進筆記本。'] },
              { t: '靜靜讀一個小時', m: 60, skill: { read: 3 }, fx: { energy: -4, mood: 4 }, msg: ['抬起頭時，白伯已經幫你倒了一杯茶。'] }
            ] },
          { id: 'av_paint', n: '建城紀念照', k: 'painting', x: 180, y: 44, code: 'CH-118', c: '#8A7A60', desc: '黑白的，一群人站在還沒蓋好的車站前面。',
            acts: [
              { t: '看老照片', m: 3, skill: { read: 1 }, msg: ['照片裡每個人都穿得很正式，笑得很用力。'] },
              { t: '找照片裡的鷹架', m: 5, fx: { mood: 3 }, skill: { photo: 1 }, msg: ['鷹架後面那個小小的圓，就是現在的四面鐘。'] }
            ] },
          { id: 'av_vent', n: '除濕通風口', k: 'vent', x: 400, y: 20, code: 'CH-119', desc: '旁邊掛著一支濕度計，指針要停在綠色區域。',
            acts: [
              { t: '檢查濕度計', m: 2, skill: { read: 1 }, msg: ['百分之五十，剛剛好。'] },
              { t: '倒除濕機水箱', m: 5, skill: { work: 1 }, msg: ['滿滿一箱水，都是從空氣裡抓出來的。'] }
            ] }
        ]
      }
    ],
    estate: [
      {
        id: 'showflat', n: '實品樣品屋', w: 720, sign: 'SHOW FLAT',
        desc: '展示廳後面真的蓋了一間一比一的公寓，沙發可以坐、窗簾可以拉，連冰箱裡都放了假的水果。',
        theme: { wall: '#F7F2EA', wall2: '#E3D5C0', floor: 'wood', fc: '#C9A57A', trim: '#4A7A5A', light: 'warm', deco: 'plain' },
        npc: [{ n: '小岳・帶看專員', x: 150, hours: [10, 20], lines: ['歡迎隨便坐、隨便開，樣品屋就是給人試的。', '看房記得開窗聽聽外面的聲音。', '量尺寸的時候，門的寬度最容易被忘記。'] }],
        objs: [
          { id: 'sf_sofa', n: '客廳布沙發', k: 'sofa', x: 60, code: 'ES-101', c: '#B8A888', desc: '三人座，抱枕排成一個微笑的弧度。',
            acts: [
              { t: '試坐沙發', m: 5, fx: { mood: 3, energy: 2 }, msg: ['軟硬剛好，不會陷下去起不來。'] },
              { t: '想像住進來的樣子', m: 15, fx: { mood: 8 }, msg: ['週末早上，在這裡喝咖啡看書，應該不錯。'] }
            ] },
          { id: 'sf_tv', n: '客廳電視櫃', k: 'tv', x: 170, code: 'ES-102', c: '#6A5A4A', desc: '電視一直在輪播建案的介紹。',
            states: ['關著', '播放介紹'],
            acts: [
              { t: '按遙控器', m: 1, set: 'toggle', msg: ['畫面亮起，開始播放格局介紹。', '電視關掉了。'] },
              { t: '看格局介紹', m: 10, need: { state: 1 }, skill: { read: 1 }, msg: ['兩房一廳，廚房有一扇對外窗。'] }
            ] },
          { id: 'sf_drawer', n: '玄關收納櫃', k: 'drawer', x: 264, code: 'ES-103', c: '#A88A6A', desc: '上面放著鑰匙盤，抽屜裡有一把捲尺。',
            acts: [
              { t: '量櫃子尺寸', m: 5, skill: { craft: 1 }, msg: ['寬五十、深四十，鞋子放得下十二雙。'] },
              { t: '丈量整間樣品屋', m: 20, need: { flag: 'ce_estate_talk', hint: '先在展示廳的顧問洽談桌做過租屋諮詢，顧問才會借你丈量' }, give: { 'ce.floor_plan': 1 }, daily: 1, skill: { craft: 1 }, game: { id: 'timing', label: '捲尺對準', verb: '量', rounds: 4, zone: 0.14, speed: 1, pass: 50 }, msg: ['每一面牆、每一扇門都量了，你畫成一張丈量圖。'] }
            ] },
          { id: 'sf_bed', n: '主臥雙人床', k: 'bed', x: 328, code: 'ES-104', c: '#F0E8DC', c2: '#4A7A5A', desc: '床頭有一盞可以調角度的閱讀燈。',
            acts: [
              { t: '躺一下試床墊', m: 5, fx: { energy: 4, mood: 3 }, msg: ['偏硬，腰很舒服。'] },
              { t: '照屋主需求佈置樣品屋', m: 60, need: { flag: 'ce_home_design', hint: '先在設計工作室完成一份居家風格情緒板' }, earn: 450, daily: 1, skill: { art: 2, style: 1 }, fx: { energy: -6 },
                game: { id: 'craft', name: '屋主想要的風格', order: true, steps: [['牆色', ['奶茶色', '淺灰', '霧綠']], ['窗簾', ['亞麻', '遮光布', '百葉']], ['燈光', ['暖黃光', '自然白光']], ['主角家具', ['大書櫃', '貓跳台', '長餐桌']]] },
                msg: ['來看房的客人一進門就說：「這就是我想要的家。」方姊發了佈置費給你。'] }
            ] },
          { id: 'sf_cattree', n: '寵物友善貓跳台', k: 'cattree', x: 452, code: 'ES-105', c: '#C8A878', desc: '樣品屋的駐點貓「坪數」常常睡在最上層。',
            acts: [
              { t: '跟坪數玩', m: 10, fx: { mood: 10 }, ex: 'laugh', msg: ['牠追著逗貓棒跳了三層，然後假裝什麼都沒發生。'] },
              { t: '檢查跳台固定', m: 5, skill: { craft: 1 }, msg: ['螺絲鎖緊，搖一搖很穩。'] }
            ] },
          { id: 'sf_vanity', n: '臥室梳妝台', k: 'vanity', x: 510, code: 'ES-106', c: '#E8DCC8', desc: '鏡子旁有一圈可以調亮度的燈。',
            acts: [
              { t: '照照鏡子', m: 3, fx: { mood: 2 }, skill: { style: 1 }, msg: ['暖光下的氣色特別好。'] },
              { t: '檢查收納空間', m: 5, skill: { read: 1 }, msg: ['抽屜裡有分格，設計得很細心。'] }
            ] },
          { id: 'sf_vase', n: '餐桌乾燥花瓶', k: 'vase', x: 594, code: 'ES-107', c: '#D8C8B0', desc: '尤加利葉和棉花，不用澆水。',
            acts: [
              { t: '聞聞尤加利', m: 2, fx: { mood: 2 }, msg: ['淡淡的清涼味。'] },
              { t: '重新整理花型', m: 5, skill: { art: 1 }, msg: ['高低錯開，看起來自然多了。'] }
            ] },
          { id: 'sf_curtain', n: '客廳落地窗簾', k: 'curtain', x: 180, y: 24, code: 'ES-108', c: '#D8CDB8', desc: '亞麻材質，光會柔柔地透進來。',
            states: ['拉上', '拉開'],
            acts: [
              { t: '拉窗簾', m: 1, set: 'toggle', msg: ['陽光灑了一地。', '房間變得柔柔暗暗的。'] },
              { t: '檢查採光', m: 5, need: { state: 1 }, skill: { read: 1 }, fx: { mood: 3 }, msg: ['下午的光可以照到沙發，冬天會很暖。'] }
            ] },
          { id: 'sf_fan', n: '臥室吊扇', k: 'fan', x: 440, y: 10, code: 'ES-109', c: '#A88A6A', desc: '木頭葉片，轉起來幾乎沒有聲音。',
            states: ['停著', '轉動中'],
            acts: [
              { t: '拉一下開關', m: 1, set: 'toggle', msg: ['葉片慢慢轉起來。', '吊扇停了。'] },
              { t: '感受通風', m: 5, need: { state: 1 }, fx: { mood: 3, energy: 2 }, msg: ['風從窗戶進來，被吊扇帶到每個角落。'] }
            ] }
        ]
      },
      {
        id: 'studio', n: '室內設計工作室', w: 680, sign: 'DESIGN LAB',
        desc: '樣品屋隔壁的工作室，桌上是切到一半的模型板，牆上釘滿了色票和雜誌剪報。',
        theme: { wall: '#EDEFF2', wall2: '#CED4DA', floor: 'concrete', fc: '#B0B4B8', trim: '#E08A3C', light: 'cool', deco: 'brick' },
        npc: [{ n: '安琪・室內設計師', x: 240, hours: [10, 19], lines: ['先想清楚怎麼生活，再決定怎麼裝潢。', '小空間的秘訣是：東西有家，地板才會空。', '帶丈量圖來，我教你排家具。'] }],
        objs: [
          { id: 'sd_bench', n: '模型工作檯', k: 'workbench', x: 60, code: 'ES-111', c: '#C8B090', c2: '#E08A3C', desc: '切割墊上有無數刀痕，像一張抽象畫。',
            acts: [
              { t: '畫家具配置圖', m: 30, need: { item: { 'ce.floor_plan': 1 } }, take: { 'ce.floor_plan': 1 }, give: { 'ce.layout_sheet': 1 }, skill: { art: 2 }, game: { id: 'puzzle', title: '兩房一廳配置', pass: 40 }, msg: ['沙發不擋窗、床不對門，動線順了。'] },
              { t: '切模型板', m: 20, skill: { craft: 2 }, fx: { energy: -2 }, msg: ['刀要輕輕劃三次，不要一次用力切。'] }
            ] },
          { id: 'sd_samples', n: '建材樣板櫃', k: 'cabinet', x: 164, code: 'ES-112', c: '#A8A8B0', c2: '#E08A3C', desc: '木皮、磁磚、布料，一格一種。',
            acts: [
              { t: '挑建材做情緒板', m: 25, need: { item: { 'ce.layout_sheet': 1 } }, take: { 'ce.layout_sheet': 1 }, give: { 'ce.moodboard': 1 }, skill: { style: 2, art: 1 }, flag: { ce_home_design: 1 }, game: { id: 'memory', pairs: 6, pass: 50 }, msg: ['木皮配亞麻、再加一點霧綠，你的第一張情緒板完成了。安琪說可以去樣品屋試著佈置。'] },
              { t: '摸摸木皮樣本', m: 5, skill: { art: 1 }, msg: ['橡木細、胡桃深，摸起來都不一樣。'] }
            ] },
          { id: 'sd_easel', n: '透視圖畫架', k: 'easel', x: 238, code: 'ES-113', c: '#A8825A', desc: '畫到一半的客廳透視圖，消失點用圖釘標著。',
            acts: [
              { t: '畫一點透視圖', m: 30, skill: { art: 2 }, msg: ['所有的線都往同一個點跑，房間就立體了。'] },
              { t: '幫透視圖上色', m: 20, skill: { art: 1 }, fx: { mood: 4 }, msg: ['麥克筆疊三層，木地板的紋路出來了。'] }
            ] },
          { id: 'sd_desk', n: '3D 繪圖電腦', k: 'desk', x: 292, code: 'ES-114', c: '#CED4DA', c2: '#E08A3C', desc: '螢幕裡的房間可以用滑鼠走進去。',
            acts: [
              { t: '建 3D 模型', m: 40, skill: { code: 1, art: 1 }, fx: { energy: -4 }, msg: ['你把自己房間照樣蓋了一間，還多加了一扇窗。'] },
              { t: '居家空間小問答', m: 15, skill: { art: 1, biz: 1 },
                game: { id: 'quiz', pick: 4, qs: [
                  ['「1 坪」大約是多少平方公尺？', ['約 1 平方公尺', '約 3.3 平方公尺', '約 10 平方公尺'], 1],
                  ['想讓小空間看起來比較大，常用的方法是？', ['淺色牆面加鏡子', '全部漆成黑色', '多擺幾個大櫃子'], 0],
                  ['浴室地板的磁磚最重要的是？', ['越亮越好', '防滑', '越薄越好'], 1],
                  ['設計裡說的「動線」是指？', ['電線的走法', '人在空間裡走動的路線', '窗簾的軌道'], 1],
                  ['插座位置最好在什麼時候就規劃好？', ['施工前配水電的階段', '搬進去以後', '買家電的那天'], 0],
                  ['臥室的燈光通常建議用？', ['偏暖、不刺眼的光', '越白越亮越好', '閃爍的彩色燈'], 0]
                ] }, msg: ['安琪說：「這些都懂，你可以自己當半個設計師了。」'] }
            ] },
          { id: 'sd_copier', n: '大圖印表機', k: 'copier', x: 386, code: 'ES-115', c: '#E0E4E8', desc: '印出來的圖要晾一下才不會糊。',
            acts: [
              { t: '把情緒板印成大張', m: 5, need: { item: { 'ce.moodboard': 1 } }, skill: { art: 1 }, fx: { mood: 5 }, msg: ['放大之後，顏色之間的搭配更清楚了。'] },
              { t: '影印平面圖', m: 3, cost: 10, skill: { work: 1 }, msg: ['多印一份，可以盡情亂畫。'] }
            ] },
          { id: 'sd_ladder', n: '工作梯', k: 'ladder', x: 450, code: 'ES-116', c: '#E08A3C', desc: '梯子上掛著一盞等著試裝的吊燈。',
            acts: [
              { t: '試掛吊燈', m: 10, skill: { craft: 1 }, msg: ['離桌面七十公分，照得到菜又不會撞到頭。'] },
              { t: '換不同色溫的燈泡', m: 5, skill: { craft: 1 }, fx: { mood: 2 }, msg: ['黃光溫暖、白光清醒，同一個房間兩種心情。'] }
            ] },
          { id: 'sd_pallet', n: '磁磚樣品棧板', k: 'pallet', x: 494, code: 'ES-117', c: '#B0A090', desc: '一箱一箱的磁磚，很重，別砸到腳。',
            acts: [
              { t: '搬磁磚樣品', m: 10, fx: { energy: -4 }, skill: { sport: 1 }, msg: ['一次兩片，來回五趟。'] },
              { t: '比對磁磚花色', m: 10, skill: { style: 1 }, msg: ['同一款白色，原來有五種不同的白。'] }
            ] },
          { id: 'sd_tool', n: '工具牆', k: 'toolwall', x: 70, y: 40, code: 'ES-118', desc: '每樣工具都畫了輪廓線，少了哪一把一眼就知道。',
            acts: [
              { t: '認識丈量工具', m: 5, skill: { craft: 1 }, msg: ['捲尺、水平儀、雷射測距儀，各有各的用處。'] },
              { t: '把工具歸位', m: 10, skill: { work: 1 }, msg: ['每一把都回到自己的輪廓裡。'] }
            ] },
          { id: 'sd_cork', n: '靈感軟木板', k: 'cork', x: 300, y: 44, code: 'ES-119', desc: '剪報、布樣、明信片，還有一片撿來的落葉。',
            acts: [
              { t: '釘上靈感剪報', m: 5, skill: { art: 1 }, msg: ['你釘上一張雲頂餐廳窗景的照片。'] },
              { t: '看別的屋主案例', m: 10, skill: { style: 1 }, fx: { mood: 3 }, msg: ['有人把陽台改成一個小小的閱讀角。'] }
            ] }
        ]
      }
    ],
    post: [
      {
        id: 'sorting', n: '郵件分揀中心', w: 760, sign: 'SORTING',
        desc: '櫃檯後面的大房間，郵袋像小山一樣堆著，郵戳聲「咚、咚、咚」打著規律的拍子。',
        theme: { wall: '#DDE2D4', wall2: '#B9C2AA', floor: 'concrete', fc: '#9A9C90', trim: '#2E5A3A', light: 'cool', deco: 'stripe' },
        npc: [{ n: '阿郵・資深郵差', x: 340, hours: [8, 17], lines: ['信要先分區，再分路，最後分門牌。', '下雨天信要放最裡面那一層。', '送過一趟信，你就會記得每一條巷子的狗。'] }],
        objs: [
          { id: 'so_pallet', n: '到站郵袋棧板', k: 'pallet', x: 60, code: 'PO-101', c: '#8A7A5A', c2: '#2E5A3A', desc: '清晨的火車送來的，袋口綁著鉛封。',
            acts: [
              { t: '領一袋待分揀的信', m: 5, give: { 'ce.mailbag': 1 }, daily: 1, skill: { work: 1 }, msg: ['沉甸甸的一袋，裡面有幾百個人的心意。'] },
              { t: '幫忙搬郵袋', m: 10, fx: { energy: -4 }, skill: { sport: 1 }, msg: ['扛在肩上，比想像的重。'] }
            ] },
          { id: 'so_bench', n: '分揀檯', k: 'workbench', x: 144, code: 'PO-102', c: '#9A7050', c2: '#E6C36A', desc: '檯面磨得發亮，前面是一格一格的分區箱。',
            acts: [
              { t: '依行政區分揀', m: 30, need: { item: { 'ce.mailbag': 1 } }, take: { 'ce.mailbag': 1 }, give: { 'ce.sorted_mail': 1 }, skill: { work: 2 },
                game: { id: 'sort', bins: ['中心區', '舊巷區', '學院區', '星港區'], n: 10, pass: 50, items: [['寄到星環商業塔的公文', 0], ['給中央銀行的掛號', 0], ['虹光百貨的型錄', 0], ['寄到巷口麵店的明信片', 1], ['給老公寓三樓的家書', 1], ['舊書店的訂書單', 1], ['寄到大學宿舍的包裹單', 2], ['圖書館的催還通知', 2], ['給教授的論文', 2], ['寄到碼頭倉庫的提單', 3], ['全息會場的門票信封', 3], ['給漁船船長的信', 3]] },
                msg: ['每一封都進了對的格子，可以裝車了。'] },
              { t: '蓋郵戳', m: 15, skill: { work: 1 }, game: { id: 'rhythm', title: '郵戳節奏', bpm: 100, len: 18, lanes: 3 }, msg: ['咚、咚、咚，每一枚都蓋在郵票的右下角。'] }
            ] },
          { id: 'so_shelf', n: '格子信架', k: 'shelf', x: 248, code: 'PO-103', c: '#6A5A40', desc: '一格是一條街，格子上貼著街名。',
            acts: [
              { t: '照門牌順序排信', m: 15, skill: { work: 1, read: 1 }, msg: ['單號一邊、雙號一邊，送起來才不用走回頭路。'] },
              { t: '找出地址寫不清楚的信', m: 10, skill: { read: 1 }, fx: { mood: 2 }, msg: ['「巷口那棵大樹旁邊」——阿郵看了一眼：「我知道是哪家。」'] }
            ] },
          { id: 'so_cart', n: '郵件推車', k: 'cart', x: 332, code: 'PO-104', c: '#2E5A3A', c2: '#E6C36A', desc: '綠色的帆布車，輪子轉起來有節奏。',
            acts: [
              { t: '推信到裝車區', m: 10, fx: { energy: -3 }, skill: { work: 1 }, msg: ['推車經過的地方，大家自動讓出一條路。'] },
              { t: '清空推車', m: 5, skill: { work: 1 }, msg: ['車底卡著一張明信片，差點漏掉。'] }
            ] },
          { id: 'so_bike', n: '郵務腳踏車', k: 'bike', x: 396, code: 'PO-105', c: '#2E7A3A', desc: '前後都有大籃子，車鈴聲整條街都認得。',
            acts: [
              { t: '裝車出發送信', m: 60, need: { st: { energy: 20 }, item: { 'ce.sorted_mail': 1 } }, take: { 'ce.sorted_mail': 1 }, earn: 360, daily: 1, skill: { sport: 1, work: 1 }, fx: { energy: -10 }, flag: { ce_postman: 1 }, game: { id: 'timing', label: '門牌對準', verb: '投遞', rounds: 4, zone: 0.14, speed: 1.1, pass: 50 }, msg: ['最後一封送到時，收信的阿嬤站在門口等你：「我就知道今天會到。」', '一趟跑下來，你認得了十二條巷子。'] },
              { t: '保養鏈條', m: 10, skill: { craft: 1 }, msg: ['上油、擦乾，踩起來沒有聲音了。'] }
            ] },
          { id: 'so_crate', n: '易碎品木箱', k: 'crate', x: 470, txt: 'FRAGILE', code: 'PO-106', c: '#B08A5A', desc: '裡面據說是一套茶具，要寄給嫁到海堤的女兒。',
            acts: [
              { t: '貼易碎標籤', m: 5, skill: { work: 1 }, msg: ['四個面都貼，箭頭朝上。'] },
              { t: '加強緩衝包裝', m: 10, skill: { craft: 1 }, msg: ['塞滿皺紙團，搖一搖沒有聲音才算過關。'] }
            ] },
          { id: 'so_zip', n: '郵遞區號查詢機', k: 'kiosk', x: 524, txt: 'ZIP', code: 'PO-107', c: '#2E5A3A', desc: '輸入街名就會跳出區號。',
            acts: [
              { t: '查郵遞區號', m: 3, skill: { read: 1 }, msg: ['中心區是 100，舊巷區是 200，很好記。'] },
              { t: '背郵遞區號', m: 10, skill: { read: 1 }, msg: ['六個區的區號你都背起來了。'] }
            ] },
          { id: 'so_bins', n: '廢紙箱回收區', k: 'bins', x: 572, code: 'PO-108', c: '#6A8A5A', desc: '拆下來的紙箱和麻繩都在這裡再利用。',
            acts: [
              { t: '拆平紙箱', m: 10, skill: { work: 1 }, fx: { energy: -2 }, msg: ['割開膠帶，壓平，疊好。'] },
              { t: '挑還能用的紙箱', m: 5, skill: { biz: 1 }, fx: { mood: 2 }, msg: ['挑出五個乾淨的，放回櫃檯給客人打包用。'] }
            ] },
          { id: 'so_map', n: '投遞路線圖', k: 'map', x: 240, y: 40, code: 'PO-109', desc: '每個郵差的路線用不同顏色的線畫著。',
            acts: [
              { t: '看投遞路線', m: 5, skill: { read: 1 }, msg: ['阿郵的路線是綠色的，繞過整個舊巷區。'] },
              { t: '規劃最短路線', m: 10, need: { flag: 'ce_postman', hint: '親自送過一趟信才知道路怎麼走' }, skill: { biz: 1, read: 1 }, fx: { mood: 3 }, msg: ['你發現先走河邊可以少繞兩條街，阿郵說有道理。'] }
            ] }
        ]
      },
      {
        id: 'museum', n: '二樓郵政故事館', w: 700, sign: 'POST MUSEUM',
        desc: '踩著會響的木樓梯上二樓，玻璃櫃裡躺著老郵票和電報機，陽光從格子窗斜斜照進來。',
        theme: { wall: '#F3E9D2', wall2: '#D9C7A0', floor: 'wood', fc: '#8A6040', trim: '#C8102E', light: 'warm', deco: 'panel' },
        npc: [{ n: '許小姐・故事館導覽', x: 330, hours: [9, 17], lines: ['每一枚郵票都是一張很小很小的畫。', '這台電報機還能動，要不要試試？', '寫給未來的信，我們會幫你保管一年。'] }],
        objs: [
          { id: 'mu_stairs', n: '老木樓梯', k: 'stairs', x: 60, code: 'PO-111', c: '#8A6040', desc: '扶手被幾十年的手摸得發亮。',
            acts: [
              { t: '坐在樓梯上讀信', m: 10, fx: { mood: 4 }, skill: { read: 1 }, msg: ['展示用的舊家書寫著：「家裡都好，勿念。」'] },
              { t: '擦亮扶手', m: 5, skill: { work: 1 }, msg: ['木頭的紋路又深了一點。'] }
            ] },
          { id: 'mu_case', n: '首日封展示櫃', k: 'case', x: 154, code: 'PO-112', c: '#F4EAD0', c2: '#C8102E', desc: '郵票發行第一天蓋戳的信封，叫做首日封。',
            acts: [
              { t: '親手做一枚首日封', m: 15, need: { item: { 'ce.stamp': 1 }, flag: 'ce_postman', hint: '先在分揀中心送過一趟信，館員才讓你用紀念郵戳；還要帶一枚紀念郵票' }, take: { 'ce.stamp': 1 }, give: { 'ce.fdc': 1 }, skill: { craft: 1, art: 1 }, game: { id: 'timing', label: '蓋戳力道', verb: '蓋', rounds: 3, zone: 0.15, speed: 1, pass: 50 }, msg: ['郵戳的圓剛好壓在燈塔郵票的一角，清清楚楚。'] },
              { t: '捐一枚首日封給館藏', m: 5, need: { item: { 'ce.fdc': 1 } }, take: { 'ce.fdc': 1 }, flag: { ce_fdc_donor: 1 }, fx: { mood: 12 }, ex: 'happy', msg: ['許小姐把它放進展示櫃，旁邊的小卡寫上你的名字。'] },
              { t: '欣賞歷年首日封', m: 10, skill: { read: 1 }, fx: { mood: 3 }, msg: ['最早的一枚，郵戳上的城市名字還是舊稱。'] }
            ] },
          { id: 'mu_mailbox', n: '百年老郵筒', k: 'mailbox', x: 238, code: 'PO-113', c: '#C8102E', desc: '鑄鐵的，投信口上方刻著一隻信鴿。',
            acts: [
              { t: '投一封信給一年後的自己', m: 5, need: { item: { 'ce.postcard': 1 } }, take: { 'ce.postcard': 1 }, flag: { ce_future_mail: 1 }, fx: { mood: 10 }, msg: ['你在明信片上寫：「希望那時候的你，還記得今天。」咚一聲，掉進郵筒。'] },
              { t: '讀老郵筒的故事', m: 5, skill: { read: 1 }, msg: ['它在車站門口站了八十年，才搬來這裡退休。'] }
            ] },
          { id: 'mu_desk', n: '電報體驗桌', k: 'desk', x: 282, code: 'PO-114', c: '#6A4A30', c2: '#FFE8A0', desc: '一台黃銅電報鍵，按下去會「滴」一聲。',
            acts: [
              { t: '打一段電報', m: 10, skill: { read: 1 }, fx: { mood: 4 }, game: { id: 'simon', pads: ['短音', '長音', '停頓', '結束'], rounds: 5 }, msg: ['你發出了「平安」兩個字，許小姐收到了。'] },
              { t: '郵政小學堂', m: 15, skill: { read: 2 },
                game: { id: 'quiz', pick: 4, qs: [
                  ['橫式信封的郵票通常貼在哪裡？', ['背面', '正中間', '右上角'], 2],
                  ['郵遞區號最主要的作用是？', ['計算郵資', '讓信件分揀得更快更準', '代表寄件人的年紀'], 1],
                  ['掛號信和平信最大的差別是？', ['掛號有寄送紀錄，需要簽收', '掛號比較重', '平信不用貼郵票'], 0],
                  ['寄易碎品時，箱子裡的空隙應該？', ['用緩衝材料填滿', '留著讓東西滾動', '倒水進去'], 0],
                  ['明信片和一般信件相比？', ['不能貼郵票', '一定要用兩個信封', '不需要信封，內容直接寫在卡片上'], 2],
                  ['世界上第一枚郵票「黑便士」誕生在哪個國家？', ['日本', '英國', '巴西'], 1]
                ] }, msg: ['許小姐送你一張「小小郵務士」證書。'] }
            ] },
          { id: 'mu_bike', n: '第一代郵務腳踏車', k: 'bike', x: 376, code: 'PO-115', c: '#3A5A3A', desc: '皮製的座墊裂了幾道，但鈴鐺還很響。',
            acts: [
              { t: '按一下老鈴鐺', m: 3, fx: { mood: 4 }, msg: ['鈴——比現在的車鈴低沉，很有份量。'] },
              { t: '擦亮車身', m: 10, skill: { work: 1 }, msg: ['擋泥板上的郵局徽章又亮了起來。'] }
            ] },
          { id: 'mu_table', n: '集郵交換桌', k: 'table', x: 450, w: 80, code: 'PO-116', c: '#8A6040', desc: '每個週末，集郵迷都會在這裡交換郵票。桌上有一台郵票福袋機。',
            acts: [
              { t: '用紀念郵票抽福袋', m: 10, need: { item: { 'ce.stamp': 1 } }, take: { 'ce.stamp': 1 }, cost: 30, give: { 'ce.rare_stamp': 1 }, fx: { mood: 6 }, game: { id: 'claw', prizes: ['復刻錯體票', '花卉系列', '火車系列', '夜景系列'], tries: 3 }, msg: ['福袋裡是一枚印歪了的復刻郵票——集郵迷說這種最有趣。'] },
              { t: '用放大鏡鑑賞郵票', m: 10, skill: { read: 1, art: 1 }, msg: ['原來郵票邊緣的小齒孔，每一枚的數量都一樣。'] }
            ] },
          { id: 'mu_sign', n: '故事館立牌', k: 'sign', x: 544, txt: 'HISTORY', code: 'PO-117', c: '#C8102E', desc: '寫著郵局從馬車、腳踏車到現在的故事。',
            acts: [
              { t: '讀館史', m: 5, skill: { read: 1 }, msg: ['最早的郵差一天要走三十公里。'] },
              { t: '蓋參觀紀念章', m: 2, fx: { mood: 3 }, msg: ['一隻叼著信的鴿子，蓋在你的手冊上。'] }
            ] },
          { id: 'mu_paint', n: '老郵差照片牆', k: 'painting', x: 170, y: 44, code: 'PO-118', c: '#8A7A60', desc: '每一張都是一位退休郵差，下面寫著他送了幾年信。',
            acts: [
              { t: '看老照片', m: 5, skill: { read: 1 }, fx: { mood: 2 }, msg: ['最久的一位送了四十一年。'] },
              { t: '找年輕時的老吳', m: 3, fx: { mood: 4 }, msg: ['第二排左邊那個瘦瘦的小伙子，笑起來和現在一模一樣。'] }
            ] },
          { id: 'mu_banner', n: '郵政綠旗', k: 'banner', x: 420, y: 20, code: 'PO-119', c: '#2E7A3A', c2: '#E6C36A', desc: '旗上繡著信鴿和一句話：「使命必達」。',
            acts: [
              { t: '讀旗上的字', m: 2, skill: { read: 1 }, msg: ['四個字，繡得一絲不苟。'] },
              { t: '幫忙把旗子拉平', m: 3, skill: { work: 1 }, fx: { mood: 1 }, msg: ['皺褶順開，信鴿的翅膀展開了。'] }
            ] }
        ]
      }
    ]
  }
});

/* ===== 四、中央車站・雲頂餐廳・城市觀景塔 ===== */
(window.NEON_PACKS = window.NEON_PACKS || []).push({
  did: 'center',
  items: {
    'ce.train_plush': { n: '小火車玩偶' },
    'ce.id_photo': { n: '證件快照' },
    'ce.melon_bun': { n: '剛出爐的菠蘿麵包', eat: { hunger: 12, mood: 6 } },
    'ce.rail_badge': { n: '調度練習徽章' },
    'ce.honor_pin': { n: '榮譽站務員徽章' },
    'ce.herb': { n: '現採香草' },
    'ce.herb_sauce': { n: '香草奶油醬' },
    'ce.herb_steak': { n: '香草奶油牛排', eat: { hunger: 40, mood: 20 } },
    'ce.meringue': { n: '打發蛋白霜' },
    'ce.star_chart': { n: '今夜星圖' },
    'ce.star_photo': { n: '星座觀測照片' },
    'ce.star_badge': { n: '小小觀星員徽章' },
    'ce.sky_pin': { n: '雙章登頂紀念別針' }
  },
  rooms: {
    station: [
      {
        id: 'platform', n: '第三月台', w: 820, sign: 'PLATFORM 3',
        desc: '過了閘門走下樓梯，風從隧道那頭吹過來，鐵軌嗡嗡地響——往星港的列車正要進站。',
        theme: { wall: '#2C3440', wall2: '#1E242E', floor: 'concrete', fc: '#8A8E96', trim: '#FFB000', light: 'cool', deco: 'stripe' },
        npc: [
          { n: '春枝阿嬤・候車旅客', x: 250, hours: [8, 18], lines: ['我每個禮拜都搭這班車去看孫子。', '年輕人，車來了要等人家先下車喔。', '這個月台的便當，從我年輕時就這麼香。'] },
          { n: '老穆・司機員', x: 560, hours: [6, 22], lines: ['開車最重要的不是快，是準。', '停車位置差十公分，我都會睡不著。', '跑了一整天，最想吃的還是熱騰騰的鐵路便當。'] }
        ],
        objs: [
          { id: 'pf_stairs', n: '月台樓梯', k: 'stairs', x: 60, code: 'CS-101', c: '#6A707C', desc: '中間的黃線把上樓和下樓的人分開。',
            acts: [
              { t: '幫旅客提行李下樓', m: 10, fx: { energy: -4, mood: 5 }, skill: { sport: 1 }, msg: ['一位帶著兩個大箱子的旅人連說了三次謝謝。'] },
              { t: '引導上下樓動線', m: 10, skill: { work: 1 }, msg: ['「靠右走，謝謝！」人潮自動分成兩排。'] }
            ] },
          { id: 'pf_sign', n: '月台立牌', k: 'sign', x: 154, txt: 'TRACK 3', code: 'CS-102', c: '#FFB000', desc: '上面有下一班車的時間，下面貼著月台志工招募。',
            acts: [
              { t: '看下一班車', m: 2, skill: { read: 1 }, msg: ['往星港，三分鐘後進站。'] },
              { t: '參加月台志工訓練', m: 20, skill: { work: 1, read: 1 }, flag: { ce_station_vol: 1 },
                game: { id: 'quiz', pick: 5, pass: 60, qs: [
                  ['候車時應該站在哪裡？', ['軌道旁邊', '月台最邊緣', '黃線後方'], 2],
                  ['東西掉到軌道上，應該？', ['自己跳下去撿', '通知站務人員處理', '用雨傘去勾'], 1],
                  ['上下車的順序是？', ['同時擠', '先上車，後下車', '先下車，後上車'], 2],
                  ['關門警示音響起時，應該？', ['用手擋門', '不要強行上車，等下一班', '把包包先丟進去'], 1],
                  ['看到有人不小心跌落軌道，第一步是？', ['假裝沒看到', '先拍照', '按緊急停車按鈕並通知站務員'], 2],
                  ['搭手扶梯時應該？', ['站穩、握好扶手', '倒著走', '坐在階梯上'], 0],
                  ['月台上看到無人看管的行李，應該？', ['搬回家', '打開看看', '告訴站務人員'], 2]
                ] }, msg: ['黃站務員幫你別上志工臂章：「以後月台就多一個幫手了。」'] }
            ] },
          { id: 'pf_bench', n: '候車長椅', k: 'bench', x: 208, code: 'CS-103', c: '#FFB000', desc: '椅背上印著路線圖。',
            acts: [
              { t: '坐著等車', m: 10, fx: { energy: 4 }, msg: ['遠遠的隧道裡，先看到一點光。'] },
              { t: '吃鐵路便當', m: 15, need: { item: { 'ce.bento_rail': 1 } }, take: { 'ce.bento_rail': 1 }, fx: { hunger: 32, mood: 8 }, ex: 'x22a', msg: ['排骨配酸菜，在月台上吃特別有味道。'] }
            ] },
          { id: 'pf_cone', n: '地面濕滑三角錐', k: 'cone', x: 302, code: 'CS-104', desc: '剛拖過地，還有點濕。',
            acts: [
              { t: '把警示區圍好', m: 5, need: { flag: 'ce_station_vol', hint: '完成月台志工訓練才能協助' }, skill: { work: 1 }, fx: { mood: 2 }, msg: ['三角錐排成一圈，旅客都繞開了。'] },
              { t: '扶正被踢歪的三角錐', m: 2, fx: { mood: 1 }, msg: ['擺回原位。'] }
            ] },
          { id: 'pf_train', n: '進站列車車廂', k: 'container', x: 336, w: 200, h: 100, code: 'CS-105', c: '#2A6FDB', c2: '#FFB000', desc: '藍色車身、黃色腰線，車門旁寫著「往星港」。',
            acts: [
              { t: '月台值勤比手勢', m: 60, need: { st: { energy: 15 }, flag: 'ce_station_vol', hint: '先完成月台志工訓練' }, earn: 400, daily: 1, skill: { work: 2 }, fx: { energy: -8 }, game: { id: 'simon', pads: ['停車位置', '車門開', '車門關', '出發'], rounds: 6 }, msg: ['指差確認，一班接一班，沒有一個手勢比錯。站務室發了值勤津貼。'] },
              { t: '送便當給司機員', m: 5, need: { item: { 'ce.bento_rail': 1 }, noflag: 'ce_driver_friend' }, take: { 'ce.bento_rail': 1 }, flag: { ce_driver_friend: 1 }, fx: { mood: 10 }, msg: ['老穆從駕駛室探出頭：「還是熱的！謝啦，行控中心的模擬艙我幫你登記一個名額。」'] },
              { t: '搭上這班車', m: 5, go: 'transit', msg: ['車門打開，冷氣吹了出來。'] }
            ] },
          { id: 'pf_vend', n: '月台販賣機', k: 'vending', x: 552, code: 'CS-106', c: '#FFB000', desc: '熱的在上排，冰的在下排。',
            acts: [
              { t: '買熱可可', m: 2, cost: 35, give: { drink: 1 }, msg: ['兩手捧著，等車也不冷了。'] },
              { t: '買車站限定餅乾', m: 2, cost: 50, give: { snack: 1 }, msg: ['餅乾做成小火車的形狀。'] }
            ] },
          { id: 'pf_hydrant', n: '月台消防栓', k: 'hydrant', x: 612, code: 'CS-107', desc: '紅色的，旁邊是滅火器箱。',
            acts: [
              { t: '巡檢消防設備', m: 3, need: { flag: 'ce_station_vol', hint: '完成月台志工訓練才能巡檢' }, skill: { work: 1 }, msg: ['壓力正常，檢查卡上簽名。'] },
              { t: '讀使用方法', m: 3, skill: { read: 1 }, msg: ['拉、瞄、壓、掃，四個字。'] }
            ] },
          { id: 'pf_bins', n: '月台回收桶', k: 'bins', x: 646, code: 'CS-108', c: '#5A7A8A', desc: '便當盒要先把橡皮筋拿下來。',
            acts: [
              { t: '清空回收桶', m: 10, skill: { work: 1 }, fx: { hygiene: -2 }, msg: ['換上新的袋子。'] },
              { t: '撿月台上的垃圾', m: 10, fx: { mood: 3 }, skill: { work: 1 }, msg: ['撿到三張車票和一顆彈珠。'] }
            ] },
          { id: 'pf_screen', n: '到站資訊螢幕', k: 'screen', x: 480, y: 24, w: 140, h: 50, txt: 'ARRIVING', code: 'CS-109', c: '#FFB000', desc: '列車進站前會閃三下。',
            acts: [
              { t: '看到站資訊', m: 2, skill: { read: 1 }, msg: ['「往星港・即將進站」。'] },
              { t: '記下今天的誤點', m: 5, skill: { work: 1 }, msg: ['只有一班晚了兩分鐘，你寫進值勤日誌。'] }
            ] }
        ]
      },
      {
        id: 'underpass', n: '車站地下街', w: 900, sign: 'UNDER MALL',
        desc: '月台另一頭的通道連著地下街，麵包香、遊戲機的音效和快剪店的吹風機聲混成一片。',
        theme: { wall: '#2A2438', wall2: '#3A3050', floor: 'tile', fc: '#5A5470', trim: '#FF6EC7', light: 'neon', deco: 'tile' },
        npc: [
          { n: '阿彬・遊戲場店員', x: 180, hours: [10, 24], lines: ['夾娃娃要看爪子鬆緊，不是看運氣。', '節奏機最高分是一個穿西裝的上班族打的。', '零錢不夠可以跟我換。'] },
          { n: '小麥・麵包師傅', x: 440, hours: [5, 20], lines: ['菠蘿麵包一小時出爐一次。', '早班要五點到，但可以吃到第一爐。', '麵團和人一樣，要給它時間。'] }
        ],
        objs: [
          { id: 'ua_arcade', n: '節奏街機', k: 'arcade', x: 60, txt: 'BEAT', code: 'CS-111', c: '#7F5AF0', c2: '#FFD86B', desc: '螢幕上的音符像列車一樣衝過來。',
            acts: [
              { t: '玩一局', m: 10, cost: 20, fx: { mood: 8 }, skill: { music: 1 }, game: { id: 'rhythm', title: '末班車狂飆', bpm: 140, len: 30, lanes: 4 }, msg: ['全連擊！後面排隊的人幫你鼓掌。', '手指都按熱了。'] },
              { t: '看高手打', m: 5, fx: { mood: 3 }, msg: ['他的手快到只看得到殘影。'] }
            ] },
          { id: 'ua_claw', n: '列車娃娃機', k: 'claw', x: 120, txt: 'TRAIN', code: 'CS-112', c: '#FFB000', desc: '裡面是圓滾滾的小火車玩偶。',
            acts: [
              { t: '夾小火車玩偶', m: 5, cost: 30, give: { 'ce.train_plush': 1 }, fx: { mood: 6 }, game: { id: 'claw', prizes: ['小火車玩偶', '站長貓吊飾', '車票抱枕', '便當造型零錢包'], tries: 3 }, msg: ['小火車咚地掉進洞口！'] },
              { t: '跟店員換零錢', m: 2, fx: { mood: 1 }, msg: ['換了一把十元硬幣，口袋沉甸甸的。'] }
            ] },
          { id: 'ua_pinball', n: '復古彈珠台', k: 'pinball', x: 186, code: 'CS-113', c: '#C83A6A', desc: '檯面畫著一張鐵路路線圖，燈會沿著路線亮。',
            acts: [
              { t: '打彈珠', m: 10, cost: 10, fx: { mood: 6 }, game: { id: 'timing', label: '彈簧力道', verb: '放', rounds: 5, zone: 0.12, speed: 1.4 }, msg: ['彈珠繞了整條「環城線」，分數直接翻倍。'] },
              { t: '研究彈道', m: 5, skill: { read: 1 }, msg: ['拉到七分滿，球會剛好進右邊的軌道。'] }
            ] },
          { id: 'ua_booth', n: '證件快照亭', k: 'booth', x: 244, txt: 'PHOTO', code: 'CS-114', c: '#3A6FC8', desc: '布簾後面有一張可以調高度的圓凳。',
            acts: [
              { t: '拍證件快照', m: 5, cost: 60, give: { 'ce.id_photo': 1 }, fx: { mood: 3 }, msg: ['閃光燈亮的瞬間你眨眼了。還好第二張很好看。'] },
              { t: '進去拍貼', m: 10, go: 'photo', msg: ['拉上布簾。'] }
            ] },
          { id: 'ua_bakery', n: '車站麵包店', k: 'stall', x: 318, code: 'CS-115', c: '#C8904A', c2: '#FFF0D0', desc: '烤盤一出爐，整條地下街的人都會轉頭。',
            acts: [
              { t: '買剛出爐的菠蘿', m: 3, cost: 45, give: { 'ce.melon_bun': 1 }, msg: ['酥皮還在冒熱氣，一捏就掉屑。'] },
              { t: '麵包店早班', m: 90, need: { hour: [5, 10], st: { energy: 20 } }, earn: 360, daily: 1, skill: { work: 1, cook: 1 }, fx: { energy: -8 },
                game: { id: 'cashier', customers: 4, goods: [['菠蘿麵包', 45], ['鹽可頌', 38], ['紅豆麵包', 35], ['起司條', 50], ['鮮奶吐司', 85], ['熱咖啡', 40]] },
                msg: ['通勤尖峰的隊伍排到樓梯口，你一個人撐住了。小麥塞給你一顆剛出爐的。'] }
            ] },
          { id: 'ua_cut', n: '百元快剪鏡檯', k: 'vanity', x: 442, code: 'CS-116', c: '#D0D8E8', c2: '#FF6EC7', desc: '趕車的人坐下來，十分鐘後清爽地離開。',
            acts: [
              { t: '修一下瀏海', m: 15, cost: 100, fx: { mood: 6, hygiene: 6 }, skill: { style: 1 }, msg: ['眼前突然變亮了。'] },
              { t: '看髮型型錄', m: 5, skill: { style: 1 }, msg: ['今年流行「看起來沒剪但其實有剪」。'] }
            ] },
          { id: 'ua_key', n: '鑰匙修鞋舖', k: 'workbench', x: 526, code: 'CS-117', c: '#8A6A4A', c2: '#D8B040', desc: '牆上掛著幾百把鑰匙胚，機器磨起來會噴火花。',
            acts: [
              { t: '修鞋跟', m: 15, cost: 80, fx: { mood: 4 }, msg: ['走起路來不再喀喀響了。'] },
              { t: '學配鑰匙', m: 20, skill: { craft: 2 }, msg: ['你把每一把鑰匙和它的齒形都配對了。'] }
            ] },
          { id: 'ua_tank', n: '地下街水族箱', k: 'tank', x: 630, code: 'CS-118', c: '#3AB8E8', desc: '等人的時候，大家都站在這裡看魚。',
            acts: [
              { t: '看魚發呆', m: 10, fx: { mood: 6 }, msg: ['一隻小丑魚一直在同一株海葵裡鑽進鑽出。'] },
              { t: '投幣餵魚', m: 5, cost: 10, fx: { mood: 5 }, msg: ['飼料一撒，整缸的魚都游過來。'] }
            ] },
          { id: 'ua_neon', n: '地下街霓虹招牌', k: 'neon', x: 270, y: 24, txt: 'BAKERY', code: 'CS-119', c: '#FFB86B', desc: '麵包店的招牌，有一個字母偶爾會閃。',
            states: ['亮著', '閃爍'],
            acts: [
              { t: '拍霓虹招牌', m: 3, skill: { photo: 1 }, fx: { mood: 2 }, msg: ['暖黃色的光把整條走道染成麵包色。'] },
              { t: '幫忙轉緊燈管', m: 5, set: 'toggle', skill: { craft: 1 }, msg: ['轉一下，字母開始一閃一閃的。', '再轉緊一點，不閃了。'] }
            ] }
        ]
      },
      {
        id: 'control', n: '行控中心', w: 720, sign: 'CONTROL',
        desc: '一道要刷證的厚門後面，整面牆的路網圖上，每一列車都是一顆慢慢移動的光點。',
        need: { flag: 'ce_station_vol', hint: '先在第三月台完成「月台志工訓練」，站務員才會帶你進行控中心' },
        theme: { wall: '#0E1622', wall2: '#182636', floor: 'metal', fc: '#2E3E52', trim: '#3FF6FF', light: 'dim', deco: 'panel' },
        npc: [{ n: '雷主任・行控主任', x: 330, hours: [6, 22], lines: ['這裡每一顆光點上，都載著幾百個要回家的人。', '調度沒有捷徑，只有確認、再確認。', '集滿三枚練習徽章，我幫你換一枚榮譽徽章。'] }],
        objs: [
          { id: 'cc_desk', n: '調度台', k: 'desk', x: 60, w: 100, code: 'CS-121', c: '#182636', c2: '#3FF6FF', desc: '一整排按鈕和小燈，每一顆都對應一段軌道。',
            acts: [
              { t: '調度模擬練習', m: 25, give: { 'ce.rail_badge': 1 }, daily: 1, skill: { work: 2, code: 1 }, flag: { ce_dispatcher: 1 }, ex: 'think', game: { id: 'puzzle', title: '路線切換圖', pass: 40 }, msg: ['每一列車都順利切到對的軌道，主任給你一枚練習徽章。'] },
              { t: '抄交班日誌', m: 10, skill: { work: 1 }, msg: ['「全線正常，無異常事件。」最讓人安心的一行字。'] }
            ] },
          { id: 'cc_mic', n: '全站廣播麥克風', k: 'mic', x: 176, code: 'CS-122', desc: '按下紅色按鈕，整座車站都聽得到。',
            acts: [
              { t: '練習進站廣播', m: 10, skill: { act: 1 }, msg: ['「各位旅客您好，列車即將進站。」字正腔圓。'] },
              { t: '播一段安心提醒', m: 5, need: { flag: 'ce_dispatcher', hint: '先完成一次調度模擬練習' }, fx: { mood: 5 }, skill: { act: 1 }, msg: ['你說：「天雨路滑，請慢慢走，車會等您。」主任點了點頭。'] }
            ] },
          { id: 'cc_server', n: '號誌伺服器', k: 'server', x: 210, code: 'CS-123', c: '#182636', c2: '#7CFFB2', desc: '全線的紅綠燈都聽它的。',
            acts: [
              { t: '檢查號誌狀態', m: 10, skill: { code: 1 }, msg: ['一百二十八個號誌，全部回報正常。'] },
              { t: '備份時刻表', m: 15, skill: { code: 1, work: 1 }, msg: ['進度條跑完，今天的時刻表多了一份保險。'] }
            ] },
          { id: 'cc_lever', n: '號誌連鎖練習台', k: 'workbench', x: 272, code: 'CS-124', c: '#3A4A5E', c2: '#FFB000', desc: '退役的老控制桿，現在給新人練手感。',
            acts: [
              { t: '號誌連鎖練習', m: 15, skill: { work: 2 }, game: { id: 'simon', pads: ['紅燈', '黃燈', '綠燈', '轉轍'], rounds: 6 }, msg: ['順序全對，老控制桿發出滿意的喀噠聲。'] },
              { t: '幫控制桿上油', m: 5, skill: { craft: 1 }, msg: ['扳起來滑順多了。'] }
            ] },
          { id: 'cc_cab', n: '駕駛模擬艙', k: 'booth', x: 378, txt: 'SIM', code: 'CS-125', c: '#2A6FDB', c2: '#FFB000', desc: '裡面是一比一的駕駛座，螢幕上是真實的路線風景。',
            acts: [
              { t: '模擬駕駛進站', m: 20, need: { flag: 'ce_driver_friend', hint: '請第三月台的司機員吃一個鐵路便當，他會幫你登記模擬艙名額' }, skill: { work: 1 }, fx: { mood: 10 }, flag: { ce_sim_driver: 1 }, ex: 'serious', game: { id: 'timing', label: '停車對位', verb: '煞車', rounds: 5, zone: 0.1, speed: 1.4, pass: 50 }, msg: ['車頭剛好停在停車線上，誤差不到十公分。老穆會以你為榮。'] },
              { t: '讀操作手冊', m: 15, skill: { read: 1 }, msg: ['原來煞車要分三段踩，乘客才不會往前倒。'] }
            ] },
          { id: 'cc_coffee', n: '行控室茶水檯', k: 'coffee', x: 452, code: 'CS-126', c: '#3A4A5E', desc: '值夜班的人靠它撐到天亮。',
            dirt: true,
            acts: [
              { t: '泡一杯濃茶提神', m: 10, fx: { energy: 5, mood: 2 }, msg: ['茶很濃，眼睛一下子睜開了。'] },
              { t: '清洗茶水檯', m: 10, clean: true, skill: { work: 1 }, msg: ['茶垢刷掉，杯子排整齊。'] }
            ] },
          { id: 'cc_cabinet', n: '徽章陳列櫃', k: 'cabinet', x: 516, code: 'CS-127', c: '#3A4A5E', c2: '#FFD86B', desc: '歷代的制帽、臂章和一排閃亮的徽章。',
            acts: [
              { t: '兌換榮譽站務員徽章', m: 5, need: { item: { 'ce.rail_badge': 3 } }, take: { 'ce.rail_badge': 3 }, give: { 'ce.honor_pin': 1 }, flag: { ce_honor_staff: 1 }, fx: { mood: 12 }, ex: 'happy', msg: ['主任親手幫你別上：「三次練習、三次都準，這枚你戴得起。」'] },
              { t: '看歷代制帽', m: 5, skill: { read: 1 }, msg: ['最早的站長帽是深藍色的，帽徽是一隻燕子。'] }
            ] },
          { id: 'cc_screen', n: '路網監控大螢幕', k: 'screen', x: 70, y: 22, w: 190, h: 70, txt: 'RAIL NET', code: 'CS-128', c: '#3FF6FF', desc: '六條路線、幾十顆光點，每一顆都準時地往前走。',
            acts: [
              { t: '看全線列車位置', m: 5, skill: { read: 1 }, msg: ['往海堤的車剛過橋，往學院的正在進站。'] },
              { t: '追蹤每一班車', m: 10, skill: { work: 1 }, msg: ['哪一顆光點是哪一班車，你全對上了。'] }
            ] },
          { id: 'cc_clock', n: '行控標準鐘', k: 'clock', x: 470, y: 26, w: 36, h: 36, code: 'CS-129', desc: '全車站的鐘都跟它對時，一秒都不能差。',
            acts: [
              { t: '跟標準鐘對時', m: 2, skill: { work: 1 }, msg: ['你的手錶快了八秒，調回來了。'] },
              { t: '看秒針走一圈', m: 2, fx: { mood: 2 }, msg: ['六十秒，一班車剛好開過一站。'] }
            ] }
        ]
      }
    ],
    restaurant: [
      {
        id: 'prep', n: '備料廚房', w: 700, sign: 'PREP',
        desc: '開放式廚房後面還有一間，砧板聲咚咚咚不停，窗台上的香草箱是整間廚房唯一的綠色。',
        theme: { wall: '#E8E6E0', wall2: '#C8C4BA', floor: 'tile', fc: '#BFC4C8', trim: '#C8102E', light: 'cool', deco: 'tile' },
        npc: [{ n: '阿峰・二廚', x: 400, hours: [11, 22], lines: ['備料做得好，出餐才不會亂。', '香草要用的時候才摘，香味差很多。', '醬做好了就交到出菜口，主廚會看。'] }],
        objs: [
          { id: 'pk_planter', n: '窗台香草箱', k: 'planter', x: 60, code: 'RS-101', c: '#8A6A4A', c2: '#6AC86A', desc: '羅勒、百里香和迷迭香，一天只長一點點，急不得。',
            states: ['空土', '冒芽', '茂盛'],
            acts: [
              { t: '播香草種子', m: 5, need: { state: 0 }, cost: 20, set: 1, daily: 1, skill: { garden: 1 }, msg: ['一格一種，插上小標籤。'] },
              { t: '澆水曬太陽', m: 3, need: { state: 1 }, set: 2, daily: 1, skill: { garden: 1 }, msg: ['把箱子往窗邊挪一點，嫩芽都朝著光。'] },
              { t: '採收香草', m: 5, need: { state: 2 }, set: 0, daily: 1, give: { 'ce.herb': 2 }, skill: { garden: 1 }, msg: ['一捏就滿手香氣，摘了兩把。'] }
            ] },
          { id: 'pk_sink', n: '洗菜水槽', k: 'sink', x: 154, code: 'RS-102', c: '#B8C0C8', desc: '雙槽的，一邊泡、一邊沖。',
            dirt: true,
            acts: [
              { t: '洗菜削皮', m: 15, skill: { cook: 1, work: 1 }, msg: ['一籃馬鈴薯削完，皮連成長長一條沒有斷。'] },
              { t: '刷洗水槽', m: 10, clean: true, skill: { work: 1 }, msg: ['排水口的菜渣清乾淨，水流順了。'] }
            ] },
          { id: 'pk_board', n: '備料砧板檯', k: 'workbench', x: 222, code: 'RS-103', c: '#C8B090', c2: '#C8102E', desc: '紅色砧板切肉、綠色切菜、白色切熟食，不能混。',
            acts: [
              { t: '練刀工切絲', m: 20, skill: { cook: 2 }, game: { id: 'timing', label: '刀工節奏', verb: '下刀', rounds: 5, zone: 0.12, speed: 1.2 }, msg: ['洋蔥絲細到可以透光，阿峰拿去當範本。'] },
              { t: '做香草奶油醬', m: 20, need: { item: { 'ce.herb': 1, ingredient: 1 } }, take: { 'ce.herb': 1, ingredient: 1 }, give: { 'ce.herb_sauce': 1 }, skill: { cook: 2 }, msg: ['奶油拌進切碎的香草，再擠幾滴檸檬，裝成一小罐。'] }
            ] },
          { id: 'pk_stove', n: '醬汁爐', k: 'stove', x: 326, code: 'RS-104', c: '#8A8A90', c2: '#FF6A3A', desc: '小火慢慢收汁的爐子，旁邊永遠有一支試味道的湯匙。',
            dirt: true,
            acts: [
              { t: '把牛排升級成香草奶油牛排', m: 20, need: { item: { 'ce.steak': 1, 'ce.herb_sauce': 1 } }, take: { 'ce.steak': 1, 'ce.herb_sauce': 1 }, give: { 'ce.herb_steak': 1 }, skill: { cook: 2 }, msg: ['醬在牛排上慢慢融化，香草的味道整個衝上來。'] },
              { t: '熬高湯', m: 40, skill: { cook: 2 }, fx: { energy: -4 }, msg: ['骨頭先烤過再熬，湯色像琥珀。'] },
              { t: '刷洗爐台', m: 15, clean: true, skill: { work: 1 }, fx: { hygiene: -3 }, msg: ['爐架泡過熱水，焦垢一刷就掉。'] }
            ] },
          { id: 'pk_fridge', n: '走入式冷藏庫', k: 'fridge', x: 400, code: 'RS-105', c: '#D8E4EC', desc: '門很重，進去要記得帶上對講機。',
            acts: [
              { t: '盤點食材', m: 15, skill: { work: 1 }, msg: ['什麼放在哪一層，你都記起來了。'] },
              { t: '把先到的食材往前移', m: 10, skill: { work: 1 }, msg: ['標籤朝外，日期一眼就看得到。'] }
            ] },
          { id: 'pk_pot', n: '高湯鍋', k: 'pot', x: 460, code: 'RS-106', c: '#A0A0A8', desc: '從早上熬到晚上，沒有人敢關它的火。',
            acts: [
              { t: '試味道', m: 3, fx: { hunger: 3, mood: 2 }, skill: { cook: 1 }, msg: ['差一點點鹽，阿峰說你的舌頭很準。'] },
              { t: '撈渣過濾', m: 10, skill: { cook: 1 }, msg: ['濾過三次，湯清得看得到鍋底。'] }
            ] },
          { id: 'pk_pass', n: '出菜口', k: 'counter', x: 514, code: 'RS-107', c: '#B8B8C0', c2: '#C8102E', desc: '上面有一盞保溫燈，旁邊是叫菜鈴。',
            acts: [
              { t: '把香草醬交給主廚', m: 5, need: { item: { 'ce.herb_sauce': 1 } }, take: { 'ce.herb_sauce': 1 }, earn: 260, daily: 1, skill: { cook: 1 }, flag: { ce_chef_trust: 1 }, msg: ['賀主廚用小指沾了一點：「今晚的牛排就用這個。」還發了備料津貼。'] },
              { t: '幫忙出菜', m: 20, skill: { work: 1 }, fx: { energy: -3 }, game: { id: 'simon', pads: ['一桌', '三桌', '五桌', '包廂'], rounds: 5 }, msg: ['每一道菜都在最燙的時候送到對的桌。'] }
            ] },
          { id: 'pk_tool', n: '刀具牆', k: 'toolwall', x: 230, y: 40, code: 'RS-108', desc: '主廚刀、片刀、削皮刀，磁條吸著一整排。',
            acts: [
              { t: '磨刀', m: 15, skill: { cook: 1, craft: 1 }, msg: ['刀刃輕輕滑過番茄，皮自己就開了。'] },
              { t: '認識每一把刀', m: 5, skill: { cook: 1 }, msg: ['原來鋸齒刀是切麵包用的。'] }
            ] },
          { id: 'pk_white', n: '備料白板', k: 'whiteboard', x: 420, y: 36, code: 'RS-109', desc: '今晚幾桌、幾份牛排、誰過敏，都寫在上面。',
            acts: [
              { t: '看今晚訂位', m: 2, skill: { work: 1 }, msg: ['窗邊第三桌有一位客人不吃香菜。'] },
              { t: '寫備料清單', m: 5, skill: { work: 1 }, fx: { mood: 2 }, msg: ['洋蔥十顆、奶油兩條、香草「看窗台長多少」。'] }
            ] }
        ]
      },
      {
        id: 'cheflab', n: '主廚研發廚房', w: 680, sign: 'CHEF LAB',
        desc: '最裡面的小廚房，黑色石牆、一盞暖燈，賀主廚的新菜都是在這張桌子上誕生的。',
        need: { skill: { cook: 5 }, hint: '料理 Lv5 以上，主廚才放心讓你進研發廚房（可以先在備料廚房練刀工）' },
        theme: { wall: '#1C1C22', wall2: '#2C2C36', floor: 'stone', fc: '#3A3A44', trim: '#E6C36A', light: 'warm', deco: 'brick' },
        npc: [{ n: '蜜雪・甜點師', x: 320, hours: [12, 22], lines: ['舒芙蕾不等人，出爐三十秒內要上桌。', '蛋白打到拿起來尖尖的不會垂，就是好了。', '甜點是一餐的句點，要畫得漂亮。'] }],
        objs: [
          { id: 'rd_bench', n: '甜點工作檯', k: 'workbench', x: 60, code: 'RS-111', c: '#3A3A44', c2: '#FFE8F0', desc: '大理石檯面冰冰涼涼的，最適合做甜點。',
            acts: [
              { t: '打發蛋白霜', m: 15, need: { item: { ingredient: 1 } }, take: { ingredient: 1 }, give: { 'ce.meringue': 1 }, skill: { cook: 2 }, game: { id: 'rhythm', title: '打蛋器節拍', bpm: 126, len: 20, lanes: 3, pass: 50 }, msg: ['蛋白霜挺得像小山，倒過來都不會掉。'] },
              { t: '練習擠花', m: 15, skill: { cook: 1, art: 1 }, msg: ['擠出一排大小一樣的小水滴。'] }
            ] },
          { id: 'rd_oven', n: '石窯烤箱', k: 'oven', x: 164, code: 'RS-112', c: '#4A3A30', c2: '#FF8A3A', desc: '溫度計的指針穩穩停在一百九十度。',
            acts: [
              { t: '烤雲朵舒芙蕾', m: 20, need: { item: { 'ce.meringue': 1 } }, take: { 'ce.meringue': 1 }, give: { 'ce.souffle': 1 }, skill: { cook: 2 }, flag: { ce_souffle_made: 1 }, game: { id: 'timing', label: '出爐時機', verb: '開爐', rounds: 3, zone: 0.12, speed: 1, pass: 50 }, msg: ['舒芙蕾高高地膨出杯緣，表面是漂亮的金黃色。'] },
              { t: '預熱烤箱', m: 5, skill: { cook: 1 }, msg: ['先預熱，是所有烘焙的第一步。'] }
            ] },
          { id: 'rd_table', n: '主廚試菜桌', k: 'table', x: 224, w: 90, code: 'RS-113', c: '#2C2C36', c2: '#E6C36A', desc: '每一道新菜上菜單之前，都要先過這張桌子。',
            acts: [
              { t: '請主廚試吃你的舒芙蕾', m: 10, need: { flag: 'ce_souffle_made', item: { 'ce.souffle': 1 }, hint: '要先用石窯烤箱親手烤出一份舒芙蕾' }, take: { 'ce.souffle': 1 }, skill: { cook: 1 }, flag: { ce_chef_ok: 1 }, fx: { mood: 12 }, ex: 'happy', msg: ['賀主廚吃了一口，沉默三秒：「下次新菜會議，你也來。」'] },
              { t: '參加新菜命名會議', m: 30, need: { flag: 'ce_chef_ok', hint: '舒芙蕾要先通過主廚試吃' }, earn: 500, daily: 1, skill: { cook: 2, biz: 1 },
                game: { id: 'craft', name: '本季新菜', order: false, steps: [['主角食材', ['春筍', '干貝', '南瓜']], ['做法', ['炙燒', '低溫慢煮', '酥炸']], ['醬汁', ['柚子', '焦化奶油', '味噌']]] },
                msg: ['你提的組合被寫上了下一季的菜單，主廚發了研發獎金。'] }
            ] },
          { id: 'rd_fridge', n: '熟成櫃', k: 'fridge', x: 330, code: 'RS-114', c: '#3A2A2A', c2: '#C86A5A', desc: '玻璃門裡掛著熟成中的牛肉，每一塊都有日期牌。',
            acts: [
              { t: '看熟成進度', m: 3, skill: { cook: 1 }, msg: ['第二十一天的那塊，顏色最深。'] },
              { t: '幫肉翻面', m: 10, skill: { cook: 1, work: 1 }, msg: ['戴上手套，每一塊都轉半圈。'] }
            ] },
          { id: 'rd_stove', n: '研發爐台', k: 'stove', x: 392, code: 'RS-115', c: '#6A6A70', c2: '#FF6A3A', desc: '只有一口爐，但全餐廳最好的鍋都在這裡。',
            dirt: true,
            acts: [
              { t: '試做新醬汁', m: 30, need: { flag: 'ce_chef_trust', hint: '先把親手做的香草奶油醬交到備料廚房的出菜口，讓主廚過目' }, skill: { cook: 3 }, fx: { energy: -5 }, msg: ['失敗兩次，第三次的味道連自己都嚇一跳。'] },
              { t: '刷洗研發爐台', m: 15, clean: true, skill: { work: 1 }, fx: { hygiene: -3 }, msg: ['主廚說，乾淨的爐台才做得出乾淨的味道。'] }
            ] },
          { id: 'rd_cabinet', n: '食譜筆記櫃', k: 'cabinet', x: 468, code: 'RS-116', c: '#4A3A30', desc: '主廚二十年的筆記本，書脊上寫著年份。',
            acts: [
              { t: '讀主廚手稿', m: 20, skill: { cook: 1, read: 1 }, msg: ['第一本的第一頁寫著：「今天的蛋又煎焦了。」'] },
              { t: '料理科學問答', m: 15, skill: { cook: 2, read: 1 },
                game: { id: 'quiz', pick: 4, qs: [
                  ['在一般平地，水煮滾時大約是攝氏幾度？', ['100 度', '50 度', '200 度'], 0],
                  ['打發蛋白時，碗裡最不能有什麼？', ['空氣', '油脂', '糖'], 1],
                  ['牛排煎好後「靜置」幾分鐘，是為了？', ['讓肉汁重新分布，不會一切就流光', '讓它變冷', '讓顏色變白'], 0],
                  ['麵包麵團會膨脹，是因為酵母產生了？', ['氧氣', '二氧化碳', '氮氣'], 1],
                  ['煎肉表面變成褐色、產生香氣，主要是哪一種反應？', ['結冰', '光合作用', '梅納反應'], 2],
                  ['煮義大利麵時在水裡加鹽，主要是為了？', ['讓麵變長', '讓水變藍', '讓麵條本身有味道'], 2]
                ] }, msg: ['蜜雪說：「懂原理的人，食譜壞了也救得回來。」'] }
            ] },
          { id: 'rd_sink', n: '研發廚房水槽', k: 'sink', x: 542, code: 'RS-117', c: '#8A8A90', desc: '旁邊掛著一排擦得發亮的銅鍋。',
            acts: [
              { t: '洗手', m: 3, fx: { hygiene: 3 }, msg: ['進研發廚房，手要比平常多洗十秒。'] },
              { t: '清洗模具', m: 10, skill: { work: 1 }, msg: ['舒芙蕾杯一個一個擦乾倒扣。'] }
            ] },
          { id: 'rd_shelf', n: '香料牆架', k: 'wshelf', x: 80, y: 56, code: 'RS-118', c: '#4A3A30', desc: '幾十個小玻璃罐，標籤是主廚親手寫的。',
            acts: [
              { t: '聞香料', m: 5, skill: { cook: 1 }, msg: ['肉桂、八角、小茴香，鼻子上了一堂課。'] },
              { t: '背香料搭配表', m: 15, skill: { cook: 1 }, msg: ['哪種香料配哪種食材，你都配對了。'] }
            ] },
          { id: 'rd_chalk', n: '研發進度黑板', k: 'chalkboard', x: 300, y: 40, code: 'RS-119', desc: '上面寫著下一季要試的十二道菜，已經劃掉五道。',
            acts: [
              { t: '看研發清單', m: 3, skill: { cook: 1 }, msg: ['第七道旁邊畫了三個問號。'] },
              { t: '寫下一個靈感', m: 5, fx: { mood: 3 }, skill: { art: 1 }, msg: ['你寫：「烤玉米口味的濃湯？」主廚沒有擦掉。'] }
            ] }
        ]
      }
    ],
    observatory: [
      {
        id: 'starhall', n: '星象展示廳', w: 720, sign: 'STAR HALL',
        desc: '展望台往內走是一間暗暗的圓廳，天花板投影著整片星空，躺椅上的人都安靜地仰著頭。',
        theme: { wall: '#0C1024', wall2: '#181E3C', floor: 'carpet', fc: '#1E2448', trim: '#B28CFF', light: 'dim', deco: 'plain' },
        npc: [{ n: '宇晴・天文解說員', x: 330, hours: [10, 23], lines: ['星星一直都在，只是白天太亮看不見。', '上過觀星課就能借星圖，晚上帶去塔頂甲板。', '找星座的訣竅是：先找最亮的那一顆。'] }],
        objs: [
          { id: 'pn_podium', n: '觀星課講台', k: 'podium', x: 60, code: 'OB-101', c: '#181E3C', c2: '#B28CFF', desc: '講台上有一支會發綠光的指星筆。',
            acts: [
              { t: '上觀星入門課', m: 30, skill: { read: 2 }, flag: { ce_star_class: 1 },
                game: { id: 'quiz', pick: 5, pass: 60, qs: [
                  ['離地球最近的恆星是？', ['北極星', '太陽', '月亮'], 1],
                  ['在北半球，北極星可以幫我們找到哪個方向？', ['西方', '南方', '北方'], 2],
                  ['太陽系裡最大的行星是？', ['木星', '地球', '火星'], 0],
                  ['流星其實是什麼？', ['星星掉下來', '太空中的小碎屑衝進大氣層燃燒發光', '飛機的燈'], 1],
                  ['「光年」是什麼的單位？', ['距離', '時間', '亮度'], 0],
                  ['「夏季大三角」是織女星、牛郎星和哪一顆星？', ['天狼星', '天津四', '北極星'], 1],
                  ['月亮繞地球一圈大約要多久？', ['大約一個月', '一天', '一年'], 0]
                ] }, msg: ['宇晴在你的學員卡上蓋了一顆星星：「可以借星圖了。」'] },
              { t: '聽星座故事', m: 15, fx: { mood: 6 }, skill: { read: 1 }, msg: ['牛郎和織女中間隔著的，就是銀河。'] }
            ] },
          { id: 'pn_case', n: '隕石展示櫃', k: 'case', x: 114, code: 'OB-102', c: '#2A3050', c2: '#B28CFF', desc: '一顆拳頭大的黑色石頭，比看起來重很多。',
            acts: [
              { t: '看隕石說明', m: 5, skill: { read: 1 }, msg: ['它在太空裡飄了四十幾億年，才掉到地球上。'] },
              { t: '摸摸可觸摸的隕石', m: 2, fx: { mood: 4 }, msg: ['冰冰的、滑滑的，摸到了來自太空的東西。'] }
            ] },
          { id: 'pn_cabinet', n: '星圖出借櫃', k: 'cabinet', x: 200, code: 'OB-103', c: '#181E3C', c2: '#FFD86B', desc: '每天晚上的星圖都不一樣，抽屜上寫著日期。',
            acts: [
              { t: '借今晚的星圖', m: 3, need: { flag: 'ce_star_class', hint: '先上完觀星入門課' }, give: { 'ce.star_chart': 1 }, daily: 1, msg: ['一張會轉的圓盤星圖，對好日期和時間就能用。'] },
              { t: '交回觀測照片', m: 5, need: { item: { 'ce.star_photo': 1 } }, take: { 'ce.star_photo': 1 }, give: { 'ce.star_badge': 1 }, flag: { ce_stargazer: 1 }, fx: { mood: 10 }, ex: 'happy', msg: ['宇晴把你的照片貼上展示牆，再給你一枚徽章：「歡迎加入觀星員。」'] }
            ] },
          { id: 'pn_model', n: '太陽系模型桌', k: 'table', x: 276, w: 100, code: 'OB-104', c: '#2A3050', c2: '#FFB86B', desc: '八顆行星繞著中間的燈泡慢慢轉。',
            acts: [
              { t: '轉動行星', m: 5, fx: { mood: 3 }, skill: { read: 1 }, msg: ['水星跑最快，海王星幾乎不動。'] },
              { t: '行星分類', m: 10, skill: { read: 2 },
                game: { id: 'sort', bins: ['岩石行星', '氣體巨行星', '冰巨行星'], n: 8, items: [['水星', 0], ['金星', 0], ['地球', 0], ['火星', 0], ['木星', 1], ['土星', 1], ['天王星', 2], ['海王星', 2]] },
                msg: ['八顆行星都站對隊伍了。'] }
            ] },
          { id: 'pn_robot', n: '導覽機器人「星寶」', k: 'robot', x: 392, code: 'OB-105', c: '#B28CFF', desc: '頭上頂著一顆會發光的小土星。',
            acts: [
              { t: '問它一個問題', m: 5, skill: { read: 1 }, fx: { mood: 3 }, msg: ['你問星星有幾顆，它說：「比全世界沙灘上的沙子還多。」'] },
              { t: '跟它猜拳', m: 3, fx: { mood: 4 }, ex: 'laugh', msg: ['它只會出石頭，因為它的手是圓的。'] }
            ] },
          { id: 'pn_chair', n: '躺式觀星椅', k: 'deckchair', x: 444, code: 'OB-106', c: '#2A3050', desc: '一躺下去，整片星空就在眼前。',
            acts: [
              { t: '躺著看星空投影', m: 20, fx: { energy: 8, mood: 6 }, msg: ['星星慢慢轉，你也慢慢放鬆。'] },
              { t: '閉眼聽解說', m: 15, fx: { energy: 6 }, skill: { read: 1 }, msg: ['宇晴的聲音很輕：「現在頭頂上的是天琴座……」'] }
            ] },
          { id: 'pn_tv', n: '太空紀錄片電視', k: 'tv', x: 520, code: 'OB-107', c: '#181E3C', desc: '循環播放城市天文台自己拍的短片。',
            acts: [
              { t: '看紀錄片', m: 20, skill: { read: 1 }, fx: { mood: 4 }, msg: ['這集講的是月球的背面。'] },
              { t: '臨摹星雲照片', m: 15, skill: { art: 1 }, fx: { mood: 3 }, msg: ['用粉彩一層一層疊，紙上出現一團玫瑰色的雲。'] }
            ] },
          { id: 'pn_dome', n: '星空投影穹頂', k: 'screen', x: 230, y: 40, w: 240, h: 100, txt: 'STARS', code: 'OB-108', c: '#B28CFF', desc: '可以切換不同季節的夜空。',
            states: ['夏季星空', '冬季星空'],
            acts: [
              { t: '切換季節', m: 1, set: 'toggle', msg: ['星空轉到了冬天。', '星空回到夏天。'] },
              { t: '找夏季大三角', m: 15, need: { state: 0 }, skill: { read: 1 }, fx: { mood: 6 }, msg: ['三顆亮星連起來，中間是淡淡的銀河。'] },
              { t: '找冬季的獵戶座', m: 15, need: { state: 1 }, skill: { read: 1 }, fx: { mood: 6 }, msg: ['腰帶上三顆星排成一直線，一下就找到了。'] }
            ] },
          { id: 'pn_poster', n: '月相海報', k: 'poster', x: 560, y: 50, code: 'OB-109', c: '#FFE8A0', desc: '從新月到滿月，再回到新月。',
            acts: [
              { t: '認識月相', m: 5, skill: { read: 1 }, msg: ['上弦月像英文字母 D，下弦月反過來。'] },
              { t: '畫一輪月相', m: 10, skill: { read: 1, art: 1 }, msg: ['從新月畫到滿月再畫回來，一共八個月亮。'] }
            ] }
        ]
      },
      {
        id: 'skydeck', n: '塔頂戶外甲板', w: 720, sign: 'SKY DECK',
        desc: '推開一扇厚重的鐵門，風一下子灌進來。這裡沒有玻璃，只有圍欄、天空，和整座城市的聲音。',
        need: { flag: 'ce_sky_in', hint: '先在入口閘門買票、刷票上過展望台，才能再往上走到戶外甲板' },
        theme: { floor: 'metal', fc: '#4A566E', trim: '#8FE3FF', light: 'cool', outdoor: true },
        npc: [{ n: '風哥・甲板安全員', x: 250, hours: [10, 24], lines: ['帽子、手機抓好，風不會還你。', '晚上七點以後，望遠鏡才看得到星星。', '這座塔以前是氣象站，風速牌就是那時候留下來的。'] }],
        objs: [
          { id: 'dk_stairs', n: '通往甲板的鐵梯', k: 'stairs', x: 60, code: 'OB-111', c: '#6A7890', desc: '扶手上掛著一排安全扣。',
            acts: [
              { t: '扣上安全扣', m: 3, fx: { mood: 2 }, flag: { ce_deck_safe: 1 }, msg: ['喀一聲扣好，風哥比了個 OK。'] },
              { t: '上下鐵梯當運動', m: 10, skill: { sport: 1 }, fx: { energy: -3 }, msg: ['在八十八樓爬樓梯，連喘氣都覺得比較高級。'] }
            ] },
          { id: 'dk_scope', n: '天文望遠鏡', k: 'telescope', x: 154, w: 44, h: 84, code: 'OB-112', c: '#C8D0E0', c2: '#8FE3FF', desc: '比展望台那支大一號，鏡筒上貼著「請勿對著太陽」。',
            acts: [
              { t: '照星圖找星座', m: 25, need: { item: { 'ce.star_chart': 1 }, hour: [19, 24] }, take: { 'ce.star_chart': 1 }, give: { 'ce.star_photo': 1 }, skill: { photo: 2, read: 1 }, ex: 'think', game: { id: 'timing', label: '追星對焦', verb: '鎖定', rounds: 4, zone: 0.12, speed: 1.1, pass: 50 }, msg: ['你照著星圖找到了那個星座，還透過目鏡拍下一張照片。拿回星象展示廳交給宇晴吧。'] },
              { t: '白天看遠山', m: 10, need: { hour: [10, 18] }, fx: { mood: 6 }, skill: { photo: 1 }, msg: ['山稜線上有一座小小的電塔，原來那麼遠也看得到。'] }
            ] },
          { id: 'dk_fence', n: '甲板圍欄', k: 'fence', x: 212, code: 'OB-113', c: '#8FE3FF', desc: '比人還高，縫隙剛好可以伸出一支相機鏡頭。',
            acts: [
              { t: '迎風大喊', m: 5, need: { flag: 'ce_deck_safe', hint: '先在鐵梯那裡扣上安全扣' }, fx: { mood: 6 }, ex: 'laugh', msg: ['「我——今——天——很——棒——！」聲音一下就被風帶走了。'] },
              { t: '靠著圍欄看全城', m: 10, fx: { mood: 8 }, msg: ['沒有玻璃擋著，城市的聲音小小地傳上來。'] }
            ] },
          { id: 'dk_tent', n: '觀星帳', k: 'tent', x: 316, code: 'OB-114', c: '#3A4A8A', c2: '#FFD86B', desc: '固定在甲板上的防風帳，裡面有睡墊和一盞小紅燈。',
            acts: [
              { t: '鑽進去躲風', m: 15, fx: { energy: 8, mood: 4 }, msg: ['帳子被風吹得鼓鼓的，裡面卻很安靜。'] },
              { t: '塔頂夜宿體驗', m: 60, need: { hour: [20, 24] }, cost: 200, fx: { energy: 20, mood: 12 }, ex: 'sleepy', msg: ['拉開帳頂的小窗，躺著就能看到星星。'] }
            ] },
          { id: 'dk_lamp', n: '航空警示燈', k: 'lamp', x: 440, code: 'OB-115', c: '#FF4A3A', desc: '塔頂的紅燈，提醒飛機這裡有一座高塔。',
            acts: [
              { t: '看紅燈閃爍', m: 3, fx: { mood: 2 }, msg: ['亮、滅、亮、滅，像城市的心跳。'] },
              { t: '記住閃燈的節奏', m: 10, skill: { read: 1 }, game: { id: 'simon', pads: ['短閃', '長閃', '雙閃', '熄滅'], rounds: 5 }, msg: ['你把一整輪的閃法都背下來了。'] }
            ] },
          { id: 'dk_stamp', n: '塔頂限定章台', k: 'kiosk', x: 470, txt: 'TOP', code: 'OB-116', c: '#E6C36A', desc: '只有走到戶外甲板的人才蓋得到的第二顆章。',
            acts: [
              { t: '蓋塔頂限定章', m: 2, need: { flag: 'ce_sky_stamp', hint: '先在展望台的登頂紀念章台蓋過第一顆章' }, fx: { mood: 6 }, flag: { ce_sky_stamp2: 1 }, msg: ['金色的章，圖案是塔尖和一顆星。'] },
              { t: '兌換雙章紀念別針', m: 3, need: { flag: 'ce_sky_stamp2', noflag: 'ce_sky_gift', hint: '要先集滿展望台和塔頂兩顆章' }, give: { 'ce.sky_pin': 1 }, flag: { ce_sky_gift: 1 }, daily: 1, fx: { mood: 8 }, msg: ['機器吐出一枚小別針，背面刻著「88F+」。'] }
            ] },
          { id: 'dk_chair', n: '防風躺椅', k: 'deckchair', x: 520, code: 'OB-117', c: '#5A6A8A', desc: '椅腳鎖在甲板上，毯子也用扣環扣著。',
            acts: [
              { t: '看日落', m: 30, need: { hour: [16, 19] }, fx: { mood: 14 }, msg: ['太陽沉下去的那一刻，整個甲板的人都安靜了。'] },
              { t: '配咖啡看雲', m: 15, need: { item: { 'ce.coffee': 1 } }, take: { 'ce.coffee': 1 }, fx: { energy: 10, mood: 8 }, msg: ['咖啡的熱氣一下就被風吹散，要喝快一點。'] }
            ] },
          { id: 'dk_wind', n: '風速告示牌', k: 'sign', x: 596, txt: 'WIND 3', code: 'OB-118', c: '#8FE3FF', desc: '氣象站時代留下來的，旁邊的風杯還在轉。',
            acts: [
              { t: '讀今天的風速', m: 2, skill: { read: 1 }, msg: ['三級風，樹葉會搖、旗子會飄。'] },
              { t: '幫忙記錄氣象', m: 10, skill: { read: 1, work: 1 }, msg: ['溫度、濕度、風向，填進那本從氣象站時代用到現在的紀錄簿。'] }
            ] }
        ]
      }
    ]
  }
});
