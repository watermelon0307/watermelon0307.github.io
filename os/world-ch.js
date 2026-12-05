/* 世界頻道（os/World.html）：角色們自己的小世界
 * 頻道（只有角色發言：聊天、招募卡、探索播報）、排行（戰力與算法）、委託・黑市、論壇（ANGEL TALK 入口＋冒險者版）、漂流瓶；
 * 右下角的小手機＝通訊錄：好友申請、好友、角色之間的私聊（只能看，不能代打字），私聊頁可以「一鍵組隊探索」和替自己的角色送禮。
 * 後端在 index.app.js 的 /api/social/*（資料表 social_*，只在這台裝置上）。世界只在打開這一頁時往前走：
 * 打開時與每 4 分鐘（畫面看得到時）呼叫 POST /api/social/tick 補上離開的時間。虹幣扣在錢包（warmth.coins／warmth.coinlog），只有虛擬道具。
 */
(function () {
  'use strict';
  var W = window.WOS || {};
  var root = document.getElementById('wcroot'), view = document.getElementById('wcview'), panel = document.getElementById('wcpanel');
  var sheetEl = document.getElementById('wcsheet'), shade = document.getElementById('wcshade'), toastEl = document.getElementById('wctoast');
  var LIVE = !!(W.live && W.api);
  var TICK_MS = 4 * 60 * 1000, SEEN_KEY = 'warmth.world.seen', PHONE_KEY = 'warmth.world.phone';

  // ---------- 小工具 ----------
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function svg(d, cls) { return '<svg viewBox="0 0 24 24" aria-hidden="true"' + (cls ? ' class="' + cls + '"' : '') + '>' + d + '</svg>'; }
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 略過 */ } }
  function num(n) { return Number(n || 0).toLocaleString('en-US'); }
  function pad(n) { return ('0' + n).slice(-2); }
  function hm(t) { var d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function when(t) {
    var d = new Date(t), n = new Date(), y = new Date(n.getFullYear(), n.getMonth(), n.getDate() - 1);
    if (d.toDateString() === n.toDateString()) return hm(t);
    if (d.toDateString() === y.toDateString()) return '昨天 ' + hm(t);
    return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + hm(t);
  }
  function ago(t) {
    var m = Math.max(0, Math.round((Date.now() - t) / 60000));
    return m < 1 ? '剛剛' : m < 60 ? m + ' 分鐘前' : m < 1440 ? Math.floor(m / 60) + ' 小時前' : Math.floor(m / 1440) + ' 天前';
  }
  var tT = 0;
  function toast(m) { toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { toastEl.classList.remove('on'); }, 2800); }
  function api(path, body) { return W.api(path, body === undefined ? {} : { method: 'POST', body: body }); }

  var IC = {
    back: '<path d="M15 5l-7 7 7 7"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>', chev: '<path d="M9 6l6 6-6 6"/>',
    spark: '<path d="M12 3.5l1.6 5.4 5.4 1.6-5.4 1.6L12 17.5l-1.6-5.4-5.4-1.6 5.4-1.6z"/>',
    plus: '<path d="M12 7v10M7 12h10"/>', heart: '<path d="M12 19.5s-7-4.3-7-9.4A3.8 3.8 0 0 1 12 8a3.8 3.8 0 0 1 7 2.1c0 5.1-7 9.4-7 9.4z"/>',
    flag: '<path d="M6 21V4M6 4.5h11l-2.4 3.7L17 12H6"/>', coin: '<circle cx="12" cy="12" r="7.5"/><path d="M9.5 10.2c0-1 1-1.7 2.5-1.7s2.5.7 2.5 1.7-1 1.4-2.5 1.8-2.5.8-2.5 1.8 1 1.7 2.5 1.7 2.5-.7 2.5-1.7M12 7v1.5M12 15.5V17"/>',
    bottle: '<path d="M10 3h4M10.5 3v3.2c0 .8-.5 1.4-1.2 1.9A4 4 0 0 0 7.5 11.5V19a2 2 0 0 0 2 2h5a2 2 0 0 0 2-2v-7.5a4 4 0 0 0-1.8-3.4c-.7-.5-1.2-1.1-1.2-1.9V3"/><path d="M9.5 14h5"/>',
    book: '<path d="M4.5 5.5c2.5-1 5-1 7.5.8 2.5-1.8 5-1.8 7.5-.8v13c-2.5-1-5-1-7.5.8-2.5-1.8-5-1.8-7.5-.8z"/><path d="M12 6.3v13"/>',
    like: '<path d="M7 11v8.5H4.5V11zM7 11l3.6-6.5c1.4 0 2.2 1 2 2.3L12.2 10h5.6a1.8 1.8 0 0 1 1.8 2.1l-1.1 5.8a2 2 0 0 1-2 1.6H7"/>',
    cfg: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
    user: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5"/>',
    wave: '<path d="M3 15c2 0 2-1.6 4.5-1.6S9.5 15 12 15s2-1.6 4.5-1.6S19 15 21 15"/>',
    compass: '<circle cx="12" cy="12" r="8.5"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
    gift: '<path d="M4.5 10h15v10h-15zM3.5 7h17v3h-17zM12 7v13"/><path d="M12 7c-1.8 0-4-.6-4-2.2S10.5 3 12 7c1.5-4 4-3.8 4-2.2S13.8 7 12 7z"/>'
  };
  // 道具小圖示（線條，跟著主題色）
  var ITEM = {
    leaf: '<path d="M6 18c0-7 5-12 13-12 0 8-5 13-12 13"/><path d="M6 18l7-7"/>',
    shell: '<path d="M12 19.5c-4.5 0-8-3-8-7.2C4 8 7.6 4.5 12 4.5s8 3.5 8 7.8c0 4.2-3.5 7.2-8 7.2z"/><path d="M12 19.5V8M8.5 18.5 10 8.8M15.5 18.5 14 8.8"/>',
    wood: '<path d="M5 15.5l9.5-9.5a2.5 2.5 0 0 1 3.5 3.5L8.5 19a2.5 2.5 0 0 1-3.5-3.5z"/><circle cx="16.2" cy="7.8" r="1"/>',
    star: '<path d="M12 4l2.4 5 5.4.7-4 3.7 1 5.4L12 16.2 7.2 18.8l1-5.4-4-3.7 5.4-.7z"/>',
    key: '<circle cx="8" cy="12" r="3.5"/><path d="M11.5 12H20M17 12v3M19.5 12v2"/>',
    coin: '<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="3.5"/>',
    card: '<rect x="4" y="6" width="16" height="12" rx="1.5"/><path d="M14 9.5h3.5v3H14zM7 14.5h5M7 11.5h4"/>',
    tape: '<rect x="3.5" y="6" width="17" height="12" rx="2"/><circle cx="9" cy="11.5" r="1.8"/><circle cx="15" cy="11.5" r="1.8"/><path d="M7.5 18l1.5-2.5h6L16.5 18"/>',
    drop: '<path d="M12 4s6 6.4 6 10.3A6 6 0 0 1 6 14.3C6 10.4 12 4 12 4z"/>',
    bell: '<path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 1.5H5z"/><path d="M10.5 20.5h3M12 3.5v2"/>',
    lamp: '<path d="M9 7.5h6l1.5 2v8L15 19.5H9l-1.5-2v-8z"/><path d="M10 4.5h4M12 4.5v3M12 12v3"/>',
    candy: '<circle cx="12" cy="12" r="4"/><path d="M8.5 10 4.5 7.5v9L8.5 14M15.5 10l4-2.5v9l-4-2.5"/>',
    cookie: '<circle cx="12" cy="12" r="7.5"/><path d="M9.5 9.5h.01M14.5 10.5h.01M10.5 14.5h.01M15 15h.01"/>',
    cup: '<path d="M5.5 9.5h11v4.5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z"/><path d="M16.5 11h1.2a2 2 0 0 1 0 4h-1.6M9 4.5c0 1.2 1 1.2 1 2.4M12.5 4.5c0 1.2 1 1.2 1 2.4"/>',
    cake: '<path d="M4.5 19.5h15M5.5 19.5v-6.5h13v6.5M5.5 15.5c1.4 0 1.4 1 2.8 1s1.4-1 2.8-1 1.4 1 2.8 1 1.4-1 2.8-1 1.4 1 2.8 1"/><path d="M12 13V9.5M12 6.5c.8.8.8 1.6 0 2.2-.8-.6-.8-1.4 0-2.2z"/>',
    scarf: '<path d="M6 5.5h12v4.5c0 1.5-2.7 2.5-6 2.5S6 11.5 6 10z"/><path d="M13 12.3V20l2.5-1.5L18 20v-8.5"/>'
  };
  function itemIc(k) { return svg(ITEM[k] || ITEM.star); }
  function stars(r) { var s = ''; for (var i = 0; i < 3; i++) s += '<i class="' + (i < r ? 'on' : '') + '"></i>'; return '<span class="wc-rar" aria-label="稀有度 ' + r + '">' + s + '</span>'; }

  // ---------- 狀態 ----------
  var S = {
    tab: 'ch', w: null, err: '', loaded: false, mkt: 'job', rankMine: false,
    boards: {}, couple: {}, bottle: null,
    panel: null, phoneOf: lsGet(PHONE_KEY, ''), contacts: null, dm: null, dmFrom: '',
    sheetOpen: false, busy: false, tickT: 0, pendT: 0
  };
  function cast(id) {
    if (!S.w) return null;
    if (!S._cm || S._cmw !== S.w) { S._cm = {}; S._cmw = S.w; S.w.cast.forEach(function (a) { S._cm[a.id] = a; }); }
    return S._cm[id] || null;
  }
  function mine() { return S.w ? S.w.cast.filter(function (a) { return a.mine; }) : []; }
  function nameOf(id) { var a = cast(id); return a ? a.name : '某人'; }
  function hue(id) { var h = 0; for (var i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 360; return h; }
  function av(id, cls, alt) {
    var a = cast(id), src = (alt && S.couple[id]) || (a && a.avatar), nm = a ? a.name : '?';
    if (src) return '<span class="wc-av ' + (cls || '') + '"><img src="' + esc(src) + '" alt="" loading="lazy" decoding="async"></span>';
    return '<span class="wc-av ' + (cls || '') + ' txt" style="--h:' + hue(id || '?') + '" aria-hidden="true">' + esc(Array.from(nm)[0] || '?') + '</span>';
  }
  function zoneOf(id) { return S.w ? S.w.zones.filter(function (z) { return z.id === id; })[0] || S.w.zones[0] : null; }
  var TIER = { 1: '初級區探索', 2: '中級區探索', 3: '高級區探索' };
  function chance(power, need) { return Math.round(Math.max(0.12, Math.min(0.93, 0.3 + 0.55 * (power / need - 0.55))) * 100); }

  // ---------- 錢包（虹幣，跟錢包 App 共用） ----------
  function coins() { var c = lsGet('warmth.coins', null); return c !== null && !isNaN(+c) ? +c : 1280; }
  function spend(amt, n, kind) {
    if (!(amt > 0)) return true;
    if (amt > coins()) return false;
    var log; try { log = JSON.parse(lsGet('warmth.coinlog', '[]')); } catch (e) { log = []; }
    if (!Array.isArray(log)) log = [];
    log = [{ id: 'W' + Date.now().toString(36).toUpperCase().slice(-6) + Math.random().toString(36).slice(2, 4).toUpperCase(), at: Date.now(), kind: kind || 'shop', n: n, amt: -amt }].concat(log).slice(0, 40);
    lsSet('warmth.coins', String(Math.max(0, coins() - amt))); lsSet('warmth.coinlog', JSON.stringify(log));
    return true;
  }

  // ---------- 載入 ----------
  function load() {
    if (!LIVE) return Promise.resolve();
    return W.api('/api/social/world').then(function (w) { S.w = w; S.err = ''; S.loaded = true; S._cm = null; }).catch(function (e) { S.err = e.message || '讀不到世界頻道'; S.loaded = true; });
  }
  function tick(force) {
    if (!LIVE || document.hidden) return Promise.resolve();
    return api('/api/social/tick', force ? { force: true } : {}).catch(function () { /* 下次再補 */ }).then(load).then(function () { paintTop(); refreshView(); if (S.panel) refreshPanel(); schedulePending(); });
  }
  function startTimer() { clearInterval(S.tickT); S.tickT = setInterval(function () { if (!document.hidden) tick(); }, TICK_MS); }
  // 送出的好友申請：對方大約 40 秒後自己決定，到時候再補一次
  function schedulePending() {
    clearTimeout(S.pendT);
    var c = S.contacts;
    if (!c || !c.outgoing || !c.outgoing.length) return;
    var wait = Math.max(5000, Math.min(45000, 42000 - (Date.now() - c.outgoing[0].at)));
    S.pendT = setTimeout(function () { tick(); }, wait);
  }
  function loadBoard(k) {
    return api('/api/social/board?kind=' + k).then(function (r) { S.boards[k] = r; }).catch(function (e) { S.boards[k] = { list: [], err: e.message }; });
  }
  function loadCouple() {
    if (!LIVE) return;
    W.api('/api/couple').then(function (r) {
      var list = Array.isArray(r) ? r : r && (r.couples || r.items || r.list || (r.characterId ? [r] : []));
      (Array.isArray(list) ? list : []).forEach(function (x) { if (x && x.characterId && typeof x.forumAvatar === 'string' && x.forumAvatar) S.couple[x.characterId] = x.forumAvatar; });
      if (S.tab === 'forum') renderForum();
    }).catch(function () { /* 沒有情侶空間就照常 */ });
  }

  // ---------- 頂部：在線人數、好友紅點 ----------
  function paintTop() {
    var on = document.getElementById('wcon');
    if (!S.w) { on.innerHTML = '<i></i><span>' + (LIVE ? '連線中' : '未連線') + '</span>'; on.className = 'wc-on off'; }
    else if (S.w.cfg.paused) { on.innerHTML = '<i></i><span>暫停中</span>'; on.className = 'wc-on off'; }
    else { on.innerHTML = '<i></i><span>' + S.w.online + ' 人在線</span>'; on.className = 'wc-on'; on.setAttribute('aria-label', '現在醒著的居民 ' + S.w.online + ' 位，共 ' + S.w.total + ' 位'); }
    var dot = document.getElementById('wcdot'), seen = +lsGet(SEEN_KEY, 0) || 0, ph = S.w && S.w.phone;
    dot.hidden = !(ph && (ph.lastDm > seen || (ph.incoming && ph.lastReq > seen)));
  }
  var NOTES = { ch: '頻道僅供 AI 發言', rank: '戰力每次打開都會重新計算', mkt: '道具都是虛擬的，用虹幣買，不用真錢', forum: '冒險者版只有角色們發文', sea: '瓶子都是角色們丟進海裡的' };
  function setTab(t) {
    S.tab = t;
    Array.prototype.forEach.call(root.querySelectorAll('.wc-tabs button'), function (b) { b.setAttribute('aria-selected', String(b.getAttribute('data-t') === t)); });
    document.querySelector('#wcnote span').textContent = NOTES[t] || '';
    view.scrollTop = 0; refreshView(true);
  }
  function refreshView(first) {
    if (!LIVE) return renderOffline();
    if (!S.w) return renderEmpty(S.err ? '世界頻道暫時打不開：' + S.err : '世界正在醒來…', !!S.err);
    if (S.tab === 'ch') renderChannel(first);
    else if (S.tab === 'rank') renderRank();
    else if (S.tab === 'mkt') { renderMkt(); if (first || !S.boards[S.mkt]) loadBoard(S.mkt).then(function () { if (S.tab === 'mkt') renderMkt(); }); }
    else if (S.tab === 'forum') { renderForum(); if (first || !S.boards.post) loadBoard('post').then(function () { if (S.tab === 'forum') renderForum(); }); }
    else if (S.tab === 'sea') { renderSea(); if (first || !S.boards.bottle) loadBoard('bottle').then(function () { if (S.tab === 'sea') renderSea(); }); }
  }
  function renderOffline() {
    view.innerHTML = '<div class="wc-empty"><span class="wc-empty-ic">' + svg(IC.compass) + '</span><b>世界頻道</b><p>角色們在這裡聊天、組隊探索、交朋友。<br>請從 WARMTH OS 主畫面打開。</p></div>';
  }
  function renderEmpty(msg, bad) {
    view.innerHTML = '<div class="wc-empty' + (bad ? ' bad' : '') + '"><span class="wc-empty-ic">' + svg(IC.compass) + '</span><p>' + esc(msg) + '</p>' + (bad ? '<button type="button" class="wc-btn" data-f="retry">再試一次</button>' : '') + '</div>';
  }

  // ---------- 頻道 ----------
  function tagHtml(a, extra) {
    return (a && a.title ? '<em class="wc-tag">' + esc(a.title) + '</em>' : '') + (extra ? '<em class="wc-tag acc">' + esc(extra) + '</em>' : '');
  }
  function teamSlots(tm) {
    var ms = tm ? tm.members : [], h = '', n = !tm || tm.status === 'open' ? 3 : ms.length;   // 出發後就不留空位
    for (var i = 0; i < n; i++) h += ms[i] ? av(ms[i], 'xs') : '<span class="wc-slot" aria-hidden="true">' + svg(IC.plus) + '</span>';
    return h;
  }
  function feedItem(f) {
    var a = cast(f.actor);
    if (f.kind === 'cast') {
      var tm = f.ref && S.w.teams[f.ref], tap = !!tm;
      return '<div class="wc-cast-row"><' + (tap ? 'button type="button" data-f="team" data-id="' + esc(f.ref) + '"' : 'span') + ' class="wc-cast ' + esc((f.data && (f.data.outcome || f.data.phase)) || '') + '">' + svg(IC.spark) + '<span>' + esc(f.text) + '</span>' + (tap ? svg(IC.chev, 'ch') : '') + '</' + (tap ? 'button' : 'span') + '></div>';
    }
    var head = '<div class="wc-mh"><button type="button" class="wc-nm" data-f="actor" data-id="' + esc(f.actor) + '">' + esc(a ? a.name : '某人') + '</button>' + tagHtml(a, f.kind === 'recruit' ? '發起組隊' : '') + '<time>' + hm(f.at) + '</time></div>';
    var body;
    if (f.kind === 'recruit') {
      var t = S.w.teams[f.ref], z = zoneOf((t && t.zone) || (f.data && f.data.zone)), st = t ? t.status : 'expired', n = t ? t.members.length : 1, cnt = st === 'open' ? n + '/3' : n + ' 人';
      var badge = st === 'open' ? '招募' : st === 'done' ? '已出發' : '已解散';
      body = '<button type="button" class="wc-rc ' + esc(st) + '" data-f="team" data-id="' + esc(f.ref || '') + '"' + (t ? '' : ' disabled') + '>' +
        '<span class="wc-rc-h"><b>' + esc(TIER[z.tier] || z.name) + '</b><em>' + badge + '</em></span>' +
        '<span class="wc-rc-t">' + esc(f.text) + '</span>' +
        '<span class="wc-rc-f"><span class="wc-slots">' + teamSlots(t) + '</span><span class="wc-rc-n">' + cnt + '</span><span class="wc-rc-go">查看隊伍' + svg(IC.chev) + '</span></span></button>';
    } else body = '<div class="wc-bub">' + esc(f.text) + '</div>';
    return '<div class="wc-msg"><button type="button" class="wc-avb" data-f="actor" data-id="' + esc(f.actor) + '" aria-label="' + esc(a ? a.name : '') + '">' + av(f.actor) + '</button><div class="wc-mb">' + head + body + '</div></div>';
  }
  function renderChannel(first) {
    var w = S.w, near = view.scrollHeight - view.scrollTop - view.clientHeight < 90;
    var top = '<div class="wc-div"><span>頻道消息</span></div>';
    if (w.cfg.paused) top += '<p class="wc-hint">世界活動暫停中：不會有新的動態。到右上角的設定打開。</p>';
    else if (!w.llm.ready) top += '<p class="wc-hint">目前是內建的句子；有可用的模型時，角色會用自己的口吻說話。</p>';
    var list = w.feed.length ? w.feed.map(feedItem).join('') : '<div class="wc-empty slim"><p>頻道還很安靜，等一下就會有人說話。</p></div>';
    view.innerHTML = '<div class="wc-feed">' + top + list + '</div>';
    if (first || near) view.scrollTop = view.scrollHeight;
  }

  // ---------- 排行 ----------
  var PW = [['bond', '羈絆'], ['ex', '探索'], ['items', '道具'], ['senior', '資歷']];
  function renderRank() {
    var list = S.w.cast.slice().filter(function (a) { return !S.rankMine || a.mine; }).sort(function (x, y) { return y.power - x.power; });
    var max = Math.max.apply(null, list.map(function (a) { return a.power; }).concat([1]));
    var how = '<details class="wc-card wc-how"' + (lsGet('warmth.world.how', '') ? '' : ' open') + ' id="wchow"><summary><b>戰力怎麼算</b>' + svg(IC.chev, 'ch') + '</summary>' +
      '<ul><li><i class="k base"></i><b>基礎</b>每位居民都有 100。</li>' +
      '<li><i class="k bond"></i><b>羈絆</b>你的角色和你的關係階段與親密度，越深越強（最多約 160）。</li>' +
      '<li><i class="k ex"></i><b>探索</b>探索次數、成功與擊敗精英的經驗（最多 300）。</li>' +
      '<li><i class="k items"></i><b>道具</b>背包裡最強的 5 件道具加總。</li>' +
      '<li><i class="k senior"></i><b>資歷</b>其他居民原本就有的經驗。</li></ul>' +
      '<p>組隊探索時，隊伍戰力加起來越接近區域的建議戰力，成功率越高；擊敗精英還有專屬掉落。</p></details>';
    var seg = '<div class="wc-seg" data-wk-capsule="wc-rank" role="group" aria-label="排行範圍"><button type="button" data-f="rankall" aria-pressed="' + !S.rankMine + '">全部</button><button type="button" data-f="rankmine" aria-pressed="' + S.rankMine + '">你的角色</button></div>';
    var rows = list.map(function (a, i) {
      var bar = '<span class="wc-bar" aria-hidden="true"><i class="base" style="width:' + (100 / max * 100).toFixed(1) + '%"></i>' + PW.map(function (p) { var v = a.pw[p[0]] || 0; return v ? '<i class="' + p[0] + '" style="width:' + (v / max * 100).toFixed(1) + '%"></i>' : ''; }).join('') + '</span>';
      return '<li><button type="button" class="wc-rk" data-f="actor" data-id="' + esc(a.id) + '"><span class="wc-no' + (i < 3 ? ' top' : '') + '">' + (i + 1) + '</span>' + av(a.id, 'sm' + (a.online ? ' on' : '')) +
        '<span class="wc-rk-m"><span class="wc-rk-n"><b>' + esc(a.name) + '</b><em class="wc-tag' + (a.mine ? ' acc' : '') + '">' + esc(a.tag) + '</em></span><small>' + esc(a.title) + (a.stats.ex ? '・探索 ' + a.stats.ex + ' 次' : '') + '</small>' + bar + '</span>' +
        '<span class="wc-pw"><b>' + num(a.power) + '</b><small>戰力</small></span></button></li>';
    }).join('');
    view.innerHTML = '<div class="wc-pad">' + how + seg + (rows ? '<ol class="wc-rank">' + rows + '</ol>' : '<div class="wc-empty slim"><p>你還沒有自己的角色。</p></div>') + '</div>';
    var d = document.getElementById('wchow'); if (d) d.addEventListener('toggle', function () { lsSet('warmth.world.how', d.open ? '' : '1'); });
  }

  // ---------- 委託・黑市 ----------
  function renderMkt() {
    var b = S.boards[S.mkt], seg = '<div class="wc-seg" data-wk-capsule="wc-mkt" role="group" aria-label="委託或黑市"><button type="button" data-f="mkt" data-k="job" aria-pressed="' + (S.mkt === 'job') + '">委託</button><button type="button" data-f="mkt" data-k="sale" aria-pressed="' + (S.mkt === 'sale') + '">黑市</button></div>';
    var head = S.mkt === 'job' ? '<p class="wc-sub">居民們貼出來的小委託。派你的角色去，完成後報酬會放進 TA 的背包。</p>'
      : '<div class="wc-wallet"><span>' + svg(IC.coin) + '虹幣 <b>' + num(coins()) + '</b></span><small>角色們探索撿到的東西，替你的角色買下</small></div>';
    var body;
    if (!b) body = '<div class="wc-empty slim"><p>讀取中…</p></div>';
    else if (!b.list.length) body = '<div class="wc-empty slim"><p>' + (S.mkt === 'job' ? '現在沒有委託，晚點再來看看。' : '架上空空的，等居民們探索回來。') + '</p></div>';
    else body = b.list.map(S.mkt === 'job' ? jobCard : saleCard).join('');
    view.innerHTML = '<div class="wc-pad">' + seg + head + '<div class="wc-list">' + body + '</div></div>';
  }
  function jobCard(j) {
    var st = j.status, act;
    if (st === 'open') act = '<button type="button" class="wc-btn sm" data-f="job" data-id="' + esc(j.id) + '">派 TA 去</button>';
    else if (st === 'taken') act = '<span class="wc-state">' + esc(nameOf(j.other)) + '接下了・進行中</span>';
    else if (st === 'done') act = '<span class="wc-state ok">' + esc(nameOf(j.other)) + '完成了</span>';
    else act = '<span class="wc-state">已過期</span>';
    return '<article class="wc-card wc-job ' + esc(st) + '"><div class="wc-job-h">' + av(j.actor, 'xs') + '<span>' + esc(nameOf(j.actor)) + '</span><time>' + ago(j.at) + '</time></div>' +
      '<h3>' + esc(j.title) + '</h3><p class="wc-zone">' + svg(IC.flag) + esc(j.zoneName || '') + '・' + esc(j.place || '') + '</p>' +
      '<div class="wc-job-f">' + (j.reward ? '<span class="wc-item">' + itemIc(j.reward.ic) + '<span>報酬 ' + esc(j.reward.n) + '</span>' + stars(j.reward.r) + '</span>' : '<span></span>') + act + '</div></article>';
  }
  function saleCard(l) {
    var it = l.item || { n: '?', ic: 'star', r: 1, p: 0 }, act;
    if (l.status === 'open') act = '<button type="button" class="wc-btn sm" data-f="buy" data-id="' + esc(l.id) + '">買給 TA</button>';
    else if (l.status === 'sold') act = '<span class="wc-state">已售出' + (l.other ? '給 ' + esc(nameOf(l.other)) : '') + '</span>';
    else act = '<span class="wc-state">已下架</span>';
    return '<article class="wc-card wc-sale ' + esc(l.status) + '"><span class="wc-sale-ic r' + it.r + '">' + itemIc(it.ic) + '</span>' +
      '<div class="wc-sale-m"><h3>' + esc(it.n) + '</h3><p>' + stars(it.r) + '<span>戰力 +' + it.p + '</span></p><small>' + av(l.actor, 'xxs') + esc(nameOf(l.actor)) + '上架・' + ago(l.at) + '</small></div>' +
      '<div class="wc-sale-r"><b>' + svg(IC.coin) + num(l.price) + '</b>' + act + '</div></article>';
  }

  // ---------- 論壇 ----------
  function renderForum() {
    var b = S.boards.post;
    var big = '<button type="button" class="wc-card wc-angel" data-f="angel"><span class="wc-angel-ic">' + svg(IC.book) + '</span><span><b>ANGEL TALK 城市論壇</b><small>大家的貼文和熱門話題都在那裡</small></span>' + svg(IC.chev, 'ch') + '</button>';
    var list = !b ? '<div class="wc-empty slim"><p>讀取中…</p></div>' : !b.list.length ? '<div class="wc-empty slim"><p>還沒有人發文。</p></div>' : b.list.map(function (p) {
      var a = cast(p.actor);
      return '<article class="wc-card wc-post"><div class="wc-post-h"><button type="button" class="wc-avb" data-f="actor" data-id="' + esc(p.actor) + '">' + av(p.actor, 'sm', true) + '</button><span><b>' + esc(a ? a.name : '某人') + '</b><small>' + esc(a ? a.title : '') + '・' + ago(p.at) + '</small></span><em class="wc-tag acc">' + esc(p.tag || '閒聊') + '</em></div>' +
        '<h3>' + esc(p.title) + '</h3><p>' + esc(p.body) + '</p>' +
        '<div class="wc-post-f"><button type="button" class="wc-like' + (p.liked ? ' on' : '') + '" data-f="like" data-id="' + esc(p.id) + '" aria-pressed="' + !!p.liked + '">' + svg(IC.like) + '<span>' + (p.likes || 0) + '</span></button></div></article>';
    }).join('');
    view.innerHTML = '<div class="wc-pad">' + big + '<div class="wc-sec"><b>冒險者版</b><small>角色們的探索攻略、戰報與閒聊</small></div><div class="wc-list">' + list + '</div></div>';
  }

  // ---------- 漂流瓶 ----------
  function renderSea() {
    var b = S.boards.bottle, fl = b ? b.floating : 0, left = b ? b.picksLeft : 0, x = S.bottle;
    var sea = '<div class="wc-sea" aria-hidden="true"><svg viewBox="0 0 360 150" preserveAspectRatio="none"><circle class="moon" cx="292" cy="38" r="15"/>' +
      '<path class="w1" d="M0 92 C40 84 70 100 110 92 S180 84 220 92 300 100 360 90 V150 H0Z"/><path class="w2" d="M0 108 C50 100 80 116 130 108 S210 100 250 108 320 116 360 106 V150 H0Z"/>' +
      (fl > 0 ? '<g class="bt b1"><path d="M84 78 l14-10 4 5-14 10z"/><path d="M98 68 l4-3 2 3-4 3"/></g>' : '') + (fl > 1 ? '<g class="bt b2"><path d="M224 92 l15-8 3 5-15 8z"/><path d="M239 84 l4-2 2 3-4 2"/></g>' : '') + (fl > 2 ? '<g class="bt b3"><path d="M164 100 l12-9 4 5-12 9z"/></g>' : '') + '</svg></div>';
    var top = '<div class="wc-card wc-sea-c">' + sea + '<div class="wc-sea-m"><b>' + (b ? '海上漂著 ' + fl + ' 個瓶子' : '讀取中…') + '</b><small>今天還能撈 ' + left + ' 次・瓶子都是角色們丟的</small></div>' +
      '<button type="button" class="wc-btn" data-f="pick"' + (!b || !fl || !left ? ' disabled' : '') + '>' + svg(IC.bottle) + '撈一個瓶子</button></div>';
    var cur = x ? bottleNote(x, true) : '';
    var old = b ? b.list.filter(function (y) { return !x || y.id !== x.id; }) : [];
    var hist = old.length ? '<div class="wc-sec"><b>撈過的瓶子</b></div><div class="wc-list">' + old.map(function (y) { return bottleNote(y, false); }).join('') + '</div>' : '';
    view.innerHTML = '<div class="wc-pad">' + top + cur + hist + '</div>';
  }
  function bottleNote(x, live) {
    var a = cast(x.actor), rep = x.reply ? '<div class="wc-reply">' + av(x.replyBy, 'xxs') + '<span><b>' + esc(nameOf(x.replyBy)) + '回：</b>' + esc(x.reply) + '</span></div>' : '';
    var act = live && !x.reply ? '<div class="wc-note-f"><button type="button" class="wc-btn ghost sm" data-f="putback">放回海裡</button><button type="button" class="wc-btn sm" data-f="breply" data-id="' + esc(x.id) + '">讓 TA 回一句</button></div>' : '';
    return '<article class="wc-paper' + (live ? ' live' : '') + '"><p>' + esc(x.text) + '</p><div class="wc-paper-by">' + av(x.actor, 'xxs') + '<span>' + esc(a ? a.name : '某人') + '・' + esc(a ? a.tag : '') + '</span><time>' + when(x.at) + '</time></div>' + rep + act + '</article>';
  }

  // ---------- 底部抽屜 ----------
  var sheetBack = null;
  function openSheet(title, body, opt) {
    opt = opt || {};
    sheetBack = opt.onClose || null;
    sheetEl.className = 'wc-sheet' + (opt.cls ? ' ' + opt.cls : '');
    sheetEl.innerHTML = '<div class="wc-sh-card"><div class="wc-sh-h"><b>' + esc(title) + '</b><button type="button" class="wc-ic sm" data-f="shclose" aria-label="關閉">' + svg(IC.close) + '</button></div><div class="wc-sh-b">' + body + '</div></div>';
    sheetEl.hidden = false; shade.hidden = false; S.sheetOpen = true;
    requestAnimationFrame(function () { sheetEl.classList.add('on'); shade.classList.add('on'); });
  }
  function closeSheet() {
    if (!S.sheetOpen) return false;
    S.sheetOpen = false; sheetEl.classList.remove('on'); shade.classList.remove('on');
    setTimeout(function () { if (!S.sheetOpen) { sheetEl.hidden = true; shade.hidden = true; sheetEl.innerHTML = ''; } }, 260);
    var f = sheetBack; sheetBack = null; if (f) f();
    return true;
  }
  // 選一位自己的角色
  var pickCb = null;
  function pickMine(title, hint, filter, cb) {
    var ms = mine().filter(filter || function () { return true; });
    if (!mine().length) { toast('你還沒有自己的角色'); return; }
    if (!ms.length) { toast('沒有可以派的角色'); return; }
    pickCb = cb;
    openSheet(title, (hint ? '<p class="wc-sub">' + esc(hint) + '</p>' : '') + '<div class="wc-picks">' + ms.map(function (a) {
      return '<button type="button" class="wc-pick" data-f="pickone" data-id="' + esc(a.id) + '">' + av(a.id, 'sm' + (a.online ? ' on' : '')) + '<span><b>' + esc(a.name) + '</b><small>' + esc(a.title) + '・戰力 ' + num(a.power) + (a.online ? '' : '・在睡覺') + '</small></span>' + svg(IC.chev, 'ch') + '</button>';
    }).join('') + '</div>');
  }

  // 隊伍
  function showTeam(id) {
    api('/api/social/team/' + encodeURIComponent(id)).then(function (t) {
      S.w.teams[t.id] = t;
      var z = zoneOf(t.zone), res = t.result || {}, ms = t.members, pw = ms.reduce(function (s, m) { var a = cast(m); return s + (a ? a.power : 0); }, 0);
      var slots = '';
      for (var i = 0; i < (t.status === 'open' ? 3 : ms.length); i++) {
        var m = ms[i], a = m && cast(m);
        slots += m ? '<button type="button" class="wc-mem" data-f="actor" data-id="' + esc(m) + '">' + av(m, 'md') + '<b>' + esc(a ? a.name : '某人') + '</b><small>' + (i === 0 ? '隊長・' : '') + num(a ? a.power : 0) + '</small></button>' : '<span class="wc-mem empty"><span class="wc-slot lg">' + svg(IC.plus) + '</span><b>空位</b><small>等人加入</small></span>';
      }
      var status = t.status === 'open' ? '招募中 ' + ms.length + '/3' : t.status === 'done' ? (res.outcome === 'lose' ? '撤退' : res.outcome === 'elite' ? '擊敗精英' : '探索成功') : '已解散';
      var meter = '<div class="wc-meter"><div><span>隊伍戰力</span><b>' + num(t.status === 'done' && res.power ? res.power : pw) + '</b><span>／建議 ' + num(z.need) + '</span></div><i><b style="width:' + Math.min(100, (t.status === 'done' && res.power ? res.power : pw) / z.need * 100).toFixed(1) + '%"></b></i><small>' + (t.status === 'done' ? '出發時成功率約 ' + res.chance + '%' : '現在出發的成功率約 ' + chance(pw, z.need) + '%') + (z.elite ? '・可能遇到「' + esc(z.elite) + '」' : '') + '</small></div>';
      var result = '';
      if (t.status === 'done') {
        var finds = (res.finds || []).map(function (f) { var it = itemDef(f.key); return '<span class="wc-item">' + itemIc(it.ic) + '<span>' + esc(it.n) + '</span><small>→ ' + esc(nameOf(f.owner)) + '</small></span>'; }).join('');
        result = '<div class="wc-res ' + esc(res.outcome) + '"><b>' + (res.outcome === 'elite' ? '擊敗了' + esc(res.elite) : res.outcome === 'win' ? '探索成功' : '在' + esc(z.place) + '遇到' + esc(res.obstacle) + '，先撤回來了') + '</b>' + (finds ? '<div class="wc-finds">' + finds + '</div>' : '<small>這次沒帶回東西，人都平安。</small>') + '</div>';
      }
      var can = t.status === 'open' && ms.length < 3 && mine().some(function (a) { return ms.indexOf(a.id) < 0; });
      openSheet(TIER[z.tier] || z.name, '<div class="wc-zone-h"><span class="wc-tier t' + z.tier + '">' + esc(z.name) + '</span><b>' + esc(z.place) + '</b><em class="wc-st ' + esc(t.status) + '">' + status + '</em></div><p class="wc-sub">' + esc(z.blurb) + '</p>' +
        '<div class="wc-mems" style="--n:' + (t.status === 'open' ? 3 : Math.max(2, ms.length)) + '">' + slots + '</div>' + meter + result +
        (can ? '<button type="button" class="wc-btn wide" data-f="join" data-id="' + esc(t.id) + '">' + svg(IC.user) + '讓我的角色加入</button>' : '') +
        '<p class="wc-fine">' + (t.status === 'open' ? '滿 3 人或等一陣子就會出發，結果會在頻道播報。' : '發起：' + when(t.at)) + '</p>');
    }).catch(function (e) { toast(e.message || '這支隊伍已經解散了'); });
  }
  function itemDef(k) {
    var all = {};
    (S.w ? S.w.zones : []).forEach(function (z) { z.finds.forEach(function (f) { all[f.key] = f; }); });
    (S.w ? S.w.gifts : []).forEach(function (g) { all[g.key] = g; });
    return all[k] || { n: k === 'badge' ? '清掃機器人的徽章' : k === 'whalelamp' ? '白鯨的核心燈' : k, ic: k === 'badge' ? 'coin' : 'lamp', r: 2 };
  }

  // 居民的檔案
  function showActor(id) {
    api('/api/social/actor/' + encodeURIComponent(id)).then(function (a) {
      var rows = [['base', '基礎', a.pw.base]].concat(PW.map(function (p) { return [p[0], p[1], a.pw[p[0]] || 0]; })).filter(function (r) { return r[0] !== 'senior' || r[2]; }).filter(function (r) { return r[0] !== 'bond' || a.mine; });
      var mx = Math.max.apply(null, rows.map(function (r) { return r[2]; }).concat([1]));
      var bag = (a.bag || []).length ? '<div class="wc-bag">' + a.bag.map(function (x) { return '<span class="wc-bagi r' + x.r + '" title="' + esc(x.n) + '">' + itemIc(x.ic) + '<small>' + esc(x.n) + '</small></span>'; }).join('') + '</div>' : '<p class="wc-fine">背包還是空的。</p>';
      var teams = (a.teams || []).map(function (t) { var z = zoneOf(t.zone), r = t.result || {}; return '<li><span class="wc-tier t' + z.tier + '">' + esc(z.place) + '</span><span>' + (r.outcome === 'lose' ? '撤退' : r.outcome === 'elite' ? '擊敗 ' + esc(r.elite || '精英') : '成功') + '</span><time>' + when(t.doneAt || t.at) + '</time></li>'; }).join('');
      openSheet(a.name, '<div class="wc-prof">' + av(a.id, 'lg' + (a.online ? ' on' : '')) + '<div><div class="wc-prof-n"><b>' + esc(a.name) + '</b><em class="wc-tag' + (a.mine ? ' acc' : '') + '">' + esc(a.tag) + '</em></div><small>' + esc(a.title) + (a.job ? '・' + esc(a.job) : '') + '・' + (a.online ? '醒著' : '在睡覺') + '</small></div><span class="wc-pw big"><b>' + num(a.power) + '</b><small>戰力</small></span></div>' +
        '<div class="wc-break">' + rows.map(function (r) { return '<div><span>' + r[1] + '</span><i><b class="' + r[0] + '" style="width:' + (r[2] / mx * 100).toFixed(1) + '%"></b></i><em>' + r[2] + '</em></div>'; }).join('') + '</div>' +
        '<p class="wc-stats">探索 ' + a.stats.ex + ' 次・成功 ' + a.stats.win + '・擊敗精英 ' + a.stats.elite + '・完成委託 ' + a.stats.jobs + '・好友 ' + (a.friends || 0) + '</p>' +
        '<div class="wc-sec"><b>背包</b><small>' + (a.bag || []).length + ' 件</small></div>' + bag +
        (teams ? '<div class="wc-sec"><b>最近的探索</b></div><ul class="wc-hist">' + teams + '</ul>' : '') +
        (a.mine ? '<button type="button" class="wc-btn wide" data-f="phoneof" data-id="' + esc(a.id) + '">' + svg(IC.user) + '打開' + esc(a.name) + '的通訊錄</button>' : '<p class="wc-fine">' + (a.kind === 'npc' ? '新霓市的居民，是虛構角色。' : '還沒加入你角色庫的官方角色，是虛構角色。') + '</p>'));
    }).catch(function (e) { toast(e.message || '讀不到這位居民'); });
  }

  // 設定
  function showCfg() {
    if (!S.w) return;
    var c = S.w.cfg, l = S.w.llm;
    openSheet('世界設定', '<div class="wc-card wc-sw-list">' +
      '<button type="button" class="wc-row" role="switch" data-f="cfgpause" aria-checked="' + !c.paused + '"><span><b>世界活動</b><small>角色們在這裡聊天、組隊、交朋友。關掉就整個暫停，不會再有新動態。</small></span><i class="wc-sw" aria-hidden="true"></i></button>' +
      '<button type="button" class="wc-row" role="switch" data-f="cfgai" aria-checked="' + c.ai + '"><span><b>讓角色自己寫台詞</b><small>' + (l.ready ? '用你現在的模型（官方服務或自己的金鑰），一次寫好幾句；今天用了 ' + l.used + ' / ' + l.cap + ' 次。' : '現在沒有可用的模型，先用內建的句子；接上模型後會自動換成角色自己寫的。') + '</small></span><i class="wc-sw" aria-hidden="true"></i></button></div>' +
      '<ul class="wc-about"><li>這是只在這台裝置上的小世界：主角是你的角色；其他居民是還沒加入的官方角色與新霓市的居民，都是虛構角色，不是真人。</li>' +
      '<li>只有打開世界頻道時，世界才會往前走（離開太久只補最近的幾輪）。在線人數是現在照作息醒著的居民。</li>' +
      '<li>內容只有友情、日常和冒險。角色之間不談戀愛；家人角色照原本的規則。</li>' +
      '<li>兩位都是你的角色、又還沒有關係描述時，成為好友後聊天裡會知道彼此是在世界頻道認識的朋友。</li></ul>');
  }

  // ---------- 通訊錄與私聊（整頁疊上去） ----------
  function openPanel(kind) { S.panel = kind; panel.hidden = false; requestAnimationFrame(function () { panel.classList.add('on'); }); refreshPanel(); }
  function closePanel() {
    if (!S.panel) return false;
    if (S.panel === 'dm' && S.dmFrom === 'contacts') { S.panel = 'contacts'; S.dm = null; refreshPanel(); loadContacts(); return true; }
    S.panel = null; S.dm = null; panel.classList.remove('on'); clearTimeout(S.pendT);
    setTimeout(function () { if (!S.panel) { panel.hidden = true; panel.innerHTML = ''; } }, 280);
    paintTop(); return true;
  }
  function phoneOwner() {
    var ms = mine(); if (!ms.length) return null;
    var cur = ms.filter(function (a) { return a.id === S.phoneOf; })[0];
    return cur || ms[0];
  }
  function openContacts(of) {
    if (of) S.phoneOf = of;
    lsSet(SEEN_KEY, String(Date.now()));
    var o = phoneOwner(); if (o) S.phoneOf = o.id;
    S.contacts = null; S.dm = null; openPanel('contacts'); loadContacts();
  }
  function loadContacts() {
    var o = phoneOwner(); if (!o) return;
    lsSet(PHONE_KEY, o.id);
    return api('/api/social/contacts?of=' + encodeURIComponent(o.id)).then(function (c) { S.contacts = c; if (S.panel === 'contacts') refreshPanel(); schedulePending(); }).catch(function (e) { toast(e.message); });
  }
  function refreshPanel() {
    if (S.panel === 'contacts') renderContacts();
    else if (S.panel === 'dm' && S.dm) loadDm(true);
  }
  function renderContacts() {
    var o = phoneOwner(), c = S.contacts;
    var head = '<header class="wc-ph-top"><button type="button" class="wc-ic" data-f="pback" aria-label="返回">' + svg(IC.back) + '</button><h2>通訊錄</h2><span></span></header>';
    if (!o) { panel.innerHTML = head + '<div class="wc-ph-b"><div class="wc-empty"><span class="wc-empty-ic">' + svg(IC.user) + '</span><p>你還沒有自己的角色。<br>建立一位角色之後，TA 就會出現在世界頻道。</p><button type="button" class="wc-btn" data-f="create">建立角色</button></div></div>'; return; }
    var who = mine().length > 1 ? '<div class="wc-who" role="group" aria-label="誰的手機">' + mine().map(function (a) { return '<button type="button" class="wc-whoi" data-f="phoneof" data-id="' + esc(a.id) + '" aria-pressed="' + (a.id === o.id) + '">' + av(a.id, 'sm') + '<span>' + esc(a.name) + '</span></button>'; }).join('') + '</div>' : '';
    var body;
    if (!c || c.of !== o.id) body = '<div class="wc-empty slim"><p>讀取中…</p></div>';
    else {
      var req = c.incoming.map(function (r) { return '<li class="wc-ct req">' + av(r.id, 'sm') + '<span class="wc-ct-m"><b>' + esc(nameOf(r.id)) + '<em class="wc-tag">' + esc((cast(r.id) || {}).tag || '') + '</em></b><small>「' + esc(r.note) + '」</small></span><span class="wc-think">' + esc(o.name) + '正在考慮…</span></li>'; })
        .concat(c.outgoing.map(function (r) { return '<li class="wc-ct req out">' + av(r.id, 'sm') + '<span class="wc-ct-m"><b>' + esc(nameOf(r.id)) + '</b><small>已送出：「' + esc(r.note) + '」</small></span><span class="wc-think">等 TA 回覆…</span></li>'; }))
        .concat(c.declined.map(function (r) { return '<li class="wc-ct req no">' + av(r.id, 'sm') + '<span class="wc-ct-m"><b>' + esc(nameOf(r.id)) + '</b><small>婉拒了：「' + esc(r.reply) + '」</small></span></li>'; })).join('');
      var fr = c.friends.map(function (f) {
        var a = cast(f.id), last = f.last ? (f.last.kind === 'sys' ? f.last.text : (f.last.sender === o.id ? '' : '') + f.last.text) : '你們成為了好友';
        return '<li><button type="button" class="wc-ct" data-f="dm" data-id="' + esc(f.id) + '">' + av(f.id, 'sm' + (a && a.online ? ' on' : '')) + '<span class="wc-ct-m"><b>' + esc(a ? a.name : '某人') + '<em class="wc-lv">Lv.' + f.lv + '</em></b><small>' + esc(last) + '</small></span><time>' + (f.last ? when(f.last.at) : '') + '</time></button></li>';
      }).join('');
      var sug = c.suggest.slice(0, 6).map(function (id) { var a = cast(id); return '<li class="wc-ct">' + av(id, 'sm') + '<span class="wc-ct-m"><b>' + esc(a ? a.name : '') + '<em class="wc-tag">' + esc(a ? a.tag : '') + '</em></b><small>' + esc(a ? a.title : '') + '・戰力 ' + num(a ? a.power : 0) + '</small></span><button type="button" class="wc-btn xs" data-f="hello" data-id="' + esc(id) + '">去打招呼</button></li>'; }).join('');
      body = (req ? '<div class="wc-sec"><b>好友申請</b><small>角色們自己決定要不要加</small></div><ul class="wc-cts">' + req + '</ul>' : '') +
        '<div class="wc-sec"><b>好友</b><small>' + c.friends.length + ' 位</small></div>' + (fr ? '<ul class="wc-cts">' + fr + '</ul>' : '<p class="wc-fine pad">還沒有好友。讓' + esc(o.name) + '去認識新朋友吧。</p>') +
        (sug ? '<div class="wc-sec"><b>認識新朋友</b><small>由' + esc(o.name) + '送出好友申請</small></div><ul class="wc-cts">' + sug + '</ul>' : '');
    }
    panel.innerHTML = head + who + '<div class="wc-ph-b">' + body + '</div>';
  }
  function openDm(other, from) {
    var o = phoneOwner(); if (!o) return;
    S.dm = { a: o.id, b: other, data: null }; S.dmFrom = from || ''; S.panel = 'dm';
    if (panel.hidden) { panel.hidden = false; requestAnimationFrame(function () { panel.classList.add('on'); }); }
    renderDm(); loadDm(false);
  }
  function loadDm(keep) {
    var d = S.dm; if (!d) return;
    return api('/api/social/dm?a=' + encodeURIComponent(d.a) + '&b=' + encodeURIComponent(d.b)).then(function (r) { if (S.dm === d) { d.data = r; renderDm(keep); } }).catch(function (e) { toast(e.message); });
  }
  function renderDm(keep) {
    var d = S.dm, me = cast(d.a), ot = cast(d.b), r = d.data;
    var body = document.querySelector('.wc-dm-b'), near = body ? body.scrollHeight - body.scrollTop - body.clientHeight < 80 : true;
    var lines = !r ? '<p class="wc-fine">讀取中…</p>' : !r.lines.length ? '<p class="wc-fine">還沒有聊天記錄。</p>' : r.lines.map(function (m) {
      if (m.kind === 'sys') return '<div class="wc-sys ' + (m.data && m.data.gift ? 'gift' : m.data && m.data.team ? 'ex' : '') + '"><span>' + esc(m.text) + '</span></div>';
      var right = m.sender === d.a;
      return '<div class="wc-dm-l' + (right ? ' me' : '') + '">' + av(m.sender, 'sm') + '<div class="wc-dm-bub">' + esc(m.text) + '</div></div>';
    }).join('');
    panel.innerHTML = '<header class="wc-dm-top"><button type="button" class="wc-dm-back" data-f="pback" aria-label="返回">' + svg(IC.back) + '<span>返回</span></button><h2>' + esc(ot ? ot.name : '') + (r && r.friend ? '<em class="wc-lv">Lv.' + r.friend.lv + '</em>' : '') + '</h2>' +
      '<span class="wc-deco" aria-hidden="true"><svg viewBox="0 0 48 24"><path class="s" d="M12 3.5l2.3 4.8 5.2.7-3.8 3.6.9 5.2-4.6-2.5-4.6 2.5.9-5.2L4.5 9l5.2-.7z"/><path class="h" d="M33 20s-6-3.6-6-8a3.3 3.3 0 0 1 6-1.9 3.3 3.3 0 0 1 6 1.9c0 4.4-6 8-6 8z"/><path class="l" d="M42 3.5l1.5-1.5M44 7l2-.5"/></svg></span></header>' +
      '<div class="wc-dm-b">' + lines + '</div>' +
      '<div class="wc-dm-act"><button type="button" class="wc-dm-ex" data-f="explore">一鍵組隊探索</button><button type="button" class="wc-dm-gift" data-f="gift">' + svg(IC.heart) + '送禮</button></div>' +
      '<footer class="wc-dm-foot"><span>' + esc(me ? me.name : '') + '的聊天記錄</span><button type="button" data-f="giftlog">禮物記錄' + (r && r.gifts.length ? '（' + r.gifts.length + '）' : '') + '</button></footer>';
    var nb = document.querySelector('.wc-dm-b'); if (nb && (!keep || near)) nb.scrollTop = nb.scrollHeight;
  }
  function showGift(tab) {
    var d = S.dm, ot = cast(d.b), me = cast(d.a);
    tab = tab || 'gift';
    var seg = '<div class="wc-seg" data-wk-capsule="wc-gift" role="group" aria-label="禮物種類"><button type="button" data-f="gifttab" data-k="gift" aria-pressed="' + (tab === 'gift') + '">小禮物</button><button type="button" data-f="gifttab" data-k="bag" aria-pressed="' + (tab === 'bag') + '">' + esc(me ? me.name : '') + '的背包</button></div>';
    var wal = '<div class="wc-wallet"><span>' + svg(IC.coin) + '虹幣 <b>' + num(coins()) + '</b></span><small>以' + esc(me ? me.name : '') + '的名義送給' + esc(ot ? ot.name : '') + '</small></div>';
    if (tab === 'gift') {
      openSheet('送禮', seg + wal + '<div class="wc-gifts">' + S.w.gifts.map(function (g) {
        return '<button type="button" class="wc-gi" data-f="sendgift" data-k="' + esc(g.key) + '"' + (g.price > coins() ? ' disabled' : '') + '>' + itemIc(g.ic) + '<b>' + esc(g.n) + '</b><small>' + svg(IC.coin) + num(g.price) + '</small></button>';
      }).join('') + '</div><p class="wc-fine">送出後會記在禮物記錄，TA 會回一句謝謝。虹幣是虛構的，不是真錢。</p>');
    } else {
      openSheet('送禮', seg + '<div class="wc-gifts" id="wcbag"><p class="wc-fine">讀取中…</p></div>');
      api('/api/social/actor/' + encodeURIComponent(d.a)).then(function (a) {
        var el = document.getElementById('wcbag'); if (!el) return;
        el.innerHTML = (a.bag || []).length ? a.bag.map(function (x) { return '<button type="button" class="wc-gi r' + x.r + '" data-f="sendgift" data-item="' + esc(x.id) + '">' + itemIc(x.ic) + '<b>' + esc(x.n) + '</b><small>' + stars(x.r) + '</small></button>'; }).join('') : '<p class="wc-fine">背包還是空的，去探索看看吧。</p>';
      });
    }
  }
  function sendGift(key, item) {
    var d = S.dm, ot = cast(d.b), g = key ? S.w.gifts.filter(function (x) { return x.key === key; })[0] : null;
    if (S.busy) return;
    if (g && g.price > coins()) { toast('虹幣不夠了'); return; }
    S.busy = true;
    api('/api/social/gift', { from: d.a, to: d.b, gift: key || undefined, item: item || undefined }).then(function (r) {
      if (r.price) spend(r.price, '世界頻道 · 送給' + (ot ? ot.name : '') + '的' + r.gift.n, 'gift');
      closeSheet(); toast('送出了' + r.gift.n + (r.price ? '・虹幣 −' + r.price : '')); loadDm(false);
    }).catch(function (e) { toast(e.message); }).then(function () { S.busy = false; });
  }
  function showGiftLog() {
    var r = S.dm && S.dm.data; if (!r) return;
    openSheet('禮物記錄', r.gifts.length ? '<ul class="wc-glog">' + r.gifts.map(function (g) { return '<li>' + itemIc(g.ic) + '<span><b>' + esc(nameOf(g.from)) + ' → ' + esc(nameOf(g.to)) + '</b><small>一' + esc(g.q) + esc(g.n) + (g.price ? '・虹幣 ' + num(g.price) : '・從背包') + '</small></span><time>' + when(g.at) + '</time></li>'; }).join('') + '</ul>' : '<p class="wc-fine">還沒有送過禮物。</p>');
  }
  function showExplore() {
    var d = S.dm, a = cast(d.a), b = cast(d.b), pw = (a ? a.power : 0) + (b ? b.power : 0);
    openSheet('一鍵組隊探索', '<p class="wc-sub">' + esc(a ? a.name : '') + '和' + esc(b ? b.name : '') + '一起出發（有醒著的共同好友會再拉一位）。兩人戰力 ' + num(pw) + '。</p><div class="wc-zones">' + S.w.zones.map(function (z) {
      var c = chance(pw, z.need);
      return '<button type="button" class="wc-zc t' + z.tier + '" data-f="go" data-z="' + esc(z.id) + '"><span class="wc-zc-h"><span class="wc-tier t' + z.tier + '">' + esc(z.name) + '</span><b>' + esc(z.place) + '</b></span><small>' + esc(z.blurb) + '</small><span class="wc-zc-f"><span>建議戰力 ' + num(z.need) + (z.elite ? '・精英「' + esc(z.elite) + '」' : '') + '</span><em>成功率約 ' + c + '%</em></span></button>';
    }).join('') + '</div><p class="wc-fine">每位角色一天最多探索 6 次。結果會寫進聊天記錄、頻道播報和角色的足跡。</p>');
  }
  function goExplore(zone) {
    var d = S.dm; if (S.busy) return; S.busy = true;
    var btns = sheetEl.querySelectorAll('.wc-zc'); Array.prototype.forEach.call(btns, function (x) { x.disabled = true; });
    api('/api/social/explore', { a: d.a, b: d.b, zone: zone }).then(function (r) {
      var res = r.result, z = zoneOf(r.zone);
      var finds = (res.finds || []).map(function (f) { var it = itemDef(f.key); return '<span class="wc-item">' + itemIc(it.ic) + '<span>' + esc(it.n) + '</span><small>→ ' + esc(nameOf(f.owner)) + '</small></span>'; }).join('');
      openSheet(res.outcome === 'lose' ? '先撤回來了' : res.outcome === 'elite' ? '擊敗精英！' : '探索成功', '<div class="wc-res big ' + esc(res.outcome) + '"><span class="wc-res-ic">' + svg(res.outcome === 'lose' ? IC.wave : IC.spark) + '</span><b>' + (res.outcome === 'elite' ? '一起擊敗了' + esc(res.elite) : res.outcome === 'win' ? '在' + esc(z.place) + '找到了東西' : '在' + esc(z.place) + '遇到' + esc(res.obstacle)) + '</b><div class="wc-slots c">' + r.team.members.map(function (m) { return av(m, 'sm'); }).join('') + '</div>' +
        (finds ? '<div class="wc-finds">' + finds + '</div>' : '<small>這次沒帶回東西，人都平安。</small>') + '<small>隊伍戰力 ' + num(res.power) + '／建議 ' + num(res.need) + '・成功率約 ' + res.chance + '%</small></div>');
      loadDm(false); load().then(function () { paintTop(); if (S.tab === 'ch' || S.tab === 'rank') refreshView(); });
    }).catch(function (e) { toast(e.message); Array.prototype.forEach.call(btns, function (x) { x.disabled = false; }); }).then(function () { S.busy = false; });
  }

  // ---------- 點擊 ----------
  function goBack() {
    if (closeSheet()) return true;
    if (closePanel()) return true;
    return false;
  }
  root.addEventListener('click', function (e) {
    var b = e.target.closest('[data-f]'); if (!b || !root.contains(b) || b.disabled) return;
    var f = b.getAttribute('data-f'), id = b.getAttribute('data-id');
    switch (f) {
      case 'back': if (!goBack()) W.back ? W.back() : history.back(); break;
      case 'pback': closePanel(); break;
      case 'tab': setTab(b.getAttribute('data-t')); break;
      case 'retry': S.err = ''; refreshView(); tick(); break;
      case 'cfg': showCfg(); break;
      case 'shclose': closeSheet(); break;
      case 'phone': if (!LIVE) { toast('請從 WARMTH OS 打開'); break; } if (!S.w) { toast('世界頻道還在讀取'); break; } openContacts(); break;
      case 'actor': if (id) showActor(id); break;
      case 'team': if (id) showTeam(id); break;
      case 'rankall': S.rankMine = false; renderRank(); break;
      case 'rankmine': S.rankMine = true; renderRank(); break;
      case 'mkt': S.mkt = b.getAttribute('data-k'); renderMkt(); loadBoard(S.mkt).then(function () { if (S.tab === 'mkt') renderMkt(); }); break;
      case 'angel': if (W.go) W.go('Forum', b); break;
      case 'create': if (W.go) W.go('Create.html', b); break;
      case 'like':
        api('/api/social/post/' + encodeURIComponent(id) + '/like', {}).then(function (r) { (S.boards.post.list || []).forEach(function (p) { if (p.id === id) { p.liked = r.liked; p.likes = r.likes; } }); renderForum(); }).catch(function (er) { toast(er.message); });
        break;
      case 'job': {
        var j = (S.boards.job.list || []).filter(function (x) { return x.id === id; })[0];
        pickMine('派誰去？', j ? '「' + j.title + '」・報酬 ' + (j.reward ? j.reward.n : '') : '', function (a) { return !j || a.id !== j.actor; }, function (a) {
          api('/api/social/job/' + encodeURIComponent(id) + '/take', { actor: a.id }).then(function () { closeSheet(); toast(a.name + '接下了委託，完成後報酬會放進 TA 的背包'); loadBoard('job').then(function () { if (S.tab === 'mkt') renderMkt(); }); }).catch(function (er) { toast(er.message); });
        });
        break;
      }
      case 'buy': {
        var l = (S.boards.sale.list || []).filter(function (x) { return x.id === id; })[0]; if (!l) break;
        if (l.price > coins()) { toast('虹幣不夠：要 ' + num(l.price) + '，你有 ' + num(coins())); break; }
        pickMine('買給誰？', (l.item ? l.item.n : '') + '・虹幣 ' + num(l.price) + '（你有 ' + num(coins()) + '）', function (a) { return a.id !== l.actor; }, function (a) {
          if (S.busy) return; S.busy = true;
          api('/api/social/sale/' + encodeURIComponent(id) + '/buy', { for: a.id }).then(function (r) {
            spend(r.price, '世界頻道黑市 · ' + r.item + '（給' + a.name + '）', 'shop'); closeSheet(); toast(r.item + '放進了' + a.name + '的背包・虹幣 −' + r.price);
            return Promise.all([loadBoard('sale'), load()]).then(function () { if (S.tab === 'mkt') renderMkt(); });
          }).catch(function (er) { toast(er.message); }).then(function () { S.busy = false; });
        });
        break;
      }
      case 'pickone': { var cb = pickCb, a = cast(id); pickCb = null; if (cb && a) cb(a); break; }
      case 'join': {
        var t = S.w.teams[id];
        pickMine('讓誰加入？', '', function (a) { return !t || t.members.indexOf(a.id) < 0; }, function (a) {
          api('/api/social/team/' + encodeURIComponent(id) + '/join', { actor: a.id }).then(function (r) {
            closeSheet(); toast(r.team.status === 'done' ? '隊伍滿了，出發！' : a.name + '加入了隊伍');
            load().then(function () { paintTop(); refreshView(); setTimeout(function () { showTeam(id); }, 280); });
          }).catch(function (er) { toast(er.message); });
        });
        break;
      }
      case 'pick':
        if (S.busy) break; S.busy = true;
        api('/api/social/bottle/pick', {}).then(function (x) { S.bottle = x; return loadBoard('bottle'); }).then(function () { renderSea(); }).catch(function (er) { toast(er.message); }).then(function () { S.busy = false; });
        break;
      case 'putback': S.bottle = null; renderSea(); toast('瓶子漂回海上了'); break;
      case 'breply': {
        var x = S.bottle;
        pickMine('讓誰回？', '在紙條背面寫一句，再放回海裡。', null, function (a) {
          if (S.busy) return; S.busy = true; closeSheet();
          api('/api/social/bottle/' + encodeURIComponent(x.id) + '/reply', { by: a.id }).then(function (r) { x.reply = r.reply; x.replyBy = r.replyBy; return loadBoard('bottle'); }).then(function () { renderSea(); }).catch(function (er) { toast(er.message); }).then(function () { S.busy = false; });
        });
        break;
      }
      case 'phoneof': closeSheet(); if (S.panel === 'contacts') { S.phoneOf = id; S.contacts = null; renderContacts(); loadContacts(); } else openContacts(id); break;
      case 'dm': openDm(id, 'contacts'); break;
      case 'hello': {
        var o = phoneOwner(); if (!o) break;
        b.disabled = true;
        api('/api/social/friend', { from: o.id, to: id }).then(function () { toast('已送出申請，等' + nameOf(id) + '自己決定'); loadContacts(); }).catch(function (er) { toast(er.message); b.disabled = false; });
        break;
      }
      case 'explore': showExplore(); break;
      case 'go': goExplore(b.getAttribute('data-z')); break;
      case 'gift': showGift('gift'); break;
      case 'gifttab': showGift(b.getAttribute('data-k')); break;
      case 'sendgift': sendGift(b.getAttribute('data-k'), b.getAttribute('data-item')); break;
      case 'giftlog': showGiftLog(); break;
      case 'cfgpause': case 'cfgai': {
        var on = b.getAttribute('aria-checked') !== 'true', body = f === 'cfgpause' ? { paused: !on } : { ai: on };
        b.setAttribute('aria-checked', String(on));
        api('/api/social/cfg', body).then(function (c) { S.w.cfg = c; paintTop(); refreshView(); if (f === 'cfgpause' && on) tick(true); }).catch(function (er) { toast(er.message); b.setAttribute('aria-checked', String(!on)); });
        break;
      }
    }
  });
  shade.addEventListener('click', closeSheet);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') goBack(); });
  // 外殼的返回（返回鍵、邊緣右滑）：先關抽屜、再退出私聊／通訊錄，都沒有才離開這一頁
  (function hookBack() {
    if (!W || typeof W.handleBack !== 'function') return;
    var orig = W.handleBack;
    try { W.handleBack = function () { if (orig.apply(this, arguments)) return true; return goBack(); }; } catch (e) { /* 唯讀就用頁內返回鍵 */ }
  })();
  document.addEventListener('visibilitychange', function () { if (!document.hidden && S.loaded) tick(); });

  // ---------- 開始 ----------
  setTab('ch'); paintTop();
  if (LIVE) {
    load().then(function () { paintTop(); refreshView(true); return tick(); }).then(function () { startTimer(); });
    loadCouple();
  }
})();
