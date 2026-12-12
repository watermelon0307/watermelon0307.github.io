// 新霓市・新人生設定、市民身分證、入城演出、存檔管理（NeonStart）
// 接口：docs/neon-city/world.md 第 6 節（掛點 id.card／start.modes／start.gov／start.saves）、world-systems.md 第 2 節（NeonStart.mode()／talent()）。
// 做的事：
//   - 開新人生後跑一次設定流程：世界模式 → 人生起點 → 家庭背景 → 天賦抽卡 → 初始技能 → 確認。每一步都能回上一步，最後確認才一次寫入
//     （一次 W.earn／W.pay 結算：起始資金、技能經驗、能力、地區聲望、起始物品、身分證；失敗就整筆不生效）。
//   - 世界模式與天賦的效果用 W.mods 提供（物價、賣價、薪水、房租、技能經驗、粉絲成長）。做不出真實效果的模式標示「開發中」、不能選。
//   - 市民身分證（程式繪製的 SVG）、市政府櫃台（查看世界設定、補發／換發身分證）、約 20 秒的入城演出（canvas，可跳過，尊重減少動態）。
//   - 三個手動存檔欄位（localStorage：warmth.neon.save 複製到 warmth.neon.slot.N）、讀取、刪除、匯出成 JSON 檔、匯入（驗證格式）。
//   - 回到遊戲時說明離開了多久；離線期間不給任何收入或道具（遊戲裡的時間停在離開的那一刻）。
// 規則：改數值只走 W.earn／W.pay／W.apply；自己的進度放 W.store('start')；檔案最上層不碰 document。
// 新人生的提示是一顆不擋畫面的小膠囊（不是自動跳出的面板），玩家點了才開始設定；舊存檔只在「存檔與世界設定」裡有「補做人生設定」。
(function () {
  'use strict';
  var G = typeof window !== 'undefined' ? window : globalThis;
  var W = G.NeonWorld;
  if (!W || G.NeonStart) return;
  var HAS_DOC = typeof document !== 'undefined';
  var SOON = W.SOON || '開發中';

  var HOST0 = 30000;              // 本體開新人生時先給的霓幣；家庭背景的起始資金以這個數字為基準調整
  var XP_PT = 12, PT_CAP = 5, PT_BASE = 8;   // 一點技能點＝12 經驗；每項技能起始最多 5 點（60 經驗＝本體單次上限）
  var SLOTS = 3, KEY_SAVE = 'warmth.neon.save', KEY_SLOT = 'warmth.neon.slot.', KEY_SEEN = 'warmth.neon.seen', KEY_LEGACY = 'warmth.neon.legacy', KEY_CZ = 'warmth.neon.citizen';
  var SWITCH_DAYS = 7;            // 世界模式切換後要過幾個遊戲日才能再換
  var REISSUE_FEE = 60, REISSUE_MIN = 15;    // 補發／換發身分證：工本費與花的時間
  var AWAY_MIN = 10 * 60000;      // 離開超過這麼久（現實時間）才出現「歡迎回來」
  var MAXFILE = 4000000;          // 匯入檔案的字元上限
  var LEGACY_COIN = 50000, FUNDS_MAX = 80000, FUNDS_SAND = 200000;

  function cp(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function isInt(v) { return typeof v === 'number' && isFinite(v) && Math.round(v) === v; }
  function isNum(v) { return typeof v === 'number' && isFinite(v); }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function cl(v, a, b) { v = Number(v); if (!isFinite(v)) v = a; return v < a ? a : v > b ? b : v; }
  function byId(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function pad(n, w) { var s = String(Math.abs(Math.round(n))); while (s.length < w) s = '0' + s; return s; }
  function mult(v) { return '×' + (Math.round(v * 100) / 100); }
  function warn() { try { console.warn.apply(console, ['[新霓市人生設定]'].concat([].slice.call(arguments))); } catch (e) {} }

  // ================= 資料表 =================
  var SKILLS = [['cook', '料理'], ['paint', '繪畫'], ['music', '音樂'], ['dance', '舞蹈'], ['act', '演技'], ['code', '程式'], ['biz', '商業'], ['photo', '攝影'], ['lang', '語言'], ['garden', '園藝'], ['design', '設計'], ['craft', '手作']];
  var SKN = {}; SKILLS.forEach(function (x) { SKN[x[0]] = x[1]; });
  var ATTRN = { cha: '魅力', int: '智力', phy: '體能', eq: '情商', cre: '創意', fin: '財商', hp: '健康' };
  var DIST = ['core', 'alley', 'academy', 'port', 'green', 'sea'];
  // 六區的正式名稱（規格書的寫法）與代表色
  var DN = { core: '霓虹中心區', alley: '舊巷市集區', academy: '瀾核科技區', port: '星港娛樂區', green: '地下灰線區', sea: '海堤濱海區' };
  var DC = { core: '#7FB2FF', alley: '#E8B98A', academy: '#5BD3EA', port: '#B798F0', green: '#9A86C4', sea: '#8ACBDD' };
  var MODKEYS = [['price', '物價'], ['sell', '賣出價'], ['wage', '薪水'], ['rent', '房租'], ['xp', '技能經驗'], ['fans', '粉絲成長']];

  // 世界模式（規格書 1.3 的十種）。fx：price 物價、sell 賣出價、wage 薪水、rent 房租、xp 全部技能經驗、fans 粉絲成長、
  //   xs { 技能: 倍率 } 個別技能經驗、wd { 地區: 倍率 } 在那一區工作的薪水。pts＝起始技能點、rep＝起始地區聲望。
  var MODES = [
    { id: 'free', n: '自由人生', ic: '🌆', d: '無固定任務，可自由探索。物價、薪水、房租都照城市原本的行情。', fx: {} },
    { id: 'immer', n: '沉浸人生', ic: '🏙️', d: '完整生活需求、工作及經濟。開銷比較重，認真過日子也更有回報。', fx: { price: 1.1, rent: 1.15, wage: 1.05, xp: 1.1 } },
    { id: 'easy', n: '輕鬆人生', ic: '🍃', d: '降低生活壓力、簡化操作。東西便宜一點、房租少一點、學東西快一點。', fx: { price: 0.85, rent: 0.8, wage: 1.1, xp: 1.2 }, inv: { 'cvs.water': 2, 'cvs.noodle': 2 } },
    { id: 'campus', n: '校園人生', ic: '🎓', d: '從學生階段開始。學東西快、買東西有學生價，打工的時薪比較低。', fx: { xp: 1.2, price: 0.95, wage: 0.9 }, pts: { lang: 1 }, rep: { academy: 5 } },
    { id: 'idol', n: '偶像人生', ic: '🎤', d: '從星港練習生開始。音樂、舞蹈、演技進步快，粉絲累積得快；練習生的薪水比較少。', fx: { fans: 1.25, wage: 0.9, xs: { music: 1.2, dance: 1.2, act: 1.2 } }, pts: { dance: 1 }, rep: { port: 5 } },
    { id: 'biz', n: '創業人生', ic: '🧾', d: '從個人工作室開始。賣東西的價錢好一點、商業學得快，店面與住處的租金比較高。', fx: { sell: 1.1, rent: 1.1, xs: { biz: 1.25, design: 1.1, craft: 1.1 } }, pts: { biz: 1 }, rep: { alley: 5 } },
    { id: 'tech', n: '科技人生', ic: '🛰️', d: '從瀾核科技區開始。程式與設計學得快，在瀾核工作的薪水比較高，生活開銷也高一點。', fx: { price: 1.05, xs: { code: 1.25, design: 1.1 }, wd: { academy: 1.1 } }, pts: { code: 1 }, rep: { academy: 5 } },
    { id: 'sandbox', n: '自訂沙盒', ic: '🧪', d: '自由設定資產與世界規則：物價、薪水、房租、技能經驗各自調整（0.5 到 1.5 倍）。時間照行動推進，這一項不能調。', custom: true, fx: {} },
    { id: 'story', n: '故事人生', ic: '📖', d: '帶著一段來歷進城：一件信物、一條線索，還有一個本來就有點熟的地區。', story: true, fx: {} },
    { id: 'observer', n: '觀察者模式', ic: '🔭', d: '觀察市民社會與城市自主運行。需要市民自己過日子的觀察畫面，還沒做好。', soon: true, fx: {} }
  ];
  // 故事人生的三段來歷：一件信物（收藏）、1 條線索、那一區的聲望
  var STORIES = [
    { id: 'letter', n: '一封沒寄出的信', dist: 'sea', d: '你帶著外婆留下的信來到新霓市，信封上只寫了海堤的一個地名。', item: { id: 'start.keep.letter', n: '沒寄出的信', note: '信封泛黃，收件地址只寫了「海堤，看得到摩天輪的那扇窗」。' } },
    { id: 'shop', n: '舊巷的鐵捲門', dist: 'alley', d: '家人以前在舊巷開過一間小店。你想回來看看那條巷子現在的樣子。', item: { id: 'start.keep.key', n: '舊店的鑰匙', note: '一把磨得發亮的鑰匙，鑰匙圈上刻著舊巷的門牌號碼。' } },
    { id: 'ticket', n: '夾在書裡的舊車票', dist: 'green', d: '你在二手書裡找到一張灰線舊車站的車票，日期是很久以前。', item: { id: 'start.keep.ticket', n: '灰線舊車票', note: '站名已經模糊，背面有人用鉛筆畫了一個小箭頭。' } }
  ];
  // 人生起點（規格書 3.1 的九種）：起始技能點、地區聲望（人脈）、能力、隨身的東西；coin＝額外的起始資金；free＝額外的自由技能點
  var PATHS = [
    { id: 'freshman', n: '新生入學', ic: '🎒', d: '校園、考試、社團、升學', pts: { lang: 1, code: 1 }, rep: { academy: 6 }, attr: { int: 1 }, item: { id: 'start.kit.freshman', n: '入學通知書', note: '新霓科技大學寄來的入學通知，背面印著校園地圖。' } },
    { id: 'worker', n: '初入社會', ic: '💼', d: '求職、租屋、職業發展', pts: { biz: 1, lang: 1 }, rep: { core: 6 }, attr: { eq: 1 }, item: { id: 'start.kit.worker', n: '求職資料夾', note: '裡面有幾份印好的履歷，還有人才招聘中心的位置圖。' } },
    { id: 'newcomer', n: '外地移居者', ic: '🧳', d: '建立人脈、探索城市', pts: { photo: 1, lang: 1 }, rep: { core: 2, alley: 2, academy: 2, port: 2, green: 2, sea: 2 }, attr: { cha: 1 }, item: { id: 'start.kit.newcomer', n: '城市地圖摺頁', note: '車站服務台拿的六區地圖，你在想去的地方都畫了圈。' } },
    { id: 'freelance', n: '自由工作者', ic: '💻', d: '接案、作品集、個人品牌', pts: { design: 1, code: 1 }, rep: { alley: 6 }, attr: { cre: 1 }, item: { id: 'start.kit.freelance', n: '作品集資料夾', note: '這幾年接過的案子都整理在裡面，封面是你自己設計的。' } },
    { id: 'artist', n: '藝術創作者', ic: '🎨', d: '音樂、美術、攝影、創作', pts: { paint: 1, music: 1, photo: 1 }, rep: { green: 4 }, attr: { cre: 1 }, item: { id: 'start.kit.artist', n: '隨身速寫本', note: '已經畫了半本，最新一頁是列車窗外的天際線。' } },
    { id: 'trainee', n: '偶像練習生', ic: '🌟', d: '訓練、選拔、出道', pts: { dance: 1, music: 1, act: 1 }, rep: { port: 6 }, attr: { cha: 1 }, item: { id: 'start.kit.trainee', n: '練習室置物櫃鑰匙', note: '星港練習室的置物櫃鑰匙，吊牌上寫著你的名字。' } },
    { id: 'techie', n: '科技人才', ic: '🔧', d: '研發、企業、科技創業', pts: { code: 2, design: 1 }, rep: { academy: 6 }, attr: { int: 1 }, item: { id: 'start.kit.techie', n: '開發者徽章', note: '上一個專案結束時拿到的紀念徽章，別在背包上。' } },
    { id: 'wealthy', n: '富裕家庭子女', ic: '🏛️', d: '家庭資源、繼承與人生選擇', pts: { biz: 1 }, rep: { core: 4 }, attr: { fin: 1 }, coin: 20000, item: { id: 'start.kit.wealthy', n: '家族徽章別針', note: '家裡每個人成年時都會拿到一枚，背面刻著你的生日。' } },
    { id: 'custom', n: '自訂人生', ic: '✏️', d: '完全自由設定初始條件', free: 3 }
  ];
  // 家庭背景（規格書 2.2 的八種）：coin＝起始資金、st＝規格書寫的初始狀態、free＝額外的自由技能點（資金少的家庭多一點）
  var FAMS = [
    { id: 'normal', n: '普通家庭', ic: '🏠', coin: 8000, st: '基礎住宅', free: 4, pts: { cook: 1, garden: 1 }, inv: { 'cvs.noodle': 2, 'cvs.water': 2, 'daily.tissue': 1 }, item: { id: 'start.fam.normal', n: '家裡帶來的保溫瓶', note: '出門前家人塞給你的，瓶身還貼著你小時候的貼紙。' } },
    { id: 'student', n: '學生家庭', ic: '📚', coin: 5000, st: '學籍、學生宿舍', free: 6, pts: { lang: 1 }, inv: { 'cvs.noodle': 3, 'cvs.tea': 2 }, item: { id: 'start.fam.student', n: '學生手冊', note: '封面寫著你的名字，第一頁是家人寫的「好好吃飯」。' } },
    { id: 'solo', n: '獨立生活', ic: '🔑', coin: 12000, st: '租屋、自由求職', free: 3, pts: { cook: 1, craft: 1 }, inv: { 'daily.detergent': 1, 'daily.trashbag': 1, 'daily.tissue': 2 }, item: { id: 'start.fam.solo', n: '租屋生活筆記', note: '你自己整理的：繳費日、垃圾車時間、哪家便當便宜。' } },
    { id: 'art', n: '藝術家庭', ic: '🖌️', coin: 15000, st: '藝術技能、創作設備', free: 2, pts: { paint: 2, music: 1, design: 1 }, item: { id: 'start.fam.art', n: '家傳的畫具組', note: '木盒裡的畫筆用了兩代人，筆桿被握得很光滑。' } },
    { id: 'bizfam', n: '商業家庭', ic: '🏢', coin: 80000, st: '商業知識、人脈', free: 0, pts: { biz: 2, lang: 1 }, rep: { core: 8 }, item: { id: 'start.fam.biz', n: '名片夾', note: '家裡長輩給的，裡面已經放了幾張霓虹中心的名片。' } },
    { id: 'techfam', n: '科技家庭', ic: '🖥️', coin: 30000, st: '科技技能、電腦設備', free: 2, pts: { code: 2, design: 1 }, item: { id: 'start.fam.tech', n: '家裡的舊筆電', note: '鍵盤磨亮了，裡面還留著你寫的第一支小程式。' } },
    { id: 'showfam', n: '演藝家庭', ic: '🎭', coin: 25000, st: '演藝經驗、業界聯絡人', free: 2, pts: { act: 2, dance: 1, music: 1 }, rep: { port: 8 }, item: { id: 'start.fam.show', n: '業界通訊錄', note: '家人抄給你的星港聯絡方式，叮嚀你要有禮貌。' } },
    { id: 'customf', n: '自訂背景', ic: '🧩', coin: 20000, st: '自由設定、自由配置', free: 2, custom: true }
  ];
  // 天賦。fx：[種類, 對象, 基本倍率, 每個成長階段再加多少]
  //   種類 xp（對象＝技能代號或 '*' 全部）、xpt（對象＝[開始分鐘, 結束分鐘] 這段時間內的全部技能經驗）、price、sell、wage、rent、fans
  //   grow：拿哪些技能的最高等級算成長階段（'*'＝全部技能）；LV.20 進第一階、LV.50 進第二階。普通天賦成長幅度比較大。
  var TALENTS = [
    { id: 'early', n: '早起的鳥', r: 'N', t: '生活', d: '早上 6 點到 10 點學東西特別快', fx: [['xpt', [360, 600], 1.15, 0.05]], grow: '*' },
    { id: 'night', n: '深夜專注', r: 'N', t: '生活', d: '晚上 9 點以後學東西特別快', fx: [['xpt', [1260, 1441], 1.15, 0.05]], grow: '*' },
    { id: 'thrift', n: '精打細算', r: 'N', t: '生活', d: '買東西便宜一點', fx: [['price', null, 0.95, -0.02]], grow: ['biz', 'cook'] },
    { id: 'brisk', n: '手腳俐落', r: 'N', t: '運動', d: '打工和上班的薪水多一點', fx: [['wage', null, 1.05, 0.03]], grow: ['dance', 'craft', 'cook'] },
    { id: 'neighbor', n: '好鄰居', r: 'N', t: '社交', d: '房東願意把房租算便宜一點', fx: [['rent', null, 0.95, -0.02]], grow: ['lang', 'cook', 'garden'] },
    { id: 'greenthumb', n: '綠手指', r: 'N', t: '生活', d: '園藝和料理學得快', fx: [['xp', 'garden', 1.2, 0.05], ['xp', 'cook', 1.1, 0.05]], grow: ['garden', 'cook'] },
    { id: 'tinker', n: '愛動手', r: 'N', t: '藝術', d: '手作學得快', fx: [['xp', 'craft', 1.2, 0.05]], grow: ['craft'] },
    { id: 'pitch', n: '絕對音感', r: 'R', t: '音樂', d: '音樂學得很快', fx: [['xp', 'music', 1.25, 0.03]], grow: ['music'] },
    { id: 'rhythm', n: '節奏感', r: 'R', t: '運動', d: '舞蹈學得很快', fx: [['xp', 'dance', 1.25, 0.03]], grow: ['dance'] },
    { id: 'lens', n: '鏡頭感', r: 'R', t: '藝術', d: '攝影和演技學得快', fx: [['xp', 'photo', 1.2, 0.03], ['xp', 'act', 1.1, 0.03]], grow: ['photo', 'act'] },
    { id: 'logic', n: '邏輯腦', r: 'R', t: '科技', d: '程式學得很快', fx: [['xp', 'code', 1.25, 0.03]], grow: ['code'] },
    { id: 'tongue', n: '語言通', r: 'R', t: '學習', d: '語言學得很快', fx: [['xp', 'lang', 1.25, 0.03]], grow: ['lang'] },
    { id: 'palette', n: '色彩敏銳', r: 'R', t: '藝術', d: '繪畫和設計學得快', fx: [['xp', 'paint', 1.2, 0.03], ['xp', 'design', 1.1, 0.03]], grow: ['paint', 'design'] },
    { id: 'charm', n: '人氣體質', r: 'R', t: '社交', d: '粉絲累積得比較快', fx: [['fans', null, 1.15, 0.03]], grow: ['act', 'music', 'dance'] },
    { id: 'muse', n: '靈感湧現', r: 'SR', t: '藝術', d: '創作類的技能（繪畫、設計、手作、攝影、音樂）都學得比較快', fx: [['xp', 'paint', 1.15, 0.02], ['xp', 'design', 1.15, 0.02], ['xp', 'craft', 1.15, 0.02], ['xp', 'photo', 1.15, 0.02], ['xp', 'music', 1.15, 0.02]], grow: ['paint', 'design', 'craft', 'photo', 'music'] },
    { id: 'haggle', n: '殺價高手', r: 'SR', t: '商業', d: '買東西便宜、賣東西的價錢好一點', fx: [['price', null, 0.92, -0.01], ['sell', null, 1.05, 0.02]], grow: ['biz'] },
    { id: 'stage', n: '舞台魅力', r: 'SR', t: '音樂', d: '粉絲累積得快、演技學得快', fx: [['fans', null, 1.2, 0.02], ['xp', 'act', 1.15, 0.02]], grow: ['act', 'dance', 'music'] },
    { id: 'engineer', n: '工程師魂', r: 'SR', t: '科技', d: '程式與設計學得快，薪水多一點', fx: [['xp', 'code', 1.2, 0.02], ['xp', 'design', 1.1, 0.02], ['wage', null, 1.03, 0.01]], grow: ['code'] },
    { id: 'memory', n: '過目不忘', r: 'SSR', t: '學習', d: '知識掌握效率提升：所有技能都學得比較快', fx: [['xp', '*', 1.12, 0.01]], grow: '*' },
    { id: 'instinct', n: '商業直覺', r: 'SSR', t: '商業', d: '看得懂市場：賣東西的價錢好一點，商業學得很快', fx: [['sell', null, 1.1, 0.01], ['xp', 'biz', 1.25, 0.02]], grow: ['biz'] },
    { id: 'citykid', n: '城市之子', r: 'SSR', t: '特殊事件', d: '走到哪裡都有人照應：物價、房租少一點，薪水多一點', fx: [['price', null, 0.96, -0.01], ['rent', null, 0.96, -0.01], ['wage', null, 1.04, 0.01]], grow: '*' }
  ];
  var ODDS = { SSR: 0.05, SR: 0.15, R: 0.35, N: 0.45 };   // 每一張卡的稀有度機率（公開在畫面上）
  var RARES = ['SSR', 'SR', 'R', 'N'];
  var RARE_C = { SSR: '#FFD86B', SR: '#FF9CCB', R: '#8FF6FF', N: '#C9CFEE' };
  var STEPS = [['mode', '世界模式', '這座城市用什麼規則運轉'], ['path', '人生起點', '你帶著什麼身分進城'], ['fam', '家庭背景', '起始資金與家裡給你的東西'], ['tal', '天賦抽卡', '免費抽一次，三張選一張'], ['skill', '初始技能', '分配技能點'], ['ok', '確認人生檔案', '確認後一次寫入']];
  // 入城演出的時間軸（秒）：城市外圍 → 車窗天際線 → 六區掠影 → 列車進站 → 歡迎
  var SCENES = [['out', 0, 4], ['win', 4, 8], ['dist', 8, 15.2], ['sta', 15.2, 18], ['end', 18, 20]];
  var INTRO_SEC = 20;
  var TOUR = ['sea', 'academy', 'port', 'green', 'alley', 'core'];
  var TOUR_T = { sea: '摩天輪與海風', academy: '透明的未來實驗室', port: '舞台的光', green: '舊車站與謎題', alley: '燈籠與宵夜', core: '摩天大樓與全息廣告' };
  var OFFS = [['pause', '完全暫停', '離線期間世界不發生變化（目前就是這樣運作）', false], ['light', '輕度模擬', '商店、新聞及普通市民日常繼續發展', true], ['live', '持續世界', '城市經濟、市民職業及社交事件持續模擬', true], ['custom', '自訂模式', '個別設定哪些系統在離線期間運作', true]];
  // 離開期間的城市點滴（只是文字，照時段挑；不會改任何數值）
  var AMBIENT = {
    dawn: ['清晨的第一班輕軌照樣準時發車。', '舊巷的早餐店比太陽還早開門。', '海堤的清潔車沿著沙灘慢慢開過去。'],
    day: ['霓虹中心的上班人潮照樣擠滿空橋。', '瀾核的實驗室燈一直亮著。', '外送站的機車一台接一台出門。'],
    dusk: ['傍晚的全息廣告一面一面亮起來。', '夜市的攤子正在架棚子、生火。', '星港的練習室傳出今天最後一輪的音樂。'],
    night: ['夜班輕軌照樣每十二分鐘一班。', '灰線舊車站的時鐘還是慢五分鐘。', '月光摩天輪轉完最後一圈才熄燈。']
  };
  var BAN = ['曖昧', '戀人', '約會', '告白', '親吻', '情侶', '心動', '牽手', '擁抱', '同床'];

  // ================= 純規則（NeonStart.R；Node 裡也能跑） =================
  var R = { MODES: MODES, STORIES: STORIES, PATHS: PATHS, FAMS: FAMS, TALENTS: TALENTS, ODDS: ODDS, SKILLS: SKILLS, STEPS: STEPS, SCENES: SCENES, TOUR: TOUR, DN: DN, OFFS: OFFS, AMBIENT: AMBIENT,
    HOST0: HOST0, XP_PT: XP_PT, PT_CAP: PT_CAP, PT_BASE: PT_BASE, SLOTS: SLOTS, SWITCH_DAYS: SWITCH_DAYS, REISSUE_FEE: REISSUE_FEE, REISSUE_MIN: REISSUE_MIN, AWAY_MIN: AWAY_MIN, INTRO_SEC: INTRO_SEC, MAXFILE: MAXFILE, LEGACY_COIN: LEGACY_COIN };

  R.blank = function () { return { v: 1, born: 0, seed: 0, done: 0, hide: 0, mode: 'free', modeDay: 0, rules: { price: 1, wage: 1, rent: 1, xp: 1 }, path: '', fam: '', tal: '', story: '', id: null, draft: null, seen: 0, off: 'pause' }; };
  R.lv = function (xp) { return Math.max(1, Math.min(100, 1 + Math.floor(Math.sqrt(Math.max(0, Number(xp) || 0) / 12)))); };
  // 沙盒的四個倍率：0.5–1.5，一格 0.1
  R.rule = function (v) { return Math.round(cl(v == null ? 1 : v, 0.5, 1.5) * 10) / 10; };
  R.rules = function (r) { r = isObj(r) ? r : {}; return { price: R.rule(r.price), wage: R.rule(r.wage), rent: R.rule(r.rent), xp: R.rule(r.xp) }; };
  // 某個世界模式的全部倍率（沒寫的都是 1）
  R.modeFx = function (id, rules) {
    var m = byId(MODES, id) || MODES[0], f = m.fx || {}, o = { price: 1, sell: 1, wage: 1, rent: 1, xp: 1, fans: 1, xs: {}, wd: {} };
    ['price', 'sell', 'wage', 'rent', 'xp', 'fans'].forEach(function (k) { if (isNum(f[k])) o[k] = f[k]; });
    if (isObj(f.xs)) o.xs = cp(f.xs); if (isObj(f.wd)) o.wd = cp(f.wd);
    if (m.custom) { var r = R.rules(rules); o.price = r.price; o.wage = r.wage; o.rent = r.rent; o.xp = r.xp; }
    return o;
  };
  // 給玩家看的效果說明（一項一句）
  R.modeLines = function (id, rules) {
    var f = R.modeFx(id, rules), out = [];
    MODKEYS.forEach(function (k) { if (f[k[0]] !== 1) out.push(k[1] + ' ' + mult(f[k[0]])); });
    Object.keys(f.xs).forEach(function (k) { out.push((SKN[k] || k) + '經驗 ' + mult(f.xs[k])); });
    Object.keys(f.wd).forEach(function (k) { out.push('在' + DN[k] + '工作的薪水 ' + mult(f.wd[k])); });
    return out;
  };
  // 天賦的成長階段（0–2）：看相關技能的最高等級。lvOf(技能代號) → 等級
  R.stage = function (t, lvOf) {
    if (!t || typeof lvOf !== 'function') return 0;
    var ks = t.grow === '*' || !Array.isArray(t.grow) ? SKILLS.map(function (x) { return x[0]; }) : t.grow, best = 1;
    ks.forEach(function (k) { var v = Number(lvOf(k)) || 1; if (v > best) best = v; });
    return best >= 50 ? 2 : best >= 20 ? 1 : 0;
  };
  R.talVal = function (e, stage) { return Math.round((e[2] + e[3] * (stage || 0)) * 100) / 100; };
  R.talLines = function (id, stage) {
    var t = byId(TALENTS, id); if (!t) return [];
    return t.fx.map(function (e) {
      var v = mult(R.talVal(e, stage));
      if (e[0] === 'xp') return (e[1] === '*' ? '全部技能' : (SKN[e[1]] || e[1])) + '經驗 ' + v;
      if (e[0] === 'xpt') return W.hm(e[1][0]) + '–' + W.hm(Math.min(1440, e[1][1])) + ' 的技能經驗 ' + v;
      return ({ price: '物價', sell: '賣出價', wage: '薪水', rent: '房租', fans: '粉絲成長' }[e[0]] || e[0]) + ' ' + v;
    });
  };
  // 修正值：st＝{ mode, rules, tal }（tal 空字串＝沒有天賦）；env＝{ min, lv(技能), venueDist(場所 id) }。沒有影響回傳 null
  R.mod = function (st, key, ctx, env) {
    st = st || {}; ctx = ctx || {}; env = env || {};
    var f = R.modeFx(st.mode, st.rules), m = 1, t, stage;
    if (key === 'price' || key === 'sell' || key === 'rent' || key === 'fans') m *= f[key];
    else if (key === 'wage') { m *= f.wage; var vd = ctx.dist || (ctx.venue && typeof env.venueDist === 'function' ? env.venueDist(ctx.venue) : ''); if (vd && isNum(f.wd[vd])) m *= f.wd[vd]; }
    else if (key === 'xp') { m *= f.xp; if (ctx.skill && isNum(f.xs[ctx.skill])) m *= f.xs[ctx.skill]; }
    else return null;
    t = st.tal ? byId(TALENTS, st.tal) : null;
    if (t) {
      stage = R.stage(t, env.lv);
      t.fx.forEach(function (e) {
        var v = R.talVal(e, stage);
        if (e[0] === 'xp') { if (key === 'xp' && (e[1] === '*' || e[1] === ctx.skill)) m *= v; }
        else if (e[0] === 'xpt') { if (key === 'xp' && isNum(env.min) && env.min >= e[1][0] && env.min < e[1][1]) m *= v; }
        else if (e[0] === key) m *= v;
      });
    }
    m = Math.round(m * 1000) / 1000;
    return m === 1 ? null : m;
  };
  // 抽三張天賦卡：seed＝這段人生的種子、n＝第幾次抽（0 第一次、1 重抽）。同樣的種子每次結果一樣（重新整理不會重骰）。
  // 重抽有保底：三張裡至少一張 SR 以上。
  R.draw = function (seed, n) {
    var rnd = W.rng('start.tal:' + ((Number(seed) || 0) >>> 0) + ':' + (n | 0)), out = [], i, r, ri, pool;
    function left(rare) { return TALENTS.filter(function (t) { return t.r === rare && out.indexOf(t.id) < 0; }); }
    for (i = 0; i < 3; i++) {
      r = rnd(); ri = r < ODDS.SSR ? 0 : r < ODDS.SSR + ODDS.SR ? 1 : r < ODDS.SSR + ODDS.SR + ODDS.R ? 2 : 3;
      pool = left(RARES[ri]);
      while (!pool.length) { ri = (ri + 1) % RARES.length; pool = left(RARES[ri]); }
      out.push(pool[Math.min(pool.length - 1, Math.floor(rnd() * pool.length))].id);
    }
    if ((n | 0) >= 1 && !out.some(function (id) { var t = byId(TALENTS, id); return t.r === 'SR' || t.r === 'SSR'; })) {
      pool = left(rnd() < 0.25 ? 'SSR' : 'SR');
      out[2] = pool[Math.min(pool.length - 1, Math.floor(rnd() * pool.length))].id;
    }
    return out;
  };
  R.newDraft = function (st) {
    st = st || {};
    var m = byId(MODES, st.mode);
    return { step: 0, mode: m && !m.soon ? m.id : 'free', rules: R.rules(st.rules), story: '', path: '', fam: '', funds: 20000, rolls: 0, self: 0, pick: '', alloc: {} };
  };
  R.fundsMax = function (d) { return d && d.mode === 'sandbox' ? FUNDS_SAND : FUNDS_MAX; };
  // 這份草稿的起始資金（家庭背景＋人生起點的額外資金）
  R.funds = function (d) {
    var fam = byId(FAMS, d && d.fam), path = byId(PATHS, d && d.path), c = 0;
    if (fam) c += fam.custom ? Math.round(cl(d.funds, 0, R.fundsMax(d)) / 1000) * 1000 : fam.coin;
    if (path && path.coin) c += path.coin;
    return c;
  };
  // 固定的技能點（模式＋起點＋家庭），每項最多 PT_CAP
  R.fixed = function (d) {
    var o = {};
    [byId(MODES, d && d.mode), byId(PATHS, d && d.path), byId(FAMS, d && d.fam)].forEach(function (x) {
      if (x && isObj(x.pts)) Object.keys(x.pts).forEach(function (k) { o[k] = Math.min(PT_CAP, (o[k] || 0) + x.pts[k]); });
    });
    return o;
  };
  R.points = function (d) { var fam = byId(FAMS, d && d.fam), path = byId(PATHS, d && d.path); return PT_BASE + ((fam && fam.free) || 0) + ((path && path.free) || 0); };
  R.used = function (d) { var n = 0, a = (d && d.alloc) || {}; SKILLS.forEach(function (x) { n += Math.max(0, a[x[0]] | 0); }); return n; };
  // 某一項技能還能不能再加一點／減一點
  R.canAdd = function (d, k) { var a = (d && d.alloc) || {}, fx = R.fixed(d); return has(SKN, k) && R.used(d) < R.points(d) && (fx[k] || 0) + (a[k] | 0) < PT_CAP; };
  R.canSub = function (d, k) { var a = (d && d.alloc) || {}; return (a[k] | 0) > 0; };
  // 確認時每項技能拿到的經驗（固定點數＋自己分配的）
  R.skillXp = function (d) {
    var fx = R.fixed(d), a = (d && d.alloc) || {}, o = {};
    SKILLS.forEach(function (x) { var p = Math.min(PT_CAP, (fx[x[0]] || 0) + Math.max(0, a[x[0]] | 0)); if (p > 0) o[x[0]] = p * XP_PT; });
    return o;
  };
  // 目前抽到的三張（還沒抽是空陣列）
  R.cards = function (d, seed) { return d && d.rolls >= 1 ? R.draw(seed, Math.min(2, d.rolls) - 1) : []; };
  // 草稿某一步合不合格（'' 表示可以往下）；step 不給就檢查全部
  R.stepErr = function (d, step, seed) {
    if (!isObj(d)) return '還沒開始設定';
    var m = byId(MODES, d.mode), t;
    if (step === 0 || step == null) {
      if (!m) return '請選一個世界模式';
      if (m.soon) return m.n + '還在' + SOON;
      if (m.story && !byId(STORIES, d.story)) return '請選一段來歷';
    }
    if (step === 1 || step == null) { if (!byId(PATHS, d.path)) return '請選一個人生起點'; }
    if (step === 2 || step == null) { if (!byId(FAMS, d.fam)) return '請選一個家庭背景'; }
    if (step === 3 || step == null) {
      t = byId(TALENTS, d.pick);
      if (!t) return d.rolls || d.self ? '請選一張天賦' : '請先抽卡，或改成自己選';
      if (d.self) { if (t.r !== 'N') return '自己選只能選普通天賦'; }
      else if (R.cards(d, seed).indexOf(t.id) < 0) return '請從抽到的三張裡選';
    }
    if (step === 4 || step == null) {
      if (R.used(d) > R.points(d)) return '技能點分配超過了';
      var fx = R.fixed(d), a = d.alloc || {}, over = SKILLS.filter(function (x) { return (a[x[0]] | 0) < 0 || (fx[x[0]] || 0) + (a[x[0]] | 0) > PT_CAP; });
      if (over.length) return over[0][1] + '超過起始上限了';
    }
    return '';
  };
  // 上一段人生留下的東西（由人生檔案系統寫在裝置上）：只收合格的欄位，數字有上限
  R.legacy = function (o) {
    if (!isObj(o) || o.used) return null;
    var coin = Math.round(cl(isNum(o.coin) ? o.coin : isNum(o.nc) ? o.nc : 0, 0, LEGACY_COIN)), items = [], seen = {};
    (Array.isArray(o.items) ? o.items : Array.isArray(o.keep) ? o.keep : []).forEach(function (x) {
      if (!isObj(x) || !x.n || items.length >= 2) return;
      var id = String(x.id || ''); if (!/^[a-z0-9][a-z0-9_.:-]{0,47}$/i.test(id) || seen[id]) return; seen[id] = 1;
      items.push({ id: id, n: String(x.n).slice(0, 24), cat: String(x.cat || '紀念').slice(0, 8), from: '上一段人生', note: String(x.note || x.story || '').slice(0, 140) });
    });
    if (!coin && !items.length) return null;
    var who = isObj(o.from) ? o.from.name : o.from != null ? o.from : o.name;
    return { coin: coin, items: items, from: String(who || '上一段人生').slice(0, 12) };
  };
  function mergeRep(list) {
    var o = {};
    list.forEach(function (x) { if (x && isObj(x.rep)) Object.keys(x.rep).forEach(function (k) { o[k] = Math.min(10, (o[k] || 0) + x.rep[k]); }); });
    return o;
  }
  // 把草稿算成一筆結算。c＝{ born, coin, day, legacy, card:{ id, n } 身分證收藏 }
  // 回傳 { ok, err, delta（霓幣變化）, fx（其餘變化）, memo, target, lines }
  R.plan = function (d, c, seed) {
    c = c || {};
    var e = R.stepErr(d, null, seed); if (e) return { ok: false, err: e };
    var mode = byId(MODES, d.mode), path = byId(PATHS, d.path), fam = byId(FAMS, d.fam), story = mode.story ? byId(STORIES, d.story) : null, tal = byId(TALENTS, d.pick);
    var lg = c.born ? c.legacy || null : null, target = R.funds(d) + (lg ? lg.coin : 0), delta = c.born ? target - HOST0 : 0;
    if (delta < 0 && (Number(c.coin) || 0) + delta < 0) return { ok: false, err: '你已經花掉一部分起始資金了，這個背景現在選不了（身上要有 ' + W.nc(-delta) + ' 才能調整）' };
    var fx = {}, sk = R.skillXp(d), rep = mergeRep([mode, path, fam, story ? { rep: (function () { var r = {}; r[story.dist] = 8; return r; })() } : null]), items = [], inv = {};
    if (Object.keys(sk).length) fx.skill = sk;
    if (path.attr) fx.attr = cp(path.attr);
    if (Object.keys(rep).length) fx.rep = rep;
    if (story) fx.clues = 1;
    if (c.card && c.card.id) items.push({ id: c.card.id, n: c.card.n, cat: '證件', from: '新霓市市政府', note: c.card.note || '' });
    [fam, path, story].forEach(function (x) { if (x && x.item) items.push({ id: x.item.id, n: x.item.n, cat: '紀念', from: x.n, note: x.item.note }); });
    if (lg) lg.items.forEach(function (x) { if (items.length < 5) items.push(cp(x)); });
    if (items.length) fx.items = items.slice(0, 5);
    [mode, fam].forEach(function (x) { if (x && isObj(x.inv)) Object.keys(x.inv).forEach(function (k) { inv[k] = Math.min(30, (inv[k] || 0) + x.inv[k]); }); });
    if (Object.keys(inv).length) fx.inv = inv;
    fx.flags = { 'start.done': Math.max(1, c.day | 0), 'start.mode': mode.id, 'start.path': path.id, 'start.fam': fam.id, 'start.tal': tal.id };
    return { ok: true, err: '', delta: delta, fx: fx, target: target, legacy: lg, memo: (delta < 0 ? '起始資金調整（' : '起始資金（') + fam.n + '）', mode: mode, path: path, fam: fam, story: story, tal: tal };
  };
  // 世界模式能不能換：換過之後要過 SWITCH_DAYS 個遊戲日
  R.canSwitch = function (st, day) {
    var last = (st && st.modeDay) | 0, left = last ? last + SWITCH_DAYS - (day | 0) : 0;
    return left > 0 ? { ok: false, left: left, err: '世界模式剛調整過，再過 ' + left + ' 天才能換' } : { ok: true, left: 0, err: '' };
  };
  // 市民編號：NC- 加八位數，同一段人生固定
  R.cardNo = function (seed) { return 'NC-' + pad(((Number(seed) || 0) >>> 0) % 99990000 + 2817, 8); };
  // 城市權限等級：六區聲望合計每 60 升一級（1–9）
  R.level = function (rep) { var n = 0; if (isObj(rep)) Object.keys(rep).forEach(function (k) { n += Number(rep[k]) || 0; }); return Math.max(1, Math.min(9, 1 + Math.floor(n / 60))); };
  // 補發／換發身分證：今天辦過就不能再辦
  R.reissue = function (card, snap) {
    if (!snap) return { ok: false, err: '還沒進城' };
    if (card && card.day === snap.day) return { ok: false, err: '今天已經辦過了，明天再來' };
    if (snap.coin < REISSUE_FEE) return { ok: false, err: '霓幣不夠（工本費 ' + W.nc(REISSUE_FEE) + '）' };
    if (snap.min + REISSUE_MIN > 1440) return { ok: false, err: '太晚了，櫃台明天再辦' };
    return { ok: true, err: '' };
  };

  // —— 頭像與身分證（inline SVG 字串，同樣的資料每次畫出來一樣）——
  var SKIN = [['#FCE6D6', '#E8B9A0'], ['#F6D4BC', '#DCA688'], ['#EBC2A0', '#C99070'], ['#D8A680', '#B07552'], ['#B8825C', '#8A583A'], ['#8E5C3E', '#653E28']];
  var IRIS = ['#5B3A29', '#2E5E9E', '#3C8C6E', '#8A4FD8', '#C8508C', '#D89A2E', '#41C8E8', '#9AA3B5'];
  var HAIRC = [['#1E1A22', '#3E3648'], ['#4A2E22', '#7A5040'], ['#B98A5E', '#E2BE8E'], ['#E6E0EE', '#FFFFFF'], ['#7A4FD8', '#B79CFF'], ['#E8509E', '#FF9CCB'], ['#2EB8D8', '#8CEBFF'], ['#C8463E', '#F28A6E']];
  var OUTC = [['#1C2238', '#41E8FF'], ['#3A3A56', '#FF9CCB'], ['#202634', '#E8ECF4'], ['#24365E', '#FFD86B'], ['#EDE8E0', '#FF5F6D'], ['#C9A88A', '#FFF4E4'], ['#E6ECF4', '#5E9C8C']];
  var HAIR_LONG = [1, 19, 20], HAIR_MID = [2, 4, 13, 14, 16, 17, 18], HAIR_PONY = [3], HAIR_CURL = [5, 15], HAIR_SPIKE = [11], HAIR_BUZZ = [10, 21];
  function ix(v, n) { v = Math.round(Number(v) || 0); return v < 0 || v >= n ? 0 : v; }
  // 100×120 的半身像（只有內容，不含 <svg>）
  R.avatarInner = function (av) {
    av = isObj(av) ? av : {};
    var sk = SKIN[ix(av.skin, 6)], hc = HAIRC[ix(av.hc, 8)], ir = IRIS[ix(av.iris, 8)], oc = OUTC[ix(av.outfit, 7)], hb = ix(av.hb, 22), hf = ix(av.hf, 22), face = ix(av.face, 4), eyes = ix(av.eyes, 4), brow = ix(av.brow, 4), mouth = ix(av.mouth, 4), acc = ix(av.acc, 7), o = [];
    // 後髮
    if (HAIR_LONG.indexOf(hb) >= 0) o.push('<path d="M21 52C18 22 35 9 50 9C65 9 82 22 79 52L83 104C75 110 67 108 65 101L35 101C33 108 25 110 17 104Z" fill="' + hc[0] + '"/>');
    else if (HAIR_MID.indexOf(hb) >= 0) o.push('<path d="M22 50C20 22 36 10 50 10C64 10 80 22 78 50L80 80C74 86 67 84 65 78L35 78C33 84 26 86 20 80Z" fill="' + hc[0] + '"/>');
    else if (HAIR_CURL.indexOf(hb) >= 0) o.push('<path d="M20 56C12 44 16 28 26 22C30 12 42 7 51 10C61 6 74 12 77 22C86 30 88 46 80 58C82 72 74 80 67 76L33 76C26 80 18 72 20 56Z" fill="' + hc[0] + '"/>');
    else o.push('<path d="M23 50C21 23 36 11 50 11C64 11 79 23 77 50C75 40 71 34 65 30L35 30C29 34 25 40 23 50Z" fill="' + hc[0] + '"/>');
    if (HAIR_PONY.indexOf(hb) >= 0 || hb === 20) o.push('<path d="M66 20C88 18 93 50 85 78C83 85 76 85 76 78C82 58 79 38 65 30Z" fill="' + hc[0] + '"/>');
    // 衣服與脖子
    o.push('<path d="M10 120C12 98 29 90 50 90C71 90 88 98 90 120Z" fill="' + oc[0] + '"/>');
    o.push('<path d="M40 91L50 104L60 91" fill="none" stroke="' + oc[1] + '" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>');
    o.push('<rect x="43.5" y="74" width="13" height="19" rx="5.5" fill="' + sk[1] + '"/>');
    // 臉
    o.push('<path d="' + ['M50 21C66 21 74 33 74 49C74 65 64 80 50 82C36 80 26 65 26 49C26 33 34 21 50 21Z', 'M50 22C68 22 76 34 76 50C76 66 65 79 50 80C35 79 24 66 24 50C24 34 32 22 50 22Z', 'M50 21C66 21 74 33 74 48C74 62 66 74 56 81C52 83 48 83 44 81C34 74 26 62 26 48C26 33 34 21 50 21Z', 'M50 19C65 19 73 32 73 49C73 67 63 83 50 85C37 83 27 67 27 49C27 32 35 19 50 19Z'][face] + '" fill="' + sk[0] + '"/>');
    o.push('<ellipse cx="33" cy="60" rx="4.5" ry="2.6" fill="#FF9CA8" opacity=".32"/><ellipse cx="67" cy="60" rx="4.5" ry="2.6" fill="#FF9CA8" opacity=".32"/>');
    // 眼睛（四種眼型：高度與傾斜不同）
    var ry = [5.2, 4.2, 4.4, 3.4][eyes], tilt = [0, -6, 8, -12][eyes];
    [[39, 1], [61, -1]].forEach(function (p) {
      o.push('<g transform="rotate(' + tilt * p[1] + ' ' + p[0] + ' 51)"><ellipse cx="' + p[0] + '" cy="51" rx="5.4" ry="' + ry + '" fill="#fff"/><circle cx="' + p[0] + '" cy="51.4" r="' + Math.min(3.6, ry - 0.2) + '" fill="' + ir + '"/><circle cx="' + p[0] + '" cy="51.4" r="1.5" fill="#15101F"/><circle cx="' + (p[0] + 1.3) + '" cy="50" r=".9" fill="#fff"/><path d="M' + (p[0] - 5.6) + ' ' + (51 - ry * 0.55) + 'Q' + p[0] + ' ' + (51 - ry - 1.6) + ' ' + (p[0] + 5.6) + ' ' + (51 - ry * 0.55) + '" fill="none" stroke="#2A2030" stroke-width="1.3" stroke-linecap="round"/></g>');
    });
    // 眉毛
    var bw = [1.5, 1.5, 2.4, 1][brow], by = brow === 1 ? -2 : 0;
    o.push('<path d="M33.5 43Q39 ' + (40.5 + by) + ' 44.5 42.5M55.5 42.5Q61 ' + (40.5 + by) + ' 66.5 43" fill="none" stroke="' + hc[0] + '" stroke-width="' + bw + '" stroke-linecap="round"/>');
    // 嘴
    o.push(['<path d="M45 68Q50 71 55 68" fill="none" stroke="#B0566A" stroke-width="1.5" stroke-linecap="round"/>', '<path d="M44.5 67Q50 73 55.5 67Z" fill="#D8707F"/>', '<path d="M44 67Q47 70 50 67.4Q53 70 56 67" fill="none" stroke="#B0566A" stroke-width="1.5" stroke-linecap="round"/>', '<path d="M47 68Q50 69.6 53 68" fill="none" stroke="#B0566A" stroke-width="1.5" stroke-linecap="round"/>'][mouth]);
    // 前髮
    if (HAIR_BUZZ.indexOf(hf) >= 0) o.push('<path d="M26 44C27 28 38 19 50 19C62 19 73 28 74 44C70 34 62 28 50 28C38 28 30 34 26 44Z" fill="' + hc[0] + '"/>');
    else if (HAIR_SPIKE.indexOf(hf) >= 0) o.push('<path d="M24 47L21 34L28 33L27 22L36 23L38 12L46 18L52 8L57 18L66 13L67 24L76 24L73 34L80 36L76 47C72 38 66 32 58 32L50 38L44 32C34 32 28 38 24 47Z" fill="' + hc[0] + '"/>');
    else if (HAIR_CURL.indexOf(hf) >= 0) o.push('<path d="M24 48C20 38 24 26 32 22C36 14 46 12 52 16C60 12 70 16 72 24C79 30 80 40 76 48C73 40 68 36 62 37C58 33 52 33 49 37C44 33 37 34 34 38C29 39 26 43 24 48Z" fill="' + hc[0] + '"/>');
    else if (hf % 3 === 1) o.push('<path d="M25 48C24 28 36 16 50 16C64 16 76 28 75 48C72 38 66 32 60 30C56 36 50 39 44 39C48 36 50 32 50 29C42 30 30 36 25 48Z" fill="' + hc[0] + '"/>');
    else if (hf % 3 === 2) o.push('<path d="M25 48C24 28 36 16 50 16C64 16 76 28 75 48C73 40 69 34 63 31C60 36 55 38 51 37L50 30L49 37C45 38 40 36 37 31C31 34 27 40 25 48Z" fill="' + hc[0] + '"/>');
    else o.push('<path d="M25 48C24 28 36 16 50 16C64 16 76 28 75 48C72 40 68 35 62 32C58 38 50 41 40 40C34 40 28 43 25 48Z" fill="' + hc[0] + '"/>');
    o.push('<path d="M34 24C40 19 48 18 56 19" fill="none" stroke="' + hc[1] + '" stroke-width="1.6" stroke-linecap="round" opacity=".7"/>');
    // 配件
    if (acc === 1) o.push('<g fill="none" stroke="#DDE2FF" stroke-width="1.3"><circle cx="39" cy="51" r="7"/><circle cx="61" cy="51" r="7"/><path d="M46 51h8"/></g>');
    else if (acc === 2) o.push('<path d="M27 47C42 42 58 42 73 47L73 54C58 50 42 50 27 54Z" fill="#41E8FF" opacity=".5" stroke="#8FF6FF" stroke-width="1"/>');
    else if (acc === 3) o.push('<path d="M24 52V44A26 26 0 0 1 76 44V52" fill="none" stroke="#C9CFEE" stroke-width="2.6"/><rect x="20" y="48" width="7" height="13" rx="3" fill="#9B6BFF"/><rect x="73" y="48" width="7" height="13" rx="3" fill="#9B6BFF"/>');
    else if (acc === 4) o.push('<circle cx="25.5" cy="60" r="2.2" fill="#8FF6FF"/><circle cx="74.5" cy="60" r="2.2" fill="#8FF6FF"/>');
    else if (acc === 5) o.push('<path d="M29 58l8 2M29 62l8 1M71 58l-8 2M71 62l-8 1" stroke="#8FF6FF" stroke-width="1.3" stroke-linecap="round"/>');
    else if (acc === 6) o.push('<path d="M24 36A26 22 0 0 1 76 36Z" fill="' + oc[1] + '"/><path d="M20 36H82" stroke="' + oc[1] + '" stroke-width="4" stroke-linecap="round"/>');
    return o.join('');
  };
  R.avatarSvg = function (av) { return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 120" role="img" aria-label="市民頭像">' + R.avatarInner(av) + '</svg>'; };
  // 身分證：c＝{ no, name, dist, issued（發證日文字）, level, n（第幾次發證）, av }
  R.cardSvg = function (c) {
    c = c || {};
    var no = String(c.no || 'NC-00000000'), col = DC[c.dist] || '#8FF6FF', h = W.hash(no), bars = '', x = 196, i;
    for (i = 0; i < 30; i++) { var bw = 1 + ((h >>> (i % 16)) & 1) + ((h >>> ((i * 5) % 24)) & 1) * 0.8; bars += '<rect x="' + x.toFixed(1) + '" y="176" width="' + bw.toFixed(1) + '" height="16" fill="#DDE2FF" opacity=".8"/>'; x += bw + 1.3; if (x > 318) break; }
    var F = 'font-family="Noto Sans TC,PingFang TC,Microsoft JhengHei,system-ui,sans-serif"', FE = 'font-family="Orbitron,Noto Sans TC,system-ui,sans-serif"';
    function lab(lx, y, t) { return '<text x="' + lx + '" y="' + y + '" ' + F + ' font-size="7.6" fill="#9AA3C6" letter-spacing=".5">' + esc(t) + '</text>'; }
    function val(lx, y, t, sz, fill) { return '<text x="' + lx + '" y="' + y + '" ' + F + ' font-size="' + (sz || 13) + '" font-weight="700" fill="' + (fill || '#F2F4FF') + '">' + esc(t) + '</text>'; }
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 340 214" role="img" aria-label="新霓市市民身分證 ' + esc(c.name) + ' ' + esc(no) + '">' +
      '<defs><linearGradient id="nsg1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1B1446"/><stop offset=".55" stop-color="#241A5C"/><stop offset="1" stop-color="#0E2C4A"/></linearGradient>' +
      '<linearGradient id="nsg2" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#FF4FD8"/><stop offset=".5" stop-color="#9B6BFF"/><stop offset="1" stop-color="#41E8FF"/></linearGradient>' +
      '<linearGradient id="nsg3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + col + '" stop-opacity=".55"/><stop offset="1" stop-color="#1A1440" stop-opacity=".9"/></linearGradient>' +
      '<clipPath id="nsph"><rect x="18" y="62" width="92" height="110" rx="10"/></clipPath></defs>' +
      '<rect x="1" y="1" width="338" height="212" rx="16" fill="url(#nsg1)" stroke="rgba(190,200,255,.35)" stroke-width="1.2"/>' +
      '<rect x="1" y="1" width="338" height="5" rx="2.5" fill="url(#nsg2)"/>' +
      '<circle cx="292" cy="46" r="60" fill="' + col + '" opacity=".08"/><circle cx="300" cy="150" r="90" fill="#FF4FD8" opacity=".05"/>' +
      '<text x="18" y="24" ' + FE + ' font-size="7.4" fill="#8FF6FF" letter-spacing="1.6">NEON CITY MUNICIPAL GOVERNMENT</text>' +
      '<text x="18" y="43" ' + F + ' font-size="16" font-weight="900" fill="#F2F4FF" letter-spacing="1">新霓市市民身分證</text>' +
      '<text x="18" y="54" ' + FE + ' font-size="6.4" fill="#A9B3D8" letter-spacing="1.4">CITIZEN IDENTITY CARD</text>' +
      '<text x="322" y="24" text-anchor="end" ' + FE + ' font-size="9" font-weight="700" fill="' + col + '">NC / ID</text>' +
      '<rect x="18" y="62" width="92" height="110" rx="10" fill="url(#nsg3)"/>' +
      '<g clip-path="url(#nsph)"><g transform="translate(18 64) scale(.92)">' + R.avatarInner(c.av) + '</g></g>' +
      '<rect x="18" y="62" width="92" height="110" rx="10" fill="none" stroke="rgba(255,255,255,.3)" stroke-width="1"/>' +
      lab(124, 74, '姓名 NAME') + val(124, 92, c.name || '新市民', 17) +
      lab(124, 110, '居住行政區') + val(124, 125, DN[c.dist] || '新霓市', 12.5, col) +
      lab(228, 110, '城市權限') + val(228, 125, 'LEVEL ' + pad(c.level || 1, 2), 12.5) +
      lab(124, 142, '市民編號') + '<text x="124" y="158" ' + FE + ' font-size="13.5" font-weight="700" fill="#F2F4FF" letter-spacing="1">' + esc(no) + '</text>' +
      lab(228, 142, '身分狀態') + val(228, 157, '正式市民', 12.5, '#9BE38B') +
      lab(18, 186, '發證日期') + '<text x="18" y="198" ' + F + ' font-size="9.6" font-weight="700" fill="#DDE2FF">' + esc(c.issued || '') + (c.n > 1 ? '（第 ' + (c.n | 0) + ' 次發證）' : '') + '</text>' +
      bars +
      '<text x="170" y="208.5" text-anchor="middle" ' + F + ' font-size="6.4" fill="#8F98BE" letter-spacing=".6">僅供新霓市遊戲世界使用 · 虛構遊戲證件示意</text>' +
      '</svg>';
  };

  // —— 入城演出的時間軸 ——
  // t 秒 → { k: 場景代號, p: 這一幕的進度 0–1, i: 六區掠影的第幾區, pi: 那一區的進度 }
  R.scene = function (t) {
    t = cl(t, 0, INTRO_SEC);
    var s = SCENES[SCENES.length - 1], i;
    for (i = 0; i < SCENES.length; i++) if (t < SCENES[i][2]) { s = SCENES[i]; break; }
    var p = cl((t - s[1]) / (s[2] - s[1]), 0, 1), o = { k: s[0], p: p, i: 0, pi: 0 };
    if (s[0] === 'dist') { var x = p * TOUR.length; o.i = Math.min(TOUR.length - 1, Math.floor(x)); o.pi = cl(x - o.i, 0, 1); }
    return o;
  };
  R.caption = function (sc) {
    if (sc.k === 'out') return '列車穿過城市外圍的長橋';
    if (sc.k === 'win') return '車窗外，新霓市的天際線亮了起來';
    if (sc.k === 'dist') return DN[TOUR[sc.i]] + ' · ' + TOUR_T[TOUR[sc.i]];
    if (sc.k === 'sta') return '列車進站：新霓市中央車站';
    return '歡迎來到新霓市';
  };

  // —— 離線 ——
  R.away = function (ms) {
    var m = Math.max(0, Math.floor((Number(ms) || 0) / 60000)), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), r = m % 60;
    if (d > 0) return d + ' 天' + (h ? ' ' + h + ' 小時' : '');
    if (h > 0) return h + ' 小時' + (r ? ' ' + r + ' 分' : '');
    return r + ' 分鐘';
  };
  // 回來時的說明（只有文字）：snap、離開了幾毫秒
  R.awayLines = function (snap, ms) {
    var out = [], s = snap || {}, min = Number(s.min) || 0, tod = min < 300 ? 'night' : min < 480 ? 'dawn' : min < 1020 ? 'day' : min < 1170 ? 'dusk' : 'night';
    var rnd = W.rng('start.away:' + (s.day | 0) + ':' + Math.floor((Number(ms) || 0) / 600000)), pool = AMBIENT[tod].slice(), i;
    for (i = 0; i < 2 && pool.length; i++) out.push(pool.splice(Math.min(pool.length - 1, Math.floor(rnd() * pool.length)), 1)[0]);
    return out;
  };

  // —— 存檔欄位、匯出與匯入 ——
  var SAVE_KEYS = ['v', 'av', 'attr', 'me', 'day', 'min', 'ap', 'coin', 'en', 'food', 'mood', 'fans', 'clues', 'wx', 'dist', 'loc', 'home', 'nst', 'ta', 'taMet', 'job', 'course', 'courses', 'hob', 'hobF', 'biz', 'ent', 'goals', 'visited', 'today', 'evDone', 'ext', 'rep', 'flags', 'items', 'inv', 'skill', 'log', 'feed', 'hub'];
  // 檢查一份存檔的樣子對不對；回傳 { ok, err, save（只留本體認得的欄位） }
  R.checkSave = function (v) {
    function bad(m) { return { ok: false, err: m, save: null }; }
    if (!isObj(v)) return bad('這不是新霓市的存檔');
    if (v.v !== 1) return bad('存檔版本不對');
    if (!isObj(v.me) || typeof v.me.name !== 'string') return bad('存檔裡沒有市民資料');
    if (!isInt(v.day) || v.day < 1 || v.day > 100000) return bad('存檔的天數不對');
    if (!isInt(v.min) || v.min < 0 || v.min > 1440) return bad('存檔的時間不對');
    if (!isNum(v.coin) || v.coin < 0) return bad('存檔的霓幣不對');
    if (DIST.indexOf(v.dist) < 0) return bad('存檔的所在地區不對');
    if (!isInt(v.loc) || v.loc < 0 || v.loc > 7) return bad('存檔的所在地點不對');
    if (!isObj(v.attr) || !isObj(v.av)) return bad('存檔缺少角色資料');
    if (!isNum(v.en) || !isNum(v.food) || !isNum(v.mood) || !isInt(v.ap)) return bad('存檔缺少狀態數值');
    var objs = ['ext', 'rep', 'flags', 'inv', 'skill', 'nst', 'ta', 'taMet', 'visited', 'today', 'courses', 'hob', 'goals', 'evDone'], arrs = ['items', 'log', 'feed'], i, k;
    for (i = 0; i < objs.length; i++) { k = objs[i]; if (v[k] != null && !isObj(v[k])) return bad('存檔的欄位格式不對：' + k); }
    for (i = 0; i < arrs.length; i++) { k = arrs[i]; if (v[k] != null && !Array.isArray(v[k])) return bad('存檔的欄位格式不對：' + k); }
    if (!isObj(v.ta) || !isObj(v.today)) return bad('存檔缺少必要的欄位');
    var out = {}; SAVE_KEYS.forEach(function (key) { if (v[key] !== undefined) out[key] = v[key]; });
    return { ok: true, err: '', save: cp(out) };
  };
  // 存檔摘要（顯示在欄位上）
  R.sum = function (v) {
    v = v || {};
    var me = isObj(v.me) ? v.me : {}, c = W.cal(v.day || 1);
    return { name: String(me.name || '新住民').slice(0, 12), day: v.day | 0, date: c.text, hm: W.hm(v.min | 0), coin: Math.round(Number(v.coin) || 0), dist: DIST.indexOf(v.dist) >= 0 ? v.dist : '', age: isNum(me.age) ? me.age : null };
  };
  R.sumText = function (s) { return s ? s.name + ' · 第 ' + s.day + ' 天' : ''; };
  // 把存檔包成一格（字串）；at＝現實時間（毫秒）
  R.slotPack = function (save, at) {
    var r = R.checkSave(save); if (!r.ok) return { ok: false, err: r.err, text: '' };
    return { ok: true, err: '', text: JSON.stringify({ v: 1, at: Math.round(Number(at) || 0), sum: R.sum(r.save), save: r.save }) };
  };
  R.slotRead = function (text) {
    if (!text) return null;
    var o = null; try { o = JSON.parse(text); } catch (e) { return { ok: false, err: '這一格的資料壞了', at: 0, sum: null, save: null, size: String(text).length }; }
    if (!isObj(o) || o.v !== 1) return { ok: false, err: '這一格的資料壞了', at: 0, sum: null, save: null, size: String(text).length };
    var r = R.checkSave(o.save);
    return { ok: r.ok, err: r.err, at: Number(o.at) || 0, sum: r.ok ? R.sum(r.save) : null, save: r.save, size: String(text).length };
  };
  // 匯出檔的內容（字串）與檔名
  R.exportDoc = function (save, at) {
    var r = R.checkSave(save); if (!r.ok) return { ok: false, err: r.err, text: '', name: '' };
    var s = R.sum(r.save), nm = s.name.replace(/[^\w一-鿿]+/g, '').slice(0, 12) || 'citizen';
    return { ok: true, err: '', text: JSON.stringify({ app: 'neon-city', kind: 'save', v: 1, at: Math.round(Number(at) || 0), sum: s, save: r.save }), name: 'neoncity-' + nm + '-day' + s.day + '.json' };
  };
  // 匯入：驗證檔案內容；可以是匯出檔，也可以是本體存檔原本的樣子
  R.importDoc = function (text) {
    function bad(m) { return { ok: false, err: m, save: null, sum: null, at: 0 }; }
    if (typeof text !== 'string' || !text.trim()) return bad('檔案是空的');
    if (text.length > MAXFILE) return bad('檔案太大了（上限約 4 MB）');
    var o = null; try { o = JSON.parse(text); } catch (e) { return bad('這個檔案不是 JSON 格式'); }
    if (!isObj(o)) return bad('這不是新霓市的存檔');
    var sv = o;
    if (o.app !== undefined || o.kind !== undefined || o.save !== undefined) {
      if (o.app !== 'neon-city' || o.kind !== 'save') return bad('這不是新霓市的存檔匯出檔');
      sv = o.save;
    }
    var r = R.checkSave(sv); if (!r.ok) return bad(r.err);
    return { ok: true, err: '', save: r.save, sum: R.sum(r.save), at: Number(o.at) || 0 };
  };
  // 文字表裡不能出現的詞（測試用）
  R.texts = function () {
    var out = [];
    function walk(v) { if (typeof v === 'string') out.push(v); else if (Array.isArray(v)) v.forEach(walk); else if (isObj(v)) Object.keys(v).forEach(function (k) { walk(v[k]); }); }
    [MODES, STORIES, PATHS, FAMS, TALENTS, STEPS, OFFS, AMBIENT, TOUR_T, DN].forEach(walk);
    return out;
  };
  R.BAN = BAN;

  /*__PART_B__*/
})();
