/* 關係綁定與親密度卡片（聊天室）
   - 認識天數：從這位角色加進你的餘溫那天算起（像 QQ 的「在一起幾天」，這裡是認識幾天）。
   - 親密度：讀後端現成的關係進度（陌生／熟人／朋友／曖昧／戀人／結婚、點數、下一階段、紀錄、已解鎖的功能）。
   - 綁定關係：替這位角色選一個關係稱號，送出「想和你建立○○關係」，TA 同意後成為○○；
     「戀人」要這段關係走戀愛向、角色年滿 18、階段到曖昧以上，沒有符合就不會出現（18+ 閘門照舊）；
     還在「陌生」時 TA 會說想多認識你一點。稱號存在這台裝置（localStorage warmth.bond.<角色 id>），
     目前只顯示在卡片與聊天室，還沒寫進 AI 的人設。打卡只記連續天數，不加親密度。
   - WarmthBond.open(角色)、label(角色)（聊天室快捷鈕的字）、days(角色) */
(function () {
  'use strict';
  if (window.WarmthBond) return;
  var W = window.WOS, DAY = 86400000;
  var STAGES = ['陌生', '熟人', '朋友', '曖昧', '戀人', '結婚'];
  var UNLOCK = { feed: '動態', music: '音樂', dateInvite: '約會邀請', schedule: '行程', memo: '備忘', redpacket: '紅包', track: '位置追蹤', chatlog: '聊天紀錄', photos: '相簿', call: '通話', diary: '日記', cohabit: '同居', pet: '寵物' };
  // 稱號：氣氛色（只用來調光暈與小圓點，主色一律是香檳金，跟商城／會員卡同一套）、徽章
  var BOND = ['好友', '摯友', '閨蜜', '兄弟', '家人', '搭檔', '知己', '師徒'];
  var TONE = {
    戀人: ['#E3A3A8', '#F6D6D0', 'heart'], 好友: ['#8FB8E8', '#C9DDF5', 'smile'], 摯友: ['#CDB58A', '#F0E2C0', 'star'], 閨蜜: ['#8FD0B0', '#CFEBDD', 'flower'], 兄弟: ['#E0A97A', '#F3D6BA', 'bolt'],
    家人: ['#E0B08C', '#F4DCC8', 'house'], 搭檔: ['#7FC6D0', '#C5E6EB', 'link'], 知己: ['#B2A2E8', '#DDD4F6', 'moon'], 師徒: ['#8FA2E8', '#CBD4F6', 'book'], none: ['#CDB58A', '#E9D7AE', 'dot']
  };
  var MILE = [7, 30, 100, 200, 365, 500, 1000];
  var cache = {};

  function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ageNum(a) { var m = String(a == null ? '' : a).match(/\d{1,3}/); return m ? Number(m[0]) : null; }
  function adult(ch) { var n = ageNum(ch && ch.data && ch.data.age); return n !== null && n >= 18; }
  function dayStart(t) { var d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); }
  function days(ch) { var t = Number(ch && ch.createdAt); if (!t) return 1; return Math.max(1, Math.round((dayStart(Date.now()) - dayStart(t)) / DAY) + 1); }
  function ymd(t) { var d = new Date(t); return d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate(); }
  // 在一起的第一天：使用者自己選的紀念日（os/together.js，localStorage warmth.together.<角色 id>＝'YYYY-MM-DD'）。
  // 有選就顯示「在一起 N 天」、紀念日從那天算；沒選照舊用「認識 N 天」（角色加進來那天）。邀請的規則（認識不到 2 天不邀請）不受影響。
  function tgAt(ch) {
    var v = ''; try { v = ch && ch.id ? localStorage.getItem('warmth.together.' + ch.id) || '' : ''; } catch (e) { v = ''; }
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v); if (!m) return 0;
    var t = new Date(+m[1], +m[2] - 1, +m[3]);
    return t.getFullYear() === +m[1] && t.getMonth() === +m[2] - 1 && +m[1] >= 1950 && t.getTime() <= dayStart(Date.now()) ? t.getTime() : 0;
  }
  function tgDays(ch) { var t = tgAt(ch); return t ? Math.max(1, Math.round((dayStart(Date.now()) - t) / DAY) + 1) : 0; }
  function hm(t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  function lsGet(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function lsSet(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 存不了就算了 */ } }
  function bound(ch) { var b = ch && lsGet('warmth.bond.' + ch.id); return b && b.t ? b : null; }
  function today() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function checkin(ch) { var c = lsGet('warmth.bond.chk.' + ch.id) || { last: '', n: 0 }; return { done: c.last === today(), n: c.n }; }

  // 這位角色的一對一對話 id
  var convId = {};
  function convOf(ch) {
    if (convId[ch.id]) return Promise.resolve(convId[ch.id]);
    return W.api('/api/conversations').then(function (list) {
      var c = (Array.isArray(list) ? list : []).filter(function (x) { return x.type === 'direct' && x.members && x.members.length === 1 && x.members[0] === ch.id; })[0];
      if (c) convId[ch.id] = c.id;
      return c ? c.id : null;
    }, function () { return null; });
  }
  // 送出關係動作：TA 的邀請卡、同意、再想想都會進到對話裡，AI 看得到也會接話
  function act(ch, type, title, extra) {
    return convOf(ch).then(function (id) {
      if (!id) return null;
      var body = { type: type, title: title };
      if (extra) for (var k in extra) body[k] = extra[k];
      return W.api('/api/conversations/' + encodeURIComponent(id) + '/action', { method: 'POST', body: body }).catch(function (e) { console.warn('[bond]', e); return null; });
    });
  }
  function load(ch) {
    var c = cache[ch.id];
    if (c && c.v && Date.now() - c.at < 60000) return Promise.resolve(c.v);
    return W.api('/api/characters/' + encodeURIComponent(ch.id) + '/relationship?invite=1').then(function (r) { cache[ch.id] = { at: Date.now(), v: r }; return r; });
  }
  // ---------- TA 主動來邀請 ----------
  // 每天用「角色＋日期」算一次機率（同一天不會重擲）：熟人 12%、朋友 22%、曖昧以上 35%；陌生不會邀請、認識不到 2 天不會邀請。
  // 邀請沒回應 3 天自動過期；你回「再想想」3 天內不再邀請；答應過之後 7 天內不再邀請。
  // 「戀人」的邀請只有角色年滿 18、這段關係走戀愛向、階段到曖昧以上才可能出現（18+ 閘門照舊）。
  function hash(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; }
  function invKey(ch) { return 'warmth.bond.inv.' + ch.id; }
  function romanceOK(ch, rel) { return !!rel && rel.track === 'romance' && adult(ch) && (rel.stage | 0) >= 3; }
  function pickTitle(ch, rel) {
    var h = hash(ch.id + today() + 't'), si = rel.stage | 0;
    if (romanceOK(ch, rel) && h % 100 < 55) return '戀人';
    var pool = si >= 2 ? ['摯友', '知己', '搭檔', '好友'] : ['好友', '搭檔'];
    return pool[h % pool.length];
  }
  function rollInvite(ch, rel, now) {
    now = now || Date.now();
    if (!ch || !rel || bound(ch)) return null;
    var inv = lsGet(invKey(ch));
    if (inv && inv.st === 'pending') { if (now - inv.at < 3 * DAY && (inv.t !== '戀人' || romanceOK(ch, rel))) return inv; inv = null; lsSet(invKey(ch), null); }
    if (inv && inv.st === 'declined' && now - inv.at < 3 * DAY) return null;
    if (inv && inv.st === 'accepted' && now - inv.at < 7 * DAY) return null;
    var si = rel.stage | 0;
    if (si < 1 || days(ch) < 2) return null;
    var p = si >= 3 ? 35 : si === 2 ? 22 : 12;
    if (hash(ch.id + today() + 'r') % 100 >= p) return null;
    var n = { t: pickTitle(ch, rel), at: now, st: 'pending', seen: false };
    return n;
  }
  function pendingInv(ch) { var v = ch && lsGet(invKey(ch)); return v && v.st === 'pending' && Date.now() - v.at < 3 * DAY ? v : null; }
  function chipText(ch) { var l = label(ch), v = !bound(ch) && pendingInv(ch); return v ? '💌 TA 想和你建立' + v.t + '關係' : '💞 ' + l; }
  // Rendering an inbox row is never authorization to contact the user.
  // Do not resolve a different room for a role with multiple conversations.
  function visibleRoom(ch) {
    try {
      var i=W.instance(), key=i.state.who, conv=i.__live.convOf[key];
      if (!document.hidden && !document.documentElement.matches('.wos-parked,.wos-covered') &&
          window.top.YWIdn?.isCurrent?.()!==false && !i.state.side && !i.state.prof && !i.state.call &&
          i.__live.charOf[key]?.id===ch.id && conv?.type==='direct' && i.__viewingConv()===conv.id)
        return conv.id;
    } catch { /* The frame may have been disposed. */ }
    return null;
  }
  function offer(ch,r,id) {
    if (!r?.canInvite || !id || id!==visibleRoom(ch) || ch.data?.proactiveOff) return;
    var nv=rollInvite(ch,r);
    if (!nv || nv.sent) return;
    // The server rechecks consent and rate limits. A skipped request cannot
    // leave a local pending card, even if the sheet has already been closed.
    W.api('/api/conversations/'+encodeURIComponent(id)+'/action',{
      method:'POST',body:{type:'bond_invite',title:nv.t,actor:ch.id}
    }).then(function (result) {
      if (!result?.delivered || window.top.YWIdn?.isCurrent?.()===false || bound(ch)) return;
      var latest=lsGet(invKey(ch));
      if (latest && latest.at>nv.at) return;
      nv.sent=true;
      lsSet(invKey(ch),nv);
      W.refresh?.();
    }).catch(function () { /* A failed request leaves no pending invitation. */ });
  }
  function label(ch) {
    var b = bound(ch), c = cache[ch.id] && cache[ch.id].v;
    if (!cache[ch.id]) {
      cache[ch.id] = { at: 0, v: null };
      var id=visibleRoom(ch);
      load(ch).then(function (r) {
        offer(ch,r,id);
        try { if (W.refresh) W.refresh(); } catch (e) { /* 略過 */ }
      }, function () { /* 讀不到就只顯示天數 */ });
    }
    return (tgDays(ch) ? '在一起 ' + tgDays(ch) + ' 天' : '認識 ' + days(ch) + ' 天') + (b ? ' · ' + b.t : c && c.stageName ? ' · ' + c.stageName : '');
  }

  // ---------- 徽章：金色細線圖示（兩個頭像中間那一枚） ----------
  var EMB = {
    heart: '<path d="M12 20.5C5 15.4 3.5 12 3.5 9a4.5 4.5 0 0 1 8.5-2 4.5 4.5 0 0 1 8.5 2c0 3-1.5 6.4-8.5 11.5z"/>',
    star: '<path d="M12 3.5l2.6 5.5 6 .8-4.4 4.2 1.1 6L12 17l-5.3 3 1.1-6L3.4 9.8l6-.8z"/>',
    smile: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 14c1 1.8 2.2 2.6 3.5 2.6s2.5-.8 3.5-2.6M9 9.6v.4M15 9.6v.4"/>',
    flower: '<circle cx="12" cy="12" r="2.4"/><path d="M12 9.6c-1-3.2-.6-5.1 0-6 .6.9 1 2.8 0 6zM14.4 12c3.2-1 5.1-.6 6 0-.9.6-2.8 1-6 0zM12 14.4c1 3.2.6 5.1 0 6-.6-.9-1-2.8 0-6zM9.6 12c-3.2 1-5.1.6-6 0 .9-.6 2.8-1 6 0z"/>',
    bolt: '<path d="M13 3 5.5 13.5H11L10 21l7.5-10.5H12z"/>',
    house: '<path d="M4 11 12 4l8 7M6 9.5V20h12V9.5M10 20v-5h4v5"/>',
    link: '<path d="M10 14a3.5 3.5 0 0 1 0-5l2.5-2.5a3.5 3.5 0 0 1 5 5L16 13M14 10a3.5 3.5 0 0 1 0 5l-2.5 2.5a3.5 3.5 0 0 1-5-5L8 11"/>',
    moon: '<path d="M18.5 14.5A7.5 7.5 0 0 1 9.5 5.5a7.5 7.5 0 1 0 9 9z"/>',
    book: '<path d="M4 5.5c3-.8 5.5-.4 8 1.5 2.5-1.9 5-2.3 8-1.5v12c-3-.8-5.5-.4-8 1.5-2.5-1.9-5-2.3-8-1.5z"/><path d="M12 7v12"/>',
    dot: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8.5"/>'
  };
  function emblem(kind) { return '<svg class="emb" viewBox="0 0 24 24" aria-hidden="true">' + EMB[kind] + '</svg>'; }

  var css = '#wbd{position:fixed;inset:0;z-index:2147482800;display:grid;place-items:center;padding:14px;font:400 14px/1.6 -apple-system,BlinkMacSystemFont,"PingFang TC","Noto Sans TC",sans-serif;color:#E8EDF6;-webkit-font-smoothing:antialiased;--gold:#CDB58A;--gold2:#E9D7AE;--ink:#E8EDF6;--sub:#9AAAC3;--dim:#6C7A93;--mint:#8FD9C0;--line:rgba(205,181,138,.2);--serif:"Noto Serif TC","Songti TC",Georgia,serif;--latin:"Cormorant Garamond","WarmthLatin",Georgia,serif;--mono:"JetBrains Mono",ui-monospace,Menlo,monospace}' +
    '#wbd .dim{position:absolute;inset:0;background:radial-gradient(70% 45% at 50% 22%,var(--aura),transparent 70%),rgba(4,7,14,.72);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);animation:wbF .35s both;transition:background .6s}' +
    '#wbd .cd{position:relative;width:min(380px,100%);max-height:94vh;overflow-y:auto;border-radius:32px;background:radial-gradient(120% 50% at 50% -8%,var(--aura),transparent 62%),linear-gradient(180deg,rgba(18,26,42,.96),rgba(9,14,26,.98));box-shadow:inset 0 0 0 1px var(--line),inset 0 1px 0 rgba(255,255,255,.07),0 34px 80px rgba(0,0,0,.65);animation:wbU .55s cubic-bezier(.22,1,.36,1) both;scrollbar-width:none;isolation:isolate}' +
    '#wbd .cd::-webkit-scrollbar{display:none}' +
    '#wbd .hero{position:relative;padding:22px 18px 8px;text-align:center}' +
    '#wbd .x{position:absolute;top:12px;right:12px;z-index:3;width:34px;height:34px;border:0;border-radius:17px;color:var(--sub);font-size:18px;background:rgba(255,255,255,.05);box-shadow:inset 0 0 0 1px var(--line);cursor:pointer}' +
    '#wbd .bk{position:absolute;top:12px;left:12px;z-index:3;height:34px;padding:0 14px 0 10px;border:0;border-radius:17px;color:var(--sub);font:500 13px inherit;font-family:inherit;background:rgba(255,255,255,.05);box-shadow:inset 0 0 0 1px var(--line);cursor:pointer}' +
    '#wbd .tt{font:500 9.5px var(--mono);letter-spacing:.36em;color:var(--gold);opacity:.9}' +
    '#wbd .pair{position:relative;display:flex;align-items:center;justify-content:center;margin-top:18px;height:80px}' +
    '#wbd .av{position:relative;z-index:2;flex:none;width:72px;height:72px;border-radius:50%;overflow:hidden;display:grid;place-items:center;font:600 24px var(--serif);color:var(--ink);background:linear-gradient(135deg,#243352,#18233B);box-shadow:0 0 0 1px rgba(205,181,138,.6),0 0 0 6px rgba(205,181,138,.08),0 14px 28px -12px rgba(0,0,0,.8)}' +
    '#wbd .av img{width:100%;height:100%;object-fit:cover;display:block}#wbd .av.ta{background:linear-gradient(135deg,#3A2B3C,#241B2E)}' +
    '#wbd .mid{position:relative;z-index:3;flex:none;width:96px;height:44px;display:grid;place-items:center}' +
    '#wbd .mid::before{content:"";position:absolute;left:-6px;right:-6px;top:50%;height:1px;background:linear-gradient(90deg,transparent,rgba(205,181,138,.8) 22%,rgba(205,181,138,.8) 78%,transparent)}' +
    '#wbd .mid i{position:relative;display:flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:50%;background:radial-gradient(circle at 35% 28%,#1E2B46,#0E1626);box-shadow:inset 0 0 0 1px rgba(205,181,138,.7),0 0 18px -2px var(--c1),0 6px 14px rgba(0,0,0,.5)}' +
    '#wbd .emb{position:static;display:block;flex:none;margin:0;width:22px;height:22px;fill:none;stroke:url(#wbgold);stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round;stroke:var(--gold2);animation:wbBeat 2.6s ease-in-out infinite}' +
    '#wbd .nm{display:flex;justify-content:space-between;margin:8px 8px 0;font-size:12px;color:var(--sub)}' +
    '#wbd .ttl{display:flex;align-items:center;justify-content:center;gap:12px;margin:14px 0 0;font:600 30px/1.2 var(--serif);letter-spacing:.3em;text-indent:.3em;background:linear-gradient(180deg,#F6EBD0,var(--gold) 70%,#9C855C);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 4px 12px rgba(205,181,138,.25))}' +
    '#wbd .ttl::before,#wbd .ttl::after{content:"";flex:none;width:34px;height:1px;background:linear-gradient(90deg,transparent,rgba(205,181,138,.7))}#wbd .ttl::after{transform:scaleX(-1)}' +
    '#wbd .ttl.none{font:500 14px var(--serif);letter-spacing:.3em;filter:none;background:none;color:var(--dim);-webkit-text-fill-color:var(--dim)}#wbd .ttl.none::before,#wbd .ttl.none::after{width:20px}' +
    '#wbd .bd{display:flex;justify-content:center;margin-top:12px}#wbd .bd button{display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 18px;border:0;border-radius:16px;font:500 12.5px inherit;font-family:inherit;letter-spacing:.08em;color:var(--gold2);cursor:pointer;background:rgba(205,181,138,.08);box-shadow:inset 0 0 0 1px rgba(205,181,138,.4)}' +
    '#wbd .ds{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:16px 16px 0;padding:14px 16px;border-radius:22px;background:linear-gradient(160deg,rgba(255,255,255,.05),rgba(255,255,255,.015));box-shadow:inset 0 0 0 1px var(--line),inset 0 1px 0 rgba(255,255,255,.05)}' +
    '#wbd .ds div{text-align:left}#wbd .ds small{display:block;font:500 9.5px var(--mono);letter-spacing:.26em;color:var(--gold)}#wbd .ds b{display:block;margin-top:2px;font:400 54px/1 var(--latin);font-variant-numeric:lining-nums;background:linear-gradient(180deg,#FFF6DD,var(--gold2) 55%,#B8955A);-webkit-background-clip:text;background-clip:text;color:transparent}#wbd .ds b em{margin-left:6px;font:500 15px var(--serif);font-style:normal;color:var(--sub);-webkit-text-fill-color:var(--sub)}' +
    '#wbd .ds span{display:block;margin-top:4px;font:400 11px var(--mono);color:var(--dim)}' +
    '#wbd .ck{flex:none;display:inline-flex;align-items:center;gap:6px;height:42px;padding:0 20px;border:0;border-radius:21px;font:700 14px inherit;font-family:inherit;letter-spacing:.06em;color:#14110A;cursor:pointer;background:linear-gradient(120deg,#F6EBD0,var(--gold));box-shadow:0 8px 20px -10px rgba(205,181,138,.7);transition:transform .2s}#wbd .ck:active{transform:scale(.96)}#wbd .ck[disabled]{color:var(--gold2);background:rgba(205,181,138,.08);box-shadow:inset 0 0 0 1px rgba(205,181,138,.35);cursor:default}' +
    '#wbd .sec{margin:12px 16px 0;padding:14px 16px 12px;border-radius:22px;background:linear-gradient(160deg,rgba(255,255,255,.05),rgba(255,255,255,.015));box-shadow:inset 0 0 0 1px var(--line),inset 0 1px 0 rgba(255,255,255,.05)}' +
    '#wbd .sec .h{display:flex;align-items:flex-start;justify-content:space-between}#wbd .sec .h small{display:block;font:500 9.5px var(--mono);letter-spacing:.26em;color:var(--gold)}#wbd .sec .h b{display:block;margin-top:2px;font:400 44px/1.05 var(--latin);font-variant-numeric:lining-nums;background:linear-gradient(180deg,#FFF6DD,var(--gold2) 55%,#B8955A);-webkit-background-clip:text;background-clip:text;color:transparent}#wbd .sec .h em{display:block;margin-top:2px;font-style:normal;font-size:12px;color:var(--sub)}#wbd .sec .h em i{font-style:normal;color:var(--mint);font-weight:600}' +
    '#wbd .sec .lk{border:0;background:none;color:var(--sub);font:inherit;font-size:12.5px;cursor:pointer;padding:6px 0 6px 10px}' +
    '#wbd .trk{position:relative;display:flex;align-items:flex-start;justify-content:space-between;margin:14px 0 0}' +
    '#wbd .trk .nd{position:relative;z-index:1;width:64px;text-align:center;font-size:11.5px;color:var(--dim)}#wbd .trk .nd i{display:grid;place-items:center;width:46px;height:46px;margin:0 auto 6px;border-radius:50%;font:500 13px var(--mono);font-style:normal;color:var(--gold2);background:rgba(255,255,255,.03);box-shadow:inset 0 0 0 1px rgba(205,181,138,.5)}' +
    '#wbd .trk .nd.on i{color:#14110A;background:linear-gradient(135deg,#F6EBD0,var(--gold));box-shadow:0 8px 18px -8px var(--gold)}#wbd .trk .nd.on{color:var(--ink);font-weight:600}' +
    '#wbd .trk .ln{position:absolute;top:21px;height:3px;border-radius:2px;background:rgba(255,255,255,.1)}#wbd .trk .ln i{display:block;height:100%;width:var(--p);border-radius:2px;background:linear-gradient(90deg,#AEC8F5,var(--gold));box-shadow:0 0 10px rgba(205,181,138,.5);transition:width 1s cubic-bezier(.22,1,.36,1)}#wbd .trk .ln b{position:absolute;left:0;right:0;top:-20px;text-align:center;font:500 11.5px var(--mono);color:var(--gold2)}' +
    '#wbd .tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:12px 16px 0}#wbd .tiles button{display:grid;justify-items:center;gap:5px;padding:13px 4px 11px;border:0;border-radius:20px;font:inherit;font-size:12.5px;letter-spacing:.04em;color:var(--ink);cursor:pointer;background:linear-gradient(170deg,rgba(255,255,255,.05),rgba(255,255,255,.015));box-shadow:inset 0 0 0 1px rgba(205,181,138,.14),inset 0 1px 0 rgba(255,255,255,.05);transition:transform .2s}#wbd .tiles button:active{transform:scale(.96)}#wbd .tiles button small{font-size:10.5px;color:var(--dim)}#wbd .tiles svg{width:22px;height:22px;fill:none;stroke:var(--gold2);stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}' +
    '#wbd .ft{display:grid;gap:8px;margin:16px 16px 18px}#wbd .ft button{height:46px;border:0;border-radius:23px;font:700 14.5px inherit;font-family:inherit;letter-spacing:.1em;color:#14110A;cursor:pointer;background:linear-gradient(120deg,#F6EBD0,var(--gold));box-shadow:0 10px 24px -12px rgba(205,181,138,.8)}#wbd .ft button.w{font-weight:500;color:var(--ink);background:rgba(255,255,255,.05);box-shadow:inset 0 0 0 1px var(--line)}' +
    '#wbd .sub{padding:58px 16px 6px}#wbd .sub h3{margin:0 0 4px;font:600 19px var(--serif);letter-spacing:.14em}#wbd .sub p.n{margin:0 0 12px;font-size:12.5px;color:var(--sub)}' +
    '#wbd .opts{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}#wbd .opts button{height:46px;border:0;border-radius:16px;font:500 14px var(--serif);letter-spacing:.1em;color:var(--ink);cursor:pointer;background:rgba(255,255,255,.04);box-shadow:inset 0 0 0 1px rgba(205,181,138,.16);transition:background .25s,box-shadow .25s,transform .2s}#wbd .opts button:active{transform:scale(.95)}#wbd .opts button[aria-pressed="true"]{color:#14110A;font-weight:700;background:linear-gradient(120deg,#F6EBD0,var(--gold));box-shadow:none}' +
    '#wbd .li{display:flex;justify-content:space-between;gap:10px;padding:12px 2px;border-bottom:1px solid rgba(205,181,138,.1);font-size:13.5px}#wbd .li:last-child{border-bottom:0}#wbd .li small{display:block;font:400 11px var(--mono);color:var(--dim)}#wbd .li b{flex:none;font:500 14px var(--mono);color:var(--gold2)}#wbd .li.lk{opacity:.45}' +
    '#wbd .note{margin:10px 2px 0;font-size:11.5px;line-height:1.75;color:var(--dim)}' +
    /* 綁定：邀請函（深色玻璃、金色細線、襯線字），不用亮色氣泡 */
    '#wbd .req{display:flex;flex-direction:column;gap:16px;padding:4px 0 0}#wbd .rq{position:relative;max-width:84%;padding:18px 18px 16px;border-radius:24px;background:linear-gradient(160deg,rgba(255,255,255,.06),rgba(255,255,255,.015));box-shadow:inset 0 0 0 1px rgba(205,181,138,.34),inset 0 1px 0 rgba(255,255,255,.08),0 18px 36px -20px rgba(0,0,0,.8);animation:wbPop .55s cubic-bezier(.22,1,.36,1) both;overflow:hidden}' +
    '#wbd .rq::before{content:"";position:absolute;inset:0;background:radial-gradient(90% 80% at 100% 0%,var(--aura),transparent 60%);opacity:.9;pointer-events:none}' +
    '#wbd .rq.me{align-self:flex-end}#wbd .rq.ta{align-self:flex-start}' +
    '#wbd .rq small.k{position:relative;display:block;font:500 9px var(--mono);letter-spacing:.3em;color:var(--gold)}' +
    '#wbd .rq b{position:relative;display:block;margin-top:6px;font:600 21px/1.4 var(--serif);letter-spacing:.1em}#wbd .rq b i{font-style:normal;background:linear-gradient(180deg,#F6EBD0,var(--gold));-webkit-background-clip:text;background-clip:text;color:transparent}' +
    '#wbd .rq p{position:relative;margin:4px 0 12px;font-size:12px;color:var(--sub)}' +
    '#wbd .rq .pl{position:relative;display:flex;align-items:center;justify-content:center;gap:8px;height:36px;border-radius:18px;font-size:12.5px;color:var(--gold2);background:rgba(205,181,138,.08);box-shadow:inset 0 0 0 1px rgba(205,181,138,.3)}#wbd .rq .pl i{width:5px;height:5px;border-radius:50%;background:var(--gold);animation:wbDot 1s ease-in-out infinite}#wbd .rq .pl i:nth-child(2){animation-delay:.15s}#wbd .rq .pl i:nth-child(3){animation-delay:.3s}' +
    '#wbd .rq .go.ghost{margin-top:8px;color:var(--gold2);background:rgba(205,181,138,.08);box-shadow:inset 0 0 0 1px rgba(205,181,138,.4)}' +
    '#wbd .rq .go{position:relative;width:100%;height:40px;border:0;border-radius:20px;font:700 14px inherit;font-family:inherit;letter-spacing:.1em;color:#14110A;cursor:pointer;background:linear-gradient(120deg,#F6EBD0,var(--gold))}' +
    '#wbd .rq .ava{position:relative;display:flex;margin:0 0 6px}#wbd .rq .ava span{width:40px;height:40px;margin-right:-8px;border-radius:50%;overflow:hidden;display:grid;place-items:center;font:600 15px var(--serif);color:var(--ink);background:linear-gradient(135deg,#243352,#18233B);box-shadow:0 0 0 1.5px rgba(205,181,138,.7)}#wbd .rq .ava img{width:100%;height:100%;object-fit:cover}' +
    '#wbd .sparks{position:absolute;inset:0;pointer-events:none;overflow:hidden}#wbd .sparks i{position:absolute;bottom:-16px;font-style:normal;animation:wbUp 3.2s ease-out forwards}' +
    '#wbd :focus-visible{outline:1.5px solid var(--gold);outline-offset:2px}' +
    '@keyframes wbF{from{opacity:0}}@keyframes wbU{from{opacity:0;transform:translateY(22px) scale(.97)}}@keyframes wbBeat{0%,100%{transform:scale(1)}50%{transform:scale(1.12)}}@keyframes wbPop{from{opacity:0;transform:translateY(14px) scale(.96)}}@keyframes wbDot{0%,100%{opacity:.3;transform:translateY(0)}50%{opacity:1;transform:translateY(-3px)}}@keyframes wbUp{0%{opacity:0;transform:translateY(0) scale(.6)}18%{opacity:.9}100%{opacity:0;transform:translateY(-380px) scale(1.15) rotate(20deg)}}@media (prefers-reduced-motion:reduce){#wbd *{animation:none!important;transition:none!important}}';

  var ICON = {
    perk: '<svg viewBox="0 0 24 24"><path d="M12 3.5l7 3v5.2c0 4.3-3 7.6-7 8.8-4-1.2-7-4.5-7-8.8V6.5z"/><path d="M9 12l2.2 2.2L15.5 10"/></svg>',
    cal: '<svg viewBox="0 0 24 24"><rect x="4" y="5.5" width="16" height="14" rx="3"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/></svg>',
    gift: '<svg viewBox="0 0 24 24"><rect x="4" y="9" width="16" height="11" rx="2"/><path d="M12 9v11M4 13h16M12 9c-1.5-3-5-3.5-5-1s3 1 5 1c2 0 5 1.5 5-1s-3.5-2-5 1"/></svg>'
  };
  function close() { var e = document.getElementById('wbd'); if (e) e.remove(); }
  function userInfo() {
    return W.api('/api/home/summary?view=avatar').then(function (r) { var u = r && r.user || {}; return { name: u.nickname || u.name || '我', av: typeof u.avatar === 'string' && /^(https?:|data:image|\/)/.test(u.avatar) ? u.avatar : '' }; }, function () { return { name: '我', av: '' }; });
  }
  function av(src, name, cls) { return '<span class="av ' + (cls || '') + '">' + (src ? '<img src="' + esc(src) + '" alt="">' : esc(String(name || '?').slice(0, 1))) + '</span>'; }
  function mini(src, name) { return '<span>' + (src ? '<img src="' + esc(src) + '" alt="">' : esc(String(name || '?').slice(0, 1))) + '</span>'; }

  function open(ch, start) {
    if (!ch || !ch.id || !W || !W.api) return;
    close();
    if (!document.getElementById('wbd-css')) { var st = document.createElement('style'); st.id = 'wbd-css'; st.textContent = css; document.head.appendChild(st); }
    var el = document.createElement('div'); el.id = 'wbd'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', '親密度');
    el.innerHTML = '<div class="dim" data-b="x"></div><div class="cd"><div id="wbb"><p class="tt" style="padding:70px 0;text-align:center">讀取中…</p></div></div>';
    document.body.appendChild(el);
    var rel = null, me = { name: '我', av: '' }, view = start === 'inv' || (start !== 'card' && !bound(ch) && pendingInv(ch)) ? 'inv' : 'card', pending = null, timers = [], invUI = 'ask';
    function tone() { var b = bound(ch); return TONE[b ? b.t : 'none'] || TONE.none; }
    function paint() { var t = tone(), n = el.querySelector('.cd'), a = t[0] + '2E'; n.style.setProperty('--c1', t[0]); n.style.setProperty('--c2', t[1]); n.style.setProperty('--aura', a); el.querySelector('.dim').style.setProperty('--aura', t[0] + '26'); }
    function stageNo() { return rel ? Math.max(0, Math.min(5, rel.stage | 0)) : 0; }
    function canRomance() { return !!rel && rel.track === 'romance' && adult(ch) && stageNo() >= 3; }
    function head(back) { return (back ? '<button type="button" class="bk" data-b="back">‹ 返回</button>' : '') + '<button type="button" class="x" data-b="x" aria-label="關閉">×</button>'; }

    function card() {
      var b = bound(ch), t = tone(), si = stageNo(), names = rel && rel.stageNames || STAGES, ck = checkin(ch);
      var pts = rel ? rel.points | 0 : 0, floor = rel ? rel.floor | 0 : 0, next = rel && rel.nextAt ? rel.nextAt : 0, pct = next ? Math.max(0, Math.min(100, (pts - floor) / Math.max(1, next - floor) * 100)) : 100;
      var gain = 0; if (rel && rel.log) rel.log.forEach(function (l) { if (l.delta > 0 && Date.now() - l.at <= 6 * DAY) gain += l.delta; });
      return head(false) + '<div class="hero"><p class="tt">INTIMACY · 親密度</p>' +
        '<div class="pair">' + av(me.av, me.name) + '<span class="mid"><i>' + emblem(t[2]) + '</i></span>' + av(ch.avatar, ch.name, 'ta') + '</div>' +
        '<div class="nm"><span>' + esc(me.name) + '</span><span>' + esc(ch.name) + '</span></div>' +
        '<p class="ttl' + (b ? '' : ' none') + '">' + (b ? esc(b.t) : '尚未綁定關係') + '</p>' +
        '<div class="bd"><button type="button" data-b="bind">' + (b ? '更換關係 ✎' : '＋ 綁定關係') + '</button></div></div>' +
        (tgAt(ch) ? '<div class="ds"><div><small>TOGETHER · 在一起</small><b>' + tgDays(ch) + '<em>天</em></b><span>從 ' + ymd(tgAt(ch)) + '（你選的第一天）' + (ck.n ? ' · 連續打卡 ' + ck.n + ' 天' : '') + '</span></div>'
          : '<div class="ds"><div><small>KNOWN FOR · 已經認識</small><b>' + days(ch) + '<em>天</em></b><span>從 ' + ymd(Number(ch.createdAt) || Date.now()) + ' 開始' + (ck.n ? ' · 連續打卡 ' + ck.n + ' 天' : '') + '</span></div>') +
        '<button type="button" class="ck" data-b="ck"' + (ck.done ? ' disabled' : '') + '>' + (ck.done ? '✓ 今日已打卡' : '♡ 打卡') + '</button></div>' +
        (rel ? '<div class="sec"><div class="h"><div><small>TOTAL · 總親密度</small><b>' + pts + '</b><em>目前階段「' + esc(names[si]) + '」 · 近 6 日新增 <i>+' + gain + '</i></em></div><button type="button" class="lk" data-b="log">查看記錄 ›</button></div>' +
          '<div class="trk"><div class="nd on"><i>' + floor + '</i>' + esc(names[si]) + '</div><div class="ln" style="left:56px;right:56px;width:auto"><i style="--p:' + pct.toFixed(1) + '%"></i>' + (next ? '<b>' + pts + '</b>' : '') + '</div><div class="nd"><i>' + (next || '∞') + '</i>' + esc(next ? rel.nextStageName : '已是最高') + '</div></div>' +
          '<p class="note" style="text-align:center;margin-top:6px">' + (next ? '再累積 ' + (next - pts) + ' 點，進到「' + esc(rel.nextStageName) + '」' : '已經到最高階段了') + (rel.pendingEvent ? ' · 有一個關係事件在等你' : '') + '</p></div>'
          : '<p class="note" style="text-align:center">暫時讀不到親密度，天數照常顯示。</p>') +
        '<div class="tiles"><button type="button" data-b="perk">' + ICON.perk + '我的權益<small>' + (rel ? Object.keys(rel.unlocks || {}).filter(function (k) { return rel.unlocks[k].open; }).length + ' / ' + Object.keys(rel.unlocks || {}).length : '') + '</small></button>' +
        '<button type="button" data-b="ann">' + ICON.cal + '紀念日<small>留存重要時刻</small></button><button type="button" data-b="gift">' + ICON.gift + '送禮<small>去送一份心意</small></button></div>' +
        '<div class="ft"><button type="button" data-b="x">好</button></div>';
    }
    function bindView() {
      var b = bound(ch), si = stageNo(), cur = b && b.t, list = BOND.concat(canRomance() ? ['戀人'] : []);
      return head(true) + '<div class="sub"><h3>替 ' + esc(ch.name) + ' 選一個關係</h3><p class="n">送出邀請，TA 同意就成為你們的關係。</p><div class="opts">' +
        list.map(function (t) { return '<button type="button" data-b="pick" data-t="' + t + '" aria-pressed="' + (cur === t) + '">' + t + '</button>'; }).join('') + '</div>' +
        (canRomance() ? '' : '<p class="note">「戀人」需要這段關係走戀愛向、角色年滿 18，並且到「曖昧」以上才會出現。</p>') +
        (cur ? '<div class="ft" style="margin:12px 0 0"><button type="button" class="w" data-b="unbind">解除「' + esc(cur) + '」</button></div>' : '') + '</div>';
    }
    function reqView() {
      var name = pending && pending.t;
      return head(true) + '<div class="sub"><div class="req">' +
        '<div class="rq me"><small class="k">INVITATION · 邀請函</small><b>想和你建立<br><i>' + esc(name) + '</i>關係</b><p>專屬權益等你解鎖</p>' + (pending.state === 'wait' ? '<span class="pl"><i></i><i></i><i></i>等待 TA 回應</span>' : '<span class="pl">' + (pending.ok ? '已同意' : 'TA 還在想') + '</span>') + '</div>' +
        (pending.state === 'done' ? (pending.ok
          ? '<div class="rq ta"><span class="ava">' + mini(ch.avatar, ch.name) + mini(me.av, me.name) + '</span><small class="k">ACCEPTED · 已同意</small><b>我們成為<i>' + esc(name) + '</i>啦</b><p>慢慢相處，親密度會一起長大</p><button type="button" class="go" data-b="back">查看關係</button></div><div class="sparks"></div>'
          : '<div class="rq ta"><small class="k">NOT YET · 還沒準備好</small><b>我還想多認識你一點…</b><p>再多聊幾句，到「熟人」就能綁定。</p><button type="button" class="go" data-b="back">好</button></div>') : '') +
        '</div></div>';
    }
    // TA 發來的邀請：同意／再想想
    function invView() {
      var inv = lsGet(invKey(ch)), t = inv && inv.t;
      if (invUI === 'ask' && (!inv || inv.st !== 'pending' || (t === '戀人' && !canRomance()))) return card();
      if (invUI === 'ok') return head(true) + '<div class="sub"><div class="req"><div class="rq ta"><span class="ava">' + mini(ch.avatar, ch.name) + mini(me.av, me.name) + '</span><small class="k">ACCEPTED · 已同意</small><b>我們成為<i>' + esc(t) + '</i>啦</b><p>慢慢相處，親密度會一起長大</p><button type="button" class="go" data-b="back">查看關係</button></div><div class="sparks"></div></div></div>';
      if (invUI === 'no') return head(true) + '<div class="sub"><div class="req"><div class="rq ta"><small class="k">NO RUSH · 不急</small><b>好，那我們慢慢來</b><p>' + esc(ch.name) + ' 會記得這件事，之後再問你。</p><button type="button" class="go" data-b="back">好</button></div></div></div>';
      return head(true) + '<div class="sub"><div class="req"><div class="rq ta"><span class="ava">' + mini(ch.avatar, ch.name) + '</span><small class="k">INVITATION · TA 的邀請</small><b>想和你建立<br><i>' + esc(t) + '</i>關係</b><p>' + esc(ch.name) + ' 想把你們的關係定下來</p><button type="button" class="go" data-b="accept">同意</button><button type="button" class="go ghost" data-b="later">再想想</button></div></div></div>';
    }
    function perkView() {
      var u = rel && rel.unlocks || {}, ks = Object.keys(u);
      return head(true) + '<div class="sub"><h3>我的權益</h3><p class="n">隨著關係階段解鎖；階段到了就自動開放。</p>' + (ks.length ? ks.sort(function (a, b) { return (u[a].open ? 0 : 1) - (u[b].open ? 0 : 1) || u[a].stage - u[b].stage; }).map(function (k) { return '<div class="li' + (u[k].open ? '' : ' lk') + '"><span>' + esc(UNLOCK[k] || k) + '<small>' + (u[k].open ? '已解鎖' : '到「' + esc(u[k].stageName) + '」解鎖') + '</small></span><b>' + (u[k].open ? '✓' : '🔒') + '</b></div>'; }).join('') : '<p class="note">暫時讀不到。</p>') + '</div>';
    }
    function annView() {
      var t0 = tgAt(ch) || Number(ch.createdAt) || Date.now(), tw = tgAt(ch) ? '在一起' : '認識', d = tgAt(ch) ? tgDays(ch) : days(ch), nextM = MILE.filter(function (m) { return m > d; })[0];
      return head(true) + '<div class="sub"><h3>紀念日</h3><p class="n">從 ' + ymd(t0) + ' ' + tw + (tgAt(ch) ? '（你選的第一天）' : '') + '，今天是第 ' + d + ' 天。' + (nextM ? '離第 ' + nextM + ' 天還有 ' + (nextM - d) + ' 天。' : '') + '</p>' +
        MILE.map(function (m) { var at = t0 + (m - 1) * DAY; return '<div class="li' + (m > d ? ' lk' : '') + '"><span>' + tw + '第 ' + m + ' 天<small>' + ymd(at) + '</small></span><b>' + (m <= d ? '✓' : '還 ' + (m - d) + ' 天') + '</b></div>'; }).join('') + '</div>';
    }
    function logView() {
      var l = rel && rel.log || [];
      return head(true) + '<div class="sub"><h3>親密度記錄</h3><p class="n">每一次累積的來源。</p>' + (l.length ? l.slice().reverse().slice(0, 40).map(function (x) { return '<div class="li"><span>' + esc(x.reason || '互動') + '<small>' + hm(x.at) + '</small></span><b>' + (x.delta > 0 ? '+' : '') + x.delta + '</b></div>'; }).join('') : '<p class="note">還沒有記錄。</p>') + '</div>';
    }
    function draw() {
      var box = el.querySelector('#wbb');
      box.innerHTML = view === 'bind' ? bindView() : view === 'inv' ? invView() : view === 'req' ? reqView() : view === 'perk' ? perkView() : view === 'ann' ? annView() : view === 'log' ? logView() : card();
      paint();
      if ((view === 'req' && pending && pending.state === 'done' && pending.ok) || (view === 'inv' && invUI === 'ok')) {
        var hs = box.querySelector('.sparks'), c = tone();
        if (hs) for (var i = 0; i < 18; i++) { var h = document.createElement('i'); h.textContent = i % 4 === 0 && bound(ch) && bound(ch).t === '戀人' ? '♡' : '✦'; h.style.cssText = 'left:' + (6 + Math.random() * 88) + '%;color:' + (i % 2 ? '#E9D7AE' : c[0]) + ';font-size:' + (9 + Math.random() * 11) + 'px;animation-delay:' + (Math.random() * 1.2).toFixed(2) + 's'; hs.appendChild(h); }
      }
    }
    function go(v) { view = v; draw(); var cd = el.querySelector('.cd'); cd.scrollTop = 0; }
    function refresh() { try { if (W.refresh) W.refresh(); } catch (e) { /* 略過 */ } }
    Promise.all([load(ch).catch(function () { return null; }), userInfo()]).then(function (r) { rel = r[0]; me = r[1]; draw(); });
    el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-b]'); if (!b) return; var a = b.getAttribute('data-b');
      if (a === 'x') { timers.forEach(clearTimeout); close(); }
      else if (a === 'back') go('card');
      else if (a === 'bind') go('bind');
      else if (a === 'accept') {
        var iv = lsGet(invKey(ch));
        if (!iv || iv.st !== 'pending' || (iv.t === '戀人' && !canRomance())) { go('card'); return; }
        lsSet('warmth.bond.' + ch.id, { t: iv.t, at: Date.now() }); iv.st = 'accepted'; iv.at = Date.now(); lsSet(invKey(ch), iv);
        act(ch, 'bond_accept', iv.t);
        invUI = 'ok'; refresh(); go('inv');
      }
      else if (a === 'later') { var iv2 = lsGet(invKey(ch)); if (iv2) { iv2.st = 'declined'; iv2.at = Date.now(); lsSet(invKey(ch), iv2); act(ch, 'bond_decline', iv2.t); } invUI = 'no'; refresh(); go('inv'); }
      else if (a === 'perk' || a === 'ann' || a === 'log') go(a);
      else if (a === 'gift') { close(); try { W.go('Gifts.html?to=' + encodeURIComponent(ch.id)); } catch (er) { /* 略過 */ } }
      else if (a === 'ck') {
        var c = lsGet('warmth.bond.chk.' + ch.id) || { last: '', n: 0 };
        if (c.last === today()) return;                                   // 一天只算一次
        var y = new Date(Date.now() - DAY), yk = y.getFullYear() + '-' + (y.getMonth() + 1) + '-' + y.getDate();
        var n2 = c.last === yk ? c.n + 1 : 1;
        lsSet('warmth.bond.chk.' + ch.id, { last: today(), n: n2 });
        draw();
        // 打卡是真的事件：後端會留一則訊息、加一點親密度（有每日上限），TA 也會回你一句
        cache[ch.id] = null;
        act(ch, 'checkin', null, { n: n2 }).then(function () { setTimeout(function () { refresh(); }, 1200); });
      }
      else if (a === 'pick') {
        var t = b.getAttribute('data-t'), ok = stageNo() >= 1 && (t !== '戀人' || canRomance());
        pending = { t: t, state: 'wait', ok: ok }; go('req');
        timers.push(setTimeout(function () { if (!pending) return; pending.state = 'done'; if (ok) { lsSet('warmth.bond.' + ch.id, { t: t, at: Date.now() }); refresh(); } draw(); }, 1500));
      }
      else if (a === 'unbind') { lsSet('warmth.bond.' + ch.id, null); refresh(); go('card'); }
    });
    el.addEventListener('keydown', function (e) { if (e.key === 'Escape') { timers.forEach(clearTimeout); close(); } });
  }
  // 最近一次的邀請（待回應、已同意、再想想都留著，聊天室用它畫那張卡片）
  function inv(ch) { var v = ch && lsGet(invKey(ch)); return v && v.t && v.at ? v : null; }
  window.WarmthBond = { open: open, label: label, chipText: chipText, inv: inv, days: days, bound: bound, load: load, rollInvite: rollInvite, pending: pendingInv };
})();
