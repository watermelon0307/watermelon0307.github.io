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
          return load.apply(this, arguments);
        };
      }
      return attachHome.call(this, home);
    };
  }

  // TA 回覆最後的手機動作標記 [[手機 …]]：外殼的 phone-agent.js 負責執行，聊天畫面只顯示其餘的文字
  // 記帳標記 [[記帳 …]]（ledger-agent.js 跳確認卡）、[[查崗 …]]（snoop.js 跳卡片問你）、[[代購 …]]（shop-agent.js 跳確認卡）：聊天畫面都不顯示
  var PHONE_MARK = /\[\[\s*(?:手機\s+|記帳\s+|付款\s+|音樂\s+|音乐\s+|查崗|代購|美團|美团|工作區|工作区)[^\]]*\]\]/g; PHONE_MARK = new RegExp(PHONE_MARK.source + '|\\[\\[\\s*工具\\s[\\s\\S]*?\\]\\]', 'g');   // 萬物互聯的工具標記（os/mcp-agent.js，參數是 JSON，可能有 ]）
  function noMark(t) { return String(t || '').replace(PHONE_MARK, '').replace(/[ \t]+\n/g, '\n').trim(); }
  // 語音的聲音效果〔輕笑〕、唱的段落〔唱〕…〔/唱〕（外殼的 yw-vfx.js）：泡泡和轉文字裡不顯示括號，唱的段落前後加 ♪
  function vfxShow(t) { var F = null; try { F = window.top.YWVfx || null; } catch (e) { F = null; } return F && F.has(t) ? F.display(t) : t; }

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
  async function endQuiet(callId,characterId) {
    if (!canDial()) return;
    const signal=dialScope?.signal;
    try {
      await W.api('/api/calls/'+encodeURIComponent(callId)+'/end',{body:{},signal});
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
    let h=null,call=null,closed=false,postTimer,openTimer;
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
      if (call) endQuiet(call.id,o.ch.id);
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
        const r=await W.api('/api/calls',{body:{characterId:o.ch.id,...(o.video?{video:true}:{})},signal:dialScope?.signal});
        call=r?.call || r;
        if (!call?.id) throw new Error('對方沒有接通');
        if (closed) return endQuiet(call.id,o.ch.id);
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
    var base = function (o) {
      // A recall can arrive before the POST acknowledgement. Keep its link
      // to the optimistic row without retaining any of the recalled text.
      if (from === 'me' && (m.kind === 'text' || m.kind === 'voice') && typeof meta.operationId === 'string') o.operationId = meta.operationId;
      return Object.assign({ sid: m.id, srv: true, from: from, text: '', ts: Number(m.createdAt) || Date.now(), turn: m.turnId || null, srvKind: m.kind, reacts: meta.reactions || null, edited: !!meta.edited }, o);
    };
    // 撤回的訊息只顯示一行提示，不顯示原文（以前角色撤回的內容會照樣出現）
    if (meta.recalled && from !== 'sys') return base({ from: 'sys', text: (from === 'me' ? '你' : '對方') + '撤回了一則訊息', recalled: true });
    // 串門（角色去找另一個角色聊天）：開頭、每一句、結尾都畫成同一段框起來的區塊（chat-visit.js）
    if (meta.visit && typeof meta.visit === 'object' && (m.kind === 'system' || m.kind === 'text' || m.kind === 'voice')) {
      return base({ from: 'sys', xk: 'visit', visit: meta.visit, vSender: String(m.sender || ''), text: noMark(meta.transcript && m.kind === 'voice' ? meta.transcript : text) || ' ' });
    }
    // TA 唱給你聽的歌（玩家自己架的唱歌服務做的，yw-cover-api.js 寫的 meta.cover）：chat-sing.js 畫成歌的卡片（播放、波形、收藏）
    if (meta.cover && typeof meta.cover === 'object' && from === 'npc' && typeof meta.cover.url === 'string') {
      var cv = meta.cover;
      return base({ xk: 'song', type: 'song', text: noMark(text), sng: { url: String(cv.url), title: String(cv.title || ''), sec: +cv.sec || 0, peaks: Array.isArray(cv.peaks) ? cv.peaks.slice(0, 48).map(Number) : [] } });
    }
    switch (m.kind) {
      case 'text':
        // 傳給 TA 的文件（chat-files.js 畫成檔案卡）：泡泡裡只放你說的那句話，檔名和字數在卡片上，全文點開才讀
        if (Array.isArray(meta.files) && meta.files.length) {
          out = base({ text: String(meta.caption || ''), files: meta.files.slice(0, 4).map(function (f) { f = f || {}; return { name: String(f.name || '未命名檔案'), kind: String(f.kind || 'txt'), size: +f.size || 0, chars: +f.chars || 0, total: +f.total || +f.chars || 0, head: String(f.head || '') }; }), fdHead: !!meta.fdHead });
          break;
        }
        out = base({ text: vfxShow(noMark(text)) }); break;
      case 'voice': {
        var vraw = noMark(meta.transcript || text), vt = vfxShow(vraw);
        // 自動轉成語音的普通回覆，原本已經顯示過文字。重讀舊紀錄時也沿用這個判斷。
        var autoText = from === 'npc' && !!m.turnId && !!meta.gen && !meta.asked && !meta.sing;
        out = base({ voice: { tx: vt, raw: vraw, autoText: autoText, sing: !!meta.sing, dur: Math.max(1, Math.min(meta.audio ? 600 : 60, Math.round(+meta.durationSec || Array.from(vt).length / 4) || 1)) } });
        // 自己按住說話時留下的原聲；noText＝當時沒有轉成文字
        if (from === 'me' && meta.audio && /^\/uploads\/va_[\w.]+$/.test(String(meta.audio.url || ''))) { out.voice.audio = String(meta.audio.url); if (meta.noText) { out.voice.noText = true; out.voice.tx = out.voice.raw = ''; } }
        break;
      }
      case 'image': {
        var pic = PIC_RE.test(text.trim()) ? text.trim() : String(meta.url || meta.image || '');
        out = pic ? base({ pic: pic, text: String(meta.caption || '') }) : base({ text: '［圖片］' + (meta.caption ? ' ' + meta.caption : '') });
        // 一次傳好幾張（grp）、影片（vid）、從餘溫相簿挑的（alb）：chat-pics.js 畫成一疊
        if (pic) { out.grp = meta.grp && +meta.grp.n > 1 ? meta.grp : null; out.vid = meta.video || null; out.alb = meta.album || null; }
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
            st: from === 'me' ? (stt === 'returned' ? 'back' : stt === 'received' || stt === 'accepted' || ty === 'transfer' ? 'got' : 'sent') : stt === 'expired' ? 'back' : act.packetId && stt === 'received' ? 'got' : 'new' });
          if (from === 'npc' && act.packetId) out.pkt = String(act.packetId);   // WARMTH PAY：要到後端領取（24 小時沒領退回）
          var sk0 = from === 'me' ? localMap('skin')[m.id] : null;
          if (sk0 && sk0.skin) { out.skin = sk0.skin; if (sk0.mimg) out.mimg = sk0.mimg; }
        } else if (ty === 'card' || ty === 'bill' || ty === 'payreq') {
          out = base({ from: 'sys', text: text, icon: 'none', pay: act });   // WARMTH PAY：角色給的卡、記帳建議、請你付款（chat-menu.js 畫成卡片）
        } else if (ty === 'photo') {
          out = base({ pic: String(act.url || act.image || ''), picCap: String(act.caption || ''), picGrad: Array.isArray(act.gradient) ? act.gradient.slice(0, 3) : null, text: '' });
          if (meta.video && out.pic) { out.vid = meta.video; out.picCap = (out.picCap ? out.picCap + '・' : '') + 'AI 生成'; }   // TA 拍的影片（yw-clip.js）：這裡放封面，點開播放
        } else if (ty === 'poke') {
          out = base({ from: 'sys', text: text, icon: 'care' });
        } else if (ty === 'bond') {
          out = base({ card: { kind: 'bond', t: String(act.t || '好友'), st: String(act.st || 'pending'), content: text } });
        } else if (ty === 'bond_reply' || ty === 'couple_reply') {
          out = base({ from: 'sys', text: text.replace(/^（|）$/g, ''), icon: 'care' });
        } else if (ty === 'couple_invite') {   // 情侶空間的邀請（os/Couple.html 接受）
          out = base({ card: { kind: 'couple_invite', st: String(act.st || 'pending'), inviteId: String(act.inviteId || ''), line: String(act.line || ''), content: text } });
        } else if (ty === 'choice') {   // 選項卡（chat-live.js 畫）：TA 出的題，選完發出
          out = base({ from: 'sys', xk: 'choice', text: '［選項卡］' + String(act.q || ''), choice: { q: String(act.q || ''), opts: Array.isArray(act.opts) ? act.opts.map(String).slice(0, 6) : [], multi: !!act.multi, st: String(act.st || 'open'), picked: Array.isArray(act.picked) ? act.picked : [], other: String(act.other || '') } });
        } else if (ty === 'memfile') {   // 記憶檔案的確認卡（chat-memfile.js 畫）：沒按「記下來」就沒有寫
          out = base({ from: 'sys', xk: 'memfile', text: text, mf: act });
        } else if (ty === 'clip') {   // TA 想拍一段影片（chat-clip.js 畫）：按了才送出
          out = base({ from: 'sys', xk: 'clip', text: text, clip: act });
        } else if (ty === 'checkin') {
          out = base({ from: 'sys', text: '今天打卡了' + ((act.n | 0) > 1 ? ' · 連續 ' + (act.n | 0) + ' 天' : ''), icon: 'care' });
        } else if (ty === 'music' || ty === 'location' || ty === 'order' || ty === 'remind' || ty === 'mtplan' || ty === 'dyfeed' || ty === 'flow' || ty === 'gift' || ty === 'docfile') {   // gift：禮物卡片（chat-gift.js 畫）
          out = base({ card: Object.assign({}, act, { kind: ty, content: text, song: meta.song || null }) });
        } else if (ty === 'read_start' || ty === 'read_tick' || ty === 'read_mark' || ty === 'read_end') {
          // 一起看書（os/Read.html）帶來的段落：置中一行字、不配預設的電話圖示；拿掉外層括號，「邀你一起看《書》 · 第 3／10 段：「…」」（存的內容不變，TA 看到的也不變）
          out = base({ from: 'sys', text: text.replace(/^（|）$/g, '').replace('，讀到', ' · ').replace('；這一段的內文：', '：'), icon: 'none' });
        } else out = base({ from: 'sys', text: text });
        break;
      }
      case 'call': case 'system':
        // 通話（chat-call.js 畫成卡片，點開看這通電話說了什麼、再打一次）：後端存的是「通話 mm:ss」「未接來電」「對方已拒接」
        if (m.kind === 'call') { out = base({ from: 'sys', xk: 'call', text: text, call: { id: String(meta.callId || ''), dur: Math.max(0, Math.round(+meta.durationSec || 0)), lines: Array.isArray(meta.transcript) ? meta.transcript : null, missed: !!meta.missed, declined: !!meta.declined, video: !!meta.video, out: from === 'me' } }); break; }
        // 搬到別的頻道（chat-channels.js 畫成一行，點了可以過去看或移回來）
        if (m.kind === 'system' && meta.moved) { out = base({ from: 'sys', xk: 'moved', text: text, moved: { to: String(meta.moved.to || ''), n: +meta.moved.n || 0 } }); break; }
        // 封檔線、一章的結尾（chat-tidy.js 畫成一條線）：最新的那條（on）以上的對話不再送給 TA；chap 有提要，TA 每一輪帶著
        if (m.kind === 'system' && (meta.seal || meta.chap)) { var cp = meta.chap; out = base({ from: 'sys', xk: 'seal', text: text || '以上的對話已封檔', seal: { n: +meta.n || 0, by: +meta.by || 0, on: !!meta.seal, chap: cp ? { id: String(cp.id || ''), no: +cp.no || 1, title: String(cp.title || ''), on: cp.on !== false } : null } }); break; }
        if (m.kind === 'system' && Array.isArray(meta.ops) && meta.ops.length) { out = base({ from: 'sys', xk: 'op', text: text, op: { ok: meta.ops.every(function (x) { return x && x.st === 'done'; }), items: meta.ops.slice(0, 6) } }); break; }
        out = base({ from: 'sys', text: text });
        if (meta.blockedNote || meta.verifyOk) { out.icon = 'none'; if (meta.verify) out.verify = true; }   // TA 把你拉黑：「…開啟了朋友驗證…」＋「傳送朋友驗證」
        if (meta.fileNote) out.icon = 'file';   // 工作區的小字（圖示由 chat-docs.js 換）
        if (meta.payNote) out.icon = meta.icon === 'rp' ? 'rp' : 'tf';
        if (meta.versionNote) out.icon = 'ver';   // 換性格版本、換形態（糖糖開播變超天醬）：「…換成了…」那一句配一顆星星，不是電話
        if (meta.listenSwap) out.icon = 'music';   // 一起聽的時候你換了歌：「你換了《歌名》」（TA 下一次回覆就知道）   // WARMTH PAY 的系統訊息（領紅包、收卡、過期退回）
        // AI 回覆沒送出：chat-err.js 畫成錯誤卡（原因、怎麼辦、重試、去設定）；舊的訊息只有內容，也一樣認得
        if (m.kind === 'system' && (meta.error || /^（[^）]{0,60}?訊息沒送出：/.test(text))) out.err = { meta: meta, text: text };
        break;
      // 思路（chat-live.js 畫成折疊）：這一輪想起的記憶、模型的思考、TA 心裡的盤算
      case 'thinking':
        out = base({ from: 'sys', xk: 'think', think: { label: text, thinking: String(meta.thinking || ''), note: String(meta.note || ''), mems: Array.isArray(meta.mems) ? meta.mems.map(String).slice(0, 5) : [], memIds: meta.memIds && typeof meta.memIds === 'object' ? meta.memIds : {}, memMark: meta.memMark && typeof meta.memMark === 'object' ? meta.memMark : {}, memWhy: meta.memWhy && typeof meta.memWhy === 'object' ? meta.memWhy : {}, ms: +meta.ms || 0 } });
        break;
      // 工具：聯網搜索畫成搜索卡（搜了什麼、引用了哪條）；其他工具是一行可以點開的操作卡片（chat-live.js；參數與結果在 meta.op）
      case 'tool':
        if (!meta.search || typeof meta.search !== 'object') {
          if (meta.tool === 'block_user' || !text.trim()) return null;   // 拉黑另外有自己的提示
          out = base({ from: 'sys', xk: 'op', text: text, op: { tool: true, ok: meta.ok !== false, items: meta.op && typeof meta.op === 'object' ? [meta.op] : [] } });
          break;
        }
        out = base({ from: 'sys', xk: 'search', search: meta.search, searchOk: meta.ok !== false });
        break;
      default: return null;
    }
    if (!out) return null;
    if (!String(out.text || '').trim() && !out.pic && !out.picGrad && !out.picCap && !out.voice && !out.files && !out.type && !out.card && !out.xk) return null;
    // 引用：發言者、選取的一段、多重引用、原訊息撤回／刪除（後端 meta.quote／meta.quotes；畫法在 chat-ops.js）
    var qs = Array.isArray(meta.quotes) && meta.quotes.length > 1 ? meta.quotes : meta.quote ? [meta.quote] : [];
    if (qs.length && qs[0]) {
      var q0 = qs[0], qn = function (x) { return { id: String((x && x.id) || ''), sender: String((x && x.sender) || ''), text: String((x && x.text) || ''), part: String((x && x.part) || ''), kind: String((x && x.kind) || 'text'), gone: String((x && x.gone) || ''), at: Number(x && x.at) || 0 }; };
      out.q = Object.assign(qn(q0), { n: qs.length, by: String(q0.by || ''), all: qs.map(qn) });
      out.quote = q0.gone ? (q0.gone === 'recalled' ? '原訊息已撤回' : '原訊息已刪除') : (q0.part || String(q0.text || '')) || '［訊息］';
    }
    if (meta.gen) out.gen = meta.gen;            // 訊息詳情：哪個模型寫的
    if (from === 'npc' && meta.usage && typeof meta.usage === 'object') out.usage = meta.usage;   // 這次回覆的上下文用量、快取（長按看；chat-more.js）
    // 轉發的聊天記錄：畫成一張卡片，點開看全部（chat-more.js）
    if (meta.fwd && typeof meta.fwd === 'object' && Array.isArray(meta.fwd.items)) out.fwd = { part: Array.isArray(meta.fwd.part) ? meta.fwd.part.slice(0, 2).map(Number) : null, a: String(meta.fwd.a || '我'), b: String(meta.fwd.b || 'TA'), n: +meta.fwd.n || meta.fwd.items.length, items: meta.fwd.items.slice(0, 60).map(function (x) { return { s: x && x.s === 'me' ? 'me' : 'npc', n: String((x && x.n) || ''), t: String((x && x.t) || ''), at: +(x && x.at) || 0 }; }) };
    if (from === 'npc' && Array.isArray(meta.refs)) {   // 句尾的引用號：這一則用到哪幾條搜尋結果（chat-live.js 畫、點開看來源）
      var rfs = meta.refs.filter(function (x) { return x && +x.n > 0 && /^https:\/\//.test(String(x.u || '')); }).slice(0, 8);
      if (rfs.length) out.refs = rfs.map(function (x) { return { n: +x.n, t: String(x.t || ''), u: String(x.u), src: String(x.src || ''), s: String(x.s || '') }; });
    }
    if (meta.noMem) out.noMem = true;            // 不納入記憶
    if (meta.memId) out.memId = String(meta.memId);   // 已加進長期記憶
    if (meta.original && meta.edited) out.orig = String(meta.original);
    // 只說原文的角色：中文字幕跟著訊息存（meta.sub）；補翻譯失敗時 meta.subErr，畫面上可以點一下重試
    out.sub = from === 'npc' && typeof meta.sub === 'string' ? meta.sub : '';
    out.subErr = from === 'npc' && !!meta.subErr;
    if (from === 'me' && meta.rejected) out.rejected = true;   // TA 把你拉黑了：這則被拒收
    // 悄悄話：只有你看得到（泡泡下方折起來的一條；chat-whisper.js）。keep＝留住，之後的對話與想起記憶也用得到
    if (from === 'me' && meta.whisper && typeof meta.whisper === 'object' && meta.whisper.t) out.wh = { t: String(meta.whisper.t), keep: !!meta.whisper.keep };
    // 內心獨白：TA 沒說出口的那一句（後端 meta.os），泡泡下方折起來，點一下才看得到（chat-tidy.js）
    if (from === 'npc' && typeof meta.os === 'string' && meta.os.trim()) out.os = meta.os.trim().slice(0, 400);
    if (meta.manual) out.manual = true;          // 補記的一則（不是當時真的傳的；chat-tidy.js）
    return out;
  }

  // ============================================================
  // 主畫面：合併的 App 只留一個入口（另一個從裡面進）
  //   餘溫大富翁 → 桌遊俱樂部「經營競爭」那一格；餘溫商城＋虹幣錢包 → 「錢包」（同一頁的分頁）；
  //   心象美術館 → 記憶館第七座展廳；辯論社 → 圓桌會議第五個分頁。
  //   存過的排列會自己濾掉不見的 App（loadLay 只留 A 裡有的），所以重排一次就好；要比其他主畫面轉接器先跑。
  // ============================================================
  // Flow Studio is opt-in in the normal widget library. Keep project names
  // and IDs out of the home-screen layout and sync payload.
  W.adapt('Home', function(inst){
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
  });

  var HOME_MERGED = { tycoon: 'boardclub', werewolf: 'boardclub', store: 'wallet', gallery: 'memory', debate: 'roundtable' };
  W.adapt('Home', function (inst) {
    if (!inst || !inst.A) return;
    Object.keys(HOME_MERGED).forEach(function (k) { delete inst.A[k]; });
    if (inst.A.wallet) { inst.A.wallet.n = '錢包'; inst.A.wallet.href = 'Store.html#wallet'; }
    if (inst.A.photos) inst.A.photos.href = 'Album.html';   // 相簿：新的原生相簿（os/Album.html），舊的設計稿 Photos.dc.html 不再從主畫面進
    if (inst.DEF && Array.isArray(inst.DEF.pages)) inst.DEF.pages = inst.DEF.pages.map(function (p) { return p.filter(function (k) { return !!inst.A[k]; }); });
    if (typeof inst.loadLay !== 'function') return;
    try {
      var r = inst.loadLay();
      inst.setState({ L: r.L, F: r.F, lib: r.lib, fseq: r.fseq, wl: r.wl });
      // Opening a restored layout must not count as a local edit. loadLay
      // normalizes it for display. Explicit desktop changes still call saveLay.
    } catch (e) { console.warn('[WOS] home merge', e); }
  });

  // 主畫面：相簿把照片放成桌面小工具（寫 warmth.home.widgets）時，主畫面馬上換上新的小組件
  W.adapt('Home', function (inst) {
    if (!inst || typeof inst.wLoad !== 'function') return;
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
    let controller=null, pending=true, retired=false, timer, sequence=0, chats=0;
    // 真人好友沒讀的訊息與新申請也算在「聊天」（os/link-api.js、os/social/news.mjs 寫的數字）
    function pals() {
      try {
        const b=JSON.parse(localStorage.getItem('warmth.link.badge')||'null'), me=window.top.WarmthLink?.session?.()?.id;
        return b && me && b.u===me ? (b.unread||0)+(b.requests||0) : 0;
      } catch (e) { return 0; }
    }
    function palsChanged(e) {
      if (retired || !String(e.key||'').includes('warmth.link.badge') || !inst.A?.chat || inst.A.chat.badge===chats+pals()) return;
      inst.A.chat.badge=chats+pals();
      W.refresh();
    }
    window.addEventListener('storage',palsChanged);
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
        chats=value.chat||0;
        const total=chats+pals();
        if (inst.A?.chat?.badge===total && inst.A?.mail?.badge===value.unread &&
            inst.wosMail?.t===mail.t && inst.wosMail?.s===mail.s) return;
        if (inst.A?.chat) inst.A.chat.badge=total;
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
      inst.setState({phone:false,contact:null,call:null,rec:[],missed:0});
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
        var ch = k && (W.homePhone ? inst.wosPhone?.rows.get(k) : realChar[k]);
        if (k && W.homePhone && !ch) { W.toast('請重新選擇聯絡人'); return; }
        if (!ch) return origDial.call(inst, k, num, video);
        if (inst.state.call) return;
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
  async function checkAff(id, conv, kin, current) {
    const full = !checkedAff.has(conv);
    const data = await W.api('/api/conversations/'+encodeURIComponent(conv)+'/days?view=affection'+(full?'':'&today=1'));
    if (!current() || !W.isCurrentProfile()) return;
    if (data?.characterId!==id || data.conversationId!==conv || !Array.isArray(data.days) || !Number.isInteger(data.today))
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
            checkAff(a.id,a.conv,a.kin,()=>!ended && rev===duoVersion && affCh===a).then(result=>{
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
    var cfg = I.load(), imgs = {}, root = W.root();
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
      var k = ''; try { k = localStorage.getItem('warmth.home.clockfont') || ''; } catch (e) { k = ''; }
      var on = k === 'didone' || (k !== 'sans' && /^handdrawn/.test(cfg.style));
      document.documentElement.classList.toggle('wos-ckdid', on);
      document.documentElement.classList.toggle('wos-ddd', /^dandadan/.test(cfg.style));
    }
    window.addEventListener('storage', function (e) { if (e.key === 'warmth.home.clockfont') clockFont(); });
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
          var dk = u.length + ':' + id + ':' + (document.documentElement.classList.contains('wk-night') ? 'n' : 'm');
          if (img.getAttribute('data-k') !== dk) { img.setAttribute('src', u); img.setAttribute('data-k', dk); }
          tile.classList.add('wos-cu-on');
        });
      } finally { busy = false; }
    }
    var later = debounce(apply, 40);
    function reload() {
      cfg = I.load(); cache = {}; clockFont();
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
    clearInterval(inst.tick);
    inst.setState({letters:[],readId:null,trackId:null});
    const status=document.createElement('button');
    status.type='button';
    status.className='mail-state';
    status.textContent='正在整理信箱…';
    status.disabled=true;
    const root=W.root();
    root.append(status);
    const write=root.querySelector('[aria-label="寫一封信"]');
    if (write) write.disabled=true;
    let retired=false;
    window.addEventListener('wos:discard',()=>{retired=true;});
    async function load() {
      status.disabled=true;
      if (await loadScript('letter-box.js') && window.WarmthLetters) {
        if (!retired && W.isCurrentProfile?.()!==false)
          await window.WarmthLetters.mount(inst,W,{status,write,demoSafe,hashHue,hsl,lastChar});
      } else if (!retired) {
        document.querySelector('script[data-wos-src="letter-box.js"]')?.remove();
        status.textContent='載入信箱失敗，點此重試';
        status.disabled=false;
        status.onclick=load;
      }
    }
    W.hold(load());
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
    // 跟網易雲說話的部分在共用的 os/ncm-client.js（window.YWNcmClient：音樂伺服器位址、X-NCM-Auth、逾時、錯誤分類），這裡只呼叫它
    var AUTH = 'warmth.ncm.auth', me = null, qrKey = '', qrS = '', qrT = 0, busy = false, msg = '';
    function NC() { return window.YWNcmClient || null; }
    function getAuth() { var C = NC(); if (C) return C.getAuth(); try { return localStorage.getItem(AUTH) || ''; } catch (e) { return ''; } }
    function setAuth(v) { var C = NC(); if (C) { C.setAuth(v); return; } try { if (v) localStorage.setItem(AUTH, v); else localStorage.removeItem(AUTH); } catch (e) { /* 略過 */ } }
    function load(src) { return new Promise(function (ok) { var s = document.createElement('script'); s.src = src; s.onload = s.onerror = function () { ok(); }; document.head.appendChild(s); }); }
    var ready = Promise.all([
      NC() ? 0 : load('ncm-client.js'),   // Music.dc.html 已經先載入；萬一沒有就在這裡補
      window.qrcode ? 0 : load('../vendor/qrcode-generator/qrcode.js'),
      window.WarmthMusicSrc ? 0 : load('music-src.js')
    ]).then(function () { var C = NC(); if (!C) return ''; hookAuth(); return C.ready(); });
    var hooked = false;
    function hookAuth() { var C = NC(); if (!C || hooked) return; hooked = true; C.onAuthInvalid(function () { me = null; }); }   // 伺服器說通行證失效：用戶端清掉，這裡當作沒登入
    hookAuth();
    ready.then(function () { if (SRC()) render(); });
    function client() { var C = NC(); return C ? Promise.resolve(C) : ready.then(function () { if (!NC()) throw new Error('音樂來源暫時連不上（音樂的程式沒有載入），重新打開「音樂」再試'); return NC(); }); }
    // 本機的歌（os/music-local.js）：編號落在它那一段就在這台裝置上回答，不送去音樂伺服器
    function LOC() { return window.WarmthLocalMusic || null; }
    function isLoc(id) { var L = LOC(); return !!(L && id && L.isLocal(id)); }
    function call(path, q) { if (q && isLoc(q.id)) return LOC().answer(path, q); return client().then(function (C) { return C.call(path, q); }); }
    function status() {
      if (!getAuth()) { me = null; render(); return; }
      ready.then(function () { return call('/api/status'); }).then(function (st) { me = st && st.loggedIn ? st : null; render(); if (inst && panel && view === 'disc') setView('disc'); loadHome(); }).catch(function () { render(); });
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
    // ---------- 平台切換：網易雲音樂｜Spotify｜QQ 音樂（清單在 music-src.js） ----------
    function SRC() { return window.WarmthMusicSrc || null; }
    var qqMsg = '', qqText = '';
    function srcTabs() {
      var R = SRC(); if (!R) return '';
      var cur = R.current();
      return '<div class="nsrc" role="tablist" aria-label="音樂平台">' + R.list().map(function (p) {
        var on = p.id === cur;
        return '<button type="button" role="tab" aria-selected="' + on + '" class="' + (on ? 'on' : '') + '" data-src="' + esc(p.id) + '">' + esc(p.name) + (p.ready ? '' : '<i>還不能直接播</i>') + '</button>';
      }).join('') + '</div>';
    }
    function otherHtml(p) {
      return srcTabs() + '<div class="h"><span class="lg lgq" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18.5V6l10-2v12.5"/><circle cx="6.5" cy="18.5" r="2.5"/><circle cx="16.5" cy="16.5" r="2.5"/></svg></span>' +
        '<div class="t"><b>' + esc(p.name) + '</b><small>還沒有能直接播放的介面</small></div></div>' +
        '<p class="nwhy">' + esc(p.why || '這個平台還沒接上。') + '</p>' +
        '<form class="nqq"><textarea rows="3" maxlength="2000" aria-label="貼上' + esc(p.name) + '分享的文字，或「歌手 - 歌名」" placeholder="例：分享周杰倫的單曲《晴天》&#10;或：周杰倫 - 晴天">' + esc(qqText) + '</textarea>' +
        '<button class="p" type="submit">到網易雲找這首</button></form>' +
        (qqMsg ? '<p class="qst" role="status">' + esc(qqMsg) + '</p>' : '');
    }
    // Spotify 遙控已登入的裝置，與網易雲的音訊、搜尋、一起聽佇列分開。只有選到分頁才載入。
    var refreshSpotify = null;
    function spotifyMCP() { try { return window.top.WMCP || window.WMCP; } catch (e) { return window.WMCP; } }
    function showSpotify() {
      if (card.getAttribute('data-plat') === 'spotify') return; // 外層播放器的更新不重畫搜尋框
      card.setAttribute('data-plat', 'spotify');
      card.innerHTML = srcTabs() + '<section class="nspotify" aria-label="Spotify"><p class="qst">載入 Spotify…</p></section>';
      var box = card.querySelector('.nspotify');
      Promise.all([spotifyMCP() ? 0 : load('mcp.js'), window.WarmthSpotify ? 0 : load('music-spotify.js')]).then(function () {
        if (!card.contains(box)) return;
        if (!window.WarmthSpotify || !spotifyMCP()) {
          box.innerHTML = '<p class="qst">載入失敗，請切換分頁再試。</p>';
          return;
        }
        refreshSpotify = window.WarmthSpotify(box, spotifyMCP(), W, esc);
      });
    }
    window.addEventListener('wos:unpark', function () { if (refreshSpotify) refreshSpotify(); });
    window.addEventListener('storage', function (e) {
      if (refreshSpotify && (!e.key || /^warmth\.connect\.(servers|perms)$/.test(e.key))) refreshSpotify(e.key === 'warmth.connect.perms');
    });
    // 本機分頁要用到的播放與提示（畫面在 os/music-local.js）
    var locCtx = { card: card, esc: esc, toast: W.toast, go: function (p) { W.go(p); }, refresh: function () { render(); }, now: function () { return nowId(); },
      nameOf: function (id) { var A = null; try { A = window.top.WarmthTaMusic; } catch (e) { A = null; } return A && A.nameOf ? A.nameOf(id) : 'TA'; },
      current: function () { return shelfOf(inst && inst.song(nowId())); },
      play: function (list, s) { if (!inst) return; unlock(); var ids = list.map(addSong); inst.play(-Number(s.id), ids); render(); } };
    // 帳號名片、私人 FM、轉發評論（畫面在 os/music-net.js）
    var NET = window.WarmthMusicNet || null;
    var netCtx = { esc: esc, big: function (n) { return big(n); }, me: function () { return me; }, lists: function () { return lists; }, call: function (p, q) { return call(p, q); }, refresh: function () { render(); }, unlock: function () { unlock(); }, add: function (r) { return addSong(r); },
      now: function () { return nowId(); }, queue: function () { return inst.state.queue; }, play: function (id, ids) { inst.play(id, ids); }, append: function (ids) { inst.setState({ queue: inst.state.queue.concat(ids) }); }, api: function (p, o) { return W.api(p, o); }, toast: W.toast,
      chat: function (conv) { if (W.conversationIntent) W.conversationIntent.send(conv); W.go('Main.dc.html'); } };
    function shelfOf(so) { return so && so.ncm ? { id: so.ncm, t: so.t, a: (so.a || []).join(' / '), al: so.al, pic: so.pic, d: so.dm || so.d, local: isLoc(so.ncm) && LOC().trackOf(so.ncm) ? LOC().trackOf(so.ncm).id : '' } : null; }
    if (window.WarmthShelf) window.WarmthShelf.onChange(function () { likedFromShelf(); render(); });
    // 紅心：畫面上的「喜歡」跟餘溫自己的收藏同一份（以前只存在記憶體，重開就不見）
    function likedFromShelf() { if (!inst || !window.WarmthShelf) return; var m = {}; window.WarmthShelf.read().liked.forEach(function (x) { m[-x.id] = true; }); inst.setState({ liked: m }); }
    if (inst) inst.onLike = function (so, on) {
      var x = shelfOf(so); if (!x || !window.WarmthShelf) return '';
      var r = window.WarmthShelf.like(x, on, 'me'); return r.ok ? '' : r.why;
    };
    function render(img) {
      if (img !== undefined) lastImg = img;
      var R0 = SRC(), P0 = R0 && R0.get(R0.current());
      if (P0 && P0.id === 'spotify') { showSpotify(); return; }
      refreshSpotify = null;
      if (P0 && P0.id === 'local') { if (LOC()) LOC().render(card, locCtx, srcTabs()); else card.innerHTML = srcTabs() + '<p class="nwhy">本機的歌沒有載入，重新打開「音樂」再試。</p>'; return; }
      if (P0 && !P0.ready) {
        // 播放器狀態一變就會重畫：正在打字的時候不要把輸入框換掉（字和游標都會不見）
        var ta1 = card.querySelector('.nqq textarea');
        if (card.getAttribute('data-plat') === P0.id && ta1 && ta1 === document.activeElement && ta1.getAttribute('data-m') === qqMsg) return;
        card.innerHTML = otherHtml(P0); card.setAttribute('data-plat', P0.id);
        var ta2 = card.querySelector('.nqq textarea'); if (ta2) ta2.setAttribute('data-m', qqMsg);
        return;
      }
      card.setAttribute('data-plat', 'netease');
      var st = host.music.state, s = st.song, playing = st.playing;
      var sub = me ? '已登入：' + (me.nickname || '網易雲帳號') : qrKey || busy ? '掃碼登入你的網易雲' : '掃碼登入你的網易雲 · 搜歌、播放、歌詞';
      if (s && host.music.configured) sub = (playing ? '正在播放：' : '暫停中：') + s.name + (s.artist ? ' — ' + s.artist : '');
      var bMore = inst ? '<button data-n="more" aria-expanded="' + panel + '">' + (panel ? '收起' : '發現') + '</button>' : '';
      var btns = me ? bMore
        : qrKey ? '<button data-n="cancel">取消</button>'
        : bMore + '<button class="p" data-n="qr"' + (busy ? ' disabled' : '') + '>掃碼登入</button>';
      if (inst && inst.ncmErr && !qrKey) btns = '<button class="p" data-n="retry">重試</button>';   // 連不上音樂伺服器：只留「重試」
      if (!me) sub = qrKey || busy ? '用網易雲 App 掃下面的二維碼' : '登入後換成你的日推和收藏';
      if (inst && inst.ncmErr && !qrKey) sub = inst.ncmBusy ? '音樂伺服器忙' : '音樂來源暫時連不上';
      card.innerHTML = srcTabs() + '<div class="h"><span class="lg' + (playing ? ' pl' : '') + '" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18.5V6l10-2v12.5"/><circle cx="6.5" cy="18.5" r="2.5"/><circle cx="16.5" cy="16.5" r="2.5"/></svg></span>' +
        '<div class="t"><b>網易雲音樂</b><small>' + esc(sub) + '</small></div><div class="r">' + btns + '</div></div>' +
        (qrKey ? '<div class="qr">' + (lastImg ? '<img alt="網易雲登入二維碼" src="' + lastImg + '">' : '') + '<p class="qst" role="status">' + esc(msg) + '</p>' +
          '<p class="qh">二維碼就在這支手機上？長按圖片「儲存到照片」或截圖，再到網易雲 App 的「掃一掃」→ 右上角「相簿」選它。</p><button data-n="qr">重新取得</button></div>'
          : msg || (inst && inst.ncmErr) ? '<p class="qst" role="status">' + esc(msg || inst.ncmErr) + '</p>' : '') +
        (inst && panel ? '<div class="ntab" role="tablist">' + (me ? [['disc', '發現'], ['daily', '每日推薦'], ['lists', '我的歌單'], ['search', '搜尋'], ['cmt', '評論']] : [['disc', '發現'], ['search', '搜尋'], ['cmt', '評論']]).map(function (t) { var on = view === t[0] || (t[0] === 'lists' && view === 'pl' && plBack === 'lists') || (t[0] === 'disc' && (view === 'heart' || (view === 'pl' && plBack === 'disc'))); return '<button type="button" role="tab" aria-selected="' + on + '" class="' + (on ? 'on' : '') + '" data-v="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>' +
          (view === 'search' ? '<form class="ns2" role="search"><input type="search" enterkeyhint="search" placeholder="搜網易雲的歌，點了就播、也能一起聽" value="' + esc(nq) + '" aria-label="搜網易雲的歌"><button class="p" type="submit">搜尋</button></form>' : '') +
          (view === 'pl' ? '<div class="nph"><button type="button" data-v="' + plBack + '">‹ ' + (plBack === 'disc' ? '發現' : '歌單') + '</button><b>' + esc(plTitle) + '</b><small>' + (plTotal ? plTotal + ' 首' : '') + '</small></div>' : '') +
          (view === 'heart' ? '<div class="nph"><button type="button" data-v="disc">‹ 發現</button><b>♥ 心動模式</b><button type="button" data-n="heart">換一批</button></div>' : '') +
          (view === 'disc' ? discHtml() : '') +
          (view === 'cmt' ? cmtHtml() : '') +
          (view === 'lists' && lists.length ? '<div class="nl">' + lists.map(function (l, i) {
            return '<button type="button" class="ni npl" data-p="' + i + '">' + (l.cover ? '<img alt="" loading="lazy" src="' + esc(l.cover + '?param=96y96') + '">' : '<span class="nc0"></span>') + '<span><b>' + esc(l.liked ? '我喜歡的音樂' : l.name) + '</b><small>' + esc((l.count || 0) + ' 首' + (l.mine ? '' : ' · 收藏的歌單')) + '</small></span></button>';
          }).join('') + '</div>' : '') +
          (nmsg && view !== 'disc' ? '<p class="qst">' + esc(nmsg) + '</p>' : '') +
          (nres.length && view !== 'lists' && view !== 'disc' && view !== 'cmt' ? '<div class="nl">' + nres.map(function (r, i) {
            var on = nowId() === -r.id;
            return '<button type="button" class="ni' + (on ? ' on' : '') + (r.noCopyright ? ' nc' : '') + (r.cover ? ' nim' : '') + '" data-i="' + i + '">' + (r.cover ? '<img alt="" loading="lazy" referrerpolicy="no-referrer" src="' + esc(String(r.cover).replace(/^http:\/\//, 'https://').split('?')[0] + '?param=96y96') + '">' : '') + '<b>' + esc(r.name) + '</b><small>' + esc((r.artists || []).join(' / ')) + (r.album ? ' · ' + esc(r.album) : '') + (r.reason ? ' · ' + esc(r.reason) : '') + (r.noCopyright ? ' · 暫時無法播放' : '') + '</small></button>';
          }).join('') + '</div>' : '') +
          (me ? '<div class="r"><button data-n="logout">登出網易雲</button></div>' : '') : '');
    }
    // ---------- 發現：心動模式、雷達歌單、推薦給你的歌單、網友精選歌單（附建立者頭像）、精品歌單、排行榜 ----------
    var disc = null, discFor = null, radar = [], dlists = {}, cmts = null, cmtFor = 0, cmtSort = 'hot', hotAll = false;
    function big(n) { n = +n || 0; return n >= 1e8 ? (n / 1e8).toFixed(1).replace(/\.0$/, '') + ' 億' : n >= 1e4 ? Math.round(n / 1e4) + ' 萬' : String(n); }
    function img(u, px) { return u ? esc(u + (u.indexOf('?') < 0 ? '?param=' + px + 'y' + px : '')) : ''; }
    function who(c) { return c && c.nickname ? '<span class="nwho">' + (c.avatar ? '<img alt="" loading="lazy" referrerpolicy="no-referrer" src="' + img(c.avatar, 48) + '">' : '<i></i>') + esc(c.nickname) + '</span>' : ''; }
    function tile(key, l) {
      return '<button type="button" class="ntile" data-dl="' + key + '"><span class="nco">' + (l.cover ? '<img alt="" loading="lazy" referrerpolicy="no-referrer" src="' + img(l.cover, 240) + '">' : '<span class="nc0"></span>') +
        (l.plays ? '<em>▶ ' + big(l.plays) + '</em>' : '') + '</span><b>' + esc(l.name) + '</b>' + who(l.creator) + '</button>';
    }
    function sec(t, sub, inner) { return '<section class="nsec"><h4>' + esc(t) + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</h4>' + inner + '</section>'; }
    function discHtml() {
      var so = inst.song(inst.state.cur), from = so && so.ncm && !isLoc(so.ncm) ? '從《' + so.t + '》出發' : '從「我喜歡的音樂」出發';
      var h = (NET ? NET.cardHtml(netCtx) : '') + '<button type="button" class="nheart" data-n="heart"><span class="hh" aria-hidden="true">♥</span><span><b>心動模式</b><small>' + esc(me ? from + '，推一串你會心動的歌' : '登入網易雲後，照你的紅心推歌') + '</small></span><span class="go" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 12 12"><path d="M3 1.6v8.8L10.4 6z" fill="currentColor"/></svg></span></button>';
      if (nmsg) h += '<p class="qst" role="status">' + esc(nmsg) + '</p>';
      if (!disc) return h;
      dlists = {};
      var row = function (k, arr) { return '<div class="nrow">' + arr.map(function (l, i) { dlists[k + i] = l; return tile(k + i, l); }).join('') + '</div>'; };
      if (radar.length) h += sec('雷達歌單', me ? '照你的口味每天更新' : '登入後換成你自己的', row('r', radar));
      if (disc.mine && disc.mine.length) h += sec('推薦給你的歌單', '網易雲每天幫你挑', row('m', disc.mine));
      if (disc.hot && disc.hot.length) {
        var hot = hotAll ? disc.hot : disc.hot.slice(0, 6);
        h += sec('網友精選歌單', '網友自己整理的', '<div class="nl nl2">' + hot.map(function (l, i) {
          dlists['h' + i] = l;
          return '<button type="button" class="ni npl" data-dl="h' + i + '"><span class="rk' + (i < 3 ? ' t' : '') + '">' + (i + 1) + '</span>' + (l.cover ? '<img alt="" loading="lazy" referrerpolicy="no-referrer" src="' + img(l.cover, 120) + '">' : '<span class="nc0"></span>') +
            '<span><b>' + esc(l.name) + '</b>' + who(l.creator) + '<small>' + esc((l.count || 0) + ' 首 · 播放 ' + big(l.plays)) + '</small></span></button>';
        }).join('') + (disc.hot.length > 6 ? '<button type="button" class="nmore" data-n="hotall">' + (hotAll ? '收起' : '看更多（' + disc.hot.length + '）') + '</button>' : '') + '</div>');
      }
      if (disc.quality && disc.quality.length) h += sec('精品歌單', '', row('q', disc.quality));
      if (disc.toplists && disc.toplists.length) h += sec('排行榜', '', '<div class="nl nl2">' + disc.toplists.map(function (l, i) {
        dlists['t' + i] = l;
        return '<button type="button" class="ni npl ntop" data-dl="t' + i + '">' + (l.cover ? '<img alt="" loading="lazy" referrerpolicy="no-referrer" src="' + img(l.cover, 120) + '">' : '<span class="nc0"></span>') +
          '<span><b>' + esc(l.name) + (l.note ? ' <small class="nu">' + esc(l.note) + '</small>' : '') + '</b>' + (l.top3 || []).map(function (t, k) { return '<small><i>' + (k + 1) + '</i>' + esc(t.name) + (t.artist ? ' - ' + esc(t.artist) : '') + '</small>'; }).join('') + '</span></button>';
      }).join('') + '</div>');
      return h;
    }
    function loadDisc() {
      var key = getAuth() + '|' + (me ? 1 : 0);
      if (discFor === key && disc) return;
      discFor = key; var my = viewSeq;
      if (!disc) nmsg = '載入發現頁…（雲端第一次要等它醒來）';
      ready.then(function () { return Promise.all([call('/api/discover'), call('/api/radar').catch(function () { return { lists: [] }; })]); }).then(function (r) {
        disc = r[0] || {}; radar = (r[1] && r[1].lists) || [];
        if (my === viewSeq || view === 'disc') { nmsg = ''; render(); }
      }).catch(function (er) { discFor = null; if (view === 'disc') { nmsg = er.message; render(); } });
    }
    function heart() {
      if (!me) { view = 'disc'; nmsg = '心動模式要先掃碼登入網易雲（照你的紅心推歌）'; render(); return; }
      unlock();
      var so = inst.song(inst.state.cur), my = ++viewSeq;
      if (so && isLoc(so.ncm)) so = null;   // 本機的歌網易雲不認得：改從「我喜歡的音樂」出發
      view = 'heart'; nres = []; nmsg = '心動中…找你會喜歡的歌'; render();
      call('/api/heart', so && so.ncm ? { id: so.ncm } : {}).then(function (d) {
        if (my !== viewSeq) return;
        nres = (d.songs || []).filter(function (x) { return !so || x.id !== so.ncm; });
        nmsg = nres.length ? '' : (d.message || '這次沒有推出歌，換一首再試');
        render();
        var first = -1; nres.some(function (x, i) { if (!x.noCopyright) { first = i; return true; } return false; });
        if (first >= 0) playNcm(first);
      }).catch(function (er) { if (my !== viewSeq) return; nmsg = er.message; render(); });
    }
    // ---------- 評論：正在播的這首，網友的頭像、暱稱、讚數 ----------
    function cmtHtml() {
      if (NET) NET.css();
      var so = inst.song(inst.state.cur);
      if (!so || !so.ncm) return '<p class="qst">先播一首網易雲的歌，這裡就會出現大家的評論</p>';
      if (isLoc(so.ncm)) return '<p class="qst">《' + esc(so.t) + '》是本機的歌，沒有網友評論</p>';
      if (cmtFor !== so.ncm + cmtSort) setTimeout(function () { if (view === 'cmt') loadCmts(false); }, 0);   // 換歌了：換成這首的評論
      var h = '<div class="nph"><b>《' + esc(so.t) + '》的評論</b>' + (cmts && cmts.total ? '<small>' + big(cmts.total) + ' 則</small>' : '') + '</div>' +
        '<div class="nsort">' + [['rec', '推薦'], ['hot', '熱門'], ['new', '最新']].map(function (t) { return '<button type="button" class="' + (cmtSort === t[0] ? 'on' : '') + '" data-cs="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>';
      if (!cmts || !cmts.comments) return h;
      return h + '<div class="ncm">' + cmts.comments.map(function (c, i) {
        return '<div class="nc1">' + (c.avatar ? '<img alt="" loading="lazy" referrerpolicy="no-referrer" src="' + img(c.avatar, 80) + '">' : '<i></i>') +
          '<div><p class="nn"><b>' + esc(c.nickname || '網友') + '</b><span>' + esc([c.timeStr, c.location].filter(Boolean).join(' · ')) + '</span><em>' + (c.liked ? big(c.liked) : '') + '<svg width="12" height="12" viewBox="0 0 24 24"><path d="M12 20.5s-7.5-4.6-9.3-9.2C1.5 8 3.6 4.5 7.2 4.5c2 0 3.6 1.1 4.8 2.7 1.2-1.6 2.8-2.7 4.8-2.7 3.6 0 5.7 3.5 4.5 6.8-1.8 4.6-9.3 9.2-9.3 9.2z" fill="currentColor"/></svg></em></p>' +
          '<p class="nt">' + esc(c.content) + '</p>' + (c.repliedTo ? '<p class="nr">' + esc((c.repliedName ? '@' + c.repliedName + '：' : '') + c.repliedTo) + '</p>' : '') + (NET ? '<button type="button" class="mfw" data-fw="' + i + '">轉發給 TA</button>' : '') + '</div></div>';
      }).join('') + (cmts.more ? '<button type="button" class="nmore" data-n="cmore">載入更多</button>' : '') + '</div>';
    }
    function loadCmts(more) {
      var so = inst.song(inst.state.cur);
      if (!so || !so.ncm || isLoc(so.ncm)) { nmsg = ''; render(); return; }
      if (!more && cmtFor === so.ncm + cmtSort && cmts) { render(); return; }
      var off = more && cmts ? cmts.comments.length : 0, key = so.ncm + cmtSort, my = viewSeq;
      if (!more) { cmts = null; nmsg = '載入評論…'; }
      cmtFor = key; render();
      call('/api/comments', { id: so.ncm, sort: cmtSort, offset: off }).then(function (d) {
        if (cmtFor !== key || my !== viewSeq) return;
        if (cmtSort === 'rec' && d.sort !== 'rec') { cmts = null; nmsg = '推薦評論：現在的音樂伺服器還沒有這個功能，要等它更新。可以先看熱門或最新'; render(); return; }   // 舊伺服器會回熱門：不拿來冒充推薦
        var list = (more && cmts ? cmts.comments : []).concat(d.comments || []);
        cmts = { total: d.total || 0, more: !!d.more, comments: list }; nmsg = list.length ? '' : '這首還沒有評論'; render();
      }).catch(function (er) { if (cmtFor === key) { cmtFor = 0; nmsg = er.message; render(); } });
    }
    card.addEventListener('click', function (e) {
      if (LOC() && LOC().click(e, locCtx)) return;
      var tv = e.target.closest('[data-v]');
      if (tv) { setView(tv.getAttribute('data-v')); return; }
      var pp = e.target.closest('.npl[data-p]');
      if (pp) { openList(lists[+pp.getAttribute('data-p')]); return; }
      var dl = e.target.closest('[data-dl]');
      if (dl) { var L = dlists[dl.getAttribute('data-dl')]; if (L) openList({ id: L.id, name: L.name, count: L.count }, 'disc'); return; }
      var cs = e.target.closest('[data-cs]');
      if (cs) { cmtSort = cs.getAttribute('data-cs'); loadCmts(false); return; }
      var fw = e.target.closest('[data-fw]');
      if (fw && NET && cmts) { NET.openForward(netCtx, shelfOf(inst.song(nowId())), cmts.comments[+fw.getAttribute('data-fw')]); return; }
      if (e.target.closest('[data-net="fm"]')) { NET.startFm(netCtx); return; }
      var it = e.target.closest('.ni[data-i]');
      if (it) { playNcm(+it.getAttribute('data-i')); return; }
      var sb = e.target.closest('.nsrc [data-src]');
      if (sb && SRC()) { var ta0 = card.querySelector('.nqq textarea'); if (ta0) qqText = ta0.value; SRC().set(sb.getAttribute('data-src')); qqMsg = ''; render(); return; }
      var b = e.target.closest('button[data-n]');
      if (!b) return;
      var n = b.getAttribute('data-n');
      if (n === 'qr') startQr();
      else if (n === 'cancel') { stopQr(); msg = ''; render(); }
      else if (n === 'more') { panel = !panel; if (panel && (view === 'daily' && !me || view === 'disc')) setView('disc'); else render(); }
      else if (n === 'retry') loadChart(true);
      else if (n === 'heart') heart();
      else if (n === 'hotall') { hotAll = !hotAll; render(); }
      else if (n === 'cmore') loadCmts(true);
      else if (n === 'logout') { setAuth(''); me = null; msg = '已登出'; lists = []; if (inst) { inst.ncmDaily = null; inst.ncmLiked = null; inst.ncmSimi = null; inst.setState({ ncmV: Date.now() }); } render(); }
      else if (n === 'cloud') { if (host.music.cloud) host.music.cloud(); }
    });
    var sCtl = null;
    function doSearch() {
      nmsg = '搜尋中…'; render();
      if (sCtl) sCtl.abort();   // 又搜了一次：上一次還沒回來的直接取消，不會晚到蓋掉這次的結果
      var ctl = sCtl = typeof AbortController === 'function' ? new AbortController() : null;
      ready.then(client).then(function (C) { return C.search(nq, { limit: 20, signal: ctl && ctl.signal }); }).then(function (d) { if (sCtl === ctl) sCtl = null; nres = (d && d.songs) || []; nmsg = nres.length ? '' : '找不到這首'; render(); })
        .catch(function (er) { if (er && er.kind === 'abort') return; if (sCtl === ctl) sCtl = null; nmsg = er.message; render(); });
    }
    card.addEventListener('input', function (e) { if (LOC() && LOC().input(e, locCtx)) return; if (e.target && e.target.closest && e.target.closest('.nqq')) qqText = e.target.value; });
    card.addEventListener('submit', function (e) {
      e.preventDefault();
      if (LOC() && LOC().submit(e, locCtx)) return;
      if (e.target.closest('.nqq')) {   // QQ 音樂的分享 → 到網易雲找同一首（讀不到歌名就說清楚）
        var ta = card.querySelector('.nqq textarea'), R = SRC(), P = R && R.get(R.current());
        qqText = ta ? ta.value : '';
        var got = P && P.parse ? P.parse(qqText) : [];
        if (!got.length) { qqMsg = '沒有讀到歌名。貼 QQ 音樂「分享」出來的那段文字，或直接打「歌手 - 歌名」。'; render(); return; }
        var g = got[0];
        R.set('netease'); qqMsg = ''; qqText = '';
        nq = (g.artist ? g.artist + ' ' : '') + g.title;
        if (inst) { panel = true; view = 'search'; ++viewSeq; }
        doSearch();
        if (got.length > 1) W.toast('貼了 ' + got.length + ' 首，先找第一首《' + g.title + '》');
        return;
      }
      var inp = card.querySelector('.ns2 input'); nq = inp ? inp.value.trim() : '';
      if (!nq) return;
      try { inp.blur(); } catch (er) { /* 略過 */ }
      doSearch();
    });

    // ---------- 網易雲的歌放進這個播放器：真的聲音、歌詞、封面，也能開「一起聽」 ----------
    // 網易雲的歌用負數 id 加進 inst.SONGS，播放、佇列、一起聽房間都照原本的流程；背後的 <audio> 讓進度跟真的聲音同步
    var panel = false, view = 'disc', lists = [], plTitle = '', plTotal = 0, viewSeq = 0, plBack = 'lists';
    function setView(v) {
      view = v; nmsg = ''; var my = ++viewSeq;
      if (v === 'disc') { nres = []; loadDisc(); render(); return; }
      if (v === 'cmt') { nres = []; loadCmts(false); return; }
      if (v === 'search') { nres = []; render(); return; }
      if (v === 'daily') { nres = []; nmsg = '載入每日推薦…'; render();
        call('/api/daily').then(function (d) { if (my !== viewSeq) return; nres = d.songs || []; nmsg = nres.length ? '' : '今天沒有推薦'; render(); }).catch(function (er) { if (my !== viewSeq) return; nmsg = er.message; render(); }); return; }
      if (v === 'lists') { nres = []; nmsg = lists.length ? '' : '載入歌單…'; render();
        call('/api/playlists').then(function (d) { if (my !== viewSeq) return; lists = d.lists || []; nmsg = lists.length ? '' : '還沒有歌單'; render(); }).catch(function (er) { if (my !== viewSeq) return; nmsg = er.message; render(); }); }
    }
    function openList(l, back) {
      if (!l) return;
      plBack = back || 'lists';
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
      likedFromShelf();
      loadChart();
    }
    // 熱歌榜＝沒登入時唯一的歌。伺服器連不上就明說（卡片上寫原因、留「重試」），不要一直顯示「載入中」、按播放沒反應
    function loadChart(again) {
      if (!inst) return;
      inst.ncmErr = ''; inst.ncmBusy = false; msg = again ? '重新連線中…（伺服器剛醒來要等半分鐘）' : '';
      if (again) render();
      ready.then(function () { return call('/api/chart', { limit: 100 }); }).then(function (d) {
        var ok = (d.songs || []).filter(function (r) { return !r.noCopyright; }).slice(0, 40);
        ok.forEach(addSong); inst.ncmChart = ok.map(function (r) { return -Number(r.id); }); inst.setState({ ncmV: Date.now() });
        if (again) { msg = ''; render(); }
      }).catch(function (er) {
        msg = '';
        // 照實說是哪一種：連不上／逾時、伺服器忙、伺服器回了錯誤。沒有歌就是沒有歌，不放別的歌充數
        inst.ncmBusy = !!(er && er.kind === 'busy');
        inst.ncmErr = inst.ncmBusy ? '音樂伺服器忙（' + (er.message || '太頻繁了') + '），所以現在還沒有歌。等 20 秒按「重試」。'
          : er && er.kind === 'http' ? '音樂來源出錯了（' + er.message + '），所以現在沒有歌、也放不出聲音（不是你的設定問題）。過幾分鐘按「重試」。'
          : '音樂來源暫時連不上：網易雲的音樂伺服器沒有回應，所以現在沒有歌、也放不出聲音（不是你的設定問題）。伺服器可能在休息或網路不通，過幾分鐘按「重試」。';
        inst.setState({ ncmV: Date.now() }); render();
      });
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
        d: Math.round((r.duration || 0) / 1000) || 240, c: [hsl(h, .28), hsl((h + 40) % 360, .68)], py: '', alias: [],
        ncm: Number(r.id), pic: r.cover || '', nc: !!r.noCopyright, lr: [[0, '♪']], dm: Math.round((r.duration || 0) / 1000) });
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
    var blessed = false;
    function unlock() { try { if (!auFor) { AU.src = SILENT; var p = AU.play(); if (p && p.then) p.then(function () { blessed = true; }, function () {}); } } catch (e) { /* 略過 */ } }
    // iPhone／iPad：<audio> 要在使用者點擊的當下 play() 過一次，之後計時器裡的 play()（換歌、取到播放地址後）才放得出聲音。
    // 封面牆、主卡「播放」、迷你播放器、一起聽房間的播放鍵都是先改狀態、晚一點才 play()：以前只有點搜尋結果會先解鎖，
    // 其他入口在 iPhone 上會一直「按一下播放鍵開始」、按了還是沒聲音。現在頁面上任何一次點擊都先解鎖一次
    function bless() {
      if (blessed || !inst) return;
      if (!AU.paused) { blessed = true; return; }
      if (!auFor) { unlock(); return; }
      // 已經載好一首、但被擋下沒出聲：等這次點擊的處理跑完（例如按了播放鍵），還是「要播」就在點擊的當下補一次 play()
      setTimeout(function () {
        if (blessed || !AU.paused || AU.ended || !auFor || !inst.state.playing) return;
        try { var p = AU.play(); if (p && p.then) p.then(function () { blessed = true; }, function () {}); } catch (e) { /* 略過 */ }
      }, 0);
    }
    ['touchend', 'click', 'keydown'].forEach(function (t) { document.addEventListener(t, bless, true); });
    AU.addEventListener('playing', function () { blessed = true; });
    AU.addEventListener('timeupdate', function () { if (startCuts && AU.currentTime > 3) startCuts = 0; });   // 真的放出來了：剛剛那幾次「一開始就結束」不算
    // ---------- 放不了的歌：只給歌名、歌手、原因和「在網易雲打開」，不換成別首（直到你關掉、或這首後來放得出來） ----------
    var missEl = null, missFor = 0, missT = 0;
    function songLink(id) { var C = NC(); return C ? C.songUrl(id) : 'https://music.163.com/song?id=' + encodeURIComponent(String(id).replace(/^-/, '')); }
    function showMiss(so, why) {
      if (!so || !so.ncm || !document.body) return;
      var arts = Array.isArray(so.a) ? so.a : so.a ? [so.a] : [];
      if (!missEl) {
        missEl = document.createElement('div');
        missEl.className = 'wos-ncm-miss'; missEl.setAttribute('role', 'status'); missEl.setAttribute('aria-live', 'polite');
        missEl.addEventListener('click', function (e) { if (e.target.closest('[data-miss="x"]')) hideMiss(); });
        document.body.appendChild(missEl);
      }
      missFor = Number(so.ncm);
      missEl.setAttribute('data-ncm', String(missFor));
      missEl.innerHTML = '<div class="mt"><b>《' + esc(so.t || '這首歌') + '》' + (arts.length && arts[0] !== '網易雲' ? '<span> · ' + esc(arts.join(' / ')) + '</span>' : '') + '</b><small>' + esc(why || '這首暫時無法播放') + '</small></div>' +
        (isLoc(so.ncm) ? '' : '<a class="mo" href="' + esc(songLink(so.ncm)) + '" target="_blank" rel="noopener noreferrer">在網易雲打開</a>') +
        '<button type="button" class="mx" data-miss="x" aria-label="關閉這則提示">✕</button>';
      missEl.hidden = false;
      clearTimeout(missT); missT = setTimeout(function () { hideMiss(); }, 20000);
    }
    function hideMiss(ncm) {
      if (!missEl || missEl.hidden || (ncm != null && Number(ncm) !== missFor)) return;
      clearTimeout(missT); missEl.hidden = true; missFor = 0;
    }
    if (inst && !inst._ncmPlay) {
      // 點到已知放不了的網易雲歌（封面牆、清單、佇列）：同一個提示；連不上音樂伺服器時說「音樂來源暫時連不上」
      inst._ncmPlay = true;
      var oplay = inst.play.bind(inst);
      inst.play = function (id, list) {
        var so0 = inst.song(id);
        if (so0 && so0.ncm && so0.nc) { showMiss(so0, '這首在網易雲暫時無法播放（版權或地區限制）'); return; }
        if (!so0 && inst.ncmOnly && inst.ncmErr) { inst.flash(inst.ncmBusy ? '音樂伺服器忙，現在還沒有歌可以放：等 20 秒按上面網易雲卡片的「重試」' : '音樂來源暫時連不上，現在沒有歌可以放：按上面網易雲卡片的「重試」'); return; }
        return oplay(id, list);
      };
    }
    function playNcm(i) {
      var r = nres[i];
      if (!r || !inst) return;
      if (r.noCopyright) { showMiss({ ncm: r.id, t: r.name, a: r.artists }, '這首在網易雲暫時無法播放（版權或地區限制）'); return; }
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
    // 確認網易雲真的給得出播放地址（角色點歌只點確認過的歌；結果記起來，不重複問）
    var okUrl = {};
    function canPlay(so) {
      if (!so || !so.ncm || so.nc) return Promise.resolve(false);
      if (okUrl[so.ncm]) return Promise.resolve(true);
      return call('/api/playurl', { id: so.ncm }).then(function (d) { if (d && d.url) { okUrl[so.ncm] = true; return true; } so.nc = true; return false; }, function () { return false; });
    }
    if (inst && typeof inst.charRequest === 'function') {
      // 角色主動點歌：先在候選裡找一首確認拿得到音源的，再讓原本的流程點它；一首都沒有就這次不點
      var origReq = inst.charRequest.bind(inst), reqBusy = false;
      inst.charRequest = function () {
        var s = inst.state, k = s.together, Wk = k && inst.WHO[k];
        if (!Wk || reqBusy) return;
        reqBusy = true; inst.setRoom({ asked: true });
        var pool = (inst.ncmSimi || []).concat(inst.deckList().map(function (x) { return x.id; })).filter(function (x, i, a) { var so = inst.song(x); return so && !so.nc && x !== s.cur && a.indexOf(x) === i && !s.req[x]; }).slice(0, 6);
        // App 裡的角色（Wk.live）：先找出幾首（最多 3 首）確定放得出來的，交給 TA 自己的模型挑（Music.dc.html 的 charRequest）；示範角色照舊點第一首
        var okList = [], want = Wk.live ? 3 : 1;
        function done() {
          reqBusy = false;
          if (!okList.length || inst.state.together !== k) return;
          var keep = Wk.fav; Wk.fav = okList;
          inst.setRoom({ asked: false });
          try { origReq(); } finally { Wk.fav = keep; }
        }
        (function tryAt(i) {
          if (i >= pool.length || okList.length >= want) { done(); return; }
          canPlay(inst.song(pool[i])).then(function (ok) {
            if (ok) okList.push(pool[i]);
            tryAt(i + 1);
          });
        })(0);
      };
    }
    // 剛剛拿不到播放地址的那首（沒網址、連不上、伺服器忙）：停著的時候不要每 0.25 秒再問一次（以前會一直打伺服器、被擋成 429），等你再按播放才重試
    var failFor = 0;
    function loadSong(so, at, level) {
      loadingFor = so.ncm; stallSince = 0;
      if (inst.state.together || inst.state.sheet === 'pick') setTimeout(inst.ncmLoadSimi, 0);
      call('/api/playurl', level ? { id: so.ncm, level: level } : { id: so.ncm }).then(function (d) {
        if (loadingFor !== so.ncm) return;
        loadingFor = 0;
        if (!d || !d.url) {
          so.nc = true;
          var why = d && d.message ? d.message : '這首暫時無法播放';
          // 一起聽中拿不到播放地址：不要停在一首沒有聲音的歌上，照佇列放下一首（佇列裡本來就有的歌，不是另外找一首來代替）
          failFor = so.ncm;
          if (inst.state.cur === so.id && inst.state.together) { showMiss(so, why + '。一起聽照佇列放下一首'); inst.next(); return; }
          showMiss(so, why);   // 只給歌名和「在網易雲打開」，不換成別首
          if (inst.state.cur === so.id) inst.setState({ playing: false });
          return;
        }
        okUrl[so.ncm] = true; hideMiss(so.ncm); if (failFor === so.ncm) failFor = 0;
        so.trial = !!d.freeTrial;   // 只有試聽片段（沒登入網易雲或需要 VIP）：播完停下來，不自動換歌
        auFor = so.ncm; urlAt = Date.now(); seekTo = at || 0; expPos = at || 0; AU.src = d.url;
        if (!seekTo) { try { AU.currentTime = 0; } catch (e) { /* 略過 */ } }
        if (inst.state.cur === so.id && inst.state.playing) tryPlay();
        if (d.freeTrial && !at) W.toast('這首只有試聽片段（需要 VIP）');
      }).catch(function (e) { if (loadingFor === so.ncm) loadingFor = 0; if (e && e.kind === 'abort') return; failFor = so.ncm; W.toast(e && e.status === 429 ? '音樂伺服器忙，等 20 秒再按播放' : e.message); if (inst.state.cur === so.id) inst.setState({ playing: false }); });
      if (!so.lrLoaded) {
        so.lrLoaded = true;
        call('/api/lyric', { id: so.ncm }).then(function (d) { so.lr = parseLrc(d && d.lrc); so.lrRaw = d || null; inst.setState({}); }).catch(function () { so.lrLoaded = false; });
      }
    }
    function tryPlay() {
      if (host && host.music && host.music.stopRadio) host.music.stopRadio();
      var p = AU.play();
      if (p && p.catch) p.catch(function (e) {
        if (e && e.name === 'NotAllowedError') { inst.setState({ playing: false }); W.toast('按一下播放鍵開始'); }
      });
    }
    var fixT = 0;
    // 用 App 內建瀏覽器打開（Google App、LINE、IG、FB…）：iPhone／iPad 上這些瀏覽器對串流音樂的限制比 Safari 多
    var INAPP = (function () { var ua = navigator.userAgent || ''; var m = ua.match(/\bGSA\/|FBAN|FBAV|FB_IAB|Instagram|\bLine\/|Threads|Barcelona|MicroMessenger|DuckDuckGo/i); return m ? (/GSA/.test(m[0]) ? 'Google App' : /Line/i.test(m[0]) ? 'LINE' : /Instagram/i.test(m[0]) ? 'Instagram' : /FB/.test(m[0]) ? 'Facebook' : /MicroMessenger/i.test(m[0]) ? '微信' : 'App') : ''; })();
    var IOSD = /iP(hone|ad|od)/.test(navigator.platform || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    var startCuts = 0;
    function diag(why) { var e = AU.error ? AU.error.code : 0, d = AU.duration; return why + ' e' + e + ' n' + AU.networkState + ' r' + AU.readyState + ' t' + Math.round(AU.currentTime || 0) + ' d' + (isFinite(d) ? Math.round(d) : d !== d ? 'x' : 'i') + (INAPP ? ' ' + INAPP : '') + (IOSD ? ' ios' : ''); }   // 給回報用的代碼
    function inAppHint() { return IOSD && INAPP ? '：' + INAPP + ' 內建的瀏覽器放不出網易雲的串流。點右上角「⋯」或分享 →「用 Safari 開啟」，就能正常播放' : ''; }
    function recover(so, why) {   // 重新拿一次播放地址，從剛剛的位置接著播（一次比一次等久一點，不要連續猛打伺服器）
      if (fixT) return;
      if (fixFor !== so.ncm) { fixFor = so.ncm; fixes = 0; }
      if (++fixes > 3) {
        // 重試幾次還是放不出來：停在這首、告訴使用者，不自動切歌（要換歌讓使用者自己按）
        fixes = 0; auFor = 0; failFor = so.ncm; try { AU.pause(); } catch (e) { /* 略過 */ }
        inst.setState({ playing: false });
        var hint = startCuts >= 2 ? inAppHint() : '';
        if (hint) W.toast('這首放不出來' + hint, 9000);
        else showMiss(so, '一直放不出來（網路或音樂伺服器有點慢）：可以再按一次播放，或按下一首換歌（' + diag(why) + '）');
        return;
      }
      var at = Math.max(0, inst.state.pos - 1);
      auFor = 0; try { AU.pause(); } catch (e) { /* 略過 */ }
      if (fixes > 1) W.toast('網路有點慢，重新接上中…（' + diag(why) + '）');
      loadingFor = so.ncm;   // 等待中也算「在取地址」：step 不會另外再要一次
      fixT = setTimeout(function () { fixT = 0; if (loadingFor === so.ncm) loadingFor = 0; if (inst.state.cur === so.id && inst.state.playing) loadSong(so, at, fixes >= 2 ? 'standard' : 'higher'); }, 1200 * fixes);   // 重接時換低一點的音質（另一個網址、檔案也比較小）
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
    AU.addEventListener('ended', function () {
      var so = inst && inst.song(inst.state.cur);
      if (!so || so.ncm !== auFor) return;
      if (so.trial) { inst.setState({ playing: false, pos: 0 }); W.toast('試聽片段結束：這首要網易雲 VIP 才能聽完整版（按下一首換歌）'); return; }
      // 平板／網路不穩時，串流會在歌中間被切斷、瀏覽器也會回報「播完了」：離歌曲長度還差很多，就當作斷線重接，不換歌
      var cutAt = AU.currentTime || 0;
      // 開頭幾秒就「播完」（iPad 上網址放不出來時會這樣）也算斷線：絕不當成真的播完，不然會一首接一首連跳
      if (((so.dm > 30 && cutAt < so.dm - 12) || (!(so.dm > 30) && cutAt < 3)) && !so.trial && !(cutAt >= 5 && so.cutAt != null && Math.abs(so.cutAt - cutAt) < 4)) { so.cutAt = cutAt; if (cutAt < 1) startCuts++; recover(so, 'cut'); return; }   // 同一個位置（5 秒之後）再斷一次＝這個版本就是這麼長，照常換歌
      if (fastNext(so)) return;
      inst.onEnd();
    });
    // 息屏／收到背景時計時器會被瀏覽器凍住或放慢，靠計時器換下一首就會停在播完的那首。
    // 所以：歌放了一陣子就先把「下一首」的播放地址拿好；播完（ended 事件，背景也會來）當下直接換上、接著播，不等計時器。
    var preNext = null, preBusy = 0, pendGo = null, preFail = { ncm: 0, at: 0 };
    function peekNext() {
      var s = inst.state;
      if (s.repeat === 1 || (s.together && s.room && s.room.vote)) return null;   // 單曲循環、一起聽的投票：照原本的流程
      var q = s.queue && s.queue.length ? s.queue : inst.SONGS.map(function (x) { return x.id; }), i = q.indexOf(s.cur);
      for (var n = 0; n < q.length; n++) {
        i += 1;
        if (i >= q.length) { if (!s.together) return null; i = 0; }
        var so = inst.song(q[i]);
        if (so && !so.nc) return so;
      }
      return null;
    }
    function prefetch() {
      var nx = peekNext();
      if (!nx || !nx.ncm || nx.nc || preBusy === nx.ncm) return;
      if (preNext && preNext.ncm === nx.ncm && Date.now() - preNext.at < 12 * 60 * 1000) return;
      if (preFail.ncm === nx.ncm && Date.now() - preFail.at < 60 * 1000) return;   // 剛剛沒拿到：一分鐘內不再問（以前每 0.25 秒問一次）
      preBusy = nx.ncm;
      call('/api/playurl', { id: nx.ncm }).then(function (d) {
        preBusy = 0;
        if (d && d.url) { okUrl[nx.ncm] = true; preNext = { ncm: nx.ncm, url: d.url, trial: !!d.freeTrial, at: Date.now() }; }
        else preFail = { ncm: nx.ncm, at: Date.now() };   // 輪到它時再照一般流程處理（給歌名和「在網易雲打開」）
      }, function () { preBusy = 0; preFail = { ncm: nx.ncm, at: Date.now() }; });
    }
    function fastNext(cur) {
      var nx = peekNext(), pre = preNext;
      if (!nx || !pre || nx.ncm !== pre.ncm || Date.now() - pre.at > 15 * 60 * 1000) return false;
      preNext = null;
      if (inst.state.together && inst.state.room && inst.state.room.vote) inst.resolveVote(true);
      pendGo = { id: nx.id, t: Date.now() };   // 畫面的狀態還沒更新前，step 不要把舊的那首又載回來
      inst.go(nx.id);
      nx.trial = pre.trial;
      auFor = nx.ncm; urlAt = pre.at; seekTo = 0; expPos = 0; stallSince = 0; loadingFor = 0;
      AU.src = pre.url;
      tryPlay();
      if (!nx.lrLoaded) { nx.lrLoaded = true; call('/api/lyric', { id: nx.ncm }).then(function (d) { nx.lr = parseLrc(d && d.lrc); nx.lrRaw = d || null; inst.setState({}); }).catch(function () { nx.lrLoaded = false; }); }
      return true;
    }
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
        if (pendGo) { if (st.cur !== pendGo.id && Date.now() - pendGo.t < 4000) return; pendGo = null; }
        if (!so || !so.ncm) { if (!AU.paused && auFor) AU.pause(); expPos = null; return origStep(); }
        if (auFor !== so.ncm) {   // 還在取播放地址：進度先停著
          if (loadingFor !== so.ncm && (st.playing || (!so.nc && failFor !== so.ncm))) { AU.pause(); loadSong(so); }
          else if (loadingFor !== so.ncm && !AU.paused) AU.pause();
          return;
        }
        if (!st.playing || st.seeking) { if (!AU.paused) AU.pause(); expPos = st.pos; stallSince = 0; return origStep(); }
        if (AU.paused && Date.now() - urlAt > 15 * 60 * 1000) { recover(so, 'expired'); return; }   // 暫停太久，地址過期了：先換新的再播
        if (expPos !== null && Math.abs(st.pos - expPos) > 1.2) { try { AU.currentTime = st.pos; } catch (e) { /* 略過 */ } }   // 使用者拖了進度條
        if (AU.paused && !AU.ended) tryPlay();
        if (AU.readyState < 3 || AU.paused) {   // 緩衝中：不往前走；卡超過 15 秒就重新接
          expPos = st.pos;
          if (AU.ended) return;
          if (!stallSince) stallSince = Date.now(); else if (Date.now() - stallSince > 15000) recover(so, 'stall');
          return;
        }
        stallSince = 0;
        var cur = AU.currentTime;
        if (cur > 8 && !so.trial) prefetch();
        // 換歌只看聲音真的播完（ended）：iPhone 對串流音檔估的長度常常不準，照估的長度數秒會提早切歌
        if (so.d && cur + 0.5 >= so.d && !AU.ended) so.d = Math.ceil(cur + 2);
        st.pos = Math.max(0, cur - 0.25);   // 讓原本的 step 把進度設成真的播放位置（一起聽房間的計時、TA 說話照原本的邏輯）
        origStep();
        expPos = cur;
      };
      // 離開「音樂」時：正在播網易雲的歌就交給外殼接著播（換到別的畫面也不會停），回來時再拿回來。
      // 外殼收起畫面（wos:park，bridge.js 會把這頁的聲音全部暫停）或整頁關掉（pagehide）都算離開；
      // 回到留著的畫面（wos:unpark）或重新打開（載入時）就把歌與進度拿回來，從同一個位置接著播。
      var carried = false, remote = false;
      // 正在放網易雲的歌：這一頁收到背景時不要停（bridge.js 看這個不停聲音、外殼看這個先不收掉這個畫面），
      // 換歌、一起聽的房間、計時都照常在這一頁跑；外殼的靈動島只負責顯示與播放／暫停
      function bgPlaying() { try { var st = inst.state, so = inst.song(st.cur); return !!(st.playing && so && so.ncm && !(AU.ended && so.trial)); } catch (e) { return false; } }
      window.__wosKeep = bgPlaying;
      function songInfo() {
        var st = inst.state, so = inst.song(st.cur) || {}, who = st.together && inst.WHO && inst.WHO[st.together];
        return { at: AU.currentTime || st.pos || 0, duration: so.d || 0, playing: !!st.playing && !AU.paused, together: who ? who.name : '',
          song: { songId: so.ncm || null, name: so.t || '', artist: (so.a || []).join(' / '), album: so.al || '', cover: so.pic ? String(so.pic) + '?param=300y300' : '' } };
      }
      function goRemote() {
        var M = hostMusic(); if (!M || remote) return false;
        var info = songInfo(); info.page = 'Music.dc.html';
        info.remote = {
          toggle: function () { var on = !inst.state.playing; inst.setState({ playing: on }); if (on && auFor) tryPlay(); else { try { AU.pause(); } catch (e) { /* 略過 */ } } setTimeout(pushRemote, 50); },
          next: function () { inst.next(); setTimeout(pushRemote, 400); }, prev: function () { inst.prev(); setTimeout(pushRemote, 400); },
          stop: function () { remote = false; inst.setState({ playing: false }); try { AU.pause(); } catch (e) { /* 略過 */ } }
        };
        remote = !!M.carry(info);
        return remote;
      }
      var lastPush = 0;
      function pushRemote(force) {
        if (!remote) return;
        var now = Date.now(); if (!force && now - lastPush < 900) return; lastPush = now;
        var M = hostMusic(); if (!M || !M.carryUpdate) return;
        try { M.carryUpdate(songInfo()); } catch (e) { /* 略過 */ }
      }
      ['timeupdate', 'play', 'pause', 'loadedmetadata'].forEach(function (ev) { AU.addEventListener(ev, function () { pushRemote(ev !== 'timeupdate'); syncSession(); }); });
      // 系統的媒體控制（Android 通知欄／鎖屏、iPhone 控制中心）：有了它，息屏時瀏覽器也比較不會把聲音停掉
      var msFor = null;
      function syncSession() {
        var ms = navigator.mediaSession; if (!ms) return;
        try {
          var st = inst.state, so = inst.song(st.cur);
          if (!so || !so.ncm) return;
          if (msFor !== so.ncm && window.MediaMetadata) {
            msFor = so.ncm;
            ms.metadata = new window.MediaMetadata({ title: so.t || '', artist: (so.a || []).join(' / '), album: so.al || 'WARMTH · 一起聽', artwork: so.pic ? [{ src: String(so.pic) + '?param=512y512', sizes: '512x512', type: 'image/jpeg' }] : [] });
            var H = {
              play: function () { inst.setState({ playing: true }); tryPlay(); },
              pause: function () { inst.setState({ playing: false }); try { AU.pause(); } catch (e) { /* 略過 */ } },
              nexttrack: function () { inst.next(); },
              previoustrack: function () { inst.prev(); }
            };
            Object.keys(H).forEach(function (k) { try { ms.setActionHandler(k, H[k]); } catch (e) { /* 不支援 */ } });
          }
          ms.playbackState = AU.paused ? 'paused' : 'playing';
          if (ms.setPositionState && isFinite(AU.duration) && AU.duration > 0) ms.setPositionState({ duration: AU.duration, playbackRate: 1, position: Math.min(AU.duration, AU.currentTime || 0) });
        } catch (e) { /* 略過 */ }
      }
      function hostMusic() { try { var P = window.parent; return P && P !== window && P.WarmthOS && P.WarmthOS.music && P.WarmthOS.music.carry ? P.WarmthOS.music : null; } catch (e) { return null; } }
      function handOff(ev) {
        if (carried) return;
        if (ev && ev.type === 'wos:park' && bgPlaying()) { goRemote(); return; }   // 留在背景自己放
        if (remote) { var M0 = hostMusic(); remote = false; try { if (M0 && M0.carrying) M0.takeBack(); } catch (e) { /* 略過 */ } }   // 這一頁要被關掉了：改成把歌交給外殼
        try {
          var st = inst.state, so = inst.song(st.cur), M = hostMusic();
          if (!(M && so && so.ncm && auFor === so.ncm && st.playing && AU.src && /^(https?|blob):/.test(AU.src) && !AU.ended)) return;
          var who = st.together && inst.WHO && inst.WHO[st.together];
          carried = !!M.carry({ src: AU.src, at: AU.currentTime || st.pos || 0, duration: so.d || 0, ncm: so.ncm, trial: !!so.trial, page: 'Music.dc.html',
            together: who ? who.name : '',
            song: { songId: so.ncm, name: so.t, artist: (so.a || []).join(' / '), album: so.al || '', cover: so.pic ? String(so.pic) + '?param=300y300' : '' },
            meta: { id: so.ncm, name: so.t, artists: so.a || [], album: so.al || '', duration: (so.d || 0) * 1000, cover: so.pic || '', urlAt: urlAt },
            // 外殼播不起來（iPhone 還沒點過）：這一頁留在背景自己接著播
            fail: function () { if (!carried) return; carried = false; try { var p = AU.play(); if (p && p.catch) p.catch(function () {}); } catch (e) { /* 略過 */ } } });
        } catch (e) { /* 略過 */ }
        try { AU.pause(); } catch (e) { /* 略過 */ }
      }
      function takeBack() {
        var M = hostMusic();
        if (remote) { remote = false; try { if (M && M.carrying) M.takeBack(); } catch (e) { /* 略過 */ } return; }   // 一直在這一頁放：拿回顯示就好
        var back = M && M.carrying && M.takeBack ? M.takeBack() : null, was = carried;
        carried = false;
        if (back && back.remote) back = null;
        if (!back || !back.ncm) { if (was && inst.state.playing) inst.setState({ playing: false }); return; }   // 交出去的歌在外殼被按了「停止」：回來時不要自己又放起來
        var meta = back.meta || { id: back.ncm, name: '', artists: [], album: '', duration: 0, cover: '' };
        var id = addSong(meta), so = inst.song(id);
        if (!so) return;
        if (back.ended) { inst.play(id); return; }
        if (auFor !== so.ncm || AU.src !== back.src) { auFor = so.ncm; urlAt = meta.urlAt || Date.now(); seekTo = back.at || 0; AU.src = back.src; }
        else { try { AU.currentTime = back.at || 0; } catch (e) { /* 略過 */ } }
        expPos = back.at || 0; stallSince = 0;
        inst.play(id);
        inst.setState({ pos: back.at || 0, playing: !!back.playing });
        if (back.playing) tryPlay(); else { try { AU.pause(); } catch (e) { /* 略過 */ } }
      }
      // 交棒期間這一頁不要自己又把 <audio> 播起來（畫面收著時計時器可能還在跑）
      var stepIn = inst.step;
      inst.step = function () { if (carried) return; return stepIn.apply(inst, arguments); };
      window.addEventListener('wos:park', handOff);
      window.addEventListener('wos:unpark', function () { if (carried || remote) takeBack(); });
      window.addEventListener('pagehide', function () { handOff(); try { AU.pause(); } catch (e) { /* 略過 */ } });
      // TA 點歌、切歌（os/music-ta.js，要使用者先打開開關）：這一頁開著或在背景放，就用這裡的播放器
      try {
        var TM = window.top.WarmthTaMusic, gone = false;
        if (TM && TM.attach) {
          var off = TM.attach({
            alive: function () { return !gone; },
            active: function () { return remote || (!carried && !document.documentElement.matches('.wos-parked')); },
            now: function () { var st = inst.state, so = inst.song(st.cur); return so && so.ncm ? { id: so.ncm, t: so.t, a: (so.a || []).join(' / '), al: so.al || '', pic: so.pic || '', d: so.d || 0, playing: !!st.playing } : null; },
            play: function (r) { if (failFor === Number(r.id)) failFor = 0; var id = addSong(r), q = inst.state.queue.slice(), at = q.indexOf(inst.state.cur); if (q.indexOf(id) < 0) q.splice(at + 1, 0, id); if (!inst.state.cur) q = [id]; inst.play(id, q); setTimeout(pushRemote, 400); },
            // 點的那首真的出聲了嗎："ok"、放不出來的原因，或空字串（還在載）
            how: function (id) { id = Number(id); if (auFor === id && !AU.paused && AU.currentTime > 0.1) return 'ok'; var x = inst.song(-id); return x && x.nc ? '這首現在不能播' : failFor === id ? '音樂來源暫時放不出來' : ''; },
            next: function () { inst.next(); setTimeout(pushRemote, 400); }, prev: function () { inst.prev(); setTimeout(pushRemote, 400); },
            toggle: function (on) { inst.setState({ playing: !!on }); if (on && auFor) tryPlay(); else { try { AU.pause(); } catch (e) { /* 略過 */ } } setTimeout(pushRemote, 50); }
          });
          window.addEventListener('pagehide', function () { gone = true; off(); });
        }
      } catch (e) { /* 略過 */ }
      setTimeout(takeBack, 0);
    }
    css.textContent += '.wos-ncm .nsrc{display:flex;gap:4px;padding:3px;border-radius:14px;background:rgba(0,0,0,.22)}' +
      '.wos-ncm .nsrc button{flex:1;height:auto;min-height:38px;padding:4px 8px;border-radius:11px;font-size:12.5px;line-height:1.25;color:#C9D5F2;background:transparent;box-shadow:none}' +
      '.wos-ncm .nsrc button.on{color:#0B0A24;background:linear-gradient(110deg,#E8EEFF,#D9CCFF)}' +
      '.wos-ncm .nsrc button i{display:block;font-style:normal;font-size:10.5px;font-weight:600;opacity:.75}' +
      '.wos-ncm .nspotify{display:flex;flex-direction:column;gap:10px;min-width:0;overflow-wrap:anywhere}' +
      '.wos-ncm .sp-actions,.wos-ncm .sp-row{display:flex;align-items:center;gap:6px}' +
      '.wos-ncm .sp-actions button{flex:1;min-height:38px;padding:0 4px}' +
      '.wos-ncm .sp-row .ni{flex:1;min-width:0}.wos-ncm .sp-row .ni b{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '.wos-ncm .sp-row .ni b span{font-size:10px;margin-right:4px}.wos-ncm .sp-row button[data-sp=add]{height:38px;padding:0 10px}' +
      '.wos-ncm .lg.lgq{background:radial-gradient(120% 120% at 30% 20%,#9BF0B4,#2FB35B 55%,#13703A);box-shadow:inset 0 1px 0 rgba(255,255,255,.5),0 8px 18px -8px rgba(47,179,91,.8)}' +
      '.wos-ncm .nwhy{margin:0;font-size:12.5px;line-height:1.6;color:#C9D5F2}' +
      '.wos-ncm .nqq{display:flex;flex-direction:column;gap:8px}.wos-ncm .nqq textarea{width:100%;box-sizing:border-box;min-height:74px;padding:10px 12px;border:0;border-radius:14px;font:inherit;font-size:14px;line-height:1.5;color:#EAF1FF;background:rgba(0,0,0,.28);box-shadow:inset 0 0 0 1px rgba(200,215,255,.16);resize:vertical;font-size:16px}' +
      '.wos-ncm .nqq button{align-self:flex-end;height:38px}' +
      '.wos-ncm .ni.nim{display:grid;grid-template-columns:40px 1fr;column-gap:10px;align-items:center}.wos-ncm .ni.nim>img{grid-row:1 / span 2;width:40px;height:40px;border-radius:9px;object-fit:cover;background:linear-gradient(150deg,#3B4A86,#8C6FD8)}.wos-ncm .ni.nim>b,.wos-ncm .ni.nim>small{grid-column:2;min-width:0}' +
      '.wos-ncm .ntab{display:flex;gap:6px}.wos-ncm .ntab button{flex:1;height:34px;padding:0 8px;font-size:13px}.wos-ncm .ntab button.on{color:#0B0A24;background:linear-gradient(110deg,#8FB8FF,#B49CFF 55%,#FF9FCF)}' +
      '.wos-ncm .nph{display:flex;align-items:center;gap:10px}.wos-ncm .nph button{flex:none;height:30px;padding:0 12px;font-size:12.5px}.wos-ncm .nph b{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.wos-ncm .nph small{margin:0}' +
      '.wos-ncm .ni.npl{display:flex;align-items:center;gap:10px}.wos-ncm .npl>img,.wos-ncm .npl>.nc0{width:42px;height:42px;flex:none;border-radius:10px;object-fit:cover;background:linear-gradient(150deg,#3B4A86,#8C6FD8)}.wos-ncm .npl>span{min-width:0;flex:1}' +
      '.wos-ncm .ns2{display:flex;gap:8px}.wos-ncm .ns2 input{flex:1;min-width:0;height:38px;padding:0 14px;border:0;border-radius:19px;font:inherit;font-size:14px;color:#EAF1FF;background:rgba(0,0,0,.28);box-shadow:inset 0 0 0 1px rgba(200,215,255,.16)}' +
      '.wos-ncm .nl{display:flex;flex-direction:column;gap:6px;max-height:340px;overflow:auto;-webkit-overflow-scrolling:touch}.wos-ncm .nl>*{flex:none}' +
      '.wos-ncm .ni{display:block;width:100%;height:auto;min-height:48px;padding:8px 12px;text-align:left;border-radius:14px;background:rgba(255,255,255,.06)}' +
      '.wos-ncm .ni b{font-size:14px}.wos-ncm .ni small{margin-top:2px}.wos-ncm .ni.on{box-shadow:inset 0 0 0 1.5px #B49CFF;background:rgba(180,156,255,.14)}.wos-ncm .ni.nc{opacity:.5}';
    css.textContent += '.wos-ncm .ntab{overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch}.wos-ncm .ntab::-webkit-scrollbar{display:none}.wos-ncm .ntab button{flex:1 0 auto}' +
      '.wos-ncm .nheart{display:flex;align-items:center;gap:12px;width:100%;height:auto;padding:12px 14px;text-align:left;border-radius:18px;background:linear-gradient(115deg,rgba(255,111,145,.28),rgba(180,156,255,.22));box-shadow:inset 0 0 0 1px rgba(255,170,200,.3)}' +
      '.wos-ncm .nheart .hh{width:38px;height:38px;flex:none;border-radius:19px;display:flex;align-items:center;justify-content:center;font-size:19px;color:#fff;background:radial-gradient(120% 120% at 30% 20%,#FF9AB5,#F0436E 60%,#A11F4A)}' +
      '.wos-ncm .nheart>span:nth-child(2){flex:1;min-width:0}.wos-ncm .nheart .go{font-size:12px;color:#FFD3E1}' +
      '.wos-ncm .nsec h4{display:flex;align-items:baseline;gap:8px;margin:6px 2px 8px;font-size:14px;letter-spacing:.04em;color:#EAF1FF}.wos-ncm .nsec h4 small{display:inline;margin:0;font-weight:500}' +
      '.wos-ncm .nrow{display:flex;gap:10px;overflow-x:auto;padding-bottom:4px;scroll-snap-type:x proximity;scrollbar-width:none;-webkit-overflow-scrolling:touch}.wos-ncm .nrow::-webkit-scrollbar{display:none}' +
      '.wos-ncm .ntile{flex:none;width:112px;height:auto;padding:0;display:flex;flex-direction:column;gap:4px;text-align:left;background:none;box-shadow:none;border-radius:0;scroll-snap-align:start}' +
      '.wos-ncm .nco{position:relative;display:block;width:112px;height:112px;border-radius:14px;overflow:hidden;background:linear-gradient(150deg,#3B4A86,#8C6FD8)}.wos-ncm .nco img,.wos-ncm .nco .nc0{width:100%;height:100%;object-fit:cover;display:block}' +
      '.wos-ncm .nco em{position:absolute;right:5px;top:5px;padding:1px 6px;border-radius:8px;font-style:normal;font-size:10.5px;font-weight:700;color:#fff;background:rgba(0,0,0,.38)}' +
      '.wos-ncm .ntile>b{font-size:12.5px;font-weight:700;line-height:1.35;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;white-space:normal}' +
      '.wos-ncm .nwho{display:flex;align-items:center;gap:5px;min-width:0;margin-top:2px;font-size:11.5px;color:#C9D5F2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '.wos-ncm .nwho img,.wos-ncm .nwho i{width:16px;height:16px;flex:none;border-radius:8px;object-fit:cover;background:#5A6AA8}' +
      '.wos-ncm .nl2{max-height:none;overflow:visible}.wos-ncm .nl2 .npl>img,.wos-ncm .nl2 .npl>.nc0{width:52px;height:52px;border-radius:12px}.wos-ncm .npl b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '.wos-ncm .ntop small{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.wos-ncm .ntop .nu{display:inline;font-size:11px;font-weight:500}' +
      '.wos-ncm .nmore{width:100%;height:34px;font-size:12.5px}' +
      '.wos-ncm .nsort{display:flex;gap:6px}.wos-ncm .nsort button{height:28px;padding:0 12px;font-size:12px}.wos-ncm .nsort button.on{color:#0B0A24;background:#C9D8FF}' +
      '.wos-ncm .ncm{display:flex;flex-direction:column;gap:10px}.wos-ncm .nc1{display:flex;gap:10px;align-items:flex-start}' +
      '.wos-ncm .nc1>img,.wos-ncm .nc1>i{width:34px;height:34px;flex:none;border-radius:17px;object-fit:cover;background:#5A6AA8}.wos-ncm .nc1>div{flex:1;min-width:0}' +
      '.wos-ncm .nn{display:flex;align-items:baseline;gap:6px;margin:0;font-size:12px}.wos-ncm .nn b{display:inline;font-size:12.5px;color:#D9E4FF;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:45%}' +
      '.wos-ncm .nn span{flex:1;min-width:0;color:#8F9DC2;font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.wos-ncm .nn em{flex:none;font-style:normal;font-size:11px;color:#FFB3C8}' +
      '.wos-ncm .nt{margin:3px 0 0;font-size:13.5px;line-height:1.55;color:#EEF3FF;white-space:pre-wrap;word-break:break-word}' +
      '.wos-ncm .nr{margin:5px 0 0;padding:6px 9px;border-radius:10px;font-size:12px;line-height:1.5;color:#AEBCDC;background:rgba(255,255,255,.05)}';
    // 放不了的提示：跟這一頁的提示框（bridge.css 的 .wos-toast）同一套顏色和陰影（介面工作室換主題也跟著換），按鈕用主要按鈕的樣子
    css.textContent += '.wos-ncm-miss{position:fixed;left:50%;bottom:calc(env(safe-area-inset-bottom,0px) + 96px);transform:translateX(-50%);z-index:2147482990;box-sizing:border-box;width:calc(100% - 24px);max-width:420px;display:flex;align-items:center;gap:8px;padding:8px 4px 8px 16px;border-radius:20px;color:var(--wk-ink,#EEF3FF);background:var(--wk-surface-solid,rgba(14,16,42,.94));font-family:var(--wk-sans,inherit);box-shadow:var(--wk-edge,inset 0 0 0 1px rgba(200,215,255,.18)),var(--wk-float-shadow,0 16px 36px -14px rgba(0,0,0,.6))}' +
      '.wos-ncm-miss[hidden]{display:none}.wos-ncm-miss .mt{flex:1;min-width:0}' +
      '.wos-ncm-miss b{display:block;font-size:14px;font-weight:700;line-height:1.35;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.wos-ncm-miss b span{font-weight:500;color:var(--wk-ink-3,#AEBCDC)}' +
      '.wos-ncm-miss small{display:block;margin-top:2px;font-size:12px;line-height:1.45;color:var(--wk-ink-2,#C9D5F2);overflow-wrap:anywhere}' +
      '.wos-ncm-miss .mo{flex:none;display:inline-flex;align-items:center;min-height:44px;padding:0 16px;border-radius:22px;font-size:13px;font-weight:700;text-decoration:none;color:var(--wk-btn-ink,#0B0A24);background:var(--wk-btn,linear-gradient(110deg,#8FB8FF,#B49CFF 55%,#FF9FCF));box-shadow:var(--wk-btn-shadow,none)}' +
      '.wos-ncm-miss .mx{flex:none;width:44px;height:44px;padding:0;border:0;border-radius:22px;font-size:15px;color:var(--wk-ink-2,#C9D5F2);background:transparent;cursor:pointer}';
    css.textContent += '.wos-ncm .qr{display:flex;flex-direction:column;align-items:center;gap:8px;padding:6px 0 2px}' +
      '.wos-ncm .qr img{width:200px;height:200px;border-radius:16px;background:#fff;image-rendering:pixelated;-webkit-touch-callout:default}' +
      '.wos-ncm .qst{margin:0;font-size:13px;color:#EAF1FF;text-align:center}.wos-ncm .qh{margin:0;font-size:12px;line-height:1.5;color:#AEBCDC;text-align:center}' +
      '.wos-ncm button[disabled]{opacity:.55}';
    // ---------- 發現頁的美術：分段式分頁、發光的心動模式、有陰影的封面、分隔線列表、名次 ----------
    css.textContent += [
      '.wos-ncm{--ink:#F1F4FF;--sub:#9AA6CB;--line:rgba(255,255,255,.07);--acc1:#FF8DB4;--acc2:#B69CFF}',
      '.wos-ncm .ntab{gap:2px;padding:4px;border-radius:15px;background:rgba(6,8,30,.42);box-shadow:inset 0 0 0 1px rgba(255,255,255,.06)}',
      '.wos-ncm .ntab button{height:32px;padding:0 14px;border-radius:11px;font-size:13px;font-weight:700;letter-spacing:.04em;color:#A9B4D6;background:transparent;box-shadow:none;transition:background .25s,color .25s}',
      '.wos-ncm .ntab button.on{color:#fff;background:linear-gradient(180deg,rgba(255,255,255,.2),rgba(255,255,255,.1));box-shadow:inset 0 1px 0 rgba(255,255,255,.22),0 6px 16px rgba(0,0,0,.28)}',
      '.wos-ncm .nheart{position:relative;overflow:hidden;gap:14px;padding:14px 14px 14px 16px;border-radius:22px;background:radial-gradient(130% 160% at 0% 0%,rgba(255,118,166,.5),rgba(255,118,166,0) 58%),radial-gradient(120% 140% at 100% 100%,rgba(140,118,255,.42),rgba(140,118,255,0) 60%),rgba(20,16,48,.55);box-shadow:inset 0 0 0 1px rgba(255,196,220,.22),0 12px 28px rgba(8,4,30,.35)}',
      '.wos-ncm .nheart::after{content:"";position:absolute;inset:0;background:linear-gradient(115deg,rgba(255,255,255,0) 35%,rgba(255,255,255,.12) 50%,rgba(255,255,255,0) 65%);transform:translateX(-100%);animation:ywsheen 5.5s ease-in-out infinite;pointer-events:none}',
      '@keyframes ywsheen{0%,55%{transform:translateX(-100%)}85%,100%{transform:translateX(100%)}}',
      '.wos-ncm .nheart .hh{width:44px;height:44px;border-radius:22px;font-size:20px;box-shadow:0 8px 18px rgba(240,67,110,.45);animation:ywbeat 2.4s ease-in-out infinite}',
      '@keyframes ywbeat{0%,100%{transform:scale(1)}12%{transform:scale(1.1)}24%{transform:scale(1)}36%{transform:scale(1.07)}48%{transform:scale(1)}}',
      '@media (prefers-reduced-motion:reduce){.wos-ncm .nheart::after,.wos-ncm .nheart .hh{animation:none}}',
      '.wos-ncm .nheart b{font-size:15.5px;letter-spacing:.06em;color:#fff}.wos-ncm .nheart small{margin-top:3px;color:#F3D9E6}',
      '.wos-ncm .nheart .go{width:34px;height:34px;flex:none;border-radius:17px;display:flex;align-items:center;justify-content:center;color:#3A1430;background:linear-gradient(180deg,#fff,#FFE3EE);box-shadow:0 6px 14px rgba(0,0,0,.25)}',
      '.wos-ncm .nsec{margin-top:6px}.wos-ncm .nsec h4{margin:14px 2px 10px;font-size:16px;font-weight:800;letter-spacing:.03em;color:var(--ink)}',
      '.wos-ncm .nsec h4::before{content:"";width:4px;height:15px;margin-right:2px;align-self:center;border-radius:2px;background:linear-gradient(180deg,var(--acc1),var(--acc2))}',
      '.wos-ncm .nsec h4 small{font-size:11.5px;color:var(--sub);letter-spacing:.02em}',
      '.wos-ncm .nrow{gap:12px;margin:0 -8px 0 -2px;padding:0 8px 8px 2px}',
      '.wos-ncm .ntile{width:118px;gap:6px}.wos-ncm .ntile:active .nco{transform:scale(.97)}',
      '.wos-ncm .nco{width:118px;height:118px;border-radius:18px;box-shadow:0 12px 24px rgba(4,6,24,.42);transition:transform .2s}',
      '.wos-ncm .nco::after{content:"";position:absolute;inset:0;border-radius:inherit;background:linear-gradient(180deg,rgba(0,0,0,.18),rgba(0,0,0,0) 32%);box-shadow:inset 0 0 0 1px rgba(255,255,255,.08);pointer-events:none}',
      '.wos-ncm .nco em{z-index:1;right:6px;top:6px;padding:2px 7px;border-radius:9px;font-size:10px;letter-spacing:.02em;background:rgba(10,12,30,.42);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}',
      '.wos-ncm .ntile>b{font-size:12.5px;color:#E9EDFF}.wos-ncm .nwho{font-size:11px;color:var(--sub)}',
      '.wos-ncm .nwho img,.wos-ncm .nwho i{width:16px;height:16px;box-shadow:0 0 0 1.5px rgba(255,255,255,.18)}',
      '.wos-ncm .nl2{gap:0}.wos-ncm .nl2 .ni{min-height:0;padding:10px 4px;border-radius:0;background:transparent;box-shadow:none;border-bottom:1px solid var(--line)}',
      '.wos-ncm .nl2 .ni:last-of-type{border-bottom:0}.wos-ncm .nl2 .ni:active{background:rgba(255,255,255,.04)}',
      '.wos-ncm .nl2 .npl>img,.wos-ncm .nl2 .npl>.nc0{width:56px;height:56px;border-radius:13px;box-shadow:0 8px 16px rgba(4,6,24,.35)}',
      '.wos-ncm .npl>.rk{width:20px;flex:none;margin-right:-2px;text-align:center;font-size:14px;font-weight:800;font-style:italic;color:#6F7BA3}.wos-ncm .npl>.rk.t{background:linear-gradient(180deg,#FFD0E0,#C9B5FF);-webkit-background-clip:text;background-clip:text;color:transparent}',
      '.wos-ncm .npl b{font-size:14px;color:var(--ink)}.wos-ncm .nl2 .npl small{color:var(--sub);font-size:11.5px}',
      '.wos-ncm .nmore{margin-top:4px;height:36px;border-radius:12px;color:#C9D3F2;background:rgba(255,255,255,.04);box-shadow:none}',
      '.wos-ncm .nl2 .ntop{margin-bottom:8px;padding:10px;border-radius:18px;border-bottom:0;background:linear-gradient(110deg,rgba(255,255,255,.06),rgba(255,255,255,.02));box-shadow:inset 0 0 0 1px rgba(255,255,255,.06)}',
      '.wos-ncm .nl2 .ntop>img,.wos-ncm .nl2 .ntop>.nc0{width:72px;height:72px;border-radius:14px}',
      '.wos-ncm .ntop b{margin-bottom:3px}.wos-ncm .ntop small{display:flex;align-items:center;gap:6px;margin-top:2px;color:#C3CCEA}',
      '.wos-ncm .ntop small i{width:12px;flex:none;font-style:italic;font-weight:800;color:#7F8AB0}.wos-ncm .ntop span>small:nth-of-type(1) i{color:#FF9DBF}.wos-ncm .ntop span>small:nth-of-type(2) i{color:#C7B2FF}.wos-ncm .ntop span>small:nth-of-type(3) i{color:#9FC3FF}',
      '.wos-ncm .ntop b small.nu{display:inline;color:var(--sub)}',
      '.wos-ncm .nl .ni:not(.npl){background:rgba(255,255,255,.035);box-shadow:none;border-radius:13px}',
      '.wos-ncm .nl .ni.on:not(.npl){background:linear-gradient(90deg,rgba(255,141,180,.16),rgba(182,156,255,.1));box-shadow:inset 3px 0 0 var(--acc1)}',
      '.wos-ncm .nsort{padding:3px;gap:2px;border-radius:12px;background:rgba(6,8,30,.38);align-self:flex-start}.wos-ncm .nsort button{height:26px;padding:0 14px;border-radius:9px;box-shadow:none;background:transparent;color:#A9B4D6}',
      '.wos-ncm .nsort button.on{color:#fff;background:rgba(255,255,255,.16)}',
      '.wos-ncm .ncm{gap:0}.wos-ncm .nc1{padding:12px 0;border-bottom:1px solid var(--line)}.wos-ncm .nc1:last-of-type{border-bottom:0}',
      '.wos-ncm .nc1>img,.wos-ncm .nc1>i{width:36px;height:36px;border-radius:18px;box-shadow:0 0 0 2px rgba(255,255,255,.1)}',
      '.wos-ncm .nn b{color:#DCE4FF;font-weight:700}.wos-ncm .nn em{display:flex;align-items:center;gap:3px;color:#FF9DBF}',
      '.wos-ncm .nt{margin-top:5px;font-size:14px;line-height:1.6;color:var(--ink)}',
      '.wos-ncm .nr{margin-top:7px;padding:7px 10px;border-radius:0 10px 10px 0;background:rgba(255,255,255,.04);box-shadow:inset 2px 0 0 rgba(182,156,255,.55)}'
    ].join('');
    render();
    status();
    var off = host.music.on(function () { render(); });
    window.addEventListener('storage', function (e) { if (e.key === AUTH) status(); });   // 在播放器裡登入／登出也同步
    window.addEventListener('pagehide', function () { off && off(); });
  });

  // ============================================================
  // 音樂 · 一起聽的對象：App 裡真的角色（官方角色＋自己建立的），和聊天室的「一起聽」是同一份狀態
  // 設計稿只有沈硯、江逾白、顧聞舟三位；聊天室用的代號（slotKey）在這裡也用同一個，localStorage「warmth.listen」兩邊共用：
  // 聊天裡邀請 → 這裡也是「一起聽中」；這裡邀請或結束 → 聊天室同步（兩個畫面都開著時靠 storage 事件）
  // ============================================================
  W.adapt('Music', function (inst) {
    if (!LIVE || !inst || !inst.WHO || typeof inst.startSession !== 'function') return;
    var TPL = ['yan', 'bai', 'zhou'], tpl = {}, CID = {};
    TPL.forEach(function (k) { if (inst.WHO[k]) tpl[k] = inst.WHO[k]; });
    // App 裡的角色沒有寫好的台詞：房間裡 TA 說的每一句都來自 TA 自己的模型（下面的 aiSay），沒設定 AI 時不替 TA 說話（2026-12-17）
    function liveWho(w) { return Object.assign(w, { live: true, say: [], like: [], fav: [], status: '聊天室裡的角色', dot: 'var(--mk-ink3)' }); }
    function readListen() { var v = inst.lsJson('warmth.listen', null); return v && v.who && Date.now() - (v.at || 0) < 45 * 60000 ? v : null; }
    // 角色自己的頭像（角色資料裡的那張）帶進一起聽：WHO[key].pic。使用者在音樂頁替 TA 另外選的相簿照片優先（Music.dc.html 的 face()）。
    // 內建那批「一個大字」的 SVG 不算（照舊畫底色＋一個字）；/uploads/… 存在外殼那邊，跟外殼拿回來換成 blob 網址，拿到後補上再重畫一次。
    function picOf(ch, key) {
      var a = ch && typeof ch.avatar === 'string' ? ch.avatar.trim() : '';
      var up = /^(?:https?:\/\/[^/]+)?(\/uploads\/[\w.-]+)$/.exec(a);
      if (up) {
        var H = null; try { H = window.parent !== window && window.parent.WarmthOS; } catch (er) { H = null; }
        Promise.resolve(H && typeof H.fetch === 'function' ? H.fetch(up[1]) : fetch(up[1])).then(function (r) { if (!r || !r.ok) throw new Error('HTTP'); return r.blob(); })
          .then(function (b) { if (inst.WHO[key]) { inst.WHO[key].pic = URL.createObjectURL(b); inst.setState({ ncmV: Date.now() }); } }, function () { /* 拿不到：畫底色＋一個字 */ });
        return '';
      }
      if (!/^(https?:|data:image\/|blob:|\.?\/(?!uploads\/))/.test(a) || /\.svg(?:[?#]|$)/i.test(a)) return '';
      if (/^(data:image\/|blob:)/.test(a)) return a;
      try { return new URL(a, window.top.location.href).href; } catch (e) { return ''; }
    }
    function applyListen() {
      var inv = readListen(), s = inst.state;
      if (inv && inst.WHO[inv.who]) {
        if (s.together === inv.who) { if (inst.aiProbe) inst.aiProbe(); return; }   // 角色名單剛讀好：問一下 TA 有沒有設定 AI（沒有就在房間裡說）
        if (s.together) inst.endSession();
        inst.startSession(inv.who, false);
        inst.flash(inst.WHO[inv.who].name + ' 在一起聽 · 右下角可以打開房間');
      } else if (!inv && s.together && !s.inviting) inst.endSession();
    }
    Promise.all([W.api('/api/characters'), W.api('/api/conversations')]).then(function (r) {
      var chars = Array.isArray(r[0]) ? r[0] : [], convs = Array.isArray(r[1]) ? r[1] : [], byId = {}, keys = [], i = 0;
      chars.forEach(function (c) { if (c && c.id) byId[c.id] = c; });
      convs.forEach(function (c) {
        if (!c || c.type !== 'direct' || !c.members || c.members.length !== 1) return;
        var ch = byId[c.members[0]];
        if (!ch || !ch.name) return;
        var key = slotKey(ch);
        if (keys.indexOf(key) >= 0) return;
        keys.push(key);
        CID[key] = ch.id;
        // 名字剛好是設計稿的沈硯／江逾白／顧聞舟：一樣是你自己的角色，設計稿的台詞、最愛的歌、「在線」狀態全部拿掉
        if (inst.WHO[key]) { liveWho(inst.WHO[key]); inst.WHO[key].name = ch.name; inst.WHO[key].pic = picOf(ch, key); return; }
        var t = tpl[TPL[i++ % TPL.length]] || {}, h = hashHue(ch.name);
        inst.WHO[key] = liveWho(Object.assign({}, t, { name: ch.name, mark: lastChar(ch.name), color: hsl(h, 32, 58), ink: hsl(h, 40, 14), pic: picOf(ch, key) }));
      });
      // 只留真的有聊天室的角色（設計稿的三位如果不在這個帳號裡就拿掉；正在一起聽的那位先留著）。一位都還沒認識：名單是空的，不放示意角色
      Object.keys(inst.WHO).forEach(function (k) { if (keys.indexOf(k) < 0 && k !== inst.state.together) delete inst.WHO[k]; });
      // 一起聽的累計時間：剛加進來的角色把存著的秒數讀回來
      var lt = inst.lsJson('warmth.listentime', {}) || {};
      inst.LT = inst.LT || {};
      keys.forEach(function (k) { var v = +lt[k]; if (!(k in inst.LT) && isFinite(v) && v > 0) inst.LT[k] = Math.min(v, 1e8); });
      try { if (window.top.YWListenLog) window.top.YWListenLog.map(CID); } catch (er) { /* 略過 */ }
      applyListen();
      inst.setState({ ncmV: Date.now() });
    }).catch(function () { /* 讀不到角色：維持原本的名單 */ });
    window.addEventListener('storage', function (e) { if (e.key === 'warmth.listen') applyListen(); });

    // ---------- 一起聽的房間接上角色自己的 AI ----------
    // 房間裡 TA 說的每一句都由 TA 自己的模型、看著正在放的歌和這一句歌詞產生（/api/listen/say），畫面標「AI 生成」：
    //  - 你在房間說話（reply）、你點了一首歌（pick）、請 TA 推薦／TA 自己點歌／投票（pick＋候選）、換歌放了一會兒（comment，一首最多一次）
    //  - 換歌時告訴聊天室「正在一起聽什麼」；結束（或關掉這頁）時在聊天室留一行紀錄、寫進 TA 的記憶，回到聊天 TA 會記得
    //  - 沒設定 AI（後端回 mock）、呼叫失敗、拉黑：不放任何寫好的台詞，房間說真正的原因（Music.dc.html 的 taAsk／aiNote）
    var ctl = null;
    function sig() { if (!ctl && typeof AbortController === 'function') ctl = new AbortController(); return ctl ? ctl.signal : undefined; }
    function cidNow() { var k = inst.state.together; return k && CID[k] ? CID[k] : null; }
    function songCtx(id) {
      var st = inst.state, so = inst.song(id != null ? id : st.cur);
      if (!so) return {};
      if (id != null) return { title: so.t, artist: (so.a || []).join(' / ') };
      var lyric = '';
      try { var L = so.lr || [], p = st.pos || 0; for (var i = 0; i < L.length; i++) { if (L[i][0] <= p) lyric = L[i][1]; else break; } } catch (e) { lyric = ''; }
      return { title: so.t, artist: (so.a || []).join(' / '), lyric: /^♪/.test(lyric) ? '' : lyric, pos: Math.round(st.pos || 0), dur: so.d || 0, feel: feelOf(so, st.pos) };
    }
    // 本機的歌才量得到節奏與明暗（os/music-feel.js）；網易雲的歌讀不到音檔，就不給、也不編
    function feelOf(so, pos) {
      var L = window.WarmthLocalMusic, F = window.WarmthFeel, t = L && F && so && L.isLocal(so.ncm) ? L.trackOf(so.ncm) : null;
      if (!t || !F.on()) return '';
      if (!F.peek(t.id)) F.measure(t);
      return pos == null ? ((F.peek(t.id) || {}).text || '') : F.line(t.id, pos);
    }
    function hist() { return (inst.state.room.chat || []).slice(-10).map(function (m) { return { k: m.k, t: m.t }; }); }
    function fail(e) {
      if (e && (e.name === 'AbortError' || /abort/i.test(String(e.message || '')))) return { aborted: true };
      return { error: e && e.status === 403 ? (e.message || '') : (e && e.message ? String(e.message).slice(0, 100) : ''), blocked: !!(e && e.status === 403) };
    }
    // mode：comment／reply／pick。opt.text（你說的話）、opt.song（你點的那首）、opt.cands（給 TA 挑的候選歌）
    inst.aiSay = function (mode, opt) {
      opt = opt || {};
      var id = cidNow();
      if (!id) return Promise.resolve({ error: '這位角色已經不在你的聊天室裡' });
      var body = { characterId: id, mode: mode, text: opt.text || '', song: songCtx(), history: hist() };
      if (opt.song != null) body.pickSong = songCtx(opt.song);
      if (opt.cands) body.cands = opt.cands.map(function (x) { var so = inst.song(x); return so ? { id: String(x), title: so.t, artist: (so.a || []).join(' / ') } : null; }).filter(Boolean);
      return W.api('/api/listen/say', { body: body, signal: sig() }).then(function (r) {
        if (r && r.mock) return { mock: true };
        var pick = null;
        if (r && r.pick != null && opt.cands) opt.cands.forEach(function (x) { if (String(x) === String(r.pick)) pick = x; });
        if (r && (r.text || pick != null)) return { text: r.text || '', pick: pick };
        return { error: (r && r.error) || '' };
      }, fail);
    };
    inst.aiCheck = function () {
      var id = cidNow();
      if (!id) return Promise.resolve(null);
      return W.api('/api/listen/say', { body: { characterId: id, mode: 'check' }, signal: sig() }).then(function (r) { return r && r.mock ? { mock: true } : { ready: true }; }, fail);
    };
    // 結束一起聽、離開這頁：還在路上的請求一起取消（回來了也不會再放進下一個房間）
    inst.aiStop = function () { if (ctl) { try { ctl.abort(); } catch (e) { /* 略過 */ } } ctl = null; };
    window.addEventListener('pagehide', function () { inst.aiStop(); });
    // 一起聽的紀錄交給外殼的 YWListenLog（yw-listen-log.js）：這頁只回報「正在放哪首、房間裡聊了什麼」。
    // 開始、換歌告訴聊天室、結束寫進記憶都由外殼做——從聊天室開的一起聽、離開這頁後歌由外殼接著播，TA 一樣記得，也不會重複記兩次
    function LL() { try { return window.top.YWListenLog || null; } catch (e) { return null; } }
    setInterval(function () {
      var st = inst.state, k = st.together, L = LL();
      // 沒有一起聽、自己在聽：換了一首就告訴正在聊天的 TA（外殼的 YWListenLog.solo；放超過 5 秒才算）
      if (L && !k && L.solo && st.playing) { var so0 = st.cur ? inst.song(st.cur) : null; if (so0 && so0.t && (st.pos || 0) > 5) L.solo(so0.t, (so0.a || []).join(' / ')); }
      if (!L || !k || !CID[k]) return;
      var so = st.cur ? inst.song(st.cur) : null;
      if (so && so.t && (st.pos || 0) > 5) L.song(so.t, (so.a || []).join(' / '), feelOf(so));
      L.chat((st.room && st.room.chat || []).filter(function (m) { return m.k === 'me' || m.k === 'them'; }).slice(-8));
    }, 3000);
    // 從聊天室來挑歌（聊天室按一起聽時沒在放歌）：底部一條提示，挑好一首網易雲的歌按下播放，再按這裡回聊天室送出邀請
    var ask = null;
    try { ask = JSON.parse(sessionStorage.getItem('warmth.listen.ask') || 'null'); } catch (e) { ask = null; }
    if (ask && ask.who && Date.now() - (ask.at || 0) < 30 * 60000) {
      var bar = document.createElement('div');
      bar.id = 'wos-lsbar'; bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', '挑歌邀請');
      bar.style.cssText = 'position:fixed;left:10px;right:10px;bottom:calc(env(safe-area-inset-bottom,0px) + 84px);z-index:9998;display:flex;align-items:center;gap:8px;padding:10px 10px 10px 14px;border-radius:20px;background:rgba(21,26,60,.94);color:#EEF2FF;font-size:13px;line-height:19px;box-shadow:0 14px 34px -14px rgba(0,0,0,.8),inset 0 0 0 1px rgba(200,215,255,.16)';
      var nm = String(ask.name || 'TA').replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; });
      bar.innerHTML = '<span style="flex:1;min-width:0">挑一首歌（網易雲或本機都可以），按下播放後再邀請 ' + nm + '</span>' +
        '<button type="button" data-a="x" aria-label="不邀請了" style="width:34px;height:34px;flex:none;border-radius:17px;background:rgba(255,255,255,.08);color:#EEF2FF">✕</button>' +
        '<button type="button" data-a="go" style="height:36px;padding:0 12px;flex:none;border-radius:18px;background:linear-gradient(110deg,#8FB8FF,#B49CFF 55%,#FF9FCF);color:#0B0A24;font-weight:800">回聊天室邀請</button>';
      bar.addEventListener('click', function (e) {
        var a = e.target && e.target.closest ? e.target.closest('[data-a]') : null;
        if (!a) return;
        if (a.getAttribute('data-a') === 'x') { try { sessionStorage.removeItem('warmth.listen.ask'); } catch (er) { /* 略過 */ } bar.remove(); return; }
        var cur = inst.state.cur, so = cur && inst.song ? inst.song(cur) : null;
        // 只有真的有聲音的歌（網易雲或本機，負數 id）離開這頁後外殼能接著播；設計稿的示意歌沒有聲音，不能拿來邀請
        if (!so || !(cur < 0) || so.nc) { inst.flash('先挑一首能播的歌，按下播放'); return; }
        if (!inst.state.playing) inst.setState({ playing: true });
        try {
          sessionStorage.removeItem('warmth.listen.ask');
          if (ask.conv) sessionStorage.setItem('wos.openConv', ask.conv);
          sessionStorage.setItem('warmth.listen.go', JSON.stringify({ who: ask.who, at: Date.now() }));
        } catch (er) { /* 略過 */ }
        bar.remove(); W.go('Main.dc.html');
      });
      document.body.appendChild(bar);
    }
  });

  // ============================================================
  // 設定：WARMTH OS 區塊（介面工作室、網易雲、動效）＋把系統項目接到 App 本體
  // ============================================================
  var CHEV = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--wk-ink-3)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"></path></svg>';
  var PICK = CHEV.replace('M9 6l6 6-6 6', 'M8 10l4-4 4 4M8 14l4 4 4-4');   // 點了就在原地換下一個值的列
  // sub 是空的＝單行；end：右邊的東西（預設是往下一頁的箭頭）。grad 是舊版的圖示底色，已經不用
  function row(id, title, sub, grad, d, end) {
    return '<button class="row" data-wos="' + id + '"><span class="tile"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"></path></svg></span><span style="flex:1;min-width:0"><span class="rt">' + title + '</span><span class="rs">' + sub + '</span></span>' + (end || CHEV) + '</button>';
  }
  W.adapt('Settings', function (inst) {
    var root = W.root(), sc = root && (root.querySelector('#stmain') || root.querySelector('.ns'));
    if (!sc) return;
    var host = W.host;
    var secs = Array.prototype.filter.call(sc.children, function (e) { return e.classList.contains('sec'); });
    var before = secs.filter(function (e) { return /系統|系统/.test(e.textContent); /* 簡體介面的字已經轉成「系统」 */ })[0] || null;
    var head = document.createElement('div');
    head.className = 'sec';
    head.textContent = T('set.sec.os', '介面');
    var box = document.createElement('div');
    box.className = 'gc';
    box.style.cssText = 'border-radius:24px;overflow:hidden';
    var inst0 = false; try { inst0 = !!(host && host.installed); } catch (er) { inst0 = false; }
    // App 版（或已經從主畫面打開）：不用再出現「加入主畫面」，這台的事都在「這台手機」
    var natApp = false; try { natApp = !!(window.top.YWDevice && window.top.YWDevice.info.native); } catch (er) { natApp = false; }
    var I18 = (function () { try { return window.WarmthI18n || null; } catch (e) { return null; } })();
    function stickySub() { return window.WarmthSticky && window.WarmthSticky.label() === '已關閉' ? T('set.sticky.off', '已關閉') : T('set.sticky.sub', '每日角色留言'); }
    function transMode() { try { var v = localStorage.getItem('warmth.fx.trans'); return v === 'classic' || v === 'off' ? v : 'veil'; } catch (er) { return 'veil'; } }
    function vautoOn() { try { return localStorage.getItem('warmth.voice.autoplay') === '1'; } catch (er) { return false; } }
    function vautoSub() { return vautoOn() ? T('set.vauto.on', '已開啟') : T('set.vauto.off', '已關閉'); }
    function transSub() {
      var m = transMode();
      return m === 'veil' ? T('set.trans.veil', '光幕') : m === 'classic' ? T('set.trans.classic', '經典') : T('set.trans.none', '關閉');
    }
    function lockSub() { var on = false; try { on = !!window.top.WarmthOS.screenLock.on; } catch (er) { on = false; } return on ? T('set.lock.on', '已開啟') : T('set.lock.off', '已關閉'); }
    box.innerHTML =
      (natApp || inst0 ? '' : row('install', T('set.install', '加入主畫面'), T('set.install.off', '全螢幕與通知'), ['#C9B8FF', '#6F8BFF'], 'M5 3.5h14v17H5zM12 8.5v7M8.5 12h7') + '<div class="dv"></div>') +
      row('percept', T('set.percept', '感知'), T('set.percept.sub', '生活事件與觸發'), ['#FFD9B8', '#E07A3F'], 'M12 4.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15zM7 12h2.5l1.2-2.5 2 5 1.3-2.5H17') + '<div class="dv"></div>' +
      row('device', T('set.device', '裝置權限'), T('set.device.sub', '通知與資料存取'), ['#B9D4FF', '#5E7FD6'], 'M8 3.5h8a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 19V5A1.5 1.5 0 0 1 8 3.5zM10.5 6h3M9.5 11.5h.01M12 11.5h.01M14.5 11.5h.01M9.5 14.5h.01M12 14.5h.01') + '<div class="dv"></div>' +
      row('screenlock', T('set.lock', '鎖屏'), lockSub(), ['#C9D8FA', '#5B78D6'], 'M6.5 10.5h11v9.5h-11zM8.7 10.5V8a3.3 3.3 0 0 1 6.6 0v2.5M12 14.2v2') + '<div class="dv"></div>' +
      row('frames', T('set.frames', '頭像框工坊'), T('set.frames.sub', '530+ 款素材'), ['#F6E2B8', '#C99A5B'], 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM12 1.5v2M4.6 4.6l1.4 1.4M19.4 4.6L18 6') + '<div class="dv"></div>' +
      row('pet', T('set.pet', '桌寵小屋'), T('set.pet.sub', '孵化・養成・進化'), ['#FFD1E5', '#B49CFF'], 'M12 3.5c-3.6 0-6.5 5-6.5 9.2A6.5 6.5 0 0 0 12 19.5a6.5 6.5 0 0 0 6.5-6.8c0-4.2-2.9-9.2-6.5-9.2zM9.5 12.5h.01M14.5 12.5h.01M10.5 15.2c.8.6 2.2.6 3 0') + '<div class="dv"></div>' +
      row('music', T('set.music', '網易雲音樂'), host && host.music && host.music.configured ? T('set.music.on', '已連接') : T('set.music.off', '登入・播放・歌詞'), ['#FF9AA8', '#E5474F'], 'M9 18.5V6l10-2v12.5M9 18.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 16.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z') + '<div class="dv"></div>' +
      row('sticky', T('set.sticky', '桌面便利貼'), stickySub(), ['#FFF0B0', '#E0B84A'], 'M5 4.5h14v9.5l-5 5H5zM14 19v-5h5M8.5 9h7M8.5 12.5h4') + '<div class="dv"></div>' +
      row('vautoplay', T('set.vauto', '自動播放語音'), vautoSub(), ['#FFD39A', '#E0805A'], 'M4 9.5h3.5L12 5.5v13l-4.5-4H4zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11', '<span class="sw" aria-hidden="true"><i></i></span>') + '<div class="dv"></div>' +
      row('trans', T('set.trans', '轉場風格'), transSub(), ['#C9D8FA', '#5B78D6'], 'M4 19 10 5M11 19 17 5M18 19 21 12', PICK) + '<div class="dv"></div>' +
      row('fx', T('set.fx', '動效與開場'), T('set.fx.sub', '靈動島・開場動畫'), ['#8FE3FF', '#4F7BFF'], 'M12 3l1.8 4.6L18.5 9l-4.7 1.4L12 15l-1.8-4.6L5.5 9l4.7-1.4zM18 15l.9 2.1L21 18l-2.1.9L18 21l-.9-2.1L15 18l2.1-.9z') + '<div class="dv"></div>' +
      row('fav', T('fav.title', '收藏夾'), T('set.fav.sub', '聊天收藏'), ['#CDB58A', '#9A7B4A'], 'M6 3.5h12v17l-6-4-6 4z') + '<div class="dv"></div>' +
      row('read', T('read.title', '一起看書'), T('set.read.sub', '共讀與閱讀進度'), ['#C7A86B', '#8A6B3A'], 'M5 4.5h6a2 2 0 0 1 2 2v12.5a2 2 0 0 0-2-1.8H5zM19 4.5h-6a2 2 0 0 0-2 2v10.7a2 2 0 0 1 2-1.8h6z');
    sc.insertBefore(head, before);
    sc.insertBefore(box, before);
    // i18n：有載到就用，沒有就退回中文
    function T(key, zh) { return I18 && I18.t ? I18.t(key, zh) : zh; }
    function pickLang() {
      if (!I18) { W.toast(T('lang.unloaded', '語言切換尚未載入')); return; }
      var ov = document.createElement('div');
      ov.setAttribute('style', 'position:fixed;inset:0;z-index:99999;display:flex;align-items:flex-end;justify-content:center;background:var(--wk-scrim)');
      ov.className = 'st-over';   // 按返回先收這一張（os/settings-hub.js）
      var card = document.createElement('div');
      card.setAttribute('style', 'width:100%;max-width:420px;margin:0 10px calc(10px + env(safe-area-inset-bottom,0px));background:var(--wk-surface-solid);color:var(--wk-ink);border-radius:24px;overflow:hidden;box-shadow:var(--wk-edge),var(--wk-float-shadow)');
      var prefs = window.WarmthLanguages;
      var close = function () {
        document.removeEventListener('wos:hidden', close);
        ov.remove();
      };
      document.addEventListener('wos:hidden', close);
      card.style.maxHeight = '85dvh';
      card.style.overflowY = 'auto';
      card.style.padding = '18px';
      card.setAttribute('role', 'dialog');
      card.setAttribute('aria-label', T('lang.name', '語言'));
      var selects = {};
      ['interface','input','reply','voice','target'].forEach(function (role) {
        var label = document.createElement('label');
        label.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 0;border-bottom:1px solid var(--wk-line)';
        label.textContent = I18.t('lang.' + role) + (role === 'voice' ? ' · ' + I18.t('lang.voiceBrowser') : '');
        var select = selects[role] = document.createElement('select');
        select.name = role;
        select.style.cssText = 'font-size:16px;padding:8px;max-width:52%;border-radius:10px;background:var(--wk-surface-2);color:inherit';
        if (role !== 'interface') select.add(new Option(T('lang.auto', '自動'), ''));
        I18.langs().forEach(function (l) { select.add(new Option(l.label, l.code)); });
        select.value = role === 'interface' ? I18.lang() : prefs.get(role);
        label.appendChild(select);
        card.appendChild(label);
      });
      var error = document.createElement('div');
      error.setAttribute('role', 'alert');
      card.appendChild(error);
      function action(title, handler) {
        var button = document.createElement('button');
        button.style.cssText = 'width:50%;padding:15px 0;background:none;color:inherit;border:0;font-size:16px';
        button.textContent = title;
        button.onclick = handler;
        card.appendChild(button);
      }
      action(T('common.cancel', '取消'), close);
      action(T('common.save', '儲存'), function () {
        var values = {};
        Object.keys(selects).forEach(function (role) { values[role] = selects[role].value; });
        if (!prefs.save(values)) { error.textContent = T('lang.error', '無法儲存語言設定'); return; }
        var changed = values.interface !== I18.lang();
        I18.setLang(values.interface, {reloading:changed});
        close();
        if (changed) window.location.reload();
      });
      ov.onclick = function (event) { if (event.target === ov) close(); };
      ov.onkeydown = function (event) { if (event.key === 'Escape') close(); };
      ov.appendChild(card);
      document.body.appendChild(ov);
      selects.interface.focus();
    }
    // 美團外賣（os/meituan-agent.js，在外殼頁）：TA 在聊天裡幫你配清單；設定只在這台裝置
    function mtAgent() { try { return window.top.YWMeituan || null; } catch (er) { return null; } }
    function mtSub() {
      var M = mtAgent(), c = M ? M.cfg() : null;
      return c && c.on ? T('set.meituan.on', '已開啟') : T('set.meituan.sub', '已關閉');
    }
    // 語言 + 帳號
    var ahead = document.createElement('div');
    ahead.className = 'sec';
    ahead.textContent = T('account', '帳號');
    var abox = document.createElement('div');
    abox.className = 'gc';
    abox.style.cssText = 'border-radius:24px;overflow:hidden';
    // 帳號與身分（多重身分）：顯示目前的身分（暱稱＋@專屬 ID），點了打開身分中心的管理頁
    function idnApi() { try { if (window.top.YWIdn) return window.top.YWIdn; } catch (er) { /* 用自己的 */ } return window.YWIdn || null; }
    function idnSub() {
      var Y = idnApi(), a = null, on = false;
      try { on = !!(Y && Y.online && Y.online()); a = Y && Y.active ? Y.active() : null; } catch (er) { a = null; }
      if (!on) return T('set.identity.off', '需要登入');
      if (!a) return T('set.identity.sub', '切換與管理身分');
      return (a.nickname || '') + (a.handle ? '・@' + a.handle : '');
    }
    abox.innerHTML =
      row('security', T('set.security', '帳號與安全'), T('set.security.sub', '登入・密碼・匯出'), ['#D6E4F5', '#5A7FA8'], 'M12 3.5 5 6.5v5c0 4.2 2.9 7.6 7 9 4.1-1.4 7-4.8 7-9v-5zM9.2 12l2 2 3.6-3.8') + '<div class="dv"></div>' +
      row('identity', T('set.identity', '帳號與身分'), '', ['#C9B8FF', '#7B8BFF'], 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.6a3.5 3.5 0 0 1 0 6.3M18.5 14.2a6.5 6.5 0 0 1 3 5.8') + '<div class="dv"></div>' +
      row('phone', T('set.phone', '裝置管理'), T('set.phone.sub', '配對・權限・虛擬手機'), ['#A8E6D8', '#4C9BD8'], 'M7.5 3.5h9v17h-9zM11 17.5h2M10 7.5h4') + '<div class="dv"></div>' +
      row('meituan', T('set.meituan', '美團外賣'), mtSub(), ['#FFE680', '#F5A800'], 'M4.5 9.5h15l-1.3 10.2a1.5 1.5 0 0 1-1.5 1.3H7.3a1.5 1.5 0 0 1-1.5-1.3zM8.5 9.5V7.2a3.5 3.5 0 0 1 7 0v2.3M9.5 13.5c.7 1.2 1.5 1.8 2.5 1.8s1.8-.6 2.5-1.8') + '<div class="dv"></div>' +
      row('lang', T('lang.name', '語言'), I18 ? I18.labelOf(I18.lang()) : '', ['#8FD3FF', '#6F8BFF'], 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM3.5 12h17M12 3.5c2.5 2.3 3.8 5.3 3.8 8.5S14.5 18.2 12 20.5M12 3.5C9.5 5.8 8.2 8.8 8.2 12s1.3 6.2 3.8 8.5') + '<div class="dv"></div>' +
      row('store', T('set.store', '會員與充值'), T('set.store.sub', '額度・會員・虹幣'), ['#F6EBD0', '#B8955A'], 'M5.5 8.5h13l-1 11.5h-11zM9 8.5V7a3 3 0 0 1 6 0v1.5') + '<div class="dv"></div>' +
      row('perf', T('set.perf', '效能診斷'), T('set.perf.sub', '畫面・資源・資料庫'), ['#8FD3FF','#6F8BFF'], 'M3 12h4l3-8 4 16 3-8h4') + '<div class="dv"></div>' +
      row('feedback', T('set.feedback', '意見回饋'), T('set.feedback.sub', '問題與建議'), ['#C9F2E6', '#4FA88C'], 'M4.5 6h15v10h-8l-4 3.5V16h-3zM9 10.5h6M9 13h4') + '<div class="dv"></div>' +
      row('length', T('set.length', '回覆長度'), T('set.length.sub', '長度與虹幣費率'), ['#E5D6FA', '#9B7BC9'], 'M5 7h14M5 12h10M5 17h6') + '<div class="dv"></div>' +
      row('tone', T('set.tone', '內容安全'), T('set.tone.sub', '年齡適用與內容分級'), ['#F7C6CF', '#B5485F'], 'M4.5 6h15v10h-8l-4 3.5V16h-3zM9 9.2l1.2 3.6M12 9.2l1.2 3.6M15 9.2l-.4 1.6') + '<div class="dv"></div>' +
      row('notice', T('set.notice', '公告與更新'), T('set.notice.sub', '公告・活動・版本'), ['#FFE2CC', '#E08A5E'], 'M5 10.5 17 6v12L5 13.5zM5 10.5H3.5v3H5M8 14l1.2 4.5h2.3L10.5 15') + '<div class="dv"></div>' +
      row('logout', T('settings.logout', '退出登入'), '', ['#C0C7D6', '#7E8AA6'], 'M15 4.5H6.5v15H15M10 12h9M16 8.5 19.5 12 16 15.5');
    sc.insertBefore(ahead, before);
    sc.insertBefore(abox, before);
    function paintIdn() { var el = abox.querySelector('[data-wos="identity"] .rs'); if (el) el.textContent = idnSub(); }
    paintIdn();
    try { var Yw = idnApi(); if (Yw && Yw.on) W.bindHost(()=>Yw.on(paintIdn)); } catch (er) { /* 略過 */ }
    window.addEventListener('storage', function (e) { if (e.key === 'yw.idn') paintIdn(); });
    function refreshSettingsRows() {
      paintIdn();
      for (const [name, sub] of [['vautoplay', vautoSub], ['trans', transSub], ['sticky', stickySub], ['screenlock', lockSub]]) {
        const el = box.querySelector('[data-wos="'+name+'"] .rs');
        if (el) el.textContent = sub();
      }
      vautoMark();
    }
    function vautoMark() { var b = box.querySelector('[data-wos="vautoplay"]'); if (b) b.setAttribute('aria-pressed', String(vautoOn())); }
    vautoMark();
    document.addEventListener('wos:shown', refreshSettingsRows);
    document.addEventListener('wos:uncovered', refreshSettingsRows);
    // 自稱未成年 → 戀愛線與 18+ 暫停；已滿 18 的人可以在這裡自己重新確認（不用證明、不問原因）
    function ageChk() {
      if (!W.live) return;
      W.api('/api/safety').then(function (sf) {
        var cur = abox.querySelector('[data-wos="agechk"]');
        if (sf && sf.minor) {
          if (cur) return;
          var tmp = document.createElement('div');
          tmp.innerHTML = row('agechk', T('set.agechk', '年齡需要重新確認'), T('set.agechk.sub', '戀愛與 18+ 已暫停，已成年請點此確認'), ['#FFE3B8', '#D9894A'], 'M12 3.5 20.5 19H3.5zM12 9.5v4.5M12 16.6h.01') + '<div class="dv"></div>';
          while (tmp.lastChild) abox.insertBefore(tmp.lastChild, abox.firstChild);
        } else if (cur) {   // 已經在別處解除：把這一列收掉
          var nx = cur.nextElementSibling; if (nx && nx.classList.contains('dv')) nx.remove();
          cur.remove();
        }
      }).catch(function () { /* 讀不到就不動 */ });
    }
    ageChk();
    document.addEventListener('wos:shown', ageChk);   // 設定頁會留在背景（或被別的畫面蓋住），回來時再看一次
    window.addEventListener('wos:uncover', ageChk);
    sc.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('button.row');
      if (!b || !sc.contains(b)) return;
      var id = b.getAttribute('data-wos');
      if (id === 'frames') { W.go('Frames.html', b); return; }
      if (id === 'install') { if (host && host.installGuide) host.installGuide(); else W.go('Device.html#install', b); return; }
      if (id === 'device') { W.go('Device.html', b); return; }
      if (id === 'screenlock') { W.go('LockScreen.html', b); return; }
      if (id === 'percept') { W.go('Percept.html', b); return; }
      if (id === 'pet') { W.go('Pet.html', b); return; }
      if (id === 'sticky') { if (window.WarmthSticky) window.WarmthSticky.choose(function () { var sEl = b.querySelector('.rs'); if (sEl) sEl.textContent = stickySub(); }); return; }
      if (id === 'vautoplay') {   // 聊天室自動播放語音（os/chat-voice.js 讀 warmth.voice.autoplay）
        var von = !vautoOn();
        try { if (von) localStorage.setItem('warmth.voice.autoplay', '1'); else localStorage.removeItem('warmth.voice.autoplay'); } catch (er) { /* 存不了就不換 */ }
        try { var U = window.top.YWAudioUnlock; if (U) U(); } catch (er) { /* 略過 */ }
        var vEl = b.querySelector('.rs'); if (vEl) vEl.textContent = vautoSub();
        vautoMark();
        W.toast(von ? T('set.vauto.toast.on', '已開啟自動播放語音') : T('set.vauto.toast.off', '已關閉自動播放語音'));
        return;
      }
      if (id === 'trans') {   // 光幕 → 經典 → 關閉 → 光幕
        var nx = { veil: 'classic', classic: 'off', off: 'veil' }[transMode()];
        try { localStorage.setItem('warmth.fx.trans', nx); } catch (er) { /* 存不了就不換 */ }
        var subEl = b.querySelector('.rs');
        if (subEl) subEl.textContent = transSub();
        W.toast(nx === 'veil' ? T('set.trans.on', '已換成光幕轉場') : nx === 'classic' ? T('set.trans.off', '已換成經典轉場') : T('set.trans.noned', '已關閉轉場動畫'));
        return;
      }
      if (id === 'agechk') {
        e.preventDefault(); e.stopPropagation();
        if (!window.confirm('確認你已經年滿 18 歲嗎？\n確認後，戀愛向角色和 18+ 模式會恢復可用（18+ 模式仍然要你自己再打開）。')) return;
        W.api('/api/safety/minor', { body: { clear: true } }).then(function (sf) {
          if (sf && sf.minor) { W.toast('沒有改成功，等一下再試一次'); return; }
          var nx = b.nextElementSibling; if (nx && nx.classList.contains('dv')) nx.remove();
          b.remove(); W.toast('已重新確認，謝謝你');
        }, function () { W.toast('沒有改成功，等一下再試一次'); });
        return;
      }
      if (id === 'identity') { W.go('Identity.html#manage', b); return; }
      if (id === 'security') { W.go('Account', b); return; }
      if (id === 'store') { W.go('Store.html', b); return; }
      if (id === 'perf') {
        Promise.resolve().then(()=>window.top.YWDiag.performance()).catch(()=>W.toast('暫時無法載入效能診斷'));
        return;
      }
      if (id === 'feedback') { W.go('Feedback.html', b); return; }
      if (id === 'tone') { try { var Tn = window.top.YWTone; if (Tn && Tn.sheet) { Tn.sheet(); return; } } catch (er2) { /* 略過 */ } W.toast('內容安全暫時打不開'); return; }
      if (id === 'length') { try { var Ln = window.top.YWLen; if (Ln) { Ln.sheet(); return; } } catch (er) { /* 略過 */ } W.toast('回覆長度暫時打不開'); return; }
      if (id === 'notice') { try { var N = window.top.YWNotice, wait = 0; if (N) { wait = setTimeout(function () { W.toast('正在讀取公告…'); }, 600); Promise.resolve(N.open()).then(function () { clearTimeout(wait); }); return; } } catch (er) { /* 略過 */ } if (W.toast) W.toast('公告暫時打不開'); return; }
      if (id === 'phone') { W.go('PhoneAgent.html', b); return; }
      if (id === 'meituan') {
        e.preventDefault(); e.stopPropagation();
        var Mt = mtAgent();
        if (!Mt) { W.toast('請從 WARMTH OS 主畫面打開完整 App'); return; }
        Mt.sheet({ onSave: function () { var rs = b.querySelector('.rs'); if (rs) rs.textContent = mtSub(); } });
        return;
      }
      if (id === 'fav') { W.go('Favorites.html', b); return; }
      if (id === 'read') { W.go('Read.html', b); return; }
      if (id === 'music') { if (host && host.music) { if (!host.music.configured && host.music.cloud) host.music.cloud(); else host.music.setup(); } else W.toast('請從 WARMTH OS 主畫面打開完整 App'); return; }
      if (id === 'fx') { var isl = null; try { isl = window.top.WarmthIsland; } catch (er) { isl = null; } if (isl) isl.settings(); else W.toast('請從 WARMTH OS 主畫面打開完整 App'); return; }
      if (id === 'lang') { e.preventDefault(); e.stopPropagation(); pickLang(); return; }
      if (id === 'logout') {
        e.preventDefault(); e.stopPropagation();
        if (!window.confirm(T('logout.confirm', '要退出登入嗎？\n下次要再用這個帳號登入，才看得到你的角色和聊天。'))) return;
        var Y = null; try { Y = window.top.YowenID; } catch (er) { Y = null; }
        var done = function () { try { window.top.location.reload(); } catch (er) { location.reload(); } };
        if (Y && typeof Y.logout === 'function') { Promise.resolve(Y.logout()).then(done, done); }
        else { try { localStorage.removeItem('yowen_session'); localStorage.removeItem('yowen_supabase_auth_v1'); } catch (er) {} done(); }
        return;
      }
      if (!W.live) return;
      // 設定頁自己的列：看 data-wos（列名會跟著語言換，不能比中文字）
      if (id === 'backup') { e.preventDefault(); e.stopPropagation(); backup(); return; }
      if (id === 'restore') { e.preventDefault(); e.stopPropagation(); restore(); return; }
      if (id === 'ai') { e.preventDefault(); e.stopPropagation(); W.go('AI.html', b); return; }
      // MCP 一律在萬物互聯（Connect.html）：服務、工具權限、角色權限都在那裡；舊的 #/me/mcp 不再用
      if (id === 'mcp') { e.preventDefault(); e.stopPropagation(); W.go('Connect.html#mcp', b); return; }
      if (id === 'diag') { e.preventDefault(); e.stopPropagation(); W.openApp('#/me/diagnostics'); }
    }, true);

    // 「AI 服務」那一列的說明：換成真的預設服務（原型顯示的是本機假資料）。聲音的設定在「聲音與通話」（Voice.html）
    if (W.live && inst && typeof inst.renderVals === 'function') {
      var aiRow = null;
      var origVals = inst.renderVals;
      inst.renderVals = function () {
        var v = origVals.apply(this, arguments);
        if (aiRow) { v.prov = Object.assign({}, v.prov, { row: aiRow.row }); v.ai = Object.assign({}, v.ai, { voiceTxt: aiRow.voice }); }
        return v;
      };
      var aiVersion = 0;
      var refreshAi = function () {
        var version = ++aiVersion;
        Promise.all([W.api('/api/providers'), W.api('/api/settings/voice').catch(function () { return null; })]).then(function (r) {
          if (version !== aiVersion) return;
          var list = (r[0] && r[0].providers) || [], d = null;
          list.forEach(function (p) { if (p.id === r[0].defaultId) d = p; });
          var vo = r[1], cloned = vo && ((vo.elevenlabsKey && vo.elevenlabsKey !== '') || (vo.fishKey && vo.fishKey !== '') || (vo.env && (vo.env.elevenlabs || vo.env.fish)));
          aiRow = { row: d ? d.model || d.name || 'AI' : T('set.ai.none', '尚未設定'), voice: cloned ? '：可克隆' : '：瀏覽器內建' };
          inst.setState({});
        }).catch(function () {});
      };
      refreshAi();
      window.addEventListener('pageshow', refreshAi);
      document.addEventListener('wos:shown', refreshAi);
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
      // 先打開「存檔備份與還原」：自動備份、從檔案還原、雲端存檔都在裡面
      if (L && L.openBackups) { try { L.openBackups(); } catch (er) { W.toast('打不開備份：' + (er && er.message || '請再試一次')); } return; }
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
          try { top.indexedDB.deleteDatabase('warmth-chat-video'); } catch (er) {}   // 聊天裡傳過的影片本體（chat-pics.js）
          try { top.indexedDB.deleteDatabase('warmth-travel'); } catch (er) {}   // 行跡的照片（os/travel/steps.mjs）
          try { top.WMCPVault.wipe(); } catch (er) {}   // 萬物互聯的金鑰與 GitHub Token（mcp-vault.js）
          try { top.indexedDB.deleteDatabase('warmth-look-slots'); } catch (er) {}   // 外觀方案裡的照片（look-slots.js）
          try { top.indexedDB.deleteDatabase('warmth-social'); } catch (er) {}   // 好友頭像、聊天室小程式與照片的快取（os/social/media.mjs）
          try { top.indexedDB.deleteDatabase('warmth-files'); } catch (er) {}   // 檔案庫下載過的檔案（mini/files-store.mjs）
          try { top.indexedDB.deleteDatabase('warmth-dav'); } catch (er) {}   // WebDAV 的網址與帳密、同步紀錄（mini/notes-dav.mjs）
          try { top.indexedDB.deleteDatabase('warmth-den'); } catch (er) {}   // 坑單、推角、周邊（os/den/store.mjs）
          try { top.localStorage.removeItem('yowen_invite'); } catch (er) {}   // 登入前點過的邀請（index.html）
          setTimeout(function () { top.location.reload(); }, 300);
        }).catch(function (er) { W.toast('沒有清除成功：' + (er && er.message || '請再試一次')); });
      };
    }

    // 待辦與行事曆（2026-12-17）：TA 在聊天裡用 add_todo／complete_todo 改了待辦（後端發 refresh todos）、
    // 別的視窗改了「讓 TA 知道你的行程」（refresh life:share）、角色或全部重新整理：設定頁看得到時馬上重讀，看不到時等回來再讀
    if (W.live && inst && typeof inst.lifeLoad === 'function') {
      var lifeShown = true, lifeDirty = false;
      if (W.onVisibility) W.onVisibility(function (show) { lifeShown = show; if (show && lifeDirty) { lifeDirty = false; inst.lifeLoad(); } });
      W.on(function (ev) {
        if (!ev || ev.type !== 'refresh' || (ev.scope && !/^(all|todos|life:share|characters?)$/.test(ev.scope))) return;
        if (lifeShown) inst.lifeLoad(); else lifeDirty = true;
      });
      if (W.onOwnerChange) W.onOwnerChange(function () {
        // 換了身分：還沒回來的請求作廢、先清掉上一個身分的待辦，再照新身分讀
        if (inst.lv) Object.keys(inst.lv).forEach(function (k) { inst.lv[k]++; });
        inst.setState({ todoList: [], todoSt: 'idle', names: {}, delAsk: '', cal: { st: 'idle', err: '', key: '', items: [], notes: [], total: 0, more: 0 }, sumN: null, share: { todos: true, saved: false, st: 'idle' } });
        inst.lifeLoad();
      });
    }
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
    function sync() { var w = inst.state && inst.state.wall; document.documentElement.classList.toggle('wos-lightwall', !!(w && w.light)); }
    sync();
    setInterval(sync, 700);
  });

  // ============================================================
  // 介面工作室：套用時把主題送到主畫面桌布、聊天室與全部畫面的字體（os/look-kit.js 的 apply）；
  // 組件編輯器、圖示、鍵盤都在工作室自己的畫面裡（「更多」與「主畫面」），這裡不另外加入口
  // ============================================================
  var SKIN_KEY = 'warmth.os.skin';
  W.adapt('Studio', function (inst) {
    var root = W.root();
    if (!root) return;
    W.refresh();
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
    function cur() { var k = readSkin(), c = k && k.chat && k.chat.active ? k.chat : null; if (c && window.YWThemeWall && window.YWThemeWall.id(c.wall)) c.wall = window.YWThemeWall.turn(c.wall); return c; }   // 主題桌布：直橫換成對的那張
    // 只給某一位的背景（介面工作室的「專屬設定」）；使用者在聊天室替這位選過的（own）優先。氣泡在 chat-look.js
    function ownWall(who) { var w = ((inst.state && inst.state.look || {}).wall || {})[who]; return !!(w && w.own); }
    function wallSkin(who) { var k = readSkin(), w = k && k.who && k.who[who]; return w && w.hasWall && w.wall && !ownWall(who) ? w : null; }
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
      var t = oTheme.apply(inst, arguments), c = cx ? null : cur(), w = cx ? null : wallSkin(who);
      if (!c && !w) return t;
      if (w) { t.text = w.tx; t.muted = w.muted; t.bar = w.surf; t.starOp = 0; t.line = rgbaOf(w.tx, 0.16); t.chip = rgbaOf(w.tx, 0.08); }
      if (!c) return t;
      var free = !w && !ownWall(who);   // 這位有自己的背景：字和頂欄跟著那張背景，其他照介面工作室
      if (free) { t.text = c.tx; t.muted = c.muted; t.bar = c.surf; t.line = rgbaOf(c.tx, 0.16); t.chip = rgbaOf(c.tx, 0.08); }
      t.theirs = c.thBg; t.theirsText = c.thInk; t.theirsSh = c.thSh || 'none'; t.theirsBd = c.thOl && c.thOl !== 'none' ? c.thOl : '0';
      t.mine = c.miBg; t.mineText = c.miInk; t.mineSh = c.miSh || 'none'; t.mineBd = c.miOl && c.miOl !== 'none' ? c.miOl : '0';
      t.mineTail = inst.colorTok(c.miBg); t.theirsTail = inst.colorTok(c.thBg);
      t.sendBg = c.send; t.sendInk = c.sendInk; t.sendSh = '0 8px 18px -10px ' + rgbaOf(c.ac, 0.8);
      t.bf = c.bBf || 'none'; t.starOp = 0;
      var fs = Math.round(15 * (c.fscale || 1)); t.fs = fs; t.lh = Math.round(fs * 1.5);
      return t;
    };
    inst.shapeOf = function (k) {
      var sh = oShape.apply(inst, arguments), c = k ? null : cur();
      return c ? [sh[0], sh[1], c.r, c.cr, ''] : sh;
    };
    inst.wallVals = function (who, cx) {
      var v = oWall.apply(inst, arguments), c = cx || ownWall(who) ? null : wallSkin(who) || cur();
      if (!c || !c.wall) return v;
      return { on: true, bg: c.wall, blur: 0, sc: 1, op: 1, dim: 0, dimC: c.dark ? '#050916' : '#FFFFFF', tone: c.dark ? 'dark' : 'light' };
    };
    inst.lookSet = function (fn, opt) {
      // 使用者在聊天室裡自己改外觀：之後以聊天室的設定為準；只改一位（opt.one）不動大家的
      if (!(opt && opt.one) && Date.now() - t0 > 1500) {
        var k = readSkin();
        if (k && k.chat && k.chat.active) { k.chat.active = false; try { localStorage.setItem(SKIN_KEY, JSON.stringify(k)); } catch (e) {} paintFont(); }
      }
      return oSet.apply(inst, arguments);
    };
    paintFont();
    W.refresh();
    window.addEventListener('storage', function (e) { if (e.key === SKIN_KEY) { paintFont(); W.refresh(); } });
  });

  // 聊天背景在別的畫面換了（Icon 工坊的手繪灰套裝「換成我自己的圖／換回原本的」）：開著的聊天跟著換
  W.adapt('Main', function (inst) {
    if (!inst || typeof inst.lookLoad !== 'function' || typeof inst.setState !== 'function') return;
    window.addEventListener('storage', function (e) {
      if (e.key !== 'warmth.chat.look' && !(e.key && e.key.indexOf('warmth.chat.wallimg.') === 0)) return;
      if (e.key.indexOf('warmth.chat.wallimg.') === 0 && !e.newValue && inst.imgs) delete inst.imgs['w_' + e.key.slice(20)];
      try { var L = inst.lookLoad(), p = { look: L }; if (e.key === 'warmth.chat.look' && inst.THEMES && inst.THEMES[L.theme]) p.theme = L.theme; inst.setState(p); } catch (x) { /* 略過 */ }   // 換方案時底色主題也要跟著換
    });
  });

  // 聊天室裡自己那一側的頭像：沒在「聊天室外觀」另外設一張只給聊天室用的，就用你的個人頭像（os/me-avatar.js；/uploads 的跟外殼拿回來換成 blob 網址）。
  //   點自己的頭像 → 看／換個人頭像；還沒設頭像時，「我」的角落有一個小「＋」。換好之後主畫面「你和 TA」也跟著換。
  W.adapt('Main', function (inst) {
    if (!LIVE || !inst || !inst.imgs) return;
    var prof = '', H = document.documentElement;
    function own() { try { return localStorage.getItem('warmth.chat.meav') || ''; } catch (e) { return ''; } }
    function apply() {
      var o = own();
      if (o) inst.imgs.meav = o; else if (prof) inst.imgs.meav = prof; else delete inst.imgs.meav;
      H.classList.toggle('wos-meav-none', !inst.imgs.meav);
      W.refresh();
    }
    function load() {
      loadScript('me-avatar.js').then(function () {
        if (window.WarmthAvatar) window.WarmthAvatar.profile().then(function (p) { prof = p.src || ''; apply(); });
      });
    }
    var oRm = inst.meRm;
    if (typeof oRm === 'function') inst.meRm = function () { var r = oRm.apply(inst, arguments); apply(); return r; };
    var st = document.createElement('style');
    st.textContent = '.cr-meav{cursor:pointer}html.wos-meav-none .cr-meav::after{content:"+";position:absolute;right:-4px;bottom:-4px;width:15px;height:15px;border-radius:50%;background:#557DA6;color:#fff;font:700 12px/15px -apple-system,sans-serif;text-align:center;box-shadow:0 0 0 1.5px #fff;pointer-events:none}';
    document.head.appendChild(st);
    load();
    window.addEventListener('storage', function (e) { if (e.key === 'warmth.local.meav.at') load(); else if (e.key === 'warmth.chat.meav') apply(); });
    document.addEventListener('click', function (e) {
      var t = e.target && e.target.closest && e.target.closest('.cr-meav');
      if (!t) return;
      e.preventDefault(); e.stopPropagation();
      loadScript('me-avatar.js').then(function () {
        if (!window.WarmthAvatar) return;
        window.WarmthAvatar.sheet({
          src: prof,
          note: own() ? '「聊天室外觀」裡另外設了一張只給聊天室用的頭像；換了之後，聊天室會改用新的這張。' : '',
          done: function (u) { try { localStorage.removeItem('warmth.chat.meav'); } catch (x) { /* 略過 */ } prof = u; apply(); }
        });
      });
    }, true);
  });

  // ============================================================
  // 聊天裡的 AI 角色中心（從通訊錄、發現進去）：角色搜尋 Library.html?in=chat 嵌在聊天裡，取代舊的「角色庫」入口。
  // 原本的底部、微信風格（wx.js）、各種排版（chat-styles.js）的分頁列都在「消息」右邊多一顆「角色」。
  // 第一次點開才載入；沒選中時發 wos:cover 給它（bridge.js 的 embedFrame），動畫就停下來。
  // 在裡面按返回、或「認識 TA」之後要回聊天：收起＝回到消息分頁。
  // ============================================================
  var HUB_SRC = 'Library.html?in=chat';
  function hubCss() {
    if (document.getElementById('wos-hub-css')) return;
    var st = document.createElement('style');
    st.id = 'wos-hub-css';
    st.textContent = [
      '.wos-pane.wos-hubpane{--hub-l:0px}',
      'html[data-chat-style="night"] .cs-on > .wos-hubpane{--hub-l:68px}',
      '.wos-hubpane > .wos-hubfr{position:absolute;top:0;left:var(--hub-l);width:calc(100% - var(--hub-l));height:calc(100% - var(--cs-navh, 96px));border:0;display:block;background:#0B1424;opacity:0;transition:opacity .3s}',
      'html[data-chat-style="night"] .cs-on > .wos-hubpane > .wos-hubfr{height:100%}',
      '.wos-hubpane.ready > .wos-hubfr{opacity:1}',
      '.wos-hubpane > .wos-hubwait{position:absolute;left:calc(50% + var(--hub-l) / 2);top:42%;display:flex;gap:7px;transform:translateX(-50%)}',
      '.wos-hubpane > .wos-hubwait i{width:7px;height:7px;border-radius:50%;background:#A9D8F5;opacity:.25;animation:wosHubDot 1.2s ease-in-out infinite}',
      '.wos-hubpane > .wos-hubwait i:nth-child(2){animation-delay:.18s}.wos-hubpane > .wos-hubwait i:nth-child(3){animation-delay:.36s}',
      '.wos-hubpane.ready > .wos-hubwait{display:none}',
      '@keyframes wosHubDot{0%,100%{opacity:.2;transform:translateY(0)}45%{opacity:1;transform:translateY(-4px)}}',
      '@media (prefers-reduced-motion:reduce){.wos-hubpane > .wos-hubwait i{animation:none;opacity:.6}}'
    ].join('\n');
    document.head.appendChild(st);
  }
  /** 把角色搜尋放進一個分頁的底（pane）：o.close＝回消息分頁。回傳 { show(看得見嗎), back() } */
  W.hubTab = function (pane, o) {
    if (pane.__hub) return pane.__hub;
    o = o || {};
    hubCss();
    pane.classList.add('wos-hubpane');
    pane.style.setProperty('background', '#0B1424', 'important');   // 各種排版、主題都會換分頁的底；這一頁固定深藍（行內 !important 才壓得過）
    var fr = document.createElement('iframe'), wait = document.createElement('span');
    fr.className = 'wos-hubfr'; fr.title = '角色搜尋';
    fr.setAttribute('allow', 'clipboard-read; clipboard-write');
    wait.className = 'wos-hubwait'; wait.setAttribute('aria-hidden', 'true'); wait.innerHTML = '<i></i><i></i><i></i>';
    var ready = function () { pane.classList.add('ready'); };
    var emb = W.embedFrame ? W.embedFrame(fr, { close: function () { if (o.close) o.close(); }, ready: ready }) : null;
    fr.addEventListener('load', function () { setTimeout(ready, 1200); });   // 畫面沒回報也一定顯示
    pane.appendChild(fr); pane.appendChild(wait);
    fr.src = HUB_SRC;
    var api = pane.__hub = {
      frame: fr,
      show: function (v) { if (emb) emb.show(v); },
      /** 返回：先收它裡面的抽屜、彈窗、整頁；都沒有就回 false */
      back: function () { try { var Y = fr.contentWindow && fr.contentWindow.YWHub; return !!(Y && Y.back && Y.back()); } catch (e) { return false; } }
    };
    return api;
  };
  /** 外殼按返回：角色中心開著時，先收它裡面的東西，再回到進來的那個分頁。cur()＝現在的分頁、pane()＝角色中心的底、toInbox()＝切回去 */
  W.hubBack = function (cur, pane, toInbox) {
    var prev = W.handleBack;
    W.handleBack = function () {
      if (cur() === 'hub') { var p = pane(), h = p && p.__hub; if (!(h && h.back())) toInbox(); return true; }
      return prev ? prev.apply(W, arguments) : false;
    };
  };

  // ============================================================
  // 聊天底部：訊息／通訊錄／發現／我的。角色中心（上面的 W.hubTab）從通訊錄進去；發現＝朋友圈與其他入口；我＝個人頁（頭像、ID、錢包、表情、外觀、設定）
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
          row({ n: 'ANGEL TALK', s: '玩家論壇（連網）', href: 'Forum.dc.html', bg: 'linear-gradient(135deg,#FF9FCF,#9D8CFF)', d: 'M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z' }) +
          row({ n: '心情日曆', s: '每天的心情與日常', href: 'Mood.dc.html', bg: 'linear-gradient(135deg,#FFD36B,#FF9F68)', d: 'M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5' }) +
        '</div>' +
        '<div class="gc wos-rows">' +
          row({ n: '一起聽', s: '網易雲音樂', act: 'music', bg: 'linear-gradient(135deg,#FF9AA8,#E5474F)', d: 'M9 18.5V6l10-2v12.5M9 18.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 16.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z' }) +
          row({ n: '新霓市', s: '城市、工作與居民', href: 'NeonCity.dc.html', bg: 'linear-gradient(135deg,#7CF5FF,#FF6FD8)', d: 'M3 20h18M5 20V10h4v10M9 20V5h5v15M14 20v-8h5v8' }) +
          row({ n: '次元小窩', s: '自介卡、谷子、同好、OC', href: 'Anima.html', bg: 'linear-gradient(135deg,#8FD6B0,#F5B8C8)', d: 'M4 11.2 12 4.8l8 6.4V20H4zM12 17.4l-2.5-2.4a1.6 1.6 0 0 1 2.5-2 1.6 1.6 0 0 1 2.5 2z' }) +
          row({ n: dreamVapor() ? '蒸汽夢境' : '深藍夢境', s: dreamVapor() ? '薰衣草蒸汽波開場與動態桌面（可設成主畫面）' : '月光湖面開場與動態桌面（可設成主畫面）', href: 'Abyss.html', bg: 'linear-gradient(135deg,#73B8FF,#0B1A4A)', d: 'M15.5 4.5A8 8 0 1 0 19.5 16a6.5 6.5 0 0 1-4-11.5zM3 19.5c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0' }) +
        '</div>';
    }
    // 通訊錄（wx.js 沒載到時的備用畫面）：真人好友在好友中心，自己的角色在角色中心
    function contactsHtml() {
      return head('通訊錄', 'CONTACTS') + '<div class="gc wos-rows">' +
        row({ n: '真人好友', act: 'pals', bg: 'linear-gradient(135deg,#8FB8FF,#7ED9C4)', d: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.6-3.6 3.3-5.5 6.5-5.5s5.9 1.9 6.5 5.5M16 4.5a3.3 3.3 0 0 1 0 6.4M18 14.6c2 .7 3.2 2.4 3.5 5.4' }) +
        row({ n: '我的 AI 角色', act: 'hub', bg: 'linear-gradient(135deg,#B49CFF,#FF9FCF)', d: 'M10 11a3.6 3.6 0 1 0 0-7.2 3.6 3.6 0 0 0 0 7.2zM3.5 20c.7-3.5 3.3-5.6 6.5-5.6 1 0 2 .2 2.8.6M17.2 18.6a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2zM19.1 18.4l2 2' }) + '</div>';
    }
    function meHtml(u) {
      var av = u.av ? ' style="background-image:url(\'' + u.av.replace(/'/g, '%27') + '\')"' : '';
      return head('我的', 'ME // PROFILE') +
        '<a class="gc wos-mecard" href="Me.dc.html"><span class="av"' + av + '>' + (u.av ? '' : esc(u.ini)) + '</span><span style="flex:1;min-width:0"><b>' + esc(u.name) + '</b><small>WARMTH ID：' + esc(u.id) + '</small><small>' + (u.about ? esc(u.about) : '點這裡編輯個人資料') + '</small></span>' + CH + '</a>' +
        '<div class="gc wos-rows">' + row({ n: '錢包', s: 'WARMTH PAY・身分帳戶、角色給的卡、記帳', act: 'pay', bg: 'linear-gradient(135deg,#D9C49A,#9C8355)', d: 'M4 7.5h16v11H4zM4 7.5l2.5-3h11l2.5 3M15.5 13h1.5' }) + row({ n: '充值中心', s: (u.coins != null ? '餘額 ' + u.coins.toLocaleString('en-US') + ' 虹幣・' : '') + '充值虹幣、會員、消費明細', act: 'center', bg: 'linear-gradient(135deg,#7ED957,#2FBF71)', d: 'M4 7h16v12H4zM4 7l2-3h12l2 3M16 13h.01' }) + '</div>' +
        '<div class="gc wos-rows">' +
          row({ n: '朋友圈', s: '我的動態', href: 'Moments.dc.html', bg: 'conic-gradient(from 20deg,#FF8FA3,#FFC36B,#7ED957,#4FC3F7,#B49CFF,#FF8FA3)', d: AP }) +
          row({ n: '相簿', href: 'Album.html', bg: 'linear-gradient(135deg,#6FB4FF,#9D8CFF)', d: 'M4.5 5.5h15v13h-15zM8.5 10a1.5 1.5 0 1 0 0-.01M19.5 15l-4.5-4.5-7.5 8' }) +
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
      el.setAttribute('aria-label', { me: '我的', hub: '角色中心', contacts: '通訊錄', discover: '發現' }[k] || k);
      try { var cs = getComputedStyle(root); el.style.background = cs.backgroundImage !== 'none' ? cs.backgroundImage : cs.backgroundColor; } catch (e) {}
      el.innerHTML = '<div class="ns" style="position:absolute;inset:0;overflow-y:auto;padding:14px 18px 120px;box-sizing:border-box"></div>';
      layer.insertBefore(el, nav);
      return el;
    }
    var panes = { contacts: pane('contacts'), discover: pane('discover'), me: pane('me'), hub: pane('hub') };
    panes.hub.firstChild.remove();   // 角色中心的內容是一個 iframe（第一次點開才放進去）
    panes.contacts.firstChild.innerHTML = contactsHtml();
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
      if (W.live) W.api('/api/home/summary?view=profile').then(function (d) {
        var x = d && d.user; if (!x) return;
        var nm = x.nickname || x.name;
        if (nm) u.name = nm, u.ini = Array.from(nm)[0];
        if (x.about) u.about = x.about;
        if (!u.av && typeof x.avatar === 'string' && /^(https?:|data:image|\/)/.test(x.avatar)) u.av = x.avatar;
        panes.me.firstChild.innerHTML = meHtml(u);
      }, function () {});
    }
    // 長按自己的頭像：打開外殼的快速切換身分（多重身分）；長按過就不再打開個人資料
    (function () {
      var lp = 0, fired = false, xy = null;
      function shell() { try { return window.parent && window.parent !== window ? window.parent.WarmthOS : null; } catch (er) { return null; } }
      panes.me.addEventListener('pointerdown', function (e) {
        var av = e.target.closest && e.target.closest('.wos-mecard .av'); if (!av) return;
        fired = false; xy = [e.clientX, e.clientY]; clearTimeout(lp);
        lp = setTimeout(function () { var O = shell(); if (O && O.identitySheet) { fired = true; O.identitySheet(); } }, 520);
      });
      panes.me.addEventListener('pointermove', function (e) { if (xy && Math.abs(e.clientX - xy[0]) + Math.abs(e.clientY - xy[1]) > 14) clearTimeout(lp); });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (t) { panes.me.addEventListener(t, function () { clearTimeout(lp); }); });
      panes.me.addEventListener('contextmenu', function (e) { if (e.target.closest && e.target.closest('.wos-mecard .av')) e.preventDefault(); });
      panes.me.addEventListener('click', function (e) { if (fired && e.target.closest && e.target.closest('.wos-mecard')) { e.preventDefault(); e.stopPropagation(); fired = false; } }, true);
    })();
    var cur = 'inbox';
    function setTab(k) {
      cur = k;
      Array.prototype.forEach.call(nav.querySelectorAll('[data-wos-tab]'), function (b) {
        var on = b.getAttribute('data-wos-tab') === (k === 'hub' ? 'contacts' : k);
        b.classList.toggle('on', on);
        if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
      });
      if (k === 'me') paintMe();
      if (k === 'hub') W.hubTab(panes.hub, { close: function () { setTab('contacts'); } });
      if (panes.hub.__hub) panes.hub.__hub.show(k === 'hub');
      Object.keys(panes).forEach(function (p) { panes[p].classList.toggle('on', p === k); });
      layer.classList.toggle('wos-paneon', k !== 'inbox');
    }
    // 微信風格（wx.js）蓋上來之後，返回鍵由它那邊接手（它的分頁不是這裡的）
    W.hubBack(function () { return layer.classList.contains('wx-on') || inst.state.view === 'chat' ? '' : cur; }, function () { return panes.hub; }, function () { setTab('contacts'); });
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
      if (a === 'hub') setTab('hub');
      else if (a === 'pals') { if (W.openNested) W.openNested('Social', '#'); else W.go('Social.html'); }
      else if (a === 'music') { var h = W.host; if (h && h.music) { if (h.music.configured) h.music.open(); else h.music.setup(); } else W.toast('從 WARMTH OS 打開才能使用播放器'); }
      else if (a === 'pay') { if (W.openNested) W.openNested('Pay'); else W.go('Pay.html'); }   // WARMTH PAY 餘溫錢包：模擬的生活錢包（和虹幣分開）
      else if (a === 'center') { try { sessionStorage.setItem('warmth.store.center', '1'); } catch (er) { /* 略過 */ } if (W.openNested) W.openNested('Wallet'); else W.go('Wallet.dc.html'); }   // 充值中心：在聊天裡滑進來，直接到虹幣充值中心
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
    var convOf = Object.create(null), charOf = Object.create(null), keyOfConv = Object.create(null);
    // Two imported characters can share a template name or the last twelve
    // characters of an id. Keep each direct room's slot stable for the lifetime
    // of this chat frame, even across reorders, renames and temporary hiding.
    // No draft, tool or navigation references use these view keys as room ids.
    const slots = new Map(), taken = new Set();
    function directSlot(ch,id) {
      const pair = JSON.stringify([ch.id,id]);
      if (slots.has(pair)) return slots.get(pair);
      const base = slotKey(ch);
      const key = taken.has(base) ? 'role_'+slots.size : base;
      slots.set(pair,key);
      taken.add(key);
      return key;
    }
    const seenSid = new Set(), cached = new Map();
    function seen(id) {
      if (!id) return;
      seenSid.add(id);
      if (seenSid.size > 1024) seenSid.delete(seenSid.values().next().value);
    }
    function unsaved(m) {
      return m.failed || (m.from === 'me' && !m.srv && !m.sid &&
        (m.text || m.voice || m.pic || m.upl || m.files || m.type));
    }
    // 僅存活於這個視窗和這一輪。正式訊息仍由資料庫提供。
    const streams = inst.__textStreams = new Map(), generating = new Map();
    // Each conversation can be waiting for its own first reply. A background
    // job must not turn the visible character's typing indicator on or off.
    const waiting = new Map();
    inst.__isTyping = key => waiting.has(convOf[key]?.id);
    function stopTyping(id, generation) {
      if (!generation || waiting.get(id) === generation) waiting.delete(id);
    }
    inst.__generating = key => {
      const id = convOf[key]?.id;
      for (const current of generating.values()) if (current === id) return true;
      return false;
    };
    function beginText(m, generation) {
      if (!generation || m.kind !== 'text' || !m.turnId || !m.id || m.sender === 'user' || m.sender === 'system') return;
      const listeners = new Set();
      let pending;
      const store = { generation, id:m.conversationId, turn:m.turnId, sender:m.sender, seq:0,
        subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
        // No formatting work for a background room or a virtualized row.
        // React reads the latest accepted preview when the row mounts again.
        read() {
          if (pending) {
            store.snapshot = { text:vfxShow(noMark(pending.text)), at:pending.at };
            pending = undefined;
          }
          return store.snapshot;
        },
        reset() { pending = store.snapshot = undefined; },
        accept(ev) {
          if (ev.generation !== generation || ev.turnId !== store.turn || ev.sender !== store.sender ||
              ev.conversationId !== store.id || !Number.isSafeInteger(ev.seq) || ev.seq <= store.seq) return;
          store.seq = ev.seq;
          pending = { text:ev.text, at:ev.at };
          for (const fn of listeners) fn();
        }
      };
      streams.set(m.id, store);
    }
    // 逐字出現：整句已經到了，畫面上一個字一個字擺出來（chat-reveal.js）。只換那一顆泡泡裡的字，不重畫整串。
    // 語音、只說外文的角色（泡泡裡有中文那一行）、別的聊天室、設定選「整句」的一次出現；同一間同時只有一顆在跑。
    const revealing = new Map();
    function revealText(key, m, mm) {
      const conv = convOf[key], R = window.YWReveal, nl = charOf[key]?.data?.nativeLang, lang = nl && (typeof nl === 'string' ? nl : nl.code);
      if (!R || !conv || m.kind !== 'text' || mm.from !== 'npc' || mm.type || mm.sub || mm.voice || mm.card || mm.xk || m.meta?.partial || streams.has(m.id) ||
          lang && !/^zh/i.test(lang) || conv.settings?.typing === 'whole' || inst.state.view !== 'chat' || inst.state.who !== key || !R.ok(mm.text)) return;
      const listeners = new Set();
      const store = { reveal:true, id:m.conversationId, seq:0, text:mm.text,
        subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
        read() { return store.snapshot; },
        reset() { store.finish(); }, accept() {},
        finish() {}
      };
      const tell = () => { for (const fn of listeners) fn(); };
      streams.set(m.id, store);
      store.finish = R.run(mm.text, text => { store.snapshot = { text }; tell(); }, () => {
        // 露完就換回原本那一則的文字；下一次重畫時這顆泡泡自然變回一般的樣子，不另外重畫整串
        store.snapshot = undefined;
        if (mm.refs) queueMicrotask(() => inst.setState({}));   // 字露完了，句尾的引用號這時才出現
        if (streams.get(m.id) === store) streams.delete(m.id);
        if (revealing.get(key) === store) revealing.delete(key);
        tell();
      });
      if (streams.get(m.id) === store) revealing.set(key, store);
    }
    // 立刻補齊：下一則到了、按了停止、離開聊天室
    inst.__finishReveal = function (key) { for (const [k, store] of Array.from(revealing)) if (key == null || k === key) store.finish(); };
    var drafts = W.draftStore('direct', 4000);
    inst.__editDraft = function (value) {
      var state = inst.state, conv = convOf[state.who];
      var draft = value.slice(0, 4000);
      if (!conv || state.view !== 'chat') return false;
      const changed = !!draft.trim() !== !!state.draft.trim();
      if (changed && !inst.__refreshComposer) return false;
      // DCLogic 也用不可變物件同步更新。保留原有依帳號／對話保存與衝突處理。
      inst.state = Object.assign({}, state, { draft: draft });
      drafts.set(conv.id, draft);
      if (changed) inst.__refreshComposer();
      return true;
    };
    // 從列表、通話或通知切換時，讓新對話和自己的草稿同時進入畫面。
    var update = inst.setState;
    inst.setState = function (patch) {
      if (patch && typeof patch === 'object') {
        var state = inst.state, who = patch.who || state.who;
        var restart = (patch.view && patch.view !== state.view) ||
          ('call' in patch && !!patch.call !== !!state.call);
        // A notification or a shortcut can switch rooms before scrollend.
        // Capture while the old thread and its measured DOM are still paired.
        if (state.view === 'chat' && (who !== state.who || (patch.view && patch.view !== 'chat'))) {
          W.chatScroll?.capture?.();
        }
        var conv = convOf[who];
        if (who !== state.who || (patch.view === 'chat' && state.view !== 'chat')) {
          arguments[0] = Object.assign({}, patch, { draft: drafts.get(conv && conv.id), replyTo: null,
            typing: inst.__isTyping(who) ? who : null });
        } else if (conv && typeof patch.draft === 'string' && patch.draft !== state.draft) {
          drafts.set(conv.id, patch.draft);
        }
      }
      var result = update.apply(this, arguments);
      if (restart) W.planNested?.();
      return result;
    };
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
        // 親情線的角色：心情小記不沿用範本角色那幾句（裡面有「有點想你，店裡好安靜」這種），換成家人之間的版本；順序對應 想念／平靜／開心／疲倦
        if (ch.data && ch.data.familyLock && inst.NOTES) inst.NOTES[key] = ['想到你，不知道你今天過得好不好。', '今天過得很平常，很安心。', '今天學到一件新的事。', '有點睏，想早點睡。'];
      } else if (inst.CH[key].name !== ch.name) {
        // 改了名字（或換了形態，例如糖糖⇄超天醬，os/chat-forms.js）：頂端的名字、頭像上的字、底色和簽名一起換，不然聊天室還掛著舊名字
        var C2 = inst.CH[key], p2 = palette(ch.name), sg = ch.data && (ch.data.signature || ch.data.tagline || ch.data.occupation);
        C2.name = ch.name; C2.mark = lastChar(ch.name); C2.nicks = [ch.name]; C2.bg = p2.bg; C2.ink = p2.ink; C2.av = p2.av;
        if (sg) C2.sigs = [String(sg).slice(0, 24)];
      }
    }

    function stateWith(keys) {
      // Copy each state table once per refresh, not once per conversation.
      const s = inst.state;
      const patch = { npc: {...s.npc}, unread: {...s.unread}, aff: {...s.aff}, alog: {...s.alog},
        listens: {...s.listens}, today: {...s.today} };
      keys.forEach(function (k) {
        patch.npc[k] ??= { av: 0, hist: [0], nick: 0, sig: 0 };
        patch.aff[k] ??= 0;
        patch.alog[k] ??= [];
        patch.listens[k] ??= 0;
        patch.today[k] ??= 0;
        // 好感度：設計稿給「沈硯／江逾白／顧聞舟」的假分數（376…）和假紀錄不能拿來用——換成這台裝置真的記下的（沒有就是 0）
        var rec = getAff(charOf[k]?.id);
        if (rec || !affSeeded[k]) {
          patch.aff[k] = rec ? rec.p : 0;
          patch.alog[k] = rec && Array.isArray(rec.log) ? rec.log : (affSeeded[k] ? patch.alog[k] : []);
        }
        if (!affSeeded[k]) patch.listens[k] = 0;
        affSeeded[k] = true;
      });
      return patch;
    }

    var affSeeded = {};
    const origBump = inst.bump;
    if (typeof origBump === 'function') inst.bump = function (who,n,why) {
      const ch=charOf[who], rec=getAff(ch?.id) || {}, state=inst.state;
      const p=Math.max(0,(rec.p ?? state.aff[who] ?? 0)+n);
      const log=[{n,why,at:inst.now()}].concat(rec.log || state.alog[who] || []).slice(0,6);
      const result=origBump.apply(inst,arguments);
      if (ch) saveAff(ch.id,{...rec,p,at:Date.now(),kin:!!ch.data?.familyLock,log});
      return result;
    };
    // 只核對前台私聊。訊息事件和送出回執可能同時到，合併後讀取已確認的記錄。
    let affTimer, midnight, affVisible=false, affRevision=0, affReceipt=null;
    const affStatus=new Map();
    function refreshAff(key=inst.state.who, receipt) {
      if (key!==inst.state.who) {
        if (convOf[key]) checkedAff.delete(convOf[key].id);
        return;
      }
      const conv=convOf[key]?.id, ch=charOf[key];
      // Both delivery paths refer to the same recorded message. Do not
      // supersede the in-flight count or repeat it after the response.
      if (receipt && affReceipt?.id===receipt && affReceipt.conv===conv) return;
      affReceipt=null;
      clearTimeout(affTimer);
      const rev=++affRevision;
      const current=()=>rev===affRevision && affVisible && inst.state.who===key && inst.state.view==='chat' &&
        convOf[key]?.id===conv && charOf[key]?.id===ch.id && W.isCurrentProfile();
      if (!ch || !conv || !current()) return;
      if (receipt) affReceipt={id:receipt,conv};
      affTimer=setTimeout(async()=>{
        if (!current()) return;
        try {
          const result=await checkAff(ch.id,conv,!!ch.data?.familyLock,current);
          if (!result || !current()) return;
          const {rec,today,credited,saved,untilMidnight}=result;
          const status=!saved?'儲存空間不足，暫時只在本頁顯示':rec.p>=500?'已達最高等級':credited?'今日已計入':'今日尚未計入';
          clearTimeout(midnight);
          midnight=setTimeout(()=>refreshAff(),Math.max(100,untilMidnight+50));
          const s=inst.state, changed=affStatus.get(conv)!==status;
          affStatus.set(conv,status);
          if (changed || s.aff[key]!==rec.p || (s.side && s.today[key]!==today) || JSON.stringify(s.alog[key])!==JSON.stringify(rec.log)) {
            inst.setState({aff:{...s.aff,[key]:rec.p},alog:{...s.alog,[key]:rec.log},today:{...s.today,[key]:today}});
          } else if (s.today[key]!==today) {
            // Only the closed side panel reads this count. Opening it renders
            // the latest count, without rebuilding the thread on every send.
            inst.state={...s,today:{...s.today,[key]:today}};
          }
        } catch {
          if (!current()) return;
          affReceipt=null;
          affStatus.set(conv,'暫時無法核對，重新打開面板可再試');
          inst.setState({});
        }
      },0);
    }
    W.onVisibility(on=>{
      affVisible=on;
      clearTimeout(midnight);
      refreshAff();
    });
    window.addEventListener('storage',e=>{
      const id=charOf[inst.state.who]?.id;
      if (id && e.key===affStorage(id)) refreshAff();
    });
    W.onOwnerChange(()=>{
      affRevision++;
      affReceipt=null;
      affVisible=false;
      clearTimeout(midnight);
      clearTimeout(affTimer);
      affStatus.clear();
      checkedAff.clear();
      unsavedAff.clear();
    });
    inst.affTip=key=>'每天首則送達的私聊 +1 · '+(affStatus.get(convOf[key]?.id) || '核對中…');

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

    function withIds(list, before) {
      seq = Math.max(seq, inst.state.seq || 0);
      const ids = new Map(), pending = new Map();
      for (const m of before || []) {
        if (m.srv && m.sid) ids.set(m.sid,m.id);
        else if (m.from==='me' && m.operationId) pending.set(m.operationId,m.id);
      }
      return list.map(m=>{
        seen(m.sid);
        const local = pending.get(m.operationId);
        if (local !== undefined) pending.delete(m.operationId);
        return Object.assign({ id: ids.get(m.sid) ?? local ?? ++seq }, m);
      });
    }
    function keepThread(key, th) {
      cached.delete(key);
      cached.set(key,convOf[key]?.id);
      if (cached.size <= 4) return;
      for (const [older] of cached) {
        if (older===key || older===inst.state.who || olderBusy[older] || inst.__generating(older)) continue;
        cached.delete(older);
        const list = th[older] || [];
        // 僅卸載可從 SQLite 再讀的舊頁。未送達、待重送和最後一則均保留。
        if (list.length>1) th[older]=list.filter((m,i)=>i===list.length-1 || unsaved(m));
        if (cached.size<=4) break;
      }
    }

    // Track edits only while a history request can still return an older copy.
    // Overlapping refresh, scroll and quote reads have distinct start/end times.
    // Never insert an event absent from the requested page or another branch.
    const historyReads = new WeakMap();
    function beginHistoryRead(conv) {
      let readers = historyReads.get(conv);
      if (!readers) historyReads.set(conv, readers = new Set());
      const edits = new Map();
      readers.add(edits);
      return {
        map: row => mapMsg(edits.get(row.id) || row),
        finish() {
          readers.delete(edits);
          edits.clear();
          if (!readers.size) historyReads.delete(conv);
        }
      };
    }
    var loadRound = 0, threadRound = Object.create(null);
    inst.__threadStatus = function (key) {
      const active = threadRound[key];
      if (active && active.conv === convOf[key] && active.status) return active.status;
      return convOf[key] && olderFailed[key] === convOf[key] ? 'older' : '';
    };
    inst.__threadLoaded = function (key) { var a = threadRound[key]; return !!(a && a.conv === convOf[key] && a.done); };   // 紀錄真的讀完了：空的才是「還沒說過話」
    function loadThread(key) {
      var conv = convOf[key];
      if (!conv) return Promise.resolve();
      var token = threadRound[key] = {conv:conv,status:''};
      const read = beginHistoryRead(conv);
      function status(value) {
        if (threadRound[key] !== token || convOf[key] !== conv || token.status===value) return;
        token.status=value;
        if (inst.state.who === key && inst.state.view === 'chat') inst.setState({});
      }
      const indicator = setTimeout(()=>status('loading'),250);
      var base = '/api/conversations/' + encodeURIComponent(conv.id) + '/messages';
      // 已經往上翻過（手上比最新 60 則多）：重新載入時載到一樣深。不然在舊訊息那邊刪一則、撤回一則，整個列表會縮回最新 60 則、畫面跳走。
      var had = (inst.state.threads && inst.state.threads[key]) || [];
      var have = Object.create(null), deep = had.length > 60 ? firstServer(had) : null, deepTs = deep?.ts;
      return token.ready = W.api(base + '?limit=60').then(function (rows) {
        if (!Array.isArray(rows)) throw new Error('訊息資料格式錯誤');
        var pages = 0;
        rows.forEach(function (m) { if (m) have[m.id] = true; });
        function more() {
          if (threadRound[key] !== token || convOf[key] !== conv) return [];
          var first = rows.length ? Number(rows[0].createdAt) || 0 : 0;
          if (deepTs == null || !first || first < deepTs || have[deep.sid] || pages++ >= 40) return rows;
          return W.api(base + '?limit=100' + cursor(first, rows[0].id)).then(function (r2) {
            if (!Array.isArray(r2)) throw new Error('歷史訊息格式錯誤');
            r2 = r2.filter(function (m) { return m && !have[m.id]; });
            if (!r2.length) return rows;
            r2.forEach(function (m) { have[m.id] = true; });
            rows = r2.concat(rows);
            return more();
          });
        }
        return more();
      }).then(function (rows) {
        if (threadRound[key] !== token || convOf[key] !== conv) return;
        var live = inst.state.threads[key] || [];
        if (deepTs != null && rows.length > 60) {   // 一頁 100 則會多載一些：只留到原本那麼深（最新 60 則一定留），列表上方才不會多出一截把畫面往下推
          var cut = rows.length - 60;
          for (var k = 0; k < rows.length - 60; k++) { if (have[deep.sid] ? rows[k].id === deep.sid : Number(rows[k].createdAt) >= deepTs) { cut = k; break; } }
          if (cut > 0) rows = rows.slice(cut);
        }
        // 重讀歷史期間，同一則訊息可能已經更新為完整文字、語音或撤回提示。
        // 用新事件覆蓋舊快照的同一列，不補回已被刪除或不在目前版本的內容。
        var list = withIds(rows.map(read.map).filter(Boolean), live);
        // 不用較早的歷史快照覆蓋等待期間收到的新訊息，也要留下可供重送的失敗訊息。
        var ids = new Set(list.map(function (m) { return m.sid; }));
        // A row pending at request start can be acknowledged before the
        // older snapshot returns. It was never part of that snapshot.
        const prior = new Set(had.filter(m=>m.srv || !m.operationId).map(m=>m.id));
        const restored = new Set(list.filter(m=>m.operationId).map(m=>m.id));
        live.forEach(function (m) {
          if ((m.sid && ids.has(m.sid)) || (m.operationId && restored.has(m.id))) return;
          if (!prior.has(m.id) || unsaved(m)) list.push(m);
        });
        if (olderEnd) { olderEnd[conv.id] = false; olderCur[conv.id] = 0; }
        var th = Object.assign({}, inst.state.threads); th[key] = list;
        keepThread(key,th);
        inst.setState({ threads: th, seq: Math.max(inst.state.seq || 0, seq + 1) });
      }).then(function () {
        clearTimeout(indicator);
        read.finish();
        token.done = true;
        status('');
        if (threadRound[key] === token && inst.state.who === key && inst.state.view === 'chat' && !(inst.state.threads[key] || []).length) inst.setState({});
      },function (error) {
        clearTimeout(indicator);
        read.finish();
        status('failed');
        throw error;
      });
    }
    inst.__threadReady = key => threadRound[key]?.conv===convOf[key] ? threadRound[key]?.ready : null;
    inst.__loadThread = loadThread;   // 長按選單（chat-menu.js）切換版本、回溯之後重新載入
    // 點引用框跳回原文（chat-ops.js）：原文不在已載入的 60 則裡，就一頁一頁往前載，最多 max 頁（每頁 100 則）
    function firstServer(list) {
      return list.find(m => m.srv && m.sid && Number.isFinite(m.ts));
    }
    function cursor(ts, sid) {
      return '&before=' + ts + '&beforeId=' + encodeURIComponent(sid);
    }
    // Search older pages with one view commit. A replaced conversation, newer
    // jump or route change invalidates the entire pending jump.
    let jumpSerial = 0;
    inst.__loadUntil = async function (key, sid, max, accept) {
      const conv=convOf[key], round=threadRound[key], ticket=++jumpSerial;
      const current=()=>conv && (!accept || accept()) && ticket===jumpSerial && convOf[key]===conv && threadRound[key]===round &&
        inst.state.view==='chat' && inst.state.who===key;
      if (!current()) return false;
      const list=inst.state.threads[key] || [];
      const have=new Set(list.map(m=>m.sid)), pages=[];
      if (have.has(sid)) return true;
      const read = beginHistoryRead(conv);
      try {
        let before=firstServer(list);
        for (let i=0;before && i<(max || 30);i++) {
          const path='/api/conversations/'+encodeURIComponent(conv.id)+'/messages?limit=100'+cursor(before.ts,before.sid);
          const rows=await W.api(path);
          if (!current() || !Array.isArray(rows) || !rows.length) return false;
          pages.push(rows);
          if (rows.some(m=>m.id===sid)) {
            const live=inst.state.threads[key] || [];
            const ids=new Set(live.map(m=>m.sid));
            const older=pages.reverse().flat().filter(m=>!ids.has(m.id) && ids.add(m.id));
            const added=withIds(older.map(read.map).filter(Boolean));
            inst.setState({threads:{...inst.state.threads,[key]:added.concat(live)},seq:seq+1});
            return added.some(m=>m.sid===sid) || ids.has(sid) && live.some(m=>m.sid===sid);
          }
          if (rows.length<100 || rows[0].id===before.sid) return false;
          before={ts:rows[0].createdAt,sid:rows[0].id};
        }
        return false;
      } finally { read.finish(); }
    };

    // 往上翻再補（os/chat-scroll.js 快滑到頂時叫）：一次補一頁更早的，沒有更早的就記下來不再問。
    // 進聊天室只裝最新 60 則（loadThread），所以幾千則的對話打開也一樣快；看完舊的回到最新或離開時再收回（__trimThread）。
    var olderFailed = Object.create(null), OLDER_PAGE = 40, olderBusy = {}, olderEnd = {}, olderCur = {};
    inst.__loadOlder = function (key, hooks) {
      var conv = convOf[key];
      if (!conv || olderBusy[key] || olderEnd[conv.id]) return Promise.resolve(0);
      var cur = function () { return (inst.state.threads && inst.state.threads[key]) || []; };
      var oldest = firstServer(cur()), prior = olderCur[conv.id];
      if (prior && (!oldest || prior.ts < oldest.ts)) oldest = prior;
      if (oldest == null) return Promise.resolve(0);
      olderBusy[key] = true;
      const round = threadRound[key];
      function failed() {
        olderBusy[key] = false;
        if (convOf[key] === conv && threadRound[key] === round) {
          olderFailed[key] = conv;
          if (inst.state.who === key) inst.setState({});
        }
        return 0;
      }
      const read = beginHistoryRead(conv);
      return W.api('/api/conversations/' + encodeURIComponent(conv.id) + '/messages?limit=' + OLDER_PAGE + cursor(oldest.ts, oldest.sid)).then(function (rows) {
        olderBusy[key] = false;
        if (convOf[key] !== conv || threadRound[key] !== round) return 0;
        if (!Array.isArray(rows)) return failed();
        if (olderFailed[key]) { delete olderFailed[key]; inst.setState({}); }
        var have = {}; cur().forEach(function (m) { if (m.sid) have[m.sid] = true; });
        var all = Array.isArray(rows) ? rows : [];
        rows = all.filter(function (m) { return m && !have[m.id]; });
        // A simultaneous quote jump may already have inserted this entire
        // page. Only a short response proves there is no earlier history.
        if (!rows.length) { if (all.length < OLDER_PAGE) olderEnd[conv.id] = true; return 0; }
        olderCur[conv.id] = { ts: Number(rows[0].createdAt), sid: rows[0].id };
        if (all.length < OLDER_PAGE) olderEnd[conv.id] = true;
        var add = withIds(rows.map(read.map).filter(Boolean));
        if (!add.length) return 0;
        if (hooks && hooks.before) { try { hooks.before(); } catch (e) { /* 略過 */ } }
        var th = Object.assign({}, inst.state.threads); th[key] = add.concat(cur());
        inst.setState({ threads: th, seq: seq + 1 });
        return add.length;
      }, function (e) {
        // 狀態列讀取失敗狀態即可。捲動元件另外需要錯誤訊息，但不能跨對話顯示。
        failed();
        if (hooks?.rejectOnError && inst.state.who === key && convOf[key] === conv && threadRound[key] === round) throw e;
        return 0;
      }).finally(read.finish);
    };
    inst.__olderEnd = function (key) { var conv = convOf[key]; return !conv || !!olderEnd[conv.id]; };
    // 收回：只留最新 keep 則（翻過很多舊訊息之後，畫面上的元素不會一直留著拖慢打字和捲動）
    inst.__trimThread = function (key, keep) {
      var conv = convOf[key], list = (inst.state.threads && inst.state.threads[key]) || [];
      keep = keep || 60;
      if (!conv || olderBusy[key] || list.length <= keep) return false;
      var th = Object.assign({}, inst.state.threads);
      th[key] = list.filter((m,i)=>i>=list.length-keep || unsaved(m));
      if (th[key].length === list.length) return false;
      olderEnd[conv.id] = false; olderCur[conv.id] = 0;
      inst.setState({ threads: th });
      return true;
    };

    function groupRows(convs) {
      return convs.filter(c=>c.type==='group').map(c=>({
          key:'aigroup:'+c.id,id:c.id,name:c.title||'AI 群聊',avatar:c.settings?.avatar || '',
          isGroup:true,threads:[],pinned:!!c.pinned,unread:c.settings?.mute?0:Number(c.unread)||0,
          ts:Number(c.lastMessageAt)||0,sig:String(c.preview||c.settings?.intro||'').slice(0,80)
        }));
    }
    let groupsTimer;
    function refreshGroups() {
      clearTimeout(groupsTimer);
      const round=loadRound;
      groupsTimer=setTimeout(async()=>{
        try {
          const convs=await W.api('/api/conversations');
          if (round!==loadRound || !Array.isArray(convs)) return;
          inst.__inboxGroups=groupRows(convs);
          if (inst.state.view==='inbox') W.refresh();
        } catch { /* retry on return */ }
      },180);
    }
    document.addEventListener('wos:shown',refreshGroups);
    function load() {
      var round = ++loadRound;
      return Promise.all([W.api('/api/characters'), W.api('/api/conversations?latest=1')]).then(function (r) {
        if (round !== loadRound) return;
        var previous = {};
        Object.keys(convOf).forEach(function (k) { previous[k] = convOf[k].id; });
        var chars = Array.isArray(r[0]) ? r[0] : [], convs = Array.isArray(r[1]) ? r[1] : [];
        var byId = Object.create(null); chars.forEach(function (c) { byId[c.id] = c; });
        const seen = new Set(), liveKeys = new Set();
        // AI groups use the dedicated Group room. Do not assign them a one-to-one character slot.
        inst.__inboxGroups = groupRows(convs);
        var keys = [], unread = {}, i = 0;
        convs.forEach(function (c) {
          if (c.type !== 'direct' || !c.members || c.members.length !== 1) return;
          var ch = byId[c.members[0]];
          if (!ch) return;
          var rl = (ch.data && ch.data.rel) || {};
          if (rl.hidden || rl.unfriend) return;   // 隱藏角色、刪除好友：不在聊天列表裡（設定 → 黑名單管理 可以找回）
          var branch = c.settings && c.settings.branchOf;
          if (!branch) {
            if (seen.has(ch.id)) return;
            seen.add(ch.id);
          }
          var key = branch ? 'branch_'+c.id : directSlot(ch,c.id);
          if (liveKeys.has(key)) return;
          liveKeys.add(key);
          ensureSlot(key, ch, i++);
          if (branch) inst.CH[key].name = ch.name + ' · ' + c.title;
          // 響鈴卡片上用 TA 真正的頭像（網址或內嵌圖片；/uploads 的要經過後端，先不放）
          if (inst.CH[key]) inst.CH[key].pic = typeof ch.avatar === 'string' && /^(https?:|data:image\/|blob:|\.?\/(?!uploads\/))/.test(ch.avatar.trim()) ? new URL(ch.avatar.trim(), window.top.location.href).href : '';
          convOf[key] = c; charOf[key] = ch; keyOfConv[c.id] = key;
          if (inst.CH[key] && !inst.CH[key].pic && inst.__faceURL) inst.CH[key].pic = inst.__faceURL(key) || '';   // /uploads 的頭像：拿到 blob 網址後會補上
          keys.push(key);
          unread[key] = rl.mute ? 0 : Number(c.unread) || 0;   // 訊息免打擾：照常收訊息，不算未讀數
        });
        // 刪掉的角色（或沒有一對一聊天了）：從清單拿掉，不然重新載入後還會留在消息列表
        Object.keys(convOf).forEach(function (k) { if (!liveKeys.has(k)) { if (keyOfConv[convOf[k].id]===k) delete keyOfConv[convOf[k].id]; delete convOf[k]; delete charOf[k]; } });
        for (const id of affStatus.keys()) if (!keyOfConv[id]) { affStatus.delete(id); checkedAff.delete(id); }
        for (const id of waiting.keys()) if (!keyOfConv[id]) waiting.delete(id);
        for (const [gen,id] of generating) if (!keyOfConv[id]) generating.delete(gen);
        for (const [sid,stream] of streams) if (!keyOfConv[stream.id]) streams.delete(sid);
        var patch = stateWith(keys);
        patch.typing = inst.__isTyping(inst.state.who) ? inst.state.who : null;
        Object.assign(patch.unread, unread);
        // 只清除原型和換過對話的槽位，重新整理期間保留畫面和未送出的內容。
        const th = {}, wanted = new Set();
        const active = inst.state.view === 'chat' && keys.includes(inst.state.who) ? inst.state.who : null;
        if (active) wanted.add(active);
        try {
          const entry=keyOfConv[sessionStorage.getItem('wos.openConv')];
          if (entry && keys.includes(entry)) wanted.add(entry);
        } catch {}
        for (const [k,id] of cached) {
          if (convOf[k]?.id!==id) cached.delete(k);
          else if (wanted.size<4) wanted.add(k);
        }
        if (!wanted.size && keys.length) wanted.add(keys[0]);
        for (const k of keys) {
          const c=convOf[k], prior=previous[k]===c.id ? inst.state.threads[k] || [] : [];
          if (wanted.has(k) || !Object.hasOwn(c,'latest')) {
            th[k]=prior;
            continue;
          }
          // 每個非前台會話只需一則真正的預覽。進入時才索取最新 60 則。
          const m=c.latest && mapMsg(c.latest);
          th[k]=withIds(m ? [m] : [],prior).concat(prior.filter(unsaved));
          delete threadRound[k];
          cached.delete(k);
        }
        patch.threads = th;
        patch.seq=Math.max(inst.state.seq || 0,seq+1);
        if (keys.indexOf(inst.state.who) < 0 && keys.length) patch.who = keys[0];
        inst.setState(patch);
        if (active) { checkedAff.delete(convOf[active].id); refreshAff(active); }
        return Promise.allSettled(Array.from(wanted,loadThread)).then(function () {
          if (round===loadRound) { orderKeys(); W.refresh(); }
        });
      });
    }

    // 觸碰情境：形象（os/l2d.js）被摸時記在 localStorage「warmth.l2d.touch」——{ 角色 id: { text:'（使用者剛剛摸了摸你的頭）', at } }。
    // 取了就清；三分鐘內的才算「剛剛」。這一頁沒載入 l2d.js 也讀得到（同一個網域共用 localStorage）。
    function takeTouch(charId) {
      if (!charId) return '';
      try {
        var L2D = window.YWLive2D || (window.top && window.top.YWLive2D);
        if (L2D && L2D.takeTouchContext) return String(L2D.takeTouchContext(charId) || '').slice(0, 60);
      } catch (e) { /* 跨來源就自己讀 */ }
      try {
        var all = JSON.parse(localStorage.getItem('warmth.l2d.touch') || '{}') || {}, cur = all[charId];
        if (!cur) return '';
        delete all[charId];
        localStorage.setItem('warmth.l2d.touch', JSON.stringify(all));
        return cur.text && Date.now() - (Number(cur.at) || 0) < 180000 ? String(cur.text).slice(0, 60) : '';
      } catch (e) { return ''; }
    }

    // 送出：寫進真對話，回覆交給後端的 AI（不再用原型的劇本）
    var origSend = inst.send;
    inst.send = function (override, cmd) {
      var s0 = inst.state, who = s0.who, conv = convOf[who];
      // 只有本機備忘錄不依賴聊天選單。選單接手後會在呼叫這層之前處理。
      if (!cmd && typeof override !== 'string' && /^\s*\//.test(s0.draft || '')) {
        var saved = window.ywLocalDraftNote?.(String(s0.draft), function (message) { W.toast(message); });
        if (saved) {
          if (saved === true) inst.setState({draft:''});
          return {localCommand:true};
        }
      }
      // 指令面板尚未載入時，保留草稿，避免把查詢傳給角色。
      if (!cmd && typeof override !== 'string' && (/^\/(?:search|model|memory|note|worldbook|translate|scene|game)(?:\s|$)/i.test(String(s0.draft || '').trim()) || window.ywIsAlias?.(s0.draft || ''))) {
        W.toast('指令尚未就緒，請稍後再試');
        return { localCommand: true };
      }
      if (cmd || !conv) return origSend(override, cmd);
      var text = typeof override === 'string' ? override : String(s0.draft || '').trim();
      if (!text) return;
      if (text.length > 4000) { W.toast('一則最多 4,000 字，這段有 ' + text.length + ' 字。分成幾則，或從「＋ → 文件」傳'); return; }
      var owner = W.draftOwner(), operationId = W.beginMessage(text);
      if (!operationId) return;
      var r = s0.replyTo;
      inst.setState({ draft: typeof override === 'string' && text !== String(s0.draft || '').trim() ? s0.draft : '', replyTo: null, stkOn: false });
      var rq = r && (r.sids || r.sid) ? { id: String(r.sid || (r.sids && r.sids[0]) || ''), sender: r.sender || '', text: String(r.full || r.text || ''), part: String(r.part || ''), kind: 'text', gone: '', n: r.sids ? r.sids.length : 1, all: [] } : null;
      // 悄悄話（chat-whisper.js）：寫好的那一句跟著這則送出，送出後就清掉
      var wh = inst.__whTake ? inst.__whTake(who) : '';
      var outgoing = { from: 'me', text: text, quote: r ? r.text : '', q: rq, operationId: operationId };
      if (wh) outgoing.wh = { t: wh, keep: false };
      var added = inst.push(who, [outgoing]);
      var local = added && added[0];
      // 引用：把被引用那則的伺服器 id 一起送出，TA 才知道你回的是哪一句（重新整理後引用也還在）
      // 多重引用帶 quoteIds（最多 5 則）；只引用選取的一段帶 quoteText（後端會核對是不是原文的一部分）
      // 保留舊版 cid 交接，新版與舊版服務共用同一個送出編號。
      var body = { text: text, operationId: operationId, cid: operationId };
      var okId = function (x) { return /^m_[\w-]+$/.test(String(x || '')); };
      if (r && Array.isArray(r.sids) && r.sids.filter(okId).length > 1) body.quoteIds = r.sids.filter(okId).slice(0, 5);
      else if (r && okId(r.sid)) { body.quoteId = String(r.sid); if (r.part) body.quoteText = String(r.part).slice(0, 300); }
      // 觸碰：三分鐘內在 TA 會動的形象上摸過、拍過，這則一起帶過去，TA 回話會提到（重送也帶著）
      var touch = takeTouch(charOf[who] && charOf[who].id);
      if (touch) body.touch = touch;
      if (wh) body.whisper = wh;
      W.api('/api/conversations/' + encodeURIComponent(conv.id) + '/messages', { body: body }).then(function (msg) {
        if (owner !== W.draftOwner()) return;
        if (!msg || !msg.id) throw new Error('沒有收到訊息編號');
        W.confirmMessage(operationId, owner);
        refreshAff(who,msg.id);
        seen(msg.id);
        // The event often arrives first. Do not rebuild an unchanged thread
        // for the API acknowledgement of that same local operation.
        if (local) patchMsg(who, m => m.id === local.id && (m.sid !== msg.id || !m.srv || (msg.meta?.rejected && !m.rejected)),
          msg.meta?.rejected ? { sid: msg.id, srv: true, rejected: true } : { sid: msg.id, srv: true });
        if (msg.meta && msg.meta.rejected && inst.__blkRecheck) inst.__blkRecheck(who);
      }).catch(function (e) {
        if (owner !== W.draftOwner()) return;
        inst.push(who, [{ from: 'sys', text: '未確認送達，請先核對對話。' + (e && e.message ? e.message : '連線失敗') + '（長按訊息可用原編號重送）', failed: true }]);
        if (local) patchMsg(who, function (m) { return m.id === local.id; }, { failed: true, failBody: body, failOwner:owner });
      });
    };
    // 長按選單的「重送」用
    inst.__resend = function (who, localId) {
      var conv = convOf[who], list = (inst.state.threads && inst.state.threads[who]) || [], m = null;
      list.forEach(function (x) { if (x.id === localId) m = x; });
      if (m && m.failBody && m.failBody.pics && inst.__pics) return inst.__pics.resend(who, m);   // 整批照片一起重送
      if (!conv || !m || !m.failBody || (m.failOwner !== undefined && m.failOwner !== W.draftOwner())) return Promise.reject(new Error('找不到要重送的訊息'));
      return W.api('/api/conversations/' + encodeURIComponent(conv.id) + '/messages', { body: m.failBody }).then(function (msg) {
        if (m.failOwner !== undefined && m.failOwner !== W.draftOwner()) return;
        if (!msg || !msg.id) throw new Error('未確認送達，請先核對對話');
        W.confirmMessage(m.failBody.operationId, m.failOwner);
        refreshAff(who,msg.id);
        seen(msg.id);
        patchMsg(who, function (x) { return x.id === localId; }, { sid: msg.id, srv: true, failed: false, failBody: null });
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
      refreshAff(who);
      var conv = convOf[who];
      if (conv && cached.get(who)!==conv.id) loadThread(who).catch(()=>{});
      else if (conv) { cached.delete(who); cached.set(who,conv.id); }
      if (conv) W.api('/api/conversations/' + encodeURIComponent(conv.id) + '/read', { body: {} }).catch(function () {});
    };

    // 撥電話：先在原本的「正在呼叫 TA」卡片響回鈴，接通後交給 App 本體的真通話（AI 語音）；
    // 按「視訊」的話接通後自動打開你的鏡頭；響鈴中按取消會真的取消（後端已建立的那通也會結束）
    var mainRing = null;
    inst.callOut = function (video) {
      var who = inst.state.who, ch = charOf[who];
      if (!ch) { W.toast('這位角色還不能通話'); return; }
      if (inst.state.call) return;
      mainRing = ringOut({
        ch: ch, video: video === true,
        show: function () { inst.setState({ call: { who: who, dir: 'out', phase: 'ring' }, secs: 0, mute: false, spk: !!video, vid: !!video, pipD: null, mini: false, prof: false, sheet: '' }); },
        hide: function () { mainRing = null; inst.setState({ call: null }); },
        fail: function (m) { W.toast(/就能/.test(m) ? m + '（不想等的話：點 TA 的頭像，關掉「養成模式」）' : m); inst.setState({ vid: false }); },
        open: function (call, line) {
          keepLine(call.id, line);
          try { if (video === true) sessionStorage.setItem('yw.call.video', String(call.id)); else sessionStorage.removeItem('yw.call.video'); } catch (e) { /* 略過 */ }
          inst.setState({ vid: false });
          W.openApp('#/call/' + encodeURIComponent(call.id));
        }
      });
    };
    var origDecline = inst.decline;
    if (typeof origDecline === 'function') inst.decline = function () {
      var c = inst.state.call;
      if (mainRing && c && c.dir === 'out') { mainRing.cancel(); mainRing = null; }
      return origDecline.apply(inst, arguments);
    };
    // 工具列「鈴聲與手機」：這位角色的專屬鈴聲、操作／鎖手機的權限（外殼的小抽屜）
    inst.ringPick = function () {
      var ch = charOf[inst.state.who], A = null;
      try { A = window.top.YWPhoneAgent; } catch (e) { A = null; }
      inst.setState({ sheet: '' });
      if (!ch || !A) { W.toast('這位角色還不能設定'); return; }
      A.openCharSheet(ch.id);
    };

    function patchMsg(key, test, fields, backgroundStream) {
      var th = Object.assign({}, inst.state.threads), list = th[key] || [];
      var changed = false;
      th[key] = list.map(function (m) { if (test(m)) { changed = true; return Object.assign({}, m, typeof fields === 'function' ? fields(m) : fields); } return m; });
      if (!changed) return;
      if (backgroundStream && inst.state.view === 'chat' && key !== inst.state.who) {
        // The inbox is hidden. Keep the same immutable thread snapshot for the
        // next navigation without re-rendering another room for a checkpoint.
        inst.state = Object.assign({}, inst.state, {threads:th});
      } else inst.setState({ threads: th });
    }

    W.on(function (ev) {
      if (!ev || !ev.type) return;
      if (ev.type === 'message_preview') {
        const store = streams.get(ev.id);
        if (store && keyOfConv[ev.conversationId]) store.accept(ev);
        return;
      }
      if (ev.type === 'message' && ev.message) {
        var m = ev.message, key = keyOfConv[m.conversationId];
        if (!key && inst.__inboxGroups?.some(g=>g.id===m.conversationId)) refreshGroups();
        if (key && m.sender==='user') refreshAff(key,m.id);
        if (!key || seenSid.has(m.id) || inst.state.threads[key]?.some(x=>x.sid===m.id)) return;
        var mm = mapMsg(m);
        seen(m.id);
        if (!mm) return;
        // 自己剛送的那則（事件比 API 回應先到）：對到畫面上那則，補上 sid 就好
        if (mm.from === 'me') {
          var th = (inst.state.threads[key] || []), dup = null, kind = m.kind;
          // Identical strings can be separate sends. Use the operation ID
          // across the whole thread; retain the heuristic for older events.
          if ((kind === 'text' || kind === 'voice') && mm.operationId) {
            dup = th.find(x=>x.from==='me' && !x.srv && !x.sidLock && x.operationId===mm.operationId);
          } else if (kind === 'image' && inst.__pics && (dup = inst.__pics.match(th, mm))) {
            // 一整批照片照順序對，不能從最後一張往回猜
          } else for (var i = th.length - 1; i >= 0 && i >= th.length - 8; i--) {
            var x = th[i];
            if (x.from !== 'me' || x.srv || x.sidLock) continue;
            if (kind === 'sticker' ? x.type === 'stk' : mm.type === 'rp' || mm.type === 'tf' ? x.type === mm.type && +x.amt === +mm.amt : kind === 'image' ? !!x.upl : kind === 'voice' ? !!x.voice : (!x.sid && x.text === mm.text && !x.type)) { dup = x; break; }
          }
          if (dup) {
            var patch = { sid: m.id, srv: true };
            if (kind === 'sticker') { patch.stkId = dup.stkId || dup.sid; if (patch.stkId) localMapPut('stk', m.id, patch.stkId); }
            if (mm.type === 'rp' || mm.type === 'tf') { if (dup.skin) localMapPut('skin', m.id, { skin: dup.skin, mimg: dup.mimg || '' }); patch.st = mm.st === 'got' || mm.st === 'back' ? mm.st : dup.st; }
            if (kind === 'image') { patch.picSrv = mm.pic; if (mm.vid) patch.vid = mm.vid; if (mm.alb) patch.alb = mm.alb; }
            patchMsg(key, function (y) { return y.id === dup.id; }, patch);
            return;
          }
        }
        beginText(m, ev.generation);
        inst.__finishReveal(key);
        revealText(key, m, mm);
        if (mm.from === 'npc') stopTyping(m.conversationId,ev.generation);
        inst.push(key, [mm]);
        if (mm.from === 'npc' && inst.state.typing === key && !inst.__isTyping(key)) inst.setState({ typing: null });
        orderKeys(); W.refresh();
        if (inst.state.view === 'chat' && inst.state.who === key) W.api('/api/conversations/' + encodeURIComponent(m.conversationId) + '/read', { body: {} }).catch(function () {});
      } else if (ev.type === 'message_update' && ev.message) {
        var key2 = keyOfConv[ev.message.conversationId];
        if (key2 && ev.message.sender==='user') refreshAff(key2);
        const readers = key2 && historyReads.get(convOf[key2]);
        if (readers) for (const edits of readers) edits.set(ev.message.id, ev.message);
        const stream = streams.get(ev.message.id);
        if (stream) {
          // A persisted intermediate chunk is followed by a scoped preview.
          // Keep the live textarea and thread mounted through that checkpoint.
          if (ev.generation && ev.generation === stream.generation && stream.id === ev.message.conversationId &&
              stream.turn === ev.message.turnId && stream.sender === ev.message.sender && ev.message.kind === 'text' &&
              !ev.message.meta?.recalled && !ev.message.meta?.edited && inst.state.view === 'chat' && inst.state.who === key2) return;
          if (stream.reveal) {
            // 還在逐字露出時補了表情、內心獨白：字沒變就讓它露完；字變了、撤回了就直接換成新的
            const now = ev.message.kind === 'text' && !ev.message.meta?.recalled && !ev.message.meta?.sub && mapMsg(ev.message);
            if (!now || now.text !== stream.text) stream.finish();
          }
          else if (ev.message.meta?.recalled || ev.message.meta?.edited || ev.message.kind !== 'text') streams.delete(ev.message.id);
          else stream.reset();
        }
        var mm2 = key2 && mapMsg(ev.message);
        // 內容或類型改了（例如文字變成語音、照片生好了、紅包被領取或退回）：整則換成新的樣子；自己點開過的紅包維持已領取
        if (mm2) patchMsg(key2, function (x) { return x.sid === ev.message.id; }, function (old) {
          var p = Object.assign({}, mm2); delete p.ts;
          ['voice', 'pic', 'picCap', 'picGrad', 'type', 'stkUrl', 'card', 'q', 'quote', 'gen', 'noMem', 'memId', 'orig', 'xk', 'think', 'search', 'op', 'refs', 'choice', 'mf', 'clip', 'visit', 'vSender', 'wh', 'os', 'manual', 'seal', 'grp', 'vid', 'alb', 'files', 'fdHead', 'moved'].forEach(function (k) { if (!(k in p)) p[k] = undefined; });
          if (old.grp && p.grp) p.grp = old.grp;   // 剛傳的那一批還用這台裝置的編號，別拆開
          if (old.from === 'npc' && old.st === 'got' && p.st === 'new') p.st = 'got';
          return p;
        }, !!stream && !stream.reveal);
      } else if (ev.type === 'typing') {
        var key3 = keyOfConv[ev.conversationId];
        if (ev.generation) {
          if (ev.on && key3) generating.set(ev.generation, ev.conversationId);
          if (!ev.on) {
            generating.delete(ev.generation);
            let clear = false;
            for (const [id, store] of streams) if (store.generation === ev.generation) {
              streams.delete(id);
              clear = true;
            }
            if (clear && key3 && inst.state.who === key3) inst.setState({});
          }
        }
        if (!key3) return;
        if (ev.on) {
          // The multi-bubble renderer can repeat the typing signal without
          // a token. Keep the generation that must be cleared on cancellation.
          waiting.set(ev.conversationId,ev.generation || waiting.get(ev.conversationId));
        } else stopTyping(ev.conversationId,ev.generation);
        const current = inst.state;
        if (current.view === 'chat' && current.who !== key3) return;
        const value = inst.__isTyping(current.who) ? current.who : null;
        if (current.view === 'inbox' || current.typing !== value) inst.setState({typing:value});
      } else if (ev.type === 'messages_removed') {
        var key4 = keyOfConv[ev.conversationId];
        for (const id of ev.ids || []) { const store = streams.get(id); if (store?.reveal) store.finish(); streams.delete(id); }
        if (key4) refreshAff(key4);
        if (key4) loadThread(key4).catch(function () {});
      } else if (ev.type === 'refresh' && (ev.scope === 'all' || ev.scope === 'conversations')) {
        load();
      }
    });

    // 靈動島用：正在看哪段聊天（不重複跳提示）、點提示直接打開那段聊天
    inst.__viewingConv = function () { var c = inst.state.view === 'chat' && convOf[inst.state.who]; return c ? c.id : null; };
    // 已經開著同一段聊天就不再開一次（再開會把你正在打的字清掉；從角色設定回聊天時，晚到的「打開這段聊天」常會撞上）
    inst.__openConv = function (id) { var k = keyOfConv[id];
      if (!k) {   // 不是一對一：AI 群聊在自己的那一頁（點群裡訊息的橫幅、通知中心）
        if (!inst.__inboxGroups?.some(function (g) { return g.id === id; })) return false;
        try { sessionStorage.setItem('warmth.group.open', id); } catch (e) { return false; }
        W.go('Group.html'); return true;
      }
      if (!(inst.state.view === 'chat' && inst.state.who === k)) inst.openChat(k);
      try { if (sessionStorage.getItem('wos.openConv') === id) direct = true; } catch (e) { /* 略過 */ }   // 別的畫面叫我打開的（外殼要打開才會留這一筆）
      return true; };
    // 按返回、從左緣往右拖，一次退一層（跟真人好友的聊天室一樣）：疊在聊天室上面的先收，再回聊天列表；
    // 從別的畫面直接打開的那段聊天（direct）沒有經過列表，照舊回那個畫面
    var direct = false, openRoom = inst.openChat, prevBack = W.handleBack, prevDrag = W.nestDrag;
    inst.openChat = function () { direct = false; return openRoom.apply(inst, arguments); };
    document.addEventListener('wos:hidden', function () { direct = false; });   // 離開過、再從「聊天」進來就是平常的聊天室
    function cover() {   // 看得到的那一張：訊息選單、＋ 面板、快速美化、紅包、唱歌、多選…（心情與好感 #sidep 看 state.side）
      return [].filter.call(document.querySelectorAll('[aria-modal="true"],[role="dialog"]:not(#sidep),.xo-bar'), function (e) {
        return !e.closest('.out,.xp-out,.wos-nest') && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden';
      }).pop();
    }
    function shut(el) {   // 先當成按 Esc；它不認得就按它的關閉（這一頁範本裡的面板，滿版的關閉鈕在它前面）
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      if (cover() !== el) return;
      var veil = el.previousElementSibling, named = function (b) { return /^(關閉|关闭|close|閉じる|닫기)/i.test(b.getAttribute('aria-label')); };
      (veil && veil.matches('button[aria-label]') && named(veil) ? veil : [].find.call(el.querySelectorAll('button[aria-label]'), named) || el.querySelector('[data-a="no"],[data-xo="x"]') || el).click();
    }
    function stepBack(go) {
      var s = inst.state, el = cover(), up = el || s.sheet || s.prof || s.side || s.emoOn || s.stkOn;
      if ((s.call && !s.mini) || (s.view !== 'chat' ? !el : direct && !up)) return '';   // 在列表上只收疊著的那一張（聊天介面、新的聊天…）
      if (go && el) shut(el);
      else if (go) inst.setState(s.sheet ? { sheet: '' } : s.prof ? { prof: false } : s.side ? { side: false } : up ? { emoOn: false, stkOn: false } : { view: 'inbox', side: false, sheet: '' });
      return up ? 'over' : 'list';
    }
    W.handleBack = function () {
      if (!document.querySelector('.wos-nest.on') && stepBack(true)) return true;
      return prevBack ? prevBack.apply(W, arguments) : false;
    };
    W.nestDrag = function () {
      var d = prevDrag ? prevDrag.apply(W, arguments) : null, to = d ? '' : stepBack(false), room = to === 'list' && document.querySelector('.cr-room');
      if (to === 'over') return { move: function () {}, end: function (p, v) { if (p > 0.33 || v > 0.0009) W.handleBack(); } };   // 只收疊著的那一張，底下不動
      if (!room) return d;
      var css = room.style, was = [css.transform, css.transition], wd = room.offsetWidth || 1;
      return {
        move: function (p) { css.transition = 'none'; css.transform = 'translate3d(' + (Math.max(0, Math.min(1, p)) * wd).toFixed(1) + 'px,0,0)'; },
        end: function (p, v) {
          css.transition = was[1];
          if (p > 0.33 || v > 0.0009) W.handleBack(); else css.transform = was[0];
        }
      };
    };
    // 微信風格（wx.js）用：真的對話、角色與對應表
    inst.__live = { convOf: convOf, charOf: charOf, keyOfConv: keyOfConv, reload: function () { return load(); } };
    // 親情線的角色（data.familyLock，例如大肥魚）：聊天室頂端好感度的等級名稱用親情版；原本那組的「心動／摯愛」是戀愛向
    var LV_LOVE = inst.LV, LV_KIN = ['初識', '熟悉', '親近', '信任', '依賴', '家人'];
    try {
      Object.defineProperty(inst, 'LV', { configurable: true, get: function () { var ch = charOf[inst.state.who]; return ch && ch.data && ch.data.familyLock ? LV_KIN : LV_LOVE; } });
    } catch (e) { /* 換不了就維持原本的名稱 */ }
    // 心情與好感面板的稱呼：女生「她」、男生「他」、沒填「TA」；親情線的角色把「好感度」叫「親近度」（Main.dc.html 的 himOf／affWordOf）
    inst.himOf = function (k) { var ch = charOf[k]; if (!ch) return ''; var g = String(ch.data && ch.data.gender || ''); return /女/.test(g) ? '她' : /男/.test(g) ? '他' : 'TA'; };
    inst.affWordOf = function (k) { var ch = charOf[k]; return ch && ch.data && ch.data.familyLock ? '親近度' : ''; };
    // 「心情與好感」裡「我們」那一列：在一起的第一天（os/together.js，使用者自己選的日期，存在 warmth.together.<角色 id>；主畫面「你和 TA」讀同一筆）
    loadScript('together.js').then(function () {
      var T = window.WarmthTogether;
      if (!T) return;
      inst.togetherOf = function (k) { var ch = charOf[k]; if (!ch || !ch.id) return null; var v = T.get(ch.id); return { text: v ? T.text(v) : '', days: v ? T.daysFrom(v) : 0 }; };
      inst.openTogether = function (k) { var ch = charOf[k]; if (ch && ch.id) T.open({ id: ch.id, name: ch.name, done: function () { W.refresh(); } }); };
      W.refresh();
    });
    window.addEventListener('storage', function (e) { if (e.key && e.key.indexOf('warmth.together.') === 0) W.refresh(); });
    // 「認識了幾天」：設計稿給每位角色的假天數（31 天、「那天也在下雨」）換成真的——從加入那天算起
    function realDays(v) {
      var who = inst.state.who, ch = charOf[who], t0 = ch && Number(ch.createdAt);
      if (!ch || !v || !v.af || !v.pf) return;
      var DAY = 86400000, today = new Date(); today.setHours(0, 0, 0, 0);
      if (!(t0 > 0)) { v.pf.since = ''; return; }
      var st = new Date(t0); st.setHours(0, 0, 0, 0);
      var days = Math.max(1, Math.round((today.getTime() - st.getTime()) / DAY) + 1);
      var MS = [30, 50, 64, 100, 120, 150, 180, 200, 300, 365, 500, 520, 1000];
      var nx = MS.filter(function (m) { return m > days; })[0] || days + 100, pv = [0].concat(MS).filter(function (m) { return m <= days; }).pop();
      var nd = new Date(st.getTime() + (nx - 1) * DAY);
      v.af.days = days; v.pf.days = days;
      v.pf.since = days === 1 ? '今天剛認識。' : '從 ' + st.getFullYear() + ' 年 ' + (st.getMonth() + 1) + ' 月 ' + st.getDate() + ' 日開始。';
      v.pf.barT = 'scaleX(' + (inst.state.prof ? ((days - pv) / Math.max(1, nx - pv)).toFixed(3) : '0') + ')';
      v.pf.nextTxt = '再 ' + (nx - days) + ' 天，就是第 ' + nx + ' 天'; v.pf.nextDate = (nd.getMonth() + 1) + ' 月 ' + nd.getDate() + ' 日';
    }
    // 有真的頭像圖的角色（例如大肥魚；內建那批「一個大字」的 SVG 和 /uploads 的不算）：聊天室原本畫「底色＋一個字」的地方改放真的頭像
    // 自己建立的角色頭像是 /uploads/…（存在外殼的記憶體裡）：跟外殼拿回來換成 blob 網址（同一張只拿一次），拿到前先畫字，拿到後重畫一次
    var upFace = {};
    function upURL(p) {
      var e = upFace[p];
      if (e) return e.url;
      upFace[p] = { url: '' };
      var H = null; try { H = window.parent !== window && window.parent.WarmthOS; } catch (er) { H = null; }
      Promise.resolve(H && typeof H.fetch === 'function' ? H.fetch(p) : fetch(p)).then(function (r) { if (!r || !r.ok) throw new Error('HTTP'); return r.blob(); })
        .then(function (b) { upFace[p] = { url: URL.createObjectURL(b) }; Object.keys(charOf).forEach(function (k) { if (inst.CH[k] && charOf[k] && String(charOf[k].avatar || '').indexOf(p) >= 0) inst.CH[k].pic = upFace[p].url; }); inst.setState({}); }, function () { upFace[p] = { url: '', err: true }; });
      return '';
    }
    inst.__faceURL = function (k) { var ch = charOf[k], a = ch && typeof ch.avatar === 'string' ? ch.avatar.trim() : '', m = /^(?:https?:\/\/[^/]+)?(\/uploads\/[\w.-]+)$/.exec(a); return m ? upURL(m[1]) : ''; };
    function faceOf(ch) {
      var a = ch && typeof ch.avatar === 'string' ? ch.avatar.trim() : '';
      var up = /^(?:https?:\/\/[^/]+)?(\/uploads\/[\w.-]+)$/.exec(a);
      if (up) { var u = upURL(up[1]); return u ? 'url("' + u + '") center / cover no-repeat' : ''; }
      if (!/^(https?:|data:image\/|blob:|\.?\/(?!uploads\/))/.test(a) || /\.svg(?:[?#]|$)/i.test(a)) return '';
      try { return 'url("' + new URL(a, window.top.location.href).href.replace(/["\\\n\r]/g, '') + '") center / cover no-repeat'; } catch (e) { return ''; }
    }
    var faceRV = inst.renderVals;
    let affPanel=null;
    inst.renderVals = function () {
      var v = faceRV.apply(this, arguments);
      const panel=inst.state.side ? inst.state.who : null;
      if (affPanel!==panel) {
        affPanel=panel;
        if (panel) queueMicrotask(()=>refreshAff(panel));
      }
      try {
        var look = null;
        Object.keys(charOf).forEach(function (k) {
          var f = faceOf(charOf[k]), C = inst.CH[k];
          if (!f || !C || !Array.isArray(C.av)) return;
          look = look || {};
          C.av.forEach(function (c) { look[C.mark + '|' + c] = f; });
          if (typeof C.bg === 'string') look[C.mark + '|' + C.bg] = f;
        });
        if (look && v) {
          var fix = function (o) { var f = o && typeof o.bg === 'string' && look[o.mark + '|' + o.bg]; if (f) { o.bg = f; o.mark = ''; } };
          fix(v.npc); fix(v.cn);
          [v.rpk, v.tfk, v.payk].forEach(function (o) { var f = o && typeof o.c === 'string' && look[o.mark + '|' + o.c]; if (f) { o.c = f; o.mark = ''; } });
          [v.rows, v.stories, v.newOpts].forEach(function (L) { if (Array.isArray(L)) L.forEach(fix); });
        }
      } catch (e) { /* 維持原本的字 */ }
      try { realDays(v); } catch (e) { /* 維持原本的天數 */ }
      return v;
    };
    function openPending() {
      var id = null;
      try { id = sessionStorage.getItem('wos.openConv'); sessionStorage.removeItem('wos.openConv'); } catch (e) { id = null; }
      if (id && inst.__openConv(id)) direct = true;
      // 主畫面的「好感度等級」小組件：網址帶 #aff=<聊天 id>，打開那段聊天，再打開「心情與好感」
      var m = /[#&]aff=([\w-]+)/.exec(location.hash || '');
      if (m) {
        try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* 留著也只會再開一次 */ }
        if (inst.__openConv(m[1])) { direct = true; inst.setState({ side: true, hint: false, calSel: null, prof: false }); }
      }
    }

    // ---------- 一起聽：聊天裡的聽歌條＝真的在放的那首（外殼播放器的狀態），不再拿設計稿的示意歌、假進度假裝在播 ----------
    // 誰在一起聽存在 localStorage「warmth.listen」，音樂頁（os/Music.dc.html，os/adapters.js 的「音樂 · 一起聽的對象」）讀同一筆，
    // 兩個畫面都開著時用 storage 事件同步。離開音樂頁後歌由外殼接著播（host.music）：在放就顯示那首、播放鍵直接暫停／繼續；
    // 沒在放歌就寫「還沒選歌」，播放鍵＝打開音樂挑一首。
    var HM = W.host && W.host.music, npSig = '';
    function npSet(force) {
      if (!inst.SONGS) return;
      var st = HM ? HM.state : null, so = st && st.song && st.song.name ? st.song : null;
      var at = st ? Number(st.at) || 0 : 0, playing = !!(so && st.playing);
      inst.SONGS.np = so ? { t: so.name, a: so.artist || '網易雲音樂', c: ['#2A3266', '#8C6FD8'] } : { t: '還沒選歌', a: '按播放鍵去音樂挑一首', c: ['#3A3F5C', '#8C8FB0'] };
      if (inst.SDUR) inst.SDUR.np = so && st.duration > 1 ? st.duration : so ? 240 : 1;
      var sig = (so ? so.name + '|' + so.artist : '') + '|' + playing, s = inst.state;
      var exp = s.tplay ? (Date.now() - (s.tT0 || Date.now())) / 1000 : (s.tPos || 0);
      if (!force && sig === npSig && Math.abs(exp - at) < 3) return;
      npSig = sig;
      if (s.together) inst.setState({ tsong: 'np', tplay: playing, tT0: Date.now() - at * 1000, tPos: at, tnow: Date.now() });
    }
    function listenSync() {
      var v = null;
      try { v = JSON.parse(localStorage.getItem('warmth.listen') || 'null'); } catch (e) { v = null; }
      if (v && v.who && inst.CH[v.who] && Date.now() - (v.at || 0) < 45 * 60000) {
        if (inst.state.together !== v.who) inst.setState({ together: v.who, tsong: 'np' });
        npSet(true);
      } else if (!v && inst.state.together) inst.setState({ together: null });
    }
    npSet(true);
    var origInvite = inst.invite;
    // 一起聽的邀請：
    //   ① 沒在放歌 → 不送「還沒選歌」的邀請，先引導去音樂挑一首網易雲能播的歌（sessionStorage「warmth.listen.ask」記住要邀誰），
    //      在音樂頁按「回聊天室邀請」才回來真的送出（「warmth.listen.go」），好感紀錄寫的就是那首歌的真名字。
    //   ② TA 答應的那句：不用設計稿（沈硯）的固定台詞。有設定 AI 就照 TA 的人設產生一句短回覆；沒有 AI／太久沒回就用不帶名字的通用句。
    var YES = ['好啊，我也戴上耳機了。', '好，一起聽。', '嗯，我在聽了。', '好，我這邊也按下播放了。'];
    var aiOn = null;
    function hasAI() {
      if (!aiOn) aiOn = W.api('/api/providers').then(function (p) { return !!(p && p.active && p.active.provider && p.active.provider !== 'mock'); }, function () { return false; });
      return aiOn;
    }
    function persona(ch) {
      var d = (ch && ch.data) || {}, o = {};
      ['personality', 'persona', 'speech', 'speechStyle', 'tone', 'occupation', 'tagline', 'signature', 'description', 'background'].forEach(function (f) { if (d[f]) o[f] = typeof d[f] === 'string' ? d[f].slice(0, 300) : d[f]; });
      if (ch && ch.description) o.description = String(ch.description).slice(0, 300);
      return JSON.stringify(o).slice(0, 1500);
    }
    function yesLine(k, so) {
      var fall = YES[Math.floor(Math.random() * YES.length)], ch = charOf[k];
      if (!ch) return Promise.resolve(fall);
      var late = new Promise(function (res) { setTimeout(function () { res(''); }, 6000); });
      var job = hasAI().then(function (ok) {
        if (!ok) return '';
        return W.api('/api/ai/design', { body: {
          system: '你在扮演聊天 App 裡的角色「' + String(ch.name).slice(0, 40) + '」。照角色設定的性格與說話方式，用繁體中文回一句很短的話（30 字內），表示答應和對方一起聽歌。只輸出那句話本身，不要引號、不要旁白、不要動作描寫，不要寫親密或露骨的內容。',
          prompt: '角色設定：' + persona(ch) + '\n對方邀請你一起聽〈' + String(so.name).slice(0, 60) + '〉' + (so.artist ? '（' + String(so.artist).slice(0, 40) + '）' : '') + '。回一句答應的話。',
          maxTokens: 120 } }).then(function (r) {
          var t = String((r && r.text) || '').trim().split('\n')[0].replace(/^["「『“]+|["」』”]+$/g, '').trim();
          return t && t.length <= 60 ? t : '';
        }, function () { return ''; });
      });
      return Promise.race([job, late]).then(function (t) { return t || fall; });
    }
    function askSong(k) {
      var C = inst.CH[k] || {}, conv = convOf[k], nm = C.name || 'TA';
      var old = document.getElementById('wos-lsask'); if (old) old.remove();
      var box = document.createElement('div');
      box.id = 'wos-lsask'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', '先選一首歌');
      box.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;align-items:flex-end;justify-content:center;background:rgba(3,5,16,.55)';
      box.innerHTML = '<div style="width:100%;max-width:420px;margin:0 10px 18px;padding:20px 18px 16px;border-radius:24px;background:#151A3C;color:#EEF2FF;box-shadow:0 20px 50px -20px rgba(0,0,0,.8),inset 0 0 0 1px rgba(200,215,255,.14);font-size:14px;line-height:22px">' +
        '<b style="display:block;font-size:16px;margin-bottom:6px">先選一首歌</b>' +
        '<span style="display:block;color:#AEBCDC">現在沒有在放歌。去音樂搜一首網易雲能播的歌（或從你的歌單挑一首）按下播放，再按「回聊天室邀請」，就會把那首歌送給 ' + String(nm).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }) + '。</span>' +
        '<div style="display:flex;gap:8px;margin-top:14px"><button type="button" data-a="no" style="flex:1;height:44px;border-radius:22px;background:rgba(255,255,255,.08);color:#EEF2FF;font-weight:700">取消</button>' +
        '<button type="button" data-a="go" style="flex:2;height:44px;border-radius:22px;background:linear-gradient(110deg,#8FB8FF,#B49CFF 55%,#FF9FCF);color:#0B0A24;font-weight:800">去音樂挑歌</button></div></div>';
      box.addEventListener('click', function (e) {
        var a = e.target && e.target.closest ? e.target.closest('[data-a]') : null;
        if (e.target === box || (a && a.getAttribute('data-a') === 'no')) { box.remove(); return; }
        if (a && a.getAttribute('data-a') === 'go') {
          try { sessionStorage.setItem('warmth.listen.ask', JSON.stringify({ who: k, name: nm, conv: conv ? conv.id : '', at: Date.now() })); } catch (er) { /* 略過 */ }
          box.remove(); W.go('Music.dc.html');
        }
      });
      document.body.appendChild(box);
      var b = box.querySelector('[data-a="go"]'); if (b) b.focus();
    }
    if (typeof origInvite === 'function') inst.invite = function (who) {
      var k = who || inst.state.who, P = inst.PICK, keep = P && P[k], self = this, args = arguments;
      if (inst.state.together === k) return origInvite.apply(inst, args);
      var st = HM ? HM.state : null, so = st && st.song && st.song.name ? st.song : null;
      if (!so) { inst.setState({ sheet: '', prof: false }); askSong(k); return; }
      var C = inst.CH[k];
      inst.setState({ sheet: '', prof: false });
      if (inst.flash) inst.flash('正在邀請 ' + ((C && C.name) || 'TA') + ' 一起聽〈' + so.name + '〉');
      return yesLine(k, so).then(function (line) {
        var keepYes = C ? C.yes : null;
        if (C) C.yes = line;
        npSet(true);
        if (P) P[k] = ['np', 'np', 'np'];   // 邀請卡片上的歌＝現在真的在放的
        try { return origInvite.apply(self, args); } finally { if (P) P[k] = keep; if (C) C.yes = keepYes; setTimeout(function () { npSet(true); }, 2800); }
      });
    };
    // 從音樂頁挑好歌回來：打開那段聊天後送出邀請
    function listenGo() {
      var g = null;
      try { g = JSON.parse(sessionStorage.getItem('warmth.listen.go') || 'null'); sessionStorage.removeItem('warmth.listen.go'); } catch (e) { g = null; }
      if (!g || !g.who || !inst.CH[g.who] || Date.now() - (g.at || 0) > 10 * 60000) return;
      setTimeout(function () { npSet(true); inst.invite(g.who); }, 900);
    }
    inst.lbToggle = function () {
      var st = HM && HM.state;
      if (st && st.song && HM.control && HM.control('toggle')) return;
      W.go('Music.dc.html');
    };
    if (HM && HM.on) W.bindHost(()=>HM.on(function () { npSet(false); }));
    window.addEventListener('storage', function (e) { if (e.key === 'warmth.listen') listenSync(); });

    // 一起聽的紀錄（外殼的 yw-listen-log.js）要知道聊天室的代號是哪個角色
    function listenMap() { try { var L = window.top.YWListenLog, o = {}; if (!L) return; Object.keys(charOf).forEach(function (k) { if (charOf[k] && charOf[k].id) o[k] = charOf[k].id; }); L.map(o); } catch (e) { /* 略過 */ } }
    // 第一次載入失敗：畫面上留一條說明原因＋「重試」（以前只跳一下 toast，錯過就只能整頁重開）
    function loadErr(e) {
      console.warn('[WOS] chat live data', e);
      var r = W.root(); if (!r) { W.toast('聊天資料載入失敗：' + (e && e.message ? e.message : '')); return; }
      var bar = document.getElementById('yw-loaderr');
      if (!bar) {
        bar = document.createElement('div'); bar.id = 'yw-loaderr'; bar.setAttribute('role', 'alert');
        bar.style.cssText = 'position:absolute;left:12px;right:12px;top:calc(env(safe-area-inset-top,0px) + 64px);z-index:40;display:flex;align-items:center;gap:10px;padding:10px 12px 10px 14px;border-radius:16px;background:rgba(40,30,44,.92);color:#FFE9EE;font-size:13px;line-height:18px;box-shadow:0 10px 30px -12px rgba(0,0,0,.5);transition:opacity .16s';
        r.appendChild(bar);
      }
      var why = !navigator.onLine ? '這台裝置現在沒有網路' : (e && e.message ? e.message : '不明原因');
      bar.innerHTML = '<span style="flex:1;min-width:0">聊天資料載入失敗：' + String(why).replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }) + '</span><button type="button" style="flex:none;height:32px;padding:0 14px;border-radius:16px;background:#FFE9EE;color:#3A2430;font-weight:700;font-size:13px">重試</button>';
      bar.querySelector('button').onclick = function () { bar.style.opacity = '.5'; startLoad(); };
    }
    function startLoad() {
      return load().then(function () {
        var bar = document.getElementById('yw-loaderr'); if (bar) bar.remove();
        listenMap(); openPending(); listenSync(); listenGo();
      }).catch(loadErr);
    }
    const initialLoad = startLoad();
    if (W.hold) W.hold(initialLoad);
  });

  // ============================================================
  // 聊天：微信風格（參考 LiquidUI 的單色玻璃）。設定 → 動效、靈動島與主畫面 可以關
  // ============================================================
  if (LIVE && W.page === 'Main') prepareChatStyle();
  function prepareChatStyle() {
    function enabled(value) {
      try { return (JSON.parse(value || '{}') || {}).wxui !== false; } catch (e) { return true; }
    }
    var on = true;
    try { on = enabled(localStorage.getItem('warmth.fx')); } catch (e) { /* 使用預設風格 */ }
    window.addEventListener('storage', function (e) {
      if (e.key === 'warmth.fx' && enabled(e.newValue) !== on) location.reload();
    });
    if (!on || document.getElementById('wx-css')) return;
    // 解析主畫面時就平行下載。相依腳本保留執行順序，介面本身等樣式就緒才掛上。
    var scripts = ['wx-themes.js', 'wx-liquid.js', 'wx-manage.js'].map(function (src) {
      return loadScript(src, true);
    });
    // 好友資料層先於收件匣掛載。缺少選用的好友模組時，仍可開啟本機角色聊天。
    var friendsReady = Promise.all(['link-api.js', 'friends.js'].map(function (src) {
      return loadScript(src, true);
    }));
    // 發現的「朋友圈」那一列：好友的新動態、讚與留言的未讀
    friendsReady.then(function () { return import(new URL('moments/badge.mjs', document.baseURI).href); }).catch(function () {});
    var styles = [['wx-css', 'wx.css'], ['wxl-css', 'wx-liquid.css']];
    function preload(src, type) {
      var link = document.createElement('link');
      link.rel = 'preload'; link.as = type; link.href = src;
      document.head.appendChild(link);
    }
    preload('wx.js', 'script');
    styles.forEach(function (pair) { preload(pair[1], 'style'); });
    W.adapt('Main', function () {
      // 沿用原本的樣式優先順序。資源失敗時保留可以操作的基礎介面。
      var css = styles.map(function (pair) {
        return new Promise(function (resolve) {
          var link = document.createElement('link');
          link.id = pair[0]; link.rel = 'stylesheet'; link.href = pair[1];
          link.onload = function () { resolve(true); };
          link.onerror = function () { resolve(false); };
          document.head.appendChild(link);
        });
      });
      var ready = Promise.all([Promise.all(scripts.concat(css)), friendsReady]).then(function ([ok]) {
        if (ok.every(Boolean)) return loadScript('wx.js');
      }).then(function () {
        return new Promise(function (resolve) { setTimeout(resolve, 0); });
      });
      if (W.hold) W.hold(ready);
    });
  }

  // ============================================================
  // 聊天室加強（chat-plus.js）：照片（看圖）、語音訊息播放、按住說話、紅包打開動畫與封面、轉帳、AI 的卡片
  // ============================================================
  function loadScript(src, ordered) {
    var have = document.querySelector('script[data-wos-src="' + src + '"]');
    if (have) return have.__p || Promise.resolve(true);
    var sc = document.createElement('script'); sc.src = src; sc.setAttribute('data-wos-src', src);
    // 動態 script 仍平行下載，指定有相依性的同組腳本依插入順序執行。
    if (ordered) sc.async = false;
    sc.__p = new Promise(function (res) { sc.onload = function () { res(true); }; sc.onerror = function () { res(false); }; });
    document.head.appendChild(sc);
    return sc.__p;
  }
  W.loadScript = loadScript;
  // 聊天自動捲動（chat-scroll.js）：送出跳到最新、停在最新就跟著回覆、看舊訊息時顯示「↓ N 則新訊息」；示範模式也要
  W.adapt('Main', function () { loadScript('chat-scroll.js'); loadScript('chat-reveal.js'); });
  // 話題中心（chat-topics.js）：輸入框旁的「話題」鍵；題庫 topics-data.js 第一次打開面板才載入。示範模式也要
  W.adapt('Main', function () { loadScript('chat-topics.js'); });
  // 舊的「角色庫」圓形入口（char-lib-ui.js，在「＋新角色」旁邊）2026-12 拿掉了：改成聊天底部「消息」右邊的「角色」分頁（上面的 W.hubTab）
  // 沒連上後端（示範／離線）時也要能長按收藏：chat-menu.js 需要伺服器，改載輕量版 chat-fav-lite.js
  W.adapt('Main', function () {
    if (LIVE || window.__ywFavLite) return;
    loadScript('favorites.js').then(function () { return loadScript('chat-fav-lite.js'); });
  });
  W.adapt('Main', function () {
    if (!LIVE || document.getElementById('xp-css')) return;
    var l = document.createElement('link'); l.id = 'xp-css'; l.rel = 'stylesheet'; l.href = 'chat-plus.css'; document.head.appendChild(l);
    var l2 = document.createElement('link'); l2.rel = 'stylesheet'; l2.href = 'chat-menu.css'; document.head.appendChild(l2);
    var l3 = document.createElement('link'); l3.rel = 'stylesheet'; l3.href = 'chat-err.css'; document.head.appendChild(l3);
    var l4 = document.createElement('link'); l4.rel = 'stylesheet'; l4.href = 'write-style.css'; document.head.appendChild(l4);   // 文風設定（write-style.js）
    var l5 = document.createElement('link'); l5.rel = 'stylesheet'; l5.href = 'chat-ops.css'; document.head.appendChild(l5);   // 聊天基本操作（chat-ops.js）
    var l6 = document.createElement('link'); l6.rel = 'stylesheet'; l6.href = 'chat-live.css'; document.head.appendChild(l6);   // 連發、思路、聯網搜索、動效、選項卡（chat-live.js）
    // AI 回覆沒送出的錯誤卡（chat-err.js）：不等後面那一長串，先載入
    loadScript('chat-err.js');
    // 同一個人的兩種形態（糖糖／超天醬）：換形態的按鈕、IDENTITY SWITCHING 動畫、每種形態自己的聊天室配色（chat-forms.js）
    var l13 = document.createElement('link'); l13.rel = 'stylesheet'; l13.href = 'chat-forms.css'; document.head.appendChild(l13);
    loadScript('chat-forms.js');
    // 《鬼滅之刃》角色的私聊換成「大正通信帖」：和紙、木框、印章、紋樣、場景、音效（chat-taisho.js）
    var l14 = document.createElement('link'); l14.rel = 'stylesheet'; l14.href = 'chat-taisho.css'; document.head.appendChild(l14);
    loadScript('chat-taisho.js');
    // 正式模式拿掉原型的假資料與死按鈕：快捷鈕、名字下面的「在線」、心情面板（chat-real.js）
    loadScript('chat-real.js');
    // 通話卡片與通話記錄（chat-call.js）：聊天裡的「通話 mm:ss」畫成卡片，點開看說了什麼、再打一次
    var l12 = document.createElement('link'); l12.rel = 'stylesheet'; l12.href = 'chat-call.css'; document.head.appendChild(l12);
    loadScript('chat-call.js');
    var l15 = document.createElement('link'); l15.rel = 'stylesheet'; l15.href = 'chat-gift.css'; document.head.appendChild(l15);   // 送禮物與禮物卡片（chat-gift.js；動畫點了才載）
    loadScript('chat-gift.js');
    loadScript('chat-live.js').then(function () { return loadScript('chat-memfile.js'); }).then(function () { return loadScript('chat-clip.js'); });
    var lmf = document.createElement('link'); lmf.rel = 'stylesheet'; lmf.href = 'chat-memfile.css'; document.head.appendChild(lmf);   // 記憶檔案的確認卡（chat-memfile.js）；TA 想拍影片的確認卡（chat-clip.js）共用這份樣式
    // 串門的區塊與「叫停」（chat-visit.js）、悄悄話（chat-whisper.js）
    var l7 = document.createElement('link'); l7.rel = 'stylesheet'; l7.href = 'chat-visit.css'; document.head.appendChild(l7);
    var l8 = document.createElement('link'); l8.rel = 'stylesheet'; l8.href = 'chat-more.css'; document.head.appendChild(l8); var lcf = document.createElement('link'); lcf.rel = 'stylesheet'; lcf.href = 'chat-files.css'; document.head.appendChild(lcf);   // 回覆版本、轉發的聊天記錄、用量（chat-more.js）
    loadScript('chat-visit.js');
    loadScript('chat-whisper.js');
    var l15 = document.createElement('link'); l15.rel = 'stylesheet'; l15.href = 'chat-pics.css'; document.head.appendChild(l15);   // 一次傳好幾張、疊成一疊、影片、從餘溫相簿挑（chat-pics.js）
    var l11 = document.createElement('link'); l11.rel = 'stylesheet'; l11.href = 'voice-skin.css'; document.head.appendChild(l11);   // 語音條樣式：六款皮膚、角色色系、自己調（voice-skin.js）
    var l10 = document.createElement('link'); l10.rel = 'stylesheet'; l10.href = 'chat-tidy.css'; document.head.appendChild(l10);   // 封檔線、內心獨白、補記、聊天日曆（chat-tidy.js）
    var l15 = document.createElement('link'); l15.rel = 'stylesheet'; l15.href = 'chat-channels.css'; document.head.appendChild(l15);   // 話題頻道（chat-channels.js）
    loadScript('wx-themes.js').then(function () {
      if (window.WXT && window.WXT.guard) window.WXT.guard(W);
      // 第一個長按就要能引用和多選，別串行等待十一次網路往返。
      return Promise.all([
        'bond.js','emoji-art.js','emoji.js','pinch-view.js',
        'chat-plus.js','chat-pics.js','stk-plus.js','char-plus.js','favorites.js','chat-ops.js','chat-menu.js'
      ].map(function (src) { return loadScript(src, true); }));
    }).then(function () { return loadScript('chat-more.js'); }).then(function () { return loadScript('chat-files.js'); }).then(function () { return loadScript('chat-docs.js'); }).then(function () { return loadScript('chat-tidy.js'); }).then(function () { return loadScript('chat-channels.js'); }).then(function () { return loadScript('voice-skin.js'); }).then(function () { return loadScript('write-style.js'); }).then(function () { return loadScript('chat-voice.js'); }).then(function () { return loadScript('vn.js'); }).then(function () { return loadScript('state-engine.js'); }).then(function () { if (window.WarmthState) window.WarmthState.watch(W); })
      // 請 TA 唱你選的歌（自己架的唱歌服務）：要在 chat-plus.js、chat-voice.js 之後接上（「歌」的卡片蓋過它們畫的泡泡）
      .then(function () { return loadScript('sing-client.js'); }).then(function () { return loadScript('chat-sing.js'); });
    var l9 = document.createElement('link'); l9.rel = 'stylesheet'; l9.href = 'chat-sing.css'; document.head.appendChild(l9);
  });

  // 螢幕感知（screen-chat.js）：加號面板「給 TA 看畫面」；畫面與傳送在外殼的 yw-screen.js（docs/app/screen-sense.md）
  W.adapt('Main', function () { if (LIVE) loadScript('screen-chat.js'); });
  W.adapt('Main', function () { if (LIVE) loadScript('chat-travel.js'); });   // 加號面板「位置」（行跡；os/chat-travel.js）

  // 朋友圈：聊天主題也有朋友圈的版本，跟著消息列表的主題一起換
  W.adapt('Moments', function () {
    if (!LIVE) return;
    loadScript('wx-themes.js').then(function (ok) { if (ok && window.WXT) { window.WXT.moments(W); if (window.WXT.guard) window.WXT.guard(W); } });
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
        each('button.av[aria-label^="查看 "]', function (b) { window.FrameWear.apply(b, b.classList.contains('mvx-real') ? null : whoOf(b.getAttribute('aria-label').slice(3)), {}); });   // mvx-real：真人好友，同名也不戴角色的頭像框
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
  // 相機、相簿的「發朋友圈」：打開發文框，照片已經放好；兔兔跳跳的分享另外帶一段文字（text，可以只有文字）
  W.adapt('Moments', function (inst) {
    if (!inst || typeof inst.openComp !== 'function') return;
    function take() {
      var v = null;
      try { v = JSON.parse(sessionStorage.getItem('warmth.moments.compose') || 'null'); } catch (e) { v = null; }
      var imgs = v && Array.isArray(v.imgs) ? v.imgs.filter(function (d) { return typeof d === 'string' && d; }) : [];
      var text = v && typeof v.text === 'string' ? v.text.slice(0, 2000) : '';
      if (!v || (!imgs.length && !text.trim()) || Date.now() - (v.t || 0) > 120000) return;
      try { sessionStorage.removeItem('warmth.moments.compose'); } catch (e) { /* 略過 */ }
      setTimeout(function () { try { var p = { imgs: imgs.slice(0, 9).map(function (d) { return { d: d }; }) }; if (text.trim()) p.text = text; if (v.game && typeof v.game === 'object') p.game = v.game; inst.openComp(p); } catch (e) { /* 略過 */ } }, 380);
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
  // 時鐘「永恆鐘盤」：一圈超出螢幕的大刻度盤從上方弧進畫面，中央是固定的光學玻璃指針，
  // 外圈讀小時、內圈讀分鐘；手指拖動刻度就能撥動時間（有慣性、會吸附到事件、放開後可彈回現在）。
  // 鬧鐘和收藏的聊天會標在刻度上，指針對到就浮出卡片；撥動時世界城市的時間一起跟著變。
  // 全部畫在模板原本的錶盤 SVG 裡（借它的位置，不改模板）；拿掉這段就還原成原本的錶盤。
  W.adapt('Clock', function (inst) {
    var doc = document;
    if (doc.getElementById('wos-clock-type')) return;
    var link = doc.createElement('link');
    link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,500&family=Noto+Serif+TC:wght@900&family=Noto+Serif+JP:wght@900&display=swap';
    doc.head.appendChild(link);
    var SERIF = '"Cormorant Garamond","Noto Serif TC","Songti TC",Georgia,serif';
    var MIN = '"Noto Serif TC","Noto Serif JP","Songti TC","Hiragino Mincho ProN","PMingLiU",serif';
    var st = doc.createElement('style');
    st.id = 'wos-clock-type';
    st.textContent =
      '.num.wos-bignum{font-family:' + SERIF + ';font-weight:500;letter-spacing:.02em;font-variant-numeric:lining-nums tabular-nums;' +
        'text-shadow:0 0 22px rgba(167,184,208,.26),0 1px 0 rgba(0,0,0,.28)}' +
      '.num.wos-hero{font-weight:400;letter-spacing:.03em;background:linear-gradient(180deg,#FFFFFF 20%,#C9D3F0 78%,#9AA9CF);' +
        '-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;text-shadow:none;filter:drop-shadow(0 0 16px rgba(154,169,207,.32))}' +
      '.num.wos-hero *{-webkit-text-fill-color:currentColor}' +
      '.kick{font-family:' + SERIF + ';font-style:italic;font-weight:500;letter-spacing:.34em!important;font-size:12.5px!important}' +
      '.wos-src{position:absolute!important;left:-9999px!important;opacity:0!important;pointer-events:none!important}' +
      '.wos-astro-wrap{width:390px!important;height:352px!important;flex:none!important;margin-top:-16px}' +
      '.wos-astro-wrap>span{display:none!important}' +
      'svg.wos-astro{display:block;overflow:hidden!important;touch-action:pan-y;cursor:grab;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}' +
      'svg.wos-astro>:not(.wos-dial){display:none}' +
      /* 六款主題：色票 */
      'svg.wos-astro{--c-ink:#ECF1F8;--c-line:#A7B8D0;--c-gold:#D1B991;--c-lav:#9694B5;--c-board:#202936;--c-hi:#F4F7FF;--c-d1:#FFFFFF;--c-d2:#C9D3F0;--c-d3:#9AA9CF;--c-say:#F4EBD9;--c-date:#9AA9CF;--c-away:#E9DCC0;--c-glow:#A7B8D0;--c-paper:transparent}' +
      'svg.wos-astro.th-clockwork{--c-ink:#F6E9CC;--c-line:#C9A26A;--c-gold:#EDBE6A;--c-lav:#8C6A3F;--c-board:#2A2118;--c-hi:#FFF6DC;--c-d1:#FFF6DC;--c-d2:#E6C88E;--c-d3:#B88A45;--c-say:#F6E9CC;--c-date:#C9A26A;--c-away:#FFD98A;--c-glow:#E0A850}' +
      'svg.wos-astro.th-yesterday{--c-ink:#3A3832;--c-line:#8C8577;--c-gold:#B5654A;--c-lav:#B9AE98;--c-board:#FFFDF8;--c-hi:#2A2925;--c-d1:#2A2925;--c-d2:#3A3832;--c-d3:#5A554B;--c-say:#3A3832;--c-date:#8C8577;--c-away:#B5654A;--c-glow:#FFF6E2;--c-paper:#F4EEE1}' +
      'svg.wos-astro.th-neon{--c-ink:#DDF8FF;--c-line:#56D6FF;--c-gold:#B48CFF;--c-lav:#6E7BFF;--c-board:#070B1A;--c-hi:#FFFFFF;--c-d1:#F2FDFF;--c-d2:#8DEBFF;--c-d3:#52A9FF;--c-say:#DDF8FF;--c-date:#56D6FF;--c-away:#B48CFF;--c-glow:#3D7BFF}' +
      'svg.wos-astro.th-ocean{--c-ink:#DDF5F2;--c-line:#74C9CB;--c-gold:#A8F0E0;--c-lav:#5F8FB5;--c-board:#0A2530;--c-hi:#F2FFFD;--c-d1:#F2FFFD;--c-d2:#9DE3DF;--c-d3:#5BB7C4;--c-say:#DDF5F2;--c-date:#74C9CB;--c-away:#A8F0E0;--c-glow:#2FA7B8}' +
      'svg.wos-astro.th-rose{--c-ink:#F5E4E1;--c-line:#BE8D92;--c-gold:#CBA56E;--c-lav:#8A3345;--c-board:#1A0E12;--c-hi:#FFF2EF;--c-d1:#FFF2EF;--c-d2:#EABBBE;--c-d3:#B8566A;--c-say:#F5E4E1;--c-date:#BE8D92;--c-away:#E7A6AE;--c-glow:#A63A52}' +
      /* 各主題自己的小裝飾 */
      '.wos-dial .ca-paper{fill:var(--c-paper,transparent)}' +
      '.wos-dial .ca-gears{opacity:.3;transition:opacity .5s}.th-clockwork .ca-gears{opacity:.85}.th-yesterday .ca-gears{opacity:.22}' +
      '.wos-dial .ca-scan,.wos-dial .ca-bub,.wos-dial .ca-rip{opacity:0;transition:opacity .5s;pointer-events:none}' +
      '.th-neon .ca-scan{opacity:1;animation:caScan 1.2s linear infinite}@keyframes caScan{to{transform:translateY(4px)}}' +
      '.th-neon .ca-dig{filter:drop-shadow(0 0 7px rgba(86,214,255,.7))}.th-neon .ca-hr{filter:drop-shadow(0 0 3px rgba(86,214,255,.6))}' +
      '.th-ocean .ca-bub{opacity:1}.wos-dial .ca-bub circle{fill:none;stroke:var(--c-gold,#A8F0E0);stroke-width:.8;transform-box:fill-box;animation:caBub 7s ease-in infinite}' +
      '@keyframes caBub{0%{transform:translateY(0) scale(.6);opacity:0}15%{opacity:.8}100%{transform:translateY(-190px) scale(1.5);opacity:0}}' +
      '.th-liquid .ca-rip,.th-ocean .ca-rip{opacity:1}.wos-dial .ca-rip ellipse{fill:none;stroke:var(--c-line,#A7B8D0);stroke-width:.7;transform-box:fill-box;transform-origin:center;animation:caRip 4.8s ease-out infinite}' +
      '@keyframes caRip{0%{transform:scale(.3);opacity:0}20%{opacity:.5}100%{transform:scale(1.5);opacity:0}}' +
      /* 立體時鐘開著：平面的刻度環、指針、主畫面、數字都收起來，只留下面的日期、提示和事件卡 */
      'svg.wos-astro.c3on .ca-rings,svg.wos-astro.c3on .ca-ptr,svg.wos-astro.c3on .ca-cp,svg.wos-astro.c3on .ca-say,svg.wos-astro.c3on .ca-dig,svg.wos-astro.c3on .ca-rip,svg.wos-astro.c3on .ca-scan,svg.wos-astro.c3on .ca-bub,svg.wos-astro.c3on .ca-paper,svg.wos-astro.c3on .ca-gears{display:none!important}' +
      'svg.wos-astro.c3on .ca-date{transform:none!important;font-family:inherit!important;font-size:12.5px!important}' +
      /* 各主題的主畫面：只有自己的主題顯示；懷錶打開時讓開 */
      '.wos-dial .ca-cp{display:none;pointer-events:none;transition:opacity .3s ease}.wos-dial.locket .ca-cp{opacity:0}' +
      '.th-liquid .ca-cp-liquid,.th-clockwork .ca-cp-clockwork,.th-yesterday .ca-cp-yesterday,.th-neon .ca-cp-neon,.th-ocean .ca-cp-ocean,.th-rose .ca-cp-rose{display:inline}' +
      '.th-clockwork .ca-dig,.th-clockwork .ca-say,.th-yesterday .ca-dig,.th-neon .ca-dig,.th-neon .ca-say{display:none}' +
      '.th-clockwork .ca-date{transform:translateY(-116px)}.th-clockwork .ca-tip{display:none}.th-yesterday .ca-date{transform:translateY(16px)}.th-yesterday .ca-say{transform:translateY(-10px)}' +
      '.th-neon .ca-date{font-family:ui-monospace,"SF Mono",Menlo,Consolas,monospace;fill:#8DEBFF;letter-spacing:.14em;font-size:10.5px}' +
      '.th-rose svg,.th-rose .ca-dig{filter:drop-shadow(0 1px 0 rgba(0,0,0,.6))}.th-rose{--c-d1:#FFF0CC!important;--c-d2:#E0BD7A!important;--c-d3:#A9824C!important}' +
      '.wos-dial .ca-iri{opacity:0;transition:opacity .4s}.th-liquid .ca-iri{opacity:.85}' +
      '.wos-dial .ca-blob{filter:blur(9px);transform-box:fill-box;transform-origin:center;animation:caBlob 8s ease-in-out infinite alternate}@keyframes caBlob{from{transform:translate(-14px,0) scale(1,1)}to{transform:translate(16px,-4px) scale(1.2,.78)}}' +
      '.wos-dial .ca-wave{animation:caWave 5s linear infinite}@keyframes caWave{to{transform:translateX(-80px)}}' +
      '.wos-dial .ca-bal{transform-box:fill-box;transform-origin:center;animation:caBal .9s ease-in-out infinite alternate}@keyframes caBal{from{transform:rotate(-44deg)}to{transform:rotate(44deg)}}' +
      '.wos-dial .ca-en{font-family:' + SERIF + ';font-weight:600;font-size:8px;fill:#2A2118;dominant-baseline:central}.wos-dial .ca-en.k{font-size:10.5px}' +
      '.wos-dial .ca-fd{font-family:"Helvetica Neue",Arial,"PingFang TC",sans-serif;font-weight:700;font-size:56px;fill:#F4EEE1;dominant-baseline:central;transform-box:fill-box;transform-origin:center}' +
      '.wos-dial .ca-fd.flip{animation:caFlip .36s ease-in-out}@keyframes caFlip{0%{transform:scaleY(1)}46%,54%{transform:scaleY(.02)}100%{transform:scaleY(1)}}' +
      '.wos-dial .ca-nd{font-family:ui-monospace,"SF Mono",Menlo,"Roboto Mono",Consolas,monospace;font-size:60px;font-weight:300;letter-spacing:3px}' +
      '.wos-dial .ca-nm{font-family:ui-monospace,"SF Mono",Menlo,Consolas,monospace;font-size:8px;fill:#56D6FF;letter-spacing:.18em}' +
      '.wos-dial .holo{animation:caHolo 4.2s steps(1) infinite}@keyframes caHolo{0%,90%,100%{transform:none;opacity:1}91%{transform:translateX(3px) skewX(-8deg);opacity:.8}93%{transform:translateX(-2px);opacity:.95}95%{transform:none;opacity:.65}97%{opacity:1}}' +
      '.wos-dial .ca-nbar{animation:caNbar 3.2s linear infinite}@keyframes caNbar{from{transform:translateY(0)}to{transform:translateY(108px)}}' +
      '.wos-dial .ca-ray{transform-box:fill-box;transform-origin:50% 0;animation:caRay 9s ease-in-out infinite alternate}@keyframes caRay{from{transform:skewX(-4deg);opacity:.4}to{transform:skewX(5deg);opacity:.85}}' +
      '.wos-dial .ca-jel{transform-box:fill-box;transform-origin:50% 0;animation:caJel 5.2s ease-in-out infinite alternate}@keyframes caJel{from{transform:scale(1,1)}to{transform:scale(1.05,.93)}}' +
      '.wos-dial .ca-ten{transform-box:fill-box;transform-origin:50% 0;animation:caTen 4.6s ease-in-out infinite alternate}@keyframes caTen{from{transform:skewX(-8deg)}to{transform:skewX(8deg)}}' +
      '.wos-dial .ca-shopb{cursor:pointer}' +
      /* 工坊 */
      '#wos-ck-shop{position:fixed;inset:0;z-index:2147482000;display:flex;align-items:flex-end;background:rgba(6,9,20,.5);animation:wosLkIn .25s ease both}' +
      '#wos-ck-shop .sh{width:100%;padding:10px 18px calc(env(safe-area-inset-bottom,0px) + 18px);border-radius:28px 28px 0 0;background:linear-gradient(180deg,rgba(32,41,54,.97),rgba(16,21,30,.98));box-shadow:inset 0 1px 0 rgba(236,241,248,.22),0 -20px 60px rgba(0,0,0,.5);animation:wosCkUp .38s cubic-bezier(.2,1,.3,1) both;color:#ECF1F8}' +
      '@keyframes wosCkUp{from{transform:translateY(40%);opacity:0}to{transform:none;opacity:1}}' +
      '#wos-ck-shop .grip{display:block;width:38px;height:4px;border-radius:2px;background:rgba(236,241,248,.25);margin:0 auto 14px}' +
      '#wos-ck-shop h3{margin:0 4px 14px;font-family:' + SERIF + ';font-weight:600;font-size:20px;letter-spacing:.12em}#wos-ck-shop h3 small{display:block;margin-top:3px;font-style:italic;font-weight:500;font-size:12px;letter-spacing:.3em;color:#A7B8D0}' +
      '#wos-ck-shop .gr{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}' +
      '#wos-ck-shop .gr button{display:flex;flex-direction:column;align-items:center;gap:6px;padding:14px 4px 12px;border:0;border-radius:18px;background:rgba(255,255,255,.04);box-shadow:inset 0 0 0 1px rgba(167,184,208,.16);color:#ECF1F8;cursor:pointer}' +
      '#wos-ck-shop .gr button.on{background:rgba(209,185,145,.1);box-shadow:inset 0 0 0 1.4px #D1B991}' +
      '#wos-ck-shop .sw{width:44px;height:44px;border-radius:50%;box-shadow:inset 0 0 0 1px rgba(255,255,255,.35),0 6px 14px -6px rgba(0,0,0,.6)}' +
      '#wos-ck-shop .gr b{font-size:13px;font-weight:600;letter-spacing:.06em}#wos-ck-shop .gr small{font-family:' + SERIF + ';font-size:9.5px;letter-spacing:.14em;color:#A7B8D0}' +
      '#wos-ck-shop .tg{display:flex;align-items:center;gap:12px;width:100%;margin-top:12px;padding:13px 14px;border:0;border-radius:18px;background:rgba(255,255,255,.04);box-shadow:inset 0 0 0 1px rgba(167,184,208,.16);color:#ECF1F8;text-align:left;cursor:pointer}' +
      '#wos-ck-shop .tg span{flex:1}#wos-ck-shop .tg b{display:block;font-size:14px;font-weight:600}#wos-ck-shop .tg small{display:block;margin-top:3px;font-size:11.5px;color:#A7B8D0;line-height:1.5}' +
      '#wos-ck-shop .tg i{flex:none;width:44px;height:26px;border-radius:13px;background:rgba(167,184,208,.25);position:relative;transition:background .2s}#wos-ck-shop .tg i::after{content:"";position:absolute;left:3px;top:3px;width:20px;height:20px;border-radius:50%;background:#ECF1F8;transition:transform .2s}' +
      '#wos-ck-shop .tg.on i{background:#D1B991}#wos-ck-shop .tg.on i::after{transform:translateX(18px)}' +
      '#wos-ck-shop .ok{display:block;width:100%;height:46px;margin-top:12px;border:0;border-radius:23px;background:#ECF1F8;color:#10151E;font-size:14px;font-weight:700;letter-spacing:.2em;cursor:pointer}' +
      '.wos-dial text{pointer-events:none;text-anchor:middle}' +
      '.wos-dial .ca-hr{font-family:' + SERIF + ';font-weight:600;font-size:19px;fill:var(--c-ink,#ECF1F8);font-variant-numeric:lining-nums;letter-spacing:.02em}' +
      '.wos-dial .ca-hr.n{fill:var(--c-line,#A7B8D0)}' +
      '.wos-dial .ca-mn{font-family:' + SERIF + ';font-weight:500;font-size:11px;fill:var(--c-line,#A7B8D0);fill-opacity:.85;font-variant-numeric:lining-nums}' +
      '.wos-dial .ca-say{font-family:' + MIN + ';font-weight:900;font-size:22px;fill:var(--c-say,#F4EBD9);letter-spacing:.08em}' +
      '.wos-dial .ca-say .ap{fill:var(--c-gold,#D1B991)}' +
      '.wos-dial .ca-dig{font-family:' + SERIF + ';font-weight:500;font-size:66px;fill:url(#caDigits);letter-spacing:.02em;font-variant-numeric:lining-nums tabular-nums;transition:fill .3s}' +
      '.wos-dial .ca-sec{font-size:21px;fill:var(--c-line,#A7B8D0);font-weight:500}' +
      '.wos-dial.away .ca-dig{fill:var(--c-away,#E9DCC0)}.wos-dial.away .ca-sec{display:none}' +
      '.wos-dial .ca-date{font-size:12.5px;fill:var(--c-date,#9AA9CF);letter-spacing:.06em;font-family:inherit}' +
      '.wos-dial .ca-sub{font-size:11.5px;fill:var(--c-line,#A7B8D0);fill-opacity:.5;letter-spacing:.14em;font-family:inherit;transition:fill .3s}' +
      '.wos-dial.away .ca-sub{fill:var(--c-gold,#D1B991);fill-opacity:1;letter-spacing:.05em}' +
      '.wos-dial .ca-tip{font-size:10.5px;fill:var(--c-line,#A7B8D0);fill-opacity:.5;letter-spacing:.14em;font-family:inherit}' +
      '.wos-dial .ca-fadeable{transition:opacity .24s ease}.wos-dial.carded .ca-fadeable{opacity:0}' +
      '.wos-dial .ca-card{opacity:0;transform:translateY(6px);transition:opacity .24s ease,transform .24s ease;pointer-events:none}' +
      '.wos-dial.carded .ca-card{opacity:1;transform:none;pointer-events:auto;cursor:pointer}' +
      '.wos-dial .ca-card .t1{font-size:10.5px;fill:var(--c-line,#A7B8D0);letter-spacing:.16em;text-anchor:start;font-family:inherit}' +
      '.wos-dial .ca-card .t2{font-family:' + SERIF + ';font-size:14.5px;fill:var(--c-ink,#ECF1F8);text-anchor:start;letter-spacing:.02em}' +
      '.wos-dial .ca-card .t3{font-family:' + SERIF + ';font-size:13px;fill:var(--c-gold,#D1B991);text-anchor:end;font-variant-numeric:lining-nums}' +
      '.wos-dial .ca-pill{opacity:0;pointer-events:none;transition:opacity .25s ease;cursor:pointer}.wos-dial.away .ca-pill{opacity:1;pointer-events:auto}' +
      '.wos-dial .ca-pill text{font-size:11px;fill:var(--c-ink,#ECF1F8);letter-spacing:.1em;font-family:inherit}' +
      '.wos-dial .ca-now{opacity:0;transition:opacity .3s}.wos-dial.away .ca-now{opacity:1}' +
      '.wos-dial .ca-say,.wos-dial .ca-dig{transition:opacity .3s ease,fill .3s}' +
      '.wos-dial.locket .ca-say,.wos-dial.locket .ca-dig,.wos-dial.locket .ca-date,.wos-dial.locket .ca-sub{opacity:0}' +
      /* 懷錶：外殼、錶冠、可掀的錶蓋（真的 3D 鉸鏈） */
      '.wos-pw{position:absolute;left:50%;top:' + (244 / 352 * 100).toFixed(3) + '%;width:0;height:0;pointer-events:none;perspective:820px;z-index:3;' +
        'transform:translateY(80px) scale(.185);transition:transform .62s cubic-bezier(.2,1.1,.3,1),opacity .3s ease}' +
      '.wos-pw.open{transform:translateX(12px)}.wos-pw.hide{opacity:0}' +
      '.wos-pw *{pointer-events:none}' +
      '.pw-spin,.pw-tilt{position:absolute;left:0;top:0;width:0;height:0;transform-style:preserve-3d}' +
      '.wos-pw:not(.open) .pw-spin{animation:wosPwSwing 3.2s ease-in-out infinite alternate;transform-origin:0 -150px}' +
      '.wos-pw.spin .pw-spin{animation:wosPwSpin .9s cubic-bezier(.2,.9,.3,1) both}' +
      '@keyframes wosPwSwing{from{transform:rotate(-7deg)}to{transform:rotate(7deg)}}' +
      '@keyframes wosPwSpin{from{transform:rotateY(-360deg)}to{transform:rotateY(0deg)}}' +
      '.pw-case{position:absolute;left:-110px;top:-110px;width:220px;height:220px;border-radius:50%;padding:6px;' +
        'background:conic-gradient(from 215deg,#F6E8C9,#B78F56,#FBF1DA,#A57E48,#F0DCB4,#C39B63,#FAEFD6,#B08650,#F6E8C9);' +
        'box-shadow:0 16px 34px -12px rgba(4,8,22,.8),inset 0 0 0 1px rgba(255,255,255,.55),inset 0 -2px 4px rgba(90,60,20,.4)}' +
      '.pw-face{display:block;width:208px;height:208px;border-radius:50%;box-shadow:inset 0 2px 6px rgba(90,70,40,.35)}' +
      '.pw-bow{position:absolute;left:-9px;top:-128px;width:18px;height:20px;border-radius:5px 5px 3px 3px;background:linear-gradient(90deg,#B78F56,#F6E8C9 45%,#C39B63);box-shadow:inset 0 0 0 .6px rgba(90,60,20,.5)}' +
      '.pw-bow::before{content:"";position:absolute;left:-10px;top:-30px;width:32px;height:32px;border-radius:50%;border:4px solid #D8B77C;box-shadow:inset 0 0 0 .8px #8E6E3C,0 0 0 .8px #8E6E3C}' +
      '.pw-hinge{position:absolute;left:-117px;top:-12px;width:9px;height:24px;border-radius:4px;background:linear-gradient(90deg,#A57E48,#F0DCB4,#B78F56);box-shadow:0 0 0 .6px rgba(90,60,20,.5)}' +
      '.pw-lid{position:absolute;left:-110px;top:-110px;width:220px;height:220px;transform-style:preserve-3d;transform-origin:0 50%;transform:translateZ(2px) rotateY(0deg);transition:transform .9s cubic-bezier(.3,.9,.25,1.05) .28s}' +
      '.wos-pw.open .pw-lid{transform:translateZ(2px) rotateY(-107deg)}' +
      '.wos-pw.closing .pw-lid{transition-delay:0s;transition-duration:.55s}' +
      '.wos-pw.closing{transition-delay:.42s}' +
      '.pw-out,.pw-in{position:absolute;inset:0;border-radius:50%;-webkit-backface-visibility:hidden;backface-visibility:hidden}' +
      '.pw-out{background:repeating-conic-gradient(from 0deg,rgba(120,84,30,.16) 0deg 1.5deg,rgba(255,250,235,.14) 1.5deg 3deg),radial-gradient(circle at 36% 28%,#FBF1DA,#D9BC86 46%,#A9824C 100%);' +
        'box-shadow:inset 0 0 0 1px rgba(255,255,255,.6),inset 0 0 0 7px rgba(170,130,70,.35),inset 0 0 0 8px rgba(255,250,235,.5),inset 0 -8px 18px rgba(90,60,20,.4);display:flex;align-items:center;justify-content:center}' +
      '.pw-out::before{content:"";position:absolute;inset:26px;border-radius:50%;box-shadow:0 0 0 1px rgba(120,84,30,.45),0 0 0 2.5px rgba(255,250,235,.35),inset 0 0 0 1px rgba(120,84,30,.3)}' +
      '.pw-out b{position:relative;width:70px;height:70px;background:radial-gradient(circle at 40% 34%,#FFF8E6,#C9A066);clip-path:polygon(50% 0,58% 40%,100% 50%,58% 60%,50% 100%,42% 60%,0 50%,42% 40%);filter:drop-shadow(0 1px 1px rgba(90,60,20,.6))}' +
      '.pw-in{transform:rotateY(180deg);background:radial-gradient(circle at 60% 30%,#FFFDF6,#EBDDBE 55%,#C9AE7A);box-shadow:inset 0 0 0 7px rgba(170,130,70,.4),inset 0 0 0 8px rgba(255,250,235,.6),inset 0 6px 16px rgba(90,60,20,.3);display:flex;align-items:center;justify-content:center}' +
      '.pw-in span{font-family:' + SERIF + ';font-style:italic;font-size:17px;line-height:1.35;letter-spacing:.08em;color:rgba(110,80,36,.75);text-align:center}' +
      '.wos-dial .ca-pol{filter:drop-shadow(0 1.6px 2.4px rgba(70,56,30,.3))}' +
      '.wos-dial .ca-hubt{font-family:' + SERIF + ';font-weight:600;font-size:13px;fill:#2A2F45;dominant-baseline:central;font-variant-numeric:lining-nums}' +
      '.wos-dial .ca-cap{font-family:"Iansui","Noto Sans TC",sans-serif;font-size:6.4px;fill:#8A7C66;dominant-baseline:central}' +
      '#wos-lk-view{position:fixed;inset:0;z-index:2147482000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:26px;background:rgba(6,9,20,.78);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);animation:wosLkIn .3s ease both}' +
      '#wos-lk-view .pol{background:#fff;padding:14px 14px 0;border-radius:6px;box-shadow:0 30px 70px -20px rgba(0,0,0,.8);transform:rotate(-2.2deg);animation:wosLkPol .5s cubic-bezier(.2,1.2,.3,1) both}' +
      '#wos-lk-view img{display:block;width:260px;height:260px;object-fit:cover;border-radius:2px;background:#F3ECDF}' +
      '#wos-lk-view .cap{height:54px;display:flex;align-items:center;justify-content:center;font-family:"Iansui","Noto Sans TC",sans-serif;font-size:19px;color:#6E6558;letter-spacing:.08em}' +
      '#wos-lk-view .bt{display:flex;gap:10px}' +
      '#wos-lk-view button{height:40px;padding:0 18px;border:0;border-radius:20px;background:rgba(255,255,255,.1);box-shadow:inset 0 0 0 1px rgba(236,241,248,.3);color:#ECF1F8;font-size:13px;letter-spacing:.12em;cursor:pointer}' +
      '@keyframes wosLkIn{from{opacity:0}to{opacity:1}}@keyframes wosLkPol{from{opacity:0;transform:translateY(30px) rotate(6deg) scale(.86)}to{opacity:1;transform:rotate(-2.2deg)}}' +
      '.wos-dial .ca-ptr{transition:transform .14s ease;transform-box:fill-box;transform-origin:50% 0}.wos-dial.grab .ca-ptr{transform:scale(1.04)}' +
      '.wos-dial .ca-glass{transition:fill-opacity .18s}.wos-dial.grab .ca-glass{fill-opacity:1.6}';
    doc.head.appendChild(st);

    function T(k, zh) { try { return window.WarmthI18n && window.WarmthI18n.t ? window.WarmthI18n.t(k, zh) : zh; } catch (e) { return zh; } }
    function lang() { var l = 'zh-Hant'; try { l = window.WarmthI18n ? window.WarmthI18n.lang() : (localStorage.getItem('warmth.lang') || 'zh-Hant'); } catch (e) { /* 略過 */ } return l; }
    var NS = 'http://www.w3.org/2000/svg', CX = 195, CY = 362, R0 = 330, R1 = 276, R2 = 252, R3 = 220, RAD = Math.PI / 180;
    function E(tag, at, parent) { var e = doc.createElementNS(NS, tag); for (var k in at || {}) e.setAttribute(k, at[k]); if (parent) parent.appendChild(e); return e; }
    function pt(r, a) { return (CX + r * Math.sin(a * RAD)).toFixed(2) + ' ' + (CY - r * Math.cos(a * RAD)).toFixed(2); }
    function pad(n) { return (n < 10 ? '0' : '') + n; }
    function gearPath(r, teeth) {
      var d = '', n = teeth * 4, ri = r * 0.86;
      for (var i = 0; i < n; i++) {
        var k = i % 4, rad = (k === 1 || k === 2) ? r : ri;
        var ang = (i + (k === 1 ? 0.22 : k === 3 ? 0.22 : -0.22 + (k === 0 ? 0.44 : 0))) / n * Math.PI * 2;
        d += (i ? 'L' : 'M') + (rad * Math.cos(ang)).toFixed(2) + ' ' + (rad * Math.sin(ang)).toFixed(2);
      }
      return d + 'Z';
    }
    function rot(el, deg) { el.setAttribute('transform', 'rotate(' + deg.toFixed(3) + ' ' + CX + ' ' + CY + ')'); }
    function rot2(el, deg) { el.setAttribute('transform', 'rotate(' + deg.toFixed(2) + ' 195 244)'); }

    var D = null, hero = null, dateEl = null, dateTail = '';
    function buildDial(svg) {
      if (svg.querySelector('.wos-dial')) return;
      svg.setAttribute('viewBox', '0 0 390 352'); svg.setAttribute('width', '390'); svg.setAttribute('height', '352');
      svg.classList.add('wos-astro');
      if (svg.parentElement) svg.parentElement.classList.add('wos-astro-wrap');
      var g = E('g', { 'class': 'wos-dial' }, svg), defs = E('defs', {}, g), i, a, p;
      var fg = E('radialGradient', { id: 'caFadeG', cx: CX, cy: 120, r: 262, gradientUnits: 'userSpaceOnUse' }, defs);
      E('stop', { offset: '.5', 'stop-color': '#fff', 'stop-opacity': 1 }, fg); E('stop', { offset: '.8', 'stop-color': '#fff', 'stop-opacity': .5 }, fg); E('stop', { offset: '1', 'stop-color': '#fff', 'stop-opacity': 0 }, fg);
      E('rect', { x: -40, y: -40, width: 470, height: 440, fill: 'url(#caFadeG)' }, E('mask', { id: 'caFade', maskUnits: 'userSpaceOnUse', x: -40, y: -40, width: 470, height: 440 }, defs));
      var dgr = E('linearGradient', { id: 'caDigits', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
      E('stop', { offset: '.1', 'stop-color': '#FFFFFF' }, dgr); E('stop', { offset: '.75', 'stop-color': '#C9D3F0' }, dgr); E('stop', { offset: '1', 'stop-color': '#9AA9CF' }, dgr);
      var gl = E('linearGradient', { id: 'caGlass', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
      E('stop', { offset: '0', 'stop-color': '#ECF1F8', 'stop-opacity': .26 }, gl); E('stop', { offset: '.55', 'stop-color': '#A7B8D0', 'stop-opacity': .1 }, gl); E('stop', { offset: '1', 'stop-color': '#ECF1F8', 'stop-opacity': .04 }, gl);
      var gw = E('radialGradient', { id: 'caGlow', cx: CX, cy: 150, r: 200, gradientUnits: 'userSpaceOnUse' }, defs);
      E('stop', { offset: '0', 'stop-color': '#A7B8D0', 'stop-opacity': .13 }, gw); E('stop', { offset: '1', 'stop-color': '#A7B8D0', 'stop-opacity': 0 }, gw);
      // 主題底：昨日時間的紙卡、時段光影、霓虹的掃描線、深海的氣泡、薔薇、液態的水波（各主題用 CSS 開關）
      E('rect', { x: 10, y: 4, width: 370, height: 344, rx: 28, 'class': 'ca-paper' }, g);
      var sg = E('linearGradient', { id: 'caSky', x1: 0, y1: 0, x2: 0, y2: 1 }, defs), sk0 = E('stop', { offset: '0', 'stop-color': '#121846', 'stop-opacity': 0 }, sg), sk1 = E('stop', { offset: '1', 'stop-color': '#121846', 'stop-opacity': 0 }, sg);
      var sm = E('radialGradient', { id: 'caSkyG', cx: CX, cy: 176, r: 200, gradientUnits: 'userSpaceOnUse' }, defs);   // 光只染中間，到鐘盤邊界前就淡掉，不露出方形的邊
      E('stop', { offset: '0', 'stop-color': '#fff', 'stop-opacity': 1 }, sm); E('stop', { offset: '.5', 'stop-color': '#fff', 'stop-opacity': .85 }, sm); E('stop', { offset: '.86', 'stop-color': '#fff', 'stop-opacity': 0 }, sm);
      E('rect', { x: 0, y: 0, width: 390, height: 352, fill: 'url(#caSkyG)' }, E('mask', { id: 'caSkyM', maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: 390, height: 352 }, defs));
      E('rect', { x: 0, y: 0, width: 390, height: 352, fill: 'url(#caSky)', mask: 'url(#caSkyM)' }, g);
      var sp = E('pattern', { id: 'caScan', width: 4, height: 4, patternUnits: 'userSpaceOnUse' }, defs); E('rect', { width: 4, height: 1, fill: '#56D6FF', 'fill-opacity': .13 }, sp);
      E('rect', { x: 0, y: -8, width: 390, height: 368, fill: 'url(#caScan)', 'class': 'ca-scan' }, g);
      var bub = E('g', { 'class': 'ca-bub' }, g);
      [[60, 330, 3, 0], [118, 344, 2, 2.2], [286, 336, 3.4, 1.1], [336, 346, 2.2, 3.4], [214, 348, 1.8, 4.3], [170, 340, 2.6, 5.2]].forEach(function (q) { E('circle', { cx: q[0], cy: q[1], r: q[2], style: 'animation-delay:' + q[3] + 's' }, bub); });
      var rip = E('g', { 'class': 'ca-rip' }, g); E('ellipse', { cx: CX, cy: 268, rx: 96, ry: 9 }, rip); E('ellipse', { cx: CX, cy: 268, rx: 96, ry: 9, style: 'animation-delay:2.4s' }, rip);
      E('rect', { x: 0, y: 0, width: 390, height: 352, fill: 'url(#caGlow)' }, g);
      // 底角的齒輪（跟著時間慢慢咬合）
      var gears = E('g', { 'class': 'ca-gears' }, g), GS = [];
      [[26, 356, 50, 22, 1, 0, '#A7B8D0'], [92, 372, 22, 10, -2.2, 9, '#D1B991'], [366, 354, 40, 18, -1.22, 4, '#A7B8D0'], [318, 378, 18, 8, 2.75, 0, '#9694B5']].forEach(function (q) {
        var wr = E('g', { transform: 'translate(' + q[0] + ' ' + q[1] + ')' }, gears), gg = E('g', {}, wr);
        E('path', { d: gearPath(q[2], q[3]), fill: 'none', stroke: q[6], 'stroke-width': .9, 'stroke-linejoin': 'round' }, gg);
        E('circle', { r: (q[2] * 0.62).toFixed(1), fill: 'none', stroke: q[6], 'stroke-width': .6 }, gg); E('circle', { r: (q[2] * 0.16).toFixed(1), fill: 'none', stroke: q[6], 'stroke-width': .8 }, gg);
        for (var k = 0; k < 3; k++) { var an = k * Math.PI / 3, x = q[2] * 0.62 * Math.cos(an), y = q[2] * 0.62 * Math.sin(an); E('line', { x1: (-x).toFixed(1), y1: (-y).toFixed(1), x2: x.toFixed(1), y2: y.toFixed(1), stroke: q[6], 'stroke-width': .6 }, gg); }
        GS.push({ el: gg, k: q[4], o: q[5] });
      });
      var rings = E('g', { mask: 'url(#caFade)', 'class': 'ca-rings' }, g);
      // 固定的細環
      [[R0, .9, .7], [R0 + 5, .5, .3], [R1, .6, .4], [R2, .6, .4], [R3, .8, .55]].forEach(function (c) { E('circle', { cx: CX, cy: CY, r: c[0], fill: 'none', stroke: '#A7B8D0', 'stroke-width': c[1], 'stroke-opacity': c[2] }, rings); });
      // 小時環（24 小時一圈）
      var gH = E('g', {}, rings);
      [[270, 360], [0, 90]].forEach(function (s) {
        E('path', { d: 'M' + pt(314, s[0]) + 'A314 314 0 0 1 ' + pt(314, s[1]) + 'L' + pt(R1, s[1]) + 'A' + R1 + ' ' + R1 + ' 0 0 0 ' + pt(R1, s[0]) + 'Z', fill: '#9694B5', 'fill-opacity': .075 }, gH);
      });
      var tA = '', tB = '', tC = '';
      for (i = 0; i < 144; i++) { a = i * 2.5; var len = i % 6 === 0 ? 16 : (i % 3 === 0 ? 10 : 5), seg = 'M' + pt(R0, a) + 'L' + pt(R0 - len, a); if (i % 6 === 0) tA += seg; else if (i % 3 === 0) tB += seg; else tC += seg; }
      E('path', { d: tA, stroke: '#ECF1F8', 'stroke-width': 1.3, fill: 'none', 'stroke-linecap': 'round' }, gH);
      E('path', { d: tB, stroke: '#A7B8D0', 'stroke-width': .9, fill: 'none' }, gH);
      E('path', { d: tC, stroke: '#A7B8D0', 'stroke-width': .6, 'stroke-opacity': .55, fill: 'none' }, gH);
      for (i = 0; i < 24; i++) { var tx = E('text', { x: CX, y: CY - 292, transform: 'rotate(' + i * 15 + ' ' + CX + ' ' + CY + ')', 'class': 'ca-hr' + (i >= 6 && i < 18 ? '' : ' n') }, gH); tx.textContent = pad(i); }
      // 正午的太陽、午夜的月亮（刻在小時環內側）
      var su = E('g', { transform: 'rotate(180 ' + CX + ' ' + CY + ') translate(' + (CX + 22) + ' ' + (CY - 299) + ')' }, gH);
      E('circle', { r: 3, fill: '#D1B991' }, su); for (i = 0; i < 8; i++) { a = i * 45 * RAD; E('line', { x1: (4.6 * Math.cos(a)).toFixed(1), y1: (4.6 * Math.sin(a)).toFixed(1), x2: (6.4 * Math.cos(a)).toFixed(1), y2: (6.4 * Math.sin(a)).toFixed(1), stroke: '#D1B991', 'stroke-width': .8, 'stroke-linecap': 'round' }, su); }
      E('path', { d: 'M3.2 -3.4A4.6 4.6 0 1 0 3.2 3.4A3.6 3.6 0 1 1 3.2 -3.4Z', fill: '#ECF1F8', transform: 'translate(' + (CX + 22) + ' ' + (CY - 299) + ')' }, gH);
      var gEv = E('g', {}, rings);
      // 分鐘環（一小時一圈）
      var gM = E('g', {}, rings), mA = '', mB = '';
      for (i = 0; i < 60; i++) { a = i * 6; var s2 = 'M' + pt(R2, a) + 'L' + pt(R2 - (i % 5 ? 4 : 8), a); if (i % 5) mB += s2; else mA += s2; }
      E('path', { d: mA, stroke: '#ECF1F8', 'stroke-width': 1, fill: 'none', 'stroke-opacity': .9 }, gM);
      E('path', { d: mB, stroke: '#A7B8D0', 'stroke-width': .6, fill: 'none', 'stroke-opacity': .6 }, gM);
      for (i = 0; i < 12; i++) { var tm = E('text', { x: CX, y: CY - 230, transform: 'rotate(' + i * 30 + ' ' + CX + ' ' + CY + ')', 'class': 'ca-mn' }, gM); tm.textContent = pad(i * 5); }
      // ── 各主題自己的主畫面（結構不一樣，不只是換色）──
      function grad(id, kind, at, stops) { var q = E(kind, Object.assign({ id: id }, at), defs); stops.forEach(function (sx) { E('stop', { offset: sx[0], 'stop-color': sx[1], 'stop-opacity': sx[2] == null ? 1 : sx[2] }, q); }); }
      function mkGear(parent, x, y, r, teeth, col, k, o) {
        var wr = E('g', { transform: 'translate(' + x + ' ' + y + ')' }, parent), gg = E('g', {}, wr);
        E('path', { d: gearPath(r, teeth), fill: col, 'fill-opacity': .16, stroke: col, 'stroke-width': 1.3, 'stroke-linejoin': 'round' }, gg);
        E('circle', { r: (r * 0.62).toFixed(1), fill: 'none', stroke: col, 'stroke-width': .9 }, gg); E('circle', { r: (r * 0.18).toFixed(1), fill: col, 'fill-opacity': .5, stroke: col, 'stroke-width': .8 }, gg);
        for (var n = 0; n < 3; n++) { var an = n * Math.PI / 3, x1 = r * 0.62 * Math.cos(an), y1 = r * 0.62 * Math.sin(an); E('line', { x1: (-x1).toFixed(1), y1: (-y1).toFixed(1), x2: x1.toFixed(1), y2: y1.toFixed(1), stroke: col, 'stroke-width': 1 }, gg); }
        GS.push({ el: gg, k: k, o: o });
      }
      // 液態時序：虹彩的流體光斑和一道起伏的水面
      grad('caIri', 'linearGradient', { x1: 0, y1: 0, x2: 1, y2: 1 }, [['0', '#FFC2E4'], ['.5', '#BFE6FF'], ['1', '#D6C4FF']]);
      var lq = E('g', { 'class': 'ca-cp ca-cp-liquid' }, g);
      E('ellipse', { cx: 150, cy: 236, rx: 86, ry: 40, fill: 'url(#caIri)', 'fill-opacity': .2, 'class': 'ca-blob' }, lq);
      E('ellipse', { cx: 250, cy: 244, rx: 70, ry: 34, fill: 'url(#caIri)', 'fill-opacity': .16, 'class': 'ca-blob', style: 'animation-delay:-4s' }, lq);
      var wv = 'M-80 0'; for (i = 0; i < 16; i++) wv += 'q20 ' + (i % 2 ? 7 : -7) + ' 40 0';
      // 動畫用的 CSS transform 會蓋掉元素自己的 transform 屬性，所以位移放在外層
      E('path', { d: wv, fill: 'none', stroke: 'url(#caIri)', 'stroke-width': 1.2, 'stroke-opacity': .8, 'class': 'ca-wave' }, E('g', { transform: 'translate(0 272)' }, lq));
      E('path', { d: wv, fill: 'none', stroke: '#ECF1F8', 'stroke-width': .6, 'stroke-opacity': .4, 'class': 'ca-wave', style: 'animation-duration:7.5s' }, E('g', { transform: 'translate(-20 279)' }, lq));
      // 古董機芯：裸露的黃銅輪系、擺輪、琺瑯面盤配藍鋼指針
      grad('caBrass', 'linearGradient', { x1: 0, y1: 0, x2: 1, y2: 1 }, [['0', '#F8E6B8'], ['.3', '#B88A45'], ['.55', '#F3DCA4'], ['.8', '#8E6E3C'], ['1', '#E9CD92']]);
      grad('caEnamel', 'radialGradient', { cx: '.4', cy: '.32', r: '.8' }, [['0', '#FFFEF9'], ['.6', '#F4EDDD'], ['1', '#D9CDB4']]);
      var cw = E('g', { 'class': 'ca-cp ca-cp-clockwork' }, g), ex = 195, ey = 232;
      mkGear(cw, 118, 250, 50, 26, '#C9A26A', 1.4, 0); mkGear(cw, 274, 240, 42, 22, '#E3B565', -1.655, 5); mkGear(cw, 196, 304, 24, 12, '#B88A45', 3.03, 0); mkGear(cw, 316, 300, 17, 9, '#C9A26A', 4.04, 10); mkGear(cw, 70, 318, 20, 10, '#E3B565', -3.64, 3);
      var bal = E('g', { transform: 'translate(84 190)' }, cw), bw = E('g', { 'class': 'ca-bal' }, bal);
      E('circle', { r: 17, fill: 'none', stroke: '#E3B565', 'stroke-width': 2.2 }, bw); E('path', { d: 'M-17 0H17M0-17V17', stroke: '#E3B565', 'stroke-width': 1.1 }, bw);
      E('path', { d: 'M0 0c3 0 4 3 2 5c-3 3-8 0-7-5c1-6 9-8 13-3', fill: 'none', stroke: '#F6E9CC', 'stroke-width': .6 }, bw); E('circle', { r: 2.6, fill: '#B5654A' }, bw);
      E('circle', { cx: ex, cy: ey, r: 60.5, fill: '#5E4520' }, cw); E('circle', { cx: ex, cy: ey, r: 59, fill: 'url(#caBrass)' }, cw);
      E('circle', { cx: ex, cy: ey, r: 52.5, fill: 'url(#caEnamel)', stroke: '#8E6E3C', 'stroke-width': .7 }, cw);
      var ek = '';
      for (i = 0; i < 60; i++) { a = i * 6 * RAD; var e0 = i % 5 ? 48 : 45.5; ek += 'M' + (ex + e0 * Math.sin(a)).toFixed(2) + ' ' + (ey - e0 * Math.cos(a)).toFixed(2) + 'L' + (ex + 50 * Math.sin(a)).toFixed(2) + ' ' + (ey - 50 * Math.cos(a)).toFixed(2); }
      E('path', { d: ek, stroke: '#2A2118', 'stroke-width': .7, fill: 'none' }, cw);
      ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach(function (rm, n) { var ra = n * 30 * RAD, et = E('text', { x: (ex + 37.5 * Math.sin(ra)).toFixed(2), y: (ey - 37.5 * Math.cos(ra)).toFixed(2), 'class': 'ca-en' + (n % 3 ? '' : ' k') }, cw); et.textContent = rm; });
      E('circle', { cx: ex, cy: ey + 21, r: 10.5, fill: 'none', stroke: '#8E6E3C', 'stroke-width': .6 }, cw);
      var cwS = E('line', { x1: ex, y1: ey + 23, x2: ex, y2: ey + 12.5, stroke: '#B5654A', 'stroke-width': .9, 'stroke-linecap': 'round' }, cw);
      var cwH = E('path', { d: 'M' + ex + ' ' + (ey + 7) + 'L' + (ex - 3) + ' ' + ey + 'L' + ex + ' ' + (ey - 27) + 'L' + (ex + 3) + ' ' + ey + 'Z', fill: '#24356E', stroke: '#101A3C', 'stroke-width': .4 }, cw);
      var cwM = E('path', { d: 'M' + ex + ' ' + (ey + 9) + 'L' + (ex - 2.1) + ' ' + ey + 'L' + ex + ' ' + (ey - 42) + 'L' + (ex + 2.1) + ' ' + ey + 'Z', fill: '#24356E', stroke: '#101A3C', 'stroke-width': .4 }, cw);
      E('circle', { cx: ex, cy: ey, r: 3.4, fill: 'url(#caBrass)', stroke: '#5E4520', 'stroke-width': .5 }, cw);
      // 昨日時間：奶油色外殼上的翻頁數字
      grad('caFlapG', 'linearGradient', { x1: 0, y1: 0, x2: 0, y2: 1 }, [['0', '#45423D'], ['.5', '#2C2A27'], ['.5', '#242220'], ['1', '#35322E']]);
      var yd = E('g', { 'class': 'ca-cp ca-cp-yesterday' }, g), YD = [];
      E('rect', { x: 17, y: 11, width: 356, height: 330, rx: 23, fill: 'none', stroke: '#B9AE98', 'stroke-width': .9 }, yd);
      E('rect', { x: 22, y: 16, width: 346, height: 320, rx: 19, fill: 'none', stroke: '#B9AE98', 'stroke-width': .5, 'stroke-dasharray': '1 3.4', 'stroke-linecap': 'round' }, yd);
      E('rect', { x: 62, y: 190, width: 266, height: 92, rx: 12, fill: '#E7DFCE', stroke: '#C9BEA6', 'stroke-width': .8 }, yd);
      [102, 160, 230, 288].forEach(function (fx) {
        var fc = E('g', { transform: 'translate(' + fx + ' 236)' }, yd);
        E('rect', { x: -26, y: -38, width: 52, height: 76, rx: 7, fill: 'url(#caFlapG)', stroke: '#171614', 'stroke-width': .8 }, fc);
        var ft = E('text', { x: 0, y: 2, 'class': 'ca-fd' }, fc);
        E('line', { x1: -26, y1: 0, x2: 26, y2: 0, stroke: '#0F0E0D', 'stroke-width': 1.6 }, fc); E('line', { x1: -26, y1: 1.2, x2: 26, y2: 1.2, stroke: '#5A564F', 'stroke-width': .5 }, fc);
        E('rect', { x: -28.5, y: -5, width: 3.4, height: 10, rx: 1.2, fill: '#8C8577' }, fc); E('rect', { x: 25.1, y: -5, width: 3.4, height: 10, rx: 1.2, fill: '#8C8577' }, fc);
        YD.push(ft);
      });
      E('circle', { cx: 195, cy: 224, r: 3.2, fill: '#2C2A27' }, yd); E('circle', { cx: 195, cy: 248, r: 3.2, fill: '#2C2A27' }, yd);
      // 霓虹時域：藍黑面板、全息數字、掃描光
      grad('caNbarG', 'linearGradient', { x1: 0, y1: 0, x2: 0, y2: 1 }, [['0', '#56D6FF', 0], ['.5', '#9EF0FF', .22], ['1', '#56D6FF', 0]]);
      var ne = E('g', { 'class': 'ca-cp ca-cp-neon' }, g), NE = [], grid = '';
      for (i = -5; i <= 5; i++) grid += 'M195 298L' + (195 + i * 62) + ' 352';
      [306, 316, 330, 348].forEach(function (gy) { grid += 'M0 ' + gy + 'H390'; });
      E('path', { d: grid, stroke: '#6E7BFF', 'stroke-width': .7, 'stroke-opacity': .45, fill: 'none' }, ne);
      E('rect', { x: 20, y: 166, width: 350, height: 130, rx: 12, fill: '#050916', 'fill-opacity': .84, stroke: '#56D6FF', 'stroke-opacity': .45, 'stroke-width': .8 }, ne);
      E('path', { d: 'M20 186V178a12 12 0 0 1 12-12h10M348 166h10a12 12 0 0 1 12 12v8M370 276v8a12 12 0 0 1-12 12h-10M42 296h-10a12 12 0 0 1-12-12v-8', fill: 'none', stroke: '#C8F8FF', 'stroke-width': 1.8, 'stroke-linecap': 'round' }, ne);
      var nt1 = E('text', { x: 34, y: 185, 'class': 'ca-nm', style: 'text-anchor:start' }, ne); nt1.textContent = 'SYS.TIME';
      var nt2 = E('text', { x: 356, y: 185, 'class': 'ca-nm', style: 'text-anchor:end' }, ne); nt2.textContent = 'NEON // 2049';
      var holo = E('g', { 'class': 'holo' }, ne);
      [['#FF5BD0', -2, .6, 0], ['#5B7CFF', 2, .6, 0], ['#C8F8FF', 0, 1, 1]].forEach(function (q) {
        var tn = E('text', { x: 195 + q[1], y: 250, 'class': 'ca-nd', fill: q[0], 'fill-opacity': q[3] ? .2 : q[2], stroke: q[3] ? q[0] : 'none', 'stroke-width': q[3] ? 1 : 0, style: q[3] ? '' : 'mix-blend-mode:screen' }, holo); NE.push(tn);
      });
      E('rect', { x: 34, y: 262, width: 322, height: 2.4, rx: 1.2, fill: '#56D6FF', 'fill-opacity': .18 }, ne);
      var neBar = E('rect', { x: 34, y: 262, width: 0, height: 2.4, rx: 1.2, fill: '#9EF0FF' }, ne);
      E('rect', { x: 21, y: 167, width: 348, height: 20, fill: 'url(#caNbarG)', 'class': 'ca-nbar' }, ne);
      // 深海時鐘：從上面灑下來的光、一隻會呼吸的透明水母罩著時間
      grad('caRay', 'linearGradient', { x1: 0, y1: 0, x2: 0, y2: 1 }, [['0', '#A8F0E0', .2], ['1', '#A8F0E0', 0]]);
      grad('caJel', 'radialGradient', { cx: '.5', cy: '.2', r: '.9' }, [['0', '#F2FFFD', .34], ['.5', '#A8F0E0', .14], ['1', '#74C9CB', .05]]);
      var oc = E('g', { 'class': 'ca-cp ca-cp-ocean' }, g);
      [[96, 150, 40, 110], [178, 222, 150, 236], [250, 300, 300, 372]].forEach(function (q, n) { E('path', { d: 'M' + q[0] + ' 0H' + q[1] + 'L' + q[3] + ' 352H' + q[2] + 'Z', fill: 'url(#caRay)', 'class': 'ca-ray', style: 'animation-delay:-' + n * 3 + 's' }, oc); });
      var jel = E('g', { 'class': 'ca-jel' }, oc), sc = 'M96 262C96 132 294 132 294 262';
      for (i = 0; i < 7; i++) sc += 'Q' + (279.86 - i * 28.286).toFixed(1) + ' 277 ' + (265.71 - i * 28.286).toFixed(1) + ' 262';
      E('path', { d: sc + 'Z', fill: 'url(#caJel)', stroke: '#C9FBF2', 'stroke-width': 1, 'stroke-opacity': .8 }, jel);
      E('path', { d: 'M124 262C128 190 158 168 195 165M266 262C262 190 232 168 195 165M160 262C164 204 178 174 195 165M230 262C226 204 212 174 195 165', fill: 'none', stroke: '#C9FBF2', 'stroke-width': .5, 'stroke-opacity': .3 }, jel);
      E('path', { d: 'M116 226C122 186 150 170 176 166', fill: 'none', stroke: '#fff', 'stroke-width': 2.6, 'stroke-opacity': .3, 'stroke-linecap': 'round' }, jel);
      for (i = 0; i < 6; i++) { var tx0 = 110 + i * 34; E('path', { d: 'M' + tx0 + ' 270q-8 14 0 28t0 28t0 26', fill: 'none', stroke: '#A8F0E0', 'stroke-width': .8, 'stroke-opacity': .42, 'stroke-linecap': 'round', 'class': 'ca-ten', style: 'animation-delay:-' + (i * 0.8) + 's' }, oc); }
      // 薔薇夜宴：黑琺瑯牌、雕花金邊、暗紅薔薇
      grad('caEnB', 'linearGradient', { x1: 0, y1: 0, x2: .3, y2: 1 }, [['0', '#2A141B'], ['.35', '#0D0609'], ['1', '#1A0A10']]);
      grad('caGoldL', 'linearGradient', { x1: 0, y1: 0, x2: 1, y2: 1 }, [['0', '#F3DDA6'], ['.4', '#A9824C'], ['.7', '#EBCF94'], ['1', '#8E6E3C']]);
      var ro = E('g', { 'class': 'ca-cp ca-cp-rose' }, g), PL = function (ins, r) { var x0 = 50 + ins, x1 = 340 - ins, y0 = 164 + ins, y1 = 300 - ins; return 'M' + (x0 + r) + ' ' + y0 + 'H' + (x1 - r) + 'A' + r + ' ' + r + ' 0 0 0 ' + x1 + ' ' + (y0 + r) + 'V' + (y1 - r) + 'A' + r + ' ' + r + ' 0 0 0 ' + (x1 - r) + ' ' + y1 + 'H' + (x0 + r) + 'A' + r + ' ' + r + ' 0 0 0 ' + x0 + ' ' + (y1 - r) + 'V' + (y0 + r) + 'A' + r + ' ' + r + ' 0 0 0 ' + (x0 + r) + ' ' + y0 + 'Z'; };
      E('path', { d: PL(0, 18), fill: 'url(#caEnB)', stroke: 'url(#caGoldL)', 'stroke-width': 1.8 }, ro);
      E('path', { d: PL(6, 13), fill: 'none', stroke: '#CBA56E', 'stroke-width': .6, 'stroke-opacity': .8 }, ro);
      E('path', { d: 'M70 176C120 168 180 170 250 186', fill: 'none', stroke: '#fff', 'stroke-width': 9, 'stroke-opacity': .045, 'stroke-linecap': 'round' }, ro);
      var fil = 'M195 158c-8 0-10 6-18 6c-7 0-9-5-16-5c-6 0-8 4-8 4M195 158c8 0 10 6 18 6c7 0 9-5 16-5c6 0 8 4 8 4M191 158l4-5 4 5-4 5z';
      E('path', { d: fil, fill: 'none', stroke: 'url(#caGoldL)', 'stroke-width': 1.1, 'stroke-linecap': 'round' }, ro);
      E('path', { d: fil, transform: 'translate(0 464) scale(1 -1)', fill: 'none', stroke: 'url(#caGoldL)', 'stroke-width': 1.1, 'stroke-linecap': 'round' }, ro);
      function mkRose(x, y, r) {
        var rg = E('g', { transform: 'translate(' + x + ' ' + y + ')' }, ro), n2;
        E('path', { d: 'M' + (-r * .4) + ' ' + (r * .7) + 'q' + (-r * 1.2) + ' ' + (r * .1) + ' ' + (-r * 1.5) + ' ' + (r * .9) + 'q' + (r * 1.2) + ' ' + (r * .2) + ' ' + (r * 1.5) + ' ' + (-r * .9) + 'Z', fill: '#1B2A21', stroke: '#CBA56E', 'stroke-width': .5 }, rg);
        E('path', { d: 'M' + (r * .4) + ' ' + (r * .7) + 'q' + (r * 1.1) + ' ' + (r * .3) + ' ' + (r * 1.3) + ' ' + (r * 1.1) + 'q' + (-r * 1.1) + ' ' + 0 + ' ' + (-r * 1.3) + ' ' + (-r * 1.1) + 'Z', fill: '#1B2A21', stroke: '#CBA56E', 'stroke-width': .5 }, rg);
        for (n2 = 0; n2 < 5; n2++) { var pa = (n2 * 72 - 90) * RAD; E('circle', { cx: (r * .52 * Math.cos(pa)).toFixed(1), cy: (r * .52 * Math.sin(pa)).toFixed(1), r: (r * .62).toFixed(1), fill: '#5A1222', stroke: '#2E0810', 'stroke-width': .6 }, rg); }
        for (n2 = 0; n2 < 5; n2++) { var pb = (n2 * 72 - 54) * RAD; E('circle', { cx: (r * .3 * Math.cos(pb)).toFixed(1), cy: (r * .3 * Math.sin(pb)).toFixed(1), r: (r * .46).toFixed(1), fill: '#8A2037', stroke: '#3A0B16', 'stroke-width': .5 }, rg); }
        E('circle', { r: (r * .34).toFixed(1), fill: '#B4384F', stroke: '#4A0E1B', 'stroke-width': .5 }, rg);
        E('path', { d: 'M0 0c' + (r * .12) + ' 0 ' + (r * .16) + ' ' + (r * .12) + ' ' + (r * .08) + ' ' + (r * .2) + 'c' + (-r * .12) + ' ' + (r * .12) + ' ' + (-r * .32) + ' 0 ' + (-r * .28) + ' ' + (-r * .2), fill: 'none', stroke: '#E7A6AE', 'stroke-width': .6, 'stroke-linecap': 'round' }, rg);
      }
      mkRose(66, 296, 19); mkRose(326, 170, 15); mkRose(102, 310, 9); mkRose(300, 158, 8);
      // 中央固定的光學玻璃指針
      var ptr = E('g', { 'class': 'ca-ptr' }, g);
      E('rect', { x: CX - 13, y: 17, width: 26, height: 136, rx: 13, fill: 'none', stroke: 'url(#caIri)', 'stroke-width': 1.6, 'class': 'ca-iri' }, ptr);
      E('rect', { x: CX - 12, y: 18, width: 24, height: 134, rx: 12, fill: 'url(#caGlass)', stroke: '#ECF1F8', 'stroke-opacity': .42, 'stroke-width': .8, 'class': 'ca-glass' }, ptr);
      E('path', { d: 'M' + (CX - 8) + ' 30Q' + (CX - 9) + ' 80 ' + (CX - 8) + ' 138', fill: 'none', stroke: '#fff', 'stroke-opacity': .22, 'stroke-width': 1.4, 'stroke-linecap': 'round' }, ptr);
      E('line', { x1: CX, y1: 24, x2: CX, y2: 146, stroke: '#F4F7FF', 'stroke-width': 1.25, 'stroke-linecap': 'round', style: 'filter:drop-shadow(0 0 3px rgba(236,241,248,.9))' }, ptr);
      E('path', { d: 'M' + CX + ' 8l4 5.5-4 5.5-4-5.5z', fill: '#D1B991' }, ptr);
      E('circle', { cx: CX, cy: 158, r: 2.2, fill: 'none', stroke: '#D1B991', 'stroke-width': .9 }, ptr);
      // 中央讀數
      var say = E('text', { x: CX, y: 190, 'class': 'ca-say' }, g);
      var dig = E('text', { x: CX, y: 252, 'class': 'ca-dig' }, g), dMain = E('tspan', {}, dig), dSec = E('tspan', { 'class': 'ca-sec', dx: 6 }, dig);
      var date = E('text', { x: CX, y: 284, 'class': 'ca-date ca-fadeable' }, g);
      var sub = E('text', { x: CX, y: 310, 'class': 'ca-sub ca-fadeable' }, g), tip = E('text', { x: CX - 32, y: 328, 'class': 'ca-tip ca-fadeable', style: 'text-anchor:end' }, g), tip2 = E('text', { x: CX + 32, y: 328, 'class': 'ca-tip ca-fadeable', style: 'text-anchor:start' }, g);
      // ── 懷錶：掛在鐘盤中間的小懷錶，點一下放大、掀蓋；裡面是五格相片繞著一只會走的小錶 ──
      var cg = E('radialGradient', { id: 'caCream', cx: LX, cy: LY - 30, r: LR * 1.25, gradientUnits: 'userSpaceOnUse' }, defs);
      E('stop', { offset: '0', 'stop-color': '#FFFDF8' }, cg); E('stop', { offset: '.6', 'stop-color': '#F5EEE1' }, cg); E('stop', { offset: '1', 'stop-color': '#E4D8C4' }, cg);
      E('rect', { x: -17, y: -21, width: 34, height: 34, rx: 1.6 }, E('clipPath', { id: 'caPol' }, defs));
      var pw = doc.createElement('div'); pw.className = 'wos-pw';
      pw.innerHTML = '<div class="pw-spin"><div class="pw-tilt"><i class="pw-bow"></i><i class="pw-hinge"></i><div class="pw-case"></div>' +
        '<div class="pw-lid"><div class="pw-out"><b></b></div><div class="pw-in"><span>time,<br>kept warm</span></div></div></div></div>';
      svg.parentElement.appendChild(pw);
      var fsvg = E('svg', { viewBox: (LX - LR) + ' ' + (LY - LR) + ' ' + LR * 2 + ' ' + LR * 2, 'class': 'pw-face' });
      pw.querySelector('.pw-case').appendChild(fsvg);
      var lk = E('g', { 'class': 'wos-dial' }, fsvg);   // 沿用鐘盤的字體樣式
      E('circle', { cx: LX, cy: LY, r: LR, fill: 'url(#caCream)' }, lk);
      E('circle', { cx: LX, cy: LY, r: LR - 5.5, fill: 'none', stroke: '#BFA87C', 'stroke-opacity': .7, 'stroke-width': .7, 'stroke-dasharray': '1.2 4.2', 'stroke-linecap': 'round' }, lk);
      E('circle', { cx: LX, cy: LY, r: ORB, fill: 'none', stroke: '#CDBB98', 'stroke-opacity': .5, 'stroke-width': .5 }, lk);
      var wheel = E('g', {}, lk), slots = [];
      for (i = 0; i < 5; i++) slots.push(E('g', { 'class': 'ca-pol' }, wheel));
      // 中心的小錶：十二個刻點＋時針分針，跟著外圈撥到的時間走
      E('circle', { cx: LX, cy: LY, r: 24, fill: '#FFFDF8', stroke: '#C9A66B', 'stroke-width': 1.4 }, lk);
      E('circle', { cx: LX, cy: LY, r: 20.6, fill: 'none', stroke: '#E2D3B2', 'stroke-width': .5 }, lk);
      var hk = '';
      for (i = 0; i < 12; i++) { a = i * 30 * RAD; var q0 = i % 3 ? 18.2 : 16.4; hk += 'M' + (LX + q0 * Math.sin(a)).toFixed(2) + ' ' + (LY - q0 * Math.cos(a)).toFixed(2) + 'L' + (LX + 19.6 * Math.sin(a)).toFixed(2) + ' ' + (LY - 19.6 * Math.cos(a)).toFixed(2); }
      E('path', { d: hk, stroke: '#8E7B5A', 'stroke-width': .8, 'stroke-linecap': 'round', fill: 'none' }, lk);
      var hubH = E('path', { d: 'M' + LX + ' ' + (LY + 3) + 'L' + (LX - 1.3) + ' ' + LY + 'L' + LX + ' ' + (LY - 10.5) + 'L' + (LX + 1.3) + ' ' + LY + 'Z', fill: '#2A2F45' }, lk);
      var hubM = E('path', { d: 'M' + LX + ' ' + (LY + 4) + 'L' + (LX - .9) + ' ' + LY + 'L' + LX + ' ' + (LY - 16) + 'L' + (LX + .9) + ' ' + LY + 'Z', fill: '#2A2F45' }, lk);
      E('circle', { cx: LX, cy: LY, r: 1.7, fill: '#C9A66B' }, lk);
      var shopb = E('g', { 'class': 'ca-shopb', transform: 'translate(364 20)' }, g);   // 右上角：進時鐘設計工坊
      E('circle', { r: 13, fill: '#202936', 'fill-opacity': .7, stroke: '#A7B8D0', 'stroke-opacity': .4, 'stroke-width': .8 }, shopb);
      E('path', { d: 'M0-6.5l1.6 4.2 4.4.3-3.4 2.8 1.1 4.3L0 2.7l-3.7 2.4 1.1-4.3-3.4-2.8 4.4-.3z', fill: 'none', stroke: '#D1B991', 'stroke-width': 1, 'stroke-linejoin': 'round' }, shopb);
      var hit = E('rect', { x: 0, y: 0, width: 390, height: 352, fill: 'transparent' }, g);
      // 事件卡片
      var card = E('g', { 'class': 'ca-card' }, g);
      E('rect', { x: 36, y: 274, width: 318, height: 66, rx: 18, fill: '#202936', 'fill-opacity': .92, stroke: '#A7B8D0', 'stroke-opacity': .3, 'stroke-width': .8 }, card);
      E('path', { d: 'M54 274.4h60', stroke: '#D1B991', 'stroke-width': 1, 'stroke-opacity': .8 }, card);
      var cIcon = E('g', { transform: 'translate(62 307)' }, card);
      var c1 = E('text', { x: 86, y: 297, 'class': 't1' }, card), c2 = E('text', { x: 86, y: 319, 'class': 't2' }, card), c3 = E('text', { x: 338, y: 298, 'class': 't3' }, card);
      E('path', { d: 'M334 317l5 4-5 4', fill: 'none', stroke: '#A7B8D0', 'stroke-width': 1.1, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'class': 'ca-go' }, card);
      // 回到現在
      var pill = E('g', { 'class': 'ca-pill' }, g);
      E('rect', { x: 14, y: 6, width: 92, height: 26, rx: 13, fill: '#202936', 'fill-opacity': .9, stroke: '#D1B991', 'stroke-opacity': .55, 'stroke-width': .8 }, pill);
      E('path', { d: 'M27 19a5 5 0 1 0 1.6-3.7M27 12.6v3h3', fill: 'none', stroke: '#D1B991', 'stroke-width': 1.1, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, pill);
      var pillT = E('text', { x: 68, y: 23 }, pill);
      D = { svg: svg, g: g, gH: gH, gEv: gEv, gM: gM, gears: GS, say: say, dMain: dMain, dSec: dSec, date: date, sub: sub, hit: hit, card: card, cIcon: cIcon, c1: c1, c2: c2, c3: c3, pill: pill, pillT: pillT, tip: tip, tip2: tip2, marks: [], nowMark: null, slots: slots, hubH: hubH, hubM: hubM, pw: pw, tilt: pw.querySelector('.pw-tilt'), sky: [sk0, sk1], cwH: cwH, cwM: cwM, cwS: cwS, yd: YD, ne: NE, neBar: neBar };
      tokens(g);
      Array.prototype.forEach.call(gw.childNodes, function (x) { x.style.setProperty('stop-color', 'var(--c-glow,#A7B8D0)'); });
      Array.prototype.forEach.call(dgr.childNodes, function (x, n) { x.style.setProperty('stop-color', 'var(--c-d' + (n + 1) + ')'); });
      applyLook();
      for (i = 0; i < 5; i++) drawSlot(i);
      placeWheel(); if (LK.open) { g.classList.add('locket'); pw.classList.add('open'); }
      wire(D); lastKey = ''; evSig = '';
    }

    // ── 主題與時段光影：六款時鐘主題（色票＋各自的小裝飾），長按鐘盤或點右上角進工坊切換 ──
    var THEMES = [
      { id: 'liquid', zh: '液態時序', en: 'LIQUID TIME', sw: ['#A7B8D0', '#ECF1F8', '#10151E'] },
      { id: 'clockwork', zh: '古董機芯', en: 'CLOCKWORK', sw: ['#C9A26A', '#F6E9CC', '#2A2118'] },
      { id: 'yesterday', zh: '昨日時間', en: 'YESTERDAY', sw: ['#B5654A', '#3A3832', '#F4EEE1'] },
      { id: 'neon', zh: '霓虹時域', en: 'NEON TIME', sw: ['#56D6FF', '#B48CFF', '#070B1A'] },
      { id: 'ocean', zh: '深海時鐘', en: 'OCEAN TIME', sw: ['#74C9CB', '#A8F0E0', '#0A2530'] },
      { id: 'rose', zh: '薔薇夜宴', en: 'ROSE NOCTURNE', sw: ['#BE8D92', '#CBA56E', '#1A0E12'] }
    ];
    var LOOK = { theme: 'liquid', scene: true, d3: true }, LKEY = 'warmth.clock.look.v1', C3 = window.WarmthClock3D || null, C3T = { tx: 0, ty: 0, cx: 0, cy: 0 };
    try { var lv = JSON.parse(localStorage.getItem(LKEY) || 'null'); if (lv && typeof lv === 'object') { if (THEMES.some(function (t) { return t.id === lv.theme; })) LOOK.theme = lv.theme; LOOK.scene = lv.scene !== false; LOOK.d3 = lv.d3 !== false; } } catch (e) { /* 略過 */ }
    function saveLook() { try { localStorage.setItem(LKEY, JSON.stringify(LOOK)); } catch (e) { /* 略過 */ } }
    function applyLook() {
      if (!D) return;
      THEMES.forEach(function (t) { D.svg.classList.toggle('th-' + t.id, t.id === LOOK.theme); });
      var on3 = !!(C3 && LOOK.d3);   // 立體：每款主題是一只不同的鐘；關掉就用平面版（省電、舊手機）
      D.svg.classList.toggle('c3on', on3);
      if (C3) { if (on3) { C3.mount(D.svg.parentElement); C3.theme(LOOK.theme); } C3.show(on3 && !LK.open); }
      lastSky = -1; lastKey = ''; kick();
    }
    var TOK = { '#ECF1F8': 'ink', '#A7B8D0': 'line', '#D1B991': 'gold', '#9694B5': 'lav', '#202936': 'board', '#F4F7FF': 'hi' };
    function tokens(rootEl) {   // 把畫的時候寫死的顏色換成主題變數，主題一換整個鐘盤跟著換
      var all = rootEl.querySelectorAll('*');
      for (var i = 0; i < all.length; i++) {
        var el = all[i]; if (el.closest('mask')) continue;
        for (var j = 0; j < 3; j++) { var at = ['fill', 'stroke', 'stop-color'][j], v = el.getAttribute(at), k = v && TOK[v.toUpperCase()]; if (k) el.style.setProperty(at, 'var(--c-' + k + ',' + v + ')'); }
      }
    }
    // 一天的光：清晨的粉橘、白天的清藍、午後的暖光、黃昏的橘紫、夜裡的深藍（上、下兩個顏色，照時間補間）
    var SKY = [[0, [18, 24, 70, 0], [18, 24, 70, 0]], [4.5, [44, 44, 116, .1], [96, 64, 124, .1]], [6, [255, 170, 160, .26], [255, 214, 160, .22]], [8, [150, 200, 255, .2], [255, 236, 200, .12]],
      [12, [140, 200, 255, .2], [200, 230, 255, .1]], [15, [255, 220, 160, .2], [255, 236, 190, .1]], [17.5, [255, 140, 90, .3], [150, 100, 200, .26]], [19.5, [70, 70, 170, .18], [40, 50, 130, .12]], [22, [24, 30, 90, .06], [18, 24, 70, .03]], [24, [18, 24, 70, 0], [18, 24, 70, 0]]];
    var lastSky = -1;
    function sky(hours) {
      if (!D || !D.sky) return;
      var on = LOOK.scene && LOOK.theme !== 'yesterday' && LOOK.theme !== 'neon', key = on ? Math.round(hours * 30) : -2;
      if (key === lastSky) return;
      lastSky = key;
      if (!on) { D.sky[0].setAttribute('stop-opacity', 0); D.sky[1].setAttribute('stop-opacity', 0); return; }
      var i = 0; while (i < SKY.length - 2 && hours >= SKY[i + 1][0]) i++;
      var a = SKY[i], b = SKY[i + 1], u = (hours - a[0]) / (b[0] - a[0]);
      for (var s = 0; s < 2; s++) {
        var c0 = a[s + 1], c1 = b[s + 1], m = function (n) { return c0[n] + (c1[n] - c0[n]) * u; };
        D.sky[s].setAttribute('stop-color', 'rgb(' + Math.round(m(0)) + ',' + Math.round(m(1)) + ',' + Math.round(m(2)) + ')');
        D.sky[s].setAttribute('stop-opacity', m(3).toFixed(3));
      }
    }
    function openShop() {   // 時鐘設計工坊：選主題、開關時段光影
      var old = doc.getElementById('wos-ck-shop'); if (old) { old.remove(); return; }
      var v = doc.createElement('div'); v.id = 'wos-ck-shop';
      function html() {
        return '<div class="sh"><i class="grip"></i><h3>' + T('clock.shop', '時鐘設計工坊') + '<small>CLOCK ATELIER</small></h3><div class="gr">' +
          THEMES.map(function (t) { return '<button type="button" data-th="' + t.id + '" class="' + (t.id === LOOK.theme ? 'on' : '') + '"><span class="sw" style="background:radial-gradient(circle at 34% 30%,' + t.sw[1] + ',' + t.sw[0] + ' 46%,' + t.sw[2] + ' 100%)"></span><b>' + T('clock.th.' + t.id, t.zh) + '</b><small>' + t.en + '</small></button>'; }).join('') +
          '</div><button type="button" class="tg' + (LOOK.scene ? ' on' : '') + '" data-scene="1"><span><b>' + T('clock.scene', '時段光影') + '</b><small>' + T('clock.scene.sub', '清晨、午後、黃昏、夜色——鐘盤的光跟著時間變') + '</small></span><i></i></button>' +
          (C3 ? '<button type="button" class="tg' + (LOOK.d3 ? ' on' : '') + '" data-d3="1"><span><b>' + T('clock.d3', '立體時鐘') + '</b><small>' + T('clock.d3.sub', '每款主題是一只不同的立體鐘；關掉改用平面版，比較省電') + '</small></span><i></i></button>' : '') +
          '<button type="button" class="ok" data-close="1">' + T('common.done', '完成') + '</button></div>';
      }
      v.innerHTML = html();
      v.addEventListener('click', function (e) {
        var t = e.target.closest ? e.target.closest('button') : null;
        if (e.target === v || (t && t.getAttribute('data-close'))) { v.remove(); return; }
        if (!t) return;
        if (t.getAttribute('data-th')) { LOOK.theme = t.getAttribute('data-th'); saveLook(); applyLook(); v.innerHTML = html(); try { navigator.vibrate && navigator.vibrate(5); } catch (er) { /* 略過 */ } }
        else if (t.getAttribute('data-scene')) { LOOK.scene = !LOOK.scene; saveLook(); applyLook(); v.innerHTML = html(); }
        else if (t.getAttribute('data-d3')) { LOOK.d3 = !LOOK.d3; saveLook(); applyLook(); v.innerHTML = html(); }
      });
      doc.body.appendChild(v);
    }

    // ── 相片盤：五格相片存在這台裝置；左右拖＝轉盤，點空格＝放照片，點最上面那張＝放大看 ──
    var LX = 195, LY = 244, LR = 104, ORB = 62, PKEY = 'warmth.clock.photos.v1', TILT = [-5, 3.5, -2.5, 6, -4];
    var LK = { open: false, phi: 0, v: 0, mode: 'idle', target: 0, photos: [null, null, null, null, null], top: -1, tx: 0, ty: 0, cx: 0, cy: 0 };   // tx/ty：手指按著時錶身傾斜的目標角度
    try { var pv = JSON.parse(localStorage.getItem(PKEY) || 'null'); if (Array.isArray(pv)) for (var pi = 0; pi < 5; pi++) LK.photos[pi] = pv[pi] && pv[pi].src ? pv[pi] : null; } catch (e) { /* 略過 */ }
    function savePhotos() { try { localStorage.setItem(PKEY, JSON.stringify(LK.photos)); return true; } catch (e) { try { W.toast(T('clock.photo.full', '這台裝置的空間不夠存這張照片')); } catch (er) { /* 略過 */ } return false; } }
    function drawSlot(i) {
      var s = D.slots[i], p = LK.photos[i];
      while (s.firstChild) s.removeChild(s.firstChild);
      E('rect', { x: -21, y: -25, width: 42, height: 52, rx: 2.6, fill: '#FFFFFF', stroke: '#E9E1D2', 'stroke-width': .5 }, s);
      if (p) {
        E('image', { x: -17, y: -21, width: 34, height: 34, href: p.src, preserveAspectRatio: 'xMidYMid slice', 'clip-path': 'url(#caPol)' }, s);
        var dt = new Date(p.t || Date.now()), cap = E('text', { x: 0, y: 21, 'class': 'ca-cap' }, s); cap.textContent = (dt.getMonth() + 1) + '.' + pad(dt.getDate());
      } else {
        E('rect', { x: -17, y: -21, width: 34, height: 34, rx: 1.6, fill: '#F3ECDF', stroke: '#D9CCB2', 'stroke-width': .6, 'stroke-dasharray': '2 2' }, s);
        E('path', { d: 'M0-9.5v11M-5.5-4h11', stroke: '#B9A57E', 'stroke-width': 1.1, 'stroke-linecap': 'round' }, s);
        var ad = E('text', { x: 0, y: 21, 'class': 'ca-cap' }, s); ad.textContent = 'add';
      }
    }
    function placeWheel() {
      if (!D) return;
      var top = 0, best = -2;
      for (var i = 0; i < 5; i++) {
        var A = (i * 72 + LK.phi) * RAD, c = Math.max(0, Math.cos(A)), k = c * c * c, sc = 1 + .36 * k;
        D.slots[i].setAttribute('transform', 'translate(' + (LX + ORB * Math.sin(A)).toFixed(2) + ' ' + (LY - ORB * Math.cos(A)).toFixed(2) + ') rotate(' + (TILT[i] * (1 - k)).toFixed(2) + ') scale(' + sc.toFixed(3) + ')');
        if (Math.cos(A) > best) { best = Math.cos(A); top = i; }
      }
      if (top !== LK.top) { LK.top = top; D.slots[top].parentNode.appendChild(D.slots[top]); }   // 最上面那張疊在最前
    }
    function setLocket(on) {
      if (!D || LK.open === on) return;
      LK.open = on; D.g.classList.toggle('locket', on);
      D.pw.classList.toggle('closing', !on); D.pw.classList.toggle('open', on); if (!on) D.pw.classList.remove('spin');
      if (C3) C3.show(!on && LOOK.d3 && D.svg.classList.contains('c3on'));
      if (on && !still()) { D.pw.classList.remove('spin'); void D.pw.offsetWidth; D.pw.classList.add('spin'); }   // 放大時整只錶轉一圈
      if (on) { LK.phi = still() ? 0 : -150; LK.target = 0; LK.v = 0; LK.mode = 'spring'; }   // 掀蓋後相片轉著落定
      LK.tx = 0; LK.ty = 0;
      try { navigator.vibrate && navigator.vibrate(6); } catch (e) { /* 略過 */ }
      lastKey = ''; kick();
    }
    function still() { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
    function turnTo(i) { var d = -(i * 72 + LK.phi); d = ((d + 180) % 360 + 360) % 360 - 180; LK.target = LK.phi + d; LK.mode = 'spring'; kick(); }
    var picker = null;
    function pick(i) {
      if (!picker) { picker = doc.createElement('input'); picker.type = 'file'; picker.accept = 'image/*'; picker.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0'; doc.body.appendChild(picker); }
      picker.value = '';
      picker.onchange = function () {
        var f = picker.files && picker.files[0]; if (!f) return;
        var rd = new FileReader();
        rd.onload = function () {
          var im = new Image();
          im.onload = function () {   // 裁成正方形、縮到 360px 再存，五張加起來也不佔空間
            var S = 360, cv = doc.createElement('canvas'), m = Math.min(im.naturalWidth, im.naturalHeight); cv.width = S; cv.height = S;
            cv.getContext('2d').drawImage(im, (im.naturalWidth - m) / 2, (im.naturalHeight - m) / 2, m, m, 0, 0, S, S);
            var old = LK.photos[i]; LK.photos[i] = { src: cv.toDataURL('image/jpeg', .84), t: Date.now() };
            if (!savePhotos()) LK.photos[i] = old;
            drawSlot(i); placeWheel(); turnTo(i);
          };
          im.onerror = function () { try { W.toast(T('clock.photo.bad', '這張照片打不開')); } catch (er) { /* 略過 */ } };
          im.src = rd.result;
        };
        rd.readAsDataURL(f);
      };
      picker.click();
    }
    function view(i) {   // 放大看：一張拍立得，可以換或拿掉
      var p = LK.photos[i]; if (!p) return;
      var old = doc.getElementById('wos-lk-view'); if (old) old.remove();
      var v = doc.createElement('div'), dt = new Date(p.t || Date.now()); v.id = 'wos-lk-view';
      v.innerHTML = '<div class="pol"><img alt=""><div class="cap"></div></div><div class="bt"><button data-a="change"></button><button data-a="remove"></button><button data-a="close"></button></div>';
      v.querySelector('img').src = p.src;
      v.querySelector('.cap').textContent = dt.getFullYear() + '.' + pad(dt.getMonth() + 1) + '.' + pad(dt.getDate());
      var bs = v.querySelectorAll('button'); bs[0].textContent = T('clock.photo.change', '換一張'); bs[1].textContent = T('clock.photo.remove', '拿掉'); bs[2].textContent = T('clock.photo.close', '收起來');
      v.addEventListener('click', function (e) {
        var a = e.target.getAttribute && e.target.getAttribute('data-a');
        if (a === 'change') { v.remove(); pick(i); return; }
        if (a === 'remove') { LK.photos[i] = null; savePhotos(); drawSlot(i); placeWheel(); v.remove(); return; }
        if (a === 'close' || e.target === v) v.remove();
      });
      doc.body.appendChild(v);
    }
    function tapLocket(x, y) {
      var dx = x - LX, dy = y - LY;
      if (dx * dx + dy * dy < 25 * 25) { setLocket(false); return; }   // 點中心的小錶：合起來
      var order = [LK.top, 0, 1, 2, 3, 4];
      for (var k = 0; k < order.length; k++) {
        var i = order[k]; if (i < 0) continue;
        var A = (i * 72 + LK.phi) * RAD, sx = LX + ORB * Math.sin(A), sy = LY - ORB * Math.cos(A), near = i === LK.top ? 34 : 26;
        if (Math.abs(x - sx) < near && Math.abs(y - sy) < near + 5) {
          if (!LK.photos[i]) { pick(i); return; }
          if (i === LK.top && Math.cos(A) > .93) view(i); else turnTo(i);
          return;
        }
      }
    }

    // ── 時間 ──
    var off = 0, vel = 0, mode = 'idle', target = 0, lastT = 0, idleAt = 0, skew = 0, lastKey = '', lastHour = -1, active = null;
    function P() { return Date.now() + off * 60000; }                          // 指針指到的時刻（絕對時間）
    function disp(ms) { return new Date(ms + skew * 1000); }                    // 換成畫面上的時間（新霓市）
    function todOf(d) { return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60 + d.getMilliseconds() / 60000; }

    // ── 事件：鬧鐘（每天）＋收藏的聊天（那一刻）──
    var evs = [], evSig = '', evAt = 0;
    function readEvents() {
      var out = [], i;
      try { (inst && inst.state && inst.state.alarms || []).forEach(function (al) {
        if (!al || !al.on) return;
        // TA 設的寫 TA 的名字；只用鈴聲（sys）的不寫「鈴聲 會在這時候叫你」，只放標籤
        var who = al.ta ? { n: al.name || 'TA', line: '' } : (al.who !== 'sys' && inst.WHO && inst.WHO[al.who]) || null;
        out.push({ type: 'alarm', tod: al.h * 60 + al.m, label: al.label || '', who: who ? who.n : '', line: who ? who.line : '', id: 'a' + al.id });
      }); } catch (e) { /* 略過 */ }
      try { var fav = JSON.parse(localStorage.getItem('warmth.favorites.v1') || '[]'); if (Array.isArray(fav)) for (i = 0; i < fav.length && i < 60; i++) {
        var f = fav[i]; if (!f || !f.text || !f.at) continue;
        out.push({ type: 'fav', at: +f.at, tod: todOf(disp(+f.at)), who: f.from === 'me' ? T('fav.me', '我') : (f.charName || T('fav.char', 'TA')), text: String(f.text), id: 'f' + f.id });
      } } catch (e) { /* 略過 */ }
      return out;
    }
    function syncEvents() {
      if (!D) return;
      var list = readEvents(), sig = list.map(function (e) { return e.id + '@' + Math.round(e.tod); }).join(',') + '|' + lang();
      if (sig === evSig) return;
      evSig = sig; evs = list; lastKey = '';
      while (D.gEv.firstChild) D.gEv.removeChild(D.gEv.firstChild);
      evs.forEach(function (ev) {
        var m = E('g', { transform: 'rotate(' + (ev.tod / 4).toFixed(3) + ' ' + CX + ' ' + CY + ')' }, D.gEv), y = CY - 264;
        E('line', { x1: CX, y1: CY - R1, x2: CX, y2: y - 5.5, stroke: ev.type === 'fav' ? '#D1B991' : '#A7B8D0', 'stroke-width': .7, 'stroke-opacity': .7 }, m);
        if (ev.type === 'fav') E('path', { d: 'M' + CX + ' ' + (y - 5) + 'l1.5 3.5 3.5 1.5-3.5 1.5-1.5 3.5-1.5-3.5-3.5-1.5 3.5-1.5z', fill: '#D1B991' }, m);
        else { E('path', { d: 'M' + (CX - 3.6) + ' ' + (y + 2.6) + 'q0-6.4 3.6-6.4t3.6 6.4z', fill: 'none', stroke: '#ECF1F8', 'stroke-width': .9, 'stroke-linejoin': 'round' }, m); E('circle', { cx: CX, cy: y + 4.2, r: .9, fill: '#ECF1F8' }, m); }
        ev.el = m; tokens(m);
      });
      D.nowMark = E('g', { 'class': 'ca-now' }, D.gEv);
      E('circle', { cx: CX, cy: CY - 264, r: 3.2, fill: 'none', stroke: '#ECF1F8', 'stroke-width': 1 }, D.nowMark); E('circle', { cx: CX, cy: CY - 264, r: 1, fill: '#ECF1F8' }, D.nowMark);
    }
    function nearest(maxMin) {   // 指針附近最近的事件，回傳 { ev, d }（d＝事件比指針晚幾分鐘）
      var p = P(), tod = todOf(disp(p)), best = null;
      for (var i = 0; i < evs.length; i++) {
        var ev = evs[i], d;
        if (ev.type === 'fav') { d = (ev.at - p) / 60000; }
        else { d = ev.tod - tod; if (d > 720) d -= 1440; if (d < -720) d += 1440; }
        if (Math.abs(d) <= maxMin && (!best || Math.abs(d) < Math.abs(best.d))) best = { ev: ev, d: d };
      }
      return best;
    }

    // ── 文字 ──
    var CN = ['〇', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
    function han(n) { if (n < 10) return CN[n]; var t = Math.floor(n / 10), o = n % 10; return (t > 1 ? CN[t] : '') + '十' + (o ? CN[o] : ''); }
    function sayParts(h, m) {
      var l = lang(), am = h < 12, h12 = h % 12 || 12;
      if (l === 'en') return ['', ''];
      if (l === 'ko') return [am ? '오전 ' : '오후 ', h12 + '시' + (m ? ' ' + m + '분' : '') + '.'];
      if (l === 'ja') return [am ? '午前' : '午後', han(h12) + '時' + (m ? han(m) + '分' : '') + '。'];
      return [am ? '上午' : '下午', han(h12) + (l === 'zh-Hans' ? '点' : '點') + (m ? han(m) + '分' : '整') + '。'];
    }
    function offText(o) {
      var a = Math.round(Math.abs(o)), dd = Math.floor(a / 1440), h = Math.floor(a % 1440 / 60), m = a % 60, l = lang(), sg = o < 0 ? '−' : '+';
      if (l === 'en') return sg + (dd ? dd + ' d ' : '') + (h ? h + ' h ' : '') + m + ' min';
      if (l === 'ja') return sg + (dd ? dd + ' 日 ' : '') + (h ? h + ' 時間 ' : '') + m + ' 分';
      if (l === 'ko') return sg + (dd ? dd + '일 ' : '') + (h ? h + '시간 ' : '') + m + '분';
      return sg + (dd ? dd + ' 天 ' : '') + (h ? h + (l === 'zh-Hans' ? ' 小时 ' : ' 小時 ') : '') + m + ' 分';
    }
    function dateText(d) {
      var l = lang(), M = d.getMonth() + 1, Dd = d.getDate(), w = d.getDay();
      if (l === 'en') { try { return d.toLocaleDateString('en', { weekday: 'long', month: 'short', day: 'numeric' }); } catch (e) { return M + '/' + Dd; } }
      if (l === 'ja') return M + ' 月 ' + Dd + ' 日（' + '日月火水木金土'.charAt(w) + '）';
      if (l === 'ko') return M + '월 ' + Dd + '일 ' + '일월화수목금토'.charAt(w) + '요일';
      return M + ' 月 ' + Dd + ' 日 星期' + '日一二三四五六'.charAt(w);
    }
    function clip(s, n) { s = String(s || '').replace(/\s+/g, ' '); var w = 0, out = ''; for (var i = 0; i < s.length; i++) { w += s.charCodeAt(i) > 255 ? 1 : .55; if (w > n) return out + '…'; out += s.charAt(i); } return out; }
    function cityLine(p) {
      var out = [];
      try { (inst.state.cities || []).slice(0, 3).forEach(function (k) { var c = null; (inst.CITY || []).forEach(function (x) { if (x.k === k) c = x; }); if (!c) return; var d = new Date(p + c.o * 3600000); out.push(c.n + ' ' + pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes())); }); } catch (e) { /* 略過 */ }
      return out.join('　');
    }

    function flipTo(t, ch) {   // 翻頁數字：停著的時候翻一下，撥動中直接換（不然一路翻個不停）
      if (t.textContent === ch) return;
      if (LOOK.theme !== 'yesterday' || mode !== 'idle' || still() || !t.textContent) { t.textContent = ch; return; }
      t.classList.remove('flip'); try { void t.getBBox(); } catch (e) { /* 略過 */ } t.classList.add('flip');
      setTimeout(function () { t.textContent = ch; }, 170);
    }
    function render() {
      if (!D) return;
      var p = P(), d = disp(p), tod = todOf(d), away = Math.abs(off) > .5;
      rot(D.gH, -tod / 4); rot(D.gEv, -tod / 4); rot(D.gM, -(tod % 60) * 6);
      for (var i = 0; i < D.gears.length; i++) D.gears[i].el.setAttribute('transform', 'rotate(' + ((tod * 3 * D.gears[i].k + D.gears[i].o) % 360).toFixed(2) + ')');
      if (C3 && D.svg.classList.contains('c3on')) C3.time(d, tod, mode !== 'idle');
      var hr = Math.floor(tod / 60);
      if (hr !== lastHour) { if (lastHour >= 0 && mode !== 'idle') { try { navigator.vibrate && navigator.vibrate(3); } catch (e) { /* 略過 */ } } lastHour = hr; }
      if (!away) { var s = d.getSeconds(); if (D.dSec.textContent !== pad(s)) D.dSec.textContent = pad(s); }
      var secf = d.getSeconds() + d.getMilliseconds() / 1000;
      if (LOOK.theme === 'clockwork') D.cwS.setAttribute('transform', 'rotate(' + (secf * 6).toFixed(1) + ' 195 253)');
      else if (LOOK.theme === 'neon') D.neBar.setAttribute('width', (secf / 60 * 322).toFixed(1));
      var near = nearest(2.5), key = Math.floor(tod) + '|' + d.getDate() + '|' + (away ? Math.round(off) : 'n') + '|' + (near ? near.ev.id : '') + '|' + lang();
      if (key === lastKey) return;
      lastKey = key;
      D.g.classList.toggle('away', away);
      var sp = sayParts(d.getHours(), d.getMinutes());
      while (D.say.firstChild) D.say.removeChild(D.say.firstChild);
      if (sp[1]) { var t1 = E('tspan', { 'class': 'ap' }, D.say); t1.textContent = sp[0]; var t2 = E('tspan', {}, D.say); t2.textContent = sp[1]; }
      var hm = pad(d.getHours()) + ':' + pad(d.getMinutes());
      D.dMain.textContent = hm;
      D.cwM.setAttribute('transform', 'rotate(' + ((tod % 60) * 6).toFixed(2) + ' 195 232)'); D.cwH.setAttribute('transform', 'rotate(' + ((tod / 60 % 12) * 30).toFixed(2) + ' 195 232)');
      for (i = 0; i < 3; i++) D.ne[i].textContent = hm;
      var four = hm.replace(':', '');
      for (i = 0; i < 4; i++) flipTo(D.yd[i], four.charAt(i));
      var on3 = D.svg.classList.contains('c3on'), needHM = on3 && (LOOK.theme === 'liquid' || LOOK.theme === 'clockwork' || LOOK.theme === 'rose');
      D.date.textContent = (needHM ? pad(d.getHours()) + ':' + pad(d.getMinutes()) + '　' : '') + dateText(d) + (dateTail && !needHM ? ' · ' + dateTail : '');
      D.sub.textContent = away ? offText(off) + '　' + cityLine(p) : '';
      var showTip = !away && !LK.open;
      D.tip.textContent = showTip ? T('clock.hint.l', '拖曳刻度撥動時間') : ''; D.tip2.textContent = showTip ? T('clock.hint.r', '點懷錶打開') : '';
      D.pillT.textContent = T('clock.back', '回到現在');
      rot2(D.hubM, (tod % 60) * 6); rot2(D.hubH, (tod / 60 % 12) * 30);
      D.pw.classList.toggle('hide', away && !LK.open);
      sky(tod / 60);
      for (i = 0; i < evs.length; i++) if (evs[i].el && evs[i].type === 'fav') evs[i].el.style.display = Math.abs(evs[i].at - p) < 43200000 ? '' : 'none';
      if (D.nowMark) rot(D.nowMark, todOf(disp(Date.now())) / 4);
      active = near ? near.ev : null;
      D.g.classList.toggle('carded', !!active);
      if (active) {
        while (D.cIcon.firstChild) D.cIcon.removeChild(D.cIcon.firstChild);
        if (active.type === 'fav') {
          E('path', { d: 'M0-9l2.6 6.4L9 0 2.6 2.6 0 9-2.6 2.6-9 0l6.4-2.6z', fill: '#D1B991' }, D.cIcon);
          D.c1.textContent = T('clock.fav', '收藏') + ' · ' + clip(active.who, 8);
          D.c2.textContent = clip(active.text, 15.5);
          var fd = disp(active.at); D.c3.textContent = (fd.getMonth() + 1) + '/' + fd.getDate() + ' ' + pad(fd.getHours()) + ':' + pad(fd.getMinutes());
        } else {
          E('path', { d: 'M-7 5q0-12.5 7-12.5T7 5z', fill: 'none', stroke: '#ECF1F8', 'stroke-width': 1.3, 'stroke-linejoin': 'round' }, D.cIcon); E('circle', { cx: 0, cy: 8, r: 1.6, fill: '#ECF1F8' }, D.cIcon);
          D.c1.textContent = T('clock.alarm', '鬧鐘') + (active.label ? ' · ' + clip(active.label, 8) : '');
          D.c2.textContent = clip(active.who ? T('clock.alarm.by', '{who} 會在這時候叫你').replace('{who}', active.who) : (active.label || T('clock.alarm', '鬧鐘')), 15.5);
          D.c3.textContent = pad(Math.floor(active.tod / 60)) + ':' + pad(active.tod % 60);
        }
        D.card.querySelector('.ca-go').style.display = active.type === 'fav' ? '' : 'none'; tokens(D.cIcon);
      }
    }

    // ── 物理：慣性滑行、磁吸到事件、欠阻尼彈簧彈回現在 ──
    var raf = 0, tid = 0, LIM = 7 * 1440, snapNext = false;
    function kick() { if (raf || !D) return; clearTimeout(tid); tid = 0; lastT = performance.now(); raf = requestAnimationFrame(step); }
    function settle() {   // 停下來：附近有事件就吸過去
      var n = nearest(8);
      if (n && Math.abs(n.d) > .05) { target = off + n.d; mode = 'glide'; return; }
      mode = 'idle'; idleAt = performance.now();
    }
    function step(now) {
      raf = 0;
      if (!D || !D.g.isConnected) { D = null; return; }
      var dt = Math.min(48, now - lastT); lastT = now;
      if (mode === 'coast') {
        off += vel * dt; vel *= Math.exp(-dt / 430);
        if (off > LIM || off < -LIM) { off = Math.max(-LIM, Math.min(LIM, off)); vel = 0; }
        if (Math.abs(vel) < 0.0006) { vel = 0; settle(); }
      } else if (mode === 'glide') {
        off += (target - off) * (1 - Math.exp(-dt / 85));
        if (Math.abs(target - off) < .04) { off = target; if (snapNext) { snapNext = false; settle(); } else { mode = 'idle'; idleAt = now; } }
      } else if (mode === 'spring') {
        var n = Math.max(1, Math.ceil(dt / 8)), h = dt / n, w = 0.0092, z = 0.46;
        for (var i = 0; i < n; i++) { vel += (-w * w * off - 2 * z * w * vel) * h; off += vel * h; }
        if (Math.abs(off) < .03 && Math.abs(vel) < 0.0004) { off = 0; vel = 0; mode = 'idle'; }
      } else if (mode === 'idle' && off !== 0 && !active && now - idleAt > 10000) { vel = 0; mode = 'spring'; }   // 放著不管十秒，自己彈回現在
      if (LK.mode === 'coast') {
        LK.phi += LK.v * dt; LK.v *= Math.exp(-dt / 340);
        if (Math.abs(LK.v) < 0.02) { LK.target = Math.round(LK.phi / 72) * 72; LK.mode = 'spring'; }
      } else if (LK.mode === 'spring') {
        var n2 = Math.max(1, Math.ceil(dt / 8)), h2 = dt / n2, w2 = 0.0125, z2 = 0.5;
        for (var j = 0; j < n2; j++) { LK.v += (-w2 * w2 * (LK.phi - LK.target) - 2 * z2 * w2 * LK.v) * h2; LK.phi += LK.v * h2; }
        if (Math.abs(LK.phi - LK.target) < .1 && Math.abs(LK.v) < 0.002) { LK.phi = LK.target; LK.v = 0; LK.mode = 'idle'; try { navigator.vibrate && navigator.vibrate(3); } catch (er) { /* 略過 */ } }
      }
      if (LK.mode !== 'idle') placeWheel();
      var tgx = scrub && scrub.wheel ? LK.tx : 0, tgy = scrub && scrub.wheel ? LK.ty : 0, tilting = false;
      if (Math.abs(tgx - LK.cx) > .05 || Math.abs(tgy - LK.cy) > .05) { var kk = 1 - Math.exp(-dt / 110); LK.cx += (tgx - LK.cx) * kk; LK.cy += (tgy - LK.cy) * kk; tilting = true; } else { LK.cx = tgx; LK.cy = tgy; }
      if (D.tilt) D.tilt.style.transform = 'rotateX(' + LK.cy.toFixed(2) + 'deg) rotateY(' + LK.cx.toFixed(2) + 'deg)';
      var hold = scrub && !scrub.wheel && !scrub.lid && !scrub.shop, gx = hold ? C3T.tx : 0, gy = hold ? C3T.ty : 0;
      if (Math.abs(gx - C3T.cx) > .05 || Math.abs(gy - C3T.cy) > .05) { var k3 = 1 - Math.exp(-dt / 120); C3T.cx += (gx - C3T.cx) * k3; C3T.cy += (gy - C3T.cy) * k3; tilting = true; } else { C3T.cx = gx; C3T.cy = gy; }
      if (C3) C3.tilt(C3T.cx, C3T.cy);
      render();
      if (mode === 'idle' && !scrub && LK.mode === 'idle' && !tilting) tid = setTimeout(function () { tid = 0; kick(); }, off === 0 ? 500 : 250); else raf = requestAnimationFrame(step);
    }
    var scrub = null, lastTap = 0;
    function wire(d) {
      function loc(e) { var r = d.svg.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 390, y = (e.clientY - r.top) / r.height * 352; return { x: x, y: y, a: Math.atan2(x - CX, CY - y) / RAD, r: Math.sqrt((x - CX) * (x - CX) + (CY - y) * (CY - y)), la: Math.atan2(x - LX, LY - y) / RAD, lr: Math.sqrt((x - LX) * (x - LX) + (y - LY) * (y - LY)) }; }
      var stop = function (e) { e.stopPropagation(); };
      ['touchstart', 'touchmove', 'touchend', 'mousedown', 'pointerdown', 'pointermove'].forEach(function (t) { d.svg.addEventListener(t, stop, { passive: true }); });   // 別讓模板把它當成左右換分頁的手勢
      var holdT = 0;
      d.hit.addEventListener('pointerdown', function (e) {
        var l = loc(e);
        try { d.hit.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ }
        clearTimeout(holdT);
        holdT = setTimeout(function () { if (scrub && scrub.moved < (scrub.wheel || scrub.lid ? 6 : .45)) { scrub.held = true; try { navigator.vibrate && navigator.vibrate(8); } catch (er) { /* 略過 */ } openShop(); } }, 620);   // 長按：進時鐘設計工坊
        if (Math.abs(l.x - 364) < 18 && Math.abs(l.y - 20) < 18) { scrub = { id: e.pointerId, shop: true, moved: 0, hist: [[0, 0]], x: l.x, y: l.y }; return; }
        if (LK.open && l.x < LX - LR - 4 && l.y > LY - LR && l.r < R3 - 14) { scrub = { id: e.pointerId, lid: true, moved: 0, hist: [[0, 0]], x: l.x, y: l.y }; return; }   // 按在掀開的錶蓋上：放開時合上
        if (LK.open && l.lr <= LR + 2) {   // 懷錶開著：在錶面上拖是轉相片
          scrub = { id: e.pointerId, wheel: true, a: l.la, moved: 0, x: l.x, y: l.y, hist: [[performance.now(), LK.phi]] };
          LK.tx = (l.x - LX) / LR * 13; LK.ty = -(l.y - LY) / LR * 13;
          LK.mode = 'drag'; LK.v = 0; kick(); return;
        }
        C3T.tx = Math.max(-16, Math.min(16, -(l.y - 150) / 150 * 14)); C3T.ty = Math.max(-20, Math.min(20, (l.x - 195) / 195 * 18));
        var flat = !d.svg.classList.contains('c3on');
        scrub = { id: e.pointerId, a: l.a, gear: (flat && l.r < R2 && l.r > R3 - 14) ? 1 / 6 : 4, flat: flat, moved: 0, hist: [[performance.now(), off]], tapA: l.a, tapR: l.r, lr: l.lr };
        mode = 'drag'; vel = 0; d.g.classList.add('grab'); kick();
      });
      d.hit.addEventListener('pointermove', function (e) {
        if (!scrub || e.pointerId !== scrub.id) return;
        var l = loc(e), now = performance.now(), dd;
        if (scrub.lid || scrub.shop) { scrub.moved += Math.abs(l.x - scrub.x) + Math.abs(l.y - scrub.y); scrub.x = l.x; scrub.y = l.y; return; }
        if (scrub.wheel) {
          dd = l.la - scrub.a; if (dd > 180) dd -= 360; if (dd < -180) dd += 360;
          scrub.a = l.la; scrub.moved += Math.abs(l.x - scrub.x) + Math.abs(l.y - scrub.y); scrub.x = l.x; scrub.y = l.y;
          LK.tx = Math.max(-15, Math.min(15, (l.x - LX) / LR * 13)); LK.ty = Math.max(-15, Math.min(15, -(l.y - LY) / LR * 13));
          if (scrub.moved < 5 || l.lr < 12) return;
          LK.phi += dd; scrub.hist.push([now, LK.phi]); while (scrub.hist.length > 2 && now - scrub.hist[0][0] > 90) scrub.hist.shift();
          return;
        }
        dd = l.a - scrub.a; if (dd > 180) dd -= 360; if (dd < -180) dd += 360;
        scrub.a = l.a; scrub.moved += Math.abs(dd);
        C3T.tx = Math.max(-16, Math.min(16, -(l.y - 150) / 150 * 14)); C3T.ty = Math.max(-20, Math.min(20, (l.x - 195) / 195 * 18));
        if (scrub.moved < .45) return;
        var nx = off - dd * scrub.gear;   // 刻度跟著手指走：往右拖＝時間往回
        if (nx > LIM) nx = LIM + (nx - LIM) * .25; if (nx < -LIM) nx = -LIM + (nx + LIM) * .25;
        off = nx;
        scrub.hist.push([now, off]); while (scrub.hist.length > 2 && now - scrub.hist[0][0] > 90) scrub.hist.shift();
      });
      function up(e) {
        if (!scrub || e.pointerId !== scrub.id) return;
        var s = scrub, now = performance.now(), h0 = s.hist[0], h1 = s.hist[s.hist.length - 1], v = h1[0] - h0[0] > 12 ? (h1[1] - h0[1]) / (h1[0] - h0[0]) : 0;
        scrub = null; d.g.classList.remove('grab'); clearTimeout(holdT);
        if (s.held) { if (!s.wheel && !s.lid && !s.shop) { mode = 'idle'; idleAt = now; } else if (s.wheel) LK.mode = 'idle'; kick(); return; }
        if (s.shop) { if (e.type === 'pointerup') openShop(); kick(); return; }
        if (s.lid) { if (s.moved < 8 && e.type === 'pointerup') setLocket(false); kick(); return; }
        if (s.wheel) {
          if (s.moved < 5 && e.type === 'pointerup') { LK.mode = 'idle'; tapLocket(s.x, s.y); kick(); return; }
          if (Math.abs(v) > 0.05 && e.type === 'pointerup') { LK.v = Math.max(-1.5, Math.min(1.5, v)); LK.mode = 'coast'; } else { LK.v = 0; LK.target = Math.round(LK.phi / 72) * 72; LK.mode = 'spring'; }
          kick(); return;
        }
        off = Math.max(-LIM, Math.min(LIM, off));
        if (s.moved < .45 && e.type === 'pointerup') {
          if (now - lastTap < 330) { lastTap = 0; vel = 0; mode = 'spring'; kick(); return; }   // 點兩下：彈回現在
          lastTap = now;
          if (s.flat && s.tapR > R3 - 14 && s.tapR < R0 + 14 && Math.abs(s.tapA) > 1.2) { target = off + s.tapA * 4; snapNext = true; mode = 'glide'; kick(); return; }   // 點刻度：那個時間滑到指針下，附近有事件就吸上去
          mode = 'idle'; idleAt = now;
          if (!LK.open && s.lr < 84 && Math.abs(off) < .5) setLocket(true);   // 點鐘盤中間：打開相片盤
          kick(); return;
        }
        if (Math.abs(v) > 0.004 && e.type === 'pointerup') { vel = Math.max(-2.4, Math.min(2.4, v)); mode = 'coast'; } else settle();
        kick();
      }
      d.hit.addEventListener('pointerup', up);
      d.hit.addEventListener('pointercancel', up);
      d.pill.addEventListener('click', function (e) { e.stopPropagation(); vel = 0; mode = 'spring'; kick(); });
      d.card.addEventListener('click', function (e) { e.stopPropagation(); if (active && active.type === 'fav') { try { W.go('Favorites.html'); } catch (er) { /* 略過 */ } } });
    }

    function tag() {
      var ns = doc.querySelectorAll('.num'), i, h = hero && hero.isConnected ? hero : null;
      for (i = 0; i < ns.length; i++) {
        if (ns[i].__wk) continue;   // 分過類的不用每秒重算
        ns[i].__wk = 1;
        if (ns[i].classList.contains('wos-src')) { h = ns[i]; continue; }
        var fs = parseFloat(getComputedStyle(ns[i]).fontSize);
        ns[i].classList.toggle('wos-bignum', fs >= 28);
        ns[i].classList.toggle('wos-hero', fs >= 50);
        if (fs >= 50 && !h && /^\s*\d\d:\d\d\s*\d\d\s*$/.test(ns[i].textContent || '')) h = ns[i];
      }
      var svgs = doc.querySelectorAll('svg[role="img"]');
      for (i = 0; i < svgs.length && !D; i++) {
        var isDial = /現在時間/.test(svgs[i].getAttribute('aria-label') || '') || Array.prototype.some.call(svgs[i].querySelectorAll('text'), function (t) { return (t.textContent || '').trim() === '12'; });
        if (isDial) buildDial(svgs[i]);
      }
      if (D && h) {   // 模板原本的數字時間和日期改由鐘盤顯示；留著當時間來源
        hero = h; h.classList.add('wos-src'); h.classList.remove('wos-hero', 'wos-bignum');
        var m = /(\d\d):(\d\d)\s*(\d\d)/.exec(h.textContent);
        if (m) { var nd = new Date(), sk = (+m[1] * 3600 + +m[2] * 60 + +m[3]) - (nd.getHours() * 3600 + nd.getMinutes() * 60 + nd.getSeconds()); if (sk > 43200) sk -= 86400; if (sk < -43200) sk += 86400; if (Math.abs(sk) < 3) sk = 0; if (Math.abs(sk - skew) > 2) { skew = sk; lastKey = ''; evSig = ''; } }
        var de = h.nextElementSibling;
        if (de && de !== dateEl && !de.querySelector('svg')) { dateEl = de; de.classList.add('wos-src'); var parts = (de.textContent || '').split('·'); dateTail = parts.length > 1 ? parts[parts.length - 1].trim() : ''; lastKey = ''; }
      }
      if (D) { var tn = Date.now(); if (tn - evAt > 4000) { evAt = tn; syncEvents(); } if (!raf && !tid) kick(); }
    }
    tag();
    var deb = null, mo = null;
    try {
      mo = new MutationObserver(function () { if (deb) return; deb = setTimeout(function () { deb = null; tag(); }, 400); });
      mo.observe(doc.body, { childList: true, subtree: true, characterData: true });
    } catch (e) { setInterval(tag, 1500); }
    document.addEventListener('warmth:lang', function () { lastKey = ''; evSig = ''; });
    document.addEventListener('visibilitychange', function () { if (doc.hidden) { cancelAnimationFrame(raf); raf = 0; clearTimeout(tid); tid = 0; } else kick(); });
    window.addEventListener('pagehide', function () { if (mo) mo.disconnect(); cancelAnimationFrame(raf); clearTimeout(tid); });

    // 底部分頁切換：一道細光掠過（跟整支手機換 App 同一套語言）
    var TABS = ['世界時鐘', '鬧鐘', '計時器', '碼錶'], curTab = TABS[0];
    doc.addEventListener('click', function (e) {
      var n = e.target, hops = 0, name = null;
      while (n && n.nodeType === 1 && n !== doc.body && hops < 5) { var tx = (n.textContent || '').trim(); if (TABS.indexOf(tx) >= 0) { name = tx; break; } n = n.parentNode; hops++; }
      if (!name || name === curTab) return;
      var r = n.getBoundingClientRect(); if (r.top < window.innerHeight * 0.7) return;   // 只認底部那一列
      var dir = TABS.indexOf(name) > TABS.indexOf(curTab) ? 1 : -1; curTab = name;
      try { if (window.WarmthFX) window.WarmthFX.slash({ label: name, dir: dir, lite: true }); } catch (er) { /* 略過 */ }
    }, true);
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
  // TA 幫你設的鬧鐘（phone-agent.js 的 S.alarms）：也列在時鐘的鬧鐘清單裡，標明是誰設的（ta:true）。
  // 不寫進你自己的鬧鐘（warmth.clock.alarms.v1）；在這裡關掉／刪掉，是真的關掉／取消（YWPhoneAgent.clock.taSet／taCancel）。
  // 時間到：時鐘開在畫面上由時鐘響（clock.claim），不然外殼響。清單跟著 TA 那邊的變動更新。
  W.adapt('Clock', function (inst) {
    var A = null;
    try { A = window.top.YWPhoneAgent; } catch (e) { A = null; }
    if (!A || !A.clock || typeof A.alarms !== 'function' || !inst || !inst.state || !Array.isArray(inst.state.alarms)) return;
    var last = '';
    function sync() {
      var now = Date.now(), add = [];
      try {
        A.alarms().forEach(function (a) {
          if (!a || !(a.at > now)) return;
          var d = new Date(a.at);
          add.push({ id: 'ta-' + a.id, taId: a.id, ta: true, at: a.at, h: d.getHours(), m: d.getMinutes(), label: String(a.label || '鬧鐘'), name: String(a.name || ''), by: String(a.by || ''), rep: [], who: 'sys', snd: '', snz: true, on: !a.off });
        });
      } catch (e) { return; }
      add.sort(function (x, y) { return x.at - y.at; });
      var sig = JSON.stringify(add);
      if (sig === last && inst.state.alarms.filter(function (x) { return x.ta; }).length === add.length) return;
      last = sig;
      inst.setState({ alarms: add.concat(inst.state.alarms.filter(function (x) { return !x.ta; })) });
    }
    sync();
    var off = A.on(sync), iv = setInterval(sync, 30000);   // 過了時間的從清單拿掉
    window.addEventListener('pagehide', function () { clearInterval(iv); try { off(); } catch (e) { /* 略過 */ } });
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
