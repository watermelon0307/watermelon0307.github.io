/* WARMTH OS 資料轉接器
   把設計稿畫面（os/*.dc.html）接上 App 本體的真資料。只在完整 App 裡（WOS.live）生效；
   單獨打開畫面時一律維持原型行為。每個轉接器：WOS.adapt('畫面名', function (inst, WOS) { ... })
   inst 是畫面的 Component（設計稿的邏輯類別），可以改它的常數表、呼叫 setState、覆寫方法。 */
(function () {
  'use strict';
  // 撥出電話時，後端會回 TA 接起來的第一句（line）。通話畫面是舊 App 的路由，拿不到這個值，
  // 所以先放進 sessionStorage（同一個分頁的 iframe 共用），通話畫面讀到就顯示並念出來。
  function keepLine(callId, line) {
    if (!callId || !line) return;
    try { sessionStorage.setItem('yw.call.line.' + callId, String(line)); } catch (e) { /* 略過 */ }
  }

  var W = window.WOS;
  if (!W) return;
  var LIVE = !!W.live;

  // Home computes its layout in its class fields, before the first W.adapt
  // callback. Install the extra builtins at that boundary so custom folders,
  // hidden icons and dock slots survive both a cold start and a storage event.
  if (W.page === 'Home' && window.WarmthIcons) {
    var attachHome = W.attach;
    W.attach = function (home) {
      var load = home.loadLay, original = home.mktIds;
      var apps = window.WarmthIcons.APPS;
      var extra = Object.keys(apps).filter(function (key) { return !!apps[key].market; });
      if (typeof load === 'function' && typeof original === 'function') {
        home.mktIds = function () { return Array.from(new Set(original.call(this).concat(extra))); };
        home.loadLay = function () {
          var list = this.A;
          extra.forEach(function (key) {
            if (list[key]) return;
            var app = apps[key], c = parseInt(app.c[0].slice(1), 16);
            list[key] = {
              n: app.n, k: app.k, href: app.market, g: app.g, d: app.d,
              glow: 'rgba(' + (c >> 16) + ',' + ((c >> 8) & 255) + ',' + (c & 255) + ',.32)'
            };
          });
          // Registration must precede readDesktop. Otherwise a saved Flow
          // tile looks invalid on first paint and its sequence resets. The
          // same mounted scene can keep this catalog for future reloads.
          if (!prepared.has(this) && this.readDesktop && this.revealWidgets) {
            installFlow(this);
            mergeHome(this);
            prepared.add(this);
          }
          return load.apply(this, arguments);
        };
      }
      return attachHome.call(this, home);
    };
  }

  // ---------- 撥出：先響回鈴（鈴聲在按下撥號的同一個手勢裡開始），至少響一陣再接通；響鈴中掛斷是真的取消 ----------
  function topRing() { try { return window.top.YWRing || null; } catch (e) { return null; } }
  function ringMs(ch) {
    var ms = 2800 + Math.random() * 1600;
    var busy = String((ch && (ch.status || ch.presence || (ch.data && (ch.data.presence || ch.data.status)))) || '');
    if (/busy|sleep|work|away|忙|睡|上班|上課/.test(busy)) ms += 2200;
    return Math.min(6000, ms);
  }
  // A call that started in a previous profile must not dispatch new
  // requests against its replacement, even if the old host ignores abort.
  const dialing=new Set();
  const dialScope=LIVE && (W.page==='Home' || W.page==='Main') ? new AbortController() : null;
  const dialOwner=dialScope && W.draftOwner?.();
  const canDial=()=>!dialScope || (!dialScope.signal.aborted &&
    W.isCurrentProfile?.()!==false && dialOwner===W.draftOwner?.());
  if (dialScope) W.onOwnerChange?.(()=>{
    dialScope.abort();
    for (const stop of dialing) stop();
  });
  // Unanswered calls can leave a transient call marker. Only clean up the
  // marker for this exact call and only while its original owner is active.
  async function endQuiet(callId,characterId,receipt) {
    if (!canDial()) return;
    const signal=dialScope?.signal;
    try {
      const path='/api/calls/'+encodeURIComponent(callId)+'/end';
      if (receipt) {
        await W.api(path,{body:{cancelDial:receipt},signal});
        return;
      }
      // A mixed-version shell may still be running the legacy end route.
      await W.api(path,{body:{},signal});
      if (!canDial()) return;
      const convs=await W.api('/api/conversations',{signal});
      const conv=Array.isArray(convs) && convs.find(c=>c.type==='direct' && c.members?.[0]===characterId);
      if (!conv || !canDial()) return;
      const rows=await W.api('/api/conversations/'+encodeURIComponent(conv.id)+'/messages?limit=8',{signal});
      if (!canDial() || !Array.isArray(rows)) return;
      for (const m of rows) {
        if (!canDial()) return;
        if (m?.kind==='call' && m.meta?.callId===callId)
          await W.api('/api/messages/'+encodeURIComponent(m.id),{method:'DELETE',signal});
      }
    } catch (err) {
      if (canDial()) console.warn('[WOS] 未能完成取消通話的清理',err?.status || 'offline');
    }
  }
  function ringOut(o) {
    if (!canDial()) return null;
    const R=topRing(),t0=Date.now(),minMs=ringMs(o.ch);
    const opening=new AbortController();
    let h=null,call=null,receipt,closed=false,postTimer,openTimer;
    function finish(connected) {
      if (closed) return false;
      closed=true;
      clearTimeout(postTimer);
      clearTimeout(openTimer);
      dialing.delete(onPark);
      window.removeEventListener('wos:park',onPark);
      window.removeEventListener('wos:discard',onPark);
      try { h?.stop(connected); } catch {}
      return true;
    }
    function cancel() {
      if (!finish(false)) return false;
      opening.abort();
      if (call) endQuiet(call.id,o.ch.id,receipt);
      return true;
    }
    function onPark() {
      if (cancel()) o.hide();
    }
    try { window.top.YWAudioUnlock?.(); } catch {}
    try { if (R) { R.unlock(); h=R.play('out',o.ch.id); } } catch {}
    dialing.add(onPark);
    window.addEventListener('wos:park',onPark);
    window.addEventListener('wos:discard',onPark);
    o.show();
    // Keep the original short cancellation window before creating a call.
    postTimer=setTimeout(async()=>{
      if (closed) return;
      if (!canDial()) return onPark();
      try {
        const r=await W.api('/api/calls',{body:{characterId:o.ch.id,reserveDial:true,...(o.video?{video:true}:{})},signal:opening.signal});
        receipt=r?.dialReceipt;
        call=r?.call || r;
        if (!call?.id) throw new Error('對方沒有接通');
        if (closed) return endQuiet(call.id,o.ch.id,receipt);
        if (!canDial()) return onPark();
        openTimer=setTimeout(()=>{
          if (!canDial()) return onPark();
          if (!finish(true)) return;
          o.hide();
          o.open(call,r?.line);
        },Math.max(0,minMs-(Date.now()-t0)));
      } catch (err) {
        if (!finish(false)) return;
        o.hide();
        if (canDial()) o.fail(err?.message || '撥不出去');
      }
    },700);
    return {cancel};
  }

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
  function slotKey(ch) { return Object.hasOwn(SLOT,ch.name) ? SLOT[ch.name] : ('c' + String(ch.id).replace(/[^\w]/g, '').slice(-12)); }
  /** 設計稿的角色名單（WHO 之類）換成 App 裡真的角色之後：Object.keys 只列真的；找不到的代號回一個「已刪除」的樣子，畫面不會因為某個舊欄位還指著示範角色而出錯 */
  function demoSafe(base, ghost) {
    if (typeof Proxy !== 'function') return base;
    return new Proxy(base, { get: function (t, k) { return (k in t || typeof k !== 'string' || k === 'then' || k === 'toJSON') ? t[k] : ghost; } });
  }
  W.demoSafe = demoSafe;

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

  // ============================================================
  // 主畫面：合併的 App 只留一個入口（另一個從裡面進）
  //   餘溫大富翁 → 桌遊俱樂部「經營競爭」那一格；餘溫商城＋虹幣錢包 → 「錢包」（同一頁的分頁）；
  //   心象美術館 → 記憶館第七座展廳；辯論社 → 圓桌會議第五個分頁。
  //   存過的排列會自己濾掉不見的 App（loadLay 只留 A 裡有的），所以重排一次就好；要比其他主畫面轉接器先跑。
  // ============================================================
  // Flow Studio is opt-in in the normal widget library. Keep project names
  // and IDs out of the home-screen layout and sync payload.
  var prepared = new WeakSet();
  function installFlow(inst){
    if(!inst || !inst.WT || !Array.isArray(inst.WORDER) || typeof inst.wVM!=='function'||inst.WT.flow)return;
    inst.WT.flow=['Flow Studio','s','預覽並啟動釘選的工作流','M3 3h6v6H3zM15 15h6v6h-6zM9 6h6q3 0 3 3v6','#377EF5','Flow.html#launch'];
    inst.WORDER=inst.WORDER.concat('flow');
    var original=inst.wVM;
    inst.wVM=function(x){
      var view=original.apply(this,arguments);
      if(x.k==='flow'){
        view.isQuote=true;
        view.qt={text:'Flow Studio'};
        view.aria='Flow Studio，預覽釘選的工作流';
      }
      return view;
    };
    var css=document.createElement('style');
    css.textContent='.wk-flow .wqt{display:flex;flex-direction:column;gap:6px;font-size:17px;font-weight:700;line-height:1.15}.wk-flow .wqt::before{content:"";display:block;width:36px;height:36px;border-radius:13px;background:url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 36 36\'%3E%3Cpath d=\'M8 8h7v7H8zM21 21h7v7h-7zM15 11.5h6q3.5 0 3.5 3.5v6M11.5 15v6q0 3.5 3.5 3.5h6\' stroke=\'white\' stroke-width=\'2\' fill=\'none\' stroke-linejoin=\'round\'/%3E%3C/svg%3E") center/cover,linear-gradient(128deg,#3488ff,#2960e8) center/cover;box-shadow:0 5px 15px #236cf531}.wk-flow .wqt::after{content:"啟動工作流  ›";font-size:12px;font-weight:500;opacity:.8}';
    document.head.appendChild(css);
  }

  var HOME_MERGED = { tycoon: 'games', werewolf: 'games', store: 'wallet', gallery: 'memory', debate: 'roundtable' };
  function mergeHome(inst) {
    Object.keys(HOME_MERGED).forEach(function (k) { delete inst.A[k]; });
    // 桌面、搜尋、資料夾共用目錄，不改設計稿及使用者儲存的排版。
    var bluu = window.WarmthDesk?.app('bluu');
    if (bluu) inst.A.bluu = bluu;
    if (inst.A.wallet) { inst.A.wallet.n = '錢包'; inst.A.wallet.href = 'Store.html#wallet'; }
    if (inst.A.photos) inst.A.photos.href = 'Album.html';   // 相簿：新的原生相簿（os/Album.html），舊的設計稿 Photos.dc.html 不再從主畫面進
    if (inst.DEF && Array.isArray(inst.DEF.pages)) inst.DEF.pages = inst.DEF.pages.map(function (p) { return p.filter(function (k) { return !!inst.A[k]; }); });
  }
  W.adapt('Home', function (inst) {
    if (!inst || !inst.A) return;
    // Categories initialize after the layout. Older templates and a
    // partial load without the icon library still use this late path.
    if (!prepared.has(inst)) {
      installFlow(inst);
      mergeHome(inst);
    }
    if (inst.A.bluu && inst.CATS) inst.CATS.bluu = 'l';
    if (prepared.has(inst) || typeof inst.loadLay !== 'function') return;
    try {
      var r = inst.loadLay();
      if (inst.revealWidgets && !inst.fitWidgets) inst.revealWidgets(r);
      inst.setState({ L: r.L, F: r.F, lib: r.lib, fseq: r.fseq, wl: r.wl, wseq: r.wseq });
      // Opening a restored layout must not count as a local edit. loadLay
      // normalizes it for display. Explicit desktop changes still call saveLay.
    } catch (e) { console.warn('[WOS] home merge', e); }
  });

  // 主畫面：相簿把照片放成桌面小工具（寫 warmth.home.widgets）時，主畫面馬上換上新的小組件
  W.adapt('Home', function (inst) {
    if (!inst || inst.readDesktop || typeof inst.wLoad !== 'function') return;
    window.addEventListener('storage', function (e) {
      if (e.key !== 'warmth.home.widgets' || inst.state.edit) return;   // 正在編輯桌面時不打斷
      try { var r = inst.wLoad(); inst.setState({ wl: r.wl, wseq: r.wseq }); } catch (er) { /* 略過 */ }
    });
  });

  // ============================================================
  function homeVisible() {
    return !document.hidden && !document.documentElement.matches('.wos-parked,.wos-covered');
  }
  function homeLifetime(show,hide) {
    for (const ev of ['visibilitychange','wos:hidden','wos:shown','wos:covered','wos:uncovered'])
      document.addEventListener(ev,()=>homeVisible()?show():hide());
  }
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
    // 徽章不訂閱無關的資料，不為每個角色下載一份完整信箱。
    let controller=null, pending=true, retired=false, timer, sequence=0;
    function widget({incoming,sent}) {
      if (incoming) {
        const d=new Date(incoming.createdAt);
        const when=d.toDateString()===new Date().toDateString()?'今天':(d.getMonth()+1)+' 月 '+d.getDate()+' 日';
        return {t:incoming.name+' 寄來一封信',s:(incoming.readAt!=null?'已經讀過':'還沒拆開')+' · '+when};
      }
      return sent ? {t:'寫給 '+sent+' 的信',s:'已寄出 · 等 TA 回信'} :
        {t:'信箱還是空的',s:'寫一封信給 TA 吧'};
    }
    function clear() {
      clearTimeout(timer); timer=null;
      sequence++;
      controller?.abort();
      controller=null;
    }
    async function update() {
      if (!pending || retired || !homeVisible() || W.isCurrentProfile?.()===false) return;
      clear();
      pending=false;
      const version=sequence;
      const ctrl=controller=new AbortController();
      try {
        const value=await W.api('/api/home/badges',{signal:ctrl.signal});
        if (version!==sequence || retired || W.isCurrentProfile?.()===false) return;
        const mail=widget(value);
        if (inst.A?.chat?.badge===value.chat && inst.A?.mail?.badge===value.unread &&
            inst.wosMail?.t===mail.t && inst.wosMail?.s===mail.s) return;
        if (inst.A?.chat) inst.A.chat.badge=value.chat;
        if (inst.A?.mail) inst.A.mail.badge=value.unread;
        inst.wosMail=mail;
        W.refresh();
      } catch (err) {
        if (!ctrl.signal.aborted && !retired && version===sequence) {
          pending=true;
          if (!inst.wosMail) {
            inst.wosMail={t:'信箱暫時無法更新',s:'開啟信箱重試'};
            W.refresh();
          }
          console.warn('[WOS] home badges',err?.status || 'offline');
        }
      } finally { if (controller===ctrl) controller=null; }
    }
    function refresh() {
      if (retired) return;
      pending=true;
      if (!timer && homeVisible()) timer=setTimeout(()=>{timer=null; update();},48);
    }
    W.on(ev=>{
      if (ev?.type==='message' || ev?.type==='messages_removed' || ev?.type==='inbox_read' ||
          ev?.type==='refresh' && (!ev.scope || /^(all$|conversations?($|:)|messages?:|chat:|letters:|characters?($|:)|relation(ship)?:)/.test(ev.scope))) refresh();
    });
    homeLifetime(()=>{ if (pending) refresh(); },()=>{
      if (controller) pending=true;
      clear();
    });
    function stopHome() {
      retired=true;
      clear();
      if (dialRing) { dialRing.cancel(); dialRing=null; }
      realChar=Object.create(null);
    }
    window.addEventListener('wos:discard',stopHome);
    W.onOwnerChange?.(()=>{
      stopHome();
      if (inst.A?.chat) inst.A.chat.badge=0;
      if (inst.A?.mail) inst.A.mail.badge=0;
      inst.wosMail=null;
      inst.retireHomePhone?.();
      inst.setState({phone:false,contact:null,call:null,rec:[],missed:0,dial:'',
        qm:false,qtext:'',sent:null,pipD:null,vid:false,secs:0,toast:{text:'',on:false}});
    });
    refresh();

    // 電話 App：打給 App 裡的角色時改用 App 本體的真通話（AI 語音）；其他號碼維持原型
    // New shells share the phone book supplied by demo-chars.js. Keep
    // the fallback for already cached pages that lack the shared adapter.
    var realChar = Object.create(null);
    if (!W.homePhone) W.api('/api/characters?view=phone').then(function (list) {
      if (retired || W.isCurrentProfile?.()===false) return;
      // 電話聯絡人換成 App 裡真的角色（os/demo-chars.js 用同一套代號）：每一位都打真通話
      (Array.isArray(list) ? list : []).forEach(function (c) { if (c && c.id && c.name && c.kind !== 'npc') realChar[slotKey(c)] ||= c; });
    }).catch(function () {});
    var origDial = inst.dialOut, dialRing = null;
    if (typeof origDial === 'function') {
      // 響鈴畫面用電話 App 原本的「正在撥號」；響完才接到真通話
      inst.dialOut = function (k, num, video) {
        if (retired || W.isCurrentProfile?.()===false) return;
        // A stale list can remain visible while it refreshes. Never route
        // a call by a slot from before a delete, rename or profile change.
        if (k && W.homePhone && inst.wosPhone?.canDial?.()===false) {
          W.toast(inst.wosPhone.status==='error'?'請先重新載入聯絡人':'聯絡人更新中，請稍後再撥');
          return;
        }
        var ch = k && (W.homePhone ? inst.wosPhone?.rows.get(k) : realChar[k]);
        if (k && W.homePhone && !ch) { W.toast('請重新選擇聯絡人'); return; }
        if (!ch) return origDial.call(inst, k, num, video);
        if (dialRing || inst.state.call) return;
        dialRing = ringOut({
          ch: ch, video: video === true,
          show: function () { inst.setState({ contact: null, outN: (inst.state.outN || 0) + 1, secs: 0, mute: false, spk: !!video, vid: !!video, qm: false, pipD: null, call: { k: k, num: num, dir: 'out', phase: 'ring' } }); },
          hide: function () { dialRing = null; inst.setState({ call: null, vid: false, qm: false }); },
          fail: function (m) { W.toast(m); },
          open: function (call, line) {
            keepLine(call.id, line);
            try { if (video === true) sessionStorage.setItem('yw.call.video', String(call.id)); else sessionStorage.removeItem('yw.call.video'); } catch (e) { /* 略過 */ }
            W.openApp('#/call/' + encodeURIComponent(call.id));
          }
        });
      };
      var origHang = inst.hangup;
      if (typeof origHang === 'function') inst.hangup = function () {
        if (dialRing) { dialRing.cancel(); dialRing = null; }
        return origHang.apply(inst, arguments);
      };
    }
  });

  // ============================================================
  // 主畫面：「TA 的近況」「TA 的心情」小組件的真資料（Home.dc.html 的 lifeRow／mood 呼叫 inst.wosLife）
  //   近況：GET /api/characters/:id/schedule?peek=1 —— 只看今天已經排好的行程；還沒排就回空的，不替 TA 排、不呼叫 AI、不寫資料庫
  //         ＋同一個回應的 sim（生活模擬的「此刻」，只讀），畫面寫「行程：…・此刻：…（模擬）」
  //   心情：GET /api/characters/:id/state —— 角色設定「不顯示心情」時後端不給表情，這裡就只說「已設定不顯示心情」
  //   每位角色快取 10 分鐘（失敗 1 分鐘後再試）；主畫面看不到時不發請求；桌面上沒有這兩種小組件時不發請求
  // ============================================================
  W.adapt('Home', function (inst) {
    if (!LIVE || !inst || inst.wosLife) return;
    const TTL=10*60000, RETRY=60000, cache=new Map(), flying=new Map();
    let ended=false, era=0;
    const wants=kind=>!!inst.state?.wl?.some(w=>w.k===(kind==='sched' ? 'status' : 'mood'));
    const mins=t=>{ const m=/^(\d{1,2}):(\d{2})/.exec(String(t || '')); return m ? +m[1]*60 + +m[2] : null; };
    async function read(kind,id,signal) {
      const path='/api/characters/'+encodeURIComponent(id)+(kind==='sched' ? '/schedule?peek=1' : '/state');
      const v=await W.api(path,{signal});
      if (!v || typeof v!=='object' || v.error) throw new Error('格式不正確');
      if (kind==='mood') {
        if (v.enabled===false) return {st:'off'};
        // 後端只在 showMood 為真時給表情（跟聊天頁頁首同一個判斷）
        if (!v.emoji) return {st:'hidden'};
        return typeof v.label==='string' && v.label ? {st:'ok',label:v.label} : {st:'bad'};
      }
      if (v.locked) return {st:'locked',msg:typeof v.locked==='string' ? v.locked.slice(0,40) : ''};   // 關係還沒到：說到哪一階才看得到
      const rows=(Array.isArray(v.today) ? v.today : []).filter(r=>r && typeof r.activity==='string' && mins(r.time)!=null)
        .map(r=>({time:r.time,activity:String(r.activity).slice(0,40),place:String(r.place || '').slice(0,24),busy:!!r.busy}));
      if (!rows.length) return {st:v.unreadable?.today ? 'bad' : 'none'};
      // 沒有 source＝AI 排的；local／fallback＝依職業與作息的規則排的
      // sim：生活模擬的「此刻」（後端 ywNowSim，只讀；太久沒算就沒有）→ 近況寫「行程：…・此刻：…（模擬）」（L3，跟記憶館、美術館同一種寫法）
      const sim=v.sim && typeof v.sim.label==='string' && v.sim.label ? {label:v.sim.label.slice(0,24)} : null;
      return {st:'ok',rows,clock:mins(v.clock),ai:!v.sources?.today,sim};
    }
    function fetchOne(kind,id,key) {
      const turn=era, ctrl=new AbortController();
      flying.set(key,ctrl);
      read(kind,id,ctrl.signal).then(r=>{
        if (ended || turn!==era || W.isCurrentProfile?.()===false) return;
        cache.set(key,Object.assign(r,{at:Date.now()}));
        W.refresh();
      },()=>{
        if (ended || turn!==era || ctrl.signal.aborted || W.isCurrentProfile?.()===false) return;
        cache.set(key,{st:'error',at:Date.now()});
        W.refresh();
      }).finally(()=>{ if (flying.get(key)===ctrl) flying.delete(key); });
    }
    inst.wosLife=function (k,kind) {
      const ch=inst.wosPhone?.rows?.get(k);
      if (!ch || (kind!=='sched' && kind!=='mood')) return {st:'loading'};
      const key=kind+':'+ch.id, c=cache.get(key), now=Date.now();
      const rolled=!!c && c.at>0 && c.st==='ok' && c.clock!=null && c.clock+Math.floor((now-c.at)/60000)>=1440;   // TA 那邊已經過了午夜：舊的一天不算
      const stale=!c || rolled || !c.at || now-c.at>=(c.st==='error' ? RETRY : TTL);
      if (stale && !flying.has(key) && !ended && homeVisible() && wants(kind) && W.isCurrentProfile?.()!==false)
        setTimeout(()=>{ if (!flying.has(key) && !ended && homeVisible()) fetchOne(kind,ch.id,key); },0);   // 不在畫面計算途中發請求
      return rolled ? {st:'loading'} : c || {st:'loading'};
    };
    function reset() { era++; flying.forEach(c=>c.abort()); flying.clear(); cache.clear(); }
    // 看不到主畫面：停掉還在路上的請求（回來時過期的會重抓）
    homeLifetime(()=>W.refresh(),()=>{ era++; flying.forEach(c=>c.abort()); flying.clear(); });
    // 角色改了設定（例如關掉「顯示心情」）或名單變了：畫面上的舊資料先留著（不閃「讀取中」），標成過期，下次畫面需要時重抓
    W.on(ev=>{
      if (ev?.type!=='refresh' || ev.scope && !/^(all$|characters?($|:))/.test(ev.scope)) return;
      era++; flying.forEach(c=>c.abort()); flying.clear();
      cache.forEach(c=>{ c.at=0; });
      W.refresh();
    });
    window.addEventListener('wos:discard',()=>{ ended=true; reset(); });
    W.onOwnerChange?.(()=>{ ended=true; reset(); });
  });

  // 聊天的好感等級和養成關係有不同的門檻。沿用原本每天第一次聊天 +1，
  // 以已落盤的私聊核對。warmth.aff.* 由 yw-idn 依帳號和身分隔離。
  const checkedAff = new Set(), unsavedAff = new Map();
  const affStorage = id => 'warmth.aff.' + id;
  const affDate = at => {
    const d = new Date(at);
    return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
  };
  function getAff(id) {
    if (!id) return null;
    if (unsavedAff.has(id)) return unsavedAff.get(id);
    try {
      const rec = JSON.parse(localStorage.getItem(affStorage(id)) || 'null');
      if (rec && rec.p!=null && Number.isFinite(+rec.p)) return {...rec,p:Math.max(0,Math.round(rec.p)),log:Array.isArray(rec.log)?rec.log:[]};
    } catch { /* 不影響開啟聊天 */ }
    return null;
  }
  function saveAff(id, rec) {
    if (!id || !W.isCurrentProfile()) return;
    try {
      localStorage.setItem(affStorage(id),JSON.stringify(rec));
      unsavedAff.delete(id);
    } catch { unsavedAff.set(id,rec); }
  }
  async function checkAff(id, conv, kin, current, exact=false, signal) {
    const full = !checkedAff.has(conv);
    const data = await W.api('/api/conversations/'+encodeURIComponent(conv)+'/days?view=affection'+(full?'':'&today=1')+(exact?'':'&preview=1'),{signal});
    if (!current() || !W.isCurrentProfile()) return;
    if (data?.characterId!==id || data.conversationId!==conv || !Array.isArray(data.days) ||
        (!Number.isInteger(data.today) && (exact || data.today!==null || !data.days.length)))
      throw Error('無法核對聊天日期');
    // 讀取結束才合併，保留這段期間由其他互動加上的點數。
    const rec=getAff(id) || {p:0,log:[]};
    const dates=new Set(Array.isArray(rec.chatDays)?rec.chatDays:[]);
    for (const item of rec.log) if (item?.n===1 && /^今天第一次和/.test(item.why)) dates.add(affDate(item.at));
    const added=[];
    for (const at of data.days) {
      if (rec.p+added.length>=500) break;
      const day=affDate(at);
      if (dates.has(day)) continue;
      dates.add(day);
      added.push({n:1,at,why:'當天首次私聊'});
    }
    if (added.length) {
      rec.p+=added.length;
      rec.at=Date.now();
      rec.kin=kin;
      rec.chatDays=[...dates];
      rec.log=added.slice(0,6).concat(rec.log).sort((a,b)=>b.at-a.at).slice(0,6);
      saveAff(id,rec);
    }
    checkedAff.add(conv);
    return {rec, today:data.today, credited:dates.has(data.day), untilMidnight:data.untilMidnight, saved:!unsavedAff.has(id)};
  }

  // ============================================================
  // 主畫面：「你和 TA」主卡（Home.dc.html 的 duo 小組件）的真資料
  //   展示哪一位：主卡設定（os/duo-cfg.js，localStorage warmth.home.duo.cfg）固定的那一位；沒固定就跟著最近一次一對一聊過天的角色（沒有就第一位）。
  //   認識天數從角色加進來那天算（跟 bond.js 一樣）；
  //   那一句話用角色自己的簽名／一句話介紹，沒有就用你綁定的關係稱號，再沒有就寫從哪一天開始。
  //   頭像：主卡設定裡「只給桌面用」的圖 → 你的個人頭像／角色自己的頭像（/uploads 的經 os/me-avatar.js 跟外殼拿回來換成 blob 網址）→ 都沒有才用名字的最後一個字。
  //   點兩個頭像（或編輯小組件時）打開主卡設定。
  // ============================================================
  W.adapt('Home', function (inst) {
    if (!LIVE || !inst) return;
    function pic(a) {
      a = typeof a === 'string' ? a.trim() : '';
      if (window.WarmthAvatar) return window.WarmthAvatar.src(a);
      if (!/^(https?:|data:image\/|blob:|\.?\/(?!uploads\/))/.test(a)) return Promise.resolve('');
      try { return Promise.resolve(new URL(a, window.top.location.href).href); } catch (e) { return Promise.resolve(''); }
    }
    var duoData = null, duoVersion=0, ended=false, duoDirty=true, pairRequest=null;
    function bondTitle(ch) { try { var b = JSON.parse(localStorage.getItem('warmth.bond.' + ch.id) || 'null'); return b && b.t ? String(b.t) : ''; } catch (e) { return ''; } }
    let installed=false, hasAffWidget=false, pairScripts;
    const updateDuo = debounce(async function () {
      if (!installed || !homeVisible() || !duoDirty || ended || W.isCurrentProfile?.()===false) return;
      if (!pairScripts) pairScripts=Promise.all([loadScript('together.js'),loadScript('me-avatar.js'),loadScript('duo-cfg.js')]);
      await pairScripts;
      if (!installed || !homeVisible() || !duoDirty || ended || W.isCurrentProfile?.()===false) return;
      duoDirty=false;
      const rev=++duoVersion;
      const request=pairRequest=new AbortController();
      const DC=window.WarmthDuo ? window.WarmthDuo.load() : {who:'recent',me:'',ch:{}};
      W.api('/api/home/pair?who='+encodeURIComponent(DC.who),{signal:request.signal}).then(function (r) {
        if (rev!==duoVersion || ended || W.isCurrentProfile?.()===false) return;
        const ch=r.character;
        if (!ch) { duoData=null; affCh=null; inst.wosDuo=null; inst.wosAff=null; W.refresh(); return; }
        const best=r.recent, bestConv=best?.conversationId || '', u=r.user || {}, d=ch.data || {};
        if (best?.id===ch.id) best.avatar=ch.avatar;
        var sig = String(d.signature || d.tagline || '').replace(/\s+/g, ' ').trim(), bt2 = bondTitle(ch), since = Number(ch.createdAt) || Date.now(), sd = new Date(since);
        var line = sig ? sig.slice(0, 40) : bt2 ? '你們是「' + bt2 + '」' : '從 ' + sd.getFullYear() + ' 年 ' + (sd.getMonth() + 1) + ' 月 ' + sd.getDate() + ' 日開始。';
        var meName = String(u.nickname || u.name || '你').slice(0, 10);
        duoData = { recentId: best ? best.id : '', me: { name: meName, raw: typeof u.avatar === 'string' ? u.avatar : '' } };
        return Promise.all([pic(DC.me || u.avatar), pic(DC.ch[ch.id] || ch.avatar), best ? pic(best.avatar) : '']).then(function (px) {
          if (rev!==duoVersion || ended || W.isCurrentProfile?.()===false) return;
          inst.wosDuo = {
            me: { name: meName, pic: px[0] },
            ch: { id: ch.id, name: String(ch.name || 'TA').slice(0, 10), pic: px[1], since: since },
            line: line
          };
          // 「好感度等級」小組件：最近聊天的那一位（要有一對一的聊天，點了才打得開「心情與好感」）＋這台裝置記下的好感度
          affCh = best ? { id: best.id, name: String(best.name || 'TA').slice(0, 10), pic: px[2], kin: !!(best.data && best.data.familyLock), conv: String(bestConv) } : null;
          setAff();
          W.refresh();
          // 主畫面先於聊天室開啟時，也能核對歷史。沒有放好感小組件時不查。
          if (affCh && hasAffWidget) {
            const a=affCh;
            return checkAff(a.id,a.conv,a.kin,()=>!ended && rev===duoVersion && affCh===a,false,request.signal).then(result=>{
              if (result && affCh===a && inst.wosAff?.p!==result.rec.p) { setAff(); W.refresh(); }
            }).catch(()=>{}); // 離線保留上次得分
          }
        });
      }).catch(function (e) {
        if (!request.signal.aborted) { duoDirty=true; console.warn('[WOS] home duo',e); }
      }).finally(()=>{if (pairRequest===request) pairRequest=null;});
    }, 160);
    function pauseDuo() {
      if (pairRequest) {
        duoDirty=true;
        duoVersion++;
        pairRequest.abort();
        pairRequest=null;
      }
    }
    function refresh() {
      if (ended) return;
      pauseDuo();
      duoDirty=true;
      if (installed && homeVisible()) updateDuo();
    }
    homeLifetime(()=>{if (duoDirty) refresh();},pauseDuo);
    // 主卡設定：點兩個頭像或在編輯小組件時打開（os/duo-cfg.js）；改了馬上重畫
    inst.openDuo = function () {
      Promise.all([loadScript('me-avatar.js'), loadScript('duo-cfg.js')]).then(function () {
        if (!window.WarmthDuo || !duoData) { W.toast('角色資料還在讀，等一下再試'); return; }
        W.api('/api/characters?view=duo').then(function (chars) {
          if (ended || !duoData || W.isCurrentProfile?.()===false) return;
          const list=chars.map(c=>({id:c.id,name:String(c.name || 'TA').slice(0,10),avatar:c.avatar}));
          window.WarmthDuo.open({chars:list,recentId:duoData.recentId,me:{name:duoData.me.name,raw:duoData.me.raw},changed:refresh});
        }).catch(()=>{ if (!ended) W.toast('讀取角色失敗，請稍後重試'); });
      });
    };
    // 好感度是聊天頁（adapters.js 的 Main）存在 localStorage「warmth.aff.<角色 id>」的；沒有紀錄就是 0（跟聊天頁一樣），不放假分數
    var affCh = null;
    function setAff() {
      if (!affCh) { inst.wosAff = null; return; }
      const rec=getAff(affCh.id);
      inst.wosAff = Object.assign({}, affCh, { p: rec && isFinite(rec.p) ? Math.max(0, Math.round(rec.p)) : 0, has: !!(rec && isFinite(rec.p)) });
    }
    // 「在一起的第一天」（os/together.js）：主卡上點日期就打開選日期的面板；選好或清除後主卡馬上換天數
    inst.openTogether = function (id, name) {
      loadScript('together.js').then(function () {
        if (window.WarmthTogether) window.WarmthTogether.open({ id: id, name: name, done: function () { W.refresh(); } });
      });
    };
    // An older cached Home has no widget lifecycle hook. Keep its eager path.
    inst.wosSyncPair=function () {
      if (ended) return;
      const needs=typeof inst.needsPair!=='function' || inst.needsPair();
      const needsAff=!!inst.state.wl?.some(w=>w.k==='aff');
      if (needs===installed && needsAff===hasAffWidget) return;
      installed=needs; hasAffWidget=needsAff;
      if (installed) refresh();
      else {
        pauseDuo();
        duoVersion++; duoDirty=true; duoData=null; affCh=null;
        inst.wosDuo=null; inst.wosAff=null;
      }
    };
    inst.wosSyncPair();
    W.on(function (ev) {
      if (ev?.type==='message' || (ev?.type==='refresh' && (!ev.scope || /^(all$|conversations?($|:)|characters?($|:)|profile$|user$)/.test(ev.scope)))) refresh();
    });
    window.addEventListener('wos:discard',()=>{ ended=true; pauseDuo(); });
    W.onOwnerChange?.(()=>{
      ended=true; pauseDuo(); duoVersion++; duoData=null; affCh=null; inst.wosDuo=null; inst.wosAff=null;
      W.refresh();
    });
    // 聊天頁在別的畫面改了好感、在一起的日期、你的頭像：同一個網域的 localStorage 會通知這一頁
    window.addEventListener('storage', function (e) {
      if (affCh && e.key === 'warmth.aff.' + affCh.id) { setAff(); W.refresh(); }
      else if (installed && e.key && e.key.indexOf('warmth.together.') === 0) W.refresh();
      else if (e.key === 'warmth.home.duo.cfg' || e.key === 'warmth.local.meav.at' || e.key === null) refresh();
    });
  });

  // ============================================================
  // 主畫面：套用 Icon 工坊的圖示風格與導入圖片（原型模式也有效）
  // ============================================================
  W.adapt('Home', function (inst) {
    var I = window.WarmthIcons;
    if (!I) return;
    var cfg, imgs, root = W.root();
    if (!root) return;
    var css = document.createElement('style');
    css.textContent =
      '.tile.wos-cu-on{background:none!important;box-shadow:none!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;overflow:visible!important}' +
      '.tile.wos-cu-on>svg{visibility:hidden!important}' +
      '.tile.wos-cu-on::before,.tile.wos-cu-on::after{display:none!important}' +
      '.tile>img.wos-cu{position:absolute;left:-7%;top:-7%;width:114%;height:114%;pointer-events:none;-webkit-user-drag:none;user-select:none;z-index:0}' +
      '.tile>.bdg{z-index:2}' +
      '.wos-nolabel .app>span:last-child{visibility:hidden!important}' +
      // 主畫面大時鐘的「粗襯線」（WarmthDidone＝Playfair Display Black，bridge.css）：比開場主題的細字規則更優先
      'html.wos-ckdid.wos-ckdid .wos-fit .tm{font-family:\'WarmthDidone\',\'Playfair Display\',Georgia,\'Noto Serif TC\',serif!important;font-weight:900!important;font-size:72px!important;position:relative;top:5px;letter-spacing:.01em!important;font-feature-settings:\'lnum\' 1}' +
      // 膽大黨套裝：App 名稱是白字粗黑邊（漫畫字），大時鐘粗斜體＋青／洋紅色差錯位
      'html.wos-ddd .wos-fit .app>span:last-child{color:#FFFFFF!important;font-weight:900!important;letter-spacing:.02em;text-shadow:1.6px 1.6px 0 #0B0B14,-1.2px -1.2px 0 #0B0B14,1.2px -1.2px 0 #0B0B14,-1.2px 1.2px 0 #0B0B14,0 1.6px 0 #0B0B14!important}' +
      'html.wos-ddd:not(.wos-ckdid) .wos-fit .tm{font-weight:900!important;font-style:italic;letter-spacing:-2px!important;color:#FFFFFF!important;-webkit-text-stroke:2.5px #0B0B14;paint-order:stroke fill;text-shadow:-4px -2px 0 #2CE6FF,4px 3px 0 #FF2E9A,7px 8px 0 #0B0B14!important}';
    document.head.appendChild(css);
    // 時鐘字體：warmth.home.clockfont＝didone（粗襯線）／sans（原本的細字）；沒設＝跟著圖示：手繪灰套裝用粗襯線（介面工作室「字體」分頁可以改）
    function clockFont() {
      if (!cfg) return;
      var k = ''; try { k = localStorage.getItem('warmth.home.clockfont') || ''; } catch (e) { k = ''; }
      var on = k === 'didone' || (k !== 'sans' && /^handdrawn/.test(cfg.style));
      document.documentElement.classList.toggle('wos-ckdid', on);
      document.documentElement.classList.toggle('wos-ddd', /^dandadan/.test(cfg.style));
    }
    window.addEventListener('storage', function (e) { if (e.key === 'warmth.home.clockfont') live ? clockFont() : reload(); });
    var names = Object.keys(I.NAME2ID).sort(function (a, b) { return b.length - a.length; });
    function appOf(tile) {
      var box = tile.closest('[data-app]');
      if (box && I.APPS[box.getAttribute('data-app')]) return box.getAttribute('data-app');
      var host = tile.closest('.app'), label = host ? (host.getAttribute('aria-label') || '') : '';
      label = label.replace(/^把\s*/, '');
      for (var i = 0; i < names.length; i++) if (label.indexOf(names[i]) === 0) return I.NAME2ID[names[i]];
      return '';
    }
    let frame = 0, revision = 0, stale = true, live = false, ended = false;
    let draw, retryOnShow = false;
    const cache = new Map(), pending = new Set();
    function reload() {
      ++revision;
      stale = true;
      schedule();
    }
    function schedule() {
      if (live && !frame) frame = requestAnimationFrame(apply);
    }
    async function readPictures(ids, stamp) {
      let data, failed = false;
      try {
        data = await (I.images.selected ? I.images.selected(ids) : I.images.all());
      } catch (_) {
        // Keep the artwork in storage. A failed lookup can be tried again
        // on return to the desktop or the next Icon Studio update.
        data = {};
        failed = true;
      }
      if (!live || stamp !== revision || W.isCurrentProfile?.() === false) return;
      if (failed) retryOnShow = true;
      for (const id of ids) {
        pending.delete(id);
        imgs[id] = data[id] || '';
        cache.delete(id);
      }
      schedule();
    }
    function apply() {
      frame = 0;
      if (!live || !homeVisible()) return;
      if (stale) {
        stale = retryOnShow = false;
        cfg = I.load();
        imgs = Object.create(null);
        pending.clear();
        cache.clear();
        draw = I.batch ? I.batch(cfg, imgs) : id => I.url(id, cfg, imgs);
        clockFont();
        document.documentElement.classList.toggle('wos-nolabel', !cfg.label);
      }
      const wanted = [];
      root.querySelectorAll('.tile').forEach(function (tile) {
        const id = appOf(tile);
        let img = tile.querySelector(':scope > img.wos-cu');
        if (id && cfg.apps[id]?.mode === 'image' && !(id in imgs)) {
          if (!pending.has(id)) { pending.add(id); wanted.push(id); }
          // Don't flash the default artwork while replacing a picture.
          if (img?.dataset.iconId === id) return;
        }
        if (id && !cache.has(id)) cache.set(id, draw(id));
        const url = id && cache.get(id);
        if (!url) {
          if (img) img.remove();
          tile.classList.remove('wos-cu-on');
          return;
        }
        if (!img) {
          img = document.createElement('img');
          img.className = 'wos-cu'; img.alt = ''; img.draggable = false;
          tile.insertBefore(img, tile.firstChild);
        }
        img.dataset.iconId = id;
        // Two thumbnails or palette variants can have identical lengths.
        if (img.getAttribute('src') !== url) img.setAttribute('src', url);
        tile.classList.add('wos-cu-on');
      });
      observer.takeRecords();
      if (wanted.length) readPictures(wanted, revision);
    }
    const observer = new MutationObserver(function (changes) {
      if (frame) return;
      for (const change of changes) {
        if (change.type === 'attributes') {
          if (change.target.matches('[data-app],.app') && change.target.querySelector('.tile')) return schedule();
        } else {
          if (change.target.matches?.('.tile')) return schedule();
          for (const node of change.addedNodes) {
            if (node.nodeType === 1 && (node.matches('.tile') || node.querySelector('.tile'))) return schedule();
          }
        }
      }
    });
    function hide() {
      live = false;
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      if (pending.size || retryOnShow) reload();
    }
    function show() {
      if (ended || live || !homeVisible()) return;
      live = true;
      observer.observe(root, { childList: true, subtree: true, attributeFilter: ['data-app','aria-label'] });
      schedule();
    }
    homeLifetime(show, hide);
    window.addEventListener('pagehide', hide);
    window.addEventListener('pageshow', e => { if (e.persisted) reload(); show(); });
    W.onOwnerChange?.(() => { ended = true; hide(); });
    I.onChange(reload);
    show();
  });

  // 主畫面：開場主題的桌布（warmth.wallpaper 的 id 是 dream:主題）上不疊星星和光暈，看起來就是開場的那個畫面
  // 手機跟著開場主題時（html.wos-dskin）：時間、日期、App 名稱、Dock、預設樣式的小組件都換成開場的字體與玻璃
  W.adapt('Home', function (inst) {
    if (!inst || typeof inst.wallVals !== 'function') return;
    var orig = inst.wallVals;
    function dreamWall() { try { var w = JSON.parse(localStorage.getItem('warmth.wallpaper') || 'null'); return !!(w && typeof w.id === 'string' && w.id.indexOf('dream:') === 0); } catch (e) { return false; } }
    // 平板等寬螢幕：主畫面兩側的空白也鋪上同一張桌布的底色（漸層桌布直接延伸，照片桌布用深底）
    var sideBg = '';
    inst.wallVals = function () {
      var o = orig.apply(inst, arguments); if (o && dreamWall()) { o.starOp = 0; o.orbOp = 0; }
      var ink = document.documentElement.dataset.wosScene;
      if (o && ink) {
        o.starOp = o.orbOp = o.imgOp = 0;
        o.dim = 0;
        o.cls = ink === 'dark' ? 'hroot lt' : 'hroot';
      }
      try { if (o && o.base && o.base !== sideBg) { sideBg = o.base; document.documentElement.style.setProperty('--wos-bg', o.base); } } catch (e) { /* 略過 */ }
      return o;
    };
    var css = document.createElement('style');
    css.id = 'wos-dream-home';
    css.textContent = [
      // 時間：開場的襯線數字（實色、不漸層、不發光）；字色跟著桌布深淺（Home 的 --hink／--hsub／--hsh：淺桌布＝灰藍墨字，深桌布＝白字加一層淡陰影）
      'html.wos-dskin .wos-fit .tm{font-family:var(--d-latin)!important;font-weight:300!important;font-size:88px!important;letter-spacing:0!important;background:none!important;-webkit-background-clip:border-box!important;background-clip:border-box!important;color:var(--hink,#F2F3F6)!important;-webkit-text-fill-color:var(--hink,#F2F3F6)!important;filter:none!important;text-shadow:var(--hsh,none)}',
      'html.wos-dskin .wos-fit .dl{font:500 14px/18px var(--d-sans)!important;letter-spacing:.04em!important;color:var(--hsub,#E6EBF2)!important;text-shadow:var(--hsh,none)}',
      // App 名稱：開場的字體；Dock 與按鈕的玻璃直接用主畫面自己的（霧＝磨砂白玻璃＋白細邊，夜＝深色玻璃，都走 kit.css 的變數）
      'html.wos-dskin .wos-fit .app{font-family:var(--d-sans);font-weight:500;letter-spacing:.02em;color:var(--hink,#F2F3F6);text-shadow:var(--hsh,none)}'
    ].join('\n');
    document.head.appendChild(css);
    // 小組件：沒有自己換過樣式的（預設玻璃），換成開場桌面小組件的玻璃、字體與顏色
    if (typeof inst.wBox === 'function') {
      var oBox = inst.wBox;
      inst.wBox = function (st) {
        var D = W.dream;
        if (!D || !D.on() || !st || (st.sk && st.sk !== 'glass')) return oBox.apply(inst, arguments);
        // 跟著桌布深淺（Home 的 .hroot 變數）：淺桌布＝磨砂白玻璃＋白細邊＋灰藍墨字＋霧藍重點，深桌布＝深色玻璃＋霧白字。不帶主題色、沒有高光與外光
        var f = "'WarmthSans', -apple-system, 'PingFang TC', 'Noto Sans TC', sans-serif";
        var lt = typeof inst.wallLight === 'function' ? inst.wallLight() : false, k = (+st.op || 100) / 100;
        return { dark: !lt, box: '--wr: ' + Math.min(+st.r || 24, 24) + 'px; --wi: var(--hw-ink); --ws: var(--hw-sub); --wa: var(--hw-acc); --wl: var(--hw-line); --wf: ' + f + '; --wts: none' +
          '; background: rgba(var(--hw-rgb), calc(var(--hw-ga, .74) * ' + k.toFixed(3) + '))' +
          '; box-shadow: var(--hw-edge), var(--hw-shadow)' +
          '; backdrop-filter: var(--hw-blur, none); -webkit-backdrop-filter: var(--hw-blur, none); outline: none; outline-offset: -7px' };  // 平常不做背景模糊（小組件會跟著翻頁，iPhone 滑動會卡）；只有桌布是照片時 os/skin/Home.css 的 .wimg 開透光玻璃（--hw-ga／--hw-blur），編輯、簡化特效時關掉
      };
    }
    // bridge.js applies colors. Home observes wallpaper and appearance
    // changes itself, including resuming after another window uncovers it.
    window.addEventListener('storage', function (e) { if (e.key === 'warmth.intro.settings' || e.key === 'warmth.dream.ui') { if (W.refresh) W.refresh(); } });
    if (W.refresh) W.refresh();
  });

  // 手機的動態桌布（外殼的 <html> 有 wos-livewall）：開場的場景留在主畫面後面繼續動——
  // 主畫面的底與靜態桌布淡掉（亮度、暗度設定照用），點桌布空白處（不是圖示、小組件、Dock、按鈕）的觸控同時轉給場景：
  // 點一下起漣漪、拖曳一路細波、按住一圈圈擴散；主畫面原本的滑動換頁、長按編輯照常
  W.adapt('Home', function (inst) {
    var O = W.host, PH = null;
    try { PH = O && window.parent.document.documentElement; } catch (e) { PH = null; }
    if (!PH) return;
    var H = document.documentElement;
    var IMG = '.wos-fit.hroot > div[aria-hidden="true"][style*="inset: -30px"]';
    var css = document.createElement('style');
    css.id = 'wos-livewall';
    css.textContent = [
      IMG + '{transition:opacity .9s ease}',
      'html.wos-livewall,html[data-wos-scene]{color-scheme:light}',
      'html[data-wos-scene],html[data-wos-scene] body,html[data-wos-scene] .wos-fit.hroot{background:transparent!important}',
      'html[data-wos-scene] ' + IMG + '{opacity:0!important;transition:none}',
      'html.wos-livewall,html.wos-livewall body{background:transparent!important}',
      'html.wos-livewall .wos-fit.hroot{background:transparent!important}',
      'html.wos-livewall ' + IMG + '{opacity:0!important}',
      'html.wos-livewall-wait.wos-live-poster ' + IMG + '{background-image:var(--wos-live-poster)!important}'
    ].join('\n');
    document.head.appendChild(css);
    function sync() {
      ['wos-livewall', 'wos-livewall-wait'].forEach(function (k) { var on = PH.classList.contains(k); if (H.classList.contains(k) !== on) H.classList.toggle(k, on); });
      var ink = PH.dataset.wosScene;
      if (ink !== H.dataset.wosScene) {
        if (ink) H.dataset.wosScene = ink;
        else delete H.dataset.wosScene;
        if (inst && inst.state) inst.setState({});
      }
    }
    sync();
    var sceneWatch = new MutationObserver(sync);
    sceneWatch.observe(PH, { attributes: true, attributeFilter: ['class','data-wos-scene'] });
    window.addEventListener('wos:discard',function(){ sceneWatch.disconnect(); },{once:true});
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
  // 淺色桌布（例如介面工作室的「餘溫原色」、霧）：主畫面小組件的玻璃字改成灰藍墨色（Home .hroot.lt 的變數），才看得清楚
  W.adapt('Home', function (inst) {
    var st = document.createElement('style');
    st.textContent = 'html.wos-lightwall .wos-fit .wgt.sk-glass{--wi:var(--hw-ink)!important;--ws:var(--hw-sub)!important;--wl:var(--hw-line)!important;--wa:var(--hw-acc)!important}';
    document.head.appendChild(st);
    // Wallpaper changes already render Home. Read the final colour once
    // after a change, including changes while the desktop was covered.
    var light, before = inst.renderVals;
    function sync() {
      var next = !!inst.state?.wall?.light;
      if (light === next) return;
      light = next;
      document.documentElement.classList.toggle('wos-lightwall', light);
    }
    sync();
    if (typeof before === 'function') inst.renderVals = function () {
      var view = before.apply(this, arguments);
      if (light !== !!inst.state?.wall?.light) queueMicrotask(sync);
      return view;
    };
    W.onVisibility?.(function (show) { if (show) sync(); });
  });

  // ============================================================
  // 介面工作室：套用時把主題送到主畫面桌布、聊天室與全部畫面的字體（os/look-kit.js 的 apply）；
  // 組件編輯器、圖示、鍵盤都在工作室自己的畫面裡（「更多」與「主畫面」），這裡不另外加入口
  // ============================================================
  W.adapt('Studio', function (inst) {
    var root = W.root();
    if (!root) return;
    W.refresh();
  });

  // ============================================================
  // 各頁按需載入的擴充腳本
  // ============================================================
  // Keep the canonical asset name as the deduplication key. A cached 404
  // can otherwise fail a second time without reaching the static host.
  // A controlling worker already owns the pinned offline URL.
  function repairAsset(node, src, sum) {
    if (typeof sum !== 'string' || !/^[a-f0-9]{64}$/.test(sum) ||
        !/^[a-z0-9-]+\.(?:js|css)$/.test(src) || !('integrity' in node)) return src;
    node.integrity = 'sha256-' + btoa(sum.match(/../g).map(x=>String.fromCharCode(parseInt(x,16))).join(''));
    node.referrerPolicy = 'no-referrer';
    try {
      if (/^https?:$/.test(location.protocol) && navigator.onLine !== false &&
          !navigator.serviceWorker?.controller) return src + '?v=' + sum.slice(0,20);
    } catch { /* A restricted browser may not expose serviceWorker. */ }
    return src;
  }
  function loadScript(src, ordered, urgent, digest) {
    var have = document.querySelector('script[data-wos-src="' + src + '"]');
    if (have) return have.__p || Promise.resolve(true);
    var sc = document.createElement('script');
    sc.src = digest ? repairAsset(sc, src, digest) : src;
    sc.setAttribute('data-wos-src', src);
    // 動態 script 仍平行下載，指定有相依性的同組腳本依插入順序執行。
    if (ordered) sc.async = false;
    if (urgent) sc.fetchPriority = 'high';
    sc.__p = new Promise(function (res) {
      sc.onload = function () { res(true); };
      sc.onerror = function () {
        if (urgent) sc.remove(); // A failed download can be retried, never execute a successful script twice.
        res(false);
      };
    });
    document.head.appendChild(sc);
    return sc.__p;
  }
  W.loadScript = loadScript;

  // ============================================================
  // 動效庫（fx.js／fx.css）：需要的畫面才載入；總開關在 我的 → 外觀與主題 → 動效與靈動島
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

  // Each screen declares one parser-loaded script directly after adapters.js.
  // No extra request on Home. One binding even across a retried / stale document.
  const modules = {
    Main: 'chat', Settings: 'settings', Music: 'music', Clock: 'clock',
    Letters: 'letters', Moments: 'moments'
  };
  if (!Object.prototype.hasOwnProperty.call(modules, W.page)) return;
  const src = 'adapt/' + modules[W.page] + '.js';
  let connected = false, started = false;
  W.bindPageAdapter = function (page, install) {
    if (page !== W.page || started || typeof install !== 'function') return;
    started = true;
    install({
      W, LIVE, loadScript, repairAsset, slotKey, hashHue, hsl, lastChar, demoSafe,
      getAff, saveAff, checkedAff, checkAff, affStorage, unsavedAff,
      ringOut, keepLine, localMap, localMapPut, dreamVapor, reloadOnFlag, fxFlag, loadFx
    });
    connected = true;
  };

  // A cached pre-split document may request this version of the shared file.
  // Give it the same initializer. If both requests fail, never expose a
  // disconnected composer or an interactive demo as the user's live data.
  function repair() {
    if (connected) return;
    // A previous document has no static tag. Request its canonical file.
    // For a failed tag WebKit can repeat the failure from memory even on
    // no-store. Use one static retry URL only on an unmanaged first visit.
    const tag = document.querySelector('script[src="' + src + '"]');
    let canRetry = false;
    try { canRetry = !navigator.serviceWorker?.controller && navigator.onLine !== false; }
    catch { /* restricted WebView, show the manual recovery action */ }
    const retry = !tag ? loadScript(src) :
      canRetry && !started ? loadScript(src + '?v=recover') : Promise.resolve(false);
    const pending = retry.then(function () { return connected; });
    // Older cached bridges only have hold(). New bridges can also guard
    // the shared script itself, before any page adapters exist.
    if (W.waitForPageCode) W.waitForPageCode(pending);
    else W.hold(pending);
  }
  document.addEventListener('DOMContentLoaded', repair, { once: true });
})();
