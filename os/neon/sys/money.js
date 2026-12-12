// 新霓市・金融系統（NeonMoney）：錢包帳本、中央銀行、帳單中心、證券交易所、郵局
// 接口：docs/neon-city/world.md 第 6 節、world-systems.md 第 2 節。掛點：
//   wallet.open　bank.atm　bank.counter　bank.loan　bank.bill　bank.biz　stock.board　stock.trade　stock.report　post.send　post.stamp
// 規則：
//   - 霓幣（NC）只在新霓市裡使用，跟任何真實金錢、真實市場都沒有關係，不能兌現。
//   - 身上的霓幣只經過 NeonWorld.pay／earn／apply 變動（一次結算、全有或全無）；銀行存款放在自己的存檔（store 'money'）。
//   - 錢不會憑空出現：活期與定存利息很低而且有上限；貸款要還、利息照日計；股票每天一個價格（代號＋天數的種子），
//     當天買賣同價、要付手續費，除息日股價會扣掉股利，所以長期期望報酬大約是 0 減手續費。
//   - 帳單（房租、水電、學費、貸款分期）由 NeonMoney.bill 統一登記、提醒、扣款；逾期只影響信用分數與之後的貸款額度。
//   - 每天的處理只在遊戲換日（睡醒）時做一次，存著「處理到第幾天」，重複呼叫不會重算。
//   - 檔案最上層不碰 document；畫面都用 NeonUI。
(function () {
  'use strict';
  var G = typeof window !== 'undefined' ? window : globalThis;
  var W = G.NeonWorld;
  if (!W || (G.NeonMoney && G.NeonMoney.v)) return;

  // ================= 小工具 =================
  function isInt(v) { return typeof v === 'number' && isFinite(v) && Math.round(v) === v; }
  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function cl(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function cp(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function yes() { return { ok: true, err: '' }; }
  function no(err) { return { ok: false, err: err || '沒有成功' }; }
  function pad(n, w) { var s = String(n); while (s.length < w) s = '0' + s; return s; }
  function str(v, n) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n); }
  function pct(v, d) { var p = Math.abs(v) * 100; return (v > 0 ? '+' : v < 0 ? '−' : '') + p.toFixed(d == null ? 1 : d) + '%'; }
  function signed(n) { return (n > 0 ? '+' : '') + W.nc(n); }

  var R = {};

  // ================= 規則：錢包（把帳本整理成每日、每月的分類收支） =================
  // 分類：[名稱, 1 收入／-1 支出／0 帳戶之間搬動（不算收支）]
  R.CATS = {
    sal: ['薪資', 1], gig: ['接案與打工', 1], biz: ['營業收入', 1], inv: ['利息與股利', 1], oin: ['其他收入', 1],
    rent: ['房租', -1], util: ['水電', -1], food: ['飲食', -1], tran: ['交通', -1], shop: ['購物', -1], edu: ['教育', -1], fun: ['娛樂', -1],
    fin: ['利息與手續費', -1], bizc: ['營業成本', -1], oout: ['其他支出', -1], x: ['帳戶之間搬動', 0]
  };
  R.CAT_ORDER = ['sal', 'gig', 'biz', 'inv', 'oin', 'rent', 'util', 'food', 'tran', 'shop', 'edu', 'fun', 'fin', 'bizc', 'oout', 'x'];
  var KW_IN = [['sal', /薪|工資|獎金/], ['gig', /接案|稿費|委託|酬勞|打工|小費|報酬|版稅|演出費|獎勵/], ['biz', /營業|銷售|營收|訂單/], ['inv', /股利|利息|配息/]];
  var KW_OUT = [
    ['rent', /房租|租金|押金/], ['util', /水費|電費|水電|瓦斯|網路費|管理費/],
    ['tran', /車資|車票|地鐵|捷運|公車|計程車|單車|渡輪|高鐵|機票|交通|停車|月票/],
    ['edu', /學費|課程|教材|報名|補習|講座|學雜/],
    ['fun', /門票|電影|遊戲|娃娃|扭蛋|演唱會|展覽|樂園|摩天輪|水族館|唱片|周邊|住宿|酒店|旅館|房費/],
    ['shop', /家具|家電|服飾|衣服|外套|鞋|裝修|搬家|日用|文具|飾品|香水|禮物/],
    ['food', /餐|飯|麵|便當|咖啡|茶|飲|食|甜點|蛋糕|冰|奶|料理|吐司|零食|湯|鍋|壽司|果汁/]
  ];
  // 別的系統結算時用的 src 開頭 → 大概是哪一類（對不上關鍵字時才用）
  var SRC_CAT = { career: 'sal', job: 'sal', biz: 'biz', housing: 'rent', home: 'rent', school: 'edu', transit: 'tran', travel: 'fun', trip: 'fun', mall: 'shop', idol: 'gig', studio: 'gig', tech: 'gig', cases: 'gig', pets: 'shop', mini: 'fun', arcade: 'fun' };
  function kw(list, memo) { for (var i = 0; i < list.length; i++) if (list[i][1].test(memo)) return list[i][0]; return ''; }
  // 一筆帳本紀錄算哪一類（不含本系統自己的 'money:'，那些看 R.split）
  R.cat = function (e) {
    var src = String((e && e.src) || ''), memo = String((e && e.memo) || ''), amt = (e && e.amt) || 0, pre = src.split(/[:.]/)[0], c;
    if (src.indexOf('bill:') === 0) { c = src.slice(5); if (R.CATS[c] && c !== 'x') return c; }
    if (pre === 'biz') return amt >= 0 ? 'biz' : 'bizc';
    if (amt >= 0) {
      if (pre === 'career' || pre === 'job') return 'sal';
      c = kw(KW_IN, memo); if (c) return c;
      c = SRC_CAT[pre];
      return c === 'gig' || c === 'sal' ? c : 'oin';
    }
    if (pre === 'school') return 'edu';
    c = kw(KW_OUT, memo); if (c) return c;
    c = SRC_CAT[pre];
    if (c) return R.CATS[c][1] > 0 ? 'oout' : c;
    return memo === '其他收支' ? 'oout' : 'shop';
  };
  // 一筆帳本紀錄拆成 [[分類, 金額], …]。本系統自己的結算把內容寫在 src 裡：
  //   money:x＝帳戶之間搬動；money:x.f12／money:x.i12＝搬動裡含 12 的手續費／利息；money:int money:div＝利息、股利；
  //   money:fee＝手續費；money:post＝郵資；money:stamp＝郵票
  R.split = function (e) {
    var src = String((e && e.src) || ''), amt = (e && e.amt) || 0, m;
    if (!amt) return [];
    if (src.indexOf('money:') !== 0) return [[R.cat(e), amt]];
    if (src === 'money:x') return [['x', amt]];
    m = /^money:x\.[fi](\d+)$/.exec(src);
    if (m) { var f = parseInt(m[1], 10) || 0, out = []; if (f) out.push(['fin', -f]); if (amt + f) out.push(['x', amt + f]); return out; }
    if (src === 'money:int' || src === 'money:div') return [['inv', amt]];
    if (src === 'money:fee') return [['fin', amt]];
    if (src === 'money:post') return [['oout', amt]];
    if (src === 'money:stamp') return [['fun', amt]];
    return [[amt >= 0 ? 'oin' : 'oout', amt]];
  };
  R.sig = function (e) { return [e.day, e.hm, e.amt, e.bal].join('|'); };
  // 帳本（新的在前）裡有幾筆是還沒整理過的。cur＝上次整理到的最新幾筆的記號
  R.fresh = function (led, cur) {
    var k = cur ? cur.length : 0, i, j, ok;
    if (!k) return led.length;
    for (i = 0; i < led.length; i++) {
      ok = true;
      for (j = 0; j < k && i + j < led.length; j++) if (R.sig(led[i + j]) !== cur[j]) { ok = false; break; }
      if (ok) return i;
    }
    return led.length;
  };
  // 月份序號：市民元年 1 月是 1（好比較、好修剪）
  R.mi = function (cal) { return (cal.y - 1) * 12 + cal.m; };
  R.miText = function (mi) { var y = Math.floor((mi - 1) / 12) + 1, m = (mi - 1) % 12 + 1; return '市民' + (y === 1 ? '元' : y) + '年 ' + m + '月'; };
  // 把一筆金額加進彙總：agg.d[天]＝{ 分類: [收, 支] }、agg.m[月份序號] 同樣
  R.aggAdd = function (agg, day, mi, cat, amt) {
    if (!amt || !R.CATS[cat]) return;
    [[agg.d, String(day)], [agg.m, String(mi)]].forEach(function (p) {
      var box = p[0][p[1]] || (p[0][p[1]] = {}), v = box[cat] || (box[cat] = [0, 0]);
      if (amt > 0) v[0] += amt; else v[1] -= amt;
    });
  };
  R.KEEP_D = 40; R.KEEP_M = 14;
  R.aggPrune = function (agg, day, mi) {
    Object.keys(agg.d).forEach(function (k) { if (Number(k) <= day - R.KEEP_D) delete agg.d[k]; });
    Object.keys(agg.m).forEach(function (k) { if (Number(k) <= mi - R.KEEP_M) delete agg.m[k]; });
  };
  // 規格書的月度財務面板：收入、房租、飲食、交通、購物及其他、總支出、結餘
  R.panel = function (box) {
    var o = { income: 0, rent: 0, food: 0, tran: 0, other: 0, out: 0, net: 0, move: 0 };
    Object.keys(box || {}).forEach(function (c) {
      var v = box[c]; if (!Array.isArray(v) || !R.CATS[c]) return;
      if (c === 'x') { o.move += v[0] - v[1]; return; }
      o.income += v[0]; o.out += v[1];
      if (c === 'rent' || c === 'food' || c === 'tran') o[c] += v[1];
    });
    o.other = o.out - o.rent - o.food - o.tran; o.net = o.income - o.out;
    return o;
  };
  // 最近 n 天的工作與營業入帳（貸款額度的依據）：薪資＋接案打工＋（營業收入−營業成本，不低於 0）
  R.income = function (agg, day, n) {
    var sal = 0, biz = 0, bc = 0, d, box;
    for (d = day - n + 1; d <= day; d++) { box = agg.d[String(d)]; if (!box) continue; sal += (box.sal ? box.sal[0] : 0) + (box.gig ? box.gig[0] : 0); biz += box.biz ? box.biz[0] : 0; bc += box.bizc ? box.bizc[1] : 0; }
    return { work: sal, biz: Math.max(0, biz - bc), all: sal + Math.max(0, biz - bc) };
  };
  // 最近 n 天（到 day 為止）的每日數列；第 1 天以前補 0，圖表永遠是 n 根，第一天也不會變成一整片
  R.series = function (agg, day, n, pick) {
    var out = [], d, box;
    for (d = day - n + 1; d <= day; d++) { box = d >= 1 ? agg.d[String(d)] : null; out.push(box ? pick(box) : 0); }
    return out;
  };
  // 預算提醒：回傳這次該提醒到第幾級（0 不提醒、1 用了八成、2 超過）
  R.budgetLevel = function (spent, budget) { if (!(budget > 0)) return 0; return spent >= budget ? 2 : spent >= budget * 0.8 ? 1 : 0; };

  // ================= 規則：銀行 =================
  R.BANK = {
    RATE: 0.012, CAP: 300000,                                    // 活期年利率、計息上限（超過的部分不計息）
    TD: [[30, 0.024], [90, 0.03], [180, 0.036]],                 // 定存：[天數, 年利率]
    TDMIN: 1000, TDMAXN: 5, TDCAP: 500000,
    PHONE: 20000, ATM: 50000, MAXBAL: 50000000, LOGMAX: 50,
    MIN: { open: 10, counter: 5, td: 8, atm: 2, loan: 20, desk: 5, bill: 2, biz: 15 }
  };
  // 活期一天的利息：accMilli 是還沒湊滿 1 NC 的零頭（千分之一 NC）
  R.dayInt = function (bal, accMilli) {
    var add = Math.floor(Math.min(Math.max(0, bal), R.BANK.CAP) * R.BANK.RATE * 1000 / 365), t = (accMilli || 0) + add, whole = Math.floor(t / 1000);
    return { pay: whole, acc: t - whole * 1000 };
  };
  R.tdInt = function (td) { return Math.floor(td.p * td.r / 10000 * td.n / 365); };
  // 提前解約：只照活期利率算實際放的天數
  R.tdEarly = function (td, day) { var held = cl(day - td.d0, 0, td.n); return Math.floor(td.p * R.BANK.RATE * held / 365); };
  R.tdRate = function (days) { for (var i = 0; i < R.BANK.TD.length; i++) if (R.BANK.TD[i][0] === days) return Math.round(R.BANK.TD[i][1] * 10000); return 0; };

  // ---- 信用分數 ----
  R.CR = { MIN: 300, MAX: 850, START: 600, ONTIME: 2, MONTHCAP: 8, INST: 4, CLOSE: 10, LATE1: -12, LATE7: -6, STEPS: 5, DEF: -60, DEFDAYS: 30 };
  R.crLabel = function (s) { return s >= 750 ? '優良' : s >= 650 ? '良好' : s >= 550 ? '普通' : s >= 450 ? '待加強' : '需要重建'; };
  // 額度係數：600 分是 1；低於 400 分不核貸
  R.cf = function (score) { return score < 400 ? 0 : cl((score - 300) / 300, 0.2, 1.8); };
  // 逾期天數 → 應該扣到第幾級（第 1、8、15、22、29 天各一級）
  R.lateSteps = function (days) { return days >= 1 ? Math.min(R.CR.STEPS, 1 + Math.floor((days - 1) / 7)) : 0; };
  R.lateDelta = function (fromStep, toStep) { var d = 0, i; for (i = fromStep; i < toStep; i++) d += i === 0 ? R.CR.LATE1 : R.CR.LATE7; return d; };

  // ---- 貸款 ----
  R.LOANS = {
    life: { n: '生活小額貸款', rate: 0.09, cap: 60000, min: 1000, mult: 3, terms: [3, 6, 12], blurb: '看最近 30 天的工作入帳，額度不高、手續簡單。' },
    home: { n: '安家貸款', rate: 0.055, cap: 200000, min: 10000, terms: [12, 24, 36], blurb: '有簽約的住處才能申請，拿來添購家具、付押金。' },
    biz: { n: '創業貸款', rate: 0.07, cap: 300000, min: 10000, terms: [6, 12, 24], blurb: '登記了自己的店或公司才能申請，拿來進貨與周轉。' }
  };
  R.LOAN_KINDS = ['life', 'home', 'biz'];
  // 年利率（萬分之幾）：信用好少 1%，信用差多 2%
  R.loanRate = function (kind, score) { var L = R.LOANS[kind]; if (!L) return 0; return Math.round((L.rate + (score >= 750 ? -0.01 : score < 500 ? 0.02 : 0)) * 10000); };
  // o：{ open, adult, late, credit, income, job, rent, biz, bizInc }
  R.loanLimit = function (kind, o) {
    var L = R.LOANS[kind], base, cf, max;
    if (!L) return { max: 0, why: '沒有這種貸款' };
    if (!o.open) return { max: 0, why: '要先在中央銀行櫃台開戶' };
    if (!o.adult) return { max: 0, why: '成年市民才能申請貸款' };
    if (o.late) return { max: 0, why: '有逾期還沒繳的帳單，先繳清再申請' };
    cf = R.cf(o.credit);
    if (!cf) return { max: 0, why: '信用分數太低，先準時繳幾期帳單把分數養回來' };
    if (kind === 'life') base = Math.max(3000, (o.income || 0) * L.mult) * (o.job ? 1.2 : 1);
    else if (kind === 'home') { if (!(o.rent > 0)) return { max: 0, why: '要先有簽約的住處（有月租的租約）' }; base = Math.max(o.rent * 6, (o.income || 0) * 6); }
    else { if (!o.biz) return { max: 0, why: '要先登記一間自己的店或公司' }; base = Math.max(20000, (o.bizInc || 0) * 6); }
    max = Math.floor(Math.min(L.cap, base * cf) / 100) * 100;
    return max >= L.min ? { max: max, why: '' } : { max: 0, why: '目前算出來的額度不到最低金額 ' + W.nc(L.min) };
  };
  R.loanNew = function (kind, amt, months, bp, day, seq) { return { k: kind, p0: amt, p: amt, r: bp, n: months, d0: day, nx: day + 30, paid: 0, acc: 0, per: Math.ceil(amt / months), seq: seq }; };
  // 一天的利息（千分之一 NC），照還沒還的本金算
  R.loanAccrue = function (ln) { ln.acc += Math.floor(ln.p * ln.r / 10000 * 1000 / 365); return ln; };
  // 這一期的帳單：本金（最後一期把剩下的全部收完）＋已經累計的利息
  R.loanBill = function (ln) { var last = ln.paid + 1 >= ln.n, prin = last ? ln.p : Math.min(ln.per, ln.p), it = Math.floor(ln.acc / 1000); return { prin: prin, int: it, amt: prin + it }; };
  // 試算：每期本金、第一期利息、總利息（大約）
  R.loanPlan = function (amt, months, bp) {
    var per = Math.ceil(amt / months), left = amt, tot = 0, first = 0, i, it;
    for (i = 0; i < months; i++) { it = Math.floor(left * bp / 10000 * 30 / 365); if (i === 0) first = it; tot += it; left -= Math.min(per, left); }
    return { per: per, firstInt: first, totalInt: tot, first: per + first };
  };

  // ---- 帳單 ----
  R.BILL_MAX = 30; R.PAID_MAX = 40;
  var KEY = /^[a-z0-9][a-z0-9_.:-]{0,39}$/i;
  // 檢查並整理別的系統登記的帳單；不合格回傳 null
  R.billNorm = function (o, day) {
    if (!isObj(o)) return null;
    var key = String(o.key || ''), n = str(o.n, 24), amt = o.amt, due = o.due == null ? day + 7 : o.due, cat = String(o.cat || '');
    if (!KEY.test(key) || !n || !isInt(amt) || amt < 1 || amt > 5000000 || !isInt(due) || due < 1) return null;
    // 企業系統登記的帳單（店面租金、進貨款、薪資）一律算營業成本，不跟個人的房租、水電混在一起
    if (String(o.src || '').split(/[:.]/)[0] === 'biz' && (!R.CATS[cat] || R.CATS[cat][1] >= 0)) cat = 'bizc';
    if (!R.CATS[cat] || cat === 'x' || R.CATS[cat][1] > 0) cat = kw(KW_OUT, n) || SRC_CAT[String(o.src || '').split(/[:.]/)[0]] || 'oout';
    if (!R.CATS[cat] || R.CATS[cat][1] >= 0) cat = 'oout';
    return { key: key, n: n, amt: amt, due: due, src: str(o.src, 16), auto: !!o.auto, cat: cat, lc: 0, rm: 0 };
  };
  R.billLate = function (b, day) { return Math.max(0, day - b.due); };
  R.dueText = function (b, day) { var d = b.due - day; return d > 1 ? d + ' 天後到期' : d === 1 ? '明天到期' : d === 0 ? '今天到期' : '逾期 ' + (-d) + ' 天'; };

  // ================= 規則：證券交易所（虛構市場） =================
  // 類股代號跟新聞系統的世界事件用同一套（finance retail food tech ent media travel transit）
  R.SECTORS = [['finance', '金融'], ['retail', '零售百貨'], ['food', '餐飲'], ['tech', '科技'], ['ent', '娛樂演藝'], ['media', '文創設計'], ['travel', '觀光旅宿'], ['transit', '交通公用']];
  // id 代號、n 名稱、sec 類股、base 第 1 天的價格、vol 每日波動、y 每次配息占股價的比例（每 30 天一次）、dist 主要在哪一區
  R.STOCKS = [
    { id: 'NEON', n: '霓虹企業集團', sec: 'finance', base: 1600, vol: 0.012, y: 0.006, dist: 'core', blurb: '總部在霓虹中心的綜合集團，辦公大樓、商場和顧問服務都有。' },
    { id: 'NCB', n: '中央銀行控股', sec: 'finance', base: 980, vol: 0.008, y: 0.008, dist: 'core', blurb: '經營存款、貸款和支付，全城的 ATM 都是它的。走得慢、配息穩。' },
    { id: 'HGM', n: '虹光百貨', sec: 'retail', base: 720, vol: 0.013, y: 0.005, dist: 'core', blurb: '七層樓的大型百貨，節慶檔期和週年慶是一年的重頭戲。' },
    { id: 'OLM', n: '舊巷市集合作社', sec: 'retail', base: 320, vol: 0.011, y: 0.007, dist: 'alley', blurb: '夜市攤商和小店合組的合作社，賺得不多但很穩。' },
    { id: 'SKY', n: '雲端餐飲', sec: 'food', base: 640, vol: 0.014, y: 0.004, dist: 'core', blurb: '從景觀餐廳起家，現在也做宴會和企業餐點。' },
    { id: 'MINT', n: '薄荷連鎖咖啡', sec: 'food', base: 380, vol: 0.015, y: 0.004, dist: 'alley', blurb: '從舊巷一間小咖啡館開始展店，每一區都看得到它的招牌。' },
    { id: 'LCT', n: '瀾核科技', sec: 'tech', base: 2200, vol: 0.017, y: 0.002, dist: 'academy', blurb: '瀾核最大的科技公司，做城市運算和智慧裝置。' },
    { id: 'ZERO', n: 'ZERO 仿生', sec: 'tech', base: 1250, vol: 0.02, y: 0, dist: 'academy', blurb: '研究服務型機器人的新創，不配息，把錢都投進研發。' },
    { id: 'HOLO', n: '全息設計', sec: 'media', base: 560, vol: 0.016, y: 0.003, dist: 'academy', blurb: '做全息展演與虛擬實境內容，接很多展館的案子。' },
    { id: 'GREY', n: '灰線文創', sec: 'media', base: 340, vol: 0.016, y: 0.003, dist: 'green', blurb: '把灰線的老車站和舊書庫做成展覽、遊戲與出版品。' },
    { id: 'STL', n: 'STARLIGHT 娛樂', sec: 'ent', base: 920, vol: 0.018, y: 0.002, dist: 'port', blurb: '星港的經紀公司，旗下藝人的演出和作品是主要收入。' },
    { id: 'AUR', n: 'Aurora 音樂', sec: 'ent', base: 480, vol: 0.017, y: 0.003, dist: 'port', blurb: '錄音室與音樂發行，榜單成績好的那一季會特別亮眼。' },
    { id: 'SEA', n: '海堤度假', sec: 'travel', base: 800, vol: 0.014, y: 0.005, dist: 'sea', blurb: '海堤的度假酒店、摩天輪和水族館，夏天與連假是旺季。' },
    { id: 'NMT', n: '新霓捷運', sec: 'transit', base: 440, vol: 0.008, y: 0.008, dist: 'core', blurb: '地鐵、公車和渡輪的營運公司，全城最穩定的一檔。' }
  ];
  var STK = {}, SECN = {}, SECI = {};
  R.STOCKS.forEach(function (s, i) { s.i = i; STK[s.id] = s; });
  R.SECTORS.forEach(function (s, i) { SECN[s[0]] = s[1]; SECI[s[0]] = i; });
  R.MAXDAY = 36500; R.FEE = 0.004; R.FEEMIN = 2; R.DIVGAP = 30; R.MAXN = 1000000; R.MAXORDER = 2000000;
  R.stock = function (id) { return STK[id] || null; };
  R.secName = function (k) { return SECN[k] || ''; };
  // 一天的標準化漲跌（平均 0、標準差約 1、最大約 ±3.46）：只看代號和第幾天
  R.z = function (id, day) { var r = W.rng('stk|' + id + '|' + day); return (r() + r() + r() + r() - 2) * 1.7320508; };
  // 除息日：每 30 天一次，各檔錯開
  R.exDiv = function (s, day) { return s.y > 0 && day > 1 && (day + s.i * 2) % R.DIVGAP === 0; };
  R.nextDiv = function (s, day) { if (!(s.y > 0)) return 0; for (var d = day + 1; d <= day + R.DIVGAP; d++) if (R.exDiv(s, d)) return d; return 0; };
  // 不含新聞影響的價格（小數）：隨機漫步，每天的期望漲跌是 0（不會往某個價位靠回去，也沒有地板）；除息日扣掉股利
  // 股票分割與合併：每股價格跌到基準價的一半以下就 2 股併成 1 股，漲到 2 倍以上就 1 股拆成 2 股。
  // 總價值不變（只是換單位），這樣不管過了多少年，股價都在好讀的範圍裡，不會變成只剩 1 NC。
  R.SPLIT = 2; R.SPLIT_LO = 0.5; R.SPLIT_HI = 2;
  var WALK = {};
  function walkTo(id, day) {
    var s = STK[id], a = WALK[id] || (WALK[id] = { p: [0, s.base], f: [1, 1] }), d, p, f;
    for (d = a.p.length; d <= day; d++) {
      p = a.p[d - 1] * (1 + s.vol * R.z(id, d)); if (R.exDiv(s, d)) p *= 1 - s.y;
      f = a.f[d - 1];
      if (p < s.base * R.SPLIT_LO) { p *= R.SPLIT; f /= R.SPLIT; } else if (p > s.base * R.SPLIT_HI) { p /= R.SPLIT; f *= R.SPLIT; }
      a.p.push(p); a.f.push(f);
    }
    return a;
  }
  function dayOf(day) { return cl(Math.floor(Number(day) || 1), 1, R.MAXDAY); }
  // 那一天的每股價格（小數，那一天的股數單位）
  R.walk = function (id, day) { if (!STK[id]) return 0; day = dayOf(day); return walkTo(id, day).p[day]; };
  // 第 1 天的 1 股，到那一天變成幾股（分割、合併累計）
  R.splitF = function (id, day) { if (!STK[id]) return 1; day = dayOf(day); return walkTo(id, day).f[day]; };
  // 那一天股數變成前一天的幾倍（1＝沒有變、2＝1 股拆成 2 股、0.5＝2 股併成 1 股）
  R.splitOn = function (id, day) { if (!STK[id]) return 1; day = dayOf(day); if (day <= 1) return 1; var a = walkTo(id, day); return a.f[day] / a.f[day - 1]; };
  // 分割、合併時持股怎麼換：合併時湊不滿的零股，照當天的價格折成現金（不收手續費）。px＝當天（換完之後）的每股價格
  R.splitHold = function (hold, ratio, px) {
    if (!hold || !(hold[0] > 0) || !(ratio > 0) || ratio === 1) return null;
    var n = hold[0], cost = hold[1], k, keep, rem, part;
    if (ratio > 1) return { hold: [Math.round(n * ratio), cost], cash: 0, real: 0, rem: 0 };
    k = Math.round(1 / ratio); keep = Math.floor(n / k); rem = n - keep * k;
    part = rem ? Math.round(cost * rem / n) : 0;
    return { hold: [keep, cost - part], cash: Math.floor(rem * px / k), real: Math.floor(rem * px / k) - part, rem: rem };
  };
  R.priceF = function (id, day, offLn) { return R.walk(id, day) * Math.exp(offLn || 0); };
  // 把以前某一天的價格換成「今天的股數單位」（中間有分割、合併時，走勢圖才接得起來）
  R.adjF = function (id, day, today, offLn) { return R.priceF(id, day, offLn) * R.splitF(id, day) / R.splitF(id, today); };
  R.px = function (f) { return Math.max(1, Math.round(f)); };
  // 除息日每股股利（小數）：剛好是股價扣掉的那一塊
  R.divPer = function (id, day, offLn) { var s = STK[id]; if (!s || !R.exDiv(s, day)) return 0; return R.priceF(id, day, offLn) * s.y / (1 - s.y); };
  R.fee = function (amount) { return Math.max(R.FEEMIN, Math.ceil(amount * R.FEE)); };
  // hold＝[股數, 總成本（含買進手續費）]
  R.buy = function (hold, n, px) { var gross = n * px, fee = R.fee(gross), h = hold || [0, 0]; return { gross: gross, fee: fee, cost: gross + fee, hold: [h[0] + n, h[1] + gross + fee] }; };
  R.sell = function (hold, n, px) {
    var gross = n * px, fee = R.fee(gross), net = gross - fee, part = n >= hold[0] ? hold[1] : Math.round(hold[1] * n / hold[0]);
    return { gross: gross, fee: fee, net: net, real: net - part, hold: [hold[0] - n, hold[1] - part] };
  };
  // 類股修正值（W.mod('sector', { id })）是一個「水位」：新聞系統的世界事件把它往上乘或往下除，之後不會自動回復，
  // 而且往上、往下的機率配好了，期望值不變。股價＝隨機漫步 × 水位；每天只看一次水位，記下它的變動（取對數）。
  // 一天最多反應 ±JUMPMAX；提供的人如果給的是「過幾天會回復」的暫時加成，就會出現可以預期的回落，所以約定只能給水位。
  R.JUMPMAX = 0.2; R.JKEEP = 120; R.JU = 100000;
  R.jump = function (prev, m) { return cl(Math.log(m > 0 ? m : 1) - Math.log(prev > 0 ? prev : 1), -R.JUMPMAX, R.JUMPMAX); };
  // 某一天為止、某類股累計的水位變動（對數）。st＝{ jb: { 類股: 十萬分之一 }, jl: [[天, 類股序號, 十萬分之一]] }
  R.off = function (st, sec, day) {
    var v = (st && st.jb && st.jb[sec]) || 0, si = SECI[sec], jl = (st && st.jl) || [], i;
    for (i = 0; i < jl.length; i++) if (jl[i][1] === si && jl[i][0] <= day) v += jl[i][2];
    return v / R.JU;
  };
  // 公司簡報：上一季的營運摘要（只描述過去，跟之後的股價沒有關聯）
  var REP_NOTE = {
    finance: ['放款與手續費收入平穩', '企業客戶增加', '數位帳戶開戶數成長', '提列的準備金比上一季多'],
    retail: ['檔期來客數不錯', '新櫃位進駐', '庫存周轉變快', '租金與人事成本上升'],
    food: ['新菜單反應不錯', '外帶與宴會訂單增加', '食材成本上漲', '新分店還在回本'],
    tech: ['新產品開始出貨', '研發費用增加', '城市專案續約', '零件交期拉長'],
    ent: ['演出場次增加', '新作品上榜', '周邊商品賣得好', '製作成本比預期高'],
    media: ['展覽參觀人數創新高', '授權收入增加', '新企劃還在籌備', '接案檔期不平均'],
    travel: ['住房率提升', '連假帶來人潮', '設施整修中', '淡季折扣拉低單價'],
    transit: ['運量穩定', '新路線規劃中', '票價沒有調整', '維修支出增加']
  };
  R.report = function (id, day) {
    var s = STK[id]; if (!s) return null;
    var q = Math.max(0, Math.floor((Math.max(1, day) - 1) / 90)), r = W.rng('rep|' + id + '|' + q), notes = REP_NOTE[s.sec].slice(), pick = [], i;
    var rev = Math.round(s.base * (38 + r() * 24)) * 10, growth = (r() - 0.5) * 0.24, margin = 0.04 + r() * 0.2, staff = Math.round(40 + s.base * (1.5 + r() * 2));
    for (i = 0; i < 2; i++) pick.push(notes.splice(Math.floor(r() * notes.length), 1)[0]);
    return { q: q, rev: rev, growth: growth, margin: margin, staff: staff, notes: pick };
  };
  R.REPORT_XP = 3; R.REPORT_CAP = 3; R.REPORT_MIN = 5;

  // ================= 規則：郵局 =================
  R.POST = {
    card: { n: '明信片', fee: 10, min: 3, fx: { fam: 1 } },
    letter: { n: '信件', fee: 16, min: 5, fx: { fam: 2, trust: 1 } },
    parcel: { n: '包裹', fee: 0, min: 6, fx: { fam: 2, trust: 1, close: 1 } },
    self: { n: '寄給自己的明信片', fee: 10, min: 3, fx: null }
  };
  R.MAIL_MAX = 12; R.MAIL_DAY = 3; R.MAIL_GAP = 3;
  R.LETTERS = [
    ['near', '說說近況', '最近過得還不錯，想跟你說一聲。有空再一起吃個飯。'],
    ['thanks', '謝謝你', '上次你幫了我一個大忙，我一直記在心裡。'],
    ['cheer', '加油打氣', '最近辛苦了，記得好好吃飯、好好休息。'],
    ['season', '季節問候', '天氣變了，出門記得多帶一件外套。'],
    ['news', '分享好消息', '有件開心的事，想第一個告訴你。']
  ];
  R.REPLIES = ['收到了，謝謝你還特地寄給我。', '今天打開信箱看到你的名字，心情很好。', '謝謝你想到我，改天換我寫給你。', '東西收到了，我會好好用的。'];
  // 物品的重量（公克）：看分類，同一樣東西每次秤都一樣
  R.weight = function (id, item) {
    var cat = (item && item.cat) || '', base = /食材|飲料|麵包|醬料|配料|熟食|零食/.test(cat) ? 320 : /日用品/.test(cat) ? 420 : /禮物/.test(cat) ? 520 : 360;
    return cl(Math.round(base * (0.6 + W.rng('wt|' + id)() * 1.2) / 10) * 10, 50, 3000);
  };
  R.postage = function (kind, grams) { if (kind !== 'parcel') return R.POST[kind] ? R.POST[kind].fee : 0; return Math.min(160, 24 + Math.ceil((grams || 0) / 100) * 4); };
  // 收到之後關係的變化。o：{ gap 距離上一次有效果的信幾天, liked 是不是對方喜歡的東西, value 物品價格, nToday 今天已經有幾封有效果 }
  R.mailFx = function (kind, o) {
    var P = R.POST[kind], fx, out = {}, any = false;
    if (!P || !P.fx || (o && o.nToday >= R.MAIL_DAY)) return null;
    fx = cp(P.fx);
    if (kind === 'parcel') { if (o && o.liked) fx.close += 1; if (o && o.value >= 200) fx.trust += 1; }
    Object.keys(fx).forEach(function (k) { var v = o && o.gap < R.MAIL_GAP ? Math.floor(fx[k] / 2) : fx[k]; if (v > 0) { out[k] = v; any = true; } });
    return any ? out : null;
  };

  // ---- 紀念郵票 ----
  // when：{ m: [月] } 只在那幾個月賣；{ season } 只在那一季賣；need：open 開戶後、mail 寄過信、six 集滿六區風景
  R.STAMPS = [
    { id: 'd.core', n: '霓虹中心・天際線', set: '六區風景', p: 12, rare: '普通', hue: 215, art: 'towers', story: '玻璃帷幕在傍晚會映出整片晚霞。' },
    { id: 'd.alley', n: '舊巷・夜市燈籠', set: '六區風景', p: 12, rare: '普通', hue: 28, art: 'lantern', story: '燈籠一亮，巷子裡就開始飄出香味。' },
    { id: 'd.academy', n: '瀾核・觀測站', set: '六區風景', p: 12, rare: '普通', hue: 188, art: 'atom', story: '山坡上的圓頂，晴天的夜裡會打開。' },
    { id: 'd.port', n: '星港・舞台燈', set: '六區風景', p: 12, rare: '普通', hue: 268, art: 'star', story: '開演前五分鐘，整條街都會安靜下來。' },
    { id: 'd.green', n: '灰線・舊車站', set: '六區風景', p: 12, rare: '普通', hue: 250, art: 'rail', story: '月台上的老時鐘慢了三分鐘，沒有人想把它調回來。' },
    { id: 'd.sea', n: '海堤・摩天輪', set: '六區風景', p: 12, rare: '普通', hue: 195, art: 'wheel', story: '轉到最高的地方，可以同時看到海和整座城市。' },
    { id: 's.spring', n: '春・河岸花開', set: '四季', p: 20, rare: '季節限定', hue: 330, art: 'blossom', when: { season: 'spring' }, story: '只在春天發行。' },
    { id: 's.summer', n: '夏・海邊的太陽', set: '四季', p: 20, rare: '季節限定', hue: 42, art: 'sun', when: { season: 'summer' }, story: '只在夏天發行。' },
    { id: 's.autumn', n: '秋・落葉大道', set: '四季', p: 20, rare: '季節限定', hue: 18, art: 'leaf', when: { season: 'autumn' }, story: '只在秋天發行。' },
    { id: 's.winter', n: '冬・初雪', set: '四季', p: 20, rare: '季節限定', hue: 205, art: 'snow', when: { season: 'winter' }, story: '只在冬天發行。' },
    { id: 't.metro', n: '地鐵環狀線', set: '城市交通', p: 15, rare: '普通', hue: 160, art: 'metro', story: '第一班車在清晨五點五十分。' },
    { id: 't.bus', n: '市區公車', set: '城市交通', p: 15, rare: '普通', hue: 95, art: 'bus', story: '司機記得每一位常客在哪一站下車。' },
    { id: 't.ferry', n: '海堤渡輪', set: '城市交通', p: 15, rare: '普通', hue: 200, art: 'ferry', story: '甲板上的風有一點鹹。' },
    { id: 't.bike', n: '共享單車', set: '城市交通', p: 15, rare: '普通', hue: 130, art: 'bike', story: '騎過河岸的時候，記得放慢一點。' },
    { id: 'f.tea', n: '珍珠奶茶', set: '新霓美食', p: 24, rare: '精緻', hue: 32, art: 'cup', story: '半糖少冰，是這座城市最常聽到的一句話。' },
    { id: 'f.toast', n: '現烤吐司', set: '新霓美食', p: 24, rare: '精緻', hue: 40, art: 'toast', story: '剛出爐的那一分鐘最好吃。' },
    { id: 'f.ice', n: '雪花冰', set: '新霓美食', p: 24, rare: '精緻', hue: 185, art: 'ice', story: '轉角冰室的招牌，夏天要排隊。' },
    { id: 'f.bento', n: '家常便當', set: '新霓美食', p: 24, rare: '精緻', hue: 12, art: 'bento', story: '打開蓋子的時候，總會想起某個人。' },
    { id: 'x.bank', n: '中央銀行開戶紀念', set: '紀念票', p: 30, rare: '特殊', hue: 48, art: 'bank', need: 'open', story: '開了帳戶的市民才買得到。' },
    { id: 'x.mail', n: '第一封信', set: '紀念票', p: 30, rare: '特殊', hue: 350, art: 'mail', need: 'mail', story: '寄出過信或包裹的市民才買得到。' },
    { id: 'x.city', n: '新霓市全景', set: '紀念票', p: 60, rare: '稀有', hue: 280, art: 'city', need: 'six', story: '集滿六區風景之後才買得到的大型票。' }
  ];
  (function () {
    var MN = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'], i;
    for (i = 1; i <= 12; i++) R.STAMPS.push({ id: 'm.' + pad(i, 2), n: MN[i - 1] + '月紀念票', set: '月份紀念', p: 28, rare: '季節限定', hue: (i * 30 + 200) % 360, art: 'month', num: i, when: { m: [i] }, story: '只在 ' + i + ' 月發行，錯過要等明年。' });
  })();
  var STAMP = {};
  R.STAMPS.forEach(function (s) { STAMP[s.id] = s; });
  R.STAMP_SETS = ['六區風景', '城市交通', '新霓美食', '四季', '月份紀念', '紀念票'];
  R.STAMP_MIN = 2;
  // 現在買不買得到：回傳 '' 或 原因。o：{ cal, owned: { id: 1 }, open, mailed }
  R.stampWhy = function (id, o) {
    var s = STAMP[id]; if (!s) return '沒有這張郵票';
    if (o.owned && o.owned[id]) return '已經收藏了';
    if (s.when && s.when.m && s.when.m.indexOf(o.cal.m) < 0) return '只在 ' + s.when.m.join('、') + ' 月發行';
    if (s.when && s.when.season && s.when.season !== o.cal.season) return '只在' + ({ spring: '春天', summer: '夏天', autumn: '秋天', winter: '冬天' })[s.when.season] + '發行';
    if (s.need === 'open' && !o.open) return '開了銀行帳戶才買得到';
    if (s.need === 'mail' && !o.mailed) return '寄出過信或包裹才買得到';
    if (s.need === 'six' && !['core', 'alley', 'academy', 'port', 'green', 'sea'].every(function (d) { return o.owned && o.owned['d.' + d]; })) return '先集滿六區風景';
    return '';
  };

  // ================= 存檔 =================
  // money：銀行帳戶、貸款、信用、帳單、郵件、郵票。money.stk：證券戶與持股。money.wal：錢包的收支彙總與預算。
  function bstore() {
    return W.store('money', function () {
      return { v: 1, day: 0, open: 0, no: '', cur: 0, acc: 0, td: [], log: [], loans: [], lseq: 0, cr: R.CR.START, crl: [], crm: [0, 0], def: 0,
        bills: [], paid: [], autoAll: 0, tf: [0, 0], mail: [], sent: [], mseq: 0, ml: {}, me: [0, 0], mailed: 0, stamps: {} };
    });
  }
  function sstore() { return W.store('money.stk', function () { return { v: 1, open: 0, hold: {}, tr: [], dv: [], watch: [], sm: {}, jl: [], jb: {}, sd: 0, rd: [0, []], real: 0, divs: 0 }; }); }
  function wstore() { return W.store('money.wal', function () { return { v: 1, cur: [], d: {}, m: {}, bud: 0, bw: [0, 0] }; }); }
  function B() { return bstore().get(); }
  function S() { return sstore().get(); }
  function WL() { return wstore().get(); }
  function city() { var s = W.snap(); return s && s.scr === 'city' ? s : null; }
  function adult(s) { return !!(s && s.me && typeof s.me.age === 'number' && s.me.age >= 18); }
  function warn() { try { console.warn.apply(console, ['[新霓市金融]'].concat([].slice.call(arguments))); } catch (e) {} }
  var APP = { wallet: 'wallet', bank: 'bank', stock: 'stock' };
  function notify(app, text) { try { var P = G.NeonPhone; if (P && typeof P.notify === 'function') P.notify({ app: APP[app] || app, text: text }); } catch (e) {} }
  function toast(t) { try { if (W.H && W.H.toast) W.H.toast(t); } catch (e) {} }
  function memo(kind, text, key) { try { var L = G.NeonLib; if (L && L.life) L.life.add(kind, text, key); } catch (e) {} }
  function stat(key, n) { try { var L = G.NeonLib; if (L && L.stat) L.stat.inc(key, n || 1); } catch (e) {} }
  function beep(k) { try { var K = G.NeonMini && G.NeonMini.kit; if (K && K.beep) K.beep(k); } catch (e) {} }
  function payErr(r) { return no(r && r.err === '霓幣不夠' ? '身上的霓幣不夠' : r && r.err); }

  // ================= 錢包：帳本 → 每日／每月彙總 =================
  function budgetCheck(x, s) {
    var mi = R.mi(W.cal(s.day)), lvl;
    if (x.bw[0] !== mi) x.bw = [mi, 0];
    lvl = R.budgetLevel(R.panel(x.m[String(mi)]).out, x.bud);
    if (lvl > x.bw[1]) { x.bw[1] = lvl; notify('wallet', lvl === 2 ? '這個月的支出已經超過你設的預算 ' + W.nc(x.bud) + '。' : '這個月的支出已經用了預算的八成。'); }
  }
  // 把帳本裡還沒整理過的紀錄算進彙總；回傳有沒有新的
  function walSync() {
    var s = city(); if (!s) return false;
    var st = wstore(), x = st.get(), led = W.ledger(), n = R.fresh(led, x.cur), i;
    if (!n) return false;
    for (i = n - 1; i >= 0; i--) (function (e) { var mi = R.mi(W.cal(e.day)); R.split(e).forEach(function (p) { R.aggAdd(x, e.day, mi, p[0], p[1]); }); })(led[i]);
    x.cur = led.slice(0, 4).map(R.sig);
    R.aggPrune(x, s.day, R.mi(W.cal(s.day)));
    budgetCheck(x, s);
    st.save();
    return true;
  }
  // 不經過身上霓幣的收支（帳戶扣款、存款利息）直接記進彙總
  function walAdd(cat, amt, day) {
    var s = city(); if (!s || !amt) return;
    var st = wstore(), x = st.get(), d = day || s.day;
    R.aggAdd(x, d, R.mi(W.cal(d)), cat, amt);
    budgetCheck(x, s);
    st.save();
  }

  // ================= 銀行：帳戶 =================
  function blog(x, day, amt, text) { x.log.push([day, amt, str(text, 22), x.cur]); if (x.log.length > R.BANK.LOGMAX) x.log.splice(0, x.log.length - R.BANK.LOGMAX); }
  // 活期利息每天入帳；同一個月的併成一行，明細才不會被洗掉
  function intLog(x, day, amt) {
    var last = x.log[x.log.length - 1];
    if (last && last[2] === '活期利息' && R.mi(W.cal(last[0])) === R.mi(W.cal(day))) { last[0] = day; last[1] += amt; last[3] = x.cur; return; }
    blog(x, day, amt, '活期利息');
  }
  function credit(x, day, d, why) {
    var v = cl(x.cr + d, R.CR.MIN, R.CR.MAX); d = v - x.cr; if (!d) return;
    x.cr = v; x.crl.push([day, d, str(why, 16)]); if (x.crl.length > 16) x.crl.shift();
  }
  function creditOnTime(x, day) {
    var mi = R.mi(W.cal(day)), d;
    if (x.crm[0] !== mi) x.crm = [mi, 0];
    d = Math.min(R.CR.ONTIME, R.CR.MONTHCAP - x.crm[1]);
    if (d > 0) { x.crm[1] += d; credit(x, day, d, '準時繳款'); }
  }
  function hasLate(x, day) { return x.bills.some(function (b) { return day > b.due; }); }
  // 有逾期的貸款分期：這時候不能把錢換成股票（不然可以把錢藏起來，讓自動扣款每天都扣不到）
  function lateLoan(x, day) { return x.bills.some(function (b) { return b.meta && day > b.due; }); }
  function tdSum(x) { return x.td.reduce(function (a, t) { return a + t.p; }, 0); }
  function loanSum(x) { return x.loans.reduce(function (a, l) { return a + l.p; }, 0); }
  function viaMin(via) { return via === 'counter' ? R.BANK.MIN.counter : via === 'atm' ? R.BANK.MIN.atm : 0; }
  // 這個管道這一筆最多可以動多少
  function viaMax(x, via, day) { return via === 'atm' ? R.BANK.ATM : via === 'phone' ? Math.max(0, R.BANK.PHONE - (x.tf[0] === day ? x.tf[1] : 0)) : 5000000; }
  function viaCheck(x, via, amt, day) {
    if (via !== 'counter' && via !== 'atm' && via !== 'phone') return '要到櫃台、ATM 或用手機銀行';
    if (via === 'atm' && amt > R.BANK.ATM) return 'ATM 單筆最多 ' + W.nc(R.BANK.ATM) + '，更多請到櫃台';
    if (via === 'phone' && amt > viaMax(x, via, day)) return '手機轉帳每天最多 ' + W.nc(R.BANK.PHONE) + '，今天還能轉 ' + W.nc(viaMax(x, via, day));
    return '';
  }
  function viaUsed(x, via, amt, day) { if (via !== 'phone') return; if (x.tf[0] !== day) x.tf = [day, 0]; x.tf[1] += amt; }

  var acct = {
    // 開戶：只能在櫃台辦，不用錢，花 10 分鐘
    open: function (via) {
      var s = ensure(); if (!s) return no('還沒進城');
      var st = bstore(), x = st.get(), r;
      if (x.open) return no('已經開過戶了');
      if (via !== 'counter') return no('開戶要到中央銀行的櫃台辦理');
      r = W.apply({ min: R.BANK.MIN.open }, '', 'money'); if (!r.ok) return no(r.err);
      x.open = s.day; x.no = 'NCB-' + pad(W.hash(String(s.me && s.me.name) + '|' + s.day + '|' + s.min) % 1000000, 6);
      blog(x, s.day, 0, '開戶');
      st.save();
      memo('城市', '在中央銀行開了第一個帳戶。', 'money.open');
      W.emit('money.open', { day: s.day });
      return yes();
    },
    deposit: function (amt, via) {
      var s = ensure(); if (!s) return no('還沒進城');
      var st = bstore(), x = st.get(), why, r, m = viaMin(via);
      if (!x.open) return no('要先在中央銀行櫃台開戶');
      if (!isInt(amt) || amt < 1) return no('金額不對');
      why = viaCheck(x, via, amt, s.day); if (why) return no(why);
      if (amt > s.coin) return no('身上的霓幣不夠');
      if (x.cur + amt > R.BANK.MAXBAL) return no('帳戶放不下這麼多');
      r = W.pay(amt, '存入活期帳戶', m ? { min: m } : null, 'money:x'); if (!r.ok) return payErr(r);
      x.cur += amt; blog(x, s.day, amt, via === 'phone' ? '手機轉入' : via === 'atm' ? 'ATM 存款' : '櫃台存款'); viaUsed(x, via, amt, s.day);
      st.save(); stat('money.deposits');
      W.emit('money.deposit', { amt: amt, via: via });
      return yes();
    },
    withdraw: function (amt, via) {
      var s = ensure(); if (!s) return no('還沒進城');
      var st = bstore(), x = st.get(), why, r, m = viaMin(via);
      if (!x.open) return no('要先在中央銀行櫃台開戶');
      if (!isInt(amt) || amt < 1) return no('金額不對');
      why = viaCheck(x, via, amt, s.day); if (why) return no(why);
      if (amt > x.cur) return no('活期餘額不夠');
      r = W.earn(amt, '活期帳戶提款', m ? { min: m } : null, 'money:x'); if (!r.ok) return no(r.err);
      x.cur -= amt; blog(x, s.day, -amt, via === 'phone' ? '手機轉出' : via === 'atm' ? 'ATM 提款' : '櫃台提款'); viaUsed(x, via, amt, s.day);
      st.save();
      W.emit('money.withdraw', { amt: amt, via: via });
      return yes();
    },
    // 定存：從活期轉進去，只能在櫃台辦
    tdOpen: function (amt, days, via) {
      var s = ensure(); if (!s) return no('還沒進城');
      var st = bstore(), x = st.get(), bp = R.tdRate(days), r;
      if (!x.open) return no('要先在中央銀行櫃台開戶');
      if (via !== 'counter') return no('定存要到櫃台辦理');
      if (!bp) return no('沒有這種期別');
      if (hasLate(x, s.day)) return no('有逾期還沒繳的帳單，先繳清再辦定存');
      if (!isInt(amt) || amt < R.BANK.TDMIN) return no('定存最少 ' + W.nc(R.BANK.TDMIN));
      if (amt > x.cur) return no('活期餘額不夠（定存是從活期轉進去的）');
      if (x.td.length >= R.BANK.TDMAXN) return no('最多同時 ' + R.BANK.TDMAXN + ' 筆定存');
      if (tdSum(x) + amt > R.BANK.TDCAP) return no('定存總額上限是 ' + W.nc(R.BANK.TDCAP));
      r = W.apply({ min: R.BANK.MIN.td }, '', 'money'); if (!r.ok) return no(r.err);
      x.cur -= amt; x.td.push({ p: amt, d0: s.day, n: days, r: bp }); blog(x, s.day, -amt, '轉入定存 ' + days + ' 天');
      st.save(); stat('money.td');
      W.emit('money.td', { amt: amt, days: days });
      return yes();
    },
    // 解約：到期前只拿得到活期利息
    tdBreak: function (i, via) {
      var s = ensure(); if (!s) return no('還沒進城');
      var st = bstore(), x = st.get(), t = x.td[i], it, r;
      if (!t) return no('找不到這筆定存');
      if (via !== 'counter') return no('解約要到櫃台辦理');
      r = W.apply({ min: R.BANK.MIN.counter }, '', 'money'); if (!r.ok) return no(r.err);
      it = s.day >= t.d0 + t.n ? R.tdInt(t) : R.tdEarly(t, s.day);
      x.td.splice(i, 1); x.cur += t.p + it; blog(x, s.day, t.p + it, '定存解約（利息 ' + it + '）');
      st.save();
      if (it) walAdd('inv', it, s.day);
      return { ok: true, err: '', int: it };
    },
    log: function () { return cp(B().log).reverse(); },
    setAutoAll: function (on) { var st = bstore(); st.get().autoAll = on ? 1 : 0; return st.save(); }
  };

  // ================= 銀行：貸款 =================
  function loanCtx(s) {
    var x = B(), inc = R.income(WL(), s.day, 30), jobs = 0, rent = 0, biz = 0;
    try { var C = G.NeonCareer; if (C && typeof C.jobs === 'function') jobs = (C.jobs() || []).length; } catch (e) {}
    if (!jobs && s.job > 0) jobs = 1;
    try { var Hs = G.NeonHousing, hm = Hs && typeof Hs.home === 'function' ? Hs.home() : null; rent = hm && hm.rent > 0 ? Math.round(hm.rent) : 0; } catch (e2) {}
    try { var Bz = G.NeonBiz; biz = Bz && typeof Bz.list === 'function' ? (Bz.list() || []).length : 0; } catch (e3) {}
    if (!biz && s.biz) biz = 1;
    return { open: !!x.open, adult: adult(s), late: hasLate(x, s.day), credit: x.cr, income: inc.all, job: jobs > 0, rent: rent, biz: biz > 0, bizInc: inc.biz };
  }
  function loanOf(x, kind) { for (var i = 0; i < x.loans.length; i++) if (x.loans[i].k === kind) return x.loans[i]; return null; }
  function loanBillIdx(x, seq) { for (var i = 0; i < x.bills.length; i++) if (x.bills[i].meta && x.bills[i].meta.loan === seq) return i; return -1; }
  function loanClose(x, ln, day, late) {
    var i = x.loans.indexOf(ln); if (i >= 0) x.loans.splice(i, 1);
    if (!late && day - ln.d0 >= 30) credit(x, day, R.CR.CLOSE, '貸款還清');
    memo('城市', '把' + R.LOANS[ln.k].n + '還清了。', 'money.loan.done.' + ln.k);
    W.emit('money.loan.done', { kind: ln.k });
  }
  var loan = {
    // 三種貸款目前的條件：{ kind, n, blurb, rate（萬分之幾）, max, why, terms, min, active }
    offers: function () {
      var s = ensure(); if (!s) return [];
      var c = loanCtx(s), x = B();
      return R.LOAN_KINDS.map(function (k) {
        var L = R.LOANS[k], lim = R.loanLimit(k, c), act = loanOf(x, k);
        return { kind: k, n: L.n, blurb: L.blurb, rate: R.loanRate(k, c.credit), max: act ? 0 : lim.max, why: act ? '這種貸款還有一筆沒還完' : lim.why, terms: L.terms.slice(), min: L.min, active: act ? cp(act) : null };
      });
    },
    basis: function () { var s = city(); return s ? loanCtx(s) : null; },
    apply: function (kind, amt, months, via) {
      var s = ensure(); if (!s) return no('還沒進城');
      var st = bstore(), x = st.get(), L = R.LOANS[kind], lim, bp, r;
      if (!L) return no('沒有這種貸款');
      if (via !== 'desk') return no('申請貸款要到中央銀行的貸款專區');
      if (loanOf(x, kind)) return no('這種貸款還有一筆沒還完');
      lim = R.loanLimit(kind, loanCtx(s)); if (!lim.max) return no(lim.why);
      if (!isInt(amt) || amt < L.min || amt % 100) return no('金額要是 100 的倍數，最少 ' + W.nc(L.min));
      if (amt > lim.max) return no('目前的額度是 ' + W.nc(lim.max));
      if (L.terms.indexOf(months) < 0) return no('沒有這種期數');
      bp = R.loanRate(kind, x.cr);
      r = W.earn(amt, L.n + '撥款', { min: R.BANK.MIN.loan }, 'money:x'); if (!r.ok) return no(r.err);
      x.lseq++; x.loans.push(R.loanNew(kind, amt, months, bp, s.day, x.lseq));
      st.save(); stat('money.loans');
      memo('城市', '第一次向中央銀行申請' + L.n + '。', 'money.loan.' + kind);
      W.emit('money.loan', { kind: kind, amt: amt, months: months });
      return yes();
    },
    // 提前還款：amt 是多還的本金（另外會先收已經累計的利息）；'all'＝全部還清
    repay: function (kind, amt, via) {
      var s = ensure(); if (!s) return no('還沒進城');
      var st = bstore(), x = st.get(), ln = loanOf(x, kind), L = R.LOANS[kind], m = via === 'desk' ? R.BANK.MIN.desk : 0, r;
      if (!ln || !L) return no('沒有這筆貸款');
      var bi = loanBillIdx(x, ln.seq), pb = bi >= 0 ? x.bills[bi] : null, pPrin = pb ? pb.meta.prin : 0, pInt = pb ? pb.meta.int : 0, iw = Math.floor(ln.acc / 1000), payoff = ln.p + iw + pInt, late;
      if (amt === 'all' || (isInt(amt) && amt >= ln.p)) {
        if (s.coin < payoff) return no('身上的霓幣不夠，全部還清要 ' + W.nc(payoff));
        r = W.pay(payoff, '還清' + L.n, m ? { min: m } : null, 'money:x.i' + (iw + pInt)); if (!r.ok) return payErr(r);
        late = pb ? R.billLate(pb, s.day) : 0;
        if (pb) { bi = loanBillIdx(x, ln.seq); if (bi >= 0) x.bills.splice(bi, 1); paidPush(x, pb, s.day, 0, late); }
        loanClose(x, ln, s.day, late);
        st.save();
        if (pb) W.emit('bill.paid', { key: pb.key, amt: pb.amt, src: pb.src, late: late, from: 'wallet' });
        return { ok: true, err: '', paid: payoff, done: true };
      }
      if (!isInt(amt) || amt < 100) return no('一次至少多還 100 NC');
      var maxA = ln.p - Math.max(pPrin, 1);
      if (amt > maxA) return no(maxA >= 100 ? '多還的本金最多 ' + W.nc(maxA) + '；要全部還清請選「全部還清」' : '剩下的不多了，直接選「全部還清」吧');
      if (s.coin < amt + iw) return no('身上的霓幣不夠');
      r = W.pay(amt + iw, '提前還款：' + L.n, m ? { min: m } : null, 'money:x.i' + iw); if (!r.ok) return payErr(r);
      ln.p -= amt; ln.acc -= iw * 1000;
      ln.per = Math.max(1, Math.ceil((ln.p - pPrin) / Math.max(1, ln.n - ln.paid - (pb ? 1 : 0))));
      st.save();
      return { ok: true, err: '', paid: amt + iw, done: false };
    },
    list: function () { return cp(B().loans); },
    // 全部還清要多少（本金＋累計利息＋已出帳那一期的利息）
    payoff: function (kind) { var x = B(), ln = loanOf(x, kind); if (!ln) return 0; var bi = loanBillIdx(x, ln.seq); return ln.p + Math.floor(ln.acc / 1000) + (bi >= 0 ? x.bills[bi].meta.int : 0); }
  };

  // ================= 帳單中心 =================
  function bidx(x, key) { for (var i = 0; i < x.bills.length; i++) if (x.bills[i].key === key) return i; return -1; }
  function paidPush(x, b, day, fromAcct, late) { x.paid.push([b.key, b.n, b.amt, day, fromAcct ? 1 : 0, late]); if (x.paid.length > R.PAID_MAX) x.paid.splice(0, x.paid.length - R.PAID_MAX); }
  function billView(b, day) { var late = R.billLate(b, day); return { key: b.key, n: b.n, amt: b.amt, due: b.due, src: b.src, auto: !!b.auto, cat: b.cat, late: late, st: late ? 'late' : 'due', loan: !!b.meta }; }
  function loanPaid(x, b, day, late) {
    var ln = null, i;
    for (i = 0; i < x.loans.length; i++) if (x.loans[i].seq === b.meta.loan) ln = x.loans[i];
    if (!ln) return;
    ln.p = Math.max(0, ln.p - b.meta.prin); ln.paid++;
    if (!late) credit(x, day, R.CR.INST, '貸款準時還款');
    if (ln.p <= 0) { loanClose(x, ln, day, late); return; }
    ln.nx = Math.max(ln.nx + 30, day + 8);
    ln.per = Math.max(1, Math.ceil(ln.p / Math.max(1, ln.n - ln.paid)));
  }
  var bill = {
    // 別的系統登記帳單：{ key, n, amt, due（第幾天；不給是 7 天後）, src, auto, cat }。同一個 key 還沒繳就更新內容；已經繳過的不會再加
    add: function (o) {
      var s = city(); if (!s) return false;
      var st = bstore(), x = st.get(), b = R.billNorm(o, s.day), i;
      if (!b || b.key.indexOf('loan.') === 0) { warn('帳單資料不對，沒有登記：', o && o.key); return false; }
      if (x.paid.some(function (p) { return p[0] === b.key; })) return false;
      i = bidx(x, b.key);
      if (i >= 0) { var old = x.bills[i]; if (old.meta) return false; old.n = b.n; old.amt = b.amt; old.due = b.due; old.src = b.src; old.cat = b.cat; if (o.auto != null) old.auto = b.auto; st.save(); return true; }
      if (x.bills.length >= R.BILL_MAX) { warn('待繳帳單太多了，沒有登記：', b.key); return false; }
      if (o.auto == null) b.auto = !!x.autoAll;
      x.bills.push(b); st.save();
      W.emit('bill.new', { key: b.key, amt: b.amt, due: b.due, src: b.src });
      return true;
    },
    // 待繳的（照到期日排）；which === 'paid' 是最近繳過的
    list: function (which) {
      var s = city(), x = B(), day = s ? s.day : 1;
      if (which === 'paid') return x.paid.map(function (p) { return { key: p[0], n: p[1], amt: p[2], day: p[3], from: p[4] ? 'acct' : 'wallet', late: p[5] }; }).reverse();
      return x.bills.map(function (b) { return billView(b, day); }).sort(function (a, b) { return a.due - b.due; });
    },
    get: function (key) { var s = city(), x = B(), i = bidx(x, key); return i < 0 ? null : billView(x.bills[i], s ? s.day : 1); },
    paid: function (key) { return B().paid.some(function (p) { return p[0] === key; }); },
    // 登記的系統取消一筆還沒繳的帳單（例如退租）
    del: function (key) { var st = bstore(), x = st.get(), i = bidx(x, key); if (i < 0 || x.bills[i].meta) return false; x.bills.splice(i, 1); st.save(); return true; },
    // 貸款分期照合約固定自動扣款，不能關（不然可以把錢藏起來永遠不還）
    auto: function (key, on) { var st = bstore(), x = st.get(), i = bidx(x, key); if (i < 0 || (x.bills[i].meta && !on)) return false; x.bills[i].auto = !!on; st.save(); return true; },
    // 繳一筆：opt.from 'wallet'（身上的霓幣，預設）或 'acct'（活期帳戶）；opt.via 'machine'（帳單機，2 分鐘）、'phone'、'auto'
    pay: function (key, opt) {
      var s = city(); if (!s) return no('還沒進城');
      opt = opt || {};
      var st = bstore(), x = st.get(), i = bidx(x, key);
      if (i < 0) return no('找不到這筆帳單');
      var b = x.bills[i], from = opt.from === 'acct' ? 'acct' : 'wallet', m = opt.via === 'machine' ? R.BANK.MIN.bill : 0, late = R.billLate(b, s.day), li = b.meta ? b.meta.int : 0, r;
      if (from === 'acct') {
        if (!x.open) return no('還沒有銀行帳戶');
        if (x.cur < b.amt) return no('活期餘額不夠');
        if (m) { r = W.apply({ min: m }, '', 'money'); if (!r.ok) return no(r.err); }
        x.cur -= b.amt; blog(x, s.day, -b.amt, '繳 ' + b.n);
        if (b.meta) { walAdd('fin', -li, s.day); walAdd('x', -(b.amt - li), s.day); } else walAdd(b.cat, -b.amt, s.day);
      } else {
        if (s.coin < b.amt) return no('身上的霓幣不夠');
        r = W.pay(b.amt, '繳 ' + b.n, m ? { min: m } : null, b.meta ? 'money:x.i' + li : 'bill:' + b.cat);
        if (!r.ok) return payErr(r);
      }
      i = bidx(x, key); if (i >= 0) x.bills.splice(i, 1);
      paidPush(x, b, s.day, from === 'acct', late);
      if (b.meta) loanPaid(x, b, s.day, late); else if (!late) creditOnTime(x, s.day);
      st.save(); stat('money.bills');
      W.emit('bill.paid', { key: b.key, amt: b.amt, src: b.src, late: late, from: from });
      return yes();
    }
  };

  // ================= 證券交易所 =================
  var dayBusy = false;   // 本體正在送「新的一天」：等各系統都處理完，才做自己每天的處理（帳單、利息、郵件）
  // 看一次今天的類股水位（一天只看一次，所以當天價格不會變）；第一次看只記下基準
  function sample(day) {
    var st = sstore(), x = st.get(), first = !x.sd;
    if (x.sd >= day) return x;
    R.SECTORS.forEach(function (sc, si) {
      var m = W.mod('sector', { id: sc[0], sector: sc[0], n: sc[1], day: day }), prev = (x.sm[sc[0]] || R.JU) / R.JU, j;
      x.sm[sc[0]] = Math.round(m * R.JU);
      if (first) return;
      j = Math.round(R.jump(prev, x.sm[sc[0]] / R.JU) * R.JU);
      if (j) x.jl.push([day, si, j]);
    });
    while (x.jl.length > R.JKEEP) { var o = x.jl.shift(), k = R.SECTORS[o[1]][0]; x.jb[k] = (x.jb[k] || 0) + o[2]; }
    x.sd = day; st.save();
    return x;
  }
  function stkState() { var s = city(), x = S(); if (s && x.sd < s.day) x = sample(s.day); return x; }
  // 某一天的股價（整數 NC）；不給 day 是今天，未來的日子一律回今天的價格。
  // 以前的日子用今天的股數單位表示（中間沒有分割、合併的話，就是那一天的成交價）
  function price(id, day) {
    var c = STK[id], s = city(), t = s ? s.day : 1;
    if (!c) return 0;
    day = day == null ? t : cl(Math.floor(Number(day) || 1), 1, t);
    return R.px(R.adjF(id, day, t, R.off(stkState(), c.sec, day)));
  }
  function change(id, day) { var s = city(), t = day == null ? (s ? s.day : 1) : day; if (t <= 1) return 0; var a = price(id, t - 1), b = price(id, t); return a ? (b - a) / a : 0; }
  function hist(id, n) { var s = city(), t = s ? s.day : 1, out = [], d; for (d = Math.max(1, t - n + 1); d <= t; d++) out.push(price(id, d)); return out; }
  // 綜合指數：每一檔「第 1 天的 1 股」現在值多少，除以基準價，平均之後 ×1000（分割、合併不影響）
  function index(day) {
    var s = city(), t = s ? s.day : 1, x = stkState(), tot = 0;
    day = day == null ? t : cl(Math.floor(Number(day) || 1), 1, t);
    R.STOCKS.forEach(function (c) { tot += R.priceF(c.id, day, R.off(x, c.sec, day)) * R.splitF(c.id, day) / c.base; });
    return Math.round(tot / R.STOCKS.length * 1000);
  }
  function tradeLog(x, day, id, n, px, fee) { x.tr.push([day, id, n, px, fee]); if (x.tr.length > 40) x.tr.splice(0, x.tr.length - 40); }
  function holdings() {
    var x = stkState(), out = [];
    Object.keys(x.hold).forEach(function (id) { var h = x.hold[id], c = STK[id]; if (!c || !h || !(h[0] > 0)) return; var px = price(id); out.push({ id: id, n: c.n, shares: h[0], cost: h[1], avg: h[1] / h[0], px: px, value: h[0] * px, pl: h[0] * px - h[1] }); });
    return out.sort(function (a, b) { return b.value - a.value; });
  }
  var stock = {
    list: function () { return R.STOCKS.map(function (c) { return { id: c.id, n: c.n, sector: c.sec, sectorName: SECN[c.sec], dist: c.dist }; }); },
    sectors: function () { return R.SECTORS.map(function (s) { return { id: s[0], n: s[1] }; }); },
    price: price, change: change, hist: hist, index: index, holdings: holdings,
    acct: function () { var x = S(); return { open: !!x.open, real: x.real, divs: x.divs }; },
    // 開證券戶：只能在證券交易所辦；要先有銀行帳戶、要成年
    openAcct: function (via) {
      var s = ensure(); if (!s) return no('還沒進城');
      var st = sstore(), x = st.get(), r;
      if (x.open) return no('已經有證券戶了');
      if (via !== 'desk') return no('開證券戶要到證券交易所的交易電腦辦理');
      if (!B().open) return no('要先到中央銀行櫃台開一個銀行帳戶');
      if (!adult(s)) return no('成年市民才能開證券戶');
      r = W.apply({ min: 10 }, '', 'money'); if (!r.ok) return no(r.err);
      x.open = s.day; st.save();
      memo('城市', '在證券交易所開了證券戶。', 'money.stk.open');
      W.emit('money.stk.open', { day: s.day });
      return yes();
    },
    buy: function (id, n, via) {
      var s = ensure(); if (!s) return no('還沒進城');
      var st = sstore(), x = st.get(), c = STK[id], px, q, r;
      if (!c) return no('沒有這檔股票');
      if (!x.open) return no('要先到證券交易所開證券戶');
      if (!isInt(n) || n < 1 || n > R.MAXN) return no('股數不對');
      if (lateLoan(B(), s.day)) return no('有逾期的貸款分期還沒繳，先繳清再買股票');
      px = price(id); q = R.buy(x.hold[id], n, px);
      if (q.gross > R.MAXORDER) return no('單筆最多 ' + W.nc(R.MAXORDER));
      if (q.cost > s.coin) return no('身上的霓幣不夠（含手續費要 ' + W.nc(q.cost) + '）');
      r = W.pay(q.cost, '買進 ' + c.id + ' ' + n + ' 股', via === 'desk' ? { min: 3 } : null, 'money:x.f' + q.fee); if (!r.ok) return payErr(r);
      x.hold[id] = q.hold; tradeLog(x, s.day, id, n, px, q.fee);
      st.save(); stat('money.trades');
      memo('城市', '第一次買進股票：' + c.n + '。', 'money.trade1');
      W.emit('money.trade', { id: id, n: n, side: 'buy', px: px, fee: q.fee });
      return { ok: true, err: '', px: px, fee: q.fee, total: q.cost };
    },
    sell: function (id, n, via) {
      var s = ensure(); if (!s) return no('還沒進城');
      var st = sstore(), x = st.get(), c = STK[id], h = x.hold[id], px, q, r;
      if (!c) return no('沒有這檔股票');
      if (!x.open) return no('要先到證券交易所開證券戶');
      if (!isInt(n) || n < 1) return no('股數不對');
      if (!h || h[0] < n) return no('持股不夠');
      px = price(id); q = R.sell(h, n, px);
      if (q.net <= 0) return no('賣出的金額不夠付手續費');
      r = W.earn(q.net, '賣出 ' + c.id + ' ' + n + ' 股', via === 'desk' ? { min: 3 } : null, 'money:x.f' + q.fee); if (!r.ok) return no(r.err);
      if (q.hold[0] > 0) x.hold[id] = q.hold; else delete x.hold[id];
      x.real += q.real; tradeLog(x, s.day, id, -n, px, q.fee);
      st.save(); stat('money.trades');
      W.emit('money.trade', { id: id, n: n, side: 'sell', px: px, fee: q.fee, real: q.real });
      return { ok: true, err: '', px: px, fee: q.fee, total: q.net, real: q.real };
    },
    watch: function (id, on) { var st = sstore(), x = st.get(), i = x.watch.indexOf(id); if (!STK[id]) return false; if (on && i < 0) x.watch.push(id); if (!on && i >= 0) x.watch.splice(i, 1); st.save(); return true; },
    // 讀公司簡報：花 5 分鐘；每天前 3 份會學到一點商業知識
    read: function (id) {
      var s = ensure(); if (!s) return no('還沒進城');
      var st = sstore(), x = st.get(), c = STK[id], gain, r, fx;
      if (!c) return no('沒有這檔股票');
      if (x.rd[0] !== s.day) x.rd = [s.day, []];
      if (x.rd[1].indexOf(id) >= 0) return no('今天已經讀過這一份了');
      gain = x.rd[1].length < R.REPORT_CAP;
      fx = { min: R.REPORT_MIN }; if (gain) fx.skill = { biz: R.REPORT_XP };
      r = W.apply(fx, '', 'money'); if (!r.ok) return no(r.err);
      x.rd[1].push(id); st.save(); stat('money.reports');
      return { ok: true, err: '', xp: gain ? R.REPORT_XP : 0 };
    }
  };
  // 分割、合併的那一天：把持股換成新的股數（總價值不變）
  function splitsDay(d) {
    var st = sstore(), x = st.get(), cash = 0, lines = [];
    Object.keys(x.hold).forEach(function (id) {
      var h = x.hold[id], c = STK[id], ratio, q;
      if (!c || !h || !(h[0] > 0)) return;
      ratio = R.splitOn(id, d); if (ratio === 1) return;
      q = R.splitHold(h, ratio, R.px(R.priceF(id, d, R.off(x, c.sec, d))));
      if (!q) return;
      if (q.hold[0] > 0) x.hold[id] = q.hold; else delete x.hold[id];
      cash += q.cash; x.real += q.real;
      tradeLog(x, d, id, 0, ratio > 1 ? R.SPLIT : -R.SPLIT, q.cash);
      lines.push(c.n + (ratio > 1 ? '股票分割：1 股變 ' + R.SPLIT + ' 股' : '股票合併：' + R.SPLIT + ' 股變 1 股') + '，你現在有 ' + q.hold[0] + ' 股' + (q.cash ? '，零股折現 ' + W.nc(q.cash) : '') + '。總價值不變。');
      W.emit('money.split', { id: id, ratio: ratio, shares: q.hold[0], cash: q.cash });
    });
    if (!lines.length) return;
    st.save();
    if (cash > 0) { var r = W.earn(cash, '股票合併：零股折現', null, 'money:x'); if (!r.ok) warn('零股折現入帳失敗：', r.err); }
    lines.forEach(function (t) { notify('stock', t); });
  }
  function payDivs(d) {
    var st = sstore(), x = st.get(), tot = 0, lines = [];
    Object.keys(x.hold).forEach(function (id) {
      var h = x.hold[id], c = STK[id], per, amt;
      if (!c || !h || !(h[0] > 0)) return;
      per = R.divPer(id, d, R.off(x, c.sec, d)); if (!per) return;
      amt = Math.floor(h[0] * per); if (amt > 0) { tot += amt; lines.push([d, id, amt]); }
    });
    if (!tot) return 0;
    x.dv = x.dv.concat(lines).slice(-30); x.divs += tot; st.save();
    var r = W.earn(tot, '股利入帳（' + lines.length + ' 檔）', null, 'money:div');
    if (!r.ok) { warn('股利入帳失敗：', r.err); return 0; }
    notify('stock', '股利入帳 ' + W.nc(tot) + '（' + lines.map(function (l) { return l[1]; }).join('、') + '）。');
    W.emit('money.div', { amt: tot });
    return tot;
  }

  // ================= 郵局 =================
  function npcGet(id) { try { var P = G.NeonNPC; return P && typeof P.get === 'function' ? P.get(id) || null : null; } catch (e) { return null; } }
  function npcKnown() { try { var P = G.NeonNPC, a = P && typeof P.known === 'function' ? P.known() : []; return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function catGet(id) { try { var C = G.NeonCatalog; return C && C.get ? C.get(id) || null : null; } catch (e) { return null; } }
  function catName(id) { try { var C = G.NeonCatalog; return (C && C.name && C.name(id)) || id; } catch (e) { return id; } }
  function distName(k) { try { var a = W.H.dists(), i; for (i = 0; i < a.length; i++) if (a[i].k === k) return a[i].n; } catch (e) {} return k; }
  function collStamps() {
    try {
      var L = G.NeonLib, x = B(); if (!L || !L.coll) return;
      Object.keys(x.stamps).forEach(function (id) { var s = STAMP[id]; if (s && !L.coll.has('stamp.' + id)) L.coll.add('stamp.' + id, { n: s.n, cat: '郵票', rare: s.rare, from: '中央郵局', story: s.story }); });
    } catch (e) {}
  }
  var post = {
    // 可以收信的人：認識的成年市民
    people: function () { return npcKnown().map(npcGet).filter(function (p) { return p && p.id && p.n && p.adult !== false; }); },
    // 試算運費：{ fee, grams }
    quote: function (kind, item) { var g = kind === 'parcel' ? R.weight(item, catGet(item)) : 0; return { fee: R.postage(kind, g), grams: g }; },
    // 寄出：{ kind: 'card'|'letter'|'parcel'|'self', to: NPC id, text: R.LETTERS 的鍵, item: 背包物品代號 }；隔天送到
    send: function (o) {
      var s = ensure(); if (!s) return no('還沒進城');
      o = o || {};
      var st = bstore(), x = st.get(), P = R.POST[o.kind], npc = null, fx, fee, item = '', text = '', r, title;
      if (!P) return no('沒有這種郵件');
      if (o.via !== 'desk') return no('寄件要到郵局或郵件寄取站的櫃台');
      if (x.mail.length >= R.MAIL_MAX) return no('還有很多郵件在路上，等它們送到再寄');
      if (o.kind !== 'self') {
        npc = npcGet(o.to);
        if (!npc || npcKnown().indexOf(o.to) < 0) return no('只能寄給已經認識的市民');
        if (npc.adult === false) return no('郵局不代收寄給未成年市民的私人郵件');
      }
      fx = { min: P.min };
      if (o.kind === 'parcel') {
        item = String(o.item || '');
        if (!(s.inv && s.inv[item] > 0)) return no('背包裡沒有這樣東西');
        fee = post.quote('parcel', item).fee; fx.inv = {}; fx.inv[item] = -1;
      } else {
        fee = P.fee;
        if (o.kind === 'self') text = s.dist;
        else { text = String(o.text || R.LETTERS[0][0]); if (!R.LETTERS.some(function (l) { return l[0] === text; })) return no('沒有這種信紙'); }
      }
      title = P.n + (npc ? '：寄給' + npc.n : '');
      if (s.coin < fee) return no('身上的霓幣不夠');
      r = W.pay(fee, title, fx, 'money:post'); if (!r.ok) return payErr(r);
      x.mseq++;
      x.mail.push({ i: x.mseq, k: o.kind, to: npc ? String(npc.id) : '', n: npc ? str(npc.n, 12) : '', t: item || text, d: s.day });
      x.sent.push([s.day, o.kind, npc ? str(npc.n, 12) : '自己', 0, x.mseq]); if (x.sent.length > 12) x.sent.shift();
      x.mailed = 1;
      st.save(); stat('money.mail');
      memo('朋友', '第一次到郵局寄東西。', 'money.mail1');
      W.emit('post.sent', { npc: npc ? npc.id : '', kind: o.kind, fee: fee });
      return { ok: true, err: '', fee: fee };
    },
    queue: function () { return cp(B().mail); },
    sent: function () { return cp(B().sent).reverse(); },
    stamps: function () { return cp(B().stamps); },
    buyStamp: function (id, via) {
      var s = ensure(); if (!s) return no('還沒進城');
      var st = bstore(), x = st.get(), sp = STAMP[id], why, r;
      if (!sp) return no('沒有這張郵票');
      if (via !== 'desk') return no('買郵票要到郵局的郵票櫃');
      why = R.stampWhy(id, { cal: W.cal(s.day), owned: x.stamps, open: !!x.open, mailed: !!x.mailed }); if (why) return no(why);
      if (s.coin < sp.p) return no('身上的霓幣不夠');
      r = W.pay(sp.p, '紀念郵票：' + sp.n, { min: R.STAMP_MIN }, 'money:stamp'); if (!r.ok) return payErr(r);
      x.stamps[id] = s.day; st.save(); stat('money.stamps');
      collStamps();
      W.emit('post.stamp', { id: id });
      return yes();
    }
  };
  // 前幾天寄出的郵件今天送到
  function deliver(x, d) {
    var keep = [], selfMood = false;
    if (x.me[0] !== d) x.me = [d, 0];
    x.mail.forEach(function (m) {
      if (m.d >= d) { keep.push(m); return; }
      var P = R.POST[m.k] || R.POST.card, i;
      for (i = 0; i < x.sent.length; i++) if (x.sent[i][4] === m.i) x.sent[i][3] = d;
      if (m.k === 'self') {
        try { var L = G.NeonLib; if (L && L.coll) L.coll.add('postcard.' + m.t, { n: distName(m.t) + '明信片', cat: '其他', rare: '普通', from: '郵局', story: '寄給自己的明信片，隔天出現在信箱裡。' }); } catch (e) {}
        // 心情 +2 一天只算一次（一次寄一疊給自己不會一直加）
        if (!selfMood) { selfMood = true; W.apply({ mood: 2 }, '', 'money'); }
        notify('wallet', '你寄給自己的明信片送到了。');
        W.emit('post.arrived', { npc: '', kind: 'self' });
        return;
      }
      var N = G.NeonNPC, it = m.k === 'parcel' ? catGet(m.t) : null, npc = npcGet(m.to), liked = false, fx;
      try { if (npc && it && Array.isArray(npc.likes)) liked = npc.likes.indexOf(it.cat) >= 0 || npc.likes.indexOf(m.t) >= 0; } catch (e2) {}
      fx = R.mailFx(m.k, { gap: d - (x.ml[m.to] || -99), liked: liked, value: it ? it.p || 0 : 0, nToday: x.me[1] });
      try {
        if (N && fx && typeof N.bump === 'function') { N.bump(m.to, fx, '收到你寄的' + P.n); x.ml[m.to] = d; x.me[1]++; }
        if (N && typeof N.remember === 'function') N.remember(m.to, '收到你寄來的' + P.n + (m.k === 'parcel' ? '（' + catName(m.t) + '）' : ''));
      } catch (e3) { warn('郵件送達時出錯：', e3); }
      var reply = R.REPLIES[W.hash('re|' + m.i + '|' + m.to) % R.REPLIES.length];
      W.emit('npc.msg', { npc: m.to, text: reply, kind: 'mail' });
      notify('wallet', '郵局：你寄給' + m.n + '的' + P.n + '送到了。');
      W.emit('post.arrived', { npc: m.to, kind: m.k });
    });
    x.mail = keep;
    Object.keys(x.ml).forEach(function (k) { if (x.ml[k] < d - 10) delete x.ml[k]; });
  }

  // ================= 每天的處理（只在遊戲換日時做；存著處理到第幾天，不會重算） =================
  function billsDay(x, d) {
    x.bills.map(function (b) { return b.key; }).forEach(function (key) {
      var i = bidx(x, key); if (i < 0) return;
      var b = x.bills[i], left = b.due - d, days, steps, r;
      if (b.auto && left <= 0) {
        r = bill.pay(key, { from: x.open && x.cur >= b.amt ? 'acct' : 'wallet', via: 'auto' });
        if (r.ok) { notify('bank', '已自動扣款：' + b.n + ' ' + W.nc(b.amt) + '。'); return; }
      }
      if (left === 3 && !(b.rm & 1)) { b.rm |= 1; notify('bank', b.n + ' 還有 3 天到期（' + W.nc(b.amt) + '）。'); }
      if (left === 0 && !(b.rm & 2)) { b.rm |= 2; notify('bank', b.n + ' 今天到期（' + W.nc(b.amt) + '）。'); }
      if (left >= 0) return;
      days = -left; steps = R.lateSteps(days);
      if (steps > b.lc) { credit(x, d, R.lateDelta(b.lc, steps), '帳單逾期'); b.lc = steps; }
      if (days >= R.CR.DEFDAYS && !b.df) { b.df = 1; credit(x, d, R.CR.DEF, '逾期超過 30 天'); x.def = d; }
      W.emit('bill.late', { key: b.key, days: days, src: b.src, amt: b.amt });
      if (days === 1 || days === 3 || days % 7 === 0) notify('bank', b.n + ' 已經過了繳款日 ' + days + ' 天。繳清之後，準時繳款的紀錄會讓信用分數慢慢回來。');
    });
  }
  function oneDay(x, d, last) {
    var r;
    if (x.open) { r = R.dayInt(x.cur, x.acc); x.acc = r.acc; if (r.pay > 0) { x.cur += r.pay; intLog(x, d, r.pay); walAdd('inv', r.pay, d); } }
    x.td = x.td.filter(function (t) {
      if (d < t.d0 + t.n) return true;
      var it = R.tdInt(t);
      x.cur += t.p + it; blog(x, d, t.p + it, '定存到期（利息 ' + it + '）');
      if (it) walAdd('inv', it, d);
      notify('bank', '定存到期：本金 ' + W.nc(t.p) + ' 和利息 ' + W.nc(it) + ' 已經回到活期帳戶。');
      return false;
    });
    x.loans.forEach(function (ln) {
      R.loanAccrue(ln);
      if (loanBillIdx(x, ln.seq) >= 0 || d < ln.nx - 7) return;
      var q = R.loanBill(ln);
      ln.acc -= q.int * 1000;
      x.bills.push({ key: 'loan.' + ln.k + '.' + ln.seq + '.' + (ln.paid + 1), n: R.LOANS[ln.k].n + ' ' + (ln.paid + 1) + '/' + ln.n + ' 期', amt: q.amt, due: Math.max(ln.nx, d), src: 'money', auto: true, cat: 'fin', lc: 0, rm: 0, meta: { loan: ln.seq, prin: q.prin, int: q.int } });
    });
    billsDay(x, d);
    deliver(x, d);
    if (last) sample(d);
    splitsDay(d);
    payDivs(d);
  }
  // 回傳這次處理了幾天
  function processDays(s) {
    var st = bstore(), x = st.get(), d, n = 0, from;
    if (!x.day || x.day > s.day) { x.day = s.day; st.save(); sample(s.day); walSync(); return 0; }
    if (x.day >= s.day) return 0;
    from = Math.max(x.day + 1, s.day - 400);
    for (d = from; d <= s.day; d++) { x.day = d; st.save(); oneDay(x, d, d === s.day); n++; }
    st.save(); walSync();
    return n;
  }
  // 每個入口先呼叫：確定今天的處理做過了。回傳目前的快照（不在城裡是 null）
  function ensure() {
    var s = city(); if (!s) return null;
    if (!dayBusy && B().day !== s.day) processDays(s);
    return s;
  }

  // ================= 畫面：共用 =================
  function N() { return G.NeonUI; }
  function el(tag, a, kids) { return N().el(tag, a, kids); }
  var CSS = [
    '[data-nm] .nui-chip{min-height:44px}',
    '.nm-tiles{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:8px 0}',
    '.nm-tile{border-radius:16px;padding:10px 12px;background:rgba(0,0,0,.28);box-shadow:inset 0 0 0 1px rgba(190,200,255,.12);min-width:0}',
    '.nm-tile small{display:block;font-size:11.5px;line-height:16px;color:#9AA3C6}',
    '.nm-tile b{display:block;font-size:17px;line-height:24px;font-weight:900;margin-top:2px;word-break:break-all}',
    '.nm-tile.big{grid-column:1/-1}.nm-tile.big b{font-size:26px;line-height:34px}',
    '.nm-up{color:#FF8FA3 !important}.nm-dn{color:#7FE3B0 !important}.nm-warn{color:#FFD86B !important}.nm-dim{color:#8F98BE !important}',
    '.nm-sec{font-size:12px;line-height:18px;letter-spacing:.14em;color:#8FF6FF;font-weight:700;margin:18px 2px 6px}',
    '.nm-hb{margin:10px 2px}.nm-hb .l{display:flex;justify-content:space-between;gap:8px;font-size:13px;line-height:18px;color:#DDE2FF;margin-bottom:5px}',
    '.nm-hb .t{height:10px;border-radius:5px;background:rgba(255,255,255,.08);overflow:hidden}.nm-hb .t i{display:block;height:100%;border-radius:5px;min-width:2px}',
    '.nm-in{display:block;width:100%;box-sizing:border-box;min-height:50px;border-radius:14px;border:0;padding:0 14px;font:inherit;font-size:19px;font-weight:700;color:#F2F4FF;background:rgba(0,0,0,.35);box-shadow:inset 0 0 0 1px rgba(190,200,255,.24);margin:10px 0 2px}',
    '.nm-in::placeholder{color:#7F88AE;font-weight:500;font-size:15px}',
    '.nm-msg{border-radius:14px;padding:10px 12px;margin:8px 0;font-size:13.5px;line-height:20px;background:rgba(255,216,107,.12);color:#FFE7A3;box-shadow:inset 0 0 0 1px rgba(255,216,107,.3)}',
    '.nm-msg.ok{background:rgba(155,227,139,.12);color:#CFF5C4;box-shadow:inset 0 0 0 1px rgba(155,227,139,.3)}',
    '.nm-cv{display:block;width:100%;height:auto;border-radius:16px;background:rgba(0,0,0,.28);box-shadow:inset 0 0 0 1px rgba(190,200,255,.12);margin:8px 0}',
    '.nm-card{margin:6px 0 10px}.nm-card svg{display:block;width:100%;height:auto;border-radius:18px}',
    '.nm-list{display:flex;flex-direction:column;gap:8px;margin:8px 0}',
    '.nm-li{display:flex;align-items:center;gap:10px;min-height:44px;padding:8px 12px;border-radius:14px;background:rgba(0,0,0,.22);box-shadow:inset 0 0 0 1px rgba(190,200,255,.1)}',
    '.nm-li .a{flex:1;min-width:0}.nm-li .a b{display:block;font-size:14px;line-height:20px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.nm-li .a span{display:block;font-size:11.5px;line-height:16px;color:#9AA3C6}',
    '.nm-li .r{flex:none;text-align:right;font-size:14px;font-weight:700}.nm-li .r small{display:block;font-size:11px;font-weight:400;color:#9AA3C6}',
    '.nm-stamps{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:8px 0}',
    '.nm-stamp{display:block;align-self:start;min-height:44px;border:0;background:none;padding:0;cursor:pointer;color:#C9CFEE;font:inherit;font-size:11.5px;line-height:16px;text-align:center}',
    '.nm-stamp svg{display:block;width:100%;height:auto;margin-bottom:4px}.nm-stamp.off svg{opacity:.38;filter:grayscale(1)}',
    '.nm-big{text-align:center;margin:6px 0}.nm-big svg{width:150px;height:auto}',
    '.nm-row .rr{text-align:right;font-weight:700}'
  ].join('\n');
  function css() { if (typeof document === 'undefined' || document.getElementById('nm-css')) return; var s = document.createElement('style'); s.id = 'nm-css'; s.textContent = CSS; document.head.appendChild(s); }
  function sheet(name, o) { css(); var h = N().open(o); h.el.setAttribute('data-nm', name); return h; }
  function sec(t) { return el('div', { class: 'nm-sec', text: t }); }
  // [[標題, 數值, 顏色類別, 要不要占一整列], …]
  function tiles(list) { return el('div', { class: 'nm-tiles' }, list.map(function (t) { return el('div', { class: 'nm-tile' + (t[3] ? ' big' : '') }, [el('small', { text: t[0] }), el('b', { class: t[2] || '', text: t[1] })]); })); }
  function hbar(label, right, p, color) { return el('div', { class: 'nm-hb' }, [el('div', { class: 'l' }, [el('span', { text: label }), el('span', { text: right })]), el('div', { class: 't' }, [el('i', { style: { width: cl(p || 0, 0, 100) + '%', background: color || '#8FF6FF' } })])]); }
  function msg(text, tone) { return el('div', { class: 'nm-msg' + (tone ? ' ' + tone : ''), role: 'status', text: text }); }
  function row(o) { var r = N().row(o), rr; r.className += ' nm-row'; if (o.tone) { rr = r.querySelector('.rr'); if (rr) rr.className = 'rr ' + o.tone; } if (o.k) r.setAttribute('data-k', o.k); return r; }
  function li(title, sub, right, tone, small) { return el('div', { class: 'nm-li' }, [el('div', { class: 'a' }, [el('b', { text: title }), sub ? el('span', { text: sub }) : null]), el('div', { class: 'r' + (tone ? ' ' + tone : '') }, [right, small ? el('small', { text: small }) : null])]); }
  function chip(text, run, k) { var b = el('button', { class: 'nui-chip', type: 'button', text: text, 'data-k': k || null }); b.addEventListener('click', run); return b; }
  function at(ctx) { return !!(ctx && ctx.venue); }
  function argMode(ctx) { var a = ctx && ctx.arg; return typeof a === 'string' ? a : isObj(a) ? String(a.mode || a.tab || a.view || '') : ''; }
  function fin(ctx, changed) { try { if (ctx && typeof ctx.done === 'function') ctx.done(!!changed); } catch (e) {} }
  function dayText(d) { var c = W.cal(d); return c.m + '月' + c.d + '日'; }
  function FAKE() { return '虛構市場 · 只用霓幣 NC · 不能兌現，和現實的任何市場都沒有關係。'; }
  // 還沒進城（標題畫面）時的說明
  function outside(title) { var h = sheet('outside', { kick: 'NEON CITY', title: title, sub: '進城之後才能使用' }); h.body.appendChild(N().p('先開始或繼續一段人生，進到新霓市之後再來。')); return h; }
  // 要到現場才能辦的事：說明去哪裡
  var WHERE = { bank: '霓虹中心的中央銀行（在「霓虹企業集團」探索這一帶）', stock: '霓虹中心的證券交易所（在「霓虹企業集團」探索這一帶）', post: '霓虹中心的中央郵局（在「霓光設計館」探索這一帶），或舊巷的郵件寄取站' };
  function whereText(hook) {
    var out = [];
    try { W.venues().forEach(function (v) { if (out.length >= 3) return; if ((v.objs || []).some(function (o) { return (o.actions || []).some(function (a) { return a && a.ui === hook; }); })) out.push((v.dist === '*' ? '' : distName(v.dist) + '・') + v.name); }); } catch (e) {}
    return out.length ? out.join('、') : WHERE[hook.split('.')[0]] || '霓虹中心';
  }
  function whereSheet(title, hook, text, rows) {
    var h = sheet('where', { kick: 'NEON CITY', title: title, sub: '要到現場才能辦' });
    h.body.appendChild(N().p(text));
    h.body.appendChild(N().kv([['去哪裡', whereText(hook)]]));
    (rows || []).forEach(function (r) { if (r) h.body.appendChild(r); });
    return h;
  }
  // 金額輸入：數字欄＋快速鍵。o：{ max（數字或函式）, presets, onChange, label, unit }
  function amount(o) {
    var v = 0, inp = el('input', { class: 'nm-in', type: 'text', inputmode: 'numeric', autocomplete: 'off', 'aria-label': o.label || '金額', placeholder: o.hint || '輸入金額', 'data-k': 'amt' });
    function max() { return Math.max(0, Math.floor(typeof o.max === 'function' ? o.max() : o.max) || 0); }
    function set(n, typed) { v = cl(Math.floor(Number(n) || 0), 0, max()); if (!typed || String(inp.value) !== String(v)) inp.value = v ? String(v) : ''; if (o.onChange) o.onChange(v); }
    inp.addEventListener('input', function () { var n = parseInt(String(inp.value).replace(/[^\d]/g, ''), 10); set(isFinite(n) ? n : 0, true); });
    var chips = el('div', { class: 'nui-chips' });
    (o.presets || []).forEach(function (p) { chips.appendChild(chip('+' + String(p).replace(/\B(?=(\d{3})+(?!\d))/g, ','), function () { set(v + p); }, 'add' + p)); });
    chips.appendChild(chip(o.allText || '全部', function () { set(max()); }, 'all'));
    chips.appendChild(chip('清除', function () { set(0); }, 'clr'));
    return { el: el('div', {}, [inp, chips]), get: function () { return v; }, set: set };
  }
  // 程式畫的圖表（假 DOM 沒有 canvas，就只留一個空的元素）
  function canvas(w, h, label, draw) {
    var cv = el('canvas', { class: 'nm-cv', width: w, height: h, role: 'img', 'aria-label': label });
    try { if (typeof cv.getContext === 'function') { var c = cv.getContext('2d'); if (c) draw(c, w, h); } } catch (e) { warn('圖表沒畫出來：', e); }
    return cv;
  }
  var FONT = '"Noto Sans TC",system-ui,sans-serif';
  // 折線圖：ys 數列、o.color、o.l／o.r 左右下角的字、o.fmt 數值格式、o.ref 參考線
  function drawLine(c, w, h, ys, o) {
    o = o || {};
    var pl = 18, pr = 96, pt = 24, pb = 44, lo = Math.min.apply(null, ys), hi = Math.max.apply(null, ys), i, x, y, g;
    if (o.ref != null) { lo = Math.min(lo, o.ref); hi = Math.max(hi, o.ref); }
    if (hi === lo) { hi += 1; lo -= 1; }
    var span = hi - lo; lo -= span * 0.1; hi += span * 0.1;
    function X(k) { return pl + (w - pl - pr) * (ys.length > 1 ? k / (ys.length - 1) : 0.5); }
    function Y(val) { return pt + (h - pt - pb) * (1 - (val - lo) / (hi - lo)); }
    c.clearRect(0, 0, w, h); c.lineWidth = 2; c.font = '22px ' + FONT; c.textBaseline = 'middle';
    for (i = 0; i < 3; i++) { var gv = lo + (hi - lo) * (0.15 + 0.35 * i); y = Y(gv); c.strokeStyle = 'rgba(190,200,255,.14)'; c.beginPath(); c.moveTo(pl, y); c.lineTo(w - pr, y); c.stroke(); c.fillStyle = '#8F98BE'; c.fillText(o.fmt ? o.fmt(gv) : String(Math.round(gv)), w - pr + 10, y); }
    if (o.ref != null) { y = Y(o.ref); c.setLineDash([8, 8]); c.strokeStyle = 'rgba(255,216,107,.55)'; c.beginPath(); c.moveTo(pl, y); c.lineTo(w - pr, y); c.stroke(); c.setLineDash([]); }
    g = c.createLinearGradient(0, pt, 0, h - pb); g.addColorStop(0, o.fill || 'rgba(143,246,255,.32)'); g.addColorStop(1, 'rgba(143,246,255,0)');
    c.beginPath(); c.moveTo(X(0), h - pb);
    for (i = 0; i < ys.length; i++) c.lineTo(X(i), Y(ys[i]));
    c.lineTo(X(ys.length - 1), h - pb); c.closePath(); c.fillStyle = g; c.fill();
    c.beginPath(); for (i = 0; i < ys.length; i++) { x = X(i); y = Y(ys[i]); if (i) c.lineTo(x, y); else c.moveTo(x, y); }
    c.strokeStyle = o.color || '#8FF6FF'; c.lineWidth = 4; c.lineJoin = 'round'; c.stroke();
    x = X(ys.length - 1); y = Y(ys[ys.length - 1]); c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, 7, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#9AA3C6'; c.textBaseline = 'alphabetic';
    if (o.l) { c.textAlign = 'left'; c.fillText(o.l, pl, h - 14); }
    if (o.r) { c.textAlign = 'right'; c.fillText(o.r, w - pr, h - 14); }
    c.textAlign = 'left';
  }
  // 每天收支的長條圖：ins／outs 兩個數列（一樣長）、labels 只畫頭尾
  function drawBars(c, w, h, ins, outs, l, r) {
    var pl = 18, pr = 18, pt = 20, pb = 44, mid = pt + (h - pt - pb) / 2, mx = Math.max(1, Math.max.apply(null, ins), Math.max.apply(null, outs)), n = ins.length, bw = (w - pl - pr) / n, i, x, hh;
    c.clearRect(0, 0, w, h);
    c.strokeStyle = 'rgba(190,200,255,.22)'; c.lineWidth = 2; c.beginPath(); c.moveTo(pl, mid); c.lineTo(w - pr, mid); c.stroke();
    for (i = 0; i < n; i++) {
      x = pl + bw * i + bw * 0.18;
      hh = ins[i] / mx * (mid - pt - 4); if (ins[i]) { c.fillStyle = '#7FE3B0'; c.fillRect(x, mid - Math.max(3, hh), bw * 0.64, Math.max(3, hh)); }
      hh = outs[i] / mx * (h - pb - mid - 4); if (outs[i]) { c.fillStyle = '#FF8FC7'; c.fillRect(x, mid, bw * 0.64, Math.max(3, hh)); }
    }
    c.font = '22px ' + FONT; c.fillStyle = '#9AA3C6'; c.textAlign = 'left'; c.fillText(l || '', pl, h - 14); c.textAlign = 'right'; c.fillText(r || '', w - pr, h - 14); c.textAlign = 'left';
  }
  // 小走勢線（清單列用的 inline SVG）
  function spark(ys, up) {
    var lo = Math.min.apply(null, ys), hi = Math.max.apply(null, ys), n = ys.length, pts = [], i;
    if (hi === lo) hi = lo + 1;
    for (i = 0; i < n; i++) pts.push((n > 1 ? i / (n - 1) * 56 : 28).toFixed(1) + ',' + (20 - (ys[i] - lo) / (hi - lo) * 16 - 2).toFixed(1));
    return '<svg viewBox="0 0 56 20" width="56" height="20" aria-hidden="true"><polyline fill="none" stroke="' + (up ? '#FF8FA3' : '#7FE3B0') + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="' + pts.join(' ') + '"/></svg>';
  }

  // ================= 畫面：錢包 NEON WALLET =================
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function cardSvg(name, no, coin) {
    return '<svg viewBox="0 0 340 150" role="img" aria-label="新霓市電子錢包卡"><defs><linearGradient id="nmcg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3B2A8C"/><stop offset=".55" stop-color="#7A3FD0"/><stop offset="1" stop-color="#1F7FA8"/></linearGradient></defs>' +
      '<rect width="340" height="150" rx="18" fill="url(#nmcg)"/><circle cx="290" cy="20" r="70" fill="rgba(255,255,255,.07)"/><circle cx="330" cy="120" r="60" fill="rgba(255,79,216,.14)"/>' +
      '<rect x="22" y="52" width="40" height="30" rx="6" fill="#F3D27A"/><path d="M22 62h40M22 72h40M36 52v30M48 52v30" stroke="#B8913C" stroke-width="1.5" fill="none"/>' +
      '<text x="22" y="32" font-size="13" font-weight="700" letter-spacing="3" fill="#C9F8FF" font-family="Orbitron,sans-serif">NEON WALLET</text>' +
      '<text x="318" y="78" font-size="24" font-weight="900" fill="#fff" text-anchor="end">' + esc(coin) + '</text>' +
      '<text x="22" y="112" font-size="14" letter-spacing="2" fill="#E6E9FF" font-family="Orbitron,monospace">' + esc(no) + '</text>' +
      '<text x="22" y="134" font-size="13" fill="#C9CFEE">' + esc(name) + '</text><text x="318" y="134" font-size="11" fill="#C9CFEE" text-anchor="end">只在新霓市使用</text></svg>';
  }
  function stockValue() { return holdings().reduce(function (a, h) { return a + h.value; }, 0); }
  function netWorth(s, x) { return s.coin + x.cur + tdSum(x) + stockValue() - loanSum(x); }
  var GROUPS = [['rent', '房租', '#B798F0'], ['food', '飲食', '#FFB86B'], ['tran', '交通', '#5BD3EA'], ['other', '購物及其他', '#FF8FC7']];
  function uiWallet(ctx) {
    var s = ensure(); if (!s) return outside('錢包');
    walSync();
    var mi = R.mi(W.cal(s.day)), h = sheet('wallet', { kick: 'NEON WALLET', title: '錢包', sub: W.cal(s.day).text, onClose: function () { fin(ctx, false); } });
    function draw() {
      var s2 = city(), x = B(), w = WL(), now = R.mi(W.cal(s2.day)), p = R.panel(w.m[String(mi)]), mx = Math.max(1, p.income, p.out), months = [], k, due = bill.list();
      for (k = now; k > now - 6 && k >= 1; k--) if (k === now || w.m[String(k)]) months.push([k, k === now ? '本月' : ((k - 1) % 12 + 1) + '月']);
      h.clear();
      h.body.appendChild(el('div', { class: 'nm-card', html: cardSvg(s2.me && s2.me.name, x.open ? x.no : '尚未開立銀行帳戶', W.nc(s2.coin)) }));
      h.body.appendChild(tiles([['銀行存款', x.open ? W.nc(x.cur + tdSum(x)) : '還沒開戶'], ['淨資產', W.nc(netWorth(s2, x))]]));
      h.body.appendChild(sec('月度財務 · ' + R.miText(mi)));
      if (months.length > 1) h.body.appendChild(N().chips(months, mi, function (v) { mi = v; draw(); }));
      h.body.appendChild(tiles([['每月收入', W.nc(p.income)], ['每月結餘', signed(p.net), p.net < 0 ? 'nm-warn' : '']]));
      h.body.appendChild(hbar('收入', W.nc(p.income), p.income / mx * 100, '#7FE3B0'));
      GROUPS.forEach(function (g) { h.body.appendChild(hbar(g[1], W.nc(p[g[0]]), p[g[0]] / mx * 100, g[2])); });
      h.body.appendChild(N().kv([['總支出', W.nc(p.out)]]));
      if (!p.income && !p.out) h.body.appendChild(N().note('這個月還沒有收支紀錄。買東西、領薪水、繳帳單之後，這裡會自動整理出來。'));
      // 預算
      var cur = R.panel(w.m[String(now)]);
      h.body.appendChild(sec('本月預算'));
      if (w.bud > 0) {
        h.body.appendChild(hbar('已經花了 ' + W.nc(cur.out), '預算 ' + W.nc(w.bud), cur.out / w.bud * 100, cur.out >= w.bud ? '#FF8C8C' : cur.out >= w.bud * 0.8 ? '#FFD86B' : '#8FF6FF'));
        h.body.appendChild(N().note(cur.out >= w.bud ? '這個月已經超過預算 ' + W.nc(cur.out - w.bud) + '。' : cur.out >= w.bud * 0.8 ? '已經用了八成，剩下 ' + W.nc(w.bud - cur.out) + '。' : '還可以花 ' + W.nc(w.bud - cur.out) + '。'));
      }
      h.body.appendChild(row({ icon: '🎯', title: w.bud > 0 ? '調整預算' : '設定本月預算', sub: w.bud > 0 ? '用到八成和超過時，手機會提醒一次' : '設一個每月支出的上限，快到的時候提醒你', k: 'budget', run: function () { budgetSheet(draw); } }));
      h.body.appendChild(sec('紀錄'));
      h.body.appendChild(row({ icon: '📅', title: '每日收支', sub: '最近 14 天', k: 'days', run: function () { daysSheet(); } }));
      h.body.appendChild(row({ icon: '🧾', title: '收支細項', sub: R.miText(mi) + '，照類別', k: 'cats', run: function () { catsSheet(mi); } }));
      h.body.appendChild(row({ icon: '📜', title: '交易紀錄', sub: '身上霓幣的每一筆變動', k: 'led', run: function () { ledgerSheet(); } }));
      h.body.appendChild(row({ icon: '📮', title: '待繳帳單', sub: due.length ? due[0].n + '，' + R.dueText(due[0], s2.day) : '目前沒有', right: due.length ? due.length + ' 筆' : '›', k: 'bills', run: function () { uiBill({ done: function () { draw(); } }); } }));
      h.body.appendChild(row({ icon: '🏦', title: '資產總覽', sub: '現金、存款、持股和貸款', k: 'assets', run: function () { assetsSheet(); } }));
      if (W.ui.has('id.card')) h.body.appendChild(row({ icon: '🪪', title: '市民身分證', sub: '收在錢包裡的電子證件', k: 'idcard', run: function () { W.ui.open('id.card', {}); } }));
      else h.body.appendChild(row({ icon: '🪪', title: '市民身分證', dis: true, why: W.SOON }));
      h.body.appendChild(N().note('霓幣（NC）只在新霓市裡使用，不能兌換成任何真實的錢。'));
    }
    draw();
    return h;
  }
  function budgetSheet(done) {
    var s = city(), st = wstore(), w = st.get(), h = sheet('budget', { kick: 'NEON WALLET', title: '本月預算', sub: '每個月的支出上限' }), amt, go;
    var cur = R.panel(w.m[String(R.mi(W.cal(s.day)))]);
    h.body.appendChild(N().kv([['這個月已經花了', W.nc(cur.out)], ['目前的預算', w.bud > 0 ? W.nc(w.bud) : '沒有設定']]));
    amt = amount({ max: 5000000, presets: [1000, 5000, 10000], allText: '清到 0', hint: '輸入每月預算', onChange: function (v) { go.textContent = v > 0 ? '把預算設成 ' + W.nc(v) : '不設預算'; } });
    h.body.appendChild(amt.el);
    h.body.appendChild(N().note('預算只是提醒，不會擋住你花錢。帳戶之間搬動（存款、買賣股票的本金）不算支出。'));
    go = N().btn('不設預算', function () { w.bud = amt.get(); w.bw = [0, 0]; budgetCheck(w, city()); st.save(); toast(w.bud > 0 ? '預算設好了' : '已經取消預算'); h.close(); if (done) done(); }, { primary: true });
    h.foot([go]);
    if (w.bud > 0) amt.set(w.bud);
    return h;
  }
  function daysSheet() {
    var s = city(), w = WL(), h = sheet('days', { kick: 'NEON WALLET', title: '每日收支', sub: '最近 14 天' }), d, p, list = el('div', { class: 'nm-list' }), any = false;
    var ins = R.series(w, s.day, 14, function (b) { return R.panel(b).income; }), outs = R.series(w, s.day, 14, function (b) { return R.panel(b).out; });
    h.body.appendChild(canvas(716, 300, '最近 14 天每天的收入與支出', function (c, cw, ch) { drawBars(c, cw, ch, ins, outs, s.day > 13 ? dayText(s.day - 13) : '', '今天'); }));
    h.body.appendChild(N().note('上面綠色是收入，下面粉色是支出。'));
    for (d = s.day; d >= Math.max(1, s.day - 13); d--) {
      p = R.panel(w.d[String(d)]); if (!p.income && !p.out) continue; any = true;
      var box = w.d[String(d)], top = Object.keys(box).filter(function (c) { return c !== 'x' && (box[c][0] || box[c][1]); }).sort(function (a, b) { return (box[b][0] + box[b][1]) - (box[a][0] + box[a][1]); }).slice(0, 3).map(function (c) { return R.CATS[c][0]; }).join('、');
      list.appendChild(li(dayText(d) + ' ' + W.cal(d).wdName, top, (p.income ? '+' + W.nc(p.income) : '') + (p.income && p.out ? ' ' : '') + (p.out ? '−' + W.nc(p.out) : ''), p.net < 0 ? '' : 'nm-dn'));
    }
    h.body.appendChild(any ? list : N().note('這 14 天還沒有收支。'));
    return h;
  }
  function catsSheet(mi) {
    var w = WL(), box = w.m[String(mi)] || {}, p = R.panel(box), h = sheet('cats', { kick: 'NEON WALLET', title: '收支細項', sub: R.miText(mi) }), any = false;
    [[1, '收入', p.income, '#7FE3B0'], [-1, '支出', p.out, '#FF8FC7']].forEach(function (g) {
      h.body.appendChild(sec(g[1] + ' ' + W.nc(g[2])));
      R.CAT_ORDER.forEach(function (c) {
        var v = box[c], amt = v ? (g[0] > 0 ? v[0] : v[1]) : 0;
        if (c === 'x' || !amt) return; any = true;
        h.body.appendChild(hbar(R.CATS[c][0], W.nc(amt) + '（' + Math.round(amt / Math.max(1, g[2]) * 100) + '%）', amt / Math.max(1, g[2]) * 100, g[3]));
      });
    });
    if (box.x && (box.x[0] || box.x[1])) { h.body.appendChild(sec('不算收支的搬動')); h.body.appendChild(N().kv([['存進帳戶、買進股票等', W.nc(box.x[1])], ['領出、賣出、貸款撥款等', W.nc(box.x[0])]])); }
    if (!any) h.body.appendChild(N().note('這個月還沒有收支紀錄。'));
    return h;
  }
  function ledgerSheet() {
    var led = W.ledger().slice(0, 80), h = sheet('ledger', { kick: 'NEON WALLET', title: '交易紀錄', sub: '最近 ' + led.length + ' 筆' }), list = el('div', { class: 'nm-list' });
    led.forEach(function (e) {
      var parts = R.split(e), c = parts.length ? parts[parts.length - 1][0] : 'oout';
      list.appendChild(li(e.memo, dayText(e.day) + ' ' + e.hm + ' · ' + R.CATS[c][0], signed(e.amt), e.amt > 0 ? 'nm-dn' : '', '餘 ' + W.nc(e.bal)));
    });
    h.body.appendChild(led.length ? list : N().note('還沒有任何交易。每一筆霓幣的進出都會記在這裡。'));
    return h;
  }
  function assetsSheet() {
    var s = ensure(); if (!s) return null;
    var x = B(), hs = holdings(), sv = stockValue(), td = tdSum(x), ln = loanSum(x), tot = Math.max(1, s.coin + x.cur + td + sv), h = sheet('assets', { kick: 'NEON CENTRAL BANK', title: '資產總覽', sub: W.cal(s.day).text });
    h.body.appendChild(tiles([['淨資產', W.nc(netWorth(s, x)), '', 1]]));
    h.body.appendChild(hbar('身上的霓幣', W.nc(s.coin), s.coin / tot * 100, '#8FF6FF'));
    h.body.appendChild(hbar('活期存款', x.open ? W.nc(x.cur) : '還沒開戶', x.cur / tot * 100, '#7FE3B0'));
    h.body.appendChild(hbar('定期存款', W.nc(td), td / tot * 100, '#B798F0'));
    h.body.appendChild(hbar('持股市值（' + hs.length + ' 檔）', W.nc(sv), sv / tot * 100, '#FFB86B'));
    h.body.appendChild(hbar('貸款餘額', ln ? '−' + W.nc(ln) : W.nc(0), ln / tot * 100, '#FF8C8C'));
    if (x.open) {
      h.body.appendChild(sec('帳戶明細 · ' + x.no));
      var list = el('div', { class: 'nm-list' });
      x.log.slice().reverse().slice(0, 15).forEach(function (e) { list.appendChild(li(e[2], dayText(e[0]), e[1] ? signed(e[1]) : '—', e[1] > 0 ? 'nm-dn' : '', '餘 ' + W.nc(e[3]))); });
      h.body.appendChild(list);
    } else h.body.appendChild(N().note('還沒有銀行帳戶。到' + whereText('bank.counter') + '的櫃台開戶，不用錢。'));
    return h;
  }

  // ================= 畫面：銀行 =================
  function acctTiles(s, x) { return tiles([['活期存款', W.nc(x.cur), '', 1], ['定期存款', W.nc(tdSum(x))], ['身上的霓幣', W.nc(s.coin)], ['貸款餘額', W.nc(loanSum(x))], ['信用分數', x.cr + ' · ' + R.crLabel(x.cr)]]); }
  // 存款／提款。dir 'in'|'out'；via 'counter'|'atm'|'phone'
  function txSheet(dir, via, done) {
    var s = ensure(); if (!s) return null;
    var isIn = dir === 'in', sum = N().note(''), amt, go;
    var h = sheet('tx', { kick: via === 'atm' ? 'ATM' : via === 'phone' ? 'NEON BANK' : 'NEON CENTRAL BANK', title: isIn ? '存款' : '提款', sub: isIn ? '把身上的霓幣存進活期帳戶' : '把活期帳戶的錢領到身上' });
    function lim() { var s2 = city(), x = B(); return Math.max(0, Math.min(isIn ? s2.coin : x.cur, viaMax(x, via, s2.day))); }
    function upd(v) {
      var s2 = city(), x = B();
      sum.textContent = v > 0 ? (isIn ? '存入' : '提出') + ' ' + W.nc(v) + ' 之後：身上 ' + W.nc(s2.coin + (isIn ? -v : v)) + '、活期 ' + W.nc(x.cur + (isIn ? v : -v)) + '。' : '輸入金額，或點快速鍵。';
      if (go) go.disabled = !(v > 0);
    }
    function draw(err) {
      var s2 = city(), x = B();
      h.clear();
      if (err) h.body.appendChild(msg(err));
      h.body.appendChild(N().kv([['身上的霓幣', W.nc(s2.coin)], ['活期餘額', W.nc(x.cur)], ['這次最多', W.nc(lim()) + (via === 'phone' ? '（手機每天合計 ' + W.nc(R.BANK.PHONE) + '）' : via === 'atm' ? '（ATM 單筆 ' + W.nc(R.BANK.ATM) + '）' : '')], ['需要時間', viaMin(via) ? viaMin(via) + ' 分鐘' : '馬上完成']]));
      amt = amount({ max: lim, presets: [100, 1000, 5000], onChange: upd });
      h.body.appendChild(amt.el); h.body.appendChild(sum);
      go = N().btn(isIn ? '確認存入' : '確認提款', function () {
        var v = amt.get(), r = isIn ? acct.deposit(v, via) : acct.withdraw(v, via);
        if (r.ok) { beep('ok'); toast((isIn ? '已存入 ' : '已提出 ') + W.nc(v)); h.close(); if (done) done(true); } else draw(r.err);
      }, { primary: true, dis: true });
      h.foot([go]); upd(0);
    }
    draw();
    return h;
  }
  function logSheet() {
    var x = B(), h = sheet('acctlog', { kick: 'NEON CENTRAL BANK', title: '帳戶明細', sub: x.no + ' · 最近 ' + x.log.length + ' 筆' }), list = el('div', { class: 'nm-list' });
    x.log.slice().reverse().forEach(function (e) { list.appendChild(li(e[2], dayText(e[0]), e[1] ? signed(e[1]) : '—', e[1] > 0 ? 'nm-dn' : '', '餘 ' + W.nc(e[3]))); });
    h.body.appendChild(x.log.length ? list : N().note('還沒有任何明細。'));
    h.body.appendChild(N().note('活期年利率 ' + (R.BANK.RATE * 100).toFixed(1) + '%，每天計息入帳；超過 ' + W.nc(R.BANK.CAP) + ' 的部分不計息。'));
    return h;
  }
  // 定存：counter 為真才可以新增與解約
  function tdSheet(counter, done) {
    var s = ensure(); if (!s) return null;
    var h = sheet('td', { kick: 'NEON CENTRAL BANK', title: '定期存款', sub: counter ? '從活期轉進去，到期自動回到活期' : '新增與解約要到櫃台' }), days = R.BANK.TD[1][0];
    function draw(err, okText) {
      var s2 = city(), x = B(), amt, go, sum = N().note('');
      h.clear();
      if (err) h.body.appendChild(msg(err)); if (okText) h.body.appendChild(msg(okText, 'ok'));
      h.body.appendChild(tiles([['活期餘額', W.nc(x.cur)], ['定存合計', W.nc(tdSum(x))]]));
      h.body.appendChild(sec('我的定存（' + x.td.length + '／' + R.BANK.TDMAXN + '）'));
      if (!x.td.length) h.body.appendChild(N().note('目前沒有定存。'));
      x.td.forEach(function (t, i) {
        var left = t.d0 + t.n - s2.day, it = R.tdInt(t), early = R.tdEarly(t, s2.day);
        h.body.appendChild(row({ icon: '🔒', title: W.nc(t.p) + ' · ' + t.n + ' 天', sub: '年利率 ' + (t.r / 100).toFixed(1) + '% · 還有 ' + Math.max(0, left) + ' 天到期（' + dayText(t.d0 + t.n) + '）', right: '+' + it, k: 'td' + i,
          dis: !counter, why: counter ? '' : '到期可領利息 ' + W.nc(it) + '；解約要到櫃台',
          run: function () {
            N().choice({ kick: '定存解約', title: '要提前解約嗎？', text: '本金 ' + W.nc(t.p) + ' 會回到活期。\n現在解約只算活期利息 ' + W.nc(early) + '；放到期滿可以拿 ' + W.nc(it) + '。\n辦理需要 ' + R.BANK.MIN.counter + ' 分鐘。',
              choices: [{ n: '確認解約', hint: '拿回 ' + W.nc(t.p + early), run: function () { var r = acct.tdBreak(i, 'counter'); if (r.ok) { if (done) done(true); draw('', '已經解約，' + W.nc(t.p + r.int) + ' 回到活期。'); } else draw(r.err); } }, { n: '先不要', hint: '繼續放著', run: function () {} }] });
          } }));
      });
      if (!counter) return;
      h.body.appendChild(sec('新增一筆定存'));
      h.body.appendChild(N().chips(R.BANK.TD.map(function (t) { return [t[0], t[0] + ' 天 · 年利率 ' + (t[1] * 100).toFixed(1) + '%']; }), days, function (v) { days = v; upd(amt.get()); }));
      function upd(v) {
        var it = v ? R.tdInt({ p: v, r: R.tdRate(days), n: days }) : 0;
        sum.textContent = v >= R.BANK.TDMIN ? '存 ' + W.nc(v) + '，' + days + ' 天後（' + dayText(s2.day + days) + '）拿回本金和利息 ' + W.nc(it) + '。提前解約只算活期利息。' : '最少 ' + W.nc(R.BANK.TDMIN) + '；錢是從活期帳戶轉進去的。';
        if (go) go.disabled = !(v >= R.BANK.TDMIN);
      }
      amt = amount({ max: function () { var y = B(); return Math.min(y.cur, R.BANK.TDCAP - tdSum(y)); }, presets: [1000, 5000, 10000], onChange: upd });
      h.body.appendChild(amt.el); h.body.appendChild(sum);
      go = N().btn('確認存入定存（' + R.BANK.MIN.td + ' 分鐘）', function () { var v = amt.get(), r = acct.tdOpen(v, days, 'counter'); if (r.ok) { beep('ok'); if (done) done(true); draw('', '定存辦好了：' + W.nc(v) + '，' + days + ' 天。'); } else draw(r.err); }, { primary: true, dis: true });
      h.foot([go]); upd(0);
    }
    draw();
    return h;
  }
  function autoRow(draw) {
    var x = B();
    return row({ icon: '🔁', title: '新帳單預設自動扣款', sub: x.autoAll ? '到期那天先扣活期帳戶，不夠再扣身上的霓幣' : '關閉：每一筆自己決定什麼時候繳', right: x.autoAll ? '開' : '關', k: 'autoall', run: function () { acct.setAutoAll(!B().autoAll); draw(); } });
  }
  // 櫃台（取號機、人工櫃檯、帳戶終端）
  function uiCounter(ctx) {
    var s = ensure(); if (!s) return outside('中央銀行');
    if (!at(ctx)) return whereSheet('中央銀行櫃台', 'bank.counter', '開戶、大額存提款和定存要到櫃台辦理。開戶之後，日常的轉帳和繳費用手機銀行就可以了。', [B().open ? row({ icon: '📱', title: '打開手機銀行', sub: '轉帳、帳單、明細', run: function () { uiBankApp({}); } }) : null]);
    var changed = false, mode = argMode(ctx), ticket = 'A' + pad(W.hash('tk|' + s.day + '|' + Math.floor(s.min / 5)) % 180 + 12, 3);
    var h = sheet('counter', { kick: 'NEON CENTRAL BANK', title: '中央銀行 · 櫃台', sub: '號碼牌 ' + ticket + ' · 請選擇要辦的業務', onClose: function () { fin(ctx, changed); } });
    function redo() { changed = true; draw(); }
    function draw(err, okText) {
      var s2 = city(), x = B();
      h.clear();
      if (err) h.body.appendChild(msg(err)); if (okText) h.body.appendChild(msg(okText, 'ok'));
      if (!x.open) {
        h.body.appendChild(N().p('第一次來嗎？開一個活期帳戶不用錢。開了之後，ATM、手機銀行、定存、貸款和帳單自動扣款都可以用。'));
        h.body.appendChild(N().kv([['需要時間', R.BANK.MIN.open + ' 分鐘'], ['費用', W.nc(0)], ['活期利息', '年利率 ' + (R.BANK.RATE * 100).toFixed(1) + '%，每天計息'], ['你會拿到', '帳號、電子存摺、信用分數 ' + R.CR.START + ' 分起']]));
        h.foot([N().btn('開戶（' + R.BANK.MIN.open + ' 分鐘）', function () { var r = acct.open('counter'); if (r.ok) { beep('win'); changed = true; draw('', '開戶完成！帳號 ' + B().no + '。'); } else draw(r.err); }, { primary: true })]);
        return;
      }
      h.body.appendChild(acctTiles(s2, x));
      h.body.appendChild(row({ icon: '📥', title: '存款', sub: '身上的霓幣 → 活期（' + R.BANK.MIN.counter + ' 分鐘，沒有上限）', k: 'in', dis: s2.coin < 1, why: '身上沒有霓幣可以存', run: function () { txSheet('in', 'counter', redo); } }));
      h.body.appendChild(row({ icon: '📤', title: '提款', sub: '活期 → 身上的霓幣（' + R.BANK.MIN.counter + ' 分鐘）', k: 'out', dis: x.cur < 1, why: '活期帳戶裡沒有錢', run: function () { txSheet('out', 'counter', redo); } }));
      h.body.appendChild(row({ icon: '🔒', title: '定期存款', sub: x.td.length ? x.td.length + ' 筆，合計 ' + W.nc(tdSum(x)) : '30／90／180 天，利率比活期高', k: 'td', run: function () { tdSheet(true, redo); } }));
      h.body.appendChild(row({ icon: '📒', title: '帳戶明細與資產', sub: '帳號 ' + x.no, k: 'log', run: function () { assetsSheet(); } }));
      h.body.appendChild(row({ icon: '📮', title: '帳單與自動扣款', sub: bill.list().length ? bill.list().length + ' 筆待繳' : '目前沒有待繳的帳單', k: 'bills', run: function () { uiBill({ venue: ctx.venue, done: redo }); } }));
      h.body.appendChild(autoRow(draw));
      h.body.appendChild(N().note('存款受新霓市中央銀行保管，只能在遊戲裡使用。貸款請到旁邊的貸款專區。'));
    }
    draw();
    if (B().open && (mode === 'log' || mode === 'terminal' || mode === 'assets' || mode === 'record')) assetsSheet();
    else if (B().open && mode === 'td') tdSheet(true, redo);
    return h;
  }
  function uiAtm(ctx) {
    var s = ensure(); if (!s) return outside('ATM');
    if (!at(ctx)) return whereSheet('ATM', 'bank.atm', 'ATM 要走到機器前面才能用：查詢、存款、提款，每筆 2 分鐘。', [B().open ? row({ icon: '📱', title: '改用手機銀行', sub: '每天可以轉 ' + W.nc(R.BANK.PHONE), run: function () { uiBankApp({}); } }) : null]);
    var changed = false, peek = false, h = sheet('atm', { kick: 'ATM', title: '自動櫃員機', sub: '查詢、存款、提款', onClose: function () { fin(ctx, changed); } });
    function redo() { changed = true; draw(); }
    function draw() {
      var s2 = city(), x = B();
      h.clear();
      if (!x.open) {
        h.body.appendChild(msg('這台 ATM 讀不到你的帳戶。'));
        h.body.appendChild(N().p('你還沒有銀行帳戶。先到' + whereText('bank.counter') + '的櫃台開戶（不用錢，10 分鐘），之後每一台 ATM 都可以用。'));
        return;
      }
      h.body.appendChild(tiles([['活期餘額', W.nc(x.cur), '', 1], ['身上的霓幣', W.nc(s2.coin)], ['單筆上限', W.nc(R.BANK.ATM)]]));
      h.body.appendChild(row({ icon: '🔎', title: '查詢', sub: peek ? '收起明細' : '餘額與最近 5 筆明細', k: 'peek', run: function () { peek = !peek; draw(); } }));
      if (peek) {
        var list = el('div', { class: 'nm-list' });
        x.log.slice().reverse().slice(0, 5).forEach(function (e) { list.appendChild(li(e[2], dayText(e[0]), e[1] ? signed(e[1]) : '—', e[1] > 0 ? 'nm-dn' : '', '餘 ' + W.nc(e[3]))); });
        h.body.appendChild(list);
        h.body.appendChild(N().kv([['帳號', x.no], ['定期存款', W.nc(tdSum(x))], ['貸款餘額', W.nc(loanSum(x))]]));
      }
      h.body.appendChild(row({ icon: '📥', title: '存款', sub: '2 分鐘', k: 'in', dis: s2.coin < 1, why: '身上沒有霓幣可以存', run: function () { txSheet('in', 'atm', redo); } }));
      h.body.appendChild(row({ icon: '📤', title: '提款', sub: '2 分鐘', k: 'out', dis: x.cur < 1, why: '活期帳戶裡沒有錢', run: function () { txSheet('out', 'atm', redo); } }));
      h.body.appendChild(N().note('單筆超過 ' + W.nc(R.BANK.ATM) + ' 或要辦定存，請到櫃台。'));
    }
    draw();
    return h;
  }
  // 手機銀行（NEON BANK App）
  function uiBankApp(ctx) {
    var s = ensure(); if (!s) return outside('NEON BANK');
    var h = sheet('bankapp', { kick: 'NEON BANK', title: '手機銀行', sub: W.cal(s.day).text, onClose: function () { fin(ctx, false); } });
    function draw() {
      var s2 = city(), x = B(), due = bill.list(), left = viaMax(x, 'phone', s2.day);
      h.clear();
      if (!x.open) {
        h.body.appendChild(N().p('你還沒有銀行帳戶。到' + whereText('bank.counter') + '的櫃台開戶（不用錢，10 分鐘），手機銀行就會啟用。'));
        h.body.appendChild(row({ icon: '📮', title: '帳單中心', sub: due.length ? due.length + ' 筆待繳，可以先用身上的霓幣繳' : '目前沒有待繳的帳單', k: 'bills', run: function () { uiBill({ done: draw }); } }));
        return;
      }
      h.body.appendChild(acctTiles(s2, x));
      h.body.appendChild(row({ icon: '📥', title: '轉入活期', sub: '身上的霓幣 → 活期，今天還能轉 ' + W.nc(left), k: 'in', dis: s2.coin < 1 || left < 1, why: left < 1 ? '今天的手機轉帳額度用完了，明天再轉或到 ATM' : '身上沒有霓幣可以存', run: function () { txSheet('in', 'phone', draw); } }));
      h.body.appendChild(row({ icon: '📤', title: '轉出到錢包', sub: '活期 → 身上的霓幣', k: 'out', dis: x.cur < 1 || left < 1, why: left < 1 ? '今天的手機轉帳額度用完了，明天再轉或到 ATM' : '活期帳戶裡沒有錢', run: function () { txSheet('out', 'phone', draw); } }));
      h.body.appendChild(row({ icon: '📮', title: '帳單中心', sub: due.length ? due[0].n + '，' + R.dueText(due[0], s2.day) : '目前沒有待繳的帳單', right: due.length ? due.length + ' 筆' : '›', k: 'bills', run: function () { uiBill({ done: draw }); } }));
      h.body.appendChild(row({ icon: '🔒', title: '定期存款', sub: x.td.length ? x.td.length + ' 筆，合計 ' + W.nc(tdSum(x)) : '還沒有定存', k: 'td', run: function () { tdSheet(false); } }));
      h.body.appendChild(row({ icon: '🤝', title: '貸款', sub: x.loans.length ? x.loans.length + ' 筆，餘額 ' + W.nc(loanSum(x)) : '查看額度與試算', k: 'loan', run: function () { uiLoan({ done: draw }); } }));
      h.body.appendChild(row({ icon: '📒', title: '帳戶明細', sub: '帳號 ' + x.no, k: 'log', run: function () { logSheet(); } }));
      h.body.appendChild(row({ icon: '🏢', title: '企業帳戶', sub: '自己的店或公司的收支摘要', k: 'biz', run: function () { uiBiz({}); } }));
      h.body.appendChild(autoRow(draw));
    }
    draw();
    return h;
  }
  // 貸款專區
  var LOAN_ICON = { life: '🧺', home: '🏠', biz: '🏪' };
  function uiLoan(ctx) {
    var s = ensure(); if (!s) return outside('貸款專區');
    var desk = at(ctx), changed = false, h = sheet('loan', { kick: 'NEON CENTRAL BANK', title: '貸款專區', sub: desk ? '申請、試算、提前還款' : '查看與還款（申請要到現場）', onClose: function () { fin(ctx, changed); } });
    function draw(err, okText) {
      var s2 = city(), x = B(), offers = loan.offers(), c = loanCtx(s2);
      h.clear();
      if (err) h.body.appendChild(msg(err)); if (okText) h.body.appendChild(msg(okText, 'ok'));
      h.body.appendChild(tiles([['信用分數', x.open ? x.cr + ' · ' + R.crLabel(x.cr) : '開戶後可以查詢'], ['最近 30 天工作入帳', W.nc(c.income)]]));
      if (x.open) h.body.appendChild(N().bar((x.cr - R.CR.MIN) / (R.CR.MAX - R.CR.MIN) * 100));
      if (x.loans.length) {
        h.body.appendChild(sec('我的貸款'));
        x.loans.forEach(function (ln) {
          var L = R.LOANS[ln.k], bi = loanBillIdx(x, ln.seq), pb = bi >= 0 ? x.bills[bi] : null;
          h.body.appendChild(hbar(L.n + '（年利率 ' + (ln.r / 100).toFixed(1) + '%）', '還剩 ' + W.nc(ln.p) + '／' + W.nc(ln.p0), (1 - ln.p / ln.p0) * 100, '#7FE3B0'));
          h.body.appendChild(N().kv([['已繳期數', ln.paid + '／' + ln.n + ' 期'], ['下一期', pb ? W.nc(pb.amt) + '，' + R.dueText(pb, s2.day) : '約 ' + dayText(ln.nx) + ' 到期，前 7 天出帳'], ['累計中的利息', W.nc(Math.floor(ln.acc / 1000))], ['現在全部還清', W.nc(loan.payoff(ln.k))]]));
          h.body.appendChild(row({ icon: '💸', title: '提前還款', sub: '多還本金，之後的利息就變少；沒有違約金', k: 'repay-' + ln.k, run: function () { repaySheet(ln.k, desk ? 'desk' : 'phone', function (t) { changed = true; draw('', t); }); } }));
        });
      }
      h.body.appendChild(sec('可以申請的貸款'));
      offers.forEach(function (o) {
        if (o.active) return;
        h.body.appendChild(row({ icon: LOAN_ICON[o.kind], title: o.n, sub: o.max ? '額度 ' + W.nc(o.max) + ' · 年利率 ' + (o.rate / 100).toFixed(1) + '%' + (desk ? '' : ' · 申請要到貸款專區') : o.blurb, right: o.max ? '›' : '', k: 'apply-' + o.kind,
          dis: !o.max || !desk, why: !o.max ? o.why : '額度 ' + W.nc(o.max) + '，申請要到' + whereText('bank.loan'),
          run: function () { applySheet(o, function (t) { changed = true; draw('', t); }); } }));
      });
      if (x.crl.length) {
        h.body.appendChild(sec('信用紀錄'));
        var list = el('div', { class: 'nm-list' });
        x.crl.slice().reverse().slice(0, 6).forEach(function (e) { list.appendChild(li(e[2], dayText(e[0]), (e[1] > 0 ? '+' : '') + e[1], e[1] > 0 ? 'nm-dn' : 'nm-warn')); });
        h.body.appendChild(list);
      }
      h.body.appendChild(N().note('利息照還沒還的本金每天計算，可以隨時提前還。每 30 天一期，到期前 7 天出帳，預設從活期帳戶自動扣繳。逾期只會影響信用分數和之後能借的額度，不會有人來催討。'));
    }
    draw();
    return h;
  }
  function applySheet(o, done) {
    var L = R.LOANS[o.kind], months = o.terms[Math.min(1, o.terms.length - 1)], sum = el('div'), amt, go;
    var h = sheet('loanapply', { kick: '貸款專區', title: L.n, sub: L.blurb });
    function upd(v) {
      var p = v >= L.min ? R.loanPlan(v, months, o.rate) : null;
      sum.textContent = '';
      if (p) sum.appendChild(N().kv([['你會收到', W.nc(v) + '（撥到身上的霓幣）'], ['每期本金', W.nc(p.per) + ' × ' + months + ' 期'], ['第一期大約', W.nc(p.first) + '（含利息 ' + W.nc(p.firstInt) + '）'], ['總利息大約', W.nc(p.totalInt)], ['第一期繳款日', dayText(city().day + 30)]]));
      else sum.appendChild(N().note('金額要是 100 的倍數，最少 ' + W.nc(L.min) + '。'));
      if (go) go.disabled = !(p && v % 100 === 0);
    }
    function draw(err) {
      h.clear();
      if (err) h.body.appendChild(msg(err));
      h.body.appendChild(N().kv([['可借額度', W.nc(o.max)], ['年利率', (o.rate / 100).toFixed(1) + '%（照日計息）'], ['辦理時間', R.BANK.MIN.loan + ' 分鐘']]));
      h.body.appendChild(sec('分幾期還'));
      h.body.appendChild(N().chips(o.terms.map(function (t) { return [t, t + ' 期（' + t * 30 + ' 天）']; }), months, function (v) { months = v; upd(amt.get()); }));
      h.body.appendChild(sec('借多少'));
      amt = amount({ max: o.max, presets: [1000, 5000, 10000], allText: '最高額度', onChange: upd });
      h.body.appendChild(amt.el); h.body.appendChild(sum);
      h.body.appendChild(N().note('借來的錢要還：每期從活期帳戶自動扣繳，餘額不夠會改扣身上的霓幣，都不夠就記為逾期。逾期只影響信用分數與之後的額度。'));
      go = N().btn('確認簽約（' + R.BANK.MIN.loan + ' 分鐘）', function () { var v = amt.get(), r = loan.apply(o.kind, v, months, 'desk'); if (r.ok) { beep('ok'); h.close(); done(L.n + '核准了，' + W.nc(v) + ' 已經撥到身上。'); } else draw(r.err); }, { primary: true, dis: true });
      h.foot([go]); upd(0);
    }
    draw();
    return h;
  }
  function repaySheet(kind, via, done) {
    var L = R.LOANS[kind], sum = N().note(''), amt, go;
    var h = sheet('loanrepay', { kick: '貸款專區', title: '提前還款', sub: L.n });
    function draw(err) {
      var s = city(), x = B(), ln = loanOf(x, kind);
      h.clear();
      if (!ln) { h.body.appendChild(msg('這筆貸款已經還清了。', 'ok')); return; }
      var bi = loanBillIdx(x, ln.seq), pPrin = bi >= 0 ? x.bills[bi].meta.prin : 0, iw = Math.floor(ln.acc / 1000), payoff = loan.payoff(kind), maxA = Math.max(0, ln.p - Math.max(pPrin, 1));
      if (err) h.body.appendChild(msg(err));
      h.body.appendChild(N().kv([['還沒還的本金', W.nc(ln.p)], ['累計中的利息', W.nc(iw)], ['全部還清要', W.nc(payoff)], ['身上的霓幣', W.nc(s.coin)], ['需要時間', via === 'desk' ? R.BANK.MIN.desk + ' 分鐘' : '馬上完成']]));
      h.body.appendChild(row({ icon: '✅', title: '全部還清', sub: s.coin >= payoff ? '付 ' + W.nc(payoff) + '，這筆貸款就結束了' : '', right: W.nc(payoff), k: 'all', once: true, dis: s.coin < payoff, why: '身上的霓幣不夠，還差 ' + W.nc(payoff - s.coin), run: function () { var r = loan.repay(kind, 'all', via); if (r.ok) { beep('win'); h.close(); done(L.n + '還清了，辛苦了。'); } else draw(r.err); } }));
      if (maxA < 100) return;
      h.body.appendChild(sec('只多還一部分本金'));
      function upd(v) { sum.textContent = v >= 100 ? '這次付 ' + W.nc(v + iw) + '（本金 ' + W.nc(v) + '＋利息 ' + W.nc(iw) + '），還剩本金 ' + W.nc(ln.p - v) + '。' : '一次至少多還 100 NC。'; if (go) go.disabled = !(v >= 100); }
      amt = amount({ max: function () { return Math.min(maxA, Math.max(0, city().coin - iw)); }, presets: [100, 1000, 5000], allText: '最多', onChange: upd });
      h.body.appendChild(amt.el); h.body.appendChild(sum);
      go = N().btn('確認還款', function () { var v = amt.get(), r = loan.repay(kind, v, via); if (r.ok) { beep('ok'); h.close(); done('已經多還 ' + W.nc(v) + ' 本金。'); } else draw(r.err); }, { primary: true, dis: true });
      h.foot([go]); upd(0);
    }
    draw();
    return h;
  }
  // 帳單中心（電子帳單機、手機）
  var SRC_NAME = { money: '中央銀行', housing: '住宅', home: '住宅', school: '學校', biz: '企業', career: '工作', travel: '旅遊', mall: '商城', pets: '寵物' };
  function uiBill(ctx) {
    var s = ensure(); if (!s) return outside('帳單中心');
    var via = at(ctx) ? 'machine' : 'phone', changed = false, tab = 'due';
    var h = sheet('bills', { kick: via === 'machine' ? 'NEON CENTRAL BANK' : 'NEON BANK', title: '帳單中心', sub: via === 'machine' ? '電子帳單機 · 繳費每筆 2 分鐘' : '查詢與繳費', onClose: function () { fin(ctx, changed); } });
    function draw(err, okText) {
      var s2 = city(), x = B(), due = bill.list(), paid = bill.list('paid'), tot = due.reduce(function (a, b) { return a + b.amt; }, 0);
      h.clear();
      if (err) h.body.appendChild(msg(err)); if (okText) h.body.appendChild(msg(okText, 'ok'));
      h.body.appendChild(tiles([['待繳合計', W.nc(tot)], ['身上的霓幣', W.nc(s2.coin)]]));
      h.body.appendChild(N().chips([['due', '待繳 ' + due.length], ['paid', '已繳 ' + paid.length]], tab, function (v) { tab = v; draw(); }));
      if (tab === 'paid') {
        var list = el('div', { class: 'nm-list' });
        paid.forEach(function (p) { list.appendChild(li(p.n, dayText(p.day) + ' · ' + (p.from === 'acct' ? '活期帳戶' : '身上的霓幣') + (p.late ? ' · 晚了 ' + p.late + ' 天' : ' · 準時'), W.nc(p.amt), p.late ? 'nm-warn' : '')); });
        h.body.appendChild(paid.length ? list : N().note('還沒有繳過的帳單。'));
        return;
      }
      if (!due.length) h.body.appendChild(N().note('目前沒有待繳的帳單。房租、水電、學費和貸款分期出帳之後會出現在這裡，到期前 3 天手機會提醒。'));
      due.forEach(function (b) {
        h.body.appendChild(row({ icon: b.late ? '⏰' : b.auto ? '🔁' : '🧾', title: b.n, sub: (SRC_NAME[b.src] || '帳單') + ' · ' + R.dueText(b, s2.day) + (b.auto ? ' · 自動扣款' : ''), right: W.nc(b.amt), tone: b.late ? 'nm-warn' : '', k: 'bill-' + b.key, run: function () { billSheet(b.key, via, function (t) { changed = true; draw('', t); }); } }));
      });
      if (x.open) h.body.appendChild(autoRow(draw));
      if (due.some(function (b) { return b.late; })) h.body.appendChild(N().note('過了繳款日的帳單會讓信用分數慢慢下降；繳清就不會再扣，之後準時繳款分數會回來。'));
    }
    draw();
    return h;
  }
  function billSheet(key, via, done) {
    var h = sheet('bill', { kick: '帳單中心', title: '帳單', sub: '' });
    function draw(err) {
      var s = city(), x = B(), b = bill.get(key);
      h.clear();
      if (!b) { h.body.appendChild(msg('這筆帳單已經處理好了。', 'ok')); return; }
      h.setTitle(b.n, (SRC_NAME[b.src] || '帳單') + ' · ' + R.dueText(b, s.day));
      if (err) h.body.appendChild(msg(err));
      h.body.appendChild(tiles([['應繳金額', W.nc(b.amt), b.late ? 'nm-warn' : '', 1], ['繳款期限', dayText(b.due)], ['類別', b.loan ? '貸款分期' : R.CATS[b.cat][0]], ['身上的霓幣', W.nc(s.coin)], ['活期餘額', x.open ? W.nc(x.cur) : '還沒開戶']]));
      if (via === 'machine') h.body.appendChild(N().note('在帳單機繳費每筆 ' + R.BANK.MIN.bill + ' 分鐘。'));
      h.body.appendChild(row({ icon: '👛', title: '用身上的霓幣繳', sub: '繳完剩 ' + W.nc(s.coin - b.amt), right: W.nc(b.amt), k: 'pay-wallet', once: true, dis: s.coin < b.amt, why: '身上的霓幣不夠，還差 ' + W.nc(b.amt - s.coin), run: function () { var r = bill.pay(key, { from: 'wallet', via: via }); if (r.ok) { beep('ok'); h.close(); done('已繳清：' + b.n + '。'); } else draw(r.err); } }));
      h.body.appendChild(row({ icon: '🏦', title: '用活期帳戶繳', sub: '繳完剩 ' + W.nc(x.cur - b.amt), right: W.nc(b.amt), k: 'pay-acct', once: true, dis: !x.open || x.cur < b.amt, why: !x.open ? '還沒有銀行帳戶' : '活期餘額不夠，還差 ' + W.nc(b.amt - x.cur), run: function () { var r = bill.pay(key, { from: 'acct', via: via }); if (r.ok) { beep('ok'); h.close(); done('已從活期帳戶繳清：' + b.n + '。'); } else draw(r.err); } }));
      if (b.loan) h.body.appendChild(row({ icon: '🔁', title: '到期自動扣款', sub: '貸款分期照合約固定自動扣款', right: '固定', k: 'auto', dis: true, why: '貸款分期照合約固定自動扣款：到期那天先扣活期帳戶，不夠再扣身上的霓幣，之後每天再試一次' }));
      else h.body.appendChild(row({ icon: '🔁', title: '到期自動扣款', sub: b.auto ? '到期那天先扣活期帳戶，不夠再扣身上的霓幣' : '關閉：要自己來繳', right: b.auto ? '開' : '關', k: 'auto', run: function () { bill.auto(key, !b.auto); draw(); } }));
    }
    draw();
    return h;
  }
  // 企業服務窗口：自己的店或公司的收支摘要與帳單
  function uiBiz(ctx) {
    var s = ensure(); if (!s) return outside('企業服務');
    var changed = false, via = at(ctx) ? 'machine' : 'phone', h = sheet('bankbiz', { kick: 'NEON CENTRAL BANK', title: '企業服務窗口', sub: '企業帳戶摘要與應付款', onClose: function () { fin(ctx, changed); } });
    function draw(err, okText) {
      var s2 = city(), w = WL(), list = [], Bz = G.NeonBiz, i, d, box, ins = [], outs = [], inc = 0, cost = 0, due;
      try { list = Bz && typeof Bz.list === 'function' ? Bz.list() || [] : []; } catch (e) { list = []; }
      h.clear();
      if (err) h.body.appendChild(msg(err)); if (okText) h.body.appendChild(msg(okText, 'ok'));
      if (!list.length) {
        h.body.appendChild(N().p(Bz ? '你名下還沒有登記的店或公司。' : '企業登記的系統還在' + W.SOON + '，所以目前沒有企業帳戶可以看。'));
        h.body.appendChild(N().note('到霓虹中心的創業服務中心登記之後，這裡會整理每天的營業收入、成本和應付帳款。企業貸款在旁邊的貸款專區辦理。'));
      } else {
        h.body.appendChild(sec('名下的企業'));
        list.forEach(function (b) { h.body.appendChild(li(b.n || '我的店', (b.kind || '') + (b.stage ? ' · ' + b.stage : ''), '', '')); });
      }
      ins = R.series(w, s2.day, 14, function (b) { return b.biz ? b.biz[0] : 0; }); outs = R.series(w, s2.day, 14, function (b) { return b.bizc ? b.bizc[1] : 0; });
      for (i = 0; i < 14; i++) { inc += ins[i]; cost += outs[i]; }
      if (list.length || inc || cost) {
        h.body.appendChild(sec('最近 14 天的營業收支'));
        h.body.appendChild(tiles([['營業收入', W.nc(inc)], ['營業成本', W.nc(cost)], ['淨收益', signed(inc - cost), inc - cost < 0 ? 'nm-warn' : '', 1]]));
        h.body.appendChild(canvas(716, 260, '最近 14 天的營業收入與成本', function (c, cw, ch) { drawBars(c, cw, ch, ins, outs, s2.day > 13 ? dayText(s2.day - 13) : '', '今天'); }));
        h.body.appendChild(N().note('數字來自帳本裡企業系統記的每一筆訂單、進貨、薪資與租金；沒有營業就不會有收入。'));
      }
      due = bill.list().filter(function (b) { return b.src === 'biz'; });
      h.body.appendChild(sec('企業應付款（' + due.length + '）'));
      if (!due.length) h.body.appendChild(N().note('目前沒有企業的待繳帳單。'));
      due.forEach(function (b) { h.body.appendChild(row({ icon: b.late ? '⏰' : '🧾', title: b.n, sub: R.dueText(b, s2.day) + (b.auto ? ' · 自動扣款' : ''), right: W.nc(b.amt), tone: b.late ? 'nm-warn' : '', k: 'bill-' + b.key, run: function () { billSheet(b.key, via, function (t) { changed = true; draw('', t); }); } })); });
      h.body.appendChild(row({ icon: '🏪', title: '創業貸款', sub: '額度與利率在貸款專區', k: 'loan', run: function () { uiLoan({ venue: ctx.venue, done: function () { draw(); } }); } }));
    }
    draw();
    return h;
  }

  // ================= 畫面：證券交易所 =================
  function chgTone(v) { return v > 0 ? 'nm-up' : v < 0 ? 'nm-dn' : 'nm-dim'; }
  function chgText(v) { return v > 0 ? '▲ ' + (v * 100).toFixed(1) + '%' : v < 0 ? '▼ ' + (-v * 100).toFixed(1) + '%' : '— 平盤'; }
  function stockRow(c, x, run) {
    var ch = change(c.id), hd = x.hold[c.id], r = row({ title: c.id + ' ' + c.n, sub: SECN[c.sec] + (hd && hd[0] ? ' · 持有 ' + hd[0] + ' 股' : ''), right: price(c.id) + '　' + chgText(ch), tone: chgTone(ch), k: 'stk-' + c.id, run: run });
    r.insertBefore(el('span', { html: spark(hist(c.id, 14), ch >= 0), 'aria-hidden': 'true', style: { flex: 'none', lineHeight: '0' } }), r.querySelector('.rr'));
    return r;
  }
  function tradeWhy(s, via) {
    if (S().open) return '';
    return via === 'desk' ? '先在這裡開證券戶' : '要先到' + whereText('stock.trade') + '開證券戶';
  }
  // 行情大屏（也是手機的 NEON STOCK）
  function uiBoard(ctx) {
    var s = ensure(); if (!s) return outside('證券行情');
    var via = at(ctx) ? 'desk' : 'phone', sector = '', changed = false;
    var h = sheet('board', { kick: 'NEON STOCK', title: via === 'desk' ? '行情大屏' : '證券行情', sub: '虛構市場 · 只用 NC · 不能兌現', onClose: function () { fin(ctx, changed); } });
    function draw() {
      var s2 = city(), x = stkState(), idx = index(), prev = s2.day > 1 ? index(s2.day - 1) : idx, ch = prev ? (idx - prev) / prev : 0, n = Math.min(60, s2.day), ys = [], d, hs = holdings();
      for (d = s2.day - n + 1; d <= s2.day; d++) ys.push(index(d));
      h.clear();
      h.body.appendChild(tiles([['新霓綜合指數', String(idx), '', 0], ['今天', chgText(ch), chgTone(ch)]]));
      h.body.appendChild(canvas(716, 300, '新霓綜合指數最近 ' + n + ' 天的走勢', function (c, cw, chh) { drawLine(c, cw, chh, ys, { l: dayText(s2.day - n + 1), r: '今天', ref: 1000 }); }));
      h.body.appendChild(N().note('紅色 ▲ 是漲、綠色 ▼ 是跌。每檔股票每天只有一個價格，當天不會變動；虛線是開市第一天的 1000 點。'));
      h.body.appendChild(row({ icon: '💼', title: '我的持股與下單', sub: S().open ? (hs.length ? hs.length + ' 檔，市值 ' + W.nc(stockValue()) : '還沒有持股') : tradeWhy(s2, via), k: 'trade', run: function () { uiTrade({ venue: ctx.venue, done: function (c) { if (c) changed = true; draw(); } }); } }));
      h.body.appendChild(row({ icon: '📑', title: '公司簡報', sub: R.STOCKS.length + ' 家公司的營運摘要', k: 'report', run: function () { uiReport({ venue: ctx.venue }); } }));
      h.body.appendChild(sec('今日行情'));
      h.body.appendChild(N().chips([['', '全部']].concat(R.SECTORS.map(function (sc) { return [sc[0], sc[1]]; })), sector, function (v) { sector = v; draw(); }));
      R.STOCKS.forEach(function (c) { if (sector && c.sec !== sector) return; h.body.appendChild(stockRow(c, x, function () { stockSheet(c.id, via, function () { changed = true; draw(); }); })); });
      h.body.appendChild(N().note(FAKE()));
    }
    draw();
    return h;
  }
  // 單一股票：走勢、數據、持股、買賣入口
  function stockSheet(id, via, done) {
    var c = STK[id], range = 30, h = sheet('stock', { kick: 'NEON STOCK · ' + c.id, title: c.n, sub: SECN[c.sec] + ' · ' + distName(c.dist) });
    function draw() {
      var s = city(), x = stkState(), px = price(id), ch = change(id), n = Math.min(range, s.day), ys = hist(id, n), hd = x.hold[id], nd = R.nextDiv(c, s.day), why = tradeWhy(s, via), w30 = hist(id, Math.min(30, s.day));
      h.clear();
      h.body.appendChild(tiles([['今天的價格', W.nc(px), '', 1], ['比昨天', chgText(ch), chgTone(ch)], ['30 天高／低', Math.max.apply(null, w30) + '／' + Math.min.apply(null, w30)]]));
      h.body.appendChild(N().chips([[30, '30 天'], [90, '90 天'], [180, '180 天']], range, function (v) { range = v; draw(); }));
      h.body.appendChild(canvas(716, 320, c.n + '最近 ' + n + ' 天的股價', function (cv, cw, chh) { drawLine(cv, cw, chh, ys, { l: dayText(s.day - n + 1), r: '今天', color: ys[ys.length - 1] >= ys[0] ? '#FF8FA3' : '#7FE3B0', fill: ys[ys.length - 1] >= ys[0] ? 'rgba(255,143,163,.28)' : 'rgba(127,227,176,.28)' }); }));
      if (R.splitF(id, s.day) !== R.splitF(id, Math.max(1, s.day - n + 1))) h.body.appendChild(N().note('這段期間有過股票分割或合併，圖上的價格已經換算成現在的股數。'));
      h.body.appendChild(N().kv([['配息', c.y > 0 ? '每 ' + R.DIVGAP + ' 天一次，約股價的 ' + (c.y * 100).toFixed(1) + '%' : '不配息'], ['下次除息日', nd ? dayText(nd) + '（當天股價會扣掉股利）' : '—'], ['手續費', '買賣各 ' + (R.FEE * 100).toFixed(1) + '%，最少 ' + W.nc(R.FEEMIN)]]));
      if (hd && hd[0]) {
        var pl = hd[0] * px - hd[1];
        h.body.appendChild(sec('我的持股'));
        h.body.appendChild(tiles([['股數', hd[0] + ' 股'], ['平均成本', (hd[1] / hd[0]).toFixed(1)], ['市值', W.nc(hd[0] * px)], ['未實現損益', signed(pl), pl > 0 ? 'nm-up' : pl < 0 ? 'nm-dn' : '']]));
      }
      var bwhy = why || (lateLoan(B(), s.day) ? '有逾期的貸款分期還沒繳，先繳清再買股票' : '');
      h.body.appendChild(row({ icon: '🛒', title: '買進', sub: '用身上的霓幣', k: 'buy', dis: !!bwhy, why: bwhy, run: function () { orderSheet(id, 'buy', via, function () { if (done) done(); draw(); }); } }));
      h.body.appendChild(row({ icon: '💰', title: '賣出', sub: hd && hd[0] ? '持有 ' + hd[0] + ' 股' : '', k: 'sell', dis: !!why || !(hd && hd[0]), why: why || '沒有持股可以賣', run: function () { orderSheet(id, 'sell', via, function () { if (done) done(); draw(); }); } }));
      h.body.appendChild(row({ icon: '📑', title: '公司簡報', sub: c.blurb, k: 'rep', run: function () { reportSheet(id, via); } }));
      h.body.appendChild(row({ icon: x.watch.indexOf(id) >= 0 ? '★' : '☆', title: x.watch.indexOf(id) >= 0 ? '已加入自選' : '加入自選', sub: '自選的股票會排在下單畫面最上面', right: x.watch.indexOf(id) >= 0 ? '移除' : '加入', k: 'watch', run: function () { stock.watch(id, S().watch.indexOf(id) < 0); draw(); } }));
      h.body.appendChild(N().note(FAKE()));
    }
    draw();
    return h;
  }
  function maxBuy(coin, px) { var n = Math.min(R.MAXN, Math.floor(R.MAXORDER / px), Math.floor(coin / px)); while (n > 0 && n * px + R.fee(n * px) > coin) n--; return Math.max(0, n); }
  // 下單：side 'buy'|'sell'
  function orderSheet(id, side, via, done) {
    var c = STK[id], sum = el('div'), amt, go;
    var h = sheet('order', { kick: 'NEON STOCK · ' + c.id, title: (side === 'buy' ? '買進 ' : '賣出 ') + c.n, sub: '今天的價格 ' + W.nc(price(id)) + '，整天不變' });
    function lim() { var s = city(), hd = S().hold[id]; return side === 'buy' ? maxBuy(s.coin, price(id)) : (hd ? hd[0] : 0); }
    function upd(n) {
      var s = city(), px = price(id), hd = S().hold[id] || [0, 0], q;
      sum.textContent = '';
      if (!(n > 0)) { sum.appendChild(N().note(lim() ? '輸入股數，或點快速鍵。最多 ' + lim() + ' 股。' : side === 'buy' ? '身上的霓幣連 1 股加手續費都不夠。' : '沒有持股可以賣。')); if (go) go.disabled = true; return; }
      if (side === 'buy') { q = R.buy(hd, n, px); sum.appendChild(N().kv([['單價 × 股數', px + ' × ' + n + ' ＝ ' + W.nc(q.gross)], ['手續費', W.nc(q.fee)], ['總共付出', W.nc(q.cost)], ['買完身上剩', W.nc(s.coin - q.cost)], ['買完持有', q.hold[0] + ' 股，均價 ' + (q.hold[1] / q.hold[0]).toFixed(1)]])); if (go) go.disabled = q.cost > s.coin; }
      else { q = R.sell(hd, n, px); sum.appendChild(N().kv([['單價 × 股數', px + ' × ' + n + ' ＝ ' + W.nc(q.gross)], ['手續費', W.nc(q.fee)], ['實際收到', W.nc(q.net)], ['這次的損益', signed(q.real) + '（含買賣手續費）'], ['賣完持有', q.hold[0] + ' 股']])); if (go) go.disabled = q.net <= 0; }
    }
    function draw(err) {
      var s = city(), hd = S().hold[id];
      h.clear();
      if (err) h.body.appendChild(msg(err));
      h.body.appendChild(N().kv([['身上的霓幣', W.nc(s.coin)], ['目前持有', (hd ? hd[0] : 0) + ' 股'], ['需要時間', via === 'desk' ? '3 分鐘' : '馬上完成']]));
      amt = amount({ max: lim, presets: [1, 10, 100], allText: side === 'buy' ? '買到上限' : '全部賣出', hint: '輸入股數', label: '股數', onChange: upd });
      h.body.appendChild(amt.el); h.body.appendChild(sum);
      h.body.appendChild(N().note('當天買賣是同一個價格，來回只會少掉兩次手續費。' + FAKE()));
      go = N().btn(side === 'buy' ? '確認買進' : '確認賣出', function () {
        var n = amt.get(), r = side === 'buy' ? stock.buy(id, n, via) : stock.sell(id, n, via);
        if (r.ok) { beep('ok'); toast((side === 'buy' ? '買進 ' : '賣出 ') + c.id + ' ' + n + ' 股，' + (side === 'buy' ? '付出 ' : '收到 ') + W.nc(r.total)); h.close(); if (done) done(); } else draw(r.err);
      }, { primary: true, dis: true });
      h.foot([go]); upd(0);
    }
    draw();
    return h;
  }
  // 交易電腦（也是手機 App 的下單頁）
  function uiTrade(ctx) {
    var s = ensure(); if (!s) return outside('證券交易');
    var via = at(ctx) ? 'desk' : 'phone', changed = false, tab = 'hold';
    if (!S().open && via !== 'desk') return whereSheet('證券交易', 'stock.trade', '第一次買賣要先到證券交易所的交易電腦開證券戶（要先有銀行帳戶）。開好之後，用手機也可以下單。', [row({ icon: '📈', title: '先看行情', sub: '不用開戶也可以看', run: function () { uiBoard({}); } })]);
    var h = sheet('trade', { kick: 'NEON STOCK', title: via === 'desk' ? '交易電腦' : '持股與下單', sub: '虛構市場 · 只用 NC · 不能兌現', onClose: function () { fin(ctx, changed); } });
    function redo() { changed = true; draw(); }
    function draw(err, okText) {
      var s2 = city(), x = stkState(), hs = holdings(), val = stockValue(), cost = hs.reduce(function (a, v) { return a + v.cost; }, 0), pl = val - cost;
      h.clear();
      if (err) h.body.appendChild(msg(err)); if (okText) h.body.appendChild(msg(okText, 'ok'));
      if (!x.open) {
        var bank = B().open, ad = adult(s2);
        h.body.appendChild(N().p('要買賣股票，先開一個證券戶。買賣都用身上的霓幣結算。'));
        h.body.appendChild(N().kv([['需要時間', '10 分鐘'], ['費用', W.nc(0)], ['條件', '成年市民、已經有銀行帳戶'], ['手續費', '買賣各 ' + (R.FEE * 100).toFixed(1) + '%，最少 ' + W.nc(R.FEEMIN)]]));
        h.body.appendChild(msg(FAKE() + '股價每天一個、由城市裡的虛構公司產生，長期下來不會穩賺，手續費是確定的成本。'));
        h.foot([N().btn('開立證券戶（10 分鐘）', function () { var r = stock.openAcct('desk'); if (r.ok) { beep('win'); changed = true; draw('', '證券戶開好了，可以開始下單。'); } else draw(r.err); }, { primary: true, dis: !bank || !ad, why: !ad ? '成年市民才能開戶' : '先到中央銀行櫃台開銀行帳戶' })]);
        return;
      }
      h.body.appendChild(tiles([['身上的霓幣', W.nc(s2.coin)], ['持股市值', W.nc(val)], ['未實現損益', signed(pl), pl > 0 ? 'nm-up' : pl < 0 ? 'nm-dn' : ''], ['已實現＋股利', signed(x.real + x.divs), x.real + x.divs > 0 ? 'nm-up' : x.real + x.divs < 0 ? 'nm-dn' : '']]));
      h.body.appendChild(N().chips([['hold', '持股 ' + hs.length], ['all', '全部股票'], ['log', '成交與股利']], tab, function (v) { tab = v; draw(); }));
      if (tab === 'hold') {
        if (!hs.length) h.body.appendChild(N().note('還沒有持股。切到「全部股票」挑一檔，或先到財報終端看看公司簡報。'));
        hs.forEach(function (v) { h.body.appendChild(row({ title: v.id + ' ' + v.n, sub: v.shares + ' 股 · 均價 ' + v.avg.toFixed(1) + ' · 現價 ' + v.px, right: signed(v.pl), tone: v.pl > 0 ? 'nm-up' : v.pl < 0 ? 'nm-dn' : 'nm-dim', k: 'hold-' + v.id, run: function () { stockSheet(v.id, via, redo); } })); });
      } else if (tab === 'all') {
        R.STOCKS.slice().sort(function (a, b) { return (x.watch.indexOf(b.id) >= 0 ? 1 : 0) - (x.watch.indexOf(a.id) >= 0 ? 1 : 0) || a.i - b.i; }).forEach(function (c) { h.body.appendChild(stockRow(c, x, function () { stockSheet(c.id, via, redo); })); });
      } else {
        var list = el('div', { class: 'nm-list' }), rows = x.tr.map(function (t) { return [t[0], 0, t]; }).concat(x.dv.map(function (d) { return [d[0], 1, d]; })).sort(function (a, b) { return b[0] - a[0]; });
        rows.slice(0, 40).forEach(function (r0) {
          var t = r0[2];
          if (r0[1]) list.appendChild(li(t[1] + ' 股利', dayText(t[0]), '+' + W.nc(t[2]), 'nm-up'));
          else if (!t[2]) list.appendChild(li(t[1] + (t[3] > 0 ? ' 股票分割：1 股變 ' + t[3] + ' 股' : ' 股票合併：' + (-t[3]) + ' 股變 1 股'), dayText(t[0]) + ' · 總價值不變', t[4] ? '零股 +' + W.nc(t[4]) : '', 'nm-dim'));
          else list.appendChild(li((t[2] > 0 ? '買進 ' : '賣出 ') + t[1] + ' ' + Math.abs(t[2]) + ' 股', dayText(t[0]) + ' · 單價 ' + t[3] + ' · 手續費 ' + t[4], (t[2] > 0 ? '−' : '+') + W.nc(Math.abs(t[2]) * t[3] + (t[2] > 0 ? t[4] : -t[4])), ''));
        });
        h.body.appendChild(rows.length ? list : N().note('還沒有成交紀錄。'));
      }
      h.body.appendChild(N().note(FAKE()));
    }
    draw();
    return h;
  }
  function logoSvg(c) {
    var hue = W.hash('logo|' + c.id) % 360;
    return '<svg viewBox="0 0 64 64" width="64" height="64" role="img" aria-label="' + esc(c.n) + '"><rect width="64" height="64" rx="16" fill="hsl(' + hue + ',55%,42%)"/><circle cx="48" cy="14" r="20" fill="hsla(' + ((hue + 60) % 360) + ',70%,62%,.55)"/><text x="32" y="40" font-size="' + (c.id.length > 3 ? 15 : 19) + '" font-weight="900" text-anchor="middle" fill="#fff" font-family="Orbitron,sans-serif">' + esc(c.id) + '</text></svg>';
  }
  // 財報終端
  function uiReport(ctx) {
    var s = ensure(); if (!s) return outside('公司簡報');
    var via = at(ctx) ? 'desk' : 'phone', changed = false, h = sheet('reports', { kick: 'NEON STOCK', title: via === 'desk' ? '財報終端' : '公司簡報', sub: R.STOCKS.length + ' 家虛構公司的營運摘要', onClose: function () { fin(ctx, changed); } });
    function draw() {
      var s2 = city(), x = stkState(), read = x.rd[0] === s2.day ? x.rd[1] : [];
      h.clear();
      h.body.appendChild(N().note('每一季更新一次，只描述上一季發生的事。每天前 ' + R.REPORT_CAP + ' 份讀完會學到一點商業知識（每份 ' + R.REPORT_MIN + ' 分鐘）。今天讀了 ' + read.length + ' 份。'));
      R.SECTORS.forEach(function (sc) {
        h.body.appendChild(sec(sc[1]));
        R.STOCKS.forEach(function (c) {
          if (c.sec !== sc[0]) return;
          h.body.appendChild(row({ title: c.id + ' ' + c.n, sub: c.blurb, right: read.indexOf(c.id) >= 0 ? '已讀 ✓' : '›', k: 'rep-' + c.id, run: function () { reportSheet(c.id, via, function () { changed = true; draw(); }); } }));
        });
      });
      h.body.appendChild(N().note(FAKE()));
    }
    draw();
    return h;
  }
  function reportSheet(id, via, done) {
    var c = STK[id], h = sheet('report', { kick: '公司簡報 · ' + c.id, title: c.n, sub: SECN[c.sec] + ' · 主要據點：' + distName(c.dist) });
    function draw(err, okText) {
      var s = city(), x = stkState(), rp = R.report(id, s.day), n = Math.min(90, s.day), ys = hist(id, n), w30 = hist(id, Math.min(30, s.day)), nd = R.nextDiv(c, s.day), read = x.rd[0] === s.day && x.rd[1].indexOf(id) >= 0, cnt = x.rd[0] === s.day ? x.rd[1].length : 0, lastDiv = null, i;
      for (i = x.dv.length - 1; i >= 0; i--) if (x.dv[i][1] === id) { lastDiv = x.dv[i]; break; }
      h.clear();
      if (err) h.body.appendChild(msg(err)); if (okText) h.body.appendChild(msg(okText, 'ok'));
      h.body.appendChild(el('div', { class: 'nui-ch', style: { margin: '4px 2px 10px' } }, [el('div', { html: logoSvg(c), style: { flex: 'none', lineHeight: '0' } }), el('p', { class: 'nui-p', style: { margin: '0' }, text: c.blurb })]));
      h.body.appendChild(sec('上一季（第 ' + (rp.q + 1) + ' 季）'));
      h.body.appendChild(tiles([['營收', W.nc(rp.rev)], ['比前一季', pct(rp.growth), rp.growth > 0 ? 'nm-up' : rp.growth < 0 ? 'nm-dn' : ''], ['淨利率', (rp.margin * 100).toFixed(1) + '%'], ['員工', rp.staff + ' 人']]));
      rp.notes.forEach(function (t) { h.body.appendChild(li(t, '營運重點', '', '')); });
      h.body.appendChild(sec('股價'));
      h.body.appendChild(canvas(716, 280, c.n + '最近 ' + n + ' 天的股價', function (cv, cw, ch) { drawLine(cv, cw, ch, ys, { l: dayText(s.day - n + 1), r: '今天' }); }));
      h.body.appendChild(N().kv([['今天', W.nc(price(id))], ['30 天高／低', Math.max.apply(null, w30) + '／' + Math.min.apply(null, w30)], ['每日波動', c.vol >= 0.017 ? '大' : c.vol >= 0.012 ? '中' : '小'], ['配息', c.y > 0 ? '每 ' + R.DIVGAP + ' 天，約股價的 ' + (c.y * 100).toFixed(1) + '%' : '不配息，盈餘投入研發'], ['下次除息日', nd ? dayText(nd) : '—'], ['我上次領到', lastDiv ? dayText(lastDiv[0]) + '，' + W.nc(lastDiv[2]) : '還沒領過'], ['分割與合併', '股價離基準價太遠時會調整股數，總價值不變']]));
      h.body.appendChild(N().note('簡報只整理過去的營運，沒有辦法預測之後的股價。' + FAKE()));
      h.body.appendChild(row({ icon: '📈', title: '看行情與下單', sub: '今天 ' + W.nc(price(id)), k: 'quote', run: function () { stockSheet(id, via, done); } }));
      h.foot([N().btn(read ? '今天讀過了' : '讀完這份簡報（' + R.REPORT_MIN + ' 分鐘）', function () { var r = stock.read(id); if (r.ok) { if (done) done(); draw('', r.xp ? '讀完了，商業經驗 +' + r.xp + '。' : '讀完了。今天已經讀了 ' + R.REPORT_CAP + ' 份以上，再讀不會多學到東西，先休息一下。'); } else draw(r.err); }, { primary: true, dis: read, why: '' })]);
      if (!read && cnt >= R.REPORT_CAP) h.body.appendChild(N().note('今天已經讀了 ' + cnt + ' 份，這一份讀了不會再加商業經驗。'));
    }
    draw();
    return h;
  }

  // ================= 畫面：郵局 =================
  var MOTIF = {
    towers: '<path d="M15 76V44h9v32zM27 76V28h10v48zM40 76V38h8v38zM51 76V22h11v54z"/><circle cx="22" cy="22" r="6" fill-opacity=".7"/>',
    lantern: '<path d="M40 14v8" stroke="#fff" stroke-width="2"/><rect x="33" y="22" width="14" height="5" rx="1"/><ellipse cx="40" cy="45" rx="17" ry="19"/><rect x="33" y="63" width="14" height="5" rx="1"/><path d="M40 68v8" stroke="#fff" stroke-width="2"/>',
    atom: '<path d="M18 62a22 22 0 0 1 44 0z"/><rect x="14" y="62" width="52" height="10" rx="2"/><path d="M40 40v22" stroke="rgba(20,20,60,.45)" stroke-width="4"/><circle cx="20" cy="22" r="2"/><circle cx="58" cy="18" r="2.5"/><circle cx="48" cy="30" r="1.5"/>',
    star: '<path d="M40 16l7 16 17 2-13 12 4 17-15-9-15 9 4-17-13-12 17-2z"/>',
    rail: '<path d="M30 76l7-50M50 76l-7-50" stroke="#fff" stroke-width="3" fill="none"/><path d="M27 68h26M30 56h20M33 44h14M35 34h10" stroke="#fff" stroke-width="2.5"/><circle cx="58" cy="22" r="8" fill-opacity=".8"/><path d="M58 17v5l3 2" stroke="rgba(20,20,60,.6)" stroke-width="1.5" fill="none"/>',
    wheel: '<circle cx="40" cy="42" r="22" fill="none" stroke="#fff" stroke-width="3"/><path d="M40 20v44M18 42h44M24 26l32 32M56 26L24 58" stroke="#fff" stroke-width="1.5"/><circle cx="40" cy="42" r="4"/><path d="M40 46l-10 30h20z" fill-opacity=".85"/>',
    blossom: '<circle cx="40" cy="28" r="9"/><circle cx="54" cy="39" r="9"/><circle cx="49" cy="55" r="9"/><circle cx="31" cy="55" r="9"/><circle cx="26" cy="39" r="9"/><circle cx="40" cy="43" r="5" fill="rgba(255,220,120,.95)"/>',
    sun: '<circle cx="40" cy="36" r="13"/><path d="M40 12v7M40 53v7M16 36h7M57 36h7M23 19l5 5M52 48l5 5M57 19l-5 5M28 48l-5 5" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M10 70q7-6 15 0t15 0 15 0 15 0" stroke="#fff" stroke-width="2.5" fill="none"/>',
    leaf: '<path d="M40 14c18 10 20 34 0 54-20-20-18-44 0-54z"/><path d="M40 22v52M40 36l9-7M40 46l-10-7M40 56l8-6" stroke="rgba(20,20,60,.4)" stroke-width="1.8" fill="none"/>',
    snow: '<path d="M40 16v54M17 29l46 28M63 29L17 57M40 24l-6-6M40 24l6-6M40 62l-6 6M40 62l6 6M24 33l-8 1M24 33l-2-8M56 53l8-1M56 53l2 8M56 33l8 1M56 33l2-8M24 53l-8-1M24 53l-2 8" stroke="#fff" stroke-width="2.6" stroke-linecap="round" fill="none"/>',
    metro: '<rect x="20" y="18" width="40" height="48" rx="12"/><rect x="26" y="26" width="28" height="16" rx="4" fill="rgba(20,20,60,.5)"/><circle cx="29" cy="54" r="3" fill="rgba(255,220,120,.95)"/><circle cx="51" cy="54" r="3" fill="rgba(255,220,120,.95)"/><path d="M26 66l-6 10M54 66l6 10" stroke="#fff" stroke-width="3"/>',
    bus: '<rect x="14" y="26" width="52" height="34" rx="6"/><path d="M19 32h12v12H19zM34 32h12v12H34zM49 32h12v12H49z" fill="rgba(20,20,60,.5)"/><circle cx="26" cy="62" r="6" fill="rgba(20,20,60,.75)"/><circle cx="54" cy="62" r="6" fill="rgba(20,20,60,.75)"/>',
    ferry: '<path d="M14 52h52l-7 14H21z"/><rect x="26" y="38" width="28" height="14" rx="2"/><rect x="36" y="26" width="8" height="12"/><path d="M10 72q7-6 15 0t15 0 15 0 15 0" stroke="#fff" stroke-width="2.5" fill="none"/>',
    bike: '<circle cx="24" cy="54" r="11" fill="none" stroke="#fff" stroke-width="3"/><circle cx="56" cy="54" r="11" fill="none" stroke="#fff" stroke-width="3"/><path d="M24 54l12-20h14l6 20M36 34l8 20H24M46 28h8" stroke="#fff" stroke-width="3" fill="none" stroke-linejoin="round" stroke-linecap="round"/>',
    cup: '<path d="M24 26h32l-4 46H28z"/><path d="M22 22h36v6H22z"/><path d="M46 22l6-12" stroke="#fff" stroke-width="3"/><circle cx="34" cy="62" r="3" fill="rgba(20,20,60,.6)"/><circle cx="42" cy="65" r="3" fill="rgba(20,20,60,.6)"/><circle cx="47" cy="58" r="3" fill="rgba(20,20,60,.6)"/>',
    toast: '<path d="M20 34c-6-12 8-18 20-18s26 6 20 18v36H20z"/><path d="M28 36c-2-6 5-10 12-10s14 4 12 10v26H28z" fill="rgba(255,220,150,.9)"/>',
    ice: '<path d="M22 46c0-16 8-28 18-28s18 12 18 28z"/><path d="M16 46h48l-8 22H24z" fill-opacity=".8"/><circle cx="40" cy="16" r="4" fill="rgba(255,120,150,.95)"/>',
    bento: '<rect x="14" y="24" width="52" height="42" rx="6"/><path d="M40 24v42M14 46h26" stroke="rgba(20,20,60,.5)" stroke-width="2.5"/><circle cx="53" cy="45" r="8" fill="rgba(255,220,120,.95)"/><circle cx="27" cy="35" r="5" fill="rgba(255,120,120,.9)"/><path d="M20 56h14" stroke="rgba(60,160,90,.9)" stroke-width="5" stroke-linecap="round"/>',
    bank: '<path d="M40 14l28 16H12z"/><path d="M18 34h7v28h-7zM31 34h7v28h-7zM43 34h7v28h-7zM55 34h7v28h-7z"/><rect x="12" y="64" width="56" height="8" rx="1"/>',
    mail: '<rect x="14" y="26" width="52" height="38" rx="4"/><path d="M14 30l26 20 26-20" stroke="rgba(20,20,60,.55)" stroke-width="3" fill="none"/>',
    city: '<path d="M10 76V52h8v24zM20 76V40h9v36zM31 76V30h8v46zM52 76V46h8v30zM62 76V56h8v20z"/><circle cx="47" cy="34" r="10" fill="none" stroke="#fff" stroke-width="2.5"/><path d="M47 24v20M37 34h20" stroke="#fff" stroke-width="1.5"/><circle cx="18" cy="20" r="5" fill-opacity=".75"/>'
  };
  function stampSvg(sp) {
    var gid = 'nms' + sp.id.replace(/\W/g, ''), art = sp.art === 'month' ? '<text x="40" y="56" font-size="34" font-weight="900" text-anchor="middle" font-family="Orbitron,sans-serif">' + sp.num + '</text><text x="40" y="70" font-size="9" text-anchor="middle" fill-opacity=".85">月</text>' : (MOTIF[sp.art] || '');
    return '<svg viewBox="0 0 80 100" role="img" aria-label="' + esc(sp.n) + '"><defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="hsl(' + sp.hue + ',62%,60%)"/><stop offset="1" stop-color="hsl(' + ((sp.hue + 38) % 360) + ',58%,34%)"/></linearGradient></defs>' +
      '<rect x="1" y="1" width="78" height="98" rx="3" fill="#F4EFE2"/><rect x="1" y="1" width="78" height="98" rx="3" fill="none" stroke="#150F33" stroke-width="3.2" stroke-dasharray="0.1 5.2" stroke-linecap="round"/>' +
      '<rect x="8" y="8" width="64" height="72" rx="2" fill="url(#' + gid + ')"/><g fill="rgba(255,255,255,.92)">' + art + '</g>' +
      '<text x="70" y="17" font-size="7" font-weight="700" text-anchor="end" fill="rgba(255,255,255,.95)">' + sp.p + '</text>' +
      '<text x="40" y="92" font-size="7" font-weight="700" text-anchor="middle" fill="#3A3350">NEON POST</text></svg>';
  }
  function stampCtx(s) { var x = B(); return { cal: W.cal(s.day), owned: x.stamps, open: !!x.open, mailed: !!x.mailed }; }
  // 郵票冊
  function uiStamp(ctx) {
    var s = ensure(); if (!s) return outside('郵票冊');
    var desk = at(ctx), changed = false;
    collStamps();
    var h = sheet('stamps', { kick: 'NEON POST', title: '郵票冊', sub: '', onClose: function () { fin(ctx, changed); } });
    function draw(okText) {
      var s2 = city(), x = B(), sc = stampCtx(s2), have = Object.keys(x.stamps).length;
      h.setTitle('郵票冊', '已收藏 ' + have + '／' + R.STAMPS.length + (desk ? ' · 身上 ' + W.nc(s2.coin) : ' · 購買要到郵局'));
      h.clear();
      if (okText) h.body.appendChild(msg(okText, 'ok'));
      if (!desk) h.body.appendChild(N().note('這裡可以翻看收藏。要買新的郵票，請到' + whereText('post.stamp') + '。'));
      R.STAMP_SETS.forEach(function (set) {
        var list = R.STAMPS.filter(function (p) { return p.set === set; }), got = list.filter(function (p) { return x.stamps[p.id]; }).length, grid = el('div', { class: 'nm-stamps' });
        h.body.appendChild(sec(set + ' ' + got + '／' + list.length));
        list.forEach(function (p) {
          var own = !!x.stamps[p.id], why = own ? '' : R.stampWhy(p.id, sc), b = el('button', { class: 'nm-stamp' + (own ? '' : ' off'), type: 'button', 'data-k': 'stamp-' + p.id, 'aria-label': p.n + (own ? '（已收藏）' : '') }, [el('span', { html: stampSvg(p) }), el('span', { text: own ? p.n : why ? p.n : p.n + ' · ' + p.p + ' NC' })]);
          b.addEventListener('click', function () { stampSheet(p.id, desk, function (t) { changed = true; draw(t); }); });
          grid.appendChild(b);
        });
        h.body.appendChild(grid);
      });
      h.body.appendChild(N().note('收藏的郵票也會出現在「收藏與紀錄」的圖鑑裡（分類：郵票）。季節與月份紀念票只在當季、當月發行。'));
    }
    draw();
    return h;
  }
  function stampSheet(id, desk, done) {
    var sp = STAMP[id], h = sheet('stamp', { kick: 'NEON POST · ' + sp.set, title: sp.n, sub: sp.rare });
    function draw(err) {
      var s = city(), x = B(), own = x.stamps[id], why = own ? '' : R.stampWhy(id, stampCtx(s));
      h.clear();
      if (err) h.body.appendChild(msg(err));
      h.body.appendChild(el('div', { class: 'nm-big' + (own ? '' : ' nm-stamp off'), html: stampSvg(sp) }));
      h.body.appendChild(N().p(sp.story));
      h.body.appendChild(N().kv([['系列', sp.set], ['稀有度', sp.rare], ['面額', W.nc(sp.p)], ['狀態', own ? dayText(own) + ' 收藏' : why || '可以購買']]));
      if (own) return;
      h.body.appendChild(N().kv([['身上的霓幣', W.nc(s.coin)], ['買了之後', '收進郵票冊與圖鑑，花 ' + R.STAMP_MIN + ' 分鐘']]));
      h.foot([N().btn('買這張郵票 ' + W.nc(sp.p), function () { var r = post.buyStamp(id, 'desk'); if (r.ok) { beep('win'); h.close(); done('收藏了「' + sp.n + '」。'); } else draw(r.err); }, { primary: true, dis: !desk || !!why || s.coin < sp.p, why: !desk ? '要到郵局的郵票櫃' : why || '身上的霓幣不夠' })]);
    }
    draw();
    return h;
  }
  var KIND_ICON = { card: '🖼️', letter: '✉️', parcel: '📦', self: '📮' };
  // 寄件櫃檯（包裹秤：arg mode 'scale'）
  function uiSend(ctx) {
    var s = ensure(); if (!s) return outside('寄件櫃檯');
    if (!at(ctx)) {
      var q0 = post.queue();
      return whereSheet('寄件櫃檯', 'post.send', '寄信和包裹要到櫃台辦理，隔天送到。' + (q0.length ? '現在有 ' + q0.length + ' 件在路上。' : ''), []);
    }
    var changed = false, step = 0, kind = '', to = null, text = '', item = '', scale = argMode(ctx) === 'scale';
    var h = sheet('post', { kick: 'NEON POST', title: scale ? '包裹秤' : '寄件櫃檯', sub: '信件、明信片、包裹 · 隔天送達', onClose: function () { fin(ctx, changed); } });
    function back(n) { return row({ icon: '‹', title: '回上一步', right: '', k: 'back', run: function () { step = n; draw(); } }); }
    function draw(err, okText) {
      var s2 = city(), x = B(), people = post.people(), inv = Object.keys(s2.inv || {}).filter(function (k) { return s2.inv[k] > 0; }), full = x.mail.length >= R.MAIL_MAX;
      h.clear();
      if (err) h.body.appendChild(msg(err)); if (okText) h.body.appendChild(msg(okText, 'ok'));
      if (step === 0) {
        h.body.appendChild(tiles([['身上的霓幣', W.nc(s2.coin)], ['在路上的郵件', x.mail.length + '／' + R.MAIL_MAX]]));
        h.body.appendChild(sec('要寄什麼'));
        var none = !people.length ? (G.NeonNPC ? '還沒有認識的成年市民；先去認識幾個人' : '市民名冊還在' + W.SOON) : full ? '在路上的郵件太多了，等送到再寄' : '';
        ['card', 'letter'].forEach(function (k) {
          var P = R.POST[k];
          h.body.appendChild(row({ icon: KIND_ICON[k], title: P.n, sub: '寄給認識的人 · ' + P.min + ' 分鐘', right: W.nc(P.fee), k: 'kind-' + k, dis: !!none || s2.coin < P.fee, why: none || '身上的霓幣不夠', run: function () { kind = k; step = 1; draw(); } }));
        });
        h.body.appendChild(row({ icon: KIND_ICON.parcel, title: '包裹', sub: '從背包挑一樣東西寄給認識的人 · 運費看重量', right: '秤重', k: 'kind-parcel', dis: !!none || !inv.length, why: none || '背包裡沒有可以寄的東西', run: function () { kind = 'parcel'; item = ''; step = 1; draw(); } }));
        h.body.appendChild(row({ icon: KIND_ICON.self, title: '寄一張明信片給自己', sub: distName(s2.dist) + '的風景明信片，明天出現在信箱', right: W.nc(R.POST.self.fee), k: 'kind-self', dis: full || s2.coin < R.POST.self.fee, why: full ? '在路上的郵件太多了，等送到再寄' : '身上的霓幣不夠', run: function () { kind = 'self'; to = null; step = 3; draw(); } }));
        h.body.appendChild(row({ icon: '⚖️', title: '包裹秤', sub: '先秤秤看背包裡的東西要多少運費', k: 'scale', dis: !inv.length, why: '背包裡沒有東西可以秤', run: function () { kind = 'parcel'; to = null; item = ''; step = 2; draw(); } }));
        var sent = post.sent();
        if (sent.length) {
          h.body.appendChild(sec('最近寄出的'));
          var list = el('div', { class: 'nm-list' });
          sent.slice(0, 8).forEach(function (m) { list.appendChild(li((R.POST[m[1]] || R.POST.card).n + ' → ' + m[2], dayText(m[0]) + ' 寄出', m[3] ? dayText(m[3]) + ' 送達' : '在路上', m[3] ? 'nm-dn' : 'nm-dim')); });
          h.body.appendChild(list);
        }
        h.body.appendChild(N().note('對方收到之後會更熟悉你一點；同一個人三天內重複寄，效果會變小。寄出的東西不能拿回來。'));
        return;
      }
      if (step === 1) {
        h.body.appendChild(sec('寄給誰（' + R.POST[kind].n + '）'));
        people.slice(0, 40).forEach(function (p) { h.body.appendChild(row({ icon: '🙂', title: p.n, sub: p.job || '市民', k: 'to-' + p.id, run: function () { to = p; step = kind === 'parcel' && item ? 3 : 2; draw(); } })); });
        h.body.appendChild(back(0));
        return;
      }
      if (step === 2) {
        if (kind === 'parcel') {
          h.body.appendChild(sec(to ? '挑一樣東西寄給' + to.n : '包裹秤：挑一樣東西秤重'));
          inv.slice(0, 40).forEach(function (k) {
            var q = post.quote('parcel', k);
            h.body.appendChild(row({ icon: '📦', title: catName(k) + ' ×' + s2.inv[k], sub: '約 ' + q.grams + ' 公克', right: '運費 ' + W.nc(q.fee), k: 'item-' + k, run: function () { item = k; step = to ? 3 : 1; draw(); } }));
          });
          h.body.appendChild(N().note('運費：基本 24 NC，每 100 公克加 4 NC，最多 160 NC。'));
        } else {
          h.body.appendChild(sec('寫什麼給' + to.n));
          R.LETTERS.forEach(function (l) { h.body.appendChild(row({ icon: KIND_ICON[kind], title: l[1], sub: l[2], k: 'text-' + l[0], run: function () { text = l[0]; step = 3; draw(); } })); });
        }
        h.body.appendChild(back(to && kind !== 'parcel' ? 1 : kind === 'parcel' && to ? 1 : 0));
        return;
      }
      // step 3：確認
      var P = R.POST[kind], q2 = kind === 'parcel' ? post.quote('parcel', item) : { fee: P.fee, grams: 0 }, letter = null;
      R.LETTERS.forEach(function (l) { if (l[0] === text) letter = l; });
      h.body.appendChild(sec('確認寄出'));
      h.body.appendChild(N().kv([['郵件', P.n], ['收件人', kind === 'self' ? '自己（' + distName(s2.dist) + '明信片）' : to.n], ['內容', kind === 'parcel' ? catName(item) + ' ×1（約 ' + q2.grams + ' 公克）' : kind === 'self' ? '一張風景明信片' : letter ? letter[1] + '：' + letter[2] : ''], ['運費', W.nc(q2.fee)], ['身上的霓幣', W.nc(s2.coin) + ' → ' + W.nc(s2.coin - q2.fee)], ['送達', '明天（' + dayText(s2.day + 1) + '）'], ['需要時間', P.min + ' 分鐘']]));
      if (kind === 'parcel') h.body.appendChild(N().note('寄出之後，這樣東西會從背包裡少一個。'));
      h.body.appendChild(back(kind === 'self' ? 0 : 2));
      h.foot([N().btn('付運費寄出 ' + W.nc(q2.fee), function () {
        var r = post.send({ kind: kind, to: to ? to.id : '', text: text, item: item, via: 'desk' });
        if (r.ok) { beep('ok'); changed = true; step = 0; var who = kind === 'self' ? '明信片' : '給' + to.n + '的' + P.n; to = null; item = ''; text = ''; draw('', who + '寄出了，明天送到。'); } else draw(r.err);
      }, { primary: true, dis: s2.coin < q2.fee, why: '身上的霓幣不夠' })]);
    }
    if (scale && Object.keys(s.inv || {}).some(function (k) { return s.inv[k] > 0; })) { kind = 'parcel'; step = 2; }
    draw();
    return h;
  }

  // ================= 對外接口與登記 =================
  var M = {
    v: 1, R: R, acct: acct, loan: loan, bill: bill, stock: stock, post: post,
    // 銀行概況：{ open 有沒有開戶, save 存款合計（活期＋定存）, cur 活期, td 定存, loan 貸款餘額, credit 信用分數, no 帳號 }
    bank: function () { var x = B(); return { open: !!x.open, save: x.cur + tdSum(x), cur: x.cur, td: tdSum(x), loan: loanSum(x), credit: x.cr, no: x.no }; },
    credit: function () { return B().cr; },
    wallet: {
      sync: walSync,
      // 某個月（月份序號，不給是這個月）的面板數字與各類別 [收, 支]
      month: function (mi) { var s = city(); walSync(); if (mi == null) mi = s ? R.mi(W.cal(s.day)) : 1; var box = WL().m[String(mi)] || {}; return { mi: mi, panel: R.panel(box), cats: cp(box) }; },
      day: function (d) { var s = city(); walSync(); return R.panel(WL().d[String(d == null ? (s ? s.day : 1) : d)]); },
      budget: function (v) { var st = wstore(), w = st.get(); if (v != null && isInt(v) && v >= 0) { w.bud = v; w.bw = [0, 0]; var s = city(); if (s) budgetCheck(w, s); st.save(); } return w.bud; },
      worth: function () { var s = city(); return s ? netWorth(s, B()) : 0; }
    },
    // 直接開畫面（手機 App 用）
    open: { wallet: function () { return uiWallet({}); }, bank: function () { return uiBankApp({}); }, stock: function () { return uiBoard({}); } },
    day: function () { var s = city(); return s ? processDays(s) : 0; }
  };
  G.NeonMoney = M;

  W.sys({
    id: 'money',
    init: function () {},
    on: function (type) {
      var s;
      if (type === 'day') {
        // 等其他系統都處理完新的一天（帳單登記好、新聞事件定好）才做自己的；W.on('day') 沒被叫到時這裡補做
        dayBusy = true;
        setTimeout(function () { if (!dayBusy) return; dayBusy = false; var s2 = city(); if (s2) processDays(s2); }, 0);
        return;
      }
      if (type === 'life' || type === 'load') { dayBusy = false; s = city(); if (s) { processDays(s); walSync(); collStamps(); } return; }
      if (type === 'apply') walSync();
    },
    ui: {
      'wallet.open': uiWallet, 'bank.atm': uiAtm, 'bank.counter': uiCounter, 'bank.loan': uiLoan, 'bank.bill': uiBill, 'bank.biz': uiBiz,
      'stock.board': uiBoard, 'stock.trade': uiTrade, 'stock.report': uiReport, 'post.send': uiSend, 'post.stamp': uiStamp
    }
  });

  W.ready(function () {
    W.on('day', function () { dayBusy = false; var s = city(); if (s) processDays(s); });
    W.on('spend', function () { walSync(); });
    W.on('earn', function () { walSync(); });
    var P = G.NeonPhone;
    if (!P || typeof P.app !== 'function') return;
    function dueSoon() { var s = city(); if (!s) return 0; return B().bills.filter(function (b) { return b.due - s.day <= 3; }).length; }
    try {
      P.app({ id: APP.wallet, n: 'NEON WALLET', icon: '👛', sub: '錢包與收支', order: 20, open: function () { return uiWallet({}); }, badge: function () { return 0; } });
      P.app({ id: APP.bank, n: 'NEON BANK', icon: '🏦', sub: '存款、帳單、貸款', order: 21, open: function () { return uiBankApp({}); }, badge: dueSoon });
      P.app({ id: APP.stock, n: 'NEON STOCK', icon: '📈', sub: '虛構證券市場', order: 22, open: function () { return uiBoard({}); }, badge: function () { return 0; } });
    } catch (e) { warn('手機 App 登記失敗：', e); }
  });
})();
