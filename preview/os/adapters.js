/* WARMTH OS 資料轉接器
   把設計稿畫面（os/*.dc.html）接上 App 本體的真資料。只在 /preview/ 的完整 App 裡（WOS.live）生效；
   單獨打開畫面時一律維持原型行為。每個轉接器：WOS.adapt('畫面名', function (inst, WOS) { ... })
   inst 是畫面的 Component（設計稿的邏輯類別），可以改它的常數表、呼叫 setState、覆寫方法。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W) return;
  var LIVE = !!W.live;

  // ---------- 共用 ----------
  function debounce(fn, ms) {
    var t = 0;
    return function () { clearTimeout(t); t = setTimeout(fn, ms); };
  }
  function lastChar(name) { var a = Array.from(String(name || '？')); return a[a.length - 1] || '？'; }
  function hashHue(str) { var h = 0; for (var i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0; return h % 360; }
  function hsl(h, s, l) { return 'hsl(' + h + ' ' + s + '% ' + l + '%)'; }
  /** 設計稿內建的三位角色，用名字對到 App 裡的角色 */
  var SLOT = { '沈硯': 'yan', '江逾白': 'bai', '顧聞舟': 'zhou' };
  function slotKey(ch) { return SLOT[ch.name] || ('c' + String(ch.id).replace(/[^\w]/g, '').slice(-12)); }

  /** 把後端訊息轉成設計稿聊天室用的格式；不該顯示的回傳 null。
      圖片、語音、貼圖、紅包、轉帳、照片、分享歌曲、位置、外賣、提醒、戳一戳都保留成自己的類型（chat-plus.js 畫成卡片），
      其他動作與通話、系統訊息照舊是置中的一行字 */
  var PIC_RE = /^(\/uploads\/[\w.-]+|https?:\/\/\S+|data:image\/[\w.+-]+;base64,\S+)$/i;
  // 自己傳過的表情包、紅包封面：後端只記名字和金額，這台裝置記下「哪則訊息是哪張表情、用哪個封面」，重新整理後照樣顯示
  var LOCALMAP = { stk: 'warmth.chat.stkmsg', skin: 'warmth.chat.mskinmsg' };
  function localMap(k) { try { var o = JSON.parse(localStorage.getItem(LOCALMAP[k]) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
  function localMapPut(k, id, v) {
    var o = localMap(k), keys = Object.keys(o);
    o[id] = v;
    if (keys.length > 400) keys.slice(0, keys.length - 400).forEach(function (x) { delete o[x]; });
    try { localStorage.setItem(LOCALMAP[k], JSON.stringify(o)); } catch (e) { /* 空間不夠就算了 */ }
  }
  W.localMap = localMap; W.localMapPut = localMapPut;
  function mapMsg(m) {
    var from = m.sender === 'user' ? 'me' : (m.sender === 'system' ? 'sys' : 'npc');
    var meta = m.meta || {}, text = String(m.content || ''), act = meta.action || null, out = null;
    var base = function (o) { return Object.assign({ sid: m.id, srv: true, from: from, text: '', ts: Number(m.createdAt) || Date.now() }, o); };
    switch (m.kind) {
      case 'text': out = base({ text: text }); break;
      case 'voice': {
        var vt = String(meta.transcript || text);
        out = base({ voice: { tx: vt, dur: Math.max(1, Math.min(60, Math.round(+meta.durationSec || Array.from(vt).length / 4) || 1)) } });
        break;
      }
      case 'image': {
        var pic = PIC_RE.test(text.trim()) ? text.trim() : String(meta.url || meta.image || '');
        out = pic ? base({ pic: pic, text: String(meta.caption || '') }) : base({ text: '［圖片］' + (meta.caption ? ' ' + meta.caption : '') });
        break;
      }
      case 'sticker': {
        var st = meta.sticker || {}, nm = String(st.name || meta.name || text).trim();
        if (st.url) { out = base({ type: 'stk', stkUrl: String(st.url), stkName: nm, stkMean: String(st.meaning || '') }); break; }
        // 自己傳的表情（這台裝置記得是哪一張）；內建表情用名字對；都對不到就顯示名字
        var mine = from === 'me' ? localMap('stk')[m.id] : '';
        out = base({ type: 'stk', stkId: mine || '', stkName: nm.replace(/（[^）]*）$/, ''), text: '［貼圖］' + nm.replace(/（[^）]*）$/, '') });
        break;
      }
      case 'action': {
        var ty = act && act.type;
        if (ty === 'redpacket' || ty === 'transfer') {
          var stt = String(act.status || '');
          if (from === 'npc' && stt === 'returned') { out = base({ from: 'sys', text: text, icon: ty === 'redpacket' ? 'rp' : 'tf' }); break; }
          // 轉帳一送出錢就到 TA 的錢包了（後端不會再改狀態），所以直接是「已收款」；紅包要等 TA 決定收下或退回
          out = base({ type: ty === 'redpacket' ? 'rp' : 'tf', amt: Math.max(0, Math.round(+act.amount || 0)), note: String(act.note || '') || (ty === 'redpacket' ? '恭喜發財，大吉大利' : ''),
            st: from === 'me' ? (stt === 'returned' ? 'back' : stt === 'received' || stt === 'accepted' || ty === 'transfer' ? 'got' : 'sent') : 'new' });
          var sk0 = from === 'me' ? localMap('skin')[m.id] : null;
          if (sk0 && sk0.skin) { out.skin = sk0.skin; if (sk0.mimg) out.mimg = sk0.mimg; }
        } else if (ty === 'photo') {
          out = base({ pic: String(act.url || ''), picCap: String(act.caption || ''), picGrad: Array.isArray(act.gradient) ? act.gradient.slice(0, 3) : null, text: '' });
        } else if (ty === 'poke') {
          out = base({ from: 'sys', text: text, icon: 'care' });
        } else if (ty === 'music' || ty === 'location' || ty === 'order' || ty === 'remind') {
          out = base({ card: Object.assign({}, act, { kind: ty, content: text, song: meta.song || null }) });
        } else out = base({ from: 'sys', text: text });
        break;
      }
      case 'call': case 'system': out = base({ from: 'sys', text: text }); break;
      default: return null; // thinking／tool 之類的內部訊息
    }
    if (!out) return null;
    if (!String(out.text || '').trim() && !out.pic && !out.picGrad && !out.picCap && !out.voice && !out.type && !out.card) return null;
    if (meta.quote && meta.quote.text) out.quote = String(meta.quote.text);
    return out;
  }

  // ============================================================
  // 主畫面：聊天未讀、信箱未讀、信箱小組件
  // ============================================================
  // 主畫面的「新霓地圖」：打開新霓市就直接進城市地圖（網址帶 #map）
  W.adapt('NeonCity', function (inst) {
    if (!/#map\b/.test(location.hash) || !inst || typeof inst.dockGo !== 'function') return;
    var n = 0;
    (function tryMap() {
      var s = inst.state || {};
      if (s.mapOn) return;
      if ((s.tr || s.nt || !s.dist) && n++ < 20) { setTimeout(tryMap, 250); return; }
      try { inst.dockGo('map'); } catch (e) { /* 略過 */ }
    })();
  });

  W.adapt('Home', function (inst) {
    if (!LIVE) return;
    function letters(chars) {
      return Promise.all(chars.map(function (c) {
        return W.api('/api/characters/' + encodeURIComponent(c.id) + '/letters?peek=1').then(function (v) { return { c: c, v: v }; }, function () { return null; });
      })).then(function (rows) {
        var unread = 0, latest = null, sent = null;
        rows.forEach(function (r) {
          if (!r || !r.v) return;
          unread += Number(r.v.unread) || 0;
          (r.v.letters || []).forEach(function (l) {
            if (l.from !== 'character') { if (!sent || l.createdAt > sent.l.createdAt) sent = { l: l, c: r.c }; return; }
            if (!latest || l.createdAt > latest.l.createdAt) latest = { l: l, c: r.c };
          });
        });
        var widget = null;
        if (latest) {
          var d = new Date(latest.l.createdAt), today = new Date();
          var when = d.toDateString() === today.toDateString() ? '今天' : (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日';
          widget = { t: latest.c.name + ' 寄來一封信', s: (latest.l.readAt ? '已經讀過' : '還沒拆開') + ' · ' + when };
        } else if (sent) {
          widget = { t: '寫給 ' + sent.c.name + ' 的信', s: '已寄出 · 等 TA 回信' };
        } else {
          widget = { t: '信箱還是空的', s: '寫一封信給 TA 吧' };
        }
        return { unread: unread, widget: widget };
      });
    }
    var refresh = debounce(function () {
      Promise.all([W.api('/api/conversations'), W.api('/api/characters')]).then(function (r) {
        var convs = Array.isArray(r[0]) ? r[0] : [], chars = (Array.isArray(r[1]) ? r[1] : []).filter(function (c) { return c.kind !== 'npc'; });
        var unread = convs.reduce(function (n, c) { return n + (Number(c.unread) || 0); }, 0);
        if (inst.A && inst.A.chat) inst.A.chat.badge = unread;
        return letters(chars).then(function (ml) {
          if (inst.A && inst.A.mail) inst.A.mail.badge = ml.unread;
          inst.wosMail = ml.widget;
          W.refresh();
        });
      }).catch(function (e) { console.warn('[WOS] home live data', e); });
    }, 250);
    refresh();
    W.on(function (ev) {
      if (!ev) return;
      if (ev.type === 'message' || ev.type === 'messages_removed' || ev.type === 'refresh') refresh();
    });

    // 電話 App：打給沈硯／江逾白／顧聞舟時改用 App 本體的真通話（AI 語音）；其他號碼維持原型
    var realChar = {};
    W.api('/api/characters').then(function (list) {
      (Array.isArray(list) ? list : []).forEach(function (c) { var k = SLOT[c.name]; if (k) realChar[k] = c; });
    }).catch(function () {});
    var origDial = inst.dialOut;
    if (typeof origDial === 'function') {
      inst.dialOut = function (k, num, video) {
        var ch = k && realChar[k];
        if (!ch) return origDial.call(inst, k, num, video);
        inst.setState({ contact: null });
        W.api('/api/calls', { body: { characterId: ch.id } }).then(function (r) {
          var call = r && r.call ? r.call : r;   // 後端回 { call, line }
          if (call && call.id) W.openApp('#/call/' + encodeURIComponent(call.id));
          else W.toast('對方沒有接通');
        }).catch(function (e) { W.toast(e && e.message ? e.message : '撥不出去'); });
      };
    }
  });

  // ============================================================
  // 主畫面：套用 Icon 工坊的圖示風格與導入圖片（原型模式也有效）
  // ============================================================
  W.adapt('Home', function (inst) {
    var I = window.WarmthIcons;
    if (!I) return;
    var cfg = I.load(), imgs = {}, root = W.root();
    if (!root) return;
    var css = document.createElement('style');
    css.textContent =
      '.tile.wos-cu-on{background:none!important;box-shadow:none!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;overflow:visible!important}' +
      '.tile.wos-cu-on>svg{visibility:hidden!important}' +
      '.tile.wos-cu-on::before,.tile.wos-cu-on::after{display:none!important}' +
      '.tile>img.wos-cu{position:absolute;left:-7%;top:-7%;width:114%;height:114%;pointer-events:none;-webkit-user-drag:none;user-select:none;z-index:0}' +
      '.tile>.bdg{z-index:2}' +
      '.wos-nolabel .app>span:last-child{visibility:hidden!important}';
    document.head.appendChild(css);
    var names = Object.keys(I.NAME2ID).sort(function (a, b) { return b.length - a.length; });
    function appOf(tile) {
      var box = tile.closest('[data-app]');
      if (box && I.APPS[box.getAttribute('data-app')]) return box.getAttribute('data-app');
      var host = tile.closest('.app'), label = host ? (host.getAttribute('aria-label') || '') : '';
      label = label.replace(/^把\s*/, '');
      for (var i = 0; i < names.length; i++) if (label.indexOf(names[i]) === 0) return I.NAME2ID[names[i]];
      return '';
    }
    var cache = {};
    function urlFor(id) {
      var key = id + '|' + (imgs[id] ? imgs[id].length : 0);
      if (!(key in cache)) cache[key] = I.url(id, cfg, imgs);
      return cache[key];
    }
    var busy = false;
    function apply() {
      if (busy) return;
      busy = true;
      try {
        document.documentElement.classList.toggle('wos-nolabel', !cfg.label);
        root.querySelectorAll('.tile').forEach(function (tile) {
          var id = appOf(tile);
          var img = tile.querySelector(':scope > img.wos-cu');
          var u = id ? urlFor(id) : '';
          if (!u) {
            if (img) img.remove();
            tile.classList.remove('wos-cu-on');
            return;
          }
          if (!img) {
            img = document.createElement('img');
            img.className = 'wos-cu'; img.alt = ''; img.draggable = false;
            tile.insertBefore(img, tile.firstChild);
          }
          if (img.getAttribute('data-k') !== u.length + ':' + id) { img.setAttribute('src', u); img.setAttribute('data-k', u.length + ':' + id); }
          tile.classList.add('wos-cu-on');
        });
      } finally { busy = false; }
    }
    var later = debounce(apply, 40);
    function reload() {
      cfg = I.load(); cache = {};
      I.images.all().then(function (m) { imgs = m || {}; cache = {}; apply(); });
    }
    reload();
    new MutationObserver(later).observe(root, { childList: true, subtree: true });
    I.onChange(reload);
    window.addEventListener('pageshow', reload);
  });

  // ============================================================
  // 信箱：真的慢信（讀信、寫信、燒信都寫回 App 本體；TA 的回信由後端安排）
  // ============================================================
  W.adapt('Letters', function (inst) {
    if (!LIVE) return;
    var keyOf = {}, charOf = {}, sidOf = {}, seq = 5000, firstLoad = true, known = {};
    function md(ts) { var d = new Date(ts); return (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日'; }
    function ensureWho(key, ch, i) {
      if (inst.WHO[key]) { inst.WHO[key].name = ch.name; return; }
      var tpl = inst.WHO[['yan', 'bai', 'zhou'][i % 3]], h = hashHue(ch.name);
      inst.WHO[key] = Object.assign({}, tpl, { name: ch.name, mark: lastChar(ch.name), color: hsl(h, 32, 58), ink: hsl(h, 40, 14), set: i % (inst.SETS ? inst.SETS.length : 4), place: '新霓市' });
      if (inst.REPLY && !inst.REPLY[key]) inst.REPLY[key] = inst.REPLY.yan;
    }
    function toLetter(l, key) {
      var w = inst.WHO[key] || {}, inbound = l.from === 'character';
      var o = { id: ++seq, sid: l.id, dir: inbound ? 'in' : 'out', who: key, set: w.set || 0, title: l.title || '一封信', body: String(l.body || ''), date: md(l.createdAt), ts: l.createdAt };
      if (inbound) { o.read = l.readAt != null; if (l.locked && !l.readAt) { o.locked = true; o.when = l.anniversary || '指定的日子'; o.asks = 0; } }
      else { o.sent = l.createdAt; o.eta = l.createdAt; o.state = 'delivered'; }
      sidOf[o.id] = l.id;
      return o;
    }
    function load() {
      return W.api('/api/characters').then(function (list) {
        var chars = (Array.isArray(list) ? list : []).filter(function (c) { return c.kind !== 'npc'; });
        chars.forEach(function (c, i) { var k = slotKey(c); keyOf[c.id] = k; charOf[k] = c; ensureWho(k, c, i); });
        return Promise.all(chars.map(function (c) {
          return W.api('/api/characters/' + encodeURIComponent(c.id) + '/letters?peek=1').then(function (v) { return (v && v.letters || []).map(function (l) { return toLetter(l, keyOf[c.id]); }); }, function () { return []; });
        }));
      }).then(function (groups) {
        var all = [].concat.apply([], groups).sort(function (a, b) { return b.ts - a.ts; });
        // 新寄到的信：跳出原本的「寄來一封信」提示
        if (!firstLoad) all.forEach(function (l) { if (l.dir === 'in' && !known[l.sid] && !l.read) { var w = inst.WHO[l.who]; inst.notify(w.name + ' 寄來一封信', l.who, { label: '拆開', run: function () { inst.openLetter(l.id); } }); } });
        all.forEach(function (l) { known[l.sid] = true; });
        // 第一次載入把原稿的示範信全部換掉；之後只保留這次剛寄出、還在路上的信
        var pending = firstLoad ? [] : (inst.state.letters || []).filter(function (l) { return l.dir === 'out' && !l.sid && l.state === 'transit'; });
        firstLoad = false;
        inst.setState({ letters: pending.concat(all), seq: Math.max(inst.state.seq || 0, seq + 1) });
      });
    }
    // 寫信：動畫照原稿，同時真的寄給 TA
    var origSend = inst.sendIt;
    inst.sendIt = function () {
      var s = inst.state, ch = charOf[s.to], body = String(s.draft || '').trim();
      origSend.apply(inst, arguments);
      if (!ch || !body) return;
      W.api('/api/characters/' + encodeURIComponent(ch.id) + '/letters', { body: { title: inst.titleOf(body), body: body } }).then(function (l) {
        if (l && l.id) known[l.id] = true;
      }).catch(function (e) { inst.notify('信沒有寄出：' + (e && e.message ? e.message : '連線失敗'), null, null); });
    };
    // 寄達之後不再播原稿的假回信；真的回信由後端寫好後會出現在信箱
    inst.deliver = function (l) {
      var w = inst.WHO[l.who] || {};
      inst.notify((w.name || 'TA') + ' 收到了你的信', l.who, null);
    };
    var origOpen = inst.openLetter;
    inst.openLetter = function (id) {
      var l = inst.get(id);
      origOpen.call(inst, id);
      if (l && l.dir === 'in' && !l.read && sidOf[id]) W.api('/api/letters/' + encodeURIComponent(sidOf[id]) + '/read', { body: {} }).catch(function () {});
    };
    var origBurn = inst.doBurn;
    inst.doBurn = function () {
      var s = inst.state, id = s.view === 'read' ? s.readId : s.editId;
      origBurn.apply(inst, arguments);
      if (id && sidOf[id]) W.api('/api/letters/' + encodeURIComponent(sidOf[id]), { method: 'DELETE' }).catch(function () {});
    };
    var reload = debounce(function () { load().catch(function () {}); }, 400);
    load().catch(function (e) { console.warn('[WOS] letters', e); });
    W.on(function (ev) { if (ev && ev.type === 'refresh' && (ev.scope === 'all' || /^letters:/.test(String(ev.scope || '')))) reload(); });
  });

  // ============================================================
  // 音樂：網易雲雲端播放器（外層的全域面板，換畫面不會斷）
  // ============================================================
  W.adapt('Music', function (inst) {
    var host = W.host;
    if (!host || !host.music) return;
    var root = W.root(), scroller = root && root.querySelector(':scope > .ns');
    if (!scroller) return;
    var css = document.createElement('style');
    css.textContent =
      '.wos-ncm{position:relative;margin:10px 0 2px;padding:8px 8px 8px 10px;border-radius:18px;display:flex;flex-direction:column;gap:8px}' +
      '.wos-ncm .h{display:flex;align-items:center;gap:10px}' +
      '.wos-ncm .lg{width:30px;height:30px;flex:none;border-radius:15px;display:flex;align-items:center;justify-content:center;background:radial-gradient(120% 120% at 30% 20%,#FF9AA8,#E5474F 55%,#9E1F33);box-shadow:inset 0 1px 0 rgba(255,255,255,.5),0 8px 18px -8px rgba(229,71,79,.8)}' +
      '.wos-ncm .lg.pl{animation:wosspin 6s linear infinite}@keyframes wosspin{to{transform:rotate(360deg)}}' +
      '.wos-ncm b{display:block;font-size:13.5px;letter-spacing:.02em}.wos-ncm small{display:block;margin-top:1px;font-size:11.5px;color:#AEBCDC;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '.wos-ncm .t{flex:1;min-width:0}.wos-ncm .r{display:flex;gap:6px;flex:none}' +
      '.wos-ncm button{height:32px;padding:0 13px;border-radius:16px;font-size:12.5px;font-weight:800;color:#EAF1FF;background:rgba(255,255,255,.08);box-shadow:inset 0 0 0 1px rgba(200,215,255,.18)}' +
      '.wos-ncm button.p{color:#0B0A24;background:linear-gradient(rgba(255,255,255,.3),rgba(255,255,255,0) 55%),linear-gradient(110deg,#8FB8FF,#B49CFF 55%,#FF9FCF)}';
    document.head.appendChild(css);
    var card = document.createElement('div');
    card.className = 'gls wos-ncm';
    var search = scroller.querySelector('input'), anchor = search;
    while (anchor && anchor.parentElement !== scroller) anchor = anchor.parentElement;
    scroller.insertBefore(card, anchor ? anchor.nextSibling : scroller.firstChild);
    function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    // 網易雲：卡片上直接掃碼登入（雲端各自登入；通行證只存在這個瀏覽器的 warmth.ncm.auth，與雲端播放器共用）
    var AUTH = 'warmth.ncm.auth', api = '', me = null, qrKey = '', qrS = '', qrT = 0, busy = false, msg = '';
    function getAuth() { try { return localStorage.getItem(AUTH) || ''; } catch (e) { return ''; } }
    function setAuth(v) { try { if (v) localStorage.setItem(AUTH, v); else localStorage.removeItem(AUTH); } catch (e) { /* 略過 */ } }
    function load(src) { return new Promise(function (ok) { var s = document.createElement('script'); s.src = src; s.onload = s.onerror = function () { ok(); }; document.head.appendChild(s); }); }
    var ready = Promise.all([
      window.WARMTH_NCM_PUBLIC_CONFIG ? 0 : load('../ncm_web/public-config.js'),
      window.qrcode ? 0 : load('../vendor/qrcode-generator/qrcode.js')
    ]).then(function () { api = ((window.WARMTH_NCM_PUBLIC_CONFIG || {}).apiBase || '').replace(/\/+$/, ''); });
    function call(path, q) {
      var url = api + path + (q ? '?' + Object.keys(q).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(q[k]); }).join('&') : '');
      var h = {}, a = getAuth(); if (a) h['X-NCM-Auth'] = a;
      return fetch(url, { headers: h, credentials: 'omit', cache: 'no-store' }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (d) { if (!r.ok || d.error) { var er = new Error(d.error || ('HTTP ' + r.status)); er.status = r.status; throw er; } if (a && d.authInvalid && getAuth() === a) { setAuth(''); me = null; } return d; });
      }, function () { throw new Error('連不上雲端音樂（第一次打開要等它醒來，約 30–60 秒），再按一次試試'); });
    }
    function status() {
      if (!getAuth()) { me = null; render(); return; }
      ready.then(function () { return call('/api/status'); }).then(function (st) { me = st && st.loggedIn ? st : null; render(); if (me && inst && view === 'daily' && !nres.length) setView('daily'); loadHome(); }).catch(function () { render(); });
    }
    function stopQr() { clearTimeout(qrT); qrT = 0; qrKey = ''; qrS = ''; }
    function startQr() {
      stopQr(); busy = true; msg = '取得二維碼中…（雲端第一次要等它醒來）'; render();
      ready.then(function () { return call('/api/unikey'); }).then(function (d) {
        busy = false; qrKey = d.unikey; qrS = d.s || ''; msg = '用網易雲 App「掃一掃」掃描';
        var img = '';
        try { var q = window.qrcode(0, 'M'); q.addData(d.qrurl); q.make(); img = q.createDataURL(6, 4); } catch (e) { img = ''; }
        render(img); poll(qrKey);
      }).catch(function (e) { busy = false; msg = e.status === 404 ? '雲端音樂伺服器還是舊版，暫時不能掃碼：要到 Render 把音樂伺服器部署成最新版。現在可以先按「先不登入，直接聽」。' : e.message; render(); });
    }
    function poll(key) {
      qrT = setTimeout(function () {
        if (qrKey !== key) return;
        call('/api/check', { key: key, s: qrS }).then(function (r) {
          if (qrKey !== key) return;
          var el = card.querySelector('.qst');
          if (r.code === 800) { stopQr(); msg = '二維碼過期了，按「重新取得」'; render(); return; }
          if (r.code === 803) { if (r.auth) setAuth(r.auth); stopQr(); msg = ''; status(); return; }
          if (r.code === -462 || r.code === 8821) { stopQr(); msg = '網易雲擋下了這台音樂伺服器（要求驗證），暫時不能掃碼。可以先按「先不登入，直接聽」。'; render(); return; }
          if (el) el.textContent = r.code === 802 ? (r.nickname ? r.nickname + '，' : '') + '請在手機上按「確認登入」' : r.code === 801 ? '用網易雲 App「掃一掃」掃描' : (r.message || ('登入被拒絕（code ' + r.code + '）'));
          poll(key);
        }).catch(function (e) { var el = card.querySelector('.qst'); if (el) el.textContent = e.message; poll(key); });
      }, 2000);
    }
    var lastImg = '';
    function render(img) {
      if (img !== undefined) lastImg = img;
      var st = host.music.state, s = st.song, playing = st.playing;
      var sub = me ? '已登入：' + (me.nickname || '網易雲帳號') : qrKey || busy ? '掃碼登入你的網易雲' : '掃碼登入你的網易雲 · 搜歌、播放、歌詞';
      if (s && host.music.configured) sub = (playing ? '正在播放：' : '暫停中：') + s.name + (s.artist ? ' — ' + s.artist : '');
      var btns = me
        ? '<button data-n="more" aria-expanded="' + panel + '">' + (panel ? '收起' : '我的歌單') + '</button>'
        : qrKey ? '<button data-n="cancel">取消</button>'
        : '<button class="p" data-n="qr"' + (busy ? ' disabled' : '') + '>掃碼登入</button>';
      if (!me) sub = qrKey || busy ? '用網易雲 App 掃下面的二維碼' : '登入後換成你的日推和收藏';
      card.innerHTML = '<div class="h"><span class="lg' + (playing ? ' pl' : '') + '" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18.5V6l10-2v12.5"/><circle cx="6.5" cy="18.5" r="2.5"/><circle cx="16.5" cy="16.5" r="2.5"/></svg></span>' +
        '<div class="t"><b>網易雲音樂</b><small>' + esc(sub) + '</small></div><div class="r">' + btns + '</div></div>' +
        (qrKey ? '<div class="qr">' + (lastImg ? '<img alt="網易雲登入二維碼" src="' + lastImg + '">' : '') + '<p class="qst" role="status">' + esc(msg) + '</p>' +
          '<p class="qh">二維碼就在這支手機上？長按圖片「儲存到照片」或截圖，再到網易雲 App 的「掃一掃」→ 右上角「相簿」選它。</p><button data-n="qr">重新取得</button></div>'
          : msg ? '<p class="qst" role="status">' + esc(msg) + '</p>' : '') +
        (me && inst && panel ? '<div class="ntab" role="tablist">' + [['daily', '每日推薦'], ['lists', '我的歌單'], ['search', '搜尋']].map(function (t) { var on = view === t[0] || (t[0] === 'lists' && view === 'pl'); return '<button type="button" role="tab" aria-selected="' + on + '" class="' + (on ? 'on' : '') + '" data-v="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>' +
          (view === 'search' ? '<form class="ns2" role="search"><input type="search" enterkeyhint="search" placeholder="搜網易雲的歌，點了就播、也能一起聽" value="' + esc(nq) + '" aria-label="搜網易雲的歌"><button class="p" type="submit">搜尋</button></form>' : '') +
          (view === 'pl' ? '<div class="nph"><button type="button" data-v="lists">‹ 歌單</button><b>' + esc(plTitle) + '</b><small>' + (plTotal ? plTotal + ' 首' : '') + '</small></div>' : '') +
          (view === 'lists' && lists.length ? '<div class="nl">' + lists.map(function (l, i) {
            return '<button type="button" class="ni npl" data-p="' + i + '">' + (l.cover ? '<img alt="" loading="lazy" src="' + esc(l.cover + '?param=96y96') + '">' : '<span class="nc0"></span>') + '<span><b>' + esc(l.liked ? '我喜歡的音樂' : l.name) + '</b><small>' + esc((l.count || 0) + ' 首' + (l.mine ? '' : ' · 收藏的歌單')) + '</small></span></button>';
          }).join('') + '</div>' : '') +
          (nmsg ? '<p class="qst">' + esc(nmsg) + '</p>' : '') +
          (nres.length && view !== 'lists' ? '<div class="nl">' + nres.map(function (r, i) {
            var on = nowId() === -r.id;
            return '<button type="button" class="ni' + (on ? ' on' : '') + (r.noCopyright ? ' nc' : '') + '" data-i="' + i + '"><b>' + esc(r.name) + '</b><small>' + esc((r.artists || []).join(' / ')) + (r.album ? ' · ' + esc(r.album) : '') + (r.noCopyright ? ' · 暫時無法播放' : '') + '</small></button>';
          }).join('') + '</div>' : '') +
          '<div class="r"><button data-n="logout">登出網易雲</button></div>' : '');
    }
    card.addEventListener('click', function (e) {
      var tv = e.target.closest('[data-v]');
      if (tv) { setView(tv.getAttribute('data-v')); return; }
      var pp = e.target.closest('.npl[data-p]');
      if (pp) { openList(lists[+pp.getAttribute('data-p')]); return; }
      var it = e.target.closest('.ni[data-i]');
      if (it) { playNcm(+it.getAttribute('data-i')); return; }
      var b = e.target.closest('button[data-n]');
      if (!b) return;
      var n = b.getAttribute('data-n');
      if (n === 'qr') startQr();
      else if (n === 'cancel') { stopQr(); msg = ''; render(); }
      else if (n === 'more') { panel = !panel; render(); }
      else if (n === 'logout') { setAuth(''); me = null; msg = '已登出'; lists = []; if (inst) { inst.ncmDaily = null; inst.ncmLiked = null; inst.ncmSimi = null; inst.setState({ ncmV: Date.now() }); } render(); }
      else if (n === 'cloud') { if (host.music.cloud) host.music.cloud(); }
    });
    card.addEventListener('submit', function (e) {
      e.preventDefault();
      var inp = card.querySelector('.ns2 input'); nq = inp ? inp.value.trim() : '';
      if (!nq) return;
      try { inp.blur(); } catch (er) { /* 略過 */ }
      nmsg = '搜尋中…'; render();
      call('/api/search', { q: nq, limit: 20 }).then(function (d) { nres = (d && d.songs) || []; nmsg = nres.length ? '' : '找不到這首'; render(); })
        .catch(function (er) { nmsg = er.message; render(); });
    });

    // ---------- 網易雲的歌放進這個播放器：真的聲音、歌詞、封面，也能開「一起聽」 ----------
    // 網易雲的歌用負數 id 加進 inst.SONGS，播放、佇列、一起聽房間都照原本的流程；背後的 <audio> 讓進度跟真的聲音同步
    var panel = false, view = 'daily', lists = [], plTitle = '', plTotal = 0, viewSeq = 0;
    function setView(v) {
      view = v; nmsg = ''; var my = ++viewSeq;
      if (v === 'search') { nres = []; render(); return; }
      if (v === 'daily') { nres = []; nmsg = '載入每日推薦…'; render();
        call('/api/daily').then(function (d) { if (my !== viewSeq) return; nres = d.songs || []; nmsg = nres.length ? '' : '今天沒有推薦'; render(); }).catch(function (er) { if (my !== viewSeq) return; nmsg = er.message; render(); }); return; }
      if (v === 'lists') { nres = []; nmsg = lists.length ? '' : '載入歌單…'; render();
        call('/api/playlists').then(function (d) { if (my !== viewSeq) return; lists = d.lists || []; nmsg = lists.length ? '' : '還沒有歌單'; render(); }).catch(function (er) { if (my !== viewSeq) return; nmsg = er.message; render(); }); }
    }
    function openList(l) {
      if (!l) return;
      view = 'pl'; plTitle = l.liked ? '我喜歡的音樂' : l.name; plTotal = l.count || 0; nres = []; nmsg = '載入歌單裡的歌…'; var my = ++viewSeq; render();
      call('/api/playlist', { id: l.id, limit: 200 }).then(function (d) { if (my !== viewSeq) return; nres = d.songs || []; plTotal = d.total || plTotal; nmsg = nres.length ? (d.total > nres.length ? '先列出前 ' + nres.length + ' 首' : '') : '這個歌單是空的'; render(); })
        .catch(function (er) { if (my !== viewSeq) return; nmsg = er.message; render(); });
    }
    // 登入後：「音樂」主畫面的歌換成網易雲的——CD 牆＝我喜歡的音樂，為你推薦／第一首＝每日推薦，上面的搜尋框也搜網易雲
    var homeFor = '';
    function loadHome() {
      if (!inst || !me || homeFor === getAuth()) return;
      homeFor = getAuth();
      var bump = function () { inst.setState({ ncmV: Date.now() }); };
      call('/api/daily').then(function (d) { var ok = (d.songs || []); ok.forEach(addSong); inst.ncmDaily = ok.map(function (r) { return -Number(r.id); }); bump(); }).catch(function () { homeFor = ''; });
      call('/api/playlists').then(function (d) {
        lists = d.lists || [];
        var lk = lists.filter(function (l) { return l.liked; })[0] || lists[0];
        if (!lk) return;
        return call('/api/playlist', { id: lk.id, limit: 100 }).then(function (p) { var ok = (p.songs || []); ok.forEach(addSong); inst.ncmLiked = ok.map(function (r) { return -Number(r.id); }); bump(); });
      }).catch(function () { /* 歌單拿不到：CD 牆維持原本的歌 */ });
    }
    // 遊戲內建的歌只是擺設、放不了：在餘溫裡一律拿掉，只放網易雲的歌（沒登入＝熱歌榜，登入＝自己的歌）
    if (inst && !inst.ncmOnly) {
      inst.ncmOnly = true;
      inst.SONGS = inst.SONGS.filter(function (x) { return x.id < 0; });
      inst.HOT = ['周杰倫', '陳奕迅', '告白氣球', 'YOASOBI', '鄧紫棋', '晴天'];
      inst.setState({ queue: [], recent: [], liked: {}, deck: 0 });
      ready.then(function () { return call('/api/chart', { limit: 100 }); }).then(function (d) {
        var ok = (d.songs || []).filter(function (r) { return !r.noCopyright; }).slice(0, 40);
        ok.forEach(addSong); inst.ncmChart = ok.map(function (r) { return -Number(r.id); }); inst.setState({ ncmV: Date.now() });
      }).catch(function () { /* 伺服器沒開：主畫面顯示載入中 */ });
    }
    if (inst && inst.pushSearch && !inst._ncmSearch) {
      inst._ncmSearch = true;
      var ops = inst.pushSearch.bind(inst);
      inst.pushSearch = function (q) {
        var r0 = ops(q), kw = String(q || '').trim();
        if (me && kw) call('/api/search', { q: kw, limit: 30 }).then(function (d) { (d.songs || []).forEach(addSong); inst.setState({ ncmV: Date.now() }); }).catch(function () { /* 略過 */ });
        return r0;
      };
    }
    var nq = '', nres = [], nmsg = '', AU = new Audio(), auFor = 0, loadingFor = 0, expPos = null,
      urlAt = 0, seekTo = 0, stallSince = 0, fixes = 0, fixFor = 0;   // 卡住自救：播放地址約二十分鐘過期、網路斷一下都會讓 <audio> 停住不動
    // 給 music-3d.js（立體專輯、動態歌詞）：雲端呼叫、真正在播的 <audio>、它目前載的是哪一首
    if (inst) inst._ncm = { call: call, au: AU, src: function () { return auFor; } };
    AU.preload = 'auto';
    function nowId() { return inst && inst.state ? inst.state.cur : null; }
    function hue(n) { var h = (Math.abs(n) * 2654435761) % 360; return h; }
    function hsl(h, l) { var a = .55 * Math.min(l, 1 - l), f = function (k) { var x = (k + h / 30) % 12; var c = l - a * Math.max(-1, Math.min(x - 3, 9 - x, 1)); return Math.round(c * 255).toString(16).padStart(2, '0'); }; return '#' + f(0) + f(8) + f(4); }
    function addSong(r) {
      var id = -Number(r.id), so = inst.song(id);
      if (so) return id;
      var h = hue(r.id);
      inst.SONGS.push({ id: id, t: r.name || '（未命名）', a: (r.artists && r.artists.length) ? r.artists : ['網易雲'], al: r.album || '網易雲音樂',
        d: Math.max(1, Math.round((r.duration || 0) / 1000)) || 240, c: [hsl(h, .28), hsl((h + 40) % 360, .68)], py: '', alias: [],
        ncm: Number(r.id), pic: r.cover || '', nc: !!r.noCopyright, lr: [[0, '♪']] });
      return id;
    }
    function silent() {   // 一小段無聲 WAV：在使用者點擊的當下先讓這個 <audio> 開始播放，iPhone 之後才允許自動換歌
      var n = 800, b = new Uint8Array(44 + n), v = new DataView(b.buffer), w = function (o, t) { for (var i = 0; i < t.length; i++) b[o + i] = t.charCodeAt(i); };
      w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
      v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true);
      for (var i = 44; i < b.length; i++) b[i] = 128;
      var s2 = ''; for (var j = 0; j < b.length; j++) s2 += String.fromCharCode(b[j]);
      return 'data:audio/wav;base64,' + btoa(s2);
    }
    var SILENT = silent();
    function unlock() { try { if (!auFor) { AU.src = SILENT; var p = AU.play(); if (p && p.catch) p.catch(function () {}); } } catch (e) { /* 略過 */ } }
    function playNcm(i) {
      var r = nres[i];
      if (!r || !inst) return;
      if (r.noCopyright) { W.toast('這首在網易雲暫時無法播放（版權或地區限制）'); return; }
      unlock();
      var ids = nres.filter(function (x) { return !x.noCopyright; }).map(addSong);
      inst.play(-Number(r.id), ids);
      render();
    }
    function parseLrc(t) {
      var out = [];
      String(t || '').split('\n').forEach(function (line) {
        var m, re = /\[(\d+):(\d+(?:\.\d+)?)\]/g, times = [], txt = line.replace(re, '').trim();
        while ((m = re.exec(line))) times.push(+m[1] * 60 + +m[2]);
        if (txt) times.forEach(function (tt) { out.push([Math.round(tt * 100) / 100, txt]); });
      });
      out.sort(function (a, b) { return a[0] - b[0]; });
      return out.length ? out : [[0, '♪ 純音樂或沒有歌詞']];
    }
    var simiFor = 0;
    if (inst) {
      inst.ncmLoadSimi = function () {   // 點歌「你可能喜歡」：和正在播（沒有就用日推第一首）相似的歌
        var so = inst.song(inst.state.cur), base = so && so.ncm ? so.ncm : 0;
        if (!base && inst.ncmDaily && inst.ncmDaily.length) { var d0 = inst.song(inst.ncmDaily[0]); base = d0 && d0.ncm; }
        if (!base || base === simiFor) return;
        simiFor = base;
        call('/api/simi', { id: base }).then(function (d) {
          if (simiFor !== base) return;
          inst.ncmSimi = (d.songs || []).filter(function (x) { return !x.noCopyright && x.id !== base; }).map(addSong);
          inst.setState({ ncmV: Date.now() });
        }).catch(function () { simiFor = 0; });
      };
      inst.ncmFind = function (q) {   // 點歌搜尋：直接問網易雲，結果加進曲庫讓本機搜尋找得到
        var kw = String(q || '').trim(); if (!kw) return;
        call('/api/search', { q: kw, limit: 30 }).then(function (d) { (d.songs || []).forEach(addSong); inst.setState({ ncmV: Date.now() }); }).catch(function () { /* 略過 */ });
      };
    }
    function loadSong(so, at) {
      loadingFor = so.ncm; stallSince = 0;
      if (inst.state.together || inst.state.sheet === 'pick') setTimeout(inst.ncmLoadSimi, 0);
      call('/api/playurl', { id: so.ncm }).then(function (d) {
        if (loadingFor !== so.ncm) return;
        loadingFor = 0;
        if (!d || !d.url) {
          so.nc = true;
          W.toast(d && d.message ? d.message : '這首暫時無法播放');
          if (inst.state.cur === so.id) inst.setState({ playing: false });
          return;
        }
        auFor = so.ncm; urlAt = Date.now(); seekTo = at || 0; expPos = at || 0; AU.src = d.url;
        if (!seekTo) { try { AU.currentTime = 0; } catch (e) { /* 略過 */ } }
        if (inst.state.cur === so.id && inst.state.playing) tryPlay();
        if (d.freeTrial && !at) W.toast('這首只有試聽片段（需要 VIP）');
      }).catch(function (e) { if (loadingFor === so.ncm) loadingFor = 0; W.toast(e.message); if (inst.state.cur === so.id) inst.setState({ playing: false }); });
      if (!so.lrLoaded) {
        so.lrLoaded = true;
        call('/api/lyric', { id: so.ncm }).then(function (d) { so.lr = parseLrc(d && d.lrc); so.lrRaw = d || null; inst.setState({}); }).catch(function () { so.lrLoaded = false; });
      }
    }
    function tryPlay() {
      var p = AU.play();
      if (p && p.catch) p.catch(function (e) {
        if (e && e.name === 'NotAllowedError') { inst.setState({ playing: false }); W.toast('按一下播放鍵開始'); }
      });
    }
    function recover(so, why) {   // 重新拿一次播放地址，從剛剛的位置接著播
      if (fixFor !== so.ncm) { fixFor = so.ncm; fixes = 0; }
      if (++fixes > 3) { fixes = 0; W.toast('這首一直卡住，先換下一首'); inst.onEnd(); return; }
      var at = Math.max(0, inst.state.pos - 1);
      auFor = 0; try { AU.pause(); } catch (e) { /* 略過 */ }
      if (fixes > 1) W.toast('網路有點慢，重新接上中…');
      loadSong(so, at);
    }
    AU.addEventListener('error', function () {
      var so = inst && inst.song(inst.state.cur);
      if (so && so.ncm && so.ncm === auFor && AU.src && AU.src.indexOf('data:') !== 0) recover(so, 'error');
    });
    AU.addEventListener('loadedmetadata', function () {
      if (seekTo) { try { AU.currentTime = seekTo; } catch (e) { /* 略過 */ } seekTo = 0; }
      var so = inst && inst.song(-auFor);
      if (so && isFinite(AU.duration) && AU.duration > 1) { so.d = Math.round(AU.duration); }
    });
    AU.addEventListener('ended', function () { var so = inst && inst.song(inst.state.cur); if (so && so.ncm === auFor) inst.onEnd(); });
    if (inst && typeof inst.step === 'function') {
      var oc = inst.cover.bind(inst);
      inst.cover = function (so) { var b2 = oc(so); return so && so.pic ? 'center / cover no-repeat url("' + String(so.pic).replace(/["\\()]/g, '') + '?param=300y300"), ' + b2 : b2; };
      // 一起聽的投票用目前歌曲 id 當亂數種子；網易雲的歌是負數 id，負數取餘數會選到不存在的歌 → 種子改用正數、再濾掉無效的
      var onv = inst.newVote.bind(inst);
      inst.newVote = function (room, cur) {
        var v = onv(room, typeof cur === 'number' && cur < 0 ? (-cur) % 9973 : cur);
        v.cands = v.cands.filter(function (id, i, arr) { return id !== cur && inst.song(id) && arr.indexOf(id) === i; });
        if (!v.cands.length) { var alt = inst.SONGS.filter(function (x) { return !x.nc && x.id !== cur; }).slice(0, 3).map(function (x) { return x.id; }); v.cands = alt; }
        return v;
      };
      var origStep = inst.step.bind(inst);
      inst.step = function () {
        var st = inst.state, so = inst.song(st.cur);
        if (!so || !so.ncm) { if (!AU.paused && auFor) AU.pause(); expPos = null; return origStep(); }
        if (auFor !== so.ncm) { if (loadingFor !== so.ncm) { AU.pause(); loadSong(so); } return; }   // 還在取播放地址：進度先停著
        if (!st.playing || st.seeking) { if (!AU.paused) AU.pause(); expPos = st.pos; stallSince = 0; return origStep(); }
        if (AU.paused && Date.now() - urlAt > 15 * 60 * 1000) { recover(so, 'expired'); return; }   // 暫停太久，地址過期了：先換新的再播
        if (expPos !== null && Math.abs(st.pos - expPos) > 1.2) { try { AU.currentTime = st.pos; } catch (e) { /* 略過 */ } }   // 使用者拖了進度條
        if (AU.paused && !AU.ended) tryPlay();
        if (AU.readyState < 3 || AU.paused) {   // 緩衝中：不往前走；卡超過 8 秒就重新接
          expPos = st.pos;
          if (AU.ended) return;
          if (!stallSince) stallSince = Date.now(); else if (Date.now() - stallSince > 8000) recover(so, 'stall');
          return;
        }
        stallSince = 0;
        var cur = AU.currentTime;
        st.pos = Math.max(0, cur - 0.25);   // 讓原本的 step 把進度設成真的播放位置（一起聽房間的計時、TA 說話照原本的邏輯）
        origStep();
        expPos = cur;
      };
      window.addEventListener('pagehide', function () { try { AU.pause(); } catch (e) { /* 略過 */ } });
    }
    css.textContent += '.wos-ncm .ntab{display:flex;gap:6px}.wos-ncm .ntab button{flex:1;height:34px;padding:0 8px;font-size:13px}.wos-ncm .ntab button.on{color:#0B0A24;background:linear-gradient(110deg,#8FB8FF,#B49CFF 55%,#FF9FCF)}' +
      '.wos-ncm .nph{display:flex;align-items:center;gap:10px}.wos-ncm .nph button{flex:none;height:30px;padding:0 12px;font-size:12.5px}.wos-ncm .nph b{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.wos-ncm .nph small{margin:0}' +
      '.wos-ncm .npl{display:flex;align-items:center;gap:10px}.wos-ncm .npl img,.wos-ncm .npl .nc0{width:42px;height:42px;flex:none;border-radius:10px;object-fit:cover;background:linear-gradient(150deg,#3B4A86,#8C6FD8)}.wos-ncm .npl>span{min-width:0;flex:1}' +
      '.wos-ncm .ns2{display:flex;gap:8px}.wos-ncm .ns2 input{flex:1;min-width:0;height:38px;padding:0 14px;border:0;border-radius:19px;font:inherit;font-size:14px;color:#EAF1FF;background:rgba(0,0,0,.28);box-shadow:inset 0 0 0 1px rgba(200,215,255,.16)}' +
      '.wos-ncm .nl{display:flex;flex-direction:column;gap:6px;max-height:340px;overflow:auto;-webkit-overflow-scrolling:touch}' +
      '.wos-ncm .ni{display:block;width:100%;height:auto;min-height:48px;padding:8px 12px;text-align:left;border-radius:14px;background:rgba(255,255,255,.06)}' +
      '.wos-ncm .ni b{font-size:14px}.wos-ncm .ni small{margin-top:2px}.wos-ncm .ni.on{box-shadow:inset 0 0 0 1.5px #B49CFF;background:rgba(180,156,255,.14)}.wos-ncm .ni.nc{opacity:.5}';
    css.textContent += '.wos-ncm .qr{display:flex;flex-direction:column;align-items:center;gap:8px;padding:6px 0 2px}' +
      '.wos-ncm .qr img{width:200px;height:200px;border-radius:16px;background:#fff;image-rendering:pixelated;-webkit-touch-callout:default}' +
      '.wos-ncm .qst{margin:0;font-size:13px;color:#EAF1FF;text-align:center}.wos-ncm .qh{margin:0;font-size:12px;line-height:1.5;color:#AEBCDC;text-align:center}' +
      '.wos-ncm button[disabled]{opacity:.55}';
    render();
    status();
    var off = host.music.on(function () { render(); });
    window.addEventListener('storage', function (e) { if (e.key === AUTH) status(); });   // 在播放器裡登入／登出也同步
    window.addEventListener('pagehide', function () { off && off(); });
  });

  // ============================================================
  // 設定：WARMTH OS 區塊（介面工作室、網易雲、動效）＋把系統項目接到 App 本體
  // ============================================================
  var CHEV = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#7889B0" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"></path></svg>';
  function row(id, title, sub, grad, d) {
    return '<button class="row" data-wos="' + id + '"><span class="tile" style="background:linear-gradient(135deg,' + grad[0] + ',' + grad[1] + ')"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"></path></svg></span><span style="flex:1;min-width:0"><span class="rt">' + title + '</span><span class="rs">' + sub + '</span></span>' + CHEV + '</button>';
  }
  W.adapt('Settings', function (inst) {
    var root = W.root(), sc = root && (root.querySelector('#stmain') || root.querySelector('.ns'));
    if (!sc) return;
    var host = W.host;
    var secs = Array.prototype.filter.call(sc.children, function (e) { return e.classList.contains('sec'); });
    var before = secs.filter(function (e) { return /系統/.test(e.textContent); })[0] || null;
    var head = document.createElement('div');
    head.className = 'sec';
    head.innerHTML = '<i></i>WARMTH OS<em>INTERFACE</em><b></b>';
    var box = document.createElement('div');
    box.className = 'gc';
    box.style.cssText = 'border-radius:24px;overflow:hidden';
    var inst0 = false; try { inst0 = !!(host && host.installed); } catch (er) { inst0 = false; }
    box.innerHTML =
      row('install', '加入主畫面', inst0 ? '已經從主畫面打開 · 全螢幕，也收得到通知' : '從主畫面打開是全螢幕、沒有網址列，TA 的通知也收得到', ['#C9B8FF', '#6F8BFF'], 'M5 3.5h14v17H5zM12 8.5v7M8.5 12h7') + '<div class="dv"></div>' +
      row('studio', '鍵盤・組件・Icon', '都在上面的介面工作室：快速美化最後幾個分頁', ['#FFB3D9', '#B49CFF'], 'M3.5 7h17v10.5h-17zM7 10.4h.01M10.3 10.4h.01M13.7 10.4h.01M17 10.4h.01M7 14h10') + '<div class="dv"></div>' +
      row('frames', '頭像框工坊', '530 多款頭像框、貼紙、材質與動態特效，做好可以戴在聊天和朋友圈', ['#F6E2B8', '#C99A5B'], 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM12 1.5v2M4.6 4.6l1.4 1.4M19.4 4.6L18 6') + '<div class="dv"></div>' +
      row('pet', '桌寵小屋', '孵出棉花兔、夜影貓、水晶龍，用陪伴值養大、分支進化，牠們會跟著你在做的事換動作', ['#FFD1E5', '#B49CFF'], 'M12 3.5c-3.6 0-6.5 5-6.5 9.2A6.5 6.5 0 0 0 12 19.5a6.5 6.5 0 0 0 6.5-6.8c0-4.2-2.9-9.2-6.5-9.2zM9.5 12.5h.01M14.5 12.5h.01M10.5 15.2c.8.6 2.2.6 3 0') + '<div class="dv"></div>' +
      row('music', '網易雲播放器', host && host.music && host.music.configured ? '已連接 · 一起聽' : '雲端一鍵部署、和 TA 一起聽', ['#FF9AA8', '#E5474F'], 'M9 18.5V6l10-2v12.5M9 18.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 16.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z') + '<div class="dv"></div>' +
      row('fx', '動效、靈動島與開場', '靈動島要顯示什麼、開場主題（手機桌布與圖示跟著換）、開場長度（只影響這台裝置）', ['#8FE3FF', '#4F7BFF'], 'M12 3l1.8 4.6L18.5 9l-4.7 1.4L12 15l-1.8-4.6L5.5 9l4.7-1.4zM18 15l.9 2.1L21 18l-2.1.9L18 21l-.9-2.1L15 18l2.1-.9z');
    sc.insertBefore(head, before);
    sc.insertBefore(box, before);
    sc.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('button.row');
      if (!b || !sc.contains(b)) return;
      var id = b.getAttribute('data-wos');
      if (id === 'studio') { try { sessionStorage.setItem('wos.studio.reveal', '1'); } catch (er) {} W.go('Studio', b); return; }
      if (id === 'frames') { W.go('Frames.html', b); return; }
      if (id === 'install') { if (host && host.installGuide) host.installGuide(); else W.toast('請從 WARMTH OS 主畫面打開完整 App'); return; }
      if (id === 'pet') { W.go('Pet.html', b); return; }
      if (id === 'music') { if (host && host.music) { if (!host.music.configured && host.music.cloud) host.music.cloud(); else host.music.setup(); } else W.toast('請從 WARMTH OS 主畫面打開完整 App'); return; }
      if (id === 'fx') { var isl = null; try { isl = window.top.WarmthIsland; } catch (er) { isl = null; } if (isl) isl.settings(); else W.toast('請從 WARMTH OS 主畫面打開完整 App'); return; }
      if (!W.live) return;
      var t = (b.querySelector('.rt') || {}).textContent || '';
      if (/^備份到檔案/.test(t)) { e.preventDefault(); e.stopPropagation(); backup(); return; }
      if (/^從備份還原/.test(t)) { e.preventDefault(); e.stopPropagation(); restore(); return; }
      if (/^AI 與語音/.test(t)) { e.preventDefault(); e.stopPropagation(); W.go('AI.html', b); return; }
      var map = [[/^外部服務/, '#/me/mcp'], [/^連線診斷/, '#/me/diagnostics']];
      for (var i = 0; i < map.length; i++) {
        if (map[i][0].test(t)) { e.preventDefault(); e.stopPropagation(); W.openApp(map[i][1]); return; }
      }
    }, true);

    // 「AI 與語音」那一列的說明：換成真的預設服務與聲音設定（原型顯示的是本機假資料）
    if (W.live && inst && typeof inst.renderVals === 'function') {
      var aiRow = null;
      var origVals = inst.renderVals;
      inst.renderVals = function () {
        var v = origVals.apply(this, arguments);
        if (aiRow) { v.prov = Object.assign({}, v.prov, { row: aiRow.row }); v.ai = Object.assign({}, v.ai, { voiceTxt: aiRow.voice }); }
        return v;
      };
      var refreshAi = function () {
        Promise.all([W.api('/api/providers'), W.api('/api/settings/voice').catch(function () { return null; })]).then(function (r) {
          var list = (r[0] && r[0].providers) || [], d = null;
          list.forEach(function (p) { if (p.id === r[0].defaultId) d = p; });
          var vo = r[1], cloned = vo && ((vo.elevenlabsKey && vo.elevenlabsKey !== '') || (vo.fishKey && vo.fishKey !== '') || (vo.env && (vo.env.elevenlabs || vo.env.fish)));
          aiRow = { row: d ? (d.name || 'AI') + ' · ' + (d.model || '') : '還沒有設定 AI', voice: cloned ? '：可克隆' : '：瀏覽器內建' };
          inst.setState({});
        }).catch(function () {});
      };
      refreshAi();
      window.addEventListener('pageshow', refreshAi);
      window.addEventListener('storage', function (e) { if (e.key === 'warmth.ai.rev') refreshAi(); });
      document.addEventListener('visibilitychange', function () { if (!document.hidden) refreshAi(); });
    }

    // 備份、還原、清除：原型是假的進度條，這裡改成真的資料
    function local() { try { return window.top.__yuwenLocal || null; } catch (er) { return null; } }
    function backup() {
      var L = local();
      if (L && L.backup) { try { L.backup(); } catch (er) { W.toast('備份沒有成功：' + (er && er.message || '請再試一次')); } return; }
      var win = null;
      try { win = window.top.open('/api/export', '_blank'); } catch (er) { win = null; }
      if (!win) W.toast('瀏覽器擋住了新分頁：請允許彈出視窗後再試一次');
    }
    function restore() {
      var L = local();
      if (L && L.restore) { try { L.restore(); } catch (er) { W.toast('還原沒有成功：' + (er && er.message || '請再試一次')); } return; }
      W.toast('伺服器版的資料存在伺服器上，不需要從檔案還原');
    }
    if (inst && typeof inst.clearAll === 'function' && W.live) {
      inst.clearAll = function () {
        inst.setState({ hold: false });
        W.toast('正在清除全部資料…');
        var L = local();
        var go = L && L.reset ? Promise.resolve().then(function () { return L.reset(); }) : W.api('/api/data?confirm=' + encodeURIComponent('清除'), { method: 'DELETE' });
        go.then(function () {
          var top = window.top;
          try {
            var ks = [];
            for (var i = 0; i < top.localStorage.length; i++) { var k = top.localStorage.key(i); if (k && /^(warmth\.|wos[._]|anima\.|yuwen\.onboarding)/.test(k)) ks.push(k); }
            ks.forEach(function (k) { top.localStorage.removeItem(k); });
          } catch (er) {}
          try { top.indexedDB.deleteDatabase('anima'); } catch (er) {}
          setTimeout(function () { top.location.reload(); }, 300);
        }).catch(function (er) { W.toast('沒有清除成功：' + (er && er.message || '請再試一次')); });
      };
    }
  });

  // 主畫面：開場主題的桌布（warmth.wallpaper 的 id 是 dream:主題）上不疊星星和光暈，看起來就是開場的那個畫面
  // 手機跟著開場主題時（html.wos-dskin）：時間、日期、App 名稱、Dock、預設樣式的小組件都換成開場的字體與玻璃
  W.adapt('Home', function (inst) {
    if (!inst || typeof inst.wallVals !== 'function') return;
    var orig = inst.wallVals;
    function dreamWall() { try { var w = JSON.parse(localStorage.getItem('warmth.wallpaper') || 'null'); return !!(w && typeof w.id === 'string' && w.id.indexOf('dream:') === 0); } catch (e) { return false; } }
    inst.wallVals = function () { var o = orig.apply(inst, arguments); if (o && dreamWall()) { o.starOp = 0; o.orbOp = 0; } return o; };
    var css = document.createElement('style');
    css.id = 'wos-dream-home';
    css.textContent = [
      // 時間：細的襯線數字、由白漸到主題的銀與微光（開場桌面的時鐘）；日期：寬字距的細字
      'html.wos-dskin .wos-fit .tm{font-family:var(--d-latin)!important;font-weight:300!important;font-size:92px!important;letter-spacing:.01em!important;background:linear-gradient(180deg,#FFFFFF 0%,rgb(var(--d-silver)) 52%,rgb(var(--d-glow)) 100%)!important;-webkit-background-clip:text!important;background-clip:text!important;color:transparent!important;filter:drop-shadow(0 6px 26px rgba(var(--d-night),.6))}',
      'html.wos-dskin .wos-fit .dl{font:400 13px/18px var(--d-sans)!important;letter-spacing:.3em!important;color:rgba(var(--d-silver),.84)!important;text-shadow:0 1px 12px rgba(var(--d-night),.9)}',
      // App 名稱與 Dock
      'html.wos-dskin .wos-fit .app{font-family:var(--d-sans);font-weight:400;letter-spacing:.08em;color:rgb(var(--d-crystal));text-shadow:0 1px 10px rgba(var(--d-night),.95),0 0 2px rgba(var(--d-night),.6)}',
      'html.wos-dskin .wos-fit .gw{background:linear-gradient(160deg,rgba(var(--d-silk),.26),rgba(var(--d-abyss),.52))!important;-webkit-backdrop-filter:blur(22px) saturate(160%)!important;backdrop-filter:blur(22px) saturate(160%)!important;box-shadow:inset 0 1px 0 rgba(var(--d-crystal),.24),inset 0 0 0 1px rgba(var(--d-glow),.14),0 26px 50px -22px rgba(var(--d-night),.95),0 0 60px -30px rgba(var(--d-azure),.6)!important}',
      // 編輯、資料庫等按鈕的玻璃
      'html.wos-dskin .wos-fit .gls{background:linear-gradient(160deg,rgba(var(--d-silk),.3),rgba(var(--d-abyss),.6))!important;box-shadow:inset 0 1px 0 rgba(var(--d-crystal),.2),inset 0 0 0 1px rgba(var(--d-glow),.14),0 14px 34px -14px rgba(var(--d-night),.8)!important;color:rgb(var(--d-crystal))}'
    ].join('\n');
    document.head.appendChild(css);
    // 小組件：沒有自己換過樣式的（預設玻璃），換成開場桌面小組件的玻璃、字體與顏色
    if (typeof inst.wBox === 'function') {
      var oBox = inst.wBox;
      inst.wBox = function (st) {
        var D = W.dream;
        if (!D || !D.on() || !st || (st.sk && st.sk !== 'glass')) return oBox.apply(inst, arguments);
        var C = D.pal(), A = function (k, a) { return 'rgba(' + C[k] + ',' + a + ')'; };
        var f = "'WarmthSans', -apple-system, 'PingFang TC', 'Noto Sans TC', sans-serif";
        return { dark: true, box: '--wr: ' + st.r + 'px; --wi: rgb(' + C.crystal + '); --ws: ' + A('silver', 0.72) + '; --wa: rgb(' + C.azure + '); --wl: ' + A('azglow', 0.16) + '; --wf: ' + f + '; --wts: 0 1px 10px ' + A('night', 0.6) +
          '; background: radial-gradient(120% 100% at 20% 0%, ' + A('silver', 0.12) + ', transparent 60%), linear-gradient(160deg, ' + A('sapphire', 0.24) + ', ' + A('azdeep', 0.48) + ' 55%, ' + A('abyss', 0.66) + ')' +
          '; box-shadow: inset 0 1px 0 ' + A('crystal', 0.22) + ', inset 0 0 0 1px ' + A('azglow', 0.14) + ', 0 20px 40px -24px ' + A('night', 0.95) +
          '; backdrop-filter: blur(18px) saturate(150%); -webkit-backdrop-filter: blur(18px) saturate(150%); outline: none; outline-offset: -7px' };
      };
    }
    window.addEventListener('storage', function (e) { if (e.key === 'warmth.intro.settings' || e.key === 'warmth.dream.ui') { if (W.refresh) W.refresh(); } });
    if (W.refresh) W.refresh();
  });

  // 手機的動態桌布（外殼的 <html> 有 wos-livewall）：開場的場景留在主畫面後面繼續動——
  // 主畫面的底與靜態桌布淡掉（亮度、暗度設定照用），點桌布空白處（不是圖示、小組件、Dock、按鈕）的觸控同時轉給場景：
  // 點一下起漣漪、拖曳一路細波、按住一圈圈擴散；主畫面原本的滑動換頁、長按編輯照常
  W.adapt('Home', function () {
    var O = W.host, PH = null;
    try { PH = O && window.parent.document.documentElement; } catch (e) { PH = null; }
    if (!PH) return;
    var H = document.documentElement;
    var IMG = '.wos-fit.hroot > div[aria-hidden="true"][style*="inset: -30px"]';
    var css = document.createElement('style');
    css.id = 'wos-livewall';
    css.textContent = [
      IMG + '{transition:opacity .9s ease}',
      'html.wos-livewall{color-scheme:light}',
      'html.wos-livewall,html.wos-livewall body{background:transparent!important}',
      'html.wos-livewall .wos-fit.hroot{background:transparent!important}',
      'html.wos-livewall ' + IMG + '{opacity:0!important}',
      'html.wos-livewall-wait.wos-live-poster ' + IMG + '{background-image:var(--wos-live-poster)!important}'
    ].join('\n');
    document.head.appendChild(css);
    function sync() {
      ['wos-livewall', 'wos-livewall-wait'].forEach(function (k) { var on = PH.classList.contains(k); if (H.classList.contains(k) !== on) H.classList.toggle(k, on); });
    }
    sync();
    new MutationObserver(sync).observe(PH, { attributes: true, attributeFilter: ['class'] });
    // 這幾個主題的靜態桌布是開場穿越結束的那一格（信、薔薇、聖誕樹特寫），和場景平常的樣子不一樣：
    // 場景載入中先放平常那一格（dream-wall/主題-live.webp，先載好才換），淡進動態時才接得起來
    var LIVE_POSTER = { christmas: 1, valentine: 1, gothic: 1 }, posterTh = null;
    function poster() {
      var th = W.dream && W.dream.theme ? W.dream.theme() : '';
      if (th === posterTh) return;
      posterTh = th;
      H.classList.remove('wos-live-poster');
      if (!LIVE_POSTER[th]) return;
      var url = 'dream-wall/' + th + '-live.webp', im = new Image();
      im.onload = function () { if (posterTh !== th) return; H.style.setProperty('--wos-live-poster', 'url("' + url + '")'); H.classList.add('wos-live-poster'); };
      im.src = url;
    }
    poster();
    window.addEventListener('storage', function (e) { if (e.key === 'warmth.intro.settings') poster(); });

    var SKIP = 'a,button,input,textarea,select,label,[role="button"],[contenteditable],.app,.tile,.wgt,.wid,.gw,.gls';
    var mine = new Set();
    function send(type, e) {
      var f = null;
      try { f = window.frameElement && window.frameElement.getBoundingClientRect(); } catch (er) { f = null; }
      try { if (O.wallTouch) O.wallTouch(type, e.clientX + (f ? f.left : 0), e.clientY + (f ? f.top : 0), e.pointerId); } catch (er) {}
    }
    document.addEventListener('pointerdown', function (e) {
      if (!H.classList.contains('wos-livewall') || e.button > 0) return;
      var t = e.target, hm = document.getElementById('hmroot');
      if (!t || !t.closest || !hm || !hm.contains(t) || t.closest(SKIP)) return;
      mine.add(e.pointerId);
      send('down', e);
    }, true);
    document.addEventListener('pointermove', function (e) { if (mine.has(e.pointerId)) send('move', e); }, true);
    ['pointerup', 'pointercancel'].forEach(function (n) {
      document.addEventListener(n, function (e) { if (!mine.has(e.pointerId)) return; mine.delete(e.pointerId); send(n === 'pointerup' ? 'up' : 'cancel', e); }, true);
    });
  });

  // 主畫面以一般視窗開啟、網址帶 ?app=phone 時直接進電話（舊版夢境 Dock 的「電話」；現在的「手機」直接開主畫面）
  W.adapt('Home', function (inst) {
    if (!/[?&]app=phone\b/.test(location.search) || !inst || typeof inst.setState !== 'function') return;
    setTimeout(function () { inst.setState({ phone: true, missed: 0 }); }, 150);
  });

  // 介面工作室的「圖示」分頁：放一張通往 Icon 工坊的卡片
  // 淺色桌布（例如介面工作室的「餘溫原色」）：主畫面小組件的玻璃字改成深色，才看得清楚
  W.adapt('Home', function (inst) {
    var st = document.createElement('style');
    st.textContent = 'html.wos-lightwall .wos-fit .wgt.sk-glass{--wi:#2B2A33!important;--ws:rgba(43,42,51,.64)!important;--wl:rgba(43,42,51,.14)!important;--wa:#6D5BD0!important}';
    document.head.appendChild(st);
    function sync() { var w = inst.state && inst.state.wall; document.documentElement.classList.toggle('wos-lightwall', !!(w && w.light)); }
    sync();
    setInterval(sync, 700);
  });

  // ============================================================
  // 介面工作室：套用時把主題真的送到主畫面桌布、聊天室與全部畫面的字體；
  // 鍵盤、組件、Icon 工坊都從這裡進去（主畫面不再各放一個）
  // ============================================================
  var SKIN_KEY = 'warmth.os.skin';
  function fontHref(f) { return f && f.g ? 'https://fonts.googleapis.com/css2?family=' + encodeURIComponent(f.g).replace(/%20/g, '+') + '&display=swap' : ''; }
  W.adapt('Studio', function (inst) {
    var root = W.root();
    if (!root) return;
    function saveSkin() {
      var t = inst.state.tok, T = inst.T(), g = { chat: t.chat, bubble: t.bubble, own: false };
      var base = inst.chatBase(g, T), bc = inst.bubbleCss(g.bubble, base);
      var fUI = inst.fontById ? inst.fontById(t.font) : null, fCh = inst.fontById ? inst.fontById(t.chatFont || t.font) : null;
      var cr = t.bubble.tail === 'corner' ? 5 : t.bubble.tail === 'sharp' ? Math.min(bc.bR, 6) : Math.max(4, Math.round(bc.bR * 0.38));
      var wall = String(T.wall || '');
      if (wall.length > 150000) wall = T.bg;   // 太大的照片桌布不重複存
      var skin = {
        v: 1, at: Date.now(), tpl: t.tpl, name: (inst.tplOf(t.tpl) || {}).n || '',
        ui: { font: fUI && fUI.id !== 'sys' ? inst.fontOf(t.font).ff : '', href: fontHref(fUI), fscale: t.fscale || 1 },
        chat: {
          active: true, wall: String(base.wall || '').length > 150000 ? base.b0 : base.wall, dark: !!base.dark,
          surf: base.surf, bf: base.bf, tx: base.tx, muted: base.muted, ac: base.ac,
          send: 'linear-gradient(135deg, ' + base.ac + ', ' + inst.mix(base.ac, '#FFFFFF', 0.2) + ')', sendInk: inst.inkOn(base.ac),
          font: fCh && fCh.id !== 'sys' ? base.font : '', href: fontHref(fCh), fscale: t.fscale || 1,
          r: bc.bR, cr: cr, thBg: bc.thBg, thInk: bc.thInk, thSh: bc.thSh, thOl: bc.thOl, miBg: bc.miBg, miInk: bc.miInk, miSh: bc.miSh, miOl: bc.miOl, bBf: bc.bBf
        }
      };
      try { localStorage.setItem(SKIN_KEY, JSON.stringify(skin)); } catch (e) {}
      // 主畫面桌布
      if (wall) { try { localStorage.setItem('warmth.wallpaper', JSON.stringify({ v: 2, id: 'studio:' + t.tpl, bg: wall, light: !T.wallDark && (t.wDim || 0) < 30, blur: t.wBlur || 0, dim: t.wDim || 0, orb: false })); } catch (e) {} }
    }
    var origApply = inst.apply;
    inst.apply = function () {
      var r = origApply.apply(inst, arguments);
      try { saveSkin(); } catch (e) { console.warn('[WOS] 套用到聊天室失敗', e); }
      return r;
    };
    W.refresh();

    // 快速美化的分頁列後面加上：鍵盤、組件、Icon 工坊（各自是完整的編輯器，打開後按返回回到這裡）
    var GO = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 16L16 8M9 8h7v7"/></svg>';
    var EXTRA = [['Keyboard', '鍵盤', 'M3.5 7h17v10.5h-17zM7 10.4h.01M10.3 10.4h.01M13.7 10.4h.01M17 10.4h.01M7 14h10'],
                 ['Components', '組件', 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM16.5 13.5v6M13.5 16.5h6'],
                 ['IconStudio.html', 'Icon 工坊', 'M5.5 5.5h8a5 5 0 0 1 5 5v8h-8a5 5 0 0 1-5-5zM17.5 2.8l.8 1.9 1.9.8-1.9.8-.8 1.9-.8-1.9-1.9-.8 1.9-.8z']];
    function tabRow() {
      var b = Array.prototype.filter.call(root.querySelectorAll('button'), function (x) { return (x.textContent || '').trim() === '配色'; })[0];
      return b ? b.parentElement : null;
    }
    var add = debounce(function () {
      var row = tabRow();
      var quick = !!row && Array.prototype.some.call(row.children, function (x) { return (x.textContent || '').trim() === '聊天室'; });
      if (row && quick && !row.querySelector('.wos-xtab')) {
        var ref = row.querySelector('button:not(.wos-xtab)');
        EXTRA.forEach(function (x) {
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = (ref ? ref.className + ' ' : '') + 'wos-xtab';
          btn.setAttribute('aria-label', '打開' + x[1] + '編輯器');
          btn.style.cssText = (ref ? ref.getAttribute('style') || '' : '') + ';display:inline-flex;align-items:center;gap:5px;white-space:nowrap;flex:none;color:#DCE6FF;background:linear-gradient(110deg,rgba(255,159,207,.16),rgba(157,140,255,.16));box-shadow:inset 0 0 0 1px rgba(220,210,255,.22)';
          btn.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + x[2] + '"/></svg><span>' + x[1] + '</span>' + GO;
          btn.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); W.go(x[0], btn); });
          row.appendChild(btn);
        });
        // 從設定的「鍵盤・組件・Icon」進來：把分頁列捲到最後，讓這三個看得到
        var rv = false;
        try { rv = sessionStorage.getItem('wos.studio.reveal') === '1'; sessionStorage.removeItem('wos.studio.reveal'); } catch (er) { rv = false; }
        if (rv) setTimeout(function () {
          try { row.scrollTo({ left: row.scrollWidth, behavior: 'smooth' }); } catch (er) { row.scrollLeft = row.scrollWidth; }
          Array.prototype.forEach.call(row.querySelectorAll('.wos-xtab'), function (x, i) {
            if (x.animate) x.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.08)' }, { transform: 'scale(1)' }], { duration: 520, delay: 380 + i * 90, easing: 'cubic-bezier(.3,1.5,.5,1)' });
          });
        }, 450);
      }
      // 「圖示」分頁裡的 Icon 工坊入口卡
      if (!root.querySelector('.wos-iconlink')) {
        var hd = Array.prototype.filter.call(root.querySelectorAll('div'), function (e) { return e.children.length <= 3 && /^圖示風格/.test((e.textContent || '').trim()); })[0];
        if (hd && hd.parentElement) {
          var a = document.createElement('a');
          a.className = 'gls wos-iconlink';
          a.href = 'IconStudio.html';
          a.style.cssText = 'display:flex;align-items:center;gap:12px;margin:4px 0 14px;padding:12px 14px;border-radius:20px;color:#EAF1FF;text-decoration:none';
          a.innerHTML = '<span style="width:40px;height:40px;border-radius:14px;flex:none;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,#FFB3D9,#B49CFF);color:#1B1035"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 5.5h8a5 5 0 0 1 5 5v8h-8a5 5 0 0 1-5-5zM17.5 2.8l.8 1.9 1.9.8-1.9.8-.8 1.9-.8-1.9-1.9-.8 1.9-.8z"/></svg></span><span style="flex:1;min-width:0"><b style="display:block;font-size:14px">Icon 工坊</b><small style="display:block;font-size:11.5px;color:#AEBCDC">主畫面真正用的圖示：17 種畫法、每個 App 可導入自己的圖片</small></span>' + CHEV;
          hd.parentElement.insertBefore(a, hd);
        }
      }
    }, 60);
    new MutationObserver(add).observe(root, { childList: true, subtree: true });
    add();
  });

  // ============================================================
  // 聊天室外觀：跟著介面工作室「套用」的主題（氣泡、背景、字體、字級）
  // 在聊天室自己的「外觀」裡改了任何東西，就改用聊天室自己的設定（最後動手的為準）
  // ============================================================
  function readSkin() { try { var o = JSON.parse(localStorage.getItem(SKIN_KEY) || 'null'); return o && o.v === 1 ? o : null; } catch (e) { return null; } }
  function loadFont(href) {
    if (!href || document.querySelector('link[data-wos-font="' + href + '"]')) return;
    var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; l.setAttribute('data-wos-font', href); document.head.appendChild(l);
  }
  function rgbaOf(hex, a) {
    var m = /#([0-9a-f]{6})/i.exec(String(hex || ''));
    if (!m) return 'rgba(255,255,255,' + a + ')';
    var n = parseInt(m[1], 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  W.adapt('Main', function (inst) {
    var t0 = Date.now(), style = null;
    var oTheme = inst.lookTheme, oShape = inst.shapeOf, oWall = inst.wallVals, oSet = inst.lookSet;
    function cur() { var k = readSkin(); return k && k.chat && k.chat.active ? k.chat : null; }
    // 消息列表本身是設計稿寫死的星夜配色：主題啟用時，用 CSS 變數把背景、玻璃卡片和文字顏色換掉
    var RULES = [
      'html.wos-skin .wos-fit{background:var(--sk-wall)!important;color:var(--sk-tx)!important}',
      'html.wos-skin .wos-fit .gls,html.wos-skin .wos-fit .gc,html.wos-skin .wos-fit .gbtn{background:var(--sk-surf)!important;box-shadow:var(--sk-surfsh)!important;-webkit-backdrop-filter:var(--sk-bf)!important;backdrop-filter:var(--sk-bf)!important;color:var(--sk-tx)!important}',
      'html.wos-skin .wos-fit .gt{background:linear-gradient(120deg,var(--sk-tx) 20%,var(--sk-ac))!important;-webkit-background-clip:text!important;background-clip:text!important}',
      'html.wos-skin .wos-fit .kick{color:var(--sk-muted)!important}',
      'html.wos-skin .wos-fit [style*="color: rgb(140, 155, 194)"],html.wos-skin .wos-fit [style*="color: rgb(174, 188, 220)"],html.wos-skin .wos-fit [style*="color: rgb(120, 137, 176)"]{color:var(--sk-muted)!important}',
      'html.wos-skin .wos-fit [style*="color: rgb(220, 228, 255)"],html.wos-skin .wos-fit [style*="color: rgb(234, 241, 255)"]{color:var(--sk-tx)!important}',
      'html.wos-skin .wos-fit [style*="color: rgb(159, 202, 255)"]{color:var(--sk-ac)!important}',
      'html.wos-skin .wos-fit [style*="box-shadow: rgb(11, 20, 51) 0px 0px 0px 2.5px"]{box-shadow:0 0 0 2.5px var(--sk-b0)!important}',
      'html.wos-skin .wos-fit .tw,html.wos-skin .wos-fit svg[width="390"][height="844"]{display:none!important}'
    ].join('\n');
    function paintFont() {
      var c = cur(), H = document.documentElement;
      if (!style) { style = document.createElement('style'); style.id = 'wos-chatskin'; document.head.appendChild(style); }
      if (!c) { style.textContent = ''; H.classList.remove('wos-skin'); return; }
      if (c.font) loadFont(c.href);
      var v = { '--sk-wall': c.wall, '--sk-tx': c.tx, '--sk-muted': c.muted, '--sk-ac': c.ac, '--sk-surf': c.surf, '--sk-surfsh': c.dark ? 'inset 0 0 0 1px rgba(255,255,255,.1), 0 12px 26px -14px rgba(0,0,0,.6)' : '0 1px 2px rgba(0,0,0,.05), 0 10px 22px -12px rgba(0,0,0,.18)', '--sk-bf': c.bf || 'none', '--sk-b0': c.dark ? '#0B1433' : '#FFFFFF' };
      Object.keys(v).forEach(function (k) { H.style.setProperty(k, v[k]); });
      H.classList.add('wos-skin');
      style.textContent = RULES + (c.font ? '\n.wos-fit{font-family:' + c.font + ' !important}' : '');
    }
    inst.lookTheme = function (base, who, shapeK, cx) {
      var t = oTheme.apply(inst, arguments), c = cx ? null : cur();
      if (!c) return t;
      t.text = c.tx; t.muted = c.muted;
      t.theirs = c.thBg; t.theirsText = c.thInk; t.theirsSh = c.thSh || 'none'; t.theirsBd = c.thOl && c.thOl !== 'none' ? c.thOl : '0';
      t.mine = c.miBg; t.mineText = c.miInk; t.mineSh = c.miSh || 'none'; t.mineBd = c.miOl && c.miOl !== 'none' ? c.miOl : '0';
      t.mineTail = inst.colorTok(c.miBg); t.theirsTail = inst.colorTok(c.thBg);
      t.sendBg = c.send; t.sendInk = c.sendInk; t.sendSh = '0 8px 18px -10px ' + rgbaOf(c.ac, 0.8);
      t.bar = c.surf; t.bf = c.bBf || 'none'; t.starOp = 0;
      t.line = rgbaOf(c.tx, 0.16); t.chip = rgbaOf(c.tx, 0.08);
      var fs = Math.round(15 * (c.fscale || 1)); t.fs = fs; t.lh = Math.round(fs * 1.5);
      return t;
    };
    inst.shapeOf = function (k) {
      var sh = oShape.apply(inst, arguments), c = k ? null : cur();
      return c ? [sh[0], sh[1], c.r, c.cr, ''] : sh;
    };
    inst.wallVals = function (who, cx) {
      var v = oWall.apply(inst, arguments), c = cx ? null : cur();
      if (!c || !c.wall) return v;
      return { on: true, bg: c.wall, blur: 0, sc: 1, op: 1, dim: 0, dimC: c.dark ? '#050916' : '#FFFFFF', tone: c.dark ? 'dark' : 'light' };
    };
    inst.lookSet = function () {
      // 使用者在聊天室裡自己改外觀：之後以聊天室的設定為準
      if (Date.now() - t0 > 1500) {
        var k = readSkin();
        if (k && k.chat && k.chat.active) { k.chat.active = false; try { localStorage.setItem(SKIN_KEY, JSON.stringify(k)); } catch (e) {} paintFont(); }
      }
      return oSet.apply(inst, arguments);
    };
    paintFont();
    W.refresh();
    window.addEventListener('storage', function (e) { if (e.key === SKIN_KEY) { paintFont(); W.refresh(); } });
  });

  // ============================================================
  // 聊天底部：消息／發現／我。發現＝朋友圈與其他入口；我＝個人頁（頭像、ID、錢包、表情、外觀、設定）
  // ============================================================
  W.adapt('Main', function (inst) {
    var root = W.root(), nav = root && root.querySelector('.wos-chatnav');
    if (!nav) return;
    var layer = nav.parentElement;
    layer.classList.add('wos-iblayer');
    var st = document.createElement('style');
    st.textContent = [
      '.wos-chatnav [data-wos-tab]{color:#8C9BC2;background:transparent;box-shadow:none;transition:background .3s,color .3s,box-shadow .3s}',
      '.wos-chatnav [data-wos-tab].on{color:#8FC0FF;background:rgba(111,180,255,.16);box-shadow:inset 0 0 0 1px rgba(111,180,255,.22)}',
      'html.wos-skin .wos-chatnav [data-wos-tab]{color:var(--sk-muted)}',
      'html.wos-skin .wos-chatnav [data-wos-tab].on{color:var(--sk-ac);background:color-mix(in srgb,var(--sk-ac) 15%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--sk-ac) 30%,transparent)}',
      '.wos-iblayer{isolation:isolate}',
      '.wos-iblayer > .wos-chatnav{z-index:4}',
      '.wos-iblayer > .wos-chatnav + div[aria-hidden]{z-index:5}',
      '.wos-pane{position:absolute;inset:0;z-index:3;opacity:0;visibility:hidden;transform:translateY(10px);transition:opacity .26s ease,transform .38s cubic-bezier(.2,.9,.2,1),visibility 0s .26s}',
      '.wos-pane.on{opacity:1;visibility:visible;transform:none;transition:opacity .26s ease,transform .38s cubic-bezier(.2,.9,.2,1),visibility 0s}',
      'html.wos-skin .wos-pane{background:var(--sk-wall)!important}',
      '.wos-paneon > button.pbtn[aria-label="新增"]{opacity:0;pointer-events:none;transform:scale(.8);transition:opacity .2s,transform .2s}',
      '.wos-rows{margin-top:14px;border-radius:24px;overflow:hidden;padding:4px 0}',
      '.wos-row{display:flex;align-items:center;gap:13px;width:100%;padding:11px 16px;box-sizing:border-box;text-align:left;color:inherit;text-decoration:none;background:none;border:0;font:inherit;cursor:pointer}',
      '.wos-row + .wos-row{box-shadow:inset 0 1px 0 rgba(190,215,255,.1)}',
      'html.wos-skin .wos-row + .wos-row{box-shadow:inset 0 1px 0 color-mix(in srgb,var(--sk-tx) 10%,transparent)}',
      '.wos-row .ic{width:38px;height:38px;flex:none;border-radius:13px;display:flex;align-items:center;justify-content:center;color:#fff}',
      '.wos-row .tx{flex:1;min-width:0}',
      '.wos-row b{display:block;font-size:15.5px;font-weight:700}',
      '.wos-row small{display:block;margin-top:2px;font-size:12px;opacity:.62;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.wos-row .ch{flex:none;opacity:.45}',
      '.wos-mecard{display:flex;align-items:center;gap:16px;margin-top:18px;padding:18px;border-radius:26px;color:inherit;text-decoration:none}',
      '.wos-mecard .av{width:72px;height:72px;flex:none;border-radius:22px;background:linear-gradient(135deg,#FFB3D9,#B49CFF);background-size:cover;background-position:center;display:flex;align-items:center;justify-content:center;font-size:28px;font-weight:800;color:#2A1446;box-shadow:0 10px 24px -12px rgba(0,0,0,.6)}',
      '.wos-mecard b{display:block;font-size:21px;font-weight:800;line-height:1.3}',
      '.wos-mecard small{display:block;margin-top:4px;font-size:13px;opacity:.65}'
    ].join('\n');
    document.head.appendChild(st);

    var CH = '<svg class="ch" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
    var BACK = '<a href="Home.dc.html" aria-label="回主畫面" class="gls tap" style="width:42px;height:42px;border-radius:21px;display:flex;align-items:center;justify-content:center;color:inherit"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg></a>';
    function ic(bg, d) { return '<span class="ic" style="background:' + bg + '"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg></span>'; }
    function row(o) {
      var inner = ic(o.bg, o.d) + '<span class="tx"><b>' + o.n + '</b>' + (o.s ? '<small>' + o.s + '</small>' : '') + '</span>' + CH;
      return o.href ? '<a class="wos-row" href="' + o.href + '">' + inner + '</a>' : '<button type="button" class="wos-row" data-act="' + o.act + '">' + inner + '</button>';
    }
    function head(t, k) { return '<div style="display:flex;align-items:center;justify-content:space-between">' + BACK + '</div><h1 class="gt" style="margin:16px 0 0;font-size:32px;line-height:38px;letter-spacing:.1em">' + t + '</h1><div class="kick" style="margin-top:8px;letter-spacing:.34em">' + k + '</div>'; }
    var AP = 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM12 3l4.5 7.8M21 12h-9M16.5 19.8L12 12M7.5 19.8L12 12M3 12h9M7.5 4.2L12 12';
    function discoverHtml() {
      return head('發現', 'FIND // DISCOVER') +
        '<div class="gc wos-rows">' + row({ n: '朋友圈', s: '看看大家今天在做什麼', href: 'Moments.dc.html', bg: 'conic-gradient(from 20deg,#FF8FA3,#FFC36B,#7ED957,#4FC3F7,#B49CFF,#FF8FA3)', d: AP }) + '</div>' +
        '<div class="gc wos-rows">' +
          row({ n: 'ANGEL TALK', s: '論壇與匿名樹洞', href: 'Forum.dc.html', bg: 'linear-gradient(135deg,#FF9FCF,#9D8CFF)', d: 'M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z' }) +
          row({ n: '心情日曆', s: '每天的心情與日常', href: 'Mood.dc.html', bg: 'linear-gradient(135deg,#FFD36B,#FF9F68)', d: 'M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5' }) +
        '</div>' +
        '<div class="gc wos-rows">' +
          row({ n: '一起聽', s: '網易雲播放器', act: 'music', bg: 'linear-gradient(135deg,#FF9AA8,#E5474F)', d: 'M9 18.5V6l10-2v12.5M9 18.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 16.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z' }) +
          row({ n: '新霓市', s: '城市、工作與居民', href: 'NeonCity.dc.html', bg: 'linear-gradient(135deg,#7CF5FF,#FF6FD8)', d: 'M3 20h18M5 20V10h4v10M9 20V5h5v15M14 20v-8h5v8' }) +
          row({ n: '次元小窩', s: '自介卡、谷子、同好、OC', href: 'Anima.html', bg: 'linear-gradient(135deg,#8FD6B0,#F5B8C8)', d: 'M4 11.2 12 4.8l8 6.4V20H4zM12 17.4l-2.5-2.4a1.6 1.6 0 0 1 2.5-2 1.6 1.6 0 0 1 2.5 2z' }) +
          row({ n: dreamVapor() ? '蒸汽夢境' : '深藍夢境', s: dreamVapor() ? '薰衣草蒸汽波開場與動態桌面（可設成主畫面）' : '月光湖面開場與動態桌面（可設成主畫面）', href: 'Abyss.html', bg: 'linear-gradient(135deg,#73B8FF,#0B1A4A)', d: 'M15.5 4.5A8 8 0 1 0 19.5 16a6.5 6.5 0 0 1-4-11.5zM3 19.5c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0' }) +
        '</div>';
    }
    function meHtml(u) {
      var av = u.av ? ' style="background-image:url(\'' + u.av.replace(/'/g, '%27') + '\')"' : '';
      return head('我', 'ME // PROFILE') +
        '<a class="gc wos-mecard" href="Me.dc.html"><span class="av"' + av + '>' + (u.av ? '' : esc(u.ini)) + '</span><span style="flex:1;min-width:0"><b>' + esc(u.name) + '</b><small>WARMTH ID：' + esc(u.id) + '</small><small>' + (u.about ? esc(u.about) : '點這裡編輯個人資料') + '</small></span>' + CH + '</a>' +
        '<div class="gc wos-rows">' + row({ n: '虹幣錢包', s: u.coins != null ? u.coins.toLocaleString('zh-TW') + ' 虹幣' : '紅包、轉帳與紀錄', href: 'Wallet.dc.html', bg: 'linear-gradient(135deg,#7ED957,#2FBF71)', d: 'M4 7h16v12H4zM4 7l2-3h12l2 3M16 13h.01' }) + '</div>' +
        '<div class="gc wos-rows">' +
          row({ n: '朋友圈', s: '我的動態', href: 'Moments.dc.html', bg: 'conic-gradient(from 20deg,#FF8FA3,#FFC36B,#7ED957,#4FC3F7,#B49CFF,#FF8FA3)', d: AP }) +
          row({ n: '相簿', href: 'Photos.dc.html', bg: 'linear-gradient(135deg,#6FB4FF,#9D8CFF)', d: 'M4.5 5.5h15v13h-15zM8.5 10a1.5 1.5 0 1 0 0-.01M19.5 15l-4.5-4.5-7.5 8' }) +
          row({ n: '表情', s: '收藏、上傳與管理', act: 'stickers', bg: 'linear-gradient(135deg,#FFD36B,#FFB13F)', d: 'M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17zM9 10h.01M15 10h.01M8.5 14a4 4 0 0 0 7 0' }) +
          row({ n: '信箱', s: '慢信', href: 'Letters.dc.html', bg: 'linear-gradient(135deg,#9FC7FF,#5B7CFA)', d: 'M3 5.5h18v13H3zM3 6l9 7 9-7' }) +
        '</div>' +
        '<div class="gc wos-rows">' +
          row({ n: '聊天室外觀', s: '氣泡、背景、字級', act: 'look', bg: 'linear-gradient(135deg,#B49CFF,#FF9FCF)', d: 'M4 12a8 7 0 1 1 3.5 5.8L4 19l1-3.6A6.8 6.8 0 0 1 4 12z' }) +
          row({ n: '介面工作室', s: '主題、字體、鍵盤、組件、Icon', href: 'Studio.dc.html', bg: 'linear-gradient(135deg,#8FB8FF,#B49CFF)', d: 'M12 3.5a8.5 8.5 0 0 0 0 17c1.4 0 2-1 1.5-2-.6-1.2.2-2.5 1.6-2.5H17a3.5 3.5 0 0 0 3.5-3.5c0-5-3.8-9-8.5-9z' }) +
          row({ n: '設定', href: 'Settings.dc.html', bg: 'linear-gradient(135deg,#9FB0D6,#5B6C99)', d: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 13.5l1.6 1.2-2 3.4-1.9-.7a7.6 7.6 0 0 1-2 1.2L14.8 21h-4l-.3-2a7.6 7.6 0 0 1-2-1.2l-1.9.7-2-3.4 1.6-1.2a7.4 7.4 0 0 1 0-2.4L4.6 10.3l2-3.4 1.9.7a7.6 7.6 0 0 1 2-1.2l.3-2h4l.3 2a7.6 7.6 0 0 1 2 1.2l1.9-.7 2 3.4-1.6 1.2a7.4 7.4 0 0 1 0 2.4z' }) +
        '</div>';
    }
    function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function pane(k) {
      var el = document.createElement('div');
      el.className = 'wos-pane';
      el.setAttribute('data-pane', k);
      el.setAttribute('role', 'region');
      el.setAttribute('aria-label', k === 'me' ? '我' : '發現');
      try { var cs = getComputedStyle(root); el.style.background = cs.backgroundImage !== 'none' ? cs.backgroundImage : cs.backgroundColor; } catch (e) {}
      el.innerHTML = '<div class="ns" style="position:absolute;inset:0;overflow-y:auto;padding:14px 18px 120px;box-sizing:border-box"></div>';
      layer.insertBefore(el, nav);
      return el;
    }
    var panes = { discover: pane('discover'), me: pane('me') };
    panes.discover.firstChild.innerHTML = discoverHtml();
    function user() {
      var u = { name: '我', id: '—', ini: '我', av: (inst.imgs && inst.imgs.meav) || '', about: '', coins: null };
      try { var se = JSON.parse(localStorage.getItem('yowen_session') || 'null'); if (se) { u.name = se.nick || u.name; u.id = se.id || se.login || u.id; } } catch (e) {}
      try { var c = localStorage.getItem('warmth.coins'); if (c != null) u.coins = Math.max(0, Math.round(+c || 0)); } catch (e) {}
      u.ini = Array.from(u.name)[0] || '我';
      return u;
    }
    function paintMe() {
      var u = user();
      panes.me.firstChild.innerHTML = meHtml(u);
      if (W.live) W.api('/api/bootstrap').then(function (d) {
        var x = d && d.user; if (!x) return;
        var nm = x.nickname || x.name;
        if (nm) u.name = nm, u.ini = Array.from(nm)[0];
        if (x.about) u.about = x.about;
        if (!u.av && typeof x.avatar === 'string' && /^(https?:|data:image|\/)/.test(x.avatar)) u.av = x.avatar;
        panes.me.firstChild.innerHTML = meHtml(u);
      }, function () {});
    }
    var cur = 'inbox';
    function setTab(k) {
      cur = k;
      Array.prototype.forEach.call(nav.querySelectorAll('[data-wos-tab]'), function (b) {
        var on = b.getAttribute('data-wos-tab') === k;
        b.classList.toggle('on', on);
        if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
      });
      if (k === 'me') paintMe();
      Object.keys(panes).forEach(function (p) { panes[p].classList.toggle('on', p === k); });
      layer.classList.toggle('wos-paneon', k !== 'inbox');
    }
    nav.addEventListener('click', function (e) {
      var b = e.target.closest('[data-wos-tab]');
      if (!b) return;
      e.preventDefault();
      setTab(b.getAttribute('data-wos-tab'));
    });
    layer.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('.wos-pane [data-act]');
      if (!b) return;
      var a = b.getAttribute('data-act');
      if (a === 'music') { var h = W.host; if (h && h.music) { if (h.music.configured) h.music.open(); else h.music.setup(); } else W.toast('從 WARMTH OS 打開才能使用播放器'); }
      else if (a === 'stickers') inst.setState({ sheet: '', stkMgr: true });
      else if (a === 'look') inst.setState({ sheet: '', lkOn: true, lkScope: 'all' });
    });
    setTab('inbox');
  });

  // ============================================================
  // 聊天（消息列表＋聊天室）：真角色、真對話、送出給 AI、即時回覆
  // ============================================================
  W.adapt('Main', function (inst) {
    if (!LIVE) return;
    var TPL = ['yan', 'bai', 'zhou'];
    var convOf = {}, charOf = {}, keyOfConv = {}, seenSid = {};
    var seq = 100000;

    function palette(name) {
      var h = hashHue(name);
      return { bg: hsl(h, 32, 58), ink: hsl(h, 40, 14), av: [hsl(h, 32, 58), hsl((h + 24) % 360, 30, 52), hsl((h + 340) % 360, 28, 62), hsl((h + 12) % 360, 24, 48)] };
    }

    /** 為設計稿沒有的角色開一個新位置：複製範本角色的所有表格，再換上名字與顏色 */
    function ensureSlot(key, ch, i) {
      var tpl = TPL[i % TPL.length];
      if (!inst.CH[key]) {
        Object.keys(inst).forEach(function (prop) {
          if (prop === 'state' || prop === 'props') return;
          var v = inst[prop];
          if (v && typeof v === 'object' && !Array.isArray(v) && v.yan !== undefined && v.bai !== undefined && v.zhou !== undefined && v[key] === undefined) {
            try { v[key] = JSON.parse(JSON.stringify(v[tpl])); } catch (e) { v[key] = v[tpl]; }
          }
        });
        var C = inst.CH[key], p = palette(ch.name);
        C.name = ch.name; C.mark = lastChar(ch.name); C.bg = p.bg; C.ink = p.ink; C.av = p.av;
        C.nicks = [ch.name]; C.status = '在線'; C.chip = ''; C.deco = ''; C.dot = '#5FE0B0';
        var sig = ch.data && (ch.data.signature || ch.data.tagline || ch.data.occupation);
        C.sigs = [sig ? String(sig).slice(0, 24) : '在新霓市'];
      } else if (inst.CH[key].name !== ch.name) {
        inst.CH[key].name = ch.name;
      }
    }

    function stateWith(keys) {
      var s = inst.state, add = function (obj, k, v) { var o = Object.assign({}, obj); if (o[k] === undefined) o[k] = v; return o; };
      var patch = { npc: s.npc, threads: s.threads, unread: s.unread, aff: s.aff, alog: s.alog, listens: s.listens, today: s.today };
      keys.forEach(function (k) {
        patch.npc = add(patch.npc, k, { av: 0, hist: [0], nick: 0, sig: 0 });
        patch.aff = add(patch.aff, k, 0);
        patch.alog = add(patch.alog, k, []);
        patch.listens = add(patch.listens, k, 0);
        patch.today = add(patch.today, k, 0);
      });
      return patch;
    }

    function orderKeys() {
      var ks = Object.keys(convOf);
      ks.sort(function (a, b) {
        var ta = lastTs(a), tb = lastTs(b);
        return tb - ta;
      });
      inst.ORDER = ks;
    }
    function lastTs(k) {
      var th = (inst.state.threads || {})[k] || [];
      var last = th[th.length - 1];
      return last ? last.ts : (convOf[k] && convOf[k].lastMessageAt) || 0;
    }

    function withIds(list) {
      return list.map(function (m) { seenSid[m.sid] = true; return Object.assign({ id: ++seq }, m); });
    }

    function loadThread(key) {
      var conv = convOf[key];
      if (!conv) return Promise.resolve();
      return W.api('/api/conversations/' + encodeURIComponent(conv.id) + '/messages?limit=60').then(function (rows) {
        var list = withIds((Array.isArray(rows) ? rows : []).map(mapMsg).filter(Boolean));
        var th = Object.assign({}, inst.state.threads); th[key] = list;
        inst.setState({ threads: th, seq: Math.max(inst.state.seq || 0, seq + 1) });
      });
    }

    function load() {
      return Promise.all([W.api('/api/characters'), W.api('/api/conversations')]).then(function (r) {
        var chars = Array.isArray(r[0]) ? r[0] : [], convs = Array.isArray(r[1]) ? r[1] : [];
        var byId = {}; chars.forEach(function (c) { byId[c.id] = c; });
        var keys = [], unread = {}, i = 0;
        convs.forEach(function (c) {
          if (c.type !== 'direct' || !c.members || c.members.length !== 1) return;
          var ch = byId[c.members[0]];
          if (!ch) return;
          var key = slotKey(ch);
          if (convOf[key] && convOf[key].id !== c.id) return;
          ensureSlot(key, ch, i++);
          convOf[key] = c; charOf[key] = ch; keyOfConv[c.id] = key;
          keys.push(key);
          unread[key] = Number(c.unread) || 0;
        });
        var patch = stateWith(keys);
        patch.unread = Object.assign({}, patch.unread, unread);
        // 原型裡的假對話先清掉，等真的訊息載入
        var th = {}; keys.forEach(function (k) { th[k] = []; }); patch.threads = th;
        if (keys.indexOf(inst.state.who) < 0 && keys.length) patch.who = keys[0];
        inst.setState(patch);
        return Promise.all(keys.map(loadThread)).then(function () { orderKeys(); W.refresh(); });
      });
    }

    // 送出：寫進真對話，回覆交給後端的 AI（不再用原型的劇本）
    var origSend = inst.send;
    inst.send = function (override, cmd) {
      var s0 = inst.state, who = s0.who, conv = convOf[who];
      if (cmd || !conv) return origSend(override, cmd);
      var text = typeof override === 'string' ? override : String(s0.draft || '').trim();
      if (!text) return;
      var r = s0.replyTo;
      var today = Object.assign({}, s0.today); today[who] = (today[who] || 0) + 1;
      inst.setState({ draft: '', replyTo: null, stkOn: false, today: today });
      var added = inst.push(who, [{ from: 'me', text: text, quote: r ? r.text : '' }]);
      var local = added && added[0];
      W.api('/api/conversations/' + encodeURIComponent(conv.id) + '/messages', { body: { text: text } }).then(function (msg) {
        if (msg && msg.id) {
          seenSid[msg.id] = true;
          if (local) patchMsg(who, function (m) { return m.id === local.id; }, { sid: msg.id });
        }
      }).catch(function (e) {
        inst.push(who, [{ from: 'sys', text: '這則沒有送出：' + (e && e.message ? e.message : '連線失敗') }]);
      });
    };
    // 表情包：畫面照樣顯示圖片，同時把「傳了什麼表情」告訴後端，TA 會用自己的方式回應
    var origStk = inst.stkSend;
    inst.stkSend = function (id) {
      var who = inst.state.who, conv = convOf[who], st = inst.stkGet && inst.stkGet(id);
      origStk.call(inst, id);
      if (!conv || !st) return;
      var label = st.n + (st.tags ? '（' + String(st.tags).split(/\s+/).slice(0, 3).join('、') + '）' : '');
      W.api('/api/conversations/' + encodeURIComponent(conv.id) + '/action', { body: { type: 'sticker', sticker: label } }).catch(function () {});
    };
    // 原型的自動回覆、送紅包劇本都關掉：真的回覆會從後端事件進來
    inst.npcAfter = function () { return { text: '', it: null, src: '', sid: null, crisis: false }; };
    inst.npcGift = function () {};

    // 打開聊天室：標成已讀
    var origOpen = inst.openChat;
    inst.openChat = function (who) {
      origOpen.call(inst, who);
      var conv = convOf[who];
      if (conv) W.api('/api/conversations/' + encodeURIComponent(conv.id) + '/read', { body: {} }).catch(function () {});
    };

    // 撥電話：交給 App 本體的真通話（AI 語音），不播原型的假來電；按「視訊」的話接通後自動打開你的鏡頭
    inst.callOut = function (video) {
      var who = inst.state.who, ch = charOf[who];
      if (!ch) { W.toast('這位角色還不能通話'); return; }
      W.api('/api/calls', { body: { characterId: ch.id } }).then(function (r) {
        var call = r && r.call ? r.call : r;   // 後端回 { call, line }
        if (call && call.id) {
          try { if (video === true) sessionStorage.setItem('yw.call.video', String(call.id)); else sessionStorage.removeItem('yw.call.video'); } catch (e) { /* 略過 */ }
          W.openApp('#/call/' + encodeURIComponent(call.id));
        } else W.toast('對方沒有接通');
      }).catch(function (e) {
        var m = e && e.message ? e.message : '撥不出去';
        W.toast(/就能/.test(m) ? m + '（不想等的話：點 TA 的頭像，關掉「養成模式」）' : m);
      });
    };

    function patchMsg(key, test, fields) {
      var th = Object.assign({}, inst.state.threads), list = th[key] || [];
      var changed = false;
      th[key] = list.map(function (m) { if (test(m)) { changed = true; return Object.assign({}, m, typeof fields === 'function' ? fields(m) : fields); } return m; });
      if (changed) inst.setState({ threads: th });
    }

    W.on(function (ev) {
      if (!ev || !ev.type) return;
      if (ev.type === 'message' && ev.message) {
        var m = ev.message, key = keyOfConv[m.conversationId];
        if (!key || seenSid[m.id]) return;
        var mm = mapMsg(m);
        seenSid[m.id] = true;
        if (!mm) return;
        // 自己剛送的那則（事件比 API 回應先到）：對到畫面上那則，補上 sid 就好
        if (mm.from === 'me') {
          var th = (inst.state.threads[key] || []), dup = null, kind = m.kind;
          for (var i = th.length - 1; i >= 0 && i >= th.length - 8; i--) {
            var x = th[i];
            if (x.from !== 'me' || x.srv || x.sidLock) continue;
            if (kind === 'sticker' ? x.type === 'stk' : mm.type === 'rp' || mm.type === 'tf' ? x.type === mm.type && +x.amt === +mm.amt : kind === 'image' ? !!x.upl : kind === 'voice' ? !!x.voice : (!x.sid && x.text === mm.text && !x.type)) { dup = x; break; }
          }
          if (dup) {
            var patch = { sid: m.id, srv: true };
            if (kind === 'sticker') { patch.stkId = dup.stkId || dup.sid; if (patch.stkId) localMapPut('stk', m.id, patch.stkId); }
            if (mm.type === 'rp' || mm.type === 'tf') { if (dup.skin) localMapPut('skin', m.id, { skin: dup.skin, mimg: dup.mimg || '' }); patch.st = mm.st === 'got' || mm.st === 'back' ? mm.st : dup.st; }
            if (kind === 'image') patch.picSrv = mm.pic;
            patchMsg(key, function (y) { return y.id === dup.id; }, patch);
            return;
          }
        }
        inst.push(key, [mm]);
        if (mm.from === 'npc' && inst.state.typing === key) inst.setState({ typing: null });
        orderKeys(); W.refresh();
        if (inst.state.view === 'chat' && inst.state.who === key) W.api('/api/conversations/' + encodeURIComponent(m.conversationId) + '/read', { body: {} }).catch(function () {});
      } else if (ev.type === 'message_update' && ev.message) {
        var key2 = keyOfConv[ev.message.conversationId];
        var mm2 = key2 && mapMsg(ev.message);
        // 內容或類型改了（例如文字變成語音、照片生好了、紅包被領取或退回）：整則換成新的樣子；自己點開過的紅包維持已領取
        if (mm2) patchMsg(key2, function (x) { return x.sid === ev.message.id; }, function (old) {
          var p = Object.assign({}, mm2); delete p.ts;
          ['voice', 'pic', 'picCap', 'picGrad', 'type', 'stkUrl', 'card'].forEach(function (k) { if (!(k in p)) p[k] = undefined; });
          if (old.from === 'npc' && old.st === 'got' && p.st === 'new') p.st = 'got';
          return p;
        });
      } else if (ev.type === 'typing') {
        var key3 = keyOfConv[ev.conversationId];
        if (!key3) return;
        if (ev.on) inst.setState({ typing: key3 });
        else if (inst.state.typing === key3) inst.setState({ typing: null });
      } else if (ev.type === 'messages_removed') {
        var key4 = keyOfConv[ev.conversationId];
        if (key4) loadThread(key4);
      } else if (ev.type === 'refresh' && (ev.scope === 'all' || ev.scope === 'conversations')) {
        load();
      }
    });

    // 靈動島用：正在看哪段聊天（不重複跳提示）、點提示直接打開那段聊天
    inst.__viewingConv = function () { var c = inst.state.view === 'chat' && convOf[inst.state.who]; return c ? c.id : null; };
    inst.__openConv = function (id) { var k = keyOfConv[id]; if (!k) return false; inst.openChat(k); return true; };
    // 微信風格（wx.js）用：真的對話、角色與對應表
    inst.__live = { convOf: convOf, charOf: charOf, keyOfConv: keyOfConv, reload: function () { return load(); } };
    function openPending() {
      var id = null;
      try { id = sessionStorage.getItem('wos.openConv'); sessionStorage.removeItem('wos.openConv'); } catch (e) { id = null; }
      if (id) inst.__openConv(id);
    }

    load().then(openPending).catch(function (e) { console.warn('[WOS] chat live data', e); W.toast('聊天資料載入失敗：' + (e && e.message ? e.message : '')); });
  });

  // ============================================================
  // 聊天：微信風格（參考 LiquidUI 的單色玻璃）。設定 → 動效、靈動島與主畫面 可以關
  // ============================================================
  W.adapt('Main', function () {
    if (!LIVE) return;
    var on = true;
    try { on = (JSON.parse(localStorage.getItem('warmth.fx') || '{}') || {}).wxui !== false; } catch (e) { on = true; }
    window.addEventListener('storage', function (e) {
      if (e.key !== 'warmth.fx') return;
      var now = true;
      try { now = (JSON.parse(e.newValue || '{}') || {}).wxui !== false; } catch (er) { now = true; }
      if (now !== on) location.reload();
    });
    if (!on || document.getElementById('wx-css')) return;
    var l = document.createElement('link'); l.id = 'wx-css'; l.rel = 'stylesheet'; l.href = 'wx.css'; document.head.appendChild(l);
    var l2 = document.createElement('link'); l2.id = 'wxl-css'; l2.rel = 'stylesheet'; l2.href = 'wx-liquid.css'; document.head.appendChild(l2);
    // 主題庫、Liquid UI 先到（消息列表一開始就是選好的樣子），再蓋微信風格；等它蓋好畫面再顯示，原本的列表不會先閃一下
    var ready = loadScript('wx-themes.js').then(function () { return loadScript('wx-liquid.js'); }).then(function () { return loadScript('wx.js'); }).then(function () { return new Promise(function (res) { setTimeout(res, 0); }); });
    if (W.hold) W.hold(ready);
  });

  // ============================================================
  // 聊天室加強（chat-plus.js）：照片（看圖、讀字）、語音訊息播放、按住說話、紅包打開動畫與封面、轉帳、AI 的卡片
  // ============================================================
  function loadScript(src) {
    var have = document.querySelector('script[data-wos-src="' + src + '"]');
    if (have) return have.__p || Promise.resolve(true);
    var sc = document.createElement('script'); sc.src = src; sc.setAttribute('data-wos-src', src);
    sc.__p = new Promise(function (res) { sc.onload = function () { res(true); }; sc.onerror = function () { res(false); }; });
    document.head.appendChild(sc);
    return sc.__p;
  }
  W.loadScript = loadScript;
  W.adapt('Main', function () {
    if (!LIVE || document.getElementById('xp-css')) return;
    var l = document.createElement('link'); l.id = 'xp-css'; l.rel = 'stylesheet'; l.href = 'chat-plus.css'; document.head.appendChild(l);
    loadScript('wx-themes.js').then(function () { return loadScript('ocr.js'); }).then(function () { return loadScript('chat-plus.js'); }).then(function () { return loadScript('stk-plus.js'); }).then(function () { return loadScript('char-plus.js'); });
  });

  // 朋友圈：聊天主題也有朋友圈的版本，跟著消息列表的主題一起換
  W.adapt('Moments', function () {
    if (!LIVE) return;
    loadScript('wx-themes.js').then(function (ok) { if (ok && window.WXT) window.WXT.moments(W); });
  });

  // ============================================================
  // 動效庫（fx.js／fx.css）：需要的畫面才載入；總開關在 設定 → 動效、靈動島與主畫面
  // ============================================================
  // 頭像框：有人戴了頭像框才載入畫框程式（frame-core、frame-art、frame-wear）
  var framesReady = null;
  W.loadFrames = function (force) {
    var has = false; try { var o = JSON.parse(localStorage.getItem('warmth.frames.equip') || '{}') || {}; has = !!(o.me || (o.chars && Object.keys(o.chars).length)); } catch (e) { has = false; }
    if (!has && !window.FrameWear) return Promise.resolve(false);
    if (framesReady) return framesReady;
    framesReady = ['frame-core.js', 'frame-art.js', 'frame-wear.js'].reduce(function (p, src) {
      return p.then(function (ok) { if (!ok) return false; return new Promise(function (res) { var sc = document.createElement('script'); sc.src = src; sc.onload = function () { res(true); }; sc.onerror = function () { res(false); }; document.head.appendChild(sc); }); });
    }, Promise.resolve(true)).then(function (ok) { return ok && !!window.FrameWear; });
    return framesReady;
  };
  function dreamVapor() { try { return (JSON.parse(localStorage.getItem('abyss.settings') || '{}') || {}).theme === 'vapor'; } catch (e) { return false; } }
  var fxReady = null;
  function loadFx() {
    if (window.FX) return Promise.resolve(window.FX);
    if (fxReady) return fxReady;
    fxReady = new Promise(function (res) {
      var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'fx.css'; document.head.appendChild(l);
      var sc = document.createElement('script'); sc.src = 'fx.js';
      sc.onload = function () { res(window.FX || null); }; sc.onerror = function () { res(null); };
      document.head.appendChild(sc);
    });
    return fxReady;
  }
  function fxFlag(k) { try { return (JSON.parse(localStorage.getItem('warmth.fx') || '{}') || {})[k] !== false; } catch (e) { return true; } }
  W.loadFx = loadFx; W.fxFlag = fxFlag;
  function reloadOnFlag(k) {
    var was = fxFlag(k);
    window.addEventListener('storage', function (e) { if (e.key === 'warmth.fx' && fxFlag(k) !== was) location.reload(); });
  }

  // 朋友圈的頭像戴上頭像框：按鈕的 aria-label 是「查看 名字」，用名字對回角色
  function wearMoments(feed) {
    if (!feed || feed.__fw) return; feed.__fw = 1;
    W.loadFrames().then(function (ok) {
      if (!ok) return;
      var ids = {}, me = '';
      try { me = ((JSON.parse(localStorage.getItem('yowen_session') || 'null') || {}).nick) || ''; } catch (e) { me = ''; }
      function whoOf(n) { return n === '我' || (me && n === me) ? 'me' : ids[n] || null; }
      function each(sel, fn) { Array.prototype.forEach.call(root.querySelectorAll(sel), fn); }
      var root = feed.closest('[data-wos-root]') || document.body;
      function scan() {
        // 動態卡片上的頭像
        each('button.av[aria-label^="查看 "]', function (b) { window.FrameWear.apply(b, whoOf(b.getAttribute('aria-label').slice(3)), {}); });
        each('button.ch > span.av', function (a) { var c = a.parentNode.querySelector('.cn'); window.FrameWear.apply(a, c ? whoOf(c.textContent.trim()) : null, {}); });
        // 封面上的大頭像（自己的、點進朋友的朋友圈時朋友的）會動
        each('button.pav[aria-label="編輯頭像與名字"]', function (b) { window.FrameWear.apply(b, 'me', { live: true }); });
        each('section.pc[aria-label$=" 的朋友圈"] > .pav', function (d) { window.FrameWear.apply(d, whoOf(d.parentNode.getAttribute('aria-label').slice(0, -5)), { live: true }); });
      }
      if (W.live) W.api('/api/characters').then(function (l) { (Array.isArray(l) ? l : []).forEach(function (c) { if (c && c.name) ids[c.name] = c.id; }); scan(); }).catch(scan); else scan();
      var t = 0; new MutationObserver(function () { clearTimeout(t); t = setTimeout(scan, 120); }).observe(root, { childList: true, subtree: true });
      window.addEventListener('storage', function (e) { if (e.key === 'warmth.frames.equip') scan(); });
    });
  }
  W.adapt('Moments', function () { var f = document.getElementById('mfeed'); if (f) wearMoments(f); });
  // 相機的「發朋友圈」：打開發文框，照片已經放好
  W.adapt('Moments', function (inst) {
    if (!inst || typeof inst.openComp !== 'function') return;
    function take() {
      var v = null;
      try { v = JSON.parse(sessionStorage.getItem('warmth.moments.compose') || 'null'); } catch (e) { v = null; }
      if (!v || !Array.isArray(v.imgs) || !v.imgs.length || Date.now() - (v.t || 0) > 120000) return;
      try { sessionStorage.removeItem('warmth.moments.compose'); } catch (e) { /* 略過 */ }
      setTimeout(function () { try { inst.openComp({ imgs: v.imgs.slice(0, 9).map(function (d) { return { d: d }; }) }); } catch (e) { /* 略過 */ } }, 380);
    }
    take();
    document.addEventListener('wos:shown', function () { setTimeout(take, 80); });
    window.addEventListener('focus', take);
  });

  // 朋友圈：滑動時漸進模糊＋多層景深、上下緣漸進模糊、按住卡片立體傾斜、點擊光效
  W.adapt('Moments', function () {
    reloadOnFlag('moments');
    if (!fxFlag('moments')) return;
    loadFx().then(function (FX) {
      var feed = document.getElementById('mfeed');
      if (!FX || !feed) return;
      var host = feed.parentElement;
      host.style.setProperty('--fx-edge-tint', 'color-mix(in srgb, var(--base, #0B1030) 45%, transparent)');
      FX.depth(feed, 'article, .gbox', { blur: 5, focus: 0.4 });
      wearMoments(feed);
      FX.edge(feed, { host: host, size: 64 });
      // 模糊帶要壓在底部 Dock（z-index 30）下面，Dock 本身才不會被糊掉
      Array.prototype.forEach.call(host.querySelectorAll(':scope > .fx-edge'), function (e) { e.style.zIndex = '29'; });
      FX.tilt(feed, 'article', { max: 5 });
      FX.light(W.root() || document.body);
      // 換好友分組時：舊內容糊掉、新內容由遠而近一層層清晰（漸進虛化＋多層卡片透視）
      var gbar = document.getElementById('mgbar');
      if (gbar) gbar.addEventListener('click', function (e) {
        if (!e.target.closest('.chip') || !FX.on('depth') || !feed.animate) return;
        requestAnimationFrame(function () { requestAnimationFrame(function () {
          var top = feed.getBoundingClientRect().top, n = 0;
          Array.prototype.forEach.call(feed.querySelectorAll('article, .gbox, .fold'), function (a) {
            var r = a.getBoundingClientRect();
            if (r.bottom < top || r.top > top + feed.clientHeight || n > 6) return;
            a.animate([
              { filter: 'blur(10px)', transform: 'translateY(' + (16 + n * 6) + 'px) scale(' + (0.95 - n * 0.01).toFixed(3) + ')', opacity: 0.3 },
              { filter: 'blur(0px)', transform: 'none', opacity: 1 }
            ], { duration: 520, delay: n * 60, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' });
            n++;
          });
        }); });
      }, true);
    });
  });

  // 音樂：Cover Flow 封面牆、專輯取色背景、迷你播放器顯示當下歌詞、液態玻璃分頁、點擊光效
  W.adapt('Music', function (inst) {
    reloadOnFlag('musicfx');
    if (!fxFlag('musicfx') || !inst || typeof inst.song !== 'function') return;
    var root = document.getElementById('mroot'), main = document.getElementById('mmain');
    if (!root || !main) return;
    // 迷你播放器的第二行：播放中改成正在唱的那一句（一起聽時維持同步狀態）
    var origVals = inst.renderVals;
    inst.renderVals = function () {
      var v = origVals.apply(this, arguments);
      try {
        var s = inst.state, so = inst.song(s.cur);
        if (fxFlag('lyric') && v.mini && so && s.playing && !s.together && so.lr) {
          var i = inst.lyIdx(), line = i >= 0 ? String(so.lr[i][1] || '') : '';
          if (line && line !== '♪') v.mini = Object.assign({}, v.mini, { sub: '♪ ' + line, subC: '#DCE4FF' });
        }
      } catch (e) {}
      return v;
    };
    loadFx().then(function (FX) {
      if (!FX) return;
      // 專輯取色背景
      var tb = document.createElement('div');
      tb.className = 'fx-tintbg'; tb.setAttribute('aria-hidden', 'true');
      root.insertBefore(tb, root.firstChild);
      var lastCur = null;
      function tintNow() {
        var so = inst.song(inst.state.cur) || (inst.SONGS && inst.SONGS[0]);
        if (!so || !so.c || so.id === lastCur) return;
        lastCur = so.id;
        if (fxFlag('tint')) FX.tint(tb, so.c[0], so.c[1]);
      }
      tintNow();
      setInterval(tintNow, 600);
      // Cover Flow：搜尋框下面，搜尋時先收起來。登入網易雲後換成今天的每日推薦
      var cfList = function () { var d = inst.ncmList ? inst.ncmList(inst.ncmDaily, 30) : []; if (d.length < 3 && inst.ncmList) d = inst.ncmList(inst.ncmChart, 30); return d.length > 2 || inst.ncmOnly ? d : (inst.SONGS || []).filter(function (x) { return !x.nc && x.id > 0; }); };
      var songs = cfList();
      if (fxFlag('coverflow') && (songs.length > 2 || inst.ncmOnly)) {
        var anchor = main.querySelector(':scope > .wos-ncm') || main.children[1] || null;   // 網易雲那條在搜尋框正下方，封面牆接在它後面
        var box = document.createElement('section');
        box.setAttribute('aria-label', '封面牆');
        box.innerHTML = '<div style="display:flex;align-items:baseline;gap:8px;margin:20px 2px 4px"><b class="cft" style="font-size:15px">封面牆</b><span style="font-size:12px;color:#7889B0">左右滑，點中間那張就播放</span></div><div class="cfhost"></div>';
        main.insertBefore(box, anchor ? anchor.nextSibling : null);
        var cf = null, cfV = inst.state.ncmV;
        var buildCf = function () {
          var old = box.querySelector('.cfhost'), host2 = document.createElement('div');
          host2.className = 'cfhost'; old.parentNode.replaceChild(host2, old);
          box.querySelector('.cft').textContent = songs[0] && (inst.ncmDaily || []).indexOf(songs[0].id) >= 0 ? '今日推薦 · 網易雲' : songs[0] && songs[0].id < 0 ? '熱歌榜 · 網易雲' : '封面牆';
          box.__ci = -1;
          var idx0 = Math.max(0, songs.findIndex(function (x) { return x.id === inst.state.cur; }));
          cf = FX.coverflow(host2, songs.map(function (x) {
            return { title: x.t, sub: x.a.join(' / ') + ' · ' + x.al, style: 'background:' + inst.cover(x), html: '<span style="position:absolute;left:10px;bottom:9px;right:10px;font-size:11px;font-weight:800;letter-spacing:.06em;color:rgba(255,255,255,.88);text-shadow:0 1px 4px rgba(0,0,0,.5);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + FX.esc(x.al) + '</span>' };
          }), { index: idx0, size: 150, label: '專輯封面牆', onOpen: function (i, rect) {
            var x = songs[i], r = root.getBoundingClientRect(), k = r.width / 390;
            inst.play(x.id, songs.map(function (y) { return y.id; }));
            inst.setState({ open: true });
            FX.fly(rect, { left: r.left + 70 * k, top: r.top + 150 * k, width: 250 * k, height: 250 * k }, 'background:' + inst.cover(x), { radius: '16px' });
          } });
        };
        if (songs.length > 2) buildCf();
        setInterval(function () {
          var q = String(inst.state.q || '').trim();
          box.style.display = q || !cf ? 'none' : '';
          if (inst.state.ncmV !== cfV) { cfV = inst.state.ncmV; var nx = cfList(); if (nx.length > 2 && (!cf || nx.map(function (x) { return x.id; }).join() !== songs.map(function (x) { return x.id; }).join())) { songs = nx; buildCf(); } }
          if (!cf) return;
          var ci = songs.findIndex(function (x) { return x.id === inst.state.cur; });
          if (ci >= 0 && ci !== box.__ci) { box.__ci = ci; if (cf.index !== ci) cf.go(ci); }
        }, 700);
      }
      FX.light(root, null, {});
      FX.edge(main, { host: root, size: 56 });
      // 迷你播放器是 z-index 20：模糊帶放在它下面
      Array.prototype.forEach.call(root.querySelectorAll(':scope > .fx-edge'), function (e) { e.style.zIndex = '15'; });
      // 一起聽房間的四格分頁：液態玻璃泡，可以拖著換頁
      function initLiquid(bar) {
        var thumb = bar.querySelector(':scope > span[aria-hidden]');
        if (thumb) thumb.style.visibility = 'hidden';
        // 只有「音樂／互動」兩格是分頁；「點歌」「收起」是動作，泡泡不會停在那裡
        var TABS = ':scope > button[aria-pressed]';
        var L = FX.liquid(bar, { tabs: TABS, pad: 0 });
        var sync = function (instant) { var bs = bar.querySelectorAll(TABS), i = 0; for (var j = 0; j < bs.length; j++) if (bs[j].getAttribute('aria-pressed') === 'true') i = j; L.set(i, instant); };
        sync(true);
        new MutationObserver(function () { sync(false); }).observe(bar, { subtree: true, attributes: true, attributeFilter: ['aria-pressed'] });
      }
      var scan = function () { var bar = root.querySelector('div.gls[style*="var(--rbar)"]'); if (bar && !bar.__fxl && fxFlag('liquid')) { bar.__fxl = 1; initLiquid(bar); } };
      new MutationObserver(scan).observe(root, { childList: true, subtree: true });
      scan();
    });
  });

  // ============================================================
  // 時鐘：計時器交給靈動島在背景倒數，關掉時鐘也會響；回到時鐘時接上剩下的時間
  // ============================================================
  // 時鐘的碼錶在跑：桌寵去拉單槓（關掉時鐘就停）
  W.adapt('Clock', function (inst) {
    var pet = null; try { pet = window.top.WarmthPet; } catch (e) { pet = null; }
    if (!pet || !inst || !inst.state) return;
    var last = null;
    var iv = setInterval(function () { var run = !!(inst.state.sw && inst.state.sw.run); if (run !== last) { last = run; pet.signal('stopwatch', run); } }, 500);
    window.addEventListener('pagehide', function () { clearInterval(iv); if (last) pet.signal('stopwatch', false); });
  });
  // 桌寵陪伴值：備忘錄完成待辦（同一項只算一次）、寫手帳（有真的改到內容才算；每天的上限在 pet-store.js）
  W.adapt('Notes', function (inst) {
    var pet = null; try { pet = window.top.WarmthPet; } catch (e) { pet = null; }
    if (!pet || !pet.earn || !inst || typeof inst.todoTog !== 'function') return;
    var orig = inst.todoTog, done = {};
    inst.todoTog = function (bid) {
      var n = typeof inst.note === 'function' ? inst.note() : null, b = n && n.blocks ? n.blocks.filter(function (x) { return x.id === bid; })[0] : null, was = !!(b && b.d);
      var r = orig.apply(inst, arguments);
      if (b && !was && !done[bid]) { done[bid] = 1; pet.earn('todo', '完成待辦'); }
      return r;
    };
  });
  W.adapt('Diary', function (inst) {
    var pet = null; try { pet = window.top.WarmthPet; } catch (e) { pet = null; }
    if (!pet || !pet.earn || !inst || typeof inst.setData !== 'function') return;
    var orig = inst.setData, edits = 0, t = 0, given = false;
    inst.setData = function () { var r = orig.apply(inst, arguments); if (!given && ++edits >= 3) { clearTimeout(t); t = setTimeout(function () { given = true; pet.earn('diary', '寫手帳'); }, 2500); } return r; };
  });
  W.adapt('Clock', function (inst) {
    var isl = null;
    try { isl = window.top.WarmthIsland; } catch (e) { isl = null; }
    if (!W.live || !isl || !isl.timer || !inst || !inst.state || !inst.state.tm || typeof inst.tmTick !== 'function') return;
    var T = isl.timer;
    function restart() { clearInterval(inst.tmI); inst.tmI = setInterval(function () { inst.tmTick(); }, 250); }
    var hooks = {
      pause: function () { var x = inst.state.tm; if (!x.run || x.paused) return; clearInterval(inst.tmI); inst.setState({ tm: Object.assign({}, x, { paused: true, left: Math.max(0, x.endAt - Date.now()) }) }); },
      resume: function () { var x = inst.state.tm; if (!x.paused) return; inst.setState({ tm: Object.assign({}, x, { paused: false, run: true, endAt: Date.now() + x.left }) }); restart(); },
      cancel: function () { clearInterval(inst.tmI); inst.setState({ tm: Object.assign({}, inst.state.tm, { run: false, paused: false, left: 0 }) }); },
      silence: function () { setTimeout(function () { var r = inst.state.ring; if (r && r.kind === 'timer') inst.setState({ ring: null, kx: 0, kdrag: false }); }, 300); }
    };
    var g = T.get();
    if (g && !(inst.state.tm.run || inst.state.tm.paused)) {
      inst.setState({ tm: Object.assign({}, inst.state.tm, { run: !g.paused, paused: g.paused, total: g.total, endAt: g.paused ? Date.now() + g.left : g.endAt, left: g.left }) });
      if (!g.paused) restart();
    }
    var last = '', rang = false;
    var iv = setInterval(function () {
      var x = inst.state.tm, r = inst.state.ring, ringing = !!(r && r.kind === 'timer');
      if (ringing && !rang) { rang = true; T.ended(); }
      else if (!ringing && rang) { rang = false; T.quiet(); }
      if (ringing) return;
      var sig = [x.run, x.paused, x.total, x.endAt, x.left].join(',');
      if (sig === last) return;
      last = sig;
      T.sync(x, hooks);
    }, 400);
    window.addEventListener('pagehide', function () { clearInterval(iv); T.detach(); });
  });
})();
