/* 新霓市・學院區（academy）延伸資料包：每個場所往裡面走的房間
   格式：docs/neon-city/entry-venues.md「加開房間」。主資料包：p-academy.js（這裡只加房間，不改主廳） */

/* ══ 中央圖書館、鐘樓廣場 ══ */
(window.NEON_PACKS = window.NEON_PACKS || []).push({
  did: 'academy',
  items: {
    'ac.fragment': { n: '灰線手稿殘頁' },
    'ac.washi': { n: '修補用和紙條' },
    'ac.manuscript': { n: '修復好的《灰線手稿》' },
    'ac.graynote': { n: '手稿抄錄本' },
    'ac.herbtea': { n: '閱覽廳花草茶', eat: { mood: 8, energy: 4 } },
    'ac.planisphere': { n: '觀星社星座盤' },
    'ac.starlog': { n: '觀星紀錄' },
    'ac.oil': { n: '鐘錶潤滑油' },
    'ac.bellcard': { n: '敲鐘人紀念卡' }
  },
  rooms: {
    lib: [
      /* ── 地下密集書庫 ── */
      { id: 'stacks', n: '地下密集書庫', desc: '走下一段樓梯，手搖式的密集書架像一節節安靜的車廂；燈是感應式的，你走到哪就亮到哪。', w: 710,
        theme: { wall: '#2E3A40', wall2: '#1F282C', floor: 'concrete', fc: '#6A6E6C', trim: '#8AA0A0', light: 'dim', deco: 'panel' }, sign: 'STACKS',
        npc: [{ n: '余守拙・書庫管理員', x: 302, lines: ['書架要搖開才有走道，搖之前先喊一聲「有人嗎」。', '這裡的書五十年沒人借，可是每一本我都記得放在哪。', '舊校刊在報紙櫃，翻的時候輕一點，它比我還老。'], hours: [8, 20] }],
        objs: [
          { id: 'st_stairs', n: '書庫樓梯', k: 'stairs', x: 60, c: '#5A5048', c2: '#C9A46A', code: 'LB-101', desc: '通往一樓大廳的窄樓梯，扶手被摸得發亮。',
            acts: [
              { t: '坐在階梯上喘口氣', m: 10, fx: { energy: 4, mood: 2 }, msg: ['地下室涼涼的，很適合發呆。', '樓上傳來很輕的蓋章聲。'] },
              { t: '幫忙搬下架舊書', m: 30, earn: 90, daily: 1, fx: { energy: -6 }, skill: { work: 1 }, msg: ['來回搬了四趟，手臂有點痠。', '管理員塞給你工讀金，還有一顆薄荷糖。'] }
            ] },
          { id: 'st_rack', n: '手搖密集書架', k: 'bookcase', x: 160, c: '#4A5A60', c2: '#C8C0A8', code: 'LB-102', desc: '轉動側邊的輪盤，整排書架就會慢慢滑開。', states: ['合攏', '搖開走道'],
            acts: [
              { t: '轉動手搖輪', m: 3, set: 'toggle', fx: { energy: -1 }, msg: ['書架「喀啦喀啦」地移動了。', '輪盤比想像中輕，一隻手就轉得動。'] },
              { t: '在走道裡找冷門書', m: 20, need: { state: 1 }, fx: { mood: 3 }, skill: { read: 1 }, msg: ['找到一本《新霓市路面電車全紀錄》。', '有一本書的借書卡上，最後一個日期是四十年前。'] },
              { t: '找出夾在縫裡的殘頁', m: 25, need: { state: 1, flag: 'ac_lib_oldmap', hint: '先到主廳珍本室看過那張手繪古地圖，才知道要找什麼' }, give: { 'ac.fragment': 1 }, daily: 1, flag: { ac_lib_frag: 1 }, skill: { read: 2 }, msg: ['兩本地方誌中間夾著一張泛黃的紙，上面畫著和古地圖一樣的灰線。', '殘頁的角落寫著「零號」兩個字，其他都糊掉了。'], ex: 'think' }
            ] },
          { id: 'st_cart', n: '待上架書車', k: 'cart', x: 250, c: '#7A6A50', c2: '#D8C7A0', code: 'LB-103', desc: '輪子有一顆會歪，推起來老是往左偏。',
            acts: [
              { t: '把書排回架上', m: 20, skill: { work: 1, read: 1 }, fx: { mood: 2 }, msg: ['整車的書都回到自己的家了。', '管理員檢查了一遍，只說了兩個字：不錯。'] },
              { t: '推書車巡一圈', m: 15, fx: { energy: -3, mood: 3 }, skill: { sport: 1 }, msg: ['歪掉的輪子一路「嘰嘰」叫。', '巡到最裡面，發現一張被遺忘的椅子。'] }
            ] },
          { id: 'st_ladder', n: '書庫梯', k: 'ladder', x: 322, c: '#8A6A48', code: 'LB-104', desc: '拿最上層的書要靠它，踩上去會晃一下。',
            acts: [
              { t: '爬上去拿最上層的書', m: 10, fx: { energy: -2 }, skill: { read: 1 }, msg: ['最上層的書積了一層灰，書名是《如何整理書架》。', '從上面看，書架像一座小小的城市。'] },
              { t: '擦拭高處的灰塵', m: 15, fx: { hygiene: -3, mood: 2 }, skill: { work: 1 }, msg: ['打了三個噴嚏，但是架頂乾淨了。', '抹布黑了一整面。'] }
            ] },
          { id: 'st_news', n: '舊報紙櫃', k: 'cabinet', x: 372, c: '#5A4A3A', c2: '#B89060', code: 'LB-105', desc: '一格一格的抽屜，照年份收著校刊和地方報。',
            acts: [
              { t: '翻九十年前的校刊', m: 30, skill: { read: 2 }, flag: { ac_lib_oldpaper: 1 }, msg: ['創刊號的頭條是「鐘樓落成，全城對時」。', '校刊最後一頁印著一行小字：藏書票密語——春、秋、冬、夏。'] },
              { t: '查鐘樓落成那天的報導', m: 20, need: { flag: 'ac_lib_oldpaper', hint: '先翻過九十年前的校刊' }, fx: { mood: 4 }, skill: { read: 1 }, flag: { ac_clock_history: 1 }, msg: ['照片裡，一個小男孩正仰頭看著鐘面。會是梁伯嗎？', '報導說第一聲鐘響時，港口的船都鳴了笛。'] }
            ] },
          { id: 'st_copier', n: '自助影印機', k: 'copier', x: 462, c: '#C8CCD0', c2: '#4A5A6A', code: 'LB-106', desc: '投幣式，卡紙的時候要拍左邊第二下。', dirt: true,
            acts: [
              { t: '影印一份課堂筆記', m: 5, cost: 20, need: { item: { 'ac.notes': 1 } }, give: { 'ac.notes': 1 }, msg: ['熱熱的紙吐了出來，筆記變成兩份。', '印出來比原本的還清楚。'] },
              { t: '補充紙匣', m: 10, fx: { mood: 2 }, skill: { work: 1 }, msg: ['把一整包紙對齊放好。', '紙匣「喀」一聲歸位。'] },
              { t: '擦拭玻璃面板', m: 10, clean: true, fx: { mood: 2 }, msg: ['指紋和橡皮擦屑都擦掉了。', '面板亮到可以照鏡子。'] }
            ] },
          { id: 'st_film', n: '微縮膠片閱讀機', k: 'tv', x: 542, c: '#3A4A50', c2: '#C8E0D0', code: 'LB-107', desc: '把膠片放上去，舊報紙就會出現在螢幕上。',
            acts: [
              { t: '看微縮膠片', m: 30, fx: { energy: -3 }, skill: { read: 2 }, msg: ['一九五幾年的廣告：腳踏車一輛，可分期。', '膠片上的字小得像螞蟻，但是越看越有趣。'] },
              { t: '調整焦距', m: 5, skill: { photo: 1 }, msg: ['轉了半圈，字突然清楚了。', '原來剛才一直是糊的。'] }
            ] },
          { id: 'st_pipes', n: '天花板管線', k: 'pipes', x: 200, y: 12, c: '#6A7A7A', code: 'LB-108', desc: '暖氣管和水管並排走，冬天會「咚咚」響。',
            acts: [
              { t: '聽水管的聲音', m: 5, fx: { mood: 2 }, msg: ['咚、咚咚。像有人在很遠的地方敲門。', '管理員說那是樓上有人洗手。'] },
              { t: '回報滴水的接頭', m: 10, skill: { work: 1 }, flag: { ac_lib_leak: 1 }, msg: ['在接頭下面放了一個水桶，填好報修單。', '還好發現得早，離書架還有兩公尺。'] }
            ] },
          { id: 'st_cork', n: '尋書留言板', k: 'cork', x: 455, y: 36, c: '#B08A5A', c2: '#F0E8D0', code: 'LB-109', desc: '找不到書的人會在這裡留紙條。',
            acts: [
              { t: '留一張尋書紙條', m: 5, fx: { mood: 3 }, flag: { ac_lib_note: 1 }, msg: ['「徵求：講燈塔的書，越舊越好。」', '用圖釘把紙條釘在正中間。'] },
              { t: '幫別人找到書', m: 20, need: { flag: 'ac_lib_note', hint: '先自己留一張紙條，看看大家都在找什麼' }, earn: 60, daily: 1, skill: { read: 1 }, msg: ['照著紙條在第七排找到了，對方留了一點謝禮。', '找到的書裡夾著一張寫著「謝謝」的便條。'], ex: 'smile' }
            ] }
        ] },

      /* ── 二樓閱覽廳 ── */
      { id: 'reading', n: '二樓閱覽廳', desc: '圓窗底下是一張張長桌，翻書聲像在下小雨；靠牆有一台咖啡機，杯子一律要加蓋。', w: 750,
        theme: { wall: '#E8E0D0', wall2: '#B8A888', floor: 'carpet', fc: '#7A4A44', trim: '#5A3A2A', light: 'warm', deco: 'stripe' }, sign: 'READING',
        npc: [{ n: '白露・讀書會召集人', x: 608, lines: ['週三下午的讀書會，帶一本喜歡的書來就好。', '讀到好句子要唸出來，不然它會悶壞。', '黑板上的謎題是我出的，答對有掌聲。'], hours: [12, 21] }],
        objs: [
          { id: 'rd_table', n: '長閱覽桌', k: 'table', x: 70, w: 110, c: '#6A4E34', c2: '#F2D58A', code: 'LB-121', desc: '桌面刻著歷屆考生的小字：「加油」「我想回家」。',
            acts: [
              { t: '抄錄《灰線手稿》', m: 60, need: { item: { 'ac.manuscript': 1 } }, give: { 'ac.graynote': 1 }, daily: 1, flag: { ac_gray_copy: 1 }, skill: { read: 3 }, msg: ['一字一句抄完，手稿說那條灰線是「夜裡才開的路」。', '抄到最後一頁，發現作者署名只有一個「零」字。'], ex: 'think' },
              { t: '參加週三讀書會', m: 60, need: { hour: [14, 21] }, fx: { mood: 8 }, skill: { read: 2 }, msg: ['今天討論的是一本講燈塔的小說，大家都想去海邊。', '你分享的那一段，有人默默抄了下來。'], ex: 'smile' },
              { t: '攤開筆記複習', m: 30, need: { item: { 'ac.notes': 1 } }, fx: { energy: -3 }, skill: { read: 2 }, msg: ['把重點又畫了一次螢光筆。', '看第三遍的時候終於懂了。'] }
            ] },
          { id: 'rd_sofa', n: '絨布沙發', k: 'sofa', x: 200, c: '#7A3A3A', c2: '#D8B080', code: 'LB-122', desc: '坐下去會陷進去半個人，很難再站起來。',
            acts: [
              { t: '窩著讀借來的書', m: 45, need: { item: { 'ac.book': 1 } }, fx: { mood: 8, energy: 4 }, skill: { read: 2 }, msg: ['《潮汐與星圖》讀到一半，不小心笑出聲。', '書裡的守燈人和你一樣喜歡窩在角落。'] },
              { t: '閉目養神', m: 20, fx: { energy: 8 }, msg: ['只是閉一下眼睛……二十分鐘就過了。', '醒來時身上多了一條不知道誰蓋的毯子。'], ex: 'sleepy' }
            ] },
          { id: 'rd_coffee', n: '閱覽廳咖啡機', k: 'coffee', x: 320, c: '#4A3A30', c2: '#E6B35A', code: 'LB-123', desc: '只收銅板，旁邊的牌子寫著「請加蓋，書怕水」。', dirt: true,
            acts: [
              { t: '外帶一杯花草茶', m: 3, cost: 50, give: { 'ac.herbtea': 1 }, msg: ['洋甘菊加一點薄荷，蓋子蓋緊了。', '茶包的吊牌上印著一句詩。'] },
              { t: '喝一杯手沖咖啡', m: 8, cost: 40, fx: { energy: 10, mood: 4 }, msg: ['香味飄出去，隔壁桌的人抬頭看了一眼。', '慢慢喝完，剛好讀完一頁。'], ex: 'x22a' },
              { t: '清洗滴水盤', m: 10, clean: true, fx: { mood: 2 }, skill: { work: 1 }, msg: ['把咖啡渣倒掉，滴水盤洗得亮晶晶。', '順手把檯面也擦了。'] }
            ] },
          { id: 'rd_podium', n: '朗讀台', k: 'podium', x: 400, c: '#6A4A30', c2: '#C9A46A', code: 'LB-124', desc: '有一支不太靈光的小麥克風，要靠很近才收得到音。',
            acts: [
              { t: '朗讀一首詩', m: 15, fx: { mood: 5 }, skill: { act: 1, read: 1 }, msg: ['唸完最後一句，閱覽廳安靜了兩秒才有人鼓掌。', '聲音有點抖，可是唸完很痛快。'] },
              { t: '主持新書分享會', m: 60, need: { flag: 'ac_lib_return', hint: '館員只把主持棒交給有還書紀錄的人（主廳櫃檯）' }, earn: 220, daily: 1, fx: { energy: -6 }, skill: { biz: 1, act: 1 }, msg: ['你把作者介紹得比書腰還精彩。', '問答時間超時了十分鐘，沒有人想走。'], ex: 'happy' }
            ] },
          { id: 'rd_vase', n: '窗台花瓶', k: 'vase', x: 470, c: '#5A7A8A', c2: '#E8A0A0', code: 'LB-125', desc: '每週換一次花，這週是小蒼蘭。',
            acts: [
              { t: '替花換水', m: 5, fx: { mood: 3 }, skill: { garden: 1 }, msg: ['水換新的，花好像站得更直了。', '順便剪掉一小段花莖。'] },
              { t: '擺上楓葉書籤', m: 5, need: { item: { 'ac.leaf': 1 } }, take: { 'ac.leaf': 1 }, fx: { mood: 6 }, flag: { ac_lib_leafdeco: 1 }, msg: ['把楓葉靠在花瓶旁，窗台多了一點秋天。', '路過的人停下來看了一會兒。'] }
            ] },
          { id: 'rd_newbook', n: '新書展示櫃', k: 'case', x: 520, c: '#5A4632', c2: '#E8E0C8', code: 'LB-126', desc: '每個月的選書都附一張館員手寫的推薦卡。',
            acts: [
              { t: '看本月選書', m: 10, fx: { mood: 2 }, skill: { read: 1 }, msg: ['這個月的主題是「會走路的城市」。', '推薦卡上寫著：適合搭電車時讀。'] },
              { t: '寫一張推薦小卡', m: 20, skill: { read: 1, art: 1 }, flag: { ac_lib_reccard: 1 }, msg: ['你畫了一隻看書的貓當插圖。', '館員說下個月要把你的卡放進櫃子裡。'] }
            ] },
          { id: 'rd_riddle', n: '每週謎題黑板', k: 'chalkboard', x: 70, y: 36, c: '#2E4A3A', c2: '#F0E8D0', code: 'LB-127', desc: '讀書會出的題目，答對的人可以在角落畫一顆星。',
            acts: [
              { t: '挑戰本週謎題', m: 15, skill: { read: 2 }, game: { id: 'quiz', qs: [
                ['一本書最前面、列出各章頁碼的部分叫做什麼？', ['目錄', '索引', '版權頁'], 0],
                ['「成語接龍」要接前一個成語的哪個字？', ['第一個字', '最後一個字', '中間的字'], 1],
                ['圖書館書背上貼的索書號，主要用來做什麼？', ['標示價錢', '排架和找書', '記錄重量'], 1],
                ['下面哪一種屬於工具書？', ['字典', '長篇小說', '漫畫'], 0],
                ['「三顧茅廬」的故事裡，被拜訪的人是誰？', ['諸葛亮', '曹操', '孫權'], 0],
                ['寓言「龜兔賽跑」裡，最後是誰先到終點？', ['兔子', '烏龜', '同時到'], 1],
                ['「一打」鉛筆是幾枝？', ['10 枝', '12 枝', '20 枝'], 1],
                ['北半球一年之中白天最長的節氣是哪一個？', ['夏至', '冬至', '春分'], 0]
              ], pick: 4 }, msg: ['你在黑板角落畫了一顆星。', '白露說這週的題目被你破解得太快了。'] },
              { t: '出一題考大家', m: 15, fx: { mood: 3 }, skill: { read: 1 }, flag: { ac_lib_riddle: 1 }, msg: ['你出的題目是：「什麼東西越借越多？」（答案：知識）', '粉筆字寫得歪歪的，但是題目很妙。'] }
            ] },
          { id: 'rd_clock', n: '閱覽廳掛鐘', k: 'clock', x: 440, y: 30, c: '#C9A46A', code: 'LB-128', desc: '走得比鐘樓慢一分鐘，大家都知道，沒有人去調。',
            acts: [
              { t: '發呆看秒針', m: 10, fx: { mood: 2, energy: 2 }, msg: ['秒針走一圈，剛好深呼吸六次。', '看著看著，眼睛休息夠了。'] },
              { t: '幫掛鐘對時', m: 3, need: { flag: 'ac_watch_sync', hint: '先把自己的錶對準：主廳的拱形窗可以對著鐘樓對錶' }, fx: { mood: 3 }, flag: { ac_lib_clock2: 1 }, msg: ['撥快一分鐘。九十年來第一次，它和鐘樓同時整點。', '白露說：「終於有人動手了。」'] }
            ] },
          { id: 'rd_curtain', n: '絨布窗簾', k: 'curtain', x: 640, y: 24, c: '#8A3A3A', c2: '#C9A46A', code: 'LB-129', desc: '西曬的時候要拉上，不然書會褪色。', states: ['拉開', '拉上'],
            acts: [
              { t: '拉動窗簾', m: 1, set: 'toggle', fx: { mood: 2 }, msg: ['光線一下子變了。', '窗簾的流蘇晃來晃去。'] },
              { t: '躲在窗簾後看夕陽', m: 15, need: { state: 1, hour: [16, 19] }, fx: { mood: 8 }, msg: ['鐘樓被染成橘紅色。', '光從窗簾縫擠進來，在地毯上畫了一條線。'], ex: 'happy' }
            ] }
        ] },

      /* ── 特藏修復室（上鎖） ── */
      { id: 'conserve', n: '特藏修復室', desc: '恆溫恆濕的小房間，檯燈下攤著等待修補的舊書。進門前請先洗手，這裡的紙比人還怕熱。', w: 630,
        theme: { wall: '#3A3440', wall2: '#2A2630', floor: 'wood', fc: '#5A4A3E', trim: '#C0A060', light: 'dim', deco: 'panel' }, sign: 'ARCHIVE',
        need: { flag: 'ac_lib_rare_ok', hint: '要先在主廳的借還書櫃檯申請珍本室閱覽（得有還書紀錄）' },
        npc: [{ n: '石川墨・古籍修復師', x: 570, lines: ['修書和修人一樣，急不得。', '和紙要撕，不要剪；撕出來的毛邊才黏得牢。', '修好的手稿可以借你去二樓抄，抄完記得送回來。'], hours: [9, 18] }],
        objs: [
          { id: 'cv_drawer', n: '修補材料抽屜', k: 'drawer', x: 60, c: '#5A4632', c2: '#C0A060', code: 'LB-141', desc: '一格放白手套，一格放和紙，一格放不知道誰的眼鏡。',
            acts: [
              { t: '領一份和紙條', m: 3, give: { 'ac.washi': 1 }, daily: 2, msg: ['薄得透光的和紙，摸起來像蟬的翅膀。', '修復師提醒：一次只領用得到的量。'] },
              { t: '戴上白手套暖手', m: 3, fx: { hygiene: 3, mood: 2 }, msg: ['手套有淡淡的肥皂味。', '戴上去之後，連翻頁都變得很慎重。'] }
            ] },
          { id: 'cv_bench', n: '修復工作檯', k: 'workbench', x: 130, c: '#6A5240', c2: '#E8D8B8', code: 'LB-142', desc: '檯面鋪著吸水紙，旁邊是骨刀、鑷子和一小碗漿糊。', states: ['空檯', '攤平殘頁', '修補完成'],
            acts: [
              { t: '攤平手稿殘頁', m: 15, need: { state: 0, item: { 'ac.fragment': 1 } }, take: { 'ac.fragment': 1 }, set: 1, skill: { craft: 1 }, msg: ['用噴霧讓紙慢慢放鬆，皺摺一點一點消失。', '殘頁攤開後，背面還有一行鉛筆字。'] },
              { t: '用和紙修補缺角', m: 40, need: { state: 1, item: { 'ac.washi': 1 } }, take: { 'ac.washi': 1 }, set: 2, flag: { ac_lib_restored: 1 }, skill: { craft: 3 }, game: { id: 'puzzle', title: '拼回殘頁' }, msg: ['缺角補上了，灰線又連成一條。', '修復師看了很久，說：「可以出師了。」'], ex: 'think' },
              { t: '裝訂成冊', m: 20, need: { state: 2, item: { 'ac.washi': 1 } }, take: { 'ac.washi': 1 }, set: 0, give: { 'ac.manuscript': 1 }, skill: { craft: 1 }, msg: ['用和紙條做書脊，一本薄薄的《灰線手稿》完成了。', '線裝的結打了三次才滿意。'], ex: 'happy' }
            ] },
          { id: 'cv_tools', n: '修復工具牆', k: 'toolwall', x: 134, y: 40, c: '#4A3E36', c2: '#C0A060', code: 'LB-143', desc: '骨刀、排筆、鑷子，每一樣都有自己的剪影位置。',
            acts: [
              { t: '認識修復工具', m: 10, skill: { craft: 1 }, msg: ['骨刀是用來壓摺痕的，不是拿來切東西的。', '排筆的毛軟得像貓的尾巴。'] },
              { t: '把工具放回剪影', m: 10, fx: { mood: 3 }, skill: { work: 1 }, msg: ['每一把都回到自己的影子上。', '少了一支鑷子——原來在你口袋裡。'] }
            ] },
          { id: 'cv_case', n: '恆溫特藏櫃', k: 'case', x: 245, c: '#3A2A22', c2: '#D8C8A0', code: 'LB-144', desc: '溫度二十度、濕度五十五，比任何人的房間都舒服。',
            acts: [
              { t: '欣賞手抄本', m: 15, fx: { mood: 3 }, skill: { read: 1, art: 1 }, msg: ['每一頁的開頭字母都畫著小花。', '抄書的人在頁邊畫了一隻打哈欠的狗。'] },
              { t: '把手稿收入特藏', m: 10, need: { item: { 'ac.manuscript': 1 }, flag: 'ac_gray_copy', hint: '先帶著手稿到二樓閱覽廳抄一份留底' }, take: { 'ac.manuscript': 1 }, earn: 400, daily: 1, fx: { mood: 10 }, flag: { ac_lib_donated: 1 }, msg: ['館方把它編了號，還致贈一筆修復謝禮。', '標籤上寫著你的名字：修復者。'], ex: 'happy' }
            ] },
          { id: 'cv_map', n: '海堤舊地圖複製品', k: 'map', x: 238, y: 44, c: '#C8B890', c2: '#6A5A4A', code: 'LB-145', desc: '珍本室那張古地圖的複製品，可以盡量靠近看。',
            acts: [
              { t: '臨摹海岸線', m: 30, skill: { art: 2 }, msg: ['海岸線彎彎曲曲，畫到手痠。', '畫完才發現，現在的海堤比地圖上多出一大段。'] },
              { t: '比對地圖上的「0」', m: 15, need: { flag: 'ac_lib_oldmap', hint: '先在主廳珍本室閱覽過原版古地圖' }, skill: { read: 1 }, flag: { ac_gray_zero: 1 }, msg: ['「0」的位置，剛好在現在海堤站的正下方。', '用放大鏡看，「0」旁邊還有一個小小的鐘的符號。'], ex: 'think' }
            ] },
          { id: 'cv_safe', n: '藏書票保險櫃', k: 'safe', x: 340, c: '#3A3A44', c2: '#C0A060', code: 'LB-146', desc: '轉盤上不是數字，而是四個季節。', states: ['鎖著', '打開'],
            acts: [
              { t: '轉出四季密語', m: 10, need: { state: 0, flag: 'ac_lib_oldpaper', hint: '密語好像印在書庫的舊校刊裡' }, set: 1, skill: { read: 1 }, game: { id: 'simon', pads: ['春', '夏', '秋', '冬'], rounds: 4 }, msg: ['「喀」的一聲，櫃門彈開了。', '轉盤轉到最後一格時，裡面傳來小小的鈴聲。'] },
              { t: '看創校藏書票', m: 10, need: { state: 1 }, fx: { mood: 4 }, skill: { art: 1 }, msg: ['藏書票上是一座鐘樓，和一條通往海邊的灰色鐵軌。', '九十年前的版畫，墨色還很新。'] },
              { t: '鎖回保險櫃', m: 1, need: { state: 1 }, set: 0, msg: ['轉盤打亂，密語藏回去了。', '櫃門關上的聲音很厚實。'] }
            ] },
          { id: 'cv_sink', n: '漿糊調製槽', k: 'sink', x: 400, c: '#8A9AA0', c2: '#E8E0D0', code: 'LB-147', desc: '修書用的小麥漿糊都在這裡煮，聞起來像粥。', dirt: true,
            acts: [
              { t: '煮一鍋小麥漿糊', m: 15, skill: { craft: 1, cook: 1 }, msg: ['一直攪到透明，不能有顆粒。', '修復師說這鍋的濃度剛剛好。'] },
              { t: '刷洗水槽', m: 15, clean: true, fx: { hygiene: -2, mood: 3 }, msg: ['乾掉的漿糊泡軟了才刷得掉。', '水槽洗好，連水龍頭都擦亮了。'] }
            ] },
          { id: 'cv_scan', n: '數位掃描台', k: 'desk', x: 475, c: '#4A4450', c2: '#9FD3E8', code: 'LB-148', desc: '掃一頁要三分鐘，因為光太強紙會不舒服。',
            acts: [
              { t: '掃描古地圖建檔', m: 30, need: { flag: 'ac_lib_oldmap', hint: '先在主廳珍本室閱覽過原版古地圖' }, skill: { photo: 1, code: 1 }, flag: { ac_lib_scan: 1 }, msg: ['放大一千倍之後，灰線上出現了一排小點——是車站。', '檔案存好，以後不用再翻動原件了。'] },
              { t: '幫忙建檔打工', m: 90, earn: 240, daily: 1, fx: { energy: -8 }, skill: { work: 2 }, msg: ['今天掃了三十頁，每一頁都編好號。', '眼睛有點花，但是看到資料夾排整齊很滿足。'] }
            ] }
        ] }
    ],

    clock: [
      /* ── 鐘樓底層社團小屋 ── */
      { id: 'clubhut', n: '鐘樓底層社團小屋', desc: '鐘樓一樓的紅磚小房間，被觀星社和灰線研究會一人一半佔領，牆上釘滿星圖和舊車票。', w: 710,
        theme: { wall: '#7A4A3A', wall2: '#5A342A', floor: 'wood', fc: '#8A6A4A', trim: '#E8D8A8', light: 'warm', deco: 'brick' }, sign: 'CLUB ROOM',
        npc: [
          { n: '米亞・觀星社社員', x: 342, lines: ['入社很簡單：先去公告板看招募，再來這張桌子簽名。', '星座盤借了要還喔，上次有人拿去墊泡麵。', '教室大樓的屋頂天台，是全校光害最少的地方。'], hours: [12, 23] },
          { n: '阿澈・灰線研究會會長', x: 438, lines: ['你也聽過那條地圖上沒有的灰色路線嗎？', '我們不是怪人，我們只是比較喜歡舊車站。', '要是你找到任何手稿、地圖、車票，拜託一定要給我看。'], hours: [13, 22] }
        ],
        objs: [
          { id: 'ch_desk', n: '觀星社報名桌', k: 'desk', x: 60, c: '#5A4A6A', c2: '#F0E080', code: 'CT-101', desc: '桌上有一本入社名冊，封面貼滿夜光星星貼紙。',
            acts: [
              { t: '加入觀星社', m: 10, need: { flag: 'ac_club_seen', hint: '先去廣場的社團公告板看看招募' }, fx: { mood: 5 }, flag: { ac_astro_member: 1 }, msg: ['在名冊上簽了名，拿到一張手繪社員證。', '米亞說：「歡迎，你是第四十二號社員。」'], ex: 'happy' },
              { t: '繳交觀星紀錄', m: 10, need: { item: { 'ac.starlog': 1 } }, take: { 'ac.starlog': 1 }, earn: 120, daily: 1, skill: { read: 1 }, flag: { ac_astro_log: 1 }, msg: ['紀錄被收進社刊資料夾，社費補助你一點車馬費。', '米亞在你的紀錄上蓋了一顆星星章。'], ex: 'smile' }
            ] },
          { id: 'ch_starmap', n: '四季星圖', k: 'map', x: 60, y: 40, c: '#1E2A4A', c2: '#F0E080', code: 'CT-102', desc: '用夜光顏料畫的，關燈之後整面牆都是星星。',
            acts: [
              { t: '認今晚的星座', m: 15, skill: { read: 1 }, fx: { mood: 3 }, msg: ['這個季節最好找的是獵戶座的三顆腰帶星。', '順著勺口多找五倍的距離，就是北極星。'] },
              { t: '貼上今晚的月相', m: 5, need: { flag: 'ac_astro_member', hint: '這是社員的值日工作，先加入觀星社' }, fx: { mood: 3 }, skill: { art: 1 }, msg: ['把月亮磁鐵換成今天的形狀。', '今天是上弦月，像一塊切一半的餅。'] }
            ] },
          { id: 'ch_gear', n: '觀星器材櫃', k: 'cabinet', x: 160, c: '#4A3A5A', c2: '#C8B8E0', code: 'CT-103', desc: '星座盤、紅光手電筒和一堆驅蚊貼片。', states: ['鎖著', '打開'],
            acts: [
              { t: '用社員證開櫃', m: 2, need: { state: 0, flag: 'ac_astro_member', hint: '要有觀星社社員證（先在報名桌入社）' }, set: 1, msg: ['鑰匙藏在社員證的夾層裡。', '櫃門一開，掉出一包沒吃完的餅乾。'] },
              { t: '借出星座盤', m: 5, need: { state: 1 }, give: { 'ac.planisphere': 1 }, daily: 1, msg: ['轉一轉，就知道今晚幾點會看到哪些星星。', '登記簿上寫下：借星座盤一個，用完歸還。'] },
              { t: '鎖好器材櫃', m: 2, need: { state: 1 }, set: 0, msg: ['餅乾也一起鎖回去了。', '鑰匙放回夾層。'] }
            ] },
          { id: 'ch_sofa', n: '撿來的舊沙發', k: 'sofa', x: 240, c: '#8A5A3A', c2: '#E8D8A8', code: 'CT-104', desc: '彈簧有點凸，坐對位置的話非常舒服。',
            acts: [
              { t: '聽社員講星星的故事', m: 30, fx: { mood: 8 }, skill: { read: 1 }, msg: ['原來每一顆星的光，都是很久以前出發的。', '講到流星雨的時候，大家都安靜了。'] },
              { t: '窩著打盹', m: 30, fx: { energy: 10 }, msg: ['頭頂的鐘「喀、喀」地走，像搖籃。', '夢到自己坐上了一班沒有終點的電車。'], ex: 'sleepy' },
              { t: '秀出敲鐘人紀念卡', m: 10, need: { item: { 'ac.bellcard': 1 } }, fx: { mood: 8 }, flag: { ac_bell_show: 1 }, msg: ['兩個社團的人都圍過來：「你真的上去敲了？！」', '米亞把卡片翻來翻去，說鋼印比社員證的還帥。'], ex: 'laugh' }
            ] },
          { id: 'ch_table', n: '灰線研究會長桌', k: 'table', x: 360, c: '#5A5A5A', c2: '#D8D0C0', code: 'CT-105', desc: '桌上攤著好幾張用膠帶黏起來的舊路線圖。',
            acts: [
              { t: '聽會長講零號車站', m: 20, fx: { mood: 5 }, flag: { ac_gray_story: 1 }, msg: ['「海堤底下有一座沒開過的車站。」會長講得像真的一樣。', '聽完之後，你開始注意地圖上的每一條灰線。'] },
              { t: '交出手稿抄錄本', m: 15, need: { item: { 'ac.graynote': 1 } }, take: { 'ac.graynote': 1 }, fx: { mood: 10 }, skill: { read: 2 }, flag: { ac_gray_member: 1 }, msg: ['會長翻了三頁就站了起來：「你從今天起是榮譽會員！」', '抄錄本被慎重地放進鐵盒，全會傳閱。'], ex: 'laugh' },
              { t: '拼湊舊路線圖', m: 30, need: { flag: 'ac_gray_member', hint: '這是會員才能碰的資料：先把手稿抄錄本交給會長' }, skill: { read: 2 }, flag: { ac_gray_route: 1 }, game: { id: 'puzzle', title: '灰線路線圖' }, msg: ['九張碎片拼起來，灰線從鐘樓底下一路通到海堤。', '拼好的瞬間，全會的人都湊了過來。'], ex: 'think' }
            ] },
          { id: 'ch_cork', n: '舊車票留言板', k: 'cork', x: 360, y: 40, c: '#A07A4A', c2: '#F0E8D0', code: 'CT-106', desc: '會員蒐集來的舊車票，有幾張的站名已經查不到了。',
            acts: [
              { t: '讀舊車票', m: 10, skill: { read: 1 }, msg: ['有一張的起站印著「鐘樓前」，迄站被剪票孔打掉了。', '最舊的一張是硬紙板做的，比你的手掌還厚。'] },
              { t: '釘上你的發現', m: 10, need: { flag: 'ac_gray_route', hint: '先在長桌把舊路線圖拼出來' }, fx: { mood: 8 }, skill: { biz: 1 }, flag: { ac_gray_pinned: 1 }, msg: ['你用紅線把鐘樓和海堤連了起來。', '留言板正中央，現在是你的那張路線圖。'], ex: 'happy' }
            ] },
          { id: 'ch_pot', n: '社辦共用鍋', k: 'pot', x: 460, c: '#6A6A70', c2: '#E8A040', code: 'CT-107', desc: '兩個社團唯一有共識的東西：冬天要煮熱可可。',
            acts: [
              { t: '煮熱可可請大家', m: 20, cost: 60, fx: { mood: 10, hunger: 6 }, skill: { cook: 1 }, msg: ['一人一杯，連平常吵架的兩個社長都安靜了。', '有人在可可上面加了棉花糖。'], ex: 'x22a' },
              { t: '把雞蛋糕分著吃', m: 10, need: { item: { 'ac.eggcake': 1 } }, take: { 'ac.eggcake': 1 }, fx: { hunger: 8, mood: 10 }, msg: ['六個雞蛋糕，五個人，最後一個猜拳決定。', '鐘樓造型的雞蛋糕，在鐘樓裡吃特別對味。'], ex: 'laugh' }
            ] },
          { id: 'ch_crate', n: '二手望遠鏡零件箱', k: 'crate', x: 530, txt: 'STAR', c: '#6A5A3A', c2: '#F0E080', code: 'CT-108', desc: '校友捐的舊零件，湊一湊還能再組出一支。',
            acts: [
              { t: '幫忙擦鏡片', m: 20, fx: { mood: 2 }, skill: { craft: 1, work: 1 }, msg: ['要用畫圓的方式，從中心往外擦。', '擦完對著燈看，一點指紋都沒有。'] },
              { t: '組裝尋星鏡', m: 30, need: { flag: 'ac_astro_member', hint: '零件是社產，先加入觀星社' }, skill: { craft: 2 }, flag: { ac_astro_scope: 1 }, msg: ['鎖上最後一顆螺絲，十字線對準了窗外的路燈。', '米亞說這支以後就叫「四十二號」。'] }
            ] },
          { id: 'ch_stairs', n: '往機械室的螺旋梯', k: 'stairs', x: 600, c: '#6A4A3A', c2: '#C8A050', code: 'CT-109', desc: '一共八十八階，越往上齒輪聲越清楚。',
            acts: [
              { t: '數著階梯往上爬', m: 10, fx: { energy: -4 }, skill: { sport: 1 }, msg: ['數到五十幾就亂掉了，只好重數。', '八十八階，腿有點抖。'] },
              { t: '坐在樓梯口聽齒輪聲', m: 10, fx: { mood: 4 }, msg: ['喀、喀、喀。整座塔像一個很大的節拍器。', '聽久了，連心跳都跟上了。'] }
            ] }
        ] },

      /* ── 鐘樓機械室 ── */
      { id: 'gears', n: '鐘樓機械室', desc: '巨大的黃銅齒輪慢慢咬合，每一下「喀」都準得像心跳；空氣裡是機油和舊木頭的味道。', w: 610,
        theme: { wall: '#4A3A30', wall2: '#33281F', floor: 'metal', fc: '#5A5048', trim: '#C8A050', light: 'dim', deco: 'brick' }, sign: 'GEAR ROOM',
        npc: [{ n: '阿鐸・鐘錶學徒', x: 550, lines: ['師父說，鐘不怕舊，只怕沒人理它。', '機芯要照順序來：先擦、再上油、最後才校準。', '校準前記得先把自己的錶對好，不然越校越歪。'], hours: [9, 18] }],
        objs: [
          { id: 'gr_bench', n: '鐘錶工作檯', k: 'workbench', x: 60, c: '#5A4A3A', c2: '#C8A050', code: 'CT-121', desc: '放大鏡、鑷子，還有一只拆開的懷錶。',
            acts: [
              { t: '修理一只懷錶', m: 40, fx: { energy: -4 }, skill: { craft: 2 }, msg: ['把比米粒還小的螺絲鎖回去，秒針動了。', '闔上錶蓋的「嗒」一聲，很有成就感。'], ex: 'think' },
              { t: '保養打工', m: 90, earn: 260, daily: 1, fx: { energy: -10 }, skill: { craft: 1, work: 2 }, msg: ['擦了一下午的黃銅，手指都是金屬味。', '阿鐸說你擦過的齒輪可以當鏡子照。'] }
            ] },
          { id: 'gr_tools', n: '機械室工具牆', k: 'toolwall', x: 64, y: 40, c: '#3A2E26', c2: '#C8A050', code: 'CT-122', desc: '最大的那把扳手，比你的手臂還長。',
            acts: [
              { t: '借一罐鐘錶油', m: 3, give: { 'ac.oil': 1 }, daily: 1, msg: ['小小一罐，一次只用一滴。', '罐子上貼著：「鐘用，不可拿去炒菜。」'] },
              { t: '把工具擦過一遍', m: 15, fx: { mood: 2 }, skill: { work: 1 }, msg: ['每一把都上了薄薄一層防鏽油。', '掛回去的時候排得整整齊齊。'] }
            ] },
          { id: 'gr_core', n: '大鐘機芯', k: 'case', x: 170, w: 100, h: 120, c: '#8A6A30', c2: '#E8D8A8', code: 'CT-123', desc: '玻璃罩裡的黃銅機芯，九十年來一秒都沒停過。', states: ['蒙塵', '擦亮了', '上好油', '校準完成'],
            acts: [
              { t: '擦去齒輪上的灰', m: 20, need: { state: 0 }, set: 1, fx: { hygiene: -3 }, skill: { work: 1 }, msg: ['用軟毛刷順著齒一顆一顆刷。', '灰塵下面的黃銅露出了原本的顏色。'] },
              { t: '替軸承上油', m: 15, need: { state: 1, item: { 'ac.oil': 1 } }, take: { 'ac.oil': 1 }, set: 2, skill: { craft: 2 }, msg: ['每個軸承一滴，多了反而黏灰塵。', '上完油，齒輪的聲音變圓潤了。'] },
              { t: '校準擒縱機構', m: 30, need: { state: 2, flag: 'ac_watch_sync', hint: '先把自己的錶對準：到圖書館的拱形窗對著鐘樓對錶' }, set: 3, skill: { craft: 3 }, flag: { ac_clock_tuned: 1 }, game: { id: 'timing', label: '校準擺輪', verb: '停！', rounds: 4, zone: 0.14, speed: 1, pass: 45 }, msg: ['擺輪的節奏和你的錶完全同步了。', '阿鐸拿碼錶測了一分鐘：誤差零秒。'], ex: 'happy' },
              { t: '蓋回玻璃罩', m: 5, need: { state: 3 }, set: 0, fx: { mood: 3 }, msg: ['保養完成。過一陣子灰塵又會回來，到時候再擦。', '玻璃罩上留下你的一個指紋，趕快擦掉。'] }
            ] },
          { id: 'gr_weight', n: '鐘錘配重', k: 'weights', x: 290, c: '#4A4A50', c2: '#8A6A30', code: 'CT-124', desc: '鐘就是靠這幾塊鐵慢慢往下掉來走的。',
            acts: [
              { t: '搖起配重上發條', m: 15, fx: { energy: -8 }, skill: { sport: 2 }, msg: ['搖了一百二十圈，配重回到最高點。', '這就是這座鐘的「充電」。'] },
              { t: '估算配重還能走幾天', m: 10, skill: { read: 1 }, msg: ['照鋼索的長度算，大概還能走六天。', '算式寫了半張紙，答案和阿鐸說的一樣。'] }
            ] },
          { id: 'gr_window', n: '鐘面背後的小窗', k: 'window', x: 282, y: 44, c: '#E8D8A8', code: 'CT-125', desc: '從鐘面數字「6」的下方看出去，整個廣場都在腳下。',
            acts: [
              { t: '從指針縫看廣場', m: 10, fx: { mood: 5 }, msg: ['雞蛋糕推車前面排了一小段隊。', '長椅上有人在看書，完全沒發現你。'] },
              { t: '拍一張逆光的鐘面', m: 10, skill: { photo: 2 }, msg: ['反過來的羅馬數字，像另一個世界的時間。', '指針的影子剛好落在你的手上。'] }
            ] },
          { id: 'gr_ladder', n: '檢修梯', k: 'ladder', x: 375, c: '#6A5A4A', code: 'CT-126', desc: '通往鐘面背後的檢修平台。',
            acts: [
              { t: '爬上檢修平台', m: 10, fx: { energy: -3, mood: 5 }, msg: ['巨大的分針就在你頭上慢慢移動。', '平台的木板會吱吱叫，但是很穩。'] },
              { t: '擦鐘面玻璃', m: 20, fx: { energy: -4, hygiene: -2 }, skill: { work: 1 }, msg: ['鴿子留下的「紀念品」全部清掉了。', '擦完之後，廣場上的人看時間應該清楚多了。'] }
            ] },
          { id: 'gr_drawer', n: '零件抽屜', k: 'drawer', x: 422, c: '#5A4A3A', c2: '#C8A050', code: 'CT-127', desc: '每一格都貼著手寫標籤，有些字已經褪到看不清。',
            acts: [
              { t: '把齒輪照大小排好', m: 15, fx: { mood: 3 }, skill: { craft: 1 }, msg: ['從指甲大到手掌大，排成一條金色的樓梯。', '排到最後多出一顆，不知道是哪裡掉下來的。'] },
              { t: '重寫褪色的標籤', m: 10, skill: { work: 1, art: 1 }, msg: ['用鋼筆一格一格寫清楚。', '阿鐸說你的字比師父的好認。'] }
            ] },
          { id: 'gr_log', n: '保養日誌台', k: 'podium', x: 492, c: '#6A4A30', c2: '#E8D8A8', code: 'CT-128', desc: '厚厚一本，從落成那天寫到昨天。',
            acts: [
              { t: '讀九十年的保養紀錄', m: 25, skill: { read: 2 }, flag: { ac_clock_log: 1 }, msg: ['有一頁寫著：「颱風天，鐘照走。」', '每一任守護人的字跡都不一樣，但是每天都有人簽名。'] },
              { t: '簽下今天的保養紀錄', m: 5, need: { flag: 'ac_clock_tuned', hint: '要親手把機芯校準完成，才有資格簽名' }, fx: { mood: 6 }, flag: { ac_clock_signed: 1 }, msg: ['「擦拭、上油、校準，誤差零秒。」你在後面簽上名字。', '你的名字現在排在九十年的紀錄最後一行。'], ex: 'smile' }
            ] }
        ] },

      /* ── 鐘室頂樓（上鎖） ── */
      { id: 'belfry', n: '鐘室頂樓', desc: '青銅大鐘就掛在頭頂，四面拱窗灌進來的風帶著海的味道；整座新霓市在腳下像一張會發光的地圖。', w: 630,
        theme: { wall: '#8A5A48', wall2: '#6A4234', floor: 'wood', fc: '#7A5A40', trim: '#E8D8A8', light: 'warm', deco: 'brick' }, sign: 'BELFRY',
        need: { flag: 'ac_clock_top', hint: '白天先在廣場的紅磚鐘樓「登上鐘樓頂」一次，梁伯才會把鑰匙借你' },
        npc: [{ n: '阿澄・攝影社社員', x: 330, lines: ['這裡的夕陽，我拍了三年還沒拍膩。', '敲鐘的時候記得張開嘴巴，耳朵比較不會嗡嗡叫。', '縮時要拍滿半小時才好看，急不得。'], hours: [15, 20] }],
        objs: [
          { id: 'bf_scope', n: '投幣望遠鏡', k: 'telescope', x: 90, c: '#4A5A6A', c2: '#C8A050', code: 'CT-141', desc: '十塊錢看三分鐘，時間到會「喀」一聲變黑。',
            acts: [
              { t: '眺望海堤燈塔', m: 10, cost: 10, fx: { mood: 8 }, msg: ['燈塔的光掃過來的時候，你下意識地揮了揮手。', '看到一艘很小的船，正要進港。'], ex: 'happy' },
              { t: '找自己住的那條街', m: 10, cost: 10, fx: { mood: 5 }, skill: { photo: 1 }, msg: ['找到了！屋頂的顏色從上面看不太一樣。', '找了半天，原來被一棵樹擋住。'] }
            ] },
          { id: 'bf_window', n: '東面拱窗', k: 'window', x: 155, y: 40, c: '#BFE0F0', code: 'CT-142', desc: '沒有玻璃，風直接吹進來。',
            acts: [
              { t: '吹吹風', m: 5, fx: { mood: 4, energy: 2 }, msg: ['風裡有鹹鹹的海味。', '頭髮全亂了，可是很舒服。'] },
              { t: '看清晨的港口', m: 15, need: { hour: [5, 10] }, fx: { mood: 12 }, msg: ['太陽從貨櫃吊臂中間升起來。', '第一班渡輪劃開金色的水面。'], ex: 'happy' }
            ] },
          { id: 'bf_bench', n: '守鐘人長椅', k: 'bench', x: 160, c: '#6A4A30', code: 'CT-143', desc: '椅背上刻著歷任守護人的名字。',
            acts: [
              { t: '坐著等整點', m: 20, fx: { mood: 6, energy: 4 }, msg: ['整點前一分鐘，機械室傳來一陣準備的聲音。', '等待的時候，時間過得特別清楚。'] },
              { t: '寫一張敲鐘人紀念卡', m: 10, need: { flag: 'ac_clock_signed', hint: '先在機械室的保養日誌上簽過名' }, give: { 'ac.bellcard': 1 }, daily: 1, fx: { mood: 6 }, msg: ['卡片上蓋了鐘樓的鋼印，日期是今天。', '你在背面寫下：這座鐘今天是我顧的。'], ex: 'smile' }
            ] },
          { id: 'bf_cage', n: '鴿舍', k: 'birdcage', x: 270, c: '#8A7A6A', c2: '#E8E0D0', code: 'CT-144', desc: '廣場那群鴿子晚上都回這裡睡。',
            acts: [
              { t: '幫鴿子換水', m: 10, fx: { mood: 4 }, skill: { work: 1 }, msg: ['一隻灰鴿站在你的手腕上監工。', '水盆刷乾淨，鴿子們馬上排隊喝。'] },
              { t: '撕菠蘿麵包餵鴿子', m: 10, need: { item: { 'ac.melonbread': 1 } }, take: { 'ac.melonbread': 1 }, fx: { mood: 10 }, msg: ['最胖的那隻果然也住在這裡。', '麵包屑撒出去，翅膀聲像一陣掌聲。'], ex: 'laugh' }
            ] },
          { id: 'bf_bell', n: '青銅大鐘', k: 'lantern', x: 450, y: 14, w: 40, h: 60, c: '#6A8A70', c2: '#C8A050', code: 'CT-145', desc: '鐘身鑄著一行字：「願此聲所及，皆得安眠。」',
            acts: [
              { t: '輕輕摸一下鐘身', m: 3, fx: { mood: 4 }, msg: ['冰涼的青銅，還留著上一次敲響的微微震動。', '指尖沾了一點銅綠。'] },
              { t: '擦亮鐘上的銘文', m: 20, fx: { mood: 3 }, skill: { work: 1 }, flag: { ac_bell_text: 1 }, msg: ['銘文一個字一個字亮了起來。', '擦到最後才發現，鐘的內側也刻著一個小小的「0」。'] },
              { t: '敲奏整點旋律', m: 20, need: { flag: 'ac_clock_tuned', hint: '機械室的大鐘機芯要先校準完成' }, earn: 180, daily: 1, skill: { music: 2 }, game: { id: 'simon', pads: ['大鐘', '中鐘', '小鐘', '鈴'], rounds: 5 }, msg: ['那段很老的旋律，今天是你敲的。整座城都聽見了。', '最後一個音飄向海堤，梁伯在廣場上對你豎起大拇指。'], ex: 'laugh' }
            ] },
          { id: 'bf_camera', n: '縮時攝影機', k: 'camera', x: 370, c: '#3A3A44', c2: '#E04A4A', code: 'CT-146', desc: '攝影社長期架在這裡，拍城市從白天變成霓虹。', states: ['待機', '縮時拍攝中'],
            acts: [
              { t: '開始拍夕陽縮時', m: 30, need: { state: 0, hour: [16, 19] }, set: 1, fx: { mood: 6 }, skill: { photo: 2 }, msg: ['每十秒一張，天空慢慢從藍變成橘。', '路燈一盞一盞亮起來，全部被拍進去了。'] },
              { t: '收回記憶卡', m: 5, need: { state: 1 }, set: 0, skill: { photo: 1 }, flag: { ac_bell_timelapse: 1 }, msg: ['三十分鐘濃縮成十秒，霓虹像花一樣開。', '阿澄說這段可以放進攝影社的年度影片。'] }
            ] },
          { id: 'bf_crate', n: '鐘槌木箱', k: 'crate', x: 430, txt: 'BELL', c: '#6A4A30', c2: '#E8D8A8', code: 'CT-147', desc: '備用的鐘槌和一疊手抄的鐘譜。',
            acts: [
              { t: '保養鐘槌', m: 15, skill: { craft: 1 }, msg: ['替槌頭換上新的皮墊，聲音才不會刺耳。', '握柄上了蠟，握起來很順手。'] },
              { t: '照鐘譜練節奏', m: 15, skill: { music: 2 }, game: { id: 'rhythm', bpm: 84, len: 20, lanes: 3, title: '整點旋律' }, msg: ['在木箱上敲出了整段旋律，一拍都沒掉。', '練到一半，鴿子在旁邊跟著點頭。'] }
            ] },
          { id: 'bf_fence', n: '拱窗欄杆', k: 'fence', x: 500, c: '#5A4A40', code: 'CT-148', desc: '鐵欄杆被海風吹得有點鏽，但是很牢。',
            acts: [
              { t: '靠著欄杆看夜景', m: 15, need: { hour: [18, 24] }, fx: { mood: 10 }, msg: ['霓虹燈一區一區亮起來，像有人在替城市上色。', '遠處的摩天輪慢慢轉，倒影落在港裡。'], ex: 'happy' },
              { t: '替欄杆除鏽補漆', m: 30, fx: { energy: -5, hygiene: -3 }, skill: { craft: 1, work: 1 }, msg: ['砂紙磨完再刷一層黑漆，欄杆又精神了。', '手上沾了漆，三天才洗得掉。'] }
            ] }
        ] }
    ]
  }
});

/* ══ 青葉大學教室、音樂教室 ══ */
(window.NEON_PACKS = window.NEON_PACKS || []).push({
  did: 'academy',
  items: {
    'ac.crystal': { n: '明礬結晶' },
    'ac.mint': { n: '屋頂薄荷葉' },
    'ac.score': { n: '手寫樂譜《鐘樓下》' },
    'ac.demotape': { n: '《鐘樓下》試聽帶' }
  },
  rooms: {
    classroom: [
      /* ── 理化實驗室 ── */
      { id: 'lab', n: '理化實驗室', desc: '黑色實驗桌一排排，空氣裡有淡淡的酒精味；窗邊的骨骼模型不知道被誰戴上了毛帽。', w: 670,
        theme: { wall: '#E4ECEC', wall2: '#7A9AA0', floor: 'tile', fc: '#C8D4D4', trim: '#3A5A60', light: 'cool', deco: 'tile' }, sign: 'SCIENCE LAB',
        npc: [{ n: '賴博文・實驗課助教', x: 326, lines: ['進實驗室三件事：護目鏡、實驗衣、長頭髮綁起來。', '結晶要等，今天配好溶液，明天再來收。', '結晶交給我檢查過，申請獎學金的時候我幫你簽名。'], hours: [9, 18] }],
        objs: [
          { id: 'lab_coat', n: '實驗衣櫃', k: 'locker', x: 54, c: '#B8C8CC', c2: '#F4F8F8', code: 'CR-101', desc: '白袍一件件掛好，口袋裡偶爾會找到上一個人的原子筆。', states: ['便服', '穿好實驗衣'],
            acts: [
              { t: '穿上實驗衣和護目鏡', m: 3, need: { state: 0 }, set: 1, fx: { hygiene: 2, mood: 2 }, msg: ['袖子有點長，捲兩摺剛好。', '護目鏡一戴，整個人看起來聰明了三成。'] },
              { t: '脫下實驗衣掛好', m: 2, need: { state: 1 }, set: 0, msg: ['白袍掛回原位，口袋檢查過了，沒有試管。', '護目鏡在臉上留了一圈印子。'] },
              { t: '幫忙摺洗好的實驗衣', m: 15, fx: { mood: 2 }, skill: { work: 1 }, msg: ['摺了二十件，每件領子都對齊。', '有一件的口袋上用麥克筆寫著「不要再燒焦了」。'] }
            ] },
          { id: 'lab_bench', n: '實驗桌', k: 'workbench', x: 134, c: '#2E3A3E', c2: '#C8E0E8', code: 'CR-102', desc: '耐酸鹼的黑色桌面，上面有一圈洗不掉的燒杯印。', states: ['空桌', '溶液配好了', '結晶長出來了'],
            acts: [
              { t: '配製明礬溶液', m: 25, need: { state: 0, flag: 'ac_audit', hint: '實驗課只開給旁聽生：先在主廳的課程公告欄報名旁聽' }, set: 1, skill: { read: 2 }, game: { id: 'craft', steps: [['溶質', ['明礬', '食鹽', '砂糖']], ['水溫', ['冷水', '溫水', '熱水']], ['攪拌', ['不攪拌', '輕輕攪', '用力攪']]], order: true, name: '飽和溶液' }, msg: ['溶液配好了，綁一條棉線垂進燒杯裡。', '助教看了一眼：「濃度可以，放著等吧。」'] },
              { t: '蓋上紙、靜置等結晶', m: 10, need: { state: 1 }, set: 2, daily: 1, skill: { read: 1 }, msg: ['燒杯移到不會被碰到的角落，貼上你的名字。', '什麼都不做，就是這個步驟最難的地方。'] },
              { t: '收成明礬結晶', m: 10, need: { state: 2 }, set: 0, give: { 'ac.crystal': 1 }, daily: 1, fx: { mood: 8 }, msg: ['棉線上掛著一顆透明的八面體，像一小塊冰。', '結晶比昨天想像的還大，稜角很漂亮。'], ex: 'happy' }
            ] },
          { id: 'lab_scope', n: '顯微鏡桌', k: 'desk', x: 244, c: '#4A5A60', c2: '#E8F0E0', code: 'CR-103', desc: '一人一台，玻片盒裡有洋蔥皮和不知名的池水。',
            acts: [
              { t: '觀察洋蔥表皮細胞', m: 20, fx: { mood: 3 }, skill: { read: 2 }, msg: ['一格一格的細胞，像磚牆一樣整齊。', '調到四百倍，看到了細胞核。'] },
              { t: '畫觀察紀錄', m: 20, give: { 'ac.notes': 1 }, daily: 1, skill: { art: 1, read: 1 }, msg: ['把視野裡看到的畫成一份筆記，可以拿去課堂上報告。', '畫完才發現自己把氣泡也畫成細胞了，趕快擦掉。'] }
            ] },
          { id: 'lab_board', n: '實驗步驟白板', k: 'whiteboard', x: 240, y: 44, c: '#F4F8F8', c2: '#3A5A60', code: 'CR-104', desc: '助教每堂課前都會把步驟寫好，字很工整。',
            acts: [
              { t: '抄實驗步驟', m: 10, skill: { read: 1 }, msg: ['一、秤重。二、加熱。三、不要聞。', '第七步旁邊畫了一個骷髏頭，看來很重要。'] },
              { t: '默寫前十個元素', m: 15, fx: { energy: -2 }, skill: { read: 2 }, msg: ['氫、氦、鋰、鈹、硼、碳、氮、氧、氟、氖——全對。', '卡在第五個，偷看了一下牆上的週期表。'] }
            ] },
          { id: 'lab_sink', n: '洗滌槽', k: 'sink', x: 344, c: '#9AAAB0', c2: '#E8F0F0', code: 'CR-105', desc: '水龍頭是鵝頸式的，洗試管專用。', dirt: true,
            acts: [
              { t: '洗試管', m: 10, fx: { hygiene: 2 }, skill: { work: 1 }, msg: ['試管刷轉三圈，倒扣在架上晾乾。', '洗到第十支，動作已經很熟練。'] },
              { t: '刷洗水槽', m: 15, clean: true, fx: { hygiene: -2, mood: 3 }, msg: ['水垢刷掉了，排水口也通了。', '水槽白得像新的一樣。'] }
            ] },
          { id: 'lab_chem', n: '藥品櫃', k: 'cabinet', x: 418, c: '#6A7A80', c2: '#F0E080', code: 'CR-106', desc: '每個瓶子都貼著標籤，拿之前先讀兩遍。',
            acts: [
              { t: '讀實驗室安全守則', m: 10, skill: { read: 1 }, flag: { ac_lab_safe: 1 }, msg: ['第一條：不確定的事，先問助教。', '最後一條：實驗室裡不可以吃東西，包括「只是一口」。'] },
              { t: '核對藥品清單', m: 15, need: { flag: 'ac_lab_safe', hint: '先把安全守則讀過一遍' }, fx: { mood: 2 }, skill: { work: 1, read: 1 }, msg: ['一瓶一瓶對過，數量都對。', '發現一瓶快過期的，登記給助教了。'] }
            ] },
          { id: 'lab_ta', n: '助教桌', k: 'desk', x: 498, c: '#5A6A60', c2: '#D8E8D0', code: 'CR-107', desc: '桌上疊著待改的報告，最上面那本得了「甲上」。',
            acts: [
              { t: '問助教問題', m: 15, skill: { read: 1 }, msg: ['一個問題，助教講了三種解法。', '原來卡住的地方只是單位沒換算。'] },
              { t: '繳交明礬結晶', m: 10, need: { item: { 'ac.crystal': 1 } }, take: { 'ac.crystal': 1 }, fx: { mood: 8 }, skill: { read: 2 }, flag: { ac_lab_done: 1 }, msg: ['助教用尺量了量：「晶形完整，實驗課過關。」', '你的結晶被放進展示盒，旁邊貼上名字。'], ex: 'happy' },
              { t: '用成績單申請獎學金', m: 15, need: { item: { 'ac.transcript': 1 }, flag: 'ac_lab_done', hint: '實驗課要先過關：把明礬結晶交給助教檢查' }, take: { 'ac.transcript': 1 }, earn: 400, daily: 1, flag: { ac_scholar: 1 }, msg: ['筆試加實驗都過了，助教在申請表上簽了名，獎學金當場發下來。', '「讀書和動手都行的人不多。」助教把信封交給你。'], ex: 'laugh' }
            ] },
          { id: 'lab_bones', n: '骨骼模型「骨太郎」', k: 'mannequin', x: 600, c: '#F0E8D8', c2: '#8A9AA0', code: 'CR-108', desc: '少了一根小指，據說是畢業生帶走當紀念了。',
            acts: [
              { t: '幫骨太郎換帽子', m: 3, fx: { mood: 5 }, msg: ['今天是漁夫帽，很適合它。', '把毛帽拉低一點，看起來像在打瞌睡。'], ex: 'laugh' },
              { t: '背骨頭的名字', m: 20, skill: { read: 2 }, game: { id: 'quiz', qs: [
                ['成年人全身大約有幾塊骨頭？', ['約 106 塊', '約 206 塊', '約 306 塊'], 1],
                ['保護大腦的是哪一個部位的骨頭？', ['頭骨', '肋骨', '髖骨'], 0],
                ['人體最長的骨頭是哪一根？', ['上臂的肱骨', '大腿的股骨', '小腿的脛骨'], 1],
                ['肋骨主要保護哪些器官？', ['心臟和肺', '胃和小腸', '腎臟和膀胱'], 0],
                ['兩塊骨頭相接、可以彎曲活動的地方叫做什麼？', ['關節', '指甲', '毛孔'], 0],
                ['下面哪一種礦物質是骨骼的主要成分？', ['鈣', '碘', '鈉'], 0],
                ['脊椎位在身體的哪裡？', ['背部中央', '手掌', '膝蓋前面'], 0]
              ], pick: 4 }, msg: ['你對著骨太郎從頭點名到腳。', '骨太郎沒有說話，但是感覺它很欣慰。'] }
            ] }
        ] },

      /* ── 屋頂天台 ── */
      { id: 'roof', n: '屋頂天台', desc: '推開鐵門就是一大片天空，園藝社的栽培箱、一座籃球架和幾張躺椅擠在一起；晚上是全校最好的觀星點。', w: 750,
        theme: { floor: 'concrete', fc: '#9AA0A0', trim: '#5A6A6A', light: 'cool', outdoor: true },
        npc: [{ n: '阿棠・園藝社社員', x: 148, lines: ['薄荷超好種，播種、澆水，再等一天就能採。', '採下來的薄荷拿去語言學院的交誼廳煮茶，大家會很開心。', '下雨天記得看一下雨水桶，那是我們的澆花水。'], hours: [8, 18] }],
        objs: [
          { id: 'rf_planter', n: '園藝社栽培箱', k: 'planter', x: 60, c: '#7A5A3A', c2: '#5AA05A', code: 'CR-121', desc: '用舊課桌改的，土裡插著一支寫了「薄荷」的冰棒棍。', states: ['空箱', '剛播種', '長滿薄荷'],
            acts: [
              { t: '播薄荷種子', m: 15, cost: 15, need: { state: 0 }, set: 1, skill: { garden: 1 }, msg: ['種子小得像灰塵，撒完輕輕蓋一層土。', '冰棒棍插好，寫上今天的日期。'] },
              { t: '澆水', m: 10, need: { state: 1 }, set: 2, daily: 1, skill: { garden: 1 }, msg: ['用雨水桶的水澆，土吸得咕嚕咕嚕。', '已經聞得到一點點涼涼的味道。'] },
              { t: '採收薄荷葉', m: 10, need: { state: 2 }, set: 0, give: { 'ac.mint': 2 }, daily: 1, fx: { mood: 5 }, skill: { garden: 1 }, msg: ['摘了一大把，手指都是薄荷香。', '留下根部，阿棠說它還會再長。'], ex: 'smile' }
            ] },
          { id: 'rf_barrel', n: '雨水回收桶', k: 'barrel', x: 166, c: '#4A6A8A', c2: '#9AC0D8', code: 'CR-122', desc: '接屋簷的雨水，桶身畫著刻度。',
            acts: [
              { t: '舀水洗手', m: 3, fx: { hygiene: 5 }, msg: ['雨水冰冰的，洗完手很清爽。', '把指縫裡的土都沖掉了。'] },
              { t: '量這週的雨量', m: 5, skill: { read: 1 }, flag: { ac_roof_rain: 1 }, msg: ['水位比上週高了四格，記在本子上。', '刻度旁邊有人畫了一隻青蛙。'] }
            ] },
          { id: 'rf_scope', n: '天台望遠鏡', k: 'telescope', x: 220, c: '#3A4A6A', c2: '#C8D8E8', code: 'CR-123', desc: '觀星社寄放在這裡的，腳架用水泥塊壓著。',
            acts: [
              { t: '白天看遠方的海堤', m: 10, need: { hour: [8, 17] }, fx: { mood: 5 }, msg: ['海堤上有人在放風箏。', '燈塔白天看起來像一支白色的粉筆。'] },
              { t: '用星座盤做觀星紀錄', m: 40, need: { item: { 'ac.planisphere': 1 }, hour: [18, 21] }, give: { 'ac.starlog': 1 }, daily: 1, fx: { mood: 8 }, skill: { read: 2 }, msg: ['對著星座盤找到了三個星座，位置和亮度都記下來。', '寫紀錄的時候，一顆流星從鐘樓上方劃過。'], ex: 'happy' }
            ] },
          { id: 'rf_hoop', n: '天台籃球架', k: 'hoop', x: 290, c: '#E06A3A', c2: '#F4F4F4', code: 'CR-124', desc: '籃網只剩一半，球進了還是會「唰」一聲。',
            acts: [
              { t: '投籃練習', m: 20, fx: { energy: -6, mood: 6 }, skill: { sport: 2 }, msg: ['手感來了，連進好幾球。', '有一球彈框三次才掉進去。'] },
              { t: '三對三鬥牛', m: 40, need: { st: { energy: 20 } }, fx: { energy: -12, mood: 10 }, skill: { sport: 3 }, msg: ['最後一球是你助攻的，隊友跟你擊掌。', '輸了一分，約好明天再來。'], ex: 'laugh' }
            ] },
          { id: 'rf_deck', n: '天台躺椅', k: 'deckchair', x: 360, c: '#D8A040', c2: '#F0E8D0', code: 'CR-125', desc: '不知道誰搬上來的，從此沒有人想搬下去。',
            acts: [
              { t: '曬太陽午睡', m: 40, need: { hour: [10, 16] }, fx: { energy: 16, mood: 4 }, msg: ['用課本蓋著臉，睡得很沉。', '醒來時，手臂上有一條躺椅的格子印。'], ex: 'sleepy' },
              { t: '吃菠蘿麵包看雲', m: 15, need: { item: { 'ac.melonbread': 1 } }, take: { 'ac.melonbread': 1 }, fx: { hunger: 14, mood: 8 }, msg: ['那朵雲很像一隻兔子，另一朵像食堂的雞腿。', '麵包屑掉在衣服上，麻雀在旁邊等。'], ex: 'x22a' }
            ] },
          { id: 'rf_fence', n: '女兒牆欄杆', k: 'fence', x: 450, c: '#6A7A7A', code: 'CR-126', desc: '從這裡看出去，鐘樓剛好在正中間。',
            acts: [
              { t: '對著天空喊出煩惱', m: 5, fx: { mood: 8 }, msg: ['「期中考——我不怕你——」回音傳得好遠。', '喊完之後，樓下有人回了一句「我也是」。'], ex: 'laugh' },
              { t: '拍下鐘樓全景', m: 10, skill: { photo: 2 }, flag: { ac_roof_photo: 1 }, msg: ['鐘樓、楓樹、遠方的海，全部收進一張照片。', '等了五分鐘，等到一群鴿子飛過才按快門。'] }
            ] },
          { id: 'rf_bins', n: '屋頂回收站', k: 'bins', x: 570, c: '#4A7A5A', c2: '#E8E0C8', code: 'CR-127', desc: '打球的人留下的寶特瓶，都集中在這裡。',
            acts: [
              { t: '踩扁寶特瓶', m: 10, fx: { energy: -2, mood: 3 }, skill: { work: 1 }, msg: ['「啪！」踩扁的聲音意外地紓壓。', '一袋變成半袋。'] },
              { t: '送去回收換零錢', m: 15, earn: 50, daily: 1, skill: { work: 1 }, msg: ['三袋瓶子換了一點零錢，剛好買一罐飲料。', '回收阿伯說，你們屋頂的瓶子最乾淨。'] }
            ] },
          { id: 'rf_sign', n: '氣象觀測站立牌', k: 'sign', x: 670, txt: 'WEATHER', c: '#F4F4F4', c2: '#3A6A8A', code: 'CR-128', desc: '百葉箱裡有溫度計和濕度計，是地科課的作業。',
            acts: [
              { t: '記錄風向與氣溫', m: 10, skill: { read: 1 }, flag: { ac_roof_weather: 1 }, msg: ['東北風，二十一度，很適合晾衣服。', '風向袋今天指著海堤的方向。'] },
              { t: '整理成一份氣象筆記', m: 20, need: { flag: 'ac_roof_rain', hint: '還缺雨量資料：先去雨水回收桶量這週的雨量' }, give: { 'ac.notes': 1 }, daily: 1, skill: { read: 1 }, msg: ['氣溫、風向、雨量畫成一張圖，可以拿去課堂上報告。', '筆記的最後，你預測明天是晴天。'] }
            ] }
        ] }
    ],

    musicroom: [
      /* ── 個人琴房 ── */
      { id: 'practice', n: '個人琴房', desc: '只放得下一台直立鋼琴和一張作曲桌的小房間，門一關，全世界只剩節拍器的聲音。', w: 590,
        theme: { wall: '#4A3A54', wall2: '#33283C', floor: 'carpet', fc: '#6A4A5A', trim: '#E0B070', light: 'warm', deco: 'stripe' }, sign: 'PRACTICE',
        npc: [{ n: '黃柏鈞・作曲系學長', x: 330, lines: ['寫歌的順序：先哼旋律，再填詞，最後才謄譜。', '卡住的時候就去廣場聽鐘聲，那段旋律很有用。', '譜寫好了就拿去錄音室，放著不錄，歌會生氣。'], hours: [10, 21] }],
        objs: [
          { id: 'pr_synth', n: '電子琴', k: 'synth', x: 60, c: '#2A2A34', c2: '#E0B070', code: 'MU-101', desc: '六十一鍵，有一顆「貓叫」音色的按鈕被按到褪色。',
            acts: [
              { t: '寫一段主旋律', m: 30, skill: { music: 2 }, flag: { ac_song_melody: 1 }, game: { id: 'simon', pads: ['Do', 'Mi', 'Sol', 'La'], rounds: 4 }, msg: ['四個音繞來繞去，繞出一段會黏在腦袋裡的旋律。', '你把它取名叫《鐘樓下》。'], ex: 'think' },
              { t: '換音色亂彈', m: 10, fx: { mood: 6 }, msg: ['用貓叫音色彈了一段兒歌，像一群貓在合唱。', '管風琴音色一按下去，琴房瞬間變成教堂。'], ex: 'laugh' }
            ] },
          { id: 'pr_desk', n: '作曲桌', k: 'desk', x: 150, c: '#5A4638', c2: '#F0E8D0', code: 'MU-102', desc: '五線譜紙、削得很尖的鉛筆，和一大塊橡皮擦。',
            acts: [
              { t: '替旋律填詞', m: 40, need: { flag: 'ac_song_melody', hint: '先在電子琴上寫出主旋律' }, skill: { music: 1, read: 1 }, flag: { ac_song_lyric: 1 }, msg: ['「整點的鐘聲／替我數著／還沒說出口的話。」', '副歌改了五次，最後用回第一版。'], ex: 'think' },
              { t: '謄寫成樂譜', m: 20, need: { flag: 'ac_song_lyric', hint: '詞還沒填好：先替旋律填詞' }, give: { 'ac.score': 1 }, daily: 1, skill: { music: 1, art: 1 }, msg: ['一顆一顆音符描上去，最後在右上角簽名。', '譜面乾乾淨淨，學長看了說可以直接拿去錄。'], ex: 'smile' }
            ] },
          { id: 'pr_shelf', n: '獎盃與節拍器架', k: 'wshelf', x: 155, y: 56, c: '#6A4E34', c2: '#E0B070', code: 'MU-103', desc: '歷屆比賽的獎盃，中間夾著一台老發條節拍器。',
            acts: [
              { t: '聽學長姊的比賽錄音', m: 20, fx: { mood: 4 }, skill: { music: 1 }, msg: ['十年前的錄音，有人在結尾偷偷加了一個裝飾音。', '聽到評審的講評：「技巧很好，但要記得呼吸。」'] },
              { t: '擦亮獎盃', m: 10, fx: { mood: 3 }, skill: { work: 1 }, msg: ['獎盃底座刻著：第三名。旁邊有人用修正液寫「但最好聽」。', '擦完之後金光閃閃。'] }
            ] },
          { id: 'pr_amp', n: '練習用小音箱', k: 'amp', x: 250, c: '#2A2A2A', c2: '#E04A6A', code: 'MU-104', desc: '音量旋鈕最大只能轉到三，這是琴房的規矩。', states: ['靜音', '開聲'],
            acts: [
              { t: '開關小音箱', m: 1, set: 'toggle', fx: { mood: 1 }, msg: ['「啵」的一聲，指示燈換了顏色。', '旋鈕轉到三，不能再多了。'] },
              { t: '跟節拍器練節奏', m: 20, need: { state: 1 }, skill: { music: 2 }, game: { id: 'rhythm', bpm: 96, len: 20, lanes: 3, title: '節拍器 96' }, msg: ['一拍都沒有搶，手腕很放鬆。', '節拍器停下來之後，腦袋裡還在「答、答、答」。'] }
            ] },
          { id: 'pr_guitar', n: '古典吉他', k: 'guitar', x: 305, c: '#B8804A', c2: '#3A2A22', code: 'MU-105', desc: '尼龍弦，按起來比鋼弦溫柔。',
            acts: [
              { t: '練爬格子', m: 25, fx: { energy: -3 }, skill: { music: 2 }, msg: ['一格一格爬，指尖有點痛，但是聲音越來越乾淨。', '爬到第十二格再爬回來，剛好二十分鐘。'] },
              { t: '彈唱自己寫的歌', m: 15, need: { item: { 'ac.score': 1 } }, fx: { mood: 10 }, skill: { music: 1 }, msg: ['照著自己寫的譜彈，有一種很奇妙的感覺。', '唱到副歌，門外有人停下來聽。'], ex: 'happy' }
            ] },
          { id: 'pr_mirror', n: '姿勢鏡', k: 'mirror', x: 350, c: '#C8A060', c2: '#DCE8F0', code: 'MU-106', desc: '老師說：肩膀一聳起來，聲音就會緊。',
            acts: [
              { t: '檢查坐姿和手型', m: 10, skill: { music: 1 }, msg: ['手腕太低了，墊高一點點。', '肩膀放鬆之後，手指真的變快了。'] },
              { t: '對鏡子練台風', m: 15, fx: { mood: 3 }, skill: { act: 1 }, msg: ['練習怎麼走上台、鞠躬、坐下，不要同手同腳。', '對鏡子笑了十次，終於不像在拍證件照。'] }
            ] },
          { id: 'pr_cork', n: '練習時數表', k: 'cork', x: 368, y: 30, w: 60, h: 44, c: '#A07A4A', c2: '#F0E8D0', code: 'MU-107', desc: '每個人一排格子，練一天畫一個音符。',
            acts: [
              { t: '登記今天的練習', m: 3, daily: 1, fx: { mood: 3 }, flag: { ac_prac_log: 1 }, msg: ['在自己的那一排畫上一個八分音符。', '這一排越畫越長了。'] },
              { t: '看大家的練習紀錄', m: 5, fx: { mood: 2 }, skill: { music: 1 }, msg: ['第一名已經連續畫了四十七天。', '有人在格子裡畫了休止符，旁邊註明：感冒。'] }
            ] },
          { id: 'pr_cooler', n: '琴房飲水機', k: 'cooler', x: 410, c: '#DCE8F0', c2: '#5A8AC0', code: 'MU-108', desc: '唱歌的人只喝溫水，這是傳統。',
            acts: [
              { t: '喝溫水潤喉', m: 2, fx: { mood: 2, energy: 2 }, msg: ['溫溫的水滑下去，喉嚨舒服多了。', '一小口一小口喝，不要灌。'] },
              { t: '裝滿水壺帶走', m: 3, give: { drink: 1 }, daily: 1, msg: ['水壺裝到八分滿，蓋子轉緊。', '練習的人最不能缺的就是水。'] }
            ] },
          { id: 'pr_piano', n: '直立鋼琴', k: 'piano', x: 460, c: '#3A2A22', c2: '#F0E8D0', code: 'MU-109', desc: '中央 Do 上面那個鍵有點卡，大家都學會繞過它。',
            acts: [
              { t: '練基本指法', m: 30, fx: { energy: -4 }, skill: { music: 2 }, msg: ['同一個音型爬了十二個調。', '練到後來，手指自己會動。'] },
              { t: '彈一首搖籃曲收尾', m: 10, fx: { mood: 6, energy: 2 }, skill: { music: 1 }, msg: ['最後一個和弦慢慢放掉，琴房安靜下來。', '彈完之後，自己都有點想睡。'], ex: 'smile' }
            ] }
        ] },

      /* ── 錄音室（上鎖） ── */
      { id: 'studio', n: '錄音室', desc: '厚厚的隔音門後面，紅色的「ON AIR」燈一亮，連呼吸都要小聲。', w: 670,
        theme: { wall: '#2A2A32', wall2: '#1C1C24', floor: 'carpet', fc: '#3A3440', trim: '#E04A6A', light: 'neon', deco: 'panel' }, sign: 'ON AIR',
        need: { skill: { music: 2 }, hint: '錄音室只借給有基礎的人：音樂 Lv2 以上才能進去' },
        npc: [{ n: '郭大川・錄音師', x: 392, lines: ['第一次錄音都會緊張，多錄幾次就好。', '帶著寫好的樂譜來，我幫你錄人聲、混音，做成試聽帶。', '藍核遊戲那邊常來借錄音室，他們的貓叫都是在這裡錄的。'], hours: [10, 22] }],
        objs: [
          { id: 'sd_light', n: '錄音指示燈', k: 'neon', x: 100, y: 20, txt: 'ON AIR', c: '#E04A6A', code: 'MU-121', desc: '燈亮的時候，門外的人會自動踮腳走路。', states: ['熄燈', '錄音中'],
            acts: [
              { t: '切換指示燈', m: 1, set: 'toggle', fx: { mood: 1 }, msg: ['紅燈亮了，全場安靜。', '燈熄了，大家同時鬆一口氣。'] },
              { t: '在紅燈下拍一張', m: 5, need: { state: 1 }, fx: { mood: 3 }, skill: { photo: 1 }, msg: ['紅光打在臉上，很有專業歌手的樣子。', '拍完才想起來：錄音中不能有快門聲。'] }
            ] },
          { id: 'sd_mic', n: '電容麥克風', k: 'mic', x: 90, c: '#C8C8D0', c2: '#2A2A32', code: 'MU-122', desc: '前面擋著一片防噴罩，連吞口水都收得到。',
            acts: [
              { t: '錄《鐘樓下》人聲', m: 30, need: { item: { 'ac.score': 1 } }, skill: { music: 3 }, flag: { ac_song_vocal: 1 }, msg: ['每一句都進在拍子上，錄音師比了一個讚。', '第三句錄了兩次，第二次連尾音都很穩。'], ex: 'happy' },
              { t: '幫藍核錄貓咪配音', m: 30, need: { flag: 'ac_gd_plan', hint: '藍核遊戲工作室的企劃寫好之後才會發案（到工作室的開發電腦寫企劃）' }, earn: 200, daily: 1, skill: { act: 2 }, flag: { ac_gd_voice: 1 }, msg: ['開心的喵、生氣的喵、肚子餓的喵，全部一次過。', '錄完之後喉嚨有點癢，但是很好玩。'], ex: 'laugh' }
            ] },
          { id: 'sd_mixer', n: '混音台', k: 'dj', x: 130, c: '#2A2A34', c2: '#70E0A0', code: 'MU-123', desc: '三十二軌，一半的推桿上貼著紙膠帶寫的字。',
            acts: [
              { t: '學推推桿', m: 15, skill: { music: 1 }, msg: ['原來每一條推桿管一種樂器。', '把鼓推大聲一點，整首歌就站起來了。'] },
              { t: '混音、做成試聽帶', m: 40, need: { item: { 'ac.score': 1 }, flag: 'ac_song_vocal', hint: '還沒有人聲可以混：先在麥克風前錄《鐘樓下》' }, give: { 'ac.demotape': 1 }, daily: 1, skill: { music: 2 }, flag: { ac_song_rec: 1 }, game: { id: 'craft', steps: [['人聲位置', ['靠前', '置中', '靠後']], ['鼓組音量', ['輕', '適中', '重']], ['殘響', ['乾淨', '小房間', '音樂廳']], ['結尾', ['淡出', '收乾淨']]], order: true, name: '混音設定' }, msg: ['人聲和鋼琴疊在一起，錄音師把它轉成一卷試聽帶。', '標籤上寫著歌名和你的名字。聽說藍核的交誼廳有一台收投稿的點唱機。'], ex: 'happy' }
            ] },
          { id: 'sd_speaker', n: '監聽喇叭', k: 'speaker', x: 235, c: '#2A2A2A', c2: '#F0C040', code: 'MU-124', desc: '什麼都聽得一清二楚，包括你不想聽到的部分。',
            acts: [
              { t: '聽回放找錯', m: 15, skill: { music: 1 }, msg: ['第二段有一個音低了一點點，記下來。', '錄音師說：聽得出來，就修得好。'] },
              { t: '放自己的試聽帶', m: 10, need: { item: { 'ac.demotape': 1 } }, fx: { mood: 10 }, msg: ['從喇叭裡聽到自己的歌，耳朵有點紅。', '聽到副歌，錄音師也跟著哼了起來。'], ex: 'smile' }
            ] },
          { id: 'sd_screen', n: '波形螢幕', k: 'screen', x: 278, y: 44, txt: 'REC', c: '#1C1C24', c2: '#70E0A0', code: 'MU-125', desc: '綠色的波形一跳一跳，像聲音的心電圖。',
            acts: [
              { t: '看波形學剪接', m: 20, skill: { music: 1, code: 1 }, msg: ['把換氣聲剪掉，接點要選在波形最小的地方。', '放大再放大，原來一個「啊」長這個樣子。'] },
              { t: '標記最好的一次', m: 5, need: { flag: 'ac_song_vocal', hint: '先錄過人聲才有東西可以挑' }, fx: { mood: 4 }, flag: { ac_song_take: 1 }, msg: ['第三次錄的那一句最好，打上星號。', '標記完，心裡踏實多了。'] }
            ] },
          { id: 'sd_sofa', n: '訪客沙發', k: 'sofa', x: 290, c: '#4A3A44', c2: '#E04A6A', code: 'MU-126', desc: '等錄音的人都坐這裡，扶手上有很多緊張時摳出來的小洞。',
            acts: [
              { t: '聽錄音師講故事', m: 20, fx: { mood: 5 }, skill: { music: 1 }, msg: ['他說最難錄的不是歌手，是一隻不肯叫的貓。', '原來這間錄音室以前是樂器倉庫。'] },
              { t: '小睡一下', m: 30, fx: { energy: 10 }, msg: ['隔音太好了，安靜到一秒入睡。', '醒來的時候，紅燈還亮著。'], ex: 'sleepy' }
            ] },
          { id: 'sd_tapes', n: '母帶櫃', k: 'cabinet', x: 425, c: '#3A3440', c2: '#C8A060', code: 'MU-127', desc: '歷屆畢業專輯的母帶，照年份排好。',
            acts: [
              { t: '聽歷屆畢業專輯', m: 20, fx: { mood: 6 }, skill: { music: 1 }, msg: ['二十年前的那一屆，整張都是口琴。', '每一屆的最後一首，都是在唱「再見」。'] },
              { t: '整理母帶', m: 30, earn: 130, daily: 1, skill: { work: 1 }, msg: ['照年份重新排過，貼上新的標籤。', '找到一卷沒有標籤的，錄音師說那是他自己的。'] }
            ] },
          { id: 'sd_booth', n: '人聲隔音間', k: 'booth', x: 500, c: '#3A3440', c2: '#9AB0C8', code: 'MU-128', desc: '小小一間，關上門連自己的心跳都聽得見。',
            acts: [
              { t: '暖嗓發聲', m: 10, fx: { mood: 2 }, skill: { music: 1 }, msg: ['從低到高「嗚——」了一輪。', '彈唇練習做到臉頰發麻。'] },
              { t: '疊錄和聲', m: 25, need: { flag: 'ac_song_vocal', hint: '先錄好主旋律的人聲' }, fx: { energy: -3 }, skill: { music: 2 }, msg: ['高三度、低三度各錄一軌，疊起來像三個自己在合唱。', '和聲一加進去，副歌整個亮了。'] }
            ] },
          { id: 'sd_coffee', n: '錄音室茶水檯', k: 'coffee', x: 580, c: '#3A3440', c2: '#F0C040', code: 'MU-129', desc: '咖啡給錄音師，蜂蜜檸檬給歌手。',
            acts: [
              { t: '泡一杯蜂蜜檸檬', m: 5, cost: 40, fx: { mood: 5, energy: 4 }, msg: ['酸酸甜甜，喉嚨打開了。', '杯子上貼著：「歌手專用，錄音師不要偷喝。」'], ex: 'x22a' },
              { t: '沖咖啡請錄音師', m: 8, cost: 40, fx: { mood: 6 }, flag: { ac_studio_friend: 1 }, msg: ['他接過咖啡：「好，今天多幫你錄兩次。」', '錄音師喝黑咖啡，一顆糖都不加。'], ex: 'smile' }
            ] }
        ] }
    ]
  }
});

/* ══ 美術教室、學生食堂 ══ */
(window.NEON_PACKS = window.NEON_PACKS || []).push({
  did: 'academy',
  items: {
    'ac.clay': { n: '一塊陶土' },
    'ac.greenware': { n: '茶杯生坏' },
    'ac.bisque': { n: '素燒茶杯' },
    'ac.cup': { n: '手拉坏茶杯' },
    'ac.landscape': { n: '中庭水彩寫生' },
    'ac.prep': { n: '備好的食材盒' },
    'ac.onigiri': { n: '手捏飯糰', eat: { hunger: 16, mood: 3 } },
    'ac.veg': { n: '後院現採青菜' },
    'ac.soup': { n: '青菜豆腐湯', eat: { hunger: 14, mood: 6 } }
  },
  rooms: {
    artroom: [
      /* ── 陶藝工坊 ── */
      { id: 'pottery', n: '陶藝工坊', desc: '地上一圈圈乾掉的泥水印，電窯在角落暖烘烘地悶著；架上排著等上釉的杯子，每一個都歪得很有個性。', w: 650,
        theme: { wall: '#D8C8B0', wall2: '#A88A6A', floor: 'concrete', fc: '#9A8E80', trim: '#6A4A30', light: 'warm', deco: 'brick' }, sign: 'POTTERY',
        npc: [{ n: '陶以安・陶藝老師', x: 438, lines: ['拉坏最重要的是定中心，土不正，後面全歪。', '順序是：買土、拉坏、進窯素燒、上釉。少一步都不行。', '做好的杯子可以拿去中庭的學生市集賣，記得先登記攤位。'], hours: [9, 19] }],
        objs: [
          { id: 'pt_clay', n: '陶土桶', k: 'barrel', x: 60, c: '#8A6A4A', c2: '#C8B8A0', code: 'AR-101', desc: '蓋著濕布的陶土，摸起來像很冰的麻糬。',
            acts: [
              { t: '買一塊陶土', m: 3, cost: 80, give: { 'ac.clay': 1 }, msg: ['老師用鋼線切了一塊給你，剛好是一個杯子的量。', '秤了一下：五百公克。'] },
              { t: '幫忙練土', m: 30, earn: 100, daily: 1, fx: { energy: -8 }, skill: { craft: 1 }, msg: ['揉了一百下菊花練，土裡的空氣都擠出來了。', '手臂很痠，但是老師說你揉的土最好拉。'] }
            ] },
          { id: 'pt_wheel', n: '電動拉坏機', k: 'wheel', x: 110, c: '#6A6A70', c2: '#B89870', code: 'AR-102', desc: '腳踩踏板控制轉速，泥水會甩到你想不到的地方。', dirt: true,
            acts: [
              { t: '練習定中心', m: 20, fx: { energy: -3 }, skill: { craft: 1 }, msg: ['手肘頂住大腿，土慢慢不晃了。', '今天的土比昨天聽話一點。'] },
              { t: '拉一個茶杯坏', m: 40, need: { item: { 'ac.clay': 1 } }, take: { 'ac.clay': 1 }, give: { 'ac.greenware': 1 }, skill: { craft: 3 }, game: { id: 'timing', label: '定中心', verb: '扶穩！', rounds: 4, zone: 0.16, speed: 0.9, pass: 50 }, msg: ['開洞、拉高、收口，一個杯子從手裡長出來。', '杯口有一點點歪，老師說那叫手感。'], ex: 'happy' },
              { t: '刷洗轉盤', m: 15, clean: true, fx: { hygiene: -3, mood: 3 }, msg: ['把泥漿刮進回收桶，轉盤擦到看得見金屬。', '連踏板上的泥都洗掉了。'] }
            ] },
          { id: 'pt_kiln', n: '電窯', k: 'oven', x: 180, c: '#5A5A60', c2: '#E08040', code: 'AR-103', desc: '燒到八百度要好幾個小時，窯門上貼著「燒製中，手不要賤」。', states: ['冷窯', '燒製中'],
            acts: [
              { t: '把生坏送進窯', m: 10, need: { state: 0, item: { 'ac.greenware': 1 } }, take: { 'ac.greenware': 1 }, set: 1, skill: { craft: 1 }, msg: ['小心地排在窯板上，杯子之間留一根手指的距離。', '關上窯門，按下開始。接下來只能等。'] },
              { t: '顧窯、開窯取杯', m: 120, need: { state: 1 }, set: 0, give: { 'ac.bisque': 1 }, daily: 1, fx: { energy: -4 }, skill: { craft: 1 }, msg: ['降溫之後打開窯門，杯子變成淡淡的粉橘色，敲起來「叮」一聲。', '素燒成功，沒有裂。老師說這是最讓人鬆一口氣的時刻。'], ex: 'smile' }
            ] },
          { id: 'pt_glaze', n: '上釉檯', k: 'workbench', x: 250, c: '#7A6A5A', c2: '#6AA0A0', code: 'AR-104', desc: '一桶一桶的釉藥，沒燒之前全部都是灰灰的。',
            acts: [
              { t: '調釉藥', m: 15, skill: { art: 1 }, msg: ['攪到像優酪乳的濃度就對了。', '灰色的釉燒出來會是藍色，化學真神奇。'] },
              { t: '替素燒杯上釉', m: 30, need: { item: { 'ac.bisque': 1 } }, take: { 'ac.bisque': 1 }, give: { 'ac.cup': 1 }, skill: { art: 2, craft: 1 }, game: { id: 'craft', steps: [['釉色', ['青瓷綠', '海堤藍', '柿子紅', '奶油白']], ['上釉法', ['浸釉', '淋釉', '筆塗']], ['杯緣', ['留白', '描一圈線']]], order: true, name: '釉藥配方', pass: 50 }, msg: ['釉燒完成！杯子亮晶晶的，握在手裡剛剛好。', '杯底有你刻的名字，全世界只有這一個。'], ex: 'happy' }
            ] },
          { id: 'pt_tools', n: '修坏工具牆', k: 'toolwall', x: 252, y: 40, c: '#6A5A4A', c2: '#D8C8B0', code: 'AR-105', desc: '修坏刀、木拍、鋼線，還有一把專門戳氣泡的針。',
            acts: [
              { t: '認識修坏刀', m: 10, skill: { craft: 1 }, msg: ['環狀的刀用來削杯底，尖的用來刻花。', '老師示範了一次，削下來的土像蘋果皮。'] },
              { t: '刻一顆落款章', m: 30, skill: { craft: 2, art: 1 }, flag: { ac_pot_seal: 1 }, msg: ['刻了自己名字的一個字，反過來刻真的很難。', '蓋在土上試了一下，很清楚。'] }
            ] },
          { id: 'pt_shelf', n: '成果晾坏架', k: 'shelf', x: 365, c: '#8A6A4A', c2: '#E8D8C0', code: 'AR-106', desc: '大家的作品都放這裡，有碗、有杯，還有一隻說是貓的東西。',
            acts: [
              { t: '欣賞大家的作品', m: 10, fx: { mood: 4 }, skill: { art: 1 }, msg: ['那隻「貓」仔細看其實是河馬。', '有一個碗薄得透光，不知道是誰做的。'] },
              { t: '把茶杯擺上成果架', m: 5, need: { item: { 'ac.cup': 1 } }, fx: { mood: 8 }, flag: { ac_pot_shown: 1 }, msg: ['擺在第二層正中間，拍了一張照再收回包包。', '路過的同學問：「這個在哪裡買的？」'], ex: 'happy' }
            ] },
          { id: 'pt_sink', n: '沉澱水槽', k: 'sink', x: 460, c: '#9A9A90', c2: '#C8B8A0', code: 'AR-107', desc: '泥水不能直接倒，要先在這裡沉澱。',
            acts: [
              { t: '洗掉手上的泥', m: 5, fx: { hygiene: 8 }, msg: ['洗了三次，指甲縫裡還有一點。', '手洗乾淨之後滑滑的，像做了泥膜。'] },
              { t: '回收泥漿', m: 15, fx: { hygiene: -3 }, skill: { work: 1 }, msg: ['把沉澱的泥撈起來晾乾，下次還能用。', '一桶泥水，最後變成一塊土。'] }
            ] },
          { id: 'pt_apron', n: '圍裙架', k: 'rack', x: 540, c: '#6A5A4A', c2: '#4A6A8A', code: 'AR-108', desc: '每一件圍裙上的泥巴印都是不同人的戰績。', states: ['沒穿圍裙', '穿好圍裙'],
            acts: [
              { t: '穿上圍裙', m: 2, need: { state: 0 }, set: 1, fx: { hygiene: 2, mood: 2 }, msg: ['後面的帶子打了個蝴蝶結。', '挑了一件泥巴最多的，感覺比較厲害。'] },
              { t: '掛回圍裙', m: 2, need: { state: 1 }, set: 0, fx: { mood: 1 }, msg: ['拍一拍乾掉的土再掛回去。', '今天又多了兩個新的泥印。'] }
            ] }
        ] },

      /* ── 寫生中庭 ── */
      { id: 'court', n: '寫生中庭', desc: '被教室圍起來的小院子：一棵老茄苳、一座生鏽的雕塑，還有永遠有人在畫畫的長椅。週末這裡會擺起學生市集。', w: 790,
        theme: { floor: 'grass', fc: '#6A9A5A', trim: '#4A6A3A', light: 'warm', outdoor: true },
        npc: [{ n: '小禾・美術系學生', x: 278, lines: ['畫樹不要畫葉子，要畫光。', '市集的攤位費很便宜，登記一次就能一直擺。', '我的畫一張都還沒賣掉，但是陶杯每次都賣光。'], hours: [10, 19] }],
        objs: [
          { id: 'ct_tree', n: '老茄苳樹', k: 'tree', x: 50, c: '#4A8A4A', c2: '#5A4030', code: 'AR-121', desc: '樹幹要兩個人才抱得住，樹蔭下永遠比外面涼兩度。',
            acts: [
              { t: '靠著樹幹聽鳥叫', m: 15, fx: { mood: 5, energy: 3 }, msg: ['至少有三種鳥在輪流講話。', '樹皮粗粗的，靠起來意外地舒服。'] },
              { t: '畫老樹的水彩', m: 60, need: { item: { 'ac.paints': 1 } }, give: { 'ac.landscape': 1 }, daily: 1, fx: { mood: 6 }, skill: { art: 3 }, msg: ['用了五種綠才畫出葉子的層次。', '畫到一半，一片葉子掉在調色盤上，乾脆也畫進去。'], ex: 'happy' }
            ] },
          { id: 'ct_easel', n: '戶外畫架', k: 'easel', x: 130, c: '#8A6A48', c2: '#F4F0E8', code: 'AR-122', desc: '腳架插在草地裡，風大的時候要用石頭壓。',
            acts: [
              { t: '速寫路過的人', m: 20, give: { 'ac.sketch': 1 }, daily: 1, skill: { art: 2 }, msg: ['抱著畫板跑過去的同學，三十秒畫完。可以拿回教室掛作品牆。', '畫了一個在打哈欠的人，他完全沒發現。'] },
              { t: '練一點透視', m: 30, fx: { energy: -3 }, skill: { art: 2 }, msg: ['把走廊的柱子一根一根往消失點拉。', '原來遠的東西不只變小，也會擠在一起。'], ex: 'think' }
            ] },
          { id: 'ct_bench', n: '中庭長椅', k: 'bench', x: 195, c: '#6A5A40', code: 'AR-123', desc: '椅面上有各種顏色的顏料，坐之前先摸一下乾了沒。',
            acts: [
              { t: '看別人寫生', m: 15, fx: { mood: 4 }, skill: { art: 1 }, msg: ['隔壁的人把天空畫成粉紅色，竟然很好看。', '偷學到一招：先用最淡的顏色打底。'] },
              { t: '在樹下吃便當野餐', m: 25, need: { item: { 'ac.bento': 1 } }, take: { 'ac.bento': 1 }, fx: { hunger: 30, mood: 10 }, msg: ['雞腿便當配樹蔭，比在食堂吃還香。', '一隻松鼠在旁邊盯著你的滷蛋。'], ex: 'x22a' }
            ] },
          { id: 'ct_statue', n: '雕塑《風的形狀》', k: 'statue', x: 300, c: '#8A5A3A', c2: '#5A6A5A', code: 'AR-124', desc: '歷屆學生的畢業製作，鏽得很漂亮，但是鏽得有點太多。',
            acts: [
              { t: '繞一圈觀察', m: 10, skill: { art: 1 }, msg: ['從左邊看像一隻鳥，從右邊看像一把傘。', '背面刻著作者的話：「風沒有形狀，所以我幫它做一個。」'] },
              { t: '幫雕塑除鏽上蠟', m: 40, earn: 110, daily: 1, fx: { energy: -6 }, skill: { craft: 1, work: 1 }, msg: ['只除掉會掉屑的鏽，漂亮的鏽要留著。', '上完蠟，雕塑在陽光下泛著一層光。'] }
            ] },
          { id: 'ct_stall', n: '學生市集攤位', k: 'stall', x: 365, c: '#D86A4A', c2: '#F4E8C8', code: 'AR-125', desc: '遮雨棚是用舊畫布縫的，仔細看還看得到底下的素描。',
            acts: [
              { t: '賣手拉坏茶杯', m: 30, need: { item: { 'ac.cup': 1 }, flag: 'ac_market_reg', hint: '先到旁邊的市集立牌登記攤位' }, take: { 'ac.cup': 1 }, earn: 280, daily: 1, skill: { biz: 2 }, msg: ['才擺出來十分鐘，就被一位老師買走了。', '客人說：「就是要這種有點歪的。」'], ex: 'laugh' },
              { t: '賣水彩寫生', m: 20, need: { item: { 'ac.landscape': 1 }, flag: 'ac_market_reg', hint: '先到旁邊的市集立牌登記攤位' }, take: { 'ac.landscape': 1 }, earn: 180, daily: 1, skill: { biz: 1 }, msg: ['一位畢業校友買下來，說要掛在辦公室想念這棵樹。', '賣掉的時候有點捨不得，多看了兩眼。'], ex: 'smile' },
              { t: '幫大家顧攤找零', m: 40, earn: 120, daily: 1, skill: { biz: 2 }, game: { id: 'cashier', goods: [['手繪明信片', 35], ['像素貓貼紙', 20], ['版畫小卡', 60], ['帆布袋', 150], ['手拉坏茶杯', 280], ['楓葉書籤', 25]], customers: 3 }, msg: ['三個客人都找對錢，攤主們請你喝飲料。', '有人一次買了五張明信片，算得有點緊張。'] }
            ] },
          { id: 'ct_flowers', n: '寫生花圃', k: 'flowers', x: 500, c: '#E08AA0', c2: '#4A7A3A', code: 'AR-126', desc: '種的都是好畫的花：波斯菊、向日葵、金魚草。',
            acts: [
              { t: '替花圃澆水', m: 10, fx: { mood: 3 }, skill: { garden: 1 }, msg: ['水珠掛在花瓣上，馬上有人跑來畫。', '向日葵今天又高了一點。'] },
              { t: '近拍花瓣', m: 10, skill: { photo: 1 }, msg: ['花瓣的紋路像一張小地圖。', '一隻瓢蟲剛好爬進畫面。'] }
            ] },
          { id: 'ct_bike', n: '畫材腳踏車', k: 'bike', x: 590, c: '#3A8A8A', c2: '#F0E8D0', code: 'AR-127', desc: '後座綁著一個放畫框的木架，全系共用。',
            acts: [
              { t: '騎去河邊找題材', m: 20, fx: { energy: -4, mood: 4 }, skill: { sport: 1 }, msg: ['繞了一圈，決定明天去畫那座橋。', '煞車有點鬆，下坡的時候很刺激。'] },
              { t: '幫忙載畫框', m: 30, earn: 80, daily: 1, fx: { energy: -5 }, skill: { work: 1 }, msg: ['十個畫框平安送到展場，一個角都沒撞到。', '助教給了一點跑腿費。'] }
            ] },
          { id: 'ct_lamp', n: '庭園燈', k: 'lamp', x: 670, c: '#3A3A3A', c2: '#F4E0A0', code: 'AR-128', desc: '黃黃的光，剛好夠看清楚調色盤。', states: ['熄著', '亮著'],
            acts: [
              { t: '開關庭園燈', m: 1, set: 'toggle', fx: { mood: 2 }, msg: ['燈亮了，飛蛾很快就來報到。', '燈熄了，星星變清楚。'] },
              { t: '在燈下夜間寫生', m: 40, need: { state: 1, hour: [18, 21] }, fx: { mood: 6 }, skill: { art: 2 }, msg: ['晚上的樹不是黑色，是很深很深的藍。', '只畫光照到的地方，其他留給想像。'] }
            ] },
          { id: 'ct_sign', n: '市集立牌', k: 'sign', x: 710, txt: 'MARKET', c: '#F4E8C8', c2: '#D86A4A', code: 'AR-129', desc: '粉筆寫著：「學生市集，歡迎殺價，但不要殺太兇。」',
            acts: [
              { t: '登記市集攤位', m: 5, cost: 50, need: { noflag: 'ac_market_reg' }, flag: { ac_market_reg: 1 }, msg: ['繳了攤位費，拿到一張寫著「第七攤」的牌子。', '登記簿上你填的攤名是：「還沒想好」。'] },
              { t: '看本週攤位表', m: 5, fx: { mood: 2 }, msg: ['這週有陶藝、版畫、手作書籤，還有一攤賣「畫壞的畫」。', '第七攤後面寫著你的名字。'] }
            ] }
        ] }
    ],

    canteen: [
      /* ── 食堂後廚 ── */
      { id: 'kitchen', n: '食堂後廚', desc: '不鏽鋼檯面擦得發亮，大湯鍋咕嘟咕嘟地滾著；大廚的規矩只有一條：進廚房先洗手。', w: 690,
        theme: { wall: '#E8E8E0', wall2: '#B0B8B8', floor: 'tile', fc: '#C0C8C8', trim: '#6A7A7A', light: 'cool', deco: 'tile' }, sign: 'KITCHEN',
        npc: [{ n: '江勇・食堂大廚', x: 432, lines: ['先洗手，再說話。', '便當的順序：備料、熱鍋、下鍋、裝盒，急不來。', '做好的便當可以推去教職員室，也可以拿到前面跟同學一起吃。'], hours: [7, 20] }],
        objs: [
          { id: 'kt_sink', n: '洗手槽', k: 'sink', x: 54, c: '#B0B8BC', c2: '#E8F0F0', code: 'CN-101', desc: '腳踏式水龍頭，牆上貼著洗手七步驟。', dirt: true,
            acts: [
              { t: '洗手戴廚帽', m: 3, fx: { hygiene: 8 }, flag: { ac_kt_clean: 1 }, msg: ['內、外、夾、弓、大、立、腕，七個步驟一個不少。', '廚帽有點大，往後推一點才不會遮眼睛。'] },
              { t: '洗一籃青菜', m: 15, skill: { cook: 1, work: 1 }, msg: ['一片一片翻開洗，菜蟲無所遁形。', '洗好瀝乾，綠得發亮。'] },
              { t: '刷洗水槽', m: 15, clean: true, fx: { hygiene: -2, mood: 3 }, msg: ['菜渣撈乾淨，不鏽鋼刷到會反光。', '大廚經過，點了一下頭。'] }
            ] },
          { id: 'kt_prep', n: '備料檯', k: 'workbench', x: 128, c: '#A8B0B4', c2: '#E8D8B8', code: 'CN-102', desc: '三塊砧板：綠的切菜、紅的切肉、白的切熟食。',
            acts: [
              { t: '切菜醃肉備料', m: 20, need: { item: { ingredient: 1 } }, take: { ingredient: 1 }, give: { 'ac.prep': 1 }, skill: { cook: 2 }, msg: ['雞腿醃好、高麗菜切絲，裝成一盒備用。', '切絲切到後來很有節奏，「叩叩叩叩」。'] },
              { t: '捏飯糰', m: 15, cost: 30, give: { 'ac.onigiri': 1 }, skill: { cook: 1 }, msg: ['手沾一點鹽水，三角形捏了三次才像樣。', '包了一顆梅子在中間。'] },
              { t: '早班備餐打工', m: 120, need: { hour: [7, 11] }, earn: 320, daily: 1, fx: { energy: -14 }, skill: { cook: 2, work: 1 }, flag: { ac_cn_staff: 1 }, msg: ['切了三十顆高麗菜，大廚說你算是自己人了。', '趕在中午人潮前全部備完，領到工讀金和一頂自己的廚帽。'] }
            ] },
          { id: 'kt_stove', n: '快速爐', k: 'stove', x: 238, c: '#6A7074', c2: '#E87A3A', code: 'CN-103', desc: '火力全開的時候會「轟」一聲，新手都會退一步。', states: ['空鍋', '油熱了'],
            acts: [
              { t: '熱油鍋', m: 5, need: { state: 0, flag: 'ac_kt_clean', hint: '大廚盯著你：先去洗手槽洗手戴廚帽' }, set: 1, skill: { cook: 1 }, msg: ['筷子插進油裡冒小泡泡，溫度到了。', '油面開始出現細細的波紋。'] },
              { t: '炸雞腿裝便當', m: 25, need: { state: 1, item: { 'ac.prep': 1 } }, take: { 'ac.prep': 1 }, set: 0, give: { 'ac.bento': 1 }, skill: { cook: 3 }, game: { id: 'craft', steps: [['主菜', ['炸雞腿', '滷排骨', '煎魚排']], ['配菜', ['炒高麗菜', '滷蛋', '玉米粒']], ['白飯', ['少飯', '正常', '加飯']]], order: true, name: '食堂便當', pass: 50 }, msg: ['雞腿金黃酥脆，蓋上盒蓋的時候還在滋滋響。', '大廚夾了一塊試吃：「可以賣了。」'], ex: 'happy' },
              { t: '關火', m: 1, need: { state: 1 }, set: 0, msg: ['火一關，廚房安靜了一半。', '油鍋慢慢靜下來。'] }
            ] },
          { id: 'kt_window', n: '外帶窗口菜單', k: 'menu', x: 234, y: 44, txt: 'TAKEOUT', c: '#F0E0C0', c2: '#8A5A3A', code: 'CN-104', desc: '後門的外帶窗口，趕課的學生都從這裡買。',
            acts: [
              { t: '看今天的外帶單', m: 5, skill: { work: 1 }, msg: ['雞腿便當三十個、飯糰五十個，還有一張寫「不要香菜」。', '今天的隱藏菜單是大廚心情好才有的蛋包飯。'] },
              { t: '外帶窗口結帳打工', m: 60, earn: 220, daily: 1, fx: { energy: -6 }, skill: { biz: 1, work: 1 }, game: { id: 'cashier', goods: [['雞腿便當', 110], ['手捏飯糰', 35], ['青菜豆腐湯', 40], ['菠蘿麵包', 45], ['冰紅茶', 40], ['滷蛋', 15]], customers: 4 }, msg: ['下課十分鐘的人潮，一個錢都沒找錯。', '最後一位客人說：「你找錢比機器還快。」'] }
            ] },
          { id: 'kt_pot', n: '大湯鍋', k: 'pot', x: 318, c: '#8A9094', c2: '#E8C070', code: 'CN-105', desc: '一次煮一百人份，攪湯的勺子跟船槳一樣長。',
            acts: [
              { t: '幫忙攪湯', m: 10, fx: { mood: 2 }, skill: { cook: 1 }, msg: ['要從鍋底往上翻，不然會黏鍋。', '蒸氣撲上來，眼鏡全白了。'] },
              { t: '煮青菜豆腐湯', m: 20, need: { item: { 'ac.veg': 1 } }, take: { 'ac.veg': 1 }, give: { 'ac.soup': 1 }, skill: { cook: 2 }, msg: ['後院現採的青菜，下鍋三十秒就好，裝了一碗帶走。', '大廚說：好的菜只要鹽和一點麻油。'], ex: 'x22a' }
            ] },
          { id: 'kt_fridge', n: '大冰箱', k: 'fridge', x: 380, c: '#C8D0D4', c2: '#6A8AA0', code: 'CN-106', desc: '雙門的，門上貼著進貨日期和一張「先進先出」。',
            acts: [
              { t: '盤點食材', m: 30, earn: 110, daily: 1, skill: { work: 1 }, game: { id: 'memory', pairs: 6 }, msg: ['每一箱放哪裡都記住了，盤點表一次填完。', '找到一盒被擠到最裡面的豆腐，還好沒過期。'] },
              { t: '領今日員工食材', m: 3, need: { flag: 'ac_cn_staff', hint: '這是員工福利：先在備料檯打過一次早班工' }, give: { ingredient: 1 }, daily: 1, msg: ['大廚說：「拿去練習，練壞了算我的。」', '今天分到的是雞腿和半顆高麗菜。'] }
            ] },
          { id: 'kt_oven', n: '麵包烤箱', k: 'oven', x: 450, c: '#7A7A80', c2: '#F0A040', code: 'CN-107', desc: '每天早上六點，第一盤菠蘿麵包從這裡出爐。',
            acts: [
              { t: '聞剛出爐的香味', m: 3, fx: { mood: 5, hunger: -2 }, msg: ['奶油和糖的味道，聞了更餓。', '烤箱的小窗裡，麵包正在慢慢鼓起來。'] },
              { t: '烤一盤菠蘿麵包', m: 30, need: { item: { ingredient: 1 } }, take: { ingredient: 1 }, give: { 'ac.melonbread': 2 }, skill: { cook: 2 }, msg: ['表面的格子紋裂得很漂亮，一盤可以帶走兩個。', '自己烤的，連烤焦的邊邊都好吃。'], ex: 'happy' }
            ] },
          { id: 'kt_cart', n: '送餐推車', k: 'cart', x: 520, c: '#9AA0A4', c2: '#E8D8B8', code: 'CN-108', desc: '三層的，最下層專門放湯，轉彎要慢。',
            acts: [
              { t: '送便當去教職員室', m: 20, need: { item: { 'ac.bento': 1 } }, take: { 'ac.bento': 1 }, earn: 160, daily: 2, skill: { work: 1 }, msg: ['老師們聞到香味，會議直接暫停。', '葉老師說這個雞腿炸得比上禮拜的好。'], ex: 'smile' },
              { t: '擦拭推車', m: 10, fx: { mood: 2 }, skill: { work: 1 }, msg: ['輪子也擦了，推起來不再嘰嘰叫。', '三層都擦乾淨，明天又是一條好漢。'] }
            ] },
          { id: 'kt_bins', n: '廚餘分類桶', k: 'bins', x: 590, c: '#5A7A5A', c2: '#D8D0B0', code: 'CN-109', desc: '生的、熟的分開放，生的可以拿去後院做堆肥。',
            acts: [
              { t: '倒廚餘', m: 10, fx: { hygiene: -4 }, skill: { work: 1 }, msg: ['憋氣十秒，完成。', '倒完把桶子沖乾淨，蓋子蓋好。'] },
              { t: '把菜葉留給後院堆肥', m: 5, fx: { mood: 2 }, flag: { ac_cn_compost: 1 }, msg: ['挑出還沒煮過的菜葉和果皮，裝成一小桶。', '大廚說：「菜吃土，土吃菜，很公平。」'] }
            ] }
        ] },

      /* ── 後院菜圃 ── */
      { id: 'yard', n: '後院菜圃', desc: '食堂後門外的一小塊地，阿姨們種的青菜一排排，旁邊是卸貨的棧板，和一隻自認為是店長的橘貓。', w: 750,
        theme: { floor: 'grass', fc: '#7AA060', trim: '#5A6A3A', light: 'warm', outdoor: true },
        npc: [{ n: '阿土伯・送菜司機', x: 292, lines: ['菜要早上採才甜，中午就累了。', '那隻橘貓叫店長，牠同意了你才能進後院。', '種出來的青菜拿進廚房煮湯，比我送的還新鮮。'], hours: [7, 12] }],
        objs: [
          { id: 'yd_planter', n: '青菜畦', k: 'planter', x: 60, c: '#6A4A30', c2: '#5AA04A', code: 'CN-121', desc: '秀蓮阿姨的寶貝菜園，插著一支「偷拔罰洗碗」的牌子。', states: ['空畦', '播了種', '長成了'],
            acts: [
              { t: '播青江菜種子', m: 15, cost: 10, need: { state: 0 }, set: 1, skill: { garden: 1 }, msg: ['一排戳洞、一洞三顆，蓋土拍一拍。', '阿土伯在旁邊指導：「太深了，它爬不出來。」'] },
              { t: '澆水抓菜蟲', m: 15, need: { state: 1 }, set: 2, daily: 1, skill: { garden: 2 }, msg: ['抓到三隻菜蟲，請牠們搬去籬笆外。', '澆完水，嫩葉上都是水珠。'] },
              { t: '採收青菜', m: 15, need: { state: 2 }, set: 0, give: { 'ac.veg': 2 }, daily: 1, fx: { mood: 5 }, skill: { garden: 1 }, msg: ['從根部一扭就起來，採了滿滿兩把。', '青江菜肥肥短短的，拿進廚房馬上可以煮。'], ex: 'happy' }
            ] },
          { id: 'yd_compost', n: '堆肥桶', k: 'barrel', x: 160, c: '#5A4A30', c2: '#8A7A4A', code: 'CN-122', desc: '打開有一股土的味道，不臭，真的。',
            acts: [
              { t: '量堆肥溫度', m: 5, skill: { garden: 1 }, msg: ['五十五度，裡面的微生物正在努力上班。', '溫度計拔出來的時候冒著白煙。'] },
              { t: '加菜葉、翻堆肥', m: 15, need: { flag: 'ac_cn_compost', hint: '先到後廚的廚餘分類桶，把生菜葉留下來' }, fx: { hygiene: -5 }, skill: { garden: 2 }, flag: { ac_cn_soil: 1 }, msg: ['把菜葉埋進去，上下翻一輪。', '最底下那層已經變成黑黑鬆鬆的土了。'] }
            ] },
          { id: 'yd_pallet', n: '卸貨棧板', k: 'pallet', x: 215, c: '#8A6A40', c2: '#C8B080', code: 'CN-123', desc: '每天早上，米、菜、雞蛋都先堆在這裡。',
            acts: [
              { t: '幫忙卸貨', m: 45, need: { hour: [7, 12] }, earn: 180, daily: 1, fx: { energy: -12 }, skill: { work: 2, sport: 1 }, msg: ['二十袋米、十箱菜，全部搬進倉庫。', '阿土伯說你搬得比他兒子快。'] },
              { t: '核對進貨單', m: 20, skill: { biz: 1, work: 1 }, msg: ['雞蛋少一箱，還好當場發現。', '一項一項打勾，數量全對。'] }
            ] },
          { id: 'yd_cat', n: '橘貓「店長」的跳台', k: 'cattree', x: 310, c: '#C8A070', c2: '#E08A3A', code: 'CN-124', desc: '店長每天在最上層巡視後院，誰偷懶牠都知道。',
            acts: [
              { t: '摸摸店長', m: 10, fx: { mood: 10 }, msg: ['牠翻了一下肚子，但是眼神說「只能摸三下」。', '呼嚕聲大得像小型馬達。'], ex: 'happy' },
              { t: '請店長吃零食', m: 5, need: { item: { snack: 1 } }, take: { snack: 1 }, fx: { mood: 12 }, flag: { ac_cat_friend: 1 }, msg: ['店長吃完，用頭頂了一下你的手：核准。', '牠吃得很優雅，一點都沒掉。'], ex: 'laugh' },
              { t: '陪店長玩逗貓棒', m: 15, need: { flag: 'ac_cat_friend', hint: '店長還不認識你：先請牠吃一次零食' }, fx: { mood: 14, energy: -3 }, msg: ['店長一個飛撲，精準命中。', '玩到牠自己躺下來，表示今天下班了。'], ex: 'laugh' }
            ] },
          { id: 'yd_grill', n: '後院烤爐', k: 'grill', x: 380, c: '#4A4A4A', c2: '#E86A3A', code: 'CN-125', desc: '員工聚餐用的，平常蓋著防水布。',
            acts: [
              { t: '烤一根玉米', m: 15, cost: 30, fx: { hunger: 12, mood: 6 }, skill: { cook: 1 }, msg: ['刷三次醬，烤到微焦，香味飄到教室去。', '啃完玉米，嘴邊一圈醬。'], ex: 'x22a' },
              { t: '參加員工烤肉會', m: 60, cost: 100, need: { flag: 'ac_cn_staff', hour: [17, 21], hint: '這是員工聚餐：先在後廚打過一次早班工' }, fx: { hunger: 30, mood: 15 }, msg: ['大廚負責烤，秀蓮阿姨負責一直叫你多吃。', '連阿土伯都來了，還帶了一箱自己種的地瓜。'], ex: 'laugh' }
            ] },
          { id: 'yd_table', n: '員工休息桌', k: 'table', x: 470, w: 80, c: '#8A6A48', c2: '#E8D8B8', code: 'CN-126', desc: '午休的時候，阿姨們在這裡喝湯聊天。',
            acts: [
              { t: '喝自己煮的青菜湯', m: 10, need: { item: { 'ac.soup': 1 } }, take: { 'ac.soup': 1 }, fx: { hunger: 16, mood: 10 }, msg: ['從播種到喝下去，全部自己來，特別甜。', '阿姨喝了一口：「嗯，有我的八成功力。」'], ex: 'x22a' },
              { t: '聽阿姨們聊天', m: 20, fx: { mood: 6 }, msg: ['話題從菜價聊到誰家的小孩考上哪裡。', '你只是坐著聽，手裡就被塞了三顆橘子。'] }
            ] },
          { id: 'yd_tap', n: '後院水龍頭', k: 'hydrant', x: 575, c: '#4A7A9A', c2: '#C8D8E0', code: 'CN-127', desc: '接著一條很長的黃色水管。',
            acts: [
              { t: '沖沖腳上的泥', m: 3, fx: { hygiene: 6 }, msg: ['水很冰，腳趾都縮起來了。', '泥巴沖掉，鞋子又認得出顏色了。'] },
              { t: '拉水管幫全院澆水', m: 20, fx: { energy: -3 }, skill: { garden: 1 }, msg: ['手指壓住水管口，噴出一道小彩虹。', '店長被水霧噴到，瞪了你一眼。'] }
            ] },
          { id: 'yd_fence', n: '竹籬笆', k: 'fence', x: 620, c: '#A88A50', code: 'CN-128', desc: '用舊竹掃把的柄綁成的，絲瓜藤爬了一半。',
            acts: [
              { t: '修補籬笆', m: 25, fx: { energy: -4 }, skill: { craft: 2 }, msg: ['用麻繩把鬆掉的地方重新綁緊。', '綁完搖一搖，很牢。'] },
              { t: '幫絲瓜藤牽線', m: 15, fx: { mood: 4 }, skill: { garden: 1 }, msg: ['把藤蔓輕輕繞到新的繩子上，明天它就會自己抓住。', '發現一條手指長的小絲瓜。'] }
            ] }
        ] }
    ]
  }
});

/* ══ 語言學院、瀾核AI研究院 ══ */
(window.NEON_PACKS = window.NEON_PACKS || []).push({
  did: 'academy',
  items: {
    'ac.postcard': { n: '寫好的明信片' },
    'ac.letter': { n: '筆友的回信' },
    'ac.sensor': { n: '感測器模組' },
    'ac.chip': { n: '訓練好的模型晶片' }
  },
  rooms: {
    langlab: [
      /* ── 視聽翻譯教室 ── */
      { id: 'avroom', n: '視聽翻譯教室', desc: '一排排掛著耳機的座位面對大螢幕，後面有一間玻璃口譯廂；今天放的是沒有字幕的外語短片。', w: 630,
        theme: { wall: '#D8E0EC', wall2: '#44608A', floor: 'carpet', fc: '#3A4A6A', trim: '#F0C040', light: 'cool', deco: 'panel' }, sign: 'AV ROOM',
        npc: [{ n: '尚恩・交換學生', x: 425, lines: ['我的中文是看連續劇學的，所以我很會吵架，哈哈。', '聽不懂沒關係，先聽語氣，再聽單字。', '收到外國筆友的信可以拿來這裡翻，我幫你看文法。'], hours: [10, 20] }],
        objs: [
          { id: 'av_seat', n: '視聽座位', k: 'desk', x: 70, c: '#4A5A7A', c2: '#C8D8E8', code: 'LL-101', desc: '每個座位都有音量旋鈕，和一張「請勿跟唱」的貼紙。',
            acts: [
              { t: '多國語聽力測驗', m: 20, skill: { read: 2 }, game: { id: 'quiz', qs: [
                ['英文「Wednesday」是星期幾？', ['星期二', '星期三', '星期四'], 1],
                ['法文「Bonjour」是什麼意思？', ['你好、日安', '謝謝', '晚安'], 0],
                ['西班牙文「Gracias」是什麼意思？', ['請', '謝謝', '對不起'], 1],
                ['英文「umbrella」是什麼東西？', ['雨傘', '雨衣', '雨鞋'], 0],
                ['日文「こんにちは」通常什麼時候說？', ['白天打招呼', '睡覺前', '吃飽後'], 0],
                ['英文「Excuse me」最適合用在什麼時候？', ['想請人借過', '跟人說晚安', '祝人生日快樂'], 0],
                ['德文「Danke」是什麼意思？', ['謝謝', '再見', '早安'], 0],
                ['日文「いただきます」是什麼時候說的？', ['開動吃飯前', '出門前', '睡覺前'], 0],
                ['英文「breakfast」是哪一餐？', ['早餐', '午餐', '晚餐'], 0],
                ['韓文「안녕하세요」是什麼意思？', ['你好', '謝謝', '對不起'], 0]
              ], pick: 5 }, msg: ['五種語言輪流來，耳朵差點打結。', '尚恩說你的聽力比他的中文聽力還好。'] },
              { t: '翻譯筆友的回信', m: 30, need: { item: { 'ac.letter': 1 } }, take: { 'ac.letter': 1 }, fx: { mood: 8 }, skill: { read: 3 }, flag: { ac_penpal_read: 1 }, msg: ['筆友說他住的城市也有一座鐘樓，只是他們的會唱歌。', '信的最後畫了一隻貓，旁邊寫著：「這是我的室友。」'], ex: 'happy' }
            ] },
          { id: 'av_screen', n: '視聽大螢幕', k: 'screen', x: 70, y: 30, txt: 'CINEMA', c: '#1E2A3A', c2: '#F0C040', code: 'LL-102', desc: '每週換一部外語短片，從來不附字幕。',
            acts: [
              { t: '看無字幕短片', m: 30, fx: { mood: 5 }, skill: { read: 2 }, msg: ['今天是一部講麵包師傅的短片，沒聽懂幾句，但是看得很餓。', '靠表情和語氣猜劇情，竟然猜對八成。'] },
              { t: '替短片上字幕', m: 40, earn: 150, daily: 1, fx: { energy: -5 }, skill: { read: 2 }, msg: ['一句一句對時間軸，對到眼睛快脫窗。', '老師說你的翻譯很口語，像真的有人會這樣講。'] }
            ] },
          { id: 'av_booth', n: '同步口譯廂', k: 'booth', x: 180, c: '#44608A', c2: '#C8E0F0', code: 'LL-103', desc: '玻璃小房間，裡面的人要一邊聽一邊講，像左右手各畫一種圖。',
            acts: [
              { t: '同步口譯練習', m: 25, skill: { read: 2, act: 1 }, fx: { energy: -3 }, msg: ['耳朵聽著上一句，嘴巴講著這一句，竟然沒有打架。', '走出口譯廂，腦袋像跑完一千公尺。'], ex: 'think' },
              { t: '替短片配音', m: 30, fx: { mood: 5 }, skill: { act: 2 }, msg: ['你配的是麵包師傅，嘆氣嘆得很有感情。', '嘴型對上的那一刻，超有成就感。'], ex: 'laugh' }
            ] },
          { id: 'av_tv', n: '外語新聞電視', k: 'tv', x: 265, c: '#2A3A5A', c2: '#9FD3E8', code: 'LL-104', desc: '整天開著，遙控器用鍊子拴在櫃子上。', states: ['英語台', '日語台', '法語台'],
            acts: [
              { t: '轉到英語台', m: 10, set: 0, skill: { read: 1 }, msg: ['氣象主播講得好快，只聽懂「rain」。', '看了一段動物新聞，企鵝不需要翻譯。'] },
              { t: '轉到日語台', m: 10, set: 1, skill: { read: 1 }, msg: ['料理節目，主持人每吃一口都說「おいしい」。', '聽懂了天氣預報的「晴れ」。'] },
              { t: '轉到法語台', m: 10, set: 2, skill: { read: 1 }, msg: ['一句都聽不懂，但是聽起來很好聽。', '學會了一個字：「Merci」。'] }
            ] },
          { id: 'av_headset', n: '公用耳機架', k: 'wshelf', x: 270, y: 56, c: '#44608A', c2: '#2A2A34', code: 'LL-105', desc: '掛著一排大耳罩耳機，每一副都貼著編號。',
            acts: [
              { t: '消毒公用耳機', m: 10, fx: { hygiene: 2 }, skill: { work: 1 }, msg: ['酒精棉片擦過一輪，耳罩乾乾淨淨。', '七號耳機的線打結了，順手解開。'] },
              { t: '戴自己的降噪耳機精聽', m: 30, need: { item: { 'ac.earbuds': 1 } }, fx: { mood: 4 }, skill: { read: 3 }, msg: ['雜音全部消失，連主播換氣都聽得到。', '同一段聽了五次，第五次終於聽出那個連音。'] }
            ] },
          { id: 'av_copier', n: '講義影印機', k: 'copier', x: 370, c: '#C8D0D8', c2: '#44608A', code: 'LL-106', desc: '印出來的紙總是熱熱的，冬天很受歡迎。',
            acts: [
              { t: '印外語歌詞學唱歌', m: 5, cost: 15, fx: { mood: 4 }, skill: { music: 1 }, msg: ['印了一首法文香頌，邊看邊哼。', '歌詞印出來才發現，原來副歌只有四個字。'] },
              { t: '幫老師印考卷', m: 20, earn: 70, daily: 1, skill: { work: 1 }, msg: ['印了四十份，一份都沒有偷看。', '釘書機卡了兩次，還好最後都釘齊了。'] }
            ] },
          { id: 'av_dict', n: '字典牆', k: 'bookcase', x: 445, c: '#3A4A6A', c2: '#E8D8A0', code: 'LL-107', desc: '二十幾種語言的字典，最厚的那本可以拿來當啞鈴。',
            acts: [
              { t: '查一個新單字', m: 10, skill: { read: 1 }, msg: ['查「serendipity」：意外發現美好事物的運氣。', '查著查著，被隔壁的單字吸走了。'] },
              { t: '把例句抄上單字卡', m: 20, need: { item: { 'ac.flashcards': 1 } }, skill: { read: 2, art: 1 }, flag: { ac_cards_made: 1 }, msg: ['一張卡一個例句，背面畫上小插圖。', '歐莉薇老師說得對：單字放進句子裡才記得住。'] }
            ] },
          { id: 'av_podium', n: '外語演講台', k: 'podium', x: 540, c: '#44608A', c2: '#F0C040', code: 'LL-108', desc: '站上去腳會抖，這是正常現象。',
            acts: [
              { t: '三分鐘外語演講', m: 20, need: { flag: 'ac_lang_intro', hint: '先到主廳的口說錄音間錄一段自我介紹，練過膽子再上台' }, fx: { mood: 8 }, skill: { act: 2, read: 1 }, flag: { ac_speech: 1 }, msg: ['講的是「我住的城市有很多霓虹燈」，台下聽得很認真。', '忘詞的那三秒，你用微笑撐過去了。'], ex: 'happy' },
              { t: '參加演講比賽', m: 30, need: { flag: 'ac_speech', hint: '先上台練過一次三分鐘演講' }, earn: 250, daily: 1, fx: { energy: -6 }, skill: { act: 2 }, msg: ['評審說你的發音不是最標準的，但是最敢講。', '拿到獎金和一張用三種語言寫的獎狀。'], ex: 'laugh' }
            ] }
        ] },

      /* ── 國際交誼廳 ── */
      { id: 'lounge', n: '國際交誼廳', desc: '沙發、茶几和各國帶來的零食，牆上掛滿萬國旗；這裡的規矩是：講錯沒關係，不講才可惜。', w: 690,
        theme: { wall: '#F4E8D0', wall2: '#C87A5A', floor: 'wood', fc: '#B08A60', trim: '#3A6A8A', light: 'warm', deco: 'plain' }, sign: 'LOUNGE',
        npc: [
          { n: '阿米娜・留學生', x: 160, lines: ['我家鄉的薄荷茶要倒得很高，起泡才好喝。', '如果你有新鮮薄荷，鍋子在那邊，我教你煮。', '寫明信片給筆友吧，等信的感覺很好。'], hours: [11, 20] },
          { n: '盧卡・留學生', x: 590, lines: ['撞球我很強，中文我很弱，我們可以交換。', '我奶奶說：會說「謝謝」和「好吃」，去哪裡都餓不死。'], hours: [13, 21] }
        ],
        objs: [
          { id: 'lg_sofa', n: '交誼廳沙發', k: 'sofa', x: 60, c: '#C87A5A', c2: '#F4E8D0', code: 'LL-121', desc: '坐下來就會有人用你不熟的語言跟你打招呼。',
            acts: [
              { t: '聽大家聊家鄉', m: 20, fx: { mood: 6 }, msg: ['有人的家鄉一年下三百天的雨，有人的從來不下。', '聽到一個新的字，意思是「吃太飽之後的幸福」。'] },
              { t: '用外語聊天', m: 30, need: { flag: 'ac_langx', hint: '先在主廳的公告板參加一次語言交換' }, fx: { mood: 8 }, skill: { read: 2 }, msg: ['比手畫腳加三種語言混著講，居然聊了半小時。', '你講錯一個字，大家笑完還幫你記下正確的。'], ex: 'laugh' },
              { t: '講筆友的故事給大家聽', m: 15, need: { flag: 'ac_penpal_read', hint: '先收到筆友的回信，再拿去視聽教室翻譯' }, fx: { mood: 10 }, skill: { act: 1 }, msg: ['講到「會唱歌的鐘樓」，盧卡說那就是他的家鄉。', '大家決定下次一起寫一張超大的明信片。'], ex: 'happy' }
            ] },
          { id: 'lg_flags', n: '萬國旗', k: 'bunting', x: 100, y: 14, c: '#E04A4A', c2: '#3A6A8A', code: 'LL-122', desc: '每來一位新的留學生，就多掛一面。',
            acts: [
              { t: '認國旗配對', m: 15, skill: { read: 1 }, game: { id: 'memory', pairs: 6 }, msg: ['兩面很像的旗子終於分清楚了。', '阿米娜說你把她家的國旗認對了，請你吃糖。'] },
              { t: '掛上一面新旗子', m: 10, fx: { mood: 3 }, skill: { work: 1 }, msg: ['站在椅子上把旗子繫好，這學期第三十二面。', '掛完之後，整串旗子晃了一下，像在歡迎。'] }
            ] },
          { id: 'lg_table', n: '明信片桌', k: 'table', x: 180, c: '#8A6A48', c2: '#F4E8D0', code: 'LL-123', desc: '桌上有各國郵票、鋼筆，和一疊新霓市的風景明信片。',
            acts: [
              { t: '寫明信片給筆友', m: 25, cost: 30, need: { flag: 'ac_langx', hint: '筆友名單是語言交換會發的：先在主廳的公告板參加語言交換' }, give: { 'ac.postcard': 1 }, skill: { read: 2, art: 1 }, msg: ['挑了一張鐘樓夜景，用外語寫了五行字，查了三次字典。', '最後一句寫：「希望有一天你來這裡吃雞蛋糕。」'], ex: 'think' },
              { t: '看別人收到的明信片', m: 10, fx: { mood: 4 }, skill: { read: 1 }, msg: ['有一張的郵戳是南半球的，上面在下雪。', '每一張的字跡都不一樣，都很用力。'] }
            ] },
          { id: 'lg_mailbox', n: '國際郵筒', k: 'mailbox', x: 275, c: '#D84A3A', c2: '#F4E8D0', code: 'LL-124', desc: '紅色的，上層寄信、下層是學院代收的回信格。',
            acts: [
              { t: '寄出明信片', m: 3, need: { item: { 'ac.postcard': 1 } }, take: { 'ac.postcard': 1 }, fx: { mood: 6 }, flag: { ac_penpal: 1 }, msg: ['「咚」一聲掉進去，接下來交給郵差。', '投進去之前，又檢查了一次地址。'], ex: 'smile' },
              { t: '收筆友的回信', m: 3, need: { flag: 'ac_penpal', hint: '要先寄出一張明信片，才會有人回信' }, give: { 'ac.letter': 1 }, daily: 1, fx: { mood: 5 }, msg: ['回信格裡有一封貼著陌生郵票的信，是給你的！', '信封上你的名字被拼錯一個字母，但是很可愛。'], ex: 'happy' }
            ] },
          { id: 'lg_pot', n: '各國茶湯鍋', k: 'pot', x: 330, c: '#B87A3A', c2: '#6AA06A', code: 'LL-125', desc: '今天煮什麼，看誰帶了什麼來。',
            acts: [
              { t: '喝一杯香料奶茶', m: 10, cost: 40, fx: { mood: 6, hunger: 4 }, msg: ['肉桂、荳蔻和薑，一口下去整個人都暖了。', '甜到皺眉，然後又倒了一杯。'], ex: 'x22a' },
              { t: '煮薄荷茶請大家', m: 15, need: { item: { 'ac.mint': 1 } }, take: { 'ac.mint': 1 }, fx: { mood: 12 }, skill: { cook: 1 }, flag: { ac_lounge_tea: 1 }, msg: ['教室屋頂採的薄荷，阿米娜示範從高處倒茶，全場鼓掌。', '一壺茶分了十二杯，每個人都說了一句自己語言的「好喝」。'], ex: 'laugh' }
            ] },
          { id: 'lg_snack', n: '各國零食櫃', k: 'cabinet', x: 395, c: '#3A6A8A', c2: '#F0C040', code: 'LL-126', desc: '留學生回家都會帶一包回來補貨，包裝上的字沒人全看得懂。',
            acts: [
              { t: '買一包異國零食', m: 3, cost: 50, give: { snack: 1 }, msg: ['包裝上畫著一隻戴帽子的駱駝，吃起來是椰棗口味。', '抽到海苔口味的洋芋片，意外地順口。'] },
              { t: '把零食照產地放好', m: 10, skill: { read: 1 }, game: { id: 'sort', bins: ['亞洲', '歐洲', '美洲'], items: [['日本的壽司', 0], ['韓國的泡菜', 0], ['越南的河粉', 0], ['印度的烤餅', 0], ['義大利的披薩', 1], ['法國的可頌', 1], ['德國的香腸', 1], ['西班牙的海鮮飯', 1], ['墨西哥的塔可', 2], ['加拿大的楓糖漿', 2], ['巴西的窯烤肉串', 2]], n: 8 }, msg: ['每一格都放對了，順便學了八個國家在哪裡。', '盧卡說你把他家鄉的東西放對了洲，值得一顆糖。'] }
            ] },
          { id: 'lg_pool', n: '撞球桌', k: 'pooltable', x: 475, c: '#2A6A4A', c2: '#8A5A3A', code: 'LL-127', desc: '規矩：打歪的人要用外語說一句「這顆不算」。',
            acts: [
              { t: '打一局撞球', m: 30, fx: { mood: 8 }, skill: { sport: 1 }, msg: ['最後一顆黑八慢慢滾進袋，贏了。', '輸給盧卡，用三種語言說了「再一局」。'], ex: 'laugh' },
              { t: '教留學生數球的中文', m: 15, fx: { mood: 4 }, skill: { read: 1 }, msg: ['「一號球、二號球」，教到九號，大家都會數了。', '有人把「袋口」說成「口袋」，其實也沒錯。'] }
            ] },
          { id: 'lg_dart', n: '飛鏢靶', k: 'dartboard', x: 517, y: 44, c: '#2A2A2A', c2: '#E04A4A', code: 'LL-128', desc: '磁鐵飛鏢，很安全，只是很難中紅心。',
            acts: [
              { t: '射飛鏢', m: 10, fx: { mood: 5 }, skill: { sport: 1 }, msg: ['三支裡中了一支紅心，另外兩支在牆上。', '手腕放鬆之後，準頭好多了。'] },
              { t: '輸的人唸繞口令', m: 10, fx: { mood: 6 }, skill: { act: 1 }, msg: ['「吃葡萄不吐葡萄皮」，唸到舌頭打結，全場大笑。', '留學生唸的版本比你還標準，有點不甘心。'], ex: 'laugh' }
            ] },
          { id: 'lg_juke', n: '世界音樂點唱機', k: 'jukebox', x: 610, c: '#C87A5A', c2: '#F0C040', code: 'LL-129', desc: '按國家選歌，有幾個按鈕上的國名已經被摸到看不見。',
            acts: [
              { t: '點一首世界音樂', m: 5, cost: 10, fx: { mood: 6 }, msg: ['隨便按一顆，出來的是手風琴舞曲。', '這首歌一響，阿米娜就開始拍手打節奏。'] },
              { t: '跟著跳一段', m: 10, fx: { mood: 8, energy: -4 }, skill: { dance: 1 }, msg: ['不知道是哪一國的舞，反正大家圍成一圈就對了。', '轉了三圈，差點撞到撞球桌。'], ex: 'laugh' }
            ] }
        ] }
    ],

    ai_lab: [
      /* ── 機器人工坊 ── */
      { id: 'workshop', n: '機器人工坊', desc: '焊錫的味道、滿桌的螺絲，還有一台只裝了一半的機器人「小核二號」歪著頭看你。這裡是給學生動手做的模擬工坊。', w: 650,
        theme: { wall: '#243444', wall2: '#182430', floor: 'concrete', fc: '#4A5560', trim: '#F0A030', light: 'cool', deco: 'panel' }, sign: 'ROBOT SHOP',
        npc: [{ n: '簡立衡・硬體工程師', x: 298, lines: ['小核二號還缺一顆感測器，電子商城的維修工坊有賣。', '裝好感測器之後，還要有訓練好的模型，它才會走。', '焊壞了沒關係，吸錫器就是為了這種時候發明的。'], hours: [9, 21] }],
        objs: [
          { id: 'ws_bench', n: '焊接工作檯', k: 'workbench', x: 60, c: '#3A4A58', c2: '#F0A030', code: 'AI-101', desc: '烙鐵、焊錫和一塊練習用的洞洞板。',
            acts: [
              { t: '練習焊接', m: 20, fx: { energy: -2 }, skill: { craft: 2 }, msg: ['焊點要像小火山，不能像小球。', '連續焊了十個點，第十個終於亮晶晶。'] },
              { t: '替機器人公仔做發光底座', m: 20, need: { item: { 'ac.figure': 1 } }, fx: { mood: 5 }, skill: { craft: 1 }, flag: { ac_figure_base: 1 }, msg: ['一顆 LED、一顆電池，公仔站上去眼睛會亮。', '娃娃機夾來的公仔，現在是全工坊最閃的。'], ex: 'happy' }
            ] },
          { id: 'ws_tools', n: '工坊工具牆', k: 'toolwall', x: 64, y: 40, c: '#182430', c2: '#F0A030', code: 'AI-102', desc: '每樣工具的位置都用橘色膠帶框起來。',
            acts: [
              { t: '把工具歸位', m: 10, fx: { mood: 2 }, skill: { work: 1 }, msg: ['斜口鉗又被放在尖嘴鉗的位置，換回來。', '全部歸位，橘色框框一個都沒有空。'] },
              { t: '學看電路圖', m: 20, skill: { code: 1, read: 1 }, msg: ['鋸齒線是電阻，兩條平行線是電容。', '照著圖用手指走了一遍電流的路。'] }
            ] },
          { id: 'ws_bot2', n: '組裝中的「小核二號」', k: 'robot', x: 175, c: '#C8D0D8', c2: '#F0A030', code: 'AI-103', desc: '主廳那台小核的弟弟，胸口的蓋子還開著，線垂在外面。', states: ['少了感測器', '裝好感測器', '會走路了'],
            acts: [
              { t: '安裝感測器模組', m: 30, need: { state: 0, item: { 'ac.sensor': 1 } }, take: { 'ac.sensor': 1 }, set: 1, skill: { craft: 2, code: 1 }, flag: { ac_ai_bot2: 1 }, game: { id: 'craft', steps: [['感測器', ['距離', '光線', '聲音']], ['接腳', ['A0', 'D2', 'D7']], ['供電', ['3.3V', '5V']]], order: true, name: '感測模組接線', pass: 50 }, msg: ['線接好，胸口的燈閃了兩下：它看得到你了。', '蓋上胸蓋，小核二號轉頭的動作順多了。'], ex: 'happy' },
              { t: '載入訓練好的模型', m: 20, need: { state: 1, item: { 'ac.chip': 1 } }, take: { 'ac.chip': 1 }, set: 2, skill: { code: 2 }, flag: { ac_ai_walk: 1 }, msg: ['晶片插進去，它先抖了一下，然後踏出第一步。', '走了三步就撞到桌腳，但是它自己會後退了。'], ex: 'laugh' },
              { t: '帶它在工坊走一圈', m: 15, need: { state: 2 }, fx: { mood: 10 }, skill: { code: 1 }, msg: ['它跟在你後面，像一隻金屬做的小鴨。', '經過主廳門口時，小核一號對它揮了揮手。'], ex: 'happy' }
            ] },
          { id: 'ws_printer', n: '3D 列印機', k: 'cabinet', x: 235, c: '#3A4A58', c2: '#70D0F0', code: 'AI-104', desc: '噴頭來來回回，一層一層把零件「畫」出來。', states: ['待機', '列印中'],
            acts: [
              { t: '列印外殼零件', m: 10, cost: 40, need: { state: 0 }, set: 1, skill: { craft: 1 }, msg: ['選了橘色的線材，開始印小核二號的肩膀。', '第一層黏得很牢，這次應該不會翹邊。'] },
              { t: '取下成品修邊', m: 15, need: { state: 1 }, set: 0, fx: { mood: 3 }, skill: { craft: 2 }, msg: ['用鏟子輕輕撬下來，把毛邊磨掉。', '零件還溫溫的，卡上去剛剛好。'] }
            ] },
          { id: 'ws_board', n: '機構草圖白板', k: 'whiteboard', x: 322, y: 44, c: '#F4F8F8', c2: '#F0A030', code: 'AI-105', desc: '畫著小核二號的三視圖，手臂被改了四次。',
            acts: [
              { t: '畫機構草圖', m: 20, skill: { art: 1, craft: 1 }, msg: ['把膝蓋關節畫成可以彎兩個方向的。', '工程師看了說：「這個想法可以試。」'] },
              { t: '寫下今日待辦', m: 5, fx: { mood: 2 }, flag: { ac_ws_todo: 1 }, msg: ['一、裝感測器。二、不要再把螺絲掉進鍵盤。', '寫下來之後，腦袋清楚多了。'] }
            ] },
          { id: 'ws_parts', n: '電子零件抽屜', k: 'drawer', x: 322, c: '#3A4A58', c2: '#C8D0D8', code: 'AI-106', desc: '一百個小格子，電阻照色環排好。',
            acts: [
              { t: '分類電子零件', m: 15, fx: { mood: 2 }, skill: { work: 1, craft: 1 }, msg: ['電阻、電容、LED 各回各的家。', '學會看色環了：棕黑紅是一千歐姆。'] },
              { t: '找一顆備用馬達', m: 5, skill: { craft: 1 }, msg: ['在最下面那格找到一顆，還會轉。', '找到的馬達上貼著：「拆自第一代小核，敬禮。」'] }
            ] },
          { id: 'ws_cone', n: '測試跑道三角錐', k: 'cone', x: 397, c: '#F08030', c2: '#F4F4F4', code: 'AI-107', desc: '排成 S 彎，就是機器人的駕訓班。', states: ['收起來', '排成 S 彎'],
            acts: [
              { t: '排好或收起跑道', m: 3, set: 'toggle', fx: { energy: -1 }, msg: ['五個三角錐，間隔剛好兩個腳掌。', '收成一疊，放回角落。'] },
              { t: '讓小核二號跑 S 彎', m: 20, need: { state: 1, flag: 'ac_ai_walk', hint: '小核二號還不會走：先替它裝感測器，再載入模型晶片' }, fx: { mood: 8 }, skill: { code: 2 }, flag: { ac_ai_slalom: 1 }, msg: ['一個都沒撞倒！全工坊的人放下手邊的事鼓掌。', '第三個彎有點猶豫，但是它自己修正了。'], ex: 'laugh' }
            ] },
          { id: 'ws_charger', n: '電池充電櫃', k: 'locker', x: 440, c: '#3A4A58', c2: '#70F0A0', code: 'AI-108', desc: '每一格都有一顆在充電的電池，綠燈代表飽了。',
            acts: [
              { t: '檢查電池健康度', m: 15, skill: { work: 1, code: 1 }, msg: ['三號電池老了，貼上「退休」標籤。', '全部量過一輪，記在表格裡。'] },
              { t: '用行動電源應急供電', m: 5, need: { item: { 'ac.powerbank': 1 } }, fx: { mood: 3 }, skill: { code: 1 }, msg: ['接上自己的行動電源，小核二號的眼睛又亮了。', '工程師說：「好主意，我怎麼沒想到。」'] }
            ] },
          { id: 'ws_desk', n: '韌體燒錄電腦', k: 'desk', x: 525, c: '#2A3644', c2: '#70D0F0', code: 'AI-109', desc: '螢幕上是一行一行的程式，游標在閃。',
            acts: [
              { t: '寫避障程式', m: 60, need: { flag: 'ac_ai_bot2', hint: '小核二號要先裝好感測器，程式才有東西可以讀' }, fx: { energy: -8 }, skill: { code: 3 }, flag: { ac_ai_avoid: 1 }, msg: ['「如果前面有東西，就停下來想一想。」寫成了十二行程式。', '測試了七次，第七次它終於不撞垃圾桶了。'], ex: 'think' },
              { t: '工坊助教打工', m: 120, earn: 340, daily: 1, fx: { energy: -12 }, skill: { craft: 1, work: 2 }, msg: ['幫學弟妹找了一下午的接觸不良。', '今天的問題有八成是「線沒插好」。'] }
            ] }
        ] },

      /* ── 資料標註室 ── */
      { id: 'datalab', n: '資料標註室', desc: '一整面螢幕牆跑著照片和波形，安靜到只剩鍵盤聲；每個座位都放著一顆用來解壓的捏捏樂。', w: 650,
        theme: { wall: '#1A2634', wall2: '#101A26', floor: 'carpet', fc: '#2A3A4A', trim: '#60D0FF', light: 'neon', deco: 'glass' }, sign: 'DATA LAB',
        npc: [{ n: '莫以晴・資料科學家', x: 325, lines: ['模型只會學我們給它看的東西，所以資料要標得很誠實。', '標好的資料會送進核心機房訓練，訓練完再回來這裡評測。', '看到分不出來的照片就標「都不是」，不要硬猜。'], hours: [9, 21] }],
        objs: [
          { id: 'dl_desk', n: '標註工作站', k: 'desk', x: 60, c: '#22303E', c2: '#60D0FF', code: 'AI-121', desc: '雙螢幕，左邊是照片，右邊是一排標籤按鈕。',
            acts: [
              { t: '標註貓狗照片', m: 30, need: { flag: 'ac_ai_p1', hint: '先在主廳的研究員工作站擬定研究題目' }, skill: { code: 2 }, flag: { ac_ai_label: 1 }, game: { id: 'sort', bins: ['貓', '狗', '都不是'], items: [['橘貓', 0], ['虎斑貓', 0], ['黑貓', 0], ['暹羅貓', 0], ['柴犬', 1], ['黃金獵犬', 1], ['臘腸狗', 1], ['哈士奇', 1], ['兔子', 2], ['倉鼠', 2], ['貓頭鷹', 2], ['熱狗堡', 2]], n: 9 }, msg: ['連「貓頭鷹不是貓」「熱狗不是狗」都沒被騙到。', '這批資料標得很乾淨，可以送進機房訓練了。'], ex: 'think' },
              { t: '標註打工', m: 90, earn: 240, daily: 1, fx: { energy: -8 }, skill: { code: 1, work: 1 }, msg: ['今天標了五百張，夢裡應該都是貓。', '標到第三百張，出現一張同時有貓和狗的，舉手問了科學家。'] }
            ] },
          { id: 'dl_wall', n: '資料螢幕牆', k: 'screen', x: 40, y: 30, txt: 'DATASET', c: '#101A26', c2: '#60D0FF', code: 'AI-122', desc: '長條圖、散佈圖，還有一張一直在變的熱度圖。',
            acts: [
              { t: '看資料分布圖', m: 10, skill: { code: 1 }, msg: ['貓的照片是狗的三倍，難怪模型比較會認貓。', '長條圖最矮的那一根，就是下一步要補的資料。'] },
              { t: '找出離群值', m: 15, fx: { mood: 2 }, skill: { code: 2, read: 1 }, msg: ['散佈圖角落孤零零的那一點，是一張拍反了的照片。', '有一筆資料寫貓的體重是三百公斤，應該是多打了一個零。'] }
            ] },
          { id: 'dl_kiosk', n: 'AI 倫理小學堂', k: 'kiosk', x: 165, txt: 'ETHICS', c: '#22303E', c2: '#F0E080', code: 'AI-123', desc: '觸控螢幕上的互動教材，新來的實習生都要讀。',
            acts: [
              { t: '讀 AI 倫理守則', m: 15, skill: { read: 1 }, flag: { ac_ai_ethics: 1 }, msg: ['第一條：資料是人給的，要好好對待。', '最後一條：不確定的時候，讓人來做決定。'] },
              { t: '做情境練習題', m: 15, need: { flag: 'ac_ai_ethics', hint: '先把倫理守則讀過一遍' }, fx: { mood: 2 }, skill: { read: 1, code: 1 }, msg: ['題目：資料裡只有白天的照片，模型晚上會怎樣？答：會看不懂。', '練習題沒有分數，只有一句：「你有想過這個問題，很好。」'] }
            ] },
          { id: 'dl_sofa', n: '思考沙發', k: 'sofa', x: 225, c: '#2A3A4A', c2: '#60D0FF', code: 'AI-124', desc: '卡關的人都會來這裡躺一下，據說躺著比較容易想通。',
            acts: [
              { t: '捏捏樂放空', m: 10, fx: { mood: 6 }, msg: ['捏了一百下，腦袋裡的結鬆開一點。', '捏捏樂是一顆星球的形狀，被捏得扁扁的。'] },
              { t: '討論資料偏差', m: 25, need: { flag: 'ac_ai_ethics', hint: '先在小學堂讀過 AI 倫理守則，才跟得上討論' }, fx: { mood: 4 }, skill: { read: 2, biz: 1 }, msg: ['大家的結論：要多蒐集晚上拍的、下雨天拍的照片。', '你提的問題，科學家說要寫進下次的會議紀錄。'], ex: 'think' }
            ] },
          { id: 'dl_tree', n: '決策樹白板', k: 'whiteboard', x: 228, y: 44, c: '#F4F8F8', c2: '#60D0FF', code: 'AI-125', desc: '一棵倒著長的樹，每個分岔都是一個「是或不是」。',
            acts: [
              { t: '畫一棵決策樹', m: 20, skill: { code: 2 }, msg: ['「有鬍鬚嗎？」「會汪汪叫嗎？」三個問題就分出貓狗。', '畫到第四層，發現第二層問錯了，擦掉重來。'] },
              { t: '擦白板', m: 5, fx: { mood: 1 }, skill: { work: 1 }, msg: ['擦到一半，把還有用的那一塊留下來。', '板擦拍一拍，藍色的粉飛起來。'] }
            ] },
          { id: 'dl_cooler', n: '飲水機', k: 'cooler', x: 345, c: '#DCE8F0', c2: '#60D0FF', code: 'AI-126', desc: '上面貼著：「每標一百張，喝一口水。」',
            acts: [
              { t: '喝水休息', m: 2, fx: { energy: 2, mood: 1 }, msg: ['咕嚕咕嚕，水桶冒了一個大泡泡。', '眼睛離開螢幕三十秒，舒服多了。'] },
              { t: '幫大家換水桶', m: 10, fx: { energy: -3, mood: 3 }, skill: { work: 1 }, msg: ['二十公升的水桶，一口氣扛上去。', '換好之後，後面排隊的人對你點頭致謝。'] }
            ] },
          { id: 'dl_scan', n: '手寫樣本掃描機', k: 'copier', x: 395, c: '#C8D0D8', c2: '#22303E', code: 'AI-127', desc: '蒐集大家寫的數字，給模型練習認字。',
            acts: [
              { t: '掃描手寫數字樣本', m: 20, skill: { code: 1 }, flag: { ac_ai_digits: 1 }, msg: ['一百個人寫的「7」，有一百種寫法。', '掃到一張把「1」寫得像「7」的，標上問號。'] },
              { t: '寫 0 到 9 給模型認', m: 15, need: { flag: 'ac_ai_digits', hint: '先掃描過一批樣本，模型才認得字' }, fx: { mood: 5 }, skill: { art: 1, code: 1 }, msg: ['十個數字它認對九個，把你的「4」看成「9」。', '你故意寫得很醜，它還是認出來了，有點佩服。'], ex: 'laugh' }
            ] },
          { id: 'dl_plant', n: '會回報濕度的盆栽', k: 'plant', x: 470, c: '#4A9A6A', c2: '#22303E', code: 'AI-128', desc: '土裡插著感測器，渴了會在群組裡發訊息。', states: ['有點渴', '水分充足'],
            acts: [
              { t: '替盆栽澆水', m: 3, need: { state: 0 }, set: 1, skill: { garden: 1 }, msg: ['群組跳出通知：「謝謝，我活過來了。」', '澆到感測器的燈從紅變綠。'] },
              { t: '讀取一週濕度紀錄', m: 10, need: { state: 1 }, set: 0, skill: { code: 1 }, msg: ['曲線每到週末就往下掉，因為沒有人來上班。', '把資料存成表格，順便記下：該澆水的日子又到了。'] }
            ] },
          { id: 'dl_eval', n: '模型評測站', k: 'desk', x: 525, c: '#22303E', c2: '#70F0A0', code: 'AI-129', desc: '把模型沒看過的照片拿來考它，分數會顯示在螢幕上。',
            acts: [
              { t: '評測模型準確率', m: 30, need: { flag: 'ac_ai_trained', hint: '還沒有模型可以測：先到核心機房把模型訓練完' }, skill: { code: 2 }, flag: { ac_ai_eval: 1 }, msg: ['一千張沒看過的照片，答對九百四十張。', '答錯的那些，幾乎都是晚上拍的——和討論的一樣。'], ex: 'think' },
              { t: '把評測結果寫成報告', m: 30, need: { flag: 'ac_ai_eval', hint: '先跑過一次模型評測' }, give: { 'ac.paper': 1 }, daily: 1, skill: { read: 2 }, msg: ['準確率、錯誤分析、下一步建議，寫成一份研究成果報告。', '可以拿去主廳的原型展示櫃放，科學家幫你簽了名。'], ex: 'happy' }
            ] }
        ] },

      /* ── 核心機房（上鎖） ── */
      { id: 'core', n: '核心機房', desc: '冷氣強得要穿外套，一排排機櫃的綠燈像呼吸一樣閃；高架地板下是成綑的線路，走起來有空空的回音。', w: 590,
        theme: { wall: '#0E1822', wall2: '#081018', floor: 'metal', fc: '#2A3640', trim: '#40F0C0', light: 'neon', deco: 'stripe' }, sign: 'CORE ROOM',
        need: { flag: 'ac_ai_p2', hint: '機房有門禁：先在主廳的研究員工作站整理好感測紀錄，研究員才會開權限給你' },
        npc: [{ n: '柯宇・值班工程師', x: 542, lines: ['機房三不：不跑、不吃東西、不亂拔線。', '訓練要等資料標好才能開始，標註室標完了嗎？', '這裡的機器只跑研究院自己的模擬，不過風扇聲倒是很真實。'], hours: [9, 23] }],
        objs: [
          { id: 'co_train', n: '訓練主機', k: 'server', x: 60, c: '#16222E', c2: '#40F0C0', code: 'AI-141', desc: '八張運算卡，全力跑起來像一台吹風機。', states: ['閒置', '訓練中', '訓練完成'], dirt: true,
            acts: [
              { t: '開始訓練模型', m: 20, need: { state: 0, flag: 'ac_ai_label', hint: '還沒有資料可以訓練：先到資料標註室把貓狗照片標好' }, set: 1, skill: { code: 2 }, msg: ['風扇聲一下子拉高，螢幕上的損失曲線開始往下掉。', '第一輪跑完，模型還在亂猜，但是已經猜得比較有禮貌了。'] },
              { t: '調整學習率', m: 30, need: { state: 1 }, set: 2, skill: { code: 3 }, flag: { ac_ai_trained: 1 }, game: { id: 'timing', label: '學習率', verb: '鎖定', rounds: 4, zone: 0.12, speed: 1.1 }, msg: ['曲線平穩地降到底，沒有上下亂跳。', '工程師看了一眼：「這條曲線很漂亮，存起來。」'], ex: 'happy' },
              { t: '匯出模型晶片', m: 10, cost: 30, need: { state: 2 }, set: 0, give: { 'ac.chip': 1 }, skill: { code: 1 }, msg: ['付了晶片的材料費，模型被燒進一片指甲大的晶片裡。', '晶片還溫溫的，可以拿去工坊裝在小核二號身上。'] },
              { t: '清理散熱濾網', m: 15, clean: true, fx: { hygiene: -3 }, skill: { work: 1 }, msg: ['濾網上的灰可以捏成一顆球。', '清完之後，風扇聲小了一半。'] }
            ] },
          { id: 'co_store', n: '儲存陣列', k: 'server', x: 125, c: '#16222E', c2: '#60D0FF', code: 'AI-142', desc: '四十八顆硬碟，壞一顆沒關係，壞三顆就要跑了。',
            acts: [
              { t: '備份研究資料', m: 15, skill: { code: 1 }, flag: { ac_ai_backup: 1 }, msg: ['進度條跑完，資料現在有三份。', '工程師說：沒備份的資料，等於不存在。'] },
              { t: '依序重啟節點', m: 15, skill: { code: 2 }, msg: ['順序完全正確，四個節點的燈一起轉綠。', '照著順序一台一台按，沒有任何一台鬧脾氣。'] }
            ] },
          { id: 'co_console', n: '監控主控台', k: 'desk', x: 195, c: '#16222E', c2: '#40F0C0', code: 'AI-143', desc: '溫度、電力、網路，三條線一直畫下去。',
            acts: [
              { t: '看運算卡溫度', m: 5, skill: { code: 1 }, msg: ['七十二度，在安全範圍裡。', '第五張卡比較熱，可能是濾網該清了。'] },
              { t: '夜班監控打工', m: 120, need: { hour: [18, 23] }, earn: 380, daily: 1, fx: { energy: -12 }, skill: { code: 2, work: 1 }, msg: ['一整晚只響了一次警報，是有人忘了關門。', '盯著曲線兩小時，學會了用眼角看螢幕。'] }
            ] },
          { id: 'co_air', n: '精密空調', k: 'aircon', x: 170, y: 18, c: '#C8D8E0', c2: '#40F0C0', code: 'AI-144', desc: '一年三百六十五天都不能停的冷氣。', states: ['標準', '強冷'],
            acts: [
              { t: '切換風量', m: 1, set: 'toggle', fx: { mood: 1 }, msg: ['出風口的聲音變了，冷風往機櫃的方向灌。', '切回標準，耳朵輕鬆一點。'] },
              { t: '抄寫機房溫濕度', m: 5, skill: { work: 1 }, msg: ['二十二度、百分之四十五，填進值班表。', '比早上低了半度，一切正常。'] }
            ] },
          { id: 'co_ups', n: '不斷電系統', k: 'safe', x: 300, c: '#22303E', c2: '#F0E080', code: 'AI-145', desc: '停電的時候，它可以撐十五分鐘，夠大家把東西存好。', states: ['市電供電', '電池演練中'],
            acts: [
              { t: '啟動斷電演練', m: 10, need: { state: 0 }, set: 1, skill: { code: 1, work: 1 }, msg: ['「嗶——」切到電池，機櫃的燈一顆都沒熄。', '計時開始，看它能撐多久。'] },
              { t: '恢復市電', m: 5, need: { state: 1 }, set: 0, fx: { mood: 3 }, msg: ['切回來了，演練紀錄：撐了十六分鐘。', '比上次多一分鐘，電池還很健康。'] }
            ] },
          { id: 'co_pipes', n: '冷卻水管', k: 'pipes', x: 360, y: 12, c: '#3A6A8A', c2: '#C8D8E0', code: 'AI-146', desc: '藍色是冷水進、紅色是熱水出，摸起來真的不一樣。',
            acts: [
              { t: '檢查有沒有滲水', m: 10, skill: { work: 1 }, msg: ['每個接頭都用衛生紙擦過，全部是乾的。', '有一個接頭涼得結露，不是漏水，記錄一下。'] },
              { t: '貼上流向標籤', m: 15, skill: { craft: 1 }, flag: { ac_core_label: 1 }, msg: ['箭頭貼好，以後的人不用再猜了。', '貼歪了一張，撕起來重貼。'] }
            ] },
          { id: 'co_cable', n: '線材箱', k: 'crate', x: 365, txt: 'CABLE', c: '#22303E', c2: '#F0A030', code: 'AI-147', desc: '藍的是網路線、黃的是光纖，全部纏在一起。',
            acts: [
              { t: '把線材理整齊', m: 20, fx: { mood: 3 }, skill: { craft: 1, work: 1 }, msg: ['一條一條繞成圈，用魔鬼氈束好。', '理到最後，發現箱底有一條沒人認領的耳機線。'] },
              { t: '替線材貼編號', m: 10, skill: { work: 1 }, msg: ['兩頭都貼，這樣拔的時候才不會拔錯。', '貼到第四十條，標籤機沒帶子了。'] }
            ] },
          { id: 'co_ladder', n: '線槽檢修梯', k: 'ladder', x: 430, c: '#8A9AA0', code: 'AI-148', desc: '鋁梯，踩上去會「鏘」一聲，整個機房都聽得到。',
            acts: [
              { t: '爬上去檢查線槽', m: 10, fx: { energy: -2 }, skill: { work: 1 }, msg: ['線槽裡的線排得像麵條一樣整齊。', '在線槽上找到一支別人忘記的螺絲起子。'] },
              { t: '換一根燈管', m: 15, fx: { mood: 2 }, skill: { craft: 1 }, msg: ['一直閃的那根換掉了，機房終於不像恐怖片。', '新燈管亮起來，地板的反光都變清楚了。'] }
            ] },
          { id: 'co_log', n: '門禁紀錄機', k: 'kiosk', x: 485, txt: 'LOG', c: '#16222E', c2: '#40F0C0', code: 'AI-149', desc: '進出都要刷卡，機器會記得每一個人待了多久。',
            acts: [
              { t: '刷卡簽到', m: 2, fx: { mood: 1 }, flag: { ac_core_sign: 1 }, msg: ['「嗶」，螢幕顯示：歡迎，實習研究員。', '名字出現在今天的進出名單上。'] },
              { t: '查誰最常加班', m: 5, fx: { mood: 3 }, skill: { read: 1 }, msg: ['第一名是值班工程師，第二名是清潔機器人。', '上個月待最久的人，在這裡待了一百六十個小時。'] }
            ] }
        ] }
    ]
  }
});

/* ══ 藍核遊戲工作室、電子商城 ══ */
(window.NEON_PACKS = window.NEON_PACKS || []).push({
  did: 'academy',
  items: {
    'ac.feedback': { n: '試玩回饋單' },
    'ac.nekodoll': { n: '貓咪郵差娃娃' },
    'ac.paste': { n: '散熱膏與束帶' }
  },
  rooms: {
    gamedev: [
      /* ── 音效錄音間 ── */
      { id: 'sound', n: '音效錄音間', desc: '牆上貼滿蛋盒形的吸音棉，桌上擺著椰子殼、舊皮鞋和一袋玉米粉——全部都是做音效的道具。', w: 630,
        theme: { wall: '#2A2440', wall2: '#1C1830', floor: 'carpet', fc: '#3A3458', trim: '#F0C050', light: 'dim', deco: 'panel' }, sign: 'SOUND LAB',
        npc: [{ n: '宋知音・音效設計', x: 512, lines: ['踩雪的聲音？捏玉米粉就對了。', '音效要等企劃定案才能做，不然錄了也是白錄。', '順序是：先錄音效，再作主題曲，最後接進遊戲。'], hours: [11, 24] }],
        objs: [
          { id: 'sn_foley', n: '擬音道具檯', k: 'workbench', x: 60, c: '#3A3458', c2: '#C8A060', code: 'GD-101', desc: '每一樣東西都不是拿來做它本來該做的事。',
            acts: [
              { t: '用椰子殼做馬蹄聲', m: 10, fx: { mood: 6 }, skill: { music: 1 }, msg: ['「叩囉、叩囉」，閉上眼睛真的有一匹馬。', '節奏一亂，馬就變成了三條腿。'], ex: 'laugh' },
              { t: '錄貓咪郵差的腳步聲', m: 30, need: { flag: 'ac_gd_plan', hint: '企劃還沒定案：先在主廳的開發電腦寫好遊戲企劃' }, skill: { music: 1, craft: 1 }, flag: { ac_gd_sfx: 1 }, game: { id: 'memory', pairs: 6 }, msg: ['用指尖敲軟墊，每一種地板都配到對的聲音。', '草地、木板、屋瓦，貓咪走到哪都有自己的腳步聲了。'], ex: 'happy' }
            ] },
          { id: 'sn_mic', n: '收音麥克風', k: 'mic', x: 170, c: '#C8C8D0', c2: '#3A3458', code: 'GD-102', desc: '毛茸茸的防風罩，大家都叫它「死掉的貓」——真的是這樣叫。',
            acts: [
              { t: '錄「喵」的十二種語氣', m: 20, fx: { mood: 6 }, skill: { act: 2 }, msg: ['開心的喵、疑惑的喵、信送錯了的喵。', '第九種「不想上班的喵」，你錄得特別傳神。'], ex: 'laugh' },
              { t: '錄遊戲開場旁白', m: 25, need: { flag: 'ac_gd_sfx', hint: '先把貓咪的腳步聲錄好，旁白才知道要配在哪裡' }, skill: { act: 2 }, flag: { ac_gd_narr: 1 }, msg: ['「在這座城市，每一封信，都由一隻貓負責。」一次過。', '唸到第三遍，聲音裡終於有了故事感。'] }
            ] },
          { id: 'sn_synth', n: '合成器', k: 'synth', x: 210, c: '#2A2440', c2: '#F0C050', code: 'GD-103', desc: '旋鈕多到數不完，轉錯一顆，貓叫就會變成外星人。',
            acts: [
              { t: '調一個八位元音色', m: 15, skill: { music: 1, code: 1 }, msg: ['方波加一點顫音，就是懷舊遊戲機的味道。', '存成預設音色，取名「貓步 01」。'] },
              { t: '作貓咪送信員主題曲', m: 45, need: { flag: 'ac_gd_sfx', hint: '先在擬音道具檯錄好貓咪的腳步聲' }, skill: { music: 3 }, flag: { ac_gd_bgm: 1 }, game: { id: 'rhythm', bpm: 120, len: 25, lanes: 4, title: '貓咪送信員主題曲' }, msg: ['輕快的旋律配上腳步聲，貓咪好像真的在屋頂上跑。', '主企劃聽完第一遍，就開始跟著抖腳。'], ex: 'happy' }
            ] },
          { id: 'sn_wave', n: '音軌螢幕', k: 'screen', x: 205, y: 44, txt: 'WAVE', c: '#1C1830', c2: '#70F0A0', code: 'GD-104', desc: '十幾條音軌疊在一起，每一條顏色都不一樣。',
            acts: [
              { t: '剪掉雜音', m: 20, skill: { code: 1, music: 1 }, msg: ['把冷氣聲和某人的噴嚏剪掉了。', '剪完再聽，安靜得很乾淨。'] },
              { t: '替音檔取名歸檔', m: 15, fx: { mood: 2 }, skill: { work: 1 }, flag: { ac_gd_named: 1 }, msg: ['「cat_step_grass_01」，以後找檔案不用再靠通靈。', '兩百個檔案全部改完，資料夾看起來好舒服。'] }
            ] },
          { id: 'sn_mixer', n: '混音台', k: 'dj', x: 300, c: '#2A2440', c2: '#E06AA0', code: 'GD-105', desc: '音樂、音效、語音，三條總線在這裡會合。',
            acts: [
              { t: '試聽整體音量', m: 10, skill: { music: 1 }, msg: ['音樂太大聲，腳步聲被蓋住了，往下拉一點。', '戴耳機聽一次，用喇叭再聽一次。'] },
              { t: '把聲音接進遊戲', m: 40, need: { flag: 'ac_gd_bgm', hint: '主題曲還沒寫：先在合成器上作出主題曲' }, fx: { energy: -5 }, skill: { code: 2, music: 1 }, flag: { ac_gd_audio: 1 }, msg: ['貓咪一跳，「咚」；信一投，「叮」。遊戲突然活了過來。', '有聲音之後，同一個畫面看起來好玩了兩倍。'], ex: 'laugh' }
            ] },
          { id: 'sn_speaker', n: '監聽喇叭', k: 'speaker', x: 400, c: '#2A2A2A', c2: '#F0C050', code: 'GD-106', desc: '音效設計說：便宜喇叭上好聽，才是真的好聽。', states: ['關著', '開著'],
            acts: [
              { t: '開關喇叭', m: 1, set: 'toggle', fx: { mood: 1 }, msg: ['「咚」的一聲，低音單體動了一下。', '關掉之後，耳朵嗡嗡的。'] },
              { t: '放主題曲給大家聽', m: 10, need: { state: 1, flag: 'ac_gd_bgm', hint: '主題曲還沒寫好' }, fx: { mood: 10 }, msg: ['隔壁辦公室的人敲門問：「這首什麼時候上架？」', '全工作室不知不覺都在哼。'], ex: 'happy' }
            ] },
          { id: 'sn_props', n: '道具抽屜', k: 'drawer', x: 450, c: '#3A3458', c2: '#C8A060', code: 'GD-107', desc: '抽屜上貼著：「不是垃圾，不要丟。」',
            acts: [
              { t: '找會發出怪聲的東西', m: 10, fx: { mood: 4 }, skill: { craft: 1 }, msg: ['一把會「咿——」的舊剪刀，完美的開門聲。', '搖一搖鑰匙圈，剛好是金幣掉落的聲音。'] },
              { t: '整理道具', m: 20, earn: 80, daily: 1, skill: { work: 1 }, msg: ['照「會響的」「會沙沙的」「會嘎吱的」分三類。', '整理完領到一點工讀金，和一顆多出來的椰子殼。'] }
            ] },
          { id: 'sn_curtain', n: '吸音簾', k: 'curtain', x: 530, y: 24, c: '#3A3458', c2: '#F0C050', code: 'GD-108', desc: '厚得像棉被，拉上之後連回音都沒有。', states: ['拉開', '拉上'],
            acts: [
              { t: '拉動吸音簾', m: 1, set: 'toggle', fx: { mood: 1 }, msg: ['簾子一拉上，房間的聲音瞬間「乾」了。', '拉開之後，走廊的腳步聲又回來了。'] },
              { t: '在簾子後面大叫', m: 3, need: { state: 1 }, fx: { mood: 7 }, msg: ['用盡全力喊了一聲，外面的人完全沒聽到。', '喊完很舒服，壓力都被簾子吸走了。'], ex: 'laugh' }
            ] }
        ] },

      /* ── 試玩交誼廳 ── */
      { id: 'playtest', n: '試玩交誼廳', desc: '下班後大家都窩在這裡：彈珠台、舊街機、一張坑坑疤疤的撞球桌，還有一面釘滿玩家回饋的軟木板。', w: 710,
        theme: { wall: '#1E3050', wall2: '#14203A', floor: 'wood', fc: '#5A4A6A', trim: '#70F0A0', light: 'neon', deco: 'stripe' }, sign: 'PLAYTEST',
        npc: [{ n: '戴小默・測試員', x: 260, lines: ['我的工作就是想辦法把遊戲玩壞。', '試玩版打包出來之後，帶來這裡辦試玩會吧。', '玩家寫的回饋單不要丟，那是最老實的企劃書。'], hours: [12, 26] }],
        objs: [
          { id: 'pl_tv', n: '試玩電視', k: 'tv', x: 60, c: '#14203A', c2: '#70F0A0', code: 'GD-121', desc: '接著四支手把，其中一支的搖桿會自己往左飄。',
            acts: [
              { t: '玩同事做的小遊戲', m: 20, fx: { mood: 8 }, msg: ['一個只能往右跳的遊戲，竟然玩了二十分鐘。', '破了同事的紀錄，他說那是 Bug。'], ex: 'laugh' },
              { t: '舉辦試玩會', m: 60, need: { item: { 'ac.demo': 1 } }, earn: 200, daily: 1, give: { 'ac.feedback': 1 }, fx: { energy: -6 }, skill: { biz: 2 }, flag: { ac_gd_playtest: 1 }, msg: ['來了十二個玩家，有人一路玩到最後一關不肯走。', '收回一疊回饋單，第一張寫著：「貓可以再胖一點嗎？」'], ex: 'happy' }
            ] },
          { id: 'pl_sofa', n: '觀察席沙發', k: 'sofa', x: 160, c: '#3A4A7A', c2: '#70F0A0', code: 'GD-122', desc: '坐在玩家後面，不能出聲、不能提示，只能偷偷記筆記。',
            acts: [
              { t: '癱著休息', m: 20, fx: { energy: 8, mood: 2 }, msg: ['靠著抱枕，聽彈珠台叮叮咚咚。', '閉眼之前還在想第三關的平衡。'], ex: 'sleepy' },
              { t: '把貓咪郵差娃娃擺上沙發', m: 5, need: { item: { 'ac.nekodoll': 1 } }, fx: { mood: 6 }, flag: { ac_neko_sofa: 1 }, msg: ['娃娃坐在正中間，從此試玩會多了一位吉祥物。', '美術路過，順手幫它調了一下帽子的角度。'], ex: 'smile' },
              { t: '觀察玩家的反應', m: 20, need: { flag: 'ac_gd_playtest', hint: '先辦過一場試玩會（帶著主廳打包好的試玩版來）' }, skill: { biz: 1, read: 1 }, msg: ['大家都在同一個轉角掉下去，那裡該放一個提示。', '有人笑出聲的地方，你在筆記上畫了一顆星。'], ex: 'think' }
            ] },
          { id: 'pl_cork', n: '玩家回饋板', k: 'cork', x: 173, y: 40, c: '#A07A4A', c2: '#F4F0E0', code: 'GD-123', desc: '粉紅色是稱讚、黃色是建議、藍色是 Bug，藍色最多。',
            acts: [
              { t: '貼一張感謝小卡', m: 5, fx: { mood: 4 }, msg: ['「謝謝你找到那個讓貓飛上天的 Bug。」', '畫了一隻敬禮的貓。'] },
              { t: '整理玩家回饋', m: 30, need: { item: { 'ac.feedback': 1 } }, take: { 'ac.feedback': 1 }, skill: { biz: 2, code: 1 }, flag: { ac_gd_feedback: 1 }, game: { id: 'sort', bins: ['Bug', '建議', '稱讚'], items: [['貓卡在牆壁裡', 0], ['存檔讀不回來', 0], ['分數變成負的', 0], ['按暫停沒有反應', 0], ['希望可以換帽子', 1], ['想要更多關卡', 1], ['可以加排行榜嗎', 1], ['希望有夜間模式', 1], ['貓咪太可愛了', 2], ['音樂很好聽', 2], ['玩到忘記吃飯', 2]], n: 9 }, msg: ['每一張都釘到對的顏色區，下一版該修什麼一目了然。', '主企劃看完回饋板，把三個建議寫進了下一版。'], ex: 'think' }
            ] },
          { id: 'pl_pinball', n: '彈珠台', k: 'pinball', x: 280, c: '#7A3A8A', c2: '#F0E060', code: 'GD-124', desc: '主企劃說：所有關卡設計的道理，都在這張檯面上。',
            acts: [
              { t: '打一局彈珠台', m: 10, cost: 10, fx: { mood: 8 }, msg: ['連續擊中三個標靶，燈全亮了。', '最後一顆球從正中間溜走，全場一起「啊——」。'], ex: 'laugh' },
              { t: '研究檯面的動線', m: 15, skill: { code: 1, art: 1 }, msg: ['球總是會回到最危險的地方，這就是設計。', '把檯面畫成一張關卡流程圖。'] }
            ] },
          { id: 'pl_retro', n: '舊街機', k: 'arcade', x: 345, txt: 'RETRO', c: '#2A2A4A', c2: '#F06A6A', code: 'GD-125', desc: '三十年前的機台，按鈕被打到凹下去。',
            acts: [
              { t: '挑戰同事的最高分', m: 15, fx: { mood: 7 }, msg: ['差三百分。排行榜第一名的名字是「AAA」。', '這次把名字打上去了：第四名。'] },
              { t: '拆開看電路板', m: 20, skill: { craft: 1, code: 1 }, msg: ['整個遊戲裝在一張比課本小的板子上。', '吹掉灰塵再裝回去，畫面的雜訊不見了。'] }
            ] },
          { id: 'pl_juke', n: '投稿點唱機', k: 'jukebox', x: 415, c: '#3A4A7A', c2: '#F0C050', code: 'GD-126', desc: '裡面的歌都是員工和朋友自己錄的，歡迎投稿。',
            acts: [
              { t: '點播貓咪送信員主題曲', m: 5, need: { flag: 'ac_gd_bgm', hint: '主題曲還沒寫：到音效錄音間的合成器作曲' }, fx: { mood: 8 }, msg: ['前奏一下，整個交誼廳的人都跟著點頭。', '測試員說他已經聽到會倒著哼了。'] },
              { t: '投稿《鐘樓下》試聽帶', m: 5, need: { item: { 'ac.demotape': 1 } }, take: { 'ac.demotape': 1 }, fx: { mood: 12 }, flag: { ac_song_juke: 1 }, msg: ['你的歌被編成 B-12 號。第一個點播的人是主企劃。', '試聽帶放進去的那一刻，有種「出道了」的感覺。'], ex: 'happy' }
            ] },
          { id: 'pl_pool', n: '撞球桌', k: 'pooltable', x: 485, c: '#2A6A5A', c2: '#5A3A2A', code: 'GD-127', desc: '桌布上的咖啡漬是某次熬夜上市留下的紀念。',
            acts: [
              { t: '打一局撞球', m: 30, fx: { mood: 8 }, skill: { sport: 1 }, msg: ['輸的人要負責修今天最難的那個 Bug。你贏了。', '一桿清台！……才怪，進了兩顆。'], ex: 'laugh' },
              { t: '在球桌旁開站立會議', m: 15, fx: { mood: 3 }, skill: { biz: 1 }, msg: ['每個人講三句話：昨天做了什麼、今天要做什麼、卡在哪裡。', '會議十分鐘結束，因為站著會累。'] }
            ] },
          { id: 'pl_dart', n: '飛鏢靶', k: 'dartboard', x: 525, y: 44, c: '#2A2A2A', c2: '#70F0A0', code: 'GD-128', desc: '靶心貼著一張便利貼：「下一個功能」。',
            acts: [
              { t: '射飛鏢決定誰修 Bug', m: 10, fx: { mood: 6 }, msg: ['射中的是美術的名字，他說這不公平。', '三鏢都射在「大家一起修」上。'], ex: 'laugh' },
              { t: '練準度', m: 15, skill: { sport: 1 }, msg: ['站穩、手肘固定、只動前臂。', '連中兩次二十分，第三次射到牆上的海報。'] }
            ] },
          { id: 'pl_claw', n: '員工娃娃機', k: 'claw', x: 620, txt: 'NEKO', c: '#3A4A7A', c2: '#F0A0C0', code: 'GD-129', desc: '裡面是還沒上市的周邊樣品，夾得到算你的。',
            acts: [
              { t: '夾貓咪郵差娃娃', m: 10, cost: 30, give: { 'ac.nekodoll': 1 }, game: { id: 'claw', prizes: ['貓咪郵差娃娃', '信封抱枕', '郵筒鑰匙圈', '像素貓徽章'], tries: 3 }, msg: ['抱著戰利品，同事說這隻的打樣只做了二十個。', '爪子鬆了一下，還好最後勾到吊牌。'], ex: 'happy' },
              { t: '幫忙補貨', m: 15, fx: { mood: 2 }, skill: { work: 1 }, msg: ['把娃娃擺成「看起來很好夾」的角度。', '補完貨，偷偷記住了最好夾的那一隻的位置。'] }
            ] }
        ] }
    ],

    techmall: [
      /* ── 維修工坊 ── */
      { id: 'repair', n: '維修工坊', desc: '櫃檯後面的小工坊，放大鏡燈下躺著拆到一半的手機；學徒說，沒有修不好的東西，只有還沒找到的螺絲。', w: 670,
        theme: { wall: '#DCE4EA', wall2: '#3A4A5A', floor: 'concrete', fc: '#A8B0B8', trim: '#F08030', light: 'cool', deco: 'panel' }, sign: 'REPAIR',
        npc: [{ n: '羅小螺・維修學徒', x: 470, lines: ['螺絲要照拆下來的順序排，不然裝回去會多一顆。', '自己組的電腦帶來，上散熱膏、跑燒機，我教你。', '研究院的人常來買感測器，聽說在做什麼二號。'], hours: [11, 21] }],
        objs: [
          { id: 'rp_counter', n: '零件櫃檯', k: 'counter', x: 60, c: '#3A4A5A', c2: '#F08030', code: 'TM-101', desc: '玻璃檯面下壓著價目表，和一張「不二價，但可以聊天」。',
            acts: [
              { t: '買感測器模組', m: 5, cost: 260, give: { 'ac.sensor': 1 }, msg: ['距離感測器一顆，附四條跳線。', '學徒說：「研究院的機器人工坊就是用這一款。」'] },
              { t: '買散熱膏與束帶', m: 3, cost: 90, give: { 'ac.paste': 1 }, msg: ['一小管散熱膏，夠塗三次；束帶送你十條。', '包裝上寫著：「一顆豆子大就好。」'] },
              { t: '幫忙收件登記', m: 40, earn: 130, daily: 1, skill: { work: 1, biz: 1 }, msg: ['問清楚症狀、寫好單子、貼上編號，今天收了九件。', '有位阿姨的手機只是沒開機，當場修好。'] }
            ] },
          { id: 'rp_bench', n: '維修檯', k: 'workbench', x: 175, c: '#5A6A78', c2: '#F0E080', code: 'TM-102', desc: '防靜電墊、放大鏡燈，和一個裝螺絲的磁鐵盤。',
            acts: [
              { t: '修理故障耳機', m: 30, earn: 150, daily: 1, skill: { craft: 2 }, game: { id: 'puzzle', title: '耳機電路' }, msg: ['斷掉的線重新接好，左耳又有聲音了。', '客人試聽之後，露出了「終於」的表情。'], ex: 'think' },
              { t: '替自組電腦上散熱膏', m: 20, need: { item: { 'ac.pc': 1, 'ac.paste': 1 } }, take: { 'ac.paste': 1 }, skill: { craft: 2 }, flag: { ac_pc_cool: 1 }, msg: ['擠一顆豆子大，風扇壓上去轉半圈，再把線用束帶理好。', '機殼裡乾乾淨淨，阿哲師傅經過看了一眼，點頭。'], ex: 'smile' }
            ] },
          { id: 'rp_tools', n: '精密工具牆', k: 'toolwall', x: 180, y: 40, c: '#3A4A5A', c2: '#C8D0D8', code: 'TM-103', desc: '二十四種起子頭，星形的、三角的、Y 字的。',
            acts: [
              { t: '認識起子頭', m: 10, skill: { craft: 1 }, msg: ['原來有些螺絲是故意設計成不讓人拆的。', '最小的那支，起子頭比針還細。'] },
              { t: '整理起子頭', m: 10, fx: { mood: 2 }, skill: { work: 1 }, msg: ['照大小排回磁條上。', '少了一支 Y 字頭，在維修檯的縫裡找到了。'] }
            ] },
          { id: 'rp_test', n: '測試電腦', k: 'desk', x: 290, c: '#3A4A5A', c2: '#70D0F0', code: 'TM-104', desc: '接著各種診斷工具，螢幕上是密密麻麻的溫度數字。',
            acts: [
              { t: '查故障代碼', m: 15, skill: { code: 1 }, msg: ['嗶三長一短：記憶體沒插好。', '代碼表貼在螢幕旁邊，已經被翻到起毛。'] },
              { t: '替自組電腦跑燒機測試', m: 60, need: { item: { 'ac.pc': 1 }, flag: 'ac_pc_cool', hint: '還不能燒機：先在維修檯替自組電腦上好散熱膏' }, skill: { code: 2 }, flag: { ac_pc_tuned: 1 }, game: { id: 'timing', label: '燒機測試', verb: '記錄', rounds: 4, zone: 0.14, speed: 1 }, msg: ['滿載一小時，溫度穩穩停在六十八度。', '測試通過！學徒說這台可以去會員沙龍參加跑分賽了。'], ex: 'happy' }
            ] },
          { id: 'rp_board', n: '維修進度白板', k: 'whiteboard', x: 288, y: 44, c: '#F4F8F8', c2: '#F08030', code: 'TM-105', desc: '每一件待修品一行：收件、檢測、等料、完修。',
            acts: [
              { t: '更新維修進度', m: 5, skill: { work: 1 }, msg: ['把三號單從「等料」移到「完修」。', '今天完修五件，白板空了一半。'] },
              { t: '寫下取件提醒', m: 5, fx: { mood: 1 }, flag: { ac_rp_note: 1 }, msg: ['「七號單：客人說週五來拿，要先充飽電。」', '字寫大一點，阿哲師傅才看得到。'] }
            ] },
          { id: 'rp_shelf', n: '待修品貨架', k: 'shelf', x: 395, c: '#5A6A78', c2: '#C8D0D8', code: 'TM-106', desc: '每一樣都綁著一張寫了症狀的牌子。',
            acts: [
              { t: '替待修品分類', m: 20, fx: { mood: 2 }, skill: { work: 1 }, msg: ['換電池的一區、換螢幕的一區、只是需要清灰塵的一區。', '最後一類最多，果然。'] },
              { t: '貼取件標籤', m: 10, skill: { work: 1 }, msg: ['名字、電話、修了什麼，一張一張貼好。', '貼完對過一遍單號，沒有貼錯。'] }
            ] },
          { id: 'rp_bins', n: '電子回收桶', k: 'bins', x: 490, c: '#3A6A5A', c2: '#D8E0D0', code: 'TM-107', desc: '舊電池、舊線材、修不回來的主機板，都有地方去。',
            acts: [
              { t: '回收舊電池', m: 5, fx: { mood: 3 }, flag: { ac_ewaste: 1 }, msg: ['電池的兩極先貼上膠帶，再投進去。', '把抽屜裡放了三年的舊電池都清掉了。'] },
              { t: '拆解舊主機板', m: 30, earn: 90, daily: 1, skill: { craft: 1 }, msg: ['把還能用的零件拆下來，剩下的分類回收。', '拆到一顆還很新的風扇，學徒說可以留著當備品。'] }
            ] },
          { id: 'rp_screws', n: '螺絲抽屜', k: 'drawer', x: 585, c: '#3A4A5A', c2: '#F08030', code: 'TM-108', desc: '一千種螺絲，每一種看起來都一樣，直到你要用的時候。',
            acts: [
              { t: '找那顆不見的螺絲', m: 10, skill: { craft: 1 }, msg: ['比對了長度和螺紋，找到一顆一模一樣的。', '原本那顆，後來在鞋底發現了。'] },
              { t: '把螺絲照規格分格', m: 15, fx: { mood: 2 }, skill: { work: 1 }, msg: ['用磁鐵吸起來，一格一格放回去。', '分完之後，抽屜拉開像一盒巧克力。'] }
            ] }
        ] },

      /* ── 會員體驗沙龍（上鎖） ── */
      { id: 'member', n: '會員體驗沙龍', desc: '刷會員卡才會開的玻璃門後面，是新品搶先體驗區，和每個月一次的自組電腦跑分賽舞台。', w: 710,
        theme: { wall: '#F0F0F4', wall2: '#1E2A3A', floor: 'carpet', fc: '#3A4A6A', trim: '#2AB0E0', light: 'neon', deco: 'glass' }, sign: 'MEMBERS',
        need: { flag: 'ac_mall_member', hint: '這扇門要刷會員卡：先在主廳的結帳櫃檯辦一張' },
        npc: [{ n: '顧悠・會員服務專員', x: 422, lines: ['會員咖啡一天一罐，請不要假裝是第一次來。', '跑分賽歡迎自己組的電腦，但是要先通過燒機測試喔。', '新品都可以摸，問卷填一下，我們會很感謝。'], hours: [11, 22] }],
        objs: [
          { id: 'mb_stage', n: '跑分賽舞台', k: 'stage', x: 60, c: '#1E2A3A', c2: '#2AB0E0', code: 'TM-121', desc: '台上一排改裝機，燈光比效能還搶眼。',
            acts: [
              { t: '看別人的改裝機', m: 15, fx: { mood: 5 }, skill: { craft: 1 }, msg: ['有一台做成水族箱的樣子，裡面真的有塑膠魚。', '最安靜的那台，機殼是用木頭做的。'] },
              { t: '帶電腦參加跑分賽', m: 60, need: { item: { 'ac.pc': 1 }, flag: 'ac_pc_tuned', hint: '參賽資格：自組電腦要先在維修工坊通過燒機測試' }, earn: 480, daily: 1, fx: { energy: -6, mood: 10 }, skill: { code: 2, biz: 1 }, flag: { ac_pc_champ: 1 }, msg: ['分數出來的時候全場「喔——」了一聲，你拿到今天的優勝獎金。', '評審特別稱讚：線理得很漂亮，溫度很穩。'], ex: 'laugh' }
            ] },
          { id: 'mb_rank', n: '跑分排行螢幕', k: 'screen', x: 80, y: 36, txt: 'RANKING', c: '#1E2A3A', c2: '#70F0A0', code: 'TM-122', desc: '即時更新，第一名的名字會閃。',
            acts: [
              { t: '看跑分排行', m: 5, fx: { mood: 2 }, skill: { code: 1 }, msg: ['第一名的分數後面有好多個零。', '排行榜上有個人叫「我只是來吹冷氣的」。'] },
              { t: '登錄自己的分數', m: 3, need: { flag: 'ac_pc_champ', hint: '先帶電腦上台參加一次跑分賽' }, fx: { mood: 8 }, flag: { ac_pc_ranked: 1 }, msg: ['你的名字出現在榜上，還閃了三下。', '拍下螢幕，這張要留作紀念。'], ex: 'happy' }
            ] },
          { id: 'mb_coffee', n: '會員咖啡吧', k: 'coffee', x: 245, c: '#1E2A3A', c2: '#E6B35A', code: 'TM-123', desc: '會員每天可以領一罐，機器會認卡。',
            acts: [
              { t: '領會員咖啡', m: 5, give: { 'ac.coffee': 1 }, daily: 1, msg: ['刷卡，「喀咚」，一罐黑咖啡。', '機器顯示：今日額度已使用，明天見。'] },
              { t: '試喝新品氣泡咖啡', m: 10, cost: 30, fx: { mood: 6, energy: 6 }, msg: ['咖啡加氣泡水，第一口很怪，第三口上癮。', '專員問感想，你說：「像在喝會醒的汽水。」'], ex: 'x22a' }
            ] },
          { id: 'mb_vip', n: '沙龍霓虹燈', k: 'neon', x: 440, y: 30, txt: 'VIP', c: '#2AB0E0', code: 'TM-124', desc: '其實只要辦卡就進得來，但是燈還是寫 VIP。', states: ['熄燈', '亮燈'],
            acts: [
              { t: '切換霓虹燈', m: 1, set: 'toggle', fx: { mood: 2 }, msg: ['藍色的光灑在沙發上。', '燈熄了，沙龍變得像普通的休息室。'] },
              { t: '在燈下自拍', m: 5, need: { state: 1 }, fx: { mood: 4 }, skill: { photo: 1 }, msg: ['擺了一個「我很重要」的姿勢。', '藍光打在臉上，看起來像科幻片主角。'] }
            ] },
          { id: 'mb_sofa', n: '體驗沙發', k: 'sofa', x: 320, c: '#3A4A6A', c2: '#2AB0E0', code: 'TM-125', desc: '扶手裡藏著無線充電板，坐著就能幫手機充電。',
            acts: [
              { t: '試用按摩椅墊', m: 20, fx: { energy: 12, mood: 4 }, msg: ['肩頸那一段剛好按到最痠的地方。', '按到一半睡著了，醒來時椅墊已經自動關掉。'], ex: 'sleepy' },
              { t: '翻新品型錄', m: 15, skill: { biz: 1, code: 1 }, msg: ['下一季的主打是可以捲起來的螢幕。', '規格表看得懂七成了，有進步。'] }
            ] },
          { id: 'mb_demo', n: '新品體驗電視', k: 'tv', x: 440, c: '#1E2A3A', c2: '#F06AB0', code: 'TM-126', desc: '接著還沒上市的掌上遊戲機，旁邊站著一個假裝沒在看你的專員。',
            acts: [
              { t: '試玩未上市遊戲機', m: 25, fx: { mood: 10 }, msg: ['手把的震動細到可以分辨下雨和下雪。', '玩到被專員客氣地提醒：後面還有人排隊。'], ex: 'laugh' },
              { t: '填體驗問卷', m: 10, earn: 60, daily: 1, skill: { biz: 1 }, msg: ['「握感如何？」你寫了滿滿五行。', '填完拿到一張小額禮券，直接折現。'] }
            ] },
          { id: 'mb_points', n: '會員問答機', k: 'kiosk', x: 545, txt: 'QUIZ', c: '#1E2A3A', c2: '#F0E060', code: 'TM-127', desc: '每天一次科技小問答，答對送小禮物。',
            acts: [
              { t: '查會員等級', m: 3, fx: { mood: 2 }, flag: { ac_mall_points: 1 }, msg: ['目前是「銅螺絲」等級，再升一級是「銀螺絲」。', '螢幕上的小機器人跟你揮手。'] },
              { t: '每日科技問答', m: 10, give: { snack: 1 }, daily: 1, skill: { code: 1 }, game: { id: 'quiz', qs: [
                ['電腦的「CPU」是指什麼？', ['中央處理器', '螢幕', '鍵盤'], 0],
                ['「Wi-Fi」主要用來做什麼？', ['無線上網', '替手機充電', '加熱食物'], 0],
                ['1 GB 大約等於多少 MB？', ['約 10 MB', '約 1000 MB', '約 100 萬 MB'], 1],
                ['電腦的記憶體（RAM）主要負責什麼？', ['暫時存放執行中的資料', '把文件印出來', '讓喇叭發出聲音'], 0],
                ['一般鍵盤上最長的按鍵是哪一個？', ['空白鍵', 'Enter 鍵', 'Esc 鍵'], 0],
                ['藍牙屬於哪一種技術？', ['短距離無線傳輸', '有線網路', '太陽能發電'], 0],
                ['USB 隨身碟的主要用途是？', ['儲存和攜帶檔案', '量體溫', '連接電話線'], 0],
                ['螢幕解析度越高，通常代表什麼？', ['畫面的像素越多、越細緻', '螢幕越重', '聲音越大'], 0]
              ], pick: 4 }, msg: ['答對了！掉下來一包印著螺絲圖案的餅乾。', '最後一題猶豫了一下，還好相信了直覺。'] }
            ] },
          { id: 'mb_case', n: '限量公仔展示櫃', k: 'case', x: 605, c: '#1E2A3A', c2: '#F0E060', code: 'TM-128', desc: '歷代機器人公仔，第一代的頭是方的。',
            acts: [
              { t: '看限量版公仔', m: 10, fx: { mood: 4 }, skill: { art: 1 }, msg: ['金色限定版只做了一百隻，底座有編號。', '第三代公仔的手可以轉，以前的不行。'] },
              { t: '把自己夾到的公仔借展', m: 5, need: { item: { 'ac.figure': 1 } }, fx: { mood: 6 }, flag: { ac_figure_vip: 1 }, msg: ['專員幫它立了一張小牌子：「會員私人收藏」。', '你的公仔站在歷代限量版旁邊，一點都不輸。'], ex: 'happy' }
            ] }
        ] }
    ]
  }
});

/* ══ 全息VR館、智慧家居體驗館 ══ */
(window.NEON_PACKS = window.NEON_PACKS || []).push({
  did: 'academy',
  items: {
    'ac.staffcard': { n: 'VR 館工讀員識別證' },
    'ac.tomato': { n: '露台小番茄', eat: { hunger: 4, mood: 3 } },
    'ac.cookie': { n: '智慧烤箱餅乾', eat: { hunger: 8, mood: 6 } }
  },
  rooms: {
    vr: [
      /* ── 全息密室《零號車站》 ── */
      { id: 'escape', n: '全息密室《零號車站》', desc: '投影把整個房間變成一座廢棄的地下月台，鐵軌盡頭的隧道口飄著霧。這是 VR 館的招牌密室，線索全藏在場景裡。', w: 650,
        theme: { wall: '#1A1430', wall2: '#0E0A20', floor: 'concrete', fc: '#2E2A3E', trim: '#40E0D0', light: 'dim', deco: 'tile' }, sign: 'STATION 0',
        npc: [{ n: '洛奇・密室關主', x: 452, lines: ['歡迎來到零號車站。先剪票，再找線索。', '提示只有一句：時刻表不會說謊。', '通關的人可以來應徵工讀生，我們後台很缺人。'], hours: [12, 24] }],
        objs: [
          { id: 'es_gate', n: '剪票口', k: 'gate', x: 54, c: '#3A3450', c2: '#40E0D0', code: 'VR-101', desc: '老式的旋轉閘門，上面掛著一把剪票鉗。',
            acts: [
              { t: '聽關主說明規則', m: 5, fx: { mood: 2 }, msg: ['「不要爬牆、不要拆道具，卡關可以舉手。」', '關主說這個故事是原創的，靈感來自一張舊地圖。'] },
              { t: '用體驗券剪票進站', m: 3, need: { item: { 'ac.vrpass': 1 }, noflag: 'ac_vr_station' }, take: { 'ac.vrpass': 1 }, fx: { mood: 3 }, flag: { ac_vr_station: 1 }, msg: ['「喀嚓」，票上多了一個零形的洞。這張票之後都能用。', '閘門轉了半圈，月台的燈一盞一盞亮起來。'] }
            ] },
          { id: 'es_board', n: '褪色的時刻表', k: 'board', x: 130, c: '#2E2A3E', c2: '#D8D0A0', code: 'VR-102', desc: '所有班次都寫著「停駛」，只有一班的時間被人塗掉了。',
            acts: [
              { t: '抄下奇怪的班次', m: 5, skill: { read: 1 }, msg: ['有一班車的終點站寫的是「昨天」。', '把被塗掉的那一行周圍的數字都抄了下來。'] },
              { t: '拼回時刻表', m: 15, need: { flag: 'ac_vr_station', hint: '還沒進站：先在剪票口用一張體驗券剪票' }, skill: { read: 2 }, flag: { ac_vr_clue1: 1 }, game: { id: 'puzzle', title: '時刻表' }, msg: ['碎片歸位，被塗掉的班次浮了出來：零點零分，零號月台。', '時刻表角落的四個數字，看起來像一組密碼。'], ex: 'think' }
            ] },
          { id: 'es_locker', n: '投幣寄物櫃', k: 'locker', x: 210, c: '#3A3450', c2: '#C8A050', code: 'VR-103', desc: '只有一格的鎖是數字鍵，其他都鏽死了。', states: ['鎖著', '打開'],
            acts: [
              { t: '輸入時刻表的密碼', m: 10, need: { state: 0, flag: 'ac_vr_clue1', hint: '還不知道密碼：先把時刻表拼回來' }, set: 1, skill: { read: 1 }, flag: { ac_vr_clue2: 1 }, game: { id: 'simon', pads: ['0', '3', '7', '9'], rounds: 5 }, msg: ['櫃門彈開，裡面有一頂站長帽，和一張寫著電話號碼的紙條。', '最後一碼按下去，整排櫃子的燈都亮了。'], ex: 'happy' },
              { t: '戴戴看站長帽', m: 5, need: { state: 1 }, fx: { mood: 8 }, msg: ['帽子有點大，帽徽是一個「0」。', '戴上去的瞬間，遠方傳來一聲汽笛。'], ex: 'laugh' },
              { t: '關上櫃門', m: 1, need: { state: 1 }, set: 0, msg: ['把帽子放回去，留給下一位旅客。', '櫃門「砰」地關上，密碼鎖自己轉亂了。'] }
            ] },
          { id: 'es_bench', n: '月台長椅', k: 'bench', x: 290, c: '#4A4460', code: 'VR-104', desc: '椅背上有人刻了一行字：「車會來的。」',
            acts: [
              { t: '聽遠方的列車聲', m: 10, fx: { mood: 5 }, msg: ['轟隆聲從隧道深處傳來，又慢慢遠去。', '明明知道是音效，還是忍不住往隧道口看。'] },
              { t: '找椅子底下的東西', m: 10, need: { flag: 'ac_vr_station', hint: '還沒進站：先在剪票口用一張體驗券剪票' }, fx: { mood: 3 }, skill: { read: 1 }, msg: ['摸到一枚舊代幣，上面的圖案和鐘樓很像。', '椅子底下貼著一張便條：「時刻表不會說謊。」'] }
            ] },
          { id: 'es_clock', n: '停在零點的站鐘', k: 'clock', x: 318, y: 44, c: '#C8A050', code: 'VR-105', desc: '指針停在十二點整，秒針偶爾會抖一下。',
            acts: [
              { t: '盯著不走的時鐘', m: 5, fx: { mood: 2 }, msg: ['盯久了，好像看到分針動了——是錯覺。', '秒針抖了一下，又回到原位。'] },
              { t: '把指針撥到現在的時間', m: 5, need: { flag: 'ac_watch_sync', hint: '你的錶準嗎？先到圖書館的拱形窗對著鐘樓對錶' }, fx: { mood: 4 }, skill: { craft: 1 }, flag: { ac_vr_clock: 1 }, msg: ['照著對過的錶撥好，站鐘「喀」一聲開始走了。', '關主在廣播裡說：「咦，這個彩蛋很少人發現。」'], ex: 'smile' }
            ] },
          { id: 'es_phone', n: '月台電話亭', k: 'booth', x: 390, c: '#2E3A4A', c2: '#40E0D0', code: 'VR-106', desc: '轉盤式的舊電話，話筒比想像中重。',
            acts: [
              { t: '聽話筒裡的雜音', m: 5, fx: { mood: 2 }, msg: ['沙沙沙……好像有人在很遠的地方報站名。', '掛上之後，雜音還在耳朵裡留了幾秒。'] },
              { t: '撥紙條上的號碼', m: 10, need: { flag: 'ac_vr_clue2', hint: '還沒有號碼：寄物櫃裡應該有東西' }, fx: { mood: 6 }, skill: { act: 1 }, flag: { ac_vr_clue3: 1 }, msg: ['電話那頭的聲音說：「末班車只在燈亮的時候進站。」', '你照著劇本回了一句：「站長，我準備好了。」'], ex: 'think' }
            ] },
          { id: 'es_lamp', n: '月台燈', k: 'lamp', x: 470, c: '#3A3450', c2: '#F0E0A0', code: 'VR-107', desc: '整個月台唯一還會亮的燈，開關在燈柱上。', states: ['熄著', '亮著'],
            acts: [
              { t: '扳動開關', m: 1, set: 'toggle', fx: { mood: 1 }, msg: ['燈亮了，鐵軌反射出兩條細細的光。', '燈熄了，隧道口的霧好像更濃了。'] },
              { t: '在燈下等末班車', m: 15, need: { state: 1, flag: 'ac_vr_clue3', hint: '還缺一條線索：電話亭那邊試過了嗎？' }, fx: { mood: 15 }, skill: { read: 2 }, flag: { ac_vr_escape: 1 }, msg: ['一列全息列車從霧裡開出來，車門打開——通關！', '列車上的跑馬燈寫著：「感謝搭乘，下一站：現實。」'], ex: 'laugh' }
            ] },
          { id: 'es_sign', n: '站名牌', k: 'sign', x: 510, txt: 'ZERO', c: '#D8D0A0', c2: '#2E2A3E', code: 'VR-108', desc: '上一站和下一站的地方都是空白。',
            acts: [
              { t: '和站名牌合照', m: 5, fx: { mood: 4 }, skill: { photo: 1 }, msg: ['比了一個「0」的手勢。', '照片裡，你背後的隧道口好像有一個影子。應該是特效。'] },
              { t: '在通關牆簽名', m: 5, need: { flag: 'ac_vr_escape', hint: '通關之後才能簽名' }, fx: { mood: 6 }, flag: { ac_vr_signed: 1 }, msg: ['簽在站名牌背面，前面已經有一百多個名字。', '你在名字旁邊畫了一班小火車。'], ex: 'happy' }
            ] },
          { id: 'es_kiosk', n: '工讀報名機', k: 'kiosk', x: 575, txt: 'STAFF', c: '#2E2A3E', c2: '#F06AB0', code: 'VR-109', desc: '螢幕上寫著：「徵密室引導員，需通關經驗。」',
            acts: [
              { t: '看通關排行', m: 5, fx: { mood: 2 }, msg: ['最快紀錄是十一分鐘，據說是關主的媽媽。', '平均通關時間：四十分鐘。'] },
              { t: '申請工讀員識別證', m: 10, need: { flag: 'ac_vr_escape', noflag: 'ac_vr_staff', hint: '要有通關經驗：先自己逃出零號車站一次' }, give: { 'ac.staffcard': 1 }, daily: 1, flag: { ac_vr_staff: 1 }, msg: ['拍了大頭照，識別證熱熱地吐出來。憑證可以進後台控制室。', '職稱欄印著：「見習站務員」。'], ex: 'happy' }
            ] }
        ] },

      /* ── 後台控制室（上鎖） ── */
      { id: 'backstage', n: '後台控制室', desc: '觀眾看不到的另一面：一整排監看螢幕、等著保養的頭盔，還有貼著「請勿餵食工程師」的零食櫃。', w: 610,
        theme: { wall: '#221A36', wall2: '#151026', floor: 'metal', fc: '#3A3050', trim: '#F06AB0', light: 'neon', deco: 'panel' }, sign: 'STAFF ONLY',
        need: { item: { 'ac.staffcard': 1 }, hint: '員工專用：要有工讀員識別證（通關密室後，在密室的工讀報名機申請）' },
        npc: [{ n: '邱以樂・系統工程師', x: 566, lines: ['場控的秘訣：玩家卡三分鐘再給提示，太早給就不好玩了。', '動捕攝影機每天都要校正，校正完可以領一張員工體驗券。', '零食櫃是大家出錢補的，拿了記得補。'], hours: [12, 24] }],
        objs: [
          { id: 'bk_console', n: '場控主控台', k: 'desk', x: 60, c: '#2A2040', c2: '#F06AB0', code: 'VR-121', desc: '一排按鈕：開霧、列車聲、電話鈴，還有一顆寫著「不要按」。',
            acts: [
              { t: '放提示給卡關的玩家', m: 15, fx: { mood: 5 }, skill: { act: 1 }, msg: ['你用站長的聲音廣播：「旅客請注意，時刻表不會說謊。」', '玩家抬頭找聲音的樣子，跟你第一次玩的時候一模一樣。'], ex: 'laugh' },
              { t: '當密室場控', m: 90, earn: 300, daily: 1, fx: { energy: -10 }, skill: { work: 2, act: 1 }, msg: ['帶了三組客人，霧和列車聲都按在最剛好的時間點。', '有一組通關時尖叫太大聲，你在後台也跟著握拳。'] }
            ] },
          { id: 'bk_monitor', n: '監看螢幕牆', k: 'screen', x: 44, y: 30, txt: 'MONITOR', c: '#151026', c2: '#40E0D0', code: 'VR-122', desc: '每一艙一個畫面，可以看到玩家在空氣中揮手的樣子。',
            acts: [
              { t: '監看各艙狀態', m: 10, skill: { work: 1 }, msg: ['節奏艙有人跳得太投入，鞋帶鬆了，廣播提醒一下。', '太空艙的客人已經在窗邊看了十分鐘的地球。'] },
              { t: '找出畫面卡住的艙', m: 15, fx: { mood: 2 }, skill: { code: 1 }, msg: ['三號畫面的時間碼沒在跳，就是它。', '比對了一輪，是五號艙的網路線鬆了。'] }
            ] },
          { id: 'bk_server', n: '場景渲染伺服器', k: 'server', x: 165, c: '#2A2040', c2: '#B04AF0', code: 'VR-123', desc: '月台的霧、太空的星星，都是它一格一格算出來的。', states: ['運轉中', '重啟中'], dirt: true,
            acts: [
              { t: '重啟卡住的場景', m: 5, need: { state: 0 }, set: 1, skill: { code: 1 }, msg: ['先跟艙裡的玩家說一聲，再按下重啟。', '風扇停了三秒，又重新轉起來。'] },
              { t: '確認恢復上線', m: 10, need: { state: 1 }, set: 0, fx: { mood: 3 }, skill: { code: 1 }, msg: ['場景載回來了，霧還是那麼濃。', '全部燈號轉綠，回報：恢復正常。'] },
              { t: '清理風扇灰塵', m: 15, clean: true, fx: { hygiene: -2 }, skill: { work: 1 }, msg: ['用氣瓶噴一噴，灰塵像小型沙塵暴。', '清完之後溫度降了五度。'] }
            ] },
          { id: 'bk_camera', n: '動捕攝影機', k: 'camera', x: 235, c: '#2A2040', c2: '#E04A4A', code: 'VR-124', desc: '十二台裡的其中一台，負責看玩家的手在哪裡。',
            acts: [
              { t: '擦鏡頭', m: 5, fx: { mood: 1 }, skill: { work: 1 }, msg: ['鏡頭上有一枚指紋，不知道是誰的。', '用拭鏡紙轉圈擦，亮晶晶。'] },
              { t: '校正動作捕捉', m: 30, skill: { photo: 1, code: 1 }, flag: { ac_vr_calib: 1 }, game: { id: 'timing', label: '對齊標記點', verb: '鎖定', rounds: 4, zone: 0.13, speed: 1.1 }, msg: ['揮動校正棒，十二台攝影機的座標全部對齊。', '誤差小於一公釐，工程師說今天的全息舞者不會手穿過身體了。'], ex: 'think' }
            ] },
          { id: 'bk_locker', n: '員工置物櫃', k: 'locker', x: 290, c: '#3A3050', c2: '#F06AB0', code: 'VR-125', desc: '櫃門裡貼著排班表，和一張「記得喝水」。',
            acts: [
              { t: '換上工作背心', m: 3, fx: { mood: 2, hygiene: 2 }, msg: ['背心背後印著：「我不是全息投影」。', '口袋裡有一支上一班留下的螢光筆。'] },
              { t: '領員工體驗券', m: 3, need: { flag: 'ac_vr_calib', hint: '今天的工作還沒做：先把動捕攝影機校正好' }, give: { 'ac.vrpass': 1 }, daily: 1, msg: ['工程師簽了名：「校正辛苦了，下班去玩一項。」', '一張員工體驗券，可以拿到大廳的任何一艙用。'], ex: 'happy' }
            ] },
          { id: 'bk_bench', n: '頭盔維修檯', k: 'workbench', x: 375, c: '#3A3050', c2: '#C8C0E0', code: 'VR-126', desc: '拆開的頭盔像一顆切開的柚子，裡面全是鏡片和排線。',
            acts: [
              { t: '更換面罩泡棉', m: 20, fx: { hygiene: 3 }, skill: { craft: 2 }, msg: ['舊的泡棉撕下來，新的沿著邊緣貼一圈。', '換好之後戴戴看，像新的一樣軟。'] },
              { t: '頭盔保養打工', m: 60, earn: 200, daily: 1, fx: { energy: -6 }, skill: { craft: 1, work: 1 }, msg: ['十頂頭盔，鏡片、綁帶、泡棉全部檢查過。', '有一頂的綁帶被拉到最鬆，不知道上一位客人的頭有多大。'] }
            ] },
          { id: 'bk_cork', n: '排班與感謝卡板', k: 'cork', x: 382, y: 40, c: '#A07A4A', c2: '#F4E8F0', code: 'VR-127', desc: '左邊是班表，右邊是玩家寫的感謝卡。',
            acts: [
              { t: '登記下週班表', m: 5, fx: { mood: 2 }, flag: { ac_vr_shift: 1 }, msg: ['填了週三和週五的晚班。', '週六已經被填滿了，大家都想顧密室。'] },
              { t: '讀玩家感謝卡', m: 10, fx: { mood: 6 }, msg: ['「謝謝站長的廣播，我們差點要放棄了。」', '有一張是小朋友畫的列車，車窗裡有一隻貓。'], ex: 'smile' }
            ] },
          { id: 'bk_snack', n: '後台零食櫃', k: 'cabinet', x: 490, c: '#3A3050', c2: '#F0E060', code: 'VR-128', desc: '門上貼著：「請勿餵食工程師（除非他看起來很累）」。',
            acts: [
              { t: '拿一包員工零食', m: 2, give: { snack: 1 }, daily: 1, msg: ['今天輪到海苔口味。', '最後一包巧克力，被你搶到了。'] },
              { t: '出錢幫忙補貨', m: 10, cost: 60, fx: { mood: 5 }, flag: { ac_vr_treat: 1 }, msg: ['買了三大包補進去，工程師對你比了個讚。', '補貨的人可以決定下週的口味，你選了起司。'] }
            ] }
        ] }
    ],

    smarthome: [
      /* ── 智慧廚房 ── */
      { id: 'kitchen', n: '智慧廚房', desc: '流理台會自己調高度，烤箱會跟你說「再三分鐘」；這間樣品廚房唯一不會做的事，是幫你決定今天吃什麼。', w: 650,
        theme: { wall: '#F6F2EA', wall2: '#9AC0B8', floor: 'tile', fc: '#E0DCD0', trim: '#4AB0A0', light: 'warm', deco: 'tile' }, sign: 'KITCHEN',
        npc: [{ n: '白彼得・料理示範員', x: 376, lines: ['跟著螢幕上的食譜做，不會失敗——大概。', '露台菜園的小番茄熟了就摘過來，番茄炒蛋要用新鮮的。', '烤箱要先說「預熱」，它才會理你。'], hours: [10, 19] }],
        objs: [
          { id: 'sk_island', n: '升降中島', k: 'counter', x: 60, c: '#E8E4DC', c2: '#4AB0A0', code: 'SH-101', desc: '按一下就能升降，小朋友和高個子都能舒服地切菜。', states: ['標準高度', '兒童高度', '站立吧檯'],
            acts: [
              { t: '調成標準高度', m: 1, set: 0, fx: { mood: 1 }, msg: ['檯面安靜地回到腰的高度。', '馬達聲小到幾乎聽不見。'] },
              { t: '調成兒童高度', m: 1, set: 1, fx: { mood: 2 }, msg: ['降到膝蓋上面一點，蹲下來試了一下，真的很順手。', '示範員說這個高度最受家長歡迎。'] },
              { t: '調成站立吧檯', m: 1, set: 2, fx: { mood: 2 }, msg: ['升到胸口，靠著喝東西剛剛好。', '突然很想在這裡開一間小酒館——賣果汁的那種。'] }
            ] },
          { id: 'sk_stove', n: '感應爐', k: 'stove', x: 170, c: '#3A3A40', c2: '#4AB0A0', code: 'SH-102', desc: '沒有火，鍋子拿開就自動關，很難燒焦——但不是不可能。',
            acts: [
              { t: '煮一顆溫泉蛋', m: 15, need: { item: { ingredient: 1 } }, take: { ingredient: 1 }, fx: { hunger: 12, mood: 4 }, skill: { cook: 1 }, msg: ['六十五度、十三分鐘，爐子自己顧。', '蛋白像布丁，蛋黃剛好會流。'], ex: 'x22a' },
              { t: '照語音食譜做番茄炒蛋', m: 20, need: { item: { 'ac.tomato': 1 } }, take: { 'ac.tomato': 1 }, fx: { hunger: 25, mood: 8 }, skill: { cook: 2 }, game: { id: 'craft', steps: [['先下鍋', ['蛋液', '番茄', '蔥花']], ['火力', ['小火', '中火', '大火']], ['調味', ['只加鹽', '糖和鹽', '醬油']]], order: true, name: '番茄炒蛋' }, msg: ['露台現摘的番茄，酸甜剛好，配飯可以吃兩碗。', '音箱說：「恭喜完成，請趁熱享用。」'], ex: 'x22a' }
            ] },
          { id: 'sk_recipe', n: '食譜螢幕', k: 'screen', x: 170, y: 44, txt: 'RECIPE', c: '#2A3A3A', c2: '#F0E0A0', code: 'SH-103', desc: '手沾了麵粉也沒關係，用說的就能翻頁。',
            acts: [
              { t: '語音點播食譜', m: 5, skill: { cook: 1 }, msg: ['「下一步。」「上一步。」「等一下，再上一步。」', '今天的推薦是：十五分鐘完成的三道菜。'] },
              { t: '記錄今天的飲食', m: 5, skill: { read: 1 }, flag: { ac_smart_diet: 1 }, msg: ['螢幕提醒：今天的蔬菜還差一份。', '把早餐、午餐說了一遍，它畫成一張圓餅圖。'] }
            ] },
          { id: 'sk_oven', n: '智慧烤箱', k: 'oven', x: 250, c: '#4A4A50', c2: '#F0A040', code: 'SH-104', desc: '有攝影機盯著餅乾，快焦的時候會叫你。', states: ['待機', '預熱好了'],
            acts: [
              { t: '說「預熱一百八十度」', m: 10, need: { state: 0 }, set: 1, skill: { code: 1 }, msg: ['「好的，預熱中。」烤箱裡亮起橘色的光。', '十分鐘後「叮」一聲：預熱完成。'] },
              { t: '烤一盤餅乾', m: 25, need: { state: 1, item: { ingredient: 1 } }, take: { ingredient: 1 }, set: 0, give: { 'ac.cookie': 2 }, skill: { cook: 2 }, msg: ['烤箱在第十二分鐘說：「顏色剛好，請取出。」', '一盤金黃色的餅乾，兩片裝袋帶走。'], ex: 'happy' },
              { t: '關閉烤箱', m: 1, need: { state: 1 }, set: 0, msg: ['「已關閉，餘溫請小心。」', '橘色的光慢慢暗下去。'] }
            ] },
          { id: 'sk_sink', n: '感應水槽', k: 'sink', x: 320, c: '#C8D0D0', c2: '#4AB0A0', code: 'SH-105', desc: '手一伸水就來，還會顯示用了幾公升。', dirt: true,
            acts: [
              { t: '洗手', m: 2, fx: { hygiene: 6 }, msg: ['水溫剛好，洗完自動停。', '螢幕顯示：本次用水零點八公升，很省。'] },
              { t: '啟動洗碗模式', m: 10, fx: { mood: 2 }, skill: { work: 1 }, msg: ['碗盤放進去，蓋子一蓋，十分鐘後乾乾淨淨。', '洗完還會自己烘乾，太感人了。'] },
              { t: '刷洗水槽', m: 10, clean: true, fx: { hygiene: -2, mood: 3 }, msg: ['智慧歸智慧，水槽還是要人刷。', '刷完，不鏽鋼映出你的臉。'] }
            ] },
          { id: 'sk_coffee', n: '智慧咖啡機', k: 'coffee', x: 395, c: '#3A3A40', c2: '#E6B35A', code: 'SH-106', desc: '記得每個人的口味，連「今天想喝淡一點」都聽得懂。',
            acts: [
              { t: '沖一杯拿鐵', m: 5, cost: 40, fx: { energy: 10, mood: 4 }, msg: ['「照您上次的口味，少糖。」它記得。', '奶泡上自動印了一個笑臉。'], ex: 'x22a' },
              { t: '設定晨間自動沖煮', m: 10, need: { flag: 'ac_smart_rule', hint: '要先有自動化規則：到主廳的中控面板撰寫一條' }, skill: { code: 2 }, flag: { ac_smart_coffee: 1 }, msg: ['「如果鬧鐘響，就開始磨豆。」規則套用成功。', '示範員說這是全館最多人抄回家的規則。'], ex: 'think' }
            ] },
          { id: 'sk_fridge', n: '食材管理冰箱', k: 'fridge', x: 470, c: '#E8ECEC', c2: '#4AB0A0', code: 'SH-107', desc: '門上的螢幕列出每樣食材還剩幾天。',
            acts: [
              { t: '領示範用食材', m: 2, give: { ingredient: 1 }, daily: 1, msg: ['今天的示範食材：雞蛋和麵粉。', '冰箱提醒：這盒雞蛋還有五天。'] },
              { t: '食材保存小測驗', m: 10, skill: { cook: 1 }, game: { id: 'quiz', qs: [
                ['生肉和熟食在冰箱裡應該怎麼放？', ['分開存放', '疊在一起', '怎麼放都一樣'], 0],
                ['冷凍庫的溫度建議維持在攝氏幾度以下？', ['零下 18 度', '0 度', '5 度'], 0],
                ['冷藏室的溫度建議維持在攝氏幾度以下？', ['7 度', '15 度', '25 度'], 0],
                ['香蕉放進冰箱冷藏，外皮容易怎麼樣？', ['變黑', '變綠', '完全不變'], 0],
                ['喝不完的熱湯，比較好的保存方式是？', ['稍微放涼後盡快冷藏', '在室溫放一整晚', '放到發酸再處理'], 0],
                ['切過生肉的砧板，接下來應該怎麼做？', ['洗乾淨再切別的東西', '直接切水果', '用紙巾擦一下就好'], 0],
                ['包裝上的「有效日期」代表什麼？', ['在這天之前食用比較安全', '這天才可以打開', '工廠的生日'], 0]
              ], pick: 4 }, msg: ['全對！冰箱螢幕放了一段小煙火。', '學到了：熱湯不能在桌上放過夜。'] }
            ] },
          { id: 'sk_table', n: '投影餐桌', k: 'table', x: 540, c: '#C8A880', c2: '#F6F2EA', code: 'SH-108', desc: '桌面會投影餐墊，還會提醒你吃慢一點。',
            acts: [
              { t: '吃剛烤好的餅乾', m: 10, need: { item: { 'ac.cookie': 1 } }, take: { 'ac.cookie': 1 }, fx: { hunger: 10, mood: 8 }, msg: ['還溫溫的，邊緣脆、中間軟。', '桌面投影出一行字：「好吃嗎？請給烤箱一個讚。」'], ex: 'x22a' },
              { t: '看桌面上的食譜影片', m: 15, skill: { cook: 1 }, msg: ['影片直接投在桌上，手怎麼切看得一清二楚。', '看完三支影片，覺得自己什麼都會煮了。'] }
            ] }
        ] },

      /* ── 陽光露台菜園 ── */
      { id: 'garden', n: '陽光露台菜園', desc: '玻璃屋頂的露台上，栽培箱自己量土壤濕度、自己開灑水；躺椅旁的小風扇會跟著你的臉轉。', w: 610,
        theme: { wall: '#DCEFE8', wall2: '#A8D0C0', floor: 'wood', fc: '#B89A70', trim: '#3A8A6A', light: 'warm', deco: 'glass' }, sign: 'SUN DECK',
        npc: [{ n: '林茉・園藝顧問', x: 266, lines: ['小番茄要三天：播種、澆水補光、授粉，然後就能採了。', '中控面板寫好的規則，可以套用到這裡的灑水閥。', '採下來的番茄拿去隔壁廚房，示範員會教你炒蛋。'], hours: [10, 19] }],
        objs: [
          { id: 'sg_planter', n: '智慧栽培箱', k: 'planter', x: 60, c: '#E8E4DC', c2: '#E04A3A', code: 'SH-121', desc: '頂上有一排植物燈，土裡插著三支感測器。', states: ['空箱', '播了種', '開花了', '結果了'],
            acts: [
              { t: '播小番茄種子', m: 10, cost: 20, need: { state: 0 }, set: 1, skill: { garden: 1 }, msg: ['栽培箱說：「已偵測到種子，開始記錄第一天。」', '一格一顆，蓋上薄薄一層土。'] },
              { t: '澆水補光', m: 10, need: { state: 1 }, set: 2, daily: 1, skill: { garden: 1 }, msg: ['植物燈亮成粉紫色，像一間小小的舞廳。', '感測器回報：濕度百分之六十，完美。'] },
              { t: '幫花授粉', m: 10, need: { state: 2 }, set: 3, daily: 1, skill: { garden: 2 }, msg: ['用小毛筆在黃色的小花上輕輕點一點。', '顧問說：室內沒有蜜蜂，你就是蜜蜂。'] },
              { t: '採收小番茄', m: 10, need: { state: 3 }, set: 0, give: { 'ac.tomato': 3 }, daily: 1, fx: { mood: 6 }, skill: { garden: 1 }, msg: ['紅通通的三顆，還帶著一點藤蔓的香味。', '偷吃一顆——不對，這三顆都要帶去廚房。'], ex: 'happy' }
            ] },
          { id: 'sg_valve', n: '智慧灑水閥', k: 'hydrant', x: 160, c: '#3A8A6A', c2: '#C8E0D8', code: 'SH-122', desc: '可以手動轉，也可以讓規則替你轉。', states: ['手動', '自動排程'],
            acts: [
              { t: '套用自動化規則', m: 10, need: { state: 0, flag: 'ac_smart_rule', hint: '還沒有規則可以套用：先到主廳的中控面板撰寫自動化規則' }, set: 1, skill: { code: 2 }, flag: { ac_smart_water: 1 }, msg: ['「如果土壤太乾，就灑水三十秒。」灑水閥自己轉了一下，表示收到。', '以後出遠門也不怕了。'], ex: 'happy' },
              { t: '改回手動', m: 2, need: { state: 1 }, set: 0, msg: ['轉回手動，今天想自己澆。', '閥門上的小綠燈熄了。'] }
            ] },
          { id: 'sg_deck', n: '露台躺椅', k: 'deckchair', x: 200, c: '#4AB0A0', c2: '#F6F2EA', code: 'SH-123', desc: '椅背會記得你上次躺的角度。',
            acts: [
              { t: '曬太陽', m: 30, fx: { energy: 12, mood: 6 }, msg: ['玻璃屋頂把陽光濾得軟軟的。', '曬到一半，遮陽簾自己拉上了一半：紫外線過高。'], ex: 'sleepy' },
              { t: '吃小番茄配風景', m: 5, need: { item: { 'ac.tomato': 1 } }, take: { 'ac.tomato': 1 }, fx: { hunger: 6, mood: 6 }, msg: ['「啵」一聲在嘴裡爆開，甜的。', '自己種的，連蒂頭都捨不得丟。'], ex: 'x22a' }
            ] },
          { id: 'sg_fan', n: '追臉小吊扇', k: 'fan', x: 150, y: 10, c: '#F6F2EA', c2: '#4AB0A0', code: 'SH-124', desc: '會跟著人轉，有點像一隻很熱心的小狗。', states: ['停著', '轉動中'],
            acts: [
              { t: '說「開風扇」', m: 1, set: 'toggle', fx: { mood: 2 }, msg: ['風扇轉向你，吹起微微的風。', '再說一次，它就乖乖停下來。'] },
              { t: '清潔扇葉', m: 10, fx: { mood: 2 }, skill: { work: 1 }, msg: ['扇葉擦乾淨，風聞起來都不一樣了。', '擦的時候它一直想轉過來看你。'] }
            ] },
          { id: 'sg_weather', n: '露台氣象站', k: 'kiosk', x: 285, txt: 'WEATHER', c: '#3A8A6A', c2: '#F0E0A0', code: 'SH-125', desc: '屋頂上的小風車和雨量筒，都連到這個螢幕。',
            acts: [
              { t: '看今天的紫外線', m: 3, skill: { read: 1 }, msg: ['指數七，高量級，記得擦防曬。', '下午三點有四成機率下雨。'] },
              { t: '設定下雨自動收衣', m: 15, need: { flag: 'ac_smart_water', hint: '先把規則套用到灑水閥，氣象站才會開放連動' }, skill: { code: 2 }, flag: { ac_smart_rain: 1 }, game: { id: 'simon', pads: ['偵測下雨', '收晾衣架', '關天窗', '傳通知'], rounds: 4 }, msg: ['四個步驟的順序都對了，規則上線。', '測試了一次：灑一點水在雨量筒上，晾衣架真的自己縮回來。'], ex: 'laugh' }
            ] },
          { id: 'sg_rack', n: '電動晾衣架', k: 'rack', x: 345, c: '#C8D0D0', c2: '#4AB0A0', code: 'SH-126', desc: '會自己伸出去曬太陽，也會自己躲雨。', states: ['收起', '伸出晾曬'],
            acts: [
              { t: '說「晾衣服」', m: 2, set: 'toggle', fx: { mood: 2 }, msg: ['晾衣架慢慢伸出去，像在伸懶腰。', '再說一次，它就縮回屋簷下。'] },
              { t: '晾一件外套', m: 10, need: { state: 1 }, fx: { hygiene: 6 }, skill: { work: 1 }, msg: ['曬過太陽的外套，有一種暖暖的味道。', '風把袖子吹得一擺一擺。'] }
            ] },
          { id: 'sg_feeder', n: '智慧餵鳥器', k: 'birdcage', x: 440, c: '#B89A70', c2: '#F0E0A0', code: 'SH-127', desc: '有小鳥來吃飼料的時候，會自動拍一張照。',
            acts: [
              { t: '補飼料', m: 5, fx: { mood: 4 }, msg: ['倒了半杯小米，五分鐘後就有訪客。', '飼料盒發出通知：「已補滿，謝謝房東。」'] },
              { t: '看鳥訪客紀錄', m: 10, fx: { mood: 4 }, skill: { photo: 1, read: 1 }, msg: ['今天來了六隻麻雀、兩隻綠繡眼，還有一隻偷看的松鼠。', '有一張照片是麻雀的大特寫，眼神很兇。'], ex: 'smile' }
            ] },
          { id: 'sg_lantern', n: '感應燈籠', k: 'lantern', x: 445, y: 14, c: '#F0C060', c2: '#3A8A6A', code: 'SH-128', desc: '天黑了自己亮，有人走近會亮得更暖一點。', states: ['熄著', '亮著'],
            acts: [
              { t: '說「開燈籠」', m: 1, set: 'toggle', fx: { mood: 2 }, msg: ['燈籠亮起來，露台像一間小茶屋。', '燈籠暗下去，玻璃屋頂外的天空變清楚。'] },
              { t: '設定天黑自動點燈', m: 5, skill: { code: 1 }, flag: { ac_smart_lantern: 1 }, msg: ['「如果日落，就開燈。」這條規則很簡單，但是很浪漫。', '設定完成，今天的日落時間是五點四十二分。'] }
            ] },
          { id: 'sg_herbs', n: '香草花圃', k: 'flowers', x: 495, c: '#8AC06A', c2: '#3A8A6A', code: 'SH-129', desc: '迷迭香、羅勒和百里香，每一盆都有自己的名牌。',
            acts: [
              { t: '修剪香草', m: 15, fx: { mood: 4 }, skill: { garden: 2 }, msg: ['剪下來的迷迭香，整個露台都是香味。', '顧問說：越剪，它長得越好。'] },
              { t: '摸一摸、聞聞看', m: 5, fx: { mood: 3 }, skill: { garden: 1 }, msg: ['羅勒聞起來像披薩，百里香聞起來像烤雞。', '手指搓一搓葉子，香味可以留一個下午。'] }
            ] }
        ] }
    ]
  }
});
