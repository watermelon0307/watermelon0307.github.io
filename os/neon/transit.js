// 新霓市・地鐵＋城市導航中心（模組 id：transit）
// 規格與資料格式：docs/neon-city/transit.md；模組接口：docs/neon-city/modules.md。
//   地鐵：六區各一站、三條路線、照時刻表算下一班與轉乘；車資照站數，一日票／30 日月票存在 H.ext('transit')。
//   導航：行政區切換、地點搜尋、營業時間（只是資訊，以現場為準）、收藏、最近去過、走路與地鐵的路線比較、今日提示。
//   移動一律走 H.travel()（花 1 點行動力）；H.travel 回傳 true 才用 H.apply({ coin }) 收車資，出發失敗不扣錢。
//   純規則（R）和資料（D）不碰畫面，Node 測試直接呼叫：tools/device-test/neon-transit.test.js。
(function () {
  'use strict';
  var W = typeof window !== 'undefined' ? window : globalThis;
  if (W.NeonTransit && W.NeonTransit.M) return;
  function UI() { return W.NeonUI; }

  // ================= 小工具 =================
  function cp(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fmt(m) { m = Math.round(m); if (m === 1440) return '24:00'; m = ((m % 1440) + 1440) % 1440; return pad(Math.floor(m / 60)) + ':' + pad(m % 60); }
  function hash(str) { var h = 2166136261 >>> 0; str = String(str); for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; }
  function rng(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function isInt(v) { return typeof v === 'number' && isFinite(v) && Math.round(v) === v; }

  // ================= 1. 資料 =================
  var DISTS = ['core', 'alley', 'port', 'academy', 'green', 'sea'];
  // 六大行政區（企劃書 PART 05 的表）
  var DINFO = {
    core: { n: '霓虹中心區', s: '霓虹中心', rank: 'S', mult: 1.8, rent: '8,000–60,000', play: '金融、企業、商業' },
    alley: { n: '舊巷市集區', s: '舊巷', rank: 'B', mult: 0.85, rent: '800–4,500', play: '生活、打工、校園' },
    port: { n: '星港娛樂區', s: '星港', rank: 'S', mult: 1.5, rent: '4,500–35,000', play: '偶像、時尚、演藝' },
    academy: { n: '瀾核科技區', s: '瀾核', rank: 'A', mult: 1.35, rent: '5,000–25,000', play: '科技、研究、開發' },
    green: { n: '地下灰線區', s: '灰線', rank: 'C', mult: 0.65, rent: '500–2,000', play: '解謎、藝術、探索' },
    sea: { n: '海堤濱海區', s: '海堤', rank: 'A', mult: 1.25, rent: '3,500–30,000', play: '旅行、休閒、度假' }
  };
  // 各區在地圖上的位置：跟本體的地圖一樣（本體沒有公開這份資料，這裡抄一份；測試會比對兩邊有沒有一致）
  var POS = { core: [320, 312], alley: [186, 352], academy: [262, 190], port: [446, 236], green: [288, 452], sea: [474, 398] };
  // 車站：每區一站，掛在一個白天也到得了的地點上（灰線不掛在「灰線舊車站」，站名也不跟它、零號記憶車站相撞）
  var ST = {
    core: { n: '虹光廣場站', at: '霓虹國際百貨', d: '百貨地下一樓的連通道直接進站。' },
    alley: { n: '夜市口站', at: '舊巷夜市', d: '出口一上來就是夜市的牌樓。' },
    port: { n: '劇院前站', at: '星港劇院', d: '月台的牆上貼滿這一季的劇目海報。' },
    academy: { n: '大學城站', at: '新霓科技大學', d: '出站就是大學的正門，早上都是趕課的學生。' },
    green: { n: '電台街站', at: '灰線電台', d: '站裡的廣播接的是樓上電台的節目。' },
    sea: { n: '浪花市集站', at: '浪花文創市集', d: '出口吹得到海風，假日有市集的攤位。' }
  };
  // 三條路線；seg 是相鄰兩站的行車分鐘；off 是這條線比整點時刻表晚幾分發車（三條線錯開，才不會同時進站）
  var LINES = [
    { id: 'L1', no: '1', n: '虹光線', c: '#FF8AD0', st: ['alley', 'core', 'port'], seg: [5, 5], off: 0 },
    { id: 'L2', no: '2', n: '瀾脈線', c: '#5BD3EA', st: ['academy', 'core', 'green'], seg: [5, 5], off: 2 },
    { id: 'L3', no: '3', n: '潮聲線', c: '#C3A6FF', st: ['alley', 'green', 'sea', 'port'], seg: [5, 7, 6], off: 4 }
  ];
  var CFG = {
    first: 360, last: 1410,                 // 起站的首班 06:00、末班 23:30（各線再加自己的 off；營運 06:00–24:00）
    peak: [[420, 540], [1020, 1170]],       // 尖峰 07:00–09:00、17:00–19:30：6 分一班
    lateFrom: 1320,                         // 22:00 以後：15 分一班；其他時間 10 分一班
    hw: { peak: 6, off: 10, late: 15 },
    xfer: 3,                                // 轉乘：站內走 3 分，再等下一班
    access: 20,                             // 走到車站／出站走到目的地：跟本體「同一區走路 20 分」一樣
    fare: { base: 10, step: 6, cap: 30 },   // 第 1 站 10 NC，每多一站 +6，最多 30 NC（企劃書：地鐵 10–30 NC）
    dayPass: 50, monthPass: 600, monthDays: 30, renewWithin: 5,
    newDays: 7, newRate: 0.8,               // 新市民首週（第 1–7 天）：單程票八折，一日票、月票不打折
    favMax: 20, rideMax: 30, recentMax: 10,
    evChance: 0.4
  };
  // 地點與營業時間（小時；c 大於 24 表示開到隔天）。這只是導航上的「資訊」，本體目前不會因為休息中就擋住進入。
  var TYPE_HOURS = { '生活': [10, 22], '工作': [9, 18], '學習': [8, 21], '約會': [11, 23], '娛樂': [12, 24], '隱藏': [19, 29] };
  var LOCS = {
    core: [['霓虹企業集團', '工作', 9, 19], ['霓虹國際百貨', '生活', 10, 22], ['雲端餐廳', '約會', 11, 23.5], ['Sky Garden', '娛樂', 10, 24], ['霓光設計館', '工作', 10, 19], ['空橋咖啡', '生活', 7.5, 21], ['頂樓天台', '隱藏', 19, 29]],
    alley: [['舊巷夜市', '生活', 17, 24, '夜市的攤位傍晚才出來；旁邊的便利商店 24 小時都開'], ['二手服裝店', '生活', 11, 21], ['薄荷咖啡館', '工作', 7, 22], ['轉角冰室', '約會', 11, 22], ['毛茸茸寵物屋', '生活', 10, 20], ['外送站', '工作', 0, 24], ['生活診所', '生活', 9, 21]],
    academy: [['新霓科技大學', '學習', 8, 21], ['記憶檔案館', '學習', 9, 20], ['瀾核科技總部', '工作', 8, 20], ['ZERO 仿生實驗室', '工作', 9, 19], ['全息設計中心', '娛樂', 10, 21], ['虛擬現實體驗館', '娛樂', 12, 24], ['天穹觀測站', '隱藏', 19, 29]],
    port: [['星港劇院', '娛樂', 13, 23], ['霓虹之星選秀館', '娛樂', 10, 21], ['星港演唱會場', '娛樂', 15, 24], ['Aurora 錄音室', '工作', 10, 22], ['時尚秀場', '娛樂', 12, 22], ['STARLIGHT 經紀公司', '工作', 9, 21], ['藝人休息室', '隱藏', 19, 29]],
    green: [['灰線舊車站', '隱藏', 19, 29], ['午夜古董店', '生活', 14, 26], ['無名書庫', '學習', 10, 22], ['舊時光遊戲廳', '娛樂', 12, 24], ['灰線電台', '娛樂', 10, 24], ['謎語咖啡館', '約會', 12, 24], ['鏡像迷宮', '隱藏', 19, 29]],
    sea: [['海月沙灘', '約會', 0, 24], ['新霓水族館', '約會', 9, 19], ['星海天文台', '約會', 16, 24], ['浪花文創市集', '生活', 10, 20], ['海堤度假酒店', '工作', 0, 24], ['月光摩天輪', '約會', 11, 23], ['海堤植物園', '生活', 8, 18]]
  };
  // 畫面上的類型名稱：本體把適合散步看風景的地方歸在「約會」，導航一律寫成「休閒景點」（這個模組不碰戀愛內容）；兩種說法都搜得到
  var TYPE_LABEL = { '約會': '休閒景點' };
  var TYPE_ICON = { '生活': '🛍', '工作': '💼', '學習': '📚', '約會': '🎡', '娛樂': '🎭', '隱藏': '❔' };
  // 車廂小事件：抵達後偶爾一則，可跳過，效果很小，每天最多一則。rep: '@' 表示「抵達的那一區」聲望。
  var EVENTS = [
    { id: 'seat', art: '🪑', t: '博愛座旁邊', text: '車廂有點擠。一位提著兩袋菜的阿姨上車，四處張望找位子，你剛好坐著。',
      c: [{ n: '起身讓座', hint: '心情 +2', fx: { mood: 2 }, log: '你把位子讓給提著菜的阿姨，她笑著塞給你一句「謝謝」。' }, { n: '幫她把袋子放上行李架', hint: '精力 −1、心情 +2', fx: { en: -1, mood: 2 }, log: '你幫阿姨把兩袋菜放上行李架，她一路跟你聊今天的菜價。' }] },
    { id: 'wallet', art: '👛', t: '座位上的零錢包', text: '下車前，你發現隔壁空位上有一個小零錢包，裡面有一張學生證。',
      c: [{ n: '交給站務員', hint: '這一區聲望 +1', fx: { rep: '@' }, log: '你把撿到的零錢包交給站務員，對方登記之後向你道謝。' }, { n: '放回原位，讓失主自己回來找', hint: '什麼都不會改變', fx: {}, log: '你把零錢包放回座位上，希望失主會回來找。' }] },
    { id: 'window', art: '🌆', t: '窗外的城市', text: '列車從地下鑽出來，有一小段高架。整座新霓市的招牌在窗外慢慢滑過去。',
      c: [{ n: '靠著窗戶看一會兒', hint: '心情 +2', fx: { mood: 2 }, log: '你靠著車窗看了一會兒城市，心情鬆了一點。' }] },
    { id: 'busker', art: '🎸', t: '出口的街頭藝人', text: '出站的通道裡，有人抱著吉他在唱一首你沒聽過的歌，琴盒裡躺著幾枚硬幣。',
      c: [{ n: '停下來聽完，放 5 NC', hint: '霓幣 −5、心情 +3', fx: { coin: -5, mood: 3 }, log: '你聽完一整首歌，在琴盒裡放了 5 NC。' }, { n: '邊走邊聽', hint: '心情 +1', fx: { mood: 1 }, log: '你放慢腳步，把那首歌聽到通道的盡頭。' }] },
    { id: 'kid', art: '🎒', t: '找不到出口的小學生', text: '一個背著大書包的小學生站在站內地圖前面，一臉快哭出來的樣子。',
      c: [{ n: '陪他找到正確的出口', hint: '心情 +2、這一區聲望 +1', fx: { mood: 2, rep: '@' }, log: '你陪迷路的小學生找到出口，他的家人已經在那裡等了。' }, { n: '帶他去找站務員', hint: '心情 +1', fx: { mood: 1 }, log: '你把迷路的小學生帶到服務台，站務員接手幫忙。' }] },
    { id: 'stroller', art: '👶', t: '樓梯口的嬰兒車', text: '電梯在維修，一位爸爸推著嬰兒車站在樓梯口，正在想辦法。',
      c: [{ n: '幫忙一起抬上去', hint: '精力 −2、心情 +3', fx: { en: -2, mood: 3 }, log: '你幫忙把嬰兒車抬上樓梯，車裡的小孩全程都在睡。' }, { n: '幫他去叫站務員', hint: '心情 +1', fx: { mood: 1 }, log: '你去服務台請站務員過來幫忙抬嬰兒車。' }] },
    { id: 'radio', art: '📻', t: '車廂廣播', text: '廣播放完站名之後，沒有馬上關掉——司機小聲地說了一句：「今天辛苦了，下車請慢慢走。」',
      c: [{ n: '在心裡回一句「你也是」', hint: '心情 +2', fx: { mood: 2 }, log: '司機在廣播裡說了一句「今天辛苦了」，你覺得有被照顧到。' }] },
    { id: 'umbrella', art: '☂️', t: '忘在車上的傘', text: '前面的乘客下車時，把一把摺疊傘留在座位上。車門還沒關。',
      c: [{ n: '拿起傘追上去還給他', hint: '精力 −1、心情 +2', fx: { en: -1, mood: 2 }, log: '你追上那位乘客把傘還給他，他愣了一下才連聲道謝。' }, { n: '交給站務員', hint: '這一區聲望 +1', fx: { rep: '@' }, log: '你把忘在車上的傘交給站務員。' }] }
  ];

  // ================= 2. 純規則（不碰畫面） =================
  var R = {};
  R.fmt = fmt; R.hash = hash; R.rng = rng;
  // 走路的分鐘：跟本體一樣（同區 20 分；跨區 30 分＋照距離每 12 格 5 分）
  R.walkMin = function (a, b) { if (a === b) return 20; var A = POS[a], B = POS[b]; if (!A || !B) return 0; return 30 + Math.round(Math.hypot(A[0] - B[0], A[1] - B[1]) / 12) * 5; };
  // 班距
  R.headway = function (t) { if (t >= CFG.lateFrom) return CFG.hw.late; for (var i = 0; i < CFG.peak.length; i++) if (t >= CFG.peak[i][0] && t < CFG.peak[i][1]) return CFG.hw.peak; return CFG.hw.off; };
  R.band = function (t) { var h = R.headway(t); return h === CFG.hw.peak ? '尖峰' : h === CFG.hw.late ? '深夜' : '離峰'; };
  // 起站一整天的發車時刻（兩個方向一樣）
  var TT = null;
  R.termTimes = function () { if (!TT) { TT = []; for (var t = CFG.first; t <= CFG.last; t += R.headway(t)) TT.push(t); } return TT; };
  R.line = function (id) { for (var i = 0; i < LINES.length; i++) if (LINES[i].id === id) return LINES[i]; return null; };
  function segSum(L, lo, hi) { var s = 0; for (var k = lo; k < hi; k++) s += L.seg[k]; return s; }
  // 從 from 站往 to 站方向，t 之後（含）最早的一班幾點開；沒有車了回傳 null
  R.nextDep = function (lineId, from, to, t) {
    var L = R.line(lineId); if (!L) return null;
    var i = L.st.indexOf(from), j = L.st.indexOf(to); if (i < 0 || j < 0 || i === j) return null;
    var off = (L.off || 0) + (j > i ? segSum(L, 0, i) : segSum(L, i, L.st.length - 1)), T = R.termTimes();
    for (var k = 0; k < T.length; k++) if (T[k] + off >= t) return T[k] + off;
    return null;
  };
  // 這一站今天最後一班（往 to 方向）幾點
  R.lastDep = function (lineId, from, to) { var L = R.line(lineId), i = L.st.indexOf(from), j = L.st.indexOf(to); return CFG.last + (L.off || 0) + (j > i ? segSum(L, 0, i) : segSum(L, i, L.st.length - 1)); };
  // a 站到 b 站所有合理的搭法（最多轉乘 2 次、不繞回走過的站）
  var RC = {};
  R.routes = function (a, b) {
    var key = a + '>' + b; if (RC[key]) return RC[key];
    var out = [];
    if (ST[a] && ST[b] && a !== b) (function go(cur, legs, seen) {
      if (legs.length >= 3) return;
      LINES.forEach(function (L) {
        if (legs.length && legs[legs.length - 1].line === L.id) return;
        var i = L.st.indexOf(cur); if (i < 0) return;
        L.st.forEach(function (t, j) {
          if (j === i || seen.indexOf(t) >= 0) return;
          var lo = Math.min(i, j), hi = Math.max(i, j), mid = L.st.slice(lo + 1, hi);
          if (mid.indexOf(b) >= 0 || mid.some(function (m) { return seen.indexOf(m) >= 0; })) return;
          var nl = legs.concat([{ line: L.id, from: cur, to: t, stops: hi - lo, ride: segSum(L, lo, hi), toward: L.st[j > i ? L.st.length - 1 : 0] }]);
          if (t === b) out.push(nl); else go(t, nl, seen.concat(mid, [t]));
        });
      });
    })(a, [], [a]);
    RC[key] = out; return out;
  };
  // 最少要坐幾站（車資照這個算，跟實際挑哪一條路無關）
  R.hops = function (a, b) { if (a === b) return 0; var m = 0; R.routes(a, b).forEach(function (r) { var n = r.reduce(function (s, l) { return s + l.stops; }, 0); if (!m || n < m) m = n; }); return m; };
  // t 分走到月台，最早幾點到 b 站。回傳 { ok, legs:[{line,from,to,stops,ride,toward,dep,arr,wait}], dep, arr, wait, rideMin, xferMin, stops, xfers } 或 { ok:false, why:'same'|'last'|'none' }
  R.ride = function (a, b, t) {
    if (a === b) return { ok: false, why: 'same' };
    var best = null, any = false;
    R.routes(a, b).forEach(function (legs) {
      any = true;
      var cur = t, out = [], rideMin = 0, stops = 0;
      for (var k = 0; k < legs.length; k++) {
        var g = legs[k], at = k ? cur + CFG.xfer : cur, dep = R.nextDep(g.line, g.from, g.to, at);
        if (dep == null) return;
        out.push({ line: g.line, from: g.from, to: g.to, stops: g.stops, ride: g.ride, toward: g.toward, dep: dep, arr: dep + g.ride, wait: dep - at });
        cur = dep + g.ride; rideMin += g.ride; stops += g.stops;
      }
      var c = { ok: true, legs: out, dep: out[0].dep, arr: cur, wait: out[0].wait, rideMin: rideMin, stops: stops, xfers: out.length - 1 };
      c.xferMin = cur - t - c.wait - rideMin;
      if (!best || c.arr < best.arr || (c.arr === best.arr && (c.xfers < best.xfers || (c.xfers === best.xfers && c.stops < best.stops)))) best = c;
    });
    return best || { ok: false, why: any ? 'last' : 'none' };
  };
  // 車資
  R.fare = function (hops) { if (!(hops > 0)) return 0; return Math.min(CFG.fare.cap, CFG.fare.base + CFG.fare.step * (hops - 1)); };
  R.passOn = function (p, day) { return !!(p && (p.k === 'day' || p.k === 'month') && isInt(p.from) && isInt(p.until) && day >= p.from && day <= p.until); };
  R.passLeft = function (p, day) { return R.passOn(p, day) ? p.until - day + 1 : 0; };   // 含今天還能用幾天
  // 這一趟要付多少：{ base, pay, kind: 'month'|'day'|'new'|'cash' }
  R.price = function (hops, day, pass) {
    var base = R.fare(hops);
    if (R.passOn(pass, day)) return { base: base, pay: 0, kind: pass.k };
    if (day >= 1 && day <= CFG.newDays) return { base: base, pay: Math.round(base * CFG.newRate), kind: 'new' };
    return { base: base, pay: base, kind: 'cash' };
  };
  // 買票：{ ok, pass, cost } 或 { ok:false, err }。月票買的那天算第 1 天，第 30 天還能用，第 31 天到期。
  R.passBuy = function (kind, pass, day) {
    var on = R.passOn(pass, day);
    if (kind === 'day') {
      if (on) return { ok: false, err: pass.k === 'month' ? '你的月票還能用，不用再買一日票' : '今天已經有一日票了' };
      return { ok: true, cost: CFG.dayPass, pass: { k: 'day', from: day, until: day } };
    }
    if (kind === 'month') {
      if (on && pass.k === 'month') {
        var left = R.passLeft(pass, day);
        if (left > CFG.renewWithin) return { ok: false, err: '月票還有 ' + left + ' 天，剩 ' + CFG.renewWithin + ' 天以內才能續買' };
        return { ok: true, cost: CFG.monthPass, pass: { k: 'month', from: pass.from, until: pass.until + CFG.monthDays } };
      }
      return { ok: true, cost: CFG.monthPass, pass: { k: 'month', from: day, until: day + CFG.monthDays - 1 } };
    }
    return { ok: false, err: '沒有這種票' };
  };
  // 門到門：o = { a, aAt（人就在 a 區的車站）, b, bAt（目的地就是 b 區的車站）, min }
  // 回傳 { ok, why:''|'same'|'last'|'late'|'none', access, egress, ride, wait, total, arrive, hops }
  R.journey = function (o) {
    if (!ST[o.a] || !ST[o.b]) return { ok: false, why: 'none' };
    if (o.a === o.b) return { ok: false, why: 'same' };
    var acc = o.aAt ? 0 : CFG.access, egr = o.bAt ? 0 : CFG.access, hops = R.hops(o.a, o.b);
    var r = R.ride(o.a, o.b, o.min + acc);
    if (!r.ok) return { ok: false, why: r.why, access: acc, egress: egr, hops: hops };
    var arrive = r.arr + egr;
    var total = arrive - o.min, why = arrive > 1440 ? 'late' : total > 240 ? 'wait' : '';   // 一趟最多 240 分（本體的上限）；離首班車太久就不算
    return { ok: !why, why: why, access: acc, egress: egr, ride: r, wait: r.wait, total: arrive - o.min, arrive: arrive, hops: hops };
  };
  R.whyText = function (why) {
    return why === 'same' ? '同一區不用搭地鐵，走路就到' : why === 'wait' ? '離首班車（' + fmt(CFG.first) + '）還很久，先用走的，或晚一點再來' : why === 'last' ? '今天的末班車已經開走了。可以改用走的，或明天 ' + fmt(CFG.first) + ' 以後再搭'
      : why === 'late' ? '搭到那裡會超過午夜，今天來不及了。明天再出發吧' : '這裡沒有地鐵可以搭';
  };
  // 哪一種比較快：地鐵搭不了或沒有比較快，就是走路（一樣快算走路，因為免費）
  R.best = function (walk, J) { return J && J.ok && J.total < walk ? 'metro' : 'walk'; };
  // 營業時間
  function hrsObj(o, c, note) {
    var all = o === 0 && c === 24, O = Math.round(o * 60), C = Math.round(c * 60);
    return { o: O, c: C, all: all, night: C > 1440, text: all ? '24 小時' : fmt(O) + '–' + (C === 1440 ? '24:00' : fmt(C)), note: note || '' };
  }
  R.locRow = function (dist, name) { var L = LOCS[dist] || []; for (var i = 0; i < L.length; i++) if (L[i][0] === name) return L[i]; return null; };
  R.hours = function (dist, name, type) {
    if (name === '我的家') return hrsObj(0, 24, '自己的家，隨時都能回去');
    var r = R.locRow(dist, name);
    if (r) return hrsObj(r[2], r[3], r[1] === '隱藏' ? '入口只在夜裡出現；找到 2 條線索之後，白天也找得到' : r[4]);
    var d = TYPE_HOURS[type || (r && r[1])] || TYPE_HOURS['生活'];
    return hrsObj(d[0], d[1], type === '隱藏' ? '入口只在夜裡出現；找到 2 條線索之後，白天也找得到' : '');
  };
  R.isOpen = function (h, min) { if (!h) return false; if (h.all) return true; var m = ((Math.round(min) % 1440) + 1440) % 1440; return (m >= h.o && m < h.c) || (m + 1440 >= h.o && m + 1440 < h.c); };
  R.status = function (h, min) {
    if (h.all) return { open: true, text: '24 小時營業' };
    var m = ((Math.round(min) % 1440) + 1440) % 1440;
    if (R.isOpen(h, m)) return { open: true, text: '營業中，到 ' + (h.c === 1440 ? '24:00' : fmt(h.c)) };
    return { open: false, text: '休息中，' + (m < h.o ? '' : '明天 ') + fmt(h.o) + ' 開' };
  };
  // 隱藏地點現在看不看得到（跟本體地圖一樣：夜裡，或已經有 2 條線索）
  R.hiddenOpen = function (s) { return !!(s && (s.night || (s.clues || 0) >= 2)); };
  // 搜尋：list = [{ d, l, n, type, hid }]；名字、類型、行政區、站名都能搜。還看不到的隱藏地點不比對名字。
  R.search = function (q, list) {
    q = String(q || '').toLowerCase().replace(/\s+/g, ''); if (!q) return list.slice();
    return list.filter(function (x) {
      var I = DINFO[x.d] || {}, st = ST[x.d], keys = [x.type, TYPE_LABEL[x.type], I.n, I.s];
      if (!x.hid) { keys.push(x.n); if (st && st.at === x.n) keys.push(st.n, '地鐵', '車站'); }
      return keys.some(function (k) { return k && String(k).toLowerCase().replace(/\s+/g, '').indexOf(q) >= 0; });
    });
  };
  // 今日提示：只讀別的模組公開的旗標，沒有就沒有。fests 是 NeonStory.FEST（沒有載入就不顯示節慶）
  R.tips = function (s, fests) {
    var f = (s && s.flags) || {}, out = [], day = s ? s.day : 0;
    var on = function (k) { return f[k] != null && f[k] !== false && Number(f[k]) === day; };
    if (on('city.blackout')) out.push({ d: '', t: '今天城裡停電，用電的設備和部分店家可能暫停，出門前留意一下。' });
    if (on('story.snow')) out.push({ d: '', t: '今天城裡下雪。' });
    var film = Number(f['story.film']); if (f['story.film'] != null && isFinite(film) && day >= film && day <= film + 2) out.push({ d: 'core', t: '霓虹中心：天空影展舉辦中（到第 ' + (film + 2) + ' 天）。' });
    var fid = f['story.fest'];
    if (fid && Array.isArray(fests)) fests.forEach(function (x) { if (x && x.id === fid && x.n) out.push({ d: DINFO[x.dist] ? x.dist : '', t: (DINFO[x.dist] ? DINFO[x.dist].s : '全城') + '：今天是「' + x.n + '」' + (x.d ? '——' + x.d : '') + '。' }); });
    return out;
  };
  // 模組進度
  R.blank = function () { return { v: 1, pass: null, fav: [], recent: [], rides: [], ev: { d: 0, r: [] }, n: 0 }; };
  R.norm = function (x) {
    var b = R.blank(); if (!x || typeof x !== 'object') return b;
    var keyOk = function (k) { return typeof k === 'string' && k.length <= 40 && DISTS.indexOf(k.split(':')[0]) >= 0 && k.indexOf(':') > 0; };
    if (x.pass && (x.pass.k === 'day' || x.pass.k === 'month') && isInt(x.pass.from) && isInt(x.pass.until)) b.pass = { k: x.pass.k, from: x.pass.from, until: x.pass.until };
    if (Array.isArray(x.fav)) b.fav = x.fav.filter(keyOk).filter(function (k, i, a) { return a.indexOf(k) === i; }).slice(0, CFG.favMax);
    if (Array.isArray(x.recent)) b.recent = x.recent.filter(keyOk).slice(0, CFG.recentMax);
    if (Array.isArray(x.rides)) b.rides = x.rides.filter(function (r) { return r && isInt(r.d) && isInt(r.t) && ST[r.a] && ST[r.b] && isInt(r.m) && isInt(r.f); }).slice(0, CFG.rideMax);
    if (x.ev && isInt(x.ev.d)) b.ev = { d: x.ev.d, r: Array.isArray(x.ev.r) ? x.ev.r.filter(function (i) { return typeof i === 'string'; }).slice(0, 4) : [] };
    if (isInt(x.n) && x.n > 0) b.n = x.n;
    return b;
  };
  R.favToggle = function (x, key) {
    var i = x.fav.indexOf(key);
    if (i >= 0) { x.fav.splice(i, 1); return { ok: true, on: false }; }
    if (x.fav.length >= CFG.favMax) return { ok: false, err: '收藏最多 ' + CFG.favMax + ' 個，先移除不常去的' };
    x.fav.unshift(key); return { ok: true, on: true };
  };
  R.pushRecent = function (x, key) { if (x.recent[0] === key) return false; x.recent = [key].concat(x.recent.filter(function (k) { return k !== key; })).slice(0, CFG.recentMax); return true; };
  R.pushRide = function (x, rec) { x.rides.unshift(rec); if (x.rides.length > CFG.rideMax) x.rides.length = CFG.rideMax; x.n = (x.n || 0) + 1; };
  // 車廂小事件：今天出過就不再出；出不出、出哪一則都照天數與搭車次數算（同一趟重來結果一樣）
  R.eventRoll = function (x, day) { if (x.ev.d === day) return false; return rng(hash('tr-ev:' + day + ':' + x.n))() < CFG.evChance; };
  R.eventPick = function (x, day) { var pool = EVENTS.filter(function (e) { return x.ev.r.indexOf(e.id) < 0; }); if (!pool.length) pool = EVENTS; return pool[Math.floor(rng(hash('tr-pick:' + day + ':' + x.n))() * pool.length)]; };
  R.eventFx = function (fx, dist) { var o = cp(fx || {}); if (o.rep === '@') { o.rep = {}; if (DINFO[dist]) o.rep[dist] = 1; else delete o.rep; } return o; };
  R.typeText = function (t) { return TYPE_LABEL[t] || t || ''; };
  R.kindText = function (k) { return k === 'month' ? '月票' : k === 'day' ? '一日票' : k === 'new' ? '新市民八折' : '單程票'; };

  // ================= 3. 模組本體 =================
  var M = { id: 'transit', H: null, x: null, last: '', pending: null, nv: { tab: 'loc', dist: '', q: '' }, panels: [] };
  function H() { return M.H; }
  function X() { if (!M.x) M.x = R.norm(H() ? H().ext('transit') : null); return M.x; }
  function save() { if (H() && M.x) H().setExt('transit', M.x); }
  function touch(s) {
    if (!s || s.scr !== 'city' || s.virt || !s.locName) return;
    var key = s.dist + ':' + s.locName; if (M.last === key) return; M.last = key;
    if (R.pushRecent(X(), key)) save();
  }
  function dists() { try { return H().dists() || []; } catch (e) { return []; } }
  function locsOf(d) { var D = dists().filter(function (x) { return x.k === d; })[0]; return D ? D.locs : []; }
  function locIx(d, name) { var L = locsOf(d); for (var i = 0; i < L.length; i++) if (L[i].n === name) return i; return -1; }
  function stationOf(s) { var st = ST[s.dist]; return st && !s.virt && st.at === s.locName ? st : null; }
  // 所有地點攤平：{ d, l, n, type, hid（現在還看不到的隱藏地點）, key }
  function allLocs(s) {
    var out = [], open = R.hiddenOpen(s);
    dists().forEach(function (D) { D.locs.forEach(function (L, l) { out.push({ d: D.k, l: l, n: L.n, type: L.type, hid: L.type === '隱藏' && !open, key: D.k + ':' + L.n }); }); });
    return out;
  }
  // 從現在的位置到某個地點：走路、地鐵各要多久
  function planFor(s, d, l) {
    var L = locsOf(d)[l] || { n: '', type: '生活' };
    var P = { d: d, l: l, n: L.n, type: L.type, hid: L.type === '隱藏' && !R.hiddenOpen(s), here: s.dist === d && s.loc === l && !s.virt };
    P.walk = R.walkMin(s.dist, d);
    P.J = R.journey({ a: s.dist, aAt: !!stationOf(s), b: d, bAt: ST[d] && ST[d].at === L.n, min: s.min });
    P.price = P.J.hops ? R.price(P.J.hops, s.day, X().pass) : null;
    P.best = R.best(P.walk, P.J);
    return P;
  }
  // 本體的拒絕原因，補成玩家看得懂的話
  function errText(err) { err = String(err || ''); return /霓幣/.test(err) ? '霓幣不夠' : /行動力/.test(err) ? '今天的行動力用完了，明天再出發吧' : /晚|午夜|來不及/.test(err) ? '太晚了，今天來不及到' : (err || '現在沒辦法出發'); }
  function head(s) { return s.hhmm + ' · ' + (s.virt ? '靈網裡' : DINFO[s.dist].s + '的' + s.locName) + ' · ' + Number(s.coin).toLocaleString('en-US') + ' NC'; }

  // ---------- 畫面共用 ----------
  var CSS = [
    '.ntr-in{display:block;width:100%;box-sizing:border-box;min-height:48px;padding:0 14px;margin:8px 0;border-radius:16px;border:0;font:inherit;font-size:16px;color:#F2F4FF;background:rgba(0,0,0,.32);box-shadow:inset 0 0 0 1px rgba(190,200,255,.22);outline:none;-webkit-appearance:none;appearance:none}',
    '.nui-sh[data-ntr] .nui-chip{min-height:44px;padding:0 16px}',
    '.ntr-in::placeholder{color:#8088AA}.ntr-in:focus{box-shadow:inset 0 0 0 1.5px #8FF6FF}',
    '.ntr-sec{font-size:12px;line-height:18px;letter-spacing:.14em;font-weight:700;color:#8FF6FF;margin:18px 2px 4px}',
    '.ntr-msg{font-size:13.5px;line-height:20px;padding:10px 14px;margin:6px 0;border-radius:14px;color:#E9FFF2;background:rgba(120,220,170,.14);box-shadow:inset 0 0 0 1px rgba(140,230,180,.3)}',
    '.ntr-msg.bad{color:#FFE3E3;background:rgba(255,120,120,.14);box-shadow:inset 0 0 0 1px rgba(255,140,140,.34)}',
    '.ntr-tip{font-size:13px;line-height:20px;padding:10px 14px;margin:6px 0;border-radius:14px;color:#FFF3D0;background:rgba(255,216,107,.1);box-shadow:inset 0 0 0 1px rgba(255,216,107,.26)}',
    '.ntr-ln{display:flex;align-items:flex-start;gap:10px;margin:8px 2px;font-size:13.5px;line-height:21px;color:#DDE2FF}',
    '.ntr-ln i{flex:none;min-width:30px;height:21px;padding:0 6px;border-radius:11px;font-style:normal;font-size:12px;font-weight:900;text-align:center;color:#120B2E}',
    '.ntr-ln span{min-width:0;word-break:break-word}',
    '.ntr-steps{margin:8px 2px 2px;padding:0;list-style:none;counter-reset:ntr}',
    '.ntr-steps li{position:relative;padding:0 0 8px 28px;font-size:13.5px;line-height:21px;color:#DDE2FF;counter-increment:ntr;word-break:break-word}',
    '.ntr-steps li::before{content:counter(ntr);position:absolute;left:0;top:1px;width:19px;height:19px;border-radius:10px;font-size:11px;line-height:19px;font-weight:700;text-align:center;color:#120B2E;background:#8FF6FF}'
  ].join('\n');
  function css() { if (typeof document === 'undefined' || document.getElementById('ntr-css')) return; var s = document.createElement('style'); s.id = 'ntr-css'; s.textContent = CSS; document.head.appendChild(s); }
  function E(tag, a, kids) { return UI().el(tag, a, kids); }
  function sec(t) { return E('div', { class: 'ntr-sec', text: t }); }
  function say(h, text, bad) {
    if (!h || h.closed) { if (H()) H().toast(text); return; }
    var old = h.el.querySelector('.ntr-msg'); if (old) old.remove();
    var m = E('div', { class: 'ntr-msg' + (bad ? ' bad' : ''), role: bad ? 'alert' : 'status', text: text });
    h.body.insertBefore(m, h.body.firstChild); h.body.scrollTop = 0;
  }
  function panel(name, o, draw) {
    css();
    var h = UI().open(Object.assign({}, o, { onClose: function () { M.panels = M.panels.filter(function (p) { return p.h !== h; }); } }));
    h.el.setAttribute('data-ntr', name);
    var p = { name: name, h: h, draw: function (msg, bad) { if (h.closed) return; h.clear(); draw(h, H().snap()); if (msg) say(h, msg, bad); } };
    M.panels.push(p); p.draw(); return p;
  }
  function redrawAll() { M.panels.slice().forEach(function (p) { p.draw(); }); }
  function lineChip(L, text) { return E('div', { class: 'ntr-ln' }, [E('i', { style: { background: L.c }, text: L.no + ' 號' }), E('span', { text: text })]); }
  function shown(x) { return x.hid ? '？？？' : x.n; }

  // ---------- 城市導航中心 ----------
  function locRow(s, x, o) {
    o = o || {};
    var hr = R.hours(x.d, x.n, x.type), stt = R.status(hr, s.min), here = s.dist === x.d && s.loc === x.l && !s.virt, st = ST[x.d];
    var sub = x.hid ? '隱藏 · 入口只在夜裡出現' : R.typeText(x.type) + ' · ' + (hr.all ? '' : hr.text + ' · ') + stt.text;
    if (o.dist) sub = DINFO[x.d].s + ' · ' + sub;
    var title = shown(x) + (!x.hid && st && st.at === x.n ? '（' + st.n + '）' : '');
    var r = UI().row({ icon: TYPE_ICON[x.type] || '📍', title: title, sub: sub, right: here ? '你在這裡' : X().fav.indexOf(x.key) >= 0 ? '★' : null, run: function () { openPlace(x.d, x.l); } });
    r.setAttribute('data-loc', x.hid ? x.d + ':#' + x.l : x.key); r.setAttribute('data-open', x.hid ? '' : String(stt.open));
    return r;
  }
  function byKeys(s, keys) { var A = allLocs(s), m = {}; A.forEach(function (x) { m[x.key] = x; }); return keys.map(function (k) { return m[k] || null; }); }
  function openNav() {
    if (!UI() || !H()) return;
    var s0 = H().snap(); touch(s0);
    if (!DINFO[M.nv.dist]) M.nv.dist = s0.dist;
    panel('nav', { kick: 'CITY NAVI', title: '城市導航', sub: head(s0) }, function (h, s) {
      h.setTitle('城市導航', head(s));
      var x = X(), nv = M.nv, B = h.body, tips = R.tips(s, W.NeonStory && W.NeonStory.FEST);
      if (tips.length) { B.appendChild(sec('今日提示')); tips.forEach(function (t) { var e = E('div', { class: 'ntr-tip', text: t.t }); e.setAttribute('data-tip', t.d || 'all'); B.appendChild(e); }); }
      B.appendChild(UI().chips([['loc', '地點'], ['fav', '收藏 ' + x.fav.length], ['recent', '最近去過']], nv.tab, function (v) { nv.tab = v; redrawAll(); }));
      if (nv.tab === 'loc') {
        var inp = E('input', { class: 'ntr-in', type: 'search', inputmode: 'search', enterkeyhint: 'search', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: '20', placeholder: '搜尋地點、類型或站名（例如：咖啡、學習）', 'aria-label': '搜尋地點' });
        inp.value = nv.q;
        var box = E('div', {});
        var list = function () {
          box.innerHTML = '';
          var q = nv.q.trim(), A = allLocs(s);
          if (q) {
            var res = R.search(q, A);
            box.appendChild(sec('全城搜尋「' + q + '」：' + res.length + ' 個地點'));
            if (!res.length) box.appendChild(UI().p('找不到。試試地點的名字、類型（生活、工作、學習、娛樂、休閒景點）或站名。'));
            res.forEach(function (r) { box.appendChild(locRow(s, r, { dist: true })); });
            return;
          }
          var I = DINFO[nv.dist], st = ST[nv.dist];
          box.appendChild(UI().chips(DISTS.map(function (k) { return [k, DINFO[k].s]; }), nv.dist, function (v) { nv.dist = v; list(); }));
          var card = UI().card({ code: '行政區 · 繁華度 ' + I.rank, title: I.n, art: I.rank, state: s.dist === nv.dist ? '你現在在這一區' : '走路過去約 ' + R.walkMin(s.dist, nv.dist) + ' 分', tone: s.dist === nv.dist ? 'ok' : 'off' });
          card.appendChild(UI().kv([['核心玩法', I.play], ['物價倍率', '× ' + I.mult.toFixed(2)], ['月租行情', I.rent + ' NC'], ['地鐵站', st.n + '（在' + st.at + '）']]));
          tips.filter(function (t) { return t.d === nv.dist; }).forEach(function (t) { card.appendChild(E('div', { class: 'ntr-tip', text: t.t })); });
          card.setAttribute('data-dist', nv.dist); box.appendChild(card);
          A.filter(function (r) { return r.d === nv.dist; }).forEach(function (r) { box.appendChild(locRow(s, r)); });
        };
        inp.addEventListener('input', function () { nv.q = inp.value.slice(0, 20); list(); });
        inp.addEventListener('keydown', function (e) { e.stopPropagation(); if (e.key === 'Enter') inp.blur(); });
        B.appendChild(inp); B.appendChild(box); list();
        B.appendChild(UI().note('營業時間是導航整理的參考資訊，以現場為準——目前不會因為「休息中」就進不去。隱藏地點要到夜裡才看得到名字。'));
      } else {
        var keys = nv.tab === 'fav' ? x.fav : x.recent, rows = byKeys(s, keys);
        if (!keys.length) B.appendChild(UI().p(nv.tab === 'fav' ? '還沒有收藏。打開任何一個地點，按「加入收藏」就會出現在這裡（最多 ' + CFG.favMax + ' 個）。' : '還沒有紀錄。去過的地方會記在這裡（最近 ' + CFG.recentMax + ' 個）。'));
        rows.forEach(function (r, i) {
          if (r) { B.appendChild(locRow(s, r, { dist: true })); return; }
          // 地點已經不在了（例如搬家後的「我的家」）：收藏可以移除
          var nm = keys[i].split(':').slice(1).join(':');
          if (nv.tab === 'fav') B.appendChild(UI().row({ icon: '📍', title: nm, sub: '這個地點現在不在這一區了，點一下移除收藏', right: '移除', run: function () { R.favToggle(X(), keys[i]); save(); redrawAll(); } }));
        });
      }
      B.appendChild(sec('交通'));
      var nx = stationOf(s);
      B.appendChild(UI().row({ icon: '🚇', title: '新霓地鐵', sub: nx ? '你在' + nx.n + ' · 班次、買票、乘車紀錄' : '路線圖、班次、買票、乘車紀錄', run: function () { openMetro(); } }));
    });
  }

  // ---------- 地點頁（營業時間、收藏、路線規劃） ----------
  function routeSteps(s, P) {
    var J = P.J, ol = E('ol', { class: 'ntr-steps' }), t = s.min;
    if (J.access) { ol.appendChild(E('li', { text: '走到' + ST[s.dist].n + '（約 ' + J.access + ' 分）' })); t += J.access; }
    J.ride.legs.forEach(function (g, i) {
      var L = R.line(g.line);
      ol.appendChild(E('li', { text: (i ? '在' + ST[g.from].n + '轉乘（走 ' + CFG.xfer + ' 分、等 ' + g.wait + ' 分）：' : (g.wait ? '等 ' + g.wait + ' 分，' : '')) + fmt(g.dep) + ' 搭 ' + L.no + ' 號' + L.n + '（往' + ST[g.toward].n + '），坐 ' + g.stops + ' 站，' + fmt(g.arr) + ' 到' + ST[g.to].n }));
    });
    if (J.egress) ol.appendChild(E('li', { text: '出站走到' + (P.hid ? '目的地' : P.n) + '（約 ' + J.egress + ' 分）' }));
    return ol;
  }
  function openPlace(d, l) {
    if (!UI() || !H()) return;
    var L0 = locsOf(d)[l]; if (!L0) return;
    var key = d + ':' + L0.n;
    var pp = panel('place', { kick: DINFO[d].n, title: '地點', back: true, closeLabel: '返回' }, function (h, s) {
      var P = planFor(s, d, l), x = X(), B = h.body, hr = R.hours(d, P.n, P.type), stt = R.status(hr, s.min), st = ST[d], fav = x.fav.indexOf(key) >= 0;
      h.setTitle(P.hid ? '？？？' : P.n, DINFO[d].s + ' · ' + R.typeText(P.type) + (P.here ? ' · 你在這裡' : ''));
      h.el.setAttribute('data-key', P.hid ? d + ':#' + l : key);
      if (P.hid) {
        B.appendChild(UI().p('這一區有個地方白天找不到入口，夜裡（' + fmt(1140) + '–' + fmt(300) + '）才會出現。導航上還沒有它的名字——找到 2 條線索之後，白天也找得到。'));
      } else {
        B.appendChild(UI().kv([['類型', R.typeText(P.type)], ['營業時間', hr.text], ['現在', stt.text], ['這一區的地鐵站', st.at === P.n ? st.n + '（就在這裡）' : st.n + '（在' + st.at + '）']]));
        if (hr.note) B.appendChild(UI().note(hr.note + '。'));
        B.appendChild(UI().note('營業時間是導航整理的參考資訊，以現場為準——目前不會因為「休息中」就進不去。'));
        B.appendChild(UI().btn(fav ? '★ 已收藏（點一下移除）' : '☆ 加入收藏（' + x.fav.length + '／' + CFG.favMax + '）', function () {
          var r = R.favToggle(X(), key); if (!r.ok) { pp.draw(r.err, true); return; }
          save(); redrawAll(); say(pp.h, r.on ? '已加入收藏。' : '已從收藏移除。');
        }, { once: false }));
      }
      B.appendChild(sec('路線規劃'));
      if (P.here) { B.appendChild(UI().p('你就在這裡。')); return; }
      if (P.hid) { B.appendChild(UI().p('現在還找不到入口，沒辦法規劃路線。等夜裡再來看看。')); return; }
      var wck = H().check({ ap: 1, min: P.walk }), busy = H().busy();
      B.appendChild(UI().note('現在 ' + s.hhmm + '，從' + (s.virt ? '靈網' : DINFO[s.dist].s + '的' + s.locName) + '出發。不管怎麼去，都會用掉 1 點行動力（今天還有 ' + s.ap + ' 點）。'));
      var wc = UI().card({ code: '走路', title: '約 ' + P.walk + ' 分 · 免費', art: '🚶', state: !wck.ok ? '現在不能出發' : P.best === 'walk' ? (P.J.ok || P.J.why === 'same' ? '比較快' : '現在只能用走的') : '比較慢', tone: wck.ok && P.best === 'walk' ? 'ok' : 'off',
        desc: fmt(Math.min(1440, s.min + P.walk)) + ' 左右到。' + (d === s.dist ? '同一區，走路就到。' : ''),
        actions: [{ n: '走路出發', sub: '行動力 −1 · ' + P.walk + ' 分', dis: busy || !wck.ok, why: busy ? '現在正在忙，等一下再出發' : errText(wck.err), once: true, run: function () { go(d, l, 'walk', pp); } }] });
      wc.setAttribute('data-mode', 'walk'); wc.setAttribute('data-best', String(P.best === 'walk')); B.appendChild(wc);
      var J = P.J;
      if (J.why === 'same') { B.appendChild(UI().note('地鐵：同一區不用搭車。')); return; }
      if (!J.ride) {
        var nc = UI().card({ code: '地鐵', title: '現在搭不了', art: '🚇', state: '今天收班了', tone: 'off', desc: R.whyText(J.why) + '。' });
        nc.setAttribute('data-mode', 'metro'); nc.setAttribute('data-ok', 'false'); B.appendChild(nc); return;
      }
      var fx = { ap: 1, min: Math.min(240, J.total) }; if (P.price.pay) fx.coin = -P.price.pay;
      var mck = J.ok ? H().check(fx) : { ok: false, err: '' };
      var why = busy ? '現在正在忙，等一下再出發' : !J.ok ? R.whyText(J.why) : !mck.ok ? (/霓幣/.test(mck.err) ? '霓幣不夠（車資 ' + P.price.pay + ' NC）' : errText(mck.err)) : '';
      var payText = P.price.pay ? P.price.pay + ' NC' + (P.price.kind === 'new' ? '（新市民首週八折，原價 ' + P.price.base + '）' : '') : '0 NC（' + R.kindText(P.price.kind) + '）';
      var mc = UI().card({ code: '地鐵 · ' + J.hops + ' 站' + (J.ride.xfers ? ' · 轉乘 ' + J.ride.xfers + ' 次' : ' · 直達'), title: '約 ' + J.total + ' 分 · ' + (P.price.pay ? P.price.pay + ' NC' : '免付車資'), art: '🚇',
        state: !J.ok ? '今天來不及' : P.best === 'metro' ? '比較快（省 ' + (P.walk - J.total) + ' 分）' : '沒有比較快', tone: !J.ok ? 'off' : P.best === 'metro' ? 'ok' : 'warn',
        desc: fmt(J.arrive) + ' 左右到。' + (J.access + J.egress ? '走路 ' + (J.access + J.egress) + ' 分、' : '') + '等車 ' + J.wait + ' 分、行車 ' + J.ride.rideMin + ' 分' + (J.ride.xfers ? '、轉乘 ' + J.ride.xferMin + ' 分' : '') + '。車資 ' + payText + '。' });
      mc.insertBefore(routeSteps(s, P), mc.querySelector('.nui-acts'));
      mc.appendChild(E('div', { class: 'nui-acts' }, [UI().row({ title: '確認搭車', sub: '行動力 −1 · ' + J.total + ' 分 · ' + (P.price.pay ? '車資 ' + P.price.pay + ' NC' : '用' + R.kindText(P.price.kind)), dis: !!why, why: why, once: true, run: function () { go(d, l, 'metro', pp); } })]));
      mc.setAttribute('data-mode', 'metro'); mc.setAttribute('data-ok', String(!why)); mc.setAttribute('data-best', String(P.best === 'metro')); mc.setAttribute('data-total', String(J.total)); mc.setAttribute('data-pay', String(P.price.pay));
      B.appendChild(mc);
    });
    return pp;
  }

  // ---------- 出發（走路／搭地鐵） ----------
  // 順序：重新算一次 → H.check（行動力、時間、霓幣）→ H.travel 回傳 true 才收車資、記紀錄。出發失敗不扣錢，並說原因。
  function go(d, l, mode, pp) {
    var Hh = H(), s = Hh.snap(), P = planFor(s, d, l);
    var bad = function (t) { if (pp) pp.draw(t, true); else Hh.toast(t); return false; };
    if (P.here) return bad('你已經在這裡了。');
    if (P.hid) return bad('入口好像只在夜裡出現，現在找不到。');
    if (Hh.busy()) return bad('現在正在忙（移動中或有對話），等一下再出發。');
    if (mode === 'walk') {
      var wck = Hh.check({ ap: 1, min: P.walk }); if (!wck.ok) return bad(errText(wck.err) + '。');
      if (!Hh.travel(d, l)) return bad('現在沒辦法出發，等一下再試。');
      UI().closeAll(); return true;
    }
    var J = P.J; if (!J.ok) return bad(R.whyText(J.why) + '。');
    var pay = P.price.pay, fx = { ap: 1, min: J.total }; if (pay) fx.coin = -pay;
    var ck = Hh.check(fx); if (!ck.ok) return bad((/霓幣/.test(ck.err) ? '霓幣不夠，車資要 ' + pay + ' NC' : errText(ck.err)) + '。沒有扣錢。');
    if (!Hh.travel(d, l, { mins: J.total })) return bad('現在沒辦法出發，等一下再試。沒有扣錢。');
    var kind = P.price.kind;
    if (pay) { var r = Hh.apply({ coin: -pay }, 'transit'); if (!r.ok) { Hh.log('地鐵閘門沒有扣到車資（' + (r.err || '原因不明') + '），站務員揮手讓你先過。', 'sys'); pay = 0; } }
    var x = X(), lines = J.ride.legs.map(function (g) { return g.line; });
    R.pushRide(x, { d: s.day, t: s.min, a: s.dist, b: d, n: P.n, h: P.type === '隱藏' ? 1 : 0, ln: lines, m: J.total, f: pay, k: kind });
    save();
    M.pending = { day: s.day, arr: s.min + J.total, b: d };
    Hh.log('你搭' + lines.map(function (id) { return R.line(id).n; }).join('轉') + '到' + ST[d].n + '（' + J.total + ' 分，' + (pay ? '車資 ' + pay + ' NC' : '用' + R.kindText(kind)) + '）。', 'act');
    UI().closeAll(); return true;
  }

  // ---------- 地鐵站（班次、目的地、買票、紀錄） ----------
  function buy(kind, pp) {
    var Hh = H(), s = Hh.snap(), x = X(), b = R.passBuy(kind, x.pass, s.day);
    if (!b.ok) { pp.draw(b.err + '。', true); return; }
    var r = Hh.apply({ coin: -b.cost }, 'transit'); if (!r.ok) { pp.draw((r.err || '買不了') + '。沒有扣錢。', true); return; }
    x.pass = b.pass; save();
    Hh.log(kind === 'day' ? '你買了地鐵一日票（' + b.cost + ' NC），今天搭幾次都不用再付。' : '你買了地鐵 30 日月票（' + b.cost + ' NC），可以用到第 ' + b.pass.until + ' 天。', 'act');
    redrawAll(); say(pp.h, kind === 'day' ? '買好了：一日票，今天有效。' : '買好了：月票可以用到第 ' + b.pass.until + ' 天。'); Hh.refresh();
  }
  function openMetro() {
    if (!UI() || !H()) return;
    touch(H().snap());
    var pp = panel('metro', { kick: 'NEON METRO', title: '新霓地鐵', sub: '' }, function (h, s) {
      var x = X(), B = h.body, here = stationOf(s), st = ST[s.dist], on = R.passOn(x.pass, s.day);
      h.setTitle(here ? here.n : '新霓地鐵', s.hhmm + ' · ' + R.band(s.min) + '時段，' + R.headway(s.min) + ' 分一班 · 營運 ' + fmt(CFG.first) + '–24:00');
      h.el.setAttribute('data-station', here ? s.dist : '');
      B.appendChild(UI().p(here ? here.d : s.virt ? '你現在在靈網裡，回到城裡才能搭車。' : '你現在不在車站。這一區的車站是' + st.n + '（在' + st.at + '，走過去約 ' + CFG.access + ' 分）；下面的時間已經把走到車站算進去。'));
      // 下一班
      if (here) {
        B.appendChild(sec('下一班'));
        LINES.forEach(function (L) {
          var i = L.st.indexOf(s.dist); if (i < 0) return;
          [L.st.length - 1, 0].forEach(function (j) {
            if (j === i) return;
            var dep = R.nextDep(L.id, s.dist, L.st[j], s.min);
            B.appendChild(lineChip(L, L.n + ' 往' + ST[L.st[j]].n + '：' + (dep == null ? '今天收班了（末班 ' + fmt(R.lastDep(L.id, s.dist, L.st[j])) + '）' : fmt(dep) + (dep - s.min ? '（等 ' + (dep - s.min) + ' 分）' : '（馬上開）'))));
          });
        });
      }
      // 目的地
      B.appendChild(sec('要去哪一站'));
      if (s.virt) B.appendChild(UI().p('回到城裡之後再選目的地。'));
      else DISTS.forEach(function (k) {
        if (k === s.dist) return;
        var l = locIx(k, ST[k].at), J = R.journey({ a: s.dist, aAt: !!here, b: k, bAt: true, min: s.min }), pr = R.price(J.hops, s.day, x.pass);
        var sub = J.ride ? (J.ride.xfers ? '轉乘 ' + J.ride.xfers + ' 次' : '直達') + ' · ' + J.hops + ' 站 · 約 ' + J.total + ' 分 · ' + (pr.pay ? pr.pay + ' NC' : '免付車資') : '';
        var r = UI().row({ icon: '🚉', title: ST[k].n + '（' + DINFO[k].s + '・' + ST[k].at + '）', sub: sub, dis: l < 0 || !J.ok, why: l < 0 ? '這一站暫時到不了' : R.whyText(J.why), run: function () { openPlace(k, l); } });
        r.setAttribute('data-to', k); B.appendChild(r);
      });
      B.appendChild(UI().note('選一站會先看到路線、轉乘、時間和車資，按「確認搭車」才出發。要去車站以外的地點，請從「城市導航」選地點，會把出站後的走路時間一起算。'));
      // 票
      B.appendChild(sec('車票'));
      var left = R.passLeft(x.pass, s.day);
      var pc = UI().card({ code: '我的票', title: on ? (x.pass.k === 'month' ? '30 日月票' : '一日票') : '沒有定期票', art: '🎫', state: on ? (x.pass.k === 'month' ? '用到第 ' + x.pass.until + ' 天（含今天還有 ' + left + ' 天）' : '今天有效') : s.day <= CFG.newDays ? '新市民首週：單程票八折' : '搭車時付單程票', tone: on ? 'ok' : 'off',
        desc: '單程票：坐 1 站 ' + R.fare(1) + ' NC，每多一站加 ' + CFG.fare.step + ' NC，最多 ' + CFG.fare.cap + ' NC。' + (s.day <= CFG.newDays ? '你是新市民（第 ' + s.day + ' 天），到第 ' + CFG.newDays + ' 天為止單程票打八折。' : ''),
        actions: ['day', 'month'].map(function (kind) {
          var b = R.passBuy(kind, x.pass, s.day), cost = kind === 'day' ? CFG.dayPass : CFG.monthPass, ck = b.ok ? H().check({ coin: -cost }) : { ok: false };
          var renew = kind === 'month' && on && x.pass.k === 'month';
          return { n: (kind === 'day' ? '買一日票' : renew ? '續買月票（再加 30 天）' : '買 30 日月票') + ' · ' + cost + ' NC', sub: kind === 'day' ? '今天之內搭幾次都不用再付' : '買的那天算第 1 天，第 30 天還能用，第 31 天到期', dis: !b.ok || !ck.ok, why: !b.ok ? b.err : '霓幣不夠（要 ' + cost + ' NC）', once: true, run: function () { buy(kind, pp); } };
        }) });
      pc.setAttribute('data-pass', on ? x.pass.k : ''); B.appendChild(pc);
      // 路線圖（文字）
      B.appendChild(sec('路線'));
      LINES.forEach(function (L) { B.appendChild(lineChip(L, L.n + '：' + L.st.map(function (k) { return ST[k].n.replace(/站$/, ''); }).join(' — '))); });
      B.appendChild(UI().note('可以轉乘的站：虹光廣場（1、2 號）、夜市口（1、3 號）、劇院前（1、3 號）、電台街（2、3 號）。尖峰（07:00–09:00、17:00–19:30）6 分一班，平常 10 分，22:00 以後 15 分；末班車 ' + LINES.map(function (L) { return L.no + ' 號線 ' + fmt(CFG.last + L.off); }).join('、') + ' 從起站發車。'));
      B.appendChild(sec('紀錄'));
      B.appendChild(UI().row({ icon: '🧾', title: '乘車紀錄', sub: x.rides.length ? '最近 ' + x.rides.length + ' 筆（一共搭過 ' + x.n + ' 次）' : '還沒有搭過車', run: function () { openRides(); } }));
      B.appendChild(UI().row({ icon: '🧭', title: '城市導航', sub: '找地點、看營業時間、比較走路和地鐵', run: function () { var has = M.panels.some(function (p) { return p.name === 'nav'; }); if (has) pp.h.close(); else openNav(); } }));
    });
    return pp;
  }
  function openRides() {
    panel('rides', { kick: 'NEON METRO', title: '乘車紀錄', sub: '最近 ' + CFG.rideMax + ' 筆', back: true, closeLabel: '返回' }, function (h, s) {
      var x = X(), open = R.hiddenOpen(s);
      if (!x.rides.length) { h.body.appendChild(UI().p('還沒有搭過車。到車站選一個目的地，或在城市導航裡規劃路線。')); return; }
      x.rides.forEach(function (r) {
        var ln = (r.ln || []).map(function (id) { var L = R.line(id); return L ? L.n : ''; }).filter(Boolean).join('轉');
        var e = UI().row({ icon: '🚇', title: ST[r.a].n + ' → ' + ST[r.b].n, sub: '第 ' + r.d + ' 天 ' + fmt(r.t) + ' · ' + ln + ' · ' + r.m + ' 分 · 到' + (r.h && !open ? '？？？' : (r.n || DINFO[r.b].s)), right: r.f ? r.f + ' NC' : R.kindText(r.k) });
        e.disabled = true; e.style.opacity = '1'; e.style.cursor = 'default'; h.body.appendChild(e);
      });
      h.body.appendChild(UI().note('花在車資上的霓幣（這 ' + x.rides.length + ' 筆）：' + x.rides.reduce(function (a, r) { return a + r.f; }, 0) + ' NC。'));
    });
  }

  // ---------- 車廂小事件 ----------
  function showEvent(ev, dist) {
    var Hh = H();
    UI().choice({
      kick: 'NEON METRO', title: ev.t, text: ev.text, art: ev.art, skip: true, skipHint: '直接出站，什麼都不會改變',
      choices: ev.c.map(function (c) {
        var fx = R.eventFx(c.fx, dist), has = Object.keys(fx).length > 0, ck = has ? Hh.check(fx) : { ok: true };
        return { n: c.n, hint: c.hint, dis: !ck.ok, why: errText(ck.err), run: function () {
          if (has) { var r = Hh.apply(fx, 'transit'); if (!r.ok) { Hh.toast(r.err || '這次沒有成功'); return; } }
          if (c.log) Hh.log(c.log, 'act');
        } };
      })
    }).el.setAttribute('data-ntr', 'event');
  }
  function fire(id) {   // 測試用：直接跳出某一則（每天一則的限制照常記）
    if (!UI() || !H()) return false;
    var ev = EVENTS.filter(function (e) { return e.id === id; })[0]; if (!ev) return false;
    var s = H().snap(), x = X(); x.ev = { d: s.day, r: [ev.id].concat(x.ev.r).slice(0, 4) }; save();
    showEvent(ev, s.dist); return true;
  }

  // ---------- 模組接口 ----------
  M.init = function (Hh) { M.H = Hh; M.x = null; };
  M.on = function (type, snap) {
    if (!M.H || !snap) return false;
    if (type === 'life' || type === 'load') { M.x = null; M.last = ''; M.pending = null; touch(snap); return false; }
    if (type === 'day') {
      var x = X();
      if (x.pass && x.pass.until < snap.day) { if (x.pass.k === 'month' && x.pass.until === snap.day - 1) M.H.log('你的地鐵月票昨天到期了。要繼續用的話，到任何一個地鐵站或城市選單的「地鐵」再買。', 'sys'); x.pass = null; save(); }
      else if (x.pass && x.pass.k === 'month' && R.passLeft(x.pass, snap.day) === 3) M.H.log('提醒：你的地鐵月票還有 3 天到期（含今天）。', 'sys');
      M.pending = null; return false;
    }
    if (type === 'arrive') {
      touch(snap);
      var p = M.pending; M.pending = null;
      if (!p || !UI() || p.day !== snap.day || p.b !== snap.dist || p.arr !== snap.min) return false;
      var y = X(); if (!R.eventRoll(y, snap.day)) return false;
      var ev = R.eventPick(y, snap.day); y.ev = { d: snap.day, r: [ev.id].concat(y.ev.r).slice(0, 4) }; save();
      showEvent(ev, snap.dist); return true;
    }
    if (type === 'tick' || type === 'act') touch(snap);
    return false;
  };
  M.acts = function (snap) {
    if (!snap || snap.virt || snap.scr !== 'city' || !UI()) return [];
    var st = stationOf(snap); if (!st) return [];
    var nx = null;
    LINES.forEach(function (L) { var i = L.st.indexOf(snap.dist); if (i < 0) return; [0, L.st.length - 1].forEach(function (j) { if (j === i) return; var d = R.nextDep(L.id, snap.dist, L.st[j], snap.min); if (d != null && (nx == null || d < nx)) nx = d; }); });
    return [{ k: 'metro', n: '地鐵站', sub: st.n + (nx == null ? ' · 今天收班了' : ' · 下一班 ' + fmt(nx)), run: function () { openMetro(); } }];
  };
  M.menu = function (snap) {
    if (!snap || snap.scr !== 'city' || !UI()) return [];
    var x = X(), on = R.passOn(x.pass, snap.day);
    return [
      { icon: '🧭', n: '城市導航', sub: '找地點、看營業時間、規劃路線', run: function () { UI().closeAll(); openNav(); } },
      { icon: '🚇', n: '地鐵', sub: on ? (x.pass.k === 'month' ? '月票用到第 ' + x.pass.until + ' 天' : '一日票今天有效') + ' · 路線、班次' : '路線、班次、買票、乘車紀錄', run: function () { UI().closeAll(); openMetro(); } }
    ];
  };

  // ---------- 給其他模組與測試用 ----------
  function locArg(dist, loc) { if (typeof loc === 'number') { var L = H() ? locsOf(dist)[loc] : (LOCS[dist] || [])[loc]; return L ? (L.n ? { n: L.n, type: L.type } : { n: L[0], type: L[1] }) : null; } var r = R.locRow(dist, loc); if (r) return { n: r[0], type: r[1] }; if (H()) { var i = locIx(dist, loc); if (i >= 0) return locsOf(dist)[i]; } return null; }
  W.NeonTransit = {
    v: 1, M: M, R: R,
    D: { DISTS: DISTS, DINFO: DINFO, POS: POS, ST: ST, LINES: LINES, CFG: CFG, LOCS: LOCS, TYPE_HOURS: TYPE_HOURS, TYPE_LABEL: TYPE_LABEL, EVENTS: EVENTS },
    // 營業時間（資訊用）：loc 可以是地點名稱或序號。回傳 { o, c（分鐘；c 大於 1440 表示開到隔天）, all, night, text, note }；找不到回傳 null
    hours: function (dist, loc) { var L = locArg(dist, loc); return L ? R.hours(dist, L.n, L.type) : null; },
    // 現在（或指定的分鐘）有沒有營業
    isOpen: function (dist, loc, min) { var L = locArg(dist, loc); if (!L) return false; if (min == null) min = H() ? H().snap().min : 0; return R.isOpen(R.hours(dist, L.n, L.type), min); },
    // 某一區的車站：{ n, at, d, loc（地點序號；還沒進城是 -1） }
    station: function (dist) { var st = ST[dist]; return st ? { n: st.n, at: st.at, d: st.d, loc: H() ? locIx(dist, st.at) : -1 } : null; },
    // 從 a 區到 b 區搭地鐵（站到站）要多久、多少錢：{ ok, total, arrive, hops, fare, ride }
    plan: function (a, b, min) { var J = R.journey({ a: a, aAt: true, b: b, bAt: true, min: min == null && H() ? H().snap().min : min || 0 }); J.fare = R.fare(J.hops || 0); return J; },
    pass: function () { return cp(X().pass); },
    ext: function () { return cp(X()); },
    fire: fire,
    open: { nav: function () { return openNav(); }, metro: function () { return openMetro(); }, place: function (d, l) { return openPlace(d, l); }, rides: function () { return openRides(); } }
  };
  (W.NeonMods = W.NeonMods || []).push(M);
  if (W.NeonHost) W.NeonHost.register(M);
})();
