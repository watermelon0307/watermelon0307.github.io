/* 新霓市・星港娛樂區（harbor）場所資料包｜格式見 docs/neon-city/entry-venues.md */
(window.NEON_PACKS = window.NEON_PACKS || []).push({
  did: 'harbor',
  items: {
    'hb.audition_form': { n: '試鏡報名表' },
    'hb.staff_pass': { n: '星港經紀公司工作證' },
    'hb.lightstick': { n: '星星應援棒' },
    'hb.demo': { n: '試聽小樣光碟' },
    'hb.concert_ticket': { n: '全息演唱會門票' },
    'hb.movie_ticket': { n: '霓虹影城電影票' },
    'hb.popcorn': { n: '焦糖爆米花', eat: { hunger: 10, mood: 6 } },
    'hb.cola': { n: '星港氣泡汽水', eat: { hunger: 3, mood: 5, energy: 4 } },
    'hb.photocard': { n: '拍貼小卡' },
    'hb.token': { n: '遊戲城代幣' },
    'hb.plush': { n: '夾到的絨毛玩偶' },
    'hb.badge': { n: '原創角色徽章' },
    'hb.acrylic': { n: '壓克力立牌' },
    'hb.sticker': { n: '自印貼紙' },
    'hb.zine': { n: '同人誌' },
    'hb.latte': { n: '星光拿鐵', eat: { hunger: 5, mood: 8, energy: 6 } },
    'hb.cake': { n: '星港夜空蛋糕', eat: { hunger: 16, mood: 12 } },
    'hb.bento': { n: '練習生能量便當', eat: { hunger: 30, energy: 8 } },
    'hb.script': { n: '小劇場劇本' },
    'hb.theatre_ticket': { n: '星光藝術劇院入場券' },
    'hb.slime': { n: '手作星砂史萊姆' },
    'hb.squishy': { n: '慢回彈麻糬捏捏' },
    'hb.meeple': { n: '限定木頭小人' }
  },
  venues: [
    {
      id: 'agency', n: '星港經紀公司', en: 'STARPORT AGENCY', sub: '試鏡、簽約、經紀人與藝人日程',
      desc: '挑高大廳掛滿新人宣傳照，前台小姐笑著遞上報名表。走廊盡頭就是試鏡室。',
      open: [9, 21], w: 720, sign: 'STARPORT',
      theme: { wall: '#1E1B3A', wall2: '#2C2754', floor: 'tile', fc: '#D9D4F0', trim: '#E6C36A', light: 'cool', deco: 'panel' },
      npc: [
        { n: '鄭可晴・前台接待', x: 40, hours: [9, 21], lines: ['要報名試鏡嗎？先到練習生學院通過階段考核喔。', '表格寫好交給經紀人就行，不用緊張。', '今天的訪客好多，聽說有新人要出道了。'] },
        { n: '韓若嵐・資深經紀人', x: 300, hours: [10, 20], lines: ['我看的不是你多完美，是你上台時眼睛亮不亮。', '簽了約就是夥伴，行程我會幫你排好。', '練歌比什麼都重要，嗓子要顧好。'] }
      ],
      objs: [
        { id: 'front', n: '前台接待櫃檯', k: 'counter', x: 20, code: 'AG-001', c: '#F4F1FF', c2: '#E6C36A', desc: '大理石紋的櫃檯，上面擺著一疊試鏡報名表。',
          acts: [
            { t: '領取試鏡報名表', m: 5, give: { 'hb.audition_form': 1 }, daily: 1, msg: ['前台把報名表裝進透明資料夾遞給你。', '報名表右上角印著一顆小星星，看起來很正式。'] },
            { t: '登記參觀', m: 15, fx: { mood: 4 }, skill: { biz: 1 }, msg: ['導覽人員帶你繞了一圈，連練團室都看到了。', '牆上掛著歷年出道組合的簽名，好壯觀。'] }
          ] },
        { id: 'lounge', n: '等候區絲絨沙發', k: 'sofa', x: 130, code: 'AG-002', c: '#5B3F8C', c2: '#C9B6F2', desc: '軟到會陷下去的紫色沙發，旁邊的小桌上放著藝人寫真集。',
          acts: [
            { t: '坐著等候', m: 20, fx: { energy: 6, mood: 2 }, ex: 'smile', msg: ['你深呼吸，把要唱的歌在心裡哼了一遍。', '隔壁的練習生分了你一顆薄荷糖。'] },
            { t: '翻藝人寫真集', m: 15, fx: { mood: 4 }, skill: { style: 1 }, msg: ['前輩的造型層次好多，偷偷記下配色。', '每一頁都在講「找到自己的風格」。'] }
          ] },
        { id: 'promo', n: '藝人宣傳大螢幕', k: 'screen', x: 250, y: 34, txt: 'DEBUT SOON', code: 'AG-003', desc: '輪播旗下藝人 MV 與出道預告。',
          states: ['輪播 MV', '舞台直拍'],
          acts: [
            { t: '看新人 MV', m: 10, fx: { mood: 5 }, skill: { music: 1 }, msg: ['副歌的和聲好漂亮，你跟著哼了起來。', '畫面切到星空舞台，大廳的人都停下腳步。'] },
            { t: '切換成舞台直拍', m: 2, set: 'toggle', msg: ['畫面換成舞台直拍，能看清每個走位。', '切回 MV 輪播。'] },
            { t: '研究走位', m: 20, need: { state: 1 }, skill: { dance: 1 }, fx: { energy: -3 }, msg: ['原來隊形變換時，每個人都是斜著走。', '你在筆記本畫了三個隊形圖。'] }
          ] },
        { id: 'manager', n: '經紀人辦公桌', k: 'desk', x: 250, code: 'AG-004', c: '#3B2F5C', c2: '#8FE3FF', desc: '桌上堆滿行程表和新人資料，螢幕亮著月曆。',
          acts: [
            { t: '參加試鏡', m: 45, need: { flag: 'hb_eval_pass', item: { 'hb.audition_form': 1 }, st: { energy: 20 } }, take: { 'hb.audition_form': 1 }, fx: { energy: -12 }, skill: { music: 2, act: 1 },
              game: { id: 'rhythm', title: '試鏡曲〈第一顆星〉', bpm: 112, len: 25, lanes: 4 }, flag: { hb_audition: 1 }, ex: 'serious',
              msg: ['經紀人放下筆：「聲音很乾淨，回去等通知。」', '唱完最後一句，評審們互看了一眼，點了點頭。'] },
            { t: '簽下練習生合約', m: 40, need: { flag: 'hb_audition', noflag: 'hb_contract' }, flag: { hb_contract: 1 }, give: { 'hb.staff_pass': 1 }, daily: 1, fx: { mood: 20 }, ex: 'happy',
              msg: ['你在合約最後一頁簽上名字，經紀人遞來一張工作證。', '「從今天起，我們是同一隊的了。」'] },
            { t: '查看藝人日程', m: 10, go: 'starlight', msg: ['打開星途日程表。'] }
          ] },
        { id: 'mirror', n: '試鏡室立鏡', k: 'mirror', x: 360, code: 'AG-005', c: '#C9C3E6', desc: '全身立鏡，邊框貼著「笑容要到眼睛」的便條。',
          acts: [
            { t: '對鏡練表情', m: 15, skill: { act: 1 }, fx: { mood: 3 }, ex: 'laugh', msg: ['從微笑練到驚訝，臉都有點痠了。', '你發現自己笑的時候左邊嘴角比較高。'] },
            { t: '整理儀容', m: 10, fx: { hygiene: 6, mood: 2 }, skill: { style: 1 }, msg: ['把瀏海撥順，看起來精神多了。', '衣領翻好，準備上場。'] }
          ] },
        { id: 'cam', n: '試鏡攝影機', k: 'camera', x: 420, code: 'AG-006', c: '#2A2A33', desc: '錄試鏡影片用的腳架攝影機。',
          states: ['待機', '錄影中'],
          acts: [
            { t: '開始錄影', m: 1, set: 'toggle', msg: ['紅燈亮起。', '紅燈熄了，回到待機。'] },
            { t: '錄自我介紹', m: 20, need: { state: 1 }, skill: { act: 2 }, fx: { energy: -4 }, msg: ['重錄了三次，第四次終於沒有吃螺絲。', '你用一句話介紹自己：「我想讓人聽了會笑。」'] },
            { t: '拍宣傳照', m: 30, need: { flag: 'hb_contract' }, skill: { photo: 1, style: 1 }, game: { id: 'timing', label: '抓表情', verb: '按快門', rounds: 3, zone: 0.16, speed: 1.1 }, msg: ['攝影師說這張可以放官網。', '燈光一打，你下意識挺直了背。'] }
          ] },
        { id: 'notice', n: '試鏡公告板', k: 'board', x: 500, code: 'AG-007', c: '#E6C36A', desc: '貼著本月試鏡梯次與新人排行。',
          acts: [
            { t: '看試鏡公告', m: 5, skill: { biz: 1 }, msg: ['這個月的試鏡主題是「說故事的歌聲」。', '公告寫著：先完成練習生學院階段考核。'] },
            { t: '看新人人氣榜', m: 5, fx: { mood: 3 }, msg: ['榜首是一個會彈吉他的女生，好厲害。', '第七名旁邊貼了一張「加油」便條。'] }
          ] },
        { id: 'plant', n: '大廳琴葉榕', k: 'plant', x: 620, h: 80, code: 'AG-008', c: '#3F8F5A', desc: '前台說這盆琴葉榕是公司的吉祥物。',
          acts: [
            { t: '幫忙澆水', m: 3, skill: { garden: 1 }, fx: { mood: 2 }, daily: 1, msg: ['葉子亮晶晶的。', '前台對你比了個讚。'] },
            { t: '擦拭葉片', m: 5, fx: { mood: 2, hygiene: -1 }, msg: ['一片一片擦乾淨，心也靜下來了。', '葉片上的灰塵比想像中多。'] }
          ] }
      ]
    },
    {
      id: 'trainee', n: '練習生學院', en: 'TRAINEE ACADEMY', sub: '聲樂、舞蹈、表演、樂理與階段考核',
      desc: '整面鏡牆的練習室裡飄著止汗噴霧的味道，音箱正在放節拍器。',
      open: [8, 22], w: 760, sign: 'PRACTICE',
      theme: { wall: '#22303F', wall2: '#2E4257', floor: 'wood', fc: '#B98A5A', trim: '#8FE3FF', light: 'cool', deco: 'glass' },
      npc: [
        { n: '白曜・舞蹈老師', x: 220, hours: [9, 21], lines: ['重心放低，膝蓋放鬆，節拍要在身體裡。', '動作做小沒關係，但每一拍都要乾淨。', '練到累了就喝水，受傷最不划算。'] },
        { n: '林芷妍・聲樂老師', x: 520, hours: [10, 22], lines: ['先開嗓，不要一來就唱高音。', '氣息穩了，聲音自然就有表情。', '每個人的音色都不一樣，那就是你的武器。'] }
      ],
      objs: [
        { id: 'piano', n: '開嗓用直立鋼琴', k: 'piano', x: 20, code: 'TR-001', c: '#1C1C24', desc: '琴鍵有點舊了，音準卻每週都有人調。',
          acts: [
            { t: '開嗓練習', m: 20, skill: { music: 2 }, fx: { energy: -4 }, game: { id: 'simon', pads: ['Do', 'Mi', 'Sol', 'Do↑'], rounds: 5 }, msg: ['音階一路爬上去，喉嚨暖開了。', '老師說你的中音區很穩。'] },
            { t: '樂理小考', m: 30, skill: { music: 1, read: 1 },
              game: { id: 'quiz', pick: 4, qs: [
                ['C 大調音階有幾個升降記號？', ['0 個', '1 個', '2 個'], 0],
                ['四四拍每小節有幾拍？', ['三拍', '四拍', '六拍'], 1],
                ['「漸強」的記號是？', ['cresc.', 'rit.', 'a tempo'], 0],
                ['二分音符等於幾個四分音符？', ['一個', '兩個', '四個'], 1],
                ['五線譜上高音譜記號又叫？', ['F 譜號', 'G 譜號', 'C 譜號'], 1],
                ['和弦 C-E-G 是什麼和弦？', ['C 大三和弦', 'C 小三和弦', 'G 大三和弦'], 0]
              ] }, msg: ['交卷時老師在你的考卷上畫了一個音符。', '原來看譜沒有想像中難。'] }
          ] },
        { id: 'mic', n: '聲樂練習麥克風', k: 'mic', x: 120, code: 'TR-002', c: '#C0C0D0', desc: '接著小音箱，可以聽到自己的聲音回放。',
          acts: [
            { t: '練唱指定曲', m: 30, need: { st: { energy: 15 } }, skill: { music: 2 }, fx: { energy: -8, mood: 4 }, msg: ['副歌那個轉音終於唱穩了。', '回放時你發現自己換氣的位置很漂亮。'] },
            { t: '錄一段回放', m: 10, skill: { music: 1 }, fx: { mood: 2 }, msg: ['原來自己的聲音在錄音裡是這樣的。', '你把錄音存進手機，打算睡前再聽。'] }
          ] },
        { id: 'floor', n: '舞蹈練習區', k: 'stage', x: 170, w: 200, code: 'TR-003', c: '#8C6A4A', c2: '#8FE3FF', desc: '地板貼著走位膠帶，鏡牆前每一格都編了號。',
          acts: [
            { t: '跟拍練舞', m: 40, need: { st: { energy: 20 } }, skill: { dance: 3 }, fx: { energy: -14, hygiene: -6, mood: 5 }, game: { id: 'rhythm', title: '練習曲〈霓虹節拍〉', bpm: 128, len: 30, lanes: 4 }, ex: 'happy', msg: ['最後一個 8 拍你和音樂完全對上了。', '老師拍手：「這段可以放進考核！」'] },
            { t: '基本功訓練', m: 30, skill: { dance: 2, sport: 1 }, fx: { energy: -10, hygiene: -4 }, msg: ['律動、wave、側滑步，一輪下來全身是汗。', '拉筋時你發現自己比上週軟了一點。'] },
            { t: '即興表演練習', m: 25, skill: { act: 2 }, fx: { energy: -5, mood: 4 }, msg: ['題目是「在雨中找到失物」，大家都笑了。', '你用一個眼神就演出了驚喜。'] }
          ] },
        { id: 'speaker', n: '練習室音箱', k: 'speaker', x: 390, code: 'TR-004', c: '#2B2B35', desc: '放音樂、放節拍器都靠它。',
          states: ['關閉', '播放節拍器'],
          acts: [
            { t: '開關節拍器', m: 1, set: 'toggle', msg: ['嗒、嗒、嗒，節拍器開始響。', '練習室安靜下來。'] },
            { t: '跟著節拍器練拍感', m: 15, need: { state: 1 }, skill: { dance: 1, music: 1 }, fx: { energy: -3 }, msg: ['你閉上眼數拍，一次都沒掉。', '從 90 調到 120，腳步還跟得上。'] }
          ] },
        { id: 'eval', n: '階段考核評審桌', k: 'desk', x: 440, w: 110, code: 'TR-005', c: '#3B3B52', c2: '#FFD86B', desc: '每週一次的階段考核在這裡進行，評分只看聲音、舞蹈和舞台表現。',
          acts: [
            { t: '參加階段考核', m: 60, need: { st: { energy: 25 }, skill: { music: 3 } }, skill: { music: 2, dance: 2, act: 1 }, fx: { energy: -15 },
              game: { id: 'rhythm', title: '考核曲〈港口晨光〉', bpm: 120, len: 30, lanes: 4, pass: 65 }, flag: { hb_eval_pass: 1 }, ex: 'serious',
              msg: ['評審在成績單上寫：「舞台感很好，可以去試鏡了。」', '你鞠躬下台，才發現手心全是汗。'] },
            { t: '查看練習生日程', m: 5, go: 'starlight', msg: ['打開星途日程。'] },
            { t: '聽評審講評', m: 20, skill: { act: 1, music: 1 }, fx: { mood: 3 }, msg: ['「下一次，把歌詞的故事唱給一個人聽。」', '評審說你換拍時肩膀太緊，要放鬆。'] }
          ] },
        { id: 'locker', n: '練習生置物櫃', k: 'locker', x: 570, code: 'TR-006', c: '#5A7AA0', desc: '每一格都貼著名字貼紙和應援小卡。',
          acts: [
            { t: '換上練習服', m: 10, fx: { mood: 2 }, skill: { style: 1 }, msg: ['寬鬆的練習服，動起來好舒服。', '你把頭髮綁高，準備開練。'] },
            { t: '沖澡換衣', m: 20, fx: { hygiene: 30, energy: 4 }, msg: ['熱水沖下來，肩膀終於鬆開了。', '換上乾淨衣服，整個人清爽起來。'] }
          ] },
        { id: 'fridge', n: '補給冷藏櫃', k: 'fridge', x: 650, code: 'TR-007', c: '#E8F4FF', desc: '放著能量便當和運動飲料，練習生自取付費。',
          acts: [
            { t: '買能量便當', m: 5, cost: 110, give: { 'hb.bento': 1 }, msg: ['雞肉、糙米、滿滿青菜，吃飽才有力氣練。', '便當蓋上貼著「今天也辛苦了」。'] },
            { t: '買星港汽水', m: 3, cost: 45, give: { 'hb.cola': 1 }, msg: ['冰得剛剛好。', '瓶身上印著練習生學院的校徽。'] }
          ] },
        { id: 'clock', n: '練習室時鐘', k: 'clock', x: 700, y: 30, code: 'TR-008', desc: '指針旁貼著一張「別練過頭」的便條。',
          acts: [
            { t: '看時間小歇', m: 10, fx: { energy: 6 }, ex: 'sleepy', msg: ['靠在牆邊閉眼十分鐘。', '原來已經練了這麼久。'] },
            { t: '寫練習日誌', m: 15, skill: { read: 1 }, fx: { mood: 3 }, msg: ['今天：轉音穩了、第三段走位還要加強。', '日誌最後畫了一顆星星給自己。'] }
          ] }
      ]
    },
    {
      id: 'studio', n: '星光錄音室', en: 'STARLIGHT STUDIO', sub: '多軌編曲、錄音、混音與專輯發行',
      desc: '隔音門關上的瞬間，世界安靜得只剩自己的心跳。混音台的燈一排排亮著。',
      open: [10, 24], fee: 0, w: 680, sign: 'ON AIR',
      theme: { wall: '#18161F', wall2: '#2A2433', floor: 'carpet', fc: '#3A2E44', trim: '#FF5A7A', light: 'dim', deco: 'panel' },
      npc: [{ n: '阿哲・錄音師', x: 200, hours: [12, 24], lines: ['耳機音量我幫你調好了，有問題舉手。', '第一次錄音都會緊張，多錄幾軌就好。', '混音是讓每個聲音都有自己的位置。'] }],
      objs: [
        { id: 'onair', n: '錄音中燈號', k: 'neon', x: 260, y: 20, txt: 'ON AIR', code: 'ST-001', c: '#FF5A7A', desc: '錄音時會亮紅燈，提醒外面的人安靜。',
          states: ['熄燈', '亮燈'],
          acts: [
            { t: '開關燈號', m: 1, set: 'toggle', msg: ['ON AIR 亮了，空氣都緊張了起來。', '燈熄了，大家鬆了口氣。'] },
            { t: '在燈下打氣', m: 3, need: { state: 1 }, fx: { mood: 4 }, msg: ['你對著燈號握了握拳。', '紅光照在臉上，有種要上場的感覺。'] }
          ] },
        { id: 'booth', n: '隔音錄音間', k: 'booth', x: 30, w: 90, code: 'ST-002', c: '#3C3550', desc: '裡面只有一支麥克風和一副耳機。',
          acts: [
            { t: '錄製人聲', m: 60, need: { st: { energy: 20 } }, skill: { music: 3 }, fx: { energy: -12, mood: 6 }, game: { id: 'rhythm', title: '人聲錄音', bpm: 96, len: 30, lanes: 3 }, msg: ['第七軌是最好的一軌，阿哲比了個 OK。', '你在副歌加了一個小即興，錄音師笑了。'] },
            { t: '錄出道單曲', m: 90, need: { flag: 'hb_contract', st: { energy: 30 } }, skill: { music: 4 }, fx: { energy: -18 }, give: { 'hb.demo': 1 }, daily: 1, game: { id: 'rhythm', title: '出道單曲〈星港來信〉', bpm: 118, len: 35, lanes: 4, pass: 70 }, flag: { hb_single: 1 }, ex: 'happy', msg: ['錄完最後一個音，控制室裡傳來掌聲。', '「這首會被很多人聽到的。」阿哲說。'] }
          ] },
        { id: 'console', n: '多軌混音台', k: 'desk', x: 150, w: 140, code: 'ST-003', c: '#26232E', c2: '#7CFFB2', desc: '幾十個推桿與旋鈕，螢幕上是一條條音軌。',
          acts: [
            { t: '編曲', m: 60, skill: { music: 2, code: 1 }, fx: { energy: -6 }, game: { id: 'craft', name: '原創小曲', order: false, steps: [['節奏', ['城市流行', '慢板抒情', '電子舞曲', 'Lo-fi']], ['主旋律', ['鋼琴', '合成器', '吉他', '口琴']], ['和聲', ['三度和聲', '八度齊唱', '無和聲']], ['結尾', ['淡出', '一聲重音', '回到前奏']]] }, msg: ['一首帶著海風味的小曲成形了。', '你把檔案命名為「凌晨三點的星港」。'] },
            { t: '混音', m: 45, skill: { music: 2 }, game: { id: 'timing', label: '推桿對齊', verb: '定住', rounds: 4, zone: 0.14, speed: 1 }, msg: ['人聲往前推一點，鼓往後一點，剛剛好。', '阿哲說低頻再收一點就能發行了。'] },
            { t: '燒錄試聽小樣', m: 20, cost: 80, give: { 'hb.demo': 1 }, msg: ['光碟上用麥克筆寫了歌名。', '機器嗡嗡轉，小樣燒好了。'] }
          ] },
        { id: 'guitar', n: '木吉他立架', k: 'guitar', x: 310, code: 'ST-004', c: '#C98A4A', desc: '錄音室的公用木吉他，弦是新換的。',
          acts: [
            { t: '彈幾個和弦', m: 20, skill: { music: 1 }, fx: { mood: 6 }, msg: ['C、G、Am、F，萬用的四個和弦。', '你隨口唱了兩句，竟然挺好聽。'] },
            { t: '調音', m: 5, skill: { music: 1 }, msg: ['六條弦都對準了。', '調音器的指針停在正中間。'] }
          ] },
        { id: 'drum', n: '電子鼓組', k: 'drum', x: 360, code: 'ST-005', c: '#3A3A48', c2: '#FF5A7A', desc: '戴上耳機打，外面一點聲音都聽不到。',
          acts: [
            { t: '打一段節奏', m: 20, skill: { music: 1, sport: 1 }, fx: { energy: -6, mood: 6 }, game: { id: 'rhythm', title: '鼓組練習', bpm: 140, len: 20, lanes: 3 }, msg: ['大鼓、小鼓、銅鈸，越打越順。', '最後一記重音打下去，超爽快。'] },
            { t: '錄鼓軌', m: 30, skill: { music: 2 }, fx: { energy: -8 }, msg: ['鼓軌錄好了，整首歌突然有了骨架。', '阿哲說你的拍子很穩。'] }
          ] },
        { id: 'speaker', n: '監聽喇叭', k: 'speaker', x: 450, code: 'ST-006', c: '#202028', desc: '聲音乾淨到聽得見呼吸。',
          acts: [
            { t: '回放作品', m: 15, fx: { mood: 6 }, skill: { music: 1 }, msg: ['從喇叭聽到自己的歌，起了雞皮疙瘩。', '你在第二段聽到一個小瑕疵，記了下來。'] },
            { t: '聽前輩專輯', m: 30, fx: { mood: 5 }, skill: { music: 1, read: 1 }, msg: ['原來那首歌的副歌藏了三層和聲。', '聽完整張專輯，窗外天都黑了。'] }
          ] },
        { id: 'sofa', n: '控制室沙發', k: 'sofa', x: 520, code: 'ST-007', c: '#4A3A5A', desc: '錄音空檔大家都窩在這裡。',
          acts: [
            { t: '小睡一下', m: 30, fx: { energy: 14 }, ex: 'sleepy', msg: ['睡了半小時，耳朵也休息了。', '醒來時阿哲在你身上蓋了外套。'] },
            { t: '寫歌詞', m: 40, skill: { read: 1, music: 1 }, fx: { mood: 4 }, msg: ['「把海浪折成信，寄給還沒遇見的人。」', '筆記本又多了半頁歌詞。'] }
          ] }
      ]
    },
    {
      id: 'arena', n: '全息演唱會場', en: 'HOLO ARENA', sub: '舞台設計、燈光特效、售票、彩排與演出',
      desc: '圓形場館的頂棚投著流動的星雲，舞台上方的全息裝置正在待機。',
      open: [16, 24], w: 900, sign: 'HOLO LIVE',
      theme: { wall: '#0D0B1E', wall2: '#1A1638', floor: 'metal', fc: '#2B2A40', trim: '#00E5FF', light: 'neon', deco: 'glass' },
      npc: [
        { n: '魏小滿・售票員', x: 40, hours: [16, 23], lines: ['今晚的場次還有位子喔！', '應援棒記得先充電～', '看完記得填問卷，可以抽周邊。'] },
        { n: '歐陽岑・舞台總監', x: 420, hours: [16, 24], lines: ['燈光、走位、全息投影，一個都不能出錯。', '彩排比正式演出還累，但很值得。', '想上台？先從你自己的練習生日程開始吧。'] }
      ],
      objs: [
        { id: 'ticket', n: '售票櫃檯', k: 'register', x: 20, code: 'AR-001', c: '#1F1D3A', c2: '#00E5FF', desc: '全息演唱會門票與周邊都在這裡買。',
          acts: [
            { t: '買演唱會門票', m: 10, cost: 680, give: { 'hb.concert_ticket': 1 }, msg: ['拿到一張會發光的全息門票。', '座位在搖滾區第五排！'] },
            { t: '買應援棒', m: 5, cost: 260, give: { 'hb.lightstick': 1 }, msg: ['應援棒可以切換七種顏色。', '握把上刻著星星，好可愛。'] }
          ] },
        { id: 'stage', n: '主舞台', k: 'stage', x: 130, w: 300, code: 'AR-002', c: '#2E2B55', c2: '#00E5FF', desc: '可升降的圓形主舞台，下方藏著全息投影機。',
          acts: [
            { t: '看演唱會', m: 120, need: { item: { 'hb.concert_ticket': 1 } }, take: { 'hb.concert_ticket': 1 }, fx: { mood: 35, energy: -10 }, skill: { music: 1 }, ex: 'laugh', msg: ['安可曲時全場的應援棒變成一片星海。', '全息舞者從舞台飛到頭頂，大家都尖叫了。'] },
            { t: '帶應援棒應援', m: 20, need: { item: { 'hb.lightstick': 1, 'hb.concert_ticket': 1 } }, take: { 'hb.concert_ticket': 1 }, fx: { mood: 30, energy: -8 }, game: { id: 'rhythm', title: '應援口號', bpm: 132, len: 25, lanes: 3 }, ex: 'happy', msg: ['你的應援口號跟全場對上了！', '台上的歌手朝你這區揮手。'] },
            { t: '參加彩排', m: 60, need: { flag: 'hb_contract', st: { energy: 25 } }, skill: { dance: 2, act: 2 }, fx: { energy: -15 }, flag: { hb_rehearsal: 1 }, msg: ['你第一次站上這麼大的舞台走位。', '總監說：「站位很準，下次加上表情。」'] }
          ] },
        { id: 'lights', n: '舞台燈架', k: 'lightrig', x: 450, code: 'AR-003', c: '#444458', c2: '#FFE066', desc: '搖頭燈、雷射、煙霧機都接在這排燈架上。',
          states: ['熄燈', '暖色', '霓虹'],
          acts: [
            { t: '切成暖色燈', m: 2, set: 1, msg: ['舞台被暖黃色的光包圍。'] },
            { t: '切成霓虹燈', m: 2, set: 2, msg: ['藍紫色雷射掃過整個場館。'] },
            { t: '設計燈光秀', m: 40, skill: { art: 2, code: 1 }, game: { id: 'simon', pads: ['追光', '雷射', '煙霧', '頻閃'], rounds: 5 }, set: 2, msg: ['燈光跟著副歌一起爆開，總監點頭。', '你排的燈光順序被存成了範本。'] }
          ] },
        { id: 'holo', n: '全息投影主控台', k: 'desk', x: 510, w: 110, code: 'AR-004', c: '#16142A', c2: '#B26BFF', desc: '控制舞台上方全息影像的主控台。',
          acts: [
            { t: '設計全息特效', m: 45, skill: { art: 2, code: 2 }, game: { id: 'craft', name: '全息舞台特效', order: false, steps: [['背景', ['星空', '海底', '霓虹街道', '花海']], ['主特效', ['流星雨', '巨大鯨魚', '光之階梯']], ['收尾', ['煙火', '花瓣飄落', '全場暗燈']]] }, msg: ['一條光之鯨魚游過觀眾席上空。', '你的特效被排進了下週的演出。'] },
            { t: '測試投影', m: 15, skill: { code: 1 }, fx: { mood: 4 }, msg: ['舞台中央浮出一顆旋轉的星球。', '投影閃了一下，重新校正就好了。'] }
          ] },
        { id: 'speaker', n: '巨型音箱塔', k: 'speaker', x: 650, w: 50, h: 110, code: 'AR-005', c: '#18181F', desc: '低音一下去，地板都在震。',
          acts: [
            { t: '試音', m: 15, skill: { music: 1 }, fx: { mood: 3 }, msg: ['「一、二、三，試音。」聲音傳到最後一排。', '低頻太強，請音控收了一點。'] },
            { t: '貼近感受低音', m: 5, fx: { mood: 4, energy: 3 }, msg: ['胸口跟著鼓聲一起跳。', '耳朵嗡嗡的，下次要站遠一點。'] }
          ] },
        { id: 'merch', n: '周邊販售櫃', k: 'case', x: 720, code: 'AR-006', c: '#2A2544', desc: '巡演毛巾、徽章、限定小卡。',
          acts: [
            { t: '買巡演小卡', m: 10, cost: 150, give: { 'hb.photocard': 1 }, fx: { mood: 6 }, msg: ['抽到閃卡！', '小卡背面印著手寫的謝謝。'] },
            { t: '逛周邊', m: 15, fx: { mood: 4 }, skill: { style: 1 }, msg: ['巡演毛巾的設計好有質感。', '你在心裡把願望清單排好了。'] }
          ] },
        { id: 'board', n: '問卷抽獎機', k: 'kiosk', x: 820, code: 'AR-007', c: '#3A3466', desc: '填觀後問卷，就能抽周邊。',
          acts: [
            { t: '填觀後問卷', m: 10, need: { item: { 'hb.lightstick': 1 } }, give: { 'hb.photocard': 1 }, daily: 1, fx: { mood: 4 }, msg: ['抽中一張限定小卡。', '問卷最後一題你寫了好長的感想。'] },
            { t: '看下期演出表', m: 5, skill: { biz: 1 }, msg: ['下個月有一場海上全息演唱會。', '演出表最下面寫著「新人特別場：招募中」。'] }
          ] }
      ]
    },
    {
      id: 'cinema', n: '霓虹影城', en: 'NEON CINEMA', sub: '觀影選座、電影製作與試鏡',
      desc: '大廳飄著焦糖爆米花的香味，售票機的螢幕閃著今日場次。',
      open: [10, 26], w: 760, sign: 'NOW SHOWING',
      theme: { wall: '#2A0F1E', wall2: '#45182F', floor: 'carpet', fc: '#6E1F35', trim: '#FFC857', light: 'warm', deco: 'stripe' },
      npc: [
        { n: '阿布・影城店員', x: 160, hours: [10, 26], lines: ['爆米花要甜的還是鹹的？', '中間偏後的位子音效最好喔。', '午夜場的人比較少，很適合一個人看。'] },
        { n: '紀導・獨立導演', x: 560, hours: [14, 23], lines: ['我在找會用眼神說話的演員。', '劇本寫好了，就差一個人來讀它。', '拍電影就是一群人一起作夢。'] }
      ],
      objs: [
        { id: 'kiosk', n: '自助售票機', k: 'kiosk', x: 20, code: 'CN-001', c: '#3A1428', c2: '#FFC857', desc: '可以選場次、選座位。',
          acts: [
            { t: '買電影票', m: 5, cost: 300, give: { 'hb.movie_ticket': 1 }, msg: ['選了 H 排正中間，完美。', '今天的場次是太空冒險片《星塵郵差》。'] },
            { t: '買午夜場優惠票', m: 5, cost: 220, need: { hour: [22, 26] }, give: { 'hb.movie_ticket': 1 }, msg: ['午夜場打了折，賺到了。', '整排只有你一個人訂位。'] }
          ] },
        { id: 'snackbar', n: '爆米花吧檯', k: 'counter', x: 80, w: 130, code: 'CN-002', c: '#FFC857', c2: '#C8102E', desc: '爆米花機嘩啦嘩啦地響。',
          dirt: true,
          acts: [
            { t: '買焦糖爆米花', m: 5, cost: 90, give: { 'hb.popcorn': 1 }, msg: ['一大桶，還是熱的。', '店員偷偷多舀了一勺。'] },
            { t: '買汽水', m: 3, cost: 50, give: { 'hb.cola': 1 }, msg: ['冰塊叮叮作響。'] },
            { t: '幫忙清理吧檯', m: 15, clean: true, earn: 120, daily: 1, skill: { work: 1 }, msg: ['你把灑出來的爆米花掃乾淨，店員請你一張折價券的錢。', '吧檯擦得亮晶晶的。'] }
          ] },
        { id: 'poster', n: '本週上映海報', k: 'poster', x: 250, y: 46, w: 50, h: 70, code: 'CN-003', c: '#2B1E4A', desc: '《星塵郵差》《雨港偵探社》《貓咪月台》。',
          acts: [
            { t: '研究電影海報', m: 5, skill: { art: 1 }, msg: ['海報構圖都把主角放在三分線上。', '《貓咪月台》的配色好溫柔。'] },
            { t: '拍海報打卡', m: 3, skill: { photo: 1 }, fx: { mood: 3 }, msg: ['上傳霓圈，朋友說也想看。'] }
          ] },
        { id: 'gate', n: '驗票閘門', k: 'gate', x: 240, code: 'CN-004', c: '#5A1F35', desc: '把電影票放上去就會開門。',
          acts: [
            { t: '進場看電影', m: 120, need: { item: { 'hb.movie_ticket': 1 } }, take: { 'hb.movie_ticket': 1 }, fx: { mood: 25, energy: -4 }, skill: { act: 1 }, ex: 'smile', msg: ['片尾彩蛋讓全場都笑了。', '結局那場戲你哭得好慘，但很值得。', '散場後你還在想那句台詞。'] },
            { t: '邊吃爆米花邊看', m: 120, need: { item: { 'hb.movie_ticket': 1, 'hb.popcorn': 1 } }, take: { 'hb.movie_ticket': 1, 'hb.popcorn': 1 }, fx: { mood: 32, hunger: 12 }, ex: 'x22a', msg: ['電影院的爆米花就是特別好吃。', '爆米花在最緊張的地方吃完了。'] }
          ] },
        { id: 'seats', n: '影廳座椅', k: 'sofa', x: 320, w: 150, code: 'CN-005', c: '#8C1C35', desc: '可以往後躺的電動座椅。',
          acts: [
            { t: '躺著休息', m: 20, fx: { energy: 10 }, ex: 'sleepy', msg: ['電影開演前，你差點睡著。'] },
            { t: '寫觀後影評', m: 30, skill: { read: 1, act: 1 }, fx: { mood: 4 }, msg: ['你寫了三百字，標題是「郵差也有自己的信」。', '影評被影城官方帳號轉發了。'] }
          ] },
        { id: 'camera', n: '獨立電影攝影機', k: 'camera', x: 500, code: 'CN-006', c: '#222222', desc: '紀導的拍片器材，影城角落正在拍短片。',
          acts: [
            { t: '領取試鏡劇本', m: 10, give: { 'hb.script': 1 }, daily: 1, msg: ['劇本封面寫著《港口最後一班渡輪》。'] },
            { t: '電影試鏡', m: 40, need: { item: { 'hb.script': 1 } }, take: { 'hb.script': 1 }, skill: { act: 3 }, fx: { energy: -8 }, game: { id: 'timing', label: '台詞情緒', verb: '開口', rounds: 4, zone: 0.14, speed: 1.2 }, flag: { hb_film_cast: 1 }, msg: ['紀導說：「就是這個眼神。」', '你得到一個有台詞的小角色。'] },
            { t: '參與拍攝', m: 90, need: { flag: 'hb_film_cast' }, earn: 900, daily: 1, skill: { act: 2 }, fx: { energy: -14 }, msg: ['拍了十二個鏡次，殺青時大家一起鼓掌。', '片酬入帳，還領了一份劇組便當的錢。'] }
          ] },
        { id: 'screen', n: '大廳預告螢幕', k: 'screen', x: 560, y: 36, txt: 'TRAILER', code: 'CN-007', desc: '輪播下個月的預告片。',
          acts: [
            { t: '看預告片', m: 10, fx: { mood: 5 }, msg: ['《雨港偵探社》續集要上了！', '預告最後一秒的畫面好有梗。'] },
            { t: '猜劇情小遊戲', m: 15, game: { id: 'memory', pairs: 5 }, fx: { mood: 6 }, msg: ['你把每部片的主角和道具配對成功。'] }
          ] },
        { id: 'plant', n: '大廳棕櫚盆栽', k: 'plant', x: 690, code: 'CN-008', c: '#3E8A4F', desc: '金色盆子裡的棕櫚。',
          acts: [
            { t: '在旁邊等朋友', m: 15, fx: { mood: 2, energy: 3 }, msg: ['滑手機等開場。'] },
            { t: '撿起掉落的票根', m: 2, skill: { work: 1 }, msg: ['把別人掉的票根丟進回收桶。'] }
          ] }
      ]
    },
    {
      id: 'fashion', n: '時尚設計中心', en: 'FASHION LAB', sub: '服裝搭配與試穿（連到衣櫃）',
      desc: '一整排人台穿著未完成的作品，布料樣本像彩虹一樣掛在牆上。',
      open: [10, 22], w: 680, sign: 'ATELIER',
      theme: { wall: '#F5EDE6', wall2: '#E6D5C8', floor: 'wood', fc: '#C9A47E', trim: '#B76E79', light: 'warm', deco: 'stripe' },
      npc: [{ n: '蘇綺・設計師', x: 260, hours: [10, 22], lines: ['顏色先選一個主角，其他當配角。', '穿起來自在，才是好看。', '想試穿？試衣間在最裡面。'] }],
      objs: [
        { id: 'rack', n: '新品衣架', k: 'rack', x: 20, code: 'FS-001', c: '#B76E79', desc: '本季新品，都可以試穿。',
          acts: [
            { t: '試穿搭配', m: 10, go: 'wear', msg: ['打開衣櫃。'] },
            { t: '整理衣架', m: 15, skill: { style: 1, work: 1 }, msg: ['按顏色深淺排好，看起來像漸層。'] }
          ] },
        { id: 'mannequin', n: '展示人台', k: 'mannequin', x: 110, code: 'FS-002', c: '#E8DCCF', desc: '穿著一件只完成一半的星空長外套。',
          acts: [
            { t: '立裁練習', m: 40, skill: { style: 2, craft: 1 }, fx: { energy: -5 }, msg: ['你用大頭針固定出漂亮的垂墜感。', '設計師說你的抓皺很自然。'] },
            { t: '換季陳列', m: 20, skill: { style: 1, art: 1 }, fx: { mood: 3 }, msg: ['把人台換成春季穿搭。'] }
          ] },
        { id: 'table', n: '打版工作桌', k: 'table', x: 170, w: 120, code: 'FS-003', c: '#D8C2A8', desc: '桌上有版型紙、剪刀和布尺。',
          acts: [
            { t: '設計一套衣服', m: 60, skill: { style: 3, art: 1 }, fx: { energy: -6 }, game: { id: 'craft', name: '原創套裝', order: false, steps: [['主題', ['海港水手', '夜城霓虹', '溫室花園', '學院制服']], ['主色', ['奶油白', '深海藍', '霓虹粉', '苔綠']], ['版型', ['寬鬆', '修身', 'A 字']], ['點綴', ['金屬釦', '刺繡星星', '蕾絲邊', '口袋']]] }, msg: ['設計圖釘上了靈感牆。', '設計師說這套可以做樣衣。'] },
            { t: '學看版型', m: 30, skill: { style: 1, read: 1 }, msg: ['原來袖子的弧度這麼講究。'] }
          ] },
        { id: 'sewing', n: '工業縫紉機', k: 'desk', x: 310, w: 90, code: 'FS-004', c: '#4A4A55', c2: '#B76E79', desc: '縫起來又快又直。',
          dirt: true,
          acts: [
            { t: '縫製樣衣', m: 60, skill: { craft: 2, style: 1 }, fx: { energy: -8 }, game: { id: 'timing', label: '車直線', verb: '踩踏板', rounds: 4, zone: 0.15, speed: 1.1 }, msg: ['車線直直的，好有成就感。', '你縫好了一件小背心。'] },
            { t: '清理線頭與油漬', m: 10, clean: true, skill: { work: 1 }, msg: ['把機器裡的線頭清出來，上了一點油。'] }
          ] },
        { id: 'mirror', n: '三面鏡', k: 'mirror', x: 420, w: 50, code: 'FS-005', c: '#E0D6EA', desc: '前後左右都看得一清二楚。',
          acts: [
            { t: '檢查整體造型', m: 10, skill: { style: 1 }, fx: { mood: 4 }, msg: ['原來從背面看也很好看。'] },
            { t: '換套衣服', m: 10, go: 'wear', msg: ['進衣櫃換裝。'] }
          ] },
        { id: 'fabric', n: '布料樣本牆', k: 'wshelf', x: 480, y: 56, w: 120, code: 'FS-006', c: '#C9A0DC', desc: '上百種布料樣本，摸起來手感都不同。',
          acts: [
            { t: '認識布料', m: 20, skill: { style: 1, craft: 1 }, game: { id: 'sort', bins: ['天然纖維', '人造纖維'], n: 8, items: [['棉', 0], ['麻', 0], ['羊毛', 0], ['蠶絲', 0], ['聚酯纖維', 1], ['尼龍', 1], ['壓克力纖維', 1], ['彈性纖維', 1], ['羊絨', 0], ['人造絲', 1]] }, msg: ['你閉眼就能摸出亞麻和棉的差別了。'] },
            { t: '挑布料靈感', m: 10, fx: { mood: 4 }, skill: { art: 1 }, msg: ['一塊灰藍色的燈芯絨讓你想到夜晚的海。'] }
          ] },
        { id: 'sofa', n: '試衣間外沙發', k: 'sofa', x: 520, code: 'FS-007', c: '#B76E79', desc: '陪朋友試衣服時坐的地方。',
          acts: [
            { t: '坐著翻時尚雜誌', m: 20, skill: { style: 1 }, fx: { energy: 4 }, msg: ['今年流行把運動外套配長裙。'] },
            { t: '幫朋友給意見', m: 15, fx: { mood: 5 }, skill: { style: 1 }, msg: ['你說「換那件米色的」，朋友真的比較好看。'] }
          ] }
      ]
    },
    {
      id: 'photo', n: '專業攝影棚', en: 'PRO STUDIO', sub: '妝造、燈光、鏡頭與證件照',
      desc: '白色無縫背景紙從天花板垂下，柔光箱把整個空間照得像雲。',
      open: [9, 23], w: 640, sign: 'STUDIO 7',
      theme: { wall: '#ECEFF3', wall2: '#D6DBE2', floor: 'concrete', fc: '#B8BCC4', trim: '#333A44', light: 'cool', deco: 'plain' },
      npc: [{ n: '小柚・攝影師', x: 300, hours: [9, 23], lines: ['下巴收一點，眼睛看鏡頭上方。', '放輕鬆，我們聊天就好。', '妝造好了就可以直接進棚拍。'] }],
      objs: [
        { id: 'makeup', n: '妝造化妝台', k: 'desk', x: 20, w: 90, code: 'PH-001', c: '#F4E4EC', c2: '#FFE7A0', desc: '鏡子邊一圈燈泡，桌上排滿刷具。',
          acts: [
            { t: '請人做妝造', m: 40, cost: 450, fx: { mood: 10, hygiene: 6 }, skill: { style: 1 }, msg: ['底妝好服貼，整個人都亮了。', '造型師幫你加了一點亮片在眼尾。'] },
            { t: '學基本化妝', m: 30, skill: { style: 2 }, game: { id: 'craft', name: '日常淡妝', order: true, steps: [['第一步', ['保濕', '眼影', '唇彩']], ['第二步', ['眼影', '底妝', '唇彩']], ['第三步', ['唇彩', '眼影', '保濕']]] }, msg: ['原來順序對了，妝就不容易浮。'] }
          ] },
        { id: 'lights', n: '柔光箱燈組', k: 'lightrig', x: 140, code: 'PH-002', c: '#FFFFFF', c2: '#B0B8C4', desc: '可以調色溫和亮度。',
          states: ['關閉', '柔光', '戲劇光'],
          acts: [
            { t: '開柔光', m: 2, set: 1, msg: ['光線像陰天一樣柔和。'] },
            { t: '開戲劇光', m: 2, set: 2, msg: ['側邊一道硬光，影子好有戲。'] },
            { t: '練習布光', m: 30, skill: { photo: 2 }, fx: { energy: -3 }, msg: ['主光、補光、輪廓光，三燈到位。'] }
          ] },
        { id: 'backdrop', n: '無縫背景紙', k: 'stage', x: 190, w: 180, code: 'PH-003', c: '#F3F3F3', desc: '白、灰、霓虹粉三色可以換。',
          acts: [
            { t: '進棚拍照', m: 20, go: 'photo', msg: ['走進攝影棚。'] },
            { t: '拍證件照', m: 15, cost: 200, fx: { mood: 3 }, skill: { style: 1 }, msg: ['這次的證件照好像不錯，不會想藏起來了。'] }
          ] },
        { id: 'camera', n: '棚拍相機', k: 'camera', x: 400, code: 'PH-004', c: '#1E1E22', desc: '接著電腦，拍完馬上看得到。',
          acts: [
            { t: '幫模特兒拍照', m: 30, skill: { photo: 2 }, game: { id: 'timing', label: '抓瞬間', verb: '快門', rounds: 4, zone: 0.13, speed: 1.2 }, msg: ['你抓到模特兒轉身的那一刻。'] },
            { t: '當攝影助理', m: 60, earn: 600, daily: 1, skill: { photo: 2, work: 1 }, fx: { energy: -10 }, msg: ['扛了一下午燈架，攝影師把助理費給你。'] }
          ] },
        { id: 'pc', n: '修圖電腦', k: 'desk', x: 450, code: 'PH-005', c: '#2D3038', c2: '#7CC6FF', desc: '大螢幕，色彩校正過。',
          acts: [
            { t: '修圖', m: 30, skill: { photo: 1, art: 1 }, game: { id: 'puzzle', title: '拼回原圖' }, msg: ['只調了光影，膚質還是自己的。'] },
            { t: '挑選照片', m: 15, skill: { photo: 1 }, fx: { mood: 3 }, msg: ['兩百張裡選出三張最好的。'] }
          ] },
        { id: 'rack', n: '服裝道具架', k: 'rack', x: 550, code: 'PH-006', c: '#8C8CA0', desc: '帽子、圍巾、復古外套。',
          acts: [
            { t: '借道具換造型', m: 10, go: 'wear', msg: ['打開衣櫃。'] },
            { t: '整理道具', m: 15, skill: { work: 1 }, msg: ['把帽子按大小疊好。'] }
          ] }
      ]
    },
    {
      id: 'live', n: '直播基地', en: 'LIVE BASE', sub: '雜談、歌唱、遊戲與 VTuber 直播',
      desc: '一間間小隔間掛著隔音棉，門口的燈號顯示誰正在直播。',
      open: [0, 24], w: 700, sign: 'LIVE NOW',
      theme: { wall: '#1B1230', wall2: '#2A1C48', floor: 'carpet', fc: '#3A2A5E', trim: '#FF6EC7', light: 'neon', deco: 'panel' },
      npc: [{ n: '泡泡・直播導師', x: 330, hours: [12, 26], lines: ['開台前先想好今天要聊什麼。', '跟觀眾說謝謝，要真心。', '累了就下播，健康比數字重要。'] }],
      objs: [
        { id: 'ringlight', n: '環形補光燈', k: 'lightrig', x: 20, w: 36, code: 'LV-001', c: '#F8F0FF', desc: '照起來氣色好。',
          states: ['關閉', '開啟'],
          acts: [
            { t: '開關補光燈', m: 1, set: 'toggle', msg: ['臉被照得亮亮的。', '燈關了。'] },
            { t: '調整角度', m: 5, need: { state: 1 }, skill: { photo: 1 }, msg: ['眼睛裡出現了圓形的光點。'] }
          ] },
        { id: 'desk', n: '直播工作站', k: 'desk', x: 80, w: 120, code: 'LV-002', c: '#2A1F44', c2: '#FF6EC7', desc: '雙螢幕、電容麥、聊天室在右邊捲動。',
          acts: [
            { t: '雜談直播', m: 60, earn: 400, daily: 1, skill: { act: 1, biz: 1 }, fx: { energy: -8, mood: 6 }, msg: ['聊今天在星港看到的事，聊天室好熱鬧。', '有觀眾說聽你講話很療癒。'] },
            { t: '歌唱直播', m: 60, need: { skill: { music: 3 } }, earn: 600, daily: 1, skill: { music: 2 }, fx: { energy: -10 }, game: { id: 'rhythm', title: '歌回', bpm: 104, len: 30, lanes: 3 }, msg: ['唱完最後一首，滿屏的「安可」。'] },
            { t: '遊戲實況', m: 60, earn: 350, daily: 1, skill: { code: 1 }, fx: { energy: -6, mood: 8 }, game: { id: 'memory', pairs: 6 }, msg: ['你在關鍵時刻記住了每一張牌，聊天室刷滿驚嘆號。'] }
          ] },
        { id: 'vtuber', n: '動態捕捉隔間', k: 'booth', x: 230, code: 'LV-003', c: '#3E2C6E', c2: '#7CFFF1', desc: '戴上感應器，螢幕上的虛擬形象就會跟著動。',
          acts: [
            { t: '設計虛擬形象', m: 60, skill: { art: 2, code: 1 }, game: { id: 'craft', name: '原創虛擬形象', order: false, steps: [['種族', ['人類', '機器人', '狐狸', '鯨魚精靈']], ['髮色', ['星空藍', '櫻花粉', '薄荷綠', '月光銀']], ['配件', ['耳機', '星星髮夾', '小翅膀', '眼鏡']]] }, flag: { hb_vtuber: 1 }, msg: ['你的虛擬形象眨了眨眼，好可愛。'] },
            { t: 'VTuber 直播', m: 60, need: { flag: 'hb_vtuber' }, earn: 500, daily: 1, skill: { act: 2 }, fx: { energy: -8, mood: 8 }, msg: ['虛擬形象跟著你一起笑，觀眾說好有活力。'] }
          ] },
        { id: 'sofa', n: '休息區懶骨頭', k: 'sofa', x: 330, w: 80, code: 'LV-004', c: '#FF6EC7', desc: '下播後癱在這裡最舒服。',
          acts: [
            { t: '癱著休息', m: 30, fx: { energy: 14 }, ex: 'sleepy', msg: ['整個人陷進去了。'] },
            { t: '看其他主播直播', m: 30, skill: { act: 1 }, fx: { mood: 5 }, msg: ['學到一招：開場先問大家吃飯了沒。'] }
          ] },
        { id: 'server', n: '串流伺服器', k: 'server', x: 440, code: 'LV-005', c: '#22223A', c2: '#7CFFB2', desc: '綠燈閃爍代表一切正常。',
          states: ['正常', '延遲'],
          acts: [
            { t: '檢查串流狀態', m: 10, skill: { code: 1 }, set: 0, msg: ['延遲降到 0.8 秒，穩定。'] },
            { t: '測試畫質', m: 15, skill: { code: 1 }, game: { id: 'timing', label: '頻寬', verb: '鎖定', rounds: 3, zone: 0.2, speed: 0.9 }, msg: ['1080p 順暢不卡。'] }
          ] },
        { id: 'vend', n: '宵夜販賣機', k: 'vending', x: 510, code: 'LV-006', c: '#FF6EC7', desc: '凌晨直播的救星。',
          acts: [
            { t: '買汽水', m: 2, cost: 45, give: { 'hb.cola': 1 }, msg: ['咚的一聲掉下來。'] },
            { t: '買零食', m: 2, cost: 60, give: { snack: 1 }, msg: ['海苔洋芋片。'] }
          ] },
        { id: 'board', n: '直播排行榜', k: 'screen', x: 540, y: 36, w: 140, txt: 'TOP LIVE', code: 'LV-007', desc: '本週人氣主播排行。',
          acts: [
            { t: '看排行', m: 5, skill: { biz: 1 }, msg: ['第一名的主播是一個會做菜的機器人形象。'] },
            { t: '研究熱門企劃', m: 20, skill: { biz: 1, act: 1 }, fx: { mood: 3 }, msg: ['「一百首歌接龍」好像很有趣。'] }
          ] },
        { id: 'plant', n: '綠色小盆栽', k: 'plant', x: 620, code: 'LV-008', c: '#4FAF6A', desc: '鏡頭邊的小綠意。',
          acts: [
            { t: '澆水', m: 2, skill: { garden: 1 }, daily: 1, msg: ['葉子挺起來了。'] },
            { t: '擺進畫面', m: 3, skill: { art: 1 }, fx: { mood: 2 }, msg: ['畫面角落多了一點綠，舒服多了。'] }
          ] }
      ]
    },
    {
      id: 'arcade', n: '星港遊戲城', en: 'STARPORT ARCADE', sub: '音遊機、娃娃機、記憶翻牌與復古街機',
      desc: '電子音效此起彼落，地毯上印著像素星星。換幣機在門口閃著光。',
      open: [11, 26], w: 820, sign: 'GAME ON',
      theme: { wall: '#120A26', wall2: '#22104A', floor: 'carpet', fc: '#2A1458', trim: '#39FF88', light: 'neon', deco: 'glass' },
      npc: [{ n: '阿凱・遊戲城店長', x: 360, hours: [11, 26], lines: ['代幣不夠來找我換！', '娃娃機的爪子我昨天才調過，很公平。', '獎品都是遊戲城自己的周邊，拿去玩吧。'] }],
      objs: [
        { id: 'changer', n: '代幣兌換機', k: 'atm', x: 20, code: 'AC-001', c: '#39FF88', c2: '#22104A', desc: '一枚代幣 N¥50，一次換五枚。',
          acts: [
            { t: '換五枚代幣', m: 2, cost: 250, give: { 'hb.token': 5 }, msg: ['代幣嘩啦嘩啦掉出來。'] },
            { t: '換一枚代幣', m: 1, cost: 50, give: { 'hb.token': 1 }, msg: ['叮。'] }
          ] },
        { id: 'rhythm', n: '星律節奏機', k: 'arcade', x: 80, w: 60, code: 'AC-002', c: '#FF3D9A', c2: '#39FF88', desc: '四顆大按鈕，跟著光點拍。',
          acts: [
            { t: '玩一局（普通）', m: 10, need: { item: { 'hb.token': 1 } }, take: { 'hb.token': 1 }, fx: { mood: 10 }, skill: { music: 1 }, game: { id: 'rhythm', title: '〈像素心跳〉', bpm: 110, len: 25, lanes: 4 }, ex: 'happy', msg: ['全連擊！旁邊的小朋友拍手了。'] },
            { t: '挑戰困難', m: 10, need: { item: { 'hb.token': 2 }, skill: { music: 3 } }, take: { 'hb.token': 2 }, fx: { mood: 14, energy: -4 }, skill: { music: 1, dance: 1 }, game: { id: 'rhythm', title: '〈星港暴風〉', bpm: 148, len: 30, lanes: 4 }, msg: ['手速飛起來了！', '最後一段幾乎是用直覺打完的。'] }
          ] },
        { id: 'claw', n: '星星娃娃機', k: 'claw', x: 170, code: 'AC-003', c: '#FFB3D9', c2: '#8FE3FF', desc: '裡面是遊戲城原創的海港動物玩偶。',
          acts: [
            { t: '夾娃娃', m: 10, need: { item: { 'hb.token': 1 } }, take: { 'hb.token': 1 }, give: { 'hb.plush': 1 }, fx: { mood: 8 }, game: { id: 'claw', prizes: ['海獺', '燈塔水母', '星星鯨魚', '霓虹企鵝', '章魚郵差'], tries: 3 }, msg: ['夾到了！抱著它走一圈。', '爪子剛好勾到標籤，掉下來了！'] },
            { t: '研究擺位', m: 5, skill: { read: 1 }, msg: ['右邊那隻頭朝下，好像比較好夾。'] }
          ] },
        { id: 'memory', n: '記憶翻牌桌', k: 'table', x: 250, w: 90, code: 'AC-004', c: '#2D1F66', c2: '#FFE066', desc: '翻開兩張相同的就算配對。',
          acts: [
            { t: '翻牌挑戰', m: 10, need: { item: { 'hb.token': 1 } }, take: { 'hb.token': 1 }, fx: { mood: 8 }, skill: { read: 1 }, game: { id: 'memory', pairs: 6 }, msg: ['只翻了十四次就全部配對了。'] },
            { t: '進階翻牌', m: 15, need: { item: { 'hb.token': 1 } }, take: { 'hb.token': 1 }, fx: { mood: 10 }, skill: { read: 1 }, game: { id: 'memory', pairs: 8 }, msg: ['八組全中，螢幕跳出煙火。'] }
          ] },
        { id: 'retro', n: '復古街機', k: 'arcade', x: 370, code: 'AC-005', c: '#3A5BD9', c2: '#FFE066', desc: '像素太空船射擊遊戲，排行榜還是十年前的紀錄。',
          acts: [
            { t: '打一場', m: 10, need: { item: { 'hb.token': 1 } }, take: { 'hb.token': 1 }, fx: { mood: 8 }, game: { id: 'timing', label: '瞄準外星船', verb: '發射', rounds: 5, zone: 0.12, speed: 1.4 }, msg: ['打到第三關！', '你在排行榜留下三個字母。'] },
            { t: '看高手玩', m: 15, fx: { mood: 4 }, skill: { code: 1 }, msg: ['高手完全不看手，只看螢幕。'] }
          ] },
        { id: 'photobooth', n: '拍貼機', k: 'booth', x: 430, code: 'AC-006', c: '#FF9EDB', desc: '可以加星星和貓耳特效。',
          acts: [
            { t: '拍貼', m: 10, need: { item: { 'hb.token': 2 } }, take: { 'hb.token': 2 }, give: { 'hb.photocard': 1 }, fx: { mood: 10 }, skill: { photo: 1 }, ex: 'laugh', msg: ['拍了四格，每格表情都不一樣。'] },
            { t: '在貼紙上塗鴉', m: 5, skill: { art: 1 }, fx: { mood: 3 }, msg: ['畫了一個閃電，寫上今天的日期。'] }
          ] },
        { id: 'prize', n: '獎品兌換櫃', k: 'case', x: 520, code: 'AC-007', c: '#2A1458', c2: '#39FF88', desc: '用玩偶或小卡可以換遊戲城限定周邊。',
          acts: [
            { t: '用玩偶換代幣', m: 5, need: { item: { 'hb.plush': 1 } }, take: { 'hb.plush': 1 }, give: { 'hb.token': 3 }, msg: ['店長把玩偶放回機台，給你三枚代幣。'] },
            { t: '看限定周邊', m: 5, fx: { mood: 3 }, msg: ['發光的星星鑰匙圈好想要。'] }
          ] },
        { id: 'bench', n: '休息長椅', k: 'bench', x: 620, code: 'AC-008', c: '#6040A0', desc: '玩累了坐一下。',
          acts: [
            { t: '坐下休息', m: 15, fx: { energy: 8 }, msg: ['耳邊還是叮叮咚咚的聲音。'] },
            { t: '喝汽水', m: 5, need: { item: { 'hb.cola': 1 } }, take: { 'hb.cola': 1 }, fx: { mood: 6, energy: 4 }, ex: 'x22a', msg: ['氣泡衝上鼻子。'] }
          ] },
        { id: 'neon', n: '遊戲城霓虹招牌', k: 'neon', x: 600, y: 20, txt: 'HI-SCORE', code: 'AC-009', c: '#39FF88', desc: '整點會閃爍一次。',
          states: ['常亮', '閃爍'],
          acts: [
            { t: '切換閃爍模式', m: 1, set: 'toggle', msg: ['HI-SCORE 一閃一閃。', '回到常亮。'] },
            { t: '在招牌下自拍', m: 3, skill: { photo: 1 }, fx: { mood: 3 }, msg: ['綠色霓虹把臉照得好酷。'] }
          ] }
      ]
    },
    {
      id: 'doujin', n: '同人文化街', en: 'DOUJIN STREET', sub: '同人誌、周邊製作、痛包與擺攤',
      desc: '一整排小攤位掛滿手繪布條，空氣裡都是印刷油墨和熱情的味道。',
      open: [11, 22], w: 860, sign: 'CREATORS',
      theme: { wall: '#FFF3E0', wall2: '#FFD9B3', floor: 'tile', fc: '#E8D6C0', trim: '#FF7A59', light: 'warm', deco: 'brick' },
      npc: [
        { n: '米粒・徽章攤主', x: 120, hours: [11, 22], lines: ['自己畫的角色做成徽章，會很想一直看。', '第一次擺攤？我借你一塊桌布。', '交換名片也是同人活動的一部分喔。'] },
        { n: '霜霜・印刷店姊姊', x: 460, hours: [12, 21], lines: ['貼紙要留出血，不然會切到圖。', '壓克力立牌今天就能做好。', '你的稿子配色好舒服。'] }
      ],
      objs: [
        { id: 'zines', n: '同人誌平台', k: 'table', x: 20, w: 120, code: 'DJ-001', c: '#FFE0B2', c2: '#FF7A59', desc: '原創漫畫、插畫集和小說本。',
          acts: [
            { t: '買一本同人誌', m: 10, cost: 180, give: { 'hb.zine': 1 }, fx: { mood: 6 }, msg: ['是一本關於燈塔守護者的原創漫畫。', '作者在扉頁幫你簽了名。'] },
            { t: '讀同人誌', m: 30, need: { item: { 'hb.zine': 1 } }, skill: { read: 1, art: 1 }, fx: { mood: 8 }, flag: { hb_inspired: 1 }, msg: ['最後一頁讓你也好想畫畫。'] }
          ] },
        { id: 'badge', n: '徽章製作機', k: 'register', x: 160, code: 'DJ-002', c: '#C0C0D0', c2: '#FF7A59', desc: '把圖放進去，壓一下就變成徽章。',
          acts: [
            { t: '設計原創角色', m: 40, need: { flag: 'hb_inspired' }, skill: { art: 2 }, game: { id: 'craft', name: '原創角色', order: false, steps: [['職業', ['郵差', '燈塔守', '咖啡師', '星象學家']], ['動物耳朵', ['貓耳', '兔耳', '沒有', '鹿角']], ['配色', ['薄荷', '蜜桃', '夜藍']]] }, flag: { hb_oc: 1 }, msg: ['你的原創角色有了名字：小澪。'] },
            { t: '壓製徽章', m: 15, need: { flag: 'hb_oc' }, cost: 60, give: { 'hb.badge': 3 }, skill: { craft: 1 }, game: { id: 'timing', label: '對準壓模', verb: '壓下', rounds: 3, zone: 0.18, speed: 1 }, msg: ['喀嚓！三顆徽章閃閃發亮。'] }
          ] },
        { id: 'acrylic', n: '壓克力雷切機', k: 'case', x: 260, code: 'DJ-003', c: '#DDEEFF', desc: '透明機殼裡，雷射正沿著輪廓切割。',
          acts: [
            { t: '訂做壓克力立牌', m: 30, need: { flag: 'hb_oc' }, cost: 220, give: { 'hb.acrylic': 1 }, skill: { craft: 1 }, msg: ['小澪站在透明底座上，好有存在感。'] },
            { t: '看雷切過程', m: 10, fx: { mood: 4 }, skill: { craft: 1 }, msg: ['雷射走過的地方冒出一縷白煙。'] }
          ] },
        { id: 'sticker', n: '貼紙印刷機', k: 'desk', x: 350, w: 90, code: 'DJ-004', c: '#FFFFFF', c2: '#7AC8FF', desc: '可以印、可以模切。',
          acts: [
            { t: '印貼紙', m: 20, cost: 80, give: { 'hb.sticker': 5 }, skill: { art: 1, craft: 1 }, msg: ['印出一整張閃亮貼紙。'] },
            { t: '整理印刷訂單', m: 40, earn: 380, daily: 1, skill: { work: 1, craft: 1 }, game: { id: 'sort', bins: ['貼紙', '徽章', '立牌'], n: 8, items: [['亮面貼紙', 0], ['霧面貼紙', 0], ['模切貼紙', 0], ['58mm 徽章', 1], ['馬口鐵徽章', 1], ['壓克力立牌', 2], ['雙層立牌', 2], ['小型立牌', 2], ['透明貼紙', 0], ['亮片徽章', 1]] }, msg: ['訂單全部分好，霜霜姊塞了工資給你。'] }
          ] },
        { id: 'itabag', n: '痛包展示板', k: 'board', x: 460, code: 'DJ-005', c: '#FFB3C7', desc: '大家把滿滿徽章別在包上展示。',
          acts: [
            { t: '排列痛包', m: 20, need: { item: { 'hb.badge': 3 } }, skill: { style: 1, art: 1 }, fx: { mood: 10 }, game: { id: 'puzzle', title: '徽章排列' }, msg: ['徽章排成一顆愛心形狀，大家都來拍。'] },
            { t: '欣賞別人的痛包', m: 10, fx: { mood: 5 }, skill: { style: 1 }, msg: ['有人別了六十顆一樣的徽章，好壯觀。'] }
          ] },
        { id: 'booth', n: '自由擺攤位', k: 'counter', x: 540, w: 130, code: 'DJ-006', c: '#FF7A59', c2: '#FFF3E0', desc: '鋪上桌布就能擺攤，一天一次。',
          acts: [
            { t: '擺攤賣徽章', m: 90, need: { item: { 'hb.badge': 2 } }, take: { 'hb.badge': 2 }, earn: 500, daily: 1, skill: { biz: 2 }, fx: { energy: -8, mood: 10 },
              game: { id: 'cashier', customers: 3, goods: [['小澪徽章', 120], ['貼紙包', 80], ['立牌', 350], ['明信片', 50], ['手繪書籤', 40]] }, msg: ['有個小朋友說最喜歡小澪，你差點哭出來。', '收攤時錢盒滿滿的，還換了好多名片。'] },
            { t: '交換名片', m: 20, need: { item: { 'hb.sticker': 1 } }, take: { 'hb.sticker': 1 }, fx: { mood: 8 }, skill: { biz: 1 }, msg: ['用貼紙換到隔壁攤的手繪名片。'] }
          ] },
        { id: 'cosplay', n: 'Cosplay 換裝間', k: 'booth', x: 700, code: 'DJ-007', c: '#B48CFF', desc: '布簾後面有鏡子和衣架。',
          acts: [
            { t: '換上原創角色裝', m: 20, go: 'wear', msg: ['打開衣櫃。'] },
            { t: '幫人整理假髮', m: 20, skill: { style: 1, craft: 1 }, fx: { mood: 4 }, msg: ['把翹起來的髮尾用髮蠟壓好。'] }
          ] },
        { id: 'banner', n: '手繪布條', k: 'poster', x: 380, y: 40, w: 60, h: 80, code: 'DJ-008', c: '#FFCC80', desc: '寫著「歡迎來到創作者的街」。',
          acts: [
            { t: '加上自己的簽名', m: 5, need: { flag: 'hb_oc' }, skill: { art: 1 }, fx: { mood: 5 }, flag: { hb_signed: 1 }, msg: ['你在角落畫了一個小小的小澪。'] },
            { t: '拍布條', m: 3, skill: { photo: 1 }, msg: ['好有熱情的字。'] }
          ] }
      ]
    },
    {
      id: 'cafe', n: '主題咖啡館', en: 'THEME CAFE', sub: '主題甜點與飲品',
      desc: '本月主題是「星港夜空」，天花板吊著會慢慢轉的星星燈。',
      open: [9, 22], w: 640, sign: 'STAR CAFE',
      theme: { wall: '#2B3A5C', wall2: '#1E2A44', floor: 'wood', fc: '#8A6A4A', trim: '#FFD86B', light: 'warm', deco: 'wood' },
      npc: [{ n: '小鹿・咖啡師', x: 120, hours: [9, 22], lines: ['今天的拉花是小兔子喔。', '招待券可以換季節飲品。', '想學拉花？下午比較有空。'] }],
      objs: [
        { id: 'menu', n: '季節菜單板', k: 'menu', x: 20, y: 40, txt: 'STAR MENU', code: 'CF-001', desc: '星光拿鐵、夜空蛋糕、季節飲品。',
          acts: [
            { t: '看菜單', m: 2, fx: { mood: 2 }, msg: ['夜空蛋糕上面有可以吃的金箔星星。'] },
            { t: '用招待券換飲品', m: 20, need: { item: { ticket: 1 } }, take: { ticket: 1 }, fx: { mood: 10, hunger: 8 }, ex: 'x22a', msg: ['季節飲品是桂花烏龍拿鐵。'] }
          ] },
        { id: 'counter', n: '點餐吧檯', k: 'counter', x: 20, code: 'CF-002', c: '#5A3E2B', c2: '#FFD86B', desc: '玻璃櫃裡排著今天的甜點。',
          acts: [
            { t: '點星光拿鐵', m: 10, cost: 180, give: { 'hb.latte': 1 }, msg: ['拉花是一隻小兔子。'] },
            { t: '點夜空蛋糕', m: 10, cost: 320, give: { 'hb.cake': 1 }, msg: ['深藍色的蛋糕上撒滿金色糖珠。'] },
            { t: '內用小坐', m: 40, cost: 180, fx: { mood: 12, hunger: 6, energy: 6 }, ex: 'x22a', msg: ['靠窗的位子，咖啡香把你包圍。'] }
          ] },
        { id: 'espresso', n: '義式咖啡機', k: 'oven', x: 130, w: 60, code: 'CF-003', c: '#C0C0C8', c2: '#5A3E2B', desc: '蒸氣管嘶嘶作響，越用越需要清潔。',
          dirt: true,
          acts: [
            { t: '學拉花', m: 30, cost: 100, give: { 'hb.latte': 1 }, skill: { cook: 1, art: 1 }, game: { id: 'craft', name: '拉花拿鐵', order: true, steps: [['萃取', ['單份', '雙份', '三份']], ['奶泡', ['綿密', '粗泡', '不要奶泡']], ['圖案', ['愛心', '小兔子', '葉子']]] }, msg: ['你的第一隻小兔子……耳朵有點歪，但很可愛。'] },
            { t: '幫忙打烊清潔', m: 20, clean: true, earn: 150, daily: 1, need: { hour: [19, 22] }, skill: { work: 1 }, msg: ['把沖煮頭刷乾淨，小鹿請你一杯熱可可的錢。'] }
          ] },
        { id: 'table', n: '窗邊小圓桌', k: 'table', x: 220, code: 'CF-004', c: '#8A6A4A', desc: '可以看到港口的燈。',
          acts: [
            { t: '吃夜空蛋糕', m: 20, need: { item: { 'hb.cake': 1 } }, take: { 'hb.cake': 1 }, fx: { hunger: 16, mood: 14 }, ex: 'x22a', msg: ['一口下去是藍莓和香草。'] },
            { t: '寫明信片', m: 20, skill: { read: 1 }, fx: { mood: 6 }, msg: ['寫給未來的自己：「你有好好吃飯嗎？」'] }
          ] },
        { id: 'sofa', n: '星空沙發座', k: 'sofa', x: 320, code: 'CF-005', c: '#3A4C7A', desc: '可以坐很久的軟沙發。',
          acts: [
            { t: '跟朋友聊天', m: 60, fx: { mood: 14, energy: 2 }, ex: 'laugh', msg: ['聊到忘了時間，咖啡都冷了。'] },
            { t: '看書', m: 45, skill: { read: 2 }, fx: { mood: 4 }, msg: ['讀完一本短篇小說。'] }
          ] },
        { id: 'stars', n: '旋轉星星燈', k: 'lamp', x: 440, h: 120, code: 'CF-006', c: '#FFD86B', desc: '會慢慢轉，在牆上投出星座。',
          states: ['關燈', '星空模式'],
          acts: [
            { t: '開星空模式', m: 1, set: 'toggle', msg: ['牆上浮出獵戶座。', '燈關了。'] },
            { t: '找星座', m: 10, need: { state: 1 }, skill: { read: 1 }, fx: { mood: 5 }, msg: ['你找到了天蠍座的心臟。'] }
          ] },
        { id: 'shelf', n: '主題周邊架', k: 'shelf', x: 480, code: 'CF-007', c: '#5A3E2B', desc: '咖啡館限定的杯墊和明信片。',
          acts: [
            { t: '買限定杯墊', m: 5, cost: 80, give: { 'hb.sticker': 1 }, msg: ['杯墊背面是貼紙，可以撕下來。'] },
            { t: '整理周邊', m: 15, skill: { work: 1 }, msg: ['把明信片按星座排好。'] }
          ] },
        { id: 'plant', n: '咖啡樹盆栽', k: 'plant', x: 580, code: 'CF-008', c: '#3E7A4A', desc: '結了幾顆紅色的咖啡果。',
          acts: [
            { t: '澆水', m: 2, skill: { garden: 1 }, daily: 1, msg: ['咖啡樹喜歡濕潤的土。'] },
            { t: '觀察咖啡果', m: 5, skill: { garden: 1, read: 1 }, msg: ['原來咖啡豆是果實裡的種子。'] }
          ] }
      ]
    },
    {
      id: 'theatre', n: '星光藝術劇院', en: 'STARLIGHT THEATRE', sub: '戲劇、音樂劇、導演與劇本',
      desc: '紅絲絨大幕垂著，舞台上的燈一盞盞亮起。後台傳來排練的聲音。',
      open: [13, 23], w: 820, sign: 'THEATRE',
      theme: { wall: '#3A0E18', wall2: '#5A1626', floor: 'wood', fc: '#6B3A22', trim: '#E6B84F', light: 'warm', deco: 'panel' },
      npc: [
        { n: '溫舞台監督', x: 300, hours: [13, 23], lines: ['走位記號是黃色膠帶，別踩錯。', '演員要相信自己說的每一句話。', '今晚的音樂劇還有幾張票。'] },
        { n: '小葵・編劇學徒', x: 620, hours: [14, 22], lines: ['我在寫一個關於港口郵差的故事。', '你也可以投稿短劇本喔！', '角色要有想要的東西，戲才會動。'] }
      ],
      objs: [
        { id: 'box', n: '劇院售票亭', k: 'booth', x: 20, code: 'TH-001', c: '#5A1626', c2: '#E6B84F', desc: '玻璃窗後面是今晚的座位表。',
          acts: [
            { t: '買音樂劇票', m: 5, cost: 550, give: { 'hb.theatre_ticket': 1 }, msg: ['今晚是原創音樂劇《雨港燈火》。'] },
            { t: '買學生優惠票', m: 5, cost: 280, need: { hour: [13, 17] }, give: { 'hb.theatre_ticket': 1 }, msg: ['午場票打了五折。'] }
          ] },
        { id: 'seat', n: '觀眾席', k: 'bench', x: 100, w: 140, code: 'TH-002', c: '#8C1C2E', desc: '絲絨座椅一排排往後升高。',
          acts: [
            { t: '看音樂劇', m: 150, need: { item: { 'hb.theatre_ticket': 1 } }, take: { 'hb.theatre_ticket': 1 }, fx: { mood: 30, energy: -6 }, skill: { act: 1, music: 1 }, ex: 'smile', msg: ['謝幕時全場站起來鼓掌。', '那首合唱曲你一路哼回家。'] },
            { t: '看彩排', m: 40, fx: { mood: 6 }, skill: { act: 1 }, msg: ['導演喊停了好幾次，同一句台詞每次都不一樣。'] }
          ] },
        { id: 'stage', n: '主舞台', k: 'stage', x: 260, w: 220, code: 'TH-003', c: '#6B3A22', c2: '#E6B84F', desc: '木頭地板上貼滿走位膠帶。',
          acts: [
            { t: '排練短劇', m: 60, need: { item: { 'hb.script': 1 } }, skill: { act: 3 }, fx: { energy: -10 }, game: { id: 'timing', label: '台詞節奏', verb: '開口', rounds: 4, zone: 0.14, speed: 1.1 }, flag: { hb_rehearsed: 1 }, msg: ['你終於在停頓的地方忍住不說話了，那一秒好有力量。'] },
            { t: '登台演出', m: 120, need: { flag: 'hb_rehearsed', st: { energy: 30 } }, earn: 1200, daily: 1, skill: { act: 3 }, fx: { energy: -20, mood: 20 }, ex: 'happy', msg: ['謝幕時燈光打在你臉上，台下一片掌聲。', '後台的大家抱在一起，好像一家人。'] },
            { t: '發聲暖身', m: 15, skill: { act: 1, music: 1 }, fx: { energy: -2 }, msg: ['「紅鯉魚與綠鯉魚與驢」，唸了十遍。'] }
          ] },
        { id: 'curtain', n: '紅絲絨大幕', k: 'window', x: 280, y: 20, w: 180, h: 100, code: 'TH-004', c: '#8C1C2E', c2: '#E6B84F', desc: '開幕閉幕都靠它。',
          states: ['閉幕', '開幕'],
          acts: [
            { t: '拉動大幕', m: 2, set: 'toggle', msg: ['大幕緩緩升起，舞台亮了。', '大幕落下。'] },
            { t: '在幕後深呼吸', m: 5, need: { state: 0 }, fx: { mood: 5, energy: 2 }, msg: ['幕布後面暗暗的，聽得到觀眾的竊竊私語。'] }
          ] },
        { id: 'piano', n: '樂池三角鋼琴', k: 'piano', x: 500, code: 'TH-005', c: '#111111', desc: '音樂劇的伴奏都從這裡來。',
          acts: [
            { t: '練習劇中曲', m: 30, skill: { music: 2 }, game: { id: 'rhythm', title: '〈雨港燈火〉', bpm: 92, len: 25, lanes: 3 }, msg: ['你彈完前奏，舞監從後台探頭說好聽。'] },
            { t: '聽伴奏排練', m: 20, fx: { mood: 6 }, skill: { music: 1 }, msg: ['鋼琴和小提琴在對話一樣。'] }
          ] },
        { id: 'desk', n: '編劇室書桌', k: 'desk', x: 610, code: 'TH-006', c: '#4A2A1A', c2: '#FFE7A0', desc: '堆滿劇本草稿和紅筆。',
          acts: [
            { t: '拿一份短劇本', m: 5, give: { 'hb.script': 1 }, daily: 1, msg: ['劇本叫《最後一封信》，只有兩個角色。'] },
            { t: '寫短劇本', m: 90, skill: { read: 2, act: 1 }, fx: { energy: -8 }, give: { 'hb.script': 1 }, daily: 1, game: { id: 'craft', name: '短劇本', order: false, steps: [['場景', ['渡輪甲板', '深夜便利商店', '舊燈塔', '屋頂']], ['角色想要', ['找回一封信', '道歉', '說再見', '完成約定']], ['阻礙', ['暴風雨', '時間只剩一分鐘', '說錯了話']], ['結局', ['和好', '開放式', '溫柔的告別']]] }, msg: ['小葵讀完說：「最後一句讓我起雞皮疙瘩。」'] }
          ] },
        { id: 'bookcase', n: '劇本資料庫', k: 'bookcase', x: 720, code: 'TH-007', c: '#5A3420', desc: '收藏劇院歷年演出的劇本。',
          acts: [
            { t: '讀經典劇本', m: 45, skill: { read: 2, act: 1 }, fx: { mood: 3 }, msg: ['原來好的台詞都很短。'] },
            { t: '劇場知識問答', m: 20, skill: { act: 1, read: 1 },
              game: { id: 'quiz', pick: 4, qs: [
                ['舞台上靠近觀眾的區域叫？', ['上舞台', '下舞台', '側舞台'], 1],
                ['演出結束演員出來鞠躬稱為？', ['謝幕', '開場', '換景'], 0],
                ['負責排練進度與演出時叫燈叫景的人是？', ['舞台監督', '燈光設計', '服裝管理'], 0],
                ['只有一位演員說話的獨白稱為？', ['對白', '旁白', '獨白'], 2],
                ['音樂劇和話劇最大的差別通常是？', ['有沒有觀眾', '用歌唱推進劇情', '有沒有布景'], 1],
                ['演員在台上一動不動維持姿勢叫？', ['定格', '暖身', '走位'], 0]
              ] }, msg: ['舞監說你可以來當實習生了。'] }
          ] }
      ]
    },
    {
      id: 'mochi', n: '糯糯研究所', en: 'MOCHI LAB', sub: '史萊姆、捏捏、ASMR 的療癒小研究所',
      desc: '粉彩色的小店裡擺滿軟綿綿的東西，戴著耳機的人都在閉眼微笑。',
      open: [11, 21], w: 600, sign: 'SQUISH',
      theme: { wall: '#FDE8F0', wall2: '#E8F7F0', floor: 'tile', fc: '#F4DDE6', trim: '#8ED6C4', light: 'warm', deco: 'stripe' },
      npc: [{ n: '軟軟・研究員', x: 180, hours: [11, 21], lines: ['史萊姆要慢慢拉，才會有漂亮的絲。', '捏捏是給心情放假用的。', 'ASMR 麥克風在最裡面，戴上耳機試試。'] }],
      objs: [
        { id: 'slime', n: '史萊姆調配台', k: 'table', x: 20, w: 120, code: 'MC-001', c: '#C8F0E0', c2: '#FFB3D1', desc: '色粉、亮片、小珠珠排成一排。',
          acts: [
            { t: '調一罐史萊姆', m: 30, cost: 150, give: { 'hb.slime': 1 }, skill: { craft: 2 }, game: { id: 'craft', name: '星砂史萊姆', order: true, steps: [['基底', ['透明膠', '奶油膠', '雲朵膠']], ['顏色', ['薄荷', '櫻花', '夜空', '檸檬']], ['加料', ['星星亮片', '小珠珠', '泡沫粒', '不加']]] }, msg: ['戳下去會發出啵啵聲。'] },
            { t: '玩樣品史萊姆', m: 10, fx: { mood: 8 }, msg: ['拉得好長，像麻糬。'] }
          ] },
        { id: 'squish', n: '捏捏展示櫃', k: 'case', x: 160, code: 'MC-002', c: '#FFF0F6', desc: '麻糬兔、吐司、雲朵造型的慢回彈玩具。',
          acts: [
            { t: '買麻糬捏捏', m: 5, cost: 120, give: { 'hb.squishy': 1 }, msg: ['一隻慢慢回彈的麻糬兔。'] },
            { t: '捏一捏試玩', m: 5, fx: { mood: 6 }, msg: ['捏下去，它要五秒才慢慢鼓起來。'] }
          ] },
        { id: 'asmr', n: 'ASMR 雙耳麥克風', k: 'mic', x: 250, code: 'MC-003', c: '#E0C8F0', desc: '長得像一顆頭，有兩隻耳朵。',
          acts: [
            { t: '錄 ASMR', m: 30, skill: { music: 1, act: 1 }, fx: { mood: 6 }, game: { id: 'simon', pads: ['敲木頭', '撕紙', '倒水', '刷刷'], rounds: 4 }, msg: ['錄下了雨聲般的沙沙聲。'] },
            { t: '戴耳機聽', m: 20, fx: { mood: 10, energy: 6 }, ex: 'sleepy', msg: ['耳朵癢癢的，差點睡著。'] }
          ] },
        { id: 'sofa', n: '雲朵懶人沙發', k: 'sofa', x: 290, code: 'MC-004', c: '#FFFFFF', desc: '像坐在雲上。',
          acts: [
            { t: '抱著捏捏放空', m: 20, need: { item: { 'hb.squishy': 1 } }, fx: { mood: 12, energy: 6 }, msg: ['什麼都不想的二十分鐘。'] },
            { t: '小睡片刻', m: 30, fx: { energy: 14 }, ex: 'sleepy', msg: ['醒來時嘴角還在笑。'] }
          ] },
        { id: 'shelf', n: '療癒小物牆', k: 'shelf', x: 410, code: 'MC-005', c: '#8ED6C4', desc: '泡泡紙、按壓玩具、沙漏。',
          acts: [
            { t: '分類補貨', m: 30, earn: 200, daily: 1, skill: { work: 1 }, game: { id: 'sort', bins: ['捏捏', '史萊姆', '聲音玩具'], n: 8, items: [['麻糬兔', 0], ['吐司捏捏', 0], ['雲朵捏捏', 0], ['奶油膠', 1], ['透明膠', 1], ['亮片膠', 1], ['泡泡紙', 2], ['按壓啵啵', 2], ['雨聲棒', 2], ['湯圓捏捏', 0]] }, msg: ['架子整齊了，軟軟給了你打工費。'] },
            { t: '玩沙漏', m: 5, fx: { mood: 4 }, msg: ['看著沙慢慢流下來。'] }
          ] },
        { id: 'sink', n: '洗手台', k: 'sink', x: 500, code: 'MC-006', c: '#DDEFF4', desc: '玩完史萊姆要洗手。',
          acts: [
            { t: '洗手', m: 3, fx: { hygiene: 8 }, msg: ['手香香的。'] },
            { t: '洗工具', m: 10, skill: { work: 1 }, fx: { hygiene: -2 }, msg: ['把攪拌棒洗乾淨排好。'] }
          ] }
      ]
    },
    {
      id: 'boardgame', n: '桌遊俱樂部', en: 'BOARDGAME CLUB', sub: '上百款原創桌遊，一起動腦',
      desc: '木頭書架塞滿桌遊盒，幾桌人正為一張卡牌笑成一團。',
      open: [12, 24], w: 640, sign: 'PLAY ON',
      theme: { wall: '#3B2A20', wall2: '#5A4030', floor: 'wood', fc: '#9A7050', trim: '#F2C14E', light: 'warm', deco: 'wood' },
      npc: [{ n: '骰子哥・店長', x: 220, hours: [12, 24], lines: ['第一次來？我推薦你玩〈港口商隊〉。', '輸贏不重要，大家玩得開心最重要。', '規則我教，保證五分鐘上手。'] }],
      objs: [
        { id: 'shelf', n: '桌遊牆', k: 'bookcase', x: 20, w: 100, code: 'BG-001', c: '#6B4A30', desc: '原創桌遊從輕鬆到燒腦都有。',
          acts: [
            { t: '挑一款桌遊', m: 10, fx: { mood: 3 }, skill: { read: 1 }, msg: ['你拿了〈燈塔守夜人〉，盒子好重。'] },
            { t: '整理遊戲盒', m: 30, earn: 180, daily: 1, skill: { work: 1 }, msg: ['把零件數齊放回去，店長請你一杯飲料的錢。'] }
          ] },
        { id: 'table1', n: '策略桌', k: 'table', x: 140, w: 110, code: 'BG-002', c: '#8A6040', desc: '適合燒腦遊戲的大桌子。',
          acts: [
            { t: '玩策略桌遊', m: 60, cost: 120, skill: { biz: 1, read: 1 }, fx: { mood: 10 }, game: { id: 'puzzle', title: '港口商隊路線' }, msg: ['你用最後一張牌完成了航線，全桌驚呼。'] },
            { t: '教新手規則', m: 30, skill: { read: 1 }, fx: { mood: 6 }, msg: ['新朋友第一局就贏了，你也好開心。'] }
          ] },
        { id: 'table2', n: '派對桌', k: 'table', x: 280, w: 110, code: 'BG-003', c: '#B07850', desc: '玩反應和猜謎遊戲的桌子。',
          acts: [
            { t: '玩記憶派對遊戲', m: 40, cost: 80, fx: { mood: 14 }, game: { id: 'memory', pairs: 6 }, ex: 'laugh', msg: ['大家笑到拍桌子。'] },
            { t: '玩猜謎桌遊', m: 30, cost: 80, skill: { read: 1 }, fx: { mood: 10 },
              game: { id: 'quiz', pick: 4, qs: [
                ['一年有幾個季節？', ['三個', '四個', '五個'], 1],
                ['彩虹通常有幾種顏色？', ['五種', '六種', '七種'], 2],
                ['水在攝氏幾度結冰？', ['0 度', '10 度', '100 度'], 0],
                ['一般六面骰相對兩面點數加起來是？', ['6', '7', '8'], 1],
                ['太陽從哪個方向升起？', ['東邊', '西邊', '北邊'], 0],
                ['蜘蛛有幾隻腳？', ['六隻', '八隻', '十隻'], 1]
              ] }, msg: ['你連答對三題，隊友舉手擊掌。'] }
          ] },
        { id: 'counter', n: '飲料吧檯', k: 'counter', x: 420, code: 'BG-004', c: '#5A4030', c2: '#F2C14E', desc: '店長自己調的氣泡飲。',
          acts: [
            { t: '買氣泡飲', m: 5, cost: 60, give: { 'hb.cola': 1 }, msg: ['柚子氣泡飲，酸酸甜甜。'] },
            { t: '買限定木頭小人', m: 5, cost: 90, give: { 'hb.meeple': 1 }, fx: { mood: 5 }, msg: ['戴著船長帽的木頭小人。'] }
          ] },
        { id: 'board', n: '揪團公告板', k: 'board', x: 540, code: 'BG-005', c: '#F2C14E', desc: '貼著「週五晚上缺一人」之類的紙條。',
          acts: [
            { t: '報名揪團', m: 5, flag: { hb_bg_team: 1 }, fx: { mood: 4 }, msg: ['你在紙條上寫了名字。'] },
            { t: '參加揪團局', m: 90, need: { flag: 'hb_bg_team' }, fx: { mood: 20, energy: -6 }, skill: { biz: 1 }, give: { 'hb.meeple': 1 }, daily: 1, ex: 'laugh', msg: ['認識了三個新朋友，還拿到冠軍小人。'] }
          ] }
      ]
    }
  ]
});
