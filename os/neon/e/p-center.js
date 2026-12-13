/* 新霓市・霓虹中心區（center）場所資料包｜格式見 docs/neon-city/entry-venues.md */
(window.NEON_PACKS = window.NEON_PACKS || []).push({
  did: 'center',
  items: {
    'ce.onigiri': { n: '鮭魚飯糰', eat: { hunger: 14, mood: 2 } },
    'ce.oden': { n: '關東煮一碗', eat: { hunger: 18, mood: 5 } },
    'ce.coffee': { n: '超商美式咖啡', eat: { energy: 10, mood: 2 } },
    'ce.lunchbox': { n: '商業午餐便當', eat: { hunger: 28, mood: 3 } },
    'ce.staff_card': { n: '星環商業塔員工識別證' },
    'ce.queue_ticket': { n: '銀行號碼牌' },
    'ce.bankbook': { n: '中央銀行存摺' },
    'ce.receipt': { n: '繳費收據' },
    'ce.report': { n: '星環市場週報' },
    'ce.lip_balm': { n: '潤色護唇膏' },
    'ce.perfume': { n: '城市香氛小樣' },
    'ce.scarf': { n: '虹光百貨絲巾' },
    'ce.room_key': { n: '星鑽酒店房卡' },
    'ce.breakfast': { n: '客房早餐盤', eat: { hunger: 30, mood: 10 } },
    'ce.citizen_card': { n: '新霓市民卡' },
    'ce.parcel': { n: '待寄包裹' },
    'ce.stamp': { n: '紀念郵票' },
    'ce.postcard': { n: '城市風景明信片' },
    'ce.lost_tag': { n: '撿到的行李吊牌' },
    'ce.thanks_card': { n: '失主寄來的謝卡' },
    'ce.bento_rail': { n: '中央車站鐵路便當', eat: { hunger: 32, mood: 6 } },
    'ce.steak': { n: '雲頂炙燒牛排', eat: { hunger: 38, mood: 12 } },
    'ce.souffle': { n: '雲朵舒芙蕾', eat: { hunger: 14, mood: 14 } },
    'ce.sky_ticket': { n: '觀景塔門票' },
    'ce.keychain': { n: '觀景塔紀念鑰匙圈' }
  },
  venues: [
    {
      id: 'store', n: '24 小時便利商店', en: '24H MART', sub: '零食、飲料、食材，還能打工收銀',
      desc: '自動門叮咚一聲打開，冷氣、關東煮的香味和店員的「歡迎光臨」一起迎面而來。',
      open: [0, 24], w: 700, sign: 'OPEN 24H',
      theme: { wall: '#F4F7F2', wall2: '#D8E6DA', floor: 'tile', fc: '#E6E9EC', trim: '#2FA36B', light: 'cool', deco: 'tile' },
      npc: [
        { n: '阿傑・大夜店員', x: 260, hours: [22, 30], lines: ['大夜班最熱鬧的時候是凌晨兩點。', '要不要來打工？收銀我教你。', '關東煮的蘿蔔今天燉得剛好。'] },
        { n: '美玲姊・店長', x: 360, hours: [8, 22], lines: ['找錢要數兩次，客人才放心。', '飯糰要正面朝外擺，看起來才好吃。', '打工一天一班就好，別太累。'] }
      ],
      objs: [
        { id: 'snack', n: '零食貨架', k: 'shelf', x: 20, code: 'ST-001', c: '#F2C14E', c2: '#2FA36B', desc: '洋芋片、餅乾、軟糖，季節限定口味放在最上層。',
          acts: [
            { t: '買零食', m: 5, cost: 60, give: { snack: 1 }, msg: ['買了一包草莓夾心餅乾。', '海鹽洋芋片，經典口味。', '限定的桂花軟糖，嚐鮮一下。'] },
            { t: '補貨上架', m: 20, skill: { work: 1 }, fx: { energy: -3 }, msg: ['把快過期的往前排，新的往後放。', '貨架整齊得像拼圖。'] }
          ] },
        { id: 'ingredient', n: '生鮮食材櫃', k: 'shelf', x: 100, code: 'ST-002', c: '#8FD18A', desc: '雞蛋、豆腐、青菜和冷凍水餃。',
          acts: [
            { t: '買食材', m: 10, cost: 150, give: { ingredient: 2 }, msg: ['買了麵條和青菜。', '一盒雞蛋加一塊嫩豆腐。'] },
            { t: '看今日特價', m: 3, skill: { biz: 1 }, msg: ['高麗菜今天第二顆半價。'] }
          ] },
        { id: 'fridge', n: '飲料冷藏櫃', k: 'fridge', x: 180, code: 'ST-003', c: '#DDF0FF', desc: '玻璃門一開，冷氣撲面。',
          acts: [
            { t: '買飲料', m: 3, cost: 45, give: { drink: 1 }, msg: ['一罐冰冰的蜜桃汽水。', '無糖綠茶，清爽。'] },
            { t: '買兩瓶第二件六折', m: 3, cost: 72, give: { drink: 2 }, msg: ['划算！'] }
          ] },
        { id: 'register', n: '收銀台', k: 'register', x: 240, code: 'ST-004', c: '#2FA36B', c2: '#FFFFFF', desc: '條碼機、發票機和找零盒。',
          acts: [
            { t: '打工收銀班', m: 120, need: { st: { energy: 20 } }, earn: 560, daily: 1, skill: { work: 2, biz: 1 }, fx: { energy: -14 }, ex: 'serious',
              game: { id: 'cashier', customers: 4, goods: [['鮭魚飯糰', 35], ['關東煮', 60], ['美式咖啡', 45], ['蜜桃汽水', 30], ['草莓餅乾', 55], ['茶葉蛋', 13], ['御便當', 89]] },
              msg: ['兩小時下來找零一次都沒錯，店長拍拍你。', '有個阿伯說你笑起來很親切。'] },
            { t: '買鮭魚飯糰', m: 2, cost: 40, give: { 'ce.onigiri': 1 }, msg: ['照著箭頭撕開包裝，海苔脆脆的。'] }
          ] },
        { id: 'oden', n: '關東煮鍋', k: 'counter', x: 330, code: 'ST-005', c: '#C8A070', c2: '#FFFFFF', desc: '白蘿蔔、魚板、玉米、米血在湯裡慢慢燉。',
          acts: [
            { t: '夾一碗關東煮', m: 5, cost: 75, give: { 'ce.oden': 1 }, msg: ['蘿蔔、米血、魚豆腐，再加一匙甜辣醬。'] },
            { t: '幫忙補關東煮', m: 15, skill: { cook: 1, work: 1 }, msg: ['把新的竹輪放進湯裡排好。'] }
          ] },
        { id: 'coffee', n: '自助咖啡機', k: 'oven', x: 440, code: 'ST-006', c: '#3A3A3A', c2: '#C8A070', desc: '一按就有現磨美式，但要記得清潔。',
          dirt: true, states: ['正常', '暫停服務'],
          acts: [
            { t: '買一杯美式', m: 3, cost: 45, need: { state: 0 }, give: { 'ce.coffee': 1 }, msg: ['現磨的香味在店裡散開。'] },
            { t: '掛上暫停牌清潔', m: 15, clean: true, set: 1, skill: { work: 1 }, msg: ['把咖啡渣倒掉，噴嘴擦乾淨。'] },
            { t: '恢復服務', m: 1, set: 0, msg: ['把暫停牌拿掉。'] }
          ] },
        { id: 'magazine', n: '雜誌書報架', k: 'bookcase', x: 510, w: 60, code: 'ST-007', c: '#5A8A6A', desc: '城市週刊、漫畫週刊和料理雜誌。',
          acts: [
            { t: '翻料理雜誌', m: 15, skill: { cook: 1 }, fx: { mood: 3 }, msg: ['學到一道電鍋番茄燉飯。'] },
            { t: '看城市週刊', m: 15, skill: { read: 1 }, msg: ['頭條是「中央車站失物招領年度溫馨故事」。'] }
          ] },
        { id: 'seat', n: '窗邊用餐區', k: 'table', x: 590, w: 90, code: 'ST-008', c: '#E0E6E0', desc: '對著馬路的高腳桌。',
          acts: [
            { t: '吃飯糰配飲料', m: 10, need: { item: { 'ce.onigiri': 1, drink: 1 } }, take: { 'ce.onigiri': 1, drink: 1 }, fx: { hunger: 18, mood: 6 }, ex: 'x22a', msg: ['看著路上的車燈吃完一頓簡單的飯。'] },
            { t: '坐著發呆', m: 15, fx: { energy: 5, mood: 3 }, msg: ['外面下起小雨，玻璃上流著霓虹的顏色。'] }
          ] },
        { id: 'clock', n: '店內時鐘', k: 'clock', x: 340, y: 30, code: 'ST-009', desc: '旁邊貼著「微笑服務」。',
          acts: [
            { t: '看看時間', m: 1, fx: { mood: 1 }, msg: ['分針剛好走到整點。'] },
            { t: '對時', m: 3, skill: { work: 1 }, msg: ['把時鐘調快了一分鐘。'] }
          ] }
      ]
    },
    {
      id: 'plaza', n: '全息廣場', en: 'HOLO PLAZA', sub: '巨型全息廣告牆與街頭表演',
      desc: '高樓之間的大廣場，全息投影在頭頂播著城市新聞，噴水池邊有人在彈唱。',
      open: [0, 24], w: 900, sign: 'HOLO PLAZA',
      theme: { floor: 'stone', fc: '#8A8FA0', trim: '#5A6070', light: 'neon', outdoor: true },
      npc: [{ n: '小樹・街頭藝人', x: 420, hours: [16, 24], lines: ['想一起唱嗎？我幫你伴奏。', '街頭表演要先跟市政府登記喔。', '觀眾停下來的那一刻最開心了。'] }],
      objs: [
        { id: 'holo', n: '全息廣告牆', k: 'screen', x: 300, y: 20, w: 220, h: 90, txt: 'NEON NEWS', code: 'PZ-001', desc: '輪播城市新聞、天氣和新片預告。',
          states: ['城市新聞', '廣告輪播'],
          acts: [
            { t: '切換頻道', m: 1, set: 'toggle', msg: ['畫面換成了廣告輪播。', '回到城市新聞。'] },
            { t: '看城市新聞', m: 10, need: { state: 0 }, skill: { read: 1 }, msg: ['新聞說今晚觀景塔可以看到流星。', '市政府公布了新的公園計畫。'] },
            { t: '看廣告發想', m: 10, need: { state: 1 }, skill: { biz: 1, art: 1 }, msg: ['一支只用三種顏色的廣告，好吸睛。'] }
          ] },
        { id: 'fountain', n: '光之噴水池', k: 'fountain', x: 40, code: 'PZ-002', c: '#8FE3FF', c2: '#C0C8D8', desc: '水柱隨音樂變色。',
          acts: [
            { t: '坐在池邊吹風', m: 20, fx: { mood: 8, energy: 4 }, ex: 'smile', msg: ['水霧在燈光下閃著彩虹。'] },
            { t: '拍噴水夜景', m: 10, skill: { photo: 1 }, game: { id: 'timing', label: '水柱最高點', verb: '快門', rounds: 3, zone: 0.15, speed: 1.2 }, fx: { mood: 4 }, msg: ['抓到水柱噴到最高的瞬間！'] }
          ] },
        { id: 'stage', n: '街頭表演區', k: 'stage', x: 200, code: 'PZ-003', c: '#5A6070', c2: '#FF6EC7', desc: '地上畫了一個圈，是登記過的表演位。',
          acts: [
            { t: '街頭表演', m: 60, need: { st: { energy: 20 }, flag: 'ce_busker' }, earn: 450, daily: 1, skill: { music: 2, act: 1 }, fx: { energy: -12, mood: 10 }, game: { id: 'rhythm', title: '廣場即興', bpm: 116, len: 30, lanes: 3 }, ex: 'happy', msg: ['圍觀的人越來越多，琴盒裡滿是打賞。', '一個小朋友跟著你的歌跳舞。'] },
            { t: '看街頭表演', m: 20, fx: { mood: 8 }, skill: { music: 1 }, msg: ['小樹的吉他聲在大樓間回盪。'] }
          ] },
        { id: 'busker', n: '街頭藝人登記機', k: 'kiosk', x: 390, code: 'PZ-004', c: '#3A4060', c2: '#7CFFB2', desc: '掃市民卡就能登記表演時段。',
          acts: [
            { t: '登記街頭表演', m: 10, need: { item: { 'ce.citizen_card': 1 } }, flag: { ce_busker: 1 }, msg: ['登記成功，你可以在廣場表演了。'] },
            { t: '查看表演時段', m: 3, skill: { biz: 1 }, msg: ['晚上七點到九點最熱門。'] }
          ] },
        { id: 'bench', n: '廣場長椅', k: 'bench', x: 460, code: 'PZ-005', c: '#7A5A40', desc: '可以看全息廣告的好位置。',
          acts: [
            { t: '坐著看人', m: 20, fx: { mood: 5, energy: 5 }, msg: ['上班族、學生、遛狗的人，每個人都有自己的故事。'] },
            { t: '吃關東煮', m: 10, need: { item: { 'ce.oden': 1 } }, take: { 'ce.oden': 1 }, fx: { hunger: 18, mood: 6 }, ex: 'x22a', msg: ['熱湯暖到心裡。'] }
          ] },
        { id: 'lamp', n: '霓虹路燈', k: 'lamp', x: 580, code: 'PZ-006', c: '#FF6EC7', desc: '晚上會變成粉紫色。',
          states: ['白光', '霓虹'],
          acts: [
            { t: '按下互動鈕', m: 1, set: 'toggle', msg: ['路燈變成粉紫色。', '回到白光。'] },
            { t: '在燈下拍照', m: 5, skill: { photo: 1 }, fx: { mood: 4 }, msg: ['霓虹燈下的自拍好有電影感。'] }
          ] },
        { id: 'statue', n: '城市守望者雕像', k: 'statue', x: 640, code: 'PZ-007', c: '#B0B4C0', desc: '一個仰望天空的人形雕像，基座刻著城市建立年份。',
          acts: [
            { t: '讀碑文', m: 5, skill: { read: 1 }, msg: ['「每一盞燈下，都有一個回家的人。」'] },
            { t: '素描雕像', m: 30, skill: { art: 2 }, fx: { mood: 4 }, msg: ['你的素描抓到了雕像仰頭的角度。'] }
          ] },
        { id: 'tree', n: '廣場行道樹', k: 'tree', x: 720, code: 'PZ-008', c: '#3E8A4F', desc: '樹上纏著小燈泡。',
          acts: [
            { t: '在樹下乘涼', m: 15, fx: { energy: 6, mood: 3 }, msg: ['樹葉沙沙響。'] },
            { t: '撿拾垃圾', m: 15, skill: { work: 1 }, fx: { mood: 4, hygiene: -2 }, msg: ['順手撿了幾個飲料罐，廣場乾淨多了。'] }
          ] }
      ]
    },
    {
      id: 'tower', n: '星環商業塔', en: 'RING TOWER', sub: '辦公室、面試、上班打卡與會議',
      desc: '玻璃帷幕的大樓，電梯直達 38 樓的開放式辦公室，窗外是整個中心區。',
      open: [8, 20], w: 820, sign: 'RING CORP',
      theme: { wall: '#E8ECF2', wall2: '#C8D0DC', floor: 'carpet', fc: '#5A6A80', trim: '#2A6FDB', light: 'cool', deco: 'glass' },
      npc: [
        { n: '陳經理・人資主管', x: 40, hours: [9, 18], lines: ['面試只問三件事：你會什麼、想學什麼、怎麼合作。', '識別證要隨身帶。', '加班可以，但記得吃晚餐。'] },
        { n: '林小安・同事', x: 420, hours: [9, 19], lines: ['報表系統有點卡，重開就好。', '下午茶我請！', '週會別緊張，大家都很好說話。'] }
      ],
      objs: [
        { id: 'reception', n: '人資櫃檯', k: 'counter', x: 20, code: 'TW-001', c: '#2A6FDB', c2: '#FFFFFF', desc: '徵才海報貼在櫃檯側面。',
          acts: [
            { t: '參加企業面試', m: 60, need: { noflag: 'ce_hired' }, skill: { biz: 2, work: 1 }, fx: { energy: -8 }, flag: { ce_hired: 1 }, give: { 'ce.staff_card': 1 }, daily: 1, ex: 'serious',
              game: { id: 'quiz', pick: 4, pass: 60, qs: [
                ['同事請你幫忙但你手上工作很多，比較好的做法是？', ['直接無視', '說明進度並約好時間', '全部答應然後熬夜'], 1],
                ['開會前最該先準備的是？', ['議程與資料', '漂亮的筆', '零食'], 0],
                ['寄重要郵件前要做什麼？', ['檢查收件人與附件', '加很多表情符號', '直接寄出'], 0],
                ['發現自己做錯了報表，應該？', ['藏起來', '盡快告知並修正', '怪給別人'], 1],
                ['「KPI」通常指的是？', ['關鍵績效指標', '公司午餐菜單', '員工旅遊地點'], 0],
                ['跨部門合作最重要的是？', ['清楚溝通分工', '誰聲音大聽誰的', '各做各的'], 0]
              ] }, msg: ['人資把識別證遞給你：「下週一報到！」', '面試官說：「你的回答很踏實。」'] },
            { t: '詢問職缺', m: 10, skill: { biz: 1 }, msg: ['目前在找行政助理和數據專員。'] }
          ] },
        { id: 'gate', n: '員工門禁閘門', k: 'gate', x: 130, code: 'TW-002', c: '#7A8AA0', desc: '刷識別證進辦公區。',
          acts: [
            { t: '刷卡進辦公區', m: 2, need: { item: { 'ce.staff_card': 1 } }, fx: { mood: 2 }, flag: { ce_badge_in: 1 }, msg: ['嗶，綠燈亮起。'] },
            { t: '換訪客證參觀', m: 10, need: { noflag: 'ce_hired' }, skill: { biz: 1 }, msg: ['訪客證掛在脖子上，在大廳繞了一圈。'] }
          ] },
        { id: 'desk', n: '你的工位', k: 'desk', x: 220, code: 'TW-003', c: '#C8D0DC', c2: '#2A6FDB', desc: '雙螢幕電腦、便利貼和一盆多肉。',
          states: ['未打卡', '上班中'],
          acts: [
            { t: '打卡上班', m: 2, need: { flag: 'ce_hired', state: 0, hour: [8, 12] }, set: 1, msg: ['嗶，打卡成功。今天也加油。'] },
            { t: '處理報表', m: 90, need: { state: 1 }, skill: { work: 2, code: 1 }, fx: { energy: -10 }, game: { id: 'sort', bins: ['收入', '支出', '待確認'], n: 10, items: [['客戶訂單款', 0], ['廣告收入', 0], ['授權費', 0], ['辦公室租金', 1], ['水電費', 1], ['影印紙採購', 1], ['員工午餐補助', 1], ['金額空白的單據', 2], ['沒簽名的發票', 2], ['日期錯誤的收據', 2], ['講座報名費收入', 0]] }, msg: ['報表對齊了，主管說數字很乾淨。'] },
            { t: '打卡下班領日薪', m: 2, need: { state: 1, hour: [16, 20] }, set: 0, earn: 1400, daily: 1, skill: { work: 1 }, msg: ['今天的日薪入帳，辛苦了。', '關機、收桌、打卡，回家。'] }
          ] },
        { id: 'meeting', n: '會議室長桌', k: 'table', x: 330, w: 130, code: 'TW-004', c: '#5A6A80', desc: '投影幕已經放下來了。',
          acts: [
            { t: '參加週會', m: 60, need: { flag: 'ce_hired' }, skill: { biz: 2 }, fx: { energy: -6 }, game: { id: 'simon', pads: ['業務', '設計', '工程', '行政'], rounds: 5 }, msg: ['你記住了每個部門的報告順序，主管點名表揚。'] },
            { t: '做簡報', m: 45, need: { flag: 'ce_hired' }, skill: { biz: 2, art: 1 }, fx: { energy: -6 }, game: { id: 'timing', label: '簡報節奏', verb: '換頁', rounds: 4, zone: 0.15, speed: 1 }, msg: ['最後一頁放出來時，大家拍手了。'] }
          ] },
        { id: 'printer', n: '影印機', k: 'washer', x: 490, w: 60, code: 'TW-005', c: '#E0E0E0', desc: '總是在最需要的時候卡紙。',
          states: ['正常', '卡紙'],
          acts: [
            { t: '印會議資料', m: 5, need: { state: 0 }, set: 1, skill: { work: 1 }, msg: ['印到第三十份……卡紙了。'] },
            { t: '排除卡紙', m: 10, need: { state: 1 }, set: 0, skill: { work: 1 }, msg: ['抽出一張皺巴巴的紙，機器又活過來了。'] }
          ] },
        { id: 'pantry', n: '茶水間', k: 'counter', x: 570, code: 'TW-006', c: '#FFFFFF', c2: '#C8A070', desc: '咖啡機、微波爐和同事的零食櫃。',
          dirt: true,
          acts: [
            { t: '泡咖啡', m: 5, give: { 'ce.coffee': 1 }, daily: 2, msg: ['公司咖啡免費，好感動。'] },
            { t: '買午餐便當', m: 5, cost: 110, give: { 'ce.lunchbox': 1 }, msg: ['今天是三杯雞便當。'] },
            { t: '整理茶水間', m: 15, clean: true, skill: { work: 1 }, fx: { mood: 3 }, msg: ['把杯子洗乾淨，同事說謝謝。'] }
          ] },
        { id: 'window', n: '38 樓落地窗', k: 'window', x: 600, y: 36, w: 160, h: 90, code: 'TW-007', c: '#8FC8FF', desc: '整個中心區在腳下。',
          acts: [
            { t: '看窗外放空', m: 10, fx: { mood: 6, energy: 3 }, msg: ['車流像發光的河。'] },
            { t: '伸展休息', m: 10, fx: { energy: 6 }, skill: { sport: 1 }, msg: ['肩膀咔一聲，舒服。'] }
          ] },
        { id: 'plant', n: '辦公室龜背芋', k: 'plant', x: 690, code: 'TW-008', c: '#3E8A4F', desc: '大家輪流照顧。',
          acts: [
            { t: '澆水', m: 2, skill: { garden: 1 }, daily: 1, msg: ['葉子又長出一個新裂口。'] },
            { t: '擦葉子', m: 5, fx: { mood: 2 }, msg: ['亮晶晶的。'] }
          ] }
      ]
    },
    {
      id: 'bank', n: '中央銀行', en: 'CENTRAL BANK', sub: '抽號碼牌、開戶、ATM 與繳費',
      desc: '挑高的大理石大廳安安靜靜，叫號聲「叮咚」一響，大家都抬頭看。',
      open: [9, 16], w: 720, sign: 'CENTRAL BANK',
      theme: { wall: '#EDE6D8', wall2: '#C9B99A', floor: 'stone', fc: '#D8D0C0', trim: '#8A6A2A', light: 'warm', deco: 'panel' },
      npc: [
        { n: '何專員・櫃員', x: 330, hours: [9, 16], lines: ['請先抽號碼牌，叫到號再過來喔。', '存摺要記得定期補登。', '理財不急，先把緊急預備金存好。'] },
        { n: '保全大叔', x: 20, hours: [9, 16], lines: ['ATM 在左邊，有問題可以問我。', '密碼要用手遮住喔。'] }
      ],
      objs: [
        { id: 'numbers', n: '號碼牌機', k: 'kiosk', x: 30, code: 'BK-001', c: '#8A6A2A', c2: '#FFFFFF', desc: '選「一般存提」或「開戶／理財」。',
          acts: [
            { t: '抽號碼牌', m: 1, give: { 'ce.queue_ticket': 1 }, daily: 3, msg: ['號碼是 A-047，前面還有三位。', '號碼是 B-012。'] },
            { t: '看叫號螢幕', m: 5, fx: { mood: -1 }, msg: ['叮咚，「A-045 請到三號櫃檯」。'] }
          ] },
        { id: 'atm', n: 'ATM 自動櫃員機', k: 'atm', x: 90, code: 'BK-002', c: '#5A6A80', c2: '#8FE3FF', desc: '可查詢餘額、補登存摺（N¥ 新霓幣）。',
          acts: [
            { t: '查詢餘額', m: 2, skill: { biz: 1 }, msg: ['螢幕上的 N¥ 數字，讓你決定晚餐吃什麼。'] },
            { t: '補登存摺', m: 3, need: { item: { 'ce.bankbook': 1 } }, skill: { biz: 1 }, fx: { mood: 2 }, msg: ['存摺吱吱吱地印出一排數字。'] }
          ] },
        { id: 'bench', n: '等候長椅', k: 'bench', x: 150, code: 'BK-003', c: '#8A6A2A', desc: '旁邊放著理財小冊子。',
          acts: [
            { t: '坐著等叫號', m: 15, fx: { energy: 4 }, msg: ['你數著大理石地板的花紋等待。'] },
            { t: '讀理財小冊', m: 15, skill: { biz: 1, read: 1 }, msg: ['「先存再花」這四個字印得特別大。'] }
          ] },
        { id: 'teller', n: '臨櫃服務台', k: 'counter', x: 260, w: 140, code: 'BK-004', c: '#C9B99A', c2: '#8A6A2A', desc: '玻璃隔板後面，專員正在點鈔。',
          acts: [
            { t: '開立帳戶', m: 30, need: { item: { 'ce.queue_ticket': 1 }, noflag: 'ce_bank_acct' }, take: { 'ce.queue_ticket': 1 }, flag: { ce_bank_acct: 1 }, give: { 'ce.bankbook': 1 }, skill: { biz: 1 }, msg: ['專員把一本嶄新的存摺推給你：「歡迎成為中央銀行的客戶。」'] },
            { t: '理財諮詢', m: 40, need: { item: { 'ce.queue_ticket': 1 }, flag: 'ce_bank_acct' }, take: { 'ce.queue_ticket': 1 }, skill: { biz: 2 },
              game: { id: 'quiz', pick: 4, qs: [
                ['緊急預備金一般建議準備幾個月的生活費？', ['半個月', '3～6 個月', '5 年'], 1],
                ['把錢分散在不同地方，主要是為了？', ['降低風險', '變得更麻煩', '保證賺錢'], 0],
                ['利息「複利」的意思是？', ['利息也會再生利息', '只算一次利息', '不給利息'], 0],
                ['看到「保證高報酬、零風險」的投資，應該？', ['馬上投入', '提高警覺', '借錢投入'], 1],
                ['記帳最主要的好處是？', ['知道錢花去哪裡', '讓錢變多一倍', '不用繳費'], 0]
              ] }, msg: ['專員幫你畫了一張存錢計畫表。', '你學會了把薪水分成三個信封。'] },
            { t: '換零錢', m: 10, need: { item: { 'ce.queue_ticket': 1 } }, take: { 'ce.queue_ticket': 1 }, fx: { mood: 1 }, msg: ['換了一袋硬幣，剛好拿去搭公車。'] }
          ] },
        { id: 'bill', n: '自助繳費機', k: 'kiosk', x: 430, code: 'BK-005', c: '#2A6FDB', desc: '水電、電信、停車費都能繳。',
          acts: [
            { t: '繳水電費', m: 5, cost: 320, give: { 'ce.receipt': 1 }, fx: { mood: 4 }, flag: { ce_bills_paid: 1 }, msg: ['繳完了，心裡的大石頭放下。'] },
            { t: '繳電信費', m: 5, cost: 280, give: { 'ce.receipt': 1 }, fx: { mood: 2 }, msg: ['手機不會被停話了。'] }
          ] },
        { id: 'vault', n: '金庫大門（展示）', k: 'locker', x: 500, w: 90, code: 'BK-006', c: '#8A8A90', c2: '#D8B040', desc: '退役的老金庫門，現在是展示品。',
          acts: [
            { t: '轉轉看密碼盤', m: 5, game: { id: 'simon', pads: ['左轉', '右轉', '再左轉', '拉把手'], rounds: 4 }, fx: { mood: 5 }, msg: ['喀啦，展示用的門打開了一條縫！'] },
            { t: '讀金庫歷史', m: 10, skill: { read: 1 }, msg: ['這扇門曾經守護城市第一批新霓幣。'] }
          ] },
        { id: 'clock', n: '大廳古典掛鐘', k: 'clock', x: 380, y: 26, w: 36, h: 36, code: 'BK-007', desc: '銀行三點半關櫃。',
          acts: [
            { t: '確認關櫃時間', m: 1, skill: { work: 1 }, msg: ['還有一個小時，來得及。'] },
            { t: '對錶', m: 2, fx: { mood: 1 }, msg: ['你的手錶慢了兩分鐘。'] }
          ] },
        { id: 'plant', n: '金錢樹', k: 'plant', x: 620, code: 'BK-008', c: '#3E8A4F', desc: '櫃員說它叫「旺旺」。',
          acts: [
            { t: '摸摸葉子', m: 1, fx: { mood: 2 }, msg: ['好像會有好事發生。'] },
            { t: '幫忙澆水', m: 2, skill: { garden: 1 }, daily: 1, msg: ['旺旺喝飽了。'] }
          ] }
      ]
    },
    {
      id: 'exchange', n: '星環證券交易所', en: 'RING EXCHANGE', sub: '看虛擬行情、模擬交易與投資講座',
      desc: '一整面牆的行情螢幕紅綠閃爍，講座廳裡有人在講「分散風險」。',
      open: [9, 15], w: 760, sign: 'RING EX',
      theme: { wall: '#0F1A2A', wall2: '#1A2A40', floor: 'metal', fc: '#2A3A50', trim: '#3AD08A', light: 'cool', deco: 'glass' },
      npc: [{ n: '方老師・投資講師', x: 300, hours: [9, 15], lines: ['市場不會一直漲，也不會一直跌。', '模擬交易每天一次就好，別上頭。', '先懂規則，再談賺錢。'] }],
      objs: [
        { id: 'wall', n: '行情大螢幕', k: 'screen', x: 220, y: 20, w: 240, h: 100, txt: 'MARKET', code: 'EX-001', c: '#3AD08A', desc: '星環指數、霓虹科技、港口物流……全是虛構的城市公司。',
          states: ['開盤', '收盤'],
          acts: [
            { t: '看行情', m: 10, need: { state: 0 }, skill: { biz: 1 }, msg: ['星環指數小漲 0.8%，港口物流在跌。', '霓虹科技一路綠到底。'] },
            { t: '切換開收盤', m: 1, set: 'toggle', msg: ['螢幕顯示「今日收盤」。', '螢幕回到即時行情。'] }
          ] },
        { id: 'seminar', n: '講座廳座位', k: 'bench', x: 20, w: 120, code: 'EX-002', c: '#2A3A50', desc: '每天上午有入門投資講座。',
          acts: [
            { t: '聽入門講座', m: 60, cost: 150, skill: { biz: 2, read: 1 }, flag: { ce_investor: 1 }, msg: ['你終於知道「本益比」是什麼了。', '老師說：「看不懂的東西不要碰。」'] },
            { t: '小測驗', m: 20, skill: { biz: 1 },
              game: { id: 'quiz', pick: 4, qs: [
                ['「分散投資」的主要目的是？', ['降低風險', '保證獲利', '讓帳戶變複雜'], 0],
                ['股價上漲代表？', ['買的人比賣的人積極', '公司一定賺錢', '一定會再漲'], 0],
                ['投資前最該先準備好的是？', ['緊急預備金', '借款', '最新手機'], 0],
                ['「停損」的意思是？', ['虧到設定的程度就出場', '永遠不賣', '加碼買更多'], 0],
                ['一般來說，報酬越高的投資，風險通常？', ['越低', '越高', '沒有關係'], 1],
                ['長期投資比較重視的是？', ['公司的基本面', '今天的小道消息', '螢幕顏色'], 0]
              ] }, msg: ['全對！老師給你一張貼紙。', '錯了一題，但你記住了為什麼。'] }
          ] },
        { id: 'terminal', n: '模擬交易終端', k: 'desk', x: 170, w: 100, code: 'EX-003', c: '#1A2A40', c2: '#3AD08A', desc: '用虛擬帳戶下單，每天限一筆，最多投入 N¥200。',
          acts: [
            { t: '模擬交易一筆', m: 30, need: { flag: 'ce_investor' }, cost: 200, earn: 290, daily: 1, skill: { biz: 2 }, game: { id: 'timing', label: '抓買賣點', verb: '下單', rounds: 4, zone: 0.12, speed: 1.3 }, ex: 'think',
              msg: ['這筆交易有點小賺，見好就收。', '時機沒抓好，只拿回一部分。下次再研究。'] },
            { t: '寫交易筆記', m: 15, skill: { biz: 1, read: 1 }, msg: ['筆記上寫著：「不要追高。」'] }
          ] },
        { id: 'kiosk', n: '週報列印機', k: 'kiosk', x: 300, code: 'EX-004', c: '#3AD08A', desc: '印出本週的虛構市場週報。',
          acts: [
            { t: '印市場週報', m: 5, cost: 30, give: { 'ce.report': 1 }, msg: ['週報頭版：「港口物流新增三條航線」。'] },
            { t: '讀週報', m: 20, need: { item: { 'ce.report': 1 } }, take: { 'ce.report': 1 }, skill: { biz: 2, read: 1 }, msg: ['你畫重點畫到第三頁。'] }
          ] },
        { id: 'ticker', n: '跑馬燈看板', k: 'neon', x: 520, y: 20, w: 200, txt: 'RING +0.8%', code: 'EX-005', c: '#3AD08A', desc: '紅綠數字不停往左跑。',
          acts: [
            { t: '盯著跑馬燈', m: 10, fx: { mood: -2 }, skill: { biz: 1 }, msg: ['看太久眼睛有點花。'] },
            { t: '記下異動', m: 10, skill: { biz: 1, work: 1 }, msg: ['你把三檔大漲的代號抄進筆記。'] }
          ] },
        { id: 'sofa', n: '休息區沙發', k: 'sofa', x: 380, code: 'EX-006', c: '#2A3A50', desc: '看盤累了來坐坐。',
          acts: [
            { t: '休息一下', m: 15, fx: { energy: 6, mood: 3 }, msg: ['離開螢幕，心跳慢了下來。'] },
            { t: '跟投資社團聊天', m: 30, skill: { biz: 1 }, fx: { mood: 5 }, msg: ['大家交換了記帳的小技巧。'] }
          ] },
        { id: 'vend', n: '咖啡販賣機', k: 'vending', x: 500, code: 'EX-007', c: '#1A2A40', desc: '交易員的續命機。',
          acts: [
            { t: '買罐裝咖啡', m: 2, cost: 40, give: { 'ce.coffee': 1 }, msg: ['咚。'] },
            { t: '買礦泉水', m: 2, cost: 25, give: { drink: 1 }, msg: ['補充水分。'] }
          ] },
        { id: 'board', n: '公司介紹看板', k: 'board', x: 580, code: 'EX-008', c: '#3AD08A', desc: '上市公司的簡介，全是城市裡的虛構企業。',
          acts: [
            { t: '研究公司', m: 20, skill: { biz: 1, read: 1 }, game: { id: 'memory', pairs: 5 }, msg: ['你把公司名稱和產業都配對起來了。'] },
            { t: '拍看板', m: 2, skill: { photo: 1 }, msg: ['存起來回家研究。'] }
          ] }
      ]
    },
    {
      id: 'mall', n: '虹光百貨', en: 'PRISM MALL', sub: '美妝、服飾、試衣間與結帳櫃檯',
      desc: '中庭的水晶吊燈把光折成彩虹，手扶梯一層層通往樓上。',
      open: [11, 22], w: 820, sign: 'PRISM',
      theme: { wall: '#FFF6F0', wall2: '#F0DCE4', floor: 'tile', fc: '#F4ECE8', trim: '#C87AA0', light: 'warm', deco: 'glass' },
      npc: [
        { n: '雅雯・美妝顧問', x: 120, hours: [11, 22], lines: ['先試在手背上看顏色。', '這支護唇膏很保濕，四季都能用。', '保養比化妝更重要喔。'] },
        { n: '小凱・服務台', x: 30, hours: [11, 22], lines: ['美妝在一樓，服飾在二樓到四樓。', '結帳滿額可以兌換停車。'] }
      ],
      objs: [
        { id: 'guide', n: '樓層導覽機', k: 'kiosk', x: 20, code: 'ML-001', c: '#C87AA0', desc: '觸控螢幕，查詢樓層與今日活動。',
          acts: [
            { t: '查樓層', m: 3, skill: { read: 1 }, msg: ['1F 美妝、2F 女裝、3F 男裝、4F 生活家居、B1 美食街。'] },
            { t: '看今日活動', m: 5, fx: { mood: 3 }, flag: { ce_mall_event: 1 }, msg: ['今天中庭有手作香氛體驗！'] }
          ] },
        { id: 'cosme', n: '美妝專櫃', k: 'counter', x: 70, w: 120, code: 'ML-002', c: '#FFE0EC', c2: '#C87AA0', desc: '整排口紅、香氛與保養品。',
          acts: [
            { t: '試妝體驗', m: 30, skill: { style: 2 }, fx: { mood: 8 }, game: { id: 'craft', name: '上班也適合的日常妝', order: false, steps: [['底妝', ['輕透', '霧面', '水光']], ['眼影', ['大地色', '蜜桃色', '紫灰色']], ['唇色', ['裸粉', '玫瑰', '橘紅']]] }, msg: ['顧問說你很適合蜜桃色。'] },
            { t: '買潤色護唇膏', m: 5, cost: 380, give: { 'ce.lip_balm': 1 }, msg: ['淡淡的櫻桃色，很自然。'] },
            { t: '調製香氛小樣', m: 20, need: { flag: 'ce_mall_event' }, cost: 250, give: { 'ce.perfume': 1 }, skill: { craft: 1 }, msg: ['你調了一瓶「雨後柑橘」。'] }
          ] },
        { id: 'case', n: '精品飾品櫃', k: 'case', x: 210, code: 'ML-003', c: '#F0F0F8', desc: '絲巾、髮飾、手錶。',
          acts: [
            { t: '買星點絲巾', m: 10, cost: 680, give: { 'ce.scarf': 1 }, skill: { style: 1 }, msg: ['深藍底上灑著小星星。'] },
            { t: '欣賞櫥窗', m: 10, fx: { mood: 4 }, skill: { style: 1 }, msg: ['展示師把絲巾綁成了一朵花。'] }
          ] },
        { id: 'rack', n: '當季服飾衣架', k: 'rack', x: 300, code: 'ML-004', c: '#C87AA0', desc: '新品上市，可以直接試穿。',
          acts: [
            { t: '挑衣服試穿', m: 10, go: 'wear', msg: ['打開衣櫃。'] },
            { t: '整理衣架打工', m: 60, earn: 380, daily: 1, skill: { work: 1, style: 1 }, game: { id: 'sort', bins: ['上衣', '下著', '外套'], n: 9, items: [['條紋 T 恤', 0], ['襯衫', 0], ['針織背心', 0], ['牛仔褲', 1], ['百褶裙', 1], ['寬褲', 1], ['風衣', 2], ['飛行夾克', 2], ['西裝外套', 2], ['短褲', 1], ['帽 T', 0]] }, msg: ['衣架整齊得像雜誌，樓管給了你工資。'] }
          ] },
        { id: 'mannequin', n: '櫥窗人台', k: 'mannequin', x: 390, code: 'ML-005', c: '#E8DCCF', desc: '穿著本週主打穿搭。',
          acts: [
            { t: '參考穿搭', m: 5, skill: { style: 1 }, msg: ['原來襯衫可以只紮一半。'] },
            { t: '幫忙換陳列', m: 30, skill: { style: 2, art: 1 }, fx: { energy: -4 }, msg: ['你給人台換上秋季大衣，路人停下來拍照。'] }
          ] },
        { id: 'fitting', n: '試衣間', k: 'booth', x: 440, code: 'ML-006', c: '#F0DCE4', c2: '#C87AA0', desc: '布簾拉上，有全身鏡和小凳子。',
          states: ['空著', '使用中'],
          acts: [
            { t: '進試衣間', m: 10, need: { state: 0 }, set: 1, go: 'wear', msg: ['拉上布簾。'] },
            { t: '出來給朋友看', m: 3, need: { state: 1 }, set: 0, fx: { mood: 6 }, msg: ['朋友比了兩個讚。', '「這件！就這件！」'] }
          ] },
        { id: 'mirror', n: '中庭立鏡', k: 'mirror', x: 520, code: 'ML-007', c: '#E0D6EA', desc: '鏡框是彩虹色的。',
          acts: [
            { t: '照照鏡子', m: 3, fx: { mood: 3 }, skill: { style: 1 }, msg: ['今天的自己看起來不錯。'] },
            { t: '鏡子自拍', m: 5, skill: { photo: 1 }, fx: { mood: 3 }, msg: ['彩虹鏡框入鏡，好可愛。'] }
          ] },
        { id: 'checkout', n: '結帳櫃檯', k: 'register', x: 580, code: 'ML-008', c: '#C87AA0', c2: '#FFFFFF', desc: '可以包裝成禮物。',
          acts: [
            { t: '包裝禮物', m: 10, need: { item: { 'ce.scarf': 1 } }, cost: 50, skill: { craft: 1 }, fx: { mood: 6 }, msg: ['緞帶綁成蝴蝶結，準備送朋友。'] },
            { t: '兌換滿額贈', m: 5, need: { item: { 'ce.scarf': 1 } }, give: { 'ce.perfume': 1 }, daily: 1, msg: ['滿額送一支香氛小樣。'] }
          ] },
        { id: 'escalator', n: '中庭休息椅', k: 'sofa', x: 680, code: 'ML-009', c: '#C87AA0', desc: '逛累了在手扶梯旁休息。',
          acts: [
            { t: '休息腳痠', m: 15, fx: { energy: 8 }, msg: ['腳底終於放鬆了。'] },
            { t: '看人來人往', m: 15, fx: { mood: 4 }, skill: { style: 1 }, msg: ['好多人的穿搭都好有個性。'] }
          ] }
      ]
    },
    {
      id: 'hotel', n: '星鑽酒店', en: 'STAR DIAMOND HOTEL', sub: '入住休息、客房服務與高樓夜景',
      desc: '旋轉門後是金色大廳，鋼琴聲輕輕的，香氛是白茶味。',
      open: [0, 24], w: 760, sign: 'STAR HOTEL',
      theme: { wall: '#2A2232', wall2: '#3E3248', floor: 'carpet', fc: '#6A2A3A', trim: '#E6C36A', light: 'warm', deco: 'panel' },
      npc: [
        { n: '葉櫃檯・前台經理', x: 40, hours: [0, 24], lines: ['歡迎光臨星鑽酒店。', '房卡請收好，退房時交回就好。', '頂樓望遠鏡今晚天氣很適合。'] },
        { n: '小周・客房服務', x: 500, hours: [6, 24], lines: ['早餐要中式還是西式？', '需要多一個枕頭嗎？'] }
      ],
      objs: [
        { id: 'desk', n: '大廳櫃檯', k: 'counter', x: 20, w: 120, code: 'HT-001', c: '#E6C36A', c2: '#3E3248', desc: '金色的服務鈴擺在正中央。',
          acts: [
            { t: '辦理入住', m: 10, cost: 2200, give: { 'ce.room_key': 1 }, msg: ['你拿到 2108 號房的房卡。', '前台附上一張歡迎卡片。'] },
            { t: '按服務鈴', m: 1, fx: { mood: 2 }, msg: ['叮——前台經理笑著抬頭。'] },
            { t: '詢問周邊景點', m: 5, skill: { read: 1 }, msg: ['前台推薦了觀景塔和雲頂餐廳。'] }
          ] },
        { id: 'piano', n: '大廳演奏鋼琴', k: 'piano', x: 170, code: 'HT-002', c: '#FFFFFF', desc: '晚上有駐唱鋼琴師。',
          acts: [
            { t: '聽鋼琴', m: 30, fx: { mood: 10, energy: 4 }, msg: ['是一首很溫柔的夜曲。'] },
            { t: '借彈一曲', m: 20, need: { skill: { music: 3 } }, skill: { music: 1 }, fx: { mood: 8 }, game: { id: 'rhythm', title: '大廳夜曲', bpm: 84, len: 25, lanes: 3 }, msg: ['大廳的客人輕輕鼓掌。'] }
          ] },
        { id: 'sofa', n: '大廳絲絨沙發', k: 'sofa', x: 270, code: 'HT-003', c: '#6A2A3A', desc: '坐下去就不想起來。',
          acts: [
            { t: '坐著休息', m: 20, fx: { energy: 8, mood: 3 }, msg: ['白茶香讓人放鬆。'] },
            { t: '看旅遊雜誌', m: 20, skill: { read: 1 }, fx: { mood: 3 }, msg: ['雜誌介紹了海堤的燈塔夕陽。'] }
          ] },
        { id: 'bed', n: '2108 號房大床', k: 'bed', x: 390, w: 140, code: 'HT-004', c: '#FFFFFF', c2: '#E6C36A', desc: '鋪著白色床單，枕頭有四種軟硬。',
          acts: [
            { t: '好好睡一覺', m: 240, need: { item: { 'ce.room_key': 1 } }, take: { 'ce.room_key': 1 }, fx: { energy: 100, mood: 12, hygiene: 20 }, ex: 'sleepy', msg: ['醒來時窗簾縫透進陽光，好久沒睡這麼好。'] },
            { t: '在床上滾一圈', m: 2, need: { item: { 'ce.room_key': 1 } }, fx: { mood: 6 }, ex: 'laugh', msg: ['好軟！'] }
          ] },
        { id: 'service', n: '客房服務推車', k: 'cart', x: 550, code: 'HT-005', c: '#C0C0C8', c2: '#E6C36A', desc: '蓋著銀色餐蓋。',
          acts: [
            { t: '點客房早餐', m: 20, cost: 380, give: { 'ce.breakfast': 1 }, msg: ['可頌、炒蛋、水果和現榨柳橙汁。'] },
            { t: '在房間享用早餐', m: 30, need: { item: { 'ce.breakfast': 1 } }, take: { 'ce.breakfast': 1 }, fx: { hunger: 32, mood: 14 }, ex: 'x22a', msg: ['邊吃邊看窗外的城市醒來。'] }
          ] },
        { id: 'telescope', n: '頂樓景觀望遠鏡', k: 'telescope', x: 630, code: 'HT-006', c: '#8A8A90', desc: '頂樓露台的望遠鏡，可以看到港口和山。',
          acts: [
            { t: '看夜景', m: 20, fx: { mood: 12 }, need: { hour: [18, 26] }, skill: { photo: 1 }, msg: ['星港的燈和天上的星連成一片。', '看到觀景塔頂的燈在閃。'] },
            { t: '對焦找地標', m: 15, skill: { read: 1 }, game: { id: 'timing', label: '對焦', verb: '鎖定', rounds: 3, zone: 0.16, speed: 0.9 }, fx: { mood: 6 }, msg: ['你找到了自己住的那一區！'] }
          ] },
        { id: 'window', n: '露台落地窗', k: 'window', x: 420, y: 30, w: 160, h: 90, code: 'HT-007', c: '#2A3A6A', desc: '窗外是整片城市天際線。',
          states: ['拉上窗簾', '拉開窗簾'],
          acts: [
            { t: '拉窗簾', m: 1, set: 'toggle', msg: ['城市的光灑進來。', '房間暗了下來。'] },
            { t: '對著天際線發呆', m: 15, need: { state: 1 }, fx: { mood: 8, energy: 3 }, msg: ['想起今天遇到的每一個人。'] }
          ] },
        { id: 'plant', n: '大廳蘭花', k: 'flowers', x: 680, w: 70, code: 'HT-008', c: '#E8C8F0', desc: '一整排白色蝴蝶蘭。',
          acts: [
            { t: '聞花香', m: 2, fx: { mood: 3 }, msg: ['淡淡的香味。'] },
            { t: '拍蘭花', m: 3, skill: { photo: 1 }, msg: ['白色花瓣在金色燈光下很好拍。'] }
          ] }
      ]
    },
    {
      id: 'cityhall', n: '市政府市民服務中心', en: 'CITY HALL', sub: '市民卡、公告與城市模型',
      desc: '明亮的服務大廳，地上印著指引線，志工阿姨在門口微笑。',
      open: [8, 17], w: 760, sign: 'CITY HALL',
      theme: { wall: '#EEF2F6', wall2: '#CCD6E0', floor: 'tile', fc: '#DDE4EA', trim: '#2A6FDB', light: 'cool', deco: 'panel' },
      npc: [
        { n: '劉阿姨・服務志工', x: 40, hours: [8, 17], lines: ['市民卡可以搭車、借書、登記街頭表演喔。', '照著地上的藍線走就對了。', '有什麼不懂的都可以問我。'] },
        { n: '周規劃師', x: 480, hours: [9, 17], lines: ['這座模型每年都會更新一次。', '你住的那區明年會多一座公園。'] }
      ],
      objs: [
        { id: 'terminal', n: '市民服務終端', k: 'kiosk', x: 30, code: 'CH-001', c: '#2A6FDB', c2: '#FFFFFF', desc: '申辦市民卡、查詢案件進度。',
          acts: [
            { t: '申辦市民卡', m: 20, need: { noflag: 'ce_citizen' }, cost: 100, give: { 'ce.citizen_card': 1 }, flag: { ce_citizen: 1 }, msg: ['卡片上印著你的照片和一顆小霓虹星。'] },
            { t: '補發市民卡', m: 15, need: { flag: 'ce_citizen' }, cost: 200, give: { 'ce.citizen_card': 1 }, msg: ['新的市民卡熱熱的剛印好。'] },
            { t: '查詢案件進度', m: 5, skill: { read: 1 }, msg: ['你的路燈維修申請「處理中」。'] }
          ] },
        { id: 'counter', n: '綜合服務櫃檯', k: 'counter', x: 90, w: 140, code: 'CH-002', c: '#CCD6E0', c2: '#2A6FDB', desc: '戶政、地址變更、各種申請。',
          acts: [
            { t: '提交城市建議', m: 20, need: { item: { 'ce.citizen_card': 1 } }, skill: { read: 1, biz: 1 }, fx: { mood: 6 }, flag: { ce_suggest: 1 }, msg: ['你建議在廣場多放幾張長椅。'] },
            { t: '當一日志工', m: 120, need: { item: { 'ce.citizen_card': 1 } }, earn: 300, daily: 1, skill: { work: 2 }, fx: { energy: -10, mood: 10 }, game: { id: 'sort', bins: ['戶政', '交通', '公園'], n: 9, items: [['地址變更', 0], ['出生登記', 0], ['姓名變更', 0], ['公車路線建議', 1], ['停車位申請', 1], ['紅綠燈故障', 1], ['公園長椅損壞', 2], ['樹木修剪', 2], ['溜滑梯維修', 2], ['自行車道', 1]] }, msg: ['你幫二十幾位市民找到對的窗口。'] }
          ] },
        { id: 'notice', n: '公告電子屏', k: 'screen', x: 260, y: 36, txt: 'NOTICE', code: 'CH-003', desc: '市政公告、活動與停水通知。',
          acts: [
            { t: '看公告', m: 5, skill: { read: 1 }, msg: ['下週六中央車站有失物招領展覽。', '綠帶公園下個月舉辦花季。'] },
            { t: '看建議回覆', m: 5, need: { flag: 'ce_suggest' }, fx: { mood: 10 }, msg: ['公告寫著：「廣場將新增長椅十二張。」那是你的建議！'] }
          ] },
        { id: 'model', n: '新霓市城市模型', k: 'table', x: 400, w: 140, code: 'CH-004', c: '#8A9AB0', c2: '#FFD86B', desc: '六個行政區做成縮小模型，燈會亮。',
          acts: [
            { t: '欣賞城市模型', m: 15, fx: { mood: 5 }, skill: { read: 1 }, msg: ['原來海堤區是這麼長的一條。'] },
            { t: '城市規劃小問答', m: 20, skill: { read: 2 },
              game: { id: 'quiz', pick: 4, qs: [
                ['行人穿越道上應該看哪個號誌？', ['行人號誌', '路邊招牌', '公車時刻表'], 0],
                ['資源回收的寶特瓶應該先？', ['倒掉內容物並壓扁', '直接丟一般垃圾', '燒掉'], 0],
                ['公園裡的樹最主要的功能之一是？', ['遮蔭與淨化空氣', '擋住路燈', '增加噪音'], 0],
                ['發生火災時，應該撥打？', ['119', '123', '168'], 0],
                ['捷運車廂裡的博愛座優先給？', ['有需要的人', '最先上車的人', '拿最多東西的人'], 0],
                ['市政府的公告通常是為了？', ['讓市民知道公共事務', '賣東西', '投票選歌'], 0]
              ] }, msg: ['規劃師說你很有市民的眼光。'] },
            { t: '點亮各區模型', m: 5, fx: { mood: 4 }, game: { id: 'simon', pads: ['中心區', '舊巷區', '學院區', '星港區'], rounds: 4 }, msg: ['模型一區一區亮起來，好漂亮。'] }
          ] },
        { id: 'map', n: '行政區地圖', k: 'map', x: 600, y: 44, code: 'CH-005', desc: '牆上的大地圖，標著每一區的特色。',
          acts: [
            { t: '看地圖', m: 5, skill: { read: 1 }, msg: ['星港區在南，學院區在北。'] },
            { t: '規劃行程', m: 10, go: 'transit', msg: ['打開交通路線。'] }
          ] },
        { id: 'bench', n: '等候區座椅', k: 'bench', x: 580, code: 'CH-006', c: '#2A6FDB', desc: '叫號時會亮燈。',
          acts: [
            { t: '坐著等候', m: 15, fx: { energy: 4 }, msg: ['叫號聲很溫柔。'] },
            { t: '填申請表', m: 10, skill: { read: 1 }, msg: ['字寫得工工整整。'] }
          ] },
        { id: 'plant', n: '大廳綠牆', k: 'plant', x: 680, w: 50, h: 100, code: 'CH-007', c: '#3E8A4F', desc: '一整面植物牆。',
          acts: [
            { t: '看植物牆', m: 5, fx: { mood: 4 }, msg: ['原來牆上也能種蕨類。'] },
            { t: '幫忙澆水', m: 5, skill: { garden: 1 }, daily: 1, msg: ['志工阿姨給你一顆糖。'] }
          ] }
      ]
    },
    {
      id: 'estate', n: '房地產中心', en: 'ESTATE CENTER', sub: '看房、模型屋與租屋諮詢',
      desc: '玻璃展示廳裡擺著一棟棟模型屋，牆上螢幕輪播著各區的公寓。',
      open: [10, 20], w: 680, sign: 'HOME FINDER',
      theme: { wall: '#F4F0E6', wall2: '#DCCFB8', floor: 'wood', fc: '#B89A70', trim: '#4A7A5A', light: 'warm', deco: 'wood' },
      npc: [{ n: '方姊・房產顧問', x: 120, hours: [10, 20], lines: ['先想好通勤時間，再挑區域。', '採光和通風，看房時一定要注意。', '預算抓房租不超過收入三分之一比較安心。'] }],
      objs: [
        { id: 'kiosk', n: '房產查詢機', k: 'kiosk', x: 20, code: 'ES-001', c: '#4A7A5A', desc: '查看可租可買的房子。',
          acts: [
            { t: '看房產', m: 10, go: 'estate', msg: ['打開房產列表。'] },
            { t: '比較各區房租', m: 15, skill: { biz: 1, read: 1 }, msg: ['學院區最便宜，中心區最貴。'] }
          ] },
        { id: 'desk', n: '顧問洽談桌', k: 'desk', x: 80, w: 100, code: 'ES-002', c: '#DCCFB8', c2: '#4A7A5A', desc: '桌上有平面圖和計算機。',
          acts: [
            { t: '租屋諮詢', m: 30, skill: { biz: 1 }, flag: { ce_estate_talk: 1 },
              game: { id: 'quiz', pick: 3, qs: [
                ['簽租約前一定要確認的是？', ['合約內容與押金', '窗簾顏色', '鄰居的名字'], 0],
                ['看房時檢查牆角是為了看？', ['有沒有壁癌或漏水', '有沒有灰塵', '有沒有插座'], 0],
                ['「押金」通常是用來？', ['保障房屋損壞時的賠償', '房東的獎金', '每月的水費'], 0],
                ['房租一般建議不要超過收入的？', ['三分之一左右', '全部', '十分之九'], 0],
                ['退租時應該？', ['和房東一起點交房屋', '直接搬走', '把鑰匙丟掉'], 0]
              ] }, msg: ['顧問說你是她見過最認真的客人。'] },
            { t: '看房產', m: 5, need: { flag: 'ce_estate_talk' }, go: 'estate', msg: ['顧問幫你打開推薦物件。'] }
          ] },
        { id: 'model', n: '模型屋展示台', k: 'table', x: 210, w: 140, code: 'ES-003', c: '#B89A70', c2: '#FFFFFF', desc: '一比五十的公寓模型，屋頂可以掀開。',
          acts: [
            { t: '掀開看格局', m: 10, skill: { art: 1 }, fx: { mood: 4 }, msg: ['兩房一廳，陽台朝南。'] },
            { t: '拼模型屋', m: 30, skill: { craft: 1, art: 1 }, game: { id: 'puzzle', title: '公寓平面圖' }, msg: ['你把每個房間都拼回原位。'] }
          ] },
        { id: 'screen', n: '物件輪播螢幕', k: 'screen', x: 220, y: 36, txt: 'NEW HOMES', code: 'ES-004', desc: '今日精選物件。',
          acts: [
            { t: '看精選物件', m: 5, fx: { mood: 3 }, msg: ['海堤區有一間看得到燈塔的小套房。'] },
            { t: '記下喜歡的房', m: 5, skill: { biz: 1 }, msg: ['你在手機備忘錄寫下三個物件。'] }
          ] },
        { id: 'sofa', n: '洽談區沙發', k: 'sofa', x: 380, code: 'ES-005', c: '#4A7A5A', desc: '旁邊放著裝潢雜誌。',
          acts: [
            { t: '翻裝潢雜誌', m: 20, skill: { art: 1, style: 1 }, fx: { mood: 4 }, msg: ['原來小空間可以用鏡子變大。'] },
            { t: '小坐休息', m: 15, fx: { energy: 6 }, msg: ['想像自己的新家長什麼樣子。'] }
          ] },
        { id: 'board', n: '租屋小卡牆', k: 'board', x: 500, code: 'ES-006', c: '#4A7A5A', desc: '貼滿手寫的分租小卡。',
          acts: [
            { t: '瀏覽小卡', m: 10, skill: { read: 1 }, msg: ['「徵室友，喜歡貓的優先。」'] },
            { t: '整理小卡', m: 20, skill: { work: 1 }, fx: { mood: 3 }, msg: ['把過期的卡片收下來。'] }
          ] },
        { id: 'plant', n: '展廳橄欖樹', k: 'plant', x: 600, code: 'ES-007', c: '#6A9A6A', desc: '模型屋旁的真實綠意。',
          acts: [
            { t: '澆水', m: 2, skill: { garden: 1 }, daily: 1, msg: ['土乾了，剛好。'] },
            { t: '靠近聞聞', m: 1, fx: { mood: 2 }, msg: ['淡淡的木頭香。'] }
          ] }
      ]
    },
    {
      id: 'post', n: '中央郵局', en: 'CENTRAL POST', sub: '寄包裹、秤重、集郵與寄信',
      desc: '老建築改建的郵局，木頭櫃檯被磨得發亮，牆上掛著一排排舊郵筒。',
      open: [8, 18], w: 700, sign: 'POST',
      theme: { wall: '#2E5A3A', wall2: '#1E3E28', floor: 'wood', fc: '#9A7050', trim: '#E6C36A', light: 'warm', deco: 'wood' },
      npc: [
        { n: '老吳・郵務員', x: 120, hours: [8, 18], lines: ['包裹先秤重，再算郵資。', '這批紀念郵票是燈塔系列，很搶手。', '寫信的人越來越少了，所以每一封都很珍貴。'] }
      ],
      objs: [
        { id: 'counter', n: '郵務櫃檯', k: 'counter', x: 20, w: 140, code: 'PO-001', c: '#9A7050', c2: '#E6C36A', desc: '櫃檯上擺著膠帶、紙箱和印泥。',
          acts: [
            { t: '打包包裹', m: 15, cost: 40, give: { 'ce.parcel': 1 }, skill: { craft: 1 }, msg: ['紙箱四個角都貼得好好的。'] },
            { t: '寄出包裹', m: 10, need: { item: { 'ce.parcel': 1 } }, take: { 'ce.parcel': 1 }, cost: 120, fx: { mood: 6 }, msg: ['包裹貼上條碼，明天就到。'] },
            { t: '寄信通知失主', m: 15, need: { flag: 'ce_tag_handed', noflag: 'ce_tag_letter' }, cost: 30, flag: { ce_tag_letter: 1 }, fx: { mood: 6 }, msg: ['老吳查了吊牌上的地址，幫你把信寄出去：「好心會有好報的。」'] }
          ] },
        { id: 'scale', n: '包裹磅秤', k: 'crate', x: 180, w: 50, code: 'PO-002', c: '#8A8A90', desc: '指針會晃，要等它停下來。',
          acts: [
            { t: '幫忙秤重', m: 30, earn: 220, daily: 1, skill: { work: 1 }, game: { id: 'timing', label: '指針停穩', verb: '記錄', rounds: 4, zone: 0.14, speed: 1 }, msg: ['一個下午秤了五十箱，老吳請你喝飲料的錢。'] },
            { t: '秤自己的包裹', m: 3, need: { item: { 'ce.parcel': 1 } }, skill: { read: 1 }, msg: ['1.2 公斤，郵資剛好在第二級。'] }
          ] },
        { id: 'stamps', n: '集郵冊展示櫃', k: 'case', x: 250, code: 'PO-003', c: '#2E5A3A', desc: '城市歷年的紀念郵票。',
          acts: [
            { t: '買紀念郵票', m: 5, cost: 60, give: { 'ce.stamp': 1 }, msg: ['是燈塔系列第三號。'] },
            { t: '整理集郵冊', m: 20, need: { item: { 'ce.stamp': 1 } }, skill: { read: 1, craft: 1 }, fx: { mood: 6 }, game: { id: 'memory', pairs: 6 }, msg: ['把同系列的郵票配成對，貼進冊子。'] }
          ] },
        { id: 'desk', n: '寫信桌', k: 'desk', x: 340, w: 100, code: 'PO-004', c: '#6A4A30', c2: '#F4EAD0', desc: '有沾水筆和信紙。',
          acts: [
            { t: '寫明信片', m: 20, cost: 20, give: { 'ce.postcard': 1 }, skill: { read: 1 }, fx: { mood: 5 }, msg: ['寫給遠方的朋友：「這裡的燈很亮，你也要好好的。」'] },
            { t: '練習書法', m: 30, skill: { art: 1 }, fx: { mood: 3 }, msg: ['「平安」兩個字越寫越好看。'] }
          ] },
        { id: 'box', n: '紅綠雙郵筒', k: 'mailbox', x: 460, w: 50, h: 90, code: 'PO-005', c: '#C8102E', c2: '#2E7A3A', desc: '紅色寄限時，綠色寄平信。',
          acts: [
            { t: '投遞明信片', m: 2, need: { item: { 'ce.postcard': 1 } }, take: { 'ce.postcard': 1 }, fx: { mood: 8 }, msg: ['咚，明信片掉進郵筒。'] },
            { t: '分清紅綠郵筒', m: 10, skill: { read: 1 }, game: { id: 'sort', bins: ['紅色郵筒', '綠色郵筒'], n: 8, items: [['限時信', 0], ['限時明信片', 0], ['急件', 0], ['普通平信', 1], ['一般明信片', 1], ['生日卡片', 1], ['航空限時', 0], ['廣告信', 1], ['平信賀卡', 1]] }, msg: ['你再也不會投錯了。'] }
          ] },
        { id: 'locker', n: '智慧包裹櫃', k: 'locker', x: 540, code: 'PO-006', c: '#2E5A3A', c2: '#E6C36A', desc: '二十四小時取件。',
          acts: [
            { t: '寄放包裹', m: 5, need: { item: { 'ce.parcel': 1 } }, take: { 'ce.parcel': 1 }, cost: 80, msg: ['包裹放進格子，收件人會收到取件碼。'] },
            { t: '看取件說明', m: 3, skill: { read: 1 }, msg: ['輸入六位數取件碼就能開門。'] }
          ] },
        { id: 'clock', n: '郵局老掛鐘', k: 'clock', x: 520, y: 26, w: 36, h: 36, code: 'PO-007', desc: '每到整點會噹一聲。',
          acts: [
            { t: '聽整點報時', m: 2, fx: { mood: 3 }, msg: ['噹——'] },
            { t: '確認收件截止', m: 1, skill: { work: 1 }, msg: ['今天的包裹五點截止。'] }
          ] },
        { id: 'plant', n: '窗台綠蘿', k: 'plant', x: 640, code: 'PO-008', c: '#3E8A4F', desc: '從窗台垂下來好長。',
          acts: [
            { t: '澆水', m: 2, skill: { garden: 1 }, daily: 1, msg: ['老吳說它比他還資深。'] },
            { t: '修剪枝條', m: 10, skill: { garden: 1 }, fx: { mood: 3 }, msg: ['剪下的枝條可以水耕。'] }
          ] }
      ]
    },
    {
      id: 'station', n: '中央車站', en: 'CENTRAL STATION', sub: '售票、時刻表、月台與失物招領',
      desc: '挑高的鋼骨穹頂下人潮來來去去，廣播聲在大廳迴盪。',
      open: [5, 25], w: 900, sign: 'CENTRAL STN',
      theme: { wall: '#3A4250', wall2: '#2A303C', floor: 'stone', fc: '#7A808C', trim: '#FFB000', light: 'cool', deco: 'brick' },
      npc: [
        { n: '黃站務員', x: 200, hours: [5, 25], lines: ['往星港的車在第三月台。', '撿到東西可以交到失物招領處喔。', '列車進站，請退到黃線後方。'] },
        { n: '林姐・失物招領', x: 620, hours: [8, 20], lines: ['每天都有好多雨傘被遺忘。', '找到失主的時候，是這份工作最開心的事。', '交來的東西我們都會好好保管。'] }
      ],
      objs: [
        { id: 'ticket', n: '自動售票機', k: 'atm', x: 20, w: 50, code: 'CS-001', c: '#FFB000', c2: '#2A303C', desc: '可以查路線、儲值、買車票。',
          acts: [
            { t: '查路線搭車', m: 5, go: 'transit', msg: ['打開交通路線。'] },
            { t: '研究票價表', m: 5, skill: { read: 1 }, msg: ['用市民卡搭車有九折。'] }
          ] },
        { id: 'departure', n: '列車時刻看板', k: 'screen', x: 120, y: 30, w: 180, h: 70, txt: 'DEPARTURE', code: 'CS-002', desc: '翻牌式的時刻表，嘩啦嘩啦地翻。',
          acts: [
            { t: '看時刻表', m: 3, skill: { read: 1 }, msg: ['往海堤的末班車是十二點半。'] },
            { t: '背時刻表', m: 15, skill: { read: 1 }, game: { id: 'simon', pads: ['第一月台', '第二月台', '第三月台', '第四月台'], rounds: 5 }, msg: ['你記住了今天所有列車的月台。'] }
          ] },
        { id: 'gate', n: '進站閘門', k: 'gate', x: 90, code: 'CS-003', c: '#7A808C', desc: '嗶卡進站。',
          acts: [
            { t: '刷市民卡進站', m: 2, need: { item: { 'ce.citizen_card': 1 } }, go: 'transit', msg: ['嗶，九折。'] },
            { t: '幫旅客指路', m: 10, skill: { work: 1 }, fx: { mood: 5 }, msg: ['你幫一位阿嬤找到第二月台。'] }
          ] },
        { id: 'bench', n: '月台長椅', k: 'bench', x: 170, code: 'CS-004', c: '#FFB000', desc: '等車的人坐在這裡，椅子下面好像有東西。',
          acts: [
            { t: '坐著等車', m: 15, fx: { energy: 5 }, msg: ['列車進站的風吹亂了頭髮。'] },
            { t: '撿起椅下的吊牌', m: 3, need: { noflag: 'ce_tag_found' }, give: { 'ce.lost_tag': 1 }, flag: { ce_tag_found: 1 }, daily: 1, ex: 'think', msg: ['是一個手縫的行李吊牌，上面繡著一隻小鯨魚和地址。'] }
          ] },
        { id: 'bento', n: '鐵路便當攤', k: 'counter', x: 290, code: 'CS-005', c: '#C8A070', c2: '#8A2A1A', desc: '排骨便當的香味飄滿大廳。',
          acts: [
            { t: '買鐵路便當', m: 5, cost: 100, give: { 'ce.bento_rail': 1 }, msg: ['排骨、滷蛋、酸菜，經典三寶。'] },
            { t: '買飯糰', m: 2, cost: 40, give: { 'ce.onigiri': 1 }, msg: ['趕車的好朋友。'] }
          ] },
        { id: 'board', n: '旅客留言板', k: 'board', x: 400, code: 'CS-006', c: '#8A6A40', desc: '貼著「我在這裡等你」「謝謝撿到我錢包的人」。',
          acts: [
            { t: '讀留言', m: 10, fx: { mood: 6 }, msg: ['「謝謝撿到我錢包的你，願你今天也順利。」'] },
            { t: '寫一張留言', m: 5, skill: { read: 1 }, fx: { mood: 4 }, msg: ['你寫下：「旅途平安。」'] }
          ] },
        { id: 'vend', n: '車站販賣機', k: 'vending', x: 480, code: 'CS-007', c: '#2A6FDB', desc: '有熱飲。',
          acts: [
            { t: '買熱飲', m: 2, cost: 35, give: { drink: 1 }, msg: ['熱奶茶暖手。'] },
            { t: '買零食', m: 2, cost: 50, give: { snack: 1 }, msg: ['一包小魚乾花生。'] }
          ] },
        { id: 'lost', n: '失物招領處', k: 'counter', x: 560, w: 120, code: 'CS-008', c: '#5A6070', c2: '#FFB000', desc: '架上排著雨傘、玩偶、手套，每一件都有編號。',
          acts: [
            { t: '交出行李吊牌', m: 10, need: { item: { 'ce.lost_tag': 1 } }, take: { 'ce.lost_tag': 1 }, flag: { ce_tag_handed: 1 }, fx: { mood: 6 }, msg: ['林姐登記好說：「有地址，你可以去郵局寄信通知失主喔。」'] },
            { t: '領取失主謝禮', m: 10, need: { flag: 'ce_tag_letter', noflag: 'ce_tag_reward' }, give: { 'ce.thanks_card': 1, 'ce.keychain': 1 }, flag: { ce_tag_reward: 1 }, daily: 1, fx: { mood: 20 }, ex: 'happy', msg: ['失主寄來一張謝卡和一個小鯨魚鑰匙圈：「那是奶奶縫給我的，謝謝你。」'] },
            { t: '幫忙整理失物', m: 60, earn: 280, daily: 1, skill: { work: 1 }, game: { id: 'sort', bins: ['雨具', '衣物配件', '玩偶', '文具'], n: 10, items: [['折疊傘', 0], ['長柄傘', 0], ['雨衣', 0], ['毛線手套', 1], ['圍巾', 1], ['帽子', 1], ['小熊玩偶', 2], ['兔子吊飾', 2], ['恐龍娃娃', 2], ['原子筆', 3], ['筆記本', 3], ['鉛筆盒', 3]] }, msg: ['架子分得清清楚楚，林姐請你吃便當的錢。'] }
          ] },
        { id: 'clock', n: '大廳四面鐘', k: 'clock', x: 440, y: 14, w: 44, h: 44, code: 'CS-009', desc: '車站的地標，大家都約在這裡見面。',
          acts: [
            { t: '在鐘下等朋友', m: 15, fx: { mood: 5 }, msg: ['朋友從人群中朝你揮手。'] },
            { t: '拍鐘樓', m: 3, skill: { photo: 1 }, msg: ['穹頂的光從鐘後面灑下來。'] }
          ] },
        { id: 'locker', n: '投幣置物櫃', k: 'locker', x: 720, code: 'CS-010', c: '#7A808C', desc: '可以寄放行李。',
          acts: [
            { t: '寄放行李', m: 3, cost: 50, fx: { energy: 4 }, msg: ['背包放進去，肩膀輕鬆多了。'] },
            { t: '清潔置物櫃', m: 20, skill: { work: 1 }, fx: { hygiene: -3 }, msg: ['你把一排櫃子都擦過一遍。'] }
          ] }
      ]
    },
    {
      id: 'restaurant', n: '雲頂餐廳', en: 'CLOUDTOP', sub: '高空景觀餐廳，套餐與甜點',
      desc: '電梯門一開，整片落地窗外是雲和城市。白桌巾上點著小蠟燭。',
      open: [11, 23], w: 720, sign: 'CLOUDTOP',
      theme: { wall: '#1E2440', wall2: '#2E3658', floor: 'wood', fc: '#5A3E2B', trim: '#E6C36A', light: 'warm', deco: 'glass' },
      npc: [
        { n: '賀主廚', x: 520, hours: [11, 23], lines: ['牛排要先煎表面鎖住肉汁。', '想學做菜？下午三點有開放廚房體驗。', '吃得開心，就是最好的評分。'] },
        { n: '小芸・服務生', x: 120, hours: [11, 23], lines: ['窗邊位子可以看到觀景塔。', '今天的甜點是雲朵舒芙蕾。'] }
      ],
      objs: [
        { id: 'host', n: '帶位櫃檯', k: 'counter', x: 20, code: 'RS-001', c: '#5A3E2B', c2: '#E6C36A', desc: '服務生會帶你到窗邊。',
          acts: [
            { t: '訂窗邊位子', m: 5, cost: 100, flag: { ce_window_seat: 1 }, msg: ['窗邊第三桌，正對夕陽。'] },
            { t: '看今日菜單', m: 3, fx: { mood: 2 }, msg: ['主廚推薦：炙燒牛排、雲朵舒芙蕾。'] }
          ] },
        { id: 'menu', n: '主廚推薦板', k: 'menu', x: 140, y: 36, txt: 'CHEF PICK', code: 'RS-002', desc: '手寫的今日推薦。',
          acts: [
            { t: '研究菜單', m: 5, skill: { cook: 1 }, msg: ['原來醬汁裡加了烤過的洋蔥。'] },
            { t: '拍菜單', m: 2, skill: { photo: 1 }, msg: ['字好漂亮。'] }
          ] },
        { id: 'table', n: '窗邊餐桌', k: 'table', x: 130, w: 100, code: 'RS-003', c: '#FFFFFF', c2: '#E6C36A', desc: '白桌巾、銀餐具、小蠟燭。',
          acts: [
            { t: '點炙燒牛排套餐', m: 60, cost: 380, give: { 'ce.steak': 1 }, msg: ['牛排端上桌，還滋滋作響。'] },
            { t: '享用牛排', m: 40, need: { item: { 'ce.steak': 1 } }, take: { 'ce.steak': 1 }, fx: { hunger: 38, mood: 14 }, ex: 'x22a', msg: ['外酥內嫩，配上窗外的夜景。'] },
            { t: '慢慢看夕陽', m: 30, need: { flag: 'ce_window_seat', hour: [16, 19] }, fx: { mood: 16 }, msg: ['雲被染成橘粉色，整座城市都在發光。'] }
          ] },
        { id: 'chair', n: '絲絨餐椅', k: 'chair', x: 240, code: 'RS-004', c: '#6A2A3A', desc: '坐起來很挺。',
          acts: [
            { t: '坐下休息', m: 10, fx: { energy: 4 }, msg: ['好舒服的椅子。'] },
            { t: '練習餐桌禮儀', m: 15, skill: { style: 1 }, game: { id: 'quiz', pick: 3, qs: [
                ['西餐的刀叉通常怎麼拿？', ['左叉右刀', '左刀右叉', '兩手都拿叉'], 0],
                ['用餐到一半暫時離開，餐巾應該放在？', ['椅子上', '地上', '盤子裡'], 0],
                ['多副刀叉要從哪一副開始用？', ['最外側', '最內側', '隨便'], 0],
                ['喝湯時應該？', ['安靜地小口喝', '大聲吸', '直接拿碗喝'], 0],
                ['麵包通常怎麼吃？', ['撕成小塊吃', '整個咬', '泡進水杯'], 0]
              ] }, msg: ['服務生悄悄比了個讚。'] }
          ] },
        { id: 'dessert', n: '甜點展示櫃', k: 'case', x: 290, code: 'RS-005', c: '#FFF0F0', desc: '舒芙蕾每二十分鐘出爐一次。',
          acts: [
            { t: '點雲朵舒芙蕾', m: 20, cost: 220, give: { 'ce.souffle': 1 }, msg: ['舒芙蕾在盤子上輕輕顫抖。'] },
            { t: '趁熱吃舒芙蕾', m: 15, need: { item: { 'ce.souffle': 1 } }, take: { 'ce.souffle': 1 }, fx: { hunger: 14, mood: 16 }, ex: 'x22a', msg: ['入口即化，像在吃雲。'] }
          ] },
        { id: 'kitchen', n: '開放式廚房爐台', k: 'stove', x: 380, w: 90, code: 'RS-006', c: '#8A8A90', c2: '#FF6A3A', desc: '火光一閃一閃，主廚在翻鍋。',
          dirt: true,
          acts: [
            { t: '廚房體驗課', m: 60, cost: 350, need: { hour: [14, 17] }, skill: { cook: 3 }, give: { 'ce.steak': 1 }, game: { id: 'timing', label: '煎牛排火候', verb: '翻面', rounds: 4, zone: 0.13, speed: 1.2 }, msg: ['你煎的牛排五分熟，主廚點頭。'] },
            { t: '幫廚打工', m: 120, earn: 650, daily: 1, skill: { cook: 2, work: 1 }, fx: { energy: -14 }, game: { id: 'craft', name: '主廚套餐', order: true, steps: [['前菜', ['南瓜濃湯', '凱薩沙拉', '鮭魚冷盤']], ['主菜', ['炙燒牛排', '香煎鱸魚', '野菇燉飯']], ['熟度／做法', ['五分熟', '七分熟', '全熟']], ['甜點', ['舒芙蕾', '焦糖布丁', '水果盤']]] }, msg: ['出餐準確，主廚說明天還要你。'] },
            { t: '刷洗爐台', m: 20, clean: true, skill: { work: 1 }, fx: { hygiene: -4 }, msg: ['爐台亮得能照出人影。'] }
          ] },
        { id: 'window', n: '雲端落地窗', k: 'window', x: 480, y: 30, w: 180, h: 100, code: 'RS-007', c: '#8FB0E0', desc: '天氣好時雲就在腳下。',
          states: ['白天', '夜景燈'],
          acts: [
            { t: '調暗室內燈', m: 1, set: 'toggle', msg: ['室內燈暗下來，窗外的城市更亮了。', '燈恢復明亮。'] },
            { t: '拍窗外夜景', m: 5, need: { state: 1 }, skill: { photo: 1 }, fx: { mood: 6 }, msg: ['沒有反光的夜景照，好清楚。'] }
          ] },
        { id: 'piano', n: '駐唱鋼琴', k: 'piano', x: 600, code: 'RS-008', c: '#111111', desc: '晚上七點開始演奏。',
          acts: [
            { t: '聽駐唱', m: 30, need: { hour: [19, 23] }, fx: { mood: 10 }, msg: ['是一首關於回家的歌。'] },
            { t: '點一首歌', m: 5, cost: 100, fx: { mood: 8 }, msg: ['琴師對你笑了笑，彈起你點的曲子。'] }
          ] }
      ]
    },
    {
      id: 'observatory', n: '城市觀景塔', en: 'SKY TOWER', sub: '360 度展望台、望遠鏡與紀念品',
      desc: '高速電梯四十秒就到 88 樓，耳朵嗡了一下，整座新霓市在腳下展開。',
      open: [10, 24], w: 820, sign: 'SKY 88F',
      theme: { wall: '#121A30', wall2: '#1E2A48', floor: 'metal', fc: '#3A4660', trim: '#8FE3FF', light: 'cool', deco: 'glass' },
      npc: [
        { n: '星星・導覽員', x: 300, hours: [10, 24], lines: ['往東邊看，那是星港的全息會場。', '今晚有機會看到流星喔。', '記得買張明信片寄給朋友！'] }
      ],
      objs: [
        { id: 'gate', n: '展望台入口閘門', k: 'gate', x: 20, code: 'OB-001', c: '#3A4660', c2: '#8FE3FF', desc: '買票後刷票進場。',
          acts: [
            { t: '買觀景台門票', m: 5, cost: 450, give: { 'ce.sky_ticket': 1 }, msg: ['門票上印著塔頂的剪影。'] },
            { t: '刷票上展望台', m: 10, need: { item: { 'ce.sky_ticket': 1 } }, take: { 'ce.sky_ticket': 1 }, flag: { ce_sky_in: 1 }, fx: { mood: 10 }, msg: ['電梯門一開，整片天空撲面而來。'] }
          ] },
        { id: 'window', n: '360 度玻璃帷幕', k: 'window', x: 120, y: 20, w: 180, h: 120, code: 'OB-002', c: '#2A3A6A', desc: '整圈都是玻璃。',
          acts: [
            { t: '眺望全城', m: 20, need: { flag: 'ce_sky_in' }, fx: { mood: 14 }, ex: 'smile', msg: ['六個區的燈一點一點亮起來。', '雲從腳下飄過去。'] },
            { t: '找出六個區', m: 15, need: { flag: 'ce_sky_in' }, skill: { read: 1 }, game: { id: 'puzzle', title: '新霓市全景' }, msg: ['你把全景照片拼回來了。'] }
          ] },
        { id: 'scope', n: '投幣望遠鏡', k: 'telescope', x: 130, code: 'OB-003', c: '#8FE3FF', desc: '可以看到港口的船名。',
          acts: [
            { t: '用望遠鏡看港口', m: 10, cost: 20, need: { flag: 'ce_sky_in' }, fx: { mood: 8 }, game: { id: 'timing', label: '對焦', verb: '鎖定', rounds: 3, zone: 0.16, speed: 1 }, msg: ['看到一艘叫「海獺號」的小船。'] },
            { t: '找流星', m: 30, need: { flag: 'ce_sky_in', hour: [20, 24] }, fx: { mood: 16 }, msg: ['一道流星劃過，你趕快許了願。'] }
          ] },
        { id: 'glassfloor', n: '透明玻璃地板', k: 'stage', x: 200, w: 140, code: 'OB-004', c: '#8FE3FF', c2: '#1E2A48', desc: '腳下就是 88 層樓的高度。',
          acts: [
            { t: '踩上玻璃地板', m: 5, need: { flag: 'ce_sky_in' }, fx: { mood: 8, energy: -3 }, ex: 'laugh', msg: ['腿有點軟，但好刺激！'] },
            { t: '在玻璃上拍照', m: 5, need: { flag: 'ce_sky_in' }, skill: { photo: 1 }, fx: { mood: 4 }, msg: ['腳下的車子像玩具。'] }
          ] },
        { id: 'board', n: '城市歷史展板', k: 'board', x: 370, code: 'OB-005', c: '#3A4660', desc: '介紹新霓市的發展史。',
          acts: [
            { t: '看歷史展板', m: 15, skill: { read: 1 }, msg: ['原來這座塔最早是一座氣象站。'] },
            { t: '天空小問答', m: 15, skill: { read: 1 }, game: { id: 'quiz', pick: 3, qs: [
                ['一天有幾個小時？', ['12', '24', '36'], 1],
                ['地球繞太陽一圈大約要多久？', ['一天', '一個月', '一年'], 2],
                ['月亮本身會發光嗎？', ['會', '不會，是反射太陽光', '只有滿月會'], 1],
                ['越往高處，氣溫通常會？', ['變低', '變高', '不變'], 0],
                ['指南針的指針通常指向？', ['南北', '東西', '上下'], 0]
              ] }, msg: ['導覽員給你一張「小小觀星員」貼紙。'] }
          ] },
        { id: 'shop', n: '紀念品店', k: 'shelf', x: 450, w: 90, code: 'OB-006', c: '#8FE3FF', c2: '#E6C36A', desc: '塔形鑰匙圈、明信片和星空糖。',
          acts: [
            { t: '買塔形鑰匙圈', m: 5, cost: 150, give: { 'ce.keychain': 1 }, msg: ['按一下塔頂會發光。'] },
            { t: '買風景明信片', m: 3, cost: 40, give: { 'ce.postcard': 1 }, msg: ['是夜景版的。'] }
          ] },
        { id: 'cafe', n: '雲端咖啡吧', k: 'counter', x: 560, code: 'OB-007', c: '#1E2A48', c2: '#8FE3FF', desc: '在 88 樓喝咖啡。',
          acts: [
            { t: '買高空咖啡', m: 10, cost: 120, give: { 'ce.coffee': 1 }, msg: ['杯子上印著雲朵。'] },
            { t: '坐吧檯看雲', m: 20, cost: 120, fx: { mood: 10, energy: 6 }, msg: ['雲就在窗外慢慢流過。'] }
          ] },
        { id: 'stamp', n: '登頂紀念章台', k: 'kiosk', x: 680, code: 'OB-008', c: '#E6C36A', desc: '蓋一個登頂紀念章。',
          acts: [
            { t: '蓋紀念章', m: 2, need: { flag: 'ce_sky_in' }, fx: { mood: 5 }, flag: { ce_sky_stamp: 1 }, msg: ['藍色的塔形印章，蓋得好正。'] },
            { t: '蓋在明信片上', m: 2, need: { item: { 'ce.postcard': 1 } }, fx: { mood: 4 }, skill: { art: 1 }, msg: ['明信片多了一個「88F」的戳記。'] }
          ] },
        { id: 'bench', n: '觀景長椅', k: 'bench', x: 730, w: 80, code: 'OB-009', c: '#3A4660', desc: '面向夕陽的方向。',
          acts: [
            { t: '坐著看夕陽', m: 30, need: { hour: [16, 19] }, fx: { mood: 14, energy: 4 }, msg: ['太陽沉進海裡，整座城一盞一盞亮起來。'] },
            { t: '休息一下', m: 15, fx: { energy: 6 }, msg: ['靠著椅背，聽導覽員的介紹。'] }
          ] }
      ]
    }
  ]
});
