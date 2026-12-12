/* 新霓市・海堤外區（seawall）場所資料包：舊港口、燈塔、海濱遊樂，以及「灰線」地下的祕密
   格式：docs/neon-city/entry-venues.md */
(window.NEON_PACKS = window.NEON_PACKS || []).push({
  did: 'seawall',
  items: {
    'sw.bait': { n: '魚餌' },
    'sw.fish': { n: '剛釣到的竹筴魚' },
    'sw.bottle': { n: '瓶中信' },
    'sw.aqticket': { n: '深藍海洋館門票' },
    'sw.aqband': { n: '海洋館入館手環' },
    'sw.badge': { n: '海洋館限定集章徽章' },
    'sw.plush': { n: '鯨鯊娃娃' },
    'sw.icecream': { n: '海鹽冰淇淋', eat: { hunger: 6, mood: 8 } },
    'sw.ride': { n: '星海遊樂券' },
    'sw.cotton': { n: '彩虹棉花糖', eat: { hunger: 6, mood: 10 } },
    'sw.prize': { n: '小海豚吊飾' },
    'sw.photo': { n: '遊樂園紀念照' },
    'sw.shell': { n: '貝殼' },
    'sw.kite': { n: '魟魚風箏' },
    'sw.ferry': { n: '星灣渡輪船票' },
    'sw.ramune': { n: '彈珠汽水', eat: { mood: 6, energy: 3 } },
    'sw.oldticket': { n: '零號線舊車票' },
    'sw.letter': { n: '泛黃的舊信' },
    'sw.postcard': { n: '舊明信片' },
    'sw.musicbox': { n: '小鯨魚音樂盒' },
    'sw.watch': { n: '古董懷錶' },
    'sw.zine': { n: '地下誌《灰線》' },
    'sw.token': { n: '遊戲代幣' },
    'sw.pixelpal': { n: '像素小雞玩偶' },
    'sw.sticker': { n: '復古大頭貼' }
  },
  venues: [
    /* ── 燈塔 ── */
    { id: 'light', n: '燈塔', en: 'SEAWALL LIGHTHOUSE', sub: '看海、看夕陽、登上燈室', desc: '白色的老燈塔站在海堤盡頭，風裡有鹽和鐵鏽的味道。', open: [0, 24], w: 720,
      theme: { floor: 'stone', fc: '#8A8C88', trim: '#5A5C58', light: 'cool', outdoor: true },
      npc: [{ n: '阿潮伯・守燈人', x: 230, lines: ['這座燈，我顧了四十年。', '日誌裡有些事，連我都說不清。', '傍晚來，夕陽會掉進海裡。', '晚上別怕那邊的舊車站，它只是有點寂寞。'] }],
      objs: [
        { id: 'flowers', n: '海堤野花', k: 'flowers', x: 20, c: '#E8D040', c2: '#5A7A4A', code: 'LH-001', desc: '在石縫裡開得很倔強的黃色小花。',
          acts: [
            { t: '拍野花', m: 10, skill: { photo: 1 }, fx: { mood: 3 }, msg: ['逆光拍，花瓣變成透明的。', '一隻小螃蟹爬過鏡頭。'] },
            { t: '坐在花旁發呆', m: 15, fx: { mood: 4, energy: 2 }, msg: ['海浪聲一下一下的。', '腦袋終於安靜了。'] }
          ] },
        { id: 'toolbox', n: '守燈人工具箱', k: 'crate', x: 110, c: '#6A4A2A', c2: '#C8A060', code: 'LH-010', desc: '黃銅扳手、玻璃布、一罐燈油。',
          acts: [
            { t: '擦亮黃銅零件', m: 15, skill: { craft: 1 }, fx: { mood: 3 }, msg: ['銅亮得可以照出你的臉。', '阿潮伯點點頭。'] },
            { t: '修理燈罩透鏡', m: 60, need: { flag: 'sw_light_top' }, earn: 200, daily: 1, skill: { craft: 2 }, game: { id: 'puzzle', title: '拼回燈罩透鏡' }, msg: ['透鏡的光又能照到海平線了。', '阿潮伯塞給你一個紅包：「辛苦了。」'] }
          ] },
        { id: 'logbook', n: '守燈人日誌', k: 'board', x: 180, c: '#4A5A6A', c2: '#E8E0C8', code: 'LH-020', desc: '釘在木板上的日誌，紙頁被海風吹得捲起來。',
          acts: [
            { t: '讀守燈日誌', m: 20, skill: { read: 1 }, flag: { sw_logbook: 1 }, msg: ['「某年某日，零號車站的月台燈又亮了一整晚，沒有列車進站。」', '「今天海很平，有人在舊碼頭放了一瓶信。」'], ex: 'think' },
            { t: '寫下一行日誌', m: 10, need: { flag: 'sw_logbook' }, fx: { mood: 5 }, flag: { sw_log_signed: 1 }, msg: ['你寫：「今天也有好好看海。」', '阿潮伯說，這本日誌歡迎任何人寫。'] }
          ] },
        { id: 'tower', n: '白色燈塔', k: 'lighthouse', x: 280, w: 80, h: 210, c: '#F0F0EA', c2: '#C84A3A', code: 'LH-030', desc: '螺旋樓梯一百二十八階，頂端是燈室。', states: ['熄燈', '點亮'],
          acts: [
            { t: '登上燈室', m: 30, fx: { energy: -6, mood: 8 }, flag: { sw_light_top: 1 }, msg: ['巨大的透鏡像一顆水晶。', '從窗戶看出去，海是彎的。'], ex: 'happy' },
            { t: '點亮燈塔', m: 10, need: { flag: 'sw_light_top', state: 0, hour: [17, 24] }, set: 1, fx: { mood: 10 }, msg: ['光束掃過海面，遠方的漁船閃燈回應。', '整條海堤都被照亮了。'] },
            { t: '清晨熄燈', m: 5, need: { state: 1 }, set: 0, fx: { energy: -2 }, msg: ['燈熄了，天也亮了。', '值完一整夜的班。'] }
          ] },
        { id: 'scope', n: '投幣望遠鏡', k: 'telescope', x: 400, c: '#3A6A8A', code: 'LH-040', desc: '投一枚硬幣看三分鐘。',
          acts: [
            { t: '眺望海面', m: 20, cost: 10, fx: { mood: 6 }, msg: ['看到一群海鷗追著漁船。', '遠方有一艘渡輪慢慢開過。'] },
            { t: '看夕陽沉進海裡', m: 40, need: { hour: [16, 19] }, fx: { mood: 14 }, skill: { photo: 1 }, msg: ['太陽碰到海平線的那一刻，整片海變成金色。', '天空從橘色變成紫色，你一直看到最後。'], ex: 'happy' },
            { t: '夜晚看星星', m: 30, need: { hour: [20, 26] }, fx: { mood: 8 }, skill: { read: 1 }, msg: ['海上沒有光害，銀河清清楚楚。', '一顆流星劃過去，來不及許願。'] }
          ] },
        { id: 'bench', n: '海堤長椅', k: 'bench', x: 470, c: '#7A6A5A', code: 'LH-050', desc: '椅背刻著好多人的名字縮寫。',
          acts: [
            { t: '坐著吹海風', m: 30, fx: { mood: 8, energy: 4 }, msg: ['風把頭髮吹得亂七八糟。', '海鷗停在旁邊，跟你一起發呆。'] },
            { t: '寫一張明信片', m: 15, take: { 'sw.postcard': 1 }, fx: { mood: 8 }, flag: { sw_postcard_written: 1 }, msg: ['寫給未來的自己：「記得來看海。」', '寫完夾在日記裡。'] }
          ] },
        { id: 'signal', n: '舊信號燈', k: 'lamp', x: 600, c: '#5A5A5A', c2: '#F0E080', code: 'LH-060', desc: '以前用來和船打燈號的小燈。',
          acts: [
            { t: '打燈號', m: 15, skill: { read: 1 }, fx: { mood: 5 }, game: { id: 'simon', pads: ['紅燈', '綠燈', '白燈', '黃燈'], rounds: 5 }, msg: ['遠方的船閃了三下，回答你了！', '阿潮伯說你打得比他年輕時還準。'] },
            { t: '對大海揮手', m: 3, fx: { mood: 3 }, msg: ['好像有一艘船按了一聲汽笛。', '海浪把你的聲音帶走了。'] }
          ] }
      ] },

    /* ── 舊碼頭 ── */
    { id: 'dock', n: '舊碼頭', en: 'OLD PIER', sub: '釣魚、搬貨、翻舊木箱', desc: '生鏽的貨櫃疊成小山，木頭棧板踩起來嘎吱嘎吱響。', open: [5, 21], w: 820,
      theme: { floor: 'wood', fc: '#7A5A3A', trim: '#4A3A2A', light: 'warm', outdoor: true },
      npc: [{ n: '海生叔・老漁夫', x: 330, lines: ['魚餌別放太多，魚會挑嘴。', '收線要看浮標，沉下去就拉。', '那個藍色貨櫃上的灰色箭頭？很多年前就有了。'], hours: [5, 19] }],
      objs: [
        { id: 'boat', n: '舊舢舨', k: 'boat', x: 20, c: '#3A6A8A', c2: '#E8E0C8', code: 'DK-001', desc: '船身漆著褪色的「海生號」。',
          acts: [
            { t: '坐在船邊發呆', m: 30, fx: { mood: 8 }, msg: ['船跟著浪輕輕搖。', '海水拍著船底，好像在說話。'] },
            { t: '幫忙補漁網', m: 45, earn: 150, daily: 1, skill: { craft: 1 }, fx: { energy: -6 }, msg: ['手指被麻繩磨得紅紅的。', '海生叔說你打的結很牢。'] }
          ] },
        { id: 'fishing', n: '釣魚堤岸', k: 'bench', x: 190, c: '#6A5A4A', code: 'DK-010', desc: '堤邊插著幾根前人留下的釣竿架。',
          acts: [
            { t: '下竿釣魚', m: 40, take: { 'sw.bait': 1 }, give: { 'sw.fish': 1 }, daily: 3, skill: { sport: 1 }, fx: { mood: 6 }, game: { id: 'timing', label: '看準浮標收線', verb: '收線', rounds: 3, zone: 0.14, speed: 1.1 }, msg: ['一條竹筴魚在陽光下閃閃發亮！', '差點被魚拖下水，還好拉上來了。'], ex: 'happy' },
            { t: '單純看海', m: 20, fx: { mood: 5 }, msg: ['浮標一動也不動，但你不在意。', '海上有一道銀色的光。'] }
          ] },
        { id: 'baitcart', n: '魚餌推車', k: 'cart', x: 300, c: '#5A7A8A', c2: '#E8C860', code: 'DK-020', desc: '冰桶裡有魚餌，也收購漁獲。',
          acts: [
            { t: '買一包魚餌', m: 3, cost: 40, give: { 'sw.bait': 2 }, msg: ['一包兩份，夠用一個早上。', '海生叔多抓了一把給你。'] },
            { t: '賣掉漁獲', m: 5, take: { 'sw.fish': 1 }, earn: 120, daily: 3, skill: { biz: 1 }, msg: ['新鮮！收購價不錯。', '晚上這條魚會出現在夜市的攤子上。'] }
          ] },
        { id: 'oldcrate', n: '舊木箱', k: 'crate', x: 380, c: '#6A4A2A', c2: '#A08060', code: 'DK-030', desc: '浪會把奇怪的東西沖進箱子縫裡。',
          acts: [
            { t: '翻看舊木箱', m: 10, give: { 'sw.bottle': 1 }, daily: 1, msg: ['箱底卡著一個綠色的玻璃瓶，裡面有一張紙。', '撿到一瓶瓶中信，瓶身還有海藻。'] },
            { t: '讀瓶中信', m: 10, take: { 'sw.bottle': 1 }, fx: { mood: 10 }, msg: ['「不管你是誰，希望你今天過得很好。」', '「我在海的另一邊，也在看同一個夕陽。」'], ex: 'smile' }
          ] },
        { id: 'cargo', n: '待運貨物', k: 'crate', x: 440, w: 50, h: 44, c: '#8A6A3A', c2: '#3A3A3A', code: 'DK-040', desc: '貼著各種顏色的標籤。',
          acts: [
            { t: '搬貨打工', m: 90, earn: 220, daily: 1, fx: { energy: -15 }, skill: { work: 1, sport: 1 }, game: { id: 'sort', bins: ['冷凍', '乾貨', '易碎品'], items: [['冷凍魷魚', 0], ['冰鮮蝦', 0], ['冷凍干貝', 0], ['冰淇淋', 0], ['乾香菇', 1], ['白米', 1], ['罐頭', 1], ['麵粉', 1], ['玻璃杯', 2], ['陶瓷碗', 2], ['燈泡', 2]], n: 9 }, msg: ['貨都分好了，工頭直接付現。', '腰有點痠，但很踏實。'] },
            { t: '坐在箱子上休息', m: 15, fx: { energy: 6 }, msg: ['海風把汗吹乾了。', '一隻貓跳上來擠在你旁邊。'] }
          ] },
        { id: 'container', n: '生鏽貨櫃', k: 'container', x: 510, w: 120, h: 130, c: '#3A6A9A', c2: '#9A4A2A', code: 'DK-050', desc: '藍色貨櫃上噴著一個褪色的灰色箭頭。',
          acts: [
            { t: '探頭看看', m: 10, flag: { sw_container: 1 }, fx: { mood: 2 }, msg: ['灰色箭頭指向海堤外，旁邊寫著小小的「0」。', '貨櫃裡空空的，只有一張舊車票的票根。'], ex: 'think' },
            { t: '在貨櫃上畫畫', m: 30, skill: { art: 2 }, fx: { mood: 6 }, msg: ['畫了一條從貨櫃游出去的鯨魚。', '海生叔說，這樣貨櫃比較不寂寞。'] }
          ] },
        { id: 'lamp', n: '碼頭路燈', k: 'lamp', x: 660, c: '#4A4A4A', c2: '#F0D080', code: 'DK-060', desc: '燈泡偶爾會閃一下。', states: ['熄滅', '亮著'],
          acts: [
            { t: '拍拍路燈開關', m: 1, set: 'toggle', msg: ['「啪」，燈亮了又暗。', '一隻飛蛾繞著燈轉圈。'] },
            { t: '在燈下看書', m: 40, need: { state: 1 }, skill: { read: 2 }, fx: { mood: 3 }, msg: ['海浪成了最好的白噪音。', '一不小心看到天黑。'] }
          ] },
        { id: 'tide', n: '潮汐告示板', k: 'board', x: 720, c: '#5A6A7A', c2: '#F0E8D0', code: 'DK-070', desc: '每天手寫的潮汐時間。',
          acts: [
            { t: '查潮汐時間', m: 5, skill: { read: 1 }, flag: { sw_tide: 1 }, msg: ['今天下午四點退潮，海灘可以撿貝殼。', '滿潮在晚上九點。'] },
            { t: '幫忙更新告示', m: 10, need: { flag: 'sw_tide' }, skill: { work: 1 }, fx: { mood: 3 }, msg: ['粉筆字寫得工工整整。', '海生叔說明天也交給你。'] }
          ] }
      ] },

    /* ── 深藍海洋館 ── */
    { id: 'aquarium', n: '深藍海洋館', en: 'DEEP BLUE AQUARIUM', sub: '水母光廊、珊瑚大水槽、集章換徽章', desc: '一走進來就被藍光包圍，好像真的沉到了海底。', open: [9, 20], w: 860,
      theme: { wall: '#0E2A4A', wall2: '#081A30', floor: 'tile', fc: '#1A3A5A', trim: '#4AC0E0', light: 'dim', deco: 'glass' }, sign: 'DEEP BLUE',
      npc: [{ n: '小汐・海洋解說員', x: 500, lines: ['水母沒有大腦，但已經在海裡生活好幾億年了。', '集滿三枚章，可以換限定徽章喔！', '觸摸池請用兩根手指輕輕摸。'], hours: [9, 20] }],
      objs: [
        { id: 'gate', n: '售票閘門', k: 'gate', x: 20, c: '#1A3A5A', c2: '#4AC0E0', code: 'AQ-001', desc: '刷票後會拿到一個藍色手環。',
          acts: [
            { t: '買門票', m: 3, cost: 380, give: { 'sw.aqticket': 1 }, msg: ['門票上印著一隻鯨鯊。', '學生證有九折，但你沒帶。'] },
            { t: '刷票入館', m: 2, take: { 'sw.aqticket': 1 }, give: { 'sw.aqband': 1 }, fx: { mood: 4 }, msg: ['手環在藍光下會發亮。', '「歡迎來到深藍。」'] },
            { t: '離館歸還手環', m: 3, take: { 'sw.aqband': 1 }, fx: { mood: 3 }, msg: ['工作人員說：「下次再來看水母。」', '走出館外，陽光好刺眼。'] }
          ] },
        { id: 'jelly', n: '水母光廊', k: 'tank', x: 100, w: 140, h: 90, c: '#2A3A8A', c2: '#E0A0F0', code: 'AQ-010', desc: '幾百隻海月水母在光裡慢慢飄。', states: ['藍光', '粉紫光'],
          acts: [
            { t: '靜靜看水母', m: 30, need: { item: { 'sw.aqband': 1 } }, fx: { mood: 12, energy: 4 }, flag: { sw_aq_jelly: 1 }, msg: ['看著看著，呼吸也變慢了。', '一隻小水母一直在你面前轉圈。'], ex: 'smile' },
            { t: '切換燈光', m: 1, need: { item: { 'sw.aqband': 1 } }, set: 'toggle', fx: { mood: 3 }, msg: ['整條光廊變了顏色。', '水母好像也跟著換了衣服。'] },
            { t: '拍水母', m: 15, need: { item: { 'sw.aqband': 1 } }, skill: { photo: 2 }, msg: ['慢快門拍出夢一樣的照片。', '構圖剛好，可以當手機桌布。'] }
          ] },
        { id: 'coral', n: '珊瑚礁大水槽', k: 'tank', x: 270, w: 180, h: 110, c: '#1A5A7A', c2: '#F08A5A', code: 'AQ-020', desc: '小丑魚、藍倒吊和海龜都住在這裡。',
          acts: [
            { t: '拿集章卡找小丑魚', m: 20, need: { item: { 'sw.aqband': 1 }, flag: 'sw_stamp1' }, skill: { read: 1 }, flag: { sw_aq_coral: 1 }, game: { id: 'memory', pairs: 6 }, msg: ['小丑魚躲在海葵裡，找到了！', '配對完成，連海龜都游過來看你。'] },
            { t: '看潛水員餵食秀', m: 30, need: { item: { 'sw.aqband': 1 }, hour: [11, 15] }, fx: { mood: 10 }, msg: ['潛水員對著玻璃比愛心。', '魚群像煙火一樣散開又聚起來。'], ex: 'laugh' }
          ] },
        { id: 'quiz', n: '海洋小學堂觸控屏', k: 'kiosk', x: 480, c: '#0E2A4A', c2: '#4AF0D0', code: 'AQ-030', desc: '答對就能蓋「海洋博士章」。',
          acts: [
            { t: '挑戰海洋博士', m: 15, need: { item: { 'sw.aqband': 1 }, flag: 'sw_stamp2' }, skill: { read: 2 }, flag: { sw_aq_quiz: 1 }, game: { id: 'quiz', qs: [
              ['珊瑚是動物還是植物？', ['植物', '動物', '礦物'], 1],
              ['章魚有幾隻腕？', ['6 隻', '8 隻', '10 隻'], 1],
              ['海馬寶寶是從哪裡出生的？', ['公海馬的育兒袋', '母海馬的嘴巴', '海草的種子'], 0],
              ['鯨鯊屬於哪一類動物？', ['哺乳類', '魚類', '爬蟲類'], 1],
              ['海龜用什麼呼吸？', ['鰓', '皮膚', '肺'], 2],
              ['小丑魚常和哪種生物住在一起？', ['海葵', '海星', '水母'], 0],
              ['地球上體型最大的動物是？', ['非洲象', '藍鯨', '鯨鯊'], 1],
              ['水母的身體大部分是由什麼組成？', ['水', '骨頭', '脂肪'], 0],
              ['海豚屬於哪一類動物？', ['魚類', '哺乳類', '兩棲類'], 1]
            ], pick: 5 }, msg: ['螢幕跳出：「恭喜成為海洋博士！」', '原來海馬是爸爸生的，好神奇。'] },
            { t: '看深海動畫', m: 10, need: { item: { 'sw.aqband': 1 } }, skill: { read: 1 }, fx: { mood: 3 }, msg: ['深海的魚會自己發光。', '動畫裡的鮟鱇魚很可愛。'] }
          ] },
        { id: 'stamp', n: '紀念章機', k: 'vending', x: 540, c: '#E8B040', c2: '#0E2A4A', code: 'AQ-040', desc: '三個章、一張集章卡，集滿換限定徽章。',
          acts: [
            { t: '蓋水母章', m: 2, need: { flag: 'sw_aq_jelly' }, flag: { sw_stamp1: 1 }, fx: { mood: 3 }, msg: ['集章卡上多了一隻粉紅色的水母。', '第一枚！'] },
            { t: '蓋珊瑚章', m: 2, need: { flag: 'sw_aq_coral' }, flag: { sw_stamp2: 1 }, fx: { mood: 3 }, msg: ['橘色的珊瑚章蓋得很正。', '第二枚！'] },
            { t: '蓋博士章', m: 2, need: { flag: 'sw_aq_quiz' }, flag: { sw_stamp3: 1 }, fx: { mood: 3 }, msg: ['戴著博士帽的海龜章，太可愛了。', '集滿三枚了！'] },
            { t: '兌換限定徽章', m: 3, need: { flag: 'sw_stamp3', noflag: 'sw_badge_got' }, give: { 'sw.badge': 1 }, daily: 1, flag: { sw_badge_got: 1 }, fx: { mood: 10 }, msg: ['閃閃發亮的鯨鯊徽章，只有集滿的人才有。', '小汐幫你把徽章別在包包上。'], ex: 'happy' }
          ] },
        { id: 'touch', n: '觸摸池', k: 'tank', x: 610, h: 50, c: '#2A6A8A', c2: '#F0A050', code: 'AQ-050', desc: '淺淺的池子裡有海星和海參。',
          acts: [
            { t: '輕摸海星', m: 10, need: { item: { 'sw.aqband': 1 } }, fx: { mood: 6 }, msg: ['海星摸起來硬硬的、粗粗的。', '用兩根手指，輕輕的。'] },
            { t: '在旁邊洗手', m: 3, fx: { hygiene: 6 }, msg: ['海水的味道洗掉了。', '洗手台是貝殼形狀的。'] }
          ] },
        { id: 'shop', n: '海洋紀念品店', k: 'shelf', x: 740, c: '#4AC0E0', c2: '#F0F0F0', code: 'AQ-060', desc: '娃娃、明信片和冰淇淋。',
          acts: [
            { t: '買鯨鯊娃娃', m: 5, cost: 450, give: { 'sw.plush': 1 }, fx: { mood: 6 }, msg: ['抱起來軟綿綿的。', '鯨鯊的肚子上有白色的斑點。'] },
            { t: '買海鹽冰淇淋', m: 3, cost: 70, give: { 'sw.icecream': 1 }, msg: ['淡藍色的，鹹鹹甜甜。', '撒了一點點海鹽。'] }
          ] },
        { id: 'film', n: '深海影像牆', k: 'screen', x: 480, y: 30, w: 180, h: 70, c: '#081A30', c2: '#4AC0E0', txt: 'DEEP BLUE', code: 'AQ-070', desc: '播放著海洋紀錄片。',
          acts: [
            { t: '看海洋紀錄片', m: 30, skill: { read: 1 }, fx: { mood: 4 }, msg: ['座頭鯨會唱很長很長的歌。', '原來深海有一整座會發光的森林。'] },
            { t: '拍影像牆', m: 5, skill: { photo: 1 }, msg: ['藍光打在臉上，很有氣氛。', '拍到一隻鯨魚剛好游過。'] }
          ] }
      ] },

    /* ── 星海遊樂園 ── */
    { id: 'park', n: '星海遊樂園', en: 'STARSEA PARK', sub: '摩天輪、旋轉木馬、套圈圈、棉花糖', desc: '海邊的小遊樂園，晚上所有燈泡一起亮起來，像一盒打翻的糖果。', open: [10, 23], w: 1000,
      theme: { floor: 'stone', fc: '#C8B8A0', trim: '#E86A8A', light: 'neon', outdoor: true },
      npc: [{ n: '星星姐・園區廣播員', x: 60, lines: ['遊樂券在售票亭買，一張搭一次。', '晚上的摩天輪看得到整片海喔！', '走失的小朋友請到售票亭找我。'], hours: [10, 23] }, { n: '阿綿・棉花糖師傅', x: 560, lines: ['要什麼顏色都可以，彩虹也行。', '轉的時候手要穩。'], hours: [12, 22] }],
      objs: [
        { id: 'ticket', n: '售票亭', k: 'booth', x: 20, c: '#E86A8A', c2: '#F0E8C8', code: 'PK-001', desc: '粉紅色的小亭子，窗口掛著星星燈。',
          acts: [
            { t: '買單張遊樂券', m: 3, cost: 180, give: { 'sw.ride': 1 }, msg: ['券上印著摩天輪。', '星星姐說：「玩得開心！」'] },
            { t: '買三張優惠券', m: 3, cost: 450, give: { 'sw.ride': 3 }, msg: ['三張比較划算。', '撕線處還有小小的星星孔。'] }
          ] },
        { id: 'wheel', n: '月光摩天輪', k: 'ferris', x: 110, w: 124, h: 200, c: '#E8E0F0', c2: '#F0C040', code: 'PK-010', desc: '一圈十二分鐘，車廂是半透明的。',
          acts: [
            { t: '搭摩天輪', m: 25, take: { 'sw.ride': 1 }, fx: { mood: 15 }, msg: ['到最高點時，整片海都在腳下。', '風把車廂吹得輕輕晃。'], ex: 'happy' },
            { t: '夜晚搭摩天輪', m: 25, need: { hour: [19, 23] }, take: { 'sw.ride': 1 }, fx: { mood: 20 }, skill: { photo: 1 }, flag: { sw_saw_station: 1 }, msg: ['從最高點往海堤外看，有一盞不該亮的月台燈。', '城市的燈和海上的漁火連成一片。'], ex: 'think' }
          ] },
        { id: 'carousel', n: '旋轉木馬', k: 'carousel', x: 240, w: 130, h: 110, c: '#F0C040', c2: '#E86A8A', code: 'PK-020', desc: '木馬中間混了一隻木頭鯨魚。',
          acts: [
            { t: '騎旋轉木馬', m: 15, take: { 'sw.ride': 1 }, fx: { mood: 10 }, msg: ['你選了那隻鯨魚。', '音樂盒的旋律轉呀轉。'], ex: 'laugh' },
            { t: '幫小朋友扶木馬', m: 10, fx: { mood: 5 }, skill: { work: 1 }, msg: ['小朋友笑得好開心。', '家長跟你說了好多次謝謝。'] }
          ] },
        { id: 'ringtoss', n: '套圈圈攤位', k: 'counter', x: 410, c: '#E8A040', c2: '#3A6A8A', code: 'PK-030', desc: '套中瓶子就能拿獎品。',
          acts: [
            { t: '玩套圈圈', m: 10, cost: 60, give: { 'sw.prize': 1 }, game: { id: 'timing', label: '套圈圈', verb: '丟！', rounds: 5, zone: 0.12, speed: 1.2 }, msg: ['圈圈「鏘」地套進瓶口！', '老闆說你是今天第一個全中的。'], ex: 'happy' },
            { t: '當攤位小幫手', m: 90, earn: 180, daily: 1, fx: { energy: -8 }, skill: { biz: 1 }, game: { id: 'cashier', goods: [['套圈圈十個', 60], ['棉花糖', 70], ['爆米花', 80], ['汽水', 45], ['遊樂券', 180]], customers: 3 }, msg: ['人潮散去，老闆給你一個吊飾當謝禮。', '找錢又快又準。'] }
          ] },
        { id: 'cotton', n: '棉花糖車', k: 'cart', x: 540, c: '#F0A0C8', c2: '#A0D0F0', code: 'PK-040', desc: '機器嗡嗡轉，糖絲像雲一樣冒出來。',
          acts: [
            { t: '做彩虹棉花糖', m: 15, cost: 70, give: { 'sw.cotton': 1 }, skill: { cook: 1 }, game: { id: 'craft', steps: [['顏色', ['粉紅', '天藍', '檸檬黃', '薄荷綠']], ['大小', ['小朵', '中朵', '超大朵']], ['裝飾', ['星星糖', '彩色米果', '不加']]], order: true, name: '彩虹棉花糖' }, msg: ['捲出一朵比臉還大的彩虹雲。', '阿綿說：「有天分喔！」'], ex: 'happy' },
            { t: '買一桶爆米花', m: 5, cost: 80, fx: { hunger: 10, mood: 5 }, msg: ['焦糖口味，黏牙但好吃。', '海鷗一直盯著你。'], ex: 'x22a' }
          ] },
        { id: 'photo', n: '人形拍照立牌', k: 'board', x: 630, c: '#3A6A9A', c2: '#F0E8C8', code: 'PK-050', desc: '把臉放進洞裡，變成戴船長帽的鯨魚。',
          acts: [
            { t: '拍紀念照', m: 10, cost: 100, give: { 'sw.photo': 1 }, skill: { photo: 1 }, fx: { mood: 6 }, msg: ['照片沖洗出來，邊框是星星。', '你的鯨魚臉意外地很適合。'], ex: 'laugh' },
            { t: '比鬼臉', m: 5, fx: { mood: 6 }, msg: ['路過的人都笑了。', '星星姐也在廣播裡笑出來。'], ex: 'laugh' }
          ] },
        { id: 'claw', n: '海洋娃娃機', k: 'claw', x: 730, c: '#4AC0E0', c2: '#F0E040', code: 'PK-060', desc: '裡面塞滿了海洋生物娃娃。',
          acts: [
            { t: '夾娃娃', m: 10, cost: 50, give: { 'sw.plush': 1 }, game: { id: 'claw', prizes: ['鯨鯊娃娃', '小丑魚', '章魚', '海龜', '水母'], tries: 3 }, msg: ['夾到了一隻鯨鯊！', '爪子晃了一下，娃娃還是掉進洞口。'] },
            { t: '研究爪子的角度', m: 10, skill: { craft: 1 }, msg: ['發現左邊的爪子比較有力。', '旁邊的小朋友點頭表示認同。'] }
          ] },
        { id: 'bench', n: '星星長椅', k: 'bench', x: 830, c: '#E86A8A', code: 'PK-070', desc: '椅背上鑲著小燈泡。',
          acts: [
            { t: '坐著吃棉花糖', m: 15, take: { 'sw.cotton': 1 }, fx: { mood: 12, hunger: 6 }, msg: ['棉花糖在嘴裡一下就化了。', '手指黏黏的，但很開心。'], ex: 'x22a' },
            { t: '休息看燈', m: 20, fx: { energy: 8, mood: 4 }, msg: ['燈泡一顆一顆亮起來。', '遠處的摩天輪慢慢轉。'] }
          ] }
      ] },

    /* ── 夕照海灘 ── */
    { id: 'beach', n: '夕照海灘', en: 'SUNSET BEACH', sub: '撐傘、堆沙堡、撿貝殼、放風箏', desc: '細白的沙灘一路延伸到海堤，傍晚整片沙都會被染成橘色。', open: [0, 24], w: 900,
      theme: { floor: 'sand', fc: '#E8D8A8', trim: '#C8B080', light: 'warm', outdoor: true },
      npc: [{ n: '阿浪・救生員', x: 700, lines: ['下水前記得暖身。', '退潮的時候，潮間帶最好玩。', '貝殼撿漂亮的就好，寄居蟹住的不要拿喔。'], hours: [8, 18] }],
      objs: [
        { id: 'palm', n: '椰子樹', k: 'tree', x: 20, c: '#4A8A4A', c2: '#8A6A4A', code: 'BC-001', desc: '樹幹斜斜地往海的方向長。',
          acts: [
            { t: '樹蔭下午睡', m: 40, fx: { energy: 12 }, msg: ['海風和樹葉沙沙聲，睡得好熟。', '醒來發現腳被沙埋住了。'], ex: 'sleepy' },
            { t: '靠著樹看海', m: 15, fx: { mood: 5 }, msg: ['海的顏色一直在變。', '一艘渡輪慢慢開過地平線。'] }
          ] },
        { id: 'umbrella', n: '海灘遮陽傘', k: 'umbrella', x: 110, c: '#E85A4A', c2: '#F0F0E8', code: 'BC-010', desc: '紅白條紋，可以向救生員租。', states: ['收起', '撐開'],
          acts: [
            { t: '租一支陽傘', m: 5, need: { state: 0 }, cost: 150, set: 1, fx: { mood: 4 }, msg: ['傘一撐開，影子剛好一個人大。', '阿浪幫你把傘插得很穩。'] },
            { t: '傘下休息', m: 60, need: { state: 1 }, fx: { energy: 15, mood: 8 }, msg: ['躺著聽海，時間好像停了。', '翻了一頁書，又睡著了。'] },
            { t: '歸還陽傘', m: 5, need: { state: 1 }, set: 0, msg: ['把沙抖乾淨再還。', '阿浪說：「明天見。」'] }
          ] },
        { id: 'castle', n: '沙堡工地', k: 'sandcastle', x: 220, w: 56, h: 48, c: '#D8C090', c2: '#A08A60', code: 'BC-020', desc: '有人留下了一把小鏟子和水桶。', states: ['一片平沙', '小沙堡', '夢幻城堡'],
          acts: [
            { t: '堆一座沙堡', m: 30, need: { state: 0 }, set: 1, skill: { craft: 1 }, fx: { mood: 6 }, msg: ['用水桶倒扣出四座小塔。', '挖了一條護城河，海水流進來了。'] },
            { t: '加蓋塔樓', m: 40, need: { state: 1 }, set: 2, skill: { craft: 2, art: 1 }, game: { id: 'puzzle', title: '沙堡塔樓' }, msg: ['塔頂插了一片貝殼當旗子。', '路過的小朋友說這是城堡之王。'], ex: 'happy' },
            { t: '讓海浪帶走', m: 10, need: { state: 2 }, set: 0, fx: { mood: 4 }, msg: ['浪一來，城堡慢慢化成沙。', '有點捨不得，但明天可以再蓋。'] }
          ] },
        { id: 'tidepool', n: '潮間帶', k: 'flowers', x: 310, c: '#8AB0A0', c2: '#E8D8A8', code: 'BC-030', desc: '退潮時露出的礁石和水窪。',
          acts: [
            { t: '撿貝殼', m: 20, give: { 'sw.shell': 1 }, daily: 3, fx: { mood: 4 }, msg: ['撿到一枚粉紅色的扇貝殼。', '這顆螺旋貝殼裡沒有人住，可以帶走。'] },
            { t: '觀察寄居蟹', m: 15, skill: { read: 1 }, fx: { mood: 5 }, msg: ['寄居蟹在換殼，好慎重。', '牠背著一個瓶蓋當家。'] }
          ] },
        { id: 'kitecart', n: '風箏小攤', k: 'cart', x: 420, c: '#4A8AC8', c2: '#F0D040', code: 'BC-040', desc: '掛滿了魟魚、章魚和鯨魚形狀的風箏。',
          acts: [
            { t: '買魟魚風箏', m: 5, cost: 120, give: { 'sw.kite': 1 }, msg: ['長長的尾巴在風裡飄。', '老闆教你怎麼抓風向。'] },
            { t: '放風箏', m: 40, need: { item: { 'sw.kite': 1 } }, fx: { mood: 12, energy: -4 }, skill: { sport: 1 }, game: { id: 'rhythm', bpm: 90, len: 20, lanes: 3, title: '順風拉線' }, msg: ['魟魚風箏飛得好高，像在天上游泳。', '線拉得剛好，風箏穩穩停在空中。'], ex: 'laugh' }
          ] },
        { id: 'shellboard', n: '拾貝人展示板', k: 'board', x: 510, c: '#7A9AAA', c2: '#F0E8D8', code: 'BC-050', desc: '大家把撿到的貝殼排在板子上分享。',
          acts: [
            { t: '擺上三枚貝殼', m: 15, take: { 'sw.shell': 3 }, flag: { sw_shell_display: 1 }, fx: { mood: 10 }, skill: { art: 1 }, msg: ['你把貝殼排成一顆星星。', '旁邊有人留言：「好美！」'], ex: 'happy' },
            { t: '看大家的收藏', m: 10, skill: { read: 1 }, fx: { mood: 3 }, msg: ['有一枚貝殼大得像手掌。', '有人用貝殼拼出了燈塔。'] }
          ] },
        { id: 'wreck', n: '擱淺的小船', k: 'boat', x: 620, c: '#8A6A4A', c2: '#E8E0C8', code: 'BC-060', desc: '很久以前被沖上岸，現在是大家的拍照點。',
          acts: [
            { t: '坐在船裡看夕陽', m: 40, need: { hour: [16, 19] }, fx: { mood: 16 }, skill: { photo: 1 }, msg: ['太陽一點一點沉進海裡，天空燒成粉紅色。', '整片海灘只剩下你和海浪聲。'], ex: 'happy' },
            { t: '在船身上畫畫', m: 20, skill: { art: 1 }, fx: { mood: 5 }, msg: ['用粉筆畫了一隻笑臉章魚。', '浪花幫你把簽名洗掉了。'] }
          ] },
        { id: 'bench', n: '海堤長椅', k: 'bench', x: 800, c: '#6A6A6A', code: 'BC-070', desc: '鞋子裡的沙可以在這裡倒掉。',
          acts: [
            { t: '倒掉鞋裡的沙', m: 5, fx: { hygiene: 4 }, msg: ['倒出來的沙夠蓋一座小沙堡。', '腳終於舒服了。'] },
            { t: '吹海風', m: 20, fx: { mood: 6, energy: 3 }, msg: ['風裡有鹹鹹的味道。', '遠處的燈塔亮了。'] }
          ] }
      ] },

    /* ── 星灣渡輪碼頭 ── */
    { id: 'ferry', n: '星灣渡輪碼頭', en: 'STAR BAY FERRY', sub: '買船票、遊港航班、觀景台', desc: '白色的渡輪靠在棧橋邊，汽笛聲會傳到整個海堤外區。', open: [6, 22], w: 760,
      theme: { floor: 'concrete', fc: '#A8A8A0', trim: '#3A6A9A', light: 'cool', outdoor: true },
      npc: [{ n: '老鯨・渡輪船長', x: 420, lines: ['星灣號開了三十年，從沒遲到過。', '夕陽航班最搶手，要早點買票。', '以前這裡跟零號線接駁，現在只剩我記得了。'], hours: [6, 22] }],
      objs: [
        { id: 'ticket', n: '船票售票機', k: 'kiosk', x: 20, c: '#3A6A9A', c2: '#F0F0E8', code: 'FR-001', desc: '螢幕上會跳出今日航班。',
          acts: [
            { t: '買遊港船票', m: 3, cost: 220, give: { 'sw.ferry': 1 }, msg: ['船票是藍色的，印著一顆星星。', '列印的時候發出喀喀聲。'] },
            { t: '查詢班次', m: 3, flag: { sw_ferry_sched: 1 }, skill: { read: 1 }, msg: ['夕陽航班每天下午四點半出發。', '末班船晚上九點。'] }
          ] },
        { id: 'gate', n: '登船閘口', k: 'gate', x: 90, c: '#3A6A9A', c2: '#F0D040', code: 'FR-010', desc: '也有開往其他區的接駁航線。',
          acts: [
            { t: '搭接駁船去別區', m: 5, go: 'transit', msg: ['汽笛一響，船慢慢離岸。', '海風把你送往下一站。'] },
            { t: '幫忙收纜繩', m: 30, earn: 150, daily: 1, fx: { energy: -6 }, skill: { sport: 1, work: 1 }, msg: ['纜繩又粗又重，但你收得很整齊。', '船長對你敬了一個禮。'] }
          ] },
        { id: 'bench', n: '候船長椅', k: 'bench', x: 180, c: '#5A6A7A', code: 'FR-020', desc: '面向大海的長椅。',
          acts: [
            { t: '等船打盹', m: 20, fx: { energy: 8 }, msg: ['被汽笛聲叫醒了。', '夢到自己在船上釣魚。'], ex: 'sleepy' },
            { t: '和旅客聊天', m: 20, fx: { mood: 6 }, msg: ['一位老太太說，她年輕時每天搭這班船上學。', '背包客推薦你去看燈塔的夕陽。'] }
          ] },
        { id: 'vending', n: '碼頭販賣機', k: 'vending', x: 290, c: '#E8E8E8', c2: '#4AC0E0', code: 'FR-030', desc: '有冰涼的彈珠汽水。',
          acts: [
            { t: '買彈珠汽水', m: 2, cost: 45, give: { 'sw.ramune': 1 }, msg: ['玻璃珠「啵」一聲掉進瓶子裡。', '瓶身冰得手都麻了。'] },
            { t: '買暈船薑糖', m: 2, cost: 40, fx: { energy: 3, mood: 2 }, msg: ['辣辣的，胃舒服多了。', '一包十顆，可以分給別人。'] }
          ] },
        { id: 'boat', n: '星灣號渡輪', k: 'boat', x: 370, c: '#F0F0EA', c2: '#3A6A9A', code: 'FR-040', desc: '雙層白色渡輪，二樓是露天甲板。',
          acts: [
            { t: '搭船遊港一圈', m: 60, take: { 'sw.ferry': 1 }, fx: { mood: 14 }, msg: ['從海上看城市，像一座玩具模型。', '海鷗跟著船飛了好久。'], ex: 'happy' },
            { t: '搭夕陽航班', m: 60, need: { hour: [16, 19] }, take: { 'sw.ferry': 1 }, fx: { mood: 20 }, skill: { photo: 1 }, msg: ['甲板上大家都安靜下來，看太陽沉進海裡。', '船長在廣播裡說：「今天的夕陽是送給大家的。」'], ex: 'happy' }
          ] },
        { id: 'scope', n: '觀景台望遠鏡', k: 'telescope', x: 540, c: '#3A6A9A', code: 'FR-050', desc: '有人說在這裡看過海豚。',
          acts: [
            { t: '找海豚', m: 20, skill: { photo: 2 }, fx: { mood: 8 }, game: { id: 'timing', label: '捕捉海豚躍起', verb: '拍！', rounds: 3, zone: 0.12, speed: 1.3 }, msg: ['真的有海豚！三隻一起跳出水面。', '拍到牠們躍起的那一瞬間。'], ex: 'laugh' },
            { t: '眺望對岸', m: 10, fx: { mood: 4 }, msg: ['對岸的鐘樓小小的。', '看得到遊樂園的摩天輪在轉。'] }
          ] },
        { id: 'lamp', n: '棧橋燈', k: 'lamp', x: 610, c: '#4A4A4A', c2: '#F0E0A0', code: 'FR-060', desc: '船靠岸時會閃三下。', states: ['熄滅', '亮著'],
          acts: [
            { t: '打開棧橋燈', m: 2, need: { state: 0 }, set: 1, msg: ['燈亮了，棧橋像一條光的路。', '靠岸的船閃燈回應。'] },
            { t: '關掉棧橋燈', m: 2, need: { state: 1 }, set: 0, msg: ['海面暗了下來。', '只剩月光。'] }
          ] },
        { id: 'board', n: '航班看板', k: 'board', x: 650, c: '#2A3A4A', c2: '#F0D040', code: 'FR-070', desc: '翻牌式的舊看板，最下面一行總是空白。',
          acts: [
            { t: '讀渡輪的歷史', m: 15, skill: { read: 1 }, flag: { sw_ferry_history: 1 }, msg: ['看板背面貼著舊告示：「零號線旅客請在此轉乘」。', '三十年前，這裡每天有十二班船。'], ex: 'think' },
            { t: '幫忙翻牌更新', m: 10, skill: { work: 1 }, fx: { mood: 3 }, msg: ['喀啦喀啦，字牌翻到正確的時間。', '船長說這個看板只有你和他會用。'] }
          ] }
      ] },

    /* ── 零號車站 ── */
    { id: 'station0', n: '零號車站', en: 'STATION ZERO', sub: '灰線上被遺忘的車站，藏著一封信', desc: '沒有地圖會標出這座車站。月台燈昏黃，時鐘停在 4:44，空氣裡有一點點舊紙的味道。', open: [17, 27], w: 680,
      theme: { wall: '#3A3A40', wall2: '#2A2A30', floor: 'tile', fc: '#5A5A60', trim: '#8A8A90', light: 'dim', deco: 'tile' }, sign: 'STATION 0',
      npc: [{ n: '灰先生・夜班站務員', x: 250, lines: ['這裡已經很久沒有列車了，但我還是每天來上班。', '售票機很挑人，照著它的指示按就好。', '時鐘停在 4:44，那是最後一班車開走的時間。', '如果你找到了什麼，請幫它回家。'], hours: [17, 27] }],
      objs: [
        { id: 'gate', n: '舊剪票閘口', k: 'gate', x: 20, c: '#5A5A60', c2: '#A08A60', code: 'S0-001', desc: '金屬閘門卡在半開的位置。', states: ['卡住', '打開'],
          acts: [
            { t: '推開閘口', m: 5, need: { state: 0 }, set: 1, fx: { energy: -2 }, msg: ['「嘎——」閘門慢慢打開。', '閘門打開的瞬間，月台燈閃了一下。'] },
            { t: '摸摸舊剪票鉗', m: 5, skill: { read: 1 }, fx: { mood: 2 }, msg: ['剪票鉗上刻著「零」。', '金屬冰冰涼涼的，好像剛有人用過。'], ex: 'think' }
          ] },
        { id: 'ticketmac', n: '舊售票機', k: 'vending', x: 110, c: '#6A5A4A', c2: '#E8C860', code: 'S0-010', desc: '按鈕上的字快磨光了，只剩「壹」「零」「往」「返」。', dirt: true,
          acts: [
            { t: '擦拭售票機面板', m: 10, clean: true, fx: { hygiene: -2 }, msg: ['擦掉灰塵，面板浮現一行字：「請照燈號順序按鍵」。', '按鈕重新亮起微弱的光。'] },
            { t: '照著燈號按鍵', m: 15, give: { 'sw.oldticket': 1 }, daily: 1, flag: { sw_g1: 1 }, game: { id: 'simon', pads: ['壹', '零', '往', '返'], rounds: 5 }, msg: ['售票機「喀」一聲吐出一張泛黃的車票：零號線・往星灣。', '車票背面印著：「請對照路線圖」。'], ex: 'think' }
          ] },
        { id: 'routemap', n: '褪色路線圖', k: 'map', x: 160, y: 40, w: 140, h: 76, c: '#C8B898', c2: '#6A6A70', code: 'S0-020', desc: '有一段路線被膠帶貼住了。',
          acts: [
            { t: '對照舊車票', m: 20, need: { flag: 'sw_g1', item: { 'sw.oldticket': 1 }, hint: '先從舊售票機拿到車票' }, skill: { read: 2 }, flag: { sw_g2: 1 }, game: { id: 'puzzle', title: '拼回路線圖' }, msg: ['撕開膠帶，灰色的路線一路畫到「星灣」，終點旁畫了一個時鐘。', '路線圖角落寫著：「答案在停下來的時間裡」。'], ex: 'think' },
            { t: '細看站名', m: 10, skill: { read: 1 }, fx: { mood: 2 }, msg: ['有些站名你沒聽過：「霧橋」「舊燈」「星灣」。', '最上面一站寫著「學院」，旁邊是一座小鐘樓。'] },
            { t: '對照圖書館古地圖', m: 15, need: { flag: 'ac_lib_oldmap', hint: '學院區圖書館的珍本室裡有另一張地圖' }, skill: { read: 2 }, flag: { sw_g_map2: 1 }, fx: { mood: 6 }, msg: ['兩張地圖的灰線完全對得上！你在古地圖上看到的「0」就是這裡。', '原來灰線曾經從學院一路通到海邊。'] }
          ] },
        { id: 'clock', n: '停擺的站鐘', k: 'clock', x: 330, y: 22, w: 40, h: 40, c: '#E8E0C8', c2: '#3A3A40', code: 'S0-030', desc: '指針停在 4:44。', states: ['停在 4:44', '重新走動'],
          acts: [
            { t: '解讀鐘面線索', m: 15, need: { flag: 'sw_g2', hint: '路線圖上好像畫著答案' }, set: 1, flag: { sw_g3: 1 }, skill: { read: 2 }, game: { id: 'quiz', qs: [
              ['時針指著 3、分針指著 12，是幾點？', ['3 點整', '12 點 15 分', '3 點半'], 0],
              ['分針指著 6 的時候，是幾分？', ['6 分', '30 分', '60 分'], 1],
              ['24 小時制的 18:00 是幾點？', ['上午 6 點', '下午 6 點', '晚上 8 點'], 1],
              ['一個小時有幾分鐘？', ['30 分鐘', '60 分鐘', '100 分鐘'], 1],
              ['時針一天會轉幾圈？', ['1 圈', '2 圈', '24 圈'], 1],
              ['分針走完一整圈要多久？', ['1 分鐘', '12 分鐘', '60 分鐘'], 2],
              ['鐘停在 4:44，再過 16 分鐘是幾點？', ['5:00', '4:60', '5:16'], 0]
            ], pick: 4 }, msg: ['你轉動指針，時鐘「滴答」一聲重新走了起來。鐘背後刻著：失物招領櫃，密碼 0444。', '時鐘醒了。灰先生輕聲說：「謝謝你，它等了好久。」'] },
            { t: '聽秒針的聲音', m: 5, need: { state: 1 }, fx: { mood: 5 }, msg: ['滴答、滴答，整座車站好像活過來了。', '月台盡頭傳來很遠很遠的列車聲，然後安靜了。'] }
          ] },
        { id: 'bench', n: '月台長椅', k: 'bench', x: 190, c: '#5A4A3A', code: 'S0-040', desc: '木頭被磨得很光滑，好像很多人在這裡等過車。',
          acts: [
            { t: '坐下聽廣播殘響', m: 20, fx: { mood: 6 }, msg: ['老舊的廣播喇叭沙沙作響：「……往星灣的列車……」', '什麼也沒有發生，但你覺得很平靜。'] },
            { t: '讀那封舊信', m: 20, need: { item: { 'sw.letter': 1 } }, skill: { read: 2 }, flag: { sw_g5: 1 }, fx: { mood: 8 }, msg: ['「給明天第一個來的人：零號線沒有消失，它只是改成載被遺忘的東西回家。請替我把這封信寄到星灣。——老站長」', '信紙很舊，但字跡很溫柔。信封上的地址是「星灣・舊郵筒」。'], ex: 'think' }
          ] },
        { id: 'lostfound', n: '失物招領櫃', k: 'locker', x: 300, c: '#5A6A5A', c2: '#C8B080', code: 'S0-050', desc: '十幾個小格子，只有第 13 格有密碼鎖。', states: ['上鎖', '打開'],
          acts: [
            { t: '輸入密碼 0444', m: 10, need: { flag: 'sw_g3', noflag: 'sw_grey_done', hint: '密碼藏在停下來的時間裡' }, set: 1, give: { 'sw.letter': 1 }, daily: 1, flag: { sw_g4: 1 }, msg: ['「喀嚓」，第 13 格打開了，裡面躺著一封泛黃的信。', '格子裡只有一封信，和一點點海的味道。'], ex: 'think' },
            { t: '翻看其他失物', m: 15, fx: { mood: 4 }, msg: ['一把小傘、一隻手套、一本畫到一半的素描本……都整整齊齊貼著日期。', '有一顆玻璃彈珠，和碼頭販賣機的一模一樣。'] }
          ] },
        { id: 'lamp', n: '月台燈', k: 'lamp', x: 390, c: '#4A4A50', c2: '#F0D890', code: 'S0-060', desc: '燈罩上停著一隻不怕人的飛蛾。', states: ['熄滅', '微亮'],
          acts: [
            { t: '拉燈繩', m: 2, set: 'toggle', fx: { mood: 2 }, msg: ['燈閃了兩下，亮起昏黃的光。', '燈暗了，月光從天窗灑下來。'] },
            { t: '在燈下寫筆記', m: 20, need: { state: 1 }, skill: { read: 1 }, flag: { sw_station_notes: 1 }, msg: ['你把今晚的發現一條條寫下來。', '筆記本上多了一張零號車站的速寫。'] }
          ] },
        { id: 'board', n: '月台留言板', k: 'board', x: 440, c: '#4A4A50', c2: '#E8E0C8', code: 'S0-070', desc: '貼滿了不同年代的便條紙。',
          acts: [
            { t: '讀舊留言', m: 10, fx: { mood: 4 }, msg: ['「今天也謝謝站長。」', '「我把迷路的貓送回家了。」'] },
            { t: '留下一句話', m: 10, need: { flag: 'sw_grey_done' }, fx: { mood: 8 }, flag: { sw_station_note: 1 }, msg: ['你寫：「信寄到了，請放心。」', '你的便條紙貼在最新的位置。'], ex: 'smile' }
          ] },
        { id: 'mailbox', n: '寄往星灣的舊郵筒', k: 'mailbox', x: 540, c: '#A83A3A', c2: '#E8D8B0', code: 'S0-080', desc: '紅色郵筒上的投信口寫著「星灣」。',
          acts: [
            { t: '投遞舊信', m: 10, need: { flag: 'sw_g5', hint: '先坐下來讀那封信' }, take: { 'sw.letter': 1 }, flag: { sw_grey_done: 1 }, fx: { mood: 20 }, msg: ['信滑進郵筒的瞬間，遠方傳來一聲列車汽笛。時鐘、月台燈、整座車站都輕輕亮了一下。', '灰先生摘下帽子：「它終於回家了。謝謝你，朋友。」'], ex: 'happy' },
            { t: '寄一張明信片', m: 5, take: { 'sw.postcard': 1 }, fx: { mood: 6 }, msg: ['你不知道它會寄到哪裡，但覺得一定會有人收到。', '郵筒發出「咚」的輕響。'] }
          ] }
      ] },

    /* ── 神秘古董店 ── */
    { id: 'antique', n: '神秘古董店', en: 'MIDNIGHT CURIOS', sub: '音樂盒、懷錶、修復與鑑定', desc: '小小的店裡擠滿了會滴答響的東西，每一件都好像有自己的故事。', open: [13, 23], w: 680,
      theme: { wall: '#4A3428', wall2: '#2E2018', floor: 'wood', fc: '#5A3E2A', trim: '#B8904A', light: 'dim', deco: 'wood' }, sign: 'CURIOS',
      npc: [{ n: '墨婆婆・店主', x: 300, lines: ['東西會找主人，不是主人找東西。', '零號線的車票？那可是只印了一年的好東西。', '修東西要慢，急了它會鬧脾氣。'], hours: [13, 23] }],
      objs: [
        { id: 'musicbox', n: '音樂盒展示櫃', k: 'case', x: 20, c: '#5A3A2A', c2: '#E8C860', code: 'AN-001', desc: '十幾個音樂盒，每一個的旋律都不一樣。',
          acts: [
            { t: '轉動音樂盒', m: 15, skill: { music: 1 }, fx: { mood: 8 }, game: { id: 'simon', pads: ['Do', 'Mi', 'Sol', '高音 Do'], rounds: 5 }, msg: ['你跟著旋律哼出了整首曲子。', '墨婆婆說：「它很久沒唱得這麼開心了。」'] },
            { t: '買小鯨魚音樂盒', m: 5, cost: 680, give: { 'sw.musicbox': 1 }, fx: { mood: 6 }, msg: ['鯨魚會跟著音樂轉圈。', '墨婆婆用舊報紙把它包好。'] }
          ] },
        { id: 'watch', n: '懷錶櫃', k: 'case', x: 110, c: '#3A2A1A', c2: '#D8B060', code: 'AN-010', desc: '一只銀色懷錶靜靜躺在絨布上。', states: ['停擺', '滴答走'],
          acts: [
            { t: '幫懷錶上發條', m: 10, need: { state: 0 }, set: 1, skill: { craft: 1 }, msg: ['懷錶「滴答」一聲醒了。', '錶蓋內側刻著一列小小的火車。'] },
            { t: '買下古董懷錶', m: 10, need: { state: 1 }, cost: 2800, give: { 'sw.watch': 1 }, set: 0, fx: { mood: 10 }, msg: ['墨婆婆說：「它選了你。」', '握在手心，暖暖的。'] }
          ] },
        { id: 'counter', n: '鑑定櫃台', k: 'counter', x: 210, c: '#6A4A2A', c2: '#C8A060', code: 'AN-020', desc: '放著放大鏡、天秤和一盞綠色檯燈。',
          acts: [
            { t: '鑑定舊車票', m: 20, need: { item: { 'sw.oldticket': 1 } }, skill: { biz: 1, read: 1 }, flag: { sw_ticket_appraised: 1 }, msg: ['墨婆婆瞇著眼：「零號線，往星灣……這種票只印過一年。好好收著。」', '放大鏡下，票面有一行小字：「憑本票可寄送一件失物」。'], ex: 'think' },
            { t: '把貝殼賣給店主', m: 10, take: { 'sw.shell': 3 }, earn: 90, daily: 1, skill: { biz: 1 }, msg: ['墨婆婆要用貝殼做風鈴。', '她挑了最亮的那枚，對著光看了好久。'] }
          ] },
        { id: 'workbench', n: '修復工作台', k: 'table', x: 330, c: '#5A4030', c2: '#E8E0D0', code: 'AN-030', desc: '碎掉的東西會在這裡重新拼起來。',
          acts: [
            { t: '修復老瓷盤', m: 60, earn: 250, daily: 1, skill: { craft: 2, art: 1 }, game: { id: 'puzzle', title: '拼回老瓷盤' }, msg: ['碎片一片片接回去，花紋又連起來了。', '墨婆婆付了工錢，還說你手很巧。'] },
            { t: '擦亮銅燭台', m: 20, skill: { craft: 1 }, fx: { mood: 3 }, msg: ['銅綠擦掉，燭台金光閃閃。', '燭台底下刻著一個燈塔圖案。'] }
          ] },
        { id: 'books', n: '舊書與明信片櫃', k: 'bookcase', x: 430, c: '#4A3020', c2: '#D8C098', code: 'AN-040', desc: '泛黃的書、相簿和一盒盒明信片。',
          acts: [
            { t: '買一張舊明信片', m: 5, cost: 60, give: { 'sw.postcard': 1 }, msg: ['明信片上畫著三十年前的燈塔。', '背面是空白的，可以寫。'] },
            { t: '翻舊相簿', m: 20, skill: { read: 1 }, fx: { mood: 4 }, msg: ['有一張照片：零號車站的月台上，站長抱著一隻貓。', '黑白照片裡，渡輪碼頭擠滿了人。'] }
          ] },
        { id: 'helmet', n: '黃銅潛水頭盔', k: 'statue', x: 530, w: 50, h: 70, c: '#B8904A', c2: '#5A6A6A', code: 'AN-050', desc: '圓圓的玻璃窗，好像還映著海。',
          acts: [
            { t: '敲敲頭盔', m: 2, fx: { mood: 3 }, msg: ['「咚咚」，聲音在裡面迴盪。', '好像有誰在裡面回敲了一下……是錯覺吧。'] },
            { t: '聽它的故事', m: 15, skill: { read: 1 }, fx: { mood: 4 }, msg: ['墨婆婆說，它曾經跟著潛水員撿回一整艘船的郵件。', '頭盔的主人是一位很愛海的修船師傅。'] }
          ] },
        { id: 'fern', n: '老蕨類盆栽', k: 'plant', x: 610, c: '#3A6A3A', c2: '#6A4A2A', code: 'AN-060', desc: '比店還老的蕨類。',
          acts: [
            { t: '幫蕨類澆水', m: 5, skill: { garden: 1 }, daily: 1, fx: { mood: 2 }, msg: ['葉子好像抖了一下，在說謝謝。', '墨婆婆說它只喝雨水，還好你用的是雨水桶。'] },
            { t: '在蕨類旁發呆', m: 15, fx: { mood: 4, energy: 3 }, msg: ['滿屋子的滴答聲，聽久了很安心。', '一隻小蜘蛛在葉子間織網。'] }
          ] },
        { id: 'clocks', n: '一整面掛鐘', k: 'clock', x: 250, y: 22, w: 48, h: 48, c: '#6A4A2A', c2: '#E8E0C8', code: 'AN-070', desc: '每個鐘的時間都不一樣。',
          acts: [
            { t: '把掛鐘對成同一時間', m: 20, skill: { craft: 1 }, fx: { mood: 5 }, game: { id: 'timing', label: '對準秒針', verb: '對準', rounds: 3, zone: 0.12, speed: 1 }, msg: ['所有的鐘同時敲了一下，好壯觀。', '只有一個鐘堅持停在 4:44。'] },
            { t: '聽所有鐘一起響', m: 10, fx: { mood: 5 }, msg: ['整點時，滿牆的鐘一起唱歌。', '咕咕鐘的小鳥探出頭來。'] }
          ] }
      ] },

    /* ── 地下藝術回廊 ── */
    { id: 'gallery', n: '地下藝術回廊', en: 'UNDERGROUND GALLERY', sub: '故障藝術、塗鴉牆、展出你的作品', desc: '舊地下道改成的藝廊，水泥牆上全是塗鴉，螢幕閃著雜訊。', open: [14, 25], w: 760,
      theme: { wall: '#2A2A30', wall2: '#1A1A20', floor: 'concrete', fc: '#4A4A50', trim: '#E04AF0', light: 'neon', deco: 'brick' }, sign: 'UNDERGROUND',
      npc: [{ n: '黎夜・策展人', x: 460, lines: ['這裡不分專業和業餘，作品好就能上牆。', '作品在學院區上過牆的人，這裡也歡迎。', '聽說有人把零號車站的故事寫成了地下誌。'], hours: [14, 25] }],
      objs: [
        { id: 'graffiti', n: '自由塗鴉牆', k: 'board', x: 20, w: 120, h: 120, c: '#3A3A40', c2: '#F04A8A', code: 'UG-001', desc: '每週會刷白一次，誰都可以畫。', dirt: true,
          acts: [
            { t: '噴一幅塗鴉', m: 40, cost: 90, skill: { art: 2 }, fx: { mood: 8 }, game: { id: 'craft', steps: [['底色', ['霓虹粉', '深海藍', '鐵鏽橘']], ['主圖案', ['燈塔', '鯨魚', '舊車票']], ['簽名', ['塗鴉字', '小圖章', '不簽名']]], order: false, name: '塗鴉' }, msg: ['噴漆的味道很嗆，但作品超帥。', '黎夜在旁邊拍照，說要放進下期地下誌。'], ex: 'happy' },
            { t: '把牆刷白', m: 30, clean: true, fx: { energy: -6 }, skill: { work: 1 }, msg: ['白牆等著下一個人來畫。', '刷完手臂痠痠的。'] }
          ] },
        { id: 'easel', n: '新人展位', k: 'easel', x: 170, c: '#5A4A3A', c2: '#F0F0E8', code: 'UG-010', desc: '空著的畫架，旁邊貼著「歡迎展出」。',
          acts: [
            { t: '展出學院素描', m: 30, need: { flag: 'ac_art_hung', hint: '先在學院區美術教室的作品牆掛上一張素描' }, flag: { sw_gal_show: 1 }, skill: { art: 2 }, fx: { mood: 15 }, msg: ['你重畫了掛在學院作品牆上的那張素描，被聚光燈照著，好不真實。', '有人在你的作品前站了好久。'], ex: 'happy' },
            { t: '展出紀念照', m: 20, take: { 'sw.photo': 1 }, flag: { sw_gal_show: 1 }, skill: { photo: 2 }, fx: { mood: 12 }, msg: ['遊樂園的照片在地下道裡，有一種奇妙的懷舊感。', '黎夜幫你的照片取名叫《鯨魚船長》。'] }
          ] },
        { id: 'sculpture', n: '廢鐵鯨魚', k: 'statue', x: 240, w: 50, h: 100, c: '#7A6A5A', c2: '#3A6A8A', code: 'UG-020', desc: '用舊碼頭的廢鐵焊成的鯨魚。',
          acts: [
            { t: '繞一圈欣賞', m: 10, skill: { art: 1 }, fx: { mood: 5 }, msg: ['鯨魚的眼睛是一個舊船燈。', '從背面看，它好像在笑。'] },
            { t: '幫忙鎖緊螺絲', m: 15, skill: { craft: 1 }, fx: { mood: 3 }, msg: ['鯨魚的尾巴不再晃了。', '黎夜說你是今天的榮譽工作人員。'] }
          ] },
        { id: 'sound', n: '實驗音場喇叭', k: 'speaker', x: 310, c: '#2A2A2A', c2: '#4AF0D0', code: 'UG-030', desc: '播放錄自城市各處的聲音。', states: ['靜音', '海浪錄音', '電子雜訊'],
          acts: [
            { t: '播放海浪錄音', m: 2, set: 1, fx: { mood: 4 }, msg: ['地下道裡突然有了海。', '海浪聲裡混著一聲遙遠的汽笛。'] },
            { t: '播放電子雜訊', m: 2, set: 2, skill: { music: 1 }, msg: ['滋滋滋的聲音，居然有節奏。', '聽久了覺得很前衛。'] },
            { t: '關掉聲音', m: 1, set: 0, msg: ['安靜得聽得見自己的腳步。', '回廊恢復寂靜。'] }
          ] },
        { id: 'projector', n: '投影燈架', k: 'lightrig', x: 370, c: '#3A3A40', c2: '#F0E04A', code: 'UG-040', desc: '會把圖案投到天花板上。', states: ['關閉', '投影中'],
          acts: [
            { t: '開關投影', m: 2, set: 'toggle', fx: { mood: 2 }, msg: ['天花板上浮出一片星空。', '光點像魚群一樣游走。'] },
            { t: '在光裡拍照', m: 15, need: { state: 1 }, skill: { photo: 2 }, fx: { mood: 5 }, msg: ['光斑落在臉上，拍出很夢幻的照片。', '影子和投影疊在一起，變成一幅畫。'] }
          ] },
        { id: 'bench', n: '水泥長椅', k: 'bench', x: 430, c: '#5A5A60', code: 'UG-050', desc: '有人在椅子上畫了一排腳印。',
          acts: [
            { t: '坐著看人', m: 15, fx: { mood: 4, energy: 3 }, msg: ['一個小朋友盯著廢鐵鯨魚看了好久。', '有人在塗鴉牆前跳起舞來。'] },
            { t: '和藝術家聊天', m: 30, skill: { art: 1 }, fx: { mood: 6 }, msg: ['她說，作品不一定要好看，但要誠實。', '聊到最後，你們約好一起去海灘寫生。'], ex: 'smile' }
          ] },
        { id: 'notes', n: '匿名留言機', k: 'kiosk', x: 540, c: '#2A2A30', c2: '#E04AF0', code: 'UG-060', desc: '按一下就會印出一張別人留下的話。',
          acts: [
            { t: '印一張匿名留言', m: 5, fx: { mood: 4 }, msg: ['「今天也辛苦了，陌生人。」', '「我在這裡畫了第一幅畫，現在是插畫家了。」'] },
            { t: '讀「灰線」留言', m: 10, need: { flag: 'sw_grey_done' }, skill: { read: 1 }, fx: { mood: 10 }, msg: ['「信收到了。謝謝那位朋友。——星灣」', '紙條上印著一個小小的車票圖案，和你那張一模一樣。'], ex: 'smile' }
          ] },
        { id: 'zines', n: '地下誌櫃', k: 'case', x: 610, c: '#3A3A40', c2: '#F0F0E8', code: 'UG-070', desc: '手工裝訂的小誌，每本都獨一無二。',
          acts: [
            { t: '買一本《灰線》', m: 5, cost: 120, give: { 'sw.zine': 1 }, skill: { read: 1 }, msg: ['封面是一張被剪開的舊路線圖。', '裡面寫著「零號車站」的傳說。'] },
            { t: '投稿你的故事', m: 60, need: { flag: 'sw_g5' }, earn: 200, daily: 1, skill: { read: 1, art: 1 }, msg: ['你把找信的經過寫成短篇，黎夜說下期刊出。', '稿費不多，但名字印在小誌上的感覺很棒。'], ex: 'happy' }
          ] },
        { id: 'glitch', n: '故障藝術螢幕', k: 'screen', x: 180, y: 30, w: 160, h: 70, c: '#0A0A10', c2: '#4AF0D0', txt: 'GLITCH', code: 'UG-080', desc: '畫面永遠在壞掉和沒壞之間。', states: ['雜訊', '色偏', '定格'],
          acts: [
            { t: '拍一下螢幕', m: 1, set: 1, fx: { mood: 3 }, msg: ['畫面變成粉紅和青綠的錯位。', '螢幕好像在對你眨眼。'] },
            { t: '按下定格', m: 1, set: 2, skill: { art: 1 }, msg: ['定格的畫面裡，好像有一座月台。', '雜訊停住了，變成一幅抽象畫。'] },
            { t: '錄下雜訊畫面', m: 10, need: { state: 0 }, skill: { photo: 1, art: 1 }, msg: ['錄到一段很美的故障。', '拿來當影片素材剛好。'] }
          ] }
      ] },

    /* ── 復古遊戲廳 ── */
    { id: 'retro', n: '復古遊戲廳', en: 'RETRO ARCADE', sub: 'CRT 機台、夾娃娃、大頭貼', desc: '映像管螢幕閃著像素光，空氣裡有彈珠汽水和地毯的味道。', open: [13, 26], w: 680,
      theme: { wall: '#2A1A3A', wall2: '#1A0E28', floor: 'carpet', fc: '#3A2A5A', trim: '#F0C04A', light: 'neon', deco: 'stripe' }, sign: 'RETRO',
      npc: [{ n: '阿 Bit・老闆', x: 360, lines: ['一百塊換十枚代幣，童叟無欺。', '那台鼓機的判定很老實，打準就給分。', '機台螢幕髒了就幫我擦擦，算你一份。'], hours: [13, 26] }],
      objs: [
        { id: 'drumcab', n: 'CRT 鼓手機台', k: 'arcade', x: 20, c: '#E04A8A', c2: '#4AF0D0', code: 'RT-001', desc: '螢幕有點彎，打鼓的手感超好。', dirt: true,
          acts: [
            { t: '玩《霓虹鼓手》', m: 15, take: { 'sw.token': 1 }, skill: { music: 1 }, fx: { mood: 10 }, game: { id: 'rhythm', bpm: 140, len: 25, lanes: 3, title: '霓虹鼓手' }, msg: ['全連擊！螢幕閃出大大的「PERFECT」。', '後面圍了一圈人在看。'], ex: 'laugh' },
            { t: '擦 CRT 螢幕', m: 10, clean: true, fx: { hygiene: -2, mood: 2 }, msg: ['螢幕上的指紋都擦掉了，顏色變好鮮豔。', '靜電讓你的頭髮豎了起來。'] }
          ] },
        { id: 'shooter', n: '太空射擊機台', k: 'arcade', x: 90, c: '#3A4AE0', c2: '#F0E04A', code: 'RT-010', desc: '排行榜第一名的名字是「AAA」。',
          acts: [
            { t: '打外星人', m: 15, take: { 'sw.token': 1 }, fx: { mood: 8 }, skill: { sport: 1 }, game: { id: 'timing', label: '瞄準外星人', verb: '發射', rounds: 5, zone: 0.1, speed: 1.5 }, msg: ['打到第五關，新紀錄！', '在排行榜上留下了你的三個字母。'], ex: 'happy' },
            { t: '看高手示範', m: 10, fx: { mood: 3 }, skill: { sport: 1 }, msg: ['高手一個命都沒掉。', '原來大魔王有固定的攻擊模式。'] }
          ] },
        { id: 'puzzlecab', n: '方塊拼拼機台', k: 'arcade', x: 160, c: '#4AB04A', c2: '#F04A4A', code: 'RT-020', desc: '有兩種模式：拼圖和翻牌。',
          acts: [
            { t: '玩方塊拼拼', m: 15, take: { 'sw.token': 1 }, fx: { mood: 8 }, skill: { read: 1 }, game: { id: 'puzzle', title: '方塊拼拼' }, msg: ['最後一塊滑進去，背景音樂變成慶祝版。', '在時間到之前完成了！'] },
            { t: '玩記憶翻翻樂', m: 15, take: { 'sw.token': 1 }, fx: { mood: 7 }, game: { id: 'memory', pairs: 5 }, msg: ['像素水果全部配對成功。', '記憶力比想像中好。'] }
          ] },
        { id: 'claw', n: '像素娃娃機', k: 'claw', x: 240, c: '#F0C04A', c2: '#E04A8A', code: 'RT-030', desc: '娃娃都是一格一格的像素造型。',
          acts: [
            { t: '夾像素娃娃', m: 10, take: { 'sw.token': 2 }, give: { 'sw.pixelpal': 1 }, game: { id: 'claw', prizes: ['像素小雞', '8 位元史萊姆', '像素愛心', '方塊小貓'], tries: 3 }, msg: ['夾到一隻方方的小雞！', '娃娃在洞口晃了一下才掉下去。'], ex: 'happy' },
            { t: '觀察娃娃擺位', m: 5, skill: { craft: 1 }, msg: ['靠近洞口那隻最好夾。', '老闆剛補貨，角度都很正。'] }
          ] },
        { id: 'counter', n: '代幣兌換櫃台', k: 'counter', x: 320, c: '#5A3A2A', c2: '#F0C04A', code: 'RT-040', desc: '玻璃櫃裡放著很多老遊戲卡帶（不賣）。',
          acts: [
            { t: '換十枚代幣', m: 2, cost: 100, give: { 'sw.token': 10 }, msg: ['代幣「嘩啦」倒進你手裡。', '每一枚都印著一顆像素星星。'] },
            { t: '幫老闆顧店', m: 120, earn: 200, daily: 1, fx: { energy: -8 }, skill: { work: 1, biz: 1 }, msg: ['幫小朋友換代幣，還修好了一台卡幣的機器。', '老闆請你喝彈珠汽水。'] }
          ] },
        { id: 'sticker', n: '復古拍貼機', k: 'booth', x: 440, c: '#F04A8A', c2: '#F0E8F0', code: 'RT-050', desc: '濾鏡只有「像素」和「更像素」兩種。',
          acts: [
            { t: '拍大頭貼', m: 10, cost: 120, give: { 'sw.sticker': 1 }, skill: { photo: 1 }, fx: { mood: 8 }, msg: ['照片變成 8 位元風格，超可愛。', '邊框選了彈珠汽水圖案。'], ex: 'laugh' },
            { t: '在貼紙上塗鴉', m: 10, need: { item: { 'sw.sticker': 1 } }, skill: { art: 1 }, fx: { mood: 5 }, msg: ['畫上星星和閃電。', '寫了今天的日期。'] }
          ] },
        { id: 'ramune', n: '彈珠汽水販賣機', k: 'vending', x: 530, c: '#4AC0E0', c2: '#F0F0F0', code: 'RT-060', desc: '古早味的玻璃瓶汽水。',
          acts: [
            { t: '買彈珠汽水', m: 2, cost: 45, give: { 'sw.ramune': 1 }, msg: ['「啵」一聲，玻璃珠掉下去了。', '冰得透心涼。'] },
            { t: '當場喝一瓶', m: 5, cost: 45, fx: { mood: 6, energy: 3 }, msg: ['氣泡衝上鼻子，忍不住笑出來。', '玻璃珠在瓶裡叮叮噹噹。'], ex: 'laugh' }
          ] },
        { id: 'stool', n: '吧台高腳椅', k: 'stool', x: 600, c: '#F0C04A', code: 'RT-070', desc: '轉起來會吱吱叫。',
          acts: [
            { t: '坐著看人打電動', m: 15, fx: { mood: 4 }, msg: ['看別人打也很熱血。', '有人在鼓機上打出了全連擊。'] },
            { t: '轉椅子休息', m: 10, fx: { energy: 5, mood: 2 }, msg: ['轉了三圈，有點暈。', '吱吱吱，椅子在抗議。'] }
          ] },
        { id: 'sign', n: '霓虹招牌', k: 'neon', x: 260, y: 22, c: '#F0C04A', c2: '#E04A8A', txt: 'RETRO 8BIT', code: 'RT-080', desc: '「8」偶爾會閃成「B」。', states: ['熄燈', '亮燈'],
          acts: [
            { t: '切換招牌', m: 1, set: 'toggle', fx: { mood: 2 }, msg: ['霓虹「嗡」地亮起。', '招牌暗了，遊戲廳只剩螢幕光。'] },
            { t: '在招牌下自拍', m: 5, need: { state: 1 }, skill: { photo: 1 }, fx: { mood: 4 }, msg: ['粉紅和金色的光，很有氣氛。', '剛好拍到「8」閃成「B」的瞬間。'] }
          ] }
      ] }
  ]
});
