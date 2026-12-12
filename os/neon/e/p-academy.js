/* 新霓市・學院區（academy）場所資料包：大學城、鐘樓，以及瀾核科技園區
   格式：docs/neon-city/entry-venues.md */
(window.NEON_PACKS = window.NEON_PACKS || []).push({
  did: 'academy',
  items: {
    'ac.book': { n: '借閱書《潮汐與星圖》' },
    'ac.notes': { n: '課堂筆記' },
    'ac.transcript': { n: '期中考成績單' },
    'ac.coffee': { n: '罐裝黑咖啡', eat: { energy: 12, mood: 2 } },
    'ac.melonbread': { n: '菠蘿麵包', eat: { hunger: 14, mood: 4 } },
    'ac.eggcake': { n: '鐘樓雞蛋糕', eat: { hunger: 10, mood: 6 } },
    'ac.bento': { n: '食堂雞腿便當', eat: { hunger: 32, mood: 5 } },
    'ac.leaf': { n: '楓葉書籤' },
    'ac.sketch': { n: '靜物素描' },
    'ac.paints': { n: '十二色水彩組' },
    'ac.flashcards': { n: '雙語單字卡' },
    'ac.paper': { n: '研究成果報告' },
    'ac.demo': { n: '《貓咪送信員》試玩版' },
    'ac.earbuds': { n: '無線降噪耳機' },
    'ac.powerbank': { n: '行動電源' },
    'ac.parts': { n: '電腦零件組' },
    'ac.pc': { n: '自組桌上型電腦' },
    'ac.figure': { n: '機器人小公仔' },
    'ac.vrpass': { n: '全息 VR 體驗券' }
  },
  venues: [
    /* ── 中央圖書館 ── */
    { id: 'lib', n: '中央圖書館', en: 'CENTRAL LIBRARY', sub: '查館藏、借書還書、自習與讀書會', desc: '挑高的木頭書架一路延伸到天花板，空氣裡有舊紙張和咖啡的味道。', open: [8, 22], w: 760,
      theme: { wall: '#5A4632', wall2: '#3E2F22', floor: 'wood', fc: '#8A6A48', trim: '#C9A46A', light: 'warm', deco: 'wood' }, sign: 'LIBRARY',
      npc: [{ n: '溫書嵐・館員', x: 300, lines: ['借書請到櫃檯，還書也是喔。', '常來還書的人，我可以幫你申請珍本室。', '珍本室裡有一張很奇怪的海堤舊地圖，你有興趣嗎？'], hours: [8, 22] }],
      objs: [
        { id: 'catalog', n: '館藏查詢機', k: 'kiosk', x: 20, c: '#2E4A5E', c2: '#9FD3E8', code: 'LB-001', desc: '輸入關鍵字就能找到書在哪一排。',
          acts: [
            { t: '查詢館藏', m: 15, skill: { read: 1 }, game: { id: 'sort', bins: ['文學', '自然科學', '歷史地理', '藝術'], items: [['長篇小說', 0], ['現代詩集', 0], ['散文選', 0], ['天文圖鑑', 1], ['昆蟲觀察手冊', 1], ['化學入門', 1], ['臺灣地理誌', 2], ['世界古文明', 2], ['港口城市史', 2], ['水彩技法', 3], ['建築攝影集', 3], ['西洋美術史', 3]], n: 8 }, msg: ['每本書都找到了正確的分類號。', '你已經能背出一半的分類號了。'] },
            { t: '預約熱門書', m: 5, flag: { ac_lib_reserve: 1 }, msg: ['排在第三位，到書會傳訊息通知你。', '預約成功，櫃檯會幫你保留三天。'] }
          ] },
        { id: 'shelf_lit', n: '文學書櫃', k: 'bookcase', x: 80, c: '#6B4A2E', c2: '#D8C7A0', code: 'LB-010', desc: '小說、詩集和散文，書背被翻得有點軟了。',
          acts: [
            { t: '隨手翻閱', m: 30, fx: { mood: 4 }, skill: { read: 1 }, msg: ['讀到一句很喜歡的話，抄在手心。', '一不小心就讀完了一整章。'] },
            { t: '借閱《潮汐與星圖》', m: 10, give: { 'ac.book': 1 }, daily: 1, msg: ['把書夾在手臂下，記得要拿去櫃檯還。', '借書期限兩週，書頁裡夾著一張舊的借書卡。'] }
          ] },
        { id: 'shelf_sci', n: '自然科學書櫃', k: 'bookcase', x: 170, c: '#3F5A48', c2: '#C8D8B0', code: 'LB-020', desc: '從星星到細菌，什麼都有。',
          acts: [
            { t: '查找參考書', m: 45, fx: { energy: -4 }, skill: { read: 2 }, msg: ['找到報告要用的三本參考書。', '在角落發現一本整理得超清楚的講義。'] },
            { t: '抄寫重點', m: 30, give: { 'ac.notes': 1 }, daily: 1, skill: { read: 1 }, msg: ['整理出一份彩色筆記。', '筆記寫得比課本還好懂。'] }
          ] },
        { id: 'counter', n: '借還書櫃檯', k: 'counter', x: 270, c: '#7A5A3A', c2: '#E8D8B8', code: 'LB-030', desc: '還書箱旁邊放著一隻打瞌睡的布偶貓。',
          acts: [
            { t: '歸還借閱書', m: 5, take: { 'ac.book': 1 }, flag: { ac_lib_return: 1 }, skill: { read: 1 }, msg: ['館員「咚」地蓋了還書章：準時歸還，謝謝！', '還書成功，借閱紀錄多了一顆星。'], ex: 'smile' },
            { t: '申請珍本室閱覽', m: 10, need: { flag: 'ac_lib_return' }, flag: { ac_lib_rare_ok: 1 }, msg: ['館員看了你的借閱紀錄，遞給你一張珍本室通行卡。', '「準時還書的人最值得信任。」'] }
          ] },
        { id: 'desk', n: '自習桌', k: 'desk', x: 380, c: '#6A4E34', c2: '#F2D58A', code: 'LB-040', desc: '每張桌子都有一盞綠色檯燈。',
          acts: [
            { t: '專心自習', m: 120, fx: { energy: -12 }, skill: { read: 3 }, msg: ['兩個小時一下就過去了。', '寫滿了三頁練習題。'], ex: 'think' },
            { t: '讀借來的書', m: 60, need: { item: { 'ac.book': 1 } }, fx: { mood: 6 }, skill: { read: 2 }, msg: ['《潮汐與星圖》說，海堤外的燈塔曾經是船的星星。', '讀到守燈人的那一章，有點想去海邊。'] },
            { t: '讀書會小考', m: 20, skill: { read: 2 }, game: { id: 'quiz', qs: [
          ['「一寸光陰一寸金」想說的是什麼？', ['時間很寶貴', '黃金很便宜', '要多存錢'], 0],
          ['成語「守株待兔」比喻什麼？', ['勤勞努力', '不知變通、想不勞而獲', '很會打獵'], 1],
          ['書背上的 ISBN 是什麼？', ['國際標準書號', '出版社電話', '圖書館座位號'], 0],
          ['杜威十進分類法把圖書分成幾大類？', ['5 類', '10 類', '26 類'], 1],
          ['《西遊記》裡，唐三藏的大徒弟是誰？', ['豬八戒', '沙悟淨', '孫悟空'], 2],
          ['標點符號「；」叫做什麼？', ['分號', '冒號', '頓號'], 0],
          ['「三人行，必有我師」出自哪一本書？', ['論語', '詩經', '史記'], 0]
        ], pick: 4 }, msg: ['讀書會的大家為你鼓掌。', '有一題猶豫了很久，還好答對了。'] }
          ] },
        { id: 'chair', n: '窗邊閱讀椅', k: 'chair', x: 470, c: '#8A3A3A', code: 'LB-041', desc: '陽光剛好照在扶手上的位置。',
          acts: [
            { t: '小睡一下', m: 30, fx: { energy: 10 }, msg: ['趴著睡了半小時，臉上印了書頁的痕跡。', '醒來時陽光移到了另一邊。'], ex: 'sleepy' },
            { t: '望著窗外發呆', m: 15, fx: { mood: 4 }, msg: ['鐘樓的指針慢慢走著。', '一群學生抱著畫板經過。'] }
          ] },
        { id: 'rare', n: '珍本室書櫃', k: 'bookcase', x: 520, c: '#3A2A22', c2: '#B89060', code: 'LB-050', desc: '玻璃門後面放著手抄本和舊地圖。',
          acts: [
            { t: '閱覽手繪古地圖', m: 60, need: { flag: 'ac_lib_rare_ok' }, skill: { read: 3 }, flag: { ac_lib_oldmap: 1 }, msg: ['地圖的海堤外畫著一座沒有名字的車站，只標了一個「0」。', '古地圖上有一條灰色的線，從海堤一路通往地底。'], ex: 'think' },
            { t: '修補破損書頁', m: 40, need: { flag: 'ac_lib_rare_ok' }, skill: { craft: 2 }, game: { id: 'puzzle', title: '修補書頁' }, msg: ['碎片拼回原位，字又能讀了。', '館員說你的手比他還穩。'] }
          ] },
        { id: 'vending', n: '咖啡販賣機', k: 'vending', x: 620, c: '#2C3E50', c2: '#E6B35A', code: 'LB-060', desc: '只能在大廳喝，不能帶進書區。',
          acts: [
            { t: '買罐裝黑咖啡', m: 2, cost: 55, give: { 'ac.coffee': 1 }, msg: ['「喀咚」一聲，罐子還冰冰的。', '期末考季的必需品。'] },
            { t: '買熱可可', m: 5, cost: 45, fx: { mood: 5, hunger: 3 }, msg: ['甜甜的，手也暖了。', '杯子上印著圖書館的貓。'] }
          ] },
        { id: 'window', n: '拱形窗', k: 'window', x: 140, y: 30, c: '#BFE0F0', code: 'LB-070', desc: '從這裡看得到鐘樓。',
          acts: [
            { t: '打開窗透氣', m: 2, fx: { mood: 3 }, msg: ['風把書頁吹得沙沙響。', '聞得到廣場上雞蛋糕的香味。'] },
            { t: '對著鐘樓對錶', m: 3, flag: { ac_watch_sync: 1 }, msg: ['手錶慢了兩分鐘，調好了。', '鐘樓剛好敲了一下。'] }
          ] }
      ] },

    /* ── 鐘樓廣場 ── */
    { id: 'clock', n: '鐘樓廣場', en: 'CLOCK TOWER PLAZA', sub: '鐘樓、噴水池、社團攤位與觀星', desc: '紅磚鐘樓是學院區的地標，整點會敲出一段很老的旋律。', open: [0, 24], w: 800,
      theme: { floor: 'stone', fc: '#9A8E80', trim: '#6E6256', light: 'warm', outdoor: true },
      npc: [{ n: '梁伯・鐘樓守護人', x: 300, lines: ['這座鐘走了九十年，從來沒停過。', '想上去看看的話，白天來找我。', '天氣好的時候，從頂樓看得到海堤的燈塔。'], hours: [9, 18] }, { n: '小萩・觀星社社長', x: 600, lines: ['晚上來，望遠鏡借你用！', '今天的月亮很圓，適合看坑洞。'], hours: [19, 24] }],
      objs: [
        { id: 'tree', n: '老楓樹', k: 'tree', x: 10, c: '#B8502E', c2: '#5A3A22', code: 'CT-001', desc: '秋天時整棵樹都是紅的。',
          acts: [
            { t: '在樹下乘涼', m: 20, fx: { mood: 5, energy: 4 }, msg: ['樹影在地上晃來晃去。', '一片葉子剛好落在你頭上。'] },
            { t: '撿楓葉做書籤', m: 10, give: { 'ac.leaf': 1 }, daily: 1, skill: { craft: 1 }, msg: ['挑到一片形狀完美的楓葉。', '夾進書裡，壓個幾天就好了。'] }
          ] },
        { id: 'fountain', n: '許願噴水池', k: 'fountain', x: 90, c: '#7FA6B8', c2: '#D8D0C0', code: 'CT-010', desc: '傳說考試前投硬幣會比較順利。',
          acts: [
            { t: '投硬幣許願', m: 3, cost: 10, fx: { mood: 4 }, msg: ['硬幣在水底閃了一下。', '許了一個不能說出來的願望。'] },
            { t: '洗把臉', m: 5, fx: { hygiene: 6, energy: 3 }, msg: ['冰涼的水讓人清醒。', '順便把手上的墨水洗掉了。'] }
          ] },
        { id: 'flowers', n: '校徽花圃', k: 'flowers', x: 215, c: '#E8C040', c2: '#4A7A3A', code: 'CT-020', desc: '用金盞花排出大學的校徽。',
          acts: [
            { t: '拍花圃', m: 10, skill: { photo: 1 }, fx: { mood: 3 }, msg: ['從上面拍，校徽排得剛剛好。', '一隻蜜蜂入鏡了。'] },
            { t: '幫園藝社拔草', m: 40, earn: 80, daily: 1, fx: { energy: -6 }, skill: { garden: 2 }, msg: ['園藝社給了你一點零用錢和一杯青草茶。', '拔完草，校徽又清楚了。'] }
          ] },
        { id: 'tower', n: '紅磚鐘樓', k: 'clocktower', x: 320, w: 70, h: 210, c: '#9A4A3A', c2: '#E8D8A8', code: 'CT-030', desc: '四面都有鐘面，頂樓掛著一口青銅鐘。',
          acts: [
            { t: '聽整點鐘聲', m: 10, fx: { mood: 6 }, msg: ['「噹——」聲音傳得好遠。', '鴿子一起飛了起來。'] },
            { t: '登上鐘樓頂', m: 45, need: { hour: [10, 17] }, fx: { energy: -8, mood: 12 }, flag: { ac_clock_top: 1 }, msg: ['整座城盡收眼底，海堤那邊的燈塔小小的。', '風很大，梁伯說這裡是城裡最安靜的地方。'], ex: 'happy' },
            { t: '幫忙敲鐘', m: 15, need: { flag: 'ac_clock_top' }, skill: { music: 1 }, game: { id: 'timing', label: '敲鐘', verb: '敲！', rounds: 3, zone: 0.15, speed: 1 }, msg: ['三聲鐘響分毫不差，梁伯點頭。', '整座廣場都聽到你敲的鐘。'] }
          ] },
        { id: 'bench', n: '鐘樓下長椅', k: 'bench', x: 420, c: '#6A4A30', code: 'CT-040', desc: '學生最愛的約讀地點。',
          acts: [
            { t: '坐著看書', m: 60, skill: { read: 2 }, fx: { mood: 3 }, msg: ['鐘聲成了最好的計時器。', '讀完一章剛好整點。'] },
            { t: '小憩一下', m: 30, fx: { energy: 8 }, msg: ['陽光暖暖的，差點睡著。', '醒來時旁邊多了一隻鴿子。'], ex: 'sleepy' },
            { t: '餵鴿子', m: 10, take: { 'ac.melonbread': 1 }, fx: { mood: 10 }, msg: ['一群鴿子圍了過來。', '最胖的那隻吃最多。'], ex: 'laugh' }
          ] },
        { id: 'board', n: '社團公告板', k: 'board', x: 530, c: '#5A6A7A', c2: '#F0E8D0', code: 'CT-050', desc: '貼滿了社團招募和演講海報。',
          acts: [
            { t: '看社團招募', m: 10, flag: { ac_club_seen: 1 }, fx: { mood: 2 }, msg: ['桌遊社、天文社、料理研究社……都想去。', '有一張寫著「灰線研究會：招募對舊車站有興趣的人」。'] },
            { t: '幫忙發傳單', m: 60, earn: 200, daily: 1, fx: { energy: -8 }, skill: { biz: 1 }, msg: ['一小時發完兩百張。', '有人看完傳單就去報名了。'] }
          ] },
        { id: 'scope', n: '觀星社望遠鏡', k: 'telescope', x: 620, c: '#3A4A6A', code: 'CT-060', desc: '觀星社每晚都會架在這裡。',
          acts: [
            { t: '晚上觀星', m: 40, need: { hour: [19, 24] }, fx: { mood: 8 }, skill: { read: 2 }, msg: ['看到了土星的環！', '小萩教你找北極星。'], ex: 'happy' },
            { t: '白天看鐘樓細節', m: 10, need: { hour: [6, 18] }, skill: { art: 1 }, msg: ['鐘面上刻著小小的星座圖案。', '發現指針上停著一隻麻雀。'] }
          ] },
        { id: 'cart', n: '雞蛋糕推車', k: 'cart', x: 700, c: '#D8A040', c2: '#7A4A2A', code: 'CT-070', desc: '鐘樓造型的雞蛋糕，一袋六個。',
          acts: [
            { t: '買雞蛋糕', m: 5, cost: 60, give: { 'ac.eggcake': 1 }, msg: ['熱騰騰的，有奶油的香味。', '老闆多送了一個烤焦的。'] },
            { t: '幫老闆顧攤', m: 60, earn: 150, daily: 1, skill: { biz: 1 }, game: { id: 'cashier', goods: [['原味雞蛋糕', 60], ['巧克力雞蛋糕', 70], ['菠蘿麵包', 45], ['紅茶', 30], ['豆漿', 25]], customers: 3 }, msg: ['下課時間的人潮都撐過去了。', '老闆說你很有做生意的天分。'] }
          ] }
      ] },

    /* ── 青葉大學教室 ── */
    { id: 'classroom', n: '青葉大學教室', en: 'AOBA UNIV. ROOM 301', sub: '旁聽通識課、抄筆記、期中考', desc: '階梯教室的黑板上還留著上一堂課的公式。', open: [8, 21], w: 720,
      theme: { wall: '#DCE4DA', wall2: '#9AAE9A', floor: 'wood', fc: '#A88A62', trim: '#4A5A4A', light: 'cool', deco: 'panel' }, sign: 'ROOM 301',
      npc: [{ n: '葉知秋・通識講師', x: 330, lines: ['旁聽也歡迎，只要不睡覺。', '筆記寫得好，考試就不怕。', '期中考的題目都是課堂上講過的。'], hours: [8, 18] }],
      objs: [
        { id: 'seat_front', n: '前排座位', k: 'desk', x: 40, c: '#7A6040', c2: '#C8D8E8', code: 'CR-001', desc: '離講台最近，老師的粉筆灰會飄過來。',
          acts: [
            { t: '認真聽講', m: 90, need: { flag: 'ac_audit' }, fx: { energy: -10 }, skill: { read: 3 }, flag: { ac_lecture: 1 }, msg: ['今天講宇宙的大小，聽得入迷。', '老師講的例子很好笑，全班都笑了。'], ex: 'think' },
            { t: '參加期中考', m: 50, need: { flag: 'ac_lecture' }, skill: { read: 3 }, give: { 'ac.transcript': 1 }, daily: 1, game: { id: 'quiz', qs: [
          ['地球繞太陽公轉一圈大約需要多久？', ['一個月', '一年', '十年'], 1],
          ['在一大氣壓下，純水的沸點是攝氏幾度？', ['80 度', '100 度', '120 度'], 1],
          ['太陽系中體積最大的行星是哪一顆？', ['土星', '地球', '木星'], 2],
          ['植物行光合作用時，主要吸收空氣中的哪種氣體？', ['二氧化碳', '氧氣', '氮氣'], 0],
          ['三角形三個內角加起來是幾度？', ['90 度', '180 度', '360 度'], 1],
          ['人體面積最大的器官是什麼？', ['肝臟', '皮膚', '肺'], 1],
          ['化學符號「O」代表哪一種元素？', ['氧', '金', '鋨'], 0],
          ['地球上面積最大的海洋是？', ['大西洋', '印度洋', '太平洋'], 2],
          ['聲音在哪裡無法傳播？', ['水中', '真空中', '鐵軌中'], 1],
          ['離太陽最近的行星是？', ['水星', '金星', '火星'], 0],
          ['下列哪一個數字是質數？', ['9', '15', '2'], 2],
          ['1 公里等於幾公尺？', ['100 公尺', '1000 公尺', '10000 公尺'], 1]
        ], pick: 5 }, msg: ['交卷的時候手還在抖。', '有把握的題目比想像中多。'] }
          ] },
        { id: 'seat_back', n: '後排座位', k: 'desk', x: 140, c: '#6A5038', c2: '#A8B8C8', code: 'CR-002', desc: '窗邊最後一排，傳說中的主角座位。',
          acts: [
            { t: '打瞌睡', m: 30, fx: { energy: 12, mood: -2 }, msg: ['被粉筆輕輕丟中，驚醒。', '醒來時下課鐘剛好響了。'], ex: 'sleepy' },
            { t: '在課本上塗鴉', m: 20, fx: { mood: 4 }, skill: { art: 1 }, msg: ['畫了一隻戴眼鏡的貓老師。', '課本空白處變成一本漫畫。'] }
          ] },
        { id: 'lectern', n: '講台', k: 'desk', x: 260, c: '#5A4030', c2: '#2A3A2A', code: 'CR-010', desc: '上面放著一盒粉筆和一杯冷掉的茶。',
          acts: [
            { t: '上台報告筆記', m: 30, take: { 'ac.notes': 1 }, fx: { mood: 8 }, skill: { read: 2, act: 1 }, msg: ['老師說：這份筆記可以當講義。', '台下有人舉手問問題，你都答出來了。'], ex: 'happy' },
            { t: '幫老師搬講義', m: 15, earn: 100, daily: 1, skill: { work: 1 }, msg: ['老師請你喝了一罐飲料，還付了工讀費。', '講義疊得比你還高。'] }
          ] },
        { id: 'board', n: '課程公告欄', k: 'board', x: 380, c: '#4A5A4A', c2: '#F0F0E0', code: 'CR-020', desc: '這學期開放旁聽的通識課。',
          acts: [
            { t: '報名旁聽', m: 10, cost: 150, flag: { ac_audit: 1 }, msg: ['拿到一張旁聽證，可以坐前排了。', '選了「從星星到細胞」這門課。'] },
            { t: '抄下考試範圍', m: 5, flag: { ac_exam_range: 1 }, skill: { read: 1 }, msg: ['範圍是第一到第六章。', '旁邊有人寫：「第四章必考」。'] }
          ] },
        { id: 'locker', n: '教室置物櫃', k: 'locker', x: 470, c: '#5A7A9A', code: 'CR-030', desc: '貼著學生的名字貼紙。', states: ['空的', '放了書包'],
          acts: [
            { t: '寄放書包', m: 2, need: { state: 0 }, set: 1, fx: { energy: 2 }, msg: ['肩膀輕鬆多了。', '鎖上的時候發出清脆的喀嚓聲。'] },
            { t: '拿回書包', m: 2, need: { state: 1 }, set: 0, msg: ['東西都還在。', '順手把課本放進去。'] }
          ] },
        { id: 'refshelf', n: '參考書架', k: 'bookcase', x: 590, c: '#6A5038', c2: '#D8C8A8', code: 'CR-040', desc: '學長姐留下來的參考書和考古題。',
          acts: [
            { t: '讀參考書', m: 40, skill: { read: 2 }, fx: { energy: -4 }, msg: ['重點都被前人畫好了。', '書裡夾著一張加油的紙條。'] },
            { t: '翻考古題', m: 20, flag: { ac_pastpaper: 1 }, skill: { read: 1 }, msg: ['考古題的出題方向很清楚。', '發現老師很愛考行星。'] }
          ] },
        { id: 'blackboard', n: '黑板', k: 'screen', x: 260, y: 36, w: 160, h: 60, c: '#2A3A2A', c2: '#F0F0E0', txt: 'LECTURE', code: 'CR-050', desc: '寫滿了板書，角落畫著一顆土星。',
          acts: [
            { t: '抄板書', m: 20, give: { 'ac.notes': 1 }, daily: 2, skill: { read: 1 }, msg: ['抄完的時候手有點痠。', '用三種顏色的筆整理重點。'] },
            { t: '幫忙擦黑板', m: 10, fx: { hygiene: -3, mood: 3 }, skill: { work: 1 }, msg: ['板擦拍一拍，粉筆灰飛滿天。', '老師說了聲謝謝。'] }
          ] },
        { id: 'clock', n: '教室時鐘', k: 'clock', x: 560, y: 24, code: 'CR-060', desc: '比鐘樓快了一分鐘。',
          acts: [
            { t: '盯著時鐘等下課', m: 15, fx: { mood: -2, energy: 2 }, msg: ['秒針好像越走越慢。', '還有三分鐘……兩分鐘……'] },
            { t: '把時鐘調準', m: 3, need: { flag: 'ac_watch_sync' }, flag: { ac_class_clock: 1 }, msg: ['照著鐘樓調好了，終於不會提早下課。', '同學們有點失望。'] }
          ] }
      ] },

    /* ── 音樂教室 ── */
    { id: 'musicroom', n: '音樂教室', en: 'MUSIC ROOM', sub: '鋼琴、合奏、小型音樂會', desc: '隔音牆上有一排排小洞，角落的平台鋼琴擦得發亮。', open: [9, 22], w: 640,
      theme: { wall: '#3A3050', wall2: '#2A2238', floor: 'wood', fc: '#7A5A3A', trim: '#C8A060', light: 'warm', deco: 'panel' }, sign: 'MUSIC',
      npc: [{ n: '林小鈴・音樂社學姊', x: 200, lines: ['節拍器開 96 開始練就好。', '合奏最重要的是聽別人的聲音。', '週末的小型音樂會，你要不要報名？'], hours: [12, 22] }],
      objs: [
        { id: 'piano', n: '平台鋼琴', k: 'piano', x: 30, c: '#1A1A1A', c2: '#F0F0F0', code: 'MU-001', desc: '琴蓋內側有歷屆社員的簽名。',
          acts: [
            { t: '練習音階', m: 30, skill: { music: 2 }, game: { id: 'rhythm', bpm: 96, len: 25, lanes: 4, title: '音階練習曲' }, msg: ['手指越來越靈活。', '學姊說你的左手進步了。'] },
            { t: '即興彈一段', m: 20, fx: { mood: 8 }, skill: { music: 1 }, msg: ['彈了一段像下雨的旋律。', '門外有人停下來聽。'], ex: 'happy' }
          ] },
        { id: 'drum', n: '爵士鼓', k: 'drum', x: 140, c: '#A03030', c2: '#D8D8D8', code: 'MU-010', desc: '大鼓上貼著「輕一點」的紙條。',
          acts: [
            { t: '打穩節拍', m: 20, skill: { music: 1 }, fx: { mood: 6 }, game: { id: 'timing', label: '跟節拍器', verb: '咚！', rounds: 4, zone: 0.14, speed: 1.2 }, msg: ['一拍都沒跑掉。', '節拍器和你合而為一。'] },
            { t: '亂打一通紓壓', m: 10, fx: { mood: 10, energy: -4 }, msg: ['好吵，但好爽。', '鄰教室的人敲了敲牆。'], ex: 'laugh' }
          ] },
        { id: 'guitar', n: '木吉他', k: 'guitar', x: 230, c: '#C88A4A', code: 'MU-020', desc: '社團公用吉他，第三弦有點鬆。',
          acts: [
            { t: '調音', m: 10, skill: { music: 1 }, flag: { ac_guitar_tuned: 1 }, msg: ['轉了轉弦鈕，聲音乾淨多了。', '第三弦終於不鬆了。'] },
            { t: '彈幾個和弦', m: 25, need: { flag: 'ac_guitar_tuned' }, fx: { mood: 7 }, skill: { music: 2 }, msg: ['C、G、Am、F，四個和弦就能唱好多歌。', '手指壓得有點痛，但很開心。'] }
          ] },
        { id: 'amp', n: '音箱', k: 'speaker', x: 280, c: '#2A2A2A', code: 'MU-030', desc: '開關旁邊有個橘色指示燈。', states: ['關閉', '開啟'],
          acts: [
            { t: '開關音箱', m: 1, set: 'toggle', msg: ['指示燈亮了又暗。', '「嗡」的一聲。'] },
            { t: '放伴奏練唱', m: 30, need: { state: 1 }, fx: { mood: 6 }, skill: { music: 2 }, msg: ['高音的地方有點破音，再來一次。', '唱完覺得肺活量變大了。'] }
          ] },
        { id: 'podium', n: '合奏指揮譜架', k: 'mic', x: 340, c: '#B8A070', code: 'MU-040', desc: '站在這裡，整個樂團都看著你。',
          acts: [
            { t: '指揮四重奏', m: 30, skill: { music: 2 }, fx: { mood: 8 }, game: { id: 'simon', pads: ['鋼琴', '小提琴', '長笛', '大提琴'], rounds: 5 }, msg: ['每個聲部都進得剛剛好。', '最後一個和弦響完，大家一起鼓掌。'] },
            { t: '翻譜給大家', m: 10, skill: { work: 1 }, fx: { mood: 3 }, msg: ['你翻得剛好，鋼琴手對你比讚。', '差點翻成兩頁，還好接住了。'] }
          ] },
        { id: 'scores', n: '樂譜櫃', k: 'bookcase', x: 400, c: '#4A3A2A', c2: '#F0E8D0', code: 'MU-050', desc: '從古典到電影配樂都有。',
          acts: [
            { t: '研究樂譜', m: 40, skill: { music: 1, read: 1 }, msg: ['學會看一種新的裝飾音記號。', '發現這首曲子藏著一段鐘樓的旋律。'] },
            { t: '整理樂譜', m: 30, earn: 120, daily: 1, skill: { work: 1 }, msg: ['依作曲年代排好了，社團付了一點工讀金。', '找回一份失蹤很久的合唱譜。'] }
          ] },
        { id: 'poster', n: '小型音樂會海報', k: 'poster', x: 520, y: 44, c: '#E8B040', c2: '#3A3050', code: 'MU-060', desc: '每週六晚上七點，自由報名演出。',
          acts: [
            { t: '登台演出', m: 60, need: { skill: { music: 3 }, hour: [18, 22] }, earn: 300, daily: 1, fx: { mood: 12, energy: -10 }, skill: { music: 3 }, game: { id: 'rhythm', bpm: 118, len: 30, lanes: 4, title: '週六音樂會' }, msg: ['謝幕的時候，掌聲比想像中大。', '台下有人錄影，說要分享給朋友。'], ex: 'laugh' },
            { t: '報名下一場', m: 5, flag: { ac_concert_signup: 1 }, fx: { mood: 3 }, msg: ['名字寫在第三個。', '學姊說會幫你準備譜架。'] }
          ] }
      ] },

    /* ── 美術教室 ── */
    { id: 'artroom', n: '美術教室', en: 'ART STUDIO', sub: '畫架、靜物素描、作品牆', desc: '北向的大窗讓光線一整天都很柔和，地上有洗不掉的顏料點。', open: [9, 21], w: 640,
      theme: { wall: '#F0E8DA', wall2: '#C8B8A0', floor: 'wood', fc: '#B89870', trim: '#6A5A4A', light: 'cool', deco: 'plain' }, sign: 'ART ROOM',
      npc: [{ n: '蔡涵・美術助教', x: 260, lines: ['先看光從哪裡來，再下筆。', '畫好的素描可以掛到作品牆上。', '聽說海堤那邊有個地下藝廊，也收學生作品。'], hours: [9, 21] }],
      objs: [
        { id: 'easel', n: '素描畫架', k: 'easel', x: 30, c: '#A07A4A', c2: '#F8F4E8', code: 'AR-001', desc: '畫板上夾著一張全新的素描紙。',
          acts: [
            { t: '畫靜物素描', m: 60, give: { 'ac.sketch': 1 }, daily: 2, skill: { art: 2 }, game: { id: 'craft', steps: [['構圖', ['三角構圖', '對角線構圖', '置中構圖']], ['光源', ['左上方', '右上方', '正前方']], ['媒材', ['炭筆', '2B 鉛筆', '粉彩']]], order: true, name: '靜物素描' }, msg: ['陰影的層次畫出來了。', '助教在角落簽了一個「好」。'], ex: 'think' },
            { t: '十分鐘速寫', m: 10, fx: { mood: 4 }, skill: { art: 1 }, msg: ['畫下了窗外走過的同學。', '線條很亂，但很有精神。'] }
          ] },
        { id: 'easel2', n: '水彩畫架', k: 'easel', x: 90, c: '#7A5A3A', c2: '#E8F0F8', code: 'AR-002', desc: '旁邊放著一個洗筆筒。',
          acts: [
            { t: '畫水彩風景', m: 90, need: { item: { 'ac.paints': 1 } }, fx: { mood: 8 }, skill: { art: 3 }, msg: ['畫了一張鐘樓的黃昏。', '藍色暈開的地方意外好看。'], ex: 'happy' },
            { t: '練習漸層', m: 30, skill: { art: 1 }, fx: { energy: -3 }, msg: ['從深藍到淺藍，一次就成功。', '水加太多，紙皺起來了。'] }
          ] },
        { id: 'stilllife', n: '靜物台', k: 'table', x: 150, c: '#E8E0D0', c2: '#8A6A4A', code: 'AR-010', desc: '鋪著白布，可以換不同的靜物組合。', states: ['蘋果與陶罐', '石膏像與布', '花瓶與檸檬'],
          acts: [
            { t: '擺蘋果與陶罐', m: 5, set: 0, skill: { art: 1 }, msg: ['經典組合，練習圓的明暗。', '蘋果被咬了一口？誰啊。'] },
            { t: '擺石膏像與布', m: 5, set: 1, skill: { art: 1 }, msg: ['布的皺褶最難畫。', '石膏像的表情很嚴肅。'] },
            { t: '擺花瓶與檸檬', m: 5, set: 2, skill: { art: 1 }, msg: ['黃色和藍色好搭。', '檸檬的香味讓人想喝飲料。'] }
          ] },
        { id: 'bust', n: '石膏胸像', k: 'statue', x: 250, h: 90, c: '#F0F0EA', code: 'AR-020', desc: '鼻子缺了一小角，大家都叫它「老大」。',
          acts: [
            { t: '觀察光影', m: 20, skill: { art: 1 }, fx: { mood: 2 }, msg: ['原來眼窩的陰影是暖色的。', '轉個角度，它好像在笑。'] },
            { t: '幫它撣灰塵', m: 10, fx: { mood: 3 }, skill: { work: 1 }, msg: ['老大變乾淨了。', '在頭頂發現一枚舊的銅板。'] }
          ] },
        { id: 'sink', n: '洗筆水槽', k: 'sink', x: 320, c: '#B8C0C8', c2: '#6A8AB0', code: 'AR-030', desc: '水槽邊緣被顏料染成了彩虹色。', dirt: true,
          acts: [
            { t: '調顏料', m: 10, skill: { art: 1 }, msg: ['調出了海堤夕陽的顏色。', '藍加一點點橘，變成好看的灰。'] },
            { t: '刷洗水槽', m: 15, clean: true, fx: { hygiene: -2, mood: 3 }, msg: ['彩虹色退掉了一半。', '洗完覺得自己是好學生。'] }
          ] },
        { id: 'supplies', n: '畫材櫃', k: 'shelf', x: 400, c: '#8A6A4A', c2: '#E8C860', code: 'AR-040', desc: '學生福利價的畫材。',
          acts: [
            { t: '買十二色水彩組', m: 5, cost: 180, give: { 'ac.paints': 1 }, msg: ['盒子打開，每一格都好漂亮。', '附了一支小小的貂毛筆。'] },
            { t: '幫忙盤點畫材', m: 40, earn: 120, daily: 1, skill: { work: 1, art: 1 }, msg: ['炭筆少了三盒，記下來了。', '助教請你吃了一顆糖。'] }
          ] },
        { id: 'wall', n: '學生作品牆', k: 'painting', x: 470, y: 40, w: 120, h: 70, c: '#6A4A3A', c2: '#D8C8A8', code: 'AR-050', desc: '每個月換一次，有的畫很大膽。',
          acts: [
            { t: '欣賞作品', m: 15, fx: { mood: 5 }, skill: { art: 1 }, msg: ['有一張畫了被遺忘的舊車站，很神秘。', '學弟的畫用了好多螢光色。'] },
            { t: '掛上自己的素描', m: 10, take: { 'ac.sketch': 1 }, flag: { ac_art_hung: 1 }, fx: { mood: 10 }, msg: ['你的作品被掛在正中間。', '有人在下面貼了一張「喜歡」便利貼。'], ex: 'happy' }
          ] },
        { id: 'window', n: '北向大窗', k: 'window', x: 210, y: 30, w: 120, h: 80, c: '#D8E8F0', code: 'AR-060', desc: '光線一整天都很穩定。', states: ['拉上窗簾', '拉開窗簾'],
          acts: [
            { t: '拉開窗簾', m: 1, need: { state: 0 }, set: 1, fx: { mood: 3 }, msg: ['柔和的光灑進來。', '畫室一下子亮了。'] },
            { t: '拉上窗簾', m: 1, need: { state: 1 }, set: 0, msg: ['光線變暗，適合練習強烈的明暗。', '只剩下一束光打在石膏像上。'] }
          ] }
      ] },

    /* ── 學生食堂 ── */
    { id: 'canteen', n: '學生食堂', en: 'STUDENT CANTEEN', sub: '便宜吃飽、打工收銀', desc: '中午的人潮像打仗，但三菜一飯只要九十幾塊。', open: [7, 21], w: 720,
      theme: { wall: '#F0E0C0', wall2: '#D89A5A', floor: 'tile', fc: '#D8D0C0', trim: '#8A5A3A', light: 'warm', deco: 'tile' }, sign: 'CANTEEN',
      npc: [{ n: '秀蓮阿姨・食堂阿姨', x: 60, lines: ['同學，飯要不要多一點？', '今天的三杯雞很下飯喔。', '吃完記得把餐盤拿去回收台。'], hours: [7, 21] }],
      objs: [
        { id: 'buffet', n: '自助餐檯', k: 'counter', x: 20, c: '#C8C0B0', c2: '#E8A050', code: 'CN-001', desc: '十幾道菜，按重量計價。',
          acts: [
            { t: '夾三菜一飯', m: 25, cost: 95, fx: { hunger: 35, mood: 4 }, msg: ['滷白菜、番茄炒蛋、炸豆腐，完美。', '阿姨多舀了一匙肉燥。'], ex: 'x22a' },
            { t: '外帶雞腿便當', m: 5, cost: 110, give: { 'ac.bento': 1 }, msg: ['便當盒燙燙的。', '雞腿比臉還大。'] }
          ] },
        { id: 'soup', n: '熱湯區', k: 'stove', x: 130, c: '#9A9A9A', c2: '#D85A3A', code: 'CN-010', desc: '每天有兩種湯，味噌湯無限續。',
          acts: [
            { t: '舀一碗味噌湯', m: 5, cost: 40, fx: { hunger: 8, mood: 3 }, msg: ['海帶和豆腐都很多。', '喝完整個人暖起來。'], ex: 'x22a' },
            { t: '喝玉米濃湯', m: 10, cost: 50, fx: { hunger: 12, mood: 5 }, msg: ['濃到湯匙可以站著。', '加了胡椒剛剛好。'], ex: 'x22a' }
          ] },
        { id: 'register', n: '結帳櫃檯', k: 'register', x: 210, c: '#4A6A8A', c2: '#F0E8D0', code: 'CN-020', desc: '可以用學生證刷卡。',
          acts: [
            { t: '打工收銀', m: 90, earn: 260, daily: 1, skill: { work: 2, biz: 1 }, fx: { energy: -10 }, game: { id: 'cashier', goods: [['雞腿便當', 110], ['咖哩飯', 90], ['紅茶', 30], ['菠蘿麵包', 45], ['茶葉蛋', 15], ['味噌湯', 40]], customers: 3 }, msg: ['中午尖峰撐過去了，阿姨給你一顆茶葉蛋。', '找零一塊都沒錯。'] },
            { t: '買菠蘿麵包', m: 3, cost: 45, give: { 'ac.melonbread': 1 }, msg: ['剛出爐，外皮酥酥的。', '最後一個被你搶到了。'] }
          ] },
        { id: 'fridge', n: '飲料冷藏櫃', k: 'fridge', x: 300, c: '#E8E8E8', c2: '#6AB0D8', code: 'CN-030', desc: '豆漿、紅茶、優酪乳。',
          acts: [
            { t: '買冰紅茶', m: 2, cost: 40, give: { drink: 1 }, msg: ['半糖少冰，學生標準。', '瓶身馬上起霧了。'] },
            { t: '喝杯熱豆漿', m: 5, cost: 40, fx: { hunger: 6, mood: 3 }, msg: ['濃濃的豆香。', '早上喝最對味。'], ex: 'x22a' }
          ] },
        { id: 'table', n: '長餐桌', k: 'table', x: 380, w: 100, c: '#B88A5A', code: 'CN-040', desc: '大家都會自然地併桌。',
          acts: [
            { t: '和同學併桌吃便當', m: 30, take: { 'ac.bento': 1 }, fx: { hunger: 30, mood: 10 }, msg: ['聊到期中考，大家都很崩潰。', '對面的同學分了你一塊滷蛋。'], ex: 'x22a' },
            { t: '邊吃邊讀書', m: 40, fx: { hunger: -4 }, skill: { read: 1 }, msg: ['飯冷了才發現。', '筆記上沾了一點醬油。'] }
          ] },
        { id: 'windowtable', n: '窗邊單人座', k: 'table', x: 500, c: '#8A6A4A', code: 'CN-050', desc: '看得到鐘樓的位置。',
          acts: [
            { t: '一個人慢慢吃', m: 30, fx: { mood: 6, energy: 4 }, msg: ['偶爾一個人吃飯也很好。', '看著鐘樓的指針慢慢走。'] },
            { t: '吃菠蘿麵包當點心', m: 10, take: { 'ac.melonbread': 1 }, fx: { hunger: 14, mood: 5 }, msg: ['碎屑掉滿桌。', '配窗外的風景剛好。'], ex: 'x22a' }
          ] },
        { id: 'return', n: '餐盤回收台', k: 'sink', x: 600, c: '#A8B0B8', c2: '#5A7A5A', code: 'CN-060', desc: '有三個不同顏色的桶子。', dirt: true,
          acts: [
            { t: '協助垃圾分類', m: 30, earn: 80, daily: 1, skill: { work: 1 }, game: { id: 'sort', bins: ['廚餘', '資源回收', '一般垃圾'], items: [['剩飯', 0], ['菜葉', 0], ['香蕉皮', 0], ['茶葉渣', 0], ['寶特瓶', 1], ['鋁罐', 1], ['洗乾淨的紙餐盒', 1], ['玻璃瓶', 1], ['用過的衛生紙', 2], ['免洗筷', 2], ['吸管', 2]], n: 9 }, msg: ['每一樣都丟對桶子。', '阿姨說你比清潔隊還厲害。'] },
            { t: '刷洗回收台', m: 15, clean: true, fx: { hygiene: -4, mood: 2 }, msg: ['油漬都刷掉了。', '水槽亮到可以照鏡子。'] }
          ] },
        { id: 'menu', n: '今日菜單板', k: 'menu', x: 140, y: 34, c: '#2A3A2A', c2: '#F0E8C0', txt: 'TODAY', code: 'CN-070', desc: '粉筆寫著「今日特餐：三杯雞飯」。',
          acts: [
            { t: '點今日特餐', m: 25, cost: 120, fx: { hunger: 38, mood: 8 }, msg: ['三杯雞的九層塔香到不行。', '飯被醬汁染成好看的褐色。'], ex: 'x22a' },
            { t: '加點滷味拼盤', m: 15, cost: 85, fx: { hunger: 15, mood: 5 }, msg: ['豆干、海帶、米血，一盤滿足。', '阿姨幫你多淋了一匙滷汁。'], ex: 'x22a' }
          ] }
      ] },

    /* ── 語言學院 ── */
    { id: 'langlab', n: '語言學院', en: 'LANGUAGE INSTITUTE', sub: '英文、日文單字測驗與語言交換', desc: '走廊上同時聽得到三種語言，牆上的世界地圖貼滿了留學生的大頭貼。', open: [9, 21], w: 640,
      theme: { wall: '#E0E8F0', wall2: '#5A7AA0', floor: 'carpet', fc: '#4A5A7A', trim: '#2A3A5A', light: 'cool', deco: 'stripe' }, sign: 'LANG LAB',
      npc: [{ n: '歐莉薇老師・英文講師', x: 60, lines: ['Practice makes perfect! 多練就會進步。', '單字要放進句子裡才記得住。', 'Don\'t be shy, 說錯也沒關係。'], hours: [9, 18] }, { n: '水野小春・日語助教', x: 440, lines: ['五十音先從「あいうえお」開始。', '語言交換會很好玩喔，大家都是朋友。'], hours: [13, 21] }],
      objs: [
        { id: 'en_desk', n: '英語聽講座位', k: 'desk', x: 20, c: '#5A6A8A', c2: '#A8D0F0', code: 'LL-001', desc: '桌上有一副大耳機。',
          acts: [
            { t: '英文單字測驗', m: 20, skill: { read: 2 }, game: { id: 'quiz', qs: [
          ['英文「library」是什麼意思？', ['實驗室', '圖書館', '餐廳'], 1],
          ['「星期一」的英文是？', ['Monday', 'Sunday', 'Friday'], 0],
          ['英文「Thank you」是什麼意思？', ['對不起', '謝謝', '再見'], 1],
          ['「apple」是哪一種水果？', ['香蕉', '蘋果', '葡萄'], 1],
          ['英文「water」是什麼意思？', ['水', '火', '風'], 0],
          ['「早安」用英文怎麼說？', ['Good night', 'Good morning', 'Goodbye'], 1],
          ['英文「teacher」是什麼意思？', ['學生', '醫生', '老師'], 2],
          ['數字 12 的英文是？', ['twelve', 'twenty', 'eleven'], 0]
        ], pick: 5 }, msg: ['老師說：Excellent!', '有一個字差點拼錯。'] },
            { t: '聽英語廣播', m: 30, skill: { read: 1 }, fx: { mood: 3 }, msg: ['聽懂了一則天氣預報。', '主持人講話好快，但你跟上了。'] }
          ] },
        { id: 'jp_kiosk', n: '日語練習終端', k: 'kiosk', x: 130, c: '#E8E0E8', c2: '#E86A8A', code: 'LL-010', desc: '螢幕上有一隻招財貓陪你練習。',
          acts: [
            { t: '日文單字測驗', m: 20, skill: { read: 2 }, game: { id: 'quiz', qs: [
          ['日文「ありがとう」是什麼意思？', ['謝謝', '你好', '晚安'], 0],
          ['日文「おはよう」是什麼意思？', ['再見', '早安', '對不起'], 1],
          ['日文「ねこ」指的是哪種動物？', ['狗', '貓', '鳥'], 1],
          ['日文「いぬ」指的是哪種動物？', ['狗', '魚', '兔子'], 0],
          ['日文「さくら」是什麼？', ['楓葉', '梅花', '櫻花'], 2],
          ['日文數字「さん」是幾？', ['一', '三', '五'], 1],
          ['日文「みず」是什麼意思？', ['水', '山', '火'], 0],
          ['日文「せんせい」是什麼意思？', ['老師', '同學', '店員'], 0]
        ], pick: 5 }, msg: ['招財貓舉起了手：すごい！', '終於分清楚「ねこ」和「いぬ」了。'] },
            { t: '練寫五十音', m: 25, skill: { read: 1, art: 1 }, msg: ['「あ」寫得有點像星星。', '平假名寫完一輪了。'] }
          ] },
        { id: 'booth', n: '口說錄音間', k: 'booth', x: 200, c: '#3A4A6A', c2: '#8AC0E0', code: 'LL-020', desc: '隔音很好，可以放心大聲念。',
          acts: [
            { t: '跟讀練習', m: 20, skill: { read: 1, act: 1 }, game: { id: 'timing', label: '跟讀語調', verb: '跟讀', rounds: 4, zone: 0.16, speed: 0.9 }, msg: ['重聽錄音，發音標準多了。', '語調起伏抓到了。'] },
            { t: '錄一段自我介紹', m: 15, fx: { mood: 5 }, flag: { ac_lang_intro: 1 }, msg: ['用三種語言說了「很高興認識你」。', '聽自己的聲音有點害羞。'] }
          ] },
        { id: 'books', n: '原文書櫃', k: 'bookcase', x: 290, c: '#6A5A4A', c2: '#E8D0A0', code: 'LL-030', desc: '有很多附插圖的原文繪本。',
          acts: [
            { t: '讀英文繪本', m: 40, skill: { read: 2 }, fx: { mood: 3 }, msg: ['讀了一本關於燈塔的繪本。', '查了五個新單字。'] },
            { t: '讀日文漫畫', m: 40, skill: { read: 2 }, fx: { mood: 5 }, msg: ['靠圖猜懂了大部分劇情。', '對話框裡的狀聲詞好可愛。'] }
          ] },
        { id: 'cards', n: '單字卡桌', k: 'table', x: 390, c: '#D8C8A8', code: 'LL-040', desc: '散著一疊疊手寫單字卡。',
          acts: [
            { t: '買一盒空白單字卡', m: 3, cost: 60, give: { 'ac.flashcards': 1 }, msg: ['附了一個小鐵環。', '一盒一百張，夠寫一學期。'] },
            { t: '翻牌背單字', m: 20, need: { item: { 'ac.flashcards': 1 } }, skill: { read: 2 }, game: { id: 'memory', pairs: 6 }, msg: ['中英對照一張張翻開，都記住了。', '翻到後來閉著眼睛都知道。'] }
          ] },
        { id: 'board', n: '語言交換公告板', k: 'board', x: 490, c: '#5A7AA0', c2: '#F8F0E0', code: 'LL-050', desc: '「找人一起練中文，教你日文！」',
          acts: [
            { t: '參加語言交換', m: 60, fx: { mood: 10 }, skill: { read: 1 }, flag: { ac_langx: 1 }, msg: ['交到一個從北方來的留學生朋友。', '你教他「好吃」，他教你「おいしい」。'], ex: 'laugh' },
            { t: '當中文小老師', m: 60, need: { flag: 'ac_langx' }, earn: 250, daily: 1, skill: { read: 1, biz: 1 }, msg: ['教了聲調，學生終於分清楚「買」和「賣」。', '下課後學生送你一包家鄉餅乾。'] }
          ] },
        { id: 'map', n: '世界地圖', k: 'map', x: 300, y: 40, w: 140, h: 70, c: '#E8E0C8', c2: '#5A8AB0', code: 'LL-060', desc: '貼著留學生們家鄉的照片。',
          acts: [
            { t: '找出朋友的家鄉', m: 10, need: { flag: 'ac_langx' }, skill: { read: 1 }, fx: { mood: 4 }, msg: ['原來那裡冬天會下好大的雪。', '你在地圖上貼了一顆小星星。'] },
            { t: '研究各國問候語', m: 15, skill: { read: 1 }, msg: ['學會了五種說「你好」的方法。', '有的語言要先問「吃飽了嗎」。'] }
          ] }
      ] },

    /* ── 瀾核AI研究院 ── */
    { id: 'ai_lab', n: '瀾核AI研究院', en: 'LANCORE AI INSTITUTE', sub: '研究計畫模擬、機器人測試、成果發表', desc: '瀾核科技的研究大樓，玻璃牆後的伺服器發出低低的嗡嗡聲。這裡是給學生參觀和實習的模擬研究室。', open: [9, 23], w: 720,
      theme: { wall: '#1E2A3A', wall2: '#14202E', floor: 'metal', fc: '#3A4A5A', trim: '#4AE0D0', light: 'neon', deco: 'glass' }, sign: 'LANCORE',
      npc: [{ n: '程澄・研究員', x: 120, lines: ['研究的第一步，是問一個好問題。', '測試失敗也是資料，別難過。', '小核很喜歡被打招呼。'], hours: [9, 23] }],
      objs: [
        { id: 'server', n: '研究用伺服器', k: 'server', x: 20, c: '#2A3440', c2: '#4AE0D0', code: 'AI-001', desc: '機櫃門上的指示燈一閃一閃。', states: ['待機', '運算中'], dirt: true,
          acts: [
            { t: '啟動模擬運算', m: 10, need: { state: 0 }, set: 1, skill: { code: 1 }, msg: ['風扇轉速拉高，指示燈全部變綠。', '模擬環境載入完成。'] },
            { t: '關機待命', m: 5, need: { state: 1 }, set: 0, msg: ['嗡嗡聲安靜下來了。', '今天的運算結束。'] },
            { t: '清理散熱濾網', m: 20, clean: true, skill: { work: 1 }, fx: { hygiene: -3 }, msg: ['濾網上的灰塵可以做一隻小毛球。', '溫度降了三度。'] }
          ] },
        { id: 'workstation', n: '研究員工作站', k: 'desk', x: 90, c: '#2A3A4A', c2: '#6AE8F0', code: 'AI-010', desc: '三台螢幕，一杯還在冒煙的咖啡。',
          acts: [
            { t: '擬定研究題目', m: 30, skill: { read: 1, code: 1 }, flag: { ac_ai_p1: 1 }, msg: ['題目：「讓送貨機器人學會避開午睡的貓」。', '研究員說這個題目很可愛，也很實用。'], ex: 'think' },
            { t: '整理感測紀錄', m: 40, need: { flag: 'ac_ai_p1' }, skill: { code: 2 }, flag: { ac_ai_p2: 1 }, game: { id: 'sort', bins: ['正常紀錄', '異常紀錄', '感測雜訊'], items: [['平穩前進', 0], ['順利轉彎', 0], ['準時抵達', 0], ['撞到紙箱', 1], ['在原地打轉', 1], ['電量突然歸零', 1], ['鏡頭被貓擋住', 2], ['反光造成的假影', 2], ['訊號斷斷續續', 2], ['正常停車充電', 0]], n: 8 }, msg: ['資料分好了，可以開始測試。', '發現有一半的異常都是同一隻貓造成的。'] }
          ] },
        { id: 'robot', n: '測試機器人「小核」', k: 'robot', x: 200, c: '#E8F0F8', c2: '#4AE0D0', code: 'AI-020', desc: '圓圓的頭，眼睛是兩條藍色的光。',
          acts: [
            { t: '和小核打招呼', m: 5, fx: { mood: 5 }, msg: ['小核眨了眨藍色的眼睛。', '小核說：「你好，今天天氣適合測試。」'], ex: 'smile' },
            { t: '跑測試路線', m: 40, need: { flag: 'ac_ai_p2' }, skill: { code: 2 }, flag: { ac_ai_p3: 1 }, game: { id: 'puzzle', title: '規劃避障路線' }, msg: ['小核繞過了貓咪布偶，順利送達。', '路線重排三次後終於成功。'] }
          ] },
        { id: 'whiteboard', n: '研究白板', k: 'board', x: 270, c: '#F0F4F8', c2: '#2A6AE0', code: 'AI-030', desc: '寫滿了箭頭和問號。',
          acts: [
            { t: '寫下研究假設', m: 20, need: { flag: 'ac_ai_p1' }, skill: { read: 1 }, fx: { mood: 3 }, msg: ['「如果小核看到毛茸茸的東西就減速……」', '研究員在旁邊畫了一個讚。'] },
            { t: '發表研究成果', m: 60, need: { flag: 'ac_ai_p3' }, give: { 'ac.paper': 1 }, daily: 1, flag: { ac_ai_done: 1 }, skill: { biz: 1, read: 2 }, fx: { mood: 12 }, msg: ['簡報結束，大家為小核鼓掌。', '你的研究被收進實習成果集。'], ex: 'happy' }
          ] },
        { id: 'guide', n: '參觀導覽機', k: 'kiosk', x: 370, c: '#2A3A4A', c2: '#F0C04A', code: 'AI-040', desc: '給訪客的互動導覽和小問答。',
          acts: [
            { t: '聽語音導覽', m: 30, skill: { read: 1 }, fx: { mood: 3 }, msg: ['原來研究院最早是一間小小的維修行。', '導覽說，所有研究都要先通過倫理審查。'] },
            { t: '電腦常識問答', m: 15, skill: { code: 1 }, game: { id: 'quiz', qs: [
          ['電腦裡最小的資料單位是？', ['位元（bit）', '位元組（Byte）', '百萬位元組（MB）'], 0],
          ['1 個位元組（Byte）等於幾個位元？', ['4 個', '8 個', '16 個'], 1],
          ['CPU 的中文名稱是？', ['中央處理器', '記憶體', '顯示卡'], 0],
          ['二進位只用哪兩個數字？', ['1 和 2', '0 和 1', '0 和 9'], 1],
          ['電腦關機後，RAM 裡的資料會怎樣？', ['永久保存', '消失', '自動上傳'], 1],
          ['「演算法」指的是什麼？', ['解決問題的一系列步驟', '一種電腦病毒', '螢幕的亮度'], 0]
        ], pick: 4 }, msg: ['全對！導覽機放了一段煙火動畫。', '學到了位元和位元組的差別。'] }
          ] },
        { id: 'assist', n: '實習助理座位', k: 'desk', x: 440, c: '#3A4A5A', c2: '#A0E8F0', code: 'AI-050', desc: '桌上有一本實習生守則。',
          acts: [
            { t: '研究助理打工', m: 180, need: { flag: 'ac_ai_p1' }, earn: 400, daily: 1, fx: { energy: -14 }, skill: { code: 2, work: 1 }, msg: ['幫研究員整理了一整天的實驗紀錄。', '研究員說：你幫了大忙。'] },
            { t: '喝杯研究室咖啡', m: 10, cost: 50, fx: { energy: 10, mood: 2 }, msg: ['苦到眼睛睜開。', '杯子上寫著「再一次就成功」。'] }
          ] },
        { id: 'proto', n: '原型展示櫃', k: 'case', x: 560, c: '#1A2430', c2: '#6AE8F0', code: 'AI-060', desc: '展示歷年實習生做的小發明。',
          acts: [
            { t: '看歷屆作品', m: 15, fx: { mood: 4 }, skill: { craft: 1 }, msg: ['有一個會提醒你喝水的杯墊。', '最舊的作品是一隻會唱歌的鬧鐘。'] },
            { t: '放上自己的報告', m: 10, take: { 'ac.paper': 1 }, flag: { ac_ai_display: 1 }, fx: { mood: 10 }, msg: ['你的名字出現在展示櫃裡。', '小核在旁邊閃了閃燈。'], ex: 'happy' }
          ] },
        { id: 'screen', n: '數據看板', k: 'screen', x: 300, y: 30, c: '#0E1824', c2: '#4AE0D0', txt: 'LANCORE AI', code: 'AI-070', desc: '即時顯示模擬運算的曲線。',
          acts: [
            { t: '觀察模擬曲線', m: 15, skill: { code: 1 }, msg: ['曲線慢慢變平，代表越來越穩定。', '有一個小尖峰，原來是貓又出現了。'] },
            { t: '截圖存檔', m: 5, skill: { photo: 1 }, flag: { ac_ai_chart: 1 }, msg: ['存成報告用的圖表。', '檔名取作「小核的一天」。'] }
          ] }
      ] },

    /* ── 藍核遊戲工作室 ── */
    { id: 'gamedev', n: '藍核遊戲工作室', en: 'BLUECORE GAMES', sub: '企劃、程式、美術、除錯，做出一款小遊戲', desc: '瀾核科技旗下的獨立遊戲團隊，白板上寫著「貓咪送信員：上市倒數」。', open: [10, 26], w: 760,
      theme: { wall: '#202A48', wall2: '#161E36', floor: 'carpet', fc: '#2A3A5A', trim: '#5A8AF0', light: 'neon', deco: 'panel' }, sign: 'BLUECORE',
      npc: [{ n: '阿栗・主企劃', x: 320, lines: ['小遊戲也要好好做完。', '先寫企劃，再寫程式，最後才能測試。', '每天進一點點，總有一天會上市。'], hours: [11, 26] }, { n: '小犬・美術', x: 150, lines: ['貓咪的尾巴我畫了十二種版本。', '要不要一起畫背景？'], hours: [13, 24] }],
      objs: [
        { id: 'devpc', n: '開發電腦', k: 'desk', x: 20, c: '#2A2A3A', c2: '#5AF0A0', code: 'GD-001', desc: '螢幕上開著遊戲引擎和一堆程式碼。',
          acts: [
            { t: '撰寫遊戲企劃', m: 60, skill: { biz: 1, read: 1 }, flag: { ac_gd_plan: 1 }, msg: ['《貓咪送信員》：小貓騎著腳踏車送信的休閒遊戲。', '企劃書寫好了，阿栗說可以開工。'], ex: 'think' },
            { t: '寫遊戲程式', m: 150, need: { flag: 'ac_gd_plan' }, daily: 1, fx: { energy: -14 }, skill: { code: 3 }, flag: { ac_gd_code: 1 }, msg: ['小貓終於可以在畫面上跑了。', '修好一個讓腳踏車飛上天的錯誤。'] }
          ] },
        { id: 'artpc', n: '美術繪圖桌', k: 'desk', x: 120, c: '#3A2A4A', c2: '#F0A0D0', code: 'GD-010', desc: '繪圖板上貼著貓咪的設計稿。',
          acts: [
            { t: '繪製遊戲素材', m: 120, need: { flag: 'ac_gd_code' }, daily: 1, fx: { energy: -10 }, skill: { art: 3 }, flag: { ac_gd_art: 1 }, msg: ['畫完了三個關卡的背景。', '小犬說你畫的郵筒很有味道。'] },
            { t: '畫角色塗鴉', m: 20, fx: { mood: 6 }, skill: { art: 1 }, msg: ['畫了一隻戴郵差帽的胖貓。', '大家搶著要你的塗鴉當桌布。'] }
          ] },
        { id: 'testcab', n: '試玩機台', k: 'arcade', x: 230, c: '#2A4A8A', c2: '#F0E04A', code: 'GD-020', desc: '專門給團隊測試新版本。',
          acts: [
            { t: '遊玩測試', m: 40, need: { flag: 'ac_gd_art' }, skill: { code: 1 }, flag: { ac_gd_test: 1 }, game: { id: 'timing', label: '測試跳躍手感', verb: '跳！', rounds: 4, zone: 0.18, speed: 1.1 }, msg: ['手感不錯，但第二關太難了。', '記下了十幾個要修的地方。'] },
            { t: '玩上市版', m: 30, need: { flag: 'ac_gd_ship' }, fx: { mood: 14 }, msg: ['自己做的遊戲，玩起來特別感動。', '小貓送完最後一封信，你差點哭出來。'], ex: 'laugh' }
          ] },
        { id: 'bugboard', n: 'Bug 追蹤板', k: 'board', x: 300, c: '#F0F0E8', c2: '#E84A4A', code: 'GD-030', desc: '紅色便利貼是急件，藍色是之後再說。',
          acts: [
            { t: '整理 Bug 清單', m: 60, need: { flag: 'ac_gd_test' }, skill: { code: 2, work: 1 }, flag: { ac_gd_fixed: 1 }, game: { id: 'sort', bins: ['馬上修', '下一版再修', '其實是特色'], items: [['存檔會消失', 0], ['遊戲開不起來', 0], ['小貓卡進牆裡', 0], ['按鈕沒反應', 0], ['音效太小聲', 1], ['選單字體不一致', 1], ['第二關太難', 1], ['小貓偶爾會打呵欠', 2], ['郵筒會跟著音樂搖', 2], ['下雨天腳踏車變慢', 2]], n: 8 }, msg: ['急件都修完了！', '「小貓打呵欠」被大家投票保留。'] },
            { t: '貼一張打氣便利貼', m: 5, fx: { mood: 4 }, flag: { ac_gd_cheer: 1 }, msg: ['寫著：「快上市了，加油！」', '旁邊立刻多了三張附和的便利貼。'] }
          ] },
        { id: 'buildsrv', n: '建置伺服器', k: 'server', x: 390, c: '#1A2030', c2: '#5A8AF0', code: 'GD-040', desc: '打包遊戲用的機器，偶爾會過熱。', states: ['閒置', '打包中'], dirt: true,
          acts: [
            { t: '打包上市版', m: 60, need: { flag: 'ac_gd_fixed' }, set: 1, give: { 'ac.demo': 1 }, daily: 1, flag: { ac_gd_ship: 1 }, skill: { code: 2 }, msg: ['進度條跑到 100%，《貓咪送信員》正式上架！', '全工作室一起倒數，然後歡呼。'], ex: 'happy' },
            { t: '重置伺服器', m: 5, need: { state: 1 }, set: 0, msg: ['伺服器回到閒置狀態。', '準備迎接下一款遊戲。'] },
            { t: '清理機櫃灰塵', m: 20, clean: true, skill: { work: 1 }, msg: ['溫度降下來了。', '在角落找到一包過期的餅乾。'] }
          ] },
        { id: 'sofa', n: '懶骨頭休息區', k: 'sofa', x: 470, c: '#5A8AF0', c2: '#F0E04A', code: 'GD-050', desc: '大家熬夜時輪流在這裡睡。',
          acts: [
            { t: '午睡充電', m: 60, fx: { energy: 20 }, msg: ['睡醒的時候身上多了一條毯子。', '夢到小貓在送信。'], ex: 'sleepy' },
            { t: '和團隊腦力激盪', m: 30, fx: { mood: 6 }, skill: { biz: 1, code: 1 }, msg: ['想到一個讓小貓收集郵票的點子。', '討論到最後變成在聊晚餐。'], ex: 'laugh' }
          ] },
        { id: 'fridge', n: '零食冰箱', k: 'fridge', x: 600, c: '#E8E8F0', c2: '#5A8AF0', code: 'GD-060', desc: '公司福利，貼著「拿了要補」。',
          acts: [
            { t: '拿一罐冰咖啡', m: 2, give: { 'ac.coffee': 1 }, daily: 1, msg: ['員工福利真好。', '冰箱裡還有一堆布丁。'] },
            { t: '吃一個布丁', m: 5, fx: { hunger: 6, mood: 6 }, daily: 2, msg: ['焦糖的部分最好吃。', '布丁上寫著別人的名字……算了，買一個補回去。'], ex: 'x22a' }
          ] },
        { id: 'sign', n: '工作室霓虹招牌', k: 'neon', x: 520, y: 24, c: '#5A8AF0', c2: '#F0E04A', txt: 'BLUECORE', code: 'GD-070', desc: '藍色的光讓人想熬夜。', states: ['熄燈', '亮燈'],
          acts: [
            { t: '切換招牌', m: 1, set: 'toggle', fx: { mood: 2 }, msg: ['藍光閃了兩下。', '整間工作室被染成藍色。'] },
            { t: '在招牌下自拍', m: 5, need: { state: 1 }, skill: { photo: 1 }, fx: { mood: 4 }, msg: ['藍光很適合拍照。', '阿栗也跑進來比 YA。'] }
          ] }
      ] },

    /* ── 電子商城 ── */
    { id: 'techmall', n: '電子商城', en: 'CORE TECH MALL', sub: '3C 小物、電腦零件與自組電腦', desc: '一整層樓的電子產品，展示機的燈光比白天還亮。', open: [11, 22], w: 800,
      theme: { wall: '#E8ECF0', wall2: '#2A3A4A', floor: 'tile', fc: '#D0D8E0', trim: '#2AB0E0', light: 'cool', deco: 'glass' }, sign: 'TECH MALL',
      npc: [{ n: '阿哲・組裝師傅', x: 240, lines: ['零件買好拿來，我教你裝。', '散熱膏不要擠太多，一顆豆子大就好。'], hours: [11, 22] }, { n: '導購機器人 GO-7', x: 540, lines: ['歡迎光臨，今天有學生優惠。', '需要協助嗎？我會指路，也會猜拳。'], hours: [11, 22] }],
      objs: [
        { id: 'audio', n: '耳機展示櫃', k: 'case', x: 20, c: '#2A2A2A', c2: '#E8E8E8', code: 'TM-001', desc: '十幾款耳機排成一排。',
          acts: [
            { t: '試聽耳機', m: 10, fx: { mood: 4 }, msg: ['降噪一開，世界變好安靜。', '低音震得耳朵癢癢的。'] },
            { t: '買無線降噪耳機', m: 10, cost: 1290, give: { 'ac.earbuds': 1 }, fx: { mood: 8 }, msg: ['白色的充電盒摸起來很滑。', '店員送了一個保護套。'] }
          ] },
        { id: 'acc', n: '配件貨架', k: 'shelf', x: 110, c: '#8A9AAA', c2: '#2AB0E0', code: 'TM-010', desc: '傳輸線、行動電源、電腦零件。',
          acts: [
            { t: '買行動電源', m: 5, cost: 590, give: { 'ac.powerbank': 1 }, msg: ['兩萬毫安培，出門不怕沒電。', '外殼是半透明的。'] },
            { t: '買電腦零件組', m: 15, cost: 3800, give: { 'ac.parts': 1 }, skill: { code: 1 }, msg: ['抱著一大箱零件，有點興奮。', '師傅說：「拿來工作台，我教你。」'] }
          ] },
        { id: 'bench', n: '組裝工作台', k: 'counter', x: 200, c: '#5A6A7A', c2: '#E8E8E8', code: 'TM-020', desc: '防靜電墊上放著螺絲起子組。',
          acts: [
            { t: '組裝電腦', m: 90, take: { 'ac.parts': 1 }, give: { 'ac.pc': 1 }, skill: { craft: 3, code: 1 }, game: { id: 'craft', steps: [['處理器', ['省電款', '效能款', '旗艦款']], ['顯示卡', ['入門款', '中階款', '高階款']], ['記憶體', ['8GB', '16GB', '32GB']], ['機殼', ['白色側透', '黑色靜音', '迷你機殼']]], order: true, name: '自組電腦' }, msg: ['按下電源鍵，風扇亮起彩虹燈！', '師傅說：第一次就開機成功，很少見。'], ex: 'happy' },
            { t: '旁觀師傅組裝', m: 30, skill: { craft: 1, code: 1 }, msg: ['原來記憶體要壓到「喀」一聲。', '學會理線的小技巧。'] }
          ] },
        { id: 'demo', n: '展示電腦', k: 'desk', x: 320, c: '#2A2A3A', c2: '#2AF0B0', code: 'TM-030', desc: '最新機型，可以自由試用。',
          acts: [
            { t: '跑效能測試', m: 15, skill: { code: 1 }, game: { id: 'timing', label: '超頻穩定度', verb: '鎖定', rounds: 3, zone: 0.12, speed: 1.3 }, msg: ['分數衝上排行榜第三名。', '風扇呼呼地轉。'] },
            { t: '試玩展示遊戲', m: 20, fx: { mood: 6 }, msg: ['畫面好細緻，連水花都看得到。', '玩到一半被後面的小朋友催了。'], ex: 'laugh' }
          ] },
        { id: 'register', n: '結帳櫃檯', k: 'register', x: 430, c: '#2AB0E0', c2: '#F0F0F0', code: 'TM-040', desc: '貼著「學生證享九五折」。',
          acts: [
            { t: '打工當店員', m: 120, earn: 320, daily: 1, fx: { energy: -10 }, skill: { biz: 2, work: 1 }, game: { id: 'cashier', goods: [['傳輸線', 190], ['螢幕保護貼', 250], ['行動電源', 590], ['無線滑鼠', 450], ['鍵帽組', 380], ['記憶卡', 320]], customers: 3 }, msg: ['你推薦的滑鼠被客人買走了。', '店長說週末還要找你。'] },
            { t: '辦會員卡', m: 10, flag: { ac_mall_member: 1 }, fx: { mood: 2 }, msg: ['會員卡是一張透明的電路板造型。', '首購點數入帳。'] }
          ] },
        { id: 'robot', n: '導購機器人 GO-7', k: 'robot', x: 530, c: '#F0F0F0', c2: '#2AB0E0', code: 'TM-050', desc: '會指路，也會猜拳。',
          acts: [
            { t: '跟它猜拳', m: 5, fx: { mood: 5 }, msg: ['你出石頭，它出剪刀，它假裝很不甘心。', '連輸三把，它說它在讓你。'], ex: 'laugh' },
            { t: '問它推薦', m: 5, flag: { ac_mall_tip: 1 }, msg: ['「本週推薦：機器人公仔娃娃機。」', '「學生最愛：行動電源。」'] }
          ] },
        { id: 'claw', n: '機器人公仔娃娃機', k: 'claw', x: 600, c: '#2AB0E0', c2: '#F0E04A', code: 'TM-060', desc: '裡面全是小小的機器人公仔。',
          acts: [
            { t: '夾公仔', m: 10, cost: 50, give: { 'ac.figure': 1 }, game: { id: 'claw', prizes: ['紅色機器人', '藍色機器人', '小核公仔', '電池精靈', '螺絲小兵'], tries: 3 }, msg: ['夾到了！公仔的眼睛還會亮。', '爪子鬆了一下，好險。'] },
            { t: '把公仔擺在桌上', m: 5, need: { item: { 'ac.figure': 1 } }, fx: { mood: 6 }, flag: { ac_figure_shown: 1 }, msg: ['GO-7 看到公仔，好像有點害羞。', '拍了一張公仔和 GO-7 的合照。'] }
          ] },
        { id: 'screen', n: '新品廣告牆', k: 'screen', x: 300, y: 30, c: '#0A1A2A', c2: '#2AF0B0', txt: 'NEW GADGET', code: 'TM-070', desc: '輪播著本週新品。',
          acts: [
            { t: '看新品介紹', m: 10, skill: { code: 1 }, msg: ['一支可以摺三折的手機。', '會自己澆花的智慧花盆。'] },
            { t: '參加螢幕抽獎', m: 5, cost: 30, give: { 'ac.powerbank': 1 }, daily: 1, game: { id: 'timing', label: '轉盤抽獎', verb: '停！', rounds: 3, zone: 0.1, speed: 1.4 }, msg: ['停在大獎！抽到一顆行動電源。', '差一點點，但還是很好玩。'] }
          ] }
      ] },

    /* ── 全息VR館 ── */
    { id: 'vr', n: '全息VR館', en: 'HOLO VR ARENA', sub: '買體驗券，玩節奏、太空、動捕舞', desc: '黑色的空間裡浮著藍紫色的光點，戴上頭盔就能去任何地方。', open: [12, 24], w: 680,
      theme: { wall: '#140E24', wall2: '#0A0818', floor: 'metal', fc: '#2A2040', trim: '#B04AF0', light: 'neon', deco: 'glass' }, sign: 'HOLO VR',
      npc: [{ n: '小藍・VR 引導員', x: 90, lines: ['先到閘門買體驗券喔，一張玩一項。', '頭盔用完我們會消毒，請放心。', '覺得頭暈就馬上拿下來休息。'], hours: [12, 24] }],
      objs: [
        { id: 'gate', n: '入場閘門', k: 'gate', x: 20, c: '#2A2040', c2: '#B04AF0', code: 'VR-001', desc: '刷券就能進入體驗區。',
          acts: [
            { t: '買一張體驗券', m: 3, cost: 350, give: { 'ac.vrpass': 1 }, msg: ['券上印著會動的全息圖案。', '引導員幫你調好頭盔尺寸。'] },
            { t: '買三張套票', m: 3, cost: 900, give: { 'ac.vrpass': 3 }, msg: ['套票比較划算。', '一次玩個過癮。'] }
          ] },
        { id: 'rhythm', n: '全息節奏艙', k: 'booth', x: 110, c: '#3A1A6A', c2: '#F04AD0', code: 'VR-010', desc: '光之音符會從四面八方飛過來。',
          acts: [
            { t: '玩《星塵節拍》', m: 20, take: { 'ac.vrpass': 1 }, fx: { mood: 12, energy: -8 }, skill: { dance: 1, sport: 1 }, game: { id: 'rhythm', bpm: 132, len: 30, lanes: 4, title: '星塵節拍' }, msg: ['滿場都是你打碎的星星。', '最後一段連打，手臂都痠了。'], ex: 'laugh' },
            { t: '看別人的重播', m: 10, fx: { mood: 3 }, msg: ['排行榜第一名是一個國中生。', '原來那一段可以用雙手交叉打。'] }
          ] },
        { id: 'space', n: '太空漫步艙', k: 'booth', x: 200, c: '#1A2A5A', c2: '#4AD0F0', code: 'VR-020', desc: '模擬無重力的太空站。',
          acts: [
            { t: '對接太空站', m: 25, take: { 'ac.vrpass': 1 }, fx: { mood: 10 }, skill: { sport: 1 }, game: { id: 'timing', label: '太空對接', verb: '對接', rounds: 4, zone: 0.12, speed: 0.8 }, msg: ['對接成功，地球在窗外慢慢轉。', '太空人向你揮手。'], ex: 'happy' },
            { t: '在太空看日出', m: 15, take: { 'ac.vrpass': 1 }, fx: { mood: 14 }, msg: ['藍色的地平線上冒出一道金光。', '安靜到只聽得見自己呼吸。'] }
          ] },
        { id: 'stage', n: '動作捕捉舞台', k: 'stage', x: 290, c: '#2A2040', c2: '#B04AF0', code: 'VR-030', desc: '踩上去，你的動作會變成全息舞者。',
          acts: [
            { t: '模仿全息舞者', m: 20, take: { 'ac.vrpass': 1 }, fx: { mood: 10, energy: -8 }, skill: { dance: 2 }, game: { id: 'simon', pads: ['左手', '右手', '左腳', '右腳'], rounds: 5 }, msg: ['全息舞者和你同步了。', '最後一個動作，全場燈光一起亮起。'], ex: 'laugh' },
            { t: '自由跳一段', m: 15, fx: { mood: 8, energy: -6 }, skill: { dance: 1 }, msg: ['你的全息分身在半空中轉圈。', '動作被錄下來，變成了一段小影片。'] }
          ] },
        { id: 'locker', n: '頭盔消毒櫃', k: 'locker', x: 470, c: '#3A3050', c2: '#4AF0B0', code: 'VR-040', desc: '紫外線燈會發出淡淡的光。', dirt: true,
          acts: [
            { t: '消毒頭盔', m: 10, clean: true, skill: { work: 1 }, fx: { hygiene: 4 }, msg: ['紫光亮起，頭盔乾乾淨淨。', '引導員說謝謝你幫忙。'] },
            { t: '寄放隨身物品', m: 2, fx: { energy: 2 }, msg: ['手機和錢包都鎖好了。', '可以放心玩了。'] }
          ] },
        { id: 'sofa', n: '休息沙發', k: 'sofa', x: 560, c: '#4A2A6A', c2: '#B04AF0', code: 'VR-050', desc: '玩完頭暈的人可以在這裡坐一下。',
          acts: [
            { t: '坐下休息', m: 20, fx: { energy: 10, mood: 2 }, msg: ['眼睛慢慢適應現實的光線。', '喝了一口水，好多了。'] },
            { t: '和陌生人分享心得', m: 15, fx: { mood: 6 }, msg: ['對方說太空站那關他看了三次日出。', '交換了彼此的最高分。'], ex: 'smile' }
          ] },
        { id: 'screen', n: '排行榜螢幕', k: 'screen', x: 280, y: 30, c: '#0A0818', c2: '#F04AD0', txt: 'HOLO VR', code: 'VR-060', desc: '顯示今天的最高分。',
          acts: [
            { t: '登錄最高分', m: 3, need: { flag: 'ac_vr_played' }, skill: { sport: 1 }, fx: { mood: 4 }, msg: ['你的暱稱出現在第五名。', '後面立刻有人擠掉你了。'] },
            { t: '看今日排行', m: 5, flag: { ac_vr_played: 1 }, fx: { mood: 2 }, msg: ['第一名的分數高到不可思議。', '你決定把它設為目標。'] }
          ] }
      ] },

    /* ── 智慧家居體驗館 ── */
    { id: 'smarthome', n: '智慧家居體驗館', en: 'SMART HOME LAB', sub: '燈光、家電、自動化情境全都能玩', desc: '一間會聽話的樣品屋：說一句話，燈就亮、窗簾就拉開。', open: [10, 20], w: 720,
      theme: { wall: '#F4F0EA', wall2: '#D8D0C4', floor: 'wood', fc: '#C8A880', trim: '#4AB0A0', light: 'warm', deco: 'plain' }, sign: 'SMART HOME',
      npc: [{ n: '小慧・展示顧問', x: 440, lines: ['中控面板可以一鍵切換情境喔。', '試試看幫洗衣機設定烘乾。', '我們最受歡迎的是派對燈光模式。'], hours: [10, 20] }],
      objs: [
        { id: 'lamp', n: '智慧落地燈', k: 'lamp', x: 20, h: 130, c: '#E8E0D0', c2: '#F0D080', code: 'SH-001', desc: '可以調色溫，還有派對模式。', states: ['關燈', '暖光', '冷光', '派對模式'],
          acts: [
            { t: '說「開燈」', m: 1, set: 1, fx: { mood: 2 }, msg: ['燈亮了，暖暖的黃光。', '「好的，已為您開燈。」'] },
            { t: '切換冷光', m: 1, set: 2, skill: { code: 1 }, msg: ['白光讓人變得專心。', '適合讀書的顏色。'] },
            { t: '開啟派對模式', m: 2, set: 3, fx: { mood: 6 }, msg: ['七彩燈光轉來轉去！', '小慧也跟著跳了兩下。'], ex: 'laugh' },
            { t: '說「關燈」', m: 1, set: 0, msg: ['房間暗了下來。', '「晚安。」燈說。'] }
          ] },
        { id: 'sofa', n: '感應沙發', k: 'sofa', x: 60, c: '#6A8A9A', c2: '#E8E0D0', code: 'SH-010', desc: '坐下就會自動調整靠背角度。',
          acts: [
            { t: '試坐感應沙發', m: 15, fx: { energy: 8, mood: 4 }, msg: ['靠背自動往後傾，好舒服。', '差點在展示館睡著。'] },
            { t: '開按摩功能', m: 20, cost: 50, fx: { energy: 12, mood: 6 }, msg: ['肩膀的結都鬆開了。', '投幣式按摩，值得。'] }
          ] },
        { id: 'speaker', n: '智慧音箱', k: 'speaker', x: 180, c: '#3A4A5A', c2: '#4AB0A0', code: 'SH-020', desc: '會回話，也會講冷笑話。', states: ['待機', '播放中'],
          acts: [
            { t: '播放輕音樂', m: 2, need: { state: 0 }, set: 1, fx: { mood: 5 }, msg: ['房間裡流出鋼琴聲。', '是鐘樓的那段旋律？'] },
            { t: '停止播放', m: 1, need: { state: 1 }, set: 0, msg: ['安靜下來了。', '「需要時再叫我。」'] },
            { t: '請它講冷笑話', m: 3, fx: { mood: 4 }, msg: ['「為什麼電腦很冷？因為它有很多視窗。」', '「什麼東西越洗越髒？答案是：水。」'], ex: 'laugh' }
          ] },
        { id: 'robot', n: '家務機器人', k: 'robot', x: 240, c: '#F0F0F0', c2: '#4AB0A0', code: 'SH-030', desc: '會掃地、會收衣服，還會跟你說晚安。', states: ['充電中', '打掃中'],
          acts: [
            { t: '派它去打掃', m: 5, need: { state: 0 }, set: 1, fx: { mood: 3 }, msg: ['它哼著歌開始掃地。', '連沙發底下都掃到了。'] },
            { t: '叫它回去充電', m: 2, need: { state: 1 }, set: 0, msg: ['它乖乖回到充電座。', '充電燈變成橘色。'] }
          ] },
        { id: 'fridge', n: '智慧冰箱', k: 'fridge', x: 300, c: '#D8DCE0', c2: '#4AB0A0', code: 'SH-040', desc: '門上的螢幕會提醒你牛奶快過期了。', states: ['一般模式', '節能模式'],
          acts: [
            { t: '切換節能模式', m: 1, set: 'toggle', skill: { code: 1 }, msg: ['省電圖示亮了起來。', '螢幕顯示：「本月可省下一杯咖啡錢。」'] },
            { t: '拿一瓶樣品飲料', m: 2, give: { drink: 1 }, daily: 1, msg: ['冰箱說：「請慢用。」', '是一瓶氣泡檸檬水。'] }
          ] },
        { id: 'washer', n: '智慧洗衣機', k: 'washer', x: 370, c: '#E8ECF0', c2: '#4A8AB0', code: 'SH-050', desc: '手機就能遠端控制。', states: ['待機', '洗衣中', '烘乾中'], dirt: true,
          acts: [
            { t: '啟動洗衣', m: 5, need: { state: 0 }, set: 1, skill: { work: 1 }, msg: ['滾筒開始轉，泡泡在窗口跳舞。', '預計四十分鐘完成。'] },
            { t: '設定烘乾', m: 5, need: { state: 1 }, set: 2, skill: { code: 1 }, msg: ['切換到低溫烘乾。', '螢幕顯示：完成後會播一段音樂。'] },
            { t: '取出衣物', m: 5, need: { state: 2 }, set: 0, fx: { mood: 4 }, msg: ['衣服暖暖香香的。', '烘得剛好，不會皺。'] },
            { t: '清潔濾網', m: 10, clean: true, msg: ['濾網上都是棉絮。', '洗衣機發出開心的提示音。'] }
          ] },
        { id: 'panel', n: '中控面板', k: 'kiosk', x: 440, c: '#2A3A4A', c2: '#4AF0D0', code: 'SH-060', desc: '一個面板控制全屋。',
          acts: [
            { t: '一鍵「回家情境」', m: 10, skill: { code: 1 }, fx: { mood: 4 }, game: { id: 'simon', pads: ['燈光', '窗簾', '空調', '音樂'], rounds: 4 }, msg: ['燈亮、窗簾開、音樂響，全屋歡迎你回家。', '順序全對，面板放了一朵煙火。'] },
            { t: '撰寫自動化規則', m: 30, skill: { code: 2 }, flag: { ac_smart_rule: 1 }, game: { id: 'craft', steps: [['觸發條件', ['天黑時', '起床時', '出門時']], ['執行動作', ['開燈', '播放音樂', '關冷氣']], ['範圍', ['客廳', '臥室', '全屋']]], order: false, name: '自動化規則' }, msg: ['規則存好了：天黑時，客廳自動開燈。', '小慧說可以把這招用在自己家。'] }
          ] },
        { id: 'bed', n: '智慧床', k: 'bed', x: 520, c: '#E8E0F0', c2: '#8A7AB0', code: 'SH-070', desc: '會偵測你的睡眠，早上用光叫你起床。',
          acts: [
            { t: '試躺一下', m: 20, fx: { energy: 10, mood: 3 }, msg: ['床墊自己調成你喜歡的軟硬度。', '燈光慢慢變暗，好像真的要睡了。'], ex: 'sleepy' },
            { t: '看睡眠報告', m: 5, skill: { read: 1 }, msg: ['報告說你剛剛「深度放鬆了三分鐘」。', '原來翻身次數也會被記錄。'] }
          ] },
        { id: 'curtain', n: '電動窗簾', k: 'window', x: 300, y: 36, w: 120, h: 70, c: '#D8E8F0', c2: '#C8B8A0', code: 'SH-080', desc: '說「早安」就會自動打開。', states: ['關上', '拉開'],
          acts: [
            { t: '說「早安」', m: 1, need: { state: 0 }, set: 1, fx: { mood: 3 }, msg: ['窗簾緩緩打開，陽光灑進來。', '外面看得到鐘樓。'] },
            { t: '說「晚安」', m: 1, need: { state: 1 }, set: 0, msg: ['窗簾慢慢闔上。', '房間變得像夜晚一樣。'] }
          ] }
      ] }
  ]
});
