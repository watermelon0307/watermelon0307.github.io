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
    // 沙盒：物價調低時賣出價跟著低（不然買進來馬上賣掉就賺到差價）；物價調高時賣出價不跟著漲
    if (m.custom) { var r = R.rules(rules); o.price = r.price; o.wage = r.wage; o.rent = r.rent; o.xp = r.xp; o.sell = Math.min(1, r.price); }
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
    var sfx = '-' + (h >>> 0).toString(36) + '-' + dk(c.dist) + (c.n | 0);   // 同一頁有好幾張證件時，漸層的 id 不會互相搶
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 340 214" role="img" aria-label="新霓市市民身分證 ' + esc(c.name) + ' ' + esc(no) + '">' +
      '<defs><linearGradient id="nsg1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1B1446"/><stop offset=".55" stop-color="#241A5C"/><stop offset="1" stop-color="#0E2C4A"/></linearGradient>' +
      '<linearGradient id="nsg2" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#FF4FD8"/><stop offset=".5" stop-color="#9B6BFF"/><stop offset="1" stop-color="#41E8FF"/></linearGradient>' +
      '<linearGradient id="nsg3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + col + '" stop-opacity=".55"/><stop offset="1" stop-color="#1A1440" stop-opacity=".9"/></linearGradient>' +
      '<radialGradient id="nsg4" cx=".86" cy=".22" r=".5"><stop offset="0" stop-color="' + col + '" stop-opacity=".16"/><stop offset="1" stop-color="' + col + '" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="nsg5" cx=".88" cy=".7" r=".6"><stop offset="0" stop-color="#FF4FD8" stop-opacity=".09"/><stop offset="1" stop-color="#FF4FD8" stop-opacity="0"/></radialGradient>' +
      '<clipPath id="nsph"><rect x="18" y="62" width="92" height="110" rx="10"/></clipPath></defs>' +
      '<rect x="1" y="1" width="338" height="212" rx="16" fill="url(#nsg1)" stroke="rgba(190,200,255,.35)" stroke-width="1.2"/>' +
      '<rect x="1" y="1" width="338" height="5" rx="2.5" fill="url(#nsg2)"/>' +
      '<rect x="1" y="1" width="338" height="212" rx="16" fill="url(#nsg4)"/><rect x="1" y="1" width="338" height="212" rx="16" fill="url(#nsg5)"/>' +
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
      '</svg>').replace(/"(ns(?:g\d|ph))"/g, '"$1' + sfx + '"').replace(/url\(#(ns(?:g\d|ph))\)/g, 'url(#$1' + sfx + ')');
  };
  function dk(d) { return DIST.indexOf(d) >= 0 ? d : 'x'; }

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
    // 內容的型別（被改壞或截斷的存檔讀進去會讓城市出錯，先擋下來）
    if (v.me.name.length > 40 || v.coin > 1e12) return bad('存檔的市民資料不對');
    function nums(o, min) { var ks = Object.keys(o || {}), j; for (j = 0; j < ks.length; j++) { var x = o[ks[j]]; if (!isNum(x) || (min != null && x < min)) return ks[j]; } return ''; }
    if (nums(v.attr)) return bad('存檔的能力數值不對');
    if (v.inv && (nums(v.inv, 0) || Object.keys(v.inv).length > 2000)) return bad('存檔的背包內容不對');
    if (v.skill && nums(v.skill, 0)) return bad('存檔的技能數值不對');
    if (v.rep && nums(v.rep)) return bad('存檔的地區聲望不對');
    if (v.items && v.items.some(function (x) { return !isObj(x) || typeof x.id !== 'string'; })) return bad('存檔的收藏內容不對');
    if (v.hub != null && !isObj(v.hub)) return bad('存檔的欄位格式不對：hub');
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
  // 匯出檔的內容（字串）與檔名（檔名只用英數字：有些瀏覽器遇到中文檔名會改成「download」）
  R.exportDoc = function (save, at) {
    var r = R.checkSave(save); if (!r.ok) return { ok: false, err: r.err, text: '', name: '' };
    var s = R.sum(r.save), nm = s.name.replace(/[^A-Za-z0-9_-]+/g, '').slice(0, 12) || ('c' + ((W.hash(s.name) >>> 0) % 100000));
    return { ok: true, err: '', text: JSON.stringify({ app: 'neon-city', kind: 'save', v: 1, at: Math.round(Number(at) || 0), sum: s, save: r.save }), name: 'neoncity-' + nm + '-day' + s.day + '.json' };
  };
  // 匯入：驗證檔案內容；可以是匯出檔，也可以是本體存檔原本的樣子
  R.importDoc = function (text) {
    function bad(m) { return { ok: false, err: m, save: null, sum: null, at: 0 }; }
    if (typeof text !== 'string') return bad('檔案是空的');
    if (text.length > MAXFILE) return bad(R.TOO_BIG);
    if (!text.trim()) return bad('檔案是空的');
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
  R.TOO_BIG = '檔案太大了（上限約 4 MB）';
  // 起始技能經驗要照畫面上寫的給：別的系統的經驗倍率（新聞、裝備…）在結算時會再乘一次，所以先換算回去。
  // v＝要給的經驗、m＝別的系統現在的倍率；回傳送進 fx.skill 的數字（1–60，四捨五入後最接近 v）
  R.xpPre = function (v, m) {
    v = Math.max(1, Math.min(60, Math.round(v))); m = isNum(m) && m > 0 ? m : 1;
    if (m === 1) return v;
    var best = v, diff = Infinity, a, got;
    for (a = 1; a <= 60; a++) { got = Math.min(60, Math.round(a * m)); if (Math.abs(got - v) < diff) { diff = Math.abs(got - v); best = a; } if (got > v) break; }
    return best;
  };

  // ================= 執行期共用 =================
  function N() { return G.NeonUI; }
  function S() { return W.store('start', R.blank); }
  function inCity(s) { s = s || W.snap(); return !!s && s.scr === 'city'; }
  function LS() { try { return G.localStorage || null; } catch (e) { return null; } }
  function lsGet(k) { var ls = LS(); if (!ls) return null; try { return ls.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { var ls = LS(); if (!ls) return false; try { ls.setItem(k, v); return true; } catch (e) { return false; } }
  function lsDel(k) { var ls = LS(); if (!ls) return false; try { ls.removeItem(k); return true; } catch (e) { return false; } }
  function toast(t) { try { if (W.H && t) W.H.toast(t); } catch (e) {} }
  function hlog(t) { try { if (W.H && t) W.H.log(t, 'sys'); } catch (e) {} }
  function refresh() { try { if (W.H && W.H.refresh) W.H.refresh(); } catch (e) {} }
  function now() { return Date.now(); }
  function newSeed(s) { return W.hash(now() + ':' + ((s && s.me && s.me.name) || '') + ':' + Math.random()) || 1; }
  function dateText(day) { var c = W.cal(day || 1); return '市民' + (c.y === 1 ? '元' : c.y) + '年 ' + c.m + ' 月 ' + c.d + ' 日'; }
  function venueName(ctx) { var v = ctx && ctx.venue; if (isObj(v)) return String(v.name || ''); if (typeof v === 'string') { var x = W.venue(v); return x ? x.name : ''; } return ''; }
  function atCounter(ctx) { return !!(ctx && (ctx.venue || ctx.obj)); }
  function done(ctx, changed) { try { if (ctx && typeof ctx.done === 'function') ctx.done(!!changed); } catch (e) {} }

  // —— 修正值（世界模式＋天賦）——
  var ENV = null;
  function env() {
    var t = now();
    if (ENV && t - ENV.at < 1500) return ENV;
    var s = W.snap(); if (!s || s.scr !== 'city') return null;
    var sk = s.skill || {}, dk = s.dist;
    ENV = { at: t, min: s.min, lv: function (k) { return R.lv(sk[k] || 0); }, venueDist: function (id) { var v = W.venue(id); return v ? (v.dist === '*' ? dk : v.dist) : ''; } };
    return ENV;
  }
  var QUIET = 0;   // 新人生設定結算起始技能經驗的那一下，自己的倍率先不算（起始經驗照畫面上寫的給）
  function modFn(key, ctx) {
    if (QUIET) return null;
    if (key !== 'price' && key !== 'sell' && key !== 'wage' && key !== 'rent' && key !== 'xp' && key !== 'fans') return null;
    var e = env(); if (!e) return null;
    var x = S().get();
    return R.mod({ mode: x.mode, rules: x.rules, tal: x.done ? x.tal : '' }, key, ctx, e);
  }
  // 結算時實際會拿到的經驗（別的系統的經驗倍率照算，自己的不算；跟 W.apply 的算法一樣）
  function xpOther(k) { var m = 1; QUIET++; try { m = W.mod('xp', { skill: k }); } finally { QUIET--; } return m; }
  function xpShown(k, v) { var m = xpOther(k); return Math.max(1, Math.min(60, Math.round(R.xpPre(v, m) * m))); }
  // 送進結算的技能經驗：先把別的系統的倍率換算回去，結算之後剛好是畫面上寫的數字
  function xpFx(sk) { var o = {}; Object.keys(sk || {}).forEach(function (k) { o[k] = R.xpPre(sk[k], xpOther(k)); }); return o; }
  function curMode() { var x = inCity() ? S().get() : null, m = byId(MODES, x && x.mode) || MODES[0]; return m; }
  function curTalent() { var x = inCity() ? S().get() : null; return x && x.done && x.tal ? byId(TALENTS, x.tal) : null; }
  function talStage(t) { var e = env(); return t && e ? R.stage(t, e.lv) : 0; }

  // —— 樣式（第一次要畫東西時才放進頁面）——
  var CSS = [
    '.nui-row.ns-on{box-shadow:inset 0 0 0 2px #8FF6FF,0 0 18px -6px #41E8FF;background:rgba(65,232,255,.10)}',
    '.ns-tags{display:flex;flex-wrap:wrap;gap:6px;margin:6px 2px 10px}',
    '.ns-tag{font-size:11.5px;line-height:18px;padding:2px 9px;border-radius:10px;background:rgba(143,246,255,.12);color:#BFF8FF;box-shadow:inset 0 0 0 1px rgba(143,246,255,.25)}',
    '.ns-tag.b{background:rgba(255,216,107,.12);color:#FFE7A6;box-shadow:inset 0 0 0 1px rgba(255,216,107,.28)}',
    '.ns-prog{display:flex;gap:5px;margin:2px 2px 10px}.ns-prog i{flex:1;height:5px;border-radius:3px;background:rgba(255,255,255,.1)}.ns-prog i.on{background:linear-gradient(90deg,#FF4FD8,#41E8FF)}',
    '.ns-sec{font-family:Orbitron,"Noto Sans TC",sans-serif;font-size:11px;letter-spacing:.2em;color:#8FF6FF;margin:16px 2px 6px}',
    '.ns-step{display:flex;align-items:center;gap:8px;min-height:52px;padding:4px 6px 4px 14px;border-radius:16px;background:rgba(0,0,0,.28);box-shadow:inset 0 0 0 1px rgba(190,200,255,.12);margin:6px 0}',
    '.ns-step .l{flex:1;min-width:0}.ns-step .l b{display:block;font-size:14.5px;font-weight:700}.ns-step .l span{display:block;font-size:11.5px;line-height:16px;color:#9AA3C6}',
    '.ns-step .v{flex:none;min-width:58px;text-align:center;font-size:14px;font-weight:700;color:#F2F4FF}',
    '.ns-sb{flex:none;width:44px;height:44px;border-radius:14px;border:0;font:inherit;font-size:20px;font-weight:700;color:#F2F4FF;background:rgba(255,255,255,.08);box-shadow:inset 0 0 0 1px rgba(190,200,255,.2);cursor:pointer}.ns-sb[disabled]{opacity:.32;cursor:default}',
    '.ns-cards{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:10px 0}',
    '.ns-tc{display:flex;flex-direction:column;align-items:center;gap:4px;min-height:176px;padding:12px 6px 10px;border-radius:18px;border:0;font:inherit;color:#F2F4FF;text-align:center;cursor:pointer;background:linear-gradient(170deg,rgba(255,255,255,.12),rgba(255,255,255,.02));box-shadow:inset 0 0 0 1px rgba(190,200,255,.22)}',
    '.ns-tc .r{font-family:Orbitron,"Noto Sans TC",sans-serif;font-size:15px;font-weight:900;letter-spacing:.1em}.ns-tc .ty{font-size:10.5px;color:#A9B3D8}.ns-tc .n{font-size:15px;font-weight:900;line-height:20px;margin-top:6px}.ns-tc .d{font-size:11px;line-height:16px;color:#C9CFEE}',
    '.ns-tc .g{width:46px;height:46px;border-radius:23px;display:flex;align-items:center;justify-content:center;font-size:22px;background:radial-gradient(circle at 35% 30%,rgba(255,255,255,.35),rgba(255,255,255,.04) 70%)}',
    '.ns-tc[aria-pressed="true"]{box-shadow:inset 0 0 0 2px #8FF6FF,0 0 22px -6px #41E8FF;background:linear-gradient(170deg,rgba(65,232,255,.22),rgba(155,107,255,.10))}',
    '.ns-tc.SSR{box-shadow:inset 0 0 0 1px rgba(255,216,107,.7)}.ns-tc.SR{box-shadow:inset 0 0 0 1px rgba(255,156,203,.6)}',
    '.ns-idc{border-radius:16px;overflow:hidden;margin:10px 0;box-shadow:0 16px 40px -16px rgba(65,232,255,.55)}.ns-idc svg{display:block;width:100%;height:auto}',
    '.ns-row2{display:flex;gap:8px;margin:8px 0}.ns-row2>*{flex:1}',
    '.ns-warn{font-size:13px;line-height:20px;color:#FFD9A0;background:rgba(255,216,107,.1);box-shadow:inset 0 0 0 1px rgba(255,216,107,.3);border-radius:14px;padding:10px 12px;margin:10px 0}',
    '.ns-savr{display:flex;gap:12px;align-items:center}.ns-savt{flex:1;min-width:0}',
    '.ns-sav{flex:none;width:54px;height:64px;border-radius:14px;overflow:hidden;background:linear-gradient(170deg,rgba(155,107,255,.35),rgba(65,232,255,.12));box-shadow:inset 0 0 0 1px rgba(255,255,255,.14)}.ns-sav svg{display:block;width:100%;height:100%}',
    '.ns-filel{position:relative;overflow:hidden}.ns-file{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}',
    '.ns-pill{position:fixed;z-index:25;transform:translateX(-50%);display:flex;align-items:stretch;max-width:346px;border-radius:26px;background:rgba(14,10,38,.93);box-shadow:inset 0 0 0 1px rgba(143,246,255,.45),0 10px 30px -10px rgba(0,0,0,.75);font-family:"Noto Sans TC",system-ui,sans-serif;color:#F2F4FF;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);animation:nsDrop .35s ease}',
    '.ns-pill-b{display:flex;align-items:center;gap:10px;min-height:52px;padding:6px 4px 6px 14px;border:0;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}',
    '.ns-pill-b .i{font-size:22px}.ns-pill-b b{display:block;font-size:14px;font-weight:900;white-space:nowrap}.ns-pill-b .t span{display:block;font-size:11.5px;color:#A9B3D8;white-space:nowrap}',
    '.ns-pill-x{flex:none;width:44px;min-height:52px;border:0;background:none;color:#A9B3D8;font-size:18px;cursor:pointer}',
    '.ns-intro{position:fixed;inset:0;z-index:9600;background:#030212;overflow:hidden;font-family:"Noto Sans TC",system-ui,sans-serif;color:#F2F4FF}',
    '.ns-stage{position:relative;height:100%;width:100%;max-width:480px;max-width:min(480px,60vh);margin:0 auto;overflow:hidden;background:#05031A}',
    '.ns-intro canvas{position:absolute;inset:0;width:100%;height:100%;display:block}',
    '.ns-top{position:absolute;left:0;right:0;top:0;display:flex;align-items:center;justify-content:space-between;padding:calc(env(safe-area-inset-top,0px) + 12px) 14px 0 18px}',
    '.ns-kick{font-family:Orbitron,"Noto Sans TC",sans-serif;font-size:10px;font-weight:700;letter-spacing:.28em;color:#8FF6FF}',
    '.ns-skip,.ns-next{min-width:84px;min-height:44px;padding:0 16px;border-radius:22px;border:0;font:inherit;font-size:14px;font-weight:700;color:#F2F4FF;background:rgba(10,8,30,.62);box-shadow:inset 0 0 0 1px rgba(190,200,255,.35);cursor:pointer}',
    '.ns-next{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(env(safe-area-inset-bottom,0px) + 34px);min-width:160px;min-height:48px;background:linear-gradient(110deg,#FF4FD8,#9B6BFF 52%,#41E8FF)}',
    '.ns-cap{position:absolute;left:18px;right:18px;bottom:calc(env(safe-area-inset-bottom,0px) + 100px);text-align:center;font-size:16px;font-weight:700;line-height:24px;text-shadow:0 2px 12px rgba(0,0,0,.9)}',
    '.ns-ttl{position:absolute;left:0;right:0;top:34%;text-align:center;opacity:0;transition:opacity .9s ease;pointer-events:none}.ns-ttl.on{opacity:1}',
    '.ns-ttl b{display:block;font-size:30px;font-weight:900;letter-spacing:.08em;text-shadow:0 0 24px rgba(65,232,255,.8),0 2px 10px rgba(0,0,0,.8)}.ns-ttl span{display:block;margin-top:10px;font-size:13px;letter-spacing:.12em;color:#DDE2FF;text-shadow:0 2px 10px rgba(0,0,0,.9)}',
    '.ns-pb{position:absolute;left:0;right:0;bottom:0;height:3px;background:rgba(255,255,255,.12)}.ns-pb i{display:block;height:100%;width:0;background:linear-gradient(90deg,#FF4FD8,#41E8FF)}',
    '@keyframes nsDrop{from{opacity:0;margin-top:-14px}to{opacity:1;margin-top:0}}',
    '@media (prefers-reduced-motion:reduce){.ns-pill{animation:none}.ns-ttl{transition:none}}'
  ].join('\n');
  function css() { if (!HAS_DOC || document.getElementById('ns-css')) return; var s = document.createElement('style'); s.id = 'ns-css'; s.textContent = CSS; document.head.appendChild(s); }
  function reduced() { try { return !!(G.matchMedia && G.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } }

  // —— 畫面小零件（都用 NeonUI.el，假 DOM 裡也畫得出來）——
  function sec(t) { return N().el('div', { class: 'ns-sec', text: t }); }
  function tags(list, cls) { return N().el('div', { class: 'ns-tags' }, list.map(function (t) { return N().el('span', { class: 'ns-tag' + (cls ? ' ' + cls : ''), text: t }); })); }
  function optRow(o) {
    var r = N().row({ icon: o.icon, title: o.title, sub: o.sub, right: o.on ? (o.onText || '✓ 已選') : (o.right != null ? o.right : ''), dis: o.dis, why: o.why, run: o.run });
    r.setAttribute('aria-pressed', o.on ? 'true' : 'false'); if (o.on) r.className += ' ns-on'; if (o.k) r.setAttribute('data-k', o.k);
    return r;
  }
  function stepper(o) {
    var E = N().el, a = E('button', { class: 'ns-sb', type: 'button', 'aria-label': o.title + ' 減少', 'data-k': o.k ? o.k + '-' : null, text: '−' }), b = E('button', { class: 'ns-sb', type: 'button', 'aria-label': o.title + ' 增加', 'data-k': o.k ? o.k + '+' : null, text: '+' });
    if (o.noSub) a.disabled = true; if (o.noAdd) b.disabled = true;
    a.addEventListener('click', function () { if (!a.disabled) o.sub(); }); b.addEventListener('click', function () { if (!b.disabled) o.add(); });
    return E('div', { class: 'ns-step' }, [E('span', { class: 'l' }, [E('b', { text: o.title }), o.note ? E('span', { text: o.note }) : null]), a, E('span', { class: 'v', text: o.val }), b]);
  }
  // 一個選項會帶來什麼（技能點、聲望、能力、資金、物品）
  function gains(x) {
    var out = [];
    if (!x) return out;
    if (isObj(x.pts)) Object.keys(x.pts).forEach(function (k) { out.push(SKN[k] + ' +' + x.pts[k] + ' 點'); });
    if (x.free) out.push('自由技能點 +' + x.free);
    if (isObj(x.attr)) Object.keys(x.attr).forEach(function (k) { out.push(ATTRN[k] + ' +' + x.attr[k]); });
    if (isObj(x.rep)) { var ks = Object.keys(x.rep); if (ks.length === DIST.length) out.push('六區聲望各 +' + x.rep[ks[0]]); else ks.forEach(function (k) { out.push(DN[k] + '聲望 +' + x.rep[k]); }); }
    if (x.coin && !x.st) out.push('起始資金 +' + W.nc(x.coin));
    if (x.item) out.push('收藏：' + x.item.n);
    if (isObj(x.inv)) Object.keys(x.inv).forEach(function (k) { var C = G.NeonCatalog; out.push(((C && C.name(k)) || k) + ' ×' + x.inv[k]); });
    return out;
  }
  function needCity(title) {
    var Nn = N(); if (!Nn) return null;
    var h = Nn.open({ kick: 'NEON CITY', title: title, sub: '進城後才能使用' });
    h.body.appendChild(Nn.p('這個畫面要在這段人生開始之後才能用。回到標題按「繼續」或開始新的人生，再從城市選單打開。'));
    return h;
  }

  // —— 不擋畫面的小膠囊（新人生設定、歡迎回來）——
  var PILLS = {}, pillTimer = 0;
  function layoutPills() {
    if (!HAS_DOC) return;
    var root = document.getElementById('nroot'), r = root && root.getBoundingClientRect ? root.getBoundingClientRect() : null, i = 0;
    var cx = r && r.width ? r.left + r.width / 2 : (G.innerWidth || 390) / 2, top = (r ? r.top : 0) + 118 * (r && r.height ? r.height / 844 : 1);
    // 本體自己的大畫面（地圖、面板、城市系統、移動中、偶遇）開著的時候先藏起來，不要蓋在上面
    var hid = false; try { hid = !!(W.H && typeof W.H.busy === 'function' && W.H.busy()); } catch (e) { hid = false; }
    Object.keys(PILLS).forEach(function (k) { var b = PILLS[k]; b.style.left = Math.round(cx) + 'px'; b.style.top = Math.round(top + i * 60) + 'px'; b.style.display = hid ? 'none' : ''; i++; });
  }
  function unpill(k) {
    var b = PILLS[k]; if (!b) return;
    delete PILLS[k]; try { b.remove(); } catch (e) {}
    if (!Object.keys(PILLS).length && pillTimer) { clearInterval(pillTimer); pillTimer = 0; }
    layoutPills();
  }
  function pill(k, o) {
    if (!HAS_DOC || !N()) return null;
    unpill(k); css();
    var E = N().el, x = E('button', { class: 'ns-pill-x', type: 'button', 'aria-label': '先收起來', text: '×' });
    var b = E('button', { class: 'ns-pill-b', type: 'button' }, [E('span', { class: 'i', text: o.icon, 'aria-hidden': 'true' }), E('span', { class: 't' }, [E('b', { text: o.title }), E('span', { text: o.sub })])]);
    var box = E('div', { class: 'ns-pill', 'data-ns': 'pill-' + k, role: 'status' }, [b, x]);
    b.addEventListener('click', function () { try { o.run(); } catch (e) { warn(e); } });
    x.addEventListener('click', function () { unpill(k); if (o.close) try { o.close(); } catch (e) { warn(e); } });
    document.body.appendChild(box); PILLS[k] = box; layoutPills();
    // 回到標題畫面或換了人生就收掉（本體沒有「離開城市」的事件，所以自己看）
    if (!pillTimer) pillTimer = setInterval(function () { if (!inCity()) { Object.keys(PILLS).forEach(unpill); return; } layoutPills(); }, 500);
    return box;
  }
  function pendingSetup() { if (!inCity()) return false; var st = S().get(); return !!(st.born && !st.done); }
  function pillSync() {
    if (!inCity()) { unpill('setup'); return; }
    var st = S().get();
    if (st.born && !st.done && !st.hide && !(setupH && !setupH.closed)) {
      pill('setup', { icon: '✨', title: '新人生設定', sub: '世界模式、家庭背景、天賦抽卡', run: function () { openSetup({}); }, close: function () { var x = S().get(); x.hide = 1; S().save(); toast('之後可以從 城市選單 › 存檔與世界設定 再做'); } });
    } else unpill('setup');
  }

  // ================= 新人生設定流程 =================
  var setupH = null;
  function draftOf() { var st = S().get(); if (!isObj(st.draft)) st.draft = R.newDraft(st); if (!isObj(st.draft.alloc)) st.draft.alloc = {}; return st.draft; }
  function makeCard(st, s, n) {
    var no = st.id && st.id.no ? st.id.no : '', av = {}, src = s.av || {};
    if (!no) { try { var c = JSON.parse(lsGet(KEY_CZ) || 'null'); if (c && typeof c.no === 'string' && /^[A-Z]{2,4}[-A-Z0-9 ]{4,20}$/.test(c.no) && String(c.name || '').slice(0, 12) === s.me.name) no = c.no; } catch (e) { no = ''; } }
    if (!no) { if (!st.seed) st.seed = newSeed(s); no = R.cardNo(st.seed); }
    ['face', 'skin', 'eyes', 'iris', 'brow', 'mouth', 'hb', 'hf', 'hc', 'outfit', 'acc'].forEach(function (k) { av[k] = Math.round(Number(src[k]) || 0); });
    return { no: no, name: String((s.me && s.me.name) || '新市民').slice(0, 12), dist: DIST.indexOf(s.homeDist) >= 0 ? s.homeDist : s.dist, day: s.day, n: n || 1, av: av };
  }
  function cardView(card, s) {
    var E = N().el, box = E('div', { class: 'ns-idc', 'data-ns': 'idcard' });
    box.innerHTML = R.cardSvg({ no: card.no, name: card.name, dist: card.dist, issued: dateText(card.day), level: R.level(s && s.rep), n: card.n, av: card.av });
    return box;
  }
  function readLegacy() { try { return R.legacy(JSON.parse(lsGet(KEY_LEGACY) || 'null')); } catch (e) { return null; } }
  function useLegacy() { try { var o = JSON.parse(lsGet(KEY_LEGACY) || 'null'); if (isObj(o)) { o.used = 1; o.usedAt = now(); lsSet(KEY_LEGACY, JSON.stringify(o)); } } catch (e) {} }

  function openSetup(ctx) {
    var Nn = N(), s0 = W.snap();
    if (!Nn) return null;
    if (!inCity(s0)) return needCity('新人生設定');
    repairDone(s0);
    var st0 = S().get();
    if (st0.done) return openGov(ctx);
    if (setupH && !setupH.closed) return setupH;
    if (!st0.seed) st0.seed = newSeed(s0);
    draftOf(); S().save();
    unpill('setup'); css();
    var lastErr = '', finished = false;
    var h = Nn.open({ kick: 'NEW LIFE', title: '新人生設定', tapOut: false, onClose: function () { setupH = null; pillSync(); done(ctx, finished); } });
    h.el.setAttribute('data-ns', 'setup');
    setupH = h;
    function save() { S().save(); }
    function go(i) { draftOf().step = cl(i, 0, STEPS.length - 1); lastErr = ''; save(); render(false); }
    function render(keep) {
      var st = S().get(), d = draftOf(), i = cl(d.step | 0, 0, STEPS.length - 1), E = Nn.el, y = h.body.scrollTop;
      d.step = i;
      h.clear();
      h.setTitle(STEPS[i][1], '步驟 ' + (i + 1) + '／' + STEPS.length + ' · ' + STEPS[i][2]);
      h.el.setAttribute('data-step', STEPS[i][0]);
      h.body.appendChild(E('div', { class: 'ns-prog', 'aria-hidden': 'true' }, STEPS.map(function (x, j) { return E('i', { class: j <= i ? 'on' : '' }); })));
      [stepMode, stepPath, stepFam, stepTal, stepSkill, stepOk][i](st, d);
      if (i < STEPS.length - 1) {
        var err = R.stepErr(d, i, st.seed);
        if (err) h.body.appendChild(Nn.note('還不能往下：' + err + '。'));
        h.foot([
          Nn.btn(i ? '上一步' : '之後再說', function () { if (i) go(i - 1); else h.close('later'); }, { once: false }),
          Nn.btn('下一步', function () { go(i + 1); }, { primary: true, once: false, dis: !!err })
        ]);
      }
      if (keep) h.body.scrollTop = y;
    }

    // —— 1 世界模式 ——
    function stepMode(st, d) {
      h.body.appendChild(Nn.p('先決定這座城市怎麼運轉。之後可以在「存檔與世界設定」調整，不用重開人生（每 ' + SWITCH_DAYS + ' 個遊戲日可以換一次）。'));
      MODES.forEach(function (m) {
        var on = d.mode === m.id;
        h.body.appendChild(optRow({ icon: m.ic, title: m.n, sub: m.d, on: on, dis: !!m.soon, why: m.soon ? SOON + '：' + m.d : '', right: m.soon ? SOON : '', k: 'mode-' + m.id, run: function () { d.mode = m.id; if (!m.story) d.story = ''; save(); render(true); } }));
        if (!on) return;
        var lines = R.modeLines(m.id, d.rules).concat(gains({ pts: m.pts, rep: m.rep, inv: m.inv }));
        if (m.story) lines = ['一件信物（收藏）', '線索 +1', '那一區的聲望 +8'];
        h.body.appendChild(tags(lines.length ? lines : ['照城市原本的行情，沒有加減']));
        if (m.custom) [['price', '物價', '買東西的價錢'], ['wage', '薪水', '打工與上班的收入'], ['rent', '房租', '每期要繳的租金'], ['xp', '技能經驗', '練習時成長的速度']].forEach(function (x) {
          var v = R.rule(d.rules[x[0]]);
          h.body.appendChild(stepper({ title: x[1], note: x[2], val: mult(v), k: 'rule-' + x[0], noSub: v <= 0.5, noAdd: v >= 1.5, sub: function () { d.rules[x[0]] = R.rule(v - 0.1); save(); render(true); }, add: function () { d.rules[x[0]] = R.rule(v + 0.1); save(); render(true); } }));
        });
        if (m.story) STORIES.forEach(function (x) {
          h.body.appendChild(optRow({ icon: '✉️', title: x.n, sub: x.d + '（' + DN[x.dist] + '）', on: d.story === x.id, k: 'story-' + x.id, run: function () { d.story = x.id; save(); render(true); } }));
        });
      });
    }
    // —— 2 人生起點 ——
    function stepPath(st, d) {
      h.body.appendChild(Nn.p('你帶著什麼身分來到新霓市？起點決定一開始會的東西、熟悉的地區和隨身帶的一件物品，之後的路還是自己走。'));
      PATHS.forEach(function (x) {
        var on = d.path === x.id;
        h.body.appendChild(optRow({ icon: x.ic, title: x.n, sub: x.d, on: on, k: 'path-' + x.id, run: function () { d.path = x.id; trim(d); save(); render(true); } }));
        if (on) h.body.appendChild(tags(gains(x)));
      });
    }
    // 換了起點或家庭之後，分配超過的技能點收回來
    function trim(d) {
      var fx = R.fixed(d), a = d.alloc;
      SKILLS.forEach(function (x) { var k = x[0]; if ((a[k] | 0) > 0 && (fx[k] || 0) + a[k] > PT_CAP) a[k] = Math.max(0, PT_CAP - (fx[k] || 0)); if (!(a[k] > 0)) delete a[k]; });
      var over = R.used(d) - R.points(d), ks = Object.keys(a);
      while (over > 0 && ks.length) { var k2 = ks[ks.length - 1]; a[k2]--; over--; if (a[k2] <= 0) { delete a[k2]; ks.pop(); } }
    }
    // —— 3 家庭背景 ——
    function stepFam(st, d) {
      var s = W.snap();
      h.body.appendChild(Nn.p('家庭背景決定起始資金，還有家裡給你的東西。資金少的家庭，可以自由分配的技能點比較多。'));
      FAMS.forEach(function (x) {
        var on = d.fam === x.id;
        h.body.appendChild(optRow({ icon: x.ic, title: x.n, sub: x.st, on: on, right: x.custom ? '自由設定' : W.nc(x.coin), k: 'fam-' + x.id, run: function () { d.fam = x.id; trim(d); save(); render(true); } }));
        if (!on) return;
        h.body.appendChild(tags(gains(x)));
        if (x.custom) {
          var mx = R.fundsMax(d), v = Math.round(cl(d.funds, 0, mx) / 1000) * 1000;
          h.body.appendChild(stepper({ title: '起始資金', note: '0 到 ' + W.nc(mx) + '，一格 5,000', val: W.nc(v), k: 'funds', noSub: v <= 0, noAdd: v >= mx, sub: function () { d.funds = Math.max(0, v - 5000); save(); render(true); }, add: function () { d.funds = Math.min(mx, v + 5000); save(); render(true); } }));
        }
      });
      if (d.fam) {
        var t = R.funds(d);
        if (st.born) h.body.appendChild(Nn.note('這個背景的起始資金是 ' + W.nc(t) + '。進城時身上已經先帶著 ' + W.nc(HOST0) + '，確認時' + (t > HOST0 ? '會再補 ' + W.nc(t - HOST0) : t < HOST0 ? '會收回 ' + W.nc(HOST0 - t) : '不用再調整') + '；現在身上有 ' + W.nc(s.coin) + '。'));
        else h.body.appendChild(Nn.note('這段人生已經過了一陣子，起始資金不再調整（身上的 ' + W.nc(s.coin) + ' 不會變），只會套用技能、物品和天賦。'));
      }
    }
    // —— 4 天賦抽卡 ——
    function talCard(t, on, run) {
      var E = Nn.el, b = E('button', { class: 'ns-tc ' + t.r, type: 'button', 'aria-pressed': on ? 'true' : 'false', 'data-k': 'tal-' + t.id }, [
        E('span', { class: 'r', text: t.r, style: { color: RARE_C[t.r] } }), E('span', { class: 'ty', text: t.t + '天賦' }),
        E('span', { class: 'g', text: { '學習': '📘', '藝術': '🎨', '音樂': '🎵', '社交': '🤝', '運動': '🏃', '科技': '💡', '商業': '📈', '生活': '🏡', '特殊事件': '🌠' }[t.t] || '✨', 'aria-hidden': 'true' }),
        E('span', { class: 'n', text: t.n }), E('span', { class: 'd', text: t.d })]);
      b.addEventListener('click', run);
      return b;
    }
    function stepTal(st, d) {
      var E = Nn.el, cards = R.cards(d, st.seed), cur = byId(TALENTS, d.pick);
      h.body.appendChild(Nn.p('每位市民開始時可以免費抽一次天賦：一次三張，選一張帶走；不滿意可以重抽一次。不花霓幣，也跟任何真實金錢無關。'));
      if (d.self) {
        h.body.appendChild(Nn.note('自己選：直接挑一個普通天賦。普通天賦的成長幅度比較大，相關技能練到 LV.20、LV.50 會再變強。'));
        TALENTS.filter(function (t) { return t.r === 'N'; }).forEach(function (t) {
          h.body.appendChild(optRow({ icon: '🌱', title: t.n, sub: t.d + '（' + R.talLines(t.id, 0).join('、') + '）', on: d.pick === t.id, k: 'tal-' + t.id, run: function () { d.pick = t.id; save(); render(true); } }));
        });
        h.body.appendChild(Nn.btn(d.rolls ? '回去看抽到的卡' : '還是用抽的', function () { d.self = 0; d.pick = ''; save(); render(false); }, { once: false }));
      } else if (!d.rolls) {
        h.body.appendChild(Nn.btn('抽三張天賦卡', function () { d.rolls = 1; d.pick = ''; save(); render(false); }, { primary: true }));
        h.body.appendChild(E('div', { style: { height: '8px' } }));
        h.body.appendChild(Nn.btn('不抽了，自己選一個普通天賦', function () { d.self = 1; d.pick = ''; save(); render(false); }, { once: false }));
      } else {
        h.body.appendChild(E('div', { class: 'ns-cards', 'data-ns': 'cards' }, cards.map(function (id) { var t = byId(TALENTS, id); return talCard(t, d.pick === id, function () { d.pick = id; save(); render(true); }); })));
        if (cur && cards.indexOf(cur.id) >= 0) h.body.appendChild(tags(R.talLines(cur.id, 0).concat(['相關技能 LV.20、LV.50 會再成長']), 'b'));
        else h.body.appendChild(Nn.note('點一張卡選它。稀有度不代表人生優劣，普通天賦長期培養一樣會變強。'));
        h.body.appendChild(E('div', { class: 'ns-row2' }, [
          Nn.btn(d.rolls < 2 ? '重抽一次' : '已經重抽過了', function () { d.rolls = 2; d.pick = ''; save(); render(false); }, { dis: d.rolls >= 2 }),
          Nn.btn('改成自己選', function () { d.self = 1; d.pick = ''; save(); render(false); }, { once: false })
        ]));
        if (d.rolls < 2) h.body.appendChild(Nn.note('重抽只有一次，會換掉現在這三張；重抽保證至少一張 SR 以上。'));
      }
      h.body.appendChild(Nn.row({ icon: '📊', title: '機率與全部天賦', sub: 'SSR 5%、SR 15%、R 35%、N 45%（每一張卡）', run: openOdds }));
    }
    function openOdds() {
      var o = Nn.open({ kick: 'TALENT', title: '機率與全部天賦', sub: '每一張卡各自照這個機率決定稀有度' });
      o.body.appendChild(Nn.kv(RARES.map(function (r) { return [r, Math.round(ODDS[r] * 100) + '%（共 ' + TALENTS.filter(function (t) { return t.r === r; }).length + ' 種）']; })));
      o.body.appendChild(Nn.note('同一次抽到的三張不會重複。重抽的那一次如果沒有 SR 以上，第三張會換成 SR（75%）或 SSR（25%）。抽卡免費，每段人生只有一次。'));
      RARES.forEach(function (r) {
        o.body.appendChild(sec(r));
        TALENTS.filter(function (t) { return t.r === r; }).forEach(function (t) { o.body.appendChild(Nn.kv([[t.n + '（' + t.t + '）', R.talLines(t.id, 0).join('、') + ' → 最高 ' + R.talLines(t.id, 2).join('、')]])); });
      });
    }
    // —— 5 初始技能 ——
    function stepSkill(st, d) {
      var s = W.snap(), fx = R.fixed(d), total = R.points(d), used = R.used(d), E = Nn.el;
      h.body.appendChild(Nn.p('你有 ' + total + ' 點可以自由分配，已經用了 ' + used + ' 點。一點是 ' + XP_PT + ' 經驗，每項技能起始最多 ' + PT_CAP + ' 點；之後要實際去做才會成長。'));
      h.body.appendChild(Nn.bar(total ? used / total * 100 : 0));
      h.body.appendChild(E('div', { class: 'ns-row2' }, [
        Nn.btn('幫我平均分配', function () { var guard = 0; while (R.used(d) < R.points(d) && guard++ < 200) { var ks = SKILLS.map(function (x) { return x[0]; }).filter(function (k) { return R.canAdd(d, k); }); if (!ks.length) break; ks.sort(function (a, b) { return ((fx[a] || 0) + (d.alloc[a] | 0)) - ((fx[b] || 0) + (d.alloc[b] | 0)); }); d.alloc[ks[0]] = (d.alloc[ks[0]] | 0) + 1; } save(); render(true); }, { once: false, dis: used >= total }),
        Nn.btn('清空重來', function () { d.alloc = {}; save(); render(true); }, { once: false, dis: !used })
      ]));
      SKILLS.forEach(function (x) {
        var k = x[0], a = d.alloc[k] | 0, f = fx[k] || 0, cur = (s.skill && s.skill[k]) || 0, after = cur + Math.min(PT_CAP, f + a) * XP_PT;
        h.body.appendChild(stepper({ title: x[1], note: (f ? '背景 +' + f + ' 點 · ' : '') + 'LV.' + R.lv(cur) + (after > cur ? ' → LV.' + R.lv(after) + '（+' + (after - cur) + ' 經驗）' : ''), val: a + ' 點', k: 'sk-' + k, noSub: !R.canSub(d, k), noAdd: !R.canAdd(d, k), sub: function () { d.alloc[k] = a - 1; if (d.alloc[k] <= 0) delete d.alloc[k]; save(); render(true); }, add: function () { d.alloc[k] = a + 1; save(); render(true); } }));
      });
      if (used < total) h.body.appendChild(Nn.note('還有 ' + (total - used) + ' 點沒分配。沒用掉的點數確認之後不會保留。'));
    }
    // —— 6 確認 ——
    function planNow() {
      var s = W.snap(), st = S().get(), card = makeCard(st, s, 1);
      return { s: s, card: card, p: R.plan(draftOf(), { born: st.born, coin: s.coin, day: s.day, legacy: st.born ? readLegacy() : null, card: { id: 'start.idcard', n: '新霓市市民身分證', note: '市民編號 ' + card.no + '。僅供新霓市遊戲世界使用。' } }, st.seed) };
    }
    function stepOk(st, d) {
      var E = Nn.el, x = planNow(), p = x.p, s = x.s;
      if (!p.ok) {
        h.body.appendChild(E('div', { class: 'ns-warn', text: '還不能確認：' + p.err + '。' }));
        h.foot([Nn.btn('上一步', function () { go(4); }, { once: false }), Nn.btn('確認', null, { primary: true, dis: true })]);
        return;
      }
      var sk = p.fx.skill || {}, C = G.NeonCatalog;
      h.body.appendChild(Nn.p('確認之後這些設定會一次寫入，天賦和起始條件不能再改（世界模式之後還能調整）。'));
      h.body.appendChild(Nn.kv([
        ['世界模式', p.mode.n + (R.modeLines(p.mode.id, d.rules).length ? '：' + R.modeLines(p.mode.id, d.rules).join('、') : '')],
        ['人生起點', p.path.n],
        ['家庭背景', p.fam.n + '（' + p.fam.st + '）'],
        ['天賦', p.tal.n + '（' + p.tal.r + ' · ' + p.tal.t + '）：' + R.talLines(p.tal.id, 0).join('、')]
      ].concat(p.story ? [['來歷', p.story.n]] : [])));
      h.body.appendChild(sec('你會得到'));
      var get = [];
      if (st.born) get.push(['霓幣', W.nc(s.coin) + ' → ' + W.nc(s.coin + p.delta) + '（起始資金 ' + W.nc(p.target) + '）']);
      else get.push(['霓幣', '不變（' + W.nc(s.coin) + '）']);
      if (Object.keys(sk).length) get.push(['技能', Object.keys(sk).map(function (k) { return SKN[k] + ' +' + xpShown(k, sk[k]); }).join('、') + ' 經驗']);
      if (p.fx.attr) get.push(['能力', Object.keys(p.fx.attr).map(function (k) { return ATTRN[k] + ' +' + p.fx.attr[k]; }).join('、')]);
      if (p.fx.rep) get.push(['地區聲望', Object.keys(p.fx.rep).map(function (k) { return DN[k] + ' +' + p.fx.rep[k]; }).join('、')]);
      if (p.fx.clues) get.push(['線索', '+' + p.fx.clues]);
      if (p.fx.items) get.push(['收藏', p.fx.items.map(function (it) { return it.n; }).join('、')]);
      if (p.fx.inv) get.push(['背包', Object.keys(p.fx.inv).map(function (k) { return ((C && C.name(k)) || k) + ' ×' + p.fx.inv[k]; }).join('、')]);
      h.body.appendChild(Nn.kv(get));
      if (p.legacy) h.body.appendChild(E('div', { class: 'ns-warn', text: '上一段人生（' + p.legacy.from + '）留下的東西會一起帶進來：' + (p.legacy.coin ? W.nc(p.legacy.coin) : '') + (p.legacy.coin && p.legacy.items.length ? '、' : '') + p.legacy.items.map(function (it) { return it.n; }).join('、') + '。只會套用這一次。' }));
      var left = R.points(d) - R.used(d);
      if (left > 0) h.body.appendChild(Nn.note('提醒：還有 ' + left + ' 點技能點沒分配，確認之後不會保留。'));
      if (lastErr) h.body.appendChild(E('div', { class: 'ns-warn', text: '沒有成功：' + lastErr + '。什麼都沒有改變，可以調整後再試一次。' }));
      h.foot([Nn.btn('上一步', function () { go(4); }, { once: false }), Nn.btn('確認，開始這段人生', confirm, { primary: true })]);
    }
    function confirm() {
      var x = planNow(), p = x.p, s = x.s, d = draftOf(), st = S().get();
      if (st.done || repairDone(s)) { h.close('done'); return; }
      if (!p.ok) { lastErr = p.err; render(true); return; }
      var r, fx = cp(p.fx);
      if (fx.skill) fx.skill = xpFx(fx.skill);
      QUIET++;
      try { r = p.delta >= 0 ? W.earn(p.delta, p.memo, fx, 'start') : W.pay(-p.delta, p.memo, fx, 'start'); } finally { QUIET--; }
      if (!r || !r.ok) { lastErr = (r && r.err) || '沒有成功'; render(true); return; }
      // 數值已經結算成功，接著把設定寫進存檔
      st = S().get();
      st.done = s.day; st.mode = p.mode.id; st.rules = R.rules(d.rules); st.path = p.path.id; st.fam = p.fam.id; st.tal = p.tal.id; st.story = p.story ? p.story.id : '';
      st.id = x.card; st.draft = null; st.hide = 1;
      S().save(); ENV = null; finished = true;
      if (p.legacy) useLegacy();
      var L = G.NeonLib;
      try { if (L && L.life) L.life.add('城市', '成為新霓市的正式市民，市民編號 ' + x.card.no + '。', 'start.citizen'); } catch (e) { warn(e); }
      W.emit('start.done', { mode: p.mode.id, path: p.path.id, fam: p.fam.id, talent: p.tal.id, born: !!st.born });
      W.emit('start.id', { no: x.card.no, n: 1 });
      hlog('人生檔案建立完成：' + p.mode.n + '・' + p.path.n + '・' + p.fam.n + '，天賦「' + p.tal.n + '」。市民身分證 ' + x.card.no + ' 已核發。');
      refresh();
      showDone(p, x.card, !!st.born);
    }
    function showDone(p, card, born) {
      var s = W.snap(), E = Nn.el;
      h.clear(); h.setTitle('人生檔案建立完成', '市民編號 ' + card.no); h.el.setAttribute('data-step', 'done');
      h.body.appendChild(cardView(card, s));
      h.body.appendChild(Nn.p('市政府已經替你建立市民資料。' + p.mode.n + '的規則從現在開始生效，天賦「' + p.tal.n + '」也跟著你了。'));
      h.body.appendChild(Nn.kv([
        ['身分證', '已放進收藏，手機與市政府櫃台都能查看'],
        ['住處', (s.homeName || '住處') + '（' + (DN[s.homeDist] || '') + '）' + (W.ui.has('home.listings') ? '，想換可以去看房' : '')],
        ['手機', G.NeonPhone && typeof G.NeonPhone.open === 'function' ? '已開通，行動列的「手機」可以打開' : '手機功能' + SOON],
        ['銀行帳戶', W.ui.has('bank.counter') ? '到霓虹中心區的中央銀行櫃台開戶' : '銀行' + SOON],
        ['霓幣', W.nc(s.coin)]
      ]));
      if (born) {
        h.foot([
          Nn.btn('直接開始', function () { h.close('done'); toast('歡迎來到新霓市'); }, { once: false }),
          Nn.btn('搭列車進城', function () { playIntro(function () { if (!h.closed) h.close('done'); hlog('你走出新霓市中央車站，城市在眼前展開。'); toast('歡迎來到新霓市'); }); }, { primary: true, once: false })
        ]);
      } else h.foot([Nn.btn('完成', function () { h.close('done'); }, { primary: true, once: false })]);
    }
    render(false);
    return h;
  }

  // ================= 入城演出（canvas；約 20 秒，可跳過） =================
  var VW = 390, CITY = null;
  function hexA(hex, a) { var n = parseInt(String(hex).slice(1), 16) || 0; return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'; }
  function ease(p) { p = cl(p, 0, 1); return 1 - Math.pow(1 - p, 3); }
  function grad(c, x0, y0, x1, y1, stops) { var g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach(function (s) { g.addColorStop(s[0], s[1]); }); return g; }
  function glow(c, x, y, r, col, a) { var g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, hexA(col, a)); g.addColorStop(1, hexA(col, 0)); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }
  function rr(c, x, y, w, h, r) { r = Math.max(0, Math.min(r, w / 2, h / 2)); c.beginPath(); c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r); c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h); c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r); c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath(); }
  function disc(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fill(); }
  function mkLayer(seed, minW, maxW, minH, maxH) {
    var rnd = W.rng('start.intro:' + seed), out = [], x = 0;
    while (x < 900) { var bw = minW + rnd() * (maxW - minW); out.push({ x: x, w: bw, h: minH + rnd() * (maxH - minH), s: Math.floor(rnd() * 997), top: Math.floor(rnd() * 4) }); x += bw + 2 + rnd() * 7; }
    return { b: out, total: x };
  }
  function city() {
    if (!CITY) {
      var r = W.rng('start.intro:stars'), st = [], i;
      for (i = 0; i < 70; i++) st.push([r(), r() * 0.82, 0.5 + r() * 1.1, r() * 6.28]);
      CITY = { far: mkLayer('far', 14, 30, 26, 96), mid: mkLayer('mid', 20, 42, 44, 150), near: mkLayer('near', 28, 60, 60, 200), stars: st };
    }
    return CITY;
  }
  function sky(c, w, hz, t, tint) {
    c.fillStyle = grad(c, 0, 0, 0, hz, [[0, '#04031A'], [0.5, '#140D40'], [0.84, '#3A1C6C'], [1, tint || '#7A3A8C']]); c.fillRect(0, 0, w, hz);
    var S0 = city().stars, i;
    c.fillStyle = '#DDE6FF';
    for (i = 0; i < S0.length; i++) { c.globalAlpha = 0.3 + 0.5 * (0.5 + 0.5 * Math.sin(t * 1.7 + S0[i][3])); c.fillRect(S0[i][0] * w, S0[i][1] * hz, S0[i][2], S0[i][2]); }
    c.globalAlpha = 1;
  }
  // 一排大樓（off 往左捲多少、baseY 地面、sc 放大倍率）
  function layer(c, L, off, baseY, sc, fill, win, w) {
    var tot = L.total * sc, o = ((off % tot) + tot) % tot, k, i, b, x, bw, bh, cols, rows, cx, ry, hs;
    for (k = 0; k * tot - o < w; k++) for (i = 0; i < L.b.length; i++) {
      b = L.b[i]; x = b.x * sc - o + k * tot; bw = b.w * sc; bh = b.h * sc;
      if (x > w || x + bw < 0) continue;
      c.fillStyle = fill; c.fillRect(x, baseY - bh, bw + 0.5, bh);
      if (b.top === 1) c.fillRect(x + bw * 0.45, baseY - bh - 12 * sc, 1.6 * sc, 12 * sc);
      else if (b.top === 2) { c.beginPath(); c.moveTo(x, baseY - bh); c.lineTo(x + bw / 2, baseY - bh - 9 * sc); c.lineTo(x + bw, baseY - bh); c.fill(); }
      if (!win) continue;
      c.fillStyle = win; cols = Math.max(1, Math.floor((bw - 3 * sc) / (6 * sc))); rows = Math.max(1, Math.floor((bh - 4 * sc) / (9 * sc))); hs = b.s;
      for (cx = 0; cx < cols; cx++) for (ry = 0; ry < rows; ry++) { hs = (hs * 73 + 31) % 997; if (hs % 5 < 2) c.fillRect(x + 2.5 * sc + cx * 6 * sc, baseY - bh + 4 * sc + ry * 9 * sc, 2.6 * sc, 3.6 * sc); }
    }
  }
  // 列車：fx＝車頭最前面的 x，y＝軌道，往左接 n 節；open＝車門打開的程度（null 就不畫門）
  function train(c, fx, y, n, cw, ch, open) {
    var gap = Math.max(3, cw * 0.03), i, k, x, dw, dx;
    for (i = 0; i < n; i++) {
      x = fx - (i + 1) * cw - i * gap;
      c.fillStyle = '#C9D2F2';
      if (i === 0) { c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - ch * 0.8); c.quadraticCurveTo(x, y - ch, x + ch * 0.2, y - ch); c.lineTo(x + cw * 0.7, y - ch); c.quadraticCurveTo(x + cw, y - ch * 0.92, x + cw, y - ch * 0.14); c.lineTo(x + cw, y); c.closePath(); c.fill(); }
      else { rr(c, x, y - ch, cw, ch, ch * 0.2); c.fill(); }
      c.fillStyle = '#171240'; rr(c, x + cw * 0.05, y - ch * 0.82, cw * (i === 0 ? 0.74 : 0.9), ch * 0.4, ch * 0.08); c.fill();
      c.fillStyle = '#FFE7A6'; for (k = 0; k < (i === 0 ? 4 : 5); k++) c.fillRect(x + cw * 0.08 + k * cw * 0.17, y - ch * 0.77, cw * 0.13, ch * 0.3);
      c.fillStyle = '#41E8FF'; c.fillRect(x + 1, y - ch * 0.3, cw - 2, Math.max(1.5, ch * 0.07));
      c.fillStyle = '#FF4FD8'; c.fillRect(x + 1, y - ch * 0.19, cw - 2, Math.max(1, ch * 0.04));
      if (open != null) {
        dw = cw * 0.15; dx = x + cw * 0.5 - dw / 2;
        c.fillStyle = '#8A93BE'; c.fillRect(dx, y - ch * 0.84, dw, ch * 0.8);
        if (open > 0) { c.fillStyle = '#FFF4D6'; c.fillRect(dx + dw * (0.5 - 0.5 * open), y - ch * 0.84, dw * open, ch * 0.8); }
      }
    }
    c.fillStyle = '#FFF4D6'; disc(c, fx - cw * 0.05, y - ch * 0.22, Math.max(1.5, ch * 0.07));
  }
  // 第一幕：城市外圍的長橋
  function sceneOut(c, w, h, t, p) {
    var hz = h * 0.6, C = city(), by = h * 0.7, i, k, x, fx, bg;
    sky(c, w, hz, t);
    c.fillStyle = 'rgba(255,244,214,.92)'; disc(c, w * 0.8, h * 0.14, 20);
    glow(c, w * 0.8, h * 0.14, 60, '#FFF4D6', 0.22);
    glow(c, w * 0.5, hz, w * 0.8, '#FF6FC8', 0.4);
    layer(c, C.far, t * 5, hz, 0.42, '#1B1450', 'rgba(255,214,150,.8)', w);
    layer(c, C.mid, t * 9 + 200, hz, 0.5, '#120D3A', 'rgba(143,246,255,.65)', w);
    c.fillStyle = grad(c, 0, hz, 0, h, [[0, '#23124E'], [0.4, '#0C0A2C'], [1, '#05031A']]); c.fillRect(0, hz, w, h - hz);
    for (i = 0; i < 28; i++) { c.globalAlpha = 0.16 + 0.22 * (0.5 + 0.5 * Math.sin(t * 2.2 + i)); c.fillStyle = i % 3 ? '#8FF6FF' : '#FF9CCB'; c.fillRect(((i * 97 + 13) % 390) / 390 * w, hz + 8 + ((i * 53) % 100) / 100 * (h - hz) * 0.26, 12 + (i % 5) * 6, 1.6); }
    c.globalAlpha = 1;
    // 橋塔、鋼索、橋面
    var off = (t * 150) % 170;
    c.strokeStyle = 'rgba(190,200,255,.42)'; c.lineWidth = 1;
    for (x = -off - 170; x < w + 170; x += 170) {
      c.fillStyle = '#2A2360'; c.fillRect(x - 5, by - 124, 10, 124 + h - by);
      c.beginPath(); for (k = 1; k <= 5; k++) { c.moveTo(x, by - 120); c.lineTo(x - k * 15, by); c.moveTo(x, by - 120); c.lineTo(x + k * 15, by); } c.stroke();
      c.fillStyle = Math.sin(t * 5 + x) > 0 ? '#FF5F6D' : '#7A2A3A'; c.fillRect(x - 2, by - 130, 4, 4);
    }
    c.fillStyle = '#3A3180'; c.fillRect(0, by, w, 7); c.fillStyle = '#1B1450'; c.fillRect(0, by + 7, w, 5);
    // 列車（鏡頭跟著它）與車頭燈
    fx = w * (0.16 + 0.66 * ease(p * 1.3)) + Math.sin(t * 2) * 2;
    bg = c.createLinearGradient(fx, 0, fx + 130, 0); bg.addColorStop(0, 'rgba(255,244,214,.5)'); bg.addColorStop(1, 'rgba(255,244,214,0)');
    c.fillStyle = bg; c.beginPath(); c.moveTo(fx - 2, by - 9); c.lineTo(fx + 130, by - 30); c.lineTo(fx + 130, by); c.lineTo(fx - 2, by - 3); c.closePath(); c.fill();
    train(c, fx, by, 4, 74, 22, null);
  }
  // 第二幕：車窗外的天際線
  function sceneWin(c, w, h, t) {
    var C = city(), wx = w * 0.07, wy = h * 0.17, ww = w * 0.86, wh = h * 0.44, hz = wy + wh * 0.84, i, po, hx, sw, sx;
    c.fillStyle = grad(c, 0, 0, 0, h, [[0, '#0D0A2A'], [1, '#07051C']]); c.fillRect(0, 0, w, h);
    c.save(); c.translate(0, Math.sin(t * 11) * 1.1);
    c.save(); rr(c, wx, wy, ww, wh, 30); c.clip();
    sky(c, w, hz, t, '#B0478F');
    c.fillStyle = '#0B0830'; c.fillRect(0, hz, w, wy + wh - hz);
    glow(c, w * 0.5, hz, w * 0.7, '#FF6FC8', 0.35);
    layer(c, C.far, t * 26, hz, 0.75, '#1E1658', 'rgba(255,214,150,.75)', w);
    layer(c, C.mid, t * 60, hz + 14, 1, '#150F44', 'rgba(143,246,255,.7)', w);
    layer(c, C.near, t * 130, wy + wh + 30, 1.3, '#0B0830', 'rgba(255,156,203,.6)', w);
    po = (t * 520) % 300; c.fillStyle = 'rgba(6,4,22,.92)'; for (i = -1; i < 3; i++) c.fillRect(i * 300 + 300 - po, wy, 7, wh);
    c.fillStyle = 'rgba(255,255,255,.05)'; c.beginPath(); c.moveTo(wx + ww * 0.16, wy); c.lineTo(wx + ww * 0.34, wy); c.lineTo(wx + ww * 0.1, wy + wh); c.lineTo(wx - ww * 0.08, wy + wh); c.closePath(); c.fill();
    c.restore();
    c.lineWidth = 7; c.strokeStyle = '#2C2466'; rr(c, wx, wy, ww, wh, 30); c.stroke();
    c.lineWidth = 1.5; c.strokeStyle = 'rgba(143,246,255,.35)'; rr(c, wx + 5, wy + 5, ww - 10, wh - 10, 26); c.stroke();
    for (i = 0; i < 4; i++) {   // 吊環
      hx = w * (0.16 + i * 0.23); sw = Math.sin(t * 2.6 + i) * 4;
      c.strokeStyle = '#4A4290'; c.lineWidth = 3; c.beginPath(); c.moveTo(hx, 0); c.lineTo(hx + sw, h * 0.085); c.stroke();
      c.lineWidth = 3.5; c.strokeStyle = '#C9CFEE'; c.beginPath(); c.arc(hx + sw * 1.2, h * 0.085 + 11, 10, 0, 6.2832); c.stroke();
    }
    c.fillStyle = '#1C1650'; rr(c, wx - 6, wy + wh + 12, ww + 12, 12, 6); c.fill();
    for (i = 0; i < 2; i++) {   // 座椅
      sx = w * (0.08 + i * 0.47);
      c.fillStyle = '#2A2170'; rr(c, sx, h * 0.72, w * 0.37, h * 0.32, 22); c.fill();
      c.fillStyle = '#3A2F8C'; rr(c, sx + 10, h * 0.735, w * 0.37 - 20, h * 0.09, 14); c.fill();
      c.fillStyle = 'rgba(255,79,216,.5)'; c.fillRect(sx + 18, h * 0.842, w * 0.37 - 36, 2);
    }
    c.restore();
  }
  // 第三幕：六區掠影（每一區一張剪影）
  var VIG = {
    sea: function (c, w, h, gy, t, col) {
      var cx = w * 0.6, cy = gy - 122, r = 96, i, a, x, y;
      c.fillStyle = 'rgba(255,244,214,.88)'; disc(c, w * 0.2, h * 0.2, 17);
      c.strokeStyle = '#3A3180'; c.lineWidth = 6; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx - 46, gy); c.moveTo(cx, cy); c.lineTo(cx + 46, gy); c.stroke();
      c.strokeStyle = hexA(col, 0.95); c.lineWidth = 3; c.beginPath(); c.arc(cx, cy, r, 0, 6.2832); c.stroke();
      c.lineWidth = 1.2;
      for (i = 0; i < 12; i++) {
        a = t * 0.5 + i * Math.PI / 6;
        c.strokeStyle = hexA(col, 0.6); c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); c.stroke();
        c.fillStyle = i % 2 ? '#FF9CCB' : '#FFE7A6'; rr(c, cx + Math.cos(a) * r - 7, cy + Math.sin(a) * r - 2, 14, 12, 4); c.fill();
      }
      c.fillStyle = '#FFE7A6'; disc(c, cx, cy, 6);
      c.fillStyle = '#1B1450'; c.fillRect(0, gy, w, 16);
      for (i = 0; i < 6; i++) { c.strokeStyle = hexA(col, 0.55 - i * 0.07); c.lineWidth = 2; c.beginPath(); for (x = 0; x <= w; x += 8) { y = gy + 36 + i * 30 + Math.sin(x * 0.03 + t * 2 + i) * 5; if (x) c.lineTo(x, y); else c.moveTo(x, y); } c.stroke(); }
    },
    academy: function (c, w, h, gy, t, col) {
      var tx = w * 0.52, i;
      [[w * 0.27, 80], [w * 0.78, 58]].forEach(function (d) {
        c.fillStyle = hexA(col, 0.16); c.strokeStyle = hexA(col, 0.85); c.lineWidth = 2;
        c.beginPath(); c.arc(d[0], gy, d[1], Math.PI, 0); c.closePath(); c.fill(); c.stroke();
        c.lineWidth = 1; for (i = 1; i < 4; i++) { c.beginPath(); c.ellipse(d[0], gy, d[1] * i / 4, d[1], 0, Math.PI, 0); c.stroke(); }
        c.beginPath(); c.moveTo(d[0] - d[1] * 0.87, gy - d[1] * 0.5); c.lineTo(d[0] + d[1] * 0.87, gy - d[1] * 0.5); c.stroke();
      });
      c.fillStyle = '#1B1450'; c.fillRect(tx - 10, gy - 236, 20, 236);
      c.fillStyle = '#FFE7A6'; for (i = 0; i < 12; i++) if (i % 3) c.fillRect(tx - 5, gy - 224 + i * 18, 10, 6);
      for (i = 0; i < 3; i++) { c.strokeStyle = hexA(i % 2 ? '#FF9CCB' : col, 0.85); c.lineWidth = 2; c.beginPath(); c.ellipse(tx, gy - 196 + i * 46, 48 - i * 7, 10, Math.sin(t * 1.3 + i) * 0.25, 0, 6.2832); c.stroke(); }
      c.fillStyle = Math.sin(t * 6) > 0 ? '#FF5F6D' : '#5A2030'; disc(c, tx, gy - 242, 3.5);
      c.fillStyle = '#8FF6FF'; disc(c, tx + Math.cos(t * 1.4) * 90, gy - 250 + Math.sin(t * 1.4) * 24, 2.5);
    },
    port: function (c, w, h, gy, t, col) {
      var i, bx, sw, x, hy;
      for (i = 0; i < 4; i++) {
        bx = w * (0.14 + i * 0.24); sw = Math.sin(t * 1.6 + i * 1.7) * 0.42;
        c.fillStyle = hexA(i % 2 ? '#FF9CCB' : col, 0.2); c.beginPath(); c.moveTo(bx, gy - 252); c.lineTo(bx + Math.sin(sw) * 252 - 48, gy); c.lineTo(bx + Math.sin(sw) * 252 + 48, gy); c.closePath(); c.fill();
        c.fillStyle = '#FFE7A6'; c.fillRect(bx - 6, gy - 258, 12, 8);
      }
      c.fillStyle = '#4A4290'; c.fillRect(w * 0.06, gy - 264, w * 0.88, 5); c.fillRect(w * 0.06, gy - 264, 5, 264); c.fillRect(w * 0.94 - 5, gy - 264, 5, 264);
      c.fillStyle = '#2A2170'; c.beginPath(); c.moveTo(w * 0.12, gy); c.lineTo(w * 0.88, gy); c.lineTo(w * 0.96, gy + 34); c.lineTo(w * 0.04, gy + 34); c.closePath(); c.fill();
      c.fillStyle = hexA(col, 0.95); c.fillRect(w * 0.12, gy - 2, w * 0.76, 3);
      c.fillStyle = '#FFE7A6'; for (i = 0; i < 5; i++) { x = w * 0.5 + (i - 2) * 26; rr(c, x - 5, gy - 34 - Math.abs(Math.sin(t * 4 + i)) * 6, 10, 30, 5); c.fill(); }
      for (i = 0; i < 16; i++) {
        x = w * (0.04 + i * 0.062); hy = gy + 84 + (i % 3) * 9;
        c.fillStyle = '#0B0830'; disc(c, x, hy, 12); c.fillRect(x - 12, hy + 6, 24, h - hy);
        if (i % 2 === 0) { c.strokeStyle = i % 4 ? '#8FF6FF' : '#FF9CCB'; c.lineWidth = 3; c.beginPath(); c.moveTo(x + 11, hy - 4); c.lineTo(x + 11 + Math.sin(t * 5 + i) * 7, hy - 30); c.stroke(); }
      }
    },
    green: function (c, w, h, gy, t, col) {
      var cx = w * 0.5, cy = gy - 40, i, s, ww, hh, q, yy, hw, kx = w * 0.78, ky = h * 0.2;
      for (i = 5; i >= 0; i--) { s = 0.2 + i * 0.17 + ((t * 0.12) % 0.17); ww = w * s; hh = h * 0.52 * s; c.strokeStyle = hexA(col, 0.18 + 0.12 * (5 - i)); c.lineWidth = 3; rr(c, cx - ww / 2, cy - hh * 0.62, ww, hh, ww * 0.42); c.stroke(); }
      c.strokeStyle = '#6A62A8'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(cx - 6, cy + 20); c.lineTo(cx - w * 0.36, h); c.moveTo(cx + 6, cy + 20); c.lineTo(cx + w * 0.36, h); c.stroke();
      for (i = 0; i < 8; i++) { q = (i + ((t * 0.8) % 1)) / 8; q = q * q; yy = cy + 20 + q * (h - cy - 20); hw = 6 + q * w * 0.36; c.strokeStyle = 'rgba(106,98,168,.6)'; c.lineWidth = 1 + q * 4; c.beginPath(); c.moveTo(cx - hw, yy); c.lineTo(cx + hw, yy); c.stroke(); }
      c.strokeStyle = '#4A4290'; c.lineWidth = 3; c.beginPath(); c.moveTo(kx, 0); c.lineTo(kx, ky - 24); c.stroke();
      c.fillStyle = '#F2ECD8'; disc(c, kx, ky, 24); c.strokeStyle = '#3A3180'; c.lineWidth = 3; c.beginPath(); c.arc(kx, ky, 24, 0, 6.2832); c.stroke();
      c.strokeStyle = '#1B1450'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(kx, ky); c.lineTo(kx + 10, ky - 6); c.moveTo(kx, ky); c.lineTo(kx - 2, ky - 17); c.stroke();
      c.fillStyle = '#FFE7A6'; for (i = 0; i < 3; i++) { c.globalAlpha = Math.sin(t * 9 + i * 2.1) > -0.3 ? 0.9 : 0.2; c.fillRect(w * (0.12 + i * 0.13), h * 0.19, 24, 4); }
      c.globalAlpha = 1;
    },
    alley: function (c, w, h, gy, t) {
      var i, x, u, ly, q;
      [[0.02, 0.21, 112], [0.25, 0.24, 152], [0.51, 0.2, 122], [0.73, 0.26, 166]].forEach(function (b, j) {
        var bx = w * b[0], bw = w * b[1], bh = b[2];
        c.fillStyle = j % 2 ? '#1B1450' : '#221A5C'; c.fillRect(bx, gy - bh, bw, bh);
        c.fillStyle = '#FFE7A6'; for (i = 0; i < 3; i++) c.fillRect(bx + 10 + i * (bw - 20) / 3, gy - bh + 16, (bw - 20) / 3 - 8, 16);
        c.fillStyle = 'rgba(255,214,150,.88)'; c.fillRect(bx + bw * 0.22, gy - 40, bw * 0.56, 40);
        c.fillStyle = j % 2 ? '#B9543E' : '#8C3E5E'; c.beginPath(); c.moveTo(bx - 6, gy - 44); c.lineTo(bx + bw + 6, gy - 44); c.lineTo(bx + bw, gy - 60); c.lineTo(bx, gy - 60); c.closePath(); c.fill();
        c.globalAlpha = 0.72 + 0.28 * Math.sin(t * 4 + j); c.fillStyle = j % 2 ? '#41E8FF' : '#FF4FD8'; c.fillRect(bx + bw - 13, gy - bh + 40, 9, 46); c.globalAlpha = 1;
      });
      c.strokeStyle = 'rgba(232,185,138,.7)'; c.lineWidth = 1.2; c.beginPath();
      for (x = 0; x <= w; x += 10) { u = (x / w - 0.5) * 2; ly = gy - 236 + 36 * (1 - u * u); if (x) c.lineTo(x, ly); else c.moveTo(x, ly); } c.stroke();
      for (i = 0; i < 8; i++) {
        x = w * (0.06 + i * 0.126); u = (x / w - 0.5) * 2; ly = gy - 236 + 36 * (1 - u * u) + 11 + Math.sin(t * 2 + i) * 1.5;
        glow(c, x, ly, 22, i % 2 ? '#FF8A5C' : '#FFC46B', 0.5);
        c.fillStyle = i % 2 ? '#FF8A5C' : '#FFC46B'; c.beginPath(); c.ellipse(x, ly, 8, 10, 0, 0, 6.2832); c.fill();
      }
      c.fillStyle = '#fff'; for (i = 0; i < 5; i++) { q = (t * 0.5 + i * 0.2) % 1; c.globalAlpha = (1 - q) * 0.3; disc(c, w * 0.37 + Math.sin(i * 3 + q * 4) * 8, gy - 44 - q * 70, 6 + q * 10); }
      c.globalAlpha = 1;
    },
    core: function (c, w, h, gy, t, col) {
      layer(c, city().mid, 40, gy, 1.4, '#150F44', 'rgba(143,246,255,.55)', w);
      [[0.1, 0.2, 300], [0.4, 0.22, 384], [0.7, 0.2, 330]].forEach(function (b, j) {
        var bx = w * b[0], bw = w * b[1], bh = b[2], i, k, hs = 7 + j * 13;
        c.fillStyle = '#0E0A34'; c.fillRect(bx, gy - bh, bw, bh);
        c.fillStyle = hexA(col, 0.95); c.fillRect(bx, gy - bh, bw, 3);
        c.fillStyle = 'rgba(255,231,166,.75)';
        for (i = 0; i < 5; i++) for (k = 0; k < Math.floor(bh / 15) - 1; k++) { hs = (hs * 73 + 31) % 997; if (hs % 5 < 3) c.fillRect(bx + 8 + i * (bw - 16) / 5, gy - bh + 14 + k * 15, (bw - 16) / 5 - 5, 7); }
      });
      c.fillStyle = '#2A2360'; c.fillRect(w * 0.3, gy - 170, w * 0.1, 9); c.fillRect(w * 0.62, gy - 226, w * 0.08, 9);
      [[0.12, 252, '#FF4FD8'], [0.72, 286, '#41E8FF']].forEach(function (b, j) {
        var bx = w * b[0], by = gy - b[1];
        c.fillStyle = hexA(b[2], 0.25 + 0.12 * Math.sin(t * 3 + j * 2)); c.fillRect(bx, by, w * 0.16, 64);
        c.strokeStyle = hexA(b[2], 0.9); c.lineWidth = 1.5; c.strokeRect(bx, by, w * 0.16, 64);
        c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(bx, by + ((t * 40 + j * 20) % 64), w * 0.16, 1.5);
      });
    }
  };
  function vignette(c, w, h, k, t, pi) {
    var col = DC[k], gy = h * 0.64, S0 = city().stars, i;
    c.fillStyle = grad(c, 0, 0, 0, h, [[0, '#05031A'], [0.5, '#120C38'], [1, '#07051C']]); c.fillRect(0, 0, w, h);
    glow(c, w * 0.5, gy, w * 0.95, col, 0.42);
    c.fillStyle = '#DDE6FF'; for (i = 0; i < 40; i++) { c.globalAlpha = 0.3 + 0.4 * (0.5 + 0.5 * Math.sin(t * 1.7 + S0[i][3])); c.fillRect(S0[i][0] * w, S0[i][1] * gy * 0.7, S0[i][2], S0[i][2]); }
    c.globalAlpha = 1;
    c.fillStyle = '#07051C'; c.fillRect(0, gy, w, h - gy);
    c.save(); c.translate((1 - ease(pi / 0.3)) * 46, 0);
    VIG[k](c, w, h, gy, t, col);
    c.restore();
  }
  // 第四幕：列車進站
  function sceneSta(c, w, h, t, p) {
    var py = h * 0.7, i, x;
    c.fillStyle = grad(c, 0, 0, 0, h, [[0, '#0A0726'], [0.6, '#17104A'], [1, '#090620']]); c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(143,246,255,.3)'; c.lineWidth = 2;
    for (i = 0; i < 6; i++) { c.beginPath(); c.ellipse(w * 0.5, h * 0.36, w * (0.55 + i * 0.17), h * (0.2 + i * 0.045), 0, Math.PI, 0); c.stroke(); }
    for (i = 0; i < 5; i++) {
      x = w * (0.1 + i * 0.2);
      c.fillStyle = grad(c, 0, h * 0.2, 0, py, [[0, 'rgba(255,244,214,.16)'], [1, 'rgba(255,244,214,0)']]); c.beginPath(); c.moveTo(x - 16, h * 0.2); c.lineTo(x + 16, h * 0.2); c.lineTo(x + 70, py); c.lineTo(x - 70, py); c.closePath(); c.fill();
      c.fillStyle = 'rgba(255,244,214,.92)'; c.fillRect(x - 16, h * 0.2, 32, 4);
    }
    rr(c, w * 0.26, h * 0.27, w * 0.48, 40, 10); c.fillStyle = '#120C38'; c.fill(); c.strokeStyle = '#8FF6FF'; c.lineWidth = 2; c.stroke();
    c.fillStyle = '#FF4FD8'; c.fillRect(w * 0.31, h * 0.27 + 18.5, w * 0.38, 3); c.fillStyle = '#8FF6FF'; disc(c, w * 0.5, h * 0.27 + 20, 8); c.fillStyle = '#120C38'; disc(c, w * 0.5, h * 0.27 + 20, 4);
    c.fillStyle = '#05031A'; c.fillRect(0, py - 8, w, 14);
    train(c, -30 + (w * 0.93 + 30) * ease(Math.min(1, p / 0.8)), py, 3, 250, 88, p > 0.84 ? Math.min(1, (p - 0.84) / 0.12) : 0);
    c.fillStyle = grad(c, 0, py, 0, h, [[0, '#2A2360'], [1, '#120C38']]); c.fillRect(0, py + 4, w, h - py);
    c.fillStyle = '#FFD86B'; c.fillRect(0, py + 16, w, 4);
    c.fillStyle = 'rgba(255,216,107,.4)'; for (x = 0; x < w; x += 26) c.fillRect(x, py + 27, 16, 3);
    [0.1, 0.9].forEach(function (q) { c.fillStyle = '#1B1450'; c.fillRect(w * q - 9, h * 0.2, 18, h * 0.8); c.fillStyle = '#41E8FF'; c.fillRect(w * q - 9, h * 0.46, 18, 3); });
  }
  // 第五幕：整座城市
  function sceneEnd(c, w, h, t) {
    var C = city(), hz = h * 0.72, i, bx, a, q;
    sky(c, w, hz, t, '#C7528F');
    c.fillStyle = '#0B0830'; c.fillRect(0, hz, w, h - hz);
    glow(c, w * 0.5, hz, w, '#FF6FC8', 0.45);
    for (i = 0; i < 4; i++) {
      bx = w * (0.15 + i * 0.24); a = Math.sin(t * 0.9 + i * 1.3) * 0.5;
      c.fillStyle = i % 2 ? 'rgba(143,246,255,.10)' : 'rgba(255,156,203,.10)'; c.beginPath(); c.moveTo(bx - 4, hz); c.lineTo(bx + Math.sin(a) * h * 0.7 - 40, hz - h * 0.7); c.lineTo(bx + Math.sin(a) * h * 0.7 + 40, hz - h * 0.7); c.lineTo(bx + 4, hz); c.closePath(); c.fill();
    }
    layer(c, C.far, t * 3, hz, 0.9, '#1E1658', 'rgba(255,214,150,.75)', w);
    layer(c, C.mid, t * 5 + 120, hz + 12, 1.25, '#150F44', 'rgba(143,246,255,.7)', w);
    layer(c, C.near, t * 8 + 60, h + 12, 1.5, '#0B0830', 'rgba(255,156,203,.55)', w);
    for (i = 0; i < 24; i++) { q = (t * 0.12 + i * 0.137) % 1; c.globalAlpha = (1 - q) * 0.7; c.fillStyle = i % 3 ? '#8FF6FF' : '#FF9CCB'; c.fillRect(((i * 61) % 97) / 97 * w, h * (0.95 - q * 0.8), 2, 2); }
    c.globalAlpha = 1;
  }
  var SCENE_LEN = { out: 4, win: 4, dist: 1.2, sta: 2.8, end: 2 };
  // 畫 t 秒那一格（w×h 是畫布的邏輯大小）；fade＝要不要畫換幕的淡入淡出。回傳 R.scene(t)
  function introFrame(c, w, h, t, fade) {
    var sc = R.scene(t), len = SCENE_LEN[sc.k], tt = (sc.k === 'dist' ? sc.pi : sc.p) * len, a;
    c.globalAlpha = 1; c.clearRect(0, 0, w, h);
    if (sc.k === 'out') sceneOut(c, w, h, t, sc.p);
    else if (sc.k === 'win') sceneWin(c, w, h, t);
    else if (sc.k === 'dist') vignette(c, w, h, TOUR[sc.i], t, sc.pi);
    else if (sc.k === 'sta') sceneSta(c, w, h, t, sc.p);
    else sceneEnd(c, w, h, t);
    if (fade) {
      a = Math.max(0, 1 - tt / 0.3); if (sc.k !== 'end') a = Math.max(a, 1 - (len - tt) / 0.22);
      if (a > 0) { c.fillStyle = 'rgba(5,3,26,' + Math.min(1, a).toFixed(3) + ')'; c.fillRect(0, 0, w, h); }
    }
    return sc;
  }
  // 減少動態時的五張靜態畫面（第三張把六區排成一頁）
  var STILL_T = [2.6, 6, 9, 17.95, 19.6];
  function introStill(c, w, h, i) {
    if (i !== 2) { introFrame(c, w, h, STILL_T[i], false); return; }
    var cw = w / 2, ch = h * 0.66 / 3, y0 = h * 0.12, s = cw / w;
    c.globalAlpha = 1; c.fillStyle = '#05031A'; c.fillRect(0, 0, w, h);
    TOUR.forEach(function (k, j) {
      var x = (j % 2) * cw, y = y0 + Math.floor(j / 2) * ch;
      c.save(); c.beginPath(); c.rect(x + 4, y + 4, cw - 8, ch - 8); c.clip();
      c.translate(x, y + ch * 0.74 - h * s * 0.64); c.scale(s, s);
      vignette(c, w, h, k, 3 + j, 1);
      c.restore();
      c.strokeStyle = hexA(DC[k], 0.85); c.lineWidth = 1.5; c.strokeRect(x + 4, y + 4, cw - 8, ch - 8);
      c.fillStyle = 'rgba(5,3,26,.72)'; c.fillRect(x + 4, y + 4, cw - 8, 24);
      c.fillStyle = '#F2F4FF'; c.font = '700 13px "Noto Sans TC","PingFang TC","Microsoft JhengHei",system-ui,sans-serif'; c.textBaseline = 'middle'; c.fillText(DN[k], x + 12, y + 17);
    });
  }
  var introOn = null;
  // 播一次入城演出；播完或跳過之後呼叫 onEnd。沒有畫布的環境直接呼叫 onEnd
  function playIntro(onEnd) {
    var fin = false, raf = 0, tmr = 0;
    function end() { if (fin) return; fin = true; introOn = null; if (typeof onEnd === 'function') try { onEnd(); } catch (e) { warn(e); } }
    if (!HAS_DOC || !N()) { end(); return null; }
    if (introOn) return introOn;
    css();
    var E = N().el, s = W.snap(), red = reduced(), name = String((s && s.me && s.me.name) || '').slice(0, 12);
    var cv = E('canvas', { 'aria-hidden': 'true' }), cap = E('div', { class: 'ns-cap', 'aria-live': 'polite' }), bar = E('i');
    var skip = E('button', { class: 'ns-skip', type: 'button', text: '跳過' }), next = E('button', { class: 'ns-next', type: 'button', text: '下一幕' });
    var ttl = E('div', { class: 'ns-ttl' }, [E('b', { text: '歡迎來到新霓市' }), E('span', { text: name ? '市民 ' + name + '，旅途愉快' : '旅途愉快' })]);
    var stage = E('div', { class: 'ns-stage' }, [cv, E('div', { class: 'ns-top' }, [E('span', { class: 'ns-kick', text: 'ARRIVING · NEON CITY' }), skip]), ttl, cap, red ? next : null, E('div', { class: 'ns-pb' }, [bar])]);
    var box = E('div', { class: 'ns-intro', role: 'dialog', 'aria-modal': 'true', 'aria-label': '入城演出', 'data-ns': 'intro', 'data-mode': red ? 'still' : 'play' }, [stage]);
    document.body.appendChild(box);
    var c = null; try { c = cv.getContext('2d'); } catch (e) { c = null; }
    if (!c) { box.remove(); end(); return null; }
    var vh = 844, idx = 0, t0 = 0, lastCap = null;
    function size() {
      var r = stage.getBoundingClientRect(), w = Math.max(160, r.width), h = Math.max(240, r.height), dpr = Math.min(2, G.devicePixelRatio || 1), k = w / VW;
      vh = h / k; cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); c.setTransform(dpr * k, 0, 0, dpr * k, 0, 0);
    }
    function setCap(t) { if (t !== lastCap) { lastCap = t; cap.textContent = t; } }
    function close() {
      if (fin) return;
      if (raf && G.cancelAnimationFrame) G.cancelAnimationFrame(raf); if (tmr) clearTimeout(tmr);
      G.removeEventListener('resize', onSize); document.removeEventListener('keydown', onKey, true);
      box.remove(); end();
    }
    function still() {
      introStill(c, VW, vh, idx);
      setCap(idx === 2 ? '六區掠影：每一區都有自己的樣子' : idx === 4 ? '' : R.caption(R.scene(STILL_T[idx])));
      ttl.className = 'ns-ttl' + (idx === 4 ? ' on' : '');
      next.textContent = idx === 4 ? '進入城市' : '下一幕（' + (idx + 1) + '／5）';
      bar.style.width = ((idx + 1) / 5 * 100) + '%'; box.setAttribute('data-scene', SCENES[idx][0]);
    }
    function frame(ts) {
      if (fin) return;
      if (!t0) t0 = ts;
      var t = (ts - t0) / 1000;
      if (t >= INTRO_SEC) { close(); return; }
      var sc = introFrame(c, VW, vh, t, true);
      setCap(sc.k === 'end' ? '' : R.caption(sc));
      if (sc.k === 'end' && ttl.className !== 'ns-ttl on') ttl.className = 'ns-ttl on';
      bar.style.width = (t / INTRO_SEC * 100).toFixed(1) + '%'; box.setAttribute('data-scene', sc.k);
      loop();
    }
    function loop() { if (G.requestAnimationFrame) raf = G.requestAnimationFrame(frame); else tmr = setTimeout(function () { frame(now()); }, 33); }
    function onSize() { size(); if (red) still(); }
    function onKey(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } }
    skip.addEventListener('click', close);
    next.addEventListener('click', function () { if (idx >= 4) { close(); return; } idx++; still(); });
    G.addEventListener('resize', onSize); document.addEventListener('keydown', onKey, true);
    size();
    if (red) still(); else loop();
    try { skip.focus({ preventScroll: true }); } catch (e2) {}
    introOn = { el: box, close: close, still: red };
    return introOn;
  }

  // ================= 市民身分證（id.card） =================
  function bad(err) { return { ok: false, err: err || '沒有成功' }; }
  function child(ctx, after) { return { venue: ctx && ctx.venue, obj: ctx && ctx.obj, room: ctx && ctx.room, done: after }; }
  // 補發／換發（或第一次申辦）：工本費＋時間，一次結算；一天一次
  function issue() {
    var s = W.snap(); if (!inCity(s)) return bad('還沒進城');
    var st = S().get(), chk = R.reissue(st.id, s), first = !st.id;
    if (!chk.ok) return chk;
    var card = makeCard(st, s, first ? 1 : (st.id.n | 0) + 1);
    var r = W.pay(REISSUE_FEE, first ? '身分證申辦工本費' : '身分證換發工本費', { min: REISSUE_MIN, itemsDel: ['start.idcard'], items: [{ id: 'start.idcard', n: '新霓市市民身分證', cat: '證件', from: '新霓市市政府', note: '市民編號 ' + card.no + '。僅供新霓市遊戲世界使用。' }] }, 'start');
    if (!r.ok) return bad(r.err);
    st = S().get(); st.id = card; S().save();
    W.emit('start.id', { no: card.no, n: card.n });
    hlog(first ? '市政府櫃台核發了你的市民身分證（' + card.no + '）。' : '市政府櫃台換發了新的市民身分證（第 ' + card.n + ' 次發證）。');
    refresh();
    return { ok: true, err: '', card: card };
  }
  function openCard(ctx) {
    var Nn = N(); if (!Nn) return null;
    if (!inCity()) return needCity('市民身分證');
    css();
    var changed = false, h = Nn.open({ kick: 'CITIZEN ID', title: '市民身分證', onClose: function () { done(ctx, changed); } });
    h.el.setAttribute('data-ns', 'card');
    function redo() { if (!h.closed) render(); }
    function doIssue() { var r = issue(); if (r.ok) { changed = true; toast('新的身分證拿到了'); } else toast(r.err); redo(); }
    function render() {
      var s = W.snap(), st = S().get(), c = st.id, counter = atCounter(ctx), chk = R.reissue(c, s), m = byId(MODES, st.mode) || MODES[0], t = st.done && st.tal ? byId(TALENTS, st.tal) : null;
      h.clear();
      if (!c) {
        h.setTitle('市民身分證', '還沒有核發');
        h.body.appendChild(Nn.p(st.born && !st.done ? '完成新人生設定之後，市政府會核發你的市民身分證。' : '這段人生還沒有辦過市民身分證。可以補做人生設定（免費核發），或是到市政府櫃台申辦。'));
        if (!st.done) h.body.appendChild(Nn.row({ icon: '✨', title: st.born ? '開始新人生設定' : '補做人生設定', sub: '世界模式、家庭背景、天賦抽卡、初始技能', run: function () { openSetup({ done: function (ch) { if (ch) changed = true; redo(); } }); } }));
        h.body.appendChild(Nn.row({ icon: '🪪', title: '在櫃台申辦身分證', sub: '工本費 ' + W.nc(REISSUE_FEE) + '、' + REISSUE_MIN + ' 分鐘', right: W.nc(REISSUE_FEE), dis: !counter || !chk.ok, why: !counter ? '要到霓虹中心區的市政府櫃台辦理' : chk.err, once: true, run: doIssue }));
        return;
      }
      h.setTitle('市民身分證', c.no);
      h.body.appendChild(cardView(c, s));
      h.body.appendChild(Nn.kv([
        ['姓名', c.name], ['市民編號', c.no], ['居住行政區', DN[c.dist] || '新霓市'], ['發證日期', dateText(c.day) + (c.n > 1 ? '（第 ' + c.n + ' 次發證）' : '')],
        ['城市權限', 'LEVEL ' + pad(R.level(s.rep), 2) + '（六區聲望合計每 60 升一級）'], ['身分狀態', '正式市民'], ['世界模式', m.n], ['天賦', t ? t.n : '沒有登記']
      ]));
      if (c.name !== s.me.name || (DIST.indexOf(s.homeDist) >= 0 && c.dist !== s.homeDist)) h.body.appendChild(Nn.note('證件上的資料跟現在不一樣了（搬家或改了名字）。到市政府櫃台換發就會更新。'));
      h.body.appendChild(Nn.row({ icon: '🪪', title: '補發／換發身分證', sub: '照現在的住處與造型重新發證：工本費 ' + W.nc(REISSUE_FEE) + '、' + REISSUE_MIN + ' 分鐘', right: W.nc(REISSUE_FEE), dis: !counter || !chk.ok, why: !counter ? '要到霓虹中心區的市政府櫃台辦理（霓光設計館附近）' : chk.err, once: true, run: doIssue }));
      h.body.appendChild(Nn.note('這張證件只在新霓市這個遊戲世界裡使用，是虛構的遊戲證件。'));
    }
    render();
    return h;
  }

  // ================= 世界模式（start.modes） =================
  // 換世界模式（或調整沙盒規則）。不會重新發放任何起始條件；換過之後要過 SWITCH_DAYS 個遊戲日才能再換
  function switchMode(id, rules) {
    var s = W.snap(); if (!inCity(s)) return bad('還沒進城');
    var st = S().get(), m = byId(MODES, id), nr, sw, r;
    if (!m) return bad('沒有這個模式');
    if (m.soon) return bad(m.n + '還在' + SOON);
    nr = m.custom ? R.rules(isObj(rules) ? rules : st.rules) : R.rules(st.rules);
    if (m.id === st.mode && (!m.custom || JSON.stringify(nr) === JSON.stringify(R.rules(st.rules)))) return bad('現在就是這個設定');
    if (m.story && m.id !== st.mode) return bad('故事人生只能在新人生設定時選');
    sw = R.canSwitch(st, s.day); if (!sw.ok) return bad(sw.err);
    r = W.apply({ flags: { 'start.mode': m.id } }, '', 'start'); if (!r.ok) return bad(r.err);
    st = S().get(); st.mode = m.id; st.modeDay = s.day; st.rules = nr;
    if (isObj(st.draft)) { st.draft.mode = m.id; st.draft.rules = cp(nr); if (!m.story) st.draft.story = ''; }
    S().save(); ENV = null;
    W.emit('start.mode', { id: m.id, n: m.n });
    hlog('世界模式換成「' + m.n + '」。');
    refresh();
    return { ok: true, err: '' };
  }
  function modTable() { return N().kv(MODKEYS.map(function (k) { return [k[1], mult(W.mod(k[0], {}))]; })); }
  function openModes(ctx) {
    var Nn = N(); if (!Nn) return null;
    if (!inCity()) return needCity('世界模式');
    css();
    var changed = false, h = Nn.open({ kick: 'WORLD MODE', title: '世界模式', onClose: function () { done(ctx, changed); } });
    h.el.setAttribute('data-ns', 'modes');
    function ask(m) {
      var rules = R.rules(S().get().rules), same = m.id === S().get().mode;
      var c = Nn.open({ kick: 'WORLD MODE', title: same ? '調整沙盒規則' : '換成「' + m.n + '」？', sub: m.d, tapOut: false });
      c.el.setAttribute('data-ns', 'mode-ask');
      function body() {
        var ls = R.modeLines(m.id, rules);
        c.clear();
        c.body.appendChild(sec(same ? '調整之後' : '換了之後'));
        c.body.appendChild(tags(ls.length ? ls : ['照城市原本的行情，沒有加減']));
        if (m.custom) [['price', '物價', '買東西的價錢'], ['wage', '薪水', '打工與上班的收入'], ['rent', '房租', '每期要繳的租金'], ['xp', '技能經驗', '練習時成長的速度']].forEach(function (x) {
          var v = R.rule(rules[x[0]]);
          c.body.appendChild(stepper({ title: x[1], note: x[2], val: mult(v), k: 'rule-' + x[0], noSub: v <= 0.5, noAdd: v >= 1.5, sub: function () { rules[x[0]] = R.rule(v - 0.1); body(); }, add: function () { rules[x[0]] = R.rule(v + 0.1); body(); } }));
        });
        c.body.appendChild(Nn.note('只會改變之後的物價、薪水、房租和成長速度，不會重新發放起始資金、技能點或物品。確認之後要過 ' + SWITCH_DAYS + ' 個遊戲日才能再調整。'));
        c.foot([
          Nn.btn('先不要', function () { c.close(); }, { once: false }),
          Nn.btn(same ? '套用規則' : '確認更換', function () { var r = switchMode(m.id, rules); if (r.ok) { changed = true; c.close(); toast(same ? '沙盒規則更新了' : '世界模式換成' + m.n); if (!h.closed) render(); } else { toast(r.err); body(); } }, { primary: true })
        ]);
      }
      body();
    }
    function render() {
      var s = W.snap(), st = S().get(), cur = byId(MODES, st.mode) || MODES[0], sw = R.canSwitch(st, s.day), lines = R.modeLines(cur.id, st.rules);
      h.clear(); h.setTitle('世界模式', '目前：' + cur.n);
      h.body.appendChild(Nn.p(cur.d));
      h.body.appendChild(tags(lines.length ? lines : ['照城市原本的行情，沒有加減']));
      h.body.appendChild(Nn.note(sw.ok ? '換模式只會改變之後的物價、薪水、房租和成長速度，不會重新發放起始資金或物品。換了之後要過 ' + SWITCH_DAYS + ' 個遊戲日才能再換。' : sw.err + '。'));
      if (cur.custom) h.body.appendChild(Nn.row({ icon: '🎚️', title: '調整沙盒規則', sub: '物價、薪水、房租、技能經驗（0.5 到 1.5 倍）', dis: !sw.ok, why: sw.err, run: function () { ask(cur); } }));
      h.body.appendChild(sec('全部模式'));
      MODES.forEach(function (m) {
        var on = m.id === cur.id, why = on ? '' : m.soon ? SOON + '：' + m.d : m.story ? '只能在新人生設定時選' : !sw.ok ? sw.err : '';
        h.body.appendChild(optRow({ icon: m.ic, title: m.n, sub: m.d, on: on, onText: '✓ 目前', right: m.soon ? SOON : '', dis: !!why, why: why, k: 'mode-' + m.id, run: function () { if (on) { toast('現在就是' + m.n); return; } ask(m); } }));
      });
      h.body.appendChild(sec('現在實際的倍率'));
      h.body.appendChild(modTable());
      h.body.appendChild(Nn.note('這是世界模式、天賦和其他系統加在一起的結果。個別技能或個別地區另外的加成不列在這裡。'));
    }
    render();
    return h;
  }

  // ================= 市政府櫃台（start.gov） =================
  function openGov(ctx) {
    var Nn = N(); if (!Nn) return null;
    if (!inCity()) return needCity('新霓市市政府');
    css();
    var changed = false, counter = atCounter(ctx);
    var h = Nn.open({ kick: 'CITY HALL', title: '新霓市市政府', sub: counter ? '市民服務櫃台' : '線上市民服務', onClose: function () { done(ctx, changed); } });
    h.el.setAttribute('data-ns', 'gov');
    function back(ch) { if (ch) changed = true; if (!h.closed) render(); }
    function render() {
      var s = W.snap(), st = S().get(), m = byId(MODES, st.mode) || MODES[0], t = st.done && st.tal ? byId(TALENTS, st.tal) : null, path = byId(PATHS, st.path), fam = byId(FAMS, st.fam), story = byId(STORIES, st.story), stage = t ? talStage(t) : 0, lines = R.modeLines(m.id, st.rules), chk = R.reissue(st.id, s);
      h.clear();
      h.body.appendChild(Nn.p(counter ? '「您好，這裡是市民服務櫃台。要查資料，還是辦證件？」' : '這裡可以查你的市民資料和世界設定。辦證件要親自到霓虹中心區的市政府櫃台（霓光設計館附近）。'));
      h.body.appendChild(sec('市民資料'));
      h.body.appendChild(Nn.kv([
        ['姓名', s.me.name], ['市民編號', st.id ? st.id.no : '還沒有核發'], ['戶籍', (s.homeName || '住處') + '（' + (DN[s.homeDist] || '新霓市') + '）'],
        ['人生起點', path ? path.n : '沒有登記'], ['家庭背景', fam ? fam.n : '沒有登記'], ['天賦', t ? t.n + '（' + t.r + ' · ' + t.t + '）' : '沒有登記'],
        ['登記日期', st.done ? dateText(st.done) : '還沒完成人生設定']
      ].concat(story ? [['來歷', story.n]] : [])));
      if (t) {
        h.body.appendChild(sec('天賦效果'));
        h.body.appendChild(tags(R.talLines(t.id, stage), 'b'));
        h.body.appendChild(Nn.note('成長階段 ' + (stage + 1) + '／3。' + (stage < 2 ? '相關技能（' + (t.grow === '*' ? '任何一項' : t.grow.map(function (k) { return SKN[k]; }).join('、')) + '）練到 LV.' + (stage ? 50 : 20) + ' 會再變強。' : '已經是最高階段。')));
      }
      h.body.appendChild(sec('世界設定'));
      h.body.appendChild(Nn.kv([['世界模式', m.n], ['模式效果', lines.length ? lines.join('、') : '照城市原本的行情'], ['離線時的城市', '完全暫停（離開遊戲時世界不會變化）']]));
      h.body.appendChild(modTable());
      h.body.appendChild(Nn.note('上面是現在實際的倍率（世界模式、天賦和其他系統加在一起）。'));
      h.body.appendChild(sec(counter ? '櫃台服務' : '服務項目'));
      if (!st.done) h.body.appendChild(Nn.row({ icon: '✨', title: st.born ? '新人生設定' : '補做人生設定', sub: '世界模式、家庭背景、天賦抽卡、初始技能', run: function () { openSetup({ done: back }); } }));
      h.body.appendChild(Nn.row({ icon: '🪪', title: '查看市民身分證', sub: st.id ? st.id.no : '還沒有核發', run: function () { openCard(child(ctx, back)); } }));
      h.body.appendChild(Nn.row({ icon: '🖨️', title: st.id ? '補發／換發身分證' : '申辦身分證', sub: '工本費 ' + W.nc(REISSUE_FEE) + '、' + REISSUE_MIN + ' 分鐘；照現在的住處與造型發證', right: W.nc(REISSUE_FEE), dis: !counter || !chk.ok, why: !counter ? '要親自到市政府櫃台辦理' : chk.err, once: true, run: function () { var r = issue(); if (r.ok) { changed = true; toast('新的身分證拿到了'); render(); openCard(child(ctx, back)); } else { toast(r.err); render(); } } }));
      h.body.appendChild(Nn.row({ icon: '🌐', title: '世界模式', sub: '目前：' + m.n, run: function () { openModes(child(ctx, back)); } }));
      h.body.appendChild(Nn.row({ icon: '💾', title: '存檔管理', sub: '三個手動存檔欄位、匯出與匯入', run: function () { openSaves({ done: back, from: 'gov' }); } }));
      h.body.appendChild(Nn.row({ icon: '🚆', title: '重看入城演出', sub: '約 ' + INTRO_SEC + ' 秒，可以跳過', dis: !HAS_DOC, why: SOON, run: function () { playIntro(); } }));
    }
    render();
    return h;
  }

  // ================= 存檔管理（start.saves） =================
  var SAVE_WAIT = 700;       // 本體的自動存檔延後 500 毫秒才寫；等它寫完再複製
  var loadingText = null;    // 正在讀取某一格：離開頁面前再寫一次，免得被別的存檔動作蓋掉
  function realTime(ms) { if (!ms) return '時間不明'; var d = new Date(ms); return d.getFullYear() + '/' + pad(d.getMonth() + 1, 2) + '/' + pad(d.getDate(), 2) + ' ' + pad(d.getHours(), 2) + ':' + pad(d.getMinutes(), 2); }
  function slotInfo(n) { return R.slotRead(lsGet(KEY_SLOT + n)); }
  function curSave() { var t = lsGet(KEY_SAVE), r; if (!t) return null; try { r = R.checkSave(JSON.parse(t)); } catch (e) { return null; } return r.ok ? r.save : null; }
  function sumLine(s) { return s ? s.date + ' ' + s.hm + ' · ' + W.nc(s.coin) + (s.dist ? ' · ' + DN[s.dist] : '') : ''; }
  // 先讓本體把目前的進度寫進自動存檔，再做 fn
  function flushSave(fn) { if (inCity()) { try { S().save(); } catch (e) { warn(e); } setTimeout(fn, SAVE_WAIT); } else setTimeout(fn, 0); }
  function saveToSlot(n, cb) {
    n = n | 0; if (n < 1 || n > SLOTS) { cb(bad('沒有這個欄位')); return; }
    flushSave(function () {
      var sv = curSave(), p;
      if (!sv) { cb(bad('找不到目前的進度（這台裝置上還沒有自動存檔）')); return; }
      p = R.slotPack(sv, now()); if (!p.ok) { cb(bad(p.err)); return; }
      if (!lsSet(KEY_SLOT + n, p.text)) { cb(bad('裝置空間不夠，沒有存成功')); return; }
      cb({ ok: true, err: '', sum: R.sum(sv) });
    });
  }
  function putSlot(n, save, at) {
    n = n | 0; if (n < 1 || n > SLOTS) return bad('沒有這個欄位');
    var p = R.slotPack(save, at || now()); if (!p.ok) return bad(p.err);
    return lsSet(KEY_SLOT + n, p.text) ? { ok: true, err: '' } : bad('裝置空間不夠，沒有存成功');
  }
  function delSlot(n) { n = n | 0; if (n < 1 || n > SLOTS) return bad('沒有這個欄位'); return lsDel(KEY_SLOT + n) ? { ok: true, err: '' } : bad('這台裝置不能刪除存檔'); }
  // 讀取某一格：把它寫回自動存檔的位置，然後重新載入頁面（回到標題畫面按「繼續」）
  function loadSlot(n) {
    var sl = slotInfo(n | 0); if (!sl) return bad('這一格是空的'); if (!sl.ok) return bad(sl.err);
    var text = JSON.stringify(sl.save);
    loadingText = text;
    setTimeout(function () {
      if (!lsSet(KEY_SAVE, text)) { loadingText = null; toast('裝置空間不夠，沒有讀取成功'); return; }
      try { G.location.reload(); } catch (e) { warn('不能重新載入頁面：', e); }
    }, inCity() ? SAVE_WAIT : 30);
    return { ok: true, err: '' };
  }
  function download(name, text) {
    if (!HAS_DOC) return false;
    try {
      var blob = new G.Blob([text], { type: 'application/json' }), url = G.URL.createObjectURL(blob), a = document.createElement('a');
      a.href = url; a.download = name; a.style.display = 'none'; document.body.appendChild(a); a.click();
      setTimeout(function () { try { a.remove(); G.URL.revokeObjectURL(url); } catch (e) {} }, 2000);
      return true;
    } catch (e) { warn('不能下載檔案：', e); return false; }
  }
  // 確認用的小面板
  function confirmBox(o) {
    var Nn = N(), c = Nn.open({ kick: o.kick || 'SAVE DATA', title: o.title, sub: o.sub, tapOut: false });
    c.el.setAttribute('data-ns', 'confirm');
    (o.lines || []).forEach(function (t) { c.body.appendChild(Nn.p(t)); });
    if (o.note) c.body.appendChild(Nn.note(o.note));
    c.foot([Nn.btn('取消', function () { c.close(); }, { once: false }), Nn.btn(o.yes || '確認', function (b) { o.run(c, b); }, { primary: true })]);
    return c;
  }
  function openOffline() {
    var Nn = N(); if (!Nn) return null;
    var h = Nn.open({ kick: 'OFFLINE', title: '離線時的城市', sub: '你不在的時候，新霓市怎麼過' });
    h.el.setAttribute('data-ns', 'offline');
    h.body.appendChild(Nn.p('新霓市的時間跟著你的行動前進。離開遊戲時世界會停在那一刻，不會因為沒上線而錯過或損失任何東西，也不會因為掛著不玩而多出收入或道具。'));
    OFFS.forEach(function (o) { h.body.appendChild(optRow({ icon: o[3] ? '⏳' : '⏸️', title: o[1], sub: o[2], on: !o[3], onText: '✓ 使用中', right: SOON, dis: !!o[3], why: SOON + '：' + o[2], run: function () { toast('目前就是「' + o[1] + '」'); } })); });
    h.body.appendChild(Nn.note('其他三種模式需要城市在背景自己運轉，還沒做好之前不能選。'));
    return h;
  }
  function openAway(ms) {
    var Nn = N(), s = W.snap(); if (!Nn || !inCity(s)) return null;
    unpill('away');
    var h = Nn.open({ kick: 'WELCOME BACK', title: '歡迎回來', sub: '你離開了 ' + R.away(ms) });
    h.el.setAttribute('data-ns', 'away');
    h.body.appendChild(Nn.p('這段時間城市照常運轉：'));
    R.awayLines(s, ms).forEach(function (t) { h.body.appendChild(Nn.p('・' + t)); });
    h.body.appendChild(Nn.kv([['你的時間', '停在離開的那一刻（第 ' + s.day + ' 天 ' + s.hhmm + '）'], ['離線期間', '沒有任何收入、道具或進度變化']]));
    h.body.appendChild(Nn.row({ icon: '🌙', title: '離線時的城市', sub: '目前：完全暫停', run: openOffline }));
    h.foot([Nn.btn('繼續這一天', function () { h.close(); }, { primary: true, once: false })]);
    return h;
  }
  // 匯入：text 是檔案內容。格式對了就讓玩家選要放進哪一格（不會直接蓋掉目前的進度）
  function importBad(err) {
    var Nn = N(); if (!Nn) return null;
    var h = Nn.open({ kick: 'IMPORT', title: '這個檔案不能匯入', sub: err });
    h.el.setAttribute('data-ns', 'import-bad');
    h.body.appendChild(Nn.p('沒有匯入任何東西，原本的存檔都沒有變。'));
    h.body.appendChild(Nn.note('請選從「匯出」下載的 .json 檔。'));
    return h;
  }
  function importText(text, after) {
    var Nn = N(), r = R.importDoc(text), h;
    if (!Nn) return r;
    if (!r.ok) { importBad(r.err); return r; }
    h = Nn.open({ kick: 'IMPORT', title: '匯入存檔', sub: R.sumText(r.sum), tapOut: false });
    h.el.setAttribute('data-ns', 'import');
    h.body.appendChild(Nn.kv([['市民', r.sum.name], ['進度', '第 ' + r.sum.day + ' 天 · ' + r.sum.date + ' ' + r.sum.hm], ['霓幣', W.nc(r.sum.coin)], ['匯出時間', r.at ? realTime(r.at) : '時間不明']]));
    h.body.appendChild(Nn.p('要放進哪一個欄位？放進去之後再按「讀取」才會換成這份進度。'));
    [1, 2, 3].forEach(function (n) {
      var sl = slotInfo(n);
      h.body.appendChild(Nn.row({ icon: '💾', title: '放進欄位 ' + n, sub: sl ? (sl.ok ? '會蓋掉：' + R.sumText(sl.sum) : '會蓋掉壞掉的資料') : '空的', once: true, run: function () { var p = putSlot(n, r.save, r.at || now()); h.close(); toast(p.ok ? '已經匯入到欄位 ' + n : p.err); if (after) after(p.ok); } }));
    });
    return r;
  }
  function openSaves(ctx) {
    var Nn = N(); if (!Nn) return null;
    css();
    var changed = false, busy = false, msg = '';
    var h = Nn.open({ kick: 'SAVE DATA', title: inCity() ? '存檔與世界設定' : '存檔與設定', onClose: function () { done(ctx, changed); } });
    h.el.setAttribute('data-ns', 'saves');
    function redo() { if (!h.closed) render(); }
    function doExport(save) { var d = R.exportDoc(save, now()); if (!d.ok) { toast(d.err); return; } if (download(d.name, d.text)) toast('已經下載：' + d.name); else showText(d); }
    // 不能下載檔案的裝置：把內容列出來讓玩家自己複製
    function showText(d) {
      var c = Nn.open({ kick: 'EXPORT', title: '匯出存檔', sub: d.name });
      c.el.setAttribute('data-ns', 'export-text');
      c.body.appendChild(Nn.p('這台裝置不能直接下載檔案。把下面的文字全部複製起來，存成 .json 檔就可以了。'));
      c.body.appendChild(Nn.el('textarea', { readonly: true, rows: '8', 'aria-label': '存檔內容', style: { width: '100%', boxSizing: 'border-box', borderRadius: '12px', border: '0', padding: '10px', font: '12px/1.5 monospace', color: '#DDE2FF', background: 'rgba(0,0,0,.35)' }, text: d.text }));
    }
    function fileBtn() {
      var E = Nn.el, inp = E('input', { class: 'ns-file', type: 'file', accept: '.json,application/json', 'aria-label': '選擇要匯入的存檔檔案' });
      inp.addEventListener('change', function () {
        var f = inp.files && inp.files[0]; if (!f) return;
        if (f.size > MAXFILE) { importBad(R.TOO_BIG); inp.value = ''; return; }
        var fr = new G.FileReader();
        fr.onload = function () { importText(String(fr.result || ''), function (ok) { if (ok) changed = true; redo(); }); inp.value = ''; };
        fr.onerror = function () { toast('讀不到這個檔案'); inp.value = ''; };
        fr.readAsText(f);
      });
      return E('label', { class: 'nui-b ns-filel' }, ['匯入存檔檔案', inp]);
    }
    function slotCard(n, cur) {
      var E = Nn.el, sl = slotInfo(n), head = [E('div', { class: 'nui-code', text: 'SLOT ' + n }), E('div', { class: 'nui-ct', text: '欄位 ' + n + (sl ? sl.ok ? '：' + R.sumText(sl.sum) : '：資料壞了' : '：空的') })], kids, fig;
      if (sl && sl.ok) {
        head.push(E('div', { class: 'nui-s', text: sumLine(sl.sum) + (isNum(sl.sum.age) ? ' · ' + sl.sum.age + ' 歲' : '') }), E('div', { class: 'nui-note', style: { margin: '4px 0 0' }, text: '存檔時間 ' + realTime(sl.at) }));
        // 存檔卡片上的人物頭像（照那份存檔的外觀畫）
        fig = E('div', { class: 'ns-sav', 'aria-hidden': 'true' }); fig.innerHTML = R.avatarSvg(sl.save && sl.save.av);
        kids = [E('div', { class: 'ns-savr' }, [fig, E('div', { class: 'ns-savt' }, head)])];
      } else {
        if (sl) head.push(E('div', { class: 'nui-s', text: sl.err + '。可以刪除，或用新的進度蓋掉。' }));
        kids = head;
      }
      var bSave = Nn.btn(busy ? '存檔中…' : sl ? '存入（蓋掉）' : '把目前進度存到這裡', function () {
        if (sl) confirmBox({ title: '蓋掉欄位 ' + n + '？', sub: sl.ok ? R.sumText(sl.sum) : '這一格的資料壞了', lines: ['這一格原本的存檔會換成目前的進度' + (cur ? '（' + R.sumText(cur) + '）' : '') + '，換掉之後救不回來。'], yes: '蓋掉並存檔', run: function (c) { c.close(); doSave(n); } });
        else doSave(n);
      }, { once: false, dis: busy || !cur, why: cur ? '' : '還沒有進度', primary: !sl });
      var rowA = [bSave], rowB = [];
      if (sl) {
        rowA.push(Nn.btn('讀取', function () {
          confirmBox({ title: '讀取欄位 ' + n + '？', sub: R.sumText(sl.sum), lines: ['目前的進度' + (cur ? '（' + R.sumText(cur) + '）' : '') + '會換成這一格的存檔，頁面會重新載入，回到標題畫面後按「繼續」。', '如果目前的進度還想留著，請先把它存到別的欄位。'], yes: '讀取並重新載入', run: function (c, b) { var r = loadSlot(n); if (!r.ok) { toast(r.err); c.close(); redo(); return; } if (b) b.textContent = '讀取中…'; } });
        }, { once: false, dis: busy || !sl.ok, why: sl.ok ? '' : '資料壞了' }));
        rowB.push(Nn.btn('匯出', function () { doExport(sl.save); }, { once: false, dis: !sl.ok }));
        rowB.push(Nn.btn('刪除', function () { confirmBox({ title: '刪除欄位 ' + n + '？', sub: sl.ok ? R.sumText(sl.sum) : '這一格的資料壞了', lines: ['刪掉之後救不回來。目前的進度不受影響。'], yes: '刪除', run: function (c) { var r = delSlot(n); c.close(); toast(r.ok ? '欄位 ' + n + ' 清空了' : r.err); redo(); } }); }, { once: false }));
      }
      kids.push(E('div', { class: 'ns-row2' }, rowA)); if (rowB.length) kids.push(E('div', { class: 'ns-row2' }, rowB));
      return E('div', { class: 'nui-card', 'data-ns': 'slot', 'data-slot': String(n) }, kids);
    }
    function doSave(n) {
      if (busy) return;
      busy = true; msg = ''; render();
      saveToSlot(n, function (r) { busy = false; msg = r.ok ? '已經存到欄位 ' + n + '：' + R.sumText(r.sum) : '沒有存成功：' + r.err; toast(r.ok ? '已經存到欄位 ' + n : r.err); redo(); });
    }
    function render() {
      var city0 = inCity(), s = W.snap(), sv = curSave(), cur = sv ? R.sum(sv) : null, st = city0 ? S().get() : null, m, y = h.body.scrollTop;
      if (city0 && s) cur = R.sum({ me: s.me, day: s.day, min: s.min, coin: s.coin, dist: s.dist });   // 城裡用現在的狀態當摘要（自動存檔慢半秒）
      h.clear();
      h.body.appendChild(sec('目前的進度'));
      h.body.appendChild(Nn.kv(cur ? [['市民', cur.name], ['進度', '第 ' + cur.day + ' 天 · ' + cur.date + ' ' + cur.hm], ['霓幣', W.nc(cur.coin)]] : [['進度', '這台裝置上還沒有存檔']]));
      h.body.appendChild(Nn.note('進度會自動存在這台裝置上。下面的三個欄位是你自己另外留的備份，換裝置或清除瀏覽器資料之前，記得先匯出。'));
      h.body.appendChild(Nn.el('div', { class: 'ns-row2' }, [Nn.btn('匯出目前進度', function () { flushSave(function () { var v = curSave(); if (v) doExport(v); else toast('找不到目前的進度'); }); }, { once: false, dis: !cur, why: '還沒有進度' }), fileBtn()]));
      if (msg) h.body.appendChild(Nn.el('div', { class: 'ns-warn', role: 'status', text: msg }));
      h.body.appendChild(sec('手動存檔'));
      [1, 2, 3].forEach(function (n) { h.body.appendChild(slotCard(n, cur)); });
      if (city0) {
        m = byId(MODES, st.mode) || MODES[0];
        h.body.appendChild(sec('世界與人生'));
        if (!st.done) h.body.appendChild(Nn.row({ icon: '✨', title: st.born ? '新人生設定' : '補做人生設定', sub: st.born ? '世界模式、家庭背景、天賦抽卡、初始技能' : '這段人生還沒做過設定；做一次就好，不會動到你現有的霓幣', run: function () { openSetup({ done: function (ch) { if (ch) changed = true; redo(); } }); } }));
        h.body.appendChild(Nn.row({ icon: '🌐', title: '世界模式', sub: '目前：' + m.n, run: function () { openModes({ done: function (ch) { if (ch) changed = true; redo(); } }); } }));
        h.body.appendChild(Nn.row({ icon: '🪪', title: '市民身分證', sub: st.id ? st.id.no : '還沒有核發', run: function () { openCard({ done: redo }); } }));
        h.body.appendChild(Nn.row({ icon: '🏛️', title: '市民資料與世界設定', sub: '市政府的線上服務', run: function () { openGov({ done: redo }); } }));
        h.body.appendChild(Nn.row({ icon: '🌙', title: '離線時的城市', sub: '目前：完全暫停', run: openOffline }));
        h.body.appendChild(Nn.row({ icon: '🚆', title: '重看入城演出', sub: '約 ' + INTRO_SEC + ' 秒，可以跳過', dis: !HAS_DOC, why: SOON, run: function () { playIntro(); } }));
      } else h.body.appendChild(Nn.note('世界模式、市民身分證這些設定，要進城之後從 城市選單 › 存檔與世界設定 打開。'));
      h.body.scrollTop = y;
    }
    render();
    return h;
  }

  // ================= 本體事件、離線、登記 =================
  var seenAt = 0;
  // 存檔的旗標寫著做過設定、自己的紀錄卻不見了（例如匯入的存檔少了這一塊）：照旗標補回來，不能再領一次起始條件
  function repairDone(snap) {
    var f = (snap && snap.flags) || {}, st = S().get();
    if (st.done || !f['start.done']) return false;
    st.done = Math.max(1, Number(f['start.done']) | 0);
    if (byId(MODES, f['start.mode']) && !byId(MODES, f['start.mode']).soon) st.mode = f['start.mode'];
    if (byId(PATHS, f['start.path'])) st.path = f['start.path'];
    if (byId(FAMS, f['start.fam'])) st.fam = f['start.fam'];
    if (byId(TALENTS, f['start.tal'])) st.tal = f['start.tal'];
    st.draft = null; st.hide = 1;
    S().save(); ENV = null;
    return true;
  }
  function touchSeen(force) { var t = now(); if (!force && t - seenAt < 20000) return; seenAt = t; lsSet(KEY_SEEN, String(t)); }
  function onEvt(type, snap) {
    ENV = null;
    if (type === 'life') {
      var st = S().get();
      // 同一段人生收到第二次 life（不該發生，但要擋）：種子不重骰、已經做完的設定不重來
      if (st.done) return;
      if (!st.born) st.born = Math.max(1, snap.day | 0);
      if (!st.seed) st.seed = newSeed(snap);
      st.hide = 0; S().save();
      touchSeen(true); pillSync();
      return;
    }
    if (type === 'load') {
      repairDone(snap);
      var last = Number(lsGet(KEY_SEEN)) || 0, t = now(), away = last && t > last ? t - last : 0;
      touchSeen(true); pillSync();
      if (away >= AWAY_MIN) {
        hlog('歡迎回來。你離開了 ' + R.away(away) + '，這段時間城市照常運轉；你的時間停在離開的那一刻。');
        pill('away', { icon: '🌙', title: '歡迎回來', sub: '你離開了 ' + R.away(away) + ' · 城市照常運轉', run: function () { openAway(away); } });
      } else unpill('away');
      return;
    }
    touchSeen(false);
  }
  // 手機 App：只登記手機保留清單裡有的 id（清單由 phone.js 提供）
  function regPhone() {
    var P = G.NeonPhone; if (!P || typeof P.app !== 'function') return;
    var list = Array.isArray(P.APPS) ? P.APPS : Array.isArray(P.RESERVED) ? P.RESERVED : Array.isArray(P.ids) ? P.ids : null, ids = null;
    if (list) ids = list.map(function (x) { return isObj(x) ? String(x.id || '') : String(x); });
    function pick(c) { for (var i = 0; i < c.length; i++) if (ids ? ids.indexOf(c[i]) >= 0 : i === 0) return c[i]; return ''; }
    var a = pick(['idcard', 'id', 'citizen', 'gov']), b = pick(['saves', 'save', 'backup']);
    try {
      if (a) P.app({ id: a, n: '市民證', icon: '🪪', sub: '身分證與市民資料', order: 80, open: function () { openGov({}); } });
      if (b && ids) P.app({ id: b, n: '存檔', icon: '💾', sub: '手動存檔、匯出與匯入', order: 95, open: function () { openSaves({}); } });
    } catch (e) { warn('手機 App 沒有登記成功：', e); }
  }

  G.NeonStart = {
    v: 1, R: R,
    // 世界模式與天賦（world-systems.md §2）
    mode: function () { var m = curMode(); return { id: m.id, n: m.n }; },
    talent: function () { var t = curTalent(); return t ? { id: t.id, n: t.n, r: t.r, stage: talStage(t) } : null; },
    // 這段人生的設定狀態：{ born, done, pending, mode, path, fam, talent, id }
    status: function () {
      if (!inCity()) return null;
      var st = S().get();
      return { born: !!st.born, done: !!st.done, pending: !!(st.born && !st.done), mode: st.mode, path: st.path, fam: st.fam, talent: st.done ? st.tal : '', story: st.story, id: st.id ? cp(st.id) : null };
    },
    id: function () { if (!inCity()) return null; var c = S().get().id; return c ? cp(c) : null; },
    setup: function (ctx) { return openSetup(ctx || {}); },
    card: function (ctx) { return openCard(ctx || {}); },
    modes: function (ctx) { return openModes(ctx || {}); },
    gov: function (ctx) { return openGov(ctx || {}); },
    saves: function (ctx) { return openSaves(ctx || {}); },
    intro: function (onEnd) { return playIntro(onEnd); },
    switchMode: switchMode, reissue: issue,
    // 存檔欄位（1–3）
    slot: function (n) { var s = slotInfo(n | 0); return s ? { ok: s.ok, err: s.err, at: s.at, sum: s.sum, size: s.size } : null; },
    saveSlot: saveToSlot, loadSlot: loadSlot, delSlot: delSlot,
    importText: importText,
    away: openAway, offline: openOffline
  };

  W.sys({
    id: 'start',
    init: function () {},
    on: function (type, snap) { try { onEvt(type, snap); } catch (e) { warn('處理事件出錯：', type, e); } },
    ui: {
      'id.card': function (ctx) { return openCard(ctx); },
      'start.modes': function (ctx) { return openModes(ctx); },
      'start.gov': function (ctx) { return openGov(ctx); },
      'start.saves': function (ctx) { return openSaves(ctx); }
    }
  });
  W.ready(function () {
    W.mods.push(modFn);
    regPhone();
    if (!HAS_DOC) return;
    // 離開頁面：記下現在的時間（回來時算離開了多久）；正在讀取存檔欄位時把那一格再寫一次
    var leave = function () { if (loadingText) lsSet(KEY_SAVE, loadingText); if (inCity()) touchSeen(true); };
    G.addEventListener('pagehide', leave);
    G.addEventListener('beforeunload', leave);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden' && inCity()) touchSeen(true); });
  });
})();
