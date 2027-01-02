/* WARMTH QUICK｜餘溫快捷中心 · 聊天頁（os/Main.dc.html）
   頂端只有一行：簽名接在名字下面（點它就改）、長按頭像開角色快捷、長按名字改備註；魔法棒點一下開快捷面板、長按編輯。
   資料與規則在 ../yw-quick-core.js（window.YWQuick）；這裡只改「顯示」：不寫回角色人設、不清聊天和記憶、不重新載入聊天室。
   會花虹幣的只有 AI 生成、翻譯、續寫、重新生成，都走原本的功能、原本的價錢與確認。說明：docs/quick.md */
(function () {
  'use strict';
  var W = window.WOS, Q = window.YWQuick;
  if (!W || !W.adapt || !Q || window.YWQuickChat) return;
  var esc = Q.esc, svg = Q.svg, arr = Q.arr, obj = Q.obj, H = document.documentElement;
  var DAY = 86400000;

  // ---------- 主題長條的分類與零件 ----------
  var CATS = [
    ['native', '原生', ['soda', 'dusk', 'ink', 'pure', 'butter', 'champ', 'frost', 'moon', 'tea', 'wxt_seoul', 'wxt_lq', 'wxt_forest']],
    ['jp', '日系', ['wxt_sakura', 'wxt_bamboo', 'wxt_catnap', 'wxt_origami', 'wxt_breeze', 'wxt_strawberry', 'wxt_cherry', 'note']],
    ['jirai', '地雷', ['plum', 'ribbon', 'wxt_velvet', 'wxt_midnight', 'wxt_choco', 'wxt_candy']],
    ['core', '夢核', ['wxt_angel', 'wxt_vapor', 'wxt_moonlake', 'wxt_ocean', 'wxt_aurora', 'wxt_morpho', 'star']],
    ['cyber', '賽博', ['wxt_neonrain', 'occult', 'wxt_orbital', 'wxt_crystal', 'wxt_y2k', 'dandadan']],
    ['pixel', '像素', ['wxt_pixel', 'wxt_mixtape', 'wxt_backstage']],
    ['novel', '小說', ['wxt_ink', 'wxt_archive', 'wxt_harbor', 'wxt_nautical', 'wxt_dune', 'note', 'ink']],
    ['live', '動態', []],
    ['mine', '自訂系列', []]
  ];
  var LIVE = [['lv_star', '星夜慢轉', { th: 'star', live: 'star', fx: 'ink' }], ['lv_rain', '雨窗', { th: 'wxt_neonrain', live: 'rain' }], ['lv_bub', '水光浮泡', { th: 'wxt_aquafin', live: 'bub', fx: 'pop' }], ['lv_snow', '初雪', { th: 'wxt_winter', live: 'snow' }], ['lv_petal', '落櫻', { th: 'wxt_sakura', live: 'petal', fx: 'rise' }]];
  var PARTS = [
    ['all', '整體主題'], ['wall', '聊天背景'], ['bub', '氣泡'],
    ['font', '字體', [['', '系統'], ['serif', '宋體'], ['round', '圓體'], ['kai', '楷體'], ['mono', '等寬']], '看這台裝置有沒有這個字型，沒有就用最接近的'],
    ['fs', '字級', [['s', '小'], ['m', '中'], ['l', '大']]],
    ['frame', '頭像框'],
    ['top', '頂部導航', [['', '跟主題'], ['clear', '全透明'], ['line', '細線'], ['solid', '霧白實底']]],
    ['inp', '輸入框', [['', '跟主題'], ['clear', '全透明'], ['line', '細線'], ['solid', '霧白實底']]],
    ['fx', '訊息特效', [['', '無'], ['rise', '浮起'], ['ink', '墨暈'], ['pop', '輕彈']]],
    ['live', '動態背景', [['', '無'], ['star', '星光'], ['rain', '雨'], ['bub', '泡泡'], ['snow', '雪'], ['petal', '花瓣']]],
    ['snd', '提示音', [['', '無'], ['drop', '水滴'], ['bell', '風鈴'], ['tick', '輕敲'], ['paper', '翻紙']]],
    ['bgm', '背景音樂'],
    ['pend', '聊天掛件', [['', '無'], ['clock', '小時鐘'], ['note', '便利貼'], ['cat', '像素貓']]]
  ];
  var XKEYS = ['font', 'top', 'inp', 'fx', 'live', 'snd', 'pend'];

  W.adapt('Main', function (inst) {
    if (!W.live || !inst || inst.__quick || typeof inst.renderVals !== 'function') return;
    inst.__quick = true;
    function flash(t) { if (typeof inst.flash === 'function') inst.flash(t); else W.toast(t); }
    function saved(ok) {
      if (!ok) flash('沒有儲存成功，請檢查裝置的儲存空間和權限後再試。');
      return !!ok;
    }
    function S() { return inst.state || {}; }
    function chOf(who) { var L = inst.__live; return (L && L.charOf && L.charOf[who]) || null; }
    function convOf(who) { var L = inst.__live; return (L && L.convOf && L.convOf[who]) || null; }
    function idOf(who) { var c = chOf(who); return (c && c.id) || ''; }
    function origSig(who) { var C = inst.CH && inst.CH[who]; return (C && C.sigs && C.sigs[0]) || ''; }
    function nm(who) { var c = chOf(who); return Q.nameOf(c && c.id, c ? c.name : (inst.CH && inst.CH[who] && inst.CH[who].name) || 'TA'); }
    function convId(who) { var c = convOf(who); return c ? c.id : ''; }
    function sig(who) { return Q.sigOf(idOf(who), origSig(who), { conv: convId(who) }); }
    function inChat() { return S().view === 'chat' && !!idOf(S().who); }
    function api(p, o) { return W.api(p, o); }
    function redraw() { try { inst.setState({}); } catch (e) { /* 略過 */ } }
    function av(who, cls, entry) {
      const c = chOf(who) || {}, a = typeof c.avatar === 'string' ? c.avatar.trim() : '';
      const u = W.portraitSource?.(a) ?? (/^(\/uploads\/|https?:|data:image\/|blob:|avatars\/|\.\.?\/)/.test(a) ? a : '');
      const pic = W.portraitImage?.(u) || (u ? '<img alt="" src="' + esc(u) + '">' : esc(Array.from(c.name || 'T').slice(-1)[0]));
      return '<span class="yq-av ' + (cls || '') + '" style="--c:' + (Q.hex((entry || Q.char(c.id)).color) || 'transparent') + '">' + pic + '</span>';
    }
    function keys() { var L = inst.__live; return L && L.convOf ? Object.keys(L.convOf).filter(function (k) { return L.convOf[k].type === 'direct' && idOf(k) && !(L.convOf[k].settings && L.convOf[k].settings.branchOf); }) : []; }
    function ago(t) { var d = Date.now() - t; return d < 60000 ? '剛剛' : d < 3600000 ? Math.floor(d / 60000) + ' 分鐘前' : d < DAY ? Math.floor(d / 3600000) + ' 小時前' : Math.floor(d / DAY) + ' 天前'; }
    function left(ms) { return ms < 3600000 ? Math.max(1, Math.ceil(ms / 60000)) + ' 分鐘' : ms < DAY ? Math.round(ms / 3600000) + ' 小時' : Math.round(ms / DAY) + ' 天'; }

    // ================= 只改顯示：名字、簽名、狀態 =================
    var prev = inst.renderVals;
    inst.renderVals = function () {
      var v = prev.apply(this, arguments);
      // chat-real has now resolved presence. Apply the same local header
      // used by the first paint just once, with the menu handlers ready.
      inst.__quickHeader?.(v,true);
      later();
      return v;
    };
    var sched = 0, front = false, pendingPaint=false;
    window.addEventListener('wcs:change', function () { redraw(); });
    function later() { if (front && !sched) sched = requestAnimationFrame(function () { sched = 0; sync(); }); }

    // ================= 聊天室：特效、掛件、長文摺疊 =================
    var lastWho = '', lastView = '';
    function extras(who, entry) { return Object.assign({}, obj(Q.cfg().th), obj((entry || Q.char(idOf(who))).th), TH && TH.who === who ? TH.d : null); }
    function sync() {
      var s = S(), room = document.querySelector('.cr-room'), on = inChat() && room;
      if (s.view !== lastView || s.who !== lastWho) {
        stopClock(); silentEntry=true; themeDirty=true;
        var was = lastWho, wasV = lastView; lastView = s.view; lastWho = s.who;
        if (wasV === 'chat' && TH && (was !== s.who || s.view !== 'chat')) themeCancel();
        if (QP) QP.close();
        if (on) entered(s.who, wasV === 'chat' ? was : '');
        document.dispatchEvent(new Event('yq:room'));
      }
      var id=on && idOf(s.who), entry=id ? Q.char(id) : {};
      var x = on ? extras(s.who,entry) : {};
      XKEYS.forEach(function (k) { var a = 'data-yq-' + k, val = on && /^[a-z]{1,8}$/.test(x[k] || '') ? x[k] : ''; if (val) { if (H.getAttribute(a) !== val) H.setAttribute(a, val); } else if (H.hasAttribute(a)) H.removeAttribute(a); });
      if (!on) {stopClock(); return;}
      notice(s.who,x.snd);
      var g = Q.sigOf(id,origSig(s.who),{conv:convId(s.who)},entry), sub = room.querySelector('.cr-who-s'), fx = g.show && /^[a-z]+$/.test(g.fx || '') ? g.fx : ''; if (sub && (sub.getAttribute('data-yq-fx') || '') !== fx) { if (fx) sub.setAttribute('data-yq-fx', fx); else sub.removeAttribute('data-yq-fx'); }
      paintLive(room, x.live || ''); paintPend(room, x.pend || ''); updateClock(s.who,x,entry); fold();
    }
    var liveEl = null, liveK = '';
    function paintLive(room, k) {
      if (k === liveK && (!k || (liveEl && liveEl.isConnected))) return;
      liveK = k; if (liveEl) { liveEl.remove(); liveEl = null; }
      if (!k) return;
      liveEl = document.createElement('div'); liveEl.className = 'yq-live ' + k; liveEl.setAttribute('aria-hidden', 'true');
      var n = k === 'rain' ? 22 : 14, h = '';
      for (var i = 0; i < n; i++) { var a = (i * 61.8) % 100, d = (i * 37) % 100; h += '<i style="left:' + a.toFixed(1) + '%;top:' + d + '%;--s:' + (0.6 + (i % 5) * 0.2).toFixed(1) + ';animation-delay:-' + ((i * 1.7) % 11).toFixed(1) + 's;animation-duration:' + ((k === 'rain' ? 0.9 : 7) + (i % 4) * (k === 'rain' ? 0.2 : 2)).toFixed(1) + 's"></i>'; }
      liveEl.innerHTML = h;
      var list = document.getElementById('msglist'); if (list) room.insertBefore(liveEl, list);
    }
    var pend = null, pendK = '';
    function paintPend(room, k) {
      var id = idOf(S().who), key = k + id;
      if (key === pendK && (!k || (pend && pend.isConnected))) return;
      pendK = key; if (pend) { pend.remove(); pend = null; }
      if (!k) return;
      pend = document.createElement(k === 'note' ? 'button' : 'div'); pend.className = 'yq yq-pend ' + k;
      if (k === 'clock') { pend.setAttribute('aria-hidden', 'true'); pend.innerHTML = '<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="21"/><path class="h" d="M24 24V14"/><path class="m" d="M24 24V8"/><circle class="c" cx="24" cy="24" r="1.6"/></svg>'; clock(); }
      if (k === 'note') { pend.type = 'button'; pend.setAttribute('aria-label', '便利貼'); pend.textContent = Q.cut(Q.char(id).pn || '寫點什麼', 24); pend.onclick = function () { ask('便利貼', Q.char(id).pn || '', 60, function (t) { Q.setChar(id, { pn: t }); pendK = ''; later(); }); }; }
      if (k === 'cat') { pend.setAttribute('aria-hidden', 'true'); pend.innerHTML = CAT; }
      room.appendChild(pend);
    }
    var CAT = (function () {
      var R = ['.x.....x....', 'xox...xox...', 'xooxxxoox...', 'xooooooox...', 'xo#ooo#ox..x', 'xooopooox.xo', '.xooooox..xo', '.xoooooxxxxo', 'xooooooooox.', 'xoxoooooxox.', 'xxxxxxxxxxx.'], C = { x: '#4B4462', o: '#F4EFFB', '#': '#4B4462', p: '#F2A6BD' }, h = '';
      R.forEach(function (r, y) { r.split('').forEach(function (c, x) { if (C[c]) h += '<rect x="' + x + '" y="' + y + '" width="1.03" height="1.03" fill="' + C[c] + '"/>'; }); });
      return '<svg viewBox="0 0 12 11" shape-rendering="crispEdges">' + h + '</svg>';
    })();
    function clock() { if (!pend || !pend.classList.contains('clock')) return; var d = new Date(), m = d.getMinutes(), h = d.getHours() % 12 + m / 60; pend.querySelector('.h').style.transform = 'rotate(' + h * 30 + 'deg)'; pend.querySelector('.m').style.transform = 'rotate(' + m * 6 + 'deg)'; }
    // 長文摺疊：超過 900 字的泡泡先收起來，點一下展開（原文一個字都沒少）
    // A live answer has already been shown in full. Never shorten it to a
    // preview on the last frame or when the row returns to the viewport.
    // Only keep bounded, room-scoped identifiers, not message text or nodes.
    var opened = new Set();
    function rememberOpen(key) {
      if (opened.has(key)) return;
      if (opened.size >= 512) opened.delete(opened.values().next().value);
      opened.add(key);
    }
    function bubbleKey(b, room, items) {
      var id = b.getAttribute('data-xmid'), sid = items.get(id);
      return JSON.stringify([room, sid ? 'saved' : 'local', sid || id]);
    }
    function fold() {
      var on = Q.cfg().long !== false, s = S(), room = convId(s.who), items;
      inst.__textStreams?.forEach(function (stream,sid) {
        if (stream.id === room && !stream.reveal) rememberOpen(JSON.stringify([room,'saved',sid]));
      });
      Array.prototype.forEach.call(document.querySelectorAll('#msglist .xp-bub[data-xmid]'), function (b) {
        var want = on && (b.textContent || '').length > 900;
        if (want && opened.size) {
          if (!items) items = rowKeys(s);
          want = !opened.has(bubbleKey(b, room, items));
        }
        if (want !== b.hasAttribute('data-yq-fold')) { if (want) b.setAttribute('data-yq-fold', ''); else b.removeAttribute('data-yq-fold'); }
      });
    }
    function rowKeys(s) {
      var items = new Map();
      for (var m of s.threads?.[s.who] || []) if (m.sid) items.set(String(m.id),m.sid);
      return items;
    }
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('.xp-bub[data-yq-fold]'); if (!b) return;
      e.preventDefault(); e.stopPropagation();
      var s = S();
      rememberOpen(bubbleKey(b, convId(s.who), rowKeys(s)));
      b.removeAttribute('data-yq-fold');
    }, true);
    // 提示音：TA 的新訊息進來、你正看著聊天室時響一聲（Web Audio 現場合成，沒有音檔）
    var ac = null, seenId = {};
    function chime(k) {
      try {
        ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume();
        var t = ac.currentTime, G = ac.createGain(); G.gain.value = .12; G.connect(ac.destination);
        var N = { drop: [[880, 420, .16]], bell: [[1318, 1318, .7], [1976, 1976, .5]], tick: [[1500, 900, .05]], paper: [] }[k] || [];
        N.forEach(function (n, i) { var o = ac.createOscillator(), g = ac.createGain(), a = t + i * .09; o.type = 'sine'; o.frequency.setValueAtTime(n[0], a); o.frequency.exponentialRampToValueAtTime(n[1], a + n[2]); g.gain.setValueAtTime(0.0001, a); g.gain.exponentialRampToValueAtTime(1, a + .01); g.gain.exponentialRampToValueAtTime(0.0001, a + n[2]); o.connect(g); g.connect(G); o.start(a); o.stop(a + n[2] + .02); });
        if (k === 'paper') { var b = ac.createBuffer(1, ac.sampleRate * .18, ac.sampleRate), c = b.getChannelData(0); for (var i = 0; i < c.length; i++) c[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / c.length, 2) * .5; var s = ac.createBufferSource(), f = ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 2400; s.buffer = b; s.connect(f); f.connect(G); s.start(t); }
      } catch (e) { /* 沒有聲音就算了 */ }
    }
    function lastOf(who, from) { var th = (S().threads || {})[who] || []; for (var i = th.length - 1; i >= 0; i--) if (th[i].from === from && (from !== 'npc' || th[i].sid)) return th[i]; return null; }
    // Reuse the chat render signal for message sounds. A hidden or frozen
    // frame should neither poll the roster nor replay old notifications.
    var clockTimer=0, paletteWatch=null, themeDirty=true, silentEntry=true;
    function stopClock(){
      clearTimeout(clockTimer);clockTimer=0;
      if(paletteWatch){paletteWatch.disconnect();paletteWatch=null;}
    }
    function refreshTheme(){
      themeDirty=true;
      if(front)later();
    }
    function updateClock(who,x,entry){
      if(!front)return;
      if(themeDirty){
        themeDirty=false;
        themeClock(who);
        clock();
      }
      var timed=entry.thT, enabled=!!(timed && (timed.day||timed.night) && !entry.thL);
      var follow=enabled && timed.link;
      if(follow && !paletteWatch){
        var night=H.classList.contains('wk-night');
        paletteWatch=new MutationObserver(function(){
          var next=H.classList.contains('wk-night');
          if(night!==next){night=next;refreshTheme();}
        });
        paletteWatch.observe(H,{attributes:true,attributeFilter:['class']});
      }else if(!follow && paletteWatch){paletteWatch.disconnect();paletteWatch=null;}
      var runs=x.pend==='clock' || (enabled && !follow);
      if(!runs && clockTimer){clearTimeout(clockTimer);clockTimer=0;}
      if(runs && !clockTimer){
        clockTimer=setTimeout(function(){clockTimer=0;refreshTheme();},60020-Date.now()%60000);
      }
    }
    function notice(who,sound){
      if(!sound){silentEntry=true;return;}
      var m=lastOf(who,'npc'), id=m && String(m.sid);
      if(id && !silentEntry && seenId[who]!==undefined && id!==seenId[who] &&
         sound && Date.now()-(m.ts||0)<60000)chime(sound);
      if(id || seenId[who]===undefined)seenId[who]=id||'';
      silentEntry=false;
    }
    W.onVisibility(function(show){
      front=show;
      silentEntry=true;
      if(show){
        if(pendingPaint){pendingPaint=false;redraw();}
        switchPanel?.resume();
        refreshTheme();
      }
      else{
        stopClock();
        if(sched){cancelAnimationFrame(sched);sched=0;}
      }
    });

    // ================= 進出聊天室：記住看到哪裡 =================
    function topMsg() {
      var list = document.getElementById('msglist'); if (!list) return null;
      if (list.scrollHeight - list.scrollTop - list.clientHeight < 160) return null;   // 就在最下面，不用記
      var y = list.getBoundingClientRect().top;
      var b = Array.prototype.find.call(list.querySelectorAll('[data-xmid]'), function (x) { return x.getBoundingClientRect().bottom > y + 20; });
      var id = b && b.getAttribute('data-xmid');
      var m = b && ((S().threads || {})[S().who] || []).find(function (x) { return String(x.id) === id; });
      return m && m.sid ? { sid: String(m.sid), ts: m.ts || 0 } : null;
    }
    function remember() {
      if (!inChat()) return;
      var c = convId(S().who), p = c && topMsg();
      if (!p) return;
      var local = Q.local(true);
      if (!local || (local.lr != null && obj(local.lr) !== local.lr)) return;
      var old = obj(local.lr)[c];
      if (old && old.sid === p.sid && old.ts === p.ts) return;
      var o = Object.assign(Object.create(null), obj(local.lr));
      delete o[c];
      o[c] = p;
      var ks = Object.keys(o);
      if (ks.length > 60) delete o[ks[0]];
      Q.setLocal({ lr: o });
    }
    var openChat = inst.openChat;
    inst.openChat = function (who) { try { if (who !== S().who || S().view !== 'chat') remember(); } catch (e) { /* 略過 */ } return openChat.apply(this, arguments); };
    document.addEventListener('wos:hidden', remember);
    window.addEventListener('pagehide', remember);
    function entered(who) {
      var id = idOf(who), local = id && Q.local(true);
      if (local && (local.recent == null || Array.isArray(local.recent))) {
        var r = arr(local.recent);
        if (r[0] !== id) Q.setLocal({ recent: [id].concat(r.filter(function (k) { return k !== id; })).slice(0, 20) });
      }
      autoSig(who);
    }
    function goMsg(sid) {
      var who = S().who;
      function find() { var m = ((S().threads || {})[who] || []).filter(function (x) { return String(x.sid) === sid; })[0], n = m && document.querySelector('#msglist [data-xmid="' + String(m.id).replace(/["\\]/g, '') + '"]'); if (n) { n.scrollIntoView({ block: 'center' }); n.classList.add('yq-lit'); setTimeout(function () { n.classList.remove('yq-lit'); }, 1600); } return !!n; }
      if (find()) return;
      if (!inst.__loadUntil) { flash('那一則還沒載入'); return; }
      flash('正在找那一則…');
      Promise.resolve(inst.__loadUntil(who, sid, 12)).then(function () { setTimeout(function () { if (!find()) flash('那一則找不到了，可能已經刪除'); }, 120); }, function () { flash('沒有載入成功，等一下再試'); });
    }

    // ================= 免打擾（可以定時） =================
    function relOf(ch) { return obj(ch && ch.data && ch.data.rel); }
    // The local writer notifies only mounted Main frames, synchronously at
    // commit. Update all branches for the role without refetching the roster.
    function reflectMute(ids,on) {
      if (!W.isCurrentProfile()) return;
      var live=inst.__live?.charOf;
      if (!live) return;
      var changed=false;
      for (var key of Object.keys(live)) {
        var ch=live[key];
        if(!ch || !ids.has(ch.id) || !!relOf(ch).mute===on)continue;
        var rel=Object.assign({},relOf(ch));
        if(on)rel.mute=true;else delete rel.mute;
        ch.data=Object.assign({},ch.data,{rel:Object.keys(rel).length?rel:undefined});
        changed=true;
      }
      if(changed && front){
        if(P && ids.has(P.id) && !P.mux)repaint();
        redraw();
      }
    }
    function setMute(who, ms) {   // ms：0＝關、數字＝多久、-1＝永久
      var ch = chOf(who); if (!ch) return Promise.resolve();
      return api('/api/characters/' + encodeURIComponent(ch.id) + '/rel', { body: { mute: ms !== 0, muteForMs: ms > 0 ? Math.ceil(ms) : undefined } }).then(function (r) {
        ch.data = Object.assign({}, ch.data, { rel: r && r.rel && Object.keys(r.rel).length ? r.rel : undefined });
        if (ms > 0 && !r.muteUntil) Q.setChar(ch.id, { mu: Date.now() + Math.ceil(ms) });
        flash(ms === 0 ? '會收到 ' + nm(who) + ' 的通知了' : ms > 0 ? '免打擾 ' + left(ms) + '，到時自動恢復' : '免打擾開著，直到你關掉'); redraw();
      }, function (e) { flash('沒有改成功：' + e.message); });
    }
    function setPin(who, on) {
      var c = convOf(who); if (!c) return Promise.resolve();
      return api('/api/conversations/' + encodeURIComponent(c.id), { method: 'PUT', body: { pinned: on } }).then(function () {
        c.pinned = on; var o = arr(Q.cfg().pinOrd).filter(function (x) { return x !== c.id; }); if (on) o.push(c.id); Q.setCfg({ pinOrd: o }); flash(on ? '已置頂' : '已取消置頂'); redraw();
      }, function (e) { flash('沒有改成功：' + e.message); });
    }

    // ================= 快捷面板：頂端的魔法棒 =================
    // 手機從底部出來，700px 以上貼在魔法棒下面、浮在聊天上（不推擠聊天）。內容與順序是 cfg.bar，編輯在外殼（yw-quick.js 的 barEdit）
    var QP = null, HUE = { theme: '#C77FA0', look: '#C77FA0', memory: '#C46F7C', model: '#6C86C4', note: '#B98A3C', sig: '#B98A3C', voice: '#4F9B86', world: '#8878C6', search: '#5F87AD', fav: '#C1884A' };
    function editQuick(back) { return host('bar', back ? function () { if (inChat()) quick(); } : ''); }
    function quick() {
      if (QP) { QP.close(); return; }
      if (!inChat()) { switcher(); return; }
      var b = Q.cfg().bar, l = arr(b.items).filter(function (k, i, a) { return Q.TOOLS[k] && k !== 'more' && arr(b.hide).indexOf(k) < 0 && a.indexOf(k) === i; }), pins = l.filter(function (k) { return arr(b.pins).indexOf(k) >= 0; }), rest = l.filter(function (k) { return pins.indexOf(k) < 0; });
      function grid(x) { return '<div class="qp-g">' + x.map(function (k) { var t = Q.TOOLS[k]; return '<button type="button" class="qp-t" data-q="t" data-v="' + k + '"' + (k === l[0] ? ' data-first' : '') + ' aria-label="' + esc(t.n) + '"><span style="--h:' + (HUE[k] || '#6F86A6') + '">' + svg(t.p) + '</span>' + esc(t.sh || t.n) + '</button>'; }).join('') + '</div>'; }
      var wand = document.querySelector('.cr-room .cr-look'), r = wand && wand.getBoundingClientRect();
      QP = Q.sheet({ cls: 'qp', label: '快捷面板', html: '<div class="yq-h qp-h"><b>快捷面板</b><button type="button" data-q="edit">編輯</button></div>' +
        (pins.length ? '<div class="yq-sec">已釘選</div>' + grid(pins) + (rest.length ? '<div class="yq-sec">其他</div>' : '') : '') + (rest.length ? grid(rest) : '') + (l.length ? '' : '<p class="yq-none">這裡是空的，按「編輯」把常用的加進來</p>') +
        '<button type="button" class="qp-more" data-q="hub"><span>更多功能與設定</span>' + svg('M9 6l6 6-6 6') + '</button>',
        act: function (k, n) { var v = n.getAttribute('data-v'); QP.close(); if (k === 'edit') editQuick(true); else if (k === 'hub') host('hub'); else run(v); },
        onClose: function () { QP = null; H.removeAttribute('data-yq-qp'); window.removeEventListener('resize', shutQuick); } });
      if (r && r.width) { QP.el.style.setProperty('--qp-t', Math.round(r.bottom + 10) + 'px'); QP.el.style.setProperty('--qp-r', Math.max(12, Math.round(innerWidth - r.right - 60)) + 'px'); }
      H.setAttribute('data-yq-qp', ''); window.addEventListener('resize', shutQuick);
    }
    function shutQuick() { if (QP) QP.close(); }

    // ================= 角色快捷：八項就地展開 =================
    var P = null;
    function row(k, ic, n, val) { var on = P.ex === k; return '<div class="yq-op"><button type="button" data-q="ex" data-k="' + k + '" data-fk="ex-' + k + '" aria-expanded="' + on + '">' + svg(Q.P[ic]) + '<b>' + n + '</b><em>' + esc(val || '') + '</em>' + svg('M9 6l6 6-6 6', 'chev') + '</button>' + (on ? '<div class="yq-ex">' + EX[k]() + '</div>' : '') + '</div>'; }
    function chips(k, list, cur, sc) { return '<div class="yq-chips' + (sc ? ' sc' : '') + '" role="group">' + list.map(function (x) { return '<button type="button" class="yq-chip" data-q="' + k + '" data-v="' + esc(x[0]) + '" aria-pressed="' + (Array.isArray(cur) ? cur.indexOf(x[0]) >= 0 : x[0] === cur) + '">' + (x[2] ? '<i class="c" style="--c:' + x[2] + '"></i>' : '') + esc(x[1]) + '</button>'; }).join('') + '</div>'; }
    function inp(k, v, ph, max, label) { return (label ? '<label class="yq-l" for="yq-' + k + '">' + label + '</label>' : '') + '<input class="yq-in" id="yq-' + k + '" data-f="' + k + '" data-fk="f-' + k + '" maxlength="' + max + '" value="' + esc(v || '') + '" placeholder="' + esc(ph || '') + '" autocomplete="off">'; }
    function val(k) { var n = P && P.ctl.body.querySelector('[data-f="' + k + '"]'); return n ? n.value : ''; }
    var EX = {
      name: function () { var c = Q.char(P.id), h = arr(c.nh); return inp('rk', c.rk, '角色本名：' + (chOf(P.who) || {}).name, 24) + (h.length ? '<div class="yq-sec">用過的</div>' + chips('oldname', h.map(function (x) { return [x[0], x[0]]; }), c.rk) : '') + '<div class="yq-row2"><button type="button" class="yq-btn" data-q="rk0">用回本名</button><button type="button" class="yq-btn p" data-q="rk1">儲存</button></div><p class="yq-note">只有你看得到。TA 的名字和人設不會變。</p>'; },
      sig: function () { return sigForm(P); },
      av: function () { var h = arr(Q.char(P.id).ah); return '<div class="yq-row2" style="margin-top:4px"><label class="yq-btn" style="cursor:pointer">' + svg(Q.P.album) + '從相冊選<input type="file" accept="image/*" data-f="avf" style="position:absolute;opacity:0;width:1px;height:1px"></label></div>' + (h.length ? '<div class="yq-sec">用過的頭像</div><div class="yq-peo" style="margin:0;padding:4px 0">' + h.map(function (u, i) { u=W.portraitSource?.(u) ?? u; if (!u) return ''; return '<button type="button" data-q="avh" data-v="' + i + '" aria-label="換回第 ' + (i + 1) + ' 張"><span class="yq-av">' + (W.portraitImage?.(u) || '<img alt="" src="' + esc(u) + '">') + '</span></button>'; }).join('') + '</div>' : '') + '<p class="yq-note">換頭像會在所有畫面生效；人設、聊天和記憶都不動。</p>'; },
      st: function () { var s = Q.statusOf(P.id) || {}; return chips('st', Q.PRES.map(function (x) { return [x[0] + '|' + x[1], x[0] + ' ' + x[1]]; }), s.t ? s.e + '|' + s.t : '') + '<div class="yq-two" style="grid-template-columns:76px 1fr;margin-top:10px">' + inp('ste', s.e, '🌙', 4) + inp('stt', s.t, '自己寫一個狀態', 16) + '</div>' + '<div class="yq-sec">維持多久</div>' + chips('stu', [['0', '一直'], ['1', '1 小時'], ['8', '8 小時'], ['24', '1 天']], String(P.stu || 0)) + '<div class="yq-row2"><button type="button" class="yq-btn" data-q="st0">照 TA 的作息</button><button type="button" class="yq-btn p" data-q="st1">套用</button></div>'; },
      tag: function () { var c = Q.char(P.id), mine = arr(c.tags), all = Q.allTags(), base = [['貓系', '#C9B4F0'], ['慢熱', '#A9C4E8'], ['嘴硬', '#F0B4C4'], ['夜貓子', '#8E9BE0'], ['聊劇情', '#E3C68C']]; base.forEach(function (b) { if (!all.some(function (x) { return x[0] === b[0]; })) all.push(b); }); return chips('tag', all.slice(0, 24).map(function (x) { return [x[0], x[0], x[1]]; }), mine.map(function (x) { return x[0]; })) + '<div style="display:flex;gap:8px;margin-top:12px"><input class="yq-in" data-f="tagn" data-fk="tagn" maxlength="10" placeholder="新標籤"><input type="color" data-f="tagc" value="#a9b8f0" aria-label="標籤顏色" style="flex:none;width:46px;height:46px;padding:4px;border:0;border-radius:15px;background:var(--q-fill)"><button type="button" class="yq-btn s" style="min-height:46px" data-q="tagadd">加上</button></div>'; },
      pin: function () { var c = convOf(P.who) || {}, l = pinned(); return tg('pin', '置頂這段聊天', '', c.pinned) + (l.length > 1 ? '<div class="yq-sec">順序<em>按住右邊拖曳</em></div><div class="yq-sort" data-s="pin">' + l.map(function (k) { return '<div class="yq-li" data-i="' + esc(convId(k)) + '">' + av(k) + '<span class="t1">' + esc(nm(k)) + '</span><button type="button" class="yq-hd2" aria-label="拖曳排序，也可以按上下鍵">' + svg('M5 9h14M5 15h14') + '</button></div>'; }).join('') + '</div>' : ''); },
      mute: function () { var on = !!relOf(chOf(P.who)).mute, l = Q.muteLeft(P.id); return '<p class="yq-note" style="margin:0 4px 10px">照常收訊息，只是不跳通知、不算未讀。' + (on ? l > 0 ? '還有 ' + left(l) + '。' : '一直開著。' : '') + '</p>' + chips('mu', [['3600000', '1 小時'], ['28800000', '8 小時'], ['86400000', '24 小時'], ['-1', '永久'], ['x', '自訂']], on && !(l > 0) ? '-1' : '') + (P.mux ? '<div style="display:flex;gap:8px;margin-top:10px"><input class="yq-in" type="number" inputmode="numeric" min="1" max="720" data-f="muh" value="3" aria-label="幾小時"><button type="button" class="yq-btn p" data-q="muh">小時後恢復</button></div>' : '') + (on ? '<div class="yq-row2"><button type="button" class="yq-btn" data-q="mu0">關閉免打擾</button></div>' : ''); },
      card: function () {
        var c = Q.char(P.id);
        return inp('nick', c.nick, '你們之間的稱呼', 24, '專屬暱稱') + '<div class="yq-two"><div>' + inp('code', c.code, 'NO.057', 12, '代號') + '</div><div>' + inp('emoji', c.emoji, '🐈‍⬛', 8, '名字旁的 Emoji') + '</div><div>' + inp('item', c.item, '一把舊鑰匙', 16, '代表物') + '</div><div><label class="yq-l">代表色</label><input type="color" data-f="color" value="' + (Q.hex(c.color) || '#a9b8f0') + '" aria-label="代表色" style="width:100%;height:46px;padding:5px;border:0;border-radius:15px;background:var(--q-fill)"></div></div>' +
          inp('al', arr(c.al).join('、'), '用頓號分開，搜尋都找得到', 80, '別名') + '<label class="yq-l">分組</label>' + chips('grp', Q.groups().map(function (g) { return [g[0], g[0], Q.hex(g[1])]; }), P.grp) + '<label class="yq-l">來源</label>' + chips('src', ['原創', '動漫', '遊戲', '使用者投稿'].map(function (x) { return [x, x]; }), P.src) +
          '<label class="yq-l" for="yq-desc">描述</label><textarea class="yq-in" id="yq-desc" data-f="desc" rows="3" maxlength="300" placeholder="寫給自己看的，不會給 AI">' + esc(c.desc || '') + '</textarea>' + '<label class="yq-l">自訂欄位</label>' + arr(c.cf).map(function (x, i) { return '<div class="yq-li"><span><small>' + esc(x[0]) + '</small>' + esc(x[1]) + '</span><button type="button" class="yq-mini" data-q="cf-" data-v="' + i + '" aria-label="刪除 ' + esc(x[0]) + '">' + svg('M6 6l12 12M18 6L6 18') + '</button></div>'; }).join('') + '<div class="yq-two">' + inp('cfk', '', '欄位', 12) + inp('cfv', '', '內容', 60) + '</div>' +
          '<div class="yq-row2"><button type="button" class="yq-btn" data-q="card0">看名片</button><button type="button" class="yq-btn p" data-q="card1">儲存</button></div>';
      }
    };
    function tg(k, t, sub, on) { return '<button type="button" class="yq-tg" role="switch" aria-checked="' + !!on + '" data-q="' + k + '" data-fk="tg-' + k + '"><span>' + esc(t) + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span><i aria-hidden="true"></i></button>'; }
    function pinned() { var o = arr(Q.cfg().pinOrd); return keys().filter(function (k) { return convOf(k).pinned; }).sort(function (a, b) { var i = o.indexOf(convId(a)), j = o.indexOf(convId(b)); return (i < 0 ? 999 : i) - (j < 0 ? 999 : j); }); }
    function panelHtml() {
      var c = Q.char(P.id), s = sig(P.who), st = Q.statusOf(P.id), conv = convOf(P.who) || {}, ch = chOf(P.who) || {}, mu = relOf(ch).mute, l = Q.muteLeft(P.id), th = themeName(P.who);
      return '<div class="yq-who">' + av(P.who) + '<span><b>' + esc(nm(P.who)) + (c.emoji ? ' ' + esc(c.emoji) : '') + '</b>' + (c.rk || c.nick ? '<small>' + esc(ch.name) + (c.code ? ' · ' + esc(c.code) : '') + '</small>' : c.code ? '<small>' + esc(c.code) + '</small>' : '') + '<p>' + (s.show && s.t ? (s.deco ? s.deco + ' ' : '') + esc(s.t) : '還沒有簽名') + '</p></span></div><div class="yq-ops">' +
        row('name', 'note', '備註', c.rk) + row('sig', 'sig', '個人簽名', s.t.replace(/\n/g, ' ')) + row('av', 'avatar', '頭像', '') + row('st', 'status', '狀態', st ? (st.e || '') + ' ' + st.t : '照作息') +
        '<div class="yq-op"><button type="button" data-q="theme">' + svg(Q.P.theme) + '<b>聊天主題</b><em>' + esc(th) + '</em>' + svg('M9 6l6 6-6 6', 'chev') + '</button></div>' +
        row('tag', 'tag', '標籤', arr(c.tags).map(function (x) { return x[0]; }).join('、')) + row('pin', 'pin', '置頂', conv.pinned ? '開' : '') + row('mute', 'mute', '免打擾', mu ? l > 0 ? '還有 ' + left(l) : '開' : '') + '</div>' +
        '<div class="yq-ops" style="margin-top:12px">' + row('card', 'tag', '角色名片', [c.grp, c.src].filter(Boolean).join(' · ')) + '</div>' +
        '<div class="yq-sec">工具箱<button type="button" data-q="box">編輯</button></div><div class="yq-grid">' + Q.box(P.id).map(function (k) { var t = Q.TOOLS[k]; return '<button type="button" class="yq-tool" data-q="tool" data-v="' + k + '"><span>' + svg(t.p) + '</span>' + esc(t.sh || t.n) + '</button>'; }).join('') + '</div>' +
        '<p class="yq-note">這裡改的都是你自己看的樣子，免費，也能在「最近操作」撤銷。</p>';
    }
    function repaint() { if (!P) return; P.ctl.set(panelHtml()); wire(); }
    function wire() { Q.sortable(P.ctl.body.querySelector('[data-s="pin"]'), function (o) { Q.setCfg({ pinOrd: o }); redraw(); }); sigCount(P); }
    function panel(who, ex) {
      who = who || S().who; var id = idOf(who); if (!id) { flash('這段聊天還沒有接上'); return; }
      if (P) P.ctl.close();
      var c = Q.char(id); P = { who: who, id: id, ex: ex || '', grp: c.grp || '', src: c.src || '' }; if (ex === 'sig') sigInit(P);
      P.ctl = Q.sheet({ label: nm(who) + ' 的角色快捷', html: panelHtml(), act: panelAct, input: panelInput, change: panelChange, onClose: function () { P = null; } });
      wire();
      if (ex) setTimeout(function () { var n = P && P.ctl.body.querySelector('.yq-ex .yq-in'); if (n) { n.scrollIntoView({ block: 'nearest' }); if (ex === 'name') n.focus({ preventScroll: true }); } }, 320);
    }
    function panelInput(t) { if (P && (t.getAttribute('data-f') || '').indexOf('sig') === 0) sigInput(P, t); }
    function panelChange(t) {
      if (!P) return;
      if (t.getAttribute('data-f') === 'avf' && t.files && t.files[0]) pickAvatar(P.who, t.files[0]);
      else sigChange(P, t);
    }
    function saveCard() {
      var entry = Q.char(P.id,true);
      if (!saved(entry)) return;
      var p = { nick: val('nick').trim(), code: val('code').trim(), emoji: val('emoji').trim(), item: val('item').trim(), desc: val('desc').trim(), grp: P.grp, src: P.src, al: val('al').split(/[、,，]/).map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 8) };
      var col = Q.hex(val('color')); if (col && (col !== '#a9b8f0' || entry.color)) p.color = col;
      if (val('cfk').trim() && val('cfv').trim()) p.cf = arr(entry.cf).concat([[val('cfk').trim(), val('cfv').trim()]]).slice(0, 12);
      if (!saved(Q.setChar(P.id, p, '更新「' + nm(P.who) + '」的名片'))) return; flash('名片存好了'); redraw(); repaint();
    }
    function panelAct(k, b) {
      var v = b.getAttribute('data-v'), who = P.who, id = P.id, c = Q.char(id,true);
      if (!saved(c)) return;
      if (k === 'ex') { var x = b.getAttribute('data-k'); P.ex = P.ex === x ? '' : x; if (P.ex === 'sig') sigInit(P); P.mux = false; repaint(); var n = P.ctl.body.querySelector('.yq-ex'); if (n) n.parentNode.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); return; }
      if (sigAct(P, k, b)) return;
      if (k === 'rk1' || k === 'rk0' || k === 'oldname') { if (!saved(Q.setRemark(id, k === 'rk0' ? '' : k === 'oldname' ? v : val('rk')))) return; P.ex = ''; flash(Q.char(id).rk ? '備註改好了' : '用回本名'); redraw(); repaint(); return; }
      if (k === 'avh') { setAvatar(who, arr(c.ah)[+v]); return; }
      if (k === 'st') { var p = v.split('|'); P.ctl.body.querySelector('[data-f="ste"]').value = p[0]; P.ctl.body.querySelector('[data-f="stt"]').value = p[1]; press(b); return; }
      if (k === 'stu') { P.stu = +v; press(b); return; }
      if (k === 'st1' || k === 'st0') { var t = val('stt').trim(); if (k === 'st1' && !t) { flash('寫一個狀態，或選上面的'); return; } if (!saved(Q.setChar(id, { st: k === 'st0' ? undefined : { e: Q.cut(val('ste').trim(), 4), t: Q.cut(t, 16), until: P.stu ? Date.now() + P.stu * 3600000 : undefined } }, k === 'st0' ? '狀態改回照作息' : '狀態改成「' + t + '」'))) return; P.ex = ''; redraw(); repaint(); return; }
      if (k === 'theme') { P.ctl.close(); strip(who); return; }
      if (k === 'tag') { var l = arr(c.tags), has = l.some(function (z) { return z[0] === v; }); if (!has && l.length >= 8) { flash('一位最多 8 個標籤'); return; } var col = getComputedStyle(b.querySelector('i')).getPropertyValue('--c').trim(); if (!saved(Q.setChar(id, { tags: has ? l.filter(function (z) { return z[0] !== v; }) : l.concat([[v, Q.hex(col) || '#8FB2D6']]) }, has ? '拿掉標籤「' + v + '」' : '加上標籤「' + v + '」'))) return; redraw(); repaint(); return; }
      if (k === 'tagadd') { var tn = val('tagn').trim(); if (!tn) return; if (!saved(Q.setChar(id, { tags: arr(c.tags).filter(function (z) { return z[0] !== tn; }).concat([[Q.cut(tn, 10), Q.hex(val('tagc')) || '#A9B8F0']]).slice(-8) }, '加上標籤「' + tn + '」'))) return; redraw(); repaint(); return; }
      if (k === 'pin') { setPin(who, !(convOf(who) || {}).pinned).then(repaint); return; }
      if (k === 'mu') { if (v === 'x') { P.mux = true; repaint(); return; } setMute(who, +v).then(repaint); return; }
      if (k === 'muh') { var hr = Math.round(+val('muh')); if (!(hr >= 1 && hr <= 720)) { flash('填 1 到 720 小時'); return; } P.mux = false; setMute(who, hr * 3600000).then(repaint); return; }
      if (k === 'mu0') { setMute(who, 0).then(repaint); return; }
      if (k === 'grp' || k === 'src') { P[k] = P[k] === v ? '' : v; Array.prototype.forEach.call(b.parentNode.children, function (z) { z.setAttribute('aria-pressed', String(z === b && !!P[k])); }); return; }
      if (k === 'cf-') { if (!saved(Q.setChar(id, { cf: arr(c.cf).filter(function (z, i) { return i !== +v; }) }, '刪除一個自訂欄位'))) return; repaint(); return; }
      if (k === 'card1') { saveCard(); return; }
      if (k === 'card0') { P.ctl.close(); card(who); return; }
      if (k === 'box') { P.ctl.close(); toolbox(who); return; }
      if (k === 'tool') { P.ctl.close(); run(v); }
    }
    function press(b) { Array.prototype.forEach.call(b.parentNode.children, function (z) { z.setAttribute('aria-pressed', String(z === b)); }); }
    function setAvatar(who, url) {
      var ch = chOf(who), was = ch && ch.avatar; if (!url) return;
      return api('/api/characters/' + encodeURIComponent(ch.id), { method: 'PUT', body: { avatar: url } }).then(function () {
        var h = arr(Q.char(ch.id).ah).filter(function (u) { return u !== url && u !== was; }); if (/^(\/uploads\/|https?:|avatars\/|\.\.?\/)/.test(was || '')) h.unshift(was);
        Q.setChar(ch.id, { ah: h.slice(0, 8) }); ch.avatar = url; flash('頭像換好了'); return inst.__live.reload();
      }).then(function () { redraw(); repaint(); }, function (e) { flash('沒有換成功：' + e.message); });
    }
    function pickAvatar(who, file) {
      var K = inst.__xpKit; if (!K || !K.upload) { flash('還在載入，等一下再試'); return; }
      flash('正在上傳…');
      K.prepPic(file).then(function (r) { return K.upload(r && r.blob ? r.blob : r); }).then(function (u) { return setAvatar(who, u); }).catch(function (e) { flash((e && e.message) || '這張圖用不了'); });
    }

    // ================= 簽名編輯 =================
    function sigInit(o) { var s = obj(Q.char(o.id).sig), c = sig(o.who); o.sg = { t: s.t != null ? s.t : c.t, deco: s.deco || '', fx: s.fx || '', show: s.show !== false, ty: s.ty || '', until: 0, more: false, by: '' }; }
    function sigForm(o) {
      var g = o.sg, s = obj(Q.char(o.id).sig), ai = obj(s.ai), h = arr(s.h), fav = arr(s.fav), T = Q.SIG_TYPES.filter(function (x) { return x[0] === g.ty; })[0], lib = T ? (T[0] === 'own' ? fav : T[2]) : [];
      return '<div class="yq-sigpv"><p class="' + (g.fx ? 'yq-fx-' + g.fx : '') + '">' + (g.deco ? g.deco + ' ' : '') + esc(g.t || '……') + '</p>' + (g.by === 'ai' || (s.by === 'ai' && g.t === s.t) ? '<small>AI 生成 · 虛構內容</small>' : s.lock ? '<small>已鎖定，AI 不能改</small>' : '') + '</div>' +
        '<textarea class="yq-in" data-f="sigt" data-fk="sigt" rows="3" maxlength="400" aria-label="個人簽名" placeholder="寫一句，可以換行">' + esc(g.t) + '</textarea><p class="yq-note" style="margin-top:6px"><span class="yq-cnt" data-cnt>' + Q.len(g.t) + ' / ' + Q.SIG_MAX + '</span>' + (h.length ? '點下面用過的，直接帶進來' : '&nbsp;') + '</p>' +
        (h.length ? chips('sigh', h.slice(0, 8).map(function (x, i) { return [String(i), Q.cut(x[0].replace(/\n/g, ' '), 14)]; }), '', true) : '') +
        '<div class="yq-sec">裝飾</div><div class="yq-decos" role="group">' + Q.DECO.map(function (d) { return '<button type="button" data-q="sigd" data-v="' + d + '" aria-pressed="' + (g.deco === d) + '" aria-label="' + (d || '不要裝飾') + '">' + (d || '<span class="n">無</span>') + '</button>'; }).join('') + '</div>' +
        '<div class="yq-sec">靈感<em>點一下帶入，再改成你的</em></div>' + chips('sigy', Q.SIG_TYPES.map(function (x) { return [x[0], x[1]]; }), g.ty, true) + (T ? '<div class="yq-chips" style="margin-top:10px">' + (lib.length ? lib.map(function (t) { return '<button type="button" class="yq-chip" data-q="sigl" data-v="' + esc(t) + '">' + esc(Q.cut(t.replace(/\n/g, ' '), 20)) + '</button>'; }).join('') : '<span class="yq-note" style="margin:0 4px">按「收藏這句」，之後會排在這裡</span>') + '</div>' : '') +
        '<div class="yq-row2"><button type="button" class="yq-btn" data-q="sigai">' + svg(Q.P.panel) + 'AI 寫一句</button><button type="button" class="yq-btn p" data-q="sig1">儲存</button></div>' +
        '<button type="button" class="yq-li" data-q="sigm" aria-expanded="' + g.more + '" style="margin-top:8px"><span>進階</span><span class="r">歷史、定時、隨機池、鎖定</span>' + svg(g.more ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6', 'chev') + '</button>' + (g.more ? sigMore(o, s, ai, h, fav) : '');
    }
    function sigMore(o, s, ai, h, fav) {
      var g = o.sg, sch = obj(s.sch), pool = arr(s.pool), wl = obj(s.wl), cid = convId(o.who), fest = obj(s.fest), mode = ai.mode || 'manual';
      return tg('sigshow', '顯示簽名', '', g.show) + tg('siglock', '鎖定', 'AI 不能覆蓋這句', s.lock) +
        '<div class="yq-sec">動態</div>' + chips('sigfx', [['', '無'], ['type', '打字機'], ['grad', '漸層'], ['star', '閃爍']], g.fx) +
        '<div class="yq-sec">有效期限<em>到期換回上一句</em></div>' + chips('sigu', [['0', '一直'], ['3', '3 小時'], ['24', '今天'], ['168', '一週']], String(g.until || 0)) +
        '<div class="yq-sec">收藏的簽名<button type="button" data-q="sigf">收藏這句</button></div>' + (fav.length ? fav.map(function (t, i) { return '<div class="yq-li"><button type="button" class="t1" style="flex:1;min-height:44px" data-q="sigl" data-v="' + esc(t) + '">' + esc(t.replace(/\n/g, ' ')) + '</button><button type="button" class="yq-mini" data-q="sigf-" data-v="' + i + '" aria-label="移除收藏">' + svg('M6 6l12 12M18 6L6 18') + '</button></div>'; }).join('') : '') +
        '<div class="yq-sec">歷史</div>' + (h.length ? h.map(function (x, i) { return '<button type="button" class="yq-li" data-q="sigh" data-v="' + i + '"><span class="t1">' + esc(x[0].replace(/\n/g, ' ')) + '</span><time>' + (x[2] === 'ai' ? 'AI · ' : '') + ago(x[1]) + '</time></button>'; }).join('') : '<p class="yq-note" style="margin-top:0">改過之後，舊的會留在這裡。</p>') +
        '<div class="yq-sec">定時<em>早晨 5–12、午後 12–18、夜晚</em></div>' + tg('sigsch', '照時段換', '', s.schOn) + (s.schOn ? inp('sigam', sch.am, '早晨', 200) + '<div style="height:8px"></div>' + inp('sigpm', sch.pm, '午後', 200) + '<div style="height:8px"></div>' + inp('signt', sch.nt, '夜晚', 200) : '') +
        '<div class="yq-sec">隨機池<em>每天換一句</em></div>' + tg('sigpool', '從池子裡挑', '', s.poolOn) + (s.poolOn ? '<textarea class="yq-in" rows="4" data-f="sigpl" placeholder="一行一句，最多 30 句">' + esc(pool.join('\n')) + '</textarea>' : '') +
        '<div class="yq-sec">節日</div><div style="display:flex;gap:8px"><select class="yq-in" data-f="sigfd" style="flex:none;width:118px" aria-label="節日">' + Object.keys(Q.FEST).map(function (k) { return '<option value="' + k + '">' + Q.FEST[k] + (fest[k] ? ' ·' : '') + '</option>'; }).join('') + '</select><input class="yq-in" data-f="sigft" maxlength="200" placeholder="那天顯示的簽名" value="' + esc(fest['01-01'] || '') + '"></div>' +
        '<div class="yq-sec">世界線</div>' + tg('sigwl', '只給這條對話', '其他頻道和分支照原本的', wl[cid] != null) +
        '<div class="yq-sec">誰可以更新</div>' + chips('sigmode', [['manual', '只有我'], ['confirm', 'AI 寫、我確認'], ['auto', 'AI 自動']], mode) +
        (mode === 'auto' ? '<div class="yq-two"><div><label class="yq-l">多久一次</label><select class="yq-in" data-f="sigev"><option value="24"' + (+ai.every === 24 || !ai.every ? ' selected' : '') + '>每天</option><option value="72"' + (+ai.every === 72 ? ' selected' : '') + '>三天</option><option value="168"' + (+ai.every === 168 ? ' selected' : '') + '>每週</option></select></div><div><label class="yq-l">每日虹幣上限</label><input class="yq-in" type="number" inputmode="numeric" min="0" max="5000" data-f="sigcap" value="' + (ai.cap || 0) + '"></div></div>' + tg('sigask', '寫好先問我', '關掉就直接換上', ai.ask !== false) + '<p class="yq-note">預設關閉。上限是 0 就不會自動更新；打開聊天室時才會檢查，不在背景跑。</p>' : '') +
        '<div class="yq-row2"><button type="button" class="yq-btn" data-q="sig0">恢復原始簽名</button></div>';
    }
    function sigCount(o) { if (!o || !o.sg || !o.ctl) return; var n = o.ctl.body.querySelector('[data-cnt]'); if (n) { var l = Q.len(o.sg.t); n.textContent = l + ' / ' + Q.SIG_MAX; n.classList.toggle('yq-err', l > Q.SIG_MAX); } }
    function sigInput(o, t) { if (t.getAttribute('data-f') !== 'sigt') return; o.sg.t = t.value; o.sg.by = ''; sigCount(o); var p = o.ctl.body.querySelector('.yq-sigpv p'); if (p) p.textContent = (o.sg.deco ? o.sg.deco + ' ' : '') + (t.value || '……'); }
    function sigChange(o, t) {
      var k = t.getAttribute('data-f'), v = t.value;
      if (!k || !k.startsWith('sig') || k==='sigt') return;
      var entry = Q.char(o.id,true);
      if (!saved(entry)) return;
      var s = obj(entry.sig);
      if (k === 'sigam' || k === 'sigpm' || k === 'signt') { var c = Object.assign({}, obj(s.sch)); c[k.slice(3)] = Q.cut(v.trim(), Q.SIG_MAX); if (!saved(Q.patchSig(o.id, { sch: c }))) return; redraw(); }
      else if (k === 'sigpl') { if (!saved(Q.patchSig(o.id, { pool: v.split('\n').map(function (x) { return Q.cut(x.trim(), Q.SIG_MAX); }).filter(Boolean).slice(0, Q.POOL_MAX) }))) return; redraw(); }
      else if (k === 'sigfd') { o.ctl.body.querySelector('[data-f="sigft"]').value = obj(s.fest)[v] || ''; }
      else if (k === 'sigft') { var f = Object.assign({}, obj(s.fest)), d = o.ctl.body.querySelector('[data-f="sigfd"]').value; if (v.trim()) f[d] = Q.cut(v.trim(), Q.SIG_MAX); else delete f[d]; if (!saved(Q.patchSig(o.id, { fest: Object.keys(f).length ? f : undefined }))) return; redraw(); }
      else if (k === 'sigev' || k === 'sigcap') { var a = Object.assign({}, obj(s.ai)); a[k === 'sigev' ? 'every' : 'cap'] = Math.max(0, Math.min(5000, Math.round(+v || 0))); if (!saved(Q.patchSig(o.id, { ai: a }))) return; }
    }
    function sigAct(o, k, b) {
      if (k.indexOf('sig') !== 0 || k === 'sig') return false;
      if (!o.sg) return true;
      var entry = Q.char(o.id,true);
      if (!saved(entry)) return true;
      var g = o.sg, v = b.getAttribute('data-v'), s = obj(entry.sig), id = o.id, p;
      function patch(data,label) { return saved(Q.patchSig(id,data,label)); }
      if (k === 'sigd') g.deco = v; else if (k === 'sigy') g.ty = g.ty === v ? '' : v; else if (k === 'sigfx') g.fx = v; else if (k === 'sigu') g.until = +v; else if (k === 'sigshow') g.show = !g.show; else if (k === 'sigm') g.more = !g.more;
      else if (k === 'sigl') { g.t = v; g.by = ''; } else if (k === 'sigh') { p = arr(s.h)[+v]; if (p) { g.t = p[0]; g.by = p[2] === 'ai' ? 'ai' : ''; } }
      else if (k === 'siglock') patch({ lock: s.lock ? undefined : true }, s.lock ? '簽名解除鎖定' : '鎖定簽名');
      else if (k === 'sigf') { if (g.t.trim()) { if (!patch({ fav: [g.t.trim()].concat(arr(s.fav).filter(function (x) { return x !== g.t.trim(); })).slice(0, 20) })) return true; flash('收藏了'); } }
      else if (k === 'sigf-') patch({ fav: arr(s.fav).filter(function (x, i) { return i !== +v; }) });
      else if (k === 'sigsch') patch({ schOn: s.schOn ? undefined : true }); else if (k === 'sigpool') patch({ poolOn: s.poolOn ? undefined : true });
      else if (k === 'sigmode' || k === 'sigask') { p = Object.assign({}, obj(s.ai)); if (k === 'sigmode') p.mode = v; else p.ask = p.ask === false; patch({ ai: p }); }
      else if (k === 'sigwl') { var w = Object.assign({}, obj(s.wl)), c = convId(o.who); if (w[c] != null) delete w[c]; else w[c] = Q.cut(g.t.trim(), Q.SIG_MAX) || '……'; patch({ wl: Object.keys(w).length ? w : undefined }, '世界線簽名'); }
      else if (k === 'sig0') { if (!patch({ t: undefined, until: undefined, prev: undefined, by: undefined, h: s.t ? [[s.t, Date.now(), s.by || 'me']].concat(arr(s.h)).slice(0, 20) : s.h, deco: undefined, fx: undefined, schOn: undefined, poolOn: undefined }, '恢復原本的簽名')) return true; sigInit(o); flash('用回 TA 原本的簽名'); }
      else if (k === 'sigai') { aiSig(o); return true; }
      else if (k === 'sig1') {
        if (Q.len(g.t) > Q.SIG_MAX) { flash('簽名最多 200 字，現在 ' + Q.len(g.t) + ' 字'); return true; }
        // 正在用世界線的簽名：改的是這條線的那一句
        var wl = obj(s.wl), cid = convId(o.who);
        if (wl[cid] != null) { wl = Object.assign({}, wl); wl[cid] = g.t.trim() || '……'; if (!saved(Q.patchSig(id, { wl: wl, deco: g.deco, fx: g.fx, show: g.show ? undefined : false }, '改了這條世界線的簽名'))) return true; }
        else if (g.by === 'ai' && s.lock) { flash('簽名已鎖定，請先解除鎖定'); return true; }
        else if (!saved(Q.setSig(id, g.t === origSig(o.who) && !s.t ? '' : g.t, { deco: g.deco, fx: g.fx, ty: g.ty, show: g.show, by: g.by || 'me', until: g.until ? Date.now() + g.until * 3600000 : 0 }))) return true;
        redraw(); flash('簽名改好了'); if (o.solo) o.ctl.close(); else { o.ex = ''; repaint(); } return true;
      }
      redraw(); if (o.solo) { o.ctl.set(soloHtml(o)); sigCount(o); } else repaint();
      return true;
    }
    // 點聊天室頂端的簽名：只開這一項
    function soloHtml(o) { return '<div class="yq-h"><b>個人簽名</b><p>' + esc(nm(o.who)) + '</p></div>' + sigForm(o); }
    function openSig(who) {
      who = who || S().who; var id = idOf(who); if (!id) return;
      var o = { who: who, id: id, solo: true }; sigInit(o);
      o.ctl = Q.sheet({ label: '修改個人簽名', html: soloHtml(o), focus: false, act: function (k, b) { sigAct(o, k, b); }, input: function (t) { sigInput(o, t); }, change: function (t) { sigChange(o, t); } });
    }
    // ---- AI 寫一句（走角色自己的模型；價錢與扣款照聊天的規則） ----
    function sigPrompt(who, ty) {
      var ch = chOf(who), d = obj(ch.data), T = Q.SIG_TYPES.filter(function (x) { return x[0] === ty; })[0];
      return { characterId: ch.id, maxTokens: 160, fast: true, system: '你替一位虛構角色寫社群個人簽名。只輸出簽名本身，不加引號、不解釋。1 到 2 行，總共不超過 40 字。內容是虛構的生活片段或心情，不要出現真實人名、聯絡方式或網址。', prompt: '角色名字：' + ch.name + '\n個性與背景：' + Q.cut(d.tagline || d.occupation || '', 60) + ' ' + Q.cut(typeof d.persona === 'string' ? d.persona : typeof d.personality === 'string' ? d.personality : '', 300) + '\n風格：' + (T && T[0] !== 'own' ? T[1] : '符合角色') + '\n現在時段：' + { am: '早晨', pm: '午後', nt: '夜晚' }[Q.slot(new Date())] };
    }
    function askSig(who, ty) {
      var paid = 0, host = window, on = function (e) { paid += Number(e && e.detail && e.detail.rc) || 0; }, off = W.listenHost ? W.listenHost('yw-len-paid', on) : null;
      return api('/api/ai/design', { body: sigPrompt(who, ty) }).then(function (r) {
        if (typeof off === 'function') off();
        if (r && r.route && r.route.mode === 'demo') throw new Error('還沒有接上 AI。到「我的 → 連線與服務 → AI 設定」接好就能用');
        var t = Q.cut(String((r && r.text) || '').replace(/^["「『\s]+|["」』\s]+$/g, '').trim(), Q.SIG_MAX); if (!t) throw new Error('這次沒有寫出來，再試一次');
        return { t: t, rc: paid };
      }, function (e) { if (typeof off === 'function') off(); throw e; });
    }
    function aiSig(o) {
      if (o.busy) return;
      var b = o.ctl.body.querySelector('[data-q="sigai"]');
      if (!o.sg.aiOk) { o.sg.aiOk = true; b.textContent = '會花虹幣，再按一次'; flash('AI 生成照聊天計價；用自己的 AI 服務不扣虹幣'); return; }
      o.busy = true; b.disabled = true; b.textContent = '正在寫…';
      askSig(o.who, o.sg.ty).then(function (r) { o.sg.t = r.t; o.sg.by = 'ai'; flash('寫好了，按「儲存」才會換上'); }, function (e) { flash(e.message); }).then(function () { o.busy = false; o.sg.aiOk = false; if (!o.ctl.open) return; if (o.solo) { o.ctl.set(soloHtml(o)); sigCount(o); } else repaint(); });
    }
    var autoBusy = {};
    function autoSig(who) {
      var id = idOf(who), a = Q.sigAuto(id); if (!a.ok || autoBusy[id]) return;
      autoBusy[id] = 1;
      askSig(who, obj(Q.char(id).sig).ty).then(function (r) {
        Q.sigSpent(id, r.rc);
        if (!a.ask) { if (Q.setSig(id, r.t, { by: 'ai' })) { flash('TA 換了簽名（AI 生成，虛構）'); redraw(); } return; }
        var ctl = Q.sheet({ label: '新的簽名', html: '<div class="yq-h"><b>TA 想換一句簽名</b><p>AI 生成 · 虛構內容</p></div><div class="yq-sigpv"><p>' + esc(r.t) + '</p></div><div class="yq-row2"><button type="button" class="yq-btn" data-q="close">先不要</button><button type="button" class="yq-btn p" data-q="ok" data-first>換上</button></div>', act: function () { if (!saved(Q.setSig(id, r.t, { by: 'ai' }))) return; redraw(); ctl.close(); } });
      }, function () { /* 沒有寫成就等下一次，不打擾 */ }).then(function () { delete autoBusy[id]; });
    }

    // ================= 名片 =================
    function card(who) {
      who = who || S().who; var ch = chOf(who); if (!ch) return; var c = Q.char(ch.id), s = sig(who), st = Q.statusOf(ch.id), col = Q.hex(c.color) || '#A9B8F0';
      var ctl = Q.sheet({ label: nm(who) + ' 的名片', html: '<div class="yq-pc" style="margin-top:22px;--cv:linear-gradient(120deg,color-mix(in srgb,' + col + ' 62%,#fff),color-mix(in srgb,' + col + ' 38%,#DCE9F8) 55%,#F1DDE8)"><div class="cv"></div><div class="in">' + av(who) + '<h3>' + esc(nm(who)) + (c.emoji ? ' ' + esc(c.emoji) : '') + (c.code ? '<small>' + esc(c.code) + '</small>' : '') + '</h3>' +
        (nm(who) !== ch.name || arr(c.al).length ? '<div class="yq-note" style="margin:2px 0 0">' + esc([nm(who) !== ch.name ? ch.name : ''].concat(arr(c.al)).filter(Boolean).join(' / ')) + '</div>' : '') +
        (s.show && s.t ? '<button type="button" data-q="sig" class="sg" style="display:block"><span class="' + (s.fx ? 'yq-fx-' + s.fx : '') + '">' + (s.deco ? s.deco + ' ' : '') + esc(s.t) + '</span></button>' + (s.by === 'ai' ? '<div class="yq-note" style="margin:2px 0 0">AI 生成 · 虛構內容</div>' : '') : '') + (st ? '<div class="yq-note" style="margin:8px 0 0">' + esc((st.e || '') + ' ' + st.t) + '</div>' : '') +
        (c.desc ? '<p class="ds">' + esc(c.desc) + '</p>' : '') + (arr(c.tags).length || c.grp || c.src ? '<div class="yq-tags">' + arr(c.tags).map(function (t) { return '<span class="yq-tag" style="--c:' + (Q.hex(t[1]) || '#8FB2D6') + '">' + esc(t[0]) + '</span>'; }).join('') + [c.grp, c.src].filter(Boolean).map(function (t) { return '<span class="yq-tag">' + esc(t) + '</span>'; }).join('') + '</div>' : '') +
        (c.item || arr(c.cf).length ? '<div style="margin-top:12px">' + (c.item ? [['代表物', c.item]] : []).concat(arr(c.cf)).map(function (x) { return '<div class="yq-li" style="min-height:40px"><small style="width:72px;flex:none">' + esc(x[0]) + '</small><span>' + esc(x[1]) + '</span></div>'; }).join('') + '</div>' : '') + '</div></div>' +
        '<div class="yq-row2"><button type="button" class="yq-btn" data-q="full">完整資料卡</button><button type="button" class="yq-btn p" data-q="edit">編輯</button></div>',
        act: function (k) { ctl.close(); if (k === 'sig') openSig(who); else if (k === 'edit') panel(who, 'card'); else { if (S().view !== 'chat' || S().who !== who) inst.openChat(who); inst.setState({ prof: true }); } } });
    }

    // ================= 主題長條：即時預覽，確認前都能反悔 =================
    var TH = null;
    function themeOf(id) { return (inst.CTH || []).filter(function (t) { return t[0] === id; })[0] || null; }
    function base(o) { return JSON.parse(JSON.stringify(o)); }
    function compose(L0, who, d, all) {
      var L = base(L0), t = d.th && themeOf(d.th), bt = (d.bub && themeOf(d.bub)) || t, w = d.wall || (t && t[7]);
      if (all && t && !d.bub && !d.wall) L = inst.ctLook(L, t);
      else {
        var k = all ? 'all' : who;
        if (bt) { if (all) { L.shape = bt[4]; L.mine = 'pk'; L.pkM = bt[5].slice(); L.theirs = 'pk'; L.pkT = bt[6].slice(); } else (L.bub = L.bub || {})[k] = { q: { shape: bt[4], mine: 'pk', pkM: bt[5].slice(), theirs: 'pk', pkT: bt[6].slice() } }; }
        if (w) L.wall[k] = all ? { k: w, blur: 0, dim: 0 } : { k: w, blur: 0, dim: 0, own: 1 };
        if (all && t) L.theme = t[3];
      }
      if (d.fs) L.fs = d.fs;
      if (d.frame) L.deco[who] = Object.assign({ d: 'none', f: 'none' }, L.deco[who] || {}, { f: d.frame });
      return L;
    }
    function toneOf(d) { var t = d.th && themeOf(d.th); return t ? t[3] : ''; }
    function preview() { inst.setState({ look: compose(TH.look, TH.who, TH.d, TH.all), theme: toneOf(TH.d) || TH.theme }); later(); }
    function themeCancel() { if (!TH) return; var h = TH; TH = null; inst.setState({ look: h.look, theme: h.theme }); if (h.ctl.open) h.ctl.close('cancel'); later(); }
    function themeName(who) { var x = obj(Q.char(idOf(who)).th), t = themeOf(x.th || S().look && S().look.pk); return x.n || (t && t[1]) || '預設'; }
    function mixes() { return arr(Q.cfg().mixes); }
    function find(id) { if (/^lv_/.test(id)) { var l = LIVE.filter(function (x) { return x[0] === id; })[0]; return l ? { id: id, n: l[1], d: l[2] } : null; } if (/^mx_/.test(id)) { var m = mixes().filter(function (x) { return x.id === id; })[0]; return m ? { id: id, n: m.n, d: m.d } : null; } var t = themeOf(id); return t ? { id: id, n: t[1], d: { th: id } } : null; }
    function thumb(x, on, fav) {
      var t = themeOf(x.d.bub || x.d.th || 'soda') || inst.CTH[0], pv = inst.ctPreview(t), W0 = x.d.wall && inst.WALLS.concat(inst.CTWALL || []).filter(function (w) { return w[0] === x.d.wall; })[0];
      return '<div class="yq-thb"><button type="button" class="yq-th" data-q="th" data-v="' + esc(x.id) + '" aria-pressed="' + on + '" aria-label="' + esc(x.n) + '"><span class="pv" style="background:' + esc(W0 ? W0[2] : pv.wv.on ? pv.wv.bg : pv.T.bg) + '"><i style="background:' + esc(pv.T.theirs) + '"></i><i style="background:' + esc(pv.T.mine) + '"></i><i style="background:' + esc(pv.T.theirs) + '"></i></span><b>' + esc(x.n) + '</b></button><button type="button" class="st" data-q="fav" data-v="' + esc(x.id) + '" aria-pressed="' + fav + '" aria-label="' + (fav ? '取消收藏 ' : '收藏 ') + esc(x.n) + '">' + svg(Q.P.fav) + '</button></div>';
    }
    function stripHtml() {
      var fav = arr(Q.cfg().thFav), rec = arr(Q.cfg().thRec), part = PARTS.filter(function (p) { return p[0] === TH.part; })[0], list = [], body = '', cur = TH.sel;
      var tabs = [['fav', '常用']].concat(CATS.map(function (c) { return [c[0], c[1]]; }));
      if (TH.part === 'all' || TH.part === 'bub') {
        var ids = TH.cat === 'fav' ? fav.concat(rec.filter(function (x) { return fav.indexOf(x) < 0; })) : TH.cat === 'live' ? LIVE.map(function (x) { return x[0]; }) : TH.cat === 'mine' ? mixes().map(function (x) { return x.id; }) : CATS.filter(function (c) { return c[0] === TH.cat; })[0][2];
        if (TH.cat === 'fav' && ids.length < 6) ids = ids.concat(['frost', 'wxt_sakura', 'star', 'wxt_ink', 'wxt_vapor', 'wxt_pixel', 'plum', 'tea'].filter(function (x) { return ids.indexOf(x) < 0; }));
        list = ids.map(find).filter(function (x) { return x && (TH.part === 'all' || x.d.th); });
        body = '<div class="yq-chips sc">' + tabs.map(function (c) { return '<button type="button" class="yq-chip" data-q="cat" data-v="' + c[0] + '" aria-pressed="' + (TH.cat === c[0]) + '">' + c[1] + '</button>'; }).join('') + '</div><div class="yq-ths" data-fk="ths">' + (list.length ? list.map(function (x) { return thumb(x, TH.part === 'bub' ? TH.d.bub === x.id : cur === x.id, fav.indexOf(x.id) >= 0); }).join('') : '<p class="yq-none" style="margin:auto">把零件搭好，按「存成我的」就會出現在這裡</p>') + (TH.part === 'all' ? '<button type="button" class="yq-th" data-q="lib"><span class="pv tx">更多<br>主題</span><b>主題庫</b></button>' : '') + '</div>';
      } else if (TH.part === 'wall') body = '<div class="yq-ths">' + inst.WALLS.filter(function (w) { return w[0] !== 'theme'; }).map(function (w) { return '<button type="button" class="yq-th" data-q="pt" data-v="' + esc(w[0]) + '" aria-pressed="' + (TH.d.wall === w[0]) + '"><span class="pv" style="background:' + esc(w[2]) + '"></span><b>' + esc(w[1]) + '</b></button>'; }).join('') + '</div>';
      else if (TH.part === 'frame') body = '<div class="yq-ths">' + inst.FRAMES.map(function (f) { return '<button type="button" class="yq-th" data-q="pt" data-v="' + f.k + '" aria-pressed="' + ((TH.d.frame || 'none') === f.k) + '"><span class="pv tx"><span style="position:relative;width:46px;height:46px;border-radius:50%;background:' + esc(f.bg || 'transparent') + ';display:grid;place-items:center;border:' + esc(f.bd || '0') + '"><span class="yq-av" style="width:38px;height:38px;font-size:14px">' + esc(Array.from(nm(TH.who)).slice(-1)[0]) + '</span></span></span><b>' + esc(f.n) + '</b></button>'; }).join('') + '</div>';
      else if (TH.part === 'bgm') body = '<div class="yq-ths" style="align-items:center"><p class="yq-note" style="margin:0;flex:1">背景音樂用餘溫的「配樂」。到那裡替聊天挑一首，主題預覽不會跟著跑掉。</p><button type="button" class="yq-btn s" data-q="ost">打開配樂</button></div>';
      else body = '<div class="yq-ths">' + part[2].map(function (x) { return '<button type="button" class="yq-th" data-q="pt" data-v="' + x[0] + '" aria-pressed="' + ((TH.d[TH.part] || (TH.part === 'fs' ? TH.look.fs || 'm' : '')) === x[0]) + '"><span class="pv tx">' + (TH.part === 'font' ? '<span class="yqf-' + (x[0] || 'sys') + '" style="font-size:20px">溫 Aa</span>' : TH.part === 'fs' ? '<span style="font-size:' + ({ s: 13, m: 16, l: 20 })[x[0]] + 'px">溫 Aa</span>' : esc(x[1])) + '</span>' + (TH.part === 'font' || TH.part === 'fs' ? '<b>' + esc(x[1]) + '</b>' : '') + '</button>'; }).join('') + '</div>' + (part[3] ? '<p class="yq-note" style="margin:0 20px 4px">' + part[3] + '</p>' : '');
      var lock = Q.char(idOf(TH.who)).thL;
      return '<div class="bar">主題<small>' + esc(lock ? '已鎖定，先解鎖才能套用' : TH.dirty ? '預覽中，還沒套用' : '目前：' + themeName(TH.who)) + '</small></div><div class="yq-chips sc">' + PARTS.map(function (p) { return '<button type="button" class="yq-chip" data-q="part" data-v="' + p[0] + '" aria-pressed="' + (TH.part === p[0]) + '">' + p[1] + '</button>'; }).join('') + '</div>' + body +
        '<div class="yq-row2"><button type="button" class="yq-btn s" data-q="rnd" aria-label="從收藏裡隨機挑一個">' + svg('M4 7h3l9 10h4M17 14l3 3-3 3M4 17h3l2.500-3M13 9.500L16 7h4M17 4l3 3-3 3') + '</button><button type="button" class="yq-btn s" data-q="opt">更多</button><button type="button" class="yq-btn" data-q="undo"' + (TH.dirty ? '' : ' disabled') + '>取消</button><button type="button" class="yq-btn p" data-q="ok"' + (TH.dirty && !lock ? '' : ' disabled') + '>套用</button></div>';
    }
    function strip(who) {
      who = who || S().who; if (!idOf(who)) return; if (TH) return;
      if (S().view !== 'chat' || S().who !== who) inst.openChat(who);
      var L = S().look, h = { who: who, look: base(L), theme: S().theme, d: Object.assign({}, obj(Q.char(idOf(who)).th)), sel: obj(Q.char(idOf(who)).th).id || (L && L.pk) || '', part: 'all', cat: 'fav', all: false, dirty: false };
      setTimeout(function () {
        if (S().who !== who) return; TH = h;
        TH.ctl = Q.sheet({ label: '快捷更換聊天主題', cls: 'yq-strip', dim: false, focus: false, html: stripHtml(), act: stripAct, onClose: function (w) { H.style.removeProperty('--yq-strip'); H.removeAttribute('data-yq-strip'); if (TH === h && w !== 'done') themeCancel(); } });
        var foot = document.querySelector('.cr-foot'), list = document.getElementById('msglist');
        H.style.setProperty('--yq-strip', Math.max(0, TH.ctl.card.offsetHeight - (foot ? foot.offsetHeight : 0)) + 'px'); H.setAttribute('data-yq-strip', ''); if (list) list.scrollTop = list.scrollHeight;
      }, 60);
    }
    function stripPaint() { var n = TH.ctl.body.querySelector('.yq-ths'), x = n ? n.scrollLeft : 0, sc = Array.prototype.map.call(TH.ctl.body.querySelectorAll('.sc'), function (e) { return e.scrollLeft; }); TH.ctl.set(stripHtml()); n = TH.ctl.body.querySelector('.yq-ths'); if (n && !TH.fresh) n.scrollLeft = x; TH.fresh = false; Array.prototype.forEach.call(TH.ctl.body.querySelectorAll('.sc'), function (e, i) { e.scrollLeft = sc[i] || 0; }); }
    function pickTheme(id) { var x = find(id); if (!x) return; TH.sel = id; TH.d = Object.assign({}, x.d); TH.dirty = true; preview(); stripPaint(); }
    function stripAct(k, b) {
      var v = b.getAttribute('data-v');
      if (!TH) return;
      if (k === 'part') { TH.part = v; TH.fresh = true; stripPaint(); }
      else if (k === 'cat') { TH.cat = v; TH.fresh = true; stripPaint(); }
      else if (k === 'th') { if (TH.part === 'bub') { TH.d.bub = v; TH.dirty = true; TH.sel = ''; preview(); stripPaint(); } else pickTheme(v); }
      else if (k === 'pt') { if (v) TH.d[TH.part] = v; else delete TH.d[TH.part]; TH.dirty = true; if (TH.part === 'snd' && v) chime(v); preview(); stripPaint(); }
      else if (k === 'fav') { var f = arr(Q.cfg().thFav), has = f.indexOf(v) >= 0; Q.setCfg({ thFav: has ? f.filter(function (x) { return x !== v; }) : [v].concat(f).slice(0, 40) }); stripPaint(); }
      else if (k === 'rnd') { var l = arr(Q.cfg().thFav).filter(function (x) { return x !== TH.sel && find(x); }); if (!l.length) { flash('先按星星收藏兩個以上的主題'); return; } TH.part = 'all'; pickTheme(l[Math.floor(Math.random() * l.length)]); }
      else if (k === 'undo') { TH.d = Object.assign({}, obj(Q.char(idOf(TH.who)).th)); TH.sel = TH.d.id || ''; TH.dirty = false; inst.setState({ look: TH.look, theme: TH.theme }); later(); stripPaint(); }
      else if (k === 'ok') commit([TH.who], false);
      else if (k === 'lib') { themeCancel(); inst.lkOpen(); inst.setState({ lkTab: 'th' }); }
      else if (k === 'ost') { themeCancel(); W.go('OST.html'); }
      else if (k === 'opt') themeMore();
    }
    // who 的清單全部換上；all＝true 換「所有聊天共用」的那一套
    function commit(whos, all) {
      var h = TH, d = Object.assign({}, h.d), was = JSON.stringify(h.look), x = find(h.sel); TH = null;
      d.id = h.sel || undefined; if (x) d.n = x.n; else if (h.dirty) delete d.n;
      inst.setState({ look: h.look, theme: all ? (toneOf(d) || h.theme) : h.theme });
      inst.lookSet(function (L) { if (all) return compose(L, h.who, d, true); whos.forEach(function (w) { L = compose(L, w, d, false); }); return L; }, { one: !all });
      if (all) Q.setCfg({ th: d }); else whos.forEach(function (w) { Q.setChar(idOf(w), { th: d }); });
      Q.logOp({ t: '換成「' + (d.n || '自己搭的主題') + '」', k: 'ls', key: 'warmth.chat.look', was: was });
      if (h.sel) Q.setCfg({ thRec: [h.sel].concat(arr(Q.cfg().thRec).filter(function (z) { return z !== h.sel; })).slice(0, 10) });
      if (h.ctl.open) h.ctl.close('done'); if (!all && toneOf(d)) inst.setState({ theme: toneOf(d) }); later();
      flash(all ? '所有聊天都換好了' : whos.length > 1 ? whos.length + ' 段聊天換好了' : '主題換好了');
    }
    function themeMore() {
      var who = TH.who, id = idOf(who), pick = [who];
      function html() {
        var c = Q.char(id), t = obj(c.thT), opt = function (v) { return '<option value="">不換</option>' + arr(Q.cfg().thFav).concat(arr(Q.cfg().thRec), [v || '']).filter(function (x, i, a) { return x && a.indexOf(x) === i && find(x); }).map(function (x) { return '<option value="' + x + '"' + (x === v ? ' selected' : '') + '>' + esc(find(x).n) + '</option>'; }).join(''); };
        return '<div class="yq-h"><b>主題的更多設定</b></div><div class="yq-row2" style="margin-top:0"><button type="button" class="yq-btn" data-q="all"' + (TH && TH.dirty ? '' : ' disabled') + '>套用到所有聊天</button><button type="button" class="yq-btn" data-q="mix"' + (TH && Object.keys(TH.d).length ? '' : ' disabled') + '>存成我的</button></div>' +
          '<div class="yq-sec">一次換好幾位</div><div class="yq-chips">' + keys().map(function (k) { return '<button type="button" class="yq-chip" data-q="w" data-v="' + esc(k) + '" aria-pressed="' + (pick.indexOf(k) >= 0) + '">' + esc(nm(k)) + '</button>'; }).join('') + '</div><div class="yq-row2"><button type="button" class="yq-btn" data-q="many"' + (TH && TH.dirty && pick.length ? '' : ' disabled') + '>套用到這 ' + pick.length + ' 位</button></div>' +
          '<div class="yq-sec">白天和晚上換不同的</div><div class="yq-two"><div><label class="yq-l">白天</label><select class="yq-in" data-f="day">' + opt(t.day) + '</select></div><div><label class="yq-l">晚上</label><select class="yq-in" data-f="night">' + opt(t.night) + '</select></div></div>' + tg('link', '跟著系統深淺色', '關掉的話，早上 6 點到晚上 6 點算白天', t.link) +
          tg('lock', '鎖定這位的主題', '不會被換掉，解鎖才能改', c.thL) +
          '<div class="yq-sec">分享碼</div><textarea class="yq-in" rows="2" data-f="code" placeholder="貼上別人給的 WQ1. 開頭的碼"></textarea><div class="yq-row2"><button type="button" class="yq-btn" data-q="copy">複製我的</button><button type="button" class="yq-btn" data-q="paste">預覽這個碼</button></div>' +
          '<div class="yq-row2"><button type="button" class="yq-btn bad" data-q="reset">還原預設</button></div><p class="yq-note">分享碼只帶主題的選項，不含聊天、頭像或自己上傳的背景。想改 CSS，到「介面工作室」。</p>';
      }
      var ctl = Q.sheet({ label: '主題的更多設定', html: html(), act: function (k, b) {
        if (!TH) { ctl.close(); return; }
        var c = Q.char(id);
        if (k === 'all') { if (c.thL) { flash('這位的主題鎖著'); return; } ctl.close(); commit([who], true); }
        else if (k === 'w') { var v = b.getAttribute('data-v'); pick = pick.indexOf(v) >= 0 ? pick.filter(function (x) { return x !== v; }) : pick.concat(v); ctl.set(html()); }
        else if (k === 'many') { var ok = pick.filter(function (x) { return !Q.char(idOf(x)).thL; }); if (!ok.length) { flash('選到的都鎖著'); return; } ctl.close(); commit(ok, false); }
        else if (k === 'mix') ask('替這組主題取名', '', 12, function (n) { if (!n || !TH) return; var d = Object.assign({}, TH.d); delete d.id; delete d.n; var m = { id: 'mx_' + Date.now().toString(36), n: n, d: d }; Q.setCfg({ mixes: [m].concat(mixes()).slice(0, 30) }, '存了主題「' + n + '」'); TH.cat = 'mine'; TH.part = 'all'; TH.sel = m.id; stripPaint(); ctl.close(); flash('存到「自訂系列」了'); });
        else if (k === 'link') { var t = Object.assign({}, obj(c.thT)); t.link = !t.link; Q.setChar(id, { thT: t }); ctl.set(html()); }
        else if (k === 'lock') { Q.setChar(id, { thL: c.thL ? undefined : true }, c.thL ? '主題解除鎖定' : '鎖定主題'); ctl.set(html()); stripPaint(); }
        else if (k === 'copy') { var o = Object.assign({}, TH.d); delete o.id; copy(Q.themeCode(o)); }
        else if (k === 'paste') { var p = Q.themeParse(ctl.body.querySelector('[data-f="code"]').value); if (!p) { flash('這個碼看不懂，檢查是不是少複製了'); return; } TH.d = p; TH.sel = ''; TH.dirty = true; preview(); ctl.close(); stripPaint(); }
        else if (k === 'reset') { if (c.thL) { flash('先解鎖'); return; } var was = JSON.stringify(TH.look), h = TH; TH = null; inst.setState({ look: h.look }); inst.lookSet(function (L) { if (L.bub) delete L.bub[who]; delete L.wall[who]; if (L.deco[who]) L.deco[who].f = 'none'; return L; }, { one: true }); Q.setChar(id, { th: undefined, thT: undefined }); Q.logOp({ t: '主題還原預設', k: 'ls', key: 'warmth.chat.look', was: was }); inst.setState({ theme: (S().look && S().look.theme) || 'mist' }); ctl.close(); h.ctl.close('done'); flash('還原了'); }
      }, change: function (t) { var f = t.getAttribute('data-f'); if (f === 'day' || f === 'night') { var o = Object.assign({}, obj(Q.char(id).thT)); if (t.value) o[f] = t.value; else delete o[f]; Q.setChar(id, { thT: Object.keys(o).length ? o : undefined }); flash('存好了，下次進聊天室會照時段換'); } } });
    }
    // 換人時：這位專屬主題的深淺跟著走；有設日夜主題就換到該用的那個
    function themeClock(who) {
      if (TH) return; var id = idOf(who), c = Q.char(id), t = obj(c.thT), L = S().look || {};
      if ((t.day || t.night) && !c.thL) {
        var h = new Date().getHours(), night = t.link ? H.classList.contains('wk-night') : h < 6 || h >= 18, want = night ? t.night : t.day, x = want && find(want);
        if (x && obj(c.th).id !== want) { Q.setChar(id, { th: Object.assign({ id: want, n: x.n }, x.d) }); inst.lookSet(function (l) { return compose(l, who, x.d, false); }, { one: true }); }
      }
      var tone = toneOf(obj(Q.char(id).th)) || (themeOf(L.pk) ? themeOf(L.pk)[3] : L.theme) || 'mist';
      if (tone && inst.THEMES[tone] && S().theme !== tone) inst.setState({ theme: tone });
    }

    // ================= 小工具 =================
    function ask(label, v, max, done, area) {
      var ctl = Q.sheet({ label: label, html: '<div class="yq-h"><b>' + esc(label) + '</b></div>' + (area ? '<textarea class="yq-in" rows="4" data-first maxlength="' + max + '">' + esc(v) + '</textarea>' : '<input class="yq-in" data-first maxlength="' + max + '" value="' + esc(v) + '">') + '<div class="yq-row2"><button type="button" class="yq-btn" data-q="close">取消</button><button type="button" class="yq-btn p" data-q="ok">儲存</button></div>', act: go });
      function go() { var t = ctl.body.querySelector('.yq-in').value.trim(); ctl.close(); done(t); }
      ctl.body.querySelector('.yq-in').addEventListener('keydown', function (e) { if (e.key === 'Enter' && !area && !e.isComposing) { e.preventDefault(); go(); } });
      return ctl;
    }
    function copy(t) { Q.clip(t); var X = inst.__xmApi; if (X && X.copyText) X.copyText(t); else if (navigator.clipboard) navigator.clipboard.writeText(t).then(function () { flash('已複製'); }); }
    // 複製過的文字留在這台裝置的剪貼簿清單
    document.addEventListener('copy', function () { try { var t = String(window.getSelection() || ''); if (t) Q.clip(t); } catch (e) { /* 略過 */ } });
    function draftIn(t) { var d = String(S().draft || ''), n = d && !/\s$/.test(d) ? d + ' ' + t : d + t; inst.setState({ draft: n.slice(0, 4000) }); setTimeout(function () { var a = document.getElementById('draft'); if (a) { a.focus({ preventScroll: true }); a.setSelectionRange(a.value.length, a.value.length); } }, 80); }
    function toolbox(who) { host('box', idOf(who || S().who)); }
    function host(k, a) { try { var H2 = window.top.YWQuickHub; if (H2) { H2.open(k, a); return true; } } catch (e) { /* 略過 */ } flash('快捷中心還在載入'); return false; }

    // ---- 切換角色 ----
    var swT = 'recent', switchPanel = null;
    // One synchronous view of each store. Never reparse the archive
    // flags or walk the whole contact book for each chip and each row.
    function switchRows() {
      const cfg = Q.cfg(), book = Q.chars(), tabs = arr(cfg.tabs);
      const hidden = window.WXM?.hiddenIds?.();
      const all = [], groups = new Set(), byId = new Map();
      for (const k of keys()) {
        const id = idOf(k), conv = convId(k);
        const archived = hidden ? hidden.has(conv) : !!window.WXM?.isHidden(conv);
        const entry = Object.hasOwn(book, id) ? obj(book[id]) : {};
        const row = { k, id, conv, entry, archived };
        all.push(row);
        if (!archived) {
          if (!byId.has(id)) byId.set(id, row);
          if (entry.grp) groups.add(entry.grp);
        }
      }
      const gs = Q.groups().filter(g => groups.has(g[0]));
      if (swT.startsWith('g:') && !groups.has(swT.slice(2))) swT = 'recent';
      // Archived pinned conversations belong to the archive, too.
      let rows = all.filter(r => r.archived === (swT === 'arch'));
      if (swT === 'tabs') rows = tabs.map(id => byId.get(id)).filter(Boolean);
      else if (swT === 'pin' || swT === 'recent') {
        const pin = swT === 'pin', order = pin ? arr(cfg.pinOrd) : arr(Q.local().recent);
        const positions = new Map();
        order.forEach((id, i) => { if (!positions.has(id)) positions.set(id, i); });
        if (pin) rows = rows.filter(r => convOf(r.k).pinned);
        const at = r => positions.get(pin ? r.conv : r.id) ?? order.length;
        rows.sort((a, b) => at(a) - at(b));
      } else if (swT === 'talk') {
        for (const r of rows) {
          const last = lastOf(r.k, 'npc') || lastOf(r.k, 'me');
          r.at = last?.ts || Number(convOf(r.k).lastMessageAt) || 0;
        }
        rows.sort((a, b) => b.at - a.at);
      } else if (swT.startsWith('g:')) rows = rows.filter(r => r.entry.grp === swT.slice(2));
      const choices = [['recent', '最近'], ['tabs', '分頁'], ['pin', '置頂'], ['talk', '最近聊天']]
        .concat(gs.map(g => ['g:' + g[0], g[0], Q.hex(g[1])]), [['arch', '已封存']]);
      return { rows, choices, tabs: new Set(tabs) };
    }
    function switcher() {
      if (switchPanel?.open || !W.isCurrentProfile()) return;
      const owner = W.draftOwner(), live = new Map();
      let state, holder, off, ownerOff, watch, frame = 0, step = 64;
      const ctl = switchPanel = Q.sheet({ label: '切換角色', cls: 'yq-switch', act, onClose: dispose });
      const body = ctl.body;
      function current() {
        return ctl.open && W.isCurrentProfile() && W.draftOwner() === owner;
      }
      function retire() {
        body.replaceChildren();
        ctl.close();
      }
      function dispose() {
        cancelAnimationFrame(frame);
        watch?.disconnect();
        off?.();
        ownerOff?.();
        body.removeEventListener('scroll', queue);
        body.removeEventListener('keydown', navigate);
        body.removeEventListener('focusout', queue);
        window.removeEventListener('resize', queue);
        window.removeEventListener('storage', storage);
        live.clear();
        if (switchPanel === ctl) switchPanel = null;
      }
      function match(r) {
        const c = convOf(r.k);
        return c?.id === r.conv && idOf(r.k) === r.id && c.type === 'direct' && !c.settings?.branchOf;
      }
      function mount(i) {
        if (live.has(i)) return live.get(i);
        const r = state.rows[i];
        if (!r || !match(r)) return;
        const { k, id, conv, entry } = r, on = state.tabs.has(id);
        const s = Q.sigOf(id, origSig(k), { conv }, entry);
        const badge = Number(S().unread?.[k]) || 0;
        const node = document.createElement('div');
        node.className = 'yq-li';
        node.dataset.row = String(i);
        node.setAttribute('role', 'listitem');
        node.setAttribute('aria-posinset', String(i + 1));
        node.setAttribute('aria-setsize', String(state.rows.length));
        node.style.top = (i * step) + 'px';
        node.innerHTML = '<button type="button" data-q="go" data-v="' + esc(k) + '"' + (i ? '' : ' data-first') + '>' +
          av(k, '', entry) + '<span><span class="t1">' + esc(Q.nameOf(id, chOf(k).name, entry)) +
          '</span><small class="t1">' + esc(s.show ? String(s.t || '').replace(/\n/g, ' ') : '') + '</small></span></button>' +
          (badge ? '<span class="r">' + badge + ' 則未讀</span>' : '') +
          '<button type="button" class="yq-mini" data-q="tab" data-v="' + esc(id) + '" aria-pressed="' + on +
          '" aria-label="' + (on ? '從分頁拿掉' : '釘成分頁') + '">' + svg(Q.P.tabs) + '</button>';
        // Keep DOM order consistent with screen order for Tab and readers.
        let next;
        for (const [n, other] of live) if (n > i && (!next || n < +next.dataset.row)) next = other;
        holder.insertBefore(node, next || null);
        live.set(i, node);
        watch?.observe(node);
        return node;
      }
      function queue() {
        if (ctl.open && !frame && front) frame = requestAnimationFrame(paint);
      }
      function paint() {
        frame = 0;
        if (!current()) return retire();
        if (!holder || !front) return;
        const offset = body.getBoundingClientRect().top - holder.getBoundingClientRect().top;
        const first = Math.max(0, Math.floor(offset / step) - 4);
        const end = Math.min(state.rows.length, Math.ceil((offset + body.clientHeight) / step) + 4);
        for (const [i, el] of live) if ((i < first || i >= end) && !el.contains(document.activeElement)) {
          watch?.unobserve(el);
          live.delete(i);
          el.remove();
        }
        for (let i = first; i < end; ++i) mount(i);
      }
      function navigate(e) {
        const item = e.target.closest('[data-row]');
        if (!item || e.isComposing || e.altKey || e.ctrlKey || e.metaKey) return;
        const i = +item.dataset.row, go = e.target.dataset.q === 'go';
        let index, first = go;
        if (e.key === 'Tab' && e.shiftKey === go) {
          index = i + (go ? -1 : 1);
          first = !go;
        } else if (e.key === 'ArrowUp') index = i - 1;
        else if (e.key === 'ArrowDown') index = i + 1;
        else if (e.key === 'Home') index = 0;
        else if (e.key === 'End') index = state.rows.length - 1;
        else return;
        const row = mount(index);
        if (!row) return;
        e.preventDefault();
        e.stopPropagation();
        const target = first ? row.firstElementChild : row.lastElementChild;
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: 'nearest' });
        queue();
      }
      function draw(reset = false) {
        if (!current()) return retire();
        const focus = body.contains(document.activeElement) ? document.activeElement : null;
        const item = focus?.closest('[data-row]');
        const selected = item && state.rows[+item.dataset.row];
        const scroll = reset ? 0 : body.scrollTop;
        const left = body.querySelector('.yq-chips')?.scrollLeft || 0;
        watch?.disconnect();
        live.clear();
        state = switchRows();
        const length = state.rows.length;
        const empty = swT === 'tabs' ? '按右邊的分頁圖示，把常聊的人釘在這裡。<br>' + Q.showKey('Mod+1') + '–9 可以直接切換' : '這裡還沒有人';
        ctl.set('<div class="yq-h"><b>切換角色</b><p>草稿、捲到哪裡、主題都會留著</p></div>' +
          chips('t', state.choices, swT, true) + (length ?
            '<div class="yq-window" role="list" style="height:' + (length * step) + 'px"></div>' :
            '<p class="yq-none">' + empty + '</p>'));
        holder = body.querySelector('.yq-window');
        body.querySelector('.yq-chips').scrollLeft = left;
        body.scrollTop = scroll;
        watch?.observe(body);
        if (frame) cancelAnimationFrame(frame);
        paint();
        if (focus) {
          const index = selected && state.rows.findIndex(r => r.k === selected.k && r.conv === selected.conv);
          const row = index >= 0 && selected && mount(index);
          const target = row ? (focus.dataset.q === 'go' ? row.firstElementChild : row.lastElementChild)
            : body.querySelector('.yq-chip[aria-pressed="true"]');
          target?.focus({ preventScroll: true });
        }
      }
      function act(type, button) {
        if (!current()) return retire();
        if (!front || !body.contains(button)) return;
        if (type === 't') {
          swT = button.dataset.v;
          draw(true);
          return;
        }
        const node = button.closest('[data-row]'), row = node && state.rows[+node.dataset.row];
        if (!row || !match(row) || !!window.WXM?.isHidden(row.conv) !== row.archived) return draw();
        if (type === 'go') {
          ctl.close();
          if (row.k !== S().who || S().view !== 'chat') inst.openChat(row.k);
        } else if (type === 'tab') {
          const tabs = arr(Q.cfg().tabs), present = tabs.includes(row.id);
          if (present !== state.tabs.has(row.id)) return draw();
          if (!present && tabs.length >= 9) return flash('最多釘選 9 個分頁，請先移除一個。');
          saved(Q.setCfg({ tabs: present ? tabs.filter(id => id !== row.id) : tabs.concat(row.id) }));
        }
      }
      let pending = false;
      function refresh() {
        if (pending || !front || !ctl.open) return;
        pending = true;
        queueMicrotask(() => {
          pending = false;
          if (front && ctl.open) draw();
        });
      }
      function storage(e) { if (!e.key || e.key === window.WXM?.KEY) refresh(); }
      if (window.ResizeObserver) watch = new ResizeObserver(entries => {
        if (!ctl.open || !holder || !front) return;
        let height = step, widthChanged = false;
        for (const entry of entries) {
          if (entry.target === body) widthChanged = true;
          else if (holder.contains(entry.target)) height = Math.max(height, Math.ceil(entry.borderBoxSize?.[0]?.blockSize || entry.target.offsetHeight));
        }
        // Account for larger system fonts without measuring every row on scroll.
        if (height > step) {
          const offset = body.getBoundingClientRect().top - holder.getBoundingClientRect().top;
          const delta = Math.max(0, offset) * (height / step - 1);
          step = height;
          holder.style.height = (step * state.rows.length) + 'px';
          for (const [i, el] of live) el.style.top = (step * i) + 'px';
          if (delta) body.scrollTop += delta;
          queue();
        } else if (widthChanged) queue();
      });
      body.addEventListener('scroll', queue, { passive: true });
      body.addEventListener('keydown', navigate);
      body.addEventListener('focusout', queue);
      window.addEventListener('resize', queue);
      window.addEventListener('storage', storage);
      ctl.resume = refresh;
      off = Q.on(k => { if (k === Q.KEYS.chars || k === Q.KEYS.cfg) refresh(); });
      ownerOff = W.onOwnerChange(retire);
      draw();
    }
    function tab(n) { var t = arr(Q.cfg().tabs), l = t.length ? t : arr(Q.local().recent), id = l[n - 1], k = keys().filter(function (x) { return idOf(x) === id; })[0]; if (k) inst.openChat(k); else flash('第 ' + n + ' 個分頁還沒有人'); }

    // ---- 快速回覆、草稿箱 ----
    var TPL = ['我剛忙完，你今天過得怎麼樣？', '等我一下，馬上回來。', '繼續剛才的，然後呢？', '晚安，明天見。'];
    function templates() {
      function l() { var t = Q.cfg().tpl; return Array.isArray(t) ? t : TPL; }
      function html() { return '<div class="yq-h"><b>快速回覆</b><p>點一下放進輸入框，不會直接送出</p></div><div data-s="tpl">' + l().map(function (t, i) { return '<div class="yq-li" data-i="' + i + '"><button type="button" data-q="use" data-v="' + i + '" style="flex:1;min-width:0;min-height:44px">' + esc(t) + '</button><button type="button" class="yq-mini" data-q="ed" data-v="' + i + '" aria-label="編輯">' + svg(Q.P.note) + '</button><button type="button" class="yq-hd2" aria-label="拖曳排序，也可以按上下鍵">' + svg('M5 9h14M5 15h14') + '</button></div>'; }).join('') + '</div><div class="yq-row2"><button type="button" class="yq-btn" data-q="add">新增一句</button></div><p class="yq-note">{name} 會換成 TA 的名字。</p>'; }
      function wire2() { Q.sortable(ctl.body.querySelector('[data-s="tpl"]'), function (o) { var x = l(); Q.setCfg({ tpl: o.map(function (i) { return x[+i]; }) }); ctl.set(html()); wire2(); }); }
      var ctl = Q.sheet({ label: '快速回覆', html: html(), act: function (k, b) {
        var i = +b.getAttribute('data-v'), x = l().slice();
        if (k === 'use') { ctl.close(); draftIn(x[i].replace(/\{name\}/g, nm(S().who))); }
        else ask(k === 'add' ? '新增快速回覆' : '編輯（清空就是刪除）', k === 'add' ? '' : x[i], 300, function (t) { if (k === 'add') { if (t) x.push(t); } else if (t) x[i] = t; else x.splice(i, 1); Q.setCfg({ tpl: x.slice(0, 40) }, '改了快速回覆'); ctl.set(html()); wire2(); }, true);
      } }); wire2();
    }
    function drafts() {
      var st = W.draftStore('direct', 4000), l = keys().map(function (k) { return { k: k, t: k === S().who ? S().draft : st.get(convId(k)) }; }).filter(function (x) { return String(x.t || '').trim(); });
      var ctl = Q.sheet({ label: '草稿箱', html: '<div class="yq-h"><b>草稿箱</b><p>每段聊天沒送出的話</p></div>' + (l.map(function (x) { return '<button type="button" class="yq-li" data-q="go" data-v="' + esc(x.k) + '">' + av(x.k) + '<span><span class="t1">' + esc(nm(x.k)) + '</span><small class="t1">' + esc(x.t) + '</small></span></button>'; }).join('') || '<p class="yq-none">沒有草稿</p>'), act: function (k, b) { ctl.close(); inst.openChat(b.getAttribute('data-v')); } });
    }
    // ---- 本次不記憶（沿用聊天設定的三種記憶方式） ----
    function ghost() {
      var who = S().who, c = convOf(who); if (!c) return; var st = obj(c.settings), cur = st.noRecall ? 'iso' : st.quiet ? 'on' : 'off';
      var O = [['off', '照常記得', 'TA 會記住你們聊的'], ['on', '這次不留下來', 'TA 記得以前的事，接下來聊的不寫進記憶'], ['iso', '臨時聊天', '不寫進記憶，也想不起別處的事']];
      var ctl = Q.sheet({ label: '這段對話的記憶', html: '<div class="yq-h"><b>接下來聊的，要記得嗎？</b><p>隨時可以換回來，聊天紀錄都在</p></div>' + O.map(function (o) { return '<button type="button" class="yq-li" data-q="s" data-v="' + o[0] + '" aria-pressed="' + (cur === o[0]) + '"><span>' + o[1] + '<small>' + o[2] + '</small></span>' + (cur === o[0] ? svg('M4 12.500l5 5L20 6.500') : '') + '</button>'; }).join(''), act: function (k, b) {
        var v = b.getAttribute('data-v'), s = { quiet: v !== 'off', noRecall: v === 'iso' };
        api('/api/conversations/' + encodeURIComponent(c.id), { method: 'PUT', body: { settings: s } }).then(function () { c.settings = Object.assign({}, c.settings, s); flash(v === 'off' ? 'TA 會照常記得' : v === 'on' ? '接下來聊的不會留下來' : '臨時聊天開始'); ctl.close(); redraw(); }, function (e) { flash('沒有改成功：' + e.message); });
      } });
    }
    // ---- 存檔：用分支留一份完整的文字副本，不離開現在這條線 ----
    function lastBranchPoint(who) {
      const list=(S().threads || {})[who] || [];
      for (let i=list.length-1;i>=0;--i) {
        const m=list[i];
        if (/^m_/.test(String(m.sid || '')) && String(m.text || '').trim() && !m.recalled &&
            !m.rejected && inst.__live?.canBranch?.(m)!==false) return m;
      }
      return null;
    }
    function save(name) {
      var who = S().who, c = convOf(who), m = lastBranchPoint(who);
      if (!c || !m) { flash('還沒有可以存的對話'); return; }
      var d = new Date(), p = function (n) { return ('0' + n).slice(-2); }, t = Q.cut(name || '存檔 ' + (d.getMonth() + 1) + '/' + d.getDate() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()), 48);
      if (!inst.__live?.saveBranch) { flash('聊天元件尚未就緒，請重新開啟聊天'); return; }
      inst.__live.saveBranch(who,m.sid,t,false);
    }
    function menuRun(k, m) { if (!inst.__xmRun) { flash('還在載入，等一下再試'); return; } var who = S().who; inst.__xmRun(k, null, who, m, m && m.sid, m && m.text || '', chOf(who)); }

    // ================= 執行：工具列、工具箱、全域搜尋、快捷鍵、斜線指令都走這裡 =================
    var GO = { fav: 'Favorites.html', closet: 'Closet.dc.html', album: 'Album.html', lang: 'Academy.html' };
    function run(k, a) {
      var T = Q.TOOLS[k]; if (!T) return false;
      if (T.w === 'chat' && !inChat() && k !== 'swit' && k !== 'draft' && k !== 'tabs' && k !== 'more') { switcher(); flash('先選一段聊天'); return false; }
      var who = S().who, X = inst.__xops, m, V = {
        theme: function () { strip(who); }, look: function () { inst.setState({ prof: false }); inst.lkOpen(); }, note: function () { panel(who, 'name'); }, sig: function () { openSig(who); }, panel: function () { panel(who); }, more: function () { host('hub'); }, swit: switcher, tabs: function () { swT = 'tabs'; switcher(); }, tpl: templates, draft: drafts, ghost: ghost,
        memory: function () { inst.__openMemory ? inst.__openMemory(who) : W.go('Memory.html'); }, model: function () { inst.__chatSettings ? inst.__chatSettings(who) : W.go('AI.html'); },
        voice: function () { W.go('Voice.html#c=' + encodeURIComponent(idOf(who))); }, world: function () { inst.__xch ? inst.__xch.list(who) : menuRun('branches'); }, search: function () { inst.__xmSearch ? inst.__xmSearch(a || '', who) : flash('搜尋還在載入'); },
        save: function () { save(a); }, branch: function () { m = lastBranchPoint(who); m ? menuRun('branch', m) : flash('還沒有對話可以分支'); }, translate: function () { var t = a || String(S().draft || '').trim(); if (!t) { flash('先在輸入框寫要翻譯的字'); return; } window.ywTranslateDraft(t); },
        cont: function () { m = turn(who); m && X && X.canCont(who, m) ? X.cont({ who: who, m: m }) : flash('現在沒有可以接著寫的回覆'); }, regen: function () { m = turn(who); m ? menuRun('redo', m) : flash('還沒有 TA 的回覆'); }, cal: function () { inst.__chatCalendar(who); },
        last: function () { var p = obj(Q.local().lr)[convId(who)]; p ? goMsg(p.sid) : flash('上次就停在最新的地方'); }, shot: function () { m = lastSid(who); m && X ? X.shot({ who: who, m: m }) : flash('還沒有訊息可以截'); }, multi: function () { m = lastSid(who); m && X ? X.multi({ who: who, m: m }) : flash('還沒有訊息可以選'); },
        newnote: function () { ask('新筆記', a || '', 4000, function (t) { if (t) window.ywLocalDraftNote('/note ' + t, flash); }, true); }, plan: function () { plan(''); }
      };
      if (V[k]) { V[k](); return true; }
      if (GO[k]) { W.go(GO[k]); return true; }
      return host(k, idOf(who));
    }
    function lastSid(who) { var th = (S().threads || {})[who] || []; for (var i = th.length - 1; i >= 0; i--) if (/^m_/.test(String(th[i].sid || '')) && th[i].from !== 'sys' && String(th[i].text || '').trim()) return th[i]; return null; }
    function turn(who) { var th = (S().threads || {})[who] || []; for (var i = th.length - 1; i >= 0; i--) if (th[i].from === 'npc' && th[i].turn && th[i].sid) return th[i]; return null; }

    // ================= 訊息變成別的東西 =================
    function todo() { return window.YWTodoCore ? Promise.resolve(window.YWTodoCore) : W.loadScript('todo-core.js').then(function () { return window.YWTodoCore; }); }
    function plan(t) {
      var d = new Date(Date.now() + 3600000); d.setMinutes(0, 0, 0); var iso = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
      var ctl = Q.sheet({ label: '新增日程', html: '<div class="yq-h"><b>新增日程</b></div><input class="yq-in" data-first data-f="t" maxlength="120" placeholder="要做什麼" value="' + esc(Q.cut(t, 60).replace(/\n/g, ' ')) + '"><label class="yq-l">時間</label><input class="yq-in" type="datetime-local" data-f="d" value="' + iso + '"><div class="yq-row2"><button type="button" class="yq-btn" data-q="close">取消</button><button type="button" class="yq-btn p" data-q="ok">加入</button></div>', act: function () {
        var n = ctl.body.querySelector('[data-f="t"]').value.trim(), w = ctl.body.querySelector('[data-f="d"]').value; if (!n || !w) { flash('寫下要做什麼和時間'); return; }
        todo().then(function (T) { return T.add(W, { title: n, note: t && t !== n ? Q.cut(t, 500) : undefined, due: w }); }).then(function () { ctl.close(); flash('加進日程了'); }, function (e) { flash('沒有加成功：' + (e.message || '再試一次')); });
      } });
    }
    function convert(c) {
      var t = c.txt || '', id = idOf(c.who), X = inst.__xmApi; if (X) X.closeSheet();
      var L = [['note', 'newnote', '筆記', '存進備忘錄'], ['todo', 'draft', '待辦', '加一件要做的事'], ['plan', 'plan', '日程', '排一個時間'], ['word', 'lang', '單字卡', '正面這句，背面自己寫'], ['quote', 'fav', '角色語錄', '收進摘句本'], ['sum', 'memory', '劇情摘要', '用 AI 整理這段聊天，照聊天計價'], ['shot', 'shot', '長截圖', '從這則開始選'], ['cf', 'tag', '角色名片欄位', '放進 TA 的自訂欄位']];
      if (!c.sid) L = L.filter(function (x) { return x[0] !== 'quote' && x[0] !== 'shot'; });
      var ctl = Q.sheet({ label: '把這則變成', html: '<div class="yq-h"><b>把這則變成</b><p style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">' + esc(t) + '</p></div>' + L.map(function (x) { return '<button type="button" class="yq-li" data-q="' + x[0] + '"><span class="ic">' + svg(Q.P[x[1]]) + '</span><span>' + x[2] + '<small>' + x[3] + '</small></span></button>'; }).join(''), act: function (k) {
        ctl.close();
        if (k === 'note') window.ywLocalDraftNote('/note ' + t, flash);
        else if (k === 'todo') ask('待辦', Q.cut(t.replace(/\n/g, ' '), 60), 120, function (n) { if (n) todo().then(function (T) { return T.add(W, { title: n }); }).then(function () { flash('加進待辦了'); }, function (e) { flash('沒有加成功：' + e.message); }); });
        else if (k === 'plan') plan(t);
        else if (k === 'word') ask('單字卡的背面', '', 200, function (b) { var w = arr(Q.cfg().words); Q.setCfg({ words: [[Q.cut(t, 200), b || '', Date.now(), id]].concat(w).slice(0, 300) }, '加了一張單字卡'); flash('在快捷中心的「單字卡」裡'); }, true);
        else if (k === 'quote') menuRun('book', c.m); else if (k === 'sum') W.go('MemFile.html#sum&c=' + encodeURIComponent(id)); else if (k === 'shot') inst.__xops && inst.__xops.shot({ who: c.who, m: c.m });
        else ask('欄位名稱', '', 12, function (n) { if (n) { Q.setChar(id, { cf: arr(Q.char(id).cf).concat([[n, Q.cut(t, 60)]]).slice(0, 12) }, '加了自訂欄位「' + n + '」'); flash('放進名片了'); } });
      } });
    }
    inst.__xmExt = (inst.__xmExt || []).concat([{ key: 'yqto', icon: Q.P.short, label: function (c) { return c.txt ? '變成…' : ''; }, run: convert }]);

    // ================= 手勢（聊天室頂端） =================
    var held = false;   // 剛剛是長按：放開那一下不要再當成點
    document.addEventListener('pointerdown', function () { held = false; }, true);
    document.addEventListener('click', function (e) {
      var t = e.target; if (!t.closest || !inChat()) return;
      if (t.closest('.cr-who-s') && Q.cfg().ges.sig !== 'off') { e.preventDefault(); e.stopPropagation(); openSig(S().who); return; }
      if (t.closest('.cr-room .cr-look')) { e.preventDefault(); e.stopPropagation(); if (!held) quick(); }
    }, true);
    Q.hold(document, '.cr-who-av, .cr-who-n, .cr-room .cr-look, .qp-t', function (n) {
      if (!inChat()) return; held = true;
      if (n.classList.contains('cr-who-av')) panel(S().who); else if (n.classList.contains('cr-who-n')) panel(S().who, 'name'); else { shutQuick(); editQuick(true); }
    });

    // ================= 斜線指令 =================
    inst.__quickSlash = {
      theme: function () { run('theme'); }, name: function (t) { if (t) { if (!saved(Q.setRemark(idOf(S().who), t))) return false; flash('備註改好了'); redraw(); } else run('note'); }, sign: function (t) { if (t) { if (Q.len(t) > Q.SIG_MAX) { flash('簽名最多 200 字'); return false; } if (!saved(Q.setSig(idOf(S().who), t))) return false; flash('簽名改好了'); redraw(); } else run('sig'); },
      avatar: function () { panel(S().who, 'av'); }, status: function (t) { if (t) { var p = Array.from(t), e = /\p{Extended_Pictographic}/u.test(p[0]) ? p.shift() : ''; if (!saved(Q.setChar(idOf(S().who), { st: { e: e, t: Q.cut(p.join('').trim(), 16) } }, '改了狀態'))) return false; redraw(); } else panel(S().who, 'st'); },
      voice: function () { run('voice'); }, save: function (t) { save(t); }, branch: function () { run('branch'); }, tools: function () { host('hub'); }, balance: function () { host('balance'); }, export: function () { W.go('Files.html'); }, help: function () { host('slash'); },
      mute: function (t) { var h = parseFloat(t); if (t && !(h > 0 && h <= 720)) { flash('例如 /mute 8，代表 8 小時'); return false; } t ? setMute(S().who, h * 3600000) : panel(S().who, 'mute'); }
    };

    Q.on(function (k, why) {
      // Recents and reading positions are read when a shortcut runs. They
      // don't change any bubbles, toolbars or profile details in this room.
      if (why==='ops' || (k===Q.KEYS.local && why==='chat-visit')) return;
      if(!k || k===Q.KEYS.chars || k===Q.KEYS.cfg)themeDirty=true;
      if (k === 'warmth.chat.look' && why === 'undo') { try { var L = JSON.parse(localStorage.getItem('warmth.chat.look')); if (L) inst.setState({ look: L }); } catch (e) { /* 略過 */ } }
      pendK='';
      if(front)redraw();else pendingPaint=true;
    });
    // 所有聊天一起找：回列表，把字放進上面的搜尋框
    function findAll(q) { inst.setState({ view: 'inbox' }); setTimeout(function () { var i = document.getElementById('wx-q'); if (!i) { flash('搜尋還在載入'); return; } i.value = q; i.dispatchEvent(new Event('input', { bubbles: true })); }, 320); }
    function fs(v) { var was = (S().look && S().look.fs) || 'm'; if (v && v !== was) inst.lookSet(function (L) { L.fs = v; return L; }, { one: true }); return was; }
    window.YWQuickChat = { run: run, quick: quick, find: findAll, fs: fs, panel: panel, sig: openSig, strip: strip, card: card, tab: tab, switcher: switcher, reflectMute: reflectMute, setMute: setMute, setPin: setPin, nm: nm, sigText: function (k) { return Q.sigLine(idOf(k), origSig(k), { conv: convId(k) }); },
      who: function (idsOnly) { return inChat() ? { key: S().who, id: idOf(S().who), name: idsOnly ? '' : nm(S().who), conv: convId(S().who) } : null; }, people: function () { return keys().map(function (k) { return { k: k, id: idOf(k), name: nm(k), orig: chOf(k).name, sig: sig(k).t }; }); }, open: function (k) { inst.openChat(k); },
      ids: { idOf: idOf, convId: convId, keys: keys, origSig: origSig, av: av, relOf: function (k) { return relOf(chOf(k)); }, pinned: pinned }, get previewing() { return !!TH; } };
    try { document.dispatchEvent(new CustomEvent('yq:ready')); } catch (e) { /* 略過 */ }
    redraw();
  });
})();
