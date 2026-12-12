// 新霓市・新聞、節慶、行事曆、天氣（NeonNews）
// 接口：docs/neon-city/world.md 第 6 節、world-systems.md 第 2、3 節。
//   掛點   news.open 新霓日報 · cal.open 行事曆 · fest.info 節慶說明 · fest.stall 節慶與季節攤位 · wx.open 天氣
//   函式   NeonNews.fest(snap 或 第幾天) → ['xmas'] · NeonNews.today() → 今天的新聞 · NeonNews.events(第幾天) → 生效中的世界事件
//          NeonNews.cal.add({ day, hm, n, src, key }) · cal.del(key) · cal.list(day) · cal.clear(src)
//   事件   news.day { day, n, events } · fest.start { id } · fest.join { id, stall } · fest.done { id } · cal.add { key } · cal.remind { key }
// 規則：
//   - 報紙每天 8–12 則，用「第幾天」當種子從範本產生；天氣、節慶、特賣、類股都是當天真的狀態，不寫沒發生的事。
//   - 每天 1–3 則是「世界事件」，真的改數值：透過 NeonWorld.mods 提供（price 物價、crowd 人潮、wage 薪資、xp 經驗、fans 粉絲、sell 收購價、sector 類股）。
//     新聞上寫明影響與期限。類股是「當天就反映、之後不會自動彈回」的修正，所以看了新聞再買賣沒有穩賺的作法。
//   - 節慶照遊戲日曆（NeonWorld.cal）的十二個節慶；攤位的錢只用霓幣，福袋內容固定、先公開再買，沒有抽獎。
//   - 改數值一律走 NeonWorld.apply／pay；自己的進度放 store：'news'（報紙）、'news.cal'（行事曆）、'news.fest'（節慶）。
//   - 檔案最上層不碰 document（Node vm 規則測試要載得起來）。
(function () {
  'use strict';
  var G = typeof window !== 'undefined' ? window : globalThis;
  var W = G.NeonWorld;
  if (!W || (G.NeonNews && G.NeonNews.v)) return;
  var HAS_DOC = typeof document !== 'undefined';
  var SOON = W.SOON || '開發中';
  var SRC = 'news';

  // ================= 小工具 =================
  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function cp(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function clamp(v, a, b) { v = Number(v); if (!isFinite(v)) v = a; return v < a ? a : v > b ? b : v; }
  function str(v, n) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function UI() { return G.NeonUI; }
  function warn() { try { console.warn.apply(console, ['[新霓日報]'].concat([].slice.call(arguments))); } catch (e) {} }
  function snapNow() { var s = W.snap(); return s && s.scr === 'city' ? s : null; }
  function pct(m) { var p = Math.round((m - 1) * 100); return (p >= 0 ? '+' : '−') + Math.abs(p) + '%'; }
  function pickR(arr, r) { return arr[Math.min(arr.length - 1, Math.floor(r() * arr.length))]; }

  var DN = { core: '霓虹中心', alley: '舊巷', academy: '瀾核', port: '星港', green: '灰線', sea: '海堤' };
  var DKEYS = ['core', 'alley', 'academy', 'port', 'green', 'sea'];
  var SKN = { cook: '料理', paint: '繪畫', music: '音樂', dance: '舞蹈', act: '演技', code: '程式', biz: '商業', photo: '攝影', lang: '語言', garden: '園藝', design: '設計', craft: '手作' };

  // ================= 節慶資料（規格 PART 15.1 的十二個節慶；日期是遊戲內日曆） =================
  // 商品：[鍵, 名稱, 價錢, 種類, 圖, 附加, 說明]　種類：d 裝飾（可以布置到家裡；附加＝場景裡畫成什麼）· f 點心（附加＝吃掉的效果）· k 紀念品 · g 禮物 · b 福袋（附加＝固定內容）
  // 攤位：kind shop 限定商品 · visit 打卡 · quiz 問答 · write 寫卡片 · mini 小遊戲 · advent 倒數日曆
  var FEST = [
    { id: 'newyear', n: '新年祭典', en: 'NEW YEAR FAIR', art: '🎍', dists: ['alley'], from: [1, 1], to: [1, 10], place: '舊巷市集', play: '新年市集、限定裝飾', tone: 'warm',
      desc: '舊巷的巷口掛滿紙燈籠，市集從早開到晚。寫一張祈願牌、逛一圈新年市集，新的一年就算正式開始了。',
      deco: ['新年紙燈籠', '🏮', 'lamp'], eff: [['price', 0.95, { dist: 'alley' }, '舊巷全區商品價格 −5%（新年市集優惠）'], ['crowd', 1.2, { dist: 'alley' }, '舊巷人潮 +20%']],
      keep: ['新年祈福御守', '集滿新年祭典的印章換到的御守，掛在包包上。'],
      goods: [['card', '新年卡片', 15, 'k', '✉️', null, '印著舊巷燈籠街的賀卡。'], ['lantern', '新年紙燈籠', 45, 'd', '🏮', 'lamp', '可以掛在家裡的紙燈籠，點起來暖暖的。'], ['door', '新年門飾', 60, 'd', '🎍', 'sign', '松枝和紅繩編成的門飾。'],
        ['mochi', '烤年糕', 25, 'f', '🍡', { food: 12, mood: 3, min: 5 }, '炭火烤到微焦的年糕。'], ['bag', '新年福袋', 95, 'b', '🧧', { 'nfest.newyear.card': 1, 'nfest.newyear.mochi': 2, 'nfest.newyear.lantern': 1 }, '內容固定的福袋：新年卡片 1、烤年糕 2、新年紙燈籠 1。']],
      stalls: [{ k: 'shop', kind: 'shop', n: '新年市集', art: '🏮', sub: '限定裝飾、賀卡、福袋' },
        { k: 'walk', kind: 'visit', n: '逛燈籠街', art: '📸', min: 25, mood: 5, photo: '新年燈籠街', text: '整條巷子的燈籠一盞一盞亮起來，攤販的蒸氣在冷空氣裡慢慢散開。' },
        { k: 'wish', kind: 'write', n: '寫祈願牌', art: '🪧', fee: 15, item: '祈願牌', say: '把今年的願望寫在木牌上，掛到祈願架。' },
        { k: 'quiz', kind: 'quiz', n: '新年燈謎', art: '❓', fee: 10 },
        { k: 'ring', kind: 'mini', n: '套圈圈攤', art: '⭕', mini: 'arcade', mode: 'ring', fee: 30, min: 15, prize: ['新年達摩擺飾', '在新年市集的套圈圈攤拿到的小達摩。'] }],
      wish: ['希望今年身體健康', '想把一樣技能練到拿得出手', '存下第一筆旅行基金', '多認識幾位新朋友', '把家裡布置成喜歡的樣子', '每天都好好吃飯、好好睡覺'],
      quiz: [['新年祭典到哪一天結束？', ['1月3日', '1月10日', '1月31日'], 1], ['祈願牌一年可以寫幾張？', ['一張', '每天一張', '沒有限制'], 0], ['新年福袋的內容是怎麼決定的？', ['隨機抽', '固定、買之前就看得到', '看當天天氣'], 1]] },
    { id: 'choco', n: '巧克力節', en: 'CHOCOLATE DAYS', art: '🍫', dists: ['port'], from: [2, 7], to: [2, 14], place: '星港娛樂區', play: '巧克力製作', tone: 'indoor',
      desc: '星港的甜品店把展示架推到街上，整條路都是可可的香味。做一份手作巧克力，送給朋友、家人或一起努力的隊友。',
      deco: ['甜品展示架', '🍫', 'shelf'], eff: [['xp', 1.1, { skill: 'cook' }, '料理經驗 +10%'], ['crowd', 1.2, { dist: 'port' }, '星港人潮 +20%']],
      keep: ['巧克力節紀念模具', '集滿巧克力節的印章換到的星星模具。'],
      goods: [['mold', '巧克力模具', 80, 'k', '🧁', null, '星星和貝殼形狀的矽膠模具。'], ['sugar', '裝飾糖', 20, 'f', '🍬', { mood: 3, min: 2 }, '撒在巧克力上的彩色糖珠，也可以直接吃。'], ['ribbon', '緞帶', 15, 'k', '🎀', null, '包禮盒用的緞帶。'],
        ['box', '巧克力禮盒', 60, 'g', '🎁', null, '可以送給朋友的小禮盒。'], ['note', '友誼卡片', 15, 'k', '💌', null, '寫給朋友的小卡片。'], ['shelf', '甜品展示架', 180, 'd', '🍰', 'shelf', '三層的木頭展示架，可以擺在家裡。'], ['truffle', '手工松露巧克力', 35, 'f', '🍫', { food: 6, mood: 6, min: 3 }, '一口一顆，可可粉會沾到手指。']],
      stalls: [{ k: 'shop', kind: 'shop', n: '甜品街', art: '🍫', sub: '模具、緞帶、禮盒、手工巧克力' },
        { k: 'make', kind: 'mini', n: '巧克力工坊', art: '👩‍🍳', mini: 'cook', mode: 'choco', fee: 40, min: 30, prize: ['巧克力節工坊徽章', '在巧克力工坊完成作品拿到的徽章。'] },
        { k: 'card', kind: 'write', n: '寫友誼卡片', art: '💌', fee: 15, item: '友誼卡片', say: '寫一句話給朋友、家人或隊友，夾在禮盒裡。' },
        { k: 'show', kind: 'visit', n: '看甜品櫥窗', art: '📸', min: 20, mood: 4, photo: '星港甜品櫥窗', text: '櫥窗裡的巧克力塔有半個人高，店員正在最上面放一顆金色的星星。' },
        { k: 'quiz', kind: 'quiz', n: '甜點問答', art: '❓', fee: 10 }],
      wish: ['謝謝你一直陪我練習', '這一年辛苦了，一起吃甜的', '下次換我請你喝飲料', '很高興認識你這個朋友', '謝謝你上次幫我的忙', '我們都要好好照顧自己'],
      quiz: [['巧克力節在哪一區舉辦？', ['星港', '灰線', '瀾核'], 0], ['巧克力節期間，哪一種技能的經驗會增加？', ['攝影', '料理', '程式'], 1], ['巧克力節到哪一天結束？', ['2月14日', '2月28日', '3月1日'], 0]] },
    { id: 'sakura', n: '櫻花祭', en: 'SAKURA FESTIVAL', art: '🌸', dists: ['alley', 'sea'], from: [3, 20], to: [4, 10], place: '舊巷學園街、海堤植物園', play: '賞花、攝影', tone: 'day',
      desc: '舊巷學園街和海堤植物園的櫻花同時開了。鋪一張賞花墊坐下來，帶著相機慢慢走，花瓣會一路落在肩膀上。',
      deco: ['櫻花燈籠', '🌸', 'lamp'], eff: [['xp', 1.1, { skill: 'photo' }, '攝影經驗 +10%'], ['crowd', 1.2, { dist: 'alley' }, '舊巷人潮 +20%'], ['crowd', 1.2, { dist: 'sea' }, '海堤人潮 +20%']],
      keep: ['花季相框', '集滿櫻花祭的印章換到的相框，邊上壓著真的花瓣。'],
      goods: [['mat', '賞花墊', 60, 'k', '🧺', null, '粉色格紋的野餐墊。'], ['basket', '野餐籃', 120, 'k', '🧺', null, '藤編的野餐籃，蓋子上綁著一朵布花。'], ['dango', '櫻花甜品', 30, 'f', '🍡', { food: 8, mood: 5, min: 5 }, '三色糰子配一小杯櫻花茶。'],
        ['jar', '花瓣收集瓶', 40, 'k', '🫙', null, '裝著今年落下的花瓣。'], ['frame', '限定攝影相框', 50, 'd', '🖼️', 'board', '櫻花季限定的相框，可以掛在家裡。'], ['lamp', '櫻花燈籠', 55, 'd', '🏮', 'lamp', '粉色紙面的燈籠。'], ['bonsai', '櫻花盆栽', 150, 'd', '🌸', 'plant', '小小一盆，春天會開花。']],
      stalls: [{ k: 'shop', kind: 'shop', n: '櫻花市集', art: '🌸', sub: '賞花墊、野餐籃、櫻花甜品、花瓣收集瓶' },
        { k: 'view', kind: 'visit', n: '賞花', art: '🌸', min: 30, mood: 6, photo: '櫻花樹下', text: '你在樹下坐了一會兒。風一吹，整排櫻花像下雪一樣落下來。' },
        { k: 'photo', kind: 'mini', n: '櫻花攝影點', art: '📷', mini: 'photo', mode: 'shoot', fee: 0, min: 20, prize: ['櫻花祭攝影紀念章', '在櫻花攝影點拍到滿意的照片拿到的紀念章。'] },
        { k: 'kite', kind: 'mini', n: '春日風箏', art: '🪁', mini: 'garden', mode: 'kite', fee: 20, min: 20, prize: ['春日風箏尾巴', '放風箏時留下來的彩色尾巴。'] },
        { k: 'quiz', kind: 'quiz', n: '花季問答', art: '❓', fee: 10 }],
      quiz: [['櫻花祭的會場在哪兩區？', ['舊巷和海堤', '星港和瀾核', '霓虹中心和灰線'], 0], ['櫻花祭期間，哪一種技能的經驗會增加？', ['攝影', '商業', '舞蹈'], 0], ['櫻花祭從哪一天開始？', ['3月1日', '3月20日', '4月7日'], 1]] },
    { id: 'flower', n: '春日花展', en: 'SPRING FLOWER SHOW', art: '💐', dists: ['sea'], from: [4, 15], to: [5, 10], place: '海堤濱海區', play: '花藝設計', tone: 'green',
      desc: '海堤植物園把整座溫室讓給花藝師。每一張展台都是一件作品，你也可以自己動手插一盆。',
      deco: ['花藝展台', '💐', 'flowerbed'], eff: [['xp', 1.1, { skill: 'garden' }, '園藝經驗 +10%'], ['crowd', 1.2, { dist: 'sea' }, '海堤人潮 +20%']],
      keep: ['春日花展紀念印章', '集滿春日花展的印章換到的木頭印章。'],
      goods: [['post', '花卉明信片', 15, 'k', '🌷', null, '一套四張的水彩花卉明信片。'], ['pin', '花朵髮飾', 70, 'k', '🌼', null, '布做的小花髮夾。'], ['sweet', '春日限定甜點', 35, 'f', '🍮', { food: 8, mood: 5, min: 5 }, '加了食用花的奶酪。'],
        ['frame', '花季相框', 50, 'd', '🖼️', 'board', '邊框壓著乾燥花的相框。'], ['pot', '迷你盆花', 60, 'd', '🪴', 'plant', '巴掌大的一盆小花，可以放在窗邊。']],
      stalls: [{ k: 'shop', kind: 'shop', n: '花展紀念品', art: '🌷', sub: '明信片、髮飾、相框、盆花' },
        { k: 'bouquet', kind: 'mini', n: '花藝設計台', art: '💐', mini: 'bouquet', mode: 'bouquet', fee: 40, min: 30, prize: ['春日花展參展證', '在花藝設計台完成作品拿到的參展證。'] },
        { k: 'vase', kind: 'mini', n: '插花體驗', art: '🏺', mini: 'bouquet', mode: 'vase', fee: 30, min: 25, prize: ['花展小花器', '插花體驗帶回家的小花器。'] },
        { k: 'house', kind: 'visit', n: '逛花展溫室', art: '📸', min: 30, mood: 6, photo: '花展溫室', text: '溫室裡又暖又濕，每走幾步就換一種香味。玻璃屋頂上有水珠慢慢滑下來。' },
        { k: 'quiz', kind: 'quiz', n: '花草問答', art: '❓', fee: 10 }],
      quiz: [['春日花展在哪一區？', ['海堤', '舊巷', '星港'], 0], ['春日花展的限定玩法是什麼？', ['花藝設計', '時裝秀', '倒數'], 0], ['春日花展期間，哪一種技能的經驗會增加？', ['園藝', '演技', '程式'], 0]] },
    { id: 'anniv', n: '新霓市週年慶', en: 'CITY ANNIVERSARY', art: '🎉', dists: [], from: [6, 18], to: [6, 24], place: '全城', play: '紀念商品、城市活動', tone: 'neon',
      desc: '新霓市的生日。六個區的看板都換成週年慶的顏色，店家一起打折，廣場上有一面讓市民留言的紀念牆。',
      deco: ['週年紀念旗', '🎉', 'sign'], eff: [['price', 0.9, {}, '全城商品價格 −10%（週年慶優惠）'], ['crowd', 1.2, {}, '全城人潮 +20%']],
      keep: ['新霓市週年紀念幣', '集滿週年慶的印章換到的紀念幣，背面是六個區的輪廓。'],
      goods: [['badge', '週年紀念徽章', 60, 'k', '🏅', null, '今年限定的徽章。'], ['post', '城市紀念明信片', 15, 'k', '🌆', null, '六個區各一張的明信片。'], ['mug', '紀念馬克杯', 90, 'd', '☕', 'misc', '印著城市天際線的馬克杯，可以擺在家裡。'],
        ['flag', '週年紀念旗', 45, 'd', '🚩', 'sign', '小小的桌上旗。'], ['cake', '紀念蛋糕', 40, 'f', '🍰', { food: 12, mood: 6, min: 5 }, '切片的生日蛋糕，上面插著小旗子。']],
      stalls: [{ k: 'shop', kind: 'shop', n: '紀念商品攤', art: '🏅', sub: '徽章、明信片、馬克杯、紀念旗' },
        { k: 'wall', kind: 'visit', n: '市民紀念牆', art: '📸', min: 20, mood: 5, photo: '週年紀念牆', text: '牆上貼滿了大家寫的字條：第一份工作、第一間自己的房間、第一次在這裡過生日。' },
        { k: 'note', kind: 'write', n: '寫給城市的一句話', art: '📝', fee: 0, item: '紀念牆字條', say: '寫一張字條貼到紀念牆上。' },
        { k: 'quiz', kind: 'quiz', n: '城市知識問答', art: '❓', fee: 10 },
        { k: 'capsule', kind: 'mini', n: '紀念扭蛋', art: '🥚', mini: 'arcade', mode: 'capsule', fee: 30, min: 5, prize: ['週年限定扭蛋殼', '週年慶扭蛋機的紀念蛋殼。'] }],
      wish: ['謝謝這座城市收留我', '希望巷口那家店一直開下去', '明年這個時候我還在這裡', '想把六個區都走過一遍', '這裡已經是我的家了', '希望大家都平安'],
      quiz: [['新霓市週年慶期間，全城商品價格會怎麼變？', ['−10%', '+10%', '不變'], 0], ['週年慶在哪裡舉辦？', ['全城', '只有霓虹中心', '只有海堤'], 0], ['週年慶從哪一天開始？', ['6月1日', '6月18日', '7月10日'], 1]] },
    { id: 'summer', n: '夏日音樂節', en: 'SUMMER MUSIC FEST', art: '🎶', dists: ['port', 'sea'], from: [7, 10], to: [7, 31], place: '星港、海堤', play: '舞台演出', tone: 'neon',
      desc: '星港和海堤同時搭起戶外舞台，從下午唱到深夜。帶一把團扇、一杯冰飲，站在人群裡跟著拍子點頭就好。',
      deco: ['音樂節旗幟', '🎶', 'sign'], eff: [['fans', 1.1, {}, '粉絲成長 +10%'], ['xp', 1.1, { skill: 'music' }, '音樂經驗 +10%'], ['crowd', 1.25, { dist: 'port' }, '星港人潮 +25%'], ['crowd', 1.25, { dist: 'sea' }, '海堤人潮 +25%']],
      keep: ['夏日音樂節紀念撥片', '集滿夏日音樂節的印章換到的撥片。'],
      goods: [['light', '應援手燈', 80, 'k', '🔦', null, '會跟著節拍變色的手燈。'], ['band', '音樂節手環', 40, 'k', '🎗️', null, '今年的入場手環。'], ['fan', '團扇', 25, 'k', '🪭', null, '印著舞台插畫的團扇。'],
        ['drink', '夏季限定飲品杯', 35, 'f', '🧋', { food: 4, mood: 5, en: 2, min: 3 }, '裝在紀念杯裡的冰飲。'], ['chime', '風鈴', 50, 'd', '🎐', 'misc', '玻璃風鈴，掛在窗邊叮叮響。']],
      stalls: [{ k: 'shop', kind: 'shop', n: '周邊攤位', art: '🎗️', sub: '手燈、手環、團扇、冰飲' },
        { k: 'tap', kind: 'mini', n: '戶外舞台節奏挑戰', art: '🥁', mini: 'rhythm', mode: 'tap', fee: 30, min: 20, prize: ['音樂節舞台通行證', '在戶外舞台完成節奏挑戰拿到的紀念通行證。'] },
        { k: 'dance', kind: 'mini', n: '草地舞蹈區', art: '💃', mini: 'rhythm', mode: 'dance', fee: 20, min: 20, prize: ['草地舞蹈區手章', '在草地舞蹈區跳完一首歌蓋的手章。'] },
        { k: 'front', kind: 'visit', n: '到舞台前排', art: '📸', min: 30, mood: 6, photo: '音樂節舞台前', text: '低音從地面傳上來，舞台的燈掃過整片人海。旁邊的陌生人把團扇借你搧了一下。' },
        { k: 'quiz', kind: 'quiz', n: '音樂問答', art: '❓', fee: 10 }],
      quiz: [['夏日音樂節在哪兩區舉辦？', ['星港和海堤', '舊巷和灰線', '瀾核和霓虹中心'], 0], ['夏日音樂節期間，粉絲成長會怎麼變？', ['+10%', '−10%', '不變'], 0], ['夏日音樂節到哪一天結束？', ['7月15日', '7月31日', '8月20日'], 1]] },
    { id: 'fireworks', n: '海濱煙火祭', en: 'SEASIDE FIREWORKS', art: '🎆', dists: ['sea'], from: [8, 1], to: [8, 20], place: '海堤濱海區', play: '景觀、祭典攤位', tone: 'night',
      desc: '海堤的夜晚被煙火照亮。祭典攤位沿著堤防排開，風鈴、紙扇、刨冰，天黑之後到觀景台找個位置。',
      deco: ['祭典燈籠', '🏮', 'lamp'], eff: [['xp', 1.1, { skill: 'photo' }, '攝影經驗 +10%'], ['crowd', 1.3, { dist: 'sea' }, '海堤人潮 +30%']],
      keep: ['煙火祭紀念明信片組', '集滿海濱煙火祭的印章換到的明信片，一共六張。'],
      goods: [['fan', '紙扇', 25, 'k', '🪭', null, '畫著煙火的摺扇。'], ['yukata', '浴衣', 260, 'k', '👘', null, '祭典穿的浴衣，藍底白花。'], ['lantern', '祭典燈籠', 55, 'd', '🏮', 'lamp', '可以掛在家裡陽台的燈籠。'],
        ['mask', '紀念面具', 70, 'k', '🎭', null, '狐狸造型的紙面具。'], ['chime', '風鈴', 50, 'd', '🎐', 'misc', '海堤攤位賣的玻璃風鈴。'], ['ice', '刨冰', 25, 'f', '🍧', { food: 5, mood: 5, en: 2, min: 5 }, '淋上糖漿的刨冰，夏天晚上吃剛好。']],
      stalls: [{ k: 'shop', kind: 'shop', n: '祭典攤位', art: '🏮', sub: '紙扇、浴衣、燈籠、面具、刨冰' },
        { k: 'view', kind: 'visit', n: '煙火觀景台', art: '🎆', min: 40, mood: 8, photo: '海堤煙火', hours: [18, 24], text: '第一發煙火升上去的時候，整個堤防安靜了一秒，然後所有人一起「哇」了出來。' },
        { k: 'fish', kind: 'mini', n: '金魚遊戲台', art: '🐠', mini: 'arcade', mode: 'fishtoy', fee: 30, min: 15, prize: ['金魚造型吊飾', '在金魚遊戲台釣到的吊飾。'] },
        { k: 'shaved', kind: 'mini', n: '刨冰機體驗', art: '🍧', mini: 'cafe', mode: 'shaved', fee: 25, min: 15, prize: ['刨冰攤小旗', '自己做完一碗刨冰拿到的小旗子。'] },
        { k: 'quiz', kind: 'quiz', n: '祭典問答', art: '❓', fee: 10 }],
      quiz: [['煙火觀景台幾點之後才開放？', ['18:00', '08:00', '12:00'], 0], ['海濱煙火祭在哪一區？', ['海堤', '星港', '舊巷'], 0], ['海濱煙火祭從哪一天開始？', ['7月10日', '8月1日', '9月1日'], 1]] },
    { id: 'fashion', n: '城市時裝週', en: 'CITY FASHION WEEK', art: '👗', dists: ['port'], from: [9, 1], to: [9, 15], place: '星港娛樂區', play: '時裝秀', tone: 'indoor',
      desc: '星港的時尚秀場連開十五天。伸展台、後台、街拍，連路人都穿得特別用心。',
      deco: ['時裝週海報架', '👗', 'board'], eff: [['xp', 1.1, { skill: 'design' }, '設計經驗 +10%'], ['crowd', 1.2, { dist: 'port' }, '星港人潮 +20%']],
      keep: ['時裝週來賓證', '集滿城市時裝週的印章換到的來賓證。'],
      goods: [['mag', '時裝週特刊', 35, 'k', '📖', null, '這一季的秀場特刊。'], ['brooch', '設計師胸針', 120, 'k', '📌', null, '新銳設計師做的金屬胸針。'], ['tote', '限定托特包', 150, 'k', '👜', null, '印著今年主視覺的帆布包。'], ['swatch', '布料樣本冊', 60, 'k', '🧵', null, '一整本可以摸的布料樣本。']],
      stalls: [{ k: 'shop', kind: 'shop', n: '時裝週選物', art: '👜', sub: '特刊、胸針、托特包、樣本冊' },
        { k: 'show', kind: 'mini', n: '伸展台體驗', art: '👠', mini: 'fashion', mode: 'show', fee: 40, min: 30, prize: ['伸展台紀念手環', '走完伸展台體驗拿到的手環。'] },
        { k: 'outfit', kind: 'mini', n: '街拍穿搭挑戰', art: '🧥', mini: 'fashion', mode: 'outfit', fee: 20, min: 20, prize: ['街拍穿搭小卡', '穿搭挑戰的攝影師給的小卡。'] },
        { k: 'front', kind: 'visit', n: '坐進秀場前排', art: '📸', min: 30, mood: 6, photo: '時裝週秀場', text: '燈暗下來，第一位模特兒走出來的時候，你聽見旁邊的人輕輕吸了一口氣。' },
        { k: 'quiz', kind: 'quiz', n: '時尚問答', art: '❓', fee: 10 }],
      quiz: [['城市時裝週在哪一區？', ['星港', '海堤', '灰線'], 0], ['時裝週期間，哪一種技能的經驗會增加？', ['設計', '料理', '語言'], 0], ['城市時裝週一共幾天？', ['7 天', '15 天', '30 天'], 1]] },
    { id: 'tech', n: '科技博覽會', en: 'TECH EXPO', art: '🤖', dists: ['academy'], from: [9, 20], to: [10, 5], place: '瀾核科技區', play: '新產品及研究', tone: 'indoor',
      desc: '瀾核把研究室搬進展覽館。新產品、學生的研究海報、會跟你打招呼的機器人，全部可以走近看。',
      deco: ['博覽會導覽立牌', '🤖', 'sign'], eff: [['xp', 1.1, { skill: 'code' }, '程式經驗 +10%'], ['crowd', 1.2, { dist: 'academy' }, '瀾核人潮 +20%']],
      keep: ['科技博覽會參觀證', '集滿科技博覽會的印章換到的參觀證。'],
      goods: [['badge', '博覽會紀念徽章', 50, 'k', '🏅', null, '電路板圖案的徽章。'], ['robot', '迷你機器人模型', 160, 'd', '🤖', 'toy', '會亮燈的桌上機器人模型。'], ['holo', '全息明信片', 30, 'k', '💠', null, '換個角度就變一張圖的明信片。'], ['poster', '研究海報', 40, 'd', '📜', 'board', '可以貼在牆上的研究海報複製品。']],
      stalls: [{ k: 'shop', kind: 'shop', n: '博覽會紀念品', art: '🏅', sub: '徽章、機器人模型、全息明信片' },
        { k: 'code', kind: 'mini', n: '程式謎題挑戰', art: '💻', mini: 'tech', mode: 'code', fee: 20, min: 25, prize: ['程式挑戰完成章', '在博覽會解完程式謎題拿到的章。'] },
        { k: 'robot', kind: 'mini', n: '機器人工作坊', art: '🦾', mini: 'tech', mode: 'robot', fee: 40, min: 30, prize: ['工作坊螺絲吊飾', '機器人工作坊剩下的紀念螺絲做成的吊飾。'] },
        { k: 'hall', kind: 'visit', n: '逛新產品展區', art: '📸', min: 30, mood: 5, photo: '科技博覽會展區', text: '一台透明外殼的機器在你面前把自己拆開又裝回去，旁邊的研究員笑著說它很愛表演。' },
        { k: 'quiz', kind: 'quiz', n: '科技問答', art: '❓', fee: 10 }],
      quiz: [['科技博覽會由哪一區主辦？', ['瀾核', '星港', '舊巷'], 0], ['博覽會期間，哪一種技能的經驗會增加？', ['程式', '園藝', '舞蹈'], 0], ['科技博覽會從哪一天開始？', ['9月1日', '9月20日', '10月20日'], 1]] },
    { id: 'halloween', n: '萬聖節', en: 'HALLOWEEN', art: '🎃', dists: ['green'], from: [10, 20], to: [10, 31], place: '地下灰線', play: '解謎及主題裝飾', tone: 'night',
      desc: '灰線的舊街掛滿南瓜燈，店家把謎題藏在櫥窗裡。這裡的萬聖節不嚇人，比較像一場全區一起玩的解謎遊戲。',
      deco: ['南瓜燈', '🎃', 'lamp'], eff: [['crowd', 1.3, { dist: 'green' }, '灰線人潮 +30%'], ['xp', 1.1, { skill: 'craft' }, '手作經驗 +10%']],
      keep: ['南瓜夜城紀念鑰匙', '集滿萬聖節的印章換到的黃銅鑰匙，打不開任何門，但很好看。'],
      goods: [['lamp', '南瓜燈', 60, 'd', '🎃', 'lamp', '刻著笑臉的南瓜燈。'], ['ghost', '幽靈玩偶', 110, 'k', '👻', null, '軟軟的白色幽靈玩偶，表情有點呆。'], ['candy', '糖果桶', 45, 'f', '🍬', { mood: 6, food: 4, min: 3 }, '一小桶綜合糖果。'],
        ['light', '裝飾燈', 50, 'd', '💡', 'lamp', '橘紫相間的串燈。'], ['invite', '神秘邀請函', 30, 'k', '✉️', null, '封蠟上蓋著南瓜的邀請函，裡面是一道謎題。'], ['cape', '幻想斗篷', 220, 'k', '🧥', null, '主題服裝：深紫色的斗篷。']],
      stalls: [{ k: 'shop', kind: 'shop', n: '南瓜夜市', art: '🎃', sub: '南瓜燈、幽靈玩偶、糖果桶、斗篷' },
        { k: 'cipher', kind: 'mini', n: '櫥窗密碼盤', art: '🔐', mini: 'mystery', mode: 'cipher', fee: 20, min: 25, prize: ['櫥窗謎題解答卡', '解開櫥窗密碼盤拿到的解答卡。'] },
        { k: 'maze', kind: 'mini', n: '南瓜迷宮', art: '🌀', mini: 'mystery', mode: 'maze', fee: 20, min: 25, prize: ['南瓜迷宮出口票根', '走出南瓜迷宮時撕下來的票根。'] },
        { k: 'street', kind: 'visit', n: '逛南瓜燈街', art: '📸', min: 30, mood: 6, photo: '灰線南瓜燈街', text: '上百盞南瓜燈的光在石板路上晃。有個小孩舉著糖果桶跑過去，披風拖在地上。' },
        { k: 'quiz', kind: 'quiz', n: '南瓜謎語', art: '❓', fee: 10 }],
      quiz: [['萬聖節的主會場在哪裡？', ['地下灰線', '海堤', '霓虹中心'], 0], ['萬聖節期間灰線的人潮會怎麼變？', ['+30%', '−30%', '不變'], 0], ['萬聖節到哪一天結束？', ['10月25日', '10月31日', '11月5日'], 1]] },
    { id: 'xmas', n: '聖誕節', en: 'CHRISTMAS', art: '🎄', dists: [], from: [12, 1], to: [12, 26], place: '全城', play: '聖誕樹、雪景、禮物', tone: 'snow',
      desc: '十二月一到，全城的店都換上聖誕裝飾，霓虹中心立起一棵大聖誕樹，市集開到深夜。買幾樣裝飾回家、做一份甜點、寫一張卡片。',
      deco: ['聖誕花環', '🎄', 'sign'], eff: [['crowd', 1.2, {}, '全城人潮 +20%'], ['xp', 1.1, { skill: 'cook' }, '料理經驗 +10%']],
      keep: ['聖誕節紀念雪花球', '集滿聖誕節的印章換到的雪花球，裡面是縮小的新霓市。'],
      goods: [['tree', '聖誕樹', 320, 'd', '🎄', 'tree', '一人高的聖誕樹，可以布置在家裡。'], ['ball', '彩球', 25, 'd', '🔴', 'misc', '掛在樹上的玻璃彩球，布置時可以選顏色。'], ['lights', '聖誕燈串', 60, 'd', '✨', 'lamp', '會慢慢變色的燈串。'],
        ['star', '星星樹頂飾品', 45, 'd', '⭐', 'misc', '放在樹頂的金色星星。'], ['flake', '雪花吊飾', 20, 'd', '❄️', 'misc', '紙雕的雪花。'], ['sock', '聖誕襪', 35, 'd', '🧦', 'misc', '可以放小禮物的聖誕襪。'],
        ['gift', '禮物盒', 40, 'g', '🎁', null, '包好的禮物盒，可以送人。'], ['card', '聖誕卡片', 15, 'k', '💌', null, '印著雪景的聖誕卡。'], ['wreath', '聖誕花環', 80, 'd', '🎄', 'sign', '松枝和紅果編的花環。'],
        ['deer', '馴鹿玩偶', 130, 'k', '🦌', null, '圍著紅圍巾的馴鹿玩偶。'], ['globe', '水晶雪花球', 150, 'd', '🔮', 'toy', '搖一搖就下雪。'], ['box', '冬季音樂盒', 180, 'd', '🎶', 'toy', '轉一轉發條會有一小段節慶旋律。'],
        ['cocoa', '熱可可', 30, 'f', '☕', { food: 6, mood: 6, en: 3, min: 5 }, '上面浮著棉花糖的熱可可。'], ['ginger', '薑餅人', 25, 'f', '🍪', { food: 8, mood: 5, min: 3 }, '糖霜畫著笑臉的薑餅人。']],
      stalls: [{ k: 'shop', kind: 'shop', n: '聖誕市集', art: '🎄', sub: '聖誕樹、彩球、燈串、襪子、禮物盒、卡片' },
        { k: 'tree', kind: 'visit', n: '城市中心大型聖誕樹', art: '🎄', min: 25, mood: 6, photo: '霓虹中心的大聖誕樹', text: '大聖誕樹有四層樓高。你把一顆彩球交給工作人員，看著它被掛到很高的地方。', pick: { n: '你掛上去的彩球', opts: [['red', '紅色'], ['gold', '金色'], ['silver', '銀色'], ['blue', '藍色']] } },
        { k: 'ginger', kind: 'mini', n: '薑餅屋工作台', art: '🏠', mini: 'cook', mode: 'ginger', fee: 40, min: 30, make: true, prize: ['薑餅屋小旗', '做完薑餅屋插在屋頂上的小旗子。'] },
        { k: 'cocoa', kind: 'mini', n: '熱可可機', art: '☕', mini: 'cafe', mode: 'cocoa', fee: 25, min: 15, make: true, prize: ['熱可可攪拌棒', '熱可可機旁邊拿的紀念攪拌棒。'] },
        { k: 'card', kind: 'write', n: '寫聖誕卡', art: '💌', fee: 15, item: '聖誕卡', make: true, say: '選一句話、一個圖案，寫一張聖誕卡。' },
        { k: 'advent', kind: 'advent', n: '聖誕倒數日曆', art: '🗓️' },
        { k: 'quiz', kind: 'quiz', n: '聖誕問答', art: '❓', fee: 10 },
        { k: 'ring', kind: 'mini', n: '雪球套圈圈', art: '⛄', mini: 'arcade', mode: 'ring', fee: 30, min: 15, prize: ['迷你雪人擺飾', '在雪球套圈圈攤拿到的小雪人。'] }],
      wish: ['聖誕快樂，新的一年也請多指教', '謝謝你這一年的照顧', '希望你每天都睡得暖暖的', '明年也一起去看大聖誕樹', '辛苦了，好好休息幾天', '祝你收到喜歡的禮物'],
      quiz: [['聖誕節在遊戲日曆的哪一段？', ['12月1日到12月26日', '12月24日到12月25日', '11月1日到12月31日'], 0], ['大聖誕樹立在哪一區？', ['霓虹中心', '灰線', '瀾核'], 0], ['聖誕倒數日曆每天可以開幾格？', ['一格，只能開當天的', '想開幾格都可以', '三格'], 0]] },
    { id: 'nye', n: '跨年活動', en: 'COUNTDOWN NIGHT', art: '🎇', dists: ['core'], from: [12, 31], to: [12, 31], place: '霓虹中心', play: '倒數及全息演出', tone: 'neon',
      desc: '一年的最後一天。霓虹中心的倒數屏從早上就亮著，入夜之後整面大樓都是全息演出。',
      deco: ['跨年倒數屏', '🎇', 'screen'], eff: [['crowd', 1.5, { dist: 'core' }, '霓虹中心人潮 +50%']],
      keep: ['跨年倒數紀念票', '在跨年活動集滿印章換到的紀念票，上面印著這一年的年份。'],
      goods: [['band', '倒數紀念手環', 40, 'k', '🎗️', null, '會發光的紀念手環。'], ['stick', '跨年螢光棒', 30, 'k', '🪄', null, '倒數的時候大家一起舉起來。'], ['clock', '跨年電子時鐘', 140, 'd', '⏰', 'screen', '桌上型的倒數時鐘，可以擺在家裡。'],
        ['bag', '新年福袋', 99, 'b', '🧧', { 'nfest.nye.band': 1, 'nfest.nye.stick': 2, 'nfest.newyear.card': 1 }, '內容固定的福袋：倒數紀念手環 1、跨年螢光棒 2、新年卡片 1。']],
      stalls: [{ k: 'shop', kind: 'shop', n: '跨年周邊', art: '🎗️', sub: '手環、螢光棒、倒數時鐘、福袋' },
        { k: 'count', kind: 'visit', n: '倒數與全息演出', art: '🎇', min: 40, mood: 8, photo: '霓虹中心跨年倒數', hours: [20, 24], text: '倒數屏上的數字一格一格變小。最後十秒，整個廣場一起喊，光從大樓頂端一路灑下來。' },
        { k: 'hope', kind: 'write', n: '寫下新年新希望', art: '📝', fee: 0, item: '新年新希望', say: '把明年想做的一件事寫下來，投進時光信箱。' },
        { k: 'quiz', kind: 'quiz', n: '年度回顧問答', art: '❓', fee: 10 },
        { k: 'tap', kind: 'mini', n: '全息節拍舞台', art: '🎵', mini: 'rhythm', mode: 'tap', fee: 30, min: 20, prize: ['全息舞台光片', '全息節拍舞台發的紀念光片。'] }],
      wish: ['明年想學會一樣新東西', '想存到搬家的錢', '要更常跟朋友見面', '把想做的作品做完', '多去沒去過的地方走走', '對自己好一點'],
      quiz: [['跨年活動在哪一區舉辦？', ['霓虹中心', '海堤', '舊巷'], 0], ['跨年活動在哪一天？', ['12月31日', '12月25日', '1月1日'], 0], ['倒數與全息演出幾點之後才開始？', ['20:00', '06:00', '12:00'], 0]] }
  ];
  var FBY = {};
  FEST.forEach(function (f, i) { f.ix = i; FBY[f.id] = f; });

  // ================= 四季（規格 20、24 節） =================
  var SEASONS = [
    { id: 'springfair', sk: 'spring', n: '春季', title: '櫻色都市', art: '🌸', tone: 'day', acts: ['櫻花祭', '花卉展覽', '春日市集', '校園開學', '春季攝影比賽', '植物種植活動'], items: ['櫻花盆栽', '春季服裝', '花卉明信片', '春日限定甜點'],
      desc: '賞花、開學、春日市集。街上的樹換了顏色，大家把厚外套收進衣櫃。', keep: ['春日紀念印章', '集滿春日市集的印章換到的印章，刻著一朵櫻花。'],
      goods: [['coat', '春日薄外套', 240, 'k', '🧥', null, '春季服裝：淺色的薄外套。'], ['post', '春日明信片', 15, 'k', '🌷', null, '畫著春天街景的明信片。'], ['sweet', '春日草莓大福', 30, 'f', '🍓', { food: 8, mood: 5, min: 4 }, '春日限定甜點。'], ['kite', '春日風箏', 60, 'k', '🪁', null, '可以帶去公園放的風箏。'], ['seed', '春季花種組', 45, 'k', '🌱', null, '三種春天播種的花種。']],
      stalls: [{ k: 'shop', kind: 'shop', n: '春日市集', art: '🌷', sub: '春季服裝、明信片、草莓大福、風箏' },
        { k: 'walk', kind: 'visit', n: '春日散步', art: '📸', min: 25, mood: 5, photo: '春日的街道', text: '行道樹冒出新葉，轉角的花店把水桶擺到門口。你走得比平常慢一點。' },
        { k: 'pot', kind: 'mini', n: '植物種植活動', art: '🪴', mini: 'garden', mode: 'pot', fee: 20, min: 25, prize: ['春季小花盆', '植物種植活動送的陶土小花盆。'] }] },
    { id: 'summerfair', sk: 'summer', n: '夏季', title: '盛夏光譜', art: '🌻', tone: 'day', acts: ['夏日祭典', '海濱煙火', '水上活動', '音樂節', '夜間市集', '夏季攝影比賽'], items: ['夏日家具', '祭典服裝', '煙火紀念品', '夏日飲品食譜'],
      desc: '煙火、海濱活動、夏日祭典。白天很長，夜市開得更晚。', keep: ['盛夏紀念印章', '集滿夜間市集的印章換到的印章，刻著一朵煙火。'],
      goods: [['chair', '竹編涼椅', 260, 'd', '🪑', 'chair', '夏日家具：坐起來涼涼的竹編椅。'], ['jinbei', '夏日甚平', 220, 'k', '👘', null, '祭典服裝：寬鬆的甚平。'], ['spark', '仙女棒組', 30, 'k', '🎇', null, '煙火紀念品：一組十支的仙女棒。'], ['recipe', '夏日飲品食譜', 60, 'k', '📒', null, '五種夏天冰飲的作法。'], ['soda', '彈珠汽水', 20, 'f', '🥤', { food: 3, mood: 4, en: 2, min: 3 }, '瓶口卡著一顆彈珠的汽水。']],
      stalls: [{ k: 'shop', kind: 'shop', n: '夜間市集', art: '🏮', sub: '涼椅、甚平、仙女棒、彈珠汽水' },
        { k: 'walk', kind: 'visit', n: '逛夜間市集', art: '📸', min: 25, mood: 5, photo: '夏夜市集', hours: [17, 24], text: '攤位的燈泡一顆接一顆亮起來，空氣裡是烤玉米和糖漿的味道。' },
        { k: 'juice', kind: 'mini', n: '冰飲調製攤', art: '🧃', mini: 'cafe', mode: 'juice', fee: 25, min: 15, prize: ['冰飲攤紀念杯墊', '自己調完一杯冰飲拿到的杯墊。'] }] },
    { id: 'autumnfair', sk: 'autumn', n: '秋季', title: '南瓜夜城', art: '🍁', tone: 'dusk', acts: ['萬聖節', '校園文化祭', '南瓜展', '秋季藝術節', '主題遊樂園', '化妝舞會'], items: ['南瓜家具', '萬聖節服裝', '特別裝飾', '限定收藏品'],
      desc: '萬聖節、文化祭、藝術展。天黑得早了，路燈下的落葉是橘色的。', keep: ['秋日紀念印章', '集滿秋日市集的印章換到的印章，刻著一片楓葉。'],
      goods: [['seat', '南瓜抱枕椅', 240, 'd', '🎃', 'chair', '南瓜家具：圓滾滾的抱枕椅。'], ['book', '秋葉收藏冊', 50, 'k', '📔', null, '夾著壓平落葉的收藏冊。'], ['frame', '楓葉相框', 50, 'd', '🖼️', 'board', '邊框是楓葉形狀的相框。'], ['wreath', '秋日乾燥花圈', 70, 'd', '🍂', 'sign', '特別裝飾：乾燥花和麥穗編的花圈。'], ['pie', '南瓜派', 35, 'f', '🥧', { food: 12, mood: 5, min: 5 }, '剛出爐的南瓜派。']],
      stalls: [{ k: 'shop', kind: 'shop', n: '秋日市集', art: '🍁', sub: '南瓜抱枕椅、秋葉收藏冊、楓葉相框、南瓜派' },
        { k: 'walk', kind: 'visit', n: '賞楓步道', art: '📸', min: 25, mood: 5, photo: '秋天的賞楓步道', text: '踩在落葉上有沙沙的聲音。前面有人蹲下來挑了一片最紅的夾進書裡。' },
        { k: 'art', kind: 'mini', n: '秋季藝術節寫生', art: '🎨', mini: 'paint', mode: 'free', fee: 20, min: 30, prize: ['藝術節寫生參加章', '在秋季藝術節完成寫生拿到的章。'] }] },
    { id: 'winterfair', sk: 'winter', n: '冬季', title: '雪夜霓虹', art: '❄️', tone: 'snow', acts: ['聖誕市集', '聖誕燈飾', '冬季音樂會', '跨年活動', '新年市集', '冬季攝影展'], items: ['聖誕樹', '冬季家具', '節日服裝', '聖誕甜點食譜', '新年紀念品'],
      desc: '聖誕樹、冬日市集、跨年活動。霓虹燈在冷空氣裡看起來特別清楚。', keep: ['雪夜紀念印章', '集滿冬日市集的印章換到的印章，刻著一片雪花。'],
      goods: [['table', '暖桌', 320, 'd', '🛋️', 'table', '冬季家具：鋪著厚被子的暖桌。'], ['sweater', '冬季毛衣', 240, 'k', '🧶', null, '節日服裝：織著雪花圖案的毛衣。'], ['recipe', '聖誕甜點食譜', 60, 'k', '📒', null, '薑餅、樹幹蛋糕和熱可可的作法。'], ['coin', '新年紀念幣', 50, 'k', '🪙', null, '新年紀念品：刻著年份的紀念幣。'], ['soup', '熱紅豆湯', 25, 'f', '🥣', { food: 10, mood: 5, en: 2, min: 5 }, '冬天街邊的熱紅豆湯。']],
      stalls: [{ k: 'shop', kind: 'shop', n: '冬日市集', art: '⛄', sub: '暖桌、毛衣、甜點食譜、熱紅豆湯' },
        { k: 'snowman', kind: 'visit', n: '堆雪人', art: '⛄', min: 30, mood: 6, photo: '自己堆的雪人', text: '你把兩顆雪球疊起來，替它選了一個樣子。路過的人停下來幫你扶了一下頭。', pick: { n: '雪人的造型', opts: [['scarf', '紅圍巾'], ['hat', '毛線帽'], ['bucket', '水桶帽'], ['star', '星星鈕扣']] } },
        { k: 'cocoa', kind: 'mini', n: '冬日熱可可攤', art: '☕', mini: 'cafe', mode: 'cocoa', fee: 25, min: 15, prize: ['冬日市集馬克杯卡', '冬日熱可可攤的集點小卡。'] }] }
  ];
  // 季節市集的代號（springfair…）跟節慶的代號分開：夏日音樂節的代號就叫 summer。sk 是日曆上的季節名稱
  var SBY = {}, SFAIR = {};
  SEASONS.forEach(function (s, i) { s.ix = i; s.season = true; s.dists = []; s.en = s.sk.toUpperCase() + ' MARKET'; s.place = '全城'; s.play = s.acts.slice(0, 3).join('、'); s.eff = []; SBY[s.sk] = s; SFAIR[s.id] = s; });

  // 問答題庫（全部是這個遊戲裡查得到的事實）
  var QUIZ = [
    ['新霓市的日曆，第 1 天是幾月幾日？', ['1月1日', '4月7日', '9月1日'], 1], ['霓幣（NC）可以換成真實的錢嗎？', ['可以', '不行，只在遊戲裡使用', '節慶期間可以'], 1],
    ['六個區裡，哪一區的物價倍率最高？', ['霓虹中心', '舊巷', '海堤'], 0], ['哪一區的物價倍率最低？', ['星港', '瀾核', '灰線'], 2],
    ['一天的行程最晚可以排到幾點？', ['22:00', '24:00', '隔天 06:00'], 1], ['遊戲裡的日期怎麼前進？', ['睡覺之後才到隔天', '每過一小時現實時間', '每次重新整理'], 0],
    ['新霓市一年有幾個全城節慶？', ['四個', '八個', '十二個'], 2], ['新霓日報每天大約有幾則新聞？', ['3 則', '8 到 12 則', '30 則以上'], 1],
    ['灰線舊車站月台的時鐘停在幾點？', ['07:07', '12:00', '23:59'], 0], ['遊戲日曆的一年有幾天？', ['360 天', '365 天', '400 天'], 1],
    ['遊戲日曆的春季是哪幾個月？', ['1 到 3 月', '3 到 5 月', '5 到 7 月'], 1], ['行事曆的提醒是照什麼時間？', ['遊戲裡的時間', '裝置的時間', '隨機'], 0],
    ['新聞上的「世界事件」過了期限會怎樣？', ['影響結束，數值回到平常', '永遠有效', '變成兩倍'], 0], ['下雷雨的日子，城裡的人潮會怎麼變？', ['變少', '變多', '不變'], 0],
    ['新霓市有幾個行政區？', ['四個', '六個', '九個'], 1], ['節慶攤位的福袋內容是？', ['固定、先公開', '隨機', '看運氣'], 0]
  ];

  // ================= 純規則（NeonNews.R；Node 規則測試直接呼叫） =================
  var R = { FEST: FEST, SEASONS: SEASONS, QUIZ: QUIZ, DN: DN };

  // ---- 日曆 ----
  R.md = function (day) { var c = W.cal(day); return c.m + '月' + c.d + '日'; };
  R.mdw = function (day) { var c = W.cal(day); return c.m + '月' + c.d + '日 ' + c.wdName; };
  R.wd = function (day) { return ((day % 7) + 7) % 7; };
  R.mlen = function (m) { return W.cal.MLEN[m - 1]; };
  R.seasonOf = function (day) { return SBY[W.cal(day).season]; };
  // 'HH:MM' 或分鐘數 → 0–1439 的整數；不是時間就回傳 -1（整天的事項）
  R.parseHm = function (v) {
    if (typeof v === 'number' && isFinite(v)) return v >= 0 && v < 1440 ? Math.floor(v) : -1;
    var m = /^(\d{1,2}):(\d{2})$/.exec(String(v == null ? '' : v).trim());
    if (!m) return -1;
    var h = Number(m[1]), mi = Number(m[2]);
    return h >= 0 && h < 24 && mi >= 0 && mi < 60 ? h * 60 + mi : -1;
  };

  // ---- 節慶 ----
  R.fest = function (id) { return FBY[id] || SFAIR[id] || null; };
  // 這個節慶在第 y 年的第一天與最後一天（第幾天）
  R.festRange = function (f, y) { return [W.cal.of(y, f.from[0], f.from[1]), W.cal.of(y, f.to[0], f.to[1])]; };
  R.festLen = function (f) { var r = R.festRange(f, 2); return r[1] - r[0] + 1; };
  // 這一天進行中的節慶代號
  R.festOn = function (day) {
    var c = W.cal(day), md = c.m * 100 + c.d, out = [];
    FEST.forEach(function (f) { if (md >= f.from[0] * 100 + f.from[1] && md <= f.to[0] * 100 + f.to[1]) out.push(f.id); });
    return out;
  };
  // 這個節慶下一次開始是第幾天（今天正在進行就回傳這一次的第一天）
  R.festStart = function (f, day) {
    var y = W.cal(day).y, r = R.festRange(f, y);
    if (day > r[1]) r = R.festRange(f, y + 1);
    return r[0];
  };
  // { on, start, end, nth（第幾天）, len, in（還有幾天開始；進行中是 0）, left（還剩幾天，含今天）, key（'xmas.2'：節慶＋年份，進度用） }
  R.festState = function (id, day) {
    var f = FBY[id]; if (!f) return null;
    var st = R.festStart(f, day), len = R.festLen(f), end = st + len - 1, on = day >= st && day <= end;
    return { id: id, on: on, start: st, end: end, len: len, nth: on ? day - st + 1 : 0, 'in': on ? 0 : st - day, left: on ? end - day + 1 : 0, key: id + '.' + W.cal(Math.max(1, st)).y };
  };
  // 還沒開始的節慶裡最近的一個：{ id, day, in }
  R.festNext = function (day) {
    var best = null;
    FEST.forEach(function (f) { var s = R.festState(f.id, day); if (s.on) return; if (!best || s.start < best.day) best = { id: f.id, day: s.start, 'in': s['in'] }; });
    return best;
  };
  // 季節市集的進度鍵：'springfair.1'（市集代號＋年份；冬季跨年，1、2 月算前一年的冬天）
  R.seasonKey = function (day) { var c = W.cal(day), y = c.season === 'winter' && c.m <= 2 ? c.y - 1 : c.y; return SBY[c.season].id + '.' + y; };
  R.stampNeed = function (f) { if (f.season) return 4; return R.festLen(f) <= 1 ? 3 : 5; };
  R.itemId = function (f, key) { return 'nfest.' + f.id + '.' + key; };
  R.collId = function (f, key) { return 'fest.' + f.id + '.' + key; };
  R.goods = function (f) { return (f.goods || []).map(function (g) { return { key: g[0], id: R.itemId(f, g[0]), n: g[1], p: g[2], type: g[3], art: g[4], x: g[5], desc: g[6] || '' }; }); };
  R.stall = function (f, k) { var a = f.stalls || []; for (var i = 0; i < a.length; i++) if (a[i].k === k) return a[i]; return null; };
  // 每天的問答三題（節慶自己的題目優先，不夠再從共用題庫補）；同一天每次都一樣
  R.quizPick = function (f, day) {
    var r = W.rng('quiz.' + f.id + '.' + day), own = (f.quiz || []).slice(), pool = QUIZ.slice(), out = [];
    function take(a) { var i = Math.min(a.length - 1, Math.floor(r() * a.length)); return a.splice(i, 1)[0]; }
    if (own.length) out.push(take(own));
    if (own.length && r() < 0.6) out.push(take(own));
    while (out.length < 3 && pool.length) out.push(take(pool));
    return out;
  };
  // 聖誕倒數日曆：第 n 格（1–26）的內容。固定、公開；特別的幾格給圖鑑紀念（不是可以賣的東西）
  var ADVENT = ['把今天想吃的東西寫下來，然後真的去吃。', '給自己泡一杯熱的。', '傳一句「最近好嗎」給一位朋友。', '今天早點睡。', '把桌面整理乾淨。', '聽一首很久沒聽的歌。', '去看一眼大聖誕樹。', '把圍巾找出來。',
    '買一樣小裝飾放在門口。', '走一條沒走過的路回家。', '對今天幫你結帳的人說謝謝。', '做一樣甜的。', '拍一張今天的天空。', '把想感謝的人寫成名單。', '烤一片吐司，慢慢吃。', '換一條乾淨的床單。',
    '寫一張卡片。', '看一部溫暖的片。', '把舊衣服整理出來。', '去市集逛一圈。', '在窗邊坐十分鐘。', '替家裡的燈換個位置。', '把今年最喜歡的照片找出來。', '平安夜：今天什麼都不用趕。', '聖誕快樂。', '把裝飾留到新年也沒關係。'];
  var ADVENT_GIFT = { 6: ['倒數日曆・第 6 格的雪花貼紙', '聖誕倒數日曆第 6 格裡的貼紙。'], 12: ['倒數日曆・第 12 格的小鈴鐺', '聖誕倒數日曆第 12 格裡的小鈴鐺。'], 18: ['倒數日曆・第 18 格的紙星星', '聖誕倒數日曆第 18 格裡的紙星星。'], 24: ['倒數日曆・平安夜的蠟燭', '聖誕倒數日曆第 24 格裡的小蠟燭。'] };
  R.advent = function (n) { n = Math.floor(n); if (!(n >= 1 && n <= ADVENT.length)) return null; return { n: n, text: ADVENT[n - 1], gift: ADVENT_GIFT[n] || null }; };
  // 聖誕節完整流程（規格 15.2）與一般節慶的活動清單；p 是這個節慶今年的進度，on 是節慶是不是進行中
  R.steps = function (f, p, on, placed) {
    p = p || {}; var d = p.d || {}, any = function (kind) { return (f.stalls || []).some(function (s) { return s.kind === kind && d[s.k]; }); };
    var play = any('mini') || any('quiz'), made = (f.stalls || []).some(function (s) { return s.make && d[s.k]; });
    if (f.id === 'xmas') return [
      ['節慶公告發布', !!p.ann || on], ['商店換上限定裝飾', on || !!p.seen], ['城市中心大型聖誕樹出現', !!d.tree], ['聖誕市集開放', !!p.seen], ['購買裝飾品', (p.buy | 0) > 0],
      ['布置自己的住宅', !!placed || !!p.home], ['製作甜品及禮物', made], ['參加城市活動', play], ['收集紀念品', !!p.rd], ['節慶相冊保存', (p.ph | 0) > 0]];
    return [['到會場逛逛', !!p.seen], ['買一樣限定商品', (p.buy | 0) > 0], ['參加一項活動', play || any('write')], ['打卡拍照', (p.ph | 0) > 0], ['集滿印章換紀念品', !!p.rd]];
  };

  // ---- 天氣（跟本體同一個算法：W.rng('wx' + 第幾天)，第 1 天固定是晴） ----
  var WX = [['clear', '晴', 35, '☀️', '曬曬太陽吧'], ['rain', '雨', 22, '🌧️', '出門記得帶傘'], ['fog', '霧', 14, '🌫️', '海堤那邊能見度很低'], ['storm', '雷雨', 9, '⛈️', '別待在空曠的地方'], ['neon', '霓虹夜', 20, '🌃', '很適合去看夜景']];
  var WXBY = {}; WX.forEach(function (w) { WXBY[w[0]] = w; });
  var WXCROWD = { clear: 1, rain: 0.9, fog: 0.95, storm: 0.8, neon: 1.08 };
  var TEMP = [6, 8, 13, 18, 22, 26, 29, 29, 25, 20, 14, 8];   // 各月均溫
  R.WX = WX;
  R.wxOf = function (day) {
    day = Math.max(1, Math.floor(day) || 1);
    if (day === 1) return 'clear';
    var t = W.rng('wx' + day)() * 100, acc = 0, out = 'clear';
    WX.forEach(function (w) { if (t >= acc) out = w[0]; acc += w[2]; });
    return out;
  };
  // 一天的天氣：{ day, k, n, art, tip, lo, hi, rain（降雨機率 %）, crowd（人潮修正）, snow, hot, note }；k 可以指定（今天用本體實際的天氣）
  R.wxInfo = function (day, k) {
    day = Math.max(1, Math.floor(day) || 1);
    var w = WXBY[k] || WXBY[R.wxOf(day)], c = W.cal(day), r = W.rng('wxt' + day);
    var mid = TEMP[c.m - 1] + Math.round((r() - 0.5) * 5) + (w[0] === 'clear' ? 1 : w[0] === 'rain' ? -2 : w[0] === 'storm' ? -3 : w[0] === 'fog' ? -1 : 0);
    var lo = mid - 3 - Math.floor(r() * 2), hi = mid + 3 + Math.floor(r() * 3);
    var rain = w[0] === 'clear' ? 5 + Math.floor(r() * 11) : w[0] === 'neon' ? 10 + Math.floor(r() * 11) : w[0] === 'fog' ? 20 + Math.floor(r() * 16) : w[0] === 'rain' ? 70 + Math.floor(r() * 21) : 85 + Math.floor(r() * 14);
    var snow = c.season === 'winter' && (w[0] === 'rain' || w[0] === 'storm') && lo <= 2, hot = c.season === 'summer' && w[0] === 'clear' && hi >= 33;
    var note = snow ? '氣溫接近零度，雨裡夾著雪花。' : hot ? '今天很熱，記得多喝水、找有冷氣的地方休息。' : w[0] === 'fog' ? '霧氣讓遠處的霓虹燈糊成一片。' : '';
    return { day: day, k: w[0], n: w[1], art: w[3], tip: w[4], lo: lo, hi: hi, rain: rain, crowd: WXCROWD[w[0]], snow: snow, hot: hot, note: note };
  };

  // ---- 各區之間走路的時間（跟本體同一個算法） ----
  var POS = { core: [320, 312], alley: [186, 352], academy: [262, 190], port: [446, 236], green: [288, 452], sea: [474, 398] };
  R.travelMin = function (a, b) {
    if (!POS[a] || !POS[b]) return 0;
    if (a === b) return 20;
    var dx = POS[a][0] - POS[b][0], dy = POS[a][1] - POS[b][1];
    return 30 + Math.round(Math.sqrt(dx * dx + dy * dy) / 12) * 5;
  };

  // ---- 世界事件 ----
  // 類股（給 NeonMoney 的 W.mod('sector', { id })；代號跟證券系統同一套：finance retail food tech ent media travel transit；名稱、別名也認得）
  var SECTORS = [['tech', '科技', ['technology', 'ai', '瀾核']], ['ent', '娛樂演藝', ['entertainment', '娛樂', '演藝', '音樂']], ['retail', '零售百貨', ['shop', 'mall', '零售', '百貨', '消費']], ['food', '餐飲', ['restaurant', 'cafe', '食品']],
    ['media', '文創設計', ['design', 'culture', '文創', '設計', '出版']], ['transit', '交通公用', ['transport', 'metro', '交通', '運輸']], ['finance', '金融', ['bank', '銀行']], ['travel', '觀光旅宿', ['tour', 'hotel', 'leisure', '觀光', '旅遊', '休閒']]];
  R.SECTORS = SECTORS;
  R.sectorKey = function (id) {
    id = String(id == null ? '' : id).toLowerCase();
    for (var i = 0; i < SECTORS.length; i++) { var s = SECTORS[i]; if (s[0] === id || s[1] === id || s[2].indexOf(id) >= 0) return s[0]; }
    return '';
  };
  var ICATS = ['食材', '麵包', '飲料', '零食', '日用品', '禮物', '便當熟食', '茶飲材料'];
  var XPSK = ['cook', 'paint', 'music', 'dance', 'act', 'code', 'biz', 'photo', 'lang', 'garden', 'design', 'craft'];
  // 各區的事件標題：[特賣, 人潮（地點, 標題, 內文）×2, 人潮減少, 薪資]
  var DEV = {
    core: { sale: ['霓虹國際百貨換季出清，周邊店家一起打折', '百貨把上一季的商品移到一樓，整個霓虹中心的店家跟著推出折扣。'], crowd: [['Sky Garden', 'Sky Garden 夜間燈光展登場', '空中花園換上新的燈光設計，傍晚之後特別熱鬧。'], ['霓光設計館', '霓光設計館新展開幕', '設計館換了新一檔展覽，周邊的咖啡店也排起了隊。']],
      quiet: ['中央車站部分路線進行維護', '部分通勤行程受到影響，今天進霓虹中心的人比平常少。'], wage: ['霓虹企業集團旺季趕件，加班津貼調高', '年度專案進入最後階段，霓虹中心各公司這幾天都有加給。'] },
    alley: { sale: ['舊巷市集舉辦手作文化祭，攤商同步優惠', '巷子裡多了手作攤位，原本的店家也跟著打折，整區都熱鬧起來。'], crowd: [['舊巷夜市', '舊巷夜市新一季攤位輪替', '夜市換了一批新攤位，老客人和新客人一起擠進來。'], ['薄荷咖啡館', '薄荷咖啡館一帶舉辦街頭市集', '咖啡館前的小路封街辦市集，附近的店都坐滿了。']],
      quiet: ['舊巷部分巷道鋪面整修', '幾條巷子暫時封起來施工，今天逛舊巷的人少了一些。'], wage: ['舊巷店家聯合徵人，時薪加給', '好幾家店同時缺人手，這幾天在舊巷打工的時薪都往上調。'] },
    academy: { sale: ['瀾核校園商店街開學特賣', '校園周邊的店家一起推出折扣，文具、點心和日用品都比平常便宜。'], crowd: [['全息設計中心', '全息設計中心舉辦學生作品展', '學生的全息作品擺滿了整個大廳，外面的訪客比平常多。'], ['新霓科技大學', '新霓科技大學校園開放日', '大學開放校園參觀，教室和實驗室都有導覽。']],
      quiet: ['瀾核園區進行年度安全演練', '園區部分出入口暫時管制，今天來瀾核的人比較少。'], wage: ['瀾核科技公布新一輪人才招募計畫', '瀾核的公司同步開出加給，這幾天在瀾核工作的薪資往上調。'] },
    port: { sale: ['星港商圈演出季聯合優惠', '配合演出季，星港的店家憑票根就能打折，沒有票根的折扣也照給。'], crowd: [['星港劇院', '星港劇院新檔期首演', '新戲首演，劇院前的廣場從下午就開始排隊。'], ['星港演唱會場', '星港演唱會場加開場次', '加開的場次吸引了不少外區的觀眾，周邊的店家都很忙。']],
      quiet: ['星港主舞台進行設備檢修', '主舞台暫停使用，今天星港的遊客比平常少。'], wage: ['星港演出季後台人手吃緊', '演出一場接一場，星港這幾天的工作都有加給。'] },
    green: { sale: ['灰線舊貨街深夜特賣', '舊貨街的店家說好一起清庫存，整個灰線的東西都比平常便宜。'], crowd: [['舊時光遊戲廳', '舊時光遊戲廳舉辦懷舊街機大賽', '街機大賽吸引了各區的玩家，遊戲廳外面站滿了看比賽的人。'], ['無名書庫', '無名書庫夜間朗讀會', '書庫點起檯燈辦朗讀會，來聽的人把樓梯都坐滿了。']],
      quiet: ['灰線地下通道例行檢修', '幾條通道暫時關閉，今天走進灰線的人少了一些。'], wage: ['灰線夜班人手不足，夜間津貼調高', '願意上晚班的人不多，灰線這幾天的工作都有加給。'] },
    sea: { sale: ['浪花文創市集週末市集日，海堤店家同步優惠', '市集日把人潮帶到海邊，海堤的店家也一起推出折扣。'], crowd: [['浪花文創市集', '海堤濱海全新數位藝術館正式開幕', '市民可前往參觀限時展覽，周邊商店將推出紀念商品。'], ['新霓水族館', '新霓水族館夜間開放', '水族館延長到晚上，藍色的燈光下擠滿了來看水母的人。']],
      quiet: ['海堤步道部分路段養護', '步道有幾段暫時封閉，今天到海堤散步的人比較少。'], wage: ['海堤度假旺季，服務業加給', '訂房滿了，海堤這幾天的工作都有加給。'] }
  };
  var SECNEWS = {
    tech: [['瀾核發表新一代仿生感測技術', '研究成果比預期早公開，市場對科技公司的看法轉好。'], ['科技公司研發進度延後', '一項受矚目的產品宣布延期，科技類股跟著回檔。']],
    ent: [['星港演出季票房優於預期', '好幾場演出提前售完，娛樂公司的營收被看好。'], ['大型演出因設備問題延期', '延期的消息讓娛樂類股承受壓力。']],
    retail: [['百貨業者公布亮眼的來客數', '換季買氣比去年同期好，零售類股受到帶動。'], ['零售通路庫存偏高', '通路商表示庫存去化比預期慢，零售類股走弱。']],
    food: [['連鎖餐飲推出的新菜單大受歡迎', '新菜單帶動來客，餐飲類股表現突出。'], ['食材成本上升壓縮餐飲獲利', '業者表示成本壓力變大，餐飲類股回落。']],
    media: [['全息展演接到新一季的展館合作', '好幾座展館同時換檔，文創設計公司的案量被看好。'], ['文創展覽的參觀人次不如預期', '新展的人次比上一檔少，文創設計類股回檔。']],
    transit: [['地鐵運量創下新高', '通勤和觀光人次同步成長，交通類股上揚。'], ['交通業者維護支出增加', '年度維護費用高於預期，交通類股小幅下跌。']],
    finance: [['銀行業公布穩健的季度報告', '存放款都有成長，金融類股獲得支撐。'], ['金融業提高風險準備', '業者保守看待下一季，金融類股走低。']],
    travel: [['海堤訂房率攀升', '度假酒店的訂房比去年同期多，觀光類股受到帶動。'], ['連日天氣不穩影響出遊意願', '業者表示臨時取消的訂單變多，觀光類股回檔。']]
  };
  function evNum(r, a, b) { return Math.round((a + r() * (b - a)) * 100) / 100; }
  // 這一天有沒有節慶的全城或分區折扣（有的話當天不會出現「擴大收購」）
  R.festDiscount = function (day) { return R.festOn(day).some(function (id) { return FBY[id].eff.some(function (e) { return e[0] === 'price' && e[1] < 1; }); }); };
  // 這一天「開始」的世界事件（1–3 則；同一天每次都一樣）
  // 事件：{ id, t, day, dur（天數；0＝之後不會自動回復）, until, key, mult, dist, near, cat, skill, sec, kind（報紙分類）, title, body, eff }
  var evStartMemo = {};
  R.eventsStart = function (day) {
    day = Math.max(1, Math.floor(day) || 1);
    if (evStartMemo[day]) return evStartMemo[day];
    var r = W.rng('nev' + day), n = 1 + (r() < 0.55 ? 1 : 0) + (r() < 0.2 ? 1 : 0), ph = day % 5, out = [], used = {};
    // 折扣只在 day % 5 是 1、2、3 的日子開始、最多兩天；「擴大收購」只在 day % 5 是 0 的日子、只有一天：兩種不會同一天生效
    var pool = ['crowd', 'crowd', 'wage', 'sector', 'sector', 'xp', 'quiet', 'rise', 'fans'];
    if (ph >= 1 && ph <= 3) pool.push('sale', 'sale', 'sale', 'catsale', 'catsale');
    if (ph === 0 && !R.festDiscount(day)) pool.push('sell', 'sell');
    for (var guard = 0; out.length < n && guard < 40; guard++) {
      var t = pickR(pool, r); if (used[t]) continue;
      used[t] = 1;
      var e = { id: 'e' + day + '.' + out.length, t: t, day: day, dur: 1, key: '', mult: 1 }, dk = pickR(DKEYS, r), D = DEV[dk], x;
      if (t === 'sale') { e.key = 'price'; e.dist = dk; e.mult = evNum(r, 0.85, 0.92); e.dur = ph === 3 ? 1 : 1 + Math.floor(r() * 2); e.kind = '經濟'; e.title = D.sale[0]; e.body = D.sale[1]; }
      else if (t === 'catsale') { e.key = 'price'; e.cat = pickR(ICATS, r); e.mult = evNum(r, 0.85, 0.9); e.dur = 1; e.kind = '經濟'; e.title = '「' + e.cat + '」類商品今日特價'; e.body = '供應商到貨量比預期多，各區的店家今天都把「' + e.cat + '」類的商品降價出清。'; }
      else if (t === 'rise') { e.key = 'price'; e.cat = pickR(ICATS, r); e.mult = evNum(r, 1.05, 1.1); e.dur = 2; e.kind = '經濟'; e.title = '「' + e.cat + '」類進貨成本上漲'; e.body = '原料和運費同時調漲，這兩天各區「' + e.cat + '」類商品的售價會高一點。'; }
      else if (t === 'crowd') { x = pickR(D.crowd, r); e.key = 'crowd'; e.dist = dk; e.near = x[0]; e.mult = evNum(r, 1.25, 1.5); e.dur = 2 + Math.floor(r() * 2); e.kind = '娛樂'; e.title = x[1]; e.body = x[2]; }
      else if (t === 'quiet') { e.key = 'crowd'; e.dist = dk; e.mult = 0.8; e.dur = 1; e.kind = '交通'; e.title = D.quiet[0]; e.body = D.quiet[1]; }
      else if (t === 'wage') { e.key = 'wage'; e.dist = dk; e.mult = evNum(r, 1.1, 1.2); e.dur = 1 + Math.floor(r() * 2); e.kind = '職業'; e.title = D.wage[0]; e.body = D.wage[1]; }
      else if (t === 'xp') { e.key = 'xp'; e.skill = pickR(XPSK, r); e.mult = 1.1; e.dur = 2; e.kind = '校園'; e.title = '城市學習週：' + SKN[e.skill] + '課程加開'; e.body = '社區和學校這兩天加開' + SKN[e.skill] + '的公開課，練習起來特別有感覺。'; }
      else if (t === 'fans') { e.key = 'fans'; e.mult = 1.1; e.dur = 1 + Math.floor(r() * 2); e.kind = '娛樂'; e.title = '音樂串流平台首頁改版，新人更容易被看見'; e.body = '平台把新人的作品放到更前面，這幾天累積粉絲比平常快。'; }
      else if (t === 'sell') { e.key = 'sell'; e.mult = evNum(r, 1.05, 1.1); e.dur = 1; e.kind = '經濟'; e.title = '二手市集今日擴大收購'; e.body = '二手店聯合舉辦收購日，今天把東西賣給二手店的價錢比平常好一點。'; }
      else {
        // 類股：往上乘 u、往下除 u，往上的機率是 1 ÷ (1 + u)，期望值剛好不變（看新聞買賣沒有穩賺的方向）
        var sec = pickR(SECTORS, r), u = evNum(r, 1.02, 1.04), up = r() < 1 / (1 + u), sn = SECNEWS[sec[0]][up ? 0 : 1];
        e.key = 'sector'; e.sec = sec[0]; e.mult = up ? u : Math.round(10000 / u) / 10000; e.dur = 0; e.kind = '經濟'; e.title = sec[1] + '類股：' + sn[0]; e.body = sn[1];
      }
      e.until = e.dur ? day + e.dur - 1 : 0;
      e.eff = R.effText(e);
      out.push(e);
    }
    evStartMemo[day] = out;
    return out;
  };
  R.effText = function (e) {
    var p = pct(e.mult);
    if (e.key === 'price') return (e.dist ? DN[e.dist] + '全區商品' : '全城「' + e.cat + '」類商品') + '價格 ' + p;
    if (e.key === 'crowd') return (e.near ? e.near + '一帶' : DN[e.dist] + '全區') + '人潮 ' + p;
    if (e.key === 'wage') return '在' + DN[e.dist] + '工作的薪資 ' + p;
    if (e.key === 'xp') return SKN[e.skill] + '經驗 ' + p;
    if (e.key === 'fans') return '粉絲成長 ' + p;
    if (e.key === 'sell') return '賣給二手店的價錢 ' + p;
    if (e.key === 'sector') { var s = SECTORS.filter(function (x) { return x[0] === e.sec; })[0]; return (s ? s[1] : '') + '類股指數 ' + p; }
    return '';
  };
  R.untilText = function (e) { if (!e.dur) return '從這一天起，之後不會自動回復'; if (e.dur === 1) return '只有 ' + R.md(e.day) + ' 這一天'; return R.md(e.day) + ' 到 ' + R.md(e.until) + '（共 ' + e.dur + ' 天）'; };
  // 這一天生效中的事件（今天開始的＋前幾天開始還沒結束的；類股只算當天那一則）
  R.eventsOn = function (day) {
    day = Math.max(1, Math.floor(day) || 1);
    var out = [];
    for (var d = Math.max(1, day - 3); d <= day; d++) R.eventsStart(d).forEach(function (e) { if (e.dur ? e.until >= day : d === day) out.push(e); });
    return out;
  };
  // 類股指數：從第 1 天累乘到這一天（1＝沒有變動）
  var secMemo = { day: 0, v: {} };
  R.sectorIdx = function (sec, day) {
    sec = R.sectorKey(sec); day = Math.max(1, Math.floor(day) || 1);
    if (!sec) return 1;
    if (secMemo.day > day) secMemo = { day: 0, v: {} };   // 問比較早的日子：從頭再算一次
    for (var d = secMemo.day + 1; d <= day; d++) R.eventsStart(d).forEach(function (e) { if (e.key === 'sector') secMemo.v[e.sec] = (secMemo.v[e.sec] || 1) * e.mult; });
    secMemo.day = day;
    return clamp(secMemo.v[sec] || 1, 0.3, 3.3);
  };
  function evMatch(e, c) {
    if (e.key === 'price') { if (e.dist) return c.dist === e.dist; return !!e.cat && c.cat === e.cat; }
    if (e.key === 'crowd') { if (e.near) return Array.isArray(c.near) && c.near.indexOf(e.near) >= 0; return c.dist === e.dist; }
    if (e.key === 'wage') return c.dist === e.dist;
    if (e.key === 'xp') return c.skill === e.skill;
    return true;
  }
  function condOk(cond, c) { cond = cond || {}; if (cond.dist && c.dist !== cond.dist) return false; if (cond.skill && c.skill !== cond.skill) return false; return true; }
  // 某一天、某個修正值的總和（事件 × 節慶 × 天氣）。c：{ dist, near: [地點], cat, skill, id（類股） }；wx 不給就照預報
  // 自己先限制在 0.7–1.6（world.js 還會再把所有提供者的乘積限制在 0.25–4）
  R.modOf = function (day, key, c, wx) {
    c = c || {}; day = Math.max(1, Math.floor(day) || 1);
    if (key === 'sector') return R.sectorIdx(c.id != null ? c.id : c.sector, day);
    var m = 1, disc = false;
    R.eventsOn(day).forEach(function (e) { if (e.key !== key || e.key === 'sector') return; if (evMatch(e, c)) m *= e.mult; });
    R.festOn(day).forEach(function (id) { FBY[id].eff.forEach(function (x) { if (x[0] === 'price' && x[1] < 1) disc = true; if (x[0] === key && condOk(x[2], c)) m *= x[1]; }); });
    if (key === 'crowd') m *= WXCROWD[wx || R.wxOf(day)] || 1;
    if (key === 'sell' && disc && m > 1) m = 1;
    return Math.round(clamp(m, 0.7, 1.6) * 10000) / 10000;
  };
  // 這一天有沒有任何「價格變便宜」的修正（測試用：跟「擴大收購」不能同一天）
  R.anyDiscount = function (day) { return R.festDiscount(day) || R.eventsOn(day).some(function (e) { return e.key === 'price' && e.mult < 1; }); };

  // ---- 報紙 ----
  // 專欄（補到 8–12 則用；內容是這座城市本來就成立的事，或不會跟狀態衝突的生活小事）。{L} 會換成那一區的一個地點
  var COLS = [
    ['日常', '生活專欄：精力低的時候先休息', '精力掉到三成以下，做什麼都比較吃力。先睡一覺或吃點東西，隔天效率反而更好。'],
    ['日常', '讀者投書：{L}的早晨', '「每天早上經過{L}，都會看到同一位先生在門口掃地。今天他跟我說了早安。」'],
    ['日常', '生活專欄：背包裡的食物記得吃', '買回來的熟食和麵包放久了風味會變差，冰箱裡的東西記得先吃舊的。'],
    ['日常', '巷口觀察：{L}門口多了幾盆花', '附近的人說是有人從家裡搬來的，希望路過的人看了心情好一點。'],
    ['日常', '生活專欄：出門前看一眼天氣', '下雨和起霧的日子，戶外的地方人會比較少；想避開人潮可以挑這種時候。'],
    ['社交', '社區公告欄：{D}的鄰里交流日', '鄰居們約在巷口交換多出來的書和盆栽。認識新朋友最快的方法，就是先打招呼。'],
    ['社交', '人際專欄：好朋友是慢慢熟起來的', '常去同一家店、常遇到同一個人，多聊幾次，熟悉感就會一點一點累積。'],
    ['社交', '讀者投書：謝謝那位借我傘的人', '「那天在{L}門口躲雨，有人把傘塞給我就跑了。傘我一直帶著，想當面還給他。」'],
    ['社交', '社區公告欄：徵求一起晨跑的夥伴', '每週固定幾天早上在{L}前面集合，速度很慢，主要是聊天。'],
    ['職業', '職場專欄：連續工作不休息，績效不會更好', '排班之間留一點空檔，請假也沒有關係。好好休息的人，隔天做事比較穩。'],
    ['職業', '職場專欄：上班前先確認班表', '把班表記在行事曆，出門前會收到提醒，也看得到路上大概要多久。'],
    ['職業', '求職專欄：技能等級是最直接的履歷', '想做哪一行，就先把對應的技能練起來。面試時準備得越充分，機會越大。'],
    ['職業', '職場專欄：薪水是照實際工作的時數算的', '做了幾個小時就領幾個小時。旺季的加給會寫在新聞上，記得看期限。'],
    ['校園', '校園專欄：考前一週，圖書館的位子最搶手', '想安靜讀書可以早一點到。讀累了就出去走一走，效果比硬撐好。'],
    ['校園', '校園專欄：社團是認識同學最快的地方', '不用很厲害才能參加。每週去一次，慢慢就會有固定一起吃飯的人。'],
    ['校園', '校園專欄：{D}的自習空間整理', '除了圖書館，{L}附近也有安靜的角落適合讀書。'],
    ['校園', '進修專欄：成年之後再回學校', '白天工作、晚上上課的人比想像中多。照自己的步調來就好。'],
    ['經濟', '物價專欄：六個區的物價差很多', '同一樣東西，在霓虹中心買大約是舊巷的兩倍；灰線最便宜，但要多走一段路。'],
    ['經濟', '理財專欄：每一筆收支都在帳本裡', '霓幣的每一筆進出都有紀錄。月底翻一翻帳本，就知道錢花到哪裡去了。'],
    ['經濟', '物價專欄：特賣只在新聞寫的那幾天', '各區的特賣和漲價都有期限，報紙上會寫清楚到哪一天。過了就回到平常的價錢。'],
    ['經濟', '理財專欄：類股新聞當天就反映在價格上', '看到新聞的時候，價格已經變了，之後也不會自動彈回來。買賣之前先想清楚。'],
    ['經濟', '消費專欄：霓幣只在新霓市裡使用', '霓幣是城裡的生活貨幣，不能兌換成別的東西，也沒有任何抽獎。'],
    ['娛樂', '樂評專欄：在{L}附近聽見的街頭演出', '一把吉他、一個音箱，唱的是自己寫的歌。路過的人放慢了腳步。'],
    ['娛樂', '藝文專欄：{D}的小展覽', '{L}附近的牆上多了幾幅畫，沒有標價，只有作者的名字。'],
    ['娛樂', '娛樂專欄：自己做的作品也可以發行', '歌、畫、服裝設計，做出來之後都有地方可以發表。發行的消息會出現在這份報紙上。'],
    ['娛樂', '遊戲專欄：舊時光遊戲廳的最高分', '復古街機的最高分，名字一直是「ZERO」。目前還沒有人打破。'],
    ['懸疑', '都市傳說：灰線舊車站的時鐘', '月台上的時鐘一直停在 07:07。站務員說修過好幾次，隔天又會停在同一個時間。'],
    ['懸疑', '都市傳說：無名書庫裡沒有書名的書', '有人說同一本書，隔天翻開內容就不一樣了。館員只是笑笑，沒有否認。'],
    ['懸疑', '讀者投書：{L}門口的紙條', '「有人在{L}門口貼了一張只寫著數字的紙條，隔天就不見了。有人知道是什麼嗎？」'],
    ['懸疑', '都市傳說：午夜古董店的鐘', '店裡每一座鐘走的速度都不一樣。老闆說，有一樣東西「在等它的主人」。'],
    ['人生', '市民故事：搬來新霓市的第三年', '「一開始誰都不認識。後來巷口的店員記得我點什麼，我就覺得這裡是家了。」'],
    ['人生', '市民故事：三十歲才開始學畫', '「畫得不好也沒關係，重點是每個禮拜都有一段時間是自己的。」'],
    ['人生', '市民故事：在{D}開店的第一年', '「每天算成本、算庫存，很累。但客人說好吃的時候，就覺得可以再撐一下。」'],
    ['人生', '生活專欄：把重要的日子記在行事曆', '節慶、班表、跟朋友的約定，記下來就不會忘。到時間手機會提醒你。'],
    ['城市', '城市小知識：新霓市的六個區', '霓虹中心、舊巷、瀾核、星港、灰線、海堤，各有各的步調。還沒去過的區，可以挑一天走走。'],
    ['城市', '城市小知識：一年有十二個節慶', '從一月的新年祭典到十二月的跨年，每個節慶都有自己的會場和限定活動。'],
    ['城市', '城市小知識：地鐵把六個區連在一起', '不想走路的時候可以搭地鐵。車資和路程時間，在城市導航裡都查得到。'],
    ['城市', '市政公告：{D}路燈例行檢查', '工程人員會在白天分段檢查，不影響通行。']
  ];
  var SEASONCOL = {
    spring: ['季節專欄：春季・櫻色都市', '賞花、開學、春日市集。這一季的限定物品有櫻花盆栽、春季服裝、花卉明信片和春日限定甜點。'],
    summer: ['季節專欄：夏季・盛夏光譜', '煙火、海濱活動、夏日祭典。這一季的限定物品有夏日家具、祭典服裝、煙火紀念品和夏日飲品食譜。'],
    autumn: ['季節專欄：秋季・南瓜夜城', '萬聖節、文化祭、藝術展。這一季的限定物品有南瓜家具、萬聖節服裝和各種特別裝飾。'],
    winter: ['季節專欄：冬季・雪夜霓虹', '聖誕樹、冬日市集、跨年活動。這一季的限定物品有聖誕樹、冬季家具、節日服裝和新年紀念品。']
  };
  // 玩家自己真的做過的事 → 報導（k 是事件種類，n 是名稱）
  var FACT = {
    music: ['娛樂', '市民 {me} 發行了新歌《{n}》', '這首歌昨天正式上架。想聽的人可以到榜單上找找看。'],
    brand: ['娛樂', '市民 {me} 的服裝系列「{n}」上市', '新系列昨天開始販售，是這位設計者親手畫的款式。'],
    biz: ['經濟', '新店開張：{me} 的「{n}」', '這家店昨天完成登記、正式營業。老闆說，會照自己的步調慢慢做。'],
    job: ['職業', '{n}迎來新同事', '市民 {me} 昨天通過面試，成為{n}的新成員。'],
    promo: ['職業', '市民 {me} 升任「{n}」', '同事說，這是一步一步做出來的成績。'],
    home: ['人生', '搬家消息：{me} 搬進了{n}', '新家昨天完成交屋。鄰居已經先來打過招呼了。'],
    enroll: ['校園', '市民 {me} 完成入學登記', '新學期多了一位新同學：{n}。'],
    grad: ['校園', '恭喜畢業：市民 {me}', '{n}的畢業名單昨天公布，這位市民的名字在上面。'],
    idol: ['娛樂', '演藝消息：{me} 進入「{n}」階段', '經紀公司昨天更新了這位市民的資料。'],
    trip: ['人生', '旅行歸來：{me} 從{n}回到新霓市', '帶回來的不只是紀念品，還有一整本的照片。'],
    'case': ['懸疑', '事件落幕：{n}', '這起事件昨天有了結果。協助釐清真相的，是市民 {me}。'],
    pet: ['日常', '新成員：{me} 家裡多了一位「{n}」', '昨天完成登記。牠已經挑好自己最喜歡的角落了。'],
    fest: ['節慶', '{n}：市民 {me} 集滿了印章', '主辦單位昨天把紀念品交到這位市民手上。']
  };
  R.FACT = FACT;
  function fill(t, m) { return String(t).replace(/\{(\w+)\}/g, function (x, k) { return m[k] != null ? m[k] : ''; }); }
  // 一天的報紙。env：{ wx（今天實際的天氣；不給就照預報）, facts: [{ d, k, n }], me（玩家名字）, shops: [店名], market: [{ n, pct }] }
  // 回傳 [{ id, day, kind（分類）, type（wx fest soon event still market you col）, title, body, hm, min, fx: { text, until, on } 或 null, ev, fest }]，照時間排序
  R.paper = function (day, env) {
    day = Math.max(1, Math.floor(day) || 1); env = env || {};
    var r = W.rng('paper' + day), want = 8 + Math.floor(r() * 5), out = [], c = W.cal(day), me = str(env.me, 12) || '一位市民';
    function add(type, kind, title, body, extra) { var it = { type: type, kind: kind, title: title, body: body, fx: null }; if (extra) Object.keys(extra).forEach(function (k) { it[k] = extra[k]; }); out.push(it); return it; }
    // 天氣（真的）
    var wi = R.wxInfo(day, env.wx);
    add('wx', '天氣', '今天' + wi.n + '，' + wi.lo + '°–' + wi.hi + '°，' + wi.tip, (wi.note ? wi.note : '降雨機率 ' + wi.rain + '%。') + (wi.crowd !== 1 ? '今天全城人潮 ' + pct(wi.crowd) + '。' : ''), wi.crowd !== 1 ? { fx: { text: '全城人潮 ' + pct(wi.crowd), until: '只有今天', on: true } } : null);
    // 節慶（真的）
    R.festOn(day).forEach(function (id) {
      var f = FBY[id], s = R.festState(id, day), t = s.nth === 1 ? f.n + '今天登場' : s.left === 1 ? f.n + '最後一天' : f.n + '進行中：第 ' + s.nth + ' 天';
      add('fest', '節慶', t, f.desc + '會場：' + f.place + '。', { fest: id, fx: { text: f.eff.map(function (x) { return x[3]; }).join('、'), until: R.md(s.start) + ' 到 ' + R.md(s.end), on: true } });
    });
    var nx = R.festNext(day);
    if (nx && nx['in'] <= 5) add('soon', '節慶', FBY[nx.id].n + '倒數 ' + nx['in'] + ' 天', FBY[nx.id].place + '已經開始布置。' + R.md(nx.day) + ' 開始，限定玩法：' + FBY[nx.id].play + '。', { fest: nx.id });
    // 世界事件（真的改數值）
    var today = R.eventsStart(day), still = R.eventsOn(day).filter(function (e) { return e.day !== day; });
    today.forEach(function (e) { add('event', e.kind, e.title, e.body, { ev: e.id, fx: { text: e.eff, until: R.untilText(e), on: true } }); });
    if (still.length) add('still', '城市', '仍在進行：' + still.length + ' 項前幾天公布的影響', still.map(function (e) { return e.title + '（' + e.eff + '，到 ' + R.md(e.until) + '）'; }).join('；') + '。');
    // 股市（有證券系統時才有；數字是當天真的價格）
    if (Array.isArray(env.market) && env.market.length) {
      var mk = env.market.slice(0, 3).map(function (x) { return x.n + ' ' + (x.pct >= 0 ? '+' : '−') + Math.abs(x.pct).toFixed(1) + '%'; }).join('、');
      add('market', '經濟', '證券行情：' + mk, '以上是今天和昨天相比的漲跌。這是虛構市場，只用霓幣、不能兌現；當天的價格整天不變。');
    }
    // 玩家自己昨天真的做過的事（最多 2 則）
    (env.facts || []).filter(function (f) { return f && f.d === day - 1 && FACT[f.k]; }).slice(0, 2).forEach(function (f) { var T = FACT[f.k], m = { me: me, n: str(f.n, 16) || '（未命名）' }; add('you', T[0], fill(T[1], m), fill(T[2], m)); });
    // 自己的店（最多 1 則，照天數輪流）
    if (Array.isArray(env.shops) && env.shops.length) { var sh = str(env.shops[day % env.shops.length], 16); if (sh) add('you', '經濟', '店鋪巡禮：「' + sh + '」今天照常營業', '這是市民 ' + me + ' 經營的店。今天的來客數，會受到天氣、節慶和上面幾則新聞的影響。'); }
    // 季節專欄（每季第一天，或星期一）
    if (c.wd === 1 || (c.d === 1 && (c.m === 3 || c.m === 6 || c.m === 9 || c.m === 12))) add('col', '城市', SEASONCOL[c.season][0], SEASONCOL[c.season][1]);
    // 專欄補到 want 則（不重複）
    var pool = COLS.slice();
    while (out.length < want && pool.length) {
      var i = Math.min(pool.length - 1, Math.floor(r() * pool.length)), T2 = pool.splice(i, 1)[0], dk = pickR(DKEYS, r), L = pickR(W.LOCS[dk], r), m2 = { D: DN[dk], L: L };
      add('col', T2[0], fill(T2[1], m2), fill(T2[2], m2));
    }
    if (out.length > 12) out = out.filter(function (x) { return x.type !== 'col'; }).concat(out.filter(function (x) { return x.type === 'col'; })).slice(0, 12);
    // 時間與 id（06:00 起，每則隔 10–25 分鐘）
    var t0 = 360;
    out.forEach(function (it, ix) { it.day = day; it.id = 'n' + day + '.' + ix; it.min = t0; it.hm = W.hm(t0); t0 += 10 + Math.floor(r() * 16); });
    return out;
  };

  // ---- 行事曆 ----
  var KINDS = ['上班', '上課', '購物', '聚會', '預約', '創作', '演出', '旅行', '睡眠', '自訂'];
  var KART = { '上班': '💼', '上課': '📚', '購物': '🛍️', '聚會': '👋', '預約': '📌', '創作': '🎨', '演出': '🎤', '旅行': '🧳', '睡眠': '🌙', '自訂': '📝', '節慶': '🎉' };
  R.KINDS = KINDS;
  R.CAL = { max: 240, per: 100, mine: 60 };
  // 這一筆在這一天有沒有（e.r 有值是每週重複：d 起、e 止、r＝星期幾的陣列）
  R.occurs = function (e, day) { if (Array.isArray(e.r) && e.r.length) return day >= e.d && day <= (e.e || e.d) && e.r.indexOf(R.wd(day)) >= 0; return e.d === day; };
  R.lastDay = function (e) { return Array.isArray(e.r) && e.r.length ? (e.e || e.d) : e.d; };
  // 存檔裡的一筆 → 給外面看的樣子
  R.entry = function (e, day) { return { key: e.k, src: e.s, day: day, min: e.m, hm: e.m >= 0 ? W.hm(e.m) : '', n: e.n, dur: e.u || 60, where: e.w || '', dist: e.a || '', kind: e.t || '自訂', lead: e.l == null ? 30 : e.l, repeat: !!(e.r && e.r.length), done: false }; };
  R.listOn = function (entries, day) {
    return (entries || []).filter(function (e) { return e && R.occurs(e, day); }).map(function (e) { return R.entry(e, day); })
      .sort(function (a, b) { return (a.min < 0 ? -1 : a.min) - (b.min < 0 ? -1 : b.min) || (a.key < b.key ? -1 : 1); });
  };
  // 時間重疊的行程（整天的事項不算）
  R.conflicts = function (list, e) {
    if (!(e.min >= 0)) return [];
    var a0 = e.min, a1 = e.min + (e.dur || 60);
    return (list || []).filter(function (x) { return x.key !== e.key && x.min >= 0 && x.min < a1 && a0 < x.min + (x.dur || 60); });
  };
  // 清掉過期的：單次的留 3 天、重複的過了最後一天就清；nt（提醒過的）只留今天的
  R.calPrune = function (x, day) {
    var n0 = x.e.length;
    x.e = x.e.filter(function (e) { return e && R.lastDay(e) >= day - 3; });
    Object.keys(x.nt).forEach(function (k) { if (x.nt[k] !== day) delete x.nt[k]; });
    Object.keys(x.dn).forEach(function (k) { if (x.dn[k] < day - 3) delete x.dn[k]; });
    return n0 - x.e.length;
  };

  // ================= 存檔 =================
  // news       { v, last: 處理到第幾天, wake: 哪一天睡醒處理過, ann: { 'xmas.2': 公告那天 }, rd: [第幾天, [讀過的則數序號]], rdDay: 哪一天讀完整份, facts: [{ d, k, n }]（最多 24）,
  //              eds: { 第幾天: { me, shops } }（最近 8 天）, clip: [{ d, i, t, c }]（剪報，最多 30）, opt: { rain: 下雨提醒 } }
  // news.cal   { v, e: [{ k 鍵, s 來源, d 第幾天, m 分鐘或 -1, n 名稱, u 長度, w 地點, a 區, t 類型, l 提前幾分鐘提醒, r [星期幾], e 重複到第幾天 }]（最多 240）,
  //              nt: { 鍵: 提醒過的那天 }, dn: { 鍵: 做完的那天 }, seq }
  // news.fest  { v, f: { 'xmas.2': { st 印章, d: { 攤位: 最後一次那天 }, buy, ph, rd, seen, ann, w, pk, q, av, full } }, home: { 物品代號: { n, c, x, y, r } } }
  function stMain() { return W.store('news', function () { return { v: 1, last: 0, wake: 0, ann: {}, rd: [0, []], rdDay: 0, facts: [], eds: {}, clip: [], opt: { rain: true } }; }); }
  function stCal() { return W.store('news.cal', function () { return { v: 1, e: [], nt: {}, dn: {}, seq: 0 }; }); }
  function stFest() { return W.store('news.fest', function () { return { v: 1, f: {}, home: {} }; }); }
  function bad(err) { return { ok: false, err: err || '沒有成功' }; }

  // ================= 通知 =================
  function notify(app, text) {
    var P = G.NeonPhone;
    try { if (P && typeof P.notify === 'function') { P.notify({ app: app, text: text }); return true; } } catch (e) { warn('通知沒有送出', e); }
    try { if (W.H) W.H.toast(text); } catch (e2) {}
    return false;
  }
  function logLine(text) { try { if (W.H) W.H.log(text, 'sys'); } catch (e) {} }
  function social(text, ref) { var S = G.NeonSocial; try { if (S && typeof S.post === 'function') S.post({ who: '新霓日報', text: text, kind: 'news', ref: ref }); } catch (e) {} }

  // ================= 物品目錄（節慶與季節的限定商品；福袋本身不是物品，買了直接拿到固定內容） =================
  var GBY = {}, DECOR = [];
  function typeCat(t) { return t === 'f' ? '零食' : t === 'g' ? '禮物' : t === 'd' ? '節慶裝飾' : '節慶紀念'; }
  (function regItems() {
    var C = G.NeonCatalog;
    FEST.concat(SEASONS).forEach(function (f) {
      R.goods(f).forEach(function (g) {
        g.f = f.id; GBY[g.id] = g;
        if (g.type === 'd') DECOR.push(g.id);
        if (g.type === 'b' || !C || typeof C.add !== 'function' || C.get(g.id)) return;
        C.add(g.id, { n: g.n, cat: typeCat(g.type), p: g.p, keep: 0, use: g.type === 'f' ? g.x : null, desc: g.desc });
      });
    });
  })();
  function priceOf(g, s) { return Math.max(1, Math.round(g.p * W.mod('price', { dist: s.dist, item: g.id, cat: typeCat(g.type) }))); }
  function invOf(s, id) { return (s && s.inv && s.inv[id]) || 0; }
  function collAdd(id, n, f, story, cat) {
    var L = G.NeonLib;
    try { if (L && L.coll) return L.coll.add(id, { n: n, cat: cat || '節慶', rare: f.season ? '季節限定' : '活動限定', from: f.n, story: story || '' }); } catch (e) { warn('圖鑑沒有記到', e); }
    return false;
  }
  function collHas(id) { var L = G.NeonLib; try { return !!(L && L.coll && L.coll.has(id)); } catch (e) { return false; } }
  function lifeAdd(text, once) { var L = G.NeonLib; try { if (L && L.life) L.life.add('節慶', text, once); } catch (e) {} }

  // ================= 玩家自己真的做過的事（隔天的報紙會提到） =================
  function fact(k, n) {
    var s = snapNow(); if (!s) return;
    var st = stMain(), x = st.get();
    x.facts.push({ d: s.day, k: k, n: str(n, 16) });
    if (x.facts.length > 24) x.facts.splice(0, x.facts.length - 24);
    st.save();
  }
  function findN(list, id) { if (!Array.isArray(list)) return ''; for (var i = 0; i < list.length; i++) if (list[i] && list[i].id === id) return list[i].n || list[i].name || ''; return list.length ? (list[list.length - 1].n || '') : ''; }
  function tryN(fn) { try { return str(fn(), 16); } catch (e) { return ''; } }
  W.on('music.released', function (d) { fact('music', (d && d.n) || tryN(function () { return findN(G.NeonStudio.releases('song'), d && d.id); })); });
  W.on('brand.released', function (d) { fact('brand', (d && d.n) || tryN(function () { return findN(G.NeonStudio.releases('garment'), d && d.id); })); });
  W.on('biz.opened', function (d) { fact('biz', (d && d.n) || tryN(function () { return findN(G.NeonBiz.list(), d && d.id); })); });
  W.on('job.hired', function (d) { var v = d && d.venue ? W.venue(d.venue) : null; fact('job', v ? v.name : (d && d.title) || '一家公司'); });
  W.on('job.promo', function (d) { fact('promo', (d && d.title) || '新職位'); });
  W.on('home.moved', function (d) { fact('home', (d && d.n) || tryN(function () { return G.NeonHousing.home().n; }) || '新家'); });
  W.on('school.enrolled', function (d) { fact('enroll', (d && (d.n || d.school)) || tryN(function () { return G.NeonSchool.status().school; }) || '新學校'); });
  W.on('school.grad', function (d) { fact('grad', (d && (d.n || d.school)) || tryN(function () { return G.NeonSchool.status().school; }) || '學校'); });
  W.on('idol.stage', function (d) { fact('idol', (d && (d.n || d.stage)) || '新'); });
  W.on('trip.done', function (d) { fact('trip', (d && (d.n || d.id)) || '外地'); });
  W.on('case.done', function (d) { fact('case', (d && (d.n || d.id)) || '一起事件'); });
  W.on('pet.new', function (d) { fact('pet', (d && d.n) || tryN(function () { return findN(G.NeonPets.list(), d && d.id); }) || '新夥伴'); });

  // ================= 今天的報紙 =================
  function marketOf(day) {
    var M = G.NeonMoney;
    if (day < 2 || !M || !M.stock || typeof M.stock.price !== 'function') return null;
    var list = null, out = [];
    try { list = typeof M.stock.list === 'function' ? M.stock.list() : Array.isArray(M.STOCKS) ? M.STOCKS : Array.isArray(M.stock.all) ? M.stock.all : null; } catch (e) { list = null; }
    if (!Array.isArray(list)) return null;
    list.forEach(function (c) {
      var id = c && (c.id || c.k || c.code), n = c && (c.n || c.name), a, b;
      if (!id || !n) return;
      try { a = Number(M.stock.price(id, day - 1)); b = Number(M.stock.price(id, day)); } catch (e) { return; }
      if (a > 0 && b > 0) out.push({ id: String(id), n: str(n, 10), pct: Math.round((b / a - 1) * 1000) / 10 });
    });
    out.sort(function (p, q) { return Math.abs(q.pct) - Math.abs(p.pct) || (p.id < q.id ? -1 : 1); });
    return out.length ? out.slice(0, 3) : null;
  }
  function youSnap(s) {
    var shops = [];
    try { var B = G.NeonBiz; if (B && typeof B.list === 'function') (B.list() || []).slice(0, 3).forEach(function (b) { if (b && b.n) shops.push(str(b.n, 16)); }); } catch (e) {}
    return { me: str(s.me && s.me.name, 12), shops: shops };
  }
  function envOf(day) {
    var s = snapNow(), x = stMain().get(), ed = (isObj(x.eds) && x.eds[day]) || {};
    return { wx: s && s.day === day ? s.wx : null, facts: x.facts, me: ed.me || (s && s.me && s.me.name) || '', shops: ed.shops || [], market: marketOf(day) };
  }
  function paperOf(day) { return R.paper(day, envOf(day)); }
  function readSet(day) { var x = stMain().get(); if (!Array.isArray(x.rd) || x.rd[0] !== day || !Array.isArray(x.rd[1])) x.rd = [day, []]; return x.rd[1]; }
  function unread() { var s = snapNow(); if (!s) return 0; ensureDay(s); return Math.max(0, paperOf(s.day).length - readSet(s.day).length); }
  function markRead(day, ix) { var s = snapNow(); if (!s || s.day !== day) return; var a = readSet(day); if (a.indexOf(ix) >= 0) return; a.push(ix); stMain().save(); try { if (W.H) W.H.refresh(); } catch (e) {} }

  // ================= 每天開始（life／load／day／apply… 都會進來；同一天只做一次） =================
  function ensureDay(s) {
    if (!s || s.scr !== 'city') return false;
    var st = stMain(), x = st.get();
    if (x.last === s.day) return false;
    var day = s.day, y = W.cal(day).y, started = [];
    x.last = day;
    if (!isObj(x.eds)) x.eds = {};
    x.eds[day] = youSnap(s);
    Object.keys(x.eds).forEach(function (k) { if (Number(k) < day - 7 || Number(k) > day) delete x.eds[k]; });
    x.facts = x.facts.filter(function (f) { return f && f.d >= day - 14 && f.d <= day; });
    x.clip = x.clip.filter(function (c) { return c && c.d <= day; }).slice(-30);
    x.rd = [day, []];
    R.festOn(day).forEach(function (id) { var key = R.festState(id, day).key; if (!x.ann[key]) { x.ann[key] = day; started.push(id); } });
    Object.keys(x.ann).forEach(function (k) { if (Number(k.split('.')[1]) < y - 1) delete x.ann[k]; });
    st.save();
    // 節慶進度：只留今年和去年的
    var fs = stFest(), fx = fs.get(), cut = false;
    Object.keys(fx.f).forEach(function (k) { if (Number(k.split('.')[1]) < y - 1) { delete fx.f[k]; cut = true; } });
    if (cut) fs.save();
    // 行事曆：清掉過期的
    var cs = stCal(), cx = cs.get(), hadNt = Object.keys(cx.nt).length;
    if (R.calPrune(cx, day) || hadNt) cs.save();
    // 節慶開始
    started.forEach(function (id) {
      var f = FBY[id], stt = R.festState(id, day), p = prog(stt.key); p.ann = day; stFest().save();
      W.emit('fest.start', { id: id, day: day, n: f.n });
      notify('news', f.n + (stt.nth === 1 ? '今天開始' : '進行中') + '：' + f.place + '，到 ' + R.md(stt.end) + '。');
      try { if (W.H) W.H.feed('節慶', f.n + (stt.nth === 1 ? '今天登場' : '進行中') + '，會場在' + f.place + '。限定玩法：' + f.play + '。', f.dists[0] || ''); } catch (e) {}
      social(f.n + (stt.nth === 1 ? '今天登場！' : '進行中！') + '會場在' + f.place + '。', 'fest.' + id);
    });
    // 今天的報紙
    var paper = paperOf(day), evs = paper.filter(function (it) { return it.type === 'event'; });
    W.emit('news.day', { day: day, n: paper.length, events: evs.map(function (it) { return it.ev; }) });
    if (evs.length) {
      notify('news', '新霓日報：' + evs[0].title + (paper.length > 1 ? '（今天共 ' + paper.length + ' 則）' : ''));
      evs.forEach(function (it) { try { if (W.H) W.H.feed(it.kind === '經濟' ? '財經' : it.kind === '娛樂' ? '娛樂' : '城市', it.title + '（' + it.fx.text + '；' + it.fx.until + '）', ''); } catch (e) {} });
      social(evs[0].title + '｜' + evs[0].fx.text, 'news.' + evs[0].id);
    }
    // 今天的行程
    var todays = R.listOn(cx.e, day);
    if (todays.length) notify('calendar', '今天有 ' + todays.length + ' 個行程：' + todays.slice(0, 3).map(function (e) { return (e.hm ? e.hm + ' ' : '') + e.n; }).join('、') + (todays.length > 3 ? '…' : ''));
    try { if (W.H) W.H.refresh(); } catch (e3) {}
    return true;
  }
  // 睡醒（只有本體的 day 事件會進來；同一天只做一次）：下雨提醒、家裡的節慶布置
  function wake(s) {
    if (!s || s.scr !== 'city') return false;
    var st = stMain(), x = st.get();
    if (x.wake === s.day) return false;
    x.wake = s.day; st.save();
    if (x.opt && x.opt.rain !== false && (s.wx === 'rain' || s.wx === 'storm')) notify('news', '今天' + (s.wx === 'storm' ? '有雷雨' : '會下雨') + '，出門記得帶傘。');
    // 節慶或那個季節還在的時候，家裡擺著對應的裝飾，醒來心情好一點
    var home = stFest().get().home || {}, day = s.day;
    var cozy = Object.keys(home).some(function (id) { var g = GBY[id]; if (!g || !home[id] || !(home[id].n > 0)) return false; var f = R.fest(g.f); return !!f && fairOn(f, day); });
    if (cozy) { var r = W.apply({ mood: 2 }, '', SRC + '.home'); if (r.ok) logLine('家裡的節慶布置還在，你醒來的時候心情不錯。'); }
    return true;
  }

  // ================= 修正值（world-systems.md §1）：世界事件 × 節慶 × 天氣 =================
  var MODKEYS = ['price', 'sell', 'wage', 'xp', 'crowd', 'sector', 'fans'];
  function ctxOf(key, ctx, s) {
    var c = { dist: ctx.dist || '', cat: ctx.cat || '', skill: ctx.skill || '', id: ctx.id != null ? ctx.id : ctx.sector, near: null };
    var v = ctx.venue ? W.venue(String(ctx.venue)) : null;
    if (v) { if (!c.dist) c.dist = v.dist === '*' ? s.dist : v.dist; if (Array.isArray(v.near)) c.near = v.near.indexOf('*') >= 0 ? [s.locName] : v.near; }
    if (!c.dist && (key === 'price' || key === 'wage' || key === 'crowd')) c.dist = s.dist;
    if (!c.near && key === 'crowd' && !ctx.venue && c.dist === s.dist) c.near = [s.locName];
    if (!c.cat && ctx.item && G.NeonCatalog) { var it = G.NeonCatalog.get(String(ctx.item)); if (it) c.cat = it.cat; }
    return c;
  }
  function modProvider(key, ctx) {
    if (MODKEYS.indexOf(key) < 0) return null;
    var s = snapNow(); if (!s) return null;
    var m = R.modOf(s.day, key, ctxOf(key, isObj(ctx) ? ctx : {}, s), s.wx);
    return m === 1 ? null : m;
  }

  // ================= 節慶進度 =================
  function prog(key) {
    var x = stFest().get(), p = x.f[key];
    if (!isObj(p)) p = x.f[key] = { st: 0, d: {}, buy: 0, ph: 0, rd: 0 };
    if (!isObj(p.d)) p.d = {};
    return p;
  }
  function progKey(f, day) { return f.season ? R.seasonKey(day) : R.festState(f.id, day).key; }
  function fairOn(f, day) { return f.season ? W.cal(day).season === f.sk : R.festOn(day).indexOf(f.id) >= 0; }
  // 現在可以逛的：進行中的節慶＋這一季的季節市集
  function fairs(day) { return R.festOn(day).map(function (id) { return FBY[id]; }).concat([R.seasonOf(day)]); }
  // 人不在會場時的原因（'' 表示可以參加）
  function whereWhy(f, ctx, s) {
    if (!fairOn(f, s.day)) return f.n + '現在沒有舉辦';
    if (s.virt) return '先離開靈網，回到城裡';
    if (f.season || !f.dists.length) return '';
    var d = s.dist, v = ctx && ctx.venue ? W.venue(String(ctx.venue)) : null;
    if (v && v.dist !== '*') d = v.dist;
    if (f.dists.indexOf(d) >= 0) return '';
    return '要到' + f.dists.map(function (k) { return DN[k]; }).join('或') + '才能參加（會場在' + f.place + '）';
  }
  function stampOnce(f, stall, s, p) { if (p.d[stall.k] === s.day) return false; p.d[stall.k] = s.day; p.st = (p.st | 0) + 1; return true; }
  function placedOf(f) { var home = stFest().get().home || {}; return Object.keys(home).some(function (id) { return GBY[id] && GBY[id].f === f.id && home[id] && home[id].n > 0; }); }
  function firstJoin(f, s) { lifeAdd('第一次參加' + f.n, 'fest.join.' + f.id); try { var L = G.NeonLib; if (L && L.stat) L.stat.inc('fest.join', 1); } catch (e) {} }
  // 聖誕節十步全部完成：給「冬季紀念相冊」（一年一次）
  function checkFull(f, s, p) {
    if (f.id !== 'xmas' || p.full) return false;
    if (!R.steps(f, p, true, placedOf(f)).every(function (x) { return x[1]; })) return false;
    p.full = s.day; stFest().save();
    collAdd('fest.xmas.album.' + W.cal(s.day).y, '冬季紀念相冊', f, '把聖誕節的十件事都做過一遍之後，市集送的相冊。');
    lifeAdd('把聖誕節從頭到尾過了一遍', 'fest.xmas.full.' + W.cal(s.day).y);
    return true;
  }
  function after(f, stallK, s, p) { stFest().save(); firstJoin(f, s); W.emit('fest.join', { id: f.id, stall: stallK, day: s.day }); checkFull(f, s, p); }

  // 買限定商品（福袋：直接拿到公開的固定內容）
  function doBuy(f, g, n, ctx) {
    var s = snapNow(); if (!s) return bad('還沒進城');
    var why = whereWhy(f, ctx, s); if (why) return bad(why);
    n = clamp(Math.floor(n) || 1, 1, 9);
    var unit = priceOf(g, s), total = unit * n, inv = {};
    if (g.type === 'b') Object.keys(g.x).forEach(function (id) { inv[id] = g.x[id] * n; }); else inv[g.id] = n;
    var r = W.pay(total, f.n + '・' + g.n + (n > 1 ? ' ×' + n : ''), { inv: inv }, SRC + '.fest');
    if (!r.ok) return r;
    var p = prog(progKey(f, s.day)), shop = R.stall(f, 'shop');
    p.buy = (p.buy | 0) + n;
    var stamped = shop ? stampOnce(f, shop, s, p) : false;
    if (g.type === 'b') Object.keys(g.x).forEach(function (id) { var c = GBY[id]; if (c) collAdd(R.collId(R.fest(c.f), c.key), c.n, R.fest(c.f), c.desc); });
    else collAdd(R.collId(f, g.key), g.n, f, g.desc);
    W.emit('buy', { venue: (ctx && ctx.venue) || '', lines: [{ id: g.id, n: n, price: unit }], total: total });
    after(f, 'shop', s, p);
    return { ok: true, err: '', total: total, stamp: stamped };
  }
  // 打卡（花時間、每天一次、拍一張照片進相簿）
  function doVisit(f, stall, pick, ctx) {
    var s = snapNow(); if (!s) return bad('還沒進城');
    var why = whereWhy(f, ctx, s); if (why) return bad(why);
    var p = prog(progKey(f, s.day));
    if (p.d[stall.k] === s.day) return bad('今天已經來過了，明天再來');
    if (stall.hours && (s.min < stall.hours[0] * 60 || s.min >= stall.hours[1] * 60)) return bad(W.hm(stall.hours[0] * 60) + ' 之後才開始');
    var r = W.apply({ min: stall.min, mood: stall.mood }, '', SRC + '.fest');
    if (!r.ok) return r;
    stampOnce(f, stall, s, p); p.ph = (p.ph | 0) + 1;
    if (stall.pick && pick) { if (!isObj(p.pk)) p.pk = {}; p.pk[stall.k] = String(pick).slice(0, 12); }
    var photo = null;
    try { var L = G.NeonLib; if (L && L.album) photo = L.album.add({ n: stall.photo, where: f.n, tone: f.tone }); } catch (e) { photo = null; }
    logLine(stall.text);
    after(f, stall.k, s, p);
    return { ok: true, err: '', photo: photo };
  }
  // 問答：開始時就付報名費並用掉今天的機會（中途離開不能重來，所以不能靠重開偷看答案）
  function quizState(f, stall, s) { var p = prog(progKey(f, s.day)); return Array.isArray(p.q) && p.q[0] === s.day ? p.q[1] : null; }
  function quizStart(f, stall, ctx) {
    var s = snapNow(); if (!s) return bad('還沒進城');
    var why = whereWhy(f, ctx, s); if (why) return bad(why);
    if (quizState(f, stall, s) != null) return bad('今天已經答過了，明天再來');
    var r = W.pay(stall.fee | 0, f.n + '・' + stall.n, { min: 10 }, SRC + '.fest');
    if (!r.ok) return r;
    var p = prog(progKey(f, s.day)); p.q = [s.day, -1]; stFest().save();
    return { ok: true, err: '', qs: R.quizPick(f, s.day) };
  }
  // picks：三題各選了第幾個選項（沒答的不用給，算答錯）；對幾題由這裡自己算
  function quizFinish(f, stall, picks) {
    var s = snapNow(); if (!s) return bad('還沒進城');
    var p = prog(progKey(f, s.day));
    if (!Array.isArray(p.q) || p.q[0] !== s.day || p.q[1] !== -1) return bad('今天已經答過了');
    var right = 0;
    R.quizPick(f, s.day).forEach(function (q, i) { if (Array.isArray(picks) && picks[i] === q[2]) right++; });
    p.q = [s.day, right];
    var stamped = right >= 2 ? stampOnce(f, stall, s, p) : false, prize = false;
    if (right >= 3) prize = collAdd(R.collId(f, 'quiz'), f.n + '問答滿分章', f, '三題全對的時候，攤主蓋在手背上的章。');
    after(f, stall.k, s, p);
    return { ok: true, err: '', right: right, stamp: stamped, prize: prize };
  }
  // 寫卡片／祈願牌（一年一張）
  var STYLES = [['plain', '素色'], ['star', '星星'], ['flower', '小花'], ['snow', '雪花']];
  function doWrite(f, stall, wi, si, ctx) {
    var s = snapNow(); if (!s) return bad('還沒進城');
    var why = whereWhy(f, ctx, s); if (why) return bad(why);
    var p = prog(progKey(f, s.day)), list = f.wish || [];
    if (isObj(p.w) && p.w[stall.k]) return bad('今年已經寫過了');
    wi = Math.floor(wi); si = Math.floor(si) || 0;
    if (!(wi >= 0 && wi < list.length)) return bad('先選一句想寫的話');
    var r = W.pay(stall.fee | 0, f.n + '・' + stall.n, { min: 10, mood: 2 }, SRC + '.fest');
    if (!r.ok) return r;
    if (!isObj(p.w)) p.w = {};
    p.w[stall.k] = [wi, clamp(si, 0, STYLES.length - 1)];
    stampOnce(f, stall, s, p);
    collAdd(R.collId(f, stall.k), stall.item, f, '你寫的是：「' + list[wi] + '」');
    after(f, stall.k, s, p);
    return { ok: true, err: '' };
  }
  // 聖誕倒數日曆：只能開今天那一格
  function adventState(s) { var st = R.festState('xmas', s.day), p = st.on ? prog(st.key) : null, mask = p ? (p.av | 0) : 0, n = st.on ? st.nth : 0; return { on: st.on, n: n, mask: mask, opened: n > 0 && !!(mask & (1 << (n - 1))), count: bits(mask) }; }
  function bits(m) { var c = 0; while (m) { c += m & 1; m >>>= 1; } return c; }
  function doAdvent(ctx) {
    var f = FBY.xmas, s = snapNow(); if (!s) return bad('還沒進城');
    var why = whereWhy(f, ctx, s); if (why) return bad(why);
    var a = adventState(s), win = R.advent(a.n);
    if (!win) return bad('今天沒有可以開的格子');
    if (a.opened) return bad('今天這一格開過了');
    var r = W.apply({ mood: 1 }, '', SRC + '.fest');
    if (!r.ok) return r;
    var p = prog(progKey(f, s.day)); p.av = (p.av | 0) | (1 << (a.n - 1)); stampOnce(f, { k: 'advent' }, s, p);
    if (win.gift) collAdd('fest.xmas.adv' + a.n, win.gift[0], f, win.gift[1]);
    if (bits(p.av) >= 20) collAdd('fest.xmas.advent.' + W.cal(s.day).y, '開滿二十格的倒數日曆', f, '這一年的聖誕倒數日曆，你開了二十格以上。');
    after(f, 'advent', s, p);
    return { ok: true, err: '', win: win };
  }
  // 集滿印章換紀念品（一個節慶一年一次；不花錢）
  function doRedeem(f, ctx) {
    var s = snapNow(); if (!s) return bad('還沒進城');
    if (!fairOn(f, s.day)) return bad(f.n + '已經結束了');
    var key = progKey(f, s.day), p = prog(key), need = R.stampNeed(f);
    if (p.rd) return bad('今年已經換過了');
    if ((p.st | 0) < need) return bad('印章還不夠（' + (p.st | 0) + '／' + need + '）');
    var id = 'fest.' + f.id + '.keep.' + key.split('.')[1];
    var r = W.apply({ mood: 5, items: [{ id: id, n: f.keep[0], cat: '節慶', from: f.n, note: f.keep[1], rare: f.season ? '季節限定' : '活動限定' }] }, '', SRC + '.fest');
    if (!r.ok) return r;
    p.rd = s.day;
    collAdd(id, f.keep[0], f, f.keep[1], f.season ? '印章' : '節慶');
    lifeAdd('在' + f.n + '集滿印章，換到「' + f.keep[0] + '」', 'fest.keep.' + key);
    if (!f.season) fact('fest', f.n);
    after(f, 'redeem', s, p);
    W.emit('fest.done', { id: f.id, day: s.day });
    return { ok: true, err: '', item: f.keep[0] };
  }
  // 小遊戲攤位玩完：蓋章（每天一次）、分數到 60 拿限定收藏
  function miniDone(f, stall, score) {
    var s = snapNow(); if (!s) return { stamp: false, prize: false };
    var p = prog(progKey(f, s.day)), stamped = stampOnce(f, stall, s, p), prize = false;
    if (score >= 60 && stall.prize) prize = collAdd(R.collId(f, stall.k), stall.prize[0], f, stall.prize[1]);
    after(f, stall.k, s, p);
    return { stamp: stamped, prize: prize };
  }

  // ---- 把買來的裝飾布置到家裡（從背包拿出來；收起來會放回背包） ----
  function atHome(s, ctx) { return !!(s && (s.atHome || (ctx && ctx.venue && /^home\./.test(String(ctx.venue))))); }
  function homeList() { var home = stFest().get().home, out = []; DECOR.forEach(function (id, ix) { var h = home[id]; if (isObj(h) && h.n > 0) out.push({ id: id, ix: ix, n: h.n, c: h.c || '', x: h.x, y: h.y, r: h.r, g: GBY[id] }); }); return out; }
  var TONES = [['', '原本的顏色'], ['red', '紅色'], ['gold', '金色'], ['silver', '銀色'], ['blue', '藍色'], ['green', '綠色']];
  function decorPlace(id, n, tone, ctx) {
    var s = snapNow(), g = GBY[id]; if (!s) return bad('還沒進城');
    if (!g || g.type !== 'd') return bad('這樣東西不能布置');
    if (!atHome(s, ctx)) return bad('回到家才能布置');
    n = clamp(Math.floor(n) || 1, 1, 9);
    if (invOf(s, id) < n) return bad('背包裡的' + g.n + '不夠');
    var st = stFest(), x = st.get(), cur = isObj(x.home[id]) ? x.home[id] : null;
    if (!cur && Object.keys(x.home).length >= 16) return bad('家裡已經擺了 16 種節慶裝飾，先收幾樣起來');
    if ((cur ? cur.n : 0) + n > 9) return bad('同一種裝飾最多擺 9 個');
    var fx = { inv: {}, min: 5 }; fx.inv[id] = -n;
    var r = W.apply(fx, '', SRC + '.home');
    if (!r.ok) return r;
    if (!cur) cur = x.home[id] = { n: 0 };
    cur.n += n; if (tone != null) cur.c = String(tone).slice(0, 8);
    var f = R.fest(g.f), p = fairOn(f, s.day) ? prog(progKey(f, s.day)) : null;
    if (p) { p.home = s.day; checkFull(f, s, p); }
    st.save();
    return { ok: true, err: '' };
  }
  function decorTake(id, ctx) {
    var s = snapNow(), g = GBY[id]; if (!s) return bad('還沒進城');
    var st = stFest(), x = st.get(), cur = x.home[id];
    if (!g || !isObj(cur) || !(cur.n > 0)) return bad('家裡沒有擺這樣東西');
    if (!atHome(s, ctx)) return bad('回到家才能收');
    var fx = { inv: {} }; fx.inv[id] = cur.n;
    var r = W.apply(fx, '', SRC + '.home');
    if (!r.ok) return r;
    delete x.home[id]; st.save();
    return { ok: true, err: '' };
  }
  // 場景擴充：家裡客廳的節慶裝飾；節慶期間會場那幾區的場所門口多一件節慶擺設
  function decorProvider(venueId, roomKey, s) {
    s = s || snapNow(); if (!s) return [];
    venueId = String(venueId || '');
    if (/^home\./.test(venueId)) {
      if (venueId !== 'home.rooms' || (roomKey && roomKey !== 'living')) return [];
      return homeList().map(function (h) {
        return { code: 'FS-HD-' + ('00' + (h.ix + 1)).slice(-3), name: h.g.n + (h.n > 1 ? ' ×' + h.n : ''), art: h.g.art, sprite: h.g.x || 'misc', size: [1, 1], tone: h.c || '', rot: h.r || 0, x: h.x, y: h.y,
          card: function () { openHomeDecor({ venue: venueId }); },
          move: function (x, y, rot) { var st = stFest(), hh = st.get().home[h.id]; if (!isObj(hh)) return; hh.x = Math.round(x); hh.y = Math.round(y); hh.r = Math.round(rot) || 0; st.save(); } };
      });
    }
    var v = W.venue(venueId); if (!v) return [];
    if (roomKey && Array.isArray(v.rooms) && v.rooms.length && v.rooms[0] && v.rooms[0][0] !== roomKey) return [];
    var d = v.dist === '*' ? s.dist : v.dist, out = [];
    R.festOn(s.day).forEach(function (id) {
      var f = FBY[id]; if (f.dists.length && f.dists.indexOf(d) < 0) return;
      out.push({ code: 'FS-NW-9' + pad2(f.ix), name: f.deco[0], art: f.deco[1], sprite: f.deco[2], size: [1, 1], tone: f.tone, card: function () { openFestInfo({ arg: { fest: id }, venue: venueId }); } });
    });
    return out;
  }

  // ================= 行事曆 =================
  var CKEY = /^[a-z0-9][a-z0-9_.:@-]{0,39}$/i, CSRC = /^[a-z][a-z0-9.]{0,11}$/;
  function calFind(x, key) { for (var i = 0; i < x.e.length; i++) if (x.e[i] && x.e[i].k === key) return i; return -1; }
  // 登記一筆：{ day, hm（'09:00' 或分鐘；不給＝整天）, n, src, key, dur, where, dist, kind, lead（提前幾分鐘提醒；-1 不提醒）, wd: [星期幾], until: 重複到第幾天 }
  // 同一個 key 會蓋掉舊的。回傳 key（存不了回傳 ''，原因在 cal.err）
  var cal = { err: '' };
  cal.add = function (o) {
    cal.err = ''; o = isObj(o) ? o : {};
    var s = snapNow(), st = stCal(), x = st.get();
    var day = Math.floor(Number(o.day)); if (!(day >= 1)) day = s ? s.day : 0;
    var n = str(o.n, 24), src = String(o.src || 'me');
    if (!s) { cal.err = '還沒進城'; return ''; }
    if (!(day >= 1) || !n) { cal.err = '行程資料不對'; return ''; }
    if (!CSRC.test(src)) { cal.err = '來源名稱不對'; return ''; }
    var min = R.parseHm(o.hm), key = o.key != null ? String(o.key) : src + '.' + (++x.seq);
    if (!CKEY.test(key)) { cal.err = '行程的 key 不對'; return ''; }
    var e = { k: key, s: src, d: day, m: min, n: n };
    var dur = Math.round(Number(o.dur)); if (dur > 0 && dur !== 60) e.u = clamp(dur, 5, 1440);
    if (o.where) e.w = str(o.where, 16);
    if (o.dist && DN[o.dist]) e.a = o.dist;
    if (o.kind && (KINDS.indexOf(o.kind) >= 0 || o.kind === '節慶')) e.t = o.kind;
    if (o.lead != null && isFinite(o.lead) && Math.round(o.lead) !== 30) e.l = clamp(Math.round(o.lead), -1, 240);
    if (Array.isArray(o.wd) && o.wd.length) {
      var r = o.wd.map(function (v) { return Math.floor(v); }).filter(function (v, i, a) { return v >= 0 && v <= 6 && a.indexOf(v) === i; });
      if (r.length) { e.r = r; e.e = clamp(Math.floor(Number(o.until)) || day + 83, day, day + 400); }
    }
    var at = calFind(x, key), old = at >= 0 ? x.e[at] : null;
    if (!old) {
      var mine = x.e.filter(function (y) { return y.s === src; }).length;
      if (x.e.length >= R.CAL.max || mine >= (src === 'me' ? R.CAL.mine : R.CAL.per)) { R.calPrune(x, s.day); mine = x.e.filter(function (y) { return y.s === src; }).length; }
      if (x.e.length >= R.CAL.max || mine >= (src === 'me' ? R.CAL.mine : R.CAL.per)) { cal.err = '行事曆放滿了，先刪掉一些舊的行程'; return ''; }
      x.e.push(e);
    } else x.e[at] = e;
    delete x.nt[key];
    if (!st.save()) { if (old) x.e[at] = old; else x.e.pop(); cal.err = '存檔空間不夠'; return ''; }
    W.emit('cal.add', { key: key, day: day, src: src });
    return key;
  };
  cal.del = function (key) {
    var st = stCal(), x = st.get(), i = calFind(x, String(key));
    if (i < 0) return false;
    var old = x.e.splice(i, 1)[0]; delete x.nt[old.k]; delete x.dn[old.k];
    if (!st.save()) { x.e.splice(i, 0, old); return false; }
    W.emit('cal.del', { key: old.k, src: old.s });
    return true;
  };
  // 把某個來源登記的全部拿掉（班表、課表重排時用）；回傳拿掉幾筆
  cal.clear = function (src) {
    var st = stCal(), x = st.get(), n0 = x.e.length;
    x.e = x.e.filter(function (e) { return e.s !== String(src); });
    if (x.e.length !== n0) st.save();
    return n0 - x.e.length;
  };
  cal.has = function (key) { return calFind(stCal().get(), String(key)) >= 0; };
  // 某一天的行程（照時間排；不含節慶，節慶問 NeonNews.fest）
  cal.list = function (day) {
    var s = snapNow(); day = Math.floor(Number(day)); if (!(day >= 1)) day = s ? s.day : 1;
    var x = stCal().get();
    return R.listOn(x.e, day).map(function (e) { e.done = x.dn[e.key] === day; return e; });
  };
  // 接下來幾天的行程（今天還沒過的＋之後的），最多 n 筆
  cal.next = function (n) {
    var s = snapNow(), out = []; if (!s) return out;
    for (var d = s.day; d <= s.day + 14 && out.length < (n || 5); d++) cal.list(d).forEach(function (e) { if (out.length < (n || 5) && !(d === s.day && e.min >= 0 && e.min + e.dur < s.min)) out.push(e); });
    return out;
  };
  cal.done = function (key, day) { var st = stCal(), x = st.get(); if (calFind(x, String(key)) < 0) return false; x.dn[key] = day; return st.save(); };
  cal.count = function () { return stCal().get().e.length; };
  // 從 from 區到 to 區大概要多久（有地鐵導航就問它，沒有就用走路的時間）
  function travelMin(from, to, min) {
    if (!DN[from] || !DN[to] || from === to) return 0;
    try { var T = G.NeonTransit; if (T && typeof T.plan === 'function') { var j = T.plan(from, to, min); if (j && j.ok && j.total > 0) return Math.min(240, Math.round(j.total)); } } catch (e) {}
    return R.travelMin(from, to);
  }
  // 排行程時的檢查：時間衝突、路程、營業時間（規格 14.2）。回傳 [{ tone: 'ok'|'warn', text }]
  function calCheck(e, s) {
    var out = [], list = cal.list(e.day), cf = R.conflicts(list, e);
    if (cf.length) out.push({ tone: 'warn', text: '時間重疊：' + cf.map(function (c) { return c.hm + ' ' + c.n; }).join('、') });
    else if (e.min >= 0) out.push({ tone: 'ok', text: '這個時段沒有別的行程' });
    if (e.min >= 0 && e.dist) {
      var prev = null; list.forEach(function (c) { if (c.key !== e.key && c.min >= 0 && c.min <= e.min && c.dist) prev = c; });
      var from = prev ? prev.dist : (e.day === s.day ? s.dist : ''), t0 = prev ? prev.min + prev.dur : (e.day === s.day ? s.min : -1);
      if (from && from !== e.dist) {
        var tm = travelMin(from, e.dist, Math.max(0, t0));
        if (t0 >= 0 && t0 + tm > e.min) out.push({ tone: 'warn', text: '從' + DN[from] + '過去大約 ' + tm + ' 分鐘，可能會遲到' });
        else out.push({ tone: 'ok', text: '從' + DN[from] + '過去大約 ' + tm + ' 分鐘，最晚 ' + W.hm(Math.max(0, e.min - tm)) + ' 出發' });
      }
    }
    if (e.min >= 0 && e.dist && e.where) {
      var T = G.NeonTransit, hrs = null;
      try { if (T && typeof T.hours === 'function') hrs = T.hours(e.dist, e.where); } catch (er) { hrs = null; }
      if (hrs && !hrs.all && typeof T.isOpen === 'function') { var open = false; try { open = T.isOpen(e.dist, e.where, e.min); } catch (er2) { open = true; } out.push(open ? { tone: 'ok', text: e.where + '那時候有營業' + (hrs.text ? '（' + hrs.text + '）' : '') } : { tone: 'warn', text: e.where + '那時候沒有營業' + (hrs.text ? '（' + hrs.text + '）' : '') }); }
    }
    if (e.day === s.day && e.min >= 0 && e.min < s.min) out.push({ tone: 'warn', text: '這個時間今天已經過了' });
    return out;
  }
  // 到時間提醒（遊戲裡的時間；每筆每天只提醒一次）
  function remind(s) {
    var st = stCal(), x = st.get(); if (!x.e.length) return 0;
    var hit = 0;
    R.listOn(x.e, s.day).forEach(function (e) {
      if (e.min < 0 || e.lead < 0 || x.nt[e.key] === s.day) return;
      var tm = e.dist && e.dist !== s.dist ? travelMin(s.dist, e.dist, s.min) : 0;
      if (s.min < e.min - e.lead - tm) return;
      x.nt[e.key] = s.day; hit++;
      if (s.min > e.min + e.dur) return;   // 已經過了就不吵
      var late = s.min > e.min, text = (late ? '已經開始：' : '行程提醒：') + e.hm + ' ' + e.n + (e.where ? '（' + e.where + '）' : '') + (tm ? '。從這裡到' + DN[e.dist] + '大約 ' + tm + ' 分鐘，該出發了' : '');
      notify('calendar', text);
      W.emit('cal.remind', { key: e.key, day: s.day, min: e.min });
    });
    if (hit) st.save();
    return hit;
  }

  // ================= 畫面：共用 =================
  function css() {
    if (!HAS_DOC || document.getElementById('nnw-css')) return;
    var s = document.createElement('style'); s.id = 'nnw-css';
    s.textContent = [
      '.nui-sh[data-nnw] .nui-chip{min-height:44px;padding:0 15px}',
      '.nnw-sec{font-size:12px;line-height:18px;font-weight:700;letter-spacing:.08em;color:#8FF6FF;margin:18px 2px 6px}',
      '.nnw-mast{display:flex;gap:12px;align-items:center;padding:12px 14px;margin:4px 0 8px;border-radius:18px;background:linear-gradient(110deg,rgba(255,79,216,.16),rgba(65,232,255,.12));box-shadow:inset 0 0 0 1px rgba(190,200,255,.16)}',
      '.nnw-mast .ic{flex:none;width:52px;height:52px}.nnw-mast .ic svg{display:block;width:52px;height:52px}',
      '.nnw-mast .tx{min-width:0}.nnw-mast b{display:block;font-size:16px;line-height:24px;font-weight:900}.nnw-mast span{display:block;font-size:12.5px;line-height:18px;color:#A9B3D8}',
      '.nnw-fx{margin:10px 0;padding:12px 14px;border-radius:16px;background:rgba(155,227,139,.1);box-shadow:inset 0 0 0 1px rgba(155,227,139,.4)}',
      '.nnw-fx.off{background:rgba(255,255,255,.04);box-shadow:inset 0 0 0 1px rgba(190,200,255,.16)}',
      '.nnw-fx b{display:block;font-size:12px;line-height:18px;letter-spacing:.06em;color:#9BE38B}.nnw-fx.off b{color:#A9B3D8}',
      '.nnw-fx div{font-size:14.5px;line-height:22px;color:#F2F4FF;margin-top:2px}.nnw-fx small{display:block;font-size:12.5px;line-height:18px;color:#C9CFEE;margin-top:4px}',
      '.nnw-msg{margin:8px 0;padding:10px 12px;border-radius:14px;font-size:13.5px;line-height:20px;color:#0E2A1A;background:#9BE38B}',
      '.nnw-msg.bad{color:#3A0E0E;background:#FF9C9C}',
      '.nnw-line{display:flex;gap:10px;align-items:center;padding:9px 12px;margin:6px 0;border-radius:14px;background:rgba(0,0,0,.24);box-shadow:inset 0 0 0 1px rgba(190,200,255,.1);font-size:14px;line-height:20px;color:#E6E9FF}',
      '.nnw-line .ic{flex:none;width:30px;height:30px;font-size:20px;line-height:30px;text-align:center}.nnw-line .ic svg{display:block;width:30px;height:30px}',
      '.nnw-line .tx{flex:1;min-width:0}.nnw-line .tx span{display:block;font-size:12px;line-height:17px;color:#9AA3C6}',
      '.nnw-line .rr{flex:none;font-size:13px;color:#C9CFEE;text-align:right}',
      '.nnw-line.ok .rr{color:#9BE38B}.nnw-line.warn{box-shadow:inset 0 0 0 1px rgba(255,216,107,.45)}.nnw-line.warn .rr{color:#FFD86B}',
      '.nnw-hero{display:flex;gap:14px;align-items:center;padding:14px;margin:4px 0 8px;border-radius:20px;background:radial-gradient(circle at 18% 20%,rgba(155,107,255,.4),rgba(65,232,255,.1) 70%);box-shadow:inset 0 0 0 1px rgba(255,255,255,.16)}',
      '.nnw-hero .ic{flex:none;width:76px;height:76px;font-size:50px;line-height:76px;text-align:center}.nnw-hero .ic svg{display:block;width:76px;height:76px}',
      '.nnw-hero .tx{min-width:0}.nnw-hero b{display:block;font-size:22px;line-height:30px;font-weight:900}.nnw-hero span{display:block;font-size:13px;line-height:19px;color:#D5DAF6}',
      '.nnw-nav{display:flex;gap:8px;margin:6px 0}.nnw-nav>*{flex:1;min-width:0;padding:0 6px}',
      '.nnw-cal{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;margin:6px 0}',
      '.nnw-dow{font-size:11.5px;line-height:22px;text-align:center;color:#8F98BE}',
      '.nnw-day{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;min-height:50px;padding:5px 0 3px;border:0;border-radius:12px;font:inherit;color:#E6E9FF;background:rgba(0,0,0,.26);box-shadow:inset 0 0 0 1px rgba(190,200,255,.1);cursor:pointer}',
      '.nnw-day b{font-size:14px;line-height:20px;font-weight:700}.nnw-day i{display:block;font-style:normal;font-size:11px;line-height:14px;height:14px}',
      '.nnw-day em{display:block;font-style:normal;height:5px;margin-top:2px}.nnw-day em u{display:inline-block;width:5px;height:5px;border-radius:3px;margin:0 1px;background:#41E8FF;text-decoration:none;vertical-align:top}',
      '.nnw-day.fest{background:rgba(255,79,216,.16)}.nnw-day.today{box-shadow:inset 0 0 0 2px #8FF6FF}.nnw-day.past{opacity:.55}.nnw-day[disabled]{opacity:.25;cursor:default}',
      '.nnw-blank{min-height:50px}',
      '.nnw-in{display:block;width:100%;box-sizing:border-box;min-height:48px;padding:0 14px;margin:8px 0;border-radius:14px;border:0;font:inherit;font-size:15px;color:#F2F4FF;background:rgba(0,0,0,.32);box-shadow:inset 0 0 0 1px rgba(190,200,255,.2)}',
      '.nnw-time{display:flex;align-items:center;gap:6px;margin:8px 0}.nnw-time>b{flex:none;width:76px;font-family:Orbitron,"Noto Sans TC",sans-serif;font-size:22px;line-height:46px;text-align:center}.nnw-time>.nui-b{flex:1;min-width:0;padding:0 4px;font-size:13px}',
      '.nnw-stamps{display:flex;flex-wrap:wrap;gap:8px;margin:8px 2px}.nnw-stamps i{width:34px;height:34px;border-radius:17px;font-style:normal;font-size:17px;line-height:34px;text-align:center;background:rgba(255,255,255,.06);box-shadow:inset 0 0 0 1px rgba(190,200,255,.2);color:#59618A}',
      '.nnw-stamps i.on{background:linear-gradient(140deg,#FF4FD8,#9B6BFF);color:#fff;box-shadow:none}',
      '.nnw-step{display:flex;gap:10px;align-items:center;padding:7px 4px;font-size:14px;line-height:20px;color:#C9CFEE}.nnw-step i{flex:none;width:22px;height:22px;border-radius:11px;font-style:normal;font-size:13px;line-height:22px;text-align:center;background:rgba(255,255,255,.07);color:#7F88AE}',
      '.nnw-step.on{color:#F2F4FF}.nnw-step.on i{background:#9BE38B;color:#0E2A1A}',
      '.nnw-card{position:relative;margin:10px 0;padding:22px 18px;border-radius:16px;min-height:120px;background:#FBF6EA;color:#3A3048;font-size:17px;line-height:28px;text-align:center;box-shadow:0 10px 26px -12px rgba(0,0,0,.7)}',
      '.nnw-card small{display:block;margin-top:12px;font-size:12px;line-height:18px;color:#8A7FA0}.nnw-card .dc{display:block;font-size:26px;line-height:34px;margin-bottom:8px}',
      '.nnw-adv{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:6px;margin:8px 0}.nnw-adv i{display:block;font-style:normal;min-height:44px;border-radius:10px;font-size:14px;line-height:44px;text-align:center;background:rgba(0,0,0,.28);color:#7F88AE;box-shadow:inset 0 0 0 1px rgba(190,200,255,.12)}',
      '.nnw-adv i.on{background:rgba(155,227,139,.22);color:#9BE38B}.nnw-adv i.now{box-shadow:inset 0 0 0 2px #FFD86B;color:#FFD86B}',
      '.nnw-chart{margin:6px 0 2px;border-radius:16px;background:rgba(0,0,0,.24);box-shadow:inset 0 0 0 1px rgba(190,200,255,.1)}.nnw-chart svg{display:block;width:100%;height:auto}',
      '.nnw-sel[aria-pressed="true"]{box-shadow:inset 0 0 0 2px #8FF6FF;background:rgba(65,232,255,.12)}',
      '.nnw-photo{border-radius:16px;overflow:hidden;margin:8px 0}.nnw-photo svg{display:block;width:100%;height:auto}'
    ].join('\n');
    document.head.appendChild(s);
  }
  function sheet(name, o) { css(); var h = UI().open(o); h.el.setAttribute('data-nnw', name); return h; }
  function el(tag, a, kids) { return UI().el(tag, a, kids); }
  function sec(t) { return el('div', { class: 'nnw-sec', text: t }); }
  function say(h, text, isBad) { var old = h.body.querySelector('.nnw-msg'); if (old) old.remove(); var e = el('div', { class: 'nnw-msg' + (isBad ? ' bad' : ''), role: isBad ? 'alert' : 'status', text: text }); if (h.body.firstChild) h.body.insertBefore(e, h.body.firstChild); else h.body.appendChild(e); h.body.scrollTop = 0; return e; }
  function line(icon, title, sub, right, tone) { var ic = el('div', { class: 'ic', 'aria-hidden': 'true' }); if (icon && /^\s*</.test(icon)) ic.innerHTML = icon; else ic.textContent = icon || ''; return el('div', { class: 'nnw-line' + (tone ? ' ' + tone : '') }, [ic, el('div', { class: 'tx' }, [title, sub ? el('span', { text: sub }) : null]), right != null ? el('div', { class: 'rr', text: String(right) }) : null]); }
  function hero(icon, title, lines) { var ic = el('div', { class: 'ic', 'aria-hidden': 'true' }); if (icon && /^\s*</.test(icon)) ic.innerHTML = icon; else ic.textContent = icon || ''; return el('div', { class: 'nnw-hero' }, [ic, el('div', { class: 'tx' }, [el('b', { text: title })].concat((lines || []).filter(Boolean).map(function (t) { return el('span', { text: t }); })))]); }
  // 還沒進城（標題畫面）時開到這些掛點：說明一下，不做任何事
  function offCity(title) { var N = UI(); if (!N) return null; var h = sheet('off', { kick: 'NEON CITY', title: title, sub: '進城之後才能使用' }); h.body.appendChild(N.p('開始或繼續一段人生、進到城裡之後，這裡才會有內容。')); return h; }
  function coinNow() { var s = snapNow(); return s ? s.coin : 0; }

  // 天氣圖示（程式畫的 SVG）
  function wxSvg(k) {
    var a = '<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">', cloud = '<path d="M20 40h26a10 10 0 0 0 1.500-19.900A14 14 0 0 0 20.500 17 11.500 11.500 0 0 0 20 40z" fill="#C9D3F2"/>';
    if (k === 'rain') return a + cloud + '<path d="M22 46l-3 8M32 46l-3 8M42 46l-3 8" stroke="#41E8FF" stroke-width="3.500" stroke-linecap="round"/></svg>';
    if (k === 'storm') return a + '<path d="M20 38h26a10 10 0 0 0 1.500-19.900A14 14 0 0 0 20.500 15 11.500 11.500 0 0 0 20 38z" fill="#8E97BD"/><path d="M34 36l-8 12h7l-4 11 12-15h-7l4-8z" fill="#FFD86B"/></svg>';
    if (k === 'fog') return a + '<path d="M10 22h36M16 32h40M8 42h38M18 52h30" stroke="#C9D3F2" stroke-width="4" stroke-linecap="round" opacity=".85"/></svg>';
    if (k === 'neon') return a + '<path d="M40 8a16 16 0 1 0 14 24A13 13 0 0 1 40 8z" fill="#B798F0"/><path d="M6 56V40h8v-8h8v10h7V28h9v14h7v-7h8v21z" fill="#FF4FD8" opacity=".85"/><path d="M10 44h2M18 37h2M32 33h2M32 40h2M48 40h2" stroke="#8FF6FF" stroke-width="2" stroke-linecap="round"/></svg>';
    return a + '<circle cx="32" cy="32" r="12" fill="#FFD86B"/><path d="M32 6v8M32 50v8M6 32h8M50 32h8M13.600 13.600l5.700 5.700M44.700 44.700l5.700 5.700M13.600 50.400l5.700-5.700M44.700 19.300l5.700-5.700" stroke="#FFD86B" stroke-width="3.500" stroke-linecap="round"/></svg>';
  }
  var KICON = { '天氣': '🌤️', '節慶': '🎉', '經濟': '💹', '娛樂': '🎬', '職業': '💼', '校園': '🎓', '交通': '🚇', '日常': '☕', '社交': '👋', '懸疑': '🕯️', '人生': '🌱', '城市': '🏙️' };

  // ================= 新霓日報（news.open） =================
  function fxLive(it, now) {
    if (!it.fx) return false;
    if (it.type === 'wx') return it.day === now.day;
    if (it.type === 'fest') return R.festOn(now.day).indexOf(it.fest) >= 0;
    if (it.type === 'event') { if (it.day === now.day) return true; return R.eventsOn(now.day).some(function (e) { return e.id === it.ev; }); }
    return false;
  }
  function readPaper() {
    var s = snapNow(); if (!s) return bad('還沒進城');
    var st = stMain(), x = st.get();
    if (x.rdDay === s.day) return bad('今天的報紙已經讀完了');
    var r = W.apply({ min: 10, mood: 2 }, '', SRC);
    if (!r.ok) return r;
    x.rdDay = s.day; x.rd = [s.day, paperOf(s.day).map(function (it, i) { return i; })];
    st.save();
    try { var L = G.NeonLib; if (L && L.stat) L.stat.inc('news.read', 1); } catch (e) {}
    W.emit('news.read', { day: s.day });
    return { ok: true, err: '' };
  }
  function clipAdd(day, it) {
    var st = stMain(), x = st.get();
    if (x.clip.some(function (c) { return c.d === day && c.t === it.title.slice(0, 40); })) return bad('已經在剪報裡了');
    if (x.clip.length >= 30) return bad('剪報最多留 30 則，先刪掉幾則舊的');
    x.clip.push({ d: day, i: Number(String(it.id).split('.')[1]) || 0, t: it.title.slice(0, 40), c: it.kind });
    return st.save() ? { ok: true, err: '' } : bad('存檔空間不夠');
  }
  function clipHas(day, it) { return stMain().get().clip.some(function (c) { return c.d === day && c.t === it.title.slice(0, 40); }); }
  function openNews(ctx) {
    var N = UI(); if (!N) return null;
    ctx = ctx || {};
    var s = snapNow(); if (!s) return offCity('新霓日報');
    ensureDay(s);
    var view = s.day, cat = '', changed = false;
    var h = sheet('news', { kick: 'NEON DAILY', title: '新霓日報', sub: '', onClose: function () { if (ctx.done) ctx.done(changed); } });
    function draw(note, isBad) {
      if (h.closed) return;
      var now = snapNow(); if (!now) { h.close(); return; }
      if (view > now.day || view < 1) view = now.day;
      h.clear();
      var x = stMain().get(), paper = paperOf(view), isToday = view === now.day, rd = isToday ? readSet(view) : null, wi = R.wxInfo(view, isToday ? now.wx : null), nfx = paper.filter(function (it) { return !!it.fx; }).length;
      h.setTitle('新霓日報', W.cal(view).text);
      h.body.appendChild(el('div', { class: 'nnw-mast' }, [el('div', { class: 'ic', html: wxSvg(wi.k) }), el('div', { class: 'tx' }, [
        el('b', { text: (isToday ? '今天' : R.md(view)) + ' · ' + wi.n + ' ' + wi.lo + '°–' + wi.hi + '°' }),
        el('span', { text: paper.length + ' 則新聞，其中 ' + nfx + ' 則有實際影響' + (isToday ? ' · 未讀 ' + Math.max(0, paper.length - rd.length) : ' · 過期的報紙') })])]));
      var days = [];
      for (var d = now.day; d >= Math.max(1, now.day - 6); d--) days.push([d, d === now.day ? '今天' : d === now.day - 1 ? '昨天' : R.md(d)]);
      if (days.length > 1) h.body.appendChild(N.chips(days, view, function (v) { view = v; cat = ''; draw(); }));
      var cats = [];
      paper.forEach(function (it) { if (cats.indexOf(it.kind) < 0) cats.push(it.kind); });
      if (cat && cat !== '*' && cats.indexOf(cat) < 0) cat = '';
      h.body.appendChild(N.chips([['', '全部 ' + paper.length], ['*', '有影響 ' + nfx]].concat(cats.map(function (c) { return [c, c]; })), cat, function (v) { cat = v; draw(); }));
      paper.forEach(function (it, ix) {
        if (cat === '*' ? !it.fx : cat && it.kind !== cat) return;
        var r = N.row({ icon: KICON[it.kind] || '📰', title: it.title, sub: it.kind + ' · ' + it.hm + (it.fx ? ' · 影響：' + it.fx.text : ''), right: it.fx ? '有影響' : rd && rd.indexOf(ix) < 0 ? '未讀' : '›', run: function () { openArticle(view, it, ix, function () { draw(); }); } });
        r.setAttribute('data-k', 'news.' + ix); r.setAttribute('data-type', it.type);
        h.body.appendChild(r);
      });
      if (isToday) {
        var done = x.rdDay === now.day, ck = done ? { ok: true } : W.can({ min: 10, mood: 2 });
        h.body.appendChild(sec('讀報'));
        var b = N.btn(done ? '今天的報紙讀完了' : '坐下來把報紙讀完（10 分鐘，心情 +2）', function () { var r2 = readPaper(); if (r2.ok) { changed = true; draw('你把今天的新霓日報從頭到尾讀了一遍。'); } else draw(r2.err, true); }, { primary: !done, dis: done || !ck.ok, why: done ? '' : ck.err });
        b.setAttribute('data-k', 'news.read'); h.body.appendChild(b);
      }
      h.body.appendChild(sec('其他'));
      h.body.appendChild(N.row({ icon: '✂️', title: '我的剪報', sub: x.clip.length ? '收了 ' + x.clip.length + ' 則' : '看到想留下來的新聞，可以收進這裡', right: x.clip.length + '／30', run: function () { openClips(function () { draw(); }); } }));
      h.body.appendChild(N.row({ icon: '🌤️', title: '天氣預報', sub: '今天與未來五天', run: function () { openWx({}); } }));
      h.body.appendChild(N.row({ icon: '🗓️', title: '行事曆', sub: '節慶、行程與提醒', run: function () { openCal({}); } }));
      h.body.appendChild(N.note('標著「有影響」的新聞會真的改變城裡的數值（物價、人潮、薪資、經驗、類股…），影響和期限都寫在新聞裡。其餘是專欄和生活消息。'));
      if (note) say(h, note, isBad);
    }
    draw();
    return h;
  }
  function openArticle(day, it, ix, onBack) {
    var N = UI(), now = snapNow(); if (!N || !now) return null;
    var h = sheet('article', { kick: 'NEON DAILY · ' + it.kind, title: it.title, sub: R.mdw(day) + ' · ' + it.hm, back: true, closeLabel: '返回', onClose: function () { if (onBack) onBack(); } });
    if (ix >= 0) markRead(day, ix);
    function draw(note, isBad) {
      if (h.closed) return;
      h.clear();
      String(it.body || '').split('\n').filter(Boolean).forEach(function (t) { h.body.appendChild(N.p(t)); });
      if (it.fx) {
        var live = fxLive(it, snapNow() || now);
        h.body.appendChild(el('div', { class: 'nnw-fx' + (live ? '' : ' off'), 'data-k': 'fx' }, [el('b', { text: '這則新聞的實際影響' }), el('div', { text: it.fx.text }), el('small', { text: '期限：' + it.fx.until }), el('small', { text: live ? '現在生效中' : '已經結束，數值回到平常' })]));
      }
      if (it.type === 'fest' || it.type === 'soon') h.body.appendChild(N.btn('看節慶說明', function () { openFestInfo({ arg: { fest: it.fest } }); }, { once: false }));
      if (it.type === 'wx') h.body.appendChild(N.btn('看天氣預報', function () { openWx({}); }, { once: false }));
      if (it.type === 'market' || (it.type === 'event' && /類股/.test(it.title))) {
        var hasStock = W.ui.has('stock.board');
        h.body.appendChild(N.btn(hasStock ? '打開證券行情' : '證券行情 · ' + SOON, function () { W.ui.open('stock.board', {}); }, { once: false, dis: !hasStock }));
      }
      var got = clipHas(day, it), cb = N.btn(got ? '已經在剪報裡' : '收進剪報', function () { var r = clipAdd(day, it); draw(r.ok ? '收進剪報了。' : r.err, !r.ok); }, { dis: got });
      cb.setAttribute('data-k', 'clip'); cb.style.marginTop = '10px'; h.body.appendChild(cb);
      if (note) say(h, note, isBad);
    }
    draw();
    return h;
  }
  function openClips(onBack) {
    var N = UI(); if (!N) return null;
    var h = sheet('clips', { kick: 'NEON DAILY', title: '我的剪報', sub: '', back: true, closeLabel: '返回', onClose: function () { if (onBack) onBack(); } });
    function draw() {
      if (h.closed) return;
      h.clear();
      var st = stMain(), x = st.get();
      h.setTitle('我的剪報', x.clip.length + '／30 則');
      if (!x.clip.length) { h.body.appendChild(N.p('還沒有剪報。在新聞裡按「收進剪報」，就會留在這裡。')); return; }
      x.clip.slice().reverse().forEach(function (c) {
        h.body.appendChild(N.card({ code: R.md(c.d) + ' · ' + c.c, title: c.t, art: KICON[c.c] || '📰', actions: [
          { n: '再讀一次', sub: '第 ' + c.d + ' 天的報紙', run: function () { var it = null; paperOf(c.d).forEach(function (p) { if (p.title.slice(0, 40) === c.t) it = p; }); openArticle(c.d, it || { id: 'n' + c.d + '.' + c.i, day: c.d, kind: c.c, type: 'col', title: c.t, body: '這則新聞的內文已經歸檔，只留下標題。', hm: '', fx: null }, -1, draw); } },
          { n: '從剪報拿掉', sub: '只是不再保留，不影響任何東西', once: true, run: function () { var i = x.clip.indexOf(c); if (i >= 0) { x.clip.splice(i, 1); st.save(); } draw(); } }] }));
      });
    }
    draw();
    return h;
  }

  // ================= 天氣（wx.open） =================
  function wxChart(list) {
    var Wd = 340, Ht = 120, n = list.length, lo = 99, hi = -99, i;
    for (i = 0; i < n; i++) { lo = Math.min(lo, list[i].lo); hi = Math.max(hi, list[i].hi); }
    var span = Math.max(4, hi - lo), X = function (ix) { return 30 + ix * (Wd - 60) / Math.max(1, n - 1); }, Y = function (v) { return 24 + (hi - v) * (Ht - 58) / span; };
    var pH = '', pL = '', dots = '';
    for (i = 0; i < n; i++) {
      var x = Math.round(X(i)), yh = Math.round(Y(list[i].hi)), yl = Math.round(Y(list[i].lo));
      pH += (i ? ' ' : '') + x + ',' + yh; pL += (i ? ' ' : '') + x + ',' + yl;
      dots += '<circle cx="' + x + '" cy="' + yh + '" r="4" fill="#FF8FE4"/><circle cx="' + x + '" cy="' + yl + '" r="4" fill="#8FF6FF"/>' +
        '<text x="' + x + '" y="' + (yh - 8) + '" text-anchor="middle" font-size="11" fill="#FFD3F4">' + list[i].hi + '°</text><text x="' + x + '" y="' + (yl + 16) + '" text-anchor="middle" font-size="11" fill="#BFF8FF">' + list[i].lo + '°</text>' +
        '<text x="' + x + '" y="' + (Ht - 6) + '" text-anchor="middle" font-size="11" fill="#A9B3D8">' + (i ? W.cal(list[i].day).d + '日' : '今天') + '</text>';
    }
    return '<svg viewBox="0 0 ' + Wd + ' ' + Ht + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="今天與未來五天的最高、最低溫"><polyline points="' + pH + '" fill="none" stroke="#FF4FD8" stroke-width="2.500" stroke-linejoin="round"/><polyline points="' + pL + '" fill="none" stroke="#41E8FF" stroke-width="2.500" stroke-linejoin="round"/>' + dots + '</svg>';
  }
  function forecast(s, n) { var out = []; for (var i = 0; i <= n; i++) out.push(R.wxInfo(s.day + i, i ? null : s.wx)); return out; }
  function openWx(ctx) {
    var N = UI(); if (!N) return null;
    ctx = ctx || {};
    var s = snapNow(); if (!s) return offCity('天氣');
    ensureDay(s);
    var changed = false;
    var h = sheet('wx', { kick: 'NEON WEATHER', title: '天氣', sub: W.cal(s.day).text, onClose: function () { if (ctx.done) ctx.done(changed); } });
    function draw() {
      if (h.closed) return;
      var now = snapNow(); if (!now) { h.close(); return; }
      h.clear();
      var fc = forecast(now, 5), t = fc[0], se = R.seasonOf(now.day), x = stMain().get(), on = !x.opt || x.opt.rain !== false;
      h.body.appendChild(hero(wxSvg(t.k), '今天 · ' + t.n, [t.lo + '°–' + t.hi + '° · 降雨機率 ' + t.rain + '%', t.tip + (t.note ? '。' + t.note : '')]));
      h.body.appendChild(line('👥', '對城裡的影響', t.crowd === 1 ? '今天的天氣不影響人潮' : (t.crowd < 1 ? '天氣不好，出門的人比較少' : '夜景很美，出來走走的人變多'), t.crowd === 1 ? '人潮照常' : '人潮 ' + pct(t.crowd), t.crowd === 1 ? '' : 'ok'));
      h.body.appendChild(sec('未來五天預報'));
      h.body.appendChild(el('div', { class: 'nnw-chart', html: wxChart(fc) }));
      fc.slice(1).forEach(function (w) { var e = line(wxSvg(w.k), R.mdw(w.day), '降雨 ' + w.rain + '% · ' + w.tip + (w.snow ? '・可能飄雪' : w.hot ? '・高溫' : ''), w.n + ' ' + w.lo + '°–' + w.hi + '°'); e.setAttribute('data-k', 'fc'); h.body.appendChild(e); });
      h.body.appendChild(N.note('未來五天是氣象預報，實際天氣以當天早上為準。'));
      h.body.appendChild(sec('提醒'));
      var tr = N.row({ icon: '☔', title: '下雨天早上提醒我帶傘', sub: on ? '開著：下雨或雷雨的早上會收到一則通知' : '關著：不會提醒', right: on ? '開' : '關', run: function () { var st = stMain(), y = st.get(); if (!isObj(y.opt)) y.opt = {}; y.opt.rain = !on; st.save(); changed = true; draw(); } });
      tr.setAttribute('data-k', 'wx.rain'); h.body.appendChild(tr);
      h.body.appendChild(sec('這一季'));
      h.body.appendChild(hero(se.art, se.n + ' · ' + se.title, [se.desc]));
      h.body.appendChild(N.kv([['這一季的活動', se.acts.join('、')], ['限定物品', se.items.join('、')]]));
      h.body.appendChild(N.row({ icon: se.art, title: '逛' + se.stalls[0].n, sub: '季節限定的商品和活動', run: function () { openStall({ arg: { fest: se.id } }); } }));
      h.body.appendChild(N.row({ icon: '🗓️', title: '行事曆', sub: '看哪一天有節慶和行程', run: function () { openCal({}); } }));
    }
    draw();
    return h;
  }

  // ================= 行事曆（cal.open） =================
  var SRCN = { me: '自己排的', job: '班表', career: '班表', school: '課表', club: '社團', idol: '演藝行程', biz: '店鋪', housing: '住處', npc: '跟朋友的約定', social: '聚會', event: '活動', studio: '創作', life: '生活', pets: '寵物', travel: '旅行', news: '節慶提醒', transit: '交通', money: '財務', tech: '科技', cases: '事件', mall: '商場', guide: '指南' };
  var WDS = ['日', '一', '二', '三', '四', '五', '六'];
  var LEADS = [[-1, '不提醒'], [0, '準時'], [10, '提前 10 分'], [30, '提前 30 分'], [60, '提前 1 小時']];
  var DURS = [[30, '30 分'], [60, '1 小時'], [120, '2 小時'], [180, '3 小時'], [240, '4 小時']];
  function srcName(s) { return SRCN[String(s).split('.')[0]] || '其他系統登記的'; }
  function leadText(l) { return l < 0 ? '不提醒' : l === 0 ? '準時提醒' : '提前 ' + l + ' 分鐘提醒'; }
  function durText(u) { return u % 60 === 0 ? (u / 60) + ' 小時' : u + ' 分鐘'; }
  function isBday(s, day) { var b = s && s.me && s.me.bday, c = W.cal(day); return Array.isArray(b) && b[0] === c.m && b[1] === c.d; }
  function locIndex(dist, name) { try { var ds = W.H.dists(); for (var i = 0; i < ds.length; i++) if (ds[i].k === dist) for (var j = 0; j < ds[i].locs.length; j++) if (ds[i].locs[j].n === name) return j; } catch (e) {} return -1; }
  function dayWord(day, today) { return day === today ? '今天' : day === today + 1 ? '明天' : day === today - 1 ? '昨天' : day > today ? (day - today) + ' 天後' : (today - day) + ' 天前'; }

  function openCal(ctx) {
    var N = UI(); if (!N) return null;
    ctx = ctx || {};
    var s0 = snapNow(); if (!s0) return offCity('行事曆');
    ensureDay(s0);
    var c0 = W.cal(s0.day), vy = c0.y, vm = c0.m, sel = s0.day, changed = false;
    if (ctx.arg && isFinite(Number(ctx.arg.day)) && Number(ctx.arg.day) >= 1) { sel = Math.floor(Number(ctx.arg.day)); vy = W.cal(sel).y; vm = W.cal(sel).m; }
    var h = sheet('cal', { kick: 'CALENDAR', title: '行事曆', sub: '', onClose: function () { if (ctx.done) ctx.done(changed); } });
    function go(dm) { vm += dm; if (vm < 1) { vm = 12; vy--; } if (vm > 12) { vm = 1; vy++; } if (vy < 1) { vy = 1; vm = 4; } var a = W.cal.of(vy, vm, 1), b = a + R.mlen(vm) - 1; if (sel < a || sel > b) sel = Math.max(1, a); draw(); }
    function draw(note, isBad) {
      if (h.closed) return;
      var s = snapNow(); if (!s) { h.close(); return; }
      h.clear();
      var x = stCal().get(), first = W.cal.of(vy, vm, 1), len = R.mlen(vm), today = s.day, i;
      h.setTitle('行事曆', '今天是 ' + W.cal(today).text);
      // 月份切換
      var nav = el('div', { class: 'nnw-nav' });
      var bp = N.btn('‹ 上個月', function () { go(-1); }, { once: false, dis: first <= 1 }), bt = N.btn('回到今天', function () { var c = W.cal(snapNow().day); vy = c.y; vm = c.m; sel = c.day; draw(); }, { once: false }), bn = N.btn('下個月 ›', function () { go(1); }, { once: false, dis: first - today > 400 });
      bp.setAttribute('data-k', 'cal.prev'); bt.setAttribute('data-k', 'cal.today'); bn.setAttribute('data-k', 'cal.next');
      nav.appendChild(bp); nav.appendChild(bt); nav.appendChild(bn);
      h.body.appendChild(el('div', { class: 'nnw-sec', 'data-k': 'cal.month', text: '市民' + (vy === 1 ? '元' : vy) + '年 ' + vm + ' 月 · ' + SBY[W.cal(Math.max(1, first + 14)).season].n }));
      h.body.appendChild(nav);
      // 月曆
      var grid = el('div', { class: 'nnw-cal', role: 'grid', 'aria-label': vm + ' 月的月曆' });
      WDS.forEach(function (w) { grid.appendChild(el('div', { class: 'nnw-dow', text: w })); });
      for (i = 0; i < R.wd(first); i++) grid.appendChild(el('div', { class: 'nnw-blank' }));
      for (i = 0; i < len; i++) (function (day, dn) {
        var fs = day >= 1 ? R.festOn(day) : [], n = day >= 1 ? R.listOn(x.e, day).length : 0, bd = day >= 1 && isBday(s, day), dots = '';
        for (var k = 0; k < Math.min(3, n); k++) dots += '<u></u>';
        var cell = el('button', { class: 'nnw-day' + (fs.length ? ' fest' : '') + (day === today ? ' today' : '') + (day < today ? ' past' : '') + (day === sel ? ' nnw-sel' : ''), type: 'button', 'data-day': day, 'aria-pressed': String(day === sel),
          'aria-label': vm + '月' + dn + '日' + (day === today ? '，今天' : '') + (fs.length ? '，' + fs.map(function (id) { return FBY[id].n; }).join('、') : '') + (bd ? '，你的生日' : '') + (n ? '，' + n + ' 個行程' : '') },
          [el('b', { text: String(dn) }), el('i', { text: bd ? '🎂' : fs.length ? FBY[fs[0]].art : '' }), el('em', { html: dots })]);
        if (day < 1) cell.disabled = true;
        cell.addEventListener('click', function () { if (cell.disabled) return; sel = day; draw(); });
        grid.appendChild(cell);
      })(first + i, i + 1);
      h.body.appendChild(grid);
      // 選到的那一天
      var c = W.cal(sel), list = cal.list(sel), fsel = R.festOn(sel);
      h.body.appendChild(el('div', { class: 'nnw-sec', 'data-k': 'cal.sel', text: c.m + '月' + c.d + '日 ' + c.wdName + ' · ' + dayWord(sel, today) }));
      if (sel >= today && sel <= today + 5) { var wi = R.wxInfo(sel, sel === today ? s.wx : null); h.body.appendChild(line(wxSvg(wi.k), (sel === today ? '天氣：' : '預報：') + wi.n + ' ' + wi.lo + '°–' + wi.hi + '°', wi.tip, '降雨 ' + wi.rain + '%')); }
      if (isBday(s, sel)) h.body.appendChild(line('🎂', '你的生日', '這一天是你的生日', ''));
      fsel.forEach(function (id) { var f = FBY[id], st = R.festState(id, sel); h.body.appendChild(N.row({ icon: f.art, title: f.n + '（第 ' + st.nth + ' 天，共 ' + st.len + ' 天）', sub: '會場：' + f.place, run: function () { openFestInfo({ arg: { fest: id } }); } })); });
      R.eventsOn(sel).forEach(function (e) { if (sel > today || !e.dur) return; h.body.appendChild(line('📰', e.eff, e.title, e.until > sel ? '到 ' + R.md(e.until) : '只有這天')); });
      list.forEach(function (e) {
        var r = N.row({ icon: KART[e.kind] || '📝', title: (e.hm ? e.hm + ' ' : '整天 ') + e.n, sub: e.kind + (e.where ? ' · ' + e.where : e.dist ? ' · ' + DN[e.dist] : '') + ' · ' + srcName(e.src) + (e.repeat ? ' · 每週' : ''), right: e.done ? '✓ 完成' : '›', run: function () { openEntry(e, function (ch) { if (ch) changed = true; draw(); }); } });
        r.setAttribute('data-k', 'cal.e'); r.setAttribute('data-key', e.key);
        h.body.appendChild(r);
      });
      if (!list.length) h.body.appendChild(N.note(sel < today ? '這一天沒有留下行程。' : '這一天還沒有行程。'));
      var ab = N.btn('在這一天新增行程', function () { openCalAdd(sel, function (key) { if (key) { changed = true; draw('已經記進行事曆。'); } else draw(); }); }, { primary: true, once: false, dis: sel < today, why: sel < today ? '過去的日子不能再排' : '' });
      ab.setAttribute('data-k', 'cal.add'); h.body.appendChild(ab);
      // 接下來
      var nx = cal.next(5).filter(function (e) { return e.day !== sel; });
      if (nx.length) {
        h.body.appendChild(sec('接下來的行程'));
        nx.forEach(function (e) { h.body.appendChild(N.row({ icon: KART[e.kind] || '📝', title: R.md(e.day) + ' ' + (e.hm || '整天') + ' ' + e.n, sub: dayWord(e.day, today) + ' · ' + srcName(e.src), run: function () { sel = e.day; var cc = W.cal(sel); vy = cc.y; vm = cc.m; draw(); } })); });
      }
      // 節慶倒數
      var nf = R.festNext(today);
      h.body.appendChild(sec('節慶'));
      if (nf) h.body.appendChild(N.row({ icon: FBY[nf.id].art, title: '下一個節慶：' + FBY[nf.id].n, sub: R.md(nf.day) + ' 開始，還有 ' + nf['in'] + ' 天', right: nf['in'] + ' 天', run: function () { openFestInfo({ arg: { fest: nf.id } }); } }));
      h.body.appendChild(N.row({ icon: '🎉', title: '十二個節慶一覽', sub: '日期、會場、限定活動', run: function () { openFestInfo({ arg: { list: true } }); } }));
      h.body.appendChild(N.note('行事曆上有 ' + x.e.length + ' 筆行程（最多 ' + R.CAL.max + ' 筆）。提醒是照遊戲裡的時間，到了會出現在手機通知；其他系統登記的班表、課表也會出現在這裡。'));
      if (note) say(h, note, isBad);
    }
    draw();
    return h;
  }

  // 一筆行程的內容
  function openEntry(e, onBack) {
    var N = UI(); if (!N) return null;
    var changed = false;
    var h = sheet('entry', { kick: 'CALENDAR · ' + e.kind, title: e.n, sub: R.mdw(e.day), back: true, closeLabel: '返回', onClose: function () { if (onBack) onBack(changed); } });
    function draw(note, isBad) {
      if (h.closed) return;
      var s = snapNow(); if (!s) { h.close(); return; }
      h.clear();
      if (!cal.has(e.key)) { h.body.appendChild(N.p('這筆行程已經不在行事曆上了。')); return; }
      var cur = null; cal.list(e.day).forEach(function (y) { if (y.key === e.key) cur = y; });
      if (cur) e = cur;
      h.body.appendChild(N.kv([['日期', W.cal(e.day).text], ['時間', e.min >= 0 ? e.hm + '–' + W.hm(Math.min(1440, e.min + e.dur)) + '（' + durText(e.dur) + '）' : '整天'], ['類型', e.kind], ['地點', e.where ? (e.dist ? DN[e.dist] + '・' : '') + e.where : e.dist ? DN[e.dist] : '沒有指定'], ['來源', srcName(e.src)], ['提醒', e.min >= 0 ? leadText(e.lead) : '整天的事項，早上會一起提醒'], ['重複', e.repeat ? '每週重複' : '只有這一天'], ['狀態', e.done ? '已經完成' : e.day < s.day ? '已經過了' : '還沒完成']]));
      if (e.day >= s.day) calCheck(e, s).forEach(function (cx) { h.body.appendChild(line(cx.tone === 'ok' ? '✅' : '⚠️', cx.text, '', '', cx.tone === 'ok' ? 'ok' : 'warn')); });
      if (e.day === s.day && !e.done) { var db = N.btn('標記為完成', function () { if (cal.done(e.key, e.day)) { changed = true; draw('標記完成了。'); } else draw('沒有存成功', true); }, { primary: true }); db.setAttribute('data-k', 'cal.done'); h.body.appendChild(db); }
      if (e.dist) {
        var T = G.NeonTransit, ok = !!(T && T.open && typeof T.open.nav === 'function');
        var nb = N.btn(ok ? '打開導航' : '導航 · ' + SOON, function () { var ix = e.where ? locIndex(e.dist, e.where) : -1; try { if (ix >= 0 && typeof T.open.place === 'function') T.open.place(e.dist, ix); else T.open.nav(); } catch (er) { warn('導航打不開', er); } }, { once: false, dis: !ok });
        nb.style.marginTop = '8px'; h.body.appendChild(nb);
      }
      if (e.src === 'me') { var del = N.btn('刪除這筆行程', function () { if (cal.del(e.key)) { changed = true; h.close(); } else draw('沒有刪成功', true); }); del.setAttribute('data-k', 'cal.del'); del.style.marginTop = '8px'; h.body.appendChild(del); }
      else h.body.appendChild(N.note('這筆是「' + srcName(e.src) + '」登記的，要調整請到原本安排的地方處理。'));
      if (note) say(h, note, isBad);
    }
    draw();
    return h;
  }

  // 新增行程：類型、名稱、時間、長度、地點、提醒、重複；存之前先看有沒有衝突、路程夠不夠、那裡有沒有開
  function openCalAdd(day, onDone) {
    var N = UI(); if (!N) return null;
    var s0 = snapNow(); if (!s0) return null;
    var f = { kind: '自訂', n: '', allDay: false, min: day === s0.day ? Math.min(1380, Math.ceil((s0.min + 30) / 30) * 30) : 600, dur: 60, dist: '', where: '', lead: 30, weekly: false }, saved = '';
    var h = sheet('caladd', { kick: 'CALENDAR', title: '新增行程', sub: R.mdw(day), back: true, closeLabel: '返回', onClose: function () { if (onDone) onDone(saved); } });
    function entryOf() { return { key: '', day: day, min: f.allDay ? -1 : f.min, hm: f.allDay ? '' : W.hm(f.min), dur: f.dur, dist: f.dist, where: f.where, n: f.n || f.kind }; }
    function draw(note, isBad) {
      if (h.closed) return;
      var s = snapNow(); if (!s) { h.close(); return; }
      h.clear();
      h.body.appendChild(sec('類型'));
      h.body.appendChild(N.chips(KINDS.map(function (k) { return [k, KART[k] + ' ' + k]; }), f.kind, function (v) { f.kind = v; draw(); }));
      h.body.appendChild(sec('名稱'));
      var inp = el('input', { class: 'nnw-in', type: 'text', maxlength: '24', placeholder: '不填就用類型當名稱，例如「' + f.kind + '」', 'aria-label': '行程名稱', 'data-k': 'cal.name' });
      inp.value = f.n; inp.addEventListener('input', function () { f.n = str(inp.value, 24); });
      h.body.appendChild(inp);
      h.body.appendChild(sec('時間'));
      h.body.appendChild(N.chips([[false, '指定時間'], [true, '整天']], f.allDay, function (v) { f.allDay = v; draw(); }));
      if (!f.allDay) {
        var tb = function (label, d, k) { var b = N.btn(label, function () { f.min = clamp(f.min + d, 0, 1430); draw(); }, { once: false }); b.setAttribute('data-k', k); b.setAttribute('aria-label', (d < 0 ? '提早 ' : '延後 ') + Math.abs(d) + ' 分鐘'); return b; };
        h.body.appendChild(el('div', { class: 'nnw-time' }, [tb('−1時', -60, 'cal.h-'), tb('−10分', -10, 'cal.m-'), el('b', { 'data-k': 'cal.time', text: W.hm(f.min) }), tb('+10分', 10, 'cal.m+'), tb('+1時', 60, 'cal.h+')]));
        h.body.appendChild(sec('長度'));
        h.body.appendChild(N.chips(DURS, f.dur, function (v) { f.dur = v; draw(); }));
      }
      h.body.appendChild(sec('地點（可以不選）'));
      h.body.appendChild(N.chips([['', '不指定']].concat(DKEYS.map(function (k) { return [k, DN[k]]; })), f.dist, function (v) { f.dist = v; f.where = ''; draw(); }));
      if (f.dist) h.body.appendChild(N.chips([['', '整個' + DN[f.dist]]].concat((W.LOCS[f.dist] || []).map(function (n) { return [n, n]; })), f.where, function (v) { f.where = v; draw(); }));
      if (!f.allDay) {
        h.body.appendChild(sec('提醒'));
        h.body.appendChild(N.chips(LEADS, f.lead, function (v) { f.lead = v; draw(); }));
      }
      h.body.appendChild(sec('重複'));
      h.body.appendChild(N.chips([[false, '只有這一天'], [true, '每' + W.cal(day).wdName + '（12 週）']], f.weekly, function (v) { f.weekly = v; draw(); }));
      h.body.appendChild(sec('排進去之前'));
      var checks = calCheck(entryOf(), s);
      if (!checks.length) h.body.appendChild(line('✅', f.allDay ? '整天的事項不會跟別的行程衝突' : '沒有需要注意的地方', '', '', 'ok'));
      checks.forEach(function (cx) { var ln = line(cx.tone === 'ok' ? '✅' : '⚠️', cx.text, '', '', cx.tone === 'ok' ? 'ok' : 'warn'); ln.setAttribute('data-k', 'cal.check.' + cx.tone); h.body.appendChild(ln); });
      var sb = N.btn('存進行事曆', function () {
        var key = cal.add({ day: day, hm: f.allDay ? null : f.min, n: f.n || f.kind, src: 'me', dur: f.dur, dist: f.dist, where: f.where, kind: f.kind, lead: f.lead, wd: f.weekly ? [R.wd(day)] : null, until: f.weekly ? day + 77 : null });
        if (key) { saved = key; h.close(); } else draw(cal.err || '沒有存成功', true);
      }, { primary: true });
      sb.setAttribute('data-k', 'cal.save'); sb.style.marginTop = '12px'; h.body.appendChild(sb);
      h.body.appendChild(N.note('有衝突也可以照樣存，只是到時候要自己取捨。行程本身不會自動幫你做事，也不會給任何獎勵。'));
      if (note) say(h, note, isBad);
    }
    draw();
    return h;
  }

  // ================= 節慶說明（fest.info） =================
  var TYPEN = { d: '裝飾・可以布置到家裡', f: '點心・可以吃', k: '紀念品', g: '禮物・可以送人', b: '福袋・內容固定' };
  var SEASONMON = { spring: '3 月到 5 月', summer: '6 月到 8 月', autumn: '9 月到 11 月', winter: '12 月到隔年 2 月' };
  var STYLEART = { plain: '', star: '⭐', flower: '🌼', snow: '❄️' };
  function peek(key) { var p = stFest().get().f[key]; return isObj(p) && isObj(p.d) ? p : { st: 0, d: {}, buy: 0, ph: 0, rd: 0 }; }
  function argFest(ctx) { var a = ctx && ctx.arg, id = typeof a === 'string' ? a : isObj(a) ? (a.fest || a.id || a.k || '') : ''; return R.fest(String(id)) || null; }
  function defaultFest(s, ctx) {
    var on = R.festOn(s.day).map(function (id) { return FBY[id]; });
    if (on.length) { var here = on.filter(function (f) { return !whereWhy(f, ctx, s); }); return here[0] || on[0]; }
    var nx = R.festNext(s.day); return nx ? FBY[nx.id] : FEST[0];
  }
  function festDates(f) { if (f.season) return SEASONMON[f.sk]; return f.from[0] + '月' + f.from[1] + '日' + (f.from[0] === f.to[0] && f.from[1] === f.to[1] ? '' : ' 到 ' + f.to[0] + '月' + f.to[1] + '日'); }
  function useText(u) { var a = []; if (!isObj(u)) return ''; if (u.food) a.push('飽食 +' + u.food); if (u.mood) a.push('心情 +' + u.mood); if (u.en) a.push('精力 +' + u.en); return a.join('、'); }
  // 這個節慶所有的限定收藏：[{ id, n, how }]
  function collList(f, day) {
    var out = [], key = fairOn(f, day) ? progKey(f, day) : '';
    R.goods(f).forEach(function (g) { if (g.type !== 'b') out.push({ id: R.collId(f, g.key), n: g.n, how: '在' + f.stalls[0].n + '買' }); });
    (f.stalls || []).forEach(function (st) {
      if (st.kind === 'mini' && st.prize) out.push({ id: R.collId(f, st.k), n: st.prize[0], how: st.n + '拿到 60 分以上' });
      if (st.kind === 'write') out.push({ id: R.collId(f, st.k), n: st.item, how: st.n });
      if (st.kind === 'quiz') out.push({ id: R.collId(f, 'quiz'), n: f.n + '問答滿分章', how: st.n + '三題全對' });
    });
    out.push({ id: key ? 'fest.' + f.id + '.keep.' + key.split('.')[1] : '', n: f.keep[0], how: '集滿 ' + R.stampNeed(f) + ' 個印章' });
    return out;
  }
  function stampsEl(f, p) { var need = R.stampNeed(f), box = el('div', { class: 'nnw-stamps', role: 'img', 'aria-label': '印章 ' + Math.min(need, p.st | 0) + '／' + need }); for (var i = 0; i < need; i++) box.appendChild(el('i', { class: i < (p.st | 0) ? 'on' : '', text: i < (p.st | 0) ? f.art : String(i + 1) })); return box; }
  function redeemBtn(f, p, on, ctx, after2) {
    var N = UI(), need = R.stampNeed(f), have = p.st | 0;
    var b = N.btn(p.rd ? '今年已經換過「' + f.keep[0] + '」' : '用 ' + need + ' 個印章換「' + f.keep[0] + '」', function () { var r = doRedeem(f, ctx); after2(r); }, { primary: !p.rd && have >= need && on, dis: !!p.rd || have < need || !on, why: p.rd ? '' : !on ? '節慶期間才能換' : have < need ? '還差 ' + (need - have) + ' 個' : '' });
    b.setAttribute('data-k', 'fest.redeem');
    return b;
  }
  function openFestList(ctx) {
    var N = UI(), s = snapNow(); if (!N || !s) return null;
    var h = sheet('festlist', { kick: 'FESTIVALS', title: '十二個節慶', sub: '照遊戲裡的日曆，每年都會再來一次', back: !!(ctx && ctx.sub), onClose: function () { if (ctx && ctx.done) ctx.done(false); } });
    var rows = FEST.map(function (f) { return { f: f, st: R.festState(f.id, s.day) }; }).sort(function (a, b) { return (a.st.on ? 0 : a.st['in']) - (b.st.on ? 0 : b.st['in']) || a.f.ix - b.f.ix; });
    rows.forEach(function (x) {
      var r = N.row({ icon: x.f.art, title: x.f.n, sub: festDates(x.f) + ' · ' + x.f.place + ' · ' + x.f.play, right: x.st.on ? '進行中' : x.st['in'] + ' 天後', run: function () { openFestInfo({ arg: { fest: x.f.id }, venue: ctx && ctx.venue, sub: true }); } });
      r.setAttribute('data-k', 'fest.' + x.f.id); h.body.appendChild(r);
    });
    var se = R.seasonOf(s.day);
    h.body.appendChild(sec('這一季'));
    h.body.appendChild(N.row({ icon: se.art, title: se.n + '・' + se.title, sub: se.acts.join('、'), run: function () { openFestInfo({ arg: { fest: se.id }, venue: ctx && ctx.venue, sub: true }); } }));
    return h;
  }
  function openFestInfo(ctx) {
    var N = UI(); if (!N) return null;
    ctx = ctx || {};
    var s0 = snapNow(); if (!s0) return offCity('節慶');
    ensureDay(s0);
    if (isObj(ctx.arg) && ctx.arg.list) return openFestList(ctx);
    var f = argFest(ctx) || defaultFest(s0, ctx), changed = false;
    var h = sheet('fest', { kick: f.en, title: f.n, sub: '', back: !!ctx.sub, closeLabel: ctx.sub ? '返回' : '關閉', onClose: function () { if (ctx.done) ctx.done(changed); } });
    function draw(note, isBad) {
      if (h.closed) return;
      var s = snapNow(); if (!s) { h.close(); return; }
      h.clear();
      var on = fairOn(f, s.day), st = f.season ? null : R.festState(f.id, s.day), key = on ? progKey(f, s.day) : '', p = key ? peek(key) : { st: 0, d: {}, buy: 0, ph: 0, rd: 0 }, need = R.stampNeed(f);
      h.setTitle(f.n + (f.season ? '・' + f.title : ''), festDates(f) + ' · ' + f.place);
      h.body.appendChild(hero(f.art, on ? (f.season ? '現在就是' + f.n : '進行中・第 ' + st.nth + ' 天') : (f.season ? '現在不是' + f.n : '還有 ' + st['in'] + ' 天'), [on ? (f.season ? f.title : '共 ' + st.len + ' 天，含今天還剩 ' + st.left + ' 天') : (f.season ? SEASONMON[f.sk] : R.mdw(st.start) + ' 開始'), '限定玩法：' + f.play]));
      if (st && on) h.body.appendChild(N.bar(st.nth / st.len * 100));
      h.body.appendChild(N.p(f.desc));
      if (f.eff.length) {
        h.body.appendChild(sec('節慶期間的實際影響'));
        f.eff.forEach(function (e) { h.body.appendChild(line(e[0] === 'price' ? '🏷️' : e[0] === 'crowd' ? '👥' : e[0] === 'xp' ? '📈' : '⭐', e[3], on ? '現在生效中' : '節慶期間才有', '', on ? 'ok' : '')); });
      }
      h.body.appendChild(sec('活動清單'));
      R.steps(f, p, on, placedOf(f)).forEach(function (x, i) { h.body.appendChild(el('div', { class: 'nnw-step' + (x[1] ? ' on' : ''), 'data-k': 'step.' + i, 'data-on': x[1] ? '1' : '0' }, [el('i', { text: x[1] ? '✓' : String(i + 1) }), x[0]])); });
      h.body.appendChild(sec('集章卡 ' + Math.min(need, p.st | 0) + '／' + need));
      h.body.appendChild(stampsEl(f, p));
      h.body.appendChild(redeemBtn(f, p, on, ctx, function (r) { if (r.ok) { changed = true; draw('換到了「' + r.item + '」，已經收進收藏。'); } else draw(r.err, true); }));
      var cl = collList(f, s.day), got = cl.filter(function (c) { return c.id && collHas(c.id); }).length;
      h.body.appendChild(sec('限定收藏 ' + got + '／' + cl.length));
      cl.forEach(function (c) { var have = !!c.id && collHas(c.id); h.body.appendChild(line(have ? '✅' : '▫️', c.n, c.how, have ? '已收集' : '', have ? 'ok' : '')); });
      h.body.appendChild(sec('前往'));
      var sr = N.row({ icon: '🎪', title: f.season ? '逛' + f.stalls[0].n : '逛' + f.n + '的攤位', sub: f.stalls.map(function (x) { return x.n; }).join('、'), dis: !on, why: on ? '' : (f.season ? SEASONMON[f.sk] + '才有' : R.md(st.start) + ' 開始'), run: function () { openFair(f, { venue: ctx.venue, sub: true, done: function (ch) { if (ch) changed = true; draw(); } }); } });
      sr.setAttribute('data-k', 'fest.stalls'); h.body.appendChild(sr);
      if (R.goods(f).some(function (g) { return g.type === 'd'; })) h.body.appendChild(N.row({ icon: '🏠', title: '布置我的家', sub: '把買來的節慶裝飾擺到客廳', run: function () { openHomeDecor({ venue: ctx.venue, sub: true, done: function () { draw(); } }); } }));
      if (st && !on) {
        var ck = 'fest.' + st.key, had = cal.has(ck);
        var cr = N.row({ icon: '🗓️', title: had ? '已經記在行事曆' : '記到行事曆，開始那天提醒我', sub: had ? '再按一次就從行事曆拿掉' : R.mdw(st.start), right: had ? '✓' : '＋', run: function () {
          if (had) { cal.del(ck); draw('從行事曆拿掉了。'); return; }
          var k2 = cal.add({ day: st.start, n: f.n + '開始', src: 'news', key: ck, kind: '節慶', where: f.place.slice(0, 16), dist: f.dists[0] || '' });
          draw(k2 ? '記好了，' + R.md(st.start) + ' 早上會提醒你。' : cal.err, !k2);
        } });
        cr.setAttribute('data-k', 'fest.cal'); h.body.appendChild(cr);
      }
      if (!ctx.sub) h.body.appendChild(N.row({ icon: '🎉', title: '十二個節慶一覽', sub: '看其他節慶的日期和會場', run: function () { openFestList({ venue: ctx.venue, sub: true }); } }));
      if (note) say(h, note, isBad);
    }
    draw();
    return h;
  }

  // ================= 節慶與季節攤位（fest.stall） =================
  var MINI = {};   // 小遊戲在不在：'cafe.cocoa' → true／false；還沒問過是 undefined
  function miniKey(stall) { return stall.mini + '.' + stall.mode; }
  function miniOk(stall) { var M = G.NeonMini; if (!M || typeof M.load !== 'function') return false; return MINI[miniKey(stall)]; }
  function miniProbe(stall, cb) {
    var k = miniKey(stall), M = G.NeonMini, p = null;
    if (MINI[k] != null || !M || typeof M.load !== 'function') { cb(); return; }
    try { p = M.load(stall.mini); } catch (e) { p = null; }
    if (!p || typeof p.then !== 'function') { MINI[k] = false; cb(); return; }
    p.then(function (g) { MINI[k] = !!(g && typeof g.open === 'function' && (!g.modes || g.modes[stall.mode])); cb(); }, function () { MINI[k] = false; cb(); });
  }
  function feeText(fee) { return fee > 0 ? W.nc(fee) : '免費'; }
  function photoSvg(f, stall) {
    var T = { warm: ['#3A1B2E', '#FF9A5C'], indoor: ['#231B3C', '#C89BFF'], day: ['#7FBDF0', '#FFE3EE'], green: ['#1E4A3A', '#B7F0C2'], neon: ['#1B0F3F', '#FF4FD8'], night: ['#0B1030', '#4A63C8'], snow: ['#1A2550', '#DDE9FF'], dusk: ['#3B1E46', '#FF9E6E'] }[f.tone] || ['#1B0F3F', '#41E8FF'];
    var r = W.rng('ph.' + f.id + '.' + stall.k), dots = '';
    for (var i = 0; i < 26; i++) dots += '<circle cx="' + Math.round(r() * 340) + '" cy="' + Math.round(r() * 130) + '" r="' + (1 + Math.round(r() * 3)) + '" fill="#fff" opacity="' + (25 + Math.round(r() * 50)) / 100 + '"/>';
    return '<svg viewBox="0 0 340 190" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="' + stall.photo + '"><defs><linearGradient id="nnwph" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + T[0] + '"/><stop offset="1" stop-color="' + T[1] + '"/></linearGradient></defs><rect width="340" height="190" fill="url(#nnwph)"/>' + dots +
      '<path d="M0 150 Q85 128 170 146 T340 140 V190 H0z" fill="#0B0A1E" opacity=".55"/><text x="170" y="126" text-anchor="middle" font-size="62">' + (stall.art === '📸' ? f.art : stall.art) + '</text><text x="12" y="180" font-size="12" fill="#fff" opacity=".9">' + stall.photo + '</text></svg>';
  }

  function openStall(ctx) {
    var N = UI(); if (!N) return null;
    ctx = ctx || {};
    var s = snapNow(); if (!s) return offCity('節慶攤位');
    ensureDay(s);
    var f = argFest(ctx), a = isObj(ctx.arg) ? ctx.arg : {};
    if (f && fairOn(f, s.day)) return openFair(f, ctx, a.stall);
    var list = fairs(s.day);
    if (!f && list.length === 1) return openFair(list[0], ctx);
    var h = sheet('fairs', { kick: 'FESTIVAL STALLS', title: '節慶與季節攤位', sub: W.cal(s.day).text, onClose: function () { if (ctx.done) ctx.done(false); } });
    if (f) h.body.appendChild(line('⏳', f.n + '現在沒有舉辦', f.season ? SEASONMON[f.sk] + '才有' : R.md(R.festState(f.id, s.day).start) + ' 開始', '', 'warn'));
    h.body.appendChild(sec('現在可以逛的'));
    list.forEach(function (x) {
      var why = whereWhy(x, ctx, s);
      var r = N.row({ icon: x.art, title: x.season ? x.stalls[0].n : x.n, sub: why || (x.season ? x.n + '・' + x.title + ' · 全城都有' : '會場：' + x.place + ' · ' + x.stalls.length + ' 個攤位'), right: why ? '不在會場' : '進行中', run: function () { openFair(x, { venue: ctx.venue, sub: true, done: function () {} }); } });
      r.setAttribute('data-k', 'fair.' + x.id); h.body.appendChild(r);
    });
    h.body.appendChild(N.row({ icon: '🎉', title: '十二個節慶一覽', sub: '日期、會場、限定活動', run: function () { openFestList({ venue: ctx.venue, sub: true }); } }));
    return h;
  }

  function openFair(f, ctx, stallK) {
    var N = UI(); if (!N) return null;
    ctx = ctx || {};
    var changed = false, probing = false;
    var h = sheet('fair', { kick: f.en + ' · 攤位', title: f.season ? f.stalls[0].n : f.n, sub: '', back: !!ctx.sub, closeLabel: ctx.sub ? '返回' : '關閉', onClose: function () { if (ctx.done) ctx.done(changed); } });
    function back(ch) { if (ch) changed = true; draw(); }
    function go(stall) {
      var c2 = { venue: ctx.venue };
      if (stall.kind === 'shop') return openShop(f, c2, back);
      if (stall.kind === 'visit') return openVisit(f, stall, c2, back);
      if (stall.kind === 'quiz') return openQuiz(f, stall, c2, back);
      if (stall.kind === 'write') return openWrite(f, stall, c2, back);
      if (stall.kind === 'mini') return openMiniStall(f, stall, c2, back);
      if (stall.kind === 'advent') return openAdvent(c2, back);
      return null;
    }
    function draw(note, isBad) {
      if (h.closed) return;
      var s = snapNow(); if (!s) { h.close(); return; }
      h.clear();
      if (!fairOn(f, s.day)) { h.setTitle(f.n, ''); h.body.appendChild(N.p(f.n + '已經結束了，攤位都收起來了。明年同一個時間會再來。')); return; }
      var why = whereWhy(f, ctx, s), key = progKey(f, s.day), p = why ? peek(key) : prog(key), need = R.stampNeed(f);
      if (!why && !p.seen) { p.seen = s.day; stFest().save(); changed = true; }
      h.setTitle(f.season ? f.stalls[0].n : f.n, (f.season ? f.n + '・' + f.title : '會場：' + f.place) + ' · 你有 ' + W.nc(s.coin));
      if (why) { var wl = line('📍', '你不在會場', why, '', 'warn'); wl.setAttribute('data-k', 'fair.why'); h.body.appendChild(wl); }
      h.body.appendChild(sec('集章卡 ' + Math.min(need, p.st | 0) + '／' + need));
      h.body.appendChild(stampsEl(f, p));
      h.body.appendChild(redeemBtn(f, p, true, ctx, function (r) { if (r.ok) { changed = true; draw('換到了「' + r.item + '」，已經收進收藏。'); } else draw(r.err, true); }));
      h.body.appendChild(N.note('每個攤位每天第一次參加蓋一個章。集滿 ' + need + ' 個可以換一件紀念品（一年一次）。'));
      h.body.appendChild(sec('攤位'));
      var wait = [];
      f.stalls.forEach(function (stall) {
        var stamped = p.d[stall.k] === s.day, sub = '', right = stamped ? '今天蓋過章' : '可蓋章';
        if (stall.kind === 'shop') sub = stall.sub;
        else if (stall.kind === 'visit') sub = stall.min + ' 分鐘 · 心情 +' + stall.mood + ' · 拍一張照片' + (stall.hours ? ' · ' + W.hm(stall.hours[0] * 60) + ' 之後' : '');
        else if (stall.kind === 'quiz') sub = '三題 · 報名 ' + feeText(stall.fee) + ' · 答對兩題蓋章';
        else if (stall.kind === 'write') { sub = feeText(stall.fee) + ' · 10 分鐘 · 一年寫一張'; if (isObj(p.w) && p.w[stall.k]) right = '今年寫過了'; }
        else if (stall.kind === 'mini') { var ok = miniOk(stall); sub = feeText(stall.fee) + ' · ' + stall.min + ' 分鐘 · 限定小遊戲'; if (ok === false) right = SOON; else if (ok == null) wait.push(stall); }
        else if (stall.kind === 'advent') { var a = adventState(s); sub = '今天是第 ' + a.n + ' 格 · 已經開了 ' + a.count + ' 格'; right = a.opened ? '今天開過了' : '可以開'; }
        var r = N.row({ icon: stall.art, title: stall.n, sub: sub, right: right, dis: !!why, why: why ? '到會場才能參加' : '', run: function () { go(stall); } });
        r.setAttribute('data-k', 'stall.' + stall.k); r.setAttribute('data-kind', stall.kind);
        h.body.appendChild(r);
      });
      h.body.appendChild(sec('其他'));
      h.body.appendChild(N.row({ icon: f.art, title: f.n + '的說明', sub: '日期、影響、活動清單、限定收藏', run: function () { openFestInfo({ arg: { fest: f.id }, venue: ctx.venue, sub: true, done: function () { draw(); } }); } }));
      if (R.goods(f).some(function (g) { return g.type === 'd'; })) h.body.appendChild(N.row({ icon: '🏠', title: '布置我的家', sub: '把買來的節慶裝飾擺到客廳', run: function () { openHomeDecor({ venue: ctx.venue, sub: true, done: function () { draw(); } }); } }));
      fairs(s.day).forEach(function (x) { if (x === f) return; var w2 = whereWhy(x, ctx, s); h.body.appendChild(N.row({ icon: x.art, title: '也在舉辦：' + (x.season ? x.stalls[0].n : x.n), sub: w2 || (x.season ? '全城都有' : '會場：' + x.place), run: function () { openFair(x, { venue: ctx.venue, sub: true, done: function () { draw(); } }); } })); });
      if (note) say(h, note, isBad);
      // 小遊戲的檔案在不在，問到了再重畫一次
      if (wait.length && !probing) { probing = true; var left = wait.length; wait.forEach(function (stall) { miniProbe(stall, function () { if (--left > 0) return; probing = false; if (!h.closed) draw(); }); }); }
    }
    draw();
    if (stallK) { var s1 = snapNow(), st1 = R.stall(f, String(stallK)); if (st1 && s1 && !whereWhy(f, ctx, s1)) go(st1); }
    return h;
  }

  // ---- 限定商品 ----
  function buyFx(g, n, s) { var unit = priceOf(g, s), inv = {}; if (g.type === 'b') Object.keys(g.x).forEach(function (id) { inv[id] = g.x[id] * n; }); else inv[g.id] = n; return { unit: unit, total: unit * n, inv: inv }; }
  function openShop(f, ctx, onBack) {
    var N = UI(); if (!N) return null;
    var stall = R.stall(f, 'shop'), changed = false;
    var h = sheet('festshop', { kick: f.n, title: stall.n, sub: '', back: true, closeLabel: '返回', onClose: function () { if (onBack) onBack(changed); } });
    function draw(note, isBad) {
      if (h.closed) return;
      var s = snapNow(); if (!s) { h.close(); return; }
      h.clear();
      var why = whereWhy(f, ctx, s), m = W.mod('price', { dist: s.dist, cat: '節慶紀念' });
      h.setTitle(stall.n, '你有 ' + W.nc(s.coin) + (m !== 1 ? ' · 今天這一區物價 ' + pct(m) : ''));
      if (why) h.body.appendChild(line('📍', '你不在會場', why, '', 'warn'));
      R.goods(f).forEach(function (g0) {
        var g = GBY[g0.id], price = priceOf(g, s), have = g.type === 'b' ? 0 : invOf(s, g.id);
        var r = N.row({ icon: g.art, title: g.n, sub: TYPEN[g.type] + (have ? ' · 背包有 ' + have + ' 個' : '') + (g.type !== 'b' && collHas(R.collId(f, g.key)) ? ' · 圖鑑已收' : ''), right: W.nc(price), dis: !!why, why: why ? '到會場才能買' : '', run: function () { openBuy(f, g, ctx, function (ch) { if (ch) changed = true; draw(); }); } });
        r.setAttribute('data-k', 'goods.' + g.key); h.body.appendChild(r);
      });
      h.body.appendChild(N.note('價錢會跟著當天的物價修正（節慶優惠、新聞上的特賣）變動。福袋的內容固定，買之前就看得到，沒有抽獎。'));
      if (note) say(h, note, isBad);
    }
    draw();
    return h;
  }
  function openBuy(f, g, ctx, onBack) {
    var N = UI(); if (!N) return null;
    var n = 1, changed = false, multi = g.type === 'f' || g.type === 'd' || g.type === 'g';
    var h = sheet('festbuy', { kick: f.n + ' · ' + TYPEN[g.type].split('・')[0], title: g.n, sub: '', back: true, closeLabel: '返回', onClose: function () { if (onBack) onBack(changed); } });
    function draw(note, isBad) {
      if (h.closed) return;
      var s = snapNow(); if (!s) { h.close(); return; }
      h.clear();
      var why = whereWhy(f, ctx, s), b = buyFx(g, n, s), can = W.can({ coin: -b.total, inv: b.inv }), get = '';
      h.body.appendChild(hero(g.art, g.n, [TYPEN[g.type], g.desc]));
      if (g.type === 'f') h.body.appendChild(N.kv([['吃掉的效果', useText(g.x) || '沒有']]));
      if (g.type === 'b') {
        var worth = 0;
        h.body.appendChild(sec('福袋裡面有（固定內容）'));
        Object.keys(g.x).forEach(function (id) { var c = GBY[id]; if (!c) return; worth += c.p * g.x[id]; h.body.appendChild(line(c.art, c.n + ' ×' + g.x[id], TYPEN[c.type], '單買 ' + W.nc(c.p * g.x[id]))); });
        h.body.appendChild(N.note('分開買要 ' + W.nc(worth) + '，福袋是 ' + W.nc(g.p) + '（都還沒算今天的物價修正）。'));
        get = Object.keys(g.x).map(function (id) { return (GBY[id] ? GBY[id].n : id) + ' ×' + g.x[id] * n; }).join('、');
      } else get = g.n + ' ×' + n + '（放進背包）';
      if (multi) { h.body.appendChild(sec('數量')); h.body.appendChild(N.chips([[1, '1 個'], [2, '2 個'], [3, '3 個'], [5, '5 個']], n, function (v) { n = v; draw(); })); }
      h.body.appendChild(N.kv([['你有', W.nc(s.coin) + (g.type !== 'b' ? '・背包裡 ' + invOf(s, g.id) + ' 個' : '')], ['要付', W.nc(b.total) + (b.unit !== g.p ? '（原價 ' + W.nc(g.p * n) + '，今天 ' + pct(b.unit / g.p) + '）' : '')], ['會得到', get], ['圖鑑', g.type === 'b' ? '裡面的東西各記一筆' : collHas(R.collId(f, g.key)) ? '已經收過了' : '第一次買會記進圖鑑']]));
      var bb = N.btn('付 ' + W.nc(b.total) + ' 買下', function () {
        var r = doBuy(f, g, n, ctx);
        if (r.ok) { changed = true; draw('買好了：' + get + '。花了 ' + W.nc(r.total) + '。' + (r.stamp ? '集章卡多了一個章。' : '')); } else draw(r.err, true);
      }, { primary: true, dis: !!why || !can.ok, why: why || can.err });
      bb.setAttribute('data-k', 'buy.go'); h.body.appendChild(bb);
      if (g.type === 'd') h.body.appendChild(N.note('買回去之後，在家裡可以用「布置我的家」擺到客廳。'));
      if (note) say(h, note, isBad);
    }
    draw();
    return h;
  }

  // ---- 打卡 ----
  function openVisit(f, stall, ctx, onBack) {
    var N = UI(); if (!N) return null;
    var pick = stall.pick ? stall.pick.opts[0][0] : '', res = null, changed = false;
    var h = sheet('visit', { kick: f.n, title: stall.n, sub: '', back: true, closeLabel: '返回', onClose: function () { if (onBack) onBack(changed); } });
    function pickName(k) { var n = ''; if (stall.pick) stall.pick.opts.forEach(function (o) { if (o[0] === k) n = o[1]; }); return n; }
    function draw(note, isBad) {
      if (h.closed) return;
      var s = snapNow(); if (!s) { h.close(); return; }
      h.clear();
      var why = whereWhy(f, ctx, s), p = peek(progKey(f, s.day)), today = p.d[stall.k] === s.day;
      if (res) {
        h.body.appendChild(el('div', { class: 'nnw-photo', html: photoSvg(f, stall) }));
        h.body.appendChild(N.p(stall.text));
        if (stall.pick) h.body.appendChild(line('🎨', stall.pick.n + '：' + pickName(pick), '', ''));
        h.body.appendChild(line('✅', '過了 ' + stall.min + ' 分鐘，心情 +' + stall.mood, '', '', 'ok'));
        h.body.appendChild(line(res.photo ? '✅' : '▫️', res.photo ? '照片「' + stall.photo + '」收進相簿了' : '相簿功能' + SOON + '，這次沒有留下照片', '', '', res.photo ? 'ok' : ''));
        h.body.appendChild(line('✅', '集章卡蓋了一個章', '', '', 'ok'));
        if (note) say(h, note, isBad);
        return;
      }
      h.body.appendChild(hero(stall.art, stall.n, [f.n + ' · ' + (f.season ? '全城' : f.place)]));
      h.body.appendChild(N.kv([['花的時間', stall.min + ' 分鐘'], ['心情', '+' + stall.mood], ['開放時間', stall.hours ? W.hm(stall.hours[0] * 60) + ' 之後' : '整天'], ['紀念', '拍一張「' + stall.photo + '」、蓋一個章（每天一次）']]));
      if (stall.pick && !today) { h.body.appendChild(sec(stall.pick.n)); h.body.appendChild(N.chips(stall.pick.opts, pick, function (v) { pick = v; })); }
      if (today) h.body.appendChild(N.note('今天已經來過了' + (stall.pick && isObj(p.pk) && p.pk[stall.k] ? '（' + stall.pick.n + '：' + pickName(p.pk[stall.k]) + '）' : '') + '，明天可以再來。'));
      var early = stall.hours && s.min < stall.hours[0] * 60, can = W.can({ min: stall.min, mood: stall.mood });
      var b = N.btn('過去看看（' + stall.min + ' 分鐘）', function () {
        var r = doVisit(f, stall, pick, ctx);
        if (r.ok) { res = r; changed = true; draw(); } else draw(r.err, true);
      }, { primary: true, dis: today || !!why || !!early || !can.ok, why: today ? '今天來過了' : why || (early ? W.hm(stall.hours[0] * 60) + ' 之後才開始' : can.err) });
      b.setAttribute('data-k', 'visit.go'); h.body.appendChild(b);
      if (note) say(h, note, isBad);
    }
    draw();
    return h;
  }

  // ---- 問答 ----
  function openQuiz(f, stall, ctx, onBack) {
    var N = UI(); if (!N) return null;
    var qs = null, qi = 0, right = 0, marks = [], picks = [], res = null, changed = false;
    var h = sheet('quiz', { kick: f.n, title: stall.n, sub: '', back: true, closeLabel: '返回', onClose: function () { if (qs && !res) { quizFinish(f, stall, picks); changed = true; } if (onBack) onBack(changed); } });
    function draw(note, isBad) {
      if (h.closed) return;
      var s = snapNow(); if (!s) { h.close(); return; }
      h.clear();
      if (res) {
        h.body.appendChild(hero(res.right >= 3 ? '🏆' : res.right >= 2 ? '🎉' : '📖', '答對 ' + res.right + '／3 題', [res.right >= 2 ? '過關了' : '差一點，明天有新的題目']));
        qs.forEach(function (q, i) { h.body.appendChild(line(marks[i] ? '✅' : '❌', q[0], '正確答案：' + q[1][q[2]], '', marks[i] ? 'ok' : 'warn')); });
        h.body.appendChild(line(res.stamp ? '✅' : '▫️', res.stamp ? '集章卡蓋了一個章' : res.right >= 2 ? '今天這一攤已經蓋過章了' : '答對兩題以上才蓋章', '', '', res.stamp ? 'ok' : ''));
        if (res.right >= 3) h.body.appendChild(line('✅', res.prize ? '拿到「' + f.n + '問答滿分章」，已經記進圖鑑' : '「' + f.n + '問答滿分章」之前就拿過了', '', '', 'ok'));
        return;
      }
      if (qs) {
        var q = qs[qi];
        h.body.appendChild(el('div', { class: 'nnw-sec', 'data-k': 'quiz.no', text: '第 ' + (qi + 1) + ' 題／共 ' + qs.length + ' 題 · 目前答對 ' + right + ' 題' }));
        h.body.appendChild(el('p', { class: 'nui-p', 'data-k': 'quiz.q', style: { fontSize: '17px', lineHeight: '26px' }, text: q[0] }));
        q[1].forEach(function (opt, oi) {
          var r = N.row({ icon: ['Ａ', 'Ｂ', 'Ｃ'][oi], title: opt, once: true, run: function () { var ok = oi === q[2]; if (ok) right++; marks.push(ok); picks.push(oi); qi++; if (qi >= qs.length) { res = quizFinish(f, stall, picks); changed = true; } draw(); } });
          r.setAttribute('data-k', 'quiz.opt'); r.setAttribute('data-ok', oi === q[2] ? '1' : '0'); h.body.appendChild(r);
        });
        return;
      }
      var why = whereWhy(f, ctx, s), st = quizState(f, stall, s), fee = stall.fee | 0, can = W.can({ coin: -fee, min: 10 });
      h.body.appendChild(hero('❓', stall.n, ['三題選擇題，每天的題目不一樣']));
      h.body.appendChild(N.kv([['報名費', feeText(fee)], ['時間', '10 分鐘'], ['答對兩題以上', '蓋一個章'], ['三題全對', '「' + f.n + '問答滿分章」（圖鑑）' + (collHas(R.collId(f, 'quiz')) ? '・已經有了' : '')], ['你有', W.nc(s.coin)]]));
      if (st != null) h.body.appendChild(N.note(st >= 0 ? '今天答過了：答對 ' + st + ' 題。明天有新的題目。' : '今天的機會已經用掉了（上次中途離開），明天再來。'));
      var b = N.btn('開始作答（' + feeText(fee) + '）', function () {
        var r = quizStart(f, stall, ctx);
        if (!r.ok) { draw(r.err, true); return; }
        qs = r.qs; qi = 0; right = 0; marks = []; picks = []; changed = true; draw();
      }, { primary: true, dis: st != null || !!why || !can.ok, why: st != null ? '今天答過了' : why || can.err });
      b.setAttribute('data-k', 'quiz.go'); h.body.appendChild(b);
      h.body.appendChild(N.note('按下開始就會付報名費、用掉今天的機會。中途離開的話，還沒答的題目算答錯。'));
      if (note) say(h, note, isBad);
    }
    draw();
    return h;
  }

  // ---- 寫卡片／祈願牌 ----
  function cardEl(text, styleKey, from) { return el('div', { class: 'nnw-card', 'data-k': 'write.card' }, [STYLEART[styleKey] ? el('span', { class: 'dc', 'aria-hidden': 'true', text: STYLEART[styleKey] }) : null, text, el('small', { text: from })]); }
  function openWrite(f, stall, ctx, onBack) {
    var N = UI(); if (!N) return null;
    var wi = 0, si = 0, changed = false, list = f.wish || [];
    var h = sheet('write', { kick: f.n, title: stall.n, sub: '', back: true, closeLabel: '返回', onClose: function () { if (onBack) onBack(changed); } });
    function draw(note, isBad) {
      if (h.closed) return;
      var s = snapNow(); if (!s) { h.close(); return; }
      h.clear();
      var why = whereWhy(f, ctx, s), p = peek(progKey(f, s.day)), w = isObj(p.w) ? p.w[stall.k] : null, fee = stall.fee | 0;
      if (w) {
        h.body.appendChild(cardEl(list[w[0]] || '', (STYLES[w[1]] || STYLES[0])[0], f.n + ' · ' + (s.me && s.me.name ? s.me.name : '')));
        h.body.appendChild(N.p('你今年的' + stall.item + '已經寫好了，一年寫一張。'));
        if (note) say(h, note, isBad);
        return;
      }
      h.body.appendChild(N.p(stall.say));
      h.body.appendChild(sec('想寫的話'));
      list.forEach(function (t, i) { var r = N.row({ title: t, right: i === wi ? '✓' : ' ', run: function () { wi = i; draw(); } }); r.className += i === wi ? ' nnw-sel' : ''; r.setAttribute('aria-pressed', String(i === wi)); r.setAttribute('data-k', 'write.wish'); h.body.appendChild(r); });
      h.body.appendChild(sec('圖案'));
      h.body.appendChild(N.chips(STYLES.map(function (x, i) { return [i, x[1]]; }), si, function (v) { si = v; draw(); }));
      h.body.appendChild(cardEl(list[wi] || '', STYLES[si][0], f.n + ' · ' + (s.me && s.me.name ? s.me.name : '')));
      h.body.appendChild(N.kv([['費用', feeText(fee)], ['時間', '10 分鐘'], ['心情', '+2'], ['你有', W.nc(s.coin)]]));
      var can = W.can({ coin: -fee, min: 10, mood: 2 });
      var b = N.btn('寫好了（' + feeText(fee) + '，10 分鐘）', function () {
        var r = doWrite(f, stall, wi, si, ctx);
        if (r.ok) { changed = true; draw('寫好了，「' + stall.item + '」記進圖鑑，集章卡也蓋了一個章。'); } else draw(r.err, true);
      }, { primary: true, dis: !!why || !can.ok, why: why || can.err });
      b.setAttribute('data-k', 'write.go'); h.body.appendChild(b);
      if (note) say(h, note, isBad);
    }
    draw();
    return h;
  }

  // ---- 限定小遊戲攤位 ----
  function openMiniStall(f, stall, ctx, onBack) {
    var N = UI(); if (!N) return null;
    var changed = false, busy = false;
    var h = sheet('ministall', { kick: f.n, title: stall.n, sub: '', back: true, closeLabel: '返回', onClose: function () { if (onBack) onBack(changed); } });
    function start() {
      var M = G.NeonMini; if (!M || typeof M.load !== 'function' || busy) return;
      busy = true;
      M.load(stall.mini).then(function (g) {
        var hd = null; busy = false;
        try {
          hd = g.open({ H: W.H, mode: stall.mode, arg: { mode: stall.mode }, where: f.n + '・' + stall.n, cost: { coin: stall.fee | 0 }, min: stall.min, memo: f.n + '・' + stall.n,
            reward: function (score) { return { mood: score >= 60 ? 4 : 2 }; },
            onDone: function (res) {
              if (!res || !res.ok) { draw(); return; }
              var r = miniDone(f, stall, Number(res.score) || 0); changed = true;
              draw('玩完了，' + Math.round(Number(res.score) || 0) + ' 分。' + (r.stamp ? '集章卡蓋了一個章。' : '') + (r.prize ? '拿到「' + stall.prize[0] + '」，已經記進圖鑑。' : ''));
            } });
        } catch (e) { warn('小遊戲打不開', e); hd = null; }
        if (!hd) draw('小遊戲現在打不開，等一下再試。', true);
      }, function () { busy = false; MINI[miniKey(stall)] = false; draw(); });
    }
    function draw(note, isBad) {
      if (h.closed) return;
      var s = snapNow(); if (!s) { h.close(); return; }
      h.clear();
      var why = whereWhy(f, ctx, s), ok = miniOk(stall), p = peek(progKey(f, s.day)), fee = stall.fee | 0, can = W.can({ coin: -fee, min: stall.min });
      h.body.appendChild(hero(stall.art, stall.n, [f.n + '的限定小遊戲']));
      h.body.appendChild(N.kv([['費用', feeText(fee)], ['時間', stall.min + ' 分鐘'], ['集章', p.d[stall.k] === s.day ? '今天已經蓋過章' : '玩完蓋一個章（每天一次）'], ['限定收藏', stall.prize ? '「' + stall.prize[0] + '」：60 分以上' + (collHas(R.collId(f, stall.k)) ? '・已經有了' : '') : '沒有'], ['你有', W.nc(s.coin)]]));
      var b = N.btn(ok === true ? '開始（' + feeText(fee) + '，' + stall.min + ' 分鐘）' : ok === false ? '這個小遊戲' + SOON : '準備中…', function () { start(); }, { primary: ok === true, once: false, dis: ok !== true || !!why || !can.ok, why: ok !== true ? '' : why || can.err });
      b.setAttribute('data-k', 'mini.go'); b.setAttribute('data-ok', ok === true ? '1' : ok === false ? '0' : ''); h.body.appendChild(b);
      if (ok === false) h.body.appendChild(N.note('這個攤位的小遊戲還在' + SOON + '。其他攤位（商品、打卡、問答）現在就能參加，一樣可以集章。'));
      if (note) say(h, note, isBad);
      if (ok == null) miniProbe(stall, function () { if (!h.closed) draw(); });
    }
    draw();
    return h;
  }

  // ---- 聖誕倒數日曆 ----
  function openAdvent(ctx, onBack) {
    var N = UI(); if (!N) return null;
    var f = FBY.xmas, changed = false;
    var h = sheet('advent', { kick: f.n, title: '聖誕倒數日曆', sub: '', back: true, closeLabel: '返回', onClose: function () { if (onBack) onBack(changed); } });
    function draw(note, isBad) {
      if (h.closed) return;
      var s = snapNow(); if (!s) { h.close(); return; }
      h.clear();
      var a = adventState(s), why = whereWhy(f, ctx, s), grid = el('div', { class: 'nnw-adv', role: 'img', 'aria-label': '倒數日曆，已經開了 ' + a.count + ' 格' }), i;
      h.body.appendChild(N.p('十二月的每一天開一格，只能開當天那一格，過了不能補開。裡面是一句給今天的小提醒；第 6、12、18、24 格另外有一件圖鑑紀念。'));
      for (i = 1; i <= 26; i++) grid.appendChild(el('i', { class: (a.mask & (1 << (i - 1)) ? 'on' : '') + (i === a.n ? ' now' : ''), text: a.mask & (1 << (i - 1)) ? '✓' : String(i) }));
      h.body.appendChild(grid);
      if (!a.on) { h.body.appendChild(N.note('聖誕節期間才能開。')); return; }
      var win = R.advent(a.n);
      if (a.opened && win) h.body.appendChild(cardEl(win.text, 'snow', '第 ' + a.n + ' 格' + (win.gift ? ' · ' + win.gift[0] : '')));
      var b = N.btn(a.opened ? '今天這一格開過了' : '打開第 ' + a.n + ' 格', function () {
        var r = doAdvent(ctx);
        if (r.ok) { changed = true; draw('第 ' + r.win.n + ' 格打開了。' + (r.win.gift ? '裡面有「' + r.win.gift[0] + '」，已經記進圖鑑。' : '')); } else draw(r.err, true);
      }, { primary: !a.opened, dis: a.opened || !!why, why: a.opened ? '' : why });
      b.setAttribute('data-k', 'advent.go'); h.body.appendChild(b);
      var opened = [];
      for (i = 1; i <= 26; i++) if (i !== a.n && (a.mask & (1 << (i - 1)))) opened.push(i);
      if (opened.length) { h.body.appendChild(sec('之前開過的')); opened.reverse().slice(0, 8).forEach(function (n) { h.body.appendChild(line('🗓️', '第 ' + n + ' 格', R.advent(n).text, '')); }); }
      if (note) say(h, note, isBad);
    }
    draw();
    return h;
  }

  // ================= 布置我的家（節慶裝飾） =================
  function toneName(c) { var n = ''; TONES.forEach(function (t) { if (t[0] === (c || '')) n = t[1]; }); return n || '原本的顏色'; }
  function openHomeDecor(ctx) {
    var N = UI(); if (!N) return null;
    ctx = ctx || {};
    var s0 = snapNow(); if (!s0) return offCity('布置我的家');
    var tone = '', changed = false;
    var h = sheet('homedecor', { kick: 'HOME DECOR', title: '節慶布置', sub: '', back: !!ctx.sub, closeLabel: ctx.sub ? '返回' : '關閉', onClose: function () { if (ctx.done) ctx.done(changed); } });
    function draw(note, isBad) {
      if (h.closed) return;
      var s = snapNow(); if (!s) { h.close(); return; }
      h.clear();
      var home = atHome(s, ctx), placed = homeList(), bag = DECOR.filter(function (id) { return invOf(s, id) > 0; });
      h.setTitle('節慶布置', home ? '你在家裡，可以擺放和收回' : '回到家才能擺放和收回');
      if (!home) h.body.appendChild(line('📍', '你不在家', '回到家之後再來布置', '', 'warn'));
      h.body.appendChild(sec('客廳裡擺著的（' + placed.length + '／16 種）'));
      if (!placed.length) h.body.appendChild(N.note('客廳裡還沒有節慶裝飾。'));
      placed.forEach(function (x) {
        var r = N.row({ icon: x.g.art, title: x.g.n + ' ×' + x.n, sub: toneName(x.c) + ' · 按一下收回背包', right: '收回', dis: !home, why: '回到家才能收', once: true, run: function () { var r2 = decorTake(x.id, ctx); if (r2.ok) { changed = true; draw(x.g.n + '收回背包了。'); } else draw(r2.err, true); } });
        r.setAttribute('data-k', 'decor.take'); r.setAttribute('data-id', x.id); h.body.appendChild(r);
      });
      h.body.appendChild(sec('背包裡的節慶裝飾'));
      if (!bag.length) h.body.appendChild(N.note('背包裡沒有節慶裝飾。節慶攤位和季節市集裡標著「裝飾」的商品，買回來就能擺。'));
      else { h.body.appendChild(N.chips(TONES, tone, function (v) { tone = v; })); h.body.appendChild(N.note('上面選的顏色會用在接下來擺上去的裝飾。擺一個花 5 分鐘。')); }
      bag.forEach(function (id) {
        var g = GBY[id], cur = null; placed.forEach(function (x) { if (x.id === id) cur = x; });
        var r = N.row({ icon: g.art, title: g.n, sub: '背包有 ' + invOf(s, id) + ' 個' + (cur ? ' · 客廳已經擺了 ' + cur.n + ' 個' : ''), right: '擺一個', dis: !home, why: '回到家才能擺', once: true, run: function () { var r2 = decorPlace(id, 1, tone, ctx); if (r2.ok) { changed = true; draw(g.n + '擺到客廳了。'); } else draw(r2.err, true); } });
        r.setAttribute('data-k', 'decor.place'); r.setAttribute('data-id', id); h.body.appendChild(r);
      });
      h.body.appendChild(N.note('節慶（或那個季節）還在的時候，家裡擺著對應的裝飾，睡醒心情 +2（每天一次）。裝飾收回來不會不見。'));
      if (note) say(h, note, isBad);
    }
    draw();
    return h;
  }

  // ================= 給其他系統用的函式 =================
  function fairOf(fid) { return R.fest(String(fid == null ? '' : fid)); }
  function stallOf(f, k, kind) { var st = f ? R.stall(f, String(k)) : null; return st && st.kind === kind ? st : null; }
  var fair = {
    // 現在可以逛的節慶與季節市集：[{ id, n, season, place, why（'' 表示人在會場） }]
    list: function (ctx) { var s = snapNow(); if (!s) return []; return fairs(s.day).map(function (f) { return { id: f.id, n: f.season ? f.stalls[0].n : f.n, season: !!f.season, place: f.place, why: whereWhy(f, ctx || {}, s) }; }); },
    // 這個節慶今年的進度；沒有舉辦回傳 null
    state: function (fid) {
      var s = snapNow(), f = fairOf(fid); if (!s || !f || !fairOn(f, s.day)) return null;
      var key = progKey(f, s.day), p = peek(key);
      return { key: key, stamps: p.st | 0, need: R.stampNeed(f), redeemed: !!p.rd, today: Object.keys(p.d).filter(function (k) { return p.d[k] === s.day; }), buy: p.buy | 0, photos: p.ph | 0, steps: R.steps(f, p, true, placedOf(f)).map(function (x) { return [x[0], !!x[1]]; }) };
    },
    goods: function (fid) { var s = snapNow(), f = fairOf(fid); if (!f) return []; return R.goods(f).map(function (g) { return { key: g.key, id: g.id, n: g.n, type: g.type, base: g.p, price: s ? priceOf(g, s) : g.p }; }); },
    buy: function (fid, key, n, ctx) { var f = fairOf(fid), g = f ? GBY[R.itemId(f, String(key))] : null; return f && g ? doBuy(f, g, n, ctx || {}) : bad('沒有這樣商品'); },
    visit: function (fid, k, pick, ctx) { var f = fairOf(fid), st = stallOf(f, k, 'visit'); return st ? doVisit(f, st, pick, ctx || {}) : bad('沒有這個攤位'); },
    quizStart: function (fid, k, ctx) { var f = fairOf(fid), st = stallOf(f, k || 'quiz', 'quiz'); return st ? quizStart(f, st, ctx || {}) : bad('沒有這個攤位'); },
    quizFinish: function (fid, k, picks) { var f = fairOf(fid), st = stallOf(f, k || 'quiz', 'quiz'); return st ? quizFinish(f, st, picks) : bad('沒有這個攤位'); },
    write: function (fid, k, wi, si, ctx) { var f = fairOf(fid), st = stallOf(f, k, 'write'); return st ? doWrite(f, st, wi, si, ctx || {}) : bad('沒有這個攤位'); },
    advent: function (ctx) { return doAdvent(ctx || {}); },
    redeem: function (fid, ctx) { var f = fairOf(fid); return f ? doRedeem(f, ctx || {}) : bad('沒有這個節慶'); }
  };
  function festCard(f, day) {
    var on = fairOn(f, day), st = f.season ? null : R.festState(f.id, day);
    return { id: f.id, n: f.n, art: f.art, season: !!f.season, place: f.place, dists: f.dists.slice(), play: f.play, on: on, start: st ? st.start : 0, end: st ? st.end : 0, nth: st ? st.nth : 0, len: st ? st.len : 0, 'in': st ? st['in'] : 0, left: st ? st.left : 0, effects: f.eff.map(function (e) { return e[3]; }) };
  }
  function dayArg(v) { if (isObj(v)) v = v.day; v = Math.floor(Number(v)); if (v >= 1) return v; var s = snapNow(); return s ? s.day : 1; }

  G.NeonNews = {
    v: 1, R: R,
    // 這一天進行中的節慶代號（可以給 snapshot、第幾天，或不給＝今天）：['xmas']
    fest: function (snapOrDay) { return R.festOn(dayArg(snapOrDay)); },
    // 一個節慶（或季節）的資料與現在的狀態
    festInfo: function (id, day) { var f = fairOf(id); return f ? festCard(f, dayArg(day)) : null; },
    // 下一個還沒開始的節慶：{ id, n, day, in }
    festNext: function (day) { var d = dayArg(day), nx = R.festNext(d); return nx ? { id: nx.id, n: FBY[nx.id].n, day: nx.day, 'in': nx['in'] } : null; },
    season: function (day) { var se = R.seasonOf(dayArg(day)); return { id: se.sk, fair: se.id, n: se.n, title: se.title, acts: se.acts.slice(), items: se.items.slice() }; },
    // 今天的報紙（8–12 則）；paper(第幾天) 可以看別天的
    today: function () { var s = snapNow(); return s ? cp(paperOf(s.day)) : []; },
    paper: function (day) { return cp(paperOf(dayArg(day))); },
    unread: unread,
    // 這一天生效中的世界事件：[{ id, t, key, mult, dist, near, cat, skill, sec, day, until, title, eff }]
    events: function (day) { return cp(R.eventsOn(dayArg(day))); },
    // 這一天的天氣（今天＝本體實際的天氣，之後是預報）；forecast(n)＝今天起 n+1 天
    wx: function (day) { var s = snapNow(), d = dayArg(day); return R.wxInfo(d, s && s.day === d ? s.wx : null); },
    forecast: function (n) { var s = snapNow(); return s ? forecast(s, clamp(Math.floor(n == null ? 5 : n), 0, 14)) : []; },
    cal: cal,
    fair: fair,
    home: { list: function () { return homeList().map(function (x) { return { id: x.id, n: x.g.n, count: x.n, tone: x.c }; }); }, place: function (id, n, tone, ctx) { return decorPlace(String(id), n, tone, ctx || {}); }, take: function (id, ctx) { return decorTake(String(id), ctx || {}); } },
    open: { news: function (ctx) { return openNews(ctx || {}); }, cal: function (ctx) { return openCal(ctx || {}); }, fest: function (ctx) { return openFestInfo(ctx || {}); }, stall: function (ctx) { return openStall(ctx || {}); }, wx: function (ctx) { return openWx(ctx || {}); }, home: function (ctx) { return openHomeDecor(ctx || {}); } },
    // 測試用
    T: { ensureDay: ensureDay, wake: wake, remind: remind, mod: modProvider, decor: decorProvider, calCheck: calCheck, readPaper: readPaper, miniDone: function (fid, k, score) { var f = fairOf(fid), st = stallOf(f, k, 'mini'); return st ? miniDone(f, st, score) : null; }, miniReset: function () { MINI = {}; }, goods: GBY }
  };

  // ================= 註冊 =================
  var PHONE = { news: '', cal: '' };
  function phoneApps() {
    var P = G.NeonPhone; if (!P || typeof P.app !== 'function') return;
    // App 的代號以 phone.js 保留的清單為準：有清單就挑裡面有的，沒有清單就用預設的
    var ids = null;
    try { ids = Array.isArray(P.APPS) ? P.APPS.map(function (a) { return isObj(a) ? a.id : a; }) : isObj(P.APPS) ? Object.keys(P.APPS) : typeof P.reserved === 'function' ? P.reserved() : Array.isArray(P.RESERVED) ? P.RESERVED : null; } catch (e) { ids = null; }
    function pick(list) { if (!Array.isArray(ids) || !ids.length) return list[0]; for (var i = 0; i < list.length; i++) if (ids.indexOf(list[i]) >= 0) return list[i]; return list[0]; }
    PHONE.news = pick(['news', 'neonnews', 'daily']); PHONE.cal = pick(['calendar', 'cal']);
    try { P.app({ id: PHONE.news, n: 'NEON NEWS', icon: '📰', sub: '新霓日報・天氣', open: function () { openNews({}); }, badge: function () { return unread(); }, order: 30 }); } catch (e) { warn('NEON NEWS 沒有登記到手機', e); }
    try { P.app({ id: PHONE.cal, n: '行事曆', icon: '🗓️', sub: '節慶・行程・提醒', open: function () { openCal({}); }, badge: function () { var s = snapNow(); return s ? cal.list(s.day).filter(function (e) { return !e.done; }).length : 0; }, order: 31 }); } catch (e2) { warn('行事曆沒有登記到手機', e2); }
    // 天氣是手機內建的 App：只有保留清單明寫交給 news 時才登記，不然會蓋掉手機自己的
    var wx = '';
    try {
      if (Array.isArray(P.APPS)) P.APPS.forEach(function (a) { if (isObj(a) && a.id === 'weather' && (a.sys || a.owner) === 'news') wx = 'weather'; });
      else if (isObj(P.APPS) && P.APPS.weather) { var o = P.APPS.weather; if ((isObj(o) ? o.sys || o.owner : o) === 'news') wx = 'weather'; }
    } catch (e4) { wx = ''; }
    if (wx) try { P.app({ id: wx, n: '天氣', icon: '🌤️', sub: '今天與未來五天', open: function () { openWx({}); }, order: 32 }); } catch (e3) {}
  }
  W.sys({
    id: 'news',
    init: function () {},
    on: function (type, snap) {
      if (!snap || snap.scr !== 'city') return;
      if (type === 'day') { ensureDay(snap); wake(snap); remind(snap); }
      else if (type === 'life' || type === 'load' || type === 'tick' || type === 'act' || type === 'arrive' || type === 'apply') { ensureDay(snap); remind(snap); }
    },
    ui: { 'news.open': openNews, 'cal.open': openCal, 'fest.info': openFestInfo, 'fest.stall': openStall, 'wx.open': openWx }
  });
  W.ready(function () {
    W.mods.push(modProvider);
    W.decor.push(decorProvider);
    phoneApps();
  });
})();
