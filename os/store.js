/* 餘溫商城 WARMTH STORE
 * 會員（免費＋6 級付費：日卡、月費、季費、年費）、素材（永久解鎖）、我的（額度、訂單、已擁有）。
 * 等級、價格、商品以後端（Supabase Edge Function「llm」的 /plans）為準；後端還沒部署時用這裡的備份顯示（內容一樣）。
 * 下單：建立「待付款」訂單（有代碼）。線上付款管道還沒接上，付款後由營運方在後台把訂單標成已付款，就會開通。
 * 筆刷試用：廣告還沒接上，先直接給 24 小時試用（存在這台裝置 warmth.store.trials）。
 */
(function () {
  'use strict';
  var W = window.WOS;
  // An old shell may already be reloading itself. Never boot a half-connected
  // wallet or attach account handlers before the bridge is ready.
  function reconnect(message) {
    const note=document.createElement('p'), retry=document.createElement('button');
    note.setAttribute('role','alert');
    note.textContent=message;
    retry.type='button';
    retry.textContent='重新載入錢包';
    retry.addEventListener('click',()=>location.reload());
    // Account retirement is terminal for this document. The shell must
    // discard the retired frame on close, even if it was already parked.
    document.documentElement.dataset.wosRetry='adapter';
    document.body.classList.add('st-reconnect');
    document.body.replaceChildren(note,retry);
  }
  if (!W || typeof W.listenHost !== 'function') {
    reconnect('錢包暫時無法連接餘溫。請確認連線後重新載入。');
    return;
  }
  const initialOwner = W.draftOwner?.();
  let retired = false;
  function currentOwner() {
    return !retired && W.isCurrentProfile?.() !== false && initialOwner === W.draftOwner?.() &&
      billingOwner === OF?.accountId;
  }
  var TOP = window; try { if (window.top && window.top.document) TOP = window.top; } catch (e) { TOP = window; }
  var STORE_BUILD = (function () { try { return !!(TOP.YWNative && TOP.YWNative.storeBuild); } catch (e) { return false; } })();
  var root = document.getElementById('stroot'), view = document.getElementById('stview'), sheetWrap = document.getElementById('stsheet'), toastEl = document.getElementById('sttoast');
  var OF = (function () { try { return TOP.YWOfficial || null; } catch (e) { return null; } })();
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  // The billing session may change before the launcher retires the frame.
  const billingOwner = OF?.accountId;
  function svg(d) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>'; }
  var tT = 0;
  function toast(m) { toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { toastEl.classList.remove('on'); }, 2800); }
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { if (!currentOwner()) return; try { localStorage.setItem(k, v); } catch (e) { /* 略過 */ } }
  function fmtTime(t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + (d.getHours() < 10 ? '0' : '') + d.getHours() + ':' + (d.getMinutes() < 10 ? '0' : '') + d.getMinutes(); }
  function coins(cny) { return (cny * (DATA.rate || 500)).toLocaleString('en-US'); }

  // ---------- 備份資料（和 supabase/functions/llm/index.ts 的 PLANS／SHOP／ITEMS 一樣） ----------
  var L = function (chat, adv, multi, memory, proactive, social, voice, image, ownApi, noAds) { return { chat: chat, adv: adv, multi: multi, memory: memory, proactive: proactive, social: social, voice: voice, image: image, ownApi: ownApi, noAds: noAds }; };
  var FALLBACK = {
    rate: 500,
    packs: [[6, 0], [30, 0], [68, 5], [98, 6], [128, 8], [198, 10], [328, 12], [648, 15]].map(function (c) { return { sku: 'c' + c[0], cny: c[0], coins: c[0] * 500, pct: c[1], bonus: Math.round(c[0] * 500 * c[1] / 100), first: c[0] !== 6 }; }),
    lens: [['minimal', '極簡模式', 'MINIMAL', 1, 50, 45], ['daily', '日常模式', 'DAILY', 51, 300, 100], ['detailed', '詳細模式', 'DETAILED', 301, 600, 150], ['immersive', '沉浸模式', 'IMMERSIVE', 601, 1000, 300], ['story', '劇情模式', 'STORY', 1001, 2000, 600], ['novel', '長篇模式', 'NOVEL', 2001, 4000, 1200]].map(function (l) { return { id: l[0], name: l[1], en: l[2], min: l[3], max: l[4], rc: l[5] }; }),
    bundles: { starter: { title: '餘溫新手禮包', price: 12, coins: 5000, items: ['frame-halo', 'frame-stardust', 'widget-aurora'], desc: '5,000 虹幣＋動態頭像框 ×2＋Widget 套裝 ×1' } },
    // 2026-12-05 版對話額度（和 supabase/functions/llm/quota.ts 一樣）
    lenCost: [[300, 1], [600, 2], [1000, 3], [2000, 5], [4000, 10], [8000, 20]], monthDays: 30,
    qpacks: [[50, 1500, '輕量補充包'], [100, 3000, '日常補充包'], [300, 7500, '進階對話包'], [500, 12500, '沉浸對話包'], [1000, 25000, '深度對話包'], [3000, 75000, '大型對話包'], [5000, 100000, '旗艦對話包']].map(function (q) { return { sku: 'q' + q[0], n: q[0], rc: q[1], name: q[2] }; }),
    callRates: { voice: 350, video: 550 },
    // 虹幣兌換對話（每則；超長篇 1,200 是暫定）與新人見面禮：和 quota.ts 的 COIN_PER_REPLY、WELCOME 一樣
    coinPerReply: { minimal: 45, daily: 100, detailed: 150, immersive: 300, story: 600, novel: 1200 },
    welcomeGift: { title: 'HELLO WARMTH · 新人見面禮', amount: 3500, cny: 7, chats: 0, voiceSec: 60, videoSec: 60, badge: 'badge-hello', firstDay: 46 },
    callRc: 350, welcome: 3500, firstMode: 'tier', freeThemes: ['dune', 'moonlake', 'neonrain', 'sakura', 'seoul', 'y2k', 'strawberry', 'midnight', 'angel', 'velvet', 'archive', 'pixel', 'ocean', 'vapor', 'winter', 'choco', 'forest', 'aurora', 'ink', 'harbor', 'candy', 'crystal', 'backstage', 'cherry', 'aquafin', 'citrus', 'bamboo', 'orbital', 'mixtape', 'origami', 'morpho', 'catnap', 'breeze', 'nautical'], minor: { single: 50, month: 200 },
    plans: [
      { id: 'free', dailyCoins: 1800, name: '初見', en: 'FREE', rank: 0, day: 0, month: 0, quarter: 0, year: 0, limits: L(50, 0, 3, 2, 1, 3, 0, 0, false, false) },
      // 2026-12-09：6 級付費會員（加暮光）、新價格；和 supabase/functions/llm/quota.ts、index.ts 的 PLANS 一樣（後端回來的表優先）
      { id: 'lite', dailyCoins: 2500, name: '晨曦', en: 'LITE', rank: 1, day: 3.9, month: 28, quarter: 78, year: 308, limits: L(100, 2, 5, 2, 1, 5, 1, 0, false, true) },
      { id: 'plus', dailyCoins: 5000, name: '微光', en: 'PLUS', rank: 2, day: 6.9, month: 48, quarter: 138, year: 528, limits: L(250, 5, 10, 5, 3, 10, 2, 0, true, true) },
      { id: 'twilight', dailyCoins: 6500, name: '暮光', en: 'TWILIGHT', rank: 3, day: 8.9, month: 68, quarter: 198, year: 738, limits: L(350, 10, 15, 7, 4, 15, 2, 0, true, true) },
      { id: 'premium', dailyCoins: 8000, name: '星語', en: 'PREMIUM', rank: 4, day: 12.9, month: 98, quarter: 288, year: 1068, limits: L(500, 15, 20, 10, 5, 20, 3, 1, true, true) },
      { id: 'pro', dailyCoins: 13000, name: '星環', en: 'PRO', rank: 5, day: 21.9, month: 168, quarter: 488, year: 1828, limits: L(1000, 30, 50, 20, 10, 40, 5, 2, true, true) },
      { id: 'infinity', dailyCoins: 25000, name: '無垠', en: 'INFINITY', rank: 6, day: 38.9, month: 298, quarter: 868, year: 3248, limits: L(2000, 60, 100, 40, 20, 80, 8, 3, true, true) }
    ],
    shop: [
      { id: 'desk', name: '桌面主題', en: 'WARMTH OS', preview: '免費預覽', tiers: [[6, '基礎桌面主題'], [12, '圖標與 Widget 套裝'], [18, '動態桌面及 Dock 動畫'], [28, '全系統沉浸式主題']] },
      { id: 'furniture', name: '3D 家具套裝', en: 'FURNITURE', preview: '3D 互動預覽', tiers: [[6, '小型家具套裝'], [12, '標準家具套裝'], [18, '完整房間家具'], [28, '大型主題家具及互動動畫']] },
      { id: 'board', name: '大型桌遊地圖', en: 'BOARD WORLD', preview: '地圖預覽', tiers: [[12, '標準主題地圖'], [18, '特殊事件地圖'], [22, '大型互動地圖'], [28, '完整世界地圖及專屬玩法']] },
      { id: 'brush', name: '繪畫筆刷', en: 'BRUSH STUDIO', preview: '試用 24 小時', tiers: [[6, '基礎材質筆刷'], [8, '進階仿真筆刷'], [10, '特殊效果筆刷'], [12, '高精度複合材質筆刷']] },
      { id: 'motion', name: '動畫素材包', en: 'MOTION STUDIO', preview: '素材展示', tiers: [[30, '粒子特效、動作模板、骨骼預設、轉場動畫、攝影機運鏡、物理參數預設']] },
      { id: 'app', name: 'App 買斷', en: 'APPS', preview: '免費試讀', tiers: [[58, '語伴學院（內測價；首發 ¥68、正式 ¥88）']] }
    ],
    items: [
      { sku: 'desk-dawn', cat: 'desk', name: '晨霧桌面', en: 'Dawn Mist', price: 6, desc: '基礎桌面主題' },
      { sku: 'desk-iris', cat: 'desk', name: '虹膜圖標組', en: 'Iris Icons', price: 12, desc: '圖標與 Widget 套裝' },
      { sku: 'desk-aurora', cat: 'desk', name: '極光 Dock', en: 'Aurora Dock', price: 18, desc: '動態桌面及 Dock 動畫' },
      { sku: 'desk-nocturne', cat: 'desk', name: '夜曲全系統', en: 'Nocturne OS', price: 28, desc: '全系統沉浸式主題' },
      { sku: 'furniture-tea', cat: 'furniture', name: '午後茶几', en: 'Tea Corner', price: 6, desc: '小型家具套裝' },
      { sku: 'furniture-study', cat: 'furniture', name: '書房標準組', en: 'Quiet Study', price: 12, desc: '標準家具套裝' },
      { sku: 'furniture-snow', cat: 'furniture', name: '雪屋整間', en: 'Snow Lodge', price: 18, desc: '完整房間家具' },
      { sku: 'furniture-rose', cat: 'furniture', name: '薔薇夜宴 · 哥德薔薇系列', en: 'Rose Nocturne', price: 28, desc: '大型主題家具及互動動畫' },
      { sku: 'board-harbor', cat: 'board', name: '港灣小鎮', en: 'Harbor Town', price: 12, desc: '標準主題地圖' },
      { sku: 'board-festival', cat: 'board', name: '燈節夜市', en: 'Lantern Fair', price: 18, desc: '特殊事件地圖' },
      { sku: 'board-sky', cat: 'board', name: '浮空群島', en: 'Sky Isles', price: 22, desc: '大型互動地圖' },
      { sku: 'board-world', cat: 'board', name: '新霓全境', en: 'Neon World', price: 28, desc: '完整世界地圖及專屬玩法' },
      { sku: 'brush-pastel', cat: 'brush', name: '粉彩', en: 'Soft Pastel', price: 6, desc: '粉粉的顏料、邊緣落下細粉' },
      { sku: 'brush-butter', cat: 'brush', name: '奶油水彩', en: 'Butter Watercolor', price: 8, desc: '柔和混色・濕邊擴散・紙張紋理' },
      { sku: 'brush-glow', cat: 'brush', name: '星塵光筆', en: 'Stardust', price: 10, desc: '特殊效果筆刷' },
      { sku: 'brush-oil', cat: 'brush', name: '厚塗油彩', en: 'Impasto', price: 12, desc: '高精度複合材質筆刷' },
      { sku: 'motion-basic', cat: 'motion', name: '動畫工作室素材包', en: 'Motion Kit', price: 30, desc: '粒子、動作模板、骨骼預設、轉場、運鏡、物理參數' },
      { sku: 'academy-full', cat: 'app', name: '語伴學院', en: 'Language Academy', price: 58, desc: '多種語言課程・永久買斷（內測價）' }
    ]
  };
  // 不賣的東西：聊天主題（2026-12 起全部免費，「主題」分類只放展示＋去套用）、官方劇本（劇本庫已移除）。
  // 後端還沒更新時 /plans 可能還帶著這些：載入時濾掉
  var OFF = { chat: 1, script: 1 };
  function noChat(d) {
    if (!d) return d;
    if (Array.isArray(d.items)) d.items = d.items.filter(function (it) { return it && !OFF[it.cat]; });
    if (Array.isArray(d.shop)) d.shop = d.shop.filter(function (c) { return c && !OFF[c.id]; });
    return d;
  }
  var EXTRA = { 'badge-hello': ['新人紀念徽章', 'HELLO WARMTH · 新人見面禮 · 可以顯示在個人頁'], 'bundle-starter': ['餘溫新手禮包', '已購買'], 'frame-halo': ['月暈流光', '動態頭像框'], 'frame-stardust': ['星塵環', '動態頭像框'], 'widget-aurora': ['極光玻璃', 'Widget 套裝'] };
  var DATA = FALLBACK, LIVE = false;
  var TIERC = { free: '#9AAAC3', lite: '#F4C7A6', plus: '#9FE0CF', twilight: '#EDB3C4', premium: '#AEC8F5', pro: '#C9B6FF', infinity: '#E9D7AE' };
  var ROWS = [['chat', '基礎聊天'], ['adv', '進階聊天'], ['multi', '多角色回覆'], ['memory', '記憶整理'], ['proactive', '主動訊息'], ['social', 'AI 社交生成'], ['voice', '語音分鐘'], ['image', 'AI 生圖'], ['ownApi', '自訂 API'], ['noAds', '去除廣告']];
  var TERMS = [['day', '日卡'], ['month', '月費'], ['quarter', '季費'], ['year', '年費']];
  // 多語：新加的對話額度、用量、額外對話包文字從 os/i18n.js 拿（沒載到就用這裡的中文）。
  // 商城其他文字還沒接多語：使用者自己在設定裡選過語言才換，免得照瀏覽器語言自動換成一半英文一半中文
  function T(k, d) { try { var I = window.WarmthI18n || TOP.WarmthI18n; return I && I.t && localStorage.getItem(I.KEY || 'warmth.lang') ? I.t(k, d) : d; } catch (e) { return d; } }
  function nf(n) { return Number(n || 0).toLocaleString('en-US'); }
  function lenCost() { return DATA.lenCost || FALLBACK.lenCost; }
  function ptsFor(chars) { var c = lenCost(); if (!(chars > 0)) return 0; for (var i = 0; i < c.length; i++) if (chars <= c[i][0]) return c[i][1]; return c[c.length - 1][1]; }
  function monthDays() { return DATA.monthDays || FALLBACK.monthDays; }
  function qpacks() { return DATA.qpacks || FALLBACK.qpacks; }
  function qpackOf(sku) { var l = qpacks(); for (var i = 0; i < l.length; i++) if (l[i].sku === sku) return l[i]; return null; }
  function callRates() { return DATA.callRates || FALLBACK.callRates; }
  function gift() { return DATA.welcomeGift || FALLBACK.welcomeGift; }
  var MOBILE = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var S = { name: '', chan: lsGet('warmth.store.chan', ''), buyOpt: null, coins: null, wallet: null, walletErr: '', walletOff: false, tasks: null, taskSt: '', pack: 'c30', watch: null, tab: 'member', cat: 'all', q: null, qErr: '', st: null, orders: null, owned: {}, term: {}, planIdx: 0 };
  function plan(id) { for (var i = 0; i < DATA.plans.length; i++) if (DATA.plans[i].id === id) return DATA.plans[i]; return DATA.plans[0]; }
  function item(sku) { for (var i = 0; i < DATA.items.length; i++) if (DATA.items[i].sku === sku) return DATA.items[i]; return null; }

  // ---------- 分頁 ----------
  function setTab(t) {
    if (!currentOwner()) return;
    S.tab = t;
    var tabs = root.querySelectorAll('.st-tabs button'), i;
    for (i = 0; i < tabs.length; i++) tabs[i].setAttribute('aria-selected', String(tabs[i].getAttribute('data-t') === t));
    root.querySelector('.st-ink').style.transform = 'translateX(' + ({ member: 0, shop: 100, topup: 200, me: 300 }[t]) + '%)';
    view.scrollTop = 0;
    if (t === 'member') renderMember(); else if (t === 'shop') renderShop(); else if (t === 'topup') renderTopup(); else renderMe();
  }

  // ---------- 會員卡＋今天的額度 ----------
  function quotaNotice() {
    if (!OF || !OF.base) return '這個網站沒有設定官方後端。';
    if (!OF.signedIn) return '登入餘溫之後，這裡會顯示你今天的對話額度。';
    return [S.st && OF.statusMessage(S.st), S.qErr].filter(Boolean).join(' ');
  }
  function quotaHtml() {
    var q = S.q, notice = quotaNotice();
    var retry = signed() && notice ? '<button type="button" class="wl-retry in" data-s="quotaretry">重新查詢</button>' : '';
    var note = (notice || !q) ? '<p class="st-qwhy" role="status">' + esc(notice || '讀取中…') + retry + '</p>' : '';
    if (!q) return '<div class="st-quota">' + note + '</div>';
    var lim = q.limits || plan(q.tier).limits, used = q.used || {}, left = Math.max(0, lim.chat - (used.chat || 0)), pct = lim.chat ? left / lim.chat * 100 : 0;
    var bars = ['adv', 'multi', 'memory', 'social'].filter(function (k) { return lim[k] > 0; }).map(function (k) {
      var u = used[k] || 0, w = Math.min(100, lim[k] ? u / lim[k] * 100 : 0);
      return '<div class="st-bar' + (u >= lim[k] ? ' full' : '') + '"><span>' + { adv: '進階聊天', multi: '多角色', memory: '記憶整理', social: '社交生成' }[k] + '<em>' + u + '/' + lim[k] + '</em></span><i style="--w:' + w + '%"></i></div>';
    }).join('');
    var extra = (q.monthUsed != null ? '<span>' + T('quota.month', '本月') + ' <b>' + nf(q.monthUsed) + '</b> / ' + nf(q.monthLimit || lim.chat * monthDays()) + '</span>' : '') +
      (q.pack != null ? '<span>' + T('quota.pack', '額外對話包') + ' <b>' + nf(q.pack) + '</b> ' + T('quota.times', '次') + '</span>' : '');
    return '<div class="st-quota">' + note + '<div class="st-qhead"><span class="num"><b>' + nf((plan(q.tier) || {}).dailyCoins || 0) + '</b><small> 虹幣／天</small></span><em>' + (q.via === 'pass' ? '日卡 · 到 ' + fmtTime(q.passUntil) : '每天到「任務」簽到領，當天有效（台北時間 0 點清空）') + '</em></div>' +
      '<div class="st-qx">基礎聊天剩餘 <b>' + nf(left) + '</b> / ' + nf(lim.chat) + '</div>' +
      '<i class="st-qbar' + (left <= 0 ? ' empty' : '') + '" style="--w:' + pct.toFixed(1) + '%"></i>' +
      (extra ? '<div class="st-qx">' + extra + '</div>' : '') +
      (bars ? '<div class="st-bars">' + bars + '</div>' : '') +
      (left <= 0 ? '<div class="st-warn">今天的對話額度用完了。' + (q.pack > 0 ? '接下來會先用額外對話包（剩 ' + nf(q.pack) + ' 次）。' : '可以用充值虹幣買額外對話包，或你同意的話用虹幣繼續聊，或開通會員。') + '<button type="button" data-s="jump" data-k="qpack">額外對話包</button> <button type="button" data-s="jump" data-k="plans">看方案</button></div>' : '') + '</div>';
  }
  function cardSection() {
    var q = S.q, tier = q ? q.tier : 'free', until = q ? (q.via === 'pass' ? q.passUntil : q.tierUntil) : null;
    var sub = tier === 'free' ? '開通會員，卡片會換成那個等級的材質' : q.via === 'pass' ? '日卡期間 · 拖曳轉動，點一下翻面' : '拖曳轉動 · 點一下翻面看權益';
    return '<section class="st-mycard"><div class="st-cardwrap">' + window.WarmthCard.html({ tier: tier, via: q && q.via, until: until, name: S.name, no: q && q.no, limits: q ? q.limits : plan('free').limits, w: 318, float: true }) + '</div>' +
      '<p class="st-cardhint">' + esc(sub) + '</p>' + quotaHtml() + '</section>';
  }
  var cards = [];
  function mountCards() {
    cards.forEach(function (c) { try { c.destroy(); } catch (e) { /* 略過 */ } }); cards = [];
    if (!window.WarmthCard) return;
    Array.prototype.forEach.call(view.querySelectorAll('.mc-scene'), function (sc) { cards.push(window.WarmthCard.mount(sc)); });
  }
  // 姓名、會員狀態與扣次各自讀取。只更新卡片，保留重試提示、
  // 目前焦點及進行中的用量請求，避免第二次讀取把第一次的錯誤蓋掉。
  function refreshMyCard() {
    var info = view.querySelector('.st-mycard');
    if (!info || S.tab !== 'me') return;
    var anchor = document.getElementById('usage');
    var offset = anchor && view.scrollTop - contentTop(anchor);
    var preserve = anchor && view.scrollTop > 0;
    info.outerHTML = cardSection();
    mountCards();
    if (preserve) view.scrollTop = contentTop(anchor) + offset;
  }
  function loadName() {
    try { var Y = TOP.YowenID, ss = Y && Y.session ? Y.session() : null; S.name = String((ss && (ss.nick || String(ss.login || '').split('@')[0])) || '').slice(0, 16); } catch (e) { S.name = ''; }
    if (W && W.api) W.api('/api/home/summary?view=names').then(function (r) {
      var u = r && r.user, n = u && (u.nickname || u.name);
      if (n && String(n).slice(0, 16) !== S.name) { S.name = String(n).slice(0, 16); if (S.tab === 'me') refreshMyCard(); else if (S.tab === 'member' && sheetWrap.hidden) { var y = view.scrollTop; setTab(S.tab); view.scrollTop = y; } }
    }, function () {});
  }

  // ---------- 會員 ----------
  function renderMember() {
    var cur = S.q ? S.q.tier : 'free', base = S.q ? S.q.base : 'free';
    var plans = DATA.plans.filter(function (p) { return p.rank > 0; });
    var html = cardSection() +
      '<div class="st-h" id="plans"><b>會員等級</b><small>免費＋付費 ' + plans.length + ' 級</small></div>' +
      '<div class="st-plans" id="stplans">' + plans.map(function (p) {
        var term = S.term[p.id] || 'month'; if (term === 'day' && !(p.day > 0)) term = 'month';
        var price = p[term], tc = TIERC[p.id];
        var per = term === 'day' ? '／日' : term === 'month' ? '／月' : term === 'quarter' ? '／季' : '／年';
        var save = term === 'day' ? '24 小時日卡' : term === 'quarter' ? '比月費省 ¥' + (p.month * 3 - p.quarter) : term === 'year' ? '比月費省 ¥' + (p.month * 12 - p.year) : '¥' + (p.month / 30).toFixed(1) + '／天';
        var lim = p.limits;
        var badge = p.id === base && p.id !== 'free' ? '目前' : p.id === 'premium' ? '推薦' : '';
        return '<article class="st-plan' + (p.id === cur ? ' cur' : '') + '" style="--tc:' + tc + '"><i class="glow"></i>' +
          '<div class="st-pcard">' + window.WarmthCard.html({ tier: p.id, static: true, w: 232, name: S.name, no: S.q && S.q.no, limits: lim }) + '</div>' +
          '<div class="st-price"><b>¥' + price + '</b><span>' + per + '</span>' + (badge ? '<span class="st-pbadge">' + badge + '</span>' : '') + '<em>' + esc(save) + '</em></div>' +
          '<div class="st-terms" role="group" aria-label="期間" data-wk-capsule="st-term-' + p.id + '">' + TERMS.filter(function (t) { return t[0] !== 'day' || p.day > 0; }).map(function (t) { return '<button type="button" data-s="term" data-p="' + p.id + '" data-k="' + t[0] + '" aria-pressed="' + (term === t[0]) + '">' + t[1] + '</button>'; }).join('') + '</div>' +
          '<ul class="st-perks">' +
            '<li><span>每日虹幣（簽到領，當天有效）</span><b>' + nf(p.dailyCoins || 0) + '</b></li>' +
            '<li><span>每月發放</span><b>' + nf((p.dailyCoins || 0) * monthDays()) + ' 虹幣</b></li>' +
            '<li><span>每日極簡／日常</span><b>' + Math.floor((p.dailyCoins || 0) / 45) + '／' + Math.floor((p.dailyCoins || 0) / 100) + ' 次</b></li>' +
            '<li' + (lim.adv ? '' : ' class="off"') + '><span>進階聊天</span><b>' + (lim.adv || '—') + '</b></li>' +
            '<li><span>多角色回覆</span><b>' + lim.multi + '</b></li>' +
            '<li><span>記憶整理</span><b>' + lim.memory + '</b></li>' +
            '<li><span>語音分鐘／AI 生圖</span><b>' + lim.voice + '／' + lim.image + '</b></li>' +
            '<li><span>自訂 API · 去廣告</span><b>' + (lim.ownApi ? '✓' : '—') + ' · ' + (lim.noAds ? '✓' : '—') + '</b></li>' +
          '</ul>' +
          (term === 'day' ? '<button type="button" class="st-buy" data-s="buy" data-kind="pass" data-sku="' + p.id + '">買' + p.name + '日卡</button></article>'
            : '<button type="button" class="st-buy" data-s="buy" data-kind="member" data-sku="' + p.id + ':' + term + '">' + (p.id === base ? '續費' : '開通' + p.name) + '</button></article>');
      }).join('') + '</div><div class="st-dots" id="stdots">' + plans.map(function (p, i) { return '<i' + (i === S.planIdx ? ' class="on"' : '') + '></i>'; }).join('') + '</div>' +
      costHtml() +
      '<div class="st-h"><b>收費與額度一覽</b><small>每天 0 點恢復</small></div>' + table() +
      '<p class="st-note">每天的額度在台北時間 0 點恢復；基礎聊天每月最多＝每天額度 × ' + monthDays() + '（日卡那 24 小時的額度不算進每月）。「主動訊息」目前算在基礎聊天裡；「語音分鐘」「AI 生圖」走另外的服務，這一版還沒開始計量。</p>' +
      availHtml() + qpackHtml() +
      lensHtml() +
      '<p class="st-note">會員是 1 元＝' + (DATA.rate || 500) + ' 虹幣。商城素材買了就永久解鎖，不會因為會員到期而失效。</p>';
    view.innerHTML = '<div>' + html + '</div>';
    mountCards();
    var pl = document.getElementById('stplans');
    if (pl) {
      pl.scrollLeft = S.planScroll || 0;
      pl.addEventListener('scroll', function () {
        S.planScroll = pl.scrollLeft;
        var i = Math.round(pl.scrollLeft / 272), d = document.querySelectorAll('#stdots i');
        if (i !== S.planIdx) { S.planIdx = i; for (var k = 0; k < d.length; k++) d[k].className = k === i ? 'on' : ''; }
      }, { passive: true });
    }
  }
  // 扣次規則：照回覆字數（表在 quota.ts 的 LEN_COST）
  function costHtml() {
    var c = lenCost(), prev = 0;
    return '<div class="st-h" id="stcost"><b>' + T('quota.rule', '扣次規則') + '</b><small>' + T('quota.rule.sub', '照回覆字數') + '</small></div>' +
      '<div class="st-cost st-cost6">' + c.map(function (r) { var h = '<div><b>' + r[1] + '</b><small>' + nf(prev + 1) + '～' + nf(r[0]) + ' 字<br>扣 ' + r[1] + ' 次</small></div>'; prev = r[0]; return h; }).join('') + '</div>' +
      '<p class="st-note">發送前，聊天輸入區上方會顯示這個聊天長度<b>最多</b>扣幾次；回覆寫完照<b>實際字數</b>結算，多扣的退回。附一張圖多 1 次。群聊照實際生成回覆的角色數計（每個角色一則），用「多角色回覆」的次數。模型出錯、沒有回話的那一次全部退回。<b>用自己的 API 金鑰聊天不扣任何次數。</b></p>';
  }
  // 各等級每天實際能聊幾句（只用這一種長度時）
  function availHtml() {
    var L = DATA.lens || FALLBACK.lens, plans = DATA.plans;
    return '<div class="st-h"><b>' + T('quota.avail', '每天實際可聊') + '</b><small>' + T('quota.avail.sub', '只用一種長度時') + '</small></div>' +
      '<div class="st-table"><div class="sc"><table><thead><tr><th>聊天長度</th>' + plans.map(function (p) { return '<th style="color:' + TIERC[p.id] + '">' + p.name + '</th>'; }).join('') + '</tr></thead><tbody>' +
      L.map(function (l) { var pt = Math.max(1, ptsFor(l.max)); return '<tr><td>' + esc(l.name.replace(/模式$/, '')) + '<small style="display:block;color:var(--dim)">' + pt + ' 次／句</small></td>' + plans.map(function (p) { return '<td>' + nf(Math.floor(p.limits.chat / pt)) + '</td>'; }).join('') + '</tr>'; }).join('') +
      '</tbody></table></div></div>';
  }
  // 額外對話包：只能用充值虹幣買，不自動購買
  function qpackHtml() {
    return '<div class="st-h" id="qpack"><b>' + T('quota.qpack', '額外對話包') + '</b><small>' + T('quota.qpack.sub', '只收充值虹幣') + '</small></div>' +
      '<div class="st-list st-qpacks">' + qpacks().map(function (k) {
        return '<div class="st-li"><div><b>' + esc(k.name) + ' · ' + nf(k.n) + ' 次</b><small>' + nf(k.rc) + ' 虹幣 · ≈ ¥' + (k.rc / (DATA.rate || 500)).toFixed(0) + ' · 每次 ' + (k.rc / k.n) + ' 虹幣</small></div>' +
          '<button type="button" class="x" data-s="qpack" data-sku="' + k.sku + '">購買</button></div>';
      }).join('') + '</div>' +
      '<p class="st-note">' + T('quota.qpack.note', '每日額度用完後才會用額外對話包；跟每日額度分開記、可累積、不過期，會員到期也保留。只能用充值虹幣買（贈送虹幣不能用），不能用在語音、視訊通話；不會自動購買，每次都會先告訴你價格和剩餘。') + '</p>';
  }
  // 聊天長度：每種長度一句多少虹幣（免費額度用完、你同意之後才扣）
  function lensHtml() {
    var L = DATA.lens || FALLBACK.lens, rate = DATA.rate || 500;
    return '<div class="st-h" id="lens"><b>聊天長度與虹幣</b><small></small></div>' +
      '<div class="st-lens">' + L.map(function (l) {
        return '<div><span><b>' + esc(l.name) + '</b><small>' + l.min.toLocaleString('en-US') + '～' + l.max.toLocaleString('en-US') + ' 字 · ' + esc(l.en) + '</small></span><em><b class="num">' + l.rc + '</b> 虹幣／次<small>≈ ¥' + (l.rc / rate).toFixed(2) + '</small></em></div>';
      }).join('') +
      '<div class="call"><span><b>' + T('quota.call.voice', 'AI 語音通話') + '</b><small>付費虹幣起價 · 會員折扣待公布 · 通話目前還沒開始計費</small></span><em><b class="num">' + callRates().voice + '</b> 虹幣／分鐘起</em></div>' +
      '<div class="call"><span><b>' + T('quota.call.video', 'AI 視訊通話') + '</b><small>付費虹幣起價 · 會員折扣待公布 · 通話目前還沒開始計費</small></span><em><b class="num">' + callRates().video + '</b> 虹幣／分鐘起</em></div></div>' +
      '<button type="button" class="st-btn" data-s="length">設定聊天長度</button>' +
      '<p class="st-note">扣費順序：每日額度 → 額外對話額度 → 虹幣逐則兌換。額度內不扣虹幣；兩種額度都用完後，你確認才會用虹幣兌換（贈送虹幣也能用，先扣贈送、再扣充值；不會自動扣）。超長篇的價格是暫定。每則先預扣這個長度的上限，回覆寫完照實際字數結算、多扣的退回；沒有回覆就全部退回。AI 角色不會主動催你充值或買東西。</p>';
  }
  function table() {
    var plans = DATA.plans;
    var cell = function (p, k) { var v = p.limits[k]; if (typeof v === 'boolean') return v ? '<td class="y">✓</td>' : '<td class="n">—</td>'; return v ? '<td>' + v + '</td>' : '<td class="n">0</td>'; };
    return '<div class="st-table"><div class="sc"><table><thead><tr><th>權益</th>' + plans.map(function (p) { return '<th style="color:' + TIERC[p.id] + '">' + p.name + '</th>'; }).join('') + '</tr></thead><tbody>' +
      [['day', '日費'], ['month', '月費'], ['quarter', '季費'], ['year', '年費']].map(function (t) { return '<tr><td>' + t[1] + '</td>' + plans.map(function (p) { return '<td>' + (p[t[0]] ? '¥' + p[t[0]] : t[0] === 'day' && p.rank ? '—' : '¥0') + '</td>'; }).join('') + '</tr>'; }).join('') +
      '<tr><td>每日虹幣（簽到領）</td>' + plans.map(function (p) { return '<td>' + nf(p.dailyCoins || 0) + '</td>'; }).join('') + '</tr>' +
      '<tr><td>每月發放虹幣</td>' + plans.map(function (p) { return '<td>' + nf((p.dailyCoins || 0) * monthDays()) + '</td>'; }).join('') + '</tr>' +
      '<tr><td>每日極簡／日常</td>' + plans.map(function (p) { return '<td>' + Math.floor((p.dailyCoins || 0) / 45) + '／' + Math.floor((p.dailyCoins || 0) / 100) + '</td>'; }).join('') + '</tr>' +
      ROWS.filter(function (r) { return r[0] !== 'chat'; }).map(function (r) { return '<tr><td>' + r[1] + '</td>' + plans.map(function (p) { return cell(p, r[0]); }).join('') + '</tr>'; }).join('') +
      '<tr><td>贈送虹幣</td>' + plans.map(function () { return '<td class="n">0</td>'; }).join('') + '</tr></tbody></table></div></div>';
  }

  // ---------- 素材 ----------
  var CATS = [['all', '全部'], ['theme', '主題'], ['furniture', '家具'], ['board', '桌遊'], ['brush', '筆刷'], ['motion', '動畫'], ['app', 'App']];
  function inCat(it) { return S.cat === 'all' || it.cat === S.cat || (S.cat === 'theme' && it.cat === 'desk'); }
  function renderShop() {
    var list = DATA.items.filter(inCat);
    var hero = S.cat === 'all' || S.cat === 'furniture' ? item('furniture-rose') : S.cat === 'brush' ? item('brush-butter') : list[list.length - 1];
    var shopCats = DATA.shop.filter(function (c) { return S.cat === 'all' ? false : c.id === S.cat || (S.cat === 'theme' && c.id === 'desk'); });
    var html = '<div class="st-cats wk-cap-soft" role="group" aria-label="分類" data-wk-capsule="st-cats">' + CATS.map(function (c) { return '<button type="button" data-s="cat" data-k="' + c[0] + '" aria-pressed="' + (S.cat === c[0]) + '">' + c[1] + '</button>'; }).join('') + '</div>' +
      (hero ? '<button type="button" class="st-hero" data-s="item" data-sku="' + hero.sku + '"><div class="art">' + art(hero, true) + '</div><div class="txt"><small>' + esc(catName(hero.cat)) + '</small><h2>' + esc(hero.name) + '</h2><p>' + esc(hero.en || '') + '</p><div class="tags"><span class="p">¥' + hero.price + '</span><span>' + esc((catOf(hero.cat) || {}).preview || '預覽') + '</span><span>' + (S.owned[hero.sku] ? '已擁有' : '永久解鎖') + '</span></div></div></button>' : '') +
      '<div class="st-grid">' + list.filter(function (it) { return it !== hero; }).map(function (it) {
        var trying = window.WarmthTrial ? !!window.WarmthTrial.until(it.sku) : false;
        return '<button type="button" class="st-item" data-s="item" data-sku="' + it.sku + '"><div class="art">' + art(it) + '</div>' + (S.owned[it.sku] ? '<span class="own">已擁有</span>' : trying ? '<span class="try">試用中</span>' : '') +
          '<div class="meta"><b>' + esc(it.name) + '</b><small>' + esc(it.desc) + '</small><div class="pr"><b>¥' + it.price + '</b><em>' + coins(it.price) + ' 虹幣</em></div></div></button>';
      }).join('') + '</div>' +
      shopCats.map(function (c) { return '<div class="st-h"><b>' + esc(c.name) + '</b><small>價位</small></div><div class="st-price-list">' + c.tiers.map(function (t) { return '<div><b>¥' + t[0] + '</b><span>' + esc(t[1]) + '</span><em>' + coins(t[0]) + ' 虹幣</em></div>'; }).join('') + '</div>'; }).join('') +
      '<p class="st-note">素材買了就永久解鎖，不會因為會員到期而失效。商品頁可以先免費預覽；筆刷可以先試用 24 小時；聊天主題與聊天背景全部免費。<b>這一版的素材是商城的示意（預覽可以玩），套用到聊天室、桌面、3D 房間的功能會跟著素材陸續上架。</b></p>';
    if (S.cat === 'all' || S.cat === 'theme') html += freeThemesHtml();
    html += soonHtml() + principlesHtml();
    view.innerHTML = '<div>' + html + '</div>';
  }
  function freeThemesHtml() {
    var X = window.WXT;
    if (!X || !X.list) return '';
    var list = X.list.filter(function (t) { return t && t.id; });
    return '<div class="st-h"><b>聊天主題 · 全部免費</b><small>共 ' + list.length + ' 套</small></div><div class="st-free">' + list.map(function (t) {
      return '<div class="t"><i style="background:' + X.art(t.id) + ' center/cover"></i><b>' + esc(t.n) + '</b><small>' + esc(t.en) + '</small></div>';
    }).join('') + '</div><p class="st-note">聊天主題與聊天背景全部免費，不用購買：在「消息 → 主題」或聊天室的「外觀」直接套用；14 套基本配色也一直免費。</p>';
  }
  function soonHtml() {
    return '<div class="st-h"><b>準備中</b><small></small></div><div class="st-soon">' +
      '<div><b>創作者計畫</b><p>自行上架原創主題、角色卡、桌面 Widget、家具、表情包、遊戲劇本等素材；自訂主題工作室只開放給會員。先扣支付渠道費，再按創作者等級分潤（普通創作者 65%，付費創作者最高 90%），每一筆都公開渠道費與平台費。</p><div class="split"><span><b class="num">65–90%</b><small>創作者分潤</small></span><span><b class="num">10–35%</b><small>平台服務費</small></span></div><small>比例按扣除渠道費後的金額計算；付款渠道還沒開通。</small><button type="button" class="st-soon-go" data-s="creator">分潤規則與試算 ›</button></div>' +
      '<div><b>角色客製化</b><p>額外角色欄位 5,000 虹幣（¥10）。音色、立繪與模型定製，依實際生成及製作成本另外報價。</p></div></div>';
  }
  function principlesHtml() {
    return '<div class="st-h"><b>商城營運原則</b><small></small></div><ol class="st-rules">' +
      '<li>聊天主題與聊天背景全部免費，不販售。</li><li>數位裝飾商品一次購買、永久使用；已經買過的不會重複扣費。</li><li>所有商品都有完整預覽，並標示人民幣等值價格。</li><li>不做付費隨機抽取，也不做強迫限時消費。</li><li>支援購買紀錄、消費上限與未成年消費保護。</li><li>AI 角色不會主動施壓要你充值或購買。</li><li>基礎聊天、資料管理與安全功能，不會因為沒付費而被不合理限制。</li></ol>';
  }
  function catOf(id) { for (var i = 0; i < DATA.shop.length; i++) if (DATA.shop[i].id === id) return DATA.shop[i]; return null; }
  function catName(id) { var c = catOf(id); return c ? c.name : ''; }

  // 每件商品的插畫：同一分類同一種構圖，配色各自不同（原創，不用任何既有作品的圖）
  var PAL = {
    'chat-moonlit': ['#1B2440', '#3B4A7A', '#F2E6C9', '#AEC8F5'], 'chat-glass': ['#0F2030', '#2E5A78', '#DFF3FF', '#9FE0CF'], 'chat-tide': ['#061528', '#0D3B66', '#7FE3FF', '#3BC9DB'], 'chat-rose': ['#1A0710', '#5C1630', '#F4C6CF', '#C9374B'],
    'desk-dawn': ['#2A2440', '#8C7BA8', '#FFE2CC', '#F4C7A6'], 'desk-iris': ['#16142E', '#4B3F8F', '#E5DDFF', '#B9A5FF'], 'desk-aurora': ['#04141C', '#0E4A4F', '#9FFFE0', '#6FA8FF'], 'desk-nocturne': ['#07070F', '#232046', '#E9D7AE', '#8F7BFF'],
    'furniture-tea': ['#2B1E16', '#6B4A33', '#F1DFC6', '#C89B6D'], 'furniture-study': ['#14202A', '#35505E', '#E2D8C3', '#8AA6A0'], 'furniture-snow': ['#1A2638', '#4E6A8C', '#F4FAFF', '#BFD9F2'], 'furniture-rose': ['#14060C', '#4A0F22', '#E9C9A8', '#B3243F'],
    'board-harbor': ['#0E2233', '#2C6E8C', '#F2E2C4', '#6FB4FF'], 'board-festival': ['#1C0A16', '#6B1F3A', '#FFD98A', '#FF8F6B'], 'board-sky': ['#14203C', '#6F8FD8', '#FFFFFF', '#A8E0FF'], 'board-world': ['#050914', '#1B2550', '#7CF5FF', '#FF6FD8'],
    'brush-pastel': ['#F3ECE4', '#E3D3E8', '#9FB8E0', '#F0A9B8'], 'brush-butter': ['#F6EFE2', '#EBD9B8', '#F2A7A0', '#9FC7E8'], 'brush-glow': ['#0A0F24', '#1E2A5A', '#FFE9A8', '#B9A5FF'], 'brush-oil': ['#2A1A12', '#6B3A1E', '#E8B04B', '#C2462C'],
    'motion-basic': ['#080B18', '#1E2350', '#AEC8F5', '#FF9FC4'],
    'academy-full': ['#2B1820', '#8C4A5E', '#FFF1E6', '#F6B8C8']
  };
  function themeOf(it) { var X = window.WXT; return it && it.cat === 'chat' && X ? X.get(String(it.sku).replace(/^chat-/, '')) : null; }
  function art(it, big) {
    var th = themeOf(it);
    if (th) return '<div class="fx wxt" style="background:' + window.WXT.art(th.id) + ' center/cover"><i class="b1" style="background:' + th.chat.theirs[0] + '"></i><i class="b2" style="background:' + th.chat.mine[0] + '"></i></div>' + (big ? '<div class="fx" style="background:linear-gradient(180deg,transparent 35%,rgba(5,8,15,.85))"></div>' : '');
    var p = PAL[it.sku] || ['#111A2B', '#2A3550', '#E8EDF6', '#AEC8F5'], bg = 'background:radial-gradient(120% 90% at 20% 0%,' + p[1] + ',' + p[0] + ' 70%)';
    var s = '';
    if (it.cat === 'chat') s = '<svg viewBox="0 0 200 128" preserveAspectRatio="xMidYMid slice"><rect x="22" y="22" width="96" height="26" rx="13" fill="' + p[2] + '" opacity=".92"/><rect x="82" y="56" width="96" height="26" rx="13" fill="' + p[3] + '"/><rect x="22" y="90" width="64" height="22" rx="11" fill="' + p[2] + '" opacity=".8"/><circle cx="172" cy="24" r="10" fill="' + p[2] + '" opacity=".35"/></svg>';
    else if (it.cat === 'desk') { s = '<svg viewBox="0 0 200 128" preserveAspectRatio="xMidYMid slice"><rect x="66" y="8" width="68" height="120" rx="14" fill="' + p[0] + '" stroke="' + p[2] + '" stroke-opacity=".4"/>'; for (var r = 0; r < 3; r++) for (var c = 0; c < 3; c++) s += '<rect x="' + (75 + c * 18) + '" y="' + (40 + r * 18) + '" width="13" height="13" rx="4" fill="' + ((r + c) % 2 ? p[3] : p[2]) + '" opacity=".9"/>'; s += '<rect x="75" y="18" width="49" height="16" rx="5" fill="' + p[3] + '" opacity=".6"/><rect x="72" y="106" width="56" height="14" rx="6" fill="' + p[2] + '" opacity=".25"/></svg>';}
    else if (it.cat === 'furniture') s = '<svg viewBox="0 0 200 128" preserveAspectRatio="xMidYMid slice"><path d="M30 100 100 70 170 100 100 128z" fill="' + p[2] + '" opacity=".12"/><path d="M60 88l40-18 40 18v14l-40 18-40-18z" fill="' + p[3] + '"/><path d="M60 88l40 18 40-18" fill="none" stroke="' + p[2] + '" stroke-opacity=".5"/><path d="M60 72l40-18 40 18v16l-40-18-40 18z" fill="' + p[3] + '" opacity=".7"/><rect x="146" y="40" width="4" height="58" fill="' + p[2] + '" opacity=".7"/><path d="M136 40h24l-6-16h-12z" fill="' + p[2] + '"/><circle cx="148" cy="40" r="14" fill="' + p[2] + '" opacity=".18"/></svg>';
    else if (it.cat === 'board') { s = '<svg viewBox="0 0 200 128" preserveAspectRatio="xMidYMid slice">'; for (var y = 0; y < 5; y++) for (var x = 0; x < 6; x++) { var cx = 100 + (x - y) * 15, cy = 30 + (x + y) * 8.5; s += '<path d="M' + cx + ' ' + cy + 'l14 7.5-14 7.5-14-7.5z" fill="' + ((x * 3 + y * 5) % 4 === 0 ? p[3] : p[2]) + '" opacity="' + ((x + y) % 3 === 0 ? .95 : .35) + '"/>'; } s += '<circle cx="118" cy="52" r="5" fill="' + p[3] + '"/></svg>'; }
    else if (it.cat === 'brush') s = '<svg viewBox="0 0 200 128" preserveAspectRatio="xMidYMid slice"><rect width="200" height="128" fill="' + p[0] + '"/><path d="M14 92C50 40 90 110 130 56s50-10 60-20" fill="none" stroke="' + p[2] + '" stroke-width="16" stroke-linecap="round" opacity=".75"/><path d="M20 104C60 70 110 120 186 70" fill="none" stroke="' + p[3] + '" stroke-width="9" stroke-linecap="round" opacity=".7"/></svg>';
    else s = '<svg viewBox="0 0 200 128" preserveAspectRatio="xMidYMid slice"><circle cx="100" cy="64" r="40" fill="none" stroke="' + p[2] + '" stroke-opacity=".5"/><circle cx="100" cy="64" r="22" fill="none" stroke="' + p[3] + '" stroke-opacity=".8"/><circle cx="140" cy="64" r="5" fill="' + p[3] + '"/><circle cx="74" cy="38" r="3" fill="' + p[2] + '"/><circle cx="60" cy="80" r="2" fill="' + p[2] + '"/><path d="M30 110h140" stroke="' + p[2] + '" stroke-opacity=".3" stroke-dasharray="4 6"/></svg>';
    return '<div class="fx" style="' + bg + '">' + s + '</div>' + (big ? '<div class="fx" style="background:linear-gradient(180deg,transparent 35%,rgba(5,8,15,.85))"></div>' : '');
  }

  // ---------- 商品頁＋預覽 ----------
  var stopPv = null;
  function openItem(sku) {
    var it = item(sku); if (!it) return;
    if (it.cat === 'app') { openApp(it); return; }
    var c = catOf(it.cat), trying = window.WarmthTrial ? window.WarmthTrial.until(sku) : 0, owned = !!S.owned[sku], bid = sku.replace('brush-', '');
    var bar = { chat: themeOf(it) ? [['chat', '聊天室'], ['head', '頭圖'], ['replay', '播放訊息動畫']] : [['day', '白天'], ['night', '夜晚'], ['replay', '播放訊息動畫']], desk: [['tap', '點圖示'], ['dock', 'Dock 動畫']], furniture: [['m0', '原色'], ['m1', '胡桃木'], ['m2', '霧白']], board: [['spin', '環繞'], ['event', '事件格']], brush: [['clear', '清空畫布'], ['paper', '換紙']], motion: [['p', '粒子'], ['t', '轉場'], ['c', '運鏡']] }[it.cat] || [];
    openSheet('<div class="st-grab"></div><h2>' + esc(it.name) + '</h2><p class="sub">' + esc(c ? c.name + ' · ' : '') + esc(it.desc) + '</p>' +
      '<div class="st-pv" id="stpv"></div>' +
      '<div class="st-pvbar wk-cap-soft" data-wk-capsule="st-pv">' + bar.map(function (b, i) { return '<button type="button" data-s="pv" data-k="' + b[0] + '" aria-pressed="' + (i === 0 && it.cat !== 'brush' && it.cat !== 'board') + '">' + b[1] + '</button>'; }).join('') + '</div>' +
      '<div class="st-kv"><span>價格</span><b>¥' + it.price + ' · ' + coins(it.price) + ' 虹幣</b></div>' +
      '<div class="st-kv"><span>解鎖</span><b>永久，不因會員到期失效</b></div>' +
      (it.cat === 'brush' ? '<div class="st-kv"><span>試用</span><b>' + (owned ? '已經擁有了' : trying ? '試用中，到 ' + fmtTime(trying) : '看一支廣告可以試用 24 小時（會員免看）') + '</b></div>' : '') +
      '<div style="display:flex;gap:8px;margin-top:14px">' +
        (it.cat === 'brush' && !owned && !trying ? '<button type="button" class="st-btn" style="margin:0" data-s="trial" data-sku="' + sku + '" data-name="' + esc(it.name) + '">試用 24 小時</button>' : '') +
        (it.cat === 'brush' && (owned || trying) ? '<button type="button" class="st-btn" style="margin:0" data-s="paint" data-b="' + bid + '">去流光畫室畫畫看</button>' : '') +
        (owned ? '<button type="button" class="st-btn" style="margin:0" disabled>已擁有</button>' : '<button type="button" class="st-btn pri" style="margin:0" data-s="buy" data-kind="item" data-sku="' + sku + '">購買 ¥' + it.price + '</button>') + '</div>' +
      (it.cat === 'brush' ? '<p class="st-note">試用 24 小時：會員免廣告直接試用；已確認成年的人看一支自願的廣告；還沒確認成年的不放廣告，每天可以免費試用一次。到期只會鎖回筆刷，畫好的作品不受影響；不會自動扣款。</p>' : '') +
      (it.cat === 'chat' ? '' : '<p class="st-note">預覽是示意，素材套用到桌面、3D 房間的功能會跟著素材上架。</p>'), it.name);
    mountPreview(it);
  }
  // App 買斷（目前只有語伴學院）：照實際有的內容寫，不寫企劃書的目標數字
  function openApp(it) {
    var owned = !!S.owned[it.sku], AI = window.AcademyIndex || {}, ks = Object.keys(AI), tv = 0, tq = 0;
    ks.forEach(function (k) { tv += AI[k].vocab || 0; tq += AI[k].q || 0; });
    openSheet('<div class="st-grab"></div><h2>' + esc(it.name) + '</h2><p class="sub">' + esc(it.en || '') + ' · 永久買斷</p>' +
      '<div class="st-kv app"><span>價格</span><b>¥' + it.price + ' · ' + coins(it.price) + ' 虹幣（內測價；首發 ¥68、正式 ¥88，已買的不用補差價）</b></div>' +
      (ks.length ? '<div class="st-kv app"><span>語言</span><b>' + ks.length + ' 種：' + esc(ks.map(function (k) { return (AI[k].n || k) + (AI[k].developing?.length ? '（部分開放）' : ''); }).join('、')) + '</b></div>' +
        '<div class="st-kv app"><span>內容</span><b>共 ' + tv.toLocaleString('en-US') + ' 個單字、' + tq.toLocaleString('en-US') + ' 題練習（含由單字和例句出的題），各語言可用單元不同，泰文目前只有發音入門，其他章節開發中</b></div>' : '') +
      '<div class="st-kv app"><span>功能</span><b>學習地圖、單字卡與間隔複習、錯題本、程度測驗、5 種學習遊戲、學習報告、AI 私人老師與寫作批改</b></div>' +
      '<div class="st-kv app"><span>試讀</span><b>已開放的入門及第一個等級免費</b></div>' +
      '<p class="st-note">教材是餘溫自編的練習教材（AI 輔助編寫），結構檢查過，還沒有經過母語教師逐題審校；不是官方檢定題庫。發音用裝置語音，不是真人錄音。AI 老師與寫作批改每次用你的 AI 額度（跟聊天一樣算）。其他語言之後陸續開放、包含在買斷內，還在製作中，不保證時程。</p>' +
      '<div style="display:flex;gap:8px;margin-top:14px"><button type="button" class="st-btn" style="margin:0" data-s="academy">免費試讀</button>' +
        (owned ? '<button type="button" class="st-btn pri" style="margin:0" data-s="academy">已擁有 · 打開</button>' : '<button type="button" class="st-btn pri" style="margin:0" data-s="buy" data-kind="item" data-sku="' + it.sku + '">購買 ¥' + it.price + '</button>') + '</div>', it.name);
  }
  function mountPreview(it) {
    if (stopPv) { stopPv(); stopPv = null; }
    var el = document.getElementById('stpv'); if (!el) return;
    var p = PAL[it.sku] || ['#111A2B', '#2A3550', '#E8EDF6', '#AEC8F5'];
    var fn = { chat: themeOf(it) ? pvTheme : pvChat, desk: pvDesk, furniture: pv3d, board: pvBoard, brush: pvBrush, motion: pvMotion }[it.cat];
    if (fn) stopPv = fn(el, p, it) || null;
  }
  function pvChat(el, p) {
    var night = true, lines = [['嗨，今天過得怎麼樣？', 0], ['有點累，但想到可以跟你說話就好多了', 1], ['那今晚就慢慢聊吧，我在', 0], ['好 🌙', 1]];
    function draw() {
      var bg = night ? 'linear-gradient(180deg,' + p[1] + ',' + p[0] + ')' : 'linear-gradient(180deg,' + p[2] + ',#FFFFFF)', fg = night ? '#fff' : '#1A1E2A';
      el.innerHTML = '<div class="pv-chat" style="background:' + bg + ';color:' + fg + '"><div class="hd"><i style="background:' + p[3] + '"></i>TA</div>' + lines.map(function (l, i) {
        return '<div class="m' + (l[1] ? ' me' : '') + '" style="animation-delay:' + (i * 0.45) + 's;background:' + (l[1] ? p[3] : (night ? 'rgba(255,255,255,.12)' : p[1])) + ';color:' + (l[1] ? '#0B1020' : (night ? '#fff' : '#fff')) + '">' + esc(l[0]) + '</div>';
      }).join('') + '</div><span class="st-pvhint">CHAT PREVIEW · ' + (night ? 'NIGHT' : 'DAY') + '</span>';
    }
    draw();
    el.__pv = function (k) { if (k === 'day') night = false; if (k === 'night') night = true; draw(); };
  }
  // 真的聊天主題：頭圖、底紋、氣泡都用主題自己的
  function pvTheme(el, p, it) {
    var X = window.WXT, t = themeOf(it), mode = 'chat', lines = [['嗨，今天過得怎麼樣？', 0], ['有點累，但想到可以跟你說話就好多了', 1], ['那今晚就慢慢聊吧，我在', 0], ['好 🌙', 1]];
    function draw() {
      if (mode === 'head') { el.innerHTML = '<div class="pv-head" style="background:' + X.art(t.id) + ' center/cover"><b style="color:' + t.p.ink + '">' + esc(t.title || t.en) + '</b></div><span class="st-pvhint">頁首預覽 · ' + esc(t.en) + '</span>'; return; }
      var v = X.vars(t.id) || {};
      el.innerHTML = '<div class="pv-chat" style="background:' + v['--x-bg'] + ';color:' + t.p.ink + '"><div class="hd" style="background:' + X.art(t.id) + ' center/cover;color:' + t.p.ink + '"><i style="background:' + t.p.ac + '"></i>' + esc(t.n) + '</div>' + lines.map(function (l, i) {
        var c = l[1] ? t.chat.mine : t.chat.theirs;
        return '<div class="m' + (l[1] ? ' me' : '') + '" style="animation-delay:' + (i * 0.45) + 's;background:' + c[0] + ';color:' + c[1] + '">' + esc(l[0]) + '</div>';
      }).join('') + '</div><span class="st-pvhint">聊天預覽 · ' + esc(t.en) + '</span>';
    }
    draw();
    el.__pv = function (k) { if (k === 'chat' || k === 'head') mode = k; draw(); };
  }
  function pvDesk(el, p) {
    var ic = ''; for (var i = 0; i < 12; i++) ic += '<i style="background:' + (i % 3 === 0 ? p[3] : i % 3 === 1 ? p[2] : p[1]) + '"></i>';
    el.innerHTML = '<div class="pv-desk" style="background:radial-gradient(80% 60% at 50% 20%,' + p[1] + ',' + p[0] + ')"><div class="pv-phone" style="background:linear-gradient(180deg,' + p[1] + ',' + p[0] + ')"><div class="g"><span class="wd" style="background:' + p[3] + '55"></span>' + ic + '</div><div class="dock" style="background:' + p[2] + '33"><i style="background:' + p[3] + '"></i><i style="background:' + p[2] + '"></i><i style="background:' + p[3] + '"></i><i style="background:' + p[2] + '"></i></div></div></div><span class="st-pvhint">DESKTOP SANDBOX · 點圖示</span>';
    el.__pv = function (k) { var d = el.querySelectorAll('.dock i'); for (var i = 0; i < d.length; i++) d[i].style.animationDuration = k === 'dock' ? '.8s' : '3s'; };
  }
  function pv3d(el, p, it) {
    var mats = [[p[3], p[2]], ['#6B4A33', '#C89B6D'], ['#D8DDE4', '#F4F6F8']], m = mats[0], rx = -24, ry = 35, raf = 0, auto = true;
    function box(x, y, z, w, h, d, c1, c2) {
      // 一個長方體：六個面
      var f = function (t, W, H, col) { return '<i style="width:' + W + 'px;height:' + H + 'px;margin:' + (-H / 2) + 'px 0 0 ' + (-W / 2) + 'px;transform:' + t + ';background:' + col + '"></i>'; };
      return '<div class="f" style="transform:translate3d(' + x + 'px,' + y + 'px,' + z + 'px)">' +
        f('translateZ(' + d / 2 + 'px)', w, h, c1) + f('rotateY(180deg) translateZ(' + d / 2 + 'px)', w, h, c1) +
        f('rotateY(90deg) translateZ(' + w / 2 + 'px)', d, h, c2) + f('rotateY(-90deg) translateZ(' + w / 2 + 'px)', d, h, c2) +
        f('rotateX(90deg) translateZ(' + h / 2 + 'px)', w, d, c2) + f('rotateX(-90deg) translateZ(' + h / 2 + 'px)', w, d, c1) + '</div>';
    }
    function draw() {
      var a = m[0], b = m[1], rose = /rose/.test(it.sku);
      el.innerHTML = '<div class="pv-3d" style="background:radial-gradient(70% 60% at 50% 30%,' + p[1] + ',' + p[0] + ')"><div class="pv-room" id="pvroom">' +
        box(0, 46, 0, 170, 6, 130, 'rgba(255,255,255,.08)', 'rgba(255,255,255,.05)') +            // 地板
        box(-30, 22, 0, 84, 36, 44, a, b) + box(-30, -6, -18, 84, 30, 10, a, b) +                   // 沙發
        box(46, 26, 30, 40, 26, 40, b, a) +                                                         // 茶几
        box(62, -4, -40, 6, 92, 6, p[2], p[2]) + box(62, -54, -40, 26, 16, 26, rose ? '#B3243F' : p[2], p[3]) +   // 立燈
        '</div></div><span class="st-pvhint">360° · 拖曳旋轉</span>';
      apply();
    }
    function apply() { var r = document.getElementById('pvroom'); if (r) r.style.transform = 'rotateX(' + rx + 'deg) rotateY(' + ry + 'deg)'; }
    draw();
    var drag = null;
    el.addEventListener('pointerdown', function (e) { drag = { x: e.clientX, y: e.clientY, rx: rx, ry: ry }; auto = false; try { el.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ } });
    el.addEventListener('pointermove', function (e) { if (!drag) return; ry = drag.ry + (e.clientX - drag.x) * 0.6; rx = Math.max(-60, Math.min(10, drag.rx - (e.clientY - drag.y) * 0.4)); apply(); });
    el.addEventListener('pointerup', function () { drag = null; });
    (function spin() { if (auto) { ry += 0.25; apply(); } raf = requestAnimationFrame(spin); })();
    el.__pv = function (k) { m = mats[+k.slice(1)] || mats[0]; draw(); };
    return function () { cancelAnimationFrame(raf); };
  }
  function pvBoard(el, p) {
    var ev = { 3: '港口：下一回合多擲一次', 10: '夜市：抽一張事件卡', 17: '暴風：所有人後退兩格', 24: '燈塔：看見下一張事件', 31: '寶箱：獲得 200 虹幣（遊戲內）', 38: '捷徑：直接走到終點前' }, cells = '';
    for (var i = 0; i < 49; i++) cells += '<i data-i="' + i + '" style="background:' + (ev[i] ? p[3] : (i % 2 ? p[2] + '55' : p[1])) + '"></i>';
    el.innerHTML = '<div class="pv-board" style="background:radial-gradient(70% 60% at 50% 40%,' + p[1] + ',' + p[0] + ')"><div class="pv-grid" id="pvgrid">' + cells + '</div></div><div class="pv-tip" id="pvtip">點格子看看</div><span class="st-pvhint">地圖預覽</span>';
    var g = document.getElementById('pvgrid'), tip = document.getElementById('pvtip'), rz = -38, raf = 0, spin = false;
    g.addEventListener('click', function (e) { var c = e.target.closest('i'); if (!c) return; var n = +c.getAttribute('data-i'); Array.prototype.forEach.call(g.children, function (x) { x.classList.remove('on'); }); c.classList.add('on'); tip.textContent = ev[n] ? '事件格 · ' + ev[n] : '第 ' + (n + 1) + ' 格 · 一般格'; });
    (function loop() { if (spin) { rz += 0.3; g.style.transform = 'rotateX(56deg) rotateZ(' + rz + 'deg)'; } raf = requestAnimationFrame(loop); })();
    el.__pv = function (k) { if (k === 'spin') spin = !spin; if (k === 'event') { var ks = Object.keys(ev), n = +ks[Math.floor(Math.random() * ks.length)], c = g.children[n]; Array.prototype.forEach.call(g.children, function (x) { x.classList.remove('on'); }); c.classList.add('on'); tip.textContent = '事件格 · ' + ev[n]; } };
    return function () { cancelAnimationFrame(raf); };
  }
  // 筆刷：在真的畫布上畫（四種筆觸：鉛筆、水彩、光筆、厚塗）
  function pvBrush(el, p, it) {
    // 和畫室同一套筆刷：紙一層、墨一層
    var B = window.WarmthBrush, id = it.sku.replace('brush-', ''), papers = ['cream', 'lilac', 'night'], pi = id === 'glow' ? 2 : 0;
    var col = { pastel: '#9C7BEA', butter: '#E88FB8', glow: '#F2D16B', oil: '#E8636B' }[id] || '#2B2B33';
    el.innerHTML = '<canvas class="pv-canvas"></canvas><canvas class="pv-canvas" style="background:transparent"></canvas><span class="st-pvhint" style="color:rgba(0,0,0,.42)">在這裡畫畫看 · 慢＝粗</span>';
    var cvs = el.querySelectorAll('canvas'), cp = cvs[0], ci = cvs[1], dpr = Math.min(2, window.devicePixelRatio || 1);
    cp.width = ci.width = Math.round(el.offsetWidth * dpr); cp.height = ci.height = Math.round(el.offsetHeight * dpr);
    var xp = cp.getContext('2d'), xi = ci.getContext('2d'), last = null, st = null;
    function paper() { B.paper(xp, cp.width, cp.height, papers[pi], dpr); el.querySelector('.st-pvhint').style.color = papers[pi] === 'night' ? 'rgba(255,255,255,.5)' : 'rgba(0,0,0,.42)'; }
    paper();
    function pt(e) { var r = ci.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * ci.width, y: (e.clientY - r.top) / r.height * ci.height, t: performance.now(), pr: e.pointerType === 'pen' ? e.pressure : 0 }; }
    ci.style.touchAction = 'none';
    ci.addEventListener('pointerdown', function (e) { last = pt(e); st = { color: col, size: 12, dpr: dpr, rnd: B.rng((Math.random() * 1e9) >>> 0) }; try { ci.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ } });
    ci.addEventListener('pointermove', function (e) { if (!last) return; var b = pt(e); B.stroke(xi, id, last, b, st); last = b; });
    ci.addEventListener('pointerup', function () { last = null; });
    el.__pv = function (k) { if (k === 'clear') xi.clearRect(0, 0, ci.width, ci.height); if (k === 'paper') { pi = (pi + 1) % papers.length; paper(); } };
    var pts = []; for (var s2 = 0; s2 <= 40; s2++) pts.push([0.12 + s2 * 0.019, 0.6 - Math.sin(s2 / 6) * 0.22, s2 * 16, 0]);
    B.replay(xi, { b: id, c: col, s: 12, seed: 9, pts: pts }, ci.width, ci.height, dpr);
  }
  function pvMotion(el, p) {
    el.innerHTML = '<canvas class="pv-motion"></canvas><span class="st-pvhint">LOOP · 粒子</span>';
    var cv = el.querySelector('canvas'), x = cv.getContext('2d'), raf = 0, mode = 'p', t0 = performance.now(), pts = [];
    cv.width = el.offsetWidth * 2; cv.height = el.offsetHeight * 2;
    for (var i = 0; i < 90; i++) pts.push({ a: Math.random() * Math.PI * 2, r: 30 + Math.random() * 180, s: 0.2 + Math.random() * 0.8, z: Math.random() });
    function frame(now) {
      var t = (now - t0) / 1000, W = cv.width, H = cv.height;
      x.fillStyle = p[0]; x.fillRect(0, 0, W, H);
      if (mode === 'p') { pts.forEach(function (q) { var a = q.a + t * q.s * 0.5, r = q.r * (0.9 + 0.1 * Math.sin(t * 2 + q.z * 6)); x.fillStyle = q.z > 0.5 ? p[2] : p[3]; x.globalAlpha = 0.4 + q.z * 0.6; x.beginPath(); x.arc(W / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r * 0.6, 1 + q.z * 3, 0, Math.PI * 2); x.fill(); }); x.globalAlpha = 1; }
      else if (mode === 't') { var k = (t % 2) / 2, e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; x.fillStyle = p[1]; x.fillRect(0, 0, W * e, H); x.fillStyle = p[3]; x.fillRect(W * e - 6, 0, 6, H); x.fillStyle = p[2]; x.font = '600 40px serif'; x.fillText('TRANSITION', 40, H / 2); }
      else { var zm = 1 + 0.3 * Math.sin(t), px = Math.sin(t * 0.7) * 60; x.save(); x.translate(W / 2 + px, H / 2); x.scale(zm, zm); for (var g = -4; g <= 4; g++) { x.strokeStyle = p[2] + '44'; x.beginPath(); x.moveTo(g * 60, -300); x.lineTo(g * 60, 300); x.stroke(); x.beginPath(); x.moveTo(-300, g * 60); x.lineTo(300, g * 60); x.stroke(); } x.fillStyle = p[3]; x.beginPath(); x.arc(0, 0, 24, 0, Math.PI * 2); x.fill(); x.restore(); }
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    el.__pv = function (k) { mode = k; el.querySelector('.st-pvhint').textContent = 'LOOP · ' + { p: '粒子', t: '轉場', c: '運鏡' }[k]; };
    return function () { cancelAnimationFrame(raf); };
  }

  // ---------- 下單 ----------
  function ready() {
    if (!currentOwner()) return false;
    if (!OF || !OF.base) { toast('這個網站沒有設定官方後端'); return false; }
    if (!OF.signedIn) { toast('要先登入餘溫才能購買'); return false; }
    return true;
  }
  function priceOf(kind, sku) {
    if (kind === 'item') { var it = item(sku); return { title: it.name, amount: it.price }; }
    if (kind === 'bundle') { var bd = (DATA.bundles || FALLBACK.bundles)[sku]; return { title: bd.title, amount: bd.price }; }
    if (kind === 'coins') { var k = pack(sku); return { title: '虹幣 ' + k.coins.toLocaleString('en-US'), amount: k.cny }; }
    if (kind === 'pass') { var pd = plan(sku); return { title: pd.name + ' ' + pd.en + ' · 日卡（24 小時）', amount: pd.day }; }
    var pr = sku.split(':'), pp = plan(pr[0]); return { title: pp.name + ' ' + pp.en + ' · ' + { month: '月費', quarter: '季費', year: '年費' }[pr[1]], amount: pp[pr[1]] };
  }
  function pack(sku) { var l = DATA.packs || FALLBACK.packs; for (var i = 0; i < l.length; i++) if (l[i].sku === sku) return l[i]; return l[0]; }
  function online() { return !!(DATA.online || (S.wallet && S.wallet.online)); }
  // 付款方式：照後端開了哪些來列
  var CH = {
    coins: { n: '虹幣', s: '用帳號裡的虹幣，馬上開通', i: 'coin', g: '虹' },
    alipay: { n: '支付寶', s: '支付寶官方付款，付完自動開通', i: 'ali', g: '支' },
    wechat: { n: '微信支付', s: '微信官方付款，付完自動開通', i: 'wx', g: '微' },
    stripe: { n: '信用卡', s: '卡、支付寶、微信支付（Stripe）', i: 'card', g: '卡' },
    tip_alipay: { n: '支付寶打賞', s: '掃營運方的收款碼，確認後開通（通常 24 小時內）', i: 'ali', g: '支' },
    tip_wechat: { n: '微信支付', s: '掃營運方的收款碼，自己輸入金額、備註填訂單代碼；營運方確認後開通', i: 'wx', g: '微' },
    manual: { n: '先建立訂單', s: '線上付款還沒開放：先拿到訂單代碼', i: 'doc', g: '單' }
  };
  // 支付寶、微信支付的標誌：照營運方提供的商標圖描成向量（白色圖形；底色是外框的品牌色）
  var PAYMARK = {
    ali: '<svg class="st-logo" viewBox="0 0 100 100" aria-hidden="true"><path fill-rule="evenodd" d="M24 83.2C16.4 81.9 10.1 77 8.2 71C5.9 63.5 9.1 55.3 16 51.2C20.1 48.8 22.6 48.3 28.9 48.3C35.9 48.3 41.4 49.3 52.4 52.6C54.7 53.3 56.8 53.9 57 53.9C58 53.9 63.4 41.1 62.7 40.4C62.6 40.3 53.9 40.2 43.4 40.1L24.3 40L24.1 38.9C23.6 36.5 23 36.7 33.7 36.5C40.5 36.4 43.3 36.2 43.6 35.9C44.1 35.4 44.1 29.8 43.6 29.3C43.4 29.1 39.9 29 31.9 29C25.7 29.1 20.4 29 20.2 28.9C19.8 28.6 19.4 26.4 19.7 25.7C19.8 25.3 21.7 25.2 31.7 25.2C41.4 25.2 43.6 25.2 43.9 24.8C44.1 24.5 44.2 22.7 44.2 19.3C44.2 14.7 44.2 14.1 44.7 13.8C45.3 13.3 53.9 13.1 55 13.5C55.4 13.7 55.5 14.5 55.5 18.8C55.5 21.5 55.6 24.1 55.7 24.5L55.9 25.2L67.6 25.3L79.4 25.4L79.5 27.1C79.6 28.4 79.5 28.8 79 28.9C78.7 29 73.4 29 67.3 29C57.6 28.9 56 29 55.8 29.4C55.3 30.1 55.4 35.6 55.9 36.1C56.1 36.4 58.7 36.5 65.5 36.5C70.6 36.5 74.8 36.6 74.9 36.7C75.4 37.5 71.5 48.1 68.6 53.9C67.8 55.6 67.2 57.1 67.3 57.3C67.6 57.8 71.6 59.3 80.4 62.3C88.6 65.1 94.1 66.8 98.6 67.8L99.5 68L99.5 75.6L99.5 83.1L98.8 82.8C98.4 82.6 95.8 81.4 93 80.2C90.1 79 86.6 77.5 85.2 76.9C83.8 76.3 80.6 74.9 78.1 73.9C75.7 72.8 71.3 70.9 68.5 69.6C65.7 68.3 62.8 67.1 62.1 66.8L60.9 66.3L57 70.2C49.5 77.5 43 81.2 34.8 82.9C32.5 83.4 26 83.6 24 83.2ZM31.7 76.5C36.3 75.5 40.6 73.3 45.3 69.3C48.1 67 52 62.7 51.9 62.1C51.6 61.1 41.1 56.6 35.9 55.2C31.8 54.1 23.4 54 20.3 54.9C12.1 57.4 8.6 63.7 11.8 70C14.5 75.3 23.4 78.3 31.7 76.5Z"/></svg>',
    wx: '<svg class="st-logo" viewBox="0 0 100 100" aria-hidden="true"><path fill-rule="evenodd" d="M26.8 80.8C25.9 80.5 25.9 79.8 27.1 75.5C27.5 73.9 27.9 72.5 27.9 72.2C27.9 71.5 27.2 70.7 25.9 69.7C21.2 66.1 17.1 60.2 15.6 54.8C11.8 40.7 20.5 26.7 36.6 21.1C42.7 19 50.5 18.4 57.3 19.5C63.3 20.5 69.2 23 73.8 26.6C75.3 27.7 78.1 30.4 78.4 31C78.6 31.4 79.8 30.9 66.2 36.9C63.4 38.1 60.1 39.6 58.8 40.2C57.5 40.8 55.9 41.5 55.3 41.7C53.8 42.4 52 43.2 48 45C43.1 47.2 42.5 47.4 41.5 47.2C40.5 47.1 40.3 47 36.7 44.4C31.6 40.8 31.8 40.9 31 41.5C30.5 41.9 30.5 42.6 31 43.6C31.6 44.7 34.9 52.1 36.3 55.1C37.1 57.1 37.7 57.9 38.4 58.2C39.5 58.7 39.6 58.6 45.5 55.2C47.8 53.9 50.4 52.4 54.8 49.9C56.4 49 59 47.5 60.6 46.5C62.2 45.6 64.6 44.2 65.9 43.5C67.2 42.7 69.6 41.4 71.2 40.4C78.3 36.2 81 34.8 81.2 34.9C81.6 35 83.2 38.2 83.9 40.2C85.3 44.3 85.6 49 84.7 53.1C83.2 60.3 78.4 67 71.7 71.3C68.2 73.6 63.1 75.7 59.1 76.5C55.1 77.4 54.8 77.4 50.1 77.4C45.1 77.4 43.4 77.2 39.4 76.2C36.8 75.5 37 75.5 30.8 79.1C27.2 81.1 27.4 81 26.8 80.8Z"/></svg>'
  };
  function chip(m, cls) { return '<i class="st-chi ' + m.i + (cls ? ' ' + cls : '') + '">' + (PAYMARK[m.i] || m.g) + '</i>'; }
  function payInfo() { return DATA.pay || (S.wallet && S.wallet.pay) || {}; }
  function chanSub(c) {
    var p = payInfo();
    if (c === 'alipay') return p.alipayQR === false ? '跳到支付寶付款，付完自動開通' : MOBILE ? '打開支付寶付款，或掃 QR Code，付完自動開通' : '用支付寶掃 QR Code，付完自動開通';
    if (c === 'wechat') return MOBILE && p.wechatH5 ? '跳到微信付款，付完自動開通' : '用微信掃 QR Code，付完自動開通';
    return CH[c].s;
  }
  function tipOk(kind, sku) { var p = payInfo(); return !!p.tipWechat; }   // 個人收款碼不能照商品設定價格：所有商品共用一個，付款人自己輸入金額
  function channels(kind, sku) {
    var p = payInfo(), l = [];
    if (kind !== 'coins' && kind !== 'bundle') l.push('coins');
    if (STORE_BUILD) return l;   // 商店上架的 App 版：只能用已經有的虹幣（見下面 pay()）
    if (p.alipay) l.push('alipay');
    if (p.wechat) l.push('wechat');
    if (p.stripe) l.push('stripe');
    if (p.tipAlipay) l.push('tip_alipay');
    if (p.tipWechat && tipOk(kind, sku)) l.push('tip_wechat');
    if (!p.alipay && !p.wechat && !p.stripe && !p.tipAlipay && !p.tipWechat) l.push('manual');
    return l;
  }
  // 這個商品現在能不能用錢付（虹幣以外）
  function payable(kind, sku) { return channels(kind, sku).some(function (c) { return c !== 'coins'; }); }
  function payLabel(c, pr, cost) {
    return c === 'coins' ? '用 ' + cost.toLocaleString('en-US') + ' 虹幣開通' : c === 'alipay' ? '用支付寶付 ¥' + pr.amount : c === 'wechat' ? '用微信付 ¥' + pr.amount : c === 'stripe' ? '付款 ¥' + pr.amount
      : c === 'tip_wechat' ? '下一步：微信掃碼付 ¥' + pr.amount : c === 'tip_alipay' ? '下一步：掃碼打賞 ¥' + pr.amount : '建立訂單（¥' + pr.amount + '）';
  }
  function buy(kind, sku) {
    if (!ready()) return;
    var pr = priceOf(kind, sku), cost = pr.amount * (DATA.rate || 500), bal = freshBalance() ? S.wallet.coins : null, list = channels(kind, sku);
    if (!list.length) { toast(STORE_BUILD ? 'App 版目前不提供付費購買；已經有的虹幣可以照常使用' : '這個檔位暫時還不能付款，請先選別的'); return; }
    var can = function (c) { return c !== 'coins' || (bal != null && bal >= cost); };
    var def = S.chan && list.indexOf(S.chan) >= 0 && (S.chan === 'coins' || can(S.chan)) ? S.chan : (list.filter(function (c) { return c !== 'coins' && can(c); })[0] || list.filter(can)[0] || list[0]);
    S.buyOpt = { kind: kind, sku: sku, ch: def, pr: pr, cost: cost };
    openSheet('<div class="st-grab"></div><h2>' + (kind === 'coins' ? '充值虹幣' : '確認購買') + '</h2><p class="sub">' + esc(pr.title) + '</p>' +
      '<div class="st-amount"><b class="num">¥' + pr.amount + '</b>' + (kind === 'coins' || kind === 'bundle' ? '' : '<span>或 ' + cost.toLocaleString('en-US') + ' 虹幣</span>') + '</div>' +
      (kind === 'bundle' ? '<div class="st-kv"><span>內容</span><b>' + esc((DATA.bundles || FALLBACK.bundles)[sku].desc) + '</b></div><div class="st-kv"><span>限購</span><b>每個帳號一次</b></div>' : '') +
      (kind === 'bundle' ? '' : kind === 'member' ? '<div class="st-kv"><span>續費</span><b>不自動續費，到期回到免費</b></div>' : kind === 'pass' ? '<div class="st-kv"><span>有效期</span><b>付款開通後 24 小時，不自動續費</b></div>' : kind === 'item' ? '<div class="st-kv"><span>解鎖</span><b>永久，不因會員到期失效</b></div>' : '<div class="st-kv"><span>到帳</span><b>付款確認後到帳</b></div>') +
      '<div class="st-h" style="margin:16px 2px 8px"><b style="font-size:18px">Pay <i>with</i></b><small>付款方式</small></div>' +
      '<div class="st-chans" role="radiogroup" aria-label="付款方式">' + list.map(function (c) {
        var m = CH[c], dis = !can(c);
        return '<button type="button" class="st-chan" role="radio" aria-checked="' + (c === def) + '" data-s="chan" data-c="' + c + '"' + (dis ? ' disabled' : '') + '>' + chip(m) + '<span><b>' + m.n + (c === 'coins' ? '<em>' + (bal == null ? '' : '餘額 ' + bal.toLocaleString('en-US')) + '</em>' : '') + '</b><small>' + (dis ? '虹幣不夠（要 ' + cost.toLocaleString('en-US') + '）' : chanSub(c)) + '</small></span><em class="st-radio"></em></button>';
      }).join('') + '</div>' +
      '<button type="button" class="st-btn pri" id="stpaybtn" data-s="pay">' + esc(payLabel(def, pr, cost)) + '</button>' +
      (list.includes('coins') ? '<button type="button" class="st-btn" data-s="checkcoins" hidden>重新核對餘額</button>' +
        '<button type="button" class="st-btn" data-s="tab" data-t="topup" data-coin-info hidden>查看錢包</button>' : '') +
      (list.length === 1 && list[0] === 'coins' ? '<p class="st-note">這個方案目前只能用虹幣開通。先充值虹幣，再回來開通。</p>' : '') +
      '<button type="button" class="st-btn" data-s="close">先不要</button>' +
      '<p class="st-note">未成年人請在監護人同意下購買。' + (list.indexOf('tip_alipay') >= 0 || list.indexOf('tip_wechat') >= 0 ? '微信收款碼是營運方的個人收款碼：付完要營運方核對到款項才會開通，不會自動到帳。' : '') + '</p>', '確認購買');
    const offer = S.buyOpt;
    const button = sheetWrap.querySelector('#stpaybtn');
    const option = sheetWrap.querySelector('.st-chan[data-c="coins"]');
    const check = sheetWrap.querySelector('[data-s="checkcoins"]');
    const more = sheetWrap.querySelector('[data-coin-info]');
    const owner = W.draftOwner?.();
    offer.active = () => S.buyOpt === offer && button.isConnected && !sheetWrap.hidden &&
      !sheetWrap.classList.contains('out') && signed() && W.isCurrentProfile?.() !== false &&
      W.draftOwner?.() === owner;
    if (!option) return;
    // Never silently switch a stale points confirmation to another channel.
    function show(amount, message) {
      if (!offer.active() || offer.busy) return;
      const verified = Number.isSafeInteger(amount) && amount >= 0;
      offer.version = verified ? walletRevision : -1;
      offer.balance = verified ? amount : null;
      option.disabled = !verified || amount < cost;
      option.querySelector('b em').textContent = verified ? '餘額 ' + nf(amount) : '';
      option.querySelector('small').textContent = !verified ? message :
        option.disabled ? '虹幣不足（需 ' + nf(cost) + '）' : chanSub('coins');
      check.hidden = verified;
      check.disabled = false;
      more.hidden = !verified || amount >= cost;
      if (offer.ch === 'coins') button.disabled = option.disabled || !!offer.unconfirmed;
    }
    offer.check = function (run) {
      if (!offer.active() || offer.busy) return;
      if (!run) { show(null, '請重新核對餘額'); return; }
      const revision = walletRevision;
      show(null, '正在核對餘額…');
      check.disabled = true;
      loadWallet(true).then(function (w) {
        if (revision === walletRevision) show(w?.coins, '暫時無法核對餘額');
      });
    };
    if (bal == null) offer.check(!walletPending);
    else show(bal);
  }
  function pickChan(c) {
    var o = S.buyOpt; if (!o) return;
    if (o.busy || o.unconfirmed || !o.active?.()) return;
    o.ch = c;
    Array.prototype.forEach.call(sheetWrap.querySelectorAll('.st-chan'), function (b) { b.setAttribute('aria-checked', String(b.getAttribute('data-c') === c)); });
    var btn = document.getElementById('stpaybtn');
    if (btn) {
      btn.textContent = payLabel(c, o.pr, o.cost);
      btn.disabled = c === 'coins' && (o.version !== walletRevision || o.balance == null || o.balance < o.cost);
    }
  }
  // 上架商店的 App 版（YWNative.storeBuild）：不在 App 裡收實體金錢（Apple 3.1.1／Google Play 付款政策），
  // 也不在 App 裡引導去外部付款；已經有的虹幣照常可以用。網站版不受影響。
  function pay(btn) {
    var o = S.buyOpt; if (!o || !signed() || o.busy) return;
    if (STORE_BUILD && o.ch !== 'coins') { toast('App 版目前不提供付費購買；已經有的虹幣可以照常使用'); return; }
    S.chan = o.ch; lsSet('warmth.store.chan', o.ch);
    if (o.ch === 'coins') {
      if (!o.active?.() || o.busy || o.unconfirmed || spending || btn.disabled) return;
      if (o.version !== walletRevision || !freshBalance() || o.balance !== S.wallet.coins || o.balance < o.cost) {
        o.check?.(!walletPending);
        toast('請先核對餘額，再重新確認。');
        return;
      }
      spendCoins(o, btn);
      return;
    }
    btn.disabled = true; btn.textContent = '處理中…';
    o.busy = true;
    OF.order(o.kind, o.sku, o.ch, MOBILE).then(function (r) {
      if (!signed() || S.buyOpt !== o || !btn.isConnected) return;
      var ord = r.order, p = r.pay || {};
      S.orders = null;
      if (p.url) goPay(ord, p.url, o.ch);
      else if (p.qr) qrSheet(ord, p.qr, o.ch, p.expires);
      else if (p.tip && p.code) codeSheet(ord, p.code);
      else if (p.tip) tipSheet(ord, p.tip, p.name);
      else manualSheet(ord, p.note);
    }).catch(function (e) { if (!signed() || S.buyOpt !== o || !btn.isConnected) return; btn.disabled = false; btn.textContent = '再試一次'; toast(e && e.message ? e.message : '沒有建立成功'); }).finally(function () { o.busy = false; });
  }
  // 支付寶、微信 H5、Stripe：整個頁面跳去付款，付完回到餘溫（網址帶 ?paid=訂單代碼），商城會自己打開等開通
  function goPay(o, url, ch) {
    var nm = ch === 'alipay' ? '支付寶' : ch === 'wechat' ? '微信支付' : '付款頁面';
    openSheet('<div class="st-grab"></div><div class="st-ok">' + (ch === 'alipay' || ch === 'wechat' ? chip(CH[ch], 'big') : '<span class="st-coin go">卡</span>') + '<b>正在前往' + nm + '</b><p>' + esc(o.title) + ' · ¥' + o.amount + '<br>訂單 ' + esc(o.code) + '</p></div>' +
      '<a class="st-btn pri" href="' + esc(url) + '" target="_top" rel="noopener">沒有跳過去？點這裡</a>' +
      '<p class="st-note">付完會自動回到餘溫並開通。如果付了錢卻沒有開通，到「我的」按訂單旁的「檢查」，或把訂單代碼給營運方。</p>', '前往付款');
    setTimeout(function () { if (!signed()) return; try { TOP.location.href = url; } catch (e) { location.href = url; } }, 700);
  }
  // ---------- 官方掃碼付款（支付寶當面付、微信 Native） ----------
  // QR Code 做成圖片：手機上可以長按存到相簿；每一格剛好對齊螢幕像素，掃起來最清楚。
  // 中間放付款平台的小標誌（用最高的容錯等級 H，蓋掉中間一小塊也掃得到；碼太密就不放）
  function qrImg(text, css, mark) {
    try {
      var q = window.qrcode(0, 'H'); q.addData(text); q.make();
      var n = q.getModuleCount(), d = Math.min(3, Math.max(1, Math.round(window.devicePixelRatio || 1))), c = Math.max(2, Math.round(css * d / (n + 4))), w = (n + 4) * c / d;
      return '<img class="st-qrimg" src="' + q.createDataURL(c, 2 * c) + '" width="' + w + '" height="' + w + '" alt="付款 QR Code">' + (mark && n <= 41 ? '<i class="st-qrlogo">' + mark + '</i>' : '');
    } catch (e) { return '<span class="st-qrerr">QR Code 畫不出來<br>請換一種付款方式</span>'; }
  }
  var QRM = { alipay: { n: '支付寶', g: '支', i: 'ali' }, wechat: { n: '微信', g: '微', i: 'wx' } }, qrT = 0;
  function qrMsg(k, m) {
    return k === 'scanned' ? '已掃碼，請在手機上按「確認付款」' : k === 'expired' ? '這張 QR Code 過期了，重新產生一張再付' : '打開' + m.n + '「掃一掃」，對準上面的 QR Code';
  }
  function qrSheet(o, code, ch, expires) {
    var m = QRM[ch] || QRM.wechat, c = esc(o.code);
    var link = MOBILE && ch === 'alipay' && /^https:\/\/qr\.alipay\.com\//i.test(code) ? code : '';   // 手機上：這個網址會交給支付寶 App 打開
    clearInterval(qrT);
    S.qr = { code: o.code, exp: +expires || Date.now() + 30 * 60000, k: 'wait', m: m };
    openSheet('<div class="st-grab"></div>' +
      '<div class="st-qhead">' + chip(m) + '<div><h2>' + m.n + '掃碼付款</h2><p class="sub">' + esc(o.title) + '</p></div><span class="st-official">官方支付</span></div>' +
      '<div class="st-scan ' + m.i + '" id="stscan" data-k="wait">' +
        '<div class="st-qrwrap">' + qrImg(code, 196, PAYMARK[m.i]) +
          '<div class="st-qrok"><i>✓</i><b>已掃碼</b><button type="button" data-s="qrshow">再顯示一次</button></div>' +
          '<div class="st-qrmask"><b>QR Code 過期了</b><button type="button" data-s="qrnew" data-v="' + c + '">重新產生</button></div></div>' +
        '<div class="st-scanamt"><small>請付</small><b class="num">¥' + Number(o.amount).toFixed(2) + '</b></div>' +
        '<div class="st-scanmeta"><span>訂單 ' + c + '</span><span id="stqrleft">剩 <b class="num">30:00</b></span></div>' +
      '</div>' +
      '<div class="st-qstate" id="stqstate" data-k="wait"><i></i><span>' + qrMsg('wait', m) + '</span></div>' +
      (link ? '<a class="st-btn pri ali" href="' + esc(link) + '" target="_blank" rel="noopener"><i class="st-btnmark">' + PAYMARK.ali + '</i>打開支付寶付款</a>' : '') +
      '<p class="st-note" style="text-align:center">' + (!MOBILE ? '付完不用回來按什麼，這裡會自動開通。' : link ? '沒跳過去？長按 QR Code 存圖，再用支付寶掃一掃選相簿。' : '用這支手機付：長按 QR Code 存圖（或截圖），再用微信「掃一掃」右上角選相簿；用另一支手機掃也可以。') + '</p>' +
      '<button type="button" class="st-btn" data-s="check" data-v="' + c + '">我付好了，檢查一下</button>' +
      '<div class="st-row2"><button type="button" class="st-btn" data-s="qrswitch" data-v="' + c + '">換一種付款方式</button><button type="button" class="st-btn" data-s="cancel" data-v="' + c + '">取消訂單</button></div>' +
      '<button type="button" class="st-link" data-s="feedback">付款遇到問題？告訴我們</button>', m.n + '掃碼付款');
    qrTick();
    watchOrder(o.code, true, true);
  }
  // 倒數：付款平台那邊 30 分鐘後就收不到這筆了
  function qrTick() {
    clearInterval(qrT);
    var f = function () {
      var el = document.getElementById('stqrleft'), q = S.qr;
      if (!el || !q) { clearInterval(qrT); return; }
      var t = Math.max(0, Math.ceil((q.exp - Date.now()) / 1000));
      el.lastChild.textContent = Math.floor(t / 60) + ':' + ('0' + t % 60).slice(-2);
      el.className = t < 120 ? 'low' : '';
      if (!t) { clearInterval(qrT); qrState('expired'); }
    };
    f(); qrT = setInterval(f, 1000);
  }
  function qrState(k) {
    var q = S.qr, el = document.getElementById('stqstate'), sc = document.getElementById('stscan');
    if (!q || !el || !sc || q.k === k || q.k === 'expired' || (q.k === 'scanned' && k === 'wait')) return;
    q.k = k;
    el.setAttribute('data-k', k); sc.setAttribute('data-k', k);
    el.lastChild.textContent = qrMsg(k, q.m);
  }
  // 換掉這張 QR Code 之前，先請後端問一次付款平台：已經付了就直接開通；沒付才取消舊訂單
  //（萬一取消之後才付到，付款平台的通知到了後端照樣會開通，錢不會不見）
  function dropQR(code, then) {
    stopWatch(); clearInterval(qrT); S.qr = null;
    OF.check(code).catch(function () { return null; }).then(function (c) {
      if (c && c.status === 'paid') { watchOrder(code); return; }
      return OF.cancel(code).catch(function () {}).then(then);
    });
  }
  // 營運方的微信個人收款碼（不能預設金額）：付款人自己輸入金額、備註填訂單代碼；付完按「我付好了」，營運方在後台核對後開通——不是自動到帳
  function codeSheet(o, payload) {
    var c = esc(o.code), m = QRM.wechat;
    openSheet('<div class="st-grab"></div>' +
      '<div class="st-qhead">' + chip(m) + '<div><h2>微信掃碼付款</h2><p class="sub">' + esc(o.title) + '</p></div><span class="st-official manual">人工確認</span></div>' +
      '<div class="st-scan wx" id="stscan" data-k="wait"><div class="st-qrwrap">' + qrImg(payload, 196, PAYMARK.wx) + '</div>' +
        '<div class="st-scanamt"><small>掃碼後輸入（要一模一樣）</small><b class="num">¥' + Number(o.amount).toFixed(2) + '</b></div>' +
        '<div class="st-scanmeta"><span>訂單 ' + c + '</span><span>金額自己輸入</span></div></div>' +
      '<ol class="st-rules"><li>用微信「掃一掃」掃上面的碼' + (MOBILE ? '（這支手機：長按 QR Code 存圖，再在掃一掃右上角選相簿）' : '') + '。</li><li>金額輸入 <b>¥' + Number(o.amount).toFixed(2) + '</b>，要一模一樣。</li><li>按「添加備註」填 <b>' + c + '</b>（營運方靠這個代碼對帳，請一定要填）<button type="button" class="st-mini" data-s="copy" data-v="' + c + '">複製</button></li><li>付完按「我付好了」，營運方核對到款項就開通（通常幾分鐘內，最晚 24 小時）。</li></ol>' +
      '<label class="st-field"><span>付款的微信暱稱或付款時間（選填，方便對帳）</span><input id="stpayer" maxlength="40" autocomplete="off" placeholder="例如：小晴、23:45"></label>' +
      '<button type="button" class="st-btn pri wxg" data-s="claim" data-v="' + c + '">我付好了</button>' +
      '<button type="button" class="st-btn" data-s="cancel" data-v="' + c + '">還沒付，取消這筆</button>' +
      '<p class="st-note">這是營運方的微信個人收款碼，付完<b>不會自動到帳</b>，要等營運方確認；沒核對到款項不會開通，也請不要重複付款。有問題到「我的 → 幫助與關於 → 錯誤回報與建議」選「付款問題」。</p>', '微信掃碼付款');
  }
  function tipSheet(o, which, name) {
    var nm = which === 'wechat' ? '微信' : '支付寶';
    openSheet('<div class="st-grab"></div><h2>' + nm + '打賞</h2><p class="sub">' + esc(o.title) + (name ? ' · 收款人 ' + esc(name) : '') + '</p>' +
      '<div class="st-tip"><div class="st-tipimg" id="sttipimg"><i class="st-spin"></i></div>' +
      '<div class="st-tipinfo"><div><small>請付（金額要一樣）</small><b class="num">¥' + Number(o.amount).toFixed(2) + '</b></div>' +
      '<div><small>付款備註填這個代碼</small><b class="code">' + esc(o.code) + '</b></div>' +
      '<button type="button" class="st-mini" data-s="copy" data-v="' + esc(o.code) + '">複製代碼</button></div></div>' +
      '<ol class="st-rules"><li>用' + nm + '「掃一掃」掃左邊的收款碼' + (MOBILE ? '（手機：先截圖，再在掃一掃裡選相簿）' : '') + '。</li><li>金額填 <b>¥' + Number(o.amount).toFixed(2) + '</b>，備註填 <b>' + esc(o.code) + '</b>。</li><li>付完按「我付好了」，營運方核對到款項就會開通（通常 24 小時內）。</li></ol>' +
      '<label class="st-field"><span>付款人名字或帳號末四碼（選填，方便對帳）</span><input id="stpayer" maxlength="40" autocomplete="off" placeholder="例如：王*明、1234"></label>' +
      '<button type="button" class="st-btn pri" data-s="claim" data-v="' + esc(o.code) + '">我付好了</button>' +
      '<button type="button" class="st-btn" data-s="cancel" data-v="' + esc(o.code) + '">還沒付，取消這筆</button>' +
      '<p class="st-note">打賞是付到營運方的個人收款碼，不是線上付款；沒核對到款項不會開通，也請不要重複付款。有問題到「我的 → 幫助與關於 → 錯誤回報與建議」選「付款問題」。</p>', nm + '打賞');
    OF.tip().then(function (t) { var el = document.getElementById('sttipimg'); if (el && t && t[which]) el.innerHTML = '<img src="' + t[which] + '" alt="' + nm + '收款碼">'; else if (el) el.innerHTML = '<span>收款碼讀不到</span>'; }, function () { var el = document.getElementById('sttipimg'); if (el) el.innerHTML = '<span>收款碼讀不到</span>'; });
  }
  function claim(code, btn) {
    var payer = (document.getElementById('stpayer') || {}).value || '';
    btn.disabled = true; btn.textContent = '送出中…';
    OF.claim(code, payer).then(function () {
      openSheet('<div class="st-grab"></div><div class="st-ok"><span class="st-coin">✓</span><b>已經通知營運方了</b><p>訂單 ' + esc(code) + '<br>核對到款項就會開通，這頁不用一直開著；開通後回來就看得到。</p></div><button type="button" class="st-btn pri" data-s="close">好</button>', '已通知');
      watchOrder(code);
    }, function (e) { btn.disabled = false; btn.textContent = '我付好了'; toast(e && e.message ? e.message : '沒有送出'); });
  }
  function manualSheet(o, note) {
    openSheet('<div class="st-grab"></div><h2>訂單已建立</h2><p class="sub">' + esc(o.title) + ' · ¥' + o.amount + '</p>' +
      '<div class="st-code"><small>訂單代碼</small><b>' + esc(o.code) + '</b><p>' + (note ? esc(note) : '線上付款還沒開放。訂單會保留在「我的」，付款方式開放後可以直接付款。') + '</p></div>' +
      '<button type="button" class="st-btn" data-s="copy" data-v="' + esc(o.code) + '">複製代碼</button><button type="button" class="st-btn pri" data-s="close">好</button>', '訂單已建立');
    watchOrder(o.code);
  }
  var spending = false;
  function spendCoins(offer, btn) {
    const { kind, sku } = offer;
    spending = offer.busy = true;
    btn.disabled = true; btn.textContent = '處理中…';
    OF.spend(kind, sku, offer.cost).then(function (r) {
      if (!signed() || W.isCurrentProfile?.() === false) return;
      if (kind === 'item') { S.owned[sku] = 1; keepOwned(); }
      if (!offer.active()) return;
      if (r.dup) {
        closeSheet();
        toast('已核對原訂單，沒有重複扣款。');
        refreshQuota();
        return;
      }
      if (kind === 'member' || kind === 'pass') { paidDone({ kind: kind, title: r.title }); return; }
      openSheet('<div class="st-grab"></div><div class="st-ok"><span class="st-coin">虹</span><b>開通了</b><p>' + esc(r.title) + '</p></div><button type="button" class="st-btn pri" data-s="close">好</button>', '開通了');
      refreshQuota();
    }, function (e) {
      if (!offer.active()) return;
      offer.busy = false;
      offer.unconfirmed = !e?.status || e.status >= 500 || e.status === 408 || e.status === 409;
      offer.check(false);
      btn.textContent = offer.unconfirmed ? '請先核對交易明細' : payLabel('coins',offer.pr,offer.cost);
      toast(e?.message || '結果未確認，請核對明細。');
    }).finally(function () { spending = offer.busy = false; });
  }
  function stopWatch() { if (S.watch) { clearTimeout(S.watch.t); S.watch = null; } }
  // 等這筆訂單開通，開通了就跳出成功。
  // 一般：每 4 秒看一次訂單（ask＝支付寶／微信：每 16 秒請後端去問付款平台），最多 15 分鐘
  // fast＝掃碼面板開著：每 5 秒請後端直接問付款平台，順便知道使用者是不是已經掃了碼
  function watchOrder(code, ask, fast) {
    if (S.watch && S.watch.code === code && (S.watch.fast || !fast)) return;
    stopWatch();
    var w = S.watch = { code: code, until: Date.now() + (fast ? 32 : 15) * 60000, t: 0, n: 0, ask: !!ask, fast: !!fast, busy: false };
    function next(ms) { w.busy = false; clearTimeout(w.t); if (S.watch === w) w.t = setTimeout(poll, ms); }
    function seen(r) {
      if (S.watch !== w) return true;
      var o = (r.orders || []).filter(function (x) { return x.code === code; })[0];
      (r.items || []).forEach(function (x) { S.owned[x.sku] = 1; }); keepOwned();
      if (o && o.status === 'paid') { stopWatch(); OF.recheckWallet?.(); paidDone(o); return true; }
      if (o && o.status === 'cancelled') { stopWatch(); return true; }
      return false;
    }
    function poll() {
      if (S.watch !== w || w.busy) return;
      if (Date.now() > w.until) { S.watch = null; return; }
      w.busy = true; w.n++;
      if (w.fast && S.qr && S.qr.code === code && S.qr.k !== 'expired' && document.getElementById('stscan')) {
        OF.check(code).then(function (c) {
          if (S.watch !== w) return;
          if (c && (c.status === 'paid' || c.status === 'cancelled')) return OF.orders().then(function (r) { if (!seen(r)) next(5000); });
          if (c && c.scanned) qrState('scanned');
          next(5000);
        }).catch(function () { next(9000); });
        return;
      }
      var q = w.ask && w.n % 4 === 0 ? OF.check(code).catch(function () { return null; }) : Promise.resolve(null);
      q.then(function () { return OF.orders(); }).then(function (r) { if (!seen(r)) next(4000); }, function () { next(8000); });
    }
    w.poll = poll;
    poll();
  }
  // 從支付寶／微信付完切回來：馬上再問一次，不用等下一輪
  document.addEventListener('visibilitychange', function () { var w = S.watch; if (document.visibilityState === 'visible' && w && w.poll && !w.busy) { clearTimeout(w.t); w.poll(); } });
  function paidDone(o) {
    if ((o.kind === 'member' || o.kind === 'pass') && window.WarmthCard && OF.quota) {
      closeSheet();
      OF.quota(true).then(function (q) {
        S.q = q;
        return window.WarmthCard.reveal(root, { tier: q.tier, via: q.via, until: q.via === 'pass' ? q.passUntil : q.tierUntil, name: S.name, no: q.no, limits: q.limits, note: o.title + ' · 點卡片可以翻面看權益' });
      }, function () { return null; }).then(function () { setTab(S.tab === 'topup' ? 'member' : S.tab); });
      return;
    }
    var bdl = o.kind === 'bundle' ? (DATA.bundles || FALLBACK.bundles)[o.sku] : null;
    openSheet('<div class="st-grab"></div><div class="st-ok">' + (o.kind === 'coins' ? '<span class="rc3-hero">' + coin3d('paid', 84) + '</span>' : '<span class="st-coin">虹</span>') + '<b>' + (o.kind === 'coins' ? '充值完成' : '開通了') + '</b><p>' + esc(o.title) + (bdl ? '<br>' + esc(bdl.desc) : '') + (o.kind === 'coins' && S.coins != null ? '<br>餘額 ' + S.coins.toLocaleString('en-US') + ' 虹幣' : '') + '</p></div><button type="button" class="st-btn pri" data-s="close">好</button>', '付款完成');
    refreshQuota();
    if (S.tab === 'topup' || S.tab === 'me') setTab(S.tab);
  }
  function refreshQuota() {
    if (!signed() || !OF.quota) return;
    OF.quota(true).then(function (q) { S.q = q; if (S.tab === 'member' && sheetWrap.hidden) { var y = view.scrollTop; renderMember(); view.scrollTop = y; } }, function () {});
  }

  // ---------- 3D 虹幣：充值虹幣（付費）＝金幣＋虹彩邊、刻「虹」；贈送虹幣（免費）＝珍珠月光幣＋星芒、刻「贈」 ----------
  // 一枚幣＝正面＋背面＋十一層邊（疊出厚度）；會慢慢擺動，亮光掃過。still＝不動（清單裡的小幣）。
  // 幣面只放浮雕圖示，不放字：充值虹幣＝三道彩虹弧＋小星光；贈送虹幣＝四芒星＋兩顆小星
  var FACE = {
    paid: '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="34" fill="none" stroke="rgba(120,78,16,.42)" stroke-width="1.3"/><circle cx="50" cy="50" r="36.5" fill="none" stroke="rgba(255,246,214,.55)" stroke-width=".8" stroke-dasharray="1.3 2.3"/>' +
      '<g fill="none" stroke-linecap="round" transform="translate(.9 1.3)" stroke="rgba(255,246,214,.75)"><path d="M27 62a23 23 0 0 1 46 0" stroke-width="6"/><path d="M35 62a15 15 0 0 1 30 0" stroke-width="6"/><path d="M43 62a7 7 0 0 1 14 0" stroke-width="6"/></g>' +
      '<g fill="none" stroke-linecap="round"><path d="M27 62a23 23 0 0 1 46 0" stroke="#9A6516" stroke-width="6"/><path d="M35 62a15 15 0 0 1 30 0" stroke="#B37A22" stroke-width="6"/><path d="M43 62a7 7 0 0 1 14 0" stroke="#C8902E" stroke-width="6"/></g>' +
      '<path d="M70 26l1.6 4.4 4.4 1.6-4.4 1.6L70 38l-1.6-4.4-4.4-1.6 4.4-1.6z" fill="#FFF6DA"/><circle cx="30" cy="31" r="1.8" fill="#FFF6DA" opacity=".85"/></svg>',
    free: '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="34" fill="none" stroke="rgba(80,72,150,.32)" stroke-width="1.3"/><circle cx="50" cy="50" r="36.5" fill="none" stroke="rgba(255,255,255,.7)" stroke-width=".8" stroke-dasharray="1.3 2.3"/>' +
      '<path d="M50 24 55.5 44.5 76 50 55.5 55.5 50 76 44.5 55.5 24 50 44.5 44.5z" fill="rgba(255,255,255,.85)" transform="translate(.9 1.3)"/>' +
      '<path d="M50 24 55.5 44.5 76 50 55.5 55.5 50 76 44.5 55.5 24 50 44.5 44.5z" fill="#6E63B8"/><path d="M50 24 55.5 44.5 50 50z M76 50 55.5 55.5 50 50z M50 76 44.5 55.5 50 50z M24 50 44.5 44.5 50 50z" fill="#8D84D6"/>' +
      '<path d="M70 27l1.3 3.6 3.6 1.3-3.6 1.3L70 36.8l-1.3-3.6-3.6-1.3 3.6-1.3z" fill="#FFFFFF"/><path d="M31 66l1 2.7 2.7 1-2.7 1-1 2.7-1-2.7-2.7-1 2.7-1z" fill="#FFFFFF" opacity=".85"/></svg>'
  };
  function coin3d(kind, size, still) {
    kind = kind === 'free' ? 'free' : 'paid';
    var L = '', n = 11; for (var i = 0; i < n; i++) L += '<i class="ed" style="--k:' + (i / (n - 1) - 0.5).toFixed(3) + '"></i>';
    return '<span class="rc3 ' + kind + (still ? ' still' : '') + '" style="--s:' + size + 'px" aria-hidden="true"><span class="rc3-in">' + L + '<i class="fa">' + FACE[kind] + '</i><i class="ba">' + FACE[kind] + '</i></span></span>';
  }

  // ---------- 充值：錢包＋充值中心 ----------
  function first(sku) { var p = pack(sku); if (p.first === false) return false; var f = S.wallet && S.wallet.firsts; return f ? f.indexOf(sku) >= 0 : (DATA.firstMode || 'tier') !== 'off'; }
  function arrive(p) { return p.coins + (first(p.sku) ? p.coins : (p.bonus || 0)); }
  function payNote() { return online() ? '支付寶、微信支付等官方付款，付完自動到帳。' : '線上付款還沒開放：下單後拿到訂單代碼，照指示付款，營運方確認後到帳。'; }
  // ---------- 錢包分頁的上半：虹彩餘額卡（兩枚 3D 虹幣）、四顆動作、每日任務、收入與支出 ----------
  // 每個數字都來自後端（OF.wallet、OF.tasks）。後端沒設定、沒登入、讀不到的時候顯示「—」和一句說明，不放任何示意數字。
  function nf(v) { return v == null || isNaN(v) ? '—' : Number(v).toLocaleString('en-US'); }
  function signed() { return !!(currentOwner() && OF && OF.base && OF.signedIn); }
  function ymd(t) { return isNaN(t) ? '' : new Date(t + 8 * 3600000).toISOString().slice(0, 10); }   // 台北時間的日期（和後端每日額度、任務同一條線）
  // 這個月的收入與支出：後端有算（整個月加總）就用後端的；沒有就用手上的明細自己加。退回的抵掉支出，不算收入。
  function monthIO(w) {
    if (!w) return null;
    if (w.month && w.month.in != null) return { i: Number(w.month.in) || 0, o: Number(w.month.out) || 0, part: false };
    var tx = w.tx || [], ym = ymd(Date.now()).slice(0, 7), i = 0, o = 0, k, a;
    for (k = 0; k < tx.length; k++) { a = Number(tx[k].amount) || 0; if (ymd(Date.parse(tx[k].created_at)).slice(0, 7) !== ym) continue; if (a > 0 && tx[k].kind !== 'refund') i += a; else o -= a; }
    return { i: i, o: Math.max(0, o), part: tx.length >= 200 && ymd(Date.parse(tx[tx.length - 1].created_at)).slice(0, 7) === ym };
  }
  function sg(n, s) { return n ? s + nf(n) : '0'; }
  // 會員等級的名字（初見、晨曦、微光…）：要後端回了額度才知道；不知道就不放
  function tierPill() {
    var q = S.q, n = '', i;
    if (!q || !q.tier) return '';
    for (i = 0; i < DATA.plans.length; i++) if (DATA.plans[i].id === q.tier) n = DATA.plans[i].name;
    n = n || q.name || '';
    return n ? '<span class="wl-pill">' + esc(n) + (q.via === 'pass' ? ' · 日卡' : q.tier === 'free' ? '' : '會員') + '</span>' : '';
  }
  function balHtml() {
    var w = S.wallet, m = monthIO(w), pill = tierPill(), tot = nf(S.coins);
    var wide = Math.max(nf(w ? w.paid : null).length, nf(w ? w.bonus : null).length) > 9;      // 上千萬：兩格改成上下排，數字才放得下
    var cell = function (k, label, v) { var t = nf(v); return '<div class="' + k + '">' + coin3d(k, 46) + '<span><small>' + label + '</small><b class="num' + (t.length > 8 && !wide ? ' sm' : '') + '" data-n="' + k + '">' + t + '</b></span></div>'; };
    return '<section class="wl-card" id="stbal" data-k="' + esc(pill.replace(/<[^>]+>/g, '')) + (wide ? '|wide' : '') + '" aria-label="虹幣餘額"><header><small>WARMTH 虹幣</small>' + pill + '</header>' +
      '<div class="wl-main"><div class="wl-total"><small>目前餘額</small><b class="num' + (tot.length > 10 ? ' sm' : '') + '" data-n="coins">' + tot + '</b></div>' +
      '<div class="wl-month"><small>本月收入 / 支出</small><span class="num" data-n="month">' + (m ? sg(m.i, '+') + ' / ' + sg(m.o, '−') : '—') + '</span></div></div>' +
      '<div class="wl-pair' + (wide ? ' stack' : '') + '">' + cell('paid', '充值虹幣', w ? w.paid : null) + cell('free', '贈送虹幣', w ? w.bonus : null) + '</div>' +
      (w && Number(w.daily) > 0 ? '<p class="wl-daily" style="margin:10px 4px 0;font-size:12px;opacity:.8">其中今天簽到的 <b>' + nf(w.daily) + '</b> 虹幣只有今天有效，午夜（台北時間）沒用完就作廢。</p>' : '') + '</section>';
  }
  function off() { return !!((S.st && S.st.missing) || S.walletOff); }      // 後端的函式還沒部署（狀態或 /wallet 回 404）
  function whyHtml() {
    var m = !OF || !OF.base ? '這個網站沒有設定官方後端。' : S.wallet ? '' : off() ? '虹幣服務還沒開放，現在看不到餘額。' : !OF.signedIn ? '登入餘溫之後才能充值。'
      : !S.walletErr ? '' : S.walletErr === '讀不到錢包' ? '現在讀不到錢包。' : '現在讀不到錢包（' + S.walletErr + '）。';
    var again = !!m && signed() && !S.wallet && !off() && !!S.walletErr;      // 讀失敗（不是還沒開放）才給「再試一次」
    return m ? '<p class="wl-why" id="stwhy">' + esc(m) + (again ? '<button type="button" class="wl-retry in" data-s="walletretry">再試一次</button>' : '') + '</p>' : '';
  }
  // 新人見面禮「HELLO WARMTH · 新人見面禮」：玻璃卡片。上面是虹幣數字和紀念徽章，中間三項小禮物，
  // 下面「轉發給 QQ／微信好友」只有一顆轉發鈕（TOP.YWShare 偵測；對方不用註冊），轉發夠了「領取」才會亮起來。
  var SHI = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 14.5V3.8M7.6 8 12 3.6 16.4 8"/><path d="M5 12.6v5A2.4 2.4 0 0 0 7.4 20h9.2a2.4 2.4 0 0 0 2.4-2.4v-5"/></svg>';
  function giftHtml() {
    var w = S.wallet, wg = w && w.welcome && w.welcome.amount && !w.welcome.claimed ? w.welcome : null;
    if (!wg) return '';
    var g = gift(), pick = function (k) { return wg[k] != null ? wg[k] : g[k]; };
    var amt = wg.amount, cny = amt / (DATA.rate || 500), chats = pick('chats'), vo = pick('voiceSec'), vi = pick('videoSec'), badge = pick('badge');
    var WB = window.WarmthBadge, bd = badge && WB && WB.get(badge);
    var ic = function (d) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>'; };
    var perks = (chats ? '<li>' + ic('<path d="M5 7a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v5.5a3 3 0 0 1-3 3h-4.2L8 19v-3.5a3 3 0 0 1-3-3z"/>') + '<b>' + nf(chats) + '</b> 次額外對話</li>' : '') +
      (vo ? '<li>' + ic('<path d="M7.2 4.5h2.6l1.4 4-1.9 1.3a10 10 0 0 0 4.9 4.9l1.3-1.9 4 1.4v2.6a2 2 0 0 1-2.2 2A15 15 0 0 1 5.2 6.7a2 2 0 0 1 2-2.2z"/>') + '<b>' + vo + '</b> 秒語音通話</li>' : '') +
      (vi ? '<li>' + ic('<rect x="3.5" y="6.5" width="12" height="11" rx="2.6"/><path d="M15.5 10.5l5-3v9l-5-3z"/>') + '<b>' + vi + '</b> 秒視訊通話</li>' : '') +
      (bd ? '<li>' + WB.svg(badge, 18) + bd.name + '</li>' : '');
    return '<section class="st-hello' + (shareDone() ? ' ready' : '') + '" id="stgift"><i class="sh-aura a1"></i><i class="sh-aura a2"></i><i class="sh-aura a3"></i>' +
      '<div class="sh-glass"><div class="sh-top"><div class="sh-txt"><small>' + esc(wg.title || g.title) + '</small>' +
        '<p class="sh-amt"><b>' + nf(amt) + '</b><span>贈送虹幣</span></p><em>等值 ¥' + (Math.round(cny * 100) / 100) + ' 站內消費額度</em></div>' +
        (bd ? '<div class="sh-badge" title="' + esc(bd.name) + '">' + WB.svg(badge, 84) + '</div>' : '') + '</div>' +
      (perks ? '<ul class="sh-perks">' + perks + '</ul>' : '') + shareRow() +
      '<button type="button" class="sh-claim" data-s="welcome">領取新人見面禮</button></div></section>';
  }
  function SHR() { return TOP.YWShare || null; }
  function shareDone() { var SH = SHR(); return !SH || !SH.need() || SH.done(); }
  function beads(n, need) { var h = ''; for (var i = 0; i < need; i++) h += '<i' + (i < n ? ' class="on"' : '') + '></i>'; return h; }
  function shareRow() {
    var SH = SHR(); if (!SH || !SH.need()) return '';
    var need = SH.need(), n = Math.min(SH.count(), need), many = need > 10;
    return '<div class="sh-share" id="stgsh"><div class="sh-sh-h"><b>轉發給 QQ／微信好友</b><em id="stgshn">' + n + '/' + need + '</em></div>' +
      (many ? '<i class="sh-bar"><i id="stgshbar" style="width:' + Math.round(n / need * 100) + '%"></i></i>' : '<div class="sh-beads" id="stgshb">' + beads(n, need) + '</div>') +
      '<small id="stgshm">' + (n >= need ? '轉發好了，可以領取了' : '對方不用註冊，轉發完回到這裡就算一次') + '</small>' +
      '<button type="button" class="sh-fwd" data-s="wshare">' + SHI + '<span>' + (n >= need ? '再轉發一次' : '轉發') + '</span></button></div>';
  }
  function paintShareRow(r) {
    var SH = SHR(), nEl = document.getElementById('stgshn'); if (!SH || !nEl || (r && r.why === 'replaced')) return;
    var need = SH.need() || 1, n = Math.min(SH.count(), need), bar = document.getElementById('stgshbar'), bs = document.getElementById('stgshb'), m = document.getElementById('stgshm');
    nEl.textContent = n + '/' + need; if (bar) bar.style.width = Math.round(n / need * 100) + '%';
    if (bs) Array.prototype.forEach.call(bs.children, function (el, i) { el.classList.toggle('on', i < n); });
    var done = n >= need, card = document.getElementById('stgift'), fw = document.querySelector('#stgsh .sh-fwd span');
    if (card) card.classList.toggle('ready', done); if (fw) fw.textContent = done ? '再轉發一次' : '轉發';
    var msg = r ? (r.ok ? (done ? '轉發好了，可以領取了' : '偵測到轉發，還差 ' + (need - n) + ' 次') : r.why === 'cancel' ? '這次沒有轉發出去' : r.copied ? '連結已複製，貼給 QQ／微信好友後回到這裡' : '沒有偵測到轉發，轉發完記得回到這裡')
      : done ? '轉發好了，可以領取了' : '';
    if (m && msg) m.textContent = msg;
  }
  try { W.listenHost('ywshare', function () { paintShareRow(null); }); } catch (e) {}
  // 只放今天真的有的四件事（虹幣不能轉給別的帳號，所以沒有轉贈、收款）
  function actsHtml() {
    var a = function (attr, d, n) { return '<button type="button" ' + attr + '><i>' + svg(d) + '</i><span>' + n + '</span></button>'; };
    return '<div class="wl-acts" id="stacts">' +
      a('data-s="jump" data-k="stcenter"', '<rect x="3.5" y="6" width="17" height="13" rx="3"/><path d="M3.5 9.5h17M16 14h1.5"/>', '充值中心') +
      a('data-s="txlist"', '<path d="M7 3.5h10v17l-2.5-1.6L12 20.5l-2.5-1.6L7 20.5z"/><path d="M9.5 8h5M9.5 11.5h5"/>', '消費明細') +
      a('data-s="local"', '<path d="M5 9h14v10H5z"/><path d="M9 9V7a3 3 0 0 1 6 0v2M12 13v2"/>', '零錢包') +
      a('data-s="exchange"', '<path d="M4 7.5A1.5 1.5 0 0 1 5.5 6h13A1.5 1.5 0 0 1 20 7.5v2.2a2.3 2.3 0 0 0 0 4.6v2.2a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 16.5v-2.2a2.3 2.3 0 0 0 0-4.6z"/><path d="M14.5 6.5v11" stroke-dasharray="1.6 1.8"/>', '兌換碼') + '</div>';
  }
  // ---------- 兌換碼：輸入一組碼，領紅利（贈送虹幣）。規則與防亂猜都在後端（POST /llm/code，20270101_warmth_redeem_codes.sql） ----------
  var TICKET = '<svg viewBox="0 0 48 48" aria-hidden="true"><defs><linearGradient id="sctk" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFD9A0"/><stop offset=".5" stop-color="#F59AB0"/><stop offset="1" stop-color="#A88BF0"/></linearGradient></defs>' +
    '<path d="M7 14a3 3 0 0 1 3-3h28a3 3 0 0 1 3 3v5a5 5 0 0 0 0 10v5a3 3 0 0 1-3 3H10a3 3 0 0 1-3-3v-5a5 5 0 0 0 0-10z" fill="url(#sctk)"/>' +
    '<path d="M30 12v24" stroke="#fff" stroke-opacity=".75" stroke-width="1.6" stroke-dasharray="2.2 2.4"/>' +
    '<path d="M19 18.5l1.6 3.4 3.7.5-2.7 2.6.7 3.7-3.3-1.8-3.3 1.8.7-3.7-2.7-2.6 3.7-.5z" fill="#fff"/>' +
    '<path d="M10 13.5h26" stroke="#fff" stroke-opacity=".6" stroke-width="1" stroke-linecap="round"/></svg>';
  function codeSheet(pre) {
    var can = signed(), why = !OF || !OF.base ? '這個網站沒有設定官方後端，暫時不能兌換。' : !OF.signedIn ? '登入餘溫之後才能兌換。' : '';
    openSheet('<div class="st-grab"></div><div class="st-code" id="stcodebox"><i class="sc-aura a1"></i><i class="sc-aura a2"></i><i class="sc-aura a3"></i>' +
      '<div class="sc-ic">' + TICKET + '</div><h2>兌換碼</h2><p class="sub">輸入兌換碼，領取紅利（贈送虹幣）</p>' +
      '<label class="sc-field"><span class="sr">兌換碼</span><input id="stcode" maxlength="28" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="done" placeholder="輸入兌換碼" value="' + esc(pre || '') + '"' + (can ? '' : ' disabled') + '>' +
        (can && navigator.clipboard && navigator.clipboard.readText ? '<button type="button" class="sc-paste" data-s="codepaste">貼上</button>' : '') + '</label>' +
      '<p class="sc-msg" id="stcodemsg" role="status">' + esc(why) + '</p>' +
      '<button type="button" class="sc-go" data-s="coderedeem"' + (can && codeNorm(pre).length >= 4 ? '' : ' disabled') + '>兌換</button>' +
      '<ul class="sc-rule"><li>不分大小寫，空白和「-」打不打都可以</li><li>每個兌換碼，每個帳號只能用一次</li><li>紅利會進「贈送虹幣」，不能提現、不能換成現金</li></ul></div>', '兌換碼');
    var inp = document.getElementById('stcode');
    if (inp && can) { inp.addEventListener('input', codeInput); inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); redeemCode(); } }); setTimeout(function () { try { inp.focus(); } catch (er) {} }, 380); }
  }
  function codeNorm(v) { return String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  function codeInput() {
    var inp = document.getElementById('stcode'), go = document.querySelector('[data-s="coderedeem"]'), m = document.getElementById('stcodemsg'); if (!inp) return;
    var up = inp.value.toUpperCase(); if (up !== inp.value) { var at = inp.selectionStart; inp.value = up; try { inp.setSelectionRange(at, at); } catch (e) {} }
    if (go) go.disabled = codeNorm(up).length < 4;
    var box = document.getElementById('stcodebox'); if (box) box.classList.remove('bad');
    if (m) { m.textContent = ''; m.className = 'sc-msg'; }
  }
  function redeemCode() {
    var inp = document.getElementById('stcode'), go = document.querySelector('[data-s="coderedeem"]'), m = document.getElementById('stcodemsg');
    if (!inp || !go || go.disabled || !OF || !OF.redeemCode) return;
    var c = codeNorm(inp.value); if (c.length < 4) return;
    go.disabled = true; go.textContent = '兌換中…'; inp.disabled = true;
    var was = { coins: S.coins, bonus: S.wallet ? S.wallet.bonus : null };
    OF.redeemCode(c).then(function (r) {
      var got = Number(r.got) || (r.coins != null && was.coins != null ? r.coins - was.coins : 0);
      var box = document.getElementById('stcodebox');
      if (box) box.innerHTML = '<i class="sc-aura a1"></i><i class="sc-aura a2"></i><i class="sc-aura a3"></i><div class="sc-done"><div class="sc-burst">' + TICKET + '</div>' +
        '<small>兌換成功</small><b class="sc-amt">+' + nf(got) + '</b><span>紅利（贈送虹幣）已經加進錢包</span>' + (r.note ? '<p class="sc-note">「' + esc(r.note) + '」</p>' : '') +
        '<button type="button" class="sc-go" data-s="close">好</button><button type="button" class="sc-again" data-s="exchange">再兌換一組</button></div>';
      setTimeout(function () { if (S.tab !== 'topup') return; var y = view.scrollTop; renderTopupSoft(); view.scrollTop = y; coinPop(got, was); }, 400);
    }, function (e) {
      inp.disabled = false; go.disabled = false; go.textContent = '兌換';
      var box = document.getElementById('stcodebox'); if (box) { box.classList.remove('bad'); void box.offsetWidth; box.classList.add('bad'); }
      if (m) { m.className = 'sc-msg err'; m.textContent = e && e.status === 401 ? '要先登入才能兌換' : e && e.message ? e.message : '沒有兌換成功'; }
      try { inp.focus(); inp.select(); } catch (er) {}
    });
  }
  // 每日任務：清單、進度、能不能領都是後端算的（GET /llm/tasks）。讀不到就只說一句話，不畫任務列、不放能按的領取鈕。
  var TASKI = {
    checkin: '<rect x="4" y="5.5" width="16" height="14.5" rx="3"/><path d="M8 3.5v4M16 3.5v4M4 10h16M9.2 14.8l2 2 3.8-4"/>',
    chat: '<path d="M5 7a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v5.5a3 3 0 0 1-3 3h-4.2L8 19v-3.5a3 3 0 0 1-3-3z"/><path d="M9 8.8h6M9 11.8h3.5"/>',
    streak: '<path d="M12 3.5c.4 2.6-.9 4-2.3 5.6C8.4 10.6 7 12.2 7 14.7a5 5 0 0 0 10 0c0-1.8-.7-3.2-1.7-4.4-.2 1.2-.8 2-1.7 2.5.4-3.3-.1-6.5-1.6-9.3z"/>',
    other: '<path d="M12 4.5l2.3 4.7 5.2.7-3.8 3.6.9 5.1L12 16.2l-4.6 2.4.9-5.1-3.8-3.6 5.2-.7z"/>'
  };
  function tasksHtml() {
    var T = S.tasks, st = S.taskSt, right = '', busy = false, body;
    var none = function (m, more) { return '<p class="wl-none">' + m + '</p>' + (more || ''); };
    if (!OF || !OF.base || !OF.tasks || st === 'off' || off()) body = none('任務還沒開放。');
    else if (!OF.signedIn || st === 'auth') body = none('登入之後會顯示今天的任務。');
    else if (T && T.tasks) {
      right = '<small class="num">' + (T.left > 0 ? '今天還能領 ' + nf(T.left) + ' 虹幣' : T.tasks.length ? '今天的都領完了' : '') + '</small>';
      body = !T.tasks.length ? none('今天沒有任務') : '<div class="wl-tasks">' + T.tasks.map(function (t) {
        var goal = Math.max(1, Number(t.goal) || 1), pg = Math.max(0, Math.min(goal, Number(t.progress) || 0)), done = t.state === 'claimed', title = esc(t.title);
        return '<div class="wl-task' + (done ? ' done' : '') + '"><i class="ic">' + svg(TASKI[t.id] || TASKI.other) + '</i>' +
          '<div class="bd"><span class="t"><b>' + title + '</b><em class="num">' + coin3d('free', 14, true) + '+' + nf(t.reward) + '</em></span>' +
          '<span class="wl-bar" role="progressbar" aria-label="' + title + '" aria-valuemin="0" aria-valuemax="' + goal + '" aria-valuenow="' + pg + '"><i style="--w:' + (pg / goal * 100).toFixed(1) + '%"></i></span></div>' +
          (t.state === 'ready' ? '<button type="button" class="go" data-s="task" data-id="' + esc(t.id) + '">領取</button>' : done ? '<button type="button" class="go off" disabled>已領取</button>' : '<span class="pg num">' + pg + '/' + goal + '</span>') + '</div>';
      }).join('') + '</div><p class="wl-foot">獎勵是贈送虹幣；每天 0 點（台北時間）重新開始。</p>';
    }
    else if (st === 'fail') body = none('現在讀不到任務。', '<button type="button" class="wl-retry" data-s="taskretry">再試一次</button>');
    else { busy = true; body = '<div class="wl-tasks" aria-hidden="true">' + new Array(4).join('<div class="wl-task sk"><i class="ic"></i><div class="bd"><span class="wl-sk"></span><span class="wl-bar"><i></i></span></div><span class="pg"></span></div>') + '</div><p class="wl-foot">讀取中…</p>'; }
    return '<section class="wl-box" id="sttasks"' + (busy ? ' aria-busy="true"' : '') + '><header><b>每日任務</b>' + right + '</header>' + body + '</section>';
  }
  // 明細的一列（消費明細面板與錢包裡「最近五筆」共用）。brief＝短版：只留時間與餘額
  // Use the original vector faces as shared CSS images for small, still
  // marks. Keep animated coins in the balance header and celebrations.
  const statementIcons=new Map();
  function statementCoin(kind,size) {
    const id=kind+size;
    if (!statementIcons.has(id)) {
      const key='--st-tx-'+kind;
      if (!root.style.getPropertyValue(key)) {
        const svg=FACE[kind].replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" ');
        root.style.setProperty(key,'url("data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)+'")');
      }
      statementIcons.set(id,'<span class="rc3 still tx-thumb '+kind+'" style="--s:'+size+'px" aria-hidden="true"><i class="fa"><i></i></i></span>');
    }
    return statementIcons.get(id);
  }
  function txRow(x, brief, net) {
    var bo = Number(x.bonus || 0), fr = bo !== 0 && Math.abs(bo) >= Math.abs(x.amount) / 2;
    var k = TXK[x.kind] || '', note = String(x.note || '');      // 備註本身就以類別開頭（「充值 ¥6」）就不再重複寫一次類別
    const voice = (x.kind === 'voice' || x.kind === 'refund') && /^voice:/.test(x.ref);
    const showId = voice && !brief;
    const reference = x.ref && !voice && x.kind !== 'welcome' && !/^(chat|task):/.test(x.ref);
    const title = voice && x.kind === 'refund' ? '官方語音退回' :
      (k && note.indexOf(k) === 0 ? esc(note) : esc(k || x.kind) + (note ? ' · ' + esc(note) : ''));
    return '<div class="st-li tx">' + (bo !== 0 && Math.abs(bo) < Math.abs(x.amount) ? '<span class="pair">' + statementCoin('paid', 24) + statementCoin('free', 16) + '</span>' : statementCoin(fr ? 'free' : 'paid', 24)) +
      '<div>' + (showId ? '<details><summary><b>' : '<b>') + title + '</b><small>' + fmtTime(x.created_at) +
      (brief ? '' : (reference ? ' · ' + esc(x.ref) : '') + (bo ? ' · 其中贈送 ' + (bo > 0 ? '+' : '−') + Math.abs(bo).toLocaleString('en-US') : '')) +
      ' · 餘額 ' + Number(x.balance).toLocaleString('en-US') + '</small>' +
      (net != null ? '<small>這筆淨扣 ' + nf(net) + ' 虹幣</small>' : '') +
      (showId ? '</summary>' + (x.kind === 'refund' && note ? '<small>' + esc(note) + '</small>' : '') +
        '<small class="st-ref">交易編號 · ' + esc(x.ref) + '</small></details>' : '') +
      '</div><span class="tx ' + (x.amount > 0 ? 'in' : 'out') + '">' + (x.amount > 0 ? '+' : '−') + Math.abs(x.amount).toLocaleString('en-US') + '</span></div>';
  }
  function ioHtml() {
    var w = S.wallet, m = monthIO(w), tx = w && w.tx ? w.tx.slice(0, 5) : [];
    return '<section class="wl-box" id="stio"><header><b>收入與支出</b>' + (tx.length ? '<button type="button" class="wl-more" data-s="txlist">看全部</button>' : '') + '</header>' +
      '<div class="wl-io"><div><small>本月收入</small><b class="num">' + (m ? sg(m.i, '+') : '—') + '</b></div><div><small>本月支出</small><b class="num">' + (m ? sg(m.o, '−') : '—') + '</b></div></div>' +
      voiceNotice(w) + (m && m.part ? '<p class="wl-foot">這個月的紀錄超過 200 筆，上面只加了最近的 200 筆。</p>' : '') +
      (tx.length ? '<div class="wl-txl">' + tx.map(function (x) { return txRow(x, true); }).join('') + '</div>'
        : '<p class="wl-none">' + (!OF || !OF.base || (!w && off()) ? '沒有紀錄可以顯示。' : !OF.signedIn ? '登入之後會顯示在這裡。' : w ? '還沒有紀錄。' : S.walletErr ? '現在讀不到紀錄。' : '讀取中…') + '</p>') + '</section>';
  }
  var WSEC = ['stbal', 'stwhy', 'stgift', 'stacts', 'sttasks', 'stio'];
  function walletHtml() { return balHtml() + whyHtml() + giftHtml() + actsHtml() + tasksHtml() + ioHtml(); }
  // 數字變大時慢慢數上去（系統要求減少動態、簡化特效時直接到位）
  function calm() { try { return document.documentElement.classList.contains('wk-lite') || window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return true; } }
  function tween(el, from, to) {
    if (!el) return;
    if (el.__tw) cancelAnimationFrame(el.__tw);
    el.__tw = 0;
    if (calm() || from == null || to == null || isNaN(from) || isNaN(to) || from === to) { el.textContent = nf(to); return; }
    var t0 = performance.now(); el.__to = nf(to);
    (function step(now) { var k = Math.min(1, Math.max(0, (now - t0) / 700)); el.textContent = nf(Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3)))); el.__tw = k < 1 ? requestAnimationFrame(step) : 0; })(t0);
  }
  // 領到虹幣：餘額旁邊浮一個「+N」、贈送虹幣那枚翻一圈、數字數上去
  var popT = 0;
  function coinPop(add, was, cls) {
    var bl = document.getElementById('stbal'); if (!bl) return;
    var tot = bl.querySelector('.wl-total'), p = document.createElement('span');
    if (add && tot) { p.className = 'wl-pop num'; p.setAttribute('aria-hidden', 'true'); p.textContent = '+' + nf(add); tot.appendChild(p); setTimeout(function () { if (p.parentNode) p.parentNode.removeChild(p); }, 1500); }
    if (was) { tween(bl.querySelector('[data-n="coins"]'), was.coins, S.coins); if (S.wallet) tween(bl.querySelector('[data-n="free"]'), was.bonus, S.wallet.bonus); }
    cls = cls || 'pop-free';
    bl.classList.remove('pop', 'pop-free'); void bl.offsetWidth; bl.classList.add(cls);
    clearTimeout(popT); popT = setTimeout(function () { var b2 = document.getElementById('stbal'); if (b2) b2.classList.remove('pop', 'pop-free'); }, 1700);
  }
  function tiersHtml() {
    var packs = DATA.packs || FALLBACK.packs;
    if (!packs.some(function (p) { return p.sku === S.pack; }) || !payable('coins', S.pack)) { var ok1 = packs.filter(function (p) { return payable('coins', p.sku); }); S.pack = (ok1[1] || ok1[0] || packs[0]).sku; }
    return '<div class="st-tiers" role="group" aria-label="充值檔位">' + packs.map(function (p, i) {
      var off = !payable('coins', p.sku), f = first(p.sku), lab = off ? '暫時無法付款' : f ? '首充雙倍' : p.pct ? '贈送 ' + p.pct + '%' : '基礎充值';
      return '<button type="button" class="st-tier' + (i === packs.length - 1 && packs.length % 3 === 2 ? ' wide' : '') + (f ? ' first' : '') + (off ? ' off' : '') + '" data-s="pack" data-sku="' + p.sku + '" aria-pressed="' + (S.pack === p.sku) + '"' + (off ? ' title="這個檔位暫時還不能付款"' : '') + '>' + (f && !off ? '<span class="rb">首充</span>' : off ? '<span class="rb off">暫停</span>' : '') +
        coin3d('paid', 40, i % 3 !== 1) + '<b class="num">' + arrive(p).toLocaleString('en-US') + '</b>' +
        (!off && arrive(p) > p.coins ? '<span class="bn">' + coin3d('free', 13, true) + '贈 ' + (arrive(p) - p.coins).toLocaleString('en-US') + '</span>' : '<span class="bn plain">' + p.coins.toLocaleString('en-US') + ' 充值虹幣</span>') +
        '<small>' + lab + '</small><span class="y num">¥' + p.cny + '</span></button>';
    }).join('') + '</div>';
  }
  function starterHtml() {
    var bd = (DATA.bundles || FALLBACK.bundles).starter; if (!bd) return '';
    var got = !!S.owned['bundle-starter'];
    return '<section class="st-starter' + (got ? ' got' : '') + '"><div class="t"><small>限購一次</small><b>' + esc(bd.title) + '</b></div>' +
      '<ul><li class="w">' + coin3d('paid', 24, true) + bd.coins.toLocaleString('en-US') + ' 虹幣</li><li><i class="g fr"></i>動態頭像框 ×2</li><li><i class="g wg"></i>Widget 套裝 ×1</li></ul>' +
      (got ? '<button type="button" class="st-buy" data-s="tab" data-t="me">已購買 · 去「我的」看素材</button>' : '<button type="button" class="st-buy" data-s="buy" data-kind="bundle" data-sku="starter">¥' + bd.price + ' 購買</button>') + '</section>';
  }
  function buyLabel() { var p = pack(S.pack); return '充值 ¥' + p.cny + ' · 到帳 ' + arrive(p).toLocaleString('en-US') + ' 虹幣'; }
  // 聊天的虹幣扣款和退回以正式交易為準。免費次數不會產生虹幣交易。
  function chatTx(x) {
    return (x.kind === 'chat' && !/^flow:/.test(x.ref)) || (x.kind === 'refund' && /^chat:/.test(x.ref));
  }
  // 長度結算可能先扣上限，再退回差額。只有同一編號的扣款與退回都在清單內才合計。
  function chatNets(rows) {
    const byRef = new Map(), nets = new Map();
    for (const row of rows) {
      if (!/^chat:./.test(row.ref) || !chatTx(row)) continue;
      const part = byRef.get(row.ref) || {paid:0, back:0};
      if (!Number.isSafeInteger(row.amount)) part.invalid = true;
      else if (row.kind === 'chat' && row.amount < 0 && !part.paid) part.paid = -row.amount;
      else if (row.kind === 'refund' && row.amount > 0) {
        part.back += row.amount;
        part.latest ||= row;
      } else part.invalid = true;
      byRef.set(row.ref,part);
    }
    for (const part of byRef.values()) {
      if (!part.invalid && part.back > 0 && part.paid >= part.back) nets.set(part.latest, part.paid - part.back);
    }
    return nets;
  }
  function paintChatBill() {
    const bill = document.getElementById('stchatbill');
    if (!bill) return;
    const amount = document.querySelector('#stcenter small');
    amount.textContent = !S.walletErr && !off() && Number.isSafeInteger(S.wallet?.coins) ? '餘額 ' + nf(S.wallet.coins) : '';
    const latest = S.txAll?.tx?.find(chatTx);
    const net = latest?.kind==='refund' ? chatNets(S.txAll.tx).get(latest) : null;
    const hint = S.walletErr || off() ? '暫時無法核對，點這裡重試' :
      !S.txAll ? '正在讀取…' : !latest ? '最近 200 筆交易沒有聊天扣款或退回' :
      (net != null ? '最近一筆淨扣 ' + nf(net) : (latest.kind==='refund' ? '最近退回 ' : '最近扣款 ') +
        nf(Math.abs(latest.amount))) + ' 虹幣 · ' + fmtTime(latest.created_at);
    bill.querySelector('small').textContent = hint;
  }
  function renderTopup() {
    var rate = DATA.rate || 500;
    if (S.tasks && S.tasks.day !== ymd(Date.now())) S.tasks = null;     // 過了台北時間的午夜：昨天的任務不拿出來顯示
    var html = walletHtml() +
      starterHtml() +
      '<div class="st-h" id="stcenter"><b>虹幣充值中心</b><small></small></div>' +
      (signed() ? '<button type="button" id="stchatbill" data-s="chatbill"><span><b>聊天帳單</b><small></small></span>' +
        svg('<path d="M9 5l7 7-7 7"/>') + '</button>' : '') +
      tiersHtml() +
      '<button type="button" class="st-btn pri" data-s="buy" data-kind="coins" data-sku="' + S.pack + '" style="margin-top:14px">' + esc(buyLabel()) + '</button>' +
      '<div class="st-pay">' + svg('<path d="M12 3.5l7 3v5.2c0 4.3-3 7.6-7 8.8-4-1.2-7-4.5-7-8.8V6.5z"/><path d="M9 12l2.2 2.2L15.5 10"/>') + '<span>' + payNote() + '</span></div>' +
      '<div class="st-h"><b>充值與消費規則</b><small></small></div>' +
      '<ol class="st-rules"><li>1 元人民幣＝' + rate + ' 虹幣，最低充值 ¥' + ((DATA.packs || FALLBACK.packs)[0].cny) + '；虹幣永久有效。</li>' +
        '<li>首充雙倍：¥30 以上每個檔位第一次充值，基礎虹幣雙倍（不再疊加常規贈送）；之後照檔位的常規贈送。¥6 沒有首充雙倍。</li>' +
        '<li>虹幣與會員權益分開計算。會員每天的免費額度用完後，可以選擇用虹幣繼續聊。</li>' +
        '<li>付費的充值虹幣和贈送虹幣（首充、加贈、新人禮、活動）分開記帳；花的時候先用贈送虹幣。</li>' +
        '<li>支援每日、每月消費上限與未成年消費保護。</li>' +
        '<li>充值、扣款、退款與餘額變動都有完整紀錄（消費明細）。</li></ol>' +
      '<button type="button" class="st-btn" data-s="limits">消費上限與未成年保護</button>';
    view.innerHTML = '<div>' + html + '</div>';
    if (!signed()) return;
    paintChatBill();
    if (!(S.st && S.st.missing)) loadWallet();                        // 後端還沒部署就不用再問一次
    loadTasks();
  }
  // 讀錢包（餘額、最近 200 筆、本月收支）。同時只有一個請求在跑；quiet＝背景更新，失敗不跳提示
  var walletP = null, walletAt = 0, walletRevision = 0, walletPending = false;
  function freshBalance() {
    const age = Date.now() - walletAt;
    return !!S.wallet && !walletPending && !S.walletErr && age >= 0 && age < 15000;
  }
  function loadWallet(quiet) {
    if (walletP) return walletP;
    const version = walletRevision, owner = W.draftOwner?.();
    const current = () => version === walletRevision && signed() &&
      W.isCurrentProfile?.() !== false && owner === W.draftOwner?.();
    if (!current()) return Promise.resolve(null);
    // One read for the amount, the statement and a currently open quote.
    // A receipt can supersede this promise even while the body is decoding.
    const task = Promise.resolve().then(() => current() ? OF.wallet(200) : null).then(function (w) {
      if (!current() || !w) return null;
      walletAt = Date.now();
      walletPending = false;
      var popped = S.coins != null && w.coins > S.coins;
      // Rewards can update fields locally. Do not mutate the shared read
      // returned to another caller, or its original transaction snapshot.
      S.wallet = Object.assign({}, w); S.txAll = w; S.coins = w.coins; S.walletErr = ''; S.walletOff = false;
      if (w.packs) DATA.packs = w.packs;
      if (S.tab === 'topup') {
        var y = view.scrollTop; renderTopupSoft(); view.scrollTop = y;
        if (popped) coinPop(0, null, 'pop');
      }
      return w;
    }, function (e) {
      if (!current()) return null;
      S.walletErr = e && e.message ? e.message : '讀不到錢包'; S.walletOff = !!(e && e.status === 404);
      if (S.tab === 'topup') paintChatBill();
      if (S.tab === 'topup' && !S.wallet) { var y = view.scrollTop; renderTopupSoft(); view.scrollTop = y; }
      else if (!quiet && S.wallet && !off()) toast('現在更新不了錢包，畫面上是剛才讀到的數字');
      return null;
    }).finally(function () {
      if (walletP === task) walletP = null;
    });
    walletP = task;
    return task;
  }
  // 讀今天的任務。後端還沒有這個功能（404／503）＝還沒開放；其他錯誤可以再試
  var tasksP = null;
  function loadTasks() {
    if (!signed() || tasksP) return;
    if (!OF.tasks || (S.st && S.st.missing)) { S.taskSt = 'off'; return; }
    if (!S.tasks) S.taskSt = 'load';
    tasksP = OF.tasks().then(function (t) { S.tasks = t && Array.isArray(t.tasks) ? t : null; S.taskSt = S.tasks ? 'ok' : 'fail'; },
      function (e) { var c = e && e.status; S.tasks = null; S.taskSt = c === 404 || c === 503 ? 'off' : c === 401 ? 'auth' : 'fail'; })
      .then(function () { tasksP = null; if (S.tab === 'topup') { var y = view.scrollTop; renderTopupSoft('sttasks'); view.scrollTop = y; } });
  }
  function claimTask(b) {
    var id = b.getAttribute('data-id');
    if (!OF || !OF.claimTask || !id) return;
    b.disabled = true; b.textContent = '領取中…';
    var was = { coins: S.coins, bonus: S.wallet ? S.wallet.bonus : null };
    OF.claimTask(id).then(function (r) {
      if (!r || !r.ok) throw new Error('沒有領到');
      var add = Number(r.reward) || 0;
      if (Array.isArray(r.tasks)) S.tasks = { day: r.day || (S.tasks && S.tasks.day), left: r.left != null ? r.left : Math.max(0, (S.tasks ? S.tasks.left : 0) - add), tasks: r.tasks };
      toast('領到 ' + nf(add) + ' 贈送虹幣');
      if (S.tab !== 'topup') return;
      var y = view.scrollTop; renderTopupSoft('sttasks'); renderTopupSoft('stbal'); view.scrollTop = y;
      coinPop(add, was);
      if (!Array.isArray(r.tasks)) loadTasks();
    }).catch(function (e) {
      toast(e && e.message ? e.message : '沒有領到');
      b.disabled = false; b.textContent = '領取';
      loadTasks();                                                      // 以後端的狀態為準（可能已經在別台裝置領過了）
    });
  }
  // 拿到資料之後只換有變的那幾塊（不重新問後端、不跳回最上面；only＝只換某一塊）。
  // 餘額卡結構沒變時只改數字，卡上的兩枚虹幣不會重新開始轉。
  function renderTopupSoft(only) {
    if (!document.getElementById('stbal')) return;
    paintChatBill();
    // 任務和餘額卡比充值區晚抵達時，保留使用者正在看的位置。
    const center = document.getElementById('stcenter');
    const y = view.scrollTop, top = center?.offsetTop;
    if (top && y >= top - 12) requestAnimationFrame(()=>{
      if (center.isConnected && Math.abs(view.scrollTop-y)<2) view.scrollTop = y + center.offsetTop - top;
    });
    var tmp = document.createElement('div'), prev = null;
    tmp.innerHTML = walletHtml();
    WSEC.forEach(function (id) {
      var o = document.getElementById(id), n = tmp.querySelector('#' + id);
      if (only && only !== id) { prev = o || prev; return; }
      if (o && n) {
        if (id === 'stbal' && o.getAttribute('data-k') === n.getAttribute('data-k')) {
          Array.prototype.forEach.call(o.querySelectorAll('[data-n]'), function (el) {
            var m = n.querySelector('[data-n="' + el.getAttribute('data-n') + '"]'); if (!m) return;
            if (el.__tw && el.__to === m.textContent) return;             // 正在數到同一個數字：讓它數完
            if (el.__tw) { cancelAnimationFrame(el.__tw); el.__tw = 0; }
            if (el.textContent !== m.textContent) el.textContent = m.textContent;
            if (el.className !== m.className) el.className = m.className;
          });
        } else if (o.outerHTML !== n.outerHTML) { o.parentNode.replaceChild(n, o); o = n; }
        prev = o;
      } else if (o) o.parentNode.removeChild(o);
      else if (n && prev) { prev.parentNode.insertBefore(n, prev.nextSibling); prev = n; }
    });
    if (only) return;
    var tg = view.querySelector('.st-tiers'), bt = view.querySelector('[data-s="buy"][data-kind="coins"]');
    if (tg) { tmp.innerHTML = tiersHtml(); if (tmp.firstChild && tmp.firstChild.outerHTML !== tg.outerHTML) tg.parentNode.replaceChild(tmp.firstChild, tg); }   // 沒變就不換（不打斷正在按的那一格）
    if (bt) { bt.setAttribute('data-sku', S.pack); bt.textContent = buyLabel(); }
    var pay = document.querySelector('.st-pay span'); if (pay) pay.textContent = payNote();
  }
  // 消費明細：充值、扣款、退款、贈送，每一筆都看得到（贈送虹幣的部分另外標）
  var TXK = { topup: '充值', spend: '購買', chat: '聊天', voice: '官方語音', refund: '退回', grant: '營運方贈送', gift: '營運方禮物', code: '兌換碼', welcome: '新人禮', task: '每日任務', expire: '簽到虹幣過期', qpack: '額外對話包' };
  function voiceNotice(w) {
    if (!w || !Object.prototype.hasOwnProperty.call(w,'voiceRecovery')) return '';
    const result = w.voiceRecovery;
    let line = '';
    if (result == null) line = '暫時無法核對語音交易。';
    else {
      if (result.released>0) line += '已處理 ' + Number(result.released) + ' 筆逾時的語音退款。';
      if (result.pending>0) line += '還有 ' + Number(result.pending) + ' 筆語音處理中，若中斷請在五分鐘後重新核對。';
    }
    return line ? '<p role="status" class="wl-foot">' + esc(line) + '</p>' : '';
  }
  // 切換篩選只更新清單，保留焦點及對話框。較早的回應不可覆蓋目前篩選。
  var txRevision = 0;
  // Rechecking a statement returns new objects even when nothing changed.
  // Compare just the input fields used by txRow and chatNets. Never persist
  // transaction details, DOM nodes or a second copy of the wallet.
  const txViews=new WeakMap();
  function sameStatement(prev, rows, filter, notice) {
    return prev && prev.filter===filter && prev.notice===notice && prev.rows.length===rows.length &&
      rows.every((row,i)=>{
        const other=prev.rows[i];
        return row.kind===other.kind && row.ref===other.ref && row.created_at===other.created_at &&
          row.amount===other.amount && row.bonus===other.bonus && row.balance===other.balance &&
          row.note===other.note;
      });
  }
  // A recheck can prepend or retire entries in the 200-item window. Keep
  // unchanged receipts (including expanded details) in the document. Never
  // reuse a row just by ref: a charge and a refund may share that ref.
  function patchStatement(el, previous, list, nets, notice) {
    if (!previous?.rows.length || !list.length) return false;
    const nodes=el.querySelectorAll('.st-li.tx');
    if (nodes.length!==previous.rows.length) return false;
    const key=(x,n)=>JSON.stringify([x.kind,x.ref,x.created_at,x.amount,x.bonus,x.balance,x.note,n?.get(x)]);
    const old=new Map(), keep=new Set();
    previous.rows.forEach((x,i)=>old.set(key(x,previous.nets),nodes[i]));
    const rows=list.map(x=>{
      const id=key(x,nets), node=old.get(id);
      if (!node) return txRow(x,false,nets?.get(x));
      keep.add(node);
      old.delete(id);
      return node;
    });
    if (keep.size*2<list.length) return false;
    // Use the first retained visible item as an anchor, including when
    // a notice is inserted before the rows. At the top, show new entries.
    const rect=el.getBoundingClientRect();
    const anchor=el.scrollTop>0 && Array.from(nodes).find(node=>keep.has(node) && node.getBoundingClientRect().bottom>rect.top);
    const offset=anchor && anchor.getBoundingClientRect().top-rect.top;
    for (const node of nodes) if (!keep.has(node)) node.remove();
    el.querySelector('.wl-foot')?.remove();
    let cursor=el.firstElementChild;
    for (const row of rows) {
      if (typeof row==='string') {
        if (cursor) cursor.insertAdjacentHTML('beforebegin',row);
        else el.insertAdjacentHTML('beforeend',row);
      } else if (row===cursor) cursor=cursor.nextElementSibling;
      else el.insertBefore(row,cursor);
    }
    if (notice) el.insertAdjacentHTML('afterbegin',notice);
    if (anchor && rect.height) {
      const delta=anchor.getBoundingClientRect().top-el.getBoundingClientRect().top-offset;
      el.scrollTop+=delta*el.offsetHeight/rect.height;
    }
    return true;
  }
  function txSheet(filter, refresh) {
    const revision = ++txRevision;
    if (!['all','in','out','chat','voice','refund','bonus'].includes(filter)) filter = 'all';
    var F = [['all', '全部'], ['in', '充值'], ['out', '消費'], ['chat','聊天'], ['voice','語音'], ['refund', '退回'], ['bonus', '贈送']];
    var draw = function (w) {
      var list = (w.tx || []).filter(function (x) { return filter === 'all' ||
        (filter === 'chat' && chatTx(x)) || (filter === 'voice' && (x.kind === 'voice' || (x.kind === 'refund' && String(x.ref).startsWith('voice:')))) || (filter === 'in' && x.kind === 'topup') || (filter === 'out' && x.amount < 0) || (filter === 'refund' && x.kind === 'refund') || (filter === 'bonus' && (x.kind === 'grant' || x.kind === 'welcome' || x.kind === 'task' || (x.kind === 'topup' && x.bonus > 0))); });
      if (!current()) return;
      const notice=filter==='chat'?'':voiceNotice(w);
      const prev=txViews.get(el);
      const zone=new Date().getTimezoneOffset();
      el.querySelector('.st-empty[role="alert"]')?.remove();
      if (prev?.zone===zone && sameStatement(prev,list,filter,notice)) return;
      const nets = filter === 'chat' ? chatNets(list) : null;
      if (prev?.zone!==zone || prev.filter!==filter || !patchStatement(el,prev,list,nets,notice)) {
        el.innerHTML = notice + (list.length ? list.map(function (x) { return txRow(x, false, nets?.get(x));
        }).join('') : '<div class="st-empty">' + (filter === 'all' ? '還沒有紀錄。' : '這一類還沒有紀錄。') + '</div>');
      }
      txViews.set(el,{rows:list,filter,notice,nets,zone});
    };
    const active = !sheetWrap.hidden && !sheetWrap.classList.contains('out') && sheetWrap.querySelector('#sttxl');
    if (!active) openSheet('<div class="st-grab"></div><h2>消費明細</h2><p class="sub">充值、扣款、退款與餘額變動（最近 200 筆）</p>' +
      '<div class="st-chips wk-cap-soft" role="group" aria-label="篩選" data-wk-capsule="st-txf" data-no-press>' + F.map(function (f) { return '<button type="button" data-s="txf" data-k="' + f[0] + '" aria-pressed="' + (filter === f[0]) + '">' + f[1] + '</button>'; }).join('') + '</div>' +
      '<div class="st-list" id="sttxl" role="region" aria-label="交易明細" tabindex="0"><div class="st-empty">讀取中…</div></div>' +
      '<div class="st-tx-actions" data-no-press><button type="button" class="st-btn" data-s="txretry" data-k="'+filter+'">重新核對</button>' +
      '<button type="button" class="st-btn" data-s="close">好</button></div>', '消費明細');
    const el = document.getElementById('sttxl');
    el.closest('.st-sheet').classList.add('st-tx-sheet');
    const current = () => revision === txRevision && el.isConnected && !sheetWrap.classList.contains('out') && signed() && W.isCurrentProfile?.()!==false;
    const check = sheetWrap.querySelector('[data-s="txretry"]');
    check.dataset.k = filter;
    sheetWrap.querySelectorAll('[data-s="txf"]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.k===filter)));
    if (!refresh) el.scrollTop=0;
    if (!current()) { txViews.delete(el); if (el) el.textContent='登入之後會顯示在這裡。'; return; }
    if (S.txAll) draw(S.txAll);
    if (!refresh && !walletP && S.txAll && freshBalance()) return;
    el.setAttribute('aria-busy','true');
    check.disabled = true;
    loadWallet(true).then(function (w) {
      if (!current()) return;
      if (w) draw(w);
      else {
        if (!S.txAll) { txViews.delete(el); el.replaceChildren(); }
        const status = document.createElement('p');
        status.className='st-empty';
        status.setAttribute('role','alert');
        status.textContent = S.txAll ? '暫時無法核對，以下是上次讀取的紀錄。' : '無法讀取交易紀錄，請稍後重試。';
        el.prepend(status);
      }
    }).finally(function () {
      if (revision === txRevision) { el.removeAttribute('aria-busy'); check.disabled=false; }
    });
  }
  // 消費上限與未成年保護：調低馬上生效；調高、取消、關掉要等 24 小時
  function limitsSheet() {
    openSheet('<div class="st-grab"></div><h2>消費上限</h2><p class="sub">保護自己，也保護家人的錢包</p><div id="stlim"><div class="st-empty">讀取中…</div></div>', '消費上限');
    if (!OF || !OF.limits || !OF.signedIn) { document.getElementById('stlim').innerHTML = '<div class="st-empty">登入之後才能設定。</div>'; return; }
    OF.limits().then(drawLimits, function (e) { var el = document.getElementById('stlim'); if (el) el.innerHTML = '<div class="st-empty">' + esc(e && e.message ? e.message : '讀不到設定') + '</div>'; });
  }
  function drawLimits(L) {
    var el = document.getElementById('stlim'); if (!el) return;
    var c = L.caps || {}, u = L.used || {}, pd = L.pending || null, M = L.minor || DATA.minor || { single: 50, month: 200 };
    var row = function (k, label, unit, used) {
      return '<label class="st-limrow"><span><b>' + label + '</b><small>' + used + (pd && k in pd ? ' · ' + (pd[k] ? '改成 ' + Number(pd[k]).toLocaleString('en-US') : '取消上限') + '（' + fmtTime(L.pendingAt) + ' 生效）' : '') + '</small></span><span class="in"><input id="stlim_' + k + '" inputmode="numeric" autocomplete="off" placeholder="不限" value="' + (c[k] ? c[k] : '') + '"><em>' + unit + '</em></span></label>';
    };
    el.innerHTML = row('day_cny', '每天最多付', '元', u.day_cny == null ? '暫時無法核對今日用量' : '今天已付 ¥' + Number(u.day_cny)) + row('month_cny', '每月最多付', '元', u.month_cny == null ? '暫時無法核對本月用量' : '這個月已付 ¥' + Number(u.month_cny)) + row('day_rc', '每天最多花', '虹幣', u.day_rc == null ? '暫時無法核對今日用量' : '今天已花 ' + Number(u.day_rc).toLocaleString('en-US') + ' 虹幣') +
      '<button type="button" class="st-minor" data-s="minor" role="switch" aria-checked="' + !!c.minor + '"><span><b>未成年消費保護</b><small>單筆最多 ¥' + M.single + '、每月最多 ¥' + M.month + (pd && pd.minor === false ? ' · 關閉會在 ' + fmtTime(L.pendingAt) + ' 生效' : '') + '</small></span><i></i></button>' +
      '<button type="button" class="st-btn pri" data-s="limsave">儲存</button>' +
      '<p class="st-note">調低上限、打開未成年保護馬上生效；調高、取消上限或關掉未成年保護，要等 24 小時才生效（冷靜期）。空白＝不限。</p>';
  }
  // ---------- 我的 ----------
  function renderMe() {
    var html = cardSection();
    html += '<div class="st-h" id="usage"><b>' + T('quota.usage', '用量查詢') + '</b><small>' + T('quota.usage.sub', '今天 · 本月 · 額外對話包') + '</small></div><div id="stusage"><div class="st-list"><div class="st-empty">讀取中…</div></div></div>' +
      '<div class="st-h"><b>Orders</b><small>我的訂單</small></div><div class="st-list" id="storders"><div class="st-empty">讀取中…</div></div>' +
      '<div class="st-h"><b>Owned</b><small>已擁有的素材</small></div><div class="st-list" id="stowned"><div class="st-empty">讀取中…</div></div>' +
      '<div class="st-h"><b>餘溫官方對話</b><small></small></div>' +
      '<p class="st-note">「餘溫官方」不用自己準備金鑰，每天的點數看會員等級。已經接了自己的模型的話，可以在這裡改回官方。</p>' +
      '<button type="button" class="st-btn" data-s="useofficial">把「餘溫官方」設成對話模型</button>' +
      '<button type="button" class="st-btn" data-s="feedback">付款或會員有問題？回報給我們</button>';
    view.innerHTML = '<div>' + html + '</div>';
    mountCards();
    if (!OF || !OF.base || !OF.signedIn) { document.getElementById('storders').innerHTML = document.getElementById('stowned').innerHTML = document.getElementById('stusage').innerHTML = '<div class="st-empty">登入餘溫之後會顯示在這裡。</div>'; return; }
    loadUsage();
    OF.orders().then(function (r) {
      if (!currentOwner()) return;
      S.owned = {}; (r.items || []).forEach(function (x) { S.owned[x.sku] = 1; }); keepOwned();
      var oe = document.getElementById('storders'), we = document.getElementById('stowned'); if (!oe) return;
      var M = { coins: '虹幣', stripe: '信用卡', alipay: '支付寶', wechat: '微信支付', tip: '打賞', manual: '' };
      oe.innerHTML = (r.orders || []).length ? r.orders.map(function (o) {
        return '<div class="st-li"><div><b>' + esc(o.title) + '</b><small>' + esc(o.code) + ' · ' + fmtTime(o.created_at) + (M[o.method] ? ' · ' + M[o.method] : '') + '</small></div>' +
          (o.method === 'coins' ? '<span class="amt" style="font-size:14px">' + (o.amount_cny * (DATA.rate || 500)).toLocaleString('en-US') + ' 虹</span>' : '<span class="amt">¥' + (+o.amount_cny) + '</span>') +
          (o.status === 'pending' && (o.channel === 'alipay' || o.channel === 'wechat') ? '<button type="button" class="x" data-s="check" data-v="' + esc(o.code) + '">檢查</button>' : '') +
          (o.status === 'pending' ? '<button type="button" class="x" data-s="cancel" data-v="' + esc(o.code) + '">取消</button>' : '') +
          '<span class="stt' + (o.status === 'paid' ? ' paid' : o.status === 'review' ? ' review' : '') + '">' + ({ pending: '待付款', review: '確認中', paid: o.kind === 'coins' ? '已到帳' : '已開通', cancelled: '已取消' }[o.status] || o.status) + '</span></div>';
      }).join('') + (r.pay && !r.online ? '<div class="st-empty" style="padding:12px 14px;text-align:left">' + esc(r.pay) + '</div>' : '') : '<div class="st-empty">還沒有訂單。</div>';
      // 聊天主題全部免費了：以前的兌換券（voucher-chat-*）和買過的聊天主題（chat-*）不再列出來
      var shown = (r.items || []).filter(function (x) { return !/^(voucher-)?chat-/.test(x.sku); });
      we.innerHTML = shown.length ? shown.map(function (x) { var it = item(x.sku), ex = EXTRA[x.sku]; var gf = window.FrameGift && window.FrameGift.get(x.sku), on = gf && window.FrameGift.wearing() === x.sku;
        var WB = window.WarmthBadge, bd = WB && WB.get(x.sku), bon = bd && WB.shown() === x.sku;
        return '<div class="st-li">' + (bd ? WB.svg(x.sku, 30) : '') + '<div><b>' + esc(it ? it.name : ex ? ex[0] : x.sku) + '</b><small>' + esc(gf ? gf.desc : it ? catName(it.cat) + ' · 永久' : ex ? ex[1] : '') + '</small></div>' +
          (bd ? '<button type="button" class="x' + (bon ? ' paid' : '') + '" data-s="badge" data-v="' + esc(x.sku) + '">' + (bon ? '不顯示' : '顯示在個人頁') + '</button>' : '') +
          (gf ? '<button type="button" class="x' + (on ? ' paid' : '') + '" data-s="wear" data-v="' + esc(x.sku) + '">' + (on ? '拿下' : '戴上') + '</button>' : '') + '</div>'; }).join('') : '<div class="st-empty">還沒有素材。去「素材」逛逛，預覽都是免費的。</div>';
      (r.orders || []).forEach(function (o) { if ((o.status === 'pending' && o.method !== 'manual' && o.method !== 'tip') || o.status === 'review') { if (!S.watch) watchOrder(o.code, o.channel === 'alipay' || o.channel === 'wechat'); } });
    }).catch(function (e) { var oe = document.getElementById('storders'); if (oe) oe.innerHTML = '<div class="st-empty">' + esc(e && e.message ? e.message : '讀不到訂單') + '</div>'; document.getElementById('stowned').innerHTML = ''; });
  }

  // 用量查詢：今天已用／剩餘、本月累計、額外對話包、最近的扣次明細、每日虹幣花費上限
  var SRC = { day: '每日額度', pack: '額外對話包' }, QTK = { buy: '購買', use: '使用', back: '退回', gift: '新人禮' };
  function usageHtml(u) {
    var t = u.today || {}, m = u.month || {}, left = Math.max(0, (t.limit || 0) - (t.used || 0));
    var cats = u.cats || {};
    var recent = (u.recent || []).slice(0, 15).map(function (c) {
      return '<div class="st-li"><div><b>' + esc(cats[c.cat] || c.cat) + '</b><small>' + fmtTime(c.at) + (c.src ? ' · ' + (SRC[c.src] || c.src) : '') + '</small></div><span class="tx out">−' + nf(c.cost) + ' 次</span></div>';
    }).join('');
    var ptx = (u.packTx || []).slice(0, 10).map(function (x) {
      return '<div class="st-li"><div><b>' + esc(QTK[x.kind] || x.kind) + (x.note ? ' · ' + esc(x.note) : '') + '</b><small>' + fmtTime(x.created_at) + ' · 餘 ' + nf(x.balance) + '</small></div><span class="tx ' + (x.amount > 0 ? 'in' : 'out') + '">' + (x.amount > 0 ? '+' : '−') + nf(Math.abs(x.amount)) + '</span></div>';
    }).join('');
    var cf = u.callFree;
    return '<div class="st-list">' +
      '<div class="st-li"><div><b>' + T('quota.today', '今天') + '</b><small>已用 ' + nf(t.used) + ' · 每天 0 點（台北時間）恢復</small></div><span class="amt">' + nf(left) + '<small style="display:inline;font-size:11px"> / ' + nf(t.limit) + '</small></span></div>' +
      '<div class="st-li"><div><b>' + T('quota.month', '本月') + '</b><small>' + (m.used == null ? '後端還沒更新，暫時看不到' : '已用 ' + nf(m.used) + ' 次') + '</small></div><span class="amt">' + nf(m.limit) + '<small style="display:inline;font-size:11px"> 上限</small></span></div>' +
      '<div class="st-li"><div><b>' + T('quota.pack', '額外對話包') + '</b><small>可累積、不過期 · 每日額度用完後才用</small></div><span class="amt">' + (u.pack == null ? '—' : nf(u.pack)) + '</span><button type="button" class="x" data-s="jumpq">補充</button></div>' +
      (cf ? '<div class="st-li"><div><b>' + T('quota.callfree', '免費通話') + '</b><small>通話開始計費後先扣這裡（目前還沒開始計費）</small></div><span class="amt" style="font-size:14px">語音 ' + Math.floor(cf.voiceSec / 60) + ' · 視訊 ' + Math.floor(cf.videoSec / 60) + ' 分</span></div>' : '') +
      '<div class="st-li"><div><b>' + T('quota.daycap', '每日虹幣花費上限') + '</b><small>' + (u.rcToday == null ? '暫時無法核對今日用量' : '今天用了 ' + nf(u.rcToday) + ' 虹幣（含聊天、語音、對話包、商城）') + '</small></div><span class="amt" style="font-size:14px">' + (u.dayRcCap ? nf(u.dayRcCap) : '不限') + '</span><button type="button" class="x" data-s="limits">設定</button></div>' +
      '</div>' +
      '<div class="st-h"><b>' + T('quota.recent', '最近的扣次') + '</b><small></small></div><div class="st-list">' + (recent || '<div class="st-empty">' + esc(T('quota.empty','目前沒有扣次紀錄。')) + '</div>') + '</div>' +
      (ptx ? '<div class="st-h"><b>對話包紀錄</b><small></small></div><div class="st-list">' + ptx + '</div>' : '') +
      (u.ready === false ? '<p class="st-note">額外對話包還沒開放（營運方要先執行資料庫更新）。</p>' : '');
  }
  var usageRevision = 0;
  // 切頁動畫期間外層容器也是 offsetParent。以同一層的 CSS 像素定位，
  // 不混用手機縮放後的螢幕座標和 scrollTop。
  function contentTop(element) {
    let y = 0;
    for (let node = element; node && node !== view; node = node.offsetParent) y += node.offsetTop;
    return y;
  }
  function showUsage(focus) {
    const area = document.getElementById('usage');
    if (!area) return;
    if (focus) {
      area.tabIndex = -1;
      area.focus({preventScroll:true});
    }
    view.scrollTop = Math.max(0, contentTop(area) - 14);
  }
  function loadUsage(retry) {
    const el = document.getElementById('stusage');
    if (!el || !OF || !OF.usageInfo) return;
    const revision = ++usageRevision, start = view.scrollTop;
    const current = () => el.isConnected && revision === usageRevision && signed() &&
      W.isCurrentProfile?.() !== false;
    el.setAttribute('aria-busy','true');
    Promise.resolve().then(function () { return OF.usageInfo(); }).then(function (u) {
      if (!current()) return;
      if (!u?.today || !Array.isArray(u.recent)) throw new Error('Missing usage data');
      const html = usageHtml(u);
      S.usage = u;
      el.innerHTML = html;
    }).catch(function (e) {
      if (!current()) return;
      el.innerHTML = '<div class="st-list"><div class="st-empty" role="alert">' +
        esc(e?.status === 404 ? T('quota.unsupported','此版本的伺服器尚未支援用量查詢。') : T('quota.unavailable','暫時讀不到用量，請稍後再試。')) +
        '</div><button type="button" class="st-btn" data-s="usageretry">' + esc(T('quota.retry','重新核對')) + '</button></div>';
    }).finally(function () {
      if (!current()) return;
      el.removeAttribute('aria-busy');
      if (retry && storeVisible && Math.abs(start-view.scrollTop)<2) showUsage(true);
    });
  }
  // 買額外對話包：先顯示價格、充值虹幣餘額、買完剩多少；按「確認購買」才扣（不會自動購買）
  function qpackSheet(sku) {
    if (!ready()) return;
    var k = qpackOf(sku); if (!k) return;
    if (packInFlight) { toast('上一筆還在確認中。'); return; }
    function draw(w, error) {
      const split = Number.isSafeInteger(w?.paid) && Number.isSafeInteger(w?.bonus) &&
        w.paid >= 0 && w.bonus >= 0 && w.paid + w.bonus === w.coins;
      const paid = split ? w.paid : null, bonus = split ? w.bonus : null;
      const enough = split && paid >= k.rc;
      if (w && !split) error = '餘額明細不完整，請重新核對。';
      return '<div class="st-grab"></div><h2>' + esc(k.name) + '</h2><p class="sub">' + nf(k.n) + ' 次額外對話 · 可累積、不過期</p>' +
        '<div class="st-amount"><b class="num">' + nf(k.rc) + '</b><span>充值虹幣</span></div>' +
        '<div class="st-kv"><span>充值虹幣餘額</span><b>' + (paid == null ? (error ? '—' : '讀取中…') : nf(paid)) + '</b></div>' +
        (bonus ? '<div class="st-kv"><span>贈送虹幣（不能用來買）</span><b>' + nf(bonus) + '</b></div>' : '') +
        '<div class="st-kv"><span>買完剩</span><b>' + (paid == null ? '—' : enough ? nf(paid - k.rc) + ' 充值虹幣' : '不夠') + '</b></div>' +
        '<div class="st-kv"><span>對話包餘額</span><b>' + (S.q && S.q.pack != null ? nf(S.q.pack) + ' → ' + nf(S.q.pack + k.n) : '+' + nf(k.n)) + ' 次</b></div>' +
        (enough ? '<button type="button" class="st-btn pri" data-s="qpackbuy">確認購買 · ' + nf(k.rc) + ' 充值虹幣</button>' : paid == null ? '' : '<button type="button" class="st-btn pri" data-s="tab" data-t="topup">充值虹幣不夠，去充值</button>') +
        (error ? '<p role="alert" class="st-note">' + esc(error) + '</p><button type="button" class="st-btn" data-s="qcheck">重新核對</button>' : '') +
        '<button type="button" class="st-btn" data-s="close">先不要</button>' +
        '<p class="st-note">不能用在語音、視訊通話。每日虹幣花費上限也會算進這筆。</p>';
    }
    // Keep a reference to this particular dialog. A new sheet for the
    // same item still requires its own, explicit confirmation.
    const quote = { sku };
    const previous = freshBalance() ? S.wallet : null;
    openSheet(draw(previous), '購買額外對話包');
    const sheet = sheetWrap.querySelector('.st-sheet');
    S.qbuy = quote;
    quote.valid = previous ? walletRevision : -1;
    const owner = W.draftOwner?.();
    quote.active = () => owner === W.draftOwner?.() && S.qbuy === quote && sheet.isConnected && !sheetWrap.hidden &&
      !sheetWrap.classList.contains('out') && W.isCurrentProfile?.() !== false && signed();
    const retry = message => {
      if (!quote.active() || quote.busy) return;
      sheet.innerHTML = draw(null, message);
    };
    quote.refresh = function (pause) {
      if (!quote.active() || quote.busy) return;
      quote.valid = -1;
      if (pause) { retry('餘額待確認，請重新核對。'); return; }
      const revision = walletRevision;
      sheet.innerHTML = draw(null);
      loadWallet(true).then(function (w) {
        if (revision !== walletRevision || !quote.active() || quote.busy) return;
        if (!w) { retry('暫時無法核對餘額。'); return; }
        quote.valid = revision;
        sheet.innerHTML = draw(w);
      });
    };
    if (!previous) quote.refresh(walletPending);
  }
  var packInFlight = false;
  function qpackBuy(b) {
    var o = S.qbuy;
    if (!o?.active() || o.busy || packInFlight) return;
    if (o.valid !== walletRevision || !freshBalance()) {
      o.refresh(false);
      toast('正在更新餘額，請確認後再操作。');
      return;
    }
    o.busy = packInFlight = true;
    b.disabled = true; b.textContent = '購買中…';
    OF.buyQpack(o.sku).then(function (r) {
      packInFlight = false;
      if (o.active()) closeSheet();
      if (!signed() || W.isCurrentProfile?.() === false) return;
      if (S.q) S.q.pack = r.pack;
      toast(r.dup ? '已核對原訂單，沒有重複扣款。' : '買好了：額外對話 +' + nf(r.n) + ' 次（現在 ' + nf(r.pack) + ' 次）');
      if (S.tab === 'me') loadUsage();
    }, function (e) {
      packInFlight = o.busy = false;
      if (!o.active()) return;
      b.disabled = false; b.textContent = '再試一次';
      if (o.valid !== walletRevision) o.refresh(walletPending);
      toast(e && e.message ? e.message : '沒有買成功');
    });
  }

  function keepOwned() { if (!currentOwner()) return; try { localStorage.setItem('warmth.owned', JSON.stringify(Object.keys(S.owned))); } catch (e) { /* 略過 */ } }

  // ---------- 面板 ----------
  var sheetT = 0;
  function openSheet(html, label) {
    // A QR view may still need the order parameters, never a closed
    // dialog's DOM, balance, or callbacks.
    const prior = S.buyOpt;
    if (prior?.active) {
      const {kind, sku, ch, pr, cost} = prior;
      S.buyOpt = {kind, sku, ch, pr, cost};
    }
    S.qbuy = null;
    clearTimeout(sheetT);
    sheetT=null;
    if (stopPv) { stopPv(); stopPv = null; }
    sheetWrap.hidden = false; sheetWrap.classList.remove('out');
    sheetWrap.innerHTML = '<div class="st-dim" data-s="close"></div><div class="st-sheet" role="dialog" aria-modal="true" aria-label="' + esc(label) + '">' + html + '</div>';
  }
  function closeSheet() {
    S.buyOpt = S.qbuy = null;
    if (sheetWrap.hidden || sheetWrap.classList.contains('out')) return;
    if (stopPv) { stopPv(); stopPv = null; }
    sheetWrap.classList.add('out');
    const timer=sheetT=setTimeout(function () {
      if (timer!==sheetT || !sheetWrap.classList.contains('out')) return;
      sheetT=null;
      sheetWrap.hidden=true;
      sheetWrap.replaceChildren();
    }, 230);
  }

  root.addEventListener('click', function (e) {
    var b = e.target.closest('[data-s]'); if (!b || !root.contains(b)) return;
    var a = b.getAttribute('data-s');
    if (a === 'back') { if (!sheetWrap.hidden) { closeSheet(); return; } W.back(); }
    else if (a === 'tab' && b.closest('.st-sheet')) { closeSheet(); setTab(b.getAttribute('data-t')); }
    else if (a === 'tab') { closeSheet(); setTab(b.getAttribute('data-t')); }
    else if (a === 'term') { S.term[b.getAttribute('data-p')] = b.getAttribute('data-k'); var y = view.scrollTop; renderMember(); view.scrollTop = y; }
    else if (a === 'jump') { var t = document.getElementById(b.getAttribute('data-k')); if (t) view.scrollTo({ top: t.offsetTop - 10, behavior: 'smooth' }); }
    else if (a === 'cat') { S.cat = b.getAttribute('data-k'); renderShop(); }
    else if (a === 'item') openItem(b.getAttribute('data-sku'));
    else if (a === 'pv') { var el = document.getElementById('stpv'); if (el && el.__pv) el.__pv(b.getAttribute('data-k')); if (b.parentNode && !/clear|event|replay/.test(b.getAttribute('data-k'))) Array.prototype.forEach.call(b.parentNode.children, function (x) { x.setAttribute('aria-pressed', String(x === b)); }); if (b.getAttribute('data-k') === 'replay') { var it = item(sheetWrap.querySelector('[data-sku]') && sheetWrap.querySelector('[data-sku]').getAttribute('data-sku')); if (it) mountPreview(it); } }
    else if (a === 'trial') {
      var tsku = b.getAttribute('data-sku'); b.disabled = true; b.textContent = '準備中…';
      window.WarmthTrial.start(tsku, b.getAttribute('data-name')).then(function (r) {
        if (!r.ok) { toast(r.msg || '沒有試用成功'); b.disabled = false; b.textContent = '試用 24 小時'; return; }
        toast((r.msg ? r.msg + '：' : '') + '可以用到 ' + fmtTime(r.until)); openItem(tsku); if (S.tab === 'shop') renderShop();
      });
    }
    else if (a === 'buy') buy(b.getAttribute('data-kind'), b.getAttribute('data-sku'));
    else if (a === 'chan') pickChan(b.getAttribute('data-c'));
    else if (a === 'pay') pay(b);
    else if (a === 'claim') claim(b.getAttribute('data-v'), b);
    else if (a === 'paint') { closeSheet(); W.go('Paint.html#brush=' + b.getAttribute('data-b')); }
    else if (a === 'academy') { closeSheet(); W.go('Academy.html'); }
    else if (a === 'feedback') W.go('Feedback.html#pay');
    else if (a === 'creator') W.go('Creator.html#rules');
    else if (a === 'pack') { S.pack = b.getAttribute('data-sku'); Array.prototype.forEach.call(b.parentNode.children, function (x) { x.setAttribute('aria-pressed', String(x === b)); }); var bb = view.querySelector('[data-s="buy"][data-kind="coins"]'); if (bb) { bb.setAttribute('data-sku', S.pack); bb.textContent = buyLabel(); } }
    else if (a === 'usageretry') { b.disabled = true; loadUsage(true); }
    else if (a === 'txlist') txSheet();
    else if (a === 'chatbill') txSheet('chat');
    else if (a === 'task') claimTask(b);
    else if (a === 'taskretry') { S.taskSt = 'load'; renderTopupSoft('sttasks'); loadTasks(); }
    else if (a === 'walletretry') { b.disabled = true; b.textContent = '讀取中…'; loadWallet(); }
    else if (a === 'txf' || a === 'txretry') txSheet(b.getAttribute('data-k'),a === 'txretry');
    else if (a === 'exchange') codeSheet('');
    else if (a === 'coderedeem') redeemCode();
    else if (a === 'codepaste') { navigator.clipboard.readText().then(function (t) { var inp = document.getElementById('stcode'); if (inp) { inp.value = String(t || '').trim().slice(0, 28); codeInput(); inp.focus(); } }, function () { toast('沒辦法讀剪貼簿，長按輸入框貼上'); }); }
    else if (a === 'limits') limitsSheet();
    else if (a === 'qpack') qpackSheet(b.getAttribute('data-sku'));
    else if (a === 'checkcoins') S.buyOpt?.check?.(true);
    else if (a === 'qcheck') S.qbuy?.refresh(false);
    else if (a === 'qpackbuy') qpackBuy(b);
    else if (a === 'jumpq') { setTab('member'); setTimeout(function () { var t = document.getElementById('qpack'); if (t) view.scrollTo({ top: t.offsetTop - 10, behavior: 'smooth' }); }, 60); }
    else if (a === 'minor') b.setAttribute('aria-checked', String(b.getAttribute('aria-checked') !== 'true'));
    else if (a === 'limsave') {
      var mi = document.querySelector('[data-s="minor"]'), body = { minor: !!mi && mi.getAttribute('aria-checked') === 'true' };
      ['day_cny', 'month_cny', 'day_rc'].forEach(function (k) { var inp = document.getElementById('stlim_' + k); if (inp) body[k] = Math.max(0, Math.floor(Number(String(inp.value).replace(/[^0-9]/g, '')) || 0)); });
      b.disabled = true; b.textContent = '儲存中…';
      OF.limits(body).then(function (L) { drawLimits(L); toast(L.pending ? '調低的部分已生效；調高的 24 小時後生效' : '設定好了'); }, function (e) { b.disabled = false; b.textContent = '儲存'; toast(e && e.message ? e.message : '沒有儲存成功'); });
    }
    else if (a === 'length') { try { TOP.YWLen.sheet(); } catch (er) { toast('聊天長度暫時打不開'); } }
    else if (a === 'local') W.go('Wallet.dc.html#local');
    else if (a === 'wshare') {
      var SH0 = SHR(); if (!SH0) return;
      var sys = SH0.canSystem(), mm = document.getElementById('stgshm');
      if (sys) b.disabled = true; else { if (mm) mm.textContent = '連結已複製，貼給 QQ／微信好友後回到這裡'; toast('連結已複製，打開 QQ 或微信貼給好友'); }   // 沒有分享面板時要等玩家切回來，按鈕不鎖
      SH0.share().then(function (r) { b.disabled = false; paintShareRow(r); }, function () { b.disabled = false; });
    }
    else if (a === 'welcome' && SHR() && !SHR().done()) { var SH1 = SHR(); toast('還要轉發 ' + (SH1.need() - SH1.count()) + ' 次到 QQ／微信才能領'); var gs = document.getElementById('stgsh'); if (gs) { gs.classList.remove('nudge'); void gs.offsetWidth; gs.classList.add('nudge'); } }
    else if (a === 'welcome') {
      b.disabled = true; b.textContent = '領取中…';
      var was = { coins: S.coins, bonus: S.wallet ? S.wallet.bonus : null };
      OF.welcome().then(function (r) {
        if (S.q && r.pack != null) S.q.pack = r.pack;
        if (r.badge) { S.owned[r.badge] = 1; keepOwned(); }
        var g = document.getElementById('stgift'); if (g) g.classList.add('got');
        toast('領到 ' + r.amount.toLocaleString('en-US') + ' 贈送虹幣' + (r.chats ? '、' + r.chats + ' 次額外對話' : '') + (r.voiceSec || r.videoSec ? '、語音／視訊通話各 ' + (r.voiceSec || 0) + '／' + (r.videoSec || 0) + ' 秒' : '') + (r.badge ? '、新人紀念徽章' : ''));
        setTimeout(function () { if (S.tab !== 'topup') return; var y = view.scrollTop; renderTopupSoft(); view.scrollTop = y; coinPop(r.amount, was); }, 900);
      }, function (e) { b.disabled = false; b.textContent = '領取'; toast(e && e.message ? e.message : '沒有領到'); });
    }
    else if (a === 'shopthemes') { closeSheet(); S.cat = 'theme'; setTab('shop'); }
    else if (a === 'badge') {
      var WB2 = window.WarmthBadge, bsku = b.getAttribute('data-v');
      if (WB2) { if (WB2.shown() === bsku) { WB2.show(null); toast('個人頁不顯示徽章了'); } else { WB2.show(bsku); toast('「' + WB2.get(bsku).name + '」會顯示在個人頁的名字旁邊'); } renderMe(); }
    }
    else if (a === 'wear') {
      var fsku = b.getAttribute('data-v'), FG = window.FrameGift;
      if (FG) {
        if (FG.wearing() === fsku) { FG.off(); toast('已經拿下來了'); }
        else if (FG.wear(fsku)) { var fg2 = FG.get(fsku); toast('戴上「' + (fg2 ? fg2.name : '頭像框') + '」了 · 聊天和朋友圈的頭像都會套上'); }
        renderMe();
      }
    }
    else if (a === 'check') {
      var cc0 = b.getAttribute('data-v'); toast('檢查中…');
      OF.check(cc0).then(function (r) {
        if (r && r.status === 'paid') { stopWatch(); watchOrder(cc0); return; }
        if (r && r.scanned) qrState('scanned');
        toast(r && r.status === 'review' ? '營運方還在確認' : r && r.scanned ? '已經掃了碼，在手機上按「確認付款」就好' : '還沒收到付款，付完等幾秒再試');
      }, function (e) { toast(e && e.message ? e.message : '現在問不到'); });
    }
    else if (a === 'cancel') { var cc = b.getAttribute('data-v'); OF.cancel(cc).then(function () { if (S.watch && S.watch.code === cc) stopWatch(); if (S.qr && S.qr.code === cc) { S.qr = null; clearInterval(qrT); } toast('取消了'); closeSheet(); if (S.tab === 'me') renderMe(); }, function (er) { toast(er && er.message ? er.message : '沒有取消'); }); }
    else if (a === 'qrshow') { var sc = document.getElementById('stscan'); if (sc) sc.setAttribute('data-show', '1'); }
    else if (a === 'qrnew' || a === 'qrswitch') {
      var qo = S.buyOpt; b.disabled = true; if (a === 'qrnew') b.textContent = '產生中…';
      dropQR(b.getAttribute('data-v'), function () {
        if (!qo) { closeSheet(); return; }
        S.buyOpt = qo;
        if (a === 'qrnew') { pay(b); return; }
        S.chan = channels(qo.kind, qo.sku).filter(function (c) { return c !== qo.ch && c !== 'coins'; })[0] || S.chan;   // 預設選另一種
        buy(qo.kind, qo.sku);
      });
    }
    else if (a === 'copy') { var v = b.getAttribute('data-v'); try { navigator.clipboard.writeText(v).then(function () { toast('複製了'); }, function () { toast(v); }); } catch (er) { toast(v); } }
    else if (a === 'quotaretry') {
      b.disabled = true; b.textContent = '查詢中…'; loadAccountStatus(true);
    }
    else if (a === 'useofficial') {
      if (!OF || !OF.addProvider) { toast('這個網站沒有設定官方後端'); return; }
      OF.status(true).then(function (s) { S.st = s; if (!s || !s.ready) { toast(OF.statusMessage(s) || '無法讀取服務狀態'); return null; } return OF.addProvider(true).then(function () { toast('之後就用「餘溫官方」聊天了'); }); }).catch(function (er) { toast(er && er.message ? er.message : '沒有設定成功'); });
    }
    else if (a === 'close') closeSheet();
  });
  if (TOP.addEventListener) W.listenHost('yw-official-usage', function () { if (S.q && OF && OF.usage) { S.q.used[OF.usage.cat] = OF.usage.used; if (S.tab !== 'shop' && sheetWrap.hidden) { var y = view.scrollTop; setTab(S.tab); view.scrollTop = y; } } });

  // ---------- 啟動 ----------
  var ret = null; try { ret = JSON.parse(sessionStorage.getItem('warmth.store.return') || 'null'); sessionStorage.removeItem('warmth.store.return'); } catch (e) { ret = null; }
  loadName();
  var itemHash = /item=([\w-]+)/.exec(location.hash || '');
  // 商城和虹幣錢包合成一個「錢包」App（會員、素材、錢包、我的四個分頁），標題不再跟著分頁換
  setTab(itemHash ? 'shop' : /topup|wallet/.test(location.hash) || ret ? 'topup' : /usage|mine/.test(location.hash) ? 'me' : 'member');
  // 錢包「兌換碼」的直接連結：Store.html#code 或 #code=XXXXX-XXXXX（活動貼文用）
  var codeHash = /(?:^|[#&])code(?:=([A-Za-z0-9-]{0,28}))?/.exec(location.hash || '');
  if (codeHash) { if (S.tab !== 'topup') setTab('topup'); setTimeout(function () { codeSheet(codeHash[1] || ''); }, 260); }
  if (/qpack/.test(location.hash)) setTimeout(function () { var t = document.getElementById('qpack'); if (t) view.scrollTo({ top: t.offsetTop - 10 }); }, 120);
  // 聊天「我」與右上角的餘額共用同一個錢包，包括已經在背景的錢包。
  const tabLinks={'#member':'member','#topup':'topup','#wallet':'topup','#mine':'me'};
  function selectLinkTab(spot) {
    if (!sheetWrap.hidden) closeSheet();
    if (S.tab !== spot) setTab(spot);
    view.scrollTop=0;
  }
  // A saved window can already be at this hash while the reader has
  // manually selected another tab. Handle an explicit link just once.
  // Purchases, code sheets and private bill links keep their own checks.
  W.openTabLink = function(hash) {
    if (!currentOwner() || W.nested || !Object.hasOwn(tabLinks,hash)) return false;
    if (location.hash!==hash) {
      const next=new URL(location.href);
      next.hash=hash;
      history.replaceState(history.state,'',next.href);
    }
    selectLinkTab(tabLinks[hash]);
    return true;
  };
  function toCenter() {
    let target;
    try {
      target = sessionStorage.getItem('warmth.store.center');
      // 防止背景的獨立商城搶先消耗聊天室給內嵌錢包的定位要求。
      if (['chat','ledger','usage'].includes(target) && !W.nested) return;
      if (['1','chat','ledger','usage'].includes(target)) sessionStorage.removeItem('warmth.store.center');
    } catch { /* 仍可用網址指定 */ }
    if (W.isCurrentProfile?.() === false) return;
    // 「我的」連過來的：錢包已經開著（收在背景）時也要換到那一頁
    const spot = !target && (location.hash==='#code' ? 'topup' : tabLinks[location.hash]);
    if (spot) {
      selectLinkTab(spot);
      if (location.hash === '#code' && opened) setTimeout(() => codeSheet(''), 260);
      return;
    }
    if (target === 'usage' || (!target && location.hash === '#usage')) {
      if (!sheetWrap.hidden) closeSheet();
      if (S.tab !== 'me') setTab('me');
      else if (target === 'usage') loadUsage();
      showUsage(false);
      return;
    }
    const bill = target === 'ledger' || (!target && location.hash === '#wallet-chat-bill');
    if (!bill && target !== '1' && target !== 'chat' && !/center|topup-chat/.test(location.hash)) return;
    if (!sheetWrap.hidden) closeSheet();
    if (S.tab !== 'topup') setTab('topup');
    else if (signed() && !off() && !walletPending && (!S.txAll || !freshBalance())) loadWallet(true);
    const t = document.getElementById('stcenter');
    if (t) view.scrollTop = t.offsetTop - 10;
    if (bill && W.isCurrentProfile?.() !== false) txSheet('chat', true);
  }
  let opened = false;   // 第一次載入的 #code 上面已經開過
  toCenter();
  opened = true;
  window.addEventListener('hashchange', toCenter);
  window.addEventListener('storage', function (e) {
    if (e.key && /warmth\.store\.center$/.test(e.key) && ['1','chat','ledger','usage'].includes(e.newValue)) toCenter();
  });
  if (itemHash && item(itemHash[1])) setTimeout(function () { openItem(itemHash[1]); }, 250);
  if (ret && OF && OF.signedIn) {
    if (ret.ok) { toast('付款完成，確認中…'); watchOrder(ret.code); }
    else toast('付款沒有完成，訂單還在「我的」');
  }
  // Browsing a plan or an item does not require the user's entire ledger.
  // Load it on the wallet tab or when an offer needs a verified amount.
  if (OF && OF.base) {
    OF.plans().then(function (d) { if (d && d.plans) { DATA = noChat(d); LIVE = true; if (S.tab === 'member' || S.tab === 'shop') setTab(S.tab); } }).catch(function () { /* 用備份 */ });
    loadAccountStatus(false);
  }
  // 切換帳號時一併重建錢包、訂單及已開啟的商品畫面。
  function reloadAccount() { if (!retired) location.reload(); }
  W.listenHost('yw-official-account', reloadAccount);
  let storeVisible = false, resumeWallet = false;
  function openStatement() {
    if (!sheetWrap.hidden && !sheetWrap.classList.contains('out'))
      return sheetWrap.querySelector('[data-s="txretry"]');
  }
  function refreshBalance() {
    if (!signed() || W.isCurrentProfile?.() === false) return;
    if (S.qbuy?.active()) S.qbuy.refresh(false);
    if (S.tab !== 'topup') return;
    const filter = openStatement();
    if (filter) txSheet(filter.dataset.k,true);
    else loadWallet(true);
  }
  function invalidateBalance(pending, amount) {
    if (!currentOwner()) return;
    walletRevision++;
    walletP = null;
    walletAt = 0;
    walletPending = pending;
    S.wallet = S.txAll = null;
    S.coins = !pending && Number.isSafeInteger(amount) && amount >= 0 ? amount : null;
    S.walletErr = pending ? '結算結果待確認，請稍後重新核對' : '';
    S.walletOff = false;
    // Do not present an earlier transaction or amount as current after
    // a settlement. Keep the selected filter and the existing retry control.
    const check = openStatement();
    if (check) {
      ++txRevision;
      const list = document.getElementById('sttxl');
      list.removeAttribute('aria-busy');
      check.disabled = false;
      const state = document.createElement('p');
      state.className = 'st-empty';
      state.setAttribute('role',pending ? 'alert' : 'status');
      state.textContent = pending ? S.walletErr : '正在重新核對…';
      txViews.delete(list);
      list.replaceChildren(state);
    }
    if (S.tab === 'topup') renderTopupSoft();
    resumeWallet = !pending && !storeVisible;
    S.buyOpt?.check?.(false);
    if (pending || !storeVisible) S.qbuy?.refresh(true);
    else refreshBalance();
  }
  W.onVisibility(on=>{
    storeVisible = on;
    if (on && resumeWallet) { resumeWallet = false; refreshBalance(); }
  });
  W.listenHost('yw-len-paid', () => invalidateBalance(false));
  W.listenHost('yw-official-wallet-updated', event => invalidateBalance(false, event.detail?.coins));
  W.listenHost('yw-official-settlement-pending', () => invalidateBalance(true));
  var accountLoad;
  function loadAccountStatus(force) {
    if (accountLoad) return accountLoad;
    var health = OF.status(force).then(function (st) { S.st = st; });
    var balance = signed() ? OF.quota(true).then(function (q) {
      if (!currentOwner()) return;
      S.q = q; S.qErr = '';
      (q.items || []).forEach(function (k) { S.owned[k] = 1; }); keepOwned();
    }).catch(function (e) { S.qErr = e && e.message || '讀不到額度'; }) : Promise.resolve();
    accountLoad = Promise.all([health, balance]).finally(function () {
      accountLoad = null;
      if (!currentOwner()) return;
      // 狀態回來時，使用者可能已經在看聊天帳單。保留捲動位置和正在讀取的明細。
      if (S.tab === 'topup') renderTopupSoft();
      else if (S.tab === 'me') refreshMyCard();
      else setTab(S.tab);
    });
    return accountLoad;
  }
  window.__st = { S: S, setTab: setTab, openItem: openItem, DATA: function () { return DATA; } };
  // Cached frames can outlive a sign-out or a profile switch. Retire the
  // old document synchronously, including its opened sheet and pending reads.
  W.onOwnerChange?.(() => {
    retired = true;
    stopWatch();
    ++walletRevision;
    ++txRevision;
    clearTimeout(sheetT);
    walletP = S.wallet = S.txAll = S.coins = S.q = S.buyOpt = S.qbuy = null;
    S.owned = {};
    S.tab = '';
    S.name = '';
    reconnect('帳號已切換。請重新載入目前帳號的錢包。');
  });
})();
