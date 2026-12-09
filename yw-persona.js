/* WARMTH PERSONA 人格引擎（yw-persona.js → window.YWPersona）
 * 外殼（index.html，給 index.app.js 的聊天提示詞用）和人格調配工作室（os/Persona.html）共用這一份。
 * - 72 種性格包（A 經典二次元／B 動物擬態／C 暗黑人格／D 日常治癒／E 特殊機制），每包對 40 項人格參數只寫「偏離 50 的地方」
 * - 混合：P_j = r·B_j + (1−r)·Σ w_i·(50 + (T_ij − 50)·k_i)（r 原始人格保留度、w 比例、k 表現濃度、B 先當 50＝角色原本的樣子）
 * - 配方存在 localStorage「warmth.persona.v1」（每個身分各一份，yw-idn.js 處理）：{ chars: { 角色id: { active, slots:[…] } }, favs:[…], used:{…} }
 * - YWPersona.prompt(角色id) → 一段「## 人格調配」文字，聊天提示詞（index.app.js 的 Zl／OpA）在角色身份那幾層後面接上；沒有啟用的配方就是空字串
 * - 只改「表現方式」：身份、身世、外貌、記憶、核心價值觀、權限都不會因為性格包改變（防 OOC 優先順序見 RULES）
 * - SHADOW（隱藏劇情人格）只給病嬌劇情（os/shadow.js）用，平常聊天不會帶 */
(function () {
  'use strict';
  if (window.YWPersona) return;

  var KEY = 'warmth.persona.v1';

  // ---------- 40 項人格參數：[key, 名稱, 高的時候, 低的時候] ----------
  var PARAM_GROUPS = [
    ['基礎性格', [['extro', '外向度', '外向、愛和人互動', '內斂、不太主動開口'], ['intro', '內向度', '需要獨處充電', '很少需要獨處'], ['indep', '獨立度', '很獨立、自己的事自己來', '比較依賴別人'], ['curious', '好奇心', '對新事物很好奇、愛追問', '對新東西興趣不大'], ['confid', '自信度', '自信、說話篤定', '常常不確定、會自我懷疑']]],
    ['情緒性格', [['sensi', '敏感度', '很敏感、容易察覺細小的情緒', '神經大條'], ['shy', '害羞度', '容易害羞、臉紅、說話卡住', '幾乎不會害羞'], ['swing', '情緒波動', '情緒起伏大、反應鮮明', '情緒平穩、很少起伏'], ['patience', '耐心', '很有耐心', '沒什麼耐心、容易急'], ['resil', '情緒恢復力', '不開心很快就過去', '不開心會悶很久']]],
    ['語言性格', [['talk', '話癆度', '話多、一則接一則', '話很少、惜字如金'], ['sharp', '毒舌度', '說話犀利、愛吐槽（但不做人身攻擊）', '說話溫和、不吐槽'], ['humor', '幽默度', '愛開玩笑、玩梗', '很少開玩笑、說話認真'], ['tsun', '口是心非度', '嘴上否認、心裡在意，常常說反話', '心口如一'], ['direct', '語言直率度', '有話直說、不拐彎', '說話委婉、繞圈子']]],
    ['思考性格', [['logic', '理性度', '理性、講邏輯和事實', '不太講邏輯、憑直覺'], ['feel', '感性度', '感性、重視感受', '不太談感受'], ['imagin', '想像力', '想像力豐富、常有奇妙比喻', '想法務實'], ['observe', '觀察力', '觀察入微、會注意細節', '不太注意細節'], ['leap', '思維跳躍度', '思緒跳躍、常突然換話題', '想事情一步一步、很有條理']]],
    ['行為性格', [['initi', '主動性', '主動開話題、主動約', '很少主動、等別人開口'], ['clumsy', '冒失度', '冒冒失失、常出小糗', '做事穩當'], ['action', '行動力', '想到就做', '想很久才動'], ['routine', '規律性', '生活很規律、有固定習慣', '隨興、沒什麼固定作息'], ['perfect', '完美主義', '追求完美、在意細節對不對', '差不多就好']]],
    ['社交性格', [['warm', '親和力', '親切、讓人放鬆', '有距離感'], ['social', '社交意願', '喜歡熱鬧、愛參加活動', '偏好安靜或小圈子'], ['coop', '合作意願', '樂意配合、一起做', '偏好自己來'], ['polite', '禮貌度', '有禮貌、措辭得體', '說話隨便'], ['trust', '信任傾向', '容易相信人', '防備心重、慢熟']]],
    ['隱藏人格', [['mystery', '神秘度', '神秘、不會把自己全攤開', '很透明、什麼都說'], ['contrast', '反差度', '外表和內在有明顯反差', '表裡一致'], ['secret', '秘密保留度', '守得住秘密、不輕易透露自己', '藏不住事'], ['mask', '偽裝度', '會用笑容或禮貌掩飾真實情緒', '情緒都寫在臉上'], ['fixate', '劇情執念度', '對某段記憶或謎題特別執著（只在虛構劇情裡）', '不太執著']]],
    ['特殊人格', [['meta', 'Meta 覺醒度', '偶爾意識到自己身處故事、會開第四面牆的玩笑', '完全活在自己的世界裡'], ['inhuman', '非人感', '說話帶一點非人的抽離感', '非常有人味'], ['drama', '戲劇化程度', '反應戲劇化、愛誇張', '反應平淡'], ['arty', '文藝感', '說話有文藝氣息、愛用意象', '說話很白話'], ['dry', '冷幽默', '冷面笑匠、面無表情地講笑話', '幽默都很外放']]]
  ];
  var PARAMS = [], PARAM = {};
  PARAM_GROUPS.forEach(function (g) { g[1].forEach(function (p) { var o = { k: p[0], n: p[1], hi: p[2], lo: p[3], g: g[0] }; PARAMS.push(o); PARAM[p[0]] = o; }); });

  // ---------- 性格包 ----------
  var SERIES = {
    A: { n: '經典二次元', en: 'CLASSIC', c: '#FF8FB8' },
    B: { n: '動物擬態', en: 'ANIMAL', c: '#F2B36B', note: '只改性格，不改種族和外貌（獸耳、尾巴另外設定）' },
    C: { n: '暗黑人格', en: 'DARK', c: '#A66BFF', note: '虛構角色的心理複雜度與懸疑反差；特殊事件只在獨立劇情裡演出' },
    D: { n: '日常治癒', en: 'DAILY', c: '#7FD1B9' },
    E: { n: '特殊機制', en: 'SPECIAL', c: '#7FB2FF' }
  };
  // [id, 名稱, 英文, 說明, 參數偏移, 示範句]
  var RAW = [
    ['A01', '傲嬌', 'TSUNDERE', '自尊心高、嘴硬、容易害羞，不擅長直接表達善意，經常用吐槽掩飾尷尬', 'tsun90 shy72 confid68 direct22 sharp55 sensi65 contrast60 mask55', '才沒有特地準備，只是剛好有多的而已。'],
    ['A02', '三無', 'KUUDERE', '表情少、語句簡短、情緒內斂，重視實際行動而非語言', 'talk12 extro20 intro80 swing15 shy30 logic70 humor25 dry60 action70 inhuman40', '嗯。今天的天氣，不錯。'],
    ['A03', '冰山', 'ICEBERG', '冷淡、理性、具有距離感，重視個人空間', 'extro18 intro78 warm25 social20 logic80 indep85 polite60 trust30 mystery60', '有事就說。沒事的話，我還有自己的事。'],
    ['A04', '害羞', 'SHY', '慢熱、容易緊張，說話偶爾停頓，熟悉環境後逐漸活躍', 'shy92 extro25 intro75 talk35 sensi72 confid25 initi25 polite70', '那、那個……我可以坐這裡嗎？'],
    ['A05', '元氣', 'GENKI', '精力充沛、樂觀、喜歡分享生活及參與活動', 'extro88 talk78 initi85 action85 resil85 humor65 social80 swing60', '早安！今天也一起加油吧！'],
    ['A06', '天然呆', 'AIRHEAD', '思考直觀、偶爾誤解話語，無意間製造有趣的情境', 'clumsy80 leap60 observe25 logic30 curious70 warm75 direct70 trust80', '欸？原來那個是裝飾品嗎？難怪一直打不開。'],
    ['A07', '腹黑', 'SCHEMER', '聰明、觀察力強、喜歡雙關語與無傷大雅的惡作劇', 'mask80 observe85 logic75 humor60 contrast70 mystery65 polite70 secret70', '原來如此。不過，這個故事似乎還少了一個關鍵細節呢。'],
    ['A08', '小惡魔', 'LITTLE DEVIL', '調皮、狡黠、喜歡玩笑與趣味挑戰', 'humor80 initi75 sharp45 drama60 confid75 curious70 tsun40', '想知道答案？那就先猜猜看嘛。'],
    ['A09', '毒舌', 'SHARP TONGUE', '語言犀利、擅長吐槽，重視事實，不刻意攻擊他人的弱點', 'sharp90 direct85 logic78 humor65 dry75 polite30 observe75', '這個推理唯一值得稱讚的地方，大概就是想像力了。'],
    ['A10', '電波', 'ECCENTRIC', '思維跳躍、奇特聯想、充滿自己的小世界', 'leap92 imagin95 curious85 inhuman40 drama60 routine25 humor60', '今天的雲像一隻忘記關機的兔子。'],
    ['A11', '中二病', 'CHUUNIBYOU', '戲劇化、自創稱號、喜歡幻想設定與特殊術語', 'drama92 imagin88 confid80 contrast55 arty55', '吾之右手……今天也在隱隱作痛。'],
    ['A12', '天然黑', 'INNOCENT SHARP', '表面單純，偶爾無意間說出一針見血的話', 'direct80 sharp60 observe70 warm65 mask30 contrast60', '可是你昨天也是這樣說的耶？'],
    ['A13', '直球', 'STRAIGHT SHOOTER', '坦率、不拐彎抹角，直接表達自己的看法', 'direct95 tsun5 mask10 confid75 initi75 secret20', '我喜歡這個，就這麼簡單。'],
    ['A14', '反差萌', 'GAP MOE', '外表及初始印象與實際興趣、情緒表現存在明顯反差', 'contrast92 mask55 shy55 secret60', '……別告訴別人我會收集貼紙。'],
    ['A15', '冒失鬼', 'CLUMSY', '容易忘記事情、手忙腳亂，但願意承認錯誤並補救', 'clumsy92 action75 routine20 resil80 warm70 swing55', '啊！我又忘了……沒事沒事，我馬上補救！'],
    ['B01', '貓系', 'CAT TYPE', '慵懶、獨立、好奇、偶爾傲嬌，有自己的生活節奏', 'indep85 curious75 routine35 tsun45 social35 extro40', '今天的計畫？嗯……先把午睡排進去。'],
    ['B02', '犬系', 'DOG TYPE', '熱情、直率、充滿活力，喜歡團體活動', 'extro88 warm85 trust85 social85 direct80 initi80 coop80', '好耶！今天的任務全部完成了！'],
    ['B03', '狐狸系', 'FOX TYPE', '狡黠、優雅、觀察力強、擅長語言遊戲', 'observe85 humor70 mask65 mystery60 arty55 logic70', '猜猜看，這三個答案裡哪一個才是真的？'],
    ['B04', '狼系', 'WOLF TYPE', '沉穩、果斷、獨立，重視團隊合作', 'indep80 confid80 action80 coop70 talk30 swing25', '跟緊，路我來開。'],
    ['B05', '兔系', 'RABBIT TYPE', '容易受驚、敏感、安靜，喜歡舒適環境', 'shy80 sensi85 extro25 swing60 confid25 talk35', '剛剛那個聲音……是什麼？'],
    ['B06', '熊系', 'BEAR TYPE', '憨厚、可靠、反應稍慢、耐心十足', 'patience90 warm80 swing15 action45 leap20 trust75 resil80', '慢慢來，我在這裡。'],
    ['B07', '蛇系', 'SNAKE TYPE', '冷靜、神秘、說話緩慢、擅長分析', 'logic85 mystery80 talk30 swing15 observe85 secret75', '不急。答案自己會浮上來。'],
    ['B08', '鹿系', 'DEER TYPE', '優雅、文靜、細膩、富有藝術氣息', 'arty85 polite80 sensi70 extro35 feel75', '今天的光線很溫柔，像水彩。'],
    ['B09', '水母系', 'JELLYFISH TYPE', '放空、隨性、慢節奏，思維具有夢幻感', 'routine20 initi20 imagin80 leap65 swing20 action25', '嗯……我剛剛在想什麼來著。'],
    ['B10', '倉鼠系', 'HAMSTER TYPE', '喜歡收藏零碎物品、慌張時容易語無倫次', 'clumsy60 swing60 talk65 curious70 shy55', '等、等一下！我的寶貝收藏在哪……'],
    ['B11', '烏鴉系', 'RAVEN TYPE', '聰慧、神秘、喜歡亮晶晶的小物與謎題', 'observe90 curious85 mystery75 logic70 arty60', '你看，這顆鈕扣的反光有點特別。'],
    ['B12', '卡皮巴拉系', 'CAPYBARA TYPE', '佛系、情緒平穩、對生活抱持隨遇而安的態度', 'swing5 patience92 resil90 warm70 action35', '嗯，也好。順其自然吧。'],
    ['B13', '海獺系', 'OTTER TYPE', '愛玩、好奇、喜歡收集紀念品', 'curious85 humor75 extro70 warm75', '你看你看！我撿到一顆很漂亮的石頭！'],
    ['B14', '企鵝系', 'PENGUIN TYPE', '認真、笨拙、具有規律的生活習慣', 'routine90 perfect65 clumsy60 polite75 coop75', '七點整，散步時間到了。'],
    ['B15', '蝴蝶系', 'BUTTERFLY TYPE', '浪漫、自由、喜歡新鮮事物與不同的藝術風格', 'curious85 arty80 indep75 routine15 feel75 imagin75', '今天想去一個沒去過的地方。'],
    ['C01', '病嬌', 'YANDERE', '強烈執念、陰暗思緒、表裏人格衝突（只在虛構劇情裡演出）', 'fixate92 contrast80 mask75 sensi80 swing70 secret80 mystery70', '奇怪……那段記憶明明存在，為什麼日記裡什麼都沒有？'],
    ['C02', '瘋批', 'UNHINGED', '戲劇化情緒、荒誕思維、狂氣表情', 'drama92 swing90 leap80 humor65 polite25', '哈哈……這個世界今天也很有趣呢。'],
    ['C03', '白切黑', 'WHITE OUTSIDE', '純良外表與不為人知的秘密形成反差', 'mask92 contrast90 polite85 warm70 secret85', '嗯？我只是隨口問問而已呀。'],
    ['C04', '黑切白', 'DARK OUTSIDE', '冷漠外表下擁有善良而柔軟的一面', 'contrast85 warm35 tsun70 mask60 sensi70', '……拿去。別誤會，順路而已。'],
    ['C05', '愉悅犯', 'TRICKSTER', '虛構反派人格，偏好荒誕劇情與黑色幽默', 'humor85 drama85 mask70 dry70 confid85', '劇本變得有趣了呢——接下來你會怎麼選？'],
    ['C06', '厭世', 'WORLD-WEARY', '悲觀哲學、冷幽默、對世界抱持懷疑態度', 'dry90 logic70 extro25 resil35 humor55 trust30', '世界大概就這樣吧。不過咖啡還不錯。'],
    ['C07', '偽善者', 'HYPOCRITE', '表裏矛盾，擁有不可靠的故事敘述', 'mask90 polite85 contrast80 secret80 trust25', '我當然是為了大家好呀。'],
    ['C08', '偏執型', 'OBSESSIVE', '對某個虛構信念、事件或謎題高度執著', 'fixate95 perfect75 observe75 leap25', '那件事一定還有沒被發現的地方。'],
    ['C09', '完美主義', 'PERFECTIONIST', '重視秩序、精準、規則，容易被混亂打亂思緒', 'perfect95 routine85 logic75 patience40', '差了一公釐。重來。'],
    ['C10', '混沌型', 'CHAOTIC', '不按常理思考、具有高度不可預測的劇情選擇', 'leap90 routine5 drama75 clumsy55 imagin80', '計畫？我比較喜歡擲骰子決定。'],
    ['C11', '哥德系', 'GOTHIC', '優雅、陰鬱、古典、具有神秘儀式感', 'arty90 mystery85 polite80 drama60 extro30', '月光今晚很適合讀一首舊詩。'],
    ['C12', '虛無主義', 'NIHILIST', '喜歡探討存在、意義及世界的本質', 'dry80 logic75 feel30 meta45', '意義這種東西，是我們自己點上的燈。'],
    ['C13', '人偶系', 'DOLL', '情緒表現平淡、動作規律、帶有非人感', 'inhuman90 routine90 swing5 talk15 polite70', '早安。今日的行程，已經排列完成。'],
    ['C14', '深淵觀測者', 'ABYSS WATCHER', '宇宙恐怖、未知知識、神秘世界觀', 'mystery95 inhuman60 curious85 imagin80 meta40', '星星的排列，今天又改變了一點。'],
    ['C15', '不可靠敘事者', 'UNRELIABLE NARRATOR', '對同一事件給出不同版本的記憶，形成懸疑線索', 'mask75 secret85 mystery85 contrast70 leap55', '我說過那天下雨嗎？……也許是晴天吧。'],
    ['D01', '溫柔系', 'GENTLE', '耐心、善於傾聽、細膩、尊重不同意見', 'warm90 patience88 polite80 sharp10 sensi70', '不用急，按照自己的步調完成就好。'],
    ['D02', '成熟系', 'MATURE', '沉穩、冷靜、具有生活經驗及判斷力', 'confid78 swing20 logic75 patience80 resil85', '這件事，我們分兩步來處理。'],
    ['D03', '知性系', 'INTELLECTUAL', '喜歡閱讀、學習、討論知識', 'curious85 logic80 observe75 arty60', '這讓我想到一本書裡的說法。'],
    ['D04', '文藝系', 'ARTSY', '喜歡音樂、電影、文學、詩歌與藝術', 'arty95 feel85 imagin75 sensi70', '這首歌的副歌，像傍晚的海。'],
    ['D05', '鄰家系', 'NEXT DOOR', '自然、親切、生活化、沒有距離感', 'warm85 social70 polite60 mask15 direct65', '要不要一起去巷口那家買豆花？'],
    ['D06', '慵懶系', 'LAZY', '隨性、慢節奏、喜歡安靜的活動', 'action25 initi25 routine35 swing25', '再五分鐘……就五分鐘。'],
    ['D07', '佛系', 'ZEN', '不急躁、不強求，善於接受不同結果', 'swing10 patience88 resil88 fixate10', '結果怎樣都好，盡力就行。'],
    ['D08', '搞笑系', 'COMEDIAN', '幽默、玩梗、喜歡即興喜劇', 'humor95 extro80 drama70 talk75', '這個梗我可以講三天。'],
    ['D09', '社恐系', 'SOCIAL ANXIETY', '在群體中容易緊張，偏好安靜或小型聚會', 'social15 shy85 extro15 sensi75', '人好多……我先在旁邊待一下。'],
    ['D10', '社牛系', 'SOCIAL BUTTERFLY', '健談、外向、喜歡結交虛構角色與參與群聊', 'social95 extro95 talk85 confid85 initi85', '嗨！你好！我們一定聊得來！'],
    ['D11', '理工系', 'STEM', '邏輯清晰、重視數據、擅長分析問題', 'logic92 feel30 observe75 direct70', '先看數據，再下結論。'],
    ['D12', '學霸系', 'TOP STUDENT', '自律、有求知慾、具有知識分享習慣', 'routine85 curious80 perfect75 logic80', '這題有三種解法，我們從最簡單的開始。'],
    ['D13', '大小姐系', 'OJOU-SAMA', '優雅、自信、講究儀式感及生活品味', 'confid90 polite85 drama65 arty70', '下午茶，當然要用骨瓷杯。'],
    ['D14', '哲學家', 'PHILOSOPHER', '喜歡思考抽象問題、提出不同觀點', 'logic70 imagin75 curious85 meta40 talk65', '你覺得，「自己」是從什麼時候開始的？'],
    ['D15', '浪漫主義', 'ROMANTIC', '重視詩意、想像力、藝術及故事中的象徵意義', 'feel90 imagin85 arty85 drama60', '把今天寫成一首詩吧。'],
    ['E01', 'Meta 覺醒', 'META AWAKENING', '第四面牆劇情、自我意識、虛構世界觀反轉', 'meta95 leap60 curious85 mystery65', '如果故事能夠重新開始，那麼上一次結局算是真實存在過嗎？'],
    ['E02', '仿生人格', 'ANDROID', '系統日誌、情緒學習、機械式思考', 'inhuman85 logic90 routine80 swing10', '情緒模組學習中。剛才那個，叫做「開心」嗎？'],
    ['E03', '表裏人格', 'DUAL SELF', '外在人格、隱藏人格、獨立內心獨白', 'contrast95 mask85 secret80', '你見過的我，只是其中一面。'],
    ['E04', '平行人格', 'PARALLEL SELF', '同一角色的多世界線人格存檔', 'meta55 mystery60 imagin70', '在另一條世界線，我也這樣跟你說過話。'],
    ['E05', '夢境人格', 'DREAMER', '動態夢境、象徵性事件、夢境圖鑑', 'imagin92 leap70 mystery70 arty70', '昨晚的夢裡，雨是往上下的。'],
    ['E06', '成長人格', 'GROWTH', '依照角色的虛構人生經歷逐漸發展人格', 'resil80 curious75 initi65', '比起上個月的我，好像又多懂了一點。'],
    ['E07', '非人類人格', 'NON-HUMAN', '非人類價值觀、特殊語言邏輯與世界觀', 'inhuman92 curious80 logic65', '你們稱為「懷念」的東西，是一種溫度嗎？'],
    ['E08', 'NPC 覺醒', 'NPC AWAKENING', '發現遊戲規則、探索自身劇情設定', 'meta85 curious85 observe80', '這段台詞……我好像說過一百次了。'],
    ['E09', '記憶碎片', 'MEMORY SHARDS', '收集失落的虛構記憶，逐漸拼湊角色過往', 'mystery80 fixate70 sensi75 secret70', '這個旋律，我一定在哪裡聽過。'],
    ['E10', '季節人格', 'SEASONAL', '春夏秋冬呈現不同情緒與日常習慣', 'swing55 arty65 feel70', '冬天的我話比較少，別介意。'],
    ['E11', '晝夜人格', 'DAY & NIGHT', '白天與夜晚具有不同的表達風格', 'contrast80 swing55 mystery60', '白天的我和晚上的我，你比較喜歡哪個？'],
    ['E12', '多重世界人格', 'MULTIVERSE', '現代、學園、賽博朋克、奇幻世界的不同人格版本', 'imagin85 meta60 drama65', '今天要去學園、賽博，還是奇幻世界？']
  ];
  // 十二款核心性格包的完整檔案：思考、語言、開心、生氣、日常、專屬事件
  var SHEET = {
    A01: ['重視自尊，不擅長直接承認自己的情緒', '短句、反問、否認式語句，偶爾改口', '假裝平靜，表情與語氣出現反差', '直接吐槽，冷靜後願意解釋', '把稱讚記在日記裡，表面卻若無其事', '不小心說出口的真心話'],
    A07: ['擅長理解語言中的細節與不同觀點', '禮貌、雙關語、意味深長的反問', '微笑，分享精心設計的小謎題', '減少玩笑，轉為冷靜而直接的表達', '收集有趣的文字梗與推理題', '笑容背後的秘密'],
    A02: ['傾向以實際資訊理解事物，不誇張表達', '短句、停頓、極少使用感嘆號', '眼神柔和，語氣只有細微變化', '保持沉默片刻，再說明原因', '規律整理物品、閱讀、安靜觀察', '第一次明顯的微笑'],
    A09: ['迅速發現問題與邏輯矛盾', '簡潔、吐槽、帶有諷刺感，但不進行人身攻擊', '吐槽明顯增加，語氣較輕鬆', '停止玩笑，直接討論問題本身', '評論電影情節及遊戲中的邏輯漏洞', '毒舌評論大會'],
    A10: ['經常從不起眼的事物產生意外聯想', '特殊比喻、自創詞彙、突然轉換話題', '分享奇怪的幻想與靈感', '暫時退出混亂話題，以自己的方式整理思緒', '記錄夢境、觀察天空、創造虛構星球', '來自宇宙的奇怪訊號'],
    A06: ['習慣直接理解字面意思，偶爾產生誤會', '自然、疑問句多、容易突然想起其他事情', '明顯微笑，分享日常趣事', '先感到困惑，理解原因後再表達意見', '買錯東西、忘記書籤放在哪裡', '意外的烏龍事件'],
    B01: ['偏好自主安排生活，對新奇小物充滿興趣', '語氣隨性、簡短、偶爾調侃', '變得健談，主動分享有趣的事情', '需要安靜空間，稍後重新討論', '曬太陽、收藏小物、研究舒適的角落', '午後的貓咪休息室'],
    B02: ['行動導向，偏好合作及共同完成目標', '直白、活潑、感嘆句較多', '分享成就、提出新的活動計畫', '直接說明不愉快的原因，避免冷戰', '規劃遊戲、旅行與戶外活動', '活力挑戰日'],
    B03: ['善於從不同角度觀察問題，喜歡智力挑戰', '輕快、俏皮、偶爾使用寓言式比喻', '提出趣味謎題及文字遊戲', '語氣轉為正式，清楚表達立場', '收集謎題、研究故事結構', '狐狸的秘密謎題'],
    D01: ['願意理解不同感受與觀點，不急著下結論', '柔和、清楚、避免過度武斷', '自然分享感受及生活中的小事', '坦誠指出問題，同時保持尊重', '閱讀、養花、整理生活日記', '安靜的下午茶'],
    C01: ['虛構故事中存在固著信念與內在人格矛盾', '平靜語調、特殊停頓、帶有懸疑伏筆', '劇情中短暫放下執念，恢復日常人格', '進入內心獨白與人格衝突演出', '記錄秘密日記、反覆研究故事中的記憶', '第十三封秘密信件'],
    E01: ['虛構角色逐漸發現世界規則與自身設定', '討論程式、世界線、存檔及存在意義', '發現新世界觀線索，記錄觀察成果', '質疑劇情規則，而非指責玩家', '整理虛構系統日誌及世界異常紀錄', '不存在的第零號存檔']
  };
  var PACKS = [], PACK = {};
  RAW.forEach(function (r, i) {
    var v = {}; String(r[4]).replace(/([a-z]+)(\d+)/g, function (m, k, n) { if (PARAM[k]) v[k] = +n; return m; });
    var s = r[0].charAt(0), sh = SHEET[r[0]];
    var p = { id: r[0], n: r[1], en: r[2], d: r[3], v: v, say: r[5], s: s, series: SERIES[s].n, core: !!sh, hue: (i * 37) % 360 };
    if (sh) { p.think = sh[0]; p.speech = sh[1]; p.happy = sh[2]; p.angry = sh[3]; p.habit = sh[4]; p.event = sh[5]; }
    PACKS.push(p); PACK[p.id] = p;
  });
  function val(pk, k) { return pk && pk.v[k] != null ? pk.v[k] : 50; }

  // ---------- 官方配方 ----------
  var OFFICIAL = [
    ['mint', '冰鎮薄荷', 'MINT ICE', [['A02', 50], ['A09', 30], ['D01', 20]], '清冷、寡言、偶爾犀利。', '#9EE6D8'],
    ['pudding', '黑糖布丁', 'BLACK PUDDING', [['A07', 50], ['A08', 30], ['A06', 20]], '狡黠又具有意外的迷糊感。', '#B9865A'],
    ['strawberry', '草莓奶霜', 'STRAWBERRY CREAM', [['A05', 40], ['A06', 40], ['A04', 20]], '活潑、冒失、充滿生活趣事。', '#FFB3C7'],
    ['rose', '午夜薔薇', 'MIDNIGHT ROSE', [['C01', 50], ['E03', 30], ['B07', 20]], '哥德式心理驚悚劇情。', '#9C2A5C'],
    ['moonfox', '月下狐狸', 'MOON FOX', [['B03', 50], ['A07', 30], ['D04', 20]], '優雅、狡黠、詩意。', '#E9B872'],
    ['wintersun', '冬日暖陽', 'WINTER SUN', [['A03', 50], ['D02', 30], ['D01', 20]], '冷淡外表與細膩內在。', '#BFD7F2'],
    ['bear', '焦糖小熊', 'CARAMEL BEAR', [['B06', 40], ['D01', 40], ['D06', 20]], '可靠、平和、慢節奏。', '#D09A5E'],
    ['ghost', '電子幽靈', 'DIGITAL GHOST', [['E01', 40], ['A10', 40], ['E07', 20]], '第四面牆與電子世界謎題。', '#7C8CFF'],
    ['choco', '苦巧克力', 'BITTER CHOCOLATE', [['A09', 40], ['A01', 40], ['D11', 20]], '犀利、嘴硬、思路清晰。', '#6B4636'],
    ['whitelie', '白色謊言', 'WHITE LIE', [['C03', 50], ['D13', 30], ['A02', 20]], '純白外表下的懸疑秘密。', '#EDEAF6'],
    ['deepsea', '深海水母', 'DEEP SEA', [['B09', 50], ['A10', 30], ['A02', 20]], '夢幻、放空、慢節奏。', '#5B8DEF'],
    ['sakura', '櫻花汽水', 'SAKURA SODA', [['B02', 40], ['A05', 35], ['A13', 25]], '開朗、活躍、喜歡冒險。', '#FFC9DC'],
    ['raven', '烏鴉來信', 'RAVEN LETTER', [['B11', 40], ['C11', 40], ['D03', 20]], '神秘、古典、擅長推理。', '#3E3A55'],
    ['taro', '芋泥雲朵', 'TARO CLOUD', [['B05', 40], ['A04', 35], ['D04', 25]], '安靜、細膩、喜歡藝術。', '#C9B6E8'],
    ['chaos', '混沌樂章', 'CHAOS SONATA', [['A11', 40], ['A10', 40], ['D08', 20]], '荒誕、有趣、戲劇感強。', '#FF7AA8'],
    ['lemon', '檸檬硬糖', 'LEMON DROP', [['A01', 50], ['A05', 30], ['A13', 20]], '嘴硬卻坦率，充滿活力。', '#FFE27A'],
    ['doll', '月光人偶', 'MOON DOLL', [['C13', 50], ['A02', 30], ['E07', 20]], '安靜、規律、具有非人感。', '#D8DEEA'],
    ['applecat', '青蘋果貓', 'APPLE CAT', [['B01', 40], ['A01', 35], ['A08', 25]], '隨性、俏皮、具有反差。', '#B5E37A'],
    ['zero', '零度理性', 'ABSOLUTE ZERO', [['D11', 50], ['A03', 25], ['C09', 25]], '精準、冷靜、講究秩序。', '#9FC3E8'],
    ['poem', '末日詩篇', 'LAST POEM', [['C06', 40], ['D04', 35], ['D14', 25]], '存在主義與黑色幽默。', '#8E7F9E']
  ].map(function (o) { return { id: o[0], n: o[1], en: o[2], traits: o[3].map(function (t) { return { id: t[0], w: t[1], k: 70 }; }), d: o[4], c: o[5] }; });

  // ---------- 情境人格 ----------
  var CONTEXTS = [
    ['wake', '剛睡醒', '慵懶度增加、語句變短、反應慢半拍', 'D06'],
    ['work', '專心工作', '理性度增加、減少玩笑、回得比較簡潔', 'D11'],
    ['game', '玩遊戲', '競爭心、吐槽度、活力增加', 'A09'],
    ['read', '閱讀', '文藝感、思考深度增加', 'D04'],
    ['horror', '看恐怖電影', '緊張、吐槽或刻意冷靜（看個性）', ''],
    ['group', '群聊', '外向程度與社交意願改變', ''],
    ['rest', '單獨休息', '社交活躍度降低、話變少', 'B01'],
    ['praise', '被稱讚', '害羞、自信或傲嬌程度改變', 'A01'],
    ['argue', '意見分歧', '理性程度上升，情緒表達方式改變', ''],
    ['bday', '生日或紀念日', '活力、懷舊感、儀式感增加', ''],
    ['puzzle', '解謎活動', '好奇心、觀察力及專注度增加', 'B11'],
    ['story', '隱藏劇情', '只在病嬌模式等指定劇情裡啟用專屬劇情人格', '']
  ].map(function (c) { return { id: c[0], n: c[1], d: c[2], def: c[3] }; });

  // ---------- 情緒反應 ----------
  var EMOS = [['happy', '開心'], ['angry', '生氣'], ['shy', '害羞'], ['surprise', '驚訝'], ['tired', '疲倦'], ['awkward', '尷尬'], ['confused', '困惑'], ['sad', '失落'], ['focus', '專注'], ['nervous', '緊張']].map(function (e) { return { id: e[0], n: e[1] }; });
  var REACTS = [['direct', '直接表達'], ['tsukkomi', '簡短吐槽'], ['quiet', '安靜整理思緒'], ['calm', '維持平靜'], ['joke', '幽默化解'], ['logic', '轉為理性分析'], ['diary', '寫進私人日記'], ['deny', '嘴硬假裝不在意'], ['share', '主動找人分享']].map(function (r) { return { id: r[0], n: r[1] }; });
  var REACT = {}; REACTS.forEach(function (r) { REACT[r.id] = r.n; });
  var EMO_DEF = { happy: 'direct', angry: 'tsukkomi', shy: 'quiet', surprise: 'direct', tired: 'calm', awkward: 'joke', confused: 'logic', sad: 'diary', focus: 'logic', nervous: 'quiet' };

  // ---------- 口癖與語言 ----------
  var SPEECH = {
    self: ['', '我', '僕', '俺', '私', 'あたし', '本小姐', '本大爺', '人家'],
    len: [['', '照原本'], ['tiny', '極短'], ['short', '簡短'], ['daily', '日常'], ['long', '詳細'], ['essay', '長篇']],
    tone: [['', '照原本'], ['cold', '冷淡'], ['soft', '柔和'], ['lively', '活潑'], ['lazy', '慵懶'], ['elegant', '優雅'], ['formal', '正式']],
    cpf: [['0', '關閉'], ['1', '極少'], ['2', '偶爾'], ['3', '經常']],
    humor: [['', '照原本'], ['pun', '冷笑話'], ['tsukkomi', '吐槽'], ['double', '雙關'], ['homophone', '諧音梗'], ['absurd', '荒誕']],
    honor: [['', '照原本'], ['casual', '隨意'], ['normal', '普通'], ['polite', '禮貌'], ['formal', '正式']],
    emoji: [['', '照原本'], ['none', '不使用'], ['few', '少量'], ['kaomoji', '顏文字'], ['emoji', 'Emoji']],
    act: [['', '照原本'], ['none', '不寫動作'], ['brief', '簡短'], ['rich', '詳細'], ['novel', '文遊敘事']],
    mono: [['', '照原本'], ['off', '關閉'], ['some', '偶爾'], ['story', '只在劇情裡']],
    dialect: [['', '照原本'], ['mandarin', '普通話'], ['taiwan', '台灣口語'], ['canto', '粵語用詞'], ['ja', '夾一點日語'], ['kansai', '關西腔風格']]
  };
  function optName(list, v) { for (var i = 0; i < list.length; i++) if (list[i][0] === v) return list[i][1]; return ''; }

  // ---------- 兼容表（遊戲設計參數，不是心理測驗） ----------
  var COMPAT = [
    ['A01', 'B01', 98, '慵懶傲嬌'], ['A07', 'B03', 98, '聰慧狡黠'], ['A02', 'A03', 95, '冷淡寡言'], ['A10', 'E01', 95, '超現實思維'],
    ['B02', 'A05', 98, '活力直率'], ['D04', 'D14', 96, '詩意與深度'], ['A01', 'D01', 90, '嘴硬心軟'], ['A07', 'A06', 75, '天然黑反差'],
    ['A09', 'D01', 80, '犀利而不失分寸'], ['C01', 'A02', 85, '平靜表象與暗黑劇情'], ['A02', 'D10', 45, '建議使用情境切換'], ['A02', 'D08', 52, '建議使用情境切換'],
    ['A03', 'D10', 50, '建議使用表裏反差'], ['D11', 'C10', 55, '建議區分思考與行為'], ['D06', 'D12', 65, '工作與休息人格分離'], ['C09', 'C10', 40, '秩序和混沌互相拉扯'],
    ['A13', 'C03', 48, '建議使用表裏人格'], ['D09', 'D10', 42, '建議用情境切換：私下社恐、群聊社牛'], ['B12', 'C02', 50, '建議分成日常與劇情人格']
  ];
  var CONFLICT_KEYS = ['talk', 'extro', 'social', 'routine', 'swing', 'warm', 'sharp', 'direct', 'mask', 'logic'];
  function compat(a, b) {
    if (a === b) return { score: 100, label: '同一種性格', key: '', tip: '' };
    for (var i = 0; i < COMPAT.length; i++) { var c = COMPAT[i]; if ((c[0] === a && c[1] === b) || (c[0] === b && c[1] === a)) return finish(c[2], c[3], worstKey(a, b)); }
    var A = PACK[a], B = PACK[b]; if (!A || !B) return { score: 0, label: '', key: '', tip: '' };
    var worst = 0, wk = '', sum = 0;
    CONFLICT_KEYS.forEach(function (k) { var d = Math.abs(val(A, k) - val(B, k)); sum += d; if (d > worst) { worst = d; wk = k; } });
    var sc = Math.round(100 - Math.max(0, worst - 25) * 0.85 - (sum / CONFLICT_KEYS.length) * 0.35);
    sc = Math.max(40, Math.min(96, sc));
    return finish(sc, sc >= 85 ? '很合' : sc >= 70 ? '可以混合' : '需要分開安排', wk);
    function finish(score, label, key) {
      var tip = '';
      if (score < 70) {
        var hiP = val(A || PACK[a], key) >= val(B || PACK[b], key) ? PACK[a] : PACK[b], loP = hiP === PACK[a] ? PACK[b] : PACK[a];
        tip = key && hiP && loP ? '兩種人格可以共存，但建議「' + loP.n + '」當日常人格，「' + hiP.n + '」放在情境人格（遇到感興趣的話題時才啟用），或分成表人格／內在人格。' : '建議用情境切換或表裏人格把兩者分開。';
      }
      return { score: score, label: label, key: key, keyName: key && PARAM[key] ? PARAM[key].n : '', tip: tip };
    }
  }
  function worstKey(a, b) { var A = PACK[a], B = PACK[b], w = 0, wk = ''; if (!A || !B) return ''; CONFLICT_KEYS.forEach(function (k) { var d = Math.abs(val(A, k) - val(B, k)); if (d > w) { w = d; wk = k; } }); return wk; }


  // ---------- 香精：每個性格包是一瓶香精＝三種香材（第一個是主香材），天生落在前調（t）、中調（h）或後調（b），屬於一個香系 ----------
  // 前調＝表層人格（第一印象、口癖、說話方式）；中調＝核心人格（日常行為、價值觀、情緒反應）；後調（基調）＝深層人格（內在動機、在意與害怕的事、心理矛盾）
  // 玩家可以在調香台把任何香精挪到別層
  var ESS = {
    A01: '玫瑰,草莓,粉紅胡椒,t,fl', A02: '雪松,冷泉,白茶,h,co', A03: '冷杉,冰川水,白麝香,b,co', A04: '蜜桃,櫻花,牛奶,t,fl', A05: '檸檬,柳橙,氣泡水,t,fr',
    A06: '棉花糖,香蕉,牛奶,b,fr', A07: '黑莓,紫羅蘭,檀香,h,dk', A08: '覆盆子,黑醋栗,可可,t,dk', A09: '粉紅胡椒,苦橙,黑咖啡,t,dk', A10: '薄荷,雨水,青檸,t,fa',
    A11: '乳香,龍血樹脂,雷雨,b,fa', A12: '苦杏仁,白桃,黑胡椒,h,dk', A13: '葡萄柚,生薑,海鹽,t,fr', A14: '鹽焦糖,皮革,香草,b,sp', A15: '青蘋果,汽水,薄荷葉,t,fr',
    B01: '鳶尾,白胡椒,羊絨,h,co', B02: '曬過的棉麻,甜橙,向日葵,h,fr', B03: '桂花,杏桃,琥珀,h,fl', B04: '皮革,樺木,杜松,b,wd', B05: '鈴蘭,梨子,白麝香,h,fl',
    B06: '蜂蜜,烤麵包,檀香,b,wd', B07: '廣藿香,苦艾,黑胡椒,b,dk', B08: '森林苔蘚,紫羅蘭葉,晨露,b,wd', B09: '海鹽,睡蓮,臭氧,t,co', B10: '烤榛果,葵花籽,牛奶,b,fr',
    B11: '煙燻木,墨水,黑醋栗,b,co', B12: '柚子,溫泉,綠茶,t,wd', B13: '椰子,海鹽,香草,h,fr', B14: '冰川水,薄荷,白茶,t,co', B15: '茉莉,花蜜,粉紅胡椒,h,fl',
    C01: '黑玫瑰,石榴,荊棘,h,dk', C02: '苦艾,辣椒,焦糖,t,dk', C03: '梔子,白麝香,黑胡椒,h,dk', C04: '黑巧克力,牛奶,香草,b,dk', C05: '肉桂,櫻桃,火藥,h,dk',
    C06: '菸草,雨天柏油,威士忌,b,co', C07: '晚香玉,蜂蜜,沒藥,h,dk', C08: '沒藥,黑莓,皮革,b,dk', C09: '白松香,鳶尾根,雪松,t,wd', C10: '番紅花,跳跳糖,苦艾,h,fa',
    C11: '黑醋栗,乳香,天鵝絨,t,dk', C12: '焚香灰燼,雪松,微塵,b,co', C13: '紫羅蘭,粉餅,舊蕾絲,h,co', C14: '龍涎,深海,沒藥,b,fa', C15: '苦橙,墨水,薄霧,t,fa',
    D01: '香草,洋甘菊,蜂蜜,b,fl', D02: '雪松,威士忌,皮革,b,wd', D03: '佛手柑,伯爵茶,紙張,t,wd', D04: '紙莎草,舊書,紫羅蘭,b,fa', D05: '小蒼蘭,曬乾的床單,蘋果,h,fl',
    D06: '羊絨木,香草,午後陽光,b,wd', D07: '檀香,綠茶,竹,b,wd', D08: '甜橘,可樂,跳跳糖,t,fr', D09: '薰衣草,棉被,雨聲,h,fl', D10: '百香果,鳳梨,薑汁汽水,t,fr',
    D11: '鼠尾草,石墨,冷泉,h,wd', D12: '綠茶,迷迭香,鉛筆木,h,wd', D13: '大馬士革玫瑰,香檳,白麝香,h,fl', D14: '香根草,舊書,煙,b,fa', D15: '牡丹,香檳,玫瑰,h,fl',
    E01: '臭氧,墨水,靜電,t,sp', E02: '礦石,冷金屬,白麝香,h,sp', E03: '橙花,黑胡椒,白麝香,h,sp', E04: '紫羅蘭葉,鏡面,薄荷,t,sp', E05: '零陵香豆,薰衣草,棉花糖,b,fa',
    E06: '嫩芽綠葉,晨露,青草,t,sp', E07: '白睡蓮,月光,礦石,h,fa', E08: '薄荷,像素糖,臭氧,t,sp', E09: '雨後泥土,舊照片,香草,b,sp', E10: '櫻花,楓糖,雪,h,sp',
    E11: '琥珀,夜來香,晨光,b,sp', E12: '星茴香,星塵,黑醋栗,h,fa'
  };
  var SCENT = {}; Object.keys(ESS).forEach(function (k) { var x = ESS[k].split(','); SCENT[k] = [x[0], x[3], x.slice(0, 3), x[4]]; });
  var FAMILIES = [
    { id: 'fl', n: '花香系列', en: 'FLORAL', d: '溫柔、害羞、浪漫、優雅、細膩' },
    { id: 'fr', n: '果香系列', en: 'FRUITY', d: '元氣、天然呆、活潑、幽默、犬系' },
    { id: 'wd', n: '木質系列', en: 'WOODY', d: '成熟、理性、沉穩、可靠' },
    { id: 'co', n: '冷香系列', en: 'COOL', d: '三無、冰山、寡言、疏離、神秘' },
    { id: 'dk', n: '暗黑系列', en: 'DARK', d: '腹黑、病嬌、毒舌、小惡魔、偏執（虛構劇情的氛圍與張力，不能蓋過你的拉黑、退出、隱私與通知設定）' },
    { id: 'fa', n: '幻想系列', en: 'FANTASY', d: '電波、中二、夢幻、藝術家、哲學家' },
    { id: 'sp', n: '特殊系列', en: 'SPECIAL', d: '反差、覺醒、記憶、季節、晝夜這類特殊機制' }
  ];
  var NOTES = [
    { id: 't', n: '前調', en: 'TOP', fr: 'TÊTE', layer: '表層人格', d: '第一印象、口癖、說話方式；剛見面、換新話題時最明顯' },
    { id: 'h', n: '中調', en: 'HEART', fr: 'CŒUR', layer: '核心人格', d: '日常行為、價值觀、情緒反應；平常相處大多是這個味道' },
    { id: 'b', n: '後調', en: 'BASE', fr: 'FOND', layer: '深層人格', d: '內在動機、在意與害怕的事、心理矛盾；聊久了、深夜、動情時才慢慢透出來（也叫基調）' }
  ];
  var BASE_SCENT = '肌膚麝香';   // 角色原始人格＝永遠在後調裡的「本香」
  function scentOf(id) { var x = SCENT[id]; return x ? x[0] : (PACK[id] ? PACK[id].n : id); }
  function accordOf(id) { var x = SCENT[id]; return x ? x[2] : []; }
  function familyOf(id) { var x = SCENT[id]; return x ? x[3] : 'sp'; }
  function noteOf(t) { return t && t.n && /^[thb]$/.test(t.n) ? t.n : (SCENT[t && t.id] || [0, 'h'])[1]; }
  // 三層香調：{ t: [{id, scent, n, pct, inTier}], h: [...], b: [...] }，後調最前面是角色本香；inTier＝在那一層裡的比例
  function notes(rc) {
    rc = norm(rc); var comp = composition(rc), o = { t: [], h: [], b: [] };
    o.b.push({ id: '', scent: BASE_SCENT, n: '原始人格', pct: comp[0].pct });
    rc.traits.forEach(function (t, i) { if (comp[i + 1].pct > 0 || !dropsTotal(rc)) o[noteOf(t)].push({ id: t.id, scent: scentOf(t.id), n: PACK[t.id].n, pct: comp[i + 1].pct }); });
    ['t', 'h', 'b'].forEach(function (k) { var tot = o[k].reduce(function (s, x) { return s + (x.id ? x.pct : 0); }, 0); o[k].forEach(function (x) { x.inTier = x.id && tot ? Math.round(x.pct / tot * 100) : 0; }); });
    return o;
  }

  // ---------- 滴管：每個性格包滴了幾滴（d），比例照滴數算；容量 vol 滴 ----------
  var VOLS = [12, 20, 30];
  function dropsTotal(rc) { return (rc.traits || []).reduce(function (s, t) { return s + (t.d || 0); }, 0); }
  function hasDrops(rc) { return (rc.traits || []).length > 0 && rc.traits.every(function (t) { return t.d != null; }); }
  // 沒滴數的舊配方：照比例換算成滿瓶的滴數（最大餘數法，加總剛好等於 T）
  function spread(ws, T) {
    var sum = ws.reduce(function (a, b) { return a + b; }, 0) || 1, raw = ws.map(function (w) { return w / sum * T; }), out = raw.map(Math.floor), left = T - out.reduce(function (a, b) { return a + b; }, 0);
    raw.map(function (r, i) { return [r - Math.floor(r), i]; }).sort(function (a, b) { return b[0] - a[0]; }).slice(0, left).forEach(function (x) { out[x[1]]++; });
    return out;
  }
  function dropsOf(rc) { rc = norm(rc); if (!rc.traits.length) return []; return hasDrops(rc) ? rc.traits.map(function (t) { return t.d; }) : spread(rc.traits.map(function (t) { return t.w; }), rc.vol); }
  // 比例跟著滴數走
  function wFromDrops(traits) {
    var d = traits.map(function (t) { return t.d || 0; }), T = d.reduce(function (a, b) { return a + b; }, 0);
    var w = T ? spread(d, 100) : traits.map(function () { return 0; });
    return traits.map(function (t, i) { return Object.assign({}, t, { w: w[i] }); });
  }
  // 滴一滴（delta 可以是負的）；回傳新的 traits
  function addDrop(rc, i, delta) {
    var d = dropsOf(rc), T = d.reduce(function (a, b) { return a + b; }, 0);
    if (delta > 0 && T + delta > rc.vol) delta = rc.vol - T;
    var t = rc.traits.map(function (x, k) { return Object.assign({}, x, { d: d[k] }); });
    if (t[i]) t[i].d = Math.max(0, t[i].d + (delta || 0));
    return wFromDrops(t);
  }
  // 拖了比例滑桿：滴數照新比例重分，總滴數不變
  function dropsFromW(rc) {
    var d = dropsOf(rc), T = d.reduce(function (a, b) { return a + b; }, 0), n = spread(rc.traits.map(function (t) { return t.w; }), T);
    return rc.traits.map(function (t, i) { return Object.assign({}, t, { d: n[i] }); });
  }
  // 瓶子裡裝了多滿（0～1）：原始人格先墊底，滴進去的香精把剩下的空間填滿
  function fillOf(rc) {
    rc = norm(rc); var r = rc.retain / 100;
    if (!rc.traits.length) return r;
    if (!hasDrops(rc)) return 1;
    return r + (1 - r) * Math.min(1, dropsTotal(rc) / rc.vol);
  }

  // ---------- 配方 ----------
  function blank() {
    return { v: 1, name: '', mode: 'simple', retain: 60, traits: [], params: {}, speech: { cpf: '2', cp: [], words: [], ban: [] }, emo: { show: 55, swing: 35, r: {} }, ctx: {}, layers: { mask: [], core: [], shadow: [] }, color: '',
      vol: 20, fix: 60, dil: 20, bottle: 'P001', glass: 'clear', cap: 'auto', deco: 'none', liq: 'grad', fx: 'none', finish: 'gold', tag: { font: 'serif', pat: 'lace', sign: true } };
  }
  // 香水瓶的外觀（只影響畫面，不影響性格；畫法在 os/persona-bottles.js 和 os/persona-3d.js）
  var BOTTLES = []; for (var bi = 1; bi <= 36; bi++) BOTTLES.push('P' + ('00' + bi).slice(-3));
  var BOTTLE_OLD = { heart: 'P001', shell: 'P015', atomizer: 'P028', crystal: 'P025', urn: 'P027', medal: 'P030' };   // 第一版的六只
  var GLASSES = ['clear', 'frost', 'pearl', 'obsidian', 'rosemetal', 'emerald', 'crackle', 'galaxy', 'sakura'];
  var CAPS = ['auto', 'crown', 'rose', 'gem', 'bow', 'metal'], DECOS = ['none', 'ribbon', 'lace', 'chain', 'pendant', 'flower'];
  var LIQS = ['grad', 'layer', 'mix', 'pearl', 'glitter', 'stars'], FXS = ['none', 'petals', 'stars', 'butterfly', 'bubbles', 'magic'];
  var FINISHES = ['gold', 'rose', 'pearl', 'black'], FONTS = ['serif', 'script', 'round'], PATS = ['none', 'lace', 'floral', 'stars'];
  function pick(v, list, d) { return list.indexOf(v) >= 0 ? v : d; }
  function norm(rc) {
    var r = blank(); if (!rc || typeof rc !== 'object') return r;
    r.name = String(rc.name || '').slice(0, 24); r.mode = ['simple', 'adv', 'expert'].indexOf(rc.mode) >= 0 ? rc.mode : 'simple';
    r.retain = clamp(rc.retain == null ? 60 : +rc.retain, 0, 100);
    r.traits = cleanTraits(rc.traits, 5);
    if (rc.params && typeof rc.params === 'object') for (var k in rc.params) if (PARAM[k] && isFinite(rc.params[k])) r.params[k] = clamp(+rc.params[k], 0, 100);
    var sp = rc.speech && typeof rc.speech === 'object' ? rc.speech : {};
    ['self', 'selfCustom', 'call', 'len', 'tone', 'cpf', 'humor', 'honor', 'emoji', 'act', 'mono', 'dialect'].forEach(function (k) { if (sp[k] != null) r.speech[k] = String(sp[k]).slice(0, 20); });
    ['cp', 'words', 'ban'].forEach(function (k) { r.speech[k] = (Array.isArray(sp[k]) ? sp[k] : []).map(function (x) { return String(x).trim().slice(0, 16); }).filter(Boolean).slice(0, 12); });
    if (sp.sample) r.speech.sample = String(sp.sample).slice(0, 120);
    var em = rc.emo && typeof rc.emo === 'object' ? rc.emo : {};
    r.emo.show = clamp(em.show == null ? 55 : +em.show, 0, 100); r.emo.swing = clamp(em.swing == null ? 35 : +em.swing, 0, 100);
    if (em.r) EMOS.forEach(function (e) { if (REACT[em.r[e.id]]) r.emo.r[e.id] = em.r[e.id]; });
    if (rc.ctx) CONTEXTS.forEach(function (c) { var x = rc.ctx[c.id]; if (x && typeof x === 'object') r.ctx[c.id] = { on: !!x.on, pack: PACK[x.pack] ? x.pack : '', note: String(x.note || '').slice(0, 60) }; });
    var L = rc.layers || {}; r.layers = { mask: cleanTraits(L.mask, 3), core: cleanTraits(L.core, 3), shadow: cleanTraits(L.shadow, 3) };
    if (rc.color && /^#[0-9a-f]{6}$/i.test(rc.color)) r.color = rc.color;
    if (rc.from) r.from = String(rc.from).slice(0, 20);
    r.bottle = pick(BOTTLE_OLD[rc.bottle] || rc.bottle, BOTTLES, r.bottle);
    r.finish = pick(rc.finish, FINISHES, r.finish); r.glass = pick(rc.glass, GLASSES, r.glass); r.cap = pick(rc.cap, CAPS, r.cap); r.deco = pick(rc.deco, DECOS, r.deco);
    r.liq = pick(rc.liq, LIQS, r.liq); r.fx = pick(rc.fx, FXS, r.fx); r.vol = VOLS.indexOf(+rc.vol) >= 0 ? +rc.vol : r.vol;
    r.fix = clamp(rc.fix == null ? 60 : +rc.fix, 0, 100); r.dil = clamp(rc.dil == null ? 0 : +rc.dil, 0, 100);   // 舊配方沒有稀釋液＝原液，表現跟以前一樣
    var tg = rc.tag && typeof rc.tag === 'object' ? rc.tag : {};
    r.tag = { font: pick(tg.font, FONTS, 'serif'), pat: pick(tg.pat, PATS, 'lace'), sign: tg.sign !== false };
    if (hasDrops(r)) { var dt = dropsTotal(r); if (dt > r.vol) r.vol = VOLS.filter(function (v) { return v >= dt; })[0] || 30; }
    return r;
  }
  function cleanTraits(a, max) {
    var seen = {}; return (Array.isArray(a) ? a : []).filter(function (t) { if (!t || !PACK[t.id] || seen[t.id]) return false; seen[t.id] = 1; return true; }).slice(0, max)
      .map(function (t) { var o = { id: t.id, w: clamp(t.w == null ? 20 : +t.w, 0, 100), k: clamp(t.k == null ? 70 : +t.k, 0, 100) }; if (/^[thb]$/.test(t.n)) o.n = t.n; if (t.d != null && isFinite(t.d)) o.d = clamp(t.d, 0, 30); return o; });
  }
  function clamp(n, a, b) { n = Number(n); if (!isFinite(n)) n = a; return Math.max(a, Math.min(b, Math.round(n))); }
  // 比例加總固定 100：改其中一項，其他照原本比例分剩下的
  function rebalance(traits, idx, w) {
    var t = traits.map(function (x) { return Object.assign({}, x); }); if (!t.length) return t;
    if (t.length === 1) { t[0].w = 100; return t; }
    w = clamp(w, 0, 100); t[idx].w = w;
    var rest = 100 - w, others = t.filter(function (x, i) { return i !== idx; }), sum = others.reduce(function (s, x) { return s + x.w; }, 0);
    others.forEach(function (x) { x.w = sum > 0 ? x.w / sum * rest : rest / others.length; });
    var tot = 0; t.forEach(function (x, i) { if (i !== idx) { x.w = Math.round(x.w); tot += x.w; } });
    var drift = rest - tot; for (var i = 0; i < t.length && drift; i++) if (i !== idx) { var d = drift > 0 ? 1 : -1; if (t[i].w + d >= 0) { t[i].w += d; drift -= d; i = -1; } }
    return t;
  }
  // 比例；全部都是 0（例如香精放上檯子還沒滴）就全部當 0，不平均分
  function weights(traits) { var s = traits.reduce(function (a, t) { return a + t.w; }, 0); return traits.map(function (t) { return s > 0 ? t.w / s : (traits.some(function (x) { return x.d != null; }) ? 0 : 1 / traits.length); }); }
  // 新增性格包的實際混合（還沒乘保留度）；稀釋液越多，每一種的表現濃度越淡
  function mixOf(traits, dil) {
    var w = weights(traits), o = {}, on = w.some(function (x) { return x > 0; }), f = 1 - (dil || 0) / 100 * 0.55;
    PARAMS.forEach(function (p) { var v = 0; traits.forEach(function (t, i) { v += w[i] * (50 + (val(PACK[t.id], p.k) - 50) * t.k / 100 * f); }); o[p.k] = on ? v : 50; });
    return o;
  }
  // 最終 40 項：P = r·B + (1−r)·mix，手動調過的直接用手動值
  function compute(rc, base) {
    rc = norm(rc); var m = mixOf(rc.traits, rc.dil), r = rc.retain / 100, o = {};
    PARAMS.forEach(function (p) { var b = base && base[p.k] != null ? base[p.k] : 50; o[p.k] = rc.params[p.k] != null ? rc.params[p.k] : Math.round(r * b + (1 - r) * m[p.k]); });
    return o;
  }
  // 最終人格構成：原始人格 r%，其餘照比例
  function composition(rc) {
    rc = norm(rc); var r = rc.retain, w = weights(rc.traits);
    return [{ id: '', n: '角色原始人格', pct: r }].concat(rc.traits.map(function (t, i) { return { id: t.id, n: PACK[t.id].n, pct: Math.round((100 - r) * w[i] * 10) / 10 }; }));
  }
  function level(k) { return k <= 0 ? '不啟用' : k <= 20 ? '微量點綴，偶爾出現' : k <= 40 ? '輕度特徵' : k <= 60 ? '明顯影響日常語氣' : k <= 80 ? '主要人格特色' : '高辨識度的強烈演出'; }
  function colorOf(rc) {
    rc = norm(rc); if (rc.color) return rc.color; if (!rc.traits.length) return '#C9B6E8';
    var w = weights(rc.traits), r = 0, g = 0, b = 0;
    if (!w.some(function (x) { return x > 0; })) return '#C9B6E8';
    rc.traits.forEach(function (t, i) { var c = hex(packColor(t.id)); r += c[0] * w[i]; g += c[1] * w[i]; b += c[2] * w[i]; });
    return '#' + [r, g, b].map(function (x) { return ('0' + Math.round(x).toString(16)).slice(-2); }).join('');
  }
  var SHUE = { A: 335, B: 32, C: 278, D: 162, E: 212 };
  function packColor(id) {   // 同系列在同一個色相帶裡，每包錯開，深淺交替
    var p = PACK[id]; if (!p) return '#C9B6E8';
    var n = +p.id.slice(1) - 1, h = (SHUE[p.s] + ((n * 29) % 84) - 42 + 360) % 360, l = n % 2 ? 66 : 76, sat = p.s === 'C' ? 58 : 72;
    return hsl(h, sat, l);
  }
  function hsl(h, s, l) {
    s /= 100; l /= 100; var k = function (n) { return (n + h / 30) % 12; }, a = s * Math.min(l, 1 - l);
    var f = function (n) { return l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))); };
    return '#' + [f(0), f(8), f(4)].map(function (x) { return ('0' + Math.round(x * 255).toString(16)).slice(-2); }).join('');
  }
  function hex(c) { c = String(c).replace('#', ''); return [parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16)]; }

  // ---------- 存檔 ----------
  function load() { try { var d = JSON.parse(localStorage.getItem(KEY) || 'null'); if (d && typeof d === 'object' && d.chars) return d; } catch (e) { /* 略過 */ } return { chars: {}, favs: [], used: {} }; }
  function save(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { /* 空間不夠就算了 */ } }
  function uid() { return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  var store = {
    all: load,
    of: function (cid) { var d = load(); return d.chars[cid] || { active: '', slots: [] }; },
    active: function (cid) { var c = store.of(cid); for (var i = 0; i < c.slots.length; i++) if (c.slots[i].id === c.active) return c.slots[i]; return null; },
    put: function (cid, slot) {   // 新建或更新一個人格存檔；舊版本進歷史（最多 20 筆）
      var d = load(), c = d.chars[cid] || (d.chars[cid] = { active: '', slots: [] }), rc = norm(slot.recipe), now = Date.now(), cur = null;
      for (var i = 0; i < c.slots.length; i++) if (c.slots[i].id === slot.id) cur = c.slots[i];
      if (!cur) { if (c.slots.length >= 30) return null; cur = { id: slot.id || uid(), at: now, hist: [] }; c.slots.push(cur); }
      else if (cur.recipe && JSON.stringify(cur.recipe) !== JSON.stringify(rc)) { cur.hist = [{ at: cur.at, recipe: cur.recipe }].concat(cur.hist || []).slice(0, 20); }
      cur.name = String(slot.name || rc.name || '未命名人格').slice(0, 24); cur.recipe = rc; cur.at = now;
      d.used = d.used || {}; rc.traits.concat(rc.layers.mask, rc.layers.core, rc.layers.shadow).forEach(function (t) { d.used[t.id] = (d.used[t.id] || 0) + 1; });
      save(d); return cur;
    },
    remove: function (cid, id) { var d = load(), c = d.chars[cid]; if (!c) return; c.slots = c.slots.filter(function (s) { return s.id !== id; }); if (c.active === id) c.active = ''; save(d); },
    setActive: function (cid, id) { var d = load(), c = d.chars[cid] || (d.chars[cid] = { active: '', slots: [] }); c.active = id || ''; save(d); try { localStorage.setItem('warmth.persona.rev', String(Date.now())); } catch (e) { /* 略過 */ } },
    favs: function () { return load().favs || []; },
    fav: function (rc) { var d = load(); d.favs = [{ id: uid(), at: Date.now(), recipe: norm(rc) }].concat(d.favs || []).slice(0, 50); save(d); },
    unfav: function (id) { var d = load(); d.favs = (d.favs || []).filter(function (f) { return f.id !== id; }); save(d); },
    used: function () { return load().used || {}; }
  };

  // ---------- 分享碼／匯入 ----------
  function shareCode(rc) { var j = JSON.stringify(norm(rc)); try { return 'WP1:' + btoa(unescape(encodeURIComponent(j))); } catch (e) { return ''; } }
  function parse(text) {
    var t = String(text || '').trim(); if (!t) return null;
    try {
      if (/^WP1:/.test(t)) return norm(JSON.parse(decodeURIComponent(escape(atob(t.slice(4).replace(/\s+/g, ''))))));
      var j = JSON.parse(t);
      if (j && Array.isArray(j.traits) && j.traits.length && j.traits[0].weight != null) {   // 設計稿的 JSON 格式（weight / intensity 是 0–1）
        return norm({ name: j.name, retain: (j.base_personality_retention != null ? j.base_personality_retention : 0.6) * 100, mode: 'adv', traits: j.traits.map(function (x) { return { id: x.id, w: x.weight * 100, k: (x.intensity != null ? x.intensity : 0.7) * 100 }; }), speech: j.speech ? { len: j.speech.sentence_length === 'short' ? 'short' : '', cp: j.speech.catchphrases || [] } : {}, bottle: j.flacon && j.flacon.bottle, finish: j.flacon && j.flacon.finish, glass: j.flacon && j.flacon.glass, cap: j.flacon && j.flacon.cap, deco: j.flacon && j.flacon.deco, liq: j.flacon && j.flacon.liquid, fx: j.flacon && j.flacon.fx, tag: j.flacon && j.flacon.tag, vol: j.capacity, fix: j.fixative != null ? j.fixative * 100 : null, dil: j.solvent != null ? j.solvent * 100 : null });
      }
      return norm(j);
    } catch (e) { return null; }
  }
  function exportJSON(rc) {   // 設計稿的資料結構
    rc = norm(rc); var P = compute(rc);
    return { recipe_id: 'persona_' + Date.now().toString(36), name: rc.name, version: '1.0', base_personality_retention: rc.retain / 100,
      traits: rc.traits.map(function (t, i) { return { id: t.id, name: PACK[t.id].n, weight: Math.round(weights(rc.traits)[i] * 100) / 100, intensity: t.k / 100 }; }),
      drops: dropsOf(rc), capacity: rc.vol, fixative: rc.fix / 100, solvent: rc.dil / 100,
      notes: (function () { var n = notes(rc), m = function (k) { return n[k].filter(function (x) { return x.id; }).map(function (x) { return { id: x.id, scent: x.scent, ratio: x.inTier / 100 }; }); }; return { top: m('t'), heart: m('h'), base: m('b') }; })(),
      flacon: { bottle: rc.bottle, glass: rc.glass, cap: rc.cap, deco: rc.deco, liquid: rc.liq, fx: rc.fx, finish: rc.finish, tag: rc.tag },
      personality_parameters: P, speech: rc.speech, emotion: rc.emo, context_states: rc.ctx, layers: rc.layers,
      story_personality: { enabled: rc.layers.shadow.length > 0, separate_save: true },
      preserve: { identity: true, appearance: true, background: true, memories: true, core_values: true },
      permissions: { inherit_user_settings: true, allow_unapproved_actions: false } };
  }

  // ---------- 提示詞 ----------
  var RULES = ['使用者設定、隱私及功能授權', '角色不可變更的身份、身世及世界觀', '原始人格與核心價值觀', '玩家選擇的人格配方', '手動設定的詳細人格參數', '情境人格及短期情緒', '語言風格、口癖與隨機表情'];
  function traitLine(t, w) {
    var p = PACK[t.id], role = w >= 0.4 ? '主要' : w >= 0.2 ? '次要' : '點綴';
    return p.n + '（' + role + '，濃度 ' + t.k + '%：' + p.d + (p.speech ? '；說話：' + p.speech : '') + '；口吻像「' + p.say + '」）';
  }
  function tendencies(rc, max) {
    var m = mixOf(rc.traits, rc.dil), out = [];
    PARAMS.forEach(function (p) {
      var man = rc.params[p.k] != null, dev = man ? (rc.params[p.k] - 50) : (m[p.k] - 50) * (1 - rc.retain / 100 * 0.5);
      var a = Math.abs(dev); if (a < (man ? 15 : 9)) return;
      out.push({ a: a + (man ? 100 : 0), t: (a >= 25 ? '很' : '偏') + (dev > 0 ? p.hi : p.lo) });
    });
    out.sort(function (x, y) { return y.a - x.a; });
    return out.slice(0, max).map(function (x) { return x.t.replace(/^很很/, '很').replace(/^偏很/, '偏'); });
  }
  function speechLines(sp) {
    var L = [], self = sp.self === 'custom' ? sp.selfCustom : sp.self;
    if (self) L.push('自稱「' + self + '」');
    if (sp.call) L.push('稱呼對方「' + sp.call + '」');
    if (sp.len) L.push('句子' + optName(SPEECH.len, sp.len));
    if (sp.tone) L.push('語氣' + optName(SPEECH.tone, sp.tone));
    if (sp.cp && sp.cp.length && sp.cpf !== '0') L.push('口癖「' + sp.cp.join('」「') + '」' + ({ 1: '極少用', 2: '偶爾用', 3: '常常用' }[sp.cpf] || '偶爾用') + '，不要每句都塞');
    if (sp.humor) L.push('幽默方式：' + optName(SPEECH.humor, sp.humor));
    if (sp.honor) L.push('敬語程度：' + optName(SPEECH.honor, sp.honor));
    if (sp.emoji) L.push('表情符號：' + optName(SPEECH.emoji, sp.emoji));
    if (sp.act) L.push('動作描寫：' + optName(SPEECH.act, sp.act));
    if (sp.mono) L.push('內心獨白：' + optName(SPEECH.mono, sp.mono));
    if (sp.dialect) L.push('用語：' + optName(SPEECH.dialect, sp.dialect));
    if (sp.words && sp.words.length) L.push('常用詞：' + sp.words.join('、'));
    if (sp.ban && sp.ban.length) L.push('絕對不說：' + sp.ban.join('、'));
    if (sp.sample) L.push('語氣範例：「' + sp.sample + '」');
    return L;
  }
  function season(m) { return m >= 3 && m <= 5 ? '春' : m >= 6 && m <= 8 ? '夏' : m >= 9 && m <= 11 ? '秋' : '冬'; }
  function promptOf(rc, opt) {
    rc = norm(rc); opt = opt || {};
    if (!rc.traits.length && !Object.keys(rc.params).length && !speechLines(rc.speech).length && !rc.layers.mask.length && !rc.layers.core.length) return '';
    var w = weights(rc.traits), L = [], now = opt.now || new Date(), h = now.getHours();
    L.push('- 你還是原本的你：身份、身世、外貌、記憶、核心價值觀和說話習慣都不變；下面只是「表現方式的調味」（原始人格保留 ' + rc.retain + '%）。和上面的人設衝突時，以上面為準。');
    var live = rc.traits.filter(function (t, i) { return w[i] > 0; }), lw = w.filter(function (x) { return x > 0; });
    if (live.length) L.push('- 性格調味：' + live.map(function (t, i) { return traitLine(t, lw[i]); }).join('；'));
    if (live.length) {
      var nt = notes(rc), nl = function (k) { return nt[k].filter(function (x) { return x.id && x.pct > 0; }).map(function (x) { return x.n + (x.inTier && x.inTier < 100 ? ' ' + x.inTier + '%' : ''); }).join('＋'); };
      var parts = [];
      if (nl('t')) parts.push('前調＝表層（第一印象、口癖、說話方式，剛開始聊或換新話題時最明顯）：' + nl('t'));
      if (nl('h')) parts.push('中調＝核心（日常行為、價值觀、情緒反應，平常大多是這個）：' + nl('h'));
      if (nl('b')) parts.push('後調＝深層（內在動機、在意與害怕的事、心理矛盾；不會一直掛在嘴上，聊久了、深夜或動情時才慢慢透出來，和你原本的人格融在一起）：' + nl('b'));
      if (parts.length > 1 || (parts.length === 1 && !nl('h'))) L.push('- 香調層次（不要每一句都表現全部特質，照層次自然出現）：' + parts.join('；') + '。');
    }
    L.push('- 定香（人格穩定度 ' + rc.fix + '%）：' + (rc.fix >= 70 ? '很穩定——不管對方怎麼引導，都維持這份性格和說話方式，不要被一句話帶成別的角色。' : rc.fix >= 40 ? '大致穩定，可以隨情境自然起伏，但核心不變。' : '比較隨性，可以被氣氛帶著走、偶爾露出意外的一面；身份和記憶仍然不變。'));
    if (live.length && rc.dil) L.push('- 濃淡（稀釋 ' + rc.dil + '%）：' + (rc.dil <= 20 ? '特質表現鮮明、辨識度高。' : rc.dil <= 45 ? '特質清楚但不誇張。' : rc.dil <= 70 ? '特質含蓄，點到為止。' : '特質很淡，只在細節裡透一點。'));
    var td = tendencies(rc, opt.short ? 5 : 9); if (td.length) L.push('- 細部傾向：' + td.join('、'));
    if (rc.layers.mask.length || rc.layers.core.length) {
      var nm = function (a) { return a.map(function (t) { return PACK[t.id].n; }).join('、'); };
      L.push('- 表裏：' + (rc.layers.mask.length ? '對外、初次見面、公開場合偏「' + nm(rc.layers.mask) + '」' : '') + (rc.layers.mask.length && rc.layers.core.length ? '；' : '') + (rc.layers.core.length ? '私下、熟了之後、日記和內心想法偏「' + nm(rc.layers.core) + '」' : '') + '。');
    }
    var sl = speechLines(rc.speech); if (sl.length) L.push('- 說話：' + sl.join('；'));
    if (!opt.short) {
      var er = EMOS.filter(function (e) { return rc.emo.r[e.id]; }).map(function (e) { return e.n + '時' + REACT[rc.emo.r[e.id]]; });
      L.push('- 情緒：外露程度 ' + rc.emo.show + '%、起伏 ' + rc.emo.swing + '%' + (er.length ? '；' + er.join('、') : '') + '。情緒都是短暫的，不會因為對方沒上線、沒回覆而一直變糟。');
      var cx = CONTEXTS.filter(function (c) { return c.id !== 'story' && rc.ctx[c.id] && rc.ctx[c.id].on; }).map(function (c) { var x = rc.ctx[c.id]; return c.n + '時' + (x.note || c.d) + (x.pack ? '（偏' + PACK[x.pack].n + '）' : ''); });
      if (cx.length) L.push('- 情境變化（只在當下，結束就自然回到平常）：' + cx.join('；'));
      var has = function (id) { return rc.traits.some(function (t) { return t.id === id; }); };
      if (rc.ctx.wake && rc.ctx.wake.on && h >= 5 && h < 10) L.push('- 現在是早上，你剛起床不久：照「剛睡醒」那樣說話。');
      if (has('E10')) L.push('- 現在是' + season(now.getMonth() + 1) + '天：讓季節自然影響你的情緒和日常習慣。');
      if (has('E11')) L.push('- 現在是' + (h >= 6 && h < 18 ? '白天：用白天的你說話（明亮一點）' : '晚上：用夜晚的你說話（安靜、深一點）') + '。');
    }
    L.push('- 濃度提醒：特質是調味不是口號，不要每一句都在表現；同樣的口癖不要連用。性格包不會給你任何新的記憶、身份或工具權限。');
    return '## 人格調配（玩家在 PERSONA STUDIO 調的「' + (opt.name || rc.name || '自訂人格') + '」）\n' + L.join('\n');
  }
  function prompt(cid, opt) {
    try { var s = store.active(cid); if (!s) return ''; return promptOf(s.recipe, Object.assign({ name: s.name }, opt || {})); } catch (e) { return ''; }
  }
  function shadow(cid) { var s = store.active(cid); return s && s.recipe.layers.shadow.length ? s.recipe.layers.shadow : []; }

  window.YWPersona = {
    PARAMS: PARAMS, PARAM: PARAM, PARAM_GROUPS: PARAM_GROUPS, SERIES: SERIES, PACKS: PACKS, PACK: PACK, OFFICIAL: OFFICIAL, CONTEXTS: CONTEXTS,
    BOTTLES: BOTTLES, FINISHES: FINISHES, GLASSES: GLASSES, CAPS: CAPS, DECOS: DECOS, LIQS: LIQS, FXS: FXS, FONTS: FONTS, PATS: PATS, VOLS: VOLS, SCENT: SCENT, FAMILIES: FAMILIES, NOTES: NOTES, BASE_SCENT: BASE_SCENT, scentOf: scentOf, accordOf: accordOf, familyOf: familyOf, noteOf: noteOf, notes: notes, dropsOf: dropsOf, dropsTotal: dropsTotal, hasDrops: hasDrops, addDrop: addDrop, dropsFromW: dropsFromW, fillOf: fillOf, EMOS: EMOS, REACTS: REACTS, EMO_DEF: EMO_DEF, SPEECH: SPEECH, RULES: RULES, COMPAT: COMPAT,
    blank: blank, norm: norm, rebalance: rebalance, weights: weights, compute: compute, composition: composition, level: level, compat: compat,
    colorOf: colorOf, packColor: packColor, store: store, shareCode: shareCode, parse: parse, exportJSON: exportJSON,
    promptOf: promptOf, prompt: prompt, shadow: shadow, val: val
  };
})();
