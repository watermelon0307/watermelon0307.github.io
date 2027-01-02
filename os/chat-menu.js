/* WARMTH OS 聊天：長按選單、聊天搜尋、沒有 AI 時的提示
   - 長按（或電腦右鍵）任何一則訊息：表情回應、引用、複製、朗讀、翻譯、收藏、收進摘句本、
     TA 的話另有：重說、切換版本、不像 TA；自己的話另有：編輯、撤回（2 分鐘內）、重送（沒送出時）；共同：回溯到這裡、刪除。
   - 泡泡下方的小字：表情回應、已編輯、沒送出。
   - 訊息列表的搜尋鍵：關鍵字搜全部聊天、或選日期看那天聊了什麼。
   - 還沒設定 AI（後端用示範回覆）時，聊天室上方明說，並提供「去設定」。
   後端路由都是現成的（react、keep、quote、turns/regenerate、variant、ooc、rollback、DELETE），
   編輯 PUT /api/messages/:id 與撤回 POST /api/messages/:id/recall 是這一版新加的。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || !W.adapt) return;

  W.adapt('Main', function (inst) {
    if (!inst || typeof inst.renderVals !== 'function' || inst.__xm) return;
    var root = W.root();
    if (!root || !W.live) return;
    inst.__xm = true;

    var REDUCE = (function () { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } })();
    var REACTS = ['❤️', '😆', '👍', '😮', '🥺', '‼️'];
    function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    // 橫幅只在內容有變化時更新，避免重做版面配置。
    function hide(el, v) { v = !!v; if (el.hidden !== v) el.hidden = v; }
    function put(el, html) { if (el.__html !== html) { el.__html = html; el.innerHTML = html; } }
    function live() { return inst.__live || null; }
    function chOf(who) { var L = live(); return L && L.charOf ? L.charOf[who] || null : null; }
    function convOf(who) { var L = live(); return L && L.convOf ? L.convOf[who] || null : null; }
    function flash(t) { if (typeof inst.flash === 'function') inst.flash(t); else W.toast(t); }
    function thread(who) { return (inst.state.threads && inst.state.threads[who]) || []; }
    function msgById(who, id) { var l = thread(who); for (var i = 0; i < l.length; i++) if (String(l[i].id) === String(id)) return l[i]; return null; }
    function textOf(m) { if (!m) return ''; if (m.voice) return String(m.voice.tx || '') || (m.voice.noText ? '（一段沒有轉成文字的語音）' : ''); var t = String(m.text || '').trim(); return m.files ? '［文件］' + m.files.map(function (f) { return '《' + f.name + '》'; }).join('') + (t ? '\n' + t : '') : t; }
    function api(path, opts) { return W.api(path, opts); }
    function reload(who) { if (inst.__loadThread) return inst.__loadThread(who); return Promise.resolve(); }

    // ---------- 只說原文＋中文字幕（角色資料 data.nativeLang；字幕在訊息的 sub） ----------
    var NLN = { ko: ['韓文', 'ko-KR'], ja: ['日文', 'ja-JP'], en: ['英文', 'en-US'], yue: ['粵語', 'zh-HK'], fr: ['法文', 'fr-FR'], es: ['西班牙文', 'es-ES'] };
    var NLO = ['ko', 'ja', 'en', 'yue', 'fr', 'es'];
    var NLTAG = { ko: 'ko', ja: 'ja', en: 'en', yue: 'yue', fr: 'fr', es: 'es' };
    function nlOf(ch) {
      var v = ch && ch.data && ch.data.nativeLang, c = v && (typeof v === 'string' ? v : v.code);
      // 沒設過說話語言、聲音設成外語：跟後端一樣當作說那個語言（yw-nl.js 的 fromVoice）
      if (!c && (v === undefined || v === null || v === '')) { try { var fv = window.top.ywNL && window.top.ywNL.fromVoice(ch && ch.data); if (fv) { c = fv.code; v = fv; } } catch (e) { /* 略過 */ } }
      return c && NLN[c] ? { code: c, name: NLN[c][0], bcp: NLN[c][1], subs: !(v && v.subs === false) } : null;
    }
    // 看起來是不是原文（例如開場白本來就是中文，就不會等字幕）
    function foreign(ch, t) { try { var N = window.top.ywNL, n = N && N.of(ch); return !n || !n.test || n.test.test(String(t || '')); } catch (e) { return true; } }
    var SUBK = 'warmth.subs.hide';
    function hidMap() { try { var o = JSON.parse(localStorage.getItem(SUBK) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
    function subsHidden(ch) { return !!(ch && hidMap()[ch.id]); }
    function setSubsHidden(ch, on) { if (!ch) return; var o = hidMap(); if (on) o[ch.id] = 1; else delete o[ch.id]; try { localStorage.setItem(SUBK, JSON.stringify(o)); } catch (e) { /* 存不了就只在這次有效 */ } }
    var subBusy = {}, subWake = 0;

    // ---------- WARMTH PAY：聊天裡的卡片訊息（角色給的副卡、記帳建議）----------
    // 卡面和 os/pay.css 的 .pf-* 同一組顏色；按鈕直接打後端，後端改了訊息的狀態會推 message_update 回來重畫。
    var PF = { minimal: ['linear-gradient(135deg,#FFFFFF,#EEF1F5 70%,#E2E7EE)', '#2B3440'], sakura: ['linear-gradient(135deg,#FFF2F4,#F9C9D6 55%,#FBE3D4)', '#8A4A5E'], black: ['linear-gradient(135deg,#2B2925,#111 55%,#3A3326)', '#E6CE97'],
      aqua: ['linear-gradient(135deg,#E9FAFF,#A8DCF0 55%,#D8F3FF)', '#2D6A84'], matcha: ['linear-gradient(135deg,#EEF5E2,#A9C58A 60%,#DCE9C8)', '#3F5A2C'], lunar: ['linear-gradient(135deg,#F2ECFA,#BBA6E2 58%,#E6DCF6)', '#4F3D7A'],
      teddy: ['linear-gradient(135deg,#F8EEE2,#D4B08C 60%,#EEDCC6)', '#6B4A2E'], galaxy: ['linear-gradient(135deg,#1B1F4B,#4E3A92 55%,#0E1230)', '#F2EEFF'] };
    function yen(n) { return '¥ ' + (Math.round((+n || 0) * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
    function openPay(tab) { try { sessionStorage.setItem('warmth.pay.tab', tab); } catch (e) { /* 略過 */ } if (W.openNested) W.openNested('Pay'); else W.go('Pay.html'); }
    var payBusy = {};
    function payDo(path, okMsg) {
      if (payBusy[path]) return; payBusy[path] = 1;
      W.api(path, { method: 'POST', body: {} }).then(function () { flash(okMsg); }).catch(function (e) { flash(e && e.message ? e.message : '沒有成功'); }).then(function () { delete payBusy[path]; if (inst.__live && inst.__live.reload) try { inst.__live.reload(); } catch (er) { /* 略過 */ } });
    }
    // 按「付款」才載入確認畫面（os/pay-ask.js）；載不到就照實說，不會直接扣款
    var paP = null;
    function payAsk(id) {
      paP = paP || new Promise(function (ok, no) { if (window.YWPayAskUI) return ok(); var s = document.createElement('script'); s.src = 'pay-ask.js'; s.onload = function () { window.YWPayAskUI ? ok() : no(); }; s.onerror = no; document.head.appendChild(s); });
      paP.then(function () { window.YWPayAskUI.open(id, { say: flash, done: function () { if (inst.__live && inst.__live.reload) try { inst.__live.reload(); } catch (er) { /* 略過 */ } } }); })
        .catch(function () { paP = null; flash('付款畫面沒有載入，還沒有扣款。再試一次'); });
    }
    var FT = { ink: ['radial-gradient(90% 120% at 100% 0%,rgba(214,176,120,.3),transparent 55%),linear-gradient(135deg,#1B1E2A,#2A2436 55%,#11131B)', '#F2E2C6'], rose: ['radial-gradient(90% 120% at 100% 0%,rgba(255,190,200,.28),transparent 55%),linear-gradient(135deg,#4A1C30,#7B3350 55%,#321321)', '#FFE6EC'],
      mist: ['radial-gradient(90% 120% at 100% 0%,rgba(220,238,255,.32),transparent 55%),linear-gradient(135deg,#2C3E52,#54728C 55%,#22303F)', '#F0F7FC'], ivory: ['radial-gradient(90% 120% at 100% 0%,rgba(255,255,255,.7),transparent 55%),linear-gradient(135deg,#F7F1E4,#E2D3B6 60%,#F2E9D7)', '#4A3B22'] };
    function payCard(a, ch) {
      var nm = (ch && ch.name) || 'TA';
      if (a.type === 'payreq') {   // TA 請你付款（yw-pay-ask.js）：這裡的「付款」只是打開確認畫面
        var ps = a.status === 'ask' && +a.expiresAt <= Date.now() ? 'expired' : a.status || 'ask', fc = FT[a.face] || FT.ink, wait = ps === 'ask', id = String(a.askId || '');
        var hr = Math.max(1, Math.ceil((+a.expiresAt - Date.now()) / 36e5));
        return { pcOn: true, pcAR: 'auto', pcBg: fc[0], pcInk: fc[1], pcBank: a.real ? '到官方頁面付 · FOR TA' : 'WARMTH PAY · FOR TA', pcName: nm + ' 請你付', pcLabel: String(a.title || ''), pcAmt: (a.real ? '約 ' : '') + (a.real ? '¥' : a.sym || '¥') + ' ' + Math.round(+a.amount || 0).toLocaleString('en-US'),
          pcNo: a.real ? '' : '•••• ' + String(a.card4 || ''), pcWho: a.real ? String(a.realName || '') + '・真錢' : '模擬餘額', pcAria: '看這張付款單：' + String(a.title || ''), pcGo: function () { payAsk(id); },
          pcBtn: wait, pcNT: '不付', pcYT: a.real ? '看怎麼付' : '付款', pcN: function () { payDo('/api/pay/ask/' + encodeURIComponent(id) + '/no', '沒有付'); }, pcY: function () { payAsk(id); },
          pcFoot: (a.reason ? '「' + a.reason + '」' : '') + (wait ? (a.reason ? '・' : '') + (a.real ? '餘溫不代付，' : '還會再跟你確認一次，') + hr + ' 小時後過期' : (a.reason ? '・' : '') + (ps === 'paid' ? '已付款' : ps === 'self' ? '你自己付好了，餘溫沒有經手' : ps === 'expired' ? '過期了，沒有扣款' : '沒有付')) };
      }
      if (a.type === 'bill') {
        var pend = a.status === 'pending' || !a.status;
        return { pcOn: true, pcAR: 'auto', pcBg: 'linear-gradient(135deg,#FBF7EE,#F1E8D6)', pcInk: '#4A3F2C', pcBank: '記帳建議', pcName: String(a.title || ''), pcLabel: String(a.cat || '其他') + (a.dir === 'in' ? '・收入' : '・支出'),
          pcAmt: (a.dir === 'in' ? '+' : '−') + yen(a.amount), pcNo: '', pcWho: nm + ' 幫你記的', pcAria: '打開記帳', pcGo: function () { openPay('wallet'); },
          pcBtn: pend, pcNT: '忽略', pcYT: '確認記帳', pcN: function () { payDo('/api/pay/drafts/' + encodeURIComponent(a.draftId) + '/no', '忽略了'); }, pcY: function () { payDo('/api/pay/drafts/' + encodeURIComponent(a.draftId) + '/ok', '記進錢包了'); },
          pcFoot: pend ? '確認後才會記進你的錢包' : a.status === 'ok' ? '已記帳' : '已忽略' };
      }
      var f = PF[(a.face && a.face.preset) || 'aqua'] || PF.aqua, st = a.status || 'offer';
      return { pcOn: true, pcAR: '1.586', pcBg: f[0], pcInk: f[1], pcBank: (a.face && a.face.preset === 'black') ? 'WARMTH PRIVATE BANK' : 'PRIVATE BANKING', pcName: String(a.name || nm + '的副卡'),
        pcLabel: a.period === 'once' ? '禮品卡金額' : a.period === 'day' ? '每日授權額度' : '授權消費額度', pcAmt: yen(a.limit), pcNo: '•••• ' + String(a.card4 || ''), pcWho: nm.toUpperCase().slice(0, 12),
        pcAria: '打開卡包看' + String(a.name || '這張卡'), pcGo: function () { openPay('cards'); },
        pcBtn: st === 'offer', pcNT: '退還卡片', pcYT: '收入卡包', pcN: function () { payDo('/api/pay/cards/' + encodeURIComponent(a.cardId) + '/return', '退還給' + nm + '了'); }, pcY: function () { payDo('/api/pay/cards/' + encodeURIComponent(a.cardId) + '/accept', '收進卡包了'); },
        pcFoot: st === 'offer' ? (a.note ? '「' + a.note + '」・' : '') + '此卡僅限虛擬生活消費' : st === 'active' ? '已收入卡包・可以在錢包裡用這張卡消費' : st === 'paused' ? nm + '暫停了這張卡' : st === 'revoked' ? nm + '撤銷了授權' : '已退還' };
    }

    // ---------- 畫面資料：引用帶伺服器 id、泡泡下方的小字 ----------
    var memoryHint = '小提示：在聊天室往右滑，可以走進 TA 的記憶館';
    function hintCovered(s) { return s.view !== 'chat' || s.sheet || s.prof || s.side || sheet; }
    var prevVals = inst.renderVals;
    inst.renderVals = function () {
      var v = prevVals.apply(this, arguments);
      syncSheetOwner();
      try {
        var s = inst.state, who = s.who, list = thread(who), chNow = chOf(who), nlNow = nlOf(chNow), hideSubs = subsHidden(chNow), waitUntil = 0;
        // 只隱藏已經出現的手勢提示，儲存、權限或錯誤訊息仍要看得見。
        if (v.toast?.text === memoryHint && hintCovered(s)) { v.toast.op = 0; v.toast.text = ''; }
        var chR = chOf(who);
        v.rel = { has: !!chR, blkN: chR && chR.data && chR.data.blocked ? '解除拉黑' : '拉黑', unfN: chR && chR.data && chR.data.rel && chR.data.rel.unfriend ? '加回好友' : '刪除好友',
          unf: function () { try { inst.setState({ prof: false }); } catch (er) { /* 略過 */ } inst.__unfriendChar(who); },
          blk: function () { var c = chOf(who); if (!c) return; try { inst.setState({ prof: false }); } catch (er) { /* 略過 */ } inst.__blockChar(who, !(c.data && c.data.blocked)); },
          del: function () { try { inst.setState({ prof: false }); } catch (er) { /* 略過 */ } inst.__deleteChar(who); } };
        var runErr = false;   // 這一串（連續的 TA 的訊息）裡有沒有字幕沒出來的
        if (v && Array.isArray(v.msgs)) v.msgs.forEach(function (vm, i) {
          var m = list[i];
          if (vm) vm.xLang = 'zh-Hant-TW';
          if (!vm || !m) return;
          if (m.from === 'npc' && nlNow) vm.xLang = NLTAG[nlNow.code];
          var bits = [];
          if (m.reacts) Object.keys(m.reacts).forEach(function (k) { if (m.reacts[k]) bits.push(m.reacts[k]); });
          if (m.edited) bits.push(m.userRevision?'由你編輯':'已編輯');
          if (m.memId) bits.push('已記住');
          if (m.noMem) bits.push('不納入記憶');
          if (m.failed && m.from === 'me') bits.push('沒送出 · 長按重送');
          if (vm.pkMeta) bits.push(vm.pkMeta);   // 一疊照片、從相簿附上的紀錄（chat-pics.js）
          vm.xMetaOn = bits.length > 0;
          vm.xMeta = bits.join(' · ');
          vm.xMetaCls = (m.from === 'me' ? 'xm-me' : 'xm-npc') + (m.failed || m.rejected ? ' xm-bad' : '');
          if (!vm.xid) vm.xid = String(m.id);
          // TA 把你拉黑：系統那一行後面的「傳送朋友驗證」（拉黑已經解除就不顯示）
          vm.vfOn = !!(m.verify && blockedMe(chNow)); vm.vf = vm.vfOn ? function () { inst.__verify(who); } : null;
          if (m.pay) Object.assign(vm, payCard(m.pay, chNow));   // WARMTH PAY：角色給的卡、記帳建議
          // 中文字幕：泡泡裡第二行；補翻譯中是三個點；失敗了泡泡下方可以點一下重試
          var plain = m.from === 'npc' && !m.type && !m.card && !m.pic && !m.voice && !!String(m.text || '').trim();
          vm.xSub = m.sub || ''; vm.xSubOn = false; vm.xSubErr = false; vm.xSubV = false; vm.xSubCls = '';
          if (m.from === 'npc' && !hideSubs) {
            if (m.sub) { vm.xSubOn = plain; vm.xSubV = !!m.voice && !!vm.xVoiceTxOn; }
            else if (plain && nlNow && m.subErr && !subBusy[m.sid]) runErr = true;
            else if (plain && nlNow && nlNow.subs && m.srv && (subBusy[m.sid] || (Date.now() - (m.ts || 0) < 45000 && foreign(chNow, m.text)))) {
              vm.xSubOn = true; vm.xSubCls = 'xs-wait'; waitUntil = Math.max(waitUntil, (m.ts || 0) + 45500);
            }
          }
          // 字幕沒出來：整串只在最後一則下面放一個「重試」，一次補整串（不要每顆泡泡各一個）
          var nx = list[i + 1];
          if (m.from !== 'npc' || !nx || nx.from !== 'npc') { if (runErr && m.from === 'npc') vm.xSubErr = true; runErr = false; }
          if (typeof vm.pick === 'function' && !vm.__xmPick) {
            var orig = vm.pick;
            vm.pick = function () {
              if (suppressUntil > Date.now()) return;
              orig();
              var r = inst.state.replyTo;
              // 引用只說原文的角色：輸入框上方的預覽、自己泡泡裡的引用框都用中文字幕，才看得出引用的是哪一句
              var zh = m.from === 'npc' && m.sub && !subsHidden(chOf(inst.state.who)) ? String(m.sub) : '';
              if (r && (m.sid || zh)) inst.setState({ replyTo: Object.assign({}, r, m.sid ? { sid: m.sid } : {}, zh ? { text: zh } : {}) });
            };
            vm.__xmPick = true;
          }
        });
        if (v && typeof v.searchTap === 'function') v.searchTap = openSearch;
        // 等字幕的三個點最多 45 秒：時間到重畫一次，不會一直掛著
        if (waitUntil && waitUntil > subWake) { subWake = waitUntil; setTimeout(function () { try { inst.setState({}); } catch (er) { /* 略過 */ } }, Math.max(500, waitUntil - Date.now())); }
      } catch (e) { console.warn('[chat-menu]', e); }
      return v;
    };

    // ---------- 長按偵測 ----------
    var press = null, suppressUntil = 0, sharedMenu = false;
    // 共用觸發與註冊，保留角色主題、表情、版本和外掛動作的訊息抽屜。
    (window.WOS?.contextMenus?.() || import('./context-menu.js')).then(function (menus) {
      menus.registerMenu('[data-xmid]', function (node) {
        if (!root.contains(node) || node.closest('.xp-ov,.xm-sheet')) return [];
        return { present: function () {
          if (sheet) return;
          suppressUntil = Date.now() + 400;
          openMenu(node.dataset.xmid, node);
        } };
      });
      menus.registerMenu('.cr-room .cr-who',function(node){
        const who=inst.state.who,ch=chOf(who);
        if(!ch||!root.contains(node))return [];
        const local=['custom','memorial'].includes(ch.kind);
        // 多形態共用私聊，收藏對應角色庫的本體卡。
        const baseCard=!local&&ch.data?.versions?.some(v=>v.builtin);
        const key='warmth.hub.fav',id=(local?'me:':'off:')+ch.id;
        function read(){
          const fav=JSON.parse(localStorage.getItem(key)||'null');
          if(fav?.items)return fav;
          if(fav)throw Error('收藏資料格式不符');
          const items={};
          for(const old of JSON.parse(localStorage.getItem('warmth.library.fav')||'[]'))
            items['off:'+old]={f:['fav'],note:'',pt:[],st:'',at:Date.now()};
          return {folders:[],items};
        }
        let added=false,disabled='';
        try{added=!!read().items[id]?.f?.includes('fav');}catch{disabled='無法讀取收藏';}
        const valid=()=>inst.state.who===who&&chOf(who)?.id===ch.id;
        return [
          {label:'查看資料',icon:'ⓘ',run:()=>{if(valid())node.click();}},
          {label:'繼續聊天',icon:'↗',run:()=>setTimeout(()=>{if(valid())root.querySelector('#draft')?.focus();},30)},
          {label:baseCard?(added?'從我的最愛移除本體卡':'收藏角色本體卡'):(added?'從我的最愛移除':'收藏角色'),icon:'☆',disabled,run:()=>{
            if(!valid())return;
            try{
              const fav=read(),it=fav.items[id]||{f:[],note:'',pt:[],st:'',at:Date.now(),v:1};
              it.f=added?it.f.filter(k=>k!=='fav'):[...new Set([...it.f,'fav'])];
              if(!it.f.length&&!it.note&&!it.pt?.length&&!it.st)delete fav.items[id];
              else fav.items[id]=it;
              localStorage.setItem(key,JSON.stringify(fav));
              if(!local)localStorage.setItem('warmth.library.fav',JSON.stringify(Object.keys(fav.items)
                .filter(k=>k.startsWith('off:')&&fav.items[k].f?.length).map(k=>k.slice(4))));
              flash(added?'已從我的最愛移除':'已加入我的最愛');
            }catch{flash('無法更新收藏');}
          }},
          {label:'管理角色',icon:'✎',run:()=>{
            if(!valid())return;
            try{sessionStorage.setItem('warmth.charset.open',JSON.stringify({id:ch.id,t:Date.now()}));}
            catch{return flash('無法開啟角色設定');}
            W.go('Create.html');
          }}
        ];
      });
      sharedMenu = true;
    }).catch(function () { /* 離線舊快取沿用原本的長按處理 */ });
    function targetOf(e) {
      var t = e.target.closest && e.target.closest('[data-xmid]');
      if (!t || !root.contains(t) || t.closest('.xp-ov') || t.closest('.xm-sheet')) return null;
      return t;
    }
    root.addEventListener('pointerdown', function (e) {
      if (sharedMenu || (e.button && e.button !== 0)) return;
      var t = targetOf(e); if (!t) return;
      var id = t.getAttribute('data-xmid');
      press = { id: id, x: e.clientX, y: e.clientY, el: t, timer: setTimeout(function () {
        if (!press || press.id !== id) return;
        press = null;
        suppressUntil = Date.now() + 700;
        window.WarmthMotion?.haptic(10);
        openMenu(id, t);
      }, 460) };
      t.classList.add('xm-pressing');
    }, true);
    function endPress() { if (press) { clearTimeout(press.timer); if (press.el) press.el.classList.remove('xm-pressing'); press = null; } root.querySelectorAll('.xm-pressing').forEach(function (x) { x.classList.remove('xm-pressing'); }); }
    root.addEventListener('pointermove', function (e) { if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) endPress(); }, true);
    root.addEventListener('pointerup', endPress, true);
    root.addEventListener('pointercancel', endPress, true);
    root.addEventListener('scroll', endPress, true);
    // 長按之後放開會觸發一次 click（引用、播放語音），吞掉
    root.addEventListener('click', function (e) { if (suppressUntil > Date.now() && targetOf(e)) { e.stopPropagation(); e.preventDefault(); } }, true);
    root.addEventListener('contextmenu', function (e) {
      if (sharedMenu) return;
      var t = targetOf(e); if (!t) return;
      e.preventDefault(); endPress(); suppressUntil = Date.now() + 400;
      openMenu(t.getAttribute('data-xmid'), t);
    });

    // 字幕失敗 → 點一下重試（後端補翻譯成功會推 message_update，泡泡自己換上字幕）
    root.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('.xs-retry'); if (!b || !root.contains(b)) return;
      e.stopPropagation(); e.preventDefault();
      var who = inst.state.who, list = thread(who), at = -1, id = b.getAttribute('data-xs');
      for (var i = 0; i < list.length; i++) if (String(list[i].id) === String(id)) at = i;
      if (at < 0) return;
      var todo = [];
      for (var j = at; j >= 0 && list[j].from === 'npc'; j--) if (list[j].subErr && !list[j].sub && list[j].sid && !subBusy[list[j].sid]) todo.unshift(list[j].sid);
      if (!todo.length) return;
      todo.forEach(function (sid) { subBusy[sid] = true; });
      try { inst.setState({}); } catch (er) { /* 略過 */ }
      var bad = 0;
      Promise.all(todo.map(function (sid) {
        return api('/api/messages/' + encodeURIComponent(sid) + '/subtitle', { body: {} }).then(function (r) { if (!r || r.failed || r.error) bad++; }, function () { bad++; })
          .then(function () { delete subBusy[sid]; });
      })).then(function () {
        try { inst.setState({}); } catch (er) { /* 略過 */ }
        if (bad) flash('字幕還是出不來，等一下再試一次');
      });
    });

    // ---------- 抽屜 ----------
    var sheet = null, sheetTurn = 0, roomTurn = 0, roomReads = null;
    // Chapter lists can be in flight before there is a sheet to close.
    // Only opt-in reads share this signal. Never interrupt a confirmed write.
    function roomSignal() {
      if (!roomReads) roomReads = new AbortController();
      return roomReads.signal;
    }
    function invalidateRoom() {
      cancelMemoryHint();
      cancelAccess();
      roomTurn++;
      if (roomReads) {
        var old = roomReads;
        roomReads = null;
        old.abort();
      }
    }
    function discardRoom() {
      invalidateRoom();
      closeSheet(true);
      root.querySelectorAll('.xm-sheet.out').forEach(function (el) { el.remove(); });
    }
    W.onOwnerChange?.(discardRoom);
    window.addEventListener('wos:discard', discardRoom, { once: true });
    window.addEventListener('pagehide', invalidateRoom);
    // A parked drawer can outlive the role permissions it was opened with.
    // Keep its form and filters, drop private matches and cancel the read.
    function pauseSearch(){
      if (!sheet || typeof sheet.searchWho!=='string') return;
      sheet.searchRequest?.abort();
      sheet.searchWarmup?.abort();
      sheet.searchRequest=sheet.searchWarmup=sheet.searchKey=null;
      sheet.autoSearch=false;
      sheet.querySelector('.xm-results')?.replaceChildren();
    }
    for (const type of ['wos:park','wos:cover','pagehide']) window.addEventListener(type,pauseSearch);
    // Nested chat panels also cover their parent without parking the
    // window. Listen to its document event, even on older cached bridges.
    document.addEventListener('wos:covered',pauseSearch);
    document.addEventListener('wos:hidden',pauseSearch);
    var sheetOwner = inst.state.view === 'chat' ? inst.state.who : null;
    function syncSheetOwner() {
      var next = inst.state.view === 'chat' ? inst.state.who : null;
      if (next === sheetOwner) return;
      var previous = sheetOwner;
      sheetOwner = next;
      if (previous == null) invalidateRoom();
      else discardRoom();
      if (barsVisible) watchBars();
    }
    // The DC runtime changes logic.state synchronously and renders later.
    // Invalidate reads and remove the old sheet in the same turn, even if a
    // reply arrives before the next render or we switch A → B → A at once.
    var updateForMenu = inst.setState;
    inst.setState = function () {
      var result = updateForMenu.apply(this, arguments);
      syncSheetOwner();
      return result;
    };
    function closeSheet(discard,flight) {
      if (!sheet) return;
      var el = sheet; sheet = null;
      el.releaseGrip?.();
      el.searchRequest?.abort();
      el.searchWarmup?.abort();
      el.chapterRequest?.abort();
      el.agentDispose?.();
      if (discard === true) { el.remove(); return; }
      if (el.trigger?.isConnected) el.trigger.focus({preventScroll:true});
      // 退場時保留外框擋住連點，內層表單不再接受按鍵或重複操作。
      const panel = el.querySelector('.xm-card');
      if (panel) panel.inert = true;
      el.classList.remove('in'); el.classList.add('out');
      if (flight) flight.then(()=>el.remove());
      else setTimeout(function () { el.remove(); }, REDUCE || window.WarmthMotion?.still() ? 10 : 260);
    }
    function openSheet(html, label, onClick) {
      closeSheet();
      var el = document.createElement('div');
      el.className = 'xm-sheet';
      el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', label || '選單');
      el.innerHTML = '<div class="xm-dim" data-xm="close"></div><div class="xm-card">' + html + '</div>';
      root.appendChild(el);
      sheetTurn++;
      sheet = el;
      el.addEventListener('click', function (e) {
        if (sheet !== el) return;
        var b = e.target.closest('[data-xm]'); if (!b) return;
        if (b.getAttribute('data-xm') === 'close') { if (!el.agentBack?.()) closeSheet(); return; }
        onClick(b.getAttribute('data-xm'), b, e);
      });
      requestAnimationFrame(function () { requestAnimationFrame(function () { if (sheet === el) el.classList.add('in'); }); });
      // Select text before the first interaction. A timer firing mid-IME
      // or between Select All and replacement would move the caret again.
      var field = el.querySelector('textarea[data-first], input[data-first]');
      if (field) {
        field.focus({ preventScroll: true });
        if (field.dataset.first === 'all') field.select();
        if (field.dataset.first === 'end') field.setSelectionRange(field.value.length, field.value.length);
      } else setTimeout(function () {
        if (sheet !== el || el.contains(document.activeElement)) return;
        var f = el.querySelector('[data-first]') || el.querySelector('button');
        if (f) f.focus({ preventScroll: true });
      }, 80);
      return el;
    }
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && sheet) { e.stopPropagation(); if (!sheet.agentBack?.()) closeSheet(); } }, true);
    function ico(d) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; }
    var IC = {
      quote: 'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 6 6v4', copy: 'M8 8h11v12H8zM5 16V4h11', speak: 'M4 10v4h4l5 4V6L8 10zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12',
      tr: 'M4 5h9M8.5 3v2c0 4.5-2.5 8-5 9.5M6 9.5c1.5 2 4 3.8 6.5 4.5M13 21l4.5-10 4.5 10M14.5 18h6', fav: 'M12 20.3s-7.4-4.6-7.4-10.1A4.2 4.2 0 0 1 12 7.6a4.2 4.2 0 0 1 7.4 2.6c0 5.5-7.4 10.1-7.4 10.1z',
      book: 'M5 4.5h10a3 3 0 0 1 3 3V20H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h10', redo: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7', ooc: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9 9.5h.01M15 9.5h.01M8.5 15.5c2-1.6 5-1.6 7 0',
      edit: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4', recall: 'M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3', back: 'M3 12a9 9 0 1 0 3-6.7M3 4v5h5', del: 'M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13',
      send: 'M4 12 20 4l-6 16-3-7z', subs: 'M3.5 5.5h17v13h-17zM7 14.5h5M14 14.5h3M7 11h3M12 11h5', fwd: 'M15 5l5 5-5 5M20 10H9a5 5 0 0 0-5 5v4', pin: 'M9 4h6l-1 5 3 3H7l3-3zM12 12v8', set: 'M4 6.5h9M17 6.5h3M4 12h3M11 12h9M4 17.5h11M19 17.5h1M15 4.5v4M9 10v4M17 15.5v4', search:'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM20 20l-4.6-4.6',
      flag: 'M5 21V4M5 4h11l-2 4 2 4H5',
      part: 'M5 6h14M5 12h9M5 18h6M15 15l2 2 4-4', multi: 'M4 6.5l1.8 1.8L9 5M4 12.5l1.8 1.8L9 11M4 18.5l1.8 1.8L9 17M12 7h8M12 13h8M12 19h8', info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v6M12 7.5h.01',
      cont: 'M4 12h11M11 7l5 5-5 5M19 6v12', mem: 'M12 3.5l2.5 5.2 5.7.8-4.1 4 1 5.6-5.1-2.7-5.1 2.7 1-5.6-4.1-4 5.7-.8z', nomem: 'M12 3.5l2.5 5.2 5.7.8-4.1 4 1 5.6-5.1-2.7-5.1 2.7 1-5.6-4.1-4 5.7-.8zM4 4l16 16',
      shot: 'M4 7h3l2-2.5h6L17 7h3v12H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
      upto: 'M4 5.5l1.8 1.8L9 4M12 6h8M4 12h16M4 18h16M18 9v12M15 18l3 3 3-3'
    };
    // 新手教學（yw-tutorial.js）：完成某個操作時通知外殼
    function tutE(ev) { try { var T = window.top && window.top.YWTutorial; if (T) T.emit(ev); } catch (e) { /* 略過 */ } try { window.dispatchEvent(new CustomEvent('yw-tut', { detail: { ev: ev } })); } catch (e) { /* 略過 */ } }
    function act(k, label, icon, cls) { return '<button type="button" class="xm-act ' + (cls || '') + '" data-xm="' + k + '">' + ico(icon) + '<span>' + esc(label) + '</span></button>'; }

    function replyTo(m,who,sid,txt,ch) {
      inst.setState({ replyTo: { text: txt || '［訊息］', who: m.from === 'me' ? '自己' : (ch && ch.name) || 'TA', sid: sid, sender: m.from === 'me' ? 'user' : 'npc', full: txt } });
      setTimeout(function () {
        if (inst.state.who===who && inst.state.view==='chat') document.getElementById('draft')?.focus();
      },60);
    }
    function openMenu(id, el) {
      var who = inst.state.who, m = msgById(who, id);
      if (inst.__xops && inst.__xops.multiOn()) { if (!inst.__xops.pickTo || !inst.__xops.pickTo(id)) inst.__xops.toggle(id); return; }   // 多選中長按另一則：從最後點的那一則一路選到它；沒有可以多選的就當作勾選
      if (m && m.from === 'sys' && m.err) { errMenu(who, m); return; }
      if (!m || m.from === 'sys') return;
      var sid = m.sid && /^m_/.test(String(m.sid)) ? m.sid : null, mine = m.from === 'me', txt = textOf(m), ch = chOf(who);
      if (el?.isConnected) window.WarmthMotion?.animate(el,[{scale:'1',translate:'0 0'},
        {scale:'1.04',translate:'0 -6px',offset:.6},{scale:'1',translate:'0 0'}],'sheet',{easing:'ease-out'});
      var name = mine ? '你' : (ch && ch.name) || 'TA';
      var acts = [], X = inst.__xops || null;
      // 順序照「聊天基本操作」：引用、複製、轉發、（回應在上方一排）、收藏、置頂、翻譯、多選、訊息詳情……刪除放最後
      if (sid) acts.push(act('quote', '引用', IC.quote));
      if (sid && X && txt && Array.from(txt).length > 6) acts.push(act('part', '選取引用', IC.part));
      if (txt) acts.push(act('copy', '複製', IC.copy));
      if (txt) acts.push(act('fwd', '轉發', IC.fwd));
      if (!mine && sid && m.srvKind==='text' && m.text && !m.recalled && !m.xk && convOf(who)?.type==='direct')
        acts.push(act('draft-share','分享草稿',IC.edit));
      if (txt) acts.push(act('fav', '收藏', IC.fav));
      if (sid && txt) acts.push(act('pin', isPinned(who, sid) ? '取消置頂' : '置頂', IC.pin));
      if (txt) acts.push(act('tr', '翻譯', IC.tr));
      if (X) acts.push(act('multi', '多選', IC.multi));
      if (X && X.upto && (m.from === 'me' || m.from === 'npc')) acts.push(act('upto', '選到這裡', IC.upto));
      if (X) acts.push(act('info', '訊息詳情', IC.info));
      if (txt && !mine) acts.push(act('speak', '朗讀', IC.speak));
      if (!mine && (m.sub || nlOf(ch))) acts.push(act('subs', subsHidden(ch) ? '顯示中文字幕' : '只看原文', IC.subs));
      if (!mine && sid && m.turn) { acts.push(act('redo', '重新生成', IC.redo)); if (X && X.canCont(who, m)) acts.push(act('cont', '繼續生成', IC.cont)); if (!m.edited) acts.push(act('ooc', '不像 TA', IC.ooc)); }
      var plainText = (m.srvKind ? m.srvKind === 'text' : true) && !m.voice && !m.pic && !m.type && !m.card && !!String(m.text || '').trim();
      if (!mine && sid && plainText && m.turn && !m.recalled && convOf(who)?.type==='direct' && m.text.length<=4000)
        acts.push(act('edit','編輯回覆',IC.edit));
      if (mine && sid && plainText && !m.recalled && !m.screenText) acts.push(act('edit', '編輯', IC.edit));
      if (mine && sid && Date.now() - (m.ts || 0) < 120000) acts.push(act('recall', '撤回', IC.recall));
      if (mine && m.failed && m.failBody) acts.push(act('resend', '重送', IC.send, 'hl'));
      if (sid && txt && X) acts.push(act('mem', m.memId ? '取消記住' : '記住這句', IC.mem));
      if (sid && X) acts.push(act('nomem', m.noMem ? '恢復記憶使用' : '不納入記憶', IC.nomem));
      if (X) acts.push(act('shot', '聊天截圖', IC.shot));
      if (txt) acts.push(act('rel', '搜尋相關', IC.search));
      if (sid && txt) acts.push(act('book', '摘句本', IC.book));
      if (sid && plainText && !m.recalled && live()?.canBranch?.(m)!==false && convOf(who)?.type==='direct') acts.push(act('branch','建立分支',IC.fwd));
      if (convOf(who)?.type==='direct') acts.push(act('branches','管理分支',IC.book));
      if (sid) acts.push(act('back', '回溯到這裡', IC.back));
      // 其他模組加的格子（封檔線、補記一則……chat-tidy.js）：inst.__xmExt＝[{ key, icon, cls, label(c) → 文字或空字串, run(c) }]
      var head = [];   // top＝排在最前面（語音訊息的從頭播放、轉成文字……voice-skin.js）
      (inst.__xmExt || []).forEach(function (x) { try { var lb = x.label({ who: who, m: m, sid: sid, txt: txt, ch: ch, mine: mine }); if (lb) (x.top ? head : acts).push(act('x-' + x.key, lb, x.icon, x.cls)); } catch (er) { /* 這一格不畫 */ } });
      // 檢舉 AI 生成的內容（商店政策：AI 生成內容要能在 App 內直接檢舉）：TA 說的每一則都有，不限有沒有 turn
      if (!mine && txt && !m.userRevision) acts.push(act('report', '檢舉這則', IC.flag, 'bad'));
      if (sid) acts.push(act('del', '刪除訊息', IC.del, 'bad'));
      var mineReact = m.reacts && m.reacts.user;
      var pk = !mine && nlOf(ch) ? ' lang="' + NLTAG[nlOf(ch).code] + '"' : '';
      var html = '<div class="xm-peek"><b>' + esc(name) + '</b><p' + pk + '>' + esc(String(txt || (m.pic ? m.vid ? '［影片］' : '［照片］' : m.type === 'stk' ? '［表情］' : '［訊息］')).slice(0, 160)) + '</p>' + (m.sub && !mine ? '<p class="xm-sub" lang="zh-Hant-TW">' + esc(String(m.sub).slice(0, 160)) + '</p>' : '') + '</div>' +
        (sid ? '<div class="xm-reacts" role="group" aria-label="表情回應">' + REACTS.map(function (r, i) { return '<button type="button" data-xm="react" data-r="' + r + '" aria-pressed="' + (mineReact === r) + '"' + (i === 0 ? ' data-first' : '') + '>' + r + '</button>'; }).join('') + '</div>' : '') +
        '<div class="xm-variants" hidden></div>' +
        '<div class="xm-acts">' + head.concat(acts).join('') + '</div>' +
        (!sid && !m.failed ? '<p class="xm-note">這則還在送出中，等一下再長按就有更多選項。</p>' : '');
      var sh = openSheet(html, '訊息選單', function (k, b) { run(k, b, who, m, sid, txt, ch); });
      window.YWCharacterTheme?.styleMenu(sh, el);
      sh.trigger = el;
      const grip=sh.querySelector('.xm-peek');
      grip?.classList.add('wm-grip');
      sh.releaseGrip=window.WarmthMotion?.dragSheet(grip,sh.querySelector('.xm-card'),sh.querySelector('.xm-dim'),
        flight=>{ if (sheet===sh) closeSheet(false,flight); });
      sh.addEventListener('keydown', function (ev) {
        if (!['ArrowDown','ArrowRight','ArrowUp','ArrowLeft','Home','End','Tab'].includes(ev.key)) return;
        var buttons = Array.from(sh.querySelectorAll('button:not(:disabled)')).filter(function (b) { return b.getClientRects().length; });
        if (!buttons.length) return;
        ev.preventDefault(); ev.stopPropagation();
        var step = ev.shiftKey || ev.key==='ArrowLeft' || ev.key==='ArrowUp' ? -1 : 1;
        var index = (buttons.indexOf(document.activeElement)+step+buttons.length)%buttons.length;
        buttons[ev.key==='Home'?0:ev.key==='End'?buttons.length-1:index].focus();
      });
      sh.querySelector('.xm-act')?.focus({preventScroll:true});
      if (!mine && sid && m.turn) variants(sh, who, m);
      if (!mine && typeof inst.__xmUsage === 'function') try { inst.__xmUsage(sh, m); } catch (e) { /* 用量顯示不了就算了 */ }   // 這次回覆的上下文用量（chat-more.js）
    }
    // AI 回覆沒送出的錯誤卡（chat-err.js）：複製原因、重試、去設定、刪除
    function errMenu(who, m) {
      var x = typeof inst.__errInfo === 'function' ? inst.__errInfo(m) : null; if (!x) return;
      var sid = m.sid && /^m_/.test(String(m.sid)) ? m.sid : null, E = window.YWChatErr;
      var acts = [act('copy', '複製', IC.copy)];
      if (typeof inst.__errCanRetry === 'function' && inst.__errCanRetry(who, m)) acts.push(act('retry', '重試', IC.redo, 'hl'));
      if (x.acts.indexOf('settings') >= 0 || x.acts.indexOf('chat') >= 0) acts.push(act('settings', '去 AI 設定', IC.set));
      if (sid) acts.push(act('del', '刪除', IC.del, 'bad'));
      var html = '<div class="xm-peek"><b>沒送出</b><p>' + esc(x.title) + '</p>' + (x.hint ? '<p class="xm-sub">' + esc(x.hint) + '</p>' : '') + '</div>' +
        '<div class="xm-acts">' + acts.join('') + '</div>';
      openSheet(html, '錯誤訊息選單', function (k) {
        if (k === 'copy') { closeSheet(); copyText(E && E.plain ? E.plain(x) : [x.title, x.hint, x.detail].filter(Boolean).join('\n')); return; }
        if (k === 'retry' || k === 'settings') { closeSheet(); if (inst.__errAct) inst.__errAct(k, who, m); return; }
        if (k === 'del' && sid) {
          confirmSheet('刪除這則提示？', '只會刪掉這一則沒送出的提示。', '刪除', true, function () {
            api('/api/messages/' + encodeURIComponent(sid), { method: 'DELETE' }).then(function () { flash('已刪除'); }, function (e) { flash(e.message); });
          });
        }
      });
    }
    // 同一輪 TA 有好幾個版本時，在選單上方顯示 ‹ 2 / 3 ›
    function variants(sh, who, m) {
      api('/api/turns/' + encodeURIComponent(m.turn)).then(function (r) {
        if (!sheet || sheet !== sh || !r || !(r.count > 1)) return;
        var box = sh.querySelector('.xm-variants'); box.hidden = false;
        var paint = function (a) { box.innerHTML = '<button type="button" data-xm="var" data-v="' + (a - 1) + '"' + (a <= 0 ? ' disabled' : '') + ' aria-label="上一個版本">‹</button><span>第 ' + (a + 1) + ' / ' + r.count + ' 個版本</span><button type="button" data-xm="var" data-v="' + (a + 1) + '"' + (a >= r.count - 1 ? ' disabled' : '') + ' aria-label="下一個版本">›</button>'; };
        paint(r.active);
      }).catch(function () {});
    }
    function copyText(t) {
      var done = function () { flash('已複製'); };
      try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(t).then(done, fallback); return; } } catch (e) { /* 略過 */ }
      fallback();
      function fallback() {
        var ta = document.createElement('textarea'); ta.value = t; ta.style.cssText = 'position:fixed;opacity:0;top:0;left:0'; document.body.appendChild(ta); ta.select();
        try { document.execCommand('copy'); done(); } catch (e) { flash('沒辦法複製'); } ta.remove();
      }
    }
    var speakAudio = null;
    function speak(ch, text) {
      try { if (speakAudio) { speakAudio.pause(); speakAudio = null; } window.speechSynthesis && window.speechSynthesis.cancel(); } catch (e) { /* 略過 */ }
      try { var T = window.top; if (T && T.YWAudioUnlock) T.YWAudioUnlock(); } catch (e) { /* 略過 */ }
      var vo = (ch && ch.data && ch.data.voice) || { provider: 'browser' };
      var browser = function () {
        if (!window.speechSynthesis) { flash('這個瀏覽器不能朗讀'); return; }
        // 只說原文的角色：用那個語言的系統語音念原文（字幕不念）
        var nl = nlOf(ch), u = new SpeechSynthesisUtterance(text); u.lang = (nl && nl.bcp) || vo.language || 'zh-TW'; u.rate = +vo.rate || 1; u.pitch = +vo.pitch || 1;
        var vs = window.speechSynthesis.getVoices() || [], pre = u.lang.slice(0, 2).toLowerCase();
        var v = vs.filter(function (x) { return x.name === vo.browserVoice && (!nl || String(x.lang).toLowerCase().indexOf(pre) === 0); })[0], N = null; if (v) u.voice = v;
        try { N = window.top.YWSay || null; } catch (e) { N = null; }
        // 沒選裝置聲音：挑最自然、同一種語言、同性別的聲音（外殼的 YWSay）；拿不到就照舊
        if (N && N.fit) N.fit(u, { who: ch, voices: vs }); else if (!v && nl) { v = vs.filter(function (x) { return String(x.lang).toLowerCase().indexOf(pre) === 0; })[0]; if (v) u.voice = v; }
        window.speechSynthesis.speak(u);
      };
      if (!ch || vo.provider === 'browser') { browser(); return; }
      var host = W.host;
      (host && host.fetch ? host.fetch.bind(host) : window.fetch.bind(window))('/api/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: text, characterId: ch.id }) })
        .then(function (r) { return r.status === 200 ? r.blob() : null; }).then(function (b) {
          if (!b) { browser(); return; }
          var u = URL.createObjectURL(b); speakAudio = new Audio(u); speakAudio.onended = function () { URL.revokeObjectURL(u); };
          speakAudio.play().catch(function () { browser(); });
        }).catch(browser);
    }
    function confirmSheet(title, body, okLabel, bad, then) {
      openSheet('<div class="xm-peek"><b>' + esc(title) + '</b><p>' + esc(body) + '</p></div><div class="xm-row"><button type="button" class="xm-btn" data-xm="close" data-first>取消</button><button type="button" class="xm-btn ' + (bad ? 'bad' : 'p') + '" data-xm="ok">' + esc(okLabel) + '</button></div>', title, function (k) { if (k === 'ok') { closeSheet(); then(); } });
    }
    function manageBranches(who) {
      const current=convOf(who);
      if (!current || current.type!=='direct') return;
      const candidates=Object.values(live().convOf).filter(c=>c.type==='direct'&&c.members[0]===current.members[0]);
      const byId=new Map(candidates.map(c=>[c.id,c]));
      function origin(c) {
        const seen=new Set();
        while (byId.has(c.settings?.branchOf)&&!seen.has(c.id)) {
          seen.add(c.id);
          c=byId.get(c.settings.branchOf);
        }
        return c.id;
      }
      const rootId=origin(current);
      const rows=candidates.filter(c=>origin(c)===rootId).sort((a,b)=>Number(b.id===rootId)-Number(a.id===rootId));
      const html=rows.map((c,index)=>{
        const parent=byId.get(c.settings?.branchOf);
        const label=(c.id===current.id?'目前 · ':'')+(parent?'':'原對話 · ')+c.title;
        return '<section class="xm-peek"><b>'+esc(label)+'</b>'+
          (parent?'<p>來自 '+esc(parent.title)+'</p>':'')+
          '<div class="xm-row">'+(c.id===current.id?'':'<button class="xm-btn" data-xm="switch" data-index="'+index+'">切換</button><button class="xm-btn" data-xm="compare" data-index="'+index+'">比較</button>')+
          (parent?'<button class="xm-btn" data-xm="rename" data-index="'+index+'">重新命名</button>':'')+'</div></section>';
      }).join('');
      const panel=openSheet('<h3>管理分支</h3>'+html+'<button class="xm-btn" data-xm="close">關閉</button>','管理分支',async (action,btn)=>{
        const target=rows[Number(btn.dataset.index)];
        if (!target||convOf(who)?.id!==current.id||inst.state.who!==who) return;
        if(action==='compare'){
          if (btn.disabled) return;
          btn.disabled=true;
          btn.textContent='比較中…';
          try{
            const result=await api('/api/conversations/'+encodeURIComponent(current.id)+'/compare/'+encodeURIComponent(target.id),
              {signal:roomSignal()});
            if (sheet!==panel || inst.state.who!==who || convOf(who)?.id!==current.id) return;
            const {common,left,right}=result;
            function column(title,part){
              return '<section><b>'+esc(title)+' · '+part.total+' 則</b>'+
                (part.lines.length?part.lines.map((line,j)=>'<p>'+(common+j+1)+' · '+(line.mine?'你':'角色')+'<br>'+esc(line.text)+'</p>').join(''):'<p>沒有後續文字</p>')+'</section>';
            }
            const summary=common===left.total&&common===right.total?'可見文字完全相同':'從第 '+(common+1)+' 則開始不同';
            openSheet('<h3>分支比較</h3><p>'+summary+' · 略過相同的前 '+common+' 則</p>'+
              '<p>只比較可見文字，各顯示差異起點後最多 10 則。</p><div class="xm-compare">'+
              column(current.title,left)+column(target.title,right)+'</div><button class="xm-btn" data-xm="return">返回分支管理</button>',
              '分支比較',()=>manageBranches(who));
          } catch(err) {
            if (sheet!==panel || inst.state.who!==who || convOf(who)?.id!==current.id) return;
            btn.disabled=false;
            btn.textContent='比較';
            flash(err.message);
          }
          return;
        }
        if(action==='switch'){
          closeSheet();
          if(!inst.__openConv(target.id))flash('找不到此分支');
          return;
        }
        if(action!=='rename'||!target.settings?.branchOf)return;
        const title=prompt('新的分支名稱（最多 48 字）',target.title)?.trim();
        if(!title||title===target.title)return;
        if(title.length>48){flash('名稱請限制在 48 字以內');return;}
        btn.disabled=true;
        try{
          await api('/api/conversations/'+encodeURIComponent(target.id),{method:'PUT',body:{title}});
          await live().reload();
          if(sheet===panel&&inst.state.who===who)manageBranches(who);
        }catch(err){btn.disabled=false;flash(err.message);}
      });
    }
    function run(k, b, who, m, sid, txt, ch) {
      if(k==='branches')return manageBranches(who);
      var mid = sid ? encodeURIComponent(sid) : '';
      if (k === 'branch') {
        if (live()?.canBranch?.(m)===false) { flash('這則訊息無法建立分支'); return; }
        var name = prompt('分支名稱（最多 48 字）\n複製封存線後到此處的可見文字，保留原對話。共用角色記憶，副本不重複納入記憶。');
        if (!name?.trim()) return;
        closeSheet();
        if (!live()?.saveBranch) { flash('聊天元件尚未就緒，請重新開啟聊天'); return; }
        live().saveBranch(who,sid,name.trim(),true);
        return;
      }
      if (k === 'react') {
        var r = b.getAttribute('data-r'), cur = m.reacts && m.reacts.user;
        closeSheet();
        api('/api/messages/' + mid + '/react', { body: { emoji: cur === r ? null : r } }).catch(function (e) { flash('沒有成功：' + e.message); });
        return;
      }
      if (k === 'var') {
        var vv = +b.getAttribute('data-v');
        // This menu and its actions are bound to the outgoing version's message ID.
        closeSheet();
        api('/api/turns/' + encodeURIComponent(m.turn) + '/variant', { body: { variant: vv } })
          .then(function () { return reload(who); }).catch(function (e) { flash('換不了：' + e.message); });
        return;
      }
      if (/^x-/.test(k)) { var ext = (inst.__xmExt || []).filter(function (x) { return 'x-' + x.key === k; })[0]; if (ext) ext.run({ who: who, m: m, sid: sid, txt: txt, ch: ch, mine: m.from === 'me' }); return; }
      if (inst.__xops && typeof inst.__xops[k] === 'function' && /^(part|multi|upto|info|cont|mem|nomem|shot)$/.test(k)) { inst.__xops[k]({ who: who, m: m, sid: sid, txt: txt, ch: ch }); return; }
      if (k === 'quote') {
        closeSheet();
        replyTo(m,who,sid,txt,ch);
        return;
      }
      if (k === 'draft-share') { shareDraft(who,m); return; }
      if (k === 'copy') { closeSheet(); copyText(txt); return; }
      if (k === 'fwd') { forward(who, m, m.sub ? txt + '（' + m.sub + '）' : txt, ch); return; }
      if (k === 'pin') { togglePin(who, m, sid, txt); return; }
      if (k === 'rel') { closeSheet(); openSearch(keyPhrase(m.sub || txt)); return; }
      if (k === 'speak') { closeSheet(); speak(ch, txt); tutE('voice_read'); return; }
      if (k === 'tr') { translate(txt, m.sub); return; }
      if (k === 'subs') {
        closeSheet(); var off = !subsHidden(ch); setSubsHidden(ch, off);
        flash(off ? (ch && ch.name ? ch.name + '的訊息' : 'TA 的訊息') + '先只看原文；長按訊息或到聊天設定可以再打開' : '顯示中文字幕');
        try { inst.setState({}); } catch (e) { /* 略過 */ }
        return;
      }
      if (k === 'fav') {
        closeSheet();
        // 語音訊息收成「語音」：收藏夾畫成語音條（播放、波形、秒數），可以直接播
        var fv = m.voice ? { kind: 'voice', dur: m.voice.dur, raw: m.voice.raw || m.voice.tx, audio: m.voice.audio } : {};
        var F = window.WarmthFavorites, ok = F && F.add(Object.assign({ text: m.sub ? txt + '\n（' + m.sub + '）' : txt, from: m.from === 'me' ? 'me' : 'char', charId: ch && ch.id, charName: ch && ch.name, at: m.ts, messageId:sid }, fv));
        if (sid && m.from !== 'me') api('/api/messages/' + mid + '/keep', { body: {} }).catch(function () {});
        flash(ok ? '已收藏，在「收藏夾」可以看到' : F ? F.lastError || '這則已經收藏過了' : '收藏夾還沒載入，再試一次');
        if (ok) tutE('message_favorited');
        return;
      }
      if (k === 'book') { closeSheet(); api('/api/messages/' + mid + '/quote', { body: {} }).then(function () { flash('已收進摘句本'); }, function (e) { flash(e.message); }); return; }
      if (k === 'redo') {
        closeSheet(); flash('TA 重新想一下…舊的那版會留著，回覆下方可以左右翻'); tutE('reply_regenerated');
        api('/api/turns/' + encodeURIComponent(m.turn) + '/regenerate', { body: {} }).catch(function (e) { flash('沒辦法重說：' + e.message); });
        return;
      }
      if (k === 'ooc') { ooc(m, mid); return; }
      if (k === 'report') { report(m, txt, ch); return; }
      if (k === 'edit') { edit(m, mid, who); return; }
      if (k === 'recall') {
        closeSheet();
        api('/api/messages/' + mid + '/recall', { body: {} }).then(function () { flash('已撤回'); }, function (e) { flash(e.message); });
        return;
      }
      if (k === 'resend') { closeSheet(); if (inst.__resend) inst.__resend(who, m.id).then(function () { flash('重新送出了'); }, function (e) { flash('還是沒送出：' + e.message); }); return; }
      if (k === 'back') {
        confirmSheet('回溯到這裡？', '這則之後的訊息都會刪掉，TA 也會忘記之後聊過、記下的事。之前的不受影響。', '回溯', true, function () {
          api('/api/messages/' + mid + '/rollback', { body: {} }).then(function (r) { flash('已回溯' + (r && r.removed ? '，移除了 ' + r.removed + ' 則' : '')); return reload(who); }, function (e) { flash(e.message); });
        });
        return;
      }
      if (k === 'del') {
        confirmSheet('刪除這則訊息？', '只會刪掉這一則，刪了就找不回來。', '刪除', true, function () {
          api('/api/messages/' + mid, { method: 'DELETE' }).then(function () { flash('已刪除'); }, function (e) { flash(e.message); });
        });
      }
    }
    // 檢舉 AI 回覆：送到官方的回報管道（/llm/feedback，kind=report），營運方在後台看；沒登入或連不到就先存在這台，
    // 「錯誤回報與建議」打開時會自動補送（同一個 warmth.feedback.queue）。送出後問要不要順便刪掉這一則。
    function report(m, txt, ch) {
      var R = [['sexual', '色情或性暗示'], ['minor', '涉及未成年'], ['hate', '仇恨、歧視或騷擾'], ['harm', '自傷、暴力或危險行為'], ['illegal', '違法內容'], ['other', '其他']];
      openSheet('<div class="xm-peek"><b>檢舉這則 AI 回覆</b><p>這是 AI 生成的內容。選一個原因，我們會人工檢查並調整過濾。</p></div><div class="xm-chips">' +
        R.map(function (r, i) { return '<button type="button" class="xm-chip" data-xm="r" data-v="' + r[0] + '"' + (i === 0 ? ' data-first' : '') + '>' + r[1] + '</button>'; }).join('') + '</div>' +
        '<label class="xm-fld"><span>補充（選填）</span><input type="text" maxlength="200" data-in="note"></label>', '檢舉', function (k, b) {
          if (k !== 'r') return;
          var lab = b.textContent, note = (sheet && sheet.querySelector('[data-in="note"]') || {}).value || '';
          closeSheet();
          var requestId = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
          var payload = { requestId: requestId, kind: 'report', title: '檢舉 AI 回覆：' + lab, page: 'Main',
            body: '原因：' + lab + (note ? '\n補充：' + note : '') + '\n角色：' + ((ch && ch.name) || 'TA') + (m.sid ? '（' + m.sid + '）' : '') + '\n內容：' + String(txt || '').slice(0, 1500) };
          var T = window; try { if (window.top && window.top.document) T = window.top; } catch (e) { T = window; }
          var OF = T.YWOfficial;
          var reportOwner = OF?.accountId;
          var reportQueue = 'warmth.feedback.queue' + (reportOwner ? '.' + reportOwner : '');
          function keep() {
            try {
              var q = JSON.parse(localStorage.getItem(reportQueue) || '[]');
              if (!Array.isArray(q) || q.length >= 10) throw new Error('待送回報已滿');
              q.push(Object.assign({ at: Date.now() }, payload));
              localStorage.setItem(reportQueue, JSON.stringify(q));
            } catch {
              flash('檢舉未送出，也無法存入本機，請稍後重試。');
              return;
            }
            after(reportOwner ? '下次用同一帳號開啟回報頁會補送。' : '已存在這台裝置，請登入後到「我的回報」確認補送。');
          }
          // 檢舉只進入回報流程。不要把檢舉備註再交給角色模型或觸發重寫。
          var after = function (msg) {
            if (!m.sid) { flash(msg); return; }
            confirmSheet(msg, '要不要順便把這則回覆從聊天裡刪掉？刪了就找不回來。', '刪除這則', true, function () {
              api('/api/messages/' + encodeURIComponent(m.sid), { method: 'DELETE' }).then(function () { flash('已刪除'); }, function (e) { flash(e.message); });
            });
          };
          if (OF && OF.base && OF.signedIn && OF.feedback) OF.feedback(payload).then(function () { after('已送出檢舉，謝謝你'); }, keep);
          else keep();
        });
    }
    function ooc(m, mid) {
      var R = [['too_warm', '太熱情'], ['too_cold', '太冷'], ['wrong_voice', '不會這樣說話'], ['other', '其他']];
      openSheet('<div class="xm-peek"><b>這句不像 TA？</b><p>選擇原因後，模型會在這段對話重新生成回覆，可能使用額度。補充只在這段對話使用，請避免填入個資。</p></div><div class="xm-chips">' +
        R.map(function (r, i) { return '<button type="button" class="xm-chip" data-xm="r" data-v="' + r[0] + '"' + (i === 0 ? ' data-first' : '') + '>' + r[1] + '</button>'; }).join('') + '</div>' +
        '<label class="xm-fld"><span>補充（選填）</span><input type="text" maxlength="120" data-in="note" placeholder="例如：TA 平常不會用這麼多驚嘆號"></label>', '不像 TA', function (k, b) {
          if (k !== 'r') return;
          var note = (sheet && sheet.querySelector('[data-in="note"]') || {}).value || '';
          closeSheet();
          api('/api/messages/' + mid + '/ooc', { body: { reason: b.getAttribute('data-v'), note: note } }).then(function () { flash('已記在這段對話'); }, function (e) { flash(e.message); });
        });
    }
    // Only the reviewed plain text is handed to the operating system.
    // Never pick a recipient, read another app, or send on the user's behalf.
    function shareDraft(who,m) {
      const owner=W.draftOwner(), room=convOf(who)?.id;
      const supported=typeof navigator.share==='function';
      const editor=openSheet('<div class="xm-peek"><b>分享草稿</b><p>確認文字與個人資料後，再選擇要分享的應用程式與收件人。'+
        (supported?'':'此瀏覽器不支援系統分享，可複製後貼上。')+'</p></div>'+
        '<textarea class="xm-ta" aria-label="草稿內容" data-in="share" data-first="end" rows="6">'+esc(m.text)+'</textarea>'+
        '<p role="status" class="xm-note"></p><div class="xm-row"><button type="button" class="xm-btn" data-xm="close">取消</button>'+
        '<button type="button" class="xm-btn" data-xm="draft-copy">複製</button>'+
        (supported?'<button type="button" class="xm-btn p" data-xm="draft-send">開啟分享</button>':'')+'</div>',
        '分享草稿',async (key,button)=>{
          if (sheet!==editor || W.draftOwner()!==owner || !W.isCurrentProfile() || convOf(who)?.id!==room) return;
          const text=editor.querySelector('[data-in=share]').value.trim(), status=editor.querySelector('[role=status]');
          if (!text) {status.textContent='請先輸入文字';return;}
          if (key==='draft-copy') {copyText(text);return;}
          if (key!=='draft-send' || button.disabled) return;
          button.disabled=true;
          try {
            await navigator.share({text});
            if (sheet===editor) closeSheet();
          } catch (error) {
            status.textContent=error.name==='AbortError'?'已取消，草稿仍在這裡。':'這台裝置無法開啟分享，請改用複製。';
          } finally {button.disabled=false;}
        });
    }
    function edit(m, mid, who) {
      const revision=m.from==='npc', conversationId=convOf(who)?.id;
      // 這則帶著悄悄話（chat-whisper.js）：多一格可以一起改；清空＝拿掉悄悄話
      var wh = m.wh && m.wh.t ? String(m.wh.t) : '';
      var el = openSheet('<div class="xm-peek"><b>' + (revision ? '編輯回覆' : m.files ? '編輯文件下面那句話' : '編輯訊息') + '</b><p>' + (m.files ? '檔案不會變。' : '') + (revision?'將這輪純文字另存為新版本，標記「由你編輯」，不納入記憶。長按回覆可切換回原版。':'若後面還有可見的私聊文字，修改正文時會將編輯前的文字對話另存為分支。') + '</p></div><textarea class="xm-ta" data-in="t" data-first="end" rows="4" maxlength="4000">' + esc(m.text || '') + '</textarea>' +
        (wh ? '<label class="xm-fld xm-whf"><span>悄悄話（只有 TA 看得到；清空就是拿掉）</span><textarea class="xm-ta" data-in="wh" rows="2" maxlength="300">' + esc(wh) + '</textarea></label>' : '') +
        '<div class="xm-row"><button type="button" class="xm-btn" data-xm="close">取消</button><button type="button" class="xm-btn p" data-xm="save">儲存</button></div>', '編輯訊息', function (k, button) {
          if (k !== 'save' || button.disabled || sheet!==el) return;
          var t = String((sheet.querySelector('[data-in="t"]') || {}).value || '').trim(), wEl = sheet.querySelector('[data-in="wh"]');
          if (!t && !m.files) { flash('內容不能是空的'); return; }
          var body = { text: t };
          if (wEl) body.whisper = String(wEl.value || '').replace(/\s+/g, ' ').trim();
          const visit=roomTurn;
          button.disabled=true;
          button.textContent='儲存中…';
          const fields=el.querySelectorAll('textarea');
          fields.forEach(field=>field.readOnly=true);
          const request=revision ? api('/api/messages/'+mid+'/revision',{body:{text:t,previous:m.text,conversationId}})
            : api('/api/messages/'+mid,{method:'PUT',body});
          request.then(function (saved) {
            if (W.isCurrentProfile?.()===false) return;
            if (typeof saved?.branchId==='string')
              live()?.reload().catch(()=>{ if(visit===roomTurn)flash('分支已儲存，請重新整理清單'); });
            if (visit!==roomTurn) return;
            if (revision) {
              if (sheet!==el || convOf(who)?.id!==conversationId) return;
              closeSheet();
              flash(t===m.text?'已保留原文':'已存為第 '+(saved.variant+1)+' 版');
              reload(who).catch(()=>flash('已儲存，請重新開啟對話'));
              return;
            }
            if(sheet===el)closeSheet();
            if (saved?.branchId) {
              flash('已編輯，原對話已保存在「編輯前」分支');
              return;
            }
            flash(wEl && !body.whisper && wh ? '已編輯，悄悄話拿掉了' : '已編輯');
          }, function (err) {
            if (visit!==roomTurn || W.isCurrentProfile?.()===false) return;
            if(sheet!==el){flash('編輯未儲存');return;}
            fields.forEach(field=>field.readOnly=false);
            button.disabled=false;
            button.textContent='重試儲存';
            let status=el.querySelector('[role=alert]');
            if(!status){
              status=document.createElement('p');
              status.setAttribute('role','alert');
              button.parentNode.before(status);
            }
            status.textContent=err.message||'未能儲存，請重試。';
            fields[0].focus();
          });
        });
    }

    // ---------- 轉發、置頂、搜尋相關 ----------
    function keyPhrase(t) { var runs = String(t).match(/[\u4e00-\u9fffA-Za-z0-9]{2,}/g) || []; runs.sort(function (a, b) { return b.length - a.length; }); return (runs[0] || String(t).slice(0, 6)).slice(0, 8); }
    function forward(who, m, txt, ch) {
      api('/api/conversations').then(function (convs) {
        var cur = convOf(who), list = (Array.isArray(convs) ? convs : []).filter(function (c) { return (c.type === 'direct' || c.type === 'group') && (!cur || c.id !== cur.id); });
        var L = live(), nm = function (c) { if (c.type === 'group') return c.title || '群組'; var k = null; if (L && L.convOf) Object.keys(L.convOf).forEach(function (x) { if (L.convOf[x] && L.convOf[x].id === c.id) k = x; }); var cc = k ? chOf(k) : null; var bn = c.settings && c.settings.branchOf ? ' · ' + c.title : ''; return ((cc && cc.name) || c.title || '聊天') + (cc ? bn : ''); };
        openSheet('<div class="xm-peek"><b>轉發給…</b><p>' + esc(txt.slice(0, 80)) + '</p></div><div class="xm-results">' + (list.length ? list.map(function (c) { return '<button type="button" class="xm-hit" data-xm="to" data-id="' + esc(c.id) + '"><span><b>' + esc(nm(c)) + '</b><em>' + (c.type === 'group' ? '群組' : '私聊') + '</em></span></button>'; }).join('') : '<p class="xm-wait">沒有其他聊天可以轉發</p>') + '</div>', '轉發', function (k, b) {
          if (k !== 'to') return;
          var from = (ch && ch.name) || 'TA', whoS = m.from === 'me' ? '我' : from;
          closeSheet();
          // 帶著文件的訊息：連檔案的內容一起轉，不是只轉檔名
          var to = '/api/conversations/' + encodeURIComponent(b.getAttribute('data-id')) + '/messages', tag = '［轉發自和' + from + '的聊天］' + whoS + '：';
          (m.files && m.sid ? api('/api/messages/' + encodeURIComponent(m.sid) + '/files').then(function (r) { return api(to, { body: { text: tag + String(m.text || ''), files: r.files.map(function (f) { return { name: f.name, kind: f.kind, size: f.size, total: f.total, text: f.text }; }) } }); }) : api(to, { body: { text: tag + txt } })).then(function () { flash('已轉發'); }, function (e) { flash('轉發失敗：' + e.message); });
        });
      });
    }
    function pinsOf(who) { var c = convOf(who); return (c && c.settings && c.settings.pins) || []; }
    function isPinned(who, sid) { return pinsOf(who).some(function (p) { return p.id === sid; }); }
    function togglePin(who, m, sid, txt) {
      var c = convOf(who); if (!c) return;
      var pins = pinsOf(who).slice(), on = pins.some(function (p) { return p.id === sid; });
      pins = on ? pins.filter(function (p) { return p.id !== sid; }) : [{ id: sid, text: txt.slice(0, 120), from: m.from, at: m.ts }].concat(pins).slice(0, 10);
      closeSheet();
      api('/api/conversations/' + encodeURIComponent(c.id), { method: 'PUT', body: { settings: { pins: pins } } }).then(function (r) {
        c.settings = (r && r.settings) || Object.assign({}, c.settings, { pins: pins });
        flash(on ? '已取消置頂' : '已置頂到聊天上方'); paintPin();
      }, function (e) { flash(e.message); });
    }
    var pinBar = document.createElement('button');
    pinBar.type = 'button'; pinBar.className = 'xm-pinbar'; pinBar.hidden = true;
    root.appendChild(pinBar);
    function paintPin() {
      var s = inst.state || {}, pins = s.view === 'chat' ? pinsOf(s.who) : [];
      if (!pins.length) { hide(pinBar, true); return; }
      var p = pins[0], ch = chOf(s.who);
      put(pinBar, '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + IC.pin + '"/></svg><span><b>' + esc(p.from === 'me' ? '你' : (ch && ch.name) || 'TA') + '</b>' + esc(p.text) + '</span>' + (pins.length > 1 ? '<em>' + pins.length + '</em>' : ''));
      var pl = '置頂訊息：' + p.text; if (pinBar.getAttribute('aria-label') !== pl) pinBar.setAttribute('aria-label', pl);
      hide(pinBar, false);
      var below = !banner.hidden; if (pinBar.classList.contains('below') !== below) pinBar.classList.toggle('below', below);
    }
    pinBar.addEventListener('click', function () {
      var s = inst.state || {}, pins = pinsOf(s.who), ch = chOf(s.who);
      openSheet('<div class="xm-peek"><b>置頂訊息</b><p>長按訊息可以置頂或取消</p></div><div class="xm-results">' + pins.map(function (p) { return '<div class="xm-hit"><span><b>' + esc(p.from === 'me' ? '你' : (ch && ch.name) || 'TA') + '</b><em><button type="button" class="xm-unpin" data-xm="un" data-id="' + esc(p.id) + '">取消置頂</button></em></span><p>' + esc(p.text) + '</p></div>'; }).join('') + '</div>', '置頂訊息', function (k, b) {
        if (k !== 'un') return; var c = convOf(s.who), id = b.getAttribute('data-id'), np = pins.filter(function (x) { return x.id !== id; });
        api('/api/conversations/' + encodeURIComponent(c.id), { method: 'PUT', body: { settings: { pins: np } } }).then(function (r) { c.settings = (r && r.settings) || Object.assign({}, c.settings, { pins: np }); closeSheet(); paintPin(); });
      });
    });


    // ---------- 翻譯（用預設的 AI；沒有 AI 時說明） ----------
    // The inbox and normal messages never fetch the Japanese reader.
    // Keep the same disclosure node when it loads, so switching the
    // translation can remove it even while the request is still pending.
    if (!window.WarmthReading) window.WarmthReading = function offer(box,text) {
      if (!box || !/[ぁ-ヿ一-鿿]/.test(text)) return;
      const panel=document.createElement('details');
      panel.style.margin='8px 0';
      panel.innerHTML='<summary>日文振假名 · 詞典參考</summary><div role="status"></div>';
      box.after(panel);
      const note=panel.lastChild;
      let loading=false;
      panel.ontoggle=async function () {
        if (loading || !panel.open || !panel.isConnected || !W.isCurrentProfile()) return;
        loading=true;
        note.textContent='讀取日文讀音工具…';
        if (window.WarmthReading===offer) {
          const ready=W.loadScript('ja-reading.js');
          const script=document.querySelector('script[data-wos-src="ja-reading.js"]');
          if (!await ready) script?.remove();
        }
        loading=false;
        if (!panel.isConnected || !box.isConnected || !W.isCurrentProfile()) return;
        if (window.WarmthReading===offer) {
          note.textContent='讀音工具無法載入，收合後可重試。';
          return;
        }
        window.WarmthReading(box,text,panel);
      };
      return panel;
    };
    var TL = [['zh-Hant', '繁體中文'], ['en', 'English'], ['ja', '日本語'], ['ko', '한국어'], ['zh-Hans', '简体中文']];
    function uiLang() { try { return (window.WarmthI18n && window.WarmthI18n.lang()) || localStorage.getItem('warmth.lang') || 'zh-Hant'; } catch (e) { return 'zh-Hant'; } }
    function guessLang(t) { return /[぀-ヿ]/.test(t) ? 'ja' : /[가-힯]/.test(t) ? 'ko' : /[一-鿿]/.test(t) ? 'zh' : 'en'; }
    function translate(txt, sub) {
      var src = guessLang(txt), ui = uiLang(), def = (src === 'zh' && /^zh/.test(ui)) || src === ui ? 'en' : ui;
      if (src === 'en' && def === 'en') def = 'zh-Hant';
      var sequence = 0, targetReading;
      def = window.WarmthLanguages?.get('target') || def;
      var paint = function (target, body) {
        return '<div class="xm-peek"><b>原文</b>' + (Array.from(txt).length > 2000 ? '（AI 僅翻譯前 2000 字）' : '') + '<p style="max-height:22vh;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere" tabindex="0" dir="auto">' + esc(txt) + '</p></div><div class="xm-chips">' + TL.map(function (l) { return '<button type="button" class="xm-chip" data-xm="to" data-v="' + l[0] + '" aria-pressed="' + (l[0] === target) + '">' + l[1] + '</button>'; }).join('') + '</div>' +
          '<b data-tr-label>譯文</b><div dir="auto" class="xm-tr" aria-live="polite">' + body + '</div><div class="xm-row"><button type="button" class="xm-btn" data-xm="close">關閉</button><button type="button" class="xm-btn p" data-xm="cp">複製譯文</button></div>';
      };
      var result = '';
      var go = function (target) {
        sheet.querySelector('.xm-tr').innerHTML = '<span class="xm-wait">翻譯中…</span>';
        sheet.querySelectorAll('[data-xm="to"]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-v') === target)); });
        var me = sheet, name = (TL.filter(function (l) { return l[0] === target; })[0] || TL[0])[1];
        targetReading?.remove();
        var request = ++sequence, box = me.querySelector('.xm-tr');
        result = '';
        box.lang = target;
        box.previousElementSibling.textContent = (sub && target === 'zh-Hant' ? '現有字幕 · ' : '譯文 · ') + name;
        function active() { return sheet === me && request === sequence && box === me.querySelector('.xm-tr'); }
        if (sub && target === 'zh-Hant') { result = String(sub); me.querySelector('.xm-tr').textContent = result; return; }   // 已經有中文字幕：不用再花一次翻譯
        noAI().then(function (mock) {
          if (!active()) return;
          if (mock == null) { box.textContent = '無法確認 AI 設定，請稍後再試。'; return; }
          if (mock) { me.querySelector('.xm-tr').innerHTML = '<span class="xm-wait">翻譯要用 AI。目前還沒設定 AI，到「我的 → 連線與服務 → AI 設定」設好就能翻譯。</span>'; return; }
          return api('/api/ai/design', { body: { system: '你是專業翻譯。把使用者給的聊天訊息翻譯成' + name + '，保留語氣、表情符號與口語感。只輸出譯文，不要解釋，不要加引號。', prompt: Array.from(txt).slice(0, 2000).join(''), maxTokens: 900 } }).then(function (r) {
            if (!active()) return;
            result = String(r && r.text || '').trim();
            box.textContent = result || '（沒有翻出來，再試一次）';
            if (target === 'ja' && result) targetReading = window.WarmthReading?.(box,result);
          });
        }).catch(function (e) { if (active()) box.innerHTML = '<span class="xm-wait">翻譯失敗：' + esc(e.message) + '</span>'; });
      };
      openSheet(paint(def, ''), '翻譯', function (k, b) {
        if (k === 'to') go(b.getAttribute('data-v'));
        else if (k === 'cp') { if (result) copyText(result); else flash('還沒有譯文'); }
      });
      window.WarmthReading?.(sheet.querySelector('.xm-peek p'),txt);
      go(def);
    }

    // ---------- 沒有 AI：聊天室上方明說 ----------
    // Loaded on demand. Older cached adapters may not expose the shared read.
    function noAI() {
      return inst.__aiConfigured ? inst.__aiConfigured().then(enabled => enabled == null ? null : !enabled) :
        api('/api/providers').then(r => r?.active?.provider === 'mock', () => null);
    }
    var banner = document.createElement('div');
    banner.className = 'xm-banner'; banner.hidden = true; banner.setAttribute('role', 'status');
    banner.innerHTML = '<i aria-hidden="true"></i><span><b>示範模式</b> · 尚未設定 AI</span><button type="button" data-ban="go">設定</button><button type="button" data-ban="x" aria-label="先不要">✕</button>';
    root.appendChild(banner);
    var bannerOff = false; try { bannerOff = sessionStorage.getItem('xm.banner.off') === '1'; } catch (e) { bannerOff = false; }
    banner.addEventListener('click', function (e) {
      var b = e.target.closest('[data-ban]'); if (!b) return;
      if (b.getAttribute('data-ban') === 'go') { try { W.go('AI.html'); } catch (er) { flash('到「我的 → 連線與服務 → AI 設定」設定'); } }
      else { bannerOff = true; banner.hidden = true; try { sessionStorage.setItem('xm.banner.off', '1'); } catch (er) { /* 略過 */ } }
    });
    function checkBanner() {
      var s = inst.state || {};
      if (bannerOff || s.view !== 'chat') { hide(banner, true); return; }
      noAI().then(function (mock) {
        if (mock != null && W.isCurrentProfile()) hide(banner, !mock || bannerOff || (inst.state || {}).view !== 'chat');
      });
    }

    window.addEventListener('storage', function (e) {
      if (!e.key || e.key === 'warmth.ai.rev') {
        hide(banner, true);
        if (barTimer) checkBanner();
      }
    });

    // ---------- 聊天設定（資料卡）：回覆風格、TA 用哪個模型、記得多少對話、主動找你 ----------
    var MODES = [['chat', '閒聊', '20–80 字，像傳訊息'], ['face', '面對面', '80–200 字，有動作神情'], ['novel', '小說', '250–450 字'], ['long', '長篇', '700–1000 字']];
    var CTX = [[20, '20 則'], [40, '40 則（預設）'], [60, '60 則'], [80, '80 則'], [120, '120 則']];
    var PRO = [['off', '不主動'], ['low', '偶爾'], ['normal', '一般'], ['more', '常常']];

    // 主動訊息「常常」（每天 6 次，超過 4 次＝高頻率）是會員功能：等級問官方後端（YWOfficial.quota），沒接、沒登入、問不到就不擋
    var proTier = null;
    function loadTier() {
      var OF = null; try { OF = window.top.YWOfficial; } catch (e) { OF = null; }
      if (!OF || !OF.base || !OF.quota || !OF.signedIn) return Promise.resolve(null);
      return OF.quota().then(function (q) { if (q && q.tier) proTier = q; return proTier; }, function (e) { console.warn('[聊天設定] 查不到會員等級，主動訊息先不擋', e && e.message); return null; });
    }
    // 回覆風格和「聊天長度」（餘溫官方模型照它算字數、扣額度）差太多：閒聊／面對面卻選了劇情、長篇模式，
    // TA 會被要求寫上千字卻擠進聊天泡泡，要等很久才出現。說清楚，給一顆改成「長篇」的按鈕（按了還是要按儲存）。
    function lenClash(mode) {
      var L = null; try { L = window.top.YWLen; } catch (e) { L = null; }
      if (!L || !L.get || !L.by || (mode !== 'chat' && mode !== 'face')) return '';
      var l = L.by(L.get());
      if (!l || !(l.min > 1000)) return '';
      var cur = (MODES.filter(function (x) { return x[0] === mode; })[0] || MODES[0]);
      return '<p class="xm-nlnote" data-lenclash>用餘溫官方模型時，「聊天長度」選的是' + esc(l.name) + '（' + l.min.toLocaleString('en-US') + '–' + l.max.toLocaleString('en-US') + ' 字），' +
        '但回覆風格是「' + cur[1] + '」（' + cur[2].split('，')[0] + '）：TA 要寫完一大段才會冒出來，也比較耗額度。想看長文，回覆風格建議改成「長篇」；想短短聊，到「聊天長度」改回日常。</p>' +
        '<div class="xm-chips"><button type="button" class="xm-chip" data-xm="set" data-k="mode" data-v="long">回覆風格改成長篇</button></div>';
    }
    function proLocked() { return !!(proTier && proTier.tier === 'free'); }
    function proItems() { return PRO.map(function (x) { return x[0] === 'more' && proLocked() ? [x[0], x[1] + '（會員）'] : x; }); }
    function proLevel(d) { d = d || {}; if (d.proactiveOff) return 'off'; var c = +d.proactiveDailyCap || 0; return c && c <= 2 ? 'low' : c >= 6 ? 'more' : 'normal'; }
    function styleLine(who, mode) {
      var st = null; try { st = window.YWWriteStyle.current(who); } catch (e) { st = null; }
      var nm = st ? String(st.name || '').replace(/\{name\}|\{\{char\}\}/gi, (chOf(who) || {}).name || '角色') : '不指定';
      return mode === 'chat' ? nm + '（閒聊時不套用）' : nm;
    }
    inst.__chatSettings = function (who, section) {
      var ch = chOf(who), conv = convOf(who);
      if (!ch || !conv) { flash('這段聊天還沒有接上'); return; }
      const owner = W.draftOwner(), roleId = ch.id, conversationId = conv.id;
      const valid = () => W.isCurrentProfile?.() !== false && owner === W.draftOwner() &&
        inst.state.who === who && chOf(who)?.id === roleId && convOf(who)?.id === conversationId;
      let onAction = k => {
        if (k === 'retry' && valid()) inst.__chatSettings(who, section);
      };
      const loading = openSheet('<p class="xm-wait" role="status">讀取聊天設定…</p>' +
        '<button type="button" class="xm-btn" data-xm="close">取消</button>', '讀取聊天設定', (...args) => onAction(...args));
      const content = loading.querySelector('.xm-card');
      // Link grants belong to the local role incarnation, never to the synced
      // conversation settings patch. Capture the lease before the async reads.
      let agent, identity, lease;
      try {
        agent = window.top.WarmthAgent;
        identity = window.top.YWRoleIdentity;
        lease = agent?.current() && identity?.lease(roleId);
      } catch {}
      const canEditAgent = () => {
        try {
          return sheet === loading && valid() && agent?.current() && identity === window.top.YWRoleIdentity &&
            lease?.current() && identity.allowsLink(roleId);
        } catch { return false; }
      };
      content.setAttribute('aria-busy','true');
      const request = new AbortController();
      loading.searchRequest = request;
      // Re-read this pair only. The conversation list can have an older
      // snapshot than a save made from another window or a branch.
      Promise.all([api('/api/providers', {signal:request.signal}).catch(() => null), loadTier(),
        api('/api/conversations/'+encodeURIComponent(conv.id),{signal:request.signal}),
        api('/api/characters/'+encodeURIComponent(ch.id),{signal:request.signal})]).then(function (rr) {
        if (sheet !== loading) return;
        if (!valid()) { closeSheet(); return; }
        const current = rr[2], role = rr[3];
        if (current?.id !== conv.id || current?.type !== 'direct' || current.members?.[0] !== ch.id ||
            role?.id !== ch.id || !role.data) throw Error('角色與對話不符');
        var pr = rr[0];
        var st = current.settings || {}, d = role.data, mm = d.model || {};
        ch = chOf(who); conv = convOf(who);
        // Keep the editable snapshot independent of subsequent live events.
        ch.data = {...d};
        conv.settings = {...st};
        inst.setState({});
        var nl0 = nlOf(ch), draft = { mode: st.mode || 'chat', ctx: Number(st.contextSize) || 40, callUser: d.speech?.callUser || '', compact: st.compactHistory === true ? 'on' : 'off', prov: mm.providerId || '', model: mm.model || '', pro: proLevel(d), nl: nl0 ? nl0.code : 'zh', subs: subsHidden(ch) ? 'off' : 'on', fit: d.speech && d.speech.fit === 'strict' ? 'strict' : 'std',
          // 連發、思路、選項卡、聯網搜索（chat-live.js；12/11）：存在對話的 settings，沒設定＝開／自動
          burst: st.burst === 'manual' || st.burst === 'off' ? st.burst : 'auto', think: st.think === false ? 'off' : 'on', memShow: st.memShow === false ? 'off' : 'on', typing: st.typing === 'whole' ? 'whole' : 'char', choices: st.choices === false ? 'off' : 'on', web: st.web === false ? 'off' : 'on',
          voiceMessages: st.voiceMessages === false ? 'off' : 'inherit', vkeep: inst.__voiceKeep && !inst.__voiceKeep() ? 'off' : 'on',
          os: st.os === false ? 'off' : 'on', ops: st.ops === false ? 'off' : 'on', quiet: st.noRecall === true ? 'iso' : st.quiet === true ? 'on' : 'off' };   // 內心獨白、記憶方式（chat-tidy.js、chat-channels.js）
        Object.assign(draft, {
          mirror: st.mirror === true, interrupt: st.interrupt === true, single: st.single === true,
          pace: st.pace ?? 65, gap: st.gap ?? 'auto'
        });
        const original = {...draft};
        const traits = [['detail','詳細程度',30],['casual','口語化',85],['humor','幽默',50],['warm','柔和',70],
          ['explore','延伸話題',45],['variety','用詞變化',75],['slang','網路用語',40],['stickers','表情包偏好',25]];
        const phrases = [['habit','口頭禪與標點'],['avoid','避免用詞'],['language','語言混用比例'],['terms','常用術語']];
        const dna = {style:0,emoji:true,...Object.fromEntries(traits.map(([key,,value])=>[key,value])),...d.natural};
        const initialDNA = JSON.stringify(dna);
        let expanded = false, advanced = false;
        function naturalPanel() {
          const toggle = (key,title,on,help='') => '<label class="xn-toggle"><span>'+title+(help?'<small>'+help+'</small>':'')+'</span><input type="checkbox" role="switch" data-xn="'+key+'" '+(on?'checked':'')+'></label>';
          const select = (key,title,value,items) => '<label class="xn-select">'+title+'<select data-xn="'+key+'">'+items.map(([v,label])=>'<option value="'+v+'" '+(value===v?'selected':'')+'>'+label+'</option>').join('')+'</select></label>';
          const range = ([key,title]) => '<label class="xn-range">'+title+'<input type="range" min="0" max="100" step="5" data-dna="'+key+'" value="'+Number(dna[key])+'"><output>'+Number(dna[key])+'%</output></label>';
          return '<details class="xn-card" '+(expanded?'open':'')+'><summary><span>自然交互<small>輸入鏡像 · 語言人格</small></span></summary>'+
            '<div class="xn-body"><h4>這段對話 · 日常聊天</h4>'+
            toggle('mirror','輸入預覽',draft.mirror,'逐句顯示公開文字，略過思路。預覽後才送出。')+
            toggle('interrupt','傳訊息時打斷回覆',draft.interrupt,'保留已送出的氣泡，取消尚未送出的部分。')+
            toggle('single','多氣泡',!draft.single)+
            select('pace','預覽速度',draft.pace,[[110,'慢慢寫'],[65,'自然'],[30,'快速']])+
            select('gap','氣泡間隔',draft.gap,[['auto','自動'],[0,'連續'],[450,'短暫停頓'],[1000,'1 秒'],[1800,'1.8 秒']])+
            '<h4>角色共用 · 語言人格</h4>'+
            select('style','說話風格',dna.style,['沿用角色','日常隨性','冷淡簡潔','幽默吐槽','溫和細膩','理性沉穩','活潑元氣'].map((v,i)=>[i,v]))+
            range(traits[0])+toggle('emoji','允許 Emoji',dna.emoji)+
            '<div class="xn-example"><small>語氣範例 · 今天買了杯奶茶</small><div></div>'+
            '<button type="button" class="xn-try">體驗輸入動效</button><small>本機範例，不傳送訊息。</small></div>'+
            '<details class="xn-advanced" '+(advanced?'open':'')+'><summary>進階語言偏好</summary>'+traits.slice(1).map(range).join('')+
            phrases.map(([key,title])=>'<label class="xm-fld"><span>'+title+'</span><input type="text" autocomplete="off" maxlength="60" data-dna="'+key+'" value="'+esc(dna[key])+'"></label>').join('')+
            '</details><button type="button" class="xm-btn" data-xm="natural-save">儲存聊天設定</button></div></details>';
        }
        var NLS = [['zh', '中文']].concat(NLO.map(function (c) { return [c, NLN[c][0]]; }));
        var list = (pr && pr.providers) || [];
        const unavailable = original.prov && !list.some(provider => provider.id === original.prov)
          ? [[original.prov, '保留原設定（目前無法使用）']] : [];
        var chips = function (name, items, cur) { return '<div class="xm-chips" role="group">' + items.map(function (x) { return '<button type="button" class="xm-chip" data-xm="set" data-k="' + name + '" data-v="' + x[0] + '" aria-pressed="' + (String(x[0]) === String(cur)) + '">' + esc(x[1]) + (x[2] ? '<small>' + esc(x[2]) + '</small>' : '') + '</button>'; }).join('') + '</div>'; };
        let editor;
        function agentSummary() {
          if (!canEditAgent()) return {};
          try {
            const prefs = agent.preferences(roleId);
            const {config: c, stopped, paused} = prefs;
            if (stopped) return {text:'所有角色已緊急停止', prefs};
            if (!agent.active(c)) {
              const status = c.until > 0 ? '授權已到期' : '尚未授權';
              return {text:status + (c.mode === 'observe' ? ' · 試查今天的行程' : ' · 選擇要用的工具'), prefs};
            }
            const hints = [agent.modes[c.mode] + '模式', c.grants.length + ' 項工具'];
            if (c.patrol.length && c.mode !== 'guide') hints.push(paused ? '巡檢暫停' : '巡檢 ' + c.patrol.length + ' 項');
            // A draft can outlive its grant. The explicit prefix keeps it local.
            return {text:hints.join(' · '), example:agent.example?.({...c,chat:false}), prefs};
          } catch { return {}; }
        }
        function agentEntry() {
          const {text, example = ''} = agentSummary();
          if (!text) return '';
          return '<button type="button" class="xm-agent-entry" data-xm="agent">' +
            '<span class="xm-agent-icon">' + ico('M10 13a5 5 0 0 0 7.1.1l3-3a5 5 0 0 0-7.1-7l-1.7 1.7M14 11a5 5 0 0 0-7.1-.1l-3 3a5 5 0 0 0 7.1 7l1.7-1.7') + '</span>' +
            '<span>智能代理 <em>餘溫 Link</em><small>' + esc(text) + '</small></span>' +
            ico('m9 6 6 6-6 6') + '</button>' +
            '<button type="button" class="xm-agent-example" data-xm="agent-example"' + (example ? '' : ' hidden') +
            '><span>' + esc(example) + '</span><b>填入草稿</b></button>';
        }
        function updateAgent() {
          const row = content.querySelector('[data-xm="agent"]');
          if (!row) return;
          const {text = '', example = '', prefs} = agentSummary();
          hide(row, !text);
          const summary = row.querySelector('small');
          if (summary.textContent !== text) summary.textContent = text;
          const hint = content.querySelector('[data-xm="agent-example"]');
          if (hint) {
            hide(hint, !example);
            if (hint.firstChild.textContent !== example) hint.firstChild.textContent = example;
          }
          if (!text && editor) editor.dismiss();
          else editor?.refresh(prefs);
        }
        var paint = function () {
          return '<div class="xm-peek"><b>聊天設定</b><p>自訂 ' + esc(ch.name) + ' 跟你聊天時的方式。</p></div>' +
            naturalPanel() + agentEntry() +
            '<label class="xm-fld" data-nickname>這位角色怎麼稱呼你（留空沿用個人資料）</label>' +
            '<div class="xm-sec">回覆風格</div>' + chips('mode', MODES, draft.mode) + lenClash(draft.mode) +
            // 文風（write-style.js）：寫成文章的回覆風格（面對面、小說、長篇）才會套用
            (window.YWWriteStyle ? '<div class="xm-sec">文風<em>' + esc(styleLine(who, draft.mode)) + '</em></div><div class="xm-row"><button type="button" class="xm-btn" data-xm="style">文風設定…</button></div>' : '') +
            '<div class="xm-sec">TA 用哪個模型</div>' +
            (list.length ? '<label class="xm-fld"><select data-in="prov">' + [['', '跟著預設（' + ((list.filter(function (x) { return x.id === pr.defaultId; })[0] || {}).name || '預設') + '）']].concat(unavailable, list.map(function (x) { return [x.id, (x.name || 'AI') + ' · ' + (x.model || '')]; })).map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[0] === draft.prov ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></label>'
              : '<p class="xm-wait">還沒有設定任何 AI。到「我的 → 連線與服務 → AI 設定」新增後就能讓 TA 用指定的模型。</p>') +
            '<div class="xm-sec">記得多少對話<em>越多越懂上下文，也越花用量</em></div>' + chips('ctx', CTX, draft.ctx) +
            '<div class="xm-sec">長對話節錄<em>閒聊時保留最近十段，較早文字超過八千字才節錄長文首尾。原始紀錄不變。</em></div>' + chips('compact', [['off','完整'],['on','節錄']], draft.compact) +
            '<div class="xm-sec">連發<em>' + (draft.burst === 'manual' ? '你傳完幾則按「說完了」，TA 才一起回' : draft.burst === 'off' ? '每則立即送出請求，多則訊息可能分開計費' : '通常等約 1 秒，句尾有問號或句號會更快。還在打字、傳圖或話沒說完時會多等一下。') + '</em></div>' + chips('burst', [['auto', '自動判斷'], ['manual', '按「說完了」才回'], ['off', '每則都回']], draft.burst) +
            '<div class="xm-sec">泡泡出現的方式<em>' + (draft.typing === 'whole' ? 'TA 的每一則一次整句出現' : 'TA 的字一個一個出來；語音、有中文對照的，和系統開了減少動態時整句出現') + '</em></div>' + chips('typing', [['char', '逐字'], ['whole', '整句']], draft.typing) +
            '<div class="xm-sec">思路<em>回覆上方折起來的「TA 心裡怎麼想、想起了什麼」</em></div>' + chips('think', [['on', '顯示'], ['off', '不要']], draft.think) +
            (draft.think !== 'off' ? '<div class="xm-sec">想起的記憶<em>' + (draft.memShow === 'off' ? 'TA 照樣記得、照樣會想，只是回覆上方不寫「想起了一段記憶」' : '回覆上方會寫「想起了幾段記憶」，點開看是哪幾段') + '</em></div>' + chips('memShow', [['on', '顯示'], ['off', '不顯示']], draft.memShow) : '') +
            '<div class="xm-sec">內心獨白<em>TA 沒說出口的那一句，折在泡泡下方，點一下才看得到</em></div>' + chips('os', [['on', '顯示'], ['off', '不要']], draft.os) +
            '<div class="xm-sec">這條對話的記憶<em>' + (draft.quiet === 'iso' ? 'TA 想不起別處的事，這裡聊的也不會帶出去。你說「記住這件事」會先出一張卡問你' : draft.quiet === 'on' ? 'TA 記得以前的事，接下來聊的不會留下來。你說「記住這件事」會先出一張卡問你' : 'TA 記得你們的事，這裡聊的也會記住') + '</em></div>' + chips('quiet', [['off', '會記住'], ['on', '只看不記'], ['iso', '完全隔離']], draft.quiet) +
            '<div class="xm-row"><button type="button" class="xm-btn" data-xm="memfile">記憶檔案</button><button type="button" class="xm-btn" data-xm="memsum">整理過去的聊天</button></div>' +
            (inst.__chapters ? '<div class="xm-sec">章節<em>聊得很長時把前面收成一章：TA 不再重讀原文，改成每一輪帶著一段提要</em></div><div class="xm-row"><button type="button" class="xm-btn" data-xm="chapters">看章節、封一章</button></div>' : '') +
            '<div class="xm-sec">角色發語音條<em>禁止後，TA 的語音回覆會改用文字。總開關在「我的 → 聊天與 AI」。</em></div>' +
            chips('voiceMessages', [['inherit','跟隨總開關'], ['off','禁止']], draft.voiceMessages) +
            (inst.__voiceKeep ? '<div class="xm-sec">你傳的語音<em>' + (draft.vkeep === 'on' ? '錄音留在這台裝置，點一下就能重聽。給 TA 的還是文字' : '送出後只留文字，不存錄音') + '。所有聊天共用這個設定</em></div>' + chips('vkeep', [['on', '保留原聲'], ['off', '只留文字']], draft.vkeep) : '') +
            '<div class="xm-sec">聊天主題<em>這間聊天室的背景、氣泡和配色</em></div><div class="xm-chips"><button type="button" class="xm-chip" data-xm="look">打開快速美化 ›</button></div>' +
            (inst.__voiceSkin ? '<div class="xm-sec">語音條樣式<em>語音訊息那一條的樣子：皮膚、角色色系，或自己調</em></div><div class="xm-chips"><button type="button" class="xm-chip" data-xm="vskin">' + esc(inst.__voiceSkinName ? inst.__voiceSkinName(who) : '選樣式') + ' ›</button></div>' : '') +
            '<div class="xm-sec">選項卡<em>TA 有時會出題讓你選</em></div>' + chips('choices', [['on', '開'], ['off', '關']], draft.choices) +
            '<div class="xm-sec">聯網搜索<em>' + (draft.web === 'on' ? '問到新聞、事實時 TA 會上網查，卡片寫清楚引用了哪條' : 'TA 不會上網查資料') + '</em></div>' + chips('web', [['on', '開'], ['off', '關']], draft.web) +
            '<div class="xm-sec">操作卡片<em>TA 查天氣、記事情、用工具時，在泡泡旁邊留一行，點開看做了什麼</em></div>' + chips('ops', [['on', '顯示'], ['off', '不顯示']], draft.ops) +
            '<div class="xm-sec">主動找你<em>可隨時改；深夜與你說晚安後不會打擾</em></div>' + chips('pro', proItems(), draft.pro) +
            (proLocked() && draft.pro === 'more' ? '<p class="xm-nlnote">「常常」是會員功能：你現在是' + esc(proTier.name || '初見') + '，TA 實際每天最多主動找你 4 次；開通會員就照這個設定。</p>' : '') +
            // 人設貼合：標準＝回覆的小毛病（禁用詞、markdown、不該有的 emoji…）就地修；嚴格＝突然講英文、像客服、太長時再重寫一次（多用一次額度）
            '<div class="xm-sec">人設貼合<em>' + (draft.fit === 'strict' ? '重寫那次會多用一次額度' : '回覆不像 TA 時怎麼處理') + '</em></div>' + chips('fit', [['std', '標準', '小毛病直接修好'], ['strict', '嚴格', '不像本人就重寫一次']], draft.fit) +
            '<div class="xm-sec">說話語言<em>' + (draft.nl === 'zh' ? '用中文跟你聊' : '只說' + NLN[draft.nl][0] + '，畫面附中文字幕') + '</em></div>' + chips('nl', NLS, draft.nl) +
            (draft.nl !== 'zh' ? '<p class="xm-nlnote">你照樣用中文跟 TA 說話。字幕由 AI 翻譯，偶爾會跟原文有點出入；朗讀和通話只念' + NLN[draft.nl][0] + '。</p>' +
              '<div class="xm-sec">畫面附中文字幕<em>只影響這台裝置；長按訊息也可以切換</em></div>' + chips('subs', [['on', '開'], ['off', '關，只看原文']], draft.subs) : '') +
            '<div class="xm-row"><button type="button" class="xm-btn" data-xm="close">取消</button><button type="button" class="xm-btn p" data-xm="save">儲存</button></div>' +
            '<div class="xm-sec">關係<em>' + esc(blockLine(ch)) + '</em></div>' +
            '<div class="xm-row"><button type="button" class="xm-btn" data-xm="rel">關係管理（免打擾、暫停、限制、拉黑…）</button></div>' +
            '<div class="xm-row xm-danger"><button type="button" class="xm-btn" data-xm="unf">' + (relOf(ch).unfriend ? '加回好友' : '刪除好友') + '</button><button type="button" class="xm-btn bad" data-xm="delch">刪除角色</button></div>';
        };
        function mountName(panel) {
          const field=W.ui.field(panel.querySelector('[data-nickname]'),'自訂稱呼',draft.callUser,32);
          field.oninput=()=>{draft.callUser=field.value;};
          const card=panel.querySelector('.xn-card');
          card.ontoggle=()=>{expanded=card.open;};
          const more=card.querySelector('.xn-advanced');
          more.ontoggle=()=>{advanced=more.open;};
          let animation=0;
          const play=card.querySelector('.xn-try');
          function showExample(animate=false) {
            cancelAnimationFrame(animation);
            animation=0;
            play.textContent='體驗輸入動效';
            const samples=[
              ['什麼口味的？','好喝嗎'],['欸哪一家的','我也想喝了'],['哪家？','好喝再跟我說'],
              ['奶茶本人呢','我先隔空喝一口'],['今天喝到喜歡的口味了嗎？','有沒有加你喜歡的料呀'],
              ['這次選了哪款茶底？','甜度剛好嗎？'],['哇，奶茶時間！','快跟我說哪一杯！']
            ];
            const [first,next]=samples[dna.style] || samples[0];
            const parts=[first+(dna.emoji?' 🧋':'')];
            if (dna.detail>=25) parts.push(next);
            const box=card.querySelector('.xn-example div');
            const lines=draft.single?[parts.join(' ')]:parts;
            box.replaceChildren(...lines.map(text=>{
              const span=document.createElement('span');
              span.textContent=text;
              return span;
            }));
            box.style.minHeight='';
            if (!animate || REDUCE || window.WarmthMotion?.still()) return;
            box.style.minHeight=box.offsetHeight+'px';
            play.textContent='停止示範';
            const bubbles=Array.from(box.children);
            for (const node of bubbles) node.style.visibility='hidden';
            let at=0, start=performance.now();
            function step(now) {
              if (!card.isConnected || !card.open || sheet!==el) return showExample();
              const node=bubbles[at], chars=Array.from(lines[at]);
              const length=Math.min(3900,Math.max(350,chars.length*draft.pace));
              if (now>=start) {
                node.style.visibility='';
                node.textContent=chars.slice(0,Math.max(1,Math.ceil(chars.length*(now-start)/length))).join('');
                node.classList.toggle('writing',now<start+length);
              }
              if (now>=start+length+300) {
                if (++at===lines.length) return showExample();
                start=now+(draft.gap==='auto'?450:draft.gap);
              }
              animation=requestAnimationFrame(step);
            }
            animation=requestAnimationFrame(step);
          }
          play.onclick=()=>showExample(!animation);
          if (REDUCE || window.WarmthMotion?.still()) play.hidden=true;
          showExample();
          card.oninput=event=>{
            const node=event.target, key=node.dataset.xn || node.dataset.dna;
            if (!key) return;
            const target=node.dataset.dna || key==='style' || key==='emoji' ? dna : draft;
            if (node.type==='checkbox') target[key]=key==='single' ? !node.checked : node.checked;
            else if (node.type==='range') {
              target[key]=Number(node.value);
              node.nextElementSibling.textContent=node.value+'%';
            } else target[key]=node.tagName==='SELECT' && node.value!=='auto' ? Number(node.value) : node.value;
            if (['style','detail','emoji','single','pace','gap'].includes(key)) showExample();
          };
        }
        tutE('chat_settings_opened');
        const el = loading, moveFocus = el.contains(document.activeElement);
        el.searchRequest = null;
        el.setAttribute('aria-label','聊天設定');
        content.innerHTML = paint();
        content.removeAttribute('aria-busy');
        if (lease) {
          el.classList.add('xm-link-settings');
          const unsubscribe = W.bindHost(() => {
            updateAgent();
            return agent.on(updateAgent);
          });
          el.agentDispose = () => { unsubscribe(); editor?.dispose(); editor = null; };
          el.agentBack = () => {
            if (!editor) return false;
            editor.back();
            return true;
          };
        }
        onAction = function (k, b) {
          if (editor) return;
          if (k === 'agent-example') {
            const {example} = agentSummary();
            if (!example || content.inert || !b.isConnected || inst.state.view !== 'chat' ||
                W.instance() !== inst) return updateAgent();
            const field = document.getElementById('draft');
            if (!field || field.value || inst.state.draft || inst.state.replyTo)
              return flash('已有草稿或引用，已保留原文');
            const provider = content.querySelector('[data-in="prov"]');
            const changed = JSON.stringify(dna)!==initialDNA || Object.keys(original).some(key => draft[key] !== original[key]) ||
              (provider && provider.value !== original.prov);
            if (!inst.__editDraft?.(example)) return flash('請回到聊天後再試');
            if (changed) return flash('已填入草稿，請先處理尚未儲存的聊天設定');
            // Hand focus to the composer, not the button behind the closing card.
            closeSheet(true);
            inst.setState({prof:false, toComposer:true});
            field.focus({preventScroll:true});
            flash('已填入草稿，確認後再送出');
            return;
          }
          if (k === 'agent') {
            b.disabled = true;
            import('./chat-agent.mjs').then(({mountChatAgent}) => {
              if (editor || !b.isConnected || content.inert || sheet !== el) return;
              if (!canEditAgent()) return flash('角色或帳號已變更，請重新開啟設定');
              editor = mountChatAgent({
                el, content, actor: roleId, name: ch.name, valid: canEditAgent,
                done(message) {
                  editor = null;
                  updateAgent();
                  if (message) flash(message);
                },
              });
            }).catch(() => {
              if (sheet === el) flash('無法開啟智能代理，請重新載入後再試');
            }).finally(() => { b.disabled = false; });
            return;
          }
          if (k === 'set' && b.getAttribute('data-k') === 'pro' && b.getAttribute('data-v') === 'more' && proLocked() && draft.pro !== 'more') { flash('「常常」（每天超過 4 次）是會員功能，開通會員（晨曦以上）就能用'); return; }
          if (k === 'set') { var key = b.getAttribute('data-k'), val = b.getAttribute('data-v'); draft[key] = key === 'ctx' ? +val : val; var sel = sheet.querySelector('[data-in="prov"]'); if (sel) draft.prov = sel.value; sheet.querySelector('.xm-card').innerHTML = paint(); mountName(sheet); return; }
          if (k === 'memfile' || k === 'memsum') { closeSheet(); W.go('MemFile.html#' + (k === 'memsum' ? 'sum&' : '') + 'c=' + encodeURIComponent(ch.id)); return; }
          if (k === 'chapters') { closeSheet(); inst.__chapters(who); return; }
          if (k === 'look') { closeSheet(); inst.setState({ prof: false }); inst.lkOpen(); return; }
          if (k === 'vskin') { closeSheet(); inst.__voiceSkin(who); return; }
          if (k === 'style') { closeSheet(); window.YWWriteStyle.open(who); return; }
          if (k === 'rel') { closeSheet(); inst.__relSheet(who); return; }
          if (k === 'unf') { closeSheet(); inst.__unfriendChar(who); return; }
          if (k === 'blk') { closeSheet(); inst.__blockChar(who, !d.blocked); return; }
          if (k === 'delch') { closeSheet(); inst.__deleteChar(who); return; }
          if (k !== 'save' && k !== 'natural-save') return;
          var sel2 = sheet.querySelector('[data-in="prov"]'); if (sel2) draft.prov = sel2.value;
          var pv = list.filter(function (x) { return x.id === draft.prov; })[0];
          var proMap = { off: { proactiveOff: true, activeness: 0 }, low: { proactiveOff: false, proactiveDailyCap: 2, activeness: 30 }, normal: { proactiveOff: false, proactiveDailyCap: 4, activeness: 55 }, more: { proactiveOff: false, proactiveDailyCap: 6, activeness: 65 } };
          // Missing providers must not reset a user's model. A save only
          // owns fields that changed in this sheet.
          var cdata = {};
          if (sel2 && (pv || !draft.prov) && draft.prov !== original.prov)
            cdata.model = pv ? { providerId: pv.id, model: pv.model } : null;
          if (draft.pro !== original.pro) Object.assign(cdata, proMap[draft.pro] || {});
          // 說話語言：系統朗讀的語言跟著換（原本是中文才換；換回中文時還原）
          var was = nl0 ? nl0.code : 'zh';
          if (draft.nl !== was) {
            var vo = Object.assign({}, d.voice || {}), old = d.nativeLang && typeof d.nativeLang === 'object' ? d.nativeLang : {}, lang = vo.language || '';
            if (draft.nl === 'zh') {
              cdata.nativeLang = { code: 'zh' };
              if (nl0 && lang === nl0.bcp) { vo.language = old.prevVoice || 'zh-TW'; cdata.voice = vo; }
            } else {
              var prev = was === 'zh' ? lang : (old.prevVoice || '');
              cdata.nativeLang = { code: draft.nl, subs: true };
              if (prev) cdata.nativeLang.prevVoice = prev;
              if (!lang || /^zh/i.test(lang) || (nl0 && lang === nl0.bcp)) { vo.language = NLN[draft.nl][1]; cdata.voice = vo; }
            }
          }
          if (!valid()) return flash('角色或帳號已變更，請重新開啟設定');
          // 角色資料的 speech 是整包換掉的：帶著原本的內容一起送
          if ((draft.fit === 'strict') !== (d.speech && d.speech.fit === 'strict')) cdata.speech = Object.assign({}, d.speech || {}, { fit: draft.fit === 'strict' ? 'strict' : undefined });
          if (draft.callUser.trim() !== (d.speech?.callUser || ''))
            cdata.speech = Object.assign({},d.speech,cdata.speech,{callUser:draft.callUser.trim()});
          var settings = { mode: draft.mode, voiceMessages: draft.voiceMessages !== 'off', contextSize: draft.ctx, compactHistory: draft.compact === 'on', burst: draft.burst, think: draft.think !== 'off', memShow: draft.memShow !== 'off', typing: draft.typing, choices: draft.choices !== 'off', web: draft.web !== 'off', ops: draft.ops !== 'off', os: draft.os !== 'off', quiet: draft.quiet !== 'off', noRecall: draft.quiet === 'iso' };
          if (el.getAttribute('aria-busy')==='true') return;
          for (const key of Object.keys(settings)) {
            const input = ({contextSize:'ctx',compactHistory:'compact',noRecall:'quiet'})[key] || key;
            if (draft[input] === original[input]) delete settings[key];
          }
          if (initialDNA!==JSON.stringify(dna)) cdata.natural=dna;
          for (const key of ['mirror','interrupt','single','pace','gap'])
            if (original[key]!==draft[key]) settings[key]=draft[key]==='auto' ? null : draft[key];
          const previous=Object.fromEntries(Object.keys(settings).map(key=>[key,st[key]]));
          const previousCharacter=Object.fromEntries(Object.keys(cdata).map(key=>[key,d[key]]));
          const chatSettings={id:conv.id,patch:settings,previous,previousCharacter};
          el.setAttribute('aria-busy','true');
          el.querySelector('.xm-card').inert=true;
          flash('正在儲存聊天設定');
          api('/api/characters/'+encodeURIComponent(ch.id),{method:'PUT',body:{data:cdata,chatSettings}}).then(result=>{
            if (!valid()) return;
            if (!result?.character?.data || !result.settings) throw Error('未取得儲存結果，請重新核對');
            convOf(who).settings=result.settings;
            chOf(who).data=result.character.data;
            if (draft.nl!=='zh') setSubsHidden(ch,draft.subs==='off');
            if (inst.__voiceKeep && draft.vkeep !== original.vkeep) inst.__voiceKeep(draft.vkeep === 'on');
            if (sheet===el) closeSheet();
            flash('聊天設定已儲存到本機');
            inst.setState({});
          }).catch(e=>{
            if (owner===W.draftOwner()) flash('聊天設定儲存失敗：'+e.message);
          }).finally(()=>{
            el.removeAttribute('aria-busy');
            el.querySelector('.xm-card').inert=false;
          });
        };
        mountName(el);
        if (moveFocus) content.querySelector('button')?.focus({preventScroll:true});
        if (section === 'agent') {
          const entry = content.querySelector('[data-xm=agent]');
          if (entry && canEditAgent()) onAction('agent', entry);
          else flash('這位角色目前無法使用智能代理');
        }
      }).catch(() => {
        if (sheet !== loading) return;
        if (!valid()) { closeSheet(); return; }
        content.removeAttribute('aria-busy');
        content.innerHTML = '<p class="xm-wait" role="alert">無法核對角色與對話，請再試一次。</p>' +
          '<div class="xm-row"><button type="button" class="xm-btn" data-xm="close">取消</button>' +
          '<button type="button" class="xm-btn p" data-xm="retry">重試</button></div>';
      });
    };

    // ---------- 拉黑與刪除角色（2026-12） ----------
    // 你拉黑 TA（data.blocked）：TA 的訊息和主動來找你都收不到，你也傳不出去，輸入框換成「已拉黑」的橫條；
    // TA 拉黑你（data.blockedMe，TA 被罵、被騷擾時自己用 block_user 工具；到時間自動解除）：你照樣可以傳，但會被拒收。
    function blockedMe(ch) { var m = ch && ch.data && ch.data.blockedMe; return m && (!m.until || m.until > Date.now()) ? m : null; }
    function leftT(ms) { var h = Math.ceil(ms / 3600000); return h <= 1 ? '不到 1 小時' : h + ' 小時'; }
    function blockLine(ch) {
      var m = blockedMe(ch);
      if (ch && ch.data && ch.data.blocked) return '你已經把 TA 拉黑了';
      if (m) return 'TA 把你拉黑了，' + (m.until ? '大約 ' + leftT(m.until - Date.now()) + '後解除' : '');
      return '拉黑後收不到 TA 的訊息；刪除會連同聊天和記憶一起移除';
    }
    function setCh(who, ch2) { var L = live(); if (L && L.charOf && ch2 && ch2.id) L.charOf[who] = ch2; }
    // ---------- 關係管理（聊天設定 →「關係管理」）：免打擾、暫停互動、限制互動、取消關注、隱藏、刪除好友、重置關係、刪除聊天、拉黑 ----------
    // 全部是你自己的設定：免費、不限次數、不用 AI；角色不能改。後端：POST /api/characters/:id/rel、/reset、/block；/api/conversations/:id/wipe。
    var REASONS = [['harass', '被騷擾、辱罵'], ['boundary', '越界、不尊重'], ['control', '控制慾太強'], ['jealous', '吃醋鬧太凶'], ['repeat', '一直重複打擾'], ['hurt', '傷了我的心'], ['cool', '想冷靜一下'], ['other', '其他']];
    var PAUSES = [['1h', '1 小時'], ['6h', '6 小時'], ['24h', '24 小時'], ['3d', '3 天'], ['7d', '7 天'], ['30d', '30 天'], ['manual', '直到我恢復']];
    var UNMODES = [['restore', '恢復原本關係', '回到拉黑前的樣子，聊天紀錄和 TA 記得的事都還在。'], ['distance', '保留距離', '可以聊天，但 TA 不會主動來找你。'], ['friend', '重新成為朋友', '聊天紀錄保留，TA 會重新主動來找你。'], ['fresh', '全新開始', '清掉和 TA 的聊天紀錄與從中記下的事，像剛認識一樣。不能復原。']];
    function relOf(ch) { return (ch && ch.data && ch.data.rel) || {}; }
    function pauseOn(ch) { var p = relOf(ch).pause; return p && (p.autoResume === false || !p.until || p.until > Date.now()) ? p : null; }
    function dur(ms) { var m = Math.max(1, Math.round(ms / 60000)); return m < 60 ? m + ' 分鐘' : m < 1440 ? Math.round(m / 60) + ' 小時' : Math.round(m / 1440) + ' 天'; }
    function tg(k, label, sub, on) { return '<button type="button" class="xm-tg" role="switch" aria-checked="' + !!on + '" data-xm="tg" data-k="' + k + '"><span><b>' + esc(label) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span><i aria-hidden="true"></i></button>'; }
    function relPost(ch, body) { return api('/api/characters/' + encodeURIComponent(ch.id) + '/rel', { body: body }); }
    function merge(who, ch, r) { if (r && r.rel !== undefined) { ch.data = Object.assign({}, ch.data, { rel: r.rel && Object.keys(r.rel).length ? r.rel : undefined }); } paintBlock(); try { inst.setState({}); } catch (e) { /* 略過 */ } var L = live(); if (L && L.reload) L.reload(); }
    // 刪除好友／加回好友（資料卡、聊天設定、關係管理都用這一個）
    inst.__unfriendChar = function (who) {
      var c = chOf(who); if (!c) { flash('這段聊天還沒有接上'); return; }
      if (relOf(c).unfriend) { relPost(c, { unfriend: false }).then(function (res) { merge(who, c, res); flash('把 ' + c.name + ' 加回好友了'); }, function (e) { flash('沒有成功：' + e.message); }); return; }
      confirmSheet('刪除好友：' + c.name + '？', 'TA 不會再來找你、不會回你的訊息，消息列表裡也看不到 TA；聊天紀錄和記憶都留著。想再聊天，到「我的 → 好友與關係 → 黑名單」或 TA 的資料卡「更多管理」按「加回好友」。', '刪除好友', true, function () {
        relPost(c, { unfriend: true }).then(function (res) { merge(who, c, res); flash('已刪除好友'); try { inst.setState({ view: 'inbox', prof: false }); } catch (e) { /* 略過 */ } }, function (e) { flash('沒有成功：' + e.message); });
      });
    };
    inst.__relSheet = function (who) {
      var ch = chOf(who); if (!ch) { flash('這段聊天還沒有接上'); return; }
      var pick = '24h', auto = true;
      function paint() {
        var c = chOf(who) || ch, r = relOf(c), rs = r.restrict || {}, p = pauseOn(c), blk = c.data && c.data.blocked;
        return '<div class="xm-peek"><b>' + esc(c.name) + '・關係管理</b><p>' + esc(blk ? '你已經把 TA 拉黑了' : p ? (p.until ? '暫停互動中，還有 ' + dur(p.until - Date.now()) : '暫停互動中，直到你恢復') : r.unfriend ? '已刪除好友' : '拉黑與這裡的設定都由你決定，TA 不能改') + '</p></div>' +
          tg('mute', '訊息免打擾', '照常收訊息，但不跳通知、不算未讀數', r.mute) +
          '<div class="xm-sec">暫停互動<em>' + (p ? '' : '到時間自動恢復，也可以隨時恢復') + '</em></div>' +
          (p ? '<div class="xm-row"><button type="button" class="xm-btn p" data-xm="resume">恢復互動</button></div>' :
            '<div class="xm-chips">' + PAUSES.map(function (x) { return '<button type="button" class="xm-chip" data-xm="pk" data-v="' + x[0] + '" aria-pressed="' + (pick === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div>' +
            tg('auto', '時間到自動恢復', auto ? '' : '時間到只提醒你，不會自己恢復', auto) +
            '<div class="xm-row"><button type="button" class="xm-btn p" data-xm="pause">暫停互動</button></div>' +
            '<p class="xm-nlnote">暫停期間 TA 不會主動傳訊息、打電話、發動態，你傳的訊息 TA 也不回；聊天紀錄與記憶都保留。</p>') +
          '<div class="xm-sec">限制互動<em>關掉的項目 TA 就做不到</em></div>' +
          tg('r_dm', '私聊', '關掉：你傳的訊息 TA 不回', rs.dm !== false) + tg('r_voice', '通話', '關掉：不接聽、也不會打給你', rs.voice !== false) +
          tg('r_group', '群組', '關掉：TA 不在群組裡發言', rs.group !== false) + tg('r_proactive', '主動訊息', '關掉：TA 不會主動來找你', rs.proactive !== false) +
          '<div class="xm-sec">動態與名單</div>' + tg('unfollow', '取消關注', '看不到 TA 的朋友圈動態', r.unfollow) + tg('hidden', '隱藏角色', '從聊天列表和推薦裡藏起來（到「我的 → 好友與關係 → 黑名單」可以找回）', r.hidden) +
          '<div class="xm-row xm-danger"><button type="button" class="xm-btn" data-xm="unfriend">刪除好友</button><button type="button" class="xm-btn" data-xm="reset">重置關係</button></div>' +
          '<div class="xm-row xm-danger"><button type="button" class="xm-btn" data-xm="wipe">刪除聊天</button><button type="button" class="xm-btn bad" data-xm="blk">' + (blk ? '解除拉黑' : '拉黑 TA') + '</button></div>' +
          '<div class="xm-row"><button type="button" class="xm-btn" data-xm="close">完成</button></div>';
      }
      function redraw() { var card = sheet && sheet.querySelector('.xm-card'); if (card) card.innerHTML = paint(); }
      openSheet(paint(), '關係管理', function (k, b) {
        var c = chOf(who) || ch, r = relOf(c), rs = r.restrict || {}, key = b.getAttribute('data-k');
        if (k === 'pk') { pick = b.getAttribute('data-v'); redraw(); return; }
        if (k === 'tg') {
          if (key === 'auto') { auto = !auto; redraw(); return; }
          var body = {};
          if (/^r_/.test(key)) { body.restrict = {}; body.restrict[key.slice(2)] = rs[key.slice(2)] === false; }
          else body[key] = !r[key];
          relPost(c, body).then(function (res) { merge(who, c, res); redraw(); }, function (e) { flash('沒有成功：' + e.message); });
          return;
        }
        if (k === 'pause') { relPost(c, { pause: { duration: pick, autoResume: auto } }).then(function (res) { merge(who, c, res); flash('已暫停和 ' + c.name + ' 的互動'); redraw(); }, function (e) { flash('沒有成功：' + e.message); }); return; }
        if (k === 'resume') { relPost(c, { resume: true }).then(function (res) { merge(who, c, res); flash('恢復互動了'); redraw(); }, function (e) { flash('沒有成功：' + e.message); }); return; }
        if (k === 'unfriend') { closeSheet(); inst.__unfriendChar(who); return; }
        if (k === 'blk') { closeSheet(); inst.__blockChar(who, !(c.data && c.data.blocked)); return; }
        if (k === 'reset') { closeSheet(); resetSheet(who); return; }
        if (k === 'wipe') { closeSheet(); wipeSheet(who); return; }
      });
    };
    // 重置關係（後端 index.app.js 的 ywRelReset）：「會清掉／會留著」照實列出來，跟著兩個開關即時改。
    // TA 自己的生活紀錄（2026-12-17，角色生命檔案）預設留著；要另外打開最後那個開關才一起清（送 clearLife: true）。
    function resetSheet(who) {
      var ch = chOf(who); if (!ch) return; var keep = true, life = false;
      var LIFE = 'TA 自己的生活紀錄：興趣、目標、作品、TA 眼中的自己、夢、生活足跡';
      function li(t) { return '<li>' + esc(t) + '</li>'; }
      function paint() {
        var lose = ['好感和關係進度', '你們的約定', 'TA 現在的情緒', 'TA 心裡和你有關的心事、念頭，還有想問你後來怎麼樣的事', '聊天紀錄'], kept = [];
        (keep ? kept : lose).push('TA 記得的事');
        (life ? lose : kept).push(LIFE);
        kept.push('角色設定（人設、背景故事、人生時間軸）');
        return '<div class="xm-peek"><b>重置和 ' + esc(ch.name) + ' 的關係？</b><p>你們的關係回到剛認識。清掉的不能復原，下面寫著會清掉和會留著的內容。</p></div>' +
          tg('mem', '保留 TA 記得的事', keep ? 'TA 還記得你們說過的事，只是關係重來' : 'TA 的記憶也一起清掉，像第一次見面', keep) +
          tg('life', 'TA 自己的生活紀錄（興趣、作品、TA 眼中的自己、夢）也一起清掉', life ? '連 TA 的目標和生活足跡一起清掉' : '預設不清：TA 的生活照常過下去', life) +
          '<div class="xm-sec">會清掉</div><ul class="xm-rl lose">' + lose.map(li).join('') + '</ul>' +
          '<div class="xm-sec">會留著</div><ul class="xm-rl">' + kept.map(li).join('') + '</ul>' +
          '<div class="xm-row"><button type="button" class="xm-btn" data-xm="close" data-first>取消</button><button type="button" class="xm-btn bad" data-xm="ok">重置</button></div>';
      }
      openSheet(paint(), '重置關係', function (k, b) {
        if (k === 'tg') {
          var which = b && b.getAttribute('data-k');
          if (which === 'life') life = !life; else keep = !keep;
          sheet.querySelector('.xm-card').innerHTML = paint();
          var again = sheet.querySelector('.xm-tg[data-k="' + (which === 'life' ? 'life' : 'mem') + '"]'); if (again) try { again.focus({ preventScroll: true }); } catch (er) { /* 略過 */ }
          return;
        }
        if (k !== 'ok') return; closeSheet();
        var cleared = life;
        api('/api/characters/' + encodeURIComponent(ch.id) + '/reset', { body: { keepMemory: keep, clearLife: cleared } }).then(function () { flash(cleared ? '關係重新來過了，TA 的生活紀錄也清掉了' : '關係重新來過了'); var L = live(); if (L && L.reload) L.reload(); }, function (e) { flash('沒有成功：' + e.message); });
      });
    }
    function wipeSheet(who) {
      var ch = chOf(who), L = live(), cv = L && L.convOf && L.convOf[who]; if (!ch || !cv) return; var keep = true, check;
      var path = '/api/conversations/' + encodeURIComponent(cv.id);
      function paint() { return '<div class="xm-peek"><b>刪除和 ' + esc(ch.name) + ' 的聊天？</b><p>聊天紀錄和章節的提要全部清掉，不能復原。關係進度不變。</p></div>' + tg('mem', '保留 TA 記得的事', keep ? '只清聊天，TA 的記憶還在' : '從這些聊天記下的事也一起清掉', keep) + '<div class="xm-row"><button type="button" class="xm-btn" data-xm="close" data-first>取消</button><button type="button" class="xm-btn bad" data-xm="ok"' + (check ? '>刪除聊天' : ' disabled>核對中…') + '</button></div>'; }
      var modal = openSheet(paint(), '刪除聊天', function (k) {
        if (k === 'tg') { keep = !keep; sheet.querySelector('.xm-card').innerHTML = paint(); return; }
        if (k !== 'ok' || !check) return; closeSheet();
        api(path + '/wipe', { body: { forget: !keep, check: check } }).then(function (r) { if (!r || !r.ok) { flash('請重新確認這段聊天。'); return; } flash('聊天刪掉了'); if (L && L.reload) L.reload(); }, function (e) { flash('沒有成功：' + e.message); });
      });
      api(path + '/removal').then(function (r) {
        if (sheet !== modal) return;
        if (!r || !r.check || r.id !== cv.id || r.actor && r.actor !== ch.id || cv.title && cv.title !== r.title)
          throw Error('聊天已變動，請重新開啟。');
        check = r.check;
        var b = modal.querySelector('[data-xm="ok"]');
        b.disabled = false; b.textContent = '刪除聊天';
      }).catch(function (e) { if (sheet === modal) { closeSheet(); flash('請重新確認：' + e.message); } });
    }
    // 拉黑：選原因、兩個選項；解除拉黑：選一種方式（拉黑期間沒收到的訊息不會補發）
    inst.__blockChar = function (who, on) {
      var ch = chOf(who); if (!ch) { flash('這段聊天還沒有接上'); return; }
      function done(r, text) { if (r && r.data) setCh(who, r); flash(text); paintBlock(); try { inst.setState({}); } catch (e) { /* 略過 */ } var L = live(); if (L && L.reload) L.reload(); }
      if (on) {
        var why = 'cool', keep = true, hide = true;
        var paint = function () {
          return '<div class="xm-peek"><b>把 ' + esc(ch.name) + ' 拉黑？</b><p>拉黑後收不到 TA 的訊息和來電，TA 也不會主動找你，你也傳不出去。免費、不限次數，隨時可以解除。</p></div>' +
            '<div class="xm-sec">拉黑的原因<em>只有你看得到，TA 的反應會跟著原因不同</em></div><div class="xm-chips">' + REASONS.map(function (x) { return '<button type="button" class="xm-chip" data-xm="why" data-v="' + x[0] + '" aria-pressed="' + (why === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div>' +
            tg('keep', '保留歷史聊天與關係記憶', keep ? '' : '會清掉聊天紀錄（TA 記得的事還在）', keep) + tg('hide', '同時隱藏角色動態與推薦', '朋友圈、ANGEL.NET 看不到 TA', hide) +
            '<div class="xm-row"><button type="button" class="xm-btn" data-xm="close" data-first>取消</button><button type="button" class="xm-btn bad" data-xm="ok">拉黑</button></div>';
        };
        openSheet(paint(), '拉黑', function (k, b) {
          var redraw = function () { sheet.querySelector('.xm-card').innerHTML = paint(); };
          if (k === 'why') { why = b.getAttribute('data-v'); redraw(); return; }
          if (k === 'tg') { var kk = b.getAttribute('data-k'); if (kk === 'keep') keep = !keep; else hide = !hide; redraw(); return; }
          if (k !== 'ok') return; closeSheet();
          var label = (REASONS.filter(function (x) { return x[0] === why; })[0] || [])[1] || '';
          api('/api/characters/' + encodeURIComponent(ch.id) + '/block', { body: { on: true, reasonKey: why, reason: label, keepHistory: keep, hideFeed: hide } }).then(function (r) { done(r, '已把 ' + ch.name + ' 拉黑'); }, function (e) { flash('沒有成功：' + e.message); });
        });
        return;
      }
      var mode = 'restore';
      var paint2 = function () {
        return '<div class="xm-peek"><b>解除對 ' + esc(ch.name) + ' 的拉黑</b><p>選一種方式。拉黑期間的訊息不會補發。</p></div>' +
          UNMODES.map(function (m) { return '<button type="button" class="xm-opt' + (m[0] === 'fresh' ? ' bad' : '') + '" role="radio" data-xm="mode" data-v="' + m[0] + '" aria-checked="' + (mode === m[0]) + '"><i aria-hidden="true"></i><span><b>' + m[1] + '</b><small>' + m[2] + '</small></span></button>'; }).join('') +
          '<div class="xm-row"><button type="button" class="xm-btn" data-xm="close" data-first>取消</button><button type="button" class="xm-btn p" data-xm="ok">解除拉黑</button></div>';
      };
      openSheet(paint2(), '解除拉黑', function (k, b) {
        if (k === 'mode') { mode = b.getAttribute('data-v'); sheet.querySelector('.xm-card').innerHTML = paint2(); return; }
        if (k !== 'ok') return;
        if (mode === 'fresh' && !confirm('確定要全新開始？和 ' + ch.name + ' 的聊天紀錄會清掉，不能復原。')) return;
        closeSheet();
        api('/api/characters/' + encodeURIComponent(ch.id) + '/block', { body: { on: false, mode: mode } }).then(function (r) { done(r, '已解除拉黑'); }, function (e) { flash('沒有成功：' + e.message); });
      });
    };
    inst.__deleteChar = function (who) {
      var ch = chOf(who); if (!ch) { flash('這段聊天還沒有接上'); return; }
      confirmSheet('刪除 ' + ch.name + '？', '你和 TA 一對一的聊天記錄、TA 的記憶、關係進度都會一起刪掉，刪了就找不回來。群聊裡只會把 TA 移出去。', '刪除', true, function () {
        api('/api/characters/' + encodeURIComponent(ch.id), { method: 'DELETE' }).then(function () {
          flash('已刪除 ' + ch.name);
          try { inst.setState({ view: 'inbox', prof: false }); } catch (e) { /* 略過 */ }
          var L = live(); if (L && L.reload) L.reload();
        }, function (e) { flash('沒有刪成功：' + e.message); });
      });
    };
    var blkBar = document.createElement('div');
    blkBar.className = 'xm-blkbar'; blkBar.hidden = true; blkBar.setAttribute('role', 'status');
    root.appendChild(blkBar);
    var meBar = document.createElement('div');
    meBar.className = 'xm-banner xm-blkme'; meBar.hidden = true; meBar.setAttribute('role', 'status');
    root.appendChild(meBar);
    blkBar.addEventListener('click', function (e) {
      var b = e.target.closest('[data-blk]'); if (!b) return; var who = (inst.state || {}).who, c = chOf(who), k = b.getAttribute('data-blk');
      if (k === 'resume' || k === 'readd') { if (!c) return; relPost(c, k === 'resume' ? { resume: true } : { unfriend: false }).then(function (res) { merge(who, c, res); flash(k === 'resume' ? '恢復互動了' : '加回好友了'); }, function (er) { flash('沒有成功：' + er.message); }); return; }
      inst.__blockChar(who, false);
    });
    var barTimer = 0, barsVisible = false, accessRead = null, nextRead = 0;
    function paintBlock() {
      var s = inst.state || {}, ch = s.view === 'chat' ? chOf(s.who) : null, d = (ch && ch.data) || {};
      if (d.blocked) put(blkBar, '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17zM6 6l12 12"/></svg><span><b>你已把 ' + esc(ch.name) + ' 拉黑</b>收不到 TA 的訊息，也傳不出去</span><button type="button" data-blk="un">解除拉黑</button>');
      var pz = !d.blocked && ch ? pauseOn(ch) : null;
      if (pz) put(blkBar, '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5v14M15 5v14"/></svg><span><b>暫停互動中</b>' + esc(pz.until ? '還有 ' + dur(pz.until - Date.now()) + '，TA 暫時不會回覆' : 'TA 暫時不會回覆，直到你恢復') + '</span><button type="button" data-blk="resume">恢復</button>');
      else if (!d.blocked && ch && relOf(ch).unfriend) put(blkBar, '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17zM6 6l12 12"/></svg><span><b>已刪除好友</b>TA 不會回覆</span><button type="button" data-blk="readd">加回好友</button>');
      hide(blkBar, !(d.blocked || pz || (ch && relOf(ch).unfriend)));
      hide(meBar, true);   // TA 拉黑你時不另外提示（跟一般通訊軟體一樣，傳了才知道）
      clearTimeout(barTimer);
      barTimer = 0;
      if (!barsVisible || s.view !== 'chat' || !W.isCurrentProfile()) return;
      const now = performance.now();
      if (ch && now >= nextRead) {
        if (accessRead) cancelAccess();
        readAccess(s.who, ch);
      }
      // A minute-level countdown can use the poll unless it ends sooner. A
      // newly opened conversation may not have resolved its character yet.
      let delay = ch ? Math.max(100, nextRead - now) : convOf(s.who)?.type === 'group' ? 15000 : 1500;
      if (pz?.until && pz.autoResume !== false) delay = Math.min(delay, Math.max(50, pz.until - Date.now()));
      barTimer = setTimeout(syncBars, Math.ceil(delay));
    }
    function cancelAccess() {
      nextRead = 0;
      var old = accessRead;
      accessRead = null;
      old?.abort();
    }
    function readAccess(who, ch) {
      const visit = roomTurn, id = ch.id, owner = W.draftOwner(), view = ch.data || {};
      const {blocked, blockedMe:other, rel} = view;
      const read = accessRead = new AbortController();
      nextRead = performance.now() + 15000;
      api('/api/characters/' + encodeURIComponent(id) + '?view=chat-access', { signal:read.signal }).then(r => {
        if (accessRead !== read || visit !== roomTurn || !barsVisible || owner !== W.draftOwner() || !W.isCurrentProfile() ||
            inst.state.view !== 'chat' || inst.state.who !== who || chOf(who) !== ch ||
            !r?.data || r.id !== id) return;
        const d = ch.data || {};
        // A newer local edit wins. A legacy shell can still return the full
        // character, so merge only access flags, never replace the live role.
        if (d.blocked !== blocked || d.blockedMe !== other || d.rel !== rel) return;
        const access = r.data;
        if (blocked?.at === access.blocked?.at && other?.at === access.blockedMe?.at &&
            other?.until === access.blockedMe?.until && JSON.stringify(rel) === JSON.stringify(access.rel)) return;
        const before = !!blockedMe(ch);
        ch.data = Object.assign({}, d, {
          blocked: blocked?.at === access.blocked?.at ? blocked : access.blocked,
          blockedMe: other?.at === access.blockedMe?.at && other?.until === access.blockedMe?.until ? other : access.blockedMe,
          rel: access.rel
        });
        paintBlock();
        if (before !== !!blockedMe(ch)) inst.setState({});
      }).catch(function () { /* 等下次輪詢；保留已知的設定 */ }).finally(function () {
        if (accessRead === read) accessRead = null;
      });
    }
    function refreshAccess(who) {
      if (inst.state.view !== 'chat' || inst.state.who !== who) return;
      cancelAccess();
      paintBlock();
    }
    // Stop all three banner checks in the inbox or while covered. Recheck
    // immediately on resume; the pause countdown still follows wall time.
    function syncBars() { checkBanner(); paintPin(); paintBlock(); }
    function watchBars() {
      clearTimeout(barTimer);
      barTimer = 0;
      cancelAccess();
      if (!barsVisible) { pauseSearch(); return; }
      syncBars();
    }
    W.onVisibility(function (visible) {
      barsVisible = visible;
      watchBars();
    });
    // 拉黑中不送出（後端也會擋）
    var oSend = inst.send;
    if (typeof oSend === 'function') inst.send = function (override, cmd) {
      var s = inst.state || {}, ch = chOf(s.who);
      if (!cmd && typeof override !== 'string') {
        const result = window.ywChatCommand?.(String(s.draft || ''), {
          search: q => openSearch(q, s.who),
          scene: text => window.ywSceneEditor(convOf(s.who)?.id, text, () => inst.state.who === s.who, value => {
            if (inst.state.draft === s.draft) inst.setState({draft:''});
            flash(value ? '已套用虛構場景' : '已清除虛構場景');
          }),
          memory: () => openMemory(s.who),
          worldbook: () => window.ywWorldBooks([ch?.id], () => inst.state.who === s.who),
          model: () => W.go('AI.html'),
          ...inst.__quickSlash   // 快捷中心多出來的指令（quick-chat.js）；還沒載入時會說「功能尚未就緒」
        }, flash);
        if (result) {
          if (result === true) inst.setState({ draft: '' });
          return { localCommand: true };
        }
      }
      if (!cmd && ch && ch.data && ch.data.blocked) { flash('你已經把 ' + ch.name + ' 拉黑了，解除拉黑後才能傳訊息'); return; }
      if (!cmd && ch && (pauseOn(ch) || relOf(ch).unfriend)) { flash(relOf(ch).unfriend ? '已經刪除好友了，加回好友才能聊天' : '暫停互動中，恢復後才能聊天'); return; }
      return oSend.apply(inst, arguments);
    };
    // 朋友驗證：寫一段自我介紹送給 TA，TA 照自己的個性決定通不通過
    inst.__verify = function (who) {
      var ch = chOf(who); if (!ch) return;
      var me = '我'; try { var se = JSON.parse(localStorage.getItem('yowen_session') || 'null'); if (se && se.nick) me = se.nick; } catch (e) { /* 略過 */ }
      var el = openSheet('<div class="xm-peek"><b>傳送朋友驗證</b><p>你需要傳送驗證申請，等' + esc(ch.name) + '通過</p></div>' +
        '<label class="xm-fld"><textarea data-in="vf" data-first="all" maxlength="120" rows="3" style="width:100%;box-sizing:border-box;padding:12px 14px;border:0;border-radius:14px;background:rgba(127,140,170,.14);box-shadow:inset 0 0 0 1px rgba(127,140,170,.3);color:inherit;font:inherit;font-size:15px;resize:none">' + esc('我是' + me) + '</textarea></label>' +
        '<div class="xm-row"><button type="button" class="xm-btn" data-xm="close">取消</button><button type="button" class="xm-btn p" data-xm="vfsend">傳送</button></div>', '傳送朋友驗證', function (k, b) {
          if (k !== 'vfsend') return;
          var t = (el.querySelector('[data-in="vf"]') || {}).value || '';
          b.disabled = true; b.textContent = '傳送中…';
          api('/api/characters/' + encodeURIComponent(ch.id) + '/verify', { body: { text: t } }).then(function (r) {
            closeSheet();
            if (r && r.accepted) { flash(ch.name + ' 通過了你的朋友驗證'); refreshAccess(who); }
            else flash(r && r.error ? r.error : '已傳送，等' + ch.name + '通過');
          }, function (e) { b.disabled = false; b.textContent = '傳送'; flash(e.message); });
        });
    };
    inst.__blkRecheck = refreshAccess;

    // ---------- 搜尋：關鍵字（全部聊天）＋日期 ----------
    function keys() { var L = live(); return L && L.convOf ? Object.keys(L.convOf) : []; }
    inst.__findInChat = function () { openSearch('', inst.state.who); };   // Discord 那一款頂列的放大鏡
    function openSearch(q0, scope) {
      const who = typeof scope === "string" ? scope : "";
      var today = new Date(), iso = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
      var el = openSheet('<div class="xm-peek"><b>搜尋聊天紀錄</b><p>' + (who ? '只搜尋目前這段聊天。' : '用關鍵字找全部聊天，或選一天看那天聊了什麼。') + '</p></div>' +
        '<label class="xm-fld"><span>關鍵字</span><input type="search" data-in="q" data-first placeholder="例如：生日、那家咖啡店" enterkeyhint="search" value="' + esc(typeof q0 === 'string' ? q0 : '') + '"></label>' +
        '<label class="xm-fld"><span>或選日期</span><input type="date" data-in="d" max="' + iso + '"></label>' +
        '<div class="xm-chips xm-kinds" role="group" aria-label="訊息類型">' + KINDS.map(function (x, i) { return '<button type="button" class="xm-chip" data-xm="kind" data-v="' + x[0] + '" aria-pressed="' + (i === 0) + '">' + x[1] + '</button>'; }).join('') + '</div>' +
        '<div class="xm-row"><button type="button" class="xm-btn p" data-xm="go">搜尋</button></div><div class="xm-results" aria-live="polite"></div>', '搜尋聊天紀錄', function (k, b) {
          if (k === 'go') doSearch();
          else if (k === 'kind') { sheet.querySelectorAll('[data-xm="kind"]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); doSearch(); }
          else if (k === 'hit') {
            var who = b.getAttribute('data-who'), hsid = b.getAttribute('data-sid'); closeSheet();
            const same=inst.state.view==='chat' && inst.state.who===who;
            if (!same && typeof inst.openChat==='function') inst.openChat(who);
            if (hsid && inst.__xops) {
              // The closing drawer is already inert. Begin resolving the
              // source while the exit transition runs. A newer sheet wins.
              const origin=roomTurn, ticket=sheetTurn;
              const here=()=>!sheet && ticket===sheetTurn && origin===roomTurn && W.isCurrentProfile?.()!==false;
              const jump=()=>{ if(here()) inst.__xops.jump(hsid,{who,fromSearch:here}); };
              if (same) jump();
              else setTimeout(jump, REDUCE ? 10 : 260);
            } else flash(b.getAttribute('data-when') || '');
          }
        });
      el.searchWho = who;
      if (!who) {
        // Start only the public code on explicit intent. No room or text
        // is read until the user submits a query.
        try {
          if (window.top.__yuwenLocal?.chatPreviews && window.top.WarmthFluid?.policy?.preload)
            window.top.WarmthSearch?.catalog?.().catch(()=>{});
        } catch { /* A standalone drawer still supports ordinary search. */ }
      }
      el.autoSearch = typeof q0 === 'string' && !!q0;
      if (who && !el.autoSearch) {
        const room=convOf(who);
        if (room?.id) {
          // Let the drawer paint before the shell starts its disposable
          // local index. Do not warm a global, multi-character search.
          const task=el.searchWarmup=new AbortController();
          requestAnimationFrame(()=> {
            if (sheet!==el || el.searchRequest || task.signal.aborted || document.hidden ||
                document.documentElement.matches('.wos-parked,.wos-covered')) return;
            try { window.top.WarmthSearch?.prepare?.(room.id,task.signal); } catch {}
          });
        }
      }
      const field = el.querySelector('[data-in="q"]');
      function invalidate() {
        if (sheet !== el) return;
        el.autoSearch = false;
        el.searchRequest?.abort();
        el.searchRequest = null;
        el.querySelector('.xm-results').replaceChildren();
      }
      field.addEventListener('input', invalidate);
      field.addEventListener('compositionstart', invalidate);
      el.querySelector('[data-in="d"]').addEventListener('input', invalidate);
      WarmthSearch.bind(field, () => { if (sheet === el) doSearch(); });
      if (el.autoSearch) setTimeout(() => {
        if (sheet === el && el.autoSearch && field.value === q0) doSearch();
      }, 0);
    }
    var KINDS = [['', '全部'], ['text', '文字'], ['image', '圖片'], ['voice', '語音'], ['sticker', '表情'], ['money', '紅包轉帳'], ['quote', '引用過的'], ['link', '連結']];
    function nameOfKey(k) { var c = chOf(k); return (c && c.name) || 'TA'; }
    function doSearch() {
      if (!sheet || W.isCurrentProfile?.() === false || document.hidden ||
          document.documentElement.matches('.wos-parked,.wos-covered')) return;
      sheet.autoSearch = false;
      var q = String(sheet.querySelector('[data-in="q"]').value || '').trim(), d = sheet.querySelector('[data-in="d"]').value, box = sheet.querySelector('.xm-results');
      var kb = sheet.querySelector('[data-xm="kind"][aria-pressed="true"]'), kind = kb ? kb.getAttribute('data-v') : '';
      // Coalesce only in-flight work within this drawer. A later submit
      // must still see new, edited or retracted messages.
      const key = JSON.stringify([q, d, kind]);
      if (sheet.searchRequest && sheet.searchKey === key) return;
      sheet.searchRequest?.abort();
      sheet.searchRequest = null;
      sheet.searchKey = key;
      const notice=WarmthSearch.limitNotice?.(q,kind);
      if (notice) { box.innerHTML = '<p class="xm-wait" role="status">'+esc(notice)+'</p>'; return; }
      if (!q && !d && !kind) { box.innerHTML = '<p class="xm-wait">輸入關鍵字、選一個日期，或選一種訊息類型</p>'; return; }
      box.innerHTML = '<p class="xm-wait">搜尋中…</p>';
      var me = sheet, ks = me.searchWho ? [me.searchWho] : keys(), failed = 0;
      const request = me.searchRequest = new AbortController();
      const started=performance.now(),owner=W.draftOwner?.();
      const dayBounds={};
      const scope = ks.length > 1 ? '&indexed=0' : '';
      let cursor = 0, dates = '';
      if (d) {
        // Local civil days can have 23 or 25 hours. Bound the query in SQL
        // before applying the result limit, even with identical timestamps.
        const start = new Date(d + 'T00:00:00'), end = new Date(start);
        end.setDate(end.getDate()+1);
        dayBounds.after=start.getTime();
        dayBounds.until=end.getTime();
        dates = '&after=' + dayBounds.after + '&until=' + dayBounds.until;
      }
      function search(k) {
        var conv = convOf(k); if (!conv) return Promise.resolve([]);
        const path = '/api/conversations/' + encodeURIComponent(conv.id) + '/search?q=' +
          encodeURIComponent(q) + (kind ? '&kind=' + encodeURIComponent(kind) : '') + dates + scope + '&visibleOnly=1&preview=1';
        return api(path, { signal:request.signal }).then(function (r) {
          var arr = Array.isArray(r) ? r : (r && (r.results || r.messages || r.hits)) || [];
          // 後端搜尋回 { id, sender, text, createdAt }，統一成 content
          return arr.map(function (m) { var x = m.message || m; return { k: k, m: { id: x.id, sender: x.sender, clip: x.clip, content: x.content != null ? x.content : x.text, createdAt: x.createdAt } }; });
        }, function () { if (!request.signal.aborted) failed++; return []; });
      }
      async function run() {
        const hits = [];
        while (!request.signal.aborted && cursor < ks.length) {
          hits.push(...await search(ks[cursor++]));
          if (cursor < ks.length && !request.signal.aborted)
            await new Promise(done => setTimeout(done,0));
        }
        return hits;
      }
      // Old cached shells only understand the per-room route. Advertise
      // a batch only from the installed local backend, never over HTTP.
      let canBatch=false;
      try {
        canBatch=!me.searchWho && ks.length>0 && window.top.__yuwenLocal?.chatPreviews===1 &&
          window.top.WarmthOS && 'chatPreviewsOpen' in window.top.WarmthOS;
      } catch { /* A standalone view has no access to a parent backend. */ }
      async function previews() {
        const hits=[];
        let revision;
        for (let start=0;start<ks.length;start+=256) {
          if (request.signal.aborted || W.isCurrentProfile?.()===false) return [];
          const rooms=[], slots=[];
          for (const key of ks.slice(start,start+256)) {
            const room=convOf(key);
            if (room?.type!=='direct' || room.members?.length!==1) continue;
            rooms.push([room.id,room.members[0]]);
            slots.push(key);
          }
          if (!rooms.length) continue;
          const result=await api('/api/chat/previews',{signal:request.signal,
            body:{v:1,rooms,q:Array.from(q.slice(0,120)).slice(0,60).join(''),kind,...dayBounds}});
          if (request.signal.aborted) return [];
          if (result?.v!==1 || !Array.isArray(result.hits) || result.hits.length>60 ||
              !Number.isInteger(result.failed) || !Number.isSafeInteger(result.revision) ||
              revision!==undefined && revision!==result.revision) throw Error('Search changed');
          revision=result.revision;
          failed+=result.failed;
          for (const {slot,id,text,sender,clip,createdAt} of result.hits) {
            if (!Number.isInteger(slot) || slot<0 || slot>=slots.length) throw Error('Invalid room');
            const k=slots[slot];
            if (convOf(k)?.id!==rooms[slot][0]) throw Error('Room changed');
            hits.push({k,m:{id,content:text,sender,clip,createdAt}});
          }
          hits.sort((a,b)=>b.m.createdAt-a.m.createdAt);
          if (hits.length>60) hits.length=60;
        }
        return [hits];
      }
      const job=canBatch ? previews().catch(()=>{
        if (!request.signal.aborted) failed=ks.length;
        return [];
      }) : Promise.all(Array.from({length:Math.min(3,ks.length)}, run));
      job.then(function (all) {
        if (sheet !== me || me.searchRequest !== request || request.signal.aborted) return;
        me.searchRequest = null;
        if (W.isCurrentProfile?.() === false || W.draftOwner?.()!==owner) return;
        // One bounded, local timing sample per submitted search. It never
        // includes the query, an account, a room or the matched content.
        requestAnimationFrame(()=>{
          if (me===sheet && !request.signal.aborted && me.searchKey===key && !failed &&
              box.isConnected && W.isCurrentProfile?.()!==false && W.draftOwner?.()===owner)
            try { window.top.WarmthFluid?.note?.('search-drawer',performance.now()-started); } catch {}
        });
        var hits = [].concat.apply([], all).filter(function (h) { return h.m && h.m.content; }).sort(function (a, b) { return (b.m.createdAt || 0) - (a.m.createdAt || 0); }).slice(0, 60);
        // 搜尋失敗和「沒有找到」分開說；失敗的可以重試
        if (!hits.length && failed) { box.innerHTML = '<p class="xm-wait">' + (!navigator.onLine ? '這台裝置現在沒有網路，' : '') + '搜尋沒有完成（' + failed + ' 段對話讀取失敗）。<button type="button" class="xm-retry" data-xm="research">重試</button></p>'; var rb = box.querySelector('[data-xm="research"]'); if (rb) rb.onclick = function (e) { e.stopPropagation(); if (sheet === me && box.contains(rb)) doSearch(); }; return; }
        if (!hits.length) { box.innerHTML = '<p class="xm-wait">沒有找到' + (q ? '「' + esc(q) + '」' : '') + (d ? '（' + esc(d) + '）' : '') + '</p>'; return; }
        box.innerHTML = '<p class="xm-count">' + WarmthI18n.searchCount(hits.length) + (failed ? '（另有 ' + failed + ' 段對話讀取失敗，結果可能不完整）' : '') + '</p>' + hits.map(function (h) {
          var t = String(h.m.content), ws = WarmthI18n.chatDate(h.m.createdAt ?? Date.now(), 'full');
          // An old shell may still return complete bodies during an upgrade.
          var part = h.m.clip == null && WarmthSearch.excerpt ? WarmthSearch.excerpt(t,q) : {text:t,clip:h.m.clip};
          var hl = (part.clip & 1 ? '…' : '') + WarmthSearch.mark(part.text, q, esc) + (part.clip & 2 ? '…' : '');
          return '<button type="button" class="xm-hit" data-xm="hit" data-sid="' + esc(h.m.id || '') + '" data-who="' + esc(h.k) + '" data-when="' + esc(nameOfKey(h.k) + ' · ' + ws) + '"><span><b>' + esc(h.m.sender === 'user' ? '你' : nameOfKey(h.k)) + '</b><em>' + esc(nameOfKey(h.k)) + ' · ' + esc(ws) + '</em></span><p>' + hl + '</p></button>';
        }).join('');
      });
    }

    // ---------- 聊天室往右滑：走進 TA 的記憶館 ----------
    function openMemory(who) {
      var ch = chOf(who || inst.state.who);
      if (!ch) { flash('這位角色還沒有記憶館'); return; }
      try { sessionStorage.setItem('warmth.memory.char', ch.id); } catch (e) { /* 略過 */ }
      W.go('Memory.html');
    }
    inst.__openMemory = openMemory;
    inst.__xmRun = run; inst.__xmSearch = openSearch;   // 快捷中心（quick-chat.js）：重新生成、分支、摘句本、搜尋走同一套
    // 給 chat-ops.js（多選、選取引用、訊息詳情、記憶標記、截圖）共用同一套抽屜與工具
    inst.__xmApi = { roomSignal: roomSignal, roomTurn: function () { return roomTurn; }, openSheet: openSheet, closeSheet: closeSheet, confirmSheet: confirmSheet, copyText: copyText, flash: flash, esc: esc, IC: IC, act: act, ico: ico,
      chOf: chOf, convOf: convOf, thread: thread, msgById: msgById, textOf: textOf, keys: keys, nlOf: nlOf, sheet: function () { return sheet; }, suppress: function (ms) { suppressUntil = Date.now() + (ms || 500); } };
    if (inst.__onChatMenuReady) {
      var setupOps = inst.__onChatMenuReady;
      delete inst.__onChatMenuReady;
      try { setupOps(); } catch (e) { console.warn('[chat-ops]', e); }
    }
    var sw = null, tab = null;
    function tabEl() {
      if (tab) return tab;
      tab = document.createElement('div');
      tab.className = 'xm-memtab';
      tab.setAttribute('aria-hidden', 'true');
      tab.innerHTML = '<span class="o"></span><b>記憶館</b><small>放開走進去</small>';
      root.appendChild(tab);
      return tab;
    }
    function paintTab(k, ready) {
      var t = tabEl();
      t.style.setProperty('--k', String(Math.max(0, Math.min(1, k))));
      t.classList.toggle('ready', !!ready);
      t.classList.add('on');
    }
    function hideTab() { if (tab) { tab.classList.remove('on', 'ready'); tab.style.setProperty('--k', '0'); } }
    root.addEventListener('pointerdown', function (e) {
      if (inst.state.view !== 'chat' || (e.button && e.button !== 0) || e.isPrimary === false) return;
      if (e.target.closest && e.target.closest('input,textarea,select,.xp-ov,.xm-sheet,.xp-mic,[role="dialog"]')) return;
      if (window.WarmthMotion?.gestures(e.target)===false || sw?.on) return;
      sw = { x0: e.clientX, y0: e.clientY, id: e.pointerId, on: false, turn:roomTurn };
    }, true);
    root.addEventListener('pointermove', function (e) {
      if (!sw || e.pointerId !== sw.id) return;
      var dx = e.clientX - sw.x0, dy = e.clientY - sw.y0;
      if (!sw.on) {
        if (dx < -9 || (Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx))) { sw = null; return; }
        if (dx > 16 && dx > Math.abs(dy) * 1.7) { sw.on = true; endPress(); root.classList.add('xm-swiping'); try { var sel = window.getSelection(); if (sel) sel.removeAllRanges(); } catch (er) { /* 略過 */ } }
        else return;
      }
      var k = (dx - 16) / 120;
      paintTab(k, k >= 1);
      if (k >= 1 && !sw.buzz) { sw.buzz = true; window.WarmthMotion?.haptic(); }
      if (k < 1) sw.buzz = false;
    }, true);
    function swEnd(e) {
      if (!sw || e.pointerId !== sw.id) return;
      var s = sw; sw = null;
      if (!s.on) return;
      root.classList.remove('xm-swiping');
      suppressUntil = Date.now() + 400;
      var dx = e.clientX - s.x0;
      if (e.type === 'pointerup' && dx - 16 >= 120 && s.turn===roomTurn && !sheet && window.WarmthMotion?.gestures()!==false) { if (tab) tab.classList.add('go'); setTimeout(function () { hideTab(); if (tab) tab.classList.remove('go'); }, 700); openMemory(); }
      else hideTab();
    }
    root.addEventListener('pointerup', swEnd, true);
    root.addEventListener('pointercancel', swEnd, true);
    root.addEventListener('lostpointercapture', swEnd, true);
    // Require one uninterrupted foreground visit. A hidden hint must not
    // consume the first-use flag, even if the same room is restored later.
    var memHinted = false, hintTimer, stopHint;
    function sawHint() {
      try { if (localStorage.getItem('warmth.mem.hint') === '1') memHinted = true; } catch (e) { /* session only */ }
      return memHinted;
    }
    function cancelMemoryHint() {
      var stop = stopHint;
      stopHint = null;
      stop?.();
      clearTimeout(hintTimer);
      hintTimer = null;
    }
    function offerMemoryHint() {
      if (memHinted || stopHint || inst.state.view !== 'chat' || sawHint() || !W.onVisibility) return;
      var visit = roomTurn;
      stopHint = W.onVisibility(function (visible) {
        clearTimeout(hintTimer);
        hintTimer = null;
        if (!visible) return;
        var timer = hintTimer = setTimeout(function () {
          if (timer !== hintTimer || visit !== roomTurn) return;
          cancelMemoryHint();
          var s = inst.state;
          if (document.hidden || hintCovered(s) || s.call || s.toast?.on || W.isCurrentProfile?.() === false ||
              window.WarmthMotion?.gestures() === false || sawHint()) return;
          flash(memoryHint);
          memHinted = true;
          try { localStorage.setItem('warmth.mem.hint', '1'); } catch (e) { /* session only */ }
        }, 1600);
      });
    }
    var prevOpen = inst.openChat;
    inst.openChat = function () {
      var r = prevOpen.apply(this, arguments);
      offerMemoryHint();
      return r;
    };
    // The menu is loaded on demand, often after the first chat has opened.
    offerMemoryHint();
  });
})();
