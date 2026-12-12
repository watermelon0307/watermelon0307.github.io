// 新霓市・世界引擎核心（NeonWorld，下面簡稱 W）
// 接口與規則：docs/neon-city/world.md（第 1、2 節就是這支檔案）。場所資料包、小遊戲、各個系統都架在這上面：
//   場所登記 W.pack／W.venues／W.obj、載入器 W.load、事件 W.on／W.emit、存檔 W.store、錢與帳本 W.apply／W.pay／W.earn、
//   遊戲日曆 W.cal、物件狀態 W.st、身分與門禁 W.roles／W.gates、UI 掛點 W.ui、系統登記 W.sys，以及本體模組 world。
// 規則：
//   - 改遊戲數值一律走本體的 H.apply（這裡包成 W.apply）：一次結算一次呼叫，失敗就整筆不生效。
//   - 模組自己的進度只放 W.store（底下是 H.ext／H.setExt）；單一 id 超過 58,000 字元就拒絕存、不會默默丟資料。
//   - 霓幣（NC）是遊戲內的虛擬貨幣，跟任何真實金錢都沒有關係；每一筆變動都記在帳本。
//   - 檔案最上層不碰 document（Node vm 規則測試要載得起來）；要用的地方包在函式裡。
(function () {
  'use strict';
  var G = typeof window !== 'undefined' ? window : globalThis;
  if (G.NeonWorld && G.NeonWorld.v) return;
  var HAS_DOC = typeof document !== 'undefined';
  // 其他檔案放在跟這支檔案同一個資料夾（os/neon/）
  var BASE = (function () { try { var s = HAS_DOC && document.currentScript && document.currentScript.src; if (s) return s.replace(/[^\/]*$/, ''); } catch (e) {} return 'neon/'; })();
  // 測試用的接縫（正式頁面沒有這個物件）：{ load: function (path) → true／false／Promise, boot: false 或 自訂清單 }
  var CFG = (G.NeonWorldCfg && typeof G.NeonWorldCfg === 'object') ? G.NeonWorldCfg : {};

  var SOON = '開發中';
  var MAXLEN = 58000;            // W.store 單一 id 的 JSON 上限（本體是 60,000，留一點餘裕）
  var LIM = 20000;               // H.apply 單次霓幣上限
  var MAXSUM = 5000000;          // W.pay／W.earn 單筆上限（會拆成很多次 H.apply）
  var LEDMAX = 200;              // 帳本留最近幾筆

  // 進城後依序載入的檔案（不存在就略過）
  var SYS = ['sys/npc.js', 'sys/phone.js', 'sys/money.js', 'sys/housing.js', 'sys/career.js', 'sys/biz.js', 'sys/school.js', 'sys/idol.js', 'sys/studio.js', 'sys/tech.js', 'sys/cases.js', 'sys/guide.js', 'sys/start.js', 'sys/news.js', 'sys/social.js', 'sys/life.js', 'sys/pets.js', 'sys/travel.js', 'sys/mall.js'];
  var BOOT = ['lib.js', 'venue.js', 'mini/kit.js'].concat(SYS);
  var PACKS = {
    core: ['w/core-a.js', 'w/core-b.js', 'w/core-c.js'], alley: ['w/alley-a.js', 'w/alley-b.js', 'w/alley-c.js'],
    port: ['w/port-a.js', 'w/port-b.js', 'w/port-c.js', 'w/port-d.js'], academy: ['w/academy-a.js', 'w/academy-b.js', 'w/academy-c.js'],
    green: ['w/green-a.js', 'w/green-b.js', 'w/green-c.js'], sea: ['w/sea-a.js', 'w/sea-b.js', 'w/sea-c.js'],
    '*': ['w/home.js', 'w/street.js', 'w/transit.js', 'w/pets.js', 'w/festival.js', 'w/mochi.js', 'w/carry.js']
  };

  // ================= 對照表（資料包登記時用來檢查寫錯的名字） =================
  var DIST = ['core', 'alley', 'port', 'academy', 'green', 'sea'];
  // 本體地點（near 只能用這些名字；順序就是本體的地點序號 0–6）
  var LOCS = {
    core: ['霓虹企業集團', '霓虹國際百貨', '雲端餐廳', 'Sky Garden', '霓光設計館', '空橋咖啡', '頂樓天台'],
    alley: ['舊巷夜市', '二手服裝店', '薄荷咖啡館', '轉角冰室', '毛茸茸寵物屋', '外送站', '生活診所'],
    academy: ['新霓科技大學', '記憶檔案館', '瀾核科技總部', 'ZERO 仿生實驗室', '全息設計中心', '虛擬現實體驗館', '天穹觀測站'],
    port: ['星港劇院', '霓虹之星選秀館', '星港演唱會場', 'Aurora 錄音室', '時尚秀場', 'STARLIGHT 經紀公司', '藝人休息室'],
    green: ['灰線舊車站', '午夜古董店', '無名書庫', '舊時光遊戲廳', '灰線電台', '謎語咖啡館', '鏡像迷宮'],
    sea: ['海月沙灘', '新霓水族館', '星海天文台', '浪花文創市集', '海堤度假酒店', '月光摩天輪', '海堤植物園']
  };
  var HOME = '我的家';
  // 物件代號的區碼 → 存在哪一區的 store（其餘都放 w.any）
  var CODES = { NC: 'core', OL: 'alley', SP: 'port', BC: 'academy', GL: 'green', SS: 'sea', HM: 'any', ST: 'any', TR: 'any', PT: 'any', FS: 'any', MO: 'any', CR: 'any' };
  var TYPES = 'move scene furn device goods npc collect env create event biz puzzle'.split(' ');
  var SPRITES = 'bed sofa chair bench table desk counter shelf rack cabinet fridge stove sink machine vending screen tv pc terminal piano drum instrument easel plant tree flowerbed lamp streetlamp sign board door gate elevator stairs window bath toilet washer tank ride stall stage booth car train boat statue fountain mailbox bin crate rug mirror wardrobe toy pet book misc'.split(' ');
  var HKINDS = ['CAN', 'DYN', 'POST', 'OST', 'VIS', 'LAB'];
  // 系統的 UI 掛點（world.md 第 6 節那張表）
  var HOOKS = ('npc.card npc.list npc.invite phone.open ' +
    'bank.atm bank.counter bank.loan bank.bill bank.biz stock.board stock.trade stock.report wallet.open post.send post.stamp ' +
    'home.listings home.model home.contract home.move home.smart home.decor furn.order home.util ' +
    'job.board job.apply job.clock job.desk job.meeting job.hr ' +
    'biz.register biz.manage biz.stock biz.price biz.hire biz.counter ' +
    'school.enroll school.board school.class school.homework school.exam school.club school.fest school.library school.vote ' +
    'idol.audition idol.contract idol.schedule idol.train idol.eval idol.debut idol.comeback concert.plan concert.ticket concert.enter concert.merch ' +
    'works.open music.release music.chart brand.manage brand.show doujin.print doujin.booth art.submit art.exhibit mag.edit ' +
    'tech.research tech.gamedev tech.release tech.robot tech.pc tech.vr tech.patent tech.health ' +
    'case.board case.clue case.talk quest.npc lost.found ' +
    'guide.open guide.center wiki.open quest.log ' +
    'id.card start.modes start.gov start.saves ' +
    'news.open cal.open fest.info fest.stall wx.open ' +
    'social.feed social.post msg.open call.open forum.open ' +
    'life.archive album.open diary.open camera.shoot life.review ' +
    'pet.home pet.shop pet.park pet.dex ' +
    'hotel.desk hotel.room park.gate park.ride park.stamp aqua.dex trip.plan trip.go trip.desk ' +
    'mall.open mall.sell gift.wrap fit.room gear.open').split(' ');
  // 小遊戲與模式（world.md 第 5 節那張表；toast、drink 是原本就有的）
  var MINIS = {
    toast: [], drink: [],
    nail: ['free', 'order'], bracelet: ['bracelet', 'necklace', 'keyring', 'charm'], bouquet: ['bouquet', 'vase', 'wreath'],
    paint: ['free', 'pixel', 'number', 'graffiti'], fashion: ['design', 'outfit', 'show'], daw: ['song', 'mix', 'cover'],
    rhythm: ['tap', 'dance', 'drum', 'vocal', 'piano', 'metro'],
    cook: ['bento', 'cake', 'cookie', 'pancake', 'crepe', 'takoyaki', 'sandwich', 'choco', 'ginger', 'rice'],
    cafe: ['latte', 'icecream', 'shaved', 'cotton', 'popcorn', 'juice', 'cocoa'],
    work: ['cashier', 'shelf', 'serve', 'files', 'data', 'plan', 'slides', 'mail', 'clean', 'pack'],
    puzzle: ['sudoku', 'blocks', 'match', 'merge'], mystery: ['jigsaw', 'cipher', 'gears', 'mapdiff', 'restore', 'melody', 'maze'],
    arcade: ['claw', 'ring', 'fishtoy', 'toss', 'kart', 'retro', 'capsule'], photo: ['shoot', 'booth', 'itabag', 'journal', 'cover'],
    sensory: ['slime', 'squish', 'water', 'tap', 'brush', 'fidget'], garden: ['pot', 'bonsai', 'sand', 'kite'],
    stage: ['lines', 'audition', 'light', 'runway'], tech: ['code', 'debug', 'pc', 'robot', 'map'],
    board: ['dice', 'gomoku', 'cards', 'soup'], pet: ['play', 'groom', 'bath', 'hatch']
  };

  // ================= 小工具 =================
  function cp(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function isInt(v) { return typeof v === 'number' && isFinite(v) && Math.round(v) === v; }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function UI() { return G.NeonUI; }
  var PROBLEMS = [];
  function warn() { try { console.warn.apply(console, ['[新霓市世界]'].concat([].slice.call(arguments))); } catch (e) {} }
  // 登記資料時發現的問題：印出來，也留一份給測試看（W.problems）
  function problem(msg) { PROBLEMS.push(msg); if (PROBLEMS.length > 400) PROBLEMS.shift(); warn(msg); }
  // FNV-1a 雜湊 + mulberry32：同一個種子每次得到同一串數字（重新整理不會重骰）
  function hash(str) { var h = 2166136261; str = String(str); for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { var a = (typeof seed === 'number' ? seed : hash(seed)) >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function hm(min) { var m = Math.round(Number(min) || 0); if (m === 1440) return '24:00'; m = ((m % 1440) + 1440) % 1440; var h = Math.floor(m / 60), r = m % 60; return (h < 10 ? '0' : '') + h + ':' + (r < 10 ? '0' : '') + r; }
  function nc(n) { var v = Math.round(Number(n) || 0), s = String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); return (v < 0 ? '−' : '') + s + ' NC'; }

  var W = { v: 1, SOON: SOON, H: null, SYS: SYS.slice(), BOOT: BOOT.slice(), PACKS: PACKS, DIST: DIST.slice(), LOCS: LOCS, CODES: CODES, TYPES: TYPES, SPRITES: SPRITES, HOOKS: HOOKS, MINIS: MINIS, MAXLEN: MAXLEN, problems: PROBLEMS };
  W.hash = hash; W.rng = rng; W.hm = hm; W.nc = nc;
  W.T = function (snap) { return snap ? snap.day * 1440 + snap.min : 0; };
  W.pick = function (arr, rnd) { if (!arr || !arr.length) return undefined; var r = (typeof rnd === 'function' ? rnd : Math.random)(); return arr[Math.min(arr.length - 1, Math.floor(r * arr.length))]; };
  W.snap = function () { return W.H ? W.H.snap() : null; };
  W.inCity = function () { var s = W.snap(); return !!s && s.scr === 'city'; };

  // ================= 事件 =================
  var LIS = {};
  W.on = function (evt, fn) { if (typeof fn === 'function') (LIS[evt] = LIS[evt] || []).push(fn); return W; };
  W.off = function (evt, fn) { var a = LIS[evt], i = a ? a.indexOf(fn) : -1; if (i >= 0) a.splice(i, 1); return W; };
  // 同步送出；某一個處理函式出錯不影響別人。'*' 的處理函式會收到全部事件 fn(data, evt)
  W.emit = function (evt, data) {
    var a = (LIS[evt] || []).slice(), b = evt === '*' ? [] : (LIS['*'] || []).slice(), n = 0;
    a.concat(b).forEach(function (fn) { n++; try { fn(data, evt); } catch (e) { warn('事件處理出錯：', evt, e); } });
    return n;
  };

  // ================= 存檔（H.ext／H.setExt 包一層） =================
  var STORES = {}, SID = /^[a-z][a-z0-9.]{1,23}$/;
  // 缺的欄位、型別不對的欄位用空白資料補上（舊存檔或壞掉的資料不會讓程式出錯）；只看最上層
  function fill(x, b) {
    Object.keys(b).forEach(function (k) {
      var bv = b[k], xv = x[k];
      if (xv === undefined) { x[k] = bv; return; }
      if (bv === null || bv === undefined) return;
      var tb = Array.isArray(bv) ? 'array' : typeof bv, tx = xv === null ? 'null' : Array.isArray(xv) ? 'array' : typeof xv;
      if (tb !== tx) x[k] = bv;
    });
    return x;
  }
  W.store = function (id, blankFn) {
    id = String(id || '');
    if (!SID.test(id)) throw new Error('NeonWorld.store：id 不合規則（' + id + '）');
    var st = STORES[id];
    if (st) { if (typeof blankFn === 'function' && !st._blank) st._blank = blankFn; return st; }
    st = {
      id: id, _blank: typeof blankFn === 'function' ? blankFn : null, _c: null,
      blank: function () { var b = st._blank ? st._blank() : {}; return isObj(b) ? b : {}; },
      // 回傳可以直接改的物件；第一次從 H.ext(id) 讀，沒有或壞掉就用空白資料
      get: function () {
        if (st._c) return st._c;
        var x = null; try { x = W.H ? W.H.ext(id) : null; } catch (e) { x = null; }
        st._c = isObj(x) ? fill(x, st.blank()) : st.blank();
        return st._c;
      },
      // 實際要寫進存檔的內容（地區 store 會先修剪）
      _out: function () { return st.get(); },
      size: function () { try { return JSON.stringify(st._out()).length; } catch (e) { return Infinity; } },
      // 寫回存檔；太大就拒絕（回傳 false、印警告），不會默默丟資料
      save: function () {
        if (!W.H) return false;
        var out = st._out(), s;
        try { s = JSON.stringify(out); } catch (e) { warn('存檔資料不能序列化，沒有存：' + id, e); return false; }
        if (s.length > MAXLEN) { warn('存檔資料太大，沒有存：' + id + '（' + s.length + ' 字元，上限 ' + MAXLEN + '）'); return false; }
        W.H.setExt(id, out);
        return true;
      },
      reset: function () { st._c = st.blank(); st.save(); return st._c; },
      drop: function () { st._c = null; }
    };
    STORES[id] = st;
    return st;
  };
  function clearCaches() { Object.keys(STORES).forEach(function (k) { STORES[k]._c = null; }); areaN = {}; }

  // ================= 日曆（遊戲內日期） =================
  // 第 1 天＝市民元年 4 月 7 日星期一；每月天數照一般曆法、2 月固定 28 天（沒有閏年），一年 365 天
  var MLEN = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31], WDN = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  var DAY0 = 96;   // 4 月 7 日是那一年的第 97 天
  function cal(v) {
    var day = Math.max(1, Math.floor(Number(isObj(v) ? v.day : v) || 1));
    var n = day - 1 + DAY0, y = Math.floor(n / 365) + 1, r = n % 365, doy = r + 1, m = 0;
    while (r >= MLEN[m]) { r -= MLEN[m]; m++; }
    var mm = m + 1, d = r + 1, wd = day % 7;
    var season = mm >= 3 && mm <= 5 ? 'spring' : mm >= 6 && mm <= 8 ? 'summer' : mm >= 9 && mm <= 11 ? 'autumn' : 'winter';
    return { day: day, y: y, m: mm, d: d, wd: wd, wdName: WDN[wd], season: season, doy: doy, text: '市民' + (y === 1 ? '元' : y) + '年 ' + mm + '月' + d + '日 ' + WDN[wd] };
  }
  // 反過來：某年某月某日是第幾天（市民元年 4 月 7 日之前會是 0 或負數）
  cal.of = function (y, m, d) { var n = (Math.floor(y) - 1) * 365 + (Math.floor(d) - 1); for (var i = 0; i < Math.floor(m) - 1 && i < 12; i++) n += MLEN[i]; return n - DAY0 + 1; };
  cal.MLEN = MLEN.slice(); cal.WD = WDN.slice();
  W.cal = cal;

  // ================= 錢、數值、帳本 =================
  function wstore() { return W.store('world', function () { return { v: 1, coin: null, led: [] }; }); }
  function ledPush(x, day, min, amt, memo, src, bal) {
    x.led.push({ day: day, hm: hm(min), amt: amt, memo: String(memo || (amt < 0 ? '支出' : '收入')).slice(0, 40), src: String(src || '').slice(0, 24), bal: bal });
    if (x.led.length > LEDMAX) x.led.splice(0, x.led.length - LEDMAX);
  }
  // 本體或別的模組自己改了霓幣（原本的行動、睡醒的進帳、別的模組的 H.apply）：補記一筆「其他收支」，只記一次
  function syncCoin(s, src) {
    if (settling || !s || s.scr !== 'city' || typeof s.coin !== 'number') return;
    var st = wstore(), x = st.get();
    if (typeof x.coin !== 'number') { x.coin = s.coin; st.save(); return; }
    if (x.coin === s.coin) return;
    ledPush(x, s.day, s.min, s.coin - x.coin, '其他收支', src || 'host', s.coin);
    x.coin = s.coin; st.save();
  }
  // 自己結算的時候，本體發來的 'apply' 通知先收著，等帳本記好再轉給各系統（系統看到的帳本一定是記好的）
  var settling = 0, releasing = 0, HELD = [];
  function hApply(fx, src) { settling++; try { return W.H.apply(fx, src); } finally { settling--; } }
  function release() {
    if (settling || releasing || !HELD.length) return;
    releasing = 1;
    try { HELD.splice(0).forEach(function (d) { forward('apply', W.snap(), d); }); } finally { releasing = 0; HELD.length = 0; }
  }
  function bad(err) { return { ok: false, err: err || '沒有成功' }; }
  function settle(fx0, memo, src, dry) {
    var H = W.H; if (!H) return bad('還沒進城');
    var fx = isObj(fx0) ? cp(fx0) : {}, c = fx.coin, big = isInt(c) && Math.abs(c) > LIM, s, r, i;
    src = String(src || 'world');
    // 技能經驗的修正值（世界模式、天賦、裝備…）：乘上 W.mod('xp')，不超過本體單次上限
    if (isObj(fx.skill) && W.mods && W.mods.length) Object.keys(fx.skill).forEach(function (k) {
      var v = fx.skill[k]; if (isInt(v) && v > 0) fx.skill[k] = Math.max(1, Math.min(60, Math.round(v * W.mod('xp', { skill: k }))));
    });
    if (!big) {
      if (dry) { r = H.check(fx); return r && r.ok ? { ok: true, err: '' } : bad(r && r.err); }
      s = H.snap(); if (!s || s.scr !== 'city') return bad('還沒進城');
      syncCoin(s);
      r = hApply(fx, src); if (!r || !r.ok) return bad(r && r.err);
      done(s, fx, isInt(c) ? c : 0, memo, src);
      release();
      return { ok: true, err: '' };
    }
    // 超過單次上限：拆成多次。先確定整筆都付得起、其他變化也合規則，才開始動
    if (Math.abs(c) > MAXSUM) return bad('金額太大了');
    s = H.snap(); if (!s) return bad('還沒進城');
    if (c < 0 && s.coin + c < 0) return bad('霓幣不夠');
    var sign = c < 0 ? -1 : 1, left = Math.abs(c), parts = [];
    while (left > 0) { var d = Math.min(LIM, left); parts.push(sign * d); left -= d; }
    var last = cp(fx); last.coin = parts[parts.length - 1];
    r = H.check(last); if (!r || !r.ok) return bad(r && r.err);
    if (dry) return { ok: true, err: '' };
    if (s.scr !== 'city') return bad('還沒進城');
    syncCoin(s);
    var paid = [];
    // 中途失敗：把已經動過的幾筆原樣退回去（整筆不生效）
    function undo() { paid.forEach(function (p) { hApply({ coin: -p }, src + ':undo'); }); release(); }
    for (i = 0; i < parts.length - 1; i++) { r = hApply({ coin: parts[i] }, src); if (!r || !r.ok) { undo(); return bad(r && r.err); } paid.push(parts[i]); }
    r = hApply(last, src); if (!r || !r.ok) { undo(); return bad(r && r.err); }
    done(s, fx, c, memo, src);
    release();
    return { ok: true, err: '' };
  }
  // 結算成功之後：記帳本、發事件（s 是結算前的快照）
  function done(s, fx, c, memo, src) {
    if (c) {
      var st = wstore(), x = st.get(), bal = s.coin + c;
      ledPush(x, s.day, s.min + (isInt(fx.min) ? fx.min : 0), c, memo, src, bal);
      x.coin = bal; st.save();
      W.emit(c < 0 ? 'spend' : 'earn', { amount: Math.abs(c), memo: String(memo || ''), src: src, bal: bal });
    }
  }
  W.apply = function (fx, memo, src) { return settle(fx, memo, src, false); };
  W.can = function (fx) { return settle(fx, '', '', true); };
  function money(sign, amount, memo, extraFx, src) {
    if (!isInt(amount) || amount < 0) return bad('金額不對');
    var fx = isObj(extraFx) ? cp(extraFx) : {};
    fx.coin = (isInt(fx.coin) ? fx.coin : 0) + sign * amount;
    if (!fx.coin) delete fx.coin;
    return settle(fx, memo, src, false);
  }
  W.pay = function (amount, memo, extraFx, src) { return money(-1, amount, memo, extraFx, src); };
  W.earn = function (amount, memo, extraFx, src) { return money(1, amount, memo, extraFx, src); };
  // 最近 200 筆，新的在前
  W.ledger = function () {
    var s = W.snap(); if (s && s.scr === 'city') syncCoin(s);
    return cp(wstore().get().led).reverse();
  };

  // ================= UI 掛點 =================
  var HK = {};
  // 交給掛點的 ctx：沒給 snap 就補目前的快照，沒給 done 就補一個空函式（掛點可以放心呼叫 ctx.done(true)）
  function hctx(ctx) { ctx = isObj(ctx) ? ctx : {}; if (!ctx.snap) ctx.snap = W.snap(); if (typeof ctx.done !== 'function') ctx.done = function () {}; return ctx; }
  W.ui = {
    reg: function (name, fn) {
      name = String(name || '');
      if (!name || typeof fn !== 'function') return false;
      if (HK[name]) { problem('UI 掛點重複登記（保留先登記的）：' + name); return false; }
      HK[name] = fn; return true;
    },
    unreg: function (name) { delete HK[name]; },
    has: function (name) { return typeof HK[name] === 'function'; },
    list: function () { return Object.keys(HK); },
    // 開系統畫面；回傳有沒有開成功（掛點不存在或出錯就是 false，呼叫端要顯示「開發中」）
    open: function (name, ctx) {
      if (!W.ui.has(name)) return false;
      try { HK[name](hctx(ctx)); return true; } catch (e) { warn('UI 掛點出錯：', name, e); return false; }
    },
    // 掛點當函式用（問資料）；不存在或出錯回傳 undefined
    call: function (name, ctx) {
      if (!W.ui.has(name)) return undefined;
      try { return HK[name](hctx(ctx)); } catch (e) { warn('UI 掛點出錯：', name, e); return undefined; }
    }
  };

  // ================= 系統 =================
  var SYSL = [], SYSID = {};
  function initSys(def) {
    if (def._init || !W.H) return; def._init = 1;
    if (typeof def.init === 'function') try { def.init(W, W.H); } catch (e) { warn('系統啟動失敗：', def.id, e); }
  }
  W.sys = function (def) {
    if (!def || typeof def.id !== 'string' || !def.id) { problem('W.sys：缺少 id'); return false; }
    if (SYSID[def.id]) { problem('W.sys：系統重複登記（忽略後來的）：' + def.id); return false; }
    SYSID[def.id] = def; SYSL.push(def);
    if (isObj(def.ui)) Object.keys(def.ui).forEach(function (k) { if (typeof def.ui[k] === 'function') W.ui.reg(k, function (ctx) { return def.ui[k](ctx); }); });
    initSys(def);
    return true;
  };
  W.sysList = function () { return SYSL.map(function (d) { return d.id; }); };

  // ================= 載入器 =================
  var LOADS = {};
  function inject(path) {
    return new Promise(function (ok, no) {
      if (!HAS_DOC) { no(new Error('這個環境不能載入檔案：' + path)); return; }
      var s = document.createElement('script'); s.src = BASE + path; s.async = false;   // async=false：同時下載、照插入順序執行
      s.onload = function () { ok(true); };
      s.onerror = function () { try { s.remove(); } catch (e) {} no(new Error('載不到檔案：' + path)); };
      (document.head || document.documentElement).appendChild(s);
    });
  }
  // 載 os/neon/ 底下的腳本；同一個路徑只載一次（失敗也只試一次）。檔案不存在就 reject，不會變成全域錯誤
  W.load = function (path) {
    path = String(path || '');
    if (LOADS[path]) return LOADS[path];
    var p;
    if (!/^[a-z0-9][a-z0-9_\-\/.]*\.js$/i.test(path) || path.indexOf('..') >= 0) p = Promise.reject(new Error('檔名不對：' + path));
    else if (typeof CFG.load === 'function') {
      p = new Promise(function (ok, no) {
        var r; try { r = CFG.load(path); } catch (e) { no(e); return; }
        Promise.resolve(r).then(function (v) { if (v === false) no(new Error('載不到檔案：' + path)); else ok(true); }, no);
      });
    } else p = inject(path);
    p.then(null, function () {});
    LOADS[path] = p;
    return p;
  };
  function tryLoad(path) { return W.load(path).then(function () { return true; }, function () { return false; }); }

  var booting = null, booted = false, READY = [], QUEUE = [];
  W.bootInfo = { ok: [], missing: [] };
  function bootList() { return CFG.boot === false ? [] : Array.isArray(CFG.boot) ? CFG.boot.slice() : BOOT.slice(); }
  function finishBoot(list, res) {
    if (booted) return;
    booted = true;
    list.forEach(function (f, i) { (res[i] ? W.bootInfo.ok : W.bootInfo.missing).push(f); });
    READY.splice(0).forEach(function (fn) { try { fn(W); } catch (e) { warn('ready 的函式出錯：', e); } });
    // 載入期間收到的 life／load／day 在這裡補送一次（系統一定是全部載完才收到本體事件）
    var q = QUEUE.splice(0), s = W.snap();
    if (s && s.scr === 'city') {
      q.forEach(function (e) { forward(e[0], W.snap() || s, e[1]); });
      if (!q.length) { syncCoin(s); loadHere(s); }
    }
    refresh();
  }
  // 本體準備好就開始載（標題畫面也會載：標題的「存檔與設定」要用到 start.saves）
  function boot() {
    if (booting) return booting;
    var list = bootList();
    if (!list.length) { booting = Promise.resolve(true); finishBoot(list, []); return booting; }
    booting = Promise.all(list.map(tryLoad)).then(function (res) { finishBoot(list, res); return true; });
    return booting;
  }
  function refresh() { if (W.H && typeof W.H.refresh === 'function') try { W.H.refresh(); } catch (e) {} }
  // 本體準備好、lib／venue／kit／sys 都載完後呼叫 fn(W)；已經好了就立刻呼叫。也回傳 Promise
  W.ready = function (fn) {
    if (booted) { if (typeof fn === 'function') try { fn(W); } catch (e) { warn('ready 的函式出錯：', e); } return Promise.resolve(W); }
    var p = new Promise(function (ok) { READY.push(function () { try { if (typeof fn === 'function') fn(W); } catch (e) { warn('ready 的函式出錯：', e); } ok(W); }); });
    if (!booting && W.H) boot();
    return p;
  };
  W.isReady = function () { return booted; };

  // ================= 場所登記 =================
  var PACKED = {}, VEN = {}, VLIST = [], OBJ = {}, TXT = {}, HND = {}, REGV = 0, areaN = {};
  HKINDS.forEach(function (k) { HND[k] = {}; });
  function nearOk(n) { if (n === '*' || n === HOME) return true; for (var i = 0; i < DIST.length; i++) if (LOCS[DIST[i]].indexOf(n) >= 0) return true; return false; }
  function checkAct(tag, a) {
    if (!isObj(a)) { problem(tag + ' 有一個動作不是物件'); return; }
    if (!a.id) problem(tag + ' 有動作缺少 id');
    if (!a.label && !a.lab) problem(tag + ':' + (a.id || '?') + ' 缺少 label');
    if (a.ui != null && HOOKS.indexOf(a.ui) < 0) problem(tag + ':' + a.id + ' 用了表上沒有的 UI 掛點：' + a.ui);
    if (a.mini != null) {
      if (!has(MINIS, a.mini)) problem(tag + ':' + a.id + ' 用了表上沒有的小遊戲：' + a.mini);
      else if (a.arg && a.arg.mode != null && MINIS[a.mini].length && MINIS[a.mini].indexOf(a.arg.mode) < 0) problem(tag + ':' + a.id + ' 小遊戲 ' + a.mini + ' 沒有這個模式：' + a.arg.mode);
    }
  }
  function regObj(pid, v, o, roomKeys) {
    var tag = '資料包 ' + pid + ' 的 ' + v.id;
    if (!isObj(o) || !o.code || !o.name) { problem(tag + ' 有物件缺少 code 或 name'); return false; }
    var code = String(o.code); tag += ' ' + code;
    if (!/^[A-Z]{2}(-[A-Z]{2,3})?-\d{3}$/.test(code)) problem(tag + ' 代號格式不對（區碼-場所碼-三位數）');
    else if (!has(CODES, code.slice(0, 2))) problem(tag + ' 用了不認得的區碼');
    if (OBJ[code]) { problem(tag + ' 代號重複（已經在 ' + OBJ[code].v + '，這一個不登記）'); return false; }
    if (o.type != null && TYPES.indexOf(o.type) < 0) problem(tag + ' 不認得的 type：' + o.type);
    if (o.sprite != null && SPRITES.indexOf(o.sprite) < 0) problem(tag + ' 不認得的 sprite：' + o.sprite);
    if (o.room != null && roomKeys.length && roomKeys.indexOf(o.room) < 0) problem(tag + ' 的 room 不在場所的 rooms 裡：' + o.room);
    if (!Array.isArray(o.actions) || !o.actions.length) { problem(tag + ' 沒有任何動作'); if (!Array.isArray(o.actions)) o.actions = []; }
    var seen = {};
    o.actions.forEach(function (a) { checkAct(tag, a); if (a && a.id) { if (seen[a.id]) problem(tag + ' 動作 id 重複：' + a.id); seen[a.id] = 1; } });
    o.v = v.id;
    OBJ[code] = o;
    return true;
  }
  function regVenue(pid, v) {
    var tag = '資料包 ' + pid;
    if (!isObj(v) || !v.id || !v.name) { problem(tag + ' 有場所缺少 id 或 name'); return false; }
    tag += ' 的 ' + v.id;
    if (VEN[v.id]) { problem(tag + ' 場所 id 重複（這一個不登記）'); return false; }
    if (v.dist !== '*' && DIST.indexOf(v.dist) < 0) { problem(tag + ' 不認得的 dist：' + v.dist + '（這一個不登記）'); return false; }
    if (!Array.isArray(v.near) || !v.near.length) { problem(tag + ' 缺少 near（玩家在哪個地點看得到）'); v.near = Array.isArray(v.near) ? v.near : []; }
    v.near.forEach(function (n) {
      if (!nearOk(n)) problem(tag + ' 的 near 不是本體地點：' + n);
      else if (v.dist !== '*' && n !== '*' && n !== HOME && LOCS[v.dist].indexOf(n) < 0) problem(tag + ' 的 near「' + n + '」不在 ' + v.dist + ' 區');
    });
    if (v.only != null) { if (!Array.isArray(v.only)) { problem(tag + ' 的 only 要是陣列'); delete v.only; } else v.only.forEach(function (d) { if (DIST.indexOf(d) < 0) problem(tag + ' 的 only 不認得的區：' + d); }); }
    if (v.hours != null && !(Array.isArray(v.hours) && v.hours.length === 2 && isFinite(v.hours[0]) && isFinite(v.hours[1]))) problem(tag + ' 的 hours 要寫成 [開, 關]');
    var roomKeys = [];
    if (v.rooms != null) { if (!Array.isArray(v.rooms)) { problem(tag + ' 的 rooms 要是陣列'); delete v.rooms; } else v.rooms.forEach(function (r) { if (Array.isArray(r) && r[0]) roomKeys.push(r[0]); else problem(tag + ' 的 rooms 每一項要寫成 [鍵, 名稱]'); }); }
    if (!Array.isArray(v.objs)) { problem(tag + ' 沒有 objs'); v.objs = []; }
    v.objs = v.objs.filter(function (o) { return regObj(pid, v, o, roomKeys); });
    (Array.isArray(v.jobs) ? v.jobs : []).forEach(function (j) {
      (j && Array.isArray(j.tasks) ? j.tasks : []).forEach(function (t) { if (!Array.isArray(t) || !has(MINIS, t[0]) || (MINIS[t[0]].length && MINIS[t[0]].indexOf(t[1]) < 0)) problem(tag + ' 的工作 ' + (j.id || '?') + ' 用了表上沒有的小遊戲／模式：' + t); });
    });
    v.pack = pid;
    VEN[v.id] = v; VLIST.push(v);
    return true;
  }
  // 資料包登記：物品進 NeonCatalog、閱讀內容、處理函式、場所與物件
  W.pack = function (packId, def) {
    packId = String(packId || '');
    if (!packId || !isObj(def)) { problem('W.pack：缺少資料包名稱或內容'); return false; }
    if (PACKED[packId]) { problem('資料包重複登記（忽略後來的）：' + packId); return false; }
    PACKED[packId] = 1;
    var C = G.NeonCatalog, ids = [];
    if (isObj(def.items)) Object.keys(def.items).forEach(function (id) {
      var it = def.items[id] || {};
      if (!C) { problem('資料包 ' + packId + '：物品目錄還沒載入，沒辦法登記 ' + id); return; }
      if (C.get(id)) { problem('資料包 ' + packId + '：物品代號重複（保留原本的）：' + id); return; }
      // 資料包的 { n, cat, p, keep, use, desc } 跟 NeonCatalog.add 的欄位一樣，直接交給它
      if (!C.add(id, { n: it.n, cat: it.cat, p: it.p, keep: it.keep, use: it.use || null, desc: it.desc })) problem('資料包 ' + packId + '：物品登記失敗（代號要「區碼.名稱」、要有 n）：' + id);
    });
    if (isObj(def.txt)) Object.keys(def.txt).forEach(function (k) { if (has(TXT, k)) problem('資料包 ' + packId + '：閱讀內容的鍵重複（保留原本的）：' + k); else TXT[k] = String(def.txt[k]); });
    if (isObj(def.handlers)) Object.keys(def.handlers).forEach(function (kind) {
      if (HKINDS.indexOf(kind) < 0) { problem('資料包 ' + packId + '：不認得的處理函式種類：' + kind); return; }
      var hs = def.handlers[kind]; if (!isObj(hs)) return;
      Object.keys(hs).forEach(function (n) { if (typeof hs[n] !== 'function') return; if (HND[kind][n]) problem('資料包 ' + packId + '：處理函式重複（保留原本的）：' + kind + '.' + n); else HND[kind][n] = hs[n]; });
    });
    (Array.isArray(def.venues) ? def.venues : []).forEach(function (v) { if (regVenue(packId, v)) ids.push(v.id); });
    REGV++; areaN = {};
    W.emit('pack', { id: packId, venues: ids });
    return true;
  };
  W.packs = function () { return Object.keys(PACKED); };
  W.venue = function (id) { return VEN[id] || null; };
  W.obj = function (code) { return OBJ[code] || null; };
  W.txt = function (key) { return has(TXT, key) ? TXT[key] : ''; };
  W.handler = function (kind, name) { return (HND[kind] && HND[kind][name]) || null; };
  function vmatch(v, f) {
    if (f.dist != null) { if (v.dist === '*') { if (v.only && v.only.indexOf(f.dist) < 0) return false; } else if (v.dist !== f.dist) return false; }
    if (f.near != null && v.near.indexOf(f.near) < 0 && v.near.indexOf('*') < 0) return false;
    if (f.cat != null && v.cat !== f.cat) return false;
    return true;
  }
  // 已載入的場所；filter：{ dist, near, cat }（都可以省略）
  W.venues = function (filter) { var f = isObj(filter) ? filter : {}; return VLIST.filter(function (v) { return vmatch(v, f); }); };
  // 玩家現在站的地方看得到的場所
  W.here = function (snap) { var s = snap || W.snap(); if (!s || s.scr !== 'city' || s.virt || !s.locName) return []; return W.venues({ dist: s.dist, near: s.locName }); };
  function hereCount(s) { var k = s.dist + '|' + s.locName; if (areaN[k] == null) areaN[k] = W.here(s).length; return areaN[k]; }
  // 盤點（回報數量用）：真的有行為的物件數，和由款式參數產生的外觀變體數
  W.census = function () {
    var o = { packs: Object.keys(PACKED).length, venues: VLIST.length, objs: 0, acts: 0, variants: 0 };
    Object.keys(OBJ).forEach(function (c) { var x = OBJ[c]; o.objs++; o.acts += x.actions.length; if (isObj(x.vars)) Object.keys(x.vars).forEach(function (k) { if (Array.isArray(x.vars[k])) o.variants += x.vars[k].length; }); });
    return o;
  };
  var DLOAD = {};
  // 載某一區的資料包（'*'＝到處都有的）；檔案不存在就略過。回傳實際載到的檔名
  W.loadDist = function (dist) {
    var k = dist === 'any' ? '*' : String(dist || '');
    if (!has(PACKS, k)) return Promise.resolve([]);
    if (DLOAD[k]) return DLOAD[k];
    DLOAD[k] = Promise.all(PACKS[k].map(function (f) { return tryLoad(f).then(function (ok) { return ok ? f : null; }); })).then(function (a) {
      a = a.filter(Boolean);
      W.emit('packs', { dist: k, files: a });
      refresh();
      return a;
    });
    return DLOAD[k];
  };
  W.loadAll = function () { return Promise.all(Object.keys(PACKS).map(W.loadDist)).then(function (a) { return [].concat.apply([], a); }); };
  // 進城／抵達／讀檔時：載到處都有的包、這一區的包，還有背包裡東西所屬那一區的包（名稱才顯示得出來）
  function loadHere(s) {
    if (!s || s.scr !== 'city') return;
    W.loadDist('*'); W.loadDist(s.dist);
    var C = G.NeonCatalog;
    if (C && isObj(s.inv)) Object.keys(s.inv).forEach(function (id) { if (C.get(id)) return; var p = id.split('.')[0]; if (DIST.indexOf(p) >= 0) W.loadDist(p); });
  }

  // ================= 物件狀態（每區一個 store） =================
  // 形狀：{ v: 1, st: { 物件代號: { 自訂狀態 } }, cd: { '代號:動作': 可以再做的絕對分鐘 }, cap: { '代號:動作': [第幾天, 今天做了幾次] },
  //         seen: { 場所 id: 1 }, tk: { 場所 id 或自訂鍵: 第幾天（或任何小資料） } }
  // 存檔時自動修剪：過期的 cd、不是今天的 cap、跟初始值一樣的 st 不寫進存檔（記憶體裡的物件不動）
  function wblank() { return { v: 1, st: {}, cd: {}, cap: {}, seen: {}, tk: {} }; }
  function wid(key) {
    key = String(key == null ? '' : key);
    if (DIST.indexOf(key) >= 0) return 'w.' + key;
    if (key === 'any' || key === '*' || !key) return 'w.any';
    if (/^[A-Z]{2}-/.test(key)) { var d = CODES[key.slice(0, 2)]; return 'w.' + (d && d !== 'any' ? d : 'any'); }
    var v = VEN[key], dk = v ? v.dist : key.split('.')[0];
    return 'w.' + (DIST.indexOf(dk) >= 0 ? dk : 'any');
  }
  function defaults(o) {
    var d = isObj(o.st) ? cp(o.st) : {};
    if (isObj(o.vars)) Object.keys(o.vars).forEach(function (k) { var a = o.vars[k]; if (d[k] === undefined && Array.isArray(a) && a.length && Array.isArray(a[0])) d[k] = a[0][0]; });
    return d;
  }
  function same(a, b) { var ka = Object.keys(a), kb = Object.keys(b); if (ka.length !== kb.length) return false; for (var i = 0; i < ka.length; i++) if (!has(b, ka[i]) || JSON.stringify(a[ka[i]]) !== JSON.stringify(b[ka[i]])) return false; return true; }
  function wprune(x) {
    var s = W.snap(), out = { v: 1, st: {}, cd: {}, cap: {}, seen: isObj(x.seen) ? x.seen : {}, tk: isObj(x.tk) ? x.tk : {} }, T = s ? W.T(s) : 0, day = s ? s.day : 0;
    Object.keys(x).forEach(function (k) { if (!has(out, k)) out[k] = x[k]; });
    Object.keys(x.st || {}).forEach(function (c) { var v = x.st[c], o = OBJ[c]; if (!isObj(v)) return; if (o ? same(v, defaults(o)) : !Object.keys(v).length) return; out.st[c] = v; });
    Object.keys(x.cd || {}).forEach(function (k) { if (!s || x.cd[k] > T) out.cd[k] = x.cd[k]; });
    Object.keys(x.cap || {}).forEach(function (k) { var u = x.cap[k]; if (Array.isArray(u) && (!s || u[0] === day)) out.cap[k] = u; });
    return out;
  }
  // 這個地區（或這個物件代號／場所 id 所屬地區）的 store：{ get(), save(), reset() }
  W.wst = function (distOrCode) {
    var st = W.store(wid(distOrCode), wblank);
    if (!st._w) { st._w = 1; st._out = function () { return wprune(st.get()); }; }
    return st;
  };
  // 物件的持久狀態（可以直接改，改完呼叫 W.stSave(code)）；第一次會用物件的 st 初始值和 vars 的第一個選項補齊
  W.st = function (code) {
    code = String(code || '');
    var x = W.wst(code).get(), o = OBJ[code], d = o ? defaults(o) : {}, s = x.st[code];
    if (!isObj(s)) { x.st[code] = d; return d; }
    Object.keys(d).forEach(function (k) { if (s[k] === undefined) s[k] = d[k]; });
    return s;
  };
  W.stSave = function (code) { return W.wst(code).save(); };

  // ================= 身分與門禁 =================
  W.roles = [];   // fn(venueId, snap) → 'owner' | 'staff' | null
  W.role = function (venueId, snap) {
    var s = snap || W.snap(), best = 0;
    W.roles.forEach(function (fn) { try { var r = fn(venueId, s); if (r === 'owner') best = 2; else if (r === 'staff' && best < 1) best = 1; } catch (e) { warn('身分判斷出錯：', e); } });
    return best === 2 ? 'owner' : best === 1 ? 'staff' : 'visitor';
  };
  W.gates = [];   // fn(venue, roomKey, snap) → '' 或 不能進的原因
  W.gate = function (venue, roomKey, snap) {
    var s = snap || W.snap(), v = typeof venue === 'string' ? VEN[venue] : venue, why = '';
    W.gates.some(function (fn) { try { var r = fn(v, roomKey, s); if (r && typeof r === 'string') { why = r; return true; } } catch (e) { warn('門禁判斷出錯：', e); } return false; });
    return why;
  };

  // ================= 修正值與場景擴充（world-systems.md §1） =================
  W.mods = [];    // fn(key, ctx) → 數字 或 null；key：price sell wage rent xp crowd sector fans
  W.mod = function (key, ctx) {
    var m = 1; ctx = ctx || {};
    W.mods.forEach(function (fn) { try { var r = fn(key, ctx); if (typeof r === 'number' && isFinite(r) && r > 0) m *= r; } catch (e) { warn('修正值出錯：', e); } });
    return Math.max(0.25, Math.min(4, m));
  };
  W.decor = [];   // fn(venueId, roomKey, snap) → [{ code, name, art, sprite, size, tone, rot, x, y, card, move }]
  W.decorOf = function (venueId, roomKey, snap) {
    var s = snap || W.snap(), out = [], seen = {};
    W.decor.forEach(function (fn) {
      try { (fn(venueId, roomKey, s) || []).forEach(function (o) { if (isObj(o) && typeof o.code === 'string' && o.code && !seen[o.code]) { seen[o.code] = 1; out.push(o); } }); } catch (e) { warn('場景擴充出錯：', e); }
    });
    return out;
  };

  // ================= 畫面入口 =================
  // 還沒做好的東西：開一張寫明「開發中」的說明，不做任何事
  function soon(title, text) {
    var N = UI();
    if (!N) { if (W.H) W.H.toast(title + '：' + SOON); return null; }
    var h = N.open({ kick: 'NEON CITY', title: title, sub: SOON });
    h.el.setAttribute('data-nw', 'soon');
    h.body.appendChild(N.p(text || '這個功能還在開發中。'));
    h.body.appendChild(N.note('現在按了不會有任何改變，做好之後會直接出現在這裡。'));
    return h;
  }
  W.soon = soon;
  var areaBusy = null;
  // 這一帶的場所清單（交給 NeonVenue）；會先把這一區的資料包載好
  W.openArea = function () {
    if (areaBusy) return areaBusy;
    areaBusy = W.ready().then(function () {
      var s = W.snap();
      return Promise.all([W.loadDist('*'), s ? W.loadDist(s.dist) : null]);
    }).then(function () {
      areaBusy = null;
      var V = G.NeonVenue;
      if (V && typeof V.area === 'function') return V.area();
      return soon('探索這一帶', '這一帶的場所畫面還在開發中。');
    }, function (e) { areaBusy = null; warn('開不了這一帶：', e); return null; });
    return areaBusy;
  };
  // 進某個場所（交給 NeonVenue）
  W.open = function (venueId, opt) {
    venueId = String(venueId || '');
    return W.ready().then(function () {
      if (VEN[venueId]) return null;
      var p = venueId.split('.')[0];
      return Promise.all([W.loadDist('*'), has(PACKS, p) ? W.loadDist(p) : null]);
    }).then(function () {
      var V = G.NeonVenue;
      if (V && typeof V.open === 'function') return V.open(venueId, opt);
      return soon(VEN[venueId] ? VEN[venueId].name : '場所', '場所畫面還在開發中。');
    }, function (e) { warn('開不了場所：', venueId, e); return null; });
  };
  function openPhone() {
    return W.ready().then(function () {
      var P = G.NeonPhone;
      if (P && typeof P.open === 'function') return P.open();
      if (W.ui.open('phone.open', {})) return true;
      return soon('手機', '手機還在開發中，之後會有桌面、通知和各種 App。');
    }).then(null, function (e) { warn('開不了手機：', e); return null; });
  }
  function openHook(title, name, text) {
    return W.ready().then(function () {
      var N = UI(); if (N) N.closeAll();
      if (W.ui.open(name, {})) return true;
      soon(title, text); return false;
    });
  }
  function openLib() {
    return W.ready().then(function () {
      var N = UI(), L = G.NeonLib; if (N) N.closeAll();
      if (L && typeof L.open === 'function') return L.open();
      return soon('收藏與紀錄', '圖鑑、作品、人生紀錄和相簿還在開發中。');
    });
  }

  // ================= 本體模組 world =================
  function forward(type, snap, data) {
    syncCoin(snap, type === 'apply' && data && data.src ? String(data.src).slice(0, 24) : '');
    if (type === 'life' || type === 'load' || type === 'arrive') loadHere(snap);
    SYSL.forEach(function (d) { if (typeof d.on === 'function') try { d.on(type, snap, data); } catch (e) { warn('系統出錯：', d.id, type, e); } });
    W.emit(type, { snap: snap, data: data });
  }
  var M = {
    id: 'world',
    init: function (H) {
      W.H = H; M.H = H;
      clearCaches();
      SYSL.forEach(initSys);
      boot();
    },
    // 本體事件原樣轉給各系統和 W.on 的聽眾；永遠回傳 false（不搶事件）
    on: function (type, snap, data) {
      try {
        if (type === 'life' || type === 'load') clearCaches();
        if (!snap || snap.scr !== 'city') return false;
        // 'apply'（一筆結算成功）：自己正在結算就先收著；正在補送的時候又來的（系統在處理時又結算）不再通知，免得繞圈
        if (type === 'apply') { if (releasing) return false; if (settling) { if (booted) HELD.push(data || {}); return false; } }
        if (!booted) {
          if (type === 'life' || type === 'load') QUEUE.length = 0;
          if (type === 'life' || type === 'load' || type === 'day') QUEUE.push([type, data || {}]);
          boot();
          return false;
        }
        forward(type, snap, data || {});
      } catch (e) { warn('處理本體事件出錯：', type, e); }
      return false;
    },
    // 每次重畫都會被呼叫：只讀現成的資料，不做任何改動
    acts: function (snap) {
      if (!snap || snap.scr !== 'city' || snap.virt) return [];
      var n = hereCount(snap), sub1, sub2;
      if (!booted) { sub1 = '準備中…'; sub2 = '準備中…'; }
      else {
        sub1 = !G.NeonVenue ? SOON : n ? n + ' 個地方' : '附近還沒有場所';
        sub2 = (G.NeonPhone && typeof G.NeonPhone.open === 'function') || W.ui.has('phone.open') ? '桌面、通知、設定' : SOON;
      }
      return [
        { k: 'area', n: '探索這一帶', sub: sub1, run: function () { W.openArea(); } },
        { k: 'phone', n: '手機', sub: sub2, run: function () { openPhone(); } }
      ];
    },
    menu: function (snap) {
      if (!snap || snap.scr !== 'city') return [];
      var wiki = W.ui.has('wiki.open'), saves = W.ui.has('start.saves'), lib = !!(G.NeonLib && typeof G.NeonLib.open === 'function');
      return [
        { icon: '📖', n: '城市百科', sub: !booted ? '準備中…' : wiki ? '地區、場所和玩法說明' : SOON, run: function () { openHook('城市百科', 'wiki.open', '城市百科還在開發中。'); } },
        { icon: '💾', n: '存檔與世界設定', sub: !booted ? '準備中…' : saves ? '存檔、匯出和世界模式' : SOON, run: function () { openHook('存檔與世界設定', 'start.saves', '存檔與世界設定還在開發中。目前的進度仍然會自動存在這台裝置上。'); } },
        { icon: '🗂️', n: '收藏與紀錄', sub: !booted ? '準備中…' : lib ? '圖鑑、作品、人生紀錄、相簿' : SOON, run: function () { openLib(); } }
      ];
    }
  };
  W.M = M;

  G.NeonWorld = W;
  (G.NeonMods = G.NeonMods || []).push(M);
  if (G.NeonHost) G.NeonHost.register(M);
})();
