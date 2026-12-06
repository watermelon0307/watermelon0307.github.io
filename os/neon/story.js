// 新霓市・互動劇情模組（story）：公寓日常、智慧門鈴、LUCID 團體宿舍、藝人安全事件、六區地區事件、交通途中、職場、
// 節慶（含聖誕節完整事件鏈、跨年倒數）、地區聲望、城市手帳、隱藏地點、寵物認養。
// 怎麼跟新霓市溝通：見 docs/neon-city/modules.md；這個模組自己的說明：docs/neon-city/story.md。
// 規則：
//   - 數值一律 H.apply(fx, 'story')，失敗就把 err 給玩家看、流程不前進。
//   - 事件文字、選項、結果全部寫死在資料裡（os/neon/story-data.js，第一次需要時才載入），離線也能玩、不用 AI。
//   - 進度只存在 H.ext('story')（看過的事件 id 與天數、冷卻、紀錄 30 筆、後續佇列、隊友友誼、寵物）。
//   - 一律友情、團隊、家人內容；藝人安全事件有獨立開關、每則可跳過、只寫處理方式。
(function () {
  'use strict';
  var W = typeof window !== 'undefined' ? window : globalThis;
  if (W.NeonStory && W.NeonStory.M) return;
  var HAS_DOC = typeof document !== 'undefined';
  // 資料檔放在跟這支檔案同一個資料夾（os/neon/story-data.js）
  var BASE = (function () { try { var s = HAS_DOC && document.currentScript && document.currentScript.src; if (s) return s.replace(/[^\/]*$/, ''); } catch (e) {} return 'neon/'; })();

  // ================= 規則常數 =================
  var LIM = { low: 2, mid: 4, high: 6 };                       // 每天最多幾則（設定可調：少／一般／多）
  var GAP = 60;                                                  // 兩則事件至少隔 60 遊戲分鐘
  var PR = { tick: 0.14, arrive: 0.38, act: 0.3, day: 0.55 };   // 各時機觸發一般事件的機率
  var PQ = { tick: 0.5, arrive: 0.9, act: 0.6, day: 0.8 };      // 有「後續」在等時的機率
  var TRIG = ['tick', 'arrive', 'act'];                           // 沒寫 when.trig 時的預設時機
  var LOGMAX = 30, QMAX = 12, SAFE_GAP = 7;
  var DN = { core: '霓虹中心', alley: '舊巷市集', academy: '瀾核科技', port: '星港娛樂', green: '地下灰線', sea: '海堤濱海' };
  var DS = { core: '霓虹中心', alley: '舊巷', academy: '瀾核', port: '星港', green: '灰線', sea: '海堤' };
  var DORDER = ['core', 'alley', 'academy', 'port', 'green', 'sea'];
  var CAT = {
    life: '公寓日常 · 生活日常', neigh: '公寓日常 · 鄰里關係', star: '公寓日常 · 藝人生活', muse: '公寓日常 · 創作靈感', pet: '公寓日常 · 寵物日常', home: '公寓日常 · 家具設備',
    wx: '公寓日常 · 天氣事件', mate: '公寓日常 · 隊友故事', keep: '公寓日常 · 特殊收藏', safe: '公寓日常 · 住宅安全', fest: '公寓日常 · 節日劇情', move: '公寓日常 · 搬家劇情',
    dorm: 'LUCID · 團體宿舍', door: '智慧門鈴', safety: '藝人安全', trans: '交通途中', work: '職場', plaza: '霓虹中心 · 虹光中央廣場', xmas: '節慶 · 聖誕節', festival: '節慶',
    core: '霓虹中心 · 地區事件', alley: '舊巷市集 · 地區事件', academy: '瀾核科技 · 地區事件', port: '星港娛樂 · 地區事件', green: '地下灰線 · 地區事件', sea: '海堤濱海 · 地區事件'
  };
  var APT = ['life', 'neigh', 'star', 'muse', 'pet', 'home', 'wx', 'mate', 'keep', 'safe', 'fest', 'move'];
  var ATTR_N = { cha: '魅力', int: '智力', phy: '體能', eq: '情商', cre: '創意', fin: '財商', hp: '健康' };
  var TA_N = { yan: '沈硯', bai: '江逾白', zhou: '顧聞舟' };
  // 其他模組共用的旗標（不用「story.」開頭）：見 docs/neon-city/story.md
  var SHARED_FLAGS = ['city.blackout', 'home.broken', 'pet.has'];
  var BROKEN = { fridge: '冰箱', washer: '洗衣機', tv: '電視', pc: '電腦', aircon: '冷氣', light: '電燈', coffee: '咖啡機', toaster: '吐司機', oven: '烤箱', stove: '瓦斯爐' };

  // ================= 地區聲望：稱號階梯與解鎖（解鎖都對應到真的事件或隱藏地點） =================
  // un：r 需要的聲望、k 類型（goods 特殊商品／event 限定活動／invite NPC 邀約／job 委託／deal 優惠／hidden 隱藏場所）、ev 事件 id、hid 隱藏地點 id
  var REP = {
    core: { t: [['訪客', 0], ['上班族', 15], ['商圈熟面孔', 35], ['中心名人', 60], ['天際線人物', 85]],
      un: [{ r: 15, k: 'job', n: '企業短期委託', ev: 'core.r15.job' }, { r: 35, k: 'goods', n: '百貨會員限定商品', ev: 'core.r35.vip' }, { r: 35, k: 'event', n: '天空影展露天首映', ev: 'core.film', hid: 'film' },
        { r: 60, k: 'invite', n: '空中花園下午茶邀請', ev: 'core.r60.garden', hid: 'garden' }, { r: 85, k: 'deal', n: '空橋咖啡老闆的熟客招待', ev: 'core.r85.cafe' }] },
    alley: { t: [['陌生人', 0], ['新住戶', 15], ['常客', 35], ['社區熟人', 60], ['舊巷之友', 85]],
      un: [{ r: 15, k: 'invite', n: '鄰居的家常晚餐', ev: 'alley.r15.dinner' }, { r: 35, k: 'goods', n: '夜市老攤的私房滷味', ev: 'alley.r35.secret' }, { r: 35, k: 'job', n: '社區活動委託', ev: 'alley.r35.job' },
        { r: 60, k: 'deal', n: '舊巷店家九五折（店家結帳時套用）', ev: 'alley.r60.deal' }, { r: 85, k: 'event', n: '巷口文化祭的主持人', ev: 'alley.r85.host' }] },
    academy: { t: [['參觀者', 0], ['旁聽生', 15], ['實驗室常客', 35], ['研究夥伴', 60], ['瀾核榮譽研究員', 85]],
      un: [{ r: 15, k: 'event', n: '公開課旁聽證', ev: 'academy.r15.class' }, { r: 35, k: 'job', n: '仿生實驗室資料委託', ev: 'academy.r35.job' }, { r: 60, k: 'goods', n: '內部測試版小工具', ev: 'academy.r60.beta' },
        { r: 85, k: 'invite', n: '天穹觀測站夜間研究邀請', ev: 'academy.r85.night' }] },
    port: { t: [['路人', 0], ['業界新人', 15], ['熟面孔', 35], ['圈內紅人', 60], ['星港之光', 85]],
      un: [{ r: 15, k: 'job', n: '片場臨時工作', ev: 'port.r15.extra' }, { r: 35, k: 'goods', n: '頒獎典禮觀禮門票', ev: 'port.r35.ticket', hid: 'award' }, { r: 35, k: 'event', n: '同人展獨立展位', ev: 'port.r35.booth' },
        { r: 60, k: 'invite', n: '國際時裝週邀請', ev: 'port.r60.fashion', hid: 'fashion' }, { r: 85, k: 'deal', n: '錄音室熟客時段', ev: 'port.r85.studio' }] },
    green: { t: [['迷路的人', 0], ['夜行者', 15], ['灰線熟客', 35], ['解謎同好', 60], ['灰線守秘人', 85]],
      un: [{ r: 15, k: 'goods', n: '古董店的舊城明信片', ev: 'green.r15.card' }, { r: 35, k: 'hidden', n: '午夜美術館（夜間）', ev: 'green.r35.museum', hid: 'museum' }, { r: 60, k: 'job', n: '地下藝術館的修復委託', ev: 'green.r60.job' },
        { r: 85, k: 'invite', n: '灰線電台深夜節目邀請', ev: 'green.r85.radio' }] },
    sea: { t: [['遊客', 0], ['海風常客', 15], ['濱海住民', 35], ['海堤朋友', 60], ['潮汐守望者', 85]],
      un: [{ r: 15, k: 'event', n: '水族館夜間導覽', ev: 'sea.r15.night' }, { r: 35, k: 'hidden', n: '海底玻璃劇場', ev: 'sea.r35.deep', hid: 'deepsea' }, { r: 60, k: 'job', n: '植物園溫室委託', ev: 'sea.r60.job' },
        { r: 85, k: 'deal', n: '度假酒店住民優惠', ev: 'sea.r85.hotel' }] }
  };
  var UNK = { goods: '特殊商品', event: '限定活動', invite: 'NPC 邀約', job: '委託', deal: '優惠', hidden: '隱藏場所' };

  // ================= 節慶表（依裝置的真實日期；gdd PART 15） =================
  var FEST = [
    { id: 'newyear', n: '新年祭典', dist: 'alley', from: [1, 1], to: [1, 10], d: '舊巷新年市集、限定新年裝飾' },
    { id: 'choco', n: '巧克力節', dist: 'port', from: [2, 7], to: [2, 14], d: '在星港做手作巧克力，送給朋友和隊友' },
    { id: 'sakura', n: '櫻花祭', dist: 'alley', from: [3, 20], to: [4, 10], d: '舊巷學園街、海堤植物園賞花與攝影' },
    { id: 'flower', n: '春日花展', dist: 'sea', from: [4, 15], to: [5, 10], d: '海堤植物園花藝設計' },
    { id: 'anniv', n: '新霓市週年慶', dist: '', from: [6, 18], to: [6, 24], d: '全城紀念商品、城市活動、虹色夢境樂園開放' },
    { id: 'summer', n: '夏日音樂節', dist: 'port', from: [7, 10], to: [7, 31], d: '星港、海堤的戶外舞台演出' },
    { id: 'fireworks', n: '海濱煙火祭', dist: 'sea', from: [8, 1], to: [8, 20], d: '海堤煙火景觀、祭典攤位' },
    { id: 'fashion', n: '城市時裝週', dist: 'port', from: [9, 1], to: [9, 15], d: '星港時裝秀、浮空時裝展館開放' },
    { id: 'tech', n: '科技博覽會', dist: 'academy', from: [9, 20], to: [10, 5], d: '瀾核新產品發表、研究展示' },
    { id: 'halloween', n: '萬聖節', dist: 'green', from: [10, 20], to: [10, 31], d: '灰線解謎、南瓜主題裝飾' },
    { id: 'xmas', n: '聖誕節', dist: '', from: [12, 1], to: [12, 26], d: '全城聖誕樹、雪景、聖誕市集與禮物' },
    { id: 'nye', n: '跨年活動', dist: 'core', from: [12, 31], to: [12, 31], d: '霓虹中心跨年倒數、全息演出' }
  ];
  // 聖誕節事件鏈（gdd 15：公告→商店換裝飾→大聖誕樹→聖誕市集→買裝飾→布置住宅→做甜品禮物→城市活動→紀念品→節慶相冊）
  var XMAS = [['xmas.01', '城市公告'], ['xmas.02', '商店換上聖誕裝飾'], ['xmas.03', '中心大聖誕樹點燈'], ['xmas.04', '舊巷聖誕市集'], ['xmas.05', '挑選聖誕裝飾'],
    ['xmas.06', '布置自己的家'], ['xmas.07', '做甜品禮物'], ['xmas.08', '霓虹中心聖誕遊行'], ['xmas.09', '城市紀念品'], ['xmas.10', '節慶相冊']];

  // ================= LUCID 團體宿舍（星港娛樂區・6 人・98㎡）：5 位原創隊友，各自作息不同 =================
  // sch：[開始的時刻(小時), 在哪裡, 在做什麼]
  var LUCID = [
    { k: 'qing', n: '季晴', role: '隊長・主舞', tag: '穩重、會照顧人、早睡早起', skill: '編舞', c: '#9B6BFF',
      sch: [[0, '宿舍', '早就睡了'], [6.5, '海堤', '沿著海堤晨跑'], [8, '宿舍', '幫大家做早餐'], [9, 'STARLIGHT 經紀公司', '在舞蹈室排練'], [12.5, '星港', '在公司附近吃午餐'], [14, 'STARLIGHT 經紀公司', '幫新歌編舞'], [18, '宿舍', '回宿舍休息'], [19, '宿舍', '和大家吃飯、看打歌節目'], [21.5, '宿舍', '整理明天的行程表'], [23, '宿舍', '準時睡覺']] },
    { k: 'man', n: '溫小滿', role: '主唱', tag: '開朗、愛吃、很會烤點心', skill: '聲樂、烘焙', c: '#FF4FD8',
      sch: [[0, '宿舍', '還在客廳追劇'], [1, '宿舍', '睡著了'], [8.5, '宿舍', '起床找早餐'], [10, 'Aurora 錄音室', '上聲樂課'], [12, '宿舍', '回宿舍拿忘記的歌譜'], [13, '星港', '在外面吃午餐'], [15, 'Aurora 錄音室', '錄新歌的 demo'], [19, '宿舍', '和大家吃飯、看打歌節目'], [21, '宿舍', '烤明天要帶去公司的點心']] },
    { k: 'ye', n: '陸星野', role: 'Rapper・作詞', tag: '夜貓子、嘴硬心軟、愛打遊戲', skill: '作詞', c: '#41E8FF',
      sch: [[0, '宿舍', '熬夜寫歌詞'], [2.5, '宿舍', '終於睡了'], [10.5, '宿舍', '剛起床，頭髮亂翹'], [12, '星港', '在外面吃午餐'], [14, 'Aurora 錄音室', '寫新歌的歌詞'], [17, 'STARLIGHT 經紀公司', '團體練習'], [19, '宿舍', '和大家吃飯'], [21, '宿舍', '拉大家一起打遊戲']] },
    { k: 'zhi', n: '白芷', role: '視覺・攝影', tag: '安靜、細心、喜歡植物', skill: '攝影、修圖', c: '#8FF6FF',
      sch: [[0, '宿舍', '睡了'], [7, '宿舍', '幫陽台的植物澆水'], [9, '時尚秀場', '拍雜誌內頁'], [12, '宿舍', '回宿舍睡午覺'], [14, '時尚秀場', '拍品牌形象照'], [18.5, '宿舍', '回到宿舍'], [20, '宿舍', '修今天拍的照片'], [23, '宿舍', '睡了']] },
    { k: 'an', n: '程予安', role: '老么・全能', tag: '認真、好奇、什麼都想學', skill: '舞蹈、樂器', c: '#FFD86B',
      sch: [[0, '宿舍', '睡了'], [7.5, '宿舍', '起床'], [8, '新霓科技大學', '去學校上課'], [16, 'STARLIGHT 經紀公司', '去公司練習'], [19, '宿舍', '和大家吃飯'], [21, '宿舍', '寫學校作業'], [23, '宿舍', '睡了']] }
  ];

  // ================= 寵物（舊巷「毛茸茸寵物屋」認養） =================
  var PETS = [
    { k: 'cat', n: '貓', art: '🐱', d: '獨立、愛乾淨，喜歡窗邊和紙箱', care: '每天餵食、清貓砂，定期剪指甲', names: ['麻糬', '奶茶', '小霧', '橘子'] },
    { k: 'dog', n: '狗', art: '🐶', d: '熱情黏人，每天都要出門散步', care: '每天散步兩次，耐心教基本指令', names: ['豆花', '阿布', '可樂', '饅頭'] },
    { k: 'rabbit', n: '兔子', art: '🐰', d: '安靜、有點膽小，最愛牧草', care: '活動空間要夠大，牧草不能斷', names: ['棉花', '雪球', '小米', '芝麻'] },
    { k: 'hamster', n: '倉鼠', art: '🐹', d: '晚上特別有精神，適合小空間', care: '籠子定期清理，晚上會跑滾輪', names: ['布丁', '湯圓', '小栗', '花生'] }
  ];

  // ================= 這個模組自己的背包物品（NeonCatalog.add；代號 story. 開頭） =================
  var INV = {
    'story.ornament': { n: '聖誕吊飾', cat: '裝飾', p: 60, keep: 0, desc: '可以掛在家裡的聖誕吊飾' },
    'story.gingerbread': { n: '手作薑餅', cat: '零食', p: 25, keep: 10, use: { food: 6, mood: 5, min: 5 }, desc: '自己烤的聖誕薑餅，可以送人' },
    'story.choco': { n: '手作巧克力', cat: '零食', p: 30, keep: 14, use: { food: 4, mood: 6, min: 3 }, desc: '巧克力節做的友情巧克力' },
    'story.petfood': { n: '寵物飼料', cat: '日用品', p: 40, keep: 0, desc: '每天餵一次' },
    'story.pettoy': { n: '寵物玩具', cat: '日用品', p: 80, keep: 0, desc: '陪寵物玩用的小玩具' },
    'story.lantern': { n: '新年燈籠', cat: '裝飾', p: 70, keep: 0, desc: '舊巷新年市集的手作燈籠' },
    'story.pumpkin': { n: '南瓜燈', cat: '裝飾', p: 90, keep: 0, desc: '萬聖節的南瓜燈' },
    'story.snack': { n: '鄰居送的點心', cat: '零食', p: 0, keep: 3, use: { food: 10, mood: 4, min: 5 }, desc: '鄰居分給你的家常點心' },
    'story.seed': { n: '花種子', cat: '日用品', p: 35, keep: 0, desc: '可以種在陽台的花種子' },
    'story.cocoa': { n: '熱可可', cat: '飲料', p: 45, keep: 1, use: { en: 4, mood: 4, min: 5 }, desc: '冬天限定的熱可可' }
  };
  function regInv() { var C = W.NeonCatalog; if (!C || !C.add) return; Object.keys(INV).forEach(function (k) { if (!C.get(k)) C.add(k, INV[k]); }); }
  regInv();

  // ================= 隱藏地點（story-spec 第 6 節；零號記憶車站的場景由迷霧事件簿負責） =================
  // open(snap, st) 真的可以達成；acts：daily＝每天一次、once＝一次性紀念收藏
  function hasItem(s, id) { return (s.items || []).some(function (x) { return x && x.id === id; }); }
  function archCount(s) { return (s.items || []).filter(function (x) { return x && /^story\.arch\./.test(x.id); }).length; }
  function festOn(s, id) { return festIds(s.date).indexOf(id) >= 0; }
  var HIDDEN = [
    { id: 'garden', n: '雲端空中花園', dist: 'core', art: '🌿', cond: '住在天際高級公寓，或收到「空中花園下午茶邀請」（霓虹中心聲望 60）',
      open: function (s) { return s.home === 'core' || !!(s.flags || {})['story.inv_garden']; },
      desc: '天際線頂端的玻璃溫室花園，雲就在腳邊流過。',
      acts: [{ k: 'walk', n: '在花園裡慢慢散步', daily: 1, fx: { min: 30, mood: 8, en: 4 }, log: '你繞著空中花園走了一圈，城市在腳下安靜下來。' },
        { k: 'photo', n: '拍一張雲上的夜景', once: 1, fx: { min: 10, items: [{ id: 'story.mem.garden', n: '雲端空中花園的照片', cat: '紀念', from: '霓虹中心', note: '在雲端空中花園拍的城市全景' }] }, log: '快門按下的那一刻，整座新霓市都亮著。' },
        { k: 'trim', n: '跟園丁學修剪花枝', daily: 1, fx: { min: 40, en: -4, attr: { cre: 1 } }, log: '園丁教你看花枝的方向，剪完整排玫瑰都精神多了。' },
        { k: 'tea', n: '喝一杯花草茶', daily: 1, fx: { min: 20, coin: -90, en: 6, mood: 4 }, log: '花草茶帶著淡淡的薄荷香。' }] },
    { id: 'zero', n: '零號記憶車站', dist: 'green', art: '🚉', mist: 1, cond: '完成迷霧事件簿 GL-001「不存在的第七站」（場景在迷霧事件簿裡）',
      open: function (s) { return (s.flags || {})['hidden.zero_station'] === true; }, desc: '地圖上消失多年的第七站。', acts: [] },
    { id: 'museum', n: '午夜美術館', dist: 'green', art: '🖼️', cond: '夜間（19:00–05:00）限定；地下灰線聲望 35，或拿到「午夜展覽傳單」',
      open: function (s) { return !!s.night && (((s.rep || {}).green || 0) >= 35 || !!(s.flags || {})['story.museum']); },
      desc: '只在夜裡開門的地下美術館，展品每晚都不太一樣。',
      acts: [{ k: 'see', n: '看今晚的限定展', daily: 1, fx: { min: 45, mood: 6, attr: { cre: 1 } }, log: '展廳裡只有腳步聲，你在一幅沒有署名的畫前站了很久。' },
        { k: 'book', n: '在留言簿寫一句話', once: 1, fx: { min: 10, items: [{ id: 'story.mem.museum', n: '午夜美術館留言頁', cat: '紀念', from: '地下灰線', note: '你在午夜美術館留言簿寫下的一句話' }] }, log: '你寫下一句話，旁邊有人用鉛筆畫了一顆小星星回應。' },
        { k: 'tour', n: '參加館員的夜間導覽', daily: 1, fx: { min: 40, coin: -60, attr: { int: 1 } }, log: '館員說，每一件展品都是城市裡某個人的回憶。' }] },
    { id: 'award', n: '星光頒獎殿堂', dist: 'port', art: '🏆', cond: '已踏入娛樂圈、粉絲 20,000 以上，或持有「頒獎典禮觀禮門票」（星港聲望 35）',
      open: function (s) { return !!s.ent || s.fans >= 20000 || hasItem(s, 'story.ticket.award'); },
      desc: '紅毯從入口一路鋪進大廳，牆上是歷屆得獎者的照片。',
      acts: [{ k: 'carpet', n: '走一次紅毯', daily: 1, fx: { min: 30, mood: 8, fans: 60 }, log: '閃光燈一路亮過去，你記得要抬頭、要微笑。' },
        { k: 'hall', n: '參觀歷屆獎座', daily: 1, fx: { min: 30, attr: { cha: 1 } }, log: '每一座獎盃旁邊都寫著得獎者想感謝的人。' },
        { k: 'hand', n: '在星光牆按下手印', once: 1, fx: { min: 10, items: [{ id: 'story.mem.award', n: '星光牆手印卡', cat: '紀念', from: '星港娛樂', note: '在星光頒獎殿堂留下的手印紀念卡' }] }, log: '手印卡還有點溫溫的。' }] },
    { id: 'dream', n: '虹色夢境樂園', dist: 'sea', art: '🎠', cond: '新霓市週年慶（6/18–6/24）期間，或持有「週年慶紀念票」',
      open: function (s) { return festOn(s, 'anniv') || hasItem(s, 'story.ticket.dream'); },
      desc: '只在城市週年慶出現的彩虹色樂園，旋轉木馬會發光。',
      acts: [{ k: 'ride', n: '搭夢境旋轉木馬', daily: 1, fx: { min: 30, mood: 10 }, log: '木馬一圈一圈轉，燈光像糖果一樣。' },
        { k: 'parade', n: '看週年遊行', daily: 1, fx: { min: 40, mood: 6, rep: { sea: 1 } }, log: '遊行隊伍把彩帶灑到你頭上。' },
        { k: 'badge', n: '領一枚週年紀念徽章', once: 1, fx: { min: 5, items: [{ id: 'story.mem.dream', n: '虹色夢境週年徽章', cat: '紀念', from: '海堤濱海', note: '新霓市週年慶的限定徽章' }] }, log: '徽章在陽光下會變顏色。' }] },
    { id: 'deepsea', n: '海底玻璃劇場', dist: 'sea', art: '🪼', cond: '海堤的水族館夜間導覽之後，收到潛水員的邀請（海堤聲望 35）',
      open: function (s) { return !!(s.flags || {})['story.deepsea']; },
      desc: '劇場在海面下，四面都是玻璃，水母從觀眾頭上游過。',
      acts: [{ k: 'show', n: '看一場海底光影劇', daily: 1, fx: { min: 60, coin: -120, mood: 10 }, log: '光影從水裡穿過來，整個劇場像在呼吸。' },
        { k: 'jelly', n: '跟水母一起發呆', daily: 1, fx: { min: 30, en: 8 }, log: '你看著水母慢慢漂，呼吸也跟著慢下來。' },
        { k: 'prog', n: '收下今晚的節目單', once: 1, fx: { min: 5, items: [{ id: 'story.mem.deepsea', n: '海底玻璃劇場節目單', cat: '紀念', from: '海堤濱海', note: '印著水母插畫的節目單' }] }, log: '節目單摸起來有一點海水的鹹味。' }] },
    { id: 'capsule', n: '舊城時間膠囊', dist: 'alley', art: '⏳', cond: '收集 5 份「城市歷史檔案」（各區事件會給）',
      open: function (s) { return archCount(s) >= 5; },
      desc: '舊巷老郵局的地下室裡，放著幾十年前市民埋下的時間膠囊。',
      acts: [{ k: 'open', n: '打開屬於這條巷子的時間膠囊', once: 1, fx: { min: 30, mood: 10, items: [{ id: 'story.mem.capsule', n: '舊城時間膠囊的老照片', cat: '紀念', from: '舊巷市集', note: '幾十年前舊巷居民留下的合照' }] }, log: '膠囊裡是一張老合照，背面寫著：「希望以後的舊巷，也一樣熱鬧。」' },
        { k: 'letter', n: '寫一封給未來的信放進去', once: 1, fx: { min: 30, items: [{ id: 'story.letter.future', n: '寫給未來的信（收執聯）', cat: '紀念', from: '舊巷市集', note: '你放進時間膠囊的信，收執聯上寫著開啟日期' }] }, log: '你把信折好放進去，管理員蓋上一個新的日期章。' },
        { k: 'read', n: '翻翻舊巷的老照片', daily: 1, fx: { min: 30, attr: { eq: 1 }, rep: { alley: 1 } }, log: '照片裡的夜市攤位，有幾攤現在還在。' }] },
    { id: 'film', n: '天空影城', dist: 'core', art: '🎬', cond: '天空影展期間（霓虹中心事件「天空影展開幕」後 3 天內，或每年 11/1–11/10）',
      open: function (s) { var f = (s.flags || {})['story.film']; return (typeof f === 'number' && s.day - f >= 0 && s.day - f <= 2) || dateIn(s.date.m, s.date.d, [11, 1], [11, 10]); },
      desc: '大樓頂端臨時搭起的露天影城，銀幕後面就是夜空。',
      acts: [{ k: 'watch', n: '看一場露天首映', daily: 1, fx: { min: 120, coin: -80, mood: 8 }, log: '片尾字幕跑完，全場的人一起抬頭看星星。' },
        { k: 'talk', n: '參加映後座談', daily: 1, fx: { min: 40, attr: { cre: 1 } }, log: '導演說，這部片最難拍的是一場沒有台詞的戲。' },
        { k: 'stub', n: '收下影展紀念票根', once: 1, fx: { min: 5, items: [{ id: 'story.mem.film', n: '天空影展紀念票根', cat: '紀念', from: '霓虹中心', note: '天空影城的限定票根' }] }, log: '票根上印著今晚的日期。' }] },
    { id: 'snow', n: '雪國臨時小鎮', dist: 'sea', art: '⛄', cond: '冬季節慶限定（每年 12 月到 2 月）',
      open: function (s) { return s.date.m === 12 || s.date.m <= 2; },
      desc: '海月沙灘在冬天變成一座雪國小鎮，木屋裡賣熱可可。',
      acts: [{ k: 'snowman', n: '堆一個雪人', daily: 1, fx: { min: 30, en: -4, mood: 10 }, log: '雪人的鼻子是你在市集買的小紅蘿蔔。' },
        { k: 'cocoa', n: '在木屋喝熱可可', daily: 1, fx: { min: 20, coin: -50, en: 6, food: 6 }, log: '熱可可上面漂著兩顆小棉花糖。' },
        { k: 'globe', n: '收下雪國雪花球', once: 1, fx: { min: 5, items: [{ id: 'story.mem.snow{y}', n: '{y} 雪國雪花球', cat: '紀念', from: '海堤濱海', note: '雪國臨時小鎮的限定雪花球' }] }, log: '搖一搖，小鎮就下起雪。' }] },
    { id: 'fashion', n: '浮空時裝展館', dist: 'port', art: '👗', cond: '城市時裝週（9/1–9/15）期間，或收到「國際時裝週邀請」（星港聲望 60）',
      open: function (s) { return festOn(s, 'fashion') || !!(s.flags || {})['story.fashion_inv']; },
      desc: '整座展館浮在星港上空，伸展台是一條發光的橋。',
      acts: [{ k: 'show', n: '看一場浮空走秀', daily: 1, fx: { min: 60, mood: 8, attr: { cha: 1 } }, log: '模特兒走過光橋，裙襬像在水裡飄。' },
        { k: 'try', n: '試穿展示服', daily: 1, fx: { min: 30, mood: 5, attr: { cre: 1 } }, log: '設計師幫你把袖口折了兩折：「這樣比較像你。」' },
        { k: 'inv', n: '收藏展館邀請函', once: 1, fx: { min: 5, items: [{ id: 'story.mem.fashion', n: '浮空時裝展館邀請函', cat: '紀念', from: '星港娛樂', note: '燙銀字的展館邀請函' }] }, log: '邀請函的邊緣會反光。' }] }
  ];
  var HID = {}; HIDDEN.forEach(function (h) { HID[h.id] = h; });

  // ================= 小工具 =================
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  // 可重現的亂數：同一個種子（例如 snap.day、snap.min）一定得到同一串數字，行為可以測
  function rng(seed) { var a = (typeof seed === 'number' ? seed : hash(seed)) >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function inList(v, x) { return Array.isArray(x) ? x.indexOf(v) >= 0 : v === x; }
  function hourIn(min, a, b) { var h = (min / 60) % 24; return a <= b ? h >= a && h < b : h >= a || h < b; }
  function dateIn(m, d, from, to) { var x = m * 100 + d, f = from[0] * 100 + from[1], t = to[0] * 100 + to[1]; return f <= t ? x >= f && x <= t : x >= f || x <= t; }
  function festIds(date) { if (!date) return []; return FEST.filter(function (f) { return dateIn(date.m, date.d, f.from, f.to); }).map(function (f) { return f.id; }); }
  function festOf(id) { for (var i = 0; i < FEST.length; i++) if (FEST[i].id === id) return FEST[i]; return null; }
  function adult(s) { var a = s && s.me ? s.me.age : null; return typeof a === 'number' && isFinite(a) && a >= 18; }
  function lim(opt) { return LIM[opt] || LIM.mid; }
  function mm(n) { return n >= 60 ? (n % 60 ? (n / 60).toFixed(1) : n / 60) + ' 小時' : n + ' 分'; }
  function sgn(n) { return (n > 0 ? '+' : '−') + Math.abs(n); }
  function hh(h) { var x = Math.floor(h), m = Math.round((h - x) * 60); return String(x).padStart(2, '0') + ':' + String(m).padStart(2, '0'); }

  // ================= 模組進度（H.ext('story')）：只存必要的 id 與天數 =================
  function norm(x) {
    x = x && typeof x === 'object' ? x : {};
    var o = function (v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }, a = function (v) { return Array.isArray(v) ? v : []; };
    return { v: 1, seen: o(x.seen), sk: o(x.sk), y: o(x.y), d: x.d | 0, n: x.n | 0, lm: typeof x.lm === 'number' ? x.lm : -999, log: a(x.log).slice(-LOGMAX), q: a(x.q).slice(0, QMAX),
      lucid: x.lucid && typeof x.lucid === 'object' ? x.lucid : null, pet: x.pet && typeof x.pet === 'object' ? x.pet : null, sf: typeof x.sf === 'number' ? x.sf : -99,
      got: o(x.got), hp: o(x.hp), hm: typeof x.hm === 'string' ? x.hm : '', mv: typeof x.mv === 'number' ? x.mv : null, fd: x.fd | 0 };
  }
  function petOf(st) { var p = st && st.pet; if (!p) return { k: '', n: '你的寵物', kn: '寵物', art: '🐾' }; var P = PETS.filter(function (x) { return x.k === p.k; })[0]; return { k: p.k, n: p.n || '你的寵物', kn: P ? P.n : '寵物', art: P ? P.art : '🐾' }; }

  // 文字代入：{name}{pron}{loc}{dist}{home}{pet}{petk}{no}{time}{y}
  function fill(t, s, st, extra) {
    s = s || {}; var me = s.me || {}, pet = petOf(st);
    return String(t == null ? '' : t).replace(/\{(\w+)\}/g, function (m, k) {
      switch (k) {
        case 'name': return me.name || '你';
        case 'pron': return me.pron || 'TA';
        case 'loc': return s.locName || s.distName || '這裡';
        case 'dist': return s.distName || '';
        case 'home': return s.homeName || '家';
        case 'pet': return pet.n;
        case 'petk': return pet.kn;
        case 'no': return (extra && extra.no) || 'NC-00000';
        case 'time': return s.hhmm || '';
        case 'y': return String((s.date && s.date.y) || '');
        default: return m;
      }
    });
  }
  function orderNo(s) { var R = rng('no|' + s.day + '|' + s.min); return 'NC-' + String(Math.floor(R() * 90000) + 10000).slice(0, 5); }

  // ================= 條件 =================
  function D() { return W.NeonStoryData || null; }
  var BY = null, BYSRC = null;
  function evById(id) { var d = D(); if (!d) return null; if (BYSRC !== d.events) { BY = {}; d.events.forEach(function (e) { BY[e.id] = e; }); BYSRC = d.events; } return BY[id] || null; }
  function maxMin(ev) { var m = 0; (ev.choices || []).forEach(function (c) { var a = (c.fx && c.fx.min) || 0, b = (c.alt && c.alt.fx && c.alt.fx.min) || 0; m = Math.max(m, a, b); }); return m; }

  // ctx：{ s: snap, st, type, data, fest: [今天的節慶], opt: { safety, easy } }
  function match(ev, c) {
    var w = ev.when || {}, s = c.s, st = c.st, f = s.flags || {}, k, i;
    if (c.type) { var tr = w.trig || TRIG; if (tr.indexOf(c.type) < 0) return false; }
    if (w.act && !(c.type === 'act' && c.data && inList(c.data.k, w.act))) return false;
    if (w.trans && c.type && c.type !== 'arrive') return false;
    if (w.dist && !inList(s.dist, w.dist)) return false;
    if (w.loc != null && !inList(s.loc, w.loc)) return false;
    if (w.locType && !inList(s.locType, w.locType)) return false;
    if (w.locName && !inList(s.locName, w.locName)) return false;
    if (w.atHome != null && !!s.atHome !== !!w.atHome) return false;
    if (w.homeDist && s.dist !== s.homeDist) return false;
    if (w.home && !inList(s.home, w.home)) return false;
    if (w.night != null && !!s.night !== !!w.night) return false;
    if (w.hours && !hourIn(s.min, w.hours[0], w.hours[1])) return false;
    if (w.wx && !inList(s.wx, w.wx)) return false;
    if (w.season && !inList(s.season, w.season)) return false;
    if (w.month && !inList(s.date.m, w.month)) return false;
    if (w.date && !dateIn(s.date.m, s.date.d, w.date[0], w.date[1])) return false;
    if (w.fest) { var fs = Array.isArray(w.fest) ? w.fest : [w.fest]; if (!fs.some(function (x) { return c.fest.indexOf(x) >= 0; })) return false; }
    if (w.flags) for (k in w.flags) { var want = w.flags[k], have = f[k]; if (want === true ? !have : have !== want) return false; }
    if (w.notFlags) for (i = 0; i < w.notFlags.length; i++) if (f[w.notFlags[i]]) return false;
    if (w.rep) for (k in w.rep) if (((s.rep || {})[k] || 0) < w.rep[k]) return false;
    if (w.repMax) for (k in w.repMax) if (((s.rep || {})[k] || 0) > w.repMax[k]) return false;
    if (w.minDay && s.day < w.minDay) return false;
    if (w.ent != null && !!s.ent !== !!w.ent) return false;
    if (w.star && !(s.ent || f['story.lucid'] || s.fans >= 1000)) return false;
    if (w.origin && !inList((s.me || {}).origin, w.origin)) return false;
    if (w.lucid != null && !!f['story.lucid'] !== !!w.lucid) return false;
    if (w.dorm && !(f['story.lucid'] && (s.dist === 'port' || (s.atHome && s.night)))) return false;
    if (w.pet != null && !!f['pet.has'] !== !!w.pet) return false;
    if (w.items && !w.items.every(function (id) { return hasItem(s, fill(id, s)); })) return false;
    if (w.noItems && w.noItems.some(function (id) { return hasItem(s, fill(id, s)); })) return false;
    if (w.inv) for (k in w.inv) if (((s.inv || {})[k] || 0) < w.inv[k]) return false;
    if (w.fans && (s.fans || 0) < w.fans) return false;
    if (w.coin && (s.coin || 0) < w.coin) return false;
    if (w.moved && !(st.mv != null && s.day - st.mv >= 0 && s.day - st.mv <= 5)) return false;
    if (w.bday && !(s.me && s.me.bday && s.me.bday[0] === s.date.m && s.me.bday[1] === s.date.d)) return false;
    if (w.arch != null && archCount(s) < w.arch) return false;
    if (w.broken != null && (!!f['home.broken'] !== !!w.broken)) return false;
    return true;
  }
  // 規則面的篩選（設定、冷卻、每年一次、安全事件間隔、時間來不來得及）
  function gate(ev, c, fromQ) {
    var s = c.s, st = c.st, o = c.opt || {};
    if (ev.neg && o.easy) return false;                                   // 輕鬆模式：不出負面生活事件
    if ((ev.safety || ev.sw || ev.cat === 'safe') && o.safety === false) return false;   // 安全類事件開關（含陌生訪客門鈴）
    if (ev.safety && !(((s.flags || {})['story.lucid']) || (s.fans || 0) >= 5000)) return false;
    if (ev.safety && !fromQ && s.day - st.sf < SAFE_GAP) return false;     // 每 7 天最多一次（後續不受限，才能好好收尾）
    if (!fromQ) {
      if (ev.follow) return false;                                        // 後續只從佇列出
      var seen = st.seen[ev.id];
      if (seen != null && (ev.once || s.day - seen < (ev.cool == null ? 3 : ev.cool))) return false;
      var sk = st.sk[ev.id];                                              // 一次性事件被跳過／婉拒：只算冷卻，之後還會再出現
      if (sk != null && s.day - sk < (ev.cool == null ? 3 : ev.cool)) return false;
      if (ev.yearly && st.y[ev.id] === s.date.y) return false;
    }
    if (s.min + maxMin(ev) > 1440) return false;
    return true;
  }
  function mkctx(s, st, type, data, opt) { return { s: s, st: st, type: type || '', data: data || {}, fest: festIds(s.date), opt: opt || {} }; }
  function dueQ(c) {
    var s = c.s, out = [];
    c.st.q.forEach(function (q) {
      if (!q || q.d > s.day || (q.x != null && s.day > q.x)) return;
      if (q.dist && q.dist !== s.dist) return;
      if (q.loc != null && q.loc !== s.loc) return;
      if (q.home && !s.atHome) return;
      var ev = evById(q.id); if (!ev || !gate(ev, c, true) || !match(ev, c)) return;
      out.push({ q: q, ev: ev });
    });
    return out;
  }
  // 現在可以出的事件（不含機率）
  function eligible(s, st, type, data, opt, cat) {
    var d = D(); if (!d) return [];
    var c = mkctx(s, st, type, data, opt);
    return d.events.filter(function (e) { return (!cat || inList(e.cat, cat)) && gate(e, c, false) && match(e, c); });
  }
  // 決定這一刻要不要出事件：回傳 { ev, q } 或 null。k：同一分鐘內第幾次 tick（讓等待也有機會，但結果可重現）
  // opts.force：跳過機率、每日上限、間隔（測試用）；opts.cat：只看某些分類
  function decide(s, st, type, data, k, opt, opts) {
    opts = opts || {}; opt = opt || {};
    if (!D() || !s || s.scr !== 'city' || s.virt) return null;
    var day = s.day, n = st.d === day ? st.n : 0;
    if (!opts.force) {
      if (n >= lim(opt.freq)) return null;
      if (st.d === day && s.min - st.lm < GAP) return null;
    }
    var R = rng('story|' + day + '|' + s.min + '|' + type + '|' + (k | 0) + '|' + n);
    var c = mkctx(s, st, type, data, opt);
    var qs = dueQ(c).filter(function (x) { return !opts.cat || inList(x.ev.cat, opts.cat); });
    var r1 = R();
    if (qs.length && (opts.force || r1 < (PQ[type] || 0.5))) return qs[0];
    var pool = eligible(s, st, type, data, opt, opts.cat);
    if (!pool.length) return null;
    if (!opts.force && R() >= (PR[type] || 0.2)) return null;
    var tot = 0; pool.forEach(function (e) { tot += e.weight || 3; });
    var x = R() * tot, pick = pool[pool.length - 1];
    for (var i = 0; i < pool.length; i++) { x -= pool[i].weight || 3; if (x < 0) { pick = pool[i]; break; } }
    if (pick.safety && !opts.force && R() > 0.3) return null;             // 藝人安全事件：機率再壓低
    return { ev: pick, q: null };
  }

  // ================= 效果 =================
  function buildFx(c, s, st) {
    var fx = clone(c.fx || {});
    if (c.set) fx.flags = Object.assign({}, fx.flags || {}, c.set);
    if (fx.flags) Object.keys(fx.flags).forEach(function (k) { var v = fx.flags[k]; if (v === '$day') fx.flags[k] = s.day; else if (v === '$y') fx.flags[k] = s.date.y; });
    if (fx.items) fx.items = fx.items.map(function (it) { return { id: fill(it.id, s, st), n: fill(it.n, s, st), cat: it.cat || '收藏', from: it.from || s.distName || '', note: fill(it.note || '', s, st), rare: it.rare || '' }; });
    if (fx.ta && !adult(s)) delete fx.ta;                                  // 年齡未知或未滿 18：不動 TA 的關係值
    return fx;
  }
  function needOk(need, s, st) {
    if (!need) return { ok: true };
    var f = s.flags || {}, k;
    if (need.lucid && !f['story.lucid']) return { ok: false, why: '要先加入 LUCID' };
    if (need.pet && !f['pet.has']) return { ok: false, why: '要先有寵物' };
    if (need.rep) for (k in need.rep) if (((s.rep || {})[k] || 0) < need.rep[k]) return { ok: false, why: '需要' + DS[k] + '聲望 ' + need.rep[k] };
    if (need.items) for (k = 0; k < need.items.length; k++) if (!hasItem(s, need.items[k])) return { ok: false, why: '還沒有需要的東西' };
    if (need.en && (s.en || 0) < need.en) return { ok: false, why: '太累了，先休息' };
    if (need.flags) for (k in need.flags) if (!f[k]) return { ok: false, why: need.why || '條件還沒達成' };
    return { ok: true };
  }
  function invName(id) { var C = W.NeonCatalog; return (C && C.name && C.name(id)) || (INV[id] && INV[id].n) || id; }
  function fxSummary(fx, extra) {
    var p = [];
    if (!fx) return '';
    if (fx.coin) p.push('霓幣 ' + sgn(fx.coin));
    if (fx.en) p.push('精力 ' + sgn(fx.en));
    if (fx.food) p.push('飽食 ' + sgn(fx.food));
    if (fx.mood) p.push('心情 ' + sgn(fx.mood));
    if (fx.fans) p.push('粉絲 ' + sgn(fx.fans));
    if (fx.clues) p.push('線索 +' + fx.clues);
    if (fx.ap) p.push('行動力 −' + fx.ap);
    if (fx.attr) Object.keys(fx.attr).forEach(function (k) { if (fx.attr[k]) p.push((ATTR_N[k] || k) + ' ' + sgn(fx.attr[k])); });
    if (fx.ta) Object.keys(fx.ta).forEach(function (k) { if (fx.ta[k]) p.push((TA_N[k] || k) + ' ' + sgn(fx.ta[k])); });
    if (fx.rep) Object.keys(fx.rep).forEach(function (k) { if (fx.rep[k]) p.push(DS[k] + '聲望 ' + sgn(fx.rep[k])); });
    if (fx.inv) Object.keys(fx.inv).forEach(function (k) { var d = fx.inv[k]; if (d) p.push((d > 0 ? '＋' : '用掉 ') + invName(k) + ' ×' + Math.abs(d)); });
    if (fx.items && fx.items.length) p.push('獲得：' + fx.items.map(function (x) { return x.n; }).join('、'));
    if (fx.flags && fx.flags['home.broken']) p.push((BROKEN[fx.flags['home.broken']] || '家電') + '需要維修');
    if (fx.flags && fx.flags['home.broken'] === null) p.push('家電修好了');
    if (fx.min) p.push(mm(fx.min));
    if (extra) p = p.concat(extra);
    return p.join(' · ');
  }
  function hintOf(c, fx) {
    var ex = [];
    if (c.lucid) ex.push('隊友友誼 ' + (c.lucid.all ? sgn(c.lucid.all) : '+'));
    if (c.then) ex.push('有後續');
    if (c.alt && c.alt.hint) ex.push(c.alt.hint);
    else if (c.alt) ex.push('結果不一定');
    var t = fxSummary(fx, ex);
    return [c.hint, t].filter(Boolean).join('｜');
  }

  // ================= 模組本體 =================
  var M = { id: 'story', H: null, st: null, tk: 0, lastMin: -1, lastDay: -1 };
  function H() { return M.H; }
  function opt() { var h = H(); if (!h) return { freq: 'mid', safety: true, easy: false }; return { freq: h.opt('story.freq') || 'mid', safety: h.opt('story.safety') !== false, easy: h.opt('story.easy') === true }; }
  function S() { if (!M.st) M.st = norm(H() ? H().ext('story') : null); return M.st; }
  function save() { if (H() && M.st) H().setExt('story', M.st); }
  function snap() { return H().snap(); }

  // 資料第一次需要時才載入
  var LOADING = false, FAILED = false, WAIT = [];
  function load(cb) {
    if (D()) { if (cb) cb(true); return; }
    if (cb) WAIT.push(cb);
    if (LOADING || !HAS_DOC) return;
    LOADING = true; FAILED = false;
    var sc = document.createElement('script'); sc.src = BASE + 'story-data.js'; sc.async = true;
    sc.onload = function () { LOADING = false; WAIT.splice(0).forEach(function (f) { try { f(!!D()); } catch (e) { console.warn('[新霓市劇情]', e); } }); };
    sc.onerror = function () { LOADING = false; FAILED = true; sc.remove(); WAIT.splice(0).forEach(function (f) { try { f(false); } catch (e) {} }); };
    document.head.appendChild(sc);
  }

  // 一次性事件裡，會給「城市歷史檔案」的那幾則：沒拿到檔案（跳過、婉拒）就不算完成，冷卻後還會再出現
  function givesArch(o) { return !!(o && o.fx && Array.isArray(o.fx.items) && o.fx.items.some(function (it) { return /^story\.arch\./.test(it && it.id || ''); })); }
  function retryable(ev, out, skipped) { return !!ev.once && (skipped || (ev.choices.some(givesArch) && !givesArch(out))); }
  function record(st, ev, s, pickName, skipped, retry) {
    if (st.d !== s.day) { st.d = s.day; st.n = 0; }
    st.n++; st.lm = s.min;
    if (retry) st.sk[ev.id] = s.day;                                       // 一次性事件沒完成：只記冷卻
    else { st.seen[ev.id] = s.day; delete st.sk[ev.id]; }
    if (!skipped && ev.yearly) st.y[ev.id] = s.date.y;
    if (ev.safety) st.sf = s.day;
    st.log.push([s.day, s.hhmm, String(ev.title || '').slice(0, 18), String(pickName || '').slice(0, 16), skipped ? 1 : 0]);
    if (st.log.length > LOGMAX) st.log = st.log.slice(-LOGMAX);
    // 控制大小：很久以前看過、而且不是一次性的事件就不用記了
    var ks = Object.keys(st.seen);
    if (ks.length > 260) ks.forEach(function (k) { var e = evById(k); if (!(e && e.once) && s.day - st.seen[k] > 90) delete st.seen[k]; });
    Object.keys(st.sk).forEach(function (k) { if (s.day - st.sk[k] > 30) delete st.sk[k]; });   // 冷卻早就過了，不用記
  }
  function queue(st, then, s) {
    var t = typeof then === 'string' ? { id: then } : then;
    if (!t || !t.id) return;
    st.q = st.q.filter(function (q) { return q.id !== t.id; });
    var d = s.day + (t.after | 0);
    st.q.push({ id: t.id, d: d, dist: t.dist || '', loc: t.loc == null ? null : t.loc, home: !!t.home, x: d + (t.keep || 7) });
    if (st.q.length > QMAX) st.q = st.q.slice(-QMAX);
  }
  function lucidAdd(st, ch) {
    var L = st.lucid; if (!L || !L.on) return;
    L.f = L.f || {};
    LUCID.forEach(function (m) { var d = (ch.all || 0) + (ch[m.k] || 0); if (d) L.f[m.k] = Math.max(0, Math.min(100, (L.f[m.k] || 20) + d)); });
  }
  function tidyQ(st, s) { st.q = st.q.filter(function (q) { return q && evById(q.id) && (q.x == null || s.day <= q.x); }); }

  // ---------- 事件畫面 ----------
  function css() {
    if (!HAS_DOC || document.getElementById('nui-story')) return;
    var st = document.createElement('style'); st.id = 'nui-story';
    st.textContent = [
      '.nst-err{margin:8px 2px;padding:10px 12px;border-radius:14px;background:rgba(255,120,120,.1);box-shadow:inset 0 0 0 1px rgba(255,140,140,.32);color:#FFC2B8;font-size:13.5px;line-height:20px}',
      '.nst-tip{margin:8px 2px;padding:10px 12px;border-radius:14px;background:rgba(65,232,255,.08);box-shadow:inset 0 0 0 1px rgba(143,246,255,.22);color:#BFF8FF;font-size:12.5px;line-height:19px}',
      '.nst-cam{display:flex;gap:12px;align-items:center;margin:4px 0 10px;padding:14px;border-radius:20px;background:radial-gradient(circle at 20% 30%,rgba(155,107,255,.28),rgba(8,6,28,.9) 70%);box-shadow:inset 0 0 0 1px rgba(143,246,255,.22)}',
      '.nst-cam-art{flex:none;width:68px;height:68px;border-radius:18px;display:flex;align-items:center;justify-content:center;font-size:36px;background:rgba(0,0,0,.35);box-shadow:inset 0 0 0 1px rgba(255,255,255,.14)}',
      '.nst-cam-t{min-width:0;display:flex;flex-direction:column;gap:3px}.nst-cam-t b{font-size:16px;line-height:22px;word-break:break-word}',
      '.nst-rec{font-family:Orbitron,"Noto Sans TC",sans-serif;font-size:10px;letter-spacing:.16em;color:#FF8CC6}',
      '.nst-cam-tag{font-size:12.5px;color:#8FF6FF;word-break:break-all}',
      '.nst-tabs .nui-chip,.nst-ch .nui-chip{min-height:44px}',
      '.nst-ch .nui-chip{min-width:44px}',
      '[data-story] .nui-x{width:44px;height:44px;line-height:44px;border-radius:22px}',
      '.nst-sec{margin:14px 2px 6px;font-size:14px;font-weight:800;letter-spacing:.04em;color:#F2F4FF;display:flex;align-items:center;gap:8px}.nst-sec:before{content:"";width:6px;height:6px;border-radius:3px;background:#FF8AE6;box-shadow:0 0 8px #FF4FD8;flex:none}',
      '.nst-d{margin:8px 0;padding:12px 14px;border-radius:18px;background:rgba(255,255,255,.04);box-shadow:inset 0 0 0 1px rgba(190,200,255,.12)}',
      '.nst-dh{display:flex;align-items:baseline;justify-content:space-between;gap:8px;margin-bottom:8px}.nst-dh b{font-size:15px}.nst-dh span{font-size:12.5px;color:#FFE38A;white-space:nowrap}',
      '.nst-ul{list-style:none;margin:8px 0 0;padding:0}.nst-ul li{display:flex;gap:8px;font-size:12.5px;line-height:18px;color:#8F98BE;padding:3px 0}.nst-ul li.on{color:#E6E9FF}.nst-ul li i{flex:none;width:18px;text-align:center;font-style:normal}',
      '.nst-ul li span{min-width:0;word-break:break-word}',
      '.nst-in{display:block;width:100%;box-sizing:border-box;height:48px;margin:8px 0;padding:0 14px;border:0;border-radius:14px;background:rgba(255,255,255,.07);box-shadow:inset 0 0 0 1px rgba(190,200,255,.24);color:#F2F4FF;font:inherit;font-size:16px;outline:0}',
      '.nst-in:focus{box-shadow:inset 0 0 0 1px rgba(143,246,255,.7)}',
      '.nst-m{display:flex;gap:10px;align-items:flex-start}.nst-mk{flex:none;width:40px;height:40px;border-radius:20px;display:flex;align-items:center;justify-content:center;font-weight:900;color:#14102E}',
      '.nst-m .t{flex:1;min-width:0}.nst-m .t b{font-size:15px}.nst-m .t small{display:block;font-size:12px;color:#A9B3D8;line-height:17px;margin-top:2px}',
      '.nst-now{display:block;font-size:12.5px;color:#8FF6FF;margin-top:4px}',
      '.nst-col{display:flex;flex-direction:column;gap:8px;margin-top:10px}',
      '.nst-log{display:flex;gap:10px;padding:8px 2px;border-bottom:1px solid rgba(190,200,255,.08);font-size:13px;line-height:19px}.nst-log .tm{flex:none;width:86px;color:#8F98BE;font-size:12px}.nst-log .tx{min-width:0;color:#E6E9FF}.nst-log .tx small{display:block;color:#A9B3D8;font-size:12px}'
    ].join('\n');
    document.head.appendChild(st);
  }
  function UI() { return W.NeonUI; }
  function errBox(t) { return UI().el('div', { class: 'nst-err', role: 'alert', text: '沒辦法這樣做：' + t }); }

  function present(ev, ctx, err) {
    var N = UI(); if (!N || !H()) return false;
    css();
    var s = snap(), st = S();
    ctx = ctx || {};
    if (!ctx.no) ctx.no = orderNo(s);
    var text = fill(ev.text, s, st, ctx);
    var tip = '';
    if (ev.safety) {
      text += '\n這則是藝人安全劇情：只會出現處理方式（封鎖、通報、找物業或公司、隊友支援），不是你的錯，也不是成名該付出的代價。';
      if (!H().opt('story.safetyTold')) tip = '可以在 城市手帳 › 設定 關掉這類劇情；每一則也都能直接跳過。';
    }
    var choices = (ev.choices || []).map(function (c, i) {
      var fx = buildFx(c, s, st), nd = needOk(c.need, s, st), chk = Object.keys(fx).length ? H().check(fx) : { ok: true };
      return { n: fill(c.n, s, st, ctx), hint: hintOf(c, fx), dis: !nd.ok || !chk.ok, why: !nd.ok ? nd.why : chk.err, run: function () { pick(ev, i, ctx); } };
    });
    var onClose = function (why) { if (why === 'pick') return; skip(ev, ctx); };
    var h;
    if (ev.door) {
      h = N.open({ kick: 'SMART DOORBELL · 智慧門鈴', title: '門外有一位訪客', sub: s.hhmm + ' · ' + (s.homeName || '我的家'), tapOut: false, onClose: onClose, closeLabel: '先不回應' });
      if (err) h.body.appendChild(errBox(err));
      h.body.appendChild(N.el('div', { class: 'nst-cam' }, [N.el('div', { class: 'nst-cam-art', text: ev.art || '🔔', 'aria-hidden': 'true' }),
        N.el('div', { class: 'nst-cam-t' }, [N.el('span', { class: 'nst-rec', text: '● LIVE · 門口鏡頭' }), N.el('b', { text: fill(ev.door.who, s, st, ctx) }), N.el('span', { class: 'nst-cam-tag', text: fill(ev.door.tag || '', s, st, ctx) })])]));
      text.split('\n').filter(Boolean).forEach(function (t) { h.body.appendChild(N.p(t)); });
      var box = N.el('div', { class: 'nui-acts' }), done = false; h.body.appendChild(box);
      choices.forEach(function (c) { box.appendChild(N.row({ title: c.n, sub: c.hint, dis: c.dis, why: c.why, run: function () { if (done) return; done = true; h.close('pick'); c.run(); } })); });
      box.appendChild(N.row({ title: '先不回應', sub: '不開門也沒關係，什麼都不會改變', run: function () { if (done) return; done = true; h.close('skip'); } }));
    } else {
      h = N.choice({ kick: CAT[ev.cat] || '新霓市', title: fill(ev.title, s, st, ctx), text: text, art: ev.art || '◆', choices: choices, skip: true, onClose: onClose,
        skipText: '跳過這則', skipHint: '不看這段，什麼都不會改變' });
      if (err) h.body.insertBefore(errBox(err), h.body.firstChild);
    }
    if (tip) { h.body.appendChild(N.el('div', { class: 'nst-tip', text: tip })); H().setOpt('story.safetyTold', true); }
    h.el.setAttribute('data-story', ev.id);
    M.cur = { ev: ev.id, h: h };
    return true;
  }
  function skip(ev, ctx) {
    var s = snap(), st = S();
    record(st, ev, s, '（跳過）', true, retryable(ev, null, true));
    if (ctx && ctx.q) st.q.forEach(function (q) { if (q.id === ctx.q.id) q.d = s.day + 1; });   // 後續延到明天，不會不見
    save(); M.cur = null;
  }
  function pick(ev, i, ctx) {
    var h = H(), s = snap(), st = S(), c = ev.choices[i], out = c;
    if (c.alt) { var R = rng('alt|' + ev.id + '|' + s.day + '|' + s.min + '|' + i); if (R() < c.alt.p) out = Object.assign({}, c, c.alt, { alt: null }); }
    var nd = needOk(out.need, s, st); if (!nd.ok) { present(ev, ctx, nd.why); return; }
    var fx = buildFx(out, s, st);
    var r = Object.keys(fx).length ? h.apply(fx, 'story') : { ok: true };
    if (!r.ok) { present(ev, ctx, r.err || '不符合規則'); return; }   // 失敗：說清楚原因，流程不前進
    record(st, ev, s, fill(c.n, s, st, ctx), false, retryable(ev, out, false));
    if (ctx && ctx.q) st.q = st.q.filter(function (q) { return q.id !== ev.id; });
    if (out.then) queue(st, out.then, s);
    if (out.lucid) lucidAdd(st, out.lucid);
    tidyQ(st, s);
    save(); M.cur = null;
    if (out.log) h.log(fill(out.log, s, st, ctx), out.lk || 'act');
    if (out.feed) h.feed(out.feed[0], fill(out.feed[1], s, st, ctx), out.feed[2] || s.dist);
    if (out.then && (typeof out.then === 'string' || !out.then.silent)) h.toast(out.then.after ? '這件事明天還有後續' : '這件事還有後續');
    if (out.flow) setTimeout(function () { runFlow(out.flow); }, 380);
  }
  function runFlow(f) {
    if (f === 'pet') openPet();
    else if (f === 'lucid') openLucidApply();
    else if (f === 'book') openBook();
    else if (/^hidden:/.test(f)) openHidden(f.slice(7));
  }

  // ---------- 試著觸發（tick／arrive／act／day） ----------
  function tryFire(type, data, opts, s0) {
    opts = opts || {};
    var h = H(); if (!h || !D()) return null;
    var s = s0 || snap();
    if (s.scr !== 'city' || s.virt) return null;
    if (!opts.force && (h.busy() || (UI() && UI().isOpen()))) return null;
    var st = S();
    if (type === 'tick') { if (s.min !== M.lastMin) { M.lastMin = s.min; M.tk = 0; } else M.tk++; }
    var r = decide(s, st, type, data, type === 'tick' ? M.tk : 0, opt(), opts);
    if (!r) return null;
    if (!present(r.ev, { q: r.q, src: type })) return null;
    return r.ev.id;
  }

  // 節慶旗標（事件傳播：其他模組讀 flags['story.fest'] 換裝飾、人流）
  function syncFest(s) {
    var ids = festIds(s.date), main = ids[0] || null, cur = (s.flags || {})['story.fest'] || null;
    if (cur === main) return;
    H().apply({ flags: { 'story.fest': main } }, 'story');
  }
  function dayStart(s) {
    var st = S();
    if (st.fd === s.day) return;
    st.fd = s.day;
    festIds(s.date).forEach(function (id) { var F = festOf(id); if (F) H().feed('節慶', F.n + '進行中：' + F.d + '。', F.dist || ''); });
    tidyQ(st, s); save();
  }
  function trackHome(s) {
    var st = S();
    if (!st.hm) { st.hm = s.home; save(); return; }
    if (st.hm !== s.home) { st.hm = s.home; st.mv = s.day; save(); }   // 搬家了：之後 5 天會出搬家劇情
  }

  M.init = function (h) { M.H = h; M.st = null; regInv(); };
  M.on = function (type, s, data) {
    if (!M.H) return false;
    if (type === 'life' || type === 'load') {
      M.st = null; M.lastMin = -1; M.tk = 0;
      if (s.scr === 'city') { trackHome(s); syncFest(s); }
      return false;
    }
    if (s.scr !== 'city' || s.virt) return false;
    if (!D()) { load(); return false; }
    if (type === 'day') {
      trackHome(s); dayStart(s);
      setTimeout(function () { syncFest(snap()); }, 40);
      setTimeout(function () { tryFire('day', data); }, 700);
      return false;
    }
    if (type === 'tick' || type === 'arrive' || type === 'act') { trackHome(s); return !!tryFire(type, data, null, s); }
    return false;
  };
  M.acts = function (s) {
    if (s.scr !== 'city' || s.virt) return [];
    if (!D() && !FAILED) load();
    var fs = festIds(s.date).map(function (id) { return festOf(id).n; });
    var out = [{ k: 'book', n: '城市手帳', sub: fs.length ? fs[0] + '進行中' : '聲望・節慶・紀錄', run: function () { openBook(); } }];
    var st = S();
    var hp = HIDDEN.filter(function (p) { return !p.mist && p.dist === s.dist && p.open(s, st); })[0];
    if (hp) out.push({ k: 'hid:' + hp.id, n: '前往：' + hp.n, sub: '隱藏地點', run: function () { openHidden(hp.id); } });
    return out;
  };

  // ================= 城市手帳 =================
  function repTier(dk, v) {
    var T = REP[dk].t, i = 0; T.forEach(function (x, j) { if (v >= x[1]) i = j; });
    var nx = T[i + 1];
    return { i: i, n: T[i][0], next: nx ? { n: nx[0], need: nx[1] - v } : null };
  }
  function lucidNow(min) {
    var h = (min / 60) % 24;
    return LUCID.map(function (m) { var cur = m.sch[0]; m.sch.forEach(function (x) { if (h >= x[0]) cur = x; }); return { k: m.k, n: m.n, where: cur[1], doing: cur[2] }; });
  }
  function hiddenStatus(s, st) { return HIDDEN.map(function (p) { return { id: p.id, n: p.n, dist: p.dist, open: !!p.open(s, st), cond: p.cond, mist: !!p.mist }; }); }

  var BOOK = null;
  var TABS = [['rep', '聲望'], ['fest', '節慶'], ['hid', '隱藏地點'], ['log', '紀錄'], ['lucid', 'LUCID'], ['pet', '寵物'], ['set', '設定']];
  function openBook(tab) {
    var N = UI(); if (!N || !H()) return;
    css();
    var s = snap();
    if (BOOK && !BOOK.h.closed) BOOK.h.close('re');
    var h = N.open({ kick: 'NEON CITY · 城市手帳', title: '城市手帳', sub: s.date.m + ' 月 ' + s.date.d + ' 日 · 第 ' + s.day + ' 天 · ' + s.hhmm, onClose: function () { BOOK = null; } });
    h.el.setAttribute('data-story', 'book');
    var tabsBox = N.el('div', { class: 'nst-tabs' }), area = N.el('div', { class: 'nst-area' });
    h.body.appendChild(tabsBox); h.body.appendChild(area);
    BOOK = { h: h, tab: tab || 'rep', area: area };
    tabsBox.appendChild(N.chips(TABS, BOOK.tab, function (k) { BOOK.tab = k; renderBook(); }));
    if (!D()) {
      area.appendChild(N.p('正在載入劇情資料…'));
      load(function (ok) { if (BOOK && BOOK.h === h) { if (!ok) { area.innerHTML = ''; area.appendChild(N.p('劇情資料載入失敗。')); area.appendChild(N.btn('重新載入', function () { h.close(); openBook(tab); }, { primary: true })); } else renderBook(); } });
      return;
    }
    renderBook();
  }
  function refreshBook() { setTimeout(function () { if (BOOK && !BOOK.h.closed) renderBook(); }, 80); }
  function renderBook() {
    var N = UI(), B = BOOK; if (!B) return;
    var s = snap(), st = S(), a = B.area; a.innerHTML = '';
    var sec = function (t) { a.appendChild(N.el('div', { class: 'nst-sec', text: t })); };
    if (B.tab === 'rep') {
      a.appendChild(N.note('每一區有自己的地區聲望（0–100），跟全市知名度分開算。在該區參加活動、幫忙、完成委託都會增加。'));
      DORDER.forEach(function (dk) {
        var v = (s.rep || {})[dk] || 0, t = repTier(dk, v);
        var card = N.el('div', { class: 'nst-d' }, [N.el('div', { class: 'nst-dh' }, [N.el('b', { text: DN[dk] }), N.el('span', { text: t.n + ' ' + v + '/100' })]), N.bar(v)]);
        card.appendChild(N.el('div', { class: 'nui-note', text: t.next ? '再 +' + t.next.need + ' 成為「' + t.next.n + '」' : '已經是最高稱號' }));
        var ul = N.el('ul', { class: 'nst-ul' });
        REP[dk].un.forEach(function (u) { var on = v >= u.r; ul.appendChild(N.el('li', { class: on ? 'on' : '' }, [N.el('i', { text: on ? '✓' : '🔒', 'aria-hidden': 'true' }), N.el('span', { text: '【' + UNK[u.k] + '】' + u.n + (on ? '（已解鎖）' : '（聲望 ' + u.r + '）') })])); });
        card.appendChild(ul); a.appendChild(card);
      });
    } else if (B.tab === 'fest') {
      var ids = festIds(s.date);
      sec('今日節慶');
      if (!ids.length) a.appendChild(N.p('今天沒有節慶。下面是新霓市一整年的節慶表（依你裝置上的真實日期）。'));
      ids.forEach(function (id) { var F = festOf(id); a.appendChild(N.card({ code: 'FESTIVAL', title: F.n, state: '進行中 · ' + (F.dist ? DN[F.dist] : '全城'), tone: 'ok', art: { xmas: '🎄', nye: '🎆', newyear: '🏮', halloween: '🎃' }[id] || '🎉', desc: F.d })); });
      if (ids.indexOf('xmas') >= 0 || st.y['xmas.01'] === s.date.y) {
        sec('聖誕節事件鏈 · ' + s.date.y);
        var ul = N.el('ul', { class: 'nst-ul' }), nx = null;
        XMAS.forEach(function (x) { var done = st.y[x[0]] === s.date.y; if (!done && !nx) nx = x; ul.appendChild(N.el('li', { class: done ? 'on' : '' }, [N.el('i', { text: done ? '✓' : '·', 'aria-hidden': 'true' }), N.el('span', { text: x[1] })])); });
        a.appendChild(ul);
        var q = st.q.filter(function (x) { return /^xmas\./.test(x.id); })[0];
        a.appendChild(N.note(!nx ? '今年的聖誕節事件都完成了，相冊和紀念品會一直留在收藏裡。' : q ? '下一步：' + nx[1] + (q.home ? '（回家時）' : q.dist ? '（在' + DN[q.dist] + '）' : '') + (q.d > s.day ? '，明天開始' : '') : '下一步：' + nx[1] + '（城市公告會在這幾天出現）'));
      }
      sec('一年的節慶');
      var ul2 = N.el('ul', { class: 'nst-ul' });
      FEST.forEach(function (F) { var on = ids.indexOf(F.id) >= 0; ul2.appendChild(N.el('li', { class: on ? 'on' : '' }, [N.el('i', { text: on ? '★' : '·', 'aria-hidden': 'true' }), N.el('span', { text: F.from[0] + '/' + F.from[1] + (F.to[0] * 100 + F.to[1] !== F.from[0] * 100 + F.from[1] ? '–' + F.to[0] + '/' + F.to[1] : '') + '　' + F.n + '（' + (F.dist ? DS[F.dist] : '全城') + '）：' + F.d })])); });
      a.appendChild(ul2);
    } else if (B.tab === 'hid') {
      a.appendChild(N.note('隱藏地點不會一直出現在地圖上。條件達成後，走到那一區就會多一個「前往：○○」。'));
      HIDDEN.forEach(function (p) {
        var open = p.open(s, st), here = s.dist === p.dist;
        var acts = [];
        if (p.mist) acts.push({ n: open ? '在迷霧事件簿裡前往' : '尚未開放', sub: '這裡的場景由迷霧事件簿負責', dis: true, why: open ? '到地下灰線打開迷霧事件簿' : '完成 GL-001 後開放' });
        else if (open) acts.push({ n: '前往' + p.n, sub: here ? '走過去約 20 分鐘' : '', dis: !here, why: '要先到' + DN[p.dist], run: function () { openHidden(p.id); } });
        a.appendChild(N.card({ code: DS[p.dist], title: p.n, state: open ? '已開放' : '未解鎖', tone: open ? 'ok' : 'off', art: p.art, desc: '條件：' + p.cond, actions: acts }));
      });
    } else if (B.tab === 'log') {
      sec('最近的事件（最多 30 筆）');
      if (!st.log.length) a.appendChild(N.p('還沒有遇到事件。在城裡走走、回家待一下，事情自然會發生。'));
      st.log.slice().reverse().forEach(function (l) { a.appendChild(N.el('div', { class: 'nst-log' }, [N.el('span', { class: 'tm', text: '第 ' + l[0] + ' 天 ' + l[1] }), N.el('span', { class: 'tx' }, [l[2], N.el('small', { text: l[4] ? '跳過' : '→ ' + l[3] })])])); });
    } else if (B.tab === 'lucid') renderLucid(a, s, st);
    else if (B.tab === 'pet') renderPet(a, s, st);
    else if (B.tab === 'set') renderSet(a, s, st);
  }
  function renderSet(a) {
    var N = UI(), o = opt();
    a.appendChild(N.el('div', { class: 'nst-sec', text: '事件頻率' }));
    a.appendChild(N.note('一天最多出現幾則事件；兩則之間至少隔 1 個遊戲小時。'));
    var c1 = N.chips([['low', '少（2 則）'], ['mid', '一般（4 則）'], ['high', '多（6 則）']], o.freq, function (v) { H().setOpt('story.freq', v); });
    c1.classList.add('nst-ch'); a.appendChild(c1);
    a.appendChild(N.el('div', { class: 'nst-sec', text: '藝人安全事件' }));
    a.appendChild(N.note('加入 LUCID 或粉絲 5,000 以上才可能出現；只寫封鎖、通報、找物業或公司、隊友支援這些處理方式。關掉之後這類劇情（含住宅安全）都不會出現。'));
    var c2 = N.chips([['on', '開'], ['off', '關']], o.safety ? 'on' : 'off', function (v) { H().setOpt('story.safety', v === 'on'); });
    c2.classList.add('nst-ch'); c2.setAttribute('data-k', 'safety'); a.appendChild(c2);
    a.appendChild(N.el('div', { class: 'nst-sec', text: '輕鬆模式' }));
    a.appendChild(N.note('開啟後不出現停電、家電故障、淋雨這類負面生活事件。'));
    var c3 = N.chips([['off', '關'], ['on', '開']], o.easy ? 'on' : 'off', function (v) { H().setOpt('story.easy', v === 'on'); });
    c3.classList.add('nst-ch'); c3.setAttribute('data-k', 'easy'); a.appendChild(c3);
    a.appendChild(N.note('這些設定存在這台裝置上，開新人生也會保留。'));
  }

  // ---------- LUCID ----------
  function renderLucid(a, s, st) {
    var N = UI(), on = !!(s.flags || {})['story.lucid'], L = st.lucid;
    a.appendChild(N.el('div', { class: 'nst-sec', text: 'LUCID 團體宿舍 · 星港娛樂區 · 6 人 · 98㎡' }));
    if (!on) {
      a.appendChild(N.p('LUCID 是 STARLIGHT 經紀公司準備中的六人團體，還缺最後一位成員。加入後你會住進團體宿舍的生活節奏，和五位隊友一起練習、吃飯、聊天。'));
      a.appendChild(N.note('練習生行程可以請假休息；公司不會用體重、飲食當作任何條件。'));
      var at = s.dist === 'port' && s.loc === 5, again = L && L.left != null && s.day - L.left < 3;
      a.appendChild(N.btn(again ? '退出後 3 天才能再申請' : at ? '申請成為練習生' : '到星港「STARLIGHT 經紀公司」才能申請', function () { openLucidApply(); }, { primary: true, dis: !at || again, why: !at ? '要在 STARLIGHT 經紀公司' : '再等幾天' }));
      a.appendChild(N.el('div', { class: 'nst-sec', text: '未來的隊友' }));
      LUCID.forEach(function (m) { a.appendChild(memberRow(m, null, null)); });
      return;
    }
    var now = lucidNow(s.min);
    a.appendChild(N.note('現在 ' + s.hhmm + '，隊友們在做什麼：'));
    LUCID.forEach(function (m, i) { a.appendChild(memberRow(m, now[i], (L && L.f && L.f[m.k] != null) ? L.f[m.k] : 20)); });
    var today = (L && L.td) || {}, tr = today.d === s.day;
    a.appendChild(N.el('div', { class: 'nst-sec', text: '今天的練習生行程' }));
    var tired = (s.en || 0) < 25;
    var box = N.el('div', { class: 'nst-col' });
    box.appendChild(N.btn(tr ? (today.k === 'rest' ? '今天已經請假休息了' : '今天已經練習過了') : '參加今天的團體練習', function () { lucidDay('train'); }, { primary: true, dis: tr || tired, why: tr ? '明天再來' : '太累了，先休息' }));
    box.appendChild(N.btn(tr ? '明天再安排' : '今天請假休息', function () { lucidDay('rest'); }, { dis: tr, why: '今天已經安排過了' }));
    a.appendChild(box);
    a.appendChild(N.note('練習一天最多一次；累的時候請假不會有任何懲罰，隊友也會幫你補進度。'));
    a.appendChild(N.el('div', { class: 'nst-sec', text: '離開 LUCID' }));
    a.appendChild(N.btn('退出 LUCID', function (b) {
      var h = N.open({ kick: 'LUCID', title: '確定要退出嗎？', sub: '隊友會尊重你的決定' });
      h.body.appendChild(N.p('退出後就不會再出現宿舍事件與練習行程；隊友的友誼紀錄會保留。之後想回來，3 天後可以再到經紀公司申請。'));
      h.body.appendChild(N.el('div', { class: 'nst-col' }, [N.btn('確定退出', function () {
        var r = H().apply({ flags: { 'story.lucid': null } }, 'story');
        if (!r.ok) { h.body.appendChild(errBox(r.err)); return; }
        var st2 = S(); st2.lucid = Object.assign({}, st2.lucid || {}, { on: 0, left: snap().day }); save();
        H().log('你把退出申請交給經紀人。季晴說：「不管在哪裡，我們都還是朋友。」', 'act');
        h.close('pick'); refreshBook();
      }, { primary: true }), N.btn('再想想', function () { h.close(); }, { once: false })]));
      b.disabled = false;
    }, { once: false }));
  }
  function memberRow(m, now, f) {
    var N = UI();
    var t = N.el('div', { class: 't' }, [N.el('b', { text: m.n + '　' }), N.el('small', { text: m.role + '｜' + m.tag + '｜專長：' + m.skill })]);
    if (now) t.appendChild(N.el('span', { class: 'nst-now', text: '● ' + now.where + '：' + now.doing }));
    var card = N.el('div', { class: 'nst-d' }, [N.el('div', { class: 'nst-m' }, [N.el('span', { class: 'nst-mk', style: { background: m.c }, text: m.n.slice(-1), 'aria-hidden': 'true' }), t])]);
    if (f != null) { card.appendChild(N.el('div', { class: 'nui-note', text: '友誼 ' + f + '/100' })); card.appendChild(N.bar(f)); }
    return card;
  }
  function lucidDay(k) {
    var s = snap(), st = S(), L = st.lucid; if (!L || !L.on) return;
    var fx = k === 'train' ? { min: 120, en: -12, attr: { phy: 1, cha: 1 }, rep: { port: 1 } } : { min: 60, en: 10, mood: 6 };
    var r = H().apply(fx, 'story');
    if (!r.ok) { if (BOOK) BOOK.area.insertBefore(errBox(r.err), BOOK.area.firstChild); return; }
    L.td = { d: s.day, k: k };
    lucidAdd(st, { all: k === 'train' ? 2 : 1 });
    save();
    H().log(k === 'train' ? '你跟著季晴的口令練完兩小時，程予安遞給你一瓶水。' : '你跟經紀人請了假。溫小滿傳訊息：「好好休息，晚餐幫你留一份。」', 'act');
    refreshBook();
  }
  function openLucidApply() {
    var N = UI(); if (!N || !H()) return;
    css();
    var s = snap(), st = S();
    if ((s.flags || {})['story.lucid']) { openBook('lucid'); return; }
    var h = N.open({ kick: 'STARLIGHT 經紀公司', title: '申請加入 LUCID', sub: '星港娛樂區 · 練習生招募' });
    h.el.setAttribute('data-story', 'lucid-apply');
    h.body.appendChild(N.p('經紀人把一份簡章推到你面前：LUCID 是公司準備中的六人團體，現在有五位成員，正在找最後一位。'));
    h.body.appendChild(N.kv([['宿舍', 'LUCID 團體宿舍（星港娛樂區・6 人・98㎡）'], ['行程', '09:30 聲樂、14:00 舞蹈、17:00 團體練習；可以請假'], ['條件', '願意和隊友一起生活與練習（不看體重、不限制飲食）']]));
    if (s.dist !== 'port' || s.loc !== 5) { h.body.appendChild(errBox('要在星港的「STARLIGHT 經紀公司」才能申請')); return; }
    if (st.lucid && st.lucid.left != null && s.day - st.lucid.left < 3) { h.body.appendChild(errBox('退出後 3 天才能再申請')); return; }
    h.foot([N.btn('送出申請（約 1 小時）', function (b) {
      var r = H().apply({ flags: { 'story.lucid': true }, min: 60, en: -6, rep: { port: 3 } }, 'story');
      if (!r.ok) { h.body.appendChild(errBox(r.err)); b.disabled = false; return; }
      var st2 = S(), f = (st2.lucid && st2.lucid.f) || {};
      LUCID.forEach(function (m) { if (f[m.k] == null) f[m.k] = 20; });
      st2.lucid = { on: 1, d: snap().day, f: f };
      save();
      H().log('面談結束，經紀人笑著說：「歡迎加入 LUCID。」宿舍的門禁卡交到你手上。', 'act');
      H().feed('娛樂', 'STARLIGHT 經紀公司的 LUCID 補齊了第六位成員。', 'port');
      h.close('pick');
      setTimeout(function () { openBook('lucid'); }, 300);
    }, { primary: true }), N.btn('再想想', function () { h.close(); }, { once: false })]);
  }

  // ---------- 寵物 ----------
  function renderPet(a, s, st) {
    var N = UI(), has = !!(s.flags || {})['pet.has'], p = petOf(st);
    a.appendChild(N.el('div', { class: 'nst-sec', text: '寵物' }));
    if (!has) {
      a.appendChild(N.p('舊巷的「毛茸茸寵物屋」有貓、狗、兔子、倉鼠在等新家。認養前店員會先說明照顧責任。'));
      var at = s.dist === 'alley' && s.loc === 4;
      a.appendChild(N.btn(at ? '了解認養流程' : '到舊巷「毛茸茸寵物屋」才能認養', function () { openPet(); }, { primary: true, dis: !at, why: '要在毛茸茸寵物屋' }));
      return;
    }
    var pd = st.pet || {}, td = pd.td || {};
    a.appendChild(N.card({ code: 'MY PET', title: p.n, state: p.kn + (pd.d ? ' · 第 ' + pd.d + ' 天來到家裡' : ''), tone: 'ok', art: p.art,
      desc: '寵物日常事件會在你在家時出現。每天可以餵一次飯、陪玩一次。', actions: [
        { n: '餵' + p.n + '吃飯', sub: td.feed === s.day ? '今天餵過了' : '用掉 寵物飼料 ×1 · 心情 +3', dis: td.feed === s.day || !s.atHome, why: td.feed === s.day ? '今天餵過了' : '要在家', once: true, run: function () { petDo('feed'); } },
        { n: '陪' + p.n + '玩', sub: td.play === s.day ? '今天玩過了' : '精力 −2 · 心情 +5 · 20 分', dis: td.play === s.day || !s.atHome, why: td.play === s.day ? '今天玩過了' : '要在家', once: true, run: function () { petDo('play'); } },
        { n: '買寵物飼料 ×5', sub: petFoodPrice(s) + ' 霓幣 · 10 分' + (petFoodPrice(s) < PETFOOD_NC ? '（舊巷熟客九五折）' : ''), dis: !atPetShop(s) || petBusy(), why: petBusy() ? '處理中…' : '要在舊巷「毛茸茸寵物屋」', once: true, run: function () { petBuy(); } }] }));
    if (petBusy()) setTimeout(refreshBook, 1500 - (Date.now() - petBuyAt) + 30);
    a.appendChild(N.note('寵物飼料只在舊巷的「毛茸茸寵物屋」買得到（另外偶爾會有鄰居送）。背包裡有 ' + petFoodHave(s) + ' 份；不夠的時候「餵飯」會顯示「缺少材料」。'));
  }
  // 寵物飼料：只在毛茸茸寵物屋（舊巷 4）買；舊巷聲望 ≥ 60 九五折
  var PETFOOD_NC = 150;
  function atPetShop(s) { return s.dist === 'alley' && s.loc === 4 && !s.atHome; }
  function petFoodPrice(s) { return ((s.rep || {}).alley || 0) >= 60 ? Math.round(PETFOOD_NC * 0.95) : PETFOOD_NC; }
  function petFoodHave(s) { var v = (s.inv || {})['story.petfood']; return typeof v === 'number' ? v : ((v && v.n) || 0); }
  var petBuyAt = 0;
  function petBusy() { return Date.now() - petBuyAt < 1500; }
  function petBuy() {
    var s = snap(); if (!atPetShop(s)) return;
    var now = Date.now();
    if (now - petBuyAt < 1500) {                                          // 防連點：手帳重畫後新按鈕在 1.5 秒內不再算
      setTimeout(refreshBook, 1500 - (now - petBuyAt) + 30);              // 時間到就重畫，按鈕不會一直卡在灰色
      return;
    }
    petBuyAt = now;
    var r = H().apply({ coin: -petFoodPrice(s), inv: { 'story.petfood': 5 }, min: 10 }, 'story');
    if (!r.ok) { if (BOOK) BOOK.area.insertBefore(errBox(r.err), BOOK.area.firstChild); return; }
    H().log('你在毛茸茸寵物屋買了 5 份寵物飼料，店員多送了一根磨牙棒。', 'act');
    refreshBook();
  }
  function petDo(k) {
    var s = snap(), st = S(), p = petOf(st);
    if (st.pet && st.pet.td && st.pet.td[k] === s.day) return;          // 防連點：今天做過就不再算
    var fx = k === 'feed' ? { inv: { 'story.petfood': -1 }, mood: 3, min: 5 } : { en: -2, mood: 5, min: 20 };
    var r = H().apply(fx, 'story');
    if (!r.ok) { if (BOOK) BOOK.area.insertBefore(errBox(r.err), BOOK.area.firstChild); return; }
    st.pet = st.pet || {}; st.pet.td = st.pet.td || {}; st.pet.td[k] = s.day; save();
    H().log(k === 'feed' ? p.n + '吃得很香，吃完還把碗推到你腳邊。' : '你拿出玩具，' + p.n + '追著它跑了好幾圈。', 'act');
    refreshBook();
  }
  function openPet() {
    var N = UI(); if (!N || !H()) return;
    css();
    var s = snap(), st = S();
    var h = N.open({ kick: '舊巷 · 毛茸茸寵物屋', title: '認養新家人', sub: '先了解，再決定' });
    h.el.setAttribute('data-story', 'pet');
    if ((s.flags || {})['pet.has']) { h.body.appendChild(N.p('你已經有' + petOf(st).n + '了。好好照顧牠吧！')); return; }
    if (s.dist !== 'alley' || s.loc !== 4) { h.body.appendChild(errBox('要在舊巷的「毛茸茸寵物屋」才能認養')); return; }
    var pickK = null, step = 1;
    function render() {
      h.clear();
      if (step === 1) {
        h.setTitle('認養前，先說好', '店員：「牠們會陪你很多年。」');
        h.body.appendChild(N.p('認養不是買東西。帶牠回家之前，請先確認你做得到：'));
        var ul = N.el('ul', { class: 'nst-ul' });
        ['每天餵食、換水，生病要帶去看醫生', '每天花時間陪伴，不能長時間把牠關著', '出遠門要先安排照顧的人', '不管搬家或變忙，都不能棄養', '認養手續與基本疫苗 200 霓幣，會附一包飼料和玩具'].forEach(function (t) { ul.appendChild(N.el('li', { class: 'on' }, [N.el('i', { text: '✓', 'aria-hidden': 'true' }), N.el('span', { text: t })])); });
        h.body.appendChild(ul);
        h.foot([N.btn('我了解，繼續', function () { step = 2; render(); }, { primary: true }), N.btn('再想想', function () { h.close(); }, { once: false })]);
      } else if (step === 2) {
        h.setTitle('想認養哪一種？', '每一種的照顧方式都不一樣');
        var box = N.el('div', { class: 'nui-acts' });
        PETS.forEach(function (P) { box.appendChild(N.row({ icon: P.art, title: P.n, sub: P.d + '。' + P.care + '。', run: function () { pickK = P.k; step = 3; render(); } })); });
        h.body.appendChild(box);
        h.foot([N.btn('上一步', function () { step = 1; render(); }, { once: false })]);
      } else {
        var P = PETS.filter(function (x) { return x.k === pickK; })[0];
        h.setTitle('幫牠取個名字', P.n + ' · ' + P.d);
        var inp = N.el('input', { class: 'nst-in', type: 'text', maxlength: '8', placeholder: '最多 8 個字', 'aria-label': '寵物的名字', value: P.names[0] });
        h.body.appendChild(inp);
        var nch = N.chips(P.names.map(function (n) { return [n, n]; }), P.names[0], function (v) { inp.value = v; });
        nch.classList.add('nst-ch'); h.body.appendChild(nch);
        var errHolder = N.el('div'); h.body.appendChild(errHolder);
        h.foot([N.btn('完成認養', function (b) {
          var nm = String(inp.value || '').replace(/[<>{}\\\s]/g, '').slice(0, 8);
          errHolder.innerHTML = '';
          if (!nm) { errHolder.appendChild(errBox('名字不能空白')); b.disabled = false; return; }
          var r = H().apply({ flags: { 'pet.has': true }, coin: -200, min: 40, mood: 8, inv: { 'story.petfood': 5, 'story.pettoy': 1 },
            items: [{ id: 'story.pet.cert', n: P.n + '「' + nm + '」認養證書', cat: '紀念', from: '舊巷市集', note: '毛茸茸寵物屋的認養證書，第 ' + snap().day + ' 天' }] }, 'story');
          if (!r.ok) { errHolder.appendChild(errBox(r.err)); b.disabled = false; return; }
          var st2 = S(); st2.pet = { k: P.k, n: nm, d: snap().day }; save();
          H().log('你在認養同意書上簽了名。' + nm + '被裝進外出籠，小小聲地叫了一下。從今天起，牠是你的家人了。', 'act');
          H().feed('生活', '舊巷毛茸茸寵物屋今天又有一隻' + P.n + '找到新家。', 'alley');
          h.close('pick');
        }, { primary: true }), N.btn('上一步', function () { step = 2; render(); }, { once: false })]);
      }
    }
    render();
  }

  // ---------- 隱藏地點的小場景 ----------
  function openHidden(id) {
    var N = UI(), P = HID[id]; if (!N || !H() || !P || P.mist) return;
    css();
    var s = snap(), st = S();
    var h = N.open({ kick: 'HIDDEN · ' + DN[P.dist], title: P.n, sub: '隱藏地點' });
    h.el.setAttribute('data-story', 'hid-' + id);
    if (!P.open(s, st)) { h.body.appendChild(errBox('現在還不能去。條件：' + P.cond)); return; }
    if (s.dist !== P.dist) { h.body.appendChild(errBox('要先到' + DN[P.dist])); return; }
    var r = H().apply({ min: 20 }, 'story');
    if (!r.ok) { h.body.appendChild(errBox(r.err)); return; }
    H().log('你沿著只有熟人知道的路，走進了' + P.n + '。', 'act');
    function render(err) {
      h.clear();
      var s2 = snap(), st2 = S();
      if (err) h.body.appendChild(errBox(err));
      var acts = P.acts.map(function (A) {
        var key = P.id + ':' + A.k, doneOnce = A.once && st2.got[key], doneDay = A.daily && st2.hp[key] === s2.day;
        var fx = buildFx({ fx: A.fx }, s2, st2), chk = H().check(fx);
        return { n: A.n, sub: doneOnce ? '已經收藏了' : doneDay ? '今天做過了' : fxSummary(fx), dis: !!(doneOnce || doneDay || !chk.ok), why: doneOnce ? '已經收藏了' : doneDay ? '今天做過了，明天再來' : chk.err, once: true,
          run: function () {
            var st4 = S(); if ((A.once && st4.got[key]) || (A.daily && st4.hp[key] === snap().day)) return;   // 防連點
            var r2 = H().apply(fx, 'story');
            if (!r2.ok) { setTimeout(function () { render(r2.err); }, 60); return; }
            var st3 = S(); if (A.once) st3.got[key] = 1; if (A.daily) st3.hp[key] = snap().day; save();
            H().log(A.log, 'act');
            setTimeout(function () { render(); }, 80);
          } };
      });
      h.body.appendChild(N.card({ code: 'HIDDEN PLACE', title: P.n, state: '已開放', tone: 'ok', art: P.art, desc: P.desc, actions: acts }));
      h.body.appendChild(N.note('每天每件事可以做一次；紀念收藏只會拿到一次。'));
    }
    setTimeout(function () { render(); }, 60);
  }

  // ================= 對外（城市手帳、測試） =================
  W.NeonStory = {
    v: 1, M: M,
    REP: REP, FEST: FEST, XMAS: XMAS, LUCID: LUCID, PETS: PETS, INV: INV, HIDDEN: HIDDEN, CAT: CAT, APT: APT, SHARED_FLAGS: SHARED_FLAGS, BROKEN: BROKEN, LIM: LIM, GAP: GAP,
    hash: hash, rng: rng, fill: fill, norm: norm, match: match, gate: gate, mkctx: mkctx, eligible: eligible, decide: decide, festIds: festIds, dateIn: dateIn, hourIn: hourIn,
    buildFx: buildFx, retryable: retryable, givesArch: givesArch, fxSummary: fxSummary, repTier: repTier, lucidNow: lucidNow, hiddenStatus: hiddenStatus, archCount: archCount, adult: adult, evById: evById, lim: lim,
    ready: function () { return !!D(); },
    load: load,
    state: function () { return clone(S()); },
    // 測試與城市手帳用：直接跳出某一則（不看出現條件，選項的需求與規則檢查照常）
    fire: function (id) { if (!H() || !D()) return false; var ev = evById(id); if (!ev) return false; var q = S().q.filter(function (x) { return x.id === id; })[0] || null; return present(ev, { q: q, src: 'fire' }); },
    // 測試用：照正常規則找一則（跳過機率、每日上限與間隔；分類、地點、設定、冷卻照常）
    check: function (type, o) { return tryFire(type || 'tick', (o && o.data) || {}, { force: true, cat: o && o.cat }); },
    openBook: openBook, openHidden: openHidden, openPet: openPet, openLucidApply: openLucidApply
  };
  (W.NeonMods = W.NeonMods || []).push(M);
  if (W.NeonHost) W.NeonHost.register(M);
})();
