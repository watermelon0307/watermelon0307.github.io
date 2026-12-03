/* 角色手機 CHARACTER PHONE · 資料引擎（window.CPEngine）
 *
 * 這是一部「虛構的手機」：裡面的聯絡人、備忘錄、歌單、訂單、行程……全部依角色人設＋決定性亂數生成，
 * 不是任何人的真實裝置，也不讀取真人手機、通訊、密碼或定位。
 *
 * 種子：帳號 id ＋ 角色 id。同一個帳號、同一位角色，每次打開內容一致；換帳號或換角色完全是另一部手機。
 * 生活會往前走：每一天的「事件」是（種子＋日期）的純函式，打開時只把「上次打開到現在」之間發生的事件補進來
 *   （一次最多補 7 天），不計時、不呼叫模型。一件事會同時寫進好幾個 App（去咖啡館→相片＋消費＋行程），
 *   用同一個事件 id（ev）串起來，各 App 的詳情頁可以互相跳。
 * 存在這台裝置：IndexedDB「warmth-charphone」（存不了就退回 localStorage），鍵＝帳號 id＋角色 id。不做雲端同步。
 * 分級：戀愛向的內容只在「角色年滿 18、不是親情鎖、關係是戀愛向」時才會出現（rating.js 同一套判斷）；
 *   親情鎖（data.familyLock）只產生家常／親情內容。
 */
(function (root) {
  'use strict';
  var DAY = 864e5, HOUR = 36e5, MIN = 6e4, VER = 2, MAX_CATCH = 7, HIST = 21;

  // ---------- 決定性亂數 ----------
  function hash(str) {
    str = String(str); var h = 1779033703 ^ str.length;
    for (var i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = h << 13 | h >>> 19; }
    h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^ (h >>> 16)) >>> 0;
  }
  function RNG(seed) {
    var a = (typeof seed === 'number' ? seed : hash(seed)) >>> 0;
    function f() { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
    f.int = function (lo, hi) { return lo + Math.floor(f() * (hi - lo + 1)); };
    f.pick = function (arr) { return arr[Math.floor(f() * arr.length)]; };
    f.chance = function (p) { return f() < p; };
    f.shuffle = function (arr) { var b = arr.slice(); for (var i = b.length - 1; i > 0; i--) { var j = Math.floor(f() * (i + 1)); var t = b[i]; b[i] = b[j]; b[j] = t; } return b; };
    f.some = function (arr, n) { return f.shuffle(arr).slice(0, n); };
    f.weighted = function (pairs) { var s = 0, i; for (i = 0; i < pairs.length; i++) s += pairs[i][1]; var x = f() * s; for (i = 0; i < pairs.length; i++) { x -= pairs[i][1]; if (x <= 0) return pairs[i][0]; } return pairs[pairs.length - 1][0]; };
    return f;
  }

  // ---------- 時間 ----------
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function dayKey(t) { var d = new Date(t); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function dayStart(t) { var d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); }
  function keyStart(k) { var a = k.split('-'); return new Date(+a[0], +a[1] - 1, +a[2]).getTime(); }
  function addDays(t, n) { var d = new Date(dayStart(t)); d.setDate(d.getDate() + n); return d.getTime(); }

  // ---------- 八種手機風格 ----------
  // apps：裝了哪些 App；epd：一天幾件事；w：各種事件的比重；late：作息往後挪幾小時；money：起始餘額範圍；pay：一次進帳
  var ARCH = {
    jirai: { name: '地雷系', en: 'JIRAI', apps: ['msg', 'call', 'contacts', 'photos', 'notes', 'cal', 'music', 'web', 'wallet', 'shop', 'weather', 'clock', 'calc', 'usage', 'settings', 'angel', 'store'], epd: [4, 7], contacts: 13, late: 2, money: [600, 5200], pay: [9000, 16000],
      w: { cafe: 3, meal: 2, music: 3, read: 0.2, shop: 1.3, walk: 0.8, call: 1.2, chat: 3, work: 1.2, game: 0.8, create: 1.4, search: 2, transit: 1 } },
    bungei: { name: '文藝系', en: 'BUNGEI', apps: ['msg', 'call', 'contacts', 'photos', 'notes', 'cal', 'music', 'web', 'wallet', 'shop', 'weather', 'clock', 'calc', 'read', 'usage', 'settings', 'angel', 'mail', 'store'], epd: [3, 5], contacts: 11, late: 0, money: [4000, 22000], pay: [28000, 42000],
      w: { cafe: 2.6, meal: 1.6, music: 2.2, read: 3.4, shop: 0.4, walk: 2.2, call: 0.8, chat: 1.4, work: 1.6, game: 0.1, create: 1.8, search: 1.6, transit: 1 } },
    tech: { name: '科技系', en: 'TECH', apps: ['msg', 'call', 'contacts', 'photos', 'notes', 'cal', 'music', 'web', 'wallet', 'shop', 'weather', 'clock', 'calc', 'read', 'usage', 'settings', 'angel', 'mail', 'health', 'store'], epd: [4, 6], contacts: 14, late: 1, money: [30000, 160000], pay: [62000, 98000],
      w: { cafe: 1.4, meal: 1.8, music: 2.2, read: 1.2, shop: 0.7, walk: 0.8, call: 0.6, chat: 1.6, work: 3.2, game: 1.2, create: 0.6, search: 3, transit: 1.2 } },
    sunny: { name: '陽光系', en: 'SUNNY', apps: ['msg', 'call', 'contacts', 'photos', 'notes', 'cal', 'music', 'web', 'wallet', 'shop', 'weather', 'clock', 'calc', 'usage', 'settings', 'angel', 'health', 'store'], epd: [5, 8], contacts: 24, late: -1, money: [3000, 18000], pay: [26000, 38000],
      w: { cafe: 2.2, meal: 2.6, music: 2, read: 0.3, shop: 0.5, walk: 3.6, call: 2.2, chat: 3.2, work: 1.4, game: 0.8, create: 0.6, search: 1.2, transit: 1.4 } },
    cool: { name: '冷淡系', en: 'COOL', apps: ['msg', 'call', 'contacts', 'photos', 'notes', 'cal', 'music', 'wallet', 'weather', 'clock', 'calc', 'settings', 'angel', 'store'], epd: [2, 3], contacts: 6, late: 1, money: [8000, 60000], pay: [36000, 52000],
      w: { cafe: 1, meal: 1.6, music: 2, read: 1, shop: 0.15, walk: 1.6, call: 0.4, chat: 0.6, work: 2, game: 0.2, create: 0.3, search: 0.2, transit: 1.4 } },
    art: { name: '藝術系', en: 'ATELIER', apps: ['msg', 'call', 'contacts', 'photos', 'notes', 'cal', 'music', 'web', 'wallet', 'shop', 'weather', 'clock', 'calc', 'read', 'usage', 'settings', 'angel', 'store'], epd: [3, 6], contacts: 12, late: 2, money: [900, 14000], pay: [8000, 30000],
      w: { cafe: 2, meal: 1.4, music: 2.8, read: 1.2, shop: 0.7, walk: 1.8, call: 0.6, chat: 1.6, work: 1.4, game: 0.3, create: 3.6, search: 1.6, transit: 1 } },
    gamer: { name: '遊戲宅', en: 'PLAYER', apps: ['msg', 'call', 'contacts', 'photos', 'notes', 'cal', 'music', 'web', 'wallet', 'shop', 'weather', 'clock', 'calc', 'read', 'usage', 'settings', 'angel', 'ach', 'store'], epd: [4, 6], contacts: 10, late: 3, money: [1500, 20000], pay: [30000, 46000],
      w: { cafe: 0.6, meal: 2.2, music: 1.8, read: 0.8, shop: 0.9, walk: 0.3, call: 0.5, chat: 2.2, work: 1.6, game: 4.2, create: 0.4, search: 2, transit: 0.6 } },
    biz: { name: '商務系', en: 'EXECUTIVE', apps: ['msg', 'call', 'contacts', 'photos', 'notes', 'cal', 'music', 'web', 'wallet', 'shop', 'weather', 'clock', 'calc', 'read', 'usage', 'settings', 'angel', 'mail', 'health', 'store'], epd: [5, 7], contacts: 28, late: -1, money: [180000, 900000], pay: [140000, 260000],
      w: { cafe: 1.6, meal: 2, music: 1, read: 1.2, shop: 0.4, walk: 1.4, call: 3, chat: 1.4, work: 4.2, game: 0, create: 0.1, search: 1.2, transit: 2 } }
  };
  var ARCH_IDS = ['jirai', 'bungei', 'tech', 'sunny', 'cool', 'art', 'gamer', 'biz'];
  // 關鍵字：[強, 弱]。職業比重最高，其次人格標籤，再來是其他人設文字
  var KW = {
    jirai: [/地雷|病嬌|病娇|量產型|哥德|蘿莉塔|洛麗塔|lolita|小惡魔|佔有慾|占有欲|依存|愛哭|厭世|偶像|女僕|美甲/i, /黏人|撒嬌|敏感|情緒化|任性|愛吃醋|吃醋|可愛|甜/],
    bungei: [/文藝|文學|作家|詩|書店|編輯|古典|圖書|助教|教授|占卜|古董|茶|寫作|小說家|翻譯|花店|歷史/, /溫柔|安靜|內向|沉穩|細膩|念舊|慢熱/],
    tech: [/工程師|程式|駭客|黑客|科技|機器人|仿生|研究員|資料|數據|科學家|理工|實驗室|博士|開發者|AI|人工智慧|賽博|電子/i, /理性|邏輯|嚴謹|效率|宅/],
    sunny: [/陽光|元氣|活潑|開朗|運動|小狗|熱血|社牛|體育|教練|籃球|足球|游泳|樂天|太陽/, /樂觀|天真|愛笑|直球|熱情|外向|單純/],
    cool: [/冷淡|清冷|高冷|冷漠|寡言|話少|沉默|疏離|禁慾|面癱|無口|殺手|冷酷|厭人|酷/, /神秘|獨來獨往|慢熱|淡/],
    art: [/藝術|畫家|插畫|音樂人|設計師|攝影|樂手|吉他|舞者|歌手|創作|漫畫家|刺青|雕塑|樂團|鋼琴|調香|陶藝/, /浪漫|感性|自由|隨性|敏銳/],
    gamer: [/遊戲|電競|主播|實況|動漫|二次元|御宅|宅男|宅女|玩家|企劃|夜貓|網咖|vtuber/i, /慵懶|懶|天然呆|愛睡|吐槽/],
    biz: [/總裁|商務|經理|律師|醫師|醫生|秘書|上司|老闆|菁英|精英|企業|投資|顧問|霸總|執行長|CEO|主管|金融|會計|檢察|外交/i, /成熟|幹練|嚴肅|強勢|腹黑|優雅|掌控/]
  };
  function classify(ch) {
    var d = (ch && ch.data) || {}, tags = (d.tags && d.tags.core) || [], sc = {}, best = '', bv = 0;
    var occ = String(d.occupation || ''), first = String(tags[0] || ''), rest = tags.slice(1).join(' ');
    var other = [d.tags && d.tags.contrast, d.tagline, d.persona, d.background, (d.likes || []).join(' '), d.appearance].join(' ').slice(0, 1600);
    ARCH_IDS.forEach(function (id) {
      var k = KW[id], s = 0;
      function add(text, w) { if (!text) return; if (k[0].test(text)) s += w; if (k[1].test(text)) s += w * 0.4; }
      add(occ, 5); add(first, 4); add(rest, 3);
      var m = other.match(new RegExp(k[0].source, 'gi')); if (m) s += Math.min(3, m.length) * 1;
      var m2 = other.match(new RegExp(k[1].source, 'g')); if (m2) s += Math.min(3, m2.length) * 0.35;
      sc[id] = s; if (s > bv) { bv = s; best = id; }
    });
    if (bv < 1) {   // 人設太少：看性格滑桿，再不行用種子決定（同一位角色永遠同一種）
      var p = d.personality || {};
      if (typeof p.rational === 'number' && typeof p.humor === 'number') {
        if (p.humor >= 72 && p.clingy >= 55) best = 'sunny'; else if (p.rational >= 75 && p.empathy <= 45) best = 'cool';
        else if (p.rational >= 72) best = 'tech'; else if (p.clingy >= 78) best = 'jirai'; else if (p.empathy >= 78) best = 'bungei';
      }
      if (!best) best = ARCH_IDS[hash('arch|' + (ch && ch.id)) % ARCH_IDS.length];
    }
    return { arch: best, scores: sc };
  }
  // 互動模式（跟 rating.js 一致）：romance 要角色成年、不是親情鎖、而且關係本來就是戀愛向
  var ROM_RE = /男友|女友|男朋友|女朋友|戀人|情人|愛人|伴侶|交往|曖昧|暗戀|喜歡的人|老公|老婆|夫妻|結婚/;
  function toneOf(ch) {
    var d = (ch && ch.data) || {};
    if (d.familyLock === true) return 'kin';
    var R = root.WarmthRating, m = String(d.age == null ? '' : d.age).match(/\d{1,3}/), adult = R ? R.adult(d.age) : !!(m && Number(m[0]) >= 18);
    var want = (d.growth && d.growth.track === 'romance') || ROM_RE.test(String(d.relation || ''));
    return adult && want ? 'romance' : 'bond';
  }
  function persona(ch) {
    var d = (ch && ch.data) || {}, sp = d.speech || {};
    function arr(a, n, m) { return (Array.isArray(a) ? a : []).filter(function (x) { return typeof x === 'string' && x.trim(); }).slice(0, n).map(function (x) { return x.trim().slice(0, m); }); }
    return {
      name: String((ch && ch.name) || 'TA').slice(0, 24), avatar: (ch && ch.avatar) || '', occ: String(d.occupation || '').slice(0, 30), city: String(d.district || '').slice(0, 20),
      likes: arr(d.likes, 10, 20), dislikes: arr(d.dislikes, 8, 20), call: String(sp.callUser || '').slice(0, 12), catch: arr(sp.catchphrases, 4, 24),
      circle: (Array.isArray(d.circle) ? d.circle : []).filter(function (c) { return c && c.name; }).slice(0, 6).map(function (c) { return { name: String(c.name).slice(0, 12), role: String(c.role || '').slice(0, 12) }; }),
      bday: typeof d.birthday === 'string' ? d.birthday.slice(-5) : '', tagline: String(d.tagline || '').slice(0, 40),
      routine: d.routine && typeof d.routine === 'object' ? { wake: d.routine.wake, sleep: d.routine.sleep, work: d.routine.work, off: d.routine.off } : null,
      rel: String(d.relation || '').slice(0, 12)
    };
  }

  // ---------- 文字池（全部原創：店名、歌名、書名、人名都是虛構的） ----------
  var SUR = '陳林黃張李王吳劉蔡楊許鄭謝洪郭邱曾廖賴徐周葉蘇莊呂江何蕭羅高'.split('');
  var GIV = ['品妍', '宥廷', '語彤', '柏翰', '子晴', '承恩', '芷瑜', '冠宇', '詠晴', '家豪', '思妤', '彥廷', '宜蓁', '奕辰', '郁婷', '哲瑋', '沛珊', '昱安', '可欣', '睿恩', '佳穎', '紹謙', '以晴', '禹丞', '湘芸', '庭宇', '書瑀', '振宇', '筱涵', '凱文'];
  var NICK = {
    jirai: ['店長', '美甲師 Momo', '打工的前輩', '樓下的貓奴姐', '娃友 小梨', '修圖很強的那個', '同擔 奈奈'],
    bungei: ['二手書店老闆', '讀書會 阿蘅', '出版社 編輯', '茶行 老闆娘', '房東太太', '花店 小滿'],
    tech: ['on-call 阿凱', 'PM Vivian', '機房 老周', '開源社群 neko', '主管 Ray', '設備商 業務'],
    sunny: ['球隊 隊長', '健身房 教練', '社團 學弟', '早餐店 阿姨', '路跑團 小光', '房東 阿伯', '鄰居 弟弟'],
    cool: ['房東', '同事'],
    art: ['畫廊 窗口', '顏料行 老闆', '暗房 學長', '樂團 鼓手', '模特兒 小汐', '裱框師傅'],
    gamer: ['補師 小魚', '公會會長 夜梟', '夜貓_Rin', '外送常客店', '卡牌屋 店員', '企劃組 組長'],
    biz: ['王特助', '林律師', '陳會計師', '司機 老許', '張董 秘書', '獵頭 Erin', '高爾夫 教練', '財務長 Grace']
  };
  var FAMILY = ['媽', '爸', '姊', '哥', '弟', '妹', '阿嬤', '表姊', '堂哥'];
  // 店：名字|點了什麼|最低|最高
  var PLACES = {
    jirai: ['兔子洞甜點店|草莓千層與奶茶|220|360', '黑蕾絲喫茶|焦糖布丁聖代|240|380', '月見喫茶|白玉抹茶冰|180|290', '午夜聖代專門店|莓果聖代|260|420', '緞帶貓咖啡|貓掌拿鐵|200|320', '粉紅映像館 Café|蜜桃氣泡飲|170|260'],
    bungei: ['逗點書店咖啡|手沖與肉桂捲|190|300', '慢半拍珈琲|深焙手沖|150|220', '青田街的茶屋|東方美人一壺|260|420', '雨聲唱片行二樓|熱可可|140|200', '窗邊的座位|檸檬塔與紅茶|210|320', '舊紙堆二手書店|買了兩本舊書|180|460'],
    tech: ['位元咖啡 Bit Brew|冰美式（大）|95|150', '共同工作空間 NODE|日票與無限咖啡|250|380', '鍵帽工作室|試打了三把鍵盤、買了潤軸油|180|520', '24h 自助咖啡站|濃縮雙份|70|110', '機房旁的便利商店|能量飲與飯糰|85|140'],
    sunny: ['河堤早午餐|總匯三明治與柳橙汁|220|340', '好天氣果汁吧|芒果冰沙|110|170', '球場旁的冰店|芒果牛奶冰|120|190', '向日葵鬆餅屋|香蕉鬆餅|200|300', '海邊的塔可車|雞肉塔可兩份|180|260', '巷口豆花|花生豆花|55|90'],
    cool: ['無名咖啡|黑咖啡|100|150', '街角便利商店|咖啡與報紙|60|110', '自助洗衣店旁的咖啡機|美式|45|70'],
    art: ['顏料行二樓咖啡|拿鐵，順便補了群青|260|680', '暗房咖啡|冰滴咖啡|180|260', '石膏像喫茶|檸檬蘇打|150|230', '河岸旁的 Live house|門票含一杯飲料|450|800', '版畫工作室|體驗課材料費|380|620'],
    gamer: ['連線網咖 RESPAWN|包台三小時加泡麵|180|320', '卡牌屋「先攻」|補充包四包|240|480', '深夜拉麵「殘機」|豚骨拉麵加蛋|230|320', '街機廳 1UP|代幣一袋|100|300', '樓下便利商店|能量飲與洋芋片|90|160'],
    biz: ['大廳吧 Lobby Lounge|單一產區手沖|320|520', '站前精品咖啡|Flat white|180|260', '會員制茶室|岩茶一席|680|1400', '商務中心 22F|簡餐與會議室|420|780', '機場貴賓室旁的書報店|財經雜誌|220|340']
  };
  var MEALS = {
    common: ['排骨便當|95|140', '牛肉麵|160|240', '鍋貼與酸辣湯|110|160', '超商涼麵|65|95', '滷肉飯加滷蛋|70|110', '咖哩飯|150|220', '陽春麵加小菜|90|140', '壽司外帶盒|180|320'],
    jirai: ['草莓生乳捲當晚餐|160|240', '明太子義大利麵|260|380', '便利商店布丁兩個|70|110'], bungei: ['素食自助餐|100|150', '湯咖哩|240|330', '巷口餛飩麵|80|120'],
    tech: ['健身餐盒（雞胸）|150|210', '外送：韓式拌飯|220|310', '泡麵加蛋|40|70'], sunny: ['燒肉吃到飽|599|899', '雞排加大杯紅茶|110|150', '火鍋（跟大家分）|380|560'],
    cool: ['同一家的陽春麵|70|90', '超商飯糰|35|60'], art: ['深夜的泡麵|40|70', '越南河粉|160|220', '朋友煮的咖哩（買了酒）|200|420'],
    gamer: ['外送：炸雞桶|320|460', '外送：麻辣燙|190|280', '微波義大利麵|79|119'], biz: ['商業午餐（日料）|580|980', '飯店早餐|450|780', '客戶餐敘|1800|4200']
  };
  // 網購：品名|種類|最低|最高
  var SHOP = {
    jirai: ['蕾絲邊短襪三雙組|wear|290|420', '兔耳髮夾（黑）|acc|180|260', '草莓色眼影盤|beauty|480|720', '緞帶項圈|acc|320|520', '愛心鏈條包|bag|890|1480', '量產型格紋裙|wear|760|1180', '娃用小洋裝|toy|540|900', '粉色耳機殼|gadget|250|390'],
    bungei: ['線裝筆記本|paper|220|360', '鋼筆墨水（深海藍）|paper|350|520', '二手詩集三本|book|300|560', '錫製茶罐|home|480|760', '亞麻書衣|paper|260|420', '黑膠內袋 50 入|music|180|280'],
    tech: ['機械鍵盤軸體 90 顆|gadget|680|1200', 'USB-C 擴充埠|gadget|890|1680', '樹莓派散熱殼|gadget|320|540', '人體工學滑鼠|gadget|1500|2800', '理線魔鬼氈 20 入|home|120|190', '2TB 固態硬碟|gadget|3200|4600'],
    sunny: ['慢跑鞋|wear|2200|3600', '運動水壺 1L|home|380|620', '防曬乳兩入組|beauty|450|700', '露營折疊椅|home|690|1100', '隊服（印名字）|wear|520|780', '拍立得底片|paper|430|620'],
    cool: ['黑色素 T 三件|wear|590|890', '電池一盒|home|120|180', '替換牙刷頭|home|240|380'],
    art: ['水彩紙 300g 四開|paper|420|760', '松鼠毛水彩筆|paper|680|1300', '底片（黑白）五卷|paper|900|1400', '壓克力顏料補色組|paper|520|880', '二手畫冊|book|600|1500', '吉他弦三套|music|450|700'],
    gamer: ['機械鍵盤（青軸）|gadget|2400|3800', '手把充電座|gadget|590|890', '遊戲點數卡|game|500|1500', '電競滑鼠墊（加長）|gadget|390|690', '公仔預購尾款|toy|1800|3600', '抗藍光眼鏡|acc|690|1200'],
    biz: ['牛津襯衫（白）|wear|1800|3200', '皮革名片夾|acc|1200|2600', '降噪耳機|gadget|7800|11800', '登機箱 20 吋|bag|5200|9800', '單品咖啡豆半磅|home|520|880', '手工皮鞋保養組|home|900|1600']
  };
  var NOTES = {
    jirai: ['想要清單|□ 蕾絲襪\n□ 兔耳髮夾\n□ 草莓色眼影\n□ 新的緞帶', '今天的情緒天氣|上午陰。\n下午被店員稱讚了指甲，轉晴。\n晚上有一點點雨，但是沒關係。', '自拍角度研究|左臉十五度。\n要窗邊的光。\n絕對不要頂光。', '買了又後悔清單|第三條格紋裙。\n同款不同色的髮夾。\n（但是都很可愛所以原諒自己）', '夢|夢到一間全是娃娃的房間。\n每一隻都在看我。\n醒來有點想找人說話。', '回訊息守則|不要秒回。\n……做不到。'],
    bungei: ['想寫的開頭|「那年夏天結束得很安靜，像有人把收音機慢慢轉小聲。」', '書店待買|□ 那本缺了書衣的詩集\n□ 茶的隨筆\n□ 舊版的地圖集', '散步路線|從巷口的榕樹出發。\n右轉會經過一間永遠在放老歌的理髮店。\n河堤的長椅，第三張沒有鳥屎。', '關於雨|雨聲大的時候，字會寫得比較慢。\n這樣也好。', '讀書會筆記|這個月的主題：離開的人。\n輪到我帶，要準備三個問題。', '茶|東方美人，第二泡最好。\n水不要全滾。'],
    tech: ['TODO|□ 修 CI\n□ 備份 NAS\n□ 更新路由器韌體\n□ 回 code review', '指令備忘|rsync -avh --progress\n別再忘記加結尾斜線。', '想做的 side project|把家裡的電表接上儀表板。\n自動整理相簿的小工具。\n（先把上一個做完）', '鍵盤軸體比較|線性：安靜，打久不累。\n段落：打字有回饋，但同事會看我。\n結論：家裡段落、公司線性。', '事故檢討|根因：設定檔少一個逗號。\n改善：加檢查。不要再手動改正式環境。', '咖啡因紀錄|今天第三杯。\n該停了。'],
    sunny: ['週末計畫|□ 早上河堤跑五公里\n□ 中午跟大家吃燒肉\n□ 下午打球\n□ 晚上早點睡（盡量）', '想吃清單|芒果冰、鹽酥雞、那間排很久的拉麵、媽媽的滷肉。', '生日禮物點子|隊長：新的護腕。\n學弟：他一直說想要的水壺。\n阿姨：按摩券。', '跑步紀錄|這週三次。\n配速有進步一點點。\n膝蓋沒事。', '要約的人|好久沒見的高中同學。\n上次說要一起去海邊的那群。', '今天的好事|早餐店阿姨多給一顆蛋。'],
    cool: ['買|牛奶。\n電池。', '待辦|繳費。\n洗衣。', '週四|下雨。沒出門。'],
    art: ['色票筆記|傍晚的牆：赭石加一點點群青。\n陰影不要用黑，用紫。', '構圖想法|把人放在畫面最邊邊。\n留一大片空的給天。', '展覽|這個月要去看的三個展。\n最後一個只到週日。', '接案報價|封面：依尺寸報。\n修改兩次內不加價。\n急件加三成。', '夢到的畫面|一條全是門的走廊。\n每一扇顏色都差一點點。', '顏料補貨|□ 群青\n□ 鈦白（大管）\n□ 遮蓋液'],
    gamer: ['每日任務|□ 簽到\n□ 清體力\n□ 公會捐獻\n□ 喝水（真的）', '配裝筆記|暴擊堆到七成就好。\n剩下的給攻速。\n不要再貪。', '想買的遊戲|等特價的三款。\n已經在願望清單躺半年。', '隊友名單|補師小魚：穩。\n夜梟：指揮清楚。\n路人那位：不要再排到。', '外送口袋名單|炸雞、麻辣燙、深夜還開的那間拉麵。', '睡眠|今天要在兩點前睡。\n（昨天也是這樣寫的）'],
    biz: ['週會重點|一、季度數字比預期好。\n二、新市場的進度要追。\n三、人力缺口兩位。', '本季目標|把交期縮短一週。\n回客率再往上。\n自己每週運動三次。', '出差清單|□ 護照\n□ 轉接頭\n□ 備用襯衫\n□ 名片', '待回覆|合約修訂版。\n董事會的資料。\n家裡的訊息。', '送禮名單|合作窗口：茶。\n老師：酒。\n家人：他們要的其實是時間。', '健身菜單|深蹲、硬舉、划船。\n每組八下，三組。']
  };
  var SEARCH = {
    jirai: ['草莓色眼影 怎麼畫', '兔耳髮夾 搭配', '格紋裙 冬天怎麼穿', '甜點店 一個人 會不會很怪', '指甲 貼鑽 可以撐多久', '怎樣讓自拍的光好看'],
    bungei: ['東方美人茶 泡法', '二手書 去霉味', '鋼筆 漏墨 怎麼辦', '附近 獨立書店', '散文 投稿 字數', '壓花 保存'],
    tech: ['rsync 結尾斜線 差別', 'NAS 備份 3-2-1', '機械鍵盤 潤軸 教學', '家用伺服器 耗電', '站立辦公桌 推薦高度', '咖啡因 半衰期'],
    sunny: ['五公里 配速 新手', '河堤 夜跑 路線', '露營 新手 清單', '燒肉 吃到飽 訂位', '芒果冰 排行', '護膝 怎麼選'],
    cool: ['明天 天氣', '垃圾車 時間'],
    art: ['水彩 留白 技巧', '群青 耐光性', '底片 過期 還能拍嗎', '畫框 無酸卡紙', '接案 合約 範本', '美術館 夜間開放'],
    gamer: ['新版本 更新內容', '暴擊 攻速 配比', '機械鍵盤 青軸 會很吵嗎', '外送 深夜 還有開', '手把 飄移 怎麼修', '公仔 預購 到貨時間'],
    biz: ['匯率 今天', '商務艙 行李限重', '簡報 開場 技巧', '附近 會議室 出租', '高鐵 時刻', '襯衫 領口 發黃']
  };
  // 歌：歌名（全部虛構）
  var SONGS = {
    jirai: ['草莓色的謊', '午夜兔子', '糖衣', '不要已讀我', '粉紅噪音', '緞帶打結了', '月亮今天不營業', '玻璃糖', '床邊的娃娃都知道', '半熟蛋'],
    bungei: ['雨停之前', '舊書頁', '慢車', '窗邊', '給遠方的明信片', '茶涼了', '長椅', '十一月的信', '巷口的榕樹', '很輕的下午'],
    tech: ['0x1F', 'Latency', '夜間編譯', '白噪音 #7', 'Uptime', '指令列的月光', 'Packet Loss', '無塵室', '第二個螢幕', 'Deploy on Friday'],
    sunny: ['出發吧夏天', '向陽', '汽水泡泡', '跑過河堤', '今天也超棒', '腳踏車後座', '晒過的棉被', '一起喊三二一', '芒果色黃昏', '不下雨的星期天'],
    cool: ['無題 3', '靜', '灰', '零下', '遠', '不說'],
    art: ['群青', '鬆節油', '未完成', '底片顆粒', '第三層顏料', '空的畫框', '赭石', '曝光過度', '調色盤上的雨', '速寫本'],
    gamer: ['Boss Rush', '存檔點', '8bit 夜行', '再一場就睡', '掉寶率', '重生點', '連線中斷', '最後一條命', '像素月亮', '通關名單'],
    biz: ['Blue Hour', 'Boardroom Jazz', '晨間簡報', '轉機', '二十二樓', 'After Hours', '紅眼航班', '第三季', '靜音模式', 'Signature']
  };
  var ARTISTS = {
    jirai: ['月見リリ', '兔子洞樂隊', '糖衣症候群', 'MIMI*'], bungei: ['慢半拍', '逗點三重奏', '榕樹下', '雨聲電台'], tech: ['NODE-7', 'SINE WAVE', '夜班工程師', 'null pointer'],
    sunny: ['晴空汽水', '河堤少年', '芒果樂團', 'HIGH FIVE'], cool: ['無名', '灰階'], art: ['群青社', '暗房', '未完成樂團', 'Ochre'],
    gamer: ['1UP Crew', '像素月亮', 'RESPAWN', '存檔點樂團'], biz: ['Lobby Trio', 'Blue Hour Quartet', '二十二樓', 'After Hours']
  };
  var LISTS = {
    jirai: ['睡不著的時候|半夜兩點專用', '出門前|化妝的四十分鐘', '可愛就是正義|心情很好'], bungei: ['下雨天|適合寫字', '散步|河堤到巷口', '茶與舊書|很慢的下午'],
    tech: ['專注|寫程式用，無人聲', '通勤|降噪打開', '週五部署|祈禱用'], sunny: ['跑步|配速剛好', '出遊|車上大家一起唱', '早晨|起床就開'],
    cool: ['一個清單|'], art: ['畫圖時|不要有歌詞', '暗房|只有紅燈', '靈感枯竭|救急'],
    gamer: ['開黑|打排位用', '掛機|背景音', '凌晨三點|再一場就睡'], biz: ['晨間|車上', '長途航班|降噪', '深夜的辦公室|只剩一盞燈']
  };
  // 書：書名|作者|頁數|三句摘句（都是原創）
  var BOOKS = {
    jirai: ['娃娃屋裡的房客|綾瀨 繭|212|她把所有的喜歡都縫進裙襬，走路時會沙沙作響。;可愛是一種很花力氣的事。;鏡子裡的人今天比較願意看我。'],
    bungei: ['很慢的郵差|沈 默之|286|信到的時候，寫信的人已經不那麼想了。;他把每一條巷子都記成一句話。;雨讓整座城變得比較誠實。', '茶涼之前|顧 雲平|198|等一壺水滾的時間，剛好夠把一件事想清楚。;有些客人來，只是為了坐一坐。;第二泡的味道，比第一泡更像本人。', '榕樹下的借書證|柯 以南|244|借出去的書，回來時都多了一點別人的夏天。;書頁之間夾著一張不屬於我的車票。;安靜不是沒有聲音，是聲音都放得很輕。'],
    tech: ['凌晨的機房|R. Kato|320|系統不會說謊，它只是不解釋。;最貴的錯，通常只有一個字元。;備份的意義，在於你希望永遠用不到它。', '延遲與等待|譚 知行|268|我們把等待切成很小的片段，然後假裝它不存在。;快，從來不是唯一的答案。;所有的即時，都是有人替你等過了。'],
    sunny: ['跑過夏天的人|郝 晴|176|先出門，其他的路上再說。;流過汗的日子比較好睡。;輸掉的那場，隔天大家還是一起吃了冰。'],
    cool: ['空房間|無 名氏|140|窗外一直有車經過。;他沒有回頭。;冬天比較好，話可以少一點。'],
    art: ['顏料的脾氣|白 澤青|232|藍色不肯聽話的那天，我讓它去了它想去的地方。;畫不出來的時候，先洗筆。;留白不是空，是讓別人有地方站。', '暗房筆記|許 微光|188|影像浮上來的那幾秒，沒有人敢呼吸。;過曝的那張，反而最像那個下午。;紅燈底下，每個人看起來都比較溫柔。'],
    gamer: ['轉生成為村莊 NPC 的我只想準時下班|夜野 一|302|勇者又來問路了，這是今天第四十次。;我的台詞只有三句，但我把每一句都練得很好。;存檔點旁邊的攤子，生意總是特別好。', '速通的藝術|Mako|210|每一個省下的影格，都是有人失敗一千次換來的。;紀錄被打破的那天，他是第一個鼓掌的人。;再一場，是世界上最長的三個字。'],
    biz: ['把會開短|嚴 以律|224|會議的長度，和它的重要性通常成反比。;決定之前先問：不做會怎樣。;把話說清楚，是一種對別人時間的尊重。', '二十二樓的窗|程 遠|276|看得遠的地方，風也比較大。;他習慣在電梯裡把表情調回去。;最難談的那一桌，後來變成最久的朋友。']
  };
  var MARKS = {
    jirai: ['甜點地圖|sweetsmap|城裡每一間有聖代的店', '緞帶研究所|ribbonlab|穿搭投稿與教學', '娃娃交換板|dollboard|二手娃衣'], bungei: ['慢讀週報|slowread|每週一封的讀書信', '舊書地圖|oldbooks|獨立書店與二手書店', '茶事記|chaji|茶的產季與泡法'],
    tech: ['鍵帽論壇|keycapforum|軸體測評與團購', '自架筆記|selfhost|家用伺服器心得', '事故檔案館|postmortems|別人踩過的坑', '終端機配色|termcolors|主題收藏'], sunny: ['路跑行事曆|runcal|報名與配速表', '球場預約|courtbook|河堤球場時段', '露營點地圖|campmap|親子與新手友善'],
    cool: ['天氣|weather|明日降雨機率'], art: ['色票資料庫|swatches|顏料耐光與混色', '展覽行事曆|exhibits|本月開幕', '底片沖掃紀錄|filmlog|不同藥水的結果', '委託看板|commissions|報價與排程'],
    gamer: ['版本更新日誌|patchnotes|這一版改了什麼', '配裝模擬器|buildsim|算傷害用', '速通排行榜|speedrun|各分類紀錄', '特價追蹤|salewatch|願望清單降價通知'], biz: ['晨間摘要|morningbrief|每天七點的十條', '匯率看板|fxboard|主要貨幣', '航班動態|flightstat|登機門與延誤', '產業週報|sectorweekly|訂閱中']
  };
  var WORK = {
    jirai: ['打工 17:00–22:00', '美甲預約', '排班確認', '去拿預購的東西'], bungei: ['讀書會', '交稿', '校對二校', '去郵局寄書', '家教'], tech: ['每日站會', '版本上線', 'code review', '值班交接', '架構討論'],
    sunny: ['球隊練習', '社團聚會', '打工：早班', '路跑團集合', '幫朋友搬家'], cool: ['上班', '繳費'], art: ['交稿：封面', '畫室', '看展', '樂團練團', '跟窗口開會'],
    gamer: ['公會戰 21:00', '版本更新維護', '上班（企劃會議）', '直播', '卡牌屋週賽'], biz: ['董事會議', '季度檢討', '客戶提案', '一對一面談', '法務對約', '出差：早班高鐵']
  };
  var CAPTION = {
    cafe: { jirai: ['今天的糖分', '可愛到捨不得吃（還是吃了）', '店裡的燈好適合拍照'], bungei: ['靠窗，有光', '這杯很安靜', '翻了四十頁'], tech: ['續命', '今天的第二杯', '這裡插座夠多'], sunny: ['好吃到想跳起來', '大家都到了', '陽光超好'], cool: ['咖啡。', '。'], art: ['杯子的影子很好看', '光是斜的', '這個褐色想記下來'], gamer: ['補血', '回城補給', '打完這場再吃'], biz: ['會前十五分鐘', '難得的空檔', '談完了'] },
    walk: { jirai: ['回家路上的月亮', '今天的天空是草莓牛奶色'], bungei: ['河堤的風', '路過一棵開花的樹', '雲走得很慢'], tech: ['出來讓眼睛休息', '日落，解析度很高'], sunny: ['跑完了！', '今天的天空滿分', '風超舒服'], cool: ['路。', '天。'], art: ['這個藍調不出來', '雲的邊緣是橘的', '電線切過天空的樣子'], gamer: ['難得出門', '外面的光好刺眼'], biz: ['會議之間走一段', '清晨的跑道'] },
    art: { jirai: ['今天的指甲', '新的髮夾到了', '桌上亂亂的但可愛'], bungei: ['今天寫的一頁', '壓好的花', '書桌一角'], tech: ['新的桌面配置', '線終於理好了'], sunny: ['隊服到了', '今天的戰利品'], cool: ['桌。'], art: ['還沒畫完', '第三層顏料還沒乾', '今天的調色盤', '草稿'], gamer: ['新鍵盤的光', '這個畫面截下來了'], biz: ['新的鋼筆', '桌面'] },
    food: ['今天吃這個', '晚餐', '份量比想像的大', '這家還可以']
  };
  var CHAT = {   // [對方, TA 回]
    family: [['有沒有吃飯', '有，吃過了'], ['週末回不回來', '看狀況，再跟你說'], ['天氣變冷了多穿一點', '好'], ['寄了一箱水果給你', '收到會跟你說，謝謝'], ['你阿嬤問你什麼時候回來', '下個月找一天']],
    friend: [['欸這週有空嗎', '週六下午可以'], ['上次那間店叫什麼', '我找一下傳給你'], ['到了跟我說', '快了，再五分鐘'], ['你看這個笑死', '哈哈哈哈'], ['生日想要什麼', '不用啦，吃飯就好'], ['改天一起去', '好啊，你約']],
    work: [['明天的會改到三點', '收到'], ['資料我放在共用資料夾了', '好，我晚點看'], ['這個能今天給我嗎', '下班前給你'], ['辛苦了', '彼此彼此'], ['下週排班出來了', '看到了，謝謝']],
    jirai: [['妳今天的妝好好看', '真的嗎真的嗎'], ['新的娃衣到了要不要看', '要！！！']], gamer: [['上線', '等我五分鐘'], ['剛那場太扯了', '我的問題，再一場'], ['今晚公會戰別忘了', '鬧鐘設了']],
    sunny: [['明天球場六點', '我帶水！'], ['你到底幾點起床', '五點半啊哈哈']], art: [['稿子進度如何', '草稿好了，明天傳你'], ['練團改週四', 'OK']], biz: [['合約修訂版已寄出', '收到，今晚看完回覆'], ['司機已在樓下', '兩分鐘']],
    tech: [['正式環境有警報', '看到了，在查'], ['PR 幫我看一下', '晚點，先吃飯']], bungei: [['你上次借我的書看完了', '喜歡嗎'], ['讀書會這次輪你帶', '好，我來準備']], cool: [['在嗎', '在'], ['週五聚餐來嗎', '不了']]
  };
  var MAIL = {
    common: ['會員電子報|本月精選與會員日提醒|這個月的會員日在月底，點數會在當天加倍。這封信不需要回覆。', '電子發票通知|上個月的發票已匯入載具|共 {n} 張，沒有中獎。明細可以在載具裡查看。', '帳單|本期電信帳單已出帳|本期金額 NT$ {amt}，會在繳費日自動扣款。'],
    bungei: ['出版社 編輯部|關於您的投稿|謝謝您的來稿。二校稿已經附上，有三處想跟您確認用字，不急，下週前回覆即可。', '讀書會|下次聚會的書單|這次的主題是「離開的人」。請大家先讀前三章，帶一句最想聊的話來。'],
    tech: ['CI 通知|建置失敗：main #{n}|測試階段有 2 項失敗，其餘通過。最後一次變更：調整設定檔。', '監控系統|磁碟使用率超過 85%|主機 node-03 的資料碟使用率偏高，建議清理舊的備份。', '開源專案|你的 PR 被合併了|感謝貢獻。這個修正會包含在下一個版本。'],
    biz: ['董事會秘書處|下週議程與附件|議程共五項，附件請於會前閱畢。若需調整時間請於週三前告知。', '法務|合約修訂版 v3|已依上次會議結論修改第七條與附件二，煩請確認。', '差旅中心|行程確認：高鐵早班|車次與座位已訂妥，電子票證在附件。回程保留彈性。', '獵頭 Erin|有個機會想跟您聊聊|不急，方便的時候回我一個時間就好。'],
    art: ['畫廊 窗口|聯展的作品尺寸|請在月底前提供三件作品的尺寸與裝裱方式，我們好安排牆面。', '委託詢問|想請您畫一張封面|看了您的作品集很喜歡，想了解檔期與報價方式。'],
    gamer: ['遊戲營運團隊|版本更新公告|本次更新調整了部分角色數值，並修正連線問題。維護時間為週四凌晨。', '特價追蹤|願望清單有 1 款降價|你關注的遊戲正在特價，期限到週日。'],
    sunny: ['路跑主辦單位|報名成功|你的組別是 10 公里，號碼布會在賽前一週寄出。', '球場預約系統|預約確認|河堤球場，週六上午，兩小時。'],
    jirai: ['預購通知|你預購的商品到貨了|請在七天內完成取貨，逾期會退回。', '美甲工作室|預約提醒|提醒你這週的預約時間，改期請提前一天告知。'],
    cool: []
  };
  var GAMES = ['星塵遠征', '像素地城 II', '節奏列車', '機甲競技場', '農場與龍'];
  var ACH = ['首殺|第一次打倒區域頭目', '不死之身|一場都沒倒地通關', '收藏家|圖鑑完成度達到七成', '連勝|排位五連勝', '全連|困難曲目沒有失誤', '熬夜冠軍|凌晨三點還在線上', '富可敵國|持有金幣突破一百萬', '手速|每分鐘操作數破紀錄', '團隊核心|單場助攻最多', '探險家|解鎖全部地圖'];
  var CITY_DEF = { jirai: '新宿町', bungei: '青田里', tech: '南港園區', sunny: '河堤新城', cool: '北區', art: '舊城區', gamer: '西門街區', biz: '信義特區' };

  // ---------- 純函式：天氣、每天的事件、使用時間、步數 ----------
  var WX = [['sun', '晴'], ['cloud', '多雲'], ['over', '陰'], ['rain', '雨'], ['shower', '短暫陣雨'], ['wind', '風大']];
  function weather(seed, key) {
    var r = RNG(seed + '|wx|' + key), a = key.split('-'), mo = +a[1], base = [17, 18, 20, 24, 27, 30, 32, 32, 30, 26, 23, 19][mo - 1];
    var prev = RNG(seed + '|wxp|' + key.slice(0, 7))() * 0.5;   // 這個月偏不偏雨
    var kind = r.weighted([[0, 3], [1, 3], [2, 1.6], [3, 1.2 + prev * 3], [4, 1.4], [5, 0.6]]);
    var hi = base + r.int(-3, 3) - (kind >= 3 && kind <= 4 ? 2 : 0), lo = hi - r.int(4, 8);
    return { k: WX[kind][0], t: WX[kind][1], hi: hi, lo: lo, hum: r.int(52, 92), pop: kind === 3 ? r.int(70, 95) : kind === 4 ? r.int(40, 70) : r.int(0, 25), wind: r.int(1, kind === 5 ? 7 : 4), uv: kind === 0 ? r.int(6, 10) : r.int(1, 5) };
  }
  var HOURS = { cafe: [10.5, 17.5], meal: [11.5, 20.5], music: [8, 24.5], read: [20, 24.4], shop: [19.5, 24.8], walk: [16.5, 21], call: [10.5, 22], chat: [9, 23.8], work: [9, 18], game: [20, 26], create: [13.5, 23.5], search: [9, 25], transit: [7.6, 19.5] };
  function dayEvents(seed, arch, key) {
    var A = ARCH[arch], r = RNG(seed + '|day|' + key), t0 = keyStart(key), dow = new Date(t0).getDay(), we = dow === 0 || dow === 6, wx = weather(seed, key), rainy = wx.k === 'rain' || wx.k === 'shower';
    var n = r.int(A.epd[0], A.epd[1]) + (we && arch !== 'cool' ? 1 : 0), pairs = [], out = [], k;
    for (k in A.w) { var w = A.w[k]; if (k === 'work' && we) w *= arch === 'biz' ? 0.5 : 0.25; if (k === 'walk' && rainy) w *= 0.3; if (k === 'cafe' && rainy) w *= 1.4; if ((k === 'cafe' || k === 'walk' || k === 'create') && we) w *= 1.3; if (w > 0) pairs.push([k, w]); }
    var used = {};
    for (var i = 0; i < n; i++) {
      var type = r.weighted(pairs); used[type] = (used[type] || 0) + 1;
      if (used[type] > (type === 'music' || type === 'chat' || type === 'search' || type === 'game' ? 2 : 1)) { type = r.weighted(pairs); used[type] = (used[type] || 0) + 1; }
      var h = HOURS[type], hr = h[0] + r() * (h[1] - h[0]) + (type === 'work' || type === 'transit' ? 0 : A.late * 0.5);
      out.push({ type: type, t: t0 + Math.round(Math.min(hr, 26.5) * HOUR / MIN) * MIN, plan: (type === 'work' || type === 'cafe' || type === 'walk' || type === 'create') && r.chance(type === 'work' ? 0.85 : 0.45) });
    }
    out.sort(function (a, b) { return a.t - b.t; });
    for (i = 0; i < out.length; i++) out[i].id = key + '.' + i;
    return out;
  }
  var USE_W = {   // 每天各 App 大概用幾分鐘（平日）
    jirai: { msg: 96, photos: 62, shop: 48, music: 55, web: 40, angel: 70, notes: 10 }, bungei: { read: 82, notes: 32, music: 44, msg: 24, web: 22, angel: 14, photos: 10 },
    tech: { web: 74, msg: 38, mail: 30, music: 60, read: 20, notes: 18, usage: 3, shop: 10 }, sunny: { msg: 88, photos: 40, angel: 52, music: 46, health: 14, web: 18, cal: 6 },
    cool: { music: 30, msg: 8, weather: 2, clock: 2 }, art: { photos: 58, music: 84, notes: 26, web: 30, msg: 28, angel: 24, read: 16 },
    gamer: { ach: 190, msg: 64, web: 58, music: 34, shop: 14, angel: 30, read: 18 }, biz: { mail: 88, cal: 26, msg: 44, call: 52, web: 30, wallet: 8, read: 14 }
  };
  function usage(seed, arch, key, now) {
    var r = RNG(seed + '|use|' + key), base = USE_W[arch], t0 = keyStart(key), frac = now >= t0 + DAY ? 1 : now <= t0 ? 0 : Math.pow((now - t0) / DAY, 1.6), out = {}, k;
    var we = [0, 6].indexOf(new Date(t0).getDay()) >= 0 ? 1.25 : 1;
    for (k in base) { var v = Math.round(base[k] * (0.55 + r() * 0.9) * we * frac); if (v > 0) out[k] = v; }
    return out;
  }
  function steps(seed, arch, key, now) {
    var r = RNG(seed + '|steps|' + key), t0 = keyStart(key), frac = now >= t0 + DAY ? 1 : now <= t0 ? 0 : Math.min(1, Math.max(0, ((now - t0) / HOUR - 7) / 15));
    var base = { jirai: 3200, bungei: 6200, tech: 3800, sunny: 9800, cool: 5200, art: 4600, gamer: 1500, biz: 7200 }[arch], n = base * (0.6 + r() * 0.8);
    dayEvents(seed, arch, key).forEach(function (e) { if (e.type === 'walk' && e.t <= now) n += arch === 'sunny' ? 5200 : 2600; });
    return Math.round(n * frac);
  }

  // ---------- 建立一部新手機 ----------
  function uid(st, p) { st.n = (st.n || 0) + 1; return p + st.n.toString(36); }
  function build(acct, ch, now, forced) {
    var seed = 'cp1|' + acct + '|' + ch.id, r = RNG(seed), cl = classify(ch), arch = forced && ARCH[forced] ? forced : cl.arch, A = ARCH[arch], P = persona(ch), tone = toneOf(ch);
    var st = { v: VER, acct: acct, cid: String(ch.id), seed: seed, arch: arch, tone: tone, p: P, born: now, last: 0, n: 0,
      set: { wall: 0, dark: null, font: 'theme', fz: 1, ring: 0, vol: 0.6, bri: 1, wifi: true, bt: arch === 'tech' || arch === 'biz' || arch === 'gamer', dnd: arch === 'cool', silent: arch === 'cool' || arch === 'biz', style: '' },
      batt: { p: r.int(38, 96), chg: false, t: now },
      contacts: [], threads: [], calls: [], photos: [], notes: [], cal: [], web: { marks: [], hist: [], priv: r.int(3, 24) },
      music: { lists: [], tracks: {}, recent: [], liked: [] }, wallet: { bal: r.int(A.money[0], A.money[1]), tx: [] }, shop: { favs: [], orders: [] },
      alarms: [], books: [], mail: [], ach: [], notifs: [], ev: {}, hid: r.int(arch === 'cool' ? 0 : 2, arch === 'jirai' ? 31 : 14), fresh: null, lv: 1 };
    // 聯絡人：人設裡的社交圈優先，其次家人、這種人會有的稱呼、一般朋友
    var me = { id: 'you', name: P.call || '你', rel: tone === 'kin' ? '家人' : '餘溫', grp: 'pin', hue: 220, you: true };
    st.contacts.push(me);
    P.circle.forEach(function (c) { st.contacts.push({ id: uid(st, 'c'), name: c.name, rel: c.role || '認識的人', grp: /媽|爸|姊|哥|弟|妹|家人|父|母/.test(c.role) ? 'family' : /同事|主管|上司|老闆|客戶|助理/.test(c.role) ? 'work' : 'friend', hue: r.int(0, 359), src: 'persona' }); });
    r.some(FAMILY, arch === 'cool' ? 1 : r.int(2, 4)).forEach(function (f) { st.contacts.push({ id: uid(st, 'c'), name: f, rel: '家人', grp: 'family', hue: r.int(0, 359) }); });
    r.some(NICK[arch], Math.min(NICK[arch].length, Math.max(1, Math.round(A.contacts * 0.35)))).forEach(function (nk) { st.contacts.push({ id: uid(st, 'c'), name: nk, rel: /店|老闆|師|教練|房東|業務|司機|窗口/.test(nk) ? '常聯絡' : '朋友', grp: /PM|主管|特助|律師|會計|秘書|財務|組長|編輯|on-call|機房/.test(nk) ? 'work' : 'friend', hue: r.int(0, 359) }); });
    var names = {}; while (st.contacts.length < A.contacts + 1) { var nm = r.pick(SUR) + r.pick(GIV); if (names[nm]) continue; names[nm] = 1; var g = r.weighted([['friend', 3], ['work', arch === 'biz' || arch === 'tech' ? 4 : 1.5]]); st.contacts.push({ id: uid(st, 'c'), name: nm, rel: g === 'work' ? r.pick(['同事', '客戶', '合作窗口', '前同事']) : r.pick(['朋友', '高中同學', '大學同學', '室友', '鄰居']), grp: g, hue: r.int(0, 359) }); }
    st.contacts.push({ id: 'sys', name: '包裹通知', rel: '系統簡訊', grp: 'sys', hue: 200 }, { id: 'bank', name: '銀行通知', rel: '系統簡訊', grp: 'sys', hue: 150 });
    // 哪些對話 TA 沒有分享
    var people = st.contacts.filter(function (c) { return !c.you && c.grp !== 'sys'; });
    r.some(people, Math.max(1, Math.round(people.length * (arch === 'cool' ? 0.5 : 0.18)))).forEach(function (c) { c.priv = true; });
    // 音樂庫
    var titles = r.shuffle(SONGS[arch]), ars = ARTISTS[arch];
    titles.forEach(function (tt, i) { var id = 't' + i; st.music.tracks[id] = { id: id, title: tt, artist: ars[i % ars.length], dur: r.int(148, 262), hue: r.int(0, 359) }; });
    var ids = Object.keys(st.music.tracks);
    LISTS[arch].forEach(function (L, i) { var a = L.split('|'); st.music.lists.push({ id: 'l' + i, name: a[0], desc: a[1] || '', tracks: r.some(ids, Math.min(ids.length, r.int(4, 7))) }); });
    st.music.liked = r.some(ids, Math.max(2, Math.round(ids.length * 0.4)));
    // 書
    BOOKS[arch].forEach(function (b, i) { var a = b.split('|'); st.books.push({ id: 'b' + i, title: a[0], author: a[1], pages: +a[2], p: i === 0 ? r.int(20, Math.round(+a[2] * 0.5)) : 0, pool: a[3].split(';'), quotes: [], log: [], hue: r.int(0, 359), done: false }); });
    // 書籤、收藏的商品、鬧鐘
    MARKS[arch].forEach(function (m, i) { var a = m.split('|'); st.web.marks.push({ id: 'm' + i, title: a[0], site: a[1] + '.example', desc: a[2], hue: r.int(0, 359) }); });
    r.some(SHOP[arch], Math.min(SHOP[arch].length, arch === 'cool' ? 1 : r.int(3, 5))).forEach(function (s, i) { var a = s.split('|'); st.shop.favs.push({ id: 'f' + i, name: a[0], kind: a[1], price: Math.round(r.int(+a[2], +a[3]) / 10) * 10, hue: r.int(0, 359) }); });
    var wake = P.routine && /^\d\d:\d\d$/.test(P.routine.wake || '') ? P.routine.wake.split(':').map(Number) : [Math.max(5, Math.min(11, 7 + A.late)), r.pick([0, 10, 30, 40])];
    st.alarms.push({ id: 'a0', h: wake[0], m: wake[1], label: '起床', days: [1, 2, 3, 4, 5], on: true });
    if (arch !== 'cool') st.alarms.push({ id: 'a1', h: wake[0], m: (wake[1] + 10) % 60, label: '真的要起來了', days: [1, 2, 3, 4, 5], on: arch !== 'biz' });
    if (arch === 'gamer') st.alarms.push({ id: 'a2', h: 20, m: 50, label: '公會戰', days: [3, 6], on: true });
    if (arch === 'biz') st.alarms.push({ id: 'a2', h: 5, m: 40, label: '晨跑', days: [2, 4, 6], on: true });
    if (arch === 'sunny') st.alarms.push({ id: 'a2', h: 5, m: 30, label: '河堤集合', days: [6], on: true });
    if (arch === 'jirai' || arch === 'art') st.alarms.push({ id: 'a2', h: 23, m: 30, label: '該睡了（不聽）', days: [0, 1, 2, 3, 4, 5, 6], on: false });
    st.alarms.push({ id: 'a9', h: 9 + A.late, m: 30, label: '補眠', days: [0, 6], on: arch === 'bungei' || arch === 'biz' });
    // 備忘錄：這種人會寫的＋從人設長出來的
    var pool = r.shuffle(NOTES[arch]), nn = arch === 'cool' ? 2 : Math.min(pool.length, r.int(4, 6));
    for (var i = 0; i < nn; i++) { var a = pool[i].split('|'); st.notes.push(mkNote(st, now - r.int(2, 40) * DAY - r.int(0, 20) * HOUR, a[0], a[1], r)); }
    if (P.likes.length) st.notes.push(mkNote(st, now - r.int(20, 60) * DAY, '喜歡的東西', P.likes.join('、') + '。', r, true));
    if (P.dislikes.length && arch !== 'cool') st.notes.push(mkNote(st, now - r.int(20, 60) * DAY, '盡量避開', P.dislikes.join('、') + '。', r));
    var who = P.call || '你';
    if (tone === 'kin') st.notes.push(mkNote(st, now - r.int(3, 20) * DAY, '要提醒' + who + '的事', '□ 天冷多穿一件\n□ 早餐要吃\n□ 不要太晚睡\n□ 有事就說，不用自己扛', r));
    else if (tone === 'romance') st.notes.push(mkNote(st, now - r.int(3, 20) * DAY, '想跟' + who + '去的地方', r.some(PLACES[arch], Math.min(3, PLACES[arch].length)).map(function (x) { return '□ ' + x.split('|')[0]; }).join('\n'), r));
    else st.notes.push(mkNote(st, now - r.int(3, 20) * DAY, '下次跟' + who + '聊', r.some(SONGS[arch], 2).map(function (x) { return '□ 推薦《' + x + '》'; }).join('\n') + '\n□ 問上次說的那件事後來怎樣', r));
    st.notes.push({ id: uid(st, 'n'), t: now - r.int(30, 90) * DAY, title: '（已上鎖）', lock: true, color: 0, rot: 0 });
    // 過去三週的生活
    st._nmin = now - 30 * HOUR;   // 剛生成的手機：只留最近一天多的通知
    for (var d = HIST; d >= 0; d--) applyDay(st, dayKey(addDays(now, -d)), 0, now, true);
    delete st._nmin;
    if (st.notifs.length < 3) {   // 最近一天剛好沒事：把各 App 最後一筆還沒看的東西放上鎖定畫面
      var have = {}, byC = {}; st.notifs.forEach(function (n) { have[n.app] = 1; }); st.contacts.forEach(function (c) { byC[c.id] = c; });
      var lm = null, lc = null; st.threads.forEach(function (th) { var c = byC[th.c]; if (!c || c.priv || c.grp === 'sys') return; for (var k = th.msgs.length - 1; k >= 0; k--) if (!th.msgs[k].me) { if (!lm || th.msgs[k].t > lm.t) { lm = th.msgs[k]; lc = c; } break; } });
      if (lm && !have.msg && now - lm.t < 4 * DAY) notify(st, lm.t, 'msg', lc.name, lm.x, { app: 'msg' });
      var lo = st.shop.orders[st.shop.orders.length - 1]; if (lo && !have.shop && now - (lo.arrived ? lo.eta : lo.t) < 4 * DAY) notify(st, lo.arrived ? lo.eta : lo.t, 'shop', lo.arrived ? '包裹已送達' : '訂單成立', lo.name, { app: 'shop', view: 'order', id: lo.id });
      var mc = st.calls.filter(function (c) { return c.dir === 'miss'; }).pop(); if (mc && !have.call && byC[mc.c] && now - mc.t < 4 * DAY) notify(st, mc.t, 'call', '未接來電', byC[mc.c].name, { app: 'call' });
      var um = st.mail[st.mail.length - 1]; if (um && !have.mail && um.cat === 'work' && now - um.t < 4 * DAY) notify(st, um.t, 'mail', um.from, um.subj, { app: 'mail' });
    }
    st.notifs.sort(function (a, b) { return a.t - b.t; }); st.notifs = st.notifs.slice(-5);
    st.wallet.bal = Math.max(st.wallet.bal, r.int(A.money[0], A.money[1]));
    st.last = now;
    simBattery(st, now - 5 * HOUR, now);
    return st;
  }
  function mkNote(st, t, title, body, r, pin) { return { id: uid(st, 'n'), t: t, title: title, body: body, color: r.int(0, 4), rot: r.int(-3, 3), pin: !!pin }; }

  // ---------- 把某一天的事件寫進各 App ----------
  function notify(st, t, app, title, body, link) { if (st._nmin && t < st._nmin) return; if (app !== 'settings' && ARCH[st.arch].apps.indexOf(app) < 0) return; st.notifs.push({ id: uid(st, 'q'), t: t, app: app, title: title, body: body, link: link || null }); if (st.notifs.length > 40) st.notifs.splice(0, st.notifs.length - 40); }
  function applyDay(st, key, from, to, init) {
    var evs = dayEvents(st.seed, st.arch, key), count = 0;
    // 發薪／進帳：每月固定一天
    var payday = 1 + hash(st.seed + '|pay') % 10, t0 = keyStart(key), tp = t0 + 9 * HOUR + 12 * MIN;
    if (new Date(t0).getDate() === payday && tp > from && tp <= to && !st.ev[key + '.pay']) {
      var rp = RNG(st.seed + '|pay|' + key), A = ARCH[st.arch], amt = Math.round(rp.int(A.pay[0], A.pay[1]) / 100) * 100, label = st.arch === 'art' ? '稿費入帳' : st.arch === 'jirai' ? '打工薪水' : '薪資入帳';
      st.ev[key + '.pay'] = { t: tp, type: 'income', title: label };
      st.wallet.tx.push({ id: uid(st, 'x'), t: tp, amt: amt, cat: '收入', title: label, ev: key + '.pay' }); st.wallet.bal += amt;
      pushMsg(st, 'bank', tp, false, '您的帳戶於 ' + p2(new Date(tp).getMonth() + 1) + '/' + p2(payday) + ' 入帳一筆款項，金額請至錢包查看。', key + '.pay');
      notify(st, tp, 'wallet', label, '有一筆款項入帳', { app: 'wallet' }); count++;
    }
    evs.forEach(function (e) { if (e.t > from && e.t <= to && !st.ev[e.id]) { applyEvent(st, e, key, evs, init); count++; } });
    // 包裹送達
    st.shop.orders.forEach(function (o) { if (!o.arrived && o.eta > from && o.eta <= to) { o.arrived = true; pushMsg(st, 'sys', o.eta, false, '您的包裹「' + o.name + '」已送達，請儘速取件。', o.ev); notify(st, o.eta, 'shop', '包裹已送達', o.name, { app: 'shop', view: 'order', id: o.id }); count++; } });
    return count;
  }
  function pushMsg(st, cid, t, me, x, ev) {
    var th = null; for (var i = 0; i < st.threads.length; i++) if (st.threads[i].c === cid) { th = st.threads[i]; break; }
    if (!th) { th = { id: uid(st, 'h'), c: cid, msgs: [] }; st.threads.push(th); }
    th.msgs.push({ t: t, me: !!me, x: x, ev: ev || null }); if (th.msgs.length > 60) th.msgs.splice(0, th.msgs.length - 60);
    return th;
  }
  function person(st, r, grp) { var a = st.contacts.filter(function (c) { return !c.you && c.grp !== 'sys' && (!grp || c.grp === grp); }); return a.length ? r.pick(a) : null; }
  function applyEvent(st, e, key, evs, init) {
    var r = RNG(st.seed + '|ev|' + e.id), arch = st.arch, t = e.t, E = { t: t, type: e.type, title: '', place: '' }, a, amt, c, wx = weather(st.seed, key);
    var night = new Date(t).getHours() >= 18 || new Date(t).getHours() < 6, pal = r.int(0, 359);
    function tx(amount, cat, title, place) {
      if (amount < 0 && st.wallet.bal + amount < 200) { var up = Math.ceil((-amount + 1500) / 1000) * 1000; st.wallet.tx.push({ id: uid(st, 'x'), t: t - 4 * MIN, amt: up, cat: '轉帳', title: '從存款轉入', place: '', ev: e.id }); st.wallet.bal += up; }
      st.wallet.tx.push({ id: uid(st, 'x'), t: t, amt: amount, cat: cat, title: title, place: place || '', ev: e.id }); st.wallet.bal += amount;
    }
    function autoNote(title, body, dt) { if (t - (st.an || 0) < 4 * DAY) return; st.an = t; var d0 = new Date(t); st.notes.push({ id: uid(st, 'n'), t: t + (dt || 0), title: (d0.getMonth() + 1) + '/' + d0.getDate() + ' ' + title, body: body, color: r.int(0, 4), rot: r.int(-3, 3), ev: e.id }); }
    function photo(kind, cap, place, dt) { st.photos.push({ id: uid(st, 'p'), t: t + (dt || 0), kind: kind, cap: cap, place: place || '', ev: e.id, hue: pal, sd: r.int(1, 1e9), night: night, wx: wx.k }); }
    function cal(title, dur, place) { st.cal.push({ id: uid(st, 'k'), t: t, dur: dur, title: title, place: place || '', kind: e.type, ev: e.id }); }
    switch (e.type) {
      case 'cafe': {
        a = r.pick(PLACES[arch]).split('|'); amt = Math.round(r.int(+a[2], +a[3]) / 5) * 5; c = r.chance(arch === 'cool' ? 0.05 : 0.4) ? person(st, r, 'friend') : null;
        E.title = (c ? '跟' + c.name + '去' : '去了') + a[0]; E.place = a[0];
        tx(-amt, '餐飲', a[1], a[0]); cal((c ? '跟' + c.name + '：' : '') + a[0], r.int(5, 12) * 10, a[0]);
        if (r.chance(arch === 'cool' ? 0.35 : 0.86)) photo(/甜點|聖代|冰|鬆餅|千層|布丁|塔/.test(a[1] + a[0]) ? 'dessert' : /書|唱片|工作室|網咖|卡牌|街機|Live/.test(a[0]) ? 'place' : 'cafe', r.pick(CAPTION.cafe[arch]), a[0], 6 * MIN);
        if (c && r.chance(0.5)) pushMsg(st, c.id, t - r.int(20, 90) * MIN, false, r.pick(['我到了，你在哪', '我快到了', '幫我先點']), e.id), pushMsg(st, c.id, t - r.int(5, 18) * MIN, true, r.pick(['靠窗那桌', '門口等你', '好']), e.id);
        break;
      }
      case 'meal': {
        a = r.pick(MEALS.common.concat(MEALS[arch], MEALS[arch])).split('|'); amt = Math.round(r.int(+a[1], +a[2]) / 5) * 5; var hr = new Date(t).getHours();
        E.title = (hr < 11 ? '早餐' : hr < 15 ? '午餐' : hr < 21 ? '晚餐' : '宵夜') + '：' + a[0]; tx(-amt, '餐飲', E.title);
        if (r.chance(arch === 'cool' ? 0.05 : 0.3)) photo('food', r.pick(CAPTION.food), '', 3 * MIN);
        break;
      }
      case 'music': {
        var ids = Object.keys(st.music.tracks), n = r.int(2, 5), L = r.pick(st.music.lists), src = L && r.chance(0.7) ? L.tracks : ids, tt = t;
        E.title = '聽了' + (L && src === L.tracks ? '「' + L.name + '」' : '幾首歌');
        for (var i = 0; i < n; i++) { var id = r.pick(src); st.music.recent.push({ id: id, t: tt, ev: e.id }); tt += st.music.tracks[id].dur * 1000; }
        if (st.music.recent.length > 80) st.music.recent.splice(0, st.music.recent.length - 80);
        if (r.chance(0.12)) { var nid = r.pick(ids); if (st.music.liked.indexOf(nid) < 0) st.music.liked.push(nid); }
        break;
      }
      case 'read': {
        var b = null; for (var j = 0; j < st.books.length; j++) if (!st.books[j].done) { b = st.books[j]; break; }
        if (!b) { E.title = '翻了翻舊書'; break; }
        var from = b.p, toP = Math.min(b.pages, from + r.int(8, arch === 'bungei' ? 46 : 28)); b.p = toP; b.log.push({ t: t, from: from, to: toP, ev: e.id }); if (b.log.length > 40) b.log.shift();
        E.title = '讀《' + b.title + '》第 ' + from + '–' + toP + ' 頁';
        if (b.pool.length && r.chance(0.42)) { var q = b.pool.shift(); b.quotes.push({ t: t, x: q, pg: r.int(from + 1, toP), ev: e.id }); }
        if (toP >= b.pages) { b.done = true; b.doneAt = t; st.notes.push({ id: uid(st, 'n'), t: t + 20 * MIN, title: '讀完《' + b.title + '》', body: r.pick(['闔上書的時候外面天都黑了。\n想再讀一次最後一章。', '比想像中安靜的一本書。\n有幾句話抄下來了。', '讀完了。\n下一本還沒決定。']), color: r.int(0, 4), rot: r.int(-3, 3), ev: e.id }); notify(st, t, 'read', '讀完一本書', '《' + b.title + '》', { app: 'read', view: 'book', id: b.id }); }
        break;
      }
      case 'shop': {
        a = r.pick(SHOP[arch]).split('|'); amt = Math.round(r.int(+a[2], +a[3]) / 10) * 10; var oid = uid(st, 'o');
        E.title = '網購：' + a[0];
        st.shop.orders.push({ id: oid, t: t, name: a[0], kind: a[1], price: amt, hue: pal, eta: dayStart(t) + r.int(2, 5) * DAY + r.int(10, 19) * HOUR, ev: e.id, no: 'YW' + (hash(e.id + st.seed) % 9e7 + 1e7) });
        tx(-amt, '購物', a[0], '線上購物');
        if (ARCH[arch].apps.indexOf('mail') >= 0) st.mail.push({ id: uid(st, 'e'), t: t + 2 * MIN, from: '購物平台', subj: '訂單成立：' + a[0], body: '我們已收到你的訂單，金額 NT$ ' + amt + '。出貨後會再通知你。', cat: 'order', ev: e.id });
        notify(st, t, 'shop', '訂單成立', a[0], { app: 'shop', view: 'order', id: oid });
        break;
      }
      case 'walk': {
        var kindW = arch === 'sunny' ? r.pick(['河堤慢跑', '打球', '健身房', '騎腳踏車']) : arch === 'biz' ? r.pick(['晨跑', '健身房', '走路回家']) : arch === 'gamer' ? '出門走走（難得）' : r.pick(['散步', '走路回家', '河堤散步', '繞遠路回家']);
        E.title = kindW; cal(kindW, r.int(3, 9) * 10);
        if (r.chance(arch === 'cool' ? 0.3 : 0.55)) photo(wx.k === 'rain' || wx.k === 'shower' ? 'rain' : r.pick(['sky', 'sky', 'street', arch === 'sunny' ? 'sea' : 'street', 'plant']), r.pick(CAPTION.walk[arch]), '', 12 * MIN);
        break;
      }
      case 'call': {
        c = person(st, r, r.weighted([['family', 2], ['friend', 2], ['work', arch === 'biz' ? 5 : 1.5]])); if (!c) break;
        var dir = r.weighted([['in', 3], ['out', 3], ['miss', arch === 'cool' ? 3 : 1]]), dur = dir === 'miss' ? 0 : r.int(25, arch === 'biz' ? 1500 : 900);
        E.title = dir === 'miss' ? c.name + ' 的未接來電' : (dir === 'in' ? c.name + ' 打來' : '打給 ' + c.name);
        st.calls.push({ id: uid(st, 'l'), c: c.id, dir: dir, t: t, dur: dur, ev: e.id }); if (st.calls.length > 80) st.calls.shift();
        if (dir === 'miss') notify(st, t, 'call', '未接來電', c.name, { app: 'call' });
        break;
      }
      case 'chat': {
        c = person(st, r); if (!c) break; var pools = CHAT[c.grp === 'family' ? 'family' : c.grp === 'work' ? 'work' : 'friend']; if (c.grp === 'friend' && CHAT[arch] && r.chance(0.45)) pools = CHAT[arch];
        var pr = r.pick(pools); E.title = '和' + c.name + '傳訊息';
        pushMsg(st, c.id, t, false, pr[0], e.id); pushMsg(st, c.id, t + r.int(1, arch === 'cool' ? 240 : 14) * MIN, true, pr[1], e.id);
        if (!c.priv) notify(st, t, 'msg', c.name, pr[0], { app: 'msg' });
        break;
      }
      case 'work': {
        var w = r.pick(WORK[arch]); E.title = w; cal(w, r.int(3, 12) * 10);
        var ml = MAIL[arch] || []; if (ml.length && r.chance(arch === 'biz' ? 0.8 : 0.45) && ARCH[arch].apps.indexOf('mail') >= 0) {
          ml = ml.filter(function (m) { var sj = m.split('|')[1].split('{n}')[0]; return !st.mail.some(function (x) { return x.subj.indexOf(sj) === 0 && t - x.t < 21 * DAY; }); });   // 三週內同一種信不重複
          if (ml.length) { a = r.pick(ml).split('|'); st.mail.push({ id: uid(st, 'e'), t: t - r.int(10, 200) * MIN, from: a[0], subj: a[1].replace('{n}', r.int(204, 988)), body: a[2], cat: 'work', ev: e.id }); notify(st, t, 'mail', a[0], a[1].replace('{n}', ''), { app: 'mail' }); }
        }
        if (r.chance(0.3) && arch !== 'cool') autoNote(w.replace(/\s*\d.*$/, ''), r.pick(['比預期順。\n記得回覆後續。', '有一件事要再確認。\n明天早上處理。', '累。\n但做完了。', '下次要早十分鐘到。']), 30 * MIN);
        break;
      }
      case 'game': {
        var g = GAMES[hash(st.seed + '|g|' + key) % GAMES.length]; E.title = '玩《' + g + '》';
        if (arch === 'gamer' && r.chance(0.45)) { a = r.pick(ACH).split('|'); if (!st.ach.some(function (x) { return x.title === a[0] && x.game === g; })) { st.ach.push({ id: uid(st, 'g'), t: t + r.int(20, 150) * MIN, title: a[0], desc: a[1], game: g, ev: e.id, xp: r.int(2, 9) * 50 }); notify(st, t, 'ach', '解鎖成就：' + a[0], '《' + g + '》', { app: 'ach' }); } }
        if (r.chance(0.2) && arch === 'gamer') photo('game', r.pick(CAPTION.art.gamer), '', 40 * MIN);
        break;
      }
      case 'create': {
        var ct = arch === 'art' ? r.pick(['畫畫', '畫室', '沖底片', '練琴']) : arch === 'bungei' ? r.pick(['寫字', '整理書櫃', '壓花']) : arch === 'jirai' ? r.pick(['做指甲', '整理娃娃', '試新的妝']) : arch === 'tech' ? '整理桌面' : arch === 'gamer' ? '整理桌面' : '整理房間';
        E.title = ct; photo(arch === 'art' ? r.pick(['art', 'art', 'desk']) : arch === 'jirai' ? r.pick(['vanity', 'vanity', 'dessert']) : 'desk', r.pick(CAPTION.art[arch]), '', 25 * MIN); cal(ct, r.int(4, 14) * 10);
        if (arch === 'art' && r.chance(0.5)) autoNote(ct, r.pick(['藍色太多了。\n明天再看。', '卡在手。\n先放著。', '有一塊顏色是意外，但留下來了。', '今天的光很好，可惜只有二十分鐘。']), 50 * MIN);
        break;
      }
      case 'search': {
        var qs = [], rel = evs.filter(function (x) { return x.t > t && (x.type === 'cafe' || x.type === 'shop' || x.type === 'walk'); })[0];
        if (rel && rel.type === 'cafe') { var rr = RNG(st.seed + '|ev|' + rel.id); rr.int(0, 359); qs.push(rr.pick(PLACES[arch]).split('|')[0] + ' 營業時間'); }
        if (wx.k === 'rain' && r.chance(0.5)) qs.push('今天 雨 什麼時候停');
        r.some(SEARCH[arch], Math.min(SEARCH[arch].length, r.int(1, 2))).forEach(function (q) { qs.push(q); });
        qs = qs.filter(function (q) { return !st.web.hist.some(function (x) { return x.q === q && t - x.t < 12 * DAY; }); });   // 同一句話十幾天內不重複查
        E.title = qs.length ? '查了' + qs.length + '件事' : '滑了一下手機'; qs.forEach(function (q, i) { st.web.hist.push({ id: uid(st, 'w'), t: t + i * 2 * MIN, q: q, ev: e.id }); }); if (st.web.hist.length > 80) st.web.hist.splice(0, st.web.hist.length - 80);
        break;
      }
      case 'transit': {
        a = arch === 'biz' ? r.pick(['計程車|180|420', '高鐵|700|1490', '停車費|80|240']) : r.pick(['捷運|20|55', '公車|15|30', '共享單車|10|35', '電子票證加值|200|500']); a = a.split('|'); amt = Math.round(r.int(+a[1], +a[2]) / 5) * 5;
        E.title = '交通：' + a[0]; tx(-amt, '交通', a[0]);
        break;
      }
    }
    if (!E.title) E.title = '日常';
    st.ev[e.id] = E;
  }

  // ---------- 電量（模擬）：睡覺時間插著充、白天慢慢掉、太低就去充 ----------
  function simBattery(st, from, to) {
    var b = st.batt, late = ARCH[st.arch].late, t = Math.max(from, to - MAX_CATCH * DAY), step = 10 * MIN, r = RNG(st.seed + '|bat|' + Math.floor(t / step));
    for (; t < to; t += step) {
      var h = (new Date(t).getHours() - late + 24) % 24, sleeping = h >= 0 && h < 7;
      if (!b.chg && (sleeping || b.p <= 14 + r() * 8)) b.chg = true;
      if (b.chg) { b.p = Math.min(100, b.p + 6.5); if (b.p >= 100 && !sleeping && r() < 0.25) b.chg = false; if (!sleeping && b.p > 82 && r() < 0.08) b.chg = false; }
      else b.p = Math.max(3, b.p - (0.9 + r() * 1.6));
    }
    b.p = Math.round(b.p); b.t = to;
  }

  // ---------- 打開時補資料 ----------
  function advance(st, now) {
    if (!(now > st.last)) return { days: 0, n: 0 };
    var from = Math.max(st.last, now - MAX_CATCH * DAY), capped = st.last < now - MAX_CATCH * DAY, n = 0, before = st.photos.length + ':' + st.wallet.tx.length;
    for (var d = dayStart(from); d <= now; d = addDays(d, 1)) n += applyDay(st, dayKey(d), from, now, false);
    simBattery(st, st.batt.t || from, now);
    var gap = now - st.last; st.last = now;
    // 太舊的事件索引清掉（紀錄本身留著）
    var cut = dayKey(now - 120 * DAY), k; for (k in st.ev) if (k < cut) delete st.ev[k];
    var res = { days: Math.round(gap / DAY * 10) / 10, n: n, capped: capped, gap: gap };
    if (n > 0 && gap > 3 * HOUR) notify(st, now, 'settings', '模擬生活已更新', '距上次打開' + span(gap) + '，補上 ' + n + ' 件事' + (capped ? '（最多補 ' + MAX_CATCH + ' 天）' : ''), { app: 'settings', view: 'about' });
    st.fresh = res;
    return res;
  }
  function span(ms) { var h = ms / HOUR; return h < 1 ? '不到一小時' : h < 24 ? ' ' + Math.round(h) + ' 小時' : ' ' + Math.round(h / 24) + ' 天'; }

  // 行事曆：已發生的＋還沒到、但 TA 已經排好的（同一套每日事件算出來）
  function agenda(st, key, now) {
    var t0 = keyStart(key), out = st.cal.filter(function (c) { return c.t >= t0 && c.t < t0 + DAY; }).map(function (c) { return { id: c.id, t: c.t, dur: c.dur, title: c.title, place: c.place, kind: c.kind, ev: c.ev, past: true }; });
    if (t0 + DAY > now && t0 < now + 30 * DAY) dayEvents(st.seed, st.arch, key).forEach(function (e) {
      if (e.t <= now || !e.plan || st.ev[e.id]) return; var r = RNG(st.seed + '|ev|' + e.id), title = ''; r.int(0, 359);
      if (e.type === 'work') title = r.pick(WORK[st.arch]); else if (e.type === 'cafe') title = r.pick(PLACES[st.arch]).split('|')[0]; else if (e.type === 'walk') title = st.arch === 'sunny' ? '運動' : '散步'; else title = st.arch === 'art' ? '畫室' : '留給自己的時間';
      out.push({ id: 'f' + e.id, t: e.t, dur: 60, title: title, place: '', kind: e.type, ev: null, past: false });
    });
    var P = st.p; if (P.bday && key.slice(5) === P.bday) out.push({ id: 'bd', t: t0, dur: 0, title: P.name + ' 的生日', place: '', kind: 'bday', all: true, past: t0 < now });
    return out.sort(function (a, b) { return a.t - b.t; });
  }
  // 同一件事在其他 App 留下的紀錄
  function related(st, ev) {
    if (!ev) return [];
    var out = [], E = st.ev[ev];
    st.photos.forEach(function (p) { if (p.ev === ev) out.push({ app: 'photos', view: 'photo', id: p.id, t: p.t, label: '相片', text: p.cap }); });
    st.wallet.tx.forEach(function (x) { if (x.ev === ev) out.push({ app: 'wallet', view: 'tx', id: x.id, t: x.t, label: x.amt < 0 ? '消費' : '入帳', text: (x.amt < 0 ? '−' : '+') + 'NT$ ' + Math.abs(x.amt) + '　' + x.title }); });
    st.cal.forEach(function (c) { if (c.ev === ev) out.push({ app: 'cal', view: 'event', id: c.id, t: c.t, label: '行程', text: c.title }); });
    st.shop.orders.forEach(function (o) { if (o.ev === ev) out.push({ app: 'shop', view: 'order', id: o.id, t: o.t, label: '訂單', text: o.name }); });
    st.mail.forEach(function (m) { if (m.ev === ev) out.push({ app: 'mail', view: 'mail', id: m.id, t: m.t, label: '郵件', text: m.subj }); });
    st.notes.forEach(function (n) { if (n.ev === ev) out.push({ app: 'notes', view: 'note', id: n.id, t: n.t, label: '備忘錄', text: n.title }); });
    st.calls.forEach(function (c) { if (c.ev === ev) out.push({ app: 'call', view: 'log', id: c.id, t: c.t, label: '通話', text: E ? E.title : '' }); });
    st.books.forEach(function (b) { b.log.forEach(function (l) { if (l.ev === ev) out.push({ app: 'read', view: 'book', id: b.id, t: l.t, label: '閱讀', text: '《' + b.title + '》' + l.from + '–' + l.to + ' 頁' }); }); });
    st.ach.forEach(function (g) { if (g.ev === ev) out.push({ app: 'ach', view: 'ach', id: g.id, t: g.t, label: '成就', text: g.title }); });
    st.threads.forEach(function (h) { if (h.msgs.some(function (m) { return m.ev === ev; })) out.push({ app: 'msg', view: 'thread', id: h.id, t: 0, label: '訊息', text: (st.contacts.filter(function (c) { return c.id === h.c; })[0] || {}).name || '' }); });
    if (st.music.recent.some(function (x) { return x.ev === ev; })) out.push({ app: 'music', view: 'recent', id: '', t: 0, label: '音樂', text: E ? E.title : '最近播放' });
    if (st.web.hist.some(function (x) { return x.ev === ev; })) out.push({ app: 'web', view: 'hist', id: '', t: 0, label: '瀏覽器', text: '搜尋紀錄' });
    return out;
  }

  // ---------- 存檔（這台裝置；鍵＝帳號 id＋角色 id） ----------
  var DBN = 'warmth-charphone', dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise(function (res, rej) {
      if (!root.indexedDB) { rej(new Error('no idb')); return; }
      var q; try { q = root.indexedDB.open(DBN, 1); } catch (e) { rej(e); return; }
      q.onupgradeneeded = function () { if (!q.result.objectStoreNames.contains('phones')) q.result.createObjectStore('phones'); };
      q.onsuccess = function () { res(q.result); }; q.onerror = function () { rej(q.error || new Error('idb')); }; q.onblocked = function () { rej(new Error('blocked')); };
    });
    dbp.catch(function () { dbp = null; });
    return dbp;
  }
  function keyOf(acct, cid) { return String(acct) + '\u241F' + String(cid); }
  function lsKey(acct, cid) { return 'warmth.charphone.s.' + acct + '.' + cid; }
  function idb(mode, fn) { return db().then(function (d) { return new Promise(function (res, rej) { var tx = d.transaction('phones', mode), q = fn(tx.objectStore('phones')); tx.oncomplete = function () { res(q && q.result); }; tx.onerror = tx.onabort = function () { rej(tx.error || new Error('tx')); }; }); }); }
  function read(acct, cid) {
    return idb('readonly', function (s) { return s.get(keyOf(acct, cid)); }).catch(function () { return null; }).then(function (v) {
      if (v) return v; try { var raw = root.localStorage.getItem(lsKey(acct, cid)); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
    });
  }
  function save(st) {
    if (!st) return Promise.resolve(false);
    var copy; try { copy = JSON.parse(JSON.stringify(st)); } catch (e) { return Promise.resolve(false); }
    return idb('readwrite', function (s) { return s.put(copy, keyOf(st.acct, st.cid)); }).then(function () { return true; }, function () {
      try { root.localStorage.setItem(lsKey(st.acct, st.cid), JSON.stringify(copy)); return true; } catch (e) { return false; }
    });
  }
  function wipe(acct, cid) {
    try { root.localStorage.removeItem(lsKey(acct, cid)); } catch (e) { /* 略過 */ }
    return idb('readwrite', function (s) { return s.delete(keyOf(acct, cid)); }).catch(function () { return null; });
  }
  /** 打開某位角色的手機：沒有就生成，有就補上這段時間的生活 */
  function open(acct, ch, now) {
    now = now || Date.now();
    return read(acct, ch.id).then(function (st) {
      var isNew = false;
      if (!st || st.v !== VER || st.acct !== acct || st.cid !== String(ch.id)) { st = build(acct, ch, now); isNew = true; st.fresh = { days: 0, n: 0, isNew: true }; }
      else { advance(st, now); st.p.name = String(ch.name || st.p.name).slice(0, 24); st.p.avatar = ch.avatar || ''; var tn = toneOf(ch); if (tn !== st.tone) { st.tone = tn; if (tn !== 'romance') st.notes = st.notes.filter(function (n) { return !/^想跟.+去的地方$/.test(n.title || ''); }); } }
      return save(st).then(function () { return { state: st, isNew: isNew }; });
    });
  }

  root.CPEngine = {
    VER: VER, MAX_CATCH: MAX_CATCH, ARCH: ARCH, ARCH_IDS: ARCH_IDS, CITY_DEF: CITY_DEF,
    hash: hash, RNG: RNG, dayKey: dayKey, dayStart: dayStart, keyStart: keyStart, addDays: addDays,
    classify: classify, toneOf: toneOf, persona: persona, build: build, advance: advance, open: open, save: save, wipe: wipe, read: read,
    weather: weather, dayEvents: dayEvents, usage: usage, steps: steps, agenda: agenda, related: related, simBattery: simBattery
  };
})(typeof window !== 'undefined' ? window : globalThis);
