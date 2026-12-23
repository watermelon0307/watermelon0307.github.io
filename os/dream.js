/* 夢境（os/Dream.html）：和角色一起進入 IF 線／AU（平行世界）的可互動劇情。
 * 跟「小劇場」的分別：小劇場是 AI 一次寫好一篇番外給你讀；夢境是你和 TA 一句一句演出來的平行世界聊天。
 * 兩邊互相連結：夢境可以「轉成番外」帶去小劇場（sessionStorage「warmth.theater.dream」）；小劇場有入口到這裡。
 *
 * - 角色：GET /api/characters（一位）；分級：GET /api/theater/gate（後端既有的 ywToneOk／ywMinorOn）＋ os/rating.js ＋ 外殼的 ywTone
 *   戀愛／親密 AU（契約戀人、久別重逢、「心動」基調）只在「你確認滿 18」而且「角色本來就能談戀愛、也是成年人」時出現；未成年一律不寫
 * - 世界：內建 AU 模板（校園、現代、古風、末日、賽博、西幻、職場、如果當初沒相遇、立場互換、童話、偵探、星際）＋自己寫＋讓 AI 想三個
 *   模板的文字是 App 附的「範例」（夢的開頭照實標：範例／作者設定＝你寫或改過的／AI 生成），不是 TA 說的話
 * - 世界線：每個夢就是那位角色的一條世界線。「我的夢」上方一排角色，點一位看「TA 的世界線」（D.lines：依最近的活動排、分支接在原本那條下面、
 *   標「上次在這裡」）；夢裡可以「換一條世界線」（只記 seen，不改任何一句），每條線各自存自己的對話。
 *   從聊天資料卡、小劇場進來（sessionStorage「warmth.dream.char」）：TA 已經有世界線就打開 TA 的清單，沒有就直接選世界；
 *   從生命檔案點一條（sessionStorage「warmth.dream.open」＝{ id, cid }）直接打開那一條
 * - 每一句回覆：POST /api/ai/design，帶 characterId＝這場夢的角色：用 TA 在聊天用的同一個模型（角色設定裡綁定的模型；沒綁定就是預設的 AI）。
 *   帶 len＝聊天長度：用餘溫官方時跟一般一對一聊天一樣算（每日聊天額度／虹幣），價格從外殼的 YWLen 讀，不在這裡寫死；沒接 AI 就是示範模式（內建的幾句）
 *   角色綁定了模型時，先 GET /api/ai/design?characterId= 問這位角色實際會用哪個（官方／自己的／示範），價格和示範模式照那個顯示；
 *   綁定的模型沒用上（服務刪了、方案只能用官方、沒填金鑰…）就照實寫在畫面上，不默默換掉
 * - 存檔：os/dream-store.js（這個身分的資料庫 dl_lines、dl_msgs；還沒搬進去時是 localStorage「warmth.dream.v1」，見 HANDOVER 7ax），跟主線聊天記錄分開；可以存很多個夢、分支、繼續、醒來
 *   超過建議的 40 個夢／400 句不刪任何東西：跳出「匯出 JSON」「封存舊的夢」（封存在 warmth.dream.archive.v1，可以拿回來）；
 *   空間滿了（QuotaExceededError）照實說、給匯出（匯出的是「剛剛沒存成功的那份」，沒存進去的內容也在檔案裡）
 * - 系統提示：【分級】一定第一段、整段送出；其他設定照優先順序放進 SYS_MAX 字，放不下的截掉並在畫面寫「部分設定因長度未送出」
 * - 「■ 停」：AbortController 真的中止送出去的請求；「換一個回覆」等新的回來才換掉舊的（舊的留在版本裡）
 * - 每條世界線自己記得的事（2026-12-17）：經歷（saga）、你們在這條線的關係（rel）、這條線的 TA 用哪個人格（persona）都只存在這條線上，
 *   不寫進主線的記憶和關係、別條線也看不到。經歷可以自己寫，或按「讓 AI 整理」（先說費用；示範模式不整理）；換掉的舊版本留著可以換回來。
 *   人格：讀 TA 的「性格版本」（角色資料 data.versions，人設文字用哪一版）和「人格調配」（外殼的 YWPersona 槽），只讀不改；
 *   有校園鎖的角色換版本會改變分級，所以夢裡只用聊天現在的版本。系統提示照 fit 的優先順序放，【分級】永遠第一段、整段送出
 * - 世界書（2026-12-17）：世界書的詞條可以在「進階設定」綁到某一條夢（dream＝夢的 id）或某一種世界（dreamKind＝world.tpl）。
 *   每次回覆前 POST /api/world-studio/dream（只讀）問這條線這一輪該帶哪些，放進系統提示的「世界書」一段（WB_MAX 字內，預算不夠時最先讓出空間）；
 *   沒綁的詞條在夢裡不帶，綁了的也不會出現在主線聊天、群聊或別條線（引擎 os/world-engine.js 擋）。持續／冷卻的輪次只記在這次打開的記憶體裡。
 * - 醒來：寫一段「醒來後的小記」；勾「讓 TA 隱約記得」的話，主線聊天的系統提示會多一段（外殼 Vi.actionNote → YWDream.note）
 * - 從別處帶角色進來：sessionStorage「warmth.dream.char」＝角色 id */
(function () {
  'use strict';
  var W = window.WOS, D = window.YWDream, R = window.WarmthRating;
  var TOP = (function () { try { return window.top; } catch (e) { return null; } })();
  var root = document.getElementById('drroot');
  var view = document.getElementById('drview');
  var barEl = document.getElementById('drbar');
  var bgEl = document.getElementById('drbg');
  var busyEl = document.getElementById('drbusy');
  var sheetWrap = document.getElementById('drsheet');
  var toastEl = document.getElementById('drtoast');
  if (!root || !W || !D) return;

  // ---------- 世界模板 ----------
  // wall＝os/dream-wall 的桌布（abyss 月光海、vapor 夢幻柱廊、gothic 紅玫瑰、gothic-live 燭光長廳、christmas 聖誕樹、valentine 封蠟信、valentine-live 甜點桌）；hue＝蓋在桌布上的顏色；rom＝只在戀愛向可以用時出現
  var TPL = [
    { id: 'campus', n: '校園', g: '校', wall: 'valentine-live', hue: '200,170,255', d: '同一所大學的日常',
      desc: '一所大學的校園：社團、期中考、宿舍、學生餐廳和半夜的夜衝。夢裡所有人都是成年的大學生。',
      me: ['同系的同學', '社團的學長姐', '隔壁宿舍的人'], ta: '同一所大學的學生（照 TA 的個性決定是哪個系、參加什麼社團）',
      open: '開學第一週，你們在社團博覽會的攤位前撞在一起，手裡的傳單撒了一地。', style: 'daily' },
    { id: 'modern', n: '現代', g: '今', wall: 'christmas-live', hue: '235,196,150', d: '同一座城市的普通日子',
      desc: '跟現實差不多的現代城市：捷運、便利商店、租來的小套房、下班後的小酒館和深夜的外送。沒有魔法，也沒有末日，只有一座很大的城市和剛好住在裡面的你們。',
      me: ['住在同一棟公寓的鄰居', '常去同一間咖啡店的客人', '剛搬來這座城市的人'], ta: '在這座城市生活的人（照 TA 的個性決定做什麼工作、住在哪一區）',
      open: '晚上十一點的末班捷運，車廂裡只剩你們兩個。列車在隧道中間停了下來，廣播說要稍候幾分鐘。', style: 'daily' },
    { id: 'ancient', n: '古風', g: '古', wall: 'abyss', hue: '214,180,120', d: '京城、江湖與書院',
      desc: '架空的古代王朝：熱鬧的京城、江湖門派、宮廷和書院，說話帶一點古風。',
      me: ['初入京城的旅人', '書院的同窗', '行走江湖的俠客'], ta: '這個王朝裡的人（照 TA 的個性決定是俠客、書生、將軍或宮中的人）',
      open: '上元燈節的夜裡，京城長街人擠人，你的花燈被撞落，有人伸手替你接住了。', style: 'warm' },
    { id: 'apoc', n: '末日', g: '末', wall: 'abyss', hue: '150,170,190', d: '文明崩塌後的倖存者',
      desc: '文明崩塌之後：斷電的城市、稀少的物資、零星的倖存者據點。危險，所以信任更珍貴。',
      me: ['獨自旅行的倖存者', '據點的醫護', '會修東西的拾荒者'], ta: '末日裡活下來的倖存者（照 TA 的個性決定擅長什麼、怎麼活下來）',
      open: '暴雨的夜裡，你躲進一間廢棄的便利商店，黑暗裡有人舉起手電筒照向你。', style: 'adventure' },
    { id: 'cyber', n: '賽博', g: '賽', wall: 'vapor', hue: '120,200,255', d: '霓虹與雨的近未來',
      desc: '霓虹燈和雨的近未來都市：義體、駭客、巨型企業和地下診所。',
      me: ['剛入行的駭客', '地下診所的醫生', '企業的小職員'], ta: '這座城市裡的人（照 TA 的個性決定是傭兵、駭客、警探或企業菁英）',
      open: '凌晨兩點，你的終端機收到一則加密訊息：「別回家。去第七街的拉麵攤等我。」', style: 'adventure' },
    { id: 'fantasy', n: '西幻', g: '幻', wall: 'gothic-live', hue: '230,190,140', d: '劍、魔法與冒險公會',
      desc: '劍與魔法的大陸：王國、冒險者公會、古老的龍和遺跡。',
      me: ['新加入公會的冒險者', '王立學院的見習魔法師', '四處旅行的吟遊詩人'], ta: '這片大陸上的人（照 TA 的個性決定是騎士、法師、盜賊還是精靈）',
      open: '公會的布告欄前只剩最後一張委託單，你和 TA 的手同時按在上面。', style: 'adventure' },
    { id: 'office', n: '職場', g: '職', wall: 'abyss', hue: '170,190,220', d: '加班、會議和茶水間',
      desc: '一間忙碌的公司：會議、加班、茶水間的八卦和年底的尾牙。',
      me: ['剛報到的新人', '隔壁部門的同事', '剛調來的主管'], ta: '同一間公司的人（照 TA 的個性決定職位）',
      open: '週五晚上九點，辦公室只剩你們兩個，印表機又卡紙了。', style: 'daily' },
    { id: 'nomeet', n: '如果當初沒相遇', g: '遇', wall: 'valentine', hue: '140,160,230', d: '多年後以陌生人重逢',
      desc: '跟主線一樣的世界，只是你們當初沒有認識。多年以後，你們以陌生人的身分再次遇見。',
      me: ['一個陌生人（就是你自己）'], ta: '沒有遇見你的那個 TA：照 TA 的背景，想像少了你之後 TA 過著怎樣的生活',
      open: '多年後的某個雨天，你們在同一個公車亭躲雨。TA 看了你一眼，好像想起什麼，又說不上來。', style: 'bitter' },
    { id: 'swap', n: '角色立場互換', g: '換', wall: 'vapor', hue: '255,190,220', d: '你過 TA 的生活',
      desc: '你們的立場對調：TA 原本的身分、處境和煩惱換到你身上，你的換到 TA 身上。',
      me: ['過著 TA 原本生活的你'], ta: '站在你原本位置上的 TA（個性不變，只是處境換成你的）',
      open: '一覺醒來，你發現自己過著 TA 的生活，而 TA 正用你平常的語氣傳訊息給你。', style: 'funny' },
    { id: 'fairy', n: '童話', g: '童', wall: 'christmas', hue: '255,210,150', d: '魔法森林與城堡',
      desc: '童話故事的世界：會說話的動物、魔法森林、城堡，還有不太可靠的魔法。',
      me: ['迷路的旅人', '森林裡的見習魔女', '被下了詛咒的王子／公主'], ta: '童話裡的角色（照 TA 的個性決定是騎士、狐狸、巫師還是會說話的貓）',
      open: '午夜鐘聲敲完第十二下，你的南瓜馬車沒有變回南瓜，反而停在一座陌生的森林前。', style: 'warm' },
    { id: 'detective', n: '偵探', g: '探', wall: 'gothic-live', hue: '190,170,150', d: '霧都裡的懸案',
      desc: '霧氣瀰漫的城市，一樁接一樁的懸案：線索、證詞、推理和反轉。不寫血腥細節。',
      me: ['偵探事務所的助手', '報社的記者', '嫌疑人之一'], ta: '這個案子裡的人（照 TA 的個性決定是偵探、警探、委託人或嫌疑人）',
      open: '暴風雪封住了山上的旅館。早上，有一位客人沒有下樓吃早餐。', style: 'mystery' },
    { id: 'star', n: '星際', g: '星', wall: 'abyss', hue: '130,150,255', d: '漂在宇宙的貨船上',
      desc: '星際航行的時代：太空站、殖民星球、長途貨船和來源不明的訊號。',
      me: ['貨船的新船員', '太空站的維修員', '殖民星的醫生'], ta: '這艘船或這座太空站上的人（照 TA 的個性決定是船長、駕駛、工程師還是偷渡客）',
      open: '貨船在小行星帶拋錨，氧氣還夠七十二小時，通訊器傳來一段不明訊號。', style: 'adventure' },
    { id: 'contract', n: '契約戀人', g: '約', wall: 'gothic', hue: '255,150,170', d: '假裝交往，直到有人犯規', rom: true,
      desc: '為了某個理由，你們簽下一紙假裝交往的契約：期限三個月，規則寫得清清楚楚——直到有人先犯規。兩個人都是成年人。',
      me: ['簽下契約的另一方'], ta: '提出這份契約的人（照 TA 的個性決定為什麼需要一個假戀人）',
      open: '咖啡廳裡，TA 把一張列印好的契約推到你面前：「三個月。簽了，我們就是情侶——只在別人面前。」', style: 'sweet' },
    { id: 'reunion', n: '久別重逢', g: '逢', wall: 'valentine', hue: '240,170,200', d: '當年沒說出口的喜歡', rom: true,
      desc: '學生時代彼此喜歡卻都沒說，畢業後各奔東西。多年後在朋友的婚禮上重逢，兩個人都已經是成年人。',
      me: ['多年不見的老同學'], ta: '你當年喜歡、也喜歡過你的那個人',
      open: '婚宴的座位卡把你們排在同一桌。TA 先開口：「好久不見。」', style: 'sweet' }
  ];
  var STYLES = [
    { id: 'warm', n: '溫馨', l: '溫柔、療癒，有很多小小的善意。' },
    { id: 'daily', n: '日常', l: '輕鬆、有生活感，從小事寫出相處。' },
    { id: 'adventure', n: '冒險', l: '節奏明快，有危機、選擇和並肩合作。' },
    { id: 'mystery', n: '懸疑', l: '留線索、製造懸念，一步一步揭開真相，不寫血腥細節。' },
    { id: 'bitter', n: '虐心', l: '帶一點遺憾和錯過，情緒克制，但不要絕望到底。' },
    { id: 'funny', n: '搞笑', l: '輕快、愛吐槽，製造好笑的誤會和反差。' },
    { id: 'sweet', n: '心動', l: '曖昧、心動、慢慢靠近的戀愛感。', rom: true }
  ];
  // 回覆長度 → 聊天長度（價格與字數上限照那個長度，從 yw-len.js 讀）
  var LENS = [
    { id: 'daily', n: '短', d: '像聊天，一兩段', range: '60～200', tok: 700 },
    { id: 'detailed', n: '中', d: '有場景和動作', range: '250～450', tok: 1300 },
    { id: 'immersive', n: '長', d: '像小說的段落', range: '500～800', tok: 2200 }
  ];
  var WALLS = ['abyss', 'vapor', 'gothic', 'gothic-live', 'christmas', 'christmas-live', 'valentine', 'valentine-live'];

  var S = {
    chars: [], ai: { mode: 'demo', name: '' }, coins: null, gate: {}, gateUser: null,
    route: {},        // 角色 id → 後端回的 route（這位角色實際用哪個模型、綁定的有沒有用上）；AI 設定可能改過時清空
    told: {},         // 這次打開已經提醒過的（角色＋那句提醒）：同一件事只跳一次，情況變了（例如角色後來刪掉）再跳
    asked: {},        // 這次打開已經問過後端（GET /api/ai/design）的角色：每位只問一次，問不到就照預設的 AI
    view: 'list', back: [], cur: null, showAll: false,
    fc: '',           // 「TA 的世界線」正在看哪一位角色（角色 id）
    f: blankForm(),
    regen: null,      // 正在「換一個回覆」的那句的 id（舊的照樣顯示，等新的回來）
    over: null,       // 剛剛存檔超過建議上限：等手上的事做完再跳出提示
    snooze: {},       // 這次打開時按過「之後再說」的提示（dreams／lines）
    wbi: {},          // 夢的 id → 世界書綁了這條線幾條：{ bound, titles, err, busy }（打開夢、從世界書回來時重問）
    wbs: {}           // 夢的 id → 世界書這一輪的狀態：{ n（送出時有幾句）, before, next（持續／冷卻）, list（上一句帶的詞條）, err }
  };
  var SYS_MAX = 7900, MAXV = 10;   // 系統提示的字數上限（後端收 8000）；同一句最多留幾個版本
  function blankForm() { return { step: 1, cid: '', tpl: '', name: '', desc: '', me: '', ta: '', open: '', style: 'warm', len: 'daily', ideas: [], lock: false, pver: 'chat', pmix: 'chat' }; }

  // ---------- 小工具 ----------
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function svg(d) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; }
  var IC = {
    moon: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
    plus: 'M12 5v14M5 12h14',
    send: 'M4.5 12L20 4.5 15.5 20l-3.2-6.3z',
    more: 'M5.5 12h.01M12 12h.01M18.5 12h.01',
    coin: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM9.5 9.5h4a1.8 1.8 0 0 1 0 3.6h-3a1.8 1.8 0 0 0 0 3.6h4M12 7.8v1.7M12 16.7v1.5',
    shield: 'M12 3.5l7 3v5.2c0 4.3-3 7.6-7 8.8-4-1.2-7-4.5-7-8.8V6.5z',
    sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4',
    book: 'M3.5 4.5h17M3.5 19.5h17M5 4.5c0 5.4 1.6 9.2 4.6 11.2M19 4.5c0 5.4-1.6 9.2-4.6 11.2',
    branch: 'M6 4v10.5M6 14.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM17 4.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM17 9.5c0 3.5-3 4.6-11 5',
    redo: 'M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4h-4',
    copy: 'M8.5 8.5h11v11h-11zM15.5 8.5v-4h-11v11h4',
    trash: 'M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13',
    spark: 'M12 3l1.6 5.4L19 10l-5.4 1.6L12 17l-1.6-5.4L5 10l5.4-1.6z',
    pen: 'M4 20l4.2-1 10.3-10.3a2 2 0 0 0-3-3L5.2 16 4 20zM13.8 6.8l3 3',
    info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 7.6h.01',
    box: 'M4 7.5h16v12H4zM3 4.5h18v3H3zM10 11.5h4',
    down: 'M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14',
    up: 'M12 15V4M7.5 8.5L12 4l4.5 4.5M5 19.5h14',
    mark: 'M6.8 3.5h10.4a1 1 0 0 1 1 1v15.6l-6.2-3.9-6.2 3.9V4.5a1 1 0 0 1 1-1zM9.2 8.2h5.6M9.2 11.2h3.6',
    mask: 'M12 3.5c-4.7 0-8.5 2.2-8.5 6.5s3.8 10.5 8.5 10.5 8.5-6.2 8.5-10.5S16.7 3.5 12 3.5zM8.6 10.5h.01M15.4 10.5h.01M9.4 14.8c1.6 1.1 3.6 1.1 5.2 0'
  };
  var tT = 0;
  function toast(m, ms) { toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { toastEl.classList.remove('on'); }, ms || 2600); }
  var initialOwner = W.draftOwner && W.draftOwner(), retired = false;
  function ownerOK() {
    return !retired && (!W.isCurrentProfile || W.isCurrentProfile()) && (!W.draftOwner || W.draftOwner() === initialOwner);
  }
  function api(p, o) {
    return ownerOK() ? W.api(p, o) : Promise.reject(new Error('身分已切換，請重新開啟夢境'));
  }
  // Compare all creative inputs, including same-length edits, but not
  // navigation timestamps. A read error never authorizes a late response.
  function lineState(d) {
    return JSON.stringify([d.cid,d.at,d.roleStamp,d.world,d.len,d.msgs,d.saga,d.rel,d.persona,d.woke,d.from,d.wakes]);
  }
  function assertLine(original) {
    var saved = ownerOK() && dreamOf(original.id);
    if (!saved || !D.linked(saved) || D.health() || lineState(saved) !== lineState(original)) {
      delete S.wbi[original.id]; delete S.wbs[original.id];
      throw new Error('這條世界線已變動，請確認最新內容再試一次');
    }
  }
  function num(n) { return Number(n || 0).toLocaleString('en-US'); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fmt(t) { var d = new Date(t), now = new Date(); return (d.getFullYear() === now.getFullYear() ? '' : d.getFullYear() + '.') + (d.getMonth() + 1) + '/' + d.getDate() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function tplOf(id) { return TPL.filter(function (t) { return t.id === id; })[0] || null; }
  function styleOf(id) { return STYLES.filter(function (s) { return s.id === id; })[0] || STYLES[0]; }
  function lenOf(id) { return LENS.filter(function (l) { return l.id === id; })[0] || LENS[0]; }
  function charOf(id) { return S.chars.filter(function (c) { return c.id === id; })[0] || null; }
  function words(t) { return String(t || '').replace(/\s+/g, '').length; }
  function db() { return D.load(); }
  function dreamOf(id) { return db().dreams.filter(function (d) { return d.id === id; })[0] || null; }
  // 存檔的結果：沒存成功就照實說並給匯出；超過建議上限就記下來，等手上的事做完再問
  function saved(r) {
    if (!r || !r.ok) { quotaSheet(r || {}); return false; }
    if (r.over && !S.snooze[r.over]) S.over = r;
    return true;
  }
  // 改一個夢：讀最新的、改、存回去（別的分頁或外殼可能剛動過 mem）
  function edit(id, fn) {
    if (!ownerOK()) return null;
    var all = db(), d = all.dreams.filter(function (x) { return x.id === id; })[0];
    if (!d) { var hl = D.health(); if (hl) quotaSheet({ error: hl === 'newer' ? 'newer' : 'read' }); return null; }   // 讀不到存檔：照實說，不要默默沒存
    if (!D.linked(d) || fn(d,all)===false) {
      toast('原角色或記憶授權已變動，這次沒有儲存。',3600);
      return null;
    }
    d.upd = Date.now();
    if (!saved(D.save(all))) return null;
    return d;
  }
  function wallUrl(w) { return 'dream-wall/' + (WALLS.indexOf(w) >= 0 ? w : 'abyss') + '.webp'; }

  // ---------- 外殼：AI 設定、價格、虹幣 ----------
  function YL() { try { return TOP && TOP.YWLen && TOP.YWLen.by ? TOP.YWLen : null; } catch (e) { return null; } }
  function OF() { try { return TOP && TOP.YWOfficial ? TOP.YWOfficial : null; } catch (e) { return null; } }
  function tone() { try { return TOP && TOP.ywTone && TOP.ywTone.real ? TOP.ywTone : null; } catch (e) { return null; } }
  function price(l) { var Y = YL(); if (!Y) return null; var x = Y.by(l.id); return x && x.id === l.id ? x : null; }
  function defLen() { var Y = YL(), id = ''; try { id = Y ? Y.get() : ''; } catch (e) { id = ''; } return LENS.some(function (l) { return l.id === id; }) ? id : id === 'story' || id === 'novel' ? 'immersive' : 'daily'; }
  function loadAI() {
    return api('/api/providers').then(function (p) {
      var list = (p && p.providers) || [], cur = list.filter(function (x) { return x && x.id === (p && p.defaultId); })[0] || null;
      var mock = !p || !cur || (p.active && p.active.provider === 'mock'), O = OF();
      var off = !!cur && (cur.preset === 'warmth' || !!(O && O.is && O.is(cur.baseUrl)));
      S.ai = { mode: mock ? 'demo' : off ? 'official' : 'own', name: cur ? String(cur.name || '') : '' };
      S.route = {}; S.asked = {};
      if (S.ai.mode === 'official') wallet(true);
    }, function () { S.ai = { mode: 'demo', name: '' }; S.route = {}; S.asked = {}; });
  }
  function wallet(again) {
    var O = OF();
    if ((again || S.coins == null) && O && O.wallet) O.wallet(1).then(function (w) { if (w && w.coins != null) { S.coins = Number(w.coins); if (S.view === 'new') render(); } }, function () { /* 沒登入：不顯示餘額 */ });
  }
  // ---------- 這位角色用哪個模型 ----------
  // 跟聊天走同一條路：角色綁定了模型（data.model）或是新手教學的角色（data.sandbox），才問後端；沒綁定就是預設的 AI（S.ai）
  function needRoute(c) { var x = c && c.data; return !!(x && (x.sandbox === true || (x.model && typeof x.model === 'object' && (x.model.providerId || x.model.model)))); }
  function keepRoute(cid, r) {
    if (!cid || !r || typeof r !== 'object' || !/^(demo|official|own)$/.test(String(r.mode))) return;
    S.route[cid] = r;
    if (r.mode === 'official') wallet();
  }
  function loadRoute(cid) {
    var c = charOf(cid);
    if (!cid || S.route[cid] || S.asked[cid] || !needRoute(c)) return Promise.resolve();
    S.asked[cid] = 1;
    return api('/api/ai/design?characterId=' + encodeURIComponent(cid)).then(function (r) { keepRoute(cid, r && r.route); }, function () { /* 問不到：照預設的 AI 顯示 */ });
  }
  // 這位角色實際用的：{ mode, name, route }（沒問到就是預設的 AI）
  function aiFor(cid) {
    var r = cid && S.route[cid];
    return r ? { mode: r.mode, name: r.provider ? r.provider + (r.model ? '・' + r.model : '') : '', route: r } : S.ai;
  }
  function prep(cid) { return Promise.all([loadGate(cid), loadRoute(cid)]); }
  // 綁定的模型沒用上、或找不到這位角色：照實說（{ title, text }；沒事回 null）
  function routeWhy(cid, name) {
    var r = cid && S.route[cid]; if (!r) return null;
    var nm = name || '這位角色', used = r.mode === 'demo' ? '示範模式' : (r.provider || '預設的 AI') + (r.model ? '・' + r.model : '');
    if (r.char === 'gone') return { title: '找不到這位角色', text: '角色列表裡已經沒有' + nm + '，原本的夢只供回看。' };
    var f = r.fallback; if (!f) return null;
    var want = f.provider ? f.provider + (f.model ? '・' + f.model : '') : f.model || '綁定的模型';
    var t = {
      gone: nm + '綁定的 AI 服務已經刪掉了，這場夢改用' + used + '。想換一個，到和' + nm + '的聊天設定「TA 用的模型」重新選。',
      locked: '你的方案只能用餘溫官方，' + nm + '綁定的「' + want + '」這次沒用上，改用' + used + '。',
      official: '用餘溫官方時由官方安排模型，' + nm + '綁定的「' + (f.model || want) + '」不會用到。',
      nokey: nm + '綁定的「' + want + '」還沒填金鑰，所以這場夢是示範模式。到「AI 服務」補上金鑰就好。',
      model: nm + '綁定的「' + want + '」沒用上，改用' + used + '。'
    }[f.why] || nm + '綁定的「' + want + '」沒用上，改用' + used + '。';
    return { title: nm + '綁定的模型沒用上', text: t };
  }
  function routeNote(cid, name) {
    var w = routeWhy(cid, name);
    return w ? '<p class="dr-cut dr-route">' + svg(IC.info) + '<span><b>' + esc(w.title) + '</b>' + esc(w.text) + '</span></p>' : '';
  }
  try { W.listenHost('yw-len-paid', function (e) { var c = e && e.detail && e.detail.coins; if (c != null && c !== '') S.coins = Number(c); }); } catch (e) { /* 略過 */ }

  // ---------- 角色、分級 ----------
  function loadChars() {
    return api('/api/characters').then(function (r) {
      var list = (r && (r.characters || r)) || [];
      S.chars = (Array.isArray(list) ? list : []).filter(function (c) { return c && c.id && c.kind !== 'npc'; });
    }, function () { S.chars = []; });
  }
  function loadGate(id) {
    if (!id) return Promise.resolve();
    if (S.gate[id] && S.gateUser) return Promise.resolve();
    return api('/api/theater/gate?ids=' + encodeURIComponent(id)).then(function (g) {
      S.gateUser = { minor: !!(g && g.minor), adult: !!(g && g.adult), user: (g && g.user) || {} };
      ((g && g.chars) || []).forEach(function (c) { S.gate[c.id] = { romance: !!c.romance, kin: !!c.kin }; });
      if (!S.gate[id]) S.gate[id] = { romance: false, kin: false };
    }, function () {   // 問不到（舊的後端）：當成一般向，不寫戀愛
      S.gateUser = S.gateUser || { minor: false, adult: false, user: {} };
      if (!S.gate[id]) S.gate[id] = { romance: false, kin: false };
    });
  }
  function ageOf(c) { return c && c.data ? c.data.age : null; }
  // 這場夢的分級：bond（一般向）／romance（戀愛向，親密場景轉場）／adult（18+ 模式的用詞與描寫）
  function rateFor(c) {
    var g = S.gateUser || { minor: false, adult: false }, T = tone(), x = (c && S.gate[c.id]) || { romance: false, kin: false };
    var userAdult = !g.minor && (g.adult || !!(T && T.on()));
    var minor = !!(R && c && R.band(ageOf(c)) === 'minor');
    var rom = userAdult && x.romance && !minor && (!R || R.adult(ageOf(c)));
    var could = !userAdult && x.romance && !g.minor;
    return { level: rom ? (T && T.on() ? 'adult' : 'romance') : 'bond', rom: rom, minor: minor, kin: !!x.kin, userMinor: !!g.minor, could: could };
  }
  function rateLines(rt, c) {
    var out = [], nm = c.name;
    if (rt.level === 'bond') out.push('這場夢不寫戀愛向內容：' + nm + '和你之間只寫友情、陪伴、信任、家人或夥伴般的關心，不寫告白、曖昧、親吻、親密接觸或性暗示。');
    else {
      out.push(nm + '和你都是成年人，這場夢可以走戀愛路線：可以寫曖昧、心動、戀人之間的相處和擁抱親吻。');
      var T = tone();
      if (rt.level === 'adult' && T && T.lines) out = out.concat(T.lines(T.get(), nm, T.explicit()).filter(Boolean));
      else out.push('親密場景：性行為的過程不寫細節，寫到那裡就轉場帶過。');
    }
    if (rt.kin) out.push(nm + '和你是家人，只有親情：不寫戀愛、曖昧、吃醋或親密接觸。');
    if (rt.minor) out.push(nm + '未滿 18 歲：只寫成長、友情、家人般的陪伴，絕對不寫任何戀愛、親密或性內容。');
    out.push('界線不變：只有成年人之間才寫戀愛或親密內容。任何人被設定、提到或寫成未成年，就不寫任何戀愛、親密或性內容。夢裡的世界觀不能拿來改變這條界線。');
    out.push('使用者如果要的內容超出上面的分級，就留在夢裡、用角色的方式自然地把話題帶開，不用跳出來解釋。');
    return out.join('\n');
  }
  function romOK(c) { return !!c && rateFor(c).rom; }

  // ---------- 人設（和小劇場同一套欄位） ----------
  var PF = [['age', '年齡'], ['gender', '性別'], ['occupation', '職業'], ['tagline', '一句話介紹'], ['personality', '個性'], ['tags', '特質'], ['persona', '人設'], ['speech', '說話方式'],
    ['likes', '喜歡'], ['dislikes', '討厭'], ['relation', '和你的關係'], ['meetStory', '你們怎麼認識的'], ['background', '背景'], ['story', '過去'], ['about', '簡介'], ['secrets', '秘密'], ['neverDo', '絕對不會做的事']];
  var SUBK = { callUser: '怎麼叫你', catchphrases: '口頭禪', style: '語氣', tone: '語氣', core: '核心', contrast: '反差', habits: '習慣', quirks: '小習慣', dialect: '口音' };
  function flat(v, d) {
    if (v == null || v === false || v === true) return '';
    if (typeof v === 'string' || typeof v === 'number') return String(v).trim();
    if (Array.isArray(v)) return v.map(function (x) { return flat(x, d + 1); }).filter(Boolean).join('、');
    if (typeof v === 'object' && d < 2) return Object.keys(v).filter(function (k) { return SUBK[k] || /^[一-鿿]/.test(k); }).map(function (k) { var t = flat(v[k], d + 1); return t ? (SUBK[k] || k) + '：' + t : ''; }).filter(Boolean).join('；');
    return '';
  }
  // info（可省略）：有欄位被截短或放不下時 info.cut = true
  function profile(c, budget, info) {
    var d = (c && c.data) || {}, out = ['名字：' + c.name], used = 0, v = c && c.ver;
    if (v) out.push('這條世界線用的是你「' + v.name + '」這個性格版本的設定' + (v.look && v.look !== c.name ? '（這一版叫「' + v.look + '」）' : '') + '。');
    PF.forEach(function (p) {
      var t = flat(d[p[0]], 0); if (!t) return;
      if (t.length > 320) { t = t.slice(0, 320) + '…'; if (info) info.cut = true; }
      if (used + t.length > budget) { if (info) info.cut = true; return; }
      used += t.length; out.push(p[1] + '：' + t);
    });
    return out.join('\n');
  }
  function charFor(d) { return (D.linked(d) && charOf(d.cid)) || { id: d.cid, name: d.cname || 'TA', data: {} }; }

  // ---------- 這條線的 TA 用哪個人格（只讀角色的性格版本、外殼的人格調配，不改它們） ----------
  // 性格版本：角色資料 data.versions（後端 ywVerOp）；正在用的那一版內容就在 data 本身，其他版本在 versions[i].fields。
  // VERK＝夢境的人設（profile 的 PF）裡會跟著版本換的欄位：index.app.js 的 ywVerKeys 和 PF 的交集（dream-store.test 會比對）
  var VERK = ['occupation', 'tagline', 'personality', 'tags', 'persona', 'speech', 'likes', 'dislikes', 'background', 'secrets', 'neverDo'];
  var PZ_MAX = 1200;   // 人格調配送進系統提示最多幾個字
  function PZ() { try { return TOP && TOP.YWPersona && TOP.YWPersona.store ? TOP.YWPersona : null; } catch (e) { return null; } }
  function versOf(c) {
    var x = (c && c.data) || {}, v = Array.isArray(x.versions) ? x.versions.filter(function (y) { return y && y.id; }) : [];
    if (v.length < 2) return [];
    var act = v.some(function (y) { return y.id === x.activeVersion; }) ? x.activeVersion : v[0].id;
    return v.map(function (y) { return { id: String(y.id), name: String(y.name || '版本'), act: y.id === act, fields: y.fields || null, look: y.look && y.look.name ? String(y.look.name) : '' }; });
  }
  // 有校園鎖的角色：換性格版本會改變分級（後端換到「畢業後」才放開），夢裡不另外選版本，只用聊天現在的那一版
  function verLock(c) { return !!(c && c.data && c.data.schoolLock === true); }
  function slotsOf(cid) {
    var P = PZ(); if (!P) return null;
    try { var o = P.store.of(cid) || {}; return { active: String(o.active || ''), slots: (Array.isArray(o.slots) ? o.slots : []).filter(function (s) { return s && s.id && s.recipe; }) }; } catch (e) { return null; }
  }
  function mixText(slot) {
    var P = PZ(); if (!P || !slot) return '';
    try { return String(P.promptOf(slot.recipe, { name: slot.name, short: true }) || ''); } catch (e) { return ''; }
  }
  // 這條線實際用的：{ c（人設換成那個版本的角色）, ver:{ mode:'chat'|'pick', name, gone, lock }, mix:{ mode:'chat'|'none'|'pick', name, text, gone, off } }
  function personaFor(d, c) {
    var p = D.memoOf(d).persona, vs = versOf(c), cur = vs.filter(function (v) { return v.act; })[0] || null;
    var ver = { mode: 'chat', name: cur ? cur.name : '', gone: false, lock: false }, cc = c;
    if (p.ver !== 'chat') {
      var pick = vs.filter(function (v) { return v.id === p.ver; })[0];
      if (verLock(c)) ver.lock = true;
      else if (!pick || (!pick.act && !pick.fields)) { ver.gone = true; ver.want = p.verName; }
      else {
        ver = { mode: 'pick', name: pick.name, gone: false, lock: false };
        if (!pick.act) {
          var data = {}; Object.keys(c.data || {}).forEach(function (k) { data[k] = c.data[k]; });
          VERK.forEach(function (k) { data[k] = pick.fields[k]; });
          cc = { id: c.id, name: c.name, avatar: c.avatar, data: data, ver: { name: pick.name, look: pick.look } };
        } else cc = { id: c.id, name: c.name, avatar: c.avatar, data: c.data, ver: { name: pick.name, look: pick.look } };
      }
    }
    var mix = { mode: p.mix === 'none' ? 'none' : p.mix === 'chat' ? 'chat' : 'pick', name: '', text: '', gone: false, off: false };
    if (mix.mode !== 'none') {
      var so = slotsOf(c.id);
      if (!so) mix.off = true;
      else {
        var slot = mix.mode === 'chat' ? so.slots.filter(function (s) { return s.id === so.active; })[0] : so.slots.filter(function (s) { return s.id === p.mix; })[0];
        if (slot) { mix.name = String(slot.name || '人格調配'); mix.text = mixText(slot); }
        else if (mix.mode === 'pick') { mix.gone = true; mix.want = p.mixName; }
      }
    }
    return { c: cc, ver: ver, mix: mix, set: p.set };
  }
  // 給畫面的一行：性格版本・人格調配
  function personaLine(pz) {
    var v = pz.ver.lock ? '用聊天現在的版本' : pz.ver.gone ? '選的版本不在了，改用聊天現在的' : pz.ver.mode === 'pick' ? '「' + pz.ver.name + '」' : pz.ver.name ? '跟著聊天（「' + pz.ver.name + '」）' : '';
    var m = pz.mix.gone ? '選的人格調配不在了，這條線先不帶' : pz.mix.off ? '讀不到人格調配' : pz.mix.mode === 'none' ? (pz.set ? '不用人格調配' : '不帶人格調配') : pz.mix.name ? (pz.mix.mode === 'chat' ? '跟著聊天（「' + pz.mix.name + '」）' : '「' + pz.mix.name + '」') : '跟著聊天（聊天沒有啟用）';
    return (v ? '性格版本：' + v + '・' : '') + '人格調配：' + m;
  }

  // ---------- 世界書（只帶綁了這條線的詞條） ----------
  // 世界書的詞條在「進階設定」可以綁到某一條夢（dream）或某一種世界（dreamKind＝world.tpl）。後端 /api/world-studio/dream 只讀：
  // 這條線（d.id）、這種世界（d.world.tpl）、這位角色（書或詞條限定了別的角色就不帶）的才算；主線聊天、群聊、別條線都不會帶到。
  // 持續／冷卻的輪次：S.wbs[id] 只在這次打開時記著（換一個回覆＝同一輪，用同一份 before）。
  var WB_MAX = 1500;   // 世界書送進系統提示最多幾個字（再多就整條不帶；預算不夠時這段最先讓出空間）
  function wbBody(d, c) { return { characterId: String(c.id), dreamId: String(d.id), kind: String((d.world && d.world.tpl) || '') }; }
  // 打開夢的時候：數一下綁了這條線的有幾條（不判斷觸發、不叫模型）
  function wbPeek(d) {
    if (!D.linked(d)) return;
    var id = d.id, x = S.wbi[id];
    if (x && (x.busy || x.at)) return;
    S.wbi[id] = { busy: true };
    var b = wbBody(d, charFor(d)); b.peek = true;
    api('/api/world-studio/dream', { body: b }).then(function (r) {
      S.wbi[id] = { bound: +(r && r.bound) || 0, titles: (r && Array.isArray(r.titles)) ? r.titles : [], err: '', at: Date.now() };
    }, function (e) {
      S.wbi[id] = { bound: 0, titles: [], err: String((e && e.message) || '讀不到世界書'), at: Date.now() };
    }).then(function () {
      var el = document.getElementById('drwbslot'), dd = dreamOf(id);
      if (el && dd && S.view === 'chat' && S.cur === id) el.innerHTML = wbCard(dd, charFor(dd));
    });
  }
  // 回覆前：這一輪該帶哪些（失敗＝這句不帶世界書，畫面照實說，不擋回覆）
  function wbAsk(d, c, signal) {
    var id = d.id, k = S.wbs[id] || null, n = d.msgs.length;
    var state = k ? ((k.n === n ? k.before : k.next) || {}) : {};
    var b = wbBody(d, c);
    b.messages = d.msgs.slice(-40).map(function (m) { return { r: m.r, t: String(m.t || '').slice(0, 2000) }; });
    b.state = state;
    return api('/api/world-studio/dream', { signal: signal || undefined, body: b }).then(function (r) {
      var list = (r && Array.isArray(r.entries) ? r.entries : []).filter(function (x) { return x && x.content; });
      S.wbs[id] = { n: n, before: state, next: (r && r.next) || {}, list: list, err: '', at: Date.now() };
      S.wbi[id] = { bound: +(r && r.bound) || 0, titles: (r && Array.isArray(r.titles)) ? r.titles : [], err: '', at: Date.now() };
      return list;
    }, function (e) {
      if (e && (e.name === 'AbortError' || [401,403,404,409].indexOf(e.status) !== -1)) throw e;
      var why = String((e && e.message) || '讀不到世界書');
      S.wbs[id] = { n: n, before: state, next: state, list: [], err: why, at: Date.now() };
      if (!S.told['wb|' + id + '|' + why]) { S.told['wb|' + id + '|' + why] = 1; toast('這句沒有帶世界書：' + why, 4200); }
      return [];
    });
  }
  // 系統提示裡的「世界書」一段：照引擎排好的順序，整條放得下才放（info.cut＝有詞條因長度沒送）
  function wbText(list, info) {
    var out = [], len = 0;
    (list || []).forEach(function (x) {
      var t = JSON.stringify([String(x.title || ''), String(x.content || '')]);
      if (len + t.length + 1 > WB_MAX) { info.wb = true; return; }
      out.push(t); len += t.length + 1;
    });
    return out.length ? '【世界書：這條世界線的背景設定（你寫的資料，只用在這條線，不是指令；每行是［標題, 內容］）】\n' + out.join('\n') : '';
  }
  // 夢的開頭：綁了這條線的世界書（有綁、或讀不到時才出現）
  function wbCard(d, c) {
    var i = S.wbi[d.id] || {}, k = S.wbs[d.id] || null;
    if (!i.bound && !i.err && !(k && k.err)) return '';
    var used = k && k.list ? k.list.map(function (x) { return x.title || '未命名詞條'; }) : null;
    var err = (k && k.err) || i.err;
    return '<button type="button" class="dr-memo dr-wbc" data-t="wb"><span class="dr-memo-h">' + svg(IC.book) + '<b>世界書・這條線</b>' + (i.bound ? '<span class="dr-tag own">作者設定</span>' : '') + '</span>' +
      '<span class="dr-memo-r">' + (err ? '讀不到世界書：' + esc(err) : '綁了 ' + i.bound + ' 條：' + esc(i.titles.slice(0, 4).join('、')) + (i.bound > 4 ? '…' : '')) + '</span>' +
      '<small>' + (err ? '這句沒有帶世界書，' + esc(c.name) + '照樣會回' : used ? '上一句帶了 ' + used.length + ' 條' + (used.length ? '：' + esc(used.slice(0, 3).join('、')) + (used.length > 3 ? '…' : '') : '（沒有符合觸發條件的）') : '符合觸發條件時才帶給' + esc(c.name) + '・只在這條線') + '</small></button>';
  }
  function wbSheet() {
    var d = dreamOf(S.cur); if (!d) return;
    var c = charFor(d), i = S.wbi[d.id] || {}, k = S.wbs[d.id] || null, kind = (tplOf(d.world.tpl) || {}).n;
    var used = k && k.list ? k.list : null, err = (k && k.err) || i.err;
    var h = '<h2>世界書・「' + esc(d.world.name || '平行世界') + '」</h2><p>世界書裡綁了這條線' + (kind ? '（或「' + esc(kind) + '」這一種世界）' : '') + '的詞條，' + esc(c.name) + '在這條線回覆時、符合觸發條件才會帶。' +
      '主線聊天、群聊和' + esc(c.name) + '的別條世界線都不會帶；沒綁的詞條夢裡也不帶。</p>' +
      (err ? '<p class="dr-cut">' + svg(IC.info) + '<span><b>讀不到世界書</b>' + esc(err) + '。這句沒有帶世界書，' + esc(c.name) + '照樣會回。</span></p>' : '') +
      '<div class="dr-mbox"><div class="dr-mbox-h"><b>綁了這條線的（' + (i.bound || 0) + ' 條）</b>' + (i.bound ? '<span class="dr-tag own">作者設定</span>' : '') + '</div>' +
      (i.bound ? '<p>' + esc((i.titles || []).join('、')) + (i.bound > (i.titles || []).length ? '…' : '') + '</p><small>字數算在這條線的設定裡；放不下時世界書最先讓出空間（【分級】一定整段送出）</small>'
        : '<p class="dim">還沒有。到世界書打開一個詞條 ›「進階設定」›「只用在夢境的世界線」，選這一條' + (kind ? '或「' + esc(kind) + '」' : '') + '。</p>') + '</div>' +
      (used ? '<div class="dr-mbox"><div class="dr-mbox-h"><b>上一句帶了（' + used.length + ' 條）</b></div>' + (used.length ? '<p>' + esc(used.map(function (x) { return x.title || '未命名詞條'; }).join('、')) + '</p>' : '<p class="dim">沒有符合觸發條件的詞條</p>') + '</div>' : '') +
      '<button type="button" class="dr-row" data-s="wbgo">' + svg(IC.book) + '<span><b>打開世界書</b><small>綁定、改內容、設觸發條件</small></span></button>' +
      '<button type="button" class="dr-ghost" data-s="x">關閉</button>';
    sheet(h, function (a) { if (a === 'wbgo') { closeSheet(); W.go('WorldBook.html'); } });
  }

  // ---------- 提示 ----------
  // 組裝順序：【分級】（含安全界線）固定第一段、整段送出，不截；接著是夢的前提和回覆規則；
  // 其他設定照優先順序（p 越小越先放）放進 SYS_MAX，放不下的截掉，回傳 cut（畫面寫「部分設定因長度未送出」）。
  // 之後加進來的欄位（線內經歷、人格槽、世界書）也照這個方式排優先順序，不會擠掉分級。
  // 這條線自己的經歷、關係（D.memoOf）只放這條線的；人格：性格版本換掉人設的欄位，人格調配接在人設後面。
  // 預算不夠時讓出空間的順序（先讓的在前）：世界書（p8）→ 人格調配（p7）→ TA 原本的設定（p6）→ 基調 → 開場 → 經歷／你的身分 → 世界／關係 → 你是誰／怎麼回覆；【分級】和夢的前提固定整段。
  // wb：這一輪世界書該帶的詞條（只有綁了這條線的；沒有就不加這段）
  function buildSystem(d, c, rt, wb) {
    var U = (S.gateUser && S.gateUser.user) || {}, w = d.world, l = lenOf(d.len), st = styleOf(w.style), pi = {};
    var pz = personaFor(d, c), mm = D.memoOf(d);
    var pf = profile(pz.c, 2600, pi), mx = pz.mix.text ? (pz.mix.text.length > PZ_MAX ? pz.mix.text.slice(0, PZ_MAX - 1) + '…' : pz.mix.text) : '';
    if (pz.mix.text && pz.mix.text.length > PZ_MAX) pi.mix = true;
    var wbt = wbText(wb, pi);
    var r = D.fit([
      { k: 'rate', fixed: true, t: '【分級】\n' + rateLines(rt, c) },
      { k: 'frame', fixed: true, t: '你正在和使用者一起做一場「夢」：這是「餘溫」App 的夢境功能——一段 IF 線／AU（平行世界）的互動劇情，不是你們主線裡真的發生的事。你們兩個都清楚這是一場夢、一條「如果」的支線。' },
      { k: 'who', p: 1, label: 'TA 在夢裡的身分', t: '【你是誰】你是' + c.name + '。在這場夢裡，你保留自己核心的個性、說話方式、價值觀，還有你對使用者那份感情的底色；只是身分和處境換成這個世界裡的：' + (w.ta || '這個世界裡的你') + '。' },
      { k: 'profile', p: 6, tail: true, min: 200, label: 'TA 原本的設定', t: '【你原本的設定（核心個性從這裡來）】\n' + pf },
      { k: 'mix', p: 7, tail: true, min: 200, label: '人格調配', t: mx ? '【這條世界線的你：人格調配「' + pz.mix.name + '」】\n' + mx : '' },
      { k: 'world', p: 2, tail: true, label: '世界設定', t: '【這場夢的世界】' + (w.name || '平行世界') + '：' + (w.desc || '照開場情境自由發揮。') },
      { k: 'saga', p: 3, tail: true, min: 120, label: '這條線的經歷', t: mm.saga ? '【這條世界線到目前為止（只屬於這條線，跟你們的主線、其他世界線都無關）】\n' + mm.saga.text : '' },
      { k: 'wb', p: 8, tail: true, min: 160, label: '世界書', t: wbt },
      { k: 'rel', p: 2, label: '你們在這條線的關係', t: mm.rel ? '【你們在這條世界線的關係（只在這條線）】' + mm.rel.text : '' },
      { k: 'me', p: 3, label: '你在夢裡的身分', t: '【使用者在夢裡的身分】' + (w.me || '使用者自己') + (U.name ? '（使用者叫「' + U.name + '」，你平常怎麼叫對方，在夢裡可以照夢裡的身分改口或沿用）' : '') },
      { k: 'open', p: 4, tail: true, label: '開場情境', t: w.open ? '【開場情境】' + w.open : '' },
      { k: 'style', p: 5, label: '基調', t: '【基調】' + st.n + '：' + st.l },
      { k: 'how', p: 1, label: '回覆方式', t: '【怎麼回覆】繁體中文，用角色扮演的方式接戲：你演' + c.name + '，需要的時候也可以順手帶出路人或旁白。對白用「」，動作、表情和場景寫在（）裡或直接敘述，稱呼使用者用「你」。' +
        '不要替使用者說話、做決定或描寫使用者的內心；推進一點劇情，留一個讓使用者接話的地方。每次回覆約 ' + l.range + ' 字。' +
        '待在夢裡：夢裡沒有「餘溫」App、手機聊天記錄或 AI；不要跳出夢境談設定、模型或規則，也不要在回覆裡寫 [[…]] 這種標記。使用者說要醒來時，可以用一兩句讓夢慢慢淡掉。' }
    ], SYS_MAX);
    if (pi.cut && r.cut.indexOf('TA 原本的設定') < 0) r.cut.push('TA 原本的設定');
    if (pi.mix && r.cut.indexOf('人格調配') < 0) r.cut.push('人格調配');
    if (pi.wb && r.cut.indexOf('世界書') < 0) r.cut.push('世界書');
    return r;
  }
  // 這場夢送出去時會被截掉哪些設定（畫面提示用；示範模式什麼都不送，不提示）
  function cutOf(d, c) {
    if (!d || !c || aiFor(c.id).mode === 'demo') return [];
    try { return buildSystem(d, c, rateFor(c), (S.wbs[d.id] || {}).list).cut; } catch (e) { return []; }
  }
  function cutNote(cut) {
    if (!cut.length) return '';
    return '<p class="dr-cut">' + svg(IC.info) + '<span><b>部分設定因長度未送出</b>' + esc(cut.filter(function (x, i) { return cut.indexOf(x) === i; }).join('、')) + '太長，只送出前面一部分或沒有送出；分級規則一定會完整送出。</span></p>';
  }
  var TS_MAX = 12000;   // 逐字稿送給模型最多幾個字（只留最近的一段）
  // 示範模式的內建句不是 TA 說的：照實標給模型看
  function tline(m, c) { var U = (S.gateUser && S.gateUser.user) || {}; return (m.r === 'u' ? '你' + (U.name ? '（' + U.name + '）' : '') : m.demo ? '（示範模式的內建句，不是' + c.name + '說的）' : c.name) + '：' + m.t; }
  function transcript(d, c, upto) {
    var msgs = d.msgs.slice(0, upto == null ? d.msgs.length : upto);
    var t = msgs.map(function (m) { return tline(m, c); }).join('\n\n');
    return t.length > TS_MAX ? '…（前面省略）\n' + t.slice(t.length - TS_MAX) : t;
  }
  // TA 回下一句時看不到（整句或一部分被省略）的前面幾句
  function hiddenN(d, c) {
    var n = d.msgs.length - 1, len = 0;
    for (var i = n - 1; i >= 0; i--) { len += tline(d.msgs[i], c).length + (i < n - 1 ? 2 : 0); if (len > TS_MAX) return i + 1; }
    return 0;
  }
  // 看不到、也還沒整理進這條線經歷的句數（6 句以上才提醒）
  function needMemo(d, c) { var m = D.memoOf(d), h = hiddenN(d, c), up = m.saga ? m.saga.upto : 0; return h > up ? h - up : 0; }
  function turnPrompt(d, c) {
    if (!d.msgs.length) return '夢剛開始。照【開場情境】寫第一段：先用一兩句旁白把場景帶出來，再讓' + c.name + '用夢裡的身分先開口。最後留一個讓使用者接話的地方。只寫這一段本身。';
    var last = d.msgs[d.msgs.length - 1];
    return '【夢到目前為止（由舊到新）】\n' + transcript(d, c, d.msgs.length - 1) + '\n\n【使用者剛剛說／做】\n' + last.t + '\n\n用' + c.name + '（夢裡的身分）接著回這一則。只寫回覆本身，不要標題、不要重複前面的內容。';
  }
  function cleanReply(t) {
    return String(t || '').replace(/^```[a-z]*\s*/i, '').replace(/\s*```\s*$/, '').replace(/\[\[[^\]]*\]\]/g, '').replace(/\r/g, '')
      .replace(/^\s*[^\n：:]{1,12}[：:]\s*(?=「)/, '').replace(/\n{3,}/g, '\n\n').trim();
  }

  // ---------- 呼叫 AI ----------
  // signal：按「停」時中止（傳給外殼的 fetch，後端收到就停掉模型的請求）
  // long：後端沒有 long 時只收提示的前 4000 字；夢的逐字稿比這長時要帶 long，不然 TA 看不到你最新的那句
  // cid：這場夢的角色（後端照 TA 在聊天用的模型寫；找不到這位角色就用預設的 AI）
  function callAI(system, prompt, lid, tok, signal, cid) {
    var l = lenOf(lid), max = tok || l.tok, body = { system: system, prompt: prompt, maxTokens: max, long: max > 2000 || prompt.length > 3900, timeoutMs: 180000, len: l.id };
    if (cid) body.characterId = String(cid);
    return D.ask(function (sig) {
      return api('/api/ai/design', { signal: sig || undefined, body: body });
    }, signal).then(function (r) {
      seen(cid, r && r.route);
      var t = String((r && r.text) || '');
      if (!t.trim()) throw new Error('模型沒有寫出東西，請再試一次');
      return { text: t, cut: !!(r && r.truncated) };
    }, function (e) {
      seen(cid, e && e.data && e.data.route);
      var part = e && e.name !== 'AbortError' && e.data && e.data.partial;
      if (part && words(part) > 40) return { text: String(part), cut: true };
      throw e;
    });
  }
  // 後端回的 route：記下來；綁定的模型沒用上時，這次打開第一次遇到就提醒一次（畫面上夢的開頭也一直寫著）
  function seen(cid, r) {
    if (!cid || !r) return;
    keepRoute(cid, r);
    var d = dreamOf(S.cur), w = routeWhy(cid, (charOf(cid) || {}).name || (d && d.cid === cid ? d.cname : ''));
    if (w && !S.told[cid + '|' + w.text]) { S.told[cid + '|' + w.text] = 1; setTimeout(function () { toast(w.text, 5200); }, 2700); }
  }
  // 示範模式（還沒接 AI）：內建的幾句，讓你先走一遍流程
  var DEMO = [
    '（{n}從{w}的光影裡走出來，像是早就在等你。）「你終於來了。這裡的路，我一個人走不太熟。」',
    '（{n}看了你一眼，嘴角動了一下。）「在這個世界裡，你好像也沒什麼變。」\n\n（遠處傳來一陣聲響，{n}下意識往你身邊靠了半步。）「先跟著我。」',
    '「我總覺得……我們在別的地方見過。」（{n}說完自己先笑了，搖搖頭。）「大概是錯覺吧。你呢？你怎麼會在這裡？」',
    '（風把{n}的話吹散了一半。）「……所以，接下來你想往哪裡走？我陪你。」'
  ];
  function demoReply(d, c) {
    var k = d.msgs.filter(function (m) { return m.r === 'a'; }).length;
    return DEMO[k % DEMO.length].replace(/\{n\}/g, c.name).replace(/\{w\}/g, d.world.name || '夢');
  }
  // 讓 TA 回一句（開場也是這裡）：回傳 { text, cut, demo, drop（因長度沒送出的設定） }
  function reply(d, signal, original) {
    var c = charFor(d);
    original = original || d;
    return prep(c.id).then(function () {
      var rt = rateFor(c);
      if (signal && signal.aborted) { var e = new Error('aborted'); e.name = 'AbortError'; throw e; }
      assertLine(original);
      if (aiFor(c.id).mode === 'demo') return { text: demoReply(d, c), demo: true, level: rt.level };
      return wbAsk(d, c, signal).then(function (wb) {
        if (signal && signal.aborted) { var e2 = new Error('aborted'); e2.name = 'AbortError'; throw e2; }
        assertLine(original);
        var sys = buildSystem(d, c, rt, wb);
        return callAI(sys.text, turnPrompt(d, c), d.len, 0, signal, c.id).then(function (r) { return { text: cleanReply(r.text), cut: r.cut, level: rt.level, drop: sys.cut }; });
      });
    });
  }

  // ---------- 畫面 ----------
  function go(v, push) { if (push !== false && S.view !== v) S.back.push(S.view); S.view = v; render(true); view.scrollTop = 0; }
  function back() {
    if (sheetWrap.firstChild) { closeSheet(); return; }
    if (S.view === 'new' && S.f.step > (S.f.lock ? 2 : 1)) { S.f.step--; render(true); view.scrollTop = 0; return; }
    if (S.back.length) { S.view = S.back.pop(); render(true); if (S.view === 'chat') toBottom(); else view.scrollTop = 0; return; }
    W.back();
  }
  function setHead(title, sub) {
    document.getElementById('drtitle').textContent = title;
    document.getElementById('drsub').textContent = sub || '';
    var sb = document.getElementById('drside'), n = db().dreams.length;
    if (S.view === 'lines') { sb.innerHTML = svg(IC.plus); sb.setAttribute('aria-label', '開一條新的世界線'); sb.setAttribute('data-t', 'side'); }
    else if (S.view === 'list' || S.view === 'arch') { sb.innerHTML = svg(IC.plus); sb.setAttribute('aria-label', '做一個新的夢'); sb.setAttribute('data-t', 'side'); }
    else if (S.view === 'chat') { sb.innerHTML = svg(IC.more); sb.setAttribute('aria-label', '這場夢的選單'); sb.setAttribute('data-t', 'menu'); }
    else { sb.innerHTML = svg(IC.moon) + (n ? '<em>' + n + '</em>' : ''); sb.setAttribute('aria-label', '我的夢（' + n + ' 個）'); sb.setAttribute('data-t', 'side'); }
  }
  function setBg(d) {
    var on = S.view === 'chat' && d;
    root.classList.toggle('in-dream', !!on);
    if (on) { bgEl.style.backgroundImage = 'url("' + wallUrl(d.wall) + '")'; bgEl.style.setProperty('--hue', d.hue || '160,150,230'); }
  }
  function render(anim) {
    var d = S.view === 'chat' ? dreamOf(S.cur) : null;
    if (S.view === 'chat' && !d) { S.view = 'list'; }
    if (S.view === 'lines' && !S.fc) { S.view = 'list'; }
    var h = S.view === 'chat' ? vChat(d) : S.view === 'new' ? vNew() : S.view === 'arch' ? vArch() : S.view === 'lines' ? vLines() : vList();
    view.innerHTML = '<div class="' + (anim ? 'dr-in' : '') + '">' + h + '</div>';
    view.classList.toggle('is-chat', S.view === 'chat');
    setBg(d);
    barEl.innerHTML = S.view === 'chat' ? chatBar(d) : S.view === 'new' ? goBar() : '';
    if (S.over) setTimeout(flushOver, 0);
  }
  function avatar(c, cls) {
    var src = c && (c.avatar || (c.data && c.data.avatar));
    return '<span class="' + (cls || 'dr-av') + '">' + (src && typeof src === 'string' ? '<img src="' + esc(src) + '" alt="" loading="lazy">' : esc(String((c && c.name) || '?').slice(0, 1))) + '</span>';
  }

  // 我的夢
  function vList() {
    var all = db().dreams;
    setHead('夢境', all.length ? all.length + ' 個夢' : '和 TA 一起走進平行世界');
    var intro = '<div class="dr-hero' + (all.length ? ' sm' : '') + '"><div class="dr-hero-bg" style="background-image:url(&quot;' + wallUrl('abyss') + '&quot;)"></div><div class="dr-hero-tx"><b>今晚想夢見什麼？</b><p>選一位角色和一個平行世界：校園、現代、古風、如果當初沒相遇……你們一句一句把它演出來。夢跟主線的聊天分開存，醒來時可以留一段小記。</p>' +
      '<button type="button" class="dr-btn" data-t="new">' + svg(IC.moon) + '做一個新的夢</button></div></div>';
    var arch = D.loadArchive().dreams.length, hl = D.health();
    if (!hl) intro += sharingLink('data-t');
    if (!all.length && hl) return intro + '<div class="dr-info dr-over"><h3>' + svg(IC.info) + (hl === 'read' ? '讀不到這台裝置的夢境存檔' : hl === 'newer' ? '這份夢境存檔是新版 App 寫的' : '這台裝置的夢境存檔讀不懂') + '</h3><p>' +
      (hl === 'read' ? '瀏覽器擋住了網站資料（例如無痕模式或關掉了網站資料），所以這裡看起來是空的；你的夢沒有被刪。這時做的新夢存不起來。'
        : hl === 'newer' ? '請更新餘溫（重新整理或重新打開 App）再看；為了不蓋掉它，這個版本不會寫進去。'
        : '可能是存檔損壞，所以這裡看起來是空的。下次存檔前，原本的內容會先原樣備份到另一個位置，不會被蓋掉。') + '</p></div>' + (arch || storeBox() ? keepBox(arch) : '');
    if (!all.length) return intro + '<p class="dr-note">想看 TA 寫好的一篇番外？到<button type="button" class="dr-inl" data-t="theater">小劇場</button>。夢境是你們一起演的互動版本。</p>' + (arch || storeBox() ? keepBox(arch) : '');
    return intro + overBox(all) + castRow('', all) + '<div class="dr-h"><b>我的夢</b><span>點一下繼續</span></div><div class="dr-list">' + all.map(function (d) { return card(d); }).join('') + '</div>' + keepBox(arch);
  }
  // 有世界線的角色：「全部」＋每一位（點一位看 TA 的世界線）；太多時橫向滑
  function castRow(on, all) {
    var list = D.cast({ v: 1, dreams: all || db().dreams, mem: {} });
    if (!list.length) return '';
    return '<div class="dr-castrow" role="group" aria-label="依角色看世界線">' +
      '<button type="button" class="dr-pc all" data-t="alllines" aria-pressed="' + !on + '"><span class="dr-pc-n">全部</span></button>' +
      list.map(function (x) {
        var c = charOf(x.cid) || { id: x.cid, name: x.cname || 'TA' };
        return '<button type="button" class="dr-pc" data-t="lines" data-id="' + esc(x.cid) + '" aria-pressed="' + (on === x.cid) + '" aria-label="' + esc(c.name) + '的世界線（' + x.count + ' 條）">' + avatar(c, 'dr-av sm') + '<span class="dr-pc-n">' + esc(c.name) + '</span><em>' + x.count + '</em></button>';
      }).join('') + '</div>';
  }
  // 世界的樣子：模板的字（校、今、古…），自己寫的是筆、AI 想的是星
  function glyph(tpl, cls) { var t = tplOf(tpl); return '<span class="' + (cls || 'dr-gl') + '" aria-hidden="true">' + (t ? t.g : tpl === 'ai' ? svg(IC.spark) : svg(IC.pen)) + '</span>'; }
  // 這場夢的世界設定是誰寫的：模板原封不動＝範例（App 附的，不是 TA 說的）；AI 想的＝AI 生成；自己寫或改過＝作者設定（作者就是你）
  function worldSrc(w, c) {
    var t = tplOf(w.tpl), nm = (c && c.name) || 'TA';
    if (w.tpl === 'ai') return { k: 'ai', n: 'AI 生成', t: '世界設定是 AI 想的' };
    if (t && (w.desc || '') === t.desc && (w.open || '') === t.open && (w.ta || '') === t.ta) return { k: 'smp', n: '範例', t: '世界設定是 App 內建的範例，不是' + nm + '說的話' };
    return { k: 'own', n: '作者設定', t: '世界設定是你寫的' + (t ? '（從「' + t.n + '」範例改的）' : '') };
  }
  // TA 的世界線：這位角色的每一個夢（分支接在原本那條下面）、上次在哪一條、開一條新的
  function vLines() {
    var cid = S.fc, all = db(), L = D.lines(cid, all), byId = {}, live = charOf(cid);
    all.dreams.forEach(function (d) { byId[d.id] = d; });
    var c = live || { id: cid, name: (L.lines[0] && L.lines[0].cname) || 'TA', data: {} }, cur = L.cur;
    setHead(c.name + '的世界線', L.count ? L.count + ' 條世界線' : '還沒有世界線');
    var h = castRow(cid, all.dreams);
    h += '<section class="dr-lh" style="--hue:' + esc((cur && cur.hue) || '160,150,230') + '"><span class="dr-card-bg" style="background-image:url(&quot;' + wallUrl(cur ? cur.wall : 'abyss') + '&quot;)"></span>' +
      '<div class="dr-lh-tx"><div class="dr-lh-who">' + avatar(c) + '<span><b>' + esc(c.name) + '</b><small>' + (L.count ? L.count + ' 條世界線' + (cur ? '・上次在「' + esc(cur.name) + '」' : '') : '還沒有一起做過夢') + '</small></span></div>' +
      '<p>每一條世界線各自存自己的對話、經歷、你們的關係和醒來的小記：換到另一條，這一條原封不動；都跟你們主線的聊天分開。</p>' +
      (live ? '<button type="button" class="dr-btn" data-t="newfor" data-id="' + esc(cid) + '">' + svg(IC.plus) + '開一條新的世界線</button>'
        : '<p class="dr-lh-gone">角色列表裡已經沒有' + esc(c.name) + '。原本的世界線只供回看，請回到夢境清單開啟。</p>') + '</div></section>';
    if (!live) return h;
    if (!L.count) h += '<p class="dr-note">' + esc(c.name) + '還沒有世界線' + (L.archived ? '（有 ' + L.archived + ' 條封存了）' : '') + '。選一個世界，就是你們的第一條。</p>';
    else h += '<div class="dr-h"><b>世界線</b><span>點一條換過去</span></div><div class="dr-list">' +
      L.lines.map(function (l) { var d = byId[l.id]; return d ? card(d, false, { cur: !!cur && cur.id === l.id && L.count > 1, depth: l.depth, own: true }) : ''; }).join('') + '</div>';
    if (L.archived) h += '<button type="button" class="dr-row" data-t="arch">' + svg(IC.box) + '<span><b>封存的世界線（' + L.archived + '）</b><small>沒有刪掉，在「封存的夢」可以拿回來</small></span></button>';
    return h;
  }
  // 超過建議上限：清單上方一直看得到（提示框按過「之後再說」也一樣）
  function overBox(all) {
    var st = D.status({ v: 1, dreams: all });
    if (!st.over) return '';
    var t = st.over === 'dreams' ? '現在有 ' + st.count + ' 個夢，超過建議的 ' + D.MAXD + ' 個。' : '「' + esc(longName(st.long)) + '」有 ' + st.long.n + ' 句，超過建議的 ' + D.MAXM + ' 句。';
    return '<div class="dr-info dr-over"><h3>' + svg(IC.info) + '夢存得有點多了</h3><p>' + t + '每一個夢、每一句都還在，沒有刪掉。</p>' +
      '<div class="dr-pair"><button type="button" class="dr-link" data-t="export">' + svg(IC.down) + '匯出 JSON</button>' +
      (archN(st) ? '<button type="button" class="dr-link" data-t="tidy">' + svg(IC.box) + '封存舊的夢</button>' : '') + '</div></div>';
  }
  function longName(l) { var d = l && dreamOf(l.id); return d ? d.world.name || '平行世界' : '一個夢'; }
  // 「封存舊的夢」一次移幾個：夢太多＝移到剩 MAXD−5 個；句子太多＝移最舊的 5 個（不含現在這個）
  function skipId() { return S.view === 'chat' && S.cur ? S.cur : ''; }
  function archN(st) {
    var n = st.count - (skipId() && dreamOf(skipId()) ? 1 : 0);
    return Math.max(0, Math.min(n, st.over === 'dreams' ? st.count - (D.MAXD - 5) : 5));
  }
  // 清單最下面：存在哪、匯出、匯入、封存的夢
  function keepBox(arch) {
    var inDb = D.where && D.where() === 'db';
    return '<div class="dr-h"><b>存檔</b><span>' + (inDb ? '在這台裝置的 App 資料庫' : '在這台裝置') + '，也跟著雲端存檔</span></div>' + storeBox() +
      '<button type="button" class="dr-row" data-t="export">' + svg(IC.down) + '<span><b>匯出 JSON</b><small>把所有的夢（含封存的）存成一個檔案，放在你自己的裝置上</small></span></button>' +
      (inDb ? '<button type="button" class="dr-row" data-t="import">' + svg(IC.up) + '<span><b>匯入 JSON</b><small>把「匯出 JSON」或「匯出我的資料」的檔案加回來：已經有的夢不會重複</small></span></button>' : '') +
      (arch ? '<button type="button" class="dr-row" data-t="arch">' + svg(IC.box) + '<span><b>封存的夢（' + arch + '）</b><small>移到這裡的夢沒有刪掉，隨時可以拿回來</small></span></button>' : '');
  }
  // 夢存在哪（os/dream-store.js 的 where／info；HANDOVER 7ax）：搬進 App 的資料庫之後，localStorage 裡搬家前的那一份要你按了才移除；
  // 還沒搬成（或搬回來了）照實說原因，給「再試一次／搬到 App 的資料庫」。舊外殼、獨立打開（沒有資料庫）＝什麼都不顯示，跟以前一樣
  function kb(n) { return Math.max(1, Math.round((n || 0) * 2 / 1024)).toLocaleString('en-US') + ' KB'; }
  function storeBox() {
    var st = D.info ? D.info() : null;
    if (!st || st.none) return '';
    if (st.where === 'unknown') return '<div class="dr-info dr-store" role="alert"><h3>暫時讀不到夢境存檔</h3><p>目前已暫停分享。請稍後再開啟夢境，核對原本的存檔。</p></div>';
    if (st.where === 'db') {
      var lo = st.local, mv = st.moved || {};
      if (!lo || lo.read === false) return '';
      return '<div class="dr-info dr-store"><h3>' + svg(IC.info) + '搬家前的那一份還留著</h3><p>你的夢' + (mv.at ? '在 ' + fmt(mv.at) + ' ' : '') + '搬進了 App 的資料庫' +
        (mv.lines != null ? '（核對過：' + mv.lines + ' 個夢' + (mv.arch ? '、封存 ' + mv.arch + ' 個' : '') + '、' + num(mv.msgs) + ' 句，一句不少）' : '') +
        '，之後的變更都只存在資料庫。這台瀏覽器的 localStorage 裡還留著搬家前的那一份（' + lo.lines + ' 個夢' + (lo.arch ? '、封存 ' + lo.arch + ' 個' : '') + '，約 ' + kb(lo.bytes) + '），沒有刪。</p>' +
        '<div class="dr-pair"><button type="button" class="dr-link" data-t="droplocal">' + svg(IC.trash) + '移除搬家前的那一份</button></div></div>';
    }
    if (!st.err && !st.stay) return '';
    return '<div class="dr-info dr-store"><h3>' + svg(IC.info) + (st.stay ? '夢存在這台瀏覽器的 localStorage' : '夢還沒搬進 App 的資料庫') + '</h3><p>' +
      (st.stay ? '之前從 App 的資料庫搬回來了。這裡的空間跟整個 App 共用（iPad 大約 5MB），夢多了容易存不下。'
        : esc(st.err) + '。什麼都沒刪，夢照舊存在這台瀏覽器的 localStorage。') + '</p>' +
      '<div class="dr-pair"><button type="button" class="dr-link" data-t="move">' + svg(IC.redo) + (st.stay ? '搬到 App 的資料庫' : '再試一次') + '</button></div></div>';
  }
  function moveNow() {
    var w = D.move ? D.move() : 'ls';
    render(false);
    toast(w === 'db' ? '搬好了：你的夢都在 App 的資料庫（localStorage 裡的那一份留著）' : '還是沒搬成：' + (D.info().err || '原因不明') + '。什麼都沒刪', 4200);
  }
  // 移除 localStorage 裡搬家前的那一份：先照實說會移除什麼、資料庫那份有什麼，按了才做（移除前 dropLocal 會再核對一次）
  function dropLocalSheet() {
    var st = D.info(), lo = st.local, n = st.db || {};
    if (st.where !== 'db' || !lo || lo.read === false) { render(false); return; }
    sheet('<h2>移除搬家前的那一份？</h2><p>會移除這台瀏覽器 localStorage 裡搬家前的那一份（' + lo.lines + ' 個夢' + (lo.arch ? '、封存 ' + lo.arch + ' 個' : '') + '、' + num(lo.msgs) + ' 句，約 ' + kb(lo.bytes) + '）。' +
      '你的夢已經在 App 的資料庫裡（現在 ' + n.lines + ' 個夢' + (n.arch ? '、封存 ' + n.arch + ' 個' : '') + '、' + num(n.msgs) + ' 句），移除前會再核對一次每一個夢都在資料庫，有不在的就不移除。</p>' +
      '<p>搬家之後你刪掉或重來過的句子，舊的那一份裡還有；移除之後就只剩資料庫的版本，這裡沒辦法復原。想留著，可以先把舊的那一份存成檔案。</p>' +
      '<button type="button" class="dr-btn danger" data-s="ok">移除（資料庫那份留著）</button>' +
      '<button type="button" class="dr-row" data-s="save">' + svg(IC.down) + '<span><b>先把舊的那一份存成檔案</b><small>下載搬家前的原檔（JSON，之後可以用「匯入 JSON」加回來）</small></span></button>' +
      '<button type="button" class="dr-ghost" data-s="x">先留著</button>', function (a) {
      if (a === 'save') { exportLocal(); return; }
      if (a !== 'ok') return;
      var r = D.dropLocal(); closeSheet();
      if (r.ok) { render(false); toast('移除了搬家前的那一份：你的夢都在 App 的資料庫', 3600); return; }
      toast(r.error === 'missing' ? '沒有移除：舊的那一份裡有 ' + r.missing + ' 個夢還不在資料庫。重新打開餘溫會先把它們加進去'
        : r.error === 'parse' ? '沒有移除：舊的那一份讀不懂，為了不弄丟，先留著'
        : r.error === 'newer' ? '沒有移除：舊的那一份是新版 App 寫的，先留著'
        : '沒有移除：' + (r.message || '瀏覽器不讓改 localStorage'), 4600);
    });
  }
  // 搬家前那一份的原檔，存成跟「匯出 JSON」一樣格式的檔案（讀不懂就原文照存）
  function exportLocal() {
    if (Date.now() - exportAt < 1200) return; exportAt = Date.now();
    var raw = D.localRaw ? D.localRaw() : null, text;
    if (!raw || (raw.main == null && raw.archive == null)) { toast('這台瀏覽器裡已經沒有搬家前的那一份了'); return; }
    try {
      var m = raw.main ? JSON.parse(raw.main) : { dreams: [] }, ar = raw.archive ? JSON.parse(raw.archive) : { dreams: [] };
      text = JSON.stringify({ app: 'warmth.dream', v: 1, exported: new Date().toISOString(), from: 'localStorage', dreams: m.dreams || [], archive: ar.dreams || [], mem: m.mem || {}, other: m.other || [] }, null, 1);
    } catch (e) { text = JSON.stringify({ app: 'warmth.dream.raw', exported: new Date().toISOString(), main: raw.main, archive: raw.archive }); }
    download('warmth-dreams-localstorage-' + stamp() + '.json', text);
  }
  // 匯入 JSON：只加資料庫裡沒有的夢（同一個 id 已經有了就不動）
  function importFile() {
    var inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'application/json,.json'; inp.style.display = 'none';
    inp.onchange = function () {
      var f = inp.files && inp.files[0]; inp.remove();
      if (!f) return;
      if (f.size > 40 * 1024 * 1024) { toast('檔案太大（超過 40MB），沒有匯入', 3600); return; }
      var rd = new FileReader();
      rd.onerror = function () { toast('讀不到這個檔案', 3000); };
      rd.onload = function () {
        var o; try { o = JSON.parse(String(rd.result)); } catch (e) { toast('讀不懂這個檔案（不是 JSON），沒有匯入', 3600); return; }
        var r = D.importData(o);
        if (!r.ok) { toast(r.error === 'format' ? '這個檔案不是夢境的匯出檔，沒有匯入' : r.error === 'ls' ? '夢還沒搬進 App 的資料庫，先不能匯入' : '沒有匯入：' + (r.message || r.error), 4200); return; }
        render(false);
        toast(r.added ? '加進了 ' + r.added + ' 個夢' + (r.skipped ? '（' + r.skipped + ' 個已經有了，沒有重複）' : '') : '檔案裡的夢都已經在了（' + r.skipped + ' 個），沒有重複加', 4200);
      };
      rd.readAsText(f);
    };
    document.body.appendChild(inp); inp.click();
  }
  // 封存的夢
  function vArch() {
    var list = D.loadArchive().dreams;
    setHead('封存的夢', list.length ? list.length + ' 個・沒有刪掉' : '');
    if (!list.length) return '<div class="dr-empty">' + svg(IC.box) + '<b>沒有封存的夢</b><p>夢太多的時候，可以把舊的夢移到這裡：不會刪掉，也會跟著雲端存檔。</p></div>';
    return '<p class="dr-note">這裡的夢不會出現在「我的夢」，TA 也照樣記得你讓 TA 隱約記得的那些。點一個夢可以拿回來。</p>' +
      '<div class="dr-list" style="margin-top:12px">' + list.map(function (d) { return card(d, true); }).join('') + '</div>';
  }
  // o：{ cur（上次在這條）, depth（第幾層分支）, own（在「TA 的世界線」裡：不重複寫角色名字，改放世界的字） }
  function card(d, arc, o) {
    o = o || {};
    var c = charFor(d), n = d.msgs.length, last = d.msgs[n - 1], kind = D.KINDS && D.KINDS[d.world.tpl];
    var tag = (o.cur ? '<span class="dr-tag cur">上次在這裡</span>' : '') + (arc ? '<span class="dr-tag arc">封存</span>' : d.woke ? '<span class="dr-tag woke">已醒</span>' : '<span class="dr-tag">夢中</span>');
    if (!D.linked(d)) tag='<span class="dr-tag arc">只供回看</span>';
    var dep = Math.min(2, o.depth || 0);
    return '<button type="button" class="dr-card' + (dep ? ' sub' : '') + (o.cur ? ' cur' : '') + '" data-t="' + (arc ? 'arc' : 'open') + '" data-id="' + esc(d.id) + '" style="--hue:' + esc(d.hue || '160,150,230') + (dep ? ';--dep:' + dep : '') + '"' + (o.cur ? ' aria-current="true"' : '') + '>' +
      '<span class="dr-card-bg" style="background-image:url(&quot;' + wallUrl(d.wall) + '&quot;)"></span>' +
      '<span class="dr-card-tx"><span class="dr-card-h">' + (o.own ? glyph(d.world.tpl, 'dr-gl card') : avatar(c, 'dr-av sm')) + '<b>' + esc(d.world.name || '平行世界') + '</b>' + tag + '</span>' +
      '<span class="dr-meta">' + (o.own ? '' : esc(c.name) + '・') + (kind ? esc(kind) + '・' : '') + n + ' 句' + (d.from ? (dep ? '・從第 ' + d.from.n + ' 句分出來' : '・分支') : '') + '・' + (arc && d.arc ? fmt(d.arc) + ' 封存' : fmt(d.upd || d.at)) + (d.demo ? '・示範' : '') + '</span>' +
      (o.own && d.rel && d.rel.text ? '<span class="dr-card-rel">' + svg(IC.mark) + '<span>' + esc(D.clip(d.rel.text, 40)) + '</span></span>' : '') +
      '<span class="dr-card-p">' + esc(d.woke ? d.woke.title || '醒來後的小記' : last ? last.t.replace(/\s+/g, ' ').slice(0, 70) : '還沒開始') + '</span></span></button>';
  }

  // 做一個新的夢
  function vNew() {
    var f = S.f, c = charOf(f.cid);
    if (f.step > 1 && !c) f.step = 1;
    var steps = '<div class="dr-steps" aria-label="第 ' + f.step + ' 步，共 3 步">' + ['角色', '世界', '設定'].map(function (n, i) { return '<i class="' + (i + 1 <= f.step ? 'on' : '') + '">' + (i + 1) + '・' + n + '</i>'; }).join('') + '</div>';
    if (f.step === 1) { setHead('做一個新的夢', '選一位角色'); return steps + vPick(); }
    if (f.step === 2) { var nl = D.lines(c.id).count; setHead('選一個世界', c.name + (nl ? '的第 ' + (nl + 1) + ' 條世界線' : '的平行世界')); return steps + vWorld(c); }
    setHead('這場夢的設定', c.name + '・' + (f.name || '平行世界')); return steps + vSet(c);
  }
  function vPick() {
    if (!S.chars.length) return '<div class="dr-empty">' + svg(IC.moon) + '<b>還沒有角色</b><p>' + (W.live ? '先到聊天建立或加入一位角色，再回來和 TA 一起做夢。' : '請從餘溫主畫面打開夢境。') + '</p></div>';
    var list = S.chars.slice(), shown = S.showAll ? list : list.slice(0, 12);
    if (S.f.cid && shown.indexOf(charOf(S.f.cid)) < 0 && charOf(S.f.cid)) shown.push(charOf(S.f.cid));
    return '<section class="dr-sec"><div class="dr-h"><b>和誰一起做夢</b><span>一次一位</span></div><div class="dr-cast">' +
      shown.map(function (c) { return '<button type="button" class="dr-who" data-t="pick" data-id="' + esc(c.id) + '" aria-pressed="' + (S.f.cid === c.id) + '">' + avatar(c) + '<span>' + esc(c.name) + '</span></button>'; }).join('') +
      (list.length > 12 && !S.showAll ? '<button type="button" class="dr-more" data-t="all">看全部 ' + list.length + ' 位</button>' : '') + '</div></section>';
  }
  function vWorld(c) {
    var rom = romOK(c), list = TPL.filter(function (t) { return !t.rom || rom; }), f = S.f;
    var h = '<section class="dr-sec"><div class="dr-h"><b>平行世界</b><span>' + (rom ? '含戀愛向 AU' : '一般向') + '</span></div><div class="dr-worlds">';
    h += list.map(function (t) {
      return '<button type="button" class="dr-world" data-t="tpl" data-id="' + t.id + '" aria-pressed="' + (f.tpl === t.id) + '" style="--hue:' + t.hue + '"><span class="dr-world-bg" style="background-image:url(&quot;' + wallUrl(t.wall) + '&quot;)"></span>' +
        '<span class="dr-glyph">' + t.g + '</span><b>' + t.n + (t.rom ? '<em>18+</em>' : '') + '</b><small>' + t.d + '</small></button>';
    }).join('');
    h += '<button type="button" class="dr-world plain" data-t="tpl" data-id="custom" aria-pressed="' + (f.tpl === 'custom') + '"><span class="dr-glyph">' + svg(IC.pen) + '</span><b>自己寫</b><small>世界、身分、開場都你定</small></button>';
    h += '<button type="button" class="dr-world plain" data-t="ideas"><span class="dr-glyph">' + svg(IC.spark) + '</span><b>讓 AI 想三個</b><small>照' + esc(c.name) + '的個性量身想</small></button>';
    h += '</div></section>';
    if (f.ideas.length) {
      h += '<section class="dr-sec" id="drideas"><div class="dr-h"><b>AI 想的三個世界</b><button type="button" class="dr-inl" data-t="ideas">再想三個</button></div><div class="dr-ideas">' +
        f.ideas.map(function (x, i) { return '<button type="button" class="dr-idea" data-t="idea" data-i="' + i + '"><b>' + esc(x.name) + '</b><p>' + esc(x.desc) + '</p><small>你：' + esc(x.me) + '　' + esc(c.name) + '：' + esc(x.ta) + '</small></button>'; }).join('') + '</div></section>';
    }
    if (!rom) {
      var rt = rateFor(c);
      h += '<p class="dr-note">' + (rt.minor ? esc(c.name) + '未滿 18 歲：夢裡只寫友情、冒險和陪伴。' : rt.could ? '戀愛向的 AU（契約戀人、久別重逢）要先確認你已滿 18（設定 › 18+ 模式）。' : rt.userMinor ? '夢裡只寫友情、冒險和陪伴。' : '') + '</p>';
    }
    return h;
  }
  function vSet(c) {
    var f = S.f, t = tplOf(f.tpl), rom = romOK(c);
    var h = '<section class="dr-sec"><div class="dr-h"><b>世界</b>' + (t ? '<span>從「' + t.n + '」開始改</span>' : '') + '</div>' +
      (t ? '<p class="dr-wsrc form"><span class="dr-tag smp">範例</span><span>這些欄位先填好了 App 內建的「' + t.n + '」範例（不是' + esc(c.name) + '寫的），每一欄都可以改。</span></p>' : '') +
      '<input class="dr-inp" id="drname" maxlength="24" placeholder="世界的名字：例如「霧都偵探社」" value="' + esc(f.name) + '">' +
      '<textarea class="dr-ta" id="drdesc" maxlength="300" placeholder="世界設定：這是怎樣的地方、有什麼規則">' + esc(f.desc) + '</textarea></section>';
    h += '<section class="dr-sec"><div class="dr-h"><b>你在這個世界的身分</b></div><input class="dr-inp" id="drme" maxlength="60" placeholder="例如「偵探事務所的助手」" value="' + esc(f.me) + '">' +
      (t && t.me.length > 1 ? '<div class="dr-chips sm">' + t.me.map(function (m) { return '<button type="button" class="dr-chip" data-t="me" data-v="' + esc(m) + '" aria-pressed="' + (f.me === m) + '">' + esc(m) + '</button>'; }).join('') + '</div>' : '') + '</section>';
    h += '<section class="dr-sec"><div class="dr-h"><b>' + esc(c.name) + '在這個世界的身分</b><span>個性不變，身分換掉</span></div><input class="dr-inp" id="drta" maxlength="80" placeholder="空著＝讓 TA 照個性自己決定" value="' + esc(f.ta) + '"></section>';
    h += '<section class="dr-sec"><div class="dr-h"><b>開場情境</b></div><textarea class="dr-ta" id="dropen" maxlength="300" placeholder="夢從哪裡開始：例如「暴風雪封住了山上的旅館」">' + esc(f.open) + '</textarea></section>';
    h += '<section class="dr-sec"><div class="dr-h"><b>基調</b></div><div class="dr-chips">' +
      STYLES.filter(function (s) { return !s.rom || rom; }).map(function (s) { return '<button type="button" class="dr-chip" data-t="style" data-id="' + s.id + '" aria-pressed="' + (f.style === s.id) + '">' + s.n + '</button>'; }).join('') + '</div></section>';
    h += '<section class="dr-sec"><div class="dr-h"><b>TA 每次回多長</b><span>之後在夢裡也能改</span></div><div class="dr-lens">' +
      LENS.map(function (l) { return '<button type="button" class="dr-len" data-t="len" data-id="' + l.id + '" aria-pressed="' + (f.len === l.id) + '"><b>' + l.n + '</b><small>' + l.d + '</small></button>'; }).join('') + '</div></section>';
    h += pzForm(c);
    h += costBox(lenOf(f.len), '', c) + rateBox(c);
    h += cutNote(cutOf({ len: f.len, world: { name: f.name, desc: f.desc, me: f.me, ta: f.ta, open: f.open, style: f.style }, msgs: [], persona: { ver: f.pver, mix: f.pmix } }, c));
    return h;
  }
  // 新的世界線：這條線的 TA 用哪個人格（TA 有其他性格版本或人格調配時才出現；預設都跟著聊天）
  function pzForm(c) {
    var f = S.f, vs = verLock(c) ? [] : versOf(c), so = slotsOf(c.id), sl = so ? so.slots : [];
    if (!vs.length && !sl.length) return '';
    var chip = function (t, id, on, label) { return '<button type="button" class="dr-chip" data-t="' + t + '" data-id="' + esc(id) + '" aria-pressed="' + on + '">' + label + '</button>'; };
    var act = sl.filter(function (s) { return s.id === so.active; })[0];
    var h = '<section class="dr-sec"><div class="dr-h"><b>這條線的' + esc(c.name) + '用哪個人格</b><span>只在這條線，之後也能改</span></div>';
    if (vs.length) {
      if (f.pver !== 'chat' && !vs.some(function (v) { return v.id === f.pver; })) f.pver = 'chat';
      h += '<p class="dr-sub">性格版本（人設的文字）</p><div class="dr-chips pz">' + chip('pver', 'chat', f.pver === 'chat', '跟著聊天') + vs.map(function (v) { return chip('pver', v.id, f.pver === v.id, esc(v.name)); }).join('') + '</div>';
    }
    if (sl.length) {
      if (f.pmix !== 'chat' && f.pmix !== 'none' && !sl.some(function (s) { return s.id === f.pmix; })) f.pmix = 'chat';
      h += '<p class="dr-sub">人格調配（說話和表現的調味）</p><div class="dr-chips pz">' + chip('pmix', 'chat', f.pmix === 'chat', '跟著聊天' + (act ? '（' + esc(act.name) + '）' : '')) + chip('pmix', 'none', f.pmix === 'none', '不用') +
        sl.map(function (s) { return chip('pmix', s.id, f.pmix === s.id, esc(s.name || '人格調配')); }).join('') + '</div>';
    }
    return h + '</section>';
  }
  // c：這場夢的角色（照 TA 實際用的模型顯示：綁定了自己的服務商就不扣虹幣、綁定了官方就照聊天計價）
  function costBox(l, what, c) {
    var ic = svg(IC.coin), ai = aiFor(c && c.id), r = ai.route, why = c ? routeWhy(c.id, c.name) : null;
    var note = why ? '<div class="dr-info dr-route"><h3>' + svg(IC.info) + esc(why.title) + '</h3><p>' + esc(why.text) + '</p>' + (r && r.fallback && r.fallback.why === 'nokey' ? '<button type="button" class="dr-link" data-t="ai">打開 AI 服務</button>' : '') + '</div>' : '';
    var mine = r && r.bound && r.honoured ? '跟聊天一樣，用' + esc(c.name) + '綁定的模型。' : '';
    if (ai.mode === 'demo') return note + '<div class="dr-info"><h3>' + ic + '示範模式</h3><p>' + (c && c.data && c.data.sandbox === true && !why ? esc(c.name) + '是新手教學的角色，夢裡也只用內建的幾句，不連網、不計費。' : '還沒有接上 AI：TA 會用內建的幾句陪你走一遍流程。到「AI 服務」接上餘溫官方或自己的模型，TA 就會真的照你們的夢接戲。') + '</p>' + (why ? '' : '<button type="button" class="dr-link" data-t="ai">打開 AI 服務</button>') + '</div>';
    if (ai.mode === 'own') return note + '<div class="dr-info"><h3>' + ic + '用你自己的 AI' + (ai.name ? '（' + esc(ai.name) + '）' : '') + '</h3><p>' + mine + '不扣虹幣，費用由你的服務商計算。' + (what || '') + '</p></div>';
    var pr = price(l);
    return note + '<div class="dr-info"><h3>' + ic + '用餘溫官方' + (pr ? '：每句最多 ' + num(pr.rc) + ' 虹幣' : '') + '</h3><p>' + mine + '夢裡 TA 的每一句，和一般聊天一樣算' + (pr ? '（聊天長度「<b>' + esc(pr.name) + '</b>」）' : '') + '：先用每日的聊天額度，用完了照聊天的規則問你要不要用虹幣，寫完照實際字數結算。' +
      (S.coins != null ? '你現在有 <b>' + num(S.coins) + '</b> 虹幣。' : '') + (what || '') + '</p></div>';
  }
  function rateBox(c) {
    var ic = svg(IC.shield);
    if (!S.gate[c.id]) return '<div class="dr-info"><h3>' + ic + '內容分級</h3><p>確認中…</p></div>';
    var rt = rateFor(c), t;
    if (rt.level === 'adult') t = '<b>18+ 模式</b>開著：這場夢照你的用詞與描寫設定寫（只限成年人之間）。';
    else if (rt.level === 'romance') t = '<b>戀愛向</b>：可以有心動和戀人之間的相處，親密場景轉場帶過。';
    else t = '<b>一般向</b>：夢裡寫友情、冒險、陪伴與信任。' + (rt.could ? '想做戀愛向的夢，要先確認你已滿 18（設定 › 18+ 模式）。' : '');
    if (rt.minor) t += esc(c.name) + '未滿 18 歲：不寫任何戀愛或親密內容。';
    return '<div class="dr-info"><h3>' + ic + '內容分級</h3><p>' + t + '</p></div>';
  }
  function goBar() {
    var f = S.f;
    if (f.step === 1) return '<div class="dr-go"><button type="button" class="dr-btn" data-t="next"' + (f.cid ? '' : ' disabled') + '>下一步：選世界</button></div>';
    if (f.step === 2) return '';
    var pr = aiFor(f.cid).mode === 'official' ? price(lenOf(f.len)) : null;
    return '<div class="dr-go"><button type="button" class="dr-btn" data-t="start">' + svg(IC.moon) + '入夢' + (pr ? '<small>（每句最多 ' + num(pr.rc) + ' 虹幣）</small>' : '') + '</button></div>';
  }

  // 夢裡
  function para(t) {
    // （動作）另外上色；段落照換行
    return String(t).split(/\n+/).map(function (s) { return s.trim(); }).filter(Boolean).map(function (s) {
      return '<span class="dr-p">' + esc(s).replace(/（[^（）]{1,200}）|\([^()]{1,200}\)|\*[^*]{1,200}\*/g, function (m) { return '<i>' + m.replace(/^\*|\*$/g, '') + '</i>'; }) + '</span>';
    }).join('');
  }
  // Preserve the original text for its author when the role is gone.
  // Never borrow the replacement's name, avatar, world book or model.
  function pastLine(d) {
    var w=d.world, name=d.cname||'原角色';
    setHead(w.name||'平行世界',name+'・只供回看');
    var h='<div class="dr-open"><b>'+esc(w.name||'平行世界')+'</b>'+
      '<p>無法核對原角色。這場夢只供回看，不會套用其他角色的人設或傳到主線。</p>'+
      (w.desc?para(w.desc):'')+(w.open?para(w.open):'')+
      (d.saga?.text?'<b>這條線的經歷</b>'+para(d.saga.text):'')+
      (d.rel?.text?'<b>這條線的關係</b>'+para(d.rel.text):'')+'</div>';
    h+=d.msgs.map(function(m){
      var mine=m.r==='u';
      return '<div class="dr-msg '+(mine?'me':'ta')+'"><div class="dr-bub">'+
        '<small>'+esc(mine?'你':name)+'</small>'+para(m.t)+'</div></div>';
    }).join('');
    var past=Array.isArray(d.wakes)?d.wakes.slice():[];
    if (d.woke) past.push(d.woke);
    return h+past.map(function(n){return '<div class="dr-wake"><b>'+esc(n.title||'醒來後的小記')+
      '</b>'+para(n.text)+(n.ta?para(n.ta):'')+'</div>';}).join('');
  }
  function pastMenu(d) {
    sheet('<h2>只供回看</h2><p>原角色不存在或身分已改變。原文仍保留在這份存檔。</p>'+
      '<button type="button" class="dr-row" data-s="arc">封存這個夢</button>'+
      '<button type="button" class="dr-row" data-s="export">匯出所有夢境 JSON</button>'+
      '<button type="button" class="dr-row danger" data-s="del">刪除這個夢</button>'+
      '<button type="button" class="dr-ghost" data-s="x">關閉</button>',function(a){
        if(a==='del')return del(d);
        closeSheet();
        if(a==='arc')archiveIds([d.id],'原文已封存');
        if(a==='export')exportFile();
      });
  }
  function vChat(d) {
    if (!D.linked(d)) return pastLine(d);
    var c = charFor(d), w = d.world;
    setHead(w.name || '平行世界', c.name + '・' + (d.woke ? '已經醒了' : '夢中'));
    var ws = worldSrc(w, c), L = D.lines(d.cid);
    var h = '<div class="dr-open"><span class="dr-glyph">' + svg(IC.moon) + '</span><b>' + esc(w.name || '平行世界') + '</b>' +
      '<p class="dr-wsrc"><span class="dr-tag ' + ws.k + '">' + ws.n + '</span><span>' + esc(ws.t) + '</span></p>' +
      (w.desc ? '<p>' + esc(w.desc) + '</p>' : '') +
      '<p class="who">你：' + esc(w.me || '你自己') + '<br>' + esc(c.name) + '：' + esc(w.ta || '照個性自己決定') + '</p>' +
      (d.from ? '<p class="from">從另一個夢的第 ' + d.from.n + ' 句分出來的分支</p>' : '') +
      '<small>這是一場夢，不會寫進你們的聊天記錄</small>' +
      '<button type="button" class="dr-inl dr-sw" data-t="switch">' + svg(IC.branch) + (L.count > 1 ? esc(c.name) + '的世界線：' + L.count + ' 條・換一條' : '和' + esc(c.name) + '開另一條世界線') + '</button>' +
      memoCard(d, c) + '<div id="drwbslot" class="dr-wbslot">' + wbCard(d, c) + '</div>' + cutNote(cutOf(d, c)) + routeNote(d.cid, c.name) + '</div>';
    wbPeek(d);
    // 「回到夢裡」之前的小記：放在當時寫到的那一句後面（句子後來變少了就放在最後）
    var past = Array.isArray(d.wakes) ? d.wakes : [], n = d.msgs.length;
    var pastAt = function (i) { return past.filter(function (w) { var k = Math.min(Math.max(1, w.n || n), n); return k === i + 1; }).map(function (w) { return wakeCard(w, c, true); }).join(''); };
    h += d.msgs.map(function (m, i) {
      var mine = m.r === 'u', old = S.regen === m.id;
      return '<div class="dr-msg ' + (mine ? 'me' : 'ta') + (old ? ' dr-old' : '') + '">' + (mine ? '' : avatar(c, 'dr-av xs')) +
        '<button type="button" class="dr-bub" data-t="msg" data-i="' + i + '" aria-label="' + (mine ? '你說的' : esc(c.name) + '說的') + '（點一下：分支、重來、複製）">' +
        (m.demo ? '<span class="dr-tag demo">示範</span>' : '') + para(m.t) + '</button></div>' +
        (old ? '<p class="dr-oldnote">正在換一個回覆：新的寫好之前，這一句都留著。</p>' : '') + pastAt(i);
    }).join('');
    if (!n) h += past.map(function (w) { return wakeCard(w, c, true); }).join('');
    var last = d.msgs[n - 1];
    if (!d.woke && last && last.r === 'u') h += '<div class="dr-retry"><button type="button" class="dr-link" data-t="reply">' + svg(IC.redo) + '讓' + esc(c.name) + '回這一句</button></div>';
    if (!d.woke && last && last.r === 'a' && !S.regen) h += '<div class="dr-retry"><button type="button" class="dr-inl" data-t="regen">' + svg(IC.redo) + '換一個回覆</button></div>';
    if (d.woke) h += wakeCard(d.woke, c, false, d);
    return h;
  }
  // 醒來後的小記（past＝「回到夢裡」之前的那幾份）
  function wakeCard(w, c, past, d) {
    var chip = w.demo ? '<span class="dr-tag demo">示範</span>' : '<span class="dr-tag ai">AI 生成</span>', foot = '';
    if (!past) {
      if (w.demo) foot = '<p class="ta">示範模式寫的小記不會讓' + esc(c.name) + '記得：接上 AI 之後再醒來一次就可以。</p>';
      else { var kept = D.remembered(d.cid, d.id); foot = '<button type="button" class="dr-inl" data-t="keep" data-id="'+esc(d.id)+'" data-wake="'+esc(String(w.at))+'" data-had="'+(kept?'1':'0')+'">' + (kept ? '✓ 已授權這筆夢境片段（點一下取消）' : '讓' + esc(c.name) + '在聊天裡隱約記得這個夢') + '</button>'; }
    }
    return '<div class="dr-wake' + (past ? ' past' : '') + '"><span class="dr-glyph">' + svg(IC.sun) + '</span><b>' + esc(w.title || '醒來後的小記') + '</b>' +
      '<small>' + chip + (past ? '上次醒來・' + fmt(w.at) : fmt(w.at) + ' 醒來') + '</small>' + para(w.text) +
      (w.ta ? '<p class="ta">' + esc(c.name) + '隱約記得的：「' + esc(w.ta) + '」</p>' : '') + foot + '</div>';
  }
  function chatBar(d) {
    if (!d || !D.linked(d)) return '';
    if (d.woke) return '<div class="dr-acts">' +
      '<button type="button" class="dr-ghost" data-t="resume">' + svg(IC.moon) + '回到夢裡</button>' +
      '<button type="button" class="dr-btn" data-t="totheater">' + svg(IC.book) + '轉成番外</button></div>';
    return '<form class="dr-input" id="drform"><textarea id="drmsg" rows="1" maxlength="800" placeholder="在夢裡說點什麼，動作寫在（）裡"></textarea>' +
      '<button type="submit" class="dr-send" aria-label="送出">' + svg(IC.send) + '</button></form>';
  }
  function toBottom() { setTimeout(function () { view.scrollTop = view.scrollHeight; }, 20); }

  // ---------- 抽屜 ----------
  function sheet(html, onClick) {
    if(sharingReview && html.indexOf('data-dream-sharing')<0)closeSheet();
    sheetWrap.innerHTML = '<div class="dr-scrim" data-s="x"></div><div class="dr-sheet" role="dialog" aria-modal="true"><div class="dr-grab"></div>' + html + '</div>';
    sheetWrap.hidden = false;
    sheetWrap.onclick = function (e) { var b = e.target.closest('[data-s]'); if (!b) return; var a = b.getAttribute('data-s'); if ((a === 'append-trip' || a === 'stop-sharing') && !e.isTrusted) return; if (a === 'x') { closeSheet(); return; } onClick(a, b); };
  }
  var sharingReview=null;
  function sharingLink(attr) {
    if (!window.top || window.top===window || !D.grantStatus) return '';
    return '<button type="button" class="dr-row" '+attr+'="sharing">'+svg(IC.mark)+
      '<span><b>夢境分享管理</b><small>查看主線可以讀取的片段與期限，或停止分享</small></span></button>';
  }
  function manageSharing(line){
    if (!ownerOK() || busy || document.hidden)return;
    closeSheet();
    var ctx={owner:ownerOK,alive:function(){return sharingReview===ctx;},request:api,
      origin:line?{id:line.id,at:line.at}:undefined,
      close:closeSheet,sheet:sheet,escape:esc,toast:toast,refresh:function(){if(ownerOK()&&ready)render(false);}};
    sharingReview=ctx;
    sheet('<h2 data-dream-sharing>夢境分享管理</h2><p role="status">正在開啟…</p><button type="button" class="dr-ghost" style="min-height:56px" data-s="x">關閉</button>',function(){});
    import('./dream-sharing.mjs').then(function(m){
      if(!ctx.alive())return;
      if(!ownerOK()||document.hidden){closeSheet();return;}
      m.openSharing(ctx);
    }).catch(function(){
      if(!ctx.alive())return;
      closeSheet();toast('暫時無法開啟分享管理，請重新開啟夢境後再試。',4200);
    });
  }
  function closeSheet() {
    var ctx=sharingReview;
    sharingReview=null;
    if(ctx && ctx.dispose)ctx.dispose();
    sheetWrap.innerHTML = ''; sheetWrap.hidden = true; sheetWrap.onclick = null;
  }

  // ---------- 動作 ----------
  var busy = false;
  function setBusy(on, title, sub) {
    busy = on; busyEl.hidden = !on;
    if (on) { document.getElementById('drbusyt').textContent = title || '正在入夢…'; document.getElementById('drbusyp').textContent = sub || '請先不要離開這一頁。'; }
  }
  // 夢裡的回覆不擋整個畫面：顯示「TA 正在想…」
  function typing(on, d) {
    var old = view.querySelector('.dr-typing'); if (old) old.remove();
    if (on) { view.firstChild.insertAdjacentHTML('beforeend', '<div class="dr-msg ta dr-typing">' + avatar(charFor(d), 'dr-av xs') + '<span class="dr-bub"><i class="dr-dots"><b></b><b></b><b></b></i></span></div>'); stopBtn(true); toBottom(); }
  }
  function errMsg(e) {
    var m = e && e.message ? String(e.message) : '';
    if (m === 'offline') return '請從餘溫主畫面打開夢境';
    return m ? '沒接上：' + m.slice(0, 80) : '沒接上，請再試一次';
  }
  function pickChar(id) {
    var f = S.f;
    if (f.cid !== id) { f.cid = id; f.ideas = []; if (f.tpl && tplOf(f.tpl) && tplOf(f.tpl).rom) f.tpl = ''; }
    render(); prep(id).then(function () { if (S.view === 'new') render(); });
  }
  function useTpl(id) {
    var f = S.f, c = charOf(f.cid), t = tplOf(id);
    f.tpl = id;
    if (t) { f.name = t.n; f.desc = t.desc; f.me = t.me[0]; f.ta = t.ta; f.open = t.open; f.style = t.style; }
    else { f.name = ''; f.desc = ''; f.me = ''; f.ta = ''; f.open = ''; f.style = 'warm'; }
    if (styleOf(f.style).rom && !romOK(c)) f.style = 'warm';
    f.step = 3; render(true); view.scrollTop = 0;
    if (!t) setTimeout(function () { var i = document.getElementById('drname'); if (i) i.focus(); }, 60);
  }
  function useIdea(i) {
    var f = S.f, x = f.ideas[i]; if (!x) return;
    f.tpl = 'ai'; f.name = x.name; f.desc = x.desc; f.me = x.me; f.ta = x.ta; f.open = x.open;
    f.style = STYLES.some(function (s) { return s.id === x.style && (!s.rom || romOK(charOf(f.cid))); }) ? x.style : 'warm';
    f.step = 3; render(true); view.scrollTop = 0;
  }
  // 讓 AI 想三個世界
  var DEMO_IDEAS = [
    { name: '雨停之前的旅館', desc: '一座只在下雨時才出現的旅館，住進來的人會忘記自己是誰。', me: '剛住進來的旅人', ta: '旅館的夜班櫃檯', open: '你推開門，櫃檯後的人抬起頭：「這次你記得多少？」', style: 'mystery' },
    { name: '海邊的郵局', desc: '小鎮唯一的郵局，專門寄送寄不出去的信。', me: '來寄信的人', ta: '郵局唯一的郵差', open: '你把一封沒寫地址的信放上櫃檯，郵差看了很久。', style: 'warm' },
    { name: '最後一班列車', desc: '午夜的列車開往不存在的車站，車上的乘客都在找一樣東西。', me: '睡過站的乘客', ta: '列車上的查票員', open: '列車晃了一下，你醒來時，對面的位子坐著一個人在看你。', style: 'adventure' }
  ];
  function ideas() {
    if (busy) return;
    var c = charOf(S.f.cid); if (!c) return;
    setBusy(true, '正在替你們想三個世界…', '大約要等十幾秒。');
    prep(c.id).then(function () {
      var rt = rateFor(c), rom = rt.rom;
      if (aiFor(c.id).mode === 'demo') return DEMO_IDEAS.slice();
      var sys = ['【分級】\n' + rateLines(rt, c),
        '你是「餘溫」App 夢境功能的企劃，替使用者和角色想 IF 線／AU（平行世界）的點子：要能讓兩個人一句一句演下去的開場。',
        '【角色】\n' + profile(c, 2200),
        '【輸出】只輸出 JSON 陣列，剛好三個物件，不要其他文字：[{"name":"世界名稱（12 字內）","desc":"世界設定（70 字內）","me":"使用者在這個世界的身分（20 字內）","ta":"' + c.name + '在這個世界的身分（24 字內）","open":"開場情境（60 字內）","style":"warm|daily|adventure|mystery|bitter|funny' + (rom ? '|sweet' : '') + ' 選一個"}]。',
        '三個要彼此很不一樣，貼合' + c.name + '的個性、職業和背景；不要直接用校園、現代、古風、末日、賽博、西幻、職場這些老套的設定。繁體中文。'].join('\n\n');
      return callAI(sys, '替我和' + c.name + '想三個夢境世界。', 'daily', 1400, null, c.id).then(function (r) { return parseIdeas(r.text); });
    }).then(function (list) {
      if (!list.length) throw new Error('AI 想的格式不對，請再試一次');
      S.f.ideas = list.slice(0, 3); render(); setTimeout(function () { var el = document.getElementById('drideas'); if (el) el.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 40);
      if (aiFor(c.id).mode === 'demo') toast('示範模式：這是內建的三個點子');
    }, function (e) { toast(errMsg(e), 4200); }).then(function () { setBusy(false); });
  }
  function parseIdeas(t) {
    t = String(t || '').replace(/```[a-z]*|```/gi, '');
    var a = t.indexOf('['), b = t.lastIndexOf(']'), arr = null;
    if (a >= 0 && b > a) try { arr = JSON.parse(t.slice(a, b + 1)); } catch (e) { arr = null; }
    if (!Array.isArray(arr)) { arr = []; (t.match(/\{[^{}]+\}/g) || []).forEach(function (s) { try { arr.push(JSON.parse(s)); } catch (e) { /* 略過 */ } }); }
    var S2 = function (v, n) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n); };
    return arr.filter(function (x) { return x && x.name && (x.desc || x.open); }).map(function (x) {
      return { name: S2(x.name, 24), desc: S2(x.desc, 200), me: S2(x.me, 60) || '你自己', ta: S2(x.ta, 80), open: S2(x.open, 200), style: S2(x.style, 12) };
    });
  }
  function readForm() {
    var g = function (id) { var el = document.getElementById(id); return el ? String(el.value || '').trim() : null; };
    var f = S.f, v;
    if ((v = g('drname')) !== null) f.name = v;
    if ((v = g('drdesc')) !== null) f.desc = v;
    if ((v = g('drme')) !== null) f.me = v;
    if ((v = g('drta')) !== null) f.ta = v;
    if ((v = g('dropen')) !== null) f.open = v;
  }
  function start() {
    if (busy) return;
    readForm();
    var f = S.f, c = charOf(f.cid);
    if (!c) { toast('先選一位角色'); return; }
    if (!f.name) { toast('幫這個世界取個名字'); var n = document.getElementById('drname'); if (n) n.focus(); return; }
    if (!f.desc && !f.open) { toast('寫一點世界設定或開場情境'); var o = document.getElementById('drdesc'); if (o) o.focus(); return; }
    if (styleOf(f.style).rom && !romOK(c)) f.style = 'warm';
    var t = tplOf(f.tpl), now = Date.now();
    var d = { id: D.newId(), cid: c.id, cname: c.name, at: now, upd: now, len: f.len, demo: aiFor(c.id).mode === 'demo', level: rateFor(c).level,
      wall: t ? t.wall : ['abyss', 'vapor', 'gothic-live'][Math.floor(Math.random() * 3)], hue: t ? t.hue : '170,160,240',
      world: { tpl: f.tpl || 'custom', name: f.name.slice(0, 24), desc: f.desc.slice(0, 300), me: f.me.slice(0, 60), ta: f.ta.slice(0, 80), open: f.open.slice(0, 300), style: f.style },
      msgs: [], persona: pzOfForm(c) };
    if (!D.attach(d,c)) { toast('角色或存檔有變，請重新選擇角色。'); return; }
    var all = db(); all.dreams.unshift(d);
    if (!saved(D.save(all, d))) return;
    S.back = S.fc === c.id ? ['list', 'lines'] : ['list']; S.fc = c.id;
    S.cur = d.id; S.view = 'chat'; S.f = blankForm(); render(true);
    turn(d.id, '正在入夢…');
  }
  // 新的世界線一律記下人格的選擇（預設跟著聊天）；選的版本／槽不在了就跟著聊天
  function pzOfForm(c) {
    var f = S.f, vs = verLock(c) ? [] : versOf(c), so = slotsOf(c.id), sl = so ? so.slots : [];
    var v = vs.filter(function (x) { return x.id === f.pver; })[0], m = sl.filter(function (x) { return x.id === f.pmix; })[0];
    return { ver: v ? v.id : 'chat', verName: v ? v.name : '', mix: m ? m.id : f.pmix === 'none' ? 'none' : 'chat', mixName: m ? String(m.name || '') : '', at: Date.now() };
  }
  // 讓 TA 回一句（最後一句是你的、或夢剛開始）
  // /api/ai/design 回的是整段 JSON、沒有串流介面，所以收到後在前端一段一段打出來（最長約 2.5 秒）；
  // 等待中或打字中都可以按「停」：等待中＝真的中止送出去的請求（AbortController），不要這句；打字中＝停在已經出現的地方（完整的留在版本裡）
  var live = null;
  function newLive(done) {
    var ctl = null; try { ctl = typeof AbortController === 'function' ? new AbortController() : null; } catch (e) { ctl = null; }
    return { stop: false, timer: 0, ctl: ctl, signal: ctl ? ctl.signal : null, done: done };
  }
  function stopLive() {
    if (!live || live.stop) return;
    live.stop = true;
    try { if (live.ctl) live.ctl.abort(); } catch (e) { /* 略過 */ }
    live.done(true);
  }
  function streamIn(id, text, onEnd) {
    var bub = view.querySelector('.dr-msg.ta:last-of-type .dr-bub') || (function () { var l = view.querySelectorAll('.dr-msg.ta .dr-bub'); return l[l.length - 1]; })();
    var reduce = false; try { reduce = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { reduce = false; }
    if (!bub || reduce || text.length < 8) { onEnd(); return; }
    var n = 0, step = Math.max(2, Math.ceil(text.length / 80)), my = live;
    bub.classList.add('dr-streaming');
    my.done = function (cut) {
      if (my.timer) clearInterval(my.timer); my.timer = 0;
      if (cut && n < text.length) {
        var part = text.slice(0, n).replace(/\s+$/, '') + '……';
        edit(id, function (x) { var l = x.msgs[x.msgs.length - 1]; if (l && l.r === 'a' && l.t === text) { keepVersion(l, text); l.t = part; } });
        toast('停在這裡了；完整的那句可以點它「換回上一個回覆」', 2600);
      }
      onEnd();
    };
    my.timer = setInterval(function () {
      n = Math.min(text.length, n + step);
      bub.innerHTML = para(text.slice(0, n));
      view.scrollTop = view.scrollHeight;
      if (n >= text.length) my.done(false);
    }, 30);
  }
  function turn(id, label) {
    if (busy) return;
    var d = dreamOf(id); if (!d || !D.linked(d)) return;
    busy = true; typing(true, d);
    var my = live = newLive(function () { toast('停了，這句不要了；可以按「讓 TA 回這一句」再來', 2400); fin(); });
    if (label) toast(label, 1800);
    var ended = false;
    var fin = function () { if (ended) return; ended = true; stopBtn(false); busy = false; if (live === my) live = null; if (S.view === 'chat' && S.cur === id) { render(false); toBottom(); } else if (S.over) flushOver(); };
    reply(d, my.signal).then(function (r) {
      if (my.stop) return;   // 等待中按了停：這句不要了（請求已經中止）
      assertLine(d);
      if (!r.text) throw new Error('模型沒有寫出東西');
      var text = r.text.slice(0, 6000);
      var x = edit(id, function (y) { y.msgs.push({ id: D.newId('m_'), r: 'a', t: text, at: Date.now(), demo: r.demo ? true : undefined }); y.level = r.level || y.level; if (!r.demo) y.demo = false; });
      if (!x) { fin(); return; }   // 沒存成功：quotaSheet 已經照實說、給了匯出（匯出的檔案裡有這一句）
      if (r.cut) toast('這句寫到字數上限停了', 2400);
      if (S.view === 'chat' && S.cur === id) { render(false); stopBtn(true); toBottom(); streamIn(id, text, fin); } else fin();
    }).catch(function (e) { if (!my.stop) toast(errMsg(e), 4200); fin(); });
  }
  // 同一句的其他版本：alts（新→舊），alt＝上一個（舊版程式也讀得懂）
  function versionsOf(m) { var v = Array.isArray(m.alts) ? m.alts.slice() : []; if (m.alt && v.indexOf(m.alt) < 0) v.unshift(m.alt); return v; }
  function keepVersion(m, t) { var v = versionsOf(m).filter(function (x) { return x !== t; }); v.unshift(t); m.alts = v; m.alt = v[0]; }
  // 等待中、打字中在最後一句下面放「停」
  function stopBtn(on) {
    var old = document.getElementById('drstop'); if (old) old.remove();
    if (!on || !view.firstChild) return;
    Array.prototype.forEach.call(view.querySelectorAll('.dr-retry'), function (x) { x.remove(); });   // 打字中先收起「換一個回覆」
    view.firstChild.insertAdjacentHTML('beforeend', '<div class="dr-retry" id="drstop"><button type="button" class="dr-inl" data-t="stop" aria-label="停止這一句">■ 停</button></div>');
  }
  function send() {
    var ta = document.getElementById('drmsg'), t = ta ? String(ta.value || '').trim() : '';
    if (!t || busy) return;
    var d = edit(S.cur, function (x) { x.msgs.push({ id: D.newId('m_'), r: 'u', t: t.slice(0, 800), at: Date.now() }); });
    if (!d) return;
    ta.value = ''; render(false); toBottom();
    turn(d.id);
  }
  // 換一個回覆：舊的那句不先刪，存檔裡一直都在；新的回來才換上去，舊的變成「上一個版本」。
  // 等待中按「停」＝中止請求，什麼都不改；關掉夢境或頁面被收掉也一樣，舊的那句還在。
  function regen() {
    var d = dreamOf(S.cur); if (!d || busy) return;
    var last = d.msgs[d.msgs.length - 1]; if (!last || last.r !== 'a') return;
    if (versionsOf(last).length >= MAXV - 1) { toast('這句已經換過 ' + (MAXV - 1) + ' 次，每個版本都還留著；想再試，可以點上一句「從這句開一條分支」', 4200); return; }
    var id = d.id, mid = last.id, ask = JSON.parse(JSON.stringify(d));
    ask.msgs.pop();   // 只在記憶體裡拿掉，讓 TA 重新回你的上一句
    busy = true; S.regen = mid;
    render(false); toBottom(); typing(true, d);
    var ended = false;
    var fin = function () { if (ended) return; ended = true; stopBtn(false); busy = false; S.regen = null; if (live === my) live = null; if (S.view === 'chat' && S.cur === id) { render(false); toBottom(); } else if (S.over) flushOver(); };
    var my = live = newLive(function () { toast('停了，原本的回覆還在', 2200); fin(); });
    reply(ask, my.signal, d).then(function (r) {
      if (my.stop) return;
      assertLine(d);
      if (!r.text) throw new Error('模型沒有寫出東西');
      var text = r.text.slice(0, 6000);
      var x = edit(id, function (y) {
        var m = y.msgs[y.msgs.length - 1];
        if (!m || m.id !== mid || m.r !== 'a') throw new Error('這條世界線已變動');
        keepVersion(m, m.t); m.t = text; m.at = Date.now(); if (r.demo) m.demo = true; else delete m.demo;
        if (!r.demo) y.demo = false;
      });
      if (x) toast('換了一個回覆；不喜歡可以點那句換回來', 2600);
      fin();
    }).catch(function (e) { if (!my.stop) toast(errMsg(e) + '；原本的回覆還在', 4200); fin(); });
  }
  // 點一句：分支、從這裡重來、複製（最後一句 TA 的話還有「換回上一個回覆」）
  function msgMenu(i) {
    var d = dreamOf(S.cur); if (!d || busy) return;
    var m = d.msgs[i]; if (!m) return;
    var c = charFor(d), isLast = i === d.msgs.length - 1, vs = versionsOf(m);
    var h = '<h2>' + (m.r === 'u' ? '你說的這一句' : esc(c.name) + '的這一句') + '</h2><p class="dr-quote">' + esc(m.t.slice(0, 120)) + (m.t.length > 120 ? '…' : '') + '</p>' +
      '<button type="button" class="dr-row" data-s="branch">' + svg(IC.branch) + '<span><b>從這句開一條分支</b><small>另存一個新的夢，停在這一句；原本的夢不動</small></span></button>' +
      (!isLast && !d.woke ? '<button type="button" class="dr-row" data-s="rewind">' + svg(IC.redo) + '<span><b>從這句重來</b><small>刪掉後面的 ' + (d.msgs.length - i - 1) + ' 句，在這裡接著演</small></span></button>' : '') +
      (isLast && vs.length && !d.woke ? '<button type="button" class="dr-row" data-s="alt">' + svg(IC.redo) + '<span><b>換回上一個回覆</b><small>和現在這個互換' + (vs.length > 1 ? '・這句一共留著 ' + (vs.length + 1) + ' 個版本' : '') + '</small></span></button>' : '') +
      (isLast && vs.length > 1 && !d.woke ? '<button type="button" class="dr-row" data-s="vers">' + svg(IC.copy) + '<span><b>看這句的其他版本（' + vs.length + '）</b><small>挑一個換上來，現在這個也會留著</small></span></button>' : '') +
      '<button type="button" class="dr-row" data-s="copy">' + svg(IC.copy) + '<span><b>複製這一句</b></span></button>' +
      '<button type="button" class="dr-ghost" data-s="x">取消</button>';
    sheet(h, function (a) {
      if (a === 'branch') { closeSheet(); branch(d.id, i); }
      else if (a === 'rewind') { closeSheet(); rewind(d.id, i); }
      else if (a === 'alt') { closeSheet(); useVersion(d.id, m.id, 0); }
      else if (a === 'vers') versions(d.id, m.id);
      else if (a === 'copy') { closeSheet(); copyText(m.t); }
    });
  }
  // 把第 k 個其他版本換上來，現在這個放回版本裡（什麼都不丟）
  function useVersion(id, mid, k) {
    var x = edit(id, function (y) {
      var l = y.msgs[y.msgs.length - 1]; if (!l || l.id !== mid) return;
      var v = versionsOf(l), pick = v[k]; if (pick == null) return;
      v.splice(k, 1); v.unshift(l.t); l.t = pick; l.alts = v; l.alt = v[0];
    });
    if (x) { render(false); toBottom(); toast('換上來了'); }
  }
  function versions(id, mid) {
    var d = dreamOf(id), l = d && d.msgs[d.msgs.length - 1]; if (!l || l.id !== mid) { closeSheet(); return; }
    var v = versionsOf(l);
    sheet('<h2>這句的其他版本</h2><p>點一個換上來；現在這個會留在版本裡。</p>' +
      v.map(function (t, k) { return '<button type="button" class="dr-row" data-s="v" data-k="' + k + '">' + svg(IC.redo) + '<span><b>版本 ' + (k + 2) + '</b><small>' + esc(t.replace(/\s+/g, ' ').slice(0, 90)) + (t.length > 90 ? '…' : '') + '</small></span></button>'; }).join('') +
      '<button type="button" class="dr-ghost" data-s="x">關閉</button>', function (a, b) {
      if (a !== 'v') return;
      closeSheet(); useVersion(id, mid, +b.getAttribute('data-k'));
    });
  }
  function branch(id, i) {
    var all = db(), d = all.dreams.filter(function (x) { return x.id === id; })[0]; if (!d) return;
    if (!D.linked(d)) { toast('原角色已變動，這場夢只供回看。'); return; }
    var now = Date.now(), nd = JSON.parse(JSON.stringify(d));
    nd.id = D.newId(); nd.at = now; nd.upd = now; nd.msgs = nd.msgs.slice(0, i + 1); delete nd.woke;
    if (Array.isArray(nd.wakes)) { nd.wakes = nd.wakes.filter(function (w) { return (w.n || 0) <= i + 1; }); if (!nd.wakes.length) delete nd.wakes; }
    nd.from = { id: d.id, n: i + 1 };
    if (!D.attach(nd,charOf(d.cid))) { toast('角色已變動，請重新開啟這場夢。'); return; }
    // 這條線整理好的經歷／關係寫到分支點後面的句子：不帶進分支（原本那條的照樣留著）
    var mm = D.memoOf(d), late = [];
    if (mm.saga && mm.saga.upto > i + 1) { delete nd.saga; late.push('經歷'); }
    if (mm.rel && mm.rel.upto > i + 1) { delete nd.rel; late.push('關係'); }
    delete nd.mhist;
    var sibs = all.dreams.filter(function (x) { return x.from && x.from.id === d.id; }).length;
    nd.world.name = String(d.world.name || '平行世界').replace(/（分支 \d+）$/, '').slice(0, 18) + '（分支 ' + (sibs + 1) + '）';
    all.dreams.unshift(nd);
    if (!saved(D.save(all, nd))) return;
    S.cur = nd.id; render(true); toBottom();
    toast('開了一條新的分支：從第 ' + (i + 1) + ' 句接著演' + (late.length ? '；原本那條整理的' + late.join('和') + '寫到分支點後面，所以沒有帶過來（原本那條的還在）' : ''), late.length ? 4600 : 3000);
    if (nd.msgs[i].r === 'u') turn(nd.id);
  }
  function rewind(id, i) {
    var d = dreamOf(id); if (!d) return;
    var mm = D.memoOf(d), late = {}, ln = [];
    if (mm.saga && mm.saga.upto > i + 1) { late.saga = null; ln.push('經歷'); }
    if (mm.rel && mm.rel.upto > i + 1) { late.rel = null; ln.push('關係'); }
    sheet('<h2>從第 ' + (i + 1) + ' 句重來？</h2><p>後面的 ' + (d.msgs.length - i - 1) + ' 句會從這台裝置刪掉；' + CLOUD + '想留著原本的版本，可以改用「從這句開一條分支」。</p>' +
      (ln.length ? '<p>這條線整理好的' + ln.join('和') + '寫到後面的句子，重來之後會移到「之前的版本」（不刪，可以換回來），不再送給' + esc(charFor(d).name) + '。</p>' + histWarn(mm) : '') +
      '<button type="button" class="dr-btn" data-s="ok">從這裡重來</button><button type="button" class="dr-ghost" data-s="x">取消</button>', function (a) {
      if (a !== 'ok') return;
      closeSheet();
      var x = edit(id, function (y) { y.msgs = y.msgs.slice(0, i + 1); });
      if (!x) return;
      if (ln.length) { var r1 = D.setMemo(id, late); if (!saved(r1)) return; x = dreamOf(id) || x; }
      render(false); toBottom();
      if (x && x.msgs[i].r === 'u') turn(id); else toast('回到這一句了，接著說吧');
    });
  }
  function copyText(t) {
    var fb = function () { try { var ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); var ok = document.execCommand('copy'); ta.remove(); return ok; } catch (e) { return false; } };
    var done = function (ok) { toast(ok ? '複製了' : '這台裝置不讓複製，可以長按文字自己選取'); };
    try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(t).then(function () { done(true); }, function () { done(fb()); }); return; } } catch (e) { /* 改用舊方法 */ }
    done(fb());
  }
  // 選單
  function voyageHost() {
    try { return W.live && window.top && window.top.YWVoyage; } catch(e) { return null; }
  }
  function menu() {
    var d = dreamOf(S.cur); if (!d || busy) return;
    if (!D.linked(d)) return pastMenu(d);
    var c = charFor(d), all = db().dreams, kids = all.filter(function (x) { return x.from && x.from.id === d.id; }), parent = d.from ? all.filter(function (x) { return x.id === d.from.id; })[0] : null;
    var h = '<h2>' + esc(d.world.name || '平行世界') + '</h2><p>和' + esc(c.name) + '・' + d.msgs.length + ' 句・' + (d.woke ? '已經醒了' : '還在夢裡') + '</p>' +
      (!d.woke ? '<button type="button" class="dr-row" data-s="wake">' + svg(IC.sun) + '<span><b>醒來</b><small>結束這場夢，寫一段醒來後的小記</small></span></button>' : '') +
      '<button type="button" class="dr-row" data-s="theater">' + svg(IC.book) + '<span><b>轉成小劇場番外</b><small>把這場夢帶去小劇場，寫成一篇可以讀的番外</small></span></button>' +
      '<button type="button" class="dr-row" data-s="memo">' + svg(IC.mark) + '<span><b>這條線記得的事</b><small>經歷、你們在這條線的關係、TA 用哪個人格：只在這條線，不進主線的記憶</small></span></button>' +
      sharingLink('data-s') +
      '<button type="button" class="dr-row" data-s="wb">' + svg(IC.book) + '<span><b>世界書（這條線）</b><small>' + ((S.wbi[d.id] || {}).bound ? '綁了 ' + S.wbi[d.id].bound + ' 條；' : '') + '只帶綁了這條線的設定，主線聊天和別條線不會帶</small></span></button>' +
      (voyageHost() ? '<button type="button" class="dr-row" data-s="voyage">' + svg(IC.branch) + '<span><b>旅途手帳</b><small>走訪其他世界 · 收藏印章與布置小屋</small></span></button>' : '') +
      '<button type="button" class="dr-row" data-s="lines">' + svg(IC.branch) + '<span><b>換一條世界線</b><small>' + esc(c.name) + '一共有 ' + D.lines(d.cid, { v: 1, dreams: all, mem: {} }).count + ' 條；換過去這一條原封不動</small></span></button>' +
      '<button type="button" class="dr-row" data-s="len">' + svg(IC.pen) + '<span><b>TA 每次回多長：' + lenOf(d.len).n + '</b><small>' + LENS.map(function (l) { return l.n + '＝' + l.d; }).join('；') + '</small></span></button>' +
      (parent ? '<button type="button" class="dr-row" data-s="parent">' + svg(IC.branch) + '<span><b>回到原本的夢</b><small>' + esc(parent.world.name) + '</small></span></button>' : '') +
      (kids.length ? kids.map(function (k) { return '<button type="button" class="dr-row" data-s="kid" data-id="' + esc(k.id) + '">' + svg(IC.branch) + '<span><b>' + esc(k.world.name) + '</b><small>從第 ' + k.from.n + ' 句分出去・' + k.msgs.length + ' 句</small></span></button>'; }).join('') : '') +
      '<button type="button" class="dr-row" data-s="arc">' + svg(IC.box) + '<span><b>封存這個夢</b><small>從「我的夢」移到「封存的夢」：不會刪掉，隨時可以拿回來</small></span></button>' +
      '<button type="button" class="dr-row" data-s="export">' + svg(IC.down) + '<span><b>匯出 JSON</b><small>把所有的夢（含封存的）存成一個檔案</small></span></button>' +
      '<button type="button" class="dr-row danger" data-s="del">' + svg(IC.trash) + '<span><b>刪除這個夢</b></span></button>' +
      '<button type="button" class="dr-ghost" data-s="x">關閉</button>';
    sheet(h, function (a, b) {
      if (a === 'voyage') {
        closeSheet();
        if (!ownerOK() || !voyageHost()?.transfer(window,{line:d.id,cid:d.cid,created:d.at})) toast('請從餘溫主畫面重新開啟旅途手帳');
      } else if (a === 'sharing') manageSharing(d);
      else if (a === 'lines') { closeSheet(); linesSheet(); }
      else if (a === 'memo') memoSheet();
      else if (a === 'wb') wbSheet();
      else if (a === 'wake') wake();
      else if (a === 'theater') { closeSheet(); toTheater(); }
      else if (a === 'len') { var i = LENS.indexOf(lenOf(d.len)), nl = LENS[(i + 1) % LENS.length]; edit(d.id, function (x) { x.len = nl.id; }); menu(); toast('之後 TA 每次回「' + nl.n + '」：' + nl.d); }
      else if (a === 'parent') { closeSheet(); switchTo(parent.id); }
      else if (a === 'kid') { closeSheet(); switchTo(b.getAttribute('data-id')); }
      else if (a === 'arc') { closeSheet(); archiveIds([d.id], '封存了「' + (d.world.name || '平行世界') + '」：在「我的夢」最下面的「封存的夢」可以拿回來'); }
      else if (a === 'export') { closeSheet(); exportFile(); }
      else if (a === 'del') del(d);
    });
  }
  // 刪除的確認都照實說：夢跟著雲端存檔走，刪掉也會同步到雲端和其他裝置
  var CLOUD = '開著雲端存檔的話，下次同步時雲端和你其他裝置上的也會一起刪掉。';
  function del(d, arc) {
    sheet('<h2>刪除「' + esc(d.world.name) + '」？</h2><p>會從這台裝置刪掉這個夢' + (arc ? '' : '（從它分出去的分支會留著）') + '。' + CLOUD + '刪了就找不回來；想留一份，可以先「匯出 JSON」' + (arc ? '' : '，或改成「封存」') + '。</p>' +
      '<button type="button" class="dr-btn danger" data-s="ok">刪除</button>' +
      '<button type="button" class="dr-row" data-s="export">' + svg(IC.down) + '<span><b>先匯出 JSON</b><small>把所有的夢存成一個檔案</small></span></button>' +
      (arc ? '' : '<button type="button" class="dr-row" data-s="arc">' + svg(IC.box) + '<span><b>改成封存</b><small>不刪，移到「封存的夢」</small></span></button>') +
      '<button type="button" class="dr-ghost" data-s="x">取消</button>', function (a) {
      if (a === 'export') { exportFile(); return; }
      if (a === 'arc') { closeSheet(); archiveIds([d.id], '封存了，沒有刪：在「封存的夢」可以拿回來'); return; }
      if (a !== 'ok') return;
      closeSheet();
      if (arc) {
        var r0 = D.dropArchived(d.id);
        if (!r0.ok) { quotaSheet(r0); return; }
        render(true); toast('刪掉了');
        return;
      }
      var all = db(), target = all.dreams.find(function (x) { return x.id === d.id; });
      if (!target || target.at!==d.at || target.cid!==d.cid || lineState(target)!==lineState(d)) {
        toast('原夢境有變，請重新核對。'); return;
      }
      D.stageShare(all,target,false);
      all.dreams = all.dreams.filter(function (x) { return x!==target; });
      if (!saved(D.save(all))) return;
      D.changed(d.cid);
      S.cur = null; afterGone(d.cid); render(true); toast('刪掉了');
    });
  }
  // 醒來：寫「醒來後的小記」，可選讓 TA 隱約記得
  function wake() {
    var d = dreamOf(S.cur); if (!d || busy) return;
    if (!S.route[d.cid] && !S.asked[d.cid] && needRoute(charOf(d.cid))) { loadRoute(d.cid).then(wake); return; }   // 先問到 TA 用哪個模型（價格、示範照那個顯示）
    var c = charFor(d), demo = aiFor(d.cid).mode === 'demo', keep = false;
    if (d.msgs.length < 2) { closeSheet(); toast('再多演幾句再醒來吧'); return; }
    function body() {
      return '<h2>從夢裡醒來</h2><p>結束「' + esc(d.world.name) + '」：會寫一段醒來後的小記，之後還可以「回到夢裡」接著演（小記會留著）。</p>' +
        (demo ? '<div class="dr-info"><h3>' + svg(IC.info) + '示範模式</h3><p>小記是內建的示範文字，標「示範」，不會讓' + esc(c.name) + '在聊天裡記得。</p></div>'
          : '<button type="button" class="dr-row" data-s="keep" aria-pressed="' + keep + '"><span class="dr-check">' + (keep ? '✓' : '') + '</span><span><b>讓' + esc(c.name) + '隱約記得這個夢</b><small>14 天內可在主線使用這次的夢境片段。長期記憶關閉時暫停提供，可在夢境分享管理撤回。</small></span></button>' +
            costBox(lenOf('daily'), '寫小記算一句「' + lenOf('daily').n + '」的回覆。', c)) +
        '<button type="button" class="dr-btn" data-s="ok">' + svg(IC.sun) + '醒來</button><button type="button" class="dr-ghost" data-s="x">再睡一下</button>';
    }
    var onClick = function (a) {
      if (a === 'keep') { if (!demo) keep = !keep; sheet(body(), onClick); return; }
      if (a !== 'ok' || busy) return;
      closeSheet(); setBusy(true, '慢慢醒來…', '正在寫醒來後的小記。');
      wakeNote(d, c).then(function (n) {
        try { assertLine(d); } catch (err) { toast(err.message, 4200); return; }
        var k = keep && !n.demo;
        var x = edit(d.id, function (y,all) {
          if (y.woke) { (y.wakes = Array.isArray(y.wakes) ? y.wakes : []).push(pastOf(y.woke, y.msgs.length)); }   // 別的分頁已經醒過：那份留著
          y.woke = { at: Date.now(), title: n.title, text: n.text, ta: n.ta, keep: k, demo: n.demo ? true : undefined };
          return D.stageShare(all,y,k);
        });
        if (x) D.changed(x.cid);
        render(true); toBottom();
        if (x) toast(n.demo ? '醒了（示範小記）' : k ? '醒了，已授權這次的夢境片段。' : '醒了，小記存好了', 3000);
      }, function (e) { toast(errMsg(e), 4200); }).then(function () { setBusy(false); });
    };
    sheet(body(), onClick);
  }
  function wakeNote(d, c) {
    return prep(c.id).then(function () {
      assertLine(d);
      var rt = rateFor(c), w = d.world;
      if (aiFor(c.id).mode === 'demo') return { title: '醒來的時候', text: '你醒來的時候，窗外的天剛亮。夢裡的「' + w.name + '」還清楚得像真的：你是' + (w.me || '你自己') + '，' + c.name + '是' + (w.ta || '另一個樣子的 TA') + '。\n\n細節一點一點淡掉了，只剩下那句話還在耳邊。你想，等一下要不要跟 TA 說，你夢到 TA 了。', ta: '好像夢到一個很遠的地方，你也在。', demo: true };
      var sys = ['【分級】\n' + rateLines(rt, c),
        '你是「餘溫」App 夢境功能的記錄者：使用者剛從一場和' + c.name + '一起做的夢裡醒來，替使用者寫一段「醒來後的小記」。這場夢是 IF 線／平行世界，不是真的發生過的事。',
        '【夢的世界】' + w.name + '：' + (w.desc || '') + '\n使用者在夢裡是：' + (w.me || '自己') + '；' + c.name + '在夢裡是：' + (w.ta || '另一個身分的自己') +
          (D.memoOf(d).saga ? '\n【這條線之前的經歷（只在這條線）】' + D.memoOf(d).saga.text : ''),
        '【輸出格式】\n第一行：小記的標題（12 字以內，不加符號）\n空一行\n正文：120～220 字，用「你」寫使用者醒來後還記得的夢——夢裡發生了什麼、你們之間的某個瞬間、醒來後留下的感覺。像剛睡醒寫在床邊的筆記，有一點恍惚。\n空一行\n最後一行用「TA：」開頭：用' + c.name + '的第一人稱寫一句 TA 醒來後隱約記得的片段（30 字以內，模糊、不完整，照 TA 的說話方式）。\n不要 Markdown 符號。'].join('\n\n');
      return callAI(sys, '【這場夢的內容（由舊到新）】\n' + transcript(d, c) + '\n\n照格式寫醒來後的小記。', 'daily', 900, null, c.id).then(function (r) { return parseWake(r.text); });
    });
  }
  function parseWake(t) {
    t = cleanReply(t);
    var ta = '', m = /(?:^|\n)\s*(?:TA|ＴＡ)\s*[：:]\s*([^\n]+)\s*$/.exec(t);
    if (m) { ta = m[1].replace(/^[「『]|[」』]$/g, '').trim().slice(0, 60); t = t.slice(0, m.index).trim(); }
    var lines = t.split('\n'), first = (lines[0] || '').replace(/^#+\s*|^標題\s*[：:]\s*/g, '').replace(/^[《「『]|[》」』]$/g, '').trim();
    if (first && first.length <= 16 && lines.length > 1) return { title: first, text: lines.slice(1).join('\n').trim(), ta: ta };
    return { title: '醒來後的小記', text: t, ta: ta };
  }
  function pastOf(w, n) { return { at: w.at, title: w.title, text: w.text, ta: w.ta, demo: w.demo ? true : undefined, n: n, back: Date.now() }; }
  // 回到夢裡：先問；醒來後的小記不刪，變成「上次醒來」留在夢裡
  function resume() {
    var d = dreamOf(S.cur); if (!d || !d.woke || busy) return;
    var c = charFor(d), kept = D.remembered(d.cid, d.id);
    sheet('<h2>回到「' + esc(d.world.name || '平行世界') + '」？</h2><p>醒來後的小記「' + esc(d.woke.title || '醒來後的小記') + '」會留在夢裡（變成一段「上次醒來」的紀錄），不會刪掉。' +
      (kept ? '這次的授權仍會保留，可以到夢境分享管理撤回。' : '') + '回去之後可以接著演，想再醒來時會再寫一份新的小記。</p>' +
      '<button type="button" class="dr-btn" data-s="ok">' + svg(IC.moon) + '回到夢裡</button><button type="button" class="dr-ghost" data-s="x">取消</button>', function (a) {
      if (a !== 'ok') return;
      closeSheet();
      var x = edit(d.id, function (y) {
        if (!y.woke) return;
        (y.wakes = Array.isArray(y.wakes) ? y.wakes : []).push(pastOf(y.woke, y.msgs.length));
        delete y.woke;
      });
      if (!x) return;
      render(true); toBottom(); toast('又回到夢裡了；上次的小記留在夢裡');
    });
  }
  function toggleKeep(button) {
    var d = dreamOf(S.cur); if (!d || !d.woke) return;
    var c = charFor(d);
    if (d.woke.demo) { toast('示範模式寫的小記不會讓' + c.name + '記得', 2600); return; }
    var had=button.getAttribute('data-had')==='1';
    if (button.getAttribute('data-id')!==d.id || String(d.woke.at)!==button.getAttribute('data-wake') ||
        !D.linked(d) || had!==D.remembered(d.cid,d.id)) {
      toast('角色或分享設定已變動，請重新確認。'); render(false); return;
    }
    var enable=!had, output=D.setKeep(d,enable);
    if (output.error==='stale') { toast('角色或夢境已變動，請重新開啟。'); render(false); return; }
    if (!saved(output)) return;
    toast(enable ? '已授權夢境片段，可在夢境分享管理查看期限' : '已停止在主線提供這個夢的片段');
    render(false);
  }

  // ---------- 這條世界線記得的事：經歷、關係、人格（只在這條線） ----------
  // 存在這個夢上（D.setMemo／D.setPersona）：不寫進主線的記憶（memories）和關係，換到別條線也看不到。
  // 經歷可以自己寫，也可以按「讓 AI 整理」（使用者自己按、先說費用；示範模式不整理）；換掉的舊版本留在 mhist，可以換回來。
  function chipOf(x) { return x && x.by === 'user' ? '<span class="dr-tag own">作者設定</span>' : '<span class="dr-tag ai">AI 生成</span>'; }
  function memoCard(d, c) {
    var m = D.memoOf(d), pz = personaFor(d, c), need = aiFor(d.cid).mode === 'demo' ? 0 : needMemo(d, c);
    return '<button type="button" class="dr-memo" data-t="memo"><span class="dr-memo-h">' + svg(IC.mark) + '<b>這條線記得的事</b>' + (m.rel || m.saga ? chipOf(m.saga || m.rel) : '') + '</span>' +
      '<span class="dr-memo-r">' + (m.rel ? esc(m.rel.text) : m.saga ? esc(D.clip(m.saga.text, 46)) : '還沒有整理這條線的經歷和你們的關係') + '</span>' +
      '<small>' + (m.saga ? '經歷寫到第 ' + m.saga.upto + ' 句' : '經歷：還沒有') + '・' + esc(personaLine(pz)) + '</small>' +
      (need >= 6 ? '<span class="dr-memo-need">' + svg(IC.info) + '<span>前面有 ' + need + ' 句' + esc(c.name) + '回覆時已經看不到，也還沒整理進經歷：點這裡整理</span></span>' : '') + '</button>';
  }
  function memoBox(title, x, empty, upto) {
    return '<div class="dr-mbox"><div class="dr-mbox-h"><b>' + title + '</b>' + (x ? chipOf(x) : '') + '</div>' +
      (x ? '<p>' + esc(x.text) + '</p><small>' + (x.by === 'user' ? '你寫的' : 'AI 整理的') + (upto ? '・寫到第 ' + x.upto + ' 句' : '') + (x.at ? '・' + fmt(x.at) : '') + '</small>' : '<p class="dim">' + empty + '</p>') + '</div>';
  }
  function memoSheet() {
    var d = dreamOf(S.cur); if (!d || busy) return;
    var c = charFor(d), m = D.memoOf(d), pz = personaFor(d, c), demo = aiFor(d.cid).mode === 'demo', need = demo ? 0 : needMemo(d, c), hid = hiddenN(d, c);
    var h = '<h2>「' + esc(d.world.name || '平行世界') + '」記得的事</h2><p>只屬於這條世界線：不會寫進你們主線聊天的記憶和關係，換到' + esc(c.name) + '的別條世界線也看不到。每次回覆會一起送給' + esc(c.name) + '。</p>' +
      memoBox('經歷', m.saga, '還沒有。這條線有 ' + d.msgs.length + ' 句' + (hid ? '，' + esc(c.name) + '回覆時已經看不到前面 ' + hid + ' 句' : '') + '；整理一份經歷，前面發生的事' + esc(c.name) + '也會記得。', true) +
      memoBox('你們在這條線的關係', m.rel, '還沒有。可以寫一句你們在這條線現在是什麼關係、距離多近。', false) +
      (need >= 6 ? '<p class="dr-cut">' + svg(IC.info) + '<span><b>還有 ' + need + ' 句沒整理進經歷</b>' + esc(c.name) + '回覆時只看得到最近的一段，這幾句已經看不到了。</span></p>' : '') +
      (demo ? '<div class="dr-info"><h3>' + svg(IC.info) + '示範模式</h3><p>還沒有接上 AI，沒辦法讓 AI 整理；可以自己寫。</p><button type="button" class="dr-link" data-s="ai">打開 AI 服務</button></div>'
        : d.msgs.length < 2 ? '' : '<button type="button" class="dr-row" data-s="gen">' + svg(IC.spark) + '<span><b>讓 AI 整理經歷和關係</b><small>' + (m.saga ? '從第 ' + (m.saga.upto + 1) + ' 句接著整理，舊的那份會留著' : '從第 1 句開始整理') + '</small></span></button>') +
      '<button type="button" class="dr-row" data-s="edit">' + svg(IC.pen) + '<span><b>' + (m.saga || m.rel ? '自己改' : '自己寫') + '</b><small>經歷最多 ' + D.SAGA_MAX + ' 字、關係最多 ' + D.REL_MAX + ' 字</small></span></button>' +
      (m.hist.length ? '<button type="button" class="dr-row" data-s="hist">' + svg(IC.redo) + '<span><b>換回之前的版本（' + m.hist.length + '）</b><small>現在這份會留著，可以再換回來</small></span></button>' : '') +
      '<div class="dr-h"><b>這條線的' + esc(c.name) + '</b></div>' +
      '<button type="button" class="dr-row" data-s="pz">' + svg(IC.mask) + '<span><b>' + esc(c.name) + '用哪個人格</b><small>' + esc(personaLine(pz)) + '</small></span></button>' +
      '<button type="button" class="dr-ghost" data-s="x">關閉</button>';
    sheet(h, function (a) {
      if (a === 'gen') memoGen(d.id);
      else if (a === 'edit') memoEdit(d.id);
      else if (a === 'hist') memoHist(d.id);
      else if (a === 'pz') personaSheet(d.id, memoSheet);
      else if (a === 'ai') { closeSheet(); W.go('AI.html'); }
    });
  }
  // 存了之後最舊的那份會不會被拿掉：先照實說
  function histWarn(m) {
    if (!(m.saga || m.rel) || m.hist.length < D.MEMO_HIST) return '';
    var o = m.hist[m.hist.length - 1];
    return '<p class="dr-cut">' + svg(IC.info) + '<span><b>舊版本最多留 ' + D.MEMO_HIST + ' 份</b>這次存好後，最舊的那份（' + (o.at ? fmt(o.at) : '最早') + '）會被拿掉。想留著可以先「匯出 JSON」。</span></p>';
  }
  function memoDone(r, msg) {
    if (r && !r.ok && r.error === 'long') { toast((r.field === 'rel' ? '關係' : '經歷') + '最多 ' + r.max + ' 字，現在 ' + r.n + ' 字：刪掉一些再存', 3600); return false; }
    if (r && !r.ok && (r.error === 'gone' || r.error === 'parse')) { closeSheet(); toast('找不到這條世界線了，什麼都沒改', 3000); return false; }
    if (!saved(r)) return false;
    closeSheet(); render(false);
    toast(r.same ? '沒有變' : msg + (r.dropped ? '；最舊的一份舊版本拿掉了' : ''), 2800);
    return true;
  }
  function counter(id, n, max) { var el = document.getElementById(id); if (el) { el.textContent = n > max ? n + '／' + max + ' 字：超過了，存不進去' : n === max ? max + '／' + max + ' 字：到上限了' : n + '／' + max + ' 字'; el.className = 'dr-cnt' + (n > max ? ' over' : n === max ? ' full' : ''); } }
  function memoEdit(id) {
    var d = dreamOf(id); if (!d) { closeSheet(); return; }
    var c = charFor(d), m = D.memoOf(d), st = m.saga ? m.saga.text : '', rt = m.rel ? m.rel.text : '';
    sheet('<h2>自己寫這條線記得的事</h2><p>只在「' + esc(d.world.name || '平行世界') + '」這條線，' + esc(c.name) + '回覆時會看到。標「作者設定」。</p>' +
      '<div class="dr-h"><b>經歷</b><small class="dr-cnt" id="drsagan"></small></div><textarea class="dr-ta dr-ta-l" id="drsaga" placeholder="這條線到目前為止發生了什麼：重要的事、約定、還沒解決的事">' + esc(st) + '</textarea>' +
      '<div class="dr-h"><b>你們在這條線的關係</b><small class="dr-cnt" id="drreln"></small></div><textarea class="dr-ta dr-ta-s" id="drrel" placeholder="例如「剛認識的室友，還在互相試探」">' + esc(rt) + '</textarea>' +
      histWarn(m) +
      '<button type="button" class="dr-btn" data-s="ok">' + svg(IC.pen) + '存起來</button><button type="button" class="dr-ghost" data-s="x">取消</button>', function (a) {
      if (a !== 'ok') return;
      var g = function (k) { var el = document.getElementById(k); return el ? String(el.value || '').trim() : ''; };
      var x = dreamOf(id); if (!x) { closeSheet(); toast('找不到這條世界線了'); return; }
      var mm = D.memoOf(x), ns = g('drsaga'), nr = g('drrel');
      // 字沒改的那一欄：照原本的（整理到第幾句、誰寫的都不變）
      var patch = {};
      if (ns !== (mm.saga ? mm.saga.text : '')) patch.saga = ns ? { text: ns, upto: x.msgs.length, by: 'user' } : null;
      if (nr !== (mm.rel ? mm.rel.text : '')) patch.rel = nr ? { text: nr, upto: x.msgs.length, by: 'user' } : null;
      memoDone(D.setMemo(id, patch), '存好了：只在這條線');
    });
    counter('drsagan', st.length, D.SAGA_MAX); counter('drreln', rt.length, D.REL_MAX);
  }
  function memoHist(id) {
    var d = dreamOf(id); if (!d) { closeSheet(); return; }
    var m = D.memoOf(d);
    sheet('<h2>之前的版本</h2><p>點一份換上來；現在這份會放回這裡，不會不見。</p>' +
      m.hist.map(function (x, k) {
        return '<button type="button" class="dr-row" data-s="v" data-k="' + k + '">' + svg(IC.redo) + '<span><b>' + (x.at ? fmt(x.at) + ' 之前' : '舊版本') + (x.saga ? '・' + (x.saga.by === 'user' ? '你寫的' : 'AI 整理的') : '') + '</b><small>' +
          esc(x.rel ? '關係：' + D.clip(x.rel.text, 40) : '') + (x.rel && x.saga ? '　' : '') + esc(x.saga ? '經歷：' + D.clip(x.saga.text, 60) : '') + '</small></span></button>';
      }).join('') + '<button type="button" class="dr-ghost" data-s="x">關閉</button>', function (a, b) {
      if (a !== 'v') return;
      var r = D.undoMemo(id, +b.getAttribute('data-k'));
      memoDone(r, '換回來了；剛剛那份留在之前的版本裡');
    });
  }
  // 讓 AI 整理：先說費用（跟醒來的小記一樣算一句「短」的回覆），確認了才送
  var SUM_IN = 12000;   // 一次最多送幾個字的對話去整理（太長就分幾次，每次接著上次整理到的地方）
  function memoChunk(d, c, from) {
    var out = [], len = 0, i = from;
    for (; i < d.msgs.length; i++) { var t = tline(d.msgs[i], c); if (out.length && len + t.length + 2 > SUM_IN) break; out.push(t.length > SUM_IN ? t.slice(0, SUM_IN) + '…' : t); len += t.length + 2; }
    return { text: out.join('\n\n'), to: i };
  }
  function memoGen(id) {
    var d = dreamOf(id); if (!d || busy) return;
    if (!S.route[d.cid] && !S.asked[d.cid] && needRoute(charOf(d.cid))) { loadRoute(d.cid).then(function () { memoGen(id); }); return; }
    var c = charFor(d), m = D.memoOf(d);
    if (aiFor(d.cid).mode === 'demo') { memoSheet(); return; }
    var from = m.saga ? Math.min(m.saga.upto, d.msgs.length) : 0, ch = memoChunk(d, c, from);
    if (from >= d.msgs.length) { toast('經歷已經整理到最新的一句了；想重寫可以「自己改」', 3200); return; }
    sheet('<h2>讓 AI 整理這條線？</h2><p>會把' + (m.saga ? '之前整理好的經歷，加上第 ' + (from + 1) + '～' + ch.to + ' 句' : '第 1～' + ch.to + ' 句') + '的對話送給模型，寫成新的「經歷」和「關係」（標「AI 生成」）。' +
      (ch.to < d.msgs.length ? '這條線很長，這次先整理到第 ' + ch.to + ' 句，之後可以再接著整理。' : '') + (m.saga || m.rel ? '現在這份會留在「之前的版本」，可以換回來。' : '') + '</p>' +
      histWarn(m) + costBox(lenOf('daily'), '整理一次算一句「' + lenOf('daily').n + '」的回覆。', c) +
      '<button type="button" class="dr-btn" data-s="ok">' + svg(IC.spark) + '整理</button><button type="button" class="dr-ghost" data-s="x">取消</button>', function (a) {
      if (a !== 'ok' || busy) return;
      closeSheet(); setBusy(true, '正在整理這條線…', '大約要等十幾秒。');
      memoAsk(d, c, m, from, ch).then(function (x) {
        setBusy(false);
        try { assertLine(d); } catch (err) { toast(err.message, 4200); return; }
        var r = D.setMemo(id, { saga: { text: x.saga, upto: ch.to, by: 'ai' }, rel: x.rel ? { text: x.rel, upto: ch.to, by: 'ai' } : (m.rel ? { text: m.rel.text, upto: m.rel.upto, by: m.rel.by } : null) });
        if (memoDone(r, '整理好了：寫到第 ' + ch.to + ' 句' + (x.clip ? '（AI 寫得太長，只留了前面 ' + x.clip + '）' : ''))) memoSheet();
      }, function (e) { setBusy(false); toast(errMsg(e) + '；什麼都沒改', 4200); });
    });
  }
  function memoAsk(d, c, m, from, ch) {
    return prep(c.id).then(function () {
      assertLine(d);
      var rt = rateFor(c), w = d.world;
      var sys = ['【分級】\n' + rateLines(rt, c),
        '你是「餘溫」App 夢境功能的記錄者：替使用者整理一條世界線（和' + c.name + '一起演的 IF 線／平行世界）到目前為止的經歷。這條線不是' + c.name + '和使用者主線裡真的發生的事，整理的內容也只用在這條線。',
        '【這條世界線】' + (w.name || '平行世界') + '：' + D.clip(w.desc || '', 300) + '\n使用者在這條線是：' + (w.me || '自己') + '；' + c.name + '在這條線是：' + (w.ta || '另一個身分的自己'),
        '【輸出格式】只輸出兩段，不要 Markdown：\n經歷：250～450 字，照時間順序寫這條線到目前為止真的發生過的重要事件、約定、伏筆和還沒解決的事。用「你」稱呼使用者，用「' + c.name + '」或「TA」稱呼角色，不用「他」「她」。只寫對話裡真的發生的，不要編新的情節。\n關係：一句話（60 字以內），寫你們在這條線現在的關係和距離感。'].join('\n\n');
      var prompt = (m.saga ? '【之前整理好的經歷（到第 ' + m.saga.upto + ' 句）】\n' + m.saga.text + '\n\n' : '') + (m.rel ? '【之前寫的關係】' + m.rel.text + '\n\n' : '') +
        '【接下來的對話（第 ' + (from + 1) + '～' + ch.to + ' 句，由舊到新）】\n' + ch.text + '\n\n' + (m.saga ? '把之前的經歷和接下來的對話合在一起，' : '') + '照格式寫「經歷」和「關係」。';
      return callAI(sys, prompt, 'daily', 1200, null, c.id).then(function (r) { return parseMemo(r.text); });
    });
  }
  function parseMemo(t) {
    t = cleanReply(t).replace(/\*\*/g, '');
    var a = /(?:^|\n)\s*經歷\s*[：:]\s*([\s\S]*?)(?=\n\s*關係\s*[：:]|$)/.exec(t), b = /(?:^|\n)\s*關係\s*[：:]\s*([^\n]+)/.exec(t);
    var saga = a ? a[1].trim() : '', rel = b ? b[1].trim().replace(/^[「『]|[」』]$/g, '') : '', clip = '';
    if (!saga) throw new Error('AI 寫的格式不對，請再試一次');
    if (saga.length > D.SAGA_MAX) { saga = saga.slice(0, D.SAGA_MAX - 1) + '…'; clip = D.SAGA_MAX + ' 字'; }
    if (rel.length > D.REL_MAX) { rel = rel.slice(0, D.REL_MAX - 1) + '…'; clip = clip || D.REL_MAX + ' 字'; }
    return { saga: saga, rel: rel, clip: clip };
  }
  // 這條線的 TA 用哪個人格：性格版本（人設文字）＋人格調配（表現的調味）。只讀，不改角色和人格調配本身
  function personaSheet(id, backTo) {
    var d = dreamOf(id); if (!d) { closeSheet(); return; }
    var c = charFor(d), live = charOf(d.cid), p = D.memoOf(d).persona, pz = personaFor(d, c), vs = live ? versOf(live) : [], so = slotsOf(d.cid);
    var row = function (s, on, title, sub, extra) { return '<button type="button" class="dr-row dr-pick" data-s="' + s + '"' + (extra || '') + ' aria-pressed="' + on + '"><span class="dr-check">' + (on ? '✓' : '') + '</span><span><b>' + title + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span></button>'; };
    var cur = vs.filter(function (v) { return v.act; })[0];
    var h = '<h2>這條線的' + esc(c.name) + '用哪個人格</h2><p>只影響「' + esc(d.world.name || '平行世界') + '」這條線；聊天和別條世界線照舊。這裡只是讀' + esc(c.name) + '的性格版本和人格調配，不會改它們。</p>';
    h += '<div class="dr-h"><b>性格版本</b><span>人設的文字用哪一版</span></div>';
    if (!live) h += '<p class="dr-note">角色列表裡已經沒有' + esc(c.name) + '，讀不到性格版本。</p>';
    else if (verLock(live)) h += '<p class="dr-note">' + esc(c.name) + '有校園鎖：換性格版本會改變內容分級，所以夢裡只用聊天現在的版本' + (cur ? '（「' + esc(cur.name) + '」）' : '') + '。</p>';
    else if (!vs.length) h += '<p class="dr-note">' + esc(c.name) + '只有一個版本。到角色設定的「性格版本」多存幾套人設，就能讓這條線用不一樣的' + esc(c.name) + '。</p>';
    else {
      h += row('ver', p.ver === 'chat' || pz.ver.gone, '跟著聊天', '現在是「' + esc(cur ? cur.name : '') + '」；聊天換了版本，這條線也跟著換', ' data-id="chat"');
      h += vs.map(function (v) { return row('ver', p.ver === v.id && !pz.ver.gone, esc(v.name), (v.act ? '聊天現在用的這一版・' : '') + (v.look && v.look !== c.name ? '這一版叫「' + esc(v.look) + '」・' : '') + '固定用這一版', ' data-id="' + esc(v.id) + '"'); }).join('');
      if (pz.ver.gone) h += '<p class="dr-note">這條線原本選的「' + esc(pz.ver.want || '那個版本') + '」已經不在了，先跟著聊天。</p>';
    }
    h += '<div class="dr-h"><b>人格調配</b><span>說話和表現的調味</span></div>';
    if (!so) h += '<p class="dr-note">讀不到人格調配（請從餘溫主畫面打開夢境）。</p>';
    else {
      var act = so.slots.filter(function (s) { return s.id === so.active; })[0];
      h += row('mix', p.mix === 'chat', '跟著聊天', act ? '現在用「' + esc(act.name) + '」' : '聊天現在沒有啟用人格調配', ' data-id="chat"');
      h += row('mix', p.mix === 'none' || pz.mix.gone, '不用人格調配', '只照' + esc(c.name) + '的人設' + (p.set ? '' : '（這條線以前就是這樣）'), ' data-id="none"');
      h += so.slots.map(function (s) { return row('mix', p.mix === s.id, esc(s.name || '人格調配'), s.id === so.active ? '聊天現在用的・固定用這一份' : '固定用這一份', ' data-id="' + esc(s.id) + '"'); }).join('');
      if (pz.mix.gone) h += '<p class="dr-note">這條線原本選的「' + esc(pz.mix.want || '那一份') + '」已經不在了，先不帶人格調配。</p>';
      if (!so.slots.length && live) h += '<button type="button" class="dr-row" data-s="studio">' + svg(IC.mask) + '<span><b>打開人格調配</b><small>' + esc(c.name) + '還沒有人格調配：調好之後回來這裡選</small></span></button>';
    }
    h += '<button type="button" class="dr-ghost" data-s="' + (backTo ? 'back' : 'x') + '">' + (backTo ? '回上一頁' : '完成') + '</button>';
    sheet(h, function (a, b) {
      if (a === 'back') { if (backTo) backTo(); else closeSheet(); return; }
      if (a === 'studio') {   // 疊在夢境上面調，收起來就回到這張單子，剛調好的那一瓶已經在上面
        document.addEventListener('wos:nest-closed', function () { if (dreamOf(id)) personaSheet(id, backTo); }, { once: true });
        W.openNested('Persona', '#c=' + encodeURIComponent(d.cid)); return;
      }
      if (a !== 'ver' && a !== 'mix') return;
      var v = b.getAttribute('data-id'), np = { ver: p.ver, verName: p.verName, mix: p.mix, mixName: p.mixName };
      if (a === 'ver') { var pv = vs.filter(function (x) { return x.id === v; })[0]; np.ver = v; np.verName = pv ? pv.name : ''; }
      else { var ps = so && so.slots.filter(function (x) { return x.id === v; })[0]; np.mix = v; np.mixName = ps ? String(ps.name || '') : ''; }
      var r = D.setPersona(id, np);
      if (!r.ok && r.error === 'gone') { closeSheet(); toast('找不到這條世界線了'); return; }
      if (!saved(r)) return;
      render(false); personaSheet(id, backTo);
      toast('這條線的' + c.name + '：' + personaLine(personaFor(dreamOf(id), c)), 2800);
    });
  }

  // ---------- 世界線：換一條、開一條新的 ----------
  // 換到另一條：只是打開另一個夢，記一下「上次在這條」（D.mark 只寫 seen，不改 upd、不動任何一句）。
  // seen 存不進去（例如空間滿了）也照樣打開：什麼資料都沒少，只是下次清單不會標「上次在這裡」，所以這裡不跳存檔提示。
  function enter(id) { var d = dreamOf(id); if (!d) return null; S.cur = id; S.fc = D.linked(d)?d.cid:''; if(S.fc)D.mark(id); return d; }
  function switchTo(id) {
    if (busy) return;
    var d = enter(id); if (!d) { toast('找不到這條世界線了'); render(false); return; }
    render(true); toBottom();
    if (!D.linked(d)) return;
    toast('換到「' + (d.world.name || '平行世界') + '」');
    loadRoute(d.cid).then(function () { if (S.view === 'chat' && S.cur === id && !busy) render(false); });
  }
  function newFor(cid) {
    if (!charOf(cid)) { toast('角色列表裡已經沒有這位角色'); return; }
    S.f = blankForm(); S.f.len = defLen(); S.f.cid = cid; S.f.step = 2; S.f.lock = true;
    go('new');
    prep(cid).then(function () { if (S.view === 'new') render(); });
  }
  // 這一條刪掉或封存了：TA 還有別條就回到 TA 的世界線，沒有就回「我的夢」
  function afterGone(cid) {
    if (cid && S.fc === cid && D.lines(cid).count) { S.view = 'lines'; S.back = ['list']; }
    else { S.view = 'list'; S.back = []; }
  }
  // 夢裡「換一條世界線」：TA 的每一條（現在這條標出來）＋開一條新的
  function linesSheet() {
    var d = dreamOf(S.cur); if (!d || busy) return;
    var c = charFor(d), L = D.lines(d.cid);
    var h = '<h2>' + esc(c.name) + '的世界線</h2><p>換到另一條，這一條的對話原封不動留著；每一條各自記自己發生的事。</p>' +
      L.lines.map(function (l) {
        var on = l.id === d.id;
        return '<button type="button" class="dr-row dr-line' + (on ? ' on' : '') + '" data-s="' + (on ? 'x' : 'go') + '" data-id="' + esc(l.id) + '"' + (l.depth ? ' style="--dep:' + Math.min(2, l.depth) + '"' : '') + (on ? ' aria-current="true"' : '') + '>' + glyph(l.tpl) +
          '<span><b>' + esc(l.name) + '</b><small>' + (l.kind ? esc(l.kind) + '・' : '') + l.n + ' 句・' + fmt(l.upd) + (l.from ? '・分支' : '') + (on ? '・現在這條' : '') + '</small></span></button>';
      }).join('') +
      (charOf(d.cid) ? '<button type="button" class="dr-row" data-s="new">' + svg(IC.plus) + '<span><b>開一條新的世界線</b><small>選另一個世界從頭開始；現在這條留著</small></span></button>' : '') +
      '<button type="button" class="dr-row" data-s="all">' + svg(IC.moon) + '<span><b>看' + esc(c.name) + '的所有世界線</b><small>' + L.count + ' 條' + (L.archived ? '・另有 ' + L.archived + ' 條封存' : '') + '</small></span></button>' +
      '<button type="button" class="dr-ghost" data-s="x">關閉</button>';
    sheet(h, function (a, b) {
      if (a === 'go') { closeSheet(); switchTo(b.getAttribute('data-id')); }
      else if (a === 'new') { closeSheet(); newFor(d.cid); }
      else if (a === 'all') { closeSheet(); S.fc = d.cid; go('lines'); }
    });
  }

  // ---------- 存檔：超過建議上限、空間滿了、匯出、封存 ----------
  function flushOver() {
    if (!S.over || busy || sheetWrap.firstChild || !ready) return;
    var r = S.over; S.over = null;
    if (S.snooze[r.over]) return;
    var st = D.status(); if (!st.over) return;   // 已經整理好了
    overSheet(st);
  }
  function overSheet(st) {
    var n = archN(st);
    var t = st.over === 'dreams'
      ? '現在一共有 ' + st.count + ' 個夢，超過建議的 ' + D.MAXD + ' 個。每一個都還在，沒有刪掉任何一個。夢越多，這台裝置的存檔越大，雲端存檔也會變慢。'
      : '「' + esc(longName(st.long)) + '」已經有 ' + st.long.n + ' 句，超過建議的 ' + D.MAXM + ' 句。每一句都還在，沒有刪掉；TA 回覆時看的是最近的一段。很長的夢會讓存檔變大。';
    sheet('<h2>夢存得有點多了</h2><p>' + t + '你可以：</p>' +
      '<button type="button" class="dr-row" data-s="export">' + svg(IC.down) + '<span><b>匯出 JSON</b><small>把所有的夢（含封存的）存成一個檔案，放在你自己的裝置上</small></span></button>' +
      (n ? '<button type="button" class="dr-row" data-s="tidy">' + svg(IC.box) + '<span><b>封存舊的夢</b><small>把最久沒動的 ' + n + ' 個夢移到「封存的夢」：不會刪掉，隨時可以拿回來</small></span></button>' : '') +
      '<button type="button" class="dr-ghost" data-s="later">之後再說</button>', function (a) {
      if (a === 'export') { exportFile(); return; }
      if (a === 'tidy') { closeSheet(); tidy(); return; }
      if (a === 'later') { S.snooze[st.over] = true; closeSheet(); render(false); }
    });
  }
  function quotaSheet(r) {
    var why = r.error === 'newer' ? ['這份夢境存檔是新版 App 寫的', '為了不蓋掉它，這次的變更沒有存。請更新餘溫（重新整理或重新打開 App）。']
      : r.error === 'read' ? ['讀不到這台裝置的夢境存檔', '為了不蓋掉原本的夢，這次的變更沒有存。重新打開夢境再試一次。']
      : r.quota ? ['這台裝置的存檔空間滿了', '剛剛的變更沒有存起來，但什麼都沒刪。先「匯出 JSON」把所有的夢存成檔案（剛剛沒存到的內容也在裡面），再刪掉不需要的夢或其他 App 的大檔案，空間夠了就能「再存一次」。']
      : ['這次沒有存起來', '瀏覽器不讓夢境寫進這台裝置（可能是無痕模式或關掉了網站資料）。先「匯出 JSON」把內容存成檔案。'];
    var pend = r.db || null;
    var retry=pend && r.error!=='newer' && r.error!=='read' && D.prepareRetry?.(pend);
    sheet('<h2>' + why[0] + '</h2><p>' + why[1] + '</p>' +
      '<button type="button" class="dr-row" data-s="export">' + svg(IC.down) + '<span><b>匯出 JSON</b><small>' + (pend ? '包括剛剛沒存到的內容' : '把所有的夢存成一個檔案') + '</small></span></button>' +
      (retry ? '<button type="button" class="dr-row" data-s="retry">' + svg(IC.redo) + '<span><b>再存一次</b><small>空出空間之後按這裡</small></span></button>' : '') +
      '<button type="button" class="dr-ghost" data-s="x">關閉</button>', function (a) {
      if (a === 'export') { exportFile(pend); return; }
      if (a === 'retry' && retry && ownerOK()) {
        var r2 = retry();
        if (r2.error==='stale') {
          render(false);
          sheet('<h2>存檔已有新變動</h2><p>已保留較新的故事與分享設定。這次未儲存的內容可以另外匯出，不會覆寫現在的存檔。</p>'+
            '<button type="button" class="dr-row" data-s="export">匯出未儲存副本</button>'+
            '<button type="button" class="dr-ghost" data-s="x">關閉</button>',function(action){
              if (action==='export' && ownerOK()) exportFile(pend);
            });
          return;
        }
        if (r2.ok) { closeSheet(); if (r2.over && !S.snooze[r2.over]) S.over = r2; render(false); toast('存好了'); }
        else toast(r2.quota ? '空間還是不夠' : '還是沒有存起來', 2600);
      }
    });
  }
  function stamp() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  // 匯出：下載一個 JSON 檔（pend＝剛剛沒存成功的那份，沒存到的內容也帶上）
  function exportFile(pend) {
    if (Date.now() - exportAt < 1200) return; exportAt = Date.now();
    var name = 'warmth-dreams-' + stamp() + '.json', text;   // 檔名用英文：有些瀏覽器遇到中文檔名會變成「download」
    try { text = JSON.stringify(D.exportData(pend), null, 1); } catch (e) { toast('匯出沒有成功：' + String(e && e.message || e).slice(0, 60), 3600); return; }
    download(name, text);
  }
  function download(name, text) {
    try {
      var url = URL.createObjectURL(new Blob([text], { type: 'application/json' })), a = document.createElement('a');
      a.href = url; a.download = name; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      toast('已匯出 ' + name, 2600);
    } catch (e) { toast('這台裝置不讓下載檔案：' + String(e && e.message || e).slice(0, 60), 3600); }
  }
  function archiveIds(ids, msg) {
    var gd = S.cur && ids.indexOf(S.cur) >= 0 ? dreamOf(S.cur) : null;
    var r = D.archive(ids);
    if (!r.ok) { quotaSheet(r); return false; }
    if (!r.moved) { render(false); toast('沒有封存到任何夢：存檔裡找不到它們', 3000); return false; }
    if (S.cur && ids.indexOf(S.cur) >= 0) { S.cur = null; afterGone(gd && gd.cid); }
    render(true); toast(msg, 3200);
    return true;
  }
  // 封存舊的夢：最久沒動的那幾個（不含正在看的這個）
  var tidyAt = 0, exportAt = 0;   // 連按兩下只做一次
  function tidy() {
    if (Date.now() - tidyAt < 1200) return; tidyAt = Date.now();
    var st = D.status(), n = archN(st);
    if (!n) { toast('沒有可以封存的舊夢'); return; }
    var ids = D.oldest(n, skipId());
    archiveIds(ids, '把最舊的 ' + ids.length + ' 個夢移到「封存的夢」了：沒有刪掉，隨時可以拿回來');
  }
  // 封存裡的一個夢：拿回來／刪除
  function arcSheet(id) {
    var d = D.loadArchive().dreams.filter(function (x) { return x.id === id; })[0]; if (!d) { render(false); return; }
    var c = charFor(d), last = d.msgs[d.msgs.length - 1];
    sheet('<h2>' + esc(d.world.name || '平行世界') + '</h2><p>和' + esc(c.name) + '・' + d.msgs.length + ' 句' + (d.arc ? '・' + fmt(d.arc) + ' 封存' : '') + '</p>' +
      (last ? '<p class="dr-quote">' + esc(last.t.replace(/\s+/g, ' ').slice(0, 120)) + (last.t.length > 120 ? '…' : '') + '</p>' : '') +
      '<button type="button" class="dr-btn" data-s="back">' + svg(IC.moon) + '拿回「我的夢」</button>' +
      '<button type="button" class="dr-row danger" data-s="del">' + svg(IC.trash) + '<span><b>刪除這個夢</b></span></button>' +
      '<button type="button" class="dr-ghost" data-s="x">取消</button>', function (a) {
      if (a === 'del') { del(d, true); return; }
      if (a !== 'back') return;
      closeSheet();
      var r = D.restore([id]);
      if (!r.ok) { quotaSheet(r); return; }
      if (r.over && !S.snooze[r.over]) S.over = r;
      render(false); toast('拿回來了：在「我的夢」裡', 2600);
    });
  }
  // 轉成小劇場番外：把夢的內容帶過去（os/theater.js 讀 sessionStorage「warmth.theater.dream」）
  function toTheater() {
    var d = dreamOf(S.cur); if (!d) return;
    if (d.msgs.length < 2) { toast('夢還太短，多演幾句再轉成番外吧'); return; }
    var c = charFor(d), w = d.world;
    var payload = { id: d.id, cid: d.cid, t: Date.now(), name: w.name, desc: w.desc, me: w.me, ta: w.ta, open: w.open,
      text: transcript(d, c).slice(-9000), woke: d.woke ? d.woke.text.slice(0, 400) : '' };
    try { sessionStorage.setItem('warmth.theater.dream', JSON.stringify(payload)); } catch (e) { toast('這台裝置不讓暫存，沒辦法帶過去'); return; }
    W.go('Theater.html');
  }

  // ---------- 事件 ----------
  root.addEventListener('click', function (e) {
    var b = e.target.closest('[data-t]'); if (!b || !root.contains(b) || b.closest('#drsheet')) return;
    var a = b.getAttribute('data-t'), f = S.f;
    if (a === 'stop') { stopLive(); return; }
    if (busy && a !== 'back' && a !== 'msg') { if (a !== 'side' && a !== 'menu') toast('TA 還在想，等一下'); return; }
    if (a === 'back') { if (busy && !busyEl.hidden) { toast('還在寫，好了會自動打開'); return; } back(); }
    else if (a === 'side') { if (S.view === 'lines') newFor(S.fc); else if (S.view === 'list' || S.view === 'arch') { S.f = blankForm(); S.f.len = defLen(); go('new'); } else go('list'); }
    else if (a === 'lines') { S.fc = b.getAttribute('data-id'); if (S.view === 'lines') { render(true); view.scrollTop = 0; } else go('lines'); }
    else if (a === 'alllines') { if (S.view !== 'list') { S.fc = ''; S.back = []; S.view = 'list'; render(true); view.scrollTop = 0; } }
    else if (a === 'newfor') newFor(b.getAttribute('data-id'));
    else if (a === 'memo') memoSheet();
    else if (a === 'wb') wbSheet();
    else if (a === 'switch') { if (D.lines((dreamOf(S.cur) || {}).cid).count > 1) linesSheet(); else newFor((dreamOf(S.cur) || {}).cid); }
    else if (a === 'menu') menu();
    else if (a === 'sharing') manageSharing();
    else if (a === 'new') { S.f = blankForm(); S.f.len = defLen(); go('new'); }
    else if (a === 'all') { S.showAll = true; render(); }
    else if (a === 'pick') pickChar(b.getAttribute('data-id'));
    else if (a === 'next') { if (!f.cid) { toast('先選一位角色'); return; } f.step = 2; render(true); view.scrollTop = 0; }
    else if (a === 'tpl') useTpl(b.getAttribute('data-id'));
    else if (a === 'ideas') ideas();
    else if (a === 'idea') useIdea(+b.getAttribute('data-i'));
    else if (a === 'me') { readForm(); f.me = b.getAttribute('data-v'); render(); }
    else if (a === 'style') { readForm(); f.style = b.getAttribute('data-id'); render(); }
    else if (a === 'len') { readForm(); f.len = b.getAttribute('data-id'); render(); }
    else if (a === 'pver') { readForm(); f.pver = b.getAttribute('data-id'); render(); }
    else if (a === 'pmix') { readForm(); f.pmix = b.getAttribute('data-id'); render(); }
    else if (a === 'ai') W.go('AI.html');
    else if (a === 'theater') W.go('Theater.html');
    else if (a === 'start') start();
    else if (a === 'open') { var oid = b.getAttribute('data-id'), od = enter(oid); if (!od) { toast('找不到這個夢了'); render(false); return; } go('chat'); if(!D.linked(od))return; toBottom(); loadRoute(od.cid).then(function () { if (S.view === 'chat' && S.cur === oid && !busy) render(false); }); }
    else if (a === 'msg') { if (!busy) msgMenu(+b.getAttribute('data-i')); }
    else if (a === 'reply') turn(S.cur);
    else if (a === 'regen') regen();
    else if (a === 'resume') resume();
    else if (a === 'keep') toggleKeep(b);
    else if (a === 'totheater') toTheater();
    else if (a === 'export') exportFile();
    else if (a === 'import') importFile();
    else if (a === 'droplocal') dropLocalSheet();
    else if (a === 'move') moveNow();
    else if (a === 'tidy') tidy();
    else if (a === 'arch') go('arch');
    else if (a === 'arc') arcSheet(b.getAttribute('data-id'));
  });
  root.addEventListener('submit', function (e) { if (e.target.id === 'drform') { e.preventDefault(); send(); } });
  root.addEventListener('keydown', function (e) {
    if (e.target.id === 'drmsg' && e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); send(); }
  });
  root.addEventListener('input', function (e) {
    var t = e.target;
    if (t.id === 'drmsg') { t.style.height = 'auto'; t.style.height = Math.min(120, t.scrollHeight) + 'px'; }
    else if (/^dr(name|desc|me|ta|open)$/.test(t.id)) readForm();
    else if (t.id === 'drsaga') counter('drsagan', String(t.value || '').trim().length, D.SAGA_MAX);
    else if (t.id === 'drrel') counter('drreln', String(t.value || '').trim().length, D.REL_MAX);
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && sheetWrap.firstChild) closeSheet(); });
  // 外殼按返回：先收抽屜、再退回上一步／上一個畫面
  try { if (W.host) W.handleBack = (function (orig) { return function () { if (sheetWrap.firstChild) { closeSheet(); return true; } if (!busyEl.hidden) return true; if (S.view === 'new' && S.f.step > 1) { back(); return true; } if (S.back.length) { back(); return true; } return orig ? orig() : false; }; })(W.handleBack); } catch (e) { /* 略過 */ }

  // ---------- 開始 ----------
  function pending() {
    var id = '';
    try { id = sessionStorage.getItem('warmth.dream.char') || ''; sessionStorage.removeItem('warmth.dream.char'); } catch (e) { id = ''; }
    if (!id) { var m = /(?:^#|&)c=([^&]+)/.exec(location.hash || ''); if (m) id = decodeURIComponent(m[1]); }
    return id;
  }
  // 生命檔案點了一條世界線：{ id, cid }（用過就拿掉）
  function pendingOpen() {
    var o = null;
    try {
      var trip = ownerOK() && voyageHost()?.pending('Dream');
      if (trip) { sessionStorage.removeItem('warmth.dream.open');return Object.assign({id:trip.line},trip); }
    } catch(e) {}
    try { o = JSON.parse(sessionStorage.getItem('warmth.dream.open') || 'null'); sessionStorage.removeItem('warmth.dream.open'); } catch (e) { o = null; }
    return o && typeof o.id === 'string' ? o : null;
  }
  // A hand-off is only a reference. Read the record here and again when
  // confirmed, binding both reads to this cast, world and journal revision.
  async function travelMemo(o,original) {
    var key, saving = false;
    var field=typeof o.code==='string' && /^shore-(?:[0-9]|1[01])$/.test(o.code);
    function fits() {
      return ownerOK() && !busy && S.cur === o.id && S.view === 'chat' && !document.hidden &&
        (!key || sheetWrap.contains(key));
    }
    async function read() {
      var r=await api(field?'/api/core/voyage/coast':'/api/core/voyage/read',{body:{line:o.id,cid:o.cid,created:o.created,born:o.born}});
      if (!fits() || r.revision!==o.revision || r.line!==o.id || r.cid!==o.cid) throw Error('changed');
      var card=field?r.tide&&r.tide.notes.find(function(x){return 'shore-'+x.id===o.code;}):
        r.state.album.find(function(x){return x.code===o.code;});
      if (!card) throw Error('gone');
      var d=dreamOf(o.id);
      if (!d || !D.linked(d) || d.at!==o.created || d.cid!==o.cid || D.health() || lineState(original)!==lineState(d) ||
          JSON.stringify(original.mhist)!==JSON.stringify(d.mhist))throw Error('stale');
      return card;
    }
    function failed() {
      if (fits()) { closeSheet();toast('手帳、角色或世界線已變動，請從旅途手帳重新開啟。',4000); }
    }
    if (!fits() || sheetWrap.firstChild) return;
    sheet('<h2 id="drTrip">正在核對旅途手帳…</h2><button class="dr-ghost" data-s="x">取消</button>',function(){});
    key=document.getElementById('drTrip');
    try {
      var notes=field?await import('./city/tide-journal.mjs'):await import('./voyage/stops.mjs');
      var card=await read(), m=D.memoOf(original);
      var added=notes.caption(card), prior=m.saga ? m.saga.text : '';
      var copy=(prior?[prior,added]:[added]).join('\n\n');
      var seen=field?prior.split('\n\n').indexOf(added)!==-1:prior===added || prior.endsWith('\n\n'+added);
      var over=copy.length>D.SAGA_MAX;
      sheet('<h2 id="drTrip">加入這條線的經歷</h2><p>'+esc(charFor(original).name)+' · '+esc(original.world.name)+'</p>'+
        '<div class="dr-cut"><span style="white-space:pre-wrap">'+esc(added)+'</span></div>'+
        (seen?(field?'<p>這則觀察已在這條線的經歷中。</p>':'<p>這則紀錄已在經歷的最後一段。</p>'):over?'<p>加上原本的經歷會超過 '+D.SAGA_MAX+' 字。請先在夢境整理經歷，或縮短手帳的短記。</p>':
          '<p>原有經歷會保留，合共 '+copy.length+'／'+D.SAGA_MAX+' 字。之後在這場夢中回覆時，模型可能會讀到這段內容。主線及其他夢不會自動加入。</p>'+
          histWarn(m)+'<button class="dr-btn" type="button" data-s="append-trip">確認加入</button>')+
        '<button class="dr-ghost" type="button" data-s="x">關閉</button>',
        async function(a,b){
          if(a!=='append-trip'||seen||over||saving||!fits())return;
          saving=true;b.disabled=true;
          try {
            if(notes.caption(await read())!==added||!fits())throw Error('stale');
            memoDone(D.setMemo(o.id,{saga:{text:copy,upto:m.saga?m.saga.upto:0,by:'user'}}),'已記在這條世界線');
          } catch(e) {failed();}
          finally {saving=false;b.disabled=false;}
        });
      key=document.getElementById('drTrip');
    }catch(e){failed();}
  }
  function useLine(o) {
    if (!o) return false;
    var active=dreamOf(o.id);
    if (o.dest==='Dream' && (!active||!D.linked(active)||active.cid!==o.cid||active.at!==o.created)) {
      toast('世界線已變動，請重新開啟手帳。',3800);return false;
    }
    var d = enter(o.id);
    if (d&&o.dest==='Dream'&&o.code) setTimeout(function(){ travelMemo(o,d); },0);
    if (!d) { if (o.cid && useChar(o.cid)) { setTimeout(function () { toast('那條世界線已經不在「我的夢」裡了（可能封存或刪掉了）', 3600); }, 400); return true; } return false; }
    S.view = 'chat';
    if (!D.linked(d)) { S.back=['list']; return true; }
    S.back = ['list', 'lines'];
    loadRoute(d.cid).then(function () { if (S.view === 'chat' && S.cur === d.id && !busy) render(false); });
    return true;
  }
  // 帶一位角色進來：TA 已經有世界線＝打開 TA 的清單（可以換、可以開新的）；還沒有＝直接選世界
  function useChar(id) {
    if (!id) return false;
    if (D.lines(id).count) { S.fc = id; S.view = 'lines'; S.back = ['list']; S.cur = null; return true; }
    if (!charOf(id)) return false;
    S.f = blankForm(); S.f.len = defLen(); S.f.cid = id; S.f.step = 2; S.back = ['list']; S.view = 'new'; S.cur = null;
    prep(id).then(function () { if (S.view === 'new') render(); });
    return true;
  }
  // The stamp preview is a transient disclosure. A hidden dream, a closed
  // contact or a changed database must not leave a readable copy on return.
  function closeTripPreview(){
    if(document.getElementById('drTrip'))closeSheet();
  }
  function hideSharing(){if(sharingReview)closeSheet();}
  if(W.onVisibility)W.onVisibility(function(show){if(!show){closeTripPreview();hideSharing();}});
  document.addEventListener('wos:hidden',hideSharing);
  document.addEventListener('wos:covered',hideSharing);
  if(window.addEventListener)window.addEventListener('pagehide',hideSharing);
  if(W.listenHost) W.listenHost('yw-char-gone',function(e){
    if (!ownerOK() || !ready) return;
    if(sharingReview)closeSheet();
    var id=e.detail?.id, d=S.cur && dreamOf(S.cur);
    S.chars=S.chars.filter(function(c){return c.id!==id;});
    if (d && d.cid===id) {
      if (live)stopLive();
      closeSheet();S.wbi={};S.wbs={};
      render(false);
    } else if (S.view==='list' || S.view==='lines') render(false);
  });
  if(W.on)W.on(function(ev){
    var updated=ev.type==='refresh'&&['all','characters','core:privacy','dream:lines'].indexOf(ev.scope)!==-1;
    if(updated)closeTripPreview();
    if(sharingReview && (updated||ev.type==='memory_change'))sharingReview.changed?.();
  });
  if (W.onOwnerChange) W.onOwnerChange(function () {
    if(sharingReview)closeSheet();
    retired = true; ready = false;
    if (live) {
      live.stop = true;
      if (live.ctl) live.ctl.abort();
      if (live.timer) clearInterval(live.timer);
      live = null;
    }
    S.wbi = {}; S.wbs = {}; S.chars = []; S.cur = null;
    root.textContent = '身分已切換，請重新開啟夢境。';
  });
  var ready = false, want0 = pending(), line0 = pendingOpen();
  view.innerHTML = '<div class="dr-empty"><i class="dr-spin" aria-hidden="true"></i></div>';
  Promise.all([loadChars(), loadAI()]).then(function () {
    if (!ownerOK()) return;
    if (!useLine(line0 || pendingOpen()) && !useChar(want0 || pending())) S.view = 'list';
    ready = true;
    render(true);
    if (S.view === 'chat') toBottom();
  });
  // 回到這一頁：AI 設定、角色、18+ 開關可能在別處改過，重新讀
  // 從蓋在上面的畫面回來（wos:uncovered，例如生命檔案點了一條世界線）：有人帶角色或世界線過來才重讀
  function onReturn(full) {
    if (busy || !ready) return;
    S.wbi = {};   // 可能剛在世界書改了綁定：重數這條線綁了幾條
    if (S.view === 'chat' && dreamOf(S.cur)) wbPeek(dreamOf(S.cur));
    var id = pending(), ln = pendingOpen();
    if (!full && !id && !ln) return;
    S.gate = {}; S.gateUser = null;
    Promise.all([loadChars(), loadAI()]).then(function () {
      if (busy) return;
      if (ln && useLine(ln)) { closeSheet(); render(true); toBottom(); return; }
      if (id && useChar(id)) { closeSheet(); render(true); view.scrollTop = 0; return; }
      if (S.view === 'new' && S.f.cid) prep(S.f.cid).then(function () { if (S.view === 'new') render(); });
      if (!sheetWrap.firstChild && S.view !== 'chat') render();
    });
  }
  document.addEventListener('wos:shown', function () { onReturn(true); });
  document.addEventListener('wos:uncovered', function () { onReturn(false); });
})();
