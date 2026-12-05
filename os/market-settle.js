/* 餘溫 WARMTH CREATOR MARKET · 分潤結算引擎（純函式，網頁與 Node 共用同一份）
   制度（2026-12-05 擁有者定案，「09. 最終建議營利制度」＋「05. 創作者會員制度修正版」）：
   - 先扣渠道費，再分潤：可分潤金額＝成交額－渠道費。
   - 平台抽成＝「創作者會員等級的抽成」與「商品類別的標準抽成」取較低的一個（對創作者較有利），兩者不疊加。
   - 創作者收入＝可分潤金額－平台服務費。
   - 金額一律用「分」（整數）計算；百分比用萬分點（basis point，25% = 2500）。四捨五入只在平台服務費、渠道費兩處各做一次，創作者收入用減法得出，三者加總永遠等於成交額。
   - 退款：按原訂單比例撤銷渠道費、平台費、創作者收入；用「累計退款」重算再減去已撤銷的部分，多次部分退款加總後與一次全退完全一致。
   - 創作者收益 T+7 天結算；最低提現 ¥50（5,000 分）。虹幣與創作者人民幣收益是兩本獨立帳，虹幣不可提現。
   渠道費率是「公開費率，實際以簽約為準」；資料庫的 warmth_channel_rates 才是正式依據，這裡的表是預設值與試算用。
   window.WarmthMarket（瀏覽器）／module.exports（Node）。 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WarmthMarket = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var BP = 10000;                  // 100% = 10000 萬分點
  var SETTLE_DAYS = 7;             // T+7
  var MIN_WITHDRAW_FEN = 5000;     // ¥50

  // 創作者會員等級：月費（分）與平台抽成（萬分點，按可分潤金額計）
  var TIERS = [
    { id: 'free',       name: '普通創作者', en: 'FREE',       monthlyFen: 0,     takeBp: 3500 },
    { id: 'lite',       name: '初級創作者', en: 'LITE',       monthlyFen: 2900,  takeBp: 3000 },
    { id: 'plus',       name: '進階創作者', en: 'PLUS',       monthlyFen: 6900,  takeBp: 2500 },
    { id: 'pro',        name: '專業創作者', en: 'PRO',        monthlyFen: 12900, takeBp: 2000 },
    { id: 'studio',     name: '創作工作室', en: 'STUDIO',     monthlyFen: 29900, takeBp: 1500 },
    { id: 'enterprise', name: '企業創作者', en: 'ENTERPRISE', monthlyFen: 59900, takeBp: 1000 }
  ];

  // 商品類別的標準平台抽成
  var CATEGORIES = [
    { id: 'chat_theme',     name: '聊天主題',       takeBp: 3000 },
    { id: 'desktop_theme',  name: '桌面主題',       takeBp: 3000 },
    { id: 'avatar_frame',   name: '動態頭像框',     takeBp: 3000 },
    { id: 'character_card', name: '原創角色卡',     takeBp: 2500 },
    { id: 'outfit',         name: '角色服裝',       takeBp: 3000 },
    { id: 'furniture_3d',   name: '3D 家具',        takeBp: 2500 },
    { id: 'live2d',         name: 'Live2D 模型',    takeBp: 2000 },
    { id: 'voice',          name: '原創音色',       takeBp: 2500 },
    { id: 'music',          name: '原創音樂',       takeBp: 2000 },
    { id: 'journal',        name: '電子手帳模板',   takeBp: 3000 },
    { id: 'brush',          name: '繪畫筆刷',       takeBp: 3000 },
    { id: 'animation',      name: '動畫素材',       takeBp: 2500 },
    { id: 'murder_mystery', name: '劇本殺劇本',     takeBp: 2500 },
    { id: 'trpg',           name: 'TRPG 劇情模組',  takeBp: 2500 },
    { id: 'monopoly_map',   name: '大富翁地圖',     takeBp: 2500 },
    { id: 'world_dlc',      name: '世界地圖 DLC',   takeBp: 2500 },
    { id: 'mcp_plugin',     name: 'MCP 工具插件',   takeBp: 2000 },
    { id: 'commission',     name: '客製化委託',     takeBp: 1500 }
  ];

  // 渠道費率（有版本與生效日期；同一個 channel 取「生效日 ≤ 成交日」裡最新的一筆）。
  // 公開費率，實際以簽約為準。range 只是說明用，計算一律用 rateBp。
  var CHANNEL_RATES = [
    { channel: 'ios_cn',          label: 'iOS 中國大陸（標準）',     rateBp: 3000, from: '2008-07-10', note: '舊費率' },
    { channel: 'ios_cn',          label: 'iOS 中國大陸（標準）',     rateBp: 2500, from: '2026-03-15', note: 'Apple 公布：中國大陸標準內購 30%→25%' },
    { channel: 'ios_cn_small',    label: 'iOS 中國大陸（小型企業）', rateBp: 1500, from: '2021-01-01', note: '舊費率' },
    { channel: 'ios_cn_small',    label: 'iOS 中國大陸（小型企業）', rateBp: 1200, from: '2026-03-15', note: 'Apple 公布：小型企業計畫 15%→12%' },
    { channel: 'ios_tw',          label: 'iOS 台灣（標準）',         rateBp: 3000, from: '2008-07-10', note: '舊費率' },
    { channel: 'ios_tw',          label: 'iOS 台灣（標準）',         rateBp: 2600, from: '2026-10-31', note: 'Apple 公布：台灣標準 30%→26%；符合資格者另有優惠（費率待確認）' },
    { channel: 'ios_global',      label: 'iOS 一般市場（標準）',     rateBp: 3000, from: '2008-07-10', note: '' },
    { channel: 'ios_global_small',label: 'iOS 一般市場（小型企業）', rateBp: 1500, from: '2021-01-01', note: '' },
    { channel: 'gplay',           label: 'Google Play（標準）',      rateBp: 3000, from: '2012-03-06', note: '' },
    { channel: 'gplay_small',     label: 'Google Play（首 100 萬美元）', rateBp: 1500, from: '2021-07-01', note: '超出部分 30%' },
    { channel: 'gplay_new',       label: 'Google Play（新版費率市場）', rateBp: 2500, from: '2026-01-01', note: '服務費與支付處理費分開計；依市場 25%–30%，這裡取下限，實際請改成簽約數字', range: [2500, 3000] },
    { channel: 'gplay_new_small', label: 'Google Play（新版市場・首 100 萬美元）', rateBp: 1500, from: '2026-01-01', note: '10% 服務費＋5% 支付處理費', parts: { service: 1000, payment: 500 } },
    { channel: 'wechat',          label: '微信網站支付',             rateBp: 100,  from: '2020-01-01', note: '官方一般費率 0.6%–1%，依商戶合約；預設取上限', range: [60, 100] },
    { channel: 'alipay',          label: '支付寶網站支付',           rateBp: 60,   from: '2020-01-01', note: '普通行業常見簽約 0.6%，依商戶合約' }
  ];
  var RATE_DISCLAIMER = '公開費率，實際以簽約為準';
  var CALC_DISCLAIMER = '假設值，不是正式報價或法定稅率';

  function isInt(n) { return typeof n === 'number' && isFinite(n) && Math.floor(n) === n; }
  function need(cond, msg) { if (!cond) throw new Error(msg); }
  // 四捨五入（半數進位），只用在正整數 × 萬分點
  function mulBp(fen, bp) { return Math.floor((fen * bp + BP / 2) / BP); }
  function ymd(d) {
    if (typeof d === 'string') return d.slice(0, 10);
    var x = d instanceof Date ? d : new Date(d);
    return x.toISOString().slice(0, 10);
  }

  function tier(id) { for (var i = 0; i < TIERS.length; i++) if (TIERS[i].id === id) return TIERS[i]; return null; }
  function category(id) { for (var i = 0; i < CATEGORIES.length; i++) if (CATEGORIES[i].id === id) return CATEGORIES[i]; return null; }
  function channels() {
    var seen = {}, out = [];
    CHANNEL_RATES.forEach(function (r) { if (!seen[r.channel]) { seen[r.channel] = 1; out.push(r.channel); } });
    return out;
  }
  // 某渠道在某一天的費率：生效日 ≤ 當天的版本裡最新的一筆
  function rateAt(channel, when, table) {
    var day = ymd(when == null ? new Date() : when), best = null;
    (table || CHANNEL_RATES).forEach(function (r) {
      if (r.channel !== channel || r.from > day) return;
      if (!best || r.from > best.from) best = r;
    });
    return best;
  }
  function history(channel, table) {
    return (table || CHANNEL_RATES).filter(function (r) { return r.channel === channel; }).sort(function (a, b) { return a.from < b.from ? 1 : -1; });
  }
  // 平台抽成：等級與類別取低者，不疊加
  function takeBp(tierId, categoryId) {
    var t = tier(tierId), c = category(categoryId);
    need(t, '未知的創作者等級：' + tierId);
    if (!c) return { bp: t.takeBp, by: 'tier' };
    return c.takeBp < t.takeBp ? { bp: c.takeBp, by: 'category' } : { bp: t.takeBp, by: 'tier' };
  }

  // 單筆成交拆帳。o = { amountFen, channel 或 channelBp, tier, category, at }
  function settle(o) {
    need(o && isInt(o.amountFen) && o.amountFen > 0, '成交額要是大於 0 的整數（分）');
    var rate = null, chBp = o.channelBp;
    if (chBp == null) { rate = rateAt(o.channel, o.at, o.rates); need(rate, '找不到渠道費率：' + o.channel); chBp = rate.rateBp; }
    need(isInt(chBp) && chBp >= 0 && chBp < BP, '渠道費率不合理');
    var tk = o.takeBp != null ? { bp: o.takeBp, by: 'given' } : takeBp(o.tier || 'free', o.category);
    need(isInt(tk.bp) && tk.bp >= 0 && tk.bp <= BP, '平台抽成不合理');
    var channelFen = mulBp(o.amountFen, chBp);
    var distributableFen = o.amountFen - channelFen;
    var platformFen = mulBp(distributableFen, tk.bp);
    var creatorFen = distributableFen - platformFen;
    return {
      amountFen: o.amountFen, channel: o.channel || null, channelBp: chBp, rateFrom: rate ? rate.from : null,
      channelFen: channelFen, distributableFen: distributableFen,
      takeBp: tk.bp, takeBy: tk.by, platformFen: platformFen, creatorFen: creatorFen,
      creatorBp: BP - tk.bp
    };
  }

  // 退款：order＝settle() 的結果；priorRefundFen＝之前已退；refundFen＝這次退多少。
  // 回傳這一次要撤銷的三個部分（正數＝要從各方扣回的金額）。
  function refund(order, priorRefundFen, refundFen) {
    priorRefundFen = priorRefundFen || 0;
    need(isInt(refundFen) && refundFen > 0, '退款金額要是大於 0 的整數（分）');
    need(isInt(priorRefundFen) && priorRefundFen >= 0, '已退金額不合理');
    need(priorRefundFen + refundFen <= order.amountFen, '累計退款超過成交額');
    function part(total) {
      if (total === order.amountFen) return { channelFen: order.channelFen, platformFen: order.platformFen, creatorFen: order.creatorFen };
      var ch = Math.floor((order.channelFen * total + order.amountFen / 2) / order.amountFen);
      var pf = Math.floor((order.platformFen * total + order.amountFen / 2) / order.amountFen);
      return { channelFen: ch, platformFen: pf, creatorFen: total - ch - pf };
    }
    var before = part(priorRefundFen), after = part(priorRefundFen + refundFen);
    return {
      refundFen: refundFen,
      channelFen: after.channelFen - before.channelFen,
      platformFen: after.platformFen - before.platformFen,
      creatorFen: after.creatorFen - before.creatorFen,
      fully: priorRefundFen + refundFen === order.amountFen
    };
  }

  function settleAt(paidAt) { var t = new Date(paidAt).getTime(); return new Date(t + SETTLE_DAYS * 86400000); }

  function canWithdraw(req) {
    // req = { amountFen, availableFen, isMinor, guardianConsent, requestedToday }
    if (!isInt(req.amountFen) || req.amountFen < MIN_WITHDRAW_FEN) return { ok: false, code: 'MIN', msg: '最低提現 ¥50' };
    if (req.amountFen > (req.availableFen || 0)) return { ok: false, code: 'BALANCE', msg: '可提現金額不足' };
    if (req.isMinor && !req.guardianConsent) return { ok: false, code: 'GUARDIAN', msg: '未成年創作者需要監護人同意後才能提現' };
    if (req.requestedToday) return { ok: false, code: 'DAILY', msg: '今天已經申請過，明天可以再申請' };
    return { ok: true };
  }

  // 平台盈利試算（她的「06. 完整平台盈利計算器」）。百分比參數用一般數字（12 代表 12%）。
  // 輸入：priceYuan、count、channelPct、takePct、varCostPct（占成交額）、taxPct（占平台收入＝交易收入＋創作者會員收入）、fixedYuan、memberIncomeYuan
  function forecast(p) {
    var gmv = p.priceYuan * p.count;
    var channel = gmv * p.channelPct / 100;
    var distributable = gmv - channel;
    var platformTrade = distributable * p.takePct / 100;
    var creator = distributable - platformTrade;
    var member = p.memberIncomeYuan || 0;
    var platformIncome = platformTrade + member;
    var varCost = gmv * (p.varCostPct || 0) / 100;
    var tax = platformIncome * (p.taxPct || 0) / 100;
    var fixed = p.fixedYuan || 0;
    var monthly = platformIncome - varCost - tax - fixed;
    return {
      gmv: gmv, channel: channel, creator: creator, platformTrade: platformTrade, member: member,
      varCost: varCost, tax: tax, fixed: fixed, monthly: monthly, yearly: monthly * 12,
      perOrder: p.count ? monthly / p.count : 0,
      margin: platformIncome ? monthly / platformIncome : 0,
      disclaimer: CALC_DISCLAIMER
    };
  }

  function yuan(fen) {
    var neg = fen < 0, a = Math.abs(fen), s = Math.floor(a / 100) + '.' + ('0' + (a % 100)).slice(-2);
    return (neg ? '−¥' : '¥') + s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function pct(bp) { var v = bp / 100; return (Math.round(v * 100) / 100) + '%'; }

  return {
    BP: BP, SETTLE_DAYS: SETTLE_DAYS, MIN_WITHDRAW_FEN: MIN_WITHDRAW_FEN,
    TIERS: TIERS, CATEGORIES: CATEGORIES, CHANNEL_RATES: CHANNEL_RATES,
    RATE_DISCLAIMER: RATE_DISCLAIMER, CALC_DISCLAIMER: CALC_DISCLAIMER,
    tier: tier, category: category, channels: channels, rateAt: rateAt, history: history,
    takeBp: takeBp, settle: settle, refund: refund, settleAt: settleAt, canWithdraw: canWithdraw,
    forecast: forecast, yuan: yuan, pct: pct
  };
});
