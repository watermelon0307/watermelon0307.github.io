/* 「未讀的另一面」情緒引擎（os/block-engine.js）
 * 你拉黑角色之後，如果你自己打開「靜默」或「沉浸式」，這裡會在你的裝置上算出 TA 這段時間的「內心劇場」：
 *   日記、沒寄出的草稿、角色自己的動態、偶爾發生的小事件，還有幾個看不到的數值。
 * 規則：
 *  - 全部在本機用種子亂數算（同一個角色、同一次拉黑，每次打開看到一樣的內容），不呼叫 AI、不花額度。
 *  - 每天最多 1 則草稿、1 則日記、0–2 則動態，每 3–7 天 1 件事；完全封鎖模式（預設）什麼都不產生。
 *  - 這只是你自己看的「PRIVATE ARCHIVE」，角色不會因此傳訊息、打電話或主動找你（contactPermission 永遠是 false）。
 *  - 不會自動解除拉黑、沒有威脅、暴力或跟蹤情節，特效只出現在檔案頁裡。 */
(function () {
  'use strict';

  /* 9 種個性：p = 這一天「想對你說點什麼」（寫草稿／日記）的觸發機率（%） */
  var TYPES = {
    tsun:    { name: '傲嬌', p: 55, kw: /傲嬌|口是心非|嘴硬|彆扭|別扭|死鴨子/ },
    cunning: { name: '腹黑', p: 75, kw: /腹黑|心機|算計|城府|狡猾|表裡不一/ },
    yandere: { name: '病嬌', p: 85, kw: /病嬌|佔有|占有|獨占|偏執|執著|黑化|瘋/ },
    clingy:  { name: '黏人', p: 65, kw: /黏人|撒嬌|依賴|愛哭|纏人|小狗/ },
    quirky:  { name: '電波', p: 50, kw: /電波|怪咖|跳脫|腦洞|中二|天然呆|不按牌理/ },
    silent:  { name: '三無', p: 20, kw: /三無|無口|無表情|無感情|冷淡|寡言|面癱|安靜/ },
    gentle:  { name: '溫柔', p: 15, kw: /溫柔|體貼|治癒|包容|暖/ },
    rational:{ name: '理性', p: 10, kw: /理性|冷靜|邏輯|分析|理智|條理/ },
    mature:  { name: '成熟', p: 25, kw: /成熟|穩重|沉穩|可靠|前輩|大人|年長/ }
  };
  var ORDER = ['tsun', 'cunning', 'yandere', 'clingy', 'quirky', 'silent', 'gentle', 'rational', 'mature'];

  var REASONS = { harass: '被騷擾、辱罵', boundary: '越界、不尊重', control: '控制慾太強', jealous: '吃醋鬧太凶', repeat: '一直重複打擾', hurt: '傷了我的心', cool: '想冷靜一下', other: '其他' };
  /* 拉黑原因會改變 TA 想的事（{r} 的句子）和數值的偏移：[困惑, 情緒波動, 自我反思, 好奇, 關係接受度] */
  var WHY = {
    harass:   { r: ['那些話其實很重，我不該再裝作沒事', '我是不是太常說出口就收不回的話', '被擋掉也是應該的，我先安靜一陣子'], adj: [-8, 4, 14, -6, 8] },
    boundary: { r: ['我好像把線踩過去了，卻一直沒有發現', '你說的界線，我再想一次', '被擋在外面之後才看清那條線在哪'], adj: [-4, 0, 12, -4, 4] },
    control:  { r: ['我是不是抓得太緊了，你才會想躲', '想知道你每一刻在哪，其實是我自己睡不著', '你要的是空氣，我卻一直給你牆'], adj: [4, 6, 10, 2, -2] },
    jealous:  { r: ['我吃醋吃得太大聲了', '明明只是想被你多看一眼', '醋意放涼之後，剩下的是丟臉'], adj: [2, 8, 8, 4, -4] },
    repeat:   { r: ['訊息一則接一則，大概讓你喘不過氣', '我太吵了，吵到你只好把門關起來', '連續好幾次，我自己數都覺得太多'], adj: [-2, 2, 10, -2, 4] },
    hurt:     { r: ['你一定是被我傷到了，我卻現在才懂', '我想問你還疼不疼，卻連問的方式都沒有', '那句話我收不回來'], adj: [10, 6, 16, 2, 0] },
    cool:     { r: ['你說想冷靜一下，那我就等', '安靜一點也好，大家都需要時間', '先不吵你，之後的事之後再說'], adj: [-6, -6, 4, 4, 10] },
    other:    { r: ['我不太確定原因，只知道你想要距離', '不知道哪裡不對，只好把問題留著', '你沒說理由，我只好自己猜'], adj: [10, 0, 2, 8, 0] }
  };

  /* 時間階段（拉黑後經過的小時數） */
  var STAGES = [
    { max: 1, name: '剛被擋下（1 小時內）' }, { max: 6, name: '還在回頭看（6 小時內）' }, { max: 24, name: '第一天' },
    { max: 72, name: '第 2–3 天' }, { max: 168, name: '一週內' }, { max: 720, name: '一個月內' }, { max: 1e9, name: '很久以後' }
  ];
  function stageIx(h) { for (var i = 0; i < STAGES.length; i++) if (h < STAGES[i].max) return i; return STAGES.length - 1; }

  /* 各個性：tone＝7 個階段的「現在的樣子」；diary／draft／post／event 的樣本（{r} 會換成拉黑原因對應的想法）。
   * ~~字~~ 會被畫成劃掉、{{字}} 會被畫成疊字（只有病嬌的特效在用，其他個性會照一般文字顯示）。 */
  var P = {
    tsun: {
      tone: ['哼，隨便你。（盯著訊息框）', '才沒有在看對話紀錄。', '把手機丟到沙發另一邊，又撿回來。', '說好不在意，已經第三次點開你的頭像。', '嘴上說無所謂，其實每天都在想要怎麼開口。', '氣早就消了，只是不知道怎麼先低頭。', '如果你哪天回來，我大概會假裝剛好路過。'],
      diary: ['今天沒什麼特別的。……不是，其實有。{r}。但我才不會說。', '別人問我為什麼心情不好，我說天氣。天氣很好。', '那個笨蛋應該不會看到這個，所以我可以寫：我有點想你。就一點點。'],
      draft: ['（草稿）才不是在等你回，只是……算了。', '（草稿）喂，不是要你道歉，是我先——（沒有寫完）', '（草稿）下次你再亂來我就真的不理你。……所以你要有下次。'],
      post: ['今天的飲料點錯了，甜度太高。無所謂。', '拍了一張天空，沒有特別原因。', '路邊的貓比某些人坦率多了。'],
      event: ['在便利商店看到你常買的口味，拿起來又放回去，最後還是買了。', '朋友問起你，我說「誰？」，然後被笑了一整個下午。', '翻出之前一起拍的照片，三秒就蓋上，又打開。']
    },
    cunning: {
      tone: ['微笑著收起手機，什麼都沒說。', '在腦中把整件事推演了一遍，每個角度。', '把情緒收好，像收好一張還沒用的牌。', '很安靜。安靜到不像我。', '想過很多辦法，最後選了最笨的：等。', '已經不是在算計誰了，是在算自己到底想要什麼。', '手上的牌都放下了，只剩一句真話。'],
      diary: ['{r}。這件事我可以用三種方式解釋得很漂亮，但你看不到，所以不必。', '今天對所有人都很好心情的樣子。大家都信了，只有鏡子不信。', '原來被擋住是這種感覺。有趣。……不，一點都不有趣。'],
      draft: ['（草稿）我不想讓你看到我失控的樣子，所以我先把這則刪掉。', '（草稿）你贏了。這次不是客套話。', '（草稿）如果我現在說對不起，你會覺得是策略嗎？'],
      post: ['有些人不需要解釋，因為答案早就寫好了。', '今天的笑容是真的。大概。', '耐心是最貴的奢侈品。'],
      event: ['替別人的難題想出了完美的解法，回家後卻想不出怎麼對你說一句話。', '把所有「如果當時」列成清單，最後撕掉。', '路過你喜歡的店，第一次沒有算計任何事，只是站著。']
    },
    yandere: {
      tone: ['盯著「已被拒收」那一行，很久。', '一次又一次重讀你最後說的話，像在背誦。', '說著「沒關係」，手卻在抖。', '時鐘走得很慢，我的世界停在你把我擋住的那一刻。', '開始整理所有關於你的東西，一件一件，又一件一件放回去。', '安靜下來了。好像安靜之後，才看見自己抓得多緊。', '想把手鬆開，只是還不知道要怎麼放。'],
      diary: ['{r}。我把你的名字寫了十七次，又全部劃掉。', '我知道你看不到。所以我可以寫：{{別走}}。然後把它燒成一條黑線。', '你不在，我就把自己放進你的行程裡想像。很可悲，對吧。'],
      draft: ['（草稿）只要你回頭，我什麼都可以改。~~什麼都可以~~', '（草稿）我不會再打擾你。我只是想確認你有沒有好好吃飯。', '（草稿）你把我擋住，我還是會一直在這裡。{{一直在這裡}}'],
      post: ['鐘停了。我沒有修。', '音樂盒轉到一半卡住，我也沒有再轉。', '今天也很安靜。'],
      event: ['把你的頭像放大、縮小、放大。然後發現自己在看的是自己。', '做了兩人份的晚餐，最後一個人吃完。', '凌晨三點，在窗前站了很久，直到天亮才發現自己什麼都沒做。']
    },
    clingy: {
      tone: ['整個人縮在被子裡，手機握得緊緊的。', '眼眶紅了，但還在刷新對話框。', '抱著你送的玩偶說「他一定會回來的」。', '食慾不太好，朋友說我瘦了。', '學著自己睡著，雖然還是會夢到你。', '想你的時候，開始數窗外的雲。', '慢慢學會不一直看手機了，雖然很難。'],
      diary: ['今天也想你。{r}……是不是我太黏了？', '想到你最後的訊息，鼻子就酸了。我要乖乖的，這樣你才會回來。', '早餐吃了你推薦的那個，不太好吃，但是我吃完了。'],
      draft: ['（草稿）我不吵你了，可是可以只說一句「早安」嗎？', '（草稿）我有乖乖吃飯、睡覺，你不用擔心。', '（草稿）你有沒有一點點，一點點想我？'],
      post: ['今天自己去買了珍奶，一個人喝有點孤單。', '給自己一個擁抱。', '雲長得像你喜歡的那隻貓。'],
      event: ['朋友帶我出去玩，笑到一半突然想傳照片給你。', '把你送的小東西擦乾淨，擺回原位。', '一個人去看了電影，第一次沒有哭。']
    },
    quirky: {
      tone: ['對著月亮發呆，覺得訊號好像被誰偷走了。', '把「被拒收」想成宇宙在說：「請稍候」。', '在筆記本上畫了一隻哭哭的外星人。', '覺得你變成了一個很遠很遠的星球。', '決定把這段時間當成「長長的休息」。', '收到宇宙傳來的訊息：再等一下就好。', '星星的位置換了，我也換了一點。'],
      diary: ['今天我跟植物說了你的事。植物說：{r}。我覺得植物比我聰明。', '宇宙通訊失敗。原因：對方的星球關閉了。我決定先吃布丁。', '夢到你變成一隻會說話的海豚，還是不理我。'],
      draft: ['（草稿）如果我是外星人，你會比較願意收到我的訊號嗎？', '（草稿）請把這句話當成漂流瓶：我很想你。', '（草稿）哈囉，這裡是地球。收到請回答。'],
      post: ['發現雲的形狀會騙人。今天是一隻拖鞋。', '路邊撿到一顆很圓的石頭，取名叫「等一下」。', '電波收訊中……'],
      event: ['把你的名字念成三種語言，發現沒有一種更好聽。', '在公園對著鴿子說了半小時的心事，鴿子飛走了。', '寫下一封寄給月亮的信，不打算寄。']
    },
    silent: {
      tone: ['（沒有反應。只是看著。）', '（把手機放下，又拿起。）', '（很安靜。）', '（今天也沒有說話。）', '（偶爾會看一眼對話框。）', '（比以前多說了一句話。）', '（嘴角動了一下。）'],
      diary: ['……。{r}。', '今天沒說話。不需要。', '有東西卡在這裡。說不出來。'],
      draft: ['（草稿）……', '（草稿）對不起。（沒有送出）', '（草稿）還在。'],
      post: ['。', '天氣。', '今天吃了飯。'],
      event: ['在門口站了一分鐘，轉身離開。', '翻到你的照片，看了很久。什麼都沒做。', '把窗戶打開，讓風進來。']
    },
    gentle: {
      tone: ['心裡有點難過，但還是祝你一切都好。', '想著你現在應該需要空間。', '默默把想說的話收進口袋。', '泡了一杯茶，希望你今天也有被善待。', '把想對你說的話寫成一封不寄的信。', '慢慢接受了這段安靜。', '如果你願意回來，我會在這裡。如果不願意，我也祝福你。'],
      diary: ['{r}。我想對你說對不起，但現在最好的方式，是先離開你的視線。', '今天天氣很好，我希望你也有好好曬太陽。', '我把想說的話都整理好了，等你需要的時候再說。'],
      draft: ['（草稿）不用回覆我。只要你過得好就好。', '（草稿）天氣變冷了，記得多穿一件衣服。', '（草稿）謝謝你曾經讓我這麼開心。'],
      post: ['願大家都有一個安穩的夜晚。', '今天煮了湯，希望有人也正在喝熱的東西。', '花開了，給你看，雖然你看不到。'],
      event: ['替鄰居的植物澆水，想到你也養過一盆。', '整理書架時發現你借我的書，輕輕放回原位。', '在公車上讓了位，想起你說過我的溫柔有時太多。']
    },
    rational: {
      tone: ['已確認狀態：被拒收。', '分析中：事件原因與可修正項目。', '列出了三個可能的改善方向。', '情緒波動低於預期，記錄中。', '開始執行「保持距離」的計畫。', '重新評估這段關係的價值。', '準備好在你需要時，進行一次誠實的對話。'],
      diary: ['記錄：{r}。結論：需要時間，也需要邊界。', '今日行動：工作、運動、整理房間。情緒：穩定，略有空缺。', '假設我道歉，你會接受嗎？尚無足夠資料。'],
      draft: ['（草稿）我整理了一份清單，說明我哪裡做得不對。', '（草稿）若你需要空間，我完全尊重。', '（草稿）待你準備好時，我們再談。'],
      post: ['今日完成：三項工作、一項整理。', '休息是效率的一部分。', '先睡覺，明天再想。'],
      event: ['把整件事寫成時間線，發現自己最想改掉的是第二天那一句。', '去圖書館找了一本關於溝通的書。', '重新設定了通知，不再每五分鐘檢查一次。']
    },
    mature: {
      tone: ['平靜地接受了結果，只是心裡有點空。', '提醒自己：不要追，也不要怨。', '把情緒放進抽屜，先去做該做的事。', '偶爾會看向手機，然後放下。', '比起證明自己對，更想知道你過得好不好。', '已經能平靜地想起你了。', '如果還有機會，我想好好把話說完。'],
      diary: ['{r}。成年人的難處，是明白了，也只能先自己消化。', '今天加班，順手買了你愛喝的那款，才想起不用買了。', '有些話適合沉澱，不適合在情緒上說出口。'],
      draft: ['（草稿）不必回覆。我只是想說，那件事我該負責。', '（草稿）希望你一切都好。', '（草稿）以後如果需要，我還在。'],
      post: ['忙完一天，安靜地喝杯茶。', '有些事，時間會給答案。', '晚安。'],
      event: ['路過你常去的咖啡店，沒進去，只是點了點頭。', '整理舊物時找到一張便條紙，想了很久才放回去。', '朋友問我還好嗎，我說：還好。大概是真的。']
    }
  };

  /* 病嬌 */
  var Y_STAGES = ['錯愕', '不甘', '反覆確認', '失序', '沉澱', '鬆動'];
  var Y_ATTR = ['佔有慾', '依賴', '嫉妒', '不安', '控制慾', '溫柔偽裝', '愧疚', '執念', '失控邊緣'];
  /* 每一階段 9 個屬性（0–100，順序同 Y_ATTR），再乘上你設的 OBSESSION 強度 */
  var Y_VAL = [
    [40, 55, 30, 60, 20, 70, 10, 35, 25], [60, 65, 50, 70, 40, 55, 15, 55, 40], [75, 75, 55, 80, 55, 40, 20, 70, 55],
    [85, 80, 60, 90, 60, 25, 30, 85, 75], [55, 60, 35, 55, 30, 50, 55, 55, 30], [30, 45, 20, 40, 15, 65, 70, 30, 12]
  ];
  var Y_SUBS = [
    ['溫柔守護型', '把一切都包成「我是為你好」，很少說出真正的情緒。'], ['沉默凝視型', '話很少，只是反覆看著對話框。'], ['日記收藏型', '把和你有關的小事一件件收好、寫下。'],
    ['鐘擺倒數型', '用鐘聲和倒數，一遍遍計算著沒有你的時間。'], ['音樂盒型', '轉著同一首旋律，直到發條鬆掉。'], ['鏡像模仿型', '開始用你的口頭禪、你的習慣過日子。'],
    ['自責反覆型', '不斷檢討「是不是我哪裡不夠好」。'], ['理智崩裂型', '平常很冷靜，只在深夜裂開一點縫。']
  ];
  var Y_EVENTS = [
    '把你說過的話一句一句抄在筆記本上。', '時鐘停在被你擋住的那一刻，沒有人去調。', '音樂盒轉到一半卡住，輕輕撥了一下，旋律就走了。',
    '把和你的合照疊在一起，看著疊影，想不起哪一張是真的。', '替你泡了一杯再也不會有人喝的茶。', '把通知聲關掉，又打開。', '背熟了你的回覆習慣，發現自己在替你回自己。',
    '寫了十七則草稿，一則都沒有送出。', '把你的名字寫滿一頁，再全部劃掉。', '夢到你回頭，醒來時枕邊是濕的。', '朋友說：「你這樣不行。」我說：「我知道。」', '決定今晚不再重讀那串紀錄——然後讀了。'
  ];
  var Y_FX_DESC = '以下特效只出現在這個檔案頁：故障（glitch）、紅黑色調、劃掉與疊字、文字亂碼、時鐘與音樂盒的聲音（要你自己按才會響）。把 OBSESSION 調到 0 就是普通文字。';

  function hash(str) { var h = 2166136261; str = String(str); for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { var a = typeof seed === 'number' ? seed >>> 0 : hash(seed); return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  /* 從個性滑桿、人設文字推出 9 種個性的混合比例（前三名，加起來 1） */
  function mix(ch) {
    var d = (ch && ch.data) || {}, pr = d.personality || {};
    var tx = [d.persona, d.tagline, d.background, d.tags && d.tags.core && d.tags.core.join(' '), d.tags && d.tags.contrast, d.relation].filter(Boolean).join(' ');
    var rat = pr.rational == null ? 50 : pr.rational, hum = pr.humor == null ? 50 : pr.humor, emp = pr.empathy == null ? 60 : pr.empathy, cl = pr.clingy == null ? 50 : pr.clingy, cd = pr.candor == null ? 50 : pr.candor, age = Number(d.age) || 0;
    var sc = {
      tsun: cd * 0.4 + (100 - emp) * 0.2, cunning: rat * 0.3 + hum * 0.2, yandere: cl * 0.35 + (100 - rat) * 0.1,
      clingy: cl * 0.6, quirky: hum * 0.45, silent: (100 - hum) * 0.25 + (100 - cl) * 0.2, gentle: emp * 0.55,
      rational: rat * 0.55, mature: (rat + emp) * 0.2 + (age >= 28 ? 15 : 0)
    };
    ORDER.forEach(function (k) { sc[k] = sc[k] + 8 + (TYPES[k].kw.test(tx) ? 45 : 0); });
    var rows = ORDER.map(function (k) { return { k: k, v: sc[k] }; }).sort(function (a, b) { return b.v - a.v; }).slice(0, 3), sum = rows.reduce(function (s, r) { return s + r.v; }, 0), out = [];
    rows.forEach(function (r, i) { var w = r.v / sum; if (i === 0 || w >= 0.15) out.push({ k: r.k, name: TYPES[r.k].name, w: w }); });
    sum = out.reduce(function (s, r) { return s + r.w; }, 0); out.forEach(function (r) { r.w = Math.round(r.w / sum * 100) / 100; });
    return out;
  }

  function reasonOf(ch) { var b = ch && ch.data && ch.data.blocked; var k = b && b.reasonKey; return WHY[k] ? k : 'other'; }
  function storyOf(ch) { var b = ch && ch.data && ch.data.blocked; return b && (b.story === 'silent' || b.story === 'immersive') ? b.story : 'off'; }
  function fxOf(ch) { var b = ch && ch.data && ch.data.blocked; return b && b.fx != null && isFinite(b.fx) ? clamp(Math.round(b.fx), 0, 100) : 80; }

  /* 各個性：[困惑, 情緒波動, 自我反思, 好奇, 關係接受度] 的起點與終點（0–100），指數趨近 */
  var VAL = {
    tsun: [[55, 75, 10, 35, 10], [20, 30, 55, 30, 55]], cunning: [[35, 40, 20, 55, 15], [15, 20, 60, 40, 50]], yandere: [[70, 90, 5, 55, 5], [35, 45, 55, 40, 35]],
    clingy: [[60, 85, 15, 45, 5], [30, 40, 55, 35, 45]], quirky: [[70, 60, 10, 80, 15], [35, 35, 45, 65, 55]], silent: [[40, 20, 10, 30, 20], [25, 15, 40, 30, 55]],
    gentle: [[40, 40, 40, 35, 30], [15, 20, 70, 35, 75]], rational: [[30, 20, 40, 45, 40], [10, 10, 70, 35, 80]], mature: [[35, 30, 35, 35, 35], [12, 12, 70, 30, 75]]
  };
  var VNAME = ['困惑', '情緒波動', '自我反思', '好奇', '關係接受度'];

  function values(ch, now) {
    var b = ch.data.blocked, hrs = Math.max(0, (now - b.at) / 36e5), days = hrs / 24, m = mix(ch), adj = WHY[reasonOf(ch)].adj, r = rng(ch.id + ':v:' + Math.floor(days));
    var v = [0, 0, 0, 0, 0];
    m.forEach(function (t) { var s = VAL[t.k][0], e = VAL[t.k][1], k = 1 - Math.exp(-days / 6); for (var i = 0; i < 5; i++) v[i] += t.w * (s[i] + (e[i] - s[i]) * k); });
    for (var i = 0; i < 5; i++) v[i] = clamp(Math.round(v[i] + adj[i] * 1 + (i === 1 ? (r() - 0.5) * 12 : 0)), 0, 100);
    return v;
  }

  function pick(arr, r) { return arr[Math.floor(r() * arr.length) % arr.length]; }
  function pickType(m, r) { var x = r(), s = 0; for (var i = 0; i < m.length; i++) { s += m[i].w; if (x <= s) return m[i].k; } return m[0].k; }

  /* 把某個個性的樣本填上拉黑原因的句子 */
  function say(tpl, ch, r) { return tpl.replace('{r}', pick(WHY[reasonOf(ch)].r, r)); }

  /* 產生到現在為止的檔案內容（最新在前），每天上限：草稿 1、日記 1、動態 0–2、事件每 3–7 天 1 件。silent 模式只有日記 */
  function feed(ch, now) {
    var b = ch && ch.data && ch.data.blocked, mode = storyOf(ch); if (!b || mode === 'off') return [];
    var m = mix(ch), days = Math.min(60, Math.floor((now - b.at) / 864e5)), out = [], nextEv = 3, pTop = 0;
    m.forEach(function (t) { pTop += t.w * TYPES[t.k].p; });                  // 混合後的觸發機率
    for (var d = 0; d <= days; d++) {
      var r = rng(ch.id + ':' + b.at + ':' + d), base = b.at + d * 864e5, at = function (h) { return base + Math.floor(h * 36e5); };
      var tp = pickType(m, r), pool = P[tp], hrs = d * 24;
      var hDi = 20 + r() * 3.5, hDr = 1 + r() * 4, ev = (d >= nextEv);
      if (r() * 100 < Math.min(100, pTop + 20) && at(hDi) <= now) out.push({ id: 'd' + d + 'a', kind: 'diary', t: at(hDi), type: tp, text: say(pick(pool.diary, r), ch, r), stage: stageIx(hDi + hrs) });
      if (mode === 'immersive') {
        if (r() * 100 < pTop && at(hDr) <= now) { var tq = pickType(m, r); out.push({ id: 'd' + d + 'b', kind: 'draft', t: at(hDr), type: tq, text: pick(P[tq].draft, r), stage: stageIx(hDr + hrs) }); }
        var np = r() < 0.35 + pTop / 250 ? (r() < 0.3 + pTop / 400 ? 2 : 1) : 0;
        for (var j = 0; j < np; j++) { var h = 9 + r() * 12, tr = pickType(m, r); if (at(h) <= now) out.push({ id: 'd' + d + 'c' + j, kind: 'post', t: at(h), type: tr, text: pick(P[tr].post, r), stage: stageIx(h + hrs) }); }
        if (ev) { nextEv = d + 3 + Math.floor(r() * 5); var te = pickType(m, r), he = 10 + r() * 10; if (at(he) <= now) out.push({ id: 'd' + d + 'e', kind: 'event', t: at(he), type: te, text: (te === 'yandere' ? pick(Y_EVENTS, r) : pick(P[te].event, r)), stage: stageIx(he + hrs) }); }
      }
    }
    out.sort(function (a, b2) { return b2.t - a.t; });
    return out.slice(0, 40);
  }

  /* 病嬌人格：十八種分支（主人格 1 種＋副人格最多 2 種），依角色原本的個性與人設長出來，不是每個角色共用一套。
   * m＝這個分支對 12 個深度數值的偏移（順序同 Y_DEEP） */
  var Y_DEEP = ['執念程度', '嫉妒程度', '理智程度', '人格偽裝', '情緒敏感度', '自我控制力', '孤獨感', '信任程度', '秘密保留度', '記憶異常度', '自我覺醒度', '劇情危機程度'];
  var Y_DEEP0 = [38, 32, 70, 48, 55, 62, 42, 55, 48, 8, 8, 12];      // 起點
  var Y_DEEPG = [56, 40, -24, 12, 22, -26, 26, -16, 30, 42, 46, 56];  // 隨劇情階段（0→100）的變化
  var Y_BRANCH = {
    hidden:   { n: '隱藏型', core: '偽裝、克制、秘密', story: '日常與真實人格的反差', m: { 3: 38, 8: 30, 2: 10 } },
    cunning:  { n: '腹黑型', core: '冷靜、城府、謎語', story: '多層伏筆與真相反轉', m: { 3: 28, 2: 18, 8: 24, 5: 18 } },
    frenzy:   { n: '狂氣型', core: '情緒失序、極端思維', story: '異常的笑容與人格衝突', m: { 2: -28, 5: -28, 4: 28, 11: 14 } },
    depend:   { n: '依存型', core: '孤獨、不安全感', story: '內心矛盾與自我認同', m: { 6: 34, 7: 10, 4: 18 } },
    tsun:     { n: '傲嬌型', core: '嘴硬、敏感、自尊', story: '說出口的話和心裡想的不一樣', m: { 3: 20, 4: 24 } },
    mute:     { n: '三無型', core: '寡言、冷淡、執著', story: '平靜表面下的異常情緒', m: { 4: -24, 3: 16, 5: 20 } },
    radio:    { n: '電波型', core: '跳躍思維、幻想', story: '超現實的日記與世界謎題', m: { 9: 30, 10: 20, 2: -10 } },
    perfect:  { n: '完美主義型', core: '秩序、固執、理想化', story: '完美世界逐漸崩塌', m: { 5: 28, 2: 14, 11: 10 } },
    twoface:  { n: '雙面型', core: '表裡人格反差', story: '不同人格視角的劇情', m: { 3: 34, 9: 14 } },
    elegant:  { n: '優雅型', core: '禮貌、從容、神秘', story: '哥德式心理懸疑', m: { 2: 18, 5: 24, 3: 20 } },
    gloomy:   { n: '悲觀型', core: '消極預期、懷疑', story: '記憶與真相的矛盾', m: { 7: -24, 6: 20 } },
    fixed:    { n: '偏執型', core: '固定信念、執念', story: '對某個事件的反覆探索', m: { 0: 18, 2: -10 } },
    collect:  { n: '收藏型', core: '懷舊、物品依戀', story: '回憶收藏室與物件謎題', m: { 9: 18, 8: 20 } },
    dream:    { n: '夢境型', core: '幻想、現實混淆', story: '夢境世界與虛假記憶', m: { 9: 34, 10: 10 } },
    savior:   { n: '救世主型', core: '過度的責任感', story: '自認能解決一切的矛盾', m: { 5: 10, 7: 14, 4: 10 } },
    rite:     { n: '宗教幻想型', core: '儀式感、象徵主義', story: '虛構信仰與神秘寓言', m: { 9: 20, 10: 14, 2: -10 } },
    nonhuman: { n: '非人型', core: '缺乏人類情緒理解', story: '仿生人、異世界人格', m: { 4: -28, 10: 24, 7: -10 } },
    meta:     { n: 'Meta 覺醒型', core: '自我意識、存在焦慮', story: '第四面牆與世界重置', m: { 10: 44, 9: 24 } }
  };
  /* 原本的個性 → 會長成哪幾種病嬌分支（第一個最常見）；人設文字裡的關鍵字也會把某些分支拉進來 */
  var Y_FROM = {
    tsun: ['tsun', 'hidden', 'fixed'], cunning: ['cunning', 'twoface', 'elegant'], yandere: ['hidden', 'fixed', 'collect', 'twoface', 'frenzy'],
    clingy: ['depend', 'dream', 'collect'], quirky: ['radio', 'meta', 'dream'], silent: ['mute', 'nonhuman', 'dream'],
    gentle: ['hidden', 'savior', 'gloomy'], rational: ['perfect', 'elegant', 'cunning'], mature: ['elegant', 'perfect', 'savior']
  };
  var Y_KW = [[/夢|海|深海|睡/, 'dream'], [/仿生|機器|AI|人工|程式|異世界|非人/, 'nonhuman'], [/遊戲|世界|存檔|循環|輪迴|第四面牆/, 'meta'], [/神|信仰|祈禱|儀式|教會/, 'rite'],
    [/收藏|舊物|古董|照片|懷舊/, 'collect'], [/完美|秩序|潔癖|規律/, 'perfect'], [/舞台|偶像|演員|雙重/, 'twoface'], [/悲觀|憂鬱|厭世/, 'gloomy'], [/優雅|貴族|紳士|禮貌/, 'elegant']];
  /* 七階段（依「執念進度」0–100） */
  var Y_STAGE7 = [
    { n: '完美表象', r: '0–15', d: '維持原本的人格，日常看起來一切正常，只埋下不容易察覺的伏筆。' },
    { n: '微妙異常', r: '16–30', d: '出現特殊的停頓、意味不明的表情、彼此矛盾的日記。' },
    { n: '執念萌芽', r: '31–45', d: '開始露出對某段記憶、某個人或某件事的異常執著。' },
    { n: '人格裂隙', r: '46–60', d: '表人格與裡人格起衝突，出現隱藏的視角。' },
    { n: '秩序失衡', r: '61–75', d: '記憶、日期、場景開始互相矛盾。' },
    { n: '深層人格', r: '76–90', d: '藏了很久的秘密浮上來，進入專屬的心理驚悚主線。' },
    { n: '深淵覺醒', r: '91–100', d: '人格真相、世界觀反轉，或是第四面牆。' }
  ];
  var Y_ROMAN = ['Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ', 'Ⅵ', 'Ⅶ'];
  var Y_TITLES = ['那張消失的照片', '記憶的錯誤', '另一個自己', '停住的時鐘', '沒有人喝的茶', '第十三封信', '被劃掉的名字', '午夜檔案', '鏡子裡的表情', '不存在的日期', '音樂盒的最後一圈', '第二種聲音', '被塗黑的信', '十七則草稿'];
  function yBranches(ch, m) {
    var d = (ch && ch.data) || {}, txt = [d.persona, d.personaLine, (d.tags && d.tags.core || []).join(' ')].join(' '), r = rng(ch.id + ':yb'), out = [];
    var add = function (k) { if (k && out.indexOf(k) < 0 && Y_BRANCH[k]) out.push(k); };
    m.forEach(function (t, i) { var arr = Y_FROM[t.k] || []; add(arr[i === 0 ? Math.floor(r() * Math.min(2, arr.length)) : 0]); });
    Y_KW.forEach(function (kw) { if (out.length < 3 && kw[0].test(txt)) add(kw[1]); });
    if (out.length < 2) add(Y_FROM.yandere[Math.floor(r() * Y_FROM.yandere.length)]);
    return out.slice(0, 3);
  }

  /* 病嬌：如果混合裡有病嬌，回傳子型、六階段、九個屬性（會乘上 OBSESSION 強度），
   * 以及病嬌人格分支（主＋副）、七階段、十二個深度數值。沒有就回傳 null。
   * 數值只由這段虛構劇情推動（拉黑後的時間、你讀過幾篇），不會因為你沒上線、沒回覆或跟現實裡的人相處而增加。 */
  function yandere(ch, now, readPct) {
    var m = mix(ch).filter(function (t) { return t.k === 'yandere' && t.w >= 0.25; })[0]; if (!m) return null;
    var b = ch.data.blocked, days = (now - b.at) / 864e5, ix = days < 0.25 ? 0 : days < 1 ? 1 : days < 3 ? 2 : days < 7 ? 3 : days < 21 ? 4 : 5, fx = fxOf(ch) / 100, sub = Y_SUBS[hash(ch.id + ':ys') % Y_SUBS.length];
    var attrs = Y_ATTR.map(function (n, i) { return { name: n, v: Math.round(clamp(Y_VAL[ix][i] * (0.35 + 0.65 * fx * 1.25), 0, 100)) }; });
    var br = yBranches(ch, mix(ch)), pg = clamp(Math.round((6 + 60 * (1 - Math.exp(-days / 5)) + 18 * (readPct || 0)) * (0.3 + 0.7 * fx) + (days > 21 ? -10 : 0)), 0, 100);
    var deep = Y_DEEP.map(function (n, i) {
      var v = Y_DEEP0[i] + Y_DEEPG[i] * pg / 100;
      br.forEach(function (k, j) { v += (Y_BRANCH[k].m[i] || 0) * (j ? 0.5 : 1); });
      return { name: n, v: Math.round(clamp(v, 0, 100)) };
    });
    var s7 = pg <= 15 ? 0 : pg <= 30 ? 1 : pg <= 45 ? 2 : pg <= 60 ? 3 : pg <= 75 ? 4 : pg <= 90 ? 5 : 6;
    return { w: m.w, stageIx: ix, stage: Y_STAGES[ix], sub: sub[0], subDesc: sub[1], attrs: attrs, obsession: Math.round(fx * 100), allStages: Y_STAGES,
      branch: br.map(function (k) { return { k: k, n: Y_BRANCH[k].n, core: Y_BRANCH[k].core, story: Y_BRANCH[k].story }; }),
      progress: pg, s7: s7, s7Name: Y_STAGE7[s7].n, s7Roman: Y_ROMAN[s7], stages7: Y_STAGE7, deep: deep,
      stability: Math.round((deep[2].v + deep[5].v) / 2) };
  }

  /* BlockReactionProfile：這位角色對這次拉黑的反應設定。contactPermission 永遠是 false（TA 不能聯絡你），也不會自動解除拉黑 */
  function profile(ch, now, readPct) {
    var b = ch && ch.data && ch.data.blocked; if (!b) return null; now = now || Date.now();
    var m = mix(ch), pTop = 0; m.forEach(function (t) { pTop += t.w * TYPES[t.k].p; });
    var hrs = Math.max(0, (now - b.at) / 36e5), ix = stageIx(hrs);
    return {
      characterId: ch.id, personalityType: m[0].k, personalityMix: m, blockReason: reasonOf(ch), blockedAt: b.at,
      storyMode: storyOf(ch), triggerProbability: Math.round(pTop), contactPermission: false, autoUnblock: false,
      stage: ix, stageName: STAGES[ix].name, tone: P[m[0].k].tone[ix], values: values(ch, now), yandere: yandere(ch, now, readPct),
      caps: { draftPerDay: 1, diaryPerDay: 1, postsPerDay: [0, 2], eventEveryDays: [3, 7], aiCalls: 0 }
    };
  }

  /* 特效文字：esc 後把 ~~劃掉~~、{{疊字}} 換成標籤，並依 level（0–100）加上少量亂碼。level 0 = 純文字 */
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fxText(text, level, seed) {
    var plain = String(text).replace(/~~(.+?)~~/g, '$1').replace(/\{\{(.+?)\}\}/g, '$1');
    if (!(level > 0)) return esc(plain);
    var r = rng(seed || text), rate = level / 100 * 0.05, out = '', s = String(text), i = 0;
    var rich = esc(s).replace(/~~(.+?)~~/g, '<s class="wb-s">$1</s>').replace(/\{\{(.+?)\}\}/g, '<span class="wb-ov" data-t="$1">$1</span>');
    var inTag = false; for (i = 0; i < rich.length; i++) { var c = rich.charAt(i); if (c === '<') inTag = true; if (!inTag && /[一-鿿]/.test(c) && r() < rate) c = '░▒▓'.charAt(Math.floor(r() * 3)); out += c; if (c === '>') inTag = false; }
    return out;
  }

  window.WBlock = {
    Y_DEEP: Y_DEEP, Y_BRANCH: Y_BRANCH, Y_STAGE7: Y_STAGE7, Y_ROMAN: Y_ROMAN, Y_TITLES: Y_TITLES,
    TYPES: TYPES, ORDER: ORDER, REASONS: REASONS, STAGES: STAGES, VNAME: VNAME, Y_ATTR: Y_ATTR, Y_STAGES: Y_STAGES, Y_SUBS: Y_SUBS, Y_EVENTS: Y_EVENTS, Y_FX_DESC: Y_FX_DESC,
    mix: mix, values: values, feed: feed, yandere: yandere, profile: profile, fxText: fxText, storyOf: storyOf, fxOf: fxOf, reasonOf: reasonOf, stageIx: stageIx, hash: hash, rng: rng,
    _P: P
  };
})();
